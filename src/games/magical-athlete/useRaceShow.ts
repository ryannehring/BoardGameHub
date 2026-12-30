import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { readingMs } from '../../hub/autoCloseCutscenes';
import { useMatchMemory } from '../../hub/partyCoach';
import { useRacerHops, type HopFrame, type RollTiming } from './racerHops';
import { useRollSpotlight } from './RollSpotlight';
import { lastEventId } from './tell';
import type { CutsceneEvent, MagicalAthleteState } from './types';

/*
 * The engine is always ahead of the screen. Here the die rolls, the racers walk and the scenes play one after the
 * other, and until something has ended on this device, nothing on it may tell how it ends. Somebody else may be
 * quicker: then their step waits here until the one before it has been shown.
 */

/** A phone that was dark for this long does not play every scene it has missed. */
const ASLEEP_MS = 15_000;
const CATCH_UP_MS = 6000;
/** A fresh roll has to start first, before anything counts as over. */
const REST_MS = 60;
/** The escaped monster glides to its new space, and then a moment to see whom it has reached. */
const MONSTER_MS = 1300;
/** A device that is behind takes a breath between two steps, and leaves the oldest out when more than this many wait. */
const BREATH_MS = 600;
const BEHIND = 3;

/** The table as it was when this scene happened: whoever moves because of it still stands where they were. */
export function tableBefore(seen: MagicalAthleteState, now: MagicalAthleteState, { before }: CutsceneEvent): MagicalAthleteState {
  if (!before) return seen;
  const base = seen.phase === 'racing' && seen.raceNumber === now.raceNumber ? seen : now;
  return {
    ...base,
    activeRacers: base.activeRacers.map((r) => ({ ...r, ...before.racers[r.instanceId] })),
    weremouthSpace: before.monster,
    moveTrail: now.moveTrail?.filter((leg) => leg.id <= before.leg),
    log: now.log.filter((e) => e.id <= before.event),
    lastDie: now.lastDie,
    lastWalk: now.lastWalk,
  };
}

/** A table on its way to the screen. Only the scenes after the last one of the table before it are its own. */
export interface Step {
  table: MagicalAthleteState;
  after: number;
}

const lastScene = (s: MagicalAthleteState): number => s.lastCutscene?.id ?? 0;

/** All that there is to watch at a table. */
const sights = (s: MagicalAthleteState): string => JSON.stringify([
  s.raceNumber, s.lastDie?.seq, s.lastWalk?.id, s.moveTrail?.[s.moveTrail.length - 1]?.id, lastScene(s), s.weremouthSpace,
  s.activeRacers.map((r) => [r.instanceId, r.space, r.eliminated]),
]);

/** The steps that this device has not shown to their end, with the newest table behind the one on the screen. */
export function queueUp(steps: readonly Step[], newest: MagicalAthleteState): Step[] {
  const last = steps[steps.length - 1];
  // The room sends the same table again, somebody has made a choice, or a move did not count: nothing to wait for.
  if (newest.nextEventId < last.table.nextEventId || sights(newest) === sights(last.table)) return [...steps.slice(0, -1), { ...last, table: newest }];
  return [steps[0], ...[...steps.slice(1), { table: newest, after: lastScene(last.table) }].slice(-BEHIND)];
}

/** The scenes that this device has not played yet. A new race leaves the old one behind, and its result a former one. */
export function scenesToPlay(state: MagicalAthleteState, done: number, plays: (scene: CutsceneEvent) => boolean): CutsceneEvent[] {
  const all = (state.recentCutscenes ?? (state.lastCutscene ? [state.lastCutscene] : [])).filter((c) => c.id > done && c.kind !== 'victory');
  const race = all.map((c) => c.kind).lastIndexOf('lineup');
  return all.slice(Math.max(0, race)).filter(plays).filter((c, i, rest) => c.kind !== 'podium' || !rest.slice(i + 1).some((later) => later.kind === 'podium'));
}

export interface RaceShow {
  /** The step on the screen. */
  now: MagicalAthleteState;
  /** What every part of the table shows of it. */
  shown: MagicalAthleteState;
  hops: HopFrame | null;
  spot: ReturnType<typeof useRollSpotlight>;
  /** A die rolls or a racer walks. */
  settling: boolean;
  /** The escaped monster walks. */
  prowling: boolean;
  /** Everything has been shown here, and the game may go on. */
  idle: boolean;
  /** A scene comes next, or is open. */
  waiting: boolean;
  /** The scene to play now. */
  scene: CutsceneEvent | null;
  peek: boolean;
  setPeek: (peek: boolean) => void;
  closeScene: () => void;
  /** The last event this device has shown to its end. */
  since: number;
  /** Changes whenever the show goes on. */
  beat: string;
}

export function useRaceShow(newest: MagicalAthleteState, { match, scenes, plays, moves, timing, keepCard }: {
  /** Names the match, for a page that is reloaded. */
  match: string;
  /** False while the player has switched the scenes off. */
  scenes: boolean;
  /** Which scenes this device plays. */
  plays: (scene: CutsceneEvent) => boolean;
  /** Dice roll and racers walk. */
  moves: boolean;
  timing: RollTiming;
  /** The card with the roll stays until the racers have arrived. */
  keepCard: boolean;
}): RaceShow {
  const [steps, setSteps] = useState<readonly Step[]>(() => [{ table: newest, after: 0 }]);
  const { table: state, after } = steps[0];
  const latest = lastScene(state);
  const [saved, save] = useMatchMemory('ma.scene', match, latest);
  // The same seed can be played again: then the scenes are counted from the start.
  const done = Math.min(Math.max(saved, after), latest);
  useEffect(() => {
    if (saved !== done || (!scenes && done !== latest)) save(scenes ? done : latest);
  }, [saved, done, latest, scenes]);

  const waiting = useMemo(() => (scenes ? scenesToPlay(state, done, plays) : []), [state, done, scenes, plays]);
  const [peek, setPeek] = useState(false);

  const wokeAt = useRef(0);
  useEffect(() => {
    let darkSince = 0;
    const onChange = () => {
      if (document.hidden) darkSince = Date.now();
      else if (darkSince && Date.now() - darkSince > ASLEEP_MS) wokeAt.current = Date.now();
    };
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, []);

  // First the news, and then what it does to the table.
  const held = waiting.find((c) => c.before || (c.kind === 'lineup' && !peek));
  const [seen, setSeen] = useState(state);
  const heldTable = useMemo(() => (held ? tableBefore(seen, state, held) : null), [held?.id]);
  const stage = heldTable ?? state;

  const hops = useRacerHops(stage, moves, timing);
  const spot = useRollSpotlight(stage, moves, timing, keepCard && hops.busy);
  const settling = hops.busy || spot.holding;
  const [calm, setCalm] = useState(stage);
  useEffect(() => {
    if (settling) return;
    const timer = window.setTimeout(() => {
      setCalm(stage);
      if (stage === state) setSeen(state);
    }, REST_MS);
    return () => window.clearTimeout(timer);
  }, [stage, settling]);

  const [monsterAt, setMonsterAt] = useState(stage.weremouthSpace);
  useEffect(() => {
    if (calm.weremouthSpace === monsterAt) return;
    const timer = window.setTimeout(() => setMonsterAt(calm.weremouthSpace), moves && calm.weremouthSpace !== null ? MONSTER_MS : 0);
    return () => window.clearTimeout(timer);
  }, [calm.weremouthSpace, monsterAt, moves]);
  const prowling = !settling && calm.weremouthSpace !== monsterAt;

  const rested = !settling && !prowling && calm === stage;
  const scene = rested ? waiting[0] ?? null : null;
  const over = rested && (waiting.length === 0 || (peek && !held));

  const show = (line: readonly Step[]) => {
    if (line[0].table !== state) setPeek(false);
    setSteps(line);
  };
  // Layout effect: whoever taps sees it on the same picture.
  useLayoutEffect(() => {
    if (newest === steps[steps.length - 1].table) return;
    const line = queueUp(steps, newest);
    const missed = line.length > 2 || scenesToPlay(newest, done, plays).length > 1;
    if (missed && Date.now() - wokeAt.current < CATCH_UP_MS) show([{ table: newest, after: lastScene(newest) }]);
    else show(over && line.length > 1 ? line.slice(1) : line);
  }, [newest]);
  useEffect(() => {
    if (!over || steps.length < 2) return;
    const timer = window.setTimeout(() => show(steps.slice(1)), BREATH_MS);
    return () => window.clearTimeout(timer);
  }, [over, steps]);

  // A racer that has arrived stays there, also when the card with the roll is up a moment longer.
  const arrived = settling && calm.activeRacers.some((r) => (hops.drawn.get(r.instanceId) ?? r.space) !== r.space)
    ? { ...calm, activeRacers: calm.activeRacers.map((r) => ({ ...r, space: hops.drawn.get(r.instanceId) ?? r.space })) }
    : calm;
  return {
    now: state,
    shown: settling ? arrived : stage,
    hops: hops.frame,
    spot,
    settling,
    prowling,
    idle: over && state === newest,
    waiting: waiting.length > 0 && !peek,
    scene,
    peek,
    setPeek,
    closeScene: () => {
      if (scene) save(Math.max(done, scene.id));
      setPeek(false);
    },
    since: lastEventId(calm),
    beat: `${lastEventId(state)} ${scene?.id ?? ''} ${settling}`,
  };
}

export interface Announcement {
  id: string;
  title: string;
  text: string;
}

/**
 * The line across the table for a big moment. It waits until nothing else plays; once it has begun, the next roll does
 * not cut it off, and it is gone as soon as it is no longer true. `busy`: the computer players let everybody read it.
 */
export function useAnnouncement(now: Announcement | null, free: boolean): { moment: Announcement; hold: boolean; busy: boolean } {
  const latest = useRef<Announcement>({ id: 'start', title: '', text: '' });
  if (now) latest.current = now;
  const id = now?.id ?? null;
  const [begun, setBegun] = useState(id);
  const [over, setOver] = useState(id);
  useEffect(() => {
    if (free && id) setBegun(id);
  }, [free, id]);
  useEffect(() => {
    if (begun === over) return;
    const { title, text } = latest.current;
    const timer = window.setTimeout(() => setOver(begun), 900 + readingMs(`${title} ${text}`));
    return () => window.clearTimeout(timer);
  }, [begun, over]);
  return { moment: latest.current, hold: !id || !(free || begun === id), busy: id !== null && id !== over };
}
