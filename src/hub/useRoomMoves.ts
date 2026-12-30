import { useCallback, useLayoutEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { createInstantMoves } from './instantMoves';
import { commitRoomMove, type CanReplayMove, type GameType, type RoomSyncPayload } from './lanSync';

export type GameStateSetter<T> = Dispatch<SetStateAction<T | null>>;

const SAVE_TIMEOUT_MS = 12000;
/** What somebody taps while the Wi-Fi is gone waits this long for it to come back. */
const GIVE_UP_MS = 10 * 60_000;
/** No answer for this long, and the player hears that their tap is still on this phone. */
const SLOW_MS = 3000;

/** Waits a moment, or until the phone says that it is online again. */
function pause(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      window.removeEventListener('online', done);
      signal?.removeEventListener('abort', done);
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(done, ms);
    window.addEventListener('online', done);
    signal?.addEventListener('abort', done);
  });
}

/**
 * Keeps trying until there is an answer, because a tap that was shown as done must not get lost.
 * `onStuck` hears whether it is still on this device after a while.
 */
export async function keepTrying<R extends { offline?: boolean }>(
  attempt: (signal: AbortSignal) => Promise<R>, onStuck: (stuck: boolean) => void, room?: AbortSignal
): Promise<R> {
  const since = Date.now();
  const slow = setTimeout(() => onStuck(true), SLOW_MS);
  try {
    for (let wait = 700; ; wait = Math.min(wait * 1.6, 4000)) {
      const save = new AbortController();
      const stop = () => save.abort();
      room?.addEventListener('abort', stop);
      // The board on screen waits for this save, so a dead connection must not hold it forever.
      const timeout = setTimeout(stop, SAVE_TIMEOUT_MS);
      const result = await attempt(save.signal).finally(() => {
        clearTimeout(timeout);
        room?.removeEventListener('abort', stop);
      });
      if (!result.offline || room?.aborted || Date.now() - since > GIVE_UP_MS) return result;
      onStuck(true);
      await pause(wait, room);
      if (room?.aborted) return result;
    }
  } finally {
    clearTimeout(slow);
    onStuck(false);
  }
}

/** Keep the revision beside the board shown on screen. Room writes happen in event handlers,
 * outside React state updaters, which React can invoke more than once. */
export function useRoomMoves<T>(
  roomId: string | null,
  gameType: GameType,
  clientId: string,
  showSnapshot: (snapshot: RoomSyncPayload<T>, focusSeat?: boolean) => void,
  setError: (error: string | null) => void,
  setLocalState?: GameStateSetter<T>
) {
  const [board, setBoard] = useState<RoomSyncPayload<T> | null>(null);
  const [unsent, setUnsent] = useState(false);
  const count = useRef(0);
  const latest = useRef<RoomSyncPayload<T> | null>(null);
  const connection = useRef<AbortController | null>(null);

  const acceptRef = useRef<(snapshot: RoomSyncPayload<T>) => void>(() => {});
  const [instant] = useState(() =>
    createInstantMoves<T>({
      latest: () => latest.current,
      commit: (base, update, canReplay) => {
        const moveId = `${clientId}-${Date.now().toString(36)}-${count.current++}`;
        return keepTrying((signal) => commitRoomMove(base, clientId, update, canReplay, signal, moveId), setUnsent, connection.current?.signal);
      },
      accept: (snapshot) => acceptRef.current(snapshot),
      show: showSnapshot,
      setError,
    })
  );

  useLayoutEffect(() => {
    const controller = new AbortController();
    connection.current = controller;
    if (!roomId) {
      latest.current = null;
      setBoard(null);
    }
    return () => {
      controller.abort();
      instant.reset();
    };
  }, [roomId, instant]);

  const applySnapshot = useCallback((incoming: RoomSyncPayload<T>, focusSeat = false, entering = false) => {
    const previous = latest.current;
    // An HTTP reply from a table we left can arrive during the next game.
    if (!entering && (!previous || previous.instanceId !== incoming.instanceId)) return;
    if (!incoming.instanceId || incoming.gameType !== gameType) {
      setError('This room has been closed. Ask for a new link, or open a new room.');
      return;
    }
    if (previous?.instanceId === incoming.instanceId &&
        (incoming.version < previous.version || (incoming.version === previous.version && !focusSeat))) {
      return;
    }
    latest.current = incoming;
    setBoard(incoming);
    // Our own move is already on screen: wait until it is saved, or it would flicker away and back.
    if (!entering && !focusSeat && incoming.phase === 'playing' && instant.pending()) return;
    if (instant.pending()) instant.reset();
    showSnapshot(incoming, focusSeat || (previous?.phase === 'lobby' && incoming.phase === 'playing'));
  }, [gameType, showSnapshot, setError, instant]);
  acceptRef.current = applySnapshot;

  const enterRoom = useCallback((snapshot: RoomSyncPayload<T>, focusSeat = false) => {
    applySnapshot(snapshot, focusSeat, true);
  }, [applySnapshot]);

  /** `quiet`: a computer player's move, which another device may have made already. */
  const mutateShared = useCallback((update: (state: T) => T, canReplay?: CanReplayMove<T>, quiet = false) => {
    if (!roomId) {
      setError(null);
      setLocalState?.(state => {
        if (state === null) return state;
        try {
          return update(state);
        } catch (error) {
          // An illegal move leaves the board as it is, the same as in a room.
          console.warn(error);
          return state;
        }
      });
      return;
    }
    const signal = connection.current?.signal;
    if (!board || board.roomId !== roomId || !signal || signal.aborted) return;
    setError(null);
    instant.move(update, canReplay, quiet);
  }, [roomId, board, setError, setLocalState, instant]);

  return { applySnapshot, enterRoom, mutateShared, unsent, roomInstanceId: board?.instanceId };
}
