import { useEffect, useMemo, useRef, useState } from 'react';
import { catchUp, goesOn, keep, kept, stepOn, useLeaving, type Place } from '../../hub/resume';
import { useSteps } from '../../hub/useSteps';
import { FINISH, MASCOT_IDS, slipsPerPlayer } from './data';
import { isRacing } from './race';
import type { Beat, DerbyState, FlipRecord, MascotId, RaceCard, RaceFacts, Runners } from './types';

/*
 * The engine settles a flip at once. Every screen then plays it back at the same pace, so nobody
 * sees the result before the card has turned over and the mascots have run, one space at a time.
 */

export type Stage = 'rise' | 'hold' | 'turn' | 'read' | 'act' | 'settle';

export interface Step {
  stage: Stage;
  ms: number;
  /** The board while this step shows. */
  runners: Runners;
  beat: Beat | null;
  /** Counts the hops of this flip, for the run cycle and the rising notes. */
  hop: number;
}

export interface Pace {
  rise: number;
  hold: number;
  /** Extra waiting before the card turns when somebody is close to the line. */
  tense: number;
  turn: number;
  read: number;
  /** Extra time to read a card somebody sneaked in. */
  secret: number;
  hop: number;
  /** The Wave: all of them move, one after another. */
  wave: number;
  /** The last steps before the line. */
  lastHops: number;
  fall: number;
  stand: number;
  spin: number;
  swap: number;
  photo: number;
  /** Winning the race. */
  win: number;
  /** Coming in after the winner. */
  finish: number;
  notice: number;
  settle: number;
}

/** The normal pace: long enough to wonder, and to see where everyone ends up. */
export const SHOW_PACE: Pace = {
  rise: 550, hold: 800, tense: 700, turn: 800, read: 1350, secret: 900, hop: 440, wave: 2300, lastHops: 700, fall: 950, stand: 800,
  spin: 1000, swap: 1500, photo: 2200, win: 4200, finish: 2600, notice: 2400, settle: 650,
};

/** For tables that ask for it in the menu. Mascots still visit every space. */
export const BRISK_PACE: Pace = {
  rise: 300, hold: 250, tense: 250, turn: 450, read: 850, secret: 450, hop: 300, wave: 1400, lastHops: 420, fall: 600, stand: 500,
  spin: 650, swap: 950, photo: 1400, win: 2400, finish: 1500, notice: 1600, settle: 350,
};

function beatTime(beat: Beat, pace: Pace, wave: boolean): number {
  switch (beat.kind) {
    case 'hop': {
      if (wave) return pace.wave;
      const front = Math.max(...beat.who.map((id) => beat.after[id]!.space));
      return front >= FINISH - 1 ? pace.lastHops : pace.hop;
    }
    case 'flop': return pace.stand;
    case 'fall':
    case 'bonk': return pace.fall;
    case 'rise':
    case 'recover': return pace.stand;
    case 'spin': return pace.spin;
    case 'swap': return pace.swap;
    case 'photo': return pace.photo;
    case 'finish': return beat.after[beat.who[0]]?.place === 1 ? pace.win : pace.finish;
    // There is a reason to read.
    case 'dud':
    case 'overtime':
    case 'judges': return pace.notice;
  }
}

export const isTense = (runners: Runners) =>
  Object.values(runners).some((r) => isRacing(r) && r.space >= FINISH - 3);

/** Everything one flip shows, in order. `held`: the card is already up in the air, after a drumroll. */
export function planFlip(flip: FlipRecord, pace: Pace, held = false): Step[] {
  let runners = flip.before;
  let hop = 0;
  const still = (stage: Stage, ms: number): Step => ({ stage, ms, runners, beat: null, hop: 0 });
  const steps = [
    ...(held ? [still('hold', 320)] : [still('rise', pace.rise), still('hold', pace.hold + (isTense(runners) ? pace.tense : 0))]),
    still('turn', pace.turn),
    still('read', pace.read + (flip.card.by ? pace.secret : 0)),
  ];
  for (const beat of flip.beats) {
    runners = { ...runners, ...beat.after };
    if (beat.kind === 'hop' || beat.kind === 'flop') hop += 1;
    steps.push({ stage: 'act', ms: beatTime(beat, pace, flip.card.move === 'wave'), runners, beat, hop });
  }
  // The board keeps the full count up until the next flip.
  steps.push({ ...still('settle', pace.settle), hop });
  return steps;
}

export interface RaceView {
  runners: Runners;
  flip: FlipRecord | null;
  stage: Stage | 'idle';
  step: Step | null;
  /** A flip is still playing: nobody flips the next card yet, and no result shows anywhere. */
  busy: boolean;
  /** The newest flip this screen has shown to the end. */
  seenSeq: number;
}

interface Playing {
  flip: FlipRecord;
  steps: Step[];
  at: number;
  since: number;
}

/** Where this tab was when it went out of sight, in case the page is reloaded. */
const PLACE = 'bgh.derby.flip';
const NO_MATCH = -1;

/**
 * Plays flips on this screen. `onStep` runs once per step, for sound and buzzes. `hold`: this device's own flip
 * has not reached the others yet, and it must not see the result before they do.
 */
export function useRacePlayback(
  state: DerbyState | null, pace: Pace, onStep?: (step: Step, flip: FlipRecord) => void, wasHeld?: () => boolean, hold = false
): RaceView | null {
  const [seen, setSeen] = useState({ seed: NO_MATCH, seq: 0 });
  const [playing, setPlaying] = useState<Playing | null>(null);
  // What this page was playing when it was reloaded. Good for that one flip only.
  const [place, setPlace] = useState(() => kept(PLACE));
  const latest = useRef({ onStep, wasHeld });
  latest.current = { onStep, wasHeld };
  useLeaving(() => {
    if (seen.seed === NO_MATCH) return;
    const moment = playing && { at: playing.at, since: playing.since };
    keep(PLACE, { seed: seen.seed, id: playing?.flip.seq ?? seen.seq + 1, moment, left: Date.now() } satisfies Place);
  });

  // A new match, or a screen that has just opened one: start from the board as it is.
  const fresh = Boolean(state) && seen.seed !== state!.seed;
  if (fresh) {
    const back = seen.seed === NO_MATCH && goesOn(place, state!.seed, state!.recent.map((f) => f.seq), Date.now()) ? place : null;
    setSeen({ seed: state!.seed, seq: back ? back.id - 1 : state!.flipSeq });
    if (place && !back) setPlace(null);
    if (playing) setPlaying(null);
  }

  // A phone that was asleep skips to the newest flip instead of replaying what it missed.
  const waiting = !fresh && state && state.flipSeq > seen.seq ? state.recent[state.recent.length - 1] ?? null : null;
  const stale = Boolean(playing && state && !state.recent.some((f) => f.seq === playing.flip.seq));

  useEffect(() => {
    if (stale) {
      setPlaying(null);
      return;
    }
    if (hold) {
      if (playing) setPlaying(null);
      return;
    }
    if (!playing && waiting) {
      const steps = planFlip(waiting, pace, latest.current.wasHeld?.());
      const now = Date.now();
      const back = place?.id === waiting.seq ? place.moment : null;
      setPlaying({ flip: waiting, steps, ...(back ? catchUp(steps, back, now) : { at: 0, since: now }) });
    }
    // A flip whose race is already over and gone has nothing left to show.
    if (!playing && !waiting && state && state.flipSeq > seen.seq) setSeen({ seed: state.seed, seq: state.flipSeq });
  }, [playing, waiting, stale, state, seen.seq, pace, hold, place]);

  useEffect(() => {
    if (!playing) return;
    const step = playing.steps[playing.at];
    latest.current.onStep?.(step, playing.flip);
    const timer = window.setTimeout(() => {
      const next = stepOn([...playing.steps, { ms: 0 }], playing, Date.now());
      if (next.at < playing.steps.length) setPlaying({ ...playing, ...next });
      else {
        setPlace(null);
        setSeen((s) => ({ ...s, seq: playing.flip.seq }));
        setPlaying(null);
      }
    }, playing.since + step.ms - Date.now());
    return () => window.clearTimeout(timer);
  }, [playing]);

  return useMemo(() => {
    if (!state) return null;
    if (playing && !stale) {
      const step = playing.steps[playing.at];
      return { runners: step.runners, flip: playing.flip, stage: step.stage, step, busy: true, seenSeq: seen.seq };
    }
    if (waiting) return { runners: waiting.before, flip: waiting, stage: latest.current.wasHeld?.() ? 'hold' : 'rise', step: null, busy: true, seenSeq: seen.seq };
    return { runners: state.runners, flip: null, stage: 'idle', step: null, busy: false, seenSeq: state.flipSeq };
  }, [state, playing, stale, waiting, seen.seq]);
}

/** The race as this screen last left it, between two flips. The state knows how a flip ends before it has played. */
export interface Board {
  race: string;
  /** The newest flip it includes. */
  seq: number;
  runners: Runners;
  facts: RaceFacts;
  flips: number;
  /** Cards that have come up. */
  used: readonly RaceCard[];
}

/** `flip`: the one that is playing. `last`: what this screen has shown. `saved`: the same from before a reload. */
export function quietBoard(state: DerbyState, flip: FlipRecord | null, last: Board | null, saved: Board | null): Board {
  const race = `${state.seed}-${state.race}`;
  const now: Board = { race, seq: state.flipSeq, runners: state.runners, facts: state.facts, flips: state.flipsThisRace, used: state.flipped };
  if (!flip) return now;
  return [last, saved].find((b) => b?.race === race && b.seq < flip.seq)
    ?? { ...now, seq: flip.seq - 1, runners: flip.before, flips: now.flips - 1, used: now.used.filter((c) => c.id !== flip.card.id) };
}

const BOARD = 'bgh.derby.board';
export function useQuietBoard(state: DerbyState | null, view: RaceView | null): Board | null {
  const last = useRef<Board | null>(null);
  const [before] = useState(() => kept<Board>(BOARD));
  useLeaving(() => keep(BOARD, last.current));
  if (state) last.current = quietBoard(state, view?.busy ? view.flip : null, last.current, before);
  return state ? last.current : null;
}

/** Cards that have come up, as far as this screen has shown them: up to the last quiet moment, plus the card on show. */
export const usedCards = (view: RaceView | null, board: Board | null): readonly RaceCard[] =>
  !view || !board ? [] : view.busy && view.flip && !isFaceDown(view) ? [...board.used, view.flip.card] : board.used;

/** Before the first bet: what is at stake, who is running, and what the papers say. */
export type OpeningBeat = 'final' | 'mascots' | 'news';
const OPENING_MS: Record<OpeningBeat, number> = { final: 3600, mascots: 7500, news: 6500 };

const openingPlan = (state: DerbyState): readonly OpeningBeat[] => [
  ...(state.race === state.totalRaces && state.totalRaces > 1 ? ['final' as const] : []),
  ...(state.race === 1 ? ['mascots' as const] : []),
  'news',
];

/** These beats one after the other, and then nothing for as long as it takes. */
const timed = <B,>(beats: readonly B[], ms: (beat: B) => number) => [...beats.map((beat) => ({ ms: ms(beat) })), { ms: 0 }];

/** The part of the opening every screen shows now. It is over as soon as somebody bets, whatever is still to come. */
export function useOpening(state: DerbyState | null): [opening: OpeningBeat | null, skip: () => void] {
  const key = state?.phase === 'betting' && state.draft.length === state.players.length * slipsPerPlayer(state.players.length) ? `${state.seed}-${state.race}` : null;
  const beats = key ? openingPlan(state!) : [];
  const [at, jump] = useSteps('bgh.derby.opening', key, timed(beats, (beat) => OPENING_MS[beat] * (state!.brisk ? 0.6 : 1)));
  return [beats[at] ?? null, () => jump(beats.length)];
}

/** The last bet stays on the screen for a moment before the envelopes come out. */
const CLOSING_MS = 2300;
export function useClosing(state: DerbyState | null): boolean {
  const race = state ? `${state.seed}-${state.race}` : null;
  const [open, setOpen] = useState<string | null>(null);
  const betting = state?.phase === 'betting';
  if (betting && open !== race) setOpen(race);
  const closing = Boolean(race) && !betting && open === race && state?.phase === 'fixing';
  useEffect(() => {
    if (!closing) return;
    const timer = window.setTimeout(() => setOpen(null), CLOSING_MS);
    return () => window.clearTimeout(timer);
  }, [closing]);
  return closing;
}

/** Before the first flip: which race this is, then the mascots walk on one at a time, then they are off. */
export type LineupBeat = 'title' | MascotId | 'go';
const LINEUP: readonly LineupBeat[] = ['title', ...MASCOT_IDS, 'go'];

function lineupWait(beat: LineupBeat, state: DerbyState): number {
  const final = state.race === state.totalRaces && state.totalRaces > 1;
  const ms = beat === 'title' ? (final ? 3400 : 2000) : beat === 'go' ? 1700 : 1400;
  return state.brisk ? ms * 0.55 : ms;
}

/** The part of the line-up every screen shows now, or null once somebody may flip. */
export function useLineup(state: DerbyState | null): [lineup: LineupBeat | null, start: () => void] {
  const key = state?.phase === 'racing' && state.flipsThisRace === 0 ? `${state.seed}-${state.race}` : null;
  const [at, jump] = useSteps('bgh.derby.lineup', key, key ? timed(LINEUP, (beat) => lineupWait(beat, state!)) : []);
  return [key ? LINEUP[at] ?? null : null, () => jump(LINEUP.length)];
}

/** Mascots that have walked on by now: all of them once the line-up is over. */
export const walkedOn = (lineup: LineupBeat | null): readonly MascotId[] =>
  lineup === null || lineup === 'go' ? MASCOT_IDS : lineup === 'title' ? [] : MASCOT_IDS.slice(0, MASCOT_IDS.indexOf(lineup) + 1);

/** The card of this flip is still face down on this screen. */
export const isFaceDown = (view: RaceView) => view.busy && (view.stage === 'rise' || view.stage === 'hold' || view.stage === 'turn');
