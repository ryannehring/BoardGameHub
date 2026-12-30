import { useCallback, useEffect, useRef, useState } from 'react';
import { readingMs } from '../../hub/autoCloseCutscenes';
import { diceClock } from './dice';
import type { HothState } from './hothEngine';
import { arrive, closeBeat, isSettled, rested, startReel, type Beat, type ReelRules, type Trail } from './reel';
import { newsStory, rollStory, type Reader } from './story';

/** The eye follows a step of somebody else before the next one comes. */
const REST_MS = 1100;

/** A scene stays open this long after its last word has appeared. */
export const tellMs = (text: string): number => Math.max(2800, readingMs(text));

/** How long a pop-up takes on the TV. The phones in the room wait as long, and give nothing away. */
export function beatMs(beat: Beat, after: HothState, reader: Reader): number {
  if (beat.kind === 'news') {
    const { title, text } = newsStory(after, beat.news, reader);
    return tellMs(`${title} ${text}`);
  }
  return diceClock(beat.roll).end + tellMs(rollStory(after, beat.roll, reader).text);
}

export interface Show {
  /** The table that may be shown now. */
  view: HothState;
  /** What is told before the next table, and the table it leads to. */
  beat: Beat | null;
  after: HothState;
  /** This screen has caught up with the match. */
  settled: boolean;
  trail: readonly Trail[];
  close: () => void;
}

/** What this screen shows, a little behind the match. After a reload it starts with the table as it is. */
export function useShow(live: HothState, rules: Omit<ReelRules, 'hurry'>): Show {
  const latest = useRef(rules);
  latest.current = rules;
  const [kept, setKept] = useState(() => startReel(live));
  const reel = arrive(kept, live, { ...rules, hurry: typeof document !== 'undefined' && document.hidden });
  if (reel !== kept) setKept(reel);

  const { view, resting, beats, coming, trail } = reel;
  useEffect(() => {
    if (!resting) return;
    const timer = window.setTimeout(() => setKept((now) => rested(now, latest.current)), REST_MS);
    return () => window.clearTimeout(timer);
  }, [resting, view]);

  const beat = beats[0] ?? null;
  const close = useCallback(() => setKept((now) => closeBeat(now, latest.current)), []);
  useEffect(() => {
    // Somebody has turned the pop-ups off while one was open.
    if (beat && !rules.scenes) setKept((now) => closeBeat(now, latest.current));
  }, [beat, rules.scenes]);

  return { view, beat, after: coming[0] ?? view, settled: isSettled(reel), trail, close };
}
