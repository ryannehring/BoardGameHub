export type Side = 'fp' | 'shadow';

export type FpNationId = 'dwarves' | 'elves' | 'north' | 'rohan' | 'gondor';
export type ShadowNationId = 'sauron' | 'isengard' | 'southrons';
export type NationId = FpNationId | ShadowNationId;

export type SettlementType = 'stronghold' | 'city' | 'town' | 'fortification' | null;

export type ActionDieFace =
  | 'character'
  | 'army'
  | 'muster'
  | 'event'
  | 'muster_army'
  | 'will_of_the_west'
  | 'eye';

export type EventDeckKind = 'fp_strategy' | 'fp_character' | 'sh_strategy' | 'sh_character';
export type EventDieIcon = 'character' | 'army' | 'muster' | 'event';

export type CompanionId =
  | 'gandalf_grey'
  | 'gandalf_white'
  | 'strider'
  | 'aragorn'
  | 'legolas'
  | 'gimli'
  | 'boromir'
  | 'meriadoc'
  | 'peregrin'
  | 'gollum';

export type MinionId = 'saruman' | 'witch_king' | 'mouth_of_sauron';

export type ElvenRingId = 'vilya' | 'nenya' | 'narya';

export type GamePhase =
  | 'recover_and_draw'
  | 'fellowship_phase'
  | 'hunt_allocation'
  | 'action_roll'
  | 'action_resolution'
  | 'combat'
  | 'hunt_damage'
  | 'fellowship_found'
  | 'victory_check'
  | 'game_over';

export interface RegionDef {
  id: string;
  name: string;
  nation: NationId | null;
  settlement: SettlementType;
  vp: 0 | 1 | 2;
  /** Original owner of this City/Stronghold for Victory Point calculation */
  nativeSide: Side | null;
  /** Normalized percentage [0..100] on board.webp */
  x: number;
  y: number;
  /** Passable neighboring region IDs (respects mountains, seas, and river fords) */
  neighbors: string[];
  /** Official 2E starting army setup */
  startingArmy?: {
    side: Side;
    nation: NationId;
    regular: number;
    elite: number;
    leader: number; // Leaders for FP, Nazgul for Sauron
  } | null;
}

export interface UnitGroup {
  nation: NationId;
  regular: number;
  elite: number;
}

export interface ArmyStack {
  side: Side;
  units: UnitGroup[];
  /** Free Peoples Nation Leaders (mapped by nation) */
  leaders: Partial<Record<FpNationId, number>>;
  /** Shadow Nazgul count (Sauron flying leaders) */
  nazgul: number;
  /** Companions currently accompanying this FP army / region */
  companions: CompanionId[];
  /** Minions currently accompanying this Shadow army / region */
  minions: MinionId[];
}

export interface RegionState {
  id: string;
  /** Current settlement controller (flips when enemy army captures an unbesieged settlement or wins siege) */
  control: Side | null;
  /** Main army in the open field (or holding the settlement when not under siege) */
  army: ArmyStack | null;
  /** Besieged defending garrison inside a Stronghold (max 5 regular+elite units) when enemy holds the field */
  besiegedArmy: ArmyStack | null;
  /** Separated Free Peoples companions in this region when no FP army is present */
  freeCompanions: CompanionId[];
  /** Lone flying Nazgul / Minions when no Shadow Regular/Elite army is present */
  loneNazgul: number;
  loneMinions: MinionId[];
}

export interface NationPolitics {
  nation: NationId;
  side: Side;
  /** 3 -> 2 -> 1 -> 0 (0 = At War!) */
  step: 0 | 1 | 2 | 3;
  /** Passive nations cannot advance onto Step 0 (At War) until activated */
  active: boolean;
}

export interface ReservePool {
  regular: number;
  elite: number;
  /** Leaders for FP nations; Nazgul for Sauron; 0 for Isengard/Southrons */
  leader: number;
}

export interface CompanionDef {
  id: CompanionId;
  name: string;
  title: string;
  level: number;
  leadership: number;
  captainBonus: boolean;
  spriteIndex: number; // index on characters.webp (9x5)
  abilitySummary: string;
}

export interface MinionDef {
  id: MinionId;
  name: string;
  title: string;
  level: number;
  leadership: number;
  bonusActionDie: boolean;
  spriteIndex: number; // index on characters.webp (9x5)
  abilitySummary: string;
}

export interface CompanionRuntime {
  id: CompanionId;
  status: 'in_fellowship' | 'on_map' | 'available' | 'eliminated';
  regionId: string | null;
}

export interface MinionRuntime {
  id: MinionId;
  status: 'available' | 'on_map' | 'eliminated';
  regionId: string | null;
}

export interface HuntTile {
  id: string;
  /** Numeric corruption damage, 'eye' (= number of Hunt hits / Eyes in Mordor), or 'dice' (Shelob's Lair roll 1d6) */
  damage: number | 'eye' | 'shelob';
  reveal: boolean;
  stop: boolean;
  side: 'standard' | 'fp_special' | 'shadow_special';
  label: string;
}

export interface ActionDie {
  id: string;
  side: Side;
  face: ActionDieFace;
  used: boolean;
  inHuntBox: boolean;
}

export interface ElvenRingState {
  id: ElvenRingId;
  name: string;
  keeper: string;
  /** Starts 'fp'; when used by FP flips to 'shadow'; when used by Shadow becomes 'removed' */
  owner: 'fp' | 'shadow' | 'removed';
}

export interface EventCardDef {
  id: string;
  deck: EventDeckKind;
  side: Side;
  number: number;
  /** Which picture of the deck shows it. */
  spriteIndex: number;
  name: string;
  /** The die that plays it. An Event die plays every card. */
  eventIcon: EventDieIcon;
  /** Which of two cards in a battle comes first. */
  initiative: number;
  /** What the card does when a die plays it, as the engine does it. */
  text: string;
  /** Its other use, in a battle. */
  combat: CombatKey;
}

export type CombatKey =
  | 'daylight' | 'no_quarter' | 'advantageous_position' | 'scouts' | 'shield_wall' | 'confusion' | 'sudden_strike'
  | 'charge' | 'valour' | 'gift' | 'blade_of_westernesse' | 'mighty_attack' | 'secret_fire' | 'anduril'
  | 'heroic_death' | 'daring_defiance' | 'fateful_strike' | 'brave_stand' | 'ents_rage' | 'huorn_dark' | 'nameless_wood'
  | 'deadly_strife' | 'desperate_battle' | 'onslaught' | 'relentless_assault' | 'devilry_of_orthanc' | 'great_host'
  | 'mumakil' | 'swarm_of_bats' | 'we_come_to_kill' | 'dark_lord' | 'cruel_as_death' | 'they_are_terrible'
  | 'black_breath' | 'dread_and_despair' | 'foul_stench' | 'words_of_power' | 'durins_bane';

export interface FellowshipState {
  /** Last declared / known region ID (starts 'rivendell') */
  regionId: string;
  /** Steps advanced on Fellowship Progress Track since last declaration (0..12) */
  progress: number;
  revealed: boolean;
  /** Corruption on the Ring-bearers (0..12; 12 = immediate Shadow victory!) */
  corruption: number;
  /** Current Guide of the Fellowship */
  guideId: CompanionId;
  /** Companions currently inside the Fellowship (excludes Gollum if other companions remain; Gollum auto-joins if alone) */
  companions: CompanionId[];
  /** Mordor Track step: null = not in Mordor yet; 0 = entered Mordor (Step 0); 1..4 = Mordor steps; 5 = Crack of Doom! */
  mordorStep: number | null;
  /** True if Fellowship moved during the current round (requires >= 1 Shadow Hunt Allocation next round if dice available) */
  movedThisRound: boolean;
  /** Number of FP dice placed in the Hunt Box from Fellowship movement this round */
  fpDiceInHuntBox: number;
  /** The round in which it last showed where it is. Once in a round is allowed. */
  declaredIn?: number;
  /** The last round in which it tried to move or to hide. Waiting in Mordor costs Corruption. */
  triedIn?: number;
}

/** Dice that a card adds to a round, before or after the normal roll. */
export interface ExtraRoll {
  side: Side;
  /** The card's name for it. */
  name: string;
  dice: number[];
  target: number;
  hits: number;
}

export interface BattleRollSummary {
  round: number;
  attackerDice: number[];
  attackerRerolls: number[];
  attackerHits: number;
  attackerTarget: number;
  /** For the second try. It is only different when a card says so. */
  attackerRerollTarget?: number;
  defenderDice: number[];
  defenderRerolls: number[];
  defenderHits: number;
  defenderTarget: number;
  defenderRerollTarget?: number;
  attackerCardId: string | null;
  defenderCardId: string | null;
  attackerBefore: ArmyStack;
  defenderBefore: ArmyStack;
  /** Null: nobody is left. */
  attackerAfter: ArmyStack | null;
  defenderAfter: ArmyStack | null;
  attackerCasualties: number;
  defenderCasualties: number;
  extra?: ExtraRoll[];
  notes: string[];
}

/** One battle from the attack to the end. Every screen plays it round by round. */
export interface BattleRecord {
  attackerSide: Side;
  fromRegionId: string;
  targetRegionId: string;
  isSiege: boolean;
  /** Both armies when it began. */
  attacker: ArmyStack;
  defender: ArmyStack;
  rounds: BattleRollSummary[];
  outcome: 'ongoing' | 'attacker_won' | 'defender_won' | 'mutual' | 'ceased' | 'walls' | 'retreated';
  /** What the end changed, in words. */
  end?: string;
}

export interface BattleState {
  attackerSide: Side;
  fromRegionId: string;
  targetRegionId: string;
  round: number;
  isSiege: boolean;
  /** A town wall or a ford: the attacker needs a 6 in the first round. */
  fortifiedFirstRound: boolean;
  step:
    | 'defender_choice'
    | 'choose_cards'
    | 'await_continue_or_retreat'
    | 'retreat_choice';
  fpCardId: string | null | 'none';
  shadowCardId: string | null | 'none';
  /** What the player of the card has chosen for it. */
  fpCardChoice?: string;
  shadowCardChoice?: string;
  lastRollSummary: BattleRollSummary | null;
  /** The story event that tells this battle. */
  storyId?: number;
  /** Part of the attacking army that stays out of it. */
  rearguard?: ArmyStack | null;
  /** The attackers come out of a stronghold under siege. */
  sortie?: boolean;
  /** Rounds of a siege that still go on without giving up an Elite. */
  freeRounds?: number;
  /** The Free Peoples may not use a card in the first round. */
  noFpCard?: boolean;
  /** The Shadow rolls that many dice less, but at least one. */
  fewerShadowDice?: number;
  /** The attackers have come by ship and cannot stop. */
  noWayBack?: boolean;
  /** Gandalf the White holds the Nazgûl back: neither he nor they lead anybody. */
  whiteRider?: boolean;
}

export interface PendingHuntDamage {
  tile: HuntTile;
  totalDamage: number;
  remainingDamage: number;
  willReveal: boolean;
  willStop: boolean;
  fromMordor: boolean;
  /** Only one companion can give himself up for each tile. */
  companionTaken?: boolean;
  /** The Ring has to be used for all of it. */
  ringOnly?: boolean;
  /** A random companion has to bear it first. */
  companionFirst?: boolean;
  /** Successes of the roll, for a tile that is drawn instead. */
  hits?: number;
  /** One card from the table for each tile. */
  cardUsed?: boolean;
}

/** One search of the Eye: the dice, the tile and who bore it. */
export interface HuntRecord {
  why: 'move' | 'mordor' | 'stronghold' | 'card';
  /** The card that made the Shadow draw a tile. */
  cardId?: string;
  dice: number[];
  rerolls: number[];
  target: number;
  hits: number;
  /** Null: nothing was found. */
  tile: HuntTile | null;
  /** The number that a special tile rolled. */
  tileRoll?: number;
  damage: number;
  /** How the damage was borne, in this order. */
  borne: HuntShare[];
  /** Corruption that was healed by a tile. */
  healed?: number;
  revealed?: boolean;
  /** Where they were found. */
  foundIn?: string;
  /** Nobody has to decide anything about it any more. */
  over: boolean;
}

export interface HuntShare {
  by: 'guide' | 'random' | 'hobbit' | 'gollum' | 'card' | 'ring';
  companionId?: CompanionId;
  cardId?: string;
  /** The companion is still alive. */
  survives?: boolean;
  takes: number;
}

/** What has just happened. Every screen tells it, at the same pace. */
export type StoryEvent = { id: number } & (
  | { kind: 'round'; round: number }
  | { kind: 'dice'; round: number; fp: ActionDieFace[]; shadow: ActionDieFace[]; placed: number }
  | { kind: 'hunt'; hunt: HuntRecord }
  | { kind: 'battle'; battle: BattleRecord }
  | { kind: 'card'; side: Side; cardId: string; lines: string[]; at?: string[]; dice?: ExtraRoll[] }
  | { kind: 'act'; side: Side; text: string; at?: string[]; face?: ActionDieFace; who?: CompanionId | MinionId }
);

/** Something a card makes the other player decide. */
export interface PendingChoice {
  side: Side;
  cardId: string;
  text: string;
  options: { id: string; label: string; note?: string; regionId?: string }[];
  /** What the card has to remember until then. */
  memo?: Record<string, string | number>;
}

export interface WotrLogEntry {
  id: number;
  round: number;
  side: Side | 'system';
  category: 'fellowship' | 'hunt' | 'military' | 'politics' | 'muster' | 'event' | 'ring' | 'system';
  /** With places for the names: see `tell`. */
  text: string;
}

export interface WotrConfig {
  fpName: string;
  shadowName: string;
  fpAi?: boolean;
  shadowAi?: boolean;
  seed?: number;
}

export interface WotrPlayer {
  name: string;
  isAi: boolean;
  /** The computer plays for somebody who is away. */
  standIn?: boolean;
  strategyDeck: string[];
  characterDeck: string[];
  discard: string[];
  hand: string[];
  tableCards: string[];
  /** The cards of this round. */
  drawn?: string[];
}

export interface WotrState {
  version: number;
  seed: number;
  rng?: number;
  round: number;
  phase: GamePhase;
  activeSide: Side;
  players: Record<Side, WotrPlayer>;
  fellowship: FellowshipState;
  companions: Record<CompanionId, CompanionRuntime>;
  minions: Record<MinionId, MinionRuntime>;
  politics: Record<NationId, NationPolitics>;
  reserves: Record<NationId, ReservePool>;
  regions: Record<string, RegionState>;
  dice: ActionDie[];
  rings: ElvenRingState[];
  ringUsedThisTurn: boolean;
  huntPool: HuntTile[];
  huntRemoved: HuntTile[];
  /** Tiles from cards. They join the others when the Fellowship enters Mordor. */
  huntAside?: HuntTile[];
  /** Tiles that still have to be drawn after this one. */
  huntQueue?: { why: 'stronghold' | 'card'; cardId?: string }[];
  /** Number of dice Shadow must/may allocate in Phase 3 */
  huntAllocatedThisRound: number;
  fpMilitaryVp: number;
  shadowMilitaryVp: number;
  battle: BattleState | null;
  pendingHunt: PendingHuntDamage | null;
  /** The staff on the table can stop the tile: how many successes there were, and in Mordor or not. */
  pendingTile?: { hits: number; fromMordor: boolean; why: HuntRecord['why']; cardId?: string; ringOnly?: boolean; companionFirst?: boolean } | null;
  pendingChoice?: PendingChoice | null;
  /** Optional hand-limit discard prompt (max 6 cards in hand) */
  pendingHandDiscardSide: Side | null;
  /** Whose action it was, while somebody puts cards away. */
  actionBy?: Side | null;
  /** After the Ents, one more Character card can be played without a die. */
  freeCard?: boolean;
  /** The round in which the Mouth of Sauron has used a Muster die like an Army die. Once in a round is allowed. */
  messengerIn?: number;
  /** An Army die moves two armies. The first one has marched to this region. */
  secondMarch?: { dieId: string; from: string; to: string } | null;
  gandalfGreyFell: boolean;
  winner: Side | null;
  victoryKind: 'ring_destroyed' | 'ring_corrupted' | 'shadow_military' | 'fp_military' | null;
  winReason: string | null;
  log: WotrLogEntry[];
  nextLogId: number;
  /** The last things that happened, oldest first. */
  story?: StoryEvent[];
  nextStoryId?: number;
}
