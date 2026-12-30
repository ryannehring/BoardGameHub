import type { JackboxViewMode } from './lanNetwork';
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
  /** The big screen that opened the room, while another one stands in for it. In a waiting room without one: the host who is away. */
  standsInFor?: string;
  maxPlayers?: number;
  /** @deprecated Legacy Spirit Island setting; store game-specific options in `settings`. */
  useBlightedIslandCard?: boolean;
  terrainId?: string;
  /** Extensible game-specific lobby settings for any new game */
  settings?: Record<string, unknown>;
  members: LobbyMember[];
  /** After a match: the devices that want the next game. */
  again?: string[];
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
  /** The match has ended. */
  over?: boolean;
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

const OPENED_AT = Date.now();
/** Whatever the server says, a page never loads itself again more often than this. */
const LOGIN_AGAIN_MS = 10_000;

/**
 * A server that has been started again does not know anybody any more. Then the page loads itself again: that
 * brings up the passcode form, and after it the game goes on in the same seat.
 */
function checkLogin(res: Response): void {
  if (res.status === 401 && Date.now() - OPENED_AT > LOGIN_AGAIN_MS) window.location.reload();
}

export async function fetchActiveRoomsOrThrow(
  gameType?: GameType
): Promise<ActiveRoomSummary[]> {
  const qs = gameType ? `?gameType=${encodeURIComponent(gameType)}` : '';
  const res = await fetch(`/api/rooms${qs}`, { cache: 'no-store' });
  checkLogin(res);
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

/** Looks up a room. Without one, it says why, in words a player can do something with. */
export async function findRoom<TState = unknown>(
  roomId: string
): Promise<{ room: RoomSyncPayload<TState>; error?: undefined; offline?: undefined } | { room?: undefined; error: string; offline: boolean }> {
  const code = sanitizeRoomCode(roomId);
  try {
    const res = await fetch(`/api/rooms/${encodeURIComponent(code)}`, { cache: 'no-store' });
    checkLogin(res);
    if (res.status === 404) return { error: `There is no room ${code}. Check the code, or ask for a new one.`, offline: false };
    if (!res.ok) return { error: 'The room does not answer. Try again in a moment.', offline: true };
    const room = (await res.json()) as RoomSyncPayload<TState>;
    rememberRoomInstance(room.roomId, room.instanceId);
    return { room };
  } catch {
    return { error: 'No connection. Check your internet, then try again.', offline: true };
  }
}

export async function fetchRoomState<TState = unknown>(roomId: string): Promise<RoomSyncPayload<TState> | null> {
  return (await findRoom<TState>(roomId)).room ?? null;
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
      return { error: json.error || 'That did not work. Try again.' };
    }
    rememberRoomInstance(json.roomId, json.instanceId);
    return { data: json };
  } catch {
    return { error: 'No connection. Check your internet, then try again.' };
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
  name?: string,
  /** What this device was called here before its tab was closed. */
  was?: string
) {
  return postLobbyAction<TState>(roomId, {
    action: 'join',
    clientId,
    name,
    was,
  });
}

/** This device does the host's work from now on, if the one that did has gone. */
export function takeOverScreen<TState = unknown>(roomId: string, clientId: string) {
  return postLobbyAction<TState>(roomId, { action: 'take_screen', clientId });
}

/** Gives this device back the seat it had before its tab was closed. */
export function comeBackToRoom<TState = unknown>(roomId: string, clientId: string, was: string) {
  return postLobbyAction<TState>(roomId, { action: 'come_back', clientId, was });
}

const PLACES_KEY = 'bgh.places';
type Place = [instanceId: string, clientId: string, tv?: boolean];

const readPlaces = (): Place[] => {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(PLACES_KEY) ?? '[]');
    return Array.isArray(list) ? list.filter((p): p is Place => Array.isArray(p) && typeof p[0] === 'string' && typeof p[1] === 'string') : [];
  } catch {
    return [];
  }
};

const savePlaces = (places: Place[]) => {
  try {
    localStorage.setItem(PLACES_KEY, JSON.stringify(places.slice(0, 12)));
  } catch {
    // Private windows may not keep anything.
  }
};
const placesBut = (instanceId: string, clientId: string) => readPlaces().filter(([room, id]) => room !== instanceId || id !== clientId);

/** Remembers on this device who it is in a room. The tab itself forgets when it is closed. */
export const rememberPlace = (instanceId: string, clientId: string, tv = false): void =>
  savePlaces([[instanceId, clientId, tv], ...placesBut(instanceId, clientId)]);

/** Somebody has left a room for good. */
export const forgetPlace = (instanceId: string, clientId: string): void => savePlaces(placesBut(instanceId, clientId));

/** What this device was in a room the last time, or null if it has never been in. */
export function placeHere(instanceId: string): 'tv' | 'player' | null {
  const last = readPlaces().find(([room]) => room === instanceId);
  return last ? (last[2] ? 'tv' : 'player') : null;
}

/**
 * Who this device has been in a room, newest first. A page opened as the big screen only wants to be that one again,
 * and a page opened as a player's phone never does.
 */
export const placesIn = (instanceId: string, clientId: string, view: JackboxViewMode | null = null): string[] =>
  readPlaces().flatMap(([room, id, tv]) => (
    room === instanceId && id !== clientId && !(view === 'screen' && !tv) && !(view === 'phone' && tv) ? [id] : []));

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

/** Ends the match and opens the waiting room again, with the same people and the same code. Host only. */
export function reopenLanLobby<TState = unknown>(roomId: string, clientId: string) {
  return postLobbyAction<TState>(roomId, { action: 'reopen', clientId });
}

/** This player has seen enough of the result. The last one to say so opens the waiting room again. */
export function askForNextGame<TState = unknown>(roomId: string, clientId: string) {
  return postLobbyAction<TState>(roomId, { action: 'again', clientId });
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
  /** No answer came. The move may or may not have arrived, so only send it again with the same `moveId`. */
  offline?: boolean;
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
  signal?: AbortSignal,
  moveId?: string
): Promise<MoveResult<TState>> {
  const send = (move: object) =>
    fetch(`/api/rooms/${encodeURIComponent(sanitizeRoomCode(roomId))}/state`, {
      method: 'POST',
      signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...move, clientId, moveId, instanceId: base.instanceId, baseVersion: base.version }),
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
    return { error: 'That did not go through. Check your internet, then try again.', offline: true };
  }
}

/** Re-run only independent choices, using the authoritative board and the same seat. */
export async function commitRoomMove<TState>(
  original: RoomSyncPayload<TState>,
  clientId: string,
  update: (state: TState) => TState,
  canReplay?: CanReplayMove<TState>,
  signal?: AbortSignal,
  moveId?: string
): Promise<MoveResult<TState>> {
  const seat = Object.keys(original.seatOwners).find(id => original.seatOwners[id] === clientId);
  const isDisplayHost = Boolean(original.lobby?.hostAsDisplay && original.lobby.hostClientId === clientId);
  if ((!seat && !isDisplayHost) || original.phase !== 'playing' || original.state === null) {
    return { error: 'You are only watching. To play, you need a seat.' };
  }
  const conflict = 'The game moved on before your move arrived. Look at it again, and try once more.';
  let base = original;
  // Bound retries if other players keep changing the board (up to 12 for 11-player simultaneous phone votes).
  for (let attempt = 0; attempt < 12 && base.state !== null; attempt++) {
    let next: TState;
    try {
      next = update(base.state);
    } catch (refused) {
      // The newer board does not allow this step any more. Thrown on, it would leave this screen waiting for good.
      console.warn(refused);
      return { snapshot: base, error: conflict };
    }
    if (next === base.state) return base === original ? {} : { snapshot: base, error: conflict };
    const result = await pushRoomState(base.roomId, next, clientId, base, signal, moveId);
    if (!result.error || !result.snapshot) return result;
    const current = result.snapshot;
    if (current.roomId !== original.roomId || current.instanceId !== original.instanceId) {
      return { error: 'This room has been closed. Ask for a new link, or open a new room.' };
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

/** A passing gesture from another device, such as a cheer. Never part of the game state. */
export interface RoomSignal {
  n: number;
  /** The sender's client ID. */
  from: string;
  kind: string;
  what: string;
  count: number;
}

/** Fire and forget: a lost cheer is not worth an error message. */
export function sendRoomSignal(
  roomId: string, instanceId: string, signal: { from: string; kind: string; what?: string; count?: number }
): void {
  const { from, kind, what, count } = signal;
  void fetch(`/api/rooms/${encodeURIComponent(sanitizeRoomCode(roomId))}/signal`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ clientId: from, instanceId, kind, what, count }),
  }).catch(() => {});
}

interface RoomCallbacks<TState> {
  onSync: (payload: RoomSyncPayload<TState>) => void;
  onPresence: (connectedClients: number) => void;
  /** The devices that are connected right now, and the phones among them that nobody is looking at. Only sent to a page that says who it is. */
  onHere?: (clientIds: string[], asleep: string[]) => void;
  onStatusChange: (connected: boolean) => void;
  /** The room is gone, or its code belongs to another one now. */
  onClosed?: () => void;
  /** Leave it out on devices that show no signals: over the internet, each one costs them a request. */
  onSignal?: (signal: RoomSignal) => void;
}

// One presence lease per page, even if React recreates the subscription.
let pagePollId: string | undefined;
const POLL_INTERVAL_MS = 1500;

/** How often a phone says that somebody can see the game on it */
const REPORT_MS = 5000;
/** Hidden for longer than this, a phone looks for a new connection. */
const SLEPT_MS = 5000;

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
  instanceId?: string,
  who?: string
): () => void {
  pagePollId ??= crypto.randomUUID();
  const params = new URLSearchParams({ pollId: pagePollId, wait: '1', patch: '1' });
  if (instanceId) params.set('instanceId', instanceId);
  if (who) params.set('who', who);
  if (callbacks.onSignal) params.set('signal', '');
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
        callbacks.onClosed?.();
        return;
      }
      checkLogin(response);
      if (!response.ok) throw new Error('Could not refresh the room.');
      const data: { signal?: number; signals?: RoomSignal[]; here?: string[]; asleep?: string[] } & (
        | (RoomSyncPayload<TState> & { change?: { patch: Patch | null; hash: string } })
        | { connectedClients: number; waited?: boolean }) = await response.json();
      if (stopped) return;
      callbacks.onStatusChange(true);
      if (data.here) callbacks.onHere?.(data.here, data.asleep ?? []);
      if (callbacks.onSignal && data.signal !== undefined) {
        params.set('signal', String(data.signal));
        data.signals?.forEach(callbacks.onSignal);
      }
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
  if (typeof window !== 'undefined') window.addEventListener?.('online', wake);

  void poll();
  return () => {
    stopped = true;
    clearTimeout(timer);
    request.abort();
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', wake);
    if (typeof window !== 'undefined') window.removeEventListener?.('online', wake);
  };
}

export function subscribeToRoom<TState = unknown>(
  roomId: string,
  callbacks: RoomCallbacks<TState>,
  instanceId?: string,
  who?: string
): () => void {
  const code = sanitizeRoomCode(roomId);
  if (getPublicUrl()) return pollRoom(code, callbacks, instanceId, who);
  const room = `/api/rooms/${encodeURIComponent(code)}`;
  const params = [instanceId && `instanceId=${encodeURIComponent(instanceId)}`, who && `who=${encodeURIComponent(who)}`].filter(Boolean);
  const query = params.length ? `?${params.join('&')}` : '';
  const { onSignal } = callbacks;

  function open(): EventSource {
    const es = new EventSource(`${room}/events${query}`);
    es.onopen = () => {
      callbacks.onStatusChange(true);
      report();
    };
    es.onerror = () => {
      callbacks.onStatusChange(false);
      // Told not to try again, unlike after a dropped connection.
      if (es.readyState === EventSource.CLOSED) callbacks.onClosed?.();
    };
    es.addEventListener('sync', (evt) => {
      try {
        const data = JSON.parse((evt as MessageEvent).data) as RoomSyncPayload<TState>;
        rememberRoomInstance(data.roomId, data.instanceId);
        callbacks.onStatusChange(true);
        callbacks.onSync(data);
      } catch {
        // ignore malformed event
      }
    });
    es.addEventListener('presence', (evt) => {
      try {
        const data = JSON.parse((evt as MessageEvent).data) as { connectedClients?: number; here?: string[]; asleep?: string[] };
        if (typeof data.connectedClients === 'number') callbacks.onPresence(data.connectedClients);
        if (data.here) callbacks.onHere?.(data.here, data.asleep ?? []);
      } catch {
        // ignore
      }
    });
    if (onSignal) {
      es.addEventListener('signal', (evt) => {
        try {
          onSignal(JSON.parse((evt as MessageEvent).data) as RoomSignal);
        } catch {
          // ignore
        }
      });
    }
    return es;
  }
  let es = open();
  function reopen() {
    es.close();
    es = open();
  }

  // A phone also says every few seconds that somebody can see the game on it. Once it is locked, it can't.
  const phone = Boolean(who) && typeof window !== 'undefined' && Boolean(window.matchMedia?.('(pointer: coarse)').matches);
  function report() {
    if (!phone || document.visibilityState !== 'visible') return;
    const asked = es;
    fetch(`${room}/alive?who=${encodeURIComponent(who!)}`, { method: 'POST' })
      // The server has lost this phone, and the phone does not know it yet.
      .then((res) => { if (res.status === 410 && asked === es && es.readyState === EventSource.OPEN) reopen(); })
      .catch(() => {});
  }
  let hiddenAt = 0;
  function onVisibility() {
    if (document.visibilityState !== 'visible') hiddenAt = Date.now();
    // After a sleep the old connection may be dead without a word.
    else if (hiddenAt && Date.now() - hiddenAt > SLEPT_MS) reopen();
    else report();
  }
  const reports = phone ? setInterval(report, REPORT_MS) : undefined;
  if (phone) document.addEventListener('visibilitychange', onVisibility);
  // Back in the Wi-Fi: the old connection belongs to the time before, so don't wait for it to fail.
  if (phone) window.addEventListener('online', reopen);

  return () => {
    es.close();
    clearInterval(reports);
    if (phone) document.removeEventListener('visibilitychange', onVisibility);
    if (phone) window.removeEventListener('online', reopen);
  };
}
