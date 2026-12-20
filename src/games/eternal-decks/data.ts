import type {
  Color,
  Dual,
  EternalId,
  Family,
  FieldRule,
  GkCard,
  KeyBonusId,
  ModeId,
  RecipeId,
  RiverRecipeId,
  RowId,
  SkullSuit,
  StageId,
  StagePresetId,
  StarId,
  Suit,
  TaskId,
} from './types';

/**
 * Eternal Decks — Stage A with printed 8-card Eternal decks & official Field Card presets
 * extracted directly from Steam Workshop 3490133543.
 */

export const ED_ASSETS = {
  board: '/assets/eternal-decks/board.webp',
  cover: '/assets/hub/cover-eternal-decks.webp',
  rare: '/assets/eternal-decks/rare.webp',
  tokens: {
    jewel: '/assets/eternal-decks/tokens/jewel.webp',
    heart: '/assets/eternal-decks/tokens/heart.webp',
    star: '/assets/eternal-decks/tokens/star.webp',
    stageA: '/assets/eternal-decks/tokens/stage-a.webp',
    disc: {
      red: '/assets/eternal-decks/tokens/disc-red.webp',
      blue: '/assets/eternal-decks/tokens/disc-blue.webp',
      green: '/assets/eternal-decks/tokens/disc-green.webp',
      yellow: '/assets/eternal-decks/tokens/disc-yellow.webp',
      purple: '/assets/eternal-decks/tokens/disc-purple.webp',
    } as Record<Color, string>,
    key: (color: Color) => `/assets/eternal-decks/tokens/key-${color}.webp`,
  },
  eternal: (id: EternalId) => `/assets/eternal-decks/eternals/${id}.webp`,
  ability: (id: EternalId) => `/assets/eternal-decks/abilities/${id}.webp`,
  field: (rule: FieldRule) => `/assets/eternal-decks/fields/${rule}.webp`,
  card: (suit: Suit, n: number) => `/assets/eternal-decks/cards/${suit}-${n}.webp`,
  skull: (suit: SkullSuit) => `/assets/eternal-decks/cards/skull-${suit}.webp`,
  keyRare: '/assets/eternal-decks/cards/rare-key.webp',
  riverRare: '/assets/eternal-decks/cards/rare-river.webp',
  hearts: '/assets/eternal-decks/abilities/hearts.webp',
  dragon: '/assets/eternal-decks/eternals/dragon.webp',
  dragonEgg: '/assets/eternal-decks/eternals/dragon-egg.webp',
  gatekeeper: '/assets/eternal-decks/gatekeeper/gate-keeper.webp',
  attack: '/assets/eternal-decks/gatekeeper/attack.webp',
  gk: (card: GkCard) =>
    card.kind === 'skull'
      ? `/assets/eternal-decks/cards/skull-${card.suit}.webp`
      : `/assets/eternal-decks/gatekeeper/${
          card.kind === 'jewel' ? (card.recipe === 'pair' ? 'jewel-2' : 'jewel-3') : card.kind
        }.webp`,
  task: (id: TaskId, color: Color) =>
    `/assets/eternal-decks/tasks/${id === 'start' ? `start-${color}` : id}.webp`,
  taskBack: '/assets/eternal-decks/tasks/back.webp',
  stage: (id: StageId) => `/assets/eternal-decks/stages/stage-${id.toLowerCase()}.webp`,
} as const;

export type AbilityKind = 'stage' | 'reveal' | 'heart' | 'jewel' | 'swap' | 'rare-back' | 'draw' | 'take' | 'none';
/** D curses help while they last; E curses strike once on revival. */
export type CursePower = 'two-cards' | 'two-colors' | 'refill-4' | 'two-numbers' | 'yeti' | 'cyclops' | 'kappa' | 'golem';

export interface DeckSpec {
  kind: 'number' | 'rare' | 'ability' | 'skull';
  suit?: Suit;
  n?: number;
}

export interface EternalDef {
  id: EternalId;
  code: string;
  name: string;
  family: Family;
  row: RowId;
  curse: string;
  power?: CursePower;
  ability: AbilityKind;
  abilityDesc: string;
  curseNumbers: number[];
  curseSuits: Suit[];
  curseRare: boolean;
  deck: DeckSpec[];
}

const ability = (): DeckSpec => ({ kind: 'ability' });
const rare = (): DeckSpec => ({ kind: 'rare' });
const skull = (suit: Suit): DeckSpec => ({ kind: 'skull', suit });
const num = (suit: Suit, n: number): DeckSpec => ({ kind: 'number', suit, n });

/** Printed 8-card decks, read from the deck cards and the Eternal cards of Workshop item 3490133543. */
export const ETERNALS: EternalDef[] = [
  {
    id: 'phoenix',
    code: 'A-1',
    name: 'Phoenix',
    family: 'A',
    row: 'top',
    curse: 'Ones (1) cannot be played on the field',
    ability: 'stage',
    abilityDesc: 'Counts as a Stage Card (3 Stage Cards light a Star).',
    curseNumbers: [1],
    curseSuits: [],
    curseRare: false,
    deck: [
      num('green', 3),
      num('red', 6),
      num('yellow', 6),
      num('red', 7),
      num('red', 8),
      num('red', 8),
      num('red', 9),
      ability(),
    ],
  },
  {
    id: 'mermaid',
    code: 'A-2',
    name: 'Mermaid',
    family: 'A',
    row: 'top',
    curse: 'Fours (4) cannot be played on the field',
    ability: 'stage',
    abilityDesc: 'Counts as a Stage Card (3 Stage Cards light a Star).',
    curseNumbers: [4],
    curseSuits: [],
    curseRare: false,
    deck: [
      num('blue', 1),
      num('green', 2),
      num('blue', 5),
      num('red', 5),
      num('blue', 6),
      num('blue', 7),
      num('blue', 7),
      ability(),
    ],
  },
  {
    id: 'king',
    code: 'A-3',
    name: 'King',
    family: 'A',
    row: 'top',
    curse: 'Sixes (6) cannot be played on the field',
    ability: 'stage',
    abilityDesc: 'Counts as a Stage Card (3 Stage Cards light a Star).',
    curseNumbers: [6],
    curseSuits: [],
    curseRare: false,
    deck: [
      num('yellow', 1),
      num('red', 3),
      num('green', 4),
      num('yellow', 5),
      num('yellow', 8),
      num('yellow', 9),
      num('yellow', 9),
      ability(),
    ],
  },
  {
    id: 'ghost',
    code: 'B-1',
    name: 'Ghost',
    family: 'B',
    row: 'mid',
    curse: 'Fives (5) & Sevens (7) stay off the field',
    ability: 'reveal',
    abilityDesc: 'Reveals every player’s hand openly until this turn ends.',
    curseNumbers: [5, 7],
    curseSuits: [],
    curseRare: false,
    deck: [num('green', 2), num('purple', 2), num('purple', 3), num('green', 6), num('green', 8), num('purple', 9), rare(), ability()],
  },
  {
    id: 'skeleton',
    code: 'B-2',
    name: 'Skeleton',
    family: 'B',
    row: 'mid',
    curse: 'Twos (2) & Eights (8) stay off the field',
    ability: 'heart',
    abilityDesc: 'Restores 1 spent Heart.',
    curseNumbers: [2, 8],
    curseSuits: [],
    curseRare: false,
    deck: [
      num('purple', 1),
      num('yellow', 3),
      num('yellow', 4),
      num('purple', 4),
      num('purple', 7),
      num('yellow', 9),
      rare(),
      ability(),
    ],
  },
  {
    id: 'witch',
    code: 'B-3',
    name: 'Witch',
    family: 'B',
    row: 'mid',
    curse: 'Rare cards cannot be played on the field',
    ability: 'jewel',
    abilityDesc: 'Forge any available Jewel for free (except 1-5-9) without discarding cards.',
    curseNumbers: [],
    curseSuits: [],
    curseRare: true,
    deck: [
      num('blue', 2),
      num('purple', 3),
      num('blue', 4),
      num('purple', 5),
      num('purple', 6),
      num('blue', 7),
      num('purple', 8),
      ability(),
    ],
  },
  {
    id: 'medusa',
    code: 'C-1',
    name: 'Medusa',
    family: 'C',
    row: 'bot',
    curse: 'Red & Red/Green stay off the field',
    ability: 'rare-back',
    abilityDesc: 'Returns 1 Rare card from the discard pile back onto the River bonus pile.',
    curseNumbers: [],
    curseSuits: ['red', 'red-green'],
    curseRare: false,
    deck: [num('blue-yellow', 1), num('green', 2), num('blue-yellow', 3), num('blue-yellow', 4), num('blue-yellow', 6), num('blue-yellow', 8), num('green', 8), ability()],
  },
  {
    id: 'minotaur',
    code: 'C-2',
    name: 'Minotaur',
    family: 'C',
    row: 'bot',
    curse: 'Blue & Blue/Yellow stay off the field',
    ability: 'swap',
    abilityDesc: 'Swap with any card on the Field, closed rows too. The Minotaur stays there as a Rare.',
    curseNumbers: [],
    curseSuits: ['blue', 'blue-yellow'],
    curseRare: false,
    deck: [num('red', 1), num('red-green', 2), num('red', 4), num('red-green', 4), num('red-green', 5), num('red', 9), num('red-green', 9), ability()],
  },
  {
    id: 'kraken',
    code: 'C-3',
    name: 'Kraken',
    family: 'C',
    row: 'bot',
    curse: 'Green & Red/Green stay off the field',
    ability: 'take',
    abilityDesc: 'Add any 2 cards from the River to your hand.',
    curseNumbers: [],
    curseSuits: ['green', 'red-green'],
    curseRare: false,
    deck: [num('blue-yellow', 2), num('blue', 4), num('yellow', 5), num('blue-yellow', 5), num('yellow', 7), num('blue-yellow', 7), num('blue-yellow', 9), ability()],
  },
  {
    id: 'fairy',
    code: 'A-4',
    name: 'Fairy',
    family: 'A',
    row: 'top',
    curse: 'Nines (9) cannot be played on the field',
    ability: 'stage',
    abilityDesc: 'Counts as a Stage Card (3 Stage Cards light a Star).',
    curseNumbers: [9],
    curseSuits: [],
    curseRare: false,
    deck: [num('green', 1), num('green', 1), num('blue', 2), num('yellow', 3), num('green', 6), num('green', 7), num('green', 8), ability()],
  },
  {
    id: 'vampire',
    code: 'B-4',
    name: 'Vampire',
    family: 'B',
    row: 'mid',
    curse: 'Purple cards stay off the field',
    ability: 'none',
    abilityDesc: 'No ability card: the deck holds two Rares instead.',
    curseNumbers: [],
    curseSuits: ['purple'],
    curseRare: false,
    deck: [num('red', 1), num('blue', 3), num('green', 3), num('yellow', 3), num('red', 5), num('red', 8), rare(), rare()],
  },
  {
    id: 'mummy',
    code: 'C-4',
    name: 'Mummy',
    family: 'C',
    row: 'bot',
    curse: 'Yellow & Blue/Yellow stay off the field',
    ability: 'draw',
    abilityDesc: 'Draw 3 cards, one at a time, each from any player’s deck.',
    curseNumbers: [],
    curseSuits: ['yellow', 'blue-yellow'],
    curseRare: false,
    deck: [num('red-green', 1), num('blue', 1), num('red-green', 3), num('blue', 5), num('red-green', 6), num('red-green', 7), num('red-green', 8), ability()],
  },
  {
    id: 'pegasus',
    code: 'D-1',
    name: 'Pegasus',
    family: 'D',
    row: 'top',
    curse: 'Helps: you may play one or two cards to the field and river',
    power: 'two-cards',
    ability: 'none',
    abilityDesc: 'No ability card: the deck holds three Skulls.',
    curseNumbers: [],
    curseSuits: [],
    curseRare: false,
    deck: [skull('red'), skull('red'), skull('red'), num('red', 1), num('blue', 3), num('blue', 6), num('green', 6), num('green', 9)],
  },
  {
    id: 'barong',
    code: 'D-2',
    name: 'Barong',
    family: 'D',
    row: 'top',
    curse: 'Helps: two cards of one colour may touch',
    power: 'two-colors',
    ability: 'none',
    abilityDesc: 'No ability card: the deck holds three Skulls.',
    curseNumbers: [],
    curseSuits: [],
    curseRare: false,
    deck: [skull('blue'), skull('blue'), skull('blue'), num('blue', 2), num('green', 2), num('green', 3), num('yellow', 8), num('yellow', 9)],
  },
  {
    id: 'jinn',
    code: 'D-3',
    name: 'Jinn',
    family: 'D',
    row: 'top',
    curse: 'Helps: refill your hand to four cards',
    power: 'refill-4',
    ability: 'none',
    abilityDesc: 'No ability card: the deck holds three Skulls.',
    curseNumbers: [],
    curseSuits: [],
    curseRare: false,
    deck: [skull('green'), skull('green'), skull('green'), num('green', 4), num('red', 4), num('red', 5), num('yellow', 6), num('yellow', 7)],
  },
  {
    id: 'kyubi',
    code: 'D-4',
    name: 'Kyubi',
    family: 'D',
    row: 'top',
    curse: 'Helps: two cards of one number may touch',
    power: 'two-numbers',
    ability: 'none',
    abilityDesc: 'No ability card: the deck holds three Skulls.',
    curseNumbers: [],
    curseSuits: [],
    curseRare: false,
    deck: [skull('yellow'), skull('yellow'), skull('yellow'), num('yellow', 3), num('blue', 3), num('blue', 5), num('red', 6), num('red', 9)],
  },
  {
    id: 'yeti',
    code: 'E-1',
    name: 'Yeti',
    family: 'E',
    row: 'top',
    curse: 'Once: every player discards the top card of their deck',
    power: 'yeti',
    ability: 'none',
    abilityDesc: 'No ability card: the deck is 8 cards from the Random Deck.',
    curseNumbers: [],
    curseSuits: [],
    curseRare: false,
    deck: [],
  },
  {
    id: 'cyclops',
    code: 'E-2',
    name: 'Cyclops',
    family: 'E',
    row: 'top',
    curse: 'Once: two field cards are discarded, right to left from the top row',
    power: 'cyclops',
    ability: 'none',
    abilityDesc: 'No ability card: the deck is 8 cards from the Random Deck.',
    curseNumbers: [],
    curseSuits: [],
    curseRare: false,
    deck: [],
  },
  {
    id: 'kappa',
    code: 'E-3',
    name: 'Kappa',
    family: 'E',
    row: 'top',
    curse: 'Once: one River Bonus card is discarded',
    power: 'kappa',
    ability: 'none',
    abilityDesc: 'No ability card: the deck is 8 cards from the Random Deck.',
    curseNumbers: [],
    curseSuits: [],
    curseRare: false,
    deck: [],
  },
  {
    id: 'golem',
    code: 'E-4',
    name: 'Golem',
    family: 'E',
    row: 'top',
    curse: 'Once: steals the leftmost Jewel in the Revival Area',
    power: 'golem',
    ability: 'none',
    abilityDesc: 'No ability card: the deck is 8 cards from the Random Deck.',
    curseNumbers: [],
    curseSuits: [],
    curseRare: false,
    deck: [],
  },
];

export const ETERNAL_BY_ID: Record<EternalId, EternalDef> = Object.fromEntries(
  ETERNALS.map((eternal) => [eternal.id, eternal])
) as Record<EternalId, EternalDef>;

export const ROW_IDS: RowId[] = ['top', 'mid', 'bot'];

export const FIELD_NAME: Record<FieldRule, string> = {
  mountain: 'Mountain',
  cave: 'Cave',
  camp: 'Camp',
  valley: 'Valley',
  riverbank: 'Riverside',
  forest: 'Forest',
  desert: 'Desert',
  grassland: 'Grassland',
  labyrinth: 'Labyrinth',
  lake: 'Lake',
  swamp: 'Swamp',
  castle: 'Castle',
  fog: 'Fog',
  'lost-forest': 'Lost Forest',
  festival: 'Festival',
};

export const ROW_NAME: Record<RowId, string> = {
  top: 'Mountain',
  mid: 'Cave',
  bot: 'Camp',
};

export const RULE_LINE: Record<FieldRule, string> = {
  mountain: 'Each number must climb (1 → 9)',
  cave: 'Each number must fall (9 → 1)',
  camp: 'Open lane — only touch rules apply',
  valley: 'Even numbers only (2, 4, 6, 8)',
  riverbank: 'Odd numbers only (1, 3, 5, 7, 9)',
  forest: 'Neighbours may not be consecutive numbers',
  desert: 'Each number is 1 higher or 1 lower than the last',
  grassland: 'Only 1, 2, 3, 4, 8, or 9 allowed',
  labyrinth: 'Numbers must mirror: first = last, second = second to last',
  lake: 'Colours in order: red, blue, green, yellow, red… Purple fits any',
  swamp: 'Lake colour order, and only numbers 1 to 5',
  castle: 'Numbers climb, all one colour. Purple fits any',
  fog: 'All the same number. Same colours may not touch',
  'lost-forest': 'All one colour, neighbours at least 3 apart. Purple fits any',
  festival: 'Open lane. Anyone may play 1 or 2 cards per turn',
};

export interface StagePresetDef {
  id: StagePresetId;
  name: string;
  difficulty: string;
  description: string;
  lanes: Record<RowId, FieldRule>;
}

export const STAGE_PRESETS: StagePresetDef[] = [
  {
    id: 'beginner',
    name: 'Stage A · Nature Star (Classic)',
    difficulty: 'Introductory',
    description: 'The iconic introductory layout: climbing Mountain, falling Cave, and open Camp.',
    lanes: { top: 'mountain', mid: 'cave', bot: 'camp' },
  },
  {
    id: 'valleys',
    name: 'Stage A · Twin Valleys',
    difficulty: 'Standard',
    description: 'Evens-only Valley and odds-only Riverside next to an open Camp.',
    lanes: { top: 'valley', mid: 'riverbank', bot: 'camp' },
  },
  {
    id: 'wilds',
    name: 'Stage A · Shifting Wilds',
    difficulty: 'Tactical',
    description: 'Desert steps of 1, a Forest without neighbours in sequence, and Grassland.',
    lanes: { top: 'desert', mid: 'forest', bot: 'grassland' },
  },
  {
    id: 'labyrinth',
    name: 'Stage A · Ancient Labyrinth',
    difficulty: 'Expert',
    description: 'Mountain and Cave with the mirrored Labyrinth as the bottom lane.',
    lanes: { top: 'mountain', mid: 'cave', bot: 'labyrinth' },
  },
];

export function presetById(id: StagePresetId | undefined): StagePresetDef {
  return STAGE_PRESETS.find((p) => p.id === id) ?? STAGE_PRESETS[0]!;
}

export const PLAYER_COLORS: Color[] = ['red', 'blue', 'green', 'yellow'];

export const COLOR_NAME: Record<Color, string> = {
  red: 'Red',
  blue: 'Blue',
  green: 'Green',
  yellow: 'Yellow',
  purple: 'Purple',
};

export const COLOR_HEX: Record<Color, string> = {
  red: '#d4533a',
  blue: '#3c7ea8',
  green: '#3f8f62',
  yellow: '#e0a33a',
  purple: '#8d6bb5',
};

export const DUALS: Dual[] = ['red-green', 'blue-yellow'];

export function suitColors(suit: Suit): [Color, Color] {
  if (suit === 'red-green') return ['red', 'green'];
  if (suit === 'blue-yellow') return ['blue', 'yellow'];
  return [suit, suit];
}

export function suitLabel(suit: Suit): string {
  if (suit === 'red-green') return 'Red / Green';
  if (suit === 'blue-yellow') return 'Blue / Yellow';
  return COLOR_NAME[suit];
}

export interface RecipeDef {
  id: RecipeId;
  name: string;
  shortRule: string;
  count: number;
  star: boolean;
}

export const RECIPES: RecipeDef[] = [
  { id: 'any2', name: 'Any 2 Cards', shortRule: 'Discard any 2', count: 2, star: false },
  { id: 'any3', name: 'Any 3 Cards', shortRule: 'Discard any 3', count: 3, star: false },
  { id: 'same-color', name: 'One Color (×3)', shortRule: '3 matching color', count: 3, star: false },
  { id: 'diff-color', name: 'Three Colors', shortRule: '3 distinct colors', count: 3, star: false },
  { id: 'one-or-nine', name: 'A 1 or 9', shortRule: 'Single 1 or 9', count: 1, star: false },
  { id: 'pair', name: 'A Pair', shortRule: '2 same number', count: 2, star: false },
  { id: 'triple', name: 'Three of a Kind', shortRule: '3 same number', count: 3, star: false },
  { id: 'one-five-nine', name: '1 · 5 · 9 ★', shortRule: '1, 5 & 9 (+1 Star!)', count: 3, star: true },
];

/** Stage B: the only way to seal the Eternal on the Stage B card. */
export const GHOST_RECIPE: RecipeDef = {
  id: 'ghost',
  name: 'A 4 or any 2',
  shortRule: 'One 4, or any 2 cards',
  count: 2,
  star: false,
};

export function recipeById(id: RecipeId): RecipeDef {
  if (id === 'ghost') return GHOST_RECIPE;
  const found = RECIPES.find((recipe) => recipe.id === id);
  if (!found) throw new Error('Unknown jewel.');
  return found;
}

export function recipesForSeatCount(count: number): RecipeId[] {
  const ids = RECIPES.map((recipe) => recipe.id);
  if (count === 3) return ids.filter((id) => id !== 'any2' && id !== 'any3');
  return ids;
}

export const STAR_LABEL: Record<StarId, string> = {
  'jewels-3': 'Seal first 3 Eternals with Jewels',
  'jewels-6': 'Seal next 3 Eternals with Jewels',
  nine: 'Have 9 Eternals in the Revival Area',
  'one-five-nine': 'Forge the 1 · 5 · 9 Jewel',
  'bottom-lap': 'Complete 4th lap of bottom lane',
  abilities: 'Play all 3 A Eternal ability cards',
  river: 'River set: two green 3s and three 8s',
};

export const STAR_ORDER: StarId[] = ['jewels-3', 'jewels-6', 'nine', 'one-five-nine', 'bottom-lap', 'abilities'];

export const DECK_NOTE =
  'Printed 8-card Eternal decks. Stage A needs 4 Stars; Stages B to F need 4 Keys. You lose together if a player cannot act.';

/* ---------------------------------------------------------------- stages */

export const FAMILY_NOTE: Record<Family, string> = {
  A: 'Star Eternals',
  B: 'Ghost Town Eternals',
  C: 'Labyrinth Eternals',
  D: 'Positive Eternals',
  E: 'Random Eternals',
};

export interface StageDef {
  id: StageId;
  name: string;
  goal: string;
  /** Extra rules of the advanced (+) version. */
  plus: string;
}

export const STAGES: StageDef[] = [
  {
    id: 'A',
    name: 'Nature Star',
    goal: 'Earn 4 Stars.',
    plus: 'Only 4 Stars in play, no River Rares, and Medusa always sleeps here.',
  },
  {
    id: 'B',
    name: 'Ghost Town',
    goal: 'Wake all four B Eternals for 4 Keys.',
    plus: 'The Gate Keeper plays too, and the Festival makes you play two cards.',
  },
  {
    id: 'C',
    name: 'Labyrinth',
    goal: 'Build 4 puzzle patterns on the field for 4 Keys.',
    plus: 'Both puzzles of a level must stand side by side. No Rares in puzzles.',
  },
  {
    id: 'D',
    name: 'Gate Keeper',
    goal: 'Cover Skulls to strike the Gate Keeper for 4 Keys.',
    plus: 'The matching colour must land each Key, and the Gate Keeper hits back.',
  },
  {
    id: 'E',
    name: 'Silent',
    goal: 'Complete tasks to bring 4 Keys home.',
    plus: 'The player before you does your tasks. The 4th Star ends the game.',
  },
  {
    id: 'F',
    name: 'Dragon',
    goal: 'Earn 4 Keys: hand Jewels, River set, four discs, four Stars.',
    plus: '',
  },
];

export function stageById(id: StageId): StageDef {
  return STAGES.find((stage) => stage.id === id)!;
}

export const MODES: { id: ModeId; name: string }[] = [
  { id: 'beginner', name: 'Beginner' },
  { id: 'standard', name: 'Standard' },
  { id: 'expert', name: 'Expert' },
  { id: 'pro', name: 'Pro' },
  { id: 'advanced', name: 'Advanced (+)' },
];

export function modesFor(stage: StageId): ModeId[] {
  return stage === 'F' ? ['standard'] : MODES.map((mode) => mode.id);
}

export function stageTitle(stage: StageId, mode: ModeId | undefined): string {
  const name = `Stage ${stage}${mode === 'advanced' ? '+' : ''} · ${stageById(stage).name}`;
  if (stage === 'F' || mode === 'advanced') return name;
  return `${name} · ${MODES.find((item) => item.id === mode)?.name ?? ''}`;
}

/** A row's Field Cards: one card for all laps, a shuffled set of four, or four from a pool shared by two rows. */
export type FieldSpec = FieldRule | FieldRule[] | 'pool';
export interface StageLayout {
  rows: Record<RowId, { field: FieldSpec; family: Family }>;
  pool?: FieldRule[];
}

export const GHOST_TOWN: FieldRule[] = ['castle', 'lost-forest', 'fog', 'festival'];
const BASIC_FOUR: FieldRule[] = ['forest', 'lake', 'grassland', 'riverbank'];
const EXPERT_POOL: FieldRule[] = ['cave', 'forest', 'lake', 'grassland', 'riverbank', 'valley', 'desert', 'swamp'];
export const DRAGON_POOL: FieldRule[] = [...EXPERT_POOL, 'labyrinth'];

const at = (field: FieldSpec, family: Family) => ({ field, family });

/** The Stage Setup Table of the Stage Description booklet. Advanced uses the Beginner column. */
const LAYOUTS: Record<'A' | 'B' | 'C' | 'D' | 'E', Record<Exclude<ModeId, 'advanced'>, StageLayout>> = {
  A: {
    beginner: { rows: { top: at('mountain', 'A'), mid: at('cave', 'B'), bot: at('camp', 'C') } },
    standard: { rows: { top: at('mountain', 'A'), mid: at('cave', 'B'), bot: at(BASIC_FOUR, 'C') } },
    expert: { rows: { top: at('mountain', 'A'), mid: at('pool', 'B'), bot: at('pool', 'C') }, pool: EXPERT_POOL },
    pro: { rows: { top: at('mountain', 'A'), mid: at('pool', 'C'), bot: at('pool', 'E') }, pool: EXPERT_POOL },
  },
  B: {
    beginner: { rows: { top: at(GHOST_TOWN, 'B'), mid: at('cave', 'C'), bot: at('camp', 'A') } },
    standard: { rows: { top: at(GHOST_TOWN, 'B'), mid: at('cave', 'C'), bot: at(BASIC_FOUR, 'A') } },
    expert: { rows: { top: at(GHOST_TOWN, 'B'), mid: at('pool', 'C'), bot: at('pool', 'A') }, pool: EXPERT_POOL },
    pro: { rows: { top: at(GHOST_TOWN, 'B'), mid: at('pool', 'A'), bot: at('pool', 'E') }, pool: EXPERT_POOL },
  },
  C: {
    beginner: {
      rows: { top: at('labyrinth', 'C'), mid: at('camp', 'A'), bot: at(['mountain', 'cave', 'forest', 'lake'], 'B') },
    },
    standard: {
      rows: { top: at('labyrinth', 'C'), mid: at('pool', 'A'), bot: at('pool', 'B') },
      pool: ['mountain', 'camp', ...EXPERT_POOL.filter((rule) => rule !== 'swamp')],
    },
    expert: {
      rows: { top: at('labyrinth', 'C'), mid: at('pool', 'A'), bot: at('pool', 'E') },
      pool: ['mountain', ...EXPERT_POOL],
    },
    pro: {
      rows: { top: at('labyrinth', 'C'), mid: at('pool', 'D'), bot: at('pool', 'E') },
      pool: ['mountain', ...EXPERT_POOL],
    },
  },
  D: {
    beginner: { rows: { top: at('mountain', 'D'), mid: at('cave', 'B'), bot: at('camp', 'C') } },
    standard: { rows: { top: at('mountain', 'D'), mid: at('cave', 'B'), bot: at(BASIC_FOUR, 'C') } },
    expert: { rows: { top: at('mountain', 'D'), mid: at('pool', 'B'), bot: at('pool', 'C') }, pool: EXPERT_POOL },
    pro: { rows: { top: at('mountain', 'D'), mid: at('pool', 'C'), bot: at('pool', 'E') }, pool: EXPERT_POOL },
  },
  E: {
    beginner: { rows: { top: at('mountain', 'E'), mid: at('cave', 'B'), bot: at('camp', 'C') } },
    standard: { rows: { top: at('mountain', 'E'), mid: at('cave', 'B'), bot: at(BASIC_FOUR, 'C') } },
    expert: { rows: { top: at('mountain', 'E'), mid: at('pool', 'B'), bot: at('pool', 'C') }, pool: EXPERT_POOL },
    pro: { rows: { top: at('mountain', 'E'), mid: at('pool', 'B'), bot: at('pool', 'D') }, pool: EXPERT_POOL },
  },
};

export function layoutFor(stage: Exclude<StageId, 'F'>, mode: ModeId): StageLayout {
  return LAYOUTS[stage][mode === 'advanced' ? 'beginner' : mode];
}

/** Puzzle Cards by level. Each is printed rows, top to bottom; null is an empty space. */
export interface PuzzleDef {
  level: 1 | 2 | 3 | 4;
  rows: (Color | null)[][];
}

const P: Record<string, Color | null> = { R: 'red', B: 'blue', G: 'green', Y: 'yellow', P: 'purple', '.': null };
const puzzle = (level: 1 | 2 | 3 | 4, text: string): PuzzleDef => ({
  level,
  rows: text.split('/').map((row) => [...row].map((mark) => P[mark] ?? null)),
});

export const PUZZLES: PuzzleDef[] = [
  puzzle(1, 'Y/Y/Y'),
  puzzle(1, 'G/G/G'),
  puzzle(1, 'B/B/B'),
  puzzle(1, 'R/R/R'),
  puzzle(2, 'B./PY'),
  puzzle(2, 'R./PG'),
  puzzle(2, 'Y./PB'),
  puzzle(2, 'G./PR'),
  puzzle(3, 'GY/YG'),
  puzzle(3, 'YB/BY'),
  puzzle(3, 'BR/RB'),
  puzzle(3, 'RG/GR'),
  puzzle(4, 'Y.B/GPG/.R.'),
  puzzle(4, '.YG/B.B/RY.'),
  puzzle(4, 'PRP/..R/..P'),
  puzzle(4, 'B.P/.G./P.Y'),
];

export const GK_FIRST_HALF: GkCard[] = [
  { kind: 'skull', suit: 'red' },
  { kind: 'skull', suit: 'blue' },
  { kind: 'skull', suit: 'green' },
  { kind: 'skull', suit: 'yellow' },
  { kind: 'jewel', recipe: 'pair' },
  { kind: 'shuffle' },
];

export const GK_SECOND_HALF: GkCard[] = [
  { kind: 'skull', suit: 'red' },
  { kind: 'skull', suit: 'blue' },
  { kind: 'skull', suit: 'green' },
  { kind: 'skull', suit: 'yellow' },
  { kind: 'skull', suit: 'purple' },
  { kind: 'skull', suit: 'purple' },
  { kind: 'jewel', recipe: 'triple' },
  { kind: 'shuffle' },
];

export function gkLabel(card: GkCard): string {
  if (card.kind === 'skull') return `${COLOR_NAME[card.suit]} Skull`;
  if (card.kind === 'jewel') return card.recipe === 'pair' ? 'A Pair Jewel' : 'Three of a Kind Jewel';
  return card.kind === 'shuffle' ? 'Shuffle the hands' : 'Does nothing';
}

export const NUMBER_TASKS: TaskId[] = ['play-6', 'play-7', 'play-8', 'play-9'];
export const GENERAL_TASKS: TaskId[] = [
  'star',
  'star',
  'jewel',
  'jewel',
  'column',
  'rares',
  'hold-rare',
  'late-jewel',
];

export const TASK_LABEL: Record<TaskId, string> = {
  start: 'Show a 1 to 5 of your own colour when the 3rd or 4th Star is gained',
  'play-6': 'Play a 6 to the field before the 3rd Star',
  'play-7': 'Play a 7 to the field before the 3rd Star',
  'play-8': 'Play an 8 to the field before the 3rd Star',
  'play-9': 'Play a 9 to the field before the 3rd Star',
  star: 'Gain a Star',
  jewel: 'Make the One Color, Three Colors or Three of a Kind Jewel',
  column: 'Play the last card of a column of three in one colour',
  rares: 'Play a Rare right next to a Rare on the field',
  'hold-rare': 'Hold a Rare when the 2nd or 4th Star is gained',
  'late-jewel': 'Give a Jewel to the 7th, 8th or 9th Eternal',
};

export const RIVER_RECIPES: { id: RiverRecipeId; name: string; gives: 'jewel' | 'key' | 'star' | 'disc'; rule: string }[] = [
  { id: 'rbgy-any', name: 'Four colours + any', gives: 'jewel', rule: 'Red, blue, green, yellow and any card' },
  { id: 'rbgy-purple', name: 'Five colours', gives: 'jewel', rule: 'Red, blue, green, yellow and purple' },
  { id: 'skull-rb', name: 'Rare, Skull, red, blue', gives: 'jewel', rule: 'Rare, any Skull, red, blue and any card' },
  { id: 'skull-gy', name: 'Rare, Skull, green, yellow', gives: 'jewel', rule: 'Rare, any Skull, green, yellow and any card' },
  { id: 'key', name: 'Five 5s and 7s', gives: 'key', rule: 'Five cards, each a 5 or a 7' },
  { id: 'star', name: 'Green 3s and 8s', gives: 'star', rule: 'Two green 3s and three 8s' },
  { id: 'disc', name: 'Gate Keeper disc', gives: 'disc', rule: 'Rare, purple Skull, two purple cards and any card' },
];

export const KEY_BONUSES: Record<KeyBonusId, { name: string; text: string }> = {
  rare: { name: 'Key Rare', text: 'Stays in the River as a Rare. Skulls may now go to the River.' },
  hearts: { name: 'Heart card', text: 'An ability card for your hand: restores all Hearts.' },
  camp: { name: 'Camp card', text: 'Turns a row into Camp now.' },
  'river-rare': { name: 'River Rare', text: 'One more River Rare for the River Bonus.' },
};

/** Stage F: every colour starts with its own D Eternal. */
export const COLOR_ETERNAL: Record<string, EternalId> = {
  red: 'pegasus',
  blue: 'barong',
  green: 'jinn',
  yellow: 'kyubi',
};

export const RANDOM_SUITS: Color[] = ['blue', 'red', 'yellow', 'green'];
