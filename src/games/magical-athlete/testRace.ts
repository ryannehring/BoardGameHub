import { nextStateRandom } from '../../hub/random';
import { TRACKS } from './data';
import { createMagicalAthleteGame } from './engine';
import type { ActiveRacer, MagicalAthleteState, PendingPrompt, RacerId } from './types';

/* Races in any position, for the tests. */

export function makeRacer(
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
    ...overrides,
  };
}

export function makeRacingSandbox(
  racers: ActiveRacer[],
  trackId: keyof typeof TRACKS = 'mild_mile',
  seed = 42
): MagicalAthleteState {
  const playerIds = Array.from(new Set(racers.map((r) => r.ownerId)));
  const s = createMagicalAthleteGame({
    players: playerIds.map((id, idx) => ({ id, name: `P${idx + 1}`, isAi: false })),
    edition: 'combined',
    seed,
    preserveOrder: true,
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
export function preRoll(actorPlayerId: string, racerInstanceId: string): PendingPrompt {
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
export const plain = (instanceId: string, ownerId: string, space: number, extra: Partial<ActiveRacer> = {}) =>
  makeRacer({ instanceId, racerId: 'gunk', ownerId, space, replacedOwnPower: true, ...extra });

/** Fixes the next dice by searching for a random state that rolls them. */
export const rig = (s: MagicalAthleteState, ...dice: number[]) => {
  for (let state = 1; ; state += 1) {
    const holder = { rng: state };
    if (dice.every((d) => Math.floor(nextStateRandom(holder) * 6) + 1 === d)) {
      s.rngState = state;
      return;
    }
  }
};
export const racer = (instanceId: string, racerId: RacerId, ownerId: string, space: number, extra: Partial<ActiveRacer> = {}) =>
  makeRacer({ instanceId, racerId, ownerId, space, turnStartSpace: space, ...extra });
