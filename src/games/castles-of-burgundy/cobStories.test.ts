import { describe, expect, it } from 'vitest';
import {
  createCobGame,
  endPlayerTurn,
  getLegalPlacementHexes,
  getLostBonus,
  getPlayer,
  getShipLoad,
  isComputersMove,
  isLastRound,
  resolveShipChooseDepot,
  resolveStorageReplace,
  runCobAiStep,
  setStandIn,
  skipCastleFreeAction,
  tileWords,
  useDiePlaceTile,
  useDieSellGoods,
  useDieTakeTile,
  useDieTakeWorkers,
} from './cobEngine';
import { ESTATE_LIST, getNeighborKeys } from './data';
import { finalRows, tieReason } from './finalRows';
import { isSameMoment, placeTile, toolsOf, waysTo, waysToPlace, wayWords } from './moves';
import { newestScore, newsFor, oldestScore, roundMoment, toldTo, turnText } from './turnWords';
import type { CobGameState, GoodsColor, HexTile } from './types';

const game = (names = ['Ana', 'Ben'], extra = {}): CobGameState =>
  createCobGame({ players: names.map((name) => ({ name, estateId: 'estate_1' })), seed: 7, ...extra });
const goods = (...colors: GoodsColor[]) => colors.map((colorIndex, i) => ({ id: `g${i}_${colorIndex}`, colorIndex }));
const A = 'cob_p_1';
const B = 'cob_p_2';

/** Puts a tile into the storage of the player whose turn it is, and finds a space and a die for it. */
function ready(s: CobGameState, tile: HexTile) {
  const p = getPlayer(s, A);
  p.storage = [tile, null, null];
  p.workers = 9;
  const { hexes } = ESTATE_LIST[0];
  const hex = hexes.find((h) => h.category === tile.category && !p.estateTiles[h.id])!;
  // A tile next to it, so that it can be reached.
  const next = hexes.find((h) => h.category !== tile.category && getNeighborKeys(hex.q, hex.r).includes(h.id))!;
  p.estateTiles[next.id] ??= { id: next.id, category: next.category };
  return { die: p.dice[0].id, hexId: hex.id };
}

describe('two people with the same name', () => {
  it('get two names', () => {
    expect(game(['Rose', 'rose', ' ']).players.map((p) => p.name)).toEqual(['Rose', 'rose 2', 'Player 3']);
  });
});

describe('a ship with more kinds of goods than room', () => {
  const landed = (stored: GoodsColor[], depot: GoodsColor[]) => {
    const s = game();
    getPlayer(s, A).goodsStorage = stored.map((colorIndex) => ({ colorIndex, count: 1 }));
    s.depots[3].goods = goods(...depot);
    s.pending = { type: 'ship_choose_depot', playerId: A, canTakeAdjacent: false };
    return s;
  };

  it('lets the player say which kinds to take, and leaves the rest', () => {
    const s = landed([1, 2], [2, 4, 4, 5]);
    expect(getShipLoad(getPlayer(s, A), s.depots[3].goods)).toEqual({ fits: [2, 4, 5], newKinds: [4, 5], room: 1 });
    expect(resolveShipChooseDepot(s, A, 3)).toBe(s);
    expect(resolveShipChooseDepot(s, A, 3, [4, 5])).toBe(s);
    expect(resolveShipChooseDepot(s, A, 3, [6])).toBe(s);
    const next = resolveShipChooseDepot(s, A, 3, [5]);
    expect(getPlayer(next, A).goodsStorage).toEqual([
      { colorIndex: 1, count: 1 }, { colorIndex: 2, count: 2 }, { colorIndex: 5, count: 1 },
    ]);
    expect(next.depots[3].goods.map((g) => g.colorIndex)).toEqual([4, 4]);
    expect(next.pending).toBeNull();
    expect(next.log[0].message).toBe('Ana took 1 grape and 1 linen from depot 3 with the ship and had no room for 2 wine.');
  });

  it('asks nothing when everything fits', () => {
    const next = resolveShipChooseDepot(landed([1], [4, 5]), A, 3);
    expect(getPlayer(next, A).goodsStorage.map((g) => g.colorIndex)).toEqual([1, 4, 5]);
  });

  it('does not land at a depot from which nothing fits', () => {
    const s = landed([1, 2, 3], [4, 5]);
    expect(resolveShipChooseDepot(s, A, 3)).toBe(s);
  });
});

describe('a bonus without any use', () => {
  it('is named before the tile is placed, and told after it', () => {
    const s = game();
    const { die, hexId } = ready(s, { id: 'w', category: 'building', buildingType: 'warehouse' });
    getPlayer(s, A).goodsStorage = [];
    expect(getLostBonus(s, A, 0, hexId)).toBe('You get nothing from the Warehouse now: no goods to sell.');
    const next = useDiePlaceTile(s, A, die, 0, hexId);
    expect(next.pending).toBeNull();
    expect(newsFor(next, A)).toContain('You got nothing from the Warehouse: no goods to sell.');
    // On a device that goes round, everybody has a name.
    expect(newsFor(next, A, true)).toContain('Ana got nothing from the Warehouse: no goods to sell.');
    getPlayer(s, A).goodsStorage = [{ colorIndex: 1, count: 1 }];
    expect(getLostBonus(s, A, 0, hexId)).toBeNull();
  });

  it('knows ships without goods, ships without room, and a City Hall with an empty storage', () => {
    const s = game();
    const ship = ready(s, { id: 's', category: 'ship' });
    for (const n of [1, 2, 3, 4, 5, 6] as const) s.depots[n].goods = [];
    expect(getLostBonus(s, A, 0, ship.hexId)).toContain('no goods in the depots');
    s.depots[2].goods = goods(6);
    getPlayer(s, A).goodsStorage = ([1, 2, 3] as const).map((colorIndex) => ({ colorIndex, count: 1 }));
    expect(getLostBonus(s, A, 0, ship.hexId)).toContain('no room');
    const next = useDiePlaceTile(s, A, ship.die, 0, ship.hexId);
    expect(next.pending).toBeNull();
    expect(getPlayer(next, A).shipTrackPos).toBe(1);

    const hall = ready(s, { id: 'c', category: 'building', buildingType: 'city_hall' });
    expect(getLostBonus(s, A, 0, hall.hexId)).toContain('City Hall');
    getPlayer(s, A).storage[1] = { id: 'x', category: 'building', buildingType: 'bank' };
    expect(getLostBonus(s, A, 0, hall.hexId)).toBeNull();
  });
});

describe('the computer plays for somebody who has left', () => {
  it('takes a seat over, goes on, and gives it back', () => {
    const s = game();
    expect(setStandIn(s, A, false)).toBe(s);
    const away = setStandIn(s, A, true);
    expect(away.players[0]).toMatchObject({ isAi: true, standIn: true });
    expect(isComputersMove(away)).toBe(true);
    expect(setStandIn(away, A, true)).toBe(away);
    expect(runCobAiStep(away)).not.toBe(away);
    const back = setStandIn(away, A, false);
    expect(back.players[0].isAi).toBe(false);
    expect(back.players[0].standIn).toBeUndefined();
    expect(isComputersMove(back)).toBe(false);
  });

  it('gives the seat to somebody else under a new name', () => {
    const next = setStandIn(game(), A, false, 'Ben');
    expect(next.players.map((p) => p.name)).toEqual(['Ben 2', 'Ben']);
    expect(next.log[0].message).toBe('Ben 2 plays for Ana now.');
  });

  it('can step in at any moment of a match', () => {
    // Two people whose taps are random, with the computer taking over and leaving again and again.
    for (const seed of [3, 11]) {
      let s = createCobGame({
        players: ['Ana', 'Ben', 'Cam'].map((name, i) => ({ name, estateId: ESTATE_LIST[i].id, isAi: i === 2 })), seed, totalPhases: 3,
      });
      let at = 0;
      for (let i = 0; i < 3000 && !s.gameOver; i++) {
        const id = s.pending?.playerId ?? s.turnOrder[s.currentTurnIndex];
        const p = getPlayer(s, id);
        let next: CobGameState;
        if (p.isAi) next = runCobAiStep(s);
        else if (++at % 4 === 0) next = setStandIn(s, id, true);
        else if (s.pending?.type === 'castle_free_action') next = skipCastleFreeAction(s, id);
        else if (s.pending) next = setStandIn(s, id, true);
        else {
          const die = p.dice.find((d) => !d.used);
          const tile = die && p.storage.findIndex((t) => t && getLegalPlacementHexes(p, t, die.value).length > 0);
          if (!die) next = endPlayerTurn(s, id);
          else if (tile !== undefined && tile >= 0) next = useDiePlaceTile(s, id, die.id, tile, getLegalPlacementHexes(p, p.storage[tile]!, die.value)[0].hex.id);
          else if (s.depots[die.value].tiles.length) next = useDieTakeTile(s, id, die.id, die.value, s.depots[die.value].tiles[0].id);
          else next = useDieTakeWorkers(s, id, die.id);
        }
        expect(next, `${s.pending?.type ?? 'turn'} of ${p.name}`).not.toBe(s);
        const standsIn = next.players.find((o) => o.standIn);
        s = standsIn && i % 3 === 0 ? setStandIn(next, standsIn.id, false) : next;
      }
      expect(s.gameOver).toBe(true);
      for (const p of s.players) {
        const score = s.finalScores!.find((f) => f.playerId === p.id)!;
        expect(finalRows(s).reduce((n, r) => n + (r.points[p.id] ?? 0), 0)).toBe(score.totalVp);
        expect(finalRows(s)[0].points[p.id]).toBe(0);
      }
    }
  });
});

describe('full storage', () => {
  it('tells what was taken and what was given up', () => {
    const s = game();
    s.pending = { type: 'storage_replace', playerId: A, incomingTile: { id: 'n', category: 'ship' }, sourceLabel: 'from depot 4' };
    getPlayer(s, A).storage = [{ id: 'a', category: 'mine' }, { id: 'b', category: 'castle' }, { id: 'c', category: 'mine' }];
    expect(resolveStorageReplace(s, A, 1).log[0]).toMatchObject({ message: 'Ana took a ship from depot 4 and gave up a castle.', did: 'take', by: A });
    expect(resolveStorageReplace(s, A, 'discard_new').log[0].message).toBe('Ana had no room for a ship and gave it up.');
  });
});

describe('where points come from', () => {
  it('lists every reason of one move, and the reasons add up', () => {
    const s = game();
    const p = getPlayer(s, A);
    // The pasture of the first estate is one space short, and so are all its animals.
    const cow: HexTile = { id: 'cow', category: 'animal', animalType: 'cow', animalCount: 4 };
    const estate = ESTATE_LIST[0];
    const pastures = estate.hexes.filter((h) => h.category === 'animal');
    const last = pastures[pastures.length - 1];
    pastures.slice(0, -1).forEach((h, i) => {
      p.estateTiles[h.id] = { id: `a${i}`, category: 'animal', animalType: h.regionId === last.regionId ? 'cow' : 'pig', animalCount: 2 };
      if (h.regionId !== last.regionId && !p.completedRegions.includes(h.regionId)) p.completedRegions.push(h.regionId);
    });
    const { die } = ready(s, cow);
    const before = { id: s.log[0].id, vp: p.vp };
    const next = useDiePlaceTile(s, A, die, 0, last.id);
    const story = newestScore(next, before.id)!;
    expect(story).toMatchObject({ by: A, tile: { id: 'cow' } });
    expect(story.parts).toHaveLength(3);
    expect(story.parts[2]).toEqual({ points: 5, why: 'The first to fill all pastures' });
    expect(story.total).toBe(getPlayer(next, A).vp - before.vp);
    expect(newestScore(next, next.log[0].id)).toBeNull();
    const from = getPlayer(next, A).pointsFrom!;
    expect((from.animals ?? 0) + (from.areas ?? 0) + (from.colors ?? 0)).toBe(story.total);
  });

  it('tells a sale with its goods', () => {
    const s = game(['Ana', 'Ben', 'Cam']);
    const p = getPlayer(s, A);
    p.workers = 9;
    p.goodsStorage = [{ colorIndex: 4, count: 3 }];
    const next = useDieSellGoods(s, A, p.dice[0].id, 4);
    expect(newestScore(next, s.log[0].id)).toMatchObject({ by: A, goods: 4, total: 9, parts: [{ points: 9, why: '3 wine sold, 3 points each' }] });
    expect(newsFor(next, B)[0]).toBe('Ana sold 3 wine for 9 points and 1 silver.');
  });

  it('explains a tie', () => {
    const s = game();
    const score = { color: '', inGameVp: 0, silverVp: 0, workerVp: 0, unsoldGoodsVp: 0, knowledgeVp: 0, knowledgeDetails: [], totalVp: 90 };
    s.finalScores = [{ ...score, playerId: A, name: 'Ana', emptyEstateHexes: 5 }, { ...score, playerId: B, name: 'Ben', emptyEstateHexes: 2 }];
    expect(tieReason(s)).toBe('Ben has just as many, but only 2 empty spaces instead of 5');
    s.finalScores[1].emptyEstateHexes = 5;
    expect(tieReason(s)).toContain('turn order');
    s.finalScores[1].totalVp = 80;
    expect(tieReason(s)).toBeUndefined();
  });

  it('queues fast follow-up scores in order without skipping the first', () => {
    const s = game(['Ana', 'Ben', 'Cam']);
    const before = s.log[0].id;
    const pA = getPlayer(s, A);
    pA.workers = 9;
    pA.goodsStorage = [{ colorIndex: 1, count: 1 }, { colorIndex: 2, count: 1 }];
    const after1 = useDieSellGoods(s, A, pA.dice[0].id, 1);
    const after2 = useDieSellGoods(after1, A, getPlayer(after1, A).dice[1].id, 2);
    const first = oldestScore(after2, before)!;
    expect(first).toMatchObject({ by: A, goods: 1, total: 3 });
    expect(first.lastId).toBe(after1.log[0].id);
    const second = oldestScore(after2, first.lastId)!;
    expect(second).toMatchObject({ by: A, goods: 2, total: 3 });
    expect(second.lastId).toBe(after2.log[0].id);
    expect(oldestScore(after2, second.lastId)).toBeNull();
  });
});

describe('the line that says what to do', () => {
  it('names every depot that is free', () => {
    const s = game(['Ana', 'Ben']);
    const p = getPlayer(s, A);
    const line = () => turnText(s, A, { atDepots: true });
    p.goodsStorage = [];
    p.dice.forEach((d, i) => { d.value = i ? 2 : 5; });
    p.workers = 0;
    s.depots[2].tiles = [];
    expect(line()).toBe('Your turn! Take from depot 5, or get 2 workers. You have no workers to change a die.');
    p.goodsStorage = [{ colorIndex: 5, count: 1 }];
    expect(line()).toBe('Your turn! Take from depot 5, sell goods or get 2 workers. You have no workers to change a die.');
    p.goodsStorage = [];
    p.estateTiles.x = { id: 'k12', category: 'knowledge', knowledgeId: 12 };
    expect(line()).toBe('Your turn! Take from depot 1, 3, 4, 5 or 6, or get 2 workers.');
    p.dice[0].used = true;
    expect(line()).toBe('One action left (2): Take from depot 1 or 3, or get 2 workers. You have no workers to change a die.');
    p.dice[1].value = 5;
    s.depots[4].tiles = s.depots[5].tiles = s.depots[6].tiles = [];
    expect(line()).toBe('One action left (5): Depot 5 is empty. Get 2 workers. You have no workers to change a die.');
    s.depots[1].tiles = s.depots[3].tiles = [];
    expect(line()).toBe('One action left (5): No tiles left in the depots. Get 2 workers.');
  });

  it('conjugates was to were and says when the computer stands in', () => {
    const s = game(['Ana', 'Ben']);
    expect(toldTo(s, { id: 'cob_log_9', phase: 'A', round: 1, category: 'score', by: A, message: 'Ana was the second to fill all pastures: 3 points.' }, A))
      .toBe('You were the second to fill all pastures: 3 points.');
    const away = setStandIn(s, A, true);
    expect(turnText(away, A)).toBe('The computer is playing for you.');
    away.pending = { type: 'ship_choose_depot', playerId: A, canTakeAdjacent: false };
    expect(turnText(away, A)).toBe('The computer is choosing goods for the ship for you.');
  });

  it('offers only what is possible now', () => {
    const s = game(['Ana', 'Ben', 'Cam']);
    const p = getPlayer(s, A);
    p.goodsStorage = [];
    expect(turnText(s, A)).toBe('Your turn! Two dice, two actions: take a tile or get 2 workers.');
    expect(turnText(s, A, { phone: true })).toBe('Your turn! Take a tile or get 2 workers.');
    p.dice.forEach((d, i) => { d.value = i ? 2 : 5; });
    p.workers = 1;
    expect(turnText(s, A, { atDepots: true })).toBe('Your turn! Take from depot 2 or 5, or get 2 workers. Each worker moves a die by 1.');
    p.storage[0] = { id: 'b', category: 'building', buildingType: 'bank' };
    p.workers = 9;
    p.goodsStorage = [{ colorIndex: 1, count: 1 }];
    expect(turnText(s, A)).toBe('Your turn! Two dice, two actions: take a tile, place a stored one, sell goods or get 2 workers.');
    expect(turnText(s, A, { phone: true })).toBe('Your turn! Take or place a tile, sell goods or get 2 workers.');
    expect(turnText(s, A, {}, true)).toMatch(/^Ana: Two dice/);
    p.dice[0].used = true;
    expect(turnText(s, A)).toContain(`One action left, with your ${p.dice[1].value}: `);
    p.dice[1].used = true;
    p.silverlings = 2;
    expect(turnText(s, A)).toContain('Black Market');
    p.silverlings = 1;
    expect(turnText(s, A)).toBe('All done. End your turn.');
    expect(turnText(s, B)).toBe('Ana is playing. You are next.');
    expect(turnText(s, 'cob_p_3')).toBe('Ana is playing. Then Ben, then you.');
    expect(turnText(s, null)).toBe('Ana is playing.');
  });

  it('names the picked tile, its price and what gets lost', () => {
    const s = game();
    const tile: HexTile = { id: 't', category: 'animal', animalType: 'sheep', animalCount: 3 };
    getPlayer(s, A).dice.forEach((d, i) => { d.value = i ? 2 : 5; });
    expect(turnText(s, A, { tile, spaces: 2 })).toBe('Choose a glowing space for 3 sheep.');
    expect(turnText(s, A, { tile, spaces: 0 })).toBe('Your 5 or 2 finds no space for 3 sheep next to your tiles. They wait in your storage.');
    expect(turnText(s, A, { tile, spaces: 2, marked: { workers: 1, lost: null } })).toBe('Place 3 sheep here? It costs 1 worker.');
  });

  it('says who is choosing, and what', () => {
    const s = game();
    s.pending = { type: 'building_take_tile', playerId: A, buildingType: 'church', allowedCategories: ['mine', 'knowledge', 'castle'] };
    expect(turnText(s, B)).toBe('Ana is choosing a tile for the Church. You are next.');
    expect(turnText(s, A)).toMatch(/^Church! Take any castle/);
  });
});

describe('the ways to do something', () => {
  const dice = (a: number, b: number) => {
    const s = game();
    getPlayer(s, A).dice.forEach((d, i) => { d.value = (i ? b : a) as GoodsColor; });
    getPlayer(s, A).workers = 1;
    return s;
  };

  it('come from both dice, the cheapest first', () => {
    const s = dice(5, 2);
    expect(waysTo(s, getPlayer(s, A), 3, 'depot').map(wayWords)).toEqual(['with your 2 and 1 worker', 'with your 5 and 2 workers']);
    expect(waysTo(s, getPlayer(s, A), 6, 'depot')[0]).toMatchObject({ tool: { value: 5 }, workers: 1 });
    expect(toolsOf(dice(4, 4))).toHaveLength(1);
  });

  it('name every space for a tile and what it costs, and place it', () => {
    const s = dice(5, 2);
    const tile: HexTile = { id: 's', category: 'ship' };
    ready(s, tile);
    getPlayer(s, A).workers = 1;
    const spaces = waysToPlace(s, getPlayer(s, A), tile);
    expect(Object.keys(spaces).length).toBeGreaterThan(0);
    for (const [hexId, ways] of Object.entries(spaces)) {
      for (const way of ways) {
        const next = placeTile(s, A, way, 0, hexId);
        expect(getPlayer(next, A).estateTiles[hexId]).toEqual(tile);
        expect(getPlayer(next, A).workers).toBe(1 - way.workers);
      }
    }
  });

  it('are free with a castle, and use the white die with a White Castle', () => {
    const s = dice(5, 2);
    s.pending = { type: 'castle_free_action', playerId: A };
    expect(waysTo(s, getPlayer(s, A), 3, 'depot').map(wayWords)).toEqual(['for free']);
    s.pending = { type: 'white_die_action', playerId: A };
    s.whiteDie = 4;
    expect(waysTo(s, getPlayer(s, A), 3, 'depot').map(wayWords)).toEqual(['with the white 4 and 1 worker']);
    s.pending = { type: 'building_warehouse_sell', playerId: A };
    expect(toolsOf(s)).toEqual([]);
  });

  it('are only kept for the moment they were meant for', () => {
    const s = dice(5, 2);
    expect(isSameMoment(s, structuredClone(s))).toBe(true);
    expect(isSameMoment(s, useDieTakeWorkers(s, A, getPlayer(s, A).dice[0].id))).toBe(false);
    expect(isSameMoment(s, setStandIn(s, A, true))).toBe(false);
  });
});

describe('the news since the own last move', () => {
  it('is what the others did, and what came by itself', () => {
    let s = game();
    for (const { id } of [...s.players[0].dice]) s = useDieTakeWorkers(s, A, id);
    s = endPlayerTurn(s, A);
    expect(newsFor(s, A)).toEqual([]);
    s = useDieTakeWorkers(s, B, s.players[1].dice[0].id);
    expect(newsFor(s, A)).toEqual(['Ben took 2 workers.']);
    expect(newsFor(s, B)).toEqual([]);
  });

  it('announces a new phase and the last round', () => {
    const s = game();
    expect(roundMoment(s).title).toBe('Phase A begins');
    s.phaseIndex = 4;
    s.roundInPhase = 5;
    expect(isLastRound(s)).toBe(true);
    expect(roundMoment(s).title).toBe('Last round of the game!');
  });
});

describe('words for a tile', () => {
  it('fit into a sentence', () => {
    expect(tileWords({ id: '1', category: 'knowledge', knowledgeId: 27 })).toBe('the yellow tile Bridge');
    expect(tileWords({ id: '2', category: 'inn' })).toBe('an inn');
    expect(tileWords({ id: '3', category: 'building', buildingType: 'city_hall' })).toBe('a City Hall');
  });
});
