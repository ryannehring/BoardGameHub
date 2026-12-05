import { BoardId, LandState, TerrainType } from './types';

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

export interface LandGeometry {
  landNumber: number;
  points: [number, number][];
  center: [number, number];
  labelPos: [number, number];
}

export const BOARD_WIDTH = 360;
export const BOARD_HEIGHT = 320;

// Clean seamless 8-land island board geometry where every shared border matches adjacentNumbers exactly.
export const BASE_LAND_GEOMETRIES: Record<number, LandGeometry> = {
  7: {
    landNumber: 7,
    points: [
      [18, 20],
      [182, 14],
      [184, 96],
      [128, 104],
      [12, 108],
    ],
    center: [98, 62],
    labelPos: [32, 38],
  },
  8: {
    landNumber: 8,
    points: [
      [182, 14],
      [342, 20],
      [348, 108],
      [242, 106],
      [184, 96],
    ],
    center: [264, 62],
    labelPos: [326, 38],
  },
  4: {
    landNumber: 4,
    points: [
      [12, 108],
      [128, 104],
      [108, 184],
      [14, 192],
    ],
    center: [64, 148],
    labelPos: [26, 126],
  },
  5: {
    landNumber: 5,
    points: [
      [128, 104],
      [184, 96],
      [242, 106],
      [254, 182],
      [222, 194],
      [142, 196],
      [108, 184],
    ],
    center: [182, 148],
    labelPos: [140, 122],
  },
  6: {
    landNumber: 6,
    points: [
      [242, 106],
      [348, 108],
      [348, 190],
      [254, 182],
    ],
    center: [300, 148],
    labelPos: [330, 126],
  },
  1: {
    landNumber: 1,
    points: [
      [14, 192],
      [108, 184],
      [142, 196],
      [126, 272],
      [18, 266],
    ],
    center: [74, 230],
    labelPos: [28, 210],
  },
  2: {
    landNumber: 2,
    points: [
      [142, 196],
      [222, 194],
      [238, 270],
      [126, 272],
    ],
    center: [182, 234],
    labelPos: [146, 214],
  },
  3: {
    landNumber: 3,
    points: [
      [222, 194],
      [254, 182],
      [348, 190],
      [342, 266],
      [238, 270],
    ],
    center: [290, 228],
    labelPos: [326, 208],
  },
};

export const INTRA_BOARD_ADJACENCY: Record<number, number[]> = {
  1: [2, 4, 5],
  2: [1, 3, 5],
  3: [2, 5, 6],
  4: [1, 5, 7],
  5: [1, 2, 3, 4, 6, 7, 8],
  6: [3, 5, 8],
  7: [4, 5, 8],
  8: [5, 6, 7],
};

// Authentic base-game modular boards A, B, C, D (2 of each terrain, 1 City, 1 Town, 1 Blight, 6 Dahan)
export const BOARD_TEMPLATES: Record<BoardId, BoardTemplate> = {
  A: {
    id: 'A',
    name: 'Board A',
    lands: [
      { landNumber: 1, terrain: 'mountain', isCoastal: true, adjacentNumbers: INTRA_BOARD_ADJACENCY[1], initialInvaders: [], initialDahan: 0, initialBlight: 0 },
      { landNumber: 2, terrain: 'wetlands', isCoastal: true, adjacentNumbers: INTRA_BOARD_ADJACENCY[2], initialInvaders: ['city'], initialDahan: 1, initialBlight: 0 },
      { landNumber: 3, terrain: 'jungle', isCoastal: true, adjacentNumbers: INTRA_BOARD_ADJACENCY[3], initialInvaders: [], initialDahan: 2, initialBlight: 0 },
      { landNumber: 4, terrain: 'sands', isCoastal: false, adjacentNumbers: INTRA_BOARD_ADJACENCY[4], initialInvaders: [], initialDahan: 0, initialBlight: 1 },
      { landNumber: 5, terrain: 'wetlands', isCoastal: false, adjacentNumbers: INTRA_BOARD_ADJACENCY[5], initialInvaders: [], initialDahan: 0, initialBlight: 0 },
      { landNumber: 6, terrain: 'mountain', isCoastal: false, adjacentNumbers: INTRA_BOARD_ADJACENCY[6], initialInvaders: [], initialDahan: 1, initialBlight: 0 },
      { landNumber: 7, terrain: 'sands', isCoastal: false, adjacentNumbers: INTRA_BOARD_ADJACENCY[7], initialInvaders: [], initialDahan: 2, initialBlight: 0 },
      { landNumber: 8, terrain: 'jungle', isCoastal: false, adjacentNumbers: INTRA_BOARD_ADJACENCY[8], initialInvaders: ['town'], initialDahan: 0, initialBlight: 0 },
    ],
  },
  B: {
    id: 'B',
    name: 'Board B',
    lands: [
      { landNumber: 1, terrain: 'wetlands', isCoastal: true, adjacentNumbers: INTRA_BOARD_ADJACENCY[1], initialInvaders: [], initialDahan: 1, initialBlight: 0 },
      { landNumber: 2, terrain: 'mountain', isCoastal: true, adjacentNumbers: INTRA_BOARD_ADJACENCY[2], initialInvaders: ['city'], initialDahan: 0, initialBlight: 0 },
      { landNumber: 3, terrain: 'sands', isCoastal: true, adjacentNumbers: INTRA_BOARD_ADJACENCY[3], initialInvaders: [], initialDahan: 2, initialBlight: 0 },
      { landNumber: 4, terrain: 'jungle', isCoastal: false, adjacentNumbers: INTRA_BOARD_ADJACENCY[4], initialInvaders: [], initialDahan: 0, initialBlight: 1 },
      { landNumber: 5, terrain: 'sands', isCoastal: false, adjacentNumbers: INTRA_BOARD_ADJACENCY[5], initialInvaders: [], initialDahan: 0, initialBlight: 0 },
      { landNumber: 6, terrain: 'wetlands', isCoastal: false, adjacentNumbers: INTRA_BOARD_ADJACENCY[6], initialInvaders: ['town'], initialDahan: 0, initialBlight: 0 },
      { landNumber: 7, terrain: 'mountain', isCoastal: false, adjacentNumbers: INTRA_BOARD_ADJACENCY[7], initialInvaders: [], initialDahan: 1, initialBlight: 0 },
      { landNumber: 8, terrain: 'jungle', isCoastal: false, adjacentNumbers: INTRA_BOARD_ADJACENCY[8], initialInvaders: [], initialDahan: 2, initialBlight: 0 },
    ],
  },
  C: {
    id: 'C',
    name: 'Board C',
    lands: [
      { landNumber: 1, terrain: 'jungle', isCoastal: true, adjacentNumbers: INTRA_BOARD_ADJACENCY[1], initialInvaders: [], initialDahan: 1, initialBlight: 0 },
      { landNumber: 2, terrain: 'sands', isCoastal: true, adjacentNumbers: INTRA_BOARD_ADJACENCY[2], initialInvaders: ['city'], initialDahan: 0, initialBlight: 0 },
      { landNumber: 3, terrain: 'mountain', isCoastal: true, adjacentNumbers: INTRA_BOARD_ADJACENCY[3], initialInvaders: [], initialDahan: 2, initialBlight: 0 },
      { landNumber: 4, terrain: 'jungle', isCoastal: false, adjacentNumbers: INTRA_BOARD_ADJACENCY[4], initialInvaders: [], initialDahan: 0, initialBlight: 0 },
      { landNumber: 5, terrain: 'wetlands', isCoastal: false, adjacentNumbers: INTRA_BOARD_ADJACENCY[5], initialInvaders: [], initialDahan: 2, initialBlight: 1 },
      { landNumber: 6, terrain: 'sands', isCoastal: false, adjacentNumbers: INTRA_BOARD_ADJACENCY[6], initialInvaders: [], initialDahan: 1, initialBlight: 0 },
      { landNumber: 7, terrain: 'mountain', isCoastal: false, adjacentNumbers: INTRA_BOARD_ADJACENCY[7], initialInvaders: ['town'], initialDahan: 0, initialBlight: 0 },
      { landNumber: 8, terrain: 'wetlands', isCoastal: false, adjacentNumbers: INTRA_BOARD_ADJACENCY[8], initialInvaders: [], initialDahan: 0, initialBlight: 0 },
    ],
  },
  D: {
    id: 'D',
    name: 'Board D',
    lands: [
      { landNumber: 1, terrain: 'wetlands', isCoastal: true, adjacentNumbers: INTRA_BOARD_ADJACENCY[1], initialInvaders: [], initialDahan: 2, initialBlight: 0 },
      { landNumber: 2, terrain: 'jungle', isCoastal: true, adjacentNumbers: INTRA_BOARD_ADJACENCY[2], initialInvaders: ['city'], initialDahan: 1, initialBlight: 0 },
      { landNumber: 3, terrain: 'wetlands', isCoastal: true, adjacentNumbers: INTRA_BOARD_ADJACENCY[3], initialInvaders: [], initialDahan: 0, initialBlight: 0 },
      { landNumber: 4, terrain: 'sands', isCoastal: false, adjacentNumbers: INTRA_BOARD_ADJACENCY[4], initialInvaders: [], initialDahan: 0, initialBlight: 0 },
      { landNumber: 5, terrain: 'mountain', isCoastal: false, adjacentNumbers: INTRA_BOARD_ADJACENCY[5], initialInvaders: [], initialDahan: 0, initialBlight: 1 },
      { landNumber: 6, terrain: 'jungle', isCoastal: false, adjacentNumbers: INTRA_BOARD_ADJACENCY[6], initialInvaders: [], initialDahan: 0, initialBlight: 0 },
      { landNumber: 7, terrain: 'sands', isCoastal: false, adjacentNumbers: INTRA_BOARD_ADJACENCY[7], initialInvaders: ['town'], initialDahan: 2, initialBlight: 0 },
      { landNumber: 8, terrain: 'mountain', isCoastal: false, adjacentNumbers: INTRA_BOARD_ADJACENCY[8], initialInvaders: [], initialDahan: 1, initialBlight: 0 },
    ],
  },
};

export interface BoardPlacement {
  boardId: BoardId;
  offsetX: number;
  offsetY: number;
  flipY: boolean; // true = Ocean on North edge, Inland on South edge
}

export interface IslandLayout {
  placements: BoardPlacement[];
  viewBoxWidth: number;
  viewBoxHeight: number;
  interBoardLinks: [string, string][];
}

export function getIslandLayout(boardIds: BoardId[]): IslandLayout {
  const count = boardIds.length;
  const gapX = 10;
  const gapY = 8;
  const padX = 16;
  const padY = 16;

  if (count === 1) {
    return {
      placements: [{ boardId: boardIds[0], offsetX: padX, offsetY: padY, flipY: false }],
      viewBoxWidth: BOARD_WIDTH + padX * 2,
      viewBoxHeight: BOARD_HEIGHT + padY * 2,
      interBoardLinks: [],
    };
  }

  if (count === 2) {
    const [b0, b1] = boardIds;
    return {
      placements: [
        { boardId: b0, offsetX: padX, offsetY: padY, flipY: false },
        { boardId: b1, offsetX: padX + BOARD_WIDTH + gapX, offsetY: padY, flipY: false },
      ],
      viewBoxWidth: BOARD_WIDTH * 2 + gapX + padX * 2,
      viewBoxHeight: BOARD_HEIGHT + padY * 2,
      interBoardLinks: [
        [`${b0}-8`, `${b1}-7`],
        [`${b0}-6`, `${b1}-4`],
        [`${b0}-3`, `${b1}-1`],
      ],
    };
  }

  if (count === 3) {
    const [b0, b1, b2] = boardIds;
    const totalW = BOARD_WIDTH * 2 + gapX + padX * 2;
    const b2X = Math.round((totalW - BOARD_WIDTH) / 2);
    return {
      placements: [
        { boardId: b0, offsetX: padX, offsetY: padY, flipY: true },
        { boardId: b1, offsetX: padX + BOARD_WIDTH + gapX, offsetY: padY, flipY: true },
        { boardId: b2, offsetX: b2X, offsetY: padY + BOARD_HEIGHT + gapY, flipY: false },
      ],
      viewBoxWidth: totalW,
      viewBoxHeight: BOARD_HEIGHT * 2 + gapY + padY * 2,
      interBoardLinks: [
        // Top pair side-by-side
        [`${b0}-8`, `${b1}-7`],
        [`${b0}-6`, `${b1}-4`],
        [`${b0}-3`, `${b1}-1`],
        // Top inland edges meet bottom inland edges
        [`${b0}-8`, `${b2}-7`],
        [`${b1}-7`, `${b2}-8`],
      ],
    };
  }

  // 4 boards: 2x2 archipelago surrounded by Ocean!
  const [b0, b1, b2, b3] = boardIds;
  return {
    placements: [
      { boardId: b0, offsetX: padX, offsetY: padY, flipY: true },
      { boardId: b1, offsetX: padX + BOARD_WIDTH + gapX, offsetY: padY, flipY: true },
      { boardId: b2, offsetX: padX, offsetY: padY + BOARD_HEIGHT + gapY, flipY: false },
      { boardId: b3, offsetX: padX + BOARD_WIDTH + gapX, offsetY: padY + BOARD_HEIGHT + gapY, flipY: false },
    ],
    viewBoxWidth: BOARD_WIDTH * 2 + gapX + padX * 2,
    viewBoxHeight: BOARD_HEIGHT * 2 + gapY + padY * 2,
    interBoardLinks: [
      // Top side-by-side
      [`${b0}-8`, `${b1}-7`],
      [`${b0}-6`, `${b1}-4`],
      [`${b0}-3`, `${b1}-1`],
      // Bottom side-by-side
      [`${b2}-8`, `${b3}-7`],
      [`${b2}-6`, `${b3}-4`],
      [`${b2}-3`, `${b3}-1`],
      // Inland north-south connections
      [`${b0}-7`, `${b2}-7`],
      [`${b0}-8`, `${b2}-8`],
      [`${b1}-7`, `${b3}-7`],
      [`${b1}-8`, `${b3}-8`],
    ],
  };
}

export function getTransformedLandGeometry(
  landNumber: number,
  placement: BoardPlacement
): {
  points: [number, number][];
  center: [number, number];
  labelPos: [number, number];
} {
  const base = BASE_LAND_GEOMETRIES[landNumber];
  const tx = (x: number) => x + placement.offsetX;
  const ty = (y: number) =>
    placement.flipY ? BOARD_HEIGHT - y + placement.offsetY : y + placement.offsetY;

  return {
    points: base.points.map(([x, y]) => [tx(x), ty(y)]),
    center: [tx(base.center[0]), ty(base.center[1])],
    labelPos: [tx(base.labelPos[0]), ty(base.labelPos[1])],
  };
}

export function buildInitialLands(
  boardIds: BoardId[],
  nextUnitId: () => string
): Record<string, LandState> {
  const layout = getIslandLayout(boardIds);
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
        adjacentLandIds: l.adjacentNumbers.map((n) => `${boardId}-${n}`),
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

  for (const [a, b] of layout.interBoardLinks) {
    if (lands[a] && lands[b]) {
      if (!lands[a].adjacentLandIds.includes(b)) lands[a].adjacentLandIds.push(b);
      if (!lands[b].adjacentLandIds.includes(a)) lands[b].adjacentLandIds.push(a);
    }
  }

  return lands;
}
