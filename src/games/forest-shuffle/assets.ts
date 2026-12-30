import { cardOf } from './data';
import type { DwellerTag, TreeSymbol } from './types';

export const FS_ASSETS = {
  tabletop: '/assets/forest-shuffle/bg-tabletop.webp',
  cover: '/assets/hub/cover-forest-shuffle.webp',
  clearingBoard: '/assets/forest-shuffle/clearing-board.webp',
  cardBack: '/assets/forest-shuffle/card-back.webp',
};

export const FS_SEAT_COLORS = ['#22c55e', '#f59e0b', '#38bdf8', '#f472b6', '#a855f7'] as const;

/** A printed symbol, cut out of a card: which card, and where on it the middle of the symbol is. */
export interface Print {
  image: string;
  x: number;
  y: number;
}

const on = (id: string, x: number, y: number): Print => ({ image: cardOf(id).image, x, y });

/** The leaf at the top right of a card, with its printed color. */
export const LEAVES: Readonly<Record<TreeSymbol, Print & { color: string }>> = {
  Beech: { ...on('base-4-14', 250, 29), color: '#2c4d23' },
  Birch: { ...on('base-3-39', 250, 29), color: '#4db937' },
  'Douglas Fir': { ...on('base-3-32', 250, 29), color: '#b2c1dc' },
  'Horse Chestnut': { ...on('base-3-55', 250, 29), color: '#f47315' },
  Linden: { ...on('base_linden-12-4', 250, 29), color: '#eec70c' },
  Oak: { ...on('base-3-31', 250, 29), color: '#bd751d' },
  'Silver Fir': { ...on('base-3-43', 250, 29), color: '#2d6682' },
  Sycamore: { ...on('base-3-16', 250, 29), color: '#b01d26' },
  'European Larch': { ...on('alpine-18-0', 253, 29), color: '#7b67ab' },
  'Stone Pine': { ...on('alpine-18-1', 250, 29), color: '#d98ebb' },
};

export const TAGS: Readonly<Record<DwellerTag, Print & { label: string }>> = {
  Tree: { ...on('base-4-14', 28, 320), label: 'Tree' },
  Shrub: { ...on('woodland-19-0', 27, 318), label: 'Shrub' },
  Bird: { ...on('base-2-9', 28, 129), label: 'Bird' },
  Butterfly: { ...on('base-2-5', 27, 120), label: 'Butterfly' },
  Insect: { ...on('base-2-5', 27, 89), label: 'Insect' },
  Plant: { ...on('base-2661-51', 28, 331), label: 'Plant' },
  Mushroom: { ...on('base-2-5', 27, 330), label: 'Mushroom' },
  Amphibian: { ...on('base-2661-55', 28, 323), label: 'Amphibian' },
  Bat: { ...on('base-2661-27', 28, 270), label: 'Bat' },
  Paw: { ...on('base-2661-55', 28, 130), label: 'Pawed animal' },
  Hoof: { ...on('base-2661-7', 28, 234), label: 'Hoofed animal' },
  Deer: { ...on('base-2661-7', 28, 265), label: 'Deer' },
  Alps: { ...on('alpine-18-13', 27, 62), label: 'From the Alps' },
  Woodland: { ...on('woodland-19-0', 27, 289), label: 'From the woodland edge' },
};

export const ACORN: Print = on('base-2661-55', 68, 174);
