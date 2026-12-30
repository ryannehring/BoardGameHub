import type { BoardId } from '../engine/types';
import { PRINTED_GEOMETRY } from '../engine/printedGeometry';
import { getPrintedLayout, transformBoardPoint } from '../engine/printedLayouts';

type Point = [number, number];
type Bounds = { x: number; y: number; width: number; height: number };

export interface PaintedLand {
  points: Point[];
  center: Point;
  path: string;
  pieceWidth: number;
  labelSpan: Point;
}

export interface IslandDrawing {
  lands: Record<string, PaintedLand>;
  oceans: { boardId: BoardId; points: Point[]; path: string; label: Point }[];
  silhouette: string;
  boardEdges: string;
  shoreline: string;
  breakers: string;
  bounds: Bounds;
}

function boundsOf(points: Point[]): Bounds {
  const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
  const pad = 12;
  const x = Math.min(...xs) - pad, y = Math.min(...ys) - pad;
  return { x, y, width: Math.max(...xs) + pad - x, height: Math.max(...ys) + pad - y };
}

function path(points: Point[], closed = false) {
  return 'M' + points.map(point => point.join(',')).join('L') + (closed ? 'Z' : '');
}

// At a peninsula or deep bend, use only the interval around the anchor.
function rowSpan(points: Point[], cx: number, cy: number): Point {
  const crossings: number[] = [];
  points.forEach(([x, y], i) => {
    const [u, v] = points[(i + 1) % points.length];
    if ((y > cy) !== (v > cy)) crossings.push(x + (u - x) * (cy - y) / (v - y));
  });
  crossings.sort((a, b) => a - b);
  for (let i = 0; i + 1 < crossings.length; i += 2) {
    if (crossings[i] <= cx && cx <= crossings[i + 1])
      return [crossings[i] - cx, crossings[i + 1] - cx];
  }
  return [0, 0];
}

function foamLine(shore: Point[], water: Point): string {
  const foam = shore.map(([x, y], i): Point => {
    const a = shore[Math.max(0, i - 1)], b = shore[Math.min(shore.length - 1, i + 1)];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const length = Math.hypot(dx, dy) || 1;
    const side = Math.sign((water[0] - x) * -dy + (water[1] - y) * dx);
    return [+(x - side * 3.7 * dy / length).toFixed(1), +(y + side * 3.7 * dx / length).toFixed(1)];
  });
  return path(foam);
}

/**
 * Miniatures and names keep their size in map units, so `size` says how large the lands are beside them.
 * A smaller island makes everything that stands on it larger, for people who look from across the room.
 */
export function drawIsland(layout: ReturnType<typeof getPrintedLayout>, focusBoard?: BoardId, size = .48): IslandDrawing {
  const lands: IslandDrawing['lands'] = {}, oceans: IslandDrawing['oceans'] = [];
  const shores: string[] = [], breakers: string[] = [], boardEdges: string[] = [], footprint: Point[] = [];
  for (const placement of layout.placements) {
    if (focusBoard && focusBoard !== placement.boardId) continue;
    const board = PRINTED_GEOMETRY[placement.boardId];
    const onTable = (point: Point): Point => {
      const [x, y] = transformBoardPoint(placement, point);
      return [+(x * size).toFixed(2), +(y * size).toFixed(2)];
    };
    const outline = board.outline.map(onTable);
    footprint.push(...outline);
    const waterVertices = new Set(board.ocean.map(point => point.join(',')));
    board.outline.forEach((point, i) => {
      const next = (i + 1) % outline.length;
      if (!waterVertices.has(point.join(',')) || !waterVertices.has(board.outline[next].join(','))) {
        boardEdges.push(path([outline[i], outline[next]]));
      }
    });
    for (const land of Object.values(board.lands)) {
      const points = land.points.map(onTable);
      const center = onTable(land.center);
      const [cx, cy] = center;
      const pieceRows = [0, 7].map(y => rowSpan(points, cx, cy + y));
      const labelRows = [-30, -23, -15].map(y => rowSpan(points, cx, cy + y));
      lands[placement.boardId + '-' + land.landNumber] = {
        points, center, path: path(points, true),
        pieceWidth: Math.max(22, Math.min(104, ...pieceRows.map(([left, right]) => 2 * Math.min(-left, right) - 5))),
        labelSpan: [Math.max(...labelRows.map(row => row[0])) + 1, Math.min(...labelRows.map(row => row[1])) - 1],
      };
    }
    const shore = board.shoreline.map(onTable);
    const label = onTable(board.oceanCenter);
    shores.push(path(shore));
    breakers.push(foamLine(shore, label));
    const points = board.ocean.map(onTable);
    oceans.push({ boardId: placement.boardId, points, path: path(points, true), label });
  }
  return {
    lands, oceans, silhouette: Object.values(lands).map(land => land.path).join(''),
    boardEdges: boardEdges.join(''), shoreline: shores.join(''), breakers: breakers.join(''), bounds: boundsOf(footprint),
  };
}

/** Where the water stays widest from the wave emblem down to the pieces. Oceans are narrow strips. */
function roomiest(points: Point[]): Point {
  const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
  let best: Point = points[0], room = 0;
  // A shallow Ocean along the top of the map has no room for the full height.
  for (const rows of [[-22, -12, 0, 12, 24], [-18, -6, 6, 18], [-10, 0, 10], [0]]) {
    for (let y = Math.min(...ys); y <= Math.max(...ys); y += 2) {
      for (let x = Math.min(...xs); x <= Math.max(...xs); x += 2) {
        const gap = Math.min(...rows.map(dy => {
          const [left, right] = rowSpan(points, x, y + dy);
          return Math.min(-left, right);
        }));
        if (gap > room) { room = gap; best = [x, y]; }
      }
    }
    if (room >= 15) break;
  }
  return best;
}

/** Adds the Oceans as lands for games where they are in play. */
export function withOceans(drawing: IslandDrawing): IslandDrawing {
  const lands: IslandDrawing['lands'] = {};
  for (const { boardId, points, path: outline } of drawing.oceans) {
    const center = roomiest(points);
    const [cx, cy] = center;
    const rows = [-16, 0, 14].map(y => rowSpan(points, cx, cy + y));
    lands[boardId + '-0'] = {
      points, center, path: outline,
      pieceWidth: Math.max(30, Math.min(80, ...rows.map(([left, right]) => 2 * Math.min(-left, right) - 5))),
      labelSpan: [Math.max(...rows.map(row => row[0])) + 1, Math.min(...rows.map(row => row[1])) - 1],
    };
  }
  return { ...drawing, lands: { ...lands, ...drawing.lands } };
}
