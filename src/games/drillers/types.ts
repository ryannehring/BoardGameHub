export type MineralType = 'silver' | 'gold' | 'sapphire' | 'emerald' | 'ruby';

export type MechId = 'titan' | 'strider' | 'hauler' | 'vector';

export type TurnPhase = 'operations' | 'surfacing' | 'upkeep';

export type CardKind = 'starter' | 'damage' | 'action' | 'permanent';

export type CardShopTier = 'none' | 'basic' | 'advanced';

export interface CardEffect {
  moves?: number;
  drills?: number;
  credits?: number;
  draw?: number;
  repair?: number;
  fuelGain?: number;
  remoteSell?: boolean;
  rechargeDrone?: boolean;
  /** Permanent passive or activated effect */
  passiveTag?:
    | 'extra-drill-deep' // +1 Drill when on Floor 3+
    | 'free-move-up' // Once per turn: +1 Move upward
    | 'sell-bonus-1' // +1 Credit whenever you sell a mineral
    | 'cheap-hold' // Hold 1 extra card for free in Upkeep
    | 'surface-repair-free' // Free Repair every Surfacing phase
    | 'drone-fuel-1'; // +1 Fuel whenever you use a Drone
}

export interface DrillerCardDef {
  id: string;
  name: string;
  kind: CardKind;
  tier: CardShopTier;
  cost: number;
  /** Fuel gained if played/burned strictly for fuel (0 fuel cost) */
  burnFuel: number;
  /** Fuel required to trigger primary effect */
  fuelCost: number;
  /** VP at end of game (negative for Damage & clunky starters!) */
  vp: number;
  effect: CardEffect;
  description: string;
  copiesInShop: number;
}

export interface DrillerCardInstance {
  uid: string;
  defId: string;
}

export interface CorridorTile {
  id: string;
  name: string;
  floor: number;
  drillCost: number;
  vp: number;
  spawnsMinerals: MineralType[];
  bonusCredits?: number;
  bonusFuel?: number;
  bonusRepair?: number;
  bonusDraw?: number;
  excavated: boolean;
}

export interface BarrierTile {
  id: string;
  name: string;
  /** Blocks access to this floor (must be drilled from floor - 1) */
  floor: number;
  drillCost: number;
  vp: number;
  revealText: string;
  bonusCredits?: number;
  expandsAdvancedShop?: boolean;
  broken: boolean;
}

export interface MineFloor {
  level: number; // 1..6 (0 is Surface)
  name: string;
  strataColor: string;
  barrier: BarrierTile | null;
  corridors: CorridorTile[];
  minerals: MineralType[];
  revealed: boolean;
}

export interface ClaimedTile {
  id: string;
  name: string;
  kind: 'corridor' | 'barrier';
  floor: number;
  vp: number;
}

export interface MilestoneDef {
  id: string;
  name: string;
  vp: number;
  description: string;
}

export interface MilestoneState {
  id: string;
  claimedByPlayerId: string | null;
}

export interface MechDef {
  id: MechId;
  name: string;
  subtitle: string;
  color: string;
  torsoTitle: string;
  torsoDescription: string;
  startFuelCap: number;
  startCargoCap: number;
}

export interface DrillerPlayer {
  id: string;
  name: string;
  mechId: MechId;
  color: string;
  isAI: boolean;
  isCorpBot?: boolean;
  /** Current floor: 0 = Surface, 1..6 = Underground */
  floor: number;
  fuel: number;
  fuelCapLevel: number; // 0..3 -> 5, 7, 9, 11 (or +1 for Strider)
  cargoCapLevel: number; // 0..3 -> 3, 4, 5, 6 (or +1 for Hauler)
  credits: number;
  cargo: MineralType[];
  overflow: MineralType[];
  progressTiles: ClaimedTile[];
  dronesReady: number;
  dronesMax: number;
  deck: DrillerCardInstance[]; // Top of deck is last element (index length - 1) — visible on Card Stand!
  hand: DrillerCardInstance[];
  played: DrillerCardInstance[];
  discard: DrillerCardInstance[];
  permanents: DrillerCardInstance[];
  torsoUsedThisTurn: boolean;
  freeMoveUpUsedThisTurn: boolean;
  /** Tracks whether player has already reached floor 4+ or sold ruby etc. for milestones */
  deepestFloorReached: number;
  barriersBroken: number;
  rubiesOrEmeraldsCollected: number;
  /** Bot-only scoreable minerals counter */
  botMineralsVP: number;
}

export interface TurnActionPool {
  moves: number;
  drills: number;
  repairs: number;
  remoteSells: number;
  surfaceRepairedPaid: boolean;
  surfaceFreeRepairUsed: boolean;
}

export interface DrillerScoreBreakdown {
  playerId: string;
  name: string;
  mechId: MechId;
  isCorpBot: boolean;
  tilesVP: number;
  creditsVP: number;
  cargoVP: number;
  milestonesVP: number;
  upgradesVP: number;
  cardsVP: number;
  damagePenalty: number;
  strandedPenalty: number;
  totalVP: number;
}

export interface DrillerLogEntry {
  id: number;
  turn: number;
  playerName: string;
  category: 'system' | 'ops' | 'mine' | 'surface' | 'milestone' | 'bot';
  text: string;
}

export interface DrillerSettings {
  soloDifficulty: 1 | 2 | 3 | 4;
  progressTrackLength: number; // 10 for 1-2P, 8 for 3-4P
}

export interface DrillersState {
  version: number;
  seed?: number;
  rng?: number;
  turn: number;
  round: number;
  activePlayerIndex: number;
  phase: TurnPhase;
  players: DrillerPlayer[];
  floors: MineFloor[]; // floors 1..6 (index 0..5)
  basicShop: DrillerCardInstance[];
  basicDeck: DrillerCardInstance[];
  advancedShop: DrillerCardInstance[];
  advancedDeck: DrillerCardInstance[];
  advancedShopExpanded: boolean; // becomes true when Floor 4 barrier is broken!
  damageSupply: number;
  milestones: MilestoneState[];
  pool: TurnActionPool;
  /** Upkeep hold selection (card UIDs player wants to retain) */
  holdUids: string[];
  /** Pending repair mode in UI or engine */
  endgameTriggeredBy: string | null;
  finalTurnsRemaining: number | null;
  finished: boolean;
  scores: DrillerScoreBreakdown[];
  winnerId: string | null;
  settings: DrillerSettings;
  log: DrillerLogEntry[];
  nextUid: number;
  nextLogId: number;
}
