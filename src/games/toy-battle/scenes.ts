import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMatchMemory } from '../../hub/partyCoach';
import type { ToyBattleEvent, ToyBattleState, TroopTile } from './types';

/** Long enough to read who Star and Hook are. */
export const SCENE_MS = 4500;
/** Until a troop has flown to its base, or off the board. */
const TRAVEL_MS = 1700;
/** Until something is told that nobody sees moving, such as a draw. */
const STILL_MS = 1200;

/** `id` is the last event that a scene tells. */
export type ToyScene = { id: number; by: 0 | 1 } & (
  | { kind: 'clash'; tile: TroopTile; covered: TroopTile; medals: number }
  | { kind: 'shot'; tile: TroopTile }
  | { kind: 'medals'; owner: 0 | 1; medals: number }
  | { kind: 'hq'; tile: TroopTile | null }
  | { kind: 'stuck' }
);

/** The big moments among some events, in order. Medals that come with a covered troop are part of its scene. */
export function scenesFrom(events: readonly ToyBattleEvent[]): ToyScene[] {
  const scenes: ToyScene[] = [];
  for (const e of events) {
    const last = scenes[scenes.length - 1];
    const goesOn = last && last.id === e.id - 1;
    if (e.kind === 'placed' && e.covered && e.covered.ownerIndex !== e.by) {
      scenes.push({ id: e.id, by: e.by, kind: 'clash', tile: e.tile, covered: e.covered, medals: 0 });
    } else if (e.kind === 'shot') {
      scenes.push({ id: e.id, by: e.by, kind: 'shot', tile: e.tile });
    } else if (e.kind === 'medals') {
      if (goesOn && ((last.kind === 'clash' && last.by === e.owner) || (last.kind === 'medals' && last.owner === e.owner))) {
        last.medals += e.count;
        last.id = e.id;
      } else scenes.push({ id: e.id, by: e.by, kind: 'medals', owner: e.owner, medals: e.count });
    } else if (e.kind === 'won') {
      if (e.how === 'hq') scenes.push({ id: e.id, by: e.by, kind: 'hq', tile: e.tile ?? null });
      else if (e.how === 'medals' && goesOn) last.id = e.id;
      else scenes.push({ id: e.id, by: e.by, kind: 'stuck' });
    }
  }
  return scenes;
}

/**
 * The match as a screen may show it while a scene still has to tell something: no medals, no lost troop, no
 * winner and no word about them before their scene. Troops on the board are where they belong at once, so that
 * everybody sees them land.
 */
export function untilTold(state: ToyBattleState, seen: number): ToyBattleState {
  const events = state.events ?? [];
  const open = events.filter((e) => e.id > seen);
  if (open.length === 0) return state;
  const players = state.players.map((p) => ({ ...p })) as ToyBattleState['players'];
  const claimedRegions = { ...state.claimedRegions };
  for (const e of [...open].reverse()) {
    if (e.kind === 'medals') {
      players[e.owner].medals -= e.count;
      delete claimedRegions[e.regionId];
    } else if (e.kind === 'shot') {
      const owner = players[e.tile.ownerIndex];
      const at = e.at ?? owner.rack.length;
      owner.discard = owner.discard.filter((t) => t.id !== e.tile.id);
      owner.rack = [...owner.rack.slice(0, at), e.tile, ...owner.rack.slice(at)];
    }
  }
  return {
    ...state, players, claimedRegions, events: events.filter((e) => e.id <= seen),
    pending: null, winnerIndex: null, winReason: null, currentPlayerIndex: open[0].by,
  };
}

export interface ToyScenes {
  /** What is on the screen now. */
  scene: ToyScene | null;
  close: () => void;
  /** The last event this screen has told. */
  seen: number;
  /** Events this screen still has to tell. */
  untold: readonly ToyBattleEvent[];
  /** How many scenes are still to come, with the one on the screen. */
  left: number;
}

/**
 * Lets a troop land first, then plays the scenes of a move one after the other, and only then lets the match go
 * on. Every screen of a room does it by its own clock from the same events, so the end comes for all together.
 * `silent`: a phone beside the big screen keeps the time but shows nothing. After a reload nothing plays twice.
 */
export function useScenes(state: ToyBattleState | null, { on, silent }: { on: boolean; silent: boolean }): ToyScenes {
  const events = state?.events;
  const newest = events?.[events.length - 1]?.id ?? 0;
  const match = String(state?.seed ?? 0);
  const [saved, save] = useMatchMemory('bgh.toy-battle.seen', match, newest);
  const seen = Math.min(saved, newest);
  const [stood, setLanded] = useState({ match, id: seen });
  // Another match starts from its own beginning, also with the same seed.
  if (stood.match !== match || stood.id > newest) setLanded({ match, id: seen });
  const landed = stood.match === match ? Math.min(stood.id, newest) : seen;

  const saveRef = useRef(save);
  saveRef.current = save;
  const tell = useCallback((id: number) => saveRef.current(id), []);
  useEffect(() => {
    if (state && saved > newest) tell(newest);
  }, [state, saved, newest, tell]);

  const untold = useMemo(() => (events ?? []).filter((e) => e.id > seen), [events, seen]);
  // Whoever comes back after a while gets the end of the story, not all of it.
  const queue = useMemo(
    () => (on || silent ? scenesFrom(untold.filter((e) => e.move >= untold[untold.length - 1].move - 1)).slice(-3) : []),
    [untold, on, silent]
  );
  const scene = queue[0] && queue[0].id <= landed ? queue[0] : null;

  useEffect(() => {
    if (scene || newest <= landed) return;
    const travels = untold.some((e) => e.kind === 'placed' || e.kind === 'pushed' || e.kind === 'called' || e.kind === 'knocked');
    let timer = 0;
    // Somebody is reading the rules: the table waits with the big moment.
    const land = () => {
      if (document.querySelector('dialog[open]')) timer = window.setTimeout(land, 500);
      else setLanded({ match, id: newest });
    };
    timer = window.setTimeout(land, travels ? TRAVEL_MS : STILL_MS);
    return () => window.clearTimeout(timer);
  }, [scene, newest, landed, match, untold]);

  useEffect(() => {
    if (state && queue.length === 0 && seen < newest && landed >= newest) tell(newest);
  }, [state, queue.length, seen, newest, landed, tell]);

  const close = useCallback(() => {
    if (scene) tell(scene.id);
  }, [scene, tell]);
  useEffect(() => {
    if (!silent || !scene) return;
    const timer = window.setTimeout(close, SCENE_MS);
    return () => window.clearTimeout(timer);
  }, [silent, scene, close]);

  return { scene, close, seen, untold, left: queue.length };
}
