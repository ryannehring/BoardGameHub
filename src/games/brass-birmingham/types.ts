export type Era = 'canal' | 'rail';

export type IndustryType =
  | 'cotton'
  | 'coal'
  | 'iron'
  | 'manufacturer'
  | 'pottery'
  | 'brewery';

export type SellableIndustry = 'cotton' | 'manufacturer' | 'pottery';

export type MerchantDemand = SellableIndustry | 'wild' | 'blank';

export type MerchantBonusKind = 'money' | 'vp3' | 'vp4' | 'income2' | 'develop';

export type CardKind = 'location' | 'industry' | 'wild-location' | 'wild-industry';

export type CardIndustryMatch =
  | 'iron'
  | 'coal'
  | 'brewery'
  | 'cotton-manufacturer'
  | 'pottery';

export type LocationRegionColor = 'red' | 'teal' | 'blue' | 'yellow' | 'purple' | 'merchant';

export interface CardDef {
  id: string;
  kind: CardKind;
  name: string;
  locationId?: string;
  industryMatch?: CardIndustryMatch;
  minPlayers: 2 | 3 | 4;
}

export interface IndustryTileDef {
  id: string;
  type: IndustryType;
  level: number;
  copies: number;
  cost: number;
  coalCost: number;
  ironCost: number;
  /** Coal cubes placed on Coal Mine, Iron cubes on Iron Works, Beer barrels on Brewery */
  resourceProduced: number;
  /** Rail era override for Brewery (2 barrels in Rail Era vs 1 in Canal Era) */
  railEraResourceProduced?: number;
  /** Beer barrels required to sell Cotton / Manufacturer / Pottery */
  beerToSell: number;
  vp: number;
  incomeSteps: number;
  linkVp: number;
  canalOnly?: boolean;
  railOnly?: boolean;
  /** Pottery L1 & L3 carry the lightbulb icon and cannot be removed by Develop */
  cannotDevelop?: boolean;
}

export interface CitySlotDef {
  slotIndex: number;
  allowed: IndustryType[];
}

export interface LocationDef {
  id: string;
  name: string;
  isMerchant?: boolean;
  isFarmBrewery?: boolean;
  region: LocationRegionColor;
  /** Normalized SVG coordinates on 1200x760 board */
  x: number;
  y: number;
  slots: CitySlotDef[];
  merchantSlotCount?: number;
  merchantBonus?: MerchantBonusKind;
  merchantBonusLabel?: string;
  merchantMinPlayers?: 2 | 3 | 4;
}

export interface LinkEdgeDef {
  id: string;
  from: string;
  to: string;
  modes: Era[];
  /** Optional control point offset for gentle curved waterways/rails */
  curveOffset?: number;
}

export interface BuiltTile {
  uid: string;
  ownerId: string;
  type: IndustryType;
  level: number;
  tileDefId: string;
  flipped: boolean;
  /** Remaining coal cubes, iron cubes, or beer barrels sitting on this tile */
  resources: number;
  /** Link VP when flipped */
  linkVp: number;
  vp: number;
  incomeSteps: number;
  beerToSell: number;
  cost: number;
}

export interface PlacedMerchantSlot {
  slotIndex: number;
  demand: MerchantDemand;
  beerAvailable: boolean;
}

export interface PlacedLink {
  edgeId: string;
  ownerId: string;
  era: Era;
}

export interface PlayerMatStack {
  tileDefId: string;
  level: number;
  remaining: number;
}

export interface PlayerState {
  id: string;
  name: string;
  color: string;
  accentBg: string;
  characterName: string;
  ai: boolean;
  money: number;
  spentThisRound: number;
  incomeSpace: number;
  vp: number;
  hand: CardDef[];
  discard: CardDef[];
  /** Remaining tiles per industry track, ordered lowest level first */
  mat: Record<IndustryType, PlayerMatStack[]>;
  linksRemaining: number;
  loansTaken: number;
}

export interface MarketTrack {
  /** Number of cubes currently in the market */
  cubes: number;
  /** Total market slots (14 for Coal, 10 for Iron) */
  maxCubes: number;
  /** Price pairs: Coal £1..£7 (overflow £8), Iron £1..£5 (overflow £6) */
  overflowPrice: number;
}

export interface EraScoringEntry {
  playerId: string;
  playerName: string;
  color: string;
  linkVp: number;
  industryVp: number;
  totalGained: number;
  vpBefore: number;
  vpAfter: number;
}

export interface BrassCutsceneEvent {
  id: number;
  kind: 'era-scoring' | 'merchant-sale' | 'market-boom';
  title: string;
  subtitle: string;
  era: Era;
  actorId?: string;
  actorName?: string;
  actorColor?: string;
  industryType?: IndustryType;
  industryLevel?: number;
  locationName?: string;
  merchantName?: string;
  vpGained?: number;
  incomeGained?: number;
  moneyGained?: number;
  bonusText?: string;
  scoringEntries?: EraScoringEntry[];
}

export interface LogEntry {
  id: number;
  era: Era;
  round: number;
  actorId?: string;
  text: string;
  tone: 'info' | 'action' | 'market' | 'scoring' | 'era';
}

export interface BrassState {
  seed: number;
  rng: number;
  playerCount: 2 | 3 | 4;
  era: Era;
  round: number;
  maxRoundsPerEra: number;
  phase: 'playing' | 'game-over';
  turnOrder: string[];
  activeTurnIdx: number;
  actionsTakenThisTurn: number;
  actionsAllowedThisTurn: number;
  players: PlayerState[];
  drawDeck: CardDef[];
  wildLocationSupply: number;
  wildIndustrySupply: number;
  /** Built tiles per locationId -> array indexed by slotIndex */
  boardTiles: Record<string, (BuiltTile | null)[]>;
  /** Active merchant tiles per merchant locationId */
  merchants: Record<string, PlacedMerchantSlot[]>;
  /** Placed links keyed by edgeId */
  links: Record<string, PlacedLink>;
  coalMarket: MarketTrack;
  ironMarket: MarketTrack;
  /** Pending free Gloucester Develop bonus choice after a Merchant Sale */
  pendingGloucesterDevelop: {
    playerId: string;
    remaining: number;
  } | null;
  lastCutscene: BrassCutsceneEvent | null;
  lastCanalScoring: EraScoringEntry[] | null;
  lastRailScoring: EraScoringEntry[] | null;
  winnerIds: string[];
  nextUid: number;
  nextLogId: number;
  log: LogEntry[];
}

export interface PlayerSetupConfig {
  id: string;
  name: string;
  ai: boolean;
}

export type BeerSourceChoice =
  | { kind: 'brewery'; locationId: string; slotIndex: number }
  | { kind: 'merchant'; merchantId: string; merchantSlotIndex: number };

export interface SellTileSelection {
  locationId: string;
  slotIndex: number;
  merchantId: string;
  merchantSlotIndex: number;
  beerSources: BeerSourceChoice[];
}

export type BrassAction =
  | {
      type: 'build';
      playerId: string;
      cardId: string;
      locationId: string;
      slotIndex: number;
      industryType: IndustryType;
      /** Optional explicit coal source overrides (closest connected mines or market) */
      useMarketCoal?: boolean;
      /** Preferred equidistant connected coal mine(s) to consume from first */
      coalSources?: Array<{ locationId: string; slotIndex: number }>;
      /** Preferred iron works to consume from first (any on board) */
      ironSources?: Array<{ locationId: string; slotIndex: number }>;
    }
  | {
      type: 'network';
      playerId: string;
      cardId: string;
      edgeIds: string[];
      /** Required when building 2 rails in Rail Era */
      beerSource?: { locationId: string; slotIndex: number };
    }
  | {
      type: 'develop';
      playerId: string;
      cardId: string;
      industries: IndustryType[];
    }
  | {
      type: 'sell';
      playerId: string;
      cardId: string;
      sales: SellTileSelection[];
    }
  | {
      type: 'loan';
      playerId: string;
      cardId: string;
    }
  | {
      type: 'scout';
      playerId: string;
      cardIds: [string, string, string];
    }
  | {
      type: 'pass';
      playerId: string;
      cardId: string;
    }
  | {
      type: 'resolve-gloucester-develop';
      playerId: string;
      industryType: IndustryType | null;
    };
