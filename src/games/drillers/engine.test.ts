import { describe, expect, it } from 'vitest';
import { executeCorpBotTurn, takeAiDrillerStep } from './ai';
import { getDrillerCardDef } from './data';
import {
  activateMechTorso,
  breakBarrier,
  buyShopCard,
  completeUpkeep,
  createDrillersGame,
  drillCorridor,
  finishOperations,
  finishSurfacing,
  getActivePlayer,
  getCargoCap,
  getFuelCap,
  getHoldFuelCost,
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
} from './engine';

describe('Drillers (CGE) Engine', () => {
  it('sets up an 8-card starting deck, Future Sight top card, 6 floors, and MAYDAY Bot in solo mode', () => {
    const state = createDrillersGame({
      players: [{ id: 'p1', name: 'Solo Pilot', mechId: 'titan' }],
      settings: { soloDifficulty: 2 },
    });

    expect(state.players).toHaveLength(2);
    expect(state.players[1].isCorpBot).toBe(true);
    expect(state.players[1].name).toContain('MAYDAY');

    const p1 = state.players[0];
    expect(p1.hand).toHaveLength(3);
    expect(p1.deck).toHaveLength(5);
    expect(getTopDeckCard(p1)).not.toBeNull();
    // Starter deck contains exactly 1 Hull Damage card across hand + deck
    const allStarterCards = [...p1.hand, ...p1.deck];
    expect(allStarterCards.filter((c) => c.defId === 'card-damage')).toHaveLength(1);

    expect(state.floors).toHaveLength(6);
    expect(state.floors[0].revealed).toBe(true);
    expect(state.floors[1].revealed).toBe(true);
    expect(state.floors[2].revealed).toBe(false);
    expect(state.basicShop).toHaveLength(4);
    expect(state.advancedShop).toHaveLength(3);
    expect(state.advancedShopExpanded).toBe(false);
  });

  it('supports multi-use Fuel/Effect cards, Torso abilities, and Emergency Overdrive', () => {
    let state = createDrillersGame({
      players: [
        { id: 'p1', name: 'P1', mechId: 'titan' },
        { id: 'p2', name: 'P2', mechId: 'strider' },
      ],
    });

    const p1 = getActivePlayer(state);
    p1.fuel = 2;
    p1.hand = [
      { uid: 'h1', defId: 'start-thruster' },
      { uid: 'h2', defId: 'start-auger' },
    ];

    // Burn thruster for +1 Fuel -> fuel becomes 3
    state = playCardForFuel(state, 'h1');
    expect(getActivePlayer(state).fuel).toBe(3);

    // Play auger for effect (-1 Fuel -> +1 Drill)
    state = playCardForEffect(state, 'h2');
    expect(getActivePlayer(state).fuel).toBe(2);
    expect(state.pool.drills).toBe(1);

    // Activate TITAN-IV Torso (-1 Fuel -> +2 Drills)
    state = activateMechTorso(state);
    expect(getActivePlayer(state).fuel).toBe(1);
    expect(state.pool.drills).toBe(3);

    // Emergency Overdrive (+2 Fuel, takes 1 Hull Damage into discard)
    const supplyBefore = state.damageSupply;
    state = takeEmergencyDamage(state);
    expect(getActivePlayer(state).fuel).toBe(3);
    expect(state.damageSupply).toBe(supplyBefore - 1);
    expect(getActivePlayer(state).discard.some((c) => c.defId === 'card-damage')).toBe(true);
  });

  it('handles descending, drilling corridors, mining minerals + overflow, and Floor 4 Shop expansion', () => {
    let state = createDrillersGame({
      players: [
        { id: 'p1', name: 'P1', mechId: 'titan' },
        { id: 'p2', name: 'P2', mechId: 'hauler' },
      ],
    });

    state.pool.moves = 4;
    state.pool.drills = 12;

    // Descend Surface -> Floor 1 -> Floor 2
    state = moveMech(state, 'down');
    expect(getActivePlayer(state).floor).toBe(1);

    // Excavate Floor 1 corridor c1-a (1 Drill, +1 VP, spawns 2 silver)
    const mineralsBefore = state.floors[0].minerals.length;
    state = drillCorridor(state, 1, 'c1-a');
    expect(state.floors[0].corridors[0].excavated).toBe(true);
    expect(state.floors[0].minerals.length).toBe(mineralsBefore + 2);
    expect(getActivePlayer(state).progressTiles).toHaveLength(1);

    // Mine 4 minerals (TITAN cargo cap = 3 -> 4th goes to Overflow!)
    const cap = getCargoCap(getActivePlayer(state));
    expect(cap).toBe(3);
    for (let i = 0; i < 4; i++) {
      state = mineMineral(state, 1, 0);
    }
    expect(getActivePlayer(state).cargo).toHaveLength(3);
    expect(getActivePlayer(state).overflow).toHaveLength(1);

    // Move to Floor 2, break Barrier 3 (2 Drills), then break Barrier 4 (3 Drills -> expands Advanced Shop!)
    state = moveMech(state, 'down');
    expect(getActivePlayer(state).floor).toBe(2);
    // Cannot move onto locked Floor 3 before breaking barrier
    const blocked = moveMech(state, 'down');
    expect(getActivePlayer(blocked).floor).toBe(2);

    state = breakBarrier(state, 3);
    expect(getActivePlayer(state).floor).toBe(3);
    expect(state.floors[2].revealed).toBe(true);
    expect(state.advancedShopExpanded).toBe(false);

    state = breakBarrier(state, 4);
    expect(getActivePlayer(state).floor).toBe(4);
    expect(state.floors[3].revealed).toBe(true);
    expect(state.advancedShopExpanded).toBe(true);
    expect(state.advancedShop).toHaveLength(5);

    // Milestones Abyss Pioneer (Floor 4) & Barrier Breaker (2 Barriers) both claimed!
    expect(state.milestones.find((m) => m.id === 'ms-deep-pioneer')?.claimedByPlayerId).toBe('p1');
    expect(state.milestones.find((m) => m.id === 'ms-barrier-breaker')?.claimedByPlayerId).toBe('p1');
  });

  it('handles Drone remote sales/buys (Action goes to TOP of deck), Surfacing, Upgrades, Repair, and Upkeep holds', () => {
    let state = createDrillersGame({
      players: [
        { id: 'p1', name: 'P1', mechId: 'titan' },
        { id: 'p2', name: 'P2', mechId: 'strider' },
      ],
    });

    const p1 = getActivePlayer(state);
    p1.floor = 1;
    p1.fuel = 2;
    p1.credits = 6;
    p1.cargo = ['gold', 'sapphire'];

    // Use Drone underground to sell Gold (+3 Cr)
    state = sellMineral(state, 0, false, true);
    expect(getActivePlayer(state).dronesReady).toBe(2);
    expect(getActivePlayer(state).credits).toBe(9);

    // Use Drone underground to buy an Action card from Basic Shop -> goes directly to TOP of Draw Deck!
    const actionCard = state.basicShop.find((c) => getDrillerCardDef(c.defId).kind === 'action')!;
    state = buyShopCard(state, 'basic', actionCard.uid, true);
    expect(getActivePlayer(state).dronesReady).toBe(1);
    expect(getTopDeckCard(getActivePlayer(state))?.uid).toBe(actionCard.uid);

    // Ascend to Surface and enter Surfacing phase -> refills Fuel & recharges all 3 Drones!
    state.pool.moves = 1;
    state = moveMech(state, 'up');
    state = finishOperations(state);
    expect(state.phase).toBe('surfacing');
    expect(getActivePlayer(state).fuel).toBe(getFuelCap(getActivePlayer(state)));
    expect(getActivePlayer(state).dronesReady).toBe(3);

    // Sell remaining Sapphire on Surface (+5 Cr)
    state = sellAllMineralsOnSurface(state);
    expect(getActivePlayer(state).cargo).toHaveLength(0);

    // Upgrade Fuel Tank (costs 4 Cr, cap 5 -> 7)
    const creditsBeforeUpgrade = getActivePlayer(state).credits;
    state = upgradeMechGauge(state, 'fuel');
    expect(getActivePlayer(state).fuelCapLevel).toBe(1);
    expect(getFuelCap(getActivePlayer(state))).toBe(7);
    expect(getActivePlayer(state).credits).toBe(creditsBeforeUpgrade - 4);

    // Repair a Hull Damage card from discard for 2 Credits
    getActivePlayer(state).discard.push({ uid: 'dmg-test', defId: 'card-damage' });
    const supplyBefore = state.damageSupply;
    state = repairCard(state, 'discard', 'dmg-test', true);
    expect(state.damageSupply).toBe(supplyBefore + 1);
    expect(getActivePlayer(state).discard.some((c) => c.uid === 'dmg-test')).toBe(false);

    // Finish Surfacing -> Upkeep: hold 2 cards (1 free + 1 costs 1 Fuel)
    getActivePlayer(state).hand = [
      { uid: 'keep-1', defId: 'start-thruster' },
      { uid: 'keep-2', defId: 'start-auger' },
    ];
    state = finishSurfacing(state);
    expect(state.phase).toBe('upkeep');
    // First card auto-selected; toggle second card too
    state = toggleHoldCard(state, 'keep-2');
    expect(state.holdUids).toHaveLength(2);
    expect(getHoldFuelCost(getActivePlayer(state), 2)).toBe(1);

    const fuelBeforeUpkeep = getActivePlayer(state).fuel;
    state = completeUpkeep(state);
    expect(state.players[0].fuel).toBe(fuelBeforeUpkeep - 1);
    // Kept 2 + drew 3 = 5 cards in P1's hand for next turn!
    expect(state.players[0].hand).toHaveLength(5);
    expect(state.activePlayerIndex).toBe(1);
  });

  it('runs a full Solo expedition vs MAYDAY Corp Bot cleanly to completion', () => {
    let state = createDrillersGame({
      players: [{ id: 'p1', name: 'Auto Pilot', mechId: 'strider', isAI: true }],
      settings: { soloDifficulty: 3 },
    });

    let steps = 0;
    while (!state.finished && steps < 1500) {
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
    // Corp Bot has 0 damagePenalty and 0 strandedPenalty per official rules
    const botScore = state.scores.find((s) => s.isCorpBot)!;
    expect(botScore.damagePenalty).toBe(0);
    expect(botScore.strandedPenalty).toBe(0);
  });

  it('runs a full 3-player AI match to completion with valid score breakdown', () => {
    let state = createDrillersGame({
      players: [
        { id: 'p1', name: 'Titan AI', mechId: 'titan', isAI: true },
        { id: 'p2', name: 'Hauler AI', mechId: 'hauler', isAI: true },
        { id: 'p3', name: 'Vector AI', mechId: 'vector', isAI: true },
      ],
    });

    let steps = 0;
    while (!state.finished && steps < 2500) {
      const next = takeAiDrillerStep(state);
      expect(next).not.toBe(state);
      state = next;
      steps++;
    }

    expect(state.finished).toBe(true);
    expect(state.scores).toHaveLength(3);
    expect(state.winnerId).toBe(state.scores[0].playerId);
  });
});
