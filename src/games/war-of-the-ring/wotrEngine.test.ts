import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { WarOfTheRingApp } from './WarOfTheRingApp';
import { EVENT_CARD_BY_ID, EVENT_CARDS } from './cardsData';
import { REGIONS, REGION_BY_ID } from './mapData';
import { getWotrCartography } from './wotrCartography';
import { takeWotrAiStep } from './wotrAi';
import {
  actionAdvancePolitics,
  actionAttack,
  actionMoveArmy,
  actionMoveFellowship,
  actionMusterUnits,
  actionPlayEventCard,
  applyHitsToArmy,
  canPlayEventCardWithDie,
  confirmHuntAllocation,
  continueOrEndBattle,
  createWotrGame,
  declareFellowship,
  endFellowshipPhase,
  enterMordor,
  getArmyLeadership,
  getArmyUnitCount,
  getEventCardPlayability,
  resolveHuntDamageChoice,
  submitCombatCard,
  useElvenRing,
} from './wotrEngine';

describe('War of the Ring 2E Engine & Map', () => {
  it('has 105 symmetric, connected Middle-earth regions and all 96 official Event cards', () => {
    expect(REGIONS.length).toBe(105);
    expect(EVENT_CARDS.length).toBe(96);

    for (const r of REGIONS) {
      expect(r.neighbors.length).toBeGreaterThan(0);
      for (const nb of r.neighbors) {
        expect(REGION_BY_ID[nb]).toBeDefined();
        expect(REGION_BY_ID[nb].neighbors).toContain(r.id);
      }
    }
  });

  it('produces identical games with the same seed and distinct shuffles with different seeds', () => {
    const a1 = createWotrGame({ fpName: 'FP', shadowName: 'Shadow', seed: 1831369203 });
    const a2 = createWotrGame({ fpName: 'FP', shadowName: 'Shadow', seed: 1831369203 });
    const b = createWotrGame({ fpName: 'FP', shadowName: 'Shadow', seed: 99999999 });

    expect(a1.seed).toBe(1831369203);
    expect(a1.players.fp.strategyDeck).toEqual(a2.players.fp.strategyDeck);
    expect(a1.huntPool).toEqual(a2.huntPool);
    expect(a1.players.fp.strategyDeck).not.toEqual(b.players.fp.strategyDeck);
    expect(a1.fpMilitaryVp).toBe(0);
    expect(a1.shadowMilitaryVp).toBe(0);
  });

  it('supports Fellowship movement, Haven declaration healing, Mordor Track, and Ring Victory', () => {
    let state = createWotrGame({ fpName: 'FP', shadowName: 'Shadow', seed: 42 });
    state = endFellowshipPhase(state);
    state = confirmHuntAllocation(state, 0); // 0 allocated eyes

    // Force an FP character die & clear Hunt eyes to test clean Fellowship advance
    for (const d of state.dice) {
      if (d.side === 'shadow') d.inHuntBox = false;
    }
    const fpDie = state.dice.find((d) => d.side === 'fp')!;
    fpDie.face = 'character';
    state = actionMoveFellowship(state, fpDie.id);
    expect(state.fellowship.progress).toBe(1);

    // Test Declaration in Lórien heals 1 Corruption & activates Elves
    state.phase = 'fellowship_phase';
    state.fellowship.progress = 5;
    state.fellowship.corruption = 3;
    state = declareFellowship(state, 'lorien');
    expect(state.fellowship.regionId).toBe('lorien');
    expect(state.fellowship.progress).toBe(0);
    expect(state.fellowship.corruption).toBe(2);

    // Test Mordor entry & Crack of Doom victory
    state.fellowship.progress = 8;
    state = enterMordor(state);
    expect(state.fellowship.mordorStep).toBe(0);

    state.fellowship.mordorStep = 4;
    state.phase = 'action_resolution';
    state.activeSide = 'fp';
    state.huntPool = [
      { id: 'test_0', damage: 0, reveal: false, stop: false, side: 'fp_special', label: '0' },
    ];
    const mDie = state.dice.find((d) => d.side === 'fp' && !d.used)!;
    mDie.face = 'will_of_the_west';
    state = actionMoveFellowship(state, mDie.id);
    expect(state.winner).toBe('fp');
    expect(state.victoryKind).toBe('ring_destroyed');
  });

  it('supports Politics, Mustering, Elven Rings, Event Cards, Combat/Sieges, and Corruption Victory', () => {
    let state = createWotrGame({ fpName: 'FP', shadowName: 'Shadow', seed: 777 });
    state = endFellowshipPhase(state);
    state = confirmHuntAllocation(state, 1);

    const fpDie1 = state.dice.find((d) => d.side === 'fp' && !d.used)!;
    // Use Elven Ring Vilya to set FP die to muster
    state = useElvenRing(state, 'vilya', fpDie1.id, 'muster');
    expect(state.rings.find((r) => r.id === 'vilya')!.owner).toBe('shadow');
    expect(state.dice.find((d) => d.id === fpDie1.id)!.face).toBe('muster');

    // Play an FP card from hand with Will of the West
    fpDie1.face = 'will_of_the_west';
    const cardInHand = state.players.fp.hand[0];
    state = actionPlayEventCard(state, fpDie1.id, cardInHand);
    expect(state.activeSide).toBe('shadow');

    // Advance Sauron to At War (starts at step 1, active)
    const shDie1 = state.dice.find((d) => d.side === 'shadow' && !d.used && !d.inHuntBox)!;
    shDie1.face = 'muster';
    state = actionAdvancePolitics(state, shDie1.id, 'sauron');
    expect(state.politics.sauron.step).toBe(0);

    // Skip FP turn & Muster Sauron Elite in Barad-dûr
    state.activeSide = 'shadow';
    const shDie2 = state.dice.find((d) => d.side === 'shadow' && !d.used && !d.inHuntBox)!;
    shDie2.face = 'muster';
    const beforeBarad = getArmyUnitCount(state.regions.barad_dur.army);
    state = actionMusterUnits(state, shDie2.id, 'sauron', 'barad_dur', 'elite');
    expect(getArmyUnitCount(state.regions.barad_dur.army)).toBe(beforeBarad + 1);

    // Move Minas Morgul army into North Ithilien, then attack Gondor in Osgiliath!
    state.activeSide = 'shadow';
    const shDie3 = state.dice.find((d) => d.side === 'shadow' && !d.used && !d.inHuntBox)!;
    shDie3.face = 'army';
    state = actionMoveArmy(state, shDie3.id, 'minas_morgul', 'north_ithilien');
    expect(getArmyUnitCount(state.regions.north_ithilien.army)).toBeGreaterThan(0);

    state.activeSide = 'shadow';
    const shDie4 = state.dice.find((d) => d.side === 'shadow' && !d.used && !d.inHuntBox)!;
    shDie4.face = 'army';
    state = actionAttack(state, shDie4.id, 'north_ithilien', 'osgiliath');
    expect(state.phase).toBe('combat');
    expect(state.politics.gondor.step).toBe(0); // Defending Gondor activated & At War!

    state = submitCombatCard(state, 'fp', 'none');
    state = submitCombatCard(state, 'shadow', 'none');
    if (state.phase === 'combat') {
      state = continueOrEndBattle(state, 'cease');
    }
    expect(state.phase).toBe('action_resolution');

    // Test 12 Corruption triggers instant Shadow Ring Victory
    state.phase = 'hunt_damage';
    state.fellowship.corruption = 10;
    state.pendingHunt = {
      tile: { id: 'ht_3', damage: 3, reveal: false, stop: false, side: 'standard', label: '3' },
      totalDamage: 3,
      remainingDamage: 3,
      willReveal: false,
      willStop: false,
      fromMordor: false,
    };
    state = resolveHuntDamageChoice(state, 'ring');
    expect(state.winner).toBe('shadow');
    expect(state.victoryKind).toBe('ring_corrupted');
  });

  it('runs AI self-play turns cleanly and renders WarOfTheRingApp SSR without hook errors', () => {
    if (typeof globalThis.sessionStorage === 'undefined') {
      const store = new Map<string, string>();
      Object.defineProperty(globalThis, 'sessionStorage', {
        value: {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => store.set(k, v),
          removeItem: (k: string) => store.delete(k),
        },
        configurable: true,
      });
    }

    const html = renderToStaticMarkup(
      React.createElement(WarOfTheRingApp, { initialRoomCode: null, onBackHome: () => {} })
    );
    expect(html).toContain('WAR OF THE RING');

    let aiGame = createWotrGame({
      fpName: 'FP Bot',
      shadowName: 'Shadow Bot',
      fpAi: true,
      shadowAi: true,
      seed: 20261205,
    });
    for (let step = 0; step < 80 && !aiGame.winner; step++) {
      aiGame = takeWotrAiStep(aiGame);
    }
    expect(aiGame.round).toBeGreaterThanOrEqual(2);
  });

  it('gates Saruman Isengard Elite leadership bonus on saruman.status === on_map', () => {
    const state = createWotrGame({ fpName: 'FP', shadowName: 'Shadow', seed: 101 });
    // Starting Orthanc garrison has Isengard units; ensure an explicit Isengard Elite stack with 0 Nazgul/Minions
    const isengardArmy = {
      side: 'shadow' as const,
      units: [{ nation: 'isengard' as const, regular: 2, elite: 2 }],
      leaders: {},
      nazgul: 0,
      companions: [],
      minions: [],
    };

    const isSarumanOnMap = () => state.minions.saruman.status === 'on_map';

    // Turn 1: Saruman starts off-map ('available') -> Isengard Elites grant 0 leadership
    expect(state.minions.saruman.status).toBe('available');
    expect(getArmyLeadership(isengardArmy, isSarumanOnMap())).toBe(0);
    expect(getArmyLeadership(isengardArmy)).toBe(0);

    // Once Saruman enters play -> each Isengard Elite grants +1 leadership
    state.minions.saruman.status = 'on_map';
    expect(getArmyLeadership(isengardArmy, isSarumanOnMap())).toBe(2);

    // If Saruman is later eliminated -> aura turns off again
    state.minions.saruman.status = 'eliminated';
    expect(getArmyLeadership(isengardArmy, isSarumanOnMap())).toBe(0);
  });

  it('permanently removes FP casualties and draws FP Regular from reserves on Elite downgrade', () => {
    const state = createWotrGame({ fpName: 'FP', shadowName: 'Shadow', seed: 202 });
    state.reserves.gondor.regular = 4;
    state.reserves.gondor.elite = 2;

    const fpArmy = {
      side: 'fp' as const,
      units: [{ nation: 'gondor' as const, regular: 1, elite: 2 }],
      leaders: {},
      nazgul: 0,
      companions: [],
      minions: [],
    };

    // 1 hit on <=5 unit stack downgrades 1 Gondor Elite -> Regular:
    // Elite is permanently removed (reserves.elite stays 2), 1 Regular pulled from reserves (4 -> 3)
    applyHitsToArmy(state, fpArmy, 1);
    expect(fpArmy.units[0]).toEqual({ nation: 'gondor', regular: 2, elite: 1 });
    expect(state.reserves.gondor.elite).toBe(2);
    expect(state.reserves.gondor.regular).toBe(3);

    // 2 more hits: downgrades second Elite (reserves.regular 3 -> 2, elite stays 2), then eliminates 1 Regular (NEVER returns to reserves!)
    applyHitsToArmy(state, fpArmy, 2);
    expect(fpArmy.units[0]).toEqual({ nation: 'gondor', regular: 2, elite: 0 });
    expect(state.reserves.gondor.elite).toBe(2);
    expect(state.reserves.gondor.regular).toBe(2);

    // When 0 FP Regulars remain in reserve, Elite downgrade still works without negative reserves or returning Elite
    state.reserves.gondor.regular = 0;
    const fpArmyNoRegRes = {
      side: 'fp' as const,
      units: [{ nation: 'gondor' as const, regular: 0, elite: 1 }],
      leaders: {},
      nazgul: 0,
      companions: [],
      minions: [],
    };
    applyHitsToArmy(state, fpArmyNoRegRes, 1);
    expect(fpArmyNoRegRes.units[0]).toEqual({ nation: 'gondor', regular: 1, elite: 0 });
    expect(state.reserves.gondor.regular).toBe(0);
    expect(state.reserves.gondor.elite).toBe(2);
  });

  it('enforces event card playability preconditions and fixes The Red Arrow combat card metadata', () => {
    let state = createWotrGame({ fpName: 'FP', shadowName: 'Shadow', seed: 303 });
    state = endFellowshipPhase(state);
    state = confirmHuntAllocation(state, 1);

    const fpEventDie = state.dice.find((d) => d.side === 'fp' && !d.used)!;
    fpEventDie.face = 'event';
    const shEventDie = state.dice.find((d) => d.side === 'shadow' && !d.used && !d.inHuntBox)!;
    shEventDie.face = 'event';

    // 1. The Ents Awake: Huorns cannot be played Round 1 without Gandalf the White or Companion in Fangorn/Rohan
    expect(getEventCardPlayability(state, 'fp_character_20').playable).toBe(false);
    expect(canPlayEventCardWithDie(state, fpEventDie, 'fp_character_20')).toBe(false);
    state.companions.gandalf_white.status = 'on_map';
    state.companions.gandalf_white.regionId = 'fangorn';
    expect(getEventCardPlayability(state, 'fp_character_20').playable).toBe(true);
    expect(canPlayEventCardWithDie(state, fpEventDie, 'fp_character_20')).toBe(true);

    // 2. The Red Arrow requires Gondor to be Active, and its printed combat card is Scouts
    expect(EVENT_CARD_BY_ID['fp_strategy_09'].combatName).toBe('Scouts');
    expect(state.politics.gondor.active).toBe(false);
    expect(getEventCardPlayability(state, 'fp_strategy_09').playable).toBe(false);
    state.politics.gondor.active = true;
    expect(getEventCardPlayability(state, 'fp_strategy_09').playable).toBe(true);

    // 3. Foul Thing from the Deep requires Fellowship near Moria (progress >= 3) or Revealed
    state.activeSide = 'shadow';
    expect(state.fellowship.revealed).toBe(false);
    expect(state.fellowship.progress).toBe(0);
    expect(getEventCardPlayability(state, 'sh_character_07').playable).toBe(false);
    expect(canPlayEventCardWithDie(state, shEventDie, 'sh_character_07')).toBe(false);
    state.fellowship.progress = 3;
    expect(getEventCardPlayability(state, 'sh_character_07').playable).toBe(true);
    expect(canPlayEventCardWithDie(state, shEventDie, 'sh_character_07')).toBe(true);
  });

  it('recruits 3 Sauron Regulars for Orcs Multiplying Again without pulling Elites or Nazgul', () => {
    let state = createWotrGame({ fpName: 'FP', shadowName: 'Shadow', seed: 404 });
    state = endFellowshipPhase(state);
    state = confirmHuntAllocation(state, 1);

    state.activeSide = 'shadow';
    state.players.shadow.hand = ['sh_strategy_20'];
    const shDie = state.dice.find((d) => d.side === 'shadow' && !d.used && !d.inHuntBox)!;
    shDie.face = 'muster';

    const beforeReg = state.reserves.sauron.regular;
    const beforeElite = state.reserves.sauron.elite;
    const beforeNazgul = state.reserves.sauron.leader;

    state = actionPlayEventCard(state, shDie.id, 'sh_strategy_20');

    expect(state.reserves.sauron.regular).toBe(beforeReg - 3);
    expect(state.reserves.sauron.elite).toBe(beforeElite);
    expect(state.reserves.sauron.leader).toBe(beforeNazgul);
  });

  it('leaves 1 garrison unit behind when marching with keepGarrison = true', () => {
    let state = createWotrGame({ fpName: 'FP', shadowName: 'Shadow', seed: 505 });
    state = endFellowshipPhase(state);
    state = confirmHuntAllocation(state, 1);

    state.activeSide = 'fp';
    const fpDie = state.dice.find((d) => d.side === 'fp' && !d.used)!;
    fpDie.face = 'army';

    const beforeMt = getArmyUnitCount(state.regions.minas_tirith.army);
    const beforeOsg = getArmyUnitCount(state.regions.osgiliath.army);
    expect(beforeMt).toBeGreaterThanOrEqual(2);

    state = actionMoveArmy(state, fpDie.id, 'minas_tirith', 'osgiliath', true);

    expect(getArmyUnitCount(state.regions.minas_tirith.army)).toBe(1);
    expect(getArmyUnitCount(state.regions.osgiliath.army)).toBe(beforeOsg + (beforeMt - 1));
  });

  it('builds valid non-degenerate SVG cartography polygons for all 105 Middle-earth regions', () => {
    const carto = getWotrCartography();
    expect(carto.regions.length).toBe(105);
    expect(carto.mordorTrack.length).toBe(5);
    expect(carto.borders.length).toBeGreaterThan(150);
    expect(carto.mountainPeaks.length).toBeGreaterThan(10);

    for (const r of carto.regions) {
      expect(r.polygon.length).toBeGreaterThanOrEqual(3);
      expect(r.pathD.startsWith('M ')).toBe(true);
      expect(r.center.x).toBeGreaterThan(0);
      expect(r.center.x).toBeLessThan(carto.width);
      expect(r.center.y).toBeGreaterThan(0);
      expect(r.center.y).toBeLessThan(carto.height);
    }
  });

  it('records complete pre/post army miniature snapshots and dice targets in lastBattleReport', () => {
    let state = createWotrGame({ fpName: 'FP', shadowName: 'Shadow', seed: 606 });
    state = endFellowshipPhase(state);
    state = confirmHuntAllocation(state, 1);

    // Shadow attacks Fortified Fords of Isen from Orthanc
    state.activeSide = 'shadow';
    state.politics.isengard.step = 0;
    state.politics.isengard.active = true;
    const shDie = state.dice.find((d) => d.side === 'shadow' && !d.used && !d.inHuntBox)!;
    shDie.face = 'army';

    const atkUnitsBefore = getArmyUnitCount(state.regions.orthanc.army);
    const defUnitsBefore = getArmyUnitCount(state.regions.fords_of_isen.army);

    state = actionAttack(state, shDie.id, 'orthanc', 'fords_of_isen');
    expect(state.phase).toBe('combat');
    expect(state.battle?.fortifiedFirstRound).toBe(true);

    state = submitCombatCard(state, 'fp', 'none');
    state = submitCombatCard(state, 'shadow', 'none');

    const report = state.lastBattleReport;
    expect(report).not.toBeNull();
    expect(report!.targetRegionId).toBe('fords_of_isen');
    expect(report!.roll.attackerTarget).toBe(6); // Fortified Fords of Isen Rd 1!
    expect(report!.roll.defenderTarget).toBe(5);
    expect(getArmyUnitCount(report!.roll.attackerBefore)).toBe(atkUnitsBefore);
    expect(getArmyUnitCount(report!.roll.defenderBefore)).toBe(defUnitsBefore);
    expect(report!.roll.attackerDice.length).toBeGreaterThan(0);
    expect(report!.roll.defenderDice.length).toBeGreaterThan(0);
    expect(['ongoing', 'attacker_won', 'defender_won', 'mutual']).toContain(report!.outcome);
  });
});
