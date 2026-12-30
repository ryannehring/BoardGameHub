import { readingMs } from '../../hub/autoCloseCutscenes';
import type { CountRow } from '../../hub/finalCount';
import { COALITIONS, COALITION_NAME, PAMIR_ASSETS, REGIONS, REGION_NAME, SUIT_NAME, prizeOf } from './data';
import {
  actionBlocker,
  actorSeat,
  cardName,
  courtLimit,
  cylindersInPlay,
  dominanceLeft,
  handLimit,
  influence,
  isFavoredCard,
  isPrinted,
  legacyPromptLine,
  lostBySwitching,
  playBribe,
  stars,
} from './engine';
import type { ActKind, Coalition, CourtCard, DiscardCode, DominanceReport, EventCode, Impact, LastBattle, PamirState, PlayerState, PromptKind, Suit } from './types';
import { EFFECT_LINE, SIDE, counted, listed, markLine, read, rupees, type Part } from './words';

/*
 * The table in plain words. `me` is the seat that reads: it is "you". It is null on a screen that several
 * people share, and for somebody who only watches.
 */

export const points = (n: number): string => `${n === 0 ? 'no' : n} point${n === 1 ? '' : 's'}`;
export const pieces = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
/** "up to 3 steps". With only one there is nothing to count. */
export const upTo = (n: number, one: string): string => `${n === 1 ? '' : 'up to '}${pieces(n, one)}`;
export const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
export const namesOf = (state: PamirState): string[] => state.players.map((person) => person.name);

/** A text of the engine as this reader sees it. */
export const say = (state: PamirState, text: string, me: number | null): string => read(text, namesOf(state), me);

/* ------------------------------------------------------------------ whose turn, and what now */

export interface Table {
  state: PamirState;
  /** The seat of this device; null for somebody who only watches. */
  me: number | null;
  /** This device has to do something now. */
  mine: boolean;
  /** Several people play on this device, so nobody is simply "you". */
  shared?: boolean;
  /** The chosen card in the court, and what it shall do. */
  card?: CourtCard | null;
  act?: ActKind | null;
  /** The table is being laid out. */
  setup?: boolean;
  /** A Dominance Check is being told right now. */
  checking?: boolean;
  /** The end has been told. */
  counted?: boolean;
}

/** What somebody else decides, for those who wait. */
const ASKED: Record<PromptKind, string> = {
  bribe: 'decides about a bribe',
  waive: 'decides how big the bribe is',
  road: 'is placing a road',
  spy: 'is placing a spy',
  relocate: 'takes a piece back to use it again',
  leverage: 'has to throw a card away',
  prize: 'decides about a prize',
  'safe-house': 'decides about a spy',
  blackmail: 'may place a spy',
  infrastructure: 'is placing one more piece',
  rumor: 'decides about an event',
  'persuasive-methods': 'decides about an event',
  'pashtunwali-values': 'decides about an event',
  rebuke: 'decides about an event',
  'confidence-failure': 'has to throw a card away',
};

/** The same for the one who is asked. */
const TO_ANSWER: Record<Exclude<PromptKind, 'waive'>, string> = {
  bribe: 'Do you pay the bribe?',
  road: 'Place the road.',
  spy: 'Place the spy.',
  relocate: 'Take back one of your pieces.',
  leverage: 'Throw a card away.',
  prize: 'Do you take the prize?',
  'safe-house': 'Do you save your spy?',
  blackmail: 'You may place a spy.',
  infrastructure: 'Place one more piece for free.',
  rumor: 'Choose a player.',
  'persuasive-methods': 'Choose a player.',
  'pashtunwali-values': 'Choose the favored suit.',
  rebuke: 'Choose a region.',
  'confidence-failure': 'Throw a card from your hand away.',
};

/** Court cards of the active player that can still act without using up an action. */
export function freeCards(state: PamirState): CourtCard[] {
  const person = state.players[state.active]!;
  return person.court.filter((card) => isFavoredCard(state, person.id, card) && card.actions.some((kind) => !actionBlocker(state, card, kind)));
}

function cardLine(state: PamirState, card: CourtCard, act: ActKind | null | undefined): string {
  const side = COALITION_NAME[state.players[state.active]!.loyalty];
  switch (act) {
    case 'tax':
      return `Take ${upTo(card.rank, 'rupee')}, then tap Tax.`;
    case 'gift':
      return `Choose a gift. Each is 1 influence with ${SIDE[state.players[state.active]!.loyalty]}.`;
    case 'build':
      return `Place ${side} armies or roads, then tap Build.`;
    case 'move':
      return `Make ${upTo(card.rank, 'step')}, then tap Move.`;
    case 'betray':
      return 'Which card do you betray?';
    case 'battle':
      return `Remove ${upTo(card.rank, 'enemy piece')}, then tap Battle.`;
    default:
      return `What shall ${cardName(card)} do?`;
  }
}

/** Whose turn it is, and what this player does now. */
export function nowText({ state, me, mine, shared, card, act, setup, checking, counted: told }: Table): string {
  if (checking) return 'Dominance Check: who has the most armies and roads on the map?';
  if (state.over) return told ? overText(state, shared ? null : me) : 'The match is over. Now the points are counted.';
  const seat = actorSeat(state)!;
  const actor = state.players[seat]!;
  const active = state.players[state.active]!;
  const offer = state.wakhan?.ask;
  const left = 2 - state.actionsTaken;
  if (setup) return `The market is laid out. ${active.id === me && !shared ? 'You go' : `${active.name} goes`} first.`;

  if (!mine) {
    const watching = me === null && !shared ? 'You are watching. ' : '';
    const next = !shared && me !== null && (state.active + 1) % state.players.length === me && seat === state.active ? ' You are next.' : '';
    if (shared && !actor.ai) return `Now ${actor.name}.`;
    const who = actor.standIn ? `The computer plays for ${seat === me ? 'you' : actor.name} and` : actor.name;
    if (state.prompt) return `${watching}${who} ${ASKED[state.prompt.kind]}.`;
    if (offer) return `${watching}${who} decides about Wakhan’s bribe.`;
    if (state.pending) return `${watching}${who} has too many cards and throws one away.`;
    if (actor.standIn) return `${watching}The computer plays for ${seat === me ? 'you' : actor.name}.${next}`;
    if (actor.ai) return `${watching}${actor.name}, the computer, is playing.${next}`;
    return `${watching}${actor.name} is playing, ${left > 0 ? `${pieces(left, 'action')} left` : 'no action left'}.${next}`;
  }

  if (!isPrinted(state)) return legacyPromptLine(state);
  // The question itself stands beside its answers.
  const { prompt } = state;
  if (prompt) return `${shared ? `${actor.name}: ` : ''}${prompt.kind === 'waive' ? `${active.name} owes you a bribe. How much do you take?` : TO_ANSWER[prompt.kind]}`;
  if (offer) return `${shared ? `${actor.name}: ` : ''}Wakhan owes you money. How much do you take?`;
  if (state.pending) return `${shared ? `${actor.name}: ` : ''}You have too many cards in your ${state.pending.pile}. Throw one away.`;
  if (card) return cardLine(state, card, act);
  if (left > 0) return `${shared ? `${active.name}, ` : left === 2 ? 'Your turn, ' : ''}${pieces(left, 'action')}${left === 2 ? '' : ' left'}: ${waysToAct(active, left === 2)}`;
  const free = freeCards(state)[0];
  return free ? `No action left, but ${cardName(free)} can act for free. Or end your turn.` : 'You are done. Tap End turn.';
}

/** The first line of a turn says it at length. */
function waysToAct({ hand, court }: PlayerState, first: boolean): string {
  if (!hand.length && !court.length) return first ? 'buy a card from the market. The left column is free.' : 'buy another card.';
  const ways = first
    ? ['buy a card', ...(hand.length ? ['play one from your hand'] : []), ...(court.length ? ['use one in front of you'] : [])]
    : ['buy', ...(hand.length ? ['play'] : []), ...(court.length ? ['use'] : [])];
  const last = ways.pop()!;
  return `${ways.join(', ')}${ways.length > 1 ? ',' : ''} or ${last}${first ? '' : ' a card'}.`;
}

/** "You won with 9 points", "Hank won with 9 points, you have 6." */
export function overText(state: PamirState, me: number | null): string {
  const winners = [...state.winners].sort((a, b) => Number(b === me) - Number(a === me));
  const names = winners.map((seat) => (seat === me ? 'you' : state.players[seat]!.name));
  const mine = me !== null && !state.winners.includes(me) ? `, you have ${state.players[me]!.vp}` : '';
  return `${capital(listed(names))} won with ${points(state.players[winners[0]!]?.vp ?? 0)}${mine}.`;
}

/** More than this nobody reads. */
const MOST_NEWS = 20;

/**
 * What has happened since the last turn of `me`, newest first. All that the latest step has written is one text:
 * a card is played, and because of it somebody rules a region now. `untold` is the number of a line that a scene
 * is still telling.
 */
export function newsFor(state: PamirState, me: number | null, reader: number | null, untold: number | null): string[] {
  const n = state.players.length;
  const turn = state.turn ?? 0;
  // From one's own last turn on. On one's own turn, from the one after that. Somebody who watches gets one round.
  const from = turn - (me === null || state.active === me ? n - 1 : (state.active - me + n) % n);
  const newest = (state.told ?? 0) - (state.fresh ?? 0);
  const news: string[] = [];
  let more = false;
  for (const line of state.log) {
    if (typeof line === 'string') return news.length ? news : [line];
    if (line.turn < from || news.length >= MOST_NEWS) break;
    if (untold !== null && line.n >= untold) continue;
    const text = say(state, line.text, reader);
    if (news.length && (more || line.n > newest)) news.push(`${text} ${news.pop()!}`);
    else news.push(text);
    more = line.more === true;
  }
  return news;
}

/* ------------------------------------------------------------------ what a card does */

/** The side whose armies and roads a card brings when this seat plays it. */
const sideAfter = (state: PamirState, card: CourtCard, seat: number): Coalition => (card.patriot ? card.loyalty : state.players[seat]!.loyalty);

/** What happens at once when this seat plays the card, one sentence for each kind of symbol. */
export function playWords(state: PamirState, card: CourtCard, seat: number): string[] {
  const region = REGION_NAME[card.region];
  const side = COALITION_NAME[sideAfter(state, card, seat)];
  const tally = new Map<Impact, number>();
  card.impacts.forEach((impact) => tally.set(impact, (tally.get(impact) ?? 0) + 1));
  const lines = [...tally].map(([impact, n]) => {
    if (impact === 'tribe') return n === 1 ? `1 tribe of yours goes to ${region}.` : `${n} tribes of yours go to ${region}.`;
    if (impact === 'army') return n === 1 ? `1 ${side} army goes to ${region}.` : `${n} ${side} armies go to ${region}.`;
    if (impact === 'road') return n === 1 ? `You place 1 ${side} road on a border of ${region}.` : `You place ${n} ${side} roads on borders of ${region}.`;
    if (impact === 'spy') return `You place ${pieces(n, 'spy', 'spies')} on ${n === 1 ? 'a card' : 'cards'} of ${region} in front of any player.`;
    if (impact === 'leverage') return 'The bank lends you 2 rupees. You pay them back when this card leaves your court.';
    const suit = impact === 'favor' ? card.suit : (impact.slice(6) as Suit);
    return `${SUIT_NAME[suit]} ${state.favored === suit ? 'stays' : 'becomes'} the favored suit.`;
  });
  return lines.length ? lines : ['Nothing happens at once.'];
}

/** What a card in one's court can do on later turns. */
export function actWords(card: CourtCard, act: ActKind): string {
  const n = card.rank;
  switch (act) {
    case 'tax':
      return `take ${upTo(n, 'rupee')} from cards in the market, or from players with a card in a region you rule.`;
    case 'gift':
      return 'buy 1 influence with your side, for 2, 4 or 6 rupees. You lose it when you change sides.';
    case 'build':
      return 'place up to 3 armies or roads of your side where you rule, for 2 rupees each.';
    case 'move':
      return `make ${pieces(n, 'step')} with armies along the roads of your side, or with spies from card to card.`;
    case 'betray':
      return 'pay 2 rupees and throw out a card that has one of your spies on it.';
    case 'battle':
      return `remove ${upTo(n, 'enemy piece')} where your side has armies, or where you have spies on a card.`;
  }
}

/** What the stars of a card are good for while it lies in one's court. */
export function starWords(card: CourtCard): string {
  const n = card.rank;
  const own = `${pieces(n, `${card.suit} star`)}:`;
  switch (card.suit) {
    case 'political':
      return `${own} your court has room for ${pieces(n, 'more card')}. But if your last tribe in ${REGION_NAME[card.region]} is removed, you lose this card.`;
    case 'intelligence':
      return `${own} you may keep ${pieces(n, 'more card')} in your hand.`;
    case 'economic':
      return `${own} ${n} of your rupees ${n === 1 ? 'is' : 'are'} safe from taxes.`;
    case 'military':
      return `${own} they break a tie at the end of the match.`;
  }
}

/** Playing the card would turn this player to another side. What it costs is '' when nothing is lost. */
export function sideChange(state: PamirState, card: CourtCard, seat: number): { side: Coalition; lost: string; text: string } | null {
  const person = state.players[seat]!;
  if (!card.patriot || card.loyalty === person.loyalty || person.wakhan) return null;
  const lost = lostBySwitching(person, card.loyalty);
  return {
    side: card.loyalty,
    lost,
    text: `Playing it makes you change sides: you back ${SIDE[card.loyalty]} from then on, no longer ${SIDE[person.loyalty]}.${lost ? ` You lose ${lost}.` : ' You lose nothing by it now.'}`,
  };
}

/** Whom one has to pay for playing the card: "Max rules Kabul, so you owe Max 2 rupees." */
export function bribeWords(state: PamirState, card: CourtCard, seat: number): string | null {
  const bribe = playBribe(state, seat, card);
  if (!bribe) return null;
  const { name } = state.players[bribe.seat]!;
  return `${name} rules ${REGION_NAME[card.region]}, so playing it costs you ${rupees(bribe.amount)}, paid to ${name}.`;
}

/** What playing the card costs: always an action, and sometimes a bribe. */
export function playCost(state: PamirState, card: CourtCard, seat: number): string {
  const bribe = playBribe(state, seat, card);
  return bribe ? `It costs 1 action, and ${rupees(bribe.amount)} for ${state.players[bribe.seat]!.name}.` : 'It costs 1 action, no money.';
}

/** What it is for whoever betrays the card. */
export function prizeWords(card: CourtCard): string | null {
  const side = prizeOf(card);
  return side ? `Whoever betrays it may keep it as a prize: 1 influence with ${SIDE[side]}.` : null;
}

/* ------------------------------------------------------------------ red cards */

export const redInMarket = (state: PamirState): boolean => state.market.flat().some((slot) => slot.card?.kind === 'dominance');

/** `narrow`: a phone has room for a few words only. */
export function redWords(state: PamirState, narrow: boolean): { title: string; text: string } {
  const left = dominanceLeft(state);
  return { title: `Red cards${narrow ? '' : ' left'}: ${left}`, text: `${redInMarket(state) ? 'one' : 'none'} ${narrow ? 'for sale' : 'in the market'}` };
}

/** Is the next check the last one? It counts double. */
export function lastCheckText(state: PamirState): string {
  const left = dominanceLeft(state);
  if (left === 1) return 'The next check is the last one. It counts double.';
  if (left === 2) return 'The next check can be the last one: two red cards in the market at the same time leave it together. The last check counts double.';
  return 'The last check counts double.';
}

/* ------------------------------------------------------------------ a Dominance Check, step by step */

const lead = (blocks: Record<Coalition, number>): { top: Coalition; by: number; all: number } => {
  const order = [...COALITIONS].sort((a, b) => blocks[b] - blocks[a]);
  return { top: order[0]!, by: blocks[order[0]!] - blocks[order[1]!], all: blocks[order[0]!] };
};

/** What the count of the three sides means. */
export function verdictText(blocks: Record<Coalition, number>, dominant: Coalition | null, needed: number): string {
  const { by, top, all } = lead(blocks);
  if (dominant) return `${capital(SIDE[dominant])} are ${by} ahead of both others, so they are dominant.`;
  if (!all) return 'There are no armies and roads on the map, so no side is dominant.';
  return by ? `${capital(SIDE[top])} are ${by} ahead. It takes ${needed}, so no side is dominant.` : `Two sides have the same number, so no side is dominant. It takes a lead of ${needed}.`;
}

export const countsText = (dominant: Coalition | null): string =>
  dominant ? `Only whoever backs ${SIDE[dominant]} scores, by influence.` : 'Everybody scores by pieces in play: tribes, spies and gifts.';

/** "4 pieces in play", "2 influence", or why somebody gets nothing. */
export const basisText = (dominant: Coalition | null, basis: number): string =>
  dominant ? (basis ? `${basis} influence` : `not with ${SIDE[dominant]}`) : `${pieces(basis, 'piece')} in play`;

const COUNT_MS = 1500;
const ROW_MS = 1500;
/** Everything has been read once when the last step comes. */
export const CHECK_STAYS_MS = 4500;

/** The blocks of the three sides, what they mean, who scores, and each player; then it stays. */
export function checkSteps(report: DominanceReport): { ms: number }[] {
  const needed = report.needed ?? 4;
  return [
    ...COALITIONS.map(() => ({ ms: COUNT_MS })),
    { ms: readingMs(verdictText(report.coalitionBlocks, report.dominantCoalition, needed)) },
    { ms: readingMs(countsText(report.dominantCoalition)) },
    ...report.awards.map(() => ({ ms: ROW_MS })),
    { ms: 0 },
  ];
}

/** What every screen needs to tell a check. */
const checkMs = (report: DominanceReport): number => checkSteps(report).reduce((sum, step) => sum + step.ms, 0) + CHECK_STAYS_MS;

/* ------------------------------------------------------------------ a battle */

/** Who removed what, and in the same words as in the log what else was lost because of it. */
export function battleWords(state: PamirState, battle: LastBattle, me: number | null): { title: string; text: string; after: string[] } {
  const line = state.log.find((news) => typeof news !== 'string' && news.n === battle.n);
  return {
    title: `Battle: ${battle.where}`,
    text: line && typeof line !== 'string' ? say(state, line.text, me) : '',
    after: (battle.after ?? []).map((text) => say(state, text, me)),
  };
}

/** First everybody sees the pieces standing there, then what falls. */
export const STRIKE_MS = 1400;

/** Time to look at the pieces, and to read. */
export function battleMs(state: PamirState, battle: LastBattle): number {
  const { title, text, after } = battleWords(state, battle, null);
  return STRIKE_MS + 600 + readingMs([title, text, ...after].join(' '));
}

/* ------------------------------------------------------------------ the pace of the computers */

/** Never less, also between two steps of one turn. */
export const STEP_MS = 1500;

/** The lines the last step has written, oldest first. */
function freshLines(state: PamirState): string[] {
  const lines = state.log.slice(0, Math.max(1, state.fresh ?? 1));
  return lines.map((line) => (typeof line === 'string' ? line : say(state, line.text, null))).reverse();
}

/**
 * How long a computer waits, so that everybody can read what has just happened. `scenes`: with the time that
 * the scene of a battle or a check takes on the other screens.
 */
export function pauseAfter(state: PamirState, scenes: boolean): number {
  const before = (state.told ?? 0) - (state.fresh ?? 0);
  const { lastBattle: battle, lastDominance: report } = state;
  let ms = Math.max(STEP_MS, readingMs(freshLines(state).join(' ')));
  if (state.log.some((line) => typeof line !== 'string' && line.moment && line.n > before)) ms += 900;
  if (scenes && battle?.told && battle.told > before) ms += battleMs(state, battle);
  if (scenes && report?.n && report.n > before) ms += checkMs(report);
  return ms;
}

/* ------------------------------------------------------------------ the end */

const CHECK_LABEL = ['First check', 'Second check', 'Third check', 'Fourth check'];

/** The points come from checks only, so the rows add up to the result. */
export function finalRows(state: PamirState): CountRow[] {
  const reports = state.reports ?? [];
  const told = state.players.map((_person, seat) => reports.reduce((sum, report) => sum + (report.awards[seat]?.vpDelta ?? 0), 0));
  const before = state.players.map((person, seat) => person.vp - told[seat]!);
  const rows: CountRow[] = reports.map((report) => ({
    label: `${CHECK_LABEL[report.checkNumber - 1] ?? `Check ${report.checkNumber}`}${report.final ? ', the last' : ''}`,
    note: `${report.dominantCoalition ? `${capital(SIDE[report.dominantCoalition])} were dominant: influence counts` : 'No side was dominant: pieces in play count'}${report.final ? ', double' : ''}`,
    image: PAMIR_ASSETS.dominance,
    points: Object.fromEntries(report.awards.map((award) => [String(award.seat), award.vpDelta])),
  }));
  // A match from before the reports were kept.
  if (before.some(Boolean)) rows.unshift({ label: rows.length ? 'Points before' : 'Dominance Checks', points: Object.fromEntries(before.map((n, seat) => [String(seat), n])) });
  return rows;
}

/** Why somebody has won, when the points alone do not say it. */
export function endReason(state: PamirState, me: number | null): string | undefined {
  const [winner] = state.winners;
  if (winner === undefined) return undefined;
  const best = state.players[winner]!;
  const level = state.players.filter((person) => person.vp === best.vp);
  if (level.length > 1) {
    if (level.length === state.winners.length) return 'The same points, military stars and rupees';
    const has = winner === me ? 'you have' : `${best.name} has`;
    const others = level.filter((person) => !state.winners.includes(person.id));
    const military = others.every((person) => stars(person, 'military') < stars(best, 'military'));
    return `A tie, but ${has} more ${military ? 'military stars' : 'rupees'}`;
  }
  const last = state.reports?.at(-1);
  return last && !last.final ? 'Four points ahead after a Dominance Check ends the match at once' : undefined;
}

/* ------------------------------------------------------------------ what lasts until the next check, and people */

export interface InForce {
  id: string;
  name: string;
  text: string;
}

const EFFECT_NAME: Partial<Record<DiscardCode, string>> = {
  'embarrassment-of-riches': 'Embarrassment of Riches',
  'disregard-for-customs': 'Disregard for Customs',
};
const MARK_NAME: Partial<Record<EventCode, string>> = {
  'new-tactics': 'New Tactics',
  'koh-i-noor': 'Koh-i-noor Recovered',
  'courtly-manners': 'Courtly Manners',
  rumor: 'Rumor',
  'conflict-fatigue': 'Conflict Fatigue',
  nationalism: 'Nationalism',
  'nation-building': 'Nation Building',
  'pashtunwali-values': 'Pashtunwali Values',
};

/** Events that count until the next Dominance Check. */
export function inForce(state: PamirState, me: number | null): InForce[] {
  return [
    ...(state.effects ?? []).map((code) => ({ id: code, name: EFFECT_NAME[code] ?? 'Event', text: EFFECT_LINE[code] ?? '' })),
    ...state.players.flatMap((person) => (person.marks ?? []).map((code) => ({ id: `${code}-${person.id}`, name: MARK_NAME[code] ?? 'Event', text: say(state, markLine(code, person.id), me) }))),
  ];
}

/** What stands behind the numbers of a player. `stars` is '' for somebody without military stars. */
export function personWords(state: PamirState, seat: number, me: number | null): { influence: string; pieces: string; money: string; cards: string; stars: string } {
  const person = state.players[seat]!;
  const you = seat === me;
  const have = you ? 'You have' : `${person.name} has`;
  const total = influence(state, person);
  const patriots = person.court.filter((card) => card.patriot).length;
  const giftsNow = state.effects?.includes('embarrassment-of-riches') ? ' that count nothing now' : person.marks?.includes('koh-i-noor') ? ' that count twice now' : '';
  const parts = [
    '1 to begin with',
    ...(person.gifts ? [pieces(person.gifts, 'gift') + giftsNow] : []),
    ...(patriots ? [pieces(patriots, 'patriot') + (person.marks?.includes('rumor') ? ' that count nothing now' : '')] : []),
    ...(person.prizes.length ? [pieces(person.prizes.length, 'prize')] : []),
  ];
  const tribes = REGIONS.reduce((sum, region) => sum + (state.tribes[region][seat] ?? 0), 0);
  const inPlay = cylindersInPlay(state, seat);
  const spies = inPlay - tribes - person.gifts;
  const out = counted([
    ...Array.from({ length: tribes }, (): Part => ['1 tribe', 'tribes']),
    ...Array.from({ length: spies }, (): Part => ['1 spy', 'spies']),
    ...Array.from({ length: person.gifts }, (): Part => ['1 gift', 'gifts']),
  ]);
  const safe = Math.min(person.rupees, stars(person, 'economic'));
  const military = stars(person, 'military');
  return {
    influence: person.wakhan
      ? `Wakhan backs all three sides at once, and has influence with each. Where one has to be named, it is ${SIDE[person.loyalty]} for now.`
      : `${you ? 'You back' : `${person.name} backs`} ${SIDE[person.loyalty]} with ${total} influence${parts.length > 1 ? `: ${listed(parts)}` : ''}. It counts at a Dominance Check when ${SIDE[person.loyalty]} are dominant.`,
    pieces: `${have} ${inPlay ? pieces(inPlay, 'piece') : 'no pieces'} in play${out ? `: ${out}` : ''}. They count at a Dominance Check when no side is dominant.`,
    money: `${have} ${rupees(person.rupees)}${safe ? `, ${safe} of them safe from taxes` : ''}.`,
    cards: `${person.court.length ? pieces(person.court.length, 'card') : 'No card'} in the court, with room for ${courtLimit(person)}. ${person.wakhan ? 'She has no hand.' : `${person.hand.length ? pieces(person.hand.length, 'card') : 'No card'} in the hand, ${handLimit(person)} may stay there at the end of a turn.`}`,
    stars: military ? `${pieces(military, 'military star')}, to break a tie at the end of the match.` : '',
  };
}
