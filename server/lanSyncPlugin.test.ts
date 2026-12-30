import fs from 'node:fs';
import { IncomingMessage, type ServerResponse } from 'node:http';
import { Socket } from 'node:net';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import type { Connect, ViteDevServer } from 'vite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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

  it('saves a move only once, although a phone that never heard the answer sends it again', async () => {
    await request('POST', lobby, create);
    const playing = (await request('POST', lobby, start)).json();
    const move = { ...revision(playing), clientId: host, moveId: 'host-1', state: { ...initial, turn: 2 } };
    expect((await request('POST', state, move)).json()).toMatchObject({ version: playing.version + 1 });
    const other = await request('POST', state, { ...revision(playing), baseVersion: playing.version + 1, clientId: guest, moveId: 'guest-1', state: { ...initial, turn: 3 } });
    expect(other.status).toBe(200);
    const again = await request('POST', state, move);
    expect(again.status).toBe(200);
    expect(again.json()).toMatchObject({ version: playing.version + 2, state: { ...initial, turn: 3 } });
    // Somebody else's old move is still refused.
    expect((await request('POST', state, { ...move, moveId: 'host-2' })).status).toBe(409);

    // One day in a big town: every vote is a move, and the phone sends its own again when it wakes up in the evening.
    let { version } = again.json();
    for (let i = 2; i < 400; i++) {
      const vote = await request('POST', state, { ...revision(playing), baseVersion: version, clientId: guest, moveId: `guest-${i}`, state: { ...initial, turn: i + 2 } });
      version = vote.json().version;
    }
    expect((await request('POST', state, move)).json()).toMatchObject({ version, state: { ...initial, turn: 401 } });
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
    const named = await request('GET', room + '/events?who=' + host);
    expect(first.text()).toContain(`"connectedClients":3,"here":["${host}"]`);
    named.disconnect();
    expect(first.text()).toMatch(/"connectedClients":2,"here":\[\]\}\s*$/);
    first.disconnect();
    expect((await request('GET', room)).json().connectedClients).toBe(1);
    expect((await request('DELETE', room, revision(listed))).status).toBe(409);
    second.disconnect();
    const removed = await request('DELETE', room, revision(listed));
    expect(removed.status).toBe(200);
    expect(removed.json()).toEqual({ deleted: true });
  });

  it('notices a phone nobody looks at, although its connection still seems fine', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    try {
      const api = roomApi(saveFile);
      await api('POST', lobby, create);
      const alive = room + '/alive?who=' + guest;
      expect((await api('POST', alive)).status).toBe(410);
      const tv = await api('GET', room + '/events?who=' + host);
      await api('GET', room + '/events?who=' + guest);
      const last = () => JSON.parse(tv.text().trim().split('\n\n').filter((x) => x.includes('event: presence')).at(-1)!.split('\ndata: ')[1]);
      // The phone reports for a while. The TV never does, and is never missed.
      for (let i = 0; i < 6; i++) {
        expect((await api('POST', alive)).status).toBe(204);
        vi.advanceTimersByTime(10_000);
      }
      expect(last()).toMatchObject({ here: [host, guest] });
      expect(last()).not.toHaveProperty('asleep');
      vi.advanceTimersByTime(25_000);
      expect(last()).toMatchObject({ here: [host, guest], asleep: [guest] });
      expect((await api('POST', alive)).status).toBe(204);
      expect(last()).not.toHaveProperty('asleep');
    } finally {
      vi.useRealTimers();
    }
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

  it('passes cheers to connected screens without saving them or changing the game', async () => {
    const api = roomApi(saveFile);
    await api('POST', lobby, create);
    const made = (await api('POST', lobby, start)).json();
    const saved = fs.readFileSync(saveFile, 'utf-8');
    const tv = await api('GET', room + '/events');
    const cheer = { clientId: guest, instanceId: made.instanceId, kind: 'cheer', what: 'fern', count: 3 };
    expect((await api('POST', room + '/signal', cheer)).status).toBe(204);
    expect(tv.text()).toContain('event: signal');
    const heard = tv.text().split('event: signal\ndata: ')[1].split('\n')[0];
    expect(JSON.parse(heard)).toMatchObject({ from: guest, kind: 'cheer', what: 'fern', count: 3 });
    expect((await api('GET', room)).json().version).toBe(made.version);
    expect(fs.readFileSync(saveFile, 'utf-8')).toBe(saved);

    expect((await api('POST', room + '/signal', { ...cheer, clientId: 'stranger' })).status).toBe(403);
    expect((await api('POST', room + '/signal', { ...cheer, instanceId: 'old' })).status).toBe(404);
    for (const bad of [{ kind: 'Cheer!' }, { what: '<b>' }, { count: 99 }, { count: 0.5 }, { clientId: '' }]) {
      expect((await api('POST', room + '/signal', { ...cheer, ...bad })).status).toBe(400);
    }
    const burst = await Promise.all(Array.from({ length: 30 }, () => api('POST', room + '/signal', cheer)));
    expect(burst.filter((r) => r.status === 204).length).toBeLessThan(16);
    expect(burst.some((r) => r.status === 429)).toBe(true);
    tv.disconnect();
  });

  it('gives the place of somebody who never said who they are, and has gone, to whoever comes', async () => {
    await request('POST', lobby, { ...create, maxPlayers: 3 });
    const join = (clientId: string, name?: string) => request('POST', lobby, { action: 'join', clientId, name });
    expect((await join('ghost')).json().lobby.members[1].name).toBe('Player 2');
    expect((await join('robin', 'Robin')).status).toBe(200);
    // Alex opened the room, and Robin has a name: only the ghost has to go. The next made-up name is a new one.
    const names = (await join('late')).json().lobby.members.map((m: { name: string }) => m.name);
    expect(names).toEqual(['Alex', 'Robin', 'Player 3']);
    const watching = await request('GET', `${room}/events?who=late`);
    const full = await join('too-late', 'Kim');
    expect(full.status).toBe(409);
    expect(full.json().error).toMatch(/full/);
    watching.disconnect();
    expect((await join('kim', 'Kim')).status).toBe(200);
  });

  it('makes place for a new room only by dropping a waiting room that everybody has forgotten', async () => {
    const days = (n: number) => vi.spyOn(Date, 'now').mockReturnValue(now + n * 24 * 60 * 60 * 1000);
    const now = Date.now();
    try {
      // The oldest one of all is a game that has begun.
      await request('POST', lobby, create);
      await request('POST', lobby, { action: 'join', name: 'Robin', clientId: guest });
      const joined = (await request('GET', room)).json();
      expect((await request('POST', lobby, { ...start, ...revision(joined) })).status).toBe(200);
      for (let i = 1; i < 32; i++) {
        days(i / 1000);
        expect((await request('POST', `/ROOM${i}/lobby`, create)).status).toBe(200);
      }
      const full = await request('POST', '/PARTY/lobby', create);
      expect(full.status).toBe(429);
      expect(full.json().error).toMatch(/home page/);

      // By now one of them has been empty for a day.
      days(1.0015);
      expect((await request('POST', '/PARTY/lobby', create)).status).toBe(200);
      const left = (await request('GET', '')).json().rooms.map((r: { roomId: string }) => r.roomId);
      expect(left).toHaveLength(32);
      expect(left).toEqual(expect.arrayContaining(['MATCH', 'ROOM2', 'PARTY']));
      expect(left).not.toContain('ROOM1');
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('opens the waiting room again after a match, with whoever holds a seat by then', async () => {
    const call = (body: unknown) => request('POST', '/PARTY/lobby', body);
    const phones = ['ann-phone', 'ben-phone'];
    await call({ action: 'create', clientId: 'tv', name: 'TV', gameType: 'feed-the-kraken', hostAsDisplay: true, maxPlayers: 11 });
    for (const [i, clientId] of phones.entries()) {
      await call({ action: 'join', clientId, name: ['Ann', 'Ben'][i] });
      await call({ action: 'update_member', clientId, meta: { avatarId: `animal-${i}` }, ready: true });
    }
    const match = { players: [{ id: 'p_1', name: 'Ann' }, { id: 'p_2', name: 'Ben' }] };
    const started = (await call({ action: 'start', clientId: 'tv', state: match, seatOwners: { p_1: phones[0], p_2: phones[1] } })).json();
    // Ben's battery is empty: he goes on with another phone.
    await call({ action: 'claim_seat', clientId: 'ben-tablet', playerId: 'p_2', force: true });

    expect((await call({ action: 'reopen', clientId: phones[0] })).status).toBe(403);
    const open = (await call({ action: 'reopen', clientId: 'tv' })).json();
    expect(open).toMatchObject({ phase: 'lobby', state: null, seatOwners: {}, instanceId: started.instanceId });
    expect(open.version).toBeGreaterThan(started.version);
    expect(open.lobby.members.map((m: { clientId: string; name: string; ready: boolean }) => [m.clientId, m.name, m.ready])).toEqual([
      ['ann-phone', 'Ann', false], ['ben-tablet', 'Ben', false],
    ]);
    expect(open.lobby.members[0].meta).toEqual({ avatarId: 'animal-0' });

    expect((await call({ action: 'join', clientId: 'cat-phone', name: 'Cat' })).json().lobby.members).toHaveLength(3);
    const again = await call({ action: 'start', clientId: 'tv', state: match, seatOwners: { p_1: 'cat-phone' } });
    expect(again.json()).toMatchObject({ phase: 'playing', seatOwners: { p_1: 'cat-phone' } });
  });

  it('keeps the result up until everybody who is still here wants the next game', async () => {
    const call = (body: unknown) => request('POST', '/PARTY/lobby', body);
    const match = { phase: 'game-over', players: [{ id: 'p0', name: 'Ann' }, { id: 'p1', name: 'Ben' }, { id: 'p2', name: 'Cat' }] };
    await call({ action: 'create', clientId: 'ann', name: 'Ann', gameType: 'cascadia' });
    for (const name of ['Ben', 'Cat']) await call({ action: 'join', clientId: name.toLowerCase(), name });
    await call({ action: 'start', clientId: 'ann', state: match, seatOwners: { p0: 'ann', p1: 'ben', p2: 'cat' } });
    const here = await Promise.all(['ann', 'ben', 'cat', 'stranger'].map((who) => request('GET', `/PARTY/events?who=${who}`)));

    // Somebody who only looks on has no say, and does not hold up anybody either.
    expect((await call({ action: 'again', clientId: 'stranger' })).status).toBe(403);
    expect((await call({ action: 'again', clientId: 'ben' })).json()).toMatchObject({ phase: 'playing', state: match, lobby: { again: ['ben'] } });
    expect((await call({ action: 'again', clientId: 'ben' })).json()).toMatchObject({ phase: 'playing', lobby: { again: ['ben'] } });
    // Cat has gone, or only loads the page again. A few seconds later it is clear that Cat went home, and the host was the last one who had to say yes.
    here[2].disconnect();
    expect((await call({ action: 'again', clientId: 'ann' })).json()).toMatchObject({ phase: 'playing', lobby: { again: ['ben', 'ann'] } });
    const later = Date.now() + 8000;
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => later);
    const open = (await call({ action: 'again', clientId: 'ann' })).json();
    clock.mockRestore();
    expect(open).toMatchObject({ phase: 'lobby', state: null, seatOwners: {} });
    expect(open.lobby).not.toHaveProperty('again');
    expect(open.lobby.members.map((m: { name: string }) => m.name)).toEqual(['Ann', 'Ben', 'Cat']);
    for (const device of here) device.disconnect();
  });

  it('gives a closed tab its old place back, but never while the old one is connected', async () => {
    const call = (body: unknown) => request('POST', '/PARTY/lobby', body);
    const listen = (who: string) => request('GET', `/PARTY/events?who=${who}`);
    await call({ action: 'create', clientId: 'tv', name: 'TV', gameType: 'feed-the-kraken', hostAsDisplay: true, maxPlayers: 11 });
    await call({ action: 'join', clientId: 'ann-1', name: 'Ann' });
    await call({ action: 'join', clientId: 'ben-1', name: 'Ben' });
    await call({ action: 'update_member', clientId: 'ann-1', meta: { avatarId: 'parrot' }, ready: true });

    // The waiting room: Ann opens the link again and is still Ann, not a third player.
    const ids = (r: { json: () => { lobby: { members: { clientId: string }[] } } }) => r.json().lobby.members.map((m) => m.clientId);
    const annIsHere = await listen('ann-1');
    expect(ids(await call({ action: 'join', clientId: 'ann-2', was: 'ann-1' }))).toEqual(['ann-1', 'ben-1', 'ann-2']);
    await call({ action: 'leave', clientId: 'ann-2' });
    annIsHere.disconnect();
    const back = await call({ action: 'join', clientId: 'ann-2', was: 'ann-1' });
    expect(ids(back)).toEqual(['ann-2', 'ben-1']);
    expect(back.json().lobby.members[0]).toMatchObject({ name: 'Ann', ready: true, meta: { avatarId: 'parrot' } });

    // During the match: her seat, and the TV with the whole table.
    const match = { players: [{ id: 'p_1', name: 'Ann' }, { id: 'p_2', name: 'Ben' }] };
    const seats = { p_1: 'ann-2', p_2: 'ben-1' };
    const started = (await call({ action: 'start', clientId: 'tv', state: match, seatOwners: seats })).json();
    const benIsHere = await listen('ben-1');
    const same = await call({ action: 'come_back', clientId: 'stranger', was: 'ben-1' });
    expect(same.json()).toMatchObject({ version: started.version, seatOwners: seats });
    expect((await call({ action: 'come_back', clientId: 'ann-3', was: 'ann-2' })).json().seatOwners).toEqual({ p_1: 'ann-3', p_2: 'ben-1' });
    expect((await call({ action: 'come_back', clientId: 'tv-2', was: 'tv' })).json().lobby.hostClientId).toBe('tv-2');
    // Whoever already has a place cannot collect another one.
    expect((await call({ action: 'come_back', clientId: 'ben-1', was: 'ann-3' })).json().seatOwners).toEqual({ p_1: 'ann-3', p_2: 'ben-1' });
    expect((await call({ action: 'come_back', clientId: 'x', was: 'nobody' })).json().seatOwners).toEqual({ p_1: 'ann-3', p_2: 'ben-1' });
    benIsHere.disconnect();
  });

  it('hands the table to another big screen once the first one has gone, and nobody else', async () => {
    const call = (body: unknown) => request('POST', '/PARTY/lobby', body);
    const host = async (body: unknown) => (await call(body)).json().lobby.hostClientId;
    await call({ action: 'create', clientId: 'tv', name: 'TV', gameType: 'foamhead-derby', hostAsDisplay: true, maxPlayers: 8 });
    await call({ action: 'join', clientId: 'ann', name: 'Ann' });
    const match = { players: [{ id: 'p1', name: 'Ann' }, { id: 'p2', name: 'Bot' }] };
    await call({ action: 'start', clientId: 'tv', state: match, seatOwners: { p1: 'ann' } });
    const tvIsOn = await request('GET', '/PARTY/events?who=tv');
    expect(await host({ action: 'take_screen', clientId: 'laptop' })).toBe('tv');
    tvIsOn.disconnect();
    // A player's phone never becomes the table by accident.
    expect(await host({ action: 'take_screen', clientId: 'ann' })).toBe('tv');
    const taken = (await call({ action: 'take_screen', clientId: 'laptop' })).json();
    expect(taken).toMatchObject({ phase: 'playing', seatOwners: { p1: 'ann' }, lobby: { hostClientId: 'laptop', hostAsDisplay: true } });
    expect((await call({ action: 'take_screen', clientId: 'laptop' })).json().version).toBe(taken.version);

    // It plays for the computer players from now on, and the old one only watches.
    const move = (clientId: string, version: number) => request('POST', '/PARTY/state', { clientId, instanceId: taken.instanceId, baseVersion: version, state: { ...match, turn: 2 } });
    expect((await move('tv', taken.version)).status).toBe(403);
    expect((await move('laptop', taken.version)).status).toBe(200);
  });

  it('gives the table back to the big screen that opened the room, as soon as it is there again', async () => {
    const call = async (body: unknown) => (await request('POST', '/PARTY/lobby', body)).json();
    await call({ action: 'create', clientId: 'tv', name: 'TV', gameType: 'foamhead-derby', hostAsDisplay: true, maxPlayers: 8 });
    await call({ action: 'join', clientId: 'ann', name: 'Ann' });
    await call({ action: 'join', clientId: 'laptop', name: 'Player 2' });
    // Whoever waits for the match as a player stays one.
    expect((await call({ action: 'take_screen', clientId: 'laptop' })).lobby.hostClientId).toBe('tv');
    const match = { players: [{ id: 'p1', name: 'Ann' }, { id: 'p2', name: 'Bot' }] };
    const started = await call({ action: 'start', clientId: 'tv', state: match, seatOwners: { p1: 'ann' } });

    // The laptop was in the waiting room but got no seat. It may be the table now, and is no player any more.
    const taken = await call({ action: 'take_screen', clientId: 'laptop' });
    expect(taken.version).toBe(started.version + 1);
    expect(taken.lobby).toMatchObject({ hostClientId: 'laptop', standsInFor: 'tv', members: [{ clientId: 'ann' }] });
    // The laptop goes dark as well, and a tablet is next. It still stands in for the first one, also after a restart.
    expect((await call({ action: 'take_screen', clientId: 'tablet' })).lobby).toMatchObject({ hostClientId: 'tablet', standsInFor: 'tv' });
    request = roomApi(saveFile);
    const tabletIsOn = await request('GET', '/PARTY/events?who=tablet');
    expect((await call({ action: 'take_screen', clientId: 'laptop' })).lobby.hostClientId).toBe('tablet');
    const back = (await call({ action: 'take_screen', clientId: 'tv' })).lobby;
    expect(back.hostClientId).toBe('tv');
    expect(back).not.toHaveProperty('standsInFor');
    tabletIsOn.disconnect();

    // The same when its tab was closed and has a new name now.
    await call({ action: 'take_screen', clientId: 'laptop' });
    const again = (await call({ action: 'come_back', clientId: 'tv-2', was: 'tv' })).lobby;
    expect(again.hostClientId).toBe('tv-2');
    expect(again).not.toHaveProperty('standsInFor');
  });

  it('still gives the table back when the other screen has started the match in the meantime', async () => {
    const call = async (body: unknown) => (await request('POST', '/PARTY/lobby', body)).json();
    await call({ action: 'create', clientId: 'tv', name: 'TV', gameType: 'foamhead-derby', hostAsDisplay: true, maxPlayers: 8 });
    await call({ action: 'join', clientId: 'ann', name: 'Ann' });
    await call({ action: 'take_screen', clientId: 'laptop' });
    const match = { players: [{ id: 'p1', name: 'Ann' }, { id: 'p2', name: 'Bot' }] };
    expect((await call({ action: 'start', clientId: 'laptop', state: match, seatOwners: { p1: 'ann' } })).lobby).toMatchObject({ hostClientId: 'laptop', standsInFor: 'tv' });
    await request('GET', '/PARTY/events?who=laptop');
    expect((await call({ action: 'take_screen', clientId: 'tv' })).lobby.hostClientId).toBe('tv');
  });

  it('lets no other screen take over where everybody plays on their own device', async () => {
    const call = async (body: unknown) => (await request('POST', '/HOME/lobby', body)).json();
    await call({ action: 'create', clientId: 'ann', name: 'Ann', gameType: 'foamhead-derby', maxPlayers: 8 });
    expect((await call({ action: 'take_screen', clientId: 'laptop' })).lobby.hostClientId).toBe('ann');
  });

  it('answers a tap that comes too late for the waiting room with the match, and not with an error', async () => {
    const call = (body: unknown) => request('POST', '/HOME/lobby', body);
    await call({ action: 'create', clientId: 'ann', name: 'Ann', gameType: 'foamhead-derby', maxPlayers: 8 });
    await call({ action: 'join', clientId: 'bo', name: 'Bo' });
    const match = { players: [{ id: 'p1', name: 'Ann' }, { id: 'p2', name: 'Bo' }] };
    const started = (await call({ action: 'start', clientId: 'ann', state: match, seatOwners: { p1: 'ann', p2: 'bo' } })).json();
    for (const late of [{ action: 'update_member', clientId: 'bo', name: 'Bobby' }, { action: 'update_member', clientId: 'bo', ready: true }, { action: 'start', clientId: 'ann', state: {}, seatOwners: {} }]) {
      const answer = await call(late);
      expect(answer.status).toBe(200);
      expect(answer.json()).toMatchObject({ phase: 'playing', version: started.version, state: match, seatOwners: { p1: 'ann', p2: 'bo' } });
    }
    expect((await call({ action: 'dance', clientId: 'bo' })).status).toBe(400);
  });

  it('lets somebody who is waiting start the game while the host of a room without a big screen is away', async () => {
    const lobbyAfter = async (body: unknown) => (await request('POST', '/HOME/lobby', body)).json().lobby;
    const ask = (clientId: string) => lobbyAfter({ action: 'take_screen', clientId });
    const looks = (who: string) => request('GET', `/HOME/events?who=${who}`);
    const ids = (lobby: { members: { clientId: string }[] }) => lobby.members.map((m) => m.clientId);
    await lobbyAfter({ action: 'create', clientId: 'ann', name: 'Ann', gameType: 'foamhead-derby', maxPlayers: 8 });
    for (const [clientId, name] of [['bo', 'Bo'], ['cy', 'Cy']]) await lobbyAfter({ action: 'join', clientId, name });
    const annLooks = await looks('ann');
    expect((await ask('bo')).hostClientId).toBe('ann');
    annLooks.disconnect();
    // Only somebody who is in the waiting room.
    expect((await ask('eve')).hostClientId).toBe('ann');
    const covered = await ask('bo');
    expect(covered).toMatchObject({ hostClientId: 'bo', standsInFor: 'ann' });
    expect(ids(covered)).toEqual(['ann', 'bo', 'cy']);
    const boLooks = await looks('bo');
    expect((await ask('cy')).hostClientId).toBe('bo');

    // Ann is back from sending the link, and it is her room again.
    const back = await ask('ann');
    expect(back.hostClientId).toBe('ann');
    expect(back).not.toHaveProperty('standsInFor');
    expect(ids(back)).toEqual(['ann', 'bo', 'cy']);

    // She goes home. Bo has to go as well, and Cy takes her name off the list: nothing is kept for her any more.
    await ask('bo');
    boLooks.disconnect();
    const cyLooks = await looks('cy');
    expect(await lobbyAfter({ action: 'leave', clientId: 'bo' })).toMatchObject({ hostClientId: 'cy', standsInFor: 'ann' });
    expect(await lobbyAfter({ action: 'kick_member', clientId: 'cy', targetClientId: 'ann' })).not.toHaveProperty('standsInFor');
    await lobbyAfter({ action: 'join', clientId: 'ann', name: 'Ann' });
    expect((await ask('ann')).hostClientId).toBe('cy');

    // Cy is away, and Ann leaves while it is her turn to start: then it is Cy's room, or nobody's.
    cyLooks.disconnect();
    expect(await ask('ann')).toMatchObject({ hostClientId: 'ann', standsInFor: 'cy' });
    const left = await lobbyAfter({ action: 'leave', clientId: 'ann' });
    expect(left.hostClientId).toBe('cy');
    expect(left).not.toHaveProperty('standsInFor');
  });

  it('leaves the host’s work with whoever has started the match for them', async () => {
    const lobbyAfter = async (body: unknown) => (await request('POST', '/HOME/lobby', body)).json().lobby;
    await lobbyAfter({ action: 'create', clientId: 'ann', name: 'Ann', gameType: 'foamhead-derby', maxPlayers: 8 });
    await lobbyAfter({ action: 'join', clientId: 'bo', name: 'Bo' });
    await lobbyAfter({ action: 'take_screen', clientId: 'bo' });
    const match = { players: [{ id: 'p1', name: 'Ann' }, { id: 'p2', name: 'Bo' }] };
    const started = await lobbyAfter({ action: 'start', clientId: 'bo', state: match, seatOwners: { p1: 'ann', p2: 'bo' } });
    expect(started.hostClientId).toBe('bo');
    expect(started).not.toHaveProperty('standsInFor');
    expect((await lobbyAfter({ action: 'take_screen', clientId: 'ann' })).hostClientId).toBe('bo');
  });

  it('counts a big screen nobody can see the game on as gone', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    try {
      const api = roomApi(saveFile);
      const call = async (body: unknown) => (await api('POST', '/PARTY/lobby', body)).json();
      await call({ action: 'create', clientId: 'ipad', name: 'TV', gameType: 'foamhead-derby', hostAsDisplay: true, maxPlayers: 8 });
      await api('GET', '/PARTY/events?who=ipad');
      await api('POST', '/PARTY/alive?who=ipad');
      vi.advanceTimersByTime(5_000);
      expect((await call({ action: 'take_screen', clientId: 'laptop' })).lobby.hostClientId).toBe('ipad');
      // Its screen is locked. The connection stays open for minutes.
      vi.advanceTimersByTime(20_000);
      expect((await call({ action: 'take_screen', clientId: 'laptop' })).lobby.hostClientId).toBe('laptop');
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps the waiting room open for the others when a screen that only stood in leaves', async () => {
    const call = (body: unknown) => request('POST', '/PARTY/lobby', body);
    const open = async () => {
      await call({ action: 'create', clientId: 'tv', name: 'TV', gameType: 'foamhead-derby', hostAsDisplay: true, maxPlayers: 8 });
      await call({ action: 'join', clientId: 'ann', name: 'Ann' });
      await call({ action: 'take_screen', clientId: 'laptop' });
    };
    await open();
    const annIsHere = await request('GET', '/PARTY/events?who=ann');
    const left = (await call({ action: 'leave', clientId: 'laptop' })).json();
    expect(left.lobby).toMatchObject({ hostClientId: 'tv', members: [{ clientId: 'ann' }] });
    expect(left.lobby).not.toHaveProperty('standsInFor');
    // Nobody is waiting any more: then it closes the room, just as the first screen would.
    await call({ action: 'take_screen', clientId: 'laptop' });
    annIsHere.disconnect();
    await call({ action: 'leave', clientId: 'laptop' });
    expect((await request('GET', '/PARTY')).status).toBe(404);
    // The screen that opened the room always closes it.
    await open();
    await call({ action: 'take_screen', clientId: 'tv' });
    await request('GET', '/PARTY/events?who=ann');
    await call({ action: 'leave', clientId: 'tv' });
    expect((await request('GET', '/PARTY')).status).toBe(404);
  });

  it('makes one person of two when somebody opens the link again before the old tab counts as gone', async () => {
    const call = async (body: unknown) => (await request('POST', '/HOME/lobby', body)).json();
    const people = (r: { lobby: { members: { clientId: string; name: string; ready: boolean }[] } }) => r.lobby.members.map((m) => [m.clientId, m.name, m.ready]);
    await call({ action: 'create', clientId: 'ann-1', name: 'Ann', gameType: 'blood-on-the-clocktower', maxPlayers: 15, settings: { storyteller: 'ben-1', bots: 3 } });
    await call({ action: 'join', clientId: 'ben-1', name: 'Ben' });
    await call({ action: 'update_member', clientId: 'ben-1', ready: true });

    // Ann hosts on her phone. She closes the tab and opens the link at once: for now she is there twice.
    const annIsHere = await request('GET', '/HOME/events?who=ann-1');
    const twice = await call({ action: 'join', clientId: 'ann-2', was: 'ann-1' });
    expect(people(twice)).toEqual([['ann-1', 'Ann', false], ['ben-1', 'Ben', true], ['ann-2', 'Player 3', false]]);
    expect(twice.lobby.members[2].meta).toEqual({ was: 'ann-1' });
    expect((await call({ action: 'come_back', clientId: 'ann-2', was: 'ann-1' })).version).toBe(twice.version);
    annIsHere.disconnect();
    // Nobody can take her place who has not said from the start who they were.
    const stranger = await call({ action: 'join', clientId: 'eve' });
    expect((await call({ action: 'come_back', clientId: 'eve', was: 'ann-1' })).version).toBe(stranger.version);
    await call({ action: 'leave', clientId: 'eve' });
    const once = await call({ action: 'come_back', clientId: 'ann-2', was: 'ann-1' });
    expect(people(once)).toEqual([['ann-2', 'Ann', false], ['ben-1', 'Ben', true]]);
    expect(once.lobby.hostClientId).toBe('ann-2');

    // Ben says who he is before the old tab counts as gone. What he picks now counts, and he still runs the game.
    const benIsHere = await request('GET', '/HOME/events?who=ben-1');
    await call({ action: 'join', clientId: 'ben-2', was: 'ben-1' });
    await call({ action: 'update_member', clientId: 'ben-2', name: 'Ben', meta: { look: 'crab' }, ready: true });
    benIsHere.disconnect();
    const ben = await call({ action: 'come_back', clientId: 'ben-2', was: 'ben-1' });
    expect(people(ben)).toEqual([['ann-2', 'Ann', false], ['ben-2', 'Ben', true]]);
    expect(ben.lobby.members[1].meta.look).toBe('crab');
    expect(ben.lobby.settings).toEqual({ storyteller: 'ben-2', bots: 3 });

    // Cy plays in another tab of Ben's browser. Two names are two people, also while Ben's tab is away.
    const benAgain = await request('GET', '/HOME/events?who=ben-2');
    await call({ action: 'join', clientId: 'cy', was: 'ben-2' });
    const three = await call({ action: 'update_member', clientId: 'cy', name: 'Cy' });
    benAgain.disconnect();
    expect((await call({ action: 'come_back', clientId: 'cy', was: 'ben-2' })).version).toBe(three.version);
    // Somebody who had not said who they were does it now.
    const nobodyYet = await request('GET', '/HOME/events?who=dee-1');
    await call({ action: 'join', clientId: 'dee-1' });
    await call({ action: 'join', clientId: 'dee-2', was: 'dee-1' });
    await call({ action: 'update_member', clientId: 'dee-2', name: 'Dee' });
    nobodyYet.disconnect();
    expect(people(await call({ action: 'come_back', clientId: 'dee-2', was: 'dee-1' })).map(([id, name]) => [id, name])).toEqual([
      ['ann-2', 'Ann'], ['ben-2', 'Ben'], ['cy', 'Cy'], ['dee-2', 'Dee'],
    ]);
  });

  it('makes somebody the host who is there, when the host leaves the waiting room', async () => {
    const call = async (body: unknown) => (await request('POST', '/HOME/lobby', body)).json();
    await call({ action: 'create', clientId: 'ann', name: 'Ann', gameType: 'foamhead-derby', maxPlayers: 8 });
    for (const [clientId, name] of [['lost', ''], ['bo', 'Bo'], ['cy', 'Cy']]) await call({ action: 'join', clientId, name });
    await request('GET', '/HOME/events?who=bo');
    expect((await call({ action: 'leave', clientId: 'ann' })).lobby.hostClientId).toBe('bo');
  });

  it('says in the list of rooms which matches have ended', async () => {
    const play = async (code: string, state: object) => {
      await request('POST', `/${code}/lobby`, { ...create });
      await request('POST', `/${code}/lobby`, { ...start, state: { ...initial, ...state } });
    };
    // As the games write it: a phase, a mark, or the first time that somebody is the winner.
    const going = [{ phase: 'main' }, { phase: 'E', gameOver: false }, { over: false }, { finished: false }, { winner: null }, { winnerIndex: null }, { outcome: null }];
    const ended = [{ phase: 'game_over' }, { phase: 'finished' }, { phase: 'E', gameOver: true }, { over: true }, { finished: true }, { winner: 'rebel' }, { winnerIndex: 0 }, { outcome: 'loss' }];
    for (const [i, state] of going.entries()) await play(`GOES${i}`, state);
    for (const [i, state] of ended.entries()) await play(`ENDED${i}`, state);
    const list = (await request('GET', '')).json().rooms as { roomId: string; over?: boolean }[];
    expect(list.filter((r) => !r.over).map((r) => r.roomId).sort()).toEqual(going.map((_, i) => `GOES${i}`));
    expect(list.filter((r) => r.over).map((r) => r.roomId).sort()).toEqual(ended.map((_, i) => `ENDED${i}`));
  });

  it('gives the host’s work to whoever picks up the host’s seat, when there is no shared board', async () => {
    const call = (body: unknown) => request('POST', '/HOME/lobby', body);
    const host = async (body: unknown) => (await call(body)).json().lobby.hostClientId;
    await call({ action: 'create', clientId: 'ann-1', name: 'Ann', gameType: 'everdell', maxPlayers: 4 });
    await call({ action: 'join', clientId: 'ben-1', name: 'Ben' });
    const match = { players: [{ id: 'p1', name: 'Ann' }, { id: 'p2', name: 'Ben' }, { id: 'p3', name: 'Bot' }] };
    await call({ action: 'start', clientId: 'ann-1', state: match, seatOwners: { p1: 'ann-1', p2: 'ben-1' } });
    expect(await host({ action: 'claim_seat', clientId: 'ben-2', playerId: 'p2', force: true })).toBe('ann-1');
    expect(await host({ action: 'claim_seat', clientId: 'ann-2', playerId: 'p1', force: true })).toBe('ann-2');
    // Ben has tapped the wrong name, and Ann takes her seat back.
    expect(await host({ action: 'claim_seat', clientId: 'ben-2', playerId: 'p1', force: true })).toBe('ben-2');
    expect(await host({ action: 'claim_seat', clientId: 'ann-2', playerId: 'p1', force: true })).toBe('ann-2');
    // Cy corrects a wrong tap before Ann is back: her work waits for her with her seat, also after a restart.
    expect(await host({ action: 'claim_seat', clientId: 'cy', playerId: 'p1', force: true })).toBe('cy');
    expect(await host({ action: 'claim_seat', clientId: 'cy', playerId: 'p2', force: true })).toBe('cy');
    request = roomApi(saveFile);
    expect(await host({ action: 'claim_seat', clientId: 'ann-3', playerId: 'p1' })).toBe('ann-3');
    expect(await host({ action: 'claim_seat', clientId: 'ben-3', playerId: 'p2', force: true })).toBe('ann-3');
    // The next match deals new seats.
    expect((await call({ action: 'reopen', clientId: 'ann-3' })).json().lobby).not.toHaveProperty('hostSeat');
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
