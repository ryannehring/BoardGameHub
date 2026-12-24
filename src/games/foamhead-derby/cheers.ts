import { useCallback, useEffect, useRef, useState } from 'react';
import type { MascotId } from './types';

/* What the crowd does: cheers floating over the stadium, and the card held up for a drumroll. */

/** One player cheering for one mascot. Tapping on makes it count up instead of filling the screen. */
export interface Cheer {
  id: number;
  name: string;
  color: string;
  mascot: MascotId;
  count: number;
  /** Which place in the crowd it takes, from 0. */
  slot: number;
  /** On its way out. */
  gone?: boolean;
}

const SLOTS = 6;
const SHOWN_MS = 3000;
const LEAVING_MS = 450;

export type CheerCounts = Partial<Record<MascotId, number>>;

export function useCheers(): { cheers: readonly Cheer[]; cheered: CheerCounts; addCheer: (name: string, color: string, mascot: MascotId, count: number) => void } {
  const [cheers, setCheers] = useState<readonly Cheer[]>([]);
  const [cheered, setCheered] = useState<CheerCounts>({});
  const live = useRef(new Map<string, { cheer: Cheer; timer: number }>());
  const nextId = useRef(1);

  useEffect(() => {
    const all = live.current;
    return () => all.forEach((c) => window.clearTimeout(c.timer));
  }, []);

  const addCheer = useCallback((name: string, color: string, mascot: MascotId, count: number) => {
    const all = live.current;
    const key = `${name}-${mascot}`;
    const show = () => setCheers([...all.values()].map((c) => c.cheer));
    const old = all.get(key);
    if (old) window.clearTimeout(old.timer);
    let slot = old?.cheer.slot;
    if (slot === undefined) {
      const taken = new Set([...all.values()].map((c) => c.cheer.slot));
      slot = Array.from({ length: SLOTS }, (_, i) => i).find((i) => !taken.has(i));
      if (slot === undefined) {
        // A full crowd: the one that has been up longest makes room.
        const [first, longest] = [...all.entries()][0];
        window.clearTimeout(longest.timer);
        all.delete(first);
        slot = longest.cheer.slot;
      }
    }
    const cheer: Cheer = { id: old?.cheer.id ?? nextId.current++, name, color, mascot, count: (old?.cheer.count ?? 0) + count, slot };
    const leave = () => {
      all.set(key, { cheer: { ...cheer, gone: true }, timer: window.setTimeout(() => { all.delete(key); show(); }, LEAVING_MS) });
      show();
    };
    all.set(key, { cheer, timer: window.setTimeout(leave, SHOWN_MS) });
    show();
    setCheered((c) => ({ ...c, [mascot]: (c[mascot] ?? 0) + 1 }));
  }, []);

  return { cheers, cheered, addCheer };
}

/** Holding a card this long already was the drumroll, so the flip goes straight to the turn. */
const DRUMROLL_MS = 700;
/** A phone that is still holding says so every few seconds. Silence means it lost its connection. */
const SILENT_MS = 12_000;
/** The flip follows right behind letting go: keep the card up, so it doesn't drop in between. */
const LINGER_MS = 900;

/** The player holding the next card up in the air, if any. */
export function useDrumroll(sound: (size: number) => void): {
  holder: string | null; setHold: (playerId: string, on: boolean) => void; drop: () => void; wasHeld: () => boolean;
} {
  const [holder, setHolder] = useState<{ id: string; heard: number } | null>(null);
  const hold = useRef({ since: 0, for: 0, ended: 0 });
  const play = useRef(sound);
  play.current = sound;

  const setHold = useCallback((playerId: string, on: boolean) => {
    const h = hold.current;
    if (on) {
      if (!h.since) hold.current = { since: Date.now(), for: 0, ended: 0 };
      setHolder({ id: playerId, heard: Date.now() });
    } else if (h.since) {
      hold.current = { since: 0, for: Date.now() - h.since, ended: Date.now() };
      window.setTimeout(() => { if (!hold.current.since) setHolder(null); }, LINGER_MS);
    }
  }, []);
  const drop = useCallback(() => {
    hold.current.since = 0;
    setHolder(null);
  }, []);
  const wasHeld = useCallback(() => hold.current.for >= DRUMROLL_MS && Date.now() - hold.current.ended < 3000, []);

  const id = holder?.id ?? null;
  useEffect(() => {
    if (!id) return;
    play.current(1);
    const roll = window.setInterval(() => play.current(1), 1000);
    return () => window.clearInterval(roll);
  }, [id]);
  useEffect(() => {
    if (!holder) return;
    const quiet = window.setTimeout(drop, SILENT_MS);
    return () => window.clearTimeout(quiet);
  }, [holder, drop]);

  return { holder: id, setHold, drop, wasHeld };
}
