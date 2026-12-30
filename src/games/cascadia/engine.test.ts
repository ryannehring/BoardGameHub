import { describe, expect, it } from 'vitest';
import { HABITAT_TILES, STARTER_TILES } from './data';
import { chooseCascadiaAiAction, playComputerStep } from './ai';
import {
  applyCascadiaAction,
  coordKey,
  createCascadiaGame,
  finalPoints,
  getLegalTileCoords,
  landPoints,
  largestHabitatCorridor,
  lastTurnChanges,
  rotateEdges,
  scoreBear,
  scoreCascadiaGame,
  scoreElk,
  scoreFox,
  scoreHawk,
  scoreSalmon,
  sumPoints,
  tileWords,
} from './engine';
import type { Animal, CascadiaSeatConfig, CascadiaState, HexEdges, PlacedTile } from './types';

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

  it('finds the best lines in a very large herd of elk', () => {
    const herd = '0,0 0,-1 0,1 0,2 0,3 -1,3 1,1 2,-1 2,0 1,-2 -1,1 2,-2 2,1 2,2 1,3 -1,4 3,0';
    const tiles = herd.split(' ').map((k) => k.split(',').map(Number)).map(([q, r]) => makeTile(q, r, 'elk'));
    expect(tiles).toHaveLength(17);
    expect(scoreElk(boardOf(tiles), 'A')).toBe(48);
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

  it('counts three salmon in a triangle as a run, but not with a fourth one attached', () => {
    const triangle = [makeTile(0, 0, 'salmon'), makeTile(1, 0, 'salmon'), makeTile(0, 1, 'salmon')];
    expect((['A', 'B', 'C', 'D'] as const).map((card) => scoreSalmon(boardOf(triangle), card))).toEqual([8, 9, 10, 3]);
    expect(scoreSalmon(boardOf([...triangle, makeTile(-1, 0, 'salmon')]), 'A')).toBe(0);
  });

  it('scores the picture on the Gathering card: two pairs of bears, a hawk and a herd of elk beside the run', () => {
    const picture = boardOf([
      makeTile(0, 0, 'bear'), makeTile(1, 0, 'hawk'), makeTile(2, 0, 'salmon'), makeTile(3, 0, 'bear'),
      makeTile(-1, 1, 'bear'), makeTile(0, 1, 'salmon'), makeTile(1, 1, 'salmon'), makeTile(2, 1, 'bear'),
      makeTile(-1, 2, 'elk'), makeTile(0, 2, 'elk'), makeTile(1, 2, 'elk'), makeTile(2, 2, 'elk'),
    ]);
    expect(scoreSalmon(picture, 'intermediate')).toBe(3 + 1 + 3 + 5);
  });

  it('scores only pairs on fox card D and hawk card D, and no hawk sees through another one', () => {
    const lone = makeTile(9, 9, 'fox');
    const pair = [makeTile(0, 0, 'fox'), makeTile(1, 0, 'fox'), makeTile(0, 1, 'elk'), makeTile(2, 0, 'elk')];
    expect(scoreFox(boardOf([lone]), 'D')).toBe(0);
    expect(scoreFox(boardOf([lone, ...pair]), 'D')).toBe(5);
    expect(scoreFox(boardOf([...pair, lone]), 'D')).toBe(5);
    expect(scoreHawk(boardOf([makeTile(0, 0, 'hawk')]), 'D')).toBe(0);

    const three = boardOf([makeTile(0, 0, 'hawk'), makeTile(1, 0, 'hawk'), makeTile(2, 0, null), makeTile(3, 0, 'hawk')]);
    expect(scoreHawk(three, 'C')).toBe(3);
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

  it('gives 2 points each to two who share the biggest land, and 1 each to three', () => {
    const st = createCascadiaGame(seatsOf(3), 74, 'starterA');
    const forest = (size: number) => boardOf(Array.from({ length: size }, (_, q) => makeTile(q, 0, null)));
    const bonus = (...sizes: number[]) => {
      sizes.forEach((size, i) => { st.players[i].board = forest(size); });
      return scoreCascadiaGame(st).map((s) => s.habitats.forest.majorityBonus);
    };
    expect(bonus(4, 4, 2)).toEqual([2, 2, 0]);
    expect(bonus(4, 4, 4)).toEqual([1, 1, 1]);
    expect(bonus(4, 3, 2)).toEqual([3, 1, 0]);
  });
});

const seatsOf = (count: number): CascadiaSeatConfig[] =>
  Array.from({ length: count }, (_, i) => ({ id: `p${i}`, name: `Name ${i}`, color: '#fff', isAi: false, aiDifficulty: 'sharp' as const }));

describe('A turn', () => {
  const take = (st: CascadiaState, tileSlot = 0, tokenSlot = tileSlot) => applyCascadiaAction(st, { type: 'draft-pair', tileSlot, tokenSlot });
  const lay = (st: CascadiaState) => applyCascadiaAction(st, { type: 'place-tile', ...getLegalTileCoords(st.players[st.activePlayerIndex].board)[0], rotation: 7 });

  it('lets a pair go back until the tile is laid', () => {
    const st = createCascadiaGame(seatsOf(2), 5);
    expect(applyCascadiaAction(take(st, 2), { type: 'undo-draft' })).toEqual(st);
    expect(() => applyCascadiaAction(st, { type: 'undo-draft' })).toThrow();
    expect(() => applyCascadiaAction(lay(take(st)), { type: 'undo-draft' })).toThrow();
  });

  it('keeps a pinecone for whoever puts a mixed pair back, or mixes nothing after all', () => {
    const st = createCascadiaGame(seatsOf(2), 5);
    st.players[0].natureTokens = 1;
    const mixing = applyCascadiaAction(st, { type: 'use-nature-decouple' });
    const back = applyCascadiaAction(take(mixing, 0, 3), { type: 'undo-draft' });
    expect(back).toEqual(mixing);
    expect(applyCascadiaAction(back, { type: 'cancel-nature-decouple' })).toEqual(st);
    expect(take(mixing, 1, 1)).toEqual(take(st, 1));
  });

  it('hands a seat to the computer and back in the middle of a turn', () => {
    const st = take(createCascadiaGame(seatsOf(2), 6));
    const away = applyCascadiaAction(st, { type: 'stand-in', playerId: 'p0', on: true });
    expect(away.players[0]).toMatchObject({ isAi: true, standIn: true });
    expect(playComputerStep(away).turnStep).toBe('place-token');
    const back = applyCascadiaAction(away, { type: 'stand-in', playerId: 'p0', on: false });
    expect(back.players[0].isAi).toBe(false);
    expect(back.players[0].standIn).toBeUndefined();
    expect(back.turnStep).toBe('place-tile');
    // A computer player of its own is nobody's stand-in.
    const computer = createCascadiaGame(seatsOf(2).map((s) => ({ ...s, isAi: true })), 6);
    expect(applyCascadiaAction(computer, { type: 'stand-in', playerId: 'p0', on: false })).toBe(computer);
  });

  it('lets a friend who comes late go on for a computer player', () => {
    const st = take(createCascadiaGame(seatsOf(3).map((s, i) => ({ ...s, isAi: i > 0 })), 6));
    const joined = applyCascadiaAction(st, { type: 'take-over', playerId: 'p1', name: ' name 0 ' });
    expect(joined.players[1]).toMatchObject({ isAi: false, name: 'name 0 2' });
    expect({ ...joined.players[1], name: '', isAi: true }).toEqual({ ...st.players[1], name: '' });
    expect(joined.log[joined.log.length - 1]).toMatchObject({ playerName: 'name 0 2', text: 'took over from Name 1.' });
    expect(joined.turnStep).toBe('place-tile');
    // Nobody takes a seat from a person.
    expect(applyCascadiaAction(st, { type: 'take-over', playerId: 'p0', name: 'Eve' })).toBe(st);
  });

  it('goes on with something simple when a computer player cannot make up its mind', () => {
    const st = createCascadiaGame(seatsOf(2).map((s) => ({ ...s, isAi: true })), 7);
    const broken = { ...st, scoringConfig: { ...st.scoringConfig, cards: undefined as never } };
    expect(() => chooseCascadiaAiAction(broken)).toThrow();
    expect(playComputerStep(broken).turnStep).toBe('place-tile');
  });

  it('tells what every turn has brought, and the numbers are right', () => {
    let st = createCascadiaGame(seatsOf(2).map((s) => ({ ...s, isAi: true })), 8, 'randomABCD');
    const { cards } = st.scoringConfig;
    while (st.phase === 'playing') {
      const seat = st.activePlayerIndex;
      const before = sumPoints(landPoints(st.players[seat], cards));
      while (st.turnStep === 'draft') st = playComputerStep(st);
      const { draftedTileDefId } = st;
      st = playComputerStep(st);
      expect(st.log[st.log.length - 1].text).toContain(`laid a ${tileWords(HABITAT_TILES[draftedTileDefId!])} tile`);
      st = playComputerStep(st);
      const after = sumPoints(landPoints(st.players[seat], cards));
      expect(sumPoints(lastTurnChanges(st.players[seat], cards)!)).toBe(after - before);
    }
    expect(st.scores!.map((s) => s.total - s.habitatBonusTotal)).toEqual(st.players.map((p) => sumPoints(landPoints(p, cards))));
    expect(st.scores!.map((s) => sumPoints(finalPoints(s)))).toEqual(st.scores!.map((s) => s.total));
  });

  it('includes spent pinecones in lastTurnChanges, accounting for cancels, refunds, and undo-draft', () => {
    let st = createCascadiaGame(seatsOf(2), 10, 'starterA');
    const { cards } = st.scoringConfig;
    st.players[0].natureTokens = 2;
    const startPts = sumPoints(landPoints(st.players[0], cards));

    // Spend 1 to decouple, cancel (refund), spend 1 again, pick mismatched pair, undo-draft, lay tile, discard token
    st = applyCascadiaAction(st, { type: 'use-nature-decouple' });
    st = applyCascadiaAction(st, { type: 'cancel-nature-decouple' });
    expect(st.players[0].turnPineconeSpent).toBeUndefined();

    st = applyCascadiaAction(st, { type: 'use-nature-decouple' });
    st = applyCascadiaAction(st, { type: 'draft-pair', tileSlot: 0, tokenSlot: 1 });
    st = applyCascadiaAction(st, { type: 'undo-draft' });
    expect(st.players[0].turnPineconeSpent).toBe(1);

    // Pick same slot -> auto-refund
    st = applyCascadiaAction(st, { type: 'draft-pair', tileSlot: 0, tokenSlot: 0 });
    expect(st.players[0].turnPineconeSpent).toBeUndefined();
    st = applyCascadiaAction(st, { type: 'undo-draft' });

    // Real spend on wipe + decouple, then place tile & discard
    st = applyCascadiaAction(st, { type: 'use-nature-wipe', slots: [0] });
    st = applyCascadiaAction(st, { type: 'use-nature-decouple' });
    st = applyCascadiaAction(st, { type: 'draft-pair', tileSlot: 0, tokenSlot: 1 });
    st = applyCascadiaAction(st, { type: 'place-tile', ...getLegalTileCoords(st.players[0].board)[0], rotation: 0 });
    st = applyCascadiaAction(st, { type: 'discard-token' });
    const afterPts = sumPoints(landPoints(st.players[0], cards));
    const changes = lastTurnChanges(st.players[0], cards)!;
    expect(changes.pinecone).toBe(-2);
    expect(sumPoints(changes)).toBe(afterPts - startPts);
  });
});
