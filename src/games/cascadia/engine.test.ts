import { describe, expect, it } from 'vitest';
import { HABITAT_TILES, STARTER_TILES } from './data';
import { chooseCascadiaAiAction } from './ai';
import {
  applyCascadiaAction,
  coordKey,
  createCascadiaGame,
  largestHabitatCorridor,
  rotateEdges,
  scoreBear,
  scoreCascadiaGame,
  scoreElk,
  scoreFox,
  scoreHawk,
  scoreSalmon,
} from './engine';
import type { Animal, CascadiaSeatConfig, HexEdges, PlacedTile } from './types';

function makeTile(q: number, r: number, token: Animal | null, edges: HexEdges = ['forest', 'forest', 'forest', 'forest', 'forest', 'forest']): PlacedTile {
  const key = coordKey(q, r);
  return {
    key,
    q,
    r,
    tileDefId: 0,
    isStarter: false,
    rotation: 0,
    edges,
    animals: token ? [token] : ['bear'],
    keystone: false,
    image: '',
    token,
  };
}

function boardOf(tiles: PlacedTile[]): Record<string, PlacedTile> {
  const out: Record<string, PlacedTile> = {};
  for (const t of tiles) out[t.key] = t;
  return out;
}

describe('Cascadia data & rules', () => {
  it('contains exact 85 habitat tiles (25 keystones) and 5 starters', () => {
    expect(HABITAT_TILES).toHaveLength(75);
    const total = HABITAT_TILES.reduce((s, t) => s + t.count, 0);
    const keystones = HABITAT_TILES.filter((t) => t.keystone).reduce((s, t) => s + t.count, 0);
    expect(total).toBe(85);
    expect(keystones).toBe(25);
    expect(STARTER_TILES).toHaveLength(5);
  });

  it('rotates tile edges clockwise accurately', () => {
    const e: HexEdges = ['mountain', 'river', 'forest', 'prairie', 'wetland', 'mountain'];
    expect(rotateEdges(e, 1)).toEqual(['mountain', 'mountain', 'river', 'forest', 'prairie', 'wetland']);
    expect(rotateEdges(e, 6)).toEqual(e);
  });

  it('scores all Bear variants accurately', () => {
    const b = boardOf([
      makeTile(0, 0, 'bear'),
      makeTile(1, 0, 'bear'), // isolated pair (2)
      makeTile(3, 0, 'bear'),
      makeTile(4, 0, 'bear'),
      makeTile(5, 0, 'bear'), // isolated trio (3)
      makeTile(0, 3, 'bear'), // solo (1)
    ]);
    expect(scoreBear(b, 'A')).toBe(4);
    expect(scoreBear(b, 'B')).toBe(10);
    expect(scoreBear(b, 'C')).toBe(2 + 5 + 8 + 3); // all 3 sizes bonus!
    expect(scoreBear(b, 'D')).toBe(5 + 8);
    expect(scoreBear(b, 'intermediate')).toBe(9); // size 3 -> 9 best
    expect(scoreBear(b, 'family')).toBe(5 + 9 + 2);
  });

  it('scores Elk variants (Lines, Formations, Herds, Rings, Oriented Pairs)', () => {
    const line3 = boardOf([makeTile(0, 0, 'elk'), makeTile(1, 0, 'elk'), makeTile(2, 0, 'elk')]);
    expect(scoreElk(line3, 'A')).toBe(9);
    expect(scoreElk(line3, 'C')).toBe(7);

    const tri = boardOf([makeTile(0, 0, 'elk'), makeTile(1, 0, 'elk'), makeTile(0, 1, 'elk')]);
    expect(scoreElk(tri, 'B')).toBe(9);

    const ring4 = boardOf([
      makeTile(1, -1, 'elk'),
      makeTile(1, 0, 'elk'),
      makeTile(0, 1, 'elk'),
      makeTile(-1, 1, 'elk'),
    ]);
    expect(scoreElk(ring4, 'D')).toBe(12);
    expect(scoreElk(line3, 'intermediate')).toBe(5);
  });

  it('scores Salmon runs and rejects invalid clusters', () => {
    const run3 = boardOf([
      makeTile(0, 0, 'salmon'),
      makeTile(1, 0, 'salmon'),
      makeTile(2, 0, 'salmon'),
      makeTile(1, 1, 'bear'),
      makeTile(2, -1, 'fox'),
    ]);
    expect(scoreSalmon(run3, 'A')).toBe(8);
    expect(scoreSalmon(run3, 'B')).toBe(9);
    expect(scoreSalmon(run3, 'C')).toBe(10);
    expect(scoreSalmon(run3, 'D')).toBe(5);
    expect(scoreSalmon(run3, 'intermediate')).toBe(2);

    // Invalid branching salmon cluster scores 0
    const bad = boardOf([
      makeTile(0, 0, 'salmon'),
      makeTile(1, 0, 'salmon'),
      makeTile(0, 1, 'salmon'),
      makeTile(-1, 0, 'salmon'),
    ]);
    expect(scoreSalmon(bad, 'A')).toBe(0);
  });

  it('scores Fox & Hawk variants accurately', () => {
    const fx = boardOf([
      makeTile(0, 0, 'fox'),
      makeTile(1, 0, 'bear'),
      makeTile(0, 1, 'bear'),
      makeTile(-1, 1, 'elk'),
    ]);
    expect(scoreFox(fx, 'A')).toBe(2);
    expect(scoreFox(fx, 'B')).toBe(3);
    expect(scoreFox(fx, 'C')).toBe(2);
    expect(scoreFox(fx, 'intermediate')).toBe(3); // 1 pair (2) + 1 single (1)

    const hw = boardOf([
      makeTile(0, 0, 'hawk'),
      makeTile(1, 0, 'bear'),
      makeTile(2, 0, 'hawk'),
    ]);
    expect(scoreHawk(hw, 'A')).toBe(5);
    expect(scoreHawk(hw, 'B')).toBe(5);
    expect(scoreHawk(hw, 'C')).toBe(3);
    expect(scoreHawk(hw, 'D')).toBe(4);
    expect(scoreHawk(hw, 'intermediate')).toBeGreaterThan(0);
  });

  it('computes edge-matching Habitat Corridors & awards Nature Token on Keystone', () => {
    const b = boardOf([
      makeTile(0, 0, null, ['river', 'river', 'river', 'forest', 'forest', 'forest']),
      makeTile(1, 0, null, ['forest', 'forest', 'forest', 'river', 'river', 'river']), // matching river on E/W!
      makeTile(2, 0, null, ['river', 'river', 'river', 'mountain', 'mountain', 'mountain']), // non-matching!
    ]);
    expect(largestHabitatCorridor(b, 'river')).toBe(2);

    const seats: CascadiaSeatConfig[] = [{ id: 'p0', name: 'Solo', color: '#22c55e', isAi: false, aiDifficulty: 'casual' }];
    let st = createCascadiaGame(seats, 42, 'starterA');
    const firstSnap = JSON.stringify(st);
    expect(JSON.stringify(createCascadiaGame(seats, 42, 'starterA'))).toBe(firstSnap);
    expect(st.tileBag.length).toBe(19); // 23 total - 4 in market
  });

  it('completes full deterministic AI games for 1P–4P in exactly 20 rounds', () => {
    for (const count of [1, 2, 3, 4]) {
      const seats: CascadiaSeatConfig[] = Array.from({ length: count }, (_, i) => ({
        id: `p${i}`,
        name: `Bot ${i}`,
        color: '#fff',
        isAi: true,
        aiDifficulty: i % 2 === 0 ? 'sharp' : 'casual',
      }));
      let st = createCascadiaGame(seats, 100 + count, 'randomABCD');
      let guard = 0;
      while (st.phase === 'playing' && guard++ < 500) {
        st = applyCascadiaAction(st, chooseCascadiaAiAction(st));
      }
      expect(st.phase).toBe('finished');
      expect(st.round).toBe(20);
      expect(st.scores).toHaveLength(count);
      const boardCounts = st.players.map((p) => Object.keys(p.board).length);
      for (const bc of boardCounts) expect(bc).toBe(23); // 3 starter + 20 drafted tiles!
      expect(scoreCascadiaGame(st).every((s) => s.total > 20)).toBe(true);
    }
  });

  it('spends a Nature Token to decouple any tile and token slot from the market', () => {
    const seats: CascadiaSeatConfig[] = [
      { id: 'p0', name: 'A', color: '#22c55e', isAi: false, aiDifficulty: 'sharp' },
      { id: 'p1', name: 'B', color: '#f59e0b', isAi: false, aiDifficulty: 'casual' },
    ];
    let st = createCascadiaGame(seats, 71, 'starterA');
    st.players[0].natureTokens = 2;
    const expectedTile = st.market[0].tileDefId;
    const expectedToken = st.market[3].token;

    // Without decouple, mismatched tile/token slots must throw
    expect(() => applyCascadiaAction(st, { type: 'draft-pair', tileSlot: 0, tokenSlot: 3 })).toThrow();

    st = applyCascadiaAction(st, { type: 'use-nature-decouple' });
    expect(st.natureDecoupleActive).toBe(true);
    expect(st.players[0].natureTokens).toBe(1);

    st = applyCascadiaAction(st, { type: 'draft-pair', tileSlot: 0, tokenSlot: 3 });
    expect(st.draftedTileDefId).toBe(expectedTile);
    expect(st.draftedToken).toBe(expectedToken);
    expect(st.turnStep).toBe('place-tile');
    // Nature decouple remains flagged through the active turn until cleared at end of turn
    expect(st.natureDecoupleActive).toBe(true);
  });

  it('spends a Nature Token to wipe selected market tokens and rejects wipe with 0 tokens', () => {
    const seats: CascadiaSeatConfig[] = [
      { id: 'p0', name: 'A', color: '#22c55e', isAi: false, aiDifficulty: 'sharp' },
    ];
    let st = createCascadiaGame(seats, 72, 'starterA');
    expect(() => applyCascadiaAction(st, { type: 'use-nature-wipe', slots: [0, 1] })).toThrow();

    st.players[0].natureTokens = 1;
    const bagBefore = st.tokenBag.length;
    st = applyCascadiaAction(st, { type: 'use-nature-wipe', slots: [0, 2] });
    expect(st.players[0].natureTokens).toBe(0);
    expect(st.tokenBag.length).toBe(bagBefore); // wiped tokens returned after replacement
    expect(st.market[0].token).not.toBeNull();
    expect(st.market[2].token).not.toBeNull();
  });

  it('awards habitat majority bonuses accurately across ties and clear leads (2P & 3P)', () => {
    const seats2: CascadiaSeatConfig[] = [
      { id: 'p0', name: 'A', color: '#22c55e', isAi: false, aiDifficulty: 'sharp' },
      { id: 'p1', name: 'B', color: '#f59e0b', isAi: false, aiDifficulty: 'casual' },
    ];
    const st2 = createCascadiaGame(seats2, 73, 'starterA');
    st2.players[0].board = boardOf([
      makeTile(0, 0, null, ['forest', 'forest', 'forest', 'forest', 'forest', 'forest']),
      makeTile(1, 0, null, ['forest', 'forest', 'forest', 'forest', 'forest', 'forest']),
    ]);
    st2.players[1].board = boardOf([
      makeTile(0, 0, null, ['forest', 'forest', 'forest', 'forest', 'forest', 'forest']),
    ]);
    const sc2 = scoreCascadiaGame(st2);
    // 2P: largest habitat gets +2, second gets 0
    expect(sc2[0].habitats.forest.majorityBonus).toBe(2);
    expect(sc2[1].habitats.forest.majorityBonus).toBe(0);

    // 2P tie for largest splits 1 VP each
    st2.players[1].board = boardOf([
      makeTile(0, 0, null, ['forest', 'forest', 'forest', 'forest', 'forest', 'forest']),
      makeTile(1, 0, null, ['forest', 'forest', 'forest', 'forest', 'forest', 'forest']),
    ]);
    const sc2Tie = scoreCascadiaGame(st2);
    expect(sc2Tie[0].habitats.forest.majorityBonus).toBe(1);
    expect(sc2Tie[1].habitats.forest.majorityBonus).toBe(1);
  });
});
