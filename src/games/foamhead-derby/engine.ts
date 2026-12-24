import { nextStateRandom, shuffleArray } from '../../hub/random';
import { distinctNames, listNames } from '../../hub/words';
import { mascotNames, whyNothing } from './commentary';
import {
  FINISH, HUNCH_MIN_PLAYERS, HUNCH_PAY, LONG_SHOTS, LONG_SHOT_IDS, LONG_SHOT_RIVALS, MASCOTS, MASCOT_IDS, MAX_PLAYERS,
  MIN_PLAYERS, PLAYER_COLORS, RUMORS, SLIP_LOSS, SLIP_TIERS, START_CASH, TOTAL_RACES, cardTitle, longShotsPerRace, rumorText,
  slipsPerPlayer, trickHandSize, tricksToSneak,
} from './data';
import {
  MAX_OVERTIMES, dropFinished, freshFacts, freshRunners, houseCards, isDecided, judgeRace, longShotHits, playCard,
  raceOrder, stackDeck, startOvertime, trickCards,
} from './race';
import type {
  DerbyAction, DerbyAward, DerbyLogEntry, DerbyPlayer, DerbySeat, DerbyState, FlipRecord, LongShotId, MascotId, RaceCard,
  RaceResult, Rumor, Slip, SlipResult,
} from './types';

/** Flips kept with their beats, so a screen that missed one or two can still play them. */
const KEEP_FLIPS = 4;
/** Three races at a full table fit in here. */
const KEEP_LOG = 240;

export const getPlayer = (state: DerbyState, id: string | null | undefined): DerbyPlayer | undefined =>
  state.players.find((p) => p.id === id);

export const isFinal = (state: Pick<DerbyState, 'race' | 'totalRaces'>) => state.race === state.totalRaces;

export const stakes = (state: Pick<DerbyState, 'race' | 'totalRaces'>) => (isFinal(state) ? 2 : 1);

export function slipName(slip: Pick<Slip, 'mascot' | 'longShot'>): string {
  return slip.mascot ? MASCOTS[slip.mascot].name : LONG_SHOTS[slip.longShot!].name;
}

/** The slip a player may take right now: the best one left on each mascot, and every open long shot. */
export function openSlips(state: DerbyState): Slip[] {
  return [
    ...MASCOT_IDS.flatMap((id) => state.slips[id].slice(0, 1)),
    ...state.longShots,
  ];
}

export function standings(state: DerbyState): DerbyPlayer[] {
  return [...state.players].sort((a, b) => b.cash - a.cash);
}

export function waitingFor(state: DerbyState): string[] {
  switch (state.phase) {
    case 'betting': return state.draft.slice(0, 1);
    case 'fixing': return state.players.filter((p) => p.sneaked === null).map((p) => p.id);
    case 'racing': return [state.flipper];
    case 'accusing':
    case 'payout': return state.players.filter((p) => !p.ready).map((p) => p.id);
    default: return [];
  }
}

/** Secret cards that came up this race, with the player behind each. Nobody plays detective with only one suspect. */
export function secretsSeen(state: DerbyState): { card: RaceCard; owner: string }[] {
  if (state.players.length < HUNCH_MIN_PLAYERS) return [];
  return state.turnedUp.flatMap((id) => {
    const owner = state.players.find((p) => p.sneaked?.some((c) => c.id === id));
    return owner ? [{ card: owner.sneaked!.find((c) => c.id === id)!, owner: owner.id }] : [];
  });
}

export function createDerby(seats: DerbySeat[], seed: number, totalRaces = TOTAL_RACES): DerbyState {
  if (seats.length < MIN_PLAYERS || seats.length > MAX_PLAYERS) {
    throw new Error(`Foamhead Derby needs ${MIN_PLAYERS} to ${MAX_PLAYERS} players.`);
  }
  const names = distinctNames(seats.map((seat) => seat.name));
  const state: DerbyState = {
    seed: seed >>> 0,
    rng: seed >>> 0,
    phase: 'betting',
    race: 1,
    totalRaces,
    brisk: false,
    players: seats.map((seat, i) => ({
      id: `p${i + 1}`,
      name: names[i],
      color: PLAYER_COLORS[i],
      isAi: seat.isAi,
      cash: START_CASH,
      slips: [],
      hand: [],
      sneaked: null,
      peeksLeft: 1,
      ready: false,
    })),
    draft: [],
    news: [],
    slips: { lefty: [], conrad: [], dolores: [], fern: [] },
    longShots: [],
    deck: [],
    flipped: [],
    turnedUp: [],
    hunches: {},
    runners: freshRunners(),
    facts: freshFacts(),
    flipper: 'p1',
    peeking: false,
    buried: false,
    buries: {},
    flipsThisRace: 0,
    flipSeq: 0,
    recent: [],
    history: [],
    awards: [],
    winners: [],
    log: [],
    nextId: 1,
  };
  openBetting(state);
  return state;
}

const roll = (state: DerbyState) => () => nextStateRandom(state);

function say(state: DerbyState, text: string, extra: Pick<DerbyLogEntry, 'mascot' | 'flip' | 'hold'> = {}) {
  state.log.push({ id: state.nextId++, race: state.race, text, ...extra });
  if (state.log.length > KEEP_LOG) state.log.splice(0, state.log.length - KEEP_LOG);
}

function openBetting(state: DerbyState) {
  const random = roll(state);
  const count = state.players.length;
  state.phase = 'betting';
  state.runners = freshRunners();
  state.facts = freshFacts();
  state.deck = [];
  state.flipped = [];
  state.turnedUp = [];
  state.hunches = {};
  state.flipsThisRace = 0;
  state.peeking = false;
  state.buried = false;
  state.buries = {};
  state.recent = [];
  state.news = drawNews(state.news, random);

  for (const mascot of MASCOT_IDS) {
    state.slips[mascot] = SLIP_TIERS.map(([first, second]) => ({
      id: `s${state.nextId++}`, mascot, longShot: null, first, second, lose: SLIP_LOSS,
    }));
  }
  const picked: LongShotId[] = [];
  for (const id of shuffleArray(LONG_SHOT_IDS, random)) {
    if (picked.length === longShotsPerRace(count)) break;
    if (LONG_SHOT_RIVALS.some((pair) => pair.includes(id) && pair.some((other) => picked.includes(other)))) continue;
    picked.push(id);
  }
  state.longShots = picked.map((id) => ({
    id: `s${state.nextId++}`, mascot: null, longShot: id, first: LONG_SHOTS[id].pays, second: 0, lose: SLIP_LOSS,
  }));

  const tricks: RaceCard[] = shuffleArray(trickCards(), random).map((card) => ({ ...card, id: `c${state.nextId++}`, by: null }));
  const size = trickHandSize(count);
  state.players.forEach((player, i) => {
    player.slips = [];
    player.sneaked = null;
    player.peeksLeft = 1;
    player.ready = false;
    player.hand = tricks.slice(i * size, (i + 1) * size).map((card) => ({ ...card, by: player.id }));
  });

  // Poorest picks first, there and back again. The first race has no poorest, so it is drawn.
  const drawn = shuffleArray(state.players, random);
  const order = [...drawn].sort((a, b) => a.cash - b.cash).map((p) => p.id);
  const back = [...order].reverse();
  state.draft = Array.from({ length: slipsPerPlayer(count) }, (_, round) => (round % 2 ? back : order)).flat();
  state.flipper = order[0];
  say(state, isFinal(state) && state.totalRaces > 1
    ? 'The Final! Every bet pays double, and costs double.'
    : `Race ${state.race} is open for bets.`);
  for (const rumor of state.news) {
    say(state, `${rumorText(rumor)} ${rumor.good ? 'An extra Run 4' : 'An extra Trip'} is in the deck.`, { mascot: rumor.mascot });
  }
}

/** Good news about one mascot and bad news about another, not the ones from the last race if it can be helped. */
function drawNews(last: readonly Rumor[], random: () => number): Rumor[] {
  const fresh = shuffleArray(MASCOT_IDS, random).sort((a, b) => Number(last.some((r) => r.mascot === a)) - Number(last.some((r) => r.mascot === b)));
  return [true, false].map((good, i) => ({ mascot: fresh[i], good, line: Math.floor(random() * RUMORS[fresh[i]][good ? 'good' : 'bad'].length) }));
}

function startRace(state: DerbyState) {
  const house: RaceCard[] = houseCards(state.news).map((card) => ({ ...card, id: `c${state.nextId++}`, by: null }));
  const sneaked = state.players.flatMap((p) => p.sneaked ?? []);
  state.deck = stackDeck(house, sneaked, roll(state));
  state.phase = 'racing';
  say(state, `The deck is shuffled with ${sneaked.length} secret cards in it. They're off!`);
}

const ORDINAL = ['', '1st', '2nd', '3rd', '4th'];

/** One line for the log: the card, then what came of it. */
export function describeFlip(flip: FlipRecord): string {
  const { card, beats, before } = flip;
  const parts: string[] = [];
  const spaces = (id: MascotId) => {
    const after = [...beats].reverse().find((b) => b.after[id])?.after[id];
    return after ? after.space - before[id].space : 0;
  };
  const runs = [...new Set(beats.filter((b) => b.kind === 'hop').flatMap((b) => b.who))];
  if (card.move === 'swap' && beats[0]?.kind === 'swap') parts.push(`${mascotNames(beats[0].who)} trade places`);
  else if (runs.length === 1) {
    const n = Math.abs(spaces(runs[0]));
    const wrong = before[runs[0]].backward && !beats.some((b) => b.kind === 'rise');
    parts.push(`${mascotNames(runs)} runs ${n} ${wrong ? 'the wrong way' : n === 1 ? 'space' : 'spaces'}`);
  } else if (runs.length > 1) {
    const lost = runs.filter((id) => before[id].backward && card.move === 'wave');
    const going = runs.filter((id) => !lost.includes(id));
    if (going.length) parts.push(`${mascotNames(going)} ${going.length > 1 ? 'move' : 'moves'} ${card.move === 'wave' ? '1 space' : 'together'}`);
    if (lost.length) parts.push(`${mascotNames(lost)} ${lost.length > 1 ? 'go' : 'goes'} the wrong way`);
  }
  for (const beat of beats) {
    if (beat.kind === 'fall') parts.push(`${mascotNames(beat.who)} ${beat.who.length > 1 ? 'go' : 'goes'} down`);
    if (beat.kind === 'flop') parts.push(`${mascotNames(beat.who)} ${beat.who.length > 1 ? 'slide' : 'slides'} along the ground`);
    if (beat.kind === 'rise') parts.unshift(`${mascotNames(beat.who)} ${beat.who.length > 1 ? 'get' : 'gets'} up`);
    if (beat.kind === 'spin') parts.push(`${mascotNames(beat.who)} ${beat.after[beat.who[0]]?.backward ? 'gets dizzy' : 'is facing the right way again'}`);
    if (beat.kind === 'bonk') parts.push(`${mascotNames(beat.who)} ${beat.who.length > 1 ? 'bonk' : 'bonks'} into the back wall`);
    if (beat.kind === 'photo') parts.push('it is a photo finish');
    if (beat.kind === 'finish') parts.push(`${mascotNames(beat.who)} finishes ${ORDINAL[beat.after[beat.who[0]]?.place ?? 0]}`);
    if (beat.kind === 'dud') parts.push(`nothing happens because ${whyNothing(card, before)}`);
    if (beat.kind === 'overtime') parts.push('the deck is out, so it goes to overtime');
    if (beat.kind === 'judges') parts.push('the judges decide it');
  }
  return `${cardTitle(card)}: ${parts.join(', ')}.`;
}

function flip(state: DerbyState, player: DerbyPlayer) {
  const card = state.deck.shift()!;
  const random = roll(state);
  const before = state.runners;
  state.flipped.push(card);
  if (card.by && !state.turnedUp.includes(card.id)) state.turnedUp.push(card.id);
  state.flipsThisRace += 1;
  state.flipSeq += 1;
  const played = playCard(before, state.facts, card, random, state.facts.overtime);
  const beats = [...played.beats];
  state.runners = played.runners;
  state.facts = played.facts;
  state.deck = dropFinished(state.deck, state.runners);
  if (!state.deck.length && !isDecided(state.runners)) {
    const more = state.facts.overtime >= MAX_OVERTIMES
      ? judgeRace(state.runners, state.facts, random)
      : startOvertime(state.runners, state.facts);
    beats.push(...more.beats);
    state.runners = more.runners;
    state.facts = more.facts;
    if (!isDecided(state.runners)) {
      state.deck = shuffleArray(dropFinished(state.flipped, state.runners), random);
      state.flipped = [];
    }
  }
  const record: FlipRecord = { seq: state.flipSeq, card, by: player.id, peeked: state.peeking, before, beats };
  state.recent = [...state.recent, record].slice(-KEEP_FLIPS);
  say(state, `${player.name} flips ${describeFlip(record)}`, { flip: record.seq, ...(card.who ? { mascot: card.who } : {}) });
  state.peeking = false;
  state.buried = false;
  const seat = state.players.indexOf(player);
  state.flipper = state.players[(seat + 1) % state.players.length].id;
  if (isDecided(state.runners)) finishRace(state);
}

export function settleSlip(slip: Slip, first: MascotId | null, second: MascotId | null, hits: LongShotId[], times: number): SlipResult {
  if (slip.longShot) {
    const hit = hits.includes(slip.longShot);
    return { slip, hit, place: null, amount: (hit ? slip.first : -slip.lose) * times };
  }
  const place = slip.mascot === first ? 1 : slip.mascot === second ? 2 : null;
  return { slip, hit: place !== null, place, amount: (place === 1 ? slip.first : place === 2 ? slip.second : -slip.lose) * times };
}

const placedAt = (state: DerbyState, place: number) => MASCOT_IDS.find((id) => state.runners[id].place === place) ?? null;

/** The race is run. Before the money, everyone may point at the cheats. */
function finishRace(state: DerbyState) {
  const [first, second] = [placedAt(state, 1), placedAt(state, 2)];
  say(state, `${first ? MASCOTS[first].name : 'Nobody'} wins race ${state.race}${second ? `, with ${MASCOTS[second].name} second` : ''}.`, { flip: state.flipSeq });
  if (!secretsSeen(state).length) return settleRace(state);
  state.phase = 'accusing';
  for (const player of state.players) player.ready = false;
}

function settleRace(state: DerbyState) {
  const { runners, facts } = state;
  const first = placedAt(state, 1);
  const second = placedAt(state, 2);
  const hits = longShotHits(runners, facts, state.flipsThisRace);
  const times = stakes(state);
  const result: RaceResult = {
    race: state.race,
    double: times > 1,
    first,
    second,
    order: raceOrder(runners),
    runners,
    facts,
    hits,
    slips: {},
    sneaks: [],
    hunchPay: {},
    cashBefore: {},
    cashAfter: {},
    flips: state.flipsThisRace,
    peeks: {},
    buries: { ...state.buries },
  };
  const detectives = state.players.length >= HUNCH_MIN_PLAYERS;
  for (const player of state.players) {
    for (const card of player.sneaked ?? []) {
      const seen = state.turnedUp.includes(card.id);
      const caughtBy = seen ? state.players.filter((p) => state.hunches[card.id]?.[p.id] === player.id).map((p) => p.id) : [];
      result.sneaks.push({ playerId: player.id, card, seen, caughtBy, fooled: seen && detectives ? state.players.length - 1 - caughtBy.length : 0 });
    }
  }
  // Cards that came up, in the order they came up, then the ones that never did.
  const turn = (id: string) => (state.turnedUp.includes(id) ? state.turnedUp.indexOf(id) : state.turnedUp.length);
  result.sneaks.sort((a, b) => turn(a.card.id) - turn(b.card.id));
  for (const player of state.players) {
    result.slips[player.id] = player.slips.map((slip) => settleSlip(slip, first, second, hits, times));
    const { caught, fooled } = cheatTally([result], player.id);
    result.hunchPay[player.id] = (caught + fooled) * HUNCH_PAY * times;
    result.cashBefore[player.id] = player.cash;
    // Nobody can lose money they don't have.
    player.cash = Math.max(0, player.cash + winnings(result, player.id));
    result.cashAfter[player.id] = player.cash;
    result.peeks[player.id] = 1 - player.peeksLeft;
    player.ready = player.isAi;
  }
  for (const s of detectives ? result.sneaks.filter((x) => x.seen) : []) {
    const name = getPlayer(state, s.playerId)!.name;
    const knew = !s.fooled ? 'Everybody knew it.' : s.caughtBy.length ? `${listNames(s.caughtBy.map((id) => getPlayer(state, id)!.name))} knew it.` : 'It fooled everybody.';
    say(state, `${name} sneaked in ${s.card.who ? `${MASCOTS[s.card.who].name}: ` : ''}${cardTitle(s.card)}. ${knew}`, { hold: 'cheats' });
  }
  state.history.push(result);
  state.phase = 'payout';
}

/** How often a player saw through somebody, and how many they fooled themselves. */
export function cheatTally(races: readonly Pick<RaceResult, 'sneaks'>[], playerId: string): { caught: number; fooled: number } {
  const sneaks = races.flatMap((r) => r.sneaks);
  return {
    caught: sneaks.filter((s) => s.caughtBy.includes(playerId)).length,
    fooled: sneaks.reduce((sum, s) => sum + (s.playerId === playerId ? s.fooled : 0), 0),
  };
}

/** Everything one race brought a player: slips, and playing detective. */
export const winnings = (result: RaceResult, playerId: string) =>
  result.slips[playerId].reduce((sum, r) => sum + r.amount, 0) + (result.hunchPay[playerId] ?? 0);

function advance(state: DerbyState) {
  if (state.race < state.totalRaces) {
    state.race += 1;
    openBetting(state);
    return;
  }
  const best = Math.max(...state.players.map((p) => p.cash));
  state.winners = state.players.filter((p) => p.cash === best).map((p) => p.id);
  state.awards = giveAwards(state);
  state.phase = 'game_over';
  for (const player of state.players) player.ready = player.isAi;
  const names = state.winners.map((id) => getPlayer(state, id)!.name);
  say(state, `${listNames(names)} ${names.length > 1 ? 'share the win' : 'wins'} with $${best}.`, { hold: 'champion' });
}

const TROUBLE = new Set(['slip', 'spin', 'spill']);

/** For whoever did nothing worth a prize. */
const GOOD_SPORTS = [
  ['Loudest Fan', 'Came for the nachos, stayed for the shouting.'],
  ['Good Sport', 'Won some, lost some, booed nobody.'],
  ['Best Seat in the House', 'Saw every single fall from the front row.'],
  ['Foam Finger of the Year', 'Always pointing, mostly at the wrong mascot.'],
  ['Halftime Hero', 'Kept the whole row in snacks.'],
  ['Lucky Scarf', 'Wore it all night. It did not help.'],
  ['Bookie’s Best Friend', 'Will always be welcome at the window.'],
  ['Next Year’s Champion', 'So close. Well, in the same stadium.'],
] as const;

/** Nobody carries home more prizes than this. */
const MOST_AWARDS = 2;

/** Silly prizes for the end of the night. They go to whoever really holds the record, and nobody goes home without one. */
export function giveAwards(state: DerbyState): DerbyAward[] {
  const { history, players } = state;
  const ranked = (score: (p: DerbyPlayer) => number) =>
    players.map((p) => ({ id: p.id, score: score(p) })).filter((s) => s.score > 0).sort((a, b) => b.score - a.score);
  const slipsOf = (p: DerbyPlayer) => history.flatMap((h) => h.slips[p.id] ?? []);
  const sneaksOf = (p: DerbyPlayer) => history.flatMap((h) => h.sneaks.filter((s) => s.playerId === p.id));
  const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
  const loyal = (p: DerbyPlayer) => history.length > 1
    ? MASCOT_IDS.find((m) => history.every((h) => h.slips[p.id]?.some((r) => r.slip.mascot === m)))
    : undefined;
  const ownGoals = (p: DerbyPlayer) => history.reduce((n, h) => n + h.sneaks.filter((s) =>
    s.playerId === p.id && s.seen && s.card.who && TROUBLE.has(s.card.move)
    && h.slips[p.id].some((r) => r.slip.mascot === s.card.who)).length, 0);
  const total = (p: DerbyPlayer, pick: (r: SlipResult) => number) => slipsOf(p).reduce((sum, r) => sum + pick(r), 0);
  const longWin = (p: DerbyPlayer) => Math.max(0, ...slipsOf(p).filter((r) => r.slip.longShot && r.hit).map((r) => r.amount));

  const prizes: { id: string; title: string; score: (p: DerbyPlayer) => number; text: (p: DerbyPlayer, score: number) => string }[] = [
    { id: 'detective', title: 'Best Detective', score: (p) => cheatTally(history, p.id).caught, text: (_, n) => `Pointed at the right cheat ${times(n)}.` },
    { id: 'pokerface', title: 'Best Liar', score: (p) => cheatTally(history, p.id).fooled, text: (_, n) => `Fooled somebody ${times(n)}, with a straight face.` },
    { id: 'longshot', title: 'Long Shot Legend', score: longWin, text: (_, n) => `Won $${n} on a single long shot.` },
    { id: 'owngoal', title: 'Friendly Fire', score: ownGoals, text: (_, n) => `Bet on a mascot and tripped it up anyway${n > 1 ? `, ${times(n)}` : ''}.` },
    {
      id: 'chaos', title: 'Agent of Chaos',
      score: (p) => sneaksOf(p).filter((s) => s.seen && (TROUBLE.has(s.card.move) || s.card.move === 'shove')).length,
      text: (_, n) => `Sneaked in trouble ${times(n)}, and it all came up.`,
    },
    { id: 'coldfeet', title: 'Cold Feet', score: (p) => history.reduce((n, h) => n + (h.buries[p.id] ?? 0), 0), text: (_, n) => `Peeked, panicked and buried the card ${times(n)}.` },
    { id: 'superfan', title: 'Superfan', score: (p) => (loyal(p) ? 1 : 0), text: (p) => `Backed ${MASCOTS[loyal(p)!].name} in every race.` },
    { id: 'steady', title: 'Sharp Eye', score: (p) => slipsOf(p).filter((r) => r.hit).length, text: (_, n) => `Cashed ${n} winning ${n === 1 ? 'slip' : 'slips'}.` },
    {
      id: 'moneypit', title: 'Money Pit', score: (p) => total(p, (r) => Math.max(0, -r.amount)),
      text: (_, n) => `Handed $${n} back to the bookies. Nobody lost more.`,
    },
  ];
  const awards: DerbyAward[] = [];
  const wins = (id: string) => awards.filter((a) => a.playerId === id).length;
  for (const prize of prizes) {
    // Several may share a record. Then it goes to whoever has the fewest prizes so far.
    const list = ranked(prize.score);
    const [winner] = list.filter((s) => s.score === list[0].score && wins(s.id) < MOST_AWARDS).sort((a, b) => wins(a.id) - wins(b.id));
    if (winner) awards.push({ id: prize.id, title: prize.title, playerId: winner.id, text: prize.text(getPlayer(state, winner.id)!, winner.score) });
  }
  players.filter((p) => !wins(p.id)).forEach((player, i) => {
    const [title, text] = GOOD_SPORTS[i % GOOD_SPORTS.length];
    awards.push({ id: `here-${player.id}`, title, playerId: player.id, text });
  });
  return awards;
}

function comeBack(player: DerbyPlayer) {
  player.isAi = false;
  delete player.sub;
}

/** Applies a move. An illegal one returns the same object, untouched. */
export function applyDerby(state: DerbyState, action: DerbyAction): DerbyState {
  const next = structuredClone(state);
  return play(next, action) ? next : state;
}

function play(state: DerbyState, action: DerbyAction): boolean {
  if (action.type === 'NEXT_RACE') {
    if (state.phase === 'accusing') settleRace(state);
    else if (state.phase === 'payout') advance(state);
    else return false;
    return true;
  }
  if (action.type === 'SET_PACE') {
    if (state.brisk === action.brisk) return false;
    state.brisk = action.brisk;
    return true;
  }
  const player = getPlayer(state, action.playerId);
  if (!player) return false;
  const who = player.sub ? `The computer, playing for ${player.name},` : player.name;

  switch (action.type) {
    case 'TAKE_SLIP': {
      if (state.phase !== 'betting' || state.draft[0] !== player.id) return false;
      const slip = openSlips(state).find((s) => s.id === action.slipId);
      if (!slip) return false;
      if (slip.mascot) state.slips[slip.mascot].shift();
      else state.longShots = state.longShots.filter((s) => s.id !== slip.id);
      player.slips.push(slip);
      state.draft.shift();
      const pays = slip.second ? `$${slip.first * stakes(state)} or $${slip.second * stakes(state)}` : `$${slip.first * stakes(state)}`;
      say(state, `${who} bets on ${slipName(slip)} for ${pays}.`, slip.mascot ? { mascot: slip.mascot } : {});
      if (!state.draft.length) {
        state.phase = 'fixing';
        const n = tricksToSneak(state.players.length);
        say(state, `Bets are closed. Everyone sneaks ${n === 1 ? 'a secret card' : `${n} secret cards`} into the deck.`);
      }
      return true;
    }
    case 'SNEAK': {
      const need = tricksToSneak(state.players.length);
      const ids = new Set(action.cardIds);
      const cards = player.hand.filter((c) => ids.has(c.id));
      if (state.phase !== 'fixing' || player.sneaked !== null || ids.size !== need || cards.length !== need) return false;
      player.sneaked = cards;
      player.hand = player.hand.filter((c) => !ids.has(c.id));
      say(state, `${who} seals an envelope.`);
      if (state.players.every((p) => p.sneaked !== null)) startRace(state);
      return true;
    }
    case 'TAKE_BACK': {
      if (state.phase !== 'fixing' || player.sneaked === null) return false;
      player.hand = [...player.hand, ...player.sneaked];
      player.sneaked = null;
      say(state, `${player.name} opens the envelope again.`);
      return true;
    }
    case 'PEEK': {
      if (state.phase !== 'racing' || state.flipper !== player.id || state.peeking || player.peeksLeft < 1) return false;
      player.peeksLeft -= 1;
      state.peeking = true;
      say(state, `${who} peeks at the next card.`);
      return true;
    }
    case 'BURY': {
      if (state.phase !== 'racing' || state.flipper !== player.id || !state.peeking || state.deck.length < 2) return false;
      state.deck = [...state.deck.slice(1), state.deck[0]];
      state.peeking = false;
      state.buried = true;
      state.buries[player.id] = (state.buries[player.id] ?? 0) + 1;
      say(state, `${who} buries it at the bottom of the deck.`);
      return true;
    }
    case 'FLIP': {
      if (state.phase !== 'racing' || state.flipper !== player.id || !state.deck.length) return false;
      flip(state, player);
      return true;
    }
    case 'ACCUSE': {
      if (state.phase !== 'racing' && state.phase !== 'accusing') return false;
      if (action.done && (state.phase !== 'accusing' || player.ready)) return false;
      const secrets = secretsSeen(state);
      const pointed = Object.entries(action.hunches);
      const fair = pointed.every(([cardId, suspect]) =>
        secrets.some((s) => s.card.id === cardId && s.owner !== player.id) && suspect !== player.id && getPlayer(state, suspect));
      if (!fair || (!pointed.length && !action.done)) return false;
      for (const [cardId, suspect] of pointed) {
        // Nobody can be behind more cards than they sneaked in, so one too many takes an earlier one back.
        const pinned = secrets.filter((s) => s.card.id !== cardId && state.hunches[s.card.id]?.[player.id] === suspect);
        if (pinned.length >= tricksToSneak(state.players.length)) delete state.hunches[pinned[0].card.id][player.id];
        state.hunches[cardId] = { ...state.hunches[cardId], [player.id]: suspect };
      }
      if (action.done) {
        player.ready = true;
        if (state.players.every((p) => p.ready)) settleRace(state);
      }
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
      // Nothing to decide here, so nobody waits for the computer.
      if (state.phase === 'payout') { player.ready = true; if (state.players.every((p) => p.ready)) advance(state); }
      return true;
    }
    case 'BACK': {
      if (!player.sub) return false;
      comeBack(player);
      say(state, `${player.name} is back.`);
      return true;
    }
    case 'READY': {
      if (state.phase !== 'payout' || player.ready) return false;
      player.ready = true;
      if (state.players.every((p) => p.ready)) advance(state);
      return true;
    }
  }
}

