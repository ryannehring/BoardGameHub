import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { MagicalAthleteState, MoveLeg } from './types';

/**
 * Racer hop animation. The engine moves racers instantly; the board replays each move one space
 * at a time, in sequence, with a short pause between movements so chain reactions are easy to follow.
 * Pure helpers below, then the hook that drives the board.
 */

/** Where each travelling racer is drawn right now. Racers not listed sit on their real space. */
export interface HopFrame {
  /** instanceId → space the racer is drawn on at this moment. */
  at: Record<string, number>;
  /** instanceId → running hop count; changes on every space so the bounce restarts. */
  hop: Record<string, number>;
  /** instanceId → Whirl space it is riding the tube from, on its way to `at`. */
  tube: Record<string, number>;
  /** Racer currently moving (or next up in the sequence), so the phone camera follows it. */
  activeId?: string | null;
  /** How long one hop takes, in ms, including the short stop on the space. */
  stepMs: number;
  tubeMs: number;
}

/** One beat of a replayed move: a racer hops, rests on a Whirl, rides a tube, or pauses between moves. */
export type HopStep =
  | { instanceId: string; space: number; kind: 'hop' | 'rest' | 'tube' }
  | { kind: 'pause' };

/** The spaces a racer lands on, in order, going from `from` to `to` (`from` itself excluded). */
export function hopPath(from: number, to: number): number[] {
  if (from === to) return [];
  const dir = to > from ? 1 : -1;
  const path: number[] = [];
  for (let space = from + dir; space !== to + dir; space += dir) path.push(space);
  return path;
}

/** One hop per space: a normal roll touches down on every space; long moves speed up to stay watchable. */
export function hopStepMs(longestPath: number, timing: RollTiming): number {
  if (longestPath <= 0) return 0;
  return Math.max(timing.minHopMs, Math.min(timing.hopMs, Math.round(timing.moveMs / longestPath)));
}

/** The part of a hop spent in the air, sliding to the next space. The rest is a short stop on it. */
export function hopTravelMs(stepMs: number): number {
  return Math.round(stepMs * 0.68);
}

/**
 * Sequential queue of beats left to replay: any steps still waiting (`pending`), then each new leg
 * in chronological order with a short `pause` between distinct movements. Anything the legs don't
 * explain for live racers is hopped along the track afterwards.
 * A racer that is out still walks the legs it took to where it went out (e.g. thrown out at the finish).
 */
export function planHops(
  drawn: ReadonlyMap<string, number>,
  racers: ReadonlyArray<{ instanceId: string; space: number; eliminated: boolean }>,
  legs: readonly MoveLeg[] = [],
  pending: readonly HopStep[] = []
): HopStep[] {
  const knownIds = new Set(racers.map((r) => r.instanceId));
  const cur = new Map<string, number>();
  for (const r of racers) {
    const at = drawn.get(r.instanceId);
    if (at !== undefined) cur.set(r.instanceId, at);
  }

  const steps: HopStep[] = [];
  let lastMoverId: string | null = null;
  for (const step of pending) {
    if (step.kind === 'pause') {
      if (steps.length > 0 && steps[steps.length - 1].kind !== 'pause') steps.push(step);
      continue;
    }
    if (!knownIds.has(step.instanceId) || !cur.has(step.instanceId)) continue;
    steps.push(step);
    cur.set(step.instanceId, step.space);
    lastMoverId = step.instanceId;
  }
  while (steps.length > 0 && steps[steps.length - 1].kind === 'pause') steps.pop();

  const insertPauseIfNeeded = (isTubeFollowup: boolean) => {
    if (steps.length > 0 && steps[steps.length - 1].kind !== 'pause' && !isTubeFollowup) {
      steps.push({ kind: 'pause' });
    }
  };

  const walkTo = (id: string, space: number) => {
    const from = cur.get(id);
    if (from === undefined || from === space) return;
    for (const next of hopPath(from, space)) steps.push({ instanceId: id, space: next, kind: 'hop' });
    cur.set(id, space);
  };

  for (const leg of legs) {
    if (!knownIds.has(leg.instanceId) || !cur.has(leg.instanceId)) continue;
    const at = cur.get(leg.instanceId)!;
    if (at === leg.from && leg.from === leg.to) continue;
    const isTubeFollowup = Boolean(leg.tube && lastMoverId === leg.instanceId && at === leg.from);
    insertPauseIfNeeded(isTubeFollowup);
    walkTo(leg.instanceId, leg.from);
    if (leg.tube) {
      // Stop on the Whirl first, so everyone sees where the racer landed.
      steps.push(
        { instanceId: leg.instanceId, space: leg.from, kind: 'rest' },
        { instanceId: leg.instanceId, space: leg.to, kind: 'tube' }
      );
      cur.set(leg.instanceId, leg.to);
    } else {
      walkTo(leg.instanceId, leg.to);
    }
    lastMoverId = leg.instanceId;
  }

  // Fallback for any live racer whose final space isn't accounted for by recorded legs.
  for (const r of racers) {
    if (r.eliminated) continue;
    const at = cur.get(r.instanceId);
    if (at === undefined || at === r.space) continue;
    insertPauseIfNeeded(false);
    walkTo(r.instanceId, r.space);
    lastMoverId = r.instanceId;
  }

  return steps;
}

export type RollSpeed = 'fast' | 'full' | 'off';

/** How long a roll and its move take on screen. The AI, cutscenes and action buttons wait for both. */
export interface RollTiming {
  /** The die tumbles, slowing down, before its number is revealed. */
  tumbleMs: number;
  /** From the roll to the first hop: the tumble plus a beat to read the number. */
  holdMs: number;
  /** One hop of a short move. */
  hopMs: number;
  /** Longest a whole move takes. Long moves hop faster to fit, down to `minHopMs`. */
  moveMs: number;
  minHopMs: number;
  /** The stop on a Whirl before the ride, and the ride itself. */
  restMs: number;
  tubeMs: number;
  /** Short beat between consecutive movements when more than one move happens on a turn. */
  betweenMs: number;
}

export const ROLL_TIMING: Record<'fast' | 'full', RollTiming> = {
  fast: { tumbleMs: 450, holdMs: 700, hopMs: 130, moveMs: 750, minHopMs: 45, restMs: 250, tubeMs: 800, betweenMs: 140 },
  full: { tumbleMs: 1400, holdMs: 2300, hopMs: 400, moveMs: 2600, minHopMs: 110, restMs: 500, tubeMs: 1300, betweenMs: 320 },
};

const LEAD_IN_MS = 40;

/** Wait before the first hop: never before the latest roll has landed and been seen. */
export function hopLeadInMs(now: number, rollReadyAt: number, midHop: boolean, stepMs: number): number {
  return Math.max(midHop ? stepMs : LEAD_IN_MS, rollReadyAt - now);
}

const RACE_PHASES = new Set<MagicalAthleteState['phase']>(['pre_race', 'racing', 'race_summary', 'game_over']);

/** First racer that will move in `queue`, if any. */
function nextMoverId(queue: readonly HopStep[]): string | null {
  for (const step of queue) {
    if (step.kind !== 'pause') return step.instanceId;
  }
  return null;
}

/**
 * Replays racer moves space by space, in sequence with a short pause between distinct movements.
 * Returns the current frame (null when nothing is moving), `busy`, and the last drawn space per racer.
 * Disabled (or a new race / a fresh game) → racers are simply drawn where they are.
 *
 * Moves wait until `timing.holdMs` after the latest roll (tumble + pause): die first, then the move.
 * That holds even if the state arrives again meanwhile (LAN echo) or the player confirms early.
 */
export function useRacerHops(
  state: MagicalAthleteState | null,
  enabled: boolean,
  timing: RollTiming
): { frame: HopFrame | null; busy: boolean; /** The space each racer was last drawn on. */ drawn: ReadonlyMap<string, number> } {
  const [frame, setFrame] = useState<HopFrame | null>(null);
  const drawnRef = useRef<Map<string, number>>(new Map());
  const hopCountRef = useRef<Record<string, number>>({});
  const raceKeyRef = useRef<string | null>(null);
  const rollKeyRef = useRef<string | null>(null);
  const rollReadyAtRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const pendingRef = useRef<HopStep[]>([]);
  const seenLegRef = useRef(0);
  const activeIdRef = useRef<string | null>(null);
  const runRef = useRef<{ id: string | null; stepMs: number }>({ id: null, stepMs: timing.hopMs });
  const rideRef = useRef<{ tube: Record<string, number>; until: number }>({ tube: {}, until: 0 });

  const racers = state?.activeRacers;
  const trail = state?.moveTrail;
  // The Season Finale restarts the same race from the second corner: draw that as a new race
  // (racers appear there) rather than hopping everyone backwards.
  const raceKey =
    state && RACE_PHASES.has(state.phase)
      ? `${state.seed}:${state.raceNumber}:${state.trackId}:${state.seasonFinale?.stage === 'running' ? 'finale' : 'main'}`
      : null;
  const rollKey = state?.lastDie ? `${state.seed}:${state.lastDie.seq}` : null;

  // Layout effect: the racer must never flash on its new space before the hop starts.
  useLayoutEffect(() => {
    const running = timerRef.current !== null;
    const freshRoll = rollKey !== null && rollKey !== rollKeyRef.current;
    rollKeyRef.current = rollKey;
    if (freshRoll) rollReadyAtRef.current = performance.now() + timing.holdMs;
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const lastLeg = trail?.[trail.length - 1]?.id ?? 0;
    const legs = (trail ?? []).filter((leg) => leg.id > seenLegRef.current);
    seenLegRef.current = lastLeg;
    if (!racers || !raceKey || !enabled || raceKey !== raceKeyRef.current) {
      raceKeyRef.current = raceKey;
      pendingRef.current = [];
      activeIdRef.current = null;
      runRef.current = { id: null, stepMs: timing.hopMs };
      rideRef.current = { tube: {}, until: 0 };
      drawnRef.current = new Map((racers ?? []).filter((r) => !r.eliminated).map((r) => [r.instanceId, r.space]));
      setFrame(null);
      return;
    }

    const queue = planHops(drawnRef.current, racers, legs, pendingRef.current);
    pendingRef.current = queue;
    const finishingPrev = running ? activeIdRef.current : null;
    const underWay = new Set<string>();
    for (const step of queue) {
      if (step.kind !== 'pause') underWay.add(step.instanceId);
    }
    if (finishingPrev) underWay.add(finishingPrev);

    // Racers that just joined are drawn where they are; eliminated ones drop out after their last steps.
    const next = new Map<string, number>();
    const liveSpace = new Map<string, number>();
    for (const r of racers) {
      if (!r.eliminated || underWay.has(r.instanceId)) {
        next.set(r.instanceId, drawnRef.current.get(r.instanceId) ?? r.space);
        if (!r.eliminated) liveSpace.set(r.instanceId, r.space);
      }
    }
    drawnRef.current = next;

    const finishingId = finishingPrev && next.has(finishingPrev) ? finishingPrev : null;
    if (queue.length === 0 && !finishingId) {
      activeIdRef.current = null;
      runRef.current = { id: null, stepMs: timing.hopMs };
      setFrame(null);
      return;
    }

    const emit = (
      currentId: string | null,
      bouncingId: string | null,
      tube: Record<string, number> = {},
      stepMs = runRef.current.stepMs
    ) => {
      const ids = new Set<string>();
      if (currentId && next.has(currentId)) ids.add(currentId);
      for (const step of queue) {
        if (step.kind !== 'pause' && next.has(step.instanceId)) ids.add(step.instanceId);
      }
      for (const [id, sp] of liveSpace) {
        if (drawnRef.current.get(id) !== sp) ids.add(id);
      }
      const at: Record<string, number> = {};
      const hop: Record<string, number> = {};
      for (const id of ids) {
        at[id] = drawnRef.current.get(id)!;
        hop[id] = id === bouncingId ? hopCountRef.current[id] ?? 0 : 0; // 0 = standing still
      }
      const focusId = currentId ?? nextMoverId(queue);
      setFrame({ at, hop, tube, activeId: focusId, stepMs, tubeMs: timing.tubeMs });
    };

    const tick = () => {
      const step = queue.shift();
      if (!step) {
        // Every racer has landed and its last hop has played out.
        timerRef.current = null;
        pendingRef.current = [];
        activeIdRef.current = null;
        runRef.current = { id: null, stepMs: timing.hopMs };
        rideRef.current = { tube: {}, until: 0 };
        setFrame(null);
        return;
      }
      if (step.kind === 'pause') {
        activeIdRef.current = null;
        runRef.current = { id: null, stepMs: timing.hopMs };
        rideRef.current = { tube: {}, until: 0 };
        emit(null, null, {}, timing.hopMs);
        timerRef.current = window.setTimeout(tick, timing.betweenMs);
        return;
      }

      const id = step.instanceId;
      activeIdRef.current = id;
      const tube: Record<string, number> = {};
      let wait = 0;

      if (step.kind === 'hop') {
        if (runRef.current.id !== id) {
          let count = 1;
          while (queue[count - 1]?.kind === 'hop' && (queue[count - 1] as { instanceId?: string }).instanceId === id) {
            count += 1;
          }
          runRef.current = { id, stepMs: hopStepMs(count, timing) };
        }
        hopCountRef.current[id] = (hopCountRef.current[id] ?? 0) + 1;
        drawnRef.current.set(id, step.space);
        wait = runRef.current.stepMs;
      } else if (step.kind === 'rest') {
        runRef.current = { id: null, stepMs: timing.hopMs };
        drawnRef.current.set(id, step.space);
        wait = timing.restMs;
      } else {
        // tube ride
        runRef.current = { id: null, stepMs: timing.hopMs };
        tube[id] = drawnRef.current.get(id)!;
        drawnRef.current.set(id, step.space);
        wait = timing.tubeMs;
      }

      rideRef.current = { tube, until: Object.keys(tube).length > 0 ? performance.now() + wait : 0 };
      emit(id, step.kind === 'hop' ? id : null, tube, runRef.current.stepMs);
      timerRef.current = window.setTimeout(tick, wait);
    };

    // A new state mid-ride (a LAN echo) must not cut the ride short.
    const rideLeft = running ? rideRef.current.until - performance.now() : 0;
    // Draw the travellers on their starting space first, so the first hop animates from there.
    if (rideLeft > 0) emit(finishingId, null, rideRef.current.tube, runRef.current.stepMs);
    else emit(finishingId, null, {}, runRef.current.stepMs);
    const leadIn = hopLeadInMs(performance.now(), rollReadyAtRef.current, running, runRef.current.stepMs);
    timerRef.current = window.setTimeout(tick, Math.max(leadIn, rideLeft));
  }, [racers, trail, raceKey, rollKey, enabled, timing]);

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = null;
    },
    []
  );

  return { frame, busy: frame !== null, drawn: drawnRef.current };
}
