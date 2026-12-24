import { mascotNames } from './commentary';
import { FINISH, LONG_SHOTS, MASCOTS, MASCOT_IDS } from './data';
import { settleSlip } from './engine';
import { isDecided, isRacing, longShotHits } from './race';
import type { LongShotId, MascotId, RaceFacts, Runners, Slip } from './types';

/* What a player's slips are worth while the race is still on. */

const standing = (runners: Runners, id: MascotId) => {
  const { place, space } = runners[id];
  return place !== null ? 100 - place : space;
};

const best = (runners: Runners, ids: readonly MascotId[]) => {
  const top = Math.max(...ids.map((id) => standing(runners, id)));
  return ids.filter((id) => standing(runners, id) === top);
};

/**
 * What the slips would bring if the race stopped on this board. Null before anybody has moved, and
 * "close" while level mascots would make the difference.
 */
export function valueNow(slips: readonly Slip[], runners: Runners, facts: RaceFacts, flips: number, times: number): number | 'close' | null {
  if (!slips.length || MASCOT_IDS.every((id) => runners[id].space === 0)) return null;
  const ends = new Set<number>();
  for (const first of best(runners, MASCOT_IDS)) {
    for (const second of best(runners, MASCOT_IDS.filter((id) => id !== first))) {
      const after: Runners = { ...runners, [first]: { ...runners[first], place: 1 }, [second]: { ...runners[second], place: 2 } };
      const chasing = MASCOT_IDS.filter((id) => id !== first).map((id) => runners[id].space);
      const lead = facts.lead ?? runners[first].space - Math.max(...chasing);
      const hits = longShotHits(after, { ...facts, lead }, flips);
      ends.add(slips.reduce((sum, slip) => sum + settleSlip(slip, first, second, hits, times).amount, 0));
    }
  }
  return ends.size === 1 ? [...ends][0] : 'close';
}

export interface ShotProgress {
  state: 'open' | 'won' | 'lost';
  text: string;
}

/** How a long shot is doing, in a few words. */
export function shotProgress(id: LongShotId, runners: Runners, facts: RaceFacts, flips: number): ShotProgress {
  const over = isDecided(runners);
  const winner = MASCOT_IDS.find((m) => runners[m].place === 1) ?? null;
  const open = (text: string): ShotProgress => ({ state: 'open', text });
  const settled = (won: boolean, text: string): ShotProgress => ({ state: won ? 'won' : 'lost', text });
  const front = best(runners, MASCOT_IDS);
  const leader = front.length === 1 && runners[front[0]].space > 0 ? front[0] : null;
  const falls = (m: MascotId) => (runners[m].falls ? `${MASCOTS[m].name} fell on the way` : `${MASCOTS[m].name} never fell`);
  /** Counts up to something that can't be undone. */
  const count = (done: boolean, text: string) => (done ? settled(true, 'It happened!') : over ? settled(false, 'It never happened') : open(text));
  switch (id) {
    case 'bonk':
    case 'domino': return count(facts[id], 'Not yet');
    case 'pileup': return count(facts.pileup, `${MASCOT_IDS.filter((m) => isRacing(runners[m]) && runners[m].down).length} of 3 are down`);
    case 'alldown': {
      const n = MASCOT_IDS.filter((m) => runners[m].falls > 0).length;
      return count(n === MASCOT_IDS.length, `${n} of ${MASCOT_IDS.length} have fallen`);
    }
    case 'photo':
      return winner ? settled(facts.lead! <= 1, `It was ${facts.lead} ${facts.lead === 1 ? 'space' : 'spaces'}`) : open('Settled at the finish line');
    case 'blowout':
      if (winner) return settled(facts.lead! >= 6, `It was ${facts.lead} ${facts.lead === 1 ? 'space' : 'spaces'}`);
      return open(leader ? `${MASCOTS[leader].name} is ${runners[leader].space - Math.max(...MASCOT_IDS.filter((m) => m !== leader).map((m) => runners[m].space))} ahead` : 'Nobody is ahead yet');
    case 'muddy': return winner ? settled(runners[winner].falls > 0, falls(winner)) : open(leader ? `${falls(leader)} so far` : 'Settled at the finish line');
    case 'clean': return winner ? settled(runners[winner].falls === 0, falls(winner)) : open(leader ? `${falls(leader)} so far` : 'Settled at the finish line');
    case 'stuck': {
      const slow = MASCOT_IDS.filter((m) => isRacing(runners[m]) && runners[m].space <= 1);
      if (over) return settled(slow.length > 0, slow.length ? `${mascotNames(slow)} never got going` : 'Everybody got going');
      return open(slow.length ? `${slow.length} still at the start` : 'Everybody is on the way');
    }
    case 'quick': return over || flips > 13 ? settled(flips <= 13, `${flips} cards so far`) : open(`${flips} of 13 cards used`);
    case 'marathon': return flips >= 25 || over ? settled(flips >= 25, `${flips} cards`) : open(`${flips} of 25 cards`);
  }
}

/** The name a long shot goes by, for lists. */
export const shotName = (id: LongShotId) => LONG_SHOTS[id].name;

export const spacesToGo = (space: number) => Math.max(0, FINISH - space);
