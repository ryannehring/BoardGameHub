import type React from 'react';
import type { HotkeySpec } from '../../hub/CombatCutsceneShell';
import type { SetupWave } from '../../hub/useSetupChoreography';
import { REGION_ORDER } from './data';
import type { FactionId, RegionId, WonderState } from './types';

export const FACTIONS: FactionId[] = ['alice', 'hatter', 'queen', 'jabberwock', 'cheshire'];

/** Each line stays long enough to be read. */
const SETUP_LINE_MS = 1200;
export const SETUP_WAVES: readonly SetupWave[] = [
  { id: 'board', label: 'The table is laid', delayMs: 0 },
  { id: 'regions', label: 'Every region gets its points', delayMs: SETUP_LINE_MS },
  { id: 'tea', label: 'Sixteen cups of tea are poured', delayMs: 2 * SETUP_LINE_MS },
];
export const SETUP_SETTLE_MS = SETUP_LINE_MS;

export const HOTKEYS: HotkeySpec[] = [
  { keys: ['D'], label: 'Draw a chip in a battle' },
  { keys: ['H'], label: 'Stop in a battle' },
  { keys: ['G'], label: 'All the rules' },
  { keys: ['L'], label: 'What happened so far' },
  { keys: ['P'], label: 'Look at the table while a pop-up is open' },
  { keys: ['C'], label: 'Pop-ups after a battle on or off' },
  { keys: ['Esc'], label: 'Close, or choose another cup' },
  { keys: ['?'], label: 'This list' },
];

/*
 * The tea table: 16 cups clockwise around the rim, with the Head of the table in the middle of the upper side
 * and the tray in the middle of the lower one. Wide on a laptop, high on a phone.
 */
type Cell = readonly [col: number, row: number];
export interface Ring { cols: number; rows: number; head: Cell; tray: Cell; cups: readonly Cell[] }

export const WIDE_RING: Ring = {
  cols: 7, rows: 4, head: [3, 0], tray: [3, 3],
  cups: [[4, 0], [5, 0], [6, 0], [6, 1], [6, 2], [6, 3], [5, 3], [4, 3], [2, 3], [1, 3], [0, 3], [0, 2], [0, 1], [0, 0], [1, 0], [2, 0]],
};
export const HIGH_RING: Ring = {
  cols: 5, rows: 6, head: [2, 0], tray: [2, 5],
  cups: [[3, 0], [4, 0], [4, 1], [4, 2], [4, 3], [4, 4], [4, 5], [3, 5], [1, 5], [0, 5], [0, 4], [0, 3], [0, 2], [0, 1], [0, 0], [1, 0]],
};

export const cellStyle = ([col, row]: Cell): React.CSSProperties => ({ gridColumn: col + 1, gridRow: row + 1 });

/** Where a leader stands: with the feet near the lower edge of the place, and at the Head of the table above its name. */
export const standStyle = ({ cols, rows, head, cups }: Ring, pos: number, shift = 0): React.CSSProperties => {
  const [col, row] = pos < 0 ? head : cups[pos];
  return { left: `${((col + 0.5 + shift) / cols) * 100}%`, top: `${((row + (pos < 0 ? 0.30 : 0.94)) / rows) * 100}%` };
};

/** The regions in the order in which they are fought for. */
export function warOrder({ token, closed }: Pick<WonderState, 'token' | 'closed'>): RegionId[] {
  const open = REGION_ORDER.filter((region) => region !== closed);
  const start = Math.max(0, open.indexOf(token));
  return [...open.slice(start), ...open.slice(0, start)];
}

export const isWar = ({ phase }: Pick<WonderState, 'phase'>): boolean => phase !== 'tea' && phase !== 'venture' && phase !== 'game-over';
