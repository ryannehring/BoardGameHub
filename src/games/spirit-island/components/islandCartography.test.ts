import { describe, expect, it } from 'vitest';
import { buildInitialLands, getIslandLayout } from '../engine/boards';
import { PRINTED_GEOMETRY } from '../engine/printedGeometry';
import type { BoardId } from '../engine/types';
import { drawIsland, withOceans } from './islandCartography';

type Point = [number, number];
const layouts: BoardId[][] = [['A'], ['B', 'A'], ['C', 'A', 'D'], ['D', 'B', 'A', 'C']];

function contains(ring: Point[], [x, y]: Point) {
  let inside = false;
  for (let i = 0; i < ring.length; i++) {
    const [a, b] = ring[i], [c, d] = ring[(i + 1) % ring.length];
    if ((b > y) !== (d > y) && x < a + (c - a) * (y - b) / (d - b)) inside = !inside;
  }
  return inside;
}

// The printed ink and tiny gaps between cardboard edges are wider than
// rounding error. Check the actual paths, independently of the rules graph.
function pathsTouch(a: Point[], b: Point[], tolerance: number) {
  function closeToEdge(points: Point[], boundary: Point[]) {
    return points.some(([px, py]) => boundary.some(([x, y], i) => {
      const [u, v] = boundary[(i + 1) % boundary.length];
      const dx = u - x, dy = v - y;
      const t = Math.max(0, Math.min(1, ((px - x) * dx + (py - y) * dy) / (dx * dx + dy * dy || 1)));
      return (px - x - t * dx) ** 2 + (py - y - t * dy) ** 2 <= tolerance ** 2;
    }));
  }
  return closeToEdge(a, b) || closeToEdge(b, a);
}

describe('printed island map', () => {
  it('places every printed land number inside its own outline', () => {
    for (const [board, geometry] of Object.entries(PRINTED_GEOMETRY)) {
      for (const land of Object.values(geometry.lands))
        expect(contains(land.points, land.labelPos), board + land.landNumber).toBe(true);
    }
  });
  it('places the standard two-board oceans at upper left and lower right, as on rulebook page 6', () => {
    const drawing = drawIsland(getIslandLayout(['A', 'B']));
    const [upper, lower] = [...drawing.oceans].sort((a, b) => a.label[1] - b.label[1]);
    const midX = drawing.bounds.x + drawing.bounds.width / 2;
    const midY = drawing.bounds.y + drawing.bounds.height / 2;
    expect(upper.label[0]).toBeLessThan(midX);
    expect(upper.label[1]).toBeLessThan(midY);
    expect(lower.label[0]).toBeGreaterThan(midX);
    expect(lower.label[1]).toBeGreaterThan(midY);
  });

  it.each(layouts.map(boards => ({boards})))('draws the legal land borders in layout $boards', ({boards}) => {
    const drawn = drawIsland(getIslandLayout(boards));
    const lands = buildInitialLands(boards, () => 'unit');
    const ids = Object.keys(drawn.lands);
    expect(ids.sort()).toEqual(Object.keys(lands).sort());
    for (const [index, id] of ids.entries()) {
      const land = drawn.lands[id];
      expect(contains(land.points, land.center), id + ' piece anchor').toBe(true);
      for (const other of ids.slice(index + 1)) {
        expect(pathsTouch(land.points, drawn.lands[other].points, 2.9), id + ' / ' + other)
          .toBe(lands[id].adjacentLandIds.includes(other));
      }
    }
  });

  it.each(layouts.map(boards => ({boards})))('keeps the printed Ocean and coast in the close-up for $boards', ({boards}) => {
    const layout = getIslandLayout(boards);
    const full = drawIsland(layout);
    for (const ocean of full.oceans) {
      const focus = drawIsland(layout, ocean.boardId);
      expect(focus.oceans).toEqual([ocean]);
      expect(Object.keys(focus.lands)).toHaveLength(8);
      expect(contains(ocean.points, ocean.label), ocean.boardId + ' Ocean emblem').toBe(true);
      for (const [id, land] of Object.entries(focus.lands)) {
        expect(land.center).toEqual(full.lands[id].center);
        expect(pathsTouch(land.points, ocean.points, 2.9), id + ' on Ocean').toBe(Number(id.split('-')[1]) <= 3);
      }
    }
  });
});

describe('Oceans in play', () => {
  it.each(layouts.map(boards => ({ boards })))('gives each Ocean of $boards a place for pieces inside its water', ({ boards }) => {
    const plain = drawIsland(getIslandLayout(boards));
    const drawn = withOceans(plain);
    expect(Object.keys(drawn.lands)).toHaveLength(boards.length * 9);
    for (const board of boards) expect(contains(drawn.lands[board + '-0'].points, drawn.lands[board + '-0'].center), board).toBe(true);
  });
});
