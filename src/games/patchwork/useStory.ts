import { useCallback, useEffect, useState } from 'react';
import { beatsOf, type Beat } from './story';
import type { PatchworkState, PlayerId } from './types';

export interface Story {
  /** What is told right now, or null when the table shows how things are. */
  beat: Beat | null;
  /** Goes on, when a pop-up has been closed. */
  next: () => void;
  spaceOf: (id: PlayerId) => number;
  purseOf: (id: PlayerId) => number;
}

/** Tells every move that this page has seen, one thing after the other. What was there before is not told again. */
export function useStory(state: PatchworkState, { meId, scenes, hold }: {
  /** Whose device this is, or null if several people look at it. */
  meId: PlayerId | null;
  /** Pop-ups are on: they stay until they are closed. */
  scenes: boolean;
  /** Something covers the table. */
  hold: boolean;
}): Story {
  const [told, setTold] = useState<{ state: PatchworkState; beats: readonly Beat[] }>({ state, beats: [] });
  let now = told;
  if (told.state !== state) {
    // Nobody looks at a page in the background, and a move that was refused goes back.
    const quiet = document.hidden || state.nextLogId < told.state.nextLogId;
    now = { state, beats: quiet ? [] : [...told.beats, ...beatsOf(told.state, state, meId)] };
    setTold(now);
  }
  const beat = now.beats[0] ?? null;
  const next = useCallback(() => setTold((t) => ({ ...t, beats: t.beats.slice(1) })), []);
  const waits = !beat || hold || (scenes && Boolean(beat.scene));
  useEffect(() => {
    if (waits) return;
    const timer = window.setTimeout(next, beat!.ms);
    return () => window.clearTimeout(timer);
  }, [beat, waits, next]);
  useEffect(() => {
    const leave = () => { if (document.hidden) setTold((t) => ({ ...t, beats: [] })); };
    document.addEventListener('visibilitychange', leave);
    return () => document.removeEventListener('visibilitychange', leave);
  }, []);
  const shown = (id: PlayerId) => now.beats.find((b) => b.id === id);
  return { beat, next, spaceOf: (id) => shown(id)?.at ?? state.players[id].timePos, purseOf: (id) => shown(id)?.purse ?? state.players[id].buttons };
}
