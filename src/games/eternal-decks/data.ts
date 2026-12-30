import type {
  Card,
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
    curse: 'Nobody can play a 1 on a lane',
    ability: 'stage',
    abilityDesc: 'A Star card. The third Star card that is played lights a Star.',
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
    curse: 'Nobody can play a 4 on a lane',
    ability: 'stage',
    abilityDesc: 'A Star card. The third Star card that is played lights a Star.',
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
    curse: 'Nobody can play a 6 on a lane',
    ability: 'stage',
    abilityDesc: 'A Star card. The third Star card that is played lights a Star.',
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
    curse: 'Nobody can play a 5 or a 7 on a lane',
    ability: 'reveal',
    abilityDesc: 'Shows everybody’s hand. Look and plan together.',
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
    curse: 'Nobody can play a 2 or an 8 on a lane',
    ability: 'heart',
    abilityDesc: 'Brings one used Heart back.',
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
    curse: 'Nobody can play a Wild Rare on a lane',
    ability: 'jewel',
    abilityDesc: 'Makes a Jewel that costs no cards. Any set but 1, 5 and 9.',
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
    curse: 'Nobody can play red on a lane, and no red/green card either',
    ability: 'rare-back',
    abilityDesc: 'Brings a used-up Rare back to the River.',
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
    curse: 'Nobody can play blue on a lane, and no blue/yellow card either',
    ability: 'swap',
    abilityDesc: 'Takes any card from a lane into your hand. The Minotaur stays there as a wild card.',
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
    curse: 'Nobody can play green on a lane, and no red/green card either',
    ability: 'take',
    abilityDesc: 'Takes 2 cards out of the River into your hand.',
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
    curse: 'Nobody can play a 9 on a lane',
    ability: 'stage',
    abilityDesc: 'A Star card. The third Star card that is played lights a Star.',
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
    curse: 'Nobody can play purple on a lane',
    ability: 'none',
    abilityDesc: 'No power card. Its deck holds two Rares instead.',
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
    curse: 'Nobody can play yellow on a lane, and no blue/yellow card either',
    ability: 'draw',
    abilityDesc: 'Draws 3 cards for you, each from any deck you like.',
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
    curse: 'It helps: everybody may play two cards in a turn',
    power: 'two-cards',
    ability: 'none',
    abilityDesc: 'No power card. Its deck holds three Skulls instead.',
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
    curse: 'It helps: two cards of one color may lie side by side',
    power: 'two-colors',
    ability: 'none',
    abilityDesc: 'No power card. Its deck holds three Skulls instead.',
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
    curse: 'It helps: everybody draws up to four cards',
    power: 'refill-4',
    ability: 'none',
    abilityDesc: 'No power card. Its deck holds three Skulls instead.',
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
    curse: 'It helps: two cards of one number may lie side by side',
    power: 'two-numbers',
    ability: 'none',
    abilityDesc: 'No power card. Its deck holds three Skulls instead.',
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
    curse: 'It strikes once: everybody loses the top card of their deck',
    power: 'yeti',
    ability: 'none',
    abilityDesc: 'No power card. Its deck is 8 cards nobody knows before.',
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
    curse: 'It strikes once: the last two cards on the lanes are gone, from the top lane down',
    power: 'cyclops',
    ability: 'none',
    abilityDesc: 'No power card. Its deck is 8 cards nobody knows before.',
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
    curse: 'It strikes once: one of the bonus cards of the River is gone',
    power: 'kappa',
    ability: 'none',
    abilityDesc: 'No power card. Its deck is 8 cards nobody knows before.',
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
    curse: 'It strikes once: it steals the first Jewel, and that curse is back',
    power: 'golem',
    ability: 'none',
    abilityDesc: 'No power card. Its deck is 8 cards nobody knows before.',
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

/** In a few words, for the lane itself. */
export const RULE_SHORT: Record<FieldRule, string> = {
  mountain: 'Numbers climb',
  cave: 'Numbers fall',
  camp: 'Any number',
  valley: 'Even numbers',
  riverbank: 'Odd numbers',
  forest: 'Never 1 apart',
  desert: 'Always 1 apart',
  grassland: 'No 5, 6 or 7',
  labyrinth: 'Numbers mirror',
  lake: 'Colors in order',
  swamp: 'Colors in order, 1 to 5',
  castle: 'Climb, one color',
  fog: 'One number',
  'lost-forest': 'One color, 3 apart',
  festival: 'Any number, 1 or 2 cards',
};

export const RULE_LINE: Record<FieldRule, string> = {
  mountain: 'Every number is higher than the one before it.',
  cave: 'Every number is lower than the one before it.',
  camp: 'Any number may come next.',
  valley: 'Even numbers only: 2, 4, 6 and 8.',
  riverbank: 'Odd numbers only: 1, 3, 5, 7 and 9.',
  forest: 'Two cards side by side are never just 1 apart.',
  desert: 'Every number is 1 higher or 1 lower than the one before it.',
  grassland: 'Only 1, 2, 3, 4, 8 and 9.',
  labyrinth: 'The numbers mirror: the last is the same as the first, the one before it as the second.',
  lake: 'The colors go in order: red, blue, green, yellow, red… Purple fits everywhere.',
  swamp: 'The colors go in order: red, blue, green, yellow, red… Only numbers from 1 to 5.',
  castle: 'All of one color, and every number is higher than the one before it. Purple fits everywhere.',
  fog: 'All of them show the same number.',
  'lost-forest': 'All of one color, and side by side at least 3 apart. Purple fits everywhere.',
  festival: 'Any number may come next. Everybody may play two cards in a turn.',
};

/** What holds for every lane, except where its own rule says otherwise. */
export const SIDE_BY_SIDE = 'Two cards side by side never share a color or a number.';
export const sideBySideCounts = (rule: FieldRule): boolean => rule !== 'castle' && rule !== 'lost-forest' && rule !== 'fog';

export interface StagePresetDef {
  id: StagePresetId;
  name: string;
  description: string;
  lanes: Record<RowId, FieldRule>;
}

export const STAGE_PRESETS: StagePresetDef[] = [
  {
    id: 'beginner',
    name: 'Nature Star',
    description: 'Mountain, Cave and Camp. Light 4 of the 6 Stars.',
    lanes: { top: 'mountain', mid: 'cave', bot: 'camp' },
  },
  {
    id: 'valleys',
    name: 'Twin Valleys',
    description: 'One lane for even numbers, one for odd ones, and Camp. Light 4 of the 6 Stars.',
    lanes: { top: 'valley', mid: 'riverbank', bot: 'camp' },
  },
  {
    id: 'wilds',
    name: 'Shifting Wilds',
    description: 'Desert, Forest and Grassland: three lanes that take some thought. Light 4 of the 6 Stars.',
    lanes: { top: 'desert', mid: 'forest', bot: 'grassland' },
  },
  {
    id: 'labyrinth',
    name: 'Ancient Labyrinth',
    description: 'Mountain and Cave, and a bottom lane in which the numbers mirror. Light 4 of the 6 Stars.',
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
  if (suit === 'red-green') return 'Red/Green';
  if (suit === 'blue-yellow') return 'Blue/Yellow';
  return COLOR_NAME[suit];
}

export const SPECIAL_TEXT = {
  hearts: { name: 'Heart card', text: 'Brings all three Hearts back.' },
  'jewel-3': { name: 'Jewel card', text: 'Makes the Jewel for three of a kind, without cards.' },
  shuffle: { name: 'Shuffle card', text: 'All hands are shuffled and dealt again. The next player gets the first card.' },
} as const;

/** "Green 4", "Wild Rare", "Ghost card". */
export function cardName(card: Card): string {
  switch (card.kind) {
    case 'ability':
      return `${ETERNAL_BY_ID[card.eternal].name} card`;
    case 'skull':
      return `${card.suit === 'white' ? 'White' : COLOR_NAME[card.suit]} Skull`;
    case 'special':
      return SPECIAL_TEXT[card.power].name;
    case 'rare':
      return card.id === 'key-rare' ? 'Key Rare' : 'Wild Rare';
    default:
      return `${suitLabel(card.suit)} ${card.n}`;
  }
}

export function cardImage(card: Card): string {
  switch (card.kind) {
    case 'ability':
      return ED_ASSETS.ability(card.eternal);
    case 'skull':
      return ED_ASSETS.skull(card.suit);
    case 'special':
      return card.power === 'hearts'
        ? ED_ASSETS.hearts
        : ED_ASSETS.gk(card.power === 'jewel-3' ? { kind: 'jewel', recipe: 'triple' } : { kind: 'shuffle' });
    case 'rare':
      return card.id === 'key-rare' ? ED_ASSETS.keyRare : ED_ASSETS.rare;
    default:
      return ED_ASSETS.card(card.suit, card.n);
  }
}

/** The same in the middle of a sentence: "puts Green 4 into the River", "puts a Wild Rare into the River". */
export function aCard(card: Card): string {
  if (card.kind === 'number') return cardName(card);
  return `${card.kind === 'rare' || card.kind === 'skull' ? 'a' : 'the'} ${cardName(card)}`;
}

/** "1s", "5s and 7s", "green". */
function curseWords(et: EternalDef, last: string): string {
  if (et.curseRare) return 'Rares';
  if (et.curseNumbers.length) return et.curseNumbers.map((n) => `${n}s`).join(` ${last} `);
  return COLOR_NAME[et.curseSuits[0] as Color].toLowerCase();
}

/** "No 5s or 7s" */
export function curseShort(et: EternalDef): string {
  if (et.power) return et.family === 'E' ? 'Struck once' : 'It helps';
  return `No ${curseWords(et, 'or')}`;
}

/** What a Jewel changes: "5s and 7s are free again". */
export function curseEnds(et: EternalDef): string {
  if (et.power) return et.family === 'E' ? 'its harm is done' : 'its help ends';
  const words = curseWords(et, 'and');
  return `${words} ${et.curseSuits.length ? 'is' : 'are'} free again`;
}

export interface RecipeDef {
  id: RecipeId;
  name: string;
  shortRule: string;
  count: number;
  star: boolean;
}

export const RECIPES: RecipeDef[] = [
  { id: 'any2', name: 'Any two', shortRule: 'Any 2 cards', count: 2, star: false },
  { id: 'any3', name: 'Any three', shortRule: 'Any 3 cards', count: 3, star: false },
  { id: 'same-color', name: 'Three of one color', shortRule: '3 cards of one color', count: 3, star: false },
  { id: 'diff-color', name: 'Three colors', shortRule: '3 cards, each in another color', count: 3, star: false },
  { id: 'one-or-nine', name: 'A 1 or a 9', shortRule: 'One card: a 1 or a 9', count: 1, star: false },
  { id: 'pair', name: 'A pair', shortRule: '2 cards with the same number', count: 2, star: false },
  { id: 'triple', name: 'Three of a kind', shortRule: '3 cards with the same number', count: 3, star: false },
  { id: 'one-five-nine', name: '1, 5 and 9 ★', shortRule: 'A 1, a 5 and a 9. It lights a Star as well', count: 3, star: true },
];

/** Stage B: the only way to seal the Eternal on the Stage B card. */
export const GHOST_RECIPE: RecipeDef = {
  id: 'ghost',
  name: 'A 4 or any two',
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

/** What to do for a Star. */
export const STAR_GOAL: Record<StarId, string> = {
  'jewels-3': 'Seal the first three Eternals that wake',
  'jewels-6': 'Seal the next three Eternals',
  nine: 'Wake nine Eternals',
  'one-five-nine': 'Make a Jewel from a 1, a 5 and a 9',
  'bottom-lap': 'Finish the bottom lane four times',
  abilities: 'Play three Star cards. Each Eternal of the top lane brings one',
  river: 'Use the River set of two green 3s and three 8s',
};

/** What it was lit for. */
export const STAR_DONE: Record<StarId, string> = {
  'jewels-3': 'The first three Eternals are sealed',
  'jewels-6': 'Three more Eternals are sealed',
  nine: 'Nine Eternals are awake',
  'one-five-nine': 'A Jewel from a 1, a 5 and a 9',
  'bottom-lap': 'The bottom lane is finished',
  abilities: 'All three Star cards are played',
  river: 'Two green 3s and three 8s in the River',
};

export const STAR_ORDER: StarId[] = ['jewels-3', 'jewels-6', 'nine', 'one-five-nine', 'bottom-lap', 'abilities'];

/* ---------------------------------------------------------------- stages */

export const FAMILY_NOTE: Record<Family, string> = {
  A: 'They forbid a number',
  B: 'They forbid two numbers, Rares or purple',
  C: 'They forbid a color',
  D: 'They help you',
  E: 'They strike once',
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
    goal: 'Light 4 of the 6 Stars.',
    plus: 'Only four Stars can be lit, the River has no Rares, and Medusa always sleeps here.',
  },
  {
    id: 'B',
    name: 'Ghost Town',
    goal: 'Find 4 Keys: wake the four Eternals of the top lane.',
    plus: 'The Gate Keeper plays too, and the Festival makes you play two cards.',
  },
  {
    id: 'C',
    name: 'Labyrinth',
    goal: 'Find 4 Keys: build four color patterns across the lanes.',
    plus: 'Both patterns of a level must stand side by side, without Rares.',
  },
  {
    id: 'D',
    name: 'Gate Keeper',
    goal: 'Find 4 Keys: cover Skulls to hit the Gate Keeper.',
    plus: 'The player with the color of the Key must land the hit, and the Gate Keeper hits back.',
  },
  {
    id: 'E',
    name: 'Silent',
    goal: 'Bring 4 Keys home: everybody has secret tasks to do.',
    plus: 'The player before you does your tasks. The 4th Star ends the game.',
  },
  {
    id: 'F',
    name: 'Dragon',
    goal: 'Find 4 Keys: with Jewels, a River set, four discs and four Stars.',
    plus: '',
  },
];

export function stageById(id: StageId): StageDef {
  return STAGES.find((stage) => stage.id === id)!;
}

export const MODES: { id: ModeId; name: string }[] = [
  { id: 'beginner', name: 'Easy' },
  { id: 'standard', name: 'Normal' },
  { id: 'expert', name: 'Hard' },
  { id: 'pro', name: 'Very hard' },
  { id: 'advanced', name: 'For experts' },
];

export function modesFor(stage: StageId): ModeId[] {
  return stage === 'F' ? ['standard'] : MODES.map((mode) => mode.id);
}

export function stageTitle(stage: StageId, mode: ModeId | undefined): string {
  const { name } = stageById(stage);
  if (stage === 'F' || mode === 'beginner') return name;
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

/** What this way of playing changes. */
export function modeText(stage: StageId, mode: ModeId): string {
  if (stage === 'F') return '';
  if (mode === 'advanced') return stageById(stage).plus;
  const { rows } = layoutFor(stage, mode);
  const names: Record<RowId, string> = { top: 'top', mid: 'middle', bot: 'bottom' };
  const changing = ROW_IDS.filter((row) => rows[row].field === 'pool' || Array.isArray(rows[row].field)).map((row) => names[row]);
  const lanes = changing.length
    ? `Each time the ${changing.length > 1 ? `${changing.slice(0, -1).join(', ')} or ` : ''}${changing[changing.length - 1]} lane is full, it gets a new rule.`
    : 'The rules of the lanes stay the same (in Normal, Hard and Very hard, full lanes get new rules).';
  return mode === 'pro' ? `${lanes} A full River gives a purple 1, 5 or 9 instead of a Rare.` : lanes;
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
  if (card.kind === 'jewel') return card.recipe === 'pair' ? 'Jewel for a pair' : 'Jewel for three of a kind';
  return card.kind === 'shuffle' ? 'All hands are shuffled' : 'Nothing happens';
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
  start: 'Hold a 1 to 5 of your own color when the 3rd or 4th Star is lit',
  'play-6': 'Play a 6 on a lane before the 3rd Star',
  'play-7': 'Play a 7 on a lane before the 3rd Star',
  'play-8': 'Play an 8 on a lane before the 3rd Star',
  'play-9': 'Play a 9 on a lane before the 3rd Star',
  star: 'Light a Star',
  jewel: 'Make a Jewel from one color, three colors or three of a kind',
  column: 'Play the last card of a column of three in one color',
  rares: 'Play a Rare right next to a Rare on a lane',
  'hold-rare': 'Hold a Rare when the 2nd or 4th Star is lit',
  'late-jewel': 'Seal the 7th, 8th or 9th Eternal',
};

export const RIVER_RECIPES: { id: RiverRecipeId; name: string; gives: 'jewel' | 'key' | 'star' | 'disc'; rule: string }[] = [
  { id: 'rbgy-any', name: 'Four colors + any', gives: 'jewel', rule: 'Red, blue, green, yellow and any card' },
  { id: 'rbgy-purple', name: 'Five colors', gives: 'jewel', rule: 'Red, blue, green, yellow and purple' },
  { id: 'skull-rb', name: 'Rare, Skull, red, blue', gives: 'jewel', rule: 'Rare, any Skull, red, blue and any card' },
  { id: 'skull-gy', name: 'Rare, Skull, green, yellow', gives: 'jewel', rule: 'Rare, any Skull, green, yellow and any card' },
  { id: 'key', name: 'Five 5s and 7s', gives: 'key', rule: 'Five cards, each a 5 or a 7' },
  { id: 'star', name: 'Green 3s and 8s', gives: 'star', rule: 'Two green 3s and three 8s' },
  { id: 'disc', name: 'Gate Keeper disc', gives: 'disc', rule: 'Rare, purple Skull, two purple cards and any card' },
];

export const KEY_BONUSES: Record<KeyBonusId, { name: string; text: string }> = {
  rare: { name: 'Key Rare', text: 'Stays in the River for good. Skulls may go into the River now.' },
  hearts: { name: 'Heart card', text: 'For your hand: it brings all Hearts back.' },
  camp: { name: 'Camp card', text: 'Goes on a lane now. From then on any number fits there.' },
  'river-rare': { name: 'One more Rare', text: 'The River may be full once more.' },
};

/** Stage F: every color starts with its own D Eternal. */
export const COLOR_ETERNAL: Record<string, EternalId> = {
  red: 'pegasus',
  blue: 'barong',
  green: 'jinn',
  yellow: 'kyubi',
};

export const RANDOM_SUITS: Color[] = ['blue', 'red', 'yellow', 'green'];
