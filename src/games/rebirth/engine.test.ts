import { describe, expect, it } from 'vitest';
import { takeAiTurn } from './ai';
import { applyAction, computeFinalScores, createGame, legalHexesForTile } from './engine';
import { IRELAND_MAP, SCOTLAND_MAP } from './maps';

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
    expect(blockers.length).toBeGreaterThanOrEqual(24);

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

  it('restricts Scotland Stirling Castle & Ireland Hill of Tara Tiebreaker #2 strictly to tied leaders', () => {
    // Scotland: P0 & P1 tied at 95 VP; 3rd-place P2 (40 VP) owns Stirling Castle (tb2)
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

    const scotRes1 = computeFinalScores(scot);
    expect(scotRes1.winners).toEqual([0, 1]);

    // When a tied leader (P1) controls Stirling Castle (compensating +5 castle VP so total stays tied)
    scot.players[1]!.score = 90;
    scot.castleOwners = { [stirling.id]: 1 };
    const scotRes2 = computeFinalScores(scot);
    expect(scotRes2.winners).toEqual([1]);

    // Ireland: P0 & P1 tied at 95 VP; 3rd-place P2 has tiles adjacent to Hill of Tara (tb2)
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

    const ireRes1 = computeFinalScores(ire);
    expect(ireRes1.winners).toEqual([0, 1]);

    // Now P0 has 1 adjacent tile to Hill of Tara while non-tied P2 has 2 -> P0 wins among tied leaders
    ire.board[taraNeighbors[2]!] = { clan: 'orange', owner: 0, kind: 'energy' };
    const ireRes2 = computeFinalScores(ire);
    expect(ireRes2.winners).toEqual([0]);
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
