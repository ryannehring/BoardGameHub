import { describe, expect, it } from 'vitest';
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
  chooseGrowthOption,
  choosePowerDeck,
  confirmPowerTarget,
  createGame,
  draftPowerCard,
  placePresenceOnLand,
  selectPresenceTrack,
  stepInvaderPhase,
  togglePlayCard,
  togglePlayerReady,
  toggleShadowsReach,
} from './gameEngine';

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
    // Inter-board adjacency A-6 <-> B-4
    expect(state.lands['A-6'].adjacentLandIds).toContain('B-4');
    expect(state.lands['B-4'].adjacentLandIds).toContain('A-6');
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
});
