import { listNames } from '../../hub/words';
import { RESOURCE_LIST } from './assets';
import {
  BASIC_EVENTS,
  BASIC_LOCATIONS,
  EVERDELL_CARD_MAP,
  FOREST_LOC_MAP,
  JOURNEY_SLOTS,
  SPECIAL_EVENT_MAP,
} from './data';
import type {
  CardCategory,
  CityCard,
  EverdellCardDef,
  EverdellPlayer,
  EverdellScoreBreakdown,
  EverdellState,
  PayPlan,
  PlaceRef,
  Resource,
  ResourceBag,
} from './types';

export const HAND_LIMIT = 8;
export const CITY_LIMIT = 15;

// --- Words -------------------------------------------------------------------

const MANY: Record<Resource, string> = { twig: 'twigs', resin: 'resin', pebble: 'pebbles', berry: 'berries' };
const COLOR_WORD: Record<CardCategory, string> = { tan: 'brown', green: 'green', red: 'red', blue: 'blue', purple: 'purple' };

export const goodsWord = (r: Resource, n: number): string => `${n} ${n === 1 ? r : MANY[r]}`;
export const pointsWord = (n: number): string => `${n} ${Math.abs(n) === 1 ? 'point' : 'points'}`;
export const cardsWord = (n: number): string => `${n} ${n === 1 ? 'card' : 'cards'}`;
export const anyWord = (n: number): string => `${n} ${n === 1 ? 'resource' : 'resources'} of your choice`;
export const bagWords = (bag: Partial<ResourceBag>): string =>
  listNames(RESOURCE_LIST.filter((r) => bag[r]).map((r) => goodsWord(r, bag[r]!)));

/** The name of a card, a forest place, an event or a place in the valley. */
export const nameOf = (id: string): string =>
  (EVERDELL_CARD_MAP[id] ?? SPECIAL_EVENT_MAP[id] ?? BASIC_EVENTS.find((e) => e.id === id) ?? FOREST_LOC_MAP[id])?.name ??
  BASIC_LOCATIONS.find((l) => l.id === id)?.label ??
  id;

// --- Resources ---------------------------------------------------------------

export const emptyBag = (): ResourceBag => ({ twig: 0, resin: 0, pebble: 0, berry: 0 });
export const totalResources = (bag: ResourceBag): number => bag.twig + bag.resin + bag.pebble + bag.berry;

/** What a player lacks for this price. */
export function missingFor(bag: ResourceBag, cost: ResourceBag): ResourceBag {
  const out = emptyBag();
  for (const r of RESOURCE_LIST) out[r] = Math.max(0, cost[r] - bag[r]);
  return out;
}

export const canAfford = (bag: ResourceBag, cost: ResourceBag, off = 0): boolean =>
  totalResources(missingFor(bag, cost)) <= off;

/** What to pay when `off` of the price is waived: first what is missing goes, then the rarest. */
export function suggestPayment(bag: ResourceBag, cost: ResourceBag, off: number): ResourceBag {
  const pay = emptyBag();
  for (const r of RESOURCE_LIST) pay[r] = Math.min(cost[r], bag[r]);
  let left = off - totalResources(missingFor(bag, cost));
  for (const r of ['pebble', 'resin', 'berry', 'twig'] as const) {
    const kept = Math.min(pay[r], Math.max(0, left));
    pay[r] -= kept;
    left -= kept;
  }
  return pay;
}

export const isLegalPayment = (bag: ResourceBag, cost: ResourceBag, off: number, pay: ResourceBag): boolean =>
  RESOURCE_LIST.every((r) => Number.isInteger(pay[r]) && pay[r] >= 0 && pay[r] <= cost[r] && pay[r] <= bag[r]) &&
  totalResources(pay) === Math.max(0, totalResources(cost) - off);

/** Everything that may be paid when `off` of the price is waived, the suggestion first. */
export function paymentsFor(bag: ResourceBag, cost: ResourceBag, off: number): ResourceBag[] {
  const first = suggestPayment(bag, cost, off);
  const all = [first];
  if (!off || !totalResources(first)) return all;
  for (let twig = 0; twig <= cost.twig; twig++) {
    for (let resin = 0; resin <= cost.resin; resin++) {
      for (let pebble = 0; pebble <= cost.pebble; pebble++) {
        const pay = { twig, resin, pebble, berry: totalResources(first) - twig - resin - pebble };
        if (isLegalPayment(bag, cost, off, pay) && RESOURCE_LIST.some((r) => pay[r] !== first[r])) all.push(pay);
      }
    }
  }
  return all;
}

// --- Cities ------------------------------------------------------------------

export const defOf = (card: CityCard): EverdellCardDef | undefined => EVERDELL_CARD_MAP[card.defId];
export const isAnimal = (id: string): boolean => EVERDELL_CARD_MAP[id]?.kind === 'critter';
export const hasCardInCity = (player: EverdellPlayer, defId: string): boolean => player.city.some((c) => c.defId === defId);
export const countOf = (player: EverdellPlayer, category: CardCategory): number =>
  player.city.filter((c) => defOf(c)?.category === category).length;

/** A Harvester and a Gatherer live together. */
export const pairsIn = (city: { defId: string }[]): number =>
  Math.min(city.filter((c) => c.defId === 'harvester').length, city.filter((c) => c.defId === 'gatherer').length);

export const citySpacesUsed = (city: { defId: string }[]): number =>
  city.filter((c) => EVERDELL_CARD_MAP[c.defId] && !EVERDELL_CARD_MAP[c.defId].doesNotTakeSpace).length - pairsIn(city);

/** Is there a space for this card, also once `leaving` has made room? */
export const hasRoom = (player: EverdellPlayer, defId: string, leaving?: string): boolean => {
  const after = citySpacesUsed([...player.city.filter((c) => c.uid !== leaving), { defId }]);
  return after <= CITY_LIMIT || after <= citySpacesUsed(player.city);
};

export const handRoom = (player: EverdellPlayer): number => Math.max(0, HAND_LIMIT - player.hand.length);

/** Workers who never leave this card again. */
const workersForGood = (card: CityCard): string[] =>
  defOf(card)?.permanentWorker ? [...card.workers, ...(card.stays ?? [])] : (card.stays ?? []);
export const workersOn = (card: CityCard): string[] => [...card.workers, ...(card.stays ?? []), ...(card.resting ?? [])];

/** How many of a player's workers will be there again in the next season, out of `total`. */
export const workersComingHome = (state: EverdellState, player: EverdellPlayer, total: number): number =>
  Math.max(0, total - (player.lostWorkers ?? 0) -
    state.players.flatMap((p) => p.city).flatMap(workersForGood).filter((id) => id === player.id).length);

export const workerRoom = (owner: EverdellPlayer, defId: string): number =>
  (defId === 'monastery' && hasCardInCity(owner, 'monk')) || (defId === 'cemetery' && hasCardInCity(owner, 'undertaker')) ? 2 : 1;

/** Animals that may still go into the Dungeon. The Ranger opens the second cell, so he cannot go in there himself. */
function prisonersFor(player: EverdellPlayer): CityCard[] {
  const dungeon = player.city.find((c) => c.defId === 'dungeon');
  if (!dungeon || dungeon.tuckedCount >= (hasCardInCity(player, 'ranger') ? 2 : 1)) return [];
  return player.city.filter((c) => isAnimal(c.defId) && !(dungeon.tuckedCount > 0 && c.defId === 'ranger'));
}

/** The building this animal can move into for free: its own one before the Ever Tree. */
export function findFreeOccupationCard(player: EverdellPlayer, def: EverdellCardDef): CityCard | null {
  if (def.kind !== 'critter') return null;
  const free = player.city.filter((c) => !c.occupied && defOf(c)?.kind === 'construction');
  return free.find((c) => defOf(c)!.pairedWith?.includes(def.id)) ?? free.find((c) => c.defId === 'ever-tree') ?? null;
}

// --- Playing cards -----------------------------------------------------------

/** One way to pay for a card. */
export interface PayWay {
  via: 'free' | 'price' | 'judge' | 'crane' | 'innkeeper' | 'dungeon';
  /** The card in your city that makes it possible. */
  helper?: string;
  /** The animal that goes into the Dungeon. */
  prisoner?: string;
  cost: ResourceBag;
  /** How many of these you may leave out. */
  off: number;
  /** What to pay, unless you choose something else to leave out. */
  pay: ResourceBag;
  plan: PayPlan;
}

/**
 * All ways to pay for a card. `offer`: what the Inn or a forest place takes off the price.
 * No two of these help together: "May not be used with any other card-playing ability."
 */
export function payWays(player: EverdellPlayer, def: EverdellCardDef, offer?: number): PayWay[] {
  const ways: PayWay[] = [];
  const elsewhere = def.id === 'fool' || def.id === 'ruins';
  const add = (via: PayWay['via'], plan: PayPlan, cost: ResourceBag, off: number, helper?: string, prisoner?: string) => {
    if (!elsewhere && !hasRoom(player, def.id, plan.sacrificeUid ?? plan.prisonerUid)) return;
    if (!canAfford(player.resources, cost, off)) return;
    ways.push({ via, helper, prisoner, cost, off, pay: suggestPayment(player.resources, cost, off), plan });
  };
  const home = findFreeOccupationCard(player, def);
  if (home && offer === undefined) add('free', { payOccupied: true }, emptyBag(), 0, home.defId);
  add('price', {}, def.cost, offer ?? 0);
  if (offer !== undefined || totalResources(def.cost) === 0) return ways;

  if (hasCardInCity(player, 'judge')) {
    for (const swap of RESOURCE_LIST) {
      for (const give of RESOURCE_LIST) {
        if (give === swap || def.cost[swap] === 0) continue;
        add('judge', { judgeSwap: { give, for: swap } }, { ...def.cost, [swap]: def.cost[swap] - 1, [give]: def.cost[give] + 1 }, 0, 'judge');
      }
    }
  }
  const helper = def.kind === 'construction' ? 'crane' : 'innkeeper';
  const leaving = player.city.find((c) => c.defId === helper);
  if (leaving) add(helper, { sacrificeUid: leaving.uid }, def.cost, 3, helper);
  const seen = new Set<string>();
  for (const animal of prisonersFor(player)) {
    if (seen.has(animal.defId)) continue;
    seen.add(animal.defId);
    add('dungeon', { prisonerUid: animal.uid }, def.cost, 3, 'dungeon', animal.defId);
  }
  return ways;
}

export const foolTargets = (state: EverdellState, playerId: string): EverdellPlayer[] =>
  state.players.filter((p) => p.id !== playerId && !hasCardInCity(p, 'fool') && hasRoom(p, 'fool'));

export const ruinTargets = (player: EverdellPlayer, excludeUid?: string): CityCard[] =>
  player.city.filter((c) => c.uid !== excludeUid && defOf(c)?.kind === 'construction');

/** Why this card cannot come into play, whatever is paid for it. */
export function playBlocked(state: EverdellState, player: EverdellPlayer, def: EverdellCardDef): string | null {
  if (def.id === 'fool') return foolTargets(state, player.id).length ? null : 'No other city has room for the Fool.';
  if (def.unique && hasCardInCity(player, def.id)) return 'You have it already.';
  if (def.id === 'ruins') return ruinTargets(player).length ? null : 'You need a building that can be torn down.';
  return null;
}
const FULL_CITY = `Your city is full (${CITY_LIMIT} of ${CITY_LIMIT}).`;

/** Can it come into play for free? Null, or the reason why not. */
export const freePlayBlocked = (state: EverdellState, player: EverdellPlayer, def: EverdellCardDef): string | null =>
  playBlocked(state, player, def) ?? (['fool', 'ruins'].includes(def.id) || hasRoom(player, def.id) ? null : FULL_CITY);

export function waysToPlay(state: EverdellState, player: EverdellPlayer, def: EverdellCardDef, offer?: number): { ways: PayWay[]; reason?: string } {
  const blocked = playBlocked(state, player, def);
  if (blocked) return { ways: [], reason: blocked };
  const ways = payWays(player, def, offer);
  if (ways.length) return { ways };
  if (freePlayBlocked(state, player, def)) return { ways, reason: FULL_CITY };
  return { ways, reason: offer ? 'Too expensive.' : `You still need ${bagWords(missingFor(player.resources, def.cost))}.` };
}

export function canPlayCard(
  state: EverdellState,
  player: EverdellPlayer,
  source: 'hand' | 'meadow',
  index: number
): { ok: boolean; reason?: string; freeVia?: string; ways: PayWay[] } {
  const def = EVERDELL_CARD_MAP[(source === 'hand' ? player.hand : state.meadow)[index] ?? ''];
  if (!def) return { ok: false, reason: 'There is no card.', ways: [] };
  const { ways, reason } = waysToPlay(state, player, def);
  const free = ways.find((w) => w.via === 'free');
  return { ok: ways.length > 0, reason, freeVia: free && nameOf(free.helper!), ways };
}

// --- Giving things to others -------------------------------------------------

/** Who can take resources from you. Whoever has finished gets nothing any more. */
export const takersOfGoods = (state: EverdellState, playerId: string): EverdellPlayer[] =>
  state.players.filter((p) => p.id !== playerId && p.season !== 'finished');

/** Who can take cards: somebody with room for all of them, if there is one. */
export function takersOfCards(state: EverdellState, playerId: string, count: number): EverdellPlayer[] {
  const some = takersOfGoods(state, playerId).filter((p) => handRoom(p) > 0);
  const all = some.filter((p) => handRoom(p) >= count);
  return all.length ? all : some;
}

// --- Places for workers ------------------------------------------------------

export const placeKey = (place: PlaceRef): string => (place.zone === 'city' ? `city:${place.cardUid}` : `${place.zone}:${place.id}`);
export const samePlace = (a: PlaceRef, b: PlaceRef): boolean => placeKey(a) === placeKey(b);

export function cityCardAt(state: EverdellState, place: PlaceRef): { owner: EverdellPlayer; card: CityCard } | null {
  if (place.zone !== 'city') return null;
  const owner = state.players.find((p) => p.id === place.ownerId);
  const card = owner?.city.find((c) => c.uid === place.cardUid);
  return owner && card ? { owner, card } : null;
}

/** What stands there: the id of a card, forest place, event or basic place. */
export const placeId = (state: EverdellState, place: PlaceRef): string =>
  place.zone === 'city' ? (cityCardAt(state, place)?.card.defId ?? '') : place.id;

/** For a sentence like "sent a worker to …". */
export function placeName(state: EverdellState, place: PlaceRef): string {
  switch (place.zone) {
    case 'basic': return place.id === 'haven' ? 'the Haven' : 'the valley';
    case 'forest': return 'the forest';
    case 'journey': return 'the Journey';
    case 'event': return `“${nameOf(place.id)}”`;
    case 'city': return `the ${nameOf(placeId(state, place))}`;
  }
}

/** The same for a card that uses it without a worker. */
export const placeCopied = (state: EverdellState, place: PlaceRef): string =>
  place.zone === 'forest' || (place.zone === 'basic' && place.id !== 'haven') ? `a place in ${placeName(state, place)}` : placeName(state, place);

/** For lists of places. */
export const placeLabel = (state: EverdellState, place: PlaceRef): string =>
  place.zone === 'journey' ? `Journey for ${pointsWord(Number(place.id))}` : nameOf(placeId(state, place));

export const isRedPlace = (defId: string): boolean => EVERDELL_CARD_MAP[defId]?.category === 'red' || defId === 'storehouse';

/** Every place a worker of this player could ever go to, taken or not. */
export function placesFor(state: EverdellState, playerId: string): PlaceRef[] {
  return [
    ...BASIC_LOCATIONS.map((l) => ({ zone: 'basic' as const, id: l.id })),
    ...state.forestIds.map((id) => ({ zone: 'forest' as const, id })),
    ...[...BASIC_EVENTS.map((e) => e.id), ...state.specialEventIds].map((id) => ({ zone: 'event' as const, id })),
    ...state.players.flatMap((p) =>
      p.city
        .filter((c) => (p.id === playerId ? isRedPlace(c.defId) : defOf(c)?.openDestination))
        .map((c) => ({ zone: 'city' as const, ownerId: p.id, cardUid: c.uid }))
    ),
    ...JOURNEY_SLOTS.map((j) => ({ zone: 'journey' as const, id: String(j.vp) })),
  ];
}

export function workersAt(state: EverdellState, place: PlaceRef): string[] {
  switch (place.zone) {
    case 'basic': return state.basicWorkers[place.id] ?? [];
    case 'forest': return state.forestWorkers[place.id] ?? [];
    case 'journey': return state.journeyWorkers[Number(place.id)] ?? [];
    case 'event': return [...(state.eventWorkers?.[place.id] ? [state.eventWorkers[place.id]] : []), ...(state.eventResting?.[place.id] ?? [])];
    case 'city': return workersOn(cityCardAt(state, place)?.card ?? { workers: [] as string[] } as CityCard);
  }
}

/** Where this player's workers stand who can still go somewhere else. */
export const getPlacedWorkerSpots = (state: EverdellState, playerId: string): PlaceRef[] =>
  placesFor(state, playerId).filter((place) => {
    if (place.zone === 'journey') return false;
    const city = cityCardAt(state, place);
    if (city) return !defOf(city.card)?.permanentWorker && city.card.workers.includes(playerId);
    if (place.zone === 'event') return state.eventWorkers?.[place.id] === playerId;
    return workersAt(state, place).includes(playerId);
  });

export const eventOwner = (state: EverdellState, id: string): string | null =>
  state.specialEventOwners[id] ?? (state.basicEventOwners as Record<string, string | null>)[id] ?? null;

/** What the city still needs for an event, in words. Null: nothing. */
export function eventMissing(player: EverdellPlayer, id: string): string | null {
  const basic = BASIC_EVENTS.find((e) => e.id === id);
  if (basic) {
    const { category, count } = basic.needs;
    const has = countOf(player, category);
    return has >= count ? null : `You have ${has} of the ${count} ${COLOR_WORD[category]} cards.`;
  }
  if (id === 'e-14900') {
    const missing = (Object.keys(COLOR_WORD) as CardCategory[])
      .filter((c) => countOf(player, c) < 2)
      .map((c) => `${2 - countOf(player, c)} ${COLOR_WORD[c]}`);
    return missing.length ? `You still need ${listNames(missing)}.` : null;
  }
  const missing = SPECIAL_EVENT_MAP[id]?.needs.filter((c) => !hasCardInCity(player, c)).map((c) => `the ${nameOf(c)}`) ?? [];
  if (id === 'e-14911' && player.resources.berry < 2) missing.push('2 berries');
  return missing.length ? `You still need ${listNames(missing)}.` : null;
}

/** Why nobody of this player can go there now, apart from having no worker left. Null: it is possible. */
export function placeBlocked(state: EverdellState, player: EverdellPlayer, place: PlaceRef): string | null {
  const there = workersAt(state, place);
  const name = (id: string) => (id === player.id ? 'You are' : `${state.players.find((p) => p.id === id)?.name ?? 'Somebody'} is`);
  switch (place.zone) {
    case 'basic': {
      const loc = BASIC_LOCATIONS.find((l) => l.id === place.id);
      if (!loc) return 'There is no such place.';
      if (!loc.shared && there.length) return `${name(there[0])} already there, and there is room for only one.`;
      return loc.haven && player.hand.length < 2 ? 'You need 2 cards to discard.' : null;
    }
    case 'forest': {
      if (!state.forestIds.includes(place.id)) return 'There is no such place.';
      if (there.includes(player.id)) return 'You are already there.';
      if (there.length >= (state.players.length === 4 ? 2 : 1)) return there.length > 1 ? 'Both spots are taken.' : `${name(there[0])} already there, and there is room for only one.`;
      return (place.id === 'f-15007' || place.id === 'f-15008') && player.hand.length === 0 ? 'You have no card to discard.' : null;
    }
    case 'event': {
      const owner = eventOwner(state, place.id);
      if (owner) return `${owner === player.id ? 'You have' : `${state.players.find((p) => p.id === owner)?.name} has`} already reached this event.`;
      if (!BASIC_EVENTS.some((e) => e.id === place.id) && !state.specialEventIds.includes(place.id)) return 'There is no such event.';
      return eventMissing(player, place.id);
    }
    case 'journey': {
      const slot = JOURNEY_SLOTS.find((j) => String(j.vp) === place.id);
      if (!slot) return 'There is no such place.';
      if (player.season !== 'autumn') return 'The Journey opens for you in autumn.';
      if (!slot.shared && there.length) return `${name(there[0])} already there, and there is room for only one.`;
      return player.hand.length < slot.vp ? `You need ${slot.vp} cards to discard, and you have ${player.hand.length}.` : null;
    }
    case 'city': {
      const city = cityCardAt(state, place);
      if (!city || !isRedPlace(city.card.defId)) return 'No worker can go there.';
      const { owner, card } = city;
      if (owner.id !== player.id && !defOf(card)?.openDestination) return 'Only its owner can send a worker there.';
      const slotUsers = [...card.workers, ...(card.stays ?? [])];
      if (slotUsers.length >= workerRoom(owner, card.defId)) {
        if (slotUsers.length > 1) return 'Both spots are taken.';
        const second = { monastery: 'Monk', cemetery: 'Undertaker' }[card.defId];
        return `${name(slotUsers[0])} already there${second ? `. With the ${second} there is room for one more.` : ', and there is room for only one.'}`;
      }
      switch (card.defId) {
        case 'storehouse': return totalResources(card.resources) ? null : 'Nothing lies on it yet.';
        case 'monastery': return totalResources(player.resources) >= 2 ? null : 'You need 2 resources to give away.';
        case 'post-office': return player.hand.length >= 2 ? null : 'You need 2 cards to give away.';
        case 'university': return player.city.length > 1 ? null : 'You need another card in your city.';
        case 'inn': return state.meadow.some((id) => id && waysToPlay(state, player, EVERDELL_CARD_MAP[id], 3).ways.length)
          ? null : 'There is no card in the Meadow that you could pay for, not even with 3 less.';
        case 'queen': return [...player.hand, ...state.meadow].some((id) => id && isForQueen(state, player, id))
          ? null : 'There is no card worth up to 3 points that fits into your city.';
        default: return null;
      }
    }
  }
}
export const isForQueen = (state: EverdellState, player: EverdellPlayer, id: string): boolean =>
  !!EVERDELL_CARD_MAP[id] && EVERDELL_CARD_MAP[id].baseVp <= 3 && !freePlayBlocked(state, player, EVERDELL_CARD_MAP[id]);

/** How many cards a worker draws there. */
export function cardsAt(state: EverdellState, place: PlaceRef): number {
  if (place.zone === 'basic') return BASIC_LOCATIONS.find((l) => l.id === place.id)?.reward.cards ?? 0;
  if (place.zone === 'forest') return { 'f-15000': 2, 'f-15002': 1, 'f-15004': 2, 'f-15005': 1, 'f-15010': 3 }[place.id] ?? 0;
  const card = cityCardAt(state, place)?.card;
  return card?.defId === 'chapel' ? 2 * (card.vpTokens + 1) : 0;
}

// --- Production --------------------------------------------------------------

/** What a green card simply brings, in the city of `owner`. */
export function greenGoods(owner: EverdellPlayer, defId: string): Partial<ResourceBag> | null {
  switch (defId) {
    case 'farm': return { berry: 1 };
    case 'twig-barge': return { twig: 2 };
    case 'resin-refinery': return { resin: 1 };
    case 'mine': return { pebble: 1 };
    case 'general-store': return { berry: hasCardInCity(owner, 'farm') ? 2 : 1 };
    case 'barge-toad': return { twig: 2 * owner.city.filter((c) => c.defId === 'farm').length };
    default: return null;
  }
}

/** Does this Harvester have a Gatherer and a Farm? The first ones of a city are the paired ones. */
export const isPairedHarvester = (owner: EverdellPlayer, uid?: string): boolean =>
  hasCardInCity(owner, 'farm') &&
  owner.city.filter((c) => c.defId === 'harvester').slice(0, pairsIn(owner.city)).some((c) => !uid || c.uid === uid);

/** What a green card would bring now, in words. Empty: nothing. */
export function greenOutlook(player: EverdellPlayer, owner: EverdellPlayer, defId: string, uid?: string): string {
  const goods = greenGoods(owner, defId);
  if (goods) return bagWords(goods);
  const { berry, twig } = player.resources;
  switch (defId) {
    case 'harvester': return isPairedHarvester(owner, uid) ? anyWord(1) : '';
    case 'storehouse': return 'more resources onto it';
    case 'fairgrounds': return handRoom(player) ? cardsWord(Math.min(2, handRoom(player))) : '';
    case 'teacher': return handRoom(player) ? cardsWord(1) : '';
    case 'peddler': return totalResources(player.resources) ? 'swap up to 2 resources' : '';
    case 'woodcarver': return twig ? `up to ${pointsWord(Math.min(3, twig))} for twigs` : '';
    case 'doctor': return berry ? `up to ${pointsWord(Math.min(3, berry))} for berries` : '';
    case 'monk': return berry ? `up to ${pointsWord(2 * Math.min(2, berry))} for berries` : '';
    case 'chip-sweep': case 'miner-mole': return 'one more green card';
    default: return '';
  }
}

// --- Points ------------------------------------------------------------------

/** The bonus of one purple card. */
export function purplePoints(p: EverdellPlayer, card: CityCard): number {
  const count = (test: (d: EverdellCardDef) => boolean) => p.city.filter((c) => defOf(c) && test(defOf(c)!)).length;
  switch (card.defId) {
    case 'theater': return count((d) => d.kind === 'critter' && d.unique);
    case 'school': return count((d) => d.kind === 'critter' && !d.unique);
    case 'palace': return count((d) => d.kind === 'construction' && d.unique);
    case 'castle': return count((d) => d.kind === 'construction' && !d.unique);
    case 'ever-tree': return count((d) => d.category === 'purple');
    case 'architect': return Math.min(6, p.resources.resin + p.resources.pebble);
    case 'king': return p.achievedBasicEvents.length + p.achievedSpecialEvents.length * 2;
    case 'gatherer': return p.city.filter((c) => c.defId === 'gatherer').slice(0, pairsIn(p.city)).includes(card) ? 3 : 0;
    default: return 0;
  }
}

export function eventPoints(state: EverdellState, p: EverdellPlayer, id: string): number {
  const onCard = (defId: string, count: (c: CityCard) => number) => {
    const card = p.city.find((c) => c.defId === defId);
    return card ? count(card) : 0;
  };
  switch (id) {
    case 'e-14900': return 9;
    case 'e-14901': return 3;
    case 'e-14910': return 4;
    case 'e-14911': return 6;
    case 'e-14902': return 3 * onCard('cemetery', (c) => c.workers.length);
    case 'e-14904': return 3 * onCard('dungeon', (c) => c.tuckedCount);
    case 'e-14906': return 2 * onCard('chapel', (c) => c.vpTokens);
    case 'e-14915': return 3 * onCard('monastery', (c) => c.workers.length);
    case 'e-43000': return 3 * state.players.reduce((n, pl) => n + pairsIn(pl.city), 0);
    // Reached before events asked what to lay on them.
    default: return p.eventPoints?.[id] ?? (id === 'e-14909' || id === 'e-14912' ? 5 : 6);
  }
}

export function scoreOf(state: EverdellState, p: EverdellPlayer): EverdellScoreBreakdown {
  const sum = (list: readonly number[]) => list.reduce((s, n) => s + n, 0);
  const parts = {
    cardsBase: sum(p.city.map((c) => defOf(c)?.baseVp ?? 0)),
    vpTokens: p.vpTokens + sum(p.city.map((c) => c.vpTokens)),
    prosperity: sum(p.city.map((c) => purplePoints(p, c))),
    basicEvents: p.achievedBasicEvents.length * 3,
    specialEvents: sum(p.achievedSpecialEvents.map((id) => eventPoints(state, p, id))),
    journey: sum(p.journeySlots),
  };
  return {
    playerId: p.id,
    name: p.name,
    ...parts,
    total: sum(Object.values(parts)),
    eventsCount: p.achievedBasicEvents.length + p.achievedSpecialEvents.length,
    leftoverResources: totalResources(p.resources),
  };
}

export const scoreEverdellGame = (state: EverdellState): EverdellScoreBreakdown[] => state.players.map((p) => scoreOf(state, p));
