import { useCallback, useLayoutEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { commitRoomMove, type CanReplayMove, type GameType, type RoomSyncPayload } from './lanSync';

export type GameStateSetter<T> = Dispatch<SetStateAction<T | null>>;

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
  const latest = useRef<RoomSyncPayload<T> | null>(null);
  const connection = useRef<AbortController | null>(null);

  useLayoutEffect(() => {
    const controller = new AbortController();
    connection.current = controller;
    if (!roomId) {
      latest.current = null;
      setBoard(null);
    }
    return () => controller.abort();
  }, [roomId]);

  const applySnapshot = useCallback((incoming: RoomSyncPayload<T>, focusSeat = false, entering = false) => {
    const previous = latest.current;
    // An HTTP reply from a table we left can arrive during the next game.
    if (!entering && (!previous || previous.instanceId !== incoming.instanceId)) return;
    if (!incoming.instanceId || incoming.gameType !== gameType) {
      setError('This table has closed or changed. Return to the hub to choose a room.');
      return;
    }
    if (previous?.instanceId === incoming.instanceId &&
        (incoming.version < previous.version || (incoming.version === previous.version && !focusSeat))) {
      return;
    }
    latest.current = incoming;
    setBoard(incoming);
    showSnapshot(incoming, focusSeat || (previous?.phase === 'lobby' && incoming.phase === 'playing'));
  }, [gameType, showSnapshot, setError]);

  const enterRoom = useCallback((snapshot: RoomSyncPayload<T>, focusSeat = false) => {
    applySnapshot(snapshot, focusSeat, true);
  }, [applySnapshot]);

  const mutateShared = useCallback((update: (state: T) => T, canReplay?: CanReplayMove<T>) => {
    if (!roomId) {
      setLocalState?.(state => state === null ? state : update(state));
      return;
    }
    const signal = connection.current?.signal;
    if (!board || board.roomId !== roomId || !signal || signal.aborted) return;
    setError(null);
    void commitRoomMove(board, clientId, update, canReplay, signal).then(result => {
      if (signal.aborted) return;
      if (result.snapshot) applySnapshot(result.snapshot);
      if (result.error) setError(result.error);
    });
  }, [roomId, board, clientId, applySnapshot, setError, setLocalState]);

  return { applySnapshot, enterRoom, mutateShared, roomInstanceId: board?.instanceId };
}
