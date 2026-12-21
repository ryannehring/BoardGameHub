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
  getRacer,
  getStandings,
  isSittingOutFinale,
  moveRacer,
  warpRacer,
} from './engine';
import type { ActiveRacer, MagicalAthleteState, PendingPrompt, RacerId, TwistId } from './types';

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

/** The pre-roll prompt with no optional powers, so ROLL_MAIN_MOVE is the only move. */
function preRoll(actorPlayerId: string, racerInstanceId: string): PendingPrompt {
  return {
    kind: 'pre_roll', actorPlayerId, racerInstanceId,
    canLegs: false, canMole: false, canFlipFlop: false, flipFlopTargets: [],
    canCheerleader: false, canHypnotist: false, hypnotistTargets: [],
    canThirdWheel: false, thirdWheelSpaces: [], canGenius: false, geniusPrediction: null,
    canKingtripper: false, kingtripperTargets: [], canKraken: false, canTail: false,
    canCheatah: false, canDivaTie: false, divaTargets: [],
  };
}

/** A racer with its power blanked, so only the rule under test acts. */
const plain = (instanceId: string, ownerId: string, space: number, extra: Partial<ActiveRacer> = {}) =>
  makeRacer({ instanceId, racerId: 'gunk', ownerId, space, replacedOwnPower: true, ...extra });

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

describe('Switcharoo keeps the turn order with the players', () => {
  // The rulebook: "After a player finishes their turn, the next player goes clockwise."
  // p_1 plays Switcharoo, rolls a fixed 2 from space 3 and ends its turn on space 5.
  // The other players sit after p_1 in the order their racers are listed.
  function afterSwitcharooTurn(others: ActiveRacer[], switcharoo: Partial<ActiveRacer> = {}) {
    const s = makeRacingSandbox([
      makeRacer({ instanceId: 'sw', racerId: 'switcharoo', ownerId: 'p_1', space: 3, fixedDieRoll: 2, ...switcharoo }),
      ...others,
    ]);
    s.promptQueue = [preRoll('p_1', 'sw')];
    return applyAction(s, { type: 'ROLL_MAIN_MOVE', playerId: 'p_1' });
  }
  const placeOwners = (s: MagicalAthleteState) => s.turnOrderIds.map((id) => getRacer(s, id)?.ownerId);

  it('swaps who controls the racers, and the next player still goes next', () => {
    let state = afterSwitcharooTurn([plain('b', 'p_2', 6), plain('c', 'p_3', 15)]);
    expect(state.promptQueue[0]).toMatchObject({
      kind: 'reaction_choice', reactionKind: 'switcharoo', actorPlayerId: 'p_1', targetOptions: ['b'],
    });

    state = applyAction(state, { type: 'REACTION_DECIDE', playerId: 'p_1', accept: true, targetInstanceId: 'b' });
    expect(getRacer(state, 'sw')?.ownerId).toBe('p_2');
    expect(getRacer(state, 'b')?.ownerId).toBe('p_1');
    // p_2 goes next, now with Switcharoo; p_1 doesn't get a second turn in a row.
    expect(placeOwners(state)).toEqual(['p_1', 'p_2', 'p_3']);
    expect(state.turn?.activeRacerId).toBe('sw');
    expect(state.promptQueue[0]?.actorPlayerId).toBe('p_2');
  });

  it('lets the Switcharoo player pick when several racers are within 1 space', () => {
    const state = afterSwitcharooTurn([plain('b', 'p_2', 6), plain('c', 'p_3', 4), plain('d', 'p_4', 12)]);
    expect(state.promptQueue[0]).toMatchObject({ kind: 'reaction_choice', targetOptions: ['b', 'c'] });
    // A racer that isn't within 1 space can't be picked.
    expect(applyAction(state, { type: 'REACTION_DECIDE', playerId: 'p_1', accept: true, targetInstanceId: 'd' })).toBe(state);

    const swapped = applyAction(state, { type: 'REACTION_DECIDE', playerId: 'p_1', accept: true, targetInstanceId: 'c' });
    expect(getRacer(swapped, 'sw')?.ownerId).toBe('p_3');
    expect(getRacer(swapped, 'c')?.ownerId).toBe('p_1');
    expect(getRacer(swapped, 'b')?.ownerId).toBe('p_2');
    expect(placeOwners(swapped)).toEqual(['p_1', 'p_2', 'p_3', 'p_4']);
    expect(swapped.turn?.activeRacerId).toBe('b');

    const kept = applyAction(state, { type: 'REACTION_DECIDE', playerId: 'p_1', accept: false });
    expect(getRacer(kept, 'sw')?.ownerId).toBe('p_1');
    expect(kept.turnOrderIds).toEqual(['sw', 'b', 'c', 'd']);
    expect(kept.turn?.activeRacerId).toBe('b');
  });

  it('AI only takes a racer ahead that has already moved this round', () => {
    // Turn order: b (p_2), Switcharoo (p_1), c (p_3). It is Switcharoo's turn, so b has moved.
    function aiChoice(bSpace: number) {
      const s = makeRacingSandbox([
        plain('b', 'p_2', bSpace),
        makeRacer({ instanceId: 'sw', racerId: 'switcharoo', ownerId: 'p_1', space: 3, fixedDieRoll: 2 }),
        plain('c', 'p_3', 6),
      ]);
      s.turn = { ...s.turn!, activeRacerId: 'sw' };
      s.turnCursor = 1;
      s.promptQueue = [preRoll('p_1', 'sw')];
      return chooseAiAction(applyAction(s, { type: 'ROLL_MAIN_MOVE', playerId: 'p_1' }));
    }
    expect(aiChoice(6)).toEqual({ type: 'REACTION_DECIDE', playerId: 'p_1', accept: true, targetInstanceId: 'b' });
    // Only c is in range, and c hasn't moved yet: taking it would push its turn back.
    expect(aiChoice(12)).toEqual({ type: 'REACTION_DECIDE', playerId: 'p_1', accept: false });
  });

  it('gives an extra turn earned on the same turn to the racer that earned it', () => {
    // Switcharoo also holds Hopfrog's power and ends 1 space behind p_2's racer.
    let state = afterSwitcharooTurn([plain('b', 'p_2', 6), plain('c', 'p_3', 15)], { copiedPowerIds: ['hopfrog'] });
    state = applyAction(state, { type: 'REACTION_DECIDE', playerId: 'p_1', accept: true, targetInstanceId: 'b' });
    expect(state.turn?.activeRacerId).toBe('sw');
    expect(state.promptQueue[0]?.actorPlayerId).toBe('p_2');
    // The cursor stays on p_1's place, so clockwise order resumes from there.
    expect(getRacer(state, state.turnOrderIds[state.turnCursor])?.ownerId).toBe('p_1');
  });
});

describe('Twist cards', () => {
  // Twisty Twirl is the track with the twist gate between spaces 13 and 14.
  function twistRace(racers: ActiveRacer[], twist: TwistId, raceNumber = 1): MagicalAthleteState {
    const s = makeRacingSandbox(racers, 'twisty_twirl');
    s.twistDeck = [twist];
    s.raceNumber = raceNumber;
    return s;
  }
  const move = (s: MagicalAthleteState, id: string, steps: number) =>
    moveRacer(s, getRacer(s, id)!, steps, { cause: 'main' });
  const trophies = (s: MagicalAthleteState, playerId: string) => getPlayer(s, playerId)!.trophies;

  describe('Season Finale', () => {
    // a (p_1) crosses the twist gate and draws Season Finale; b (p_2) and c (p_3) are racing too.
    function drawFinale(raceNumber = 1): MagicalAthleteState {
      const s = twistRace([plain('a', 'p_1', 13), plain('b', 'p_2', 20), plain('c', 'p_3', 5)], 'season_finale', raceNumber);
      move(s, 'a', 2);
      return s;
    }
    // b finishes 1st and a 2nd in the main race.
    function mainRaceOver(raceNumber = 1): MagicalAthleteState {
      const s = drawFinale(raceNumber);
      move(s, 'b', 10);
      move(s, 'a', 15);
      return s;
    }

    it('lets the race run until 1st and 2nd are decided', () => {
      const s = drawFinale();
      expect(s.activeTwists).toEqual(['season_finale']);
      // Nobody is cut or moved, and the turn order is untouched: the race just carries on.
      expect(s.activeRacers.map((r) => [r.instanceId, r.space, r.eliminated])).toEqual([
        ['a', 15, false],
        ['b', 20, false],
        ['c', 5, false],
      ]);
      expect(s.turnOrderIds).toEqual(['a', 'b', 'c']);
      expect(s.phase).toBe('racing');

      move(s, 'b', 10);
      expect(s.firstPlaceId).toBe('b');
      expect(s.phase).toBe('racing');
      expect(trophies(s, 'p_2')).toEqual([]);

      move(s, 'a', 15);
      expect(s.phase).toBe('race_summary');
      expect(s.lastRaceSummary).toMatchObject({ seasonFinale: 'next', firstPlaceInstanceId: 'b', secondPlaceInstanceId: 'a' });
      // No trophies and no race result yet: the finale decides them.
      expect(s.players.flatMap((p) => p.trophies)).toEqual([]);
      expect(s.raceSummaries).toEqual([]);
    });

    it('then races 1st and 2nd one-on-one from the second corner, 1st place first, for both trophies', () => {
      const finale = applyAction(mainRaceOver(), { type: 'START_NEXT_RACE' });
      expect(finale.phase).toBe('racing');
      expect(finale.raceNumber).toBe(1);
      expect(finale.turnOrderIds).toEqual(['b', 'a']);
      expect(finale.turn?.activeRacerId).toBe('b');
      expect(finale.promptQueue[0]).toMatchObject({ kind: 'pre_roll', actorPlayerId: 'p_2' });
      expect(getRacer(finale, 'b')).toMatchObject({ space: 15, finishedPlace: null, eliminated: false });
      expect(getRacer(finale, 'a')).toMatchObject({ space: 15, finishedPlace: null, eliminated: false });
      expect(getRacer(finale, 'c')?.eliminated).toBe(true);
      expect(isSittingOutFinale(finale, getRacer(finale, 'c')!)).toBe(true);
      expect(isSittingOutFinale(finale, getRacer(finale, 'a')!)).toBe(false);

      // a wins the finale: a takes Gold and b Silver, as the race's only result.
      move(finale, 'a', 15);
      expect(finale.phase).toBe('race_summary');
      expect(trophies(finale, 'p_1')).toEqual([{ race: 1, place: 1, points: GOLD_TROPHY_VALUES[0] }]);
      expect(trophies(finale, 'p_2')).toEqual([{ race: 1, place: 2, points: SILVER_TROPHY_VALUES[0] }]);
      expect(trophies(finale, 'p_3')).toEqual([]);
      expect(finale.raceSummaries).toHaveLength(1);
      expect(finale.raceSummaries[0]).toMatchObject({
        seasonFinale: 'done',
        firstPlaceInstanceId: 'a',
        secondPlaceInstanceId: 'b',
      });

      const next = applyAction(finale, { type: 'START_NEXT_RACE' });
      expect(next.phase).toBe('race_select');
      expect(next.raceNumber).toBe(2);
      expect(next.seasonFinale).toBeNull();
    });

    it('on the last race, plays the finale before the tournament ends', () => {
      const s = mainRaceOver(4);
      expect(s.totalRaces).toBe(4);
      expect(s.phase).toBe('race_summary');
      const finale = applyAction(s, { type: 'START_NEXT_RACE' });
      expect(finale.phase).toBe('racing');
      move(finale, 'b', 15);
      expect(finale.phase).toBe('game_over');
      expect(trophies(finale, 'p_2')).toEqual([{ race: 4, place: 1, points: GOLD_TROPHY_VALUES[3] }]);
      expect(trophies(finale, 'p_1')).toEqual([{ race: 4, place: 2, points: SILVER_TROPHY_VALUES[3] }]);
    });

    it('counts as a new race, so start-of-race powers trigger again for the two finalists', () => {
      const s = twistRace(
        [
          makeRacer({ instanceId: 'a', racerId: 'sisyphus', ownerId: 'p_1', space: 13 }),
          makeRacer({ instanceId: 'b', racerId: 'nepo_baby', ownerId: 'p_2', space: 20 }),
          makeRacer({ instanceId: 'c', racerId: 'hog_knight', ownerId: 'p_3', space: 5 }),
        ],
        'season_finale'
      );
      s.hogHolderInstanceId = 'c';
      move(s, 'a', 2);
      move(s, 'b', 10);
      move(s, 'a', 15);
      expect(s.lastRaceSummary?.seasonFinale).toBe('next');
      const chipsBefore = getPlayer(s, 'p_1')!.bronzePoints;

      const finale = applyAction(s, { type: 'START_NEXT_RACE' });
      expect(getPlayer(finale, 'p_1')!.bronzePoints).toBe(chipsBefore + 4); // Sisyphus takes 4 chips again
      expect(getRacer(finale, 'b')!.space).toBe(12); // Nepo Baby starts on the first corner
      expect(getRacer(finale, 'a')!.space).toBe(15);
      expect(finale.hogHolderInstanceId).toBeNull(); // Hog Knight sits out, and the Hog with it
    });

    it('has no finale when nobody else is left: the last racer standing takes Gold', () => {
      // b is M.O.U.T.H. and chomps a, the only other racer, after a draws the twist.
      const s = twistRace(
        [plain('a', 'p_1', 13), makeRacer({ instanceId: 'b', racerId: 'mouth', ownerId: 'p_2', space: 10 })],
        'season_finale'
      );
      move(s, 'a', 2);
      move(s, 'b', 5);
      expect(getRacer(s, 'a')?.eliminated).toBe(true);
      expect(s.phase).toBe('race_summary');
      expect(s.lastRaceSummary?.seasonFinale).toBeUndefined();
      expect(trophies(s, 'p_2')).toEqual([{ race: 1, place: 1, points: GOLD_TROPHY_VALUES[0] }]);
      expect(applyAction(s, { type: 'START_NEXT_RACE' }).phase).toBe('race_select');
    });

    it('puts a Gold already won on hold when the twist is drawn after 1st place finished', () => {
      const s = twistRace([plain('a', 'p_1', 13), plain('b', 'p_2', 25), plain('c', 'p_3', 5)], 'season_finale');
      move(s, 'b', 5);
      expect(trophies(s, 'p_2')).toHaveLength(1);
      move(s, 'a', 2);
      expect(trophies(s, 'p_2')).toEqual([]);
      move(s, 'a', 15);
      expect(s.lastRaceSummary).toMatchObject({ seasonFinale: 'next', firstPlaceInstanceId: 'b', secondPlaceInstanceId: 'a' });
    });
  });

  it('Mirror World finishes racers still on Start at once, in turn order from the current player', () => {
    // Turn order b, a, c, d and it is a's turn; b and c are still on Start.
    const s = twistRace(
      [plain('b', 'p_2', 0), plain('a', 'p_1', 13), plain('c', 'p_3', 0), plain('d', 'p_4', 6)],
      'mirror_world'
    );
    s.turnCursor = 1;
    s.turn = { ...s.turn!, activeRacerId: 'a' };
    move(s, 'a', 2);
    expect(s.raceDirection).toBe(-1);
    expect(s.firstPlaceId).toBe('c');
    expect(s.secondPlaceId).toBe('b');
    expect(s.phase).toBe('race_summary');
  });

  it('Randomness Has Randomly Ceased: each player rolls once, for all of their racers', () => {
    // 2-player double-racer game: p_1 runs a and c, p_2 runs b and d.
    const s = twistRace(
      [plain('a', 'p_1', 13), plain('b', 'p_2', 4), plain('c', 'p_1', 6), plain('d', 'p_2', 8)],
      'randomness_ceased'
    );
    move(s, 'a', 2);
    const die = (id: string) => getRacer(s, id)!.fixedDieRoll;
    for (const id of ['a', 'b', 'c', 'd']) expect(die(id)).toBeGreaterThanOrEqual(1);
    expect(die('c')).toBe(die('a'));
    expect(die('d')).toBe(die('b'));
    expect(s.log.filter((e) => e.text.includes('for everything for the rest of the race'))).toHaveLength(2);
  });

  it('a Stunner still turns a locked die into a 1', () => {
    function rollFrom4(stunnerSpace: number) {
      const s = makeRacingSandbox([
        plain('a', 'p_1', 4, { fixedDieRoll: 5 }),
        makeRacer({ instanceId: 'st', racerId: 'stunner', ownerId: 'p_2', space: stunnerSpace }),
      ]);
      s.promptQueue = [preRoll('p_1', 'a')];
      return applyAction(s, { type: 'ROLL_MAIN_MOVE', playerId: 'p_1' });
    }
    expect(getRacer(rollFrom4(20), 'a')!.space).toBe(9);
    const stunned = rollFrom4(5);
    expect(stunned.lastDie?.value).toBe(1);
    expect(getRacer(stunned, 'a')!.space).toBe(5);
  });

  it('the locked die is also what a player rolls for Curse Wands', () => {
    const s = makeRacingSandbox([
      plain('a', 'p_1', 2, { fixedDieRoll: 2 }),
      plain('b', 'p_2', 20),
      plain('c', 'p_3', 21),
      plain('d', 'p_4', 22),
      plain('e', 'p_5', 23),
    ]);
    s.activeTwists = ['curse_wands'];
    s.promptQueue = [preRoll('p_1', 'a')];
    const after = applyAction(s, { type: 'ROLL_MAIN_MOVE', playerId: 'p_1' });
    expect(getRacer(after, 'a')!.space).toBe(4);
    // After a's turn p_1 rolls their locked 2 for Curse Wands: b and c are skipped, d is up.
    expect(after.turn?.activeRacerId).toBe('d');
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

describe('Races stuck in a loop', () => {
  // Locked dice of 2 on Whirly World: space 4 → 6 → whirled back to 4, forever.
  const stuckRace = () => {
    const s = makeRacingSandbox(
      [
        plain('r1', 'p_1', 4, { fixedDieRoll: 2 }),
        plain('r2', 'p_2', 4, { fixedDieRoll: 2 }),
        plain('r3', 'p_3', 30, { finishedPlace: 1 }),
      ],
      'whirly_world'
    );
    s.firstPlaceId = 'r3';
    s.players[2].trophies = [{ race: s.raceNumber, place: 1, points: 3 }];
    s.promptQueue = [preRoll('p_1', 'r1')];
    return s;
  };
  const roll = (s: MagicalAthleteState) =>
    applyAction(s, { type: 'ROLL_MAIN_MOVE', playerId: s.promptQueue[0].actorPlayerId });

  it('warns on the first repeat, then ends the race: 1st keeps Gold, no one takes Silver', () => {
    let s = stuckRace();
    let rolls = 0;
    while (s.phase === 'racing' && rolls < 50) {
      s = roll(s);
      rolls += 1;
    }
    expect(s.phase).toBe('race_summary');
    expect(rolls).toBeLessThanOrEqual(6);
    expect(s.log.some((l) => l.text.includes('repeating itself'))).toBe(true);
    expect(s.lastRaceSummary).toMatchObject({ firstPlaceInstanceId: 'r3', secondPlaceInstanceId: null, secondPoints: 0 });
    expect(s.lastRaceSummary?.note).toContain('stuck in a loop');
    expect(s.players[2].trophies).toHaveLength(1);
    expect(s.players[0].trophies.concat(s.players[1].trophies)).toHaveLength(0);
  });

  it('keeps racing when something changes after the warning', () => {
    let s = stuckRace();
    for (let i = 0; i < 20 && !s.loopGuard?.repeating; i += 1) s = roll(s);
    expect(s.loopGuard?.repeating).toBe(true);
    for (const r of s.activeRacers) r.fixedDieRoll = 5;
    for (let i = 0; i < 3; i += 1) s = roll(s);
    expect(s.phase).toBe('racing');
  });
});

describe('A trip only costs the main move', () => {
  it('lets a tripped Hypnotist use its power, then stands up instead of rolling', () => {
    let s = makeRacingSandbox([
      plain('a', 'p_1', 5),
      makeRacer({ instanceId: 'hy', racerId: 'hypnotist', ownerId: 'p_2', space: 8, tripped: true }),
      plain('c', 'p_3', 20),
    ]);
    s.activeRacers[0].fixedDieRoll = 1;
    s.promptQueue = [preRoll('p_1', 'a')];
    s = applyAction(s, { type: 'ROLL_MAIN_MOVE', playerId: 'p_1' });
    expect(s.promptQueue[0]).toMatchObject({ kind: 'pre_roll', racerInstanceId: 'hy', standUp: true, canHypnotist: true });
    s = applyAction(s, { type: 'USE_HYPNOTIST', playerId: 'p_2', targetInstanceId: 'c' });
    expect(getRacer(s, 'c')?.space).toBe(8);
    // No power left: it stands up without moving and play passes on.
    expect(getRacer(s, 'hy')).toMatchObject({ space: 8, tripped: false });
    expect(s.turn?.activeRacerId).toBe('c');
  });

  it('skips straight past a tripped racer with nothing to use, and does not offer main-move powers', () => {
    let s = makeRacingSandbox([
      plain('a', 'p_1', 5, { fixedDieRoll: 1 }),
      makeRacer({ instanceId: 'legs', racerId: 'legs', ownerId: 'p_2', space: 8, tripped: true }),
      plain('c', 'p_3', 20),
    ]);
    s.promptQueue = [preRoll('p_1', 'a')];
    s = applyAction(s, { type: 'ROLL_MAIN_MOVE', playerId: 'p_1' });
    expect(getRacer(s, 'legs')).toMatchObject({ space: 8, tripped: false });
    expect(s.turn?.activeRacerId).toBe('c');
  });

  it('still fires start-of-turn powers: Lovable Loser earns its point while tripped', () => {
    let s = makeRacingSandbox([
      plain('a', 'p_1', 9, { fixedDieRoll: 1 }),
      makeRacer({ instanceId: 'll', racerId: 'lovable_loser', ownerId: 'p_2', space: 2, tripped: true }),
    ]);
    s.promptQueue = [preRoll('p_1', 'a')];
    s = applyAction(s, { type: 'ROLL_MAIN_MOVE', playerId: 'p_1' });
    expect(getPlayer(s, 'p_2')?.bronzePoints).toBe(1);
    expect(getRacer(s, 'll')?.tripped).toBe(false);
  });
});

describe('Arriving by warp counts as stopping', () => {
  const pair = (track: keyof typeof TRACKS = 'wild_wilds') =>
    makeRacingSandbox([plain('a', 'p_1', 20), plain('b', 'p_2', 8), plain('c', 'p_3', 27)], track);

  it('applies star chips, trip rocks and arrows', () => {
    let s = pair();
    warpRacer(s, getRacer(s, 'a')!, 13, 'test');
    expect(getPlayer(s, 'p_1')?.bronzePoints).toBe(1);
    warpRacer(s, getRacer(s, 'a')!, 5, 'test');
    expect(getRacer(s, 'a')?.tripped).toBe(true);
    s = pair();
    warpRacer(s, getRacer(s, 'a')!, 7, 'test');
    expect(getRacer(s, 'a')?.space).toBe(10);
  });

  it('goes through a whirl once and stays at the far end', () => {
    const s = pair('whirly_world');
    warpRacer(s, getRacer(s, 'a')!, 4, 'test');
    expect(getRacer(s, 'a')?.space).toBe(6);
  });

  it('charges the Hotel fee and trips on Baba Yaga', () => {
    const s = pair('mild_mile');
    s.activeRacers.push(makeRacer({ instanceId: 'baba', racerId: 'baba_yaga', ownerId: 'p_2', space: 12 }));
    s.activeRacers.push(makeRacer({ instanceId: 'hotel', racerId: 'hotel', ownerId: 'p_2', space: 14 }));
    getPlayer(s, 'p_1')!.bronzePoints = 2;
    warpRacer(s, getRacer(s, 'a')!, 14, 'test');
    expect(getPlayer(s, 'p_1')?.bronzePoints).toBe(1);
    warpRacer(s, getRacer(s, 'a')!, 12, 'test');
    expect(getRacer(s, 'a')?.tripped).toBe(true);
  });

  it('settles a duel started by a warp before offering the roll', () => {
    let s = makeRacingSandbox([
      makeRacer({ instanceId: 'hy', racerId: 'hypnotist', ownerId: 'p_1', space: 10 }),
      makeRacer({ instanceId: 'du', racerId: 'duelist', ownerId: 'p_2', space: 15 }),
    ]);
    s.promptQueue = [{ ...preRoll('p_1', 'hy'), canHypnotist: true, hypnotistTargets: ['du'] } as PendingPrompt];
    s = applyAction(s, { type: 'USE_HYPNOTIST', playerId: 'p_1', targetInstanceId: 'du' });
    expect(s.promptQueue.map((p) => p.kind)).toEqual(['reaction_choice']);
    s = applyAction(s, { type: 'REACTION_DECIDE', playerId: 'p_2', accept: false });
    expect(s.promptQueue.map((p) => p.kind)).toEqual(['pre_roll']);
    expect(s.turn?.activeRacerId).toBe('hy');
  });

  it('lands both racers after a Flip Flop swap', () => {
    let s = makeRacingSandbox(
      [makeRacer({ instanceId: 'ff', racerId: 'flip_flop', ownerId: 'p_1', space: 5 }), plain('b', 'p_2', 13)],
      'wild_wilds'
    );
    s.promptQueue = [{ ...preRoll('p_1', 'ff'), canFlipFlop: true, flipFlopTargets: ['b'] } as PendingPrompt];
    s = applyAction(s, { type: 'USE_FLIP_FLOP', playerId: 'p_1', targetInstanceId: 'b' });
    expect(getRacer(s, 'ff')?.space).toBe(13);
    expect(getPlayer(s, 'p_1')?.bronzePoints).toBe(1); // star on 13
    expect(s.log.some((l) => l.text.includes('Trip rock (space 5)'))).toBe(true);
  });

  it('does not set off stop powers when racers arrive together (Kraken)', () => {
    let s = makeRacingSandbox([
      makeRacer({ instanceId: 'kr', racerId: 'kraken', ownerId: 'p_1', space: 10 }),
      makeRacer({ instanceId: 'mo', racerId: 'mouth', ownerId: 'p_2', space: 15 }),
      makeRacer({ instanceId: 'ro', racerId: 'romantic', ownerId: 'p_3', space: 18 }),
    ]);
    s.promptQueue = [{ ...preRoll('p_1', 'kr'), canKraken: true } as PendingPrompt];
    s = applyAction(s, { type: 'USE_KRAKEN', playerId: 'p_1' });
    expect(s.activeRacers.map((r) => [r.space, r.eliminated])).toEqual([[10, false], [10, false], [10, false]]);
    expect(getRacer(s, 'mo')?.tripped).toBe(true);
  });
});

describe('Who goes first, and players with two racers', () => {
  const game = (count: number) =>
    createMagicalAthleteGame({
      players: Array.from({ length: count }, (_, i) => ({ id: `p_${i + 1}`, name: `P${i + 1}`, isAi: false })),
      edition: 'original',
      seed: 7,
    });
  const lineUp = (s: MagicalAthleteState, picks: RacerId[][]) => {
    s.phase = 'race_select';
    s.players.forEach((p, i) => (p.handRacerIds = [...picks[i]]));
    return s.players.reduce(
      (cur, p, i) => applyAction(cur, { type: 'LOCK_RACE_SELECTION', playerId: p.id, racerIds: picks[i] }),
      s
    );
  };
  const owners = (s: MagicalAthleteState) => s.turnOrderIds.map((id) => getRacer(s, id)?.ownerId);

  /** Ends a 4-player race: p_1 has already won, and p_2 now crosses for 2nd. */
  const endRace = (tweak: (s: MagicalAthleteState) => void) => {
    const s = makeRacingSandbox([
      plain('a', 'p_1', 30, { finishedPlace: 1 }),
      plain('b', 'p_2', 28),
      plain('c', 'p_3', 4),
      plain('d', 'p_4', 11),
    ]);
    s.firstPlaceId = 'a';
    tweak(s);
    moveRacer(s, getRacer(s, 'b')!, 2, { cause: 'power' });
    expect(s.phase).toBe('race_summary');
    return s;
  };

  it('starts the next race with the player farthest behind', () => {
    let s = endRace(() => {});
    expect(s.nextStartPlayerId).toBe('p_3');
    s = applyAction(s, { type: 'START_NEXT_RACE' });
    s = lineUp(s, [['gunk'], ['banana'], ['coach'], ['hare']]);
    expect(owners(s)).toEqual(['p_3', 'p_4', 'p_1', 'p_2']);
  });

  it('starts with the first racer eliminated when there was one', () => {
    const s = endRace((st) => {
      Object.assign(getRacer(st, 'd')!, { eliminated: true, eliminatedOrder: 1 });
    });
    expect(s.nextStartPlayerId).toBe('p_4');
  });

  it('rolls off a tie for farthest behind', () => {
    const s = endRace((st) => {
      getRacer(st, 'd')!.space = 4;
    });
    expect(['p_3', 'p_4']).toContain(s.nextStartPlayerId);
    expect(s.log.some((l) => l.text.startsWith('Roll-off'))).toBe(true);
  });

  it('with 2 players, starts with whoever scored least', () => {
    const s = makeRacingSandbox([plain('a', 'p_1', 28), plain('b', 'p_2', 5)]);
    moveRacer(s, getRacer(s, 'a')!, 2, { cause: 'power' });
    expect(s.phase).toBe('race_summary');
    expect(s.nextStartPlayerId).toBe('p_2');
  });

  it('moves both of a player’s racers back to back, in the order they choose', () => {
    let s = lineUp(game(2), [['gunk', 'banana'], ['coach', 'hare']]);
    expect(owners(s)).toEqual(['p_1', 'p_1', 'p_2', 'p_2']);
    for (const [playerId, racer] of [['p_1', 'banana'], ['p_2', 'coach']] as const) {
      expect(s.promptQueue[0]).toMatchObject({ kind: 'racer_order', actorPlayerId: playerId });
      const id = s.activeRacers.find((r) => r.racerId === racer)!.instanceId;
      s = applyAction(s, { type: 'RACER_ORDER_PICK', playerId, racerInstanceId: id });
    }
    expect(s.phase).toBe('racing');
    expect(s.turnOrderIds.map((id) => getRacer(s, id)?.racerId)).toEqual(['banana', 'gunk', 'coach', 'hare']);
  });
});
