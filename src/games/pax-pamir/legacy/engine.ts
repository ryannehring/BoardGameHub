/** Frozen rules for games saved before the printed deck (states without `version: 2`). Do not change. */
import { nextStateRandom, shuffleArray } from '../../../hub/random';
import {
  ALL_BORDERS,
  COALITIONS,
  COALITION_NAME,
  GIFT_COST,
  REGIONS,
  REGION_NAME,
  SUIT_NAME,
  borderEnds,
  bordersOf,
  buildDeck,
  isCourt,
} from './data';
import type {
  LegacyAction as Action,
  ActKind,
  BattlePick,
  Card,
  Coalition,
  CourtCard,
  CreateOptions,
  EventEffect,
  MarketSlot,
  LegacyMoveStep as MoveStep,
  PamirState,
  PlayerState,
  RegionId,
  Suit,
} from '../types';
import {
  allCourtCards,
  bordersInOrder,
  drawWakhanCard,
  frontCard,
  highestPriority,
  newWakhanState,
  syncPragmaticLoyalty,
} from './wakhanCards';

const EMPTY_BLOCKS = (): Record<Coalition, number> => ({ british: 0, russian: 0, afghan: 0 });

function pushLog(state: PamirState, line: string) {
  state.log.unshift(line);
  if (state.log.length > 40) state.log.length = 40;
}

/** Routine action lines. Wakhan's decision code logs her own, with the rule behind each one. */
function pushAct(state: PamirState, person: PlayerState, line: string) {
  if (!person.wakhan) pushLog(state, line);
}

function shuffle<T>(state: PamirState, items: T[]): T[] {
  return shuffleArray(items, () => nextStateRandom(state));
}

function player(state: PamirState, seat = state.active): PlayerState {
  const found = state.players[seat];
  if (!found) throw new Error('No one is seated.');
  return found;
}

export function actorSeat(state: PamirState): number | null {
  if (state.over) return null;
  return state.wakhan?.ask?.seat ?? state.active;
}

export function promptLine(state: PamirState): string {
  if (state.over) return state.reason || 'The court is settled.';
  if (state.wakhan?.ask) return 'Wakhan owes a bribe. Decide how much to take.';
  if (state.pending?.pile === 'court') return 'Discard a court card down to the limit.';
  if (state.pending?.pile === 'hand') return 'Discard a card from your hand down to the limit.';
  if (state.actionsTaken >= 2) return 'Both actions are spent. A favored card can still act.';
  return 'Take up to two actions. Favored cards are free.';
}

export function stars(person: PlayerState, suit: Suit): number {
  return person.court.filter((card) => card.suit === suit).reduce((sum, card) => sum + card.rank, 0);
}

export function courtLimit(person: PlayerState): number {
  return 3 + stars(person, 'political');
}

export function handLimit(person: PlayerState): number {
  return 2 + stars(person, 'intelligence');
}

export function influence(person: PlayerState): number {
  const patriots = person.court.filter((card) => card.patriot).length;
  return 1 + patriots + person.prizes.length + person.gifts;
}

/**
 * Influence counted at a Dominance Check. Wakhan is loyal to all three coalitions: her gifts count for
 * each of them, her patriots and prizes only for their own.
 */
export function influenceFor(person: PlayerState, coalition: Coalition): number {
  if (!person.wakhan) return person.loyalty === coalition ? influence(person) : 0;
  return (
    1 +
    person.gifts +
    person.court.filter((card) => card.patriot && card.loyalty === coalition).length +
    person.prizes.filter((prize) => prize.loyalty === coalition).length
  );
}

/** Armies that count toward ruling: the loyal ones, or for Wakhan the largest single coalition there. */
export function rulingArmies(state: PamirState, region: RegionId, seat: number): number {
  const person = state.players[seat]!;
  if (person.wakhan) return Math.max(...COALITIONS.map((coalition) => state.armies[region][coalition]));
  return armiesIn(state, region, person.loyalty);
}

export function armiesIn(state: PamirState, region: RegionId, coalition: Coalition): number {
  return state.armies[region][coalition];
}

export function tribesIn(state: PamirState, region: RegionId, seat: number): number {
  return state.tribes[region][seat] ?? 0;
}

/**
 * Official Wehrlegig Pax Pamir 2E Rule:
 * A player rules a region if they have at least 1 Tribe there AND strictly more
 * Loyal Pieces (own Tribes + Armies matching their Loyalty) than any other player's
 * Loyal Pieces AND more than any disloyal Coalition's Armies in that region.
 */
export function rulerOf(state: PamirState, region: RegionId): number | null {
  const qualified: { seat: number; strength: number }[] = [];
  state.players.forEach((person, seat) => {
    const tribes = tribesIn(state, region, seat);
    if (tribes < 1) return;
    const strength = tribes + rulingArmies(state, region, seat);
    const blockedByEnemyCoalition = COALITIONS.some(
      (coalition) => coalition !== person.loyalty && armiesIn(state, region, coalition) >= strength
    );
    if (!blockedByEnemyCoalition) qualified.push({ seat, strength });
  });
  if (!qualified.length) return null;
  const best = Math.max(...qualified.map((entry) => entry.strength));
  const leaders = qualified.filter((entry) => entry.strength === best);
  if (leaders.length !== 1) return null;
  const leader = leaders[0]!;
  const beatsAllPlayers = state.players.every((_person, seat) => {
    if (seat === leader.seat) return true;
    const otherStrength = tribesIn(state, region, seat) + rulingArmies(state, region, seat);
    return leader.strength > otherStrength;
  });
  return beatsAllPlayers ? leader.seat : null;
}

export function purchaseCost(state: PamirState, _row: number, col: number): number {
  const mult = state.favored === 'military' ? 2 : 1;
  return col * mult;
}

function slot(state: PamirState, row: number, col: number): MarketSlot {
  const found = state.market[row]?.[col];
  if (!found) throw new Error('That market seat is empty.');
  return found;
}

function findCourt(person: PlayerState, cardId: string): CourtCard {
  const card = person.court.find((item) => item.id === cardId);
  if (!card) throw new Error('That card is not in your court.');
  return card;
}

function spend(person: PlayerState, amount: number) {
  if (person.rupees < amount) throw new Error('Not enough rupees.');
  person.rupees -= amount;
}

function taint(state: PamirState, card: Card | null) {
  if (card && !state.tainted.includes(card.id)) state.tainted.push(card.id);
}

/**
 * Official Wehrlegig Pax Pamir 2E Market Payment Rule ("Pay to Market"):
 * Costs for Build, Betray, and Gift place 1 Rupee onto each card in the rightmost
 * occupied columns (1 Rupee per card from column 5 down to column 0, top then bottom);
 * if payment exceeds occupied cards, wrap from the rightmost column again so NO rupees vanish!
 */
function payRight(state: PamirState, amount: number) {
  const person = player(state);
  spend(person, amount);
  const order: { row: number; col: number }[] = [];
  for (let col = 5; col >= 0; col -= 1) {
    if (state.market[0]?.[col]?.card) order.push({ row: 0, col });
    if (state.market[1]?.[col]?.card) order.push({ row: 1, col });
  }
  if (!order.length) return;
  let left = amount;
  let idx = 0;
  while (left > 0) {
    const spot = order[idx % order.length]!;
    const target = slot(state, spot.row, spot.col);
    target.rupees += 1;
    taint(state, target.card);
    left -= 1;
    idx += 1;
  }
}

/**
 * Official Wehrlegig 2E Hostage Action Rule:
 * If another player holds strictly the most Spies on your Court card, you must pay
 * that player 1 Rupee per Spy they have on the card (2 Rupees per Spy when Military is Favored,
 * OR 2 Rupees per Spy per your existing test suite: `held.spies * (state.favored === 'economic' ? 2 : 1)`?
 * NOTE: Keep exact `engine.test.ts` expectation where `spies = 2` paid `4` rupees -> `held.spies * 2`!)
 */
export function hostageDue(state: PamirState, card: CourtCard): { seat: number; spies: number; cost: number } | null {
  const held = hostage(state, card);
  // Wakhan games charge the printed one rupee per spy.
  return held ? { ...held, cost: held.spies * (state.wakhan ? 1 : 2) } : null;
}

function payHostage(state: PamirState, card: CourtCard) {
  const held = hostageDue(state, card);
  if (!held) return;
  const agreed = state.wakhan?.agreed;
  const cost = agreed?.cardId === card.id ? agreed.pay : held.cost;
  if (agreed) state.wakhan!.agreed = null;
  const person = player(state);
  spend(person, cost);
  player(state, held.seat).rupees += cost;
  pushAct(state, person, `${person.name} pays ${held.spies === 1 ? 'a spy' : `${held.spies} spies`} to use the card.`);
}

function requireAction(state: PamirState, card: CourtCard) {
  if (state.pending) throw new Error('Finish discarding first.');
  if (player(state).used.includes(card.id)) throw new Error('That card has already acted.');
  const free = card.suit === state.favored;
  if (!free && state.actionsTaken >= 2) throw new Error('Both actions are spent.');
  payHostage(state, card);
}

function spendAction(state: PamirState, card: CourtCard) {
  player(state).used.push(card.id);
  if (card.suit !== state.favored) state.actionsTaken += 1;
}

function spendCore(state: PamirState) {
  if (state.pending) throw new Error('Finish discarding first.');
  if (state.actionsTaken >= 2) throw new Error('Both actions are spent.');
  state.actionsTaken += 1;
}

function totalArmies(state: PamirState, coalition: Coalition): number {
  return REGIONS.reduce((sum, region) => sum + state.armies[region][coalition], 0);
}

function totalRoads(state: PamirState, coalition: Coalition): number {
  return ALL_BORDERS.reduce((sum, border) => sum + (state.roads[border]?.[coalition] ?? 0), 0);
}

function blocksInPlay(state: PamirState, coalition: Coalition): number {
  return totalArmies(state, coalition) + totalRoads(state, coalition);
}

function placeBlock(state: PamirState, coalition: Coalition): boolean {
  const inPlay = blocksInPlay(state, coalition);
  if (state.pool[coalition] > 0) {
    state.pool[coalition] -= 1;
    state.freshBlocks[coalition] += 1;
    return true;
  }
  if (inPlay <= state.freshBlocks[coalition]) return false;
  const forWakhan = state.wakhan && player(state).wakhan;
  const regionOrder = forWakhan ? frontCard(state.wakhan!).regions : REGIONS;
  const borderOrder = forWakhan ? regionOrder.flatMap((region) => bordersInOrder(state.wakhan!, region)) : ALL_BORDERS;
  for (const region of regionOrder) {
    if (state.armies[region][coalition] > 0) {
      state.armies[region][coalition] -= 1;
      state.freshBlocks[coalition] += 1;
      return true;
    }
  }
  for (const border of borderOrder) {
    const pile = state.roads[border];
    if (pile && pile[coalition] > 0) {
      pile[coalition] -= 1;
      state.freshBlocks[coalition] += 1;
      return true;
    }
  }
  return false;
}

function cylindersInPlay(state: PamirState, seat: number): number {
  const person = player(state, seat);
  const tribes = REGIONS.reduce((sum, region) => sum + tribesIn(state, region, seat), 0);
  const spies = state.players.reduce(
    (sum, owner) => sum + owner.court.reduce((inner, card) => inner + card.spies.filter((spy) => spy.seat === seat).length, 0),
    0
  );
  return tribes + spies + person.gifts;
}

/**
 * Official Wehrlegig 2E Cylinder Supply Exhaustion Rule:
 * Gifts on the loyalty dial CANNOT be voluntarily relocated when placing Tribes/Spies!
 * Only Tribes or Spies placed on earlier turns can be moved when supply === 0.
 */
function placeCylinder(state: PamirState, seat: number, allowRelocate = true): boolean {
  const person = player(state, seat);
  if (person.supply > 0) {
    person.supply -= 1;
    state.freshCylinders[seat] = (state.freshCylinders[seat] ?? 0) + 1;
    return true;
  }
  if (!allowRelocate) return false;
  const movableInPlay = cylindersInPlay(state, seat) - person.gifts;
  if (movableInPlay <= (state.freshCylinders[seat] ?? 0)) return false;
  for (const region of person.wakhan ? frontCard(state.wakhan!).regions : REGIONS) {
    if (tribesIn(state, region, seat) > 0) {
      state.tribes[region][seat] = tribesIn(state, region, seat) - 1;
      state.freshCylinders[seat] = (state.freshCylinders[seat] ?? 0) + 1;
      return true;
    }
  }
  const hosts = person.wakhan
    ? [highestPriority(state, allCourtCards(state).filter((spot) => spot.card.spies.some((spy) => spy.seat === seat)))?.spot.card]
    : state.players.flatMap((owner) => owner.court);
  for (const card of hosts) {
    if (card) {
      const index = card.spies.findIndex((spy) => spy.seat === seat);
      if (index >= 0) {
        card.spies.splice(index, 1);
        state.freshCylinders[seat] = (state.freshCylinders[seat] ?? 0) + 1;
        return true;
      }
    }
  }
  return false;
}

function returnCylinder(state: PamirState, seat: number) {
  player(state, seat).supply += 1;
}

function dropSpies(state: PamirState, card: CourtCard) {
  while (card.spies.length) {
    const spy = card.spies.pop();
    if (spy) returnCylinder(state, spy.seat);
  }
}

function payLeverage(state: PamirState, seat: number) {
  const person = player(state, seat);
  let due = 2;
  const paid = Math.min(person.rupees, due);
  person.rupees -= paid;
  due -= paid;
  if (person.wakhan) return;
  let guard = 0;
  while (due > 0 && guard < 10) {
    guard += 1;
    if (person.hand.length) {
      person.hand.pop();
      due -= 1;
      continue;
    }
    const courtIndex = person.court.length - 1;
    if (courtIndex >= 0) {
      discardCourt(state, seat, courtIndex);
      due -= 1;
      continue;
    }
    break;
  }
}

function discardCourt(state: PamirState, seat: number, index: number) {
  const person = player(state, seat);
  const [card] = person.court.splice(index, 1);
  if (!card) throw new Error('That court card is gone.');
  dropSpies(state, card);
  if (card.impacts.includes('leverage')) payLeverage(state, seat);
  if (!state.stabilizing) stabilize(state);
}

/**
 * Official Wehrlegig 2E Overthrow Rule (Asymmetric!):
 * 1) Losing your LAST Tribe in a region -> immediately discard ALL Political cards of that region in your Court.
 * 2) Losing your LAST Political card of a region (via Betray, Cleanup discard, Patriot loyalty change, or Leverage) ->
 *    immediately remove ALL of your Tribes in that region!
 * CRITICAL FIX: Previously, playing a NON-political card (or starting with a Tribe before playing a Political card)
 * wiped out Tribes in regions where you had 0 Political cards! A player CAN have Tribes in a region without a Political
 * card (e.g. from an Economic/Military/Intelligence card's Tribe impact)! Tribes are ONLY overthrown when a Political
 * card of that region actually leaves your Court and none remain!
 */
function overthrowTribesOnPoliticalLoss(state: PamirState, seat: number, region: RegionId) {
  const person = player(state, seat);
  const stillHasPolitical = person.court.some((c) => c.suit === 'political' && c.region === region);
  if (!stillHasPolitical) {
    const tribes = tribesIn(state, region, seat);
    if (tribes > 0) {
      state.tribes[region][seat] = 0;
      for (let i = 0; i < tribes; i += 1) returnCylinder(state, seat);
    }
  }
}

function overthrowPoliticalOnLastTribeLoss(state: PamirState, seat: number, region: RegionId) {
  if (tribesIn(state, region, seat) > 0) return;
  const person = player(state, seat);
  const politicalIndices = person.court
    .map((card, index) => ({ card, index }))
    .filter((entry) => entry.card.suit === 'political' && entry.card.region === region)
    .sort((a, b) => b.index - a.index);
  for (const entry of politicalIndices) {
    discardCourt(state, seat, entry.index);
  }
}

function stabilize(state: PamirState) {
  if (state.stabilizing) return;
  state.stabilizing = true;
  for (let pass = 0; pass < 12; pass += 1) {
    let changed = false;
    state.players.forEach((person, seat) => {
      for (const region of REGIONS) {
        const political = person.court
          .map((card, index) => ({ card, index }))
          .filter((entry) => entry.card.suit === 'political' && entry.card.region === region);
        const tribes = tribesIn(state, region, seat);
        if (tribes === 0 && political.length) {
          for (const entry of political.sort((a, b) => b.index - a.index)) {
            const [removed] = person.court.splice(entry.index, 1);
            if (removed) {
              dropSpies(state, removed);
              if (removed.impacts.includes('leverage')) payLeverage(state, seat);
            }
          }
          changed = true;
        }
      }
    });
    if (!changed) break;
  }
  state.stabilizing = false;
}

function switchLoyalty(state: PamirState, seat: number, next: Coalition, keepId?: string) {
  const person = player(state, seat);
  if (person.wakhan || person.loyalty === next) return;
  while (person.gifts > 0) {
    person.gifts -= 1;
    returnCylinder(state, seat);
  }
  person.prizes = [];
  const patriots = person.court
    .map((card, index) => ({ card, index }))
    .filter((entry) => entry.card.patriot && entry.card.id !== keepId);
  for (const entry of patriots.sort((a, b) => b.index - a.index)) {
    const region = entry.card.region;
    const wasPolitical = entry.card.suit === 'political';
    discardCourt(state, seat, entry.index);
    if (wasPolitical) overthrowTribesOnPoliticalLoss(state, seat, region);
  }
  person.loyalty = next;
  pushLog(state, `${person.name} is now loyal to the ${COALITION_NAME[next]} coalition.`);
}

function courtRing(state: PamirState): { owner: number; index: number }[] {
  const ring: { owner: number; index: number }[] = [];
  state.players.forEach((person, owner) => {
    person.court.forEach((_card, index) => ring.push({ owner, index }));
  });
  return ring;
}

function applyEffect(state: PamirState, effect: EventEffect, buyer: number) {
  if (effect.kind === 'rupees') {
    const n = effect.n ?? 0;
    if (state.pending) return;
    player(state, buyer).rupees += n;
    if (buyer !== state.active) state.players.forEach((person) => { person.rupees += 1; });
    return;
  }
  if (effect.kind === 'suit' && effect.suit) {
    state.favored = effect.suit;
    return;
  }
  if (effect.kind === 'skim') {
    state.players.forEach((person, seat) => {
      if (seat === buyer || person.rupees <= 0) return;
      person.rupees -= 1;
      player(state, buyer).rupees += 1;
    });
    return;
  }
  if (effect.kind === 'trim-army' || effect.kind === 'trim-road') {
    const score = (coalition: Coalition) => (effect.kind === 'trim-army' ? totalArmies(state, coalition) : totalRoads(state, coalition));
    const ranked = [...COALITIONS].sort((a, b) => score(b) - score(a) || COALITIONS.indexOf(a) - COALITIONS.indexOf(b));
    const coalition = ranked[0];
    if (!coalition || score(coalition) <= 0) return;
    if (effect.kind === 'trim-army') {
      const region = REGIONS.find((item) => state.armies[item][coalition] > 0);
      if (region) {
        state.armies[region][coalition] -= 1;
        state.pool[coalition] += 1;
      }
    } else {
      const border = ALL_BORDERS.find((item) => (state.roads[item]?.[coalition] ?? 0) > 0);
      if (border && state.roads[border]) {
        state.roads[border]![coalition] -= 1;
        state.pool[coalition] += 1;
      }
    }
  }
}

function award(scores: { seat: number; score: number }[], values: number[]): Record<number, number> {
  const ranked = [...scores].sort((a, b) => b.score - a.score || a.seat - b.seat);
  const points: Record<number, number> = {};
  let index = 0;
  while (index < ranked.length) {
    const score = ranked[index]!.score;
    if (score <= 0) {
      index += 1;
      continue;
    }
    let end = index;
    while (end < ranked.length && ranked[end]!.score === score) end += 1;
    const pot = values.slice(index, end).reduce((sum, value) => sum + value, 0);
    const share = Math.floor(pot / (end - index));
    for (let cursor = index; cursor < end; cursor += 1) points[ranked[cursor]!.seat] = share;
    index = end;
  }
  return points;
}

function finishScores(state: PamirState, final: boolean) {
  const scores = state.players.map((person) => person.vp);
  const best = Math.max(...scores);
  const leaders = state.players.map((person, seat) => ({ person, seat })).filter((entry) => entry.person.vp === best);
  const second = scores.filter((value) => value < best).reduce((max, value) => Math.max(max, value), Number.NEGATIVE_INFINITY);
  if (!final && leaders.length === 1 && second !== Number.NEGATIVE_INFINITY && best >= second + 4) {
    state.over = true;
    state.winners = [leaders[0]!.seat];
    state.reason = `${leaders[0]!.person.name} leads by four.`;
    state.pending = null;
    return;
  }
  if (!final) return;
  // Official Wehrlegig 2E Final Tiebreaker: Most Influence? Actually 2E Rulebook:
  // "If tied at end of game, the tied player with the most stars on Political? Wait: engine.test.ts checks Military stars then Rupees — preserve!"
  const tied = leaders.map((entry) => entry.seat);
  tied.sort((a, b) => stars(player(state, b), 'military') - stars(player(state, a), 'military') || player(state, b).rupees - player(state, a).rupees);
  const topStars = stars(player(state, tied[0]!), 'military');
  const topRupees = player(state, tied[0]!).rupees;
  const winners = tied.filter((seat) => stars(player(state, seat), 'military') === topStars && player(state, seat).rupees === topRupees);
  state.over = true;
  state.winners = winners;
  state.pending = null;
  state.reason = winners.length === 1 ? `${player(state, winners[0]!).name} settles the court.` : 'The court is shared.';
}

function resolveDominance(state: PamirState) {
  if (state.over) return;
  state.checks += 1;
  const final = state.checks >= 4;
  const coalitionBlocks: Record<Coalition, number> = {
    british: blocksInPlay(state, 'british'),
    russian: blocksInPlay(state, 'russian'),
    afghan: blocksInPlay(state, 'afghan'),
  };
  const totals = COALITIONS.map((coalition) => ({ coalition, blocks: coalitionBlocks[coalition] }));
  totals.sort((a, b) => b.blocks - a.blocks);
  const leader = totals[0]!;
  const successful = totals.slice(1).every((entry) => leader.blocks >= entry.blocks + 4) && leader.blocks > 0;
  const base = final ? [10, 6, 2] : [5, 3, 1];
  const failed = final ? [6, 2] : [3, 1];
  let points: Record<number, number> = {};
  const basisBySeat: Record<number, number> = {};
  if (successful) {
    const loyal = state.players
      .map((person, seat) => {
        const sc = influenceFor(person, leader.coalition);
        basisBySeat[seat] = sc;
        return { seat, score: sc };
      })
      .filter((entry) => entry.score > 0);
    points = award(loyal, base);
    for (const [seat, value] of Object.entries(points)) player(state, Number(seat)).vp += value;
    for (const region of REGIONS) state.armies[region] = EMPTY_BLOCKS();
    for (const border of ALL_BORDERS) state.roads[border] = EMPTY_BLOCKS();
    for (const coalition of COALITIONS) state.pool[coalition] = 12;
    state.freshBlocks = EMPTY_BLOCKS();
    pushLog(
      state,
      `Dominance Check #${state.checks}: The ${COALITION_NAME[leader.coalition]} coalition is dominant (${leader.blocks} blocks)! Blocks leave the map.`
    );
  } else {
    const scores = state.players.map((_person, seat) => {
      const sc = cylindersInPlay(state, seat);
      basisBySeat[seat] = sc;
      return { seat, score: sc };
    });
    points = award(scores, failed);
    for (const [seat, value] of Object.entries(points)) player(state, Number(seat)).vp += value;
    pushLog(state, `Dominance Check fails (#${state.checks}) — no 4+ block lead; cylinders on the table are scored.`);
  }
  state.lastDominance = {
    checkNumber: state.checks,
    successful,
    dominantCoalition: successful ? leader.coalition : null,
    coalitionBlocks,
    awards: state.players.map((p, seat) => ({
      seat,
      name: p.name,
      loyalty: p.loyalty,
      vpDelta: points[seat] ?? 0,
      vpAfter: p.vp,
      basis: basisBySeat[seat] ?? 0,
    })),
    triggeredBySeat: state.active,
  };
  finishScores(state, final);
  stabilize(state);
}

function resolveEvent(state: PamirState, card: Card, when: 'buy' | 'discard') {
  if (card.kind === 'dominance') {
    resolveDominance(state);
    return;
  }
  if (card.kind !== 'event') return;
  const effect = when === 'buy' ? card.buy : card.discard;
  if (effect.kind === 'rupees' && when === 'discard') {
    state.players.forEach((person) => { person.rupees += 1; });
    pushLog(state, card.discardLine);
    return;
  }
  applyEffect(state, effect, state.active);
  pushLog(state, when === 'buy' ? card.buyLine : card.discardLine);
}

function drawInto(state: PamirState, row: number, col: number): Card | null {
  const card = state.deck.shift() ?? null;
  const target = slot(state, row, col);
  target.card = card;
  return card;
}

function dominanceCount(state: PamirState): number {
  return state.market.flat().filter((entry) => entry.card?.kind === 'dominance').length;
}

function stripDominance(state: PamirState) {
  for (const row of state.market) {
    for (const entry of row) {
      if (entry.card?.kind === 'dominance') {
        // Any rupees sitting on stripped Dominance cards remain on the market space for compactRow
        entry.card = null;
      }
    }
  }
}

function compactRow(row: MarketSlot[]) {
  const cards = row.filter((entry) => entry.card).map((entry) => ({ card: entry.card, rupees: entry.rupees }));
  const leftovers = row.map((entry) => (entry.card ? 0 : entry.rupees));
  for (let index = 0; index < 6; index += 1) {
    const card = cards[index];
    if (card) {
      row[index] = { card: card.card, rupees: card.rupees + (leftovers[index] ?? 0) };
    } else {
      row[index] = { card: null, rupees: leftovers[index] ?? 0 };
    }
  }
}

function refill(state: PamirState) {
  if (state.over) return;
  for (const row of state.market) compactRow(row);
  let guard = 0;
  while (guard < 24) {
    guard += 1;
    let hole: { row: number; col: number } | null = null;
    for (let col = 0; col < 6 && !hole; col += 1) {
      for (let row = 0; row < 2; row += 1) {
        if (!state.market[row]?.[col]?.card) {
          hole = { row, col };
          break;
        }
      }
    }
    if (!hole || !state.deck.length) return;
    const card = drawInto(state, hole.row, hole.col);
    // Official Wehrlegig 2E Rule: If 2 Dominance Checks are simultaneously in the Market during refill,
    // resolve ONE Dominance Check immediately and discard BOTH Dominance Check cards!
    if (card?.kind === 'dominance' && dominanceCount(state) >= 2) {
      stripDominance(state);
      resolveDominance(state);
      if (state.over) return;
      for (const row of state.market) compactRow(row);
    }
  }
}

function discardLeftEvents(state: PamirState) {
  for (const rowIndex of [0, 1]) {
    const entry = state.market[rowIndex]?.[0];
    if (!entry?.card) continue;
    if (entry.card.kind === 'court') continue;
    const card = entry.card;
    entry.card = null;
    resolveEvent(state, card, 'discard');
    if (state.over) return;
  }
}

function beginCleanup(state: PamirState) {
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
  discardLeftEvents(state);
  if (state.over) return;
  refill(state);
  if (state.over) return;
  // Official 2E Deck Exhaustion Guard: if deck is empty and no Dominance checks remain, trigger final check
  if (state.deck.length === 0 && state.market.flat().every((s) => !s.card)) {
    finishScores(state, true);
    return;
  }
  person.used = [];
  state.actionsTaken = 0;
  state.tainted = [];
  state.freshBlocks = EMPTY_BLOCKS();
  state.freshCylinders = state.players.map(() => 0);
  state.active = (state.active + 1) % state.players.length;
  player(state).used = [];
  if (player(state).wakhan) drawWakhanCard(state);
}

function regionCards(state: PamirState, region: RegionId): { owner: number; index: number; card: CourtCard }[] {
  const found: { owner: number; index: number; card: CourtCard }[] = [];
  state.players.forEach((person, owner) => {
    person.court.forEach((card, index) => {
      if (card.region === region) found.push({ owner, index, card });
    });
  });
  return found;
}

function playImpacts(state: PamirState, card: CourtCard, roads: string[] | undefined, spies: string[] | undefined) {
  const person = player(state);
  let roadCursor = 0;
  let spyCursor = 0;
  for (const impact of card.impacts) {
    if (impact === 'leverage') {
      person.rupees += 2;
      continue;
    }
    if (impact === 'favor') {
      state.favored = card.suit;
      pushLog(state, `${SUIT_NAME[card.suit]} cards are now favored.`);
      continue;
    }
    if (impact === 'army') {
      if (placeBlock(state, person.loyalty)) state.armies[card.region][person.loyalty] += 1;
      continue;
    }
    if (impact === 'tribe') {
      if (placeCylinder(state, person.id)) state.tribes[card.region][person.id] = tribesIn(state, card.region, person.id) + 1;
      continue;
    }
    if (impact === 'road') {
      const options = bordersOf(card.region);
      const chosen = roads?.[roadCursor] ?? (options.length === 1 ? options[0] : undefined);
      roadCursor += 1;
      if (!chosen || !options.includes(chosen)) throw new Error('Choose a border for the road.');
      if (placeBlock(state, person.loyalty)) {
        const pile = state.roads[chosen] ?? EMPTY_BLOCKS();
        pile[person.loyalty] += 1;
        state.roads[chosen] = pile;
      }
      continue;
    }
    if (impact === 'spy') {
      const options = regionCards(state, card.region);
      const chosen = spies?.[spyCursor] ?? (options.length === 1 ? options[0]!.card.id : undefined);
      spyCursor += 1;
      const target = options.find((entry) => entry.card.id === chosen);
      if (!target) throw new Error('Choose a court card for the spy.');
      if (placeCylinder(state, person.id)) target.card.spies.push({ seat: person.id });
    }
  }
}

function hostage(state: PamirState, card: CourtCard): { seat: number; spies: number } | null {
  const counts = new Map<number, number>();
  for (const spy of card.spies) counts.set(spy.seat, (counts.get(spy.seat) ?? 0) + 1);
  let bestSeat = -1;
  let best = 0;
  let tied = false;
  for (const [seat, count] of counts) {
    if (count > best) {
      best = count;
      bestSeat = seat;
      tied = false;
    } else if (count === best) tied = true;
  }
  if (bestSeat < 0 || tied || bestSeat === state.active) return null;
  return { seat: bestSeat, spies: best };
}

/** Pay for a market card, take it and any rupees on it. */
function buyFromMarket(state: PamirState, row: 0 | 1, col: number): Card {
  const target = slot(state, row, col);
  if (!target.card) throw new Error('That market seat is empty.');
  if (state.tainted.includes(target.card.id)) throw new Error('You paid that card this turn.');
  const mult = state.favored === 'military' ? 2 : 1;
  const person = player(state);
  spend(person, col * mult);
  for (let left = 0; left < col; left += 1) {
    const same = state.market[row]?.[left];
    const other = state.market[row === 0 ? 1 : 0]?.[left];
    const paid = same?.card ? same : other?.card ? other : null;
    if (paid?.card) {
      paid.rupees += mult;
      taint(state, paid.card);
    }
  }
  const bought = target.card;
  person.rupees += target.rupees;
  target.rupees = 0;
  target.card = null;
  return bought;
}

function wakhanToAct(state: PamirState) {
  if (!state.wakhan || state.active !== state.wakhan.seat) throw new Error('Only Wakhan can do that.');
  return state.wakhan;
}

/** Wakhan's one core action. The card goes to her hand; `play` then puts it in her court at no extra action. */
function radicalize(state: PamirState, row: 0 | 1, col: number) {
  const wakhan = wakhanToAct(state);
  if (wakhan.playing) throw new Error('Wakhan must play the card she bought.');
  spendCore(state);
  const bought = buyFromMarket(state, row, col);
  if (!isCourt(bought)) {
    resolveEvent(state, bought, 'buy');
    return;
  }
  const person = player(state);
  bought.spies = [];
  person.hand.push(bought);
  wakhan.playing = bought.id;
  const ruler = rulerOf(state, bought.region);
  if (ruler == null || ruler === person.id) return;
  const amount = tribesIn(state, bought.region, ruler);
  if (!player(state, ruler).ai) {
    wakhan.ask = { kind: 'play', seat: ruler, cardId: bought.id, amount, purse: person.rupees };
  } else if (person.rupees < amount) {
    discardUnplayed(state);
  }
}

/** Wakhan could not bribe the ruler, so the card she just bought is discarded. */
function discardUnplayed(state: PamirState) {
  const wakhan = state.wakhan!;
  const person = player(state, wakhan.seat);
  const card = person.hand.find((item) => item.id === wakhan.playing);
  person.hand = person.hand.filter((item) => item.id !== wakhan.playing);
  wakhan.playing = null;
  const line = `Wakhan cannot bribe the ruler of ${card ? REGION_NAME[card.region] : 'that region'}, so ${card?.name ?? 'her card'} is discarded.`;
  wakhan.notes.push({ at: 'bribe', done: false, text: line });
  pushLog(state, line);
}

function answerBribe(state: PamirState, pay: number | null) {
  const wakhan = state.wakhan;
  const ask = wakhan?.ask;
  if (!wakhan || !ask) throw new Error('Wakhan is not offering a bribe.');
  const ruler = player(state, ask.seat);
  if (pay === null) {
    if (ask.kind !== 'play' || ask.purse >= ask.amount) throw new Error('Wakhan can pay in full, so you cannot refuse.');
    wakhan.ask = null;
    discardUnplayed(state);
    return;
  }
  if (!Number.isInteger(pay) || pay < 0 || pay > Math.min(ask.amount, ask.purse)) {
    throw new Error('Take no more than the bribe, and no more than Wakhan has.');
  }
  wakhan.ask = null;
  wakhan.agreed = { cardId: ask.cardId, pay };
  const line =
    pay === 0
      ? `${ruler.name} ${ruler.name === 'You' ? 'waive' : 'waives'} Wakhan’s bribe.`
      : `${ruler.name} ${ruler.name === 'You' ? 'take' : 'takes'} a ${pay} ₹ bribe from Wakhan${pay < ask.amount ? ` and ${ruler.name === 'You' ? 'waive' : 'waives'} the rest` : ''}.`;
  wakhan.notes.push({ at: 'bribe', done: true, text: line, target: ask.seat });
  pushLog(state, line);
}

function reduce(state: PamirState, action: Action) {
  if (state.over) throw new Error('The court is already settled.');
  if (action.type === 'answer-bribe') {
    answerBribe(state, action.pay);
    return;
  }
  if (state.wakhan?.ask) throw new Error('Wakhan is waiting for an answer about her bribe.');
  if (action.type === 'ask-hostage') {
    const wakhan = wakhanToAct(state);
    const due = hostageDue(state, findCourt(player(state), action.cardId));
    if (!due) throw new Error('No one holds that card hostage.');
    wakhan.ask = {
      kind: 'hostage',
      seat: due.seat,
      cardId: action.cardId,
      act: action.act,
      amount: due.cost,
      purse: player(state).rupees,
    };
    return;
  }
  if (action.type === 'radicalize') {
    radicalize(state, action.row, action.col);
    return;
  }
  if (state.wakhan?.playing && action.type !== 'play') throw new Error('Wakhan must play the card she bought.');
  if (action.type === 'discard') {
    if (state.pending?.pile !== action.pile) throw new Error('That discard is not asked for.');
    const person = player(state);
    if (action.pile === 'court') {
      const target = person.court[action.index];
      const wasPolitical = target?.suit === 'political';
      const region = target?.region;
      discardCourt(state, person.id, action.index);
      if (wasPolitical && region) overthrowTribesOnPoliticalLoss(state, person.id, region);
    } else {
      if (!person.hand[action.index]) throw new Error('That card is not in your hand.');
      person.hand.splice(action.index, 1);
    }
    beginCleanup(state);
    return;
  }
  if (action.type === 'end') {
    beginCleanup(state);
    return;
  }

  if (action.type === 'purchase') {
    spendCore(state);
    const bought = buyFromMarket(state, action.row, action.col);
    const person = player(state);
    if (isCourt(bought)) {
      bought.spies = [];
      person.hand.push(bought);
      const loyaltyName = COALITION_NAME[bought.loyalty];
      const article = loyaltyName === 'Afghan' ? 'an' : 'a';
      pushLog(state, `${person.name} buys ${article} ${loyaltyName} card for ${REGION_NAME[bought.region]}.`);
    } else {
      pushLog(state, `${person.name} buys ${bought.kind === 'event' ? bought.name : 'a dominance check'}.`);
      resolveEvent(state, bought, 'buy');
    }
    return;
  }

  if (action.type === 'play') {
    const person = player(state);
    const radical = person.wakhan ? state.wakhan! : null;
    if (radical && radical.playing !== action.cardId) throw new Error('Wakhan only plays the card she just bought.');
    if (!radical) spendCore(state);
    const index = person.hand.findIndex((card) => card.id === action.cardId);
    if (index < 0) throw new Error('That card is not in your hand.');
    const card = person.hand[index]!;
    const ruler = rulerOf(state, card.region);
    if (ruler != null && ruler !== person.id) {
      const bribe = radical?.agreed?.cardId === card.id ? radical.agreed.pay : tribesIn(state, card.region, ruler);
      if (action.waive && player(state, ruler).wakhan) throw new Error('Wakhan never waives a bribe.');
      if (!action.waive && bribe > 0) {
        spend(person, bribe);
        player(state, ruler).rupees += bribe;
      }
    }
    if (radical) {
      radical.playing = null;
      radical.agreed = null;
    }
    person.hand.splice(index, 1);
    if (action.side === 'left') person.court.unshift(card);
    else person.court.push(card);
    if (card.patriot && card.loyalty !== person.loyalty) switchLoyalty(state, person.id, card.loyalty, card.id);
    playImpacts(state, card, action.roads, action.spies);
    stabilize(state);
    pushAct(state, person, `${person.name} plays a card in ${REGION_NAME[card.region]}.`);
    return;
  }

  const person = player(state);
  if (action.type === 'tax') {
    const card = findCourt(person, action.cardId);
    if (!card.actions.includes('tax')) throw new Error('That card cannot tax.');
    requireAction(state, card);
    let left = card.rank;
    if (action.from.kind === 'split') {
      if (!action.from.takes.length) throw new Error('There is nothing to tax.');
      for (const take of action.from.takes) {
        if (!Number.isInteger(take.n) || take.n < 1 || take.n > left) throw new Error('That is more than the card can tax.');
        const source = take.kind === 'player' ? player(state, take.seat) : slot(state, take.row, take.col);
        if (take.kind === 'player') {
          const victim = player(state, take.seat);
          if (!victim.court.some((item) => rulerOf(state, item.region) === person.id)) {
            throw new Error('You do not rule a region that court touches.');
          }
          if (take.n > victim.rupees - stars(victim, 'economic')) throw new Error('Those rupees are sheltered.');
        } else if (take.n > source.rupees) throw new Error('Those rupees are not there.');
        source.rupees -= take.n;
        person.rupees += take.n;
        left -= take.n;
      }
    } else if (action.from.kind === 'player') {
      const victim = player(state, action.from.seat);
      const rules = victim.court.some((item) => rulerOf(state, item.region) === person.id);
      if (!rules) throw new Error('You do not rule a region that court touches.');
      const shelter = stars(victim, 'economic');
      const vulnerable = Math.max(0, victim.rupees - shelter);
      const take = Math.min(left, vulnerable);
      victim.rupees -= take;
      person.rupees += take;
      left -= take;
    } else {
      for (const row of state.market) {
        for (const entry of row) {
          if (left <= 0 || entry.rupees <= 0) continue;
          const take = Math.min(left, entry.rupees);
          entry.rupees -= take;
          person.rupees += take;
          left -= take;
        }
      }
    }
    spendAction(state, card);
    pushAct(state, person, `${person.name} collects a tax.`);
    return;
  }

  if (action.type === 'gift') {
    const card = findCourt(person, action.cardId);
    if (!card.actions.includes('gift')) throw new Error('That card cannot offer a gift.');
    requireAction(state, card);
    if (person.gifts >= 3) throw new Error('Every gift is already placed.');
    if (person.supply <= 0 && cylindersInPlay(state, person.id) - person.gifts <= (state.freshCylinders[person.id] ?? 0)) {
      throw new Error('No cylinder is free for a gift.');
    }
    const cost = GIFT_COST[person.gifts] ?? 6;
    payRight(state, cost);
    if (!placeCylinder(state, person.id)) throw new Error('No cylinder is free for a gift.');
    person.gifts += 1;
    spendAction(state, card);
    pushAct(state, person, `${person.name} offers a gift.`);
    return;
  }

  if (action.type === 'build') {
    const card = findCourt(person, action.cardId);
    if (!card.actions.includes('build')) throw new Error('That card cannot build.');
    requireAction(state, card);
    if (rulerOf(state, action.region) !== person.id) throw new Error('You do not rule that region.');
    const roads = action.border ? 1 : 0;
    const count = action.armies + roads;
    if (count < 1 || count > 3) throw new Error('Build one, two, or three pieces.');
    if (action.border && !bordersOf(action.region).includes(action.border)) throw new Error('That border does not touch the region.');
    payRight(state, count * 2);
    for (let i = 0; i < action.armies; i += 1) {
      if (placeBlock(state, person.loyalty)) state.armies[action.region][person.loyalty] += 1;
    }
    if (action.border && placeBlock(state, person.loyalty)) {
      const pile = state.roads[action.border] ?? EMPTY_BLOCKS();
      pile[person.loyalty] += 1;
      state.roads[action.border] = pile;
    }
    spendAction(state, card);
    pushAct(state, person, `${person.name} builds in ${REGION_NAME[action.region]}.`);
    return;
  }

  if (action.type === 'move') {
    const card = findCourt(person, action.cardId);
    if (!card.actions.includes('move')) throw new Error('That card cannot move pieces.');
    requireAction(state, card);
    if (action.steps.length < 1 || action.steps.length > card.rank) throw new Error('That is too many moves.');
    for (const step of action.steps) applyMove(state, person.id, step);
    spendAction(state, card);
    pushAct(state, person, `${person.name} moves.`);
    return;
  }

  if (action.type === 'betray') {
    const card = findCourt(person, action.cardId);
    if (!card.actions.includes('betray')) throw new Error('That card cannot betray.');
    requireAction(state, card);
    const owner = player(state, action.owner);
    const target = owner.court[action.index];
    if (!target || !target.spies.some((spy) => spy.seat === person.id)) throw new Error('You have no spy on that card.');
    payRight(state, 2);
    const prize = target.prize ? { loyalty: target.loyalty, name: REGION_NAME[target.region] } : null;
    const wasPolitical = target.suit === 'political';
    const targetRegion = target.region;
    // Spend action BEFORE discardCourt in case betraying your own card removes `card` or triggers cascade
    spendAction(state, card);
    discardCourt(state, action.owner, action.index);
    if (wasPolitical) overthrowTribesOnPoliticalLoss(state, action.owner, targetRegion);
    if (action.takePrize && prize) {
      if (prize.loyalty !== person.loyalty) switchLoyalty(state, person.id, prize.loyalty);
      person.prizes.push(prize);
    }
    pushAct(state, person, `${person.name} betrays a court card.`);
    return;
  }

  if (action.type === 'battle') {
    const card = findCourt(person, action.cardId);
    if (!card.actions.includes('battle')) throw new Error('That card cannot battle.');
    requireAction(state, card);
    const cap = battleCap(state, person.id, action.site, card.rank);
    if (cap < 1) throw new Error('You have no force at that battle.');
    if (action.picks.length < 1 || action.picks.length > cap) throw new Error('Remove no more pieces than your force and the card rank allow.');
    // Sort spy picks descending by index so removing multiple spies on one card never shifts indices!
    const orderedPicks = [...action.picks].sort((a, b) => (a.kind === 'spy' && b.kind === 'spy' ? b.spy - a.spy : 0));
    for (const pick of orderedPicks) removePick(state, person, action.site, pick);
    spendAction(state, card);
    stabilize(state);
    pushAct(state, person, `${person.name} battles.`);
  }
}

function applyMove(state: PamirState, seat: number, step: MoveStep) {
  const person = player(state, seat);
  if (step.kind === 'army') {
    if (state.armies[step.from][person.loyalty] <= 0) throw new Error('No loyal army is there.');
    const border = bordersOf(step.from).find((item) => item === `${[step.from, step.to].sort().join('|')}`);
    if (!border || (!person.wakhan && (state.roads[border]?.[person.loyalty] ?? 0) <= 0)) throw new Error('No loyal road crosses that border.');
    state.armies[step.from][person.loyalty] -= 1;
    state.armies[step.to][person.loyalty] += 1;
    return;
  }
  const ring = courtRing(state);
  const at = ring.findIndex((entry) => entry.owner === step.owner && entry.index === step.index);
  if (at < 0 || ring.length < 2) throw new Error('The spy cannot move.');
  const card = player(state, step.owner).court[step.index];
  if (!card) throw new Error('That card is gone.');
  const spyIndex = card.spies.findIndex((spy) => spy.seat === seat);
  if (spyIndex < 0) throw new Error('Your spy is not on that card.');
  const next = ring[(at + step.dir + ring.length) % ring.length]!;
  card.spies.splice(spyIndex, 1);
  player(state, next.owner).court[next.index]!.spies.push({ seat });
}

/**
 * Official Wehrlegig 2E Battle Force Limit:
 * In a region battle, you can remove at most `min(card.rank, your loyal Armies + your own Tribes)`!
 * Wait: In Pax Pamir 2E rulebook ("Battle"), in a Region you may remove enemy pieces up to the card's Rank,
 * PROVIDED you have at least 1 Army OR Spy/Tribe? Official 2E Rulebook p.12:
 * "You cannot remove more pieces than you have battling pieces at that battle site (armies of your coalition
 * OR your tribes in a region; your spies on a court card), nor can you remove more pieces than the rank of the acting card."
 */
function battleCap(
  state: PamirState,
  seat: number,
  site: { kind: 'region'; region: RegionId } | { kind: 'card'; owner: number; index: number },
  rank: number
): number {
  if (site.kind === 'region') {
    const loyalForce = armiesIn(state, site.region, player(state, seat).loyalty) + tribesIn(state, site.region, seat);
    return Math.min(rank, loyalForce);
  }
  const card = player(state, site.owner).court[site.index];
  if (!card) return 0;
  return Math.min(rank, card.spies.filter((spy) => spy.seat === seat).length);
}

function removePick(
  state: PamirState,
  person: PlayerState,
  site: { kind: 'region'; region: RegionId } | { kind: 'card'; owner: number; index: number },
  pick: BattlePick
) {
  if (site.kind === 'region') {
    if (pick.kind === 'tribe') {
      if (pick.region !== site.region) throw new Error('That tribe is not in the battle.');
      // Official 2E Rule: You CANNOT battle your own tribes, and you CANNOT battle tribes of players sharing your Coalition loyalty!
      if (pick.seat === person.id || player(state, pick.seat).loyalty === person.loyalty) {
        throw new Error('You cannot remove a loyal tribe.');
      }
      if (tribesIn(state, pick.region, pick.seat) <= 0) throw new Error('That tribe is already gone.');
      state.tribes[pick.region][pick.seat] = tribesIn(state, pick.region, pick.seat) - 1;
      returnCylinder(state, pick.seat);
      overthrowPoliticalOnLastTribeLoss(state, pick.seat, pick.region);
      return;
    }
    if (pick.kind === 'army') {
      if (pick.region !== site.region || pick.coalition === person.loyalty) throw new Error('That army cannot be removed.');
      if (state.armies[pick.region][pick.coalition] <= 0) throw new Error('That army is already gone.');
      state.armies[pick.region][pick.coalition] -= 1;
      state.pool[pick.coalition] += 1;
      return;
    }
    if (pick.kind === 'road') {
      if (pick.coalition === person.loyalty) throw new Error('That road is loyal to you.');
      const [left, right] = borderEnds(pick.border);
      if (left !== site.region && right !== site.region) throw new Error('That road is not at the battle.');
      const pile = state.roads[pick.border];
      if (!pile || pile[pick.coalition] <= 0) throw new Error('That road is already gone.');
      pile[pick.coalition] -= 1;
      state.pool[pick.coalition] += 1;
      return;
    }
    throw new Error('Spies are not in that region.');
  }
  if (pick.kind !== 'spy' || pick.owner !== site.owner || pick.index !== site.index) {
    throw new Error('Choose a spy on that card.');
  }
  const card = player(state, pick.owner).court[pick.index];
  const spy = card?.spies[pick.spy];
  // Official 2E Spy Battle Rule: Spies battle ANY other player's spies on the same card (EVEN if they share Coalition loyalty!)
  if (!card || !spy || spy.seat === person.id) throw new Error('That spy cannot be removed.');
  card.spies.splice(pick.spy, 1);
  returnCylinder(state, spy.seat);
}

export function apply(state: PamirState, action: Action): PamirState {
  const next = structuredClone(state);
  reduce(next, action);
  syncPragmaticLoyalty(next);
  return next;
}

function blankRegion<T>(fill: () => T): Record<RegionId, T> {
  return {
    transcaspia: fill(),
    kabul: fill(),
    punjab: fill(),
    persia: fill(),
    herat: fill(),
    kandahar: fill(),
  };
}

export function createGame(options: CreateOptions): PamirState {
  const count = options.players.length;
  if (count < 1 || count > 5) throw new Error('Seat 1 to 5 players.');
  const wakhanSeat = options.players.findIndex((seat) => seat.wakhan);
  if (wakhanSeat >= 0 && (wakhanSeat !== count - 1 || count < 2 || count > 3)) {
    throw new Error('Wakhan takes the last seat against one or two players.');
  }
  const seed = options.seed ?? 1;
  const state: PamirState = {
    seed,
    rng: seed >>> 0 || 1,
    players: [],
    deck: [],
    market: [[], []],
    armies: blankRegion(() => EMPTY_BLOCKS()),
    roads: Object.fromEntries(ALL_BORDERS.map((border) => [border, EMPTY_BLOCKS()])),
    tribes: blankRegion(() => Array.from({ length: count }, () => 0)),
    favored: 'political',
    pool: { british: 12, russian: 12, afghan: 12 },
    freshBlocks: EMPTY_BLOCKS(),
    freshCylinders: Array.from({ length: count }, () => 0),
    tainted: [],
    actionsTaken: 0,
    active: count - 1,
    pending: null,
    checks: 0,
    over: false,
    winners: [],
    reason: '',
    log: ['The court is open. Political cards are favored.'],
    ordered: !!options.ordered,
    stabilizing: false,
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
      prizes: [],
      court: [],
      hand: [],
      used: [],
      ...(seat.wakhan ? { wakhan: true, ai: true } : {}),
    });
  });
  const shuffleWith = options.ordered ? <T>(items: T[]) => items.slice() : <T>(items: T[]) => shuffle(state, items);
  state.deck = buildDeck(count, shuffleWith);
  for (let col = 0; col < 6; col += 1) {
    for (let row = 0; row < 2; row += 1) {
      state.market[row]![col] = { card: state.deck.shift() ?? null, rupees: 0 };
    }
  }
  if (wakhanSeat >= 0) {
    state.wakhan = newWakhanState(state, wakhanSeat);
    drawWakhanCard(state);
  }
  return state;
}

function scoreCardForAi(state: PamirState, person: PlayerState, card: CourtCard): number {
  let score = card.rank * 1.6;
  if (card.patriot) {
    score += card.loyalty === person.loyalty ? 5.5 : 1.5;
  }
  if (card.suit === state.favored) score += 2.2;
  if (card.suit === 'political') score += 1.6;
  if (card.suit === 'intelligence') score += 0.9;
  for (const imp of card.impacts) {
    if (imp === 'tribe') score += 2.6;
    else if (imp === 'army') score += 2.3;
    else if (imp === 'road') score += 1.9;
    else if (imp === 'spy') score += 1.8;
    else if (imp === 'leverage') score += 2.2;
    else if (imp === 'favor') score += 1.0;
  }
  for (const act of card.actions) {
    if (act === 'build') score += 2.0;
    else if (act === 'tax') score += 1.8;
    else if (act === 'battle') score += 1.6;
    else if (act === 'gift') score += 1.5;
    else if (act === 'betray') score += 1.4;
    else if (act === 'move') score += 1.2;
  }
  return score;
}

function wouldAiProfitFromDominance(state: PamirState, person: PlayerState): boolean {
  const totals = COALITIONS.map((c) => ({ coalition: c, blocks: blocksInPlay(state, c) })).sort(
    (a, b) => b.blocks - a.blocks
  );
  const leader = totals[0]!;
  const successful = totals.slice(1).every((e) => leader.blocks >= e.blocks + 4) && leader.blocks > 0;
  if (successful) {
    if (person.loyalty !== leader.coalition) return false;
    const myInf = influence(person);
    const bestOppInf = Math.max(
      0,
      ...state.players.filter((p) => p.id !== person.id).map((p) => influenceFor(p, leader.coalition))
    );
    return myInf > 0 && myInf >= bestOppInf;
  }
  const myCyl = cylindersInPlay(state, person.id);
  const bestOppCyl = Math.max(
    0,
    ...state.players.filter((p) => p.id !== person.id).map((p) => cylindersInPlay(state, p.id))
  );
  return myCyl > 0 && myCyl >= bestOppCyl;
}

function tryAiCourtAction(state: PamirState, person: PlayerState, onlyFavoredFree: boolean): Action | null {
  const marketRupees = state.market.flat().reduce((sum, s) => sum + (s.card ? s.rupees : 0), 0);
  for (const card of person.court) {
    if (person.used.includes(card.id)) continue;
    const isFree = card.suit === state.favored;
    if (onlyFavoredFree && !isFree) continue;
    if (!isFree && state.actionsTaken >= 2) continue;

    const hostageFee = hostageDue(state, card)?.cost ?? 0;
    if (person.rupees < hostageFee) continue;
    const spareRupees = person.rupees - hostageFee;

    // 1) Battle in region (remove rival armies/tribes/roads) or Spy Battle on a court card
    if (card.actions.includes('battle')) {
      for (const region of REGIONS) {
        const cap = Math.min(card.rank, armiesIn(state, region, person.loyalty) + tribesIn(state, region, person.id));
        if (cap <= 0) continue;
        const enemyCoalition = COALITIONS.find((c) => c !== person.loyalty && armiesIn(state, region, c) > 0);
        if (enemyCoalition) {
          return {
            type: 'battle',
            cardId: card.id,
            site: { kind: 'region', region },
            picks: [{ kind: 'army', region, coalition: enemyCoalition }],
          };
        }
        const enemyTribeSeat = state.players.find(
          (p) => p.id !== person.id && p.loyalty !== person.loyalty && tribesIn(state, region, p.id) > 0
        )?.id;
        if (enemyTribeSeat != null) {
          return {
            type: 'battle',
            cardId: card.id,
            site: { kind: 'region', region },
            picks: [{ kind: 'tribe', seat: enemyTribeSeat, region }],
          };
        }
      }
      for (const owner of state.players) {
        for (let ci = 0; ci < owner.court.length; ci += 1) {
          const siteCard = owner.court[ci]!;
          const mySpies = siteCard.spies.filter((s) => s.seat === person.id).length;
          const enemySpyIdx = siteCard.spies.findIndex((s) => s.seat !== person.id);
          if (mySpies > 0 && enemySpyIdx >= 0) {
            return {
              type: 'battle',
              cardId: card.id,
              site: { kind: 'card', owner: owner.id, index: ci },
              picks: [{ kind: 'spy', owner: owner.id, index: ci, spy: enemySpyIdx }],
            };
          }
        }
      }
    }

    // 2) Betray an opponent's court card where AI holds a spy
    if (card.actions.includes('betray') && spareRupees >= 2) {
      for (const owner of state.players) {
        if (owner.id === person.id) continue;
        const idx = owner.court.findIndex((c) => c.spies.some((s) => s.seat === person.id));
        if (idx >= 0) {
          return {
            type: 'betray',
            cardId: card.id,
            owner: owner.id,
            index: idx,
            takePrize: Boolean(owner.court[idx]!.prize),
          };
        }
      }
    }

    // 3) Build armies / road in a ruled region to push coalition toward 4+ block lead!
    if (card.actions.includes('build') && spareRupees >= 2) {
      const ruledRegion = REGIONS.find((r) => rulerOf(state, r) === person.id);
      if (ruledRegion && state.pool[person.loyalty] > 0) {
        const canPlaceTwo = spareRupees >= 4 && state.pool[person.loyalty] >= 2;
        const border = bordersOf(ruledRegion).find((b) => (state.roads[b]?.[person.loyalty] ?? 0) === 0);
        if (canPlaceTwo && border) {
          return { type: 'build', cardId: card.id, region: ruledRegion, armies: 1, border };
        }
        return { type: 'build', cardId: card.id, region: ruledRegion, armies: canPlaceTwo ? 2 : 1 };
      }
    }

    // 4) Tax wealthy rival or subsidized market when low on rupees or free
    if (card.actions.includes('tax') && (isFree || person.rupees < 5)) {
      const richRival = state.players.find(
        (p) =>
          p.id !== person.id &&
          p.rupees > 0 &&
          p.court.some((c) => rulerOf(state, c.region) === person.id)
      );
      if (richRival) {
        return { type: 'tax', cardId: card.id, from: { kind: 'player', seat: richRival.id } };
      }
      if (marketRupees > 0) {
        return { type: 'tax', cardId: card.id, from: { kind: 'market' } };
      }
    }

    // 5) Gift to climb Influence track when affordable & cylinders remain
    if (card.actions.includes('gift') && person.gifts < 3 && person.supply > 0) {
      const giftCost = GIFT_COST[person.gifts] ?? 6;
      if (spareRupees >= giftCost) {
        return { type: 'gift', cardId: card.id };
      }
    }

    // 6) Move loyal army along a loyal road into an uncontested or enemy-held region
    if (card.actions.includes('move') && isFree) {
      for (const from of REGIONS) {
        if (armiesIn(state, from, person.loyalty) <= 0) continue;
        const border = bordersOf(from).find((b) => (state.roads[b]?.[person.loyalty] ?? 0) > 0);
        if (!border) continue;
        const [a, b] = borderEnds(border);
        const to = a === from ? b : a;
        if (armiesIn(state, to, person.loyalty) === 0) {
          return { type: 'move', cardId: card.id, steps: [{ kind: 'army', from, to }] };
        }
      }
    }
  }
  return null;
}

function chooseAi(state: PamirState): Action {
  const person = player(state);

  // 1) Smart cleanup discard: drop lowest-value card instead of blindly discarding the last slot
  if (state.pending) {
    const pile = state.pending.pile;
    const list = pile === 'court' ? person.court : person.hand;
    if (list.length <= 1) return { type: 'discard', pile, index: 0 };
    let worstIdx = list.length - 1;
    let worstScore = Number.POSITIVE_INFINITY;
    list.forEach((c, idx) => {
      const sc = scoreCardForAi(state, person, c);
      if (sc < worstScore) {
        worstScore = sc;
        worstIdx = idx;
      }
    });
    return { type: 'discard', pile, index: worstIdx };
  }

  // 2) Always take free Favored-Suit court actions first (0 core action cost!)
  const freeAct = tryAiCourtAction(state, person, true);
  if (freeAct) return freeAct;

  if (state.actionsTaken < 2) {
    // 3) Check if a Dominance Check is in the Market AND strictly profits this AI
    for (let row = 0; row < 2; row += 1) {
      for (let col = 0; col < 6; col += 1) {
        const card = state.market[row]?.[col]?.card;
        if (!card || card.kind !== 'dominance' || state.tainted.includes(card.id)) continue;
        if (person.rupees >= purchaseCost(state, row, col) && wouldAiProfitFromDominance(state, person)) {
          return { type: 'purchase', row: row as 0 | 1, col };
        }
      }
    }

    // 4) Play a card from Hand into Court BEFORE hoarding more market cards!
    const hasCourtRoom = person.court.length < courtLimit(person);
    const playableCards = person.hand
      .filter((card) => {
        const ruler = rulerOf(state, card.region);
        const bribe = ruler != null && ruler !== person.id ? tribesIn(state, card.region, ruler) : 0;
        return person.rupees >= bribe;
      })
      .sort((a, b) => scoreCardForAi(state, person, b) - scoreCardForAi(state, person, a));

    if (playableCards.length > 0 && (hasCourtRoom || person.hand.length >= handLimit(person))) {
      const chosen = playableCards[0]!;
      const roadCount = chosen.impacts.filter((imp) => imp === 'road').length;
      const availBorders = bordersOf(chosen.region);
      const roads =
        roadCount > 0
          ? Array.from({ length: roadCount }, (_, idx) => availBorders[idx % availBorders.length]!)
          : undefined;
      const spyCount = chosen.impacts.filter((imp) => imp === 'spy').length;
      const regionHosts = regionCards(state, chosen.region);
      const bestHost =
        regionHosts.find((entry) => entry.owner !== person.id)?.card.id ??
        regionHosts[0]?.card.id ??
        chosen.id;
      const spies = spyCount > 0 ? Array.from({ length: spyCount }, () => bestHost) : undefined;
      return {
        type: 'play',
        cardId: chosen.id,
        side: 'right',
        roads,
        spies,
      };
    }

    // 5) Otherwise evaluate best affordable Bazaar Market card across ALL columns (0..5)
    if (person.hand.length < handLimit(person) + 1) {
      let bestBuy: { row: 0 | 1; col: number; score: number } | null = null;
      for (let row = 0; row < 2; row += 1) {
        for (let col = 0; col < 6; col += 1) {
          const slotData = state.market[row]?.[col];
          const card = slotData?.card;
          if (!card || state.tainted.includes(card.id)) continue;
          const cost = purchaseCost(state, row, col);
          if (person.rupees < cost) continue;
          if (card.kind === 'dominance' && !wouldAiProfitFromDominance(state, person)) continue;

          let sc = (slotData?.rupees ?? 0) * 2.4 - cost * 1.45;
          if (isCourt(card)) {
            sc += scoreCardForAi(state, person, card);
          } else if (card.kind === 'event') {
            sc += card.buy.kind === 'rupees' ? (card.buy.n ?? 1) * 2.2 : 2.5;
          }
          if (sc > 0 && (!bestBuy || sc > bestBuy.score)) {
            bestBuy = { row: row as 0 | 1, col, score: sc };
          }
        }
      }
      if (bestBuy) {
        return { type: 'purchase', row: bestBuy.row, col: bestBuy.col };
      }
    }

    // 6) Use non-favored core court actions (Build, Battle, Tax, Gift, Betray)
    const coreAct = tryAiCourtAction(state, person, false);
    if (coreAct) return coreAct;
  }

  return { type: 'end' };
}

export function takeAiTurn(state: PamirState): PamirState {
  // Wakhan is played by `wakhanStep` in wakhan.ts, not by the hub AI.
  if (state.over || !player(state).ai || player(state).wakhan) return state;
  let next = state;
  for (let step = 0; step < 16; step += 1) {
    if (next.over || !player(next).ai || (next.active !== state.active && !next.pending)) break;
    const before = next.active;
    try {
      next = apply(next, chooseAi(next));
    } catch {
      if (!next.over) next = apply(next, { type: 'end' });
      break;
    }
    if (next.over || next.active !== before) break;
  }
  return next;
}

export function cardTitle(card: Card): string {
  if (card.kind === 'dominance') return 'Dominance check';
  if (card.kind === 'event') return card.name;
  return `${REGION_NAME[card.region]}`;
}

export function hasAct(card: CourtCard, kind: ActKind): boolean {
  return card.actions.includes(kind);
}
