import { describe, expect, it } from 'vitest';
import { GRID_SIZE, PATCH_CATALOG } from './data';
import { canPlaceCells, transformCells } from './engine';
import { centeredOn, insideCloth, tryOut, turned, type Placing } from './placing';

const cloth = (covered: (row: number, col: number) => boolean = () => false) =>
  Array.from({ length: GRID_SIZE }, (_, row) => Array.from({ length: GRID_SIZE }, (__, col) => (covered(row, col) ? 'x' : null)));
const cellsOf = ({ patchId, rotation, flipped }: Placing) => transformCells(PATCH_CATALOG.find((p) => p.id === patchId)!.cells, rotation, flipped);
const lies = (p: Placing) => cellsOf(p).map(([r, c]) => [r + p.row, c + p.col]);
const inside = (p: Placing) => lies(p).every(([r, c]) => r >= 0 && c >= 0 && r < GRID_SIZE && c < GRID_SIZE);

describe('Trying out a patch', () => {
  it('puts every patch where it fits, turned if it has to be', () => {
    // Only the last column is empty: whatever is longer than it is wide has to stand up.
    const narrow = cloth((_, col) => col < GRID_SIZE - 2);
    for (const patch of PATCH_CATALOG) {
      expect(tryOut(cloth(), patch)).toEqual({ patchId: patch.id, rotation: 0, flipped: false, row: 0, col: 0 });
      const placing = tryOut(narrow, patch);
      expect(inside(placing)).toBe(true);
      const some = [false, true].some((flipped) => [0, 1, 2, 3].some((r) => {
        const cells = transformCells(patch.cells, r as Placing['rotation'], flipped);
        return narrow.some((line, row) => line.some((_, col) => canPlaceCells(narrow, cells, row, col)));
      }));
      expect(canPlaceCells(narrow, cellsOf(placing), placing.row, placing.col)).toBe(some);
    }
  });

  it('shows a patch that fits nowhere in the middle', () => {
    const placing = tryOut(cloth(() => true), PATCH_CATALOG[0]);
    expect(inside(placing)).toBe(true);
    expect(placing.row).toBeGreaterThan(1);
  });

  it('never lets a patch hang over the edge', () => {
    for (const patch of PATCH_CATALOG) {
      for (const at of [{ row: 0, col: 0 }, { row: 8, col: 8 }, { row: 0, col: 8 }, { row: -5, col: 20 }]) {
        expect(inside({ patchId: patch.id, rotation: 0, flipped: false, ...centeredOn(patch.cells, at) })).toBe(true);
        expect(inside({ patchId: patch.id, rotation: 0, flipped: false, ...insideCloth(patch.cells, at) })).toBe(true);
      }
    }
  });

  it('turns and flips a patch on the spot, and it ends where it began, also at the edge', () => {
    for (const patch of PATCH_CATALOG) {
      for (const middle of [{ row: 4, col: 4 }, { row: 0, col: 0 }, { row: 8, col: 8 }, { row: 3, col: 8 }]) {
        const start: Placing = { patchId: patch.id, rotation: 0, flipped: false, ...centeredOn(patch.cells, middle) };
        let placing = start;
        for (const rotation of [1, 2, 3, 0] as const) {
          placing = turned(patch, placing, { rotation });
          expect(inside(placing)).toBe(true);
        }
        expect(placing).toMatchObject(start);
        expect(turned(patch, turned(patch, start, { flipped: true }), { flipped: false })).toMatchObject(start);
      }
    }
  });
});
