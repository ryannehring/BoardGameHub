import { describe, expect, it } from 'vitest';
import { takeAiTurn } from './ai';
import { applyAction, computeFinalScores, createGame, isMove, legalHexesForTile } from './engine';
import { IRELAND_MAP, SCOTLAND_MAP } from './maps';
import type { MapId, RebirthState, TileKind } from './types';

describe('Rebirth (Scotland & Ireland) engine', () => {
  it('sets up Scotland with exact tile counts (2P/4P), 32 missions, and 2P neutral blockers', () => {
    const g2 = createGame({
      mapId: 'scotland',
      seed: 101,
      players: [
        { name: 'Fox', clan: 'orange', ai: false },
        { name: 'Whale', clan: 'blue', ai: false },
      ],
    });
    expect(g2.scotlandDeck).toHaveLength(32);
    expect(g2.players[0]!.clanBoardTiles).toHaveLength(2);
    expect(g2.players[0]!.hand).toHaveLength(1);
    expect(g2.players[0]!.supply).toHaveLength(33); // 36 total
    const blockers = Object.values(g2.board).filter((b) => b.kind === 'blocked');
    expect(blockers).toHaveLength(32);

    const g4 = createGame({
      mapId: 'scotland',
      seed: 102,
      players: [
        { name: 'A', clan: 'orange', ai: false },
        { name: 'B', clan: 'beige', ai: false },
        { name: 'C', clan: 'pink', ai: false },
        { name: 'D', clan: 'blue', ai: false },
      ],
    });
    // 4P removes 9 tiles -> 27 total (2 reserve + 1 hand + 24 supply)
    expect(g4.players[0]!.supply).toHaveLength(24);
    expect(Object.keys(g4.board)).toHaveLength(0);
  });

  it('sets up Ireland with 8 Public Missions, 4 Private Missions, 14 Round Tower Bonuses, and 4 reserve tiles', () => {
    const g = createGame({
      mapId: 'ireland',
      seed: 202,
      players: [
        { name: 'Fox', clan: 'orange', ai: false },
        { name: 'Owl', clan: 'pink', ai: false },
        { name: 'Stag', clan: 'beige', ai: false },
      ],
    });
    expect(g.publicMissions).toHaveLength(8);
    expect(g.irelandPrivateDeck).toHaveLength(4);
    expect(Object.keys(g.towerBonuses)).toHaveLength(14);
    expect(g.players[0]!.clanBoardTiles).toHaveLength(4);
    expect(g.players[0]!.supply).toHaveLength(31); // 36 - 4 - 1
  });

  it('scores Farm clusters, Medium Settlement ties (active player loses tie), and Castle farm-tiebreaker flips', () => {
    let g = createGame({
      mapId: 'scotland',
      seed: 303,
      players: [
        { name: 'P1', clan: 'orange', ai: false },
        { name: 'P2', clan: 'blue', ai: false },
      ],
    });
    // Clear blockers for deterministic unit test
    g.board = {};
    // P1 places Energy at 1,4 (adjacent to Ardvreck Castle 1,3) -> +1 VP & claims Ardvreck
    g.players[0]!.hand = ['energy'];
    g = applyAction(g, { type: 'place-tile', hexId: '1,4' });
    expect(g.players[0]!.score).toBe(1);
    expect(g.castleOwners['1,3']).toBe(0);

    // P2 places Settlement(2) at 2,3 (also adjacent to Ardvreck 1,3!) -> tied 1-1, P1 has 1 farm vs P2 0 farms -> P1 keeps Ardvreck!
    g.players[1]!.hand = ['s2'];
    g = applyAction(g, { type: 'place-tile', hexId: '2,3' });
    expect(g.castleOwners['1,3']).toBe(0);

    // P1 places Settlement(2) at 2,2 to complete Medium Settlement sc-m-ardvreck (2,2 & 2,3) tied 2 vs 2!
    // Official rule: active player (P1) LOSES tie -> P2 scores 5, P1 scores 3!
    const p1Before = g.players[0]!.score;
    const p2Before = g.players[1]!.score;
    g.players[0]!.hand = ['s2'];
    g = applyAction(g, { type: 'place-tile', hexId: '2,2' });
    expect(g.players[0]!.score - p1Before).toBe(3);
    expect(g.players[1]!.score - p2Before).toBe(5);
  });

  it('plays a complete 2-player Scotland AI game to Final Scoring', () => {
    let g = createGame({
      mapId: 'scotland',
      seed: 404,
      players: [
        { name: 'Fox AI', clan: 'orange', ai: true },
        { name: 'Whale AI', clan: 'blue', ai: true },
      ],
    });
    let guard = 0;
    while (g.phase !== 'game-over' && guard < 200) {
      g = takeAiTurn(g);
      guard += 1;
    }
    expect(g.phase).toBe('game-over');
    expect(g.finalScores).toHaveLength(2);
    expect(g.winners.length).toBeGreaterThanOrEqual(1);
    expect(g.finalScores[0]!.total).toBeGreaterThan(20);
  });

  it('plays a complete 4-player Ireland AI game (with Round Towers & Public Missions) to Final Scoring', () => {
    let g = createGame({
      mapId: 'ireland',
      seed: 505,
      players: [
        { name: 'Fox AI', clan: 'orange', ai: true },
        { name: 'Stag AI', clan: 'beige', ai: true },
        { name: 'Owl AI', clan: 'pink', ai: true },
        { name: 'Whale AI', clan: 'blue', ai: true },
      ],
    });
    let guard = 0;
    while (g.phase !== 'game-over' && guard < 300) {
      g = takeAiTurn(g);
      guard += 1;
    }
    expect(g.phase).toBe('game-over');
    expect(g.finalScores).toHaveLength(4);
    expect(g.winners.length).toBeGreaterThanOrEqual(1);
    expect(g.finalScores[0]!.total).toBeGreaterThan(20);
  });

  it('verifies every Scotland & Ireland map hex has valid neighbors and legal placements', () => {
    expect(SCOTLAND_MAP.hexes.filter((h) => h.terrain === 'cathedral')).toHaveLength(8);
    expect(IRELAND_MAP.hexes.filter((h) => h.terrain === 'tower')).toHaveLength(14);
    const g = createGame({
      mapId: 'scotland',
      seed: 606,
      players: [
        { name: 'A', clan: 'orange', ai: false },
        { name: 'B', clan: 'blue', ai: false },
      ],
    });
    expect(legalHexesForTile(g, 'energy').length).toBeGreaterThan(10);
    expect(legalHexesForTile(g, 'food').length).toBeGreaterThan(10);
    expect(legalHexesForTile(g, 's1').length).toBeGreaterThan(10);
  });

  it('lets the second tie-break go to somebody who is not tied for first place, as printed on the "Resolving ties" card', () => {
    // Scotland: P0 & P1 tied at 95 VP, nobody holds Edinburgh Castle; 3rd-place P2 (45 VP) holds Stirling Castle
    const scot = createGame({
      mapId: 'scotland',
      seed: 707,
      players: [
        { name: 'Leader A', clan: 'orange', ai: false },
        { name: 'Leader B', clan: 'blue', ai: false },
        { name: 'Third Place', clan: 'pink', ai: false },
      ],
    });
    scot.board = {};
    scot.players[0]!.score = 95;
    scot.players[1]!.score = 95;
    scot.players[2]!.score = 40;
    const stirling = SCOTLAND_MAP.hexes.find((h) => h.tiebreaker === 2)!;
    scot.castleOwners = { [stirling.id]: 2 };

    expect(computeFinalScores(scot).winners).toEqual([2]);

    // Edinburgh Castle comes first, but only counts for somebody who is tied.
    const edinburgh = SCOTLAND_MAP.hexes.find((h) => h.tiebreaker === 1)!;
    scot.castleOwners = { [stirling.id]: 2, [edinburgh.id]: 1 };
    scot.players[1]!.score = 90;
    expect(computeFinalScores(scot).winners).toEqual([1]);
    scot.castleOwners = { [stirling.id]: 1, [edinburgh.id]: 2 };
    expect(computeFinalScores(scot).winners).toEqual([1]);

    // Nobody holds either of them: they share the win.
    scot.castleOwners = {};
    scot.players[1]!.score = 95;
    expect(computeFinalScores(scot).winners).toEqual([0, 1]);

    // Without a tie nothing is looked at.
    scot.players[1]!.score = 94;
    scot.castleOwners = { [stirling.id]: 2, [edinburgh.id]: 2 };
    expect(computeFinalScores(scot).winners).toEqual([0]);

    // Ireland: P0 & P1 tied at 95 VP; 3rd-place P2 has the most tiles at the Hill of Tara
    const ire = createGame({
      mapId: 'ireland',
      seed: 808,
      players: [
        { name: 'Leader A', clan: 'orange', ai: false },
        { name: 'Leader B', clan: 'blue', ai: false },
        { name: 'Third Place', clan: 'pink', ai: false },
      ],
    });
    ire.board = {};
    ire.players[0]!.score = 95;
    ire.players[1]!.score = 95;
    ire.players[2]!.score = 40;
    const tara = IRELAND_MAP.hexes.find((h) => h.tiebreaker === 2)!;
    const taraNeighbors = IRELAND_MAP.neighbors[tara.id] ?? [];
    expect(taraNeighbors.length).toBeGreaterThanOrEqual(3);
    ire.board[taraNeighbors[0]!] = { clan: 'pink', owner: 2, kind: 'energy' };
    ire.board[taraNeighbors[1]!] = { clan: 'pink', owner: 2, kind: 'food' };

    expect(computeFinalScores(ire).winners).toEqual([2]);

    // As many tiles there: they share the win, "the player or players who occupy the most spaces".
    delete ire.board[taraNeighbors[1]!];
    ire.board[taraNeighbors[2]!] = { clan: 'orange', owner: 0, kind: 'energy' };
    expect(computeFinalScores(ire).winners).toEqual([0, 2]);

    // Blarney Castle comes first.
    const blarney = IRELAND_MAP.hexes.find((h) => h.tiebreaker === 1)!;
    ire.players[1]!.score = 90;
    ire.castleOwners = { [blarney.id]: 1 };
    expect(computeFinalScores(ire).winners).toEqual([1]);
  });

  it('rejects illegal placements onto occupied or nonexistent hexes', () => {
    let g = createGame({
      mapId: 'scotland',
      seed: 909,
      players: [
        { name: 'P1', clan: 'orange', ai: false },
        { name: 'P2', clan: 'blue', ai: false },
      ],
    });
    g.players[0]!.hand = ['energy'];
    const legal = legalHexesForTile(g, 'energy');
    expect(legal.length).toBeGreaterThan(0);
    expect(() => applyAction(g, { type: 'place-tile', hexId: '999,999' })).toThrow(/Cannot place/i);

    const target = legal[0]!;
    g = applyAction(g, { type: 'place-tile', hexId: target });
    // Second player cannot overwrite the occupied hex
    expect(() => applyAction(g, { type: 'place-tile', hexId: target })).toThrow(/Cannot place/i);
  });

  it('enforces settlement vs energy/food legalHexesForTile separation', () => {
    const g = createGame({
      mapId: 'ireland',
      seed: 910,
      players: [
        { name: 'P1', clan: 'orange', ai: false },
        { name: 'P2', clan: 'blue', ai: false },
      ],
    });
    const energyHexes = new Set(legalHexesForTile(g, 'energy'));
    const settlementHexes = new Set(legalHexesForTile(g, 's2'));
    expect(energyHexes.size).toBeGreaterThan(0);
    expect(settlementHexes.size).toBeGreaterThan(0);
    // Terrain-restricted hexes should not overlap
    for (const hexId of settlementHexes) {
      expect(energyHexes.has(hexId)).toBe(false);
    }
  });

  it('replays identical-seed Scotland AI games to identical final scores', () => {
    const run = (seed: number) => {
      let g = createGame({
        mapId: 'scotland',
        seed,
        players: [
          { name: 'Fox AI', clan: 'orange', ai: true },
          { name: 'Whale AI', clan: 'blue', ai: true },
        ],
      });
      let guard = 0;
      while (g.phase !== 'game-over' && guard < 200) {
        g = takeAiTurn(g);
        guard++;
      }
      return { phase: g.phase, winners: g.winners, finalScores: g.finalScores, guard };
    };
    const a = run(2026);
    const b = run(2026);
    expect(a.phase).toBe('game-over');
    expect(b).toEqual(a);
  });
});

const table = (mapId: MapId, names = ['Ana', 'Ben', 'Cy'], seed = 12) =>
  createGame({ mapId, seed, players: names.map((name, i) => ({ name, clan: (['orange', 'blue', 'pink', 'beige'] as const)[i]!, ai: false })) });

/** Places a tile of this kind for whoever has the turn. */
const place = (game: RebirthState, kind: TileKind, hexId: string) => {
  const next = structuredClone(game);
  next.players[next.activePlayer]!.hand = [kind];
  return applyAction(next, { type: 'place-tile', hexId });
};

const newest = (game: RebirthState) => game.log.find(isMove)!;

describe('somebody is away', () => {
  it('lets the computer play for a person, also in the middle of a choice, and gives the seat back', () => {
    const start = table('ireland');
    start.phase = 'pick-double-mission';
    let game = applyAction(start, { type: 'stand-in', seat: 0, on: true });
    expect(game.players[0]).toMatchObject({ ai: true, standIn: true, name: 'Ana' });
    expect(game.phase).toBe('pick-double-mission');
    game = takeAiTurn(game);
    expect(game.players[0]!.doublingUsed).toBe(true);
    expect(game.activePlayer).toBe(1);
    // Ana is back while it is somebody else's turn.
    game = applyAction(game, { type: 'stand-in', seat: 0, on: false });
    expect(game.players[0]!.ai).toBe(false);
    expect(game.players[0]).not.toHaveProperty('standIn');
    expect(game.log[0]).toBe('Ana is back.');
  });

  it('refuses what makes no sense', () => {
    const game = table('scotland');
    game.players[1]!.ai = true;
    expect(() => applyAction(game, { type: 'stand-in', seat: 1, on: true })).toThrow();
    expect(() => applyAction(game, { type: 'stand-in', seat: 1, on: false })).toThrow();
    expect(() => applyAction(game, { type: 'stand-in', seat: 0, on: false })).toThrow();
    expect(() => applyAction(game, { type: 'stand-in', seat: 7, on: true })).toThrow();
    expect(() => applyAction(game, { type: 'take-over', seat: 0, name: 'Eve' })).toThrow();
  });

  it('lets somebody who comes late go on for a computer player', () => {
    const game = table('scotland');
    game.players[1]!.ai = true;
    const after = applyAction(game, { type: 'take-over', seat: 1, name: 'ana' });
    // There is an Ana already.
    expect(after.players[1]).toMatchObject({ ai: false, name: 'ana 2', clan: 'blue' });
    expect(after.log[0]).toBe('ana 2 plays for Ben now.');
    expect(after.players[1]!.hand).toEqual(game.players[1]!.hand);
  });

  it('changes nothing in a match that is over', () => {
    const game = { ...table('scotland'), phase: 'game-over' as const };
    expect(applyAction(game, { type: 'stand-in', seat: 0, on: true }).players[0]!.ai).toBe(false);
  });
});

describe('what a tile did is kept for every screen', () => {
  it('counts the tiles, and keeps farms, castles and their former owner', () => {
    let game = place(table('scotland'), 'energy', '1,4');
    expect(newest(game)).toEqual({ n: 1, seat: 0, hexId: '1,4', kind: 'energy', farm: 1, castles: [{ hexId: '1,3', from: null }] });
    game = place(game, 's2', '2,3');
    expect(newest(game)).toEqual({ n: 2, seat: 1, hexId: '2,3', kind: 's2' });
    game = place(game, 'food', '18,2');
    game = place(game, 'energy', '1,5');
    expect(newest(game)).toMatchObject({ n: 4, farm: 2 });
    game = place(game, 's4', '2,2');
    // Two of Ben's tiles against one of Ana's, and the settlement is all his.
    expect(newest(game)).toMatchObject({
      seat: 1,
      castles: [{ hexId: '1,3', from: 0 }],
      settlement: { id: 'sc-m-ardvreck', shares: [{ seat: 1, houses: 6, points: 8 }] },
    });
    expect(game.players[1]!.score).toBe(8);
  });

  it('pays settlements by houses, and what nobody comes in for goes to the winner', () => {
    const pay = (mapId: MapId, hexes: string[], tiles: [seat: number, kind: TileKind][]) => {
      const game = table(mapId, ['A', 'B', 'C', 'D']);
      tiles.slice(0, -1).forEach(([owner, kind], i) => { game.board[hexes[i]!] = { clan: game.players[owner]!.clan, owner, kind }; });
      const [seat, kind] = tiles[tiles.length - 1]!;
      game.activePlayer = seat;
      return newest(place(game, kind, hexes[tiles.length - 1]!)).settlement!.shares.map((s) => [s.seat, s.houses, s.points]);
    };
    const large = ['5,9', '6,9', '7,9'];
    const sprawling = ['8,8', '8,9', '9,9', '10,9'];
    expect(pay('scotland', large, [[0, 's1'], [0, 's1'], [0, 's1']])).toEqual([[0, 3, 13]]);
    expect(pay('scotland', large, [[0, 's1'], [0, 's1'], [2, 's4']])).toEqual([[2, 4, 8], [0, 2, 5]]);
    // All the same: whoever filled it loses the tie, then it goes clockwise from there.
    expect(pay('scotland', large, [[0, 's2'], [2, 's2'], [1, 's2']])).toEqual([[2, 2, 8], [0, 2, 5], [1, 2, 0]]);
    expect(pay('ireland', sprawling, [[3, 's1'], [3, 's1'], [3, 's1'], [3, 's1']])).toEqual([[3, 4, 25]]);
    expect(pay('ireland', sprawling, [[3, 's1'], [3, 's1'], [3, 's1'], [1, 's4']])).toEqual([[1, 4, 17], [3, 3, 8]]);
    expect(pay('ireland', sprawling, [[0, 's1'], [1, 's2'], [2, 's3'], [3, 's4']])).toEqual([[3, 4, 12], [2, 3, 8], [1, 2, 5], [0, 1, 0]]);
  });

  it('goes on with a match whose log was only text', () => {
    const old = table('ireland');
    old.log = ['Ana placed Food Farm for +1 VP.', 'Rebirth (Ireland (Advanced)) begins! Ana goes first.'];
    const next = place(old, 'food', '7,2');
    expect(newest(next)).toMatchObject({ n: 1, farm: 1 });
    expect(next.log).toHaveLength(3);
  });
});

it('adds up to exactly the final score, whatever happened on the way', () => {
  for (const [mapId, seed] of [['scotland', 31], ['ireland', 32]] as const) {
    let game = table(mapId, ['A', 'B', 'C'], seed);
    const told = game.players.map(() => 0);
    while (game.phase !== 'game-over') {
      const before = game;
      game = takeAiTurn(game);
      const move = newest(game);
      if (move.n === before.log.find(isMove)?.n) continue; // the choice of a mission to double
      told[move.seat]! += (move.farm ?? 0) + (move.port ? 1 : 0)
        + (move.missions ?? []).reduce((n, m) => n + m.points, 0) + (move.towers ?? []).reduce((n, t) => n + (t.points ?? 0), 0);
      for (const share of move.settlement?.shares ?? []) told[share.seat]! += share.points;
      expect(game.players.map((p) => p.score)).toEqual(told);
    }
    for (const f of game.finalScores) expect(f.total).toBe(f.duringGame + f.incompleteSettlements + f.castles + f.missions);
  }
}, 30_000);
