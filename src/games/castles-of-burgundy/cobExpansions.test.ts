import { describe, expect, it } from 'vitest';
import {
  buyBlackMarketTile,
  buyWorkers,
  chooseShieldPlayer,
  chooseStartCastle,
  computeFinalScoring,
  createCobGame,
  endPlayerTurn,
  getLegalPlacementHexes,
  getShieldWorkerCost,
  hasKnowledge,
  resolveCrane,
  resolveGeese,
  resolveShieldTribute,
  resolveShipChooseColor,
  resolveShipChooseDepot,
  resolveStorageTrim,
  runCobAiStep,
  takeShield,
  useDiePlaceTile,
  useDieSellGoods,
  useDieTakeTile,
  useDieTakeWorkers,
} from './cobEngine';
import { createSupplyBags } from './data';
import { CobExpansions, CobGameState, HexTile, ShieldKind } from './types';

const ALL: CobExpansions = { bonusTiles: true, whiteCastles: true, inns: true, shields: true };
const A = 'cob_p_1';
const B = 'cob_p_2';

function game(expansions: CobExpansions = ALL, estateId = 'estate_1', count = 2, seed = 7): CobGameState {
  return createCobGame({
    players: Array.from({ length: count }, (_, i) => ({ name: `P${i + 1}`, estateId })),
    expansions,
    seed,
  });
}

/** Places a stored tile at no die cost beyond the die itself. */
function place(state: CobGameState, tile: Omit<HexTile, 'id'>, hexId: string, die = 0): CobGameState {
  const s = structuredClone(state);
  const p = s.players[0];
  p.workers += 20;
  p.storage[0] = { id: `t_${hexId}`, ...tile };
  p.dice[die].used = false;
  const out = useDiePlaceTile(s, A, p.dice[die].id, 0, hexId);
  expect(out.players[0].estateTiles[hexId]).toBeDefined();
  return out;
}

function giveShield(state: CobGameState, kind: ShieldKind, playerIdx = 0, hexId = '0,0') {
  state.players[playerIdx].shields = { ...state.players[playerIdx].shields, [hexId]: { id: `s${kind}`, kind } };
}

describe('Castles of Burgundy expansions', () => {
  it('leaves the base game untouched when no expansion is chosen', () => {
    const base = createSupplyBags(() => 0.3);
    expect(base.blackTileBag).toHaveLength(36);
    expect(base.tileBags.building).toHaveLength(40);
    const state = game({});
    expect(state.innStack).toBeUndefined();
    expect(state.depots[1].shields).toBeUndefined();
    const full = createSupplyBags(() => 0.3, ALL);
    expect(full.blackTileBag).toHaveLength(40); // Crane, Geese and 2 White Castles
    expect(full.tileBags.building).toHaveLength(46);
    expect(full.tileBags.knowledge).toHaveLength(23); // #27, #28, #29
  });

  it('a White Castle grants one action with the white die, adjustable by Workers', () => {
    let s = place(game(), { category: 'building', buildingType: 'white_castle' }, '0,-1');
    expect(s.pending?.type).toBe('white_die_action');
    s.whiteDie = 3;
    const workers = s.players[0].workers;
    const tile = s.depots[5].tiles[0];
    s = useDieTakeTile(s, A, 'white_die', 5, tile.id);
    expect(s.players[0].storage.some((t) => t?.id === tile.id)).toBe(true);
    expect(s.players[0].workers).toBe(workers - 2);
    expect(s.pending).toBeNull();
    expect(s.whiteDie).toBe(3);
  });

  it('Inns stack up, fit any space once per region, and enlarge the region', () => {
    let s = game();
    expect(s.innStack).toHaveLength(1);
    s.players[0].silverlings = 2;
    s = buyBlackMarketTile(s, A, 'inn', s.innStack![0].id);
    expect(s.innStack).toHaveLength(0);
    expect(s.players[0].storage[0]?.category).toBe('inn');
    expect(s.players[0].boughtBlackMarketThisTurn).toBe(true);

    // Estate 1: (-2,0) is a lone Castle space. An Inn makes it size 2 = 3 VP, plus 10 in Phase A.
    s.players[0].estateTiles['-1,0'] = { id: 'x', category: 'animal', animalType: 'cow', animalCount: 2 };
    const before = s.players[0].vp;
    s = place(s, { category: 'inn' }, '-2,0');
    expect(s.players[0].vp - before).toBe(13);
    expect(s.pending).toBeNull();

    // The same region never takes a second Inn
    const p = s.players[0];
    p.estateTiles['0,-1'] = { id: 'inn2', category: 'inn' };
    const legal = getLegalPlacementHexes(p, { id: 'inn3', category: 'inn' }).map((m) => m.hex);
    const innRegions = new Set(['0,-1', '-2,0']);
    expect(legal.length).toBeGreaterThan(0);
    expect(legal.every((h) => !innRegions.has(h.id))).toBe(true);
    expect(legal.some((h) => h.id === '1,-1')).toBe(false); // same city as (0,-1)
  });

  it('the Crane uses any building effect and counts as one building at game end', () => {
    let s = place(game(), { category: 'building', buildingType: 'crane' }, '0,-1');
    const silver = s.players[0].silverlings;
    s = resolveCrane(s, A, 'bank');
    expect(s.players[0].silverlings).toBe(silver + 2);
    s.players[0].estateTiles['1,0'] = { id: 'k', category: 'knowledge', knowledgeId: 16 };
    s.players[0].estateTiles['2,-1'] = { id: 'k2', category: 'knowledge', knowledgeId: 17 };
    // +4 once, not once per scoring tile
    expect(computeFinalScoring(s)[0].knowledgeVp).toBe(4);
  });

  it('Geese score with one other species now and with every later animal (rulebook example)', () => {
    let s = game(ALL, 'estate_3');
    const p = s.players[0];
    // A pasture with a 2 and a 3 cow tile and a pig tile, joined to the start Castle by a building
    p.estateTiles['0,-1'] = { id: 'b', category: 'building', buildingType: 'bank' };
    p.estateTiles['0,-2'] = { id: 'c2', category: 'animal', animalType: 'cow', animalCount: 2 };
    p.estateTiles['0,-3'] = { id: 'c3', category: 'animal', animalType: 'cow', animalCount: 3 };
    s = place(s, { category: 'animal', animalType: 'goose', animalCount: 2 }, '1,-2');
    expect(s.pending?.type).toBe('geese_choose');
    s = resolveGeese(s, A, 'cow');
    expect(s.players[0].vp).toBe(7);
    s = place(s, { category: 'animal', animalType: 'pig', animalCount: 4 }, '1,-3', 1);
    expect(s.players[0].vp).toBe(13);
  });

  it('Bridge #27 wins stack ties and #28 sells 2 Workers for 1 Silverling', () => {
    let s = game();
    s.players[1].estateTiles['1,0'] = { id: 'k', category: 'knowledge', knowledgeId: 27 };
    s.players[0].estateTiles['1,0'] = { id: 'k', category: 'knowledge', knowledgeId: 28 };
    const { workers, silverlings } = s.players[0];
    s = buyWorkers(s, A);
    expect(s.players[0]).toMatchObject({ workers: workers + 2, silverlings: silverlings - 1 });
    for (const id of [A, B]) {
      s.players.forEach((p) => p.dice.forEach((d) => (d.used = true)));
      s = endPlayerTurn(s, id);
    }
    expect(s.turnOrder[0]).toBe(B);
  });

  it('lays out Shields by player count and charges Workers to make a double', () => {
    const count = (n: number) => ([1, 2, 3, 4, 5, 6] as const).map((d) => game(ALL, 'estate_1', n).depots[d].shields!.length);
    expect(count(2)).toEqual([1, 1, 1, 1, 1, 1]);
    expect(count(3)).toEqual([1, 2, 1, 2, 1, 2]);
    expect(count(4)).toEqual([2, 2, 2, 2, 2, 2]);

    let s = game();
    s.players[0].dice[0].value = 3;
    s.players[0].dice[1].value = 5;
    s.players[0].workers = 2;
    s.depots[5].shields = [{ id: 'x', kind: 8 }];
    expect(getShieldWorkerCost(s, A, 5)).toBe(2);
    expect(takeShield(s, A, 5, 'x', '1,0')).toBe(s); // not a Castle tile
    s = takeShield(s, A, 5, 'x', '0,0');
    expect(s.players[0].shields!['0,0'].kind).toBe(8);
    expect(s.players[0].workers).toBe(0);
    expect(s.players[0].dice.every((d) => d.used)).toBe(true);
    expect(s.depots[5].shields).toHaveLength(0);
  });

  it('collects tribute before Mines pay, and lets Shield 3 pay with Workers', () => {
    const ending = () => {
      const s = game();
      s.roundInPhase = 5;
      s.currentTurnIndex = 1;
      s.players.forEach((p) => p.dice.forEach((d) => (d.used = true)));
      const p = s.players[0];
      p.estateTiles['-1,0'] = { id: 'm', category: 'mine' };
      p.estateTiles['1,0'] = { id: 'c', category: 'castle' };
      p.silverlings = 0;
      p.workers = 2;
      giveShield(s, 8);
      giveShield(s, 3, 0, '1,0');
      return endPlayerTurn(s, B);
    };
    const s = ending();
    expect(s.pending).toEqual({ type: 'shield_tribute', playerId: A });
    expect(s.phaseIndex).toBe(0);
    expect(resolveShieldTribute(s, A, ['0,0', '1,0'], 0)).toBe(s); // no silver
    expect(resolveShieldTribute(s, A, ['0,0'], 1)).toBe(s); // Worker payment needs Shield 3 itself

    const paid = resolveShieldTribute(s, A, ['0,0', '1,0'], 2);
    expect(paid.phaseIndex).toBe(1);
    expect(paid.players[0]).toMatchObject({ workers: 0, silverlings: 2 }); // Mine doubled by Shield 8
    expect(paid.innStack).toHaveLength(2);

    const lost = resolveShieldTribute(s, A, [], 0);
    expect(Object.keys(lost.players[0].shields!)).toHaveLength(0);
    expect(lost.players[0].silverlings).toBe(1);
  });

  it('Shields 1, 5, 7 and 9 change pastures, shipping, bonus tiles and sales', () => {
    let s = game();
    giveShield(s, 1);
    s.players[0].estateTiles['2,-3'] = { id: 'far', category: 'animal', animalType: 'cow', animalCount: 4 };
    s = place(s, { category: 'animal', animalType: 'cow', animalCount: 2 }, '-1,0');
    expect(s.players[0].vp).toBe(6);

    let ship = game(ALL, 'estate_4');
    giveShield(ship, 5);
    ship.players[0].goodsStorage = [];
    for (const n of [1, 2, 3, 4, 5, 6] as const) ship.depots[n].goods = [];
    ship.depots[1].goods = [{ id: 'a', colorIndex: 4 }];
    ship.depots[3].goods = [{ id: 'b', colorIndex: 2 }];
    ship.depots[6].goods = [{ id: 'c', colorIndex: 2 }];
    ship = place(ship, { category: 'ship' }, '1,0');
    ship = resolveShipChooseDepot(ship, A, 1);
    expect(ship.pending?.type).toBe('ship_choose_color');
    ship = resolveShipChooseColor(ship, A, 2);
    expect(ship.players[0].goodsStorage).toEqual([{ colorIndex: 4, count: 1 }, { colorIndex: 2, count: 2 }]);
    expect(ship.pending).toBeNull();

    const sale = game();
    giveShield(sale, 9);
    const p = sale.players[0];
    p.goodsStorage = [{ colorIndex: p.dice[0].value, count: 3 }];
    const silver = p.silverlings;
    expect(useDieSellGoods(sale, A, p.dice[0].id, p.dice[0].value).players[0].silverlings).toBe(silver + 3);
  });

  it('Shield 2 shares Workers without echoing, and Shield 6 shares Knowledge old and new', () => {
    let s = game();
    giveShield(s, 2, 1);
    giveShield(s, 2, 0);
    const [w0, w1] = s.players.map((p) => p.workers);
    s = useDieTakeWorkers(s, A, s.players[0].dice[0].id);
    expect(s.players.map((p) => p.workers)).toEqual([w0 + 2, w1 + 2]);

    let copy = game();
    giveShield(copy, 6);
    copy.players[1].estateTiles['1,0'] = { id: 'k', category: 'knowledge', knowledgeId: 24 };
    copy = chooseShieldPlayer(copy, A, B);
    expect(hasKnowledge(copy.players[0], 24)).toBe(true);
    expect(chooseShieldPlayer(copy, A, B)).toBe(copy); // only once
    copy.players[0].estateTiles['-1,0'] = { id: 'g', category: 'animal', animalType: 'goose', animalCount: 2 };
    expect(computeFinalScoring(copy)[0]).toMatchObject({ knowledgeVp: 4, shieldVp: 12 });
    expect(hasKnowledge(copy.players[1], 8)).toBe(false);
  });

  it('Shield 4 stores any number of tiles, and losing it trims storage to 3', () => {
    let s = game();
    giveShield(s, 4);
    s.players[0].storage = [1, 2, 3].map((n) => ({ id: `m${n}`, category: 'mine' }));
    s.players[0].workers = 9;
    s = useDieTakeTile(s, A, s.players[0].dice[0].id, 1, s.depots[1].tiles[0].id);
    expect(s.pending).toBeNull();
    expect(s.players[0].storage).toHaveLength(4);

    s.players[0].dice.forEach((d) => {
      d.used = false;
      d.value = 2;
    });
    s.depots[2].shields = [{ id: 'new', kind: 7 }];
    s = takeShield(s, A, 2, 'new', '0,0');
    expect(s.pending?.type).toBe('storage_trim');
    s = resolveStorageTrim(s, A, 0);
    expect(s.players[0].storage).toHaveLength(3);
    expect(s.pending).toBeNull();
  });

  it('Border Posts: choose the start Castle, then score 2nd and 3rd connections', () => {
    let s = game({}, 'estate_11');
    expect(s.pending).toEqual({ type: 'choose_start_castle', playerId: A });
    expect(chooseStartCastle(s, A, '0,0')).toBe(s);
    s = chooseStartCastle(s, A, '0,-3');
    s = chooseStartCastle(s, B, '1,2');
    expect(s.pending).toBeNull();
    const fill = (ids: string[]) => ids.forEach((id) => (s.players[0].estateTiles[id] = { id, category: 'inn' }));
    fill(['-1,-2', '2,-2']);
    s.players[0].borderPostsConnected = 1;
    s = place(s, { category: 'knowledge', knowledgeId: 12 }, '3,-2');
    // Phase A pays 10; the connected count moves to 2
    expect(s.players[0].borderPostsConnected).toBe(2);
    expect(s.players[0].vp).toBe(10);
    s.players[0].estateTiles['-3,3'] = { id: 'm', category: 'mine' };
    s = place(s, { category: 'ship' }, '-2,3', 1);
    expect(s.players[0].vp).toBe(10 + 10 + 5);
    expect(s.borderBonusAvailable).toEqual({ large: false, small: true });
  });

  it('AI plays full games with every expansion at 2, 3 and 4 players', () => {
    let shieldsTaken = 0;
    for (const count of [2, 3, 4]) {
      for (const seed of [1, 2, 3, 4]) {
        let s = createCobGame({
          players: Array.from({ length: count }, (_, i) => ({
            name: `AI ${i}`,
            estateId: i === 0 ? 'estate_11' : `estate_${i}`,
            isAi: true,
          })),
          expansions: ALL,
          seed,
        });
        let steps = 0;
        while (!s.gameOver && steps < 4000) {
          const next = runCobAiStep(s);
          expect(next).not.toBe(s); // every step makes progress
          s = next;
          steps += 1;
        }
        expect(s.gameOver).toBe(true);
        expect(s.phaseIndex).toBe(4);
        for (const p of s.players) {
          expect(Math.min(p.workers, p.silverlings)).toBeGreaterThanOrEqual(0);
          shieldsTaken += Object.keys(p.shields ?? {}).length;
        }
        expect(JSON.parse(JSON.stringify(s)).finalScores).toEqual(s.finalScores);
      }
    }
    expect(shieldsTaken).toBeGreaterThan(0);
  });

  it('scores Knowledge #15 and #26 at their printed values', () => {
    const s = game();
    s.players[0].estateTiles['1,0'] = { id: 'k', category: 'knowledge', knowledgeId: 15 };
    s.players[0].estateTiles['2,-1'] = { id: 'k2', category: 'knowledge', knowledgeId: 26 };
    s.players[0].soldGoodsByColor = { 1: 4, 2: 1, 3: 0 };
    s.players[0].claimedBonusTiles = Array(2).fill(null) as typeof s.players[0]['claimedBonusTiles'];
    expect(computeFinalScoring(s)[0].knowledgeVp).toBe(2 * 2 + 2 * 3);
  });
});
