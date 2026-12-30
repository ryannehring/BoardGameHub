import type { Animal, HabitatTileDef, ScoringCardDef, ScoringVariant, StarterTileDef } from './types';

/** Pointy-top hex neighbor directions clockwise from NE (edge 0..5). */
export const HEX_DIRS: readonly { q: number; r: number; label: string }[] = [
  { q: 1, r: -1, label: 'NE' },
  { q: 1, r: 0, label: 'E' },
  { q: 0, r: 1, label: 'SE' },
  { q: -1, r: 1, label: 'SW' },
  { q: -1, r: 0, label: 'W' },
  { q: 0, r: -1, label: 'NW' },
];

export const CASCADIA_SEAT_COLORS = ['#22c55e', '#f59e0b', '#38bdf8', '#f472b6'] as const;

export const STARTER_TILES: readonly StarterTileDef[] = [
  {
    id: 0,
    image: '/assets/cascadia/starters/starter-0.webp',
    hexes: [
      { q: 0, r: -1, edges: ["forest", "forest", "forest", "forest", "forest", "forest"], animals: ["elk"], keystone: true },
      { q: -1, r: 0, edges: ["mountain", "river", "river", "river", "mountain", "mountain"], animals: ["bear", "hawk", "elk"], keystone: false },
      { q: 0, r: 0, edges: ["wetland", "wetland", "prairie", "prairie", "prairie", "wetland"], animals: ["fox", "salmon"], keystone: false },
    ],
  },
  {
    id: 1,
    image: '/assets/cascadia/starters/starter-1.webp',
    hexes: [
      { q: 0, r: -1, edges: ["prairie", "prairie", "prairie", "prairie", "prairie", "prairie"], animals: ["fox"], keystone: true },
      { q: -1, r: 0, edges: ["wetland", "river", "river", "river", "wetland", "wetland"], animals: ["salmon", "hawk", "fox"], keystone: false },
      { q: 0, r: 0, edges: ["forest", "forest", "mountain", "mountain", "mountain", "forest"], animals: ["bear", "elk"], keystone: false },
    ],
  },
  {
    id: 2,
    image: '/assets/cascadia/starters/starter-2.webp',
    hexes: [
      { q: 0, r: -1, edges: ["river", "river", "river", "river", "river", "river"], animals: ["salmon"], keystone: true },
      { q: -1, r: 0, edges: ["prairie", "forest", "forest", "forest", "prairie", "prairie"], animals: ["salmon", "elk", "bear"], keystone: false },
      { q: 0, r: 0, edges: ["mountain", "mountain", "wetland", "wetland", "wetland", "mountain"], animals: ["fox", "hawk"], keystone: false },
    ],
  },
  {
    id: 3,
    image: '/assets/cascadia/starters/starter-3.webp',
    hexes: [
      { q: 0, r: -1, edges: ["wetland", "wetland", "wetland", "wetland", "wetland", "wetland"], animals: ["hawk"], keystone: true },
      { q: -1, r: 0, edges: ["river", "forest", "forest", "forest", "river", "river"], animals: ["salmon", "elk", "hawk"], keystone: false },
      { q: 0, r: 0, edges: ["prairie", "prairie", "mountain", "mountain", "mountain", "prairie"], animals: ["bear", "fox"], keystone: false },
    ],
  },
  {
    id: 4,
    image: '/assets/cascadia/starters/starter-4.webp',
    hexes: [
      { q: 0, r: -1, edges: ["mountain", "mountain", "mountain", "mountain", "mountain", "mountain"], animals: ["bear"], keystone: true },
      { q: -1, r: 0, edges: ["forest", "wetland", "wetland", "wetland", "forest", "forest"], animals: ["hawk", "elk", "fox"], keystone: false },
      { q: 0, r: 0, edges: ["river", "river", "prairie", "prairie", "prairie", "river"], animals: ["salmon", "bear"], keystone: false },
    ],
  },
];

export const HABITAT_TILES: readonly HabitatTileDef[] = [
  { id: 0, edges: ["river", "river", "river", "river", "river", "river"], animals: ["bear"], keystone: true, count: 2, image: '/assets/cascadia/tiles/tile-00.webp' },
  { id: 1, edges: ["river", "river", "river", "forest", "forest", "forest"], animals: ["hawk", "elk", "fox"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-01.webp' },
  { id: 2, edges: ["prairie", "prairie", "prairie", "forest", "forest", "forest"], animals: ["fox", "salmon"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-02.webp' },
  { id: 3, edges: ["wetland", "wetland", "wetland", "wetland", "wetland", "wetland"], animals: ["fox"], keystone: true, count: 2, image: '/assets/cascadia/tiles/tile-03.webp' },
  { id: 4, edges: ["river", "river", "river", "forest", "forest", "forest"], animals: ["elk", "bear"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-04.webp' },
  { id: 5, edges: ["forest", "forest", "forest", "forest", "forest", "forest"], animals: ["elk"], keystone: true, count: 1, image: '/assets/cascadia/tiles/tile-05.webp' },
  { id: 6, edges: ["wetland", "wetland", "wetland", "forest", "forest", "forest"], animals: ["fox", "hawk"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-06.webp' },
  { id: 7, edges: ["mountain", "mountain", "mountain", "river", "river", "river"], animals: ["hawk", "bear"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-07.webp' },
  { id: 8, edges: ["prairie", "prairie", "prairie", "forest", "forest", "forest"], animals: ["bear", "elk"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-08.webp' },
  { id: 9, edges: ["mountain", "mountain", "mountain", "river", "river", "river"], animals: ["bear", "elk"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-09.webp' },
  { id: 10, edges: ["prairie", "prairie", "prairie", "prairie", "prairie", "prairie"], animals: ["salmon"], keystone: true, count: 2, image: '/assets/cascadia/tiles/tile-10.webp' },
  { id: 11, edges: ["mountain", "mountain", "mountain", "mountain", "mountain", "mountain"], animals: ["bear"], keystone: true, count: 1, image: '/assets/cascadia/tiles/tile-11.webp' },
  { id: 12, edges: ["wetland", "wetland", "wetland", "prairie", "prairie", "prairie"], animals: ["elk", "fox"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-12.webp' },
  { id: 13, edges: ["mountain", "mountain", "mountain", "mountain", "mountain", "mountain"], animals: ["elk"], keystone: true, count: 2, image: '/assets/cascadia/tiles/tile-13.webp' },
  { id: 14, edges: ["wetland", "wetland", "wetland", "mountain", "mountain", "mountain"], animals: ["elk", "hawk"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-14.webp' },
  { id: 15, edges: ["prairie", "prairie", "prairie", "prairie", "prairie", "prairie"], animals: ["fox"], keystone: true, count: 1, image: '/assets/cascadia/tiles/tile-15.webp' },
  { id: 16, edges: ["wetland", "wetland", "wetland", "prairie", "prairie", "prairie"], animals: ["salmon", "elk", "fox"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-16.webp' },
  { id: 17, edges: ["river", "river", "river", "forest", "forest", "forest"], animals: ["fox", "salmon"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-17.webp' },
  { id: 18, edges: ["mountain", "mountain", "mountain", "mountain", "mountain", "mountain"], animals: ["hawk"], keystone: true, count: 2, image: '/assets/cascadia/tiles/tile-18.webp' },
  { id: 19, edges: ["river", "river", "river", "wetland", "wetland", "wetland"], animals: ["salmon", "bear"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-19.webp' },
  { id: 20, edges: ["wetland", "wetland", "wetland", "prairie", "prairie", "prairie"], animals: ["salmon", "hawk"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-20.webp' },
  { id: 21, edges: ["wetland", "wetland", "wetland", "wetland", "wetland", "wetland"], animals: ["salmon"], keystone: true, count: 2, image: '/assets/cascadia/tiles/tile-21.webp' },
  { id: 22, edges: ["forest", "forest", "forest", "mountain", "mountain", "mountain"], animals: ["hawk", "bear"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-22.webp' },
  { id: 23, edges: ["forest", "forest", "forest", "forest", "forest", "forest"], animals: ["fox"], keystone: true, count: 2, image: '/assets/cascadia/tiles/tile-23.webp' },
  { id: 24, edges: ["river", "river", "river", "prairie", "prairie", "prairie"], animals: ["elk", "salmon"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-24.webp' },
  { id: 25, edges: ["forest", "forest", "forest", "mountain", "mountain", "mountain"], animals: ["bear", "fox"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-25.webp' },
  { id: 26, edges: ["river", "river", "river", "forest", "forest", "forest"], animals: ["elk", "hawk"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-26.webp' },
  { id: 27, edges: ["river", "river", "river", "wetland", "wetland", "wetland"], animals: ["hawk", "bear"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-27.webp' },
  { id: 28, edges: ["river", "river", "river", "forest", "forest", "forest"], animals: ["fox", "bear"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-28.webp' },
  { id: 29, edges: ["prairie", "prairie", "prairie", "mountain", "mountain", "mountain"], animals: ["fox", "elk", "bear"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-29.webp' },
  { id: 30, edges: ["river", "river", "river", "prairie", "prairie", "prairie"], animals: ["fox", "bear", "hawk"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-30.webp' },
  { id: 31, edges: ["wetland", "wetland", "wetland", "forest", "forest", "forest"], animals: ["bear", "fox"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-31.webp' },
  { id: 32, edges: ["river", "river", "river", "river", "river", "river"], animals: ["salmon"], keystone: true, count: 1, image: '/assets/cascadia/tiles/tile-32.webp' },
  { id: 33, edges: ["prairie", "prairie", "prairie", "mountain", "mountain", "mountain"], animals: ["hawk", "fox"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-33.webp' },
  { id: 34, edges: ["wetland", "wetland", "wetland", "mountain", "mountain", "mountain"], animals: ["hawk", "salmon"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-34.webp' },
  { id: 35, edges: ["forest", "forest", "forest", "mountain", "mountain", "mountain"], animals: ["elk", "fox"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-35.webp' },
  { id: 36, edges: ["forest", "forest", "forest", "mountain", "mountain", "mountain"], animals: ["hawk", "elk"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-36.webp' },
  { id: 37, edges: ["prairie", "prairie", "prairie", "mountain", "mountain", "mountain"], animals: ["salmon", "bear", "fox"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-37.webp' },
  { id: 38, edges: ["wetland", "wetland", "wetland", "prairie", "prairie", "prairie"], animals: ["salmon", "hawk", "fox"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-38.webp' },
  { id: 39, edges: ["wetland", "wetland", "wetland", "mountain", "mountain", "mountain"], animals: ["fox", "bear", "hawk"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-39.webp' },
  { id: 40, edges: ["mountain", "mountain", "mountain", "river", "river", "river"], animals: ["hawk", "elk"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-40.webp' },
  { id: 41, edges: ["wetland", "wetland", "wetland", "forest", "forest", "forest"], animals: ["salmon", "elk", "hawk"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-41.webp' },
  { id: 42, edges: ["mountain", "mountain", "mountain", "river", "river", "river"], animals: ["salmon", "bear", "hawk"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-42.webp' },
  { id: 43, edges: ["prairie", "prairie", "prairie", "forest", "forest", "forest"], animals: ["elk", "salmon"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-43.webp' },
  { id: 44, edges: ["wetland", "wetland", "wetland", "mountain", "mountain", "mountain"], animals: ["bear", "salmon"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-44.webp' },
  { id: 45, edges: ["forest", "forest", "forest", "mountain", "mountain", "mountain"], animals: ["hawk", "elk", "bear"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-45.webp' },
  { id: 46, edges: ["wetland", "wetland", "wetland", "mountain", "mountain", "mountain"], animals: ["elk", "fox"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-46.webp' },
  { id: 47, edges: ["wetland", "wetland", "wetland", "prairie", "prairie", "prairie"], animals: ["elk", "salmon"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-47.webp' },
  { id: 48, edges: ["river", "river", "river", "prairie", "prairie", "prairie"], animals: ["salmon", "bear", "fox"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-48.webp' },
  { id: 49, edges: ["river", "river", "river", "wetland", "wetland", "wetland"], animals: ["salmon", "bear", "hawk"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-49.webp' },
  { id: 50, edges: ["prairie", "prairie", "prairie", "forest", "forest", "forest"], animals: ["elk", "fox"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-50.webp' },
  { id: 51, edges: ["wetland", "wetland", "wetland", "forest", "forest", "forest"], animals: ["elk", "hawk"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-51.webp' },
  { id: 52, edges: ["river", "river", "river", "prairie", "prairie", "prairie"], animals: ["elk", "hawk"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-52.webp' },
  { id: 53, edges: ["river", "river", "river", "wetland", "wetland", "wetland"], animals: ["fox", "salmon"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-53.webp' },
  { id: 54, edges: ["prairie", "prairie", "prairie", "mountain", "mountain", "mountain"], animals: ["bear", "salmon"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-54.webp' },
  { id: 55, edges: ["prairie", "prairie", "prairie", "prairie", "prairie", "prairie"], animals: ["elk"], keystone: true, count: 2, image: '/assets/cascadia/tiles/tile-55.webp' },
  { id: 56, edges: ["prairie", "prairie", "prairie", "forest", "forest", "forest"], animals: ["salmon", "elk", "fox"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-56.webp' },
  { id: 57, edges: ["forest", "forest", "forest", "forest", "forest", "forest"], animals: ["bear"], keystone: true, count: 2, image: '/assets/cascadia/tiles/tile-57.webp' },
  { id: 58, edges: ["wetland", "wetland", "wetland", "forest", "forest", "forest"], animals: ["elk", "salmon"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-58.webp' },
  { id: 59, edges: ["wetland", "wetland", "wetland", "wetland", "wetland", "wetland"], animals: ["hawk"], keystone: true, count: 1, image: '/assets/cascadia/tiles/tile-59.webp' },
  { id: 60, edges: ["river", "river", "river", "river", "river", "river"], animals: ["hawk"], keystone: true, count: 2, image: '/assets/cascadia/tiles/tile-60.webp' },
  { id: 61, edges: ["prairie", "prairie", "prairie", "forest", "forest", "forest"], animals: ["bear", "fox"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-61.webp' },
  { id: 62, edges: ["river", "river", "river", "wetland", "wetland", "wetland"], animals: ["salmon", "hawk"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-62.webp' },
  { id: 63, edges: ["wetland", "wetland", "wetland", "prairie", "prairie", "prairie"], animals: ["fox", "hawk"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-63.webp' },
  { id: 64, edges: ["river", "river", "river", "forest", "forest", "forest"], animals: ["bear", "salmon"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-64.webp' },
  { id: 65, edges: ["river", "river", "river", "wetland", "wetland", "wetland"], animals: ["fox", "hawk"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-65.webp' },
  { id: 66, edges: ["mountain", "mountain", "mountain", "river", "river", "river"], animals: ["salmon", "bear"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-66.webp' },
  { id: 67, edges: ["forest", "forest", "forest", "mountain", "mountain", "mountain"], animals: ["fox", "elk", "bear"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-67.webp' },
  { id: 68, edges: ["wetland", "wetland", "wetland", "forest", "forest", "forest"], animals: ["bear", "salmon"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-68.webp' },
  { id: 69, edges: ["prairie", "prairie", "prairie", "mountain", "mountain", "mountain"], animals: ["elk", "salmon"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-69.webp' },
  { id: 70, edges: ["prairie", "prairie", "prairie", "mountain", "mountain", "mountain"], animals: ["hawk", "elk"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-70.webp' },
  { id: 71, edges: ["river", "river", "river", "prairie", "prairie", "prairie"], animals: ["fox", "bear"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-71.webp' },
  { id: 72, edges: ["wetland", "wetland", "wetland", "mountain", "mountain", "mountain"], animals: ["salmon", "elk", "bear"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-72.webp' },
  { id: 73, edges: ["mountain", "mountain", "mountain", "river", "river", "river"], animals: ["salmon", "hawk"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-73.webp' },
  { id: 74, edges: ["river", "river", "river", "prairie", "prairie", "prairie"], animals: ["fox", "hawk"], keystone: false, count: 1, image: '/assets/cascadia/tiles/tile-74.webp' },
];

/** What every animal wants on its card, and what that is worth. */
export const SCORING_CARDS: readonly ScoringCardDef[] = [
  // Bears
  { animal: 'bear', variant: 'A', wish: 'Bears want to live in pairs, with no third bear next to them.', points: [['1 pair', 4], ['2 pairs', 11], ['3 pairs', 19], ['4 pairs', 27]], image: '/assets/cascadia/cards/card-00.webp' },
  { animal: 'bear', variant: 'B', wish: 'Bears want to live in threes: exactly three side by side.', points: [['each group of 3', 10]], image: '/assets/cascadia/cards/card-01.webp' },
  { animal: 'bear', variant: 'C', wish: 'Bears want to live alone, in pairs or in threes.', points: [['1 alone', 2], ['a pair', 5], ['a group of 3', 8], ['all three kinds: extra', 3]], image: '/assets/cascadia/cards/card-02.webp' },
  { animal: 'bear', variant: 'D', wish: 'Bears want to live in groups of two, three or four.', points: [['a pair', 5], ['a group of 3', 8], ['a group of 4', 13]], image: '/assets/cascadia/cards/card-04.webp' },
  { animal: 'bear', variant: 'intermediate', wish: 'Bears want groups that are all the same size. Only your best size counts.', points: [['each bear alone', 2], ['each pair', 5], ['each group of 3', 9], ['each group of 4', 13]], image: '/assets/cascadia/cards/card-03.webp' },
  // Elk
  { animal: 'elk', variant: 'A', wish: 'Elk want to stand side by side in a straight line, up to four.', points: [['1 elk', 2], ['2 in a line', 5], ['3 in a line', 9], ['4 in a line', 13]], image: '/assets/cascadia/cards/card-05.webp' },
  { animal: 'elk', variant: 'B', wish: 'Elk want to stand close together: a pair, a triangle or a diamond.', points: [['1 elk', 2], ['a pair', 5], ['a triangle of 3', 9], ['a diamond of 4', 13]], image: '/assets/cascadia/cards/card-06.webp' },
  { animal: 'elk', variant: 'C', wish: 'Elk want to live in big herds, in any shape.', points: [['1 elk', 2], ['2', 4], ['3', 7], ['4', 10], ['5', 14], ['6', 18], ['7', 23], ['8', 28]], image: '/assets/cascadia/cards/card-07.webp' },
  { animal: 'elk', variant: 'D', wish: 'Elk want to stand in a circle around one tile.', points: [['1 elk', 2], ['2', 5], ['3', 8], ['4', 12], ['5', 16], ['the full circle of 6', 21]], image: '/assets/cascadia/cards/card-08.webp' },
  { animal: 'elk', variant: 'intermediate', wish: 'Elk want to stand in pairs that all point the same way.', points: [['1 pair', 5], ['2 pairs', 12], ['3 pairs', 20], ['4 pairs', 29]], image: '/assets/cascadia/cards/card-09.webp' },
  // Salmon
  { animal: 'salmon', variant: 'A', wish: 'Salmon want to swim in a chain. A salmon that touches three others spoils it.', points: [['1 salmon', 2], ['2', 5], ['3', 8], ['4', 12], ['5', 16], ['6', 20], ['7', 25]], image: '/assets/cascadia/cards/card-10.webp' },
  { animal: 'salmon', variant: 'B', wish: 'Salmon want to swim in short chains. A salmon that touches three others spoils it.', points: [['1 salmon', 2], ['2', 4], ['3', 9], ['4', 11], ['5', 17]], image: '/assets/cascadia/cards/card-11.webp' },
  { animal: 'salmon', variant: 'C', wish: 'Salmon want to swim in chains of three to five. A salmon that touches three others spoils it.', points: [['3 salmon', 10], ['4', 12], ['5', 15]], image: '/assets/cascadia/cards/card-12.webp' },
  { animal: 'salmon', variant: 'D', wish: 'Salmon want to swim in a chain of three or more, with other animals beside it.', points: [['each salmon in the chain', 1], ['each other animal beside it', 1]], image: '/assets/cascadia/cards/card-14.webp' },
  { animal: 'salmon', variant: 'intermediate', wish: 'Salmon want to swim in a chain of three or more, with groups of other animals beside it.', points: [['1 animal beside it', 1], ['a group of 2', 3], ['a group of 3 or more', 5]], image: '/assets/cascadia/cards/card-13.webp' },
  // Fox
  { animal: 'fox', variant: 'A', wish: 'A fox wants many different animals around it. Another fox counts too.', points: [['each kind of animal next to it', 1]], image: '/assets/cascadia/cards/card-15.webp' },
  { animal: 'fox', variant: 'B', wish: 'A fox wants pairs of other animals around it, such as two bears and two elk.', points: [['1 pair', 3], ['2 different pairs', 5], ['3 different pairs', 7]], image: '/assets/cascadia/cards/card-16.webp' },
  { animal: 'fox', variant: 'C', wish: 'A fox wants many animals of one kind around it, but no foxes.', points: [['each animal of the kind it has most of', 1]], image: '/assets/cascadia/cards/card-17.webp' },
  { animal: 'fox', variant: 'D', wish: 'Two foxes side by side want pairs of other animals around them.', points: [['1 pair around them', 5], ['2 different pairs', 7], ['3', 9], ['4', 11]], image: '/assets/cascadia/cards/card-18.webp' },
  { animal: 'fox', variant: 'intermediate', wish: 'A fox wants different animals around it, best two of each kind. Foxes do not count.', points: [['1 of a kind', 1], ['2 or more of a kind', 2]], image: '/assets/cascadia/cards/card-19.webp' },
  // Hawk
  { animal: 'hawk', variant: 'A', wish: 'Hawks want to be alone, with no other hawk next to them.', points: [['1 hawk', 2], ['2', 5], ['3', 8], ['4', 11], ['5', 14], ['6', 18], ['7', 22], ['8', 26]], image: '/assets/cascadia/cards/card-20.webp' },
  { animal: 'hawk', variant: 'B', wish: 'Hawks want to see another hawk in a straight line, but none next to them.', points: [['2 hawks', 5], ['3', 9], ['4', 12], ['5', 16], ['6', 20], ['7', 24], ['8', 28]], image: '/assets/cascadia/cards/card-23.webp' },
  { animal: 'hawk', variant: 'C', wish: 'Hawks want to see each other in a straight line, with some space between them.', points: [['each line between two hawks', 3]], image: '/assets/cascadia/cards/card-24.webp' },
  { animal: 'hawk', variant: 'D', wish: 'Two hawks want to see each other in a straight line, with different animals between them.', points: [['1 kind of animal between them', 4], ['2 kinds', 7], ['3 kinds', 9]], image: '/assets/cascadia/cards/card-21.webp' },
  { animal: 'hawk', variant: 'intermediate', wish: 'Hawks want to live at the edge of your land, next to empty spaces.', points: [['3 empty spaces', 2], ['6', 4], ['9', 7], ['12', 10], ['16', 14], ['20', 18], ['25', 22], ['30', 27]], image: '/assets/cascadia/cards/card-22.webp' },
];

const FAMILY_POINTS: ScoringCardDef['points'] = [['1 alone', 2], ['2 together', 5], ['3 or more', 9]];

export function getScoringCard(animal: Animal, variant: ScoringVariant): ScoringCardDef {
  if (variant === 'family') {
    return { animal, variant, wish: 'Animals of one kind want to be together.', points: FAMILY_POINTS, image: '/assets/cascadia/cards/card-25.webp' };
  }
  return SCORING_CARDS.find((c) => c.animal === animal && c.variant === variant) ?? SCORING_CARDS[0];
}
