import type { HotkeySpec } from '../../hub/CombatCutsceneShell';
import type { SetupWave } from '../../hub/useSetupChoreography';
import type { FactionId, OkcState, RegionId } from './types';

export type SetupMode = 'ai' | 'local' | 'lan';

export interface SeatDraft {
  name: string;
  faction: FactionId;
  isAi: boolean;
  aiDifficulty: 'normal' | 'veteran';
}

/** Phone-only table tabs: each shows one zone of the desktop three-column table. */
export type PhoneTab = 'map' | 'road' | 'councils' | 'realm' | 'log';

export type InspectTarget =
  | { kind: 'faction'; defId: string }
  | { kind: 'hq'; defId: string }
  | { kind: 'tactic'; defId: string }
  | { kind: 'kingdom'; defId: string };

export interface OkcClashEvent {
  id: number;
  regionId: RegionId;
  regionName: string;
  winnerId: string;
  winnerName: string;
  winnerFaction: FactionId;
  winnerStrength: number;
  runnerName: string;
  runnerFaction: FactionId;
  runnerStrength: number;
  summary: string;
}

export function phaseLabel(state: OkcState): string {
  switch (state.phase) {
    case 'spring_bids':
      return 'Spring 1/4 • Secret Bidding';
    case 'spring_resolve_bids':
      return 'Spring 2/4 • Resolve Bids on the Great Road';
    case 'spring_heralds':
      return 'Spring 3A • Place Heralds';
    case 'spring_region_cards':
      return 'Spring 3B • Deploy Secret Region Cards';
    case 'spring_actions':
      return 'Spring 4/4 • Spring Actions & Supporters';
    case 'summer_clash_order':
      return 'Summer 1/2 • Place Clash Markers I–III';
    case 'summer_clash_day':
      return `Summer 2/2 • Clash ${state.currentClashIndex + 1}/3 Day Step`;
    case 'summer_clash_tiebreak':
      return 'Summer • Clash Tiebreaker';
    case 'summer_claim_reward':
      return 'Summer • Claim Herald & Location Rewards';
    case 'autumn_actions':
      return 'Autumn • Govern, Journey & Site of Power';
    case 'game_over':
      return 'Final Tally • Crown Claimed';
  }
}

export function possessiveName(name: string): string {
  if (name === 'You') return 'Your';
  return name.endsWith('s') ? `${name}’` : `${name}’s`;
}

export const OKC_HOTKEYS: HotkeySpec[] = [
  { keys: ['1', '–', '9'], label: 'Select / deselect card in your Hand' },
  { keys: ['P'], label: 'Peek Board during Kingdom Clash cutscene' },
  { keys: ['G'], label: 'Open Rules & Card Compendium' },
  { keys: ['L'], label: 'Toggle Royal Chronicle drawer' },
  { keys: ['C'], label: 'Toggle Combat Cutscenes ON / OFF' },
  { keys: ['?'], label: 'Open or close Keyboard Hotkeys' },
  { keys: ['Esc'], label: 'Close modals or clear selected Hand card' },
];

export const OKC_SETUP_WAVES: readonly SetupWave[] = [
  {
    id: 'board',
    label: 'Unfolding the Realm Map (3 Regions & 6 Locations)…',
    delayMs: 0,
  },
  {
    id: 'sites',
    label: 'Stocking Sites of Power, Kingdom Deck & Great Road…',
    delayMs: 440,
  },
  {
    id: 'factions',
    label: 'Raising Faction HQs & Influence Tracks…',
    delayMs: 960,
  },
  {
    id: 'hand',
    label: 'Dealing Opening Faction Hand…',
    delayMs: 1520,
  },
];
