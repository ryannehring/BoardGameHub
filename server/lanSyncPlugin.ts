import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import type { Plugin, PreviewServer, ViteDevServer } from 'vite';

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
  maxPlayers?: number;
  useBlightedIslandCard: boolean;
  terrainId?: string;
  // Generic extensible room settings for any new game
  settings?: Record<string, unknown>;
  members: LobbyMember[];
}

interface RoomRecord {
  roomId: string;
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

const PERSIST_PATH = path.resolve(process.cwd(), '.lan-rooms.json');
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
  if (gameType === 'tag-team' || gameType === 'toy-battle') return 2;
  return 4;
}

function readJsonBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf-8');
        resolve(text ? JSON.parse(text) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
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

export function lanSyncPlugin(): Plugin {
  const rooms = new Map<string, RoomRecord>();
  const subscribers = new Map<string, Set<SseClient>>();

  try {
    if (fs.existsSync(PERSIST_PATH)) {
      const parsed = JSON.parse(
        fs.readFileSync(PERSIST_PATH, 'utf-8')
      ) as RoomRecord[];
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
              gameType: gt,
              phase: r.phase || (r.state ? 'playing' : 'lobby'),
              seatOwners: r.seatOwners || {},
              lobby: {
                hostClientId: r.lobby?.hostClientId || '',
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

  function persistRooms(): void {
    try {
      fs.writeFileSync(
        PERSIST_PATH,
        JSON.stringify(Array.from(rooms.values())),
        'utf-8'
      );
    } catch {
      // ignore disk write errors
    }
  }

  function getClientCount(roomId: string): number {
    return subscribers.get(roomId)?.size ?? 0;
  }

  function buildSyncPayload(room: RoomRecord, clientId?: string | null) {
    return {
      roomId: room.roomId,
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

  function attachMiddleware(server: ViteDevServer | PreviewServer): void {
    server.middlewares.use(async (req, res, next) => {
      const urlStr = req.url ?? '';
      if (!urlStr.startsWith('/api/rooms')) {
        next();
        return;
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
          }));
        sendJson(res, 200, { rooms: active });
        return;
      }

      if (parts.length >= 3) {
        const roomId = sanitizeRoomId(decodeURIComponent(parts[2]));

        // GET /api/rooms/:roomId -> snapshot
        if (req.method === 'GET' && parts.length === 3) {
          const room = rooms.get(roomId);
          if (!room) {
            sendJson(res, 404, { error: 'Room not found' });
            return;
          }
          sendJson(res, 200, buildSyncPayload(room));
          return;
        }

        // GET /api/rooms/:roomId/events -> SSE stream
        if (req.method === 'GET' && parts.length === 4 && parts[3] === 'events') {
          res.writeHead(200, {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache, no-transform',
            Connection: 'keep-alive',
            'X-Accel-Buffering': 'no',
          });

          const client: SseClient = {
            id: `${Date.now()}_${Math.random().toString(36).slice(2)}`,
            res,
          };

          if (!subscribers.has(roomId)) {
            subscribers.set(roomId, new Set());
          }
          subscribers.get(roomId)!.add(client);

          const room = rooms.get(roomId);
          const connectedClients = getClientCount(roomId);
          if (room) {
            res.write(
              `event: sync\ndata: ${JSON.stringify(buildSyncPayload(room))}\n\n`
            );
          } else {
            res.write(
              `event: sync\ndata: ${JSON.stringify({
                roomId,
                gameType: 'spirit-island',
                phase: 'lobby',
                version: 0,
                lobby: null,
                state: null,
                seatOwners: {},
                connectedClients,
              })}\n\n`
            );
          }

          broadcast(roomId, 'presence', { roomId, connectedClients });

          req.on('close', () => {
            const set = subscribers.get(roomId);
            if (set) {
              set.delete(client);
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
            const body = (await readJsonBody(req)) as Record<string, unknown>;
            const action = String(body.action ?? '');
            const clientId = String(body.clientId ?? '');

            if (!clientId) {
              sendJson(res, 400, { error: 'Missing clientId' });
              return;
            }

            if (action === 'create') {
              const name = String(body.name ?? 'Player 1').trim() || 'Player 1';
              const gameType = sanitizeGameType(body.gameType);
              const rawMax =
                typeof body.maxPlayers === 'number'
                  ? Math.round(body.maxPlayers)
                  : defaultMaxPlayersFor(gameType);
              const maxPlayers = Math.max(1, Math.min(16, rawMax));
              const useBlightedIslandCard =
                body.useBlightedIslandCard !== false;
              const terrainId =
                typeof body.terrainId === 'string' ? body.terrainId : 'castle';
              const settings =
                body.settings && typeof body.settings === 'object'
                  ? (body.settings as Record<string, unknown>)
                  : {};
              const existing = rooms.get(roomId);
              const nextVersion = (existing?.version ?? 0) + 1;
              const record: RoomRecord = {
                roomId,
                gameType,
                phase: 'lobby',
                version: nextVersion,
                lobby: {
                  hostClientId: clientId,
                  maxPlayers,
                  useBlightedIslandCard,
                  terrainId,
                  settings,
                  members: [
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
                playersSummary: [name],
                turn: 1,
              };
              rooms.set(roomId, record);
              persistRooms();
              const payload = buildSyncPayload(record, clientId);
              broadcast(roomId, 'sync', payload);
              sendJson(res, 200, payload);
              return;
            }

            const room = rooms.get(roomId);
            if (!room) {
              sendJson(res, 404, { error: 'Room not found' });
              return;
            }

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
                    String(body.name ?? defaultName).trim() || defaultName;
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
                  persistRooms();
                  const payload = buildSyncPayload(room, clientId);
                  broadcast(roomId, 'sync', payload);
                  sendJson(res, 200, payload);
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
              persistRooms();
              const payload = buildSyncPayload(room, clientId);
              broadcast(roomId, 'sync', payload);
              sendJson(res, 200, payload);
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
              persistRooms();
              const payload = buildSyncPayload(room, clientId);
              broadcast(roomId, 'sync', payload);
              sendJson(res, 200, payload);
              return;
            }

            if (action === 'leave' && room.phase === 'lobby') {
              room.lobby.members = room.lobby.members.filter(
                (m) => m.clientId !== clientId
              );
              if (room.lobby.members.length === 0) {
                rooms.delete(roomId);
                persistRooms();
                sendJson(res, 200, { deleted: true });
                return;
              }
              if (room.lobby.hostClientId === clientId) {
                room.lobby.hostClientId = room.lobby.members[0].clientId;
              }
              room.version += 1;
              room.updatedAt = Date.now();
              persistRooms();
              const payload = buildSyncPayload(room, clientId);
              broadcast(roomId, 'sync', payload);
              sendJson(res, 200, payload);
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
              persistRooms();
              const payload = buildSyncPayload(room, clientId);
              broadcast(roomId, 'sync', payload);
              sendJson(res, 200, payload);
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
              persistRooms();
              const payload = buildSyncPayload(room, clientId);
              broadcast(roomId, 'sync', payload);
              sendJson(res, 200, payload);
              return;
            }

            sendJson(res, 400, { error: `Unknown lobby action: ${action}` });
          } catch {
            sendJson(res, 400, { error: 'Invalid JSON payload' });
          }
          return;
        }

        // POST /api/rooms/:roomId/state -> update active game state
        if (req.method === 'POST' && parts.length === 4 && parts[3] === 'state') {
          try {
            const body = (await readJsonBody(req)) as {
              state?: unknown;
              clientId?: string;
            };
            if (!body || !body.state) {
              sendJson(res, 400, { error: 'Missing state' });
              return;
            }

            const existing = rooms.get(roomId);
            const nextVersion = (existing?.version ?? 0) + 1;
            const summary = extractSummary(body.state);
            const record: RoomRecord = {
              roomId,
              gameType: existing?.gameType ?? 'spirit-island',
              phase: 'playing',
              version: nextVersion,
              lobby: existing?.lobby ?? {
                hostClientId: body.clientId ?? '',
                useBlightedIslandCard: true,
                settings: {},
                members: [],
              },
              state: body.state,
              seatOwners: existing?.seatOwners ?? {},
              updatedAt: Date.now(),
              playersSummary: summary.playersSummary,
              turn: summary.turn,
            };
            rooms.set(roomId, record);
            persistRooms();

            const payload = buildSyncPayload(record, body.clientId ?? null);
            broadcast(roomId, 'sync', payload);

            sendJson(res, 200, {
              roomId,
              version: nextVersion,
              connectedClients: payload.connectedClients,
            });
          } catch {
            sendJson(res, 400, { error: 'Invalid JSON payload' });
          }
          return;
        }
      }

      next();
    });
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
