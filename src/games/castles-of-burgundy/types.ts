export type TileCategory =
  | 'castle'
  | 'mine'
  | 'ship'
  | 'animal'
  | 'building'
  | 'knowledge';

export type AnimalType = 'chicken' | 'sheep' | 'pig' | 'cow';

export type BuildingType =
  | 'warehouse'
  | 'workshop'
  | 'church'
  | 'market'
  | 'boarding_house'
  | 'bank'
  | 'city_hall'
  | 'watchtower';

export type PhaseLetter = 'A' | 'B' | 'C' | 'D' | 'E';

export interface HexTile {
  id: string;
  category: TileCategory;
  /** True for dark-backed tiles stocked in the Central Black Market */
  isBlackDepot?: boolean;
  animalType?: AnimalType;
  animalCount?: 2 | 3 | 4;
  buildingType?: BuildingType;
  knowledgeId?: number; // 1..26
}

export interface GoodsTile {
  id: string;
  /** Matches die value 1..6 */
  colorIndex: 1 | 2 | 3 | 4 | 5 | 6;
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
}

export interface GoodsSlot {
  colorIndex: 1 | 2 | 3 | 4 | 5 | 6;
  count: number;
}

export interface PlayerDie {
  id: string;
  value: 1 | 2 | 3 | 4 | 5 | 6;
  used: boolean;
}

export interface CobPlayerState {
  id: string;
  name: string;
  color: string;
  isAi: boolean;
  estateId: string;
  vp: number;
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
}

export interface DepotState {
  number: 1 | 2 | 3 | 4 | 5 | 6;
  tiles: HexTile[];
  goods: GoodsTile[];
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
      allowedCategories: TileCategory[];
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
    };

export interface CobLogEntry {
  id: string;
  phase: PhaseLetter;
  round: number;
  category: 'system' | 'action' | 'score' | 'bonus';
  message: string;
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
}

export interface CobGameState {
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
