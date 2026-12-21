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
  canDevelopIndustry,
  canTakeLoan,
  createInitialState,
  estimateCurrentEraScoring,
  getActivePlayer,
  getIncomeBracketProgress,
  getPlayerIncomeLevel,
  planCoalSupply,
  planIronSupply,
} from './engine';
import { chooseAiAction } from './ai';
import type { BrassState, PlayerSetupConfig } from './types';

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
    // Clean signed currency formatting (-£3, never £-3)
    expect(s1.log[0].text).toContain('-£3');
    expect(s1.log[0].text).not.toContain('£-3');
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
    ).toThrow(/lightbulb/i);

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
    expect(canDevelopIndustry(active, 'pottery', 1).reason).toMatch(/lightbulb/i);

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
    ).toThrow(/1 canal/i);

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

describe('Brass: Birmingham deterministic multi-AI self-play', () => {
  it('completes a full 2-player Canal + Rail Era AI match to game-over with scoring', () => {
    const finalState = runFullAiMatch(2, 1842);
    expect(finalState.era).toBe('rail');
    expect(finalState.lastCanalScoring).not.toBeNull();
    expect(finalState.lastRailScoring).not.toBeNull();
    expect(finalState.winnerIds).toHaveLength(1);
    expect(finalState.players.some((p) => p.vp > 20)).toBe(true);
  });

  it('completes a full 3-player Canal + Rail Era AI match deterministically', () => {
    const a = runFullAiMatch(3, 1855);
    const b = runFullAiMatch(3, 1855);
    expect(a.players.map((p) => p.vp)).toEqual(b.players.map((p) => p.vp));
    expect(a.winnerIds).toEqual(b.winnerIds);
    expect(a.players.some((p) => p.vp > 25)).toBe(true);
  });

  it('completes a full 4-player Canal + Rail Era AI match without stalls', () => {
    const finalState = runFullAiMatch(4, 1867);
    expect(finalState.era).toBe('rail');
    expect(finalState.winnerIds).toHaveLength(1);
    expect(finalState.lastCanalScoring).toHaveLength(4);
    expect(finalState.lastRailScoring).toHaveLength(4);
    expect(finalState.players.some((p) => p.vp > 25)).toBe(true);
  });
});
