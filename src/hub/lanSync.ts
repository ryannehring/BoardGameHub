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
  maxPlayers?: number;
  useBlightedIslandCard: boolean;
  terrainId?: string;
  /** Extensible game-specific lobby settings for any new game */
  settings?: Record<string, unknown>;
  members: LobbyMember[];
}

export interface ActiveRoomSummary {
  roomId: string;
  gameType: GameType;
  phase: 'lobby' | 'playing';
  version: number;
  updatedAt: number;
  playersSummary: string[];
  turn: number;
  connectedClients: number;
  memberCount: number;
}

export interface RoomSyncPayload<TState = unknown> {
  roomId: string;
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

export async function fetchActiveRooms(
  gameType?: GameType
): Promise<ActiveRoomSummary[]> {
  try {
    const qs = gameType ? `?gameType=${encodeURIComponent(gameType)}` : '';
    const res = await fetch(`/api/rooms${qs}`, { cache: 'no-store' });
    if (!res.ok) return [];
    const data = (await res.json()) as { rooms?: ActiveRoomSummary[] };
    return data.rooms ?? [];
  } catch {
    return [];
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
    return (await res.json()) as RoomSyncPayload<TState>;
  } catch {
    return null;
  }
}

async function postLobbyAction<TState = unknown>(
  roomId: string,
  body: Record<string, unknown>
): Promise<{ data?: RoomSyncPayload<TState>; error?: string }> {
  try {
    const res = await fetch(
      `/api/rooms/${encodeURIComponent(sanitizeRoomCode(roomId))}/lobby`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }
    );
    const json = (await res.json()) as RoomSyncPayload<TState> & {
      error?: string;
    };
    if (!res.ok) {
      return { error: json.error || 'Request failed' };
    }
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
  useBlightedIslandCard: boolean,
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

export async function pushRoomState<TState = unknown>(
  roomId: string,
  state: TState,
  clientId: string
): Promise<{ version: number; connectedClients: number } | null> {
  try {
    const res = await fetch(
      `/api/rooms/${encodeURIComponent(sanitizeRoomCode(roomId))}/state`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ state, clientId }),
      }
    );
    if (!res.ok) return null;
    return (await res.json()) as { version: number; connectedClients: number };
  } catch {
    return null;
  }
}

export function subscribeToRoom<TState = unknown>(
  roomId: string,
  callbacks: {
    onSync: (payload: RoomSyncPayload<TState>) => void;
    onPresence: (connectedClients: number) => void;
    onStatusChange: (connected: boolean) => void;
  }
): () => void {
  const code = sanitizeRoomCode(roomId);
  const es = new EventSource(`/api/rooms/${encodeURIComponent(code)}/events`);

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
