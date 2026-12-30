import { ALL_HABITATS } from './assets';
import { HABITAT_TILES, HEX_DIRS } from './data';
import {
  applyCascadiaAction,
  coordKey,
  getLegalTileCoords,
  getLegalTokenCoords,
  getMarketOverpopulation,
  largestHabitatCorridor,
  rotateEdges,
  scoreAnimal,
  withAnimal,
  withTile,
} from './engine';
import type { CascadiaAction, CascadiaState, PlacedTile } from './types';

function edgeMatchCount(board: Record<string, PlacedTile>, q: number, r: number, edges: string[]): number {
  let matches = 0;
  for (let d = 0; d < 6; d++) {
    const nb = board[coordKey(q + HEX_DIRS[d].q, r + HEX_DIRS[d].r)];
    if (nb && nb.edges[(d + 3) % 6] === edges[d]) matches += 1;
  }
  return matches;
}

export function chooseCascadiaAiAction(state: CascadiaState): CascadiaAction {
  const player = state.players[state.activePlayerIndex];
  const sharp = player.aiDifficulty === 'sharp';

  if (state.turnStep === 'draft') {
    const over = getMarketOverpopulation(state.market);
    if (sharp && over && over.count === 3 && !state.usedOptionalWipeThisTurn) {
      // Wipe 3-of-a-kind if player has few legal slots for that animal
      const legalForAnimal = getLegalTokenCoords(player.board, over.animal).length;
      if (legalForAnimal === 0) {
        return { type: 'wipe-overpopulation' };
      }
    }

    const legalSpots = getLegalTileCoords(player.board);
    let bestValue = -Infinity;
    let bestMove: { tileSlot: number; tokenSlot: number } | null = null;

    // Evaluate coupled pairs (and decoupled if sharp & has nature token)
    const pairs: { tileSlot: number; tokenSlot: number; decoupled: boolean }[] = [];
    for (let i = 0; i < 4; i++) {
      if (state.market[i].tileDefId !== null && state.market[i].token !== null) {
        pairs.push({ tileSlot: i, tokenSlot: i, decoupled: false });
      }
    }
    if (sharp && (state.natureDecoupleActive || player.natureTokens > 0)) {
      for (let ti = 0; ti < 4; ti++) {
        for (let ki = 0; ki < 4; ki++) {
          if (ti !== ki && state.market[ti].tileDefId !== null && state.market[ki].token !== null) {
            pairs.push({ tileSlot: ti, tokenSlot: ki, decoupled: true });
          }
        }
      }
    }

    for (const pair of pairs) {
      const def = HABITAT_TILES[state.market[pair.tileSlot].tileDefId!];
      const tok = state.market[pair.tokenSlot].token!;
      let bestPairGain = -10;
      // Fast draft scoring: check best edge match & wildlife fit without rebuilding full corridor graph 1000x
      const sampleSpots = sharp ? legalSpots : legalSpots.slice(0, Math.min(8, legalSpots.length));
      let bestEdges = 0;
      for (const spot of sampleSpots) {
        const rots = def.keystone ? [0] : [0, 1, 2, 3, 4, 5];
        for (const rot of rots) {
          const ms = edgeMatchCount(player.board, spot.q, spot.r, rotateEdges(def.edges, rot));
          if (ms > bestEdges) bestEdges = ms;
        }
      }
      bestPairGain = bestEdges * 1.1;
      const canPlaceOnNew = def.animals.includes(tok);
      const existingTokSpots = getLegalTokenCoords(player.board, tok);
      if (canPlaceOnNew) {
        bestPairGain += def.keystone ? 3.2 : 1.5;
      }
      if (sharp) {
        const baseAnimal = scoreAnimal(player.board, tok, state.scoringConfig.cards[tok]);
        let bestAnimalDelta = canPlaceOnNew ? 1.5 : 0;
        for (const spot of existingTokSpots.slice(0, 8)) {
          const key = coordKey(spot.q, spot.r);
          const tile = player.board[key];
          const tmp = withAnimal(player.board, key, tok);
          const delta = scoreAnimal(tmp, tok, state.scoringConfig.cards[tok]) - baseAnimal + (tile.keystone ? 1.3 : 0);
          if (delta > bestAnimalDelta) bestAnimalDelta = delta;
        }
        bestPairGain += bestAnimalDelta;
      } else {
        bestPairGain += existingTokSpots.length > 0 ? 1.2 : 0;
      }
      // Cost of decoupling is 1 Nature Token (1 VP + flexibility)
      const val = bestPairGain - (pair.decoupled && !state.natureDecoupleActive ? 1.6 : 0);
      if (val > bestValue) {
        bestValue = val;
        bestMove = { tileSlot: pair.tileSlot, tokenSlot: pair.tokenSlot };
      }
    }

    if (!bestMove) {
      // Fallback: first non-empty pair
      const idx = state.market.findIndex((m) => m.tileDefId !== null && m.token !== null);
      return { type: 'draft-pair', tileSlot: Math.max(0, idx), tokenSlot: Math.max(0, idx) };
    }
    if (bestMove.tileSlot !== bestMove.tokenSlot && !state.natureDecoupleActive) {
      return { type: 'use-nature-decouple' };
    }
    return { type: 'draft-pair', tileSlot: bestMove.tileSlot, tokenSlot: bestMove.tokenSlot };
  }

  if (state.turnStep === 'place-tile' && state.draftedTileDefId !== null) {
    const def = HABITAT_TILES[state.draftedTileDefId];
    const legal = getLegalTileCoords(player.board);
    let bestScore = -Infinity;
    let best: { q: number; r: number; rotation: number } = { q: legal[0].q, r: legal[0].r, rotation: 0 };

    // Fast pre-rank candidates by edge matches, then score top 12 precisely with corridor expansion!
    const cands: { q: number; r: number; rotation: number; edges: ReturnType<typeof rotateEdges>; matches: number }[] = [];
    for (const spot of legal) {
      const rots = def.keystone ? [0] : [0, 1, 2, 3, 4, 5];
      for (const rot of rots) {
        const edges = rotateEdges(def.edges, rot);
        cands.push({ q: spot.q, r: spot.r, rotation: rot, edges, matches: edgeMatchCount(player.board, spot.q, spot.r, edges) });
      }
    }
    if (!sharp) {
      for (const c of cands) {
        const val = c.matches * 2 + (def.animals.includes(state.draftedToken!) ? 1.5 : 0);
        if (val > bestScore) { bestScore = val; best = { q: c.q, r: c.r, rotation: c.rotation }; }
      }
      return { type: 'place-tile', q: best.q, r: best.r, rotation: best.rotation };
    }
    cands.sort((a, b) => b.matches - a.matches);
    const baseCorridor = ALL_HABITATS.reduce((s, h) => s + largestHabitatCorridor(player.board, h), 0);
    for (const c of cands.slice(0, 14)) {
      const tempBoard = withTile(player.board, def, c.q, c.r, c.rotation);
      const corGain = ALL_HABITATS.reduce((s, h) => s + largestHabitatCorridor(tempBoard, h), 0) - baseCorridor;
      const val = corGain * 1.1 + c.matches * 0.6 + (def.animals.includes(state.draftedToken!) && def.keystone ? 0.5 : 0);
      if (val > bestScore) { bestScore = val; best = { q: c.q, r: c.r, rotation: c.rotation }; }
    }
    return { type: 'place-tile', q: best.q, r: best.r, rotation: best.rotation };
  }

  if (state.turnStep === 'place-token' && state.draftedToken) {
    const legal = getLegalTokenCoords(player.board, state.draftedToken);
    if (legal.length === 0) return { type: 'discard-token' };
    const tok = state.draftedToken;
    const baseAnimal = sharp ? scoreAnimal(player.board, tok, state.scoringConfig.cards[tok]) : 0;
    const baseFox = sharp && tok !== 'fox' ? scoreAnimal(player.board, 'fox', state.scoringConfig.cards.fox) : 0;
    let bestScore = -Infinity;
    let best = legal[0];
    for (const spot of legal) {
      const key = coordKey(spot.q, spot.r);
      const tile = player.board[key];
      let gain = tile.keystone ? 1.25 : 0;
      if (sharp) {
        const tempBoard = withAnimal(player.board, key, tok);
        gain += scoreAnimal(tempBoard, tok, state.scoringConfig.cards[tok]) - baseAnimal;
        if (tok !== 'fox') {
          gain += scoreAnimal(tempBoard, 'fox', state.scoringConfig.cards.fox) - baseFox;
        }
      }
      if (gain > bestScore) { bestScore = gain; best = spot; }
    }
    return { type: 'place-token', q: best.q, r: best.r };
  }

  return { type: 'discard-token' };
}

/** Always allowed, but not clever. */
function simplestAction(state: CascadiaState): CascadiaAction {
  if (state.turnStep === 'draft') {
    const slot = state.market.findIndex((m) => m.tileDefId !== null && m.token !== null);
    return { type: 'draft-pair', tileSlot: slot, tokenSlot: slot };
  }
  if (state.turnStep === 'place-token') return { type: 'discard-token' };
  return { type: 'place-tile', ...getLegalTileCoords(state.players[state.activePlayerIndex].board)[0], rotation: 0 };
}

/** The next step of a computer player. Should the engine refuse the step it likes best, it takes a simple one, and nobody has to wait. */
export function playComputerStep(state: CascadiaState): CascadiaState {
  try {
    return applyCascadiaAction(state, chooseCascadiaAiAction(state));
  } catch {
    return applyCascadiaAction(state, simplestAction(state));
  }
}
