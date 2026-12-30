import { describe, expect, it } from 'vitest';
import { workshopCardArt } from '../workshopArt';
import {
  addBlightToLand,
  addFear,
  getEffectiveDefend,
  getPlayerElements,
  isSacredSite,
} from './coreOps';
import {
  advanceFromPowersPhase,
  beginUsePower,
  chooseBlightCascadeLand,
  chooseDestroyPresenceLand,
  chooseGrowthOption,
  choosePowerDeck,
  confirmPowerTarget,
  createGame,
  draftPowerCard,
  placePresenceOnLand,
  finishPushTokens,
  forgetPowerCard,
  pushOneToken,
  selectChooseOption,
  selectPresenceTrack,
  stepInvaderPhase,
  togglePlayCard,
  togglePlayerReady,
  toggleShadowsReach,
} from './gameEngine';
import {
  ALL_POWERS,
  BLIGHT_CARDS,
  FEAR_CARDS,
  MAJOR_POWERS,
  MINOR_POWERS,
} from './powers';
import { SPIRIT_LIST, UNIQUE_POWERS } from './spirits';

// Deterministic RNG for tests
function makeRng(seed = 42): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

describe('Spirit Island Game Engine', () => {
  it('sets up a 2-player hot-seat game with authentic initial boards, presence, and initial explore', () => {
    const state = createGame(
      {
        players: [
          { name: 'Alice', spiritId: 'lightning', boardId: 'A' },
          { name: 'Bob', spiritId: 'river', boardId: 'B' },
        ],
        useBlightedIslandCard: true,
      },
      makeRng(1)
    );

    expect(state.players).toHaveLength(2);
    expect(Object.keys(state.lands)).toHaveLength(16);
    expect(state.blightPool).toBe(5); // 2*2 + 1 errata
    expect(state.fearPool).toBe(8); // 4 * 2 players
    expect(state.fearDeck).toHaveLength(9);
    expect(state.buildCard).not.toBeNull(); // Initial explore placed into Build slot
    expect(state.ravageCard).toBeNull();

    // Lightning starts with 2 presence on Board A highest Sands (A-7)
    expect(state.lands['A-7'].presence['p_1']).toBe(2);
    // River starts with 1 presence on Board B highest Wetlands (B-6)
    expect(state.lands['B-6'].presence['p_2']).toBe(1);
    // River's Domain makes B-6 (Wetlands) a Sacred Site even with 1 presence!
    expect(isSacredSite(state.players[1], state.lands['B-6'])).toBe(true);
    // The two-board layout joins the Jungle A-3 to the Mountain B-7.
    expect(state.lands['A-3'].adjacentLandIds).toContain('B-7');
    expect(state.lands['B-7'].adjacentLandIds).toContain('A-3');
    expect(state.lands['A-6'].adjacentLandIds).not.toContain('B-4');
  });

  it('completes Spirit Phase growth, presence track uncovering, card play, and advances to Fast Powers', () => {
    let state = createGame(
      {
        players: [
          { name: 'Alice', spiritId: 'lightning', boardId: 'A' },
          { name: 'Bob', spiritId: 'earth', boardId: 'B' },
        ],
        useBlightedIslandCard: true,
      },
      makeRng(2)
    );

    // Alice chooses G3: Add Presence (Range 1) + 3 Energy
    state = chooseGrowthOption(state, 'p_1', 'lightning_g3');
    expect(state.pending?.type).toBe('place_presence');
    state = selectPresenceTrack(state, 'energy');
    state = placePresenceOnLand(state, 'A-7');
    expect(state.pending).toBeNull();
    expect(state.players[0].growthDone).toBe(true);
    // +3 energy from G3 + 1 energy income from track space 2 = 4 energy
    expect(state.players[0].energy).toBe(4);
    expect(state.players[0].energyTrackRevealed).toBe(2);

    // Alice plays Shatter Homesteads (2) and Lightning's Boon (1)
    state = togglePlayCard(state, 'p_1', 'shatter_homesteads');
    state = togglePlayCard(state, 'p_1', 'lightnings_boon');
    expect(state.players[0].energy).toBe(1);
    expect(getPlayerElements(state.players[0]).air).toBe(2);
    expect(getPlayerElements(state.players[0]).fire).toBe(2);

    // Bob (Earth) chooses G2: Gain Power + Add Presence (Range 0)
    state = chooseGrowthOption(state, 'p_2', 'earth_g2');
    expect(state.pending?.type).toBe('gain_power_deck');
    state = choosePowerDeck(state, 'minor', makeRng(99));
    expect(state.pending?.type).toBe('gain_power_draft');
    const draftId =
      state.pending?.type === 'gain_power_draft' ? state.pending.options[0] : '';
    state = draftPowerCard(state, draftId);
    expect(state.pending?.type).toBe('place_presence');
    const validLand =
      state.pending?.type === 'place_presence' ? state.pending.validLandIds[0] : '';
    state = placePresenceOnLand(state, validLand);
    expect(state.players[1].growthDone).toBe(true);
    // Earth's Vitality: Defend 3 on B-7 (Mountain Sacred Site)
    expect(getEffectiveDefend(state, state.lands['B-7'])).toBe(3);

    // Both players mark ready -> advances to Fast Powers
    state = togglePlayerReady(state, 'p_1');
    expect(state.phase).toBe('spirit_phase');
    state = togglePlayerReady(state, 'p_2');
    expect(state.phase).toBe('fast_powers');

    // Lightning has 2 Air -> Swiftness of Lightning lets Alice cast Slow Shatter Homesteads during Fast Powers!
    state = beginUsePower(state, 'p_1', 'card', 'shatter_homesteads');
    expect(state.pending?.type).toBe('target_power');
    // A-8 has a Town and is Range 1 from A-7 Sacred Site
    expect(
      state.pending?.type === 'target_power' &&
        state.pending.validLandIds.includes('A-8')
    ).toBe(true);
    state = confirmPowerTarget(state, 'A-8');
    // Town destroyed + 1 fear from card + 1 fear from town destruction = 2 fear
    expect(state.lands['A-8'].invaders.filter((u) => u.type === 'town')).toHaveLength(0);
    expect(state.totalFearGenerated).toBe(2);
  });

  it('supports Shadows of the Dahan range override for 1 Energy', () => {
    let state = createGame(
      {
        players: [{ name: 'Shadow', spiritId: 'shadows', boardId: 'A' }],
        useBlightedIslandCard: true,
      },
      makeRng(3)
    );
    // G3: Add Presence (Range 3) + 3 Energy
    state = chooseGrowthOption(state, 'p_1', 'shadows_g3');
    state = placePresenceOnLand(state, 'A-5');
    // Play Concealing Shadows (0 cost, Fast, Range 0)
    state = togglePlayCard(state, 'p_1', 'concealing_shadows');
    state = togglePlayerReady(state, 'p_1');
    expect(state.phase).toBe('fast_powers');

    state = beginUsePower(state, 'p_1', 'card', 'concealing_shadows');
    expect(state.pending?.type).toBe('target_power');
    // A-2 has 1 Dahan, not occupied by Shadows (Shadows is in A-8 and A-5)
    if (state.pending?.type === 'target_power') {
      expect(state.pending.validLandIds).not.toContain('A-2');
    }
    state = toggleShadowsReach(state);
    if (state.pending?.type === 'target_power') {
      expect(state.pending.validLandIds).toContain('A-2');
    }
    const energyBefore = state.players[0].energy;
    state = confirmPowerTarget(state, 'A-2');
    expect(state.players[0].energy).toBe(energyBefore - 1);
    expect(state.lands['A-2'].dahanInvulnerable).toBe(true);
  });

  it('steps through Invader Phase (Ravage, Build, Explore, Advance) and Time Passes cleanly', () => {
    let state = createGame(
      {
        players: [{ name: 'Solo', spiritId: 'earth', boardId: 'A' }],
        useBlightedIslandCard: true,
      },
      makeRng(4)
    );
    state = chooseGrowthOption(state, 'p_1', 'earth_g3');
    state = placePresenceOnLand(state, 'A-6');
    state = togglePlayerReady(state, 'p_1');
    state = advanceFromPowersPhase(state); // fast -> invader
    expect(state.phase).toBe('invader_phase');
    expect(state.invaderSubPhase).toBe('blighted_island');

    state = stepInvaderPhase(state); // blighted -> fear
    expect(state.invaderSubPhase).toBe('fear');
    state = stepInvaderPhase(state); // fear -> ravage
    expect(state.invaderSubPhase).toBe('ravage');
    state = stepInvaderPhase(state); // ravage -> build
    expect(state.invaderSubPhase).toBe('build');
    state = stepInvaderPhase(state); // build -> explore
    expect(state.invaderSubPhase).toBe('explore');
    state = stepInvaderPhase(state); // explore -> advance
    expect(state.invaderSubPhase).toBe('advance');
    state = stepInvaderPhase(state); // advance -> slow_powers
    expect(state.phase).toBe('slow_powers');
    expect(state.ravageCard).not.toBeNull();
    expect(state.buildCard).not.toBeNull();

    state = advanceFromPowersPhase(state); // slow -> Time Passes -> Turn 2
    expect(state.phase).toBe('spirit_phase');
    expect(state.turn).toBe(2);
  });

  it('handles Blight cascades, Blighted Island flip, and Fear Victory properly', () => {
    const state = createGame(
      {
        players: [{ name: 'Solo', spiritId: 'river', boardId: 'A' }],
        useBlightedIslandCard: true,
      },
      makeRng(5)
    );

    // Board A-4 starts with 1 blight -> adding blight triggers blight_cascade!
    addBlightToLand(state, 'A-4', true);
    expect(state.lands['A-4'].blight).toBe(2);
    expect(state.pending?.type).toBe('blight_cascade');
    const afterCascade = chooseBlightCascadeLand(state, 'A-1');
    expect(afterCascade.lands['A-1'].blight).toBe(1);
    expect(afterCascade.pending).toBeNull();

    // Generate enough Fear to empty the Fear Deck -> Fear Victory!
    addFear(afterCascade, 4 * 9);
    expect(afterCascade.winner).toBe('spirits');
    expect(afterCascade.phase).toBe('game_over');
  });

  it('asks one player everything about a blighted island before it asks the next', () => {
    const state = createGame({
      players: [
        { name: 'Ann', spiritId: 'lightning', boardId: 'A' },
        { name: 'Ben', spiritId: 'river', boardId: 'B' },
      ],
      useBlightedIslandCard: true,
    }, makeRng(5));
    Object.assign(state, { phase: 'invader_phase', invaderSubPhase: 'blighted_island', isBlightedIsland: true, blightCardId: 'memory_fades_to_dust' });
    const asked = (s: typeof state) => [s.pending?.type, s.pending && 'playerId' in s.pending && s.pending.playerId];

    let next = stepInvaderPhase(state);
    expect(asked(next)).toEqual(['choose_option', state.players[0].id]);
    next = selectChooseOption(next, 'destroy_presence');
    expect(asked(next)).toEqual(['destroy_presence', state.players[0].id]);
    next = chooseDestroyPresenceLand(next, Object.values(next.lands).find(land => land.presence[state.players[0].id])!.id);
    expect(asked(next)).toEqual(['choose_option', state.players[1].id]);
    next = selectChooseOption(next, 'forget_card');
    expect(asked(next)).toEqual(['forget_power', state.players[1].id]);
    next = forgetPowerCard(next, state.players[1].hand[0]);
    expect(next.pending).toBeNull();
    expect(next.players[1].hand).toHaveLength(state.players[1].hand.length - 1);
  });

  it('provides local Workshop illustrations for every card that has one', () => {
    expect(SPIRIT_LIST).toHaveLength(9);
    expect(Object.keys(UNIQUE_POWERS)).toHaveLength(36);
    expect(Object.keys(MINOR_POWERS)).toHaveLength(36);
    expect(Object.keys(MAJOR_POWERS)).toHaveLength(22);
    expect(Object.keys(FEAR_CARDS)).toHaveLength(15 + 13);
    expect(Object.keys(BLIGHT_CARDS)).toHaveLength(2 + 7);

    // Ocean and Bringer cards show their rules as text, without an illustration.
    const illustrated = Object.values(ALL_POWERS).filter((card) => card.spiritId !== 'ocean' && card.spiritId !== 'bringer');
    for (const card of [...illustrated, ...Object.values(FEAR_CARDS), ...Object.values(BLIGHT_CARDS)]) {
      expect(workshopCardArt(card.name), card.name).toMatch(/^\/assets\/spirit-island\/workshop\/[a-f0-9]+\.webp$/);
    }
  });

  it('supports Thunderspeaker Ally of the Dahan marching & Words of Warning simultaneous strike', () => {
    let state = createGame(
      {
        players: [{ name: 'Thunder', spiritId: 'thunderspeaker', boardId: 'A' }],
        useBlightedIslandCard: true,
      },
      makeRng(11)
    );

    // A-3 and A-7 are the 2 lands with the most Dahan: 1 Thunderspeaker Presence each (printed setup).
    const dahan2Lands = Object.values(state.lands).filter((l) => l.dahan === 2);
    expect(dahan2Lands.map((land) => land.id).sort()).toEqual(['A-3', 'A-7']);
    for (const l of dahan2Lands) {
      expect(l.presence['p_1']).toBe(1);
    }

    const startLand = dahan2Lands[0];
    const adjLandId = startLand.adjacentLandIds[0];

    // Grow G3 (+4 energy, add presence from Plays track to unlock 2 Plays!) and play Voice of Thunder (0) + Words of Warning (1)
    state = chooseGrowthOption(state, 'p_1', 'thunder_g3');
    state = selectPresenceTrack(state, 'plays');
    state = placePresenceOnLand(state, startLand.id);
    state = togglePlayCard(state, 'p_1', 'words_of_warning');
    state = togglePlayCard(state, 'p_1', 'voice_of_thunder');
    state = togglePlayerReady(state, 'p_1');

    // Cast Words of Warning (Fast) on startLand
    state = beginUsePower(state, 'p_1', 'card', 'words_of_warning');
    state = confirmPowerTarget(state, startLand.id);
    expect(state.lands[startLand.id].defend).toBe(3);
    expect(state.lands[startLand.id].dahanStrikeSimultaneous).toBe(true);

    // Advance to Slow Powers and cast Voice of Thunder to Push Dahan -> Presence marches!
    state = advanceFromPowersPhase(state); // fast -> invader
    while (state.phase === 'invader_phase') {
      state = stepInvaderPhase(state);
    }
    expect(state.phase).toBe('slow_powers');

    const presBefore = state.lands[startLand.id].presence['p_1'] ?? 0;
    const adjPresBefore = state.lands[adjLandId].presence['p_1'] ?? 0;

    state = beginUsePower(state, 'p_1', 'card', 'voice_of_thunder');
    state = confirmPowerTarget(state, startLand.id);
    if (state.pending?.type === 'choose_option') {
      state = selectChooseOption(state, 'push');
    }
    expect(state.pending?.type).toBe('push_tokens');
    state = pushOneToken(state, 'dahan', adjLandId);
    state = finishPushTokens(state);
    // Ally of the Dahan: the Presence may follow, and the player is asked.
    expect(state.pending).toMatchObject({ type: 'choose_option', title: 'Ally of the Dahan' });
    state = selectChooseOption(state, 'yes');
    expect(state.lands[startLand.id].presence['p_1'] ?? 0).toBe(presBefore - 1);
    expect(state.lands[adjLandId].presence['p_1'] ?? 0).toBe(adjPresBefore + 1);
  });

  it('supports Rampant Green passive defense, Reaching Grasp +2 Range, and Infinite Vitality blight prevention', () => {
    let state = createGame(
      {
        players: [{ name: 'Green', spiritId: 'green', boardId: 'A' }],
        useBlightedIslandCard: true,
      },
      makeRng(12)
    );

    // Green's starting sacred site is the highest-numbered Wetlands on Board A.
    const highestWetland = Object.values(state.lands)
      .filter((l) => l.terrain === 'wetlands')
      .sort((a, b) => b.landNumber - a.landNumber)[0];
    expect(highestWetland.id).toBe('A-5');
    expect(highestWetland.presence['p_1']).toBe(1);
    // The printed Spirit has no passive Defend (its special rules are Choke the Land and Steady Regeneration).
    expect(getEffectiveDefend(state, highestWetland)).toBe(0);
    expect(Object.values(state.lands).find((l) => l.terrain === 'jungle' && l.dahan === 0)?.presence['p_1']).toBe(1);

    // Inject Reaching Grasp & Infinite Vitality into hand to test both mechanics
    state.players[0].hand.push('reaching_grasp', 'infinite_vitality');
    state = chooseGrowthOption(state, 'p_1', 'green_g2'); // always: Presence (Range 2, Jungle/Wetland); then Presence (Range 1) and +1 Card Play
    state = placePresenceOnLand(state, highestWetland.id);
    state = placePresenceOnLand(state, highestWetland.id);
    // Unlock 2 plays (playsTrack index 2 = 2 plays? Wait green playsTrack is [1,1,2...], let's set playsTrackRevealed = 3 & energy = 5)
    state.players[0].playsTrackRevealed = 3;
    state.players[0].energy = 6;
    state = togglePlayCard(state, 'p_1', 'reaching_grasp');
    state = togglePlayCard(state, 'p_1', 'infinite_vitality');
    state = togglePlayerReady(state, 'p_1');

    // Use Reaching Grasp on self -> +2 bonusRange!
    state = beginUsePower(state, 'p_1', 'card', 'reaching_grasp');
    state = confirmPowerTarget(state, 'p_1');
    expect(state.players[0].bonusRange).toBe(2);

    // Use Infinite Vitality (normally Range 1, now Range 3!) -> prevents Blight
    state = beginUsePower(state, 'p_1', 'card', 'infinite_vitality');
    expect(state.pending?.type).toBe('target_power');
    if (state.pending?.type === 'target_power') {
      expect(state.pending.validLandIds.length).toBe(8); // Reaches entire Board A with +2 Range!
    }
    state = confirmPowerTarget(state, 'A-8');
    expect(state.lands['A-8'].preventBlight).toBe(true);

    const blightPoolBefore = state.blightPool;
    addBlightToLand(state, 'A-8', true);
    expect(state.lands['A-8'].blight).toBe(0);
    expect(state.blightPool).toBe(blightPoolBefore);
  });

  it('combines pre-existing Dahan damage with Ravage damage (1 pre-existing + 1 Ravage kills 1 Dahan)', () => {
    let state = createGame(
      {
        players: [{ name: 'Solo', spiritId: 'river', boardId: 'A' }],
        useBlightedIslandCard: true,
      },
      makeRng(15)
    );
    // Target Jungle land A-3 with a Ravage card for Jungle
    const land = state.lands['A-3'];
    expect(land.terrain).toBe('jungle');
    // Clear other jungle lands so only A-3 ravages
    for (const l of Object.values(state.lands)) {
      if (l.terrain === 'jungle' && l.id !== 'A-3') l.invaders = [];
    }

    // Case 1: 1 Dahan with 1 pre-existing damage + 1 Explorer (1 net Ravage damage) -> Dahan dies, no counterattack
    land.invaders = [{ id: 'exp-1', type: 'explorer', damage: 0 }];
    land.dahan = 1;
    land.dahanDamage = 1;
    land.defend = 0;
    state.phase = 'invader_phase';
    state.invaderSubPhase = 'ravage';
    state.ravageCard = { id: 'rav-j1', stage: 1, terrain: 'jungle', label: 'Jungle', hasEscalation: false };

    const after1 = stepInvaderPhase(state);
    expect(after1.lands['A-3'].dahan).toBe(0);
    expect(after1.lands['A-3'].dahanDamage).toBe(0);
    expect(after1.lands['A-3'].invaders).toHaveLength(1); // Explorer survived because 0 Dahan survived

    // Case 2: 2 Dahan with 1 pre-existing damage + 1 Explorer (1 net Ravage damage) -> 1 dies, 1 survives & kills Explorer
    land.invaders = [{ id: 'exp-2', type: 'explorer', damage: 0 }];
    land.dahan = 2;
    land.dahanDamage = 1;
    const after2 = stepInvaderPhase(state);
    expect(after2.lands['A-3'].dahan).toBe(1);
    expect(after2.lands['A-3'].dahanDamage).toBe(0);
    expect(after2.lands['A-3'].invaders).toHaveLength(0); // Surviving Dahan counterattacked for 2 dmg
  });
});
