export type TileCategory =
  | 'castle'
  | 'mine'
  | 'ship'
  | 'animal'
  | 'building'
  | 'knowledge';

/** What a hex tile can be. Inns have no colour of their own and fit on any space. */
export type TileKind = TileCategory | 'inn';

export type AnimalType = 'chicken' | 'sheep' | 'pig' | 'cow' | 'goose';

export type BuildingType =
  | 'warehouse'
  | 'workshop'
  | 'church'
  | 'market'
  | 'boarding_house'
  | 'bank'
  | 'city_hall'
  | 'watchtower'
  // Expansion tiles
  | 'white_castle'
  | 'crane';

export type PhaseLetter = 'A' | 'B' | 'C' | 'D' | 'E';

export interface HexTile {
  id: string;
  category: TileKind;
  /** True for dark-backed tiles stocked in the Central Black Market */
  isBlackDepot?: boolean;
  animalType?: AnimalType;
  animalCount?: 2 | 3 | 4;
  buildingType?: BuildingType;
  knowledgeId?: number; // 1..26, plus 27-29 from the expansions
}

export type ShieldKind = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

export interface ShieldTile {
  id: string;
  kind: ShieldKind;
}

/** Official expansion modules, each switched on separately at setup. */
export interface CobExpansions {
  /** Bridge #27, Workers #28, Crane and Geese */
  bonusTiles?: boolean;
  whiteCastles?: boolean;
  inns?: boolean;
  shields?: boolean;
}

/** Matches die value 1..6 */
export type GoodsColor = 1 | 2 | 3 | 4 | 5 | 6;

export interface GoodsTile {
  id: string;
  colorIndex: GoodsColor;
}

export interface EstateHexDef {
  id: string; // e.g. "q,r"
  q: number;
  r: number;
  category: TileCategory;
  dieValue: 1 | 2 | 3 | 4 | 5 | 6;
  regionId: string; // Connected same-color region identifier
  isStartCastle?: boolean;
}

export interface EstateMapDef {
  id: string;
  name: string;
  subtitle: string;
  difficulty: 'Standard' | 'Tactical';
  hexes: EstateHexDef[];
  /** Border Posts duchies: each post with the edge hexes that touch it */
  borderPosts?: { q: number; r: number; hexIds: string[] }[];
}

export interface GoodsSlot {
  colorIndex: GoodsColor;
  count: number;
}

export interface PlayerDie {
  id: string;
  value: 1 | 2 | 3 | 4 | 5 | 6;
  used: boolean;
}

/** Where points made during the match come from. */
export type PointKind = 'animals' | 'goods' | 'watchtowers' | 'areas' | 'colors';

export interface CobPlayerState {
  id: string;
  name: string;
  color: string;
  isAi: boolean;
  /** The computer plays for this person until they are back. */
  standIn?: boolean;
  estateId: string;
  vp: number;
  /** Matches saved before this was kept do not have it. */
  pointsFrom?: Partial<Record<PointKind, number>>;
  silverlings: number;
  workers: number;
  dice: PlayerDie[];
  /** Up to 3 storage slots (null = empty) */
  storage: (HexTile | null)[];
  /** Up to 3 distinct goods colors (tiles of same color stack) */
  goodsStorage: GoodsSlot[];
  /** Sold goods counts by colorIndex (1..6) for endgame knowledge tiles #15 & #25 */
  soldGoodsByColor: Record<number, number>;
  /** Placed hex tiles keyed by EstateHexDef.id */
  estateTiles: Record<string, HexTile>;
  /** Region IDs already scored */
  completedRegions: string[];
  /** Color bonus tiles claimed (e.g. "animal_large") */
  claimedBonusTiles: { category: TileCategory; size: 'large' | 'small'; vp: number }[];
  /** Track whether Black Market buy was already used this turn */
  boughtBlackMarketThisTurn: boolean;
  /** Shipping track steps (determines turn order; higher = earlier) */
  shipTrackPos: number;
  /** Tie-breaker stack order on ship track (higher = on top = goes first!) */
  shipStackOrder: number;
  /** Shields expansion: the Shield on each Castle tile, keyed by estate hex */
  shields?: Record<string, ShieldTile>;
  /** Shield 6: whose Monastery tiles this player shares, and which tiles those currently are */
  shieldCopyPlayerId?: string | null;
  copiedKnowledge?: number[];
  /** Border Posts duchy: how many posts are connected */
  borderPostsConnected?: number;
}

export interface DepotState {
  number: 1 | 2 | 3 | 4 | 5 | 6;
  tiles: HexTile[];
  goods: GoodsTile[];
  shields?: ShieldTile[];
}

export type CobPendingAction =
  | {
      type: 'ship_choose_depot';
      playerId: string;
      /** If player has Knowledge #5, they may take goods from an adjacent depot too */
      firstDepotChosen?: 1 | 2 | 3 | 4 | 5 | 6;
      canTakeAdjacent: boolean;
    }
  | {
      type: 'castle_free_action';
      playerId: string;
    }
  | {
      type: 'building_take_tile';
      playerId: string;
      buildingType: 'workshop' | 'church' | 'market';
      allowedCategories: TileKind[];
    }
  | {
      type: 'building_city_hall_place';
      playerId: string;
    }
  | {
      type: 'building_warehouse_sell';
      playerId: string;
    }
  | {
      type: 'storage_replace';
      playerId: string;
      incomingTile: HexTile;
      /** If triggered by a die/black-market/building, tile is already removed from depot */
      sourceLabel: string;
    }
  /** White Castle: one action with the white die's value (Workers may adjust it) */
  | { type: 'white_die_action'; playerId: string }
  | { type: 'crane_choose'; playerId: string }
  | { type: 'geese_choose'; playerId: string; options: { animalType: AnimalType; vp: number }[] }
  | { type: 'ship_choose_color'; playerId: string }
  | { type: 'shield_choose_player'; playerId: string }
  | { type: 'shield_tribute'; playerId: string }
  /** Shield 4 was lost while more than 3 tiles were stored */
  | { type: 'storage_trim'; playerId: string }
  /** Border Posts duchy: pick which Castle space holds the starting Castle */
  | { type: 'choose_start_castle'; playerId: string };

export interface CobLogEntry {
  id: string;
  phase: PhaseLetter;
  round: number;
  category: 'system' | 'action' | 'score' | 'bonus';
  message: string;
  /** Who did it, or whom it happened to. */
  by?: string;
  /** It happened by itself, so it is news for its own player, too. */
  auto?: boolean;
  /** What was done, to begin a new group of points or to show a picture. */
  did?: 'take' | 'place' | 'sell';
  tile?: HexTile;
  goods?: GoodsColor;
  /** Where the goods come from, so that they can be seen on their way. */
  depot?: number;
  points?: number;
  /** The reason for these points, for the list of them. */
  why?: string;
}

export interface FinalScoreBreakdown {
  playerId: string;
  name: string;
  color: string;
  inGameVp: number;
  silverVp: number;
  workerVp: number;
  unsoldGoodsVp: number;
  knowledgeVp: number;
  knowledgeDetails: string[];
  /** Shields still on the estate at game end */
  shieldVp?: number;
  totalVp: number;
  emptyEstateHexes: number;
}

export interface CobConfig {
  players: {
    name: string;
    estateId: string;
    isAi?: boolean;
  }[];
  totalPhases?: 3 | 5; // 5 = full official game (A-E), 3 = quick game (A-C)
  seed?: number;
  expansions?: CobExpansions;
}

export interface CobGameState {
  expansions?: CobExpansions;
  /** Inns expansion: face-down supply and the stack beside the Black Depot (last = top) */
  innSupply?: HexTile[];
  innStack?: HexTile[];
  /** True while players pay Shield tribute before the Mines pay out */
  phaseEnding?: boolean;
  borderBonusAvailable?: { large: boolean; small: boolean };
  seed?: number;
  rng?: number;
  phaseIndex: number; // 0..totalPhases-1 (0=A .. 4=E)
  totalPhases: 3 | 5;
  roundInPhase: number; // 1..5
  turnOrder: string[]; // player IDs for current round
  currentTurnIndex: number; // index in turnOrder
  whiteDie: 1 | 2 | 3 | 4 | 5 | 6;
  /** The exact Goods tile placed onto Depot[whiteDie] at the start of this round (for UI animation) */
  lastRoundGood?: GoodsTile | null;
  depots: Record<1 | 2 | 3 | 4 | 5 | 6, DepotState>;
  blackDepot: HexTile[];
  /** Remaining phase goods stacks (1 tile revealed per round via white die) */
  roundGoodsQueue: GoodsTile[];
  /** Supply bags */
  tileBags: Record<TileCategory, HexTile[]>;
  blackTileBag: HexTile[];
  goodsBag: GoodsTile[];
  /** Available color completion bonus tiles */
  bonusTilesAvailable: Record<TileCategory, { large: boolean; small: boolean }>;
  players: CobPlayerState[];
  pending: CobPendingAction | null;
  pendingQueue: CobPendingAction[];
  gameOver: boolean;
  finalScores: FinalScoreBreakdown[] | null;
  winnerIds: string[];
  log: CobLogEntry[];
  seq: number;
}
