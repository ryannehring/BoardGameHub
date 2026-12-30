import { useEffect, useState } from 'react';
import { readingMs } from '../../../hub/autoCloseCutscenes';
import { Moment } from '../../../hub/tableCoach';
import type { NewsItem } from './useScenes';

/** News across the table, one after the other, each for as long as it takes to read. */
export function useMoments(news: readonly NewsItem[], hold: boolean): { banner: React.ReactNode; showing: boolean } {
  const [done, setDone] = useState(news.at(-1)?.id ?? 0);
  const next = news.find(item => item.id > done);
  const words = next ? `${next.title} ${next.text}` : '';
  useEffect(() => {
    if (!next || hold) return;
    // A little longer than the line itself takes, so that two of them do not run together.
    const timer = window.setTimeout(() => setDone(next.id), 1200 + readingMs(words));
    return () => window.clearTimeout(timer);
  }, [next?.id, words, hold]);
  return {
    banner: <Moment id={next?.id ?? done} title={next?.title ?? ''} text={next?.text} theme="forest" hold={hold} />,
    showing: Boolean(next),
  };
}
