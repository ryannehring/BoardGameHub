import type { HotkeySpec } from '../../hub/CombatCutsceneShell';
import type { SetupWave } from '../../hub/useSetupChoreography';
import { COLOR_NAME, suitColors, type EternalDef } from './data';
import { placeProblem, twoCardProblem } from './engine';
import type {
  Card,
  Color,
  EternalState,
  Face,
  FieldRule,
  GameEvent,
  PlacedCard,
  RowId,
  Signal,
  StagePresetId,
} from './types';

export const GAME_ID = 'eternal-decks';

export const ETERNAL_HOTKEYS: HotkeySpec[] = [
  { keys: ['1', '–', '9'], label: 'Select / deselect card in your Hand' },
  { keys: ['P'], label: 'Peek Board during Eternal Awakening / Gem cutscene' },
  { keys: ['L'], label: 'Toggle Chronicle Log drawer' },
  { keys: ['G'], label: 'Open Field & Eternal Guide' },
  { keys: ['C'], label: 'Toggle Action Cutscenes ON / OFF' },
  { keys: ['?'], label: 'Open or close Keyboard Hotkeys' },
  { keys: ['Esc'], label: 'Close modals, log, or clear selected card' },
];

/** One play can cause several events; they share one cutscene. */
export interface EternalClashEvent {
  lead: GameEvent;
  events: GameEvent[];
}

export const ETERNAL_DECKS_SETUP_WAVES: readonly SetupWave[] = [
  { id: 'board', label: 'Unfolding Ouroboros Table & Revival Altar…', delayMs: 0 },
  { id: 'lanes', label: 'Laying 3 Woodblock Field Lanes…', delayMs: 380 },
  { id: 'eternals', label: 'Placing Sleeping Eternals & Flowing River…', delayMs: 940 },
  { id: 'hand', label: 'Dealing Opening Woodblock Hand…', delayMs: 1520 },
];

export const ENERGY: Record<Color, string> = {
  red: 'Passion',
  blue: 'Calm',
  green: 'Harmony',
  yellow: 'Challenge',
  purple: 'Inspiration',
};

export const FIELD_SHORT_TAG: Record<FieldRule, string> = {
  mountain: '↑ 1→9',
  cave: '↓ 9→1',
  camp: '◎ Open',
  valley: 'Evens 2·4·6·8',
  riverbank: 'Odds 1·3·5·7·9',
  forest: 'No neighbours ±1',
  desert: 'Steps of 1',
  grassland: '1–4 & 8–9',
  labyrinth: 'Mirror 8·5·5·8',
  lake: 'R→B→G→Y',
  swamp: 'R→B→G→Y, 1–5',
  castle: '↑ one colour',
  fog: 'One number',
  'lost-forest': 'One colour, 3 apart',
  festival: 'Open, 1–2 cards',
};

export const DIFF_CLASS: Record<StagePresetId, string> = {
  beginner: 'is-intro',
  valleys: 'is-standard',
  wilds: 'is-tactical',
  labyrinth: 'is-expert',
};

export interface SeatDraft {
  name: string;
  ai: boolean;
}

export function draftsFor(count: number): SeatDraft[] {
  if (count === 1) return [{ name: 'You', ai: false }];
  return Array.from({ length: count }, (_, index) => ({
    name: `Player ${index + 1}`,
    ai: index > 0,
  }));
}

export function nextSignal(at: Signal): Signal {
  const order: Signal[] = [null, 'top', 'mid', 'bot', 'river'];
  return order[(order.indexOf(at) + 1) % order.length] ?? null;
}

export function placedFace(slot: PlacedCard): Face {
  if (slot.card.kind !== 'number') return 'a';
  const [first, second] = suitColors(slot.card.suit);
  return slot.left === second && first !== second ? 'b' : 'a';
}

/** Why the selected card cannot enter this row, in a few words. */
export function getLaneBlockReason(state: EternalState, card: Card, rowId: RowId): string | null {
  const blocked = twoCardProblem(state);
  if (blocked) return blocked;
  const problems = (['a', 'b'] as Face[]).map((face) => placeProblem(state, card, rowId, face));
  return problems.includes(null) ? null : problems[0]!;
}

/** Compact curse summary for small phone chips, e.g. "No 5s · 7s" or "No Red · R/G". */
export function shortCurse(et: EternalDef): string {
  if (et.power) return et.family === 'E' ? 'Once only' : 'Helps';
  if (et.curseRare) return 'No Rares';
  if (et.curseNumbers.length) return `No ${et.curseNumbers.map((n) => `${n}s`).join(' · ')}`;
  return `No ${et.curseSuits
    .map((suit) => (suit === 'red-green' ? 'R/G' : suit === 'blue-yellow' ? 'B/Y' : COLOR_NAME[suit]))
    .join(' · ')}`;
}
