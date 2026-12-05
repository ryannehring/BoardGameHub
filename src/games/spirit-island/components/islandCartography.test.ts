import { describe, expect, it } from 'vitest';
import { buildInitialLands, getIslandLayout } from '../engine/boards';
import type { BoardId } from '../engine/types';
import { drawIsland } from './islandCartography';

const layouts: BoardId[][] = [['A'], ['B', 'A'], ['C', 'A', 'D'], ['D', 'B', 'A', 'C']];

describe('island map borders', () => {
  it.each(layouts.map(boards => ({ boards })))('shows every legal adjacency for $boards', ({ boards }) => {
    const lands = buildInitialLands(boards, () => 'unit');
    const drawing = drawIsland(getIslandLayout(boards));
    expect(Object.keys(drawing.lands).sort()).toEqual(Object.keys(lands).sort());
    for (const land of Object.values(lands)) {
      const neighbors = drawing.boundaries.flatMap(({ lands: [a, b] }) =>
        a === land.id ? [b] : b === land.id ? [a] : []);
      expect(neighbors.sort(), land.id).toEqual([...land.adjacentLandIds].sort());
    }
  });

  it.each(layouts.map(boards => ({ boards })))('places each ocean beyond its coastal lands in layout $boards', ({ boards }) => {
    const layout = getIslandLayout(boards);
    const stateLands = Object.values(buildInitialLands(boards, () => 'unit'));
    const drawing = drawIsland(layout);
    expect(drawing.oceans.map(ocean => ocean.boardId)).toEqual(boards);
    for (const ocean of drawing.oceans) {
      const placement = layout.placements.find(p => p.boardId === ocean.boardId)!;
      const coastal = stateLands.filter(land => land.boardId === ocean.boardId && land.isCoastal);
      expect(ocean.landIds).toEqual(coastal.map(land => land.id));
      const landY = coastal.flatMap(land => drawing.lands[land.id].points.map(point => point[1]));
      const [x, y] = ocean.label;
      if (placement.flipY) expect(y).toBeLessThan(Math.min(...landY));
      else expect(y).toBeGreaterThan(Math.max(...landY));
      for (const view of [drawing.bounds, drawing.boards[ocean.boardId]!]) {
        expect(x).toBeGreaterThan(view.x);
        expect(x).toBeLessThan(view.x + view.width);
        expect(y).toBeGreaterThan(view.y);
        expect(y).toBeLessThan(view.y + view.height);
      }
    }
  });
});
