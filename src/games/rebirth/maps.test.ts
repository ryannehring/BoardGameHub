import { describe, expect, it } from 'vitest';
import { takeAiTurn } from './ai';
import { CLANS } from './assets';
import { createGame } from './engine';
import { IRELAND_MAP, SCOTLAND_MAP } from './maps';
import { isSettlementTile } from './missions';
import type { HexDef, MapDef, MapId } from './types';

/* Every space was compared with the printed board and the mission cards. These are the numbers to count there. */

const spaces = (map: MapDef, pick: (hex: HexDef) => unknown) => map.hexes.filter(pick).map((h) => h.id);
const list = (text: string) => text.split(' ');
const kindOf = (map: MapDef, id: string) => map.hexes.find((h) => h.id === id)!.terrain;

const setUp = (mapId: MapId, count: number, seed = 7) =>
  createGame({ mapId, seed, players: CLANS.slice(0, count).map((clan) => ({ name: clan, clan, ai: true })) });

describe('the maps are the printed ones', () => {
  it.each([
    ['Scotland', SCOTLAND_MAP, 143, { small: 6, medium: 9, large: 4 }, { castle: 21, cathedral: 8 }],
    ['Ireland', IRELAND_MAP, 150, { small: 10, medium: 8, large: 2, sprawling: 1 }, { castle: 12, tower: 14 }],
  ] as const)('%s has every space, and 36 of them are for houses', (_, map, count, sizes, landmarks) => {
    expect(map.hexes).toHaveLength(count);
    const bySize: Record<string, number> = {};
    for (const s of map.settlements) bySize[s.size] = (bySize[s.size] ?? 0) + 1;
    expect(bySize).toEqual(sizes);
    // Three or four people bring 36 house tiles (3 times 12, 4 times 9), so each of them needs a space.
    expect(spaces(map, (h) => h.terrain === 'settlement')).toHaveLength(36);
    expect(map.settlements.flatMap((s) => s.hexIds)).toHaveLength(36);
    for (const [kind, n] of Object.entries(landmarks)) expect(spaces(map, (h) => h.terrain === kind)).toHaveLength(n);
  });

  it.each([['Scotland', SCOTLAND_MAP], ['Ireland', IRELAND_MAP]] as const)('%s: the spaces of one settlement touch each other', (_, map) => {
    for (const s of map.settlements) {
      const reached = new Set([s.hexIds[0]!]);
      for (const id of reached) for (const n of map.neighbors[id]!) if (s.hexIds.includes(n)) reached.add(n);
      expect([...reached].sort()).toEqual([...s.hexIds].sort());
    }
  });

  it('knows the spaces that were wrong once', () => {
    const group = (map: MapDef, id: string) => map.settlements.find((s) => s.hexIds.includes(id))!.hexIds;
    expect(group(SCOTLAND_MAP, '5,9').sort()).toEqual(['5,9', '6,9', '7,9']);
    expect(group(SCOTLAND_MAP, '10,8')).toEqual(['10,7', '10,8']);
    expect(['1,0', '17,5'].map((id) => kindOf(SCOTLAND_MAP, id))).toEqual(['energy', 'food']);
    expect(['5,6', '6,3', '7,2'].map((id) => kindOf(IRELAND_MAP, id))).toEqual(['food', 'energy', 'food']);
  });

  it('marks the ports, and in Scotland the English border, which is no coast', () => {
    expect(spaces(SCOTLAND_MAP, (h) => h.port)).toEqual(list('0,1 1,7 4,0 7,1 7,9 12,7 14,1 18,4'));
    expect(spaces(IRELAND_MAP, (h) => h.port)).toEqual(list('1,3 1,9 5,0 7,8 9,0 13,8 15,7 16,5 18,0 18,3'));
    expect(spaces(SCOTLAND_MAP, (h) => h.englishBorder)).toEqual(list('13,10 14,9 15,9 17,7 17,8'));
    expect(spaces(SCOTLAND_MAP, (h) => h.englishBorder && h.coastline)).toEqual(['13,10', '17,7']);
  });
});

describe('with two players', () => {
  const marked = {
    scotland: list(
      '0,0 0,1 0,3 0,4 0,5 0,6 1,0 1,1 1,3 1,4 1,5 1,6 2,0 2,2 2,3 8,7 8,8 9,7 9,8 10,7 10,8 12,0 12,1 13,0 13,1 13,2 14,1 17,3 17,4 18,2 18,3 18,4',
    ),
    ireland: list('2,5 2,6 2,7 3,5 3,6 5,6 5,7 6,7 7,4 7,5 8,0 8,4 8,5 8,6 9,0 12,9 13,3 13,8 14,3 15,5 15,6 15,7 18,2 18,3'),
  };

  it.each([['scotland', 32], ['ireland', 24]] as const)('%s: %i neutral tiles cover the spaces with a yellow mark', (mapId, count) => {
    const game = setUp(mapId, 2);
    expect(Object.keys(game.board)).toHaveLength(count);
    expect(Object.keys(game.board).sort()).toEqual([...marked[mapId]].sort());
    expect(new Set(Object.values(game.board).map((t) => `${t.owner} ${t.kind}`))).toEqual(new Set(['-1 blocked']));
  });

  it.each([SCOTLAND_MAP, IRELAND_MAP])('never covers a part of a settlement, or a castle that somebody could still take', (map) => {
    const covered = new Set(spaces(map, (h) => h.blocked2P));
    for (const s of map.settlements) expect([0, s.hexIds.length]).toContain(s.hexIds.filter((id) => covered.has(id)).length);
    for (const id of covered) if (kindOf(map, id) === 'castle') expect(map.neighbors[id]!.every((n) => covered.has(n))).toBe(true);
  });
});

describe('every tile finds a place', () => {
  it.each((['scotland', 'ireland'] as const).flatMap((mapId) => [2, 3, 4].map((count) => [mapId, count] as const)))('%s with %i players', (mapId, count) => {
    let game = setUp(mapId, count, 40 + count);
    for (let i = 0; i < 200 && game.phase !== 'game-over'; i++) game = takeAiTurn(game);
    expect(game.phase).toBe('game-over');
    expect(game.players.map((p) => p.hand.length + p.supply.length)).toEqual(Array(count).fill(0));
    expect(game.log.filter((line) => typeof line === 'string' && line.includes('sits out'))).toEqual([]);
    const placed = Object.values(game.board).filter((t) => t.owner >= 0);
    const aside = game.players.reduce((n, p) => n + p.clanBoardTiles.length, 0);
    expect(placed.length + aside).toBe(count * (count === 4 ? 27 : 36));
    expect(placed.some((t) => isSettlementTile(t.kind))).toBe(true);
  }, 30_000);
});
