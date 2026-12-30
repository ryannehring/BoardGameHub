import { createSeededRng, shuffleArray } from '../../hub/random';
import { BURN_COUNT, DECK_SIZE, MASCOT_IDS, buildFullDeck } from './data';
import { evaluateSideBet, foldAndReshuffle, isDecided, playCard } from './race';
import type { DerbyState, MascotId, RaceCard, RaceFacts, Runners, SideBetId } from './types';

/* Plays out the rest of a race many times over using the real Hot Streak rules. */

export interface RaceEnd {
  payoutPlaces: Record<MascotId, 1 | 2 | 3 | 4>;
  sideBetYes: boolean;
}

export function playOut(
  start: { runners: Runners; facts: RaceFacts; burned: readonly RaceCard[] },
  deckInput: readonly RaceCard[],
  usedInput: readonly RaceCard[],
  activeSideBet: SideBetId,
  random: () => number
): RaceEnd {
  let { runners, facts } = start;
  let deck = [...deckInput];
  let flipped = [...usedInput];
  let burned = [...start.burned];

  let safety = 0;
  while (!isDecided(runners) && safety++ < 200) {
    if (!deck.length) {
      const folded = foldAndReshuffle(runners, facts, flipped, burned, activeSideBet, random);
      runners = folded.runners;
      facts = folded.facts;
      deck = folded.deck;
      flipped = folded.flipped;
      burned = folded.burned;
      if (isDecided(runners) || !deck.length) break;
    }
    const card = deck.shift()!;
    flipped.push(card);
    const played = playCard(runners, facts, card, activeSideBet);
    runners = played.runners;
    facts = played.facts;
  }

  const payoutPlaces = Object.fromEntries(
    MASCOT_IDS.map((id) => [id, (runners[id].payoutPlace ?? 4) as 1 | 2 | 3 | 4])
  ) as Record<MascotId, 1 | 2 | 3 | 4>;
  const sideBetYes = evaluateSideBet(activeSideBet, runners, facts);
  return { payoutPlaces, sideBetYes };
}

/** Build a pool of unknown cards from the 53-card deck excluding known cards (by artKey counts). */
function unknownPool(known: readonly { artKey: string }[]): RaceCard[] {
  const counts = new Map<string, number>();
  for (const k of known) counts.set(k.artKey, (counts.get(k.artKey) ?? 0) + 1);

  const pool: RaceCard[] = [];
  let seq = 1;
  for (const tpl of buildFullDeck()) {
    const used = counts.get(tpl.artKey) ?? 0;
    if (used > 0) {
      counts.set(tpl.artKey, used - 1);
      continue;
    }
    pool.push({ ...tpl, id: `sim${seq++}`, by: null });
  }
  return pool;
}

/**
 * Runs `rolls` simulated finishes from the current public state (never peeking at opponents' secrets).
 * Optionally injects `extraCards` (e.g. a player's own hand card during betting/fixing EV scoring).
 */
export function samplePublicEnds(
  state: DerbyState,
  rolls: number,
  seed: number,
  extraCards: readonly RaceCard[] = [],
  knownHand: readonly RaceCard[] = []
): RaceEnd[] {
  const { next } = createSeededRng(seed);

  if (state.phase === 'racing') {
    // Public racing state: unflipped publicDeck cards MUST remain in the hidden (deck + burned) set.
    const flippedIds = new Set(state.flipped.map((c) => c.id));
    const publicIds = new Set(state.publicDeck.map((c) => c.id));
    const unflippedPublic = state.publicDeck.filter((c) => !flippedIds.has(c.id));
    const flippedSneaks = state.flipped.filter((c) => !publicIds.has(c.id));
    const hiddenCount = state.deck.length + state.burned.length;
    const knownHidden = unflippedPublic.slice(0, hiddenCount);
    const unknownSneakCount = Math.max(0, hiddenCount - knownHidden.length);
    const pool = unknownPool([...state.publicDeck, ...flippedSneaks, ...knownHand]);

    return Array.from({ length: rolls }, () => {
      const unknownSneaks = shuffleArray(pool, next).slice(0, unknownSneakCount);
      const hidden = shuffleArray([...knownHidden, ...unknownSneaks], next);
      const simDeck = hidden.slice(0, state.deck.length);
      const simBurned = hidden.slice(state.deck.length);
      return playOut(
        { runners: state.runners, facts: state.facts, burned: simBurned },
        simDeck,
        state.flipped,
        state.activeSideBet,
        next
      );
    });
  }

  // Betting / Doubling / Fixing: publicDeck + extraCards + unknown cards up to DECK_SIZE (18), then burn 3!
  const missing = Math.max(0, DECK_SIZE - state.publicDeck.length - extraCards.length);
  const pool = unknownPool([...state.publicDeck, ...extraCards, ...knownHand]);
  return Array.from({ length: rolls }, () => {
    const unknown = shuffleArray(pool, next).slice(0, missing);
    const full = shuffleArray([...state.publicDeck, ...extraCards, ...unknown], next);
    const burned = full.slice(0, BURN_COUNT);
    const deck = full.slice(BURN_COUNT);
    return playOut(
      { runners: state.runners, facts: state.facts, burned },
      deck,
      [],
      state.activeSideBet,
      next
    );
  });
}

/** Whole percentages summing to 100. */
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
  winPct: Record<MascotId, number>;
  sideBetYesPct: number;
}

export function countOdds(ends: readonly RaceEnd[]): LiveOdds {
  if (!ends.length) {
    return {
      winPct: { mum: 25, dangle: 25, hurley: 25, gobbler: 25 },
      sideBetYesPct: 50,
    };
  }
  const winCounts = MASCOT_IDS.map((id) => ends.filter((e) => e.payoutPlaces[id] === 1).length);
  const winPctArr = toPercent(winCounts);
  const yesCount = ends.filter((e) => e.sideBetYes).length;
  return {
    winPct: Object.fromEntries(MASCOT_IDS.map((id, i) => [id, winPctArr[i]])) as Record<MascotId, number>,
    sideBetYesPct: Math.round((100 * yesCount) / ends.length),
  };
}

const oddsSeed = (state: DerbyState, part: number) =>
  (state.seed ^ Math.imul((state.race * 1000 + state.flipSeq) * 64 + part + 1, 0x9e3779b1)) >>> 0;

export const ODDS_PARTS = 8;
export const oddsPart = (state: DerbyState, part: number): RaceEnd[] =>
  samplePublicEnds(state, 50, oddsSeed(state, part));
