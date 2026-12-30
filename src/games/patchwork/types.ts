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

// ─── Official Patchwork Automa (solo opponent) ──────────────────────
export type AutomaDeckKind = 'normal' | 'tactical';
export type AutomaLevel = 1 | 2 | 3 | 4 | 5;
export type AutomaFilter = 'time' | 'buttons' | 'size' | 'neutral';

export interface AutomaFilterStep {
  filter: AutomaFilter;
  /** Circle indices (0..2) still in the running after this filter. */
  kept: number[];
  /** True when the filter would have left no patch and was skipped. */
  skipped: boolean;
}

export interface AutomaDecision {
  turn: number;
  cardNumber: number;
  /** Patch ids at circle positions 0..2 when the card was revealed. */
  offered: string[];
  affordable: number[];
  outcome: 'pass' | 'single' | 'filtered';
  steps: AutomaFilterStep[];
  chosenCircleIndex: number | null;
  chosenPatchId: string | null;
  pile: 'buttons' | 'plain' | null;
  fromPos: number;
  toPos: number;
  incomeTriggers: number;
  incomeEarned: number;
  leatherTaken: number[];
  claimedBonus: boolean;
  reason: string;
}

export interface AutomaState {
  deck: AutomaDeckKind;
  level: AutomaLevel;
  playerId: PlayerId;
  /** Face-down Automa deck, top card first (card numbers). */
  drawPile: number[];
  discardPile: number[];
  /** Card revealed on Automa's most recent turn. */
  currentCard: number | null;
  /** Mulberry32 state for reshuffling the discard pile. */
  rng: number;
  reshuffles: number;
  /** Time-board space of the 7×7 marker button; null once removed. */
  bonusMarkerSpace: number | null;
  patchesWithButtons: string[];
  patchesWithoutButtons: string[];
  leatherPatches: number;
  lastDecision: AutomaDecision | null;
}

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
  /** Where it came from: its place among the three on offer, or the space on the track for a free patch. */
  slot?: number;
}

export interface PlayerState {
  id: PlayerId;
  name: string;
  ai: boolean;
  /** The computer plays for a person who is away. The seat stays theirs. */
  standIn?: boolean;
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
  /** Present only for the Automa seat (no quilt; scores by difficulty level). */
  automa?: {
    level: AutomaLevel;
    collectedButtons: number;
    buttonPoints: number;
    patchesWithButtons: number;
    patchPoints: number;
    buttonsOnPatches: number;
    patchButtonPoints: number;
  };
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
      kind: 'automa-bonus';
      playerId: PlayerId;
      markerSpace: number;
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
  /** Who did it, as they were called then. Without a name the text is a whole sentence. */
  name?: string;
  /** "bought Loom Frame for 2 buttons.": fits after a name and after "You". */
  text: string;
  /** Not a move: a seat has changed hands, or the computer stood in for this player. */
  by?: 'seat' | 'computer';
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
  /** Official solo Automa opponent (seat p2). Absent in two-player games and older saves. */
  automa?: AutomaState | null;
}

export interface PatchworkSetupConfig {
  seed?: number;
  startingPlayerId?: PlayerId;
  players: [
    { name: string; ai: boolean; aiDifficulty?: AiDifficulty },
    { name: string; ai: boolean; aiDifficulty?: AiDifficulty },
  ];
  /** Replace seat 2 with the official Automa. Seat 1 must be a human; you always go first. */
  automa?: { deck: AutomaDeckKind; level: AutomaLevel };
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
      type: 'AUTOMA_TURN';
      playerId: PlayerId;
    }
  | {
      type: 'PLACE_LEATHER';
      playerId: PlayerId;
      row: number;
      col: number;
    }
  | {
      /** The computer plays for this person until they are back. */
      type: 'STAND_IN';
      playerId: PlayerId;
      on: boolean;
    }
  | {
      /** Somebody who came late plays on for a computer player. */
      type: 'TAKE_OVER';
      playerId: PlayerId;
      name: string;
    };
