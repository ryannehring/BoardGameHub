import type { ClanId, MapId, TileKind, TowerBonusId } from './types';

const BASE = '/assets/rebirth';

export const BOARD_ART: Record<MapId, string> = {
  scotland: `${BASE}/boards/scotland.webp`,
  ireland: `${BASE}/boards/ireland.webp`,
};

export const BOARD_ISLAND_ART: Record<MapId, string> = {
  scotland: `${BASE}/boards/scotland-island.webp`,
  ireland: `${BASE}/boards/ireland-island.webp`,
};

export const AID_TIES_ART = `${BASE}/boards/aid-ties.webp`;
export const AID_TOWERS_ART = `${BASE}/boards/aid-towers.webp`;

export const CLAN_META: Record<
  ClanId,
  { name: string; animal: string; color: string; bg: string; shape: string }
> = {
  orange: { name: 'Clan Fox', animal: 'Fox', color: '#f39c2b', bg: 'rgba(243, 156, 43, 0.16)', shape: 'Flower' },
  beige: { name: 'Clan Stag', animal: 'Stag', color: '#d7c3a3', bg: 'rgba(215, 195, 163, 0.16)', shape: 'Star' },
  pink: { name: 'Clan Owl', animal: 'Owl', color: '#e64761', bg: 'rgba(230, 71, 97, 0.16)', shape: 'Pentagon' },
  blue: { name: 'Clan Whale', animal: 'Whale', color: '#39b0de', bg: 'rgba(57, 176, 222, 0.16)', shape: 'Hourglass' },
};

export const CLANS: ClanId[] = ['orange', 'beige', 'pink', 'blue'];

export function tileArt(clan: ClanId, kind: TileKind | 'back' | 'x2'): string {
  return `${BASE}/clans/tile-${clan}-${kind}.webp`;
}

export function clanBoardArt(clan: ClanId): string {
  return `${BASE}/clans/board-${clan}.webp`;
}

export function airshipArt(clan: ClanId, milestone: 100 | 200 | 300): string {
  return `${BASE}/clans/airship-${clan}-${milestone}.webp`;
}

export function towerBonusArt(id: TowerBonusId): string {
  return `${BASE}/towers/tower-${id}.webp`;
}

export function missionArt(id: string): string {
  return `${BASE}/missions/${id}.webp`;
}

export const SCOTLAND_MISSION_BACK = `${BASE}/missions/scotland-back.webp`;
export const IRELAND_MISSION_BACK = `${BASE}/missions/ireland-back.webp`;
