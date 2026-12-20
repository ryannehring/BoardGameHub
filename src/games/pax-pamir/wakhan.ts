import { COALITIONS, GIFT_COST, NEIGHBORS, REGION_NAME, SUIT_NAME, isCourt, prizeOf } from './data';
import { apply, courtLimit, hostageDue, isPrinted, purchaseCost, rulerOf, tribesIn } from './engine';
import { wakhanStep as legacyWakhanStep } from './legacy/wakhan';
import { battleTargets, betrayTargets, buildCost, buildLimit, isFavoredCard, taxSources } from './rules';
import type {
  Action,
  ActKind,
  BattlePick,
  Card,
  CourtCard,
  EventCard,
  Impact,
  MoveStep,
  PamirState,
  RegionId,
  Suit,
  TaxTake,
  WakhanNote,
} from './types';
import {
  allCourtCards,
  blackColumn,
  bordersInOrder,
  cardNumber,
  cleanupDiscard,
  dominantCoalition,
  frontCard,
  highestPriority,
  holdsMostSpies,
  redArrowSeats,
  redSide,
  type CourtSpot,
  type WakhanLine,
} from './wakhanCards';

/**
 * Wakhan, the official automated opponent (rulebook, second printing, pp. 16-18).
 * Every choice ends in an engine action, so the engine's own checks keep her legal.
 * Where the rulebook is silent the choice follows the designer's published answers; those
 * spots carry a "Ruling" comment.
 */

interface Plan {
  action: Action;
  text: string;
  why: string;
  target?: number;
}
/** A string says why the action is skipped. */
type Outcome = Plan | string;

interface MarketPick {
  row: 0 | 1;
  col: number;
  card: Card;
  cost: number;
  rupees: number;
}

const rs = (n: number) => `${n} ₹`;

function wakhanOf(state: PamirState) {
  return state.players[state.wakhan!.seat]!;
}

export function cardLabel(card: Card): string {
  if (card.kind === 'dominance') return 'the Dominance Check';
  if (card.kind === 'event') return `${card.name} (event)`;
  return card.name ?? `${REGION_NAME[card.region]} ${SUIT_NAME[card.suit]}`;
}

function listed(parts: string[]): string {
  return parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

function tally(names: string[]): string {
  const counts = new Map<string, number>();
  names.forEach((name) => counts.set(name, (counts.get(name) ?? 0) + 1));
  return listed([...counts].map(([name, n]) => (n === 1 ? name : `${name} ×${n}`)));
}

/* ------------------------------------------------------------------ choosing her own card */

/** Her highest-priority unused court card that shows the action and that she can pay for. */
function actingCard(state: PamirState, act: ActKind, only?: string): { card: CourtCard; why: string; purse: number } | string {
  const me = wakhanOf(state);
  const showing = allCourtCards(state).filter(
    (spot) => spot.owner === me.id && spot.card.actions.includes(act) && (!only || spot.card.id === only)
  );
  if (!showing.length) return `no court card with ${act}`;
  const fresh = showing.filter((spot) => !me.used.includes(spot.card.id));
  if (!fresh.length) return `her ${act} cards have already acted`;
  const price = act === 'gift' ? (GIFT_COST[cheapestGift(state)] ?? Infinity) : act === 'build' || act === 'betray' ? 2 : 0;
  const fee = (card: CourtCard) => {
    const agreed = state.wakhan!.agreed;
    return agreed?.cardId === card.id ? agreed.pay : (hostageDue(state, card)?.cost ?? 0);
  };
  const payable = fresh.filter((spot) => me.rupees >= price + fee(spot.card));
  if (!payable.length) return `cannot afford to ${act}`;
  const best = highestPriority(state, payable)!;
  return { card: best.spot.card, why: payable.length > 1 ? best.why : '', purse: me.rupees - fee(best.spot.card) };
}

function using(acting: { card: CourtCard; why: string }): string {
  return `Uses ${cardLabel(acting.card)}${acting.why ? ` (${acting.why})` : ''}`;
}

/* ------------------------------------------------------------------ card-based actions */

/** Her cheapest empty gift space, or -1. */
function cheapestGift(state: PamirState): number {
  const spaces = wakhanOf(state).giftSpaces ?? [false, false, false];
  return spaces.findIndex((full) => !full);
}

function planGift(state: PamirState, only?: string): Outcome {
  const space = cheapestGift(state);
  if (space < 0) return 'all gifts are placed';
  const acting = actingCard(state, 'gift', only);
  if (typeof acting === 'string') return acting;
  return {
    action: { type: 'gift', cardId: acting.card.id, space },
    text: `Gift: buys the ${rs(GIFT_COST[space]!)} gift.`,
    why: `${using(acting)}. It is the cheapest gift left and counts for all three coalitions.`,
  };
}

function planBuild(state: PamirState, only?: string): Outcome {
  const wakhan = state.wakhan!;
  const acting = actingCard(state, 'build', only);
  if (typeof acting === 'string') return acting;
  const region = frontCard(wakhan).regions.find((item) => rulerOf(state, item) === wakhan.seat);
  if (!region) return 'she rules no region';
  let armies = 0;
  while (armies < buildLimit(state) && buildCost(state, armies + 1) <= acting.purse) armies += 1;
  return {
    action: { type: 'build', cardId: acting.card.id, region, armies },
    text: `Build: ${armies} ${coalitionWord(state)} arm${armies === 1 ? 'y' : 'ies'} in ${REGION_NAME[region]}.`,
    why: `${using(acting)}. ${REGION_NAME[region]} is the leftmost region on her card that she rules, and she spends all she can.`,
  };
}

function planBetray(state: PamirState, only?: string): Outcome {
  const me = state.wakhan!.seat;
  const acting = actingCard(state, 'betray', only);
  if (typeof acting === 'string') return acting;
  const spots = betrayTargets(state, me).filter((spot) => spot.card.prize);
  const best = highestPriority(state, spots);
  if (!best) return 'no card with a prize holds one of her spies';
  const { owner, index, card } = best.spot;
  return {
    action: { type: 'betray', cardId: acting.card.id, owner, index, takePrize: true },
    text: `Betray: discards ${cardLabel(card)} from ${owner === me ? 'her own court' : `${state.players[owner]!.name}’s court`} and takes the ${coalitionName(prizeOf(card)!)} prize.`,
    why: `${using(acting)}. Target: ${best.why}.`,
    target: owner === me ? undefined : owner,
  };
}

function spyTargets(state: PamirState): CourtSpot[] {
  const me = state.wakhan!.seat;
  return allCourtCards(state).filter(
    (spot) =>
      spot.card.spies.some((spy) => spy.seat === me) &&
      battleTargets(state, me, { kind: 'card', owner: spot.owner, index: spot.index }).length > 0
  );
}

function battleOnCard(state: PamirState, acting: { card: CourtCard; why: string }, spots: CourtSpot[], rule: string): Outcome {
  const me = state.wakhan!.seat;
  const best = highestPriority(state, spots);
  if (!best) return 'no court card holds both her spies and another player’s';
  const { owner, index, card } = best.spot;
  const mine = card.spies.filter((spy) => spy.seat === me).length;
  const order = redArrowSeats(state);
  const removable = new Set(
    battleTargets(state, me, { kind: 'card', owner, index }).map((pick) => (pick as { spy: number }).spy)
  );
  const picks: BattlePick[] = card.spies
    .map((spy, at) => ({ seat: spy.seat, at }))
    .filter((spy) => spy.seat !== me && removable.has(spy.at))
    .sort((a, b) => order.indexOf(a.seat) - order.indexOf(b.seat))
    .slice(0, Math.min(mine, acting.card.rank))
    .map((spy) => ({ kind: 'spy', owner, index, spy: spy.at }));
  const hit = picks.map((pick) => card.spies[(pick as { spy: number }).spy]!.seat);
  return {
    action: { type: 'battle', cardId: acting.card.id, site: { kind: 'card', owner, index }, picks },
    text: `Battle on ${cardLabel(card)}: removes ${tally(hit.map((seat) => `${state.players[seat]!.name}’s spy`))}.`,
    why: `${using(acting)}. ${rule}${spots.length > 1 ? `, then ${best.why}` : ''}.`,
    target: hit[0],
  };
}

function planBattleSpies(state: PamirState, only?: string): Outcome {
  const acting = actingCard(state, 'battle', only);
  if (typeof acting === 'string') return acting;
  const spots = spyTargets(state);
  const most = Math.max(0, ...spots.map((spot) => spot.card.spies.length));
  return battleOnCard(
    state,
    acting,
    spots.filter((spot) => spot.card.spies.length === most),
    `It has the most spies (${most}) of the cards where she has one`
  );
}

/**
 * Pieces Wakhan may remove in a region: other players' tribes, then armies, then roads, the red
 * arrow's player first. Ruling: blocks of a coalition no player is loyal to are never targets.
 */
function regionTargets(state: PamirState, region: RegionId): { pick: BattlePick; label: string; seat: number }[] {
  const seats = redArrowSeats(state);
  // Citadel protects tribes in its region.
  const open = new Set(
    battleTargets(state, state.wakhan!.seat, { kind: 'region', region })
      .filter((pick) => pick.kind === 'tribe')
      .map((pick) => (pick as { seat: number }).seat)
  );
  const tribes = seats.filter((seat) => open.has(seat)).flatMap((seat) =>
    Array.from({ length: tribesIn(state, region, seat) }, () => ({
      pick: { kind: 'tribe', seat, region } as BattlePick,
      label: `${state.players[seat]!.name}’s tribe`,
      seat,
    }))
  );
  const enemies = seats
    .map((seat) => ({ seat, coalition: state.players[seat]!.loyalty }))
    .filter((entry, at, all) => all.findIndex((other) => other.coalition === entry.coalition) === at);
  const armies = enemies.flatMap(({ seat, coalition }) =>
    Array.from({ length: state.armies[region][coalition] }, () => ({
      pick: { kind: 'army', region, coalition } as BattlePick,
      label: `${coalitionName(coalition)} army`,
      seat,
    }))
  );
  const roads = enemies.flatMap(({ seat, coalition }) =>
    bordersInOrder(state.wakhan!, region).flatMap((border) =>
      Array.from({ length: state.roads[border]?.[coalition] ?? 0 }, () => ({
        pick: { kind: 'road', border, coalition } as BattlePick,
        label: `${coalitionName(coalition)} road`,
        seat,
      }))
    )
  );
  return [...tribes, ...armies, ...roads];
}

function planBattle(state: PamirState, only?: string): Outcome {
  const acting = actingCard(state, 'battle', only);
  if (typeof acting === 'string') return acting;
  const mine = wakhanOf(state).loyalty;
  for (const region of frontCard(state.wakhan!).regions) {
    const armies = state.armies[region][mine];
    if (!armies) continue;
    const targets = regionTargets(state, region).slice(0, Math.min(armies, acting.card.rank));
    if (!targets.length) continue;
    return {
      action: {
        type: 'battle',
        cardId: acting.card.id,
        site: { kind: 'region', region },
        picks: targets.map((target) => target.pick),
      },
      text: `Battle in ${REGION_NAME[region]}: removes ${tally(targets.map((target) => target.label))}.`,
      why: `${using(acting)}. Leftmost region on her card where she has ${mine === 'afghan' ? 'an' : 'a'} ${coalitionName(mine)} army and another player has pieces.`,
      target: targets[0]!.seat,
    };
  }
  return battleOnCard(state, acting, spyTargets(state), 'She has no region to battle in, so she battles where she and another player have spies');
}

function planTax(state: PamirState, only?: string): Outcome {
  const wakhan = state.wakhan!;
  const acting = actingCard(state, 'tax', only);
  if (typeof acting === 'string') return acting;
  const order = redArrowSeats(state);
  let left: number = acting.card.rank;
  const takes: TaxTake[] = [];
  const said: string[] = [];
  const players = taxSources(state, wakhan.seat)
    .flatMap((source) => (source.kind === 'player' ? [{ seat: source.seat, rupees: state.players[source.seat]!.rupees, open: source.n }] : []))
    .sort((a, b) => b.rupees - a.rupees || order.indexOf(a.seat) - order.indexOf(b.seat));
  for (const { seat, open } of players) {
    const n = Math.min(left, open);
    if (n <= 0) continue;
    takes.push({ kind: 'player', seat, n });
    said.push(`${rs(n)} from ${state.players[seat]!.name}`);
    left -= n;
  }
  let market = 0;
  const rows = redSide(wakhan) === 'top' ? [0, 1] : [1, 0];
  for (let col = 0; col < 6; col += 1) {
    for (const row of rows) {
      const slot = state.market[row]![col]!;
      const n = slot.card ? Math.min(left, slot.rupees) : 0;
      if (n <= 0) continue;
      takes.push({ kind: 'market', row, col, n });
      market += n;
      left -= n;
    }
  }
  if (market) said.push(`${rs(market)} from the leftmost market cards`);
  if (!takes.length) return 'there are no rupees she can tax';
  return {
    action: { type: 'tax', cardId: acting.card.id, from: { kind: 'split', takes } },
    text: `Tax: takes ${listed(said)}.`,
    why: `${using(acting)}. ${
      players.length
        ? 'She rules a region in that court, and players come before the market, richest first.'
        : 'No player can be taxed.'
    }`,
    target: players[0]?.seat,
  };
}

/** Army moves one at a time, each judged on the board the last one left. */
function moveSteps(state: PamirState, count: number): MoveStep[] {
  const board = structuredClone(state);
  const wakhan = board.wakhan!;
  const mine = wakhanOf(board).loyalty;
  const order = frontCard(wakhan).regions;
  const steps: MoveStep[] = [];
  const next = (): MoveStep | null => {
    for (const from of order) {
      if (!board.armies[from][mine]) continue;
      if (rulerOf(board, from) === wakhan.seat) {
        board.armies[from][mine] -= 1;
        const keeps = rulerOf(board, from) === wakhan.seat;
        board.armies[from][mine] += 1;
        if (!keeps) continue;
      }
      // Ruling: she stops once her armies match the other players' tribes there.
      const to = order.find(
        (region) =>
          NEIGHBORS[from].includes(region) &&
          board.armies[region][mine] <
            board.players.reduce((sum, _person, seat) => sum + (seat === wakhan.seat ? 0 : tribesIn(board, region, seat)), 0)
      );
      if (to) return { kind: 'army', from, to };
    }
    return null;
  };
  while (steps.length < count) {
    const step = next();
    if (!step || step.kind !== 'army') break;
    board.armies[step.from][mine] -= 1;
    board.armies[step.to][mine] += 1;
    steps.push(step);
  }
  return steps;
}

function planMove(state: PamirState, only?: string): Outcome {
  const acting = actingCard(state, 'move', only);
  if (typeof acting === 'string') return acting;
  const steps = moveSteps(state, acting.card.rank);
  if (!steps.length) return 'no army can move next to another player’s tribes';
  return {
    action: { type: 'move', cardId: acting.card.id, steps },
    text: `Move: ${listed(steps.map((step) => (step.kind === 'army' ? `${REGION_NAME[step.from]} to ${REGION_NAME[step.to]}` : '')))}.`,
    why: `${using(acting)}. Her ${coalitionName(wakhanOf(state).loyalty)} armies go where other players have more tribes than she has armies; she needs no roads.`,
  };
}

const PLAN_ACT: Record<ActKind, (state: PamirState, only?: string) => Outcome> = {
  tax: planTax,
  gift: planGift,
  build: planBuild,
  move: planMove,
  betray: planBetray,
  battle: planBattle,
};

/* ------------------------------------------------------------------ radicalize */

/** Cards she can legally buy. The Dominance Check is only ever bought through her Ambition. */
function buyable(state: PamirState): MarketPick[] {
  const purse = wakhanOf(state).rupees;
  return state.market.flatMap((slots, row) =>
    slots.flatMap((slot, col) => {
      const cost = purchaseCost(state, row, col);
      if (!slot.card || slot.card.kind === 'dominance' || state.tainted.includes(slot.card.id) || cost > purse) return [];
      if (slot.card.kind === 'event' && slot.card.code === 'public-withdrawal') return [];
      return [{ row: row as 0 | 1, col, card: slot.card, cost, rupees: slot.rupees }];
    })
  );
}

/** Ties go to the cheapest card, then the highest card number. Rupees lying on a card do not count. */
function cheapest(picks: MarketPick[]): MarketPick | undefined {
  return [...picks].sort((a, b) => a.cost - b.cost || cardNumber(b.card) - cardNumber(a.card))[0];
}

function icons(card: Card, kinds: Impact[]): number {
  return isCourt(card) ? card.impacts.filter((impact) => kinds.includes(impact)).length : 0;
}

/** Ruling: if nothing in the market has the icons, all cards tie at zero and she still buys one. */
function mostIcons(picks: MarketPick[], kinds: Impact[]): MarketPick | undefined {
  const most = Math.max(0, ...picks.map((pick) => icons(pick.card, kinds)));
  return cheapest(picks.filter((pick) => icons(pick.card, kinds) === most));
}

function buy(pick: MarketPick | undefined, why: string, none: string): Outcome {
  if (!pick) return none;
  return {
    action: { type: 'radicalize', row: pick.row, col: pick.col },
    text: `Radicalize: buys ${cardLabel(pick.card)} for ${pick.cost === 0 ? 'nothing' : rs(pick.cost)}.`,
    why,
  };
}

function topOfSuit(state: PamirState, suit: Suit): Outcome {
  const cards = buyable(state).filter((pick) => isCourt(pick.card) && pick.card.suit === suit);
  const rank = Math.max(0, ...cards.map((pick) => (pick.card as CourtCard).rank));
  return buy(
    cheapest(cards.filter((pick) => (pick.card as CourtCard).rank === rank)),
    `Highest ranked ${suit} card she can buy (rank ${rank}).`,
    `no ${suit} card she can buy`
  );
}

/** Rupees gained: those on the card, leverage and any the event pays, minus the price. */
function netRupees(state: PamirState, pick: MarketPick): number {
  const event = (card: EventCard) => (card.code === 'persian-aristocracy' ? 3 : 0);
  const bonus = pick.card.kind === 'event' ? event(pick.card) : icons(pick.card, ['leverage']) * 2;
  return pick.rupees + bonus - pick.cost;
}

/** Plays the card on a copy of the table to see whether she ends up ruling its region. */
function wouldGainControl(state: PamirState, pick: MarketPick): boolean {
  if (!isCourt(pick.card) || rulerOf(state, pick.card.region) === state.wakhan!.seat) return false;
  try {
    let board = apply(state, { type: 'radicalize', row: pick.row, col: pick.col });
    const ask = board.wakhan!.ask;
    if (ask) {
      if (ask.purse < ask.amount) return false;
      board = apply(board, { type: 'answer-bribe', pay: ask.amount });
    }
    if (!board.wakhan!.playing) return false;
    return rulerOf(apply(board, playBought(board)), pick.card.region) === state.wakhan!.seat;
  } catch {
    return false;
  }
}

function planRadicalize(state: PamirState): Outcome {
  const cards = buyable(state);
  const wakhan = state.wakhan!;
  if (state.market.flat().some((slot) => slot.card?.kind === 'dominance')) {
    const dominant = dominantCoalition(state);
    if (!dominant) {
      return buy(
        mostIcons(cards, ['spy', 'tribe']),
        'A Dominance Check is in the market and no coalition is dominant: most spy and tribe icons, then cheapest.',
        'no card she can buy'
      );
    }
    const patriot = cheapest(cards.filter((pick) => isCourt(pick.card) && pick.card.patriot && pick.card.loyalty === dominant));
    if (patriot) {
      return buy(patriot, `A Dominance Check is in the market: cheapest ${coalitionName(dominant)} patriot.`, '');
    }
    return buy(
      mostIcons(cards, ['army', 'road']),
      'A Dominance Check is in the market and no matching patriot can be bought: most army and road icons, then cheapest.',
      'no card she can buy'
    );
  }
  const first = redSide(wakhan) === 'top' ? 0 : 1;
  const start = blackColumn(wakhan);
  for (const row of [first, 1 - first]) {
    for (let col = start; col >= 0; col -= 1) {
      const pick = cards.find((item) => item.row === row && item.col === col);
      if (!pick) continue;
      const exact = row === first && col === start;
      return buy(
        pick,
        `The arrows point at the ${first === 0 ? 'top' : 'bottom'} row, column ${start}${
          exact ? '' : `; the first card she can buy from there is ${row === first ? '' : 'in the other row, '}column ${col}`
        }.`,
        ''
      );
    }
  }
  return 'no card she can buy';
}

function planLine(state: PamirState, line: WakhanLine): Outcome {
  const me = wakhanOf(state);
  switch (line) {
    case 'tax':
    case 'build':
    case 'move':
    case 'betray':
    case 'battle':
      return PLAN_ACT[line](state);
    case 'battle-spies':
      return planBattleSpies(state);
    case 'radicalize':
      return planRadicalize(state);
    case 'military-if-favored':
      return state.favored === 'military' ? topOfSuit(state, 'military') : 'military is not favored';
    case 'economic-if-political':
      return state.favored === 'political' ? topOfSuit(state, 'economic') : 'political is not favored';
    case 'top-political':
      return topOfSuit(state, 'political');
    case 'top-intelligence':
      return topOfSuit(state, 'intelligence');
    case 'any-intelligence':
      return buy(
        cheapest(buyable(state).filter((pick) => isCourt(pick.card) && pick.card.suit === 'intelligence')),
        'Cheapest intelligence card, then the highest card number.',
        'no intelligence card she can buy'
      );
    case 'most-rupees': {
      if (me.rupees >= 2) return `she has ${rs(me.rupees)}`;
      const cards = buyable(state);
      const most = Math.max(...cards.map((pick) => netRupees(state, pick)));
      return buy(
        cheapest(cards.filter((pick) => netRupees(state, pick) === most)),
        `Nets her the most rupees (${most}).`,
        'no card she can buy'
      );
    }
    case 'gain-control': {
      const pick = cheapest(buyable(state).filter((item) => wouldGainControl(state, item)));
      return buy(pick, `It gives her control of ${pick ? REGION_NAME[(pick.card as CourtCard).region] : ''}.`, 'no card would gain her a region');
    }
    case 'most-blocks': {
      const pick = mostIcons(buyable(state).filter((item) => isCourt(item.card)), ['army', 'road']);
      return buy(pick, `Most army and road icons (${pick ? icons(pick.card, ['army', 'road']) : 0}).`, 'no card she can buy');
    }
    case 'most-cylinders': {
      const dominant = dominantCoalition(state);
      if (dominant) return `the ${coalitionName(dominant)} coalition is dominant`;
      const pick = mostIcons(buyable(state).filter((item) => isCourt(item.card)), ['spy', 'tribe']);
      return buy(pick, `Most spy and tribe icons (${pick ? icons(pick.card, ['spy', 'tribe']) : 0}).`, 'no card she can buy');
    }
    case 'need-move':
      if (me.court.some((card) => card.actions.includes('move'))) return 'she already has a card with Move';
      return buy(
        cheapest(buyable(state).filter((pick) => isCourt(pick.card) && pick.card.actions.includes('move'))),
        'She has no card with Move; this is the cheapest.',
        'no card with Move she can buy'
      );
    case 'dominant-patriot': {
      const dominant = dominantCoalition(state);
      if (!dominant) return 'no coalition is dominant';
      return buy(
        cheapest(buyable(state).filter((pick) => isCourt(pick.card) && pick.card.patriot && pick.card.loyalty === dominant)),
        `Cheapest patriot of the dominant ${coalitionName(dominant)} coalition.`,
        `no ${coalitionName(dominant)} patriot she can buy`
      );
    }
    case 'court-full':
      if (me.court.length < courtLimit(me)) return `her court is below its limit (${me.court.length}/${courtLimit(me)})`;
      return topOfSuit(state, 'political');
    case 'fewer-spies': {
      const spies = (seat: number) =>
        allCourtCards(state).reduce((sum, spot) => sum + spot.card.spies.filter((spy) => spy.seat === seat).length, 0);
      if (!state.players.some((person) => !person.wakhan && spies(person.id) > spies(me.id))) return 'no player has more spies';
      return topOfSuit(state, 'intelligence');
    }
  }
}

/** Placement for the card she just bought: side, road borders and spies. */
function playBought(state: PamirState): Extract<Action, { type: 'play' }> {
  const wakhan = state.wakhan!;
  const me = wakhanOf(state);
  const card = me.hand.find((item) => item.id === wakhan.playing)!;
  const side = redSide(wakhan) === 'top' ? 'left' : 'right';
  const borders = bordersInOrder(wakhan, card.region);
  const roads: string[] = [];
  const spies: string[] = [];
  const board = structuredClone(state);
  const played = structuredClone(card);
  const court = board.players[me.id]!.court;
  if (side === 'left') court.unshift(played);
  else court.push(played);
  for (const impact of card.impacts) {
    if (impact === 'road') roads.push(borders[roads.length % borders.length]!);
    if (impact === 'favor') board.favored = card.suit;
    else if (impact.startsWith('favor-')) board.favored = impact.slice(6) as Suit;
    if (impact === 'army') board.armies[card.region][me.loyalty] += 1;
    if (impact === 'spy') {
      const here = allCourtCards(board).filter((spot) => spot.card.region === card.region);
      const open = here.filter((spot) => !holdsMostSpies(spot.card, me.id));
      // Ruling: if she already has the most spies on every card there, the icon is still placed.
      const { spot } = highestPriority(board, open.length ? open : here)!;
      spot.card.spies.push({ seat: me.id });
      spies.push(spot.card.id);
    }
  }
  return { type: 'play', cardId: card.id, side, roads: roads.length ? roads : undefined, spies: spies.length ? spies : undefined };
}

function describePlay(state: PamirState, action: Extract<Action, { type: 'play' }>): { text: string; why: string } {
  const me = wakhanOf(state);
  const card = me.hand.find((item) => item.id === action.cardId)!;
  const region = REGION_NAME[card.region];
  const parts: string[] = [];
  const count = (impact: Impact) => card.impacts.filter((item) => item === impact).length;
  if (count('army')) parts.push(`${count('army')} ${coalitionWord(state)} arm${count('army') === 1 ? 'y' : 'ies'}`);
  if (count('tribe')) parts.push(`${count('tribe')} tribe${count('tribe') === 1 ? '' : 's'}`);
  if (action.roads) {
    parts.push(
      tally(action.roads.map((border) => `road to ${REGION_NAME[border.split('|').find((end) => end !== card.region) as RegionId]}`))
    );
  }
  if (action.spies) {
    const name = (id: string) => {
      if (id === card.id) return 'spy on this card';
      const spot = allCourtCards(state).find((item) => item.card.id === id)!;
      return `spy on ${spot.owner === me.id ? 'her' : `${state.players[spot.owner]!.name}’s`} ${cardLabel(spot.card)}`;
    };
    parts.push(tally(action.spies.map(name)));
  }
  if (count('leverage')) parts.push(`+${rs(count('leverage') * 2)}`);
  const favor = card.impacts.find((impact) => impact.startsWith('favor'));
  if (favor) parts.push(`${SUIT_NAME[favor === 'favor' ? card.suit : (favor.slice(6) as Suit)]} favored`);
  return {
    text: `Plays ${cardLabel(card)} (${region}) to the ${action.side}${parts.length ? `: ${listed(parts)}` : ''}.`,
    why: [
      `Red arrow points at ${action.side === 'left' ? 'Top/Left' : 'Bottom/Right'}.`,
      action.roads ? 'Roads follow the card’s region order.' : '',
      action.spies ? 'Spies go on the highest priority card where she does not have the most.' : '',
    ]
      .filter(Boolean)
      .join(' '),
  };
}

/* ------------------------------------------------------------------ Wakhan's Ambition */

/** Buy the Dominance Check if she would score more than anyone else from it, or win the game. */
function planAmbition(state: PamirState): Plan | null {
  const me = wakhanOf(state);
  for (const row of [0, 1] as const) {
    for (let col = 0; col < 6; col += 1) {
      const card = state.market[row]![col]!.card;
      if (card?.kind !== 'dominance' || state.tainted.includes(card.id) || purchaseCost(state, row, col) > me.rupees) continue;
      const action: Action = { type: 'radicalize', row, col };
      const after = apply(state, action);
      const gain = (seat: number) => after.lastDominance!.awards[seat]!.vpDelta;
      const most = state.players.every((person) => person.wakhan || gain(person.id) < gain(me.id));
      const wins = after.over && after.winners.length === 1 && after.winners[0] === me.id;
      if (!most && !wins) return null;
      return {
        action,
        text: `Ambition: buys the Dominance Check for ${rs(purchaseCost(state, row, col))}.`,
        why: wins ? 'It wins her the game.' : `She scores the most points from it (${gain(me.id)}).`,
      };
    }
  }
  return null;
}

/* ------------------------------------------------------------------ her turn */

function coalitionName(coalition: (typeof COALITIONS)[number]): string {
  return coalition[0]!.toUpperCase() + coalition.slice(1);
}

function coalitionWord(state: PamirState): string {
  return coalitionName(wakhanOf(state).loyalty);
}

function tell(state: PamirState, note: WakhanNote) {
  state.wakhan!.notes.push(note);
  if (!note.done) return;
  state.log.unshift(`Wakhan — ${note.text}${note.why ? ` ${note.why}` : ''}`);
  if (state.log.length > 40) state.log.length = 40;
}

/**
 * Carry out a plan, first asking a human who holds the acting card hostage what they charge.
 * Returns null when the engine rejects it, which the caller treats as "cannot be taken".
 */
function carryOut(state: PamirState, plan: Plan, at: Pick<WakhanNote, 'at' | 'line'>): { next: PamirState; asked: boolean } | null {
  try {
    const { action } = plan;
    if ('cardId' in action && action.type !== 'play' && action.type !== 'ask-hostage') {
      const card = wakhanOf(state).court.find((item) => item.id === action.cardId)!;
      const due = hostageDue(state, card);
      if (due && !state.players[due.seat]!.ai && state.wakhan!.agreed?.cardId !== card.id) {
        return { next: apply(state, { type: 'ask-hostage', cardId: card.id, act: action.type as ActKind }), asked: true };
      }
    }
    const next = apply(state, action);
    tell(next, { ...at, done: true, text: plan.text, why: plan.why, target: plan.target });
    return { next, asked: false };
  } catch {
    return null;
  }
}

/** One visible step of Wakhan's turn. Returns the same state when it is not hers to act. */
export function wakhanStep(state: PamirState): PamirState {
  if (!isPrinted(state)) return legacyWakhanStep(state);
  if (!state.wakhan || state.over || state.active !== state.wakhan.seat || state.wakhan.ask || state.prompt) return state;
  const work = structuredClone(state);
  const wakhan = work.wakhan!;

  if (work.pending?.pile === 'hand') {
    const card = wakhanOf(work).hand[0]!;
    const next = apply(work, { type: 'discard', pile: 'hand', index: 0 });
    tell(next, { at: 'cleanup', done: true, text: `Cleanup: discards ${cardLabel(card)} from her hand.` });
    return next;
  }

  if (work.pending) {
    const pick = cleanupDiscard(work)!;
    const next = apply(work, { type: 'discard', pile: 'court', index: pick.spot.index });
    const line = { at: 'cleanup' as const, done: true, text: `Cleanup: discards ${cardLabel(pick.spot.card)}.`, why: `Chosen by: ${pick.why}.` };
    tell(next, line);
    return next;
  }

  if (wakhan.playing) {
    const action = playBought(work);
    const said = describePlay(work, action);
    const next = apply(work, action);
    tell(next, { at: 'line', line: (wakhan.line + 2) % 3, done: true, ...said });
    return next;
  }

  while (wakhan.phase === 'actions') {
    if (work.actionsTaken >= 2 || wakhan.skipped >= 3) {
      wakhan.phase = 'bonus';
      break;
    }
    const ambition = planAmbition(work);
    const bought = ambition && carryOut(work, ambition, { at: 'ambition' });
    if (bought) {
      bought.next.wakhan!.skipped = 0;
      return bought.next;
    }
    const line = wakhan.line;
    const plan = planLine(work, frontCard(wakhan).actions[line]!);
    const result = typeof plan === 'string' ? null : carryOut(work, plan, { at: 'line', line });
    if (result?.asked) return result.next;
    const after = (result?.next ?? work).wakhan!;
    after.line = (line + 1) % 3;
    if (result) {
      after.skipped = 0;
      return result.next;
    }
    after.skipped += 1;
    after.notes.push({ at: 'line', line, done: false, text: typeof plan === 'string' ? plan : 'it cannot be taken' });
  }

  // Bonus actions: one pass over her court, left to right, first action on each card that works.
  for (const card of wakhanOf(work).court) {
    if (wakhan.visited.includes(card.id)) continue;
    if (isFavoredCard(work, wakhan.seat, card) && !wakhanOf(work).used.includes(card.id)) {
      for (const act of card.actions) {
        const plan = PLAN_ACT[act](work, card.id);
        const result = typeof plan === 'string' ? null : carryOut(work, plan, { at: 'bonus' });
        if (!result) continue;
        if (!result.asked) result.next.wakhan!.visited.push(card.id);
        return result.next;
      }
    }
    wakhan.visited.push(card.id);
  }

  return apply(work, { type: 'end' });
}

/** The line of her AI card she looks at next, for display. */
export function currentLine(state: PamirState): number | null {
  const wakhan = state.wakhan;
  if (!wakhan || state.over || state.active !== wakhan.seat || wakhan.phase !== 'actions') return null;
  return wakhan.line;
}
