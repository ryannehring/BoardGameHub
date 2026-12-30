import { CITIES, CITY_BY_ID, ROUTE_BY_ID, ROUTES, getCityOfficeDefs } from './data';
import { getActivePlayer, getEligibleBonusPlacementRoutes, getPlayerLiberMax, isRouteCompleteForPlayer } from './engine';
import type { CityDef, HansaState, MapVariant, MovePieceStep, PlacedPiece, RouteDef } from './types';

/* Where everything is on the map, and what can be tapped there. */

export interface Spot { x: number; y: number }
export interface Box extends Spot { width: number; height: number }
export interface House { routeId: string; slotIndex: number }

export const MAP = { width: 1400, height: 933 };
/** What matters, inside the mosaic border. */
export const INSIDE: Box = { x: 84, y: 60, width: 1212, height: 804 };

export const FULL_CITIES: Box = { x: 90, y: 64, width: 298, height: 50 };
export const EAST_WEST: Box = { x: 252, y: 452, width: 122, height: 52 };
export const COELLEN: Box = { x: 228, y: 706, width: 220, height: 58 };
export const coellenSpot = (index: number): Spot => ({ x: COELLEN.x + 30 + index * 53, y: COELLEN.y + 38 });

export const TICKET = { width: 98, height: 36 };
export const PILL = { width: 76, height: 30 };
/** Where a new marker can go. */
export const PLUS = { width: 34, height: 34 };

/** Beside each road, where they cover no house and no name: the middle of its marker, and of its “Claim” button. */
const BESIDE: Record<string, readonly [number, number, number, number]> = {
  'groningen-emden': [310, 233, 300, 147],
  'emden-stade': [565, 120, 570, 193],
  'emden-osnabruck': [444, 308, 322, 268],
  'stade-hamburg': [858, 100, 768, 92],
  'hamburg-lubeck': [1079, 194, 1083, 114],
  'hamburg-bremen': [868, 270, 800, 204],
  'hamburg-luneburg': [935, 232, 1079, 243],
  'kampen-arnheim': [221, 404, 211, 440],
  'kampen-osnabruck': [285, 337, 239, 305],
  'osnabruck-bremen': [567, 376, 506, 273],
  'bremen-minden': [566, 419, 690, 370],
  'bremen-hannover': [812, 308, 776, 270],
  'hannover-luneburg': [916, 411, 902, 304],
  'luneburg-perleberg': [1106, 365, 1099, 281],
  'perleberg-stendal': [1176, 415, 1172, 451],
  'arnheim-munster': [296, 557, 414, 493],
  'arnheim-duisburg': [254, 596, 128, 600],
  'munster-minden': [505, 479, 526, 564],
  'minden-hannover': [762, 453, 851, 449],
  'minden-brunswick': [766, 527, 863, 521],
  'minden-paderborn': [708, 586, 579, 600],
  'brunswick-stendal': [1071, 460, 1062, 537],
  'duisburg-dortmund': [276, 635, 366, 621],
  'dortmund-paderborn': [521, 644, 518, 715],
  'paderborn-warburg': [505, 748, 676, 730],
  'paderborn-hildesheim': [764, 690, 818, 656],
  'hildesheim-goslar': [945, 556, 921, 643],
  'goslar-magdeburg': [1150, 606, 1118, 704],
  'magdeburg-stendal': [1170, 566, 1182, 640],
  'goslar-quedlinburg': [888, 713, 1026, 696],
  'coellen-warburg': [339, 784, 436, 786],
  'warburg-gottingen': [647, 791, 690, 758],
  'gottingen-quedlinburg': [930, 844, 924, 753],
  'quedlinburg-halle': [1150, 750, 1032, 849],
};

export interface RoadShape {
  path: string;
  houses: Spot[];
  /** Houses grow as far as their neighbors allow. */
  scale: number;
  /** Beside the road: for a marker, and for a button. A string ties the marker to the road at `tie`. */
  ticket: Spot;
  tie: Spot;
  pill: Spot;
}

export interface CityShape {
  offices: Spot[];
  /** The box with the offices, and the plate with the name under it. */
  width: number;
  plate: number;
  /** All of it, with the skill that the city teaches. */
  box: Box;
  /** The same in parts: no house stands on them. */
  parts: Box[];
  /** The picture of the skill, and its name. Some have no room under the city. */
  skill?: { picture: Spot; name: Spot; width: number };
}

export interface MapShape { roads: Record<string, RoadShape>; cities: Record<string, CityShape> }

const OFFICE_W = 24;
const OFFICE_GAP = 3;
const SKILL_NAMES = { actions: 64, privilegium: 100, liber: 50, bursa: 62, clavis: 46 };
/** How wide a name is in the letters of the map. */
const nameWidth = (name: string): number => [...name].reduce((sum, c) => sum + (/[ijl]/.test(c) ? 5.2 : /[frt]/.test(c) ? 7 : /[mMW]/.test(c) ? 15 : 10.2), 0);

export const around = ({ x, y }: Spot, { width, height }: { width: number; height: number }): Box => ({ x: x - width / 2, y: y - height / 2, width, height });
export const holds = (box: Box, { x, y }: Spot, more = 0): boolean => (
  x >= box.x - more && x <= box.x + box.width + more && y >= box.y - more && y <= box.y + box.height + more
);

/** Extra offices stand left of the city, each new one further left. */
export const extraOfficeSpot = (city: CityDef, shape: CityShape, index: number): Spot => ({ x: city.x - shape.width / 2 - 14 - index * 17, y: city.y - 8 });

function cityShape(city: CityDef, variant: MapVariant): CityShape {
  const defs = getCityOfficeDefs(city, variant);
  const row = defs.length * OFFICE_W + (defs.length - 1) * OFFICE_GAP;
  const width = Math.max(66, row + 14);
  const plate = Math.max(width + 6, nameWidth(city.name) + 12);
  const above = city.y > 780;
  const skill = city.upgradeTrack && {
    picture: { x: city.x + width / 2 + 16, y: city.y - 8 },
    name: { x: city.x, y: city.y + (above ? -38 : 41) },
    width: SKILL_NAMES[city.upgradeTrack],
  };
  const left = Math.max(plate, skill?.width ?? 0) / 2;
  const [top, bottom] = [skill && above ? 48 : 29, skill && !above ? 51 : 33];
  return {
    offices: defs.map((_, i) => ({ x: city.x - row / 2 + i * (OFFICE_W + OFFICE_GAP) + OFFICE_W / 2, y: city.y - 7 })),
    width, plate, skill,
    box: { x: city.x - left, y: city.y - top, width: left + Math.max(left, skill ? width / 2 + 32 : 0), height: top + bottom },
    parts: [
      { x: city.x - width / 2, y: city.y - 28, width, height: 44 },
      { x: city.x - plate / 2, y: city.y + 10, width: plate, height: 22 },
      ...(skill ? [around(skill.picture, { width: 31, height: 34 }), around(skill.name, { width: skill.width, height: 18 })] : []),
    ],
  };
}

const between = (a: Spot, b: Spot, t: number): Spot => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

function bezier(points: readonly Spot[], t: number): Spot {
  let now = points;
  while (now.length > 1) {
    const from = now;
    now = from.slice(1).map((p, i) => between(from[i], p, t));
  }
  return now[0];
}

/** So close to a part of a city can the middle of a house be. */
const HOUSE_ROOM = 15;

/** A road, with its houses spread evenly between the two cities, and clear of both. */
function roadLine(route: RouteDef, cities: Record<string, CityShape>): { path: string; houses: Spot[]; closest: (to: Spot) => Spot } {
  const [from, to] = [CITY_BY_ID[route.from], CITY_BY_ID[route.to]];
  const points: Spot[] = [from, ...(route.waypoints ?? []).map(([x, y]) => ({ x, y })), to].map(({ x, y }) => ({ x, y }));
  const [start, ...rest] = points.map(({ x, y }) => `${x} ${y}`);
  const path = `M ${start} ${['L', 'Q', 'C'][rest.length - 1]} ${rest.join(' ')}`;
  const dense = Array.from({ length: 81 }, (_, i) => bezier(points, i / 80));
  const far = [0];
  dense.slice(1).forEach((p, i) => far.push(far[i] + Math.hypot(p.x - dense[i].x, p.y - dense[i].y)));
  const length = far[far.length - 1];
  const at = (distance: number): Spot => {
    const i = Math.max(1, far.findIndex((d) => d >= Math.min(distance, length)));
    return between(dense[i - 1], dense[i], (distance - far[i - 1]) / (far[i] - far[i - 1] || 1));
  };
  const steps = Array.from({ length: Math.floor(length) }, (_, i) => i);
  const clear = (distance: number, city: CityDef) => !cities[city.id].parts.some((part) => holds(part, at(distance), HOUSE_ROOM));
  const first = steps.find((d) => clear(d, from)) ?? 0;
  const last = length - (steps.find((d) => clear(length - d, to)) ?? 0);
  const houses = Array.from({ length: route.spaces }, (_, i) => at(first + (i / (route.spaces - 1)) * (last - first)));
  const off = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);
  return { path, houses, closest: (to) => dense.reduce((a, b) => (off(b, to) < off(a, to) ? b : a)) };
}

function buildShape(variant: MapVariant): MapShape {
  const cities = Object.fromEntries(CITIES.map((c) => [c.id, cityShape(c, variant)]));
  const roads = Object.fromEntries(ROUTES.map((route) => {
    const { path, houses, closest } = roadLine(route, cities);
    const gaps = houses.slice(1).map((h, i) => Math.hypot(h.x - houses[i].x, h.y - houses[i].y));
    const [x, y, pillX, pillY] = BESIDE[route.id];
    return [route.id, { path, houses, scale: Math.min(1.25, Math.min(...gaps) / 26), ticket: { x, y }, tie: closest({ x, y }), pill: { x: pillX, y: pillY } }];
  }));
  return { roads, cities };
}

const shapes = new Map<MapVariant, MapShape>();
export function mapShape(variant: MapVariant): MapShape {
  let shape = shapes.get(variant);
  if (!shape) shapes.set(variant, shape = buildShape(variant));
  return shape;
}

/** At least this large, around the same middle. */
export function grown({ x, y, width, height }: Box, leastWidth: number, leastHeight: number): Box {
  const [w, h] = [Math.max(width, leastWidth), Math.max(height, leastHeight)];
  return { x: x + (width - w) / 2, y: y + (height - h) / 2, width: w, height: h };
}

/** A frame around these places, with some of the map around them. */
export function frame(spots: readonly Spot[], margin: number, least = 0): Box {
  const [xs, ys] = [spots.map((s) => s.x), spots.map((s) => s.y)];
  const [x, y] = [Math.min(...xs) - margin, Math.min(...ys) - margin];
  return grown({ x, y, width: Math.max(...xs) + margin - x, height: Math.max(...ys) + margin - y }, least, 0);
}

/** Whole roads, with the names of their cities. */
export const roadFrame = (shape: MapShape, routeIds: readonly string[], least?: number): Box => (
  frame(routeIds.flatMap((id) => [...shape.roads[id].houses, shape.roads[id].ticket, shape.roads[id].pill, CITY_BY_ID[ROUTE_BY_ID[id].from], CITY_BY_ID[ROUTE_BY_ID[id].to]]), 46, least)
);

/** So much of the map a phone shows by itself: the names are readable, and the neighbors are in sight. */
export const CLOSE_WIDTH = 460;
/** With this much, they still are. */
const READABLE = { width: 600, height: 500 };

/** The roads for a piece that was pushed out. If they reach too far, most of them are seen from the road that it stood on. */
export function pushFrame(shape: MapShape, originRouteId: string, routeIds: readonly string[]): Box {
  const all = roadFrame(shape, routeIds);
  if (all.width <= READABLE.width && all.height <= READABLE.height) return all;
  const { houses } = shape.roads[originRouteId];
  const near = around(between(houses[0], houses[houses.length - 1], 0.5), READABLE);
  const wanted = routeIds.flatMap((id) => shape.roads[id].houses);
  return wanted.filter((house) => holds(near, house)).length >= wanted.length * 0.6 ? near : all;
}

// ---- What can be tapped ----

/** What the next tap on the map means. */
export type Mode = 'place' | 'push' | 'move' | 'claim' | 'swap' | 'rivals';

export interface Picking {
  mode: Mode;
  /** A piece that was picked up. */
  held: House | null;
  /** Pieces that have a new house already. They go when the player says so. */
  moves: readonly MovePieceStep[];
}

export type Tone = 'go' | 'gold' | 'push';
export interface Targets {
  houses: ReadonlyMap<string, Tone>;
  /** Roads that can be claimed, or that wait for a piece or a new marker. */
  roads: ReadonlyMap<string, 'claim' | 'marker' | 'piece'>;
  cities: ReadonlySet<string>;
}

export const NO_TARGETS: Targets = { houses: new Map(), roads: new Map(), cities: new Set() };
export const houseKey = ({ routeId, slotIndex }: House): string => `${routeId}:${slotIndex}`;
export const MOST_RIVALS = 3;
/** What it costs to push this piece off its road, besides the piece that takes its place. */
export const pushPrice = (piece: PlacedPiece): number => (piece.pieceType === 'merchant' ? 2 : 1);

/** Where this player can swap an office with a neighbor in this city: the left one of each pair. */
export const swapPairs = (state: HansaState, playerId: string, cityId: string): number[] => {
  const offices = state.cityOffices[cityId];
  return offices.flatMap((a, i) => {
    const b = offices[i + 1];
    return a && b && (a.ownerId === playerId) !== (b.ownerId === playerId) ? [i] : [];
  });
};

/** What the player who has to act can tap now. */
export function targetsFor(state: HansaState, { mode, held, moves }: Picking): Targets {
  const { pendingPrompt: prompt, routeSpaces } = state;
  const houses = new Map<string, Tone>();
  const roads = new Map<string, 'claim' | 'marker' | 'piece'>();
  const cities = new Set<string>();
  const each = (tone: (key: string, piece: PlacedPiece | null, routeId: string) => Tone | null) => {
    for (const [routeId, spaces] of Object.entries(routeSpaces)) {
      spaces.forEach((piece, slotIndex) => {
        const key = houseKey({ routeId, slotIndex });
        const is = tone(key, piece, routeId);
        if (is) houses.set(key, is);
      });
    }
  };

  if (prompt?.kind === 'displace-relocate') {
    prompt.allowedRouteIds.forEach((id) => roads.set(id, 'piece'));
    each((_, piece, routeId) => (!piece && roads.has(routeId) ? 'gold' : null));
  } else if (prompt?.kind === 'place-replacement-bonus') {
    getEligibleBonusPlacementRoutes(state).forEach((id) => roads.set(id, 'marker'));
  } else if (!prompt && state.phase === 'playing') {
    const me = getActivePlayer(state);
    const pieces = me.supplyTraders + me.supplyMerchants;
    const acts = state.actionsRemaining > 0;
    if (mode === 'rivals' || (mode === 'move' && acts)) {
      const gone = new Set(moves.map((m) => houseKey({ routeId: m.fromRouteId, slotIndex: m.fromSlotIndex })));
      const filled = new Set(moves.map((m) => houseKey({ routeId: m.toRouteId, slotIndex: m.toSlotIndex })));
      const more = moves.length < (mode === 'move' ? getPlayerLiberMax(me) : MOST_RIVALS);
      each((key, piece) => {
        if (held) return key === houseKey(held) ? 'gold' : (!piece || gone.has(key)) && !filled.has(key) ? 'go' : null;
        if (filled.has(key)) return 'gold';
        if (!more || !piece || gone.has(key) || (piece.ownerId === me.id) !== (mode === 'move')) return null;
        return mode === 'move' ? 'gold' : 'push';
      });
    } else if (mode === 'swap') {
      for (const { id } of CITIES) if (swapPairs(state, me.id, id).length) cities.add(id);
    } else if (acts && mode === 'push') {
      each((_, piece) => (piece && piece.ownerId !== me.id && pieces > pushPrice(piece) ? 'push' : null));
    } else if (acts) {
      for (const { id } of ROUTES) if (isRouteCompleteForPlayer(state, id, me.id)) roads.set(id, 'claim');
      if (mode === 'place' && pieces > 0) each((_, piece) => (piece ? null : 'go'));
    }
  }
  return { houses, roads, cities };
}

export type MapHit =
  | ({ kind: 'house' } & House)
  /** `button`: its “Claim” button, and not one of its houses. */
  | { kind: 'road'; routeId: string; button?: boolean }
  | { kind: 'marker'; routeId: string }
  | { kind: 'city'; cityId: string }
  /** The sign with the full cities: when does the game end? */
  | { kind: 'end' };

/** The signs on the map, and what tells more about each one. */
const SIGNS: readonly (readonly [Box, MapHit])[] = [
  [FULL_CITIES, { kind: 'end' }],
  [EAST_WEST, { kind: 'city', cityId: 'arnheim' }],
  [COELLEN, { kind: 'city', cityId: 'coellen' }],
];

/**
 * What was tapped. A finger is wider than a house, so it means the closest one that can be tapped; a mouse means
 * exactly what is under it. `k`: how large a unit of the map is on the screen.
 */
export function hitAt(state: HansaState, targets: Targets, at: Spot, k: number, finger: boolean): { hit: MapHit; legal: boolean } | null {
  const shape = mapShape(state.mapVariant);
  let near: { d: number; hit: MapHit } | null = null;
  let legal: { d: number; hit: MapHit } | null = null;
  const offer = (d: number, hit: MapHit, isLegal: boolean) => {
    if (!near || d < near.d) near = { d, hit };
    if (isLegal && (!legal || d < legal.d)) legal = { d, hit };
  };
  for (const { id: routeId } of ROUTES) {
    const { houses, pill, ticket, scale } = shape.roads[routeId];
    const road = targets.roads.get(routeId);
    const room = finger ? 6 / k : 0;
    if (road === 'claim' && holds(around(pill, PILL), at, room)) return { hit: { kind: 'road', routeId, button: true }, legal: true };
    if (road === 'marker' && holds(around(ticket, PLUS), at, room)) return { hit: { kind: 'road', routeId }, legal: true };
    if (state.routeBonusMarkers[routeId] && holds(around(ticket, TICKET), at)) offer(0.5, { kind: 'marker', routeId }, false);
    houses.forEach((h, slotIndex) => {
      const d = Math.max(0, Math.hypot(h.x - at.x, h.y - at.y) - 13 * scale);
      const house = { kind: 'house', routeId, slotIndex } as const;
      if (road && road !== 'piece') offer(d, { kind: 'road', routeId }, true);
      else offer(d, house, targets.houses.has(houseKey(house)));
    });
  }
  for (const { id: cityId } of CITIES) {
    const box = shape.cities[cityId].box;
    const d = Math.hypot(Math.max(box.x - at.x, 0, at.x - box.x - box.width), Math.max(box.y - at.y, 0, at.y - box.y - box.height));
    offer(d + 1, { kind: 'city', cityId }, targets.cities.has(cityId));
  }
  const reach = finger ? Math.max(34 / k - 14, 38) : 5;
  // The narrowing of a variable that is set in a callback is lost here.
  const [nearest, best] = [near, legal] as [{ d: number; hit: MapHit } | null, { d: number; hit: MapHit } | null];
  const sign = SIGNS.find(([box]) => holds(box, at));
  if (sign && !(finger && best && best.d < 8)) return { hit: sign[1], legal: false };
  if (best && best.d <= reach && (!nearest || best.d <= nearest.d + (finger ? Math.max(12 / k, 18) : 1))) return { hit: best.hit, legal: true };
  return nearest && nearest.d <= Math.min(reach, 16 / k) ? { hit: nearest.hit, legal: false } : null;
}

/** With the arrow keys: the closest thing that can be tapped in this direction. */
export function neighbor(state: HansaState, targets: Targets, from: MapHit | null, [dx, dy]: readonly [number, number]): MapHit | null {
  const { roads } = mapShape(state.mapVariant);
  const all = ROUTES.flatMap(({ id: routeId }): { hit: MapHit; at: Spot }[] => {
    const road = targets.roads.get(routeId);
    if (road && road !== 'piece') return [{ hit: { kind: 'road', routeId }, at: road === 'claim' ? roads[routeId].pill : roads[routeId].ticket }];
    return roads[routeId].houses.flatMap((at, slotIndex) => (targets.houses.has(houseKey({ routeId, slotIndex })) ? [{ hit: { kind: 'house' as const, routeId, slotIndex }, at }] : []));
  });
  for (const city of CITIES) if (targets.cities.has(city.id)) all.push({ hit: { kind: 'city', cityId: city.id }, at: city });
  const name = (hit: MapHit | null) => (hit?.kind === 'house' ? houseKey(hit) : hit?.kind === 'city' ? hit.cityId : hit && 'routeId' in hit ? hit.routeId : null);
  const start = all.find(({ hit }) => name(hit) === name(from))?.at;
  if (!start) return all[0]?.hit ?? null;
  let best: { hit: MapHit; far: number } | null = null;
  for (const { hit, at } of all) {
    const ahead = (at.x - start.x) * dx + (at.y - start.y) * dy;
    if (ahead < 4) continue;
    const far = ahead + 2.5 * Math.abs((at.x - start.x) * dy - (at.y - start.y) * dx);
    if (!best || far < best.far) best = { hit, far };
  }
  return best?.hit ?? from;
}
