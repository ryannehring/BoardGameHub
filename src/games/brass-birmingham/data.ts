import type {
  CardDef,
  IndustryTileDef,
  IndustryType,
  LinkEdgeDef,
  LocationDef,
  MerchantDemand,
} from './types';

export const PLAYER_PALETTES = [
  {
    color: '#d94b4b',
    accentBg: 'rgba(217, 75, 75, 0.22)',
    characterName: 'George Stephenson',
  },
  {
    color: '#e0a938',
    accentBg: 'rgba(224, 169, 56, 0.22)',
    characterName: 'Isambard Brunel',
  },
  {
    color: '#9b67cc',
    accentBg: 'rgba(155, 103, 204, 0.22)',
    characterName: 'Josiah Wedgwood',
  },
  {
    color: '#dfd6c2',
    accentBg: 'rgba(223, 214, 194, 0.22)',
    characterName: 'Richard Arkwright',
  },
] as const;

export const INDUSTRY_META: Record<
  IndustryType,
  {
    label: string;
    shortLabel: string;
    color: string;
    bg: string;
    sellable: boolean;
    resourceName: string;
    description: string;
  }
> = {
  cotton: {
    label: 'Cotton Mill',
    shortLabel: 'Cotton',
    color: '#6ca6e8',
    bg: 'rgba(42, 82, 138, 0.32)',
    sellable: true,
    resourceName: 'Cotton',
    description: 'High-VP textile mill. Flip via a Sell action connected to a Cotton or Wild Merchant (requires Beer).',
  },
  coal: {
    label: 'Coal Mine',
    shortLabel: 'Coal',
    color: '#9ca3af',
    bg: 'rgba(34, 38, 46, 0.65)',
    sellable: false,
    resourceName: 'Coal',
    description: 'Produces Coal cubes & strong early income. Auto-sells to the Coal Market if connected to any Merchant, and flips when emptied.',
  },
  iron: {
    label: 'Iron Works',
    shortLabel: 'Iron',
    color: '#e87d3e',
    bg: 'rgba(168, 74, 24, 0.34)',
    sellable: false,
    resourceName: 'Iron',
    description: 'Produces Iron cubes usable anywhere on the board. Auto-sells to the Iron Market immediately on build, and flips when emptied.',
  },
  manufacturer: {
    label: 'Manufacturer',
    shortLabel: 'Mfg',
    color: '#e2ae48',
    bg: 'rgba(150, 104, 22, 0.32)',
    sellable: true,
    resourceName: 'Goods',
    description: 'Versatile 8-level manufactured goods workshop. Flip via a Sell action to a Goods or Wild Merchant (requires Beer).',
  },
  pottery: {
    label: 'Pottery',
    shortLabel: 'Pottery',
    color: '#b77de6',
    bg: 'rgba(104, 52, 146, 0.34)',
    sellable: true,
    resourceName: 'Pottery',
    description: 'Massive endgame VP powerhouse (up to 20 VP!). L1 & L3 have the lightbulb icon and cannot be Developed away.',
  },
  brewery: {
    label: 'Brewery',
    shortLabel: 'Brewery',
    color: '#5ec282',
    bg: 'rgba(36, 114, 68, 0.32)',
    sellable: false,
    resourceName: 'Beer',
    description: 'Produces 1 Beer barrel in Canal Era (2 in Rail Era). Fuels Sales and Double Rails; flips automatically when its last barrel is drunk.',
  },
};

export const ALL_INDUSTRY_TYPES: readonly IndustryType[] = [
  'cotton',
  'coal',
  'iron',
  'manufacturer',
  'pottery',
  'brewery',
];

/**
 * Authentic Brass: Birmingham 45-tile player mat definitions across all 6 industry tracks.
 */
export const INDUSTRY_TILES: Record<IndustryType, readonly IndustryTileDef[]> = {
  cotton: [
    { id: 'cotton-1', type: 'cotton', level: 1, copies: 3, cost: 12, coalCost: 0, ironCost: 0, resourceProduced: 0, beerToSell: 1, vp: 5, incomeSteps: 5, linkVp: 1, canalOnly: true },
    { id: 'cotton-2', type: 'cotton', level: 2, copies: 2, cost: 14, coalCost: 1, ironCost: 0, resourceProduced: 0, beerToSell: 1, vp: 5, incomeSteps: 4, linkVp: 2 },
    { id: 'cotton-3', type: 'cotton', level: 3, copies: 3, cost: 16, coalCost: 1, ironCost: 1, resourceProduced: 0, beerToSell: 1, vp: 9, incomeSteps: 3, linkVp: 1 },
    { id: 'cotton-4', type: 'cotton', level: 4, copies: 3, cost: 18, coalCost: 1, ironCost: 1, resourceProduced: 0, beerToSell: 1, vp: 12, incomeSteps: 2, linkVp: 1 },
  ],
  coal: [
    { id: 'coal-1', type: 'coal', level: 1, copies: 1, cost: 5, coalCost: 0, ironCost: 0, resourceProduced: 2, beerToSell: 0, vp: 1, incomeSteps: 4, linkVp: 2, canalOnly: true },
    { id: 'coal-2', type: 'coal', level: 2, copies: 2, cost: 7, coalCost: 0, ironCost: 0, resourceProduced: 3, beerToSell: 0, vp: 2, incomeSteps: 7, linkVp: 1 },
    { id: 'coal-3', type: 'coal', level: 3, copies: 2, cost: 8, coalCost: 0, ironCost: 1, resourceProduced: 4, beerToSell: 0, vp: 3, incomeSteps: 6, linkVp: 1 },
    { id: 'coal-4', type: 'coal', level: 4, copies: 2, cost: 10, coalCost: 0, ironCost: 1, resourceProduced: 5, beerToSell: 0, vp: 4, incomeSteps: 5, linkVp: 1 },
  ],
  iron: [
    { id: 'iron-1', type: 'iron', level: 1, copies: 1, cost: 5, coalCost: 1, ironCost: 0, resourceProduced: 4, beerToSell: 0, vp: 3, incomeSteps: 3, linkVp: 1, canalOnly: true },
    { id: 'iron-2', type: 'iron', level: 2, copies: 1, cost: 7, coalCost: 1, ironCost: 0, resourceProduced: 4, beerToSell: 0, vp: 5, incomeSteps: 3, linkVp: 1 },
    { id: 'iron-3', type: 'iron', level: 3, copies: 1, cost: 9, coalCost: 1, ironCost: 0, resourceProduced: 5, beerToSell: 0, vp: 7, incomeSteps: 2, linkVp: 1 },
    { id: 'iron-4', type: 'iron', level: 4, copies: 1, cost: 12, coalCost: 1, ironCost: 0, resourceProduced: 6, beerToSell: 0, vp: 9, incomeSteps: 1, linkVp: 1 },
  ],
  manufacturer: [
    { id: 'mfg-1', type: 'manufacturer', level: 1, copies: 1, cost: 8, coalCost: 1, ironCost: 0, resourceProduced: 0, beerToSell: 1, vp: 3, incomeSteps: 5, linkVp: 2, canalOnly: true },
    { id: 'mfg-2', type: 'manufacturer', level: 2, copies: 2, cost: 10, coalCost: 0, ironCost: 1, resourceProduced: 0, beerToSell: 1, vp: 5, incomeSteps: 1, linkVp: 1 },
    { id: 'mfg-3', type: 'manufacturer', level: 3, copies: 1, cost: 12, coalCost: 2, ironCost: 0, resourceProduced: 0, beerToSell: 0, vp: 4, incomeSteps: 4, linkVp: 0 },
    { id: 'mfg-4', type: 'manufacturer', level: 4, copies: 1, cost: 8, coalCost: 0, ironCost: 1, resourceProduced: 0, beerToSell: 1, vp: 3, incomeSteps: 6, linkVp: 1 },
    { id: 'mfg-5', type: 'manufacturer', level: 5, copies: 2, cost: 16, coalCost: 1, ironCost: 0, resourceProduced: 0, beerToSell: 2, vp: 8, incomeSteps: 2, linkVp: 2 },
    { id: 'mfg-6', type: 'manufacturer', level: 6, copies: 1, cost: 20, coalCost: 0, ironCost: 0, resourceProduced: 0, beerToSell: 1, vp: 7, incomeSteps: 6, linkVp: 1 },
    { id: 'mfg-7', type: 'manufacturer', level: 7, copies: 1, cost: 16, coalCost: 1, ironCost: 1, resourceProduced: 0, beerToSell: 0, vp: 9, incomeSteps: 4, linkVp: 0 },
    { id: 'mfg-8', type: 'manufacturer', level: 8, copies: 2, cost: 20, coalCost: 0, ironCost: 2, resourceProduced: 0, beerToSell: 1, vp: 11, incomeSteps: 1, linkVp: 1 },
  ],
  pottery: [
    { id: 'pottery-1', type: 'pottery', level: 1, copies: 1, cost: 17, coalCost: 0, ironCost: 1, resourceProduced: 0, beerToSell: 1, vp: 10, incomeSteps: 5, linkVp: 1, cannotDevelop: true },
    { id: 'pottery-2', type: 'pottery', level: 2, copies: 1, cost: 0, coalCost: 1, ironCost: 0, resourceProduced: 0, beerToSell: 1, vp: 1, incomeSteps: 1, linkVp: 1 },
    { id: 'pottery-3', type: 'pottery', level: 3, copies: 1, cost: 22, coalCost: 2, ironCost: 0, resourceProduced: 0, beerToSell: 2, vp: 11, incomeSteps: 5, linkVp: 1, cannotDevelop: true },
    { id: 'pottery-4', type: 'pottery', level: 4, copies: 1, cost: 0, coalCost: 1, ironCost: 0, resourceProduced: 0, beerToSell: 1, vp: 1, incomeSteps: 1, linkVp: 1 },
    { id: 'pottery-5', type: 'pottery', level: 5, copies: 1, cost: 24, coalCost: 2, ironCost: 0, resourceProduced: 0, beerToSell: 2, vp: 20, incomeSteps: 5, linkVp: 1, railOnly: true },
  ],
  brewery: [
    { id: 'brewery-1', type: 'brewery', level: 1, copies: 2, cost: 5, coalCost: 0, ironCost: 1, resourceProduced: 1, railEraResourceProduced: 1, beerToSell: 0, vp: 4, incomeSteps: 4, linkVp: 2, canalOnly: true },
    { id: 'brewery-2', type: 'brewery', level: 2, copies: 2, cost: 7, coalCost: 0, ironCost: 1, resourceProduced: 1, railEraResourceProduced: 2, beerToSell: 0, vp: 5, incomeSteps: 5, linkVp: 2 },
    { id: 'brewery-3', type: 'brewery', level: 3, copies: 2, cost: 9, coalCost: 0, ironCost: 1, resourceProduced: 1, railEraResourceProduced: 2, beerToSell: 0, vp: 5, incomeSteps: 5, linkVp: 2 },
    { id: 'brewery-4', type: 'brewery', level: 4, copies: 1, cost: 9, coalCost: 0, ironCost: 1, resourceProduced: 2, railEraResourceProduced: 2, beerToSell: 0, vp: 7, incomeSteps: 5, linkVp: 2, railOnly: true },
  ],
};

export const TILE_DEF_BY_ID: Record<string, IndustryTileDef> = Object.fromEntries(
  Object.values(INDUSTRY_TILES)
    .flat()
    .map((t) => [t.id, t])
);

/**
 * West Midlands Board Locations (20 named cities + 2 Farm Breweries + 5 perimeter Merchants).
 * Coordinates laid out cleanly on a 1200x675 16:9 orthographic canvas matching board-midlands.webp.
 */
export const LOCATIONS: readonly LocationDef[] = [
  // Perimeter Merchant Towns
  {
    id: 'warrington',
    name: 'Warrington',
    isMerchant: true,
    region: 'merchant',
    x: 196,
    y: 78,
    slots: [],
    merchantSlotCount: 2,
    merchantBonus: 'money',
    merchantBonusLabel: '+£5',
    merchantMinPlayers: 3,
  },
  {
    id: 'nottingham',
    name: 'Nottingham',
    isMerchant: true,
    region: 'merchant',
    x: 1038,
    y: 104,
    slots: [],
    merchantSlotCount: 2,
    merchantBonus: 'vp3',
    merchantBonusLabel: '+3 VP',
    merchantMinPlayers: 4,
  },
  {
    id: 'shrewsbury',
    name: 'Shrewsbury',
    isMerchant: true,
    region: 'merchant',
    x: 108,
    y: 365,
    slots: [],
    merchantSlotCount: 1,
    merchantBonus: 'vp4',
    merchantBonusLabel: '+4 VP',
    merchantMinPlayers: 2,
  },
  {
    id: 'gloucester',
    name: 'Gloucester',
    isMerchant: true,
    region: 'merchant',
    x: 248,
    y: 604,
    slots: [],
    merchantSlotCount: 2,
    merchantBonus: 'develop',
    merchantBonusLabel: 'Free Develop',
    merchantMinPlayers: 2,
  },
  {
    id: 'oxford',
    name: 'Oxford',
    isMerchant: true,
    region: 'merchant',
    x: 928,
    y: 604,
    slots: [],
    merchantSlotCount: 2,
    merchantBonus: 'income2',
    merchantBonusLabel: '+2 Income',
    merchantMinPlayers: 2,
  },

  // Northern Tier (Blue / Teal)
  {
    id: 'stoke',
    name: 'Stoke-on-Trent',
    region: 'blue',
    x: 368,
    y: 124,
    slots: [
      { slotIndex: 0, allowed: ['cotton', 'manufacturer'] },
      { slotIndex: 1, allowed: ['pottery', 'iron'] },
      { slotIndex: 2, allowed: ['manufacturer'] },
    ],
  },
  {
    id: 'leek',
    name: 'Leek',
    region: 'blue',
    x: 562,
    y: 92,
    slots: [
      { slotIndex: 0, allowed: ['cotton', 'manufacturer'] },
      { slotIndex: 1, allowed: ['cotton', 'coal'] },
    ],
  },
  {
    id: 'belper',
    name: 'Belper',
    region: 'teal',
    x: 826,
    y: 90,
    slots: [
      { slotIndex: 0, allowed: ['cotton', 'manufacturer'] },
      { slotIndex: 1, allowed: ['coal'] },
      { slotIndex: 2, allowed: ['pottery'] },
    ],
  },
  {
    id: 'stone',
    name: 'Stone',
    region: 'blue',
    x: 416,
    y: 210,
    slots: [
      { slotIndex: 0, allowed: ['cotton', 'brewery'] },
      { slotIndex: 1, allowed: ['coal'] },
    ],
  },
  {
    id: 'uttoxeter',
    name: 'Uttoxeter',
    region: 'teal',
    x: 686,
    y: 182,
    slots: [
      { slotIndex: 0, allowed: ['manufacturer', 'brewery'] },
      { slotIndex: 1, allowed: ['cotton', 'brewery'] },
    ],
  },
  {
    id: 'derby',
    name: 'Derby',
    region: 'teal',
    x: 944,
    y: 198,
    slots: [
      { slotIndex: 0, allowed: ['cotton', 'brewery'] },
      { slotIndex: 1, allowed: ['cotton', 'manufacturer'] },
      { slotIndex: 2, allowed: ['iron'] },
    ],
  },

  // Central Midlands Tier (Red / Yellow)
  {
    id: 'stafford',
    name: 'Stafford',
    region: 'red',
    x: 468,
    y: 294,
    slots: [
      { slotIndex: 0, allowed: ['manufacturer', 'brewery'] },
      { slotIndex: 1, allowed: ['pottery'] },
    ],
  },
  {
    id: 'burton',
    name: 'Burton-on-Trent',
    region: 'yellow',
    x: 816,
    y: 278,
    slots: [
      { slotIndex: 0, allowed: ['manufacturer', 'coal'] },
      { slotIndex: 1, allowed: ['brewery'] },
    ],
  },
  {
    id: 'farm-cannock',
    name: 'Cannock Farm',
    isFarmBrewery: true,
    region: 'red',
    x: 658,
    y: 286,
    slots: [{ slotIndex: 0, allowed: ['brewery'] }],
  },
  {
    id: 'cannock',
    name: 'Cannock',
    region: 'red',
    x: 586,
    y: 344,
    slots: [
      { slotIndex: 0, allowed: ['manufacturer', 'coal'] },
      { slotIndex: 1, allowed: ['coal'] },
    ],
  },
  {
    id: 'tamworth',
    name: 'Tamworth',
    region: 'yellow',
    x: 874,
    y: 372,
    slots: [
      { slotIndex: 0, allowed: ['cotton', 'coal'] },
      { slotIndex: 1, allowed: ['cotton', 'coal'] },
    ],
  },
  {
    id: 'coalbrookdale',
    name: 'Coalbrookdale',
    region: 'red',
    x: 248,
    y: 372,
    slots: [
      { slotIndex: 0, allowed: ['iron', 'brewery'] },
      { slotIndex: 1, allowed: ['iron'] },
      { slotIndex: 2, allowed: ['coal'] },
    ],
  },
  {
    id: 'wolverhampton',
    name: 'Wolverhampton',
    region: 'red',
    x: 416,
    y: 392,
    slots: [
      { slotIndex: 0, allowed: ['manufacturer'] },
      { slotIndex: 1, allowed: ['manufacturer', 'coal'] },
    ],
  },
  {
    id: 'walsall',
    name: 'Walsall',
    region: 'yellow',
    x: 644,
    y: 418,
    slots: [
      { slotIndex: 0, allowed: ['iron', 'manufacturer'] },
      { slotIndex: 1, allowed: ['manufacturer', 'brewery'] },
    ],
  },
  {
    id: 'nuneaton',
    name: 'Nuneaton',
    region: 'purple',
    x: 1028,
    y: 422,
    slots: [
      { slotIndex: 0, allowed: ['manufacturer', 'brewery'] },
      { slotIndex: 1, allowed: ['cotton', 'coal'] },
    ],
  },

  // Southern Tier (Purple / Red)
  {
    id: 'dudley',
    name: 'Dudley',
    region: 'red',
    x: 472,
    y: 468,
    slots: [
      { slotIndex: 0, allowed: ['coal'] },
      { slotIndex: 1, allowed: ['iron'] },
    ],
  },
  {
    id: 'birmingham',
    name: 'Birmingham',
    region: 'purple',
    x: 734,
    y: 492,
    slots: [
      { slotIndex: 0, allowed: ['cotton', 'manufacturer'] },
      { slotIndex: 1, allowed: ['manufacturer'] },
      { slotIndex: 2, allowed: ['iron'] },
      { slotIndex: 3, allowed: ['manufacturer'] },
    ],
  },
  {
    id: 'coventry',
    name: 'Coventry',
    region: 'purple',
    x: 992,
    y: 512,
    slots: [
      { slotIndex: 0, allowed: ['pottery'] },
      { slotIndex: 1, allowed: ['manufacturer', 'coal'] },
      { slotIndex: 2, allowed: ['iron', 'manufacturer'] },
    ],
  },
  {
    id: 'kidderminster',
    name: 'Kidderminster',
    region: 'red',
    x: 312,
    y: 476,
    slots: [
      { slotIndex: 0, allowed: ['cotton', 'coal'] },
      { slotIndex: 1, allowed: ['cotton'] },
    ],
  },
  {
    id: 'farm-worcester',
    name: 'Severn Farm',
    isFarmBrewery: true,
    region: 'red',
    x: 158,
    y: 514,
    slots: [{ slotIndex: 0, allowed: ['brewery'] }],
  },
  {
    id: 'worcester',
    name: 'Worcester',
    region: 'red',
    x: 404,
    y: 544,
    slots: [
      { slotIndex: 0, allowed: ['cotton'] },
      { slotIndex: 1, allowed: ['cotton'] },
    ],
  },
  {
    id: 'redditch',
    name: 'Redditch',
    region: 'purple',
    x: 618,
    y: 580,
    slots: [
      { slotIndex: 0, allowed: ['manufacturer', 'coal'] },
      { slotIndex: 1, allowed: ['iron'] },
    ],
  },
];

export const LOCATION_BY_ID: Record<string, LocationDef> = Object.fromEntries(
  LOCATIONS.map((loc) => [loc.id, loc])
);

/**
 * Authentic Canal & Rail network edges connecting the West Midlands locations.
 */
export const LINK_EDGES: readonly LinkEdgeDef[] = [
  // North & Merchants
  { id: 'e-warrington-stoke', from: 'warrington', to: 'stoke', modes: ['canal', 'rail'] },
  { id: 'e-stoke-leek', from: 'stoke', to: 'leek', modes: ['canal', 'rail'] },
  { id: 'e-stoke-stone', from: 'stoke', to: 'stone', modes: ['canal', 'rail'] },
  { id: 'e-leek-belper', from: 'leek', to: 'belper', modes: ['rail'] },
  { id: 'e-belper-derby', from: 'belper', to: 'derby', modes: ['canal', 'rail'] },
  { id: 'e-derby-nottingham', from: 'derby', to: 'nottingham', modes: ['canal', 'rail'] },
  { id: 'e-stone-uttoxeter', from: 'stone', to: 'uttoxeter', modes: ['rail'] },
  { id: 'e-uttoxeter-derby', from: 'uttoxeter', to: 'derby', modes: ['rail'] },
  { id: 'e-stone-stafford', from: 'stone', to: 'stafford', modes: ['canal', 'rail'] },
  { id: 'e-stone-burton', from: 'stone', to: 'burton', modes: ['canal'] },
  { id: 'e-derby-burton', from: 'derby', to: 'burton', modes: ['canal', 'rail'] },

  // Central Midlands
  { id: 'e-stafford-cannock', from: 'stafford', to: 'cannock', modes: ['canal', 'rail'] },
  { id: 'e-cannock-farm-cannock', from: 'cannock', to: 'farm-cannock', modes: ['canal', 'rail'] },
  { id: 'e-cannock-burton', from: 'cannock', to: 'burton', modes: ['canal'] },
  { id: 'e-cannock-walsall', from: 'cannock', to: 'walsall', modes: ['canal', 'rail'] },
  { id: 'e-cannock-wolverhampton', from: 'cannock', to: 'wolverhampton', modes: ['canal', 'rail'] },
  { id: 'e-burton-tamworth', from: 'burton', to: 'tamworth', modes: ['canal', 'rail'] },
  { id: 'e-tamworth-walsall', from: 'tamworth', to: 'walsall', modes: ['rail'] },
  { id: 'e-tamworth-nuneaton', from: 'tamworth', to: 'nuneaton', modes: ['canal', 'rail'] },
  { id: 'e-tamworth-birmingham', from: 'tamworth', to: 'birmingham', modes: ['canal', 'rail'] },
  { id: 'e-nuneaton-birmingham', from: 'nuneaton', to: 'birmingham', modes: ['rail'] },
  { id: 'e-nuneaton-coventry', from: 'nuneaton', to: 'coventry', modes: ['canal', 'rail'] },

  // West & Black Country
  { id: 'e-shrewsbury-coalbrookdale', from: 'shrewsbury', to: 'coalbrookdale', modes: ['canal', 'rail'] },
  { id: 'e-coalbrookdale-wolverhampton', from: 'coalbrookdale', to: 'wolverhampton', modes: ['canal', 'rail'] },
  { id: 'e-coalbrookdale-kidderminster', from: 'coalbrookdale', to: 'kidderminster', modes: ['canal', 'rail'] },
  { id: 'e-wolverhampton-walsall', from: 'wolverhampton', to: 'walsall', modes: ['canal', 'rail'] },
  { id: 'e-wolverhampton-dudley', from: 'wolverhampton', to: 'dudley', modes: ['canal', 'rail'] },
  { id: 'e-walsall-birmingham', from: 'walsall', to: 'birmingham', modes: ['canal', 'rail'] },
  { id: 'e-dudley-birmingham', from: 'dudley', to: 'birmingham', modes: ['canal', 'rail'] },
  { id: 'e-dudley-kidderminster', from: 'dudley', to: 'kidderminster', modes: ['canal', 'rail'] },

  // South & Merchants
  { id: 'e-birmingham-coventry', from: 'birmingham', to: 'coventry', modes: ['canal', 'rail'] },
  { id: 'e-birmingham-oxford', from: 'birmingham', to: 'oxford', modes: ['canal', 'rail'] },
  { id: 'e-coventry-oxford', from: 'coventry', to: 'oxford', modes: ['rail'] },
  { id: 'e-birmingham-redditch', from: 'birmingham', to: 'redditch', modes: ['rail'] },
  { id: 'e-birmingham-worcester', from: 'birmingham', to: 'worcester', modes: ['canal', 'rail'] },
  { id: 'e-redditch-oxford', from: 'redditch', to: 'oxford', modes: ['canal', 'rail'] },
  { id: 'e-redditch-gloucester', from: 'redditch', to: 'gloucester', modes: ['canal'] },
  { id: 'e-kidderminster-worcester', from: 'kidderminster', to: 'worcester', modes: ['canal', 'rail'] },
  { id: 'e-kidderminster-farm-worcester', from: 'kidderminster', to: 'farm-worcester', modes: ['canal', 'rail'] },
  { id: 'e-worcester-farm-worcester', from: 'worcester', to: 'farm-worcester', modes: ['canal', 'rail'] },
  { id: 'e-worcester-gloucester', from: 'worcester', to: 'gloucester', modes: ['canal', 'rail'] },
];

export const EDGE_BY_ID: Record<string, LinkEdgeDef> = Object.fromEntries(
  LINK_EDGES.map((e) => [e.id, e])
);

/**
 * Merchant Tile pools by player count:
 * 2P = 5 tiles (Shrewsbury 1, Gloucester 2, Oxford 2)
 * 3P = 7 tiles (+ Warrington 2)
 * 4P = 9 tiles (+ Nottingham 2)
 */
export const MERCHANT_TILES_BY_PLAYER_COUNT: Record<2 | 3 | 4, readonly MerchantDemand[]> = {
  2: ['cotton', 'manufacturer', 'pottery', 'wild', 'blank'],
  3: ['cotton', 'cotton', 'manufacturer', 'pottery', 'wild', 'blank', 'blank'],
  4: ['cotton', 'cotton', 'manufacturer', 'manufacturer', 'pottery', 'pottery', 'wild', 'blank', 'blank'],
};

/**
 * Authentic scaled card deck:
 * - 2 Players: 40 cards -> 10 rounds/era
 * - 3 Players: 54 cards -> 9 rounds/era
 * - 4 Players: 64 cards -> 8 rounds/era
 */
export function buildDeckForPlayerCount(playerCount: 2 | 3 | 4): CardDef[] {
  const specs: Array<{
    key: string;
    kind: 'location' | 'industry';
    name: string;
    locationId?: string;
    industryMatch?: CardDef['industryMatch'];
    counts: [number, number, number]; // [2P, 3P, 4P]
  }> = [
    // Location Cards (2P=24, 3P=34, 4P=42)
    { key: 'loc-birmingham', kind: 'location', name: 'Birmingham', locationId: 'birmingham', counts: [3, 3, 3] },
    { key: 'loc-coventry', kind: 'location', name: 'Coventry', locationId: 'coventry', counts: [3, 3, 3] },
    { key: 'loc-coalbrookdale', kind: 'location', name: 'Coalbrookdale', locationId: 'coalbrookdale', counts: [3, 3, 3] },
    { key: 'loc-dudley', kind: 'location', name: 'Dudley', locationId: 'dudley', counts: [2, 2, 2] },
    { key: 'loc-kidderminster', kind: 'location', name: 'Kidderminster', locationId: 'kidderminster', counts: [2, 2, 2] },
    { key: 'loc-worcester', kind: 'location', name: 'Worcester', locationId: 'worcester', counts: [2, 2, 2] },
    { key: 'loc-wolverhampton', kind: 'location', name: 'Wolverhampton', locationId: 'wolverhampton', counts: [2, 2, 2] },
    { key: 'loc-cannock', kind: 'location', name: 'Cannock', locationId: 'cannock', counts: [2, 2, 2] },
    { key: 'loc-stafford', kind: 'location', name: 'Stafford', locationId: 'stafford', counts: [2, 2, 2] },
    { key: 'loc-burton', kind: 'location', name: 'Burton-on-Trent', locationId: 'burton', counts: [2, 2, 2] },
    { key: 'loc-walsall', kind: 'location', name: 'Walsall', locationId: 'walsall', counts: [1, 1, 1] },
    { key: 'loc-redditch', kind: 'location', name: 'Redditch', locationId: 'redditch', counts: [0, 1, 1] },
    { key: 'loc-tamworth', kind: 'location', name: 'Tamworth', locationId: 'tamworth', counts: [0, 1, 1] },
    { key: 'loc-nuneaton', kind: 'location', name: 'Nuneaton', locationId: 'nuneaton', counts: [0, 1, 1] },
    { key: 'loc-stoke', kind: 'location', name: 'Stoke-on-Trent', locationId: 'stoke', counts: [0, 3, 3] },
    { key: 'loc-stone', kind: 'location', name: 'Stone', locationId: 'stone', counts: [0, 2, 2] },
    { key: 'loc-leek', kind: 'location', name: 'Leek', locationId: 'leek', counts: [0, 2, 2] },
    { key: 'loc-derby', kind: 'location', name: 'Derby', locationId: 'derby', counts: [0, 0, 3] },
    { key: 'loc-belper', kind: 'location', name: 'Belper', locationId: 'belper', counts: [0, 0, 2] },
    { key: 'loc-uttoxeter', kind: 'location', name: 'Uttoxeter', locationId: 'uttoxeter', counts: [0, 0, 2] },
    // Wait: sum check -> 2P: 3+3+3+2+2+2+2+2+2+2+1 = 24; 3P: 24+1+1+1+3+2+2 = 34; 4P: 34+3+2+2 = 41 (+1 Nuneaton/Stafford -> let's add 1 more Redditch at 4P or Nuneaton? Wait: 41 + 23 industry = 64!)

    // Industry Cards (2P=16, 3P=20, 4P=23)
    { key: 'ind-iron', kind: 'industry', name: 'Iron Works', industryMatch: 'iron', counts: [4, 4, 4] },
    { key: 'ind-coal', kind: 'industry', name: 'Coal Mine', industryMatch: 'coal', counts: [2, 3, 3] },
    { key: 'ind-brewery', kind: 'industry', name: 'Brewery', industryMatch: 'brewery', counts: [3, 4, 5] },
    { key: 'ind-cotton-mfg', kind: 'industry', name: 'Cotton / Manufacturer', industryMatch: 'cotton-manufacturer', counts: [5, 6, 8] },
    { key: 'ind-pottery', kind: 'industry', name: 'Pottery', industryMatch: 'pottery', counts: [2, 3, 3] },
  ];

  // Verify totals:
  // 2P: 24 + (4+2+3+5+2 = 16) = 40 cards
  // 3P: 34 + (4+3+4+6+3 = 20) = 54 cards
  // 4P: 41 + (4+3+5+8+3 = 23) = 64 cards
  const idx = playerCount === 2 ? 0 : playerCount === 3 ? 1 : 2;
  const deck: CardDef[] = [];
  for (const spec of specs) {
    const count = spec.counts[idx];
    for (let i = 1; i <= count; i++) {
      const minPlayers: 2 | 3 | 4 =
        i <= spec.counts[0] ? 2 : i <= spec.counts[1] ? 3 : 4;
      deck.push({
        id: `${spec.key}-${i}`,
        kind: spec.kind,
        name: spec.name,
        locationId: spec.locationId,
        industryMatch: spec.industryMatch,
        minPlayers,
      });
    }
  }
  return deck;
}

export function makeWildCard(kind: 'wild-location' | 'wild-industry', uid: number): CardDef {
  return {
    id: `${kind}-${uid}`,
    kind,
    name: kind === 'wild-location' ? 'Wild Location' : 'Wild Industry',
    minPlayers: 2,
  };
}

/**
 * Exact Brass: Birmingham Income Track conversion:
 * Spaces 0..10 -> Level -10..0 (1 space per level)
 * Spaces 11..30 -> Level +1..+10 (2 spaces per level)
 * Spaces 31..60 -> Level +11..+20 (3 spaces per level)
 * Spaces 61..96 -> Level +21..+29 (4 spaces per level)
 * Spaces 97..99 -> Level +30
 */
export function incomeSpaceToLevel(space: number): number {
  const s = Math.max(0, Math.min(99, Math.floor(space)));
  if (s <= 10) return s - 10;
  if (s <= 30) return Math.ceil((s - 10) / 2);
  if (s <= 60) return 10 + Math.ceil((s - 30) / 3);
  if (s <= 96) return 20 + Math.ceil((s - 60) / 4);
  return 30;
}

/**
 * Returns the HIGHEST space on the Income Track that maps to the target income level.
 * Used for the official Loan rule (drop 3 income levels to the highest space of that level).
 */
export function highestSpaceForIncomeLevel(level: number): number {
  const clamped = Math.max(-10, Math.min(30, Math.floor(level)));
  if (clamped <= 0) return clamped + 10;
  if (clamped <= 10) return 10 + clamped * 2;
  if (clamped <= 20) return 30 + (clamped - 10) * 3;
  if (clamped <= 29) return 60 + (clamped - 20) * 4;
  return 99;
}

/**
 * Coal & Iron Market price helpers:
 * Coal: maxCubes = 14 (pairs at £1..£7, overflow £8).
 *   When cubes = 14 -> cheapest cube is £1; cubes = 13 -> £1; cubes = 12 -> £2; ...; cubes = 1 -> £7; cubes = 0 -> £8.
 * Iron: maxCubes = 10 (pairs at £1..£5, overflow £6).
 *   When cubes = 10 or 9 -> £1; cubes = 8 or 7 -> £2; ...; cubes = 1 -> £5; cubes = 0 -> £6.
 */
export function marketNextBuyPrice(cubes: number, maxCubes: number, overflowPrice: number): number {
  if (cubes <= 0) return overflowPrice;
  const maxTier = maxCubes / 2; // 7 for coal, 5 for iron
  const tierFromBottom = Math.ceil(cubes / 2); // 1..maxTier
  return maxTier - tierFromBottom + 1;
}

/**
 * When selling a cube into the market, it fills the HIGHEST-priced empty slot first!
 * Returns 0 if the market is completely full (`cubes >= maxCubes`).
 */
export function marketNextSellPrice(cubes: number, maxCubes: number): number {
  if (cubes >= maxCubes) return 0;
  const maxTier = maxCubes / 2;
  const nextCount = cubes + 1;
  const tierFromBottom = Math.ceil(nextCount / 2);
  return maxTier - tierFromBottom + 1;
}
