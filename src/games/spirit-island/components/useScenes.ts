import { useCallback, useEffect, useState } from 'react';
import type { GameState } from '../engine/types';
import { addTable, goOn, newsBetween, scenePages, startReel, type Scene } from '../story';
import type { Line } from '../tableTalk';

/** Lands of a fight that fit on one page, so that everything stays large enough to read. */
export const LANDS_PER_PAGE = { tv: 4, laptop: 2, phone: 1 } as const;
export type ScreenKind = keyof typeof LANDS_PER_PAGE;

/** How long the island is in sight before the next thing happens on it, so that its marks can be read. */
const REST_MS = 2400;

/** What a phone beside a TV gives the TV on top, so that the island is seen again before somebody taps on. */
export const TV_LEAD_MS = 1500;

/**
 * What this screen shows, one thing after the other. While a scene is open, `board` is still the table before it:
 * pieces move and marks appear when people can see them.
 * 'tv elsewhere': a phone beside a TV shows no scenes, but it knows how long they run there.
 */
export function useScenes(state: GameState, show: 'here' | 'tv elsewhere' | 'never'): { scene: Scene | null; id: string; busy: boolean; board: GameState; close: () => void } {
  const on = show !== 'never';
  const [reel, setReel] = useState(() => startReel(state));
  let now = reel;
  // During rendering, so that the island never sees the new table before its scene.
  if (state !== reel.last) now = addTable(reel, state, on);
  else if (!on && reel.waiting.length) now = startReel(state);
  if (now !== reel) setReel(now);

  const { resting, waiting: [first] } = now;
  const plain = first?.scenes.length === 0;
  const scene = resting ? null : first?.scenes[0] ?? null;
  const id = first ? `${first.id}.${first.scenes.length}` : '';
  const close = useCallback(() => setReel(goOn), []);
  useEffect(() => {
    if (first && !resting && plain) close();
    if (!first || !resting) return;
    const timer = window.setTimeout(() => setReel(line => ({ ...line, resting: false })), REST_MS);
    return () => window.clearTimeout(timer);
  }, [first?.id, plain, resting, close]);
  const tvMs = scene && show === 'tv elsewhere' ? scenePages(scene, LANDS_PER_PAGE.tv).reduce((sum, page) => sum + page.ms, TV_LEAD_MS) : 0;
  useEffect(() => {
    if (!tvMs) return;
    const timer = window.setTimeout(close, tvMs);
    return () => window.clearTimeout(timer);
  }, [id, tvMs, close]);
  return { scene, id, busy: Boolean(first), board: now.board ?? state, close };
}

export interface NewsItem extends Line { id: number }

/** News since this screen was opened. */
export function useNews(state: GameState, reader: { seat: string | null; cards: boolean; phases: boolean }): NewsItem[] {
  const [seen, setSeen] = useState<{ last: GameState; news: NewsItem[] }>({ last: state, news: [] });
  if (state !== seen.last) {
    const from = seen.news.at(-1)?.id ?? 0;
    const lines = newsBetween(seen.last, state, reader);
    setSeen({ last: state, news: lines.length ? [...seen.news, ...lines.map((line, i) => ({ ...line, id: from + i + 1 }))].slice(-6) : seen.news });
  }
  return seen.news;
}
