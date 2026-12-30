import { describe, expect, it } from 'vitest';
import { buildOptions, wrongCard } from './buildOptions';
import { LINK_EDGES, LOCATION_BY_ID } from './data';
import {
  applyAction,
  createInitialState,
  getActingPlayer,
  getSellableOptions,
  saleChoices,
  whyNothingToSell,
} from './engine';
import { linkPlaces, priceSize } from './mapLayout';
import { beerText, earnsText, finalRows, incomeText, linksText, logText, newsFor, nowText, roundMoment, sceneText, tieText } from './tell';
import type { BrassState, BuiltTile, CardDef, IndustryType } from './types';

const people = (names: string[], aiFrom = names.length) =>
  names.map((name, i) => ({ id: `p${i + 1}`, name, ai: i >= aiFrom }));

const tile = (uid: string, ownerId: string, type: IndustryType, level: number, extra: Partial<BuiltTile> = {}): BuiltTile => ({
  uid, ownerId, type, level, cost: 12, vp: 5, tileDefId: `${type}-${level}`, flipped: false, resources: 0, linkVp: 1, incomeSteps: 4, beerToSell: 1, ...extra,
});

const seat = (state: BrassState, id: string) => state.players.find((p) => p.id === id)!;

const pass = (state: BrassState): BrassState => {
  const active = getActingPlayer(state);
  return applyAction(state, { type: 'pass', playerId: active.id, cardId: active.hand[0].id });
};

describe('engine extras for newcomers', () => {
  it('sets lastMove.stop for round, scene, and era change', () => {
    let state = createInitialState(people(['Rose', 'Max']), 41);
    const first = pass(state);
    expect(first.lastMove?.stop).toBeUndefined();
    const nextRound = pass(first);
    expect(nextRound.lastMove?.stop).toBe('round');

    nextRound.round = nextRound.maxRoundsPerEra;
    const afterEra = pass(pass(pass(pass(nextRound))));
    expect(afterEra.era).toBe('rail');
    expect(afterEra.lastMove?.stop).toBe('count');
  });

  it('merges equal merchant buyers, keeps wild barrels for later, and explains why nothing can be sold', () => {
    const state = createInitialState(people(['Rose', 'Max']), 42);
    const me = state.turnOrder[0];
    expect(whyNothingToSell(state, me)).toMatch(/no cotton mill, manufacturer or pottery/);

    state.boardTiles.stone[0] = tile('m1', me, 'cotton', 1);
    expect(whyNothingToSell(state, me)).toMatch(/needs a way to a merchant town/);

    state.links['e-warrington-stoke'] = { edgeId: 'e-warrington-stoke', ownerId: me, era: 'canal' };
    state.links['e-stoke-stone'] = { edgeId: 'e-stoke-stone', ownerId: me, era: 'canal' };
    state.merchants.warrington = [
      { slotIndex: 0, demand: 'cotton', beerAvailable: true },
      { slotIndex: 1, demand: 'wild', beerAvailable: true },
    ];
    state.boardTiles.stone[0]!.beerToSell = 2;
    expect(whyNothingToSell(state, me)).toMatch(/not enough beer/);

    state.boardTiles.stone[0]!.beerToSell = 1;
    const options = getSellableOptions(state, me);
    expect(options).toHaveLength(1);
    const choices = saleChoices(options[0], state);
    expect(choices).toHaveLength(1);
    expect(choices[0].merchantSlotIndex).toBe(0);
    expect(choices[0].beerSources).toEqual([{ kind: 'merchant', merchantId: 'warrington', merchantSlotIndex: 0 }]);

    // After that sale spends the cotton merchant barrel, the wild barrel remains for a second sale.
    const usedOnce = [{ locationId: 'stone', slotIndex: 0, ...choices[0] }];
    const second = saleChoices(options[0], state, usedOnce);
    expect(second).toHaveLength(1);
    expect(second[0].merchantSlotIndex).toBe(1);
    expect(saleChoices(options[0], state, [...usedOnce, { locationId: 'stone', slotIndex: 0, ...second[0] }])).toEqual([]);
  });

  it('develops using the chosen iron works source', () => {
    const state = createInitialState(people(['Rose', 'Max']), 43);
    const active = getActingPlayer(state);
    state.boardTiles.stoke[0] = tile('i1', active.id, 'iron', 1, { resources: 2, beerToSell: 0 });
    state.boardTiles.derby[0] = tile('i2', active.id, 'iron', 1, { resources: 2, beerToSell: 0 });
    const after = applyAction(state, {
      type: 'develop',
      playerId: active.id,
      cardId: active.hand[0].id,
      industries: ['cotton'],
      ironSources: [{ locationId: 'stoke', slotIndex: 0 }],
    });
    expect(after.boardTiles.stoke[0]?.resources).toBe(1);
    expect(after.boardTiles.derby[0]?.resources).toBe(2);
  });

  it('records every building sold in lastCutscene.sold', () => {
    const state = createInitialState(people(['Rose', 'Max']), 44);
    const active = getActingPlayer(state);
    state.boardTiles.stone[0] = tile('c1', active.id, 'cotton', 1, { vp: 5, incomeSteps: 5, beerToSell: 0 });
    state.boardTiles.dudley[0] = tile('m2', active.id, 'manufacturer', 1, { vp: 3, incomeSteps: 3, beerToSell: 0 });
    state.links['e-warrington-stoke'] = { edgeId: 'e-warrington-stoke', ownerId: active.id, era: 'canal' };
    state.links['e-stoke-stone'] = { edgeId: 'e-stoke-stone', ownerId: active.id, era: 'canal' };
    state.links['e-dudley-birmingham'] = { edgeId: 'e-dudley-birmingham', ownerId: active.id, era: 'canal' };
    state.links['e-birmingham-oxford'] = { edgeId: 'e-birmingham-oxford', ownerId: active.id, era: 'canal' };
    state.merchants.warrington = [{ slotIndex: 0, demand: 'cotton', beerAvailable: false }];
    state.merchants.oxford = [{ slotIndex: 0, demand: 'manufacturer', beerAvailable: false }];
    const after = applyAction(state, {
      type: 'sell',
      playerId: active.id,
      cardId: active.hand[0].id,
      sales: [
        { locationId: 'stone', slotIndex: 0, merchantId: 'warrington', merchantSlotIndex: 0, beerSources: [] },
        { locationId: 'dudley', slotIndex: 0, merchantId: 'oxford', merchantSlotIndex: 0, beerSources: [] },
      ],
    });
    expect(after.lastMove?.stop).toBe('scene');
    expect(after.lastCutscene?.sold).toEqual([
      { type: 'cotton', from: 'Stone', to: 'Warrington' },
      { type: 'manufacturer', from: 'Dudley', to: 'Oxford' },
    ]);
  });

  it('keeps by: computer off income and logs a single line when nobody gets income', () => {
    const state = createInitialState(people(['Rose', 'Max']), 45);
    const away = applyAction(state, { type: 'stand-in', playerId: state.turnOrder[0], on: true });
    const after = pass(pass(away));
    const roundLines = after.log.filter((e) => e.more);
    expect(roundLines.map((e) => e.text)).toEqual(['Nobody got any income.']);
    expect(roundLines[0].by).toBeUndefined();
    expect(logText(roundLines[0], after, state.turnOrder[0])).toBe('Nobody got any income.');

    const withIncome = createInitialState(people(['Rose', 'Max']), 46);
    seat(withIncome, withIncome.turnOrder[0]).incomeSpace = 14;
    const away2 = applyAction(withIncome, { type: 'stand-in', playerId: withIncome.turnOrder[0], on: true });
    const after2 = pass(pass(away2));
    const inc = after2.log.find((e) => e.text.includes('got £2 income.'))!;
    expect(inc.by).toBeUndefined();
    expect(logText(inc, after2, withIncome.turnOrder[0])).toBe('You got £2 income.');
  });
});

describe('buildOptions', () => {
  it('collapses identical empty slots and rejects wrong location cards', () => {
    const state = createInitialState(people(['Rose', 'Max']), 50);
    const active = getActingPlayer(state);
    active.money = 50;
    const wolvCard: CardDef = { id: 'c-wolv', kind: 'location', name: 'Wolverhampton', locationId: 'wolverhampton', minPlayers: 2 };
    const options = buildOptions(state, active.id, wolvCard, 'wolverhampton', null);
    const mfg = options.filter((o) => o.type === 'manufacturer');
    expect(mfg).toHaveLength(1);
    expect(mfg[0].spaces).toEqual([0]);

    const otherCard: CardDef = { id: 'c-stone', kind: 'location', name: 'Stone', locationId: 'stone', minPlayers: 2 };
    expect(wrongCard(state, active.id, otherCard, 'wolverhampton')).toMatch(/Stone/i);
  });
});

describe('tell helpers', () => {
  it('formats income, links, beer, scenes, tiebreakers, moments, and finalRows consistently', () => {
    const state = createInitialState(people(['Rose', 'Max']), 60);
    expect(earnsText(0, true)).toBe('earn £0');
    expect(earnsText(0, false)).toBe('earns £0');
    expect(earnsText(-3, true)).toBe('pay £3 interest');
    expect(earnsText(-3, false)).toBe('pays £3 interest');
    expect(incomeText(0)).toBe('£0');
    expect(incomeText(4)).toBe('+£4');
    expect(incomeText(-3)).toBe('−£3');
    expect(linksText(1, state)).toBe('1 canal');
    expect(linksText(2, state)).toBe('2 canals');
    expect(nowText({ state, meId: null, mine: false })).toMatch(/^You are watching\./);
    expect(nowText({ state, meId: state.turnOrder[0], mine: true, mode: 'build', card: 'the card Dudley', places: 2 })).toContain('the card Dudley');
    expect(nowText({ state, meId: state.turnOrder[0], mine: true, mode: 'loan', card: 'the card Coal mine' })).toContain('the card Coal mine');
    expect(nowText({ state, meId: state.turnOrder[0], mine: true, mode: 'network', card: 'the card Coventry', chosen: 1, links: ['Kidderminster – Worcester'] })).toContain('Kidderminster – Worcester');
    expect(nowText({ state, meId: state.turnOrder[0], mine: true, mode: 'network', card: null, chosen: 1, links: ['Kidderminster – Worcester'] })).toContain('Kidderminster – Worcester');
    expect(roundMoment(state, state.turnOrder[0]).title).toBe('The canals begin');

    state.boardTiles.stone[0] = tile('b1', 'p1', 'brewery', 1, { resources: 2, beerToSell: 0 });
    expect(beerText(state, [
      { kind: 'brewery', locationId: 'stone', slotIndex: 0 },
      { kind: 'brewery', locationId: 'stone', slotIndex: 0 },
    ], 'p1')).toBe('with 2 beer from your brewery in Stone, which turns over');

    state.lastCanalScoring = [
      { playerId: 'p1', playerName: 'Rose', color: '#f00', linkVp: 10, industryVp: 12, totalGained: 22, vpBefore: 3, vpAfter: 25 },
      { playerId: 'p2', playerName: 'Max', color: '#00f', linkVp: 8, industryVp: 10, totalGained: 18, vpBefore: 0, vpAfter: 18 },
    ];
    state.lastRailScoring = [
      { playerId: 'p1', playerName: 'Rose', color: '#f00', linkVp: 14, industryVp: 20, totalGained: 34, vpBefore: 29, vpAfter: 63 },
      { playerId: 'p2', playerName: 'Max', color: '#00f', linkVp: 12, industryVp: 30, totalGained: 42, vpBefore: 21, vpAfter: 63 },
    ];
    state.players[0].vp = 63;
    state.players[1].vp = 63;
    state.players[0].incomeSpace = 15;
    state.players[1].incomeSpace = 10;
    state.winnerIds = ['p1'];
    state.phase = 'game-over';

    const rows = finalRows(state);
    expect(rows.reduce((sum, r) => sum + r.points.p1, 0)).toBe(63);
    expect(rows.reduce((sum, r) => sum + r.points.p2, 0)).toBe(63);
    expect(tieText(state)).toMatch(/higher income/);

    expect(sceneText(state, {
      id: 9, kind: 'merchant-sale', title: 'Sold', subtitle: '', era: 'rail', actorId: 'p1', actorName: 'Rose', actorColor: '#f00',
      industryType: 'cotton', industryLevel: 2, locationName: 'Stone', merchantName: 'Warrington', bonusText: '£5',
    }, 'p1').title).toBe('You sold cotton!');
    expect(newsFor(state, 'p1', 'p1').length).toBeGreaterThan(0);
  });
});

describe('mapLayout', () => {
  it('keeps every link price box separated from every other link price box on phone and laptop', () => {
    for (const letters of [13.5, 19]) {
      const places = linkPlaces(letters);
      const { w, h } = priceSize(letters);
      const boxes = LINK_EDGES.map((edge) => ({ id: edge.id, ...places.get(edge.id)!.price }));
      expect(places.get('e-kidderminster-worcester')?.branch).toBeDefined();
      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i];
          const b = boxes[j];
          const overlapX = Math.max(0, w - Math.abs(a.x - b.x));
          const overlapY = Math.max(0, h - Math.abs(a.y - b.y));
          expect(overlapX * overlapY, `overlap ${a.id} vs ${b.id} at letters=${letters}`).toBeLessThan(4);
        }
      }
    }
    expect(LOCATION_BY_ID['farm-worcester']).toBeDefined();
  });
});
