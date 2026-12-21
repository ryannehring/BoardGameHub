import { createSeededRng, shuffleArray } from '../../hub/random';
import { CAVE_DEFS, FOREST_CARDS, FOREST_CARD_MAP, WINTER_IMAGES } from './data';
import type {
  AttachedCard,
  CardSlot,
  DwellerTag,
  ForestAction,
  ForestCardDef,
  ForestPlayer,
  ForestScoreBreakdown,
  ForestSeatConfig,
  ForestShuffleState,
  HalfDef,
  PlantedTree,
  TreeSymbol,
} from './types';

export const HAND_LIMIT = 10;
export const CLEARING_FLUSH_LIMIT = 10;

const BASE_TREE_SPECIES = new Set<string>([
  'Beech',
  'Birch',
  'Douglas Fir',
  'Horse Chestnut',
  'Linden',
  'Oak',
  'Silver Fir',
  'Sycamore',
]);

const BATS = new Set<string>([
  'Barbastelle Bat',
  "Bechstein's Bat",
  'Brown Long-Eared Bat',
  'Common Pipistrelle',
  'Greater Horseshoe Bat',
  "Savi's Pipistrelle",
]);

const BUTTERFLIES = new Set<string>([
  'Large Tortoiseshell',
  'Camberwell Beauty',
  'Purple Emperor',
  'Silver-Washed Fritillary',
  'Peacock Butterfly',
  'Phoebus Apollo',
  'Map Butterfly',
]);

const FIREFLY_SCORES = [0, 0, 10, 15, 20];
const BUTTERFLY_SCORES = [0, 0, 3, 6, 12, 20, 35, 55, 80];
const SALAMANDER_SCORES = [0, 5, 15, 25];
const DIGITALIS_SCORES = [0, 1, 3, 6, 10, 15];

export function getHalfDef(def: ForestCardDef, side: CardSlot): HalfDef | null {
  if (side === 'top') return def.top ?? null;
  if (side === 'bottom') return def.bottom ?? null;
  if (side === 'left') return def.left ?? null;
  return def.right ?? null;
}

export function cardMatchesSymbol(def: ForestCardDef, target: TreeSymbol): boolean {
  if (def.symbol && def.symbol === target) return true;
  if (def.top?.symbol === target || def.bottom?.symbol === target) return true;
  if (def.left?.symbol === target || def.right?.symbol === target) return true;
  return false;
}

export function cardMatchesTag(def: ForestCardDef, tag: DwellerTag): boolean {
  if (def.tags?.includes(tag)) return true;
  if (def.top?.tags.includes(tag) || def.bottom?.tags.includes(tag)) return true;
  if (def.left?.tags.includes(tag) || def.right?.tags.includes(tag)) return true;
  return false;
}

export function canAttachToSlot(tree: PlantedTree, side: CardSlot, half: HalfDef): boolean {
  const existing = tree[side];
  if (existing.length === 0) return true;
  if (
    (side === 'left' || side === 'right') &&
    (half.name === 'European Hare' || half.name === 'Mountain Hare') &&
    existing.every((c) => c.name === 'European Hare' || c.name === 'Mountain Hare')
  ) {
    return true;
  }
  if (
    side === 'bottom' &&
    half.name === 'Common Toad' &&
    existing.length < 2 &&
    existing.every((c) => c.name === 'Common Toad')
  ) {
    return true;
  }
  if (
    side === 'top' &&
    half.tags.includes('Butterfly') &&
    tree.top.some((c) => c.name === 'Stinging Nettle')
  ) {
    return true;
  }
  if (
    side === 'top' &&
    half.tags.includes('Butterfly') &&
    tree.bottom.some((c) => c.name === 'Stinging Nettle')
  ) {
    return true;
  }
  return false;
}

export function getCaveDef(caveId: string) {
  return CAVE_DEFS.find((c) => c.id === caveId) ?? CAVE_DEFS[0];
}

function pushLog(state: ForestShuffleState, playerId: string, playerName: string, text: string): void {
  state.log.push({ id: state.nextLogId++, turn: state.turn, playerId, playerName, text });
}

function drawOneFromDeck(state: ForestShuffleState, player: ForestPlayer): boolean {
  let guard = 0;
  while (state.deck.length > 0 && guard++ < 10) {
    const top = state.deck.pop()!;
    if (top.startsWith('WINTER:')) {
      const idx = Number(top.split(':')[1]) || 0;
      state.winterCount += 1;
      const img = WINTER_IMAGES[idx % WINTER_IMAGES.length];
      state.lastEvent = {
        id: state.nextEventId++,
        kind: 'winter',
        title: `Winter Card ${state.winterCount} of 3!`,
        summary:
          state.winterCount >= 3
            ? 'The third Winter card has arrived — the game ends immediately!'
            : 'Winter creeps closer. Draw continues from the deck.',
        image: img,
      };
      pushLog(
        state,
        'system',
        'Winter',
        state.winterCount >= 3
          ? 'Third Winter card revealed — game ends immediately!'
          : `Winter card #${state.winterCount} revealed!`
      );
      if (state.winterCount >= 3) {
        finishGame(state);
        return false;
      }
      continue;
    }
    if (player.hand.length < HAND_LIMIT) {
      player.hand.push(top);
    } else {
      state.clearing.push(top);
    }
    return true;
  }
  if (state.deck.length === 0 && state.phase === 'playing') {
    finishGame(state);
  }
  return false;
}

function finishGame(state: ForestShuffleState): void {
  state.phase = 'finished';
  state.pending = [];
  const scores = scoreForestShuffle(state);
  state.scores = scores;
  const max = Math.max(...scores.map((s) => s.total));
  state.winners = scores.filter((s) => s.total === max).map((s) => s.playerId);
  const winNames = state.winners
    .map((id) => state.players.find((p) => p.id === id)?.name ?? id)
    .join(' & ');
  state.lastEvent = {
    id: state.nextEventId++,
    kind: 'game-over',
    title: 'Winter Has Arrived!',
    summary: `${winNames} won with ${max} points!`,
    image: WINTER_IMAGES[2],
  };
  pushLog(state, 'system', 'End', `Final scoring complete — ${winNames} win${state.winners.length === 1 ? 's' : ''} with ${max} pts!`);
}

function triggerPassives(
  state: ForestShuffleState,
  player: ForestPlayer,
  playedTags: DwellerTag[],
  playedKind: 'tree' | 'shrub' | 'dweller',
  playedSide?: CardSlot
): void {
  let draws = 0;
  for (const tree of player.forest) {
    if (tree.name === 'Elderberry' && playedTags.includes('Woodland')) draws += 1;
    if (tree.name === 'Common Hazel' && playedTags.includes('Bat')) draws += 1;
    if (tree.name === 'Blackthorn' && playedTags.includes('Butterfly')) draws += 1;
    for (const c of [...tree.top, ...tree.bottom, ...tree.left, ...tree.right]) {
      if (c.name === 'Chanterelle' && playedKind === 'tree') draws += 1;
      if (c.name === 'Fly Agaric' && playedTags.includes('Paw')) draws += 1;
      if (c.name === 'Penny Bun' && playedSide === 'top') draws += 1;
      if (c.name === 'Parasol Mushroom' && playedSide === 'bottom') draws += 1;
      if (c.name === 'Black Trumpet' && playedTags.includes('Alps')) draws += 1;
    }
  }
  for (let i = 0; i < draws; i++) {
    if (state.phase !== 'playing') break;
    if (player.hand.length >= HAND_LIMIT) break;
    drawOneFromDeck(state, player);
  }
  if (draws > 0) {
    pushLog(state, player.id, player.name, `drew ${draws} card${draws === 1 ? '' : 's'} from passive triggers.`);
  }
}

function tuckCardToCave(state: ForestShuffleState, player: ForestPlayer, defId: string): void {
  player.caveCards.push(defId);
  if (player.caveId === 'supply' && state.phase === 'playing' && player.hand.length < HAND_LIMIT) {
    drawOneFromDeck(state, player);
    pushLog(state, player.id, player.name, 'drew 1 card from Supply Cave.');
  }
}

function applySpeciesEffect(
  state: ForestShuffleState,
  player: ForestPlayer,
  name: string,
  bonusEarned: boolean,
  effectText?: string | null,
  bonusText?: string | null
): void {
  const triggerText = (txt?: string | null) => {
    if (!txt) return;
    if (name === 'Birch' || name === 'Beech' || name === 'Douglas Fir' || name === 'Great Spotted Woodpecker' || name === 'Tawny Owl' || name === 'Pond Turtle' || name === 'Tree Ferns' || name === 'Beech Marten' || name === 'Roe Deer' || name === 'Common Raven' || name === 'Edelweiss') {
      if (txt === 'Draw 1 card.') drawOneFromDeck(state, player);
      else if (txt === 'Draw 2 cards.') { drawOneFromDeck(state, player); drawOneFromDeck(state, player); }
    }
    if (txt.includes('Extra turn')) {
      state.extraTurns += 1;
    }
    if (txt === 'Draw 1 card & extra turn.') {
      drawOneFromDeck(state, player);
      state.extraTurns += 1;
    }
    if (txt === 'Draw 1 card.' && !['Birch', 'Beech', 'Douglas Fir', 'Great Spotted Woodpecker', 'Tawny Owl', 'Pond Turtle', 'Tree Ferns', 'Beech Marten', 'Roe Deer', 'Common Raven', 'Edelweiss'].includes(name)) {
      drawOneFromDeck(state, player);
    }
    if (txt === 'Draw 2 cards.' && !['Tawny Owl'].includes(name)) {
      drawOneFromDeck(state, player);
      drawOneFromDeck(state, player);
    }
    if (txt === 'Draw 1 card per European Hare.') {
      const hares = countDweller(player, 'European Hare') + countDweller(player, 'Mountain Hare');
      for (let i = 0; i < hares && state.phase === 'playing' && player.hand.length < HAND_LIMIT; i++) {
        drawOneFromDeck(state, player);
      }
    }
    if (txt === 'Draw 1 card per Deer.') {
      const deer = countTag(player, 'Deer');
      for (let i = 0; i < deer && state.phase === 'playing' && player.hand.length < HAND_LIMIT; i++) {
        drawOneFromDeck(state, player);
      }
    }
    if (txt.startsWith('Play 1 card with Paw for free')) {
      state.pending.push({ kind: 'free-play', filterTag: 'Paw', remaining: 1, reason: `${name}: Play 1 card with Paw for free` });
    } else if (txt.startsWith('Play 1 card with Alps for free')) {
      state.pending.push({ kind: 'free-play', filterTag: 'Alps', remaining: 1, reason: `${name}: Play 1 card with Alps for free` });
    } else if (txt.startsWith('Play 1 card with Deer for free')) {
      state.pending.push({ kind: 'free-play', filterTag: 'Deer', remaining: 1, reason: `${name}: Play 1 card with Deer for free` });
    } else if (txt.startsWith('Play 1 card with Plant for free')) {
      state.pending.push({ kind: 'free-play', filterTag: 'Plant', remaining: 1, reason: `${name}: Play 1 card with Plant for free` });
    } else if (txt.startsWith('Play 1 card with Insect for free')) {
      state.pending.push({ kind: 'free-play', filterTag: 'Insect', remaining: 1, reason: `${name}: Play 1 card with Insect for free` });
    } else if (txt.startsWith('Play 1 card with Butterfly for free')) {
      state.pending.push({ kind: 'free-play', filterTag: 'Butterfly', remaining: 1, reason: `${name}: Play 1 card with Butterfly for free` });
    } else if (name === 'Gnat' && txt.includes('Bats for free')) {
      state.pending.push({ kind: 'free-play', filterTag: 'Bat', remaining: 10, reason: 'Gnat: Play any number of Bats for free' });
    } else if (name === 'Brown Bear') {
      const moved = [...state.clearing];
      state.clearing = [];
      for (const id of moved) tuckCardToCave(state, player, id);
      pushLog(state, player.id, player.name, `swept ${moved.length} card${moved.length === 1 ? '' : 's'} from the Clearing into their cave.`);
    } else if (name === 'Wild Boar (♀)') {
      const rm = [...state.clearing];
      state.clearing = [];
      state.removed.push(...rm);
      pushLog(state, player.id, player.name, `removed ${rm.length} card${rm.length === 1 ? '' : 's'} from the Clearing.`);
    } else if (name === 'Raccoon') {
      state.pending.push({ kind: 'tuck-hand-to-cave', remaining: 10, drawPerTuck: true, reason: 'Raccoon: Tuck hand cards into cave & draw replacements' });
    } else if (name === 'Bearded Vulture') {
      if (state.clearing.length > 0) {
        state.pending.push({ kind: 'take-clearing-to-cave', remaining: Math.min(2, state.clearing.length), reason: 'Bearded Vulture: Tuck up to 2 cards from Clearing into your cave' });
      }
    } else if (name === 'Eurasian Magpie') {
      if (state.clearing.length > 0) {
        state.pending.push({ kind: 'take-clearing-to-hand', filter: 'any', remaining: 1, reason: 'Eurasian Magpie: Take 1 card from Clearing into hand' });
        state.pending.push({ kind: 'take-clearing-to-cave', remaining: 2, reason: 'Eurasian Magpie: Tuck 2 cards from Clearing into your cave' });
      }
    } else if (name === 'European Wildcat') {
      if (state.clearing.length > 0) {
        state.pending.push({ kind: 'take-clearing-to-hand', filter: 'any', remaining: 1, reason: 'European Wildcat: Take 1 card from Clearing into hand' });
      }
    } else if (name === 'Crane Fly') {
      const bats: string[] = [];
      const stay: string[] = [];
      for (const cid of state.clearing) {
        if (cardMatchesTag(FOREST_CARD_MAP[cid], 'Bat')) bats.push(cid);
        else stay.push(cid);
      }
      state.clearing = stay;
      for (const b of bats) {
        if (player.hand.length < HAND_LIMIT) player.hand.push(b);
        else state.clearing.push(b);
      }
      if (bats.length > 0) pushLog(state, player.id, player.name, `took ${bats.length} Bat card${bats.length === 1 ? '' : 's'} from the Clearing.`);
    } else if (name === 'Bee Swarm') {
      const take: string[] = [];
      const stay: string[] = [];
      for (const cid of state.clearing) {
        const d = FOREST_CARD_MAP[cid];
        if (cardMatchesTag(d, 'Tree') || cardMatchesTag(d, 'Plant') || cardMatchesTag(d, 'Shrub')) take.push(cid);
        else stay.push(cid);
      }
      state.clearing = stay;
      for (const id of take) tuckCardToCave(state, player, id);
      if (take.length > 0) pushLog(state, player.id, player.name, `tucked ${take.length} plant/tree/shrub card${take.length === 1 ? '' : 's'} into their cave.`);
    } else if (name === 'Water Vole') {
      state.pending.push({ kind: 'play-saplings', reason: 'Water Vole: Play any number of hand cards face-down as saplings' });
    } else if (name === 'Mole') {
      state.pending.push({ kind: 'mole-play', reason: 'Mole: Play any number of cards by paying their cost, then Done' });
    }
  };

  triggerText(effectText);
  if (bonusEarned) {
    triggerText(bonusText);
  }
}

function endPlayerTurn(state: ForestShuffleState): void {
  if (state.phase !== 'playing') return;
  // Clearing flush >= 10
  if (state.clearing.length >= CLEARING_FLUSH_LIMIT) {
    const flushed = state.clearing.length;
    state.removed.push(...state.clearing);
    state.clearing = [];
    state.lastEvent = {
      id: state.nextEventId++,
      kind: 'clearing-flush',
      title: 'Clearing Overflow!',
      summary: `${flushed} cards filled the Clearing and were cleared from the game.`,
    };
    pushLog(state, 'system', 'Clearing', `reached ${flushed} cards — all cards removed from the game!`);
  }
  state.drawsThisTurn = 0;
  if (state.extraTurns > 0) {
    state.extraTurns -= 1;
    const p = state.players[state.activePlayerIndex];
    pushLog(state, p.id, p.name, 'takes an extra turn!');
    return;
  }
  state.activePlayerIndex = (state.activePlayerIndex + 1) % state.players.length;
  state.turn += 1;
}

export function createForestShuffleGame(
  seats: ForestSeatConfig[],
  seed: number,
  expansions: ForestShuffleState['expansions'] = { alpine: false, woodland: false, collectorsCaves: false }
): ForestShuffleState {
  if (seats.length < 2 || seats.length > 5) {
    throw new Error('Forest Shuffle supports 2–5 players.');
  }
  const rng = createSeededRng(seed).next;
  let pool: string[] = [];
  for (const def of FOREST_CARDS) {
    if (def.expansion === 'alpine' && !expansions.alpine) continue;
    if (def.expansion === 'woodland' && !expansions.woodland) continue;
    for (let i = 0; i < def.count; i++) pool.push(def.id);
  }
  pool = shuffleArray(pool, rng);

  // Official removal rules by player count (base game uses 30 fewer cards in 2P, 20 in 3P, 10 in 4P)
  const removeCount = seats.length === 2 ? 30 : seats.length === 3 ? 20 : seats.length === 4 ? 10 : 0;
  const activePool = pool.slice(removeCount);

  // Deal 6 cards to each player
  const cavePool = expansions.collectorsCaves
    ? shuffleArray(CAVE_DEFS.filter((c) => c.kind !== 'standard').map((c) => c.id), rng)
    : [];

  let cursor = 0;
  const players: ForestPlayer[] = seats.map((s, idx) => {
    const hand = activePool.slice(cursor, cursor + 6);
    cursor += 6;
    return {
      id: s.id,
      name: s.name,
      color: s.color,
      isAi: s.isAi,
      aiDifficulty: s.aiDifficulty,
      caveId: expansions.collectorsCaves ? cavePool[idx % cavePool.length] : 'standard',
      caveCards: [],
      hand,
      forest: [],
    };
  });

  // Build 3-pile Winter deck: bottom third holds 2 shuffled Winter cards + 1 on top of bottom third
  const rest = shuffleArray(activePool.slice(cursor), rng);
  const third = Math.floor(rest.length / 3);
  const topPile = rest.slice(0, third * 2);
  const bottomPile = shuffleArray([...rest.slice(third * 2), 'WINTER:0', 'WINTER:1'], rng);
  // deck is popped from the end, so top of deck = end of array
  const deck = [...bottomPile, 'WINTER:2', ...topPile];

  const state: ForestShuffleState = {
    seed,
    nextUid: 1,
    nextLogId: 1,
    nextEventId: 1,
    expansions,
    players,
    activePlayerIndex: 0,
    turn: 1,
    deck,
    clearing: [],
    removed: [],
    winterCount: 0,
    winterImages: [...WINTER_IMAGES],
    drawsThisTurn: 0,
    extraTurns: 0,
    pending: [],
    phase: 'playing',
    scores: null,
    winners: [],
    log: [],
    lastEvent: null,
  };
  pushLog(
    state,
    'system',
    'Setup',
    `Dealt ${seats.length} forests (${deck.length} cards in deck, ${expansions.alpine ? 'Alpine ' : ''}${expansions.woodland ? 'Woodland Edge ' : ''}${expansions.collectorsCaves ? "Collector's Caves" : 'Standard Caves'}).`
  );
  return state;
}

export function isPaymentBonusEarned(
  paymentIds: string[],
  targetSymbol: TreeSymbol,
  cost: number
): boolean {
  if (cost <= 0 || paymentIds.length < cost) return false;
  return paymentIds.every((id) => cardMatchesSymbol(FOREST_CARD_MAP[id], targetSymbol));
}

function removeHandIndices(hand: string[], indices: number[]): string[] {
  const sorted = [...indices].sort((a, b) => b - a);
  const removed: string[] = [];
  for (const idx of sorted) {
    if (idx >= 0 && idx < hand.length) {
      removed.push(hand[idx]);
      hand.splice(idx, 1);
    }
  }
  return removed.reverse();
}

export function applyForestAction(prev: ForestShuffleState, action: ForestAction): ForestShuffleState {
  if (prev.phase !== 'playing') throw new Error('The game has already ended.');
  const state: ForestShuffleState = JSON.parse(JSON.stringify(prev));
  const player = state.players[state.activePlayerIndex];

  // Handle pending explicit choices first
  if (state.pending.length > 0) {
    const cur = state.pending[0];
    if (action.type === 'skip-pending') {
      state.pending.shift();
      if (state.pending.length === 0) endPlayerTurn(state);
      return state;
    }
    if (action.type === 'resolve-tuck-cave' && cur.kind === 'tuck-hand-to-cave') {
      if (action.handIndex < 0 || action.handIndex >= player.hand.length) throw new Error('Invalid hand card.');
      const [id] = player.hand.splice(action.handIndex, 1);
      tuckCardToCave(state, player, id);
      if (cur.drawPerTuck) drawOneFromDeck(state, player);
      cur.remaining -= 1;
      if (cur.remaining <= 0 || player.hand.length === 0) state.pending.shift();
      if (state.pending.length === 0 && state.phase === 'playing') endPlayerTurn(state);
      return state;
    }
    if (action.type === 'resolve-take-clearing' && (cur.kind === 'take-clearing-to-hand' || cur.kind === 'take-clearing-to-cave')) {
      if (action.clearingIndex < 0 || action.clearingIndex >= state.clearing.length) throw new Error('Invalid clearing card.');
      const [id] = state.clearing.splice(action.clearingIndex, 1);
      if (cur.kind === 'take-clearing-to-cave') {
        tuckCardToCave(state, player, id);
      } else if (player.hand.length < HAND_LIMIT) {
        player.hand.push(id);
      } else {
        state.clearing.push(id);
      }
      cur.remaining -= 1;
      if (cur.remaining <= 0 || state.clearing.length === 0) state.pending.shift();
      if (state.pending.length === 0 && state.phase === 'playing') endPlayerTurn(state);
      return state;
    }
    if (action.type === 'resolve-play-sapling' && cur.kind === 'play-saplings') {
      if (action.handIndex < 0 || action.handIndex >= player.hand.length) throw new Error('Invalid hand card.');
      player.hand.splice(action.handIndex, 1);
      player.forest.push({
        uid: `t${state.nextUid++}`,
        defId: 'sapling',
        isSapling: true,
        isShrub: false,
        name: 'Sapling',
        symbol: null,
        tags: ['Tree'],
        top: [],
        bottom: [],
        left: [],
        right: [],
      });
      triggerPassives(state, player, ['Tree'], 'tree');
      if (player.hand.length === 0) state.pending.shift();
      if (state.pending.length === 0 && state.phase === 'playing') endPlayerTurn(state);
      return state;
    }
    if (action.type === 'resolve-free-play' && cur.kind === 'free-play') {
      const def = FOREST_CARD_MAP[player.hand[action.handIndex]];
      if (!def) throw new Error('Invalid card.');
      if (def.kind === 'tree' || def.kind === 'shrub') {
        if (cur.filterTag && !cardMatchesTag(def, cur.filterTag)) throw new Error(`Must match tag ${cur.filterTag}.`);
        player.hand.splice(action.handIndex, 1);
        player.forest.push({
          uid: `t${state.nextUid++}`,
          defId: def.id,
          isSapling: false,
          isShrub: def.kind === 'shrub',
          name: def.name!,
          symbol: def.symbol!,
          tags: [...(def.tags ?? [])],
          top: [],
          bottom: [],
          left: [],
          right: [],
        });
        triggerPassives(state, player, def.tags ?? [], def.kind);
        applySpeciesEffect(state, player, def.name!, false, def.effect, undefined);
      } else {
        if (!action.side || !action.targetTreeUid) throw new Error('Select a tree and slot.');
        const half = getHalfDef(def, action.side);
        if (!half) throw new Error('Invalid half.');
        if (cur.filterTag && !half.tags.includes(cur.filterTag)) throw new Error(`Must match tag ${cur.filterTag}.`);
        const tree = player.forest.find((t) => t.uid === action.targetTreeUid);
        if (!tree || !canAttachToSlot(tree, action.side, half)) throw new Error('Slot is occupied.');
        player.hand.splice(action.handIndex, 1);
        tree[action.side].push({
          uid: `a${state.nextUid++}`,
          defId: def.id,
          side: action.side,
          name: half.name,
          symbol: half.symbol,
          tags: [...half.tags],
        });
        triggerPassives(state, player, half.tags, 'dweller', action.side);
        applySpeciesEffect(state, player, half.name, false, half.effect, undefined);
      }
      cur.remaining -= 1;
      if (cur.remaining <= 0 || player.hand.length === 0) state.pending.shift();
      if (state.pending.length === 0 && state.phase === 'playing') endPlayerTurn(state);
      return state;
    }
    // Mole: paid plays use the normal play handlers below; the mole-play
    // pending stays queued so the turn only ends on Done (skip-pending).
    if (!(cur.kind === 'mole-play' && (action.type === 'play-tree' || action.type === 'play-dweller'))) {
      throw new Error('Resolve the active card effect first.');
    }
  }

  // Standard Turn Actions
  if (action.type === 'draw-deck') {
    if (player.hand.length >= HAND_LIMIT) throw new Error('Your hand is already at the 10-card limit.');
    if (state.drawsThisTurn >= 2) throw new Error('You already drew 2 cards this turn.');
    drawOneFromDeck(state, player);
    if (state.phase !== 'playing') return state;
    state.drawsThisTurn += 1;
    pushLog(state, player.id, player.name, 'drew a card from the deck.');
    if (state.drawsThisTurn >= 2 || player.hand.length >= HAND_LIMIT) endPlayerTurn(state);
    return state;
  }

  if (action.type === 'draw-clearing') {
    if (player.hand.length >= HAND_LIMIT) throw new Error('Your hand is already at the 10-card limit.');
    if (state.drawsThisTurn >= 2) throw new Error('You already drew 2 cards this turn.');
    if (action.index < 0 || action.index >= state.clearing.length) throw new Error('Invalid clearing card.');
    const [cid] = state.clearing.splice(action.index, 1);
    player.hand.push(cid);
    state.drawsThisTurn += 1;
    const def = FOREST_CARD_MAP[cid];
    pushLog(state, player.id, player.name, `took ${def?.name ?? `${def?.top?.name ?? def?.left?.name} / ${def?.bottom?.name ?? def?.right?.name}`} from the Clearing.`);
    if (state.drawsThisTurn >= 2 || player.hand.length >= HAND_LIMIT) endPlayerTurn(state);
    return state;
  }

  if (action.type === 'end-draw-turn') {
    if (state.drawsThisTurn === 0) throw new Error('Draw at least 1 card or play a card.');
    endPlayerTurn(state);
    return state;
  }

  if (state.drawsThisTurn > 0) {
    throw new Error('Finish drawing your second card or end your draw turn.');
  }

  if (action.type === 'play-sapling') {
    if (action.handIndex < 0 || action.handIndex >= player.hand.length) throw new Error('Invalid hand card.');
    player.hand.splice(action.handIndex, 1);
    player.forest.push({
      uid: `t${state.nextUid++}`,
      defId: 'sapling',
      isSapling: true,
      isShrub: false,
      name: 'Sapling',
      symbol: null,
      tags: ['Tree'],
      top: [],
      bottom: [],
      left: [],
      right: [],
    });
    pushLog(state, player.id, player.name, 'planted a face-down Sapling (free).');
    triggerPassives(state, player, ['Tree'], 'tree');
    endPlayerTurn(state);
    return state;
  }

  if (action.type === 'play-tree') {
    const def = FOREST_CARD_MAP[player.hand[action.handIndex]];
    if (!def || (def.kind !== 'tree' && def.kind !== 'shrub')) throw new Error('Select a Tree or Shrub card.');
    const cost = def.cost ?? 0;
    const uniq = Array.from(new Set(action.paymentIndices));
    if (uniq.includes(action.handIndex)) throw new Error('You cannot pay for a card with itself.');
    if (uniq.length !== cost) throw new Error(`Pay exactly ${cost} card${cost === 1 ? '' : 's'}.`);
    const payIds = uniq.map((i) => player.hand[i]).filter(Boolean);
    const bonus = isPaymentBonusEarned(payIds, def.symbol!, cost);
    removeHandIndices(player.hand, [action.handIndex, ...uniq]);
    state.clearing.push(...payIds);
    player.forest.push({
      uid: `t${state.nextUid++}`,
      defId: def.id,
      isSapling: false,
      isShrub: def.kind === 'shrub',
      name: def.name!,
      symbol: def.symbol!,
      tags: [...(def.tags ?? [])],
      top: [],
      bottom: [],
      left: [],
      right: [],
    });
    pushLog(state, player.id, player.name, `planted ${def.name}${bonus ? ' (Color Bonus!)' : ''}.`);
    if (bonus && player.caveId === 'smugglers' && state.clearing.length > 0) {
      const moved = state.clearing.pop()!;
      tuckCardToCave(state, player, moved);
    }
    triggerPassives(state, player, def.tags ?? [], def.kind);
    applySpeciesEffect(state, player, def.name!, bonus, def.effect, def.bonus);
    if (state.pending[0]?.kind === 'mole-play' && player.hand.length === 0) state.pending.shift();
    if (state.pending.length === 0 && state.phase === 'playing') endPlayerTurn(state);
    return state;
  }

  if (action.type === 'play-dweller') {
    const def = FOREST_CARD_MAP[player.hand[action.handIndex]];
    if (!def) throw new Error('Invalid card.');
    const half = getHalfDef(def, action.side);
    if (!half) throw new Error('This card cannot be played on that side.');
    const tree = player.forest.find((t) => t.uid === action.targetTreeUid);
    if (!tree) throw new Error('Plant a Tree or Shrub first.');
    if (!canAttachToSlot(tree, action.side, half)) throw new Error('That slot is already occupied.');
    const uniq = Array.from(new Set(action.paymentIndices));
    if (uniq.includes(action.handIndex)) throw new Error('You cannot pay for a card with itself.');
    if (uniq.length !== half.cost) throw new Error(`Pay exactly ${half.cost} card${half.cost === 1 ? '' : 's'}.`);
    const payIds = uniq.map((i) => player.hand[i]).filter(Boolean);
    const bonus = isPaymentBonusEarned(payIds, half.symbol, half.cost);
    removeHandIndices(player.hand, [action.handIndex, ...uniq]);
    state.clearing.push(...payIds);
    tree[action.side].push({
      uid: `a${state.nextUid++}`,
      defId: def.id,
      side: action.side,
      name: half.name,
      symbol: half.symbol,
      tags: [...half.tags],
    });
    pushLog(state, player.id, player.name, `played ${half.name} (${action.side} of ${tree.name})${bonus ? ' (Color Bonus!)' : ''}.`);
    if (bonus && player.caveId === 'smugglers' && state.clearing.length > 0) {
      const moved = state.clearing.pop()!;
      tuckCardToCave(state, player, moved);
    }
    triggerPassives(state, player, half.tags, 'dweller', action.side);
    applySpeciesEffect(state, player, half.name, bonus, half.effect, half.bonus);
    if (state.pending[0]?.kind === 'mole-play' && player.hand.length === 0) state.pending.shift();
    if (state.pending.length === 0 && state.phase === 'playing') endPlayerTurn(state);
    return state;
  }

  return state;
}

// ============================================================================
// SCORING ENGINE — EXACT PORT OF ForestShuffle/scoring.lua
// ============================================================================

function countTreeType(player: ForestPlayer, species: string): number {
  let cnt = 0;
  for (const t of player.forest) {
    if (!t.isSapling && !t.isShrub && t.name === species) {
      cnt += 1;
      for (const c of [...t.left, ...t.right]) {
        if (c.name === 'Violet Carpenter Bee') cnt += 1;
      }
    }
  }
  return cnt;
}

function countDistinctBaseTreeTypes(player: ForestPlayer): number {
  const s = new Set<string>();
  for (const t of player.forest) {
    if (!t.isSapling && !t.isShrub && BASE_TREE_SPECIES.has(t.name)) s.add(t.name);
  }
  return s.size;
}

function countDweller(player: ForestPlayer, name: string): number {
  let c = 0;
  for (const t of player.forest) {
    for (const side of ['top', 'bottom', 'left', 'right'] as const) {
      for (const a of t[side]) if (a.name === name) c += 1;
    }
  }
  return c;
}

function countTag(player: ForestPlayer, tag: DwellerTag): number {
  let c = 0;
  for (const t of player.forest) {
    if (t.tags.includes(tag)) c += 1;
    for (const side of ['top', 'bottom', 'left', 'right'] as const) {
      for (const a of t[side]) if (a.tags.includes(tag)) c += 1;
    }
  }
  return c;
}

function countTreeSymbols(player: ForestPlayer): Record<TreeSymbol, number> {
  const sym: Record<TreeSymbol, number> = {
    Beech: 0, Birch: 0, 'Douglas Fir': 0, 'Horse Chestnut': 0, Linden: 0, Oak: 0,
    'Silver Fir': 0, Sycamore: 0, 'European Larch': 0, 'Stone Pine': 0, Other: 0,
  };
  for (const t of player.forest) {
    if (t.symbol) sym[t.symbol] += 1;
    for (const side of ['top', 'bottom', 'left', 'right'] as const) {
      for (const a of t[side]) sym[a.symbol] += 1;
    }
  }
  return sym;
}

export function scoreForestShuffle(state: ForestShuffleState): ForestScoreBreakdown[] {
  const allTreeCounts = state.players.map((p) => countTag(p, 'Tree'));
  const allLindenCounts = state.players.map((p) => countTreeType(p, 'Linden'));
  const maxTrees = Math.max(0, ...allTreeCounts);
  const maxLindens = Math.max(0, ...allLindenCounts);

  return state.players.map((player) => {
    const syms = countTreeSymbols(player);
    const totalTrees = countTag(player, 'Tree');
    const totalPlants = countTag(player, 'Plant');
    const totalInsects = countTag(player, 'Insect');
    const totalBirds = countTag(player, 'Bird');
    const totalBats = countTag(player, 'Bat');
    const totalDeer = countTag(player, 'Deer');
    const totalHoof = countTag(player, 'Hoof');
    const totalPaw = countTag(player, 'Paw');
    const totalAmph = countTag(player, 'Amphibian');
    const totalButterflies = countTag(player, 'Butterfly');
    const totalAlps = countTag(player, 'Alps');
    const totalWoodland = countTag(player, 'Woodland');
    const distinctBaseTrees = countDistinctBaseTreeTypes(player);
    const totalHares = countDweller(player, 'European Hare') + countDweller(player, 'Mountain Hare');
    const totalSqueakers = countDweller(player, 'Squeaker') + countDweller(player, 'Squeaker (WL)');
    const caveCount = player.caveCards.length;

    const distinctBats = new Set<string>();
    const distinctPlants = new Set<string>();
    const distinctBirds = new Set<string>();
    const butterfliesMap = new Map<string, number>();
    let totalBottom = 0;
    let fullTrees = 0;

    for (const t of player.forest) {
      totalBottom += t.bottom.length;
      if (!t.isShrub && t.top.length > 0 && t.bottom.length > 0 && t.left.length > 0 && t.right.length > 0) {
        fullTrees += 1;
      }
      for (const side of ['top', 'bottom', 'left', 'right'] as const) {
        for (const a of t[side]) {
          if (BATS.has(a.name)) distinctBats.add(a.name);
          if (a.tags.includes('Plant')) distinctPlants.add(a.name);
          if (a.tags.includes('Bird')) distinctBirds.add(a.name);
          if (side === 'top' && BUTTERFLIES.has(a.name)) {
            butterfliesMap.set(a.name, (butterfliesMap.get(a.name) ?? 0) + 1);
          }
        }
      }
    }

    // Trees
    const chestnuts = countTreeType(player, 'Horse Chestnut');
    let treesPts = Math.min(49, chestnuts * chestnuts);
    for (const t of player.forest) {
      if (t.isSapling || t.isShrub) continue;
      if (t.name === 'Beech' && countTreeType(player, 'Beech') >= 4) treesPts += 5;
      else if (t.name === 'Birch') treesPts += 1;
      else if (t.name === 'Douglas Fir') treesPts += 5;
      else if (t.name === 'European Larch') treesPts += 3;
      else if (t.name === 'Linden') treesPts += countTreeType(player, 'Linden') >= maxLindens ? 3 : 1;
      else if (t.name === 'Oak' && distinctBaseTrees >= 8) treesPts += 10;
      else if (t.name === 'Silver Fir') treesPts += (t.top.length + t.bottom.length + t.left.length + t.right.length) * 2;
      else if (t.name === 'Sycamore') treesPts += totalTrees;
      else if (t.name === 'Stone Pine') treesPts += totalAlps;
    }

    // Attached cards
    let topPts = 0;
    let bottomPts =
      FIREFLY_SCORES[Math.min(4, countDweller(player, 'Fireflies'))] +
      SALAMANDER_SCORES[Math.min(3, countDweller(player, 'Fire Salamander'))];
    let leftPts = 0;
    let rightPts = 0;

    // Butterfly sets
    for (let i = 1; i <= 4; i++) {
      let setSz = 0;
      for (const cnt of butterfliesMap.values()) if (cnt >= i) setSz += 1;
      topPts += BUTTERFLY_SCORES[Math.min(8, setSz)];
    }

    const scoreDweller = (tree: PlantedTree, a: AttachedCard, side: CardSlot): number => {
      const n = a.name;
      if (BUTTERFLIES.has(n) || n === 'Fireflies' || n === 'Fire Salamander') return 0;
      if (BATS.has(n)) return distinctBats.size >= 3 ? 5 : 0;
      switch (n) {
        case 'Beech Marten': return fullTrees * 5;
        case 'Blackberries': return totalPlants * 2;
        case 'Bullfinch': return totalInsects * 2;
        case 'Chaffinch': return tree.name === 'Beech' ? 5 : 0;
        case 'Common Toad': return tree.bottom.length >= 2 && tree.bottom[0].name === 'Common Toad' && tree.bottom[1].name === 'Common Toad' ? 5 : 0;
        case 'Eurasian Jay': return 3;
        case 'European Badger': return 2;
        case 'European Fat Dormouse': {
          if (tree.isShrub) return 0;
          const opp = side === 'left' ? tree.right : tree.left;
          return opp.some((x) => BATS.has(x.name)) ? 15 : 0;
        }
        case 'European Hare':
        case 'Mountain Hare': return totalHares;
        case 'Fallow Deer': return totalHoof * 3;
        case 'Gnat': return totalBats;
        case 'Goshawk': return totalBirds * 3;
        case 'Great Spotted Woodpecker': return totalTrees >= maxTrees ? 10 : 0;
        case 'Hedgehog': return totalButterflies * 2;
        case 'Lynx': return countDweller(player, 'Roe Deer') > 0 ? 10 : 0;
        case 'Moss': return totalTrees >= 10 ? 10 : 0;
        case 'Pond Turtle': return 5;
        case 'Red Deer': return totalTrees + totalPlants;
        case 'Red Fox': return totalHares * 2;
        case 'Red Squirrel': return tree.name === 'Oak' ? 5 : 0;
        case 'Roe Deer':
        case 'Chamois': return syms[a.symbol] * 3;
        case 'Stag Beetle': return totalPaw;
        case 'Squeaker':
        case 'Squeaker (WL)': return 1;
        case 'Tawny Owl': return 5;
        case 'Tree Ferns': return totalAmph * 6;
        case 'Tree Frog': return countDweller(player, 'Gnat') * 5;
        case 'Wild Boar': return totalSqueakers > 0 ? 10 : 0;
        case 'Wild Strawberries': return distinctBaseTrees >= 8 ? 10 : 0;
        case 'Wolf': return totalDeer * 5;
        case 'Wood Ant': return totalBottom * 2;
        // Alpine
        case 'Alpine Marmot': return distinctPlants.size * 3;
        case 'Alpine Newt': return totalInsects * 2;
        case 'Bearded Vulture': return caveCount;
        case 'Blueberry': return distinctBirds.size * 2;
        case 'Capercaillie': return totalPlants;
        case 'Common Raven': return 5;
        case 'Edelweiss': return 3;
        case 'Gentian': return totalButterflies * 3;
        case 'Golden Eagle': return totalPaw + totalAmph;
        case 'Steinbock': return 10;
        // Woodland
        case 'Barn Owl': return totalBats * 3;
        case 'Bee Swarm': return totalPlants;
        case 'Crane Fly': return totalBats;
        case 'Digitalis': return DIGITALIS_SCORES[Math.min(5, Math.max(1, distinctPlants.size))];
        case 'Great Green Bush-Cricket': return totalInsects;
        case 'Eurasian Magpie': return 3;
        case 'European Bison': return (syms.Beech + syms.Oak) * 2;
        case 'European Polecat': return tree.top.length + tree.bottom.length + tree.left.length + tree.right.length === 1 ? 10 : 0;
        case 'European Wildcat': return totalWoodland;
        case 'Nightingale': return tree.isShrub ? 5 : 0;
        case 'Stinging Nettle': return totalButterflies * 2;
        case 'Wild Boar (♀)': return totalSqueakers * 10;
        default: return 0;
      }
    };

    for (const t of player.forest) {
      for (const a of t.top) topPts += scoreDweller(t, a, 'top');
      for (const a of t.bottom) bottomPts += scoreDweller(t, a, 'bottom');
      for (const a of t.left) leftPts += scoreDweller(t, a, 'left');
      for (const a of t.right) rightPts += scoreDweller(t, a, 'right');
    }

    let cavePts = caveCount;
    if (player.caveId === 'collectors') cavePts = caveCount * 2;
    else if (player.caveId === 'lonely' && caveCount === 0) cavePts = 5;
    else if (player.caveId === 'bat') cavePts = caveCount + totalBats * 3;

    return {
      playerId: player.id,
      name: player.name,
      trees: treesPts,
      top: topPts,
      bottom: bottomPts,
      left: leftPts,
      right: rightPts,
      cave: cavePts,
      total: treesPts + topPts + bottomPts + leftPts + rightPts + cavePts,
    };
  });
}
