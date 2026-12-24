import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  claimSeatInGame,
  comeBackToRoom,
  createGameLobby,
  findRoom,
  GameType,
  getClientId,
  joinLanLobby,
  kickLanLobbyMember,
  forgetPlace,
  leaveLanLobby,
  placesIn,
  rememberPlace,
  reopenLanLobby,
  LobbyState,
  RoomSignal,
  RoomSyncPayload,
  sanitizeRoomCode,
  sendRoomSignal,
  setUrlParams,
  startLanLobbyGame,
  subscribeToRoom,
  takeOverScreen,
  updateLobbyMember,
  updateLobbySettings,
} from './lanSync';
import { getViewModeFromUrl } from './lanNetwork';
import { useRoomMoves, type GameStateSetter } from './useRoomMoves';
import { isSamePerson } from './words';

/** Longer than a TV needs to load the page again. */
const HOST_GONE_MS = 8000;
/** To send the link to a friend takes a while, too. */
const HOST_BUSY_MS = 20_000;

export interface UseLanRoomOptions<TState> {
  gameType: GameType;
  initialRoomCode: string | null;
  maxPlayers?: number;
  /** When true, auto-opening ?room=CODE subscribes as a spectator/TV screen without joining as a player member. */
  spectatorAutoJoin?: boolean;
  setLocalState?: GameStateSetter<TState>;
  onStateSync: (state: TState | null, payload: RoomSyncPayload<TState>, isInitialOrStart: boolean) => void;
  /** Gestures from other devices, such as cheers. This device's own are not sent back to it. */
  onSignal?: (signal: RoomSignal) => void;
  /** On when there is an `onSignal`. Screens that show no signals can switch it off, so the server does not send them any. */
  hearSignals?: boolean;
  /** In a waiting room without a big screen, somebody else may start the game while the host is away. Everything the host has set must be in the room. */
  coverForHost?: boolean;
}

/** A right code, but for another game: go where it belongs. */
function openInOtherGame(gameType: string, roomId: string): void {
  const url = new URL(window.location.href);
  url.searchParams.set('game', gameType);
  url.searchParams.set('room', roomId);
  window.location.assign(url);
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
  onSignal,
  hearSignals = Boolean(onSignal),
  coverForHost = false,
}: UseLanRoomOptions<TState>) {
  const clientIdRef = useRef<string>(getClientId());
  const onStateSyncRef = useRef(onStateSync);
  onStateSyncRef.current = onStateSync;
  const onSignalRef = useRef(onSignal);
  onSignalRef.current = onSignal;

  const [roomId, setRoomId] = useState<string | null>(null);
  const [phase, setPhase] = useState<'lobby' | 'playing' | null>(null);
  const [lobby, setLobby] = useState<LobbyState | null>(null);
  const [seatOwners, setSeatOwners] = useState<Record<string, string>>({});
  const [connected, setConnected] = useState(false);
  // A dropped Wi-Fi shows at once. The room connection itself may take a minute to notice.
  const [unplugged, setUnplugged] = useState(false);
  const [clientsCount, setClientsCount] = useState(1);
  const [here, setHere] = useState<string[] | null>(null);
  const [asleep, setAsleep] = useState('');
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
      // Whoever was still typing when the match began finds the name in the next waiting room the way the others see it.
      if (payload.phase === 'playing') typedNameRef.current = null;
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

  const { applySnapshot, enterRoom, mutateShared, unsent, roomInstanceId } = useRoomMoves(
    roomId, gameType, clientId, showSnapshot, setError, setLocalState
  );

  // Auto-join when launched with ?room=CODE
  const [looking, setLooking] = useState(Boolean(initialRoomCode));
  const answeredRef = useRef(false);
  useEffect(() => {
    if (!initialRoomCode) return;
    let alive = true;
    const enter = async (): Promise<string | null> => {
      let found = await findRoom<TState>(initialRoomCode);
      // A phone that has just woken up may need a moment to get online.
      for (let i = 0; i < 3 && found.offline && alive; i++) {
        await new Promise((r) => setTimeout(r, 1500));
        found = await findRoom<TState>(initialRoomCode);
      }
      if (!found.room) return found.error;
      let payload = found.room;
      if (!alive) return null;
      if (payload.gameType !== gameType) {
        openInOtherGame(payload.gameType, initialRoomCode);
        return null;
      }
      if (payload.phase === 'lobby' && !spectatorAutoJoin) {
        const res = await joinLanLobby<TState>(initialRoomCode, clientId, undefined, placesIn(payload.instanceId, clientId, getViewModeFromUrl())[0]);
        if (!res.data) return res.error ?? 'Could not join the room.';
        payload = res.data;
      } else if (payload.phase === 'playing' && !payload.state) return null;
      if (!alive) return null;
      setRoomId(payload.roomId);
      setUrlParams(gameType, payload.roomId);
      enterRoom(payload, true);
      return null;
    };
    void enter().then((problem) => {
      if (!alive) return;
      // Only whoever has just opened a link wants to know why it does not work.
      if (problem && !answeredRef.current) setError(problem);
      answeredRef.current = true;
      setLooking(false);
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
      setHere(null);
      return;
    }
    return subscribeToRoom<TState>(roomId, {
      onSync: (payload) => {
        setClientsCount(payload.connectedClients || 1);
        setUnplugged(false);
        applySnapshot(payload);
      },
      onPresence: (count) => setClientsCount(count || 1),
      onHere: (ids, sleeping) => {
        setHere((old) => (old && old.join() === ids.join() ? old : ids));
        setAsleep(sleeping.join());
      },
      onStatusChange: (isConn) => setConnected(isConn),
      onClosed: () => setError('This room has been closed.'),
      ...(hearSignals && {
        onSignal: (signal: RoomSignal) => {
          if (signal.from !== clientId) onSignalRef.current?.(signal);
        },
      }),
    }, roomInstanceId, clientId);
  }, [roomId, roomInstanceId, applySnapshot, hearSignals, clientId]);

  // A tab that was closed and opened again gets its old seat back, or the whole table if it was the host.
  const holds = useCallback(
    (id: string) => Boolean(lobby && (lobby.hostClientId === id || lobby.members.some((m) => m.clientId === id))) || Object.values(seatOwners).includes(id),
    [lobby, seatOwners]
  );
  const isIn = holds(clientId);
  const isTv = Boolean(lobby?.hostAsDisplay && lobby.hostClientId === clientId);
  useEffect(() => {
    if (roomInstanceId && isIn) rememberPlace(roomInstanceId, clientId, isTv);
  }, [roomInstanceId, isIn, isTv, clientId]);
  const [wasIn, setWasIn] = useState<string | null>(null);
  if (isIn && roomInstanceId && wasIn !== roomInstanceId) setWasIn(roomInstanceId);
  const old = useMemo(() => {
    if (!roomInstanceId || !here) return undefined;
    const left = (id: string) => (holds(id) || lobby?.standsInFor === id) && !here.includes(id);
    if (isIn) {
      // Opened again so fast that the old tab still counted as connected: this device is in the waiting room twice.
      const me = phase === 'lobby' ? lobby?.members.find((m) => m.clientId === clientId) : undefined;
      const before = me && lobby?.members.find((m) => m.clientId === me.meta?.was);
      return before && isSamePerson(me.name, before.name) && left(before.clientId) ? before.clientId : undefined;
    }
    // Whoever has given up a seat since this page was opened does not want it back.
    return wasIn === roomInstanceId ? undefined : placesIn(roomInstanceId, clientId, getViewModeFromUrl()).find(left);
  }, [roomInstanceId, here, isIn, wasIn, clientId, holds, lobby, phase]);
  useEffect(() => {
    if (!roomId || !old) return;
    void comeBackToRoom<TState>(roomId, clientId, old).then((res) => { if (res.data) applySnapshot(res.data, true); });
  }, [roomId, old, clientId, applySnapshot]);

  const awake = useMemo(() => {
    const out = asleep.split(',');
    return here && here.filter((id) => !out.includes(id));
  }, [here, asleep]);

  // The host has gone for longer than a reload takes: switched off, or everybody has a new link.
  const hostMissing = Boolean(roomId && lobby && awake && !awake.includes(lobby.hostClientId));
  const [hostGone, setHostGone] = useState(false);
  useEffect(() => {
    if (!hostMissing) return;
    const timer = window.setTimeout(() => setHostGone(true), HOST_GONE_MS);
    return () => {
      window.clearTimeout(timer);
      setHostGone(false);
    };
  }, [hostMissing]);
  // A big screen that was opened in its place takes over: it plays for the computer players and starts the next match.
  // The one that opened the room gets the table back as soon as it is there again.
  // Without a big screen, one of the people who are waiting does it, so that the match can begin.
  const plays = phase === 'playing' ? controlledPlayerId !== null : Boolean(lobby?.members.some((m) => m.clientId === clientId));
  const isBack = lobby?.standsInFor === clientId;
  const covers = coverForHost && phase === 'lobby' && !lobby?.hostAsDisplay;
  const wantsTable = Boolean(lobby) && lobby?.hostClientId !== clientId && (lobby?.hostAsDisplay ? !plays : covers && plays) && (hostGone || isBack);
  useEffect(() => {
    if (!roomId || !wantsTable) return;
    let timer = window.setTimeout(function ask() {
      timer = window.setTimeout(ask, HOST_GONE_MS);
      if (covers ? document.hidden : getViewModeFromUrl() !== 'screen') return;
      void takeOverScreen<TState>(roomId, clientId).then((res) => { if (res.data) applySnapshot(res.data); });
    }, covers && !isBack ? HOST_BUSY_MS : 0);
    return () => window.clearTimeout(timer);
  }, [roomId, wantsTable, covers, isBack, clientId, applySnapshot]);

  useEffect(() => {
    const off = () => setUnplugged(true);
    const on = () => setUnplugged(false);
    window.addEventListener('offline', off);
    window.addEventListener('online', on);
    return () => {
      window.removeEventListener('offline', off);
      window.removeEventListener('online', on);
    };
  }, []);

  /** Sends a passing gesture to the other screens. It never touches the game. */
  const sendSignal = useCallback((kind: string, what?: string, count?: number) => {
    if (roomId && roomInstanceId) sendRoomSignal(roomId, roomInstanceId, { from: clientId, kind, what, count });
  }, [roomId, roomInstanceId, clientId]);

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
      const { room: existing, error: problem } = await findRoom<TState>(code);
      if (!existing) {
        setError(problem);
        return false;
      }
      if (existing.gameType !== gameType) {
        openInOtherGame(existing.gameType, code);
        return false;
      }
      if (existing.phase === 'lobby') {
        const res = await joinLanLobby<TState>(code, clientId, playerName, placesIn(existing.instanceId, clientId, getViewModeFromUrl())[0]);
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

  /** `quiet`: something this device tries by itself, so nobody has to hear that it did not work. */
  const updateMember = useCallback(
    async (patch: Parameters<typeof updateLobbyMember<TState>>[2], quiet = false) => {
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
        if (!quiet) setError(res.error);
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

  /** Ends the match and opens the waiting room again, so others can join before the next one. */
  const reopenLobby = useCallback(async () => {
    if (!roomId) return;
    const res = await reopenLanLobby<TState>(roomId, clientId);
    if (res.error) setError(res.error);
    else if (res.data) applySnapshot(res.data);
  }, [roomId, clientId, applySnapshot]);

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
      if (roomInstanceId) forgetPlace(roomInstanceId, clientId);
    }
    setRoomId(null);
    setPhase(null);
    setLobby(null);
    setSeatOwners({});
    setError(null);
    setUrlParams(gameType, null);
  }, [roomId, roomInstanceId, phase, clientId, gameType]);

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
    connected: connected && !unplugged && !unsent,
    /** Something this player tapped is still waiting on this device. It goes out as soon as there is a connection. */
    unsent,
    clientsCount,
    /** The devices that are connected and that somebody can see, or null until the server has said so. */
    here: awake,
    /** The device that plays for the computer players has been gone for a while. */
    hostGone,
    /** A link to a room was opened, and this device is not in that room yet. */
    looking,
    error,
    setError,
    createLobby,
    joinRoom,
    updateMember,
    updateSettings,
    kickMember,
    startGame,
    claimSeat,
    reopenLobby,
    leaveRoom,
    pushState,
    mutateShared,
    sendSignal,
  };
}
