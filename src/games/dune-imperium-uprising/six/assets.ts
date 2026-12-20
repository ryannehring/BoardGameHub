import { CONTRACTS } from './data';
import type { LeaderId, Seat } from './types';

const ROOT = '/assets/dune-imperium-uprising/six';

export const SIX_ASSETS = {
  board: `${ROOT}/board.webp`,
  emperorBoard: `${ROOT}/emperorBoard.webp`,
  fremenBoard: `${ROOT}/fremenBoard.webp`,
  imperiumBack: `${ROOT}/back/imperiumCardBack.webp`,
  intrigueBack: `${ROOT}/back/intrigueCardBack.webp`,
  conflict2Back: `${ROOT}/back/conflict2CardBack.webp`,
  conflict3Back: `${ROOT}/back/conflict3CardBack.webp`,
} as const;

const LEADER_FILES: Record<LeaderId, string> = {
  staban: 'stabanTuek', amber: 'amberMetulli', gurney: 'gurneyHalleck', margot: 'margotFenring', irulan: 'irulanCorrino',
  feyd: 'feydRauthaHarkonnen', jessica: 'jessica', muaddib: 'muadDib', shaddam: 'shaddamCorrino',
};
export const cardImg = (id: string) => `${ROOT}/card/${id}.webp`;
export const intrigueImg = (id: string) => `${ROOT}/intrigue/${id}.webp`;
export const conflictImg = (id: string) => `${ROOT}/conflict/${id}.webp`;
export const objectiveImg = (id: string) => `${ROOT}/objective/${id}.webp`;
export const contractImg = (id: string) => `${ROOT}/contract/${CONTRACTS[id]?.image ?? id}.webp`;
export const leaderImg = (id: LeaderId, flipped = false) => `${ROOT}/leader/${LEADER_FILES[id]}${id === 'jessica' && flipped ? '_back' : ''}.webp`;

/** Cool colours for Muad'Dib's team, warm ones for Shaddam's. */
export const SEAT_COLORS: Record<Seat, string> = { 0: '#38bdf8', 2: '#34d399', 4: '#a78bfa', 3: '#facc15', 1: '#f87171', 5: '#fb923c' };
