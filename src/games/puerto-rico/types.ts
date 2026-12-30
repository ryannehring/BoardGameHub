export type GoodType = 'corn' | 'indigo' | 'sugar' | 'tobacco' | 'coffee';

export type IslandTileKind = GoodType | 'quarry';

export type RoleId =
  | 'settler'
  | 'mayor'
  | 'builder'
  | 'craftsman'
  | 'trader'
  | 'captain'
  | 'prospector_1'
  | 'prospector_2';

export type RoleBaseKind =
  | 'settler'
  | 'mayor'
  | 'builder'
  | 'craftsman'
  | 'trader'
  | 'captain'
  | 'prospector';

export type BuildingId =
  // Production buildings (6)
  | 'small_indigo_plant'
  | 'indigo_plant'
  | 'small_sugar_mill'
  | 'sugar_mill'
  | 'tobacco_storage'
  | 'coffee_roaster'
  // Small violet buildings (12)
  | 'small_market'
  | 'hacienda'
  | 'construction_hut'
  | 'small_warehouse'
  | 'hospice'
  | 'office'
  | 'large_market'
  | 'large_warehouse'
  | 'factory'
  | 'university'
  | 'harbor'
  | 'wharf'
  // Large violet buildings (5 — 2 city spaces each)
  | 'guild_hall'
  | 'residence'
  | 'fortress'
  | 'customs_house'
  | 'city_hall';

export interface BuildingDef {
  id: BuildingId;
  name: string;
  category: 'production_small' | 'production_large' | 'violet_small' | 'violet_large';
  /** Column 1..4 — determines maximum Quarry discount! */
  column: 1 | 2 | 3 | 4;
  cost: number;
  vp: number;
  /** Number of City spaces occupied (1 for normal, 2 for Large Violet) */
  citySpaces: 1 | 2;
  /** Number of colonist slots on this building */
  maxColonists: 1 | 2 | 3;
  /** For production buildings: which good it refines */
  produces?: Exclude<GoodType, 'corn'>;
  /** Supply count in standard 3-5P game */
  supplyStandard: number;
  /** Supply count in official 2P variant */
  supplyTwoPlayer: number;
  /** Short crisp rule effect */
  effect: string;
  /** Local WebP asset path */
  imageUrl: string;
}

export interface RoleDef {
  id: RoleId;
  baseKind: RoleBaseKind;
  name: string;
  actionSummary: string;
  privilegeSummary: string;
  accentColor: string;
  imageUrl: string;
}

export interface PlacedBuilding {
  uid: string;
  buildingId: BuildingId;
  colonists: number;
}

export interface PlacedIslandTile {
  uid: string;
  kind: IslandTileKind;
  colonists: 0 | 1;
}

export interface CargoShip {
  id: string;
  capacity: number;
  good: GoodType | null;
  count: number;
  imageUrl: string;
}

export interface PuertoRicoPlayer {
  id: string;
  name: string;
  isAi: boolean;
  /** The computer plays for this person until they are back. */
  standIn?: boolean;
  color: string;
  doubloons: number;
  vpChips: number;
  /** Unplaced colonists currently in San Juan */
  sanJuanColonists: number;
  buildings: PlacedBuilding[];
  island: PlacedIslandTile[];
  goods: Record<GoodType, number>;
}

export interface CaptainPhaseMeta {
  /** Players who have already used their Captain privilege (+1 VP on first delivery) */
  privilegeUsed: boolean;
  /** Players who already used their Wharf this Captain phase */
  wharfUsedBy: number[];
  /** Number of consecutive players who could not ship */
  consecutiveNoShip: number;
  /** True once shipping loop ends and players with >1 barrel pick what to keep */
  inStorageSubphase: boolean;
  /** Player indices who still need to resolve spoilage/storage */
  storagePendingPlayers: number[];
  /** Players who had a go at loading in this phase, or of whom it has been told that they cannot */
  served?: number[];
}

export interface SettlerPhaseMeta {
  /** Players who already used Hacienda blind draw this Settler phase */
  haciendaUsedBy: number[];
}

export interface CraftsmanPhaseMeta {
  /** Goods each player produced this turn (used to validate Chooser privilege bonus good!) */
  producedByPlayer: Record<number, GoodType[]>;
  /** True while waiting for Role Chooser to pick 1 bonus barrel */
  awaitingChooserBonus: boolean;
}

export type TurnPhase =
  | 'select_role'
  | 'settler'
  | 'mayor'
  | 'builder'
  | 'craftsman'
  | 'trader'
  | 'captain'
  | 'game_over';

/** What a field lacks before it gives a barrel: a worker on it, a worker in its building, or that building. */
export type FieldLack = 'worker' | 'staff' | 'building' | 'worker+staff' | 'worker+building';

export interface HarvestRow {
  player: number;
  got: Partial<Record<GoodType, number>>;
  /** Paid by a Factory. */
  coins: number;
  /** Fields that gave nothing. `supply`: there are no more barrels of this kind. */
  idle: { good: GoodType; count: number; why: FieldLack | 'supply' }[];
}

/** Why a sale or a shipment brings more than usual. The first two come from picking the role. */
export type Extra = 'trader' | 'captain' | 'small_market' | 'large_market' | 'harbor';

export type SkipReason = 'nothing' | 'taken' | 'full' | 'no-room';

/** Something that happened, for everybody to see. Players are seat numbers. The words for it are in tell.ts. */
export type PrHappening =
  | { kind: 'round'; governor: number }
  | { kind: 'role'; player: number; role: RoleId; coins: number }
  | { kind: 'workers'; got: number[] }
  | { kind: 'placed'; player: number; waiting: number }
  | { kind: 'worker-ship'; aboard: number; left: number }
  | { kind: 'field'; player: number; tile: IslandTileKind; drawn: boolean; worker: boolean }
  | { kind: 'build'; player: number; building: BuildingId; cost: number; worker: boolean }
  | { kind: 'harvest'; rows: HarvestRow[] }
  | { kind: 'bonus'; player: number; good: GoodType }
  | { kind: 'sell'; player: number; good: GoodType; coins: number; extras: Extra[] }
  /** `ship`: how many barrels it holds, or null for the player's own Wharf. */
  | { kind: 'ship'; player: number; good: GoodType; count: number; points: number; ship: number | null; extras: Extra[] }
  | { kind: 'pass'; player: number; role: RoleBaseKind }
  | { kind: 'skip'; players: number[]; role: RoleBaseKind; why: SkipReason }
  | { kind: 'sailed'; good: GoodType; count: number }
  | { kind: 'house-cleared' }
  | { kind: 'spoiled'; player: number; lost: Partial<Record<GoodType, number>>; kept: Partial<Record<GoodType, number>> }
  | { kind: 'last-round'; why: 'workers' | 'points' }
  | { kind: 'last-round'; why: 'city'; player: number }
  | { kind: 'over' }
  | { kind: 'away'; player: number; on: boolean }
  | { kind: 'take-over'; player: number; before: string };

export type PrEvent = PrHappening & { id: number; round: number };

export interface ScoreBreakdown {
  playerIndex: number;
  playerId: string;
  name: string;
  vpChips: number;
  buildingVp: number;
  largeBuildingBonusVp: number;
  /** What each large building with a worker brings */
  largeBuildingBonuses: Partial<Record<BuildingId, number>>;
  totalVp: number;
  tieBreaker: number; // Doubloons + Goods
}

export interface PuertoRicoConfig {
  players: { name: string; isAi?: boolean }[];
  seed?: number;
}

export interface PuertoRicoState {
  seed?: number;
  rng?: number;
  round: number;
  phase: TurnPhase;
  players: PuertoRicoPlayer[];
  governorIndex: number;
  /** Whose turn it is to pick the next Role card */
  roleSelectorIndex: number;
  /** Index of the player who chose the currently active role */
  roleChooserIndex: number | null;
  /** Current active RoleId being resolved */
  activeRole: RoleId | null;
  /** Player index currently taking an action in the active role phase */
  activePlayerIndex: number;
  /** Players who have already completed their action in the current role phase */
  actedPlayerIndices: number[];

  /** Available & used roles for this round */
  rolesInGame: RoleId[];
  availableRoles: RoleId[];
  roleDoubloons: Record<RoleId, number>;
  /** How many roles have been chosen this round (3-5P: N roles; 2P: 6 roles!) */
  rolesChosenThisRound: number;

  /** Shared Supply */
  vpPool: number;
  colonistSupply: number;
  colonistShip: number;
  goodsSupply: Record<GoodType, number>;
  quarriesRemaining: number;
  plantationDeck: GoodType[];
  plantationDiscard: GoodType[];
  faceUpPlantations: GoodType[];
  buildingSupply: Record<BuildingId, number>;

  /** Harbor & Market */
  cargoShips: CargoShip[];
  tradingHouse: GoodType[];

  /** Subphase helpers */
  settlerMeta: SettlerPhaseMeta | null;
  craftsmanMeta: CraftsmanPhaseMeta | null;
  captainMeta: CaptainPhaseMeta | null;

  /** End-of-game flags (game finishes at the end of the current round!) */
  endGameTriggered: boolean;
  finalScores: ScoreBreakdown[] | null;
  winnerIndices: number[];

  /** The newest one last. Matches from before there were events have none. */
  events?: PrEvent[];
  nextUid: number;
}
