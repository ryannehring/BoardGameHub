import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { fetchRoomState, forgetPlace, placeHere, placesIn, rememberPlace, subscribeToRoom, updateLobbyMember } from './lanSync';
import { getPublicUrl } from './publicUrl';

vi.mock('./publicUrl', () => ({ getPublicUrl: vi.fn() }));

function callbacks() {
  return { onSync: vi.fn(), onPresence: vi.fn(), onStatusChange: vi.fn() };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(getPublicUrl).mockReturnValue('https://example.trycloudflare.com');
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('echoes the last-seen room instance on lobby writes', async () => {
  vi.useRealTimers();
  const payload = {
    roomId: 'INST1', instanceId: 'incarnation-9', gameType: 'test', phase: 'lobby',
    version: 1, lobby: null, state: null, seatOwners: {}, connectedClients: 1,
  };
  const fetcher = vi.fn()
    .mockResolvedValueOnce(Response.json(payload))
    .mockResolvedValueOnce(Response.json({ ...payload, version: 2 }));
  vi.stubGlobal('fetch', fetcher);
  await fetchRoomState('inst1');
  const result = await updateLobbyMember('inst1', 'client-a', { name: 'Renamed' });
  expect(result.error).toBeUndefined();
  const sent = JSON.parse(fetcher.mock.calls[1][1].body as string);
  expect(sent).toMatchObject({ action: 'update_member', instanceId: 'incarnation-9' });
});

it('remembers who this device was in a room, newest first', () => {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });
  rememberPlace('room-a', 'first');
  rememberPlace('room-b', 'other');
  rememberPlace('room-a', 'second');
  expect(placesIn('room-a', 'now')).toEqual(['second', 'first']);
  expect(placesIn('room-a', 'second')).toEqual(['first']);
  expect(placesIn('room-c', 'now')).toEqual([]);
  // A laptop that has once joined as a player may still become the big screen, and only wants that place back.
  rememberPlace('room-d', 'as-player');
  rememberPlace('room-d', 'as-tv', true);
  expect(placesIn('room-d', 'now')).toEqual(['as-tv', 'as-player']);
  expect(placesIn('room-d', 'now', 'screen')).toEqual(['as-tv']);
  expect(placesIn('room-d', 'now', 'phone')).toEqual(['as-player']);
  // The start page offers the way back, as whatever this device was last.
  expect(placeHere('room-a')).toBe('player');
  rememberPlace('room-a', 'board', true);
  expect(placeHere('room-a')).toBe('tv');
  forgetPlace('room-a', 'board');
  expect(placeHere('room-a')).toBe('player');
  expect(placeHere('room-c')).toBeNull();
  store.set('bgh.places', '{broken');
  expect(placesIn('room-a', 'now')).toEqual([]);
});

it('keeps LAN subscriptions on the existing event stream', () => {
  vi.mocked(getPublicUrl).mockReturnValue(null);
  const stream = { addEventListener: vi.fn(), close: vi.fn() };
  const eventSource = vi.fn(() => stream);
  vi.stubGlobal('EventSource', eventSource);
  const stop = subscribeToRoom('test', callbacks(), 'first table');
  expect(eventSource).toHaveBeenCalledWith('/api/rooms/TEST/events?instanceId=first%20table');
  stop();
  expect(stream.close).toHaveBeenCalledOnce();
});

it('tells a room that was closed from a connection that dropped', () => {
  vi.mocked(getPublicUrl).mockReturnValue(null);
  const stream = { addEventListener: vi.fn(), close: vi.fn(), readyState: 0, onerror: () => {} };
  vi.stubGlobal('EventSource', Object.assign(vi.fn(() => stream), { CLOSED: 2 }));
  const onClosed = vi.fn();
  const stop = subscribeToRoom('test', { ...callbacks(), onClosed }, 'table');
  stream.onerror();
  expect(onClosed).not.toHaveBeenCalled();
  stream.readyState = 2;
  stream.onerror();
  expect(onClosed).toHaveBeenCalledOnce();
  stop();
});

it('polls public rooms by revision, reports presence without reapplying the board, and stops on room replacement', async () => {
  const board = { instanceId: 'table', version: 7, connectedClients: 1 };
  const fetcher = vi.fn()
    .mockResolvedValueOnce(Response.json(board))
    .mockResolvedValueOnce(Response.json({ connectedClients: 2 }))
    .mockResolvedValueOnce(Response.json({ ...board, version: 8, connectedClients: 2 }))
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  vi.stubGlobal('fetch', fetcher);
  const handlers = { ...callbacks(), onClosed: vi.fn() };
  const stop = subscribeToRoom('test', handlers, board.instanceId);
  await vi.advanceTimersByTimeAsync(20);
  expect(handlers.onClosed).not.toHaveBeenCalled();
  expect(handlers.onSync).toHaveBeenCalledExactlyOnceWith(board);
  expect(handlers.onPresence).toHaveBeenCalledWith(2);
  const [first, second] = fetcher.mock.calls.map(([url]) => new URL(url, 'https://example.trycloudflare.com'));
  expect(first.pathname).toBe('/api/rooms/TEST');
  expect(first.searchParams.get('instanceId')).toBe('table');
  expect(first.searchParams.get('version')).toBeNull();
  expect(first.searchParams.get('pollId')).toBeTruthy();
  expect(second.searchParams.get('pollId')).toBe(first.searchParams.get('pollId'));
  expect(second.searchParams.get('version')).toBe('7');
  await vi.advanceTimersByTimeAsync(10000);
  expect(handlers.onSync).toHaveBeenLastCalledWith(expect.objectContaining({ version: 8 }));
  expect(handlers.onStatusChange).toHaveBeenLastCalledWith(false);
  expect(handlers.onClosed).toHaveBeenCalledOnce();
  expect(fetcher).toHaveBeenCalledTimes(4);
  stop();
});

it('asks again at once after a held poll, so moves are not delayed', async () => {
  const board = { instanceId: 'table', version: 1, connectedClients: 1 };
  const fetcher = vi.fn()
    .mockResolvedValueOnce(Response.json(board))
    .mockResolvedValueOnce(Response.json({ connectedClients: 1, waited: true }))
    .mockResolvedValueOnce(Response.json({ ...board, version: 2 }))
    .mockImplementation(() => new Promise(() => {}));
  vi.stubGlobal('fetch', fetcher);
  const handlers = callbacks();
  const stop = subscribeToRoom('test', handlers, 'table');
  await vi.advanceTimersByTimeAsync(20);
  expect(handlers.onSync).toHaveBeenLastCalledWith(expect.objectContaining({ version: 2 }));
  expect(fetcher).toHaveBeenCalledTimes(4);
  stop();
});

it('backs off on rate limits, reconnects, and cancels the next poll on leaving', async () => {
  const fetcher = vi.fn()
    .mockResolvedValueOnce(new Response(null, { status: 429 }))
    .mockResolvedValueOnce(Response.json({ instanceId: 'table', version: 1, connectedClients: 1 }));
  vi.stubGlobal('fetch', fetcher);
  const handlers = callbacks();
  const stop = subscribeToRoom('test', handlers, 'table');
  await vi.advanceTimersByTimeAsync(1500);
  expect(handlers.onStatusChange).toHaveBeenLastCalledWith(false);
  expect(fetcher).toHaveBeenCalledOnce();
  await vi.advanceTimersByTimeAsync(1500);
  expect(handlers.onStatusChange).toHaveBeenLastCalledWith(true);
  stop();
  await vi.advanceTimersByTimeAsync(20000);
  expect(fetcher).toHaveBeenCalledTimes(2);
});

it('asks for the passcode again when the server has been restarted', async () => {
  const reload = vi.fn();
  vi.stubGlobal('window', { location: { reload } });
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: 'Enter the table passcode.' }, { status: 401 })));
  const handlers = callbacks();
  const stop = subscribeToRoom('test', handlers, 'table');
  await vi.advanceTimersByTimeAsync(30_000);
  expect(handlers.onStatusChange).toHaveBeenLastCalledWith(false);
  expect(reload).toHaveBeenCalled();
  stop();
  // Other trouble is no reason to leave the page.
  reload.mockClear();
  vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 502 })));
  const again = subscribeToRoom('test', handlers, 'table');
  await vi.advanceTimersByTimeAsync(30_000);
  expect(reload).not.toHaveBeenCalled();
  again();
});

it('aborts a stalled request before retrying', async () => {
  const fetcher = vi.fn()
    .mockImplementationOnce((_url, { signal }) => new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason));
    }))
    .mockResolvedValueOnce(Response.json({ instanceId: 'table', version: 1, connectedClients: 1 }));
  vi.stubGlobal('fetch', fetcher);
  const handlers = callbacks();
  const stop = subscribeToRoom('test', handlers, 'table');
  await vi.advanceTimersByTimeAsync(14000);
  expect(fetcher.mock.calls[0][1].signal.aborted).toBe(true);
  expect(handlers.onStatusChange).toHaveBeenLastCalledWith(false);
  await vi.advanceTimersByTimeAsync(3000);
  expect(handlers.onStatusChange).toHaveBeenLastCalledWith(true);
  stop();
});

it('does not overlap slow polls or deliver a late reply after leaving', async () => {
  let reply!: (response: Response) => void;
  const fetcher = vi.fn(() => new Promise<Response>(resolve => { reply = resolve; }));
  vi.stubGlobal('fetch', fetcher);
  const handlers = callbacks();
  const stop = subscribeToRoom('test', handlers, 'table');
  await vi.advanceTimersByTimeAsync(4000);
  expect(fetcher).toHaveBeenCalledOnce();
  stop();
  reply(Response.json({ instanceId: 'table', version: 1, connectedClients: 1 }));
  await vi.advanceTimersByTimeAsync(20000);
  expect(handlers.onSync).not.toHaveBeenCalled();
  expect(handlers.onStatusChange).not.toHaveBeenCalled();
  expect(fetcher).toHaveBeenCalledOnce();
});
