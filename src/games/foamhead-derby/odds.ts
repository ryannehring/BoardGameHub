import { createSeededRng, shuffleArray } from '../../hub/random';
import { MASCOT_IDS, tricksToSneak } from './data';
import {
  MAX_OVERTIMES, dropFinished, houseCards, isDecided, judgeRace, longShotHits, playCard, startOvertime, trickCards,
} from './race';
import type { DerbyState, LongShotId, MascotId, RaceCard, RaceFacts, Runners } from './types';

/* Plays the rest of a race many times over to see how it tends to end. */

export type Face = Pick<RaceCard, 'move' | 'who' | 'steps'>;

export interface RaceEnd {
  first: MascotId | null;
  second: MascotId | null;
  hits: LongShotId[];
}

export function playOut(
  start: { runners: Runners; facts: RaceFacts; flips: number }, order: readonly Face[], used: readonly Face[], random: () => number
): RaceEnd {
  let { runners, facts, flips } = start;
  let deck = dropFinished(order, runners);
  let gone = [...used];
  while (!isDecided(runners)) {
    if (!deck.length) {
      if (facts.overtime >= MAX_OVERTIMES) {
        ({ runners, facts } = judgeRace(runners, facts, random));
        break;
      }
      ({ runners, facts } = startOvertime(runners, facts));
      deck = shuffleArray(dropFinished(gone, runners), random);
      gone = [];
      if (!deck.length) continue;
    }
    const card = deck.shift()!;
    gone.push(card);
    flips += 1;
    const played = playCard(runners, facts, card, random, facts.overtime);
    runners = played.runners;
    facts = played.facts;
    if (played.beats.some((b) => b.kind === 'finish')) deck = dropFinished(deck, runners);
  }
  const at = (place: number) => MASCOT_IDS.find((id) => runners[id].place === place) ?? null;
  return { first: at(1), second: at(2), hits: longShotHits(runners, facts, flips) };
}

/** Runs `rolls` finishes from here. Only uses what the table can see: secret cards are guessed. */
export function samplePublicEnds(state: DerbyState, rolls: number, seed: number, mine: readonly Face[] = []): RaceEnd[] {
  const { next } = createSeededRng(seed);
  const secrets = state.phase === 'racing'
    ? state.deck.filter((c) => c.by).length
    : Math.max(0, state.players.length * tricksToSneak(state.players.length) - mine.length);
  const known: readonly Face[] = state.phase === 'racing' ? state.deck.filter((c) => !c.by) : houseCards(state.news);
  const guesses = trickCards();
  return Array.from({ length: rolls }, () => {
    const order = shuffleArray([...known, ...mine, ...shuffleArray(guesses, next).slice(0, secrets)], next);
    return playOut({ runners: state.runners, facts: state.facts, flips: state.flipsThisRace }, order, state.flipped, next);
  });
}

/** Whole percentages that add up to 100, so the board never contradicts itself. */
export function toPercent(counts: readonly number[]): number[] {
  const total = counts.reduce((a, b) => a + b, 0);
  if (!total) return counts.map(() => 0);
  const exact = counts.map((c) => (100 * c) / total);
  const whole = exact.map(Math.floor);
  const short = 100 - whole.reduce((a, b) => a + b, 0);
  const byRest = exact.map((x, i) => ({ i, rest: x - whole[i] })).sort((a, b) => b.rest - a.rest || a.i - b.i);
  for (const { i } of byRest.slice(0, short)) whole[i] += 1;
  return whole;
}

export interface LiveOdds {
  /** What the table is waiting to see: the winner, or second place once there is one. */
  racingFor: 'first' | 'second';
  percent: Record<MascotId, number>;
}

/** How often each mascot takes the place that is still open, in percent. */
export function countOdds(state: DerbyState, ends: readonly RaceEnd[]): LiveOdds {
  const racingFor = MASCOT_IDS.some((id) => state.runners[id].place === 1) ? 'second' : 'first';
  const percent = toPercent(MASCOT_IDS.map((id) => ends.filter((e) => e[racingFor] === id).length));
  return { racingFor, percent: Object.fromEntries(MASCOT_IDS.map((id, i) => [id, percent[i]])) as Record<MascotId, number> };
}

const oddsSeed = (state: DerbyState, part: number) => (state.seed ^ Math.imul(state.flipSeq * 64 + part + 1, 0x9e3779b1)) >>> 0;
export const ODDS_PARTS = 16;
/** One slice of the finishes behind the chances on the TV, small enough not to hold up a picture. */
export const oddsPart = (state: DerbyState, part: number): RaceEnd[] => samplePublicEnds(state, 125, oddsSeed(state, part));
