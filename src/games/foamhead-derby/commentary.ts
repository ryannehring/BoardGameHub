import { listNames } from '../../hub/words';
import { BEFORE_FINISH_COL, FINAL_STRETCH_START, MASCOTS, cardTitle } from './data';
import type { Step } from './playback';
import type { FlipRecord, MascotId, RaceCard, Runners } from './types';

/* Stadium announcer lines for Hot Streak. Deterministic for every flip and beat. */

export interface Callout {
  text: string;
  tone: 'plain' | 'good' | 'bad' | 'big';
  who: MascotId[];
  count?: { at: number; of: number };
}

export const mascotNames = (ids: readonly MascotId[]) => listNames(ids.map((id) => MASCOTS[id].name));

const ORDINAL = ['', '1st', '2nd', '3rd', '4th'];

/** Brief preview of what a card is about to do right now. */
export function liveText(card: Pick<RaceCard, 'kind' | 'who' | 'steps' | 'swerve'>, runners: Runners): string {
  if (card.who) {
    const r = runners[card.who];
    const name = MASCOTS[card.who].name;
    if (r.status !== 'racing') return `${name} is already out of the race.`;
    if (card.kind === 'fall') return r.down ? `${name} is already down — KNOCKOUT DQ!` : `${name} falls face down!`;
    if (card.kind === 'turn') return r.backward ? `${name} turns back toward the finish line.` : `${name} turns around!`;
    if (card.kind === 'recover_move') return `${name} recovers${r.down || r.backward ? '' : ' (already fine)'} and moves ${card.steps}.`;
    if (card.kind === 'star') return r.down ? `${name} crawls 1 toward the next star.` : `${name} dashes to the next star!`;
    const effectiveDir = (card.steps >= 0 ? 1 : -1) * (r.backward ? -1 : 1);
    const swerveText = card.swerve ? ` then swerves ${card.swerve}${r.backward ? ' (reversed)' : ''}` : '';
    if (r.down) {
      return `${name} crawls 1${effectiveDir < 0 ? ' back' : ''}${swerveText}.`;
    }
    const dirWord = effectiveDir > 0 ? 'forward' : r.backward ? 'wrong way' : 'back';
    return `${name} moves ${Math.abs(card.steps)} ${dirWord}${swerveText}.`;
  }
  if (card.kind === 'green_recover_move') {
    return `Everyone recovers, then moves ${card.steps}. No collisions, no finishing!`;
  }
  return `Everyone moves ${card.steps > 0 ? card.steps : `back ${Math.abs(card.steps)}`}. No collisions, no finishing!`;
}

export function announce(flip: FlipRecord, step: Step): Callout {
  const { beat } = step;
  const who = beat?.who ?? (flip.card.who ? [flip.card.who] : []);
  const many = who.length > 1;
  const name = mascotNames(who);
  const say = (text: string, tone: Callout['tone'] = 'plain'): Callout => ({ text, tone, who });
  if (!beat) return say(cardTitle(flip.card));

  switch (beat.kind) {
    case 'move': {
      const of = flip.beats.filter((b) => b.kind === 'move' || b.kind === 'crawl').length;
      if (flip.card.who === null) return { ...say('Everybody moves!', 'plain'), count: of > 1 ? { at: step.hop, of } : undefined };
      const backward = who.some((id) => beat.after[id]?.backward);
      const effectiveDir =
        flip.card.kind === 'recover_move'
          ? 1
          : flip.card.kind === 'star'
          ? backward ? -1 : 1
          : (flip.card.steps >= 0 ? 1 : -1) * (backward ? -1 : 1);
      const wrong = effectiveDir < 0;
      const col = beat.after[who[0]]?.col;
      const stretch = col !== undefined && col >= FINAL_STRETCH_START && col <= BEFORE_FINISH_COL;
      const text = wrong
        ? `Wrong way, ${name}!`
        : stretch
        ? `${name} hits the final stretch!`
        : `Go ${name}!`;
      return { ...say(text, wrong ? 'bad' : 'plain'), count: of > 1 ? { at: step.hop, of } : undefined };
    }
    case 'crawl':
      return say(`${name} ${many ? 'crawl' : 'crawls'} 1 space.`);
    case 'swerve':
      return say(`${name} swerves!`, 'plain');
    case 'fall':
      return say(`Down goes ${name}!`, 'bad');
    case 'recover':
      return say(`${name} ${many ? 'recover' : 'recovers'}!`, 'good');
    case 'turn': {
      const back = beat.after[who[0]]?.backward;
      return say(back ? `${name} turns around!` : `${name} faces the finish again!`, back ? 'bad' : 'good');
    }
    case 'collide':
      return say(`Crash! ${name} ${many ? 'are' : 'is'} knocked down!`, 'bad');
    case 'dq_ko':
      return say(`KNOCKOUT! ${name} ${many ? 'are' : 'is'} DISQUALIFIED!`, 'big');
    case 'dq_oob':
      return say(`OUT OF BOUNDS! ${name} ${many ? 'are' : 'is'} DISQUALIFIED!`, 'big');
    case 'finish': {
      const place = beat.after[who[0]]?.podiumPlace ?? 0;
      if (beat.detail === 'last') return say(`${name} takes ${ORDINAL[place]}!`, 'plain');
      return place === 1 ? say(`${name} WINS!`, 'big') : say(`${name} takes ${ORDINAL[place]}!`, 'good');
    }
    case 'dud':
      return say(flip.card.kind === 'star' ? `${name}: no star that way!` : `${name} is already out of the race!`);
    case 'fold':
      return say('Deck empty — the track folds forward!', 'big');
    case 'reshuffle':
      return say(`Reshuffling! ${beat.detail ?? 3} cards burned… GO!`, 'big');
    case 'sidebet_yes':
      return say('SIDE BET HIT: YES!', 'big');
  }
}
