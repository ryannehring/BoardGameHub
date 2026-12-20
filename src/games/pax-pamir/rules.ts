import { nextStateRandom, shuffleArray } from '../../hub/random';
import {
  ABILITY_NAME,
  ALL_BORDERS,
  COALITIONS,
  COALITION_NAME,
  GIFT_COST,
  NEIGHBORS,
  REGIONS,
  REGION_NAME,
  SUITS,
  SUIT_NAME,
  borderEnds,
  borderId,
  bordersOf,
  buildDeck,
  isCourt,
  prizeOf,
} from './data';
import type {
  Ability,
  Action,
  BattlePick,
  BuildPiece,
  Card,
  Coalition,
  CourtCard,
  CreateOptions,
  DiscardCode,
  EventCard,
  EventCode,
  MarketSlot,
  MoveStep,
  PamirState,
  PlayerState,
  Prompt,
  PromptOption,
  RegionId,
  Suit,
  Task,
  TaxTake,
} from './types';
import {
  allCourtCards,
  bordersInOrder,
  drawWakhanCard,
  frontCard,
  highestPriority,
  newWakhanState,
  redArrowSeats,
  syncPragmaticLoyalty,
} from './wakhanCards';

/**
 * Pax Pamir: Second Edition, printed rules (rulebook second printing) with the printed deck.
 * Pure and deterministic: every change goes through `apply`, which works on a copy, so a rule
 * that throws leaves the table untouched.
 *
 * Mid-action choices (bribes, roads, spies, leverage, events, special abilities) are prompts:
 * `state.prompt` names the seat that must answer with `{ type: 'answer', value }`. Work that
 * waits on an answer sits on `state.tasks`, a stack whose last entry runs first.
 */

const EMPTY_BLOCKS = (): Record<Coalition, number> => ({ british: 0, russian: 0, afghan: 0 });
const rs = (n: number) => `${n} ₹`;

/* ------------------------------------------------------------------ small helpers */

function pushLog(state: PamirState, line: string) {
  state.log.unshift(line);
  if (state.log.length > 40) state.log.length = 40;
}

/** Second-person grammar for a player named "You". */
function says(person: PlayerState, you: string, other: string): string {
  return `${person.name} ${person.name === 'You' ? you : other}`;
}

function player(state: PamirState, seat = state.active): PlayerState {
  const found = state.players[seat];
  if (!found) throw new Error('No one is seated.');
  return found;
}

function shuffle<T>(state: PamirState, items: T[]): T[] {
  return shuffleArray(items, () => nextStateRandom(state));
}

function tasks(state: PamirState): Task[] {
  if (!state.tasks) state.tasks = [];
  return state.tasks;
}

function push(state: PamirState, ...work: Task[]) {
  tasks(state).push(...work);
}

function placedList(state: PamirState): string[] {
  if (!state.placed) state.placed = [];
  return state.placed;
}

function count(list: string[], key: string): number {
  return list.reduce((sum, item) => sum + (item === key ? 1 : 0), 0);
}

/** "a" or "an" before a coalition name. */
function anC(coalition: Coalition): string {
  return coalition === 'afghan' ? 'an' : 'a';
}

export function cardName(card: Card): string {
  if (card.kind === 'dominance') return 'the Dominance Check';
  if (card.kind === 'event') return card.name;
  return card.name ?? `${REGION_NAME[card.region]} ${SUIT_NAME[card.suit]}`;
}

/* ------------------------------------------------------------------ reading the table */

export function stars(person: PlayerState, suit: Suit): number {
  return person.court.filter((card) => card.suit === suit).reduce((sum, card) => sum + card.rank, 0);
}

export function courtLimit(person: PlayerState): number {
  return 3 + stars(person, 'political');
}

export function handLimit(person: PlayerState): number {
  return 2 + stars(person, 'intelligence');
}

export function hasAbility(person: PlayerState, ability: Ability, region?: RegionId): boolean {
  return person.court.some((card) => card.ability === ability && (!region || card.region === region));
}

function marked(person: PlayerState, code: EventCode): boolean {
  return !!person.marks?.includes(code);
}

function anyMarked(state: PamirState, code: EventCode): boolean {
  return state.players.some((person) => marked(person, code));
}

function inForce(state: PamirState, code: DiscardCode): boolean {
  return !!state.effects?.includes(code);
}

/** Influence points: 1 + gifts + prizes + patriots, with Koh-i-noor, Embarrassment of Riches and Rumor. */
export function influence(state: PamirState, person: PlayerState): number {
  const gifts = inForce(state, 'embarrassment-of-riches') ? 0 : person.gifts * (marked(person, 'koh-i-noor') ? 2 : 1);
  const patriots = marked(person, 'rumor') ? 0 : person.court.filter((card) => card.patriot).length;
  return 1 + gifts + person.prizes.length + patriots;
}

/** Influence at a Dominance Check. Wakhan counts her gifts for every coalition, patriots and prizes for their own. */
export function influenceFor(state: PamirState, person: PlayerState, coalition: Coalition): number {
  if (!person.wakhan) return person.loyalty === coalition ? influence(state, person) : 0;
  const gifts = inForce(state, 'embarrassment-of-riches') ? 0 : person.gifts * (marked(person, 'koh-i-noor') ? 2 : 1);
  const patriots = marked(person, 'rumor') ? 0 : person.court.filter((card) => card.patriot && card.loyalty === coalition).length;
  return 1 + gifts + patriots + person.prizes.filter((prize) => prize.loyalty === coalition).length;
}

export function armiesIn(state: PamirState, region: RegionId, coalition: Coalition): number {
  return state.armies[region][coalition];
}

export function tribesIn(state: PamirState, region: RegionId, seat: number): number {
  return state.tribes[region][seat] ?? 0;
}

/** Armies that count toward ruling: loyal ones; for Wakhan the most numerous single coalition there. */
export function rulingArmies(state: PamirState, region: RegionId, seat: number): number {
  const person = state.players[seat]!;
  if (person.wakhan) return Math.max(...COALITIONS.map((coalition) => state.armies[region][coalition]));
  return armiesIn(state, region, person.loyalty);
}

/**
 * A player rules a region with at least one tribe there and strictly more ruling pieces (tribes and
 * loyal armies) than every other player and than any single coalition's armies. Ties: no ruler.
 */
export function rulerOf(state: PamirState, region: RegionId): number | null {
  let best = Math.max(...COALITIONS.map((coalition) => state.armies[region][coalition]));
  let ruler: number | null = null;
  state.players.forEach((_person, seat) => {
    const tribes = tribesIn(state, region, seat);
    const strength = tribes + rulingArmies(state, region, seat);
    if (strength === best) ruler = null;
    else if (strength > best) {
      best = strength;
      ruler = tribes > 0 ? seat : null;
    }
  });
  return ruler;
}

function rulesAny(state: PamirState, seat: number): boolean {
  return REGIONS.some((region) => rulerOf(state, region) === seat);
}

export function blocksInPlay(state: PamirState, coalition: Coalition): number {
  return (
    REGIONS.reduce((sum, region) => sum + state.armies[region][coalition], 0) +
    ALL_BORDERS.reduce((sum, border) => sum + (state.roads[border]?.[coalition] ?? 0), 0)
  );
}

export function cylindersInPlay(state: PamirState, seat: number): number {
  const tribes = REGIONS.reduce((sum, region) => sum + tribesIn(state, region, seat), 0);
  const spies = allCourtCards(state).reduce((sum, spot) => sum + spot.card.spies.filter((spy) => spy.seat === seat).length, 0);
  return tribes + spies + player(state, seat).gifts;
}

function ownerOf(state: PamirState, cardId: string): { owner: number; index: number; card: CourtCard } | null {
  for (const [owner, person] of state.players.entries()) {
    const index = person.court.findIndex((card) => card.id === cardId);
    if (index >= 0) return { owner, index, card: person.court[index]! };
  }
  return null;
}

/** A card in the favored suit, or Savvy Operator / Irregulars, or a military card under New Tactics. */
export function isFavoredCard(state: PamirState, seat: number, card: CourtCard): boolean {
  if (card.suit === state.favored) return true;
  if (card.ability === 'savvy-operator' || card.ability === 'irregulars') return true;
  return card.suit === 'military' && marked(player(state, seat), 'new-tactics');
}

/** The single player with more spies on the card than each other player, if that is not its owner. */
function hostageHolder(state: PamirState, card: CourtCard, owner: number): { seat: number; spies: number } | null {
  const tally = new Map<number, number>();
  card.spies.forEach((spy) => tally.set(spy.seat, (tally.get(spy.seat) ?? 0) + 1));
  let best = 0;
  let seat = -1;
  for (const [who, n] of tally) {
    if (n > best) {
      best = n;
      seat = who;
    } else if (n === best) seat = -1;
  }
  return seat >= 0 && seat !== owner ? { seat, spies: best } : null;
}

/** The bribe to use a hostage card: one rupee per hostage-holding spy. None under Civil Service Reforms or Disregard for Customs. */
export function hostageDue(state: PamirState, card: CourtCard): { seat: number; spies: number; cost: number } | null {
  const spot = ownerOf(state, card.id);
  const owner = spot?.owner ?? state.active;
  if (hasAbility(player(state, owner), 'civil-service-reforms') || inForce(state, 'disregard-for-customs')) return null;
  const held = hostageHolder(state, card, owner);
  return held ? { ...held, cost: held.spies } : null;
}

/** The bribe to play a card: the ruler's tribes in its region. */
export function playBribe(state: PamirState, seat: number, card: CourtCard): { seat: number; amount: number } | null {
  const person = player(state, seat);
  if (hasAbility(person, 'charismatic-courtiers') || inForce(state, 'disregard-for-customs')) return null;
  const ruler = rulerOf(state, card.region);
  if (ruler == null || ruler === seat) return null;
  const amount = tribesIn(state, card.region, ruler);
  return amount > 0 ? { seat: ruler, amount } : null;
}

/** Column cost, doubled when military is favored; column 0 and the three Influence abilities are free. */
export function purchaseCost(state: PamirState, row: number, col: number, seat = state.active): number {
  if (col === 0) return 0;
  const card = state.market[row]?.[col]?.card;
  const buyer = state.players[seat];
  if (card && isCourt(card) && buyer) {
    if (card.patriot && card.loyalty === 'russian' && hasAbility(buyer, 'russian-influence')) return 0;
    if (card.region === 'persia' && hasAbility(buyer, 'persian-influence')) return 0;
    if (card.region === 'herat' && hasAbility(buyer, 'herat-influence')) return 0;
  }
  return state.favored === 'military' ? col * 2 : col;
}

/** Why the active player cannot buy this market card, or null. */
export function purchaseBlocker(state: PamirState, row: number, col: number): string | null {
  const slot = state.market[row]?.[col];
  const card = slot?.card;
  if (!card) return 'That market space is empty.';
  if (card.kind === 'event' && card.code === 'public-withdrawal') return 'Public Withdrawal cannot be purchased.';
  if (state.tainted.includes(card.id)) return 'You placed a rupee on this card this turn.';
  if (state.actionsTaken >= 2) return 'Both actions are spent.';
  if (player(state).rupees < purchaseCost(state, row, col)) return `It costs ${rs(purchaseCost(state, row, col))}.`;
  return null;
}

/* ------------------------------------------------------------------ the market */

function slot(state: PamirState, row: number, col: number): MarketSlot {
  const found = state.market[row]?.[col];
  if (!found) throw new Error('That market space does not exist.');
  return found;
}

function taint(state: PamirState, card: Card | null) {
  if (card && !state.tainted.includes(card.id)) state.tainted.push(card.id);
}

/** Any money placed on Public Withdrawal is removed from the game. */
function publicWithdrawal(state: PamirState) {
  for (const row of state.market) {
    for (const entry of row) if (entry.card?.kind === 'event' && entry.card.code === 'public-withdrawal') entry.rupees = 0;
  }
}

function rightmost(state: PamirState, row: number, from: number): number {
  let col = from;
  while (col >= 0 && !state.market[row]?.[col]?.card) col -= 1;
  return col;
}

/**
 * Action costs: one rupee to each of the rightmost market cards of both rows, a pair at a time,
 * skipping vacancies. Rupees with no card left to take them leave the game.
 */
function payToMarket(state: PamirState, seat: number, amount: number) {
  const person = player(state, seat);
  if (person.rupees < amount) throw new Error(`That costs ${rs(amount)}.`);
  person.rupees -= amount;
  let top = rightmost(state, 0, 5);
  let bottom = rightmost(state, 1, 5);
  for (let paid = 0; paid < amount; paid += 2) {
    if (top >= 0) {
      slot(state, 0, top).rupees += 1;
      taint(state, slot(state, 0, top).card);
    }
    if (bottom >= 0 && paid + 1 < amount) {
      slot(state, 1, bottom).rupees += 1;
      taint(state, slot(state, 1, bottom).card);
    }
    top = rightmost(state, 0, top - 1);
    bottom = rightmost(state, 1, bottom - 1);
  }
  publicWithdrawal(state);
}

/** Purchase cost: the same share on each card to the left in the row, or the other row's card if vacant. */
function buyFromMarket(state: PamirState, row: 0 | 1, col: number): Card {
  const why = purchaseBlocker(state, row, col);
  if (why && !(why === 'Both actions are spent.' && state.wakhan?.seat === state.active)) throw new Error(why);
  const target = slot(state, row, col);
  const cost = purchaseCost(state, row, col);
  const person = player(state);
  person.rupees -= cost;
  const share = col ? cost / col : 0;
  if (share > 0) {
    for (let left = 0; left < col; left += 1) {
      const same = slot(state, row, left);
      const other = slot(state, 1 - row, left);
      const paid = same.card ? same : other;
      paid.rupees += share;
      taint(state, paid.card);
    }
  }
  publicWithdrawal(state);
  const bought = target.card!;
  person.rupees += target.rupees;
  target.rupees = 0;
  target.card = null;
  return bought;
}

/* ------------------------------------------------------------------ prompts */

function ask(state: PamirState, prompt: Prompt) {
  state.prompt = prompt;
}

function opt(value: string, label: string, disabled?: string | null): PromptOption {
  return disabled ? { value, label, disabled } : { value, label };
}

/* ------------------------------------------------------------------ pieces */

type Piece = 'army' | 'road' | 'tribe' | 'spy' | 'gift';

function pieceKey(piece: Piece, at: string, who: string | number): string {
  return `${piece}:${at}:${who}`;
}

function spotLabel(state: PamirState, piece: Piece, at: string): string {
  if (piece === 'army' || piece === 'tribe') return `${piece === 'army' ? 'Army' : 'Tribe'} in ${REGION_NAME[at as RegionId]}`;
  if (piece === 'road') {
    const [a, b] = borderEnds(at);
    return `Road on ${REGION_NAME[a]} – ${REGION_NAME[b]}`;
  }
  if (piece === 'gift') return `Gift (${GIFT_COST[Number(at)]} ₹ space)`;
  const spot = ownerOf(state, at);
  return spot ? `Spy on ${cardName(spot.card)} (${state.players[spot.owner]!.name})` : 'Spy';
}

/** Blocks of a coalition in play that were not placed this turn: values like `army:kabul`, `road:herat|kabul`. */
function blockSources(state: PamirState, coalition: Coalition): string[] {
  const placed = placedList(state);
  const out: string[] = [];
  for (const region of REGIONS) {
    if (state.armies[region][coalition] > count(placed, pieceKey('army', region, coalition))) out.push(`army:${region}`);
  }
  for (const border of ALL_BORDERS) {
    if ((state.roads[border]?.[coalition] ?? 0) > count(placed, pieceKey('road', border, coalition))) out.push(`road:${border}`);
  }
  return out;
}

/** A seat's cylinders in play that were not placed this turn. */
function cylinderSources(state: PamirState, seat: number, withGifts = true): string[] {
  const placed = placedList(state);
  const out: string[] = [];
  for (const region of REGIONS) {
    if (tribesIn(state, region, seat) > count(placed, pieceKey('tribe', region, seat))) out.push(`tribe:${region}`);
  }
  for (const spot of allCourtCards(state)) {
    const mine = spot.card.spies.filter((spy) => spy.seat === seat).length;
    if (mine > count(placed, pieceKey('spy', spot.card.id, seat))) out.push(`spy:${spot.card.id}`);
  }
  const spaces = player(state, seat).giftSpaces ?? [false, false, false];
  if (withGifts) spaces.forEach((full, i) => full && !placed.includes(pieceKey('gift', String(i), seat)) && out.push(`gift:${i}`));
  return out;
}

function sourceLabel(state: PamirState, value: string): string {
  const [piece, at] = value.split(/:(.*)/s) as [Piece, string];
  return spotLabel(state, piece, at);
}

function takeBlock(state: PamirState, coalition: Coalition, value: string) {
  const [piece, at] = value.split(/:(.*)/s) as ['army' | 'road', string];
  if (piece === 'army') {
    if (state.armies[at as RegionId][coalition] <= 0) throw new Error('That army is gone.');
    state.armies[at as RegionId][coalition] -= 1;
  } else {
    const pile = state.roads[at];
    if (!pile || pile[coalition] <= 0) throw new Error('That road is gone.');
    pile[coalition] -= 1;
  }
}

function takeCylinder(state: PamirState, seat: number, value: string) {
  const [piece, at] = value.split(/:(.*)/s) as ['tribe' | 'spy' | 'gift', string];
  if (piece === 'tribe') {
    const region = at as RegionId;
    if (tribesIn(state, region, seat) <= 0) throw new Error('That tribe is gone.');
    state.tribes[region][seat] = tribesIn(state, region, seat) - 1;
    push(state, { t: 'tribe-lost', seat, region });
  } else if (piece === 'spy') {
    const spot = ownerOf(state, at);
    const index = spot?.card.spies.findIndex((spy) => spy.seat === seat) ?? -1;
    if (!spot || index < 0) throw new Error('That spy is gone.');
    spot.card.spies.splice(index, 1);
  } else {
    const person = player(state, seat);
    const spaces = person.giftSpaces ?? [false, false, false];
    if (!spaces[Number(at)]) throw new Error('That gift is gone.');
    spaces[Number(at)] = false;
    person.giftSpaces = spaces;
    person.gifts = spaces.filter(Boolean).length;
  }
}

/** Put a piece that is in hand (taken from the supply or from play) onto the table. */
function putPiece(state: PamirState, seat: number, piece: Piece, at: string, coalition?: Coalition) {
  const placed = placedList(state);
  if (piece === 'army') {
    state.armies[at as RegionId][coalition!] += 1;
    placed.push(pieceKey('army', at, coalition!));
  } else if (piece === 'road') {
    const pile = state.roads[at] ?? EMPTY_BLOCKS();
    pile[coalition!] += 1;
    state.roads[at] = pile;
    placed.push(pieceKey('road', at, coalition!));
  } else if (piece === 'tribe') {
    state.tribes[at as RegionId][seat] = tribesIn(state, at as RegionId, seat) + 1;
    placed.push(pieceKey('tribe', at, seat));
  } else if (piece === 'spy') {
    const spot = ownerOf(state, at);
    if (!spot) {
      player(state, seat).supply += 1;
      return;
    }
    spot.card.spies.push({ seat });
    placed.push(pieceKey('spy', at, seat));
  } else {
    const person = player(state, seat);
    const spaces = person.giftSpaces ?? [false, false, false];
    spaces[Number(at)] = true;
    person.giftSpaces = spaces;
    person.gifts = spaces.filter(Boolean).length;
    placed.push(pieceKey('gift', at, seat));
  }
}

/** Wakhan takes pieces from play in her AI card's region order, then her highest priority spy. */
function wakhanSource(state: PamirState, seat: number, options: string[], block: boolean): string {
  const order = frontCard(state.wakhan!).regions;
  if (block) {
    for (const region of order) if (options.includes(`army:${region}`)) return `army:${region}`;
    for (const region of order) {
      for (const border of bordersInOrder(state.wakhan!, region)) if (options.includes(`road:${border}`)) return `road:${border}`;
    }
    return options[0]!;
  }
  for (const region of order) if (options.includes(`tribe:${region}`)) return `tribe:${region}`;
  const spies = allCourtCards(state).filter((spot) => options.includes(`spy:${spot.card.id}`));
  const best = highestPriority(state, spies);
  if (best) return `spy:${best.spot.card.id}`;
  return options[0]!;
}

/** Place one piece, taking it from play when the supply is empty (rulebook, Component Limits). */
function runPlace(state: PamirState, task: Task) {
  const seat = task.seat as number;
  const piece = task.piece as Piece;
  const at = task.at as string;
  const coalition = task.coalition as Coalition | undefined;
  const block = piece === 'army' || piece === 'road';
  if (block ? state.pool[coalition!] > 0 : player(state, seat).supply > 0) {
    if (block) state.pool[coalition!] -= 1;
    else player(state, seat).supply -= 1;
    putPiece(state, seat, piece, at, coalition);
    return;
  }
  const options = block ? blockSources(state, coalition!) : cylinderSources(state, seat, !player(state, seat).wakhan);
  if (!options.length) {
    pushLog(state, `No ${block ? `${COALITION_NAME[coalition!]} block` : 'cylinder'} is free, so the ${piece} is not placed.`);
    return;
  }
  ask(state, {
    kind: 'relocate',
    seat,
    title: block ? `No ${COALITION_NAME[coalition!]} block is left in the supply` : 'No cylinder is left in your supply',
    text: `Take a piece from play to place as: ${spotLabel(state, piece, at)}. Pieces placed this turn cannot be taken.`,
    options: options.map((value) => opt(value, sourceLabel(state, value))),
    ctx: { piece, at, coalition: coalition ?? null },
  });
}

/* ------------------------------------------------------------------ losing cards and pieces */

function returnSpies(state: PamirState, card: CourtCard) {
  for (const spy of card.spies) player(state, spy.seat).supply += 1;
  card.spies = [];
}

/** Overthrow, half one: losing your last political card of a region removes your tribes there. */
function politicalOverthrow(state: PamirState, seat: number, region: RegionId) {
  const person = player(state, seat);
  if (person.court.some((card) => card.suit === 'political' && card.region === region)) return;
  const tribes = tribesIn(state, region, seat);
  if (!tribes) return;
  state.tribes[region][seat] = 0;
  person.supply += tribes;
  pushLog(state, `${person.name} ${person.name === 'You' ? 'are' : 'is'} overthrown in ${REGION_NAME[region]}: ${tribes === 1 ? 'a tribe returns' : `${tribes} tribes return`}.`);
}

function runDiscardCourt(state: PamirState, task: Task) {
  const seat = task.seat as number;
  const person = player(state, seat);
  const index = person.court.findIndex((card) => card.id === task.cardId);
  if (index < 0) return;
  const [card] = person.court.splice(index, 1);
  returnSpies(state, card!);
  pushLog(state, `${cardName(card!)} is discarded from ${person.name === 'You' ? 'your' : `${person.name}’s`} court${task.why ? ` (${task.why})` : ''}.`);
  if (card!.suit === 'political') politicalOverthrow(state, seat, card!.region);
  if (card!.impacts.includes('leverage')) push(state, { t: 'leverage', seat, due: 2, cardId: card!.id });
}

/** Overthrow, half two: losing your last tribe in a region discards your political cards there. */
function runTribeLost(state: PamirState, task: Task) {
  const seat = task.seat as number;
  const region = task.region as RegionId;
  if (tribesIn(state, region, seat) > 0) return;
  const political = player(state, seat).court.filter((card) => card.suit === 'political' && card.region === region);
  if (political.length) pushLog(state, `${player(state, seat).name} ${player(state, seat).name === 'You' ? 'lose' : 'loses'} the last tribe in ${REGION_NAME[region]}.`);
  for (const card of political.reverse()) push(state, { t: 'discard-court', seat, cardId: card.id, why: 'overthrown' });
}

/** Leverage: return two rupees, then discard one hand or court card for each rupee you cannot. */
function runLeverage(state: PamirState, task: Task) {
  const seat = task.seat as number;
  const person = player(state, seat);
  let due = task.due as number;
  const paid = Math.min(person.rupees, due);
  person.rupees -= paid;
  due -= paid;
  if (!due || person.wakhan) return;
  if (!person.hand.length && !person.court.length) return;
  ask(state, {
    kind: 'leverage',
    seat,
    title: 'Pay back leverage',
    text: `${due === 1 ? 'One rupee is' : `${due} rupees are`} still owed for a leveraged card. Discard a card from your hand or court for each.`,
    options: [
      ...person.hand.map((card) => opt(`hand:${card.id}`, `Hand: ${cardName(card)}`)),
      ...person.court.map((card) => opt(`court:${card.id}`, `Court: ${cardName(card)}`)),
    ],
    ctx: { due },
  });
}

function removeAllTribesAndArmies(state: PamirState, region: RegionId) {
  for (const coalition of COALITIONS) {
    state.pool[coalition] += state.armies[region][coalition];
    state.armies[region][coalition] = 0;
  }
  state.players.forEach((person, seat) => {
    const tribes = tribesIn(state, region, seat);
    if (!tribes) return;
    state.tribes[region][seat] = 0;
    person.supply += tribes;
    push(state, { t: 'tribe-lost', seat, region });
  });
  pushLog(state, `All tribes and armies are removed from ${REGION_NAME[region]}.`);
}

/** Patriot or prize of another coalition: discard patriots and prizes, remove gifts, turn the dial. */
function changeLoyalty(state: PamirState, seat: number, next: Coalition) {
  const person = player(state, seat);
  if (person.wakhan || person.loyalty === next) return;
  person.loyalty = next;
  person.supply += person.gifts;
  person.gifts = 0;
  person.giftSpaces = [false, false, false];
  person.prizes = [];
  const patriots = person.court.filter((card) => card.patriot && card.loyalty !== next);
  for (const card of patriots.reverse()) push(state, { t: 'discard-court', seat, cardId: card.id, why: 'loyalty changed' });
  pushLog(state, `${says(person, 'are', 'is')} now loyal to the ${COALITION_NAME[next]} coalition.`);
}

/* ------------------------------------------------------------------ playing a card */

function runImpacts(state: PamirState, task: Task) {
  const seat = task.seat as number;
  const person = player(state, seat);
  const card = person.court.find((item) => item.id === task.cardId);
  const i = task.i as number;
  if (!card || i >= card.impacts.length) return;
  push(state, { ...task, i: i + 1 });
  const impact = card.impacts[i]!;
  const before = card.impacts.slice(0, i);
  if (impact === 'army') {
    push(state, { t: 'place', seat, piece: 'army', at: card.region, coalition: person.loyalty });
  } else if (impact === 'tribe') {
    push(state, { t: 'place', seat, piece: 'tribe', at: card.region });
  } else if (impact === 'leverage') {
    person.rupees += 2;
  } else if (impact.startsWith('favor')) {
    const suit = (impact === 'favor' ? card.suit : impact.slice(6)) as Suit;
    if (anyMarked(state, 'pashtunwali-values')) pushLog(state, 'Pashtunwali Values: the favored suit icon is ignored.');
    else if (state.favored !== suit) {
      state.favored = suit;
      pushLog(state, `${SUIT_NAME[suit]} cards are now favored.`);
    }
  } else if (impact === 'road') {
    const n = before.filter((item) => item === 'road').length;
    const chosen = (task.roads as string[] | undefined)?.[n];
    const options = bordersOf(card.region);
    if (chosen) {
      if (!options.includes(chosen)) throw new Error('That border does not touch the region.');
      push(state, { t: 'place', seat, piece: 'road', at: chosen, coalition: person.loyalty });
    } else {
      ask(state, {
        kind: 'road',
        seat,
        title: `${cardName(card)}: place a road`,
        text: `Place ${anC(person.loyalty)} ${COALITION_NAME[person.loyalty]} road on a border of ${REGION_NAME[card.region]}.`,
        options: options.map((border) => opt(border, spotLabel(state, 'road', border).replace('Road on ', ''))),
        ctx: { coalition: person.loyalty },
      });
    }
  } else if (impact === 'spy') {
    const n = before.filter((item) => item === 'spy').length;
    const chosen = (task.spies as string[] | undefined)?.[n];
    const options = allCourtCards(state).filter((spot) => spot.card.region === card.region);
    if (chosen) {
      if (!options.some((spot) => spot.card.id === chosen)) throw new Error('Place the spy on a card of the same region.');
      push(state, { t: 'place', seat, piece: 'spy', at: chosen });
    } else {
      ask(state, {
        kind: 'spy',
        seat,
        title: `${cardName(card)}: place a spy`,
        text: `Place a spy on any court card of ${REGION_NAME[card.region]}.`,
        options: options.map((spot) =>
          opt(spot.card.id, `${cardName(spot.card)} — ${spot.owner === seat ? 'your court' : `${state.players[spot.owner]!.name}’s court`}`)
        ),
        ctx: {},
      });
    }
  }
}

type PlayAction = Extract<Action, { type: 'play' }>;

function finishPlay(state: PamirState, action: PlayAction) {
  const person = player(state);
  const index = person.hand.findIndex((card) => card.id === action.cardId);
  if (index < 0) throw new Error('That card is not in your hand.');
  const card = person.hand[index]!;
  if (person.wakhan) {
    state.wakhan!.playing = null;
    state.wakhan!.agreed = null;
  } else state.actionsTaken += 1;
  person.hand.splice(index, 1);
  card.spies = [];
  if (action.side === 'left') person.court.unshift(card);
  else person.court.push(card);
  if (!person.wakhan) pushLog(state, `${says(person, 'play', 'plays')} ${cardName(card)} (${REGION_NAME[card.region]}).`);
  push(state, { t: 'impacts', seat: person.id, cardId: card.id, i: 0, roads: action.roads ?? [], spies: action.spies ?? [] });
  if (card.patriot && card.loyalty !== person.loyalty) changeLoyalty(state, person.id, card.loyalty);
}

function play(state: PamirState, action: PlayAction) {
  const person = player(state);
  const radical = person.wakhan ? state.wakhan! : null;
  if (radical && radical.playing !== action.cardId) throw new Error('Wakhan only plays the card she just bought.');
  if (!radical && state.actionsTaken >= 2) throw new Error('Both actions are spent.');
  const card = person.hand.find((item) => item.id === action.cardId);
  if (!card) throw new Error('That card is not in your hand.');
  const bribe = playBribe(state, person.id, card);
  if (bribe && radical) {
    const pay = radical.agreed?.cardId === card.id ? radical.agreed.pay : bribe.amount;
    if (person.rupees < pay) throw new Error('Wakhan cannot pay the bribe.');
    person.rupees -= pay;
    player(state, bribe.seat).rupees += pay;
  } else if (bribe) {
    bribePrompt(state, { purpose: 'play', to: bribe.seat, amount: bribe.amount, asked: false, reserve: 0, action, cardId: card.id });
    return;
  }
  finishPlay(state, action);
}

/* ------------------------------------------------------------------ bribes */

interface BribeCtx {
  purpose: 'play' | 'hostage';
  to: number;
  amount: number;
  asked: boolean;
  /** Rupees the action itself still needs once the bribe is paid. */
  reserve: number;
  action: Action;
  cardId: string;
  [key: string]: unknown;
}

function bribePrompt(state: PamirState, ctx: BribeCtx) {
  const person = player(state);
  const ruler = player(state, ctx.to);
  const card = person.hand.find((item) => item.id === ctx.cardId) ?? person.court.find((item) => item.id === ctx.cardId);
  const what = ctx.purpose === 'play' ? `play ${card ? cardName(card) : 'the card'}` : `use ${card ? cardName(card) : 'the card'}, which ${ruler.name === 'You' ? 'you hold' : `${ruler.name} holds`} hostage`;
  const short = person.rupees - ctx.reserve < ctx.amount;
  ask(state, {
    kind: 'bribe',
    seat: person.id,
    title: `Bribe ${ruler.name === 'You' ? 'yourself' : ruler.name}: ${rs(ctx.amount)}`,
    text: `To ${what}, pay ${ruler.name === 'You' ? 'you' : ruler.name} ${rs(ctx.amount)}${ctx.purpose === 'play' ? ` (${ruler.name === 'You' ? 'your' : 'their'} tribes in ${card ? REGION_NAME[card.region] : 'the region'})` : ' (one per hostage spy)'}. The ruler may waive any part of it. If you do not pay, nothing happens and no action is spent.`,
    options: [
      opt('pay', `Pay ${rs(ctx.amount)}`, short ? (ctx.reserve ? `You need ${rs(ctx.amount + ctx.reserve)} with the action’s cost.` : `You have only ${rs(person.rupees)}.`) : null),
      opt('ask', `Ask ${ruler.name} to waive or reduce it`, ctx.asked ? `${ruler.name} already answered.` : null),
      ...(marked(person, 'courtly-manners') ? [opt('skip', 'Do not pay (Courtly Manners)')] : []),
      opt('cancel', ctx.purpose === 'play' ? 'Do not play the card' : 'Do not take the action'),
    ],
    ctx,
  });
}

function waivePrompt(state: PamirState, ctx: BribeCtx) {
  const payer = player(state);
  const most = Math.min(ctx.amount - 1, Math.max(0, payer.rupees - ctx.reserve));
  ask(state, {
    kind: 'waive',
    seat: ctx.to,
    title: `${payer.name} ${payer.name === 'You' ? 'ask' : 'asks'} you to waive a bribe`,
    text: `${payer.name} owes you ${rs(ctx.amount)} to ${ctx.purpose === 'play' ? 'play a card in a region you rule' : 'use a card you hold hostage'}. Waive it, take less, or insist on the full bribe.`,
    options: [
      opt('waive', 'Waive the bribe'),
      ...Array.from({ length: Math.max(0, most) }, (_, i) => opt(String(i + 1), `Take only ${rs(i + 1)}`)),
      opt('refuse', `Insist on ${rs(ctx.amount)}`),
    ],
    ctx,
  });
}

function continueBribed(state: PamirState, ctx: BribeCtx) {
  if (ctx.purpose === 'play') finishPlay(state, ctx.action as PlayAction);
  else runCardAction(state, ctx.action);
}

function answerBribe(state: PamirState, value: string, ctx: BribeCtx) {
  const person = player(state);
  if (value === 'pay') {
    if (person.rupees - ctx.reserve < ctx.amount) throw new Error('You cannot pay that bribe.');
    person.rupees -= ctx.amount;
    player(state, ctx.to).rupees += ctx.amount;
    pushLog(state, `${says(person, 'pay', 'pays')} ${player(state, ctx.to).name} a ${rs(ctx.amount)} bribe.`);
    continueBribed(state, ctx);
  } else if (value === 'ask') {
    if (ctx.asked) throw new Error('The bribe has already been answered.');
    const ruler = player(state, ctx.to);
    if (ruler.wakhan || ruler.ai) {
      pushLog(state, `${ruler.name} ${ruler.wakhan ? 'never waives a bribe' : 'refuses to waive the bribe'}.`);
      bribePrompt(state, { ...ctx, asked: true });
    } else waivePrompt(state, ctx);
  } else if (value === 'skip') {
    if (!marked(person, 'courtly-manners')) throw new Error('Only Courtly Manners lets you skip a bribe.');
    pushLog(state, `${says(person, 'ignore', 'ignores')} the bribe (Courtly Manners).`);
    continueBribed(state, ctx);
  } else if (value === 'cancel') {
    pushLog(state, `${says(person, 'decide', 'decides')} not to pay the bribe.`);
  } else throw new Error('Choose one of the offered answers.');
}

function answerWaive(state: PamirState, value: string, ctx: BribeCtx) {
  const ruler = player(state, ctx.to);
  if (value === 'waive') {
    pushLog(state, `${says(ruler, 'waive', 'waives')} the bribe.`);
    continueBribed(state, ctx);
  } else if (value === 'refuse') {
    pushLog(state, `${says(ruler, 'insist', 'insists')} on the full bribe.`);
    bribePrompt(state, { ...ctx, asked: true });
  } else {
    const n = Number(value);
    if (!Number.isInteger(n) || n < 1 || n >= ctx.amount) throw new Error('Choose one of the offered answers.');
    pushLog(state, `${says(ruler, 'reduce', 'reduces')} the bribe to ${rs(n)}.`);
    bribePrompt(state, { ...ctx, amount: n, asked: true });
  }
}

/* ------------------------------------------------------------------ card-based actions */

type CardAction = Extract<Action, { type: 'tax' | 'gift' | 'build' | 'move' | 'betray' | 'battle' }>;

function actingCard(state: PamirState, action: CardAction): CourtCard {
  const person = player(state);
  const card = person.court.find((item) => item.id === action.cardId);
  if (!card) throw new Error('That card is not in your court.');
  if (!card.actions.includes(action.type)) throw new Error(`That card cannot ${action.type}.`);
  if (person.used.includes(card.id)) throw new Error('That card has already acted this turn.');
  if (!isFavoredCard(state, person.id, card) && state.actionsTaken >= 2) throw new Error('Both actions are spent.');
  return card;
}

/** Rupees the action costs on its own, so a hostage bribe leaves enough to pay it. */
function actionCost(state: PamirState, action: CardAction): number {
  if (action.type === 'betray') return 2;
  if (action.type === 'gift') return GIFT_COST[giftSpace(state, action)] ?? 0;
  if (action.type === 'build') return buildCost(state, buildPieces(action).length);
  return 0;
}

function beginCardAction(state: PamirState, action: CardAction) {
  const card = actingCard(state, action);
  // Dry run on a copy: an illegal action fails before any bribe is asked for.
  const trial = structuredClone(state);
  runCardAction(trial, action);
  const person = player(state);
  const held = hostageDue(state, card);
  if (held && person.wakhan) {
    const agreed = state.wakhan!.agreed;
    const pay = agreed?.cardId === card.id ? agreed.pay : held.cost;
    if (agreed) state.wakhan!.agreed = null;
    if (person.rupees - actionCost(state, action) < pay) throw new Error('Wakhan cannot pay the hostage bribe.');
    person.rupees -= pay;
    player(state, held.seat).rupees += pay;
  } else if (held) {
    bribePrompt(state, { purpose: 'hostage', to: held.seat, amount: held.cost, asked: false, reserve: actionCost(state, action), action, cardId: card.id });
    return;
  }
  runCardAction(state, action);
}

function runCardAction(state: PamirState, action: Action) {
  const act = action as CardAction;
  const card = actingCard(state, act);
  const person = player(state);
  person.used.push(card.id);
  if (!isFavoredCard(state, person.id, card)) state.actionsTaken += 1;
  if (act.type === 'tax') doTax(state, card, act);
  else if (act.type === 'gift') doGift(state, act);
  else if (act.type === 'build') doBuild(state, act);
  else if (act.type === 'move') doMove(state, card, act);
  else if (act.type === 'betray') doBetray(state, act);
  else doBattle(state, card, act);
}

/* ---- tax */

/** How much the active player can tax from each source right now. */
export function taxSources(state: PamirState, seat = state.active): TaxTake[] {
  const me = player(state, seat);
  const claim = hasAbility(me, 'claim-of-ancient-lineage');
  const out: TaxTake[] = [];
  state.market.forEach((row, r) =>
    row.forEach((entry, col) => {
      if (entry.card && entry.rupees > 0) out.push({ kind: 'market', row: r, col, n: entry.rupees });
    })
  );
  state.players.forEach((victim, other) => {
    if (other === seat) return;
    const reach = claim || victim.court.some((card) => rulerOf(state, card.region) === seat);
    const open = victim.rupees - stars(victim, 'economic');
    if (reach && open > 0) out.push({ kind: 'player', seat: other, n: open });
  });
  return out;
}

function doTax(state: PamirState, card: CourtCard, action: Extract<Action, { type: 'tax' }>) {
  const person = player(state);
  const sources = taxSources(state);
  let takes: TaxTake[];
  if (action.from.kind === 'split') takes = action.from.takes;
  else {
    let left: number = card.rank;
    const from = action.from;
    takes = sources
      .filter((source) => (from.kind === 'market' ? source.kind === 'market' : source.kind === 'player' && source.seat === from.seat))
      .map((source) => {
        const n = Math.min(left, source.n);
        left -= n;
        return { ...source, n };
      })
      .filter((take) => take.n > 0);
  }
  const total = takes.reduce((sum, take) => sum + take.n, 0);
  if (total < 1) throw new Error('There is nothing to tax.');
  if (total > card.rank) throw new Error(`A rank ${card.rank} card taxes at most ${rs(card.rank)}.`);
  const parts: string[] = [];
  for (const take of takes) {
    if (!Number.isInteger(take.n) || take.n < 1) throw new Error('Take whole rupees.');
    if (take.kind === 'market') {
      const entry = slot(state, take.row, take.col);
      if (!entry.card || entry.rupees < take.n) throw new Error('Those rupees are not on that card.');
      entry.rupees -= take.n;
      parts.push(`${rs(take.n)} from the market`);
    } else {
      const source = taxSources(state).find((item) => item.kind === 'player' && item.seat === take.seat);
      if (!source) throw new Error('You cannot tax that player: you rule no region of their court, or their rupees are sheltered.');
      if (take.n > source.n) throw new Error('Those rupees are sheltered.');
      player(state, take.seat).rupees -= take.n;
      parts.push(`${rs(take.n)} from ${player(state, take.seat).name}`);
    }
    person.rupees += take.n;
  }
  pushLog(state, `${says(person, 'tax', 'taxes')} with ${cardName(card)}: ${parts.join(', ')}.`);
}

/* ---- gift */

function giftSpace(state: PamirState, action: Extract<Action, { type: 'gift' }>): number {
  const spaces = player(state).giftSpaces ?? [false, false, false];
  const asked = (action as { space?: number }).space;
  if (asked != null) return asked;
  return spaces.findIndex((full) => !full);
}

export function giftOptions(state: PamirState, seat = state.active): PromptOption[] {
  const person = player(state, seat);
  const spaces = person.giftSpaces ?? [false, false, false];
  return GIFT_COST.map((cost, i) =>
    opt(
      String(i),
      `${rs(cost)} gift`,
      spaces[i] ? 'That gift space is full.' : person.rupees < cost ? `You have only ${rs(person.rupees)}.` : null
    )
  );
}

function doGift(state: PamirState, action: Extract<Action, { type: 'gift' }>) {
  const person = player(state);
  const space = giftSpace(state, action);
  const spaces = person.giftSpaces ?? [false, false, false];
  if (space < 0 || space > 2) throw new Error('Every gift space is full.');
  if (spaces[space]) throw new Error('That gift space is full.');
  if (person.supply <= 0 && !cylinderSources(state, person.id, false).length && !spaces.some(Boolean)) {
    throw new Error('No cylinder is free for a gift.');
  }
  payToMarket(state, person.id, GIFT_COST[space]!);
  push(state, { t: 'place', seat: person.id, piece: 'gift', at: String(space) });
  pushLog(state, `${says(person, 'buy', 'buys')} the ${rs(GIFT_COST[space]!)} gift.`);
}

/* ---- build */

function buildPieces(action: Extract<Action, { type: 'build' }>): BuildPiece[] {
  if (action.pieces) return action.pieces;
  const pieces: BuildPiece[] = Array.from({ length: action.armies ?? 0 }, () => ({ kind: 'army', region: action.region! }));
  if (action.border) pieces.push({ kind: 'road', border: action.border });
  return pieces;
}

/** Most pieces a build places: three, or six with Nation Building. */
export function buildLimit(state: PamirState, seat = state.active): number {
  return marked(player(state, seat), 'nation-building') ? 6 : 3;
}

/** Two rupees a piece; with Nation Building only every other piece is paid for. */
export function buildCost(state: PamirState, pieces: number, seat = state.active): number {
  return marked(player(state, seat), 'nation-building') ? 2 * Math.ceil(pieces / 2) : 2 * pieces;
}

/** Regions the seat rules and the borders touching them. */
export function buildSpots(state: PamirState, seat = state.active): { regions: RegionId[]; borders: string[] } {
  const regions = REGIONS.filter((region) => rulerOf(state, region) === seat);
  const borders = ALL_BORDERS.filter((border) => borderEnds(border).some((end) => regions.includes(end)));
  return { regions, borders };
}

function doBuild(state: PamirState, action: Extract<Action, { type: 'build' }>) {
  const person = player(state);
  const pieces = buildPieces(action);
  if (pieces.length < 1) throw new Error('Build at least one army or road.');
  if (pieces.length > buildLimit(state)) throw new Error(`Build at most ${buildLimit(state)} pieces.`);
  const spots = buildSpots(state);
  for (const piece of pieces) {
    if (piece.kind === 'army' && !spots.regions.includes(piece.region)) throw new Error('Armies go in a region you rule.');
    if (piece.kind === 'road' && !spots.borders.includes(piece.border)) throw new Error('Roads go on a border of a region you rule.');
  }
  const free = state.pool[person.loyalty] + blockSources(state, person.loyalty).length;
  if (free < pieces.length) throw new Error(`Only ${free} ${COALITION_NAME[person.loyalty]} block${free === 1 ? ' is' : 's are'} free.`);
  payToMarket(state, person.id, buildCost(state, pieces.length));
  if (hasAbility(person, 'infrastructure')) push(state, { t: 'infrastructure', seat: person.id, near: pieces[0]!.kind === 'army' ? pieces[0]!.region : null });
  for (const piece of [...pieces].reverse()) {
    push(state, { t: 'place', seat: person.id, piece: piece.kind, at: piece.kind === 'army' ? piece.region : piece.border, coalition: person.loyalty });
  }
  const armies = pieces.filter((piece) => piece.kind === 'army').length;
  const roads = pieces.length - armies;
  pushLog(
    state,
    `${says(person, 'build', 'builds')} ${[armies ? `${armies} arm${armies === 1 ? 'y' : 'ies'}` : '', roads ? `${roads} road${roads === 1 ? '' : 's'}` : ''].filter(Boolean).join(' and ')} for ${rs(buildCost(state, pieces.length))}.`
  );
}

function runInfrastructure(state: PamirState, task: Task) {
  const seat = task.seat as number;
  const person = player(state, seat);
  const spots = buildSpots(state, seat);
  const options = [...spots.regions.map((region) => `army:${region}`), ...spots.borders.map((border) => `road:${border}`)];
  if (!options.length) {
    pushLog(state, 'Infrastructure: there is no legal space for the extra block.');
    return;
  }
  if (person.wakhan) {
    const near = (task.near as RegionId | null) ?? frontCard(state.wakhan!).regions.find((region) => spots.regions.includes(region));
    const value = near && spots.regions.includes(near) ? `army:${near}` : options[0]!;
    answerInfrastructure(state, seat, value);
    return;
  }
  ask(state, {
    kind: 'infrastructure',
    seat,
    title: 'Infrastructure: place one more block',
    text: `Place one more ${COALITION_NAME[person.loyalty]} army or road, free, in a region you rule or on one of its borders.`,
    options: options.map((value) => opt(value, sourceLabel(state, value))),
    ctx: {},
  });
}

function answerInfrastructure(state: PamirState, seat: number, value: string) {
  const [piece, at] = value.split(/:(.*)/s) as ['army' | 'road', string];
  push(state, { t: 'place', seat, piece, at, coalition: player(state, seat).loyalty });
  pushLog(state, `Infrastructure: ${spotLabel(state, piece, at).toLowerCase()}.`);
}

/* ---- move */

function courtRing(state: PamirState): { owner: number; index: number }[] {
  return state.players.flatMap((person, owner) => person.court.map((_card, index) => ({ owner, index })));
}

/** Court cards a spy on `from` can reach with one move. */
export function spyDestinations(state: PamirState, seat: number, from: { owner: number; index: number }): { owner: number; index: number }[] {
  const ring = courtRing(state);
  const at = ring.findIndex((spot) => spot.owner === from.owner && spot.index === from.index);
  if (at < 0 || ring.length < 2) return [];
  const person = player(state, seat);
  const reach = hasAbility(person, 'well-connected') ? 2 : 1;
  const out: { owner: number; index: number }[] = [];
  const add = (spot: { owner: number; index: number }) => {
    if ((spot.owner !== from.owner || spot.index !== from.index) && !out.some((o) => o.owner === spot.owner && o.index === spot.index)) out.push(spot);
  };
  for (let d = 1; d <= reach; d += 1) {
    add(ring[(at + d) % ring.length]!);
    add(ring[(at - d + ring.length * 4) % ring.length]!);
  }
  if (hasAbility(person, 'strange-bedfellows')) {
    const region = player(state, from.owner).court[from.index]!.region;
    for (const spot of allCourtCards(state)) if (spot.card.region === region) add({ owner: spot.owner, index: spot.index });
  }
  return out;
}

/** Regions an army (or a tribe under Nationalism) can move to from `from`. */
export function armyDestinations(state: PamirState, seat: number, from: RegionId): RegionId[] {
  const person = player(state, seat);
  const free = person.wakhan || hasAbility(person, 'indian-supplies');
  return NEIGHBORS[from].filter((to) => free || (state.roads[borderId(from, to)]?.[person.loyalty] ?? 0) > 0);
}

function moveCount(state: PamirState, from: RegionId, to: RegionId, coalition: Coalition) {
  const placed = placedList(state);
  const key = pieceKey('army', from, coalition);
  if (count(placed, key) > state.armies[from][coalition]) {
    placed.splice(placed.indexOf(key), 1);
    placed.push(pieceKey('army', to, coalition));
  }
}

function applyStep(state: PamirState, seat: number, step: MoveStep) {
  const person = player(state, seat);
  if (step.kind === 'army' || step.kind === 'tribe') {
    if (!NEIGHBORS[step.from].includes(step.to)) throw new Error('Those regions do not share a border.');
    if (!armyDestinations(state, seat, step.from).includes(step.to)) throw new Error(`No ${COALITION_NAME[person.loyalty]} road crosses that border.`);
    if (step.kind === 'army') {
      if (state.armies[step.from][person.loyalty] <= 0) throw new Error('No loyal army is there.');
      state.armies[step.from][person.loyalty] -= 1;
      state.armies[step.to][person.loyalty] += 1;
      moveCount(state, step.from, step.to, person.loyalty);
    } else {
      if (!marked(person, 'nationalism')) throw new Error('Only Nationalism lets tribes move.');
      if (tribesIn(state, step.from, seat) <= 0) throw new Error('Your tribe is not there.');
      state.tribes[step.from][seat] -= 1;
      state.tribes[step.to][seat] = tribesIn(state, step.to, seat) + 1;
      push(state, { t: 'tribe-lost', seat, region: step.from });
    }
    return;
  }
  const card = player(state, step.owner).court[step.index];
  if (!card) throw new Error('That card is gone.');
  const spyIndex = card.spies.findIndex((spy) => spy.seat === seat);
  if (spyIndex < 0) throw new Error('Your spy is not on that card.');
  const options = spyDestinations(state, seat, { owner: step.owner, index: step.index });
  let dest = step.to;
  if (!dest) {
    const ring = courtRing(state);
    const at = ring.findIndex((spot) => spot.owner === step.owner && spot.index === step.index);
    dest = ring[(at + step.dir + ring.length) % ring.length];
  }
  if (!dest || !options.some((spot) => spot.owner === dest!.owner && spot.index === dest!.index)) throw new Error('The spy cannot reach that card.');
  card.spies.splice(spyIndex, 1);
  player(state, dest.owner).court[dest.index]!.spies.push({ seat });
}

/** The table after some move steps, for choosing the next one; throws if a step is illegal. */
export function previewSteps(state: PamirState, seat: number, steps: MoveStep[]): PamirState {
  const board = structuredClone(state);
  for (const step of steps) applyStep(board, seat, step);
  board.tasks = [];
  return board;
}

function doMove(state: PamirState, card: CourtCard, action: Extract<Action, { type: 'move' }>) {
  if (action.steps.length < 1) throw new Error('Move at least one piece.');
  if (action.steps.length > card.rank) throw new Error(`A rank ${card.rank} card moves at most ${card.rank} times.`);
  for (const step of action.steps) applyStep(state, state.active, step);
  const person = player(state);
  pushLog(state, `${says(person, 'move', 'moves')} ${action.steps.length === 1 ? 'once' : `${action.steps.length} times`} with ${cardName(card)}.`);
}

/* ---- betray */

/** Cards the seat may betray: any with one of their spies, except political cards of a Bodyguards owner. */
export function betrayTargets(state: PamirState, seat = state.active): { owner: number; index: number; card: CourtCard }[] {
  return allCourtCards(state).filter(
    (spot) =>
      spot.card.spies.some((spy) => spy.seat === seat) &&
      !(spot.card.suit === 'political' && hasAbility(player(state, spot.owner), 'bodyguards'))
  );
}

function doBetray(state: PamirState, action: Extract<Action, { type: 'betray' }>) {
  const person = player(state);
  const target = player(state, action.owner).court[action.index];
  if (!target || !betrayTargets(state).some((spot) => spot.card.id === target.id)) {
    throw new Error(target?.suit === 'political' ? 'Bodyguards protect that card, or you have no spy on it.' : 'You have no spy on that card.');
  }
  payToMarket(state, person.id, 2);
  pushLog(state, `${says(person, 'betray', 'betrays')} ${cardName(target)}.`);
  const prize = prizeOf(target);
  if (prize) push(state, { t: 'prize', seat: person.id, cardId: target.id, name: cardName(target), coalition: prize, take: action.takePrize ?? null });
  push(state, { t: 'discard-court', seat: action.owner, cardId: target.id, why: 'betrayed' });
}

function runPrize(state: PamirState, task: Task) {
  const seat = task.seat as number;
  const person = player(state, seat);
  const coalition = task.coalition as Coalition;
  if (task.take === true || person.wakhan) return takePrize(state, seat, coalition, task.name as string);
  if (task.take === false) return;
  ask(state, {
    kind: 'prize',
    seat,
    title: `Take ${task.name as string} as a prize?`,
    text:
      coalition === person.loyalty
        ? `It is ${anC(coalition)} ${COALITION_NAME[coalition]} prize, worth one influence.`
        : `It is ${anC(coalition)} ${COALITION_NAME[coalition]} prize. Taking it changes your loyalty: you lose your gifts, prizes and patriots first.`,
    options: [opt('accept', 'Take the prize'), opt('refuse', 'Leave it')],
    ctx: { coalition, name: task.name },
  });
}

function takePrize(state: PamirState, seat: number, coalition: Coalition, name: string) {
  const person = player(state, seat);
  if (coalition !== person.loyalty) changeLoyalty(state, seat, coalition);
  person.prizes.push({ loyalty: coalition, name });
  pushLog(state, `${says(person, 'take', 'takes')} ${name} as ${anC(coalition)} ${COALITION_NAME[coalition]} prize.`);
}

/* ---- battle */

type Site = { kind: 'region'; region: RegionId } | { kind: 'card'; owner: number; index: number };

/** Most pieces the seat can remove at a site with a card of this rank. */
export function battleCap(state: PamirState, seat: number, site: Site, rank: number): number {
  const person = player(state, seat);
  if (site.kind === 'region') {
    const force = armiesIn(state, site.region, person.loyalty) + (marked(person, 'nationalism') ? tribesIn(state, site.region, seat) : 0);
    return Math.min(rank, force);
  }
  const card = player(state, site.owner).court[site.index];
  return card ? Math.min(rank, card.spies.filter((spy) => spy.seat === seat).length) : 0;
}

/** Every piece the seat may remove at a site, one entry per piece. */
export function battleTargets(state: PamirState, seat: number, site: Site): BattlePick[] {
  const person = player(state, seat);
  const out: BattlePick[] = [];
  if (site.kind === 'region') {
    const region = site.region;
    state.players.forEach((other, who) => {
      if (who === seat || other.loyalty === person.loyalty || hasAbility(other, 'citadel', region)) return;
      for (let i = 0; i < tribesIn(state, region, who); i += 1) out.push({ kind: 'tribe', seat: who, region });
    });
    for (const coalition of COALITIONS) {
      if (coalition === person.loyalty) continue;
      for (let i = 0; i < state.armies[region][coalition]; i += 1) out.push({ kind: 'army', region, coalition });
      for (const border of bordersOf(region)) {
        for (let i = 0; i < (state.roads[border]?.[coalition] ?? 0); i += 1) out.push({ kind: 'road', border, coalition });
      }
    }
    return out;
  }
  const card = player(state, site.owner).court[site.index];
  card?.spies.forEach((spy, at) => {
    if (spy.seat !== seat && !hasAbility(player(state, spy.seat), 'indispensable-advisors')) {
      out.push({ kind: 'spy', owner: site.owner, index: site.index, spy: at });
    }
  });
  return out;
}

/** Sites where the seat has a force and an enemy piece is present. */
export function battleSites(state: PamirState, seat = state.active): Site[] {
  const sites: Site[] = [];
  for (const region of REGIONS) {
    const site: Site = { kind: 'region', region };
    if (battleCap(state, seat, site, 3) > 0 && battleTargets(state, seat, site).length) sites.push(site);
  }
  for (const spot of allCourtCards(state)) {
    const site: Site = { kind: 'card', owner: spot.owner, index: spot.index };
    if (battleCap(state, seat, site, 3) > 0 && battleTargets(state, seat, site).length) sites.push(site);
  }
  return sites;
}

export function pickKey(pick: BattlePick): string {
  if (pick.kind === 'army') return `army:${pick.region}:${pick.coalition}`;
  if (pick.kind === 'tribe') return `tribe:${pick.region}:${pick.seat}`;
  if (pick.kind === 'road') return `road:${pick.border}:${pick.coalition}`;
  return `spy:${pick.owner}:${pick.index}:${pick.spy}`;
}

function doBattle(state: PamirState, card: CourtCard, action: Extract<Action, { type: 'battle' }>) {
  const person = player(state);
  const site = action.site;
  const cap = battleCap(state, person.id, site, card.rank);
  if (cap < 1) throw new Error(site.kind === 'region' ? 'You have no loyal army there.' : 'You have no spy on that card.');
  if (action.picks.length < 1) throw new Error('Remove at least one piece.');
  if (action.picks.length > cap) throw new Error(`You can remove at most ${cap} piece${cap === 1 ? '' : 's'} there.`);
  const legal = battleTargets(state, person.id, site);
  const pool = [...legal];
  for (const pick of action.picks) {
    const at = pool.findIndex((item) => pickKey(item) === pickKey(pick));
    if (at < 0) throw new Error('That piece cannot be removed in this battle.');
    pool.splice(at, 1);
  }
  const removed: string[] = [];
  const spies = action.picks.filter((pick) => pick.kind === 'spy').sort((a, b) => (b as { spy: number }).spy - (a as { spy: number }).spy);
  for (const pick of [...action.picks.filter((item) => item.kind !== 'spy'), ...spies]) {
    if (pick.kind === 'army') {
      state.armies[pick.region][pick.coalition] -= 1;
      state.pool[pick.coalition] += 1;
      removed.push(`${anC(pick.coalition)} ${COALITION_NAME[pick.coalition]} army`);
    } else if (pick.kind === 'road') {
      state.roads[pick.border]![pick.coalition] -= 1;
      state.pool[pick.coalition] += 1;
      removed.push(`${anC(pick.coalition)} ${COALITION_NAME[pick.coalition]} road`);
    } else if (pick.kind === 'tribe') {
      state.tribes[pick.region][pick.seat] -= 1;
      player(state, pick.seat).supply += 1;
      push(state, { t: 'tribe-lost', seat: pick.seat, region: pick.region });
      removed.push(`${player(state, pick.seat).name}’s tribe`);
    } else {
      const target = player(state, pick.owner).court[pick.index]!;
      const [spy] = target.spies.splice(pick.spy, 1);
      const victim = player(state, spy!.seat);
      victim.supply += 1;
      removed.push(`${victim.name}’s spy`);
      if (hasAbility(victim, 'safe-house')) push(state, { t: 'safe-house', seat: spy!.seat });
    }
  }
  const where = site.kind === 'region' ? REGION_NAME[site.region] : cardName(player(state, site.owner).court[site.index]!);
  pushLog(state, `${says(person, 'battle', 'battles')} in ${where} with ${cardName(card)}, removing ${removed.join(', ')}.`);
  state.lastBattle = { seat: person.id, where, removed, cardId: card.id };
}

function runSafeHouse(state: PamirState, task: Task) {
  const seat = task.seat as number;
  const person = player(state, seat);
  const houses = person.court.filter((card) => card.ability === 'safe-house');
  if (!houses.length || person.supply <= 0) return;
  if (person.wakhan || person.ai) {
    const spots = allCourtCards(state).filter((spot) => spot.owner === seat && spot.card.ability === 'safe-house');
    const best = person.wakhan ? highestPriority(state, spots)?.spot.card ?? houses[0]! : houses[0]!;
    answerSafeHouse(state, seat, best.id);
    return;
  }
  ask(state, {
    kind: 'safe-house',
    seat,
    title: 'Safe House',
    text: 'Your spy was removed in battle. You may place it on your Safe House card instead.',
    options: [...houses.map((card) => opt(card.id, `Place it on ${cardName(card)}`)), opt('pass', 'Return it to your supply')],
    ctx: {},
  });
}

function answerSafeHouse(state: PamirState, seat: number, value: string) {
  if (value === 'pass') return;
  const person = player(state, seat);
  const card = person.court.find((item) => item.id === value && item.ability === 'safe-house');
  if (!card) throw new Error('Choose one of your Safe House cards.');
  person.supply -= 1;
  card.spies.push({ seat });
  pushLog(state, `${says(person, 'save', 'saves')} the spy on ${cardName(card)} (Safe House).`);
}

/* ------------------------------------------------------------------ events */

function wakhanTarget(state: PamirState): number {
  return redArrowSeats(state)[0]!;
}

function purchasedEvent(state: PamirState, card: EventCard) {
  const person = player(state);
  const mark = (code: EventCode) => {
    person.marks = [...(person.marks ?? []), code];
  };
  pushLog(state, `${says(person, 'buy', 'buys')} ${card.name}: ${card.buyLine}`);
  switch (card.code) {
    case 'new-tactics':
    case 'koh-i-noor':
    case 'courtly-manners':
    case 'conflict-fatigue':
    case 'nationalism':
    case 'nation-building':
      mark(card.code);
      return;
    case 'persian-aristocracy':
      person.rupees += 3;
      return;
    case 'rumor':
    case 'persuasive-methods': {
      const others = state.players.filter((other) => other.id !== person.id);
      if (!others.length) return;
      if (person.wakhan) return answerEvent(state, card.code, String(wakhanTarget(state)));
      ask(state, {
        kind: card.code,
        seat: person.id,
        title: card.name,
        text: card.code === 'rumor' ? 'Choose a player. Their patriots do not count for influence until after the next Dominance Check.' : 'Exchange your hand with another player. You may exchange an empty hand.',
        options: others.map((other) => opt(String(other.id), card.code === 'rumor' ? other.name : `${other.name} (${other.hand.length} card${other.hand.length === 1 ? '' : 's'})`)),
        ctx: {},
      });
      return;
    }
    case 'pashtunwali-values':
      if (person.wakhan) return answerEvent(state, card.code, state.favored);
      ask(state, {
        kind: 'pashtunwali-values',
        seat: person.id,
        title: card.name,
        text: 'Choose a suit to favor. Favored suit icons are ignored until the next Dominance Check.',
        options: SUITS.map((suit) => opt(suit, SUIT_NAME[suit])),
        ctx: {},
      });
      return;
    case 'rebuke':
      if (person.wakhan) return answerEvent(state, card.code, frontCard(state.wakhan!).regions[0]!);
      ask(state, {
        kind: 'rebuke',
        seat: person.id,
        title: card.name,
        text: 'Remove all tribes and armies in a single region.',
        options: REGIONS.map((region) => opt(region, REGION_NAME[region])),
        ctx: {},
      });
      return;
    default:
      return;
  }
}

function answerEvent(state: PamirState, code: EventCode, value: string) {
  const person = player(state);
  if (code === 'rumor' || code === 'persuasive-methods') {
    const seat = Number(value);
    const target = state.players[seat];
    if (!target || seat === person.id) throw new Error('Choose another player.');
    if (code === 'rumor') {
      target.marks = [...(target.marks ?? []), 'rumor'];
      pushLog(state, `Rumor: ${target.name}’s patriots do not count for influence until after the next Dominance Check.`);
    } else {
      [person.hand, target.hand] = [target.hand, person.hand];
      pushLog(state, `${says(person, 'exchange', 'exchanges')} hands with ${target.name}.`);
      queueWakhanHand(state);
    }
  } else if (code === 'pashtunwali-values') {
    if (!SUITS.includes(value as Suit)) throw new Error('Choose a suit.');
    state.favored = value as Suit;
    person.marks = [...(person.marks ?? []), 'pashtunwali-values'];
    pushLog(state, `Pashtunwali Values: ${SUIT_NAME[value as Suit]} cards are favored.`);
  } else if (code === 'rebuke') {
    if (!REGIONS.includes(value as RegionId)) throw new Error('Choose a region.');
    removeAllTribesAndArmies(state, value as RegionId);
  }
}

function discardedEvent(state: PamirState, card: Card) {
  if (card.kind === 'dominance') {
    pushLog(state, 'Cleanup: the Dominance Check in the leftmost column is resolved.');
    push(state, { t: 'dominance' });
    return;
  }
  if (card.kind !== 'event') return;
  pushLog(state, `${card.discardTitle ?? card.name} (discarded): ${card.discardLine}`);
  const code = card.discardCode;
  if (code === 'favor-military' || code === 'favor-intelligence' || code === 'favor-political') {
    if (anyMarked(state, 'pashtunwali-values')) pushLog(state, 'Pashtunwali Values: the favored suit does not change.');
    else state.favored = code.slice(6) as Suit;
  } else if (code === 'embarrassment-of-riches' || code === 'disregard-for-customs') {
    state.effects = [...(state.effects ?? []), code];
  } else if (code === 'failure-to-impress') {
    state.players.forEach((person) => {
      person.prizes = [];
    });
  } else if (code?.startsWith('riots-')) {
    removeAllTribesAndArmies(state, code.slice(6) as RegionId);
  } else if (code === 'confidence-failure') {
    const order = state.players.map((_p, i) => (state.active + i) % state.players.length);
    push(state, { t: 'confidence', seats: order });
  }
}

function runConfidence(state: PamirState, task: Task) {
  const seats = [...(task.seats as number[])];
  while (seats.length) {
    const seat = seats.shift()!;
    const person = player(state, seat);
    if (!person.hand.length) continue;
    push(state, { t: 'confidence', seats });
    if (person.wakhan || person.ai) {
      answerConfidence(state, seat, person.hand[0]!.id);
      return;
    }
    ask(state, {
      kind: 'confidence-failure',
      seat,
      title: 'Confidence Failure',
      text: 'Discard a card from your hand.',
      options: person.hand.map((card) => opt(card.id, cardName(card))),
      ctx: {},
    });
    return;
  }
}

function answerConfidence(state: PamirState, seat: number, value: string) {
  const person = player(state, seat);
  const index = person.hand.findIndex((card) => card.id === value);
  if (index < 0) throw new Error('Choose a card in your hand.');
  const [card] = person.hand.splice(index, 1);
  pushLog(state, `${says(person, 'discard', 'discards')} ${cardName(card!)} from hand (Confidence Failure).`);
}

/* ------------------------------------------------------------------ Dominance Checks */

function award(scores: { seat: number; score: number }[], values: number[]): Record<number, number> {
  const ranked = [...scores].sort((a, b) => b.score - a.score || a.seat - b.seat);
  const points: Record<number, number> = {};
  let index = 0;
  while (index < ranked.length && index < values.length) {
    const score = ranked[index]!.score;
    let end = index;
    while (end < ranked.length && ranked[end]!.score === score) end += 1;
    const pot = values.slice(index, end).reduce((sum, value) => sum + value, 0);
    const share = Math.floor(pot / (end - index));
    for (let at = index; at < end; at += 1) points[ranked[at]!.seat] = share;
    index = end;
  }
  return points;
}

function dominanceLeft(state: PamirState): number {
  return state.market.flat().filter((entry) => entry.card?.kind === 'dominance').length + state.deck.filter((card) => card.kind === 'dominance').length;
}

/** The coalition that would be dominant now, with Conflict Fatigue's lower margin. */
export function dominantNow(state: PamirState): Coalition | null {
  const margin = anyMarked(state, 'conflict-fatigue') ? 2 : 4;
  return COALITIONS.find((coalition) => COALITIONS.every((other) => other === coalition || blocksInPlay(state, coalition) >= blocksInPlay(state, other) + margin)) ?? null;
}

function finish(state: PamirState, reason: string) {
  const military = (seat: number) => stars(player(state, seat), 'military');
  const key = (seat: number) => player(state, seat).vp * 10000 + military(seat) * 100 + player(state, seat).rupees;
  const best = Math.max(...state.players.map((_p, seat) => key(seat)));
  state.winners = state.players.map((_p, seat) => seat).filter((seat) => key(seat) === best);
  state.over = true;
  state.pending = null;
  state.prompt = null;
  state.tasks = [];
  const names = state.winners.map((seat) => player(state, seat).name);
  state.reason = `${reason} ${names.length === 1 ? `${names[0]} ${names[0] === 'You' ? 'win' : 'wins'}.` : `${names.join(' and ')} share the win.`}`;
  pushLog(state, state.reason);
}

function runDominance(state: PamirState) {
  state.checks += 1;
  const final = dominanceLeft(state) === 0;
  const coalitionBlocks: Record<Coalition, number> = { british: 0, russian: 0, afghan: 0 };
  COALITIONS.forEach((coalition) => (coalitionBlocks[coalition] = blocksInPlay(state, coalition)));
  const dominant = dominantNow(state);
  const basis: Record<number, number> = {};
  let points: Record<number, number>;
  if (dominant) {
    const scores = state.players
      .map((person, seat) => ({ seat, score: influenceFor(state, person, dominant) }))
      .filter((entry) => entry.score > 0);
    scores.forEach((entry) => (basis[entry.seat] = entry.score));
    points = award(scores, final ? [10, 6, 2] : [5, 3, 1]);
  } else {
    const scores = state.players.map((_person, seat) => ({ seat, score: cylindersInPlay(state, seat) }));
    scores.forEach((entry) => (basis[entry.seat] = entry.score));
    points = award(scores, final ? [6, 2] : [3, 1]);
  }
  for (const [seat, vp] of Object.entries(points)) player(state, Number(seat)).vp += vp;
  pushLog(
    state,
    dominant
      ? `${final ? 'Final ' : ''}Dominance Check: the ${COALITION_NAME[dominant]} coalition is dominant (${coalitionBlocks[dominant]} blocks). Its loyal players score by influence, then all blocks leave the map.`
      : `${final ? 'Final ' : ''}Dominance Check: no coalition is dominant. Players score by cylinders in play.`
  );
  state.lastDominance = {
    checkNumber: state.checks,
    successful: !!dominant,
    final,
    dominantCoalition: dominant,
    coalitionBlocks,
    awards: state.players.map((person, seat) => ({
      seat,
      name: person.name,
      loyalty: person.loyalty,
      vpDelta: points[seat] ?? 0,
      vpAfter: person.vp,
      basis: basis[seat] ?? 0,
    })),
    triggeredBySeat: state.active,
  };
  if (dominant) {
    for (const region of REGIONS) state.armies[region] = EMPTY_BLOCKS();
    for (const border of ALL_BORDERS) state.roads[border] = EMPTY_BLOCKS();
    for (const coalition of COALITIONS) state.pool[coalition] = 12;
    state.placed = (state.placed ?? []).filter((key) => !key.startsWith('army:') && !key.startsWith('road:'));
  }
  const vps = state.players.map((person) => person.vp).sort((a, b) => b - a);
  if (vps.length > 1 && vps[0]! >= vps[1]! + 4) return finish(state, 'A lead of four victory points after a Dominance Check ends the game.');
  if (final) return finish(state, 'The final Dominance Check is resolved.');
  state.players.forEach((person) => {
    person.marks = [];
  });
  state.effects = [];
  const prince = state.players.findIndex((person) => hasAbility(person, 'insurrection'));
  if (prince >= 0) {
    pushLog(state, `Insurrection: ${player(state, prince).name} ${player(state, prince).name === 'You' ? 'place' : 'places'} two Afghan armies in Kabul.`);
    push(state, { t: 'place', seat: prince, piece: 'army', at: 'kabul', coalition: 'afghan' }, { t: 'place', seat: prince, piece: 'army', at: 'kabul', coalition: 'afghan' });
  }
}

/* ------------------------------------------------------------------ cleanup and turns */

function compactRow(row: MarketSlot[]) {
  const cards = row.filter((entry) => entry.card).map((entry) => ({ card: entry.card, rupees: entry.rupees }));
  const leftovers = row.map((entry) => (entry.card ? 0 : entry.rupees));
  for (let index = 0; index < 6; index += 1) {
    const card = cards[index];
    row[index] = card ? { card: card.card, rupees: card.rupees + (leftovers[index] ?? 0) } : { card: null, rupees: leftovers[index] ?? 0 };
  }
}

function runCleanup(state: PamirState) {
  const person = player(state);
  if (person.court.length > courtLimit(person)) {
    state.pending = { kind: 'cleanup', pile: 'court' };
    return;
  }
  if (person.hand.length > handLimit(person)) {
    state.pending = { kind: 'cleanup', pile: 'hand' };
    return;
  }
  state.pending = null;
  push(state, { t: 'next-turn' }, { t: 'refill' }, { t: 'discard-events' });
}

function runDiscardEvents(state: PamirState) {
  for (const row of [0, 1]) {
    const entry = state.market[row]![0]!;
    if (entry.card && entry.card.kind !== 'court') {
      const card = entry.card;
      entry.card = null;
      push(state, { t: 'discard-events' });
      discardedEvent(state, card);
      return;
    }
  }
}

function runRefill(state: PamirState) {
  for (const row of state.market) compactRow(row);
  let checks = state.market.flat().filter((entry) => entry.card?.kind === 'dominance').length;
  for (let col = 0; col < 6; col += 1) {
    for (const row of [0, 1]) {
      const target = slot(state, row, col);
      if (target.card || !state.deck.length) continue;
      target.card = state.deck.shift()!;
      if (target.card.kind === 'dominance' && ++checks > 1) {
        for (const line of state.market) for (const entry of line) if (entry.card?.kind === 'dominance') entry.card = null;
        pushLog(state, 'Instability: a second Dominance Check is drawn. One check is resolved and both are discarded.');
        push(state, { t: 'refill' }, { t: 'dominance' });
        return;
      }
    }
  }
}

function startTurn(state: PamirState) {
  const person = player(state);
  person.used = [];
  state.actionsTaken = 0;
  state.tainted = [];
  state.placed = [];
  state.lastBattle = null;
  if (person.wakhan) {
    drawWakhanCard(state);
    queueWakhanHand(state);
  }
  for (const card of [...person.court].reverse()) {
    if (card.ability === 'blackmail') push(state, { t: 'blackmail', seat: person.id, region: card.region });
  }
}

function runNextTurn(state: PamirState) {
  player(state).used = [];
  state.active = (state.active + 1) % state.players.length;
  startTurn(state);
}

/** Blackmail targets: court cards of the region without any spy. */
function blackmailTargets(state: PamirState, region: RegionId) {
  return allCourtCards(state).filter((spot) => spot.card.region === region && !spot.card.spies.length);
}

function runBlackmail(state: PamirState, task: Task) {
  const seat = task.seat as number;
  const region = task.region as RegionId;
  const person = player(state, seat);
  const spots = blackmailTargets(state, region);
  if (!spots.length || (person.supply <= 0 && !cylinderSources(state, seat, !person.wakhan).length)) return;
  if (person.wakhan) {
    const best = highestPriority(state, spots)!;
    pushLog(state, `Wakhan — Blackmail: places a spy on ${cardName(best.spot.card)} (${best.why}).`);
    push(state, { t: 'place', seat, piece: 'spy', at: best.spot.card.id });
    return;
  }
  ask(state, {
    kind: 'blackmail',
    seat,
    title: `Blackmail (${REGION_NAME[region]})`,
    text: `At the start of your turn you may place a spy on any ${REGION_NAME[region]} court card without a spy.`,
    options: [
      ...spots.map((spot) => opt(spot.card.id, `${cardName(spot.card)} — ${spot.owner === seat ? 'your court' : `${state.players[spot.owner]!.name}’s court`}`)),
      opt('pass', 'Do not blackmail'),
    ],
    ctx: { region },
  });
}

/** Wakhan plays cards that reach her hand (Other Persuasive Methods) one at a time. */
function queueWakhanHand(state: PamirState) {
  const wakhan = state.wakhan;
  if (!wakhan || state.active !== wakhan.seat || wakhan.playing) return;
  const me = player(state, wakhan.seat);
  const card = me.hand[0];
  if (!card) return;
  wakhan.playing = card.id;
  queueWakhanBribe(state, card);
}

function queueWakhanBribe(state: PamirState, card: CourtCard) {
  const wakhan = state.wakhan!;
  const me = player(state, wakhan.seat);
  const bribe = playBribe(state, me.id, card);
  if (!bribe) return;
  if (!player(state, bribe.seat).ai) {
    wakhan.ask = { kind: 'play', seat: bribe.seat, cardId: card.id, amount: bribe.amount, purse: me.rupees };
  } else if (me.rupees < bribe.amount) discardUnplayed(state);
}

/* ------------------------------------------------------------------ Wakhan's own actions */

function wakhanToAct(state: PamirState) {
  if (!state.wakhan || state.active !== state.wakhan.seat) throw new Error('Only Wakhan can do that.');
  return state.wakhan;
}

/** Wakhan's one core action: buy a market card. A court card is then played with `play`. */
function radicalize(state: PamirState, row: 0 | 1, col: number) {
  const wakhan = wakhanToAct(state);
  if (wakhan.playing) throw new Error('Wakhan must play the card she bought.');
  if (state.actionsTaken >= 2) throw new Error('Both actions are spent.');
  const bought = buyFromMarket(state, row, col);
  state.actionsTaken += 1;
  const person = player(state);
  if (bought.kind === 'dominance') {
    push(state, { t: 'dominance' });
    return;
  }
  if (bought.kind === 'event') {
    purchasedEvent(state, bought);
    return;
  }
  bought.spies = [];
  person.hand.push(bought);
  wakhan.playing = bought.id;
  queueWakhanBribe(state, bought);
}

function discardUnplayed(state: PamirState) {
  const wakhan = state.wakhan!;
  const person = player(state, wakhan.seat);
  const card = person.hand.find((item) => item.id === wakhan.playing);
  person.hand = person.hand.filter((item) => item.id !== wakhan.playing);
  wakhan.playing = null;
  const line = `Wakhan cannot bribe the ruler of ${card ? REGION_NAME[card.region] : 'that region'}, so ${card ? cardName(card) : 'her card'} is discarded.`;
  wakhan.notes.push({ at: 'bribe', done: false, text: line });
  pushLog(state, line);
  queueWakhanHand(state);
}

function answerWakhanBribe(state: PamirState, pay: number | null) {
  const wakhan = state.wakhan;
  const offer = wakhan?.ask;
  if (!wakhan || !offer) throw new Error('Wakhan is not offering a bribe.');
  const ruler = player(state, offer.seat);
  if (pay === null) {
    if (offer.kind !== 'play' || offer.purse >= offer.amount) throw new Error('Wakhan can pay in full, so you cannot refuse.');
    wakhan.ask = null;
    discardUnplayed(state);
    return;
  }
  if (!Number.isInteger(pay) || pay < 0 || pay > Math.min(offer.amount, offer.purse)) throw new Error('Take no more than the bribe, and no more than Wakhan has.');
  wakhan.ask = null;
  wakhan.agreed = { cardId: offer.cardId, pay };
  const line =
    pay === 0
      ? `${says(ruler, 'waive', 'waives')} Wakhan’s bribe.`
      : `${says(ruler, 'take', 'takes')} a ${rs(pay)} bribe from Wakhan${pay < offer.amount ? ` and ${ruler.name === 'You' ? 'waive' : 'waives'} the rest` : ''}.`;
  wakhan.notes.push({ at: 'bribe', done: true, text: line, target: offer.seat });
  pushLog(state, line);
}

/* ------------------------------------------------------------------ answering prompts */

function answer(state: PamirState, value: string) {
  const prompt = state.prompt;
  if (!prompt) throw new Error('Nothing is being asked.');
  const option = prompt.options.find((item) => item.value === value);
  if (!option) throw new Error('Choose one of the offered answers.');
  if (option.disabled) throw new Error(option.disabled);
  state.prompt = null;
  const seat = prompt.seat;
  const ctx = prompt.ctx;
  switch (prompt.kind) {
    case 'bribe':
      return answerBribe(state, value, ctx as BribeCtx);
    case 'waive':
      return answerWaive(state, value, ctx as BribeCtx);
    case 'road':
      push(state, { t: 'place', seat, piece: 'road', at: value, coalition: ctx.coalition as Coalition });
      return;
    case 'spy':
      push(state, { t: 'place', seat, piece: 'spy', at: value });
      return;
    case 'relocate': {
      const piece = ctx.piece as Piece;
      const coalition = (ctx.coalition as Coalition | null) ?? undefined;
      if (piece === 'army' || piece === 'road') takeBlock(state, coalition!, value);
      else takeCylinder(state, seat, value);
      putPiece(state, seat, piece, ctx.at as string, coalition);
      return;
    }
    case 'leverage': {
      const [pile, id] = value.split(/:(.*)/s) as ['hand' | 'court', string];
      const person = player(state, seat);
      const due = (ctx.due as number) - 1;
      if (due > 0) push(state, { t: 'leverage', seat, due });
      if (pile === 'hand') {
        const [card] = person.hand.splice(person.hand.findIndex((item) => item.id === id), 1);
        pushLog(state, `${says(person, 'discard', 'discards')} ${cardName(card!)} from hand to pay back leverage.`);
      } else push(state, { t: 'discard-court', seat, cardId: id, why: 'leverage' });
      return;
    }
    case 'prize':
      if (value === 'accept') takePrize(state, seat, ctx.coalition as Coalition, ctx.name as string);
      return;
    case 'safe-house':
      return answerSafeHouse(state, seat, value);
    case 'blackmail':
      if (value !== 'pass') {
        pushLog(state, `${says(player(state, seat), 'blackmail', 'blackmails')} ${cardName(ownerOf(state, value)!.card)} with a spy.`);
        push(state, { t: 'place', seat, piece: 'spy', at: value });
      }
      return;
    case 'infrastructure':
      return answerInfrastructure(state, seat, value);
    case 'rumor':
    case 'persuasive-methods':
    case 'pashtunwali-values':
    case 'rebuke':
      return answerEvent(state, prompt.kind, value);
    case 'confidence-failure':
      return answerConfidence(state, seat, value);
  }
}

/** Wakhan answers anything the rules ask her on her own, by her printed priorities. */
function wakhanAnswer(state: PamirState, prompt: Prompt): string {
  if (prompt.kind === 'relocate') {
    const block = prompt.ctx.piece === 'army' || prompt.ctx.piece === 'road';
    return wakhanSource(state, prompt.seat, prompt.options.map((item) => item.value), block);
  }
  if (prompt.kind === 'waive') return 'refuse';
  if (prompt.kind === 'spy') {
    const spots = allCourtCards(state).filter((spot) => prompt.options.some((o) => o.value === spot.card.id));
    return highestPriority(state, spots)?.spot.card.id ?? prompt.options[0]!.value;
  }
  return prompt.options.find((item) => !item.disabled)!.value;
}

/* ------------------------------------------------------------------ the task loop */

function run(state: PamirState) {
  for (let guard = 0; guard < 2000; guard += 1) {
    if (state.over) return;
    if (state.prompt) {
      if (!player(state, state.prompt.seat).wakhan) return;
      answer(state, wakhanAnswer(state, state.prompt));
      continue;
    }
    const task = tasks(state).pop();
    if (!task) {
      if (state.wakhan && state.active === state.wakhan.seat) queueWakhanHand(state);
      return;
    }
    switch (task.t) {
      case 'impacts':
        runImpacts(state, task);
        break;
      case 'place':
        runPlace(state, task);
        break;
      case 'discard-court':
        runDiscardCourt(state, task);
        break;
      case 'tribe-lost':
        runTribeLost(state, task);
        break;
      case 'leverage':
        runLeverage(state, task);
        break;
      case 'prize':
        runPrize(state, task);
        break;
      case 'safe-house':
        runSafeHouse(state, task);
        break;
      case 'infrastructure':
        runInfrastructure(state, task);
        break;
      case 'confidence':
        runConfidence(state, task);
        break;
      case 'blackmail':
        runBlackmail(state, task);
        break;
      case 'dominance':
        runDominance(state);
        break;
      case 'cleanup':
        runCleanup(state);
        break;
      case 'discard-events':
        runDiscardEvents(state);
        break;
      case 'refill':
        runRefill(state);
        break;
      case 'next-turn':
        runNextTurn(state);
        break;
      default:
        throw new Error(`Unknown task ${task.t}.`);
    }
  }
  throw new Error('The rules did not settle.');
}

/** True while something other than the active player's free choice of action is pending. */
export function busy(state: PamirState): boolean {
  return !!state.prompt || !!state.tasks?.length || !!state.pending || !!state.wakhan?.ask;
}

function reduce(state: PamirState, action: Action) {
  if (state.over) throw new Error('The game is over.');
  if (action.type === 'answer') {
    answer(state, action.value);
    return;
  }
  if (state.prompt) throw new Error('Answer the question first.');
  if (action.type === 'answer-bribe') {
    answerWakhanBribe(state, action.pay);
    return;
  }
  if (state.wakhan?.ask) throw new Error('Wakhan is waiting for an answer about her bribe.');
  if (state.tasks?.length) throw new Error('The rules are still resolving.');
  if (action.type === 'discard') {
    if (state.pending?.pile !== action.pile) throw new Error('That discard is not asked for.');
    const person = player(state);
    const list = action.pile === 'court' ? person.court : person.hand;
    const card = list[action.index];
    if (!card) throw new Error('That card is not there.');
    push(state, { t: 'cleanup' });
    if (action.pile === 'court') push(state, { t: 'discard-court', seat: person.id, cardId: card.id, why: 'over the court limit' });
    else {
      person.hand.splice(action.index, 1);
      pushLog(state, `${says(person, 'discard', 'discards')} ${cardName(card)} from hand.`);
    }
    return;
  }
  if (state.pending) throw new Error('Finish discarding first.');
  if (action.type === 'ask-hostage') {
    const wakhan = wakhanToAct(state);
    const card = player(state).court.find((item) => item.id === action.cardId);
    const due = card && hostageDue(state, card);
    if (!due) throw new Error('No one holds that card hostage.');
    wakhan.ask = { kind: 'hostage', seat: due.seat, cardId: action.cardId, act: action.act, amount: due.cost, purse: player(state).rupees };
    return;
  }
  if (action.type === 'radicalize') {
    radicalize(state, action.row, action.col);
    return;
  }
  if (state.wakhan?.playing && state.active === state.wakhan.seat && action.type !== 'play') throw new Error('Wakhan must play the card she bought.');
  if (action.type === 'end') {
    if (state.wakhan?.seat === state.active) state.wakhan.playing = null;
    push(state, { t: 'cleanup' });
    return;
  }
  if (action.type === 'purchase') {
    if (player(state).wakhan) throw new Error('Wakhan radicalizes instead.');
    const bought = buyFromMarket(state, action.row, action.col);
    state.actionsTaken += 1;
    const person = player(state);
    if (bought.kind === 'dominance') {
      pushLog(state, `${says(person, 'buy', 'buys')} the Dominance Check.`);
      push(state, { t: 'dominance' });
    } else if (bought.kind === 'event') purchasedEvent(state, bought);
    else {
      bought.spies = [];
      person.hand.push(bought);
      pushLog(state, `${says(person, 'buy', 'buys')} ${cardName(bought)} (${REGION_NAME[bought.region]}).`);
    }
    return;
  }
  if (action.type === 'play') {
    play(state, action);
    return;
  }
  beginCardAction(state, action);
}

export function apply(state: PamirState, action: Action): PamirState {
  const next = structuredClone(state);
  reduce(next, action);
  run(next);
  syncPragmaticLoyalty(next);
  return next;
}

/* ------------------------------------------------------------------ setup */

function blankRegion<T>(fill: () => T): Record<RegionId, T> {
  return { transcaspia: fill(), kabul: fill(), punjab: fill(), persia: fill(), herat: fill(), kandahar: fill() };
}

export function createGame(options: CreateOptions): PamirState {
  const seats = options.players.length;
  if (seats < 1 || seats > 5) throw new Error('Seat 1 to 5 players.');
  const wakhanSeat = options.players.findIndex((seat) => seat.wakhan);
  if (wakhanSeat >= 0 && (wakhanSeat !== seats - 1 || seats < 2 || seats > 3)) throw new Error('Wakhan takes the last seat against one or two players.');
  const seed = options.seed ?? 1;
  const state: PamirState = {
    version: 2,
    seed,
    rng: seed >>> 0 || 1,
    players: [],
    deck: [],
    market: [[], []],
    armies: blankRegion(() => EMPTY_BLOCKS()),
    roads: Object.fromEntries(ALL_BORDERS.map((border) => [border, EMPTY_BLOCKS()])),
    tribes: blankRegion(() => Array.from({ length: seats }, () => 0)),
    favored: 'political',
    pool: { british: 12, russian: 12, afghan: 12 },
    freshBlocks: EMPTY_BLOCKS(),
    freshCylinders: Array.from({ length: seats }, () => 0),
    tainted: [],
    actionsTaken: 0,
    active: seats - 1,
    pending: null,
    checks: 0,
    over: false,
    winners: [],
    reason: '',
    log: ['The court is open. Political cards are favored.'],
    ordered: !!options.ordered,
    stabilizing: false,
    prompt: null,
    tasks: [],
    effects: [],
    placed: [],
  };
  options.players.forEach((seat, index) => {
    state.players.push({
      id: index,
      name: seat.name.trim() || `Player ${index + 1}`,
      ai: seat.ai,
      loyalty: seat.loyalty ?? COALITIONS[index % COALITIONS.length]!,
      rupees: 4,
      vp: 0,
      supply: 10,
      gifts: 0,
      giftSpaces: [false, false, false],
      marks: [],
      prizes: [],
      court: [],
      hand: [],
      used: [],
      ...(seat.wakhan ? { wakhan: true, ai: true } : {}),
    });
  });
  const mix = options.ordered ? <T>(items: T[]) => items.slice() : <T>(items: T[]) => shuffle(state, items);
  state.deck = buildDeck(seats, mix);
  for (let col = 0; col < 6; col += 1) {
    for (let row = 0; row < 2; row += 1) state.market[row]![col] = { card: state.deck.shift() ?? null, rupees: 0 };
  }
  if (wakhanSeat >= 0) state.wakhan = newWakhanState(state, wakhanSeat);
  startTurn(state);
  run(state);
  syncPragmaticLoyalty(state);
  return state;
}

/* ------------------------------------------------------------------ for the table */

export function actorSeat(state: PamirState): number | null {
  if (state.over) return null;
  return state.prompt?.seat ?? state.wakhan?.ask?.seat ?? state.active;
}

export function promptLine(state: PamirState): string {
  if (state.over) return state.reason || 'The game is over.';
  if (state.prompt) return `${state.prompt.title}.`;
  if (state.wakhan?.ask) return 'Wakhan owes a bribe. Decide how much to take.';
  if (state.pending?.pile === 'court') return 'Discard court cards down to your limit.';
  if (state.pending?.pile === 'hand') return 'Discard hand cards down to your limit.';
  if (state.actionsTaken >= 2) return 'Both actions are spent. Favored cards can still act.';
  return 'Take up to two actions. Favored cards act for free.';
}

/** Why a court card cannot take this action now, or null when it can. */
export function actionBlocker(state: PamirState, card: CourtCard, act: CourtCard['actions'][number]): string | null {
  const person = player(state);
  if (busy(state)) return 'Finish what is being resolved first.';
  if (!card.actions.includes(act)) return 'The card does not show that action.';
  if (person.used.includes(card.id)) return 'This card has already acted this turn.';
  if (!isFavoredCard(state, person.id, card) && state.actionsTaken >= 2) return 'Both actions are spent.';
  // A human may ask to have a hostage bribe waived, so only Wakhan's purse is reduced by it.
  const fee = person.wakhan ? (hostageDue(state, card)?.cost ?? 0) : 0;
  const purse = person.rupees - fee;
  if (act === 'tax' && !taxSources(state).length) return 'No market card holds rupees and no player can be taxed.';
  if (act === 'gift') {
    const open = giftOptions(state).filter((item) => !item.disabled);
    if (!open.length) return person.gifts >= 3 ? 'Every gift space is full.' : 'You cannot afford a gift.';
  }
  if (act === 'build') {
    if (!buildSpots(state).regions.length) return 'You rule no region.';
    if (purse < 2) return 'Building costs 2 ₹ a piece.';
  }
  if (act === 'move') {
    const armies = REGIONS.some((region) => state.armies[region][person.loyalty] > 0 && armyDestinations(state, person.id, region).length);
    const tribes = marked(person, 'nationalism') && REGIONS.some((region) => tribesIn(state, region, person.id) > 0 && armyDestinations(state, person.id, region).length);
    const spies = allCourtCards(state).some((spot) => spot.card.spies.some((spy) => spy.seat === person.id));
    if (!armies && !tribes && !spies) return 'You have no army with a road to cross and no spy.';
  }
  if (act === 'betray') {
    if (purse < 2) return 'Betraying costs 2 ₹.';
    if (!betrayTargets(state).length) return 'None of your spies sits on a card you may betray.';
  }
  if (act === 'battle' && !battleSites(state).length) return 'You have no army or spy facing an enemy piece.';
  return null;
}

export function abilityLabel(card: CourtCard): string {
  return card.ability ? ABILITY_NAME[card.ability] : '';
}

export { isCourt };
