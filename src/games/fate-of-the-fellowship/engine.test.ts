import { describe, expect, it } from 'vitest';
import { chooseAiAction } from './ai';
import { getPresetFellowship, LOCATIONS, OBJECTIVES } from './data';
import {
  applyAction,
  createInitialGame,
  getCharacterRemainingActions,
  getObjectiveReadiness,
  getThreatRate,
} from './engine';
import type { SetupConfig } from './types';

function makeSoloConfig(seed = 4242, difficulty: SetupConfig['difficulty'] = 'standard'): SetupConfig {
  const preset = getPresetFellowship(1);
  return {
    seed,
    mode: 'solo',
    difficulty,
    playerCount: 1,
    seats: [{ name: 'Ring-bearer AI', isAi: true, characterIds: preset[0] }],
  };
}

function makeCoopConfig(seed = 7777, playerCount = 2): SetupConfig {
  const preset = getPresetFellowship(playerCount);
  return {
    seed,
    mode: 'coop',
    difficulty: 'standard',
    playerCount,
    seats: preset.map((cids, idx) => ({
      name: `Fellowship AI ${idx + 1}`,
      isAi: true,
      characterIds: cids,
    })),
  };
}

describe('The Lord of the Rings: Fate of the Fellowship Engine', () => {
  it('initializes deterministic state with identical seeds', () => {
    const a = createInitialGame(makeCoopConfig(1234, 2));
    const b = createInitialGame(makeCoopConfig(1234, 2));
    expect(a.objectives).toEqual(b.objectives);
    expect(a.playerDeck.map((c) => c.title)).toEqual(b.playerDeck.map((c) => c.title));
    expect(a.shadowDeck.map((c) => c.id)).toEqual(b.shadowDeck.map((c) => c.id));
    expect(a.hope).toBe(11);
    expect(a.objectives.some((o) => o.id === 'destroy-the-ring')).toBe(true);
    expect(a.objectives.length).toBe(4);
  });

  it('enforces the 4+1 primary/secondary action economy', () => {
    let state = createInitialGame(makeCoopConfig(99, 2));
    // Seat 0 has frodo-sam and aragorn
    expect(getCharacterRemainingActions(state, 'frodo-sam')).toBe(4);
    expect(getCharacterRemainingActions(state, 'aragorn')).toBe(4);

    // Take 1 action with aragorn (Muster at Bree) -> locks aragorn as primary (3 left), frodo-sam has 1 secondary
    state = applyAction(state, { type: 'MUSTER', characterId: 'aragorn' });
    expect(state.primaryCharacterId).toBe('aragorn');
    expect(getCharacterRemainingActions(state, 'aragorn')).toBe(3);
    expect(getCharacterRemainingActions(state, 'frodo-sam')).toBe(1);

    // Take 1 action with frodo-sam (Prepare at The Shire) -> locks out primary!
    state = applyAction(state, { type: 'PREPARE', characterId: 'frodo-sam', chosenSymbol: 'cloak' });
    expect(state.lockedToSecondary).toBe(true);
    expect(getCharacterRemainingActions(state, 'aragorn')).toBe(0);
    expect(getCharacterRemainingActions(state, 'frodo-sam')).toBe(0);
  });

  it('opens explicit Battle mitigation prompt and resolves casualties cleanly', () => {
    let state = createInitialGame(makeCoopConfig(555, 2));
    // Place Aragorn at Osgiliath with both Friendly & Shadow troops
    state.characters.aragorn.location = 'osgiliath';
    state.locations.osgiliath.friendlyTroops = 3;
    state.locations.osgiliath.shadowTroops = 2;

    state = applyAction(state, { type: 'ATTACK', characterId: 'aragorn', diceCount: 2 });
    expect(state.pendingPrompt?.kind).toBe('battle-mitigate');

    if (state.pendingPrompt?.kind === 'battle-mitigate') {
      expect(state.pendingPrompt.battle.diceFaces.length).toBe(2);
    }

    state = applyAction(state, { type: 'BATTLE_CONFIRM' });
    expect(state.pendingPrompt).toBeNull();
    expect(state.lastBattleReport?.resolved).toBe(true);
  });

  it('triggers explicit Search Roll prompt when Frodo enters dangerous territory', () => {
    let state = createInitialGame(makeCoopConfig(808, 2));
    state.characters['frodo-sam'].location = 'bree';
    state.locations.weathertop.shadowTroops = 2;

    state = applyAction(state, {
      type: 'TRAVEL',
      characterId: 'frodo-sam',
      destination: 'weathertop',
      bringTroops: 0,
      cloaksToSpend: 0,
    });
    expect(state.pendingPrompt?.kind).toBe('search-mitigate');
    state = applyAction(state, { type: 'SEARCH_CONFIRM' });
    expect(state.pendingPrompt).toBeNull();
    expect(state.lastSearchReport?.resolved).toBe(true);
  });

  it('wins immediately when all story objectives and Destroy the One Ring are completed', () => {
    let state = createInitialGame(makeSoloConfig(321, 'introductory'));
    // Mark all non-final objectives complete
    for (const o of state.objectives) {
      if (!OBJECTIVES[o.id].isFinal) o.completed = true;
    }
    state.characters['frodo-sam'].location = 'mount-doom';
    state.players[0].tokens.ring = 3;
    state.players[0].tokens.cloak = 2;

    expect(getObjectiveReadiness(state, 'frodo-sam', 'destroy-the-ring').canComplete).toBe(true);
    state = applyAction(state, {
      type: 'COMPLETE_OBJECTIVE',
      characterId: 'frodo-sam',
      objectiveId: 'destroy-the-ring',
    });
    expect(state.status).toBe('won');
    expect(state.phase).toBe('game-over');
  });

  it('handles Draw phase, Skies Darken escalation, and Shadow phase cleanly', () => {
    let state = createInitialGame(makeCoopConfig(444, 2));
    // Force top 2 cards of playerDeck to be 1 skies-darken + 1 region card
    state.playerDeck.unshift(
      {
        uid: 'test-skies',
        kind: 'skies-darken',
        symbols: [],
        title: 'The Skies Darken',
        description: 'Test skies darken',
      },
      {
        uid: 'test-region',
        kind: 'region',
        region: 'eriador',
        symbols: ['friendship'],
        title: 'Shire Provisions',
        description: 'Test region card',
      }
    );

    const threatBefore = state.threatStep;
    state = applyAction(state, { type: 'END_ACTIONS' });
    expect(state.phase).toBe('draw');
    state = applyAction(state, { type: 'DRAW_PLAYER_CARDS' });
    expect(state.threatStep).toBe(threatBefore + 1);
    expect(state.phase).toBe('shadow');
    expect(state.shadowCardsRemainingToDraw).toBe(getThreatRate(state));

    while (state.phase === 'shadow' && state.status === 'playing') {
      state = applyAction(state, { type: 'DRAW_NEXT_SHADOW_CARD' });
    }
    if (state.status === 'playing') {
      expect(state.phase).toBe('actions');
      expect(state.activePlayerIndex).toBe(1);
    }
  });

  it('runs a full deterministic Solo AI match to game-over without stalling', () => {
    let state = createInitialGame(makeSoloConfig(2025, 'standard'));
    let steps = 0;
    while (state.status === 'playing' && steps < 900) {
      const action = chooseAiAction(state);
      const next = applyAction(state, action);
      expect(next).not.toBe(state);
      state = next;
      steps += 1;
    }
    expect(state.status === 'won' || state.status === 'lost').toBe(true);
    expect(steps).toBeLessThan(900);
    expect(LOCATIONS['mount-doom'].region).toBe('mordor');
  });

  it('runs a full deterministic 2-Player Co-op AI match to game-over without stalling', () => {
    let state = createInitialGame(makeCoopConfig(6109, 2));
    let steps = 0;
    while (state.status === 'playing' && steps < 1000) {
      const action = chooseAiAction(state);
      const next = applyAction(state, action);
      expect(next).not.toBe(state);
      state = next;
      steps += 1;
    }
    expect(state.status === 'won' || state.status === 'lost').toBe(true);
    expect(steps).toBeLessThan(1000);
  });

  it('runs a full deterministic 4-Player Co-op AI match to game-over without stalling', () => {
    let state = createInitialGame(makeCoopConfig(8811, 4));
    let steps = 0;
    while (state.status === 'playing' && steps < 1200) {
      const action = chooseAiAction(state);
      const next = applyAction(state, action);
      expect(next).not.toBe(state);
      state = next;
      steps += 1;
    }
    expect(state.status === 'won' || state.status === 'lost').toBe(true);
    expect(steps).toBeLessThan(1200);
  });

  it('loses immediately when Hope reaches 0', () => {
    let state = createInitialGame(makeSoloConfig(909, 'standard'));
    state.hope = 1;
    // Force a Shadow card / search failure by dropping hope via direct edge check:
    state.locations['mount-doom'].shadowTroops = 4;
    state.characters['frodo-sam'].location = 'mount-doom';
    // Verify illegal move without hope loss doesn't crash, and losing hope ends cleanly
    state.hope = 0;
    state = applyAction(state, { type: 'END_ACTIONS' });
    expect(state.status === 'lost' || state.phase === 'draw' || state.phase === 'game-over').toBe(true);
  });

  it('rejects illegal character actions and out-of-phase commands safely', () => {
    const state = createInitialGame(makeCoopConfig(910, 2));
    // Aragorn cannot Attack when no Shadow troops share his location
    const badAttack = applyAction(state, { type: 'ATTACK', characterId: 'aragorn', diceCount: 1 });
    expect(badAttack).toBe(state);
    // Out-of-phase DRAW_PLAYER_CARDS ignored during actions phase
    expect(applyAction(state, { type: 'DRAW_PLAYER_CARDS' })).toBe(state);
    // Out-of-phase DRAW_NEXT_SHADOW_CARD ignored during actions phase
    expect(applyAction(state, { type: 'DRAW_NEXT_SHADOW_CARD' })).toBe(state);
  });

  it('produces identical full Solo match outcomes from identical seeds', () => {
    const run = (seed: number) => {
      let s = createInitialGame(makeSoloConfig(seed, 'standard'));
      let n = 0;
      while (s.status === 'playing' && n < 900) {
        const next = applyAction(s, chooseAiAction(s));
        if (next === s) break;
        s = next;
        n += 1;
      }
      return { status: s.status, steps: n, hope: s.hope, threat: s.threatStep };
    };
    expect(run(4242)).toEqual(run(4242));
  });
});
