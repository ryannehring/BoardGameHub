import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  claimSeatInGame,
  createGameLobby,
  fetchRoomState,
  GameType,
  getClientId,
  joinLanLobby,
  leaveLanLobby,
  LobbyState,
  pushRoomState,
  RoomSyncPayload,
  sanitizeRoomCode,
  setUrlParams,
  startLanLobbyGame,
  subscribeToRoom,
  updateLobbyMember,
  updateLobbySettings,
} from './lanSync';

export interface UseLanRoomOptions<TState> {
  gameType: GameType;
  initialRoomCode: string | null;
  maxPlayers?: number;
  onStateSync: (state: TState | null, payload: RoomSyncPayload<TState>, isInitialOrStart: boolean) => void;
}

/**
 * Reusable LAN multiplayer room hook for any board game added to BoardGameHub.
 * Handles auto-joining from ?room= URLs, SSE subscriptions, version tracking,
 * seat ownership, lobby updates, and synced state pushes.
 */
export function useLanRoom<TState>({
  gameType,
  initialRoomCode,
  maxPlayers,
  onStateSync,
}: UseLanRoomOptions<TState>) {
  const clientIdRef = useRef<string>(getClientId());
  const lastVersionRef = useRef<number>(0);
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

  const applySnapshot = useCallback(
    (payload: RoomSyncPayload<TState>, isInitialOrStart = false) => {
      setClientsCount(payload.connectedClients || 1);
      setPhase(payload.phase);
      setLobby(payload.lobby);
      setSeatOwners(payload.seatOwners || {});
      onStateSyncRef.current(
        payload.phase === 'playing' ? payload.state : null,
        payload,
        isInitialOrStart
      );
    },
    []
  );

  // Auto-join when launched with ?room=CODE
  useEffect(() => {
    if (!initialRoomCode) return;
    let alive = true;
    fetchRoomState<TState>(initialRoomCode).then(async (existing) => {
      if (!alive || !existing || existing.gameType !== gameType) return;
      if (existing.phase === 'lobby') {
        const res = await joinLanLobby<TState>(initialRoomCode, clientId);
        if (!alive || !res.data) return;
        lastVersionRef.current = res.data.version;
        setRoomId(res.data.roomId);
        setUrlParams(gameType, res.data.roomId);
        applySnapshot(res.data, true);
      } else if (existing.phase === 'playing' && existing.state) {
        lastVersionRef.current = existing.version;
        setRoomId(existing.roomId);
        setUrlParams(gameType, existing.roomId);
        applySnapshot(existing, true);
      }
    });
    return () => {
      alive = false;
    };
  }, [initialRoomCode, gameType, clientId, applySnapshot]);

  // SSE subscription while in a room
  useEffect(() => {
    if (!roomId) {
      setConnected(false);
      setClientsCount(1);
      return;
    }
    return subscribeToRoom<TState>(roomId, {
      onSync: (payload) => {
        setClientsCount(payload.connectedClients || 1);
        if (payload.clientId === clientId && payload.version <= lastVersionRef.current) {
          return;
        }
        const enteringPlay = phase === 'lobby' && payload.phase === 'playing';
        lastVersionRef.current = payload.version;
        applySnapshot(payload, enteringPlay);
      },
      onPresence: (count) => setClientsCount(count || 1),
      onStatusChange: (isConn) => setConnected(isConn),
    });
  }, [roomId, clientId, phase, applySnapshot]);

  const createLobby = useCallback(
    async (
      rawCode: string,
      hostName: string,
      settings?: Record<string, unknown>,
      extra?: { useBlightedIslandCard?: boolean; terrainId?: string }
    ) => {
      setError(null);
      const code = sanitizeRoomCode(rawCode);
      const res = await createGameLobby<TState>({
        roomId: code,
        clientId,
        name: hostName.trim() || 'Player 1',
        gameType,
        maxPlayers,
        useBlightedIslandCard: extra?.useBlightedIslandCard,
        terrainId: extra?.terrainId,
        settings,
      });
      if (res.error || !res.data) {
        setError(res.error || 'Failed to create lobby');
        return false;
      }
      lastVersionRef.current = res.data.version;
      setRoomId(code);
      setUrlParams(gameType, code);
      applySnapshot(res.data, true);
      return true;
    },
    [clientId, gameType, maxPlayers, applySnapshot]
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
        lastVersionRef.current = res.data.version;
        setRoomId(code);
        setUrlParams(gameType, code);
        applySnapshot(res.data, true);
      } else {
        lastVersionRef.current = existing.version;
        setRoomId(code);
        setUrlParams(gameType, code);
        applySnapshot(existing, true);
      }
      return true;
    },
    [clientId, gameType, applySnapshot]
  );

  const updateMember = useCallback(
    async (patch: Parameters<typeof updateLobbyMember<TState>>[2]) => {
      if (!roomId) return;
      setError(null);
      const res = await updateLobbyMember<TState>(roomId, clientId, patch);
      if (res.error) setError(res.error);
      else if (res.data) {
        lastVersionRef.current = res.data.version;
        applySnapshot(res.data);
      }
    },
    [roomId, clientId, applySnapshot]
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
        extra?.useBlightedIslandCard ?? true,
        extra?.terrainId,
        settings
      );
      if (res.data) {
        lastVersionRef.current = res.data.version;
        applySnapshot(res.data);
      }
    },
    [roomId, clientId, applySnapshot]
  );

  const startGame = useCallback(
    async (initialState: TState, owners: Record<string, string>) => {
      if (!roomId) return false;
      const res = await startLanLobbyGame(roomId, clientId, initialState, owners);
      if (res.error || !res.data) {
        setError(res.error || 'Could not start game');
        return false;
      }
      lastVersionRef.current = res.data.version;
      applySnapshot(res.data, true);
      return true;
    },
    [roomId, clientId, applySnapshot]
  );

  const claimSeat = useCallback(
    async (playerId: string, force = false) => {
      if (!roomId) return;
      const res = await claimSeatInGame<TState>(roomId, clientId, playerId, force);
      if (res.data) {
        lastVersionRef.current = res.data.version;
        applySnapshot(res.data, true);
      }
    },
    [roomId, clientId, applySnapshot]
  );

  const leaveRoom = useCallback(async () => {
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

  const pushState = useCallback(
    (nextState: TState) => {
      if (!roomId) return;
      pushRoomState(roomId, nextState, clientId).then((res) => {
        if (res) {
          lastVersionRef.current = Math.max(lastVersionRef.current, res.version);
          setClientsCount(res.connectedClients || 1);
        }
      });
    },
    [roomId, clientId]
  );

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
    startGame,
    claimSeat,
    leaveRoom,
    pushState,
  };
}
