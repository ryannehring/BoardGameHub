import type { HotkeySpec } from '../../hub/CombatCutsceneShell';
import type { SetupWave } from '../../hub/useSetupChoreography';
import type { CobExpansions, CobPendingAction } from './types';

export const GAME_ID = 'castles-of-burgundy';

/** Rooms and matches against the computer. */
export const BOT_NAMES = ['Claire', 'Henri', 'Luc'];
export const FIRST_ESTATE = 'estate_1';

export const initials = (name: string): string => name.trim().slice(0, 2).toUpperCase() || '?';

export type DepotNumber = 1 | 2 | 3 | 4 | 5 | 6;
export const DEPOT_NUMBERS: readonly DepotNumber[] = [1, 2, 3, 4, 5, 6];
/** Where a tile on offer lies. */
export type TileSource = DepotNumber | 'black' | 'inn';

export const COB_HOTKEYS: HotkeySpec[] = [
  { keys: ['1', '2', '3'], label: 'Pick a tile from your storage' },
  { keys: ['Enter'], label: 'Place it on the marked space' },
  { keys: ['W'], label: 'Get workers for a die' },
  { keys: ['E'], label: 'End your turn, when both dice are used' },
  { keys: ['L'], label: 'What happened so far' },
  { keys: ['G'], label: 'All the rules' },
  { keys: ['C'], label: 'Pop-ups about points: on or off' },
  { keys: ['P'], label: 'Look at the board while a pop-up is open' },
  { keys: ['Esc'], label: 'Close, or put the tile back' },
  { keys: ['?'], label: 'This list' },
];

export const COB_TV_HOTKEYS: HotkeySpec[] = [
  { keys: ['Q'], label: 'Show the code to join' },
  { keys: ['F'], label: 'Full screen' },
  { keys: ['G'], label: 'All the rules' },
  { keys: ['V'], label: 'Pop-ups about points: on or off' },
  { keys: ['P'], label: 'Look at the board while a pop-up is open' },
  { keys: ['Esc'], label: 'Close' },
  { keys: ['?'], label: 'This list' },
];

export const COB_SETUP_WAVES: readonly SetupWave[] = [
  { id: 'board', label: 'Laying out the board…', delayMs: 0 },
  { id: 'depots', label: 'New tiles for the depots and the Black Market…', delayMs: 360 },
  { id: 'estates', label: 'An estate for everybody…', delayMs: 920 },
  { id: 'dice', label: 'Workers, silver and two dice each…', delayMs: 1500 },
];

/** The depots and the estate do not fit on a phone together, so it shows one after the other. */
export type PhoneTab = 'market' | 'estate' | 'table';

export const PHONE_TABS: readonly { id: PhoneTab; label: string }[] = [
  { id: 'market', label: 'Depots' },
  { id: 'estate', label: 'Estate' },
  { id: 'table', label: 'Players' },
];

/** Where a phone player makes this choice, or null for a choice that opens a window of its own. */
export function phoneViewFor(pending: CobPendingAction): PhoneTab | null {
  switch (pending.type) {
    case 'building_take_tile':
    case 'ship_choose_depot':
      return 'market';
    case 'building_city_hall_place':
    case 'choose_start_castle':
      return 'estate';
    default:
      return null;
  }
}

/** Lobby settings travel as plain JSON, so only known switches are read back. */
export function readLobbyExpansions(settings: Record<string, unknown> | undefined): CobExpansions {
  const raw = (settings?.expansions ?? {}) as Record<string, unknown>;
  return {
    bonusTiles: raw.bonusTiles === true,
    whiteCastles: raw.whiteCastles === true,
    inns: raw.inns === true,
    shields: raw.shields === true,
  };
}

export const readPhases = (settings: Record<string, unknown> | undefined): 3 | 5 => (settings?.totalPhases === 3 ? 3 : 5);
