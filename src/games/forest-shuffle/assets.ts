import type { DwellerTag, TreeSymbol } from './types';

export const FS_ASSETS = {
  tabletop: '/assets/forest-shuffle/bg-tabletop.webp',
  cover: '/assets/hub/cover-forest-shuffle.webp',
  clearingBoard: '/assets/forest-shuffle/clearing-board.webp',
  cardBack: '/assets/forest-shuffle/card-back.webp',
  caveBack: '/assets/forest-shuffle/cards/caves/cave-back.webp',
};

export const TREE_SYMBOL_COLOR: Record<TreeSymbol, string> = {
  Beech: '#65a30d',
  Birch: '#94a3b8',
  'Douglas Fir': '#0f766e',
  'Horse Chestnut': '#c2410c',
  Linden: '#16a34a',
  Oak: '#a16207',
  'Silver Fir': '#0284c7',
  Sycamore: '#dc2626',
  'European Larch': '#eab308',
  'Stone Pine': '#4f46e5',
  Other: '#6b7280',
};

export const TAG_LABEL: Record<DwellerTag, string> = {
  Tree: 'Tree',
  Shrub: 'Shrub',
  Bat: 'Bat',
  Deer: 'Deer',
  Hoof: 'Hoofed',
  Paw: 'Pawed',
  Bird: 'Bird',
  Insect: 'Insect',
  Butterfly: 'Butterfly',
  Amphibian: 'Amphibian',
  Plant: 'Plant',
  Mushroom: 'Mushroom',
  Alps: 'Alps',
  Woodland: 'Woodland',
};

export const FS_SEAT_COLORS = ['#22c55e', '#f59e0b', '#38bdf8', '#f472b6', '#a855f7'] as const;
