import { createSeededRng, shuffleArray } from '../../hub/random';
import { distinctNames, listNames } from '../../hub/words';
import { RESOURCE_LIST } from './assets';
import { canAnswer, isKnownChoice, managementPoints, questionOf, whyNotAnswer } from './choices';
import {
  BASIC_EVENTS,
  BASIC_LOCATIONS,
  EVERDELL_CARDS,
  EVERDELL_CARD_MAP,
  FOREST_LOCATIONS,
  SPECIAL_EVENTS,
  SPECIAL_EVENT_MAP,
} from './data';
import {
  bagWords,
  cardsWord,
  cityCardAt,
  defOf,
  emptyBag,
  findFreeOccupationCard,
  foolTargets,
  freePlayBlocked,
  goodsWord,
  greenGoods,
  HAND_LIMIT,
  handRoom,
  hasCardInCity,
  isLegalPayment,
  isPairedHarvester,
  nameOf,
  payWays,
  placeBlocked,
  placeCopied,
  placeId,
  placeKey,
  placeName,
  playBlocked,
  pointsWord,
  scoreEverdellGame,
  takersOfGoods,
  totalResources,
  waysToPlay,
  workersComingHome,
} from './rules';
import type {
  BasicEventId,
  CityCard,
  EverdellAction,
  EverdellAnswer,
  EverdellCardDef,
  EverdellLogEntry,
  EverdellPlayer,
  EverdellSeatConfig,
  EverdellState,
  EverdellStep,
  PayPlan,
  PendingChoice,
  PlaceRef,
  ResourceBag,
  Season,
} from './types';

export * from './rules';
export { RESOURCE_LIST };

const NEXT_SEASON: Record<Season, Season> = { winter: 'spring', spring: 'summer', summer: 'autumn', autumn: 'finished', finished: 'finished' };
const WORKERS: Record<Season, number> = { winter: 2, spring: 3, summer: 4, autumn: 6, finished: 6 };
/** Cards that ask for something come after those that bring something. */
const GREEN_ORDER = ['storehouse', 'harvester', 'fairgrounds', 'teacher', 'chip-sweep', 'miner-mole', 'peddler', 'woodcarver', 'monk', 'doctor'];

/** One action: the table it changes, who does it, and what is told about it. */
interface Doing {
  state: EverdellState;
  me: EverdellPlayer;
  said?: EverdellLogEntry;
  drew?: number;
}

// --- Telling -----------------------------------------------------------------

function pushLog(state: EverdellState, playerId: string, playerName: string, text: string, about?: string): EverdellLogEntry {
  const entry = { id: state.nextLogId++, turn: state.turn, playerId, playerName, text, ...(about ? { about } : {}) };
  state.log.push(entry);
  return entry;
}

/** All that one action does is told in one sentence. */
function tell(d: Doing, text: string, about?: string): void {
  if (d.said) d.said.text += `|${text}`;
  else d.said = pushLog(d.state, d.me.id, d.me.name, text, about);
}

const nameTag = (p: EverdellPlayer) => `{${p.id}}`;
const cardNames = (ids: string[]) => listNames(ids.map((id) => `the ${nameOf(id)}`));

// --- Goods and cards ---------------------------------------------------------

function add(bag: ResourceBag, goods: Partial<ResourceBag>, sign = 1): void {
  for (const r of RESOURCE_LIST) bag[r] += sign * (goods[r] ?? 0);
}

function gain(d: Doing, goods: Partial<ResourceBag>, points = 0, where = ''): void {
  add(d.me.resources, goods);
  d.me.vpTokens += points;
  const got = [...RESOURCE_LIST.filter((r) => goods[r]).map((r) => goodsWord(r, goods[r]!)), ...(points ? [pointsWord(points)] : [])];
  if (got.length) tell(d, `got ${listNames(got)}${where}`);
}

/** Cards from the pile. When it runs out, the discarded ones are shuffled. */
function takeCards(state: EverdellState, count: number): string[] {
  const cards: string[] = [];
  while (cards.length < count) {
    if (!state.deck.length) {
      if (!state.discard.length) break;
      state.deck = shuffleArray(state.discard, createSeededRng((state.seed + state.nextLogId * 313 + state.turn * 19) | 0).next);
      state.discard = [];
    }
    cards.push(state.deck.pop()!);
  }
  return cards;
}

function draw(d: Doing, count: number): void {
  const cards = takeCards(d.state, Math.min(count, handRoom(d.me)));
  d.me.hand.push(...cards);
  if (cards.length === count) tell(d, `drew ${cardsWord(count)}`);
  else if (d.drew && cards.length === 0 && !handRoom(d.me)) tell(d, `had no room for ${count === 1 ? 'the extra card' : `the ${cardsWord(count)} more`}`);
  else if (d.drew && !handRoom(d.me)) tell(d, `drew only ${cardsWord(cards.length)} more (the hand is full)`);
  else tell(d, `drew ${cards.length ? `only ${cardsWord(cards.length)}` : 'no card'}${handRoom(d.me) ? '' : ' (the hand is full)'}`);
  d.drew = (d.drew ?? 0) + cards.length;
}

function refillMeadow(state: EverdellState): void {
  for (let i = 0; i < 8; i++) state.meadow[i] ??= takeCards(state, 1)[0] ?? null;
}

const indexOf = (key: string) => Number(key.slice(1));

function takeFromHand(d: Doing, keys: string[]): string[] {
  const at = keys.map(indexOf);
  const cards = at.map((i) => d.me.hand[i]);
  d.me.hand = d.me.hand.filter((_, i) => !at.includes(i));
  return cards;
}

/** New cards come at once. */
function takeFromMeadow(state: EverdellState, keys: string[]): string[] {
  const cards = keys.map((key) => state.meadow[indexOf(key)]!);
  for (const key of keys) state.meadow[indexOf(key)] = null;
  refillMeadow(state);
  return cards;
}

function discardFromHand(d: Doing, keys: string[]): number {
  d.state.discard.push(...takeFromHand(d, keys));
  if (keys.length) tell(d, `discarded ${cardsWord(keys.length)}`);
  return keys.length;
}

/** Without a taker it goes to the discard pile. */
function giveCards(d: Doing, to: EverdellPlayer | undefined, cards: string[]): void {
  const taken = to ? cards.slice(0, handRoom(to)) : [];
  to?.hand.push(...taken);
  d.state.discard.push(...cards.slice(taken.length));
  tell(d, taken.length ? `gave ${nameTag(to!)} ${cardsWord(taken.length)}` : `discarded ${cardsWord(cards.length)}`);
}

/** A card leaves the city. Permanent workers are lost or move into the University; temporary workers wait on Ruins/University/the event until next season. */
function leaveCity(d: Doing, uid: string, onto?: { card?: CityCard; eventId?: string; permanentMoves?: boolean }): CityCard {
  const card = d.me.city.find((c) => c.uid === uid)!;
  d.me.city = d.me.city.filter((c) => c !== card);
  d.state.discard.push(...(card.tucked ?? []));
  const isPermanent = Boolean(defOf(card)?.permanentWorker);
  const staying = isPermanent ? [...card.workers, ...(card.stays ?? [])] : (card.stays ?? []);
  const returning = [...(isPermanent ? [] : card.workers), ...(card.resting ?? [])];
  if (staying.length && onto?.permanentMoves && onto.card) onto.card.stays = [...(onto.card.stays ?? []), ...staying];
  else if (staying.length) d.me.lostWorkers = (d.me.lostWorkers ?? 0) + staying.length;
  if (returning.length) {
    if (onto?.card) onto.card.resting = [...(onto.card.resting ?? []), ...returning];
    else if (onto?.eventId) {
      const before = d.state.eventResting?.[onto.eventId] ?? [];
      d.state.eventResting = { ...d.state.eventResting, [onto.eventId]: [...before, ...returning] };
    } else {
      for (const id of returning) {
        const owner = d.state.players.find((p) => p.id === id);
        if (owner && owner.season !== 'finished') owner.availableWorkers += 1;
      }
    }
  }
  return card;
}

// --- Steps -------------------------------------------------------------------

/** Happens next, before everything that waits already. */
const next = (d: Doing, ...steps: EverdellStep[]): void => {
  d.state.steps = [...steps, ...(d.state.steps ?? [])];
};

type Asked = PendingChoice extends infer Q ? (Q extends PendingChoice ? Omit<Q, 'playerId'> : never) : never;
const ask = (d: Doing, q: Asked): void => next(d, { playerId: d.me.id, ...q } as PendingChoice);

/** Does what still has to happen, up to the next question or the next player. */
function settle(d: Doing): void {
  const { state } = d;
  while (!state.pending) {
    const step = state.steps?.shift();
    if (!step) return endTurn(state);
    switch (step.kind) {
      case 'green': green(d, step.defId, state.players.find((p) => p.id === step.ownerId)!, step.uid, step.chained); break;
      case 'after-play': afterPlay(d, EVERDELL_CARD_MAP[step.defId]); break;
      case 'draw': draw(d, step.count); break;
      case 'new-season': newSeason(d); break;
      case 'refill-hand':
        if (d.me.hand.length) state.pending = step;
        else draw(d, HAND_LIMIT);
        break;
      case 'cemetery-pile':
        if (state.deck.length && state.discard.length) state.pending = step;
        else reveal(d, state.deck.length ? 'deck' : 'discard');
        break;
      default:
        if (!isKnownChoice(step)) break;
        // Cards that were turned over are shown, even if none of them can be played.
        if (step.kind === 'free-play-revealed' || canAnswer(questionOf(state, step))) state.pending = step;
    }
  }
}

function endTurn(state: EverdellState): void {
  const { players, activePlayerIndex: before } = state;
  if (players.every((p) => p.season === 'finished')) return finish(state);
  for (let i = 1; i <= players.length; i++) {
    const index = (before + i) % players.length;
    if (players[index].season === 'finished') continue;
    if (index <= before) state.turn += 1;
    state.activePlayerIndex = index;
    return;
  }
}

function finish(state: EverdellState): void {
  state.phase = 'finished';
  const scores = scoreEverdellGame(state);
  const best = (list: typeof scores, by: 'total' | 'eventsCount' | 'leftoverResources') => {
    const top = Math.max(...list.map((s) => s[by]));
    return list.filter((s) => s[by] === top);
  };
  state.scores = scores;
  state.winners = best(best(best(scores, 'total'), 'eventsCount'), 'leftoverResources').map((s) => s.playerId);
  const text = `${listNames(state.winners.map((id) => `{${id}}`))} won with ${pointsWord(Math.max(...scores.map((s) => s.total)))}`;
  state.lastEvent = { id: state.nextEventId++, kind: 'game-over', title: 'The year is over', summary: text };
  pushLog(state, 'system', '', `The year is over. ${text}`);
}

// --- Green cards and seasons -------------------------------------------------

/** One green card works. Its text talks about the city of `owner`. */
function green(d: Doing, defId: string, owner: EverdellPlayer, uid?: string, chained?: boolean): void {
  const { me, state } = d;
  const goods = greenGoods(owner, defId);
  if (goods) return gain(d, goods);
  switch (defId) {
    case 'harvester':
      if (isPairedHarvester(owner, uid)) ask(d, { kind: 'choose-any-resource', by: defId, remaining: 1 });
      return;
    case 'storehouse':
      return ask(d, {
        kind: 'one-of', by: defId, onUid: uid,
        options: [{ resource: 'twig', count: 3 }, { resource: 'resin', count: 2 }, { resource: 'pebble', count: 1 }, { resource: 'berry', count: 2 }],
      });
    case 'fairgrounds': return draw(d, 2);
    case 'teacher': {
      const cards = takeCards(state, Math.min(2, handRoom(me)));
      if (cards.length === 2) return ask(d, { kind: 'teacher', by: defId, cards });
      me.hand.push(...cards);
      return tell(d, cards.length ? 'drew only 1 card (the hand is full)' : 'drew no card (the hand is full)');
    }
    case 'peddler': return ask(d, { kind: 'swap-goods', by: defId });
    case 'woodcarver': return ask(d, { kind: 'spend-for-vp', by: defId, resource: 'twig', maxAmount: 3, vpPerUnit: 1 });
    case 'doctor': return ask(d, { kind: 'spend-for-vp', by: defId, resource: 'berry', maxAmount: 3, vpPerUnit: 1 });
    case 'monk': return ask(d, { kind: 'spend-for-vp', by: defId, resource: 'berry', maxAmount: 2, vpPerUnit: 2, giveToOpponent: true });
    case 'chip-sweep': return ask(d, { kind: 'copy-green', by: defId, ownerId: owner.id, excludeUid: uid, excludeDefId: defId, chained });
    case 'miner-mole': return ask(d, { kind: 'copy-green', by: defId, ownerId: 'any', exceptId: owner === me ? undefined : owner.id, excludeDefId: defId, chained });
  }
}

/** Every green card works. Returns what came in at once. */
function production(d: Doing): string {
  const { me } = d;
  const goods = emptyBag();
  const others: { defId: string; uid: string }[] = [];
  for (const { defId, uid } of me.city) {
    if (EVERDELL_CARD_MAP[defId]?.category !== 'green') continue;
    const simple = greenGoods(me, defId);
    if (simple) add(goods, simple);
    else others.push({ defId, uid });
  }
  gain(d, goods, 0, ' from the green cards');
  others.sort((a, b) => GREEN_ORDER.indexOf(a.defId) - GREEN_ORDER.indexOf(b.defId));
  next(d, ...others.map((c): EverdellStep => ({ kind: 'green', playerId: me.id, ownerId: me.id, ...c })));
  return bagWords(goods);
}

function newSeason(d: Doing): void {
  const { state, me } = d;
  const others = (ids: string[]) => ids.filter((id) => id !== me.id);
  for (const places of [state.basicWorkers, state.forestWorkers]) {
    for (const id of Object.keys(places)) places[id] = others(places[id]);
  }
  for (const card of state.players.flatMap((p) => p.city)) {
    if (!defOf(card)?.permanentWorker) card.workers = others(card.workers);
    if (card.resting?.length) card.resting = others(card.resting);
  }
  for (const id of Object.keys(state.eventWorkers ?? {})) if (state.eventWorkers![id] === me.id) delete state.eventWorkers![id];
  for (const id of Object.keys(state.eventResting ?? {})) {
    const left = others(state.eventResting![id]);
    if (left.length) state.eventResting![id] = left;
    else delete state.eventResting![id];
  }
  state.newest = null;

  const more = WORKERS[NEXT_SEASON[me.season]] - WORKERS[me.season];
  me.season = NEXT_SEASON[me.season];
  me.totalWorkers = WORKERS[me.season];
  me.availableWorkers = workersComingHome(state, me, me.totalWorkers);
  tell(d, `started ${me.season}`);
  const got = [`${more} more ${more === 1 ? 'worker' : 'workers'}.`];
  if (me.season === 'summer') {
    const room = Math.min(2, handRoom(me));
    got.push(room ? `Up to ${cardsWord(room)} from the Meadow.` : 'No cards from the Meadow: the hand is full.');
    ask(d, { kind: 'summer-meadow', remaining: 2 });
  } else {
    const paid = production(d);
    if (paid) got.push(`${paid} from the green cards.`);
    if (me.season === 'autumn') got.push('And the Journey is open.');
  }
  state.lastEvent = { id: state.nextEventId++, kind: 'season', title: `${me.season[0].toUpperCase()}${me.season.slice(1)}`, summary: got.join(' '), image: SEASON_IMAGE, playerId: me.id };
}
const SEASON_IMAGE = '/assets/everdell/ever-tree-meeples.webp';

function prepareSeason(d: Doing): void {
  const { me } = d;
  if (me.season === 'autumn') {
    // Whoever has finished leaves the workers where they are.
    me.season = 'finished';
    me.availableWorkers = 0;
    return tell(d, 'finished the year');
  }
  if (me.availableWorkers > 0) throw new Error('First place all your workers.');
  next(d, { kind: 'new-season', playerId: me.id });
  if (me.city.some((c) => c.defId === 'clock-tower' && c.vpTokens > 0)) ask(d, { kind: 'copy-place', by: 'clock-tower', source: 'clock-tower' });
}

// --- Workers -----------------------------------------------------------------

function placeWorker(d: Doing, place: PlaceRef, movedFrom?: string): void {
  const { state, me } = d;
  const why = placeBlocked(state, me, place);
  if (why) throw new Error(why);
  me.availableWorkers -= 1;
  state.newest = { at: placeKey(place), from: movedFrom ?? `home:${me.id}` };
  const went = movedFrom ? 'moved a worker' : 'sent a worker';
  switch (place.zone) {
    case 'basic':
      state.basicWorkers[place.id] = [...(state.basicWorkers[place.id] ?? []), me.id];
      tell(d, `${went} to ${placeName(state, place)}`, place.id);
      return useBasic(d, place.id);
    case 'forest':
      state.forestWorkers[place.id] = [...(state.forestWorkers[place.id] ?? []), me.id];
      tell(d, `${went} to ${placeName(state, place)}`, place.id);
      return useForest(d, place.id);
    case 'journey': {
      const points = Number(place.id);
      state.journeyWorkers[points] = [...(state.journeyWorkers[points] ?? []), me.id];
      me.journeySlots.push(points);
      tell(d, `${went} on a Journey for ${pointsWord(points)}`);
      return ask(d, { kind: 'journey-discard', targetVp: points, remaining: points });
    }
    case 'event':
      state.eventWorkers = { ...state.eventWorkers, [place.id]: me.id };
      return reachEvent(d, place.id);
    case 'city': {
      const { owner, card } = cityCardAt(state, place)!;
      card.workers.push(me.id);
      if (owner !== me) owner.vpTokens += 1;
      tell(d, `${went} to ${owner === me ? placeName(state, place) : `{${owner.id}'s} ${nameOf(card.defId)} (1 point for ${nameTag(owner)})`}`, card.defId);
      return useRedCard(d, card);
    }
  }
}

function useBasic(d: Doing, id: string): void {
  const { reward: { cards, vp, ...goods }, haven } = BASIC_LOCATIONS.find((l) => l.id === id)!;
  if (haven) return ask(d, { kind: 'haven-discard', by: id, discarded: 0 });
  gain(d, goods, vp);
  if (cards) draw(d, cards);
}

function useForest(d: Doing, id: string): void {
  switch (id) {
    case 'f-15000': draw(d, 2); return ask(d, { kind: 'choose-any-resource', by: id, remaining: 1 });
    case 'f-15001': return gain(d, { resin: 2, twig: 1 });
    case 'f-15002': gain(d, { berry: 2 }); return draw(d, 1);
    case 'f-15003': return ask(d, { kind: 'choose-any-resource', by: id, remaining: 2 });
    case 'f-15004': return ask(d, { kind: 'summer-meadow', by: id, remaining: 2 });
    case 'f-15005': next(d, { kind: 'draw', playerId: d.me.id, count: 1 }); return ask(d, { kind: 'copy-place', by: id, source: 'forest' });
    case 'f-15006': return gain(d, { berry: 3 });
    case 'f-15007': return ask(d, { kind: 'discard-draw', by: id, maxDiscard: HAND_LIMIT, drawPer: 2 });
    case 'f-15008': return ask(d, { kind: 'discard-for-any', by: id, maxDiscard: 3 });
    case 'f-15009': return gain(d, { twig: 1, resin: 1, berry: 1 });
    case 'f-15010': gain(d, { pebble: 1 }); return draw(d, 3);
  }
}

function useRedCard(d: Doing, card: CityCard): void {
  const by = card.defId;
  switch (by) {
    case 'storehouse': {
      const goods = card.resources;
      card.resources = emptyBag();
      return gain(d, goods);
    }
    case 'chapel':
      card.vpTokens += 1;
      tell(d, 'put 1 point on it');
      return draw(d, 2 * card.vpTokens);
    case 'inn': return ask(d, { kind: 'play-offer', by, source: 'inn', off: 3 });
    case 'queen': return ask(d, { kind: 'play-offer', by, source: 'queen', off: 0 });
    case 'post-office': ask(d, { kind: 'refill-hand', by }); return ask(d, { kind: 'gift-cards', by });
    case 'lookout': return ask(d, { kind: 'copy-place', by, source: 'lookout' });
    case 'monastery': return ask(d, { kind: 'monastery', by });
    case 'cemetery': return ask(d, { kind: 'cemetery-pile', by });
    case 'university': return ask(d, { kind: 'university', by, excludeUid: card.uid });
  }
}

function reveal(d: Doing, pile: 'deck' | 'discard'): void {
  const cards = pile === 'deck' ? takeCards(d.state, 4) : d.state.discard.splice(-4);
  tell(d, `turned over ${cardsWord(cards.length)}`);
  ask(d, { kind: 'free-play-revealed', by: 'cemetery', cards, maxCost: 99, source: 'cemetery' });
}

/** Takes one of the player's workers off a place, for the Ranger and for "A Well Run City". */
function takeWorker(d: Doing, place: PlaceRef): void {
  const { state, me } = d;
  const without = (ids: string[]) => ids.filter((_, i) => i !== ids.indexOf(me.id));
  if (place.zone === 'basic') state.basicWorkers[place.id] = without(state.basicWorkers[place.id]);
  if (place.zone === 'forest') state.forestWorkers[place.id] = without(state.forestWorkers[place.id]);
  if (place.zone === 'event') delete state.eventWorkers![place.id];
  const card = cityCardAt(state, place)?.card;
  if (card) card.workers = without(card.workers);
  me.availableWorkers += 1;
}

// --- Events ------------------------------------------------------------------

/** Points for what was laid on an event. */
function layOn(d: Doing, id: string, points: number): void {
  d.me.eventPoints = { ...d.me.eventPoints, [id]: (d.me.eventPoints?.[id] ?? 0) + points };
}

function reachEvent(d: Doing, id: string): void {
  const { state, me } = d;
  const basic = BASIC_EVENTS.find((e) => e.id === id);
  const { name, image } = basic ?? SPECIAL_EVENT_MAP[id];
  tell(d, `reached the event “${name}”${basic ? ` for ${pointsWord(basic.vp)}` : ''}`, id);
  state.lastEvent = {
    id: state.nextEventId++, kind: 'event', title: name, image, playerId: me.id,
    summary: basic ? `${basic.requires}: ${pointsWord(basic.vp)}.` : SPECIAL_EVENT_MAP[id].text,
  };
  if (basic) {
    state.basicEventOwners[id as BasicEventId] = me.id;
    me.achievedBasicEvents.push(id as BasicEventId);
    return;
  }
  state.specialEventOwners[id] = me.id;
  me.achievedSpecialEvents.push(id);
  switch (id) {
    case 'e-14901': production(d); return;
    case 'e-14906': {
      const count = me.city.find((c) => c.defId === 'chapel')!.vpTokens;
      if (!count) return;
      draw(d, count);
      return ask(d, { kind: 'choose-any-resource', by: id, remaining: count });
    }
    case 'e-14910': return ask(d, { kind: 'bring-back', by: id });
    case 'e-14911':
      me.resources.berry -= 2;
      tell(d, 'paid 2 berries');
      return ask(d, { kind: 'croak-wart', by: id });
  }
  const question: Record<string, Asked> = {
    'e-14903': { kind: 'spend-for-vp', resource: 'twig', maxAmount: 3, vpPerUnit: 2 },
    'e-14907': { kind: 'thieves' },
    'e-14908': { kind: 'marketing', left: 3 },
    'e-14909': { kind: 'scrolls', cards: [] },
    'e-14912': { kind: 'management' },
    'e-14913': { kind: 'spend-for-vp', resource: 'berry', maxAmount: 3, vpPerUnit: 2 },
    'e-14914': { kind: 'scholars' },
  };
  const asked = question[id];
  if (!asked) return;
  layOn(d, id, 0);
  if (asked.kind === 'scrolls') asked.cards = takeCards(state, 5);
  ask(d, { ...asked, by: id } as Asked);
}

// --- Playing cards -----------------------------------------------------------

const samePlan = (a: PayPlan, b: PayPlan): boolean =>
  !a.payOccupied === !b.payOccupied && a.sacrificeUid === b.sacrificeUid && a.prisonerUid === b.prisonerUid &&
  a.judgeSwap?.give === b.judgeSwap?.give && a.judgeSwap?.for === b.judgeSwap?.for;

/** Pays, and says how. */
function payFor(d: Doing, def: EverdellCardDef, plan: PayPlan, offer?: number): { paid: ResourceBag; how: string } {
  const { me, state } = d;
  const way = payWays(me, def, offer).find((w) => samePlan(w.plan, plan));
  if (!way) throw new Error(waysToPlay(state, me, def, offer).reason ?? 'You cannot pay for it like that.');
  const paid = plan.pay ?? way.pay;
  if (!isLegalPayment(me.resources, way.cost, way.off, paid)) throw new Error('That is not the right price.');
  add(me.resources, paid, -1);
  const price = totalResources(paid) ? ` for ${bagWords(paid)}` : ' for free';
  switch (way.via) {
    case 'free':
      findFreeOccupationCard(me, def)!.occupied = true;
      return { paid, how: `${price} thanks to the ${nameOf(way.helper!)}` };
    case 'judge': return { paid, how: `${price} thanks to the Judge` };
    case 'dungeon': {
      const dungeon = me.city.find((c) => c.defId === 'dungeon')!;
      const prisoner = leaveCity(d, plan.prisonerUid!);
      dungeon.tuckedCount += 1;
      dungeon.tucked = [...(dungeon.tucked ?? []), prisoner.defId];
      return { paid, how: `${price} (the ${nameOf(prisoner.defId)} went into the Dungeon)` };
    }
    case 'crane': case 'innkeeper':
      state.discard.push(leaveCity(d, plan.sacrificeUid!).defId);
      return { paid, how: `${price} (the ${nameOf(way.via)} left the city)` };
    default: return { paid, how: price };
  }
}

/** The card comes into play. `offer`: what is taken off its price, or that it is free. */
function play(d: Doing, defId: string, from: string, plan: PayPlan, offer?: number | 'free'): void {
  const { state, me } = d;
  const def = EVERDELL_CARD_MAP[defId];
  const why = offer === 'free' ? freePlayBlocked(state, me, def) : playBlocked(state, me, def);
  if (why) throw new Error(why);
  const chosen = state.players.find((p) => p.id === plan.targetOpponentId);
  const { paid, how } = offer === 'free' ? { paid: emptyBag(), how: ' for free' } : payFor(d, def, plan, offer);
  const card: CityCard = {
    uid: `c${state.nextUid++}`, defId, occupied: false, resources: emptyBag(),
    vpTokens: defId === 'clock-tower' ? 3 : 0, tuckedCount: 0, workers: [],
  };
  if (defId !== 'ruins') state.newest = { at: `card:${card.uid}`, from };
  next(d, { kind: 'after-play', playerId: me.id, defId });

  if (defId === 'fool') {
    if (!chosen || !foolTargets(state, me.id).includes(chosen)) throw new Error('Choose who gets the Fool.');
    chosen.city.push(card);
    tell(d, `sent the Fool into {${chosen.id}'s} city${how}`, defId);
    return tell(d, `cost ${nameTag(chosen)} 2 points`);
  }
  if (defId === 'ruins') {
    tell(d, `played the ${def.name}${how}`, defId);
    return ask(d, { kind: 'ruins-target', by: defId, excludeUid: card.uid, from });
  }
  me.city.push(card);
  tell(d, `played the ${def.name}${how}`, defId);
  if (def.category === 'green') return green(d, defId, me, card.uid);
  switch (defId) {
    case 'wanderer': return draw(d, 3);
    case 'shepherd': {
      const takers = takersOfGoods(state, me.id);
      const taker = takers.length === 1 ? takers[0] : takers.find((p) => p === chosen);
      if (totalResources(paid) && takers.length) {
        if (!taker) throw new Error('Choose who gets the berries.');
        add(taker.resources, paid);
        tell(d, `paid ${totalResources(paid) === 1 ? 'it' : 'them'} to ${nameTag(taker)}`);
      }
      return gain(d, { berry: 3 }, me.city.find((c) => c.defId === 'chapel')?.vpTokens ?? 0);
    }
    case 'undertaker': return ask(d, { kind: 'undertaker', by: defId });
    case 'ranger': return ask(d, { kind: 'ranger-move', by: defId });
    case 'bard': return ask(d, { kind: 'discard-for-vp', by: defId, maxAmount: 5 });
    case 'postal-pigeon': return ask(d, { kind: 'free-play-revealed', by: defId, cards: takeCards(state, 2), maxCost: 3, source: 'postal' });
  }
}

/** Plays the card with this key, from the hand or from the Meadow. */
function playFrom(d: Doing, key: string, plan: PayPlan, offer?: number | 'free'): void {
  if (key[0] === 'h') play(d, takeFromHand(d, [key])[0], 'hand', plan, offer);
  else play(d, takeFromMeadow(d.state, [key])[0], `meadow:${indexOf(key)}`, plan, offer);
}

/** "The played card and its effects resolve first, before any triggered events." */
function afterPlay(d: Doing, def: EverdellCardDef): void {
  const has = (id: string) => id !== def.id && hasCardInCity(d.me, id);
  if (def.kind === 'critter' && has('shopkeeper')) gain(d, { berry: 1 }, 0, ' from the Shopkeeper');
  if (has('historian')) draw(d, 1);
  if (def.kind === 'construction' && has('courthouse')) {
    ask(d, { kind: 'one-of', by: 'courthouse', options: [{ resource: 'twig', count: 1 }, { resource: 'resin', count: 1 }, { resource: 'pebble', count: 1 }] });
  }
}

// --- Answers -----------------------------------------------------------------

/** The answer has been checked against the question. An empty one takes nothing. */
function answer(d: Doing, q: PendingChoice, a: EverdellAnswer): void {
  const { state, me } = d;
  const keys = a.cards ?? [];
  const goods = a.goods ?? emptyBag();
  const count = totalResources(goods);
  const to = state.players.find((p) => p.id === a.to);
  /** Goods leave the player: to somebody, or to the supply. */
  const give = (what: ResourceBag, price: string) => {
    add(me.resources, what, -1);
    if (to) add(to.resources, what);
    tell(d, `${to ? `gave ${nameTag(to)}` : 'gave back'} ${bagWords(what)}${price}`);
  };

  switch (q.kind) {
    case 'choose-any-resource': return gain(d, goods);
    case 'one-of': {
      const { resource, count: n } = q.options.find((o) => o.resource === a.resource)!;
      const store = me.city.find((c) => c.uid === q.onUid);
      if (!store) return gain(d, { [resource]: n });
      store.resources[resource] += n;
      return tell(d, `put ${goodsWord(resource, n)} on the Storehouse`, 'storehouse');
    }
    case 'summer-meadow': {
      if (!keys.length) return;
      const cards = takeFromMeadow(state, keys);
      me.hand.push(...cards);
      tell(d, `took ${cardNames(cards)} from the Meadow`, cards[0]);
      if (q.by === 'f-15004') ask(d, { kind: 'play-offer', by: q.by, source: 'forest', off: 1, cards });
      return;
    }
    case 'haven-discard': {
      const got = Math.floor((q.discarded + discardFromHand(d, keys)) / 2);
      if (got) ask(d, { kind: 'choose-any-resource', by: 'haven', remaining: got });
      return;
    }
    case 'journey-discard': discardFromHand(d, keys); return;
    case 'discard-draw': {
      const n = discardFromHand(d, keys);
      if (n) draw(d, Math.min(n * q.drawPer, handRoom(me)));
      return;
    }
    case 'discard-for-any': {
      const n = discardFromHand(d, keys);
      if (n) ask(d, { kind: 'choose-any-resource', by: q.by, remaining: n });
      return;
    }
    case 'discard-for-vp': return gain(d, {}, discardFromHand(d, keys));
    case 'scholars': {
      const n = takeFromHand(d, keys).length;
      layOn(d, q.by!, 2 * n);
      if (n) tell(d, `laid down ${n} ${n === 1 ? 'animal' : 'animals'} for ${pointsWord(2 * n)}`);
      return;
    }
    case 'gift-cards': return giveCards(d, to, takeFromHand(d, keys));
    case 'refill-hand':
      discardFromHand(d, keys);
      if (handRoom(me)) draw(d, handRoom(me));
      return;
    case 'teacher': {
      const kept = Number(keys[0]);
      me.hand.push(q.cards[kept]);
      tell(d, 'drew 1 card');
      return giveCards(d, to, q.cards.filter((_, i) => i !== kept));
    }
    case 'scrolls': {
      me.hand.push(...keys.map((key) => q.cards[Number(key)]));
      const left = q.cards.length - keys.length;
      layOn(d, q.by!, left);
      return tell(d, `took ${keys.length ? cardsWord(keys.length) : 'no card'} and left ${left} for ${pointsWord(left)}`);
    }
    case 'undertaker': {
      const cards = takeFromMeadow(state, keys);
      state.discard.push(...cards);
      tell(d, `discarded ${cardNames(cards)} from the Meadow`);
      return ask(d, { kind: 'summer-meadow', by: q.by, remaining: 1 });
    }
    case 'cemetery-pile': return reveal(d, a.pile!);
    case 'free-play-revealed': {
      const at = keys.length ? Number(keys[0]) : -1;
      state.discard.push(...q.cards.filter((_, i) => i !== at));
      if (at >= 0) play(d, q.cards[at], 'deck', a.plan ?? {}, 'free');
      return;
    }
    case 'play-offer': {
      if (!keys.length) return;
      return playFrom(d, keys[0], a.plan ?? {}, q.source === 'queen' ? 'free' : q.off);
    }
    case 'ruins-target': {
      const existing = me.city.find((c) => c.uid === q.excludeUid);
      const ruins: CityCard = existing ?? { uid: q.excludeUid ?? `c${state.nextUid++}`, defId: 'ruins', occupied: false, resources: emptyBag(), vpTokens: 0, tuckedCount: 0, workers: [] };
      const { defId } = leaveCity(d, keys[0], { card: ruins });
      if (!existing) {
        me.city.push(ruins);
        if (q.from) state.newest = { at: `card:${ruins.uid}`, from: q.from };
      }
      state.discard.push(defId);
      tell(d, `tore down the ${nameOf(defId)}`, defId);
      gain(d, EVERDELL_CARD_MAP[defId].cost);
      return draw(d, 2);
    }
    case 'university': {
      const { defId } = leaveCity(d, keys[0], { card: me.city.find((c) => c.uid === q.excludeUid), permanentMoves: true });
      state.discard.push(defId);
      tell(d, `discarded the ${nameOf(defId)}`, defId);
      gain(d, EVERDELL_CARD_MAP[defId].cost, 1);
      return ask(d, { kind: 'choose-any-resource', by: q.by, remaining: 1 });
    }
    case 'thieves': {
      const cards = keys.map((uid) => leaveCity(d, uid).defId);
      layOn(d, q.by!, 3 * cards.length);
      if (cards.length) tell(d, `laid down ${cardNames(cards)} for ${pointsWord(3 * cards.length)}`);
      return;
    }
    case 'croak-wart': {
      const cards = keys.map((uid) => leaveCity(d, uid, { eventId: q.by }).defId);
      state.discard.push(...cards);
      return tell(d, `discarded ${cardNames(cards)}`);
    }
    case 'copy-green': {
      const owner = state.players.find((p) => p.city.some((c) => c.uid === keys[0]))!;
      const { defId, uid } = owner.city.find((c) => c.uid === keys[0])!;
      tell(d, `used ${owner === me ? 'the' : `{${owner.id}'s}`} ${nameOf(defId)}`, defId);
      return green(d, defId, owner, uid, true);
    }
    case 'copy-place': {
      if (!a.place) return;
      if (q.source === 'clock-tower') {
        me.city.find((c) => c.defId === 'clock-tower' && c.vpTokens > 0)!.vpTokens -= 1;
        tell(d, `paid 1 point from the Clock Tower to use ${placeCopied(state, a.place)} once more`, 'clock-tower');
      } else {
        tell(d, `copied ${placeCopied(state, a.place)}`, placeId(state, a.place));
      }
      return a.place.zone === 'basic' ? useBasic(d, a.place.id) : useForest(d, placeId(state, a.place));
    }
    case 'ranger-move':
      if (!a.from || !a.place) return;
      takeWorker(d, a.from);
      return placeWorker(d, a.place, placeKey(a.from));
    case 'bring-back':
      takeWorker(d, a.place!);
      return tell(d, 'brought a worker home');
    case 'spend-for-vp': {
      const n = a.amount ?? 0;
      if (!n) return;
      const points = n * (q.vpPerUnit ?? 1);
      const what = { ...emptyBag(), [q.resource]: n };
      if (q.giveToOpponent) give(what, ` for ${pointsWord(points)}`);
      else {
        add(me.resources, what, -1);
        tell(d, `${q.by && SPECIAL_EVENT_MAP[q.by] ? 'laid down' : 'paid'} ${bagWords(what)} for ${pointsWord(points)}`, q.by);
      }
      if (q.by && SPECIAL_EVENT_MAP[q.by]) layOn(d, q.by, points);
      else me.vpTokens += points;
      return;
    }
    case 'swap-goods':
      if (!count) return;
      give(goods, '');
      return ask(d, { kind: 'choose-any-resource', by: q.by, remaining: count });
    case 'monastery':
      give(goods, ' for 4 points');
      me.vpTokens += 4;
      return;
    case 'marketing':
      if (!count) return;
      give(goods, ` for ${pointsWord(2 * count)}`);
      layOn(d, q.by!, 2 * count);
      if (q.left > count) ask(d, { ...q, left: q.left - count });
      return;
    case 'management':
      if (!count) return;
      add(me.resources, goods, -1);
      layOn(d, q.by!, managementPoints(goods));
      return tell(d, `laid down ${bagWords(goods)} for ${pointsWord(managementPoints(goods))}`);
  }
}

// --- The game ----------------------------------------------------------------

export function createEverdellGame(seats: EverdellSeatConfig[], seed: number): EverdellState {
  if (seats.length < 2 || seats.length > 4) {
    throw new Error('Everdell supports 2–4 players.');
  }
  const rng = createSeededRng(seed).next;
  let deck: string[] = [];
  for (const def of EVERDELL_CARDS) {
    for (let i = 0; i < def.count; i++) deck.push(def.id);
  }
  deck = shuffleArray(deck, rng);

  const forestCount = seats.length === 2 ? 3 : 4;
  const forestIds = shuffleArray(FOREST_LOCATIONS.map((f) => f.id), rng).slice(0, forestCount);
  const specialEventIds = shuffleArray(SPECIAL_EVENTS.map((e) => e.id), rng).slice(0, 4);

  // Deal 5, 6, 7, 8 starting cards in turn order
  const players: EverdellPlayer[] = seats.map((s, idx) => {
    const handCount = 5 + idx;
    const hand = deck.splice(deck.length - handCount, handCount);
    return {
      id: s.id,
      name: s.name,
      color: s.color,
      clan: s.clan,
      isAi: s.isAi,
      aiDifficulty: s.aiDifficulty,
      season: 'winter',
      resources: emptyBag(),
      vpTokens: 0,
      availableWorkers: 2,
      totalWorkers: 2,
      hand,
      city: [],
      achievedBasicEvents: [],
      achievedSpecialEvents: [],
      journeySlots: [],
    };
  });

  const state: EverdellState = {
    seed,
    nextUid: 1,
    nextLogId: 1,
    nextEventId: 1,
    players,
    activePlayerIndex: 0,
    turn: 1,
    deck,
    discard: [],
    meadow: Array<string | null>(8).fill(null),
    forestIds,
    forestWorkers: Object.fromEntries(forestIds.map((id) => [id, []])),
    basicWorkers: Object.fromEntries(BASIC_LOCATIONS.map((b) => [b.id, []])),
    specialEventIds,
    specialEventOwners: {},
    basicEventOwners: { harvest: null, monument: null, tour: null, cartographers: null },
    journeyWorkers: { 2: [], 3: [], 4: [], 5: [] },
    pending: null,
    phase: 'playing',
    scores: null,
    winners: [],
    log: [],
    lastEvent: null,
  };
  refillMeadow(state);
  pushLog(state, 'system', '', `The cards are dealt. The first turn is for ${nameTag(players[0])}`);
  return state;
}

export function applyEverdellAction(prev: EverdellState, action: EverdellAction): EverdellState {
  if (prev.phase !== 'playing') throw new Error('The game is over.');
  const state: EverdellState = JSON.parse(JSON.stringify(prev));

  if (action.type === 'stand-in') {
    const seat = state.players.find((p) => p.id === action.playerId);
    if (!seat || seat.isAi === action.on || (seat.isAi && !seat.standIn)) return prev;
    seat.isAi = action.on;
    seat.standIn = action.on || undefined;
    pushLog(state, 'system', '', action.on ? `The computer plays for ${nameTag(seat)} now` : `${nameTag(seat)} took over again`);
    return state;
  }

  if (action.type === 'take-over') {
    const seat = state.players.find((p) => p.id === action.playerId);
    if (!seat?.isAi) return prev;
    const before = seat.name;
    seat.name = distinctNames([...state.players.filter((p) => p !== seat).map((p) => p.name), action.name.trim() || before]).pop()!;
    seat.isAi = false;
    seat.standIn = undefined;
    pushLog(state, 'system', '', `${nameTag(seat)} took over from ${before}`);
    return state;
  }

  if (state.pending && !isKnownChoice(state.pending)) state.pending = null;
  const asked = state.pending;
  const d: Doing = { state, me: state.players.find((p) => p.id === asked?.playerId) ?? state.players[state.activePlayerIndex] };
  if (asked) {
    if (action.type !== 'answer') throw new Error('Answer the question first.');
    const why = whyNotAnswer(questionOf(state, asked), action);
    if (why) throw new Error(why);
    state.pending = null;
    answer(d, asked, action);
  } else if (action.type === 'place') {
    if (d.me.availableWorkers < 1) throw new Error('All your workers are placed.');
    placeWorker(d, action.place);
  } else if (action.type === 'play-card') {
    const { source, index } = action;
    if (!EVERDELL_CARD_MAP[(source === 'hand' ? d.me.hand : state.meadow)[index] ?? '']) throw new Error('There is no card.');
    playFrom(d, `${source[0]}${index}`, action);
  } else if (action.type === 'prepare-season') {
    prepareSeason(d);
  } else {
    throw new Error('There is no question to answer.');
  }
  settle(d);
  return state;
}
