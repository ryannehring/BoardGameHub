import type { MascotId } from './types';

const BASE = '/assets/foamhead-derby';

export type Pose = 'stand' | 'runa' | 'runb' | 'fall' | 'cheer';
export const POSES: readonly Pose[] = ['stand', 'runa', 'runb', 'fall', 'cheer'];

export const mascotArt = (id: MascotId, pose: Pose = 'stand') => `${BASE}/${id}-${pose}.webp`;

export const DERBY_ART = {
  trackWide: `${BASE}/track-wide.webp`,
  trackPhone: `${BASE}/track-phone.webp`,
  crowd: `${BASE}/crowd.webp`,
  podium: `${BASE}/podium.webp`,
  playmat: `${BASE}/bg-tabletop.webp`,
  cardBack: `${BASE}/card-back.webp`,
  coin: `${BASE}/coin.webp`,
  binoculars: `${BASE}/binoculars.webp`,
  envelope: `${BASE}/envelope.webp`,
  megaphone: `${BASE}/megaphone.webp`,
  nachos: `${BASE}/nachos.webp`,
  cover: '/assets/hub/cover-foamhead-derby.webp',
} as const;

/* Where things sit on the turf art, as shares of the image. Both boards use the same layout. */
const COLUMNS = 11;
const MARGIN_X = 0.035;
const MARGIN_Y = 0.055;

/** Middle of a space, in percent of the board's width. Space 0 is the start box, 10 the finish. */
export const spaceX = (space: number) => 100 * (MARGIN_X + ((space + 0.5) * (1 - 2 * MARGIN_X)) / COLUMNS);
/** Middle of a lane, in percent of the board's height. */
export const laneY = (lane: number) => 100 * (MARGIN_Y + ((lane + 0.5) * (1 - 2 * MARGIN_Y)) / 4);
