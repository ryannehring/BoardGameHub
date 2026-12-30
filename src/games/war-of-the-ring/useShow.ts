import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { readingMs } from '../../hub/autoCloseCutscenes';
import { useMatchMemory } from '../../hub/partyCoach';
import { lineOf, travels, type Reader, type Travel } from './story';
import type { StoryEvent, WotrState } from './types';

/*
 * The engine settles an action at once and writes down what happened. This plays it: one event after the other, at a
 * pace that people can follow, and nothing on the table is ahead of what has been told.
 */

/**
 * - scene: a window tells it. It goes on when the reader closes it.
 * - look: the map turns to the places first.
 * - travel: the pieces go to their new places.
 * - read: time for the line that says what it was.
 */
export type StepName = 'scene' | 'look' | 'travel' | 'read';
interface Step { name: StepName; ms: number; shows?: boolean }

const LOOK_MS = 900;
const TRAVEL_MS = 1900;
const OWN_TRAVEL_MS = 1400;
/** More than this was not missed by blinking: this screen starts from the table as it is. */
const AWAY = 5;

/** Somebody still has to decide something before it is over. */
export const isOpen = (event: StoryEvent): boolean =>
  (event.kind === 'hunt' && !event.hunt.over) || (event.kind === 'battle' && event.battle.outcome === 'ongoing');

/** Where a screen begins that has just come to the table: with the start of the match, or with whatever is going on. */
function firstTold({ round, story = [] }: WotrState): number {
  if (round === 1 && story.length === 1) return story[0]!.id - 1;
  const open = story.find(isOpen);
  return open ? open.id - 1 : story.at(-1)?.id ?? 0;
}

export interface Show {
  /** The table, as far as this screen has told it. */
  view: WotrState;
  /** While pieces are on their way: the table they come from. */
  before: WotrState | null;
  event: StoryEvent | null;
  step: StepName | null;
  /** Pieces that are on their way right now. */
  travel: readonly Travel[];
  /** Nothing is left to tell. */
  settled: boolean;
  /** The reader has seen the window. */
  close: () => void;
}

/** `shared`: two people look at this screen together, and have done everything here themselves. */
export function useShow(live: WotrState, { reader, shared, scenes }: { reader: Reader; shared: boolean; scenes: boolean }): Show {
  const story = live.story ?? [];
  const [told, setTold] = useMatchMemory('bgh.wotr.told', live.seed, firstTold(live));
  const [floor, setFloor] = useState(() => (story.filter((e) => e.id > told).length > AWAY ? firstTold(live) : 0));
  const seen = Math.max(told, floor);
  const event = story.find((e) => e.id > seen) ?? null;

  /** The first table on which each event is over; never bind an earlier unplayed event to a newer payload. */
  const after = useRef(new Map<number, WotrState>());
  const newest = story.at(-1);
  if (newest && !isOpen(newest) && !after.current.has(newest.id)) after.current.set(newest.id, live);
  /** The table before the event that is told now. */
  const base = useRef(live);
  useEffect(() => { if (!event) base.current = live; }, [event, live]);

  const stepsFor = (e: StoryEvent): Step[] => {
    const scene: Step = { name: 'scene', ms: 0 };
    const read = readingMs(lineOf(live, e, reader));
    const others: Step[] = [{ name: 'look', ms: LOOK_MS }, { name: 'travel', ms: TRAVEL_MS, shows: true }, { name: 'read', ms: Math.max(1200, read - TRAVEL_MS) }];
    const own: Step[] = [{ name: 'travel', ms: OWN_TRAVEL_MS, shows: true }];
    switch (e.kind) {
      case 'act': return shared || e.side === reader ? own : others;
      case 'card': return e.side === reader && !e.dice?.length ? own : scenes ? [scene, ...own] : others;
      case 'hunt':
      case 'battle': return scenes ? [scene, ...own] : [scene, ...others.slice(1)];
      default: return scenes ? [scene, { name: 'travel', ms: 300, shows: true }] : [{ name: 'read', ms: read, shows: true }];
    }
  };
  const [play, setPlay] = useState<{ id: number; steps: Step[]; at: number }>({ id: -1, steps: [], at: 0 });
  if (event && play.id !== event.id) setPlay({ id: event.id, steps: stepsFor(event), at: 0 });
  const steps = event && play.id === event.id ? play.steps : [];
  const step = steps[play.at] ?? null;

  const latest = useRef({ event, setTold });
  latest.current = { event, setTold };
  const next = useCallback(() => {
    const now = latest.current;
    if (!now.event) return;
    if (play.at + 1 < play.steps.length) return setPlay({ ...play, at: play.at + 1 });
    base.current = after.current.get(now.event.id) ?? base.current;
    now.setTold(now.event.id);
  }, [play]);

  const stays = Boolean(event && isOpen(event));
  const inScene = step?.name === 'scene';
  useEffect(() => {
    if (!step || inScene) return;
    const timer = window.setTimeout(next, step.ms);
    return () => window.clearTimeout(timer);
  }, [step, inScene, next]);
  // Without windows the line tells it, except battles which always keep their compact summary window.
  useEffect(() => {
    if (inScene && !scenes && !stays && event?.kind !== 'battle') next();
  }, [inScene, scenes, stays, event?.kind, next]);
  // Nobody has seen what happened while this page was out of sight.
  useEffect(() => {
    if (document.hidden && (live.story ?? []).filter((e) => e.id > seen).length > AWAY) setFloor(firstTold(live));
  }, [live, seen]);

  const shows = steps.slice(0, play.at + 1).some((s) => s.shows);
  const view = !event ? live : shows ? after.current.get(event.id) ?? base.current : base.current;
  const moves = step?.name === 'travel' && event && event.kind !== 'round' && event.kind !== 'dice';
  const before = base.current;
  const travel = useMemo(() => (moves ? travels(before, view) : []), [moves, before, view]);
  const close = useCallback(() => {
    if (inScene && !stays) next();
  }, [inScene, stays, next]);

  return { view, before: moves ? before : null, event, step: step?.name ?? null, travel, settled: !event, close };
}
