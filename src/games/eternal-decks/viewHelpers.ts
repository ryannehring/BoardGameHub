import type { HotkeySpec } from '../../hub/CombatCutsceneShell';
import type { SetupWave } from '../../hub/useSetupChoreography';
import { cardImage, ED_ASSETS, ETERNAL_BY_ID, ROW_IDS, suitColors } from './data';
import { placeProblem, twoCardProblem } from './engine';
import type { Card, EternalState, Face, PlacedCard, RowId, SkullSuit } from './types';

export const GAME_ID = 'eternal-decks';
export const THEME = 'temple';

export const ETERNAL_HOTKEYS: HotkeySpec[] = [
  { keys: ['1', '–', '9'], label: 'Pick a card of your hand, or put it back' },
  { keys: ['T', 'M', 'B', 'R'], label: 'Play the picked card on the top, middle or bottom lane, or put it in the River' },
  { keys: ['J'], label: 'Make a Jewel' },
  { keys: ['S'], label: 'Your goal: the Stars or the Keys' },
  { keys: ['G'], label: 'All the rules' },
  { keys: ['L'], label: 'What happened so far' },
  { keys: ['P'], label: 'Look at the table while a scene is open' },
  { keys: ['C'], label: 'Turn the scenes on or off' },
  { keys: ['Esc'], label: 'Close, or put the card back' },
  { keys: ['?'], label: 'This list' },
];

/** Each line stays long enough to be read. */
export const SETUP_LINE_MS = 1100;
export const ETERNAL_DECKS_SETUP_WAVES: readonly SetupWave[] = [
  { id: 'lanes', label: 'Three lanes for your cards', delayMs: 0 },
  { id: 'eternals', label: 'The Eternals go to sleep beside them', delayMs: SETUP_LINE_MS },
  { id: 'hand', label: 'Everybody gets three cards', delayMs: 2 * SETUP_LINE_MS },
];

/** The cards that can still turn up. They are loaded early, so that none of them is empty when it lands. */
export function picturesAhead({ players, sleeping, gkDeck, gkHand }: EternalState): string[] {
  const later = ROW_IDS.flatMap((row) => sleeping[row]).flatMap((id) => ETERNAL_BY_ID[id].deck.map(({ kind, suit, n }) =>
    kind === 'number' ? ED_ASSETS.card(suit!, n!) : kind === 'ability' ? ED_ASSETS.ability(id) : kind === 'skull' ? ED_ASSETS.skull(suit as SkullSuit) : ED_ASSETS.rare));
  const keeper = [...(gkDeck ?? []), ...(gkHand ?? [])].map(ED_ASSETS.gk);
  return [...new Set([...players.flatMap(({ deck }) => deck.map(cardImage)), ...later, ...keeper])];
}

export function placedFace(slot: PlacedCard): Face {
  if (slot.card.kind !== 'number') return 'a';
  const [first, second] = suitColors(slot.card.suit);
  return slot.left === second && first !== second ? 'b' : 'a';
}

/** Why the picked card cannot go on this lane, in a few words. */
export function laneProblem(state: EternalState, card: Card, rowId: RowId): string | null {
  const blocked = twoCardProblem(state);
  if (blocked) return blocked;
  const problems = (['a', 'b'] as Face[]).map((face) => placeProblem(state, card, rowId, face));
  return problems.includes(null) ? null : problems[0]!;
}
