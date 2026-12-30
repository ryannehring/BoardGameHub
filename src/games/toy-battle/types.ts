export type TroopKind =
  | 'skully'
  | 'capn'
  | 'jumbo'
  | 'hook'
  | 'xb42'
  | 'star'
  | 'roxy'
  | 'kwak';

export type TerrainId =
  | 'castle'
  | 'clouds'
  | 'volcano'
  | 'cemetery'
  | 'caribbean'
  | 'battlefield'
  | 'pool'
  | 'metalx'
  | 'croisette';

export type SpecialBaseKind =
  | 'castle_retreat'
  | 'clouds_draw'
  | 'volcano_erupt'
  | 'cemetery_revive'
  | 'battlefield_pin'
  | 'pool_limit'
  | 'metalx_shield';

export interface TroopDef {
  kind: TroopKind;
  name: string;
  quote: string;
  strength: number | null; // null for Kwak (Joker)
  badge: string; // '1'..'7', empty for Kwak
  emoji: string;
  countInArmy: number; // Official: 3 of each = 24 total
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
  x: number; // SVG coords inside 600 x 1000 portrait board
  y: number;
  hqOwner?: 0 | 1;
  special?: SpecialBaseKind;
  /** For Tropical Pool buoys (and 6/7 HQs): allowed numeric troop strengths */
  allowedStrengths?: number[];
  /** La Croisette piers also admit Kwak; Tropical Pool buoys do not. */
  allowsJoker?: boolean;
  /** Overrides the terrain's special text when a terrain mixes several kinds of special base. */
  specialTitle?: string;
  specialRule?: string;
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
  specialTitle: string;
  specialRule: string;
  /** The rule for the how-to card, if the whole of it is too long there. */
  briefRule?: string;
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
  /** The computer plays for this person until they are back. */
  standIn?: boolean;
  color: string;
  hqBaseId: string; // Primary HQ
  hqBaseIds: string[]; // All owned HQs (1 or 2 for Caribbean Sea / Tropical Pool)
  rack: TroopTile[]; // max 8
  reserve: TroopTile[];
  discard: TroopTile[];
  /** Number of tiles removed face-down at match start (official rule: 4) */
  removedCount: number;
  /** Battlefield Sniper Pin: tile laid face-down and locked until end of this player's turn */
  pinnedTileId: string | null;
  medals: number;
}

export type ToyPendingAction =
  | {
      type: 'jumbo_discard';
      playerIndex: 0 | 1;
      sourceBaseId: string;
      validTargetBaseIds: string[];
      /** Special base effects queued to resolve AFTER all troop effects complete */
      deferredSpecialBaseIds?: string[];
    }
  | {
      type: 'capn_extra_deploy';
      playerIndex: 0 | 1;
      deferredSpecialBaseIds?: string[];
    }
  | {
      type: 'castle_retreat';
      playerIndex: 0 | 1;
      sourceBaseId: string;
      validTargetBaseIds: string[];
      deferredSpecialBaseIds?: string[];
    }
  | {
      type: 'cemetery_revive';
      playerIndex: 0 | 1;
      sourceBaseId: string;
      deferredSpecialBaseIds?: string[];
    }
  | {
      type: 'volcano_erupt_pick_enemy';
      playerIndex: 0 | 1;
      sourceBaseId: string;
      validEnemyBaseIds: string[];
      deferredSpecialBaseIds?: string[];
    }
  | {
      type: 'volcano_erupt_pick_dest';
      playerIndex: 0 | 1;
      sourceBaseId: string;
      enemyBaseId: string;
      validDestBaseIds: string[];
      deferredSpecialBaseIds?: string[];
    };

/** One thing that happened, for the screens to tell and to show. Hidden troops are only counted. */
export type ToyBattleHappening =
  | {
      kind: 'placed';
      tile: TroopTile;
      baseId: string;
      covered?: TroopTile;
      /** The friend that Cap'n brought. */
      extra?: boolean;
    }
  | { kind: 'drew'; count: number }
  /** XB-42 took this troop out of the other hand, where it was the one with this index. */
  | { kind: 'shot'; tile: TroopTile; at?: number }
  | { kind: 'pinned' }
  | { kind: 'knocked'; tile: TroopTile; baseId: string }
  | { kind: 'called'; tile: TroopTile; baseId: string }
  | { kind: 'revived'; tile: TroopTile }
  | { kind: 'pushed'; tile: TroopTile; baseId: string; toBaseId: string; covered?: TroopTile }
  | { kind: 'medals'; owner: 0 | 1; regionId: string; count: number }
  | { kind: 'skipped'; what: ToyPendingAction['type'] }
  /** 'stuck': the rival can neither draw nor place, and has fewer medals. 'tie': as many. */
  | { kind: 'won'; owner: 0 | 1; how: 'hq' | 'medals' | 'stuck' | 'tie'; tile?: TroopTile };

export type ToyBattleEvent = ToyBattleHappening & {
  /** Grows by one with everything that happens in a match. */
  id: number;
  /** The same for everything in one player's turn. */
  move: number;
  /** Whose turn it was. */
  by: 0 | 1;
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
  /** Enable official terrain special base powers (default true; false = Beginner mode) */
  specialBasesEnabled?: boolean;
  /** Optional explicit starting player (defaults to random per official rules) */
  startingPlayerIndex?: 0 | 1;
  seed?: number;
}

export interface ToyBattleState {
  seed?: number;
  rng?: number;
  turn: number;
  terrainId: TerrainId;
  medalGoal: number;
  specialBasesEnabled: boolean;
  startingPlayerIndex: 0 | 1;
  currentPlayerIndex: 0 | 1;
  players: [ToyBattlePlayerState, ToyBattlePlayerState];
  baseStacks: Record<string, TroopTile[]>; // bottom -> top; top tile controls the base!
  claimedRegions: Record<string, 0 | 1>; // regionId -> ownerIndex (permanent!)
  pending: ToyPendingAction | null;
  winnerIndex: 0 | 1 | 'draw' | null;
  winReason: string | null;
  lastPlayedBaseId?: string | null;
  /** The latest ones, oldest first. Matches from before have none. */
  events?: ToyBattleEvent[];
  log: ToyBattleLogEntry[];
}
