import type { IslandLayout } from '../engine/boards';
import type { BoardId } from '../engine/types';

type Point = [number, number];
type Bounds = { x: number; y: number; width: number; height: number };
type Vertex = { key: string; position: Point; samples: number };
type Edge = { start: Vertex; end: Vertex; lands: string[]; points: Point[] };
type Segment = { edge: Edge; reversed: boolean };

export interface PaintedLand {
  points: Point[];
  center: Point;
  path: string;
  pieceWidth: number;
}

export interface IslandDrawing {
  lands: Record<string, PaintedLand>;
  oceans: { boardId: BoardId; landIds: string[]; path: string; label: Point; flipY: boolean }[];
  silhouette: string;
  shoreline: string;
  breakers: string;
  boundaries: { path: string; lands: string[] }[];
  bounds: Bounds;
  boards: Partial<Record<BoardId, Bounds>>;
}

// Logical coordinates join board edges. Painted coordinates set the interior junctions and headlands.
const boardWidth = 400;
const boardHeight = 250;
const vertices = {
  nw: [0, 0, 64, 45], north: [200, 0, 212, 19], ne: [400, 0, 363, 28],
  eastHigh: [400, 84, 381, 89], eastLow: [400, 165, 362, 158],
  se: [400, 250, 323, 211], beach23: [265, 250, 251, 227],
  beach12: [135, 250, 132, 239], sw: [0, 250, 23, 214],
  westLow: [0, 165, 22, 164], westHigh: [0, 84, 49, 102],
  join47: [115, 92, 125, 98], join78: [200, 78, 201, 78],
  join86: [270, 83, 284, 87], join63: [284, 164, 280, 147],
  join32: [227, 181, 238, 168], join21: [153, 190, 160, 178],
  join14: [109, 171, 115, 159],
} as const;
type Key = keyof typeof vertices;
const rings: Key[][] = [
  ['westLow', 'join14', 'join21', 'beach12', 'sw'],
  ['join21', 'join32', 'beach23', 'beach12'],
  ['join32', 'join63', 'eastLow', 'se', 'beach23'],
  ['westHigh', 'join47', 'join14', 'westLow'],
  ['join47', 'join78', 'join86', 'join63', 'join32', 'join21', 'join14'],
  ['join86', 'eastHigh', 'eastLow', 'join63'],
  ['nw', 'north', 'join78', 'join47', 'westHigh'],
  ['north', 'ne', 'eastHigh', 'join86', 'join78'],
];
const oceanRim: Key[] = ['westLow', 'sw', 'beach12', 'beach23', 'se', 'eastLow'];

function boundsOf(points: Point[], padding: number): Bounds {
  const xs = points.map(p => p[0]);
  const ys = points.map(p => p[1]);
  const x = Math.min(...xs) - padding;
  const y = Math.min(...ys) - padding;
  return { x, y, width: Math.max(...xs) - x + padding, height: Math.max(...ys) - y + padding };
}

function drawEdge(edge: Edge): Point[] {
  const [x, y] = edge.start.position;
  const dx = edge.end.position[0] - x;
  const dy = edge.end.position[1] - y;
  const length = Math.hypot(dx, dy);
  const outer = edge.lands.length === 1;
  const steps = Math.ceil(length / 2.8);
  let seed = 17;
  for (const char of edge.start.key + '/' + edge.end.key) seed = (seed * 31 + char.charCodeAt(0)) >>> 0;
  const phase = (seed % 701) / 97;
  const bend = Math.min(outer ? 10.5 : 6.8, length * .12);
  const waves = outer ? 7 : 4.5;
  const points: Point[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const drift = Math.sin(Math.PI * t) * bend * (
      .7 * Math.sin(4.8 * t + phase) + .5 * Math.sin(12.5 * t - phase) +
      .25 * Math.sin(waves * Math.PI * t + phase) + .12 * Math.sin(waves * 7 * t - phase)
    );
    points.push([+(x + dx * t - dy / length * drift).toFixed(1), +(y + dy * t + dx / length * drift).toFixed(1)]);
  }
  return points;
}

function path(points: Point[], closed = false): string {
  return 'M' + points.map(point => point.join(',')).join('L') + (closed ? 'Z' : '');
}

function landCenter(points: Point[]): Point {
  let area = 0, mx = 0, my = 0;
  points.forEach(([x, y], i) => {
    const [u, v] = points[(i + 1) % points.length];
    const cross = x * v - u * y;
    area += cross;
    mx += (x + u) * cross;
    my += (y + v) * cross;
  });
  return [mx / (3 * area), my / (3 * area)];
}

// Width inside the land at the piece row. At a peninsula or deep bend, keep only
// the interval containing the center, so a figure never lands across the border.
function rowWidth(points: Point[], [cx, cy]: Point): number {
  const hits: number[] = [];
  points.forEach(([x, y], i) => {
    const [u, v] = points[(i + 1) % points.length];
    if ((y > cy) !== (v > cy)) hits.push(x + (u - x) * (cy - y) / (v - y));
  });
  return 2 * Math.min(cx - Math.max(...hits.filter(x => x <= cx)), Math.min(...hits.filter(x => x > cx)) - cx);
}

function seaFoam(points: Point[], [cx, cy]: Point): string {
  const runs: Point[][] = [];
  let run: Point[] = [];
  points.slice(1, -1).forEach(([x, y], i) => {
    if (Math.sin(i * .57 + x * .021) < -.35) {
      if (run.length > 1) runs.push(run);
      run = [];
      return;
    }
    const dx = points[i + 2][0] - points[i][0], dy = points[i + 2][1] - points[i][1];
    const length = Math.hypot(dx, dy) || 1;
    const outward = Math.sign(-dy * (x - cx) + dx * (y - cy));
    const offset = outward * (6.5 + 1.3 * Math.sin(i * .21));
    run.push([+(x - dy / length * offset).toFixed(1), +(y + dx / length * offset).toFixed(1)]);
  });
  if (run.length > 1) runs.push(run);
  return runs.map(segment => path(segment)).join('');
}

export function drawIsland(layout: IslandLayout): IslandDrawing {
  const rows = [...new Set(layout.placements.map(p => p.offsetY))].sort((a, b) => a - b)
    .map(y => layout.placements.filter(p => p.offsetY === y).sort((a, b) => a.offsetX - b.offsetX));
  const columns = Math.max(...rows.map(row => row.length));
  const nodes = new Map<string, Vertex>();
  const edges = new Map<string, Edge>();
  const parts = new Map<string, Segment[]>();
  const oceanRims = new Map<BoardId, { segments: Segment[]; outerY: number }>();
  function segmentBetween(a: Vertex, b: Vertex): Segment {
    const reversed = a.key > b.key;
    const start = reversed ? b : a, end = reversed ? a : b;
    const key = start.key + '/' + end.key;
    let edge = edges.get(key);
    if (!edge) {
      edge = { start, end, lands: [], points: [] };
      edges.set(key, edge);
    }
    return { edge, reversed };
  }
  rows.forEach((row, rowIndex) => row.forEach((placement, column) => {
    const ox = ((columns - row.length) / 2 + column) * boardWidth;
    const oy = rowIndex * boardHeight;
    const py = (y: number) => oy + (placement.flipY ? boardHeight - y : y);
    const local = {} as Record<Key, Vertex>;
    for (const key of Object.keys(vertices) as Key[]) {
      const [lx, ly, x, y] = vertices[key];
      const id = (ox + lx) + ',' + py(ly);
      const node = nodes.get(id) ?? { key: id, position: [0, 0] as Point, samples: 0 };
      node.samples++;
      node.position[0] += ox + x;
      node.position[1] += py(y);
      nodes.set(id, node);
      local[key] = node;
    }
    rings.forEach((ring, index) => {
      const id = placement.boardId + '-' + (index + 1);
      parts.set(id, ring.map((key, i) => {
        const next = ring[(i + 1) % ring.length];
        const segment = segmentBetween(local[key], local[next]);
        segment.edge.lands.push(id);
        return segment;
      }));
    });
    oceanRims.set(placement.boardId, {
      segments: oceanRim.slice(1).map((key, i) => segmentBetween(local[oceanRim[i]], local[key])),
      outerY: py(boardHeight + 28),
    });
  }));
  for (const node of nodes.values()) {
    node.position[0] /= node.samples;
    node.position[1] /= node.samples;
  }
  for (const edge of edges.values()) edge.points = drawEdge(edge);
  const boundary = Array.from(edges.values()).filter(edge => edge.lands.length === 1);
  const remaining = new Set(boundary);
  let silhouette = '';
  while (remaining.size) {
    const first = remaining.values().next().value!;
    let current = first.start;
    let edge: Edge | undefined = first;
    const contour: Point[] = [];
    while (edge) {
      const forward = edge.start === current;
      contour.push(...(forward ? edge.points : [...edge.points].reverse()).slice(0, -1));
      remaining.delete(edge);
      current = forward ? edge.end : edge.start;
      edge = boundary.find(next => remaining.has(next) && (next.start === current || next.end === current));
    }
    silhouette += path(contour, true);
  }
  const lands: Record<string, PaintedLand> = {};
  for (const [id, segments] of parts) {
    const points = segments.flatMap(({ edge, reversed }) => (reversed ? [...edge.points].reverse() : edge.points).slice(0, -1));
    const center = landCenter(points);
    const width = Math.min(rowWidth(points, center), rowWidth(points, [center[0], center[1] + 8]));
    lands[id] = {
      points, path: path(points, true), center,
      pieceWidth: Math.max(39, Math.min(104, width - 9)),
    };
  }
  const boards: IslandDrawing['boards'] = {};
  const oceans: IslandDrawing['oceans'] = [];
  const shores: Edge[] = [];
  const mapPoints: Point[] = [];
  for (const { boardId, flipY } of layout.placements) {
    const points = Array.from({ length: 8 }, (_, i) => lands[boardId + '-' + (i + 1)].points).flat();
    const { segments, outerY } = oceanRims.get(boardId)!;
    // A shared edge joins two lands. Only the exposed sections lead into the ocean.
    const exposed = segments.filter(({ edge }) => edge.lands.length === 1);
    const beach = exposed.flatMap(({ edge, reversed }) => reversed ? [...edge.points].reverse() : edge.points);
    shores.push(...exposed.map(s => s.edge));
    const [leftX, leftY] = beach[0], [rightX, rightY] = beach[beach.length - 1];
    const leftCape = exposed[0] === segments[0], rightCape = exposed[exposed.length - 1] === segments[segments.length - 1];
    const outward = flipY ? -1 : 1;
    const furthest = (flipY ? Math.min : Math.max)(...beach.map(p => p[1]));
    const area = path(beach)
      + (rightCape ? `C${rightX + 15},${rightY + outward * 8} ${rightX + 24},${outerY} ${rightX - 8},${outerY}` : `L${rightX},${outerY}`)
      + `L${leftX + (leftCape ? 8 : 0)},${outerY}`
      + (leftCape ? `C${leftX - 24},${outerY} ${leftX - 15},${leftY + outward * 8} ${leftX},${leftY}` : '') + 'Z';
    oceans.push({
      boardId, flipY, path: area, landIds: [...new Set(exposed.map(s => s.edge.lands[0]))],
      label: [(leftX + rightX) / 2, (furthest + outerY) / 2],
    });
    points.push([leftX - (leftCape ? 24 : 0), outerY], [rightX + (rightCape ? 24 : 0), outerY]);
    boards[boardId] = boundsOf(points, 12);
    mapPoints.push(...points);
  }
  const boundaries = Array.from(edges.values()).filter(edge => edge.lands.length === 2)
    .map(edge => ({ path: path(edge.points), lands: edge.lands }));
  return {
    lands, silhouette, boards, boundaries, oceans,
    shoreline: shores.map(edge => path(edge.points)).join(''),
    breakers: shores.map(edge => seaFoam(edge.points, lands[edge.lands[0]].center)).join(''),
    bounds: boundsOf(mapPoints, 12),
  };
}
