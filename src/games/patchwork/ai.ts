import {
  BONUS_7X7_POINTS,
  BUTTON_INCOME_SPACES,
  GRID_SIZE,
  PATCH_BY_ID,
  TRACK_LAST_SPACE,
} from './data';
import {
  applyAction,
  canPlaceCells,
  cloneGrid,
  findSevenBySevenAnchor,
  getAdvancePreview,
  getBuyPatchPreview,
  getOpponentId,
  getUniqueOrientations,
} from './engine';
import type { PatchworkAction, PatchworkState, PlayerId } from './types';

const DIRS: readonly (readonly [number, number])[] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

function countFilledNeighbors(
  grid: ReadonlyArray<ReadonlyArray<string | null>>,
  r: number,
  c: number
): number {
  let count = 0;
  for (const [dr, dc] of DIRS) {
    const nr = r + dr;
    const nc = c + dc;
    if (nr < 0 || nr >= GRID_SIZE || nc < 0 || nc >= GRID_SIZE) {
      count++;
    } else if (grid[nr][nc] !== null) {
      count++;
    }
  }
  return count;
}

function maxFilledInAny7x7(
  grid: ReadonlyArray<ReadonlyArray<string | null>>
): number {
  let best = 0;
  for (let sr = 0; sr <= GRID_SIZE - 7; sr++) {
    for (let sc = 0; sc <= GRID_SIZE - 7; sc++) {
      let filled = 0;
      for (let r = sr; r < sr + 7; r++) {
        for (let c = sc; c < sc + 7; c++) {
          if (grid[r][c] !== null) filled++;
        }
      }
      if (filled > best) best = filled;
    }
  }
  return best;
}

function countIsolatedHoles(
  grid: ReadonlyArray<ReadonlyArray<string | null>>
): { singleHoles: number; deadEnds: number } {
  let singleHoles = 0;
  let deadEnds = 0;
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (grid[r][c] !== null) continue;
      const n = countFilledNeighbors(grid, r, c);
      if (n === 4) singleHoles++;
      else if (n === 3) deadEnds++;
    }
  }
  return { singleHoles, deadEnds };
}

function chooseLeatherPlacement(
  state: PatchworkState,
  playerId: PlayerId
): PatchworkAction {
  const player = state.players[playerId];
  const grid = player.grid;
  const sevenAvailable = state.sevenBySevenClaimedBy === null;
  const base7x7 = sevenAvailable ? maxFilledInAny7x7(grid) : 0;

  let bestScore = -Infinity;
  let bestRow = -1;
  let bestCol = -1;

  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (grid[r][c] !== null) continue;

      let score = 0;
      const neighbors = countFilledNeighbors(grid, r, c);
      if (neighbors === 4) score += 48; // Perfect 1x1 hole plug!
      else if (neighbors === 3) score += 20;
      else if (neighbors === 2) score += 9;
      else if (neighbors === 1) score += 3;

      if (sevenAvailable) {
        const testGrid = cloneGrid(grid);
        testGrid[r][c] = 'sim';
        if (findSevenBySevenAnchor(testGrid)) {
          score += 500;
        } else {
          const new7x7 = maxFilledInAny7x7(testGrid);
          if (new7x7 > base7x7) score += 8;
        }
      }

      // Slight preference toward top-left corners for deterministic tie-breaking
      score += (GRID_SIZE - r) * 0.05 + (GRID_SIZE - c) * 0.02;

      if (score > bestScore) {
        bestScore = score;
        bestRow = r;
        bestCol = c;
      }
    }
  }

  return {
    type: 'PLACE_LEATHER',
    playerId,
    row: bestRow >= 0 ? bestRow : 0,
    col: bestCol >= 0 ? bestCol : 0,
  };
}

interface ScoredCandidate {
  action: PatchworkAction;
  score: number;
}

/**
 * Deterministic tactical AI for Patchwork.
 * Evaluates button-income ROI, spatial compactness, 1x1 hole avoidance,
 * 7x7 Special Bonus Tile progress, leather-patch races, and double-turn tempo.
 */
export function chooseAiAction(state: PatchworkState): PatchworkAction | null {
  if (state.phase !== 'playing') return null;

  // 1. Exhaustive PendingPrompt handling
  if (state.pendingPrompt) {
    switch (state.pendingPrompt.kind) {
      case 'place-leather':
        return chooseLeatherPlacement(state, state.pendingPrompt.playerId);
    }
  }

  // The official Automa plays by its card deck, resolved entirely inside the engine.
  if (state.automa && state.automa.playerId === state.activePlayerId) {
    return { type: 'AUTOMA_TURN', playerId: state.activePlayerId };
  }

  const playerId = state.activePlayerId;
  const player = state.players[playerId];
  const opp = state.players[getOpponentId(playerId)];
  const isMaster = player.aiDifficulty === 'master';

  const remainingIncomeTriggers = BUTTON_INCOME_SPACES.filter(
    (s) => s > player.timePos
  ).length;
  const spacesLeft = Math.max(1, TRACK_LAST_SPACE - player.timePos);
  // Time is more precious in the early/mid game than on the final stretch
  const timeStepCost = spacesLeft > 24 ? 1.55 : spacesLeft > 10 ? 1.25 : 0.9;

  const candidates: ScoredCandidate[] = [];

  // 2. Evaluate ADVANCE action
  const adv = getAdvancePreview(state, playerId);
  if (adv.steps > 0) {
    let advScore =
      adv.advanceButtons +
      adv.incomeButtons * 0.35 + // income triggers will be crossed eventually anyway, slight tempo bonus
      adv.leatherSpaces.length * 6.8 -
      adv.steps * (timeStepCost * 0.85);

    // If broke or low on buttons early, advancing is quite valuable
    if (player.buttons <= 2 && spacesLeft > 12) {
      advScore += 2.2;
    }
    // Avoid rushing across the finish line if we could buy points instead
    if (adv.reachesFinish && player.buttons >= 4) {
      advScore -= 2.5;
    }

    candidates.push({
      action: { type: 'ADVANCE', playerId },
      score: advScore,
    });
  }

  // 3. Evaluate BUY_PATCH across the next 3 clockwise patches & all legal placements
  const baseHoles = countIsolatedHoles(player.grid);
  const sevenAvailable = state.sevenBySevenClaimedBy === null;
  const base7x7 = sevenAvailable ? maxFilledInAny7x7(player.grid) : 0;

  const marketCount = Math.min(3, state.circle.length);
  for (let idx = 0; idx < marketCount; idx++) {
    const circleIndex = idx as 0 | 1 | 2;
    const avail = getBuyPatchPreview(state, playerId, circleIndex);
    if (!avail || !avail.isLegal) continue;

    const patch = avail.patch;
    const area = patch.cells.length;

    // Economic value: each filled square saves -2 penalty + projected button income - costs
    const projectedIncomeReturn = patch.buttonIncome * remainingIncomeTriggers;
    let baseEcon =
      area * 2.05 +
      projectedIncomeReturn * 1.05 -
      patch.buttonCost -
      avail.preview.steps * timeStepCost +
      avail.preview.leatherSpaces.length * 6.8;

    // Double-turn tempo advantage (landing behind or on top of opponent!)
    if (avail.preview.nextTurnIsMine) {
      baseEcon += isMaster ? 2.4 : 1.1;
    }

    // Master AI checks whether claiming a leather patch denies an imminent opponent claim
    if (
      isMaster &&
      avail.preview.leatherSpaces.length > 0 &&
      opp.timePos >= avail.preview.leatherSpaces[0] - 5
    ) {
      baseEcon += 2.0;
    }

    // Find the best spatial placement for this patch on the 9x9 quilt
    const orientations = getUniqueOrientations(patch);
    let bestPlacementScore = -Infinity;
    let bestPlacement: {
      rotation: 0 | 1 | 2 | 3;
      flipped: boolean;
      row: number;
      col: number;
    } | null = null;

    for (const orient of orientations) {
      const maxR = GRID_SIZE - orient.height;
      const maxC = GRID_SIZE - orient.width;

      for (let r = 0; r <= maxR; r++) {
        for (let c = 0; c <= maxC; c++) {
          if (!canPlaceCells(player.grid, orient.cells, r, c)) continue;

          // Score spatial fit
          let spatial = 0;
          let contactEdges = 0;
          const testGrid = cloneGrid(player.grid);

          for (const [dr, dc] of orient.cells) {
            testGrid[r + dr][c + dc] = 'sim';
          }

          // Edge contact with existing patches & quilt borders (compactness)
          for (const [dr, dc] of orient.cells) {
            const cr = r + dr;
            const cc = c + dc;
            for (const [nrOff, ncOff] of DIRS) {
              const nr = cr + nrOff;
              const nc = cc + ncOff;
              if (nr < 0 || nr >= GRID_SIZE || nc < 0 || nc >= GRID_SIZE) {
                contactEdges += 1.0;
              } else if (player.grid[nr][nc] !== null) {
                contactEdges += 1.2;
              }
            }
          }
          spatial += contactEdges * (isMaster ? 0.85 : 0.45);

          // Penalize creating new trapped 1x1 holes or narrow dead ends
          const afterHoles = countIsolatedHoles(testGrid);
          const newSingleHoles = Math.max(0, afterHoles.singleHoles - baseHoles.singleHoles);
          const newDeadEnds = Math.max(0, afterHoles.deadEnds - baseHoles.deadEnds);
          spatial -= newSingleHoles * (isMaster ? 4.4 : 2.0);
          spatial -= newDeadEnds * (isMaster ? 1.3 : 0.5);

          // Reward completing or progressing toward the +7 7x7 Special Bonus Tile
          if (sevenAvailable) {
            if (findSevenBySevenAnchor(testGrid)) {
              spatial += BONUS_7X7_POINTS + 3.0;
            } else if (isMaster) {
              const new7x7 = maxFilledInAny7x7(testGrid);
              spatial += Math.max(0, new7x7 - base7x7) * 0.45;
            }
          }

          // Gentle corner anchor tie-breaker so early quilt starts cleanly from top-left
          spatial += (GRID_SIZE - r) * 0.06 + (GRID_SIZE - c) * 0.04;

          if (spatial > bestPlacementScore) {
            bestPlacementScore = spatial;
            bestPlacement = {
              rotation: orient.rotation,
              flipped: orient.flipped,
              row: r,
              col: c,
            };
          }
        }
      }
    }

    if (bestPlacement) {
      // Master AI also applies a subtle lookahead check: avoid leaving opponent a super juicy next patch if tight
      let denialAdjust = 0;
      if (isMaster && !avail.preview.nextTurnIsMine) {
        const nextCircle = [
          ...state.circle.slice(circleIndex + 1),
          ...state.circle.slice(0, circleIndex),
        ];
        const oppNextTop = nextCircle.slice(0, 3);
        let maxOppThreat = 0;
        for (const nextId of oppNextTop) {
          const np = PATCH_BY_ID[nextId];
          if (!np || opp.buttons < np.buttonCost) continue;
          const oppTriggers = BUTTON_INCOME_SPACES.filter(
            (s) => s > opp.timePos
          ).length;
          const threat =
            np.cells.length * 2 +
            np.buttonIncome * oppTriggers -
            np.buttonCost -
            np.timeCost * 1.3;
          if (threat > maxOppThreat) maxOppThreat = threat;
        }
        denialAdjust -= Math.max(0, maxOppThreat - 6) * 0.18;
      }

      candidates.push({
        action: {
          type: 'BUY_PATCH',
          playerId,
          circleIndex,
          rotation: bestPlacement.rotation,
          flipped: bestPlacement.flipped,
          row: bestPlacement.row,
          col: bestPlacement.col,
        },
        score: baseEcon + bestPlacementScore * 0.42 + denialAdjust,
      });
    }
  }

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => b.score - a.score);

  if (!isMaster && candidates.length >= 2) {
    // Casual AI deterministically picks 2nd best on alternating turns if reasonably close
    const pickSecond =
      (state.seed + state.turn * 7) % 3 === 0 &&
      candidates[0].score - candidates[1].score < 4.5;
    if (pickSecond) return candidates[1].action;
  }

  return candidates[0].action;
}

/**
 * One step of the computer player who has to do something now. If it cannot make up its mind,
 * it does something simple, so that the match goes on.
 */
export function playComputerStep(state: PatchworkState): PatchworkState {
  const playerId = state.pendingPrompt?.playerId ?? state.activePlayerId;
  if (state.phase !== 'playing' || !state.players[playerId].ai) return state;
  try {
    const action = chooseAiAction(state);
    const next = action ? applyAction(state, action) : state;
    if (next !== state) return next;
  } catch {
    // Something simple, then.
  }
  if (!state.pendingPrompt) return applyAction(state, { type: 'ADVANCE', playerId });
  const { grid } = state.players[playerId];
  const row = grid.findIndex((cells) => cells.includes(null));
  return applyAction(state, { type: 'PLACE_LEATHER', playerId, row, col: grid[row].indexOf(null) });
}
