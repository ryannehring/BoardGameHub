/**
 * The computer players. They know what a person in their seat knows: everything hidden is replaced by an
 * average card (`blur`), then they try out what they could do and take what leaves them best off (`standing`).
 */
import { createSeededRng } from '../../hub/random';
import { COUNCIL_IDS, HQ_CARDS, LOCATION_ORDER, LOCATIONS, REGION_IDS, REGIONS } from './data';
import { applyOkcAction, forecast } from './engine';
import { nextStep, placeWorth, Power, powerFor, usablePowers, wants } from './powers';
import {
  currentRegion,
  getCardCommands,
  getCardLore,
  getCardTraits,
  getCardVotes,
  getCouncilVotes,
  getEffectiveCardDef,
  placedCards,
  playerOf,
  rivalsOf,
  supportersIn,
  whoMustAct,
  whyNotSteal,
} from './rules';
import { CardInstance, LocationId, OkcAction, OkcPlayerState, OkcState, RegionId, Step } from './types';

/** Stands for a card that this player cannot see. */
const AVERAGE = 'uprising_cap6';

/** The computer seat that has to do something now. */
export const computerToMove = (state: OkcState): string | null =>
  whoMustAct(state).find((id) => playerOf(state, id).isAi) ?? null;

/** What this player knows about the match. */
function blur(state: OkcState, id: string): OkcState {
  const world = structuredClone(state);
  world.rng = (state.rng ^ 0x5bd1e995) >>> 0;
  const hide = (cards: CardInstance[]) => cards.forEach((c) => (c.defId = AVERAGE));
  for (const p of world.players) {
    hide(p.deck);
    if (p.id === id) continue;
    hide(p.hand);
    if (p.bidCard && world.phase === 'spring_bids') hide([p.bidCard]);
    hide(placedCards(world, p.id).filter(({ rc }) => !rc.revealed).map(({ rc }) => rc.card));
  }
  return world;
}

// ---------------------------------------------------------------------------
// How good a position is. 3 is about as much as 1 Influence.

const strengthOf = (card: CardInstance) => getEffectiveCardDef(card).strength;

/** What winning here now would bring. */
function regionWorth(state: OkcState, me: OkcPlayerState, region: RegionId): number {
  const eclipse = state.regionAttachments[region].some((a) => a.defId === 'wkg_sudden_eclipse');
  return Math.max(
    ...REGIONS.find((r) => r.id === region)!.locations.map((place) => {
      const herald =
        me.heraldLocation === place && !state.unnaturalAbundanceThisRound
          ? 3 * (1 + rivalsOf(state, me.id).filter((r) => r.heraldLocation === place && r.influence > 0).length) +
            2 * getCouncilVotes(state, 'relics', me.id)
          : 0;
      return (eclipse ? 0 : 2 * placeWorth(state, me, place)) + herald;
    }),
  );
}

/** How likely it is to win here, from 0 to 1. */
function chance(state: OkcState, id: string, region: RegionId): number {
  const { totalOf, lowestWins } = forecast(state, region);
  const mine = totalOf(id);
  if (mine <= 0) return 0;
  const theirs = rivalsOf(state, id).map((r) => totalOf(r.id)).filter((n) => n > 0);
  if (!theirs.length) return 0.97;
  const lead = lowestWins ? Math.min(...theirs) - mine : mine - Math.max(...theirs);
  return 1 / (1 + Math.exp(-lead / (region === currentRegion(state) ? 1.5 : 3)));
}

/** Everything a player owns, for the years that are left. */
function wealth(state: OkcState, p: OkcPlayerState): number {
  const left = state.maxRounds - state.round;
  const thisYear = state.phase === 'autumn_actions' ? 0 : 0.6;
  const future = left + thisYear;
  const site = p.siteOfPowerCards.length + p.siteOfPowerHqs.length;
  let sum = 3 * p.influence + p.lore * (site === 0 ? 1.5 : left > 0 ? 1.4 : 0.1);
  if (future === 0) return sum;

  const card = (c: CardInstance) => {
    const def = getEffectiveCardDef(c);
    const plain = 0.5 + 0.22 * def.strength + 0.3 * (def.lore + def.votes + def.commands.length);
    return Math.max(plain, def.loreCost ? 1.4 * def.loreCost + 1 : 0);
  };
  const cards = (list: CardInstance[], share: number) => list.reduce((n, c) => n + card(c) * share, 0);
  const later = left > 0 ? 0.4 : 0;
  sum += cards(p.hand, Math.min(1, future)) + cards(p.deck, later) + cards(p.discard, later);
  for (const { rc } of placedCards(state, p.id)) sum += card(rc.card) * (rc.card.deployInfluence > 0 ? 1.3 : later);
  for (const slot of p.occupiedKingdom) {
    sum += 0.5 * wants(state, p, slot.kingdomDefId) + (slot.occupyingCard ? 0.3 * card(slot.occupyingCard) : 0);
  }
  for (const { defId } of p.supplyKingdom) sum += 0.5 * wants(state, p, defId);
  for (const place of LOCATION_ORDER) {
    for (const a of state.locationAttachments[place]) if (a.ownerId === p.id) sum += 0.5 * wants(state, p, a.defId);
  }
  sum += 2 * p.handSize * Math.min(left, 2);
  for (let n = 0; n < p.supportersReady; n++) sum += n < left ? 1.1 : 0.3;
  sum += p.hqs.reduce((n, h) => n + 1.4 * HQ_CARDS[h.defId].loreCost + 1.5 * left, 0);
  for (const t of p.tactics) if (!t.exhausted && !t.burned) sum += t.markers > 0 ? 0.6 * t.markers : 1.5;
  if (state.favourHolderId === p.id) sum += 0.9 * state.favourUses;
  if (left > 0) {
    for (const council of COUNCIL_IDS) sum += 1.2 * getCouncilVotes(state, council, p.id);
    for (const place of LOCATION_ORDER) sum += 0.6 * (p.secretMarkersByLocation[place] ?? 0);
  }
  return sum;
}

function standing(state: OkcState, id: string): number {
  const me = playerOf(state, id);
  const rivals = rivalsOf(state, id);
  let sum = wealth(state, me) - (0.6 * rivals.reduce((n, r) => n + wealth(state, r), 0)) / rivals.length;
  if (state.phase.startsWith('spring') || state.phase.startsWith('summer')) {
    const done = state.clashOrder ? state.currentClashIndex + (state.phase === 'summer_claim_reward' ? 1 : 0) : 0;
    const open = state.clashOrder ? state.clashOrder.slice(done) : REGION_IDS;
    for (const region of open) {
      sum += chance(state, id, region) * regionWorth(state, me, region);
      if (state.regionAttachments[region].some((a) => a.defId === 'wkg_sudden_eclipse' && a.ownerId === id)) sum += 4;
    }
  }
  return sum;
}

// ---------------------------------------------------------------------------
// Answering the steps of a power

/** Some sensible answers to one step, the best liked one first. */
function answersTo(step: Step, wide: number): string[][] {
  if (step.max === 0) return [[]];
  const liked = [...step.choices].sort((a, b) => (b.worth ?? 0.5) - (a.worth ?? 0.5));
  if (step.max === 1) {
    const few = liked.slice(0, wide).map((c) => [c.id]);
    if (step.min > 0) return few;
    return (liked[0].worth ?? 0.5) > 0 ? [...few, []] : [[], ...few];
  }
  const good = liked.filter((c) => (c.worth ?? 0.5) > 0).slice(0, step.max);
  const least = liked.slice(0, step.min);
  const many = good.length > step.min ? good : least;
  return (many === least ? [least] : [many, least]).map((picks) => picks.map((c) => c.id)).slice(0, wide);
}

function waysToUse(power: Power, wide: number): string[][][] {
  const ways: string[][][] = [];
  const walk = (given: string[][], width: number) => {
    const { step, picks } = nextStep(power, given);
    if (!step) ways.push(picks);
    else for (const answer of answersTo(step, width)) walk([...picks, answer], Math.max(1, width - 2));
  };
  walk([], wide);
  return ways;
}

const use = (me: { id: string }, power: string, picks: string[][]): OkcAction => ({
  type: 'USE_POWER',
  playerId: me.id,
  power,
  picks,
});

/** The way everybody would answer at first sight. */
const firstWay = (state: OkcState, id: string, power: string) =>
  waysToUse(powerFor(state, playerOf(state, id), power)!, 1)[0];

/** Open questions are answered at once, to see where a move leads. */
function answerAll(state: OkcState): OkcState {
  let now = state;
  for (let i = 0; i < 8 && now.questions?.length; i++) {
    const { id, playerId } = now.questions[0];
    now = applyOkcAction(now, use({ id: playerId }, `q:${id}`, firstWay(now, playerId, `q:${id}`)));
  }
  return now;
}

/** These only allow another card to do something: what counts is that next move. */
const LEADS_TO_A_COMMAND = [
  'tactic:tac_safehouses',
  'tactic:tac_sea_lanes',
  'hq:hq_door_in_the_night',
  'kingdom:kg_swansong_horn',
  'kingdom:kg_smugglers_pass',
];

/** What a player could do in this phase, besides stopping. */
function options(world: OkcState, me: OkcPlayerState, wide: number): OkcAction[] {
  const list: OkcAction[] = usablePowers(world, me).flatMap((id) =>
    waysToUse(powerFor(world, me, id)!, wide).map((picks) => use(me, id, picks)),
  );
  if (world.phase === 'spring_actions' && me.supportersReady > 0) {
    for (const region of REGION_IDS) list.push({ type: 'PLACE_SUPPORTERS', playerId: me.id, region, count: 1 });
  }
  if (world.phase === 'autumn_actions') {
    if (!me.governedThisRound) {
      for (const card of me.hand.filter((c) => getCardVotes(world, me, c) > 0)) {
        for (const council of COUNCIL_IDS) list.push({ type: 'AUTUMN_GOVERN', playerId: me.id, cardUid: card.uid, council });
      }
    }
    if (!me.journeyedThisRound) {
      const cards = [...me.hand, ...placedCards(world, me.id).map(({ rc }) => rc.card)];
      for (const card of cards.filter((c) => getCardLore(world, me, c) > 0)) {
        list.push({ type: 'AUTUMN_JOURNEY', playerId: me.id, cardUid: card.uid });
      }
    }
  }
  return list;
}

// ---------------------------------------------------------------------------
// The choices of a year

function chooseBid(state: OkcState, me: OkcPlayerState, strong: boolean, random: () => number): string {
  const byStrength = [...me.hand].sort((a, b) => strengthOf(b) - strengthOf(a));
  if (strong) {
    // a Champion steals whatever its guard is
    const champion = me.hand.find((c) => getEffectiveCardDef(c).archetype === 'champion');
    const loot = rivalsOf(state, me.id).flatMap((r) =>
      r.occupiedKingdom.flatMap((s, i) => (champion && !whyNotSteal(state, me, champion, r, i) ? [wants(state, me, s.kingdomDefId)] : [])),
    );
    if (champion && Math.max(0, ...loot) >= 9) return champion.uid;
  }
  // the best cards are for the battles
  const from = me.occupiedKingdom.length < 2 ? 1 : 3;
  const index = from + Math.floor(random() * (strong ? 2 : 3)) - (strong ? 0 : 1);
  return byStrength[Math.min(byStrength.length - 1, index)].uid;
}

function choosePlace(state: OkcState, me: OkcPlayerState, strong: boolean, random: () => number): LocationId {
  const score = (place: LocationId) => {
    const { region } = LOCATIONS[place];
    const meet = rivalsOf(state, me.id).filter((r) => r.heraldLocation === place && r.influence > 0).length;
    const near = rivalsOf(state, me.id).filter((r) => r.heraldLocation && LOCATIONS[r.heraldLocation].region === region).length;
    const mine = placedCards(state, me.id).filter((c) => c.region === region).length;
    const lore = place === 'wilderness' && me.lore < 3 ? 0.6 : 0;
    return placeWorth(state, me, place) + (strong ? 0.9 * meet - 0.7 * near : 0) + mine + lore + 1.6 * random();
  };
  return LOCATION_ORDER.map((place) => ({ place, score: score(place) })).sort((a, b) => b.score - a.score)[0].place;
}

/** Tries every way to lay three cards against what rivals usually have. */
function layCards(state: OkcState, me: OkcPlayerState, strong: boolean, random: () => number): Partial<Record<RegionId, string>> {
  const n = Math.min(3, me.hand.length);
  const might = (card: CardInstance) => {
    const commands = getCardCommands(state, me, card);
    return (
      strengthOf(card) +
      (commands.includes('deadly') ? 4 : 0) +
      (commands.includes('ambush') && me.hand.length > 3 ? 4 : 0) +
      (getCardTraits(state, me, card).includes('invulnerable') ? 1 : 0)
    );
  };
  const fields = REGION_IDS.map((region) => {
    const { totalOf } = forecast(state, region);
    const rival = Math.max(...rivalsOf(state, me.id).map((r) => totalOf(r.id) + (state.regionCards[region].some((c) => c.ownerId === r.id && !c.revealed) ? 0 : 6)));
    return { region, lead: totalOf(me.id) - rival - 0.8 * (state.players.length - 2), worth: regionWorth(state, me, region) };
  });
  let best: { score: number; laid: Partial<Record<RegionId, string>> } = { score: -Infinity, laid: {} };
  const walk = (at: number, laid: Partial<Record<RegionId, string>>, used: string[], score: number) => {
    if (used.length === n || at === 3) {
      if (used.length < n) return;
      const total = score + (strong ? 0.8 : 5) * random();
      if (total > best.score) best = { score: total, laid };
      return;
    }
    const { region, lead, worth } = fields[at];
    for (const card of me.hand) {
      if (used.includes(card.uid)) continue;
      const wins = worth / (1 + Math.exp(-(lead + might(card)) / 3));
      walk(at + 1, { ...laid, [region]: card.uid }, [...used, card.uid], score + wins);
    }
    if (n < 3) walk(at + 1, laid, used, score);
  };
  walk(0, {}, [], 0);
  return best.laid;
}

export function chooseAiAction(state: OkcState): OkcAction | null {
  const id = computerToMove(state);
  if (!id) return null;
  const world = blur(state, id);
  const me = playerOf(world, id);
  // whoever is away for a while should not fall behind
  const strong = me.aiDifficulty === 'veteran' || Boolean(me.standIn);
  const seat = state.players.findIndex((p) => p.id === id);
  const { next: random } = createSeededRng((state.seed ^ Math.imul(state.round * 97 + state.log.length * 13 + seat + 1, 0x9e3779b1)) >>> 0);

  const asked = world.questions?.find((q) => q.playerId === id);
  if (asked) return use(me, `q:${asked.id}`, firstWay(world, id, `q:${asked.id}`));

  switch (world.phase) {
    case 'spring_bids':
      return { type: 'SUBMIT_BID', playerId: id, cardUid: chooseBid(world, me, strong, random) };
    case 'spring_heralds':
      return { type: 'PLACE_HERALD', playerId: id, location: choosePlace(world, me, strong, random) };
    case 'spring_region_cards':
      return { type: 'SUBMIT_REGION_CARDS', playerId: id, assignments: layCards(world, me, strong, random) };
    case 'summer_clash_order': {
      const order = [...REGION_IDS].sort((a, b) => chance(world, id, b) - chance(world, id, a));
      return { type: 'SET_CLASH_ORDER', playerId: id, order: order as [RegionId, RegionId, RegionId] };
    }
    case 'summer_clash_tiebreak': {
      const best = [...me.hand].sort((a, b) => strengthOf(b) - strengthOf(a))[0];
      return { type: 'SUBMIT_TIEBREAK', playerId: id, cardUid: best && strengthOf(best) >= 3 ? best.uid : null };
    }
  }

  const stop: OkcAction = world.phase === 'spring_resolve_bids' ? { type: 'KEEP_BID', playerId: id } : { type: 'PASS_STEP', playerId: id };
  const worthOf = (action: OkcAction): number => {
    const after = applyOkcAction(world, action);
    if (after === world) return -Infinity;
    const calm = answerAll(after);
    let value = standing(calm, id);
    if (action.type === 'USE_POWER' && LEADS_TO_A_COMMAND.includes(action.power)) {
      const then = playerOf(calm, id);
      for (const power of usablePowers(calm, then).filter((p) => p.startsWith('cmd:'))) {
        for (const picks of waysToUse(powerFor(calm, then, power)!, 2)) {
          value = Math.max(value, standing(answerAll(applyOkcAction(calm, use(then, power, picks))), id));
        }
      }
    }
    return value;
  };
  const now =
    world.phase === 'summer_claim_reward'
      ? -Infinity
      : world.phase === 'spring_resolve_bids'
        ? worthOf(stop)
        : standing(world, id);
  // small gains are not worth a card; an easy rival also misses some of the good ones
  let best: { action: OkcAction; value: number } = { action: stop, value: now + (strong ? 0.3 : 0.8) };
  for (const action of options(world, me, strong ? 4 : 3)) {
    const value = worthOf(action) + (strong ? 0.2 : 2) * (random() - 0.5);
    if (value > best.value) best = { action, value };
  }
  return best.action;
}

/** What is always allowed, the least first: a computer player never stands still. */
function simplest(state: OkcState, id: string): OkcAction[] {
  const me = playerOf(state, id);
  const least = (power: string): OkcAction[] => {
    const rule = powerFor(state, me, power);
    if (!rule) return [];
    let picks: string[][] = [];
    for (;;) {
      const next = nextStep(rule, picks);
      picks = next.picks;
      if (!next.step) return [use(me, power, picks)];
      picks = [...picks, next.step.choices.slice(0, next.step.min).map((c) => c.id)];
    }
  };
  if (state.questions?.length) return state.questions.filter((q) => q.playerId === id).flatMap((q) => least(`q:${q.id}`));
  const hand = me.hand.map((c) => c.uid);
  switch (state.phase) {
    case 'spring_bids':
      return hand.map((cardUid) => ({ type: 'SUBMIT_BID', playerId: id, cardUid }));
    case 'spring_resolve_bids':
      return [{ type: 'KEEP_BID', playerId: id }];
    case 'spring_heralds':
      return [{ type: 'PLACE_HERALD', playerId: id, location: 'battlefield' }];
    case 'spring_region_cards':
      return [
        {
          type: 'SUBMIT_REGION_CARDS',
          playerId: id,
          assignments: Object.fromEntries(REGION_IDS.slice(0, hand.length).map((r, i) => [r, hand[i]])),
        },
      ];
    case 'summer_clash_order':
      return [{ type: 'SET_CLASH_ORDER', playerId: id, order: ['highlands', 'plateau', 'lowlands'] }];
    case 'summer_clash_tiebreak':
      return [{ type: 'SUBMIT_TIEBREAK', playerId: id, cardUid: null }];
    case 'summer_claim_reward':
      return LOCATION_ORDER.flatMap((place) => least(`place:${place}`));
    default:
      return [{ type: 'PASS_STEP', playerId: id }];
  }
}

/** One step of the computer. When its idea is refused, it does something simpler. */
export function playComputerStep(state: OkcState): OkcState {
  const id = computerToMove(state);
  if (!id) return state;
  let idea: OkcAction | null = null;
  try {
    idea = chooseAiAction(state);
  } catch (error) {
    console.error('The computer player had no idea', error);
  }
  for (const action of [...(idea ? [idea] : []), ...simplest(state, id)]) {
    const next = applyOkcAction(state, action);
    if (next !== state) return next;
  }
  return state;
}
