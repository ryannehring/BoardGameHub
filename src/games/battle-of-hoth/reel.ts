import type { HothState, RollRecord, TableNews } from './hothEngine';

/*
 * What this screen shows runs a little behind the match: a card is shown first, then its units light up; the
 * dice fall first, then the unit is gone; and one unit after the other walks. Pure, so that it can be tested.
 */

export type Beat = { kind: 'news'; news: TableNews } | { kind: 'roll'; roll: RollRecord };

export interface Trail {
  id: string;
  from: { col: number; row: number };
  /** Null: the unit is not on the map any more. */
  to: { col: number; row: number } | null;
  /** It was destroyed. Without this, it left the map by itself. */
  fallen?: boolean;
}

export interface Reel {
  /** The newest table that this device knows. */
  live: HothState;
  /** The table on the screen. */
  view: HothState;
  /** Tables between the two, oldest first. */
  coming: readonly HothState[];
  /** What is shown before the next table. The first one is on the screen now. */
  beats: readonly Beat[];
  /** Somebody else has just moved: the eye needs a moment to follow. */
  resting: boolean;
  /** The last units that walked or left the map, and from where. */
  trail: readonly Trail[];
}

export interface ReelRules {
  /** Pop-ups are on. */
  scenes: boolean;
  /** The person who decides at this table sits at this device. */
  mine: (state: HothState) => boolean;
  /** Nobody looks at the page: go straight to the newest table. */
  hurry?: boolean;
}

/** Whoever is that far behind has been away. */
const TOO_FAR_BEHIND = 8;

export const startReel = (live: HothState): Reel => ({ live, view: live, coming: [], beats: [], resting: false, trail: [] });

const newsId = (state: HothState) => state.news?.id ?? 0;
const rollId = (state: HothState) => state.lastRoll?.rollId ?? 0;

/** What is shown between these two tables. */
export function beatsBetween(from: HothState, to: HothState, { scenes, mine }: ReelRules): Beat[] {
  if (!scenes) return [];
  const beats: Beat[] = [];
  const roll = rollId(to) > rollId(from) ? to.lastRoll : null;
  // Whoever plays a card has just read it. A support card that rolls dice again is told by the dice.
  if (to.news && newsId(to) > newsId(from) && (to.news.kind === 'ion' || !mine(from)) && !roll?.again?.length) {
    beats.push({ kind: 'news', news: to.news });
  }
  // Dice that may still be rolled again stay on the table until their player has decided.
  if (roll && !roll.open) beats.push({ kind: 'roll', roll });
  return beats;
}

function trailOf(from: HothState, to: HothState, old: readonly Trail[]): readonly Trail[] {
  const fallen = rollId(to) !== rollId(from);
  const trail = from.units.flatMap((unit): Trail[] => {
    const now = to.units.find((u) => u.id === unit.id);
    const start = { col: unit.col, row: unit.row };
    if (!now) return [{ id: unit.id, from: start, to: null, fallen }];
    return now.col !== unit.col || now.row !== unit.row ? [{ id: unit.id, from: start, to: { col: now.col, row: now.row } }] : [];
  });
  if (trail.length > 0) return trail;
  // A new shot or a new card is the news now.
  return fallen || newsId(to) !== newsId(from) ? [] : old;
}

/** Whether somebody can see a difference between the two tables. */
const looksDifferent = (a: HothState, b: HothState) =>
  a.units !== b.units && JSON.stringify(a.units) !== JSON.stringify(b.units);

/** Goes on as far as nothing has to be shown first. */
function run(reel: Reel, rules: ReelRules): Reel {
  let now = reel;
  while (now.coming.length > 0 && now.beats.length === 0 && !now.resting) {
    const beats = beatsBetween(now.view, now.coming[0]!, rules);
    now = beats.length > 0 ? { ...now, beats } : show(now, rules);
  }
  return now;
}

/** Puts the next table on the screen. */
function show(reel: Reel, rules: ReelRules): Reel {
  const [next, ...coming] = reel.coming;
  if (!next) return reel;
  return {
    ...reel, view: next, coming, beats: [], trail: trailOf(reel.view, next, reel.trail),
    resting: !rules.mine(reel.view) && looksDifferent(reel.view, next),
  };
}

/** A new match, or a step that was taken back: there is nothing to tell. */
const isBehind = (last: HothState, live: HothState) =>
  live.seed !== last.seed || live.turn < last.turn || newsId(live) < newsId(last) || rollId(live) < rollId(last) ||
  (live.logCount ?? 0) < (last.logCount ?? 0);

/** The match has gone on. */
export function arrive(reel: Reel, live: HothState, rules: ReelRules): Reel {
  if (live === reel.live) return reel;
  const next: Reel = { ...reel, live, coming: [...reel.coming, live] };
  if (rules.hurry || isBehind(reel.live, live) || next.coming.length > TOO_FAR_BEHIND) {
    return { ...startReel(live), trail: live.seed === reel.live.seed ? trailOf(reel.view, live, []) : [] };
  }
  return run(next, rules);
}

/** The pop-up on the screen has been closed. */
export function closeBeat(reel: Reel, rules: ReelRules): Reel {
  if (reel.beats.length === 0) return reel;
  const beats = reel.beats.slice(1);
  return beats.length > 0 ? { ...reel, beats } : run(show(reel, rules), rules);
}

/** The eye has followed the last step. */
export const rested = (reel: Reel, rules: ReelRules): Reel => (reel.resting ? run({ ...reel, resting: false }, rules) : reel);

/** This screen shows the newest table. */
export const isSettled = (reel: Reel): boolean => reel.view === reel.live && !reel.resting;
