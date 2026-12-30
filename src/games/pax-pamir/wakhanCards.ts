import { nextStateRandom, shuffleArray } from '../../hub/random';
import { ALL_BORDERS, COALITIONS, REGIONS, bordersOf, prizeOf } from './data';
import type { Card, Coalition, CourtCard, PamirState, RegionId, WakhanState } from './types';

/**
 * Wakhan's 24 AI cards and the choices every part of her turn shares: the draw, the two
 * arrows, pragmatic loyalty and card priority. Her decisions live in `wakhan.ts`.
 *
 * Card data checked against two independent transcriptions and the card-front scans:
 * FransBongers/bga-pax-pamir (material.inc.php), SimonKarfunkel/PP2E_WakhanCompanion
 * and danielhlima/Wakhan-Pax-Pamir-Deck-Simulator.
 */
export type WakhanLine =
  | 'tax'
  | 'build'
  | 'move'
  | 'betray'
  | 'battle'
  | 'battle-spies'
  | 'radicalize'
  | 'military-if-favored'
  | 'economic-if-political'
  | 'top-political'
  | 'top-intelligence'
  | 'any-intelligence'
  | 'most-rupees'
  | 'gain-control'
  | 'most-blocks'
  | 'most-cylinders'
  | 'need-move'
  | 'dominant-patriot'
  | 'court-full'
  | 'fewer-spies';

export interface WakhanCard {
  id: number;
  /** Front, left to right. */
  loyalties: Coalition[];
  /** Front, top to bottom. */
  actions: WakhanLine[];
  /** Front, left to right. */
  regions: RegionId[];
  /** Front: which of the six numbers on the neighbouring back the black arrow points at (0 = top). */
  blackArrow: number;
  /** Front: which of the two words on the neighbouring back the red arrow points at (0 = upper). */
  redArrow: 0 | 1;
  /** Back, top to bottom. */
  columns: number[];
  /** Back, upper word then lower word ("Top/Left" or "Bottom/Right"). */
  sides: ('top' | 'bottom')[];
}

/** What each action line says, in plain words. */
export const WAKHAN_LINE_TEXT: Record<WakhanLine, string> = {
  tax: 'Tax.',
  build: 'Build.',
  move: 'Move.',
  betray: 'Betray.',
  battle: 'Battle.',
  'battle-spies': 'Battle on the most important card with the most spies, where one of the spies is hers.',
  radicalize: 'Buy and play a card.',
  'military-if-favored': 'If Military is favored: buy and play the military card with the most stars.',
  'economic-if-political': 'If Political is favored: buy and play the economic card with the most stars.',
  'top-political': 'Buy and play the political card with the most stars.',
  'top-intelligence': 'Buy and play the intelligence card with the most stars.',
  'any-intelligence': 'Buy and play an intelligence card.',
  'most-rupees': 'If she has fewer than 2 rupees: buy and play the card that brings her the most rupees.',
  'gain-control': 'Buy and play a card that makes her the ruler of a region.',
  'most-blocks': 'Buy and play the card with the most armies and roads.',
  'most-cylinders': 'If no side is dominant: buy and play the card with the most spies and tribes.',
  'need-move': 'If none of her cards can move pieces: buy and play one that can.',
  'dominant-patriot': 'If a side is dominant: buy and play one of its patriots.',
  'court-full': 'If her court is full: buy and play the political card with the most stars.',
  'fewer-spies': 'If somebody has more spies than she has: buy and play the intelligence card with the most stars.',
};

export const WAKHAN_CARDS: readonly WakhanCard[] = [
  { id: 1, loyalties: ['russian', 'afghan', 'british'], actions: ['tax', 'military-if-favored', 'radicalize'], regions: ['transcaspia', 'kabul', 'kandahar', 'persia', 'herat', 'punjab'], blackArrow: 2, redArrow: 1, columns: [3, 4, 5, 0, 1, 2], sides: ['top', 'bottom'] },
  { id: 2, loyalties: ['afghan', 'british', 'russian'], actions: ['economic-if-political', 'top-political', 'radicalize'], regions: ['persia', 'punjab', 'kandahar', 'herat', 'transcaspia', 'kabul'], blackArrow: 1, redArrow: 0, columns: [4, 5, 0, 1, 2, 3], sides: ['bottom', 'top'] },
  { id: 3, loyalties: ['british', 'russian', 'afghan'], actions: ['tax', 'top-intelligence', 'radicalize'], regions: ['punjab', 'persia', 'herat', 'kandahar', 'transcaspia', 'kabul'], blackArrow: 3, redArrow: 1, columns: [2, 3, 4, 5, 0, 1], sides: ['top', 'bottom'] },
  { id: 4, loyalties: ['russian', 'afghan', 'british'], actions: ['most-rupees', 'build', 'radicalize'], regions: ['kandahar', 'kabul', 'herat', 'punjab', 'transcaspia', 'persia'], blackArrow: 4, redArrow: 0, columns: [1, 2, 3, 4, 5, 0], sides: ['top', 'bottom'] },
  { id: 5, loyalties: ['british', 'afghan', 'russian'], actions: ['gain-control', 'battle', 'radicalize'], regions: ['persia', 'kandahar', 'herat', 'transcaspia', 'kabul', 'punjab'], blackArrow: 1, redArrow: 0, columns: [4, 5, 0, 1, 2, 3], sides: ['top', 'bottom'] },
  { id: 6, loyalties: ['british', 'russian', 'afghan'], actions: ['any-intelligence', 'move', 'radicalize'], regions: ['herat', 'persia', 'transcaspia', 'kabul', 'punjab', 'kandahar'], blackArrow: 0, redArrow: 0, columns: [5, 0, 1, 2, 3, 4], sides: ['top', 'bottom'] },
  { id: 7, loyalties: ['afghan', 'russian', 'british'], actions: ['build', 'move', 'radicalize'], regions: ['punjab', 'transcaspia', 'kabul', 'persia', 'kandahar', 'herat'], blackArrow: 4, redArrow: 1, columns: [1, 2, 3, 4, 5, 0], sides: ['bottom', 'top'] },
  { id: 8, loyalties: ['british', 'russian', 'afghan'], actions: ['tax', 'betray', 'radicalize'], regions: ['transcaspia', 'persia', 'punjab', 'kandahar', 'herat', 'kabul'], blackArrow: 4, redArrow: 1, columns: [1, 2, 3, 4, 5, 0], sides: ['bottom', 'top'] },
  { id: 9, loyalties: ['russian', 'british', 'afghan'], actions: ['most-blocks', 'most-cylinders', 'radicalize'], regions: ['kabul', 'punjab', 'kandahar', 'persia', 'herat', 'transcaspia'], blackArrow: 5, redArrow: 1, columns: [0, 1, 2, 3, 4, 5], sides: ['top', 'bottom'] },
  { id: 10, loyalties: ['afghan', 'british', 'russian'], actions: ['need-move', 'move', 'radicalize'], regions: ['persia', 'kandahar', 'kabul', 'herat', 'punjab', 'transcaspia'], blackArrow: 0, redArrow: 1, columns: [5, 0, 1, 2, 3, 4], sides: ['bottom', 'top'] },
  { id: 11, loyalties: ['afghan', 'russian', 'british'], actions: ['most-cylinders', 'military-if-favored', 'radicalize'], regions: ['punjab', 'persia', 'herat', 'kandahar', 'kabul', 'transcaspia'], blackArrow: 0, redArrow: 1, columns: [5, 0, 1, 2, 3, 4], sides: ['top', 'bottom'] },
  { id: 12, loyalties: ['british', 'afghan', 'russian'], actions: ['move', 'betray', 'radicalize'], regions: ['kandahar', 'herat', 'persia', 'kabul', 'transcaspia', 'punjab'], blackArrow: 4, redArrow: 1, columns: [1, 2, 3, 4, 5, 0], sides: ['top', 'bottom'] },
  { id: 13, loyalties: ['afghan', 'british', 'russian'], actions: ['dominant-patriot', 'most-cylinders', 'radicalize'], regions: ['herat', 'kabul', 'transcaspia', 'punjab', 'persia', 'kandahar'], blackArrow: 2, redArrow: 0, columns: [3, 4, 5, 0, 1, 2], sides: ['top', 'bottom'] },
  { id: 14, loyalties: ['afghan', 'russian', 'british'], actions: ['battle-spies', 'battle', 'radicalize'], regions: ['kabul', 'transcaspia', 'persia', 'punjab', 'kandahar', 'herat'], blackArrow: 3, redArrow: 0, columns: [2, 3, 4, 5, 0, 1], sides: ['bottom', 'top'] },
  { id: 15, loyalties: ['russian', 'british', 'afghan'], actions: ['move', 'battle', 'radicalize'], regions: ['transcaspia', 'kabul', 'punjab', 'persia', 'herat', 'kandahar'], blackArrow: 2, redArrow: 1, columns: [3, 4, 5, 0, 1, 2], sides: ['bottom', 'top'] },
  { id: 16, loyalties: ['afghan', 'russian', 'british'], actions: ['most-cylinders', 'battle-spies', 'radicalize'], regions: ['punjab', 'transcaspia', 'persia', 'kandahar', 'kabul', 'herat'], blackArrow: 5, redArrow: 0, columns: [0, 1, 2, 3, 4, 5], sides: ['top', 'bottom'] },
  { id: 17, loyalties: ['russian', 'british', 'afghan'], actions: ['court-full', 'tax', 'radicalize'], regions: ['transcaspia', 'kandahar', 'persia', 'herat', 'punjab', 'kabul'], blackArrow: 0, redArrow: 0, columns: [5, 0, 1, 2, 3, 4], sides: ['bottom', 'top'] },
  { id: 18, loyalties: ['russian', 'british', 'afghan'], actions: ['tax', 'betray', 'radicalize'], regions: ['kabul', 'punjab', 'kandahar', 'herat', 'persia', 'transcaspia'], blackArrow: 3, redArrow: 0, columns: [2, 3, 4, 5, 0, 1], sides: ['top', 'bottom'] },
  { id: 19, loyalties: ['russian', 'afghan', 'british'], actions: ['build', 'move', 'radicalize'], regions: ['kandahar', 'herat', 'punjab', 'transcaspia', 'kabul', 'persia'], blackArrow: 2, redArrow: 0, columns: [3, 4, 5, 0, 1, 2], sides: ['bottom', 'top'] },
  { id: 20, loyalties: ['russian', 'afghan', 'british'], actions: ['most-rupees', 'build', 'radicalize'], regions: ['kandahar', 'herat', 'kabul', 'transcaspia', 'persia', 'punjab'], blackArrow: 1, redArrow: 1, columns: [2, 3, 4, 5, 0, 1], sides: ['bottom', 'top'] },
  { id: 21, loyalties: ['british', 'afghan', 'russian'], actions: ['gain-control', 'build', 'radicalize'], regions: ['herat', 'kandahar', 'transcaspia', 'kabul', 'punjab', 'persia'], blackArrow: 5, redArrow: 0, columns: [0, 1, 2, 3, 4, 5], sides: ['bottom', 'top'] },
  { id: 22, loyalties: ['british', 'afghan', 'russian'], actions: ['betray', 'battle-spies', 'radicalize'], regions: ['kabul', 'herat', 'punjab', 'transcaspia', 'persia', 'kandahar'], blackArrow: 5, redArrow: 1, columns: [0, 1, 2, 3, 4, 5], sides: ['bottom', 'top'] },
  { id: 23, loyalties: ['british', 'russian', 'afghan'], actions: ['top-political', 'military-if-favored', 'radicalize'], regions: ['herat', 'punjab', 'transcaspia', 'kabul', 'kandahar', 'persia'], blackArrow: 3, redArrow: 1, columns: [2, 3, 4, 5, 0, 1], sides: ['bottom', 'top'] },
  { id: 24, loyalties: ['afghan', 'british', 'russian'], actions: ['fewer-spies', 'battle-spies', 'radicalize'], regions: ['persia', 'transcaspia', 'kabul', 'punjab', 'kandahar', 'herat'], blackArrow: 1, redArrow: 1, columns: [4, 5, 0, 1, 2, 3], sides: ['top', 'bottom'] },
];

export function wakhanCard(id: number): WakhanCard {
  const card = WAKHAN_CARDS[id - 1];
  if (!card) throw new Error('That AI card does not exist.');
  return card;
}

/** The face-up card: its front gives actions, loyalty and regions. */
export function frontCard(wakhan: WakhanState): WakhanCard {
  return wakhanCard(wakhan.discard[wakhan.discard.length - 1]!);
}

/** The top of the face-down deck: its back gives the market column and row. */
export function backCard(wakhan: WakhanState): WakhanCard {
  return wakhanCard(wakhan.deck[0]!);
}

/** Red arrow. "top" also means left, "bottom" also means right. */
export function redSide(wakhan: WakhanState): 'top' | 'bottom' {
  return backCard(wakhan).sides[frontCard(wakhan).redArrow]!;
}

/** Black arrow: the market column, 0-5. */
export function blackColumn(wakhan: WakhanState): number {
  return backCard(wakhan).columns[frontCard(wakhan).blackArrow]!;
}

/**
 * Other seats in the order the red arrow prefers them. Play passes clockwise, so the player to
 * Wakhan's left is the next to act and the player to her right acted last.
 */
export function redArrowSeats(state: PamirState): number[] {
  const wakhan = state.wakhan!;
  const count = state.players.length;
  const clockwise = Array.from({ length: count - 1 }, (_, i) => (wakhan.seat + 1 + i) % count);
  return redSide(wakhan) === 'top' ? clockwise : clockwise.reverse();
}

export function newWakhanState(state: PamirState, seat: number): WakhanState {
  return {
    seat,
    deck: shuffleArray(WAKHAN_CARDS.map((card) => card.id), () => nextStateRandom(state)),
    discard: [],
    phase: 'actions',
    line: 0,
    skipped: 0,
    visited: [],
    playing: null,
    ask: null,
    agreed: null,
    notes: [],
  };
}

/** Start of Wakhan's turn: turn up an AI card, reshuffling when no card is left to show its back. */
export function drawWakhanCard(state: PamirState): void {
  const wakhan = state.wakhan;
  if (!wakhan) return;
  wakhan.discard.push(wakhan.deck.shift()!);
  if (!wakhan.deck.length) {
    wakhan.deck = shuffleArray(wakhan.discard, () => nextStateRandom(state));
    wakhan.discard = [wakhan.deck.shift()!];
  }
  wakhan.phase = 'actions';
  wakhan.line = 0;
  wakhan.skipped = 0;
  wakhan.visited = [];
  wakhan.playing = null;
  wakhan.ask = null;
  wakhan.agreed = null;
  wakhan.notes = [];
  syncPragmaticLoyalty(state);
}

/** Leftmost loyalty on the AI card that no other player shares. */
export function pragmaticLoyalty(state: PamirState): Coalition {
  const wakhan = state.wakhan!;
  const taken = state.players.filter((person) => !person.wakhan).map((person) => person.loyalty);
  return frontCard(wakhan).loyalties.find((coalition) => !taken.includes(coalition))!;
}

export function syncPragmaticLoyalty(state: PamirState): void {
  if (!state.wakhan) return;
  state.players[state.wakhan.seat]!.loyalty = pragmaticLoyalty(state);
}

export function blocksOnMap(state: PamirState, coalition: Coalition): number {
  return (
    REGIONS.reduce((sum, region) => sum + state.armies[region][coalition], 0) +
    ALL_BORDERS.reduce((sum, border) => sum + (state.roads[border]?.[coalition] ?? 0), 0)
  );
}

/** The coalition that would succeed at a Dominance Check right now: four (Conflict Fatigue: two) more blocks than each rival. */
export function dominantCoalition(state: PamirState): Coalition | null {
  const margin = state.players.some((person) => person.marks?.includes('conflict-fatigue')) ? 2 : 4;
  return (
    COALITIONS.find((coalition) =>
      COALITIONS.every(
        (other) => other === coalition || blocksOnMap(state, coalition) >= blocksOnMap(state, other) + margin
      )
    ) ?? null
  );
}

/** A region's borders in the AI card's region order. */
export function bordersInOrder(wakhan: WakhanState, region: RegionId): string[] {
  const order = frontCard(wakhan).regions;
  const rank = (border: string) => order.indexOf(border.split('|').find((end) => end !== region) as RegionId);
  return [...bordersOf(region)].sort((a, b) => rank(a) - rank(b));
}

/** Numbers printed on the event cards, so "highest card number" ranks them after every court card. */
const EVENT_NUMBER: Record<string, number> = {
  'New Tactics': 105,
  'Koh-i-noor Recovered': 106,
  'Courtly Manners': 107,
  'Rumor in the Bazaar': 108,
  'Conflict Fatigue': 109,
  Nationalism: 110,
  'Public Withdrawal': 111,
  'Nation Building': 112,
  'Backing of Persian Aristocracy': 113,
  'Other Persuasive Methods': 114,
  'Pashtunwali Values': 115,
  Rebuke: 116,
};

/** The printed number; old-catalogue cards use their index and the old event names. */
export function cardNumber(card: Card): number {
  if (card.num) return card.num;
  if (card.kind === 'event') return EVENT_NUMBER[card.name] ?? 0;
  if (card.kind === 'dominance') return 0;
  return Number(card.id.split('-')[1]) + 1;
}

export interface CourtSpot {
  owner: number;
  index: number;
  card: CourtCard;
}

export function allCourtCards(state: PamirState): CourtSpot[] {
  return state.players.flatMap((person, owner) => person.court.map((card, index) => ({ owner, index, card })));
}

/** Walk a list of tests, narrowing to the cards that pass; a test nobody passes is ignored. */
function narrow(spots: CourtSpot[], tests: { why: string; keep: (spot: CourtSpot, left: CourtSpot[]) => boolean }[]) {
  let left = spots;
  let why = 'the only one';
  for (const test of tests) {
    if (left.length <= 1) break;
    const kept = left.filter((spot) => test.keep(spot, left));
    if (kept.length && kept.length < left.length) {
      left = kept;
      why = test.why;
    }
  }
  return left[0] ? { spot: left[0], why } : null;
}

/** Card Priority, rulebook p. 16. `why` names the test that settled it. */
export function highestPriority(state: PamirState, spots: CourtSpot[]): { spot: CourtSpot; why: string } | null {
  const me = state.wakhan!.seat;
  const dominant = dominantCoalition(state);
  return narrow(spots, [
    { why: 'a card of an opponent', keep: (s) => s.owner !== me },
    { why: 'of the favored suit', keep: (s) => s.card.suit === state.favored },
    { why: 'a patriot of the dominant side', keep: (s) => s.card.patriot && s.card.loyalty === dominant },
    { why: 'a prize of the dominant side', keep: (s) => prizeOf(s.card) === dominant },
    { why: 'a patriot', keep: (s) => s.card.patriot },
    { why: 'it was played with rupees lent by the bank', keep: (s) => s.card.impacts.includes('leverage') },
    { why: 'the most stars', keep: (s, left) => s.card.rank === Math.max(...left.map((o) => o.card.rank)) },
    { why: 'the highest card number', keep: (s, left) => cardNumber(s.card) === Math.max(...left.map((o) => cardNumber(o.card))) },
  ]);
}

function spiesOf(card: CourtCard, mine: boolean, me: number): number {
  return card.spies.filter((spy) => (spy.seat === me) === mine).length;
}

/** Cleanup discard order, rulebook p. 18. */
export function cleanupDiscard(state: PamirState): { spot: CourtSpot; why: string } | null {
  const me = state.wakhan!.seat;
  const excess = (s: CourtSpot) => spiesOf(s.card, false, me) - spiesOf(s.card, true, me);
  return narrow(
    allCourtCards(state).filter((spot) => spot.owner === me),
    [
      { why: 'not political', keep: (s) => s.card.suit !== 'political' },
      { why: 'not a patriot', keep: (s) => !s.card.patriot },
      { why: 'no rupees lent by the bank', keep: (s) => !s.card.impacts.includes('leverage') },
      { why: 'the most spies of others on it', keep: (s, left) => excess(s) > 0 && excess(s) === Math.max(...left.map(excess)) },
      { why: 'the fewest spies on it', keep: (s, left) => s.card.spies.length === Math.min(...left.map((o) => o.card.spies.length)) },
      { why: 'the fewest stars', keep: (s, left) => s.card.rank === Math.min(...left.map((o) => o.card.rank)) },
      { why: 'not the favored suit', keep: (s) => s.card.suit !== state.favored },
      { why: 'the lowest card number', keep: (s, left) => cardNumber(s.card) === Math.min(...left.map((o) => cardNumber(o.card))) },
    ]
  );
}

/** Wakhan holds the most spies on a card when she has more than any other single player. */
export function holdsMostSpies(card: CourtCard, seat: number): boolean {
  const count = (who: number) => card.spies.filter((spy) => spy.seat === who).length;
  const mine = count(seat);
  return mine > 0 && card.spies.every((spy) => spy.seat === seat || count(spy.seat) < mine);
}
