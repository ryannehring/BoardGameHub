import { createSeededRng } from '../../hub/random';
import { RESOURCE_LIST } from './assets';
import { questionOf, type Form, type Pick } from './choices';
import { BASIC_EVENTS, EVERDELL_CARD_MAP, SPECIAL_EVENT_MAP } from './data';
import { applyEverdellAction } from './engine';
import {
  citySpacesUsed,
  countOf,
  defOf,
  emptyBag,
  eventMissing,
  eventOwner,
  findFreeOccupationCard,
  foolTargets,
  handRoom,
  hasCardInCity,
  isPairedHarvester,
  missingFor,
  placeBlocked,
  placesFor,
  playBlocked,
  samePlace,
  scoreOf,
  takersOfGoods,
  totalResources,
  waysToPlay,
  type PayWay,
} from './rules';
import type { EverdellAction, EverdellAnswer, EverdellPlayer, EverdellState, PayPlan, PendingChoice, PlaceRef, Resource, ResourceBag, Season } from './types';

/** How much of the year is left, and how often green cards will pay again. */
const LEFT: Record<Season, number> = { winter: 1, spring: 0.8, summer: 0.55, autumn: 0.15, finished: 0 };
const HARVESTS: Record<Season, number> = { winter: 2, spring: 1, summer: 1, autumn: 0, finished: 0 };
const UNIT: ResourceBag = { twig: 0.8, resin: 0.95, pebble: 1.15, berry: 0.95 };
const WORKER = 2.2;
/** What cards are worth besides their points, over a whole year. */
const HELP: Record<string, number> = {
  dungeon: 2.5, courthouse: 3.5, historian: 2.5, shopkeeper: 3, judge: 1.5, crane: 2, innkeeper: 2,
  inn: 2, queen: 4, lookout: 2, monastery: 4, cemetery: 5, university: 2, 'post-office': 2, chapel: 2.5, storehouse: 0.5,
  theater: 3, school: 3, castle: 3, palace: 3, 'ever-tree': 3, king: 3, architect: 3,
};

/** What a green card brings each time it pays, about. */
function harvest(p: EverdellPlayer, defId: string): number {
  switch (defId) {
    case 'farm': case 'resin-refinery': return 0.95;
    case 'mine': return 1.15;
    case 'twig-barge': return 1.6;
    case 'general-store': return hasCardInCity(p, 'farm') ? 1.9 : 0.95;
    case 'barge-toad': return 1.4 * p.city.filter((c) => c.defId === 'farm').length;
    case 'storehouse': return 1.4;
    case 'harvester': return isPairedHarvester(p) ? 1 : 0.3;
    case 'fairgrounds': return 1;
    case 'teacher': return 0.6;
    case 'chip-sweep': case 'miner-mole': return 1.2;
    case 'woodcarver': case 'doctor': return 1.2;
    case 'monk': return 2;
    case 'peddler': return 0.4;
    default: return 0;
  }
}

/** What this card would add to the city. */
const cardWorth = (p: EverdellPlayer, defId: string): number =>
  (EVERDELL_CARD_MAP[defId]?.baseVp ?? 0) + (HARVESTS[p.season] + 0.8) * harvest(p, defId) + LEFT[p.season] * (HELP[defId] ?? 0);

/** What it is good for to have this card within reach. */
function chance(state: EverdellState, p: EverdellPlayer, defId: string): number {
  const def = EVERDELL_CARD_MAP[defId];
  if (!def || playBlocked(state, p, def)) return 0;
  if (def.id === 'fool') return 1.2;
  const free = !!findFreeOccupationCard(p, def);
  const price = free ? 0 : RESOURCE_LIST.reduce((n, r) => n + def.cost[r] * UNIT[r], 0) * (0.35 + 0.5 * LEFT[p.season]);
  return Math.max(0, cardWorth(p, defId) - price) * (free ? 1 : 0.6 ** totalResources(missingFor(p.resources, def.cost)));
}

/** How well a player stands, in points. */
function worth(state: EverdellState, p: EverdellPlayer): number {
  let sum = scoreOf(state, p).total;
  if (p.season === 'finished') return sum;
  const left = LEFT[p.season];
  for (const r of RESOURCE_LIST) sum += UNIT[r] * (0.1 + 1.25 * left) * ((1 - 0.86 ** p.resources[r]) / 0.14);
  sum += p.hand.length * 0.4 * left + p.availableWorkers * WORKER;
  for (const c of p.city) sum += HARVESTS[p.season] * harvest(p, c.defId) + left * (HELP[c.defId] ?? 0);
  const chances = [...p.hand, ...state.meadow].map((id) => (id ? chance(state, p, id) : 0)).sort((a, b) => b - a);
  sum += 0.6 * chances[0] + 0.35 * (chances[1] ?? 0) + 0.2 * (chances[2] ?? 0);
  for (const { id, needs } of BASIC_EVENTS) {
    if (!eventOwner(state, id)) sum += 1.1 * Math.min(1, countOf(p, needs.category) / needs.count) ** 2;
  }
  for (const id of state.specialEventIds) {
    if (eventOwner(state, id)) continue;
    const { needs } = SPECIAL_EVENT_MAP[id];
    sum += !eventMissing(p, id) ? 3 : needs.length ? needs.filter((c) => hasCardInCity(p, c)).length : 0;
  }
  return sum - Math.max(0, citySpacesUsed(p.city) - 11) * left;
}

const withGoods = (p: EverdellPlayer, r: Resource, n: number): EverdellPlayer => ({ ...p, resources: { ...p.resources, [r]: p.resources[r] + n } });

/** Takes the most useful resources, or gives up the least useful ones. */
function chooseGoods(state: EverdellState, me: EverdellPlayer, have: ResourceBag, count: number, sign: 1 | -1): ResourceBag {
  const goods = emptyBag();
  let after = me;
  for (let i = 0; i < count; i++) {
    const open = RESOURCE_LIST.filter((r) => goods[r] < have[r]).map((r) => ({ r, value: worth(state, withGoods(after, r, sign)) }));
    if (!open.length) break;
    const { r } = open.reduce((a, b) => (b.value > a.value ? b : a));
    goods[r] += 1;
    after = withGoods(after, r, sign);
  }
  return goods;
}

const poorest = (state: EverdellState, ids: string[] | undefined): string | undefined =>
  ids?.length ? [...ids].sort((a, b) => scoreOf(state, state.players.find((p) => p.id === a)!).total - scoreOf(state, state.players.find((p) => p.id === b)!).total)[0] : undefined;

function planFor(state: EverdellState, me: EverdellPlayer, defId: string, way: PayWay): PayPlan {
  if (defId === 'fool') {
    // Where he hurts most.
    const to = [...foolTargets(state, me.id)].sort((a, b) => scoreOf(state, b).total - scoreOf(state, a).total)[0];
    return { ...way.plan, targetOpponentId: to?.id };
  }
  return defId === 'shepherd' ? { ...way.plan, targetOpponentId: poorest(state, takersOfGoods(state, me.id).map((p) => p.id)) } : way.plan;
}

/** The first thing that is allowed. */
function anyAnswer(form: Form): EverdellAnswer {
  const to = 'takers' in form ? form.takers?.[0] : undefined;
  switch (form.type) {
    case 'bundles': return { resource: form.options[0]?.resource };
    case 'goods': {
      const goods = emptyBag();
      for (const r of RESOURCE_LIST) goods[r] = Math.min(form.have[r], form.min - totalResources(goods));
      return { to, goods };
    }
    case 'amount': return { to, amount: 1 };
    case 'cards': return { to, cards: form.picks.filter((p) => !p.why).slice(0, form.min).map((p) => p.key) };
    case 'places': return { place: form.places.find((p) => !p.why)?.place };
    case 'pile': return { pile: form.deck ? 'deck' : 'discard' };
    default: return {};
  }
}

/** What a place brings, about, without trying it out. */
function placeWorth(state: EverdellState, me: EverdellPlayer, place: PlaceRef): number {
  const card = Math.min(1, handRoom(me)) * (0.25 + 0.4 * LEFT[me.season]);
  if (place.zone === 'basic') {
    const table: Record<string, number> = { '3-twigs': 2.1, '2-twigs-1-card': 1.5 + card, '2-resin': 1.8, '1-resin-1-card': 0.95 + card, '2-cards-1-vp': 1 + 2 * card, '1-pebble': 1.15, '1-berry-1-card': 0.95 + card, '1-berry': 0.95 };
    return table[place.id] ?? 0;
  }
  if (place.zone === 'forest') {
    const table: Record<string, number> = { 'f-15000': 1.2 + 2 * card, 'f-15001': 2.7, 'f-15002': 1.9 + card, 'f-15003': 2.3, 'f-15004': 1 + 2 * card, 'f-15005': 2 + card, 'f-15006': 2.7, 'f-15007': 1 + card, 'f-15008': me.hand.length ? 2 : 0, 'f-15009': 2.7, 'f-15010': 1.15 + 3 * card };
    return table[place.id] ?? 0;
  }
  if (place.zone === 'event') return 4;
  if (place.zone === 'journey') return Number(place.id) - me.hand.length * card * 0.3;
  return 1.5;
}

function answerFor(state: EverdellState, q: PendingChoice): EverdellAnswer {
  const me = state.players.find((p) => p.id === q.playerId)!;
  const { form } = questionOf(state, q);
  const late = me.season === 'autumn';
  const to = 'takers' in form ? poorest(state, form.takers) : undefined;
  const keep = (id: string) => 0.2 + chance(state, me, id);
  const lowest = (picks: Pick[], value: (p: Pick) => number) => [...picks].filter((p) => !p.why).sort((a, b) => value(a) - value(b));
  const keys = (picks: Pick[]) => picks.map((p) => p.key);
  const inCity = (p: Pick) => {
    const card = me.city.find((c) => c.uid === p.key)!;
    return cardWorth(me, p.defId) + card.vpTokens - (q.kind === 'ruins-target' || q.kind === 'university' ? totalResources(defOf(card)!.cost) * 0.8 : 0);
  };

  switch (form.type) {
    case 'bundles': {
      const best = form.options.map((o) => ({ o, value: worth(state, withGoods(me, o.resource, o.count)) })).reduce((a, b) => (b.value > a.value ? b : a));
      return { resource: best.o.resource };
    }
    case 'goods': {
      if (!form.own) return { goods: chooseGoods(state, me, form.have, form.max, 1) };
      if (q.kind === 'swap-goods') {
        const given = chooseGoods(state, me, form.have, 1, -1);
        const worst = RESOURCE_LIST.find((r) => given[r])!;
        const after = withGoods(me, worst, -1);
        const gain = Math.max(...RESOURCE_LIST.map((r) => worth(state, withGoods(after, r, 1)))) - worth(state, me);
        return gain > 0.2 ? { goods: given } : {};
      }
      if (q.kind === 'management') {
        const goods = emptyBag();
        for (const r of ['pebble', 'resin', 'twig', 'berry'] as const) goods[r] = Math.min(form.have[r], form.max - totalResources(goods));
        return { goods };
      }
      return { to, goods: chooseGoods(state, me, form.have, form.max, -1) };
    }
    case 'amount': {
      const value = (n: number) => n * form.worth + worth(state, withGoods(me, form.resource, -n));
      let amount = 0;
      for (let n = 1; n <= form.max; n++) if (value(n) > value(amount)) amount = n;
      return amount ? { to, amount } : {};
    }
    case 'cards': {
      const hand = lowest(form.picks, (p) => keep(p.defId));
      switch (q.kind) {
        case 'haven-discard': {
          const spare = hand.filter((p) => late || keep(p.defId) < 0.9).length + q.discarded;
          return { cards: keys(hand.slice(0, Math.max(0, spare - (spare % 2) - q.discarded))) };
        }
        case 'discard-draw': return { cards: keys(hand.slice(0, Math.min(form.max, Math.max(1, handRoom(me))))) };
        case 'discard-for-vp': case 'scholars': return { cards: keys(hand.slice(0, form.max).filter((p) => late || keep(p.defId) < 1.6)) };
        case 'refill-hand': return { cards: keys(hand.filter((p) => keep(p.defId) < 0.7)) };
        case 'scrolls': return { cards: keys(hand.filter((p) => !late && keep(p.defId) > 2).slice(0, form.max)) };
        case 'summer-meadow': case 'teacher': return { to, cards: keys(hand.reverse().slice(0, form.max)) };
        case 'copy-green': {
          const owner = (p: Pick) => state.players.find((o) => o.city.some((c) => c.uid === p.key))!;
          return { cards: keys(lowest(form.picks, (p) => -harvest(owner(p), p.defId)).slice(0, 1)) };
        }
        case 'thieves': return { cards: keys(lowest(form.picks, inCity).filter((p) => inCity(p) < 3).slice(0, form.max)) };
        case 'ruins-target': case 'university': case 'croak-wart': return { cards: keys(lowest(form.picks, inCity).slice(0, form.min)) };
        default: return { to, cards: keys(hand.slice(0, q.kind === 'discard-for-any' ? form.max : form.min)) };
      }
    }
    case 'play': {
      const best = lowest(form.picks.filter((p) => p.ways), (p) => -(p.defId === 'fool' ? 1.5 : cardWorth(me, p.defId)))[0];
      return best && (cardWorth(me, best.defId) > 0 || best.defId === 'fool') ? { cards: [best.key], plan: planFor(state, me, best.defId, best.ways![0]) } : {};
    }
    case 'places': {
      const [best] = form.places.filter((p) => !p.why).sort((a, b) => placeWorth(state, me, b.place) - placeWorth(state, me, a.place));
      if (q.kind === 'copy-place' && q.source === 'clock-tower' && placeWorth(state, me, best.place) < 1.3) return {};
      return { place: best.place };
    }
    case 'move': {
      const [to] = form.to.filter((p) => !p.why).sort((a, b) => placeWorth(state, me, b.place) - placeWorth(state, me, a.place));
      const from = form.from.find((p) => !samePlace(p, to.place));
      return from ? { from, place: to.place } : {};
    }
    case 'pile': return { pile: form.deck ? 'deck' : 'discard' };
  }
}

/** Plays a turn to its end in the head, to see how it leaves the player. */
function outcome(state: EverdellState, action: EverdellAction, id: string): number {
  let after = applyEverdellAction(state, action);
  for (let i = 0; after.pending?.playerId === id && after.phase === 'playing' && i < 12; i++) after = applyEverdellAction(after, { type: 'answer', ...answerFor(after, after.pending) });
  return worth(after, after.players.find((p) => p.id === id)!);
}

/** The computer does not know what comes from the pile. It thinks with these, which also is less to copy for each idea. */
const SOME_CARDS = ['farm', 'monk', 'inn', 'peddler', 'mine', 'wanderer', 'crane', 'teacher', 'storehouse', 'harvester', 'school', 'woodcarver'];

export function chooseEverdellAiAction(state: EverdellState): EverdellAction {
  if (state.pending) return { type: 'answer', ...answerFor(state, state.pending) };
  const me = state.players[state.activePlayerIndex];
  const table = { ...state, log: [], deck: SOME_CARDS, discard: [] };
  const now = worth(state, me);
  // A relaxed computer player does not always see the best move.
  const { next } = createSeededRng((state.seed + state.nextLogId * 131) | 0);
  const slip = () => (me.aiDifficulty === 'casual' ? next() * 4 : 0);
  let best: { action: EverdellAction; gain: number } | null = null;
  let workerHelps = false;
  const consider = (action: EverdellAction, bonus = 0) => {
    let gain: number;
    try { gain = outcome(table, action, me.id) - now + bonus; } catch { return; }
    if (bonus && gain > 0.3) workerHelps = true;
    gain -= slip();
    if (!best || gain > best.gain) best = { action, gain };
  };
  if (me.availableWorkers > 0) {
    for (const place of placesFor(state, me.id)) if (!placeBlocked(state, me, place)) consider({ type: 'place', place }, WORKER);
  }
  const cards = [...me.hand.map((id, index) => ({ source: 'hand' as const, index, id })), ...state.meadow.map((id, index) => ({ source: 'meadow' as const, index, id }))];
  for (const { source, index, id } of cards) {
    const def = EVERDELL_CARD_MAP[id ?? ''];
    if (def) for (const way of waysToPlay(state, me, def).ways.slice(0, 2)) consider({ type: 'play-card', source, index, ...planFor(state, me, def.id, way) });
  }
  const found = best as { action: EverdellAction; gain: number } | null;
  // A slip may cost points, but nobody ends the year while a worker still helps.
  if (found && (found.gain > 0.3 || (me.availableWorkers > 0 && (me.season !== 'autumn' || workerHelps)))) return found.action;
  return me.availableWorkers === 0 || me.season === 'autumn' ? { type: 'prepare-season' } : { type: 'place', place: { zone: 'basic', id: '2-cards-1-vp' } };
}

/** The next step of the computer. If its idea is refused, it does something simpler. */
export function playComputer(state: EverdellState): EverdellState {
  const me = state.players[state.activePlayerIndex];
  const ideas: (() => EverdellAction)[] = state.pending
    ? [() => chooseEverdellAiAction(state), () => ({ type: 'answer' }), () => ({ type: 'answer', ...anyAnswer(questionOf(state, state.pending!).form) })]
    : [
        () => chooseEverdellAiAction(state),
        ...(me.availableWorkers > 0 ? placesFor(state, me.id).map((place) => (): EverdellAction => ({ type: 'place', place })) : []),
        () => ({ type: 'prepare-season' }),
      ];
  for (const idea of ideas) {
    try { return applyEverdellAction(state, idea()); } catch { /* the next one */ }
  }
  return state;
}
