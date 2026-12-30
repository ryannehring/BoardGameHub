import type { MascotId } from './types';

const BASE = '/assets/foamhead-derby';

export const mascotArt = (id: MascotId) => `${BASE}/${id}.webp`;
export const cardArt = (artKey: string) => `${BASE}/cards/${artKey}.webp`;

export const DERBY_ART = {
  trackWide: `${BASE}/track-wide.webp`,
  trackPhone: `${BASE}/track-phone.webp`,
  crowd: `${BASE}/crowd.webp`,
  podium: `${BASE}/podium.webp`,
  playmat: `${BASE}/bg-tabletop.webp`,
  cardBack: `${BASE}/card-back.webp`,
  coin: `${BASE}/coin.webp`,
  envelope: `${BASE}/envelope.webp`,
  nachos: `${BASE}/nachos.webp`,
  cover: '/assets/hub/cover-foamhead-derby.webp',
} as const;

/*
 * Exact measurements from the official Hot Streak track mat (1898×638).
 * Orientation is right-to-left: Start is column 2 (right), Checkered Finish Line is at 10.27% (left).
 */
const COL_CENTERS: readonly number[] = [
  96.63, // col 0 (back edge, ★)
  89.85, // col 1
  83.05, // col 2 (START)
  76.23, // col 3 (after fold line #1)
  69.38, // col 4
  62.53, // col 5
  55.66, // col 6 (after fold line #2)
  48.76, // col 7 (★)
  41.94, // col 8
  35.10, // col 9
  28.23, // col 10 (final stretch start, after fold line #3)
  21.42, // col 11
  14.15, // col 12 (★, space right before finish line)
  5.10,  // col 13 (past checkered finish line, ★)
];

const LANE_CENTERS: readonly number[] = [12.5, 37.5, 62.5, 87.5];

/** Left-edge percentage of the folded mat covering columns `< FOLD_EDGES[foldLevel]`. */
export const FOLD_LINE_X: readonly number[] = [100, 79.66, 59.11, 31.64];

/** Center X (%) for a track column 0..13 (clamped safely for off-track OOB previews). */
export const colX = (col: number): number => {
  if (col < 0) return 104;
  if (col >= COL_CENTERS.length) return COL_CENTERS[COL_CENTERS.length - 1];
  return COL_CENTERS[col];
};

/** Center Y (%) for a lane 0..3 (clamped safely for off-track OOB previews). */
export const laneY = (lane: number): number => {
  if (lane < 0) return -10;
  if (lane >= LANE_CENTERS.length) return 110;
  return LANE_CENTERS[lane];
};
