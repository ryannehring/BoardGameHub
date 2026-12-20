/** Art for the printed 1–4 player game. Cards shared with the six-player game use its scans. */
import { SIX_ASSETS, conflictImg as sixConflictImg, objectiveImg as sixObjectiveImg } from '../six/assets';
import { CONFLICT_ONE } from './data';

export { cardImg, contractImg, intrigueImg, leaderImg } from '../six/assets';

const ROOT = '/assets/dune-imperium-uprising/std';
const ONE = new Set(CONFLICT_ONE.map((c) => c.id));

export const STD_ASSETS = {
  board: `${ROOT}/board.webp`,
  conflict2Back: SIX_ASSETS.conflict2Back,
  conflict3Back: SIX_ASSETS.conflict3Back,
} as const;
export const conflictImg = (id: string) => (ONE.has(id) ? `${ROOT}/conflict/${id}.webp` : sixConflictImg(id));
export const objectiveImg = (id: string) => (id === 'ornithopter1to3p' ? `${ROOT}/objective/${id}.webp` : sixObjectiveImg(id));

/** Player colours: red, green, blue and yellow, as in the box. */
export const SEAT_COLORS = ['#ef4444', '#22c55e', '#60a5fa', '#facc15'];
