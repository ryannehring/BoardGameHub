import fs from 'node:fs';
import { IncomingMessage, type ServerResponse } from 'node:http';
import { Socket } from 'node:net';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import type { Connect, ViteDevServer } from 'vite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { lanSyncPlugin } from './lanSyncPlugin';

// Exercise the actual middleware without opening a LAN port.
function roomApi(saveFile: string) {
  let handle!: Connect.NextHandleFunction;
  const configure = lanSyncPlugin(saveFile).configureServer;
  if (typeof configure !== 'function') throw new Error('Missing room middleware');
  configure({
    middlewares: { use(fn: Connect.NextHandleFunction) { handle = fn; } },
  } as ViteDevServer);

  return async (method: string, route: string, body?: unknown, headers?: Record<string, string>) => {
    const req = new IncomingMessage(new Socket());
    req.method = method;
    req.url = `/api/rooms${route}`;
    if (headers) {
      for (const [k, v] of Object.entries(headers)) req.headers[k.toLowerCase()] = v;
    }
    if (body !== undefined) req.push(Buffer.from(JSON.stringify(body)));
    req.push(null);
    const res = Object.assign(new PassThrough(), {
      statusCode: 200,
      setHeader() {},
      writeHead(status: number) { this.statusCode = status; },
    });
    let text = '';
    res.on('data', (chunk: Buffer) => { text += chunk.toString(); });
    await handle(req, res as unknown as ServerResponse, () => {
      res.statusCode = 404;
      res.end('{}');
    });
    return {
      status: res.statusCode,
      json: () => JSON.parse(text),
      text: () => text,
      disconnect: () => res.emit('close'),
    };
  };
}

const host = 'host-browser';
const guest = 'guest-browser';
const initial = { turn: 1, players: [{ name: 'Alex' }, { name: 'Robin' }] };
const seatOwners = { p1: host, p2: guest };
const create = { action: 'create', gameType: 'toy-battle', name: 'Alex', clientId: host };
const start = { action: 'start', clientId: host, state: initial, seatOwners };
const room = '/MATCH';
const lobby = room + '/lobby';
const state = room + '/state';
function revision(snapshot: { instanceId: string; version: number }) {
  return { instanceId: snapshot.instanceId, baseVersion: snapshot.version };
}

describe('saved LAN rooms', () => {
  let directory: string;
  let saveFile: string;
  let request: ReturnType<typeof roomApi>;

  beforeEach(() => {
    directory = fs.mkdtempSync(path.resolve('.test-lan-rooms-'));
    const store = path.join(directory, 'store');
    fs.mkdirSync(store);
    saveFile = path.join(store, '.lan-rooms.json');
    request = roomApi(saveFile);
  });

  afterEach(() => {
    fs.rmSync(directory, { recursive: true, force: true });
  });

  it('keeps the existing match when someone creates a room with the same code', async () => {
    const created = (await request('POST', lobby, create)).json();
    if (process.platform !== 'win32') {
      expect(fs.statSync(saveFile).mode & 0o077).toBe(0);
    }
    const duplicate = await request('POST', '/match/lobby', { ...create, clientId: guest });
    expect(duplicate.status).toBe(409);
    expect(duplicate.json().error).toMatch(/join/i);
    expect(duplicate.json().error).toMatch(/code/i);
    expect(created.instanceId).toMatch(/^[0-9a-f-]{36}$/i);
    expect((await request('GET', room)).json()).toMatchObject({
      instanceId: created.instanceId, version: 1, lobby: { hostClientId: host },
    });
    expect((await request('GET', '')).json().rooms).toMatchObject([
      { roomId: 'MATCH', instanceId: created.instanceId, version: 1 },
    ]);
  });

  it('accepts just one of two moves from the same snapshot and returns the current state to both players', async () => {
    await request('POST', lobby, create);
    await request('POST', lobby, { action: 'join', clientId: guest, name: 'Robin' });
    const playing = (await request('POST', lobby, start)).json();
    const write = { ...revision(playing), state: { ...initial, turn: 2 } };
    const responses = await Promise.all([
      request('POST', state, { ...write, clientId: host }),
      request('POST', state, { ...write, clientId: guest, state: { ...initial, turn: 3 } }),
    ]);
    expect(responses.map(r => r.status).sort()).toEqual([200, 409]);
    const accepted = responses.find(r => r.status === 200)!.json();
    expect(accepted).toMatchObject({
      instanceId: playing.instanceId, roomId: 'MATCH', phase: 'playing', gameType: 'toy-battle',
      version: playing.version + 1, lobby: playing.lobby, seatOwners, connectedClients: 0,
      state: accepted.clientId === host ? { ...initial, turn: 2 } : { ...initial, turn: 3 },
    });
    const { clientId: _writer, ...current } = accepted;
    expect(responses.find(r => r.status === 409)!.json()).toMatchObject({
      error: expect.any(String), snapshot: current,
    });
    expect((await roomApi(saveFile)('GET', room)).json()).toMatchObject(current);
  });

  it('requires the match revision, a game in progress and a current seat', async () => {
    const created = (await request('POST', lobby, create)).json();
    const move = { state: { ...initial, turn: 2 }, clientId: host };
    expect((await request('POST', state, { ...move, ...revision(created) })).status).toBe(409);
    const playing = (await request('POST', lobby, start)).json();
    for (const precondition of [{}, { instanceId: playing.instanceId }, { baseVersion: playing.version }]) {
      expect((await request('POST', state, { ...move, ...precondition })).status).toBe(400);
      expect((await request('DELETE', room, precondition)).status).toBe(400);
    }
    expect((await request('POST', state, { ...revision(playing), state: initial })).status).toBe(400);
    expect((await request('POST', state, { ...revision(playing), clientId: host })).status).toBe(400);
    // The original host can lose their seat while their browser is still open.
    const claimed = (await request('POST', lobby, {
      action: 'claim_seat', clientId: 'replacement', playerId: 'p1', force: true,
    })).json();
    const denied = await request('POST', state, { ...move, ...revision(claimed) });
    expect(denied.status).toBe(403);
    expect(denied.json().error).toMatch(/seat/i);
    expect((await request('GET', room)).json()).toMatchObject({
      state: initial, version: claimed.version, seatOwners: { p1: 'replacement', p2: guest },
    });
  });

  it('checks the live connections again after the room list was fetched', async () => {
    const created = (await request('POST', lobby, create)).json();
    const [listed] = (await request('GET', '')).json().rooms;
    expect(listed.connectedClients).toBe(0);
    const first = await request('GET', room + '/events');
    const second = await request('GET', room + '/events');
    const firstSync = first.text().split('\n\n')[0].split('\ndata: ')[1];
    expect(JSON.parse(firstSync)).toMatchObject({
      roomId: 'MATCH', instanceId: created.instanceId, connectedClients: 1,
    });
    expect((await request('DELETE', room, revision(listed))).status).toBe(409);
    first.disconnect();
    expect((await request('GET', room)).json().connectedClients).toBe(1);
    expect((await request('DELETE', room, revision(listed))).status).toBe(409);
    second.disconnect();
    const removed = await request('DELETE', room, revision(listed));
    expect(removed.status).toBe(200);
    expect(removed.json()).toEqual({ deleted: true });
  });

  it('ends subscriptions to missing or replaced rooms without counting them in the new room', async () => {
    const events = room + '/events';
    expect((await request('GET', events)).status).toBe(204);
    const oldRoom = (await request('POST', lobby, create)).json();
    expect(oldRoom.connectedClients).toBe(0);
    const oldUrl = events + '?instanceId=' + encodeURIComponent(oldRoom.instanceId);
    const stream = await request('GET', oldUrl);
    expect(stream.status).toBe(200);
    expect((await request('GET', room)).json().connectedClients).toBe(1);
    await request('POST', lobby, { action: 'leave', clientId: host });
    expect((await request('GET', oldUrl)).status).toBe(204);
    const replacement = (await request('POST', lobby, create)).json();
    expect((await request('GET', oldUrl)).status).toBe(204);
    expect((await request('GET', room)).json().connectedClients).toBe(0);
    expect(stream.text()).not.toContain(replacement.instanceId);
  });

  it('keeps changed rooms and rejects old requests after a deletion or reuse of the code', async () => {
    const oldLobby = (await request('POST', lobby, create)).json();
    const oldGame = (await request('POST', lobby, start)).json();
    await request('POST', '/OTHER/lobby', create);
    const staleDelete = await request('DELETE', room, revision(oldLobby));
    expect(staleDelete.status).toBe(409);
    expect((await request('DELETE', room, revision(oldGame))).json()).toEqual({ deleted: true });
    request = roomApi(saveFile);
    expect((await request('GET', '')).json().rooms.map((r: { roomId: string }) => r.roomId)).toEqual(['OTHER']);
    const oldMove = { ...revision(oldGame), state: { ...initial, turn: 7 }, clientId: host };
    expect((await request('POST', state, oldMove)).status).toBe(404);
    expect((await request('GET', room)).status).toBe(404);
    const newLobby = (await request('POST', lobby, create)).json();
    const newGame = (await request('POST', lobby, start)).json();
    expect(newLobby.instanceId).not.toBe(oldLobby.instanceId);
    expect(newGame.version).toBe(oldGame.version);
    expect((await request('DELETE', room, revision(oldGame))).status).toBe(409);
    const staleMove = await request('POST', state, oldMove);
    expect(staleMove.status).toBe(409);
    expect(staleMove.json()).not.toHaveProperty('snapshot');
    expect((await request('GET', room)).json()).toMatchObject({
      instanceId: newLobby.instanceId, version: newGame.version, state: initial,
    });
  });

  it('keeps the room in memory and on disk if the deletion cannot be saved', async () => {
    const created = (await request('POST', lobby, create)).json();
    const store = path.dirname(saveFile);
    const offline = path.join(directory, 'offline');
    fs.renameSync(store, offline);
    fs.writeFileSync(store, 'Storage unavailable');
    const result = await request('DELETE', room, revision(created));
    expect(result.status).toBe(500);
    expect(result.json().error).toEqual(expect.any(String));
    expect((await request('GET', room)).json()).toMatchObject({ instanceId: created.instanceId });
    fs.unlinkSync(store);
    fs.renameSync(offline, store);
    expect((await roomApi(saveFile)('GET', room)).json()).toMatchObject({ instanceId: created.instanceId });
    expect((await request('DELETE', room, revision(created))).json()).toEqual({ deleted: true });
    expect(JSON.parse(fs.readFileSync(saveFile, 'utf8'))).toEqual([]);
  });

  it('restores old saved games with a stable identity and keeps their state and settings', async () => {
    const legacy = {
      roomId: 'MATCH', phase: 'playing', gameType: 'toy-battle', version: 9,
      updatedAt: 1234, state: initial, seatOwners, playersSummary: ['Alex', 'Robin'], turn: 1,
      lobby: { hostClientId: host, useBlightedIslandCard: false, settings: { map: 'ice' }, members: [] },
    };
    fs.writeFileSync(saveFile, JSON.stringify([legacy]), { mode: 0o600 });
    const previousMode = fs.statSync(saveFile).mode & 0o777;
    request = roomApi(saveFile);
    const loaded = (await request('GET', room)).json();
    expect(loaded).toMatchObject({
      instanceId: expect.stringMatching(/.+/), version: 9, state: initial, seatOwners, lobby: legacy.lobby,
    });
    request = roomApi(saveFile);
    expect((await request('GET', room)).json().instanceId).toBe(loaded.instanceId);
    expect((await request('POST', state, {
      ...revision(loaded), clientId: host, state: { ...initial, turn: 2 },
    })).status).toBe(200);
    expect(JSON.parse(fs.readFileSync(saveFile, 'utf8'))).toMatchObject([
      { roomId: 'MATCH', instanceId: loaded.instanceId, version: 10, lobby: legacy.lobby },
    ]);
    expect(fs.statSync(saveFile).mode & 0o777).toBe(previousMode);
  });

  it('rejects lobby actions carrying a stale instanceId and caps join names', async () => {
    const created = (await request('POST', lobby, create)).json();
    const stale = '00000000-0000-0000-0000-000000000000';
    expect((await request('POST', lobby, {
      action: 'join', clientId: guest, name: 'Robin', instanceId: stale,
    })).status).toBe(409);
    const longName = 'A'.repeat(40);
    const joined = (await request('POST', lobby, {
      action: 'join', clientId: guest, name: longName, instanceId: created.instanceId,
    })).json();
    expect(joined.lobby.members.find((m: { clientId: string }) => m.clientId === guest).name).toHaveLength(24);
    expect((await request('POST', lobby, { ...start, instanceId: stale })).status).toBe(409);
    expect((await request('GET', room)).json().phase).toBe('lobby');
    const playing = (await request('POST', lobby, { ...start, instanceId: created.instanceId })).json();
    expect(playing.phase).toBe('playing');
    expect((await request('POST', lobby, {
      action: 'claim_seat', clientId: 'replacement', playerId: 'p1', force: true, instanceId: stale,
    })).status).toBe(409);
    expect((await request('GET', room)).json().seatOwners).toEqual(seatOwners);
    // After delete + code reuse, the old incarnation's lobby actions stay rejected.
    expect((await request('DELETE', room, revision(playing))).json()).toEqual({ deleted: true });
    const recreated = (await request('POST', lobby, create)).json();
    expect(recreated.instanceId).not.toBe(created.instanceId);
    expect((await request('POST', lobby, {
      action: 'update_member', clientId: host, name: 'Stale tab', instanceId: created.instanceId,
    })).status).toBe(409);
    expect((await request('GET', room)).json()).toMatchObject({ instanceId: recreated.instanceId, phase: 'lobby' });
  });

  it('supports Jackbox TV hostAsDisplay rooms where phones claim seats and TV host can drive AI moves', async () => {
    const tvHost = 'tv-screen-browser';
    const phone1 = 'phone-alice';
    const phone2 = 'phone-bob';
    const created = (await request('POST', '/KRAK/lobby', {
      action: 'create',
      gameType: 'feed-the-kraken',
      name: 'Main TV',
      clientId: tvHost,
      hostAsDisplay: true,
    })).json();
    expect(created.lobby.hostAsDisplay).toBe(true);
    expect(created.lobby.maxPlayers).toBe(11);
    expect(created.lobby.members).toEqual([]);

    await request('POST', '/KRAK/lobby', { action: 'join', clientId: phone1, name: 'Alice' });
    const withTwo = (await request('POST', '/KRAK/lobby', { action: 'join', clientId: phone2, name: 'Bob' })).json();
    expect(withTwo.lobby.members.map((m: { name: string }) => m.name)).toEqual(['Alice', 'Bob']);

    // Host can kick an AFK member before starting
    const afterKick = (await request('POST', '/KRAK/lobby', {
      action: 'kick_member',
      clientId: tvHost,
      targetClientId: phone2,
    })).json();
    expect(afterKick.lobby.members.map((m: { name: string }) => m.name)).toEqual(['Alice']);

    // Start game where phone1 owns seat p_1, and TV screen owns no player seat
    const started = (await request('POST', '/KRAK/lobby', {
      action: 'start',
      clientId: tvHost,
      state: { round: 1, players: [{ name: 'Alice' }, { name: 'Bot' }] },
      seatOwners: { p_1: phone1 },
    })).json();
    expect(started.phase).toBe('playing');

    // TV display host can save state (e.g. advancing AI bot turns), while random outsider cannot
    const hostMove = await request('POST', '/KRAK/state', {
      ...revision(started),
      clientId: tvHost,
      state: { round: 2, players: [{ name: 'Alice' }, { name: 'Bot' }] },
    });
    expect(hostMove.status).toBe(200);
    const outsider = await request('POST', '/KRAK/state', {
      ...revision(hostMove.json()),
      clientId: 'random-stranger',
      state: { round: 3, players: [{ name: 'Alice' }, { name: 'Bot' }] },
    });
    expect(outsider.status).toBe(403);
  });

  it('rejects cross-origin and non-JSON room mutations while allowing same-origin JSON', async () => {
    const crossOrigin = await request('POST', lobby, create, {
      host: 'localhost:5173',
      origin: 'https://evil.example',
      'content-type': 'application/json',
    });
    expect(crossOrigin.status).toBe(403);

    const wrongContentType = await request('POST', lobby, create, {
      host: 'localhost:5173',
      origin: 'http://localhost:5173',
      'content-type': 'application/x-www-form-urlencoded',
    });
    expect(wrongContentType.status).toBe(415);

    const sameOrigin = await request('POST', lobby, create, {
      host: 'localhost:5173',
      origin: 'http://localhost:5173',
      'content-type': 'application/json; charset=utf-8',
    });
    expect(sameOrigin.status).toBe(200);
    const created = sameOrigin.json();
    expect(created.lobby.useBlightedIslandCard).toBe(true);

    const crossDelete = await request('DELETE', room, revision(created), {
      host: 'localhost:5173',
      origin: 'https://evil.example',
      'content-type': 'application/json',
    });
    expect(crossDelete.status).toBe(403);
  });
});
