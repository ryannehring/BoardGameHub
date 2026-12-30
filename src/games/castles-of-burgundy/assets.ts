import { AnimalType, BuildingType, HexTile, ShieldKind } from './types';
import { COB_CUTOUT_ASSETS } from './cobCutoutAssets';

/**
 * High-resolution Castles of Burgundy: Special Edition tile & token artwork
 * extracted from Tabletop Simulator Steam Workshop mod 3281151120 (public UGC),
 * cropped to upright pointy-top hexagons and encoded as lightweight local WebP assets.
 */
const BASE = '/assets/cob';

export const COIN_IMAGE_URL = COB_CUTOUT_ASSETS.tokens.silverling;
export const WORKER_IMAGE_URL = COB_CUTOUT_ASSETS.tokens.worker;
export const WORKER_CARD_IMAGE_URL = `${BASE}/worker.webp`;
export const HEX_BACK_STANDARD_URL = COB_CUTOUT_ASSETS.tokens.hexBackStandard;
export const HEX_BACK_BLACK_URL = COB_CUTOUT_ASSETS.tokens.hexBackBlack;

export const GOODS_IMAGE_URLS: Record<1 | 2 | 3 | 4 | 5 | 6, string> = {
  1: `${BASE}/goods_1.webp`,
  2: `${BASE}/goods_2.webp`,
  3: `${BASE}/goods_3.webp`,
  4: `${BASE}/goods_4.webp`,
  5: `${BASE}/goods_5.webp`,
  6: `${BASE}/goods_6.webp`,
};

/** Shield, White Castle, Inn, Crane, Geese and #27-28 art comes from the official rulebook's component pictures. */
export const SHIELD_IMAGE_URLS = Object.fromEntries(
  [1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => [k, `${BASE}/shields/shield_${k}.webp`])
) as Record<ShieldKind, string>;

const BLACK_MARKET_ANIMALS = new Set<string>([
  'goose_2',
  'sheep_3',
  'sheep_4',
  'pig_3',
  'pig_4',
  'cow_3',
  'cow_4',
  'chicken_3',
  'chicken_4',
]);

export function getBuildingImageUrl(buildingType: BuildingType, isBlackDepot?: boolean): string {
  return `${BASE}/building_${buildingType}${isBlackDepot ? '_black' : ''}.webp`;
}

export function getAnimalImageUrl(
  animalType: AnimalType,
  animalCount: number,
  isBlackDepot?: boolean
): string {
  const clamped = animalCount <= 2 ? 2 : animalCount >= 4 ? 4 : 3;
  const key = `${animalType}_${clamped}`;
  const useBlack = Boolean(isBlackDepot && BLACK_MARKET_ANIMALS.has(key));
  return `${BASE}/animal_${key}${useBlack ? '_black' : ''}.webp`;
}

export function getHexTileImageUrl(tile: HexTile): string | null {
  const black = Boolean(tile.isBlackDepot);

  switch (tile.category) {
    case 'castle':
      return `${BASE}/castle${black ? '_black' : ''}.webp`;
    case 'inn':
      return `${BASE}/inn_black.webp`;
    case 'mine':
      return `${BASE}/mine${black ? '_black' : ''}.webp`;
    case 'ship':
      return `${BASE}/ship${black ? '_black' : ''}.webp`;
    case 'building':
      if (!tile.buildingType) return null;
      return getBuildingImageUrl(tile.buildingType, black);
    case 'animal':
      if (!tile.animalType) return null;
      return getAnimalImageUrl(tile.animalType, tile.animalCount ?? 2, black);
    case 'knowledge':
      if (!tile.knowledgeId || tile.knowledgeId < 1 || tile.knowledgeId > 28) return null;
      return `${BASE}/knowledge_${tile.knowledgeId}.webp`;
    default:
      return null;
  }
}
