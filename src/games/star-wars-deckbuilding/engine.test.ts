import { describe, expect, it } from 'vitest';
import { takeAiStep } from './ai';
import { BASES, CARDS, getCardDef } from './data';
import {
  activateBaseAbility,
  activateCardAbility,
  attackGalaxyCard,
  attackOpponent,
  canAttackGalaxyCard,
  chooseNextBase,
  createStarWarsDeckGame,
  endTurn,
  getEffectivePurchaseCost,
  getPlayer,
  hasForce,
  hasMaxForce,
  playCard,
  purchaseGalaxyCard,
  purchaseOuterRimPilot,
  resolveDiscardFromHand,
  resolveFreeAcquire,
  resolveInquisitorChoice,
} from './engine';

describe('Star Wars: The Deckbuilding Game Engine', () => {
  it('has the complete Core Set catalog (90 Galaxy cards & 20 Bases)', () => {
    const empireBases = BASES.filter((b) => b.faction === 'empire');
    const rebelBases = BASES.filter((b) => b.faction === 'rebel');
    expect(empireBases).toHaveLength(10);
    expect(rebelBases).toHaveLength(10);

    const galaxyCounts = { empire: 0, rebel: 0, neutral: 0 };
    for (const def of CARDS) {
      galaxyCounts[def.affiliation] += def.copiesInGalaxy;
    }
    expect(galaxyCounts.empire).toBe(30);
    expect(galaxyCounts.rebel).toBe(30);
    expect(galaxyCounts.neutral).toBe(30);
    expect(galaxyCounts.empire + galaxyCounts.rebel + galaxyCounts.neutral).toBe(90);
  });

  it('initializes accurately: Empire Turn 1, Force at +3 Rebel, 6 Galaxy Row cards, 10 Pilots', () => {
    const state = createStarWarsDeckGame();
    expect(state.activeFaction).toBe('empire');
    expect(state.turn).toBe(1);
    expect(state.forceTrack).toBe(3);
    expect(hasForce(state, 'rebel')).toBe(true);
    expect(hasMaxForce(state, 'rebel')).toBe(true);
    expect(hasForce(state, 'empire')).toBe(false);

    expect(state.galaxyRow).toHaveLength(6);
    expect(state.galaxyDeck).toHaveLength(84);
    expect(state.outerRimPilots).toHaveLength(10);

    const empire = getPlayer(state, 'empire');
    const rebel = getPlayer(state, 'rebel');
    expect(empire.activeBase?.defId).toBe('base-lothal');
    expect(rebel.activeBase?.defId).toBe('base-dantooine');
    expect(empire.hand).toHaveLength(5);
    expect(empire.deck).toHaveLength(5);
    expect(rebel.hand).toHaveLength(5);
    expect(rebel.deck).toHaveLength(5);
    expect(empire.availableBaseIds).toHaveLength(9);
    expect(rebel.availableBaseIds).toHaveLength(9);
  });

  it('awards +1 Resource at start of turn when holding Max Force', () => {
    let state = createStarWarsDeckGame();
    // Empire ends turn without shifting Force
    state = endTurn(state);
    expect(state.activeFaction).toBe('rebel');
    // Force is still +3 (max Rebel), so Rebel starts Turn 2 with 1 Resource!
    expect(state.turnPool.resources).toBe(1);
  });

  it('handles Inquisitor choice-one and shifts the Balance of the Force', () => {
    let state = createStarWarsDeckGame();
    const empire = getPlayer(state, 'empire');
    // Put an Inquisitor directly into Empire hand
    const inq = { uid: 'test-inq', defId: 'emp-inquisitor', damage: 0, attacked: false, abilityUsed: false, bonusAttack: 0 };
    empire.hand.push(inq);

    state = playCard(state, 'test-inq');
    expect(state.prompt?.type).toBe('choice-inquisitor');

    state = resolveInquisitorChoice(state, 'force');
    expect(state.prompt).toBeNull();
    expect(state.forceTrack).toBe(2);
  });

  it('enforces Capital Ship shielding, overflow damage, and persistence across turns', () => {
    let state = createStarWarsDeckGame();
    const empire = getPlayer(state, 'empire');
    const rebel = getPlayer(state, 'rebel');

    // Give Rebel a Rebel Transport (3 HP) in play
    rebel.capitalShips.push({
      uid: 'ship-reb-1',
      defId: 'reb-transport',
      damage: 0,
      attacked: false,
      abilityUsed: false,
      bonusAttack: 0,
    });
    // Give Empire a Star Destroyer (4 Atk, 1 Res, 7 HP) and an AT-AT (6 Atk) in play
    empire.capitalShips.push({
      uid: 'ship-emp-1',
      defId: 'emp-star-destroyer',
      damage: 0,
      attacked: false,
      abilityUsed: false,
      bonusAttack: 0,
    });
    empire.inPlay.push({
      uid: 'unit-atat',
      defId: 'emp-at-at',
      damage: 0,
      attacked: false,
      abilityUsed: false,
      bonusAttack: 0,
    });

    // Total attack = 4 + 6 = 10 -> 3 destroys Rebel Transport, 7 overflows onto Dantooine (8 HP -> 1 HP left!)
    state = attackOpponent(state);
    const updatedRebel = getPlayer(state, 'rebel');
    expect(updatedRebel.capitalShips).toHaveLength(0);
    expect(updatedRebel.discard.some((c) => c.uid === 'ship-reb-1')).toBe(true);
    expect(updatedRebel.activeBase?.damage).toBe(7);

    // End Empire turn -> Star Destroyer persists in Empire capitalShips!
    state = endTurn(state);
    expect(getPlayer(state, 'empire').capitalShips).toHaveLength(1);
  });

  it('prevents Capital Ships from attacking Galaxy Row cards, while Units can Bounty Hunt', () => {
    let state = createStarWarsDeckGame();
    const empire = getPlayer(state, 'empire');
    // Put a Rebel X-wing (Target 2, Reward +1 Res, +1 Force) into Galaxy Row
    state.galaxyRow[0] = {
      uid: 'row-xwing',
      defId: 'reb-x-wing',
      damage: 0,
      attacked: false,
      abilityUsed: false,
      bonusAttack: 0,
    };
    // Empire has only a Star Destroyer (4 Atk Capital Ship) and NO ready units
    empire.inPlay = [];
    empire.capitalShips = [
      { uid: 'emp-sd', defId: 'emp-star-destroyer', damage: 0, attacked: false, abilityUsed: false, bonusAttack: 0 },
    ];
    expect(canAttackGalaxyCard(state, 'row-xwing')).toBe(false);

    // Add a Death Trooper (3 Atk Unit) -> now Bounty Hunt succeeds on Target-3 X-Wing (+2 Res, +1 Force)!
    empire.inPlay.push({
      uid: 'emp-dt',
      defId: 'emp-death-trooper',
      damage: 0,
      attacked: false,
      abilityUsed: false,
      bonusAttack: 0,
    });
    expect(canAttackGalaxyCard(state, 'row-xwing')).toBe(true);

    state = attackGalaxyCard(state, 'row-xwing');
    expect(state.galaxyRow.some((c) => c.uid === 'row-xwing')).toBe(false);
    expect(state.galaxyRow).toHaveLength(6);
    expect(state.turnPool.resources).toBe(2);
    expect(state.forceTrack).toBe(2);
  });

  it('supports Outer Rim Pilot purchase, exile for Force, and Imperial Carrier Fighter discount', () => {
    let state = createStarWarsDeckGame();
    state.turnPool.resources = 5;
    const empire = getPlayer(state, 'empire');
    empire.capitalShips.push({
      uid: 'emp-carr',
      defId: 'emp-carrier',
      damage: 0,
      attacked: false,
      abilityUsed: false,
      bonusAttack: 0,
    });

    // TIE Interceptor costs 3, discounted to 2 by Imperial Carrier
    expect(getEffectivePurchaseCost(state, 'emp-tie-interceptor')).toBe(2);
    state.galaxyRow[0] = {
      uid: 'row-int',
      defId: 'emp-tie-interceptor',
      damage: 0,
      attacked: false,
      abilityUsed: false,
      bonusAttack: 0,
    };
    state = purchaseGalaxyCard(state, 'row-int');
    expect(state.turnPool.resources).toBe(3);

    // Buy Outer Rim Pilot (cost 2)
    state = purchaseOuterRimPilot(state);
    expect(state.turnPool.resources).toBe(1);
    expect(state.outerRimPilots).toHaveLength(9);

    // Play a pilot from hand and exile it for +1 Force
    getPlayer(state, 'empire').hand.push({
      uid: 'pilot-play',
      defId: 'neu-outer-rim-pilot',
      damage: 0,
      attacked: false,
      abilityUsed: false,
      bonusAttack: 0,
    });
    state = playCard(state, 'pilot-play');
    expect(state.turnPool.resources).toBe(3); // +2 from Pilot
    state = activateCardAbility(state, 'pilot-play');
    expect(state.exiled.some((c) => c.uid === 'pilot-play')).toBe(true);
    expect(state.forceTrack).toBe(2);
  });

  it('handles Base destruction, next Base choice (Mon Cala free buy), Hoth Shield, and 3-Base Victory', () => {
    let state = createStarWarsDeckGame();
    // Empire destroys Dantooine (8 HP) with Darth Vader + Stormtrooper
    const empire = getPlayer(state, 'empire');
    empire.inPlay.push({
      uid: 'vader-1',
      defId: 'emp-darth-vader',
      damage: 0,
      attacked: false,
      abilityUsed: false,
      bonusAttack: 2,
    });
    state = attackOpponent(state);
    expect(getPlayer(state, 'rebel').activeBase).toBeNull();
    expect(getPlayer(state, 'rebel').destroyedBaseIds).toEqual(['base-dantooine']);

    // Ensure Galaxy Row has a Rebel card for Mon Cala
    state.galaxyRow[0] = {
      uid: 'row-luke',
      defId: 'reb-luke',
      damage: 0,
      attacked: false,
      abilityUsed: false,
      bonusAttack: 0,
    };

    // End Empire turn -> Rebel must choose next base!
    state = endTurn(state);
    expect(state.activeFaction).toBe('rebel');
    expect(state.prompt?.type).toBe('choose-base');

    // Choose Mon Cala -> triggers free acquire prompt!
    state = chooseNextBase(state, 'base-mon-cala');
    expect(getPlayer(state, 'rebel').activeBase?.defId).toBe('base-mon-cala');
    expect(state.prompt?.type).toBe('free-acquire');

    state = resolveFreeAcquire(state, 'row-luke');
    expect(state.prompt).toBeNull();
    expect(getPlayer(state, 'rebel').discard.some((c) => c.uid === 'row-luke')).toBe(true);

    // Test Hoth Planetary Shield reducing first attack by 2
    getPlayer(state, 'rebel').activeBase = {
      defId: 'base-hoth',
      damage: 0,
      abilityUsed: false,
      passiveUsedThisTurn: false,
    };
    state = endTurn(state); // Back to Empire
    getPlayer(state, 'empire').inPlay.push({
      uid: 'emp-hit-5',
      defId: 'emp-at-at',
      damage: 0,
      attacked: false,
      abilityUsed: false,
      bonusAttack: 0,
    });
    state = attackOpponent(state);
    // 6 Atk - 2 Hoth shield = 4 damage
    expect(getPlayer(state, 'rebel').activeBase?.damage).toBe(4);

    // Test Death Star Superlaser destroying enemy Capital Ship
    getPlayer(state, 'empire').activeBase = {
      defId: 'base-death-star',
      damage: 0,
      abilityUsed: false,
      passiveUsedThisTurn: false,
    };
    getPlayer(state, 'rebel').capitalShips.push({
      uid: 'reb-mon-cal',
      defId: 'reb-mon-calamari',
      damage: 0,
      attacked: false,
      abilityUsed: false,
      bonusAttack: 0,
    });
    state.turnPool.resources = 4;
    state = activateBaseAbility(state);
    expect(getPlayer(state, 'rebel').capitalShips).toHaveLength(0);

    // Destroy 2 more Rebel bases -> Empire wins!
    getPlayer(state, 'rebel').destroyedBaseIds = ['base-dantooine', 'base-mon-cala'];
    getPlayer(state, 'rebel').activeBase!.damage = 12; // 2 HP left on Hoth
    getPlayer(state, 'empire').inPlay.push({
      uid: 'finisher',
      defId: 'emp-stormtrooper',
      damage: 0,
      attacked: false,
      abilityUsed: false,
      bonusAttack: 0,
    });
    state = attackOpponent(state);
    expect(state.winner).toBe('empire');
  });

  it('triggers opponent discard prompt at the start of their next turn (TIE Bomber)', () => {
    let state = createStarWarsDeckGame();
    getPlayer(state, 'empire').hand.push({
      uid: 'bomber-1',
      defId: 'emp-tie-bomber',
      damage: 0,
      attacked: false,
      abilityUsed: false,
      bonusAttack: 0,
    });
    state = playCard(state, 'bomber-1');
    expect(getPlayer(state, 'rebel').pendingDiscardNextTurn).toBe(1);

    state = endTurn(state);
    expect(state.activeFaction).toBe('rebel');
    expect(state.prompt?.type).toBe('discard-from-hand');
    const cardToDiscard = getPlayer(state, 'rebel').hand[0].uid;
    state = resolveDiscardFromHand(state, [cardToDiscard]);
    expect(state.prompt).toBeNull();
    expect(getPlayer(state, 'rebel').hand).toHaveLength(4);
  });

  it('runs a full AI vs AI match to completion without stalling', () => {
    let state = createStarWarsDeckGame({
      empireAI: true,
      rebelAI: true,
      settings: { basePool: 'full', basesToWin: 3, allowAttackNeutral: false },
    });

    let steps = 0;
    const maxSteps = 2500;
    while (!state.winner && steps < maxSteps) {
      const next = takeAiStep(state);
      expect(next).not.toBe(state);
      state = next;
      steps++;
    }

    expect(state.winner).not.toBeNull();
    const loser = state.winner === 'empire' ? getPlayer(state, 'rebel') : getPlayer(state, 'empire');
    expect(loser.destroyedBaseIds.length).toBe(3);
    // Sanity check: every card instance has a valid defId
    for (const c of state.galaxyRow) {
      expect(getCardDef(c.defId)).toBeDefined();
    }
  });
});
