import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import type { Plugin, PreviewServer, ViteDevServer } from 'vite';
import { applyPatch, diff, fingerprint, type Patch } from '../src/hub/statePatch.ts';

export type GameType = string;

export interface LobbyMember {
  clientId: string;
  name: string;
  // Spirit Island fields
  spiritId: string | null;
  boardId: string | null;
  // Tag Team fields (2 fighters per player)
  fighterIds: string[];
  // Generic extensible per-player lobby selections for any new game
  meta?: Record<string, unknown>;
  ready: boolean;
}

export interface LobbyState {
  hostClientId: string;
  /** When true, the host browser acts as a Jackbox TV board display without taking a player seat. */
  hostAsDisplay?: boolean;
  maxPlayers?: number;
  /** @deprecated Legacy Spirit Island setting; store game-specific options in `settings`. */
  useBlightedIslandCard?: boolean;
  terrainId?: string;
  // Generic extensible room settings for any new game
  settings?: Record<string, unknown>;
  members: LobbyMember[];
}

interface RoomRecord {
  roomId: string;
  instanceId: string;
  gameType: GameType;
  phase: 'lobby' | 'playing';
  version: number;
  lobby: LobbyState;
  state: unknown | null;
  seatOwners: Record<string, string>; // playerId -> clientId
  updatedAt: number;
  playersSummary: string[];
  turn: number;
}

interface SseClient {
  id: string;
  res: ServerResponse;
}

const ALL_BOARDS = ['A', 'B', 'C', 'D'] as const;

function sanitizeRoomId(raw: string): string {
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  return cleaned.slice(0, 24) || 'ROOM1';
}

function sanitizeGameType(raw: unknown): GameType {
  if (typeof raw !== 'string') return 'spirit-island';
  const cleaned = raw.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
  return cleaned.slice(0, 40) || 'spirit-island';
}

function defaultMaxPlayersFor(gameType: GameType): number {
  if (
    gameType === 'tag-team' ||
    gameType === 'toy-battle' ||
    gameType === 'battle-of-hoth' ||
    gameType === 'star-wars-deckbuilding' ||
    gameType === 'patchwork'
  ) {
    return 2;
  }
  if (gameType === 'wonderlands-war') {
    return 5;
  }
  if (gameType === 'blood-on-the-clocktower') {
    return 16;
  }
  if (gameType === 'feed-the-kraken') {
    return 11;
  }
  if (gameType === 'magical-athlete') {
    return 6;
  }
  return 4;
}

export function selectLanIpv4Addresses(interfaces = os.networkInterfaces()): string[] {
  const candidates: Array<{ address: string; priority: number }> = [];
  for (const [ifaceName, list] of Object.entries(interfaces)) {
    if (!list || /^(wt|nb|wg|netbird|tailscale|docker|br-|veth|virbr|tun|tap|utun)/i.test(ifaceName)) continue;
    for (const info of list) {
      if (info.family !== 'IPv4' || info.internal) continue;
      const addr = info.address;
      if (/^(169\.254|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7]))\./.test(addr)) continue;
      let priority = 3;
      if (addr.startsWith('192.168.')) priority = 0;
      else if (addr.startsWith('10.')) priority = 1;
      else if (/^172\.(1[6-9]|2\d|3[01])\./.test(addr)) priority = 2;
      candidates.push({ address: addr, priority });
    }
  }
  candidates.sort((a, b) => a.priority - b.priority || a.address.localeCompare(b.address));
  return Array.from(new Set(candidates.map((c) => c.address)));
}

export interface RoomSyncOptions {
  saveFile?: string;
  /** In public mode, never advertise private interfaces, even during tunnel startup. */
  publicUrl?: () => string | null;
  /** Maximum accepted JSON body size in bytes (default: 2 MiB). */
  maxBodyBytes?: number;
  /** Maximum simultaneous saved rooms (default: 32). */
  maxRooms?: number;
  /** Maximum concurrent SSE clients per room (default: 32). */
  maxSubscribersPerRoom?: number;
  /** Maximum concurrent SSE clients across all rooms (default: 128). */
  maxTotalSubscribers?: number;
}

export type RoomSyncMiddleware = (
  req: IncomingMessage,
  res: ServerResponse,
  next: () => void
) => Promise<void>;

export interface RoomSyncHandler {
  middleware: RoomSyncMiddleware;
  close: () => void;
}

const DEFAULT_MAX_BODY_BYTES = 2 * 1024 * 1024;
const DEFAULT_MAX_ROOMS = 32;
const DEFAULT_MAX_SUBSCRIBERS_PER_ROOM = 32;
const DEFAULT_MAX_TOTAL_SUBSCRIBERS = 128;

class PayloadTooLargeError extends Error {
  constructor() {
    super('Request payload too large');
  }
}

function readJsonBody(req: IncomingMessage, maxBodyBytes: number): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const contentLengthHeader = req.headers['content-length'];
    if (contentLengthHeader) {
      const declared = Number(Array.isArray(contentLengthHeader) ? contentLengthHeader[0] : contentLengthHeader);
      if (Number.isFinite(declared) && declared > maxBodyBytes) {
        req.resume();
        reject(new PayloadTooLargeError());
        return;
      }
    }

    const chunks: Buffer[] = [];
    let totalBytes = 0;
    let rejected = false;

    req.on('data', (chunk: Buffer) => {
      if (rejected) return;
      totalBytes += chunk.length;
      if (totalBytes > maxBodyBytes) {
        rejected = true;
        chunks.length = 0;
        reject(new PayloadTooLargeError());
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (rejected) return;
      try {
        const text = Buffer.concat(chunks).toString('utf-8');
        resolve(text ? JSON.parse(text) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', (err) => {
      if (!rejected) {
        rejected = true;
        reject(err);
      }
    });
  });
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

function extractSummary(state: unknown): { playersSummary: string[]; turn: number } {
  if (state && typeof state === 'object') {
    const s = state as {
      turn?: number;
      round?: number;
      players?: Array<{ name?: string }>;
    };
    const playersSummary = Array.isArray(s.players)
      ? s.players.map((p) => p.name || 'Player')
      : [];
    const turn =
      typeof s.turn === 'number'
        ? s.turn
        : typeof s.round === 'number'
        ? s.round
        : 1;
    return { playersSummary, turn };
  }
  return { playersSummary: [], turn: 1 };
}

function firstFreeBoard(members: LobbyMember[]): string | null {
  const taken = new Set(members.map((m) => m.boardId).filter(Boolean));
  return ALL_BOARDS.find((b) => !taken.has(b)) ?? null;
}

/** How long a poll may wait for a change. Shorter than a poller's 12 s lease. */
const POLL_HOLD_MS = 9000;

/** A device this many moves behind gets the whole game again. */
const REMEMBERED_STATES = 12;

export function createRoomSyncMiddleware(options: RoomSyncOptions = {}): RoomSyncHandler {
  const saveFile = options.saveFile ?? path.resolve('.lan-rooms.json');
  const maxBodyBytes = options.maxBodyBytes ?? DEFAULT_MAX_BODY_BYTES;
  const maxRooms = options.maxRooms ?? DEFAULT_MAX_ROOMS;
  const maxSubscribersPerRoom = options.maxSubscribersPerRoom ?? DEFAULT_MAX_SUBSCRIBERS_PER_ROOM;
  const maxTotalSubscribers = options.maxTotalSubscribers ?? DEFAULT_MAX_TOTAL_SUBSCRIBERS;
  let rooms = new Map<string, RoomRecord>();
  const subscribers = new Map<string, Set<SseClient>>();
  // Quick Tunnels don't support SSE. Polling clients renew short leases so an
  // active room still cannot be deleted, even between requests.
  const pollers = new Map<string, Map<string, number>>();
  // Polls held open until their room changes, so a move reaches everyone at once.
  const waiting = new Map<string, Set<() => void>>();

  // Recent states per room, so a poll can be answered with only what changed since then.
  const recent = new Map<string, { instanceId: string; states: Map<number, unknown>; patches: Map<string, object> }>();

  function rememberState(room: RoomRecord): void {
    let entry = recent.get(room.roomId);
    if (entry?.instanceId !== room.instanceId) {
      entry = { instanceId: room.instanceId, states: new Map(), patches: new Map() };
      recent.set(room.roomId, entry);
    }
    entry.patches.clear();
    entry.states.set(room.version, room.state);
    for (const version of entry.states.keys()) {
      if (entry.states.size <= REMEMBERED_STATES) break;
      entry.states.delete(version);
    }
  }

  /** The room without its state, plus how to get there from version `from`. Null if that is unknown. */
  function buildPatchPayload(room: RoomRecord, from: number): object | null {
    const entry = recent.get(room.roomId);
    const base = entry?.instanceId === room.instanceId ? entry.states.get(from) : null;
    if (!entry || !base || !room.state) return null;
    const key = `${from}-${room.version}`;
    let change = entry.patches.get(key);
    if (!change) {
      change = { from, patch: diff(base, room.state), hash: fingerprint(room.state) };
      entry.patches.set(key, change);
    }
    return { ...buildSyncPayload(room), state: undefined, change };
  }

  function answerWaiting(roomId: string): void {
    const answers = waiting.get(roomId);
    waiting.delete(roomId);
    answers?.forEach((answer) => answer());
  }

  try {
    if (fs.existsSync(saveFile)) {
      const parsed = JSON.parse(fs.readFileSync(saveFile, 'utf-8')) as RoomRecord[];
      if (Array.isArray(parsed)) {
        for (const r of parsed) {
          if (r && r.roomId && (r.lobby || r.state)) {
            const members = (r.lobby?.members ?? []).map((m) => ({
              ...m,
              fighterIds: Array.isArray(m.fighterIds) ? m.fighterIds : [],
              meta: m.meta && typeof m.meta === 'object' ? m.meta : {},
            }));
            const gt = sanitizeGameType(r.gameType);
            rooms.set(r.roomId, {
              ...r,
              // A legacy room keeps this identity across restarts until the next save records it.
              instanceId: typeof r.instanceId === 'string' && r.instanceId
                ? r.instanceId
                : `legacy-${r.roomId}-${r.updatedAt ?? 0}`,
              gameType: gt,
              phase: r.phase || (r.state ? 'playing' : 'lobby'),
              seatOwners: r.seatOwners || {},
              lobby: {
                hostClientId: r.lobby?.hostClientId || '',
                hostAsDisplay: Boolean(r.lobby?.hostAsDisplay),
                maxPlayers: r.lobby?.maxPlayers ?? defaultMaxPlayersFor(gt),
                useBlightedIslandCard: r.lobby?.useBlightedIslandCard ?? true,
                terrainId: r.lobby?.terrainId,
                settings:
                  r.lobby?.settings && typeof r.lobby.settings === 'object'
                    ? r.lobby.settings
                    : {},
                members,
              },
            });
          }
        }
      }
    }
  } catch {
    // ignore corrupt cache
  }

  function persistRooms(nextRooms: Map<string, RoomRecord>, res: ServerResponse): boolean {
    const temporaryFile = `${saveFile}.${randomUUID()}.tmp`;
    try {
      const mode = fs.statSync(saveFile, { throwIfNoEntry: false })?.mode;
      fs.writeFileSync(temporaryFile, JSON.stringify(Array.from(nextRooms.values())), { mode: 0o600 });
      if (mode !== undefined) fs.chmodSync(temporaryFile, mode & 0o777);
      fs.renameSync(temporaryFile, saveFile);
    } catch {
      try {
        fs.rmSync(temporaryFile, { force: true });
      } catch {
        // Storage may be unavailable. Keep serving the last saved rooms.
      }
      sendJson(res, 500, { error: 'Could not save the room changes. Please try again.' });
      return false;
    }
    rooms = nextRooms;
    return true;
  }

  function getClientCount(roomId: string): number {
    const clients = pollers.get(roomId);
    if (clients) {
      const now = Date.now();
      for (const [id, until] of clients) if (until <= now) clients.delete(id);
      if (!clients.size) pollers.delete(roomId);
    }
    return (subscribers.get(roomId)?.size ?? 0) + (clients?.size ?? 0);
  }

  function getTotalClientCount(): number {
    let total = 0;
    for (const roomId of rooms.keys()) total += getClientCount(roomId);
    return total;
  }

  function buildSyncPayload(room: RoomRecord, clientId?: string | null) {
    return {
      roomId: room.roomId,
      instanceId: room.instanceId,
      gameType: room.gameType,
      phase: room.phase,
      version: room.version,
      lobby: room.lobby,
      state: room.state,
      seatOwners: room.seatOwners,
      clientId: clientId ?? null,
      connectedClients: getClientCount(room.roomId),
    };
  }

  function broadcast(roomId: string, eventName: string, payload: unknown): void {
    const clients = subscribers.get(roomId);
    if (!clients || clients.size === 0) return;
    const msg = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const client of clients) {
      try {
        client.res.write(msg);
      } catch {
        clients.delete(client);
      }
    }
  }

  /** `stateKnown`: the sender already holds this state, so the reply leaves it out. */
  function saveRoom(room: RoomRecord, clientId: string, res: ServerResponse, stateKnown = false): void {
    if (!persistRooms(new Map(rooms).set(room.roomId, room), res)) return;
    rememberState(room);
    const payload = buildSyncPayload(room, clientId);
    broadcast(room.roomId, 'sync', payload);
    answerWaiting(room.roomId);
    sendJson(res, 200, stateKnown ? { ...payload, state: undefined, stateKnown } : payload);
  }

  function removeRoom(roomId: string, res: ServerResponse): void {
    const remaining = new Map(rooms);
    remaining.delete(roomId);
    if (!persistRooms(remaining, res)) return;
    // The last lobby member can leave while their event stream is still open.
    const clients = subscribers.get(roomId);
    subscribers.delete(roomId);
    pollers.delete(roomId);
    recent.delete(roomId);
    answerWaiting(roomId);
    if (clients) {
      for (const client of clients) client.res.end();
    }
    sendJson(res, 200, { deleted: true });
  }

  const heartbeat = setInterval(() => {
    for (const clients of subscribers.values()) {
      for (const client of clients) {
        try {
          client.res.write(': ping\n\n');
        } catch {
          clients.delete(client);
        }
      }
    }
  }, 20000);
  heartbeat.unref?.();

  const middleware: RoomSyncMiddleware = async (req, res, next) => {
      const urlStr = req.url ?? '';
      if (req.method === 'GET' && (urlStr === '/api/network-info' || urlStr.startsWith('/api/network-info?'))) {
        sendJson(res, 200, options.publicUrl
          ? { addresses: [], publicUrl: options.publicUrl() }
          : { addresses: selectLanIpv4Addresses(), publicUrl: null });
        return;
      }
      if (!urlStr.startsWith('/api/rooms')) {
        next();
        return;
      }

      // Guard mutating room endpoints against cross-origin browser requests and non-JSON posts.
      if (req.method === 'POST' || req.method === 'DELETE') {
        const origin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
        const host = typeof req.headers.host === 'string' ? req.headers.host : '';
        if (origin && host) {
          let originMatches = false;
          try {
            originMatches = new URL(origin).host.toLowerCase() === host.toLowerCase();
          } catch {
            originMatches = false;
          }
          if (!originMatches && options.publicUrl?.() === origin) {
            originMatches = true;
          }
          if (!originMatches) {
            sendJson(res, 403, { error: 'Cross-origin room mutations are not allowed.' });
            return;
          }
        }
        const contentType =
          typeof req.headers['content-type'] === 'string'
            ? req.headers['content-type'].trim().toLowerCase()
            : '';
        if (contentType && !contentType.startsWith('application/json')) {
          sendJson(res, 415, { error: 'Content-Type must be application/json.' });
          return;
        }
      }

      const parsedUrl = new URL(urlStr, 'http://localhost');
      const parts = parsedUrl.pathname.split('/').filter(Boolean);

      // GET /api/rooms -> list active lobbies & games (optionally filtered by ?gameType=)
      if (req.method === 'GET' && parts.length === 2) {
        const filterGame = parsedUrl.searchParams.get('gameType');
        const active = Array.from(rooms.values())
          .filter((r) => !filterGame || r.gameType === filterGame)
          .sort((a, b) => b.updatedAt - a.updatedAt)
          .map((r) => ({
            roomId: r.roomId,
            instanceId: r.instanceId,
            gameType: r.gameType,
            phase: r.phase,
            version: r.version,
            updatedAt: r.updatedAt,
            playersSummary:
              r.phase === 'lobby'
                ? r.lobby.members.map((m) => m.name || 'Player')
                : r.playersSummary,
            turn: r.turn,
            connectedClients: getClientCount(r.roomId),
            memberCount: r.lobby.members.length,
            hostAsDisplay: Boolean(r.lobby.hostAsDisplay),
          }));
        sendJson(res, 200, { rooms: active });
        return;
      }

      if (parts.length >= 3) {
        let decodedRoom: string;
        try {
          decodedRoom = decodeURIComponent(parts[2]);
        } catch {
          sendJson(res, 400, { error: 'Invalid room code encoding' });
          return;
        }
        const roomId = sanitizeRoomId(decodedRoom);

        // GET /api/rooms/:roomId -> snapshot
        if (req.method === 'GET' && parts.length === 3) {
          const room = rooms.get(roomId);
          const pollId = parsedUrl.searchParams.get('pollId');
          if (options.publicUrl && pollId !== null) {
            const instance = parsedUrl.searchParams.get('instanceId');
            if (!room || (instance !== null && room.instanceId !== instance)) {
              res.writeHead(204, { 'Cache-Control': 'no-store' }).end();
              return;
            }
            if (!/^[a-zA-Z0-9_-]{1,64}$/.test(pollId)) {
              sendJson(res, 400, { error: 'Invalid subscription ID.' });
              return;
            }
            const count = getClientCount(roomId);
            const clients = pollers.get(roomId) ?? new Map<string, number>();
            if (!clients.has(pollId) && (count >= maxSubscribersPerRoom || getTotalClientCount() >= maxTotalSubscribers)) {
              sendJson(res, 429, { error: 'Too many active connections.' });
              return;
            }
            const isNew = !clients.has(pollId);
            clients.set(pollId, Date.now() + 12_000);
            pollers.set(roomId, clients);
            if (isNew) answerWaiting(roomId);
            // Devices that understand patches say so; the rest get the whole game.
            const known = Number(parsedUrl.searchParams.get('version') ?? NaN);
            const wantsPatch = parsedUrl.searchParams.get('patch') === '1';
            const news = (now: RoomRecord) => (wantsPatch && buildPatchPayload(now, known)) || buildSyncPayload(now);
            if (instance === room.instanceId && parsedUrl.searchParams.get('version') === String(room.version)) {
              if (parsedUrl.searchParams.get('wait') !== '1') {
                sendJson(res, 200, { connectedClients: getClientCount(roomId) });
                return;
              }
              const answers = waiting.get(roomId) ?? new Set<() => void>();
              waiting.set(roomId, answers);
              const answer = () => {
                clearTimeout(timer);
                answers.delete(answer);
                if (res.destroyed) return;
                const now = rooms.get(roomId);
                if (!now || now.instanceId !== instance) {
                  res.writeHead(204, { 'Cache-Control': 'no-store' }).end();
                } else if (now.version !== room.version) {
                  sendJson(res, 200, news(now));
                } else {
                  sendJson(res, 200, { connectedClients: getClientCount(roomId), waited: true });
                }
              };
              const timer = setTimeout(answer, POLL_HOLD_MS);
              answers.add(answer);
              res.on('close', () => {
                clearTimeout(timer);
                answers.delete(answer);
              });
              return;
            }
            sendJson(res, 200, news(room));
            return;
          }
          if (!room) {
            sendJson(res, 404, { error: 'Room not found' });
            return;
          }
          sendJson(res, 200, buildSyncPayload(room));
          return;
        }

        // GET /api/rooms/:roomId/events -> SSE stream
        if (req.method === 'GET' && parts.length === 4 && parts[3] === 'events') {
          const room = rooms.get(roomId);
          const instanceId = parsedUrl.searchParams.get('instanceId');
          if (!room || (instanceId !== null && instanceId !== room.instanceId)) {
            // HTTP 204 tells EventSource to stop reconnecting to this room.
            res.statusCode = 204;
            res.setHeader('Cache-Control', 'no-store');
            res.end();
            return;
          }
          if (
            getClientCount(roomId) >= maxSubscribersPerRoom ||
            getTotalClientCount() >= maxTotalSubscribers
          ) {
            sendJson(res, 429, { error: 'Too many active connections.' });
            return;
          }
          res.writeHead(200, {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache, no-transform',
            Connection: 'keep-alive',
            'X-Accel-Buffering': 'no',
          });

          const client: SseClient = {
            id: randomUUID(),
            res,
          };

          if (!subscribers.has(roomId)) {
            subscribers.set(roomId, new Set());
          }
          subscribers.get(roomId)!.add(client);

          const connectedClients = getClientCount(roomId);
          res.write(`event: sync\ndata: ${JSON.stringify(buildSyncPayload(room))}\n\n`);
          broadcast(roomId, 'presence', { roomId, connectedClients });

          res.on('close', () => {
            const set = subscribers.get(roomId);
            if (set?.delete(client)) {
              if (set.size === 0) subscribers.delete(roomId);
              broadcast(roomId, 'presence', {
                roomId,
                connectedClients: set.size,
              });
            }
          });
          return;
        }

        // POST /api/rooms/:roomId/lobby -> atomic lobby & seat actions
        if (req.method === 'POST' && parts.length === 4 && parts[3] === 'lobby') {
          try {
            const body = (await readJsonBody(req, maxBodyBytes)) as Record<string, unknown>;
            const action = String(body.action ?? '');
            const clientId = String(body.clientId ?? '');

            if (!clientId) {
              sendJson(res, 400, { error: 'Missing clientId' });
              return;
            }

            if (action === 'create') {
              if (rooms.has(roomId)) {
                sendJson(res, 409, {
                  error: `Room ${roomId} already exists. Join it or choose a different room code.`,
                });
                return;
              }
              if (rooms.size >= maxRooms) {
                sendJson(res, 429, {
                  error: 'Maximum number of active rooms reached. Delete an unused room first.',
                });
                return;
              }
              const name = String(body.name ?? 'Player 1').trim().slice(0, 24) || 'Player 1';
              const gameType = sanitizeGameType(body.gameType);
              const hostAsDisplay = Boolean(body.hostAsDisplay);
              const rawMax =
                typeof body.maxPlayers === 'number'
                  ? Math.round(body.maxPlayers)
                  : defaultMaxPlayersFor(gameType);
              const maxPlayers = Math.max(1, Math.min(20, rawMax));
              const useBlightedIslandCard =
                body.useBlightedIslandCard !== false;
              const terrainId =
                typeof body.terrainId === 'string' ? body.terrainId : 'castle';
              const settings =
                body.settings && typeof body.settings === 'object'
                  ? (body.settings as Record<string, unknown>)
                  : {};
              const record: RoomRecord = {
                roomId,
                instanceId: randomUUID(),
                gameType,
                phase: 'lobby',
                version: 1,
                lobby: {
                  hostClientId: clientId,
                  hostAsDisplay,
                  maxPlayers,
                  useBlightedIslandCard,
                  terrainId,
                  settings,
                  members: hostAsDisplay
                    ? []
                    : [
                        {
                          clientId,
                          name,
                          spiritId: null,
                          boardId: gameType === 'spirit-island' ? 'A' : null,
                          fighterIds: [],
                          meta: {},
                          ready: false,
                        },
                      ],
                },
                state: null,
                seatOwners: {},
                updatedAt: Date.now(),
                playersSummary: hostAsDisplay ? [] : [name],
                turn: 1,
              };
              saveRoom(record, clientId, res);
              return;
            }

            const current = rooms.get(roomId);
            if (!current) {
              sendJson(res, 404, { error: 'Room not found' });
              return;
            }

            // Stale-tab guard (not auth — instanceId is broadcast): a tab left
            // open from a deleted room must not mutate a new room reusing the
            // same code. Honest clients always echo the last-seen instanceId;
            // requests without one (fresh join by code) stay allowed.
            const claimedInstance =
              typeof body.instanceId === 'string' ? body.instanceId : '';
            if (claimedInstance && claimedInstance !== current.instanceId) {
              sendJson(res, 409, {
                error: 'This table has closed. Return to the hub to choose a room.',
              });
              return;
            }

            // Stage lobby and seat changes until the updated record has been saved.
            const room = {
              ...current,
              lobby: structuredClone(current.lobby),
              seatOwners: { ...current.seatOwners },
            };
            const maxPlayers =
              room.lobby.maxPlayers ?? defaultMaxPlayersFor(room.gameType);

            if (action === 'join') {
              if (room.phase === 'lobby') {
                const existingMember = room.lobby.members.find(
                  (m) => m.clientId === clientId
                );
                if (!existingMember) {
                  if (room.lobby.members.length >= maxPlayers) {
                    sendJson(res, 409, {
                      error: `Lobby is full (max ${maxPlayers} players)`,
                    });
                    return;
                  }
                  const defaultName = `Player ${room.lobby.members.length + 1}`;
                  const name =
                    String(body.name ?? defaultName).trim().slice(0, 24) || defaultName;
                  room.lobby.members.push({
                    clientId,
                    name,
                    spiritId: null,
                    boardId:
                      room.gameType === 'spirit-island'
                        ? firstFreeBoard(room.lobby.members)
                        : null,
                    fighterIds: [],
                    meta: {},
                    ready: false,
                  });
                  room.version += 1;
                  room.updatedAt = Date.now();
                  saveRoom(room, clientId, res);
                  return;
                }
              }
              sendJson(res, 200, buildSyncPayload(room, clientId));
              return;
            }

            if (action === 'update_member' && room.phase === 'lobby') {
              const member = room.lobby.members.find(
                (m) => m.clientId === clientId
              );
              if (!member) {
                sendJson(res, 404, { error: 'Not in lobby' });
                return;
              }

              if (typeof body.name === 'string') {
                member.name = body.name.slice(0, 24);
              }

              if ('spiritId' in body) {
                const desired = (body.spiritId as string | null) ?? null;
                if (desired !== null) {
                  const takenByOther = room.lobby.members.some(
                    (m) => m.clientId !== clientId && m.spiritId === desired
                  );
                  if (takenByOther) {
                    sendJson(res, 409, {
                      error: 'That Spirit is already claimed by another player.',
                    });
                    return;
                  }
                }
                member.spiritId = desired;
                if (!desired) member.ready = false;
              }

              if ('boardId' in body) {
                const desiredBoard = (body.boardId as string | null) ?? null;
                if (desiredBoard !== null) {
                  const takenByOther = room.lobby.members.some(
                    (m) => m.clientId !== clientId && m.boardId === desiredBoard
                  );
                  if (takenByOther) {
                    sendJson(res, 409, {
                      error: 'That Board is already claimed by another player.',
                    });
                    return;
                  }
                }
                member.boardId = desiredBoard;
              }

              if ('fighterIds' in body && Array.isArray(body.fighterIds)) {
                const desiredFighters = (body.fighterIds as string[]).slice(0, 2);
                const uniqueDesired = Array.from(new Set(desiredFighters));
                for (const fid of uniqueDesired) {
                  const takenByOther = room.lobby.members.some(
                    (m) => m.clientId !== clientId && m.fighterIds.includes(fid)
                  );
                  if (takenByOther) {
                    sendJson(res, 409, {
                      error: 'That Fighter is already drafted by the other player.',
                    });
                    return;
                  }
                }
                member.fighterIds = uniqueDesired;
                if (member.fighterIds.length < 2) member.ready = false;
              }

              if (body.meta && typeof body.meta === 'object') {
                const incoming = body.meta as Record<string, unknown>;
                const uniqueKey =
                  typeof body.uniqueMetaKey === 'string' ? body.uniqueMetaKey : null;
                if (uniqueKey && incoming[uniqueKey] != null) {
                  const desiredVal = incoming[uniqueKey];
                  const taken = room.lobby.members.some(
                    (m) =>
                      m.clientId !== clientId && m.meta?.[uniqueKey] === desiredVal
                  );
                  if (taken) {
                    sendJson(res, 409, {
                      error: 'That selection is already claimed by another player.',
                    });
                    return;
                  }
                }
                member.meta = { ...(member.meta ?? {}), ...incoming };
              }

              if (typeof body.ready === 'boolean') {
                const validReady =
                  room.gameType === 'spirit-island'
                    ? Boolean(member.spiritId && member.boardId)
                    : room.gameType === 'tag-team'
                    ? member.fighterIds.length === 2
                    : true;
                member.ready = Boolean(body.ready && validReady);
              }

              room.version += 1;
              room.updatedAt = Date.now();
              saveRoom(room, clientId, res);
              return;
            }

            if (action === 'update_settings' && room.phase === 'lobby') {
              if (room.lobby.hostClientId !== clientId) {
                sendJson(res, 403, { error: 'Only the host can change settings' });
                return;
              }
              if (typeof body.useBlightedIslandCard === 'boolean') {
                room.lobby.useBlightedIslandCard = body.useBlightedIslandCard;
              }
              if (typeof body.terrainId === 'string') {
                room.lobby.terrainId = body.terrainId;
              }
              if (body.settings && typeof body.settings === 'object') {
                room.lobby.settings = {
                  ...(room.lobby.settings ?? {}),
                  ...(body.settings as Record<string, unknown>),
                };
              }
              room.version += 1;
              room.updatedAt = Date.now();
              saveRoom(room, clientId, res);
              return;
            }

            if (action === 'kick_member' && room.phase === 'lobby') {
              if (room.lobby.hostClientId !== clientId) {
                sendJson(res, 403, { error: 'Only the host can remove players' });
                return;
              }
              const targetClientId = String(body.targetClientId ?? '');
              if (!targetClientId || targetClientId === room.lobby.hostClientId) {
                sendJson(res, 400, { error: 'Invalid target player' });
                return;
              }
              room.lobby.members = room.lobby.members.filter(
                (m) => m.clientId !== targetClientId
              );
              room.version += 1;
              room.updatedAt = Date.now();
              saveRoom(room, clientId, res);
              return;
            }

            if (action === 'leave' && room.phase === 'lobby') {
              if (room.lobby.hostAsDisplay && room.lobby.hostClientId === clientId) {
                removeRoom(roomId, res);
                return;
              }
              room.lobby.members = room.lobby.members.filter(
                (m) => m.clientId !== clientId
              );
              if (room.lobby.members.length === 0 && !room.lobby.hostAsDisplay) {
                removeRoom(roomId, res);
                return;
              }
              if (room.lobby.hostClientId === clientId && room.lobby.members.length > 0) {
                room.lobby.hostClientId = room.lobby.members[0].clientId;
              }
              room.version += 1;
              room.updatedAt = Date.now();
              saveRoom(room, clientId, res);
              return;
            }

            if (action === 'start' && room.phase === 'lobby') {
              if (room.lobby.hostClientId !== clientId) {
                sendJson(res, 403, { error: 'Only the host can start the game' });
                return;
              }
              if (!body.state || !body.seatOwners) {
                sendJson(res, 400, { error: 'Missing initial state or seatOwners' });
                return;
              }
              const summary = extractSummary(body.state);
              room.phase = 'playing';
              room.state = body.state;
              room.seatOwners = body.seatOwners as Record<string, string>;
              room.playersSummary = summary.playersSummary;
              room.turn = summary.turn;
              room.version += 1;
              room.updatedAt = Date.now();
              saveRoom(room, clientId, res);
              return;
            }

            if (action === 'claim_seat' && room.phase === 'playing') {
              const playerId = String(body.playerId ?? '');
              const forceTakeover = Boolean(body.force);
              if (!playerId) {
                sendJson(res, 400, { error: 'Missing playerId' });
                return;
              }
              const currentOwner = room.seatOwners[playerId];
              if (currentOwner && currentOwner !== clientId && !forceTakeover) {
                sendJson(res, 409, {
                  error: 'Seat is currently claimed by another player.',
                });
                return;
              }
              for (const [pid, owner] of Object.entries(room.seatOwners)) {
                if (owner === clientId) delete room.seatOwners[pid];
              }
              room.seatOwners[playerId] = clientId;
              room.version += 1;
              room.updatedAt = Date.now();
              saveRoom(room, clientId, res);
              return;
            }

            sendJson(res, 400, { error: `Unknown lobby action: ${action}` });
          } catch (err) {
            if (err instanceof PayloadTooLargeError) {
              sendJson(res, 413, { error: 'Request payload is too large.' });
            } else {
              sendJson(res, 400, { error: 'Invalid JSON payload' });
            }
          }
          return;
        }

        const updatingState = req.method === 'POST' && parts.length === 4 && parts[3] === 'state';
        const deletingRoom = req.method === 'DELETE' && parts.length === 3;
        if (updatingState || deletingRoom) {
          try {
            const body = (await readJsonBody(req, maxBodyBytes)) as Record<string, unknown> | null;
            if (
              typeof body?.instanceId !== 'string' || !body.instanceId ||
              typeof body.baseVersion !== 'number' || !Number.isSafeInteger(body.baseVersion) ||
              body.baseVersion < 0
            ) {
              sendJson(res, 400, {
                error: 'A room identity and version are required. Refresh and try again.',
              });
              return;
            }

            const room = rooms.get(roomId);
            if (!room) {
              sendJson(res, 404, { error: 'Room not found. Return to the room list.' });
              return;
            }
            if (room.instanceId !== body.instanceId) {
              sendJson(res, 409, {
                error: 'This code now belongs to a different room. Refresh the room list.',
              });
              return;
            }
            if (updatingState && room.phase !== 'playing') {
              sendJson(res, 409, { error: 'Start the game before saving moves.' });
              return;
            }
            if (room.version !== body.baseVersion) {
              sendJson(res, 409, {
                error: updatingState
                  ? 'The game has changed. Use the latest game state.'
                  : 'This room has changed. Refresh the room list before deleting it.',
                snapshot: updatingState ? buildSyncPayload(room) : undefined,
              });
              return;
            }

            if (deletingRoom) {
              if (getClientCount(roomId) > 0) {
                sendJson(res, 409, {
                  error: 'Someone is connected to this room. Try again after everyone disconnects.',
                });
                return;
              }
              removeRoom(roomId, res);
              return;
            }

            // A move can arrive as the change from `baseVersion`, checked above to be the current version.
            const stateKnown = typeof body.hash === 'string';
            if (stateKnown && !body.state) {
              try {
                const state = applyPatch(room.state, body.patch as Patch | null);
                if (fingerprint(state) !== body.hash) throw new Error('Patch does not fit.');
                body.state = state;
              } catch {
                sendJson(res, 422, { error: 'Send the whole game.', needState: true });
                return;
              }
            }
            if (!body.state || typeof body.clientId !== 'string' || !body.clientId) {
              sendJson(res, 400, { error: 'A game state and player ID are required to save a move.' });
              return;
            }
            const isSeatOwner = Object.values(room.seatOwners).includes(body.clientId);
            const isDisplayHost = Boolean(room.lobby.hostAsDisplay) && room.lobby.hostClientId === body.clientId;
            if (!isSeatOwner && !isDisplayHost) {
              sendJson(res, 403, { error: 'Claim a seat in this game before saving moves.' });
              return;
            }
            saveRoom({
              ...room,
              ...extractSummary(body.state),
              state: body.state,
              version: room.version + 1,
              updatedAt: Date.now(),
            }, body.clientId, res, stateKnown);
          } catch (err) {
            if (err instanceof PayloadTooLargeError) {
              sendJson(res, 413, { error: 'Request payload is too large.' });
            } else {
              sendJson(res, 400, { error: 'Invalid JSON payload' });
            }
          }
          return;
        }
      }

      next();
    };

  function close(): void {
    clearInterval(heartbeat);
    for (const clients of subscribers.values()) {
      for (const client of clients) {
        try {
          client.res.end();
        } catch {
          // ignore
        }
      }
    }
    for (const roomId of [...waiting.keys()]) answerWaiting(roomId);
    subscribers.clear();
    pollers.clear();
  }

  return { middleware, close };
}

export function lanSyncPlugin(saveFile = path.resolve('.lan-rooms.json')): Plugin {
  const { middleware } = createRoomSyncMiddleware({ saveFile });

  function attachMiddleware(server: ViteDevServer | PreviewServer): void {
    server.middlewares.use(middleware);
  }

  return {
    name: 'board-game-hub-lan-sync',
    configureServer(server) {
      attachMiddleware(server);
    },
    configurePreviewServer(server) {
      attachMiddleware(server);
    },
  };
}
