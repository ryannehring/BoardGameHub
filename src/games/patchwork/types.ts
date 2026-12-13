export type PlayerId = 'p1' | 'p2';

export type AiDifficulty = 'casual' | 'master';

export type FabricPattern =
  | 'gingham'
  | 'polka'
  | 'plaid'
  | 'stripes'
  | 'herringbone'
  | 'sashiko'
  | 'floral'
  | 'diamond'
  | 'chevron'
  | 'ikat'
  | 'tweed'
  | 'damask';

export type CellCoord = readonly [number, number];

export interface PatchDef {
  id: string;
  index: number;
  name: string;
  fabricLabel: string;
  cells: readonly CellCoord[];
  buttonCost: number;
  timeCost: number;
  buttonIncome: number;
  color: string;
  accent: string;
  pattern: FabricPattern;
  isStarterAnchor?: boolean;
}

export interface PlacedPatch {
  instanceId: string;
  patchId: string;
  name: string;
  isLeather: boolean;
  cells: Array<[number, number]>;
  color: string;
  accent: string;
  pattern: FabricPattern;
  buttonIncome: number;
  placedOnTurn: number;
}

export interface PlayerState {
  id: PlayerId;
  name: string;
  ai: boolean;
  aiDifficulty: AiDifficulty;
  color: string;
  timePos: number;
  buttons: number;
  grid: Array<Array<string | null>>;
  placedPatches: PlacedPatch[];
  buttonIncome: number;
  hasSevenBySeven: boolean;
  sevenBySevenAnchor: { row: number; col: number } | null;
  patchesTaken: number;
  leatherPatchesTaken: number;
  advancesTaken: number;
  totalIncomeEarned: number;
}

export interface PendingLeatherPrompt {
  kind: 'place-leather';
  playerId: PlayerId;
  trackSpace: number;
  remainingSpaces: number[];
}

export type PendingPrompt = PendingLeatherPrompt;

export interface ScoreBreakdown {
  buttons: number;
  sevenBySevenBonus: number;
  emptySpaces: number;
  emptyPenalty: number;
  filledSpaces: number;
  finalScore: number;
}

export type PatchworkEvent =
  | {
      id: number;
      kind: 'seven-by-seven';
      playerId: PlayerId;
      anchor: { row: number; col: number };
      turn: number;
    }
  | {
      id: number;
      kind: 'income-harvest';
      playerId: PlayerId;
      incomeEarned: number;
      triggersCrossed: number;
      totalButtons: number;
      turn: number;
    }
  | {
      id: number;
      kind: 'leather-claimed';
      playerId: PlayerId;
      trackSpace: number;
      turn: number;
    }
  | {
      id: number;
      kind: 'game-finished';
      winnerId: PlayerId;
      scores: Record<PlayerId, ScoreBreakdown>;
      tiebreakerUsed: boolean;
      turn: number;
    };

export interface LogEntry {
  id: number;
  turn: number;
  actorId: PlayerId | null;
  text: string;
  tone?: 'normal' | 'income' | 'leather' | 'bonus' | 'victory';
}

export interface PatchworkState {
  seed: number;
  phase: 'playing' | 'game-over';
  turn: number;
  players: Record<PlayerId, PlayerState>;
  playerOrder: [PlayerId, PlayerId];
  topTokenPlayerId: PlayerId;
  activePlayerId: PlayerId;
  firstToFinishId: PlayerId | null;
  /** Remaining regular patch IDs in clockwise order starting right after the Neutral Spool. */
  circle: string[];
  claimedLeatherSpaces: number[];
  sevenBySevenClaimedBy: PlayerId | null;
  pendingPrompt: PendingPrompt | null;
  winnerId: PlayerId | null;
  tiebreakerUsed: boolean;
  nextInstanceNum: number;
  nextEventId: number;
  nextLogId: number;
  lastEvent: PatchworkEvent | null;
  events: PatchworkEvent[];
  log: LogEntry[];
  lastActionSummary: string;
  lastActorId: PlayerId | null;
}

export interface PatchworkSetupConfig {
  seed?: number;
  startingPlayerId?: PlayerId;
  players: [
    { name: string; ai: boolean; aiDifficulty?: AiDifficulty },
    { name: string; ai: boolean; aiDifficulty?: AiDifficulty },
  ];
}

export type PatchworkAction =
  | {
      type: 'ADVANCE';
      playerId: PlayerId;
    }
  | {
      type: 'BUY_PATCH';
      playerId: PlayerId;
      circleIndex: 0 | 1 | 2;
      rotation: 0 | 1 | 2 | 3;
      flipped: boolean;
      row: number;
      col: number;
    }
  | {
      type: 'PLACE_LEATHER';
      playerId: PlayerId;
      row: number;
      col: number;
    };
