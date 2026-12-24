import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useBiggestText } from '../../hub/useBiggestText';
import { awardsOf, truthOf } from './truth';
import type { BotcGameState } from './types';

/** Anything smaller can't be read from the sofa: then the story gets pages. */
const SIZES = [1.7, 1.55, 1.4, 1.28, 1.17, 1.08, 1, 0.95] as const;
const PAGE_MS = 20_000;

/** Something to clap for: the hero, the best detective, and the best liar. */
export const Awards: React.FC<{ state: BotcGameState; meId: string | null }> = ({ state, meId }) => {
  const list = awardsOf(state, meId);
  return list.length > 0 && (
    <ul className="ct-awards" aria-label="Awards">
      {list.map((a) => <li key={a.title}><i aria-hidden="true">{a.icon}</i><p><b>{a.title}</b>{a.text}</p></li>)}
    </ul>
  );
};

/** When everything is over: what really happened, night by night. `tv`: the awards on top, as big as it fits, and pages that turn by themselves. */
export const TownTruth: React.FC<{ state: BotcGameState; tv?: boolean }> = ({ state, tv }) => {
  const days = useMemo(() => truthOf(state), [state]);
  const list = useRef<HTMLOListElement>(null);
  const pages = useBiggestText(list, tv ? SIZES : null, days);
  const [at, setAt] = useState(0);
  /** Somebody turns the pages: then they stay where they are. */
  const [held, setHeld] = useState(false);
  const page = Math.min(at, pages - 1);
  useEffect(() => {
    if (pages < 2 || held) return;
    const timer = setInterval(() => setAt((n) => (n + 1) % pages), PAGE_MS);
    return () => clearInterval(timer);
  }, [pages, held]);
  useEffect(() => {
    const el = list.current;
    if (!el || !tv) return;
    const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
    el.scrollTo({ left: page * (el.clientWidth + gap), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [page, pages, tv]);
  const turn = (by: number) => { setHeld(true); setAt((page + by + pages) % pages); };
  return (
    <section className="ct-truth" aria-label="What really happened">
      {tv && <Awards state={state} meId={null} />}
      <header>
        <h2>What really happened</h2>
        {pages > 1 && (
          <div className="ct-pages">
            <button type="button" aria-label="Page before" onClick={() => turn(-1)}>◀</button>
            <span>Page {page + 1} of {pages}</span>
            <button type="button" aria-label="Next page" onClick={() => turn(1)}>▶</button>
          </div>
        )}
      </header>
      <ol ref={list}>
        {days.map((d) => (
          <li key={d.id} data-night={d.night || undefined}>
            <h3>{d.night ? '🌙' : '☀️'} {d.title}</h3>
            <ul>
              {d.lines.map((l) => <li key={l.id} data-wrong={l.wrong || undefined}><i aria-hidden="true">{l.icon}</i><span>{l.text}{l.wrong && <em>{l.wrong}</em>}</span></li>)}
            </ul>
          </li>
        ))}
      </ol>
    </section>
  );
};
