import { useEffect, useRef, useState } from 'react';
import { catchUp, keep, kept, stepOn, waitSince, type Moment, type Wait } from './resume';

interface Show extends Moment { key: string | null }

/**
 * Plays a show step by step for as long as `key` stays the same, and stays on the last step. `name` is where
 * this tab remembers how far it is: a page that is reloaded, or a phone that wakes up, goes on where the
 * other screens are.
 */
export function useSteps(name: string, key: string | null, steps: readonly { ms: number }[]): [at: number, jump: (at: number) => void] {
  const [show, setShow] = useState<Show>({ key: null, at: 0, since: 0 });
  const [place] = useState(() => kept<Show>(name));
  if (key !== null && show.key !== key) {
    const now = Date.now();
    setShow({ key, ...catchUp(steps, place?.key === key ? place : { at: 0, since: now }, now) });
  }
  const on = key !== null && show.key === key;
  const at = on ? show.at : 0;
  const ms = on && at < steps.length - 1 ? steps[at].ms : null;
  const plan = useRef(steps);
  plan.current = steps;

  useEffect(() => {
    if (!on) return;
    keep(name, show);
    if (ms === null) return;
    const timer = window.setTimeout(() => setShow({ key: show.key, ...stepOn(plan.current, show, Date.now()) }), show.since + ms - Date.now());
    return () => window.clearTimeout(timer);
  }, [name, on, show, ms]);

  return [at, (to) => setShow({ key, at: to, since: Date.now() })];
}

/**
 * When the wait for `key` began, which takes `ms`. A page that is reloaded in the middle does not start the
 * clock again, so every screen counts down to the same moment. `name` is where this tab remembers it.
 */
export function useWait(name: string, key: string | null, ms: number): number {
  const [wait, setWait] = useState<{ key: string | null; since: number; fresh: boolean }>({ key: null, since: 0, fresh: true });
  if (wait.key !== key) {
    // Only the first wait can be one from before the page was reloaded.
    const since = key === null ? 0 : waitSince(wait.fresh ? kept<Wait>(name) : null, key, ms, Date.now());
    setWait({ key, since, fresh: wait.fresh && key === null });
  }
  useEffect(() => {
    if (!wait.fresh) keep(name, wait.key === null ? null : { key: wait.key, since: wait.since });
  }, [name, wait]);
  return wait.since;
}
