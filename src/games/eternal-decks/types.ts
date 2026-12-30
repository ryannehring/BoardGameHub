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
  | 'labyrinth'
  | 'lake'
  | 'swamp'
  | 'castle'
  | 'fog'
  | 'lost-forest'
  | 'festival';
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
  | 'kraken'
  | 'fairy'
  | 'vampire'
  | 'mummy'
  | 'pegasus'
  | 'barong'
  | 'jinn'
  | 'kyubi'
  | 'yeti'
  | 'cyclops'
  | 'kappa'
  | 'golem';
/** Eternal families, as printed in the corner of each Eternal card. */
export type Family = 'A' | 'B' | 'C' | 'D' | 'E';
export type StageId = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
/** 'advanced' is the A+ to E+ version of a stage. Stage F only has 'standard'. */
export type ModeId = 'beginner' | 'standard' | 'expert' | 'pro' | 'advanced';
export type RecipeId =
  | 'any2'
  | 'any3'
  | 'same-color'
  | 'diff-color'
  | 'one-or-nine'
  | 'pair'
  | 'triple'
  | 'one-five-nine'
  /** Stage B only: a 4, or any two cards, for the Eternal on the Stage B card. */
  | 'ghost';
export type StarId =
  | 'jewels-3'
  | 'jewels-6'
  | 'nine'
  | 'one-five-nine'
  | 'bottom-lap'
  | 'abilities'
  | 'river';
/** Stage F: the seven sets that can be claimed from a full River. */
export type RiverRecipeId = 'rbgy-any' | 'rbgy-purple' | 'skull-rb' | 'skull-gy' | 'key' | 'star' | 'disc';
export type KeyBonusId = 'rare' | 'hearts' | 'camp' | 'river-rare';
export type SkullSuit = Color | 'white';
export type GkCard =
  | { kind: 'skull'; suit: Color }
  | { kind: 'jewel'; recipe: 'pair' | 'triple' }
  | { kind: 'shuffle' }
  | { kind: 'nothing' };
export type TaskId =
  | 'start'
  | 'play-6'
  | 'play-7'
  | 'play-8'
  | 'play-9'
  | 'star'
  | 'jewel'
  | 'column'
  | 'rares'
  | 'hold-rare'
  | 'late-jewel';
export type Signal = RowId | 'river' | null;
export type Face = 'a' | 'b';

export type Card =
  | { id: string; kind: 'number'; suit: Suit; n: number; from?: EternalId }
  | { id: string; kind: 'rare'; idNum: number }
  | { id: string; kind: 'ability'; eternal: EternalId }
  | { id: string; kind: 'skull'; suit: SkullSuit }
  /** Stage F cards that act from the hand. */
  | { id: string; kind: 'special'; power: 'hearts' | 'jewel-3' | 'shuffle' };

export interface PlacedCard {
  kind: 'card';
  card: Card;
  left: Color | null;
  right: Color | null;
  wild: boolean;
  /** Skull Cards covered by this card, lowest first. */
  under?: Card[];
}

export interface PlacedMark {
  kind: 'mark';
  /** Missing in matches from before the cards traveled. */
  id?: string;
}

export type Placed = PlacedCard | PlacedMark;

export interface RowState {
  rule: FieldRule;
  cards: Placed[];
  lap: number;
  closed: boolean;
  /** Field Card in force when no Camp Bonus covers it. */
  base?: FieldRule;
  /** Face-down Field Cards under the current one, next first. */
  stack?: FieldRule[];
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
  /** Pegasus or Festival: one more card this turn. */
  | { kind: 'second'; forced: boolean }
  | { kind: 'place'; row: RowId; eternal: EternalId }
  | { kind: 'purple-star'; options: number[] }
  | { kind: 'river-bonus'; options: (number | 'rare')[] }
  | { kind: 'kappa'; options: (number | 'rare')[] }
  | { kind: 'medusa'; options: (number | 'rare')[] }
  | { kind: 'kraken'; count: number }
  | { kind: 'mummy'; left: number }
  | { kind: 'river-recipe'; options: RiverRecipeId[] }
  | { kind: 'key-bonus'; options: KeyBonusId[] }
  | { kind: 'gk-card'; options: number[]; dragon: boolean }
  | { kind: 'gk-disc'; options: Color[] }
  | { kind: 'gk-jewel' }
  | { kind: 'task'; seat: number; options: TaskId[] }
  | null;

/** Steps still to resolve before the turn passes on. */
export type Todo =
  | { t: 'second' }
  | { t: 'rows' }
  | { t: 'river' }
  | { t: 'clear-river' }
  | { t: 'end' }
  | { t: 'gk' }
  | { t: 'begin' }
  | { t: 'star-bonus' }
  | { t: 'dragon' }
  | { t: 'key-bonus' };

export interface GameEvent {
  id: number;
  /** 'river' is a set claimed from the River (Stage F), 'flood' a full River that washes away. */
  kind: 'wake' | 'jewel' | 'star' | 'key' | 'gk' | 'attack' | 'puzzle' | 'task' | 'dragon' | 'hands' | 'river' | 'flood';
  title: string;
  text: string;
  seat: number | null;
  eternal?: EternalId;
  star?: StarId;
  gk?: GkCard;
  row?: RowId | null;
  puzzle?: number;
  task?: TaskId;
  hands?: { name: string; cards: Card[] }[];
  /** 'flood': the cards that wash away, the bonus unless there is a choice, and how many bonus cards are left. */
  cards?: Card[];
  bonus?: number | 'rare';
  left?: number;
}

/** One line of what happened. */
export interface LogLine {
  id: number;
  /** The turn in which it happened. */
  turn: number;
  /** Whose step it was; null for the table itself. */
  seat: number | null;
  text: string;
  /** The same, said to the player who did it. */
  you?: string;
  /** Somebody else it happened to, and what only they are told. */
  to?: { seat: number; text: string };
  /** The computer did it for somebody who is away. */
  standIn?: boolean;
}

/** The newest cards on the table: whose they are, and where they went. */
export interface LastMove {
  seat: number | null;
  at: RowId | 'river';
  ids: string[];
}

/** How a match ended. 'stuck' is somebody who has cards but can do nothing with them. */
export interface End {
  kind: 'stars' | 'keys' | 'colors' | 'empty' | 'stuck' | 'river' | 'game-over-card' | 'festival' | 'star-too-early' | 'color-missing';
  seat?: number;
}

export interface PlayerState {
  id: number;
  name: string;
  ai: boolean;
  /** The computer plays for this person until they are back. */
  standIn?: boolean;
  color: Color;
  hand: Card[];
  deck: Card[];
  discs: [Signal, Signal];
  /** Two-player second color. */
  second?: Color;
  /** Stage E tasks still to do. */
  tasks?: TaskId[];
  /** Stage E, 3 seats: the one extra task has been drawn. */
  drewTask?: boolean;
  /** Stage F: this player's own Revival Area. */
  personal?: Revival[];
  /** Stage F: Eternals moved to the own Revival Area so far. */
  moved?: number;
  /** Solo: draw discs left. */
  draws?: number;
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
  /** Newest first. Matches from before the lines had a seat hold plain texts. */
  log: (string | LogLine)[];
  outcome: 'win' | 'loss' | null;
  reason: string;
  /** When true, awakened piles stay in listed order. */
  ordered: boolean;
  /** 2 = printed rules (rows of 4, 5, 6 and 7). Missing on games saved before the stages were added. */
  rules?: 2;
  stage?: StageId;
  mode?: ModeId;
  solo?: boolean;
  todo?: Todo[];
  events?: GameEvent[];
  eventSeq?: number;
  logSeq?: number;
  /** Turns that are over. */
  turn?: number;
  last?: LastMove;
  end?: End;
  keys?: number;
  /** Pro mode: purple cards in the River Bonus Area. */
  purplePile?: number[];
  /** Stage B and C: Purple Star Cards not taken yet. */
  purpleStars?: number[];
  /** Stage D: White Skull Cards not taken yet. */
  whiteSkulls?: number;
  /** Prepared decks of the E Eternals. */
  randomDecks?: Partial<Record<EternalId, Card[]>>;
  /** Stage B: Eternal on the Stage B card. */
  ghost?: Revival | null;
  /** Stage C: puzzle index per level for the left and right stack. */
  puzzles?: [number[], number[]];
  /** Stage D and B+. */
  gkDeck?: GkCard[];
  gkTurns?: number;
  hp?: number;
  /** Stage E. */
  keySteps?: Record<string, number>;
  taskDeck?: TaskId[];
  tasksDone?: { task: TaskId; seat: number }[];
  /** Stage E: 2nd or 4th Star gained this turn, so a drawn Rare still counts. */
  rareCheck?: boolean;
  /** Stage F. */
  riverRecipes?: RiverRecipeId[];
  discSpots?: Partial<Record<Color, number | 'gk'>>;
  gkHand?: GkCard[];
  keyBonuses?: KeyBonusId[];
  keySources?: string[];
  dragon?: boolean;
  /** Stage F: Random Deck and E Eternals under the Dragon Egg. */
  egg?: { eternals: EternalId[]; fields: FieldRule[] } | null;
}

export type Action =
  | { type: 'field'; cardId: string; row: RowId; face?: Face; index?: number }
  | { type: 'river'; cardId: string }
  | { type: 'ability'; cardId: string }
  | { type: 'swap'; row: RowId; index: number }
  | { type: 'jewel'; recipe: RecipeId; cardIds: string[]; target: number }
  | { type: 'witch'; recipe: RecipeId; target: number }
  | { type: 'give'; cardId: string; to: number }
  | { type: 'revive'; eternal: EternalId }
  | { type: 'camp'; row: RowId }
  | { type: 'disc'; slot: 0 | 1; at: Signal }
  | { type: 'pass' }
  | { type: 'place'; own: boolean }
  | { type: 'pick'; value: number | string }
  | { type: 'take'; cardIds: string[] }
  | { type: 'river-recipe'; recipe: RiverRecipeId | null; target?: number }
  | { type: 'target'; target: number }
  | { type: 'solo-draw'; seat: number }
  /** The computer plays for somebody who is away, or stops doing so. */
  | { type: 'stand-in'; seat: number; on: boolean }
  /** Somebody who came late sits down for a computer player. */
  | { type: 'take-over'; seat: number; name: string };

export interface CreateOptions {
  players: { name: string; ai: boolean }[];
  seed?: number;
  preset?: StagePresetId;
  /** Keep deck order fixed so tests can play a known hand. */
  ordered?: boolean;
  /** Official stage setup. Without it the preset layouts are used. */
  stage?: StageId;
  mode?: ModeId;
  /** One player with three Golems. */
  solo?: boolean;
  /** Two players: swap which second color each player takes. */
  swapSecond?: boolean;
}
