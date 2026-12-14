export type PlayerColorId = 'red' | 'blue' | 'green' | 'yellow' | 'purple';

export type PieceType = 'trader' | 'merchant';

export type PrivilegeColor = 'white' | 'orange' | 'pink' | 'black';

export type AbilityTrack = 'actions' | 'privilegium' | 'liber' | 'bursa' | 'clavis';

export type MapVariant = 'standard-4-5' | 'tight-3';

export type BonusMarkerKind =
  | 'extra-post'
  | 'exchange-offices'
  | 'move-3'
  | 'develop'
  | 'actions-3'
  | 'actions-4';

export interface BonusMarker {
  id: string;
  kind: BonusMarkerKind;
  gold: boolean;
  used: boolean;
}

export interface OfficeSlotDef {
  slotIndex: number;
  privilege: PrivilegeColor;
  pieceType: PieceType;
  /** Immediate +1 PP printed on the leftmost office of the 4 corner cities (Groningen, Lübeck, Coellen, Halle) */
  firstOfficeVp?: number;
}

export interface CityDef {
  id: string;
  name: string;
  /** SVG board coordinates in 1400×933 viewBox (matching 3:2 parchment board) */
  x: number;
  y: number;
  offices45: OfficeSlotDef[];
  offices3: OfficeSlotDef[];
  upgradeTrack?: AbilityTrack;
  isEastWest?: boolean;
  isCoellen?: boolean;
}

export interface RouteDef {
  id: string;
  from: string;
  to: string;
  spaces: number;
  /** Starting Gold Bonus Marker tavern route */
  tavern?: boolean;
  /** Optional intermediate SVG curve control points [x, y] */
  waypoints?: Array<[number, number]>;
}

export interface PlacedPiece {
  ownerId: string;
  pieceType: PieceType;
}

export interface OfficeOccupant {
  ownerId: string;
  pieceType: PieceType;
}

export interface AnnexOffice {
  ownerId: string;
  pieceType: PieceType;
  markerId: string;
}

export interface CoellenSlotState {
  index: number;
  privilege: PrivilegeColor;
  vp: number;
  occupantPlayerId: string | null;
}

export interface PlayerDeskState {
  /** Number of pieces removed from each track (0 = starting level) */
  actions: number; // 0..5 -> values [2, 3, 3, 4, 4, 5]
  privilegium: number; // 0..3 -> ['white', 'orange', 'pink', 'black']
  liber: number; // 0..3 -> values [2, 3, 4, 5] (removes merchant discs!)
  bursa: number; // 0..3 -> values [3, 5, 7, 99(ALL)]
  clavis: number; // 0..4 -> values [1, 2, 2, 3, 4]
}

export interface HansaPlayer {
  id: string;
  name: string;
  colorId: PlayerColorId;
  colorHex: string;
  ai: boolean;
  vp: number;
  desk: PlayerDeskState;
  /** Personal Supply (ready to place on board) */
  supplyTraders: number;
  supplyMerchants: number;
  /** General Stock (must hire via Bursa Income or get pulled on displacement) */
  stockTraders: number;
  stockMerchants: number;
  /** Collected Bonus Markers (both unused and already used count for end-game triangular scoring!) */
  bonusMarkers: BonusMarker[];
}

export type PendingPrompt =
  | {
      kind: 'displace-relocate';
      displacedPlayerId: string;
      displacerPlayerId: string;
      originRouteId: string;
      remainingPieces: PieceType[];
      /** Routes currently eligible (closest non-full routes adjacent to originRouteId) */
      allowedRouteIds: string[];
    }
  | {
      kind: 'claim-route-reward';
      playerId: string;
      routeId: string;
      routePieces: PieceType[];
      claimedBonusMarker: BonusMarker | null;
    }
  | {
      kind: 'place-replacement-bonus';
      playerId: string;
      markersToPlace: BonusMarker[];
    };

export interface HansaCutsceneEvent {
  id: number;
  kind: 'route-claimed' | 'displaced' | 'east-west' | 'coellen' | 'game-over';
  actorPlayerId: string;
  targetPlayerId?: string;
  title: string;
  subtitle: string;
  vpDelta?: number;
  details: string[];
  cityId?: string;
  routeId?: string;
}

export interface FinalScoreBreakdown {
  playerId: string;
  inGameVp: number;
  maxedTracksVp: number;
  bonusMarkersVp: number;
  coellenVp: number;
  controlledCitiesCount: number;
  controlledCitiesVp: number;
  largestNetworkCities: number;
  clavisMultiplier: number;
  largestNetworkVp: number;
  totalVp: number;
  totalOffices: number;
  bonusMarkerCount: number;
}

export interface HansaLogEntry {
  id: number;
  turn: number;
  playerId?: string;
  text: string;
  tone?: 'info' | 'score' | 'displace' | 'bonus' | 'system';
}

export interface HansaState {
  seed: number;
  rngState: number;
  playerCount: 3 | 4 | 5;
  mapVariant: MapVariant;
  phase: 'playing' | 'game-over';
  endReason: string | null;
  turnNumber: number;
  activePlayerIndex: number;
  actionsRemaining: number;
  actionsMaxThisTurn: number;
  /** Bonus markers claimed this turn that need replacement at end of turn */
  pendingBonusReplacements: number;
  players: HansaPlayer[];
  /** City offices: cityId -> array of OfficeOccupant | null */
  cityOffices: Record<string, Array<OfficeOccupant | null>>;
  /** Extra Trading Post annex offices added via Bonus Marker: cityId -> AnnexOffice[] */
  cityAnnexes: Record<string, AnnexOffice[]>;
  /** Route spaces: routeId -> array of PlacedPiece | null */
  routeSpaces: Record<string, Array<PlacedPiece | null>>;
  /** Bonus Marker currently resting on a route: routeId -> BonusMarker | null */
  routeBonusMarkers: Record<string, BonusMarker | null>;
  /** Remaining face-down Bonus Marker supply stack */
  bonusStack: BonusMarker[];
  /** Coellen 7 / 8 / 9 / 11 special Merchant niches */
  coellenSlots: CoellenSlotState[];
  /** East-West (Arnheim <-> Stendal) awardees in order [7 PP, 4 PP, 2 PP] */
  eastWestWinners: string[];
  /** Completed Cities count (10 triggers endgame) */
  completedCitiesCount: number;
  completedCityIds: string[];
  /** Explicit interactive prompt queue (human or AI resolves) */
  pendingPrompt: PendingPrompt | null;
  /** Structured cutscene trigger (never loose log regex!) */
  lastCutscene: HansaCutsceneEvent | null;
  cutsceneCounter: number;
  logCounter: number;
  log: HansaLogEntry[];
  finalScores: FinalScoreBreakdown[] | null;
  winnerIds: string[];
}

export interface MovePieceStep {
  fromRouteId: string;
  fromSlotIndex: number;
  toRouteId: string;
  toSlotIndex: number;
}

export type HansaAction =
  | {
      type: 'place-tradesman';
      playerId: string;
      routeId: string;
      slotIndex: number;
      pieceType: PieceType;
    }
  | {
      type: 'displace-tradesman';
      playerId: string;
      routeId: string;
      slotIndex: number;
      myPieceType: PieceType;
      /** Extra pieces paid from Supply to Stock (1 for displacing cube, 2 for displacing disc) */
      paymentTraders: number;
      paymentMerchants: number;
    }
  | {
      type: 'resolve-displace-relocate';
      playerId: string;
      routeId: string;
      slotIndex: number;
    }
  | {
      type: 'move-tradesmen';
      playerId: string;
      moves: MovePieceStep[];
    }
  | {
      type: 'income';
      playerId: string;
      traders: number;
      merchants: number;
    }
  | {
      type: 'claim-route';
      playerId: string;
      routeId: string;
    }
  | {
      type: 'resolve-claim-route';
      playerId: string;
      choice:
        | { kind: 'office'; cityId: string }
        | { kind: 'upgrade'; track: AbilityTrack; cityId: string }
        | { kind: 'coellen'; coellenIndex: number }
        | { kind: 'none' };
    }
  | {
      type: 'use-bonus-marker';
      playerId: string;
      markerId: string;
      /** Parameters depending on BonusMarkerKind */
      cityId?: string;
      pieceType?: PieceType;
      swapLeftIndex?: number;
      opponentMoves?: MovePieceStep[];
      upgradeTrack?: AbilityTrack;
    }
  | {
      type: 'resolve-place-bonus';
      playerId: string;
      routeId: string;
    }
  | {
      type: 'end-turn';
      playerId: string;
    };

export interface HansaSeatConfig {
  name: string;
  ai: boolean;
  colorId: PlayerColorId;
}
