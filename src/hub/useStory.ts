import { useEffect, useMemo, useRef, useState } from 'react';
import { catchUp, goesOn, keep, kept, MOST_AT_ONCE, stepOn, useLeaving, type Place } from './resume';

/*
 * The engine settles everything at once and writes down what happened. Every screen then plays the new
 * events one after the other and at the same pace, so a phone keeps a result to itself until the TV has
 * shown it.
 */

export interface Step {
  name: string;
  ms: number;
  /** From this step on, the table shows what the event changed. */
  shows?: boolean;
}

export interface Story<S, E> {
  event: E | null;
  step: string;
  /** Something is still playing: nobody acts yet, and no result shows anywhere. */
  busy: boolean;
  /** The game as far as this screen has told it. */
  shown: S;
  /** The game before the event that is playing right now. */
  before: S;
  /** This device's own move has not reached the others yet. It must not see how things go on before they do. */
  held: boolean;
  /** The first event this screen has not told to the end. Whatever is written down after it stays a secret. */
  untold: number;
  skip: () => void;
}

interface Told<E> { seed: number; story?: readonly E[] }
const NO_GAME = -1;

/** How often a step that waits for something looks again. */
const LOOK_AGAIN_MS = 300;

/** After the last step. */
const OVER: Step = { name: '', ms: 0 };

/** What this tab was telling when it went out of sight, and the table before that. */
const PLACE = 'bgh.story';
const BEFORE = 'bgh.story.before';

export function useStory<S extends Told<E>, E extends { id: number }>(
  state: S | null,
  { steps, apply, waits, onStep, fromStart = false, hold = false }: {
    steps: (event: E, state: S) => Step[];
    /** The table after one event. Only what everybody can see changes here. */
    apply: (base: S, event: E) => S;
    /** Whether this step has to go on for now, after so many milliseconds. */
    waits?: (event: E, step: string, state: S, ms: number) => boolean;
    onStep?: (event: E, step: string, ms: number) => void;
    /** This screen was there when the game began, so it tells it from the first event on. */
    fromStart?: boolean;
    /** Nothing goes on for now: the last tap is still on this device. */
    hold?: boolean;
  }
): Story<S, E> | null {
  const newest = state?.story?.at(-1)?.id ?? 0;
  const [seen, setSeen] = useState({ seed: NO_GAME, id: 0 });
  const [base, setBase] = useState<S | null>(null);
  const [playing, setPlaying] = useState<{ event: E; steps: Step[]; at: number; since: number } | null>(null);
  // What this page was telling when it was reloaded. Good for that one event only.
  const [place, setPlace] = useState(() => kept(PLACE));
  const latest = useRef({ state, steps, apply, waits, onStep });
  latest.current = { state, steps, apply, waits, onStep };
  useLeaving(() => {
    if (seen.seed === NO_GAME) return;
    const moment = playing && { at: playing.at, since: playing.since };
    keep(PLACE, { seed: seen.seed, id: playing?.event.id ?? seen.id + 1, moment, left: Date.now() } satisfies Place);
    keep(BEFORE, base);
  });

  // A new game, a screen that has just joined one, or a move that was taken back: start from the table as it is.
  const fresh = Boolean(state) && (seen.seed !== state!.seed || newest < seen.id);
  if (fresh) {
    const before = seen.seed === NO_GAME && goesOn(place, state!.seed, (state!.story ?? []).map((e) => e.id), Date.now()) ? kept<S>(BEFORE) : null;
    setSeen({ seed: state!.seed, id: before ? place!.id - 1 : fromStart && seen.seed !== state!.seed ? 0 : newest });
    setBase(before ?? state);
    if (place && !before) setPlace(null);
    if (playing) setPlaying(null);
  }
  // The match was stopped in the middle of a scene.
  if (!state && playing) setPlaying(null);

  const unseen = useMemo(() => (fresh ? [] : (state?.story ?? []).filter((e) => e.id > seen.id)), [fresh, state, seen.id]);
  const next = unseen.length > MOST_AT_ONCE ? unseen[unseen.length - 1] : unseen[0] ?? null;
  const busy = next !== null;

  useEffect(() => {
    if (!busy) setBase(state);
  }, [busy, state]);

  useEffect(() => {
    if (hold) setPlaying(null);
  }, [hold]);

  useEffect(() => {
    if (!state || !next || playing || hold) return;
    const now = latest.current;
    const all = now.steps(next, state);
    const start = Date.now();
    const back = place?.id === next.id ? place.moment : null;
    const moment = back ? catchUp(all, back, start, (step, ms) => Boolean(now.waits?.(next, step.name, state, ms))) : { at: 0, since: start };
    setPlaying({ event: next, steps: all, ...moment });
  }, [state, next, playing, hold, place]);

  useEffect(() => {
    if (!playing) return;
    const { event, steps: all, at, since } = playing;
    const left = Math.max(0, since + all[at].ms - Date.now());
    latest.current.onStep?.(event, all[at].name, left);
    let waited = false;
    let timer = window.setTimeout(function over() {
      const now = latest.current;
      const time = Date.now();
      const holds = (step: Step, ms: number) => Boolean(step !== OVER && now.state && now.waits?.(event, step.name, now.state, ms));
      if (holds(all[at], time - since)) {
        waited = true;
        timer = window.setTimeout(over, LOOK_AGAIN_MS);
        return;
      }
      const next = waited ? { at: at + 1, since: time } : stepOn([...all, OVER], { at, since }, time, holds);
      if (next.at < all.length) setPlaying({ event, steps: all, ...next });
      else {
        setPlace(null);
        setSeen((s) => ({ ...s, id: event.id }));
        setBase((b) => b && now.apply(b, event));
        setPlaying(null);
      }
    }, left);
    return () => window.clearTimeout(timer);
  }, [playing]);

  return useMemo(() => {
    if (!state) return null;
    const skip = () => {
      if (!next) return;
      setPlace(null);
      setSeen((s) => ({ ...s, id: next.id }));
      setBase((b) => b && latest.current.apply(b, next));
      setPlaying(null);
    };
    if (!next || !base) return { event: null, step: '', busy: false, shown: state, before: state, held: false, untold: Infinity, skip };
    if (hold) return { event: null, step: '', busy: true, shown: base, before: base, held: true, untold: next.id, skip };
    const live = playing?.event.id === next.id ? playing : null;
    const all = live?.steps ?? latest.current.steps(next, state);
    const at = live?.at ?? 0;
    const told = all.slice(0, at + 1).some((s) => s.shows);
    return { event: next, step: all[at].name, busy: true, shown: told ? latest.current.apply(base, next) : base, before: base, held: false, untold: next.id, skip };
  }, [state, next, base, playing, hold]);
}
