import { describe, expect, it } from 'vitest';
import {
  buildCityBuilding,
  canBuildBuilding,
  canPassOptionalWharf,
  computeScores,
  confirmMayorPlacement,
  createPuertoRicoGame,
  getBuildingCost,
  getLegalShipments,
  getTradePrice,
  pickCraftsmanBonusGood,
  resolveCaptainStorage,
  runAiStep,
  selectRole,
  sellGoodInTrader,
  shipGoodsInCaptain,
  takeSettlerTile,
  toggleBuildingColonist,
  toggleIslandColonist,
  useHaciendaAction,
} from './puertoRicoEngine';

function makeRng(seed = 42): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

describe('Puerto Rico Official Engine (Workshop 421072314 Rules)', () => {
  it('sets up 2P, 3P, 4P, and 5P matches with exact official counts', () => {
    // 2P official variant
    const s2 = createPuertoRicoGame(
      { players: [{ name: 'A' }, { name: 'B' }] },
      makeRng(1)
    );
    expect(s2.vpPool).toBe(65);
    expect(s2.colonistSupply).toBe(40);
    expect(s2.colonistShip).toBe(2);
    expect(s2.players.map((p) => p.doubloons)).toEqual([3, 3]);
    expect(s2.players.map((p) => p.island[0].kind)).toEqual(['indigo', 'corn']);
    expect(s2.cargoShips.map((c) => c.capacity)).toEqual([4, 6]);
    expect(s2.quarriesRemaining).toBe(5);
    expect(s2.faceUpPlantations).toHaveLength(3);
    expect(s2.availableRoles).toHaveLength(7); // all except 2nd prospector
    expect(s2.buildingSupply.small_indigo_plant).toBe(2);
    expect(s2.buildingSupply.small_market).toBe(1);

    // 3P standard
    const s3 = createPuertoRicoGame(
      { players: [{ name: 'A' }, { name: 'B' }, { name: 'C' }] },
      makeRng(2)
    );
    expect(s3.vpPool).toBe(75);
    expect(s3.colonistSupply).toBe(55);
    expect(s3.players.map((p) => p.doubloons)).toEqual([2, 2, 2]);
    expect(s3.players.map((p) => p.island[0].kind)).toEqual(['indigo', 'indigo', 'corn']);
    expect(s3.cargoShips.map((c) => c.capacity)).toEqual([4, 5, 6]);
    expect(s3.availableRoles).toHaveLength(6); // no prospectors in 3P!
    expect(s3.buildingSupply.small_indigo_plant).toBe(4);
    expect(s3.buildingSupply.small_market).toBe(2);

    // 4P & 5P
    const s4 = createPuertoRicoGame(
      { players: [{ name: 'A' }, { name: 'B' }, { name: 'C' }, { name: 'D' }] },
      makeRng(3)
    );
    expect(s4.vpPool).toBe(100);
    expect(s4.colonistSupply).toBe(75);
    expect(s4.cargoShips.map((c) => c.capacity)).toEqual([5, 6, 7]);
    expect(s4.availableRoles).toHaveLength(7);

    const s5 = createPuertoRicoGame(
      { players: [{ name: 'A' }, { name: 'B' }, { name: 'C' }, { name: 'D' }, { name: 'E' }] },
      makeRng(4)
    );
    expect(s5.vpPool).toBe(122);
    expect(s5.colonistSupply).toBe(95);
    expect(s5.cargoShips.map((c) => c.capacity)).toEqual([6, 7, 8]);
    expect(s5.availableRoles).toHaveLength(8);
  });

  it('enforces Settler (Quarry privilege, Hacienda, Hospice), Builder (Quarry column caps, University), and Mayor staffing', () => {
    const rng = makeRng(10);
    let st = createPuertoRicoGame(
      { players: [{ name: 'P1' }, { name: 'P2' }, { name: 'P3' }] },
      rng
    );

    // Give P1 Hacienda + Hospice (staffed) and 10 doubloons
    st.players[0].buildings.push(
      { uid: 'b_hac', buildingId: 'hacienda', colonists: 1 },
      { uid: 'b_hos', buildingId: 'hospice', colonists: 1 }
    );
    st.players[0].doubloons = 10;

    // P1 chooses Settler -> uses Hacienda blind draw (gets free Hospice colonist!), then takes Quarry (privilege + Hospice colonist!)
    st = selectRole(st, 0, 'settler', rng);
    expect(st.phase).toBe('settler');
    const colBefore = st.colonistSupply;
    st = useHaciendaAction(st, 0, rng);
    expect(st.players[0].island).toHaveLength(2);
    expect(st.players[0].island[1].colonists).toBe(1);
    expect(st.colonistSupply).toBe(colBefore - 1);

    st = takeSettlerTile(st, 0, { kind: 'quarry' }, rng);
    expect(st.players[0].island).toHaveLength(3);
    expect(st.players[0].island[2].kind).toBe('quarry');
    expect(st.players[0].island[2].colonists).toBe(1);
    expect(st.quarriesRemaining).toBe(7);

    // P2 & P3 settle
    st = takeSettlerTile(st, 1, { kind: 'plantation', displayIndex: 0 }, rng);
    st = takeSettlerTile(st, 2, { kind: 'pass' }, rng);
    expect(st.phase).toBe('select_role');
    expect(st.faceUpPlantations).toHaveLength(4); // refreshed to N+1

    // P2 chooses Builder -> check P1's Quarry discount capped by column!
    // Give P1 3 staffed quarries + University
    st.players[0].island.push(
      { uid: 'q2', kind: 'quarry', colonists: 1 },
      { uid: 'q3', kind: 'quarry', colonists: 1 }
    );
    st.players[0].buildings.push({ uid: 'b_uni', buildingId: 'university', colonists: 1 });
    st = selectRole(st, 1, 'builder', rng);
    expect(st.phase).toBe('builder');
    // P2 is chooser -> gets -1 privilege on Small Indigo Plant (cost 1 -> 0)
    expect(getBuildingCost(st, 1, 'small_indigo_plant')).toBe(0);
    st = buildCityBuilding(st, 1, 'small_indigo_plant', rng);
    st = buildCityBuilding(st, 2, null, rng);

    // Now P1 builds: Small Market (col 1, cost 1) -> Quarry discount capped at 1 -> cost 0!
    expect(getBuildingCost(st, 0, 'small_market')).toBe(0);
    // Factory (col 3, cost 7) -> 3 quarries discount 3 -> cost 4!
    expect(getBuildingCost(st, 0, 'factory')).toBe(4);
    expect(canBuildBuilding(st, 0, 'factory')).toBe(true);
    st = buildCityBuilding(st, 0, 'factory', rng);
    // University placed 1 free colonist on Factory!
    const fac = st.players[0].buildings.find((b) => b.buildingId === 'factory');
    expect(fac?.colonists).toBe(1);
    expect(st.players[0].doubloons).toBe(6);

    // P3 chooses Mayor -> distributes Colonist Ship + 1 chooser bonus, refills ship!
    st = selectRole(st, 2, 'mayor', rng);
    expect(st.phase).toBe('mayor');
    expect(st.players[2].sanJuanColonists).toBe(2); // 1 bonus + 1 from 3-colonist ship
    // Toggle colonist onto P3's corn tile
    const cornUid = st.players[2].island[0].uid;
    st = toggleIslandColonist(st, 2, cornUid);
    expect(st.players[2].island[0].colonists).toBe(1);
    st = confirmMayorPlacement(st, 2, rng);
    // P1 & P2 confirm mayor
    const smUid = st.players[0].buildings[0].uid;
    st = toggleBuildingColonist(st, 0, smUid, -1);
    st = toggleBuildingColonist(st, 0, smUid, 1);
    st = confirmMayorPlacement(st, 0, rng);
    st = confirmMayorPlacement(st, 1, rng);

    // End of Round 1 (3 roles chosen in 3P) -> Round 2, Governor rotates to P2, +1 Doubloon on unchosen roles!
    expect(st.round).toBe(2);
    expect(st.governorIndex).toBe(1);
    expect(st.roleDoubloons.craftsman).toBe(1);
    expect(st.roleDoubloons.trader).toBe(1);
    expect(st.roleDoubloons.captain).toBe(1);
    expect(st.roleDoubloons.settler).toBe(0);
  });

  it('resolves Craftsman (Factory + Chooser bonus), Trader (Markets + Office), and Captain (Harbor, Wharf, Spoilage)', () => {
    const rng = makeRng(20);
    let st = createPuertoRicoGame(
      { players: [{ name: 'P1' }, { name: 'P2' }, { name: 'P3' }] },
      rng
    );

    // Set up P1 with staffed Corn, Indigo + Small Indigo Plant, Sugar + Small Sugar Mill, Factory, Large Market, Harbor, Wharf, Small Warehouse
    st.players[0].island = [
      { uid: 'i1', kind: 'corn', colonists: 1 },
      { uid: 'i2', kind: 'indigo', colonists: 1 },
      { uid: 'i3', kind: 'sugar', colonists: 1 },
    ];
    st.players[0].buildings = [
      { uid: 'b1', buildingId: 'small_indigo_plant', colonists: 1 },
      { uid: 'b2', buildingId: 'small_sugar_mill', colonists: 1 },
      { uid: 'b3', buildingId: 'factory', colonists: 1 },
      { uid: 'b4', buildingId: 'large_market', colonists: 1 },
      { uid: 'b5', buildingId: 'harbor', colonists: 1 },
      { uid: 'b6', buildingId: 'wharf', colonists: 1 },
      { uid: 'b7', buildingId: 'small_warehouse', colonists: 1 },
    ];

    // 1. Craftsman -> P1 produces 1 corn, 1 indigo, 1 sugar (3 types -> Factory +2 Doubloons!) + chooses bonus Sugar!
    const coinsBefore = st.players[0].doubloons;
    st = selectRole(st, 0, 'craftsman', rng);
    expect(st.players[0].goods).toEqual({ corn: 1, indigo: 1, sugar: 1, tobacco: 0, coffee: 0 });
    expect(st.players[0].doubloons).toBe(coinsBefore + 2); // Factory bonus for 3 types
    expect(st.craftsmanMeta?.awaitingChooserBonus).toBe(true);
    st = pickCraftsmanBonusGood(st, 0, 'sugar', rng);
    expect(st.players[0].goods.sugar).toBe(2);
    expect(st.phase).toBe('select_role');

    // 2. Trader -> P2 picks Trader (no goods -> skipped), P3 skipped, P1 sells Sugar (base 2 + Large Market 2 = 4💰)
    st = selectRole(st, 1, 'trader', rng);
    expect(st.activePlayerIndex).toBe(0);
    expect(getTradePrice(st, 0, 'sugar')).toBe(4);
    const coinsPreTrade = st.players[0].doubloons;
    st = sellGoodInTrader(st, 0, 'sugar', rng);
    expect(st.players[0].doubloons).toBe(coinsPreTrade + 4);
    expect(st.tradingHouse).toEqual(['sugar']);
    expect(st.phase).toBe('select_role');

    // 3. Captain -> P3 picks Captain; give P1 2 corn + 2 indigo + 2 tobacco to test Harbor + Wharf + Small Warehouse spoilage!
    st.players[0].goods = { corn: 2, indigo: 2, sugar: 0, tobacco: 2, coffee: 0 };
    st.players[2].goods = { corn: 1, indigo: 0, sugar: 0, tobacco: 0, coffee: 0 };
    st = selectRole(st, 2, 'captain', rng);
    expect(st.phase).toBe('captain');
    // P3 ships 1 corn on ship_4 -> 1 + 1 (Captain privilege) = 2 VP!
    const p3Opts = getLegalShipments(st, 2);
    st = shipGoodsInCaptain(st, 2, 'corn', p3Opts[0].target, rng);
    expect(st.players[2].vpChips).toBe(2);

    // P1 ships 2 corn onto same ship_4 (2 + 1 Harbor = 3 VP)
    const ship4Id = st.cargoShips[0].id;
    st = shipGoodsInCaptain(st, 0, 'corn', ship4Id, rng);
    expect(st.players[0].vpChips).toBe(3);

    // P1 ships 2 indigo via Wharf (2 + 1 Harbor = 3 VP)
    st = shipGoodsInCaptain(st, 0, 'indigo', 'wharf', rng);
    expect(st.players[0].vpChips).toBe(6);

    // P1 ships 2 tobacco onto ship_5 (2 + 1 Harbor = 3 VP)
    const ship5Id = st.cargoShips[1].id;
    st = shipGoodsInCaptain(st, 0, 'tobacco', ship5Id, rng);
    expect(st.players[0].vpChips).toBe(9);
    expect(st.phase).toBe('select_role'); // all shipped cleanly!

    // Test Spoilage Storage explicitly when player has leftover barrels
    st.players[0].goods = { corn: 0, indigo: 3, sugar: 2, tobacco: 0, coffee: 0 };
    // Fill all ships so nobody can ship!
    st.cargoShips.forEach((s) => {
      s.good = 'coffee';
      s.count = s.capacity;
    });
    st.players[0].buildings = st.players[0].buildings.filter((b) => b.buildingId !== 'wharf');
    st = selectRole(st, 1, 'captain', rng);
    expect(st.captainMeta?.inStorageSubphase).toBe(true);
    // Keep all 3 indigo in Small Warehouse + 1 sugar in Windrose -> 1 sugar spoils!
    st = resolveCaptainStorage(st, 0, ['indigo'], 'sugar', rng);
    expect(st.players[0].goods.indigo).toBe(3);
    expect(st.players[0].goods.sugar).toBe(1);
  });

  it('scores all 5 Large Violet Buildings accurately and completes full AI games without stalling', () => {
    const rng = makeRng(99);
    const st = createPuertoRicoGame(
      { players: [{ name: 'Bot 1', isAi: true }, { name: 'Bot 2', isAi: true }, { name: 'Bot 3', isAi: true }] },
      rng
    );

    // Verify large building scoring math on P1
    const p = st.players[0];
    p.vpChips = 13; // Customs House: floor(13/4) = 3
    p.sanJuanColonists = 2;
    p.island = Array.from({ length: 11 }, (_, i) => ({
      uid: `t_${i}`,
      kind: 'corn' as const,
      colonists: 1 as const,
    })); // Residence (11 tiles) = 6 VP
    p.buildings = [
      { uid: 'b1', buildingId: 'small_indigo_plant', colonists: 1 }, // 1 VP, Guild Hall +1
      { uid: 'b2', buildingId: 'indigo_plant', colonists: 2 }, // 2 VP, Guild Hall +2
      { uid: 'b3', buildingId: 'guild_hall', colonists: 1 }, // 4 VP (+3)
      { uid: 'b4', buildingId: 'residence', colonists: 1 }, // 4 VP (+6)
      { uid: 'b5', buildingId: 'fortress', colonists: 1 }, // 4 VP
      { uid: 'b6', buildingId: 'customs_house', colonists: 1 }, // 4 VP (+3)
      { uid: 'b7', buildingId: 'city_hall', colonists: 1 }, // 4 VP (+5 violet buildings!)
    ];
    // Total colonists = 2 (SJ) + 11 (island) + 8 (buildings) = 21 -> Fortress: floor(21/3) = 7!
    const scores = computeScores(st);
    const p1Score = scores.find((s) => s.playerIndex === 0)!;
    expect(p1Score.vpChips).toBe(13);
    expect(p1Score.buildingVp).toBe(23);
    expect(p1Score.largeBuildingBonusVp).toBe(3 + 6 + 7 + 3 + 5); // 24
    expect(p1Score.totalVp).toBe(60);

    // Simulate a complete 3-AI game end-to-end!
    let sim = createPuertoRicoGame(
      { players: [{ name: 'AI 1', isAi: true }, { name: 'AI 2', isAi: true }, { name: 'AI 3', isAi: true }] },
      makeRng(123)
    );
    let safety = 0;
    while (sim.phase !== 'game_over' && safety < 2500) {
      const next = runAiStep(sim, rng);
      expect(next).not.toBe(sim); // AI must always make progress!
      sim = next;
      safety += 1;
    }
    expect(sim.phase).toBe('game_over');
    expect(sim.finalScores).not.toBeNull();
    expect(sim.winnerIndices.length).toBeGreaterThanOrEqual(1);
  });

  it('allows passing optional Private Wharf ONLY when 0 public Cargo Ship options exist', () => {
    const rng = makeRng(303);
    let st = createPuertoRicoGame(
      { players: [{ name: 'P1' }, { name: 'P2' }, { name: 'P3' }] },
      rng
    );

    // Give P1 an active Wharf and 3 Coffee; give P2 & P3 0 goods
    st.players[0].buildings = [{ uid: 'b_wharf', buildingId: 'wharf', colonists: 1 }];
    st.players[0].goods = { corn: 0, indigo: 0, sugar: 0, tobacco: 0, coffee: 3 };

    // Case 1: An empty public Cargo Ship is available -> shipping on public Cargo Ship is MANDATORY!
    st = selectRole(st, 0, 'captain', rng);
    expect(st.phase).toBe('captain');
    expect(canPassOptionalWharf(st, 0)).toBe(false);
    const rejectedPass = shipGoodsInCaptain(st, 0, null, 'pass_wharf', rng);
    expect(rejectedPass).toBe(st); // Rejected because public Cargo Ship is available!

    // Case 2: All 3 public Cargo Ships carry Corn/Indigo/Sugar -> ONLY Wharf options exist -> 'pass_wharf' is LEGAL!
    st.cargoShips[0].good = 'corn';
    st.cargoShips[0].count = 1;
    st.cargoShips[1].good = 'indigo';
    st.cargoShips[1].count = 1;
    st.cargoShips[2].good = 'sugar';
    st.cargoShips[2].count = 1;

    expect(canPassOptionalWharf(st, 0)).toBe(true);
    const passed = shipGoodsInCaptain(st, 0, null, 'pass_wharf', rng);
    expect(passed).not.toBe(st);
    // P1 kept their 3 Coffee (did NOT ship via Wharf) and enters Storage subphase cleanly
    expect(passed.players[0].goods.coffee).toBe(3);
    expect(passed.captainMeta?.inStorageSubphase).toBe(true);
    expect(passed.captainMeta?.wharfUsedBy).not.toContain(0);
  });

  it('prompts human Choosers for 1-option Craftsman privilege instead of silently auto-resolving', () => {
    const rng = makeRng(404);
    let st = createPuertoRicoGame(
      { players: [{ name: 'Human P1', isAi: false }, { name: 'P2', isAi: false }, { name: 'P3', isAi: false }] },
      rng
    );

    // P1 produces ONLY 1 good type (Corn)
    st.players[0].island = [{ uid: 'c1', kind: 'corn', colonists: 1 }];
    st.players[0].buildings = [];

    st = selectRole(st, 0, 'craftsman', rng);
    expect(st.phase).toBe('craftsman');
    expect(st.craftsmanMeta?.awaitingChooserBonus).toBe(true);
    expect(st.players[0].goods.corn).toBe(1); // Bonus NOT silently granted yet

    st = pickCraftsmanBonusGood(st, 0, 'corn', rng);
    expect(st.players[0].goods.corn).toBe(2);
    expect(st.phase).toBe('select_role');

    // Verify AI Chooser with 1 eligible good still auto-resolves cleanly
    let aiSt = createPuertoRicoGame(
      { players: [{ name: 'AI P1', isAi: true }, { name: 'AI P2', isAi: true }, { name: 'AI P3', isAi: true }] },
      rng
    );
    aiSt.players[0].island = [{ uid: 'c1', kind: 'corn', colonists: 1 }];
    aiSt.players[0].buildings = [];
    aiSt = selectRole(aiSt, 0, 'craftsman', rng);
    expect(aiSt.phase).toBe('select_role');
    expect(aiSt.players[0].goods.corn).toBe(2);
  });

  it('rejects illegal actions cleanly (wrong player, unaffordable build, duplicate trading house good)', () => {
    const rng = makeRng(505);
    let st = createPuertoRicoGame(
      { players: [{ name: 'P1' }, { name: 'P2' }, { name: 'P3' }] },
      rng
    );

    // Wrong player cannot choose role
    expect(selectRole(st, 1, 'settler', rng)).toBe(st);

    // P1 chooses Builder, cannot afford Factory (cost 7 - 1 = 6 with only 2 doubloons)
    st = selectRole(st, 0, 'builder', rng);
    expect(canBuildBuilding(st, 0, 'factory')).toBe(false);
    expect(buildCityBuilding(st, 0, 'factory', rng)).toBe(st);
    // Wrong player cannot build out of turn
    expect(buildCityBuilding(st, 1, 'small_indigo_plant', rng)).toBe(st);

    // Duplicate good in Trading House cannot be sold without Office
    let tr = createPuertoRicoGame(
      { players: [{ name: 'P1' }, { name: 'P2' }, { name: 'P3' }] },
      makeRng(506)
    );
    tr.tradingHouse = ['corn'];
    tr.players[0].goods.corn = 2;
    tr.players[0].buildings = [];
    tr = selectRole(tr, 0, 'trader', rng);
    expect(sellGoodInTrader(tr, 0, 'corn', rng)).toBe(tr);
  });

  it('grants Prospector doubloon immediately in 4P without entering a subphase', () => {
    const rng = makeRng(606);
    let st = createPuertoRicoGame(
      { players: [{ name: 'P1' }, { name: 'P2' }, { name: 'P3' }, { name: 'P4' }] },
      rng
    );
    const before = st.players[0].doubloons;
    st = selectRole(st, 0, 'prospector_1', rng);
    expect(st.players[0].doubloons).toBe(before + 1);
    expect(st.phase).toBe('select_role');
    expect(st.activePlayerIndex).toBe(1);
    expect(st.availableRoles).not.toContain('prospector_1');
  });

  it('triggers game end deterministically when VP pool runs dry and preserves identical seed replays', () => {
    const playSeed = (seed: number) => {
      const r = makeRng(seed);
      let s = createPuertoRicoGame(
        { players: [{ name: 'A', isAi: true }, { name: 'B', isAi: true }, { name: 'C', isAi: true }] },
        r
      );
      let steps = 0;
      while (s.phase !== 'game_over' && steps < 2500) {
        s = runAiStep(s, r);
        steps += 1;
      }
      return { phase: s.phase, finalScores: s.finalScores, winners: s.winnerIndices, round: s.round };
    };
    const a = playSeed(777);
    const b = playSeed(777);
    expect(a.phase).toBe('game_over');
    expect(a).toEqual(b);

    // Direct VP pool exhaustion ends the game at end of round
    const rng = makeRng(808);
    let st = createPuertoRicoGame(
      { players: [{ name: 'P1' }, { name: 'P2' }, { name: 'P3' }] },
      rng
    );
    st.vpPool = 1;
    st.players[0].goods.corn = 2;
    st.availableRoles = st.availableRoles.filter((r) => r !== 'settler' && r !== 'mayor');
    st.rolesChosenThisRound = 2; // Captain is the 3rd (final) role of the round
    st = selectRole(st, 0, 'captain', rng);
    const opts = getLegalShipments(st, 0);
    st = shipGoodsInCaptain(st, 0, 'corn', opts[0].target, rng);
    expect(st.vpPool).toBe(0);
    expect(st.endGameTriggered).toBe(true);
    expect(st.phase).toBe('game_over');
    expect(st.finalScores).not.toBeNull();
  });

  it('allows selling duplicate goods in Trading House with active Office and stacks Large Market', () => {
    const rng = makeRng(909);
    let st = createPuertoRicoGame(
      { players: [{ name: 'P1' }, { name: 'P2' }, { name: 'P3' }] },
      rng
    );
    st.tradingHouse = ['coffee'];
    st.players[0].goods.coffee = 1;
    st.players[0].buildings = [
      { uid: 'b_off', buildingId: 'office', colonists: 1 },
      { uid: 'b_lm', buildingId: 'large_market', colonists: 1 },
    ];
    st = selectRole(st, 0, 'trader', rng);
    // Coffee base price 4 + Large Market 2 + Trader Chooser privilege 1 = 7 doubloons
    expect(getTradePrice(st, 0, 'coffee')).toBe(7);
    const before = st.players[0].doubloons;
    st = sellGoodInTrader(st, 0, 'coffee', rng);
    expect(st.players[0].doubloons).toBe(before + 7);
    expect(st.tradingHouse).toEqual(['coffee', 'coffee']);
  });

  it('triggers end game when a player fills all 12 City Spaces', () => {
    const rng = makeRng(910);
    let st = createPuertoRicoGame(
      { players: [{ name: 'P1' }, { name: 'P2' }, { name: 'P3' }] },
      rng
    );
    // Fill 10 spaces (5 x 2-space buildings? use 10 unique 1-space buildings)
    st.players[0].buildings = [
      'small_indigo_plant', 'small_sugar_mill', 'small_market', 'hacienda', 'construction_hut',
      'small_warehouse', 'hospice', 'office', 'large_market', 'large_warehouse',
    ].map((id, i) => ({ uid: `b${i}`, buildingId: id as any, colonists: 0 }));
    st.players[0].doubloons = 20;
    st = selectRole(st, 0, 'builder', rng);
    st = buildCityBuilding(st, 0, 'guild_hall', rng); // 2 spaces -> 12/12!
    expect(st.endGameTriggered).toBe(true);
  });

  it('spoils excess non-warehoused barrels back into the supply during Captain storage', () => {
    const rng = makeRng(911);
    let st = createPuertoRicoGame(
      { players: [{ name: 'P1' }, { name: 'P2' }, { name: 'P3' }] },
      rng
    );
    st.players[0].buildings = [];
    st.players[0].goods = { corn: 3, indigo: 2, sugar: 0, tobacco: 0, coffee: 0 };
    st.cargoShips.forEach((s) => { s.good = 'coffee'; s.count = s.capacity; });
    const cornSupplyBefore = st.goodsSupply.corn;
    const indigoSupplyBefore = st.goodsSupply.indigo;
    st = selectRole(st, 0, 'captain', rng);
    expect(st.captainMeta?.inStorageSubphase).toBe(true);
    // Keep only 1 Indigo barrel in windrose -> all 3 Corn and 1 Indigo spoil back to supply
    st = resolveCaptainStorage(st, 0, [], 'indigo', rng);
    expect(st.players[0].goods).toEqual({ corn: 0, indigo: 1, sugar: 0, tobacco: 0, coffee: 0 });
    expect(st.goodsSupply.corn).toBe(cornSupplyBefore + 3);
    expect(st.goodsSupply.indigo).toBe(indigoSupplyBefore + 1);
  });
});
