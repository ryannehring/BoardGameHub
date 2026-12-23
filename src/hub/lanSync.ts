import { getPublicUrl } from './publicUrl';
import { applyPatch, diff, fingerprint, type Patch } from './statePatch';

export type GameType = string;

export interface LobbyMember {
  clientId: string;
  name: string;
  /** Spirit Island seat fields */
  spiritId: string | null;
  boardId: string | null;
  /** Tag Team seat fields */
  fighterIds: string[];
  /** Extensible per-player lobby selections for any new game */
  meta?: Record<string, unknown>;
  ready: boolean;
}

export interface LobbyState {
  hostClientId: string;
  /** When true, the host browser acts as a Jackbox TV board display without occupying a player seat. */
  hostAsDisplay?: boolean;
  maxPlayers?: number;
  /** @deprecated Legacy Spirit Island setting; store game-specific options in `settings`. */
  useBlightedIslandCard?: boolean;
  terrainId?: string;
  /** Extensible game-specific lobby settings for any new game */
  settings?: Record<string, unknown>;
  members: LobbyMember[];
}

export interface ActiveRoomSummary {
  roomId: string;
  instanceId: string;
  gameType: GameType;
  phase: 'lobby' | 'playing';
  version: number;
  updatedAt: number;
  playersSummary: string[];
  turn: number;
  connectedClients: number;
  memberCount: number;
  /** The room was opened from a shared TV / iPad board. */
  hostAsDisplay?: boolean;
}

export interface RoomSyncPayload<TState = unknown> {
  roomId: string;
  instanceId: string;
  gameType: GameType;
  phase: 'lobby' | 'playing';
  version: number;
  lobby: LobbyState | null;
  state: TState | null;
  seatOwners: Record<string, string>; // playerId -> clientId
  clientId?: string | null;
  connectedClients: number;
}

export function sanitizeRoomCode(raw: string): string {
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  return cleaned.slice(0, 24) || 'ROOM1';
}

// Last-seen room incarnation per code, echoed on lobby writes so a stale tab
// cannot mutate a new room reusing the same code (server rejects mismatches).
const knownInstanceIds = new Map<string, string>();

export function rememberRoomInstance(
  roomId: string | null | undefined,
  instanceId: string | null | undefined
): void {
  if (!roomId || !instanceId) return;
  knownInstanceIds.set(sanitizeRoomCode(roomId), instanceId);
}

export function getRoomCodeFromUrl(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('room');
    return code ? sanitizeRoomCode(code) : null;
  } catch {
    return null;
  }
}

export function getGameTypeFromUrl(validIds?: readonly string[]): GameType | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const g = params.get('game')?.trim();
    if (!g) return null;
    if (validIds && !validIds.includes(g)) return null;
    return g;
  } catch {
    return null;
  }
}

export function setUrlParams(game: GameType | null, roomId: string | null): void {
  try {
    const url = new URL(window.location.href);
    if (game) url.searchParams.set('game', game);
    else url.searchParams.delete('game');
    if (roomId) url.searchParams.set('room', sanitizeRoomCode(roomId));
    else url.searchParams.delete('room');
    window.history.replaceState({}, '', url.toString());
  } catch {
    // ignore
  }
}

export function getClientId(): string {
  const key = 'board_game_hub_client_id';
  const legacyKey = 'spirit_island_client_id';
  let id = sessionStorage.getItem(key) || sessionStorage.getItem(legacyKey);
  if (!id) {
    id = `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }
  sessionStorage.setItem(key, id);
  return id;
}

export async function fetchActiveRoomsOrThrow(
  gameType?: GameType
): Promise<ActiveRoomSummary[]> {
  const qs = gameType ? `?gameType=${encodeURIComponent(gameType)}` : '';
  const res = await fetch(`/api/rooms${qs}`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Could not refresh the room list.');
  const data = (await res.json()) as { rooms: ActiveRoomSummary[] };
  if (!Array.isArray(data.rooms)) throw new Error('Could not read the room list.');
  for (const room of data.rooms) rememberRoomInstance(room.roomId, room.instanceId);
  return data.rooms;
}

export async function fetchActiveRooms(gameType?: GameType): Promise<ActiveRoomSummary[]> {
  try {
    return await fetchActiveRoomsOrThrow(gameType);
  } catch {
    return [];
  }
}

export async function deleteOfflineRoom(room: ActiveRoomSummary): Promise<{ error?: string }> {
  try {
    const res = await fetch(`/api/rooms/${encodeURIComponent(room.roomId)}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ instanceId: room.instanceId, baseVersion: room.version }),
    });
    const result = await res.json();
    return res.ok && result.deleted ? {} : { error: result.error || 'Could not delete this room.' };
  } catch {
    return { error: 'Could not confirm deletion. Refresh the room list and check again.' };
  }
}

export async function fetchRoomState<TState = unknown>(
  roomId: string
): Promise<RoomSyncPayload<TState> | null> {
  try {
    const res = await fetch(
      `/api/rooms/${encodeURIComponent(sanitizeRoomCode(roomId))}`,
      { cache: 'no-store' }
    );
    if (!res.ok) return null;
    const payload = (await res.json()) as RoomSyncPayload<TState>;
    rememberRoomInstance(payload.roomId, payload.instanceId);
    return payload;
  } catch {
    return null;
  }
}

async function postLobbyAction<TState = unknown>(
  roomId: string,
  body: Record<string, unknown>
): Promise<{ data?: RoomSyncPayload<TState>; error?: string }> {
  const code = sanitizeRoomCode(roomId);
  const outgoing =
    body.action !== 'create' && !body.instanceId && knownInstanceIds.has(code)
      ? { ...body, instanceId: knownInstanceIds.get(code) }
      : body;
  try {
    const res = await fetch(
      `/api/rooms/${encodeURIComponent(code)}/lobby`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(outgoing),
      }
    );
    const json = (await res.json()) as RoomSyncPayload<TState> & {
      error?: string;
    };
    if (!res.ok) {
      return { error: json.error || 'Request failed' };
    }
    rememberRoomInstance(json.roomId, json.instanceId);
    return { data: json };
  } catch {
    return { error: 'Network error' };
  }
}

export interface CreateLobbyOptions {
  roomId: string;
  clientId: string;
  name: string;
  gameType: GameType;
  maxPlayers?: number;
  hostAsDisplay?: boolean;
  useBlightedIslandCard?: boolean;
  terrainId?: string;
  settings?: Record<string, unknown>;
}

/** Preferred extensible lobby creation API for new games */
export function createGameLobby<TState = unknown>(opts: CreateLobbyOptions) {
  return postLobbyAction<TState>(opts.roomId, {
    action: 'create',
    clientId: opts.clientId,
    name: opts.name,
    gameType: opts.gameType,
    maxPlayers: opts.maxPlayers,
    hostAsDisplay: opts.hostAsDisplay,
    useBlightedIslandCard: opts.useBlightedIslandCard ?? true,
    terrainId: opts.terrainId,
    settings: opts.settings ?? {},
  });
}

/** Backwards-compatible lobby helper used by Spirit Island, Tag Team, and Toy Battle */
export function createLanLobby<TState = unknown>(
  roomId: string,
  clientId: string,
  name: string,
  useBlightedIslandCard: boolean,
  gameType: GameType = 'spirit-island',
  terrainId?: string,
  maxPlayers?: number,
  settings?: Record<string, unknown>
) {
  return createGameLobby<TState>({
    roomId,
    clientId,
    name,
    useBlightedIslandCard,
    gameType,
    terrainId,
    maxPlayers,
    settings,
  });
}

export function joinLanLobby<TState = unknown>(
  roomId: string,
  clientId: string,
  name?: string
) {
  return postLobbyAction<TState>(roomId, {
    action: 'join',
    clientId,
    name,
  });
}

export function updateLobbyMember<TState = unknown>(
  roomId: string,
  clientId: string,
  patch: {
    name?: string;
    spiritId?: string | null;
    boardId?: string | null;
    fighterIds?: string[];
    meta?: Record<string, unknown>;
    /** Optional key inside `meta` that must be unique across lobby members */
    uniqueMetaKey?: string;
    ready?: boolean;
  }
) {
  return postLobbyAction<TState>(roomId, {
    action: 'update_member',
    clientId,
    ...patch,
  });
}

export function updateLobbySettings<TState = unknown>(
  roomId: string,
  clientId: string,
  useBlightedIslandCard?: boolean,
  terrainId?: string,
  settings?: Record<string, unknown>
) {
  return postLobbyAction<TState>(roomId, {
    action: 'update_settings',
    clientId,
    useBlightedIslandCard,
    terrainId,
    settings,
  });
}

export function leaveLanLobby(roomId: string, clientId: string) {
  return postLobbyAction(roomId, {
    action: 'leave',
    clientId,
  });
}

export function kickLanLobbyMember<TState = unknown>(
  roomId: string,
  clientId: string,
  targetClientId: string
) {
  return postLobbyAction<TState>(roomId, {
    action: 'kick_member',
    clientId,
    targetClientId,
  });
}

export function startLanLobbyGame<TState = unknown>(
  roomId: string,
  clientId: string,
  state: TState,
  seatOwners: Record<string, string>
) {
  return postLobbyAction<TState>(roomId, {
    action: 'start',
    clientId,
    state,
    seatOwners,
  });
}

export function claimSeatInGame<TState = unknown>(
  roomId: string,
  clientId: string,
  playerId: string,
  force = false
) {
  return postLobbyAction<TState>(roomId, {
    action: 'claim_seat',
    clientId,
    playerId,
    force,
  });
}

export interface MoveResult<TState> {
  snapshot?: RoomSyncPayload<TState>;
  error?: string;
}

export type CanReplayMove<TState> = (original: TState, current: TState) => boolean;

/** Both sides are compared as JSON, exactly as the server stores them. */
function describeChange(before: unknown, after: unknown): { patch: Patch | null; hash: string } {
  const next = JSON.parse(JSON.stringify(after));
  return { patch: diff(JSON.parse(JSON.stringify(before)), next), hash: fingerprint(next) };
}

export async function pushRoomState<TState>(
  roomId: string,
  state: TState,
  clientId: string,
  base: Pick<RoomSyncPayload<TState>, 'instanceId' | 'version'> & { state?: TState | null },
  signal?: AbortSignal
): Promise<MoveResult<TState>> {
  const send = (move: object) =>
    fetch(`/api/rooms/${encodeURIComponent(sanitizeRoomCode(roomId))}/state`, {
      method: 'POST',
      signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...move, clientId, instanceId: base.instanceId, baseVersion: base.version }),
    });
  try {
    // Phones upload slowly: send only what this move changed.
    let res = await send(base.state ? describeChange(base.state, state) : { state });
    // The server couldn't rebuild the board from the change.
    if (res.status === 422) res = await send({ state });
    if (res.ok) {
      const reply = (await res.json()) as RoomSyncPayload<TState> & { stateKnown?: boolean };
      return { snapshot: reply.stateKnown ? { ...reply, state } : reply };
    }
    const reply = await res.json();
    return {
      error: reply.error || 'Could not save the move.',
      snapshot: res.status === 409 ? reply.snapshot : undefined,
    };
  } catch {
    return { error: 'Could not confirm the move. Check the board after reconnecting.' };
  }
}

/** Re-run only independent choices, using the authoritative board and the same seat. */
export async function commitRoomMove<TState>(
  original: RoomSyncPayload<TState>,
  clientId: string,
  update: (state: TState) => TState,
  canReplay?: CanReplayMove<TState>,
  signal?: AbortSignal
): Promise<MoveResult<TState>> {
  const seat = Object.keys(original.seatOwners).find(id => original.seatOwners[id] === clientId);
  const isDisplayHost = Boolean(original.lobby?.hostAsDisplay && original.lobby.hostClientId === clientId);
  if ((!seat && !isDisplayHost) || original.phase !== 'playing' || original.state === null) {
    return { error: 'Claim a seat in this match before making a move.' };
  }
  const conflict = 'The board changed before this move was saved. Check the board and try your move again.';
  let base = original;
  // Bound retries if other players keep changing the board (up to 12 for 11-player simultaneous phone votes).
  for (let attempt = 0; attempt < 12 && base.state !== null; attempt++) {
    const next = update(base.state);
    if (next === base.state) return base === original ? {} : { snapshot: base, error: conflict };
    const result = await pushRoomState(base.roomId, next, clientId, base, signal);
    if (!result.error || !result.snapshot) return result;
    const current = result.snapshot;
    if (current.roomId !== original.roomId || current.instanceId !== original.instanceId) {
      return { error: 'This table has closed. Return to the hub to choose a room.' };
    }
    const stillAuthorized = seat
      ? current.seatOwners[seat] === clientId
      : Boolean(current.lobby?.hostAsDisplay && current.lobby.hostClientId === clientId);
    if (current.phase !== 'playing' || current.state === null || !stillAuthorized
        || !canReplay?.(original.state, current.state)) {
      return { snapshot: current, error: conflict };
    }
    base = current;
  }
  return { snapshot: base, error: conflict };
}

interface RoomCallbacks<TState> {
  onSync: (payload: RoomSyncPayload<TState>) => void;
  onPresence: (connectedClients: number) => void;
  onStatusChange: (connected: boolean) => void;
}

// One presence lease per page, even if React recreates the subscription.
let pagePollId: string | undefined;
const POLL_INTERVAL_MS = 1500;

/** A held poll is answered within 9 s. Past this, the connection is dead. */
const POLL_TIMEOUT_MS = 14000;

function rebuild(base: unknown, change: { patch: Patch | null; hash: string }): unknown | null {
  try {
    const next = applyPatch(base, change.patch);
    return fingerprint(next) === change.hash ? next : null;
  } catch {
    return null;
  }
}

/**
 * Quick Tunnels do not stream SSE. The server holds each poll until the room changes, so the next
 * one starts right away. A server that answers at once gets asked every POLL_INTERVAL_MS instead.
 */
function pollRoom<TState>(
  code: string,
  callbacks: RoomCallbacks<TState>,
  instanceId?: string
): () => void {
  pagePollId ??= crypto.randomUUID();
  const params = new URLSearchParams({ pollId: pagePollId, wait: '1', patch: '1' });
  if (instanceId) params.set('instanceId', instanceId);
  let stopped = false;
  let delay = POLL_INTERVAL_MS;
  let timer: ReturnType<typeof setTimeout>;
  let request: AbortController;
  let inFlight = false;
  let woke = false;
  // The last state received, which the next change builds on.
  let held: TState | null = null;

  async function poll() {
    request = new AbortController();
    inFlight = true;
    woke = false;
    const timeout = setTimeout(() => request.abort(), POLL_TIMEOUT_MS);
    try {
      const response = await fetch(`/api/rooms/${encodeURIComponent(code)}?${params}`, {
        cache: 'no-store',
        signal: request.signal,
      });
      if (stopped) return;
      if (response.status === 204) {
        // The room closed or its code has been reused.
        stopped = true;
        callbacks.onStatusChange(false);
        return;
      }
      if (!response.ok) throw new Error('Could not refresh the room.');
      const data:
        | (RoomSyncPayload<TState> & { change?: { patch: Patch | null; hash: string } })
        | { connectedClients: number; waited?: boolean } = await response.json();
      if (stopped) return;
      callbacks.onStatusChange(true);
      if ('version' in data) {
        const { change } = data;
        if (change) {
          const next = rebuild(held, change);
          if (next === null) {
            // This device's copy went out of step: ask for the whole game.
            params.delete('version');
            delay = 0;
            return;
          }
          data.state = next as TState;
          delete data.change;
        }
        held = data.state;
        rememberRoomInstance(data.roomId, data.instanceId);
        callbacks.onSync(data);
        params.set('version', String(data.version));
        delay = 0;
      } else {
        callbacks.onPresence(data.connectedClients);
        delay = data.waited ? 0 : POLL_INTERVAL_MS;
      }
    } catch {
      if (stopped) return;
      if (woke) {
        delay = 0;
        return;
      }
      callbacks.onStatusChange(false);
      delay = Math.min(Math.max(delay, POLL_INTERVAL_MS / 2) * 2, 12000);
    } finally {
      clearTimeout(timeout);
      inFlight = false;
      if (!stopped) timer = setTimeout(poll, delay);
    }
  }

  // A phone that slept can be left holding a dead request, so ask again as soon as it wakes.
  function wake() {
    if (stopped || document.visibilityState !== 'visible') return;
    if (inFlight) {
      woke = true;
      request.abort();
    } else {
      clearTimeout(timer);
      void poll();
    }
  }
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', wake);

  void poll();
  return () => {
    stopped = true;
    clearTimeout(timer);
    request.abort();
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', wake);
  };
}

export function subscribeToRoom<TState = unknown>(
  roomId: string,
  callbacks: RoomCallbacks<TState>,
  instanceId?: string
): () => void {
  const code = sanitizeRoomCode(roomId);
  if (getPublicUrl()) return pollRoom(code, callbacks, instanceId);
  const query = instanceId ? `?instanceId=${encodeURIComponent(instanceId)}` : '';
  const es = new EventSource(`/api/rooms/${encodeURIComponent(code)}/events${query}`);

  es.onopen = () => {
    callbacks.onStatusChange(true);
  };

  es.onerror = () => {
    callbacks.onStatusChange(false);
  };

  es.addEventListener('sync', (evt) => {
    try {
      const data = JSON.parse(
        (evt as MessageEvent).data
      ) as RoomSyncPayload<TState>;
      rememberRoomInstance(data.roomId, data.instanceId);
      callbacks.onStatusChange(true);
      callbacks.onSync(data);
    } catch {
      // ignore malformed event
    }
  });

  es.addEventListener('presence', (evt) => {
    try {
      const data = JSON.parse((evt as MessageEvent).data) as {
        connectedClients?: number;
      };
      if (typeof data.connectedClients === 'number') {
        callbacks.onPresence(data.connectedClients);
      }
    } catch {
      // ignore
    }
  });

  return () => {
    es.close();
  };
}
