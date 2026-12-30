export type ClanId = 'orange' | 'beige' | 'pink' | 'blue';

export type MapId = 'scotland' | 'ireland';

export type TileKind = 'energy' | 'food' | 's1' | 's2' | 's3' | 's4';

export type HexTerrain =
  | 'energy'
  | 'food'
  | 'blank'
  | 'settlement'
  | 'castle'
  | 'cathedral'
  | 'tower';

export type SettlementSize = 'small' | 'medium' | 'large' | 'sprawling';

export type TowerBonusId =
  | 'draw3'
  | 'extra-tile'
  | 'set13'
  | 'private-mission'
  | 'double'
  | 'pts3';

export interface HexDef {
  id: string; // "r,c"
  r: number;
  c: number;
  xPct: number;
  yPct: number;
  terrain: HexTerrain;
  name?: string; // Castle or Cathedral/Tower name
  settlementId?: string;
  port?: boolean; // Scotland +1 Port or Ireland +1 Offshore Farm
  englishBorder?: boolean; // Scotland Mission: The English Border
  coastline?: boolean; // Bordering water/edge
  blocked2P?: boolean; // Yellow-hex blocked space in 2-player games
  tiebreaker?: 1 | 2; // 1 = Edinburgh / Blarney, 2 = Stirling / Hill of Tara
}

export interface SettlementDef {
  id: string;
  size: SettlementSize;
  hexIds: string[];
}

export interface MapDef {
  id: MapId;
  name: string;
  subtitle: string;
  hexRadiusPct: number; // width % of hex for overlay sizing
  hexes: HexDef[];
  neighbors: Record<string, string[]>;
  settlements: SettlementDef[];
}

export interface ScotlandMissionDef {
  id: string;
  title: string;
  points: number;
  description: string;
  copies: number;
}

export interface IrelandMissionDef {
  id: string;
  title: string;
  firstPoints: number;
  laterPoints: number;
  description: string;
}

export interface PlacedTile {
  clan: ClanId;
  owner: number; // seat index, or -1 for neutral 2P blocker
  kind: TileKind | 'blocked';
}

export interface PublicMissionState {
  missionId: string;
  firstWinner: number | null; // seat index
  laterWinners: number[]; // seat indices
  doubledBy: number[]; // seat indices with x2 marker placed
}

export interface PlayerState {
  id: number;
  name: string;
  clan: ClanId;
  ai: boolean;
  /** The computer plays for a person who is away. */
  standIn?: boolean;
  score: number;
  /** Hand of tiles (normally 1; 3 when Draw-3 Tower Bonus triggered!) */
  hand: TileKind[];
  supply: TileKind[];
  /** Face-down reserve tiles on Clan Board (2 in Scotland, 4 in Ireland) */
  clanBoardTiles: TileKind[];
  /** Private missions (from Cathedrals in Scotland, or Private Mission Tower in Ireland) */
  privateMissions: string[];
  /** Cathedrals already visited (Scotland) */
  visitedCathedrals: string[];
  /** Round Towers already visited (Ireland) */
  visitedTowers: string[];
  /** Whether player has already placed their Doubling Marker (Ireland) */
  doublingUsed: boolean;
  /** Whether player already scored the 13-point 3-Tower set (Ireland) */
  scoredSet13: boolean;
}

/** What one tile brought, kept so that every screen can tell it in its own words. */
export interface MoveRecord {
  /** Counts up through the whole match. */
  n: number;
  seat: number;
  hexId: string;
  kind: TileKind;
  /** The extra tile from a round tower. */
  second?: boolean;
  /** Points for the farms that belong together. */
  farm?: number;
  /** One extra point for a port or an offshore farm. */
  port?: boolean;
  /** The settlement this tile filled, the winner first. */
  settlement?: { id: string; shares: { seat: number; houses: number; points: number }[] };
  castles?: { hexId: string; from: number | null }[];
  /** Cathedrals that brought a secret mission. */
  cathedrals?: string[];
  missions?: { id: string; points: number; first: boolean; doubled: boolean }[];
  /** Round towers reached for the first time. `count`: how many of a set. `idle`: a second tile, but only one is allowed. */
  towers?: { hexId: string; points?: number; count?: number; idle?: boolean }[];
  /** The public mission that got the ×2 marker. */
  doubled?: string;
}

export type LogEntry = string | MoveRecord;

export interface FinalScoreBreakdown {
  seat: number;
  duringGame: number;
  incompleteSettlements: number;
  castles: number;
  missions: number;
  total: number;
  missionDetails: { id: string; title: string; points: number; completed: boolean }[];
}

export interface RebirthState {
  mapId: MapId;
  players: PlayerState[];
  activePlayer: number;
  phase: 'place' | 'place-bonus-tile' | 'pick-double-mission' | 'game-over';
  /** Placed tiles by hexId */
  board: Record<string, PlacedTile>;
  /** Current Castle controller by castle hexId -> seat index */
  castleOwners: Record<string, number>;
  /** Cathedrals stacked on each cathedral hexId (Scotland) -> seat indices in order */
  cathedralStacks: Record<string, number[]>;
  /** Assigned Round Tower Bonus Tile per tower hexId (Ireland) */
  towerBonuses: Record<string, TowerBonusId>;
  /** Completed settlement IDs so they only score once */
  scoredSettlements: string[];
  /** Scotland private mission deck */
  scotlandDeck: string[];
  /** Ireland public missions (8 face-up) + remaining deck (4 face-down for Private Mission Tower) */
  publicMissions: PublicMissionState[];
  irelandPrivateDeck: string[];
  /** Whether the active player already used a Place-2nd-Tile tower this turn */
  usedExtraTileThisTurn: boolean;
  /** Pending bonus tile drawn from Clan Board during 'place-bonus-tile' */
  bonusTileInHand: TileKind | null;
  /** Pending Draw-3 flag for end of current turn (Ireland) */
  pendingDraw3: boolean;
  /** Last placed hexId for crisp visual highlight */
  lastPlacedHex: string | null;
  /** Newest first. */
  log: LogEntry[];
  finalScores: FinalScoreBreakdown[];
  winners: number[];
  seed?: number;
  rngSeed: number;
}

export type RebirthAction =
  | { type: 'place-tile'; hexId: string; handIndex?: number }
  | { type: 'pick-double-mission'; missionId: string | null }
  /** Somebody is away, or back. Allowed at any time, also in the middle of a choice. */
  | { type: 'stand-in'; seat: number; on: boolean }
  /** Somebody who comes late goes on for a computer player. */
  | { type: 'take-over'; seat: number; name: string };

export interface CreateRebirthOptions {
  players: { name: string; clan: ClanId; ai: boolean }[];
  mapId?: MapId;
  seed?: number;
}
