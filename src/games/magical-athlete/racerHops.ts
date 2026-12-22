import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { MagicalAthleteState } from './types';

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
  /** How long one hop takes, in ms, including the short stop on the space. */
  stepMs: number;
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
export function hopStepMs(longestPath: number): number {
  if (longestPath <= 0) return 0;
  return Math.max(110, Math.min(400, Math.round(2600 / longestPath)));
}

/** The part of a hop spent in the air, sliding to the next space. The rest is a short stop on it. */
export function hopTravelMs(stepMs: number): number {
  return Math.round(stepMs * 0.68);
}

/** Hop paths from where racers are drawn now to where the new state puts them. */
export function planHops(
  drawn: ReadonlyMap<string, number>,
  racers: ReadonlyArray<{ instanceId: string; space: number; eliminated: boolean }>
): Record<string, number[]> {
  const paths: Record<string, number[]> = {};
  for (const r of racers) {
    if (r.eliminated) continue;
    const from = drawn.get(r.instanceId);
    if (from === undefined || from === r.space) continue;
    paths[r.instanceId] = hopPath(from, r.space);
  }
  return paths;
}

/** How long the die tumbles, slowing down, before its number is revealed. */
export const ROLL_TUMBLE_MS = 1400;
/** The beat after the die lands, before the racer moves or anything else happens. */
export const ROLL_PAUSE_MS = 900;
/** From the roll to the first hop. The AI, cutscenes and action buttons wait this long too. */
export const ROLL_HOLD_MS = ROLL_TUMBLE_MS + ROLL_PAUSE_MS;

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
 * Moves wait until `rollLeadInMs` after the latest roll (tumble + pause): die first, then the move.
 * That holds even if the state arrives again meanwhile (LAN echo) or the player confirms early.
 */
export function useRacerHops(
  state: MagicalAthleteState | null,
  enabled: boolean,
  rollLeadInMs = 0
): { frame: HopFrame | null; busy: boolean } {
  const [frame, setFrame] = useState<HopFrame | null>(null);
  const drawnRef = useRef<Map<string, number>>(new Map());
  const hopCountRef = useRef<Record<string, number>>({});
  const raceKeyRef = useRef<string | null>(null);
  const rollKeyRef = useRef<string | null>(null);
  const rollReadyAtRef = useRef(0);
  const timerRef = useRef<number | null>(null);

  const racers = state?.activeRacers;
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
    if (freshRoll) rollReadyAtRef.current = performance.now() + rollLeadInMs;
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const live = (racers ?? []).filter((r) => !r.eliminated);
    if (!racers || !raceKey || !enabled || raceKey !== raceKeyRef.current) {
      raceKeyRef.current = raceKey;
      drawnRef.current = new Map(live.map((r) => [r.instanceId, r.space]));
      setFrame(null);
      return;
    }

    const paths = planHops(drawnRef.current, live);
    // Racers that just joined are drawn where they are; eliminated ones drop out.
    const next = new Map<string, number>();
    for (const r of live) next.set(r.instanceId, drawnRef.current.get(r.instanceId) ?? r.space);
    drawnRef.current = next;

    const moving = Object.keys(paths);
    if (moving.length === 0) {
      setFrame(null);
      return;
    }
    const stepMs = hopStepMs(Math.max(...moving.map((id) => paths[id].length)));
    const emit = (waiting = false) => {
      const at: Record<string, number> = {};
      const hop: Record<string, number> = {};
      for (const id of moving) {
        at[id] = drawnRef.current.get(id)!;
        hop[id] = waiting ? 0 : hopCountRef.current[id] ?? 0; // 0 = standing still
      }
      setFrame({ at, hop, stepMs });
    };
    const tick = () => {
      let advanced = false;
      for (const id of moving) {
        const space = paths[id].shift();
        if (space === undefined) continue;
        drawnRef.current.set(id, space);
        hopCountRef.current[id] = (hopCountRef.current[id] ?? 0) + 1;
        advanced = true;
      }
      if (!advanced) {
        // Every racer has landed and its last hop has played out.
        timerRef.current = null;
        setFrame(null);
        return;
      }
      emit();
      timerRef.current = window.setTimeout(tick, stepMs);
    };
    // Draw the travellers on their starting space first, so the first hop animates from there.
    emit(true);
    timerRef.current = window.setTimeout(tick, hopLeadInMs(performance.now(), rollReadyAtRef.current, running, stepMs));
  }, [racers, raceKey, rollKey, enabled, rollLeadInMs]);

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = null;
    },
    []
  );

  return { frame, busy: frame !== null };
}
