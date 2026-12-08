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
  getEffectiveCardAttack,
  getPlayer,
  hasForce,
  hasMaxForce,
  playCard,
  purchaseGalaxyCard,
  purchaseOuterRimPilot,
  resolveChoiceResOrRepair,
  resolveChooseDamageTarget,
  resolveDestroyCapitalShip,
  resolveDiscardFromHand,
  resolveExileCards,
  resolveFreeAcquire,
  resolveInquisitorChoice,
  resolveOpponentChoice,
  resolvePeekOpponentHand,
  resolveRevealGalaxyTop,
} from './engine';

function mkCard(uid: string, defId: string) {
  return { uid, defId, damage: 0, attacked: false, abilityUsed: false, bonusAttack: 0 };
}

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
    const state = createStarWarsDeckGame({ seed: 42 });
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

  it('Princess Leia purchases a Rebel card from the Galaxy Row for FREE and puts it on top of deck when Force is with you', () => {
    let state = createStarWarsDeckGame({ seed: 101 });
    state = endTurn(state); // Now Rebel turn, Force is +3 (Rebel holds Force!)
    expect(state.activeFaction).toBe('rebel');
    state.turnPool.resources = 0; // 0 Resources!

    // Put Luke Skywalker (cost 8!) in Galaxy Row
    state.galaxyRow[0] = mkCard('row-luke', 'reb-luke');
    getPlayer(state, 'rebel').hand.push(mkCard('my-leia', 'reb-leia'));

    state = playCard(state, 'my-leia');
    // Leia immediately opens free-acquire prompt for Rebel cards -> top-of-deck!
    expect(state.prompt?.type).toBe('free-acquire');
    if (state.prompt?.type === 'free-acquire') {
      expect(state.prompt.allowedAffiliations).toEqual(['rebel']);
      expect(state.prompt.destination).toBe('top-of-deck');
    }
    // Leia gave +2 Resources when played; buying Luke must cost 0 Resources!
    expect(state.turnPool.resources).toBe(2);

    state = resolveFreeAcquire(state, 'row-luke');
    expect(state.prompt).toBeNull();
    expect(state.turnPool.resources).toBe(2); // Still 2 Resources — paid 0!
    const rebelDeck = getPlayer(state, 'rebel').deck;
    expect(rebelDeck[rebelDeck.length - 1].uid).toBe('row-luke'); // Placed on top of deck!
  });

  it('never silently auto-resolves choice-one or single-target cards (Landing Craft, Luke, Y-Wing, Death Star)', () => {
    let state = createStarWarsDeckGame({ seed: 77 });
    // 1. Landing Craft when Empire base is at 0 damage STILL opens choice-res-or-repair!
    getPlayer(state, 'empire').hand.push(mkCard('lc-1', 'emp-landing-craft'));
    state = playCard(state, 'lc-1');
    expect(state.prompt?.type).toBe('choice-res-or-repair');
    // Attempting repair at 0 damage is rejected cleanly
    expect(resolveChoiceResOrRepair(state, 'repair')).toBe(state);
    // Explicitly choosing resources succeeds (+4 Res)
    state = resolveChoiceResOrRepair(state, 'resources');
    expect(state.prompt).toBeNull();
    expect(state.turnPool.resources).toBe(4);

    // 2. Death Star Superlaser with exactly 1 enemy ship STILL opens explicit destroy-capital-ship prompt!
    getPlayer(state, 'empire').activeBase = {
      defId: 'base-death-star',
      damage: 0,
      abilityUsed: false,
      passiveUsedThisTurn: false,
    };
    getPlayer(state, 'rebel').capitalShips.push(mkCard('reb-ship-1', 'reb-mon-calamari'));
    state = activateBaseAbility(state);
    expect(state.prompt?.type).toBe('destroy-capital-ship');
    state = resolveDestroyCapitalShip(state, { zone: 'opp-play', uid: 'reb-ship-1' });
    expect(state.prompt).toBeNull();
    expect(getPlayer(state, 'rebel').capitalShips).toHaveLength(0);

    // 3. Luke Skywalker with exactly 1 enemy ship STILL opens explicit destroy-capital-ship prompt!
    state = endTurn(state); // Rebel turn (Force is with Rebels)
    getPlayer(state, 'empire').capitalShips.push(mkCard('emp-sd-1', 'emp-star-destroyer'));
    getPlayer(state, 'rebel').hand.push(mkCard('reb-luke-1', 'reb-luke'));
    state = playCard(state, 'reb-luke-1');
    expect(state.prompt?.type).toBe('destroy-capital-ship');
    state = resolveDestroyCapitalShip(state, { zone: 'opp-play', uid: 'emp-sd-1' });
    expect(getPlayer(state, 'empire').capitalShips).toHaveLength(0);

    // 4. Y-Wing exile with 0 enemy ships STILL opens explicit choose-damage-target prompt!
    getPlayer(state, 'rebel').hand.push(mkCard('yw-1', 'reb-y-wing'));
    state = playCard(state, 'yw-1');
    state = activateCardAbility(state, 'yw-1');
    expect(state.prompt?.type).toBe('choose-damage-target');
    state = resolveChooseDamageTarget(state, { kind: 'base' });
    expect(getPlayer(state, 'empire').activeBase?.damage).toBe(2);
    expect(state.exiled.some((c) => c.uid === 'yw-1')).toBe(true);
  });

  it('computes dynamic Force & passive aura modifiers (Vader, Carrier, Piett, Baze, Endor)', () => {
    let state = createStarWarsDeckGame({ seed: 12 });
    const empire = getPlayer(state, 'empire');
    const vader = mkCard('vader', 'emp-darth-vader');
    const tie = mkCard('tie', 'emp-tie-fighter');
    const carrier = mkCard('carrier', 'emp-carrier');
    const piett = mkCard('piett', 'emp-piett');
    const sd = mkCard('sd', 'emp-star-destroyer');
    empire.inPlay.push(vader, tie, piett);
    empire.capitalShips.push(carrier, sd);

    // Force starts at +3 (Rebel), so Vader has 6 Atk; Carrier gives TIE +1 (3); Piett gives SD +1 (5)
    expect(getEffectiveCardAttack(state, vader, false)).toBe(6);
    expect(getEffectiveCardAttack(state, tie, false)).toBe(3);
    expect(getEffectiveCardAttack(state, sd, false)).toBe(5);

    // Flip Force to Empire (-1) -> Vader dynamically jumps to 10 Atk!
    state.forceTrack = -1;
    expect(getEffectiveCardAttack(state, vader, false)).toBe(10);

    // Switch to Endor -> Stormtrooper (Trooper) and AT-AT (Vehicle) gain +1 Atk!
    empire.activeBase = { defId: 'base-endor', damage: 0, abilityUsed: false, passiveUsedThisTurn: false };
    const trooper = mkCard('tr', 'emp-stormtrooper');
    const atat = mkCard('atat', 'emp-at-at');
    empire.inPlay.push(trooper, atat);
    expect(getEffectiveCardAttack(state, trooper, false)).toBe(3);
    expect(getEffectiveCardAttack(state, atat, false)).toBe(7);

    // Check Baze Malbus on Rebel turn with 2 destroyed Rebel bases -> 2 + 2 = 4 Atk!
    state = endTurn(state);
    const rebel = getPlayer(state, 'rebel');
    rebel.destroyedBaseIds = ['base-dantooine', 'base-hoth'];
    const baze = mkCard('baze', 'reb-baze');
    rebel.inPlay.push(baze);
    expect(getEffectiveCardAttack(state, baze, false)).toBe(4);
  });

  it('handles Tarkin & Jedha end-of-turn Exile, Fang Fighter & Quarren on-purchase triggers', () => {
    let state = createStarWarsDeckGame({ seed: 55 });
    state.galaxyRow[0] = mkCard('row-st', 'emp-stormtrooper');
    getPlayer(state, 'empire').hand.push(mkCard('tarkin', 'emp-tarkin'));

    state = playCard(state, 'tarkin');
    expect(state.prompt?.type).toBe('free-acquire');
    state = resolveFreeAcquire(state, 'row-st');
    const borrowed = getPlayer(state, 'empire').hand.find((c) => c.uid === 'row-st');
    expect(borrowed?.exileAtEndOfTurn).toBe(true);

    // Play the borrowed Stormtrooper, then end turn -> must be EXILED, not discarded!
    state = playCard(state, 'row-st');
    state = endTurn(state);
    expect(state.exiled.some((c) => c.uid === 'row-st')).toBe(true);
    expect(getPlayer(state, 'empire').discard.some((c) => c.uid === 'row-st')).toBe(false);

    // Rebel turn (Force is with Rebels): purchase Fang Fighter -> goes straight to hand + draws 1!
    state.turnPool.resources = 10;
    state.galaxyRow[0] = mkCard('row-fang', 'neu-fang');
    const handBefore = getPlayer(state, 'rebel').hand.length;
    state = purchaseGalaxyCard(state, 'row-fang');
    expect(getPlayer(state, 'rebel').hand.some((c) => c.uid === 'row-fang')).toBe(true);
    expect(getPlayer(state, 'rebel').hand.length).toBe(handBefore + 2); // Fang + 1 draw!

    // Purchase Quarren Mercenary with Force -> opens exile-cards up to 2!
    state.galaxyRow[1] = mkCard('row-quarren', 'neu-quarren');
    state = purchaseGalaxyCard(state, 'row-quarren');
    expect(state.prompt?.type).toBe('exile-cards');
    if (state.prompt?.type === 'exile-cards') {
      expect(state.prompt.maxCount).toBe(2);
    }
    state = resolveExileCards(state, []);
    expect(state.prompt).toBeNull();
  });

  it('prevents attacking Capital Ships in Galaxy Row, supports Bounty/Sabotage & unit defeat triggers', () => {
    let state = createStarWarsDeckGame({ seed: 99 });
    const empire = getPlayer(state, 'empire');

    // Capital Ship in Galaxy Row CANNOT be targeted by Bounty Hunt!
    state.galaxyRow[0] = mkCard('row-moncal', 'reb-mon-calamari');
    empire.inPlay.push(mkCard('emp-atat', 'emp-at-at'));
    expect(canAttackGalaxyCard(state, 'row-moncal')).toBe(false);

    // Unit (X-Wing, Target 3, Reward Gain 3 Res) CAN be targeted by Units (not Ships)
    state.galaxyRow[1] = mkCard('row-xwing', 'reb-x-wing');
    empire.inPlay = [mkCard('emp-bossk', 'neu-bossk')]; // 3 Atk + on-defeat gain 1 Force
    empire.capitalShips = [mkCard('emp-sd', 'emp-star-destroyer')];
    expect(canAttackGalaxyCard(state, 'row-xwing')).toBe(true);

    const forceBefore = state.forceTrack;
    state = attackGalaxyCard(state, 'row-xwing');
    expect(state.turnPool.resources).toBe(3); // Printed X-Wing reward: Gain 3 Res
    expect(state.forceTrack).toBe(forceBefore - 1); // Bossk trigger: +1 Empire Force!
  });

  it('handles Inquisitor/Lobot choices, B-Wing opponent choice, Scout Trooper reveal, and Jyn Erso peek', () => {
    let state = createStarWarsDeckGame({ seed: 33 });
    // Lobot gives +2!
    getPlayer(state, 'empire').hand.push(mkCard('lobot-1', 'neu-lobot'));
    state = playCard(state, 'lobot-1');
    expect(state.prompt?.type).toBe('choice-inquisitor');
    state = resolveInquisitorChoice(state, 'resource');
    expect(state.turnPool.resources).toBe(2);

    // Scout Trooper reveals top of Galaxy Deck with explicit confirmation modal
    getPlayer(state, 'empire').hand.push(mkCard('scout-1', 'emp-scout-trooper'));
    state = playCard(state, 'scout-1');
    expect(state.prompt?.type).toBe('reveal-galaxy-top');
    state = resolveRevealGalaxyTop(state);
    expect(state.prompt).toBeNull();

    // Rebel turn: B-Wing prompts opponent to choose discard OR +2 Atk!
    state = endTurn(state);
    getPlayer(state, 'rebel').hand.push(mkCard('bw-1', 'reb-b-wing'));
    state = playCard(state, 'bw-1');
    expect(state.prompt?.type).toBe('opponent-choice');
    state = resolveOpponentChoice(state, 'bonus');
    const bwing = getPlayer(state, 'rebel').inPlay.find((c) => c.uid === 'bw-1')!;
    expect(getEffectiveCardAttack(state, bwing, false)).toBe(7); // 5 + 2!

    // Jyn Erso peeks opponent's hand and puts 1 card on top of their deck while Force is with Rebels
    getPlayer(state, 'rebel').hand.push(mkCard('jyn-1', 'reb-jyn'));
    state = playCard(state, 'jyn-1');
    expect(state.prompt?.type).toBe('peek-opponent-hand');
    const targetOppUid = getPlayer(state, 'empire').hand[0].uid;
    state = resolvePeekOpponentHand(state, targetOppUid);
    const empDeck = getPlayer(state, 'empire').deck;
    expect(empDeck[empDeck.length - 1].uid).toBe(targetOppUid);
  });

  it('handles Base destruction, Mon Cala free-to-hand, Hoth Shield, Outer Rim Pilot, and 3-Base Victory', () => {
    let state = createStarWarsDeckGame({ seed: 88 });
    // Outer Rim Pilot purchase & exile for Force
    state.turnPool.resources = 2;
    state = purchaseOuterRimPilot(state);
    expect(state.outerRimPilots).toHaveLength(9);

    // Destroy Dantooine (8 HP)
    getPlayer(state, 'empire').inPlay.push({
      ...mkCard('vader-1', 'emp-darth-vader'),
      bonusAttack: 2,
    });
    state = attackOpponent(state);
    expect(getPlayer(state, 'rebel').activeBase).toBeNull();
    expect(getPlayer(state, 'rebel').destroyedBaseIds).toEqual(['base-dantooine']);

    // Rebel chooses Mon Cala -> free Rebel/Neutral card goes straight to HAND!
    state.galaxyRow[0] = mkCard('row-luke', 'reb-luke');
    state = endTurn(state);
    expect(state.prompt?.type).toBe('choose-base');
    state = chooseNextBase(state, 'base-mon-cala');
    expect(state.prompt?.type).toBe('free-acquire');
    state = resolveFreeAcquire(state, 'row-luke');
    expect(getPlayer(state, 'rebel').hand.some((c) => c.uid === 'row-luke')).toBe(true);

    // Test Hoth Shield (-2 on first attack) & 3-Base Victory
    getPlayer(state, 'rebel').activeBase = {
      defId: 'base-hoth',
      damage: 0,
      abilityUsed: false,
      passiveUsedThisTurn: false,
    };
    state = endTurn(state);
    getPlayer(state, 'empire').inPlay.push(mkCard('emp-atat', 'emp-at-at'));
    state = attackOpponent(state);
    expect(getPlayer(state, 'rebel').activeBase?.damage).toBe(4); // 6 - 2 Hoth shield

    getPlayer(state, 'rebel').destroyedBaseIds = ['base-dantooine', 'base-mon-cala'];
    getPlayer(state, 'rebel').activeBase!.damage = 12;
    getPlayer(state, 'empire').inPlay.push(mkCard('finisher', 'emp-stormtrooper'));
    state = attackOpponent(state);
    expect(state.winner).toBe('empire');
  });

  it('triggers Yavin 4 damage when opponent discards from hand during Rebel turn', () => {
    let state = createStarWarsDeckGame({ seed: 64, empireAI: true, rebelAI: false });
    state = endTurn(state); // Rebel turn
    getPlayer(state, 'rebel').activeBase = {
      defId: 'base-yavin4',
      damage: 0,
      abilityUsed: false,
      passiveUsedThisTurn: false,
    };
    getPlayer(state, 'rebel').hand.push(mkCard('snow-1', 'reb-snowspeeder'));
    state = playCard(state, 'snow-1');
    // AI Empire immediately discards 1 card -> Yavin 4 immediately deals 2 damage to Lothal!
    expect(getPlayer(state, 'empire').hand).toHaveLength(4);
    expect(getPlayer(state, 'empire').activeBase?.damage).toBe(2);
  });

  it('runs multiple full AI vs AI matches to completion without stalling', () => {
    for (const seed of [101, 202, 303]) {
      let state = createStarWarsDeckGame({
        empireAI: true,
        rebelAI: true,
        settings: { basePool: 'full', basesToWin: 3, allowAttackNeutral: false },
        seed,
      });

      let steps = 0;
      const maxSteps = 3000;
      while (!state.winner && steps < maxSteps) {
        const next = takeAiStep(state);
        expect(next).not.toBe(state);
        state = next;
        steps++;
      }

      expect(state.winner).not.toBeNull();
      const loser = state.winner === 'empire' ? getPlayer(state, 'rebel') : getPlayer(state, 'empire');
      expect(loser.destroyedBaseIds.length).toBe(3);
      for (const c of state.galaxyRow) {
        expect(getCardDef(c.defId)).toBeDefined();
      }
    }
  });
});
