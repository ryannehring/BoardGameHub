import { MORDOR_TRACK_COORDS, REGIONS } from './mapData';
import type { NationId, RegionDef } from './types';
import {
  WOTR_HD_AFFINE,
  WOTR_REGION_INTERIOR_CENTERS,
  WOTR_REGION_PATHS,
} from './wotrRegionPaths';

export const WOTR_MAP_WIDTH = 1600;
export const WOTR_MAP_HEIGHT = 1120;

/**
 * Exact placement of our brand-new 4K text-free `public/assets/wotr/board-hd.webp`
 * (2304x1728, exact 4:3) inside our 1600x1120 SVG coordinate space.
 * Paired with `WOTR_HD_AFFINE`, all 105 region anchors, outlines, and Mordor Track
 * steps lock pixel-accurately onto the newly painted Middle-earth geography!
 */
export const WOTR_PAINTED_BOARD_RECT = {
  x: 78,
  y: 12,
  width: 1461.3,
  height: 1096,
} as const;

export interface MapPoint {
  x: number;
  y: number;
}

export interface RegionPolygonData {
  id: string;
  def: RegionDef;
  center: MapPoint;
  labelPos: MapPoint;
  polygon: MapPoint[];
  pathD: string;
  biome: 'wild' | 'forest' | 'mordor' | 'mountains' | 'desert' | 'plains' | 'highlands' | 'coastal';
}

export interface SharedBorderSegment {
  id: string;
  aId: string;
  bId: string;
  d: string;
  isImpassable: boolean;
  isNationBorder: boolean;
  nationA: NationId | null;
  nationB: NationId | null;
  midpoint: MapPoint;
}

export interface WotrCartography {
  width: number;
  height: number;
  continentPathD: string;
  westernCoastPathD: string;
  seaOfRhunPathD: string;
  seaOfNurnenPathD: string;
  rivers: { id: string; name: string; d: string; width: number }[];
  forestClusters: { id: string; x: number; y: number; scale: number }[];
  mountainPeaks: { id: string; x: number; y: number; scale: number; volcanic?: boolean }[];
  mordorTrack: { step: number; label: string; x: number; y: number }[];
  regions: RegionPolygonData[];
  regionById: Record<string, RegionPolygonData>;
  borders: SharedBorderSegment[];
}

/**
 * Isotropic projection from legacy mapData percentage coords (on 3072x2167)
 * into our full-bleed 1600x1120 cartographic canvas:
 * - Preserves true 1:1 Middle-earth geography (zero stretch)
 * - Removes dead physical card-slot margins (x < 18%)
 * - Leaves graceful Belegaer Ocean on the west for left-edge HUD tabs
 *   and breathing room on the east for the right-edge Command Dock.
 */
export function projectWotrPoint(origX: number, origY: number): MapPoint {
  const { x: imgX, y: imgY, width: imgW, height: imgH } = WOTR_PAINTED_BOARD_RECT;
  const u = WOTR_HD_AFFINE.ax * origX + WOTR_HD_AFFINE.bx;
  const v = WOTR_HD_AFFINE.ay * origY + WOTR_HD_AFFINE.by;
  return {
    x: Math.round((imgX + u * imgW) * 10) / 10,
    y: Math.round((imgY + v * imgH) * 10) / 10,
  };
}

/** Deterministic tiny hash for organic hand-inked edge wobble (shared across both sides of an edge). */
function hashEdge(x1: number, y1: number, x2: number, y2: number): number {
  const ax = Math.round(Math.min(x1, x2) * 2);
  const bx = Math.round(Math.max(x1, x2) * 2);
  const ay = Math.round(Math.min(y1, y2) * 2);
  const by = Math.round(Math.max(y1, y2) * 2);
  let h = (ax * 374761393 + ay * 668265263 + bx * 2147483647 + by * 1274126177) | 0;
  h = ((h ^ (h >>> 13)) * 1274126177) | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

/** Builds a smooth organic hand-inked SVG path for a closed polygon. */
function polygonToOrganicPath(pts: MapPoint[], wobbleAmp = 2.6): string {
  if (pts.length < 3) return '';
  const parts: string[] = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (i === 0) {
      parts.push(`M ${a.x.toFixed(1)} ${a.y.toFixed(1)}`);
    }
    if (len < 14) {
      parts.push(`L ${b.x.toFixed(1)} ${b.y.toFixed(1)}`);
    } else {
      // Deterministic normal offset so shared edges align identically!
      const h = hashEdge(a.x, a.y, b.x, b.y) - 0.5;
      const sign = a.x < b.x || (a.x === b.x && a.y < b.y) ? 1 : -1;
      const nx = (-dy / len) * sign;
      const ny = (dx / len) * sign;
      const offset = h * Math.min(wobbleAmp * 2, len * 0.14);
      const mx = (a.x + b.x) * 0.5 + nx * offset;
      const my = (a.y + b.y) * 0.5 + ny * offset;
      parts.push(`Q ${mx.toFixed(1)} ${my.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`);
    }
  }
  parts.push('Z');
  return parts.join(' ');
}

function segmentToOrganicPath(a: MapPoint, b: MapPoint, wobbleAmp = 2.6): string {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 14) {
    return `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} L ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
  }
  const h = hashEdge(a.x, a.y, b.x, b.y) - 0.5;
  const sign = a.x < b.x || (a.x === b.x && a.y < b.y) ? 1 : -1;
  const nx = (-dy / len) * sign;
  const ny = (dx / len) * sign;
  const offset = h * Math.min(wobbleAmp * 2, len * 0.14);
  const mx = (a.x + b.x) * 0.5 + nx * offset;
  const my = (a.y + b.y) * 0.5 + ny * offset;
  return `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
}

/** Smooth Catmull-Rom spline through control points (open or closed). */
function smoothSplinePath(pts: MapPoint[], closed = false): string {
  if (pts.length < 2) return '';
  const n = pts.length;
  const get = (idx: number) =>
    closed ? pts[((idx % n) + n) % n] : pts[Math.max(0, Math.min(n - 1, idx))];
  const cmds: string[] = [`M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`];
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = get(i - 1);
    const p1 = get(i);
    const p2 = get(i + 1);
    const p3 = get(i + 2);
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    cmds.push(
      `C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`
    );
  }
  if (closed) cmds.push('Z');
  return cmds.join(' ');
}

/** Clip a convex polygon against the half-plane closer to site `s` than neighbor `o`. */
function clipPolygonByBisector(poly: MapPoint[], s: MapPoint, o: MapPoint): MapPoint[] {
  if (poly.length === 0) return [];
  const mx = (s.x + o.x) * 0.5;
  const my = (s.y + o.y) * 0.5;
  const nx = o.x - s.x; // points toward `o` (outside)
  const ny = o.y - s.y;
  const evalDist = (p: MapPoint) => (p.x - mx) * nx + (p.y - my) * ny; // <= 0 is inside

  const out: MapPoint[] = [];
  for (let i = 0; i < poly.length; i++) {
    const curr = poly[i];
    const next = poly[(i + 1) % poly.length];
    const dCurr = evalDist(curr);
    const dNext = evalDist(next);
    const currIn = dCurr <= 0;
    const nextIn = dNext <= 0;

    if (currIn && nextIn) {
      out.push(next);
    } else if (currIn && !nextIn) {
      const t = dCurr / (dCurr - dNext);
      out.push({ x: curr.x + (next.x - curr.x) * t, y: curr.y + (next.y - curr.y) * t });
    } else if (!currIn && nextIn) {
      const t = dCurr / (dCurr - dNext);
      out.push({ x: curr.x + (next.x - curr.x) * t, y: curr.y + (next.y - curr.y) * t });
      out.push(next);
    }
  }
  return out;
}

function polygonCentroid(pts: MapPoint[]): MapPoint {
  if (pts.length === 0) return { x: 0, y: 0 };
  let area = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const cross = a.x * b.y - b.x * a.y;
    area += cross;
    cx += (a.x + b.x) * cross;
    cy += (a.y + b.y) * cross;
  }
  if (Math.abs(area) < 1e-4) {
    const sx = pts.reduce((acc, p) => acc + p.x, 0) / pts.length;
    const sy = pts.reduce((acc, p) => acc + p.y, 0) / pts.length;
    return { x: sx, y: sy };
  }
  return { x: cx / (3 * area), y: cy / (3 * area) };
}

function classifyBiome(r: RegionDef): RegionPolygonData['biome'] {
  const id = r.id;
  if (
    id === 'barad_dur' ||
    id === 'gorgoroth' ||
    id === 'morannon' ||
    id === 'minas_morgul' ||
    id === 'nurn' ||
    id === 'ash_mountains' ||
    id === 'dagorlad' ||
    id === 'dead_marshes'
  ) {
    return 'mordor';
  }
  if (
    id.includes('mirkwood') ||
    id === 'woodland_realm' ||
    id === 'lorien' ||
    id === 'fangorn' ||
    id === 'old_forest' ||
    id === 'druadan_forest' ||
    id === 'rivendell' ||
    id === 'old_forest_road' ||
    id === 'narrows_of_the_forest' ||
    id === 'rhosgobel'
  ) {
    return 'forest';
  }
  if (
    id.includes('mount_') ||
    id === 'moria' ||
    id === 'erebor' ||
    id === 'iron_hills' ||
    id.includes('ered_luin') ||
    id === 'high_pass' ||
    id === 'goblins_gate' ||
    id === 'eagles_eyrie' ||
    id === 'angmar' ||
    id === 'ettenmoors' ||
    id === 'withered_heath' ||
    id === 'orthanc'
  ) {
    return 'mountains';
  }
  if (
    id.includes('harad') ||
    id.includes('harondor') ||
    id === 'umbar' ||
    id === 'khand' ||
    id.includes('rhun')
  ) {
    return 'desert';
  }
  if (
    id === 'forlindon' ||
    id === 'harlindon' ||
    id === 'grey_havens' ||
    id === 'dol_amroth' ||
    id === 'pelargir' ||
    id === 'anfalas' ||
    id === 'andrast'
  ) {
    return 'coastal';
  }
  if (
    r.nation === 'rohan' ||
    r.nation === 'gondor' ||
    id === 'the_shire' ||
    id === 'buckland' ||
    id === 'bree'
  ) {
    return 'plains';
  }
  return 'wild';
}

/**
 * Middle-earth western ocean coastline (in original mapData % coordinates)
 * tracing Forlindon -> Gulf of Lune -> Harlindon -> Minhiriath -> Cape of Andrast -> Bay of Belfalas -> Umbar.
 */
const WESTERN_COAST_RAW: readonly [number, number][] = [
  [18.5, 5.0],
  [14.8, 13.5],
  [14.2, 20.5],
  [17.6, 23.0],
  [21.4, 25.0], // Gulf of Lune (inland at Grey Havens)
  [16.2, 29.2],
  [15.4, 36.2],
  [20.2, 39.2],
  [26.2, 46.8],
  [30.8, 55.5],
  [33.8, 63.2],
  [30.2, 72.2],
  [32.5, 78.2], // Cape of Andrast
  [41.5, 76.2],
  [49.8, 79.6], // Bay of Belfalas (Dol Amroth)
  [57.2, 81.2],
  [60.8, 84.8], // Mouths of Anduin
  [60.0, 90.2],
  [55.6, 95.8], // Umbar headland
  [60.5, 99.2],
];

/** Full Middle-earth continent silhouette (clockwise from northwest Ice Bay of Forochel). */
const CONTINENT_SILHOUETTE_RAW: readonly [number, number][] = [
  // Organic northern coastline & Forodwaith frontier (Ice Bay of Forochel -> Grey Mountains -> Iron Hills)
  [21.5, 4.2],
  [27.5, 2.2],
  [33.5, 0.2],
  [41.5, -1.0],
  [51.5, -0.4],
  [61.5, 2.4],
  [71.5, 2.8],
  [82.5, 3.2],
  [91.5, 7.5],
  [97.2, 15.5],
  // East edge (feathered into eastern Rhûn & Khand)
  [98.8, 30.0],
  [96.8, 49.0],
  [96.6, 70.0],
  [92.0, 86.5],
  [85.5, 97.8],
  [70.5, 99.6],
  // Reverse western ocean coastline back up to Forlindon
  ...[...WESTERN_COAST_RAW].reverse(),
];

/** Offshore ocean + northern/eastern frontier guard sites to keep coastal Voronoi cells crisp and compact. */
const OCEAN_AND_FRONTIER_GUARDS_RAW: readonly [number, number][] = [
  // Western Belegaer Ocean & Gulf of Lune
  [11.0, 16.0],
  [11.5, 25.0],
  [18.2, 24.8], // Gulf of Lune water wedge
  [11.5, 34.5],
  [18.5, 42.5],
  [23.5, 51.0],
  [27.5, 61.0],
  [27.0, 72.5],
  [31.5, 81.0],
  [41.5, 80.5],
  [49.5, 84.0],
  [56.0, 86.5],
  [53.5, 94.0],
  // Sea of Rhûn water pocket (between Dorwinion and Rhûn)
  [86.2, 36.8],
  // Northern Forodwaith cap
  [24.0, 4.5],
  [33.0, -0.5],
  [44.5, -0.5],
  [56.5, 1.5],
  [68.0, 4.5],
  [81.0, 4.0],
  [90.5, 14.5],
  // Eastern Rhûn / Mordor / Khand cap
  [98.5, 22.0],
  [98.5, 37.5],
  [97.5, 53.5],
  [97.5, 69.5],
  [93.0, 82.0],
  [89.5, 93.0],
  // Southern Harad cap
  [77.0, 99.0],
  [65.5, 99.8],
];

const SEA_OF_RHUN_RAW: readonly [number, number][] = [
  [84.5, 33.4],
  [88.6, 33.8],
  [90.2, 38.2],
  [88.2, 41.4],
  [84.4, 40.6],
  [83.6, 36.8],
];

const SEA_OF_NURNEN_RAW: readonly [number, number][] = [
  [83.8, 74.6],
  [87.4, 74.2],
  [88.2, 76.8],
  [85.6, 78.2],
  [83.0, 76.8],
];

const RIVERS_RAW: readonly { id: string; name: string; width: number; pts: readonly [number, number][] }[] = [
  {
    id: 'anduin',
    name: 'Great River Anduin',
    width: 3.6,
    pts: [
      [58.8, 9.5],
      [60.0, 15.2],
      [58.5, 20.5],
      [59.5, 26.2],
      [60.4, 31.8],
      [59.4, 37.2],
      [61.2, 43.2],
      [63.5, 49.5],
      [67.2, 55.2],
      [69.4, 62.5],
      [69.4, 71.2],
      [65.5, 77.6],
      [60.8, 83.2],
    ],
  },
  {
    id: 'brandywine',
    name: 'Baranduin (Brandywine)',
    width: 2.3,
    pts: [
      [31.8, 14.8],
      [33.8, 19.8],
      [34.5, 25.8],
      [33.2, 33.5],
      [29.8, 41.2],
      [26.5, 46.8],
    ],
  },
  {
    id: 'greyflood',
    name: 'Gwathló (Greyflood)',
    width: 2.4,
    pts: [
      [48.4, 17.5],
      [45.8, 25.0],
      [42.8, 34.0],
      [39.4, 43.6],
      [34.5, 49.0],
      [29.6, 54.0],
    ],
  },
  {
    id: 'isen',
    name: 'River Isen',
    width: 2.1,
    pts: [
      [47.8, 49.5],
      [48.8, 56.5],
      [43.8, 57.5],
      [37.2, 59.0],
      [33.8, 62.6],
    ],
  },
  {
    id: 'celduin',
    name: 'River Running (Celduin)',
    width: 2.3,
    pts: [
      [73.8, 11.2],
      [74.5, 19.5],
      [77.8, 26.2],
      [81.8, 31.5],
      [84.8, 35.4],
    ],
  },
];

let cachedCartography: WotrCartography | null = null;

export function getWotrCartography(): WotrCartography {
  if (cachedCartography) return cachedCartography;

  const regionCenters = REGIONS.map((def) => ({
    id: def.id,
    def,
    pt: projectWotrPoint(def.x, def.y),
  }));

  const guardSites = OCEAN_AND_FRONTIER_GUARDS_RAW.map(([gx, gy], idx) => ({
    id: `__guard_${idx}`,
    pt: projectWotrPoint(gx, gy),
  }));

  const allSites = [
    ...regionCenters.map((r) => ({ id: r.id, pt: r.pt })),
    ...guardSites,
  ];

  const baseBox: MapPoint[] = [
    { x: -120, y: -120 },
    { x: WOTR_MAP_WIDTH + 120, y: -120 },
    { x: WOTR_MAP_WIDTH + 120, y: WOTR_MAP_HEIGHT + 120 },
    { x: -120, y: WOTR_MAP_HEIGHT + 120 },
  ];

  const regions: RegionPolygonData[] = [];
  const regionById: Record<string, RegionPolygonData> = {};

  // Track shared Voronoi edges between region pairs (keyed by sorted vertex coordinates)
  const edgeMap = new Map<
    string,
    { a: MapPoint; b: MapPoint; regionIds: string[] }
  >();

  for (const rc of regionCenters) {
    let poly = baseBox;
    // Sort other sites by distance for faster convergence
    const others = allSites
      .filter((s) => s.id !== rc.id)
      .sort(
        (a, b) =>
          (a.pt.x - rc.pt.x) ** 2 +
          (a.pt.y - rc.pt.y) ** 2 -
          ((b.pt.x - rc.pt.x) ** 2 + (b.pt.y - rc.pt.y) ** 2)
      );

    for (const o of others) {
      poly = clipPolygonByBisector(poly, rc.pt, o.pt);
      if (poly.length < 3) break;
    }

    const interior = WOTR_REGION_INTERIOR_CENTERS[rc.id];
    const centroid = interior ? { x: interior[0], y: interior[1] } : polygonCentroid(poly);
    // Keep settlement labels right under their painted fortress/town; place wildland labels at their interior pole!
    const labelAnchor: MapPoint = rc.def.settlement
      ? { x: rc.pt.x, y: rc.pt.y }
      : {
          x: Math.round((rc.pt.x * 0.45 + centroid.x * 0.55) * 10) / 10,
          y: Math.round((rc.pt.y * 0.45 + centroid.y * 0.55) * 10) / 10,
        };

    const data: RegionPolygonData = {
      id: rc.id,
      def: rc.def,
      center: rc.pt,
      labelPos: labelAnchor,
      polygon: poly,
      pathD: WOTR_REGION_PATHS[rc.id] || polygonToOrganicPath(poly, 2.5),
      biome: classifyBiome(rc.def),
    };
    regions.push(data);
    regionById[rc.id] = data;

    // Register polygon edges to find shared region-to-region borders
    for (let i = 0; i < poly.length; i++) {
      const p1 = poly[i];
      const p2 = poly[(i + 1) % poly.length];
      if (Math.hypot(p2.x - p1.x, p2.y - p1.y) < 3) continue;
      const k1 = `${Math.round(p1.x)},${Math.round(p1.y)}`;
      const k2 = `${Math.round(p2.x)},${Math.round(p2.y)}`;
      const key = k1 < k2 ? `${k1}|${k2}` : `${k2}|${k1}`;
      const existing = edgeMap.get(key);
      if (existing) {
        if (!existing.regionIds.includes(rc.id)) existing.regionIds.push(rc.id);
      } else {
        edgeMap.set(key, { a: p1, b: p2, regionIds: [rc.id] });
      }
    }
  }

  const borders: SharedBorderSegment[] = [];
  const mountainPeaks: WotrCartography['mountainPeaks'] = [];
  let borderIdx = 0;

  for (const [, edge] of edgeMap.entries()) {
    if (edge.regionIds.length !== 2) continue;
    const [aId, bId] = edge.regionIds;
    const regA = regionById[aId];
    const regB = regionById[bId];
    if (!regA || !regB) continue;
    const isConnected = regA.def.neighbors.includes(bId);
    const isImpassable = !isConnected;
    const isNationBorder = regA.def.nation !== regB.def.nation;
    const midpoint = {
      x: (edge.a.x + edge.b.x) * 0.5,
      y: (edge.a.y + edge.b.y) * 0.5,
    };

    borders.push({
      id: `b_${borderIdx++}`,
      aId,
      bId,
      d: segmentToOrganicPath(edge.a, edge.b, 2.5),
      isImpassable,
      isNationBorder,
      nationA: regA.def.nation,
      nationB: regB.def.nation,
      midpoint,
    });

    // Place crisp Tolkien mountain chevrons along impassable mountain ridges!
    if (isImpassable) {
      const len = Math.hypot(edge.b.x - edge.a.x, edge.b.y - edge.a.y);
      const count = Math.max(1, Math.min(4, Math.floor(len / 24)));
      const volcanic = regA.biome === 'mordor' || regB.biome === 'mordor';
      for (let k = 0; k < count; k++) {
        const t = (k + 0.5) / count;
        mountainPeaks.push({
          id: `mt_${borderIdx}_${k}`,
          x: Math.round((edge.a.x + (edge.b.x - edge.a.x) * t) * 10) / 10,
          y: Math.round((edge.a.y + (edge.b.y - edge.a.y) * t) * 10) / 10,
          scale: 0.85 + (k % 2) * 0.22,
          volcanic,
        });
      }
    }
  }

  // Forest canopy clusters inside forest regions (offset gently from center/label)
  const forestClusters: WotrCartography['forestClusters'] = [];
  for (const r of regions) {
    if (r.biome !== 'forest') continue;
    const offsets: [number, number, number][] = [
      [-18, -14, 0.9],
      [19, -12, 0.85],
      [-12, 16, 0.8],
      [16, 15, 0.92],
    ];
    offsets.forEach(([ox, oy, sc], idx) => {
      forestClusters.push({
        id: `tr_${r.id}_${idx}`,
        x: Math.round((r.center.x + ox) * 10) / 10,
        y: Math.round((r.center.y + oy) * 10) / 10,
        scale: sc,
      });
    });
  }

  const continentPts = CONTINENT_SILHOUETTE_RAW.map(([x, y]) => projectWotrPoint(x, y));
  const westernCoastPts = WESTERN_COAST_RAW.map(([x, y]) => projectWotrPoint(x, y));
  const seaOfRhunPts = SEA_OF_RHUN_RAW.map(([x, y]) => projectWotrPoint(x, y));
  const seaOfNurnenPts = SEA_OF_NURNEN_RAW.map(([x, y]) => projectWotrPoint(x, y));

  cachedCartography = {
    width: WOTR_MAP_WIDTH,
    height: WOTR_MAP_HEIGHT,
    continentPathD: smoothSplinePath(continentPts, true),
    westernCoastPathD: smoothSplinePath(westernCoastPts, false),
    seaOfRhunPathD: smoothSplinePath(seaOfRhunPts, true),
    seaOfNurnenPathD: smoothSplinePath(seaOfNurnenPts, true),
    rivers: RIVERS_RAW.map((rv) => ({
      id: rv.id,
      name: rv.name,
      width: rv.width,
      d: smoothSplinePath(
        rv.pts.map(([x, y]) => projectWotrPoint(x, y)),
        false
      ),
    })),
    forestClusters,
    mountainPeaks,
    mordorTrack: MORDOR_TRACK_COORDS.map((m) => {
      const p = projectWotrPoint(m.x, m.y);
      return { step: m.step, label: m.label, x: p.x, y: p.y };
    }),
    regions,
    regionById,
    borders,
  };

  return cachedCartography;
}
