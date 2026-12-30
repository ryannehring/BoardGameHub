import { COALITIONS, GIFT_COST, REGIONS, SUITS, isCourt, prizeOf } from './data';
import {
  actionBlocker,
  actorSeat,
  apply,
  armyDestinations,
  battleCap,
  battleSites,
  battleTargets,
  betrayTargets,
  buildLimit,
  buildSpots,
  courtLimit,
  cylindersInPlay,
  dominantNow,
  giftOptions,
  handLimit,
  hostageDue,
  influenceFor,
  isFavoredCard,
  playBribe,
  purchaseBlocker,
  purchaseCost,
  rulerOf,
  spyDestinations,
  taxSources,
  tribesIn,
} from './rules';
import type { Action, BattlePick, BuildPiece, Card, CourtCard, MoveStep, PamirState, PlayerState, Prompt, RegionId } from './types';

/**
 * The hub's own AI for the printed rules (Wakhan has her own, `wakhan.ts`). It only ever sends
 * actions the engine accepts and answers every prompt it is given, so AI seats play to the end.
 */

function me(state: PamirState, seat = state.active): PlayerState {
  return state.players[seat]!;
}

function cardScore(state: PamirState, person: PlayerState, card: CourtCard): number {
  let score = card.rank * 1.6;
  if (card.patriot) score += card.loyalty === person.loyalty ? 5 : -3;
  if (isFavoredCard(state, person.id, card)) score += 2;
  if (card.suit === 'political') score += 1.6;
  if (card.ability) score += 1.5;
  for (const impact of card.impacts) {
    if (impact === 'tribe') score += 2.6;
    else if (impact === 'army') score += 2.2;
    else if (impact === 'road') score += 1.6;
    else if (impact === 'spy') score += 1.6;
    else if (impact === 'leverage') score += 1.5;
    else score += 0.6;
  }
  score += card.actions.length * 1.2;
  return score;
}

const EVENT_VALUE: Record<string, number> = {
  'persian-aristocracy': 3,
  'koh-i-noor': 1.5,
  'nation-building': 2,
  'new-tactics': 1.2,
  'courtly-manners': 1,
  'conflict-fatigue': 0.5,
  nationalism: 1,
  rumor: 1,
  'persuasive-methods': 0.5,
  'pashtunwali-values': 1,
  rebuke: 1,
};

/* ------------------------------------------------------------------ prompts */

function promptAnswer(state: PamirState, prompt: Prompt): string {
  const person = me(state, prompt.seat);
  const open = prompt.options.filter((item) => !item.disabled);
  const has = (value: string) => open.some((item) => item.value === value);
  switch (prompt.kind) {
    case 'bribe':
      if (has('skip')) return 'skip';
      if (has('pay')) return 'pay';
      if (has('ask')) return 'ask';
      return 'cancel';
    case 'waive':
      return 'refuse';
    case 'road': {
      const value = (border: string) => border.split('|').reduce((sum, region) => sum + tribesIn(state, region as RegionId, person.id) + state.armies[region as RegionId][person.loyalty], 0);
      return [...open].sort((a, b) => value(b.value) - value(a.value))[0]!.value;
    }
    case 'spy': {
      const owner = (id: string) => state.players.findIndex((p) => p.court.some((card) => card.id === id));
      const theirs = open.filter((item) => owner(item.value) !== person.id);
      return (theirs[0] ?? open[0])!.value;
    }
    case 'relocate': {
      const order = ['spy:', 'road:', 'army:', 'tribe:', 'gift:'];
      return [...open].sort((a, b) => order.findIndex((p) => a.value.startsWith(p)) - order.findIndex((p) => b.value.startsWith(p)))[0]!.value;
    }
    case 'leverage': {
      const hand = open.filter((item) => item.value.startsWith('hand:'));
      if (hand.length) return hand[0]!.value;
      const court = open
        .map((item) => ({ item, card: person.court.find((card) => `court:${card.id}` === item.value)! }))
        .sort((a, b) => cardScore(state, person, a.card) - cardScore(state, person, b.card));
      return court[0]!.item.value;
    }
    case 'prize':
      return prompt.ctx.coalition === person.loyalty ? 'accept' : 'refuse';
    case 'blackmail': {
      const target = open.find((item) => item.value !== 'pass' && !person.court.some((card) => card.id === item.value));
      return (target ?? open.find((item) => item.value !== 'pass') ?? open[0])!.value;
    }
    case 'infrastructure':
      return (open.find((item) => item.value.startsWith('army:')) ?? open[0])!.value;
    case 'rumor': {
      const rivals = open.map((item) => me(state, Number(item.value))).sort((a, b) => b.vp - a.vp || b.court.filter((c) => c.patriot).length - a.court.filter((c) => c.patriot).length);
      return String(rivals[0]!.id);
    }
    case 'persuasive-methods': {
      const rivals = open.map((item) => me(state, Number(item.value))).sort((a, b) => b.hand.length - a.hand.length);
      return String(rivals[0]!.id);
    }
    case 'pashtunwali-values': {
      const weight = (suit: string) => person.court.filter((card) => card.suit === suit).reduce((sum, card) => sum + card.rank, 0);
      return [...SUITS].sort((a, b) => weight(b) - weight(a))[0]!;
    }
    case 'rebuke': {
      const harm = (region: RegionId) =>
        state.players.reduce((sum, p) => sum + (p.id === person.id ? -2 : 1) * tribesIn(state, region, p.id), 0) +
        COALITIONS.reduce((sum, c) => sum + (c === person.loyalty ? -1 : 1) * state.armies[region][c], 0);
      return [...REGIONS].sort((a, b) => harm(b) - harm(a))[0]!;
    }
    default:
      return open[0]!.value;
  }
}

/* ------------------------------------------------------------------ card actions */

function planBattle(state: PamirState, card: CourtCard): Action | null {
  const seat = state.active;
  for (const site of battleSites(state, seat)) {
    const cap = battleCap(state, seat, site, card.rank);
    const order: BattlePick['kind'][] = ['tribe', 'army', 'road', 'spy'];
    const picks = battleTargets(state, seat, site)
      .sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))
      .slice(0, cap);
    if (picks.length) return { type: 'battle', cardId: card.id, site, picks };
  }
  return null;
}

function planBuild(state: PamirState, card: CourtCard, purse: number): Action | null {
  const person = me(state);
  const spots = buildSpots(state);
  if (!spots.regions.length) return null;
  const keep = isFavoredCard(state, person.id, card) ? 0 : 2;
  const most = Math.min(buildLimit(state), Math.floor((purse - keep) / 2) * (buildLimit(state) === 6 ? 2 : 1), 3);
  if (most < 1) return null;
  const pieces: BuildPiece[] = [];
  const region = spots.regions[0]!;
  const border = spots.borders.find((item) => (state.roads[item]?.[person.loyalty] ?? 0) === 0);
  for (let i = 0; i < most; i += 1) {
    if (i === 1 && border) pieces.push({ kind: 'road', border });
    else pieces.push({ kind: 'army', region: spots.regions[i % spots.regions.length] ?? region });
  }
  return { type: 'build', cardId: card.id, pieces };
}

function planTax(state: PamirState, card: CourtCard): Action | null {
  let left: number = card.rank;
  const takes = taxSources(state)
    .sort((a, b) => (a.kind === 'player' ? 0 : 1) - (b.kind === 'player' ? 0 : 1) || b.n - a.n)
    .map((source) => {
      const n = Math.min(left, source.n);
      left -= n;
      return { ...source, n };
    })
    .filter((take) => take.n > 0);
  return takes.length ? { type: 'tax', cardId: card.id, from: { kind: 'split', takes } } : null;
}

function planMove(state: PamirState, card: CourtCard): Action | null {
  const person = me(state);
  for (const from of REGIONS) {
    if (state.armies[from][person.loyalty] < 2) continue;
    const to = armyDestinations(state, person.id, from).find((region) => tribesIn(state, region, person.id) > 0 && rulerOf(state, region) !== person.id);
    if (to) return { type: 'move', cardId: card.id, steps: [{ kind: 'army', from, to }] };
  }
  // A spy next to a card where a rival has spies moves onto it.
  for (const [owner, other] of state.players.entries()) {
    for (const [index, host] of other.court.entries()) {
      if (!host.spies.some((spy) => spy.seat === person.id)) continue;
      const dest = spyDestinations(state, person.id, { owner, index }).find(
        (spot) => spot.owner !== person.id && state.players[spot.owner]!.court[spot.index]!.spies.some((spy) => spy.seat !== person.id)
      );
      if (dest) {
        const step: MoveStep = { kind: 'spy', owner, index, dir: 1, to: dest };
        return { type: 'move', cardId: card.id, steps: [step] };
      }
    }
  }
  return null;
}

function planBetray(state: PamirState, card: CourtCard): Action | null {
  const person = me(state);
  const targets = betrayTargets(state).filter((spot) => spot.owner !== person.id);
  const best = targets.sort((a, b) => Number(prizeOf(b.card) === person.loyalty) - Number(prizeOf(a.card) === person.loyalty) || b.card.rank - a.card.rank)[0];
  if (!best) return null;
  return { type: 'betray', cardId: card.id, owner: best.owner, index: best.index, takePrize: prizeOf(best.card) === person.loyalty };
}

function planGift(state: PamirState, card: CourtCard, purse: number): Action | null {
  const open = giftOptions(state).filter((item) => !item.disabled && GIFT_COST[Number(item.value)]! <= purse - (isFavoredCard(state, state.active, card) ? 0 : 1));
  return open[0] ? { type: 'gift', cardId: card.id, space: Number(open[0].value) } : null;
}

function cardAction(state: PamirState, freeOnly: boolean): Action | null {
  const person = me(state);
  for (const card of person.court) {
    const free = isFavoredCard(state, person.id, card);
    if (freeOnly && !free) continue;
    const fee = hostageDue(state, card)?.cost ?? 0;
    const purse = person.rupees - fee;
    if (purse < 0) continue;
    for (const act of ['battle', 'betray', 'build', 'tax', 'gift', 'move'] as const) {
      if (actionBlocker(state, card, act)) continue;
      let plan: Action | null = null;
      if (act === 'battle') plan = planBattle(state, card);
      else if (act === 'betray' && purse >= 4) plan = planBetray(state, card);
      else if (act === 'build') plan = planBuild(state, card, purse);
      else if (act === 'tax' && (free || person.rupees < 6)) plan = planTax(state, card);
      else if (act === 'gift') plan = planGift(state, card, purse);
      else if (act === 'move' && free) plan = planMove(state, card);
      if (plan && accepted(state, plan)) return plan;
    }
  }
  return null;
}

function accepted(state: PamirState, action: Action): boolean {
  try {
    apply(state, action);
    return true;
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ core actions */

function dominanceGain(state: PamirState, person: PlayerState): boolean {
  const dominant = dominantNow(state);
  if (dominant) {
    const mine = influenceFor(state, person, dominant);
    return mine > 0 && state.players.every((other) => other.id === person.id || influenceFor(state, other, dominant) <= mine);
  }
  const mine = cylindersInPlay(state, person.id);
  return mine > 0 && state.players.every((other) => other.id === person.id || cylindersInPlay(state, other.id) <= mine);
}

function marketValue(state: PamirState, person: PlayerState, card: Card): number {
  if (isCourt(card)) return cardScore(state, person, card);
  if (card.kind === 'event') return EVENT_VALUE[card.code ?? ''] ?? 0.5;
  return dominanceGain(state, person) ? 6 : -10;
}

function chooseAction(state: PamirState): Action {
  const person = me(state);
  if (state.pending) {
    const list = state.pending.pile === 'court' ? person.court : person.hand;
    const worst = list.map((card, index) => ({ index, score: cardScore(state, person, card) })).sort((a, b) => a.score - b.score)[0];
    return { type: 'discard', pile: state.pending.pile, index: worst?.index ?? 0 };
  }
  const free = cardAction(state, true);
  if (free) return free;
  if (state.actionsTaken < 2) {
    const room = person.court.length < courtLimit(person);
    const playable = person.hand
      .filter((card) => (playBribe(state, person.id, card)?.amount ?? 0) <= person.rupees)
      .sort((a, b) => cardScore(state, person, b) - cardScore(state, person, a));
    if (playable[0] && (room || person.hand.length >= handLimit(person))) {
      return { type: 'play', cardId: playable[0].id, side: 'right' };
    }
    let best: { row: 0 | 1; col: number; score: number } | null = null;
    if (person.hand.length <= handLimit(person)) {
      state.market.forEach((row, r) =>
        row.forEach((entry, col) => {
          if (!entry.card || purchaseBlocker(state, r, col)) return;
          const cost = purchaseCost(state, r, col);
          const score = marketValue(state, person, entry.card) + entry.rupees * 1.5 - cost * 1.3;
          if (score > 0 && (!best || score > best.score)) best = { row: r as 0 | 1, col, score };
        })
      );
    }
    const pick = best as { row: 0 | 1; col: number; score: number } | null;
    if (pick) return { type: 'purchase', row: pick.row, col: pick.col };
    const core = cardAction(state, false);
    if (core) return core;
  }
  return { type: 'end' };
}

/**
 * One step that everybody can follow: the computer answers what it is asked, or takes one action
 * together with the questions of its own card. The same state when it has nothing to decide.
 */
export function aiStep(state: PamirState): PamirState {
  const seat = actorSeat(state);
  const person = seat == null ? null : state.players[seat]!;
  if (!person?.ai || person.wakhan) return state;
  const reply = (table: PamirState) => apply(table, { type: 'answer', value: promptAnswer(table, table.prompt!) });
  if (state.prompt) return reply(state);
  const offer = state.wakhan?.ask;
  if (offer) return apply(state, { type: 'answer-bribe', pay: Math.min(offer.amount, offer.purse) });
  let next: PamirState;
  try {
    next = apply(state, chooseAction(state));
  } catch {
    next = apply(state, state.pending ? { type: 'discard', pile: state.pending.pile, index: 0 } : { type: 'end' });
  }
  for (let i = 0; i < 30 && next.active === state.active && next.prompt?.seat === seat; i += 1) next = reply(next);
  return next;
}

/** Steps until a person must act, Wakhan's turn begins, or the match ends. */
export function takeAiTurnV2(state: PamirState): PamirState {
  let next = state;
  for (let i = 0; i < 40; i += 1) {
    const after = aiStep(next);
    if (after === next) break;
    next = after;
    if (next.active !== state.active && !next.prompt) break;
  }
  return next;
}
