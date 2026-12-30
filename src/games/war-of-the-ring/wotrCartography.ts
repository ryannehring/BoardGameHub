import { MORDOR_TRACK_COORDS, REGIONS } from './mapData';
import type { RegionDef } from './types';
import { WOTR_HD_AFFINE, WOTR_REGION_INTERIOR_CENTERS, WOTR_REGION_PATHS } from './wotrRegionPaths';

/* Where everything lies on the painted map. */

export const MAP_WIDTH = 1600;
export const MAP_HEIGHT = 1120;
/** The painting (board-hd.webp, 4:3) on the map. The outlines of the regions are traced from it. */
export const PAINTED_BOARD = { x: 78, y: 12, width: 1461.3, height: 1096 } as const;

export interface Point { x: number; y: number }

export interface RegionOnMap {
  id: string;
  def: RegionDef;
  /** Where its pieces stand. */
  center: Point;
  /** Where its name stands while nobody is there. */
  label: Point;
  path: string;
  /** The ground is so dark there that the name has to be light. */
  dark: boolean;
}

const DARK = new Set([
  'angmar', 'ash_mountains', 'barad_dur', 'dagorlad', 'dead_marshes', 'druadan_forest', 'eagles_eyrie', 'eastern_mirkwood', 'erebor', 'erech', 'ered_luin', 'ettenmoors', 'fangorn', 'goblins_gate', 'gorgoroth',
  'high_pass', 'iron_hills', 'lorien', 'minas_morgul', 'morannon', 'moria', 'mount_gram', 'mount_gundabad', 'narrows_of_the_forest', 'north_ered_luin', 'northern_mirkwood', 'nurn', 'old_forest', 'old_forest_road',
  'orthanc', 'rhosgobel', 'rivendell', 'south_ered_luin', 'southern_mirkwood', 'western_mirkwood', 'withered_heath', 'woodland_realm',
]);

const round = (n: number): number => Math.round(n * 10) / 10;

/** The places in mapData are percentages of an older picture of the board. */
const project = ({ x, y }: Point): Point => ({
  x: round(PAINTED_BOARD.x + (WOTR_HD_AFFINE.ax * x + WOTR_HD_AFFINE.bx) * PAINTED_BOARD.width),
  y: round(PAINTED_BOARD.y + (WOTR_HD_AFFINE.ay * y + WOTR_HD_AFFINE.by) * PAINTED_BOARD.height),
});

export const REGIONS_ON_MAP: readonly RegionOnMap[] = REGIONS.map((def) => {
  const center = project(def);
  const [x, y] = WOTR_REGION_INTERIOR_CENTERS[def.id]!;
  return {
    id: def.id, def, center, path: WOTR_REGION_PATHS[def.id]!, dark: DARK.has(def.id),
    // Under the painted town, or where open land is widest.
    label: def.settlement ? center : { x: round(center.x * 0.45 + x * 0.55), y: round(center.y * 0.45 + y * 0.55) },
  };
});

export const REGION_ON_MAP: Readonly<Record<string, RegionOnMap>> = Object.fromEntries(REGIONS_ON_MAP.map((r) => [r.id, r]));

export const MORDOR_TRACK = MORDOR_TRACK_COORDS.map((m) => ({ step: m.step, ...project(m) }));
