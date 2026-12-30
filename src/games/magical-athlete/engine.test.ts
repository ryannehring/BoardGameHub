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
  getBorrowedPower,
  getEffectivePowers,
  getPlayer,
  getPlayerTotalPoints,
  getRacer,
  getRacerCards,
  getStandings,
  hasPower,
  isSittingOutFinale,
  moveRacer,
  warpRacer,
} from './engine';
import { makeRacer, makeRacingSandbox, plain, preRoll, racer, rig } from './testRace';
import type { ActiveRacer, EditionMode, MagicalAthleteState, PendingPrompt, RacerId, TwistId } from './types';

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

describe('Twist deck', () => {
  const cards = TWIST_CARDS.map((t) => t.id);
  const deckFor = (seed: number | string, edition: EditionMode = 'combined') =>
    createMagicalAthleteGame({
      players: ['A', 'B', 'C'].map((name, i) => ({ id: `p_${i + 1}`, name, isAi: false })),
      edition,
      seed,
    }).twistDeck;

  it.each(['combined', 'second_wind'] as const)('is a full deck in an order of its own for every seed (%s)', (edition) => {
    const decks = [1, 42, 904673026, 'friday night'].map((seed) => {
      const deck = deckFor(seed, edition);
      expect([...deck].sort()).toEqual([...cards].sort());
      expect(deck).not.toEqual(cards);
      expect(deckFor(seed, edition)).toEqual(deck);
      return deck.join();
    });
    expect(new Set(decks).size).toBe(decks.length);
  });

  it('puts every card on top about equally often', () => {
    const tops = Object.fromEntries(cards.map((id) => [id, 0])) as Record<TwistId, number>;
    for (let seed = 1; seed <= 2600; seed += 1) tops[deckFor(seed)[0]] += 1;
    // 200 times each on average.
    for (const id of cards) {
      expect(tops[id], id).toBeGreaterThan(150);
      expect(tops[id], id).toBeLessThan(250);
    }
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
      racerIds: getPlayer(s, 'p_1')!.handRacerIds.slice(0, 2),
    });
    expect(s.phase).toBe('race_select');
    s = applyAction(s, {
      type: 'LOCK_RACE_SELECTION',
      playerId: 'p_2',
      racerIds: getPlayer(s, 'p_2')!.handRacerIds.slice(0, 2),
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
      preserveOrder: true,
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

  it('Spoilsport cancelling after 1st place leaves that racer its Gold', () => {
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
    // Rulebook: no points for 1st or 2nd "unless they've finished when this happens".
    expect(state.lastRaceSummary?.firstPoints).toBe(3);
    expect(state.lastRaceSummary?.secondPoints).toBe(0);
    expect(state.players[0].trophies.filter((t) => t.race === state.raceNumber)).toHaveLength(1);
    expect(state.previousWinners).toContain('legs');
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

describe('Hopfrog and trips', () => {
  // Steps onto a trip space on its own turn, 1 space behind another racer.
  const trackId = 'wild_wilds';
  const t = 5;

  it('gets no extra turn for a turn that ends in a trip, nor for standing up from it', () => {
    const s = makeRacingSandbox([racer('f', 'hopfrog', 'p_1', t - 2), plain('b', 'p_2', t + 1)], trackId);
    rig(s, 2, 1, 1);
    s.promptQueue = [preRoll('p_1', 'f')];
    let after = applyAction(s, { type: 'ROLL_MAIN_MOVE', playerId: 'p_1' });
    if (after.turn?.activeRacerId === 'f') after = applyAction(after, { type: 'CONFIRM_MAIN_MOVE', playerId: 'p_1' });
    expect(getRacer(after, 'f')).toMatchObject({ space: t, tripped: true });
    expect(after.turn?.activeRacerId).toBe('b');
  });

  it('gets no extra turn for the turn spent standing up', () => {
    const s = makeRacingSandbox([racer('f', 'hopfrog', 'p_1', t), plain('b', 'p_2', t + 1)], trackId);
    getRacer(s, 'f')!.tripped = true;
    s.promptQueue = [preRoll('p_1', 'f')];
    const after = applyAction(s, { type: 'ROLL_MAIN_MOVE', playerId: 'p_1' });
    expect(getRacer(after, 'f')?.tripped).toBe(false);
    expect(after.turn?.activeRacerId).toBe('b');
  });
});

describe('Move trail', () => {
  it('records the walk to a Whirl and the ride through its tube', () => {
    const s = makeRacingSandbox([plain('a', 'p_1', 1), plain('b', 'p_2', 20)], 'whirly_world');
    moveRacer(s, getRacer(s, 'a')!, 3, { cause: 'main' });
    expect(s.moveTrail).toEqual([
      { id: 1, instanceId: 'a', from: 1, to: 4 },
      { id: 2, instanceId: 'a', from: 4, to: 6, tube: true },
    ]);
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

  describe('pop-ups', () => {
    const scenes = (s: MagicalAthleteState) => (s.recentCutscenes ?? []).map((c) => c.kind);

    it('follows the card with who it knocked out, in one pop-up', () => {
      const s = twistRace([plain('a', 'p_1', 13), plain('b', 'p_2', 5), plain('c', 'p_3', 6)], 'time_imp');
      move(s, 'a', 2);
      expect(scenes(s)).toEqual(['twist', 'twist_result']);
      expect(s.lastCutscene?.outcomes).toEqual([{ instanceId: 'a', text: 'Out of this race', out: true }]);
    });

    it('says how far racers moved, and what changed for the whole race', () => {
      const s = twistRace([plain('a', 'p_1', 13), plain('b', 'p_2', 1), plain('c', 'p_3', 6)], 'roast_chicken');
      move(s, 'a', 2);
      expect(s.lastCutscene?.outcomes?.find((o) => o.instanceId === 'b')?.text).toMatch(/^Space 1 → /);

      const m = twistRace([plain('a', 'p_1', 13), plain('b', 'p_2', 5)], 'mirror_world');
      move(m, 'a', 2);
      expect(m.lastCutscene?.notes?.[0]).toContain('the other way');
    });

    it('shows no result for a card that only sets a rule for later', () => {
      const s = twistRace([plain('a', 'p_1', 13), plain('b', 'p_2', 5)], 'curse_wands');
      move(s, 'a', 2);
      expect(scenes(s)).toEqual(['twist']);
    });
  });

  it('leave the table with the race they were drawn in', () => {
    const s = twistRace([plain('a', 'p_1', 13), plain('b', 'p_2', 5)], 'mirror_world');
    move(s, 'a', 2);
    s.weremouthSpace = 4;
    s.pinataSpaces = [20];
    s.phase = 'race_summary';
    expect(s).toMatchObject({ activeTwists: ['mirror_world'], raceDirection: -1 });
    // Everyone is picking for the next race now.
    expect(applyAction(s, { type: 'START_NEXT_RACE' })).toMatchObject({
      phase: 'race_select', raceNumber: 2, activeTwists: [], raceDirection: 1, weremouthSpace: null, pinataSpaces: [], twistDeck: [],
    });
  });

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

describe('Racer powers', () => {
  /** Player 1's first racer rolls its main move with these dice. */
  const roll = (s: MagicalAthleteState, ...dice: number[]) => {
    rig(s, ...dice);
    s.promptQueue = [preRoll('p_1', s.activeRacers[0].instanceId)];
    return applyAction(s, { type: 'ROLL_MAIN_MOVE', playerId: 'p_1' });
  };
  const keep = (s: MagicalAthleteState) => applyAction(s, { type: 'CONFIRM_MAIN_MOVE', playerId: 'p_1' });
  const at = (s: MagicalAthleteState, id: string) => getRacer(s, id)!.space;
  const race = (...racers: ActiveRacer[]) => makeRacingSandbox(racers);

  describe('Scoocher', () => {
    it('moves for Gunk, Hare and other powers that change a move', () => {
      const s = roll(race(racer('a', 'hare', 'p_1', 0), racer('g', 'gunk', 'p_2', 20), racer('sc', 'scoocher', 'p_3', 10)), 3);
      expect(at(s, 'a')).toBe(4); // 3 + 2 − 1
      expect(at(s, 'sc')).toBe(12);
    });

    it('moves for every space Leaptoad jumps over', () => {
      const s = race(racer('a', 'leaptoad', 'p_1', 0), plain('b', 'p_2', 1), plain('c', 'p_3', 2), racer('sc', 'scoocher', 'p_4', 20));
      moveRacer(s, getRacer(s, 'a')!, 1, { cause: 'power' });
      expect(at(s, 'a')).toBe(3);
      expect(at(s, 'sc')).toBe(22);
    });

    it('goes round a loop only once', () => {
      const s = race(racer('a', 'hare', 'p_1', 0), racer('hb', 'huge_baby', 'p_2', 11), racer('sc', 'scoocher', 'p_3', 10));
      expect(roll(s, 2).phase).toBe('racing');
    });
  });

  it('Dicemonger can reroll its own roll, without the +1', () => {
    let s = roll(race(racer('a', 'dicemonger', 'p_1', 0), plain('b', 'p_2', 20)), 1, 5);
    expect(s.promptQueue[0]).toMatchObject({ kind: 'post_roll', dicemongerAvailable: true });
    s = applyAction(s, { type: 'REROLL_MAIN_MOVE', playerId: 'p_1', source: 'dicemonger' });
    if (s.promptQueue[0]?.kind === 'post_roll') s = keep(s);
    expect(at(s, 'a')).toBe(5);
  });

  describe('Party Pooper', () => {
    it('rerolls its own sixes too, and moves 1', () => {
      const s = roll(race(racer('a', 'party_pooper', 'p_1', 0), plain('b', 'p_2', 20)), 6, 3);
      expect(at(s, 'a')).toBe(4);
    });

    it('rerolls a six in a duel', () => {
      const s = race(racer('d', 'duelist', 'p_1', 5), plain('b', 'p_2', 1), racer('pp', 'party_pooper', 'p_3', 20));
      moveRacer(s, getRacer(s, 'b')!, 4, { cause: 'power' });
      rig(s, 6, 2, 1); // Duelist's 6 becomes a 2, against a 1
      const out = applyAction(s, { type: 'REACTION_DECIDE', playerId: 'p_1', accept: true });
      expect(at(out, 'pp')).toBe(21);
      expect(at(out, 'd')).toBe(7);
    });
  });

  it('Copy Cat has no power while it leads alone, and its player settles ties on any turn', () => {
    const alone = race(racer('a', 'copy_cat', 'p_1', 9), racer('b', 'hare', 'p_2', 4));
    expect(getEffectivePowers(alone, alone.activeRacers[0]).has('hare')).toBe(false);

    const s = roll(
      race(plain('a', 'p_1', 0), plain('b', 'p_2', 2), racer('cc', 'copy_cat', 'p_3', 1), racer('h', 'hare', 'p_4', 9), racer('g', 'coach', 'p_5', 9)),
      3
    );
    // Player 2's turn is starting, but Copy Cat's player is the one asked.
    expect(s.turn?.activeRacerId).toBe('b');
    expect(s.promptQueue[0]).toMatchObject({ kind: 'copy_cat_pick', actorPlayerId: 'p_3', tiedLeaderIds: ['h', 'g'] });
  });

  it('Heckler counts its own turn', () => {
    const s = roll(race(racer('a', 'heckler', 'p_1', 0), plain('b', 'p_2', 20)), 1);
    expect(at(s, 'a')).toBe(3);
  });

  it('Skipper goes again on its own 1', () => {
    const s = roll(race(racer('a', 'skipper', 'p_1', 0), plain('b', 'p_2', 20)), 1);
    expect(at(s, 'a')).toBe(1);
    expect(s.turn?.activeRacerId).toBe('a');
  });

  it('Genius keeps going for as long as it predicts right', () => {
    let s = race(racer('a', 'genius', 'p_1', 0), plain('b', 'p_2', 20));
    for (let turn = 1; turn <= 3; turn += 1) {
      s.turn!.geniusPrediction = 2;
      s = roll(s, 2);
      expect(at(s, 'a')).toBe(turn * 2);
      expect(s.turn?.activeRacerId).toBe('a');
    }
  });

  it('Magical Athlete takes another turn for every 4', () => {
    let s = race(racer('a', 'magical_athlete', 'p_1', 0), plain('b', 'p_2', 20));
    s = roll(roll(s, 4), 4);
    expect(s.turn?.activeRacerId).toBe('a');
  });

  it('Magical Athlete trips everyone on the space its 3 warps to', () => {
    let s = roll(race(racer('a', 'magical_athlete', 'p_1', 0), plain('b', 'p_2', 9), plain('c', 'p_3', 9)), 3);
    if (s.promptQueue[0]?.kind === 'magical_athlete_target') {
      s = applyAction(s, { type: 'MAGICAL_ATHLETE_PICK_TARGET', playerId: 'p_1', targetInstanceId: 'b' });
    }
    expect(at(s, 'a')).toBe(9);
    expect(s.log.filter((l) => l.text.endsWith('was tripped!'))).toHaveLength(2);
  });

  it('a Mastermind that predicts itself takes 1st and 2nd', () => {
    const s = race(racer('a', 'mastermind', 'p_1', 28, { mastermindPickId: 'a' }), plain('b', 'p_2', 5), plain('c', 'p_3', 5));
    moveRacer(s, getRacer(s, 'a')!, 2, { cause: 'main' });
    expect(s.phase).toBe('race_summary');
    expect([s.firstPlaceId, s.secondPlaceId]).toEqual(['a', 'a']);
    expect(getPlayer(s, 'p_1')!.trophies.map((t) => t.place)).toEqual([1, 2]);
  });

  it('Doppelgängster is eliminated if it finishes first itself', () => {
    const s = race(racer('a', 'doppelgangster', 'p_1', 28), plain('b', 'p_2', 5), plain('c', 'p_3', 5));
    moveRacer(s, getRacer(s, 'a')!, 2, { cause: 'main' });
    expect(getRacer(s, 'a')!.eliminated).toBe(true);
    expect(s.firstPlaceId).toBeNull();
    expect(s.phase).toBe('racing');
  });

  it('Gloth still pays out when Spoilsport cancels the race', () => {
    const s = roll(race(plain('a', 'p_1', 20), racer('sp', 'spoilsport', 'p_2', 0), racer('g', 'gloth', 'p_3', 15)), 2);
    expect(s.phase).toBe('race_summary');
    expect(s.lastRaceSummary?.cancelledBySpoilsportId).toBe('sp');
    expect(getPlayer(s, 'p_3')!.bronzePoints).toBe(3);
  });

  it('Cheatah cannot skip its power by rolling, and its secret number is not a roll', () => {
    let s = roll(race(plain('z', 'p_1', 5), racer('ch', 'cheatah', 'p_2', 0), racer('sk', 'skipper', 'p_3', 20), plain('q', 'p_4', 3)), 2);
    expect(s.promptQueue[0]).toMatchObject({ kind: 'pre_roll', racerInstanceId: 'ch', rollBlocked: 'cheatah', canCheatah: true });
    expect(applyAction(s, { type: 'ROLL_MAIN_MOVE', playerId: 'p_2' })).toBe(s);
    s = applyAction(s, { type: 'START_CHEATAH', playerId: 'p_2' });
    s = applyAction(s, { type: 'CHEATAH_SECRET_PICK', playerId: 'p_2', value: 1 });
    const guesser = s.promptQueue[0].actorPlayerId;
    s = applyAction(s, { type: 'CHEATAH_GUESS', playerId: guesser, value: 5 });
    expect(at(s, 'ch')).toBe(1);
    expect(s.log.some((l) => l.text.includes('goes next'))).toBe(false);
  });

  it('Diva must pick a swap when it is tied before she can roll', () => {
    const s = roll(race(plain('a', 'p_1', 0), racer('dv', 'diva', 'p_2', 1), plain('c', 'p_3', 9), plain('d', 'p_4', 9)), 2);
    const top = s.promptQueue[0];
    expect(top).toMatchObject({ kind: 'pre_roll', racerInstanceId: 'dv', rollBlocked: 'diva', canDivaTie: true });
    expect(applyAction(s, { type: 'ROLL_MAIN_MOVE', playerId: 'p_2' })).toBe(s);
    const target = top.kind === 'pre_roll' ? top.divaTargets[0] : '';
    const swapped = applyAction(s, { type: 'DIVA_PICK_TARGET', playerId: 'p_2', targetInstanceId: target });
    expect(swapped).not.toBe(s);
    expect(swapped.promptQueue[0]).toMatchObject({ kind: 'pre_roll', racerInstanceId: 'dv' });
    expect(swapped.promptQueue[0]).not.toHaveProperty('rollBlocked');
  });

  describe('Mr. Dice Guy', () => {
    it('sets off powers with dice he does not use', () => {
      let s = roll(
        race(racer('a', 'mr_dice_guy', 'p_1', 12), racer('lk', 'lackey', 'p_2', 20), racer('ls', 'le_saboteur', 'p_3', 25)),
        2, 2, 3, 4, 5, 6
      );
      s = applyAction(s, { type: 'PICK_MR_DICE_VALUE', playerId: 'p_1', value: 2 });
      expect(at(s, 'lk')).toBe(22);
      expect(at(s, 'a')).toBe(10);
    });

    it('has to reroll sixes with Party Pooper in the race', () => {
      const s = roll(race(racer('a', 'mr_dice_guy', 'p_1', 0), racer('pp', 'party_pooper', 'p_2', 20)), 6, 1, 1, 2, 3, 4, 5);
      expect(s.turn?.rawRollDice).toEqual([1, 1, 2, 3, 4, 5]);
      expect(at(s, 'pp')).toBe(21);
    });
  });

  describe('Show-Off', () => {
    it('can still roll higher after Critic lets the roll stand', () => {
      let s = roll(race(racer('a', 'show_off', 'p_1', 10), racer('cr', 'critic', 'p_2', 0)), 2);
      expect(s.promptQueue[0].kind).toBe('critic_interrupt');
      s = applyAction(s, { type: 'CRITIC_DECIDE', playerId: 'p_2', forceReroll: false });
      expect(s.promptQueue[0]).toMatchObject({ kind: 'post_roll', canShowOff: true });
    });

    it('goes backwards its whole total if any of its rolls was a 3', () => {
      let s = roll(race(racer('a', 'show_off', 'p_1', 12), racer('ls', 'le_saboteur', 'p_2', 25)), 3, 5);
      s = keep(applyAction(s, { type: 'SHOW_OFF_ROLL_AGAIN', playerId: 'p_1' }));
      expect(at(s, 'a')).toBe(4);
    });
  });

  it('Blunderdog and Le Saboteur: two reversals go forward, and a backwards move is not tripled', () => {
    const leading = roll(race(racer('a', 'blunderdog', 'p_1', 12), racer('ls', 'le_saboteur', 'p_2', 2)), 3);
    expect(at(leading, 'a')).toBe(15);
    const last = roll(race(racer('a', 'blunderdog', 'p_1', 12), racer('ls', 'le_saboteur', 'p_2', 25)), 3);
    expect(at(last, 'a')).toBe(9);
  });

  it('Suckerfish can follow any move off its space, not just a main move', () => {
    let s = race(plain('a', 'p_1', 5), racer('sf', 'suckerfish', 'p_2', 5), plain('c', 'p_3', 20));
    moveRacer(s, getRacer(s, 'a')!, -2, { cause: 'power' });
    expect(s.promptQueue[0]).toMatchObject({ reactionKind: 'suckerfish', actorPlayerId: 'p_2' });
    s = applyAction(s, { type: 'REACTION_DECIDE', playerId: 'p_2', accept: true });
    expect(at(s, 'sf')).toBe(3);
  });

  it('Suckerfish and Romantic do not chase each other round an arrow forever', () => {
    let s = makeRacingSandbox(
      [racer('ro', 'romantic', 'p_1', 12), racer('sf', 'suckerfish', 'p_2', 12), plain('c', 'p_3', 0)],
      'wild_wilds'
    );
    moveRacer(s, getRacer(s, 'ro')!, 4, { cause: 'power' });
    let steps = 0;
    for (; s.promptQueue[0]?.kind === 'reaction_choice' && steps < 100; steps += 1) {
      s = applyAction(s, { type: 'REACTION_DECIDE', playerId: 'p_2', accept: true });
    }
    expect(steps).toBeGreaterThan(0);
    expect(steps).toBeLessThan(20);
  });

  it('Duelist picks an opponent, and can duel again in the same turn', () => {
    let s = race(racer('d', 'duelist', 'p_1', 3), plain('b', 'p_2', 5), plain('c', 'p_3', 5), plain('e', 'p_4', 7));
    moveRacer(s, getRacer(s, 'd')!, 2, { cause: 'power' });
    expect(s.promptQueue[0]).toMatchObject({ reactionKind: 'duelist', targetOptions: ['b', 'c'] });
    rig(s, 5, 2);
    s = applyAction(s, { type: 'REACTION_DECIDE', playerId: 'p_1', accept: true, targetInstanceId: 'c' });
    expect(at(s, 'd')).toBe(7);
    expect(s.promptQueue[0]).toMatchObject({ reactionKind: 'duelist', targetOptions: ['e'] });
  });

  it('Stepdad takes on a new stepkid when the first is eliminated', () => {
    const s = race(plain('c', 'p_3', 0), racer('sd', 'stepdad', 'p_1', 10), plain('b', 'p_2', 0, { eliminated: true }));
    rig(s, 2);
    s.promptQueue = [preRoll('p_3', 'c')];
    expect(at(applyAction(s, { type: 'ROLL_MAIN_MOVE', playerId: 'p_3' }), 'c')).toBe(4);
  });

  it('Understudy uses a copied before-the-race power', () => {
    const s = race(racer('u', 'understudy', 'p_1', 0), racer('hk', 'hog_knight', 'p_2', 0), racer('si', 'sisyphus', 'p_3', 0));
    s.phase = 'pre_race';
    s.turn = null;
    s.hogHolderInstanceId = 'hk';
    s.promptQueue = [{ kind: 'understudy_pick', actorPlayerId: 'p_1', racerInstanceId: 'u', targetInstanceIds: ['hk', 'si'] }];
    const chips = applyAction(s, { type: 'UNDERSTUDY_PICK', playerId: 'p_1', targetInstanceId: 'si' });
    expect(getPlayer(chips, 'p_1')!.bronzePoints).toBe(4);
    const hog = applyAction(s, { type: 'UNDERSTUDY_PICK', playerId: 'p_1', targetInstanceId: 'hk' });
    expect([hog.hogHolderInstanceId, hog.secondHogHolderId]).toEqual(['hk', 'u']);
  });

  it('Stickler counts the spaces Leaptoad jumps over', () => {
    const s = race(racer('a', 'leaptoad', 'p_1', 27), plain('b', 'p_2', 28), racer('st', 'stickler', 'p_3', 0));
    moveRacer(s, getRacer(s, 'a')!, 3, { cause: 'main' });
    expect(at(s, 'a')).toBe(27);
  });

  it('a racer pushed back by Huge Baby has not passed the racer behind her', () => {
    const s = race(plain('a', 'p_1', 4), racer('b', 'banana', 'p_2', 9), racer('hb', 'huge_baby', 'p_3', 10));
    moveRacer(s, getRacer(s, 'a')!, 6, { cause: 'main' });
    expect(at(s, 'a')).toBe(9);
    expect(getRacer(s, 'a')!.tripped).toBe(false);
  });

  describe('Passing counts backwards too', () => {
    it('trips a racer knocked back past Banana, and a Penguin that is passed', () => {
      const s = race(plain('a', 'p_1', 10), racer('b', 'banana', 'p_2', 8), racer('pg', 'penguin', 'p_3', 7));
      moveRacer(s, getRacer(s, 'a')!, -4, { cause: 'power' });
      expect(getRacer(s, 'a')!.tripped).toBe(true);
      expect(getRacer(s, 'pg')!.tripped).toBe(true);
    });

    it('does not count a racer that only lands level', () => {
      const s = race(plain('a', 'p_1', 10), racer('b', 'banana', 'p_2', 8));
      moveRacer(s, getRacer(s, 'a')!, -2, { cause: 'power' });
      expect(getRacer(s, 'a')!.tripped).toBe(false);
    });
  });

  describe('"The lead racer" and "last place" can be the racer itself', () => {
    it('gives Kingtripper no target while it leads alone, and the others when tied', () => {
      const alone = roll(race(plain('a', 'p_1', 0), racer('kt', 'kingtripper', 'p_2', 15), plain('c', 'p_3', 9)), 2);
      expect(alone.promptQueue[0]).toMatchObject({ racerInstanceId: 'kt', canKingtripper: false });
      const tied = roll(race(plain('a', 'p_1', 0), racer('kt', 'kingtripper', 'p_2', 15), plain('c', 'p_3', 15)), 2);
      expect(tied.promptQueue[0]).toMatchObject({ canKingtripper: true, kingtripperTargets: ['c'] });
    });

    it('sends Magical Athlete back 5 when it leads and rolls a 5', () => {
      const s = roll(race(racer('a', 'magical_athlete', 'p_1', 15), plain('b', 'p_2', 4)), 5);
      expect([at(s, 'a'), at(s, 'b')]).toEqual([10, 4]);
    });

    it('brings nobody when Magical Athlete is last itself and rolls a 2', () => {
      const s = roll(race(racer('a', 'magical_athlete', 'p_1', 3), plain('b', 'p_2', 9)), 2);
      expect([at(s, 'a'), at(s, 'b')]).toEqual([3, 9]);
    });
  });
});

describe('What the pop-ups tell', () => {
  const kinds = (s: MagicalAthleteState) => (s.recentCutscenes ?? []).map((c) => c.kind);

  it('turns over the secret picks in turn order', () => {
    let s: MagicalAthleteState = createMagicalAthleteGame({ players: ['p_1', 'p_2', 'p_3'].map((id) => ({ id, name: id, isAi: false })), seed: 3 });
    const racers: RacerId[] = ['legs', 'coach', 'hare'];
    s = { ...s, phase: 'race_select', raceNumber: 2, nextStartPlayerId: 'p_2', players: s.players.map((p, i) => ({ ...p, handRacerIds: [racers[i]] })) };
    s.players.forEach((p, i) => { s = applyAction(s, { type: 'LOCK_RACE_SELECTION', playerId: p.id, racerIds: [racers[i]] }); });
    expect(s.phase).toBe('racing');
    expect(kinds(s)).toEqual(['lineup']);
    expect(s.lastCutscene?.lineup?.map((r) => [r.racerId, r.ownerId])).toEqual([['coach', 'p_2'], ['hare', 'p_3'], ['legs', 'p_1']]);
  });

  it('keeps where everybody stood before a duel, with the dice of both', () => {
    let s = makeRacingSandbox([racer('d', 'duelist', 'p_1', 3), plain('b', 'p_2', 5), plain('c', 'p_3', 20)]);
    moveRacer(s, getRacer(s, 'd')!, 2, { cause: 'power' });
    rig(s, 2, 6);
    s = applyAction(s, { type: 'REACTION_DECIDE', playerId: 'p_1', accept: true, targetInstanceId: 'b' });
    expect(getRacer(s, 'b')!.space).toBe(7);
    expect(s.lastCutscene).toMatchObject({ kind: 'duel', dice: [2, 6], playerIds: ['p_1', 'p_2'], before: { racers: { b: { space: 5 }, d: { space: 5 } } } });
    // Nothing that the pop-up tells is in the log yet.
    const told = s.log.filter((e) => e.id > s.lastCutscene!.before!.event).map((e) => e.text);
    expect(told[0]).toMatch(/^DUEL!/);
  });

  it('leaves a racer on the board until the pop-up says that it is out', () => {
    const s = makeRacingSandbox([racer('m', 'mouth', 'p_1', 3), plain('b', 'p_2', 5), plain('c', 'p_3', 20)]);
    moveRacer(s, getRacer(s, 'm')!, 2, { cause: 'main' });
    expect(getRacer(s, 'b')!.eliminated).toBe(true);
    expect(s.lastCutscene).toMatchObject({
      kind: 'elimination', leftRacerId: 'mouth', playerIds: ['p_2'], before: { racers: { b: { space: 5, eliminated: false }, m: { space: 5 } } },
    });
  });

  it('says why the race is over when only one racer is left', () => {
    const s = makeRacingSandbox([racer('m', 'mouth', 'p_1', 3), plain('b', 'p_2', 5)]);
    moveRacer(s, getRacer(s, 'm')!, 2, { cause: 'main' });
    expect(s.log.map((e) => e.text)).toContain('Nobody else is left on the track: P1’s M.O.U.T.H. runs home.');
    expect(kinds(s)).toEqual(['elimination', 'podium']);
    expect(s.phase).toBe('race_summary');
  });

  it('does not tell who leads after the last race: the points are counted first', () => {
    const over = (raceNumber: number) => {
      const s = makeRacingSandbox([plain('a', 'p_1', 28), plain('b', 'p_2', 29)]);
      s.raceNumber = raceNumber;
      moveRacer(s, getRacer(s, 'a')!, 3, { cause: 'main' });
      moveRacer(s, getRacer(s, 'b')!, 3, { cause: 'main' });
      return s;
    };
    expect(over(1).lastCutscene).toMatchObject({ kind: 'podium', subtitle: 'P1 leads with 3 points.' });
    expect(over(4)).toMatchObject({ phase: 'game_over', lastCutscene: { kind: 'podium', subtitle: 'That was the last race. Now the points are counted.' } });
  });
});

describe('How a roll becomes a walk', () => {
  const roll = (s: MagicalAthleteState, ...dice: number[]) => {
    rig(s, ...dice);
    s.promptQueue = [preRoll('p_1', s.activeRacers[0].instanceId)];
    return applyAction(s, { type: 'ROLL_MAIN_MOVE', playerId: 'p_1' });
  };

  it('names everything that changed the number', () => {
    const s = roll(makeRacingSandbox([racer('a', 'blimp', 'p_1', 0), racer('g', 'gunk', 'p_2', 20)]), 5);
    expect(s.lastWalk).toMatchObject({ instanceId: 'a', dieSeq: s.lastDie!.seq, total: 7, changed: true, text: '5 + 3 (Blimp) − 1 (Gunk) = 7 spaces' });
    expect(s.log.map((e) => e.text)).toContain('P1’s Blimp: 5 + 3 (Blimp) − 1 (Gunk) = 7 spaces.');
    expect(getRacer(s, 'a')!.space).toBe(7);
  });

  it('is as far as the die when nothing changed it', () => {
    const s = roll(makeRacingSandbox([plain('a', 'p_1', 0), plain('b', 'p_2', 20)]), 1);
    expect(s.lastWalk).toMatchObject({ total: 1, changed: false, text: '1 space' });
  });

  it('counts a walk without a roll as the main move: by the Scrying Pool, a Mole that digs 6 is out', () => {
    const s = makeRacingSandbox([racer('m', 'mole', 'p_1', 3), racer('l', 'legs', 'p_2', 9), plain('c', 'p_3', 15)]);
    s.activeTwists = ['scrying_pool'];
    s.promptQueue = [{ ...preRoll('p_1', 'm'), canMole: true } as PendingPrompt];
    const dug = applyAction(s, { type: 'USE_MOLE', playerId: 'p_1' });
    expect(getRacer(dug, 'm')).toMatchObject({ eliminated: true, space: 3 });
    expect(dug.promptQueue[0]).toMatchObject({ kind: 'pre_roll', racerInstanceId: 'l', canLegs: true });
    // Five are allowed.
    expect(getRacer(applyAction(dug, { type: 'USE_LEGS', playerId: 'p_2' }), 'l')).toMatchObject({ eliminated: false, space: 14 });
    // The computer digs everywhere else.
    expect(chooseAiAction(s)).toEqual({ type: 'ROLL_MAIN_MOVE', playerId: 'p_1' });
    expect(chooseAiAction({ ...s, activeTwists: [] })).toEqual({ type: 'USE_MOLE', playerId: 'p_1' });
  });

  it('lets the player of The Hose see the walk first, and then roll for the spray', () => {
    let s = roll(makeRacingSandbox([racer('a', 'the_hose', 'p_1', 0), plain('b', 'p_2', 6), plain('c', 'p_3', 12)]), 4, 3);
    expect(getRacer(s, 'a')!.space).toBe(4);
    expect(s.lastDie?.value).toBe(4);
    expect(s.promptQueue).toEqual([{ kind: 'hose_spray', actorPlayerId: 'p_1', racerInstanceId: 'a' }]);
    expect(applyAction(s, { type: 'HOSE_SPRAY', playerId: 'p_2' })).toBe(s);
    s = applyAction(s, { type: 'HOSE_SPRAY', playerId: 'p_1' });
    expect(s.lastDie?.value).toBe(3);
    expect(s.log.map((e) => e.text)).toContain('P1’s Hose sprays 3 spaces ahead: P2’s Gunk trips.');
    expect(s.log.find((e) => e.you?.p_2)?.you?.p_2).toBe('P1’s Hose sprayed your Gunk: it tripped, so next turn it only stands up.');
    // The tripped racer has stood up on its turn, and that was all.
    expect(s.turn?.activeRacerId).toBe('c');
  });
});

describe('Somebody goes away, or comes later', () => {
  const table = () => {
    const s = makeRacingSandbox([plain('a', 'p_1', 0), plain('b', 'p_2', 3), plain('c', 'p_3', 6)]);
    s.players[2].isAi = true;
    s.promptQueue = [preRoll('p_1', 'a')];
    return s;
  };

  it('lets the computer play for them until they are back', () => {
    const away = applyAction(table(), { type: 'STAND_IN', playerId: 'p_1', on: true });
    expect(getPlayer(away, 'p_1')).toMatchObject({ isAi: true, standIn: true, name: 'P1' });
    expect(chooseAiAction(away)).toEqual({ type: 'ROLL_MAIN_MOVE', playerId: 'p_1' });
    expect(applyAction(away, { type: 'STAND_IN', playerId: 'p_1', on: true })).toBe(away);
    const back = applyAction(away, { type: 'STAND_IN', playerId: 'p_1', on: false });
    expect(getPlayer(back, 'p_1')!.isAi).toBe(false);
    expect(getPlayer(back, 'p_1')!.standIn).toBeUndefined();
    // Nobody stands in for a computer player.
    expect(applyAction(back, { type: 'STAND_IN', playerId: 'p_3', on: false })).toBe(back);
  });

  it('gives the seat of a computer player to somebody new, with its racers and points', () => {
    const s = table();
    s.players[2].bronzePoints = 2;
    const after = applyAction(s, { type: 'TAKE_OVER', playerId: 'p_3', name: ' P1 ' });
    expect(getPlayer(after, 'p_3')).toMatchObject({ isAi: false, name: 'P1 2', bronzePoints: 2 });
    expect(getRacer(after, 'c')!.ownerId).toBe('p_3');
    // A person keeps their seat, also while the computer plays for them.
    expect(applyAction(after, { type: 'TAKE_OVER', playerId: 'p_2', name: 'Zoe' })).toBe(after);
    const away = applyAction(after, { type: 'STAND_IN', playerId: 'p_2', on: true });
    expect(applyAction(away, { type: 'TAKE_OVER', playerId: 'p_2', name: 'Zoe' })).toBe(away);
  });
});

describe('A racer shows the power it has', () => {
  it('Swap Meet changes the racer itself and keeps its place on the track', () => {
    let s = makeRacingSandbox([
      plain('a', 'p_1', 4),
      racer('b', 'mush', 'p_2', 9, { copiedPowerIds: ['hopfrog'], tripped: true, krakenUsed: true }),
    ]);
    const order = [...s.turnOrderIds];
    s.promptQueue = [
      { kind: 'swap_meet_pick', actorPlayerId: 'p_2', racerInstanceId: 'b', offeredRacerId: 'banana' },
    ];
    s = applyAction(s, { type: 'SWAP_MEET_DECIDE', playerId: 'p_2', accept: true });
    const b = getRacer(s, 'b')!;
    expect([b.racerId, b.space, b.tripped, b.krakenUsed]).toEqual(['banana', 9, true, false]);
    expect(getRacerCards(s, b)).toEqual(['banana']);
    expect(hasPower(s, b, 'mush')).toBe(false);
    expect(hasPower(s, b, 'hopfrog')).toBe(false);
    expect(s.turnOrderIds).toEqual(order);
  });

  it('keeps the racer when the swap is turned down', () => {
    let s = makeRacingSandbox([racer('a', 'mush', 'p_1', 9), plain('b', 'p_2', 4)]);
    s.promptQueue = [
      { kind: 'swap_meet_pick', actorPlayerId: 'p_1', racerInstanceId: 'a', offeredRacerId: 'banana' },
    ];
    s = applyAction(s, { type: 'SWAP_MEET_DECIDE', playerId: 'p_1', accept: false });
    expect(getRacer(s, 'a')!.racerId).toBe('mush');
  });

  it('puts the borrowed card first for Egg, Mush and Copy Cat, which keep their own token', () => {
    const s = makeRacingSandbox([
      racer('egg', 'egg', 'p_1', 3, { replacedOwnPower: true, copiedPowerIds: ['banana'] }),
      racer('mush', 'mush', 'p_2', 4, { copiedPowerIds: ['hopfrog'] }),
      racer('cat', 'copy_cat', 'p_3', 5),
      racer('lead', 'romantic', 'p_4', 8),
    ]);
    const cards = (id: string) => getRacerCards(s, getRacer(s, id)!);
    expect(cards('egg')).toEqual(['banana']);
    expect(cards('mush')).toEqual(['hopfrog', 'mush']);
    expect(cards('cat')).toEqual(['romantic', 'copy_cat']);
    expect(getBorrowedPower(s, getRacer(s, 'lead')!)).toBeNull();
    getRacer(s, 'cat')!.space = 12; // alone in the lead: nobody to copy
    expect(cards('cat')).toEqual(['copy_cat']);
  });
});

describe('Draft order randomization and Wave 2 rotation', () => {
  it('randomizes draft & seating order by default instead of following join order', () => {
    const joined = [
      { id: 'p_1', name: 'Host', isAi: false },
      { id: 'p_2', name: 'Alice', isAi: false },
      { id: 'p_3', name: 'Bob', isAi: false },
      { id: 'p_4', name: 'Bot', isAi: true },
    ];
    const firstCounts: Record<string, number> = { p_1: 0, p_2: 0, p_3: 0, p_4: 0 };
    const seenOrders = new Set<string>();
    for (let seed = 1; seed <= 1200; seed += 1) {
      const s = createMagicalAthleteGame({ players: joined, edition: 'combined', seed });
      const firstId = s.draftOrder[0];
      firstCounts[firstId] += 1;
      seenOrders.add(s.players.map((p) => p.id).join(','));
    }
    // Every player should draft 1st ~300 times out of 1200 (never locked to whoever joined first).
    for (const id of ['p_1', 'p_2', 'p_3', 'p_4']) {
      expect(firstCounts[id], id).toBeGreaterThan(220);
      expect(firstCounts[id], id).toBeLessThan(380);
    }
    // All 4! = 24 permutations should appear across 1200 seeds.
    expect(seenOrders.size).toBe(24);

    // Same seed reproduces the exact same shuffled draft order deterministically.
    const a = createMagicalAthleteGame({ players: joined, edition: 'combined', seed: 777 });
    const b = createMagicalAthleteGame({ players: joined, edition: 'combined', seed: 777 });
    expect(a.draftOrder).toEqual(b.draftOrder);
    expect(a.players.map((p) => p.id)).toEqual(b.players.map((p) => p.id));

    // Twist deck stays independent of player list / order (twistMemory invariant).
    const emptyDeck = createMagicalAthleteGame({ players: [], edition: 'combined', seed: 777 }).twistDeck;
    expect(a.twistDeck).toEqual(emptyDeck);
  });

  it('respects preserveOrder when an explicit order is chosen', () => {
    const joined = [
      { id: 'p_1', name: 'First', isAi: false },
      { id: 'p_2', name: 'Second', isAi: true },
      { id: 'p_3', name: 'Third', isAi: true },
    ];
    for (let seed = 1; seed <= 20; seed += 1) {
      const s = createMagicalAthleteGame({
        players: joined,
        edition: 'combined',
        seed,
        preserveOrder: true,
      });
      expect(s.players.map((p) => p.id)).toEqual(['p_1', 'p_2', 'p_3']);
      expect(s.draftOrder).toEqual(['p_1', 'p_2', 'p_3', 'p_3', 'p_2', 'p_1']);
    }
  });

  it('rotates Wave 2 snake draft to start with the next player clockwise (and reverses in 2P)', () => {
    // 4P: Wave 1 = [a, b, c, d, d, c, b, a]; Wave 2 = [b, c, d, a, a, d, c, b]
    let s4 = createMagicalAthleteGame({
      players: [
        { id: 'p_1', name: 'A', isAi: true },
        { id: 'p_2', name: 'B', isAi: true },
        { id: 'p_3', name: 'C', isAi: true },
        { id: 'p_4', name: 'D', isAi: true },
      ],
      edition: 'original',
      seed: 101,
    });
    const [a, b, c, d] = s4.players.map((p) => p.id);
    expect(s4.draftOrder).toEqual([a, b, c, d, d, c, b, a]);
    while (s4.phase === 'draft' && s4.draftWave === 1) {
      s4 = applyAction(s4, chooseAiAction(s4)!);
    }
    expect(s4.draftWave).toBe(2);
    expect(s4.draftOrder).toEqual([b, c, d, a, a, d, c, b]);

    // 2P: Wave 1 = [x, y, y, x, x, y, y, x]; Wave 2 = [y, x, x, y, y, x, x, y]
    let s2 = createMagicalAthleteGame({
      players: [
        { id: 'p_1', name: 'A', isAi: true },
        { id: 'p_2', name: 'B', isAi: true },
      ],
      edition: 'combined',
      seed: 202,
    });
    const [x, y] = s2.players.map((p) => p.id);
    expect(s2.draftOrder).toEqual([x, y, y, x, x, y, y, x]);
    while (s2.phase === 'draft' && s2.draftWave === 1) {
      s2 = applyAction(s2, chooseAiAction(s2)!);
    }
    expect(s2.draftWave).toBe(2);
    expect(s2.draftOrder).toEqual([y, x, x, y, y, x, x, y]);
  });

  it('starts Race 1 with the randomly drawn Wave 1 first drafter, not always join-order p_1', () => {
    const joined = [
      { id: 'p_1', name: 'FirstJoin', isAi: false },
      { id: 'p_2', name: 'SecondJoin', isAi: false },
      { id: 'p_3', name: 'ThirdJoin', isAi: false },
    ];
    // Find a seed where p_1 did not draw 1st seat
    let s!: MagicalAthleteState;
    for (let seed = 1; seed <= 50; seed += 1) {
      const candidate = createMagicalAthleteGame({ players: joined, edition: 'original', seed });
      if (candidate.players[0].id !== 'p_1') {
        s = candidate;
        break;
      }
    }
    expect(s.players[0].id).not.toBe('p_1');
    const drawnOrder = s.players.map((p) => p.id);
    s.phase = 'race_select';
    s.players[0].handRacerIds = ['gunk'];
    s.players[1].handRacerIds = ['banana'];
    s.players[2].handRacerIds = ['coach'];
    for (const p of s.players) {
      s = applyAction(s, { type: 'LOCK_RACE_SELECTION', playerId: p.id, racerIds: [p.handRacerIds[0]] });
    }
    expect(s.turnOrderIds.map((id) => getRacer(s, id)?.ownerId)).toEqual(drawnOrder);
  });
});

describe('Scrying Pool with Magical Athlete roll table', () => {
  const maPool = (roll: number, others: ActiveRacer[] = [], hog = false) => {
    const s = makeRacingSandbox([
      makeRacer({ instanceId: 'r_ma', racerId: 'magical_athlete', ownerId: 'p_1', space: 5, turnStartSpace: 5 }),
      ...others,
    ], 'twisty_twirl');
    s.activeTwists = ['scrying_pool'];
    if (hog) s.hogHolderInstanceId = 'r_ma';
    s.promptQueue = [preRoll('p_1', 'r_ma')];
    rig(s, roll);
    const rolled = applyAction(s, { type: 'ROLL_MAIN_MOVE', playerId: 'p_1' });
    return rolled.promptQueue[0]?.kind === 'post_roll'
      ? applyAction(rolled, { type: 'CONFIRM_MAIN_MOVE', playerId: 'p_1' })
      : rolled;
  };

  it('eliminates Magical Athlete when roll 1 walks 7 (or 6 with Gunk) instead of moving', () => {
    const plain7 = maPool(1, [plain('b', 'p_2', 1)]);
    expect(getRacer(plain7, 'r_ma')).toMatchObject({ space: 5, eliminated: true });
    expect(plain7.lastWalk?.total).toBe(7);

    const gunk6 = maPool(1, [racer('g', 'gunk', 'p_2', 1)]);
    expect(getRacer(gunk6, 'r_ma')).toMatchObject({ space: 5, eliminated: true });
    expect(gunk6.lastWalk?.total).toBe(6);
  });

  it('eliminates Magical Athlete on roll 6 (and roll 4 + Hog = 6) with no extra turn or passing trips', () => {
    const r6 = maPool(6, [plain('b', 'p_2', 8), plain('c', 'p_3', 1)]);
    expect(getRacer(r6, 'r_ma')).toMatchObject({ space: 5, eliminated: true });
    expect(getRacer(r6, 'b')?.tripped).toBe(false);

    const r4Hog = maPool(4, [plain('b', 'p_2', 1), plain('c', 'p_3', 2)], true);
    expect(getRacer(r4Hog, 'r_ma')).toMatchObject({ space: 5, eliminated: true });
    expect(r4Hog.phase).toBe('racing');
    expect(r4Hog.turn?.activeRacerId).toBe('b');
  });
});

describe('The Hose (Power Wash) & end-of-turn ordering (ce5525a)', () => {
  const at = (s: MagicalAthleteState, id: string) => getRacer(s, id)!.space;

  it('keeps the main-move die roll in lastDie and pauses for spray before tripping', () => {
    const base = makeRacingSandbox([
      racer('hose', 'the_hose', 'p_1', 2),
      plain('ahead_near', 'p_2', 7),
      plain('ahead_far', 'p_3', 15),
    ]);
    base.promptQueue = [preRoll('p_1', 'hose')];
    const afterMove = applyAction(base, { type: 'ROLL_MAIN_MOVE', playerId: 'p_1' });
    const movedBy = at(afterMove, 'hose') - 2;
    expect(afterMove.lastDie?.value).toBe(movedBy);
    expect(afterMove.promptQueue[0]).toEqual({
      kind: 'hose_spray',
      actorPlayerId: 'p_1',
      racerInstanceId: 'hose',
    });
    expect(getRacer(afterMove, 'ahead_near')!.tripped).toBe(false);

    expect(chooseAiAction(afterMove, 'p_1')).toEqual({ type: 'HOSE_SPRAY', playerId: 'p_1' });
    const afterSpray = applyAction(afterMove, { type: 'HOSE_SPRAY', playerId: 'p_1' });
    const spray = afterSpray.lastDie!.value;
    expect(afterSpray.lastDie?.seq).toBe((afterMove.lastDie?.seq ?? 0) + 1);
    const hosePos = at(afterSpray, 'hose');
    const distNear = at(afterSpray, 'ahead_near') - hosePos;
    expect(getRacer(afterSpray, 'ahead_near')!.tripped).toBe(distNear > 0 && distNear <= spray);
    expect(getRacer(afterSpray, 'ahead_far')!.tripped).toBe(false);
    expect(afterSpray.promptQueue[0]).toMatchObject({ kind: 'pre_roll', actorPlayerId: 'p_2' });
  });

  it('does not prompt spray if The Hose finishes the race on its main move', () => {
    const s = makeRacingSandbox([
      racer('hose', 'the_hose', 'p_1', 29),
      plain('b', 'p_2', 10),
    ]);
    s.promptQueue = [preRoll('p_1', 'hose')];
    const after = applyAction(s, { type: 'ROLL_MAIN_MOVE', playerId: 'p_1' });
    expect(getRacer(after, 'hose')!.finishedPlace).toBe(1);
    expect(after.promptQueue.some((p) => p.kind === 'hose_spray')).toBe(false);
  });

  it('triggers Scoocher only when sprayed, and never overwrites a Nemesis roll', () => {
    const s = makeRacingSandbox([
      racer('hose', 'the_hose', 'p_1', 2),
      racer('nem', 'nemesis', 'p_2', 5),
      racer('sc', 'scoocher', 'p_3', 1),
    ]);
    s.promptQueue = [preRoll('p_1', 'hose')];
    const afterMove = applyAction(s, { type: 'ROLL_MAIN_MOVE', playerId: 'p_1' });
    expect(afterMove.promptQueue[0]).toMatchObject({ kind: 'reaction_choice', reactionKind: 'nemesis' });
    const afterNem = applyAction(afterMove, { type: 'REACTION_DECIDE', playerId: 'p_2', accept: true });
    expect(afterNem.lastDie?.rollerName).toBe('Nemesis');
    expect(afterNem.promptQueue[0]).toMatchObject({ kind: 'hose_spray', actorPlayerId: 'p_1' });
    const scBefore = at(afterNem, 'sc');
    const afterSpray = applyAction(afterNem, { type: 'HOSE_SPRAY', playerId: 'p_1' });
    expect(at(afterSpray, 'sc')).toBeGreaterThan(scBefore);
  });

  it('resolves active The Hose before opposing Heckler so Heckler behind it cannot jump ahead into the spray', () => {
    const s = makeRacingSandbox([
      racer('hose', 'the_hose', 'p_1', 5, { fixedDieRoll: 1 }),
      racer('hk', 'heckler', 'p_2', 5),
    ]);
    s.promptQueue = [preRoll('p_1', 'hose')];
    const afterMove = applyAction(s, { type: 'ROLL_MAIN_MOVE', playerId: 'p_1' });
    expect(at(afterMove, 'hose')).toBe(6);
    expect(at(afterMove, 'hk')).toBe(5);
    expect(afterMove.promptQueue[0]).toMatchObject({ kind: 'hose_spray', actorPlayerId: 'p_1' });

    const afterSpray = applyAction(afterMove, { type: 'HOSE_SPRAY', playerId: 'p_1' });
    expect(getRacer(afterSpray, 'hk')!.tripped).toBe(false);
    expect(at(afterSpray, 'hk')).toBe(7);
  });

  it('resolves Switcharoo before the after-every-turn W.E.R.E.M.O.U.T.H. monster prowls', () => {
    const s = makeRacingSandbox([
      racer('sw', 'switcharoo', 'p_1', 3, { fixedDieRoll: 1 }),
      plain('b', 'p_2', 5),
    ]);
    s.weremouthSpace = 2;
    s.promptQueue = [preRoll('p_1', 'sw')];
    const afterMove = applyAction(s, { type: 'ROLL_MAIN_MOVE', playerId: 'p_1' });
    expect(afterMove.promptQueue[0]).toMatchObject({ kind: 'reaction_choice', reactionKind: 'switcharoo' });
    expect(afterMove.weremouthSpace).toBe(2);

    const afterSwap = applyAction(afterMove, { type: 'REACTION_DECIDE', playerId: 'p_1', accept: true, targetInstanceId: 'b' });
    expect(afterSwap.weremouthSpace).toBe(3);
    expect(getRacer(afterSwap, 'b')!.ownerId).toBe('p_1');
  });

  it('stops spraying if Copy Cat loses The Hose mid-roll (e.g. Party Pooper moves into solo lead on a 6)', () => {
    const s = makeRacingSandbox([
      racer('cc', 'copy_cat', 'p_1', 2, { copyCatTargetId: 'hose', fixedDieRoll: 6 }),
      racer('hose', 'the_hose', 'p_2', 10),
      racer('pp', 'party_pooper', 'p_3', 10),
      plain('ahead', 'p_4', 5),
    ]);
    s.promptQueue = [{ kind: 'hose_spray', actorPlayerId: 'p_1', racerInstanceId: 'cc' }];
    const after = applyAction(s, { type: 'HOSE_SPRAY', playerId: 'p_1' });
    expect(at(after, 'pp')).toBe(11);
    expect(getRacer(after, 'ahead')!.tripped).toBe(false);
  });

  it('prompts Copy Cat on a mid-turn lead tie before checking end-of-turn powers', () => {
    const s = makeRacingSandbox([
      racer('cc', 'copy_cat', 'p_1', 2, { fixedDieRoll: 6 }),
      racer('hose', 'the_hose', 'p_2', 15),
      racer('lk', 'lackey', 'p_3', 13),
    ]);
    s.promptQueue = [preRoll('p_1', 'cc')];
    const afterMove = applyAction(s, { type: 'ROLL_MAIN_MOVE', playerId: 'p_1' });
    expect(afterMove.promptQueue[0]).toMatchObject({
      kind: 'copy_cat_pick',
      actorPlayerId: 'p_1',
      tiedLeaderIds: expect.arrayContaining(['hose', 'lk']),
    });
    const pickedHose = applyAction(afterMove, { type: 'COPY_CAT_PICK', playerId: 'p_1', targetInstanceId: 'hose' });
    expect(pickedHose.promptQueue[0]).toMatchObject({ kind: 'hose_spray', actorPlayerId: 'p_1', racerInstanceId: 'cc' });
  });
});
