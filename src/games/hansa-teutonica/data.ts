import type {
  AbilityTrack,
  BonusMarkerKind,
  CityDef,
  MapVariant,
  OfficeSlotDef,
  PieceType,
  PlayerColorId,
  PrivilegeColor,
  RouteDef,
} from './types';

export const PLAYER_COLORS: Record<PlayerColorId, { id: PlayerColorId; label: string; hex: string; darkHex: string }> = {
  red: { id: 'red', label: 'Red', hex: '#c93b34', darkHex: '#7d1e19' },
  blue: { id: 'blue', label: 'Blue', hex: '#2e6ec8', darkHex: '#183e78' },
  green: { id: 'green', label: 'Green', hex: '#2f8f53', darkHex: '#19542f' },
  yellow: { id: 'yellow', label: 'Yellow', hex: '#d9a426', darkHex: '#825d0c' },
  purple: { id: 'purple', label: 'Purple', hex: '#8947b5', darkHex: '#4f226d' },
};

export const PLAYER_COLOR_ORDER: PlayerColorId[] = ['red', 'blue', 'green', 'yellow', 'purple'];

export const PRIVILEGE_ORDER: PrivilegeColor[] = ['white', 'orange', 'pink', 'black'];

export const PRIVILEGE_META: Record<
  PrivilegeColor,
  { label: string; fill: string; stroke: string; text: string }
> = {
  white: {
    label: 'white',
    fill: '#f5efe2',
    stroke: '#8a7a62',
    text: '#2d2418',
  },
  orange: {
    label: 'orange',
    fill: '#dd7f2a',
    stroke: '#8a4610',
    text: '#fff8ec',
  },
  pink: {
    label: 'pink',
    fill: '#c43a6b',
    stroke: '#72183a',
    text: '#fff5f8',
  },
  black: {
    label: 'black',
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
/** 99: all pieces from the stock. */
export const BURSA_TRACK_VALUES = [3, 5, 7, 99] as const;
export const CLAVIS_TRACK_VALUES = [1, 2, 2, 3, 4] as const;

/** The five skills. Each has one name, the same on the map, on the desk, in every choice and in the rules. */
export const ABILITY_META: Record<
  AbilityTrack,
  {
    id: AbilityTrack;
    name: string;
    /** As it is printed on the real board. */
    latin: string;
    cityId: string;
    cityName: string;
    maxSteps: number;
    pieceTypeOnDesk: PieceType;
    /** What it is good for. */
    what: string;
  }
> = {
  actions: {
    id: 'actions',
    name: 'Actions',
    latin: 'Actiones',
    cityId: 'gottingen',
    cityName: 'Göttingen',
    maxSteps: 5,
    pieceTypeOnDesk: 'trader',
    what: 'How many actions you have every turn.',
  },
  privilegium: {
    id: 'privilegium',
    name: 'Office colors',
    latin: 'Privilegium',
    cityId: 'stade',
    cityName: 'Stade',
    maxSteps: 3,
    pieceTypeOnDesk: 'trader',
    what: 'Which offices you may open.',
  },
  liber: {
    id: 'liber',
    name: 'Move',
    latin: 'Liber Sophiae',
    cityId: 'groningen',
    cityName: 'Groningen',
    maxSteps: 3,
    pieceTypeOnDesk: 'merchant',
    what: 'How many of your pieces you may move with one action. Each step also frees a disc.',
  },
  bursa: {
    id: 'bursa',
    name: 'Income',
    latin: 'Bursa',
    cityId: 'lubeck',
    cityName: 'Lübeck',
    maxSteps: 3,
    pieceTypeOnDesk: 'trader',
    what: 'How many pieces you get back with one Income.',
  },
  clavis: {
    id: 'clavis',
    name: 'Keys',
    latin: 'Clavis Urbis',
    cityId: 'halle',
    cityName: 'Halle',
    maxSteps: 4,
    pieceTypeOnDesk: 'trader',
    what: 'How many points each of your connected offices brings at the end.',
  },
};

/** A finished skill is worth this at the end. Keys bring their points with the offices. */
export const FINISHED_SKILL_VP = 4;

/** What a skill gives after so many steps: "3", "orange", "all", "×2". */
export function skillValue(track: AbilityTrack, level: number): string {
  const values = { actions: ACTION_TRACK_VALUES, privilegium: PRIVILEGIUM_TRACK_VALUES, liber: LIBER_TRACK_VALUES, bursa: BURSA_TRACK_VALUES, clavis: CLAVIS_TRACK_VALUES }[track];
  const value = values[Math.min(level, values.length - 1)];
  if (typeof value === 'string') return PRIVILEGE_META[value].label;
  return track === 'clavis' ? `×${value}` : value === 99 ? 'all' : String(value);
}

/** The same in a few words, for the end of a sentence: "3 every turn". */
export function skillWords(track: AbilityTrack, level: number): string {
  const value = skillValue(track, level);
  switch (track) {
    case 'actions': return `${value} every turn`;
    case 'privilegium': return `${value} offices too`;
    case 'liber': return `${value} pieces at a time`;
    case 'bursa': return `${value} pieces at a time`;
    case 'clavis': return `${value.slice(1)} ${value === '×1' ? 'point' : 'points'} for each connected office`;
  }
}

export const ALL_ABILITY_TRACKS: AbilityTrack[] = ['actions', 'privilegium', 'bursa', 'liber', 'clavis'];

/** The markers on the roads. `title` is short enough for the map, and the same everywhere. */
export const BONUS_MARKER_META: Record<BonusMarkerKind, { title: string; text: string }> = {
  'extra-post': {
    title: 'Extra office',
    text: 'Use it while you claim a road: one of its pieces becomes an extra office in one of its two cities, even in a full one. Somebody must have an office there already.',
  },
  'exchange-offices': {
    title: 'Swap offices',
    text: 'Swap one of your offices with the one next to it in the same city. Colors and shapes do not matter.',
  },
  'move-3': {
    title: 'Move rivals',
    text: 'Move up to 3 pieces of the others to free houses anywhere on the map.',
  },
  develop: {
    title: 'Better skill',
    text: 'Improve one skill of your choice by a step.',
  },
  'actions-3': {
    title: '+3 actions',
    text: 'You get 3 more actions in this turn.',
  },
  'actions-4': {
    title: '+4 actions',
    text: 'You get 4 more actions in this turn.',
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
  pieceType: PieceType,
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
    offices3: [slot(0, 'white', 'merchant', 1)],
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
    x: 636,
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
    x: 808,
    y: 390,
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
    offices3: [slot(0, 'orange', 'trader', 1), slot(1, 'pink', 'trader')],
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
  { id: 'minden-hannover', from: 'minden', to: 'hannover', spaces: 3, waypoints: [[700, 396]] },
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

export const cityName = (cityId: string): string => CITY_BY_ID[cityId]?.name ?? cityId;
/** "Stade–Hamburg" */
export const roadName = (routeId: string): string => {
  const road = ROUTE_BY_ID[routeId];
  return road ? `${cityName(road.from)}–${cityName(road.to)}` : routeId;
};
export const pieceWord = (piece: PieceType): string => (piece === 'merchant' ? 'disc' : 'cube');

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
