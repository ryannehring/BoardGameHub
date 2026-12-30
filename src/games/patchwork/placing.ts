import { GRID_SIZE } from './data';
import { canPlaceCells, transformCells } from './engine';
import type { CellCoord, PatchDef } from './types';

/* A patch that somebody is trying out on their cloth. Nothing is bought before "Stitch". */

export interface Spot { row: number; col: number }

/** `row` and `col` are its top left square on the cloth. */
export interface Placing extends Spot {
  patchId: string;
  rotation: 0 | 1 | 2 | 3;
  flipped: boolean;
  /** Where it would lie if the cloth had no edge. So a patch at the edge is back in its place after four turns. */
  beyond?: Spot;
}

type Grid = Array<Array<string | null>>;

const sizeOf = (cells: readonly CellCoord[]) => ({
  rows: Math.max(...cells.map(([r]) => r)) + 1,
  cols: Math.max(...cells.map(([, c]) => c)) + 1,
});

/** Moved into the cloth, so that it never hangs over the edge. */
export function insideCloth(cells: readonly CellCoord[], { row, col }: Spot): Spot {
  const { rows, cols } = sizeOf(cells);
  const keep = (at: number, size: number) => Math.max(0, Math.min(GRID_SIZE - size, at));
  return { row: keep(row, rows), col: keep(col, cols) };
}

/** Where a patch lies when its middle is on this square. */
export function centeredOn(cells: readonly CellCoord[], { row, col }: Spot): Spot {
  const { rows, cols } = sizeOf(cells);
  return insideCloth(cells, { row: row - Math.floor((rows - 1) / 2), col: col - Math.floor((cols - 1) / 2) });
}

/** The first place where it fits, turned if it has to be. If it fits nowhere, it lies in the middle. */
export function tryOut(grid: Grid, patch: PatchDef): Placing {
  for (const flipped of [false, true]) {
    for (const rotation of [0, 1, 2, 3] as const) {
      const cells = transformCells(patch.cells, rotation, flipped);
      for (let row = 0; row < GRID_SIZE; row++) {
        for (let col = 0; col < GRID_SIZE; col++) {
          if (canPlaceCells(grid, cells, row, col)) return { patchId: patch.id, rotation, flipped, row, col };
        }
      }
    }
  }
  return { patchId: patch.id, rotation: 0, flipped: false, ...centeredOn(patch.cells, { row: 4, col: 4 }) };
}

/** Turned or flipped around its own middle, so that it stays under the finger. */
export function turned(patch: PatchDef, placing: Placing, change: Partial<Pick<Placing, 'rotation' | 'flipped'>>): Placing {
  const next = { ...placing, ...change };
  const before = sizeOf(transformCells(patch.cells, placing.rotation, placing.flipped));
  const cells = transformCells(patch.cells, next.rotation, next.flipped);
  const after = sizeOf(cells);
  const from = placing.beyond ?? placing;
  const beyond = {
    row: from.row + Math.trunc((before.rows - after.rows) / 2),
    col: from.col + Math.trunc((before.cols - after.cols) / 2),
  };
  return { ...next, beyond, ...insideCloth(cells, beyond) };
}
