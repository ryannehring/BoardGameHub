import type { HotkeySpec } from '../../hub/CombatCutsceneShell';
import type { SetupWave } from '../../hub/useSetupChoreography';
import type { CobExpansions, GoodsTile, HexTile } from './types';

export interface RoundAnimState {
  key: string;
  phaseLetter: string;
  roundInPhase: number;
  whiteDie: 1 | 2 | 3 | 4 | 5 | 6;
  good: GoodsTile | null;
  stage: 'rolling' | 'flying' | 'landed';
  flight?: {
    startX: number;
    startY: number;
    endX: number;
    endY: number;
    started: boolean;
  };
}

export interface PendingStorageWarn {
  tile: HexTile;
  actionSummary: string;
  confirm: () => void;
}

export const GAME_ID = 'castles-of-burgundy';

export const COB_HOTKEYS: HotkeySpec[] = [
  { keys: ['1', '2'], label: 'Select your first or second Action Die' },
  { keys: ['E'], label: 'End Turn (when both dice are spent)' },
  { keys: ['P'], label: 'Peek Board during Region / Sale cutscene' },
  { keys: ['G'], label: 'Open Icon & Rules Guide' },
  { keys: ['C'], label: 'Toggle Action Cutscenes ON / OFF' },
  { keys: ['?'], label: 'Open or close Keyboard Hotkeys' },
  { keys: ['Esc'], label: 'Close modals or inspectors' },
];

export const COB_TV_HOTKEYS: HotkeySpec[] = [
  { keys: ['Q'], label: 'Show the join code' },
  { keys: ['F'], label: 'Full screen' },
  { keys: ['V'], label: 'Toggle Action Cutscenes ON / OFF' },
  { keys: ['P'], label: 'Peek at the board during a cutscene' },
  { keys: ['G'], label: 'Open Icon & Rules Guide' },
  { keys: ['?'], label: 'Open or close this list' },
  { keys: ['Esc'], label: 'Close popups' },
];

export interface CobClashEvent {
  id: number;
  title: string;
  subtitle: string;
  playerName: string;
  vpDelta: number;
  vpAfter: number;
  imgUrl: string;
  badge: string;
}

export const COB_SETUP_WAVES: readonly SetupWave[] = [
  { id: 'board', label: 'Unfolding Central Board & Estate Hex Grid…', delayMs: 0 },
  { id: 'depots', label: 'Stocking Numbered Depots & Black Market…', delayMs: 360 },
  { id: 'estates', label: 'Preparing Player Estates & Storage…', delayMs: 920 },
  { id: 'dice', label: 'Setting Turn Order, Dice & Round Controls…', delayMs: 1500 },
];

/** Phone layout: the depots and the estate cannot share a phone screen, so the match is split into views. */
export type PhoneTab = 'market' | 'estate' | 'table';

export const PHONE_TABS: readonly { id: PhoneTab; label: string }[] = [
  { id: 'market', label: 'Depots' },
  { id: 'estate', label: 'Estate' },
  { id: 'table', label: 'Players & Log' },
];

/**
 * Touch screens have no hover tooltip to say what a piece is before it is taken, so a tap on a
 * depot tile, Black Market tile or Goods stack opens the enlarged inspector with a confirm button.
 */
export type TouchPick =
  | { kind: 'depot'; depot: 1 | 2 | 3 | 4 | 5 | 6; tileId: string }
  | { kind: 'black'; tileId: string }
  | { kind: 'goods'; colorIndex: 1 | 2 | 3 | 4 | 5 | 6 };

/** A piece's take / buy / sell as the UI offers it: runnable with its cost label, or the reason it is unavailable. */
export type PieceAction =
  | { cta: string; run: () => void; blocked?: undefined }
  | { blocked: string; cta?: undefined; run?: undefined };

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
