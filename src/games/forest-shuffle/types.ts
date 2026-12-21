export type TreeSymbol =
  | 'Beech'
  | 'Birch'
  | 'Douglas Fir'
  | 'Horse Chestnut'
  | 'Linden'
  | 'Oak'
  | 'Silver Fir'
  | 'Sycamore'
  | 'European Larch'
  | 'Stone Pine'
  | 'Other';

export type DwellerTag =
  | 'Tree'
  | 'Shrub'
  | 'Bat'
  | 'Deer'
  | 'Hoof'
  | 'Paw'
  | 'Bird'
  | 'Insect'
  | 'Butterfly'
  | 'Amphibian'
  | 'Plant'
  | 'Mushroom'
  | 'Alps'
  | 'Woodland';

export type CardSlot = 'top' | 'bottom' | 'left' | 'right';
export type ForestCardKind = 'tree' | 'shrub' | 'topBottom' | 'leftRight' | 'winter' | 'cave';
export type ForestExpansion = 'base' | 'alpine' | 'woodland';

export interface HalfDef {
  name: string;
  symbol: TreeSymbol;
  cost: number;
  tags: DwellerTag[];
  effect?: string | null;
  bonus?: string | null;
  scoreText: string;
}

export interface ForestCardDef {
  id: string;
  code: string;
  expansion: ForestExpansion;
  kind: ForestCardKind;
  count: number;
  image: string;
  /** For tree / shrub / winter / cave */
  name?: string;
  symbol?: TreeSymbol;
  cost?: number;
  tags?: DwellerTag[];
  effect?: string | null;
  bonus?: string | null;
  scoreText?: string;
  /** For topBottom cards */
  top?: HalfDef;
  bottom?: HalfDef;
  /** For leftRight cards */
  left?: HalfDef;
  right?: HalfDef;
}

export interface CaveDef {
  id: string;
  name: string;
  image: string;
  effectText: string;
  scoreText: string;
  kind: 'standard' | 'collectors' | 'lonely' | 'smugglers' | 'supply' | 'bat';
}

export interface AttachedCard {
  uid: string;
  defId: string;
  side: CardSlot;
  name: string;
  symbol: TreeSymbol;
  tags: DwellerTag[];
}

export interface PlantedTree {
  uid: string;
  /** Card def id, or 'sapling' if played face-down */
  defId: string;
  isSapling: boolean;
  isShrub: boolean;
  name: string;
  symbol: TreeSymbol | null;
  tags: DwellerTag[];
  top: AttachedCard[];
  bottom: AttachedCard[];
  left: AttachedCard[];
  right: AttachedCard[];
}

export interface ForestPlayer {
  id: string;
  name: string;
  color: string;
  isAi: boolean;
  aiDifficulty: 'casual' | 'sharp';
  caveId: string;
  /** Card def IDs tucked face-down into cave */
  caveCards: string[];
  /** Card def IDs in hand */
  hand: string[];
  /** Planted trees & shrubs */
  forest: PlantedTree[];
}

export type PendingForestEffect =
  | { kind: 'tuck-hand-to-cave'; remaining: number; reason: string; drawPerTuck?: boolean }
  | { kind: 'take-clearing-to-hand'; filter?: 'tag' | 'any'; tag?: DwellerTag; remaining: number; reason: string }
  | { kind: 'take-clearing-to-cave'; remaining: number; reason: string }
  | { kind: 'free-play'; filterTag?: DwellerTag; filterKind?: 'tree' | 'sapling' | 'dweller' | 'any'; remaining: number; reason: string }
  | { kind: 'play-saplings'; reason: string }
  /** Mole: keep playing cards by paying their printed cost until Done. */
  | { kind: 'mole-play'; reason: string };

export interface ForestLogEntry {
  id: number;
  turn: number;
  playerId: string;
  playerName: string;
  text: string;
}

export interface ForestEvent {
  id: number;
  kind: 'winter' | 'clearing-flush' | 'game-over';
  title: string;
  summary: string;
  image?: string;
}

export interface ForestScoreBreakdown {
  playerId: string;
  name: string;
  trees: number;
  top: number;
  bottom: number;
  left: number;
  right: number;
  cave: number;
  total: number;
}

export interface ForestShuffleState {
  seed: number;
  nextUid: number;
  nextLogId: number;
  nextEventId: number;
  expansions: {
    alpine: boolean;
    woodland: boolean;
    collectorsCaves: boolean;
  };
  players: ForestPlayer[];
  activePlayerIndex: number;
  turn: number;
  /** Deck of card def IDs (popped from end) */
  deck: string[];
  /** Face-up cards in the Clearing (max 9 kept at end of turn; >=10 flushes) */
  clearing: string[];
  /** Cards removed from game (e.g. Clearing flush, Wild Boar female) */
  removed: string[];
  winterCount: number;
  winterImages: string[];
  /** Actions remaining in current turn (draw action counts up to 2 draws) */
  drawsThisTurn: number;
  /** Extra turns granted by effects (e.g. Tawny Owl / Eurasian Jay / Steinbock / etc.) */
  extraTurns: number;
  /** Explicit pending effects queue for active player */
  pending: PendingForestEffect[];
  phase: 'playing' | 'finished';
  scores: ForestScoreBreakdown[] | null;
  winners: string[];
  log: ForestLogEntry[];
  lastEvent: ForestEvent | null;
}

export type ForestAction =
  | { type: 'draw-deck' }
  | { type: 'draw-clearing'; index: number }
  | { type: 'end-draw-turn' }
  | { type: 'play-sapling'; handIndex: number }
  | { type: 'play-tree'; handIndex: number; paymentIndices: number[] }
  | { type: 'play-dweller'; handIndex: number; side: CardSlot; targetTreeUid: string; paymentIndices: number[] }
  | { type: 'resolve-tuck-cave'; handIndex: number }
  | { type: 'resolve-take-clearing'; clearingIndex: number }
  | { type: 'resolve-free-play'; handIndex: number; targetTreeUid?: string; side?: CardSlot }
  | { type: 'resolve-play-sapling'; handIndex: number }
  | { type: 'skip-pending' };

export interface ForestSeatConfig {
  id: string;
  name: string;
  color: string;
  isAi: boolean;
  aiDifficulty: 'casual' | 'sharp';
}
