export type TroopKind =
  | 'skully'
  | 'capn'
  | 'jumbo'
  | 'hook'
  | 'xb42'
  | 'star'
  | 'roxy'
  | 'kwak';

export type TerrainId = 'castle' | 'volcano' | 'starship';

export interface TroopDef {
  kind: TroopKind;
  name: string;
  strength: number | null; // null for Kwak (Joker ★)
  badge: string; // '1'..'7' or '★'
  emoji: string;
  countInArmy: number;
  color: string;
  shortEffect: string;
  fullEffect: string;
}

export interface TroopTile {
  id: string;
  kind: TroopKind;
  ownerIndex: 0 | 1;
}

export interface BaseNodeDef {
  id: string;
  label: string;
  x: number; // SVG coords inside 760 x 420
  y: number;
  hqOwner?: 0 | 1;
  neighbors: string[];
}

export interface RegionDef {
  id: string;
  name: string;
  medals: number;
  borderBaseIds: string[];
  centerX: number;
  centerY: number;
  fillColor: string;
}

export interface TerrainDef {
  id: TerrainId;
  name: string;
  subtitle: string;
  medalGoal: number;
  bgGradient: [string, string];
  pathColor: string;
  bases: BaseNodeDef[];
  regions: RegionDef[];
}

export interface ToyBattlePlayerState {
  id: string; // 'p_1' | 'p_2'
  name: string;
  isAi: boolean;
  color: string;
  hqBaseId: string;
  rack: TroopTile[]; // max 8
  reserve: TroopTile[];
  discard: TroopTile[];
  medals: number;
}

export type ToyPendingAction =
  | {
      type: 'jumbo_discard';
      playerIndex: 0 | 1;
      sourceBaseId: string;
      validTargetBaseIds: string[];
    }
  | {
      type: 'capn_extra_deploy';
      playerIndex: 0 | 1;
    };

export interface ToyBattleLogEntry {
  id: string;
  turn: number;
  category: 'deploy' | 'ability' | 'medal' | 'draw' | 'system' | 'win';
  message: string;
}

export interface ToyBattleConfig {
  terrainId: TerrainId;
  players: [
    { name: string; isAi?: boolean },
    { name: string; isAi?: boolean }
  ];
}

export interface ToyBattleState {
  turn: number;
  terrainId: TerrainId;
  medalGoal: number;
  currentPlayerIndex: 0 | 1;
  players: [ToyBattlePlayerState, ToyBattlePlayerState];
  baseStacks: Record<string, TroopTile[]>; // bottom -> top; top tile controls the base!
  claimedRegions: Record<string, 0 | 1>; // regionId -> ownerIndex (permanent!)
  pending: ToyPendingAction | null;
  winnerIndex: 0 | 1 | 'draw' | null;
  winReason: string | null;
  log: ToyBattleLogEntry[];
}
