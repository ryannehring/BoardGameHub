import { nextStateRandom, shuffleArray } from '../../hub/random';
import { distinctNames, listNames } from '../../hub/words';
import {
  BURN_COUNT,
  DECK_SIZE,
  GAME_NAME,
  MASCOTS,
  MASCOT_IDS,
  MASCOT_PAYOUTS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  PARTY_POTS,
  PARTY_SWAP_COUNT,
  PLAYER_COLORS,
  SIDE_BETS,
  SIDE_BET_IDS,
  SIDE_BET_PAYOUTS,
  START_CASH,
  TIER_NAMES,
  TOTAL_RACES,
  buildFullDeck,
  cardTitle,
  handSizeFor,
  isPartyModeCount,
  lifeOutcomeFor,
  randomSetupCards,
  sneakCountFor,
  ticketsPerPlayer,
} from './data';
import {
  evaluateSideBet,
  foldAndReshuffle,
  freshFacts,
  freshRunners,
  isDecided,
  playCard,
  raceOrder,
} from './race';
import type {
  DerbyAction,
  DerbyLogEntry,
  DerbyPlayer,
  DerbySeat,
  DerbyState,
  FlipRecord,
  MascotId,
  RaceCard,
  RaceResult,
  Runners,
  Ticket,
  TicketResult,
  TicketStack,
  TicketTier,
} from './types';

/** Flips kept with their full beat list so late screens can catch up. */
const KEEP_FLIPS = 4;
const KEEP_LOG = 240;

export const ALL_STACKS: readonly TicketStack[] = [...MASCOT_IDS, 'yes', 'no'];

export const getPlayer = (state: DerbyState, id: string | null | undefined): DerbyPlayer | undefined =>
  state.players.find((p) => p.id === id);

export const isFinal = (state: Pick<DerbyState, 'race' | 'totalRaces'>) =>
  state.race === state.totalRaces && state.totalRaces > 1;

/** True on Race 3 right after `playerId` drafts their final ticket and must pick 1 ticket to double (p. 27). */
export function needsDoublePick(state: DerbyState, playerId: string | null | undefined): boolean {
  if (!playerId || state.phase !== 'betting' || !isFinal(state) || state.draft[0] !== playerId) return false;
  const p = getPlayer(state, playerId);
  if (!p) return false;
  return p.tickets.length >= ticketsPerPlayer(state.players.length) && !p.tickets.some((t) => t.doubled);
}

export function stackName(stack: TicketStack): string {
  if (stack === 'yes') return 'Side Bet: YES';
  if (stack === 'no') return 'Side Bet: NO';
  return MASCOTS[stack].name;
}

export function ticketTitle(ticket: Pick<Ticket, 'stack' | 'tier' | 'risk'>, partyMode = false): string {
  if (partyMode) return `${stackName(ticket.stack)} (Split pot)`;
  return `${stackName(ticket.stack)} (${TIER_NAMES[ticket.tier].replace(' Bet', '')} · ${ticket.risk === 'safe' ? 'Safe' : 'Risky'})`;
}

export function standings(state: DerbyState): DerbyPlayer[] {
  return [...state.players].sort((a, b) => b.cash - a.cash);
}

export function waitingFor(state: DerbyState): string[] {
  switch (state.phase) {
    case 'betting':
      return state.partyMode ? state.players.filter((p) => !p.ready).map((p) => p.id) : state.draft.slice(0, 1);
    case 'doubling':
      return state.players.filter((p) => !p.ready).map((p) => p.id);
    case 'fixing':
      return state.players.filter((p) => p.sneaked === null).map((p) => p.id);
    case 'racing':
      return state.autoFlip ? [] : [state.flipper];
    case 'payout':
      return state.players.filter((p) => !p.ready).map((p) => p.id);
    default:
      return [];
  }
}

export function openStacks(state: DerbyState): Array<{ stack: TicketStack; tier: TicketTier }> {
  const out: Array<{ stack: TicketStack; tier: TicketTier }> = [];
  for (const stack of ALL_STACKS) {
    if (state.stacks[stack].length > 0) out.push({ stack, tier: state.stacks[stack][0] });
  }
  return out;
}

function emptyStacks(): Record<TicketStack, TicketTier[]> {
  return {
    mum: [0, 1, 2],
    dangle: [0, 1, 2],
    hurley: [0, 1, 2],
    gobbler: [0, 1, 2],
    yes: [0, 1, 2],
    no: [0, 1, 2],
  };
}

function sortPublicDeck(cards: RaceCard[]): RaceCard[] {
  const order = (c: RaceCard) => (c.who ? MASCOT_IDS.indexOf(c.who) : MASCOT_IDS.length);
  return [...cards].sort(
    (a, b) =>
      order(a) - order(b) ||
      Number(Boolean(b.starter)) - Number(Boolean(a.starter)) ||
      a.artKey.localeCompare(b.artKey)
  );
}

const roll = (state: DerbyState) => () => nextStateRandom(state);

function say(state: DerbyState, text: string, extra: Pick<DerbyLogEntry, 'mascot' | 'flip' | 'hold'> = {}) {
  state.log.push({ id: state.nextId++, race: state.race, text, ...extra });
  if (state.log.length > KEEP_LOG) state.log.splice(0, state.log.length - KEEP_LOG);
}

export function createDerby(
  seats: DerbySeat[],
  seed: number,
  totalRaces = TOTAL_RACES,
  autoFlip = false
): DerbyState {
  if (seats.length < MIN_PLAYERS || seats.length > MAX_PLAYERS) {
    throw new Error(`${GAME_NAME} needs ${MIN_PLAYERS} to ${MAX_PLAYERS} players.`);
  }
  const partyMode = isPartyModeCount(seats.length);
  const names = distinctNames(seats.map((seat) => seat.name));
  const state: DerbyState = {
    seed: seed >>> 0,
    rng: seed >>> 0,
    phase: 'betting',
    race: 1,
    totalRaces,
    brisk: false,
    autoFlip,
    partyMode,
    reserveDeck: [],
    players: seats.map((seat, i) => ({
      id: `p${i + 1}`,
      name: names[i],
      color: PLAYER_COLORS[i % PLAYER_COLORS.length],
      isAi: seat.isAi,
      cash: partyMode ? 0 : START_CASH,
      tickets: [],
      hand: [],
      sneaked: null,
      ready: false,
    })),
    firstDrafter: 0,
    draft: [],
    sideBetDeck: [],
    activeSideBet: 'any_dq',
    publicDeck: [],
    stacks: emptyStacks(),
    deck: [],
    flipped: [],
    burned: [],
    runners: freshRunners(),
    facts: freshFacts(),
    flipper: 'p1',
    flipsThisRace: 0,
    flipSeq: 0,
    recent: [],
    history: [],
    lifeOutcomes: {},
    winners: [],
    log: [],
    nextId: 1,
  };

  const random = roll(state);
  const count = state.players.length;

  // Shuffle all 12 side bet cards and draw the first one.
  state.sideBetDeck = shuffleArray(SIDE_BET_IDS, random);
  state.activeSideBet = state.sideBetDeck.shift()!;

  // Build the 53-card deck: pull out the 4 starter Recover Then 2 cards, shuffle the remaining 49.
  const all = buildFullDeck().map((c): RaceCard => ({ ...c, id: `c${state.nextId++}`, by: null }));
  const starters = all.filter((c) => c.starter);
  const others = shuffleArray(all.filter((c) => !c.starter), random);

  if (partyMode) {
    // Official 9+ Player Variant (p. 28): no player hands; 4 starters + 14 random cards face up, rest in reserve box.
    const partyRandomCount = DECK_SIZE - starters.length;
    state.publicDeck = sortPublicDeck([...starters, ...others.slice(0, partyRandomCount)]);
    state.reserveDeck = others.slice(partyRandomCount);
  } else {
    const handSize = handSizeFor(count);
    let cursor = 0;
    for (const player of state.players) {
      player.hand = others.slice(cursor, cursor + handSize).map((c) => ({ ...c, by: player.id }));
      cursor += handSize;
    }
    const extraPublic = others.slice(cursor, cursor + randomSetupCards(count));
    state.publicDeck = sortPublicDeck([...starters, ...extraPublic]);
    state.reserveDeck = [];
  }

  // Random first drafter in Race 1; rotates clockwise in Races 2 and 3.
  state.firstDrafter = Math.floor(random() * count);
  setupDraftAndLog(state);
  return state;
}

function setupDraftAndLog(state: DerbyState) {
  const count = state.players.length;
  const rounds = ticketsPerPlayer(count);
  const forward = Array.from({ length: count }, (_, i) => state.players[(state.firstDrafter + i) % count].id);
  const backward = [...forward].reverse();

  if (state.partyMode) {
    state.draft = [];
    state.flipper = state.players[state.firstDrafter % count].id;
  } else {
    // Official snake draft:
    // 3–8p: 1..N, N..1 (2 tickets each)
    // 2p:   1, 2, 2, 1, 1, 2 (3 tickets each)
    state.draft = Array.from({ length: rounds }, (_, r) => (r % 2 === 0 ? forward : backward)).flat();
    state.flipper = forward[0];
  }
  state.phase = 'betting';
  state.stacks = emptyStacks();
  state.runners = freshRunners();
  state.facts = freshFacts();
  state.deck = [];
  state.flipped = [];
  state.burned = [];
  state.flipsThisRace = 0;
  state.recent = [];
  for (const p of state.players) {
    p.tickets = [];
    p.sneaked = null;
    p.ready = false;
  }
  say(
    state,
    state.partyMode
      ? isFinal(state)
        ? `Race ${state.race} (The Final · 9+ Party Mode): pick 1 Mascot + YES/NO and double one of your two bets!`
        : `Race ${state.race} (9+ Party Mode): everyone picks 1 Mascot + YES/NO simultaneously! Pots: $18 / $12 / $6 / $18.`
      : isFinal(state)
      ? `Race ${state.race} (The Final): pick 1 ticket to double after betting!`
      : `Race ${state.race} betting is open! Side bet: “${SIDE_BETS[state.activeSideBet].question}”`
  );
}

function startRace(state: DerbyState) {
  const random = roll(state);
  const sneaked = state.partyMode
    ? []
    : state.players.flatMap((p) => (p.sneaked ?? []).map((c) => ({ ...c, by: p.id })));
  const combined = shuffleArray([...state.publicDeck.map((c) => ({ ...c, by: null })), ...sneaked], random);
  // Official rule p. 18: burn 3 cards face down ("3, 2, 1… GO!").
  state.burned = combined.slice(0, BURN_COUNT);
  state.deck = combined.slice(BURN_COUNT);
  state.flipped = [];
  state.phase = 'racing';
  say(
    state,
    state.partyMode
      ? `The ${combined.length}-card racing deck is shuffled. 3 cards burned… GO!`
      : `The ${combined.length}-card racing deck is shuffled (${sneaked.length} secret). 3 cards burned… GO!`
  );
  if (state.deck.length !== DECK_SIZE - BURN_COUNT) {
    // Only triggers if caller constructed a custom non-standard deck; normal play is always 18 - 3 = 15.
    say(state, `Racing deck has ${state.deck.length} face-down cards.`);
  }
}

const ORDINAL = ['', '1st', '2nd', '3rd', '4th'];

function mascotNames(ids: readonly MascotId[]): string {
  return listNames(ids.map((id) => MASCOTS[id].name));
}

export function describeFlip(flip: FlipRecord): string {
  const { card, beats } = flip;
  const parts: string[] = [];
  for (const beat of beats) {
    if (beat.kind === 'recover') parts.push(`${mascotNames(beat.who)} recovers`);
    else if (beat.kind === 'move') parts.push(`${mascotNames(beat.who)} moves`);
    else if (beat.kind === 'crawl') parts.push(`${mascotNames(beat.who)} crawls 1`);
    else if (beat.kind === 'swerve') parts.push(`${mascotNames(beat.who)} swerves`);
    else if (beat.kind === 'fall') parts.push(`${mascotNames(beat.who)} falls down`);
    else if (beat.kind === 'turn') parts.push(`${mascotNames(beat.who)} turns around`);
    else if (beat.kind === 'collide') parts.push(`${mascotNames(beat.who)} knocked down!`);
    else if (beat.kind === 'dq_ko') parts.push(`${mascotNames(beat.who)} KNOCKED OUT (DQ)!`);
    else if (beat.kind === 'dq_oob') parts.push(`${mascotNames(beat.who)} OUT OF BOUNDS (DQ)!`);
    else if (beat.kind === 'finish') {
      const place = beat.after[beat.who[0]]?.podiumPlace ?? 0;
      parts.push(`${mascotNames(beat.who)} takes ${ORDINAL[place]}`);
    } else if (beat.kind === 'dud') parts.push('no effect');
    else if (beat.kind === 'fold') parts.push('mat folds forward!');
    else if (beat.kind === 'reshuffle') parts.push('deck reshuffled (3 burned)');
    else if (beat.kind === 'sidebet_yes') parts.push('Side Bet flips to YES!');
  }
  const head = card.who ? `${MASCOTS[card.who].name}: ${cardTitle(card)}` : cardTitle(card);
  return `${head} — ${parts.join(', ')}.`;
}

function flip(state: DerbyState, actorId: string) {
  const card = state.deck.shift()!;
  const random = roll(state);
  const before = state.runners;
  const beforeBackEdge = state.facts.backEdge;
  const beforeFoldLevel = state.facts.foldLevel;

  state.flipped.push(card);
  state.flipsThisRace += 1;
  state.flipSeq += 1;

  const played = playCard(before, state.facts, card, state.activeSideBet);
  const beats = [...played.beats];
  state.runners = played.runners;
  state.facts = played.facts;

  let folds = 0;
  // If the deck runs out before the race is decided, fold the mat forward, DQ stragglers, reshuffle (incl. burned), burn 3.
  while (!state.deck.length && !isDecided(state.runners)) {
    const folded = foldAndReshuffle(
      state.runners,
      state.facts,
      state.flipped,
      state.burned,
      state.activeSideBet,
      random
    );
    folds += 1;
    state.runners = folded.runners;
    state.facts = folded.facts;
    state.deck = folded.deck;
    state.flipped = folded.flipped;
    state.burned = folded.burned;
    beats.push(...folded.beats);
    if (folded.beats.some((b) => b.kind === 'fold') && !isDecided(state.runners) && !state.deck.length) {
      break;
    }
  }
  void folds;

  const record: FlipRecord = {
    seq: state.flipSeq,
    card,
    by: actorId,
    before,
    beforeBackEdge,
    beforeFoldLevel,
    beats,
  };
  state.recent = [...state.recent, record].slice(-KEEP_FLIPS);

  const actorName = actorId === 'dealer' ? 'Dealer' : getPlayer(state, actorId)?.name ?? 'Dealer';
  say(state, `${actorName} flips ${describeFlip(record)}`, {
    flip: record.seq,
    ...(card.who ? { mascot: card.who } : {}),
  });

  if (actorId !== 'dealer') {
    const seatIdx = state.players.findIndex((p) => p.id === actorId);
    if (seatIdx >= 0) {
      state.flipper = state.players[(seatIdx + 1) % state.players.length].id;
    }
  }

  if (isDecided(state.runners)) {
    settleRace(state);
  }
}

export function settleTicket(ticket: Ticket, runners: Runners, sideBetYes: boolean): TicketResult {
  const mult = ticket.doubled ? 2 : 1;
  if (ticket.stack === 'yes' || ticket.stack === 'no') {
    const wantYes = ticket.stack === 'yes';
    const hit = wantYes === sideBetYes;
    const [winPay, losePay] = SIDE_BET_PAYOUTS[ticket.tier][ticket.risk];
    return {
      ticket,
      hit,
      place: null,
      amount: (hit ? winPay : losePay) * mult,
    };
  }
  const r = runners[ticket.stack];
  const place = (r.payoutPlace ?? 4) as 1 | 2 | 3 | 4;
  const payouts = MASCOT_PAYOUTS[ticket.tier][ticket.risk];
  const base = place === 4 ? 0 : payouts[place - 1];
  return {
    ticket,
    hit: base > 0,
    place,
    amount: base * mult,
  };
}

function settleRace(state: DerbyState) {
  const order = raceOrder(state.runners);
  const sideBetYes = evaluateSideBet(state.activeSideBet, state.runners, state.facts);
  state.facts.sideBetYes = sideBetYes;

  const result: RaceResult = {
    race: state.race,
    isFinal: isFinal(state),
    order,
    runners: state.runners,
    sideBet: state.activeSideBet,
    sideBetYes,
    facts: { ...state.facts },
    tickets: {},
    cashBefore: {},
    cashAfter: {},
    flips: state.flipsThisRace,
    folds: state.facts.foldLevel,
  };

  if (state.partyMode) {
    // Official 9+ Player Variant (p. 29): split $18 / $12 / $6 / $18 pots evenly, rounding down.
    const countPlace = (place: 1 | 2 | 3) =>
      state.players.filter((p) =>
        p.tickets.some(
          (t) => t.stack !== 'yes' && t.stack !== 'no' && (state.runners[t.stack].payoutPlace ?? 4) === place
        )
      ).length;
    const c1 = countPlace(1);
    const c2 = countPlace(2);
    const c3 = countPlace(3);
    const cs = state.players.filter((p) =>
      p.tickets.some((t) => (t.stack === 'yes' || t.stack === 'no') && (t.stack === 'yes') === sideBetYes)
    ).length;
    const s1 = c1 > 0 ? Math.floor(PARTY_POTS[1] / c1) : 0;
    const s2 = c2 > 0 ? Math.floor(PARTY_POTS[2] / c2) : 0;
    const s3 = c3 > 0 ? Math.floor(PARTY_POTS[3] / c3) : 0;
    const ss = cs > 0 ? Math.floor(PARTY_POTS.side / cs) : 0;
    result.partyPots = {
      1: { pot: PARTY_POTS[1], winners: c1, share: s1 },
      2: { pot: PARTY_POTS[2], winners: c2, share: s2 },
      3: { pot: PARTY_POTS[3], winners: c3, share: s3 },
      side: { pot: PARTY_POTS.side, winners: cs, share: ss },
    };
    for (const p of state.players) {
      result.tickets[p.id] = p.tickets.map((t) => {
        const mult = t.doubled ? 2 : 1;
        if (t.stack === 'yes' || t.stack === 'no') {
          const hit = (t.stack === 'yes') === sideBetYes;
          const amount = hit ? ss * mult : 0;
          return { ticket: t, hit, place: null, amount };
        }
        const place = (state.runners[t.stack].payoutPlace ?? 4) as 1 | 2 | 3 | 4;
        const base = place === 1 ? s1 : place === 2 ? s2 : place === 3 ? s3 : 0;
        const amount = base * mult;
        return { ticket: t, hit: amount > 0, place, amount };
      });
      result.cashBefore[p.id] = p.cash;
      p.cash = Math.max(0, p.cash + winnings(result, p.id));
      result.cashAfter[p.id] = p.cash;
      p.ready = p.isAi;
    }
  } else {
    for (const p of state.players) {
      result.tickets[p.id] = p.tickets.map((t) => settleTicket(t, state.runners, sideBetYes));
      result.cashBefore[p.id] = p.cash;
      // Rulebook p. 26: if you have to lose money you don't have, drop to $0.
      p.cash = Math.max(0, p.cash + winnings(result, p.id));
      result.cashAfter[p.id] = p.cash;
      p.ready = p.isAi;
    }
  }

  const first = order[0] ? MASCOTS[order[0]].name : 'Nobody';
  const second = order[1] ? MASCOTS[order[1]].name : 'nobody';
  say(
    state,
    `Race ${state.race} ends! ${first} 1st, ${second} 2nd. Side bet: ${sideBetYes ? 'YES' : 'NO'}.`,
    { flip: state.flipSeq }
  );

  state.history.push(result);
  state.phase = 'payout';
}

export const winnings = (result: RaceResult, playerId: string): number =>
  (result.tickets[playerId] ?? []).reduce((sum, r) => sum + r.amount, 0);

function advance(state: DerbyState) {
  if (state.race < state.totalRaces) {
    const random = roll(state);
    state.race += 1;
    state.firstDrafter = (state.firstDrafter + 1) % state.players.length;

    // Put previous side bet on bottom, reveal next side bet.
    state.sideBetDeck.push(state.activeSideBet);
    state.activeSideBet = state.sideBetDeck.shift()!;

    if (state.partyMode) {
      // Official 9+ Player Variant (p. 28): swap 3 random cards out of the 18-card racing deck for 3 brand-new ones.
      const current = shuffleArray(
        [...state.deck, ...state.flipped, ...state.burned].map((c) => ({ ...c, by: null })),
        random
      );
      const kept = current.slice(PARTY_SWAP_COUNT);
      const incoming = state.reserveDeck.splice(0, PARTY_SWAP_COUNT).map((c) => ({ ...c, by: null }));
      state.publicDeck = sortPublicDeck([...kept, ...incoming]);
    } else {
      // Official rule p. 27: shuffle the EXISTING 18-card racing deck and deal 1 (2p: 2) back to each player!
      const existing = shuffleArray(
        [...state.deck, ...state.flipped, ...state.burned].map((c) => ({ ...c, by: null })),
        random
      );
      const dealCount = sneakCountFor(state.players.length);
      let cursor = 0;
      for (const p of state.players) {
        const drawn = existing.slice(cursor, cursor + dealCount).map((c) => ({ ...c, by: p.id }));
        cursor += dealCount;
        p.hand = [...p.hand, ...drawn];
      }
      state.publicDeck = sortPublicDeck(existing.slice(cursor));
    }
    setupDraftAndLog(state);
    return;
  }

  const best = Math.max(...state.players.map((p) => p.cash));
  state.winners = state.players.filter((p) => p.cash === best).map((p) => p.id);
  state.lifeOutcomes = Object.fromEntries(
    state.players.map((p) => [p.id, lifeOutcomeFor(p.cash)])
  );
  state.phase = 'game_over';
  for (const p of state.players) p.ready = p.isAi;
  const names = state.winners.map((id) => getPlayer(state, id)!.name);
  say(state, `${listNames(names)} ${names.length > 1 ? 'share the win' : 'wins'} with $${best}!`, {
    hold: 'champion',
  });
}

function comeBack(player: DerbyPlayer) {
  player.isAi = false;
  delete player.sub;
}

/** Pure action reducer. Returns the original reference untouched if the move is illegal. */
export function applyDerby(state: DerbyState, action: DerbyAction): DerbyState {
  const next = structuredClone(state);
  return play(next, action) ? next : state;
}

function play(state: DerbyState, action: DerbyAction): boolean {
  if (action.type === 'NEXT_RACE') {
    if (state.phase === 'payout') {
      advance(state);
      return true;
    }
    return false;
  }
  if (action.type === 'SET_PACE') {
    if (state.brisk === action.brisk) return false;
    state.brisk = action.brisk;
    return true;
  }
  if (action.type === 'SET_AUTO_FLIP') {
    if (state.autoFlip === action.autoFlip) return false;
    state.autoFlip = action.autoFlip;
    return true;
  }
  if (action.type === 'FLIP') {
    if (state.phase !== 'racing' || !state.deck.length) return false;
    if (state.autoFlip) {
      flip(state, 'dealer');
      return true;
    }
    const flipper = action.playerId ? getPlayer(state, action.playerId) : undefined;
    if (!flipper || state.flipper !== flipper.id) return false;
    flip(state, flipper.id);
    return true;
  }

  const player = getPlayer(state, action.playerId);
  if (!player) return false;
  const who = player.sub ? `The computer, playing for ${player.name},` : player.name;

  switch (action.type) {
    case 'SUBMIT_PARTY_BET': {
      if (!state.partyMode || state.phase !== 'betting' || player.ready) return false;
      if (!MASCOT_IDS.includes(action.mascot) || (action.side !== 'yes' && action.side !== 'no')) return false;
      if (isFinal(state) && action.doubled !== 'mascot' && action.doubled !== 'side') return false;
      const mascotTicket: Ticket = {
        id: `t${state.nextId++}`,
        stack: action.mascot,
        tier: 0,
        risk: 'safe',
        ...(isFinal(state) && action.doubled === 'mascot' ? { doubled: true } : {}),
      };
      const sideTicket: Ticket = {
        id: `t${state.nextId++}`,
        stack: action.side,
        tier: 0,
        risk: 'safe',
        ...(isFinal(state) && action.doubled === 'side' ? { doubled: true } : {}),
      };
      player.tickets = [mascotTicket, sideTicket];
      player.ready = true;
      say(state, `${who} locked in their bets.`);
      if (state.players.every((p) => p.ready)) {
        for (const p of state.players) p.ready = false;
        startRace(state);
      }
      return true;
    }

    case 'RETRACT_PARTY_BET': {
      if (!state.partyMode || state.phase !== 'betting' || !player.ready) return false;
      player.tickets = [];
      player.ready = false;
      return true;
    }

    case 'TAKE_TICKET': {
      if (state.partyMode || state.phase !== 'betting' || state.draft[0] !== player.id || needsDoublePick(state, player.id)) return false;
      const stack = state.stacks[action.stack];
      if (!stack || !stack.length) return false;
      const tier = stack.shift()!;
      const ticket: Ticket = {
        id: `t${state.nextId++}`,
        stack: action.stack,
        tier,
        risk: action.risk,
      };
      player.tickets.push(ticket);
      if (isFinal(state) && player.tickets.length >= ticketsPerPlayer(state.players.length)) {
        say(state, `${who} takes ${ticketTitle(ticket)} — pick 1 ticket to DOUBLE!`, MASCOT_IDS.includes(action.stack as MascotId) ? { mascot: action.stack as MascotId } : {});
        return true;
      }
      state.draft.shift();
      say(state, `${who} takes ${ticketTitle(ticket)}.`, MASCOT_IDS.includes(action.stack as MascotId) ? { mascot: action.stack as MascotId } : {});
      if (!state.draft.length) {
        state.phase = 'fixing';
        const n = sneakCountFor(state.players.length);
        say(state, `All bets are in! Secretly add ${n === 1 ? '1 card' : `${n} cards`} to the racing deck.`);
      }
      return true;
    }

    case 'PICK_DOUBLE': {
      if (state.phase === 'betting' && needsDoublePick(state, player.id)) {
        const chosen = player.tickets.find((t) => t.id === action.ticketId);
        if (!chosen) return false;
        for (const t of player.tickets) t.doubled = t.id === action.ticketId;
        say(state, `${who} doubles ${ticketTitle(chosen)}!`);
        state.draft.shift();
        if (!state.draft.length) {
          state.phase = 'fixing';
          const n = sneakCountFor(state.players.length);
          say(state, `All bets & doubles are in! Secretly add ${n === 1 ? '1 card' : `${n} cards`} to the racing deck.`);
        }
        return true;
      }
      if (state.phase !== 'doubling' || player.ready) return false;
      if (!player.tickets.some((t) => t.id === action.ticketId)) return false;
      for (const t of player.tickets) t.doubled = t.id === action.ticketId;
      player.ready = true;
      say(state, `${who} picked a ticket to double!`);
      if (state.players.every((p) => p.ready)) {
        for (const p of state.players) p.ready = false;
        state.phase = 'fixing';
        const n = sneakCountFor(state.players.length);
        say(state, `Doubles locked! Secretly add ${n === 1 ? '1 card' : `${n} cards`} to the racing deck.`);
      }
      return true;
    }

    case 'SNEAK': {
      const need = sneakCountFor(state.players.length);
      const ids = new Set(action.cardIds);
      const cards = player.hand.filter((c) => ids.has(c.id));
      if (state.phase !== 'fixing' || player.sneaked !== null || ids.size !== need || cards.length !== need) {
        return false;
      }
      player.sneaked = cards;
      player.hand = player.hand.filter((c) => !ids.has(c.id));
      say(state, `${who} adds ${need === 1 ? 'a secret card' : `${need} secret cards`} to the deck.`);
      if (state.players.every((p) => p.sneaked !== null)) startRace(state);
      return true;
    }

    case 'TAKE_BACK': {
      if (state.phase !== 'fixing' || player.sneaked === null) return false;
      player.hand = [...player.hand, ...player.sneaked];
      player.sneaked = null;
      say(state, `${player.name} takes back their secret card.`);
      return true;
    }

    case 'READY': {
      if (state.phase !== 'payout' || player.ready) return false;
      player.ready = true;
      if (state.players.every((p) => p.ready)) advance(state);
      return true;
    }

    case 'AGAIN': {
      if (state.phase !== 'game_over' || (player.ready && !player.sub)) return false;
      if (player.sub) comeBack(player);
      player.ready = true;
      return true;
    }

    case 'STAND_IN': {
      if (player.isAi || state.phase === 'game_over') return false;
      player.isAi = true;
      player.sub = true;
      say(state, `${player.name} is away, so the computer plays for them.`);
      if (state.phase === 'payout') {
        player.ready = true;
        if (state.players.every((p) => p.ready)) advance(state);
      }
      return true;
    }

    case 'BACK': {
      if (!player.sub) return false;
      comeBack(player);
      say(state, `${player.name} is back.`);
      return true;
    }
  }
}
