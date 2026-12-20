import { cryptoFloat, shuffleArray } from '../../hub/random';
import {
  AnimalType,
  BuildingType,
  EstateHexDef,
  EstateMapDef,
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
      'Place it on any empty space, following the usual die and adjacency rules. It has no effect of its own, but it counts as 1 extra hex when its region is completed (8 at most). Only 1 Inn per region.',
  },
  castle: {
    id: 'castle',
    name: 'Castle',
    shortName: 'Castle',
    fill: '#166534',
    stroke: '#4ade80',
    bgTint: 'rgba(22, 101, 52, 0.35)',
    textColor: '#86efac',
    summary:
      'Immediately take 1 FREE extra action as if you had a die of ANY value (1–6)!',
  },
  mine: {
    id: 'mine',
    name: 'Silver Mine',
    shortName: 'Mine',
    fill: '#475569',
    stroke: '#cbd5e1',
    bgTint: 'rgba(71, 85, 105, 0.4)',
    textColor: '#e2e8f0',
    summary:
      'At the end of every Phase (A–E), earn +1 Silverling per Mine in your estate (+1 Worker with Knowledge #2).',
  },
  ship: {
    id: 'ship',
    name: 'Ship',
    shortName: 'Ship',
    fill: '#1d4ed8',
    stroke: '#60a5fa',
    bgTint: 'rgba(29, 78, 216, 0.35)',
    textColor: '#93c5fd',
    summary:
      'Advance 1 step on the Turn Order track (sitting on top to go earlier!) AND take all Goods tiles from 1 numbered Depot (or 2 adjacent Depots with Knowledge #5).',
  },
  animal: {
    id: 'animal',
    name: 'Pasture / Animals',
    shortName: 'Pasture',
    fill: '#65a30d',
    stroke: '#bef264',
    bgTint: 'rgba(101, 163, 13, 0.32)',
    textColor: '#d9f99d',
    summary:
      'Immediately score VP equal to the number of animals on this tile PLUS all animals of the same species already in the same connected Pasture region!',
  },
  building: {
    id: 'building',
    name: 'City Building',
    shortName: 'Building',
    fill: '#c29b61',
    stroke: '#fde68a',
    bgTint: 'rgba(194, 155, 97, 0.28)',
    textColor: '#fde68a',
    summary:
      'Immediately triggers its unique building ability once. You cannot build two identical building types in the same connected city region (unless you own Knowledge #1).',
  },
  knowledge: {
    id: 'knowledge',
    name: 'Knowledge (Monastery)',
    shortName: 'Knowledge',
    fill: '#ca8a04',
    stroke: '#fef08a',
    bgTint: 'rgba(202, 138, 4, 0.3)',
    textColor: '#fef08a',
    summary:
      'Grants either a permanent rule-bending passive ability (#1–#14) or lucrative end-of-game scoring bonuses (#15–#26).',
  },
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
    summary: 'Immediately sell ALL Goods tiles of 1 color from your storage (scoring VP + Silverling).',
  },
  workshop: {
    id: 'workshop',
    name: "Carpenter's Workshop",
    shortName: 'Workshop',
    roofColor: '#d97706',
    summary: 'Immediately take any 1 Building (beige) tile from any numbered Depot (1–6) into storage.',
  },
  church: {
    id: 'church',
    name: 'Church',
    shortName: 'Church',
    roofColor: '#7c3aed',
    summary: 'Immediately take any 1 Mine, Knowledge, or Castle tile from any numbered Depot (1–6) into storage.',
  },
  market: {
    id: 'market',
    name: 'Market',
    shortName: 'Market',
    roofColor: '#0284c7',
    summary: 'Immediately take any 1 Ship or Animal tile from any numbered Depot (1–6) into storage.',
  },
  boarding_house: {
    id: 'boarding_house',
    name: 'Boarding House',
    shortName: 'Board. House',
    roofColor: '#16a34a',
    summary: 'Immediately gain +4 Workers from the supply.',
  },
  bank: {
    id: 'bank',
    name: 'Bank',
    shortName: 'Bank',
    roofColor: '#eab308',
    summary: 'Immediately gain +2 Silverlings from the supply.',
  },
  city_hall: {
    id: 'city_hall',
    name: 'City Hall',
    shortName: 'City Hall',
    roofColor: '#dc2626',
    summary: 'Immediately place 1 additional tile from your Storage onto your Estate (ignoring die value).',
  },
  watchtower: {
    id: 'watchtower',
    name: 'Watchtower',
    shortName: 'Watchtower',
    roofColor: '#0f766e',
    summary: 'Immediately score +4 Victory Points.',
  },
  white_castle: {
    id: 'white_castle',
    name: 'White Castle',
    shortName: 'White Castle',
    roofColor: '#475569',
    summary: 'Immediately take 1 action with the value of the white die. Workers may adjust it.',
  },
  crane: {
    id: 'crane',
    name: 'Crane',
    shortName: 'Crane',
    roofColor: '#92400e',
    summary:
      'Immediately use the effect of any building. At game end it also counts as 1 building of your choice for Knowledge #16–#23 and #29.',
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
  2: { colorIndex: 2, name: 'Chalice & Grapes (2)', fill: '#6d28d9', stroke: '#ddd6fe' },
  3: { colorIndex: 3, name: 'Honey (3)', fill: '#d97706', stroke: '#fde68a' },
  4: { colorIndex: 4, name: 'Wine (4)', fill: '#1d4ed8', stroke: '#bfdbfe' },
  5: { colorIndex: 5, name: 'Linen (5)', fill: '#0f766e', stroke: '#99f6e4' },
  6: { colorIndex: 6, name: 'Spices (6)', fill: '#991b1b', stroke: '#fecaca' },
};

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
    description: 'You may place identical Building types inside the same connected city region.',
  },
  2: {
    id: 2,
    name: 'Mining Guild',
    kind: 'passive',
    shortIconText: 'Mine+W',
    description: 'At end of each Phase, gain +1 Worker per Mine in addition to Silverlings.',
  },
  3: {
    id: 3,
    name: 'Merchant Charter',
    kind: 'passive',
    shortIconText: 'Sell+2$',
    description: 'Whenever you sell Goods, gain 2 Silverlings instead of 1.',
  },
  4: {
    id: 4,
    name: 'Trade Caravan',
    kind: 'passive',
    shortIconText: 'Sell+W',
    description: 'Whenever you sell Goods, also gain +1 Worker.',
  },
  5: {
    id: 5,
    name: 'Twin Sails',
    kind: 'passive',
    shortIconText: 'Ship×2',
    description: 'When placing a Ship, you may take Goods from 2 adjacent Depots instead of 1.',
  },
  6: {
    id: 6,
    name: 'Open Markets',
    kind: 'passive',
    shortIconText: 'Buy 1-6',
    description: 'Your 2-Silverling Black Market buy may take a tile from ANY numbered Depot (1–6) as well.',
  },
  7: {
    id: 7,
    name: 'Animal Husbandry',
    kind: 'passive',
    shortIconText: 'Anim+1',
    description: 'When scoring Animals in a Pasture, score +1 extra VP per scoring Animal tile.',
  },
  8: {
    id: 8,
    name: 'Master Artisans',
    kind: 'passive',
    shortIconText: 'W = ±2',
    description: 'Each Worker spent adjusts a die value by up to ±2 (instead of ±1).',
  },
  9: {
    id: 9,
    name: 'Architecture',
    kind: 'passive',
    shortIconText: 'Bldg ±1',
    description: 'Free ±1 die adjustment when placing any Building tile onto your Estate.',
  },
  10: {
    id: 10,
    name: 'Navigation & Grazing',
    kind: 'passive',
    shortIconText: 'Shp/An ±1',
    description: 'Free ±1 die adjustment when placing any Ship or Animal tile onto your Estate.',
  },
  11: {
    id: 11,
    name: 'Royal Masonry',
    kind: 'passive',
    shortIconText: 'C/M/K ±1',
    description: 'Free ±1 die adjustment when placing any Castle, Mine, or Knowledge tile.',
  },
  12: {
    id: 12,
    name: 'Depot Influence',
    kind: 'passive',
    shortIconText: 'Take ±1',
    description: 'Free ±1 die adjustment when taking a hex tile from any numbered Depot.',
  },
  13: {
    id: 13,
    name: 'Wage Stipend',
    kind: 'passive',
    shortIconText: 'Wk+1$',
    description: 'When using a die to take Workers, also gain +1 Silverling.',
  },
  14: {
    id: 14,
    name: 'Labor Recruitment',
    kind: 'passive',
    shortIconText: '4 Wkrs',
    description: 'When using a die to take Workers, take 4 Workers instead of 2.',
  },
  15: {
    id: 15,
    name: 'Exotic Imports',
    kind: 'endgame',
    shortIconText: '2/Type',
    description: 'Endgame: Score +2 VP for each different Goods color you sold during the game.',
  },
  16: {
    id: 16,
    name: 'Warehouse Guild',
    kind: 'endgame',
    shortIconText: '4/Whse',
    description: 'Endgame: Score +4 VP for each Warehouse in your Estate.',
    buildingTarget: 'warehouse',
  },
  17: {
    id: 17,
    name: 'Border Watch',
    kind: 'endgame',
    shortIconText: '4/Twrs',
    description: 'Endgame: Score +4 VP for each Watchtower in your Estate.',
    buildingTarget: 'watchtower',
  },
  18: {
    id: 18,
    name: "Carpenters' Guild",
    kind: 'endgame',
    shortIconText: '4/Wksh',
    description: "Endgame: Score +4 VP for each Carpenter's Workshop in your Estate.",
    buildingTarget: 'workshop',
  },
  19: {
    id: 19,
    name: 'Cathedral Tithe',
    kind: 'endgame',
    shortIconText: '4/Chrc',
    description: 'Endgame: Score +4 VP for each Church in your Estate.',
    buildingTarget: 'church',
  },
  20: {
    id: 20,
    name: 'Market Square',
    kind: 'endgame',
    shortIconText: '4/Mrkt',
    description: 'Endgame: Score +4 VP for each Market in your Estate.',
    buildingTarget: 'market',
  },
  21: {
    id: 21,
    name: 'Innkeepers Guild',
    kind: 'endgame',
    shortIconText: '4/BrdH',
    description: 'Endgame: Score +4 VP for each Boarding House in your Estate.',
    buildingTarget: 'boarding_house',
  },
  22: {
    id: 22,
    name: 'Royal Treasury',
    kind: 'endgame',
    shortIconText: '4/Bank',
    description: 'Endgame: Score +4 VP for each Bank in your Estate.',
    buildingTarget: 'bank',
  },
  23: {
    id: 23,
    name: 'Civic Pride',
    kind: 'endgame',
    shortIconText: '4/Hall',
    description: 'Endgame: Score +4 VP for each City Hall in your Estate.',
    buildingTarget: 'city_hall',
  },
  24: {
    id: 24,
    name: 'Menagerie',
    kind: 'endgame',
    shortIconText: '4/Spcs',
    description: 'Endgame: Score +4 VP for each distinct Animal species present in your Estate.',
  },
  25: {
    id: 25,
    name: 'Trade Ledger',
    kind: 'endgame',
    shortIconText: '1/Sold',
    description: 'Endgame: Score +1 VP for every individual Goods tile you sold during the game.',
  },
  26: {
    id: 26,
    name: 'Royal Favor',
    kind: 'endgame',
    shortIconText: '3/Bns',
    description: 'Endgame: Score +3 VP for every Color Bonus Tile you claimed.',
  },
  27: {
    id: 27,
    name: 'Bridge',
    kind: 'passive',
    shortIconText: 'Top',
    description: 'Your turn order piece is always on top of its stack, so you go first among tied players.',
  },
  28: {
    id: 28,
    name: 'Workers for Hire',
    kind: 'passive',
    shortIconText: '1$ = 2W',
    description: 'On your turn you may buy Workers: 2 Workers cost 1 Silverling.',
  },
  29: {
    id: 29,
    name: 'White Castles',
    kind: 'endgame',
    shortIconText: '4/WCas',
    description: 'Endgame: Score +4 VP for each White Castle in your Estate.',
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
  1: { kind: 1, name: 'Open Pastures', endVp: 12, description: 'All your Pasture spaces count as connected when you score livestock.' },
  2: { kind: 2, name: 'Shared Labor', endVp: 12, description: 'Whenever another player gets a Worker, you also get a Worker.' },
  3: { kind: 3, name: 'Worker Tribute', endVp: 12, description: 'You may pay Shield tribute with Workers, Silverlings or any mix of both.' },
  4: { kind: 4, name: 'Endless Storage', endVp: 12, description: 'You can store any number of hex tiles.' },
  5: { kind: 5, name: 'Goods Fleet', endVp: 12, description: 'When you place a Ship, also choose a type of Goods and take all of it from every Depot.' },
  6: { kind: 6, name: 'Shared Monasteries', endVp: 12, description: 'Choose one player. Their Knowledge tiles, including new ones, also count as yours.' },
  7: { kind: 7, name: 'Double Bonus', endVp: 8, description: 'Your color bonus tiles score double.' },
  8: { kind: 8, name: 'Double Mines', endVp: 8, description: 'Your Mines pay out twice the Silverlings.' },
  9: { kind: 9, name: 'Bulk Trade', endVp: 8, description: 'You gain 1 Silverling for each Goods tile you sell, not 1 per sale.' },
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

/** Estate #2: River Port — 6-Ship grand riverfront & central capital city (12B/6S/6A/6K/4C/3M) */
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
    'Estate #1 — Classic Burgundy',
    'Balanced regions across all 6 terrains (Recommended for everyone)',
    'Standard',
    ESTATE_1_SPECS
  ),
  estate_2: buildEstateMap(
    'estate_2',
    'Estate #2 — River Port',
    'Connected 4-Ship riverfront & sprawling central capital city',
    'Tactical',
    ESTATE_2_SPECS
  ),
  estate_3: buildEstateMap(
    'estate_3',
    'Estate #3 — Highland Pastures',
    'Massive 5-hex Pasture for huge animal combos + adjacent Twin Mines',
    'Tactical',
    ESTATE_3_SPECS
  ),
  estate_4: buildEstateMap(
    'estate_4',
    "Estate #4 — Scholar's Abbey",
    '5-hex Knowledge monastery cluster + rapid central Castle chain',
    'Tactical',
    ESTATE_4_SPECS
  ),
  estate_11: {
    ...buildEstateMap(
      'estate_11',
      'Estate #11 — The Border Posts',
      'Expansion duchy: connect the 3 Border Posts to score phase points, and choose your starting Castle space',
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
