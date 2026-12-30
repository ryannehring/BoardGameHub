import { TerrainId, TroopKind } from './types';
import { TROOP_LIST } from './data';
import { TB_CUTOUT_ASSETS } from './tbCutoutAssets';

/**
 * Official Toy Battle artwork extracted from Steam Workshop mod 3460851935
 * ("Toy Battle [Scripted]" by Malixx), encoded as lightweight local WebP assets.
 */
const BASE = '/assets/toy-battle';

export const TABLE_BG_URL = TB_CUTOUT_ASSETS.tabletopBg;
export const MEDAL_IMAGE_URL = TB_CUTOUT_ASSETS.tokens.medalStar;
export const HQ_STAR_BLUE_URL = TB_CUTOUT_ASSETS.tokens.hqStarBlue;
export const HQ_STAR_RED_URL = TB_CUTOUT_ASSETS.tokens.hqStarRed;

export function getTroopImageUrl(ownerIndex: 0 | 1, kind: TroopKind): string {
  const faction = ownerIndex === 0 ? 'blue' : 'red';
  return `${BASE}/${faction}_${kind}.webp`;
}

export function getTroopBackUrl(ownerIndex: 0 | 1): string {
  return `${BASE}/${ownerIndex === 0 ? 'blue' : 'red'}_back.webp`;
}

let held: HTMLImageElement[] = [];
/** Loads all troops at once and holds on to them: a picture that is first needed while a phone has no signal stays broken. */
export function loadTroops(): void {
  if (held.length) return;
  held = ([0, 1] as const).flatMap((side) => [getTroopBackUrl(side), ...TROOP_LIST.map((troop) => getTroopImageUrl(side, troop.kind))])
    .map((src) => Object.assign(new Image(), { src }));
}

export const TERRAIN_BOARD_URLS: Record<TerrainId, string> = {
  castle: `${BASE}/board_castle.webp`,
  clouds: `${BASE}/board_clouds.webp`,
  volcano: `${BASE}/board_volcano.webp`,
  cemetery: `${BASE}/board_cemetery.webp`,
  caribbean: `${BASE}/board_caribbean.webp`,
  croisette: `${BASE}/board_croisette.webp`,
  battlefield: `${BASE}/board_battlefield.webp`,
  pool: `${BASE}/board_pool.webp`,
  metalx: `${BASE}/board_metalx.webp`,
};
