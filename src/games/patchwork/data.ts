import type { CellCoord, PatchDef } from './types';

export const GRID_SIZE = 9;
export const TRACK_LAST_SPACE = 53;
export const STARTING_BUTTONS = 5;
export const BONUS_7X7_POINTS = 7;
export const EMPTY_SQUARE_PENALTY = 2;

/**
 * 9 Button Income positions along the 54-space (0..53) spiral Time Board.
 * Reaching or passing each threshold awards button income equal to the sum
 * of printed buttons on all patches currently stitched onto the player's quilt.
 */
export const BUTTON_INCOME_SPACES: readonly number[] = [
  5, 11, 17, 23, 29, 35, 41, 47, 53,
];

/**
 * 5 Special 1x1 Leather Patch positions on the central Time Board.
 * The first player to land on or pass each space immediately claims the
 * 1x1 leather patch and stitches it onto any open square on their quilt.
 */
export const LEATHER_PATCH_SPACES: readonly number[] = [20, 26, 32, 44, 50];

/**
 * Helper to turn ASCII art rows ('#' = filled, '.' = empty) into normalized [row, col] coords.
 */
function parseShape(rows: readonly string[]): readonly CellCoord[] {
  const raw: Array<[number, number]> = [];
  for (let r = 0; r < rows.length; r++) {
    const line = rows[r];
    for (let c = 0; c < line.length; c++) {
      if (line[c] === '#') raw.push([r, c]);
    }
  }
  const minR = Math.min(...raw.map(([r]) => r));
  const minC = Math.min(...raw.map(([, c]) => c));
  return raw
    .map(([r, c]): CellCoord => [r - minR, c - minC])
    .sort((a, b) => (a[0] !== b[0] ? a[0] - b[0] : a[1] - b[1]));
}

/**
 * Complete catalog of all 33 regular polyomino fabric patches in Uwe Rosenberg's Patchwork.
 * Patch #1 (1x2 domino, 2 buttons, 1 time, 0 income) anchors the Neutral Spool at setup.
 */
export const PATCH_CATALOG: readonly PatchDef[] = [
  // 1 — Starter 1x2 Domino (Neutral Spool anchor)
  {
    id: 'patch-01',
    index: 1,
    name: 'Indigo Starter Strip',
    fabricLabel: 'Indigo Sashiko',
    cells: parseShape(['##']),
    buttonCost: 2,
    timeCost: 1,
    buttonIncome: 0,
    color: '#2c5480',
    accent: '#d9e8f5',
    pattern: 'sashiko',
    isStarterAnchor: true,
  },
  // 2 — Corner Trimino (cheap)
  {
    id: 'patch-02',
    index: 2,
    name: 'Buttercup Corner',
    fabricLabel: 'Ochre Gingham',
    cells: parseShape(['#.', '##']),
    buttonCost: 1,
    timeCost: 3,
    buttonIncome: 0,
    color: '#c9932c',
    accent: '#fae8b6',
    pattern: 'gingham',
  },
  // 3 — Corner Trimino (fast)
  {
    id: 'patch-03',
    index: 3,
    name: 'Crimson Elbow',
    fabricLabel: 'Berry Polka',
    cells: parseShape(['#.', '##']),
    buttonCost: 3,
    timeCost: 1,
    buttonIncome: 0,
    color: '#a33544',
    accent: '#f7cfd4',
    pattern: 'polka',
  },
  // 4 — Straight Trimino
  {
    id: 'patch-04',
    index: 4,
    name: 'Sage Ribbon',
    fabricLabel: 'Sage Stripes',
    cells: parseShape(['###']),
    buttonCost: 2,
    timeCost: 2,
    buttonIncome: 0,
    color: '#4e7c59',
    accent: '#d1ead4',
    pattern: 'stripes',
  },
  // 5 — 2x2 Square
  {
    id: 'patch-05',
    index: 5,
    name: 'Tartan Cushion',
    fabricLabel: 'Highland Plaid',
    cells: parseShape(['##', '##']),
    buttonCost: 6,
    timeCost: 5,
    buttonIncome: 2,
    color: '#8f342c',
    accent: '#f4c76b',
    pattern: 'plaid',
  },
  // 6 — Straight Tetromino
  {
    id: 'patch-06',
    index: 6,
    name: 'River Runner',
    fabricLabel: 'Teal Herringbone',
    cells: parseShape(['####']),
    buttonCost: 3,
    timeCost: 3,
    buttonIncome: 1,
    color: '#266d74',
    accent: '#bfeae8',
    pattern: 'herringbone',
  },
  // 7 — L-Tetromino (balanced)
  {
    id: 'patch-07',
    index: 7,
    name: 'Cinnamon Boot',
    fabricLabel: 'Rust Tweed',
    cells: parseShape(['#..', '###']),
    buttonCost: 4,
    timeCost: 2,
    buttonIncome: 1,
    color: '#a8512b',
    accent: '#f6d2b6',
    pattern: 'tweed',
  },
  // 8 — L-Tetromino (rich)
  {
    id: 'patch-08',
    index: 8,
    name: 'Mulberry Bracket',
    fabricLabel: 'Plum Damask',
    cells: parseShape(['#..', '###']),
    buttonCost: 4,
    timeCost: 6,
    buttonIncome: 2,
    color: '#6e3b6e',
    accent: '#ecd0f0',
    pattern: 'damask',
  },
  // 9 — T-Tetromino
  {
    id: 'patch-09',
    index: 9,
    name: 'Meadow Tee',
    fabricLabel: 'Moss Floral',
    cells: parseShape(['.#.', '###']),
    buttonCost: 2,
    timeCost: 2,
    buttonIncome: 0,
    color: '#5a7e3a',
    accent: '#e4f0b8',
    pattern: 'floral',
  },
  // 10 — S-Tetromino (mid)
  {
    id: 'patch-10',
    index: 10,
    name: 'Cobalt Zigzag',
    fabricLabel: 'Denim Chevron',
    cells: parseShape(['.##', '##.']),
    buttonCost: 3,
    timeCost: 2,
    buttonIncome: 1,
    color: '#345e96',
    accent: '#cbe0fa',
    pattern: 'chevron',
  },
  // 11 — S-Tetromino (income powerhouse)
  {
    id: 'patch-11',
    index: 11,
    name: 'Royal Brocade Step',
    fabricLabel: 'Garnet Brocade',
    cells: parseShape(['.##', '##.']),
    buttonCost: 7,
    timeCost: 6,
    buttonIncome: 3,
    color: '#7f2440',
    accent: '#f7d188',
    pattern: 'damask',
  },
  // 12 — Straight Pentomino (5x1)
  {
    id: 'patch-12',
    index: 12,
    name: 'Golden Seam Bar',
    fabricLabel: 'Mustard Stripes',
    cells: parseShape(['#####']),
    buttonCost: 7,
    timeCost: 1,
    buttonIncome: 1,
    color: '#ba8422',
    accent: '#fcf0c0',
    pattern: 'stripes',
  },
  // 13 — Long L-Pentomino
  {
    id: 'patch-13',
    index: 13,
    name: 'Heirloom Sash',
    fabricLabel: 'Burgundy Plaid',
    cells: parseShape(['#...', '####']),
    buttonCost: 10,
    timeCost: 3,
    buttonIncome: 2,
    color: '#7c2929',
    accent: '#f5d29c',
    pattern: 'plaid',
  },
  // 14 — P-Pentomino (compact 5)
  {
    id: 'patch-14',
    index: 14,
    name: 'Apricot Mitten',
    fabricLabel: 'Peach Gingham',
    cells: parseShape(['##', '##', '#.']),
    buttonCost: 2,
    timeCost: 2,
    buttonIncome: 0,
    color: '#c96f44',
    accent: '#fde1ce',
    pattern: 'gingham',
  },
  // 15 — U-Pentomino
  {
    id: 'patch-15',
    index: 15,
    name: 'Harbor Cradle',
    fabricLabel: 'Navy Polka',
    cells: parseShape(['#.#', '###']),
    buttonCost: 1,
    timeCost: 2,
    buttonIncome: 0,
    color: '#2e476e',
    accent: '#d0e2f7',
    pattern: 'polka',
  },
  // 16 — X-Pentomino (Plus)
  {
    id: 'patch-16',
    index: 16,
    name: 'Clover Cross',
    fabricLabel: 'Emerald Diamond',
    cells: parseShape(['.#.', '###', '.#.']),
    buttonCost: 5,
    timeCost: 4,
    buttonIncome: 2,
    color: '#297254',
    accent: '#c2f0d9',
    pattern: 'diamond',
  },
  // 17 — T-Pentomino (Tall T)
  {
    id: 'patch-17',
    index: 17,
    name: 'Saffron Mallet',
    fabricLabel: 'Saffron Ikat',
    cells: parseShape(['###', '.#.', '.#.']),
    buttonCost: 7,
    timeCost: 2,
    buttonIncome: 2,
    color: '#c77c1e',
    accent: '#fce3b1',
    pattern: 'ikat',
  },
  // 18 — W-Pentomino (Stepped 5)
  {
    id: 'patch-18',
    index: 18,
    name: 'Velvet Staircase',
    fabricLabel: 'Amethyst Chevron',
    cells: parseShape(['#..', '##.', '.##']),
    buttonCost: 10,
    timeCost: 4,
    buttonIncome: 3,
    color: '#5a3a7a',
    accent: '#e5d4f7',
    pattern: 'chevron',
  },
  // 19 — Y-Pentomino (Asymmetric 5)
  {
    id: 'patch-19',
    index: 19,
    name: 'Thistle Branch',
    fabricLabel: 'Lavender Floral',
    cells: parseShape(['.#..', '####']),
    buttonCost: 3,
    timeCost: 4,
    buttonIncome: 1,
    color: '#7b5b92',
    accent: '#efe2f8',
    pattern: 'floral',
  },
  // 20 — N-Pentomino (Long Z)
  {
    id: 'patch-20',
    index: 20,
    name: 'Pine S-Curve',
    fabricLabel: 'Forest Herringbone',
    cells: parseShape(['##..', '.###']),
    buttonCost: 2,
    timeCost: 3,
    buttonIncome: 1,
    color: '#346646',
    accent: '#c5e8cf',
    pattern: 'herringbone',
  },
  // 21 — Free-Button 5-Cell Arch (Iconic 0-cost Patch!)
  {
    id: 'patch-21',
    index: 21,
    name: 'Homespun Remnant',
    fabricLabel: 'Oatmeal Linen',
    cells: parseShape(['.#.', '###', '#..']),
    buttonCost: 0,
    timeCost: 3,
    buttonIncome: 1,
    color: '#8a7356',
    accent: '#f5ebd9',
    pattern: 'tweed',
  },
  // 22 — V-Pentomino (Big Corner)
  {
    id: 'patch-22',
    index: 22,
    name: 'Rosewood Angle',
    fabricLabel: 'Rose Sashiko',
    cells: parseShape(['#..', '#..', '###']),
    buttonCost: 5,
    timeCost: 5,
    buttonIncome: 2,
    color: '#9c4355',
    accent: '#f8d2db',
    pattern: 'sashiko',
  },
  // 23 — 6-Cell Wide H / Saddle
  {
    id: 'patch-23',
    index: 23,
    name: 'Cottage Gate',
    fabricLabel: 'Slate Gingham',
    cells: parseShape(['#.#', '###', '#..']),
    buttonCost: 2,
    timeCost: 3,
    buttonIncome: 0,
    color: '#4c5f72',
    accent: '#d5e1ed',
    pattern: 'gingham',
  },
  // 24 — 6-Cell Crown / Bump Bar
  {
    id: 'patch-24',
    index: 24,
    name: 'Marigold Crown',
    fabricLabel: 'Gold Diamond',
    cells: parseShape(['.##.', '####']),
    buttonCost: 4,
    timeCost: 2,
    buttonIncome: 0,
    color: '#b88326',
    accent: '#fbe8b5',
    pattern: 'diamond',
  },
  // 25 — 6-Cell Double-Stair
  {
    id: 'patch-25',
    index: 25,
    name: 'Turquoise Terrace',
    fabricLabel: 'Turquoise Ikat',
    cells: parseShape(['##..', '.##.', '..##']),
    buttonCost: 1,
    timeCost: 5,
    buttonIncome: 1,
    color: '#287a82',
    accent: '#c2f0f2',
    pattern: 'ikat',
  },
  // 26 — 6-Cell Wide T-Spire
  {
    id: 'patch-26',
    index: 26,
    name: 'Scarlet Spindle',
    fabricLabel: 'Scarlet Plaid',
    cells: parseShape(['.#..', '####', '.#..']),
    buttonCost: 5,
    timeCost: 5,
    buttonIncome: 2,
    color: '#a3332d',
    accent: '#f9d4b4',
    pattern: 'plaid',
  },
  // 27 — 6-Cell Heavy Loom (Big Income Engine)
  {
    id: 'patch-27',
    index: 27,
    name: 'Sovereign Tapestry',
    fabricLabel: 'Royal Damask',
    cells: parseShape(['###', '###']),
    buttonCost: 10,
    timeCost: 5,
    buttonIncome: 3,
    color: '#2b4372',
    accent: '#f5d27a',
    pattern: 'damask',
  },
  // 28 — 6-Cell Split Arch
  {
    id: 'patch-28',
    index: 28,
    name: 'Orchard Trellis',
    fabricLabel: 'Olive Polka',
    cells: parseShape(['#..#', '####']),
    buttonCost: 1,
    timeCost: 4,
    buttonIncome: 1,
    color: '#6b7a32',
    accent: '#e7f0bc',
    pattern: 'polka',
  },
  // 29 — 6-Cell Twin Wing
  {
    id: 'patch-29',
    index: 29,
    name: 'Copper Butterfly',
    fabricLabel: 'Copper Herringbone',
    cells: parseShape(['##.', '.##', '.##']),
    buttonCost: 8,
    timeCost: 6,
    buttonIncome: 3,
    color: '#9e5328',
    accent: '#f8d9b8',
    pattern: 'herringbone',
  },
  // 30 — 7-Cell Grand H
  {
    id: 'patch-30',
    index: 30,
    name: 'Loom Frame',
    fabricLabel: 'Teal Sashiko',
    cells: parseShape(['#.#', '###', '#.#']),
    buttonCost: 2,
    timeCost: 1,
    buttonIncome: 0,
    color: '#2d6870',
    accent: '#c4e8eb',
    pattern: 'sashiko',
  },
  // 31 — 7-Cell Long Cross
  {
    id: 'patch-31',
    index: 31,
    name: 'Harvest Garland',
    fabricLabel: 'Terracotta Floral',
    cells: parseShape(['..#..', '#####', '..#..']),
    buttonCost: 1,
    timeCost: 4,
    buttonIncome: 1,
    color: '#b04d37',
    accent: '#f9d8cb',
    pattern: 'floral',
  },
  // 32 — 7-Cell Twin Peak
  {
    id: 'patch-32',
    index: 32,
    name: 'Bramble Canopy',
    fabricLabel: 'Plum Chevron',
    cells: parseShape(['.#.#.', '#####']),
    buttonCost: 3,
    timeCost: 6,
    buttonIncome: 2,
    color: '#6c426f',
    accent: '#ebd3ef',
    pattern: 'chevron',
  },
  // 33 — 8-Cell Grand Quilt Centerpiece
  {
    id: 'patch-33',
    index: 33,
    name: 'Grand Sampler Block',
    fabricLabel: 'Forest Tweed',
    cells: parseShape(['.##.', '####', '.##.']),
    buttonCost: 5,
    timeCost: 3,
    buttonIncome: 1,
    color: '#32634e',
    accent: '#d0eedf',
    pattern: 'tweed',
  },
];

export const PATCH_BY_ID: Readonly<Record<string, PatchDef>> = Object.fromEntries(
  PATCH_CATALOG.map((p) => [p.id, p])
);

export const LEATHER_PATCH_VISUAL = {
  id: 'leather',
  name: 'Special Leather Patch',
  fabricLabel: 'Stitched Saddle Leather',
  color: '#6b3f22',
  accent: '#e9c388',
  pattern: 'sashiko' as const,
};
