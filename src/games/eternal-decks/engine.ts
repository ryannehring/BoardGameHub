import { nextStateRandom, shuffleArray } from '../../hub/random';
import { distinctNames, personOf, type Person } from '../../hub/words';
import {
  aCard,
  cardName,
  COLOR_ETERNAL,
  COLOR_NAME,
  curseEnds,
  curseShort,
  DRAGON_POOL,
  ETERNAL_BY_ID,
  ETERNALS,
  FIELD_NAME,
  GENERAL_TASKS,
  GHOST_TOWN,
  GK_FIRST_HALF,
  GK_SECOND_HALF,
  gkLabel,
  KEY_BONUSES,
  layoutFor,
  NUMBER_TASKS,
  PLAYER_COLORS,
  presetById,
  PUZZLES,
  RANDOM_SUITS,
  RIVER_RECIPES,
  ROW_IDS,
  STAR_DONE,
  STAR_ORDER,
  stageById,
  stageTitle,
  recipeById,
  recipesForSeatCount,
  suitColors,
  suitLabel,
  TASK_LABEL,
  type CursePower,
  type FieldSpec,
} from './data';
import type {
  Action,
  Card,
  Color,
  CreateOptions,
  End,
  EternalId,
  EternalState,
  Face,
  Family,
  FieldRule,
  GameEvent,
  GkCard,
  KeyBonusId,
  LogLine,
  Pending,
  Placed,
  PlacedCard,
  PlayerState,
  RecipeId,
  Revival,
  RiverRecipeId,
  RowId,
  RowState,
  StageId,
  StarId,
  Suit,
  TaskId,
  Todo,
} from './types';

const COLORS: Color[] = ['red', 'blue', 'green', 'yellow', 'purple'];
/** Lake and Swamp order. */
const LAKE_ORDER: Color[] = ['red', 'blue', 'green', 'yellow'];
export const MAX_HP = 20;

/* ---------------------------------------------------------------- helpers */

function addLine(state: EternalState, line: Omit<LogLine, 'id' | 'turn'>) {
  state.logSeq = (state.logSeq ?? 0) + 1;
  state.log.unshift({ id: state.logSeq, turn: state.turn ?? 0, ...line });
  if (state.log.length > 40) state.log.length = 40;
}

/** Something about the table itself. */
function pushLog(state: EternalState, text: string) {
  addLine(state, { seat: null, text });
}

/** What a player did: "Rose plays Red 4 on Mountain." for the others, "You play Red 4 on Mountain." for Rose. */
function tell(state: EternalState, say: (who: Person) => string, seat = state.active, to?: LogLine['to']) {
  const { name, standIn } = state.players[seat]!;
  addLine(state, {
    seat,
    text: say(personOf(name, false)),
    you: say(standIn ? personOf('The computer', false) : personOf(name, true)),
    ...(to && { to }),
    ...(standIn && { standIn }),
  });
}

function emit(state: EternalState, event: Omit<GameEvent, 'id'>) {
  state.eventSeq = (state.eventSeq ?? 0) + 1;
  state.events = [...(state.events ?? []), { ...event, id: state.eventSeq }].slice(-8);
}

function shuffle<T>(state: EternalState, items: T[]): T[] {
  return shuffleArray(items, () => nextStateRandom(state));
}

function nextId(state: EternalState, stem: string): string {
  state.nid += 1;
  return `${stem}-${state.nid}`;
}

function makeNumber(state: EternalState, stem: string, suit: Suit, n: number, from?: EternalId): Card {
  return { id: nextId(state, `${stem}-${suit}-${n}`), kind: 'number', suit, n, from };
}

function makeRare(state: EternalState, stem = 'rare'): Card {
  const id = nextId(state, stem);
  return { id, kind: 'rare', idNum: state.nid };
}

function takeCard(player: PlayerState, cardId: string): Card {
  const index = player.hand.findIndex((card) => card.id === cardId);
  if (index < 0) throw new Error('That card is not in your hand.');
  const [card] = player.hand.splice(index, 1);
  return card!;
}

function activePlayer(state: EternalState): PlayerState {
  const player = state.players[state.active];
  if (!player) throw new Error('No one is seated.');
  return player;
}

export function stageOf(state: EternalState): StageId {
  return state.stage ?? 'A';
}

const isPlus = (state: EternalState) => state.mode === 'advanced';
const isPro = (state: EternalState) => state.mode === 'pro';

/** Cards this row takes on its current lap: 4, 5, 6, then 7. Old saves always used 4. */
export function rowNeed(state: EternalState, rowId: RowId): number {
  return state.rules ? Math.min(7, 4 + state.rows[rowId].lap) : 4;
}

/** Stars that can be earned in this game. */
export function starsInPlay(state: EternalState): StarId[] {
  const stage = stageOf(state);
  if (stage === 'A') {
    const base = STAR_ORDER.filter((id) => id !== 'river');
    return isPlus(state) ? base.filter((id) => id !== 'jewels-3' && id !== 'jewels-6') : base;
  }
  if (stage === 'F') return ['jewels-3', 'jewels-6', 'nine', 'bottom-lap', 'river'];
  return ['jewels-3', 'jewels-6', 'nine', 'one-five-nine', 'bottom-lap'];
}

/* ---------------------------------------------------------------- Eternals in play */

/**
 * A Jewel target. 0 and up is the Revival Area, -1 the Stage B card,
 * 100 + seat * 10 + i a player's own Revival Area in Stage F.
 */
export interface RevivedSlot {
  ref: number;
  slot: Revival;
  owner: number | null;
}

export function revivedSlots(state: EternalState): RevivedSlot[] {
  const out: RevivedSlot[] = state.revival.map((slot, ref) => ({ ref, slot, owner: null }));
  if (state.ghost) out.push({ ref: -1, slot: state.ghost, owner: null });
  state.players.forEach((player, seat) =>
    (player.personal ?? []).forEach((slot, i) => out.push({ ref: 100 + seat * 10 + i, slot, owner: seat }))
  );
  return out;
}

/** Eternals whose curse is active for this seat. */
export function activeCurses(state: EternalState, seat = state.active): Revival[] {
  return revivedSlots(state)
    .filter(({ slot, owner }) => !slot.jewel && (owner == null || owner === seat))
    .map(({ slot }) => slot);
}

export function hasPower(state: EternalState, power: CursePower, seat = state.active): boolean {
  return activeCurses(state, seat).some((slot) => ETERNAL_BY_ID[slot.eternal].power === power);
}

/** Cards this seat refills to at the end of a turn. */
export function refillSize(state: EternalState, seat: number): number {
  if (hasPower(state, 'refill-4', seat)) return 4;
  return state.solo && stageOf(state) !== 'F' && seat > 0 ? 2 : 3;
}

export function festivalOpen(state: EternalState): boolean {
  return ROW_IDS.some((id) => state.rows[id].rule === 'festival' && !state.rows[id].closed);
}

const mustPlayTwo = (state: EternalState) => stageOf(state) === 'B' && isPlus(state) && festivalOpen(state);
const mayPlayTwo = (state: EternalState) => festivalOpen(state) || hasPower(state, 'two-cards');

/* ---------------------------------------------------------------- placement */

function isWild(placed: Placed | undefined): boolean {
  return placed?.kind === 'card' && (placed.wild || placed.card.kind === 'rare');
}

/** A Skull no number or Rare has covered yet. */
export function isOpenSkull(placed: Placed | undefined): placed is PlacedCard {
  return placed?.kind === 'card' && !placed.wild && placed.card.kind === 'skull';
}

function placedNumber(placed: Placed | undefined): number | null {
  if (placed?.kind !== 'card' || placed.wild || placed.card.kind !== 'number') return null;
  return placed.card.n;
}

function leftOf(card: Card, face: Face | undefined): Color | null {
  if (card.kind === 'skull') return card.suit === 'white' ? null : card.suit;
  if (card.kind !== 'number') return null;
  const [a, b] = suitColors(card.suit);
  if (a === b) return a;
  return face === 'b' ? b : a;
}

function rightOf(card: Card, face: Face | undefined): Color | null {
  if (card.kind === 'skull') return card.suit === 'white' ? null : card.suit;
  if (card.kind !== 'number') return null;
  const [a, b] = suitColors(card.suit);
  if (a === b) return a;
  return face === 'b' ? a : b;
}

/** Colors a placed card may stand for in a color rule; null means any. */
function ruleColors(placed: Placed): Color[] | null {
  if (placed.kind === 'mark' || isWild(placed)) return null;
  const top = placed.card;
  if (top.kind === 'skull') return top.suit === 'white' ? null : [top.suit];
  if (top.kind !== 'number') return null;
  const below = placed.under?.[placed.under.length - 1];
  if (below?.kind === 'skull' && below.suit !== 'white') return [below.suit];
  const [a, b] = suitColors(top.suit);
  return a === b ? [a] : [a, b];
}

/** Lake and Swamp: is there a starting color that fits every card so far? */
function lakeFits(cells: (Color[] | null)[]): boolean {
  return LAKE_ORDER.some((_, start) =>
    cells.every((cell, i) => !cell || cell.includes('purple') || cell.includes(LAKE_ORDER[(start + i) % 4]!))
  );
}

/** Castle and Lost Forest: one color must fit every card so far. */
function oneColorFits(cells: (Color[] | null)[]): boolean {
  return LAKE_ORDER.some((color) => cells.every((cell) => !cell || cell.includes('purple') || cell.includes(color)));
}

const touchExempt = (rule: FieldRule) => rule === 'castle' || rule === 'lost-forest';
const sideBySide = (what: string) => `${what} next to ${what.toLowerCase()}`;

/**
 * Why this card cannot enter the row for this seat, or null if it can.
 * `index` is only for a White Skull, which may cover any Skull on the field.
 */
export function placeProblem(
  state: EternalState,
  card: Card,
  rowId: RowId,
  face: Face = 'a',
  seat = state.active,
  index?: number
): string | null {
  const row = state.rows[rowId];
  if (!row || row.closed) return 'Finished';
  if (card.kind === 'ability' || card.kind === 'special') return 'Not for the lanes';
  const need = rowNeed(state, rowId);
  const open = row.cards.findIndex((placed) => isOpenSkull(placed));

  if (card.kind === 'skull' && card.suit === 'white') {
    const at = index ?? row.cards.findIndex((p) => isOpenSkull(p) && p.card.kind === 'skull' && p.card.suit !== 'white');
    const target = row.cards[at];
    if (!isOpenSkull(target) || target.card.kind !== 'skull' || target.card.suit === 'white') {
      return 'Goes on a colored Skull';
    }
    return null;
  }

  const covering = open >= 0 && card.kind !== 'skull';
  const pos = covering ? open : row.cards.length;
  if (pos >= need) return 'Full';

  if (card.kind === 'rare') {
    return activeCurses(state, seat).some((slot) => ETERNAL_BY_ID[slot.eternal].curseRare)
      ? 'Witch: no Rares'
      : null;
  }

  for (const slot of activeCurses(state, seat)) {
    const eternal = ETERNAL_BY_ID[slot.eternal];
    if ((card.kind === 'number' && eternal.curseNumbers.includes(card.n)) || eternal.curseSuits.includes(card.suit as Suit)) {
      return `${eternal.name}: ${curseShort(eternal).toLowerCase()}`;
    }
  }

  const rule = row.rule;
  const name = FIELD_NAME[rule];
  const prev = row.cards[pos - 1];
  const myLeft = leftOf(card, face);
  const myRight = rightOf(card, face);
  const base = covering ? (row.cards[pos] as PlacedCard).card : null;
  const onColor = base?.kind === 'skull' && base.suit !== 'white' ? base.suit : null;

  if (onColor && !suitColors(card.suit as Suit).includes(onColor)) return `The ${COLOR_NAME[onColor]} Skull needs ${COLOR_NAME[onColor].toLowerCase()}`;

  // Same colors may not touch. Already settled for a card on a colored Skull.
  if (!onColor && !touchExempt(rule)) {
    const pairOk = hasPower(state, 'two-colors', seat);
    if (prev?.kind === 'card' && prev.right && prev.right === myLeft) {
      const before = row.cards[pos - 2];
      const third = prev.left === myLeft && before?.kind === 'card' && before.right === myLeft;
      if (!pairOk || third) return sideBySide(COLOR_NAME[myLeft]);
    }
    const next = covering ? row.cards[pos + 1] : undefined;
    if (next?.kind === 'card' && next.left && next.left === myRight && !pairOk) {
      return sideBySide(COLOR_NAME[myRight]);
    }
  }

  // Color order and single-color rows.
  const swampy = rule === 'lake' || (rule === 'swamp' && !!state.rules);
  if (swampy || touchExempt(rule)) {
    const cells = row.cards.slice(0, pos).map(ruleColors);
    if (onColor) cells.push([onColor]);
    else {
      const [a, b] = suitColors(card.suit as Suit);
      cells.push(a === b ? [a] : [a, b]);
    }
    for (const placed of row.cards.slice(pos + 1)) cells.push(ruleColors(placed));
    if (swampy && !lakeFits(cells)) return `${name}: not this color now`;
    if (touchExempt(rule) && !oneColorFits(cells)) return `${name}: one color only`;
  }

  if (card.kind !== 'number') return null;
  const n = card.n;

  if (rule === 'valley' && n % 2 !== 0) return 'Valley: even numbers only';
  if (rule === 'riverbank' && n % 2 === 0) return 'Riverside: odd numbers only';
  if (rule === 'grassland' && n >= 5 && n <= 7) return 'Grassland: no 5, 6 or 7';
  if (rule === 'swamp' && n > 5) return 'Swamp: 1 to 5 only';
  if (!state.rules) {
    // Saves from before the printed Field Cards were checked.
    if (rule === 'forest' && (n === 3 || n === 5)) return 'Forest: no 3 or 5';
    if (rule === 'labyrinth' && ![3, 5, 8].includes(n)) return 'Labyrinth: 3, 5, 8 only';
  }

  const prevN = placedNumber(prev);
  const center = rule === 'labyrinth' && !!state.rules && need % 2 === 0 && pos === need / 2;
  if (prevN === n && rule !== 'fog' && !center) {
    const third = placedNumber(row.cards[pos - 2]) === n;
    if (!hasPower(state, 'two-numbers', seat) || third) return sideBySide(`${n}`);
  }

  // The last known number, looking back past Rares.
  let back = pos - 1;
  while (back >= 0 && isWild(row.cards[back])) back -= 1;
  const anchor = placedNumber(row.cards[back]);
  const gap = pos - back;

  switch (rule) {
    case 'mountain':
    case 'castle': {
      const low = (anchor ?? 0) + gap;
      if (n < low) return `${name}: needs ${low} or more`;
      break;
    }
    case 'cave': {
      const high = (anchor ?? 10) - gap;
      if (n > high) return `${name}: needs ${high} or less`;
      break;
    }
    case 'desert':
      if (!state.rules) {
        if (prevN != null && Math.abs(n - prevN) > 2) return `Desert: 1 or 2 from ${prevN}`;
      } else if (anchor != null && (Math.abs(n - anchor) > gap || (n - anchor - gap) % 2 !== 0)) {
        return gap === 1 ? `Desert: 1 more or less than ${anchor}` : `Desert: cannot follow ${anchor} and a Rare`;
      }
      break;
    case 'forest':
      if (state.rules && prevN != null && Math.abs(n - prevN) === 1) return `Forest: ${n} is 1 away from ${prevN}`;
      break;
    case 'lost-forest':
      if (prevN != null && Math.abs(n - prevN) <= 2) return `Lost Forest: 3 or more from ${prevN}`;
      break;
    case 'fog': {
      const seen = row.cards.map(placedNumber).find((value) => value != null);
      if (seen != null && seen !== n) return `Fog: only ${seen}s`;
      break;
    }
    case 'labyrinth': {
      const mirror = need - 1 - pos;
      const partner = mirror < pos ? placedNumber(row.cards[mirror]) : null;
      if (state.rules && partner != null && partner !== n) return `Labyrinth: must mirror the ${partner}`;
      break;
    }
    default:
  }
  return null;
}

export function canPlace(state: EternalState, card: Card, rowId: RowId, face?: Face): boolean {
  return placeProblem(state, card, rowId, face) === null;
}

export function legalFaces(state: EternalState, card: Card, rowId: RowId): Face[] {
  if (card.kind !== 'number') return canPlace(state, card, rowId) ? ['a'] : [];
  const [a, b] = suitColors(card.suit);
  if (a === b) return canPlace(state, card, rowId, 'a') ? ['a'] : [];
  return (['a', 'b'] as Face[]).filter((face) => canPlace(state, card, rowId, face));
}

/** Skulls a White Skull may cover. */
export function whiteSkullSpots(state: EternalState): { row: RowId; index: number }[] {
  return ROW_IDS.flatMap((row) =>
    state.rows[row].closed
      ? []
      : state.rows[row].cards.flatMap((placed, index) =>
          isOpenSkull(placed) && placed.card.kind === 'skull' && placed.card.suit !== 'white' ? [{ row, index }] : []
        )
  );
}

/** Why this card cannot go to the River, or null if it can. */
export function riverProblem(state: EternalState, card: Card): string | null {
  if (card.kind === 'skull' && !hasKeyRare(state)) return 'Skulls cannot go to the River';
  if (state.pending?.kind === 'second' && state.river.length >= 5) return 'The River is full';
  return null;
}

function hasKeyRare(state: EternalState): boolean {
  return state.river.some((card) => card.id === 'key-rare');
}

function canPlaySomewhere(state: EternalState, card: Card): boolean {
  if (card.kind === 'ability' || card.kind === 'special') return riverProblem(state, card) === null;
  return riverProblem(state, card) === null || ROW_IDS.some((row) => legalFaces(state, card, row).length > 0);
}

/* ---------------------------------------------------------------- Jewels */

function colorOptions(card: Card): Color[] {
  if (card.kind === 'rare') return [...COLORS];
  if (card.kind !== 'number') return [];
  const [a, b] = suitColors(card.suit);
  return a === b ? [a] : [a, b];
}

export function recipeWorks(recipe: RecipeId, cards: Card[]): boolean {
  if (cards.some((card) => card.kind === 'skull')) return false;
  if (recipe === 'ghost') {
    const card = cards[0];
    if (cards.length === 1) return card?.kind === 'rare' || (card?.kind === 'number' && card.n === 4);
    return cards.length === 2;
  }
  const need = recipeById(recipe).count;
  if (cards.length !== need) return false;
  if (recipe === 'any2' || recipe === 'any3') return true;
  if (cards.some((card) => card.kind === 'ability' || card.kind === 'special')) return false;
  if (recipe === 'one-or-nine') {
    const card = cards[0];
    return !!card && (card.kind === 'rare' || (card.kind === 'number' && (card.n === 1 || card.n === 9)));
  }
  if (recipe === 'pair' || recipe === 'triple') {
    const fixed = cards.flatMap((card) => (card.kind === 'number' ? [card.n] : []));
    return fixed.every((n) => n === fixed[0]);
  }
  if (recipe === 'one-five-nine') {
    return fitsSlots(
      cards,
      [1, 5, 9].map((n) => (card: Card) => card.kind === 'rare' || (card.kind === 'number' && card.n === n))
    );
  }
  if (recipe === 'same-color') return COLORS.some((color) => cards.every((card) => colorOptions(card).includes(color)));
  if (recipe === 'diff-color') return distinctColors(cards);
  return false;
}

/** Can distinct cards fill every slot? */
function fitsSlots(cards: Card[], slots: ((card: Card) => boolean)[]): boolean {
  const used = new Set<number>();
  const walk = (slot: number): boolean => {
    if (slot === slots.length) return true;
    for (let i = 0; i < cards.length; i += 1) {
      if (used.has(i) || !slots[slot]!(cards[i]!)) continue;
      used.add(i);
      if (walk(slot + 1)) return true;
      used.delete(i);
    }
    return false;
  };
  return walk(0);
}

function distinctColors(cards: Card[]): boolean {
  const walk = (index: number, used: Color[]): boolean => {
    if (index === cards.length) return true;
    return colorOptions(cards[index]!).some((color) => !used.includes(color) && walk(index + 1, [...used, color]));
  };
  return walk(0, []);
}

function subsets<T>(items: T[], count: number): T[][] {
  const out: T[][] = [];
  const walk = (start: number, acc: T[]) => {
    if (acc.length === count) {
      out.push([...acc]);
      return;
    }
    for (let i = start; i < items.length; i += 1) {
      acc.push(items[i]!);
      walk(i + 1, acc);
      acc.pop();
    }
  };
  walk(0, []);
  return out;
}

/** Eternals a Jewel of this recipe may go to. */
export function jewelTargets(state: EternalState, recipe: RecipeId): number[] {
  return revivedSlots(state)
    .filter(({ ref, slot }) => !slot.jewel && (ref === -1) === (recipe === 'ghost'))
    .map(({ ref }) => ref);
}

/** Recipes that can still be made, the Stage B card included. */
export function openRecipes(state: EternalState): RecipeId[] {
  return state.ghost && !state.ghost.jewel ? [...state.recipes, 'ghost'] : state.recipes;
}

/** Groups of hand cards that make the recipe, cheapest first. */
function jewelGroups(hand: Card[], recipe: RecipeId): Card[][] {
  const cost = (card: Card) => (card.kind === 'rare' ? 3 : card.kind === 'number' ? 1 : 2);
  const sizes = recipe === 'ghost' ? [1, 2] : [recipeById(recipe).count];
  return sizes
    .flatMap((size) => subsets(hand, size))
    .filter((group) => recipeWorks(recipe, group))
    .sort((a, b) => a.reduce((sum, card) => sum + cost(card), 0) - b.reduce((sum, card) => sum + cost(card), 0));
}

function canGive(state: EternalState): boolean {
  const player = state.players[state.active];
  return !!player && state.hearts > 0 && player.hand.length > 0 && state.players.length > 1;
}

export function canSoloDraw(state: EternalState, seat: number): boolean {
  const player = state.players[seat];
  return (
    !!state.solo &&
    !state.outcome &&
    !!player &&
    (player.draws ?? 0) > 0 &&
    player.deck.length > 0 &&
    (!state.pending || state.pending.kind === 'second')
  );
}

/** Why playing a card is not possible at all this turn (Festival Peak in Stage B+). */
export function twoCardProblem(state: EternalState): string | null {
  if (state.pending || !mustPlayTwo(state)) return null;
  return activePlayer(state).hand.length < 2 ? 'Festival: you need two cards' : null;
}

export function hasAction(state: EternalState, seat = state.active): boolean {
  if (state.pending) return seat === state.active;
  const player = state.players[seat];
  if (!player) return false;
  if (canSoloDraw(state, seat)) return true;
  if (player.hand.length === 0) return false;
  if (canGive(state)) return true;
  if (player.hand.some((card) => card.kind === 'ability' || card.kind === 'special')) return true;
  if (!twoCardProblem(state) && player.hand.some((card) => canPlaySomewhere(state, card))) return true;
  return openRecipes(state).some(
    (recipe) => jewelTargets(state, recipe).length > 0 && jewelGroups(player.hand, recipe).length > 0
  );
}

/* ---------------------------------------------------------------- winning, stars and keys */

function win(state: EternalState, kind: End['kind'], reason: string) {
  if (state.outcome) return;
  state.outcome = 'win';
  state.end = { kind };
  state.reason = reason;
  state.pending = null;
  state.todo = [];
  pushLog(state, reason);
}

function lose(state: EternalState, end: End, reason: string) {
  if (state.outcome) return;
  state.outcome = 'loss';
  state.end = end;
  state.reason = reason;
  state.pending = null;
  state.todo = [];
  pushLog(state, reason);
}

function soon(state: EternalState, ...steps: Todo[]) {
  state.todo = [...steps, ...(state.todo ?? [])];
}

function addKey(state: EternalState, text: string) {
  state.keys = (state.keys ?? 0) + 1;
  pushLog(state, `Key ${state.keys} of 4: ${text}`);
  emit(state, { kind: 'key', title: `Key ${state.keys} of 4`, text: text[0]!.toUpperCase() + text.slice(1), seat: state.active });
  if (state.keys >= 4) win(state, 'keys', 'All four Keys are home.');
}

function grantStar(state: EternalState, id: StarId) {
  if (state.outcome || state.stars.includes(id) || !starsInPlay(state).includes(id)) return;
  state.stars.push(id);
  pushLog(state, `Star ${state.stars.length} is lit: ${STAR_DONE[id][0]!.toLowerCase()}${STAR_DONE[id].slice(1)}.`);
  emit(state, { kind: 'star', title: `Star ${state.stars.length} is lit`, text: `${STAR_DONE[id]}.`, seat: state.active, star: id });
  const stage = stageOf(state);
  if (stage === 'A') {
    if (state.stars.length >= 4) win(state, 'stars', 'Four Stars are lit.');
    return;
  }
  if (stage === 'E') {
    runTasks(state, (task) => task === 'star');
    silentStar(state);
    return;
  }
  if (id === 'bottom-lap' && stage === 'F') soon(state, { t: 'dragon' });
  else starBonus(state);
  if (stage === 'F' && state.stars.length >= 4) dragonKey(state, 'stars', 'four Stars gained.');
}

/** Star Bonus of Stages B, C, D and F. An A Eternal ability card gives the same. */
function starBonus(state: EternalState) {
  soon(state, { t: 'star-bonus' });
}

function runStarBonus(state: EternalState) {
  const stage = stageOf(state);
  const player = activePlayer(state);
  if (stage === 'B' || stage === 'C') {
    const options = state.purpleStars ?? [];
    if (options.length) state.pending = { kind: 'purple-star', options: [...options] };
    else pushLog(state, 'No purple Star card is left.');
  } else if (stage === 'D') {
    if ((state.whiteSkulls ?? 0) > 0) {
      state.whiteSkulls! -= 1;
      player.hand.push({ id: nextId(state, 'white-skull'), kind: 'skull', suit: 'white' });
      tell(state, (p) => `${p.name} take${p.s} a White Skull.`);
    }
  } else if (stage === 'F') {
    const options = (state.gkHand ?? []).map((_, index) => index);
    if (options.length) state.pending = { kind: 'gk-card', options, dragon: false };
  }
}

function revealHands(state: EternalState, why: string) {
  if (state.solo) {
    state.players.forEach((player) => {
      const card = player.deck.shift();
      if (card) player.hand.push(card);
    });
    pushLog(state, `${why}: every Golem draws a card.`);
    return;
  }
  state.reveal = true;
  pushLog(state, `${why}: all hands are open.`);
  emit(state, {
    kind: 'hands',
    title: 'All hands are open',
    text: 'Talk it over, then hide them again.',
    seat: state.active,
    hands: state.players.map((player) => ({ name: player.name, cards: player.hand.map((card) => ({ ...card })) })),
  });
}

/* ---------------------------------------------------------------- Stage E tasks */

function showsOwnColor(player: PlayerState): boolean {
  return player.hand.some((card) => card.kind === 'number' && card.n <= 5 && suitColors(card.suit).includes(player.color));
}

function silentStar(state: EternalState) {
  const count = state.stars.length;
  if (isPlus(state)) {
    if (count === 2 || count === 3) {
      state.hearts = 3;
      pushLog(state, 'All three Hearts are back.');
    } else if (count === 4) {
      revealHands(state, 'The 4th Star');
      if (!keysHome(state)) lose(state, { kind: 'star-too-early' }, 'The 4th Star was lit before all Keys were home.');
      else if (state.players.every(showsOwnColor)) win(state, 'colors', 'Everybody holds a 1 to 5 of their own color.');
      else lose(state, { kind: 'color-missing' }, 'At the 4th Star everybody had to hold a 1 to 5 of their own color, and somebody did not.');
    }
    return;
  }
  if (count === 1) pushLog(state, 'From now on you can use your discs.');
  if (count === 2) pushLog(state, 'From now on all tasks lie open.');
  if (count >= 3) revealHands(state, `Star ${count}`);
  if (count === 3 || count === 4) {
    state.players.forEach((player, seat) => {
      if (player.tasks?.includes('start') && showsOwnColor(player)) finishTask(state, seat, 'start');
    });
  }
  if (count === 2 || count === 4) {
    state.rareCheck = true;
    checkHeldRares(state);
  }
}

function checkHeldRares(state: EternalState) {
  state.players.forEach((player, seat) => {
    if (player.tasks?.includes('hold-rare') && player.hand.some((card) => card.kind === 'rare')) {
      finishTask(state, seat, 'hold-rare');
    }
  });
}

/** The active player did something: which task owner does it count for? */
function runTasks(state: EternalState, matches: (task: TaskId) => boolean) {
  if (stageOf(state) !== 'E' || state.outcome) return;
  const owner = isPlus(state) ? (state.active + 1) % state.players.length : state.active;
  const task = state.players[owner]?.tasks?.find((id) => id !== 'start' && id !== 'hold-rare' && matches(id));
  if (task) finishTask(state, owner, task);
}

export function keysHome(state: EternalState): boolean {
  return PLAYER_COLORS.every((color) => (state.keySteps?.[color] ?? 0) >= 2);
}

function finishTask(state: EternalState, seat: number, task: TaskId) {
  if (state.outcome) return;
  const player = state.players[seat]!;
  const steps = state.keySteps ?? {};
  const spare = PLAYER_COLORS.filter((color) => !state.players.some((p) => p.color === color));
  const own = (steps[player.color] ?? 0) < 2;
  const color = own ? player.color : spare.find((item) => (steps[item] ?? 0) < 2);
  if (!color) return;
  const index = player.tasks!.indexOf(task);
  player.tasks!.splice(index, 1);
  state.tasksDone = [...(state.tasksDone ?? []), { task, seat }];
  state.keySteps = { ...steps, [color]: (steps[color] ?? 0) + 1 };
  state.keys = PLAYER_COLORS.filter((item) => (state.keySteps![item] ?? 0) >= 2).length;
  const text = `${TASK_LABEL[task]}. The ${COLOR_NAME[color]} Key moves on.`;
  tell(state, (p) => `${p.name} ${p.has} done a task: ${text}`, seat);
  emit(state, { kind: 'task', title: 'A task is done', text, seat, task });
  if (keysHome(state) && !isPlus(state)) {
    win(state, 'keys', 'All four Keys are home.');
    return;
  }
  const seats = state.players.length;
  const home = (state.keySteps[player.color] ?? 0) >= 2;
  if (seats === 4) {
    if (home) player.tasks = player.tasks!.filter((id) => isPlus(state) && id === 'start');
  } else if (seats === 2) {
    drawTask(state, seat);
  } else if (home && !player.drewTask) {
    player.drewTask = true;
    drawTask(state, seat);
  }
}

function drawTask(state: EternalState, seat: number) {
  const deck = state.taskDeck ?? [];
  if (!deck.length) return;
  if (state.solo && state.stars.length >= 2 && !state.pending) {
    state.pending = { kind: 'task', seat, options: [...new Set(deck)] };
    return;
  }
  state.players[seat]!.tasks!.push(deck.shift()!);
  tell(state, (p) => `${p.name} draw${p.s} a new task.`, seat);
}

/* ---------------------------------------------------------------- columns and puzzles */

/** Colors a field space counts as; 'any' for Rare, Minotaur and Camp; null when it does not count. */
function cellColors(state: EternalState, rowId: RowId, col: number): Color[] | 'any' | null {
  const placed = state.rows[rowId].cards[col];
  if (!placed) return null;
  if (placed.kind === 'mark' || isWild(placed)) return 'any';
  if (placed.card.kind !== 'number') return null;
  return colorOptions(placed.card);
}

interface PuzzleSpot {
  row: number;
  col: number;
}

function puzzleSpots(state: EternalState, puzzle: number, strict: boolean): PuzzleSpot[] {
  const shape = PUZZLES[puzzle]!.rows;
  const out: PuzzleSpot[] = [];
  for (let row = 0; row + shape.length <= 3; row += 1) {
    for (let col = 0; col + shape[0]!.length <= 7; col += 1) {
      const fits = shape.every((line, r) =>
        line.every((color, c) => {
          if (!color) return true;
          const cell = cellColors(state, ROW_IDS[row + r]!, col + c);
          return cell === 'any' ? !strict : !!cell?.includes(color);
        })
      );
      if (fits) out.push({ row, col });
    }
  }
  return out;
}

function covers(puzzle: number, spot: PuzzleSpot, row: number, col: number): boolean {
  return !!PUZZLES[puzzle]!.rows[row - spot.row]?.[col - spot.col];
}

/** Puzzles count only at the moment the last card lands. */
function checkPuzzle(state: EternalState, rowId: RowId, col: number) {
  if (stageOf(state) !== 'C' || !state.puzzles || state.outcome) return;
  const level = state.keys ?? 0;
  const pair = [state.puzzles[0][level]!, state.puzzles[1][level]!] as const;
  const row = ROW_IDS.indexOf(rowId);
  let done: number | null = null;
  if (isPlus(state)) {
    const [left, right] = pair.map((id) => puzzleSpots(state, id, true));
    const ok = left!.some((a) =>
      right!.some((b) => a.col < b.col && (covers(pair[0], a, row, col) || covers(pair[1], b, row, col)))
    );
    if (ok) done = pair[0];
  } else {
    done = pair.find((id) => puzzleSpots(state, id, false).some((spot) => covers(id, spot, row, col))) ?? null;
  }
  if (done == null) return;
  emit(state, {
    kind: 'puzzle',
    title: `Pattern ${level + 1} is finished`,
    text: isPlus(state) ? 'Both patterns stand on the lanes.' : 'It stands on the lanes.',
    seat: state.active,
    puzzle: done,
  });
  addKey(state, `pattern ${level + 1} is finished.`);
}

function checkColumn(state: EternalState, col: number) {
  if (stageOf(state) !== 'E') return;
  const cells = ROW_IDS.map((row) => cellColors(state, row, col));
  if (cells.some((cell) => !cell)) return;
  if (COLORS.some((color) => cells.every((cell) => cell === 'any' || cell!.includes(color)))) {
    runTasks(state, (task) => task === 'column');
  }
}

/** A card just landed on this space. */
function landed(state: EternalState, rowId: RowId, col: number) {
  checkPuzzle(state, rowId, col);
  checkColumn(state, col);
}

/* ---------------------------------------------------------------- Gate Keeper */

export const keyStops = (state: EternalState): number[] => (isPlus(state) ? [10, 5, 0, 0] : [15, 10, 5, 0]);

/** Stage D+: may this seat land the next Key? */
export function isFinisher(state: EternalState, seat: number): boolean {
  const color = PLAYER_COLORS[state.keys ?? 0]!;
  const owner = state.players.findIndex((p) => p.color === color || (state.players.length === 2 && p.second === color));
  return owner < 0 || owner === seat;
}

function strike(state: EternalState, damage: number) {
  if (stageOf(state) !== 'D' || state.outcome) return;
  const player = activePlayer(state);
  const stop = keyStops(state)[state.keys ?? 0]!;
  const after = (state.hp ?? MAX_HP) - damage;
  tell(state, (p) => `${p.name} hit${p.s} the Gate Keeper for ${damage}.`);
  if (after > stop) {
    state.hp = after;
    return;
  }
  if (!isPlus(state)) {
    state.hp = MAX_HP;
    addKey(state, `a hit of ${damage} on the Gate Keeper.`);
    return;
  }
  const over = stop - after;
  const last = (state.keys ?? 0) === 3;
  if (!isFinisher(state, state.active) || (last && over > 0)) {
    state.hp = stop + 1;
    pushLog(
      state,
      last && over > 0 ? 'The last Key needs an exact hit. 1 is left.' : `Only ${COLOR_NAME[PLAYER_COLORS[state.keys ?? 0]!]} can win this Key. 1 is left.`
    );
    return;
  }
  for (let i = 0; i < over; i += 1) {
    const card = player.deck.shift();
    if (card) state.discard.push(card);
  }
  if (over) tell(state, (p) => `${over} too much: ${p.low} lose${p.s} as many cards from ${p.me ? 'your' : 'the'} deck.`);
  state.hp = MAX_HP;
  addKey(state, `a hit of ${damage} on the Gate Keeper.`);
  if (!state.outcome) gkAttack(state);
}

function gkAttack(state: EternalState) {
  const roll = 1 + Math.floor(nextStateRandom(state) * 4);
  const text = [
    'everybody loses the top card of their deck.',
    'the last two cards on the lanes are gone.',
    'one of the bonus cards of the River is gone.',
    'the first Jewel is gone, and that curse is back.',
  ][roll - 1]!;
  pushLog(state, `The Gate Keeper hits back: ${text}`);
  emit(state, { kind: 'attack', title: 'The Gate Keeper hits back', text: text[0]!.toUpperCase() + text.slice(1), seat: null });
  if (roll === 1) yeti(state);
  else if (roll === 2) cyclops(state, null);
  else if (roll === 3) kappa(state);
  else {
    const slot = state.revival.find((item) => item.jewel);
    if (slot) slot.jewel = false;
  }
}

function gkTurn(state: EternalState) {
  const card = state.gkDeck?.shift();
  if (!card) {
    lose(state, { kind: 'game-over-card' }, 'The Gate Keeper drew the Game Over card before you were done.');
    return;
  }
  const say = (text: string, row: RowId | null = null) => {
    pushLog(state, `Gate Keeper: ${gkLabel(card)}. ${text}`);
    emit(state, { kind: 'gk', title: `Gate Keeper: ${gkLabel(card)}`, text, seat: null, gk: card, row });
  };
  if (card.kind === 'skull') {
    const skull: Card = { id: nextId(state, `gk-${card.suit}`), kind: 'skull', suit: card.suit };
    const row = ROW_IDS.find((id) => placeProblem(state, skull, id) === null);
    if (!row) {
      state.discard.push(skull);
      say('It fits no lane and is gone.');
      return;
    }
    state.rows[row].cards.push({ kind: 'card', card: skull, left: card.suit, right: card.suit, wild: false });
    state.last = { seat: null, at: row, ids: [skull.id] };
    say(`It lands on ${FIELD_NAME[state.rows[row].rule]}.`, row);
    return;
  }
  if (card.kind === 'jewel') {
    const target = state.revival.findIndex((slot) => !slot.jewel);
    if (target < 0 || !state.recipes.includes(card.recipe)) {
      say('Nothing happens.');
      return;
    }
    say(`${ETERNAL_BY_ID[state.revival[target]!.eternal].name} is sealed.`);
    setJewel(state, card.recipe, target);
    return;
  }
  if (card.kind === 'shuffle') {
    dealHands(state, 0);
    say('All hands are shuffled and dealt again.');
    return;
  }
  say('It only watches.');
}

function dealHands(state: EternalState, first: number) {
  const pool = shuffle(
    state,
    state.players.flatMap((player) => player.hand)
  );
  state.players.forEach((player) => (player.hand = []));
  pool.forEach((card, i) => state.players[(first + i) % state.players.length]!.hand.push(card));
}

/* ---------------------------------------------------------------- one-time curses */

function yeti(state: EternalState) {
  for (const player of state.players) {
    const card = player.deck.shift();
    if (card) state.discard.push(card);
  }
}

function slotCards(placed: Placed): Card[] {
  return placed.kind === 'card' ? [...(placed.under ?? []), placed.card] : [];
}

function cyclops(state: EternalState, skip: RowId | null) {
  let left = 2;
  for (const rowId of ROW_IDS) {
    const row = state.rows[rowId];
    while (rowId !== skip && left > 0 && row.cards.length) {
      const gone = row.cards.pop()!;
      state.discard.push(...slotCards(gone));
      if (gone.kind === 'mark') row.rule = row.base ?? row.rule;
      left -= 1;
    }
  }
}

/** Cards in the River Bonus Area, as choices. */
export function bonusOptions(state: EternalState): (number | 'rare')[] {
  return [...(state.purplePile ?? []), ...(state.rarePile > 0 ? (['rare'] as const) : [])];
}

/** How often the River may still fill up. */
export function bonusLeft(state: EternalState): number {
  return state.rarePile + (state.purplePile?.length ?? 0);
}

function removeBonus(state: EternalState, value: number | 'rare'): Card {
  if (value === 'rare') {
    if (state.rarePile <= 0) throw new Error('No River Rare is left.');
    state.rarePile -= 1;
    return makeRare(state);
  }
  if (!state.purplePile?.includes(value)) throw new Error('That card is not in the River Bonus.');
  state.purplePile = state.purplePile.filter((n) => n !== value);
  return makeNumber(state, 'star', 'purple', value);
}

function kappa(state: EternalState) {
  const options = bonusOptions(state);
  if (options.length > 1) state.pending = { kind: 'kappa', options };
  else if (options.length) state.discard.push(removeBonus(state, options[0]!));
}

function golem(state: EternalState, area: Revival[], me: Revival) {
  const victim = area.find((slot) => slot !== me && slot.jewel);
  if (!victim) return;
  victim.jewel = false;
  me.jewel = true;
  pushLog(state, `The Golem steals the Jewel of ${ETERNAL_BY_ID[victim.eternal].name}. That curse is back.`);
  checkJewelStars(state);
  if (area === state.revival && area.indexOf(me) >= 6) runTasks(state, (task) => task === 'late-jewel');
}

/* ---------------------------------------------------------------- Jewels on Eternals */

function checkJewelStars(state: EternalState) {
  if ([0, 1, 2].every((index) => state.revival[index]?.jewel)) grantStar(state, 'jewels-3');
  if ([3, 4, 5].every((index) => state.revival[index]?.jewel)) grantStar(state, 'jewels-6');
}

function setJewel(state: EternalState, recipe: RecipeId | null, ref: number) {
  const entry = revivedSlots(state).find((item) => item.ref === ref);
  if (!entry || entry.slot.jewel) throw new Error('Choose an Eternal that still bears a curse.');
  entry.slot.jewel = true;
  if (recipe && recipe !== 'ghost') state.recipes = state.recipes.filter((id) => id !== recipe);
  if (recipe === 'one-five-nine' && stageOf(state) !== 'F') grantStar(state, 'one-five-nine');
  checkJewelStars(state);
  if (recipe === 'same-color' || recipe === 'diff-color' || recipe === 'triple') {
    runTasks(state, (task) => task === 'jewel');
  }
  if (ref >= 6 && ref < 100) runTasks(state, (task) => task === 'late-jewel');
  if (stageOf(state) === 'F' && state.recipes.length === 0) dragonKey(state, 'hand', 'all three hand Jewels are made.');
}

function offerJewel(state: EternalState, recipe: RecipeId, cards: Card[] | null, target: number) {
  if (!openRecipes(state).includes(recipe)) throw new Error('That Jewel is already made.');
  if (!cards && recipe === 'one-five-nine') throw new Error('The Witch cannot make 1, 5, and 9.');
  if (cards && !recipeWorks(recipe, cards)) throw new Error('Those cards do not make that Jewel.');
  if (!jewelTargets(state, recipe).includes(target)) throw new Error('Choose an Eternal that still bears a curse.');
  const { eternal } = revivedSlots(state).find((item) => item.ref === target)!.slot;
  const sealed = ETERNAL_BY_ID[eternal];
  const ends = curseEnds(sealed);
  tell(state, (p) => `${p.name} seal${p.s} ${sealed.name} with a Jewel: ${ends}.`);
  emit(state, { kind: 'jewel', title: `${sealed.name} is sealed`, text: sealed.power ? `${ends[0]!.toUpperCase()}${ends.slice(1)}.` : `From now on, ${ends}.`, seat: state.active, eternal });
  if (cards) {
    state.river.push(...cards);
    state.last = { seat: state.active, at: 'river', ids: cards.map((card) => card.id) };
  }
  setJewel(state, recipe, target);
}

/* ---------------------------------------------------------------- Stage F keys */

function dragonKey(state: EternalState, source: string, text: string) {
  if (state.outcome || state.keySources?.includes(source)) return;
  state.keySources = [...(state.keySources ?? []), source];
  addKey(state, text);
  if (!state.outcome) soon(state, { t: 'key-bonus' });
}

function coverDisc(state: EternalState, color: Color, by: number | 'gk') {
  state.discSpots = { ...state.discSpots, [color]: by };
  if (PLAYER_COLORS.every((item) => state.discSpots![item] != null)) dragonKey(state, 'discs', 'all four discs are placed.');
}

export function personalRoom(state: EternalState, seat: number): boolean {
  const player = state.players[seat];
  return stageOf(state) === 'F' && !!player && (player.moved ?? 0) < (state.players.length === 2 ? 2 : 1);
}

/** River sets that five of the cards in the River can claim now. */
export function riverSets(state: EternalState): RiverRecipeId[] {
  if (stageOf(state) !== 'F' || state.river.length < 5) return [];
  const isRare = (card: Card) => card.kind === 'rare';
  const color = (want: Color) => (card: Card) =>
    isRare(card) || (card.kind === 'number' && suitColors(card.suit).includes(want)) || (card.kind === 'skull' && card.suit === want);
  const num = (...ns: number[]) => (card: Card) => isRare(card) || (card.kind === 'number' && ns.includes(card.n));
  const any = () => true;
  const skull = (card: Card) => isRare(card) || card.kind === 'skull';
  const green3 = (card: Card) => isRare(card) || (card.kind === 'number' && card.n === 3 && suitColors(card.suit).includes('green'));
  const slots: Record<RiverRecipeId, ((card: Card) => boolean)[]> = {
    'rbgy-any': [color('red'), color('blue'), color('green'), color('yellow'), any],
    'rbgy-purple': [color('red'), color('blue'), color('green'), color('yellow'), color('purple')],
    'skull-rb': [isRare, skull, color('red'), color('blue'), any],
    'skull-gy': [isRare, skull, color('green'), color('yellow'), any],
    key: [num(5, 7), num(5, 7), num(5, 7), num(5, 7), num(5, 7)],
    star: [green3, green3, num(8), num(8), num(8)],
    disc: [isRare, color('purple'), color('purple'), any, any],
  };
  // The disc set needs a purple Skull (or a Rare in its place).
  slots.disc[3] = (card) => isRare(card) || (card.kind === 'skull' && card.suit === 'purple');
  return (state.riverRecipes ?? []).filter((id) => {
    const gives = RIVER_RECIPES.find((recipe) => recipe.id === id)!.gives;
    if (gives === 'jewel' && !jewelTargets(state, 'any3').length) return false;
    return fitsSlots(state.river, slots[id]);
  });
}

function claimRiver(state: EternalState, recipe: RiverRecipeId, target: number | undefined) {
  const info = RIVER_RECIPES.find((item) => item.id === recipe)!;
  if (info.gives === 'jewel') {
    if (target == null || !jewelTargets(state, 'any3').includes(target)) throw new Error('Choose an Eternal without a Jewel.');
  }
  state.riverRecipes = state.riverRecipes!.filter((id) => id !== recipe);
  tell(state, (p) => `${p.name} use${p.s} a River set: ${info.name}.`);
  emit(state, { kind: 'river', title: 'A set from the River', text: `${info.rule}.`, seat: state.active });
  if (info.gives === 'jewel') setJewel(state, null, target!);
  else if (info.gives === 'key') dragonKey(state, 'river', 'five 5s and 7s in the River.');
  else if (info.gives === 'star') grantStar(state, 'river');
  else {
    const options = PLAYER_COLORS.filter((color) => state.discSpots?.[color] == null);
    if (options.length) state.pending = { kind: 'gk-disc', options };
  }
}

function runKeyBonus(state: EternalState) {
  const options = state.keyBonuses ?? [];
  if (options.length) state.pending = { kind: 'key-bonus', options: [...options] };
}

function takeKeyBonus(state: EternalState, bonus: KeyBonusId) {
  state.keyBonuses = state.keyBonuses!.filter((id) => id !== bonus);
  tell(state, (p) => `${p.name} take${p.s} a bonus for the Key: ${KEY_BONUSES[bonus].name}.`);
  if (bonus === 'rare') state.river.unshift({ id: 'key-rare', kind: 'rare', idNum: 0 });
  else if (bonus === 'hearts') activePlayer(state).hand.push({ id: nextId(state, 'hearts'), kind: 'special', power: 'hearts' });
  else if (bonus === 'river-rare') state.rarePile += 1;
  else offerCamp(state);
}

function gkCardForHand(state: EternalState, card: GkCard): Card {
  if (card.kind === 'skull') return { id: nextId(state, `gk-${card.suit}`), kind: 'skull', suit: card.suit };
  return { id: nextId(state, 'gk-card'), kind: 'special', power: card.kind === 'jewel' ? 'jewel-3' : 'shuffle' };
}

/** The bottom row's 4th lap: the egg hatches, the row becomes the Dragon deck, the E Eternals arrive. */
function hatchDragon(state: EternalState, pick: GkCard | null) {
  const row = state.rows.bot;
  const cards: Card[] = [];
  for (const placed of row.cards) {
    if (placed.kind !== 'card') continue;
    cards.push(placed.card);
    state.discard.push(...(placed.under ?? []));
  }
  if (pick) cards.push(gkCardForHand(state, pick));
  activePlayer(state).deck.push(...shuffle(state, cards));
  state.dragon = true;
  const egg = state.egg!;
  state.egg = null;
  prepareRandomDecks(state, egg.eternals);
  state.sleeping.bot = egg.eternals;
  state.rows.bot = { rule: egg.fields[0]!, base: egg.fields[0]!, stack: egg.fields.slice(1), cards: [], lap: 0, closed: false };
  pushLog(state, 'The Dragon wakes. Four new Eternals sleep in the bottom lane.');
  emit(state, {
    kind: 'dragon',
    title: 'The Dragon wakes',
    text: 'A full River can no longer lose the match. Four new Eternals sleep in the bottom lane.',
    seat: state.active,
  });
}

/* ---------------------------------------------------------------- rows */

function rowIsFull(state: EternalState, rowId: RowId): boolean {
  const row = state.rows[rowId];
  return !row.closed && row.cards.length >= rowNeed(state, rowId) && !row.cards.some((placed) => isOpenSkull(placed));
}

function clearRow(state: EternalState, rowId: RowId) {
  const row = state.rows[rowId];
  state.discard.push(...row.cards.flatMap(slotCards));
  row.cards = [];
  if (!state.rules) return;
  const next = row.stack?.shift();
  if (next) {
    row.base = next;
    pushLog(state, `The lane has a new rule: ${FIELD_NAME[next]}.`);
  }
  row.rule = row.base ?? row.rule;
}

/** Rows a Camp card may land on. */
function campRows(state: EternalState): RowId[] {
  return ROW_IDS.filter((id) => {
    const row = state.rows[id];
    if (row.closed) return false;
    return row.cards.length < rowNeed(state, id) || row.cards.some((placed) => isOpenSkull(placed));
  });
}

function offerCamp(state: EternalState) {
  const options = campRows(state);
  if (options.length) state.pending = { kind: 'camp', options };
  else pushLog(state, 'There is no lane left for the Camp card.');
}

/** Resolve one full row. Returns true when something was resolved. */
function resolveRow(state: EternalState): boolean {
  const rowId = ROW_IDS.find((id) => rowIsFull(state, id));
  if (!rowId) return false;
  const row = state.rows[rowId];
  if (state.sleeping[rowId].length) {
    state.pending = { kind: 'revive', row: rowId, options: [...state.sleeping[rowId]] };
    pushLog(state, `${FIELD_NAME[row.rule]} is full, and an Eternal wakes.`);
    return true;
  }
  if (state.egg && rowId === 'bot') {
    row.closed = true;
    grantStar(state, 'bottom-lap');
    return true;
  }
  row.lap += 1;
  row.closed = true;
  pushLog(state, `${FIELD_NAME[row.rule]} is finished.`);
  if (rowId === 'top') offerCamp(state);
  else if (rowId === 'mid') {
    state.hearts = 3;
    pushLog(state, 'All three Hearts are back.');
  } else grantStar(state, 'bottom-lap');
  return true;
}

function wake(state: EternalState, rowId: RowId, eternalId: EternalId, own: boolean) {
  const row = state.rows[rowId];
  const eternal = ETERNAL_BY_ID[eternalId];
  const player = activePlayer(state);
  state.sleeping[rowId] = state.sleeping[rowId].filter((id) => id !== eternalId);
  row.lap += 1;

  let cards: Card[];
  if (eternal.family === 'E') {
    cards = state.randomDecks?.[eternalId] ?? [];
    delete state.randomDecks?.[eternalId];
  } else {
    cards = eternal.deck.map((spec): Card => {
      if (spec.kind === 'ability') return { id: nextId(state, `${eternalId}-ability`), kind: 'ability', eternal: eternalId };
      if (spec.kind === 'rare') return makeRare(state, `${eternalId}-rare`);
      if (spec.kind === 'skull') return { id: nextId(state, `${eternalId}-skull`), kind: 'skull', suit: spec.suit as Color };
      return makeNumber(state, eternalId, spec.suit!, spec.n!, eternalId);
    });
    if (!state.ordered) cards = shuffle(state, cards);
  }
  player.deck.push(...cards);
  // Four sleepers in one row: the 4th lap closes it and its cards stay.
  if (state.rules && row.lap >= 4) row.closed = true;
  else clearRow(state, rowId);

  tell(state, (p) => `${p.name} wake${p.s} ${eternal.name} and get${p.s} its ${cards.length} cards. ${eternal.curse}.`);
  emit(state, { kind: 'wake', title: `${eternal.name} wakes`, text: `${eternal.curse}.`, seat: state.active, eternal: eternalId });

  const me: Revival = { eternal: eternalId, jewel: false };
  let area = state.revival;
  if (stageOf(state) === 'B' && eternal.family === 'B') {
    if (state.ghost) state.revival.push({ eternal: state.ghost.eternal, jewel: false });
    state.ghost = me;
    addKey(state, `${eternal.name} is awake.`);
  } else if (own) {
    area = player.personal ??= [];
    area.push(me);
    const second = (player.moved ?? 0) > 0 ? player.second : undefined;
    player.moved = (player.moved ?? 0) + 1;
    const color = second ?? player.color;
    if (state.discSpots?.[color] !== 'gk') coverDisc(state, color, state.active);
  } else {
    state.revival.push(me);
  }
  if (state.outcome) return;
  if (state.revival.length >= 9) grantStar(state, 'nine');
  if (state.outcome) return;

  if (eternal.power === 'yeti') yeti(state);
  else if (eternal.power === 'cyclops') cyclops(state, rowId);
  else if (eternal.power === 'kappa') kappa(state);
  else if (eternal.power === 'golem') golem(state, area, me);
}

/* ---------------------------------------------------------------- the River */

function resolveRiver(state: EternalState) {
  if (state.river.length < 5) return;
  const options = riverSets(state);
  soon(state, { t: 'clear-river' });
  if (options.length) state.pending = { kind: 'river-recipe', options };
}

function clearRiver(state: EternalState) {
  if (state.river.length < 5) return;
  const gone = state.river.filter((card) => card.id !== 'key-rare');
  state.discard.push(...gone);
  state.river = state.river.filter((card) => card.id === 'key-rare');
  const options = bonusOptions(state);
  const bonus = options.length === 1 ? options[0] : undefined;
  if (bonus !== undefined) gainBonus(state, bonus);
  emit(state, { kind: 'flood', title: 'The River is full', text: 'Its cards wash away.', seat: state.active, cards: gone, bonus, left: bonusLeft(state) });
  if (!options.length) {
    if (state.dragon) pushLog(state, 'The River is full and washes away. The Dragon keeps you in the match.');
    else lose(state, { kind: 'river' }, 'The River filled up once more, and no Rare was left.');
    return;
  }
  if (bonus === undefined) state.pending = { kind: 'river-bonus', options };
}

function gainBonus(state: EternalState, value: number | 'rare') {
  const player = activePlayer(state);
  player.hand.push(removeBonus(state, value));
  const left = bonusLeft(state);
  tell(state, (p) => `The River is full and washes away. ${p.name} take${p.s} ${value === 'rare' ? 'a Wild Rare' : `the purple ${value}`}, and ${left} ${left === 1 ? 'is' : 'are'} left.`);
}

/* ---------------------------------------------------------------- turn flow */

function drawTo(state: EternalState, seat: number, count: number) {
  const player = state.players[seat]!;
  while (player.hand.length < count && player.deck.length) player.hand.push(player.deck.shift()!);
}

function endTurn(state: EternalState) {
  drawTo(state, state.active, refillSize(state, state.active));
  if (state.rareCheck) {
    checkHeldRares(state);
    state.rareCheck = false;
    if (state.outcome) return;
  }
  state.reveal = false;
  state.active = (state.active + 1) % state.players.length;
  state.turn = (state.turn ?? 0) + 1;
  const next: Todo[] = [{ t: 'begin' }];
  if (state.gkDeck) {
    state.gkTurns = (state.gkTurns ?? 0) + 1;
    const every = state.players.length === 2 ? 4 : state.players.length;
    if (state.gkTurns % every === 0) next.unshift({ t: 'gk' });
  }
  soon(state, ...next);
}

function beginTurn(state: EternalState) {
  if (hasAction(state)) return;
  const { name, hand } = activePlayer(state);
  if (hand.length) lose(state, { kind: 'stuck', seat: state.active }, `${name} could do nothing with the cards in hand.`);
  else lose(state, { kind: 'empty', seat: state.active }, `${name} had no card left at the start of their turn.`);
}

/** Resolve everything that is waiting until a player must choose. */
function settle(state: EternalState) {
  while (!state.outcome && !state.pending && state.todo?.length) {
    const step = state.todo.shift()!;
    switch (step.t) {
      case 'second':
        if (activePlayer(state).hand.some((card) => playableSecond(state, card))) {
          state.pending = { kind: 'second', forced: mustPlayTwo(state) };
        } else if (mustPlayTwo(state)) {
          lose(state, { kind: 'festival', seat: state.active }, `The Festival asked ${activePlayer(state).name} for a second card, and none fitted.`);
        }
        break;
      case 'rows':
        // Look again for a second full row once this one is settled.
        state.todo.unshift({ t: 'rows' });
        if (!resolveRow(state)) state.todo.shift();
        break;
      case 'river':
        resolveRiver(state);
        break;
      case 'clear-river':
        clearRiver(state);
        break;
      case 'star-bonus':
        runStarBonus(state);
        break;
      case 'key-bonus':
        runKeyBonus(state);
        break;
      case 'dragon': {
        const options = (state.gkHand ?? []).map((_, index) => index);
        if (options.length) state.pending = { kind: 'gk-card', options, dragon: true };
        else hatchDragon(state, null);
        break;
      }
      case 'end':
        endTurn(state);
        break;
      case 'gk':
        gkTurn(state);
        break;
      case 'begin':
        beginTurn(state);
        break;
      default:
    }
  }
}

function playableSecond(state: EternalState, card: Card): boolean {
  const toRiver = state.river.length < 5 && !(card.kind === 'skull' && !hasKeyRare(state));
  if (toRiver) return true;
  if (card.kind === 'ability' || card.kind === 'special') return false;
  return ROW_IDS.some((row) => legalFaces(state, card, row).length > 0);
}

/* ---------------------------------------------------------------- playing cards */

function playField(state: EternalState, cardId: string, rowId: RowId, face?: Face, index?: number) {
  const player = activePlayer(state);
  const card = player.hand.find((item) => item.id === cardId);
  if (!card) throw new Error('That card is not in your hand.');
  const row = state.rows[rowId];
  const white = card.kind === 'skull' && card.suit === 'white';
  const faces = white ? [] : legalFaces(state, card, rowId);
  const chosen = white ? 'a' : face && faces.includes(face) ? face : faces[0];
  const problem = white ? placeProblem(state, card, rowId, 'a', state.active, index) : null;
  if (!chosen || problem) throw new Error(problem ?? placeProblem(state, card, rowId) ?? 'That card does not fit this lane.');
  takeCard(player, cardId);
  const placed: PlacedCard = {
    kind: 'card',
    card,
    left: leftOf(card, chosen),
    right: rightOf(card, chosen),
    wild: card.kind === 'rare',
  };
  let pos = row.cards.length;
  const openAt = row.cards.findIndex((item) => isOpenSkull(item));
  if (white) {
    pos = index ?? row.cards.findIndex((item) => isOpenSkull(item) && item.card.kind === 'skull' && item.card.suit !== 'white');
  } else if (openAt >= 0 && card.kind !== 'skull') pos = openAt;
  const below = row.cards[pos];
  if (below?.kind === 'card') placed.under = [...(below.under ?? []), below.card];
  row.cards[pos] = placed;
  state.last = { seat: state.active, at: rowId, ids: [card.id] };
  tell(state, (p) => `${p.name} play${p.s} ${aCard(card)} on ${below ? 'a Skull' : FIELD_NAME[row.rule]}.`);
  if (card.kind === 'number') {
    if (below) strike(state, card.n);
    if (state.outcome) return;
    if (state.stars.length < 3) runTasks(state, (task) => task === `play-${card.n}`);
  }
  if (card.kind === 'rare') {
    const prev = row.cards[pos - 1];
    if (prev?.kind === 'card' && prev.card.kind === 'rare') runTasks(state, (task) => task === 'rares');
  }
  if (!state.outcome && card.kind !== 'skull' && row.cards[pos]) landed(state, rowId, pos);
}

function playRiver(state: EternalState, cardId: string) {
  const player = activePlayer(state);
  const held = player.hand.find((card) => card.id === cardId);
  if (!held) throw new Error('That card is not in your hand.');
  const problem = riverProblem(state, held);
  if (problem) throw new Error(problem);
  state.river.push(takeCard(player, cardId));
  state.last = { seat: state.active, at: 'river', ids: [cardId] };
  tell(state, (p) => `${p.name} put${p.s} ${aCard(held)} into the River.`);
}

function landCamp(state: EternalState, rowId: RowId) {
  const row = state.rows[rowId];
  tell(state, (p) => `${p.name} lay${p.s} the Camp card on ${FIELD_NAME[row.rule]}: any number fits there now.`);
  row.rule = 'camp';
  const openAt = row.cards.findIndex((item) => isOpenSkull(item));
  const pos = openAt >= 0 ? openAt : row.cards.length;
  const below = row.cards[pos];
  if (below?.kind === 'card') state.discard.push(...slotCards(below));
  const id = nextId(state, 'camp');
  row.cards[pos] = { kind: 'mark', id };
  state.last = { seat: state.active, at: rowId, ids: [id] };
  landed(state, rowId, pos);
}

export function swapSpots(state: EternalState): { row: RowId; index: number }[] {
  return ROW_IDS.flatMap((row) =>
    !state.rules && state.rows[row].closed
      ? []
      : state.rows[row].cards.flatMap((slot, index) => (slot.kind === 'card' ? [{ row, index }] : []))
  );
}

function useAbility(state: EternalState, cardId: string) {
  const player = activePlayer(state);
  const card = player.hand.find((item) => item.id === cardId);
  if (card?.kind === 'special') {
    takeCard(player, card.id);
    state.discard.push(card);
    if (card.power === 'hearts') {
      state.hearts = 3;
      tell(state, (p) => `${p.name} bring${p.s} all three Hearts back.`);
    } else if (card.power === 'shuffle') {
      dealHands(state, (state.active + 1) % state.players.length);
      tell(state, (p) => `${p.name} shuffle${p.s} all hands and deal${p.s} them again.`);
    } else if (state.recipes.includes('triple') && jewelTargets(state, 'triple').length) {
      state.pending = { kind: 'gk-jewel' };
    } else tell(state, (p) => `${p.name} play${p.s} the Jewel card, but nothing happens.`);
    return;
  }
  if (!card || card.kind !== 'ability') throw new Error('Choose an ability card.');
  let kind = ETERNAL_BY_ID[card.eternal].ability;
  if (!state.rules && card.eternal === 'kraken') kind = 'draw';

  if (kind === 'swap' && swapSpots(state).length) {
    state.pending = { kind: 'swap', cardId: card.id };
    return;
  }
  if (kind === 'jewel' && witchOffers(state).length + witchRiverOffers(state).length) {
    state.pending = { kind: 'witch' };
    return;
  }
  takeCard(player, card.id);
  if (kind === 'stage' && stageOf(state) === 'A') {
    state.stageCards += 1;
    tell(state, (p) => `${p.name} play${p.s} a Star card (${state.stageCards} of 3).`);
    if (state.stageCards >= 3) grantStar(state, 'abilities');
    return;
  }
  state.discard.push(card);
  tell(state, (p) => `${p.name} use${p.s} the ${cardName(card)}.`);
  if (kind === 'stage') {
    if (stageOf(state) !== 'E') starBonus(state);
    else if (isPlus(state)) {
      state.hearts = Math.min(3, state.hearts + 1);
      pushLog(state, 'One Heart is back.');
    } else revealHands(state, ETERNAL_BY_ID[card.eternal].name);
  } else if (kind === 'reveal') revealHands(state, 'Ghost');
  else if (kind === 'heart') {
    state.hearts = Math.min(3, state.hearts + 1);
    pushLog(state, 'One Heart is back.');
  } else if (kind === 'rare-back') {
    const options: (number | 'rare')[] = state.discard.some((item) => item.kind === 'rare') ? ['rare'] : [];
    if (isPro(state)) {
      options.unshift(
        ...new Set(state.discard.flatMap((item) => (item.kind === 'number' && item.suit === 'purple' ? [item.n] : [])))
      );
    }
    if (options.length > 1) state.pending = { kind: 'medusa', options };
    else if (options.length) returnBonus(state, options[0]!);
    else pushLog(state, isPro(state) ? 'No Rare or purple card was used up yet, so nothing comes back.' : 'No Rare was used up yet, so nothing comes back.');
  } else if (kind === 'take') {
    const count = Math.min(2, state.river.filter((item) => item.id !== 'key-rare').length);
    if (count) state.pending = { kind: 'kraken', count };
    else pushLog(state, 'The River is empty, so there is nothing to take.');
  } else if (kind === 'draw') {
    if (state.players.some((item) => item.deck.length)) state.pending = { kind: 'mummy', left: 3 };
  } else pushLog(state, 'It finds nothing to do.');
}

/** Why this card would do nothing right now, or null. */
export function abilityIdle(state: EternalState, card: Card): string | null {
  const heartsFull = state.hearts >= 3 ? 'All three Hearts are still there.' : null;
  if (card.kind === 'special') {
    if (card.power === 'hearts') return heartsFull;
    if (card.power === 'shuffle' || (state.recipes.includes('triple') && jewelTargets(state, 'triple').length)) return null;
    return 'This Jewel is made already, or no Eternal needs one.';
  }
  if (card.kind !== 'ability') return null;
  const stage = stageOf(state);
  switch (ETERNAL_BY_ID[card.eternal].ability) {
    case 'swap':
      return swapSpots(state).length ? null : 'There is no card on the lanes yet.';
    case 'jewel':
      return witchOffers(state).length + witchRiverOffers(state).length ? null : 'No Eternal needs a Jewel now.';
    case 'heart':
      return heartsFull;
    case 'rare-back': {
      const back = state.discard.some((item) => item.kind === 'rare' || (isPro(state) && item.kind === 'number' && item.suit === 'purple'));
      return back ? null : isPro(state) ? 'No Rare or purple card has been used up yet.' : 'No Rare has been used up yet.';
    }
    case 'take':
      return state.river.some((item) => item.id !== 'key-rare') ? null : 'The River is empty.';
    case 'draw':
      return state.players.some((item) => item.deck.length) ? null : 'All decks are empty.';
    case 'stage':
      if (stage === 'E' && isPlus(state)) return heartsFull;
      if ((stage === 'B' || stage === 'C') && !state.purpleStars?.length) return 'No purple card is left.';
      if (stage === 'D' && !state.whiteSkulls) return 'No White Skull is left.';
      if (stage === 'F' && !state.gkHand?.length) return 'The Gate Keeper has no card left.';
      return null;
    default:
      return null;
  }
}

function returnBonus(state: EternalState, value: number | 'rare') {
  const index = state.discard.findIndex((item) =>
    value === 'rare' ? item.kind === 'rare' : item.kind === 'number' && item.suit === 'purple' && item.n === value
  );
  if (index < 0) throw new Error('That card is not in the discard pile.');
  state.discard.splice(index, 1);
  if (value === 'rare') state.rarePile += 1;
  else state.purplePile = [...(state.purplePile ?? []), value];
  pushLog(state, `${value === 'rare' ? 'A Rare' : `The purple ${value}`} is back beside the River.`);
}

/** Recipes the Witch may still make. */
export function witchOffers(state: EternalState): RecipeId[] {
  return openRecipes(state).filter((id) => id !== 'one-five-nine' && jewelTargets(state, id).length > 0);
}

/** Stage F: the Witch may make a River Jewel as well. */
export function witchRiverOffers(state: EternalState): RiverRecipeId[] {
  if (!jewelTargets(state, 'any3').length) return [];
  return (state.riverRecipes ?? []).filter((id) => RIVER_RECIPES.find((item) => item.id === id)!.gives === 'jewel');
}

function expect<K extends NonNullable<Pending>['kind']>(state: EternalState, kind: K) {
  if (state.pending?.kind !== kind) throw new Error('That choice is not open.');
  return state.pending as Extract<Pending, { kind: K }>;
}

function pickValue(state: EternalState, value: number | string) {
  const pending = state.pending;
  const player = activePlayer(state);
  if (!pending || !('options' in pending) || !(pending.options as (number | string)[]).includes(value)) {
    throw new Error('That choice is not open.');
  }
  state.pending = null;
  switch (pending.kind) {
    case 'purple-star':
      state.purpleStars = state.purpleStars!.filter((n) => n !== value);
      player.hand.push(makeNumber(state, 'star', 'purple', value as number));
      tell(state, (p) => `${p.name} take${p.s} the purple ${value}.`);
      break;
    case 'river-bonus':
      gainBonus(state, value as number | 'rare');
      break;
    case 'kappa':
      state.discard.push(removeBonus(state, value as number | 'rare'));
      break;
    case 'medusa':
      returnBonus(state, value as number | 'rare');
      break;
    case 'key-bonus':
      takeKeyBonus(state, value as KeyBonusId);
      break;
    case 'gk-card': {
      const [card] = state.gkHand!.splice(value as number, 1);
      tell(state, (p) => `${p.name} take${p.s} a card of the Gate Keeper: ${gkLabel(card!)}.`);
      if (pending.dragon) hatchDragon(state, card!);
      else player.hand.push(gkCardForHand(state, card!));
      break;
    }
    case 'gk-disc':
      coverDisc(state, value as Color, 'gk');
      break;
    case 'task': {
      const deck = state.taskDeck!;
      deck.splice(deck.indexOf(value as TaskId), 1);
      state.players[pending.seat]!.tasks!.push(value as TaskId);
      tell(state, (p) => `${p.name} take${p.s} a new task.`, pending.seat);
      break;
    }
    default:
      throw new Error('That choice is not open.');
  }
}

/** Steps after the action itself. */
const AFTER: Todo[] = [{ t: 'rows' }, { t: 'river' }, { t: 'end' }];

function reduce(state: EternalState, action: Action) {
  const player = activePlayer(state);
  if (action.type === 'solo-draw') {
    if (!canSoloDraw(state, action.seat)) throw new Error('That Golem cannot draw now.');
    const golemSeat = state.players[action.seat]!;
    golemSeat.draws! -= 1;
    golemSeat.hand.push(golemSeat.deck.shift()!);
    pushLog(state, `${golemSeat.name} uses a disc and draws a card.`);
    return;
  }

  // Answers to an open choice; the waiting steps continue afterwards.
  switch (action.type) {
    case 'revive': {
      const pending = expect(state, 'revive');
      if (!pending.options.includes(action.eternal)) throw new Error('That Eternal does not sleep in this lane.');
      state.pending = null;
      if (personalRoom(state, state.active)) {
        state.pending = { kind: 'place', row: pending.row, eternal: action.eternal };
      } else wake(state, pending.row, action.eternal, false);
      return;
    }
    case 'place': {
      const pending = expect(state, 'place');
      state.pending = null;
      wake(state, pending.row, pending.eternal, action.own);
      return;
    }
    case 'camp': {
      const pending = expect(state, 'camp');
      if (!pending.options.includes(action.row)) throw new Error('The Camp card cannot go there.');
      state.pending = null;
      landCamp(state, action.row);
      return;
    }
    case 'swap': {
      const pending = expect(state, 'swap');
      const slot = state.rows[action.row].cards[action.index];
      if (slot?.kind !== 'card' || (!state.rules && state.rows[action.row].closed)) {
        throw new Error('Choose a card on a lane.');
      }
      state.pending = null;
      const minotaur = takeCard(player, pending.cardId);
      player.hand.push(slot.card);
      state.rows[action.row].cards[action.index] = {
        kind: 'card',
        card: minotaur,
        left: null,
        right: null,
        wild: true,
        ...(slot.under?.length ? { under: slot.under } : {}),
      };
      state.last = { seat: state.active, at: action.row, ids: [minotaur.id] };
      tell(state, (p) => `${p.name} take${p.s} ${aCard(slot.card)} from ${FIELD_NAME[state.rows[action.row].rule]} and leave${p.s} the Minotaur there.`);
      landed(state, action.row, action.index);
      return;
    }
    case 'witch': {
      expect(state, 'witch');
      const card = player.hand.find((item) => item.kind === 'ability' && item.eternal === 'witch');
      if (!card) throw new Error('The Witch card is gone.');
      state.pending = null;
      takeCard(player, card.id);
      state.discard.push(card);
      offerJewel(state, action.recipe, null, action.target);
      return;
    }
    case 'river-recipe': {
      if (state.pending?.kind === 'witch') {
        if (!action.recipe || !witchRiverOffers(state).includes(action.recipe)) throw new Error('The Witch cannot make that.');
        state.pending = null;
        const card = player.hand.find((item) => item.kind === 'ability' && item.eternal === 'witch')!;
        state.discard.push(takeCard(player, card.id));
        claimRiver(state, action.recipe, action.target);
        return;
      }
      const pending = expect(state, 'river-recipe');
      state.pending = null;
      if (!action.recipe) return;
      if (!pending.options.includes(action.recipe)) throw new Error('The River does not hold that set.');
      claimRiver(state, action.recipe, action.target);
      return;
    }
    case 'target': {
      expect(state, 'gk-jewel');
      state.pending = null;
      offerJewel(state, 'triple', null, action.target);
      return;
    }
    case 'take': {
      if (state.pending?.kind === 'mummy') {
        throw new Error('Choose a deck.');
      }
      const pending = expect(state, 'kraken');
      const ids = new Set(action.cardIds);
      const taken = state.river.filter((card) => ids.has(card.id) && card.id !== 'key-rare');
      if (taken.length !== pending.count || ids.size !== pending.count) throw new Error(`Take ${pending.count} from the River.`);
      state.pending = null;
      state.river = state.river.filter((card) => !ids.has(card.id));
      player.hand.push(...taken);
      tell(state, (p) => `${p.name} take${p.s} ${taken.map(aCard).join(' and ')} out of the River.`);
      return;
    }
    case 'pick': {
      if (state.pending?.kind === 'mummy') {
        const from = state.players[Number(action.value)];
        const card = from?.deck.shift();
        if (!card) throw new Error('That deck is empty.');
        player.hand.push(card);
        const left = state.pending.left - 1;
        state.pending = left > 0 && state.players.some((item) => item.deck.length) ? { kind: 'mummy', left } : null;
        tell(state, (p) => `${p.name} draw${p.s} a card from ${from === player ? (p.me ? 'your own deck' : 'their own deck') : `${personOf(from!.name, false).whose} deck`}.`);
        return;
      }
      pickValue(state, action.value);
      return;
    }
    case 'pass': {
      const pending = expect(state, 'second');
      if (pending.forced) throw new Error('Festival: you must play a second card.');
      state.pending = null;
      return;
    }
    default:
  }

  if (state.pending?.kind === 'second' && (action.type === 'field' || action.type === 'river')) {
    if (action.type === 'river' && state.river.length >= 5) throw new Error('The River is full.');
    state.pending = null;
    if (action.type === 'river') playRiver(state, action.cardId);
    else playField(state, action.cardId, action.row, action.face, action.index);
    return;
  }
  if (state.pending) throw new Error('Finish the choice on the table.');

  if (action.type === 'disc') {
    const problem = discProblem(state, action.slot);
    if (problem) throw new Error(problem);
    if (player.discs[action.slot] === action.at) return;
    player.discs[action.slot] = action.at;
    const where = action.at === null ? null : action.at === 'river' ? 'the River' : FIELD_NAME[state.rows[action.at].rule];
    tell(state, (p) => (where ? `${p.name} point${p.s} at ${where}.` : `${p.name} take${p.s} a disc back.`));
    return;
  }
  if (action.type === 'field' || action.type === 'river') {
    const blocked = twoCardProblem(state);
    if (blocked) throw new Error(blocked);
    const two = mayPlayTwo(state);
    state.todo = [...(two ? [{ t: 'second' } as Todo] : []), ...AFTER];
    if (action.type === 'river') playRiver(state, action.cardId);
    else playField(state, action.cardId, action.row, action.face, action.index);
    return;
  }
  state.todo = [...AFTER];
  if (action.type === 'give') {
    if (!canGive(state)) throw new Error('No Heart is left.');
    const to = state.players[action.to];
    if (action.to === state.active || !to) throw new Error('Pass the card to somebody else.');
    const card = takeCard(player, action.cardId);
    to.hand.push(card);
    state.hearts -= 1;
    tell(
      state,
      (p) => (p.me ? `You pass ${aCard(card)} to ${to.name} (1 Heart).` : `${p.name} passes a card to ${to.name} (1 Heart).`),
      state.active,
      { seat: action.to, text: `${player.standIn ? `${player.name} (computer)` : player.name} gave you ${aCard(card)} (1 Heart).` }
    );
    return;
  }
  if (action.type === 'jewel') {
    if (new Set(action.cardIds).size !== action.cardIds.length) throw new Error('Choose different cards.');
    const cards = action.cardIds.map((id) => takeCard(player, id));
    offerJewel(state, action.recipe, cards, action.target);
    return;
  }
  if (action.type === 'ability') {
    useAbility(state, action.cardId);
    return;
  }
  throw new Error('Unknown action.');
}

/** Why a signal disc cannot be used (Stage E), or null. */
export function discProblem(state: EternalState, slot: 0 | 1): string | null {
  if (state.solo) return 'With Golems, a disc draws a card';
  if (stageOf(state) !== 'E') return null;
  if (state.stars.length < 1) return 'After the 1st Star';
  if (isPlus(state) && slot === 1) return 'Only one disc each';
  return null;
}

/** Who plays a seat has nothing to do with whose turn it is, and an open choice stays open. */
function changeSeat(state: EternalState, action: Extract<Action, { type: 'stand-in' | 'take-over' }>) {
  const player = state.players[action.seat];
  if (!player || state.solo) throw new Error('Nobody sits there.');
  if (action.type === 'take-over') {
    if (!player.ai) return;
    const before = player.name;
    player.name = distinctNames([...state.players.filter((p) => p !== player).map((p) => p.name), action.name.trim() || before]).pop()!;
    player.ai = false;
    delete player.standIn;
    addLine(state, { seat: action.seat, text: `${player.name} plays for ${before} now.`, you: `You play for ${before} now.` });
    return;
  }
  if (action.on ? player.ai : !player.standIn) return;
  player.ai = action.on;
  if (action.on) player.standIn = true;
  else delete player.standIn;
  addLine(state, {
    seat: action.seat,
    text: action.on ? `${player.name} is away. The computer plays on.` : `${player.name} is back.`,
    you: action.on ? 'You were away. The computer played on.' : 'You are back.',
  });
}

export function apply(state: EternalState, action: Action): EternalState {
  if (state.outcome) throw new Error('The match is already over.');
  const next = structuredClone(state);
  if (action.type === 'stand-in' || action.type === 'take-over') {
    changeSeat(next, action);
    return next;
  }
  // A save from before the waiting steps were stored: finish its open choice, then the turn.
  if (next.pending && !next.todo?.length) next.todo = [...AFTER];
  reduce(next, action);
  if (action.type !== 'disc' && action.type !== 'solo-draw') settle(next);
  return next;
}

/* ---------------------------------------------------------------- setup */

function startingHandAndDeck(state: EternalState, seat: number, count: number, color: Color, second?: Color): Card[] {
  const main = [1, 2, 3, 4, 5].map((n): Card => ({ id: `s${seat}-${color}-${n}`, kind: 'number', suit: color, n }));
  const deck = state.ordered ? main : shuffle(state, main);
  if (count !== 2 || !second) return deck;
  const other = [1, 2, 3, 4, 5].map((n): Card => ({ id: `s${seat}-${second}-${n}`, kind: 'number', suit: second, n }));
  return [...deck, ...(state.ordered ? other : shuffle(state, other)).slice(0, 2)];
}

function pickFamily(state: EternalState, family: Family, count: number): EternalId[] {
  const ids = ETERNALS.filter((eternal) => eternal.family === family).map((eternal) => eternal.id);
  return (state.ordered ? ids : shuffle(state, ids)).slice(0, count);
}

function randomDeck(state: EternalState): Card[] {
  const cards: Card[] = RANDOM_SUITS.flatMap((suit) =>
    [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => makeNumber(state, 'random', suit, n))
  );
  const noRares = isPro(state) || (stageOf(state) === 'E' && isPlus(state));
  if (!noRares) for (let i = 0; i < 4; i += 1) cards.push(makeRare(state, 'random-rare'));
  return shuffle(state, cards);
}

function prepareRandomDecks(state: EternalState, ids: EternalId[]) {
  const cards = randomDeck(state);
  state.randomDecks = { ...state.randomDecks };
  ids.forEach((id, i) => (state.randomDecks![id] = cards.slice(i * 8, i * 8 + 8)));
}

function makeRow(fields: FieldRule[]): RowState {
  return { rule: fields[0]!, base: fields[0]!, stack: fields.slice(1), cards: [], lap: 0, closed: false };
}

function setupStage(state: EternalState) {
  const stage = stageOf(state);
  if (stage === 'F') {
    setupDragon(state);
    return;
  }
  const layout = layoutFor(stage, state.mode ?? 'beginner');
  const pool = layout.pool ? shuffle(state, layout.pool) : [];
  const fields = (spec: FieldSpec): FieldRule[] => {
    if (spec === 'pool') return pool.splice(0, 4);
    return Array.isArray(spec) ? shuffle(state, spec) : [spec];
  };
  for (const rowId of ROW_IDS) {
    const { field, family } = layout.rows[rowId];
    state.rows[rowId] = makeRow(fields(field));
    let ids = pickFamily(state, family, stage === 'B' && family === 'B' ? 4 : 3);
    if (stage === 'A' && isPlus(state) && family === 'C' && !ids.includes('medusa')) ids = ['medusa', ...ids.slice(1)];
    state.sleeping[rowId] = ids;
    if (family === 'E') prepareRandomDecks(state, ids);
  }

  if (isPro(state)) {
    state.rarePile = 0;
    state.purplePile = [1, 5, 9];
  }
  if (stage === 'A' && isPlus(state)) {
    state.rarePile = 0;
    state.discard.push(makeRare(state));
  }
  if (stage !== 'A') state.keys = 0;
  if (stage === 'B') state.ghost = null;
  if (stage === 'B' || stage === 'C') {
    state.purpleStars = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((n) => !state.purplePile?.includes(n));
  }
  if (stage === 'C') {
    const pairs = [1, 2, 3, 4].map((level) =>
      shuffle(
        state,
        PUZZLES.flatMap((puzzle, index) => (puzzle.level === level ? [index] : []))
      ).slice(0, 2)
    );
    state.puzzles = [pairs.map((pair) => pair[0]!), pairs.map((pair) => pair[1]!)];
  }
  if (stage === 'D') {
    state.hp = MAX_HP;
    state.whiteSkulls = 4;
  }
  if (stage === 'D' || (stage === 'B' && isPlus(state))) {
    const first: GkCard[] = [...GK_FIRST_HALF];
    if (state.players.length === 3) first.push({ kind: 'nothing' }, { kind: 'nothing' });
    state.gkDeck = [...shuffle(state, first), ...shuffle(state, GK_SECOND_HALF)];
    state.gkTurns = 0;
  }
  if (stage === 'E') setupTasks(state);
}

function setupTasks(state: EternalState) {
  const numbers = shuffle(state, NUMBER_TASKS);
  const general = shuffle(
    state,
    GENERAL_TASKS.filter((task) => !isPlus(state) || (task !== 'late-jewel' && task !== 'hold-rare'))
  );
  state.players.forEach((player) => (player.tasks = ['start', numbers.shift()!, general.shift()!]));
  state.taskDeck = state.players.length === 4 ? [] : general;
  state.tasksDone = [];
  state.keySteps = { red: 0, blue: 0, green: 0, yellow: 0 };
}

function setupDragon(state: EternalState) {
  const fields = shuffle(state, DRAGON_POOL);
  state.rows = {
    top: makeRow(['mountain']),
    mid: makeRow(fields.slice(0, 4)),
    bot: makeRow(fields.slice(4, 8)),
  };
  for (const family of ['A', 'B', 'C'] as Family[]) {
    pickFamily(state, family, 3).forEach((id, i) => state.sleeping[ROW_IDS[i]!].push(id));
  }
  state.recipes = ['any3', 'triple', 'one-five-nine'];
  state.riverRecipes = RIVER_RECIPES.map((recipe) => recipe.id);
  state.gkHand = [...GK_SECOND_HALF];
  state.keyBonuses = ['rare', 'hearts', 'camp', 'river-rare'];
  state.keySources = [];
  state.discSpots = {};
  state.keys = 0;
  state.dragon = false;
  state.egg = { eternals: pickFamily(state, 'E', 4), fields: shuffle(state, GHOST_TOWN) };
}

export function createGame(options: CreateOptions): EternalState {
  const solo = !!options.solo;
  const seats = solo
    ? ['Golem Alpha', 'Golem Beta', 'Golem Gamma'].map((name) => ({ name, ai: false }))
    : options.players;
  const count = seats.length;
  if (count < 1 || count > 4) throw new Error('Seat 1 to 4 players.');
  const seed = options.seed ?? 1;
  const stage = options.stage;
  const preset = presetById(options.preset);
  const state: EternalState = {
    seed,
    rng: seed >>> 0 || 1,
    preset: stage ? 'beginner' : preset.id,
    players: [],
    rows: {
      top: makeRow([preset.lanes.top]),
      mid: makeRow([preset.lanes.mid]),
      bot: makeRow([preset.lanes.bot]),
    },
    sleeping: { top: [], mid: [], bot: [] },
    revival: [],
    recipes: recipesForSeatCount(count),
    river: [],
    rarePile: 3,
    hearts: 3,
    stageCards: 0,
    stars: [],
    discard: [],
    active: 0,
    pending: null,
    reveal: false,
    nid: 0,
    log: [],
    turn: 0,
    outcome: null,
    reason: '',
    ordered: !!options.ordered,
    rules: 2,
    todo: [],
    events: [],
    eventSeq: 0,
  };
  if (stage) {
    state.stage = stage;
    state.mode = stage === 'F' ? 'standard' : (options.mode ?? 'beginner');
  }
  if (solo) state.solo = true;
  const seconds: Color[] = options.swapSecond ? ['yellow', 'green'] : ['green', 'yellow'];
  seats.forEach((seat, index) => {
    const color = PLAYER_COLORS[index] ?? 'red';
    const second = count === 2 ? seconds[index] : undefined;
    const player: PlayerState = {
      id: index,
      name: seat.name.trim() || `Player ${index + 1}`,
      ai: seat.ai,
      color,
      hand: [],
      deck: [],
      discs: [null, null],
    };
    if (second) player.second = second;
    if (solo) player.draws = 2;
    if (stage === 'F') {
      const eternal = COLOR_ETERNAL[color]!;
      const cards = ETERNAL_BY_ID[eternal].deck.map((spec): Card =>
        spec.kind === 'skull'
          ? { id: nextId(state, `${eternal}-skull`), kind: 'skull', suit: spec.suit as Color }
          : makeNumber(state, eternal, spec.suit!, spec.n!, eternal)
      );
      player.deck = state.ordered ? cards : shuffle(state, cards);
      player.personal = [{ eternal, jewel: false }];
      player.moved = 0;
    } else player.deck = startingHandAndDeck(state, index, count, color, second);
    state.players.push(player);
  });
  if (stage) setupStage(state);
  else (['A', 'B', 'C'] as Family[]).forEach((family, i) => (state.sleeping[ROW_IDS[i]!] = pickFamily(state, family, 3)));
  state.players.forEach((player, seat) => {
    player.hand = player.deck.splice(0, solo && stage !== 'F' && seat > 0 ? 2 : 3);
  });
  pushLog(state, stage ? `${stageTitle(stage, state.mode)}. ${stageById(stage).goal}` : `${preset.name}. Light 4 of the 6 Stars.`);
  beginTurn(state);
  return state;
}

/* ---------------------------------------------------------------- legal actions and AI */

/** Every sensible legal action for the seat to act. Used by the AI and by tests. */
export function legalActions(state: EternalState): Action[] {
  if (state.outcome) return [];
  const pending = state.pending;
  const player = activePlayer(state);
  const out: Action[] = [];
  const cardPlays = () => {
    for (const card of player.hand) {
      if (riverProblem(state, card) === null) out.push({ type: 'river', cardId: card.id });
      if (card.kind === 'skull' && card.suit === 'white') {
        for (const spot of whiteSkullSpots(state)) out.push({ type: 'field', cardId: card.id, ...spot });
        continue;
      }
      for (const row of ROW_IDS) {
        for (const face of legalFaces(state, card, row)) out.push({ type: 'field', cardId: card.id, row, face });
      }
    }
  };
  if (pending) {
    switch (pending.kind) {
      case 'revive':
        return pending.options.map((eternal) => ({ type: 'revive', eternal }));
      case 'place':
        return [
          { type: 'place', own: true },
          { type: 'place', own: false },
        ];
      case 'camp':
        return pending.options.map((row) => ({ type: 'camp', row }));
      case 'swap':
        return swapSpots(state).map((spot) => ({ type: 'swap', ...spot }));
      case 'witch':
        return [
          ...witchOffers(state).flatMap((recipe) =>
            jewelTargets(state, recipe).map((target): Action => ({ type: 'witch', recipe, target }))
          ),
          ...witchRiverOffers(state).flatMap((recipe) =>
            jewelTargets(state, 'any3').map((target): Action => ({ type: 'river-recipe', recipe, target }))
          ),
        ];
      case 'river-recipe': {
        const targets = jewelTargets(state, 'any3');
        for (const recipe of pending.options) {
          if (RIVER_RECIPES.find((item) => item.id === recipe)!.gives !== 'jewel') out.push({ type: 'river-recipe', recipe });
          else for (const target of targets) out.push({ type: 'river-recipe', recipe, target });
        }
        out.push({ type: 'river-recipe', recipe: null });
        return out;
      }
      case 'gk-jewel':
        return jewelTargets(state, 'triple').map((target) => ({ type: 'target', target }));
      case 'kraken':
        return subsets(
          state.river.filter((card) => card.id !== 'key-rare'),
          pending.count
        ).map((cards) => ({ type: 'take', cardIds: cards.map((card) => card.id) }));
      case 'mummy':
        return state.players.flatMap((item, seat): Action[] => (item.deck.length ? [{ type: 'pick', value: seat }] : []));
      case 'second':
        cardPlays();
        if (!pending.forced) out.push({ type: 'pass' });
        return out;
      default:
        return (pending.options as (number | string)[]).map((value) => ({ type: 'pick', value }));
    }
  }
  if (!twoCardProblem(state)) cardPlays();
  for (const card of player.hand) {
    if (card.kind === 'ability' || card.kind === 'special') out.push({ type: 'ability', cardId: card.id });
  }
  for (const recipe of openRecipes(state)) {
    const targets = jewelTargets(state, recipe);
    if (!targets.length) continue;
    for (const group of jewelGroups(player.hand, recipe).slice(0, 2)) {
      for (const target of targets) {
        out.push({ type: 'jewel', recipe, cardIds: group.map((card) => card.id), target });
      }
    }
  }
  if (canGive(state)) {
    for (const card of player.hand) {
      state.players.forEach((_, to) => {
        if (to !== state.active) out.push({ type: 'give', cardId: card.id, to });
      });
    }
  }
  state.players.forEach((_, seat) => {
    if (canSoloDraw(state, seat)) out.push({ type: 'solo-draw', seat });
  });
  return out;
}

/** Losing like this follows from what everybody can see, so a warning gives nothing away. */
const FORESEEN: End['kind'][] = ['empty', 'river', 'festival', 'star-too-early', 'game-over-card'];

/** Does this move lose the match at once, however the choices it opens are answered? */
export function foreseeLoss(state: EternalState, action: Action): End | null {
  const start = { ...state, log: [], events: [] };
  // The next card of the Gate Keeper is a secret.
  if (start.gkDeck?.length) start.gkDeck = [{ kind: 'nothing' }, ...start.gkDeck.slice(1)];
  let looks = 200;
  const walk = (from: EternalState, step: Action): End | null => {
    looks -= 1;
    if (looks < 0) return null;
    const next = apply(from, step);
    if (next.outcome) return next.outcome === 'loss' && next.end && FORESEEN.includes(next.end.kind) ? next.end : null;
    if (!next.pending) return null;
    let end: End | null = null;
    for (const answer of legalActions(next)) {
      end = walk(next, answer);
      if (!end) return null;
    }
    return end;
  };
  try {
    return walk(start, action);
  } catch {
    return null;
  }
}

/** How many of the 45 plain cards could go next in this row. */
function rowRoom(state: EternalState, rowId: RowId): number {
  let count = 0;
  for (const suit of COLORS) {
    for (let n = 1; n <= 9; n += 1) {
      if (placeProblem(state, { id: 'probe', kind: 'number', suit, n }, rowId) === null) count += 1;
    }
  }
  return count;
}

/** Share of the current puzzle that stands on the field and can still be finished. */
function puzzleProgress(state: EternalState, puzzle: number): number {
  const shape = PUZZLES[puzzle]!.rows;
  let best = 0;
  for (let row = 0; row + shape.length <= 3; row += 1) {
    for (let col = 0; col + shape[0]!.length <= 7; col += 1) {
      let hit = 0;
      let total = 0;
      let alive = true;
      shape.forEach((line, r) =>
        line.forEach((color, c) => {
          if (!color || !alive) return;
          total += 1;
          const rowId = ROW_IDS[row + r]!;
          const cell = cellColors(state, rowId, col + c);
          if (cell === 'any' ? !isPlus(state) : cell?.includes(color)) hit += 1;
          else if (cell || state.rows[rowId].closed || col + c >= rowNeed(state, rowId)) alive = false;
        })
      );
      if (alive && total) best = Math.max(best, hit / total);
    }
  }
  return best;
}

/** The AI's view of a position: only counts and open cards, never hidden ones. */
function evaluate(state: EternalState, seat: number): number {
  if (state.outcome === 'win') return 1e6;
  if (state.outcome === 'loss') return -1e6;
  const stage = stageOf(state);
  let value = (state.keys ?? 0) * 500 + state.stars.length * (stage === 'A' ? 320 : stage === 'F' ? 200 : 70);
  value += state.stageCards * 40;

  const awake = revivedSlots(state);
  value += state.revival.length * 25 + (state.ghost ? 40 : 0);
  for (const { slot } of awake) {
    const helps = ['two-cards', 'two-colors', 'refill-4', 'two-numbers'].includes(ETERNAL_BY_ID[slot.eternal].power ?? '');
    if (helps) value += slot.jewel ? 0 : 20;
    else value += slot.jewel ? 45 : -12;
  }
  [0, 3].forEach((from) => {
    const set = state.revival.slice(from, from + 3).filter((slot) => slot.jewel).length;
    if (starsInPlay(state).includes(from ? 'jewels-6' : 'jewels-3')) value += set * 12;
  });

  for (const rowId of ROW_IDS) {
    const row = state.rows[rowId];
    const share = row.closed ? 1 : row.cards.length / rowNeed(state, rowId);
    value += row.lap * 70 + (row.closed ? 0 : share * share * 70);
    if (row.closed) continue;
    if (row.cards.length < rowNeed(state, rowId) || row.cards.some((placed) => isOpenSkull(placed))) {
      const room = rowRoom(state, rowId);
      value += room === 0 ? -45 : Math.min(room, 15) * 1.5;
    }
  }

  for (const player of state.players) {
    const cards = player.hand.length + player.deck.length;
    value += 45 * Math.log(1 + cards);
    if (cards === 0) value -= 500;
    else if (cards <= 2) value -= 60;
  }
  const mine = state.players[seat]!;
  for (const card of mine.hand) value += card.kind === 'rare' ? 16 : card.kind === 'skull' ? -6 : 0;

  const lives = bonusLeft(state);
  value += lives * 35 + state.hearts * 14;
  if (lives === 0 && !state.dragon) value -= [0, 5, 20, 60, 160][Math.min(4, state.river.length)]!;
  else value += state.river.length * 4;

  if (stage === 'C' && state.puzzles) {
    const level = state.keys ?? 0;
    const shares = state.puzzles.map((stack) => puzzleProgress(state, stack[level]!));
    value += isPlus(state) ? (shares[0]! + shares[1]!) * 80 : Math.max(...shares) * 170;
  }
  if (stage === 'D') value += (MAX_HP - (state.hp ?? MAX_HP)) * 12;
  if (stage === 'E') {
    const steps = Object.values(state.keySteps ?? {}).reduce((sum, n) => sum + n, 0);
    value += steps * 260;
    if (isPlus(state) && state.stars.length === 3 && !keysHome(state)) value -= 150;
    if (mine.tasks?.includes('start') || isPlus(state)) value += showsOwnColor(mine) ? 25 : 0;
  }
  if (stage === 'F') {
    value += (3 - state.recipes.length) * 90 + (7 - (state.riverRecipes?.length ?? 7)) * 50;
    value += PLAYER_COLORS.filter((color) => state.discSpots?.[color] != null).length * 130;
    if (state.riverRecipes?.includes('key')) {
      value += state.river.filter((card) => card.kind === 'number' && (card.n === 5 || card.n === 7)).length * 8;
    }
  }
  return value;
}

/** A quick guess at how good an action is, without playing it out. */
function quickScore(state: EternalState, action: Action): number {
  const player = activePlayer(state);
  const left = player.hand.length + player.deck.length;
  const lives = bonusLeft(state) > 0 || !!state.dragon;
  switch (action.type) {
    case 'field': {
      const row = state.rows[action.row];
      const card = player.hand.find((item) => item.id === action.cardId)!;
      const need = rowNeed(state, action.row);
      const open = row.cards.filter((placed) => isOpenSkull(placed)).length;
      const filled = row.cards.length - open + 1;
      let score = 14 + (filled / need) * 22 + row.lap;
      if (card.kind === 'skull') return card.suit === 'white' ? 18 : 12;
      if (filled === need) score += 45 + Math.max(0, 16 - left * 2);
      if (left <= 1 && filled < need) score -= 70;
      if (card.kind === 'rare') return score - (filled === need ? 12 : 24);
      if (card.kind === 'number') {
        const last = [...row.cards].reverse().map(placedNumber).find((n) => n != null);
        const spare = need - filled;
        if (row.rule === 'mountain' || row.rule === 'castle') {
          score -= Math.max(0, card.n - (last ?? 0) - 1) * 3 + Math.max(0, spare - (9 - card.n)) * 12;
        }
        if (row.rule === 'cave') score -= Math.max(0, (last ?? 10) - card.n - 1) * 3 + Math.max(0, spare - (card.n - 1)) * 12;
        if (open && stageOf(state) === 'D') score += card.n;
      }
      return score;
    }
    case 'river':
      if (state.river.length === 4) return lives ? 34 : -400;
      return (lives ? 6 : -10 * state.river.length) - (left <= 1 ? 60 : 0);
    case 'jewel': {
      const spent = action.cardIds.length;
      if (!lives && state.river.length + spent >= 5) return -300;
      return 36 - spent * 3 - (left - spent <= 0 ? 80 : 0) + (action.recipe === 'one-five-nine' ? 25 : 0);
    }
    case 'give': {
      const to = state.players[action.to]!;
      const saves = to.hand.length + to.deck.length === 0;
      // Whoever gives the last card away needs one back, for another Heart. That only helps when the next turn would lose.
      if (left <= 1) return saves && action.to === (state.active + 1) % state.players.length ? 40 : -90;
      return saves ? 60 : -20;
    }
    case 'ability':
      return 24;
    case 'pass':
      return 8;
    case 'solo-draw':
      return player.hand.length === 0 ? 50 : -30;
    case 'river-recipe':
      return action.recipe ? 10 : 0;
    case 'place':
      return action.own ? 1 : 0;
    default:
      return 0;
  }
}

/** Guess the unseen cards: each other player keeps their own cards in a new order. */
function guessHidden(state: EternalState, seat: number, rand: () => number) {
  state.players.forEach((player, index) => {
    if (index === seat || state.solo) {
      player.deck = shuffleArray(player.deck, rand);
      return;
    }
    const size = player.hand.length;
    const cards = shuffleArray([...player.hand, ...player.deck], rand);
    player.hand = cards.slice(0, size);
    player.deck = cards.slice(size);
  });
  if (state.gkDeck) {
    const half = Math.max(0, state.gkDeck.length - GK_SECOND_HALF.length);
    state.gkDeck = [...shuffleArray(state.gkDeck.slice(0, half), rand), ...shuffleArray(state.gkDeck.slice(half), rand)];
  }
}

/** Play on with quick choices for a few turns, then judge the position. */
function playOut(start: EternalState, seat: number, depth: number, rand: () => number): number {
  const state = structuredClone(start);
  guessHidden(state, seat, rand);
  state.log = [];
  for (let step = 0; step < depth && !state.outcome; step += 1) {
    let best: Action | null = null;
    let bestScore = -Infinity;
    for (const action of legalActions(state)) {
      const score = quickScore(state, action) + rand() * 6;
      if (score > bestScore) {
        best = action;
        bestScore = score;
      }
    }
    if (!best) break;
    reduce(state, best);
    if (best.type !== 'solo-draw') settle(state);
  }
  if (state.outcome === 'win') return 4000;
  if (state.outcome === 'loss') return -1500;
  return evaluate(state, seat);
}

/** Rollouts per candidate. 0 picks by the position right after the action. */
export interface AiOptions {
  rollouts?: number;
}

function chooseAi(table: EternalState, options: AiOptions = {}): Action {
  const state = { ...table, log: [], events: [] };
  const seat = state.active;
  const rollouts = options.rollouts ?? 6;
  const ranked: { action: Action; next: EternalState; score: number }[] = [];
  for (const action of legalActions(state)) {
    let next: EternalState;
    try {
      next = apply(state, action);
    } catch {
      continue;
    }
    let score = evaluate(next, seat) + quickScore(state, action) * 2;
    // Respect a teammate's signal unless the play fills the row.
    if (
      action.type === 'field' &&
      next.pending?.kind !== 'revive' &&
      state.players.some((player, index) => index !== seat && player.discs.includes(action.row))
    ) {
      score -= 12;
    }
    ranked.push({ action, next, score });
  }
  if (!ranked.length) throw new Error('No action.');
  ranked.sort((a, b) => b.score - a.score);
  const top = ranked.slice(0, 9);
  if (rollouts <= 0 || top.length === 1 || top[0]!.next.outcome === 'win') return top[0]!.action;
  const depth = 6 * state.players.length;
  let best = top[0]!;
  let bestScore = -Infinity;
  for (const item of top) {
    if (item.next.outcome) {
      if (bestScore < -2000) best = item;
      continue;
    }
    // The same guesses for every candidate keep the comparison fair.
    const guess = { rng: (state.rng ^ 0x5bd1e995) >>> 0 || 1 };
    const rand = () => nextStateRandom(guess);
    let total = item.score * 0.15 * rollouts;
    for (let i = 0; i < rollouts; i += 1) total += playOut(item.next, seat, depth, rand);
    if (total / rollouts > bestScore) {
      bestScore = total / rollouts;
      best = item;
    }
  }
  return best.action;
}

export function takeAiTurn(state: EternalState, options?: AiOptions): EternalState {
  if (state.outcome) return state;
  try {
    return apply(state, chooseAi(state, options));
  } catch (problem) {
    // Thinking went wrong somewhere. Any move is better than a table that stands still.
    for (const action of legalActions(state)) {
      try {
        return apply(state, action);
      } catch {
        // Try the next one.
      }
    }
    throw problem;
  }
}
