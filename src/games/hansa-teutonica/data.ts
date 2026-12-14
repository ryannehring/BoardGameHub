import type {
  AbilityTrack,
  BonusMarkerKind,
  CityDef,
  MapVariant,
  OfficeSlotDef,
  PlayerColorId,
  PrivilegeColor,
  RouteDef,
} from './types';

export const PLAYER_COLORS: Record<
  PlayerColorId,
  { id: PlayerColorId; label: string; hex: string; darkHex: string; defaultName: string }
> = {
  red: {
    id: 'red',
    label: 'Crimson',
    hex: '#c93b34',
    darkHex: '#7d1e19',
    defaultName: 'Lübeck Guild',
  },
  blue: {
    id: 'blue',
    label: 'Cobalt',
    hex: '#2e6ec8',
    darkHex: '#183e78',
    defaultName: 'Hamburg Kontor',
  },
  green: {
    id: 'green',
    label: 'Emerald',
    hex: '#2f8f53',
    darkHex: '#19542f',
    defaultName: 'Bremen League',
  },
  yellow: {
    id: 'yellow',
    label: 'Ochre',
    hex: '#d9a426',
    darkHex: '#825d0c',
    defaultName: 'Cologne Merchants',
  },
  purple: {
    id: 'purple',
    label: 'Royal Plum',
    hex: '#8947b5',
    darkHex: '#4f226d',
    defaultName: 'Magdeburg Factor',
  },
};

export const PLAYER_COLOR_ORDER: PlayerColorId[] = ['red', 'blue', 'green', 'yellow', 'purple'];

export const PRIVILEGE_ORDER: PrivilegeColor[] = ['white', 'orange', 'pink', 'black'];

export const PRIVILEGE_META: Record<
  PrivilegeColor,
  { label: string; latin: string; fill: string; stroke: string; text: string }
> = {
  white: {
    label: 'White',
    latin: 'Primum',
    fill: '#f5efe2',
    stroke: '#8a7a62',
    text: '#2d2418',
  },
  orange: {
    label: 'Orange',
    latin: 'Minus',
    fill: '#dd7f2a',
    stroke: '#8a4610',
    text: '#fff8ec',
  },
  pink: {
    label: 'Pink',
    latin: 'Maius',
    fill: '#c43a6b',
    stroke: '#72183a',
    text: '#fff5f8',
  },
  black: {
    label: 'Black',
    latin: 'Maximus',
    fill: '#23201d',
    stroke: '#c9a66b',
    text: '#f5e7c9',
  },
};

export const ACTION_TRACK_VALUES = [2, 3, 3, 4, 4, 5] as const;
export const PRIVILEGIUM_TRACK_VALUES: readonly PrivilegeColor[] = [
  'white',
  'orange',
  'pink',
  'black',
];
export const LIBER_TRACK_VALUES = [2, 3, 4, 5] as const;
/** 99 represents ALL pieces from General Stock */
export const BURSA_TRACK_VALUES = [3, 5, 7, 99] as const;
export const CLAVIS_TRACK_VALUES = [1, 2, 2, 3, 4] as const;

export const ABILITY_META: Record<
  AbilityTrack,
  {
    id: AbilityTrack;
    name: string;
    shortName: string;
    cityId: string;
    cityName: string;
    maxSteps: number;
    pieceTypeOnDesk: 'trader' | 'merchant';
    maxBonusVp: number;
    summary: string;
  }
> = {
  actions: {
    id: 'actions',
    name: 'Actiones',
    shortName: 'Actions',
    cityId: 'gottingen',
    cityName: 'Göttingen',
    maxSteps: 5,
    pieceTypeOnDesk: 'trader',
    maxBonusVp: 4,
    summary: 'Actions available each turn (2 → 3 → 3 → 4 → 4 → 5). +4 PP when maxed.',
  },
  privilegium: {
    id: 'privilegium',
    name: 'Privilegium',
    shortName: 'Privilege',
    cityId: 'stade',
    cityName: 'Stade',
    maxSteps: 3,
    pieceTypeOnDesk: 'trader',
    maxBonusVp: 4,
    summary: 'Highest office color you may build (White → Orange → Pink → Black). +4 PP when maxed.',
  },
  liber: {
    id: 'liber',
    name: 'Liber Sophiae',
    shortName: 'Move (Book)',
    cityId: 'groningen',
    cityName: 'Groningen',
    maxSteps: 3,
    pieceTypeOnDesk: 'merchant',
    maxBonusVp: 4,
    summary:
      'Tradesmen moved per Move action (2 → 3 → 4 → 5). Releases Merchant discs! +4 PP when maxed.',
  },
  bursa: {
    id: 'bursa',
    name: 'Bursa',
    shortName: 'Income (Bag)',
    cityId: 'lubeck',
    cityName: 'Lübeck',
    maxSteps: 3,
    pieceTypeOnDesk: 'trader',
    maxBonusVp: 4,
    summary: 'Pieces hired from Stock to Supply per Income action (3 → 5 → 7 → ALL). +4 PP when maxed.',
  },
  clavis: {
    id: 'clavis',
    name: 'Clavis Urbis',
    shortName: 'Keys (Network)',
    cityId: 'halle',
    cityName: 'Halle',
    maxSteps: 4,
    pieceTypeOnDesk: 'trader',
    maxBonusVp: 0,
    summary:
      'End-game multiplier for your largest connected city network (1× → 2× → 2× → 3× → 4×). No +4 PP max bonus.',
  },
};

export const ALL_ABILITY_TRACKS: AbilityTrack[] = [
  'clavis',
  'privilegium',
  'liber',
  'actions',
  'bursa',
];

export const BONUS_MARKER_META: Record<
  BonusMarkerKind,
  {
    kind: BonusMarkerKind;
    title: string;
    shortTitle: string;
    description: string;
  }
> = {
  'extra-post': {
    kind: 'extra-post',
    title: 'Additional Trading Post',
    shortTitle: '+1 Annex Post',
    description:
      'Place 1 Trader or Merchant from your Personal Supply into a bonus annex space next to any city (ignores Privilege & printed slots; counts for control & network!).',
  },
  'exchange-offices': {
    kind: 'exchange-offices',
    title: 'Exchange Offices',
    shortTitle: 'Swap Offices',
    description:
      'Swap the positions of 2 adjacent offices inside any city, ignoring Privilege color and Trader/Merchant shape (can flip rightmost tiebreakers!).',
  },
  'move-3': {
    kind: 'move-3',
    title: "Move 3 Opponents' Tradesmen",
    shortTitle: 'Move 3 Foes',
    description:
      "Relocate up to 3 opponents' tradesmen currently on trade routes to any other empty route spaces on the map.",
  },
  develop: {
    kind: 'develop',
    title: 'Develop 1 Ability',
    shortTitle: '+1 Ability',
    description:
      'Immediately upgrade any 1 non-maxed Ability Track on your Writing Desk (moving its leftmost piece into your General Stock).',
  },
  'actions-3': {
    kind: 'actions-3',
    title: '+3 Additional Actions',
    shortTitle: '+3 Actions',
    description: 'Immediately add +3 actions to your action pool for this turn.',
  },
  'actions-4': {
    kind: 'actions-4',
    title: '+4 Additional Actions',
    shortTitle: '+4 Actions',
    description: 'Immediately add +4 actions to your action pool for this turn.',
  },
};

/** Official Big Box 15 Bonus Markers: 3 Gold starting markers + 12 Regular markers */
export const GOLD_STARTING_MARKERS: BonusMarkerKind[] = [
  'extra-post',
  'exchange-offices',
  'actions-3',
];

export const REGULAR_BONUS_MARKERS: BonusMarkerKind[] = [
  'extra-post',
  'extra-post',
  'extra-post',
  'exchange-offices',
  'exchange-offices',
  'move-3',
  'move-3',
  'develop',
  'develop',
  'actions-3',
  'actions-4',
  'actions-4',
];

export const EAST_WEST_BONUSES = [7, 4, 2] as const;

export const COELLEN_SPACES: ReadonlyArray<{
  index: number;
  privilege: PrivilegeColor;
  vp: number;
}> = [
  { index: 0, privilege: 'white', vp: 7 },
  { index: 1, privilege: 'orange', vp: 8 },
  { index: 2, privilege: 'pink', vp: 9 },
  { index: 3, privilege: 'black', vp: 11 },
];

export const TARGET_VP_END = 20;
export const TARGET_COMPLETED_CITIES = 10;

export function scoreBonusMarkersCount(count: number): number {
  if (count <= 0) return 0;
  if (count === 1) return 1;
  if (count <= 3) return 3;
  if (count <= 5) return 6;
  if (count <= 7) return 10;
  if (count <= 9) return 15;
  return 21;
}

const slot = (
  slotIndex: number,
  privilege: PrivilegeColor,
  pieceType: 'trader' | 'merchant',
  firstOfficeVp?: number
): OfficeSlotDef => ({
  slotIndex,
  privilege,
  pieceType,
  ...(firstOfficeVp ? { firstOfficeVp } : {}),
});

/**
 * All 27 Official Hansa Teutonica Big Box Base-Map Cities
 * Coordinates are tuned cleanly inside the inner parchment frame of our 1400×933 SVG viewBox
 * (safe interior x: 96..1304, y: 98..842, leaving the medieval mosaic border crisp).
 */
export const CITIES: CityDef[] = [
  // Row 1 — Northern Hanseatic Coast
  {
    id: 'groningen',
    name: 'Groningen',
    x: 165,
    y: 170,
    upgradeTrack: 'liber',
    offices45: [slot(0, 'white', 'trader', 1), slot(1, 'orange', 'merchant')],
    offices3: [slot(0, 'white', 'trader', 1)],
  },
  {
    id: 'emden',
    name: 'Emden',
    x: 410,
    y: 158,
    offices45: [slot(0, 'white', 'merchant'), slot(1, 'pink', 'trader')],
    offices3: [slot(0, 'white', 'merchant'), slot(1, 'pink', 'trader')],
  },
  {
    id: 'stade',
    name: 'Stade',
    x: 720,
    y: 138,
    upgradeTrack: 'privilegium',
    offices45: [slot(0, 'white', 'merchant')],
    offices3: [slot(0, 'white', 'merchant')],
  },
  {
    id: 'hamburg',
    name: 'Hamburg',
    x: 960,
    y: 122,
    offices45: [slot(0, 'white', 'trader'), slot(1, 'orange', 'trader'), slot(2, 'black', 'trader')],
    offices3: [slot(0, 'white', 'trader'), slot(1, 'orange', 'trader')],
  },
  {
    id: 'lubeck',
    name: 'Lübeck',
    x: 1185,
    y: 140,
    upgradeTrack: 'bursa',
    offices45: [slot(0, 'white', 'trader', 1), slot(1, 'pink', 'trader')],
    offices3: [slot(0, 'white', 'trader', 1)],
  },

  // Row 2 — Upper Weser & Elbe
  {
    id: 'kampen',
    name: 'Kampen',
    x: 150,
    y: 332,
    offices45: [slot(0, 'orange', 'merchant'), slot(1, 'white', 'trader')],
    offices3: [slot(0, 'orange', 'merchant')],
  },
  {
    id: 'osnabruck',
    name: 'Osnabrück',
    x: 398,
    y: 416,
    offices45: [slot(0, 'white', 'trader'), slot(1, 'orange', 'trader'), slot(2, 'black', 'trader')],
    offices3: [slot(0, 'white', 'trader'), slot(1, 'orange', 'trader')],
  },
  {
    id: 'bremen',
    name: 'Bremen',
    x: 668,
    y: 254,
    offices45: [slot(0, 'white', 'merchant'), slot(1, 'pink', 'trader')],
    offices3: [slot(0, 'white', 'merchant'), slot(1, 'pink', 'trader')],
  },
  {
    id: 'luneburg',
    name: 'Lüneburg',
    x: 995,
    y: 318,
    offices45: [slot(0, 'orange', 'merchant'), slot(1, 'black', 'trader')],
    offices3: [slot(0, 'orange', 'merchant'), slot(1, 'black', 'trader')],
  },
  {
    id: 'perleberg',
    name: 'Perleberg',
    x: 1220,
    y: 295,
    offices45: [
      slot(0, 'white', 'trader'),
      slot(1, 'pink', 'trader'),
      slot(2, 'black', 'merchant'),
    ],
    offices3: [slot(0, 'white', 'trader'), slot(1, 'pink', 'trader')],
  },

  // Row 3 — Central East-West Spine (Arnheim <-> Stendal)
  {
    id: 'arnheim',
    name: 'Arnheim',
    x: 168,
    y: 492,
    isEastWest: true,
    offices45: [slot(0, 'white', 'trader'), slot(1, 'white', 'merchant'), slot(2, 'pink', 'trader')],
    offices3: [slot(0, 'white', 'trader'), slot(1, 'white', 'merchant')],
  },
  {
    id: 'munster',
    name: 'Münster',
    x: 410,
    y: 545,
    offices45: [slot(0, 'white', 'merchant'), slot(1, 'orange', 'trader')],
    offices3: [slot(0, 'white', 'merchant'), slot(1, 'orange', 'trader')],
  },
  {
    id: 'minden',
    name: 'Minden',
    x: 645,
    y: 486,
    offices45: [
      slot(0, 'white', 'trader'),
      slot(1, 'orange', 'trader'),
      slot(2, 'pink', 'trader'),
      slot(3, 'black', 'trader'),
    ],
    offices3: [
      slot(0, 'white', 'trader'),
      slot(1, 'orange', 'trader'),
      slot(2, 'pink', 'trader'),
    ],
  },
  {
    id: 'hannover',
    name: 'Hannover',
    x: 795,
    y: 396,
    offices45: [slot(0, 'white', 'trader'), slot(1, 'pink', 'trader')],
    offices3: [slot(0, 'white', 'trader'), slot(1, 'pink', 'trader')],
  },
  {
    id: 'brunswick',
    name: 'Brunswick',
    x: 938,
    y: 472,
    offices45: [slot(0, 'orange', 'trader')],
    offices3: [slot(0, 'orange', 'trader')],
  },
  {
    id: 'stendal',
    name: 'Stendal',
    x: 1218,
    y: 500,
    isEastWest: true,
    offices45: [
      slot(0, 'white', 'trader'),
      slot(1, 'white', 'merchant'),
      slot(2, 'orange', 'trader'),
      slot(3, 'pink', 'trader'),
    ],
    offices3: [
      slot(0, 'white', 'trader'),
      slot(1, 'white', 'merchant'),
      slot(2, 'orange', 'trader'),
    ],
  },

  // Row 4 — Westphalia & Harz Foothills
  {
    id: 'duisburg',
    name: 'Duisburg',
    x: 175,
    y: 668,
    offices45: [slot(0, 'orange', 'trader')],
    offices3: [slot(0, 'orange', 'trader')],
  },
  {
    id: 'dortmund',
    name: 'Dortmund',
    x: 382,
    y: 670,
    offices45: [slot(0, 'white', 'merchant'), slot(1, 'orange', 'trader'), slot(2, 'pink', 'trader')],
    offices3: [slot(0, 'white', 'merchant'), slot(1, 'orange', 'trader')],
  },
  {
    id: 'paderborn',
    name: 'Paderborn',
    x: 640,
    y: 682,
    offices45: [slot(0, 'white', 'trader'), slot(1, 'black', 'merchant')],
    offices3: [slot(0, 'white', 'trader'), slot(1, 'black', 'merchant')],
  },
  {
    id: 'hildesheim',
    name: 'Hildesheim',
    x: 828,
    y: 576,
    offices45: [slot(0, 'white', 'trader'), slot(1, 'black', 'trader')],
    offices3: [slot(0, 'white', 'trader'), slot(1, 'black', 'trader')],
  },
  {
    id: 'goslar',
    name: 'Goslar',
    x: 1032,
    y: 632,
    offices45: [slot(0, 'white', 'trader'), slot(1, 'black', 'trader')],
    offices3: [slot(0, 'white', 'trader'), slot(1, 'black', 'trader')],
  },
  {
    id: 'magdeburg',
    name: 'Magdeburg',
    x: 1228,
    y: 696,
    offices45: [slot(0, 'white', 'merchant'), slot(1, 'orange', 'trader')],
    offices3: [slot(0, 'white', 'merchant'), slot(1, 'orange', 'trader')],
  },

  // Row 5 — Southern Trade Frontier
  {
    id: 'coellen',
    name: 'Coellen',
    x: 146,
    y: 800,
    isCoellen: true,
    offices45: [slot(0, 'white', 'trader', 1), slot(1, 'pink', 'trader')],
    offices3: [slot(0, 'white', 'trader', 1)],
  },
  {
    id: 'warburg',
    name: 'Warburg',
    x: 525,
    y: 822,
    offices45: [slot(0, 'orange', 'trader'), slot(1, 'pink', 'trader')],
    offices3: [slot(0, 'orange', 'trader'), slot(1, 'pink', 'trader')],
  },
  {
    id: 'gottingen',
    name: 'Göttingen',
    x: 782,
    y: 806,
    upgradeTrack: 'actions',
    offices45: [slot(0, 'white', 'trader'), slot(1, 'white', 'merchant'), slot(2, 'pink', 'trader')],
    offices3: [slot(0, 'white', 'trader'), slot(1, 'white', 'merchant')],
  },
  {
    id: 'quedlinburg',
    name: 'Quedlinburg',
    x: 1042,
    y: 748,
    offices45: [slot(0, 'orange', 'merchant'), slot(1, 'pink', 'merchant')],
    offices3: [slot(0, 'orange', 'merchant'), slot(1, 'pink', 'merchant')],
  },
  {
    id: 'halle',
    name: 'Halle',
    x: 1212,
    y: 822,
    upgradeTrack: 'clavis',
    offices45: [slot(0, 'white', 'trader', 1), slot(1, 'orange', 'trader')],
    offices3: [slot(0, 'white', 'trader', 1)],
  },
];

export const CITY_BY_ID: Record<string, CityDef> = Object.fromEntries(CITIES.map((c) => [c.id, c]));

export function getCityOfficeDefs(city: CityDef, mapVariant: MapVariant): OfficeSlotDef[] {
  return mapVariant === 'tight-3' ? city.offices3 : city.offices45;
}

/**
 * All 34 Official Hansa Teutonica Trade Routes (including the 3 Tavern starting routes)
 */
export const ROUTES: RouteDef[] = [
  // North-West & North Coast
  { id: 'groningen-emden', from: 'groningen', to: 'emden', spaces: 3, waypoints: [[288, 224]] },
  { id: 'emden-stade', from: 'emden', to: 'stade', spaces: 3, waypoints: [[568, 168]] },
  { id: 'emden-osnabruck', from: 'emden', to: 'osnabruck', spaces: 4, waypoints: [[352, 290]] },
  { id: 'stade-hamburg', from: 'stade', to: 'hamburg', spaces: 3, waypoints: [[835, 168]] },
  { id: 'hamburg-lubeck', from: 'hamburg', to: 'lubeck', spaces: 3, waypoints: [[1078, 182]] },
  { id: 'hamburg-bremen', from: 'hamburg', to: 'bremen', spaces: 4, waypoints: [[845, 250]] },
  { id: 'hamburg-luneburg', from: 'hamburg', to: 'luneburg', spaces: 4, waypoints: [[1045, 218]] },

  // West & Center-North
  { id: 'kampen-arnheim', from: 'kampen', to: 'arnheim', spaces: 3, waypoints: [[148, 412]] },
  { id: 'kampen-osnabruck', from: 'kampen', to: 'osnabruck', spaces: 2, waypoints: [[268, 396]] },
  {
    id: 'osnabruck-bremen',
    from: 'osnabruck',
    to: 'bremen',
    spaces: 3,
    tavern: true,
    waypoints: [[528, 326]],
  },
  { id: 'bremen-minden', from: 'bremen', to: 'minden', spaces: 3, waypoints: [[615, 366]] },
  { id: 'bremen-hannover', from: 'bremen', to: 'hannover', spaces: 3, waypoints: [[732, 330]] },
  { id: 'hannover-luneburg', from: 'hannover', to: 'luneburg', spaces: 3, waypoints: [[900, 368]] },
  {
    id: 'luneburg-perleberg',
    from: 'luneburg',
    to: 'perleberg',
    spaces: 3,
    tavern: true,
    waypoints: [[1112, 344]],
  },
  { id: 'perleberg-stendal', from: 'perleberg', to: 'stendal', spaces: 3, waypoints: [[1266, 396]] },

  // Central East-West Spine
  { id: 'arnheim-munster', from: 'arnheim', to: 'munster', spaces: 3, waypoints: [[290, 520]] },
  { id: 'arnheim-duisburg', from: 'arnheim', to: 'duisburg', spaces: 3, waypoints: [[202, 578]] },
  { id: 'munster-minden', from: 'munster', to: 'minden', spaces: 3, waypoints: [[528, 526]] },
  { id: 'minden-hannover', from: 'minden', to: 'hannover', spaces: 3, waypoints: [[735, 466]] },
  { id: 'minden-brunswick', from: 'minden', to: 'brunswick', spaces: 3, waypoints: [[806, 502]] },
  { id: 'minden-paderborn', from: 'minden', to: 'paderborn', spaces: 3, waypoints: [[640, 586]] },
  { id: 'brunswick-stendal', from: 'brunswick', to: 'stendal', spaces: 4, waypoints: [[1082, 518]] },

  // Westphalia & Harz
  { id: 'duisburg-dortmund', from: 'duisburg', to: 'dortmund', spaces: 2, waypoints: [[278, 672]] },
  { id: 'dortmund-paderborn', from: 'dortmund', to: 'paderborn', spaces: 3, waypoints: [[510, 686]] },
  { id: 'paderborn-warburg', from: 'paderborn', to: 'warburg', spaces: 3, waypoints: [[602, 766]] },
  { id: 'paderborn-hildesheim', from: 'paderborn', to: 'hildesheim', spaces: 3, waypoints: [[745, 650]] },
  {
    id: 'hildesheim-goslar',
    from: 'hildesheim',
    to: 'goslar',
    spaces: 3,
    tavern: true,
    waypoints: [[930, 598]],
  },
  { id: 'goslar-magdeburg', from: 'goslar', to: 'magdeburg', spaces: 2, waypoints: [[1132, 658]] },
  { id: 'magdeburg-stendal', from: 'magdeburg', to: 'stendal', spaces: 3, waypoints: [[1272, 598]] },
  {
    id: 'goslar-quedlinburg',
    from: 'goslar',
    to: 'quedlinburg',
    spaces: 4,
    waypoints: [[922, 682], [935, 742]],
  },

  // Southern Frontier
  { id: 'coellen-warburg', from: 'coellen', to: 'warburg', spaces: 4, waypoints: [[340, 845]] },
  { id: 'warburg-gottingen', from: 'warburg', to: 'gottingen', spaces: 3, waypoints: [[655, 838]] },
  {
    id: 'gottingen-quedlinburg',
    from: 'gottingen',
    to: 'quedlinburg',
    spaces: 3,
    waypoints: [[930, 818]],
  },
  {
    id: 'quedlinburg-halle',
    from: 'quedlinburg',
    to: 'halle',
    spaces: 4,
    waypoints: [[1038, 822], [1124, 848]],
  },
];

export const ROUTE_BY_ID: Record<string, RouteDef> = Object.fromEntries(ROUTES.map((r) => [r.id, r]));

export const CITY_ROUTES: Record<string, RouteDef[]> = {};
for (const c of CITIES) {
  CITY_ROUTES[c.id] = ROUTES.filter((r) => r.from === c.id || r.to === c.id);
}

/** Precompute route adjacency (two routes are adjacent if they share a city endpoint) */
export const ADJACENT_ROUTES: Record<string, string[]> = {};
for (const r of ROUTES) {
  ADJACENT_ROUTES[r.id] = ROUTES.filter(
    (other) =>
      other.id !== r.id &&
      (other.from === r.from ||
        other.to === r.from ||
        other.from === r.to ||
        other.to === r.to)
  ).map((o) => o.id);
}
