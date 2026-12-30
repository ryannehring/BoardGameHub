import { useEffect, useMemo, useRef, useState } from 'react';
import { catchUp, goesOn, keep, kept, stepOn, useLeaving, type Place } from '../../hub/resume';
import { useSteps } from '../../hub/useSteps';
import { BEFORE_FINISH_COL, ticketsPerPlayer } from './data';
import type { Beat, DerbyState, FlipRecord, RaceCard, RaceFacts, Runners } from './types';

/*
 * Step-by-step playback shared by TV and phones so every card reveal, hop, swerve,
 * collision, DQ, mat fold, and side-bet flip plays visibly with zero teleporting.
 */

export type Stage = 'rise' | 'hold' | 'turn' | 'read' | 'act' | 'settle';

export interface Step {
  stage: Stage;
  ms: number;
  runners: Runners;
  backEdge: number;
  foldLevel: number;
  sideBetYes: boolean;
  beat: Beat | null;
  hop: number;
}

export interface Pace {
  rise: number;
  hold: number;
  turn: number;
  read: number;
  move: number;
  lastMove: number;
  crawl: number;
  swerve: number;
  fall: number;
  recover: number;
  turnAround: number;
  collide: number;
  dq: number;
  win: number;
  finish: number;
  fold: number;
  reshuffle: number;
  sidebet: number;
  dud: number;
  settle: number;
}

export const SHOW_PACE: Pace = {
  rise: 460,
  hold: 540,
  turn: 640,
  read: 1150,
  move: 420,
  lastMove: 650,
  crawl: 640,
  swerve: 680,
  fall: 850,
  recover: 700,
  turnAround: 760,
  collide: 950,
  dq: 1850,
  win: 3200,
  finish: 1900,
  fold: 1800,
  reshuffle: 1900,
  sidebet: 1700,
  dud: 1300,
  settle: 520,
};

export const BRISK_PACE: Pace = {
  rise: 260,
  hold: 240,
  turn: 380,
  read: 720,
  move: 280,
  lastMove: 420,
  crawl: 420,
  swerve: 440,
  fall: 540,
  recover: 440,
  turnAround: 460,
  collide: 620,
  dq: 1100,
  win: 2000,
  finish: 1150,
  fold: 1100,
  reshuffle: 1100,
  sidebet: 1100,
  dud: 800,
  settle: 320,
};

function beatTime(beat: Beat, pace: Pace): number {
  switch (beat.kind) {
    case 'move': {
      const front = Math.max(...beat.who.map((id) => beat.after[id]?.col ?? 0), 0);
      return front >= BEFORE_FINISH_COL ? pace.lastMove : pace.move;
    }
    case 'crawl':
      return pace.crawl;
    case 'swerve':
      return pace.swerve;
    case 'fall':
      return pace.fall;
    case 'recover':
      return pace.recover;
    case 'turn':
      return pace.turnAround;
    case 'collide':
      return pace.collide;
    case 'dq_ko':
    case 'dq_oob':
      return pace.dq;
    case 'finish':
      if (beat.detail === 'last') return pace.finish;
      return beat.after[beat.who[0]]?.podiumPlace === 1 ? pace.win : pace.finish;
    case 'fold':
      return pace.fold;
    case 'reshuffle':
      return pace.reshuffle;
    case 'sidebet_yes':
      return pace.sidebet;
    case 'dud':
      return pace.dud;
  }
}

export function planFlip(flip: FlipRecord, pace: Pace, held = false): Step[] {
  let runners = flip.before;
  let backEdge = flip.beforeBackEdge;
  let foldLevel = flip.beforeFoldLevel;
  let sideBetYes = false;
  let hop = 0;

  const still = (stage: Stage, ms: number): Step => ({
    stage, ms, runners, backEdge, foldLevel, sideBetYes, beat: null, hop: 0,
  });

  const steps: Step[] = [
    ...(held ? [still('hold', 260)] : [still('rise', pace.rise), still('hold', pace.hold)]),
    still('turn', pace.turn),
    still('read', pace.read),
  ];

  for (const beat of flip.beats) {
    runners = { ...runners, ...beat.after };
    if (beat.kind === 'fold' && beat.backEdge !== undefined) {
      backEdge = beat.backEdge;
      foldLevel += 1;
    }
    if (beat.kind === 'sidebet_yes') sideBetYes = true;
    if (beat.kind === 'move' || beat.kind === 'crawl') hop += 1;
    steps.push({ stage: 'act', ms: beatTime(beat, pace), runners, backEdge, foldLevel, sideBetYes, beat, hop });
  }

  steps.push({ ...still('settle', pace.settle), hop });
  return steps;
}

export interface RaceView {
  runners: Runners;
  backEdge: number;
  foldLevel: number;
  sideBetYes: boolean;
  flip: FlipRecord | null;
  stage: Stage | 'idle';
  step: Step | null;
  busy: boolean;
  seenSeq: number;
}

interface Playing {
  flip: FlipRecord;
  steps: Step[];
  at: number;
  since: number;
}

const PLACE = 'bgh.derby.flip';
const NO_MATCH = -1;

export function useRacePlayback(
  state: DerbyState | null,
  pace: Pace,
  onStep?: (step: Step, flip: FlipRecord) => void,
  wasHeld?: () => boolean,
  hold = false
): RaceView | null {
  const [seen, setSeen] = useState({ seed: NO_MATCH, seq: 0 });
  const [playing, setPlaying] = useState<Playing | null>(null);
  const [place, setPlace] = useState(() => kept(PLACE));
  const latest = useRef({ onStep, wasHeld });
  latest.current = { onStep, wasHeld };

  useLeaving(() => {
    if (seen.seed === NO_MATCH) return;
    const moment = playing && { at: playing.at, since: playing.since };
    keep(PLACE, { seed: seen.seed, id: playing?.flip.seq ?? seen.seq + 1, moment, left: Date.now() } satisfies Place);
  });

  const fresh = Boolean(state) && seen.seed !== state!.seed;
  if (fresh) {
    const back =
      seen.seed === NO_MATCH && goesOn(place, state!.seed, state!.recent.map((f) => f.seq), Date.now())
        ? place
        : null;
    setSeen({ seed: state!.seed, seq: back ? back.id - 1 : state!.flipSeq });
    if (place && !back) setPlace(null);
    if (playing) setPlaying(null);
  }

  const waiting =
    !fresh && state && state.flipSeq > seen.seq
      ? state.recent[state.recent.length - 1] ?? null
      : null;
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
    if (!playing && !waiting && state && state.flipSeq > seen.seq) {
      setSeen({ seed: state.seed, seq: state.flipSeq });
    }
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
      return {
        runners: step.runners,
        backEdge: step.backEdge,
        foldLevel: step.foldLevel,
        sideBetYes: step.sideBetYes || (state.facts.sideBetYes && !playing.flip.beats.some((b) => b.kind === 'sidebet_yes')),
        flip: playing.flip,
        stage: step.stage,
        step,
        busy: true,
        seenSeq: seen.seq,
      };
    }
    if (waiting) {
      return {
        runners: waiting.before,
        backEdge: waiting.beforeBackEdge,
        foldLevel: waiting.beforeFoldLevel,
        sideBetYes: state.facts.sideBetYes && !waiting.beats.some((b) => b.kind === 'sidebet_yes'),
        flip: waiting,
        stage: latest.current.wasHeld?.() ? 'hold' : 'rise',
        step: null,
        busy: true,
        seenSeq: seen.seq,
      };
    }
    return {
      runners: state.runners,
      backEdge: state.facts.backEdge,
      foldLevel: state.facts.foldLevel,
      sideBetYes: state.facts.sideBetYes,
      flip: null,
      stage: 'idle',
      step: null,
      busy: false,
      seenSeq: state.flipSeq,
    };
  }, [state, playing, stale, waiting, seen.seq]);
}

export interface Board {
  race: string;
  seq: number;
  runners: Runners;
  facts: RaceFacts;
  flips: number;
  used: readonly RaceCard[];
}

export function quietBoard(state: DerbyState, flip: FlipRecord | null, last: Board | null, saved: Board | null): Board {
  const race = `${state.seed}-${state.race}`;
  const now: Board = {
    race,
    seq: state.flipSeq,
    runners: state.runners,
    facts: state.facts,
    flips: state.flipsThisRace,
    used: state.flipped,
  };
  if (!flip) return now;
  return (
    [last, saved].find((b) => b?.race === race && b.seq < flip.seq) ?? {
      ...now,
      seq: flip.seq - 1,
      runners: flip.before,
      flips: now.flips - 1,
      used: now.used.filter((c) => c.id !== flip.card.id),
    }
  );
}

const BOARD = 'bgh.derby.board';
export function useQuietBoard(state: DerbyState | null, view: RaceView | null): Board | null {
  const last = useRef<Board | null>(null);
  const [before] = useState(() => kept<Board>(BOARD));
  useLeaving(() => keep(BOARD, last.current));
  if (state) last.current = quietBoard(state, view?.busy ? view.flip : null, last.current, before);
  return state ? last.current : null;
}

export const usedCards = (view: RaceView | null, board: Board | null): readonly RaceCard[] =>
  !view || !board ? [] : view.busy && view.flip && !isFaceDown(view) ? [...board.used, view.flip.card] : board.used;

export type OpeningBeat = 'final' | 'mascots' | 'sidebet';
const OPENING_MS: Record<OpeningBeat, number> = { final: 3200, mascots: 6200, sidebet: 4600 };

const openingPlan = (state: DerbyState): readonly OpeningBeat[] => [
  ...(state.race === state.totalRaces && state.totalRaces > 1 ? ['final' as const] : []),
  ...(state.race === 1 ? ['mascots' as const] : []),
  'sidebet',
];

const timed = <B,>(beats: readonly B[], ms: (beat: B) => number) => [
  ...beats.map((beat) => ({ ms: ms(beat) })),
  { ms: 0 },
];

export function useOpening(state: DerbyState | null): [opening: OpeningBeat | null, skip: () => void] {
  const freshDraft = state?.partyMode
    ? state.players.every((p) => !p.ready)
    : state ? state.draft.length === state.players.length * ticketsPerPlayer(state.players.length) : false;
  const key = state?.phase === 'betting' && freshDraft ? `${state.seed}-${state.race}` : null;
  const beats = key ? openingPlan(state!) : [];
  const [at, jump] = useSteps('bgh.derby.opening', key, timed(beats, (beat) => OPENING_MS[beat] * (state!.brisk ? 0.6 : 1)));
  return [beats[at] ?? null, () => jump(beats.length)];
}

const CLOSING_MS = 1800;
export function useClosing(state: DerbyState | null): boolean {
  const race = state ? `${state.seed}-${state.race}` : null;
  const [open, setOpen] = useState<string | null>(null);
  const betting = state?.phase === 'betting';
  if (betting && open !== race) setOpen(race);
  const closing = Boolean(race) && !betting && open === race && (state?.phase === 'fixing' || state?.phase === 'doubling');
  useEffect(() => {
    if (!closing) return;
    const timer = window.setTimeout(() => setOpen(null), CLOSING_MS);
    return () => window.clearTimeout(timer);
  }, [closing]);
  return closing;
}

/** Iconic Hot Streak race start: 3, 2, 1… GO! (3 burned cards). */
export type LineupBeat = 'title' | 'burn3' | 'burn2' | 'burn1' | 'go';
const LINEUP: readonly LineupBeat[] = ['title', 'burn3', 'burn2', 'burn1', 'go'];

function lineupWait(beat: LineupBeat, state: DerbyState): number {
  const final = state.race === state.totalRaces && state.totalRaces > 1;
  const ms = beat === 'title' ? (final ? 2600 : 1600) : beat === 'go' ? 1400 : 850;
  return state.brisk ? ms * 0.55 : ms;
}

export function useLineup(state: DerbyState | null): [lineup: LineupBeat | null, start: () => void] {
  const key = state?.phase === 'racing' && state.flipsThisRace === 0 ? `${state.seed}-${state.race}` : null;
  const [at, jump] = useSteps('bgh.derby.lineup', key, key ? timed(LINEUP, (beat) => lineupWait(beat, state!)) : []);
  return [key ? LINEUP[at] ?? null : null, () => jump(LINEUP.length)];
}

export const isFaceDown = (view: RaceView) =>
  view.busy && (view.stage === 'rise' || view.stage === 'hold' || view.stage === 'turn');
