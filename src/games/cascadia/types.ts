export type Habitat = 'mountain' | 'forest' | 'prairie' | 'wetland' | 'river';
export type Animal = 'bear' | 'elk' | 'salmon' | 'hawk' | 'fox';
export type ScoringVariant = 'A' | 'B' | 'C' | 'D' | 'family' | 'intermediate';

export interface AxialCoord {
  q: number;
  r: number;
}

/** 6 edges clockwise from NE (0=NE, 1=E, 2=SE, 3=SW, 4=W, 5=NW) */
export type HexEdges = [Habitat, Habitat, Habitat, Habitat, Habitat, Habitat];

export interface HabitatTileDef {
  id: number;
  edges: HexEdges;
  animals: Animal[];
  keystone: boolean;
  count: number;
  image: string;
}

export interface StarterHexDef {
  q: number;
  r: number;
  edges: HexEdges;
  animals: Animal[];
  keystone: boolean;
}

export interface StarterTileDef {
  id: number;
  image: string;
  hexes: [StarterHexDef, StarterHexDef, StarterHexDef];
}

export interface ScoringCardDef {
  animal: Animal;
  variant: ScoringVariant;
  /** What this animal wants, in a sentence. */
  wish: string;
  /** What that is worth: "2 pairs", 11. */
  points: readonly (readonly [string, number])[];
  image: string;
}

export interface PlacedTile {
  key: string;
  q: number;
  r: number;
  /** Either a habitat tile def id (0..74) or negative starter marker (-100 - starterId*10 - hexIdx) */
  tileDefId: number;
  /** True for one of the 3 starter hexes */
  isStarter: boolean;
  starterId?: number;
  starterHexIdx?: number;
  /** Clockwise rotation steps (0..5), each 60 degrees */
  rotation: number;
  /** Effective edges in world space after rotation */
  edges: HexEdges;
  animals: Animal[];
  keystone: boolean;
  image: string;
  /** Placed wildlife token, if any */
  token: Animal | null;
  /** How many animals had a home in this land before it. */
  tokenNo?: number;
}

export interface MarketPair {
  tileDefId: number | null;
  token: Animal | null;
  /** Counts up with every animal from the bag, so that a new salmon is not taken for the old one. */
  tokenNo?: number;
}

export interface CascadiaPlayer {
  id: string;
  name: string;
  color: string;
  isAi: boolean;
  /** The computer plays for a person who is away. */
  standIn?: boolean;
  aiDifficulty: 'casual' | 'sharp';
  starterId: number;
  natureTokens: number;
  /** Keyed by `${q},${r}` */
  board: Record<string, PlacedTile>;
  /** Last placed tile key for highlight */
  lastTileKey: string | null;
  lastTokenKey: string | null;
  /** Pinecones spent during this player's current draft step (copied to lastPineconeSpent on place-tile). */
  turnPineconeSpent?: number;
  /** Pinecones spent on this player's last completed/laid turn, so lastTurnChanges includes their -1 cost. */
  lastPineconeSpent?: number;
}

export interface CascadiaScoringConfig {
  mode: 'starterA' | 'randomABCD' | 'family' | 'intermediate' | 'custom';
  cards: Record<Animal, ScoringVariant>;
}

export interface CorridorBreakdown {
  habitat: Habitat;
  size: number;
  majorityBonus: number;
}

/** Everything that is worth points before the end. */
export type PointKind = Animal | Habitat | 'pinecone';
export type Points = Record<PointKind, number>;

export interface PlayerScoreBreakdown {
  playerId: string;
  name: string;
  animals: Record<Animal, number>;
  animalTotal: number;
  habitats: Record<Habitat, CorridorBreakdown>;
  habitatBaseTotal: number;
  habitatBonusTotal: number;
  natureTokens: number;
  total: number;
}

export type TurnSubStep = 'draft' | 'place-tile' | 'place-token';

export interface CascadiaLogEntry {
  id: number;
  turn: number;
  playerId: string;
  playerName: string;
  text: string;
  /** Not a move of this person: the computer made it for them, or somebody has left, come back or taken over. */
  by?: 'computer' | 'seat';
}

export interface CascadiaEvent {
  id: number;
  /** Four of a kind were swapped, or somebody got a pinecone. */
  kind: 'overpopulation' | 'keystone';
  animal: Animal;
  playerId?: string;
}

export interface CascadiaState {
  seed: number;
  nextLogId: number;
  nextEventId: number;
  /** The highest `tokenNo` so far. */
  tokensDrawn?: number;
  scoringConfig: CascadiaScoringConfig;
  players: CascadiaPlayer[];
  activePlayerIndex: number;
  /** Round 1..20 (each player takes exactly 20 turns) */
  round: number;
  totalRounds: number;
  turnStep: TurnSubStep;
  /** Tile bag (tileDefIds) */
  tileBag: number[];
  /** Wildlife token bag */
  tokenBag: Animal[];
  /** 4 market slots */
  market: MarketPair[];
  /** Whether the active player already used the optional 3-of-a-kind wipe this turn */
  usedOptionalWipeThisTurn: boolean;
  /** Whether the active player spent a Nature Token to decouple tile/token selection this turn */
  natureDecoupleActive: boolean;
  /** Selected market tile & token during current turn */
  draftedTileDefId: number | null;
  draftedToken: Animal | null;
  draftedTileSlot: number | null;
  draftedTokenSlot: number | null;
  /** Phase */
  phase: 'playing' | 'finished';
  scores: PlayerScoreBreakdown[] | null;
  winners: string[];
  log: CascadiaLogEntry[];
  lastEvent: CascadiaEvent | null;
}

export type CascadiaAction =
  | { type: 'wipe-overpopulation' }
  | { type: 'use-nature-wipe'; slots: number[] }
  | { type: 'use-nature-decouple' }
  | { type: 'cancel-nature-decouple' }
  | { type: 'draft-pair'; tileSlot: number; tokenSlot: number }
  /** Puts the pair back, as long as the tile is still in the hand. */
  | { type: 'undo-draft' }
  | { type: 'place-tile'; q: number; r: number; rotation: number }
  | { type: 'place-token'; q: number; r: number }
  | { type: 'discard-token' }
  | { type: 'stand-in'; playerId: string; on: boolean }
  /** A friend who came late goes on for a computer player. */
  | { type: 'take-over'; playerId: string; name: string };

export interface CascadiaSeatConfig {
  id: string;
  name: string;
  color: string;
  isAi: boolean;
  aiDifficulty: 'casual' | 'sharp';
}
