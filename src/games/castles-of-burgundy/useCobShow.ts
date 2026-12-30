import { useEffect, useRef, useState } from 'react';
import { readingMs } from '../../hub/autoCloseCutscenes';
import { useMatchMemory } from '../../hub/partyCoach';
import { useSetupChoreography, type SetupChoreographyResult } from '../../hub/useSetupChoreography';
import { getPhaseLetter, isLastRound } from './cobEngine';
import { oldestScore, type ScoreStory } from './turnWords';
import type { CobGameState, GoodsTile } from './types';
import { COB_SETUP_WAVES, type DepotNumber } from './viewHelpers';

/** The white die is rolled, and the goods of this round fly to the depot with its number. */
export interface RoundAnimState {
  key: string;
  phaseLetter: string;
  roundInPhase: number;
  whiteDie: DepotNumber;
  good: GoodsTile | null;
  stage: 'rolling' | 'flying' | 'landed';
  flight?: { startX: number; startY: number; endX: number; endY: number; started: boolean };
}

/** The tile arrives first, and then its points are told. */
const STORY_AFTER_MS = 1500;
/** After this, the last die has landed. */
const DICE_ROLL_MS = 1900;
/** From here on it is a big moment. */
const BIG_STORY = 4;

export interface CobShow {
  setup: SetupChoreographyResult;
  roundAnim: RoundAnimState | null;
  flightOriginRef: React.RefObject<HTMLDivElement | null>;
  /** Names the round. */
  rollKey: string;
  /** The same while its dice are rolled, or null when they lie still: a reload and another tab do not roll them again. */
  diceKey: string | null;
  /** True until the dice of a new round lie still. Before that, nothing tells what they show. */
  rolling: boolean;
  /** The points of the last move, and whether they fill the screen. */
  story: (ScoreStory & { scene: boolean }) | null;
  peek: boolean;
  setPeek: (peek: boolean) => void;
  closeStory: () => void;
  /** Something is on that nobody should miss: computer players and other news wait. */
  busy: boolean;
}

/**
 * What a screen shows by itself: the table being laid out, the start of each round, and why somebody got points.
 * Everything is shown once, also after a reload.
 */
export function useCobShow(state: CobGameState, { handheld, cutscenes, mine }: {
  /** A phone beside a TV, which shows the big things. */
  handheld: boolean;
  cutscenes: boolean;
  /** Is it news for this screen when this player gets a few points? */
  mine: (playerId: string) => boolean;
}): CobShow {
  const seed = state.seed ?? 0;
  const rollKey = `${state.phaseIndex}-${state.roundInPhase}`;
  const untouched = rollKey === '0-1' && !state.gameOver && state.players.every((p) => p.dice.every((d) => !d.used) && p.storage.every((t) => !t));

  const [laidOut, setLaidOut] = useMatchMemory('bgh.cob.laidOut', seed, !untouched);
  const [showSetup] = useState(!laidOut && untouched && !handheld);
  const staged = useSetupChoreography({ matchKey: String(seed), waves: COB_SETUP_WAVES, enabled: showSetup, settleDurationMs: 560 });
  // It begins one frame late. That frame must not show the finished table.
  const [begun, setBegun] = useState(!showSetup);
  useEffect(() => setBegun(true), []);
  const setup: SetupChoreographyResult = begun ? staged : { ...staged, isAnimating: true, stepNumber: 1, progress: 0, currentLabel: COB_SETUP_WAVES[0].label, waveClass: (id) => (id === 'board' ? '' : 'hub-setup-hidden') };
  useEffect(() => { if (!laidOut && !setup.isAnimating) setLaidOut(true); }, [laidOut, setup.isAnimating]);

  // ---- The start of a round ----
  const [seenRound, setSeenRound] = useMatchMemory('bgh.cob.round', seed, untouched ? '' : rollKey);
  const [rolled, setRolled] = useState(seenRound);
  useEffect(() => {
    if (setup.isAnimating || rolled === rollKey) return;
    const timer = window.setTimeout(() => setRolled(rollKey), DICE_ROLL_MS);
    return () => window.clearTimeout(timer);
  }, [setup.isAnimating, rolled, rollKey]);
  const [roundAnim, setRoundAnim] = useState<RoundAnimState | null>(null);
  const flightOriginRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (state.gameOver || seenRound === rollKey || setup.isAnimating) return;
    if (!cutscenes || handheld) {
      setSeenRound(rollKey);
      return;
    }
    const depot = state.whiteDie;
    const good = state.lastRoundGood ?? state.depots[depot].goods.at(-1) ?? null;
    setRoundAnim({ key: rollKey, phaseLetter: getPhaseLetter(state), roundInPhase: state.roundInPhase, whiteDie: depot, good, stage: 'rolling' });
    const timers: number[] = [];
    const after = (ms: number, run: () => void) => timers.push(window.setTimeout(run, ms));
    const change = (next: (now: RoundAnimState) => RoundAnimState | null) => setRoundAnim((now) => now && now.key === rollKey ? next(now) : now);
    const finish = () => {
      change(() => null);
      setSeenRound(rollKey);
    };
    let frame = 0;
    after(860, () => {
      if (!good) {
        change((now) => ({ ...now, stage: 'landed' }));
        after(550, finish);
        return;
      }
      const from = flightOriginRef.current?.getBoundingClientRect();
      let to = document.querySelector(`[data-cob-depot-goods="${depot}"]`)?.getBoundingClientRect();
      // On a phone that shows something else, the goods land on the button that opens the depots.
      if (!to?.width) to = document.querySelector('[data-cob-flight-fallback]')?.getBoundingClientRect();
      const flight = {
        startX: from ? from.left + from.width / 2 : window.innerWidth / 2,
        startY: from ? from.top + from.height / 2 : 195,
        endX: to ? to.left + Math.min(to.width - 14, 28) : window.innerWidth / 2,
        endY: to ? to.top + to.height / 2 : 120,
      };
      change((now) => ({ ...now, stage: 'flying', flight: { ...flight, started: false } }));
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => change((now) => ({ ...now, flight: { ...flight, started: true } })));
      });
      after(660, () => {
        change((now) => ({ ...now, stage: 'landed' }));
        after(560, finish);
      });
    });
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      cancelAnimationFrame(frame);
      setRoundAnim(null);
    };
  }, [rollKey, state.gameOver, seenRound === rollKey, setup.isAnimating, cutscenes, handheld]);
  const opening = !state.gameOver && cutscenes && !handheld && seenRound !== rollKey;
  const starting = setup.isAnimating || (opening && roundAnim?.stage !== 'landed');

  // ---- Why somebody got points ----
  const newest = state.log[0]?.id ?? null;
  const [told, setTold] = useMatchMemory('bgh.cob.told', seed, newest);
  const [story, setStory] = useState<CobShow['story']>(null);
  const [peek, setPeek] = useState(false);
  const next = story || state.gameOver ? null : oldestScore(state, told);
  useEffect(() => {
    if (!next) return;
    const big = next.total >= BIG_STORY && cutscenes && !handheld;
    const timer = window.setTimeout(() => {
      setTold(next.lastId);
      if (big || mine(next.by)) setStory({ ...next, scene: big });
    }, STORY_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [next?.id, next?.lastId, next?.total, cutscenes, handheld]);
  const closeStory = () => {
    setStory(null);
    setPeek(false);
  };
  // The small one leaves by itself. The big one has its own clock.
  useEffect(() => {
    if (!story || story.scene) return;
    const timer = window.setTimeout(closeStory, 1600 + readingMs(story.parts.map((p) => `${p.points} ${p.why}`).join(' ')));
    return () => window.clearTimeout(timer);
  }, [story]);
  useEffect(() => { if (state.gameOver) closeStory(); }, [state.gameOver]);

  return {
    setup, roundAnim, flightOriginRef, rollKey, diceKey: setup.isAnimating || rolled === rollKey ? null : rollKey, rolling: setup.isAnimating || rolled !== rollKey,
    story, peek, setPeek, closeStory,
    busy: starting || Boolean(story?.scene && !peek),
  };
}

/** Which of the big moments this is, for the line across the table. */
export function useCobMoment(state: CobGameState): string {
  const seed = state.seed ?? 0;
  const atStart = state.phaseIndex === 0 && state.roundInPhase === 1;
  const [begun, setBegun] = useMatchMemory('bgh.cob.begun', seed, !atStart);
  useEffect(() => { if (!begun) setBegun(true); }, [begun]);
  if (isLastRound(state)) return 'last';
  return state.phaseIndex > 0 ? `phase-${state.phaseIndex}` : begun ? 'start' : 'setup';
}

/** Is the line of the hub's <Moment> on the screen now? It keeps that to itself, so this has the same clock. */
export function useLineOn(id: string, words: string, hold: boolean): boolean {
  const [seen, setSeen] = useState(id);
  const on = id !== seen && !hold;
  useEffect(() => {
    if (!on) return;
    const timer = window.setTimeout(() => setSeen(id), 900 + readingMs(words));
    return () => window.clearTimeout(timer);
  }, [on, id, words]);
  return on;
}
