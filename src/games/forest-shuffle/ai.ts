import { FOREST_CARD_MAP } from './data';
import { HAND_LIMIT, canAttachToSlot, cardMatchesSymbol, getHalfDef } from './engine';
import type { CardSlot, ForestAction, ForestShuffleState, TreeSymbol } from './types';

function pickPayments(hand: string[], excludeIdx: number, cost: number, preferSymbol: TreeSymbol, sharp: boolean): number[] | null {
  if (cost === 0) return [];
  const avail = hand
    .map((id, i) => ({ id, i, match: cardMatchesSymbol(FOREST_CARD_MAP[id], preferSymbol) }))
    .filter((x) => x.i !== excludeIdx);
  if (avail.length < cost) return null;
  if (sharp) {
    avail.sort((a, b) => Number(b.match) - Number(a.match));
  }
  return avail.slice(0, cost).map((x) => x.i);
}

export function chooseForestAiAction(state: ForestShuffleState): ForestAction {
  const player = state.players[state.activePlayerIndex];
  const sharp = player.aiDifficulty === 'sharp';

  const molePending = state.pending[0]?.kind === 'mole-play';

  // Pending effects first (always safe, never stalls)
  if (state.pending.length > 0 && !molePending) {
    const cur = state.pending[0];
    if (cur.kind === 'tuck-hand-to-cave') {
      if (player.hand.length > 0 && sharp) {
        return { type: 'resolve-tuck-cave', handIndex: 0 };
      }
      return { type: 'skip-pending' };
    }
    if (cur.kind === 'take-clearing-to-hand' || cur.kind === 'take-clearing-to-cave') {
      if (state.clearing.length > 0) {
        return { type: 'resolve-take-clearing', clearingIndex: 0 };
      }
      return { type: 'skip-pending' };
    }
    if (cur.kind === 'free-play') {
      for (let hi = 0; hi < player.hand.length; hi++) {
        const def = FOREST_CARD_MAP[player.hand[hi]];
        if (!def) continue;
        if (def.kind === 'tree' || def.kind === 'shrub') {
          if (!cur.filterTag || def.tags?.includes(cur.filterTag)) {
            return { type: 'resolve-free-play', handIndex: hi };
          }
        } else {
          const sides: CardSlot[] = def.kind === 'topBottom' ? ['top', 'bottom'] : ['left', 'right'];
          for (const side of sides) {
            const half = getHalfDef(def, side);
            if (!half) continue;
            if (cur.filterTag && !half.tags.includes(cur.filterTag)) continue;
            const tree = player.forest.find((t) => canAttachToSlot(t, side, half));
            if (tree) return { type: 'resolve-free-play', handIndex: hi, targetTreeUid: tree.uid, side };
          }
        }
      }
      return { type: 'skip-pending' };
    }
    return { type: 'skip-pending' };
  }

  // Finish drawing if already started drawing
  if (state.drawsThisTurn > 0) {
    if (state.drawsThisTurn >= 2 || player.hand.length >= HAND_LIMIT) {
      return { type: 'end-draw-turn' };
    }
    if (sharp && state.clearing.length > 0 && state.clearing.length <= 8) {
      return { type: 'draw-clearing', index: state.clearing.length - 1 };
    }
    return { type: 'draw-deck' };
  }

  // Early game: plant trees first!
  if (player.forest.length < 2) {
    for (let hi = 0; hi < player.hand.length; hi++) {
      const def = FOREST_CARD_MAP[player.hand[hi]];
      if (def && (def.kind === 'tree' || def.kind === 'shrub')) {
        const pay = pickPayments(player.hand, hi, def.cost ?? 0, def.symbol!, sharp);
        if (pay) return { type: 'play-tree', handIndex: hi, paymentIndices: pay };
      }
    }
    if (player.hand.length >= 2 && !molePending) {
      return { type: 'play-sapling', handIndex: 0 };
    }
  }

  // Score candidate plays
  let bestVal = sharp ? 1.0 : 0.4;
  let bestAction: ForestAction | null = null;

  for (let hi = 0; hi < player.hand.length; hi++) {
    const def = FOREST_CARD_MAP[player.hand[hi]];
    if (!def) continue;
    if (def.kind === 'tree' || def.kind === 'shrub') {
      const cost = def.cost ?? 0;
      const pay = pickPayments(player.hand, hi, cost, def.symbol!, sharp);
      if (!pay) continue;
      const bonus = cost > 0 && pay.every((pi) => cardMatchesSymbol(FOREST_CARD_MAP[player.hand[pi]], def.symbol!));
      const val = (def.kind === 'tree' ? 4.2 : 3.4) + (bonus ? 2.5 : 0) - cost * 1.1;
      if (val > bestVal) {
        bestVal = val;
        bestAction = { type: 'play-tree', handIndex: hi, paymentIndices: pay };
      }
    } else {
      const sides: CardSlot[] = def.kind === 'topBottom' ? ['top', 'bottom'] : ['left', 'right'];
      for (const side of sides) {
        const half = getHalfDef(def, side);
        if (!half) continue;
        const pay = pickPayments(player.hand, hi, half.cost, half.symbol, sharp);
        if (!pay) continue;
        const tree = player.forest.find((t) => canAttachToSlot(t, side, half));
        if (!tree) continue;
        const bonus = half.cost > 0 && pay.every((pi) => cardMatchesSymbol(FOREST_CARD_MAP[player.hand[pi]], half.symbol));
        const val = (half.cost === 0 ? 3.5 : 4.5) + (bonus ? 2.8 : 0) - half.cost * 1.2 + (half.bonus?.includes('Extra turn') && bonus ? 3 : 0);
        if (val > bestVal) {
          bestVal = val;
          bestAction = { type: 'play-dweller', handIndex: hi, side, targetTreeUid: tree.uid, paymentIndices: pay };
        }
      }
    }
  }

  // Mole: only paid plays or Done — never draw, sapling, or stall.
  if (molePending) {
    return bestAction ?? { type: 'skip-pending' };
  }

  // Draw if hand is low
  if (player.hand.length <= 3 && (!sharp || !bestAction || bestVal < 4.5)) {
    if (state.clearing.length > 0 && state.clearing.length < 9 && !sharp) {
      return { type: 'draw-clearing', index: 0 };
    }
    return { type: 'draw-deck' };
  }

  if (bestAction) return bestAction;
  if (player.hand.length < HAND_LIMIT) return { type: 'draw-deck' };
  return { type: 'play-sapling', handIndex: 0 };
}
