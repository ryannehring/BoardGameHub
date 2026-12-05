import type { BoardId, LandState, TerrainType } from './types';
import { BOARD_TEMPLATES } from './printedBoards';
import { getPrintedLayout } from './printedLayouts';

export { BOARD_TEMPLATES, getPrintedLayout as getIslandLayout };

export interface LandTemplate {
  landNumber: number;
  terrain: TerrainType;
  isCoastal: boolean;
  adjacentNumbers: number[];
  initialInvaders: ('explorer' | 'town' | 'city')[];
  initialDahan: number;
  initialBlight: number;
}

export interface BoardTemplate {
  id: BoardId;
  name: string;
  lands: LandTemplate[];
}

export function getBoardNeighbors(boardIds: BoardId[]): Record<string, string[]> {
  const neighbors: Record<string, string[]> = {};
  for (const boardId of boardIds) {
    for (const land of BOARD_TEMPLATES[boardId].lands) {
      neighbors[boardId + '-' + land.landNumber] = land.adjacentNumbers.map(number => boardId + '-' + number);
    }
  }
  for (const [a, b] of getPrintedLayout(boardIds).interBoardLinks) {
    neighbors[a].push(b);
    neighbors[b].push(a);
  }
  return neighbors;
}

export function buildInitialLands(
  boardIds: BoardId[],
  nextUnitId: () => string
): Record<string, LandState> {
  const neighbors = getBoardNeighbors(boardIds);
  const lands: Record<string, LandState> = {};

  for (const boardId of boardIds) {
    const tpl = BOARD_TEMPLATES[boardId];
    for (const l of tpl.lands) {
      const id = `${boardId}-${l.landNumber}`;
      lands[id] = {
        id,
        boardId,
        landNumber: l.landNumber,
        terrain: l.terrain,
        isCoastal: l.isCoastal,
        adjacentLandIds: neighbors[id],
        invaders: l.initialInvaders.map((type) => ({
          id: nextUnitId(),
          type,
          damage: 0,
        })),
        dahan: l.initialDahan,
        dahanDamage: 0,
        blight: l.initialBlight,
        presence: {},
        defend: 0,
        skipInvaderActions: false,
        dahanInvulnerable: false,
      };
    }
  }

  return lands;
}
