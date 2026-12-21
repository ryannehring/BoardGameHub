import { describe, expect, it } from 'vitest';
import { executeCorpBotTurn, takeAiDrillerStep } from './ai';
import { CGE_RULES, getDrillerCardDef, MINERAL_INFO } from './data';
import {
  activateMechTorso,
  breakBarrier,
  buyShopCard,
  completeUpkeep,
  convertFuelToDrill,
  convertFuelToMove,
  createDrillersGame,
  discardHandCardForCredits,
  drillCorridor,
  finishOperations,
  finishSurfacing,
  getActivePlayer,
  getAvailableBatteryTiles,
  getCargoCap,
  getFuelCap,
  getHoldFuelCost,
  getMineralSellPrice,
  getTopDeckCard,
  mineMineral,
  moveMech,
  playCardForEffect,
  playCardForFuel,
  repairCard,
  sellAllMineralsOnSurface,
  sellMineral,
  takeEmergencyDamage,
  toggleHoldCard,
  upgradeMechGauge,
  useShopRefreshTile,
} from './engine';

describe('Drillers (Official CGE Rules) Engine', () => {
  it('starts with 10/10 Fuel, 9-card deck (Mech Torso drawn in opening hand), top-of-deck Card Stand, 6 floors, and MAYDAY Bot in solo mode', () => {
    const state = createDrillersGame({
      players: [{ id: 'p1', name: 'Solo Pilot', mechId: 'titan' }],
      settings: { soloDifficulty: 2 },
      seed: 101,
    });

    expect(state.players).toHaveLength(2);
    expect(state.players[1].isCorpBot).toBe(true);
    expect(state.players[1].name).toContain('MAYDAY');
    expect(state.damageSupply).toBe(CGE_RULES.damageDeckSize);

    const p1 = state.players[0];
    expect(p1.fuel).toBe(10);
    expect(getFuelCap(p1)).toBe(10);
    expect(getCargoCap(p1)).toBe(3);
    expect(p1.hand).toHaveLength(3);
    expect(p1.deck).toHaveLength(6);
    expect(p1.hand[0].defId).toBe('start-torso');
    expect(getTopDeckCard(p1)).not.toBeNull();
    expect(p1.shopRefreshReady).toBe(true);

    // Starter deck contains exactly 1 Damage card across hand + deck
    const allStarterCards = [...p1.hand, ...p1.deck];
    expect(allStarterCards).toHaveLength(9);
    expect(allStarterCards.filter((c) => c.defId === 'card-damage')).toHaveLength(1);

    expect(state.floors).toHaveLength(6);
    expect(state.floors[0].revealed).toBe(true);
    expect(state.floors[1].revealed).toBe(true);
    expect(state.floors[2].revealed).toBe(false);
    expect(state.basicShop).toHaveLength(4);
    expect(state.advancedShop).toHaveLength(3);
    expect(state.advancedShopExpanded).toBe(false);
  });

  it('supports default -3/-4 Fuel conversions, multi-use cards, Torso abilities, and 1/turn Reactor Overdrive (+3 Fuel)', () => {
    let state = createDrillersGame({
      players: [
        { id: 'p1', name: 'P1', mechId: 'titan' },
        { id: 'p2', name: 'P2', mechId: 'strider' },
      ],
      seed: 202,
    });

    // Starts at 10 Fuel -> default -3 Fuel -> +1 Move (7 Fuel), -4 Fuel -> +1 Drill (3 Fuel)
    state = convertFuelToMove(state);
    expect(getActivePlayer(state).fuel).toBe(7);
    expect(state.pool.moves).toBe(1);

    state = convertFuelToDrill(state);
    expect(getActivePlayer(state).fuel).toBe(3);
    expect(state.pool.drills).toBe(1);

    // Cannot convert if insufficient fuel (3 < 4)
    const blockedDrill = convertFuelToDrill(state);
    expect(blockedDrill).toBe(state);

    // Multi-use card play
    const p1 = getActivePlayer(state);
    p1.fuel = 4;
    p1.hand = [
      { uid: 'h1', defId: 'start-thruster' }, // burn +2F | play -2F -> +2 Moves
      { uid: 'h2', defId: 'start-auger' }, // burn +2F | play -4F -> +2 Drills
    ];

    // Burn thruster for +2 Fuel -> fuel becomes 6
    state = playCardForFuel(state, 'h1');
    expect(getActivePlayer(state).fuel).toBe(6);

    // Play auger for effect (-4 Fuel -> +2 Drills)
    state = playCardForEffect(state, 'h2');
    expect(getActivePlayer(state).fuel).toBe(2);
    expect(state.pool.drills).toBe(3);

    // Activate TITAN-IV Torso (-1 Fuel -> +1 Drill)
    state = activateMechTorso(state);
    expect(getActivePlayer(state).fuel).toBe(1);
    expect(state.pool.drills).toBe(4);

    // Reactor Overdrive: 1/turn for +3 Fuel, draws 1 Damage from supply into discard
    const supplyBefore = state.damageSupply;
    state = takeEmergencyDamage(state);
    expect(getActivePlayer(state).fuel).toBe(4);
    expect(getActivePlayer(state).overdriveUsedThisTurn).toBe(true);
    expect(state.damageSupply).toBe(supplyBefore - 1);
    expect(getActivePlayer(state).discard.some((c) => c.defId === 'card-damage')).toBe(true);

    // Second Overdrive on the same turn is blocked
    const blockedOverdrive = takeEmergencyDamage(state);
    expect(blockedOverdrive).toBe(state);
    expect(getActivePlayer(blockedOverdrive).fuel).toBe(4);
    expect(blockedOverdrive.damageSupply).toBe(supplyBefore - 1);
  });

  it('escalates Mineral Market columns and shunts excess sales & Slag Reactor cost into Overflow', () => {
    let state = createDrillersGame({
      players: [
        { id: 'p1', name: 'P1', mechId: 'titan' },
        { id: 'p2', name: 'P2', mechId: 'hauler' },
      ],
      seed: 303,
    });

    // Ruby has 2 market slots [10, 12], overflow rate 5
    const p1 = getActivePlayer(state);
    p1.credits = 0;
    p1.cargo = ['ruby', 'ruby', 'ruby'];
    state = finishOperations(state); // on Surface -> enters Surfacing
    expect(state.phase).toBe('surfacing');

    expect(getMineralSellPrice(getActivePlayer(state), 'ruby')).toBe(MINERAL_INFO.ruby.marketSlots[0]);
    state = sellMineral(state, 0, false, false);
    expect(getActivePlayer(state).credits).toBe(10);
    expect(getActivePlayer(state).market.ruby).toBe(1);
    expect(getActivePlayer(state).overflow).toHaveLength(0);

    // Second Ruby escalates to 12 Cr
    expect(getMineralSellPrice(getActivePlayer(state), 'ruby')).toBe(MINERAL_INFO.ruby.marketSlots[1]);
    state = sellMineral(state, 0, false, false);
    expect(getActivePlayer(state).credits).toBe(22);
    expect(getActivePlayer(state).market.ruby).toBe(2);
    expect(getActivePlayer(state).overflow).toHaveLength(0);

    // Third Ruby exceeds the 2-slot Ruby column -> pays overflowCredits (5) & moves to Overflow!
    expect(getMineralSellPrice(getActivePlayer(state), 'ruby')).toBe(MINERAL_INFO.ruby.overflowCredits);
    state = sellMineral(state, 0, false, false);
    expect(getActivePlayer(state).credits).toBe(27);
    expect(getActivePlayer(state).market.ruby).toBe(2);
    expect(getActivePlayer(state).overflow).toEqual(['ruby']);

    // Test Slag Reactor (overflowMineralCost) during Operations
    let opsState = createDrillersGame({
      players: [
        { id: 'p1', name: 'P1', mechId: 'titan' },
        { id: 'p2', name: 'P2', mechId: 'hauler' },
      ],
      seed: 304,
    });
    const opsP1 = getActivePlayer(opsState);
    opsP1.hand = [{ uid: 'slag-1', defId: 'adv-overflow-converter' }];
    // Cannot play without Storage mineral
    expect(playCardForEffect(opsState, 'slag-1', 0)).toBe(opsState);

    opsP1.cargo = ['gold', 'silver'];
    opsState = playCardForEffect(opsState, 'slag-1', 1); // shunt 'silver' (index 1)
    expect(getActivePlayer(opsState).cargo).toEqual(['gold']);
    expect(getActivePlayer(opsState).overflow).toEqual(['silver']);
    expect(opsState.pool.drills).toBe(3);
    expect(opsState.pool.moves).toBe(1);
  });

  it('enforces Storage cap on mining, expands Advanced Shop on Floor 4, and gates Advanced Shop behind Battery tiles', () => {
    let state = createDrillersGame({
      players: [
        { id: 'p1', name: 'P1', mechId: 'titan' },
        { id: 'p2', name: 'P2', mechId: 'hauler' },
      ],
      seed: 404,
    });

    // Cannot buy from Advanced Shop without a Battery Progress Tile even with plenty of Credits
    getActivePlayer(state).credits = 30;
    const advCard = state.advancedShop[0];
    expect(getAvailableBatteryTiles(getActivePlayer(state))).toHaveLength(0);
    const blockedBuy = buyShopCard(state, 'advanced', advCard.uid, true);
    expect(blockedBuy).toBe(state);

    state.pool.moves = 4;
    state.pool.drills = 12;

    // Descend Surface -> Floor 1 and excavate c1-a (hasBattery: true, spawns 2 silver)
    state = moveMech(state, 'down');
    expect(getActivePlayer(state).floor).toBe(1);
    const mineralsBefore = state.floors[0].minerals.length;
    state = drillCorridor(state, 1, 'c1-a');
    expect(state.floors[0].corridors[0].excavated).toBe(true);
    expect(state.floors[0].minerals.length).toBe(mineralsBefore + 2);
    expect(getAvailableBatteryTiles(getActivePlayer(state))).toHaveLength(1);

    // Mine up to Storage cap (3); 4th mine is blocked (no mining into Overflow)
    for (let i = 0; i < 4; i++) {
      state = mineMineral(state, 1, 0);
    }
    expect(getActivePlayer(state).cargo).toHaveLength(3);
    expect(getActivePlayer(state).overflow).toHaveLength(0);

    // Move to Floor 2, break Barrier 3 & Barrier 4 (expands Advanced Shop to 5 slots)
    state = moveMech(state, 'down');
    expect(moveMech(state, 'down')).toBe(state); // Floor 3 still locked
    state = breakBarrier(state, 3);
    expect(getActivePlayer(state).floor).toBe(3);
    expect(state.advancedShopExpanded).toBe(false);

    state = breakBarrier(state, 4);
    expect(getActivePlayer(state).floor).toBe(4);
    expect(state.advancedShopExpanded).toBe(true);
    expect(state.advancedShop).toHaveLength(5);

    // Now buy an Advanced Shop card via Drone, flipping a specific charged Battery tile!
    const batteriesBefore = getAvailableBatteryTiles(getActivePlayer(state));
    expect(batteriesBefore.length).toBeGreaterThanOrEqual(2);
    const chosenBatId = batteriesBefore[0].id;
    const advToBuy = state.advancedShop[0];
    state = buyShopCard(state, 'advanced', advToBuy.uid, true, chosenBatId);

    const p1After = getActivePlayer(state);
    expect(p1After.progressTiles.find((t) => t.id === chosenBatId)?.exhausted).toBe(true);
    expect(getAvailableBatteryTiles(p1After)).toHaveLength(batteriesBefore.length - 1);
  });

  it('handles Shop Refresh Tile, Surface Hand Discard (+2 Cr), Surface 5 Cr Repair (with Hand draw & top-deck), Upgrades, and Upkeep holds', () => {
    let state = createDrillersGame({
      players: [
        { id: 'p1', name: 'P1', mechId: 'titan' },
        { id: 'p2', name: 'P2', mechId: 'strider' },
      ],
      seed: 505,
    });

    const p1 = getActivePlayer(state);
    p1.floor = 1;
    p1.fuel = 4;
    p1.credits = 8;
    p1.cargo = ['gold', 'sapphire'];

    // Use Drone underground to sell Gold (+3 Cr into first Gold Market slot)
    state = sellMineral(state, 0, false, true);
    expect(getActivePlayer(state).dronesReady).toBe(2);
    expect(getActivePlayer(state).credits).toBe(11);

    // Use Drone underground to buy an Action card from Basic Shop -> goes directly to TOP of Draw Deck!
    const actionCard = state.basicShop.find((c) => getDrillerCardDef(c.defId).kind === 'action')!;
    state = buyShopCard(state, 'basic', actionCard.uid, true);
    expect(getActivePlayer(state).dronesReady).toBe(1);
    expect(getTopDeckCard(getActivePlayer(state))?.uid).toBe(actionCard.uid);

    // Ascend to Surface and enter Surfacing phase -> refills Fuel to 10 & recharges all 3 Drones!
    state.pool.moves = 1;
    state = moveMech(state, 'up');
    state = finishOperations(state);
    expect(state.phase).toBe('surfacing');
    expect(getActivePlayer(state).fuel).toBe(10);
    expect(getActivePlayer(state).dronesReady).toBe(3);

    // Sell remaining Sapphire on Surface (+5 Cr)
    state = sellAllMineralsOnSurface(state);
    expect(getActivePlayer(state).cargo).toHaveLength(0);

    // 1/game Shop Refresh Tile cycles Basic Shop and marks shopRefreshReady = false
    const oldBasicUids = state.basicShop.map((c) => c.uid);
    state = useShopRefreshTile(state, 'basic');
    expect(getActivePlayer(state).shopRefreshReady).toBe(false);
    expect(state.basicShop.map((c) => c.uid)).not.toEqual(oldBasicUids);
    // Cannot use a second time
    expect(useShopRefreshTile(state, 'advanced')).toBe(state);

    // Discard a card from hand during Surfacing for +2 Cr
    const crBeforeDiscard = getActivePlayer(state).credits;
    const handCardToDiscard = getActivePlayer(state).hand[0];
    state = discardHandCardForCredits(state, handCardToDiscard.uid);
    expect(getActivePlayer(state).credits).toBe(crBeforeDiscard + CGE_RULES.surfaceDiscardCardCredits);
    expect(getActivePlayer(state).discard.some((c) => c.uid === handCardToDiscard.uid)).toBe(true);

    // Upgrade Fuel Tank (costs 4 Cr, cap 10 -> 11)
    const creditsBeforeUpgrade = getActivePlayer(state).credits;
    state = upgradeMechGauge(state, 'fuel');
    expect(getActivePlayer(state).fuelCapLevel).toBe(1);
    expect(getFuelCap(getActivePlayer(state))).toBe(11);
    expect(getActivePlayer(state).credits).toBe(creditsBeforeUpgrade - 4);

    // Paid Surface Repair (5 Cr) from HAND draws 1 replacement card!
    getActivePlayer(state).credits = 10;
    getActivePlayer(state).hand.push({ uid: 'dmg-hand', defId: 'card-damage' });
    const handCountBeforeRepair = getActivePlayer(state).hand.length;
    const supplyBefore = state.damageSupply;
    state = repairCard(state, 'hand', 'dmg-hand', true);
    expect(state.damageSupply).toBe(supplyBefore + 1);
    expect(getActivePlayer(state).credits).toBe(10 - CGE_RULES.surfacePaidRepairCost);
    expect(getActivePlayer(state).hand.some((c) => c.uid === 'dmg-hand')).toBe(false);
    expect(getActivePlayer(state).hand).toHaveLength(handCountBeforeRepair); // removed 1 + drew 1 replacement!

    // Free repair from top-deck removes the Card Stand top card cleanly
    state.pool.repairs = 1;
    const topBefore = getTopDeckCard(getActivePlayer(state))!;
    state = repairCard(state, 'top-deck', topBefore.uid, false);
    expect(getTopDeckCard(getActivePlayer(state))?.uid).not.toBe(topBefore.uid);

    // Finish Surfacing -> Upkeep: hold 2 cards (1 free + 1 costs 1 Fuel)
    getActivePlayer(state).hand = [
      { uid: 'keep-1', defId: 'start-thruster' },
      { uid: 'keep-2', defId: 'start-auger' },
    ];
    state = finishSurfacing(state);
    expect(state.phase).toBe('upkeep');
    state = toggleHoldCard(state, 'keep-2');
    expect(state.holdUids).toHaveLength(2);
    expect(getHoldFuelCost(getActivePlayer(state), 2)).toBe(1);

    const fuelBeforeUpkeep = getActivePlayer(state).fuel;
    state = completeUpkeep(state);
    expect(state.players[0].fuel).toBe(fuelBeforeUpkeep - 1);
    expect(state.players[0].hand).toHaveLength(5);
    expect(state.activePlayerIndex).toBe(1);
  });

  it('AI step sanity: runs a full Solo expedition vs MAYDAY Corp Bot cleanly to completion', () => {
    let state = createDrillersGame({
      players: [{ id: 'p1', name: 'Auto Pilot', mechId: 'strider', isAI: true }],
      settings: { soloDifficulty: 3 },
      seed: 606,
    });

    let steps = 0;
    while (!state.finished && steps < 2000) {
      const next = getActivePlayer(state).isCorpBot
        ? executeCorpBotTurn(state)
        : takeAiDrillerStep(state);
      expect(next).not.toBe(state);
      state = next;
      steps++;
    }

    expect(state.finished).toBe(true);
    expect(state.scores).toHaveLength(2);
    expect(state.winnerId).not.toBeNull();
    const botScore = state.scores.find((s) => s.isCorpBot)!;
    expect(botScore.damagePenalty).toBe(0);
    expect(botScore.strandedPenalty).toBe(0);
  });

  it('AI step sanity: runs a full 3-player AI match to completion with valid score breakdown', () => {
    let state = createDrillersGame({
      players: [
        { id: 'p1', name: 'Titan AI', mechId: 'titan', isAI: true },
        { id: 'p2', name: 'Hauler AI', mechId: 'hauler', isAI: true },
        { id: 'p3', name: 'Vector AI', mechId: 'vector', isAI: true },
      ],
      seed: 707,
    });

    let steps = 0;
    while (!state.finished && steps < 3000) {
      const next = takeAiDrillerStep(state);
      expect(next).not.toBe(state);
      state = next;
      steps++;
    }

    expect(state.finished).toBe(true);
    expect(state.scores).toHaveLength(3);
    expect(state.winnerId).toBe(state.scores[0].playerId);
  });

  it('rejects illegal card plays, invalid buys, and out-of-fuel conversions without mutating state', () => {
    const state = createDrillersGame({
      players: [{ id: 'p1', name: 'Solo', mechId: 'titan' }],
      seed: 901,
    });
    expect(playCardForFuel(state, 'missing-uid')).toBe(state);
    expect(playCardForEffect(state, 'missing-uid')).toBe(state);
    expect(buyShopCard(state, 'basic', 'missing-card-uid', false)).toBe(state);
    expect(buyShopCard(state, 'advanced', state.advancedShop[0].uid, false)).toBe(state);

    const dry = { ...state, players: state.players.map((p, i) => (i === 0 ? { ...p, fuel: 0 } : p)) };
    expect(convertFuelToMove(dry)).toBe(dry);
    expect(convertFuelToDrill(dry)).toBe(dry);
  });

  it('rejects taking emergency damage more than once per turn', () => {
    let state = createDrillersGame({
      players: [
        { id: 'p1', name: 'P1', mechId: 'titan' },
        { id: 'p2', name: 'P2', mechId: 'strider' },
      ],
      seed: 902,
    });
    state = takeEmergencyDamage(state);
    const dmgAfterFirst = state.damageSupply;
    const second = takeEmergencyDamage(state);
    expect(second).toBe(state);
    expect(second.damageSupply).toBe(dmgAfterFirst);
  });

  it('replays identical-seed solo AI matches deterministically', () => {
    const run = (seed: number) => {
      let s = createDrillersGame({
        players: [{ id: 'p1', name: 'Pilot AI', mechId: 'titan', isAI: true }],
        settings: { soloDifficulty: 1 },
        seed,
      });
      let steps = 0;
      while (!s.finished && steps < 2500) {
        s = takeAiDrillerStep(s);
        steps++;
      }
      return { steps, finished: s.finished, winnerId: s.winnerId, scores: s.scores };
    };
    const r1 = run(31415);
    const r2 = run(31415);
    expect(r1.finished).toBe(true);
    expect(r2).toEqual(r1);
  });
});
