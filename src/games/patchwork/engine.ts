import {
  createSeededRng,
  resolveGameSeed,
  shuffleArray,
} from '../../hub/random';
import { distinctNames } from '../../hub/words';
import {
  BONUS_7X7_POINTS,
  BUTTON_INCOME_SPACES,
  EMPTY_SQUARE_PENALTY,
  GRID_SIZE,
  LEATHER_PATCH_SPACES,
  LEATHER_PATCH_VISUAL,
  PATCH_BY_ID,
  PATCH_CATALOG,
  STARTING_BUTTONS,
  TRACK_LAST_SPACE,
} from './data';
import {
  AUTOMA_CARD_BY_NUMBER,
  AUTOMA_FILTER_LABEL,
  AUTOMA_SETUP_DISCARDS,
  chooseAutomaPatch,
  describePatchList,
  getAutomaDeck,
  getAutomaLevel,
  getAutomaMarkerSpace,
} from './automa';
import type {
  AutomaDecision,
  AutomaState,
  CellCoord,
  LogEntry,
  PatchDef,
  PatchworkAction,
  PatchworkEvent,
  PatchworkSetupConfig,
  PatchworkState,
  PlacedPatch,
  PlayerId,
  PlayerState,
  ScoreBreakdown,
} from './types';

export interface PatchOrientation {
  rotation: 0 | 1 | 2 | 3;
  flipped: boolean;
  cells: Array<[number, number]>;
  width: number;
  height: number;
  key: string;
}

export interface MovePreview {
  fromPos: number;
  toPos: number;
  steps: number;
  advanceButtons: number;
  incomeTriggers: number[];
  incomeButtons: number;
  leatherSpaces: number[];
  nextTurnIsMine: boolean;
  reachesFinish: boolean;
}

export interface PatchAvailability {
  circleIndex: 0 | 1 | 2;
  patch: PatchDef;
  canAfford: boolean;
  canFit: boolean;
  isLegal: boolean;
  disabledReason: string | null;
  preview: MovePreview;
}

export function getOpponentId(playerId: PlayerId): PlayerId {
  return playerId === 'p1' ? 'p2' : 'p1';
}

export function createEmptyGrid(): Array<Array<string | null>> {
  return Array.from({ length: GRID_SIZE }, () =>
    Array.from({ length: GRID_SIZE }, () => null)
  );
}

export function cloneGrid(
  grid: ReadonlyArray<ReadonlyArray<string | null>>
): Array<Array<string | null>> {
  return grid.map((row) => [...row]);
}

/**
 * Applies optional horizontal mirror flip and 0..3 clockwise 90-degree rotations,
 * then normalizes coordinates so minRow = 0, minCol = 0.
 */
export function transformCells(
  cells: readonly CellCoord[],
  rotation: 0 | 1 | 2 | 3,
  flipped: boolean
): Array<[number, number]> {
  let coords: Array<[number, number]> = cells.map(([r, c]) => [
    r,
    flipped ? -c : c,
  ]);
  for (let i = 0; i < rotation; i++) {
    coords = coords.map(([r, c]) => [c, -r]);
  }
  const minR = Math.min(...coords.map(([r]) => r));
  const minC = Math.min(...coords.map(([, c]) => c));
  return coords
    .map(([r, c]): [number, number] => [r - minR, c - minC])
    .sort((a, b) => (a[0] !== b[0] ? a[0] - b[0] : a[1] - b[1]));
}

const orientationCache = new Map<string, readonly PatchOrientation[]>();

export function getUniqueOrientations(patch: PatchDef): readonly PatchOrientation[] {
  const cached = orientationCache.get(patch.id);
  if (cached) return cached;

  const seen = new Set<string>();
  const result: PatchOrientation[] = [];

  for (const flipped of [false, true]) {
    for (const rotation of [0, 1, 2, 3] as const) {
      const cells = transformCells(patch.cells, rotation, flipped);
      const key = cells.map(([r, c]) => `${r},${c}`).join(';');
      if (seen.has(key)) continue;
      seen.add(key);
      const height = Math.max(...cells.map(([r]) => r)) + 1;
      const width = Math.max(...cells.map(([, c]) => c)) + 1;
      result.push({ rotation, flipped, cells, width, height, key });
    }
  }

  orientationCache.set(patch.id, result);
  return result;
}

export function canPlaceCells(
  grid: ReadonlyArray<ReadonlyArray<string | null>>,
  cells: ReadonlyArray<readonly [number, number]>,
  row: number,
  col: number
): boolean {
  for (const [dr, dc] of cells) {
    const nr = row + dr;
    const nc = col + dc;
    if (nr < 0 || nr >= GRID_SIZE || nc < 0 || nc >= GRID_SIZE) return false;
    if (grid[nr][nc] !== null) return false;
  }
  return true;
}

export function hasAnyLegalPlacement(
  grid: ReadonlyArray<ReadonlyArray<string | null>>,
  patch: PatchDef
): boolean {
  const orientations = getUniqueOrientations(patch);
  for (const orient of orientations) {
    const maxR = GRID_SIZE - orient.height;
    const maxC = GRID_SIZE - orient.width;
    for (let r = 0; r <= maxR; r++) {
      for (let c = 0; c <= maxC; c++) {
        if (canPlaceCells(grid, orient.cells, r, c)) {
          return true;
        }
      }
    }
  }
  return false;
}

export function countEmptySpaces(
  grid: ReadonlyArray<ReadonlyArray<string | null>>
): number {
  let empty = 0;
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (grid[r][c] === null) empty++;
    }
  }
  return empty;
}

export function findSevenBySevenAnchor(
  grid: ReadonlyArray<ReadonlyArray<string | null>>
): { row: number; col: number } | null {
  for (let startR = 0; startR <= GRID_SIZE - 7; startR++) {
    for (let startC = 0; startC <= GRID_SIZE - 7; startC++) {
      let full = true;
      for (let r = startR; r < startR + 7 && full; r++) {
        for (let c = startC; c < startC + 7; c++) {
          if (grid[r][c] === null) {
            full = false;
            break;
          }
        }
      }
      if (full) return { row: startR, col: startC };
    }
  }
  return null;
}

export function computeScoreBreakdown(player: PlayerState): ScoreBreakdown {
  const emptySpaces = countEmptySpaces(player.grid);
  const filledSpaces = GRID_SIZE * GRID_SIZE - emptySpaces;
  const sevenBySevenBonus = player.hasSevenBySeven ? BONUS_7X7_POINTS : 0;
  const emptyPenalty = emptySpaces * EMPTY_SQUARE_PENALTY;
  const finalScore = player.buttons + sevenBySevenBonus - emptyPenalty;
  return {
    buttons: player.buttons,
    sevenBySevenBonus,
    emptySpaces,
    emptyPenalty,
    filledSpaces,
    finalScore,
  };
}

/** Automa end scoring (rules "Scoring"): 7×7 tile plus level-dependent button / patch points. */
export function computeAutomaScore(player: PlayerState, automa: AutomaState): ScoreBreakdown {
  const lvl = getAutomaLevel(automa.level);
  const withButtons = automa.patchesWithButtons.length;
  const buttonsOnPatches = automa.patchesWithButtons.reduce(
    (sum, id) => sum + (PATCH_BY_ID[id]?.buttonIncome ?? 0),
    0
  );
  const sevenBySevenBonus = player.hasSevenBySeven ? BONUS_7X7_POINTS : 0;
  const buttonPoints = lvl.scoresButtons ? player.buttons : 0;
  const patchPoints = lvl.scoresPatchesWithButtons ? withButtons : 0;
  const patchButtonPoints = lvl.scoresButtonsOnPatches ? buttonsOnPatches : 0;
  return {
    buttons: buttonPoints,
    sevenBySevenBonus,
    emptySpaces: 0,
    emptyPenalty: 0,
    filledSpaces: 0,
    finalScore: sevenBySevenBonus + buttonPoints + patchPoints + patchButtonPoints,
    automa: {
      level: automa.level,
      collectedButtons: player.buttons,
      buttonPoints,
      patchesWithButtons: withButtons,
      patchPoints,
      buttonsOnPatches,
      patchButtonPoints,
    },
  };
}

export function isAutomaSeat(state: PatchworkState, playerId: PlayerId): boolean {
  return Boolean(state.automa && state.automa.playerId === playerId);
}

/** Score for any seat: quilt scoring for tailors, level scoring for the Automa. */
export function getScoreBreakdown(state: PatchworkState, playerId: PlayerId): ScoreBreakdown {
  const player = state.players[playerId];
  if (state.automa && state.automa.playerId === playerId) {
    return computeAutomaScore(player, state.automa);
  }
  return computeScoreBreakdown(player);
}

export function determineActivePlayer(
  p1Pos: number,
  p2Pos: number,
  topTokenPlayerId: PlayerId
): PlayerId {
  if (p1Pos < p2Pos) return 'p1';
  if (p2Pos < p1Pos) return 'p2';
  return topTokenPlayerId;
}

export function getCrossedIncomeSpaces(fromPos: number, toPos: number): number[] {
  return BUTTON_INCOME_SPACES.filter((s) => fromPos < s && toPos >= s);
}

export function getCrossedLeatherSpaces(
  fromPos: number,
  toPos: number,
  claimedLeatherSpaces: readonly number[]
): number[] {
  return LEATHER_PATCH_SPACES.filter(
    (s) => fromPos < s && toPos >= s && !claimedLeatherSpaces.includes(s)
  );
}

export function getAdvancePreview(
  state: PatchworkState,
  playerId: PlayerId
): MovePreview {
  const player = state.players[playerId];
  const opp = state.players[getOpponentId(playerId)];
  const fromPos = player.timePos;
  const toPos = Math.min(TRACK_LAST_SPACE, Math.max(fromPos + 1, opp.timePos + 1));
  const steps = Math.max(0, toPos - fromPos);
  const incomeTriggers = getCrossedIncomeSpaces(fromPos, toPos);
  const incomeButtons = incomeTriggers.length * player.buttonIncome;
  const leatherSpaces = getCrossedLeatherSpaces(
    fromPos,
    toPos,
    state.claimedLeatherSpaces
  );
  const nextTurnIsMine =
    toPos < TRACK_LAST_SPACE && toPos <= opp.timePos;
  return {
    fromPos,
    toPos,
    steps,
    advanceButtons: steps,
    incomeTriggers,
    incomeButtons,
    leatherSpaces,
    nextTurnIsMine,
    reachesFinish: toPos >= TRACK_LAST_SPACE,
  };
}

export function getBuyPatchPreview(
  state: PatchworkState,
  playerId: PlayerId,
  circleIndex: 0 | 1 | 2
): PatchAvailability | null {
  const patchId = state.circle[circleIndex];
  if (!patchId) return null;
  const patch = PATCH_BY_ID[patchId];
  if (!patch) return null;

  const player = state.players[playerId];
  const opp = state.players[getOpponentId(playerId)];
  const canAfford = player.buttons >= patch.buttonCost;
  const canFit = hasAnyLegalPlacement(player.grid, patch);

  const disabledReason = !canFit
    ? 'Does not fit'
    : canAfford
    ? null
    : `${plural(patch.buttonCost - player.buttons, 'button')} short`;

  const fromPos = player.timePos;
  const toPos = Math.min(TRACK_LAST_SPACE, fromPos + patch.timeCost);
  const incomeTriggers = getCrossedIncomeSpaces(fromPos, toPos);
  const projectedIncome = player.buttonIncome + patch.buttonIncome;
  const incomeButtons = incomeTriggers.length * projectedIncome;
  const leatherSpaces = getCrossedLeatherSpaces(
    fromPos,
    toPos,
    state.claimedLeatherSpaces
  );
  // Landing behind or ON TOP of opponent (before space 53) gives another turn!
  const nextTurnIsMine = toPos < TRACK_LAST_SPACE && toPos <= opp.timePos;

  return {
    circleIndex,
    patch,
    canAfford,
    canFit,
    isLegal: canAfford && canFit,
    disabledReason,
    preview: {
      fromPos,
      toPos,
      steps: toPos - fromPos,
      advanceButtons: 0,
      incomeTriggers,
      incomeButtons,
      leatherSpaces,
      nextTurnIsMine,
      reachesFinish: toPos >= TRACK_LAST_SPACE,
    },
  };
}

export function getAvailablePatches(
  state: PatchworkState,
  playerId: PlayerId
): PatchAvailability[] {
  const list: PatchAvailability[] = [];
  const count = Math.min(3, state.circle.length);
  for (let i = 0; i < count; i++) {
    const avail = getBuyPatchPreview(state, playerId, i as 0 | 1 | 2);
    if (avail) list.push(avail);
  }
  return list;
}

export function createInitialState(config: PatchworkSetupConfig): PatchworkState {
  const seed = resolveGameSeed(config.seed);
  const rng = createSeededRng(seed);

  const starterPatch = PATCH_CATALOG.find((p) => p.isStarterAnchor) ?? PATCH_CATALOG[0];
  const otherPatchIds = PATCH_CATALOG.filter((p) => p.id !== starterPatch.id).map(
    (p) => p.id
  );
  const shuffledOthers = shuffleArray(otherPatchIds, rng.next);
  // Neutral Spool sits immediately clockwise AFTER the 1x2 starter patch,
  // so index 0..2 are the 3 patches directly clockwise after the starter patch,
  // and the starter patch sits at the tail of the ring (index 32).
  const circle = [...shuffledOthers, starterPatch.id];

  // Automa rules: you always take the first turn; Automa sits in seat 2.
  const automaCfg = config.automa ?? null;
  const startId: PlayerId = automaCfg ? 'p1' : config.startingPlayerId ?? 'p1';

  const makePlayer = (
    id: PlayerId,
    spec: { name: string; ai: boolean; aiDifficulty?: 'casual' | 'master' },
    color: string
  ): PlayerState => ({
    id,
    name: spec.name.trim() || (id === 'p1' ? 'Emerald Tailor' : 'Amber Tailor'),
    ai: spec.ai,
    aiDifficulty: spec.aiDifficulty ?? 'master',
    color,
    timePos: 0,
    buttons: STARTING_BUTTONS,
    grid: createEmptyGrid(),
    placedPatches: [],
    buttonIncome: 0,
    hasSevenBySeven: false,
    sevenBySevenAnchor: null,
    patchesTaken: 0,
    leatherPatchesTaken: 0,
    advancesTaken: 0,
    totalIncomeEarned: 0,
  });

  const p1 = automaCfg
    ? makePlayer('p1', { ...config.players[0], ai: false }, '#2a9d7f')
    : makePlayer('p1', config.players[0], '#2a9d7f');
  const p2Base = makePlayer('p2', config.players[1], '#d97736');
  // Automa gets no quilt board and no starting buttons.
  const p2: PlayerState = automaCfg
    ? {
        ...p2Base,
        name: config.players[1].name.trim() || 'Automa',
        ai: true,
        buttons: 0,
      }
    : p2Base;

  let automa: AutomaState | null = null;
  if (automaCfg) {
    // Drawn after the patch ring so a seed lays out the same ring in every mode.
    const deckNumbers = getAutomaDeck(automaCfg.deck).map((c) => c.number);
    const shuffledDeck = shuffleArray(deckNumbers, rng.next);
    automa = {
      deck: automaCfg.deck,
      level: automaCfg.level,
      playerId: 'p2',
      drawPile: shuffledDeck.slice(AUTOMA_SETUP_DISCARDS),
      discardPile: shuffledDeck.slice(0, AUTOMA_SETUP_DISCARDS),
      currentCard: null,
      rng: rng.getState(),
      reshuffles: 0,
      bonusMarkerSpace: getAutomaMarkerSpace(automaCfg.level),
      patchesWithButtons: [],
      patchesWithoutButtons: [],
      leatherPatches: 0,
      lastDecision: null,
    };
  }

  const state: PatchworkState = {
    seed,
    phase: 'playing',
    turn: 1,
    players: { p1, p2 },
    playerOrder: ['p1', 'p2'],
    topTokenPlayerId: startId,
    activePlayerId: startId,
    firstToFinishId: null,
    circle,
    claimedLeatherSpaces: [],
    sevenBySevenClaimedBy: null,
    pendingPrompt: null,
    winnerId: null,
    tiebreakerUsed: false,
    nextInstanceNum: 1,
    nextEventId: 1,
    nextLogId: 1,
    lastEvent: null,
    events: [],
    log: [],
    ...(automa ? { automa } : {}),
  };
  return {
    ...state,
    ...appendLog(
      state,
      state.players[startId],
      automa
        ? `went first with ${STARTING_BUTTONS} buttons. ${p2.name} has no cloth: its cards tell it what to do.`
        : `went first. Both started with ${STARTING_BUTTONS} buttons.`
    ),
  };
}

/** Writes down what `player` has done. The computer that stands in for somebody is told apart from them. */
function appendLog(
  { log, nextLogId, turn }: PatchworkState,
  player: PlayerState,
  text: string,
  tone: LogEntry['tone'] = 'normal',
  by: LogEntry['by'] = player.standIn ? 'computer' : undefined
): Pick<PatchworkState, 'log' | 'nextLogId'> {
  const entry: LogEntry = { id: nextLogId, turn, actorId: player.id, name: player.name, text, tone };
  return { log: [...log, by ? { ...entry, by } : entry], nextLogId: nextLogId + 1 };
}

function pushEvent(
  stateEvents: PatchworkEvent[],
  nextEventId: number,
  eventWithoutId:
    | Omit<Extract<PatchworkEvent, { kind: 'seven-by-seven' }>, 'id'>
    | Omit<Extract<PatchworkEvent, { kind: 'income-harvest' }>, 'id'>
    | Omit<Extract<PatchworkEvent, { kind: 'leather-claimed' }>, 'id'>
    | Omit<Extract<PatchworkEvent, { kind: 'game-finished' }>, 'id'>
    | Omit<Extract<PatchworkEvent, { kind: 'automa-bonus' }>, 'id'>
): { events: PatchworkEvent[]; lastEvent: PatchworkEvent; nextEventId: number } {
  const event = { ...eventWithoutId, id: nextEventId } as PatchworkEvent;
  return {
    events: [...stateEvents, event],
    lastEvent: event,
    nextEventId: nextEventId + 1,
  };
}

function finalizeOrAdvanceTurn(draft: PatchworkState): PatchworkState {
  const p1 = draft.players.p1;
  const p2 = draft.players.p2;

  if (p1.timePos >= TRACK_LAST_SPACE && p2.timePos >= TRACK_LAST_SPACE) {
    const s1 = getScoreBreakdown(draft, 'p1');
    const s2 = getScoreBreakdown(draft, 'p2');
    let winnerId: PlayerId;
    let tiebreakerUsed = false;

    if (s1.finalScore > s2.finalScore) {
      winnerId = 'p1';
    } else if (s2.finalScore > s1.finalScore) {
      winnerId = 'p2';
    } else {
      tiebreakerUsed = true;
      winnerId = draft.firstToFinishId ?? 'p1';
    }

    const points = winnerId === 'p1' ? [s1.finalScore, s2.finalScore] : [s2.finalScore, s1.finalScore];
    const evRes = pushEvent(draft.events, draft.nextEventId, {
      kind: 'game-finished',
      winnerId,
      scores: { p1: s1, p2: s2 },
      tiebreakerUsed,
      turn: draft.turn,
    });

    return {
      ...draft,
      phase: 'game-over',
      winnerId,
      tiebreakerUsed,
      pendingPrompt: null,
      ...appendLog(
        draft,
        draft.players[winnerId],
        tiebreakerUsed
          ? `won the tie at ${points[0]} points, by getting to the last space first.`
          : `won with ${points[0]} to ${points[1]} points.`,
        'victory'
      ),
      ...evRes,
    };
  }

  const nextActive = determineActivePlayer(
    p1.timePos,
    p2.timePos,
    draft.topTokenPlayerId
  );

  return {
    ...draft,
    activePlayerId: nextActive,
    turn: draft.turn + 1,
  };
}

function checkSevenBySevenAward(
  draft: PatchworkState,
  playerId: PlayerId
): PatchworkState {
  if (draft.sevenBySevenClaimedBy !== null) return draft;
  const player = draft.players[playerId];
  const anchor = findSevenBySevenAnchor(player.grid);
  if (!anchor) return draft;

  const updatedPlayer: PlayerState = {
    ...player,
    hasSevenBySeven: true,
    sevenBySevenAnchor: anchor,
  };

  const evRes = pushEvent(draft.events, draft.nextEventId, {
    kind: 'seven-by-seven',
    playerId,
    anchor,
    turn: draft.turn,
  });

  return {
    ...draft,
    players: { ...draft.players, [playerId]: updatedPlayer },
    sevenBySevenClaimedBy: playerId,
    // Automa rules: once you cover a 7×7 square, the marker button leaves the time board.
    ...(draft.automa ? { automa: { ...draft.automa, bonusMarkerSpace: null } } : {}),
    ...appendLog(draft, player, `filled a square of 7 by 7 first: ${BONUS_7X7_POINTS} points.`, 'bonus'),
    ...evRes,
  };
}

function resolveMovement(
  draft: PatchworkState,
  playerId: PlayerId,
  fromPos: number,
  targetPos: number
): PatchworkState {
  let next = draft;
  const toPos = Math.min(TRACK_LAST_SPACE, targetPos);
  const oppId = getOpponentId(playerId);
  const opp = next.players[oppId];
  let player = { ...next.players[playerId], timePos: toPos };

  // Landing on the exact same space as opponent puts your token ON TOP!
  let topTokenPlayerId = next.topTokenPlayerId;
  if (toPos === opp.timePos) {
    topTokenPlayerId = playerId;
  }

  // Track first player to reach space 53 for tiebreaker
  let firstToFinishId = next.firstToFinishId;
  if (toPos >= TRACK_LAST_SPACE && firstToFinishId === null) {
    firstToFinishId = playerId;
  }

  next = {
    ...next,
    players: { ...next.players, [playerId]: player },
    topTokenPlayerId,
    firstToFinishId,
  };

  // 1. Button Income markers crossed (fromPos < s <= toPos)
  const incomeCrossed = getCrossedIncomeSpaces(fromPos, toPos);
  if (incomeCrossed.length > 0) {
    const incomeEarned = incomeCrossed.length * player.buttonIncome;
    if (incomeEarned > 0) {
      player = {
        ...player,
        buttons: player.buttons + incomeEarned,
        totalIncomeEarned: player.totalIncomeEarned + incomeEarned,
      };
      const evRes = pushEvent(next.events, next.nextEventId, {
        kind: 'income-harvest',
        playerId,
        incomeEarned,
        triggersCrossed: incomeCrossed.length,
        totalButtons: player.buttons,
        turn: next.turn,
      });
      next = {
        ...next,
        players: { ...next.players, [playerId]: player },
        ...appendLog(
          next,
          player,
          `got ${plural(incomeEarned, 'button')} at ${incomeCrossed.length === 1 ? 'the blue button' : `${incomeCrossed.length} blue buttons`}.`,
          'income'
        ),
        ...evRes,
      };
    } else {
      next = { ...next, ...appendLog(next, player, 'passed a blue button with no buttons sewn on yet.', 'income') };
    }
  }

  // 2. Unclaimed Special 1x1 Leather Patches crossed (fromPos < s <= toPos)
  const leatherCrossed = getCrossedLeatherSpaces(
    fromPos,
    toPos,
    next.claimedLeatherSpaces
  );
  if (leatherCrossed.length > 0) {
    const newClaimed = [...next.claimedLeatherSpaces, ...leatherCrossed];
    const hasEmpty = countEmptySpaces(player.grid) > 0;

    if (hasEmpty) {
      return {
        ...next,
        claimedLeatherSpaces: newClaimed,
        pendingPrompt: {
          kind: 'place-leather',
          playerId,
          trackSpace: leatherCrossed[0],
          remainingSpaces: leatherCrossed.slice(1),
        },
        ...appendLog(
          next,
          player,
          leatherCrossed.length === 1
            ? 'got a free patch at the brown square.'
            : `got ${leatherCrossed.length} free patches at the brown squares.`,
          'leather'
        ),
      };
    }
    next = {
      ...next,
      claimedLeatherSpaces: newClaimed,
      ...appendLog(next, player, 'passed a brown square with no empty square left for the free patch.', 'leather'),
    };
  }

  return finalizeOrAdvanceTurn(next);
}

/** Who plays a seat can change at any time, also in the middle of a turn. The match itself stays as it is. */
function changeSeat(
  state: PatchworkState,
  action: Extract<PatchworkAction, { type: 'STAND_IN' | 'TAKE_OVER' }>
): PatchworkState {
  const before = state.players[action.playerId];
  // The Automa plays by rules of its own, so nobody can play on for it.
  if (isAutomaSeat(state, action.playerId)) return state;
  let seat: PlayerState;
  let text: string;
  if (action.type === 'TAKE_OVER') {
    if (!before.ai) return state;
    const other = state.players[getOpponentId(before.id)].name;
    const wanted = action.name.trim() || before.name;
    const name = distinctNames([other, wanted])[1];
    seat = { ...before, name, ai: false, standIn: undefined };
    text = name !== wanted ? `took over from ${before.name} as ${name}.` : `took over from ${before.name}.`;
  } else {
    if (action.on ? before.ai : !before.standIn) return state;
    seat = { ...before, ai: action.on, standIn: action.on || undefined };
    text = action.on ? 'went away, so the computer plays on.' : 'came back to the table.';
  }
  return {
    ...state,
    players: { ...state.players, [seat.id]: seat },
    ...appendLog(state, seat, text, 'normal', 'seat'),
  };
}

/**
 * Pure deterministic Patchwork rules reducer.
 */
export function applyAction(
  state: PatchworkState,
  action: PatchworkAction
): PatchworkState {
  if (state.phase !== 'playing') return state;
  if (action.type === 'STAND_IN' || action.type === 'TAKE_OVER') return changeSeat(state, action);

  if (action.type === 'PLACE_LEATHER') {
    const prompt = state.pendingPrompt;
    if (!prompt || prompt.kind !== 'place-leather') return state;
    if (prompt.playerId !== action.playerId) return state;

    const { row, col } = action;
    if (row < 0 || row >= GRID_SIZE || col < 0 || col >= GRID_SIZE) return state;
    const player = state.players[action.playerId];
    if (player.grid[row][col] !== null) return state;

    const instanceId = `placed-${state.nextInstanceNum}`;
    const nextGrid = cloneGrid(player.grid);
    nextGrid[row][col] = instanceId;

    const placed: PlacedPatch = {
      instanceId,
      patchId: 'leather',
      name: LEATHER_PATCH_VISUAL.name,
      isLeather: true,
      cells: [[row, col]],
      color: LEATHER_PATCH_VISUAL.color,
      accent: LEATHER_PATCH_VISUAL.accent,
      pattern: LEATHER_PATCH_VISUAL.pattern,
      buttonIncome: 0,
      placedOnTurn: state.turn,
      slot: prompt.trackSpace,
    };

    const updatedPlayer: PlayerState = {
      ...player,
      grid: nextGrid,
      placedPatches: [...player.placedPatches, placed],
      leatherPatchesTaken: player.leatherPatchesTaken + 1,
    };

    const evRes = pushEvent(state.events, state.nextEventId, {
      kind: 'leather-claimed',
      playerId: action.playerId,
      trackSpace: prompt.trackSpace,
      turn: state.turn,
    });

    let next: PatchworkState = {
      ...state,
      players: { ...state.players, [action.playerId]: updatedPlayer },
      nextInstanceNum: state.nextInstanceNum + 1,
      ...appendLog(state, player, 'put the free patch on an empty square.', 'leather'),
      ...evRes,
    };

    // A leather patch CAN complete the 7x7 Special Bonus Tile!
    next = checkSevenBySevenAward(next, action.playerId);

    // Check if another leather patch was crossed on the same move
    if (
      prompt.remainingSpaces.length > 0 &&
      countEmptySpaces(next.players[action.playerId].grid) > 0
    ) {
      return {
        ...next,
        pendingPrompt: {
          kind: 'place-leather',
          playerId: action.playerId,
          trackSpace: prompt.remainingSpaces[0],
          remainingSpaces: prompt.remainingSpaces.slice(1),
        },
      };
    }

    return finalizeOrAdvanceTurn({
      ...next,
      pendingPrompt: null,
    });
  }

  // Regular turn actions require no pending prompt and active player ownership
  if (state.pendingPrompt !== null) return state;
  if (action.playerId !== state.activePlayerId) return state;

  // The Automa seat only ever takes Automa turns; tailors never do.
  if (state.automa) {
    const automaSeat = state.automa.playerId === action.playerId;
    if (automaSeat !== (action.type === 'AUTOMA_TURN')) return state;
    if (action.type === 'AUTOMA_TURN') return resolveAutomaTurn(state);
  } else if (action.type === 'AUTOMA_TURN') {
    return state;
  }

  if (action.type === 'ADVANCE') {
    const player = state.players[action.playerId];
    const opp = state.players[getOpponentId(action.playerId)];
    const fromPos = player.timePos;
    const toPos = Math.min(
      TRACK_LAST_SPACE,
      Math.max(fromPos + 1, opp.timePos + 1)
    );
    const steps = Math.max(0, toPos - fromPos);
    if (steps <= 0) return state;

    const updatedPlayer: PlayerState = {
      ...player,
      buttons: player.buttons + steps,
      advancesTaken: player.advancesTaken + 1,
    };

    const draft: PatchworkState = {
      ...state,
      players: { ...state.players, [action.playerId]: updatedPlayer },
      ...appendLog(state, player, `advanced ${plural(steps, 'space')} and got ${plural(steps, 'button')}.`),
    };

    return resolveMovement(draft, action.playerId, fromPos, toPos);
  }

  if (action.type === 'BUY_PATCH') {
    const { circleIndex, rotation, flipped, row, col } = action;
    if (circleIndex < 0 || circleIndex > 2 || circleIndex >= state.circle.length) {
      return state;
    }
    const patchId = state.circle[circleIndex];
    const patch = PATCH_BY_ID[patchId];
    if (!patch) return state;

    const player = state.players[action.playerId];
    if (player.buttons < patch.buttonCost) return state;

    const cells = transformCells(patch.cells, rotation, flipped);
    if (!canPlaceCells(player.grid, cells, row, col)) return state;

    const instanceId = `placed-${state.nextInstanceNum}`;
    const nextGrid = cloneGrid(player.grid);
    const absoluteCells: Array<[number, number]> = [];
    for (const [dr, dc] of cells) {
      const nr = row + dr;
      const nc = col + dc;
      nextGrid[nr][nc] = instanceId;
      absoluteCells.push([nr, nc]);
    }

    const placed: PlacedPatch = {
      instanceId,
      patchId: patch.id,
      name: patch.name,
      isLeather: false,
      cells: absoluteCells,
      color: patch.color,
      accent: patch.accent,
      pattern: patch.pattern,
      buttonIncome: patch.buttonIncome,
      placedOnTurn: state.turn,
      slot: circleIndex,
    };

    const updatedPlayer: PlayerState = {
      ...player,
      buttons: player.buttons - patch.buttonCost,
      grid: nextGrid,
      placedPatches: [...player.placedPatches, placed],
      buttonIncome: player.buttonIncome + patch.buttonIncome,
      patchesTaken: player.patchesTaken + 1,
    };

    // Move Neutral Spool to the gap left by the purchased patch
    const nextCircle = [
      ...state.circle.slice(circleIndex + 1),
      ...state.circle.slice(0, circleIndex),
    ];

    const fromPos = player.timePos;
    const toPos = Math.min(TRACK_LAST_SPACE, fromPos + patch.timeCost);
    const price = patch.buttonCost > 0 ? plural(patch.buttonCost, 'button') : 'nothing';

    let draft: PatchworkState = {
      ...state,
      players: { ...state.players, [action.playerId]: updatedPlayer },
      circle: nextCircle,
      nextInstanceNum: state.nextInstanceNum + 1,
      ...appendLog(state, player, `bought ${patch.name} for ${price} and moved ${plural(toPos - fromPos, 'space')}.`),
    };

    // Check 7x7 Special Bonus Tile immediately upon placing patch
    draft = checkSevenBySevenAward(draft, action.playerId);

    // Then advance time token & resolve income (including newly stitched buttons!) and leather patches
    return resolveMovement(draft, action.playerId, fromPos, toPos);
  }

  return state;
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

/**
 * Whether the next Automa card's button value is public (tactical deck backs show it).
 * Returns null for the normal deck or when the deck will be reshuffled first.
 */
export function getAutomaNextCardButtons(state: PatchworkState): number | null {
  const automa = state.automa;
  if (!automa || automa.deck !== 'tactical') return null;
  const top = automa.drawPile[0];
  return top === undefined ? null : AUTOMA_CARD_BY_NUMBER[top]?.buttons ?? null;
}

/**
 * One full Automa turn (rules "Automa's Turn"): reveal the top card, pick a patch it can
 * afford with the card's virtual buttons (filters top to bottom, skipping a filter that
 * would leave nothing), collect it on a pile instead of a quilt, move, take card income,
 * discard the card, and reshuffle when the deck is empty.
 */
function resolveAutomaTurn(state: PatchworkState): PatchworkState {
  const automa0 = state.automa;
  if (!automa0) return state;
  const automaId = automa0.playerId;
  const humanId = getOpponentId(automaId);

  let automa: AutomaState = { ...automa0 };
  // Guard: a deck can only be empty here if an old state skipped the end-of-turn reshuffle.
  if (automa.drawPile.length === 0) {
    const rng = createSeededRng(automa.rng);
    automa = {
      ...automa,
      drawPile: shuffleArray(automa.discardPile, rng.next),
      discardPile: [],
      rng: rng.getState(),
      reshuffles: automa.reshuffles + 1,
    };
  }
  const cardNumber = automa.drawPile[0];
  const card = AUTOMA_CARD_BY_NUMBER[cardNumber];
  if (!card) return state;

  const bot = state.players[automaId];
  const human = state.players[humanId];
  const offered = state.circle.slice(0, 3);
  const choice = chooseAutomaPatch({
    nextPatchIds: offered,
    automaPos: bot.timePos,
    opponentPos: human.timePos,
    card,
  });

  const fromPos = bot.timePos;
  let toPos: number;
  let circle = state.circle;
  let chosenPatchId: string | null = null;
  let pile: AutomaDecision['pile'] = null;
  let patchesTaken = bot.patchesTaken;
  let advancesTaken = bot.advancesTaken;

  const cardLabel = `Card #${card.number} (${plural(card.buttons, 'button')})`;
  let reason: string;
  if (choice.chosenCircleIndex === null) {
    toPos = Math.min(TRACK_LAST_SPACE, Math.max(fromPos + 1, human.timePos + 1));
    advancesTaken += 1;
    const cheapest = offered.length
      ? Math.min(...offered.map((id) => PATCH_BY_ID[id]?.buttonCost ?? Infinity))
      : null;
    reason =
      offered.length === 0
        ? `${cardLabel}: no patches left, so ${bot.name} passes.`
        : `${cardLabel}: can't afford any of the next ${offered.length} (cheapest costs ${cheapest}), so ${bot.name} passes.`;
  } else {
    const idx = choice.chosenCircleIndex;
    const patch = PATCH_BY_ID[offered[idx]];
    chosenPatchId = patch.id;
    toPos = Math.min(TRACK_LAST_SPACE, fromPos + patch.timeCost);
    circle = [...state.circle.slice(idx + 1), ...state.circle.slice(0, idx)];
    patchesTaken += 1;
    pile = patch.buttonIncome > 0 ? 'buttons' : 'plain';
    if (pile === 'buttons') {
      automa = { ...automa, patchesWithButtons: [...automa.patchesWithButtons, patch.id] };
    } else {
      automa = { ...automa, patchesWithoutButtons: [...automa.patchesWithoutButtons, patch.id] };
    }
    if (choice.outcome === 'single') {
      reason = `${cardLabel}: ${patch.name} (cost ${patch.buttonCost}) is the only patch it can afford.`;
    } else {
      const parts = choice.steps.map((st, n) =>
        st.skipped
          ? `${n + 1}. ${AUTOMA_FILTER_LABEL[st.filter]}: none, skipped`
          : `${n + 1}. ${AUTOMA_FILTER_LABEL[st.filter]}: ${describePatchList(offered, st.kept)}`
      );
      reason = `${cardLabel}: can afford ${describePatchList(offered, choice.affordable)}. ${parts.join('; ')}.`;
    }
  }

  // ── Movement: token, top-of-stack, finish order ──
  let topTokenPlayerId = state.topTokenPlayerId;
  if (toPos === human.timePos) topTokenPlayerId = automaId;
  let firstToFinishId = state.firstToFinishId;
  if (toPos >= TRACK_LAST_SPACE && firstToFinishId === null) firstToFinishId = automaId;

  // ── Button income: the card's bottom-right number per income space crossed ──
  const incomeCrossed = getCrossedIncomeSpaces(fromPos, toPos);
  const incomeEarned = incomeCrossed.length * card.income;

  // ── Leather patches: the first token to pass one takes it (Automa piles it, no buttons) ──
  const leatherCrossed = getCrossedLeatherSpaces(fromPos, toPos, state.claimedLeatherSpaces);
  if (leatherCrossed.length > 0) {
    automa = { ...automa, leatherPatches: automa.leatherPatches + leatherCrossed.length };
  }

  // ── 7×7 special tile marker ──
  const marker = automa.bonusMarkerSpace;
  const reachesMarker = marker !== null && fromPos < marker && toPos >= marker;
  const claimedBonus = reachesMarker && state.sevenBySevenClaimedBy === null;
  if (reachesMarker) automa = { ...automa, bonusMarkerSpace: null };

  const updatedBot: PlayerState = {
    ...bot,
    timePos: toPos,
    buttons: bot.buttons + incomeEarned,
    totalIncomeEarned: bot.totalIncomeEarned + incomeEarned,
    patchesTaken,
    advancesTaken,
    leatherPatchesTaken: bot.leatherPatchesTaken + leatherCrossed.length,
    hasSevenBySeven: bot.hasSevenBySeven || claimedBonus,
  };

  // ── Discard the card; an empty deck is reshuffled with the discards (incl. setup ones) ──
  automa = {
    ...automa,
    drawPile: automa.drawPile.slice(1),
    discardPile: [...automa.discardPile, cardNumber],
    currentCard: cardNumber,
  };
  if (automa.drawPile.length === 0) {
    const rng = createSeededRng(automa.rng);
    automa = {
      ...automa,
      drawPile: shuffleArray(automa.discardPile, rng.next),
      discardPile: [],
      rng: rng.getState(),
      reshuffles: automa.reshuffles + 1,
    };
  }

  const decision: AutomaDecision = {
    turn: state.turn,
    cardNumber,
    offered,
    affordable: choice.affordable,
    outcome: choice.outcome,
    steps: choice.steps,
    chosenCircleIndex: choice.chosenCircleIndex,
    chosenPatchId,
    pile,
    fromPos,
    toPos,
    incomeTriggers: incomeCrossed.length,
    incomeEarned,
    leatherTaken: leatherCrossed,
    claimedBonus,
    reason,
  };
  automa = { ...automa, lastDecision: decision };

  let next: PatchworkState = {
    ...state,
    players: { ...state.players, [automaId]: updatedBot },
    circle,
    topTokenPlayerId,
    firstToFinishId,
    claimedLeatherSpaces: [...state.claimedLeatherSpaces, ...leatherCrossed],
    sevenBySevenClaimedBy: claimedBonus ? automaId : state.sevenBySevenClaimedBy,
    automa,
  };

  const log = (text: string, tone: LogEntry['tone'] = 'normal') => {
    next = { ...next, ...appendLog(next, bot, text, tone) };
  };

  const took = chosenPatchId ? `took ${PATCH_BY_ID[chosenPatchId].name}` : 'could not pay for any of the three';
  log(`turned over a card with ${plural(card.buttons, 'button')}, ${took} and moved ${plural(toPos - fromPos, 'space')}.`);
  if (incomeCrossed.length > 0) {
    const where = incomeCrossed.length === 1 ? 'the blue button' : `${incomeCrossed.length} blue buttons`;
    log(`got ${incomeEarned > 0 ? plural(incomeEarned, 'button') : 'nothing'} at ${where}.`, 'income');
    if (incomeEarned > 0) {
      const ev = pushEvent(next.events, next.nextEventId, {
        kind: 'income-harvest',
        playerId: automaId,
        incomeEarned,
        triggersCrossed: incomeCrossed.length,
        totalButtons: updatedBot.buttons,
        turn: next.turn,
      });
      next = { ...next, ...ev };
    }
  }
  if (leatherCrossed.length > 0) {
    log(
      leatherCrossed.length === 1
        ? 'took the free patch at the brown square.'
        : `took ${leatherCrossed.length} free patches at the brown squares.`,
      'leather'
    );
  }
  if (reachesMarker && marker !== null && claimedBonus) {
    log(`got to the red rosette first: ${BONUS_7X7_POINTS} points for 7 by 7.`, 'bonus');
    const ev = pushEvent(next.events, next.nextEventId, {
      kind: 'automa-bonus',
      playerId: automaId,
      markerSpace: marker,
      turn: next.turn,
    });
    next = { ...next, ...ev };
  }
  if (automa.reshuffles > automa0.reshuffles) {
    log('had used all its cards, so all 12 were shuffled again.');
  }

  return finalizeOrAdvanceTurn(next);
}
