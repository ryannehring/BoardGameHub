import { describe, expect, it } from 'vitest';
import { chooseAiAction } from './ai';
import {
  CITIES,
  GOLD_STARTING_MARKERS,
  PLAYER_COLOR_ORDER,
  REGULAR_BONUS_MARKERS,
  ROUTES,
  scoreBonusMarkersCount,
} from './data';
import {
  applyAction,
  computeFinalScores,
  createInitialState,
  getCityController,
  getPlayerActionsMax,
  getPlayerBursaMax,
  getPlayerClavisMultiplier,
  getPlayerLiberMax,
  getPlayerPrivilege,
} from './engine';
import type { HansaSeatConfig } from './types';

function makeSeats(count: 3 | 4 | 5, allAi = true): HansaSeatConfig[] {
  return Array.from({ length: count }, (_, i) => ({
    name: `Guild ${i + 1}`,
    ai: allAi || i > 0,
    colorId: PLAYER_COLOR_ORDER[i],
  }));
}

describe('Hansa Teutonica: Big Box data & setup', () => {
  it('defines all 27 official cities, 34 routes, 3 taverns, and 15 Big Box bonus markers', () => {
    expect(CITIES.length).toBe(27);
    expect(ROUTES.length).toBe(34);
    expect(ROUTES.filter((r) => r.tavern).length).toBe(3);
    expect(GOLD_STARTING_MARKERS.length + REGULAR_BONUS_MARKERS.length).toBe(15);
  });

  it('initializes exact starting supply/stock counts and 3 Gold Tavern markers deterministically', () => {
    const s1 = createInitialState({ playerCount: 4, seed: 1337, seats: makeSeats(4, false) });
    const s2 = createInitialState({ playerCount: 4, seed: 1337, seats: makeSeats(4, false) });
    expect(s1.players.map((p) => [p.supplyTraders, p.supplyMerchants, p.stockTraders])).toEqual([
      [5, 1, 6],
      [6, 1, 5],
      [7, 1, 4],
      [8, 1, 3],
    ]);
    expect(s1.bonusStack.length).toBe(12);
    const tavernMarkers = Object.values(s1.routeBonusMarkers).filter(Boolean);
    expect(tavernMarkers.length).toBe(3);
    expect(tavernMarkers.every((m) => m?.gold)).toBe(true);
    expect(s1.bonusStack.map((b) => b.kind)).toEqual(s2.bonusStack.map((b) => b.kind));
    expect(s1.actionsRemaining).toBe(2);
  });

  it('scores Bonus Markers on the exact triangular scale (1, 3, 6, 10, 15, 21)', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12].map(scoreBonusMarkersCount)).toEqual([
      0, 1, 3, 3, 6, 6, 10, 10, 15, 15, 21, 21,
    ]);
  });
});

describe('Hansa Teutonica core rules', () => {
  it('enforces rightmost office tiebreaker for city control', () => {
    const st = createInitialState({ playerCount: 3, seed: 42, seats: makeSeats(3, false) });
    st.cityOffices.minden[0] = { ownerId: 'p1', pieceType: 'trader' };
    st.cityOffices.minden[1] = { ownerId: 'p2', pieceType: 'trader' };
    // Tied 1-1 -> rightmost slot (index 1) belongs to p2!
    expect(getCityController(st, 'minden')).toBe('p2');
    st.cityOffices.minden[2] = { ownerId: 'p1', pieceType: 'trader' };
    // Now p1 leads 2-1
    expect(getCityController(st, 'minden')).toBe('p1');
  });

  it('handles displacing an opponent Trader cube and forces explicit relocation of 2 pieces', () => {
    let st = createInitialState({ playerCount: 3, seed: 100, seats: makeSeats(3, false) });
    // p1 places a trader on kampen-osnabruck[0]
    st = applyAction(st, {
      type: 'place-tradesman',
      playerId: 'p1',
      routeId: 'kampen-osnabruck',
      slotIndex: 0,
      pieceType: 'trader',
    });
    st = applyAction(st, { type: 'end-turn', playerId: 'p1' });

    const p1StockBefore = st.players[0].stockTraders;
    const p2SupplyBefore = st.players[1].supplyTraders;
    const p2StockBefore = st.players[1].stockTraders;

    // p2 displaces p1's cube (costs 1 placed + 1 paid to stock)
    st = applyAction(st, {
      type: 'displace-tradesman',
      playerId: 'p2',
      routeId: 'kampen-osnabruck',
      slotIndex: 0,
      myPieceType: 'trader',
      paymentTraders: 1,
      paymentMerchants: 0,
    });

    expect(st.players[1].supplyTraders).toBe(p2SupplyBefore - 2);
    expect(st.players[1].stockTraders).toBe(p2StockBefore + 1);
    expect(st.players[0].stockTraders).toBe(p1StockBefore - 1);
    expect(st.pendingPrompt?.kind).toBe('displace-relocate');
    if (st.pendingPrompt?.kind === 'displace-relocate') {
      expect(st.pendingPrompt.displacedPlayerId).toBe('p1');
      expect(st.pendingPrompt.remainingPieces).toEqual(['trader', 'trader']);
      const targetRoute = st.pendingPrompt.allowedRouteIds[0];
      st = applyAction(st, {
        type: 'resolve-displace-relocate',
        playerId: 'p1',
        routeId: targetRoute,
        slotIndex: 0,
      });
      st = applyAction(st, {
        type: 'resolve-displace-relocate',
        playerId: 'p1',
        routeId: targetRoute,
        slotIndex: 1,
      });
    }
    expect(st.pendingPrompt).toBeNull();
  });

  it('claims a route, awards adjacent control PP, develops Liber Sophiae releasing a Merchant disc, and awards +4 PP only to non-Clavis maxed tracks', () => {
    let st = createInitialState({ playerCount: 3, seed: 77, seats: makeSeats(3, false) });
    // Put p1 on all 3 spaces of groningen-emden and make p2 control Emden
    st.cityOffices.emden[0] = { ownerId: 'p2', pieceType: 'merchant' };
    st.routeSpaces['groningen-emden'] = [
      { ownerId: 'p1', pieceType: 'trader' },
      { ownerId: 'p1', pieceType: 'trader' },
      { ownerId: 'p1', pieceType: 'trader' },
    ];
    st = applyAction(st, { type: 'claim-route', playerId: 'p1', routeId: 'groningen-emden' });
    // p2 controlled Emden -> immediately scores +1 PP!
    expect(st.players[1].vp).toBe(1);
    expect(st.pendingPrompt?.kind).toBe('claim-route-reward');

    const merchStockBefore = st.players[0].stockMerchants;
    st = applyAction(st, {
      type: 'resolve-claim-route',
      playerId: 'p1',
      choice: { kind: 'upgrade', track: 'liber', cityId: 'groningen' },
    });

    expect(getPlayerLiberMax(st.players[0])).toBe(3);
    expect(st.players[0].stockMerchants).toBe(merchStockBefore + 1);

    // Verify maxed desk scoring excludes Clavis Urbis
    st.players[0].desk = { actions: 5, privilegium: 3, liber: 3, bursa: 3, clavis: 4 };
    expect(getPlayerActionsMax(st.players[0])).toBe(5);
    expect(getPlayerPrivilege(st.players[0])).toBe('black');
    expect(getPlayerBursaMax(st.players[0])).toBe(99);
    expect(getPlayerClavisMultiplier(st.players[0])).toBe(4);
    const scores = computeFinalScores(st);
    const p1Score = scores.find((s) => s.playerId === 'p1')!;
    // 4 tracks * 4 PP = 16 PP (NOT 20!)
    expect(p1Score.maxedTracksVp).toBe(16);
  });

  it('awards Coellen special 7 PP niche and East-West 7 PP connection bonus', () => {
    let st = createInitialState({ playerCount: 3, seed: 55, seats: makeSeats(3, false) });
    st.routeSpaces['coellen-warburg'] = [
      { ownerId: 'p1', pieceType: 'merchant' },
      { ownerId: 'p1', pieceType: 'trader' },
      { ownerId: 'p1', pieceType: 'trader' },
      { ownerId: 'p1', pieceType: 'trader' },
    ];
    st = applyAction(st, { type: 'claim-route', playerId: 'p1', routeId: 'coellen-warburg' });
    st = applyAction(st, {
      type: 'resolve-claim-route',
      playerId: 'p1',
      choice: { kind: 'coellen', coellenIndex: 0 },
    });
    expect(st.coellenSlots[0].occupantPlayerId).toBe('p1');
    const sc = computeFinalScores(st).find((x) => x.playerId === 'p1')!;
    expect(sc.coellenVp).toBe(7);

    // Build an East-West chain from Arnheim -> Münster -> Minden -> Brunswick -> Stendal
    st.cityOffices.arnheim[0] = { ownerId: 'p1', pieceType: 'trader' };
    st.cityOffices.munster[0] = { ownerId: 'p1', pieceType: 'merchant' };
    st.cityOffices.minden[0] = { ownerId: 'p1', pieceType: 'trader' };
    st.cityOffices.brunswick[0] = { ownerId: 'p1', pieceType: 'trader' };
    st.routeSpaces['brunswick-stendal'] = [
      { ownerId: 'p1', pieceType: 'trader' },
      { ownerId: 'p1', pieceType: 'trader' },
      { ownerId: 'p1', pieceType: 'trader' },
      { ownerId: 'p1', pieceType: 'trader' },
    ];
    st.actionsRemaining = 2;
    st = applyAction(st, { type: 'claim-route', playerId: 'p1', routeId: 'brunswick-stendal' });
    st = applyAction(st, {
      type: 'resolve-claim-route',
      playerId: 'p1',
      choice: { kind: 'office', cityId: 'stendal' },
    });
    expect(st.eastWestWinners).toEqual(['p1']);
    expect(st.players[0].vp).toBeGreaterThanOrEqual(7);
  });
});

describe('Hansa Teutonica deterministic multi-AI self-play', () => {
  for (const playerCount of [3, 4, 5] as const) {
    it(`completes a full ${playerCount}-player AI match to game-over deterministically without stalls`, () => {
      let st = createInitialState({
        playerCount,
        seed: 2026 + playerCount * 97,
        seats: makeSeats(playerCount, true),
      });

      let steps = 0;
      const MAX_STEPS = 2500;
      while (st.phase === 'playing' && steps < MAX_STEPS) {
        const act = chooseAiAction(st);
        const next = applyAction(st, act);
        expect(next).not.toBe(st);
        st = next;
        steps += 1;
      }

      expect(st.phase).toBe('game-over');
      expect(st.finalScores).not.toBeNull();
      expect(st.winnerIds.length).toBeGreaterThanOrEqual(1);
      expect(st.finalScores![0].totalVp).toBeGreaterThan(15);
    });
  }

  it('AI displaces a blocking merchant disc when completing a route and pays 2 extra pieces', () => {
    const st = createInitialState({ playerCount: 3, seed: 303, seats: makeSeats(3, true) });
    const p1 = st.players[0];
    p1.supplyTraders = 5;
    p1.supplyMerchants = 1;
    // Almost complete groningen-emden except p2 holds a merchant disc on the last slot
    st.routeSpaces['groningen-emden'] = [
      { ownerId: 'p1', pieceType: 'trader' },
      { ownerId: 'p1', pieceType: 'trader' },
      { ownerId: 'p2', pieceType: 'merchant' },
    ];
    const act = chooseAiAction(st);
    expect(act.type).toBe('displace-tradesman');
    if (act.type === 'displace-tradesman') {
      expect(act.routeId).toBe('groningen-emden');
      expect(act.slotIndex).toBe(2);
      expect(act.paymentTraders + act.paymentMerchants).toBe(2);
      const next = applyAction(st, act);
      expect(next.routeSpaces['groningen-emden'][2]?.ownerId).toBe('p1');
    }
  });

  it('AI move-tradesmen relocates multiple pieces up to Liber limit when supply is empty', () => {
    const st = createInitialState({ playerCount: 3, seed: 304, seats: makeSeats(3, true) });
    const p1 = st.players[0];
    p1.supplyTraders = 0;
    p1.supplyMerchants = 0;
    p1.stockTraders = 0;
    p1.stockMerchants = 0;
    p1.desk.liber = 1; // Liber limit = 3
    // Clear routes and place 3 p1 pieces on low-value routes with no bonus markers
    for (const r of ROUTES) {
      st.routeSpaces[r.id] = Array(r.spaces).fill(null);
      st.routeBonusMarkers[r.id] = null;
    }
    const lowRoutes = ['kampen-osnabruck', 'bremen-minden', 'bremen-hannover'];
    lowRoutes.forEach((rid) => {
      st.routeSpaces[rid][0] = { ownerId: 'p1', pieceType: 'trader' };
    });
    // Place bonus marker on coellen-warburg so it is far higher value than the low routes
    st.routeBonusMarkers['coellen-warburg'] = {
      id: 'gold-test',
      kind: GOLD_STARTING_MARKERS[0],
      gold: true,
      used: false,
    };

    const act = chooseAiAction(st);
    expect(act.type).toBe('move-tradesmen');
    if (act.type === 'move-tradesmen') {
      expect(act.moves.length).toBeGreaterThanOrEqual(2);
      expect(act.moves.length).toBeLessThanOrEqual(getPlayerLiberMax(p1));
      const next = applyAction(st, act);
      expect(next.actionsRemaining).toBe(st.actionsRemaining - 1);
    }
  });

  it('rejects illegal displacement (own piece or wrong payment count)', () => {
    let st = createInitialState({ playerCount: 3, seed: 305, seats: makeSeats(3, false) });
    st = applyAction(st, {
      type: 'place-tradesman',
      playerId: 'p1',
      routeId: 'kampen-osnabruck',
      slotIndex: 0,
      pieceType: 'trader',
    });
    expect(() =>
      applyAction(st, {
        type: 'displace-tradesman',
        playerId: 'p1',
        routeId: 'kampen-osnabruck',
        slotIndex: 0,
        myPieceType: 'trader',
        paymentTraders: 1,
        paymentMerchants: 0,
      })
    ).toThrow();
    st = applyAction(st, { type: 'end-turn', playerId: 'p1' });
    expect(() =>
      applyAction(st, {
        type: 'displace-tradesman',
        playerId: 'p2',
        routeId: 'kampen-osnabruck',
        slotIndex: 0,
        myPieceType: 'trader',
        paymentTraders: 2,
        paymentMerchants: 0,
      })
    ).toThrow();
  });
});
