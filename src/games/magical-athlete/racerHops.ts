import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { MagicalAthleteState, MoveLeg } from './types';

/**
 * Racer hop animation. The engine moves racers instantly; the board replays each move one space
 * at a time so players can follow it. Pure helpers below, then the hook that drives the board.
 */

/** Where each travelling racer is drawn right now. Racers not listed sit on their real space. */
export interface HopFrame {
  /** instanceId → space the racer is drawn on at this moment. */
  at: Record<string, number>;
  /** instanceId → running hop count; changes on every space so the bounce restarts. */
  hop: Record<string, number>;
  /** instanceId → Whirl space it is riding the tube from, on its way to `at`. */
  tube: Record<string, number>;
  /** How long one hop takes, in ms, including the short stop on the space. */
  stepMs: number;
  tubeMs: number;
}

/** One beat of a replayed move: hop to a space, stand still on it, or ride a tube to it. */
export interface HopStep {
  space: number;
  kind: 'hop' | 'rest' | 'tube';
}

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
 * What is left to replay for each racer: the steps still waiting (`pending`), then its new moves.
 * Anything the moves don't explain, such as a bump, is hopped along the track.
 */
export function planHops(
  drawn: ReadonlyMap<string, number>,
  racers: ReadonlyArray<{ instanceId: string; space: number; eliminated: boolean }>,
  legs: readonly MoveLeg[] = [],
  pending: Readonly<Record<string, HopStep[]>> = {}
): Record<string, HopStep[]> {
  const paths: Record<string, HopStep[]> = {};
  for (const r of racers) {
    if (r.eliminated) continue;
    const from = drawn.get(r.instanceId);
    if (from === undefined) continue;
    const steps = [...(pending[r.instanceId] ?? [])];
    let cur = steps[steps.length - 1]?.space ?? from;
    const walkTo = (space: number) => {
      for (const next of hopPath(cur, space)) steps.push({ space: next, kind: 'hop' });
      cur = space;
    };
    for (const leg of legs) {
      if (leg.instanceId !== r.instanceId) continue;
      walkTo(leg.from);
      if (leg.tube) {
        // Stop on the Whirl first, so everyone sees where the racer landed.
        steps.push({ space: leg.from, kind: 'rest' }, { space: leg.to, kind: 'tube' });
        cur = leg.to;
      } else {
        walkTo(leg.to);
      }
    }
    walkTo(r.space);
    if (steps.length > 0) paths[r.instanceId] = steps;
  }
  return paths;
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
}

export const ROLL_TIMING: Record<'fast' | 'full', RollTiming> = {
  fast: { tumbleMs: 450, holdMs: 700, hopMs: 130, moveMs: 750, minHopMs: 45, restMs: 250, tubeMs: 800 },
  full: { tumbleMs: 1400, holdMs: 2300, hopMs: 400, moveMs: 2600, minHopMs: 110, restMs: 500, tubeMs: 1300 },
};

const LEAD_IN_MS = 40;

/** Wait before the first hop: never before the latest roll has landed and been seen. */
export function hopLeadInMs(now: number, rollReadyAt: number, midHop: boolean, stepMs: number): number {
  return Math.max(midHop ? stepMs : LEAD_IN_MS, rollReadyAt - now);
}

const RACE_PHASES = new Set<MagicalAthleteState['phase']>(['pre_race', 'racing', 'race_summary', 'game_over']);

/**
 * Replays racer moves space by space. Returns the current frame (null when nothing is moving) and
 * `busy`, which the AI runner waits on so every move is seen before the next one starts.
 * Disabled (or a new race / a fresh game) → racers are simply drawn where they are.
 *
 * Moves wait until `timing.holdMs` after the latest roll (tumble + pause): die first, then the move.
 * That holds even if the state arrives again meanwhile (LAN echo) or the player confirms early.
 */
export function useRacerHops(
  state: MagicalAthleteState | null,
  enabled: boolean,
  timing: RollTiming
): { frame: HopFrame | null; busy: boolean } {
  const [frame, setFrame] = useState<HopFrame | null>(null);
  const drawnRef = useRef<Map<string, number>>(new Map());
  const hopCountRef = useRef<Record<string, number>>({});
  const raceKeyRef = useRef<string | null>(null);
  const rollKeyRef = useRef<string | null>(null);
  const rollReadyAtRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const pendingRef = useRef<Record<string, HopStep[]>>({});
  const seenLegRef = useRef(0);
  const movingRef = useRef<string[]>([]);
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
    const live = (racers ?? []).filter((r) => !r.eliminated);
    if (!racers || !raceKey || !enabled || raceKey !== raceKeyRef.current) {
      raceKeyRef.current = raceKey;
      pendingRef.current = {};
      drawnRef.current = new Map(live.map((r) => [r.instanceId, r.space]));
      setFrame(null);
      return;
    }

    const paths = planHops(drawnRef.current, live, legs, pendingRef.current);
    pendingRef.current = paths;
    // Racers that just joined are drawn where they are; eliminated ones drop out.
    const next = new Map<string, number>();
    for (const r of live) next.set(r.instanceId, drawnRef.current.get(r.instanceId) ?? r.space);
    drawnRef.current = next;

    // A racer on the last step of its path still has that step to play out.
    const moving = [...new Set([...Object.keys(paths), ...(running ? movingRef.current : [])])].filter((id) => next.has(id));
    for (const id of moving) paths[id] ??= [];
    movingRef.current = moving;
    if (moving.length === 0) {
      setFrame(null);
      return;
    }
    const stepMs = hopStepMs(Math.max(...moving.map((id) => paths[id].filter((step) => step.kind === 'hop').length)), timing);
    const emit = (tube: Record<string, number> = {}, waiting = false) => {
      const at: Record<string, number> = {};
      const hop: Record<string, number> = {};
      for (const id of moving) {
        at[id] = drawnRef.current.get(id)!;
        hop[id] = waiting ? 0 : hopCountRef.current[id] ?? 0; // 0 = standing still
      }
      setFrame({ at, hop, tube, stepMs, tubeMs: timing.tubeMs });
    };
    const tick = () => {
      let wait = 0;
      const tube: Record<string, number> = {};
      for (const id of moving) {
        const step = paths[id].shift();
        if (!step) continue;
        if (step.kind === 'tube') tube[id] = drawnRef.current.get(id)!;
        if (step.kind === 'hop') hopCountRef.current[id] = (hopCountRef.current[id] ?? 0) + 1;
        drawnRef.current.set(id, step.space);
        wait = Math.max(wait, { hop: stepMs, rest: timing.restMs, tube: timing.tubeMs }[step.kind]);
      }
      if (wait === 0) {
        // Every racer has landed and its last hop has played out.
        timerRef.current = null;
        pendingRef.current = {};
        setFrame(null);
        return;
      }
      rideRef.current = { tube, until: Object.keys(tube).length > 0 ? performance.now() + wait : 0 };
      emit(tube);
      timerRef.current = window.setTimeout(tick, wait);
    };
    // A new state mid-ride (a LAN echo) must not cut the ride short.
    const rideLeft = running ? rideRef.current.until - performance.now() : 0;
    // Draw the travellers on their starting space first, so the first hop animates from there.
    if (rideLeft > 0) emit(rideRef.current.tube);
    else emit({}, true);
    const leadIn = hopLeadInMs(performance.now(), rollReadyAtRef.current, running, stepMs);
    timerRef.current = window.setTimeout(tick, Math.max(leadIn, rideLeft));
  }, [racers, trail, raceKey, rollKey, enabled, timing]);

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = null;
    },
    []
  );

  return { frame, busy: frame !== null };
}
