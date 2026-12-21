import { useEffect, useRef, useState } from 'react';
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
  /** How long one hop takes, in ms. */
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

/** One hop per space: short moves hop at a readable pace, long ones speed up to stay near a second. */
export function hopStepMs(longestPath: number): number {
  if (longestPath <= 0) return 0;
  return Math.max(85, Math.min(200, Math.round(1000 / longestPath)));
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

const LEAD_IN_MS = 40;
const RACE_PHASES = new Set<MagicalAthleteState['phase']>(['pre_race', 'racing', 'race_summary', 'game_over']);

/**
 * Replays racer moves space by space. Returns the current frame (null when nothing is moving) and
 * `busy`, which the AI runner waits on so every move is seen before the next one starts.
 * Disabled (or a new race / a fresh game) → racers are simply drawn where they are.
 *
 * Most rolls move the racer in the same engine step, so when a move arrives together with a new
 * roll the racers wait `rollLeadInMs` (the die's tumble) before hopping: die first, then the move.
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
  const timerRef = useRef<number | null>(null);

  const racers = state?.activeRacers;
  const raceKey = state && RACE_PHASES.has(state.phase) ? `${state.seed}:${state.raceNumber}:${state.trackId}` : null;
  const rollKey = state?.lastDie ? `${state.seed}:${state.lastDie.seq}` : null;

  useEffect(() => {
    const running = timerRef.current !== null;
    const freshRoll = rollKey !== null && rollKey !== rollKeyRef.current;
    rollKeyRef.current = rollKey;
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
    const emit = () => {
      const at: Record<string, number> = {};
      const hop: Record<string, number> = {};
      for (const id of moving) {
        at[id] = drawnRef.current.get(id)!;
        hop[id] = hopCountRef.current[id] ?? 0;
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
    emit();
    timerRef.current = window.setTimeout(tick, freshRoll ? Math.max(LEAD_IN_MS, rollLeadInMs) : running ? stepMs : LEAD_IN_MS);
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
