import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { once } from 'node:events';
import { tmpdir, type NetworkInterfaceInfoIPv4 } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHostServer } from './hostServer';
import { applyPatch, diff, fingerprint } from '../src/hub/statePatch';
import { selectLanIpv4Addresses } from './lanSyncPlugin';

const publicUrl = 'https://my-table.trycloudflare.com';
const passcode = 'test-only-phrase';
const invite = '/?game=feed-the-kraken&room=SHIP&view=phone';

describe('standalone public host', () => {
  let dir: string;
  let urlFile: string;
  let server: ReturnType<typeof createHostServer>;
  let origin: string;

  beforeEach(async () => {
    dir = mkdtempSync(path.join(tmpdir(), 'bgh-test-'));
    const dist = path.join(dir, 'dist');
    mkdirSync(path.join(dist, 'assets'), { recursive: true });
    writeFileSync(path.join(dist, 'index.html'), '<head></head><body>GAME</body>');
    writeFileSync(path.join(dist, 'assets', 'hub.js'), 'boot()');
    mkdirSync(path.join(dist, 'assets', 'app'));
    writeFileSync(path.join(dist, 'assets', 'app', 'manifest.json'), '{}');
    urlFile = path.join(dir, 'url');
    writeFileSync(urlFile, publicUrl);
    server = createHostServer({
      passcode, publicUrlFile: urlFile, dist, saveFile: path.join(dir, 'games.json'),
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Missing listener');
    origin = 'http://127.0.0.1:' + address.port;
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    server.close();
    server.closeAllConnections();
    await once(server, 'close');
    rmSync(dir, { recursive: true, force: true });
  });

  function login(code = passcode, headers: Record<string, string> = {}) {
    return fetch(origin + invite, {
      method: 'POST', headers, redirect: 'manual', body: new URLSearchParams({ passcode: code }),
    });
  }

  it('requires a passcode and a safe HTTPS public origin, waiting for the tunnel to be ready', async () => {
    expect(() => createHostServer({ passcode: '', dist: dir + '/dist' })).toThrow(/HOST_PASSCODE/);
    expect(() => createHostServer({ passcode, publicUrl: 'http://example.net', dist: dir + '/dist' })).toThrow();
    writeFileSync(urlFile, '');
    expect((await fetch(origin + '/api/network-info')).status).toBe(503);
    writeFileSync(urlFile, publicUrl);
    const page = await (await fetch(origin + invite)).text();
    expect(page).toContain('Table passcode');
    expect(page).not.toContain(passcode);
    for (const resource of ['/assets/hub.js', '/api/rooms', '/api/network-info', '/api/rooms/SHIP/events']) {
      expect((await fetch(origin + resource)).status).toBe(401);
    }
    expect((await fetch(origin + '/assets/app/manifest.json')).status).toBe(200);
    for (const resource of ['/assets/app/other.json', '/assets/app/..%2fhub.js', '/assets/app/%2e%2e/hub.js']) {
      expect((await fetch(origin + resource)).status).toBe(401);
    }
    expect((await login('wrong')).status).toBe(401);
    expect((await login(passcode, { origin: 'https://example.net' })).status).toBe(403);
    const result = await login(passcode, { 'cf-visitor': '{"scheme":"https"}' });
    expect(result.status).toBe(303);
    expect(result.headers.get('location')).toBe(invite);
    const cookie = result.headers.get('set-cookie')!;
    expect(cookie).toMatch(/^__Host-bgh_session=.*; Path=\/; Max-Age=2592000; HttpOnly; SameSite=Lax; Secure$/);
    expect(cookie).not.toContain(passcode);
    const headers = { cookie: cookie.split(';')[0], 'x-forwarded-proto': 'https' };
    const local = await login();
    const localCookie = local.headers.get('set-cookie')!.split(';')[0];
    const replay = await fetch(origin + '/api/rooms', {
      headers: { ...headers, cookie: '__Host-' + localCookie },
    });
    expect(replay.status).toBe(401);
    const app = await fetch(origin + invite, { headers });
    expect(await app.text()).toContain(`name="bgh-public-url" content="${publicUrl}"`);
    expect(await (await fetch(origin + '/api/network-info', { headers })).json()).toEqual({
      addresses: [], publicUrl,
    });
  });

  it('limits failed logins and keeps assets inside the build directory', async () => {
    const auth = await login();
    const headers = { cookie: auth.headers.get('set-cookie')!.split(';')[0] };
    expect(await (await fetch(origin + '/assets/hub.js', { headers })).text()).toBe('boot()');
    symlinkSync(urlFile, dir + '/dist/assets/link.js');
    for (const resource of ['/assets/link.js', '/assets/..%2f..%2furl', '/.lan-rooms.json', '/server/hostServer.ts']) {
      expect((await fetch(origin + resource, { headers })).status).toBe(404);
    }
    for (let i = 0; i < 10; i++) expect((await login('wrong')).status).toBe(401);
    expect((await login('wrong')).status).toBe(429);
  });

  it('tracks independent clients, latest revisions, expiry, and room code reuse over polling', async () => {
    const auth = await login();
    const headers = { cookie: auth.headers.get('set-cookie')!.split(';')[0], 'content-type': 'application/json' };
    const room = origin + '/api/rooms/SHIP';
    const lobby = (action: string, clientId: string) => fetch(room + '/lobby', {
      method: 'POST', headers, body: JSON.stringify({ action, clientId, gameType: 'patchwork' }),
    });
    const created = await (await lobby('create', 'host')).json();
    const poll = (id: string, version?: number) => fetch(
      room + '?pollId=' + id + '&instanceId=' + created.instanceId + '&version=' + version,
      { headers },
    );
    expect(await (await poll('a')).json()).toMatchObject({ version: 1, connectedClients: 1 });
    expect(await (await poll('a', 1)).json()).toEqual({ connectedClients: 1 });
    await lobby('join', 'guest');
    expect(await (await poll('b')).json()).toMatchObject({ version: 2, connectedClients: 2 });
    expect(await (await poll('a', 1)).json()).toMatchObject({ version: 2, connectedClients: 2 });
    // Only a page that says who it is hears which devices are there.
    expect((await (await poll('a&who=host')).json()).here).toEqual(['host']);
    expect((await (await poll('b&who=guest', 2)).json()).here).toEqual(['host', 'guest']);
    // A held poll answers when the room changes, not on a timer.
    const held = fetch(room + '?pollId=a&wait=1&version=2&instanceId=' + created.instanceId, { headers });
    await new Promise(resolve => setTimeout(resolve, 100));
    const changedAt = performance.now();
    await lobby('update_member', 'guest');
    expect(await (await held).json()).toMatchObject({ version: 3 });
    expect(performance.now() - changedAt).toBeLessThan(2000);
    const remove = () => fetch(room, {
      method: 'DELETE', headers, body: JSON.stringify({ instanceId: created.instanceId, baseVersion: 3 }),
    });
    expect((await remove()).status).toBe(409);
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 13_000);
    expect((await remove()).status).toBe(200);
    await lobby('create', 'host');
    expect((await poll('a')).status).toBe(204);
  });

  it('knows at once that a page was closed, but never drops one that has only asked again', async () => {
    const auth = await login();
    const headers = { cookie: auth.headers.get('set-cookie')!.split(';')[0], 'content-type': 'application/json' };
    const room = origin + '/api/rooms/TEST';
    const { instanceId } = await (await fetch(room + '/lobby', {
      method: 'POST', headers, body: JSON.stringify({ action: 'create', clientId: 'tv', name: 'TV', gameType: 'foamhead-derby', hostAsDisplay: true }),
    })).json();
    const ask = (id: string, signal?: AbortSignal) => fetch(`${room}?pollId=${id}&who=${id}&version=1&instanceId=${instanceId}${signal ? '&wait=1' : ''}`, { headers, signal });
    const here = async () => (await (await ask('tv')).json()).here.sort();
    const later = (ms: number) => new Promise((r) => setTimeout(r, ms));

    // Somebody new answers every held poll, so the TV has to be there first.
    expect(await here()).toEqual(['tv']);
    const closed = new AbortController();
    const phone = ask('phone', closed.signal).catch(() => null);
    await vi.waitFor(async () => expect(await here()).toEqual(['phone', 'tv']));
    // The page asks again at once, for example when somebody unlocks the phone.
    const asksAgain = new AbortController();
    const second = ask('phone', asksAgain.signal).catch(() => null);
    await later(50);
    closed.abort();
    await phone;
    await later(50);
    expect(await here()).toEqual(['phone', 'tv']);
    asksAgain.abort();
    await second;
    await vi.waitFor(async () => expect(await here()).toEqual(['tv']));
  });

  it('sends moves and updates as changes, and falls back to the whole game', async () => {
    const auth = await login();
    const headers = { cookie: auth.headers.get('set-cookie')!.split(';')[0], 'content-type': 'application/json' };
    const room = origin + '/api/rooms/SHIP';
    const post = (path: string, body: object) =>
      fetch(room + path, { method: 'POST', headers, body: JSON.stringify({ clientId: 'host', ...body }) });
    const { instanceId } = await (await post('/lobby', { action: 'create', gameType: 'patchwork' })).json();
    const first = { turn: 1, log: ['a long opening line that should not be sent again'] };
    await post('/lobby', { action: 'start', state: first, seatOwners: { p_1: 'host' } });
    const second = { turn: 2, log: [...first.log, 'b'] };
    const move = (baseVersion: number, hash: string) =>
      post('/state', { instanceId, baseVersion, patch: diff(first, second), hash });

    const refused = await move(2, 'wrong');
    expect(refused.status).toBe(422);
    const saved = await (await move(2, fingerprint(second))).json();
    expect(saved).toMatchObject({ version: 3, stateKnown: true });
    expect(saved).not.toHaveProperty('state');
    expect((await (await move(2, fingerprint(second))).json()).snapshot.state).toEqual(second);

    const poll = async (query: string) =>
      (await fetch(`${room}?pollId=a&instanceId=${instanceId}&${query}`, { headers })).json();
    const news = await poll('patch=1&version=2');
    expect(news).not.toHaveProperty('state');
    expect(JSON.stringify(news)).not.toContain('opening line');
    expect(applyPatch(first, news.change.patch)).toEqual(second);
    expect(news.change.hash).toBe(fingerprint(second));
    // Unknown version, lobby version, first poll, and a device that doesn't ask for changes.
    for (const query of ['patch=1&version=99', 'patch=1&version=1', 'patch=1', 'version=2']) {
      expect((await poll(query)).state).toEqual(second);
    }
  });

  it('answers a held poll with a cheer at once, but only on screens that listen for them', async () => {
    const auth = await login();
    const headers = { cookie: auth.headers.get('set-cookie')!.split(';')[0], 'content-type': 'application/json' };
    const room = origin + '/api/rooms/SHIP';
    const post = (path: string, body: object) =>
      fetch(room + path, { method: 'POST', headers, body: JSON.stringify({ clientId: 'host', ...body }) });
    const { instanceId } = await (await post('/lobby', { action: 'create', gameType: 'patchwork' })).json();
    const poll = async (id: string, query: string) =>
      (await fetch(`${room}?pollId=${id}&wait=1&instanceId=${instanceId}&${query}`, { headers })).json();
    const cheer = (what: string) => post('/signal', { instanceId, kind: 'cheer', what });

    const first = await poll('tv', 'signal=');
    expect(first).toMatchObject({ version: 1, signals: [] });
    await poll('phone', '');
    let phoneAnswered = false;
    const phone = poll('phone', 'version=1').then((data) => { phoneAnswered = true; return data; });
    const tv = poll('tv', `version=1&signal=${first.signal}`);
    await new Promise((resolve) => setTimeout(resolve, 100));
    const sentAt = performance.now();
    await cheer('fern');
    const heard = await tv;
    expect(performance.now() - sentAt).toBeLessThan(1000);
    expect(heard).toMatchObject({ waited: true, signals: [{ kind: 'cheer', what: 'fern', count: 1 }] });
    expect(phoneAnswered).toBe(false);

    // Sent between two polls: the next one brings it, and it comes only once.
    await cheer('lefty');
    const next = await poll('tv', `version=1&signal=${heard.signal}`);
    expect(next.signals.map((s: { what: string }) => s.what)).toEqual(['lefty']);
    await post('/lobby', { action: 'join', clientId: 'guest' });
    expect(await poll('tv', `version=1&signal=${next.signal}`)).toMatchObject({ version: 2, signals: [] });
    expect(await phone).toMatchObject({ version: 2 });
  });

  it('lets devices keep files, checks them cheaply, compresses text and serves the fonts', async () => {
    const auth = await login();
    const headers = { cookie: auth.headers.get('set-cookie')!.split(';')[0] };
    writeFileSync(path.join(dir, 'dist', 'assets', 'hub-AbC_12-x.js'), 'hashed()');
    mkdirSync(path.join(dir, 'dist', 'fonts'));
    writeFileSync(path.join(dir, 'dist', 'fonts', 'fonts.css'), '@font-face{}');
    const get = (file: string, extra = {}) => fetch(origin + file, { headers: { ...headers, ...extra } });
    const hashed = await get('/assets/hub-AbC_12-x.js');
    expect(hashed.headers.get('cache-control')).toContain('immutable');
    expect(hashed.headers.get('content-encoding')).toBe('gzip');
    expect(await hashed.text()).toBe('hashed()');
    const plain = await get('/assets/hub.js');
    expect(plain.headers.get('cache-control')).not.toContain('immutable');
    await plain.text();
    expect((await get('/assets/hub.js', { 'if-none-match': plain.headers.get('etag')! })).status).toBe(304);
    expect(await (await get('/fonts/fonts.css')).text()).toBe('@font-face{}');
    expect((await fetch(origin + '/fonts/fonts.css')).status).toBe(401);
    expect((await get('/fonts/..%2findex.html')).status).toBe(404);
  });

  it('reads updated dist/index.html live across rebuilds without stale hashed script links', async () => {
    const auth = await login();
    const headers = { cookie: auth.headers.get('set-cookie')!.split(';')[0] };
    writeFileSync(path.join(dir, 'dist', 'index.html'), '<head></head><body>REBUILT</body>');
    writeFileSync(path.join(dir, 'dist', 'assets', 'index-NewHash1.js'), 'rebuilt()');
    const html = await (await fetch(origin + '/', { headers })).text();
    expect(html).toContain('REBUILT');
    expect((await fetch(origin + '/assets/index-NewHash1.js', { headers })).status).toBe(200);
  });
});

it('filters virtual adapters and the full shared address range from LAN suggestions', () => {
  const address = (ip: string) => ({ family: 'IPv4', address: ip, internal: false } as NetworkInterfaceInfoIPv4);
  const virtual = Object.fromEntries(['wt0', 'nb1', 'wg0', 'tailscale0', 'docker0', 'tun0', 'br-0']
    .map(name => [name, [address('10.9.9.1')]]));
  expect(selectLanIpv4Addresses({
    ...virtual,
    eth0: [address('10.0.0.5'), address('100.64.0.1'), address('100.127.255.254')],
    wlan0: [address('192.168.1.3'), address('100.128.0.1'), address('100.63.255.254')],
  })).toEqual(['192.168.1.3', '10.0.0.5', '100.128.0.1', '100.63.255.254']);
});
