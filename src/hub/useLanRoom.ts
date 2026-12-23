import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  claimSeatInGame,
  createGameLobby,
  fetchRoomState,
  GameType,
  getClientId,
  joinLanLobby,
  kickLanLobbyMember,
  leaveLanLobby,
  LobbyState,
  RoomSyncPayload,
  sanitizeRoomCode,
  setUrlParams,
  startLanLobbyGame,
  subscribeToRoom,
  updateLobbyMember,
  updateLobbySettings,
} from './lanSync';
import { useRoomMoves, type GameStateSetter } from './useRoomMoves';

export interface UseLanRoomOptions<TState> {
  gameType: GameType;
  initialRoomCode: string | null;
  maxPlayers?: number;
  /** When true, auto-opening ?room=CODE subscribes as a spectator/TV screen without joining as a player member. */
  spectatorAutoJoin?: boolean;
  setLocalState?: GameStateSetter<TState>;
  onStateSync: (state: TState | null, payload: RoomSyncPayload<TState>, isInitialOrStart: boolean) => void;
}

/**
 * Reusable LAN multiplayer room hook for any board game added to BoardGameHub.
 * Handles auto-joining from ?room= URLs, room subscriptions, version tracking,
 * seat ownership, lobby updates, and synced state pushes.
 */
export function useLanRoom<TState>({
  gameType,
  initialRoomCode,
  maxPlayers,
  spectatorAutoJoin = false,
  setLocalState,
  onStateSync,
}: UseLanRoomOptions<TState>) {
  const clientIdRef = useRef<string>(getClientId());
  const onStateSyncRef = useRef(onStateSync);
  onStateSyncRef.current = onStateSync;

  const [roomId, setRoomId] = useState<string | null>(null);
  const [phase, setPhase] = useState<'lobby' | 'playing' | null>(null);
  const [lobby, setLobby] = useState<LobbyState | null>(null);
  const [seatOwners, setSeatOwners] = useState<Record<string, string>>({});
  const [connected, setConnected] = useState(false);
  const [clientsCount, setClientsCount] = useState(1);
  const [error, setError] = useState<string | null>(null);

  const clientId = clientIdRef.current;

  const controlledPlayerId = useMemo<string | null>(() => {
    if (!roomId) return null;
    for (const [pid, ownerCid] of Object.entries(seatOwners)) {
      if (ownerCid === clientId) return pid;
    }
    return null;
  }, [roomId, seatOwners, clientId]);

  // The name as typed. It stays on this screen while saving, so letters never wait for the server.
  const typedNameRef = useRef<string | null>(null);
  const serverLobbyRef = useRef<LobbyState | null>(null);

  const patchMe = useCallback(
    (lobby: LobbyState | null, patch: Partial<LobbyState['members'][number]>): LobbyState | null =>
      lobby && {
        ...lobby,
        members: lobby.members.map((m) =>
          m.clientId === clientId ? { ...m, ...patch, meta: patch.meta ? { ...m.meta, ...patch.meta } : m.meta } : m
        ),
      },
    [clientId]
  );

  const showSnapshot = useCallback(
    (payload: RoomSyncPayload<TState>, isInitialOrStart = false) => {
      setClientsCount(payload.connectedClients || 1);
      setPhase(payload.phase);
      serverLobbyRef.current = payload.lobby;
      const typed = typedNameRef.current;
      setLobby(typed === null ? payload.lobby : patchMe(payload.lobby, { name: typed }));
      setSeatOwners(payload.seatOwners || {});
      onStateSyncRef.current(
        payload.phase === 'playing' ? payload.state : null,
        payload,
        isInitialOrStart
      );
    },
    [patchMe]
  );

  const { applySnapshot, enterRoom, mutateShared, roomInstanceId } = useRoomMoves(
    roomId, gameType, clientId, showSnapshot, setError, setLocalState
  );

  // Auto-join when launched with ?room=CODE
  useEffect(() => {
    if (!initialRoomCode) return;
    let alive = true;
    fetchRoomState<TState>(initialRoomCode).then(async (existing) => {
      if (!alive || !existing || existing.gameType !== gameType) return;
      if (existing.phase === 'lobby' && !spectatorAutoJoin) {
        const res = await joinLanLobby<TState>(initialRoomCode, clientId);
        if (!alive || !res.data) return;
        setRoomId(res.data.roomId);
        setUrlParams(gameType, res.data.roomId);
        enterRoom(res.data, true);
      } else if (existing.phase === 'lobby' && spectatorAutoJoin) {
        setRoomId(existing.roomId);
        setUrlParams(gameType, existing.roomId);
        enterRoom(existing, true);
      } else if (existing.phase === 'playing' && existing.state) {
        setRoomId(existing.roomId);
        setUrlParams(gameType, existing.roomId);
        enterRoom(existing, true);
      }
    });
    return () => {
      alive = false;
    };
  }, [initialRoomCode, gameType, clientId, spectatorAutoJoin, enterRoom]);

  // Subscribe only while in the same room instance.
  useEffect(() => {
    if (!roomId || !roomInstanceId) {
      setConnected(false);
      setClientsCount(1);
      return;
    }
    return subscribeToRoom<TState>(roomId, {
      onSync: (payload) => {
        setClientsCount(payload.connectedClients || 1);
        applySnapshot(payload);
      },
      onPresence: (count) => setClientsCount(count || 1),
      onStatusChange: (isConn) => setConnected(isConn),
    }, roomInstanceId);
  }, [roomId, roomInstanceId, applySnapshot]);

  const createLobby = useCallback(
    async (
      rawCode: string,
      hostName: string,
      settings?: Record<string, unknown>,
      extra?: { useBlightedIslandCard?: boolean; terrainId?: string; hostAsDisplay?: boolean }
    ) => {
      setError(null);
      const code = sanitizeRoomCode(rawCode);
      const res = await createGameLobby<TState>({
        roomId: code,
        clientId,
        name: hostName.trim() || 'Player 1',
        gameType,
        maxPlayers,
        hostAsDisplay: extra?.hostAsDisplay,
        useBlightedIslandCard: extra?.useBlightedIslandCard,
        terrainId: extra?.terrainId,
        settings,
      });
      if (res.error || !res.data) {
        setError(res.error || 'Failed to create lobby');
        return false;
      }
      setRoomId(code);
      setUrlParams(gameType, code);
      enterRoom(res.data, true);
      return true;
    },
    [clientId, gameType, maxPlayers, enterRoom]
  );

  const joinRoom = useCallback(
    async (rawCode: string, playerName: string) => {
      setError(null);
      const code = sanitizeRoomCode(rawCode);
      const existing = await fetchRoomState<TState>(code);
      if (!existing) {
        setError('Room not found.');
        return false;
      }
      if (existing.gameType !== gameType) {
        setError(`Room ${code} is playing a different game (${existing.gameType}).`);
        return false;
      }
      if (existing.phase === 'lobby') {
        const res = await joinLanLobby<TState>(code, clientId, playerName);
        if (res.error || !res.data) {
          setError(res.error || 'Could not join lobby');
          return false;
        }
        setRoomId(code);
        setUrlParams(gameType, code);
        enterRoom(res.data, true);
      } else {
        setRoomId(code);
        setUrlParams(gameType, code);
        enterRoom(existing, true);
      }
      return true;
    },
    [clientId, gameType, enterRoom]
  );

  const nameTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingNameRef = useRef<string | null>(null);

  const flushPendingName = useCallback(async () => {
    if (nameTimerRef.current) {
      clearTimeout(nameTimerRef.current);
      nameTimerRef.current = null;
    }
    const name = pendingNameRef.current;
    pendingNameRef.current = null;
    if (name === null || !roomId) return;
    const res = await updateLobbyMember<TState>(roomId, clientId, { name });
    if (res.error) {
      setError(res.error);
      typedNameRef.current = null;
      setLobby(serverLobbyRef.current);
    }
    else if (res.data) applySnapshot(res.data);
  }, [roomId, clientId, applySnapshot]);

  useEffect(() => () => {
    if (nameTimerRef.current) clearTimeout(nameTimerRef.current);
  }, []);

  const updateMember = useCallback(
    async (patch: Parameters<typeof updateLobbyMember<TState>>[2]) => {
      if (!roomId) return;
      const keys = Object.keys(patch) as Array<keyof typeof patch>;
      if (keys.length === 1 && keys[0] === 'name' && typeof patch.name === 'string') {
        pendingNameRef.current = patch.name;
        typedNameRef.current = patch.name;
        setLobby((cur) => patchMe(cur, { name: patch.name }));
        if (nameTimerRef.current) clearTimeout(nameTimerRef.current);
        nameTimerRef.current = setTimeout(() => {
          void flushPendingName();
        }, 250);
        return;
      }
      if (nameTimerRef.current) {
        clearTimeout(nameTimerRef.current);
        nameTimerRef.current = null;
      }
      const merged =
        pendingNameRef.current !== null && patch.name === undefined
          ? { ...patch, name: pendingNameRef.current }
          : patch;
      pendingNameRef.current = null;
      setError(null);
      // Show the choice now, unless another player may already hold it.
      if (!merged.uniqueMetaKey) {
        const { name, ready, meta } = merged;
        if (name !== undefined) typedNameRef.current = name;
        const shown = { ...(name !== undefined && { name }), ...(ready !== undefined && { ready }), ...(meta && { meta }) };
        setLobby((cur) => patchMe(cur, shown));
      }
      const res = await updateLobbyMember<TState>(roomId, clientId, merged);
      if (res.error) {
        setError(res.error);
        typedNameRef.current = null;
        setLobby(serverLobbyRef.current);
      }
      else if (res.data) {
        applySnapshot(res.data);
      }
    },
    [roomId, clientId, applySnapshot, flushPendingName, patchMe]
  );

  const updateSettings = useCallback(
    async (
      settings: Record<string, unknown>,
      extra?: { useBlightedIslandCard?: boolean; terrainId?: string }
    ) => {
      if (!roomId) return;
      const res = await updateLobbySettings<TState>(
        roomId,
        clientId,
        extra?.useBlightedIslandCard,
        extra?.terrainId,
        settings
      );
      if (res.error) setError(res.error);
      else if (res.data) {
        applySnapshot(res.data);
      }
    },
    [roomId, clientId, applySnapshot]
  );

  const startGame = useCallback(
    async (initialState: TState, owners: Record<string, string>) => {
      if (!roomId) return false;
      await flushPendingName();
      const res = await startLanLobbyGame(roomId, clientId, initialState, owners);
      if (res.error || !res.data) {
        setError(res.error || 'Could not start game');
        return false;
      }
      applySnapshot(res.data, true);
      return true;
    },
    [roomId, clientId, applySnapshot, flushPendingName]
  );

  const claimSeat = useCallback(
    async (playerId: string, force = false) => {
      if (!roomId) return;
      const res = await claimSeatInGame<TState>(roomId, clientId, playerId, force);
      if (res.error) setError(res.error);
      else if (res.data) {
        applySnapshot(res.data, true);
      }
    },
    [roomId, clientId, applySnapshot]
  );

  const kickMember = useCallback(
    async (targetClientId: string) => {
      if (!roomId) return;
      const res = await kickLanLobbyMember<TState>(roomId, clientId, targetClientId);
      if (res.error) setError(res.error);
      else if (res.data) applySnapshot(res.data);
    },
    [roomId, clientId, applySnapshot]
  );

  const leaveRoom = useCallback(async () => {
    if (nameTimerRef.current) {
      clearTimeout(nameTimerRef.current);
      nameTimerRef.current = null;
    }
    pendingNameRef.current = null;
    typedNameRef.current = null;
    if (roomId && phase === 'lobby') {
      await leaveLanLobby(roomId, clientId);
    }
    setRoomId(null);
    setPhase(null);
    setLobby(null);
    setSeatOwners({});
    setError(null);
    setUrlParams(gameType, null);
  }, [roomId, phase, clientId, gameType]);

  const pushState = useCallback((nextState: TState) => {
    if (roomId) mutateShared(() => nextState);
  }, [roomId, mutateShared]);

  return {
    clientId,
    roomId,
    phase,
    lobby,
    seatOwners,
    controlledPlayerId,
    connected,
    clientsCount,
    error,
    setError,
    createLobby,
    joinRoom,
    updateMember,
    updateSettings,
    kickMember,
    startGame,
    claimSeat,
    leaveRoom,
    pushState,
    mutateShared,
  };
}
