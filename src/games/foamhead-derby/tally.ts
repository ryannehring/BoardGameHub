import { BEFORE_FINISH_COL, FINISH_COL, MASCOTS, MASCOT_IDS } from './data';
import { evaluateSideBet, isDecided, racingIds } from './race';
import type { MascotId, RaceFacts, Runners, SideBetId } from './types';

export interface SideBetStatus {
  state: 'yes' | 'no' | 'open';
  text: string;
}

/** Live progress label for the current race's YES/NO Side Bet card. */
export function sideBetProgress(id: SideBetId, runners: Runners, facts: RaceFacts): SideBetStatus {
  const over = isDecided(runners);
  const yes = facts.sideBetYes || evaluateSideBet(id, runners, facts);
  if (yes) return { state: 'yes', text: 'YES — happened!' };
  if (over) return { state: 'no', text: 'NO — did not happen' };

  const active = racingIds(runners);
  switch (id) {
    case 'bottom2_gobbler':
    case 'bottom2_mum':
    case 'bottom2_hurley':
    case 'bottom2_dangle': {
      const m = id.replace('bottom2_', '') as MascotId;
      const r = runners[m];
      if (r.payoutPlace !== null) {
        return r.payoutPlace >= 3
          ? { state: 'yes', text: `YES — ${r.status === 'dq' ? 'DQed in' : 'finished'} ${placeWord(r.payoutPlace)}!` }
          : { state: 'no', text: `NO — ${r.status === 'dq' ? 'DQed in' : 'finished'} ${placeWord(r.payoutPlace)}` };
      }
      return { state: 'open', text: 'Decided at finish' };
    }
    case 'two_fallen': {
      const n = active.filter((m) => runners[m].down).length;
      return { state: 'open', text: `${n} of 2 fallen now` };
    }
    case 'two_at_finish': {
      const n = active.filter((m) => runners[m].col === BEFORE_FINISH_COL).length;
      return { state: 'open', text: `${n} of 2 on space before finish` };
    }
    case 'any_dq':
      return { state: 'open', text: 'No DQs yet' };
    case 'crawl_final_stretch':
      return { state: 'open', text: 'Not yet' };
    case 'empty_final_stretch_on_win':
      return facts.emptyFinalStretchOnWin === false
        ? { state: 'no', text: 'NO — someone was there on win' }
        : { state: 'open', text: 'Checked when 1st finishes' };
    case 'out_of_bounds':
      return { state: 'open', text: 'None out of bounds yet' };
    case 'two_same_space':
      return { state: 'open', text: 'None stopped together yet' };
    case 'knocked_out':
      return { state: 'open', text: 'No knockouts yet' };
  }
}

export function statusOf(runners: Runners, id: MascotId): string {
  const r = runners[id];
  if (r.status === 'dq') {
    const reason = r.dqReason === 'knockout' ? 'KO' : 'OOB';
    if (r.payoutPlace !== null && r.payoutPlace !== r.podiumPlace) {
      return `DQ (${reason}) · Tied, pays ${placeWord(r.payoutPlace)}`;
    }
    return `DQ (${reason}) · ${placeWord(r.podiumPlace)}`;
  }
  if (r.status === 'finished') return `${r.col < FINISH_COL ? 'Placed' : 'Finished'} ${placeWord(r.podiumPlace)}`;
  const left = Math.max(0, FINISH_COL - r.col);
  const flags = [r.down && 'Down', r.backward && 'Turned'].filter(Boolean).join(', ');
  const tail = r.col === BEFORE_FINISH_COL ? 'At finish line!' : `${left} to finish`;
  return flags ? `${flags} · ${tail}` : tail;
}

export function placeWord(place: number | null): string {
  return place === 1 ? '1st' : place === 2 ? '2nd' : place === 3 ? '3rd' : place === 4 ? '4th' : '';
}

export function rankOf(runners: Runners, id: MascotId): number | null {
  const me = runners[id];
  if (me.podiumPlace !== null) return me.podiumPlace;
  return 1 + MASCOT_IDS.filter((m) => runners[m].status === 'finished' || (runners[m].status === 'racing' && runners[m].col > me.col)).length;
}

export function mascotName(id: MascotId): string {
  return MASCOTS[id].name;
}
