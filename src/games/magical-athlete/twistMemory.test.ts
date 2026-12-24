import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TWIST_CARDS } from './data';
import { createMagicalAthleteGame } from './engine';
import { drawnTwists, learnTwistsFromRooms, recentTwists, rememberTwists, rollFreshSeed } from './twistMemory';
import type { EditionMode, TwistId } from './types';

const ALL = TWIST_CARDS.map((t) => t.id);
const without = (...drawn: TwistId[]) => ALL.filter((id) => !drawn.includes(id));
const deckOf = (seed: number, edition: EditionMode) =>
  createMagicalAthleteGame({
    players: ['Ann', 'Bo', 'Cy', 'Di'].map((name, i) => ({ id: `p_${i + 1}`, name, isAi: false })),
    edition,
    seed,
  }).twistDeck;

let store: Map<string, string>;
beforeEach(() => {
  store = new Map();
  vi.stubGlobal('window', {
    localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) },
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('a random seed', () => {
  it('does not bring back a Twist card from the six latest games', () => {
    const drawn: TwistId[] = [];
    for (let game = 1; game <= 200; game += 1) {
      const [first] = deckOf(rollFreshSeed(), 'combined');
      expect(drawn.slice(-6)).not.toContain(first);
      drawn.push(first);
      rememberTwists([first], game);
    }
    expect(new Set(drawn).size).toBe(ALL.length);
  });

  it.each(['combined', 'original', 'second_wind'] as const)('keeps the cards of a Fans Demand Chaos! new as well (%s)', (edition) => {
    rememberTwists(['time_imp', 'swap_meet', 'mirror_world', 'curse_wands', 'roast_chicken', 'scrying_pool']);
    for (let game = 0; game < 100; game += 1) {
      const deck = deckOf(rollFreshSeed(), edition);
      expect(deck.slice(0, 3).filter((id) => recentTwists().includes(id))).toEqual([]);
      expect([...deck].sort()).toEqual([...ALL].sort());
    }
  });

  it('is different every time, also when nothing can be stored', () => {
    vi.stubGlobal('window', undefined);
    rememberTwists(['time_imp']);
    expect(recentTwists()).toEqual([]);
    expect(new Set(Array.from({ length: 50 }, rollFreshSeed)).size).toBe(50);
  });
});

describe('the memory for Twist cards', () => {
  it('knows which cards a match has drawn', () => {
    expect(drawnTwists(ALL)).toEqual([]);
    expect(drawnTwists(without('time_imp', 'mirror_world'))).toEqual(['mirror_world', 'time_imp']);
  });

  it('keeps the six newest cards', () => {
    ALL.slice(0, 7).forEach((id, i) => rememberTwists([id], 100 + i));
    rememberTwists([]);
    expect(recentTwists()).toEqual(ALL.slice(1, 7).reverse());
    // A card that comes up again is new again. An older game does not make it older.
    rememberTwists([ALL[3]], 200);
    rememberTwists([ALL[3]], 50);
    expect(recentTwists()).toEqual([3, 6, 5, 4, 2, 1].map((i) => ALL[i]));
  });

  it.each(['{broken', '"time_imp"', 'null', '["time_imp", 7]', '{"no_such_card":5,"time_imp":"soon"}'])('survives a damaged entry: %s', (saved) => {
    rememberTwists(['time_imp']);
    const [key] = store.keys();
    store.set(key, saved);
    expect(recentTwists()).toEqual([]);
    rememberTwists(['time_imp']);
    expect(recentTwists()).toEqual(['time_imp']);
  });
});

describe('the rooms on this host', () => {
  const rooms = (list: Record<string, { deck: TwistId[] | null; at: number }>) =>
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const all = Object.entries(list).map(([roomId, { deck, at }]) => ({
        roomId, instanceId: `i-${roomId}`, phase: deck ? 'playing' : 'lobby', updatedAt: at,
      }));
      if (url.startsWith('/api/rooms?')) return Response.json({ rooms: all });
      const roomId = url.split('/').pop()!;
      const { deck } = list[roomId];
      return Response.json({ roomId, instanceId: `i-${roomId}`, state: deck && { twistDeck: deck } });
    }));

  it('fill in the cards from games that this browser does not know', async () => {
    rooms({
      OPEN: { deck: null, at: 400 },
      LAST: { deck: without('time_imp'), at: 300 },
      OLDER: { deck: without('mirror_world'), at: 200 },
      EARLY: { deck: ALL, at: 100 },
    });
    await learnTwistsFromRooms();
    expect(recentTwists()).toEqual(['time_imp', 'mirror_world']);
    expect(fetch).toHaveBeenCalledWith('/api/rooms?gameType=magical-athlete', expect.anything());
    expect(fetch).not.toHaveBeenCalledWith('/api/rooms/OPEN', expect.anything());
  });

  it('count by the time they were played, however many cards this browser knows', async () => {
    without('time_imp', 'swap_meet').slice(0, 6).forEach((id, i) => rememberTwists([id], 100 + i));
    rooms({ LAST_NIGHT: { deck: without('time_imp'), at: 300 }, LAST_YEAR: { deck: without('swap_meet'), at: 1 } });
    await learnTwistsFromRooms();
    expect(recentTwists()).toHaveLength(6);
    expect(recentTwists()[0]).toBe('time_imp');
    expect(recentTwists()).not.toContain('swap_meet');
  });

  it('change nothing when the host does not answer', async () => {
    rememberTwists(['swap_meet']);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    await learnTwistsFromRooms();
    expect(recentTwists()).toEqual(['swap_meet']);
  });
});
