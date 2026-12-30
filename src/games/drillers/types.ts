export type MineralType = 'silver' | 'gold' | 'sapphire' | 'emerald' | 'ruby';

export type MechId = 'titan' | 'strider' | 'hauler' | 'vector';
export type MechColor = 'yellow' | 'red' | 'blue' | 'purple';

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
  overflowMineralCost?: boolean;
  passiveTag?:
    | 'extra-drill-deep'
    | 'free-move-up'
    | 'sell-bonus-1'
    | 'cheap-hold'
    | 'surface-repair-free'
    | 'drone-fuel-1';
}

export interface DrillerCardDef {
  id: string;
  name: string;
  kind: CardKind;
  tier: CardShopTier;
  cost: number;
  requiresBattery?: boolean;
  burnFuel: number;
  fuelCost: number;
  vp: number;
  effect: CardEffect;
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
  hasBattery?: boolean;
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
  floor: number;
  drillCost: number;
  vp: number;
  hasBattery?: boolean;
  bonusCredits?: number;
  expandsAdvancedShop?: boolean;
  broken: boolean;
}

export interface MineFloor {
  level: number;
  name: string;
  revealed: boolean;
  barrier: BarrierTile | null;
  minerals: MineralType[];
  /** A number of its own for every piece of ore, so that the table can show where it goes. */
  oreIds?: number[];
  corridors: CorridorTile[];
  endgameFloorPenalty?: number;
  floorRuleText?: string;
}

export interface MechDef {
  id: MechId;
  mechColor: MechColor;
  name: string;
  color: string;
  startFuelCap: number;
  startCargoCap: number;
  /** What only this digger can do. */
  ability: { gain: string; price: string; text: string };
}

export interface MilestoneDef {
  id: string;
  vp: number;
  progressThreshold: number;
  otherPlayersCredits: number;
}

export interface MilestoneState {
  id: string;
  claimedByPlayerId: string | null;
}

export interface ProgressTile {
  id: string;
  name: string;
  kind: 'corridor' | 'barrier';
  floor: number;
  vp: number;
  hasBattery?: boolean;
  exhausted?: boolean;
}

export interface DrillerPlayer {
  id: string;
  name: string;
  mechId: MechId;
  color: string;
  isAI: boolean;
  /** The computer plays this seat while its person is away. */
  standIn?: boolean;
  isCorpBot: boolean;
  floor: number;
  fuel: number;
  fuelCapLevel: number;
  cargoCapLevel: number;
  credits: number;
  cargo: MineralType[];
  cargoIds?: number[];
  market: Record<MineralType, number>;
  overflow: MineralType[];
  progressTiles: ProgressTile[];
  shopRefreshReady: boolean;
  dronesReady: number;
  dronesMax: number;
  deck: DrillerCardInstance[];
  hand: DrillerCardInstance[];
  played: DrillerCardInstance[];
  discard: DrillerCardInstance[];
  permanents: DrillerCardInstance[];
  torsoUsedThisTurn: boolean;
  /** Free moves up that were used in this turn: one for each Mag-Lev Ascent Winch. */
  winchesUsed?: number;
  overdriveUsedThisTurn: boolean;
  deepestFloorReached: number;
  barriersBroken: number;
  rubiesOrEmeraldsCollected: number;
  botMineralsVP: number;
}

export interface ActionPool {
  moves: number;
  drills: number;
  repairs: number;
  remoteSells: number;
  surfaceRepairedPaid: boolean;
  surfaceFreeRepairUsed: boolean;
  /** Where this player drove last in this turn. A computer player does not run up and down for nothing. */
  drove?: 'up' | 'down';
}

export interface DrillerSettings {
  soloDifficulty: number;
  progressTrackLength: number;
}

/** Something big, which every device shows as a scene. */
export type DrillerMoment =
  | { kind: 'tunnel'; tileId: string }
  | { kind: 'barrier'; tileId: string }
  | { kind: 'milestone'; milestoneId: string }
  | { kind: 'last-round'; allDug: boolean };

export interface DrillerLogEntry {
  id: number;
  turn: number;
  playerName: string;
  category: 'system' | 'ops' | 'mine' | 'surface' | 'milestone';
  /** With a playerId it goes on after the name: "dug Silver Seam". */
  text: string;
  /** Whose move it was. Missing for what happened by itself, and in matches saved before this field came. */
  playerId?: string;
  /** The computer moved for somebody who is away, or a person sat down or left. */
  by?: 'computer' | 'seat';
  /** Where in the mine it happened. */
  floor?: number;
  moment?: DrillerMoment;
  /** A piece of ore was taken. */
  ore?: true;
  /** Something was sold, bought or built. */
  deal?: true;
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
  shopRefreshVP: number;
  cardsVP: number;
  damagePenalty: number;
  strandedPenalty: number;
  remainingCredits: number;
  remainingFuel: number;
  totalVP: number;
}

export interface DrillersState {
  version: number;
  seed: number;
  rng: number;
  turn: number;
  round: number;
  activePlayerIndex: number;
  phase: TurnPhase;
  players: DrillerPlayer[];
  floors: MineFloor[];
  basicShop: DrillerCardInstance[];
  basicDeck: DrillerCardInstance[];
  advancedShop: DrillerCardInstance[];
  advancedDeck: DrillerCardInstance[];
  advancedShopExpanded: boolean;
  damageSupply: number;
  milestones: MilestoneState[];
  pool: ActionPool;
  /** MAYDAY's turn goes step by step, so that people can follow it: the step that comes next. */
  corpNext?: 'move' | 'dig' | 'ore' | 'more-ore' | 'end';
  holdUids: string[];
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
