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

export const SCORING_CARDS: readonly ScoringCardDef[] = [
  // Bears
  { animal: 'bear', variant: 'A', title: 'Mating Pairs', shortRule: 'Score for total pairs of adjacent Bears with no other Bears next to them: 1→4, 2→11, 3→19, 4+→27.', image: '/assets/cascadia/cards/card-00.webp' },
  { animal: 'bear', variant: 'B', title: 'Mother & Cubs', shortRule: 'Score 10 pts for each group of exactly 3 Bears with no other Bears adjacent.', image: '/assets/cascadia/cards/card-01.webp' },
  { animal: 'bear', variant: 'C', title: 'Families', shortRule: 'Score per isolated group of Bears: size 1→2, 2→5, 3→8. +3 bonus if you have all 3 sizes (groups of 4+ score 0).', image: '/assets/cascadia/cards/card-02.webp' },
  { animal: 'bear', variant: 'D', title: 'Big Groups', shortRule: 'Score per isolated group of Bears: size 2→5, 3→8, 4→13 (1 or 5+ score 0).', image: '/assets/cascadia/cards/card-04.webp' },
  { animal: 'bear', variant: 'intermediate', title: 'Equal Groups', shortRule: 'Choose one group size (1, 2, 3, or 4) and score only isolated Bear groups of that exact size: 1→2, 2→5, 3→9, 4→13.', image: '/assets/cascadia/cards/card-03.webp' },
  // Elk
  { animal: 'elk', variant: 'A', title: 'Lines', shortRule: 'Score for each straight line of Elk (each Elk scores in at most 1 line): 1→2, 2→5, 3→9, 4+→13.', image: '/assets/cascadia/cards/card-05.webp' },
  { animal: 'elk', variant: 'B', title: 'Formations', shortRule: 'Score for non-overlapping exact formations: 1→2, pair→5, triangle of 3→9, diamond/fan of 4→13.', image: '/assets/cascadia/cards/card-06.webp' },
  { animal: 'elk', variant: 'C', title: 'Herds', shortRule: 'Score per connected group of Elk of any shape: 1→2, 2→4, 3→7, 4→10, 5→14, 6→18, 7→23, 8+→28.', image: '/assets/cascadia/cards/card-07.webp' },
  { animal: 'elk', variant: 'D', title: 'Rings', shortRule: 'Score per Elk group arranged in a circular ring around one center hex: 1→2, 2→5, 3→8, 4→12, 5→16, 6→21.', image: '/assets/cascadia/cards/card-08.webp' },
  { animal: 'elk', variant: 'intermediate', title: 'Oriented Pairs', shortRule: 'Score for pairs of adjacent Elk that all share the same axis orientation: 1→5, 2→12, 3→20, 4+→29.', image: '/assets/cascadia/cards/card-09.webp' },
  // Salmon
  { animal: 'salmon', variant: 'A', title: 'Long Run', shortRule: 'Valid run: each Salmon touches ≤2 other Salmon and no other Salmon touch the run. 1→2, 2→5, 3→8, 4→12, 5→16, 6→20, 7+→25.', image: '/assets/cascadia/cards/card-10.webp' },
  { animal: 'salmon', variant: 'B', title: 'Short Run', shortRule: 'Valid run (≤2 Salmon neighbors each): 1→2, 2→4, 3→9, 4→11, 5+→17.', image: '/assets/cascadia/cards/card-11.webp' },
  { animal: 'salmon', variant: 'C', title: 'Families', shortRule: 'Valid runs of 3→10, 4→12, 5+→15 (runs of 1–2 score 0).', image: '/assets/cascadia/cards/card-12.webp' },
  { animal: 'salmon', variant: 'D', title: 'Surrounded', shortRule: 'For each valid run of 3+ Salmon, score 1 pt per Salmon in the run + 1 pt per adjacent non-Salmon animal token.', image: '/assets/cascadia/cards/card-14.webp' },
  { animal: 'salmon', variant: 'intermediate', title: 'Gathering', shortRule: 'For each valid run of 3+ Salmon, score for each adjacent animal type count: 1→1, 2→3, 3+→5.', image: '/assets/cascadia/cards/card-13.webp' },
  // Fox
  { animal: 'fox', variant: 'A', title: 'Nearby Animals', shortRule: 'For each Fox, score 1 pt per unique adjacent animal species (Foxes count): 1..5.', image: '/assets/cascadia/cards/card-15.webp' },
  { animal: 'fox', variant: 'B', title: 'Nearby Pairs', shortRule: 'For each Fox, count unique adjacent pairs of non-Fox animals: 1 pair→3, 2 pairs→5, 3+ pairs→7.', image: '/assets/cascadia/cards/card-16.webp' },
  { animal: 'fox', variant: 'C', title: 'Nearby Related', shortRule: 'For each Fox, score for the highest count of a single adjacent non-Fox species: 1→1, 2→2, 3→3, 4→4, 5→5, 6→6.', image: '/assets/cascadia/cards/card-17.webp' },
  { animal: 'fox', variant: 'D', title: 'Dynamic Duos', shortRule: 'For each adjacent pair of Foxes, count unique adjacent non-Fox animal pairs touching the duo: 1→5, 2→7, 3→9, 4+→11.', image: '/assets/cascadia/cards/card-18.webp' },
  { animal: 'fox', variant: 'intermediate', title: 'Nearby Diversity', shortRule: 'For each Fox, score per single (1 pt), pair (2 pts), or triple+ (2 pts) of adjacent unique non-Fox species.', image: '/assets/cascadia/cards/card-19.webp' },
  // Hawk
  { animal: 'hawk', variant: 'A', title: 'Solitary', shortRule: 'Count Hawks with NO adjacent Hawks: 1→2, 2→5, 3→8, 4→11, 5→14, 6→18, 7→22, 8+→26.', image: '/assets/cascadia/cards/card-20.webp' },
  { animal: 'hawk', variant: 'B', title: 'Connected', shortRule: 'Count isolated Hawks that have direct line-of-sight along a hex axis to another Hawk: 2→5, 3→9, 4→12, 5→16, 6→20, 7→24, 8+→28.', image: '/assets/cascadia/cards/card-23.webp' },
  { animal: 'hawk', variant: 'C', title: 'Network', shortRule: 'Score 3 pts for each direct unobstructed line-of-sight between two non-adjacent Hawks.', image: '/assets/cascadia/cards/card-24.webp' },
  { animal: 'hawk', variant: 'D', title: 'Territorial', shortRule: 'Pair up non-adjacent Hawks (each Hawk used once) and score per unique animal species strictly along the line between them: 1→4, 2→7, 3+→9.', image: '/assets/cascadia/cards/card-21.webp' },
  { animal: 'hawk', variant: 'intermediate', title: 'On the Edge', shortRule: 'Score for total unoccupied spaces (no habitat tile) adjacent to all Hawks: 3+→2, 6+→4, 9+→7, 12+→10, 16+→14, 20+→18, 25+→22, 30+→27.', image: '/assets/cascadia/cards/card-22.webp' },
];

export const FAMILY_VARIANT_CARD: ScoringCardDef = {
  animal: 'bear',
  variant: 'family',
  title: 'Family Variant',
  shortRule: 'Every animal scores per connected group of that species (any shape): size 1→2, 2→5, 3+→9.',
  image: '/assets/cascadia/cards/card-25.webp',
};

export function getScoringCard(animal: Animal, variant: ScoringVariant): ScoringCardDef {
  if (variant === 'family') return FAMILY_VARIANT_CARD;
  return SCORING_CARDS.find((c) => c.animal === animal && c.variant === variant) ?? SCORING_CARDS[0];
}
