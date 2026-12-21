import { createSeededRng, shuffleArray } from '../../hub/random';
import { RESOURCE_LIST } from './assets';
import {
  BASIC_EVENTS,
  BASIC_LOCATIONS,
  EVERDELL_CARDS,
  EVERDELL_CARD_MAP,
  FOREST_LOCATIONS,
  FOREST_LOC_MAP,
  JOURNEY_SLOTS,
  SPECIAL_EVENTS,
  SPECIAL_EVENT_MAP,
} from './data';
import type {
  BasicEventId,
  CityCard,
  EverdellAction,
  EverdellCardDef,
  EverdellPlayer,
  EverdellScoreBreakdown,
  EverdellSeatConfig,
  EverdellState,
  RangerSpotRef,
  Resource,
  ResourceBag,
  Season,
} from './types';

export const HAND_LIMIT = 8;
export const CITY_LIMIT = 15;

export function emptyBag(): ResourceBag {
  return { twig: 0, resin: 0, pebble: 0, berry: 0 };
}

export function totalResources(bag: ResourceBag): number {
  return bag.twig + bag.resin + bag.pebble + bag.berry;
}

export function citySpacesUsed(city: CityCard[]): number {
  let used = 0;
  let harvesters = 0;
  let gatherers = 0;
  for (const c of city) {
    const def = EVERDELL_CARD_MAP[c.defId];
    if (!def || def.doesNotTakeSpace) continue;
    if (c.defId === 'harvester') harvesters += 1;
    else if (c.defId === 'gatherer') gatherers += 1;
    else used += 1;
  }
  // Harvester + Gatherer may share a single space per pair!
  used += Math.max(harvesters, gatherers);
  return used;
}

export function hasCardInCity(player: EverdellPlayer, defId: string): boolean {
  return player.city.some((c) => c.defId === defId);
}

export function findFreeOccupationCard(player: EverdellPlayer, def: EverdellCardDef): CityCard | null {
  if (def.kind !== 'critter') return null;
  // Ever Tree grants 1 free Critter of any kind
  const everTree = player.city.find((c) => c.defId === 'ever-tree' && !c.occupied);
  // Prefer specific paired Construction first
  const paired = player.city.find((c) => {
    if (c.occupied) return false;
    const cd = EVERDELL_CARD_MAP[c.defId];
    if (!cd || cd.kind !== 'construction') return false;
    return cd.pairedWith?.includes(def.id) ?? false;
  });
  return paired ?? everTree ?? null;
}

export function canAfford(bag: ResourceBag, cost: ResourceBag, discountAny = 0, discountBerries = 0): boolean {
  if (bag.berry + discountBerries < cost.berry && discountAny === 0) return false;
  const deficitTwig = Math.max(0, cost.twig - bag.twig);
  const deficitResin = Math.max(0, cost.resin - bag.resin);
  const deficitPebble = Math.max(0, cost.pebble - bag.pebble);
  const deficitBerry = Math.max(0, cost.berry - Math.min(cost.berry, bag.berry + discountBerries));
  return deficitTwig + deficitResin + deficitPebble + deficitBerry <= discountAny;
}

/** Exact Judge rule: replace 1 resource in a card's cost with 1 of any other type. */
export function getLegalJudgeSwaps(
  res: ResourceBag,
  cost: ResourceBag,
  discountAny = 0,
  discountBerry = 0
): Array<{ give: Resource; for: Resource }> {
  const out: Array<{ give: Resource; for: Resource }> = [];
  for (const forRes of RESOURCE_LIST) {
    if (cost[forRes] <= 0) continue;
    for (const giveRes of RESOURCE_LIST) {
      if (giveRes === forRes || res[giveRes] <= 0) continue;
      const adjusted: ResourceBag = {
        ...cost,
        [forRes]: cost[forRes] - 1,
        [giveRes]: cost[giveRes] + 1,
      };
      if (canAfford(res, adjusted, discountAny, discountBerry)) {
        out.push({ give: giveRes, for: forRes });
      }
    }
  }
  return out;
}

/** All non-permanent deployed workers belonging to `playerId` (legal sources for Ranger). */
export function getPlacedWorkerSpots(state: EverdellState, playerId: string): RangerSpotRef[] {
  const out: RangerSpotRef[] = [];
  for (const loc of BASIC_LOCATIONS) {
    if ((state.basicWorkers[loc.id] ?? []).includes(playerId)) {
      out.push({ zone: 'basic', id: loc.id });
    }
  }
  for (const fid of state.forestIds) {
    if ((state.forestWorkers[fid] ?? []).includes(playerId)) {
      out.push({ zone: 'forest', id: fid });
    }
  }
  for (const pl of state.players) {
    for (const c of pl.city) {
      const def = EVERDELL_CARD_MAP[c.defId];
      if (!def?.permanentWorker && c.workers.includes(playerId)) {
        out.push({ zone: 'city', ownerId: pl.id, cardUid: c.uid });
      }
    }
  }
  return out;
}

export function canPlayCard(
  state: EverdellState,
  player: EverdellPlayer,
  source: 'hand' | 'meadow',
  index: number
): { ok: boolean; reason?: string; freeVia?: string; discountAny?: number } {
  const defId = source === 'hand' ? player.hand[index] : state.meadow[index];
  if (!defId) return { ok: false, reason: 'Empty slot' };
  const def = EVERDELL_CARD_MAP[defId];
  if (!def) return { ok: false, reason: 'Unknown card' };
  if (def.unique && def.id !== 'fool' && hasCardInCity(player, def.id)) {
    return { ok: false, reason: `Unique: already have ${def.name}` };
  }
  if (def.id === 'fool') {
    const oppHasRoom = state.players.some((p) => p.id !== player.id && citySpacesUsed(p.city) < CITY_LIMIT && !hasCardInCity(p, 'fool'));
    if (!oppHasRoom) return { ok: false, reason: 'No opponent city has room for Fool' };
  } else if (!def.doesNotTakeSpace) {
    const canShare =
      (def.id === 'harvester' && player.city.filter((c) => c.defId === 'harvester').length < player.city.filter((c) => c.defId === 'gatherer').length) ||
      (def.id === 'gatherer' && player.city.filter((c) => c.defId === 'gatherer').length < player.city.filter((c) => c.defId === 'harvester').length);
    if (!canShare && citySpacesUsed(player.city) >= CITY_LIMIT) {
      return { ok: false, reason: 'City is full (15/15)' };
    }
  }
  const freeCard = findFreeOccupationCard(player, def);
  if (freeCard && def.id !== 'fool') {
    return { ok: true, freeVia: EVERDELL_CARD_MAP[freeCard.defId]?.name };
  }
  const hasCrane = def.kind === 'construction' && hasCardInCity(player, 'crane');
  const hasInnkeeper = def.kind === 'critter' && hasCardInCity(player, 'innkeeper');
  const hasJudge = hasCardInCity(player, 'judge');
  const discAny = hasCrane ? 3 : 0;
  const discBerry = hasInnkeeper ? 3 : 0;
  if (canAfford(player.resources, def.cost, discAny, discBerry)) {
    return { ok: true };
  }
  if (hasJudge && getLegalJudgeSwaps(player.resources, def.cost, discAny, discBerry).length > 0) {
    return { ok: true };
  }
  return { ok: false, reason: 'Not enough resources' };
}

export function canClaimBasicEvent(player: EverdellPlayer, eventId: BasicEventId): boolean {
  const countCat = (cat: string) => player.city.filter((c) => EVERDELL_CARD_MAP[c.defId]?.category === cat).length;
  if (eventId === 'harvest') return countCat('green') >= 4;
  if (eventId === 'cartographers') return countCat('tan') >= 3;
  if (eventId === 'tour') return countCat('red') >= 3;
  if (eventId === 'monument') return countCat('blue') >= 3;
  return false;
}

export function canClaimSpecialEvent(player: EverdellPlayer, eventId: string): boolean {
  switch (eventId) {
    case 'e-14900': {
      return (['tan', 'green', 'red', 'blue', 'purple'] as const).every(
        (cat) => player.city.filter((c) => EVERDELL_CARD_MAP[c.defId]?.category === cat).length >= 2
      );
    }
    case 'e-14901': return hasCardInCity(player, 'judge') && hasCardInCity(player, 'queen');
    case 'e-14902': return hasCardInCity(player, 'cemetery') && hasCardInCity(player, 'shepherd');
    case 'e-14903': return hasCardInCity(player, 'lookout') && hasCardInCity(player, 'miner-mole');
    case 'e-14904': return hasCardInCity(player, 'monk') && hasCardInCity(player, 'dungeon');
    case 'e-14906': return hasCardInCity(player, 'woodcarver') && hasCardInCity(player, 'chapel');
    case 'e-14907': return hasCardInCity(player, 'courthouse') && hasCardInCity(player, 'ranger');
    case 'e-14908': return hasCardInCity(player, 'shopkeeper') && hasCardInCity(player, 'post-office');
    case 'e-14909': return hasCardInCity(player, 'historian') && hasCardInCity(player, 'ruins');
    case 'e-14910': return hasCardInCity(player, 'chip-sweep') && hasCardInCity(player, 'clock-tower');
    case 'e-14911': return hasCardInCity(player, 'undertaker') && hasCardInCity(player, 'barge-toad') && player.resources.berry >= 2;
    case 'e-14912': return hasCardInCity(player, 'peddler') && hasCardInCity(player, 'general-store');
    case 'e-14913': return hasCardInCity(player, 'inn') && hasCardInCity(player, 'bard');
    case 'e-14914': return hasCardInCity(player, 'teacher') && hasCardInCity(player, 'university');
    case 'e-14915': return hasCardInCity(player, 'monastery') && hasCardInCity(player, 'wanderer');
    case 'e-43000': return hasCardInCity(player, 'doctor') && hasCardInCity(player, 'postal-pigeon');
    default: return false;
  }
}

function pushLog(state: EverdellState, playerId: string, playerName: string, text: string): void {
  state.log.push({ id: state.nextLogId++, turn: state.turn, playerId, playerName, text });
}

function drawCards(state: EverdellState, player: EverdellPlayer, count: number): number {
  let drawn = 0;
  for (let i = 0; i < count; i++) {
    if (player.hand.length >= HAND_LIMIT) break;
    if (state.deck.length === 0) {
      if (state.discard.length === 0) break;
      const rng = createSeededRng((state.seed + state.nextLogId * 313 + state.turn * 19) | 0).next;
      state.deck = shuffleArray(state.discard, rng);
      state.discard = [];
    }
    const cid = state.deck.pop();
    if (cid) {
      player.hand.push(cid);
      drawn += 1;
    }
  }
  return drawn;
}

function refillMeadow(state: EverdellState): void {
  for (let i = 0; i < 8; i++) {
    if (state.meadow[i] === null) {
      if (state.deck.length === 0 && state.discard.length > 0) {
        const rng = createSeededRng((state.seed + state.nextLogId * 97 + i) | 0).next;
        state.deck = shuffleArray(state.discard, rng);
        state.discard = [];
      }
      state.meadow[i] = state.deck.pop() ?? null;
    }
  }
}

function payCost(player: EverdellPlayer, cost: ResourceBag, discountAny = 0, discountBerries = 0): void {
  let anyLeft = discountAny;
  const payRes = (k: Resource, extraDisc = 0) => {
    const need = Math.max(0, cost[k] - extraDisc);
    const take = Math.min(player.resources[k], need);
    player.resources[k] -= take;
    const rem = need - take;
    if (rem > 0) anyLeft = Math.max(0, anyLeft - rem);
  };
  payRes('twig');
  payRes('resin');
  payRes('pebble');
  payRes('berry', discountBerries);
}

function activateSingleGreen(
  state: EverdellState,
  player: EverdellPlayer,
  card: CityCard,
  inWave = false
): void {
  switch (card.defId) {
    case 'farm': player.resources.berry += 1; break;
    case 'twig-barge': player.resources.twig += 2; break;
    case 'resin-refinery': player.resources.resin += 1; break;
    case 'mine': player.resources.pebble += 1; break;
    case 'general-store':
      player.resources.berry += hasCardInCity(player, 'farm') ? 2 : 1;
      break;
    case 'storehouse':
      player.resources.twig += 3;
      break;
    case 'barge-toad':
      player.resources.twig += player.city.filter((c) => c.defId === 'farm').length * 2;
      break;
    case 'peddler':
      state.pending = { kind: 'choose-any-resource', playerId: player.id, remaining: 1, reason: 'Peddler: gain 1 resource of your choice' };
      break;
    case 'harvester':
      if (hasCardInCity(player, 'farm')) {
        state.pending = { kind: 'choose-any-resource', playerId: player.id, remaining: 1, reason: 'Harvester: gain 1 resource of your choice' };
      }
      break;
    case 'woodcarver': {
      const maxAmt = Math.min(3, player.resources.twig);
      if (maxAmt > 0 && !inWave) {
        state.pending = {
          kind: 'spend-for-vp',
          playerId: player.id,
          resource: 'twig',
          maxAmount: maxAmt,
          vpPerUnit: 1,
          reason: `Woodcarver: spend up to ${maxAmt} Twig${maxAmt === 1 ? '' : 's'} for 1 VP each`,
        };
      }
      break;
    }
    case 'monk': {
      const maxAmt = Math.min(2, player.resources.berry);
      if (maxAmt > 0 && !inWave) {
        state.pending = {
          kind: 'spend-for-vp',
          playerId: player.id,
          resource: 'berry',
          maxAmount: maxAmt,
          vpPerUnit: 2,
          giveToOpponent: true,
          reason: `Monk: give up to ${maxAmt} Berr${maxAmt === 1 ? 'y' : 'ies'} to an opponent for 2 VP each`,
        };
      }
      break;
    }
    case 'doctor': {
      const maxAmt = Math.min(3, player.resources.berry);
      if (maxAmt > 0 && !inWave) {
        state.pending = {
          kind: 'spend-for-vp',
          playerId: player.id,
          resource: 'berry',
          maxAmount: maxAmt,
          vpPerUnit: 1,
          reason: `Doctor: spend up to ${maxAmt} Berr${maxAmt === 1 ? 'y' : 'ies'} for 1 VP each`,
        };
      }
      break;
    }
    case 'teacher': {
      drawCards(state, player, 1);
      const other = state.players.find((p) => p.id !== player.id);
      if (other) drawCards(state, other, 1);
      break;
    }
    case 'chip-sweep': {
      const hasOtherGreen = player.city.some(
        (c) => c.uid !== card.uid && EVERDELL_CARD_MAP[c.defId]?.category === 'green' && c.defId !== 'chip-sweep'
      );
      if (hasOtherGreen && !inWave) {
        state.pending = {
          kind: 'copy-green',
          playerId: player.id,
          ownerId: player.id,
          excludeUid: card.uid,
          excludeDefId: 'chip-sweep',
          reason: 'Chip Sweep: choose one of your Green Production cards to activate',
        };
      }
      break;
    }
    case 'miner-mole': {
      const hasOppGreen = state.players
        .filter((p) => p.id !== player.id)
        .some((p) => p.city.some((c) => EVERDELL_CARD_MAP[c.defId]?.category === 'green' && c.defId !== 'miner-mole'));
      if (hasOppGreen && !inWave) {
        state.pending = {
          kind: 'copy-green',
          playerId: player.id,
          ownerId: 'any',
          excludeDefId: 'miner-mole',
          reason: 'Miner Mole: choose an opponent Green Production card to copy',
        };
      }
      break;
    }
    default: break;
  }
}

function activateAllGreen(state: EverdellState, player: EverdellPlayer): void {
  // Deterministic safe activation order (simple resource producers first, no recursive pending overwrite)
  for (const c of player.city) {
    const def = EVERDELL_CARD_MAP[c.defId];
    if (def?.category !== 'green') continue;
    if (c.defId === 'peddler' || c.defId === 'harvester') {
      if (c.defId === 'harvester' && !hasCardInCity(player, 'farm')) continue;
      // Grant most-needed resource automatically for multi-card production wave, or single pending if empty
      player.resources.berry += 1;
      continue;
    }
    activateSingleGreen(state, player, c, true);
  }
}

function advanceActivePlayer(state: EverdellState): void {
  if (state.players.every((p) => p.season === 'finished')) {
    state.phase = 'finished';
    state.pending = null;
    const scores = scoreEverdellGame(state);
    state.scores = scores;
    const top = Math.max(...scores.map((s) => s.total));
    const tied1 = scores.filter((s) => s.total === top);
    const topEv = Math.max(...tied1.map((s) => s.eventsCount));
    const tied2 = tied1.filter((s) => s.eventsCount === topEv);
    const topRes = Math.max(...tied2.map((s) => s.leftoverResources));
    state.winners = tied2.filter((s) => s.leftoverResources === topRes).map((s) => s.playerId);
    const winNames = state.winners.map((id) => state.players.find((p) => p.id === id)?.name ?? id).join(' & ');
    state.lastEvent = {
      id: state.nextEventId++,
      kind: 'game-over',
      title: 'Autumn Ends in Everdell!',
      summary: `${winNames} won with ${top} points!`,
    };
    pushLog(state, 'system', 'End', `Game over — ${winNames} win${state.winners.length === 1 ? 's' : ''} with ${top} VP!`);
    return;
  }
  const n = state.players.length;
  for (let step = 1; step <= n; step++) {
    const idx = (state.activePlayerIndex + step) % n;
    if (state.players[idx].season !== 'finished') {
      state.activePlayerIndex = idx;
      if (idx === 0) state.turn += 1;
      return;
    }
  }
}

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

  const meadow: (string | null)[] = Array(8).fill(null);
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
    meadow,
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
  pushLog(state, 'system', 'Setup', `Welcome to Everdell! Dealt ${seats.length} clans, ${forestCount} Forest Locations, 4 Special Events & 8 Meadow cards.`);
  return state;
}

export function applyEverdellAction(prev: EverdellState, action: EverdellAction): EverdellState {
  if (prev.phase !== 'playing') throw new Error('The game has already ended.');
  const state: EverdellState = JSON.parse(JSON.stringify(prev));
  const player = state.players[state.activePlayerIndex];

  // Resolve active PendingChoice first
  if (state.pending) {
    const p = state.pending;
    const owner = state.players.find((pl) => pl.id === p.playerId) ?? player;
    if (action.type === 'resolve-skip') {
      state.pending = null;
      advanceActivePlayer(state);
      return state;
    }
    if (p.kind === 'choose-any-resource' && action.type === 'resolve-any-resource') {
      owner.resources[action.resource] += 1;
      p.remaining -= 1;
      pushLog(state, owner.id, owner.name, `gained 1 ${action.resource}.`);
      if (p.remaining <= 0) {
        state.pending = null;
        advanceActivePlayer(state);
      }
      return state;
    }
    if (p.kind === 'summer-meadow' && action.type === 'resolve-summer-meadow') {
      const cid = state.meadow[action.meadowIndex];
      if (!cid) throw new Error('Empty Meadow slot.');
      if (owner.hand.length < HAND_LIMIT) {
        owner.hand.push(cid);
        state.meadow[action.meadowIndex] = null;
        refillMeadow(state);
      }
      p.remaining -= 1;
      if (p.remaining <= 0 || owner.hand.length >= HAND_LIMIT) {
        state.pending = null;
        advanceActivePlayer(state);
      }
      return state;
    }
    if (p.kind === 'haven-discard' && action.type === 'resolve-discard-hand') {
      const [cid] = owner.hand.splice(action.handIndex, 1);
      if (cid) state.discard.push(cid);
      p.discarded += 1;
      if (p.discarded >= 2 || owner.hand.length === 0) {
        const gained = Math.floor(p.discarded / 2);
        if (gained > 0) {
          state.pending = { kind: 'choose-any-resource', playerId: owner.id, remaining: gained, reason: `Haven: choose ${gained} resource${gained === 1 ? '' : 's'}` };
        } else {
          state.pending = null;
          advanceActivePlayer(state);
        }
      }
      return state;
    }
    if (p.kind === 'journey-discard' && action.type === 'resolve-discard-hand') {
      const [cid] = owner.hand.splice(action.handIndex, 1);
      if (cid) state.discard.push(cid);
      p.remaining -= 1;
      if (p.remaining <= 0 || owner.hand.length === 0) {
        state.pending = null;
        advanceActivePlayer(state);
      }
      return state;
    }
    if (p.kind === 'discard-draw' && action.type === 'resolve-discard-hand') {
      const [cid] = owner.hand.splice(action.handIndex, 1);
      if (cid) state.discard.push(cid);
      drawCards(state, owner, p.drawPer);
      p.maxDiscard -= 1;
      if (p.maxDiscard <= 0 || owner.hand.length === 0) {
        state.pending = null;
        advanceActivePlayer(state);
      }
      return state;
    }
    if (p.kind === 'discard-for-any' && action.type === 'resolve-discard-hand') {
      const [cid] = owner.hand.splice(action.handIndex, 1);
      if (cid) state.discard.push(cid);
      state.pending = { kind: 'choose-any-resource', playerId: owner.id, remaining: 1, reason: 'Forest Location: gain 1 resource for discarded card' };
      return state;
    }
    if (p.kind === 'ranger-move' && action.type === 'resolve-ranger-move') {
      const { from, to } = action;
      const sameSpot =
        from.zone === to.zone &&
        ((from.zone === 'basic' && to.zone === 'basic' && from.id === to.id) ||
          (from.zone === 'forest' && to.zone === 'forest' && from.id === to.id) ||
          (from.zone === 'city' && to.zone === 'city' && from.ownerId === to.ownerId && from.cardUid === to.cardUid));
      if (sameSpot) throw new Error('Move the worker to a different location.');

      // Remove 1 non-permanent worker from `from`
      if (from.zone === 'basic') {
        const list = state.basicWorkers[from.id] ?? [];
        const wi = list.indexOf(owner.id);
        if (wi < 0) throw new Error('No worker at the chosen starting spot.');
        list.splice(wi, 1);
      } else if (from.zone === 'forest') {
        const list = state.forestWorkers[from.id] ?? [];
        const wi = list.indexOf(owner.id);
        if (wi < 0) throw new Error('No worker at the chosen starting spot.');
        list.splice(wi, 1);
      } else {
        const srcOwner = state.players.find((pl) => pl.id === from.ownerId);
        const srcCard = srcOwner?.city.find((c) => c.uid === from.cardUid);
        const srcDef = srcCard ? EVERDELL_CARD_MAP[srcCard.defId] : null;
        if (!srcCard || srcDef?.permanentWorker) throw new Error('Cannot move a permanent worker.');
        const wi = srcCard.workers.indexOf(owner.id);
        if (wi < 0) throw new Error('No worker at the chosen starting spot.');
        srcCard.workers.splice(wi, 1);
      }

      // Place at `to` using normal placement rules (temporarily refunding 1 worker)
      owner.availableWorkers += 1;
      state.pending = null;
      const savedIdx = state.activePlayerIndex;
      const ownerIdx = state.players.findIndex((pl) => pl.id === owner.id);
      if (ownerIdx >= 0) state.activePlayerIndex = ownerIdx;
      const placeAction: EverdellAction =
        to.zone === 'basic'
          ? { type: 'place-basic', locationId: to.id }
          : to.zone === 'forest'
          ? { type: 'place-forest', forestId: to.id }
          : { type: 'place-city-dest', ownerId: to.ownerId, cardUid: to.cardUid };
      const after = applyEverdellAction(state, placeAction);
      if (!after.pending && ownerIdx >= 0 && savedIdx !== ownerIdx) {
        after.activePlayerIndex = savedIdx;
      }
      return after;
    }
    if (p.kind === 'spend-for-vp' && action.type === 'resolve-amount') {
      const amt = Math.floor(action.amount);
      if (amt < 0 || amt > p.maxAmount || amt > owner.resources[p.resource]) {
        throw new Error(`Choose an amount between 0 and ${Math.min(p.maxAmount, owner.resources[p.resource])}.`);
      }
      if (amt > 0) {
        const vpGain = amt * (p.vpPerUnit ?? 1);
        owner.resources[p.resource] -= amt;
        owner.vpTokens += vpGain;
        if (p.giveToOpponent) {
          const opp =
            state.players.find((pl) => pl.id === action.targetOpponentId && pl.id !== owner.id) ??
            state.players.find((pl) => pl.id !== owner.id);
          if (opp) opp.resources[p.resource] += amt;
          pushLog(state, owner.id, owner.name, `gave ${amt} ${p.resource}${amt === 1 ? '' : 's'} to ${opp?.name ?? 'an opponent'} for +${vpGain} VP.`);
        } else {
          pushLog(state, owner.id, owner.name, `spent ${amt} ${p.resource}${amt === 1 ? '' : 's'} for +${vpGain} VP.`);
        }
      } else {
        pushLog(state, owner.id, owner.name, `declined to spend ${p.resource}.`);
      }
      state.pending = null;
      advanceActivePlayer(state);
      return state;
    }
    if (p.kind === 'copy-green' && action.type === 'resolve-select-city-card') {
      const pools =
        p.ownerId === 'any'
          ? state.players.filter((pl) => pl.id !== owner.id).flatMap((pl) => pl.city)
          : (state.players.find((pl) => pl.id === p.ownerId)?.city ?? []);
      const target = pools.find(
        (c) =>
          c.uid === action.cardUid &&
          c.uid !== p.excludeUid &&
          c.defId !== p.excludeDefId &&
          EVERDELL_CARD_MAP[c.defId]?.category === 'green'
      );
      if (!target) throw new Error('Choose a legal Green Production card.');
      state.pending = null;
      pushLog(state, owner.id, owner.name, `activated ${EVERDELL_CARD_MAP[target.defId]?.name ?? target.defId}.`);
      activateSingleGreen(state, owner, target);
      if (!state.pending) advanceActivePlayer(state);
      return state;
    }
    if (p.kind === 'ruins-target' && action.type === 'resolve-select-city-card') {
      const idx = owner.city.findIndex((c) => c.uid === action.cardUid && EVERDELL_CARD_MAP[c.defId]?.kind === 'construction');
      if (idx < 0) throw new Error('Select a Construction in your city.');
      const [rm] = owner.city.splice(idx, 1);
      const rdef = EVERDELL_CARD_MAP[rm.defId];
      if (rdef) {
        owner.resources.twig += rdef.cost.twig;
        owner.resources.resin += rdef.cost.resin;
        owner.resources.pebble += rdef.cost.pebble;
      }
      state.discard.push(rm.defId);
      drawCards(state, owner, 2);
      state.pending = null;
      advanceActivePlayer(state);
      return state;
    }
    if (p.kind === 'discard-for-vp' && action.type === 'resolve-discard-hand') {
      const [cid] = owner.hand.splice(action.handIndex, 1);
      if (cid) { state.discard.push(cid); owner.vpTokens += 1; }
      p.maxAmount -= 1;
      if (p.maxAmount <= 0 || owner.hand.length === 0) {
        state.pending = null;
        advanceActivePlayer(state);
      }
      return state;
    }
    if (p.kind === 'free-play-revealed' && action.type === 'resolve-free-revealed') {
      if (action.pickIndex !== null) {
        const picked = p.cards[action.pickIndex];
        const def = EVERDELL_CARD_MAP[picked];
        if (def && def.baseVp <= p.maxCost && (def.doesNotTakeSpace || citySpacesUsed(owner.city) < CITY_LIMIT) && (!def.unique || !hasCardInCity(owner, def.id))) {
          owner.city.push({ uid: `c${state.nextUid++}`, defId: def.id, occupied: false, resources: emptyBag(), vpTokens: 0, tuckedCount: 0, workers: [] });
          pushLog(state, owner.id, owner.name, `played ${def.name} for free!`);
          p.cards.forEach((cid, i) => { if (i !== action.pickIndex) state.discard.push(cid); });
        } else {
          state.discard.push(...p.cards);
        }
      } else {
        state.discard.push(...p.cards);
      }
      state.pending = null;
      advanceActivePlayer(state);
      return state;
    }
    throw new Error('Resolve the active choice first.');
  }

  // Action 1: Place a Worker on Basic Location
  if (action.type === 'place-basic') {
    if (player.availableWorkers < 1) throw new Error('No available workers — prepare for the next season!');
    const loc = BASIC_LOCATIONS.find((b) => b.id === action.locationId);
    if (!loc) throw new Error('Unknown location.');
    const workers = state.basicWorkers[loc.id] ?? [];
    if (!loc.shared && workers.length > 0) throw new Error(`${loc.label} is already occupied.`);
    player.availableWorkers -= 1;
    state.basicWorkers[loc.id] = [...workers, player.id];
    if (loc.haven) {
      pushLog(state, player.id, player.name, 'sent a worker to Haven.');
      if (player.hand.length >= 2) {
        state.pending = { kind: 'haven-discard', playerId: player.id, discarded: 0, reason: 'Haven: discard 2 cards per 1 resource gained (or Skip)' };
        return state;
      }
      advanceActivePlayer(state);
      return state;
    }
    if (loc.reward.twig) player.resources.twig += loc.reward.twig;
    if (loc.reward.resin) player.resources.resin += loc.reward.resin;
    if (loc.reward.pebble) player.resources.pebble += loc.reward.pebble;
    if (loc.reward.berry) player.resources.berry += loc.reward.berry;
    if (loc.reward.vp) player.vpTokens += loc.reward.vp;
    if (loc.reward.cards) drawCards(state, player, loc.reward.cards);
    pushLog(state, player.id, player.name, `visited ${loc.label} (${loc.shortReward}).`);
    advanceActivePlayer(state);
    return state;
  }

  // Action 1b: Place a Worker on Forest Location
  if (action.type === 'place-forest') {
    if (player.availableWorkers < 1) throw new Error('No available workers.');
    if (!state.forestIds.includes(action.forestId)) throw new Error('Forest location not in play.');
    const maxW = state.players.length === 4 ? 2 : 1;
    const workers = state.forestWorkers[action.forestId] ?? [];
    if (workers.length >= maxW) throw new Error('That Forest Location is full.');
    if (state.players.length === 4 && workers.includes(player.id)) throw new Error('You already have a worker there.');
    player.availableWorkers -= 1;
    state.forestWorkers[action.forestId] = [...workers, player.id];
    const def = FOREST_LOC_MAP[action.forestId];
    pushLog(state, player.id, player.name, `visited Forest: ${def.name}.`);
    switch (action.forestId) {
      case 'f-15000': drawCards(state, player, 2); state.pending = { kind: 'choose-any-resource', playerId: player.id, remaining: 1, reason: 'Forest: gain 1 resource of your choice' }; return state;
      case 'f-15001': player.resources.resin += 2; player.resources.twig += 1; break;
      case 'f-15002': player.resources.berry += 2; drawCards(state, player, 1); break;
      case 'f-15003': state.pending = { kind: 'choose-any-resource', playerId: player.id, remaining: 2, reason: 'Forest: gain 2 resources of your choice' }; return state;
      case 'f-15004': drawCards(state, player, 2); state.pending = { kind: 'choose-any-resource', playerId: player.id, remaining: 1, reason: 'Forest: gain 1 resource of your choice' }; return state;
      case 'f-15005': drawCards(state, player, 1); player.resources.twig += 2; break;
      case 'f-15006': player.resources.berry += 3; break;
      case 'f-15007': if (player.hand.length > 0) { state.pending = { kind: 'discard-draw', playerId: player.id, maxDiscard: Math.min(3, player.hand.length), drawPer: 2, reason: 'Forest: discard cards to draw 2 each' }; return state; } break;
      case 'f-15008': if (player.hand.length > 0) { state.pending = { kind: 'discard-for-any', playerId: player.id, maxDiscard: Math.min(3, player.hand.length), reason: 'Forest: discard up to 3 cards for 1 resource each' }; return state; } break;
      case 'f-15009': player.resources.twig += 1; player.resources.resin += 1; player.resources.berry += 1; break;
      case 'f-15010': drawCards(state, player, 3); player.resources.pebble += 1; break;
    }
    advanceActivePlayer(state);
    return state;
  }

  // Action 1c: Place a Worker on Journey (Autumn only!)
  if (action.type === 'place-journey') {
    if (player.season !== 'autumn') throw new Error('Journey is only open in Autumn.');
    if (player.availableWorkers < 1) throw new Error('No available workers.');
    const slot = JOURNEY_SLOTS.find((j) => j.vp === action.slotVp);
    if (!slot) throw new Error('Invalid Journey slot.');
    if (!slot.shared && state.journeyWorkers[slot.vp].length > 0) throw new Error('That Journey slot is taken.');
    if (player.hand.length < slot.vp) throw new Error(`Need ${slot.vp} cards in hand to discard.`);
    player.availableWorkers -= 1;
    state.journeyWorkers[slot.vp].push(player.id);
    player.journeySlots.push(slot.vp);
    pushLog(state, player.id, player.name, `embarked on a ${slot.vp}-VP Journey!`);
    state.pending = { kind: 'journey-discard', playerId: player.id, targetVp: slot.vp, remaining: slot.vp, reason: `Journey: discard ${slot.vp} cards` };
    return state;
  }

  // Action 1d: Place Worker on Red Destination card in city (or Open opponent card)
  if (action.type === 'place-city-dest') {
    if (player.availableWorkers < 1) throw new Error('No available workers.');
    const owner = state.players.find((p) => p.id === action.ownerId);
    const card = owner?.city.find((c) => c.uid === action.cardUid);
    const def = card ? EVERDELL_CARD_MAP[card.defId] : null;
    if (!owner || !card || !def || def.category !== 'red') throw new Error('Not a Destination card.');
    if (owner.id !== player.id && !def.openDestination) throw new Error('Only Open destinations accept rival workers.');
    const maxW = (def.id === 'monastery' && hasCardInCity(owner, 'monk')) || (def.id === 'cemetery' && hasCardInCity(owner, 'undertaker')) || (def.id === 'dungeon' && hasCardInCity(owner, 'ranger')) ? 2 : 1;
    if (card.workers.length >= maxW) throw new Error('Destination slot is occupied.');
    player.availableWorkers -= 1;
    card.workers.push(player.id);
    if (owner.id !== player.id) owner.vpTokens += 1;
    pushLog(state, player.id, player.name, `visited ${owner.name}'s ${def.name}.`);
    if (def.id === 'chapel') { card.vpTokens += 1; drawCards(state, player, card.vpTokens * 2); }
    else if (def.id === 'inn') { drawCards(state, player, 1); state.pending = { kind: 'choose-any-resource', playerId: player.id, remaining: 1, reason: 'Inn: gain 1 resource of your choice' }; return state; }
    else if (def.id === 'post-office') { drawCards(state, player, 2); }
    else if (def.id === 'lookout') { player.resources.twig += 2; drawCards(state, player, 1); }
    else if (def.id === 'queen') { drawCards(state, player, 2); state.pending = { kind: 'choose-any-resource', playerId: player.id, remaining: 1, reason: 'Queen: gain 1 resource of your choice' }; return state; }
    else if (def.id === 'monastery') { player.vpTokens += 4; }
    else if (def.id === 'cemetery') {
      const rev = state.deck.splice(Math.max(0, state.deck.length - 4), 4);
      if (rev.length > 0) {
        state.pending = { kind: 'free-play-revealed', playerId: player.id, cards: rev, maxCost: 99, source: 'cemetery', reason: 'Cemetery: choose 1 revealed card to play for free' };
        return state;
      }
    } else if (def.id === 'university') {
      player.vpTokens += 1;
      state.pending = { kind: 'choose-any-resource', playerId: player.id, remaining: 1, reason: 'University: gain 1 resource' };
      return state;
    }
    advanceActivePlayer(state);
    return state;
  }

  // Action 1e: Claim Basic or Special Event
  if (action.type === 'claim-basic-event') {
    if (player.availableWorkers < 1) throw new Error('No available workers.');
    if (state.basicEventOwners[action.eventId]) throw new Error('Event already claimed.');
    if (!canClaimBasicEvent(player, action.eventId)) throw new Error('You do not meet this Event requirement yet.');
    player.availableWorkers -= 1;
    state.basicEventOwners[action.eventId] = player.id;
    player.achievedBasicEvents.push(action.eventId);
    const ev = BASIC_EVENTS.find((b) => b.id === action.eventId)!;
    state.lastEvent = { id: state.nextEventId++, kind: 'event', title: 'Basic Event Claimed!', summary: `${player.name} achieved ${ev.name} (+3 VP)!`, image: ev.image };
    pushLog(state, player.id, player.name, `claimed Basic Event: ${ev.name} (+3 VP)!`);
    advanceActivePlayer(state);
    return state;
  }

  if (action.type === 'claim-special-event') {
    if (player.availableWorkers < 1) throw new Error('No available workers.');
    if (state.specialEventOwners[action.eventId]) throw new Error('Event already claimed.');
    if (!canClaimSpecialEvent(player, action.eventId)) throw new Error('You do not meet this Special Event requirement yet.');
    player.availableWorkers -= 1;
    state.specialEventOwners[action.eventId] = player.id;
    player.achievedSpecialEvents.push(action.eventId);
    const ev = SPECIAL_EVENT_MAP[action.eventId];
    if (action.eventId === 'e-14901') activateAllGreen(state, player);
    if (action.eventId === 'e-14911') player.resources.berry = Math.max(0, player.resources.berry - 2);
    state.lastEvent = { id: state.nextEventId++, kind: 'event', title: 'Special Event Achieved!', summary: `${player.name} achieved ${ev.name}!`, image: ev.image };
    pushLog(state, player.id, player.name, `claimed Special Event: ${ev.name}!`);
    advanceActivePlayer(state);
    return state;
  }

  // Action 2: Play a Card from Hand or Meadow
  if (action.type === 'play-card') {
    const check = canPlayCard(state, player, action.source, action.index);
    if (!check.ok) throw new Error(check.reason ?? 'Cannot play that card.');
    const defId = (action.source === 'hand' ? player.hand[action.index] : state.meadow[action.index])!;
    const def = EVERDELL_CARD_MAP[defId];

    // Remove card from source
    if (action.source === 'hand') {
      player.hand.splice(action.index, 1);
    } else {
      state.meadow[action.index] = null;
      refillMeadow(state);
    }

    // Pay via Occupied Token OR resources — only with explicit choices.
    // Printed Crane/Innkeeper say "May discard…": never sacrifice or spend an
    // Occupied token unless the action says so.
    const freeCard = def.id === 'fool' ? null : findFreeOccupationCard(player, def);
    let usedFree = false;
    if (action.payOccupied) {
      if (!freeCard) throw new Error('No unoccupied paired Construction for a free play.');
      freeCard.occupied = true;
      usedFree = true;
    } else {
      let discAny = 0;
      let discBerry = 0;
      if (action.sacrificeUid) {
        const si = player.city.findIndex((c) => c.uid === action.sacrificeUid);
        const sacDefId = si >= 0 ? player.city[si].defId : null;
        if (sacDefId === 'crane' && def.kind === 'construction') {
          player.city.splice(si, 1); state.discard.push('crane'); discAny += 3;
        } else if (sacDefId === 'innkeeper' && def.kind === 'critter') {
          player.city.splice(si, 1); state.discard.push('innkeeper'); discBerry += 3;
        } else {
          throw new Error('Choose your Crane (Construction) or Innkeeper (Critter) to discard for the discount.');
        }
      }
      let effectiveCost: ResourceBag = def.cost;
      if (action.judgeSwap) {
        if (!hasCardInCity(player, 'judge')) {
          throw new Error('You need the Judge in your city to swap a resource.');
        }
        const { give, for: forRes } = action.judgeSwap;
        if (give === forRes || def.cost[forRes] <= 0 || player.resources[give] <= 0) {
          throw new Error('Invalid Judge swap: choose a resource in the cost and a different resource you hold.');
        }
        effectiveCost = {
          ...def.cost,
          [forRes]: def.cost[forRes] - 1,
          [give]: def.cost[give] + 1,
        };
      }
      if (!canAfford(player.resources, effectiveCost, discAny, discBerry)) {
        throw new Error('Not enough resources (choose Occupied, Crane, Innkeeper, or a Judge swap if available).');
      }
      payCost(player, effectiveCost, discAny, discBerry);
    }

    // Place card in city (Fool goes into the CHOSEN opponent's city!)
    if (def.id === 'fool') {
      const opp = state.players.find(
        (p) => p.id === action.targetOpponentId && p.id !== player.id && citySpacesUsed(p.city) < CITY_LIMIT && !hasCardInCity(p, 'fool')
      );
      if (!opp) throw new Error('Choose an opponent with city space for the Fool.');
      opp.city.push({ uid: `c${state.nextUid++}`, defId: def.id, occupied: false, resources: emptyBag(), vpTokens: 0, tuckedCount: 0, workers: [] });
      pushLog(state, player.id, player.name, `played Fool into ${opp.name}'s city (-2 VP)!`);
      advanceActivePlayer(state);
      return state;
    }

    const newCard: CityCard = {
      uid: `c${state.nextUid++}`,
      defId: def.id,
      occupied: false,
      resources: emptyBag(),
      vpTokens: def.id === 'clock-tower' ? 3 : 0,
      tuckedCount: 0,
      workers: [],
    };
    player.city.push(newCard);
    pushLog(state, player.id, player.name, `played ${def.name}${usedFree ? ' (FREE via Occupied Token!)' : ''}.`);

    // Blue Governance triggers
    if (def.kind === 'construction' && hasCardInCity(player, 'courthouse')) player.resources.twig += 1;
    if (def.kind === 'critter' && hasCardInCity(player, 'shopkeeper')) player.resources.berry += 1;
    if (hasCardInCity(player, 'historian') && def.id !== 'historian') drawCards(state, player, 1);

    // Immediate Green Production or Tan Traveler effects
    if (def.category === 'green') {
      activateSingleGreen(state, player, newCard);
      if (state.pending) return state;
    } else if (def.id === 'fairgrounds') {
      drawCards(state, player, 2);
    } else if (def.id === 'wanderer') {
      drawCards(state, player, 3);
    } else if (def.id === 'shepherd') {
      player.resources.berry += 3;
      const ch = player.city.find((c) => c.defId === 'chapel');
      if (ch) player.vpTokens += ch.vpTokens;
    } else if (def.id === 'undertaker') {
      for (let i = 0; i < 3; i++) {
        if (state.meadow[i]) state.discard.push(state.meadow[i]!);
        state.meadow[i] = null;
      }
      refillMeadow(state);
      drawCards(state, player, 1);
    } else if (def.id === 'ranger') {
      if (getPlacedWorkerSpots(state, player.id).length > 0) {
        state.pending = {
          kind: 'ranger-move',
          playerId: player.id,
          reason: 'Ranger: move 1 of your deployed workers to a new open location (or Skip)',
        };
        return state;
      }
    } else if (def.id === 'postal-pigeon') {
      const rev = state.deck.splice(Math.max(0, state.deck.length - 2), 2);
      if (rev.length > 0) {
        state.pending = { kind: 'free-play-revealed', playerId: player.id, cards: rev, maxCost: 3, source: 'postal', reason: 'Postal Pigeon: play 1 revealed card (≤3 VP) for free' };
        return state;
      }
    } else if (def.id === 'bard' && player.hand.length > 0) {
      state.pending = { kind: 'discard-for-vp', playerId: player.id, maxAmount: Math.min(5, player.hand.length), reason: 'Bard: discard up to 5 cards for 1 VP each' };
      return state;
    } else if (def.id === 'ruins' && player.city.some((c) => c.uid !== newCard.uid && EVERDELL_CARD_MAP[c.defId]?.kind === 'construction')) {
      state.pending = { kind: 'ruins-target', playerId: player.id, reason: 'Ruins: discard a Construction from your city (or Skip)' };
      return state;
    }
    advanceActivePlayer(state);
    return state;
  }

  // Action 3: Prepare for Next Season (when all workers placed!)
  if (action.type === 'prepare-season') {
    if (player.availableWorkers > 0) throw new Error('Place all your remaining workers before preparing for the next season.');
    // Recall non-permanent workers from all board locations
    for (const k of Object.keys(state.basicWorkers)) {
      state.basicWorkers[k] = state.basicWorkers[k].filter((pid) => pid !== player.id);
    }
    for (const k of Object.keys(state.forestWorkers)) {
      state.forestWorkers[k] = state.forestWorkers[k].filter((pid) => pid !== player.id);
    }
    for (const pl of state.players) {
      for (const c of pl.city) {
        const d = EVERDELL_CARD_MAP[c.defId];
        if (!d?.permanentWorker) c.workers = c.workers.filter((pid) => pid !== player.id);
      }
    }
    // Clock Tower trigger
    const ct = player.city.find((c) => c.defId === 'clock-tower');
    if (ct && ct.vpTokens > 0) {
      ct.vpTokens -= 1;
      drawCards(state, player, 1);
      player.resources.twig += 1;
    }

    const nextSeasonMap: Record<Season, Season> = {
      winter: 'spring',
      spring: 'summer',
      summer: 'autumn',
      autumn: 'finished',
      finished: 'finished',
    };
    const nextSeason = nextSeasonMap[player.season];
    player.season = nextSeason;
    const permCount = player.city.reduce((s, c) => s + (EVERDELL_CARD_MAP[c.defId]?.permanentWorker ? c.workers.filter((pid) => pid === player.id).length : 0), 0);

    if (nextSeason === 'spring') {
      player.totalWorkers = 3;
      player.availableWorkers = Math.max(0, player.totalWorkers - permCount);
      activateAllGreen(state, player);
      state.lastEvent = { id: state.nextEventId++, kind: 'season', title: 'Spring Arrives!', summary: `${player.name} gained +1 worker and activated Green Production!`, image: EV_ASSETS_SEASON };
      pushLog(state, player.id, player.name, 'entered Spring (+1 worker, activated Green Production).');
    } else if (nextSeason === 'summer') {
      player.totalWorkers = 4;
      player.availableWorkers = Math.max(0, player.totalWorkers - permCount);
      pushLog(state, player.id, player.name, 'entered Summer (+1 worker, pick up to 2 Meadow cards).');
      state.lastEvent = { id: state.nextEventId++, kind: 'season', title: 'Summer Arrives!', summary: `${player.name} gained +1 worker and may draw 2 Meadow cards.`, image: EV_ASSETS_SEASON };
      if (player.hand.length < HAND_LIMIT) {
        state.pending = { kind: 'summer-meadow', playerId: player.id, remaining: Math.min(2, HAND_LIMIT - player.hand.length), reason: 'Summer: choose up to 2 cards from the Meadow' };
        return state;
      }
    } else if (nextSeason === 'autumn') {
      player.totalWorkers = 6;
      player.availableWorkers = Math.max(0, player.totalWorkers - permCount);
      activateAllGreen(state, player);
      state.lastEvent = { id: state.nextEventId++, kind: 'season', title: 'Autumn Arrives!', summary: `${player.name} gained +2 workers, activated Production & unlocked Journey!`, image: EV_ASSETS_SEASON };
      pushLog(state, player.id, player.name, 'entered Autumn (+2 workers, activated Production, Journey open!).');
    } else if (nextSeason === 'finished') {
      player.availableWorkers = 0;
      pushLog(state, player.id, player.name, 'passed for the end of the game.');
    }
    advanceActivePlayer(state);
    return state;
  }

  return state;
}

const EV_ASSETS_SEASON = '/assets/everdell/ever-tree-meeples.webp';

export function scoreEverdellGame(state: EverdellState): EverdellScoreBreakdown[] {
  return state.players.map((p) => {
    const cardsBase = p.city.reduce((s, c) => s + (EVERDELL_CARD_MAP[c.defId]?.baseVp ?? 0), 0);
    const vpTokens = p.vpTokens + p.city.reduce((s, c) => s + c.vpTokens, 0);

    let prosperity = 0;
    const harvesters = p.city.filter((c) => c.defId === 'harvester').length;
    const gatherers = p.city.filter((c) => c.defId === 'gatherer').length;
    const uniqueCritters = p.city.filter((c) => { const d = EVERDELL_CARD_MAP[c.defId]; return d?.kind === 'critter' && d.unique; }).length;
    const commonCritters = p.city.filter((c) => { const d = EVERDELL_CARD_MAP[c.defId]; return d?.kind === 'critter' && !d.unique; }).length;
    const uniqueConst = p.city.filter((c) => { const d = EVERDELL_CARD_MAP[c.defId]; return d?.kind === 'construction' && d.unique; }).length;
    const commonConst = p.city.filter((c) => { const d = EVERDELL_CARD_MAP[c.defId]; return d?.kind === 'construction' && !d.unique; }).length;
    const purples = p.city.filter((c) => EVERDELL_CARD_MAP[c.defId]?.category === 'purple').length;

    for (const c of p.city) {
      if (c.defId === 'theater') prosperity += uniqueCritters;
      else if (c.defId === 'school') prosperity += commonCritters;
      else if (c.defId === 'castle') prosperity += commonConst;
      else if (c.defId === 'palace') prosperity += uniqueConst;
      else if (c.defId === 'ever-tree') prosperity += purples;
      else if (c.defId === 'architect') prosperity += Math.min(6, p.resources.resin + p.resources.pebble);
      else if (c.defId === 'king') prosperity += p.achievedBasicEvents.length + p.achievedSpecialEvents.length * 2;
      else if (c.defId === 'gatherer' && harvesters > 0 && gatherers > 0) prosperity += 3;
    }

    const basicEvents = p.achievedBasicEvents.length * 3;
    const specialEvents = p.achievedSpecialEvents.reduce((s, eid) => {
      if (eid === 'e-14900') return s + 9;
      if (eid === 'e-14901') return s + 3;
      if (eid === 'e-14910') return s + 4;
      if (eid === 'e-14909' || eid === 'e-14912') return s + 5;
      if (eid === 'e-14902') return s + 3 * (p.city.find((c) => c.defId === 'cemetery')?.workers.length ?? 0);
      if (eid === 'e-14915') return s + 3 * (p.city.find((c) => c.defId === 'monastery')?.workers.length ?? 0);
      if (eid === 'e-14906') return s + 2 * (p.city.find((c) => c.defId === 'chapel')?.vpTokens ?? 0);
      if (eid === 'e-43000') {
        const pairs = state.players.reduce((acc, pl) => acc + Math.min(pl.city.filter((c) => c.defId === 'harvester').length, pl.city.filter((c) => c.defId === 'gatherer').length), 0);
        return s + pairs * 3;
      }
      return s + 6;
    }, 0);

    const journey = p.journeySlots.reduce((s, v) => s + v, 0);
    const total = cardsBase + vpTokens + prosperity + basicEvents + specialEvents + journey;

    return {
      playerId: p.id,
      name: p.name,
      cardsBase,
      vpTokens,
      prosperity,
      basicEvents,
      specialEvents,
      journey,
      total,
      eventsCount: p.achievedBasicEvents.length + p.achievedSpecialEvents.length,
      leftoverResources: totalResources(p.resources),
    };
  });
}

export { RESOURCE_LIST };
