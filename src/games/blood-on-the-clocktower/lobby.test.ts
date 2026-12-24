import { describe, expect, it } from 'vitest';
import type { LobbyMember, LobbyState } from '../../hub/lanSync';
import { createBotcGame } from './engine';
import { botSeats, DEFAULT_SETTINGS, MAX_GUESTS, MAX_VILLAGE, readSettings, seatsFor, spread, townOf, travellerOf, type TownSettings } from './TownLobby';

const member = (clientId: string, meta: Record<string, unknown> = {}, name = clientId): LobbyMember =>
  ({ clientId, name, spiritId: null, boardId: null, fighterIds: [], meta, ready: false });
const crowd = (n: number) => Array.from({ length: n }, (_, i) => member(`m${i}`));
const plan = (more: Partial<TownSettings> = {}): TownSettings => ({ ...DEFAULT_SETTINGS, ...more });

describe('what the waiting room is set to', () => {
  const read = (settings: Record<string, unknown> | undefined, members = crowd(2)) => readSettings({ hostClientId: 'm0', members, settings } as LobbyState);

  it('is safe to read, whatever arrives', () => {
    expect(read(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(read({ scriptId: 'nonsense', bots: '7', guests: null, storyteller: 3 })).toEqual(DEFAULT_SETTINGS);
    expect(read({ scriptId: 'toString', bots: -4, guests: 99 })).toEqual(plan({ guests: MAX_GUESTS }));
    expect(read({ bots: 99 }).bots).toBe(MAX_VILLAGE);
  });

  it('lets the app tell the story again when the Storyteller has left', () => {
    expect(read({ storyteller: 'm1' }).storyteller).toBe('m1');
    expect(read({ storyteller: 'm1' }, crowd(1)).storyteller).toBeNull();
  });
});

describe('who sits where', () => {
  it('puts the computer players between the people', () => {
    for (let people = 0; people <= 15; people++) {
      for (let others = 0; others <= 15; others++) {
        const seats = spread(Array.from({ length: people }, (_, i) => `p${i}`), Array.from({ length: others }, (_, i) => `c${i}`));
        expect(seats).toHaveLength(people + others);
        expect(new Set(seats).size).toBe(people + others);
        const side = seats.filter((x, i) => x.startsWith('p') && seats[(i + 1) % seats.length].startsWith('p')).length;
        if (others >= people && seats.length > 1) expect(side).toBe(0);
      }
    }
  });

  it('gives everybody an own name and an own animal', () => {
    const members = [member('a', { look: 'fox' }, 'Clara'), member('b', { look: 'fox' }, ' marcus '), member('c', {}, '  ')];
    const { seats, owners } = seatsFor(members, plan({ bots: 9, guests: 3 }));
    expect(seats).toHaveLength(15);
    expect(new Set(seats.map((s) => s.name.trim().toLowerCase())).size).toBe(15);
    expect(new Set(seats.map((s) => s.look)).size).toBe(15);
    expect(seats.map((s) => s.id)).toEqual(seats.map((_, i) => `p${i + 1}`));
    // Every person plays exactly one seat, and no computer player has a device.
    expect(Object.values(owners).sort()).toEqual(['a', 'b', 'c']);
    for (const s of seats) expect(Boolean(owners[s.id!])).toBe(!s.isAI);
  });

  it('keeps enough names and Travellers for the largest town', () => {
    const bots = botSeats([], MAX_VILLAGE, MAX_GUESTS, 'trouble-brewing');
    expect(bots.every((b) => b.name && b.look)).toBe(true);
    expect(new Set(bots.map((b) => b.name)).size).toBe(MAX_VILLAGE + MAX_GUESTS);
    expect(new Set(bots.slice(MAX_VILLAGE).map((b) => b.travellerId)).size).toBe(MAX_GUESTS);
  });

  it('leaves the Storyteller without a seat', () => {
    const { seats, owners } = seatsFor(crowd(6), plan({ storyteller: 'm2' }));
    expect(seats).toHaveLength(5);
    expect(Object.values(owners)).not.toContain('m2');
  });

  it('makes a town the game can start with', () => {
    for (const scriptId of ['trouble-brewing', 'bad-moon-rising', 'sects-and-violets'] as const) {
      const guest = member('g', { travellerId: scriptId === 'trouble-brewing' ? 'thief' : 'nobody' });
      const settings = plan({ scriptId, bots: 3, guests: 1 });
      const s = createBotcGame({ seed: 4, scriptId, storytellerMode: 'auto', together: true, seats: seatsFor([...crowd(4), guest], settings).seats });
      expect(s.players).toHaveLength(9);
      expect(s.players.filter((p) => !p.isAI)).toHaveLength(5);
    }
  });
});

describe('who counts', () => {
  const thief = member('t', { travellerId: 'thief' });

  it('Travellers come on top of the five players a town needs', () => {
    expect(townOf(crowd(5), plan())).toMatchObject({ village: 5, guests: 0, needed: 5, blockedBy: null });
    expect(townOf([...crowd(5), thief], plan())).toMatchObject({ village: 5, guests: 1, needed: 6, blockedBy: null });
    expect(townOf(crowd(6), plan({ storyteller: 'm0' }))).toMatchObject({ village: 5, needed: 6 });
  });

  it('says why a town is too large', () => {
    expect(townOf(crowd(15), plan({ bots: 1 })).blockedBy).toMatch(/At most 15 players/);
    expect(townOf([...crowd(15), thief], plan()).blockedBy).toBeNull();
    expect(townOf([...crowd(5), thief], plan({ guests: MAX_GUESTS })).blockedBy).toMatch(/At most 5 Travellers/);
  });

  it('forgets a Traveller the chosen characters do not have', () => {
    expect(travellerOf(thief, 'trouble-brewing')).toBe('thief');
    expect(travellerOf(thief, 'bad-moon-rising')).toBeNull();
    expect(townOf([...crowd(5), thief], plan({ scriptId: 'bad-moon-rising' }))).toMatchObject({ village: 6, guests: 0 });
  });
});
