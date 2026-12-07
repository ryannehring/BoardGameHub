import type {
  Color,
  Dual,
  EternalId,
  FieldRule,
  RecipeId,
  RowId,
  StagePresetId,
  StarId,
  Suit,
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
      purple: '/assets/eternal-decks/tokens/disc-blue.webp',
    } as Record<Color, string>,
  },
  eternal: (id: EternalId) => `/assets/eternal-decks/eternals/${id}.webp`,
  ability: (id: EternalId) => `/assets/eternal-decks/abilities/${id}.webp`,
  field: (rule: FieldRule) => `/assets/eternal-decks/fields/${rule}.webp`,
  card: (suit: Suit, n: number) => `/assets/eternal-decks/cards/${suit}-${n}.webp`,
} as const;

export type AbilityKind = 'stage' | 'reveal' | 'heart' | 'jewel' | 'swap' | 'rare-back' | 'draw';

export interface DeckSpec {
  kind: 'number' | 'rare' | 'ability';
  suit?: Suit;
  n?: number;
}

export interface EternalDef {
  id: EternalId;
  code: string;
  name: string;
  row: RowId;
  curse: string;
  ability: AbilityKind;
  abilityDesc: string;
  curseNumbers: number[];
  curseSuits: Suit[];
  curseRare: boolean;
  deck: DeckSpec[];
}

const ability = (): DeckSpec => ({ kind: 'ability' });
const rare = (): DeckSpec => ({ kind: 'rare' });
const num = (suit: Suit, n: number): DeckSpec => ({ kind: 'number', suit, n });

/** Official printed 8-card Eternal decks verified from Workshop 3490133543 character cards! */
export const ETERNALS: EternalDef[] = [
  {
    id: 'phoenix',
    code: 'A-1',
    name: 'Phoenix',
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
    row: 'mid',
    curse: 'Fives (5) & Sevens (7) stay off the field',
    ability: 'reveal',
    abilityDesc: 'Reveals every player’s hand openly until this turn ends.',
    curseNumbers: [5, 7],
    curseSuits: [],
    curseRare: false,
    deck: [
      num('green', 2),
      num('green', 2),
      num('purple', 3),
      num('green', 6),
      num('green', 8),
      num('purple', 9),
      rare(),
      ability(),
    ],
  },
  {
    id: 'skeleton',
    code: 'B-2',
    name: 'Skeleton',
    row: 'mid',
    curse: 'Twos (2) & Eights (8) stay off the field',
    ability: 'heart',
    abilityDesc: 'Restores +1 Heart token (up to 3) for passing cards.',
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
    row: 'bot',
    curse: 'Red & Red/Green stay off the field',
    ability: 'rare-back',
    abilityDesc: 'Returns 1 Rare card from the discard pile back onto the River bonus pile.',
    curseNumbers: [],
    curseSuits: ['red', 'red-green'],
    curseRare: false,
    deck: [
      num('blue-yellow', 1),
      num('red-green', 2),
      num('blue-yellow', 3),
      num('blue-yellow', 4),
      num('blue-yellow', 6),
      num('blue-yellow', 8),
      num('green', 8),
      ability(),
    ],
  },
  {
    id: 'minotaur',
    code: 'C-2',
    name: 'Minotaur',
    row: 'bot',
    curse: 'Blue & Blue/Yellow stay off the field',
    ability: 'swap',
    abilityDesc: 'Swap with any card on an open field lane; Minotaur stays as a Wild Rare.',
    curseNumbers: [],
    curseSuits: ['blue', 'blue-yellow'],
    curseRare: false,
    deck: [
      num('red-green', 1),
      num('red-green', 2),
      num('red-green', 4),
      num('red-green', 4),
      num('red-green', 5),
      num('red-green', 9),
      num('red-green', 9),
      ability(),
    ],
  },
  {
    id: 'kraken',
    code: 'C-3',
    name: 'Kraken',
    row: 'bot',
    curse: 'Green & Red/Green stay off the field',
    ability: 'draw',
    abilityDesc: 'Draw up to 3 extra cards into your hand (from your deck first, then teammates).',
    curseNumbers: [],
    curseSuits: ['green', 'red-green'],
    curseRare: false,
    deck: [
      num('blue-yellow', 2),
      num('blue-yellow', 4),
      num('blue-yellow', 5),
      num('blue-yellow', 5),
      num('blue-yellow', 7),
      num('blue-yellow', 7),
      num('blue-yellow', 9),
      ability(),
    ],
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
  riverbank: 'Riverbank',
  forest: 'Forest',
  desert: 'Desert',
  grassland: 'Grassland',
  labyrinth: 'Labyrinth',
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
  forest: 'Forbidden numbers: no 3 or 5',
  desert: 'Step by ±1 or ±2 from previous card',
  grassland: 'Only 1, 2, 3, 4, 8, or 9 allowed',
  labyrinth: 'Only 3, 5, or 8 allowed',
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
    description: 'Balance Evens-only Valley and Odds-only Riverbank alongside an open Camp.',
    lanes: { top: 'valley', mid: 'riverbank', bot: 'camp' },
  },
  {
    id: 'wilds',
    name: 'Stage A · Shifting Wilds',
    difficulty: 'Tactical',
    description: 'Navigate ±1/±2 Desert steps, 3/5-forbidden Forest, and Grassland thresholds.',
    lanes: { top: 'desert', mid: 'forest', bot: 'grassland' },
  },
  {
    id: 'labyrinth',
    name: 'Stage A · Ancient Labyrinth',
    difficulty: 'Expert',
    description: 'Mountain and Cave paired with the tight 3/5/8-only Labyrinth bottom lane.',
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

export function recipeById(id: RecipeId): RecipeDef {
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
  nine: 'Awaken all 9 Eternals',
  'one-five-nine': 'Forge the 1 · 5 · 9 Jewel',
  'bottom-lap': 'Complete 4th lap of bottom lane',
  abilities: 'Play all 3 Stage Cards (Phoenix / Mermaid / King)',
};

export const STAR_ORDER: StarId[] = ['jewels-3', 'jewels-6', 'nine', 'one-five-nine', 'bottom-lap', 'abilities'];

export const DECK_NOTE =
  'Official printed 8-card Eternal decks & woodblock artwork from Steam Workshop 3490133543. Earn 4 of 6 Stars together before any player is unable to act!';
