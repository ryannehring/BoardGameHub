import { describe, expect, it } from 'vitest';
import { chooseAiAction } from './ai';
import {
  getRacerPoolForEdition,
  GOLD_TROPHY_VALUES,
  RACERS,
  SILVER_TROPHY_VALUES,
  TRACKS,
  TWIST_CARDS,
} from './data';
import {
  applyAction,
  createMagicalAthleteGame,
  getEffectivePowers,
  getPlayer,
  getPlayerTotalPoints,
  getStandings,
  moveRacer,
  warpRacer,
} from './engine';
import type { ActiveRacer, MagicalAthleteState, RacerId } from './types';

function makeRacer(
  overrides: Partial<ActiveRacer> & { instanceId: string; racerId: RacerId; ownerId: string }
): ActiveRacer {
  return {
    originalOwnerId: overrides.ownerId,
    isExtra: false,
    space: 0,
    tripped: false,
    eliminated: false,
    finishedPlace: null,
    copiedPowerIds: [],
    copyCatTargetId: null,
    mastermindPickId: null,
    soulmateTargetId: null,
    isWeremouth: false,
    krakenUsed: false,
    fixedDieRoll: null,
    replacedOwnPower: false,
    turnStartSpace: 0,
    duelUsedThisTurn: false,
    bonusTurnCount: 0,
    ...overrides,
  };
}

function makeRacingSandbox(
  racers: ActiveRacer[],
  trackId: keyof typeof TRACKS = 'mild_mile',
  seed = 42
): MagicalAthleteState {
  const playerIds = Array.from(new Set(racers.map((r) => r.ownerId)));
  const s = createMagicalAthleteGame({
    players: playerIds.map((id, idx) => ({ id, name: `P${idx + 1}`, isAi: false })),
    edition: 'combined',
    seed,
  });
  s.phase = 'racing';
  s.trackId = trackId;
  s.activeRacers = racers;
  s.turnOrderIds = racers.map((r) => r.instanceId);
  s.turnCursor = 0;
  s.raceStartBronze = Object.fromEntries(s.players.map((p) => [p.id, 0]));
  s.turn = {
    activeRacerId: racers[0].instanceId,
    mainMoveRolled: false,
    mainMoveValue: null,
    lastDieRoll: null,
    rawRollDice: [],
    rerollsUsed: 0,
    usedDicemongerReroll: false,
    usedCriticReroll: false,
    rocketDoubled: false,
    alchemistUsed: false,
    geniusPrediction: null,
    showOffActive: false,
    showOffRunningTotal: 0,
    showOffLastRoll: 0,
    skippedMainMove: false,
    extraTurnGranted: false,
    skipperNextInstanceId: null,
    chainDepth: 0,
    awaitingRollResolution: false,
    startOfTurnDone: true,
    usedCheerleader: false,
    usedHypnotist: false,
    usedThirdWheel: false,
    usedKingtripper: false,
    usedTail: false,
    usedDiva: false,
    usedMastermind: false,
    usedSwapMeet: false,
  };
  return s;
}

function simulateFullMatch(
  playerCount: number,
  edition: 'combined' | 'original' | 'second_wind',
  seed: number
): MagicalAthleteState {
  let state = createMagicalAthleteGame({
    players: Array.from({ length: playerCount }, (_, i) => ({
      id: `p_${i + 1}`,
      name: `Bot ${i + 1}`,
      isAi: true,
    })),
    edition,
    seed,
  });

  const maxSteps = 2500;
  let steps = 0;
  while (state.phase !== 'game_over' && steps < maxSteps) {
    steps++;
    const action = chooseAiAction(state);
    expect(action, `AI returned null in phase=${state.phase} prompt=${state.promptQueue[0]?.kind}`).not.toBeNull();
    const next = applyAction(state, action!);
    expect(next, `AI action ${action!.type} did not advance state`).not.toBe(state);
    state = next;
  }

  expect(state.phase, `Match did not finish within ${maxSteps} steps (edition=${edition}, ${playerCount}P)`).toBe('game_over');
  return state;
}

describe('Magical Athlete Catalog Integrity', () => {
  it('contains exact official counts: 36 Original + 36 Second Wind = 72 unique racers', () => {
    const orig = getRacerPoolForEdition('original');
    const sw = getRacerPoolForEdition('second_wind');
    const comb = getRacerPoolForEdition('combined');
    expect(orig).toHaveLength(36);
    expect(sw).toHaveLength(36);
    expect(comb).toHaveLength(72);
    expect(new Set(RACERS.map((r) => r.id)).size).toBe(72);
  });

  it('defines all 4 official tracks with 31 spaces (corners 12 & 15), official trophy stacks, and 13 Twist cards', () => {
    expect(Object.keys(TRACKS)).toEqual(['mild_mile', 'wild_wilds', 'twisty_twirl', 'whirly_world']);
    for (const track of Object.values(TRACKS)) {
      expect(track.spaces).toHaveLength(31);
      expect(track.spaces[0].kind).toBe('start');
      expect(track.spaces[30].kind).toBe('finish');
      expect(track.corner1).toBe(12);
      expect(track.corner2).toBe(15);
    }
    expect(GOLD_TROPHY_VALUES).toEqual([3, 4, 4, 5]);
    expect(SILVER_TROPHY_VALUES).toEqual([1, 2, 2, 3]);
    expect(TWIST_CARDS).toHaveLength(13);
    expect(new Set(TWIST_CARDS.map((t) => t.id)).size).toBe(13);
  });
});

describe('Draft & Secret Selection Rules', () => {
  it('runs a 2-wave snake draft giving 4 racers each in 4P standard mode', () => {
    let s = createMagicalAthleteGame({
      players: [
        { id: 'p_1', name: 'A', isAi: true },
        { id: 'p_2', name: 'B', isAi: true },
        { id: 'p_3', name: 'C', isAi: true },
        { id: 'p_4', name: 'D', isAi: true },
      ],
      edition: 'original',
      seed: 101,
    });
    expect(s.doubleRacerMode).toBe(false);
    while (s.phase === 'draft') {
      s = applyAction(s, chooseAiAction(s)!);
    }
    expect(s.phase).toBe('race_select');
    for (const p of s.players) {
      expect(p.handRacerIds).toHaveLength(4);
    }
  });

  it('uses the 2P official double-racer variant (8 racers each, 2 active per race)', () => {
    let s = createMagicalAthleteGame({
      players: [
        { id: 'p_1', name: 'A', isAi: true },
        { id: 'p_2', name: 'B', isAi: true },
      ],
      edition: 'combined',
      seed: 202,
    });
    expect(s.doubleRacerMode).toBe(true);
    while (s.phase === 'draft') {
      s = applyAction(s, chooseAiAction(s)!);
    }
    expect(s.phase).toBe('race_select');
    for (const p of s.players) {
      expect(p.handRacerIds).toHaveLength(8);
    }
    // Both players lock in 2 racers each
    s = applyAction(s, {
      type: 'LOCK_RACE_SELECTION',
      playerId: 'p_1',
      racerIds: s.players[0].handRacerIds.slice(0, 2),
    });
    expect(s.phase).toBe('race_select');
    s = applyAction(s, {
      type: 'LOCK_RACE_SELECTION',
      playerId: 'p_2',
      racerIds: s.players[1].handRacerIds.slice(0, 2),
    });
    expect(s.activeRacers).toHaveLength(4);
  });
});

describe('Core Movement & Power Invariants', () => {
  it('warping does NOT trigger passing powers like Banana or Centaur', () => {
    const s = makeRacingSandbox([
      makeRacer({ instanceId: 'r1', racerId: 'legs', ownerId: 'p_1', space: 2 }),
      makeRacer({ instanceId: 'r2', racerId: 'banana', ownerId: 'p_2', space: 5 }),
    ]);
    warpRacer(s, s.activeRacers[0], 8, 'test warp');
    expect(s.activeRacers[0].space).toBe(8);
    expect(s.activeRacers[0].tripped).toBe(false);

    // Moving past Banana DOES trip!
    s.activeRacers[0].space = 2;
    moveRacer(s, s.activeRacers[0], 6, { cause: 'main' });
    expect(s.activeRacers[0].tripped).toBe(true);
  });

  it('enforces Huge Baby space exclusion by bumping arrivals 1 space behind', () => {
    const s = makeRacingSandbox([
      makeRacer({ instanceId: 'r1', racerId: 'legs', ownerId: 'p_1', space: 5 }),
      makeRacer({ instanceId: 'r2', racerId: 'huge_baby', ownerId: 'p_2', space: 8 }),
    ]);
    moveRacer(s, s.activeRacers[0], 3, { cause: 'main' });
    expect(s.activeRacers[0].space).toBe(7);
  });

  it('skips occupied spaces for Leaptoad on Mild Mile and awards Star points on Wild Wilds', () => {
    const s = makeRacingSandbox([
      makeRacer({ instanceId: 'r1', racerId: 'leaptoad', ownerId: 'p_1', space: 2 }),
      makeRacer({ instanceId: 'r2', racerId: 'legs', ownerId: 'p_2', space: 3 }),
      makeRacer({ instanceId: 'r3', racerId: 'gunk', ownerId: 'p_3', space: 4 }),
    ]);
    moveRacer(s, s.activeRacers[0], 2, { cause: 'main' });
    // Skips occupied 3 and 4 for free, lands on 5 (1st step) then 6 (2nd step). Mild Mile has no Star on 6.
    expect(s.activeRacers[0].space).toBe(6);
    expect(getPlayer(s, 'p_1')!.bronzePoints).toBe(0);

    // Wild Wilds has Star (+1) on space 1
    const w = makeRacingSandbox(
      [makeRacer({ instanceId: 'r1', racerId: 'legs', ownerId: 'p_1', space: 0 })],
      'wild_wilds'
    );
    moveRacer(w, w.activeRacers[0], 1, { cause: 'main' });
    expect(w.activeRacers[0].space).toBe(1);
    expect(getPlayer(w, 'p_1')!.bronzePoints).toBe(1);
  });

  it('starts Nepo Baby on official First Corner (space 12)', () => {
    let s = createMagicalAthleteGame({
      players: [
        { id: 'p_1', name: 'A', isAi: false },
        { id: 'p_2', name: 'B', isAi: false },
        { id: 'p_3', name: 'C', isAi: false },
      ],
      edition: 'second_wind',
      seed: 303,
    });
    s.players[0].handRacerIds = ['nepo_baby'];
    s.players[1].handRacerIds = ['legs'];
    s.players[2].handRacerIds = ['banana'];
    s.phase = 'race_select';
    s = applyAction(s, { type: 'LOCK_RACE_SELECTION', playerId: 'p_1', racerIds: ['nepo_baby'] });
    s = applyAction(s, { type: 'LOCK_RACE_SELECTION', playerId: 'p_2', racerIds: ['legs'] });
    s = applyAction(s, { type: 'LOCK_RACE_SELECTION', playerId: 'p_3', racerIds: ['banana'] });
    expect(s.activeRacers.find((r) => r.racerId === 'nepo_baby')?.space).toBe(12);
  });

  it('enforces Stickler exact finish (overshoot stays at 0 movement)', () => {
    const s = makeRacingSandbox([
      makeRacer({ instanceId: 'r1', racerId: 'legs', ownerId: 'p_1', space: 28 }),
      makeRacer({ instanceId: 'r2', racerId: 'stickler', ownerId: 'p_2', space: 10 }),
    ]);
    moveRacer(s, s.activeRacers[0], 4, { cause: 'main' });
    expect(s.activeRacers[0].space).toBe(28);
    expect(s.firstPlaceId).toBeNull();

    // Exact move of 2 DOES finish!
    moveRacer(s, s.activeRacers[0], 2, { cause: 'main' });
    expect(s.firstPlaceId).toBe('r1');
  });

  it('suppresses powers of racers ahead of ⟨NULL⟩', () => {
    const s = makeRacingSandbox([
      makeRacer({ instanceId: 'r1', racerId: 'null_racer', ownerId: 'p_1', space: 5 }),
      makeRacer({ instanceId: 'r2', racerId: 'hare', ownerId: 'p_2', space: 9 }),
      makeRacer({ instanceId: 'r3', racerId: 'banana', ownerId: 'p_3', space: 3 }),
    ]);
    expect(getEffectivePowers(s, s.activeRacers[1]).size).toBe(0);
    expect(getEffectivePowers(s, s.activeRacers[2]).has('banana')).toBe(true);
  });

  it('handles Copy Cat copying the current lead racer', () => {
    const s = makeRacingSandbox([
      makeRacer({ instanceId: 'r1', racerId: 'copy_cat', ownerId: 'p_1', space: 4 }),
      makeRacer({ instanceId: 'r2', racerId: 'legs', ownerId: 'p_2', space: 12 }),
    ]);
    expect(getEffectivePowers(s, s.activeRacers[0]).has('legs')).toBe(true);
  });

  it('handles dual Scoochers safely without infinite loops', () => {
    const s = makeRacingSandbox([
      makeRacer({ instanceId: 'r1', racerId: 'scoocher', ownerId: 'p_1', space: 1 }),
      makeRacer({ instanceId: 'r2', racerId: 'scoocher', ownerId: 'p_2', space: 1 }),
      makeRacer({ instanceId: 'r3', racerId: 'banana', ownerId: 'p_3', space: 5 }),
    ]);
    moveRacer(s, s.activeRacers[0], 6, { cause: 'main' });
    expect(s.activeRacers[0].space).toBeGreaterThanOrEqual(7);
  });

  it('Doppelgängster eliminates first finisher and steals their power', () => {
    const s = makeRacingSandbox([
      makeRacer({ instanceId: 'r1', racerId: 'legs', ownerId: 'p_1', space: 28 }),
      makeRacer({ instanceId: 'r2', racerId: 'doppelgangster', ownerId: 'p_2', space: 10 }),
      makeRacer({ instanceId: 'r3', racerId: 'gunk', ownerId: 'p_3', space: 5 }),
    ]);
    moveRacer(s, s.activeRacers[0], 3, { cause: 'main' });
    expect(s.activeRacers[0].eliminated).toBe(true);
    expect(s.firstPlaceId).toBeNull();
    expect(getEffectivePowers(s, s.activeRacers[1]).has('legs')).toBe(true);
  });

  it('Spoilsport cancelling after 1st place revokes the Gold trophy', () => {
    const s = makeRacingSandbox([
      makeRacer({ instanceId: 'r1', racerId: 'legs', ownerId: 'p_1', space: 28 }),
      makeRacer({ instanceId: 'r2', racerId: 'spoilsport', ownerId: 'p_2', space: 0 }),
      makeRacer({ instanceId: 'r3', racerId: 'gunk', ownerId: 'p_3', space: 20 }),
    ]);
    // Legs finishes 1st and banks Gold immediately; the race continues for 2nd.
    moveRacer(s, s.activeRacers[0], 2, { cause: 'main' });
    expect(s.firstPlaceId).toBe('r1');
    expect(s.players[0].trophies).toHaveLength(1);
    expect(s.phase).toBe('racing');
    // Hand the turn to Gunk (with its pre-roll prompt, as the engine offers),
    // then let the AI run until Spoilsport's turn starts 20 spaces behind the
    // only other unfinished racer: Cry Foul must fire.
    s.turn = { ...s.turn!, activeRacerId: 'r3', startOfTurnDone: true };
    s.turnCursor = 2;
    s.promptQueue = [{
      kind: 'pre_roll', actorPlayerId: 'p_3', racerInstanceId: 'r3',
      canLegs: false, canMole: false, canFlipFlop: false, flipFlopTargets: [],
      canCheerleader: false, canHypnotist: false, hypnotistTargets: [],
      canThirdWheel: false, thirdWheelSpaces: [], canGenius: false, geniusPrediction: null,
      canKingtripper: false, kingtripperTargets: [], canKraken: false, canTail: false,
      canCheatah: false, canDivaTie: false, divaTargets: [],
    }];
    let state: MagicalAthleteState = s;
    for (let i = 0; i < 40 && state.phase === 'racing'; i += 1) {
      const action = chooseAiAction(state);
      expect(action).not.toBeNull();
      state = applyAction(state, action!);
    }
    expect(state.phase).toBe('race_summary');
    expect(state.lastRaceSummary?.cancelledBySpoilsportId).toBe('r2');
    expect(state.lastRaceSummary?.firstPoints).toBe(0);
    // "No Gold or Silver awarded" must hold in the standings, not just the summary.
    expect(state.players[0].trophies.filter((t) => t.race === state.raceNumber)).toHaveLength(0);
    expect(getPlayerTotalPoints(state.players[0])).toBe(state.players[0].bronzePoints);
    expect(state.previousWinners).not.toContain('legs');
  });

  it('Mastermind immediately finishes 2nd when predicted racer wins 1st', () => {
    const s = makeRacingSandbox([
      makeRacer({ instanceId: 'r1', racerId: 'legs', ownerId: 'p_1', space: 28 }),
      makeRacer({ instanceId: 'r2', racerId: 'mastermind', ownerId: 'p_2', space: 4, mastermindPickId: 'r1' }),
      makeRacer({ instanceId: 'r3', racerId: 'gunk', ownerId: 'p_3', space: 20 }),
    ]);
    moveRacer(s, s.activeRacers[0], 3, { cause: 'main' });
    expect(s.firstPlaceId).toBe('r1');
    expect(s.secondPlaceId).toBe('r2');
    expect(s.phase).toBe('race_summary');
  });

  it('Cheatah secret pick moves 0 when guessed right, else moves secret value', () => {
    const s = makeRacingSandbox([
      makeRacer({ instanceId: 'r1', racerId: 'cheatah', ownerId: 'p_1', space: 2 }),
      makeRacer({ instanceId: 'r2', racerId: 'gunk', ownerId: 'p_2', space: 2 }),
    ]);
    s.promptQueue = [{ kind: 'cheatah_secret', actorPlayerId: 'p_1', racerInstanceId: 'r1', guesserPlayerId: 'p_2' }];
    const afterPick = applyAction(s, { type: 'CHEATAH_SECRET_PICK', playerId: 'p_1', value: 5 });
    expect(afterPick.promptQueue[0].kind).toBe('cheatah_guess');

    const caught = applyAction(afterPick, { type: 'CHEATAH_GUESS', playerId: 'p_2', value: 5 });
    expect(caught.activeRacers[0].space).toBe(2);

    const fooled = applyAction(afterPick, { type: 'CHEATAH_GUESS', playerId: 'p_2', value: 3 });
    expect(fooled.activeRacers[0].space).toBeGreaterThan(2);
  });

  it('completes a Mirror World reversed race cleanly', () => {
    const s = makeRacingSandbox([
      makeRacer({ instanceId: 'r1', racerId: 'legs', ownerId: 'p_1', space: 4 }),
      makeRacer({ instanceId: 'r2', racerId: 'gunk', ownerId: 'p_2', space: 2 }),
    ]);
    s.raceDirection = -1;
    moveRacer(s, s.activeRacers[0], 5, { cause: 'main' });
    expect(s.firstPlaceId).toBe('r1');
  });
});

describe('Deterministic Multi-AI Self-Play Tournaments', () => {
  it('completes 4P Original Base Game tournament cleanly', () => {
    const final = simulateFullMatch(4, 'original', 777);
    expect(final.raceSummaries).toHaveLength(4);
    expect(final.winnerIds.length).toBeGreaterThanOrEqual(1);
    const standings = getStandings(final);
    expect(getPlayerTotalPoints(standings[0])).toBeGreaterThan(0);
  });

  it('completes 4P Second Wind standalone tournament cleanly', () => {
    const final = simulateFullMatch(4, 'second_wind', 888);
    expect(final.raceSummaries).toHaveLength(4);
    expect(final.winnerIds.length).toBeGreaterThanOrEqual(1);
  });

  it('completes 2P Combined All-Stars (double-racer) tournament cleanly', () => {
    const final = simulateFullMatch(2, 'combined', 999);
    expect(final.raceSummaries).toHaveLength(4);
    expect(final.winnerIds.length).toBeGreaterThanOrEqual(1);
  });

  it('completes 6P Combined All-Stars chaos tournament cleanly across multiple seeds', () => {
    for (const seed of [123, 456, 2026]) {
      const final = simulateFullMatch(6, 'combined', seed);
      expect(final.raceSummaries).toHaveLength(4);
      expect(final.winnerIds.length).toBeGreaterThanOrEqual(1);
    }
  });
});
