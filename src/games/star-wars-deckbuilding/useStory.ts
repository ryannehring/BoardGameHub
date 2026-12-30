import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { readingMs } from '../../hub/autoCloseCutscenes';
import { useMatchMemory } from '../../hub/partyCoach';
import { isFight } from './tell';
import type { Faction, GameActionEvent, StarWarsDeckState } from './types';

/** Whoever comes back after a while gets the end of the story, not all of it. */
const LAST_FIGHTS = 3;
const LAST_NEWS = 4;
/** Somebody is reading a card, or the phone lies there with a dark screen: the fight waits for them. */
const elsewhere = () => document.hidden || document.querySelector('dialog[open]') !== null;

interface StoryOptions {
  scenes: boolean;
  /** Whose moves need no message: they have just made them here. */
  mine: Faction | null;
  /** Nobody needs messages, such as two people side by side. */
  silent: boolean;
}

export interface Story {
  /** The fight on the screen. */
  fight: GameActionEvent | null;
  closeFight: () => void;
  /** Fights this screen still has to show, also while they wait for somebody who reads. */
  fightsLeft: number;
  /** What somebody else has just done, for the small picture message. */
  news: readonly GameActionEvent[];
}

/**
 * Tells everything once: fights as scenes, one after the other, everything else as a small message. A new
 * match starts from its own beginning, and after a reload nothing plays twice.
 */
export function useStory(state: StarWarsDeckState, { scenes, mine, silent }: StoryOptions): Story {
  const events = state.recentEvents;
  const newest = events[events.length - 1]?.id ?? 0;
  const [saved, save] = useMatchMemory('bgh.star-wars-deckbuilding.seen', String(state.seed), newest);
  const seen = Math.min(saved, newest);
  const latest = useRef(save);
  latest.current = save;

  const fights = useMemo(() => (scenes ? events.filter((e) => e.id > seen && isFight(e)).slice(-LAST_FIGHTS) : []), [events, seen, scenes]);
  const next = fights[0] ?? null;
  useEffect(() => {
    if (!next && saved !== newest) latest.current(newest);
  }, [next, saved, newest]);

  const [opened, setOpened] = useState(0);
  useEffect(() => {
    if (!next || opened === next.id) return;
    let timer = 0;
    const open = () => {
      if (elsewhere()) timer = window.setTimeout(open, 400);
      else setOpened(next.id);
    };
    open();
    return () => window.clearTimeout(timer);
  }, [next, opened]);
  const fight = next && opened === next.id ? next : null;
  const closeFight = useCallback(() => { if (fight) latest.current(fight.id); }, [fight]);

  const startSeen = useRef({ seed: state.seed, id: seen });
  if (startSeen.current.seed !== state.seed) startSeen.current = { seed: state.seed, id: seen };
  const handled = useRef<{ seed: number; ids: Set<number> }>({ seed: state.seed, ids: new Set() });
  if (handled.current.seed !== state.seed) handled.current = { seed: state.seed, ids: new Set() };
  const [news, setNews] = useState<readonly GameActionEvent[]>([]);
  useEffect(() => {
    if (fight) handled.current.ids.add(fight.id);
  }, [fight]);
  useEffect(() => {
    const queued = new Set(fights.map((e) => e.id));
    const fresh: GameActionEvent[] = [];
    for (const e of events) {
      if (e.id <= startSeen.current.id || handled.current.ids.has(e.id)) continue;
      if (scenes && isFight(e)) {
        // Defer queued fights so turning scenes off before they open still reports them as news.
        if (!queued.has(e.id)) handled.current.ids.add(e.id);
        continue;
      }
      handled.current.ids.add(e.id);
      if (e.faction !== mine || e.kind === 'base-trigger') fresh.push(e);
    }
    if (fresh.length > 0 && !silent) setNews(fresh.slice(-LAST_NEWS));
  }, [events, fights, newest, state.seed, scenes, mine, silent]);
  // What came before a fight has been told by then.
  useEffect(() => { if (fight) setNews((now) => now.filter((e) => e.id > fight.id)); }, [fight]);
  useEffect(() => {
    if (news.length === 0 || fight) return;
    const timer = window.setTimeout(() => setNews([]), readingMs(news.map((e) => `${e.title} ${e.detail}`).join(' ')));
    return () => window.clearTimeout(timer);
  }, [news, fight]);

  return { fight, closeFight, fightsLeft: fights.length, news: fight ? [] : news };
}
