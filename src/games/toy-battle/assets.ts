import { TerrainId, TroopKind } from './types';

/**
 * Official Toy Battle artwork extracted from Steam Workshop mod 3460851935
 * ("Toy Battle [Scripted]" by Malixx), encoded as lightweight local WebP assets.
 */
const BASE = '/assets/toy-battle';

export const TABLE_BG_URL = `${BASE}/table_bg.webp`;
export const MEDAL_IMAGE_URL = `${BASE}/medal.webp`;

export function getTroopImageUrl(ownerIndex: 0 | 1, kind: TroopKind): string {
  const faction = ownerIndex === 0 ? 'blue' : 'red';
  return `${BASE}/${faction}_${kind}.webp`;
}

export function getTroopBackUrl(ownerIndex: 0 | 1): string {
  return `${BASE}/${ownerIndex === 0 ? 'blue' : 'red'}_back.webp`;
}

export function getMedalBoardUrl(medalGoal: number): string {
  const clamped = Math.max(5, Math.min(8, medalGoal));
  return `${BASE}/medals_board_${clamped}.webp`;
}

export const TERRAIN_BOARD_URLS: Record<TerrainId, string> = {
  castle: `${BASE}/board_castle.webp`,
  clouds: `${BASE}/board_clouds.webp`,
  volcano: `${BASE}/board_volcano.webp`,
  cemetery: `${BASE}/board_cemetery.webp`,
  caribbean: `${BASE}/board_caribbean.webp`,
  battlefield: `${BASE}/board_battlefield.webp`,
  pool: `${BASE}/board_pool.webp`,
  metalx: `${BASE}/board_metalx.webp`,
};
