import type { PanZoomRect } from '../../hub/PanZoomStage';
import { EDGE_BY_ID, LINK_EDGES, LOCATION_BY_ID, LOCATIONS } from './data';
import type { LinkEdgeDef, LocationDef } from './types';

/* Where everything lies on the painted map. All numbers are units of its 1440 x 810 view. */

export const VIEW_W = 1440;
export const VIEW_H = 810;
/** The side of a building space. */
export const SPACE = 33;
const SPACE_STEP = 36;

export interface Point { x: number; y: number }

export function mapXY(loc: LocationDef): Point {
  return { x: Math.round(196 + (loc.x / 1200) * 1054), y: Math.round(50 + (loc.y / 675) * 594) };
}

/** The middle of a building space, seen from the middle of its town. */
export function spaceOffset(total: number, index: number): Point {
  if (total === 4) return { x: ((index % 2) - 0.5) * SPACE_STEP, y: (Math.floor(index / 2) - 0.5) * SPACE_STEP };
  return { x: (index - (total - 1) / 2) * SPACE_STEP, y: 0 };
}

/** What a name plate says. Large letters need short names. */
export function plateName({ name, isFarmBrewery }: LocationDef, letters: number): string {
  if (isFarmBrewery && letters > 12.5) return 'Farm';
  return letters > 15 ? name.replace('-on-Trent', '') : name;
}

export const plateWidth = (name: string, letters: number): number => Math.round(name.length * letters * 0.57 + letters + 4);
export const plateHeight = (letters: number): number => Math.round(letters * 1.45);
/** The middle of the name plate below a town. */
export const plateY = ({ slots }: LocationDef, letters: number): number => (slots.length === 4 ? SPACE_STEP : SPACE / 2) + 3 + plateHeight(letters) / 2;

/** A merchant town: its name, what it buys, and two short lines. */
export function merchantBox({ name, merchantSlotCount = 1 }: LocationDef, letters: number) {
  const plate = plateHeight(letters);
  const note = Math.max(11.5, letters * 0.7);
  return { width: Math.max(note * 10.4, merchantSlotCount * 44 + 16, plateWidth(name, letters)), top: -20 - plate, plate, note, bottom: 23 + note * 2.55 };
}

interface Box { x0: number; y0: number; x1: number; y1: number }

const boxAt = ({ x, y }: Point, w: number, h: number): Box => ({ x0: x - w / 2, y0: y - h / 2, x1: x + w / 2, y1: y + h / 2 });
const shared = (a: Box, b: Box): number => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));

function townBoxes(letters: number): Box[] {
  return LOCATIONS.flatMap((loc) => {
    const at = mapXY(loc);
    if (loc.isMerchant) {
      const { width, top, bottom } = merchantBox(loc, letters);
      return [{ x0: at.x - width / 2, y0: at.y + top, x1: at.x + width / 2, y1: at.y + bottom }];
    }
    const four = loc.slots.length === 4;
    const across = four ? 2 : loc.slots.length;
    return [
      boxAt(at, across * SPACE_STEP, four ? 2 * SPACE_STEP : SPACE_STEP),
      boxAt({ x: at.x, y: at.y + plateY(loc, letters) }, plateWidth(plateName(loc, letters), letters), plateHeight(letters)),
    ];
  });
}

export interface LinkPlace extends Point {
  edge: LinkEdgeDef;
  /** The way of the water or the rails. */
  path: string;
  /** From the link to the farm it passes. */
  branch?: string;
  /** How the boat or the engine is turned. */
  angle: number;
  /** Where the price stands while the link can be chosen, and the point of the way it belongs to. */
  price: Point & { of: Point };
}

export const LINK_W = 50;
export const LINK_H = 23;

/** The price of a link: as large as a finger needs it on a phone. */
export const priceSize = (letters: number): { w: number; h: number } => (letters > 18 ? { w: 46, h: 27 } : { w: 42, h: 23 });

/** Links are drawn slightly bent, each to its own side. */
function bendOf({ id }: LinkEdgeDef, from: Point, to: Point): Point {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  const bend = (h % 2 === 0 ? 1 : -1) * Math.min(22, len * 0.12);
  return { x: (from.x + to.x) / 2 - (dy / len) * bend, y: (from.y + to.y) / 2 + (dx / len) * bend };
}

/** From one end of a link to the other: the middle is best. */
const ALONG = [0.5, 0.45, 0.55, 0.4, 0.6, 0.35, 0.65, 0.3, 0.7];
/** From the way of a link, how far its boat or its price may step aside. The nearest come first. */
const BESIDE: readonly (readonly [number, number])[] = [
  [0, 0], ...[10, 18, 26, 34, 42, 50, 58].flatMap((r) => Array.from({ length: 12 }, (_, i) => [r * Math.cos((i * Math.PI) / 6), r * Math.sin((i * Math.PI) / 6)] as const)),
];

const covering = (box: Box, others: readonly Box[]): number => others.reduce((n, b) => n + shared(box, b), 0);

/**
 * Every link with the place for its boat or engine, and for its price: on the way, or beside it where a town or
 * another link is in the way. Between two towns that lie close together a boat lies flat.
 */
function layLinks(letters: number): LinkPlace[] {
  const allTowns = townBoxes(letters);
  const taken: Box[] = [];
  const prices: Box[] = [];
  const { w, h } = priceSize(letters);
  const lay = (edge: LinkEdgeDef): LinkPlace => {
    const from = mapXY(LOCATION_BY_ID[edge.from]);
    const to = mapXY(LOCATION_BY_ID[edge.to]);
    const by = bendOf(edge, from, to);
    const near = (b: Box) => b.x1 > Math.min(from.x, to.x) - 100 && b.x0 < Math.max(from.x, to.x) + 100 && b.y1 > Math.min(from.y, to.y) - 100 && b.y0 < Math.max(from.y, to.y) + 100;
    const towns = allTowns.filter(near);
    const steep = (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
    const along = steep > 90 ? steep - 180 : steep < -90 ? steep + 180 : steep;
    let best = { x: by.x, y: by.y, of: by, angle: along, box: boxAt(by, LINK_W, LINK_H), cost: Infinity };
    let price = { x: by.x, y: by.y, of: by, box: boxAt(by, w, h), cost: Infinity };
    for (const t of ALONG) {
      const way = { x: (1 - t) ** 2 * from.x + 2 * t * (1 - t) * by.x + t * t * to.x, y: (1 - t) ** 2 * from.y + 2 * t * (1 - t) * by.y + t * t * to.y };
      for (const [dx, dy] of BESIDE) {
        const aside = 160 * Math.abs(t - 0.5) + 5 * Math.hypot(dx, dy);
        if (aside >= price.cost && aside >= best.cost) break;
        const at = { x: way.x + dx, y: way.y + dy };
        const box = boxAt(at, w, h);
        const cost = 3 * covering(box, towns) + 6 * covering(box, prices) + aside;
        if (cost < price.cost) price = { ...at, of: way, box, cost };
        for (const angle of [along, along / 2, 0]) {
          const turn = (Math.abs(angle) * Math.PI) / 180;
          const hull = boxAt(at, LINK_W * Math.cos(turn) + LINK_H * Math.sin(turn), LINK_W * Math.sin(turn) + LINK_H * Math.cos(turn));
          const worse = covering(hull, towns) + 1.5 * covering(hull, taken) + aside + 0.5 * Math.abs(angle - along);
          if (worse < best.cost) best = { ...at, of: way, angle, box: hull, cost: worse };
        }
      }
    }
    taken.push(best.box);
    prices.push(price.box);
    const farm = edge.via ? mapXY(LOCATION_BY_ID[edge.via]) : null;
    return {
      edge, x: best.x, y: best.y, angle: best.angle, price: { x: price.x, y: price.y, of: price.of },
      path: `M ${from.x} ${from.y} Q ${by.x.toFixed(1)} ${by.y.toFixed(1)} ${to.x} ${to.y}`,
      ...(farm && { branch: `M ${best.of.x.toFixed(1)} ${best.of.y.toFixed(1)} Q ${((best.of.x + farm.x) / 2).toFixed(1)} ${(Math.max(best.of.y, farm.y) + 26).toFixed(1)} ${farm.x} ${farm.y}` }),
    };
  };
  // The short ones have the least room, so they choose first.
  const lengthOf = ({ from, to }: LinkEdgeDef) => {
    const a = mapXY(LOCATION_BY_ID[from]);
    const b = mapXY(LOCATION_BY_ID[to]);
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  const former = Object.values(EDGE_BY_ID).filter((e) => !LINK_EDGES.includes(e));
  return [...[...LINK_EDGES].sort((a, b) => lengthOf(a) - lengthOf(b)), ...former].map(lay);
}

const laid = new Map<number, Map<string, LinkPlace>>();

export function linkPlaces(letters: number): Map<string, LinkPlace> {
  let places = laid.get(letters);
  if (!places) {
    places = new Map(layLinks(letters).map((place) => [place.edge.id, place]));
    laid.set(letters, places);
  }
  return places;
}

/** On the map now: every link of the game, and those of an old match that the corrected map no longer has. */
export const linksOnMap = (built: Readonly<Record<string, unknown>>): string[] => {
  const all = LINK_EDGES.map((e) => e.id);
  return [...all, ...Object.keys(built).filter((id) => EDGE_BY_ID[id] && !all.includes(id))];
};

/** All the towns, with what is written on them. */
export const TOWNS: PanZoomRect = { x: 202, y: 70, width: 976, height: 568 };

/** The part of the map that fills a frame of this size and shows every town above a strip for buttons, and how large it is drawn. */
export function frameOfTowns(w: number, h: number, strip: number): { bounds: PanZoomRect; scale: number } {
  const scale = Math.min(w / TOWNS.width, (h - strip) / TOWNS.height);
  const width = w / scale;
  const height = h / scale;
  // The picture ends somewhere, and the frame must not show what is beyond it.
  const start = (from: number, size: number, all: number) => (size >= all ? (all - size) / 2 : Math.max(0, Math.min(all - size, from)));
  return {
    bounds: { x: start(TOWNS.x + (TOWNS.width - width) / 2, width, VIEW_W), y: start(TOWNS.y + (TOWNS.height - height + strip / scale) / 2, height, VIEW_H), width, height },
    scale,
  };
}

/** Small screens draw the names larger. From this scale on they can be read. */
const READABLE = 0.72;

/** The first view on a small screen: the whole map if it can be read like that, otherwise what fits above the strip. */
export function frameOnPhone(w: number, h: number, strip: number): { bounds: PanZoomRect; scale: number } {
  const whole = frameOfTowns(w, h, strip);
  const scale = (h - strip) / TOWNS.height;
  return whole.scale >= Math.min(READABLE, scale) ? whole : { bounds: { ...TOWNS, height: h / scale }, scale };
}

/** The same place, with room for the strip below it. */
export const aboveStrip = (rect: PanZoomRect, w: number, h: number, strip: number): PanZoomRect =>
  ({ ...rect, height: rect.height + strip / Math.min(w / rect.width, (h - strip) / rect.height) });

/** The smallest part of the map that shows all these towns at a comfortable size (null if none). */
export function focusOnTowns(ids: readonly string[]): PanZoomRect | null {
  const at = ids.flatMap((id) => (LOCATION_BY_ID[id] ? [mapXY(LOCATION_BY_ID[id])] : []));
  if (at.length === 0) return null;
  const pad = 85;
  const x0 = Math.min(...at.map((p) => p.x)) - pad;
  const x1 = Math.max(...at.map((p) => p.x)) + pad;
  const y0 = Math.min(...at.map((p) => p.y)) - pad;
  const y1 = Math.max(...at.map((p) => p.y)) + pad;
  const width = Math.max(x1 - x0, 480);
  const height = Math.max(y1 - y0, 230);
  return { x: (x0 + x1 - width) / 2, y: (y0 + y1 - height) / 2, width, height };
}

export const focusOnLinks = (ids: readonly string[]): PanZoomRect | null =>
  focusOnTowns(ids.flatMap((id) => (EDGE_BY_ID[id] ? [EDGE_BY_ID[id].from, EDGE_BY_ID[id].to] : [])));
