/// <reference types="vite/client" />
import { ARNAK_DELUXE_ASSETS } from './arnakCutoutAssets';
import { cardDef } from './data/cards';
import type { BonusType, IdolType, PlayerColor } from './types';

/**
 * Official Lost Ruins of Arnak artwork extracted from Steam Workshop mod 2779950344
 * ("Lost Ruins of Arnak [SCRIPTED]" by jkk), sliced and encoded as local WebP assets.
 */
const BASE = import.meta.env.BASE_URL + 'assets/arnak/';

export const BOARD_URL = BASE + 'board.webp';
export const SNAKE_BOARD_URL = BASE + 'board-snake.webp';
export const CARD_BACK_URL = BASE + 'card-back.webp';
export const RULEBOOK_URL = BASE + 'rulebook.pdf';
export const GUARDIAN_BACK_URL = BASE + 'guardians/back.webp';
export const IDOL_BACK_URL = BASE + 'idols/back.webp';
export const BONUS_BACK_URL = BASE + 'bonus/back.webp';
export const RIVAL_BACK_URL = BASE + 'rival/back.webp';
export const RIVAL_BOARD_URL = BASE + 'rival-board.webp';
export const STAFF_URL = BASE + 'tokens/staff.webp';
export const FIRST_PLAYER_URL = BASE + 'tokens/first-player.webp';
export const BLOCKING_URL = BASE + 'tokens/blocking.webp';
export const FEAR_TILE_URL = BASE + 'tokens/fear-tile.webp';

export function siteBackUrl(level: 1 | 2): string {
  return BASE + `sites/back${level}.webp`;
}

export function cardImageUrl(id: string, owner?: PlayerColor): string {
  const def = cardDef(id);
  if (def.kind === 'item') return BASE + `items/${id}.webp`;
  if (def.kind === 'artifact') return BASE + `artifacts/${id}.webp`;
  if (def.kind === 'fear') return BASE + 'fear.webp';
  return BASE + `starting/${id}-${owner ?? 'red'}.webp`;
}

export function siteTileUrl(id: string): string {
  return BASE + `sites/${id}.webp`;
}

export function guardianUrl(id: string): string {
  return BASE + `guardians/${id}.webp`;
}

export function assistantUrl(id: string, gold: boolean): string {
  return BASE + `assistants/${id}-${gold ? 'gold' : 'silver'}.webp`;
}

const IDOL_IMAGE: Record<IdolType, string> = {
  coin: 'i58000',
  compass: 'i58001',
  tablet: 'i58002',
  exile: 'i58003',
  trade: 'i58004',
  refresh: 'i58005',
};

export function idolUrl(type: IdolType): string {
  return BASE + `idols/${IDOL_IMAGE[type]}.webp`;
}

export function bonusUrl(type: BonusType): string {
  return BASE + `bonus/${type}.webp`;
}

export function templeTileUrl(points: number): string {
  return BASE + `temple-${points}.webp`;
}

export function playerBoardUrl(color: PlayerColor): string {
  return BASE + `player-board-${color}.webp`;
}

export function researchTokenUrl(color: PlayerColor, token: 'glass' | 'book'): string {
  return BASE + `tokens/${token}-${color}.webp`;
}

export function resourceUrl(res: 'coin' | 'compass' | 'tablet' | 'arrowhead' | 'jewel'): string {
  return ARNAK_DELUXE_ASSETS.resources3d[res];
}

export function rivalTileUrl(id: string): string {
  return BASE + `rival/${id}.webp`;
}

export const PLAYER_COLOR_HEX: Record<PlayerColor, string> = {
  red: '#d9452b',
  blue: '#2f8fd8',
  yellow: '#e8b923',
  green: '#3faa3a',
};
