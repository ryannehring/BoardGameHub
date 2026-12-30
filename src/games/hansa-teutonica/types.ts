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
  /** The gold coin: a point at once for whoever opens this office. */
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
  /** Stays the same wherever the piece goes, so that everybody can see it travel. */
  id?: string;
}

export type OfficeOccupant = PlacedPiece;

export interface AnnexOffice extends PlacedPiece {
  markerId: string;
}

export interface CoellenSlotState {
  index: number;
  privilege: PrivilegeColor;
  vp: number;
  occupantPlayerId: string | null;
  pieceId?: string;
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
  /** The computer plays for this person until they are back. */
  standIn?: boolean;
  vp: number;
  desk: PlayerDeskState;
  /** Pieces that are ready to be placed. */
  supplyTraders: number;
  supplyMerchants: number;
  /** Pieces that come back with Income, or for free when somebody pushes this player out. */
  stockTraders: number;
  stockMerchants: number;
  /** All of them bring points at the end, used or not. */
  bonusMarkers: BonusMarker[];
}

export type PendingPrompt =
  | {
      kind: 'displace-relocate';
      displacedPlayerId: string;
      displacerPlayerId: string;
      originRouteId: string;
      originSlotIndex?: number;
      /** The pushed piece first, then the free ones. */
      remainingPieces: PieceType[];
      remainingIds?: string[];
      /** How many of the free ones came from the player's own supply, because the stock was empty. They are the last. */
      fromSupply?: number;
      /** False as soon as the pushed piece itself has its place: only free ones are left. */
      pushedWaits?: boolean;
      /** The closest roads with a free house. */
      allowedRouteIds: string[];
    }
  | {
      kind: 'claim-route-reward';
      playerId: string;
      routeId: string;
      routePieces: PieceType[];
      routePieceIds?: string[];
      claimedBonusMarker: BonusMarker | null;
      /** Who ruled the two cities and got a point for it. */
      rulers?: { playerId: string; cityId: string }[];
    }
  | {
      kind: 'place-replacement-bonus';
      playerId: string;
      markersToPlace: BonusMarker[];
    };

/** What a claimed road has brought. */
export type ClaimReward =
  | { kind: 'office' | 'extra-office'; cityId: string; pieceType: PieceType; coin?: number; full?: boolean; rulesNow?: boolean }
  | { kind: 'upgrade'; cityId: string; track: AbilityTrack; level: number }
  | { kind: 'coellen'; vp: number; pieceType: PieceType }
  | { kind: 'none' };

/** Something the whole table looks at for a moment. */
export interface HansaCutsceneEvent {
  id: number;
  kind: 'route-claimed' | 'displaced' | 'east-west' | 'coellen' | 'game-over';
  actorPlayerId: string;
  targetPlayerId?: string;
  routeId?: string;
  cityId?: string;
  vpDelta?: number;
  /** The newest line of the log at that moment. */
  logId?: number;
  reward?: ClaimReward;
  marker?: BonusMarkerKind;
  rulers?: { playerId: string; cityId: string }[];
  /** For somebody who was pushed off a road. */
  pushed?: PieceType;
  free?: number;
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
  /** Missing in matches that ended before offices were counted instead of cities. */
  largestNetworkOffices?: number;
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
  /** The name of the player at that time. `text` goes on after it. In older matches the name is a part of the text. */
  who?: string;
  /** Somebody else in the text: {them} and {their} stand for this player. */
  targetId?: string;
  /** The computer did it for somebody who was away. */
  by?: 'computer';
  /** Whose turn it was, if they played it themselves. Somebody who is pushed out acts in the turn of another player. */
  turnOf?: string;
  text: string;
}

/** Why a match ends. The claim that causes it is still finished. */
export type EndKind = 'points' | 'markers' | 'cities';

export interface HansaState {
  seed: number;
  rngState: number;
  playerCount: 3 | 4 | 5;
  mapVariant: MapVariant;
  phase: 'playing' | 'game-over';
  /** For people who read it in the log; `endKind` is what the screens use. */
  endReason: string | null;
  endKind?: EndKind;
  /** The end is certain, but the claim that is going on is finished first. */
  endAfterClaim?: EndKind;
  turnNumber: number;
  activePlayerIndex: number;
  actionsRemaining: number;
  actionsMaxThisTurn: number;
  /** Markers taken in this turn: for each one, a new one is placed at its end. */
  pendingBonusReplacements: number;
  players: HansaPlayer[];
  cityOffices: Record<string, Array<OfficeOccupant | null>>;
  /** Extra offices, left of the printed ones. Each new one goes to the left of the others. */
  cityAnnexes: Record<string, AnnexOffice[]>;
  routeSpaces: Record<string, Array<PlacedPiece | null>>;
  routeBonusMarkers: Record<string, BonusMarker | null>;
  bonusStack: BonusMarker[];
  coellenSlots: CoellenSlotState[];
  /** Who has linked Arnheim and Stendal, the first one first. */
  eastWestWinners: string[];
  completedCitiesCount: number;
  completedCityIds: string[];
  pendingPrompt: PendingPrompt | null;
  lastCutscene: HansaCutsceneEvent | null;
  cutsceneCounter: number;
  logCounter: number;
  pieceCounter?: number;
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
      /** Somebody who was pushed out does not want the free pieces that are left. */
      type: 'decline-free-pieces';
      playerId: string;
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
        /** With a marker "Extra office" of the player's own. */
        | { kind: 'extra-office'; cityId: string }
        | { kind: 'upgrade'; track: AbilityTrack; cityId: string }
        | { kind: 'coellen'; coellenIndex: number }
        | { kind: 'none' };
    }
  | {
      type: 'use-bonus-marker';
      playerId: string;
      markerId: string;
      cityId?: string;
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
    }
  /** The computer plays for somebody who is away, until they are back. */
  | { type: 'stand-in'; playerId: string; on: boolean }
  /** Somebody who came late plays for a computer player from now on. */
  | { type: 'take-over'; playerId: string; name: string };

export interface HansaSeatConfig {
  name: string;
  ai: boolean;
  colorId: PlayerColorId;
}
