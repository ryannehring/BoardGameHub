import { describe, expect, it } from 'vitest';
import {
  buildDeckForPlayerCount,
  highestSpaceForIncomeLevel,
  incomeSpaceToLevel,
  LINK_EDGES,
  marketNextBuyPrice,
  marketNextSellPrice,
} from './data';
import {
  applyAction,
  buildingsToSell,
  canDevelopIndustry,
  canTakeLoan,
  checkBuildLegality,
  createInitialState,
  estimateCurrentEraScoring,
  getActingPlayer,
  getActivePlayer,
  getIncomeBracketProgress,
  getPlayerIncomeLevel,
  planCoalSupply,
  planIronSupply,
} from './engine';
import { chooseAiAction, playComputerStep } from './ai';
import type { BrassState, BuiltTile, IndustryType, PlayerSetupConfig } from './types';

function makePlayers(count: 2 | 3 | 4): PlayerSetupConfig[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Tycoon ${i + 1}`,
    ai: true,
  }));
}

function runFullAiMatch(count: 2 | 3 | 4, seed: number): BrassState {
  let state = createInitialState(makePlayers(count), seed);
  let steps = 0;
  const maxSteps = 500;
  while (state.phase !== 'game-over' && steps < maxSteps) {
    const action = chooseAiAction(state);
    const next = applyAction(state, action);
    expect(next).not.toBe(state);
    state = next;
    steps++;
  }
  expect(state.phase).toBe('game-over');
  expect(steps).toBeLessThan(maxSteps);
  // Good enough as an opponent: it pays its interest, and gets points.
  expect(state.log.some((e) => e.text.includes('could not pay'))).toBe(false);
  expect(Math.max(...state.players.map((p) => p.vp))).toBeGreaterThan(70);
  return state;
}

describe('Brass: Birmingham data & tracks', () => {
  it('scales official deck sizes cleanly for 2P (40), 3P (54), and 4P (64)', () => {
    expect(buildDeckForPlayerCount(2)).toHaveLength(40);
    expect(buildDeckForPlayerCount(3)).toHaveLength(54);
    expect(buildDeckForPlayerCount(4)).toHaveLength(64);
  });

  it('implements the exact non-linear Brass: Birmingham Income Track & Loan drop rule', () => {
    expect(incomeSpaceToLevel(0)).toBe(-10);
    expect(incomeSpaceToLevel(10)).toBe(0);
    expect(incomeSpaceToLevel(11)).toBe(1);
    expect(incomeSpaceToLevel(12)).toBe(1);
    expect(incomeSpaceToLevel(13)).toBe(2);
    expect(incomeSpaceToLevel(30)).toBe(10);
    expect(incomeSpaceToLevel(31)).toBe(11);
    expect(incomeSpaceToLevel(60)).toBe(20);
    expect(incomeSpaceToLevel(61)).toBe(21);
    expect(incomeSpaceToLevel(96)).toBe(29);
    expect(incomeSpaceToLevel(99)).toBe(30);

    // Dropping 3 levels from Lv 5 (space 19 or 20) -> Lv 2 -> highest space is 14
    expect(highestSpaceForIncomeLevel(2)).toBe(14);
    // Dropping 3 levels from Lv 0 (space 10) -> Lv -3 -> space 7
    expect(highestSpaceForIncomeLevel(-3)).toBe(7);
  });

  it('computes exact Coal & Iron Market buy and sell ladder prices', () => {
    // Coal: 14 max slots (£1..£7 pairs, overflow £8), starts with 13 cubes (one £1 empty)
    expect(marketNextBuyPrice(13, 14, 8)).toBe(1);
    expect(marketNextBuyPrice(12, 14, 8)).toBe(2);
    expect(marketNextBuyPrice(1, 14, 8)).toBe(7);
    expect(marketNextBuyPrice(0, 14, 8)).toBe(8);
    expect(marketNextSellPrice(13, 14)).toBe(1);
    expect(marketNextSellPrice(14, 14)).toBe(0);

    // Iron: 10 max slots (£1..£5 pairs, overflow £6), starts with 8 cubes (both £1 empty)
    expect(marketNextBuyPrice(8, 10, 6)).toBe(2);
    expect(marketNextBuyPrice(0, 10, 6)).toBe(6);
    expect(marketNextSellPrice(8, 10)).toBe(1);
    expect(marketNextSellPrice(7, 10)).toBe(2);
  });
});

describe('Brass: Birmingham core rules engine', () => {
  it('initializes Canal Era Round 1 with 1 action per player, £17, Lv 0 income, and deterministic RNG', () => {
    const a = createInitialState(makePlayers(4), 4242);
    const b = createInitialState(makePlayers(4), 4242);
    expect(a).toEqual(b);
    expect(a.era).toBe('canal');
    expect(a.round).toBe(1);
    expect(a.actionsAllowedThisTurn).toBe(1);
    expect(a.maxRoundsPerEra).toBe(8);
    for (const p of a.players) {
      expect(p.money).toBe(17);
      expect(getPlayerIncomeLevel(p)).toBe(0);
      expect(p.hand).toHaveLength(8);
      expect(p.discard).toHaveLength(1);
    }
    expect(a.drawDeck).toHaveLength(28);
  });

  it('handles Loan action: +£30 and drops 3 income levels to highest space', () => {
    const s0 = createInitialState(makePlayers(2), 101);
    const active = getActivePlayer(s0);
    expect(canTakeLoan(active).ok).toBe(true);
    const s1 = applyAction(s0, {
      type: 'loan',
      playerId: active.id,
      cardId: active.hand[0].id,
    });
    const p1 = s1.players.find((p) => p.id === active.id)!;
    expect(p1.money).toBe(47);
    expect(getPlayerIncomeLevel(p1)).toBe(-3);
    expect(p1.incomeSpace).toBe(7);
    expect(p1.loansTaken).toBe(1);
    expect(s1.log[0].text).toContain('income £0 → −£3');
  });

  it('handles Scout action: discards 3 cards and adds Wild Location + Wild Industry', () => {
    const s0 = createInitialState(makePlayers(2), 202);
    const active = getActivePlayer(s0);
    const s1 = applyAction(s0, {
      type: 'scout',
      playerId: active.id,
      cardIds: [active.hand[0].id, active.hand[1].id, active.hand[2].id],
    });
    const p1 = s1.players.find((p) => p.id === active.id)!;
    expect(p1.hand.some((c) => c.kind === 'wild-location')).toBe(true);
    expect(p1.hand.some((c) => c.kind === 'wild-industry')).toBe(true);
    expect(s1.wildLocationSupply).toBe(3);
    expect(s1.wildIndustrySupply).toBe(3);
  });

  it('enforces Pottery L1 lightbulb cannot-develop restriction while allowing valid Develop', () => {
    const s0 = createInitialState(makePlayers(2), 303);
    const active = getActivePlayer(s0);
    expect(() =>
      applyAction(s0, {
        type: 'develop',
        playerId: active.id,
        cardId: active.hand[0].id,
        industries: ['pottery'],
      })
    ).toThrow(/light bulb/);

    const ironBefore = s0.ironMarket.cubes;
    const s1 = applyAction(s0, {
      type: 'develop',
      playerId: active.id,
      cardId: active.hand[0].id,
      industries: ['cotton', 'coal'],
    });
    expect(s1.ironMarket.cubes).toBe(ironBefore - 2);
  });

  it('enforces Coal Market requires Merchant connection while Iron works globally', () => {
    const s0 = createInitialState(makePlayers(2), 404);
    // Birmingham has no links yet -> cannot buy Coal from Coal Market!
    const coalUnconnected = planCoalSupply(s0, ['birmingham'], 1);
    expect(coalUnconnected.ok).toBe(false);
    // Iron is always available globally from the Iron Market
    const ironGlobal = planIronSupply(s0, 1);
    expect(ironGlobal.ok).toBe(true);
    expect(ironGlobal.totalCost).toBe(2);
  });

  it('validates sequential Develop picks on the same track (catching lightbulb L3 & depleted stack)', () => {
    const s0 = createInitialState(makePlayers(2), 505);
    const active = getActivePlayer(s0);
    // Simulate having built Pottery L1 so Pottery L2 (developable) is lowest, followed by L3 (lightbulb!)
    active.mat.pottery[0].remaining = 0;
    expect(canDevelopIndustry(active, 'pottery', 0).ok).toBe(true);
    expect(canDevelopIndustry(active, 'pottery', 1).ok).toBe(false);
    expect(canDevelopIndustry(active, 'pottery', 1).reason).toMatch(/light bulb/);

    // Coal L1 has 1 copy, L2 has 2 copies -> picking 1st is L1, picking 2nd is L2
    expect(canDevelopIndustry(active, 'coal', 0).tileDef?.level).toBe(1);
    expect(canDevelopIndustry(active, 'coal', 1).tileDef?.level).toBe(2);
  });

  it('computes accurate Income bracket progress and live Era VP projections', () => {
    const prog = getIncomeBracketProgress(11);
    expect(prog.level).toBe(1);
    expect(prog.nextLevel).toBe(2);
    expect(prog.stepsToNext).toBe(2); // spaces 11, 12 are Lv 1 -> space 13 is Lv 2

    const s0 = createInitialState(makePlayers(2), 606);
    const est = estimateCurrentEraScoring(s0);
    expect(est.p1.total).toBe(0);
    expect(est.p2.total).toBe(0);
  });

  it('handles pass action, rejects wrong-player actions, and rejects loans when income cannot drop 3 levels', () => {
    const s0 = createInitialState(makePlayers(2), 707);
    const active = getActivePlayer(s0);
    const other = s0.players.find((p) => p.id !== active.id)!;

    // Out-of-turn action rejected
    expect(() =>
      applyAction(s0, { type: 'pass', playerId: other.id, cardId: other.hand[0].id })
    ).toThrow();

    // Valid pass discards the chosen card and advances turn (Round 1 = 1 action)
    const cardId = active.hand[0].id;
    const afterPass = applyAction(s0, { type: 'pass', playerId: active.id, cardId });
    expect(afterPass.players.find((p) => p.id === active.id)!.discard.some((c) => c.id === cardId)).toBe(true);
    expect(getActivePlayer(afterPass).id).toBe(other.id);

    // Loan rejected below -10 income floor (space 2 -> income Lv -8 -> cannot drop 3 levels to -11)
    s0.players[0].incomeSpace = 2;
    expect(canTakeLoan(s0.players[0]).ok).toBe(false);
    expect(() =>
      applyAction(s0, { type: 'loan', playerId: s0.players[0].id, cardId: s0.players[0].hand[0].id })
    ).toThrow();
  });

  it('enforces Canal Era 1-link cap and builds a valid Canal link for £3', () => {
    const s0 = createInitialState(makePlayers(2), 808);
    const active = getActivePlayer(s0);
    const canalEdges = LINK_EDGES.filter((e) => e.modes.includes('canal'));
    expect(canalEdges.length).toBeGreaterThanOrEqual(2);

    // 2 links in Canal Era rejected
    expect(() =>
      applyAction(s0, {
        type: 'network',
        playerId: active.id,
        cardId: active.hand[0].id,
        edgeIds: [canalEdges[0].id, canalEdges[1].id],
      })
    ).toThrow(/one canal/);

    // 1 valid link builds cleanly and spends £3
    const moneyBefore = active.money;
    const s1 = applyAction(s0, {
      type: 'network',
      playerId: active.id,
      cardId: active.hand[0].id,
      edgeIds: [canalEdges[0].id],
    });
    const p1 = s1.players.find((p) => p.id === active.id)!;
    expect(p1.money).toBe(moneyBefore - 3);
    expect(s1.links[canalEdges[0].id]?.ownerId).toBe(active.id);
  });

  it('supports explicit preferred sources for equidistant Coal Mines and multiple Iron Works', () => {
    const s0 = createInitialState(makePlayers(2), 909);
    // Two Coal Mines equidistant (dist 1) from Birmingham via Dudley and Coventry!
    s0.links['e-dudley-birmingham'] = { edgeId: 'e-dudley-birmingham', ownerId: 'p1', era: 'canal' };
    s0.links['e-birmingham-coventry'] = { edgeId: 'e-birmingham-coventry', ownerId: 'p1', era: 'canal' };
    const makeCoalTile = (uid: string) => ({
      uid, ownerId: 'p1', type: 'coal' as const, level: 1, tileDefId: 'coal-1',
      flipped: false, resources: 2, linkVp: 2, vp: 1, incomeSteps: 4, beerToSell: 0, cost: 5,
    });
    const makeIronTile = (uid: string) => ({
      uid, ownerId: 'p1', type: 'iron' as const, level: 1, tileDefId: 'iron-1',
      flipped: false, resources: 3, linkVp: 1, vp: 3, incomeSteps: 3, beerToSell: 0, cost: 5,
    });
    s0.boardTiles.dudley[0] = makeCoalTile('c-dudley');
    s0.boardTiles.coventry[0] = makeCoalTile('c-coventry');

    const defaultCoal = planCoalSupply(s0, ['birmingham'], 1);
    expect(defaultCoal.hasTie).toBe(true);
    expect(defaultCoal.mineSources[0].locationId).toBe('coventry'); // alphabetical default

    const pickedDudley = planCoalSupply(s0, ['birmingham'], 1, [], [{ locationId: 'dudley', slotIndex: 0 }]);
    expect(pickedDudley.hasTie).toBe(true);
    expect(pickedDudley.mineSources[0].locationId).toBe('dudley');

    // A closer Coal Mine at Birmingham (dist 0) MUST still be consumed before dist-1 preferred Dudley!
    s0.boardTiles.birmingham[0] = makeCoalTile('c-bham');
    const closerWins = planCoalSupply(s0, ['birmingham'], 1, [], [{ locationId: 'dudley', slotIndex: 0 }]);
    expect(closerWins.hasTie).toBe(false);
    expect(closerWins.mineSources[0].locationId).toBe('birmingham');

    // Two Iron Works anywhere on board -> active player can explicitly choose either
    s0.boardTiles.stoke[0] = makeIronTile('i-stoke');
    s0.boardTiles.derby[0] = makeIronTile('i-derby');
    const pickedStoke = planIronSupply(s0, 1, [{ locationId: 'stoke', slotIndex: 0 }]);
    expect(pickedStoke.hasChoice).toBe(true);
    expect(pickedStoke.worksSources[0].locationId).toBe('stoke');
  });
});

/** Rose and Max are people, everybody else is a computer player. */
const table = (count: 2 | 3 | 4, seed: number): BrassState =>
  createInitialState(['Rose', 'Max', 'Anna', 'Bo'].slice(0, count).map((name, i) => ({ id: `p${i + 1}`, name, ai: i > 1 })), seed);

const tile = (uid: string, ownerId: string, type: IndustryType, level: number, cost: number, vp: number, extra: Partial<BuiltTile> = {}): BuiltTile => ({
  uid, ownerId, type, level, cost, vp, tileDefId: `${type}-${level}`, flipped: false, resources: 0, linkVp: 1, incomeSteps: 4, beerToSell: 0, ...extra,
});

const pass = (state: BrassState): BrassState => {
  const player = getActingPlayer(state);
  return applyAction(state, { type: 'pass', playerId: player.id, cardId: player.hand[0].id });
};

const seat = (state: BrassState, id: string) => state.players.find((p) => p.id === id)!;

describe('the end of a round', () => {
  it('tells what everybody got, and who begins next', () => {
    let state = table(2, 11);
    const [first, second] = state.turnOrder;
    seat(state, first).incomeSpace = 14;
    seat(state, second).incomeSpace = 7;
    seat(state, first).spentThisRound = 5;
    state = pass(pass(state));
    expect(state.round).toBe(2);
    expect(state.lastRoundEnd).toMatchObject({ era: 'canal', round: 1, order: [second, first] });
    expect(state.lastRoundEnd!.rows).toEqual([
      { playerId: second, income: -3, spent: 0, sold: [], pointsLost: 0, money: 14 },
      { playerId: first, income: 2, spent: 5, sold: [], pointsLost: 0, money: 19 },
    ]);
    expect(state.log.filter((e) => e.more).map((e) => e.text)).toEqual([
      `${seat(state, first).name} got £2 income.`,
      `${seat(state, second).name} paid £3 interest.`,
    ]);
  });

  /** The first player owes £5 and has £1 and two buildings. The other one owes nothing. */
  const inDebt = (): { state: BrassState; id: string } => {
    const state = table(2, 12);
    const id = state.turnOrder[0];
    Object.assign(seat(state, id), { incomeSpace: 5, money: 1, vp: 9 });
    state.boardTiles.dudley[0] = tile('a', id, 'coal', 1, 5, 1);
    state.boardTiles.stone[0] = tile('b', id, 'cotton', 1, 12, 5);
    return { state: pass(pass(state)), id };
  };

  it('lets people choose which building pays their interest', () => {
    const { state, id } = inDebt();
    expect(state.debts).toEqual([{ playerId: id, owed: 4 }]);
    expect(state.round).toBe(1);
    expect(getActingPlayer(state).id).toBe(id);
    expect(() => pass(state)).toThrow();
    const after = applyAction(state, { type: 'sell-building', playerId: id, locationId: 'stone', slotIndex: 0 });
    expect(after.debts).toBeUndefined();
    expect(after.round).toBe(2);
    expect(after.boardTiles.stone[0]).toBeNull();
    expect(after.boardTiles.dudley[0]?.uid).toBe('a');
    expect(seat(after, id)).toMatchObject({ money: 2, vp: 9, spentThisRound: 0 });
    expect(after.lastRoundEnd!.rows.find((r) => r.playerId === id)).toMatchObject({ income: -5, money: 2, sold: [{ type: 'cotton', locationId: 'stone', value: 6 }] });
  });

  it('goes on asking until it is paid, and takes points when nothing is left', () => {
    const { state, id } = inDebt();
    const once = applyAction(state, { type: 'sell-building', playerId: id, locationId: 'dudley', slotIndex: 0 });
    expect(once.debts).toEqual([{ playerId: id, owed: 2 }]);
    once.boardTiles.stone[0]!.cost = 2;
    const twice = applyAction(once, { type: 'sell-building', playerId: id, locationId: 'stone', slotIndex: 0 });
    expect(twice.round).toBe(2);
    expect(seat(twice, id)).toMatchObject({ money: 0, vp: 8 });
  });

  it('sells for a computer player at once, and a stand-in can answer for a person', () => {
    const { state, id } = inDebt();
    const helped = playComputerStep(applyAction(state, { type: 'stand-in', playerId: id, on: true }));
    expect(helped.boardTiles.dudley[0]).toBeNull();

    const computers = table(3, 12);
    while (getActivePlayer(computers).id !== 'p3') computers.turnOrder.push(computers.turnOrder.shift()!);
    Object.assign(seat(computers, 'p3'), { incomeSpace: 5, money: 1 });
    computers.boardTiles.dudley[0] = tile('a', 'p3', 'coal', 1, 5, 1);
    computers.boardTiles.stone[0] = tile('b', 'p3', 'cotton', 1, 12, 5);
    const after = pass(pass(pass(computers)));
    expect(after.debts).toBeUndefined();
    expect(buildingsToSell(after, 'p3')).toHaveLength(0);
    expect(seat(after, 'p3').money).toBe(4);
  });

  it('says which buildings leave the map after the canals', () => {
    let state = table(2, 13);
    state.boardTiles.dudley[0] = tile('a', 'p1', 'coal', 1, 5, 1);
    state.boardTiles.stone[0] = tile('b', 'p2', 'cotton', 2, 14, 5);
    state.round = state.maxRoundsPerEra;
    state = pass(pass(state));
    expect(state.era).toBe('rail');
    expect(state.lastCutscene!.cleared).toEqual([{ playerId: 'p1', type: 'coal', locationId: 'dudley' }]);
    expect(state.boardTiles.stone[0]?.uid).toBe('b');
  });
});

describe('seats', () => {
  it('lets the computer play for somebody who is away, at any time, and gives the seat back', () => {
    const state = table(2, 21);
    const id = state.turnOrder[0];
    state.pendingGloucesterDevelop = { playerId: id, remaining: 1 };
    const away = applyAction(state, { type: 'stand-in', playerId: id, on: true });
    expect(seat(away, id)).toMatchObject({ ai: true, standIn: true });
    const answered = playComputerStep(away);
    expect(answered.pendingGloucesterDevelop).toBeNull();
    expect(answered.log.find((e) => e.tone === 'action')).toMatchObject({ actorId: id, by: 'computer' });
    const back = applyAction(answered, { type: 'stand-in', playerId: id, on: false });
    expect(seat(back, id).ai).toBe(false);
    expect(seat(back, id).standIn).toBeUndefined();
    expect(playComputerStep(back)).toBe(back);
  });

  it('gives the seat of a computer player to a person with a name of their own', () => {
    const state = table(3, 22);
    const taken = applyAction(state, { type: 'take-over', playerId: 'p3', name: 'Rose' });
    expect(seat(taken, 'p3')).toMatchObject({ name: 'Rose 2', ai: false });
    expect(taken.log[0].text).toBe('Rose 2 took over from Anna.');
    expect(applyAction(taken, { type: 'take-over', playerId: 'p3', name: 'Ida' }).players[2].name).toBe('Rose 2');
  });
});

describe('what the screens need to know', () => {
  it('names what the latest step has put on the map and turned over', () => {
    const state = table(2, 31);
    const player = getActivePlayer(state);
    const built = applyAction(state, { type: 'network', playerId: player.id, cardId: player.hand[0].id, edgeIds: ['e-dudley-birmingham'] });
    expect(built.lastMove).toEqual({ playerId: player.id, tiles: [], links: ['e-dudley-birmingham'], flipped: [] });
    expect(built.moves).toBe(1);
    expect(built.log[0].text).toContain('dug the canal Dudley – Birmingham (£3, ');
  });

  it('says first whose building it is when it cannot be replaced', () => {
    const state = table(2, 32);
    state.boardTiles.stone[0] = tile('b', 'p2', 'brewery', 1, 5, 4);
    const card = { id: 'x', kind: 'location' as const, name: 'Stone', locationId: 'stone', minPlayers: 2 as const };
    expect(checkBuildLegality(state, 'p1', card, 'stone', 0, 'brewery').reason).toMatch(/^This is Max’s brewery\. You can only replace other people’s coal mines and iron works/);
  });
});

describe('Brass: Birmingham deterministic multi-AI self-play', () => {
  it('completes a full 2-player Canal + Rail Era AI match to game-over with scoring', () => {
    const finalState = runFullAiMatch(2, 1842);
    expect(finalState.era).toBe('rail');
    expect(finalState.lastCanalScoring).not.toBeNull();
    expect(finalState.lastRailScoring).not.toBeNull();
    expect(finalState.winnerIds).toHaveLength(1);
  });

  it('completes a full 3-player Canal + Rail Era AI match deterministically', () => {
    const a = runFullAiMatch(3, 1855);
    const b = runFullAiMatch(3, 1855);
    expect(a.players.map((p) => p.vp)).toEqual(b.players.map((p) => p.vp));
    expect(a.winnerIds).toEqual(b.winnerIds);
  });

  it('completes a full 4-player Canal + Rail Era AI match without stalls', () => {
    const finalState = runFullAiMatch(4, 1867);
    expect(finalState.era).toBe('rail');
    expect(finalState.winnerIds).toHaveLength(1);
    expect(finalState.lastCanalScoring).toHaveLength(4);
    expect(finalState.lastRailScoring).toHaveLength(4);
  });
});
