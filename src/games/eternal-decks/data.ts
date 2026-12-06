import type { Color, Dual, EternalId, FieldRule, RecipeId, RowId, StarId, Suit } from './types';

/**
 * Stage A beginner sitting.
 * Eternal piles are a playable stand-in: the printed eight-card lists are not reproduced.
 * Public names, curses, row rules, jewel recipes, and star conditions follow the game's structure.
 * Kraken's draw takes from your deck first, then the next seats.
 * At three seats, Any two and Any three stay covered. That is this table's reading of the six-jewel card.
 */

export type AbilityKind = 'stage' | 'reveal' | 'heart' | 'jewel' | 'swap' | 'rare-back' | 'draw';

export interface DeckSpec {
  kind: 'number' | 'ability';
  suit?: Suit;
  n?: number;
}

export interface EternalDef {
  id: EternalId;
  name: string;
  row: RowId;
  curse: string;
  ability: AbilityKind;
  curseNumbers: number[];
  curseSuits: Suit[];
  curseRare: boolean;
  deck: DeckSpec[];
}

const ability = (): DeckSpec => ({ kind: 'ability' });
const num = (suit: Suit, n: number): DeckSpec => ({ kind: 'number', suit, n });

export const ETERNALS: EternalDef[] = [
  {
    id: 'phoenix',
    name: 'Phoenix',
    row: 'top',
    curse: 'Ones stay off the field',
    ability: 'stage',
    curseNumbers: [1],
    curseSuits: [],
    curseRare: false,
    deck: [num('red', 9), num('green', 3), num('yellow', 6), num('blue', 2), num('purple', 8), num('yellow', 1), num('red', 4), ability()],
  },
  {
    id: 'mermaid',
    name: 'Mermaid',
    row: 'top',
    curse: 'Fours stay off the field',
    ability: 'stage',
    curseNumbers: [4],
    curseSuits: [],
    curseRare: false,
    deck: [num('blue', 8), num('yellow', 2), num('red', 5), num('green', 9), num('purple', 7), num('blue', 4), num('green', 1), ability()],
  },
  {
    id: 'king',
    name: 'King',
    row: 'top',
    curse: 'Sixes stay off the field',
    ability: 'stage',
    curseNumbers: [6],
    curseSuits: [],
    curseRare: false,
    deck: [num('red', 1), num('blue', 5), num('green', 9), num('yellow', 9), num('purple', 6), num('red', 3), num('blue', 8), ability()],
  },
  {
    id: 'ghost',
    name: 'Ghost',
    row: 'mid',
    curse: 'Fives and sevens stay off the field',
    ability: 'reveal',
    curseNumbers: [5, 7],
    curseSuits: [],
    curseRare: false,
    deck: [num('red', 5), num('blue', 7), num('green', 2), num('yellow', 9), num('purple', 1), num('red', 8), num('blue', 3), ability()],
  },
  {
    id: 'skeleton',
    name: 'Skeleton',
    row: 'mid',
    curse: 'Twos and eights stay off the field',
    ability: 'heart',
    curseNumbers: [2, 8],
    curseSuits: [],
    curseRare: false,
    deck: [num('green', 2), num('yellow', 8), num('red', 6), num('blue', 4), num('purple', 9), num('green', 1), num('yellow', 5), ability()],
  },
  {
    id: 'witch',
    name: 'Witch',
    row: 'mid',
    curse: 'Rare cards stay off the field',
    ability: 'jewel',
    curseNumbers: [],
    curseSuits: [],
    curseRare: true,
    deck: [num('red', 7), num('blue', 3), num('green', 6), num('yellow', 4), num('purple', 2), num('red', 9), num('blue', 1), ability()],
  },
  {
    id: 'medusa',
    name: 'Medusa',
    row: 'bot',
    curse: 'Red and red/green stay off the field',
    ability: 'rare-back',
    curseNumbers: [],
    curseSuits: ['red', 'red-green'],
    curseRare: false,
    deck: [num('red-green', 4), num('blue', 6), num('yellow', 3), num('green', 8), num('purple', 5), num('blue', 9), num('yellow', 2), ability()],
  },
  {
    id: 'minotaur',
    name: 'Minotaur',
    row: 'bot',
    curse: 'Blue and blue/yellow stay off the field',
    ability: 'swap',
    curseNumbers: [],
    curseSuits: ['blue', 'blue-yellow'],
    curseRare: false,
    deck: [num('blue-yellow', 6), num('red', 8), num('green', 1), num('yellow', 7), num('purple', 3), num('red', 5), num('green', 9), ability()],
  },
  {
    id: 'kraken',
    name: 'Kraken',
    row: 'bot',
    curse: 'Green and red/green stay off the field',
    ability: 'draw',
    curseNumbers: [],
    curseSuits: ['green', 'red-green'],
    curseRare: false,
    deck: [num('blue', 9), num('yellow', 4), num('red', 7), num('purple', 6), num('blue', 1), num('yellow', 8), num('red', 3), ability()],
  },
];

export const ETERNAL_BY_ID: Record<EternalId, EternalDef> = Object.fromEntries(
  ETERNALS.map((eternal) => [eternal.id, eternal])
) as Record<EternalId, EternalDef>;

export const ROW_IDS: RowId[] = ['top', 'mid', 'bot'];

export const ROW_NAME: Record<RowId, string> = {
  top: 'Mountain',
  mid: 'Cave',
  bot: 'Camp',
};

export const RULE_LINE: Record<FieldRule, string> = {
  mountain: 'Each number climbs',
  cave: 'Each number falls',
  camp: 'Only the touch rules',
};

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
  count: number;
  star: boolean;
}

export const RECIPES: RecipeDef[] = [
  { id: 'any2', name: 'Any two', count: 2, star: false },
  { id: 'any3', name: 'Any three', count: 3, star: false },
  { id: 'same-color', name: 'One color', count: 3, star: false },
  { id: 'diff-color', name: 'Three colors', count: 3, star: false },
  { id: 'one-or-nine', name: 'A 1 or a 9', count: 1, star: false },
  { id: 'pair', name: 'A pair', count: 2, star: false },
  { id: 'triple', name: 'Three of a kind', count: 3, star: false },
  { id: 'one-five-nine', name: '1, 5, and 9', count: 3, star: true },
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
  'jewels-3': 'Jewels on the first three',
  'jewels-6': 'Jewels on the next three',
  nine: 'Wake all nine',
  'one-five-nine': 'Jewel of 1, 5, and 9',
  'bottom-lap': 'Fourth lap of Camp',
  abilities: 'Three stage cards',
};

export const STAR_ORDER: StarId[] = ['jewels-3', 'jewels-6', 'nine', 'one-five-nine', 'bottom-lap', 'abilities'];

export const DECK_NOTE =
  'Stage A, beginner lanes. Eternal piles on this table are a stand-in mix, not the printed lists. With three seats, Any two and Any three stay covered.';
