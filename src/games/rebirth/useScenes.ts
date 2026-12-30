import { useEffect, useState } from 'react';
import { readingMs } from '../../hub/autoCloseCutscenes';
import { useMatchMemory } from '../../hub/partyCoach';
import { isMove } from './engine';
import { missionsDrawn, sceneKind, tellMove } from './story';
import type { MoveRecord, RebirthState } from './types';
import { TRAVEL_MS } from './useMapStage';

/*
 * The big moments of a tile: it lands first, with nothing in the way, and then a pop-up tells what came of it.
 */

/** The tile travels to its space, and everybody sees where it lies. */
const LAND_MS = 2000;
/** The pictures want to be looked at as well. */
const LOOK_MS = 500;
/** Whoever drew a secret mission reads it in the pop-up. */
const CARD_MS = 2500;
/** A shared screen is read from the sofa. */
export const sceneMs = (game: RebirthState, move: MoveRecord, tv: boolean): number => {
  const read = LOOK_MS + readingMs(tellMove(game, move, null)) + CARD_MS * missionsDrawn(game, move);
  return tv ? Math.max(5000, Math.round(read * 1.3)) : Math.max(4000, read);
};

const PLAIN_MS = 2400;
const AFTER_SCENE_MS = 1500;
/**
 * How long the table looks at the newest tile before a computer player places the next one. In a room it is the
 * time of the pop-up on the other screens, however quickly somebody closes it here. Without a big screen the maps
 * on the phones go to the tile first.
 */
export function computerWaitMs(game: RebirthState, room: { tv: boolean } | null, shown: boolean): number {
  const move = game.log.find(isMove);
  const travel = room && !room.tv ? TRAVEL_MS : 0;
  if (!move || !sceneKind(game, move)) return PLAIN_MS + travel;
  if (room) return LAND_MS + travel + sceneMs(game, move, room.tv) + AFTER_SCENE_MS;
  return shown ? AFTER_SCENE_MS : PLAIN_MS;
}

/** Whoever comes back to a match that went on without them sees only the newest. */
const MOST_WAITING = 2;

/**
 * `busy`: something is on the screen, or about to be. `silent`: a phone beside the TV keeps the time of the
 * pop-ups there and shows only the one that nobody else may read, a secret mission of the player in `seat`.
 * `onTheWay`: the map of this device is still going to the tile.
 */
export function useScenes(game: RebirthState | null, matchId: string, { show, tv, silent, onTheWay, seat }: { show: boolean; tv: boolean; silent: boolean; onTheWay: boolean; seat: number | null }) {
  const moves = game?.log.filter(isMove) ?? [];
  const newest = moves[0]?.n ?? 0;
  // A page that has just been opened starts with the next tile.
  const [seen, save] = useMatchMemory('rebirth.seen', matchId, newest);
  const [landed, setLanded] = useState<string | null>(null);

  const waiting = game && show ? moves.filter((m) => m.n > seen && sceneKind(game, m)).reverse() : [];
  const next = waiting.length > MOST_WAITING ? waiting[waiting.length - 1]! : waiting[0] ?? null;
  const key = next && `${matchId} ${next.n}`;
  const due = Boolean(key) && landed !== key;
  // The same seed can be played once more, and tiles without a pop-up are done as soon as they lie there.
  const settled = newest < seen || (newest > seen && !next);
  useEffect(() => { if (settled) save(newest); }, [settled, newest]);

  useEffect(() => {
    if (!due || onTheWay) return;
    const timer = window.setTimeout(() => setLanded(key), LAND_MS);
    return () => window.clearTimeout(timer);
  }, [due, key, onTheWay]);

  const open = next && !due ? next : null;
  const ms = game && open ? sceneMs(game, open, tv || silent) : 0;
  const n = open?.n;
  const hidden = silent && !(game && open && open.seat === seat && missionsDrawn(game, open) > 0);
  useEffect(() => {
    if (!hidden || n === undefined) return;
    const timer = window.setTimeout(() => save(n), ms);
    return () => window.clearTimeout(timer);
  }, [hidden, n, ms]);

  return { move: hidden ? null : open, ms, busy: Boolean(next), close: () => { if (n !== undefined) save(n); } };
}
