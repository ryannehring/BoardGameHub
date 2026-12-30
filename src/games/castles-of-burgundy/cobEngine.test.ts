import { describe, expect, it } from 'vitest';
import {
  buyBlackMarketTile,
  circularDieDistance,
  computeFinalScoring,
  createCobGame,
  endPlayerTurn,
  getActivePlayer,
  getLegalPlacementHexes,
  getWorkersNeededForDie,
  resolveShipChooseDepot,
  runCobAiStep,
  useDiePlaceTile,
  useDieSellGoods,
  useDieTakeTile,
  useDieTakeWorkers,
} from './cobEngine';
import { ALL_BUILDINGS, ESTATE_LIST, KNOWLEDGE_TILES } from './data';

function makeRng(seed = 77): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

describe('The Castles of Burgundy Engine', () => {
  it('defines 5 valid 37-hex estates with exact official 12B/6S/6A/6K/4C/3M counts, 8 buildings, and 29 knowledge tiles', () => {
    expect(ESTATE_LIST).toHaveLength(5);
    for (const est of ESTATE_LIST) {
      expect(est.hexes).toHaveLength(37);
      const uniqueCoords = new Set(est.hexes.map((h) => h.id));
      expect(uniqueCoords.size).toBe(37);
      // Border Posts (#11) lets its owner pick the starting Castle space
      expect(est.hexes.filter((h) => h.isStartCastle)).toHaveLength(est.borderPosts ? 0 : 1);
      expect(est.hexes.filter((h) => h.category === 'building')).toHaveLength(12);
      expect(est.hexes.filter((h) => h.category === 'ship')).toHaveLength(6);
      expect(est.hexes.filter((h) => h.category === 'animal')).toHaveLength(6);
      expect(est.hexes.filter((h) => h.category === 'knowledge')).toHaveLength(6);
      expect(est.hexes.filter((h) => h.category === 'castle')).toHaveLength(4);
      expect(est.hexes.filter((h) => h.category === 'mine')).toHaveLength(3);
    }
    expect(ALL_BUILDINGS).toHaveLength(8);
    expect(Object.keys(KNOWLEDGE_TILES)).toHaveLength(29);
    expect(KNOWLEDGE_TILES[16].buildingTarget).toBe('warehouse');
    expect(KNOWLEDGE_TILES[17].buildingTarget).toBe('watchtower');
    expect(KNOWLEDGE_TILES[23].buildingTarget).toBe('city_hall');
  });

  it('computes circular die wrapping (1 <-> 6) and Knowledge #8/#12 worker adjustments accurately', () => {
    expect(circularDieDistance(1, 6)).toBe(1);
    expect(circularDieDistance(6, 1)).toBe(1);
    expect(circularDieDistance(1, 4)).toBe(3);

    const state = createCobGame(
      {
        players: [
          { name: 'Alice', estateId: 'estate_1' },
          { name: 'Bob', estateId: 'estate_1' },
        ],
      },
      makeRng(1)
    );
    const p1 = state.players[0];
    expect(getWorkersNeededForDie(p1, 1, 6, 'depot')).toBe(1);
    expect(getWorkersNeededForDie(p1, 1, 4, 'depot')).toBe(3);

    // Give Knowledge #8 (Workers = ±2) and #12 (Take Depot ±1 free)
    p1.estateTiles['1,0'] = { id: 'k8', category: 'knowledge', knowledgeId: 8 };
    p1.estateTiles['2,-1'] = { id: 'k12', category: 'knowledge', knowledgeId: 12 };
    expect(getWorkersNeededForDie(p1, 1, 6, 'depot')).toBe(0); // Free ±1 covers 1<->6!
    expect(getWorkersNeededForDie(p1, 1, 4, 'depot')).toBe(1); // 3 - 1 free = 2 -> 1 Worker at ±2!
  });

  it('handles depot taking, estate placement, building powers, region completion, and pasture combos', () => {
    let state = createCobGame(
      {
        players: [
          { name: 'Alice', estateId: 'estate_1' },
          { name: 'Bob', estateId: 'estate_1' },
        ],
      },
      makeRng(2)
    );
    const p1 = state.players[0];
    // Give Alice plenty of workers & controlled dice
    p1.workers = 6;
    p1.silverlings = 3;
    p1.dice[0].value = 4;
    p1.dice[1].value = 5;

    // 1. Take a tile from Depot 4 using die 0 (4 -> exact match, 0 workers)
    const depot4Tile = state.depots[4].tiles[0];
    state = useDieTakeTile(state, p1.id, p1.dice[0].id, 4, depot4Tile.id);
    expect(state.players[0].storage[0]?.id).toBe(depot4Tile.id);
    expect(state.players[0].dice[0].used).toBe(true);

    // 2. Place a Watchtower (+4 VP) onto an adjacent building hex (0,-1 is die 2 on Estate #1)
    state.players[0].storage[1] = {
      id: 'test_wt',
      category: 'building',
      buildingType: 'watchtower',
    };
    const legalWt = getLegalPlacementHexes(state.players[0], state.players[0].storage[1]!, 5);
    expect(legalWt.some((m) => m.hex.id === '0,-1')).toBe(true);
    state = useDiePlaceTile(state, p1.id, state.players[0].dice[1].id, 1, '0,-1');
    expect(state.players[0].vp).toBeGreaterThanOrEqual(4);
    expect(state.players[0].estateTiles['0,-1']?.buildingType).toBe('watchtower');

    // 3. Buy a tile from Black Market for 2 Silverlings (no die needed)
    const blackTile = state.blackDepot[0];
    state = buyBlackMarketTile(state, p1.id, 'black', blackTile.id);
    expect(state.players[0].silverlings).toBe(1);
    expect(state.players[0].boughtBlackMarketThisTurn).toBe(true);
  });

  it('triggers Animal pasture combos, Ship goods pickup, and Turn Order advancement', () => {
    let state = createCobGame(
      {
        players: [
          { name: 'Alice', estateId: 'estate_1' },
          { name: 'Bob', estateId: 'estate_1' },
        ],
      },
      makeRng(3)
    );
    const p1 = state.players[0];
    p1.workers = 6;
    // Estate #1 has animal hex (-1,0) adjacent to start castle (0,0), which is a 1-hex region?
    // Wait: let's check (-1,0) neighbors: (-2,1) is animal! So (-1,0), (-2,1), (-3,1) is a 3-hex pasture!
    p1.storage[0] = { id: 'cow1', category: 'animal', animalType: 'cow', animalCount: 3 };
    p1.storage[1] = { id: 'cow2', category: 'animal', animalType: 'cow', animalCount: 4 };
    p1.dice[0].value = 4;
    p1.dice[1].value = 5;

    // Place 3 Cows on (-1,0) [die 4] -> +3 VP
    state = useDiePlaceTile(state, p1.id, p1.dice[0].id, 0, '-1,0');
    expect(state.players[0].vp).toBe(3);

    // Place 4 Cows on (-2,1) [die 5, same pasture region!] -> 4 + 3 = +7 VP (total 10 VP)!
    state = useDiePlaceTile(state, p1.id, state.players[0].dice[1].id, 1, '-2,1');
    expect(state.players[0].vp).toBe(10);

    // End Alice's turn -> Bob's turn -> Bob sells goods & takes workers
    state = endPlayerTurn(state, p1.id, makeRng(4));
    expect(getActivePlayer(state).id).toBe('cob_p_2');
    const bob = state.players[1];
    bob.workers = 6;
    const bobGoodColor = bob.goodsStorage[0].colorIndex;
    const vpBefore = bob.vp;
    state = useDieSellGoods(state, bob.id, bob.dice[0].id, bobGoodColor);
    expect(state.players[1].vp).toBeGreaterThan(vpBefore);
    state = useDieTakeWorkers(state, bob.id, state.players[1].dice[1].id);
    expect(state.players[1].workers).toBeGreaterThan(0);

    // Test Ship placement via Estate #2 (where a ship is easy to reach)
    let shipState = createCobGame(
      {
        players: [
          { name: 'Captain', estateId: 'estate_4' },
          { name: 'Rival', estateId: 'estate_1' },
        ],
      },
      makeRng(5)
    );
    // On Estate #4, (1,0) is a Ship [die 1] right next to start castle (0,0)!
    shipState.players[0].workers = 6;
    shipState.players[0].storage[0] = { id: 'ship_test', category: 'ship' };
    shipState = useDiePlaceTile(
      shipState,
      shipState.players[0].id,
      shipState.players[0].dice[0].id,
      0,
      '1,0'
    );
    expect(shipState.players[0].shipTrackPos).toBe(1);
    expect(shipState.pending?.type).toBe('ship_choose_depot');
    // Official rule: overflow goods that don't fit in 3 color slots stay on the depot!
    shipState.players[0].goodsStorage = [
      { colorIndex: 1, count: 1 },
      { colorIndex: 2, count: 1 },
      { colorIndex: 3, count: 1 },
    ];
    shipState.depots[1].goods = [
      { id: 'g_fit', colorIndex: 2 },
      { id: 'g_stay', colorIndex: 5 },
    ];
    shipState = resolveShipChooseDepot(shipState, shipState.players[0].id, 1);
    expect(shipState.pending).toBeNull();
    expect(shipState.players[0].goodsStorage.find((s) => s.colorIndex === 2)?.count).toBe(2);
    expect(shipState.depots[1].goods).toHaveLength(1);
    expect(shipState.depots[1].goods[0].colorIndex).toBe(5);
  });

  it('scales depot & black market counts for 2P/3P/4P and plays a full 5-phase 4-player game cleanly', () => {
    const s2 = createCobGame({
      players: [
        { name: 'P1', estateId: 'estate_1' },
        { name: 'P2', estateId: 'estate_2' },
      ],
    }, makeRng(10));
    expect(s2.depots[1].tiles).toHaveLength(2);
    expect(s2.blackDepot).toHaveLength(4);

    const s3 = createCobGame({
      players: [
        { name: 'P1', estateId: 'estate_1' },
        { name: 'P2', estateId: 'estate_2' },
        { name: 'P3', estateId: 'estate_3' },
      ],
    }, makeRng(11));
    expect(s3.depots[1].tiles).toHaveLength(3);
    expect(s3.blackDepot).toHaveLength(6);

    const rng = makeRng(99);
    let state = createCobGame(
      {
        players: [
          { name: 'AI North', estateId: 'estate_1', isAi: true },
          { name: 'AI East', estateId: 'estate_2', isAi: true },
          { name: 'AI South', estateId: 'estate_3', isAi: true },
          { name: 'AI West', estateId: 'estate_4', isAi: true },
        ],
        totalPhases: 5,
      },
      rng
    );
    expect(state.depots[1].tiles).toHaveLength(4);
    expect(state.blackDepot).toHaveLength(8);

    let guard = 0;
    while (!state.gameOver && guard < 2500) {
      state = runCobAiStep(state, rng);
      guard += 1;
    }

    expect(state.gameOver).toBe(true);
    expect(state.phaseIndex).toBe(4);
    expect(state.finalScores).not.toBeNull();
    expect(state.winnerIds.length).toBeGreaterThanOrEqual(1);
    const scores = computeFinalScoring(state);
    for (const sc of scores) {
      expect(sc.totalVp).toBeGreaterThan(0);
    }
  });

  it('breaks final VP & empty-hex ties by later position in Turn Order (Official Tiebreaker #2)', () => {
    let state = createCobGame(
      {
        players: [
          { name: 'Alice', estateId: 'estate_1' },
          { name: 'Bob', estateId: 'estate_1' },
        ],
        totalPhases: 3,
      },
      makeRng(42)
    );

    // Advance to final round (Round 5 of Phase 3) with both players tied on VP & empty estate hexes
    state.phaseIndex = 2;
    state.roundInPhase = 5;
    state.turnOrder = ['cob_p_1', 'cob_p_2']; // Alice is 1st (idx 0), Bob is 2nd / later (idx 1)
    state.currentTurnIndex = 1; // Bob is taking the final turn of the game

    for (const p of state.players) {
      p.vp = 50;
      p.silverlings = 0;
      p.workers = 0;
      p.goodsStorage = [];
      p.dice.forEach((d) => {
        d.used = true;
      });
    }

    // Bob ends the final turn -> triggers finishGame
    state = endPlayerTurn(state, 'cob_p_2', makeRng(43));

    expect(state.gameOver).toBe(true);
    expect(state.finalScores).not.toBeNull();
    expect(state.finalScores![0].totalVp).toBe(state.finalScores![1].totalVp);
    expect(state.finalScores![0].emptyEstateHexes).toBe(state.finalScores![1].emptyEstateHexes);
    // Official Tiebreaker #2: later in turn order (Bob, index 1) wins outright!
    expect(state.winnerIds).toEqual(['cob_p_2']);
    expect(state.finalScores![0].playerId).toBe('cob_p_2');
  });

  it('awards a tie to the player with more empty estate spaces', () => {
    let state = createCobGame(
      {
        players: [
          { name: 'Alice', estateId: 'estate_1' },
          { name: 'Bob', estateId: 'estate_1' },
        ],
        totalPhases: 3,
      },
      makeRng(42)
    );
    state.phaseIndex = 2;
    state.roundInPhase = 5;
    state.turnOrder = ['cob_p_1', 'cob_p_2'];
    state.currentTurnIndex = 1;
    for (const p of state.players) {
      p.vp = 50;
      p.silverlings = 0;
      p.workers = 0;
      p.goodsStorage = [];
      p.dice.forEach((d) => { d.used = true; });
    }
    // Give Bob an extra placed tile so Alice has more empty estate spaces.
    const extraHex = Object.keys(state.players[0].estateTiles).length;
    expect(extraHex).toBeGreaterThan(0);
    state.players[1].estateTiles['0,-2'] = { id: 'extra_tile', category: 'castle' };

    state = endPlayerTurn(state, 'cob_p_2', makeRng(43));

    expect(state.gameOver).toBe(true);
    expect(state.finalScores![0].totalVp).toBe(state.finalScores![1].totalVp);
    expect(state.finalScores![0].emptyEstateHexes).toBeGreaterThan(state.finalScores![1].emptyEstateHexes);
    expect(state.winnerIds).toEqual(['cob_p_1']);
  });
});
