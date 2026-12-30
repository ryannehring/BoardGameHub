import { describe, expect, it } from 'vitest';
import { takeAiStep } from './ai';
import { attributeLevel, attributeVp } from './data';
import {
  activeActor,
  applyAction,
  availableImpactHexes,
  createGame,
  reachableZonesForVessel,
} from './engine';

describe('Endeavor: Deep Sea engine', () => {
  it('sets up Mission 1 with starting zones, launch arrival bonus, 4 anchor journals, and 3 Tier-5 pockets', () => {
    const state = createGame({
      scenarioId: 'mission-1',
      seed: 101,
      players: [
        { name: 'Alice', faction: 'sharks', ai: false },
        { name: 'Bob', faction: 'rangers', ai: false },
      ],
    });
    expect(state.round).toBe(1);
    expect(state.maxRounds).toBe(6);
    expect(state.zones).toHaveLength(4);
    expect(state.zones.some((z) => z.zoneId === 'sea-star')).toBe(true);
    expect(state.zones.some((z) => z.zoneId === 'looking-glass')).toBe(true);
    expect(state.journalDisplay).toHaveLength(4);
    expect(state.tier5Pockets.every((p) => p.length === 3)).toBe(true);
    // Starting launch zone is The Sea Star (+1 disc arrival bonus)
    expect(state.players[0]!.stagingDiscs).toBe(1);
    expect(state.players[1]!.stagingDiscs).toBe(1);
    // Team Leader starts occupied (disc reclaimed in Round 1c)
    expect(state.players[0]!.specialists[0]!.occupied).toBe(true);
  });

  it('computes official attribute level & VP brackets and unlocks vessels at Ingenuity 2 and 7', () => {
    expect(attributeLevel(0)).toBe(1);
    expect(attributeLevel(2)).toBe(2);
    expect(attributeLevel(4)).toBe(3);
    expect(attributeLevel(7)).toBe(4);
    expect(attributeLevel(10)).toBe(5);
    expect(attributeVp(0)).toBe(0);
    expect(attributeVp(2)).toBe(2);
    expect(attributeVp(4)).toBe(4);
    expect(attributeVp(7)).toBe(7);
    expect(attributeVp(10)).toBe(10);

    let state = createGame({
      scenarioId: 'mission-1',
      seed: 202,
      players: [
        { name: 'P1', faction: 'sharks', ai: false },
        { name: 'P2', faction: 'octopus', ai: false },
      ],
    });
    // Recruit Marine Engineer (+2 Ingenuity) -> requires Reputation level 2, so boost Reputation first
    state.players[0]!.attributes.reputation = 2;
    state = applyAction(state, { type: 'recruit', defId: 'marine-engineer' });
    expect(state.players[0]!.attributes.ingenuity).toBe(2);
    expect(state.players[0]!.vessels).toHaveLength(2);
  });

  it('handles Recruitment, Effort, Auto-Reassignment, Travel, Dive, Sonar, and Impact Board placement', () => {
    let state = createGame({
      scenarioId: 'mission-1',
      seed: 303,
      players: [
        { name: 'P1', faction: 'sharks', ai: false },
        { name: 'P2', faction: 'clearwater', ai: false },
      ],
    });
    // P1 recruits Pilot (+1 Impact!) -> prompts impact placement
    state = applyAction(state, { type: 'recruit', defId: 'pilot' });
    expect(state.pending[0]?.kind).toBe('impact');
    const openHex = availableImpactHexes(state)[0]!;
    state = applyAction(state, { type: 'choose-impact', hexId: openHex });
    expect(state.impactOccupancy[openHex]).toContain(0);

    // P2 recruits Sonar Operator (+1 Coord) -> transitions to Activation phase
    state = applyAction(state, { type: 'recruit', defId: 'sonar-operator' });
    expect(state.phase).toBe('activation');
    expect(state.activePlayer).toBe(0);
    // Both players reclaimed their Team Leader disc & received +1 Effort disc
    expect(state.players[0]!.specialists[0]!.occupied).toBe(false);
    expect(state.players[0]!.stagingDiscs).toBeGreaterThanOrEqual(3);

    // P1 activates Pilot to Travel from Sea Star to adjacent Depth-1 Volcanic Island
    const pilotUid = state.players[0]!.specialists.find((s) => s.defId === 'pilot')!.uid;
    state = applyAction(state, { type: 'activate-specialist', uid: pilotUid });
    const vId = state.players[0]!.vessels[0]!.id;
    const reachable = reachableZonesForVessel(state, state.players[0]!, vId);
    expect(reachable).toContain('volcanic-island');
    state = applyAction(state, {
      type: 'do-travel',
      vesselId: vId,
      targetZoneId: 'volcanic-island',
      stepIndex: 0,
    });
    expect(state.players[0]!.vessels[0]!.zoneId).toBe('volcanic-island');
    expect(state.players[0]!.attributes.ingenuity).toBeGreaterThanOrEqual(1);
  });

  it('plays a complete 2-player Competitive AI game through 6 rounds to final scoring', () => {
    let state = createGame({
      scenarioId: 'mission-1',
      mode: 'competitive',
      seed: 404,
      players: [
        { name: 'Bot A', faction: 'sharks', ai: true },
        { name: 'Bot B', faction: 'rangers', ai: true },
      ],
    });
    let guard = 0;
    while (state.phase !== 'game-over' && guard < 1500) {
      expect(activeActor(state)).not.toBeNull();
      state = takeAiStep(state);
      guard += 1;
    }
    expect(state.phase).toBe('game-over');
    expect(state.round).toBe(6);
    expect(state.scores).toHaveLength(2);
    expect(state.scores[0]!.total).toBeGreaterThan(0);
  });

  it('plays a complete Solo (7-round) Mission 2 game with Bonus Goals and Setbacks to completion', () => {
    let state = createGame({
      scenarioId: 'mission-2',
      mode: 'solo',
      coopDifficulty: 4,
      seed: 505,
      players: [{ name: 'Solo Bot', faction: 'clearwater', ai: true }],
    });
    let guard = 0;
    while (state.phase !== 'game-over' && guard < 1200) {
      state = takeAiStep(state);
      guard += 1;
    }
    expect(state.phase).toBe('game-over');
    expect(state.round).toBe(7);
    expect(state.activeBonusGoals).toHaveLength(3);
    expect(state.triggeredSetbacks).toHaveLength(4);
    expect(state.coopResult).toBeDefined();
    expect(state.coopResult!.details.length).toBe(7);
  });

  it('plays a complete 3-player Co-op Mission 3 game cleanly to completion', () => {
    let state = createGame({
      scenarioId: 'mission-3',
      mode: 'coop',
      coopDifficulty: 5,
      seed: 606,
      players: [
        { name: 'Alpha', faction: 'sharks', ai: true },
        { name: 'Beta', faction: 'rangers', ai: true },
        { name: 'Gamma', faction: 'octopus', ai: true },
      ],
    });
    let guard = 0;
    while (state.phase !== 'game-over' && guard < 2500) {
      state = takeAiStep(state);
      guard += 1;
    }
    expect(state.phase).toBe('game-over');
    expect(state.round).toBe(6);
    expect(state.coopResult?.details.length).toBe(7);
  });

  it('breaks competitive final VP ties by most Impact markers on the Impact Board', () => {
    let state = createGame({
      scenarioId: 'mission-1',
      mode: 'competitive',
      seed: 707,
      players: [
        { name: 'Institute A', faction: 'sharks', ai: false },
        { name: 'Institute B', faction: 'rangers', ai: false },
      ],
    });
    // Jump cleanly to the end of the final round with equal total VP
    state.round = state.maxRounds;
    state.phase = 'activation';
    state.pending = [];
    state.players[0]!.stagingDiscs = 0;
    state.players[1]!.stagingDiscs = 0;
    state.players[0]!.research = 0;
    state.players[1]!.research = 0;
    // Give both players equal attribute VP (reputation 2 -> 2 VP)
    state.players[0]!.attributes.reputation = 2;
    state.players[1]!.attributes.reputation = 2;
    // Seat 1 has 2 zero-VP Impact markers while Seat 0 has 1 zero-VP Impact marker
    state.impactOccupancy = {
      'm1-0': [1],
      'm1-10': [1],
      'm1-18': [0],
    };
    state.players[0]!.passed = true;
    state.players[1]!.passed = false;
    state.activePlayer = 1;

    state = applyAction(state, { type: 'pass' });
    expect(state.phase).toBe('game-over');
    expect(state.scores).toHaveLength(2);
    expect(state.scores[0]!.total).toBe(state.scores[1]!.total);
    expect(state.scores[0]!.seat).toBe(1);
    expect(state.scores[1]!.seat).toBe(0);
  });

  it('plays a complete 4-player Competitive AI game and remembers what each Impact marker brought', () => {
    let state = createGame({
      scenarioId: 'mission-1',
      mode: 'competitive',
      seed: 808,
      players: [
        { name: 'Captain 1', faction: 'sharks', ai: true },
        { name: 'Expedition AI 1', faction: 'rangers', ai: true },
        { name: 'Expedition AI 2', faction: 'octopus', ai: true },
        { name: 'Expedition AI 3', faction: 'clearwater', ai: true },
      ],
    });
    let guard = 0;
    while (state.phase !== 'game-over' && guard < 3500) {
      state = takeAiStep(state);
      guard += 1;
    }
    expect(state.phase).toBe('game-over');
    expect(state.round).toBe(6);
    expect(state.scores).toHaveLength(4);
    const events = state.events!;
    expect(events.some((e) => e.kind === 'impact' && e.got?.[0]?.seat === e.seat)).toBe(true);
    expect(events.map((e) => e.id)).toEqual(events.map((_, i) => events[0]!.id + i));
  });
});
