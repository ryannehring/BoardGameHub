export type EditionMode = 'combined' | 'original' | 'second_wind';

export type EditionTag = 'original' | 'second_wind';

export type TrackId = 'mild_mile' | 'wild_wilds' | 'twisty_twirl' | 'whirly_world';

export type GamePhase =
  | 'draft'
  | 'race_select'
  | 'pre_race'
  | 'racing'
  | 'race_summary'
  | 'game_over';

export type RacerId =
  // Original Base Game (36)
  | 'alchemist'
  | 'baba_yaga'
  | 'banana'
  | 'blimp'
  | 'centaur'
  | 'cheerleader'
  | 'coach'
  | 'copy_cat'
  | 'dicemonger'
  | 'duelist'
  | 'egg'
  | 'flip_flop'
  | 'genius'
  | 'gunk'
  | 'hare'
  | 'heckler'
  | 'huge_baby'
  | 'hypnotist'
  | 'inchworm'
  | 'lackey'
  | 'leaptoad'
  | 'legs'
  | 'lovable_loser'
  | 'magician'
  | 'mastermind'
  | 'mouth'
  | 'party_animal'
  | 'rocket_scientist'
  | 'romantic'
  | 'scoocher'
  | 'sisyphus'
  | 'skipper'
  | 'stickler'
  | 'suckerfish'
  | 'third_wheel'
  | 'twin'
  // Second Wind (36)
  | 'bite_mark'
  | 'blunderdog'
  | 'cheatah'
  | 'critic'
  | 'diva'
  | 'doppelgangster'
  | 'gloth'
  | 'hog_knight'
  | 'hopfrog'
  | 'hotel'
  | 'icarus'
  | 'kingtripper'
  | 'kraken'
  | 'le_saboteur'
  | 'magical_athlete'
  | 'mole'
  | 'mr_dice_guy'
  | 'mush'
  | 'nemesis'
  | 'nepo_baby'
  | 'null_racer'
  | 'overtaker'
  | 'party_pooper'
  | 'penguin'
  | 're_runner'
  | 'show_off'
  | 'soulmate'
  | 'speed_demon'
  | 'spoilsport'
  | 'stepdad'
  | 'streaker'
  | 'stunner'
  | 'switcharoo'
  | 'tail'
  | 'the_hose'
  | 'understudy';

export type TwistId =
  | 'containment_breach'
  | 'fans_demand_chaos'
  | 'bonkbug_infestation'
  | 'mirror_world'
  | 'conveyor_belt'
  | 'scrying_pool'
  | 'curse_wands'
  | 'pinata_leaking'
  | 'randomness_ceased'
  | 'roast_chicken'
  | 'season_finale'
  | 'swap_meet'
  | 'time_imp';

export type PowerCategory =
  | 'before_race'
  | 'start_of_turn'
  | 'own_roll'
  | 'movement'
  | 'reaction'
  | 'end_of_turn'
  | 'passive'
  | 'finish';

export interface RacerDefinition {
  id: RacerId;
  name: string;
  powerName: string;
  edition: EditionTag;
  category: PowerCategory;
  shortText: string;
  fullText: string;
  /** Primary & accent colors for distinctive CMYK character art & standees */
  primaryColor: string;
  accentColor: string;
  bgTint: string;
  /** Heuristic strength hints used by AI draft & race scheduling */
  speedRating: number;
  chaosRating: number;
  pointRating: number;
}

export type TrackSpaceKind = 'normal' | 'start' | 'finish' | 'corner1' | 'corner2' | 'star' | 'trip' | 'arrow' | 'whirl';

export interface TrackSpace {
  index: number;
  kind: TrackSpaceKind;
  label?: string;
  arrowDelta?: number;
  whirlTarget?: number;
}

export interface TrackDefinition {
  id: TrackId;
  name: string;
  edition: EditionTag;
  subtitle: string;
  accentColor: string;
  spaces: TrackSpace[];
  corner1: number;
  corner2: number;
  finish: number;
  hasTwistThreshold: boolean;
}

export interface TwistDefinition {
  id: TwistId;
  name: string;
  shortText: string;
  fullText: string;
  accentColor: string;
}

export interface TrophyAward {
  race: number;
  place: 1 | 2;
  points: number;
}

export interface PlayerColorSpec {
  id: string;
  name: string;
  hex: string;
  lightHex: string;
  emblem: string;
}

export interface PlayerState {
  id: string;
  name: string;
  isAi: boolean;
  color: string;
  colorLight: string;
  emblem: string;
  handRacerIds: RacerId[];
  usedRacerIds: RacerId[];
  selectedRacerIds: RacerId[];
  selectionLocked: boolean;
  /** Extra racers queued to run in subsequent races (Re-Runner, Time Imp) */
  extraNextRaceIds: RacerId[];
  /** Persistent Re-Runner racers that join every remaining race */
  permanentExtraIds: RacerId[];
  trophies: TrophyAward[];
  bronzePoints: number;
  /** The computer plays this seat while its player is away. */
  standIn?: boolean;
}

export interface ActiveRacer {
  instanceId: string;
  racerId: RacerId;
  /** Current controlling player (can swap via Switcharoo) */
  ownerId: string;
  /** Original drafting player (used for returning Re-Runner if needed) */
  originalOwnerId: string;
  isExtra: boolean;
  space: number;
  tripped: boolean;
  eliminated: boolean;
  finishedPlace: 1 | 2 | null;
  /** Extra copied/gained powers (Egg, Twin, Understudy, Mush, Doppelgängster) */
  copiedPowerIds: RacerId[];
  /** Copy Cat's currently selected tied leader racerId (cleared when lead changes) */
  copyCatTargetId: string | null;
  /** Mastermind's predicted winning racer instanceId */
  mastermindPickId: string | null;
  /** Soulmate's linked opposing racer instanceId */
  soulmateTargetId: string | null;
  /** Bite Mark transformed into W.E.R.E.M.O.U.T.H. */
  isWeremouth: boolean;
  /** Kraken's once-per-race mass warp used */
  krakenUsed: boolean;
  /** Mr. Dice Guy / Twist #9 fixed main-move roll */
  fixedDieRoll: number | null;
  /** True when Egg/Twin/Understudy replaced the racer's own power (its token stays) */
  replacedOwnPower: boolean;
  /** Space where racer started the current turn (for Heckler) */
  turnStartSpace: number;
  /** 1 = first racer eliminated this race, 2 = second, … */
  eliminatedOrder?: number;
}

export type PendingPrompt =
  | {
      kind: 'egg_pick';
      actorPlayerId: string;
      racerInstanceId: string;
      options: RacerId[];
    }
  | {
      kind: 'twin_pick';
      actorPlayerId: string;
      racerInstanceId: string;
      options: RacerId[];
    }
  | {
      kind: 'soulmate_pick';
      actorPlayerId: string;
      racerInstanceId: string;
      targetInstanceIds: string[];
    }
  | {
      kind: 'understudy_pick';
      actorPlayerId: string;
      racerInstanceId: string;
      targetInstanceIds: string[];
    }
  | {
      kind: 'copy_cat_pick';
      actorPlayerId: string;
      racerInstanceId: string;
      tiedLeaderIds: string[];
    }
  | {
      kind: 'mastermind_pick';
      actorPlayerId: string;
      racerInstanceId: string;
      targetInstanceIds: string[];
    }
  | {
      /** A player with two or more racers sets which one moves first each round. */
      kind: 'racer_order';
      actorPlayerId: string;
      /** Racers already placed, first mover first. */
      chosenInstanceIds: string[];
      optionInstanceIds: string[];
    }
  | {
      kind: 'pre_roll';
      actorPlayerId: string;
      racerInstanceId: string;
      /** The racer is tripped: before-move powers still work, but it stands up instead of moving. */
      standUp?: boolean;
      /** The racer may not roll: Cheatah sets its die instead, Diva must swap first. */
      rollBlocked?: 'cheatah' | 'diva';
      canLegs: boolean;
      canMole: boolean;
      canFlipFlop: boolean;
      flipFlopTargets: string[];
      canCheerleader: boolean;
      canHypnotist: boolean;
      hypnotistTargets: string[];
      canThirdWheel: boolean;
      thirdWheelSpaces: number[];
      canGenius: boolean;
      geniusPrediction: number | null;
      canKingtripper: boolean;
      kingtripperTargets: string[];
      canKraken: boolean;
      canTail: boolean;
      canCheatah: boolean;
      canDivaTie: boolean;
      divaTargets: string[];
    }
  | {
      kind: 'cheatah_secret';
      actorPlayerId: string;
      racerInstanceId: string;
      guesserPlayerId: string;
    }
  | {
      kind: 'cheatah_guess';
      actorPlayerId: string;
      racerInstanceId: string;
      cheatahOwnerId: string;
      /** Secret value chosen by Cheatah — MUST stay hidden on shared screen & guesser phone! */
      secretDiePick: number;
    }
  | {
      kind: 'post_roll';
      actorPlayerId: string;
      racerInstanceId: string;
      roll: number;
      rawDice?: number[];
      rerollsLeft: number;
      dicemongerAvailable: boolean;
      canAlchemist: boolean;
      canRocketDouble: boolean;
      canShowOff: boolean;
      showOffRunningTotal: number;
      showOffLastRoll: number;
      criticOptions: Array<{ criticInstanceId: string; criticOwnerId: string }>;
      criticUsed: boolean;
      mrDiceChoices?: number[];
      canConfirm: boolean;
      predictedGenius: number | null;
      autoNote?: string;
    }
  | {
      kind: 'critic_interrupt';
      actorPlayerId: string;
      criticInstanceId: string;
      targetRacerInstanceId: string;
      roll: number;
    }
  | {
      kind: 'reaction_choice';
      actorPlayerId: string;
      reactionKind: 'suckerfish' | 'duelist' | 'nemesis' | 'switcharoo';
      sourceInstanceId: string;
      targetInstanceId?: string;
      /** Switcharoo: every racer within 1 space, furthest ahead first. Duelist: racers on its space. */
      targetOptions?: string[];
      moveDelta?: number;
      /** Suckerfish: the space it rides from. */
      fromSpace?: number;
      matchedRoll?: number;
    }
  | {
      kind: 'swap_meet_pick';
      actorPlayerId: string;
      racerInstanceId: string;
      offeredRacerId: RacerId;
    }
  | {
      /** The Hose rolls for its spray after its move: a roll of its own, so its player sees both. */
      kind: 'hose_spray';
      actorPlayerId: string;
      racerInstanceId: string;
    }
  | {
      kind: 'magical_athlete_target';
      actorPlayerId: string;
      racerInstanceId: string;
      targetInstanceIds: string[];
    };

export interface TurnContext {
  activeRacerId: string;
  mainMoveRolled: boolean;
  mainMoveValue: number | null;
  lastDieRoll: number | null;
  rawRollDice: number[];
  rerollsUsed: number;
  usedDicemongerReroll: boolean;
  usedCriticReroll: boolean;
  rocketDoubled: boolean;
  alchemistUsed: boolean;
  geniusPrediction: number | null;
  showOffActive: boolean;
  showOffRunningTotal: number;
  showOffLastRoll: number;
  skippedMainMove: boolean;
  /** This turn went on standing up from a trip. */
  stoodUp?: boolean;
  extraTurnGranted: boolean;
  /** Number of Skipper turn-order jumps queued */
  skipperNextInstanceId: string | null;
  /** Current reaction chain depth guard to prevent infinite Scoocher loops */
  chainDepth: number;
  /** Remaining triggers already fired this turn */
  awaitingRollResolution: boolean;
  startOfTurnDone: boolean;
  /** End-of-turn powers already happened this turn (granular flags so prompts resume cleanly). */
  endStepsDone?: boolean;
  selfHecklerDone?: boolean;
  hecklerDone?: boolean;
  hoseDone?: boolean;
  hopfrogDone?: boolean;
  switcharooDone?: boolean;
  weremouthDone?: boolean;
  /** Scoocher moves already set off this turn, to spot loops. */
  scoochSeen?: string[];
  /** Suckerfish rides already offered this turn, to spot loops. */
  ridesOffered?: string[];
  duelsOffered?: number;
  /** Resolved pre-roll optional flags so prompt doesn't re-offer endlessly */
  usedCheerleader: boolean;
  usedHypnotist: boolean;
  usedThirdWheel: boolean;
  usedKingtripper: boolean;
  usedTail: boolean;
  usedDiva: boolean;
  usedMastermind: boolean;
  usedSwapMeet: boolean;
}

export interface RaceSummaryRecord {
  raceNumber: number;
  trackId: TrackId;
  cancelledBySpoilsportId: string | null;
  firstPlaceInstanceId: string | null;
  firstPlaceRacerId: RacerId | null;
  firstPlaceOwnerId: string | null;
  firstPoints: number;
  secondPlaceInstanceId: string | null;
  secondPlaceRacerId: RacerId | null;
  secondPlaceOwnerId: string | null;
  secondPoints: number;
  bronzeDeltaByPlayer: Record<string, number>;
  note: string;
  /**
   * Season Finale twist: 'next' marks the results of the main race (1st and 2nd go on to the
   * one-on-one finale; no trophies yet), 'done' marks the finale's own results.
   */
  seasonFinale?: 'next' | 'done';
}

/**
 * Season Finale twist. pending: drawn, the main race is still running. next: 1st and 2nd are
 * known and the one-on-one race is about to start. running: the one-on-one race.
 */
export interface SeasonFinaleState {
  stage: 'pending' | 'next' | 'running';
  firstId: string | null;
  secondId: string | null;
}

/** 'victory' only exists in matches saved before the final count replaced it. */
export type CutsceneKind = 'lineup' | 'podium' | 'elimination' | 'duel' | 'swap' | 'twist' | 'twist_result' | 'victory';

/** What a Twist card did to one racer. */
export interface TwistOutcome {
  instanceId: string;
  text: string;
  out: boolean;
}

/** One stretch of a racer's movement, for replaying it on the board. */
export interface MoveLeg {
  id: number;
  instanceId: string;
  from: number;
  to: number;
  /** Rode a Whirl tube instead of moving along the track. */
  tube?: boolean;
}

export interface CutsceneEvent {
  id: number;
  kind: CutsceneKind;
  title: string;
  subtitle: string;
  accentColor: string;
  leftRacerId?: RacerId;
  leftName?: string;
  leftLabel?: string;
  leftStat?: string;
  rightRacerId?: RacerId;
  rightName?: string;
  rightLabel?: string;
  rightStat?: string;
  badgeText?: string;
  twistId?: TwistId;
  outcomes?: TwistOutcome[];
  /** What the Twist card did to the race as a whole. */
  notes?: string[];
  useWeremouthToken?: boolean;
  /** Everybody who runs, in turn order, as the secret picks are turned over. */
  lineup?: Array<{ instanceId: string; racerId: RacerId; ownerId: string }>;
  /** What the left and the right one rolled in a duel. */
  dice?: [number, number];
  /** Whose racers it is about. Beside a TV, only their phones show it as well. */
  playerIds?: string[];
  /** The table before what this pop-up tells, up to that move (`leg`) and log entry (`event`): the board waits there until it is over. */
  before?: {
    leg: number;
    event: number;
    monster: number | null;
    racers: Record<string, Pick<ActiveRacer, 'space' | 'tripped' | 'eliminated' | 'finishedPlace'>>;
  };
}

export interface LogEntry {
  id: number;
  race: number;
  kind: 'info' | 'roll' | 'power' | 'hazard' | 'score' | 'twist' | 'podium';
  text: string;
  /** The same, said to the players it happened to ("Banana tripped your Blimp: …"), by player id. */
  you?: Record<string, string>;
}

/** How a roll became a walk: "5 + 3 (Blimp) = 8 spaces". */
export interface WalkSum {
  id: number;
  instanceId: string;
  /** The roll it belongs to (`LastDieInfo.seq`), null when nobody rolled (Legs, Mole). */
  dieSeq: number | null;
  text: string;
  /** Spaces forward; negative means backward. */
  total: number;
  /** Something changed the number that was rolled. */
  changed: boolean;
}

export interface LastDieInfo {
  seq: number;
  value: number;
  values?: number[];
  rollerName: string;
  label: string;
  tone: 'normal' | 'good' | 'bad' | 'chaos';
}

/** Spots a race stuck in a loop (absent in saves from before it existed). */
export interface LoopGuard {
  /** Dice state the exact counts belong to: a new random roll means the race is not stuck. */
  rngState: number;
  /** Position hash → turns begun in it with no random roll in between. */
  exact: Record<string, number>;
  /** Position hash → turns begun in it this race, random rolls or not. */
  total: Record<string, number>;
  /** The current position keeps coming up. Computer players try something else. */
  repeating: boolean;
}

export interface MagicalAthleteState {
  edition: EditionMode;
  phase: GamePhase;
  seed: number;
  rngState: number;
  nextEventId: number;
  nextCutsceneId: number;
  nextInstanceId: number;
  raceNumber: number; // 1..4
  totalRaces: number; // 4
  trackSchedule: TrackId[];
  trackId: TrackId;
  raceDirection: 1 | -1;
  doubleRacerMode: boolean; // true for 2-player official variant
  players: PlayerState[];
  /** Deck of unused racers available for drafts, Egg, Mush, Swap Meet */
  racerDeck: RacerId[];
  /** 1st-place winning racer IDs from completed races (for Twin) */
  previousWinners: RacerId[];
  // Draft state
  draftWave: number; // 1 or 2
  draftPool: RacerId[];
  draftOrder: string[];
  draftCursor: number;
  // Race state
  activeRacers: ActiveRacer[];
  turnOrderIds: string[];
  turnCursor: number;
  /** Racer currently riding Hog Knight's hog (+2 main move) */
  hogHolderInstanceId: string | null;
  /** A second hog, if an Understudy copied Hog Knight */
  secondHogHolderId?: string | null;
  /** Twist deck & active twists */
  twistDeck: TwistId[];
  twistTriggered: boolean;
  activeTwists: TwistId[];
  /** Autonomous W.E.R.E.M.O.U.T.H. position from Twist #1 (null if absent) */
  weremouthSpace: number | null;
  /** Spaces holding bonus 1-pt Bronze chips from Twist #8 (Piñata) */
  pinataSpaces: number[];
  /** Global main-move modifier (e.g. +3 from Conveyor Belt) */
  globalMoveBonus: number;
  /** Season Finale twist progress this race (absent in saves from before it existed) */
  seasonFinale?: SeasonFinaleState | null;
  loopGuard?: LoopGuard | null;
  /** Who goes first in the next race, worked out when a race ends (absent in older saves). */
  nextStartPlayerId?: string | null;
  /** Players still to set the order of their racers before the race. */
  orderQueue?: string[];
  /** Pre-race queue of racers needing before_race prompts */
  preRaceQueue: string[];
  turn: TurnContext | null;
  promptQueue: PendingPrompt[];
  /** Per-race bronze chip deltas for Race Summary */
  raceStartBronze: Record<string, number>;
  /** Completed race summaries */
  raceSummaries: RaceSummaryRecord[];
  lastRaceSummary: RaceSummaryRecord | null;
  /** Remaining gold/silver awards for the current race */
  firstPlaceId: string | null;
  secondPlaceId: string | null;
  /** Latest animated die roll for RollingDie display */
  lastDie: LastDieInfo | null;
  /** The latest main move, worked out (absent in older saves). */
  lastWalk?: WalkSum;
  /** Structured cutscene pop-up event */
  lastCutscene: CutsceneEvent | null;
  /** The latest pop-ups, oldest first: one action can set off several (absent in older saves). */
  recentCutscenes?: CutsceneEvent[];
  /** The latest moves, oldest first (absent in older saves). */
  moveTrail?: MoveLeg[];
  /** Chronicle play-by-play log */
  log: LogEntry[];
  /** Winner player ID(s) on game_over */
  winnerIds: string[];
}

export type MagicalAthleteAction =
  | { type: 'DRAFT_PICK'; playerId: string; racerId: RacerId }
  | { type: 'TOGGLE_SELECT_RACER'; playerId: string; racerId: RacerId }
  | { type: 'LOCK_RACE_SELECTION'; playerId: string; racerIds: RacerId[] }
  | { type: 'RACER_ORDER_PICK'; playerId: string; racerInstanceId: string }
  | { type: 'EGG_PICK'; playerId: string; racerId: RacerId }
  | { type: 'TWIN_PICK'; playerId: string; racerId: RacerId | null }
  | { type: 'SOULMATE_PICK'; playerId: string; targetInstanceId: string }
  | { type: 'UNDERSTUDY_PICK'; playerId: string; targetInstanceId: string }
  | { type: 'COPY_CAT_PICK'; playerId: string; targetInstanceId: string }
  | { type: 'MASTERMIND_PICK'; playerId: string; targetInstanceId: string }
  | { type: 'ROLL_MAIN_MOVE'; playerId: string }
  | { type: 'USE_LEGS'; playerId: string }
  | { type: 'USE_MOLE'; playerId: string }
  | { type: 'USE_FLIP_FLOP'; playerId: string; targetInstanceId: string }
  | { type: 'USE_CHEERLEADER'; playerId: string }
  | { type: 'USE_HYPNOTIST'; playerId: string; targetInstanceId: string }
  | { type: 'USE_THIRD_WHEEL'; playerId: string; space: number }
  | { type: 'SET_GENIUS_PREDICTION'; playerId: string; value: number }
  | { type: 'USE_KINGTRIPPER'; playerId: string; targetInstanceId: string }
  | { type: 'USE_KRAKEN'; playerId: string }
  | { type: 'USE_TAIL'; playerId: string }
  | { type: 'DIVA_PICK_TARGET'; playerId: string; targetInstanceId: string }
  | { type: 'START_CHEATAH'; playerId: string }
  | { type: 'CHEATAH_SECRET_PICK'; playerId: string; value: number }
  | { type: 'CHEATAH_GUESS'; playerId: string; value: number }
  | { type: 'REROLL_MAIN_MOVE'; playerId: string; source: 'magician' | 'dicemonger' }
  | { type: 'USE_ALCHEMIST'; playerId: string }
  | { type: 'USE_ROCKET_DOUBLE'; playerId: string }
  | { type: 'SHOW_OFF_ROLL_AGAIN'; playerId: string }
  | { type: 'PICK_MR_DICE_VALUE'; playerId: string; value: number }
  | { type: 'CONFIRM_MAIN_MOVE'; playerId: string }
  | { type: 'CRITIC_DECIDE'; playerId: string; forceReroll: boolean }
  | { type: 'REACTION_DECIDE'; playerId: string; accept: boolean; targetInstanceId?: string }
  | { type: 'SWAP_MEET_DECIDE'; playerId: string; accept: boolean }
  | { type: 'HOSE_SPRAY'; playerId: string }
  | { type: 'MAGICAL_ATHLETE_PICK_TARGET'; playerId: string; targetInstanceId: string }
  | { type: 'START_NEXT_RACE' }
  | { type: 'STAND_IN'; playerId: string; on: boolean }
  /** Somebody new plays for a computer player from now on. */
  | { type: 'TAKE_OVER'; playerId: string; name: string };
