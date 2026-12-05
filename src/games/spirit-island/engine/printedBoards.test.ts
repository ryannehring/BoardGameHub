import { describe, expect, it } from 'vitest';
import { buildInitialLands } from './boards';
import type { BoardId } from './types';

function startingLands(board: BoardId) {
  let unitId = 0;
  return buildInitialLands([board], () => String(++unitId));
}

describe('printed balanced boards', () => {
  it.each([
    ['A', 3, [2, 4]],
    ['B', 5, [1, 4, 6, 7]],
    ['C', 6, [1, 5, 7, 8]],
    ['D', 8, [1, 7]],
  ] as const)('follows the printed borders around %s%s', (board, number, neighbors) => {
    const land = startingLands(board)[`${board}-${number}`];
    const expectedIds = neighbors.map(neighbor => `${board}-${neighbor}`);
    expect([...land.adjacentLandIds].sort()).toEqual(expectedIds);
  });

  it.each([
    ['A', 2, 'wetlands', true, 1, 0, ['city']],
    ['B', 6, 'wetlands', false, 0, 0, ['town']],
    ['C', 5, 'wetlands', false, 2, 1, []],
    ['D', 5, 'mountain', false, 1, 1, []],
    ['D', 7, 'sands', false, 2, 0, ['town']],
    ['D', 8, 'mountain', false, 0, 0, []],
  ] as const)('uses the printed terrain, coast and setup in %s%s', (board, number, terrain, isCoastal, dahan, blight, invaders) => {
    const land = startingLands(board)[`${board}-${number}`];
    expect(land).toMatchObject({ terrain, isCoastal, dahan, blight });
    expect(land.invaders.map(unit => unit.type)).toEqual(invaders);
  });

  it.each(['A', 'B', 'C', 'D'] as const)('makes every printed border on board %s traversable both ways', board => {
    const lands = startingLands(board);
    for (const land of Object.values(lands)) {
      for (const neighbor of land.adjacentLandIds) {
        expect(lands[neighbor].adjacentLandIds).toContain(land.id);
      }
    }
  });
});
