import type { BoardTemplate, LandTemplate } from './boards';
import type { BoardId, TerrainType } from './types';

interface StartingPieces {
  dahan?: number;
  blight?: number;
  invader?: 'town' | 'city';
}

function land(
  landNumber: number,
  terrain: TerrainType,
  adjacentNumbers: number[],
  pieces: StartingPieces = {},
): LandTemplate {
  return {
    landNumber,
    terrain,
    isCoastal: landNumber <= 3,
    adjacentNumbers,
    initialDahan: pieces.dahan ?? 0,
    initialBlight: pieces.blight ?? 0,
    initialInvaders: pieces.invader ? [pieces.invader] : [],
  };
}

// Balanced faces A–D. The printed setup precedes the first Explore and expansion setup.
export const BOARD_TEMPLATES: Record<BoardId, BoardTemplate> = {
  A: {
    id: 'A',
    name: 'Board A',
    lands: [
      land(1, 'mountain', [2, 4, 5, 6]),
      land(2, 'wetlands', [1, 3, 4], { dahan: 1, invader: 'city' }),
      land(3, 'jungle', [2, 4], { dahan: 2 }),
      land(4, 'sands', [1, 2, 3, 5], { blight: 1 }),
      land(5, 'wetlands', [1, 4, 6, 7, 8]),
      land(6, 'mountain', [1, 5, 8], { dahan: 1 }),
      land(7, 'sands', [5, 8], { dahan: 2 }),
      land(8, 'jungle', [5, 6, 7], { invader: 'town' }),
    ],
  },
  B: {
    id: 'B',
    name: 'Board B',
    lands: [
      land(1, 'wetlands', [2, 4, 5, 6], { dahan: 1 }),
      land(2, 'mountain', [1, 3, 4], { invader: 'city' }),
      land(3, 'sands', [2, 4], { dahan: 2 }),
      land(4, 'jungle', [1, 2, 3, 5, 7], { blight: 1 }),
      land(5, 'sands', [1, 4, 6, 7]),
      land(6, 'wetlands', [1, 5, 7, 8], { invader: 'town' }),
      land(7, 'mountain', [4, 5, 6, 8], { dahan: 1 }),
      land(8, 'jungle', [6, 7], { dahan: 2 }),
    ],
  },
  C: {
    id: 'C',
    name: 'Board C',
    lands: [
      land(1, 'jungle', [2, 5, 6], { dahan: 1 }),
      land(2, 'sands', [1, 3, 4, 5], { invader: 'city' }),
      land(3, 'mountain', [2, 4], { dahan: 2 }),
      land(4, 'jungle', [2, 3, 5, 7]),
      land(5, 'wetlands', [1, 2, 4, 6, 7], { dahan: 2, blight: 1 }),
      land(6, 'sands', [1, 5, 7, 8], { dahan: 1 }),
      land(7, 'mountain', [4, 5, 6, 8], { invader: 'town' }),
      land(8, 'wetlands', [6, 7]),
    ],
  },
  D: {
    id: 'D',
    name: 'Board D',
    lands: [
      land(1, 'wetlands', [2, 5, 7, 8], { dahan: 2 }),
      land(2, 'jungle', [1, 3, 4, 5], { dahan: 1, invader: 'city' }),
      land(3, 'wetlands', [2, 4]),
      land(4, 'sands', [2, 3, 5, 6]),
      land(5, 'mountain', [1, 2, 4, 6, 7], { dahan: 1, blight: 1 }),
      land(6, 'jungle', [4, 5, 7]),
      land(7, 'sands', [1, 5, 6, 8], { dahan: 2, invader: 'town' }),
      land(8, 'mountain', [1, 7]),
    ],
  },
};
