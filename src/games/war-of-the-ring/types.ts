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
  summonRequirement: string;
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
  spriteIndex: number; // 0..44 index on 9x5 deck sheet
  name: string;
  eventIcon: EventDieIcon;
  initiative: number;
  eventSummary: string;
  effectType:
    | 'muster_units'
    | 'advance_politics'
    | 'heal_corruption'
    | 'move_fellowship'
    | 'hide_fellowship'
    | 'add_hunt_tile'
    | 'draw_cards'
    | 'corruption_attack'
    | 'reveal_fellowship'
    | 'damage_army'
    | 'move_army_bonus'
    | 'summon_ent_attack'
    | 'table_buff';
  effectTargetNation?: NationId;
  effectRegionIds?: string[];
  combatName: string;
  combatSummary: string;
  combatEffect:
    | 'attacker_plus_1_hit'
    | 'defender_plus_1_shield'
    | 'bonus_dice_2'
    | 'cancel_enemy_leaders'
    | 'pre_strike_2'
    | 'cap_enemy_dice_3'
    | 'heal_casualty_1'
    | 'extra_corruption_on_win'
    | 'siege_relief'
    | 'reroll_misses';
}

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
}

export interface BattleRollSummary {
  round: number;
  attackerDice: number[];
  attackerRerolls: number[];
  attackerHits: number;
  attackerTarget: number;
  defenderDice: number[];
  defenderRerolls: number[];
  defenderHits: number;
  defenderTarget: number;
  attackerCardId: string | null;
  defenderCardId: string | null;
  attackerBefore: ArmyStack;
  defenderBefore: ArmyStack;
  attackerAfter: ArmyStack | null;
  defenderAfter: ArmyStack | null;
  attackerCasualties: number;
  defenderCasualties: number;
  notes: string[];
}

export interface BattleReport {
  id: number;
  attackerSide: Side;
  fromRegionId: string;
  targetRegionId: string;
  round: number;
  isSiege: boolean;
  fortifiedFirstRound: boolean;
  outcome: 'ongoing' | 'attacker_won' | 'defender_won' | 'mutual';
  conqueredSettlement: boolean;
  roll: BattleRollSummary;
}

export interface BattleState {
  attackerSide: Side;
  fromRegionId: string;
  targetRegionId: string;
  round: number;
  isSiege: boolean;
  /** True during Round 1 if target has a Fortification (Osgiliath / Fords of Isen) or Stronghold Siege */
  fortifiedFirstRound: boolean;
  step: 'choose_cards' | 'await_continue_or_retreat';
  fpCardId: string | null | 'none';
  shadowCardId: string | null | 'none';
  lastRollSummary: BattleRollSummary | null;
}

export interface PendingHuntDamage {
  tile: HuntTile;
  totalDamage: number;
  remainingDamage: number;
  willReveal: boolean;
  willStop: boolean;
  fromMordor: boolean;
}

export interface WotrLogEntry {
  id: number;
  round: number;
  side: Side | 'system';
  category: 'fellowship' | 'hunt' | 'military' | 'politics' | 'muster' | 'event' | 'ring' | 'system';
  text: string;
}

export interface WotrConfig {
  fpName: string;
  shadowName: string;
  fpAi?: boolean;
  shadowAi?: boolean;
  seed?: number;
}

export interface WotrState {
  version: number;
  seed?: number;
  rng?: number;
  round: number;
  phase: GamePhase;
  activeSide: Side;
  players: {
    fp: {
      name: string;
      isAi: boolean;
      strategyDeck: string[];
      characterDeck: string[];
      discard: string[];
      hand: string[];
      tableCards: string[];
    };
    shadow: {
      name: string;
      isAi: boolean;
      strategyDeck: string[];
      characterDeck: string[];
      discard: string[];
      hand: string[];
      tableCards: string[];
    };
  };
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
  /** Number of dice Shadow must/may allocate in Phase 3 */
  huntAllocatedThisRound: number;
  fpMilitaryVp: number;
  shadowMilitaryVp: number;
  battle: BattleState | null;
  lastBattleReport: BattleReport | null;
  pendingHunt: PendingHuntDamage | null;
  /** Optional hand-limit discard prompt (max 6 cards in hand) */
  pendingHandDiscardSide: Side | null;
  gandalfGreyFell: boolean;
  winner: Side | null;
  victoryKind: 'ring_destroyed' | 'ring_corrupted' | 'shadow_military' | 'fp_military' | null;
  winReason: string | null;
  log: WotrLogEntry[];
  nextLogId: number;
}
