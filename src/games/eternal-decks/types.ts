export type Color = 'red' | 'blue' | 'green' | 'yellow' | 'purple';
export type Dual = 'red-green' | 'blue-yellow';
export type Suit = Color | Dual;
export type RowId = 'top' | 'mid' | 'bot';
export type FieldRule =
  | 'mountain'
  | 'cave'
  | 'camp'
  | 'valley'
  | 'riverbank'
  | 'forest'
  | 'desert'
  | 'grassland'
  | 'labyrinth';
export type StagePresetId = 'beginner' | 'valleys' | 'wilds' | 'labyrinth';
export type EternalId =
  | 'phoenix'
  | 'mermaid'
  | 'king'
  | 'ghost'
  | 'skeleton'
  | 'witch'
  | 'medusa'
  | 'minotaur'
  | 'kraken';
export type RecipeId =
  | 'any2'
  | 'any3'
  | 'same-color'
  | 'diff-color'
  | 'one-or-nine'
  | 'pair'
  | 'triple'
  | 'one-five-nine';
export type StarId = 'jewels-3' | 'jewels-6' | 'nine' | 'one-five-nine' | 'bottom-lap' | 'abilities';
export type Signal = RowId | 'river' | null;
export type Face = 'a' | 'b';

export type Card =
  | { id: string; kind: 'number'; suit: Suit; n: number; from?: EternalId }
  | { id: string; kind: 'rare'; idNum: number }
  | { id: string; kind: 'ability'; eternal: EternalId };

export interface PlacedCard {
  kind: 'card';
  card: Card;
  left: Color | null;
  right: Color | null;
  wild: boolean;
}

export interface PlacedMark {
  kind: 'mark';
}

export type Placed = PlacedCard | PlacedMark;

export interface RowState {
  rule: FieldRule;
  cards: Placed[];
  lap: number;
  closed: boolean;
}

export interface Revival {
  eternal: EternalId;
  jewel: boolean;
}

export type Pending =
  | { kind: 'revive'; row: RowId; options: EternalId[] }
  | { kind: 'camp'; options: RowId[] }
  | { kind: 'swap'; cardId: string }
  | { kind: 'witch' }
  | null;

export interface PlayerState {
  id: number;
  name: string;
  ai: boolean;
  color: Color;
  hand: Card[];
  deck: Card[];
  discs: [Signal, Signal];
}

export interface EternalState {
  seed: number;
  rng: number;
  preset: StagePresetId;
  players: PlayerState[];
  rows: Record<RowId, RowState>;
  sleeping: Record<RowId, EternalId[]>;
  revival: Revival[];
  recipes: RecipeId[];
  river: Card[];
  rarePile: number;
  hearts: number;
  stageCards: number;
  stars: StarId[];
  discard: Card[];
  active: number;
  pending: Pending;
  reveal: boolean;
  nid: number;
  log: string[];
  outcome: 'win' | 'loss' | null;
  reason: string;
  /** When true, awakened piles stay in listed order. */
  ordered: boolean;
}

export type Action =
  | { type: 'field'; cardId: string; row: RowId; face?: Face }
  | { type: 'river'; cardId: string }
  | { type: 'ability'; cardId: string }
  | { type: 'swap'; row: RowId; index: number }
  | { type: 'jewel'; recipe: RecipeId; cardIds: string[]; target: number }
  | { type: 'witch'; recipe: RecipeId; target: number }
  | { type: 'give'; cardId: string; to: number }
  | { type: 'revive'; eternal: EternalId }
  | { type: 'camp'; row: RowId }
  | { type: 'disc'; slot: 0 | 1; at: Signal };

export interface CreateOptions {
  players: { name: string; ai: boolean }[];
  seed?: number;
  preset?: StagePresetId;
  /** Keep deck order fixed so tests can play a known hand. */
  ordered?: boolean;
}
