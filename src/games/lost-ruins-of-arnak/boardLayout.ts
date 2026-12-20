// Overlay coordinate maps for board.webp (Bird Temple side) and board-snake.webp (Snake Temple side), both 2000 x 2815.
// The two sides are printed identically outside the research track, so the maps above RESEARCH serve both.
// All values are percentages of the board image width (x, w) and height (y, h).
// Generated empirically by measuring the board image (see layout verification overlay).

import { BOARD_URL, SNAKE_BOARD_URL } from './assets';
import type { BirdSpaceId, BoardSide, ResearchSpaceId, SnakeSpaceId } from './types';

export interface Pt { x: number; y: number }
export interface Box { x: number; y: number; w: number; h: number }
export interface SiteLayout {
  tile: Box;
  idol: Pt;
  guardian: Box;
  spaces: Pt[];
}

export const BOARD_ASPECT = 2000 / 2815;

export interface ResearchSpaceLayout {
  /** Open parchment where the research tokens stand. */
  token: Pt;
  /** Printed frame of the (first) bonus tile. */
  bonus?: Box;
  /** The whole sheet of parchment, when the track is drawn from the printed art. */
  paper?: Box;
  /** Frames of a space that holds several bonus tiles, left to right. */
  bonusRow?: Box[];
  /** Frame of the assistant rescue stack. */
  rescue?: Box;
}

/** 6 card slots in the row below the moon track, left to right. */
export const CARD_ROW: Box[] = [
  { x: 1.0, y: 17.76, w: 12.6, h: 12.43 },
  { x: 18.0, y: 17.76, w: 12.6, h: 12.43 },
  { x: 35.1, y: 17.76, w: 12.6, h: 12.43 },
  { x: 52.25, y: 17.76, w: 12.6, h: 12.43 },
  { x: 69.2, y: 17.76, w: 12.6, h: 12.43 },
  { x: 86.3, y: 17.76, w: 12.6, h: 12.43 },
];

/** Moon staff positions I..V. */
export const STAFF: Pt[] = [
  { x: 15.75, y: 15.2 },
  { x: 32.8, y: 15.2 },
  { x: 49.9, y: 15.2 },
  { x: 67.0, y: 15.2 },
  { x: 84.1, y: 15.2 },
];

export const ARTIFACT_DECK: Box = { x: 1.0, y: 0.71, w: 12.6, h: 12.43 };
export const ARTIFACT_EXILE: Box = { x: 19.8, y: 2.42, w: 17.6, h: 9.02 };
export const FEAR_DECK: Box = { x: 43.6, y: 0.71, w: 12.6, h: 12.43 };
export const ITEM_EXILE: Box = { x: 62.4, y: 2.42, w: 17.6, h: 9.02 };
export const ITEM_DECK: Box = { x: 86.3, y: 0.71, w: 12.6, h: 12.43 };

/** 0-4: level-0 (L to R); 5-8: level-1 lower row; 9-12: level-1 upper row; 13-16: level-2. */
export const SITES: SiteLayout[] = [
  // 0: L0 camp (coins)
  {
    tile: { x: 2.25, y: 87.32, w: 10.85, h: 9.59 },
    idol: { x: 7.67, y: 91.15 },
    guardian: { x: 3.33, y: 87.89, w: 8.68, h: 6.17 },
    spaces: [{ x: 5.15, y: 98.12 }, { x: 9.75, y: 98.12 }],
  },
  // 1: L0 canyon (compasses)
  {
    tile: { x: 15.15, y: 85.61, w: 11.0, h: 9.7 },
    idol: { x: 20.65, y: 89.49 },
    guardian: { x: 16.25, y: 86.19, w: 8.8, h: 6.25 },
    spaces: [{ x: 18.0, y: 96.2 }, { x: 23.0, y: 96.2 }],
  },
  // 2: L0 sea tower (tablets)
  {
    tile: { x: 28.25, y: 84.26, w: 10.9, h: 9.7 },
    idol: { x: 33.7, y: 88.14 },
    guardian: { x: 29.34, y: 84.84, w: 8.72, h: 6.2 },
    spaces: [{ x: 31.15, y: 94.92 }, { x: 36.0, y: 94.92 }],
  },
  // 3: L0 snake cave (arrowhead)
  {
    tile: { x: 41.35, y: 85.54, w: 10.9, h: 9.77 },
    idol: { x: 46.8, y: 89.45 },
    guardian: { x: 42.44, y: 86.13, w: 8.72, h: 6.2 },
    spaces: [{ x: 44.25, y: 96.2 }, { x: 49.15, y: 96.2 }],
  },
  // 4: L0 bird cliff (jewel)
  {
    tile: { x: 54.35, y: 87.46, w: 10.9, h: 9.52 },
    idol: { x: 59.8, y: 91.27 },
    guardian: { x: 55.44, y: 88.03, w: 8.72, h: 6.2 },
    spaces: [{ x: 57.25, y: 98.12 }, { x: 62.15, y: 98.12 }],
  },
  // 5: L1 lower #1
  {
    tile: { x: 4.33, y: 71.51, w: 9.5, h: 8.53 },
    idol: { x: 9.0, y: 78.79 },
    guardian: { x: 5.28, y: 72.02, w: 7.6, h: 5.4 },
    spaces: [{ x: 9.1, y: 81.17 }],
  },
  // 6: L1 lower #2
  {
    tile: { x: 20.93, y: 68.13, w: 9.5, h: 8.53 },
    idol: { x: 25.75, y: 75.38 },
    guardian: { x: 21.88, y: 68.65, w: 7.6, h: 5.4 },
    spaces: [{ x: 25.75, y: 77.8 }],
  },
  // 7: L1 lower #3
  {
    tile: { x: 37.5, y: 70.69, w: 9.5, h: 8.53 },
    idol: { x: 42.25, y: 77.87 },
    guardian: { x: 38.45, y: 71.2, w: 7.6, h: 5.4 },
    spaces: [{ x: 42.25, y: 80.36 }],
  },
  // 8: L1 lower #4
  {
    tile: { x: 53.45, y: 71.15, w: 9.5, h: 8.53 },
    idol: { x: 58.15, y: 78.51 },
    guardian: { x: 54.4, y: 71.67, w: 7.6, h: 5.4 },
    spaces: [{ x: 58.15, y: 80.82 }],
  },
  // 9: L1 upper #1
  {
    tile: { x: 3.83, y: 54.92, w: 9.5, h: 8.53 },
    idol: { x: 8.6, y: 62.06 },
    guardian: { x: 4.78, y: 55.43, w: 7.6, h: 5.4 },
    spaces: [{ x: 8.6, y: 64.58 }],
  },
  // 10: L1 upper #2
  {
    tile: { x: 20.32, y: 53.64, w: 9.5, h: 8.53 },
    idol: { x: 25.0, y: 60.92 },
    guardian: { x: 21.27, y: 54.15, w: 7.6, h: 5.4 },
    spaces: [{ x: 25.0, y: 63.3 }],
  },
  // 11: L1 upper #3
  {
    tile: { x: 36.23, y: 56.06, w: 9.5, h: 8.53 },
    idol: { x: 40.9, y: 63.3 },
    guardian: { x: 37.17, y: 56.57, w: 7.6, h: 5.4 },
    spaces: [{ x: 40.9, y: 65.72 }],
  },
  // 12: L1 upper #4
  {
    tile: { x: 53.92, y: 56.41, w: 9.5, h: 8.53 },
    idol: { x: 58.65, y: 63.59 },
    guardian: { x: 54.88, y: 56.92, w: 7.6, h: 5.4 },
    spaces: [{ x: 58.5, y: 66.07 }],
  },
  // 13: L2 #1
  {
    tile: { x: 3.62, y: 37.51, w: 10.75, h: 8.67 },
    idol: { x: 7.75, y: 44.65 },
    guardian: { x: 4.7, y: 38.03, w: 8.6, h: 6.11 },
    spaces: [{ x: 8.85, y: 47.32 }],
  },
  // 14: L2 #2
  {
    tile: { x: 20.12, y: 36.55, w: 10.75, h: 8.67 },
    idol: { x: 24.25, y: 43.77 },
    guardian: { x: 21.2, y: 37.07, w: 8.6, h: 6.11 },
    spaces: [{ x: 25.4, y: 46.36 }],
  },
  // 15: L2 #3
  {
    tile: { x: 36.73, y: 34.78, w: 10.75, h: 8.67 },
    idol: { x: 40.75, y: 42.17 },
    guardian: { x: 37.8, y: 35.3, w: 8.6, h: 6.11 },
    spaces: [{ x: 42.15, y: 44.58 }],
  },
  // 16: L2 #4
  {
    tile: { x: 52.75, y: 37.73, w: 10.75, h: 8.67 },
    idol: { x: 57.0, y: 45.19 },
    guardian: { x: 53.83, y: 38.25, w: 8.6, h: 6.11 },
    spaces: [{ x: 58.15, y: 47.53 }],
  },
];

export const RESEARCH: Record<Exclude<BirdSpaceId, 'start' | 'temple'>, ResearchSpaceLayout> = {
  r1L: { token: { x: 74.7, y: 95.28 }, bonus: { x: 72.2, y: 93.5, w: 5.0, h: 3.55 } },
  r1R: { token: { x: 88.5, y: 95.28 }, bonus: { x: 86.0, y: 93.5, w: 5.0, h: 3.55 } },
  r2L: { token: { x: 72.35, y: 87.82 }, bonus: { x: 68.75, y: 86.04, w: 5.0, h: 3.55 } },
  r2R: { token: { x: 89.5, y: 87.82 }, bonus: { x: 79.75, y: 86.04, w: 5.15, h: 3.55 } },
  r3: { token: { x: 72.5, y: 80.36 }, bonus: { x: 78.0, y: 78.69, w: 5.25, h: 3.55 } },
  r4L: { token: { x: 71.5, y: 73.04 }, bonus: { x: 68.75, y: 71.23, w: 5.15, h: 3.66 } },
  r4M: { token: { x: 81.1, y: 73.04 }, bonus: { x: 78.25, y: 71.23, w: 5.25, h: 3.66 } },
  r4R: { token: { x: 90.45, y: 73.04 }, bonus: { x: 87.9, y: 71.23, w: 5.1, h: 3.66 } },
  r5: { token: { x: 71.0, y: 66.15 }, bonus: { x: 74.25, y: 64.3, w: 5.15, h: 3.62 } },
  r6L: { token: { x: 71.9, y: 59.4 }, bonus: { x: 69.4, y: 57.55, w: 5.0, h: 3.62 } },
  r6R: { token: { x: 89.5, y: 59.4 }, bonus: { x: 80.4, y: 57.55, w: 5.0, h: 3.62 } },
  r7L: { token: { x: 79.0, y: 52.58 }, bonus: { x: 69.25, y: 50.87, w: 5.25, h: 3.48 } },
  r7R: { token: { x: 89.05, y: 52.61 }, bonus: { x: 86.5, y: 50.87, w: 5.1, h: 3.48 } },
};

export const RESEARCH_START: Pt = { x: 80.75, y: 99.29 };

/** Lost Temple row spaces worth 23, 21, 20, 19 (left to right). */
export const TEMPLE_SLOTS: Pt[] = [
  { x: 72.5, y: 46.25 },
  { x: 77.6, y: 46.25 },
  { x: 82.75, y: 46.25 },
  { x: 87.85, y: 46.25 },
];

export const LOST_TEMPLE_BONUS: Box = { x: 93.65, y: 44.58, w: 5.1, h: 3.91 };

/** [11-pt top, 6-pt left, 6-pt right, 2-pt left, 2-pt middle, 2-pt right] */
export const TEMPLE_TILES: Box[] = [
  { x: 76.9, y: 31.33, w: 8.0, h: 3.77 },
  { x: 72.75, y: 35.88, w: 8.15, h: 3.2 },
  { x: 81.25, y: 35.88, w: 8.25, h: 3.2 },
  { x: 68.25, y: 39.86, w: 8.4, h: 2.59 },
  { x: 76.9, y: 39.86, w: 8.2, h: 2.59 },
  { x: 85.4, y: 39.86, w: 8.25, h: 2.59 },
];

export const RESEARCH_REWARD_ROWS: { row: 1 | 2 | 3 | 4 | 5 | 6 | 7; glass: Pt; book: Pt }[] = [
  { row: 1, glass: { x: 96.25, y: 93.25 }, book: { x: 96.25, y: 96.8 } },
  { row: 2, glass: { x: 96.25, y: 85.9 }, book: { x: 96.25, y: 89.24 } },
  { row: 3, glass: { x: 96.25, y: 78.58 }, book: { x: 96.25, y: 82.06 } },
  { row: 4, glass: { x: 96.25, y: 71.12 }, book: { x: 96.25, y: 74.25 } },
  { row: 5, glass: { x: 96.25, y: 64.48 }, book: { x: 96.15, y: 67.67 } },
  { row: 6, glass: { x: 96.25, y: 57.83 }, book: { x: 96.15, y: 60.92 } },
  { row: 7, glass: { x: 96.15, y: 50.87 }, book: { x: 96.15, y: 54.0 } },
];

/** Snake Temple side, measured on board-snake.webp. */
export const SNAKE_RESEARCH: Record<Exclude<SnakeSpaceId, 'start' | 'temple'>, ResearchSpaceLayout> = {
  r1L: {
    token: { x: 76.45, y: 95.64 },
    paper: { x: 67.31, y: 93.38, w: 12.49, h: 4.59 },
  },
  r1R: {
    token: { x: 84.59, y: 95.64 },
    paper: { x: 81.12, y: 93.38, w: 12.51, h: 4.59 },
  },
  r2L: {
    token: { x: 74.54, y: 88.75 },
    paper: { x: 67.17, y: 86.24, w: 8.14, h: 5.03 },
    bonus: { x: 68.72, y: 86.98, w: 5.05, h: 3.63 },
  },
  r2M: {
    token: { x: 77.29, y: 88.75 },
    paper: { x: 76.36, y: 86.24, w: 8.37, h: 5.03 },
    bonus: { x: 78.32, y: 86.98, w: 5.07, h: 3.63 },
  },
  r2R: {
    token: { x: 92.96, y: 89.77 },
    paper: { x: 85.69, y: 86.24, w: 7.99, h: 5.03 },
    bonus: { x: 87.05, y: 86.98, w: 5.08, h: 3.63 },
  },
  r3L: {
    token: { x: 76.69, y: 82.04 },
    paper: { x: 67.07, y: 79.32, w: 12.54, h: 4.93 },
    bonus: { x: 68.72, y: 79.95, w: 5.05, h: 3.57 },
  },
  r3R: {
    token: { x: 84.11, y: 82.04 },
    paper: { x: 81.0, y: 79.32, w: 12.68, h: 4.93 },
    bonus: { x: 87.13, y: 79.95, w: 5.05, h: 3.57 },
  },
  r4: {
    token: { x: 89.38, y: 74.13 },
    paper: { x: 67.24, y: 71.1, w: 26.56, h: 6.09 },
    rescue: { x: 75.02, y: 71.24, w: 10.29, h: 5.8 },
  },
  r5L: {
    token: { x: 77.17, y: 66.65 },
    paper: { x: 67.07, y: 64.27, w: 14.36, h: 4.85 },
    bonus: { x: 68.72, y: 64.95, w: 5.05, h: 3.54 },
  },
  r5R: {
    token: { x: 85.07, y: 66.65 },
    paper: { x: 82.91, y: 64.27, w: 10.77, h: 4.85 },
    bonus: { x: 87.15, y: 64.95, w: 5.05, h: 3.54 },
  },
  r6L: {
    token: { x: 74.78, y: 59.85 },
    paper: { x: 67.41, y: 57.38, w: 8.37, h: 4.93 },
    bonus: { x: 68.72, y: 58.08, w: 5.03, h: 3.64 },
  },
  r6R: {
    token: { x: 80.52, y: 59.85 },
    paper: { x: 77.36, y: 57.38, w: 15.96, h: 4.93 },
    bonus: { x: 83.44, y: 58.08, w: 5.03, h: 3.64 },
  },
  r7: {
    token: { x: 75.98, y: 52.71 },
    paper: { x: 67.36, y: 50.29, w: 26.08, h: 4.97 },
    bonusRow: [
      { x: 68.72, y: 50.92, w: 5.1, h: 3.62 },
      { x: 78.13, y: 50.92, w: 5.05, h: 3.62 },
      { x: 87.05, y: 50.92, w: 5.08, h: 3.62 },
    ],
  },
};

/** Pixel crop of the temple picture, its 6 tile outlines and the 3 cost plaques (2000 x 2815 board). */
const TEMPLE_CROP: Box = { x: 1332, y: 865, w: 668, h: 395 };

/** What the table needs to draw one side of the board. */
export interface BoardLayout {
  image: string;
  templeCrop: Box;
  templeTiles: Box[];
  research: Partial<Record<ResearchSpaceId, ResearchSpaceLayout>>;
  /** Research rows from the top down, spaces left to right. */
  trackRows: { row: number; spaces: ResearchSpaceId[] }[];
}

export const BOARD_LAYOUTS: Record<BoardSide, BoardLayout> = {
  bird: {
    image: BOARD_URL,
    templeCrop: TEMPLE_CROP,
    templeTiles: TEMPLE_TILES,
    research: RESEARCH,
    trackRows: [
      { row: 7, spaces: ['r7L', 'r7R'] },
      { row: 6, spaces: ['r6L', 'r6R'] },
      { row: 5, spaces: ['r5'] },
      { row: 4, spaces: ['r4L', 'r4M', 'r4R'] },
      { row: 3, spaces: ['r3'] },
      { row: 2, spaces: ['r2L', 'r2R'] },
      { row: 1, spaces: ['r1L', 'r1R'] },
    ],
  },
  snake: {
    image: SNAKE_BOARD_URL,
    templeCrop: TEMPLE_CROP,
    templeTiles: TEMPLE_TILES,
    research: SNAKE_RESEARCH,
    trackRows: [
      { row: 7, spaces: ['r7'] },
      { row: 6, spaces: ['r6L', 'r6R'] },
      { row: 5, spaces: ['r5L', 'r5R'] },
      { row: 4, spaces: ['r4'] },
      { row: 3, spaces: ['r3L', 'r3R'] },
      { row: 2, spaces: ['r2L', 'r2M', 'r2R'] },
      { row: 1, spaces: ['r1L', 'r1R'] },
    ],
  },
};
