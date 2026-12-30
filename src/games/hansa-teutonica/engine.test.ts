import { describe, expect, it } from 'vitest';
import { chooseAiAction, playComputerStep } from './ai';
import {
  CITIES,
  GOLD_STARTING_MARKERS,
  PLAYER_COLOR_ORDER,
  REGULAR_BONUS_MARKERS,
  ROUTE_BY_ID,
  ROUTES,
  getCityOfficeDefs,
  scoreBonusMarkersCount,
} from './data';
import {
  applyAction,
  computeFinalScores,
  createInitialState,
  getActingPlayerId,
  getCityController,
  getClaimRouteOptions,
  getEligibleBonusPlacementRoutes,
  getLargestConnectedNetwork,
  getPlayerActionsMax,
  getPlayerBursaMax,
  getPlayerClavisMultiplier,
  getPlayerLiberMax,
  getPlayerPrivilege,
} from './engine';
import type { AbilityTrack, BonusMarkerKind, HansaAction, HansaSeatConfig, HansaState, PieceType } from './types';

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

    const { stockMerchants, supplyMerchants } = st.players[0];
    st = applyAction(st, {
      type: 'resolve-claim-route',
      playerId: 'p1',
      choice: { kind: 'upgrade', track: 'liber', cityId: 'groningen' },
    });

    expect(getPlayerLiberMax(st.players[0])).toBe(3);
    expect(st.players[0].supplyMerchants).toBe(supplyMerchants + 1);
    expect(st.players[0].stockMerchants).toBe(stockMerchants);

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

/* Checked against the rulebook of the Big Box, page by page. */
describe('Hansa Teutonica: Big Box rulebook', () => {
  type Choice = Extract<HansaAction, { type: 'resolve-claim-route' }>['choice'];
  const start = (players: 3 | 4 | 5 = 4) => createInitialState({ playerCount: players, seed: 5, seats: makeSeats(players, false) });
  const office = (ownerId: string, pieceType: PieceType = 'trader') => ({ ownerId, pieceType });
  const fill = (st: HansaState, routeId: string, playerId = 'p1', disc = false) => {
    st.routeSpaces[routeId] = Array.from({ length: ROUTE_BY_ID[routeId].spaces }, (_, i) => ({ ownerId: playerId, pieceType: disc && i === 0 ? 'merchant' : 'trader', id: `${routeId}-${i}` }));
  };
  const claim = (st: HansaState, routeId: string, choice: Choice): HansaState => (
    applyAction(applyAction(st, { type: 'claim-route', playerId: 'p1', routeId }), { type: 'resolve-claim-route', playerId: 'p1', choice })
  );
  const give = (st: HansaState, kind: BonusMarkerKind, id = `own-${kind}`) => {
    st.players[0].bonusMarkers.push({ id, kind, gold: false, used: false });
    return id;
  };
  const improve = (st: HansaState, track: AbilityTrack) => (
    applyAction(st, { type: 'use-bonus-marker', playerId: 'p1', markerId: give(st, 'develop', `m${st.players[0].bonusMarkers.length}`), upgradeTrack: track })
  );

  it('page 6: a new action can be used in the same turn, and the freed piece goes to the own supply', () => {
    let st = start();
    fill(st, 'warburg-gottingen');
    st.actionsRemaining = 1;
    const before = st.players[0];
    st = claim(st, 'warburg-gottingen', { kind: 'upgrade', cityId: 'gottingen', track: 'actions' });
    expect(st.actionsRemaining).toBe(1);
    expect(st.actionsMaxThisTurn).toBe(3);
    expect(st.players[0].supplyTraders).toBe(before.supplyTraders + 1);
    expect(st.players[0].stockTraders).toBe(before.stockTraders + 3);
  });

  it('page 6: only the first 3, the first 4 and the 5 bring an action, also with the marker for a skill', () => {
    let st = start();
    st.actionsRemaining = 0;
    const gained = Array.from({ length: 5 }, () => {
      const before = st.actionsRemaining;
      st = improve(st, 'actions');
      return st.actionsRemaining - before;
    });
    expect(gained).toEqual([1, 0, 1, 0, 1]);
    const { supplyMerchants } = st.players[0];
    st = improve(st, 'liber');
    expect(st.players[0].supplyMerchants).toBe(supplyMerchants + 1);
  });

  it('pages 5 and 8: a new marker goes on a road without marker and pieces, next to a free office', () => {
    const st = start();
    const marked = Object.keys(st.routeBonusMarkers).filter((id) => st.routeBonusMarkers[id]);
    st.routeSpaces['emden-stade'][1] = office('p2');
    st.cityOffices.hamburg = [office('p1'), office('p2'), office('p1')];
    st.cityOffices.stade = [office('p3', 'merchant')];
    const places = getEligibleBonusPlacementRoutes(st);
    expect(places).not.toContain('emden-stade');
    expect(places).not.toContain('stade-hamburg');
    expect(places).toContain('hamburg-lubeck');
    expect(marked.some((id) => places.includes(id))).toBe(false);
    // Every road has a piece on it: the marker must still find a place.
    for (const r of ROUTES) st.routeSpaces[r.id][0] = office('p2');
    expect(getEligibleBonusPlacementRoutes(st).length).toBeGreaterThan(0);
  });

  it('page 8: an extra office is opened only while claiming, with a piece of the road, where somebody has an office', () => {
    let st = start();
    const markerId = give(st, 'extra-post');
    expect(() => applyAction(st, { type: 'use-bonus-marker', playerId: 'p1', markerId })).toThrow();
    fill(st, 'stade-hamburg');
    expect(() => claim(st, 'stade-hamburg', { kind: 'extra-office', cityId: 'stade' })).toThrow(/first/);
    st.cityOffices.stade = [office('p2', 'merchant')];
    const { supplyTraders, stockTraders } = st.players[0];
    st = claim(st, 'stade-hamburg', { kind: 'extra-office', cityId: 'stade' });
    expect(st.cityAnnexes.stade).toMatchObject([{ ownerId: 'p1', pieceType: 'trader', markerId }]);
    expect(st.players[0]).toMatchObject({ supplyTraders, stockTraders: stockTraders + 2 });
    expect(st.players[0].bonusMarkers[0].used).toBe(true);
    expect(getCityController(st, 'stade')).toBe('p2');
  });

  it('page 8: a marker cannot be used in the claim that brings it', () => {
    let st = start();
    fill(st, 'stade-hamburg');
    st.cityOffices.stade = [office('p2', 'merchant')];
    st.routeBonusMarkers['stade-hamburg'] = { id: 'new', kind: 'extra-post', gold: false, used: false };
    st = applyAction(st, { type: 'claim-route', playerId: 'p1', routeId: 'stade-hamburg' });
    expect(getClaimRouteOptions(st, 'p1', 'stade-hamburg', ['trader']).some((o) => o.kind === 'extra-office')).toBe(false);
    expect(() => applyAction(st, { type: 'resolve-claim-route', playerId: 'p1', choice: { kind: 'extra-office', cityId: 'stade' } })).toThrow();
  });

  it('page 8: extra offices are left of the others, each new one further left', () => {
    const st = start();
    st.cityAnnexes.stade = [{ ...office('p2'), markerId: 'a' }, { ...office('p1'), markerId: 'b' }];
    expect(getCityController(st, 'stade')).toBe('p2');
    st.cityOffices.stade = [office('p3', 'merchant')];
    expect(getCityController(st, 'stade')).toBe('p3');
  });

  it('page 7: every office of the biggest network counts, so 9 offices in 7 cities with three keys are 27 points', () => {
    const st = start();
    for (const id of ['dortmund', 'paderborn', 'hildesheim', 'goslar', 'magdeburg', 'minden', 'hannover']) st.cityOffices[id][0] = office('p1');
    st.cityOffices.dortmund[1] = office('p1');
    st.cityAnnexes.minden = [{ ...office('p1'), markerId: 'a' }];
    st.cityOffices.kampen[0] = office('p1', 'merchant');
    st.players[0].desk.clavis = 3;
    expect(getLargestConnectedNetwork(st, 'p1')).toMatchObject({ size: 7, offices: 9 });
    expect(computeFinalScores(st).find((s) => s.playerId === 'p1')).toMatchObject({ largestNetworkOffices: 9, clavisMultiplier: 3, largestNetworkVp: 27 });
  });

  it('page 7: the network with the most offices counts, even if another one has more cities', () => {
    const st = start();
    for (const id of ['groningen', 'emden', 'osnabruck']) st.cityOffices[id][0] = office('p1');
    st.cityOffices.stendal = [office('p1'), office('p1', 'merchant'), office('p1'), office('p1')];
    expect(getLargestConnectedNetwork(st, 'p1')).toEqual({ size: 1, offices: 4, cityIds: ['stendal'] });
  });

  it('pages 5 and 7: whoever reaches 20 points finishes the claim, and then the game is over', () => {
    let st = start();
    fill(st, 'osnabruck-bremen', 'p1', true);
    st.cityOffices.bremen[1] = office('p1');
    st.players[0].vp = 19;
    st = applyAction(st, { type: 'claim-route', playerId: 'p1', routeId: 'osnabruck-bremen' });
    expect(st.phase).toBe('playing');
    expect(st.players[0]).toMatchObject({ vp: 20, bonusMarkers: [{ used: false }] });
    st = applyAction(st, { type: 'resolve-claim-route', playerId: 'p1', choice: { kind: 'office', cityId: 'osnabruck' } });
    expect(st).toMatchObject({ phase: 'game-over', endKind: 'points', actionsRemaining: 0 });
    expect(st.cityOffices.osnabruck[0]).toMatchObject({ ownerId: 'p1' });
    expect(st.finalScores?.find((s) => s.playerId === 'p1')).toMatchObject({ bonusMarkersVp: 1, largestNetworkOffices: 2 });
  });

  it('page 7: the 10th full city ends the game, after the link between Arnheim and Stendal has been paid', () => {
    let st = start();
    st.completedCityIds = Array.from({ length: 9 }, (_, i) => `full-${i}`);
    st.completedCitiesCount = 9;
    for (const id of ['arnheim', 'munster', 'minden', 'stendal']) st.cityOffices[id][0] = office('p1');
    st.players[0].desk.privilegium = 1;
    fill(st, 'minden-brunswick');
    st = claim(st, 'minden-brunswick', { kind: 'office', cityId: 'brunswick' });
    expect(st).toMatchObject({ phase: 'game-over', endKind: 'cities', eastWestWinners: ['p1'] });
    expect(st.players[0].vp).toBe(8);
  });

  it('pages 5, 7 and 8: the game ends with the claim that takes a marker when none is left to replace it', () => {
    let st = start();
    st.bonusStack = [];
    fill(st, 'osnabruck-bremen');
    st = claim(st, 'osnabruck-bremen', { kind: 'office', cityId: 'osnabruck' });
    expect(st).toMatchObject({ phase: 'game-over', endKind: 'markers' });

    // The last one in the pile is still placed, and the game goes on.
    st = start();
    st.bonusStack = st.bonusStack.slice(0, 1);
    fill(st, 'osnabruck-bremen');
    st = claim(st, 'osnabruck-bremen', { kind: 'none' });
    st = applyAction(st, { type: 'end-turn', playerId: 'p1' });
    expect(st.pendingPrompt?.kind).toBe('place-replacement-bonus');
    st = applyAction(st, { type: 'resolve-place-bonus', playerId: 'p1', routeId: getEligibleBonusPlacementRoutes(st)[0] });
    expect(st).toMatchObject({ phase: 'playing', activePlayerIndex: 1 });
  });

  it('page 7: after a tie the player who has improved Actions less is ahead, then the better network, then both win', () => {
    const tie = (change: (st: HansaState) => void) => {
      let st = start(3);
      st.bonusStack = [];
      st.players[1].vp = 1;
      change(st);
      fill(st, 'osnabruck-bremen');
      st = claim(st, 'osnabruck-bremen', { kind: 'none' });
      expect(st.finalScores?.[0].totalVp).toBe(st.finalScores?.[1].totalVp);
      return st.winnerIds;
    };
    expect(tie(() => {})).toEqual(['p1', 'p2']);
    expect(tie((st) => { st.players[0].desk.actions = 1; })).toEqual(['p2']);
    // Both have three points more: two for ruling a city, one for being connected there. Against three from the game.
    expect(tie((st) => { st.cityOffices.halle[0] = office('p2'); st.players[0].vp = 3; })).toEqual(['p2']);
  });

  it('page 4: whoever is pushed out gets free pieces from the stock, or from the supply when that is empty, and may refuse them', () => {
    let st = start();
    st.routeSpaces['emden-stade'][0] = office('p2', 'merchant');
    st.players[1].stockTraders = 1;
    const { supplyTraders } = st.players[1];
    st = applyAction(st, { type: 'displace-tradesman', playerId: 'p1', routeId: 'emden-stade', slotIndex: 0, myPieceType: 'trader', paymentTraders: 2, paymentMerchants: 0 });
    expect(st.pendingPrompt).toMatchObject({ remainingPieces: ['merchant', 'trader', 'trader'], fromSupply: 1 });
    expect(st.players[1]).toMatchObject({ stockTraders: 0, supplyTraders: supplyTraders - 1 });
    expect(() => applyAction(st, { type: 'decline-free-pieces', playerId: 'p2' })).toThrow();
    st = applyAction(st, { type: 'resolve-displace-relocate', playerId: 'p2', routeId: 'stade-hamburg', slotIndex: 0 });
    st = applyAction(st, { type: 'decline-free-pieces', playerId: 'p2' });
    expect(st.pendingPrompt).toBeNull();
    expect(st.players[1]).toMatchObject({ stockTraders: 1, supplyTraders });
  });

  it('page 6: the gold coin is in six cities on the map for 3, and in four on the other one', () => {
    const coins = (map: 'tight-3' | 'standard-4-5') => CITIES.filter((c) => getCityOfficeDefs(c, map).some((o) => o.firstOfficeVp)).map((c) => c.name).sort();
    expect(coins('tight-3')).toEqual(['Coellen', 'Groningen', 'Halle', 'Lübeck', 'Stade', 'Warburg']);
    expect(coins('standard-4-5')).toEqual(['Coellen', 'Groningen', 'Halle', 'Lübeck']);
  });
});

describe('Hansa Teutonica: what the table needs', () => {
  const start = () => createInitialState({ playerCount: 3, seed: 5, seats: makeSeats(3, false) });

  it('tells about every claim, also after somebody has linked Arnheim and Stendal', () => {
    let st = start();
    for (const id of ['arnheim', 'munster', 'minden', 'stendal']) st.cityOffices[id][0] = { ownerId: 'p1', pieceType: 'trader' };
    st.players[0].desk.privilegium = 1;
    st.actionsRemaining = 5;
    for (const id of ['minden-brunswick', 'coellen-warburg']) st.routeSpaces[id] = st.routeSpaces[id].map(() => ({ ownerId: 'p1', pieceType: 'merchant' }));
    st.routeSpaces['minden-brunswick'][0] = { ownerId: 'p1', pieceType: 'trader' };
    st = applyAction(st, { type: 'claim-route', playerId: 'p1', routeId: 'minden-brunswick' });
    st = applyAction(st, { type: 'resolve-claim-route', playerId: 'p1', choice: { kind: 'office', cityId: 'brunswick' } });
    expect(st.lastCutscene).toMatchObject({ id: 1, kind: 'east-west', vpDelta: 7 });
    st = applyAction(st, { type: 'claim-route', playerId: 'p1', routeId: 'coellen-warburg' });
    st = applyAction(st, { type: 'resolve-claim-route', playerId: 'p1', choice: { kind: 'coellen', coellenIndex: 1 } });
    expect(st.lastCutscene).toMatchObject({ id: 2, kind: 'coellen', vpDelta: 8 });
  });

  it('lets a piece keep its id on its way from road to road and into a city', () => {
    let st = start();
    const place = (routeId: string, slotIndex: number) => { st = applyAction(st, { type: 'place-tradesman', playerId: 'p1', routeId, slotIndex, pieceType: 'trader' }); };
    place('kampen-osnabruck', 0);
    place('emden-stade', 1);
    const [first, second] = [st.routeSpaces['kampen-osnabruck'][0]!.id, st.routeSpaces['emden-stade'][1]!.id];
    expect(first).not.toBe(second);
    st.actionsRemaining = 5;
    st = applyAction(st, { type: 'move-tradesmen', playerId: 'p1', moves: [{ fromRouteId: 'emden-stade', fromSlotIndex: 1, toRouteId: 'kampen-osnabruck', toSlotIndex: 1 }] });
    expect(st.routeSpaces['kampen-osnabruck'][1]?.id).toBe(second);
    st = applyAction(st, { type: 'claim-route', playerId: 'p1', routeId: 'kampen-osnabruck' });
    expect(st.pendingPrompt).toMatchObject({ routePieceIds: [first, second] });
    st = applyAction(st, { type: 'resolve-claim-route', playerId: 'p1', choice: { kind: 'office', cityId: 'osnabruck' } });
    expect(st.cityOffices.osnabruck[0]?.id).toBe(second);

    st = applyAction(st, { type: 'place-tradesman', playerId: 'p1', routeId: 'emden-stade', slotIndex: 0, pieceType: 'trader' });
    const { id } = st.routeSpaces['emden-stade'][0]!;
    st = applyAction(st, { type: 'end-turn', playerId: 'p1' });
    st = applyAction(st, { type: 'displace-tradesman', playerId: 'p2', routeId: 'emden-stade', slotIndex: 0, myPieceType: 'trader', paymentTraders: 1, paymentMerchants: 0 });
    st = applyAction(st, { type: 'resolve-displace-relocate', playerId: 'p1', routeId: 'stade-hamburg', slotIndex: 2 });
    expect(st.routeSpaces['stade-hamburg'][2]?.id).toBe(id);
  });

  it('lets the computer play for somebody who is away, even in the middle of their choice, until they are back', () => {
    let st = start();
    st.routeSpaces['kampen-osnabruck'] = [{ ownerId: 'p1', pieceType: 'trader' }, { ownerId: 'p1', pieceType: 'trader' }];
    st = applyAction(st, { type: 'claim-route', playerId: 'p1', routeId: 'kampen-osnabruck' });
    st = applyAction(st, { type: 'stand-in', playerId: 'p1', on: true });
    expect(st.players[0]).toMatchObject({ ai: true, standIn: true });
    expect(applyAction(st, { type: 'stand-in', playerId: 'p1', on: true })).toBe(st);
    st = playComputerStep(st);
    expect(st.pendingPrompt).toBeNull();
    st = applyAction(st, { type: 'stand-in', playerId: 'p1', on: false });
    expect(st.players[0].ai).toBe(false);
    expect(st.players[0].standIn).toBeUndefined();
  });

  it('lets a late friend take over from a computer player, with a name of their own', () => {
    let st = createInitialState({ playerCount: 3, seed: 5, seats: makeSeats(3, true) });
    st = applyAction(st, { type: 'take-over', playerId: 'p2', name: 'Guild 1' });
    expect(st.players[1]).toMatchObject({ name: 'Guild 1 2', ai: false });
    expect(applyAction(st, { type: 'take-over', playerId: 'p2', name: 'Ida' })).toBe(st);
    expect(st.log[st.log.length - 1]).toMatchObject({ who: 'Guild 1 2', text: 'took over from Guild 2.' });
  });

  it('goes on with a match that was saved before pieces had ids and claims were finished first', () => {
    let st = createInitialState({ playerCount: 4, seed: 77, seats: makeSeats(4, true) });
    for (let i = 0; i < 90; i++) st = playComputerStep(st);
    const old: HansaState = JSON.parse(JSON.stringify(st, (key, value) => (
      ['id', 'pieceId', 'routePieceIds', 'remainingIds', 'pushedWaits', 'fromSupply', 'rulers', 'who', 'pieceCounter', 'originSlotIndex'].includes(key) && !/^(p\d|bm-)/.test(String(value)) ? undefined : value
    )));
    let moves = 0;
    for (st = old; st.phase === 'playing' && moves < 2500; moves++) st = playComputerStep(st);
    expect(st.phase).toBe('game-over');
  });

  it('never lets the computer stand still, whatever happens to a seat', () => {
    let st = start();
    st = applyAction(st, { type: 'place-tradesman', playerId: 'p1', routeId: 'kampen-osnabruck', slotIndex: 0, pieceType: 'trader' });
    st = applyAction(st, { type: 'end-turn', playerId: 'p1' });
    st = applyAction(st, { type: 'displace-tradesman', playerId: 'p2', routeId: 'kampen-osnabruck', slotIndex: 0, myPieceType: 'trader', paymentTraders: 1, paymentMerchants: 0 });
    expect(getActingPlayerId(st)).toBe('p1');
    for (const p of st.players) st = applyAction(st, { type: 'stand-in', playerId: p.id, on: true });
    let moves = 0;
    for (; st.phase === 'playing' && moves < 2500; moves++) {
      const next = playComputerStep(st);
      expect(next).not.toBe(st);
      st = next;
    }
    expect(st.phase).toBe('game-over');
  });

  it('records who acted and whose turn it was on each log entry', () => {
    let st = createInitialState({
      playerCount: 3, seed: 5,
      seats: ['Ann', 'Ben', 'Cleo'].map((name, i) => ({ name, ai: false, colorId: PLAYER_COLOR_ORDER[i] })),
    });
    st = applyAction(st, { type: 'place-tradesman', playerId: 'p1', routeId: 'kampen-osnabruck', slotIndex: 0, pieceType: 'trader' });
    expect(st.log[st.log.length - 1]).toMatchObject({ playerId: 'p1', turnOf: 'p1', by: undefined });
    st = applyAction(st, { type: 'end-turn', playerId: 'p1' });
    st = applyAction(st, { type: 'displace-tradesman', playerId: 'p2', routeId: 'kampen-osnabruck', slotIndex: 0, myPieceType: 'trader', paymentTraders: 1, paymentMerchants: 0 });
    expect(st.log[st.log.length - 1]).toMatchObject({ playerId: 'p2', targetId: 'p1', turnOf: 'p2', by: undefined });
    st = applyAction(st, { type: 'resolve-displace-relocate', playerId: 'p1', routeId: 'emden-osnabruck', slotIndex: 0 });
    expect(st.log[st.log.length - 1]).toMatchObject({ playerId: 'p1', turnOf: 'p2', by: undefined });
    st = applyAction(st, { type: 'stand-in', playerId: 'p2', on: true });
    expect(st.log[st.log.length - 1]).toMatchObject({ playerId: 'p2', turnOf: undefined, by: undefined });
    st = applyAction(st, { type: 'stand-in', playerId: 'p1', on: true });
    st = playComputerStep(st);
    expect(st.log[st.log.length - 1]).toMatchObject({ playerId: 'p1', turnOf: undefined, by: 'computer' });
    st = applyAction(st, { type: 'stand-in', playerId: 'p2', on: false });
    expect(st.log[st.log.length - 1]).toMatchObject({ playerId: 'p2', turnOf: 'p2', by: undefined });
    st.cityOffices.gottingen[0] = { ownerId: 'p2', pieceType: 'trader' };
    st.routeSpaces['warburg-gottingen'] = Array.from({ length: ROUTE_BY_ID['warburg-gottingen'].spaces }, () => ({ ownerId: 'p1', pieceType: 'trader' }));
    st = applyAction(st, { type: 'stand-in', playerId: 'p1', on: false });
    st = applyAction(st, { type: 'stand-in', playerId: 'p2', on: true });
    st.actionsRemaining = 1;
    st = { ...st, activePlayerIndex: 0, pendingPrompt: null };
    st = applyAction(st, { type: 'claim-route', playerId: 'p1', routeId: 'warburg-gottingen' });
    expect(st.log[st.log.length - 1]).toMatchObject({ playerId: 'p2', turnOf: 'p1', by: undefined });
  });
});
