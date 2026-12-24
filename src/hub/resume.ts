import { useEffect, useRef } from 'react';

/*
 * Phones reload pages all the time: somebody answers a message, and the browser has thrown the game out of
 * memory. This tab remembers what it was showing, so that it goes on at the same point as the TV. Without
 * that, it would show how things end while everybody else is still waiting for it.
 */

/** One step of a show, and when it began. */
export interface Moment { at: number; since: number }

/** Where a page was when it went out of sight. */
export interface Place {
  /** The match. */
  seed: number;
  /** The first event it had not shown to the end. It may not even have happened yet. */
  id: number;
  /** How far it was with that one. */
  moment: Moment | null;
  left: number;
}

export function keep(key: string, value: unknown) {
  try {
    if (value === null) window.sessionStorage.removeItem(key);
    else window.sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private browsing: a reload shows the end a little early.
  }
}

export function kept<T = Place>(key: string): T | null {
  try {
    return JSON.parse(window.sessionStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

/** Runs when this page goes out of sight. On a phone that may be the last thing it does. */
export function useLeaving(save: () => void) {
  const latest = useRef(save);
  latest.current = save;
  useEffect(() => {
    const leave = () => latest.current();
    const hide = () => { if (document.visibilityState === 'hidden') leave(); };
    window.addEventListener('pagehide', leave);
    document.addEventListener('visibilitychange', hide);
    return () => {
      window.removeEventListener('pagehide', leave);
      document.removeEventListener('visibilitychange', hide);
    };
  }, []);
}

/** After this long the others have moved on, and the page starts from the table as it is. */
const LASTS_MS = 60_000;
/** More than this at once means the device was asleep. It jumps to the newest event. */
export const MOST_AT_ONCE = 3;

/** Whether a page that has just been reloaded still has something to show: what it was in the middle of, or what it has missed. `events`: the latest ones, by ID. */
export function goesOn(place: Place | null, seed: number, events: readonly number[], now: number): place is Place {
  if (!place || place.seed !== seed || now - place.left > LASTS_MS) return false;
  const missed = events.filter((id) => id >= place.id).length;
  return missed > 0 && missed <= MOST_AT_ONCE;
}

/** A wait for something that happens by itself, and when it began. */
export interface Wait { key: string; since: number }

/** When the wait for `key` began: now, unless this page was already waiting for it when it was reloaded. */
export const waitSince = (old: Wait | null, key: string, ms: number, now: number): number =>
  (old?.key === key && now - old.since < ms + LASTS_MS ? old.since : now);

/** Where a show has got to by now. It never gets past a step that waits for somebody, and it stays on the last one. */
export function catchUp<T extends { ms: number }>(steps: readonly T[], from: Moment, now: number, waits: (step: T, ms: number) => boolean = () => false): Moment {
  let at = Math.min(from.at, steps.length - 1);
  let { since } = from;
  for (; at < steps.length - 1 && now - since >= steps[at].ms && !waits(steps[at], now - since); at++) since += steps[at].ms;
  return { at, since };
}

/** The step after this one. A phone that was asleep skips what the others have seen in the meantime. */
export function stepOn<T extends { ms: number }>(steps: readonly T[], from: Moment, now: number, waits?: (step: T, ms: number) => boolean): Moment {
  const next = catchUp(steps, from, now, waits);
  return next.at > from.at ? next : { at: from.at + 1, since: now };
}
