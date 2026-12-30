import { cryptoFloat, shuffleArray } from '../../hub/random';
import {
  AnimalType,
  BuildingType,
  EstateHexDef,
  EstateMapDef,
  GoodsColor,
  GoodsTile,
  HexTile,
  PhaseLetter,
  ShieldKind,
  ShieldTile,
  TileCategory,
  TileKind,
  CobExpansions,
} from './types';

export const PHASE_LETTERS: PhaseLetter[] = ['A', 'B', 'C', 'D', 'E'];

export const PHASE_COMPLETION_BONUS: Record<PhaseLetter, number> = {
  A: 10,
  B: 8,
  C: 6,
  D: 4,
  E: 2,
};

/** Triangular region completion VP: 1->1, 2->3, 3->6, 4->10, 5->15, 6->21, 7->28, 8->36 */
export function getRegionSizeVp(size: number): number {
  return (size * (size + 1)) / 2;
}

export function getColorBonusVp(playerCount: number, size: 'large' | 'small'): number {
  if (playerCount <= 2) return size === 'large' ? 5 : 2;
  if (playerCount === 3) return size === 'large' ? 6 : 3;
  return size === 'large' ? 7 : 4;
}

export const PLAYER_COLORS = ['#ef4444', '#38bdf8', '#facc15', '#c084fc'];

export interface CategoryMeta {
  id: TileKind;
  name: string;
  shortName: string;
  fill: string;
  stroke: string;
  bgTint: string;
  textColor: string;
  summary: string;
}

export const CATEGORY_META: Record<TileKind, CategoryMeta> = {
  inn: {
    id: 'inn',
    name: 'Inn',
    shortName: 'Inn',
    fill: '#e8dc94',
    stroke: '#fef9c3',
    bgTint: 'rgba(232, 220, 148, 0.3)',
    textColor: '#fef9c3',
    summary:
      'It fits on any empty space with your number. When you fill its area, the area counts as one space bigger (8 at most). Only one inn in each area.',
  },
  castle: {
    id: 'castle',
    name: 'Castle',
    shortName: 'Castle',
    fill: '#166534',
    stroke: '#4ade80',
    bgTint: 'rgba(22, 101, 52, 0.35)',
    textColor: '#86efac',
    summary: 'When you place it: take one extra action at once, with any number you like.',
  },
  mine: {
    id: 'mine',
    name: 'Mine',
    shortName: 'Mine',
    fill: '#475569',
    stroke: '#cbd5e1',
    bgTint: 'rgba(71, 85, 105, 0.4)',
    textColor: '#e2e8f0',
    summary: 'After every phase, each of your mines gives you 1 silver.',
  },
  ship: {
    id: 'ship',
    name: 'Ship',
    shortName: 'Ship',
    fill: '#1d4ed8',
    stroke: '#60a5fa',
    bgTint: 'rgba(29, 78, 216, 0.35)',
    textColor: '#93c5fd',
    summary: 'When you place it: take all goods from one depot, and move one step ahead in the turn order.',
  },
  animal: {
    id: 'animal',
    name: 'Animals',
    shortName: 'Pasture',
    fill: '#65a30d',
    stroke: '#bef264',
    bgTint: 'rgba(101, 163, 13, 0.32)',
    textColor: '#d9f99d',
    summary:
      'When you place it: you get 1 point for each animal on it, and again for each animal of the same kind already in the same pasture.',
  },
  building: {
    id: 'building',
    name: 'Building',
    shortName: 'Building',
    fill: '#c29b61',
    stroke: '#fde68a',
    bgTint: 'rgba(194, 155, 97, 0.28)',
    textColor: '#fde68a',
    summary: 'Each building has its own bonus when you place it. Two equal buildings cannot stand in the same town.',
  },
  knowledge: {
    id: 'knowledge',
    name: 'Yellow tile',
    shortName: 'Yellow',
    fill: '#ca8a04',
    stroke: '#fef08a',
    bgTint: 'rgba(202, 138, 4, 0.3)',
    textColor: '#fef08a',
    summary: 'Each yellow tile helps you for the rest of the match, or gives you points at the end.',
  },
};

/** What a group of connected spaces of one color is called, all spaces of that color, and what goes there. */
export const AREA_WORDS: Record<TileCategory, { one: string; all: string; color: string; tile: string }> = {
  castle: { one: 'castle area', all: 'castle spaces', color: 'red', tile: 'a castle' },
  mine: { one: 'mine area', all: 'mine spaces', color: 'gray', tile: 'a mine' },
  ship: { one: 'river', all: 'river spaces', color: 'blue', tile: 'a ship' },
  animal: { one: 'pasture', all: 'pastures', color: 'green', tile: 'an animal tile' },
  building: { one: 'town', all: 'building spaces', color: 'beige', tile: 'a building' },
  knowledge: { one: 'yellow area', all: 'yellow spaces', color: 'yellow', tile: 'a yellow tile' },
};

export interface BuildingMeta {
  id: BuildingType;
  name: string;
  shortName: string;
  roofColor: string;
  summary: string;
}

export const BUILDING_META: Record<BuildingType, BuildingMeta> = {
  warehouse: {
    id: 'warehouse',
    name: 'Warehouse',
    shortName: 'Warehouse',
    roofColor: '#ea580c',
    summary: 'When you place it: sell all goods of one kind from your storage, without a die.',
  },
  workshop: {
    id: 'workshop',
    name: 'Workshop',
    shortName: 'Workshop',
    roofColor: '#d97706',
    summary: 'When you place it: take any building from the depots into your storage, for free.',
  },
  church: {
    id: 'church',
    name: 'Church',
    shortName: 'Church',
    roofColor: '#7c3aed',
    summary: 'When you place it: take any castle, mine or yellow tile from the depots into your storage, for free.',
  },
  market: {
    id: 'market',
    name: 'Market',
    shortName: 'Market',
    roofColor: '#0284c7',
    summary: 'When you place it: take any ship or animal tile from the depots into your storage, for free.',
  },
  boarding_house: {
    id: 'boarding_house',
    name: 'Boarding House',
    shortName: 'Board. House',
    roofColor: '#16a34a',
    summary: 'When you place it: you get 4 workers.',
  },
  bank: {
    id: 'bank',
    name: 'Bank',
    shortName: 'Bank',
    roofColor: '#eab308',
    summary: 'When you place it: you get 2 silver.',
  },
  city_hall: {
    id: 'city_hall',
    name: 'City Hall',
    shortName: 'City Hall',
    roofColor: '#dc2626',
    summary: 'When you place it: place one more tile from your storage at once, whatever its number.',
  },
  watchtower: {
    id: 'watchtower',
    name: 'Watchtower',
    shortName: 'Watchtower',
    roofColor: '#0f766e',
    summary: 'When you place it: you get 4 points.',
  },
  white_castle: {
    id: 'white_castle',
    name: 'White Castle',
    shortName: 'White Castle',
    roofColor: '#475569',
    summary: 'When you place it: take one extra action with the number of the white die. Workers can change it.',
  },
  crane: {
    id: 'crane',
    name: 'Crane',
    shortName: 'Crane',
    roofColor: '#92400e',
    summary:
      'When you place it: use the bonus of any building. At the end it also counts as one building of your choice for your yellow tiles.',
  },
};

export const ALL_BUILDINGS: BuildingType[] = [
  'warehouse',
  'workshop',
  'church',
  'market',
  'boarding_house',
  'bank',
  'city_hall',
  'watchtower',
];

export interface AnimalMeta {
  id: AnimalType;
  name: string;
  color: string;
  accent: string;
}

export const ANIMAL_META: Record<AnimalType, AnimalMeta> = {
  chicken: { id: 'chicken', name: 'Goats', color: '#ea580c', accent: '#fed7aa' },
  sheep: { id: 'sheep', name: 'Sheep', color: '#f8fafc', accent: '#cbd5e1' },
  pig: { id: 'pig', name: 'Pigs', color: '#f472b6', accent: '#fbcfe8' },
  cow: { id: 'cow', name: 'Cattle', color: '#9a3412', accent: '#fef3c7' },
  goose: { id: 'goose', name: 'Geese', color: '#f1f5f9', accent: '#fdba74' },
};

export interface GoodsMeta {
  colorIndex: 1 | 2 | 3 | 4 | 5 | 6;
  name: string;
  fill: string;
  stroke: string;
}

export const GOODS_META: Record<1 | 2 | 3 | 4 | 5 | 6, GoodsMeta> = {
  1: { colorIndex: 1, name: 'Jewels (1)', fill: '#be185d', stroke: '#fbcfe8' },
  2: { colorIndex: 2, name: 'Grapes (2)', fill: '#6d28d9', stroke: '#ddd6fe' },
  3: { colorIndex: 3, name: 'Honey (3)', fill: '#d97706', stroke: '#fde68a' },
  4: { colorIndex: 4, name: 'Wine (4)', fill: '#1d4ed8', stroke: '#bfdbfe' },
  5: { colorIndex: 5, name: 'Linen (5)', fill: '#0f766e', stroke: '#99f6e4' },
  6: { colorIndex: 6, name: 'Spices (6)', fill: '#991b1b', stroke: '#fecaca' },
};

/** "wine", for the middle of a sentence. With a number: "3 jewels", "1 jewel". */
export function goodsWord(color: GoodsColor, n?: number): string {
  const word = GOODS_META[color].name.replace(/ \(\d\)$/, '').toLowerCase();
  return n === undefined ? word : `${n} ${n === 1 ? word.replace(/s$/, '') : word}`;
}

export interface KnowledgeMeta {
  id: number;
  name: string;
  kind: 'passive' | 'endgame';
  shortIconText: string;
  description: string;
  buildingTarget?: BuildingType;
}

export const KNOWLEDGE_TILES: Record<number, KnowledgeMeta> = {
  1: {
    id: 1,
    name: 'Master Builders',
    kind: 'passive',
    shortIconText: '2× Bldg',
    description: 'You may place equal buildings in the same town.',
  },
  2: {
    id: 2,
    name: 'Mining Guild',
    kind: 'passive',
    shortIconText: 'Mine+W',
    description: 'After every phase, each of your mines also gives you 1 worker.',
  },
  3: {
    id: 3,
    name: 'Merchant Charter',
    kind: 'passive',
    shortIconText: 'Sell+2$',
    description: 'Whenever you sell goods, you get 2 silver, not 1.',
  },
  4: {
    id: 4,
    name: 'Trade Caravan',
    kind: 'passive',
    shortIconText: 'Sell+W',
    description: 'Whenever you sell goods, you also get 1 worker.',
  },
  5: {
    id: 5,
    name: 'Twin Sails',
    kind: 'passive',
    shortIconText: 'Ship×2',
    description: 'When you place a ship, you may take the goods from two depots next to each other.',
  },
  6: {
    id: 6,
    name: 'Open Markets',
    kind: 'passive',
    shortIconText: 'Buy 1-6',
    description: 'Your 2 silver can also buy a tile from depots 1 to 6, not only from the Black Market.',
  },
  7: {
    id: 7,
    name: 'Animal Husbandry',
    kind: 'passive',
    shortIconText: 'Anim+1',
    description: 'Whenever your animals score, you get 1 extra point for each tile that scores.',
  },
  8: {
    id: 8,
    name: 'Master Artisans',
    kind: 'passive',
    shortIconText: 'W = ±2',
    description: 'Each worker you pay changes a die by up to 2, not only by 1.',
  },
  9: {
    id: 9,
    name: 'Architecture',
    kind: 'passive',
    shortIconText: 'Bldg ±1',
    description: 'When you place a building, you may change the die by 1 for free.',
  },
  10: {
    id: 10,
    name: 'Navigation & Grazing',
    kind: 'passive',
    shortIconText: 'Shp/An ±1',
    description: 'When you place a ship or an animal tile, you may change the die by 1 for free.',
  },
  11: {
    id: 11,
    name: 'Royal Masonry',
    kind: 'passive',
    shortIconText: 'C/M/K ±1',
    description: 'When you place a castle, a mine or a yellow tile, you may change the die by 1 for free.',
  },
  12: {
    id: 12,
    name: 'Depot Influence',
    kind: 'passive',
    shortIconText: 'Take ±1',
    description: 'When you take a tile from a depot, you may change the die by 1 for free.',
  },
  13: {
    id: 13,
    name: 'Wage Stipend',
    kind: 'passive',
    shortIconText: 'Wk+1$',
    description: 'When you use a die to get workers, you also get 1 silver.',
  },
  14: {
    id: 14,
    name: 'Labor Recruitment',
    kind: 'passive',
    shortIconText: '4 Wkrs',
    description: 'When you use a die to get workers, you get 4, not 2.',
  },
  15: {
    id: 15,
    name: 'Exotic Imports',
    kind: 'endgame',
    shortIconText: '2/Type',
    description: 'At the end: 2 points for each different kind of goods you have sold.',
  },
  16: {
    id: 16,
    name: 'Warehouse Guild',
    kind: 'endgame',
    shortIconText: '4/Whse',
    description: 'At the end: 4 points for each Warehouse in your estate.',
    buildingTarget: 'warehouse',
  },
  17: {
    id: 17,
    name: 'Border Watch',
    kind: 'endgame',
    shortIconText: '4/Twrs',
    description: 'At the end: 4 points for each Watchtower in your estate.',
    buildingTarget: 'watchtower',
  },
  18: {
    id: 18,
    name: "Carpenters' Guild",
    kind: 'endgame',
    shortIconText: '4/Wksh',
    description: 'At the end: 4 points for each Workshop in your estate.',
    buildingTarget: 'workshop',
  },
  19: {
    id: 19,
    name: 'Cathedral Tithe',
    kind: 'endgame',
    shortIconText: '4/Chrc',
    description: 'At the end: 4 points for each Church in your estate.',
    buildingTarget: 'church',
  },
  20: {
    id: 20,
    name: 'Market Square',
    kind: 'endgame',
    shortIconText: '4/Mrkt',
    description: 'At the end: 4 points for each Market in your estate.',
    buildingTarget: 'market',
  },
  21: {
    id: 21,
    name: 'Innkeepers Guild',
    kind: 'endgame',
    shortIconText: '4/BrdH',
    description: 'At the end: 4 points for each Boarding House in your estate.',
    buildingTarget: 'boarding_house',
  },
  22: {
    id: 22,
    name: 'Royal Treasury',
    kind: 'endgame',
    shortIconText: '4/Bank',
    description: 'At the end: 4 points for each Bank in your estate.',
    buildingTarget: 'bank',
  },
  23: {
    id: 23,
    name: 'Civic Pride',
    kind: 'endgame',
    shortIconText: '4/Hall',
    description: 'At the end: 4 points for each City Hall in your estate.',
    buildingTarget: 'city_hall',
  },
  24: {
    id: 24,
    name: 'Menagerie',
    kind: 'endgame',
    shortIconText: '4/Spcs',
    description: 'At the end: 4 points for each different kind of animal in your estate.',
  },
  25: {
    id: 25,
    name: 'Trade Ledger',
    kind: 'endgame',
    shortIconText: '1/Sold',
    description: 'At the end: 1 point for each goods tile you have sold.',
  },
  26: {
    id: 26,
    name: 'Royal Favor',
    kind: 'endgame',
    shortIconText: '3/Bns',
    description: 'At the end: 3 points for each bonus you have won for filling all spaces of a color.',
  },
  27: {
    id: 27,
    name: 'Bridge',
    kind: 'passive',
    shortIconText: 'Top',
    description: 'Your turn order piece always lies on top, so you go first among equals.',
  },
  28: {
    id: 28,
    name: 'Workers for Hire',
    kind: 'passive',
    shortIconText: '1$ = 2W',
    description: 'On your turn you may buy workers: 2 workers for 1 silver.',
  },
  29: {
    id: 29,
    name: 'White Castles',
    kind: 'endgame',
    shortIconText: '4/WCas',
    description: 'At the end: 4 points for each White Castle in your estate.',
    buildingTarget: 'white_castle',
  },
};

export interface ShieldMeta {
  kind: ShieldKind;
  name: string;
  endVp: number;
  description: string;
}

export const SHIELD_META: Record<ShieldKind, ShieldMeta> = {
  1: { kind: 1, name: 'Open Pastures', endVp: 12, description: 'All your pastures count as one when your animals score.' },
  2: { kind: 2, name: 'Shared Labor', endVp: 12, description: 'Whenever another player gets workers, you get just as many.' },
  3: { kind: 3, name: 'Worker Tribute', endVp: 12, description: 'You may pay to keep your shields with workers, silver, or both.' },
  4: { kind: 4, name: 'Endless Storage', endVp: 12, description: 'You can store as many tiles as you like.' },
  5: { kind: 5, name: 'Goods Fleet', endVp: 12, description: 'When you place a ship, also choose one kind of goods: you get all of it, from every depot.' },
  6: { kind: 6, name: 'Shared Yellow Tiles', endVp: 12, description: 'Choose one player. Their yellow tiles count for you, too, also the ones they place later.' },
  7: { kind: 7, name: 'Double Bonus', endVp: 8, description: 'Your bonuses for filling all spaces of a color count double.' },
  8: { kind: 8, name: 'Double Mines', endVp: 8, description: 'Your mines give you twice as much silver.' },
  9: { kind: 9, name: 'Bulk Trade', endVp: 8, description: 'You get 1 silver for each goods tile you sell, not 1 for each sale.' },
};

/** Shields laid out per Depot 1-6 for 2, 3 and 4 players */
export const SHIELDS_PER_DEPOT: Record<number, number[]> = {
  2: [1, 1, 1, 1, 1, 1],
  3: [1, 2, 1, 2, 1, 2],
  4: [2, 2, 2, 2, 2, 2],
};

/** 18 Shields: two of each of the nine abilities */
export function createShields(rng: () => number): ShieldTile[] {
  const all: ShieldTile[] = [];
  for (const kind of [1, 2, 3, 4, 5, 6, 7, 8, 9] as const) {
    for (const copy of [1, 2]) all.push({ id: `shield_${kind}_${copy}`, kind });
  }
  return shuffleArray(all, rng);
}

// === AXIAL HEX GRID HELPERS (37-HEX RADIUS-3 HEXAGON) ===
// Coordinates (q, r) where |q|<=3, |r|<=3, |q+r|<=3 -> exactly 37 hexes!
export const AXIAL_DIRS: [number, number][] = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, 0],
  [-1, 1],
  [0, 1],
];

export function hexKey(q: number, r: number): string {
  return `${q},${r}`;
}

export function getNeighborKeys(q: number, r: number): string[] {
  return AXIAL_DIRS.map(([dq, dr]) => hexKey(q + dq, r + dr));
}

interface RawHexSpec {
  q: number;
  r: number;
  c: TileCategory;
  d: 1 | 2 | 3 | 4 | 5 | 6;
  start?: boolean;
}

/** Auto-computes contiguous same-color regionIds via flood-fill so regions are ALWAYS topologically exact! */
function buildEstateMap(
  id: string,
  name: string,
  subtitle: string,
  difficulty: 'Standard' | 'Tactical',
  specs: RawHexSpec[]
): EstateMapDef {
  const byKey = new Map<string, RawHexSpec>();
  for (const s of specs) byKey.set(hexKey(s.q, s.r), s);

  const visited = new Set<string>();
  const regionMap = new Map<string, string>();
  let regionSeq = 0;

  for (const s of specs) {
    const k = hexKey(s.q, s.r);
    if (visited.has(k)) continue;
    regionSeq += 1;
    const regId = `${s.c}_${regionSeq}`;
    const queue = [s];
    visited.add(k);
    while (queue.length > 0) {
      const curr = queue.shift()!;
      const ck = hexKey(curr.q, curr.r);
      regionMap.set(ck, regId);
      for (const nk of getNeighborKeys(curr.q, curr.r)) {
        const nb = byKey.get(nk);
        if (nb && !visited.has(nk) && nb.c === curr.c) {
          visited.add(nk);
          queue.push(nb);
        }
      }
    }
  }

  const hexes: EstateHexDef[] = specs.map((s) => {
    const k = hexKey(s.q, s.r);
    return {
      id: k,
      q: s.q,
      r: s.r,
      category: s.c,
      dieValue: s.d,
      regionId: regionMap.get(k)!,
      isStartCastle: s.start,
    };
  });

  return { id, name, subtitle, difficulty, hexes };
}

/**
 * Official Castles of Burgundy 37-Hex Distribution on ALL 4 Estates:
 * 12 Buildings, 6 Ships, 6 Pastures (Animals), 6 Knowledge, 4 Castles, 3 Mines = 37 Hexes!
 */
const ESTATE_1_SPECS: RawHexSpec[] = [
  // Row r = -3 (q = 0..3)
  { q: 0, r: -3, c: 'mine', d: 1 },
  { q: 1, r: -3, c: 'animal', d: 2 },
  { q: 2, r: -3, c: 'animal', d: 5 },
  { q: 3, r: -3, c: 'castle', d: 3 },
  // Row r = -2 (q = -1..3)
  { q: -1, r: -2, c: 'knowledge', d: 4 },
  { q: 0, r: -2, c: 'knowledge', d: 3 },
  { q: 1, r: -2, c: 'animal', d: 6 },
  { q: 2, r: -2, c: 'building', d: 1 },
  { q: 3, r: -2, c: 'building', d: 4 },
  // Row r = -1 (q = -2..3)
  { q: -2, r: -1, c: 'ship', d: 2 },
  { q: -1, r: -1, c: 'building', d: 5 },
  { q: 0, r: -1, c: 'building', d: 2 },
  { q: 1, r: -1, c: 'building', d: 3 },
  { q: 2, r: -1, c: 'knowledge', d: 6 },
  { q: 3, r: -1, c: 'ship', d: 5 },
  // Row r = 0 (q = -3..3) — Center (0,0) is Starting Castle [6]
  { q: -3, r: 0, c: 'ship', d: 6 },
  { q: -2, r: 0, c: 'castle', d: 1 },
  { q: -1, r: 0, c: 'animal', d: 4 },
  { q: 0, r: 0, c: 'castle', d: 6, start: true },
  { q: 1, r: 0, c: 'knowledge', d: 1 },
  { q: 2, r: 0, c: 'ship', d: 2 },
  { q: 3, r: 0, c: 'ship', d: 3 },
  // Row r = 1 (q = -3..2)
  { q: -3, r: 1, c: 'animal', d: 3 },
  { q: -2, r: 1, c: 'animal', d: 5 },
  { q: -1, r: 1, c: 'building', d: 1 },
  { q: 0, r: 1, c: 'building', d: 4 },
  { q: 1, r: 1, c: 'building', d: 5 },
  { q: 2, r: 1, c: 'ship', d: 6 },
  // Row r = 2 (q = -3..1)
  { q: -3, r: 2, c: 'mine', d: 2 },
  { q: -2, r: 2, c: 'building', d: 6 },
  { q: -1, r: 2, c: 'building', d: 3 },
  { q: 0, r: 2, c: 'knowledge', d: 2 },
  { q: 1, r: 2, c: 'knowledge', d: 4 },
  // Row r = 3 (q = -3..0)
  { q: -3, r: 3, c: 'castle', d: 4 },
  { q: -2, r: 3, c: 'building', d: 2 },
  { q: -1, r: 3, c: 'building', d: 5 },
  { q: 0, r: 3, c: 'mine', d: 5 },
];

/** Estate #2: River — 6-Ship grand riverfront & central capital city (12B/6S/6A/6K/4C/3M) */
const ESTATE_2_SPECS: RawHexSpec[] = [
  // r = -3
  { q: 0, r: -3, c: 'ship', d: 1 },
  { q: 1, r: -3, c: 'ship', d: 3 },
  { q: 2, r: -3, c: 'ship', d: 5 },
  { q: 3, r: -3, c: 'castle', d: 2 },
  // r = -2
  { q: -1, r: -2, c: 'ship', d: 4 },
  { q: 0, r: -2, c: 'building', d: 2 },
  { q: 1, r: -2, c: 'building', d: 6 },
  { q: 2, r: -2, c: 'knowledge', d: 4 },
  { q: 3, r: -2, c: 'mine', d: 1 },
  // r = -1
  { q: -2, r: -1, c: 'ship', d: 5 },
  { q: -1, r: -1, c: 'animal', d: 1 },
  { q: 0, r: -1, c: 'building', d: 3 },
  { q: 1, r: -1, c: 'building', d: 5 },
  { q: 2, r: -1, c: 'building', d: 1 },
  { q: 3, r: -1, c: 'knowledge', d: 3 },
  // r = 0
  { q: -3, r: 0, c: 'castle', d: 6 },
  { q: -2, r: 0, c: 'animal', d: 3 },
  { q: -1, r: 0, c: 'knowledge', d: 2 },
  { q: 0, r: 0, c: 'castle', d: 6, start: true },
  { q: 1, r: 0, c: 'building', d: 4 },
  { q: 2, r: 0, c: 'animal', d: 6 },
  { q: 3, r: 0, c: 'animal', d: 2 },
  // r = 1
  { q: -3, r: 1, c: 'ship', d: 4 },
  { q: -2, r: 1, c: 'knowledge', d: 1 },
  { q: -1, r: 1, c: 'building', d: 6 },
  { q: 0, r: 1, c: 'building', d: 2 },
  { q: 1, r: 1, c: 'animal', d: 5 },
  { q: 2, r: 1, c: 'animal', d: 4 },
  // r = 2
  { q: -3, r: 2, c: 'mine', d: 5 },
  { q: -2, r: 2, c: 'building', d: 3 },
  { q: -1, r: 2, c: 'building', d: 1 },
  { q: 0, r: 2, c: 'knowledge', d: 5 },
  { q: 1, r: 2, c: 'castle', d: 3 },
  // r = 3
  { q: -3, r: 3, c: 'mine', d: 2 },
  { q: -2, r: 3, c: 'building', d: 4 },
  { q: -1, r: 3, c: 'building', d: 6 },
  { q: 0, r: 3, c: 'knowledge', d: 1 },
];

/** Estate #3: Highland Pastures — huge 6-hex connected Pasture combo & 3 Mines (12B/6S/6A/6K/4C/3M) */
const ESTATE_3_SPECS: RawHexSpec[] = [
  // r = -3
  { q: 0, r: -3, c: 'animal', d: 2 },
  { q: 1, r: -3, c: 'animal', d: 4 },
  { q: 2, r: -3, c: 'animal', d: 6 },
  { q: 3, r: -3, c: 'knowledge', d: 1 },
  // r = -2
  { q: -1, r: -2, c: 'castle', d: 5 },
  { q: 0, r: -2, c: 'animal', d: 1 },
  { q: 1, r: -2, c: 'animal', d: 3 },
  { q: 2, r: -2, c: 'animal', d: 5 },
  { q: 3, r: -2, c: 'ship', d: 2 },
  // r = -1
  { q: -2, r: -1, c: 'mine', d: 3 },
  { q: -1, r: -1, c: 'mine', d: 6 },
  { q: 0, r: -1, c: 'building', d: 5 },
  { q: 1, r: -1, c: 'building', d: 2 },
  { q: 2, r: -1, c: 'ship', d: 4 },
  { q: 3, r: -1, c: 'ship', d: 6 },
  // r = 0
  { q: -3, r: 0, c: 'knowledge', d: 1 },
  { q: -2, r: 0, c: 'building', d: 4 },
  { q: -1, r: 0, c: 'building', d: 2 },
  { q: 0, r: 0, c: 'castle', d: 6, start: true },
  { q: 1, r: 0, c: 'knowledge', d: 3 },
  { q: 2, r: 0, c: 'building', d: 1 },
  { q: 3, r: 0, c: 'castle', d: 5 },
  // r = 1
  { q: -3, r: 1, c: 'ship', d: 4 },
  { q: -2, r: 1, c: 'building', d: 6 },
  { q: -1, r: 1, c: 'building', d: 1 },
  { q: 0, r: 1, c: 'building', d: 5 },
  { q: 1, r: 1, c: 'building', d: 3 },
  { q: 2, r: 1, c: 'building', d: 5 },
  // r = 2
  { q: -3, r: 2, c: 'ship', d: 3 },
  { q: -2, r: 2, c: 'ship', d: 2 },
  { q: -1, r: 2, c: 'knowledge', d: 4 },
  { q: 0, r: 2, c: 'mine', d: 2 },
  { q: 1, r: 2, c: 'building', d: 6 },
  // r = 3
  { q: -3, r: 3, c: 'castle', d: 1 },
  { q: -2, r: 3, c: 'knowledge', d: 5 },
  { q: -1, r: 3, c: 'knowledge', d: 6 },
  { q: 0, r: 3, c: 'building', d: 4 },
];

/** Estate #4: Scholar's Abbey — 5-hex Knowledge cluster & fast Castle/Ship hub (12B/6S/6A/6K/4C/3M) */
const ESTATE_4_SPECS: RawHexSpec[] = [
  // r = -3
  { q: 0, r: -3, c: 'knowledge', d: 1 },
  { q: 1, r: -3, c: 'knowledge', d: 3 },
  { q: 2, r: -3, c: 'building', d: 5 },
  { q: 3, r: -3, c: 'building', d: 2 },
  // r = -2
  { q: -1, r: -2, c: 'knowledge', d: 5 },
  { q: 0, r: -2, c: 'knowledge', d: 2 },
  { q: 1, r: -2, c: 'castle', d: 4 },
  { q: 2, r: -2, c: 'building', d: 6 },
  { q: 3, r: -2, c: 'animal', d: 1 },
  // r = -1
  { q: -2, r: -1, c: 'building', d: 6 },
  { q: -1, r: -1, c: 'building', d: 3 },
  { q: 0, r: -1, c: 'knowledge', d: 4 },
  { q: 1, r: -1, c: 'animal', d: 2 },
  { q: 2, r: -1, c: 'animal', d: 5 },
  { q: 3, r: -1, c: 'animal', d: 3 },
  // r = 0
  { q: -3, r: 0, c: 'ship', d: 2 },
  { q: -2, r: 0, c: 'building', d: 1 },
  { q: -1, r: 0, c: 'castle', d: 5 },
  { q: 0, r: 0, c: 'castle', d: 6, start: true },
  { q: 1, r: 0, c: 'ship', d: 1 },
  { q: 2, r: 0, c: 'ship', d: 4 },
  { q: 3, r: 0, c: 'mine', d: 6 },
  // r = 1
  { q: -3, r: 1, c: 'ship', d: 5 },
  { q: -2, r: 1, c: 'ship', d: 4 },
  { q: -1, r: 1, c: 'animal', d: 6 },
  { q: 0, r: 1, c: 'building', d: 2 },
  { q: 1, r: 1, c: 'building', d: 3 },
  { q: 2, r: 1, c: 'ship', d: 5 },
  // r = 2
  { q: -3, r: 2, c: 'mine', d: 3 },
  { q: -2, r: 2, c: 'mine', d: 1 },
  { q: -1, r: 2, c: 'animal', d: 3 },
  { q: 0, r: 2, c: 'building', d: 4 },
  { q: 1, r: 2, c: 'building', d: 1 },
  // r = 3
  { q: -3, r: 3, c: 'knowledge', d: 6 },
  { q: -2, r: 3, c: 'castle', d: 2 },
  { q: -1, r: 3, c: 'building', d: 4 },
  { q: 0, r: 3, c: 'building', d: 5 },
];

/** Duchy from "The Border Posts" expansion, as printed in the official rulebook (12B/6S/6A/6K/4C/3M) */
const ESTATE_11_SPECS: RawHexSpec[] = [
  // r = -3
  { q: 0, r: -3, c: 'castle', d: 6 },
  { q: 1, r: -3, c: 'building', d: 5 },
  { q: 2, r: -3, c: 'building', d: 4 },
  { q: 3, r: -3, c: 'castle', d: 3 },
  // r = -2
  { q: -1, r: -2, c: 'knowledge', d: 2 },
  { q: 0, r: -2, c: 'knowledge', d: 1 },
  { q: 1, r: -2, c: 'knowledge', d: 6 },
  { q: 2, r: -2, c: 'knowledge', d: 5 },
  { q: 3, r: -2, c: 'knowledge', d: 4 },
  // r = -1
  { q: -2, r: -1, c: 'ship', d: 5 },
  { q: -1, r: -1, c: 'animal', d: 4 },
  { q: 0, r: -1, c: 'building', d: 3 },
  { q: 1, r: -1, c: 'building', d: 1 },
  { q: 2, r: -1, c: 'ship', d: 2 },
  { q: 3, r: -1, c: 'animal', d: 3 },
  // r = 0
  { q: -3, r: 0, c: 'building', d: 6 },
  { q: -2, r: 0, c: 'ship', d: 1 },
  { q: -1, r: 0, c: 'building', d: 2 },
  { q: 0, r: 0, c: 'building', d: 6 },
  { q: 1, r: 0, c: 'building', d: 5 },
  { q: 2, r: 0, c: 'animal', d: 4 },
  { q: 3, r: 0, c: 'mine', d: 1 },
  // r = 1
  { q: -3, r: 1, c: 'building', d: 2 },
  { q: -2, r: 1, c: 'ship', d: 5 },
  { q: -1, r: 1, c: 'building', d: 4 },
  { q: 0, r: 1, c: 'building', d: 3 },
  { q: 1, r: 1, c: 'animal', d: 1 },
  { q: 2, r: 1, c: 'mine', d: 2 },
  // r = 2
  { q: -3, r: 2, c: 'castle', d: 6 },
  { q: -2, r: 2, c: 'ship', d: 1 },
  { q: -1, r: 2, c: 'knowledge', d: 2 },
  { q: 0, r: 2, c: 'animal', d: 5 },
  { q: 1, r: 2, c: 'castle', d: 6 },
  // r = 3
  { q: -3, r: 3, c: 'mine', d: 3 },
  { q: -2, r: 3, c: 'ship', d: 4 },
  { q: -1, r: 3, c: 'animal', d: 1 },
  { q: 0, r: 3, c: 'building', d: 3 },
];

export const ESTATE_MAPS: Record<string, EstateMapDef> = {
  estate_1: buildEstateMap(
    'estate_1',
    'Classic',
    'A bit of everything. Best for your first match.',
    'Standard',
    ESTATE_1_SPECS
  ),
  estate_2: buildEstateMap(
    'estate_2',
    'River',
    'One long river, 5 spaces for ships',
    'Tactical',
    ESTATE_2_SPECS
  ),
  estate_3: buildEstateMap(
    'estate_3',
    'Pastures',
    'One large pasture, 6 spaces for animals',
    'Tactical',
    ESTATE_3_SPECS
  ),
  estate_4: buildEstateMap(
    'estate_4',
    'Abbey',
    'One large yellow area with 5 spaces',
    'Tactical',
    ESTATE_4_SPECS
  ),
  estate_11: {
    ...buildEstateMap(
      'estate_11',
      'Border Posts',
      'Expansion. Connect the 3 posts at the edge for extra points, and choose where your first castle stands.',
      'Tactical',
      ESTATE_11_SPECS
    ),
    borderPosts: [
      { q: -2, r: -2, hexIds: ['-1,-2', '-2,-1'] },
      { q: 4, r: -2, hexIds: ['3,-2', '3,-1'] },
      { q: -2, r: 4, hexIds: ['-2,3', '-1,3'] },
    ],
  },
};

export const ESTATE_LIST: EstateMapDef[] = [
  ESTATE_MAPS.estate_1,
  ESTATE_MAPS.estate_2,
  ESTATE_MAPS.estate_3,
  ESTATE_MAPS.estate_4,
  ESTATE_MAPS.estate_11,
];

// === OFFICIAL SUPPLY BAG GENERATORS ===
export function createSupplyBags(
  rng: () => number = cryptoFloat,
  expansions: CobExpansions = {}
): {
  tileBags: Record<TileCategory, HexTile[]>;
  blackTileBag: HexTile[];
  goodsBag: GoodsTile[];
} {
  let seq = 0;
  const nextId = (prefix: string) => `${prefix}_${++seq}`;

  // Official Base Game Counts:
  // Castles: 14 normal + 2 black
  const castles: HexTile[] = [];
  for (let i = 0; i < 14; i++) castles.push({ id: nextId('castle'), category: 'castle' });

  // Mines: 10 normal + 2 black
  const mines: HexTile[] = [];
  for (let i = 0; i < 10; i++) mines.push({ id: nextId('mine'), category: 'mine' });

  // Ships: 20 normal + 6 black
  const ships: HexTile[] = [];
  for (let i = 0; i < 20; i++) ships.push({ id: nextId('ship'), category: 'ship' });

  // Animals: 24 normal + 4 black (4 species × 2×(2,3,4) roughly)
  const animalTypes: AnimalType[] = ['chicken', 'sheep', 'pig', 'cow'];
  const animals: HexTile[] = [];
  for (const at of animalTypes) {
    for (const cnt of [2, 2, 3, 3, 4, 4] as const) {
      animals.push({ id: nextId('anim'), category: 'animal', animalType: at, animalCount: cnt });
    }
  }

  // Buildings: 40 normal (5 of each of 8) + 16 black (2 of each of 8)
  const buildings: HexTile[] = [];
  for (const bt of ALL_BUILDINGS) {
    for (let i = 0; i < 5; i++) {
      buildings.push({ id: nextId('bldg'), category: 'building', buildingType: bt });
    }
  }

  // Knowledge: 20 normal + 6 black = all 26 unique Knowledge Tiles!
  const allKIds = shuffleArray(
    Array.from({ length: 26 }, (_, i) => i + 1),
    rng
  );
  const knowledge: HexTile[] = allKIds.slice(0, 20).map((kid) => ({
    id: nextId('know'),
    category: 'knowledge',
    knowledgeId: kid,
  }));

  // Black Market Bag: 2 castles, 2 mines, 6 ships, 4 animals, 16 buildings, 6 knowledge
  const blackTiles: HexTile[] = [];
  for (let i = 0; i < 2; i++) blackTiles.push({ id: nextId('b_castle'), category: 'castle', isBlackDepot: true });
  for (let i = 0; i < 2; i++) blackTiles.push({ id: nextId('b_mine'), category: 'mine', isBlackDepot: true });
  for (let i = 0; i < 6; i++) blackTiles.push({ id: nextId('b_ship'), category: 'ship', isBlackDepot: true });
  for (const at of animalTypes) {
    blackTiles.push({ id: nextId('b_anim'), category: 'animal', animalType: at, animalCount: 4, isBlackDepot: true });
  }
  for (const bt of ALL_BUILDINGS) {
    for (let i = 0; i < 2; i++) {
      blackTiles.push({ id: nextId('b_bldg'), category: 'building', buildingType: bt, isBlackDepot: true });
    }
  }
  for (const kid of allKIds.slice(20)) {
    blackTiles.push({ id: nextId('b_know'), category: 'knowledge', knowledgeId: kid, isBlackDepot: true });
  }

  // Expansion tiles are shuffled into their matching piles
  if (expansions.bonusTiles) {
    for (const kid of [27, 28]) knowledge.push({ id: nextId('know'), category: 'knowledge', knowledgeId: kid });
    blackTiles.push({ id: nextId('b_bldg'), category: 'building', buildingType: 'crane', isBlackDepot: true });
    blackTiles.push({ id: nextId('b_anim'), category: 'animal', animalType: 'goose', animalCount: 2, isBlackDepot: true });
  }
  if (expansions.whiteCastles) {
    for (let i = 0; i < 6; i++) buildings.push({ id: nextId('bldg'), category: 'building', buildingType: 'white_castle' });
    for (let i = 0; i < 2; i++) blackTiles.push({ id: nextId('b_bldg'), category: 'building', buildingType: 'white_castle', isBlackDepot: true });
    knowledge.push({ id: nextId('know'), category: 'knowledge', knowledgeId: 29 });
  }

  // Goods Bag: 7 of each color 1..6 = 42 Goods tiles
  const goods: GoodsTile[] = [];
  for (const c of [1, 2, 3, 4, 5, 6] as const) {
    for (let i = 0; i < 7; i++) {
      goods.push({ id: nextId('good'), colorIndex: c });
    }
  }

  return {
    tileBags: {
      castle: shuffleArray(castles, rng),
      mine: shuffleArray(mines, rng),
      ship: shuffleArray(ships, rng),
      animal: shuffleArray(animals, rng),
      building: shuffleArray(buildings, rng),
      knowledge: shuffleArray(knowledge, rng),
    },
    blackTileBag: shuffleArray(blackTiles, rng),
    goodsBag: shuffleArray(goods, rng),
  };
}

/**
 * Official Castles of Burgundy depot slot composition scaled cleanly for 2P / 3P / 4P:
 * - 2P draws first 2 per depot (12/phase: 3 Bldg, 2 Anim, 2 Ship, 3 Know, 1 Castle, 1 Mine)
 * - 3P draws first 3 per depot (18/phase: 4 Bldg, 3 Anim, 3 Ship, 4 Know, 2 Castle, 2 Mine)
 * - 4P draws all 4 per depot (24/phase: 8 Bldg, 4 Anim, 4 Ship, 4 Know, 2 Castle, 2 Mine)
 * Every single supply bag lasts all 5 Phases (A–E) with zero premature depletion!
 */
export const DEPOT_CATEGORY_RECIPES: Record<1 | 2 | 3 | 4 | 5 | 6, TileCategory[]> = {
  1: ['building', 'ship', 'animal', 'building'],
  2: ['building', 'castle', 'ship', 'animal'],
  3: ['knowledge', 'mine', 'building', 'building'],
  4: ['animal', 'ship', 'knowledge', 'building'],
  5: ['building', 'knowledge', 'castle', 'ship'],
  6: ['animal', 'knowledge', 'mine', 'building'],
};
