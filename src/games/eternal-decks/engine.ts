import { nextStateRandom, shuffleArray } from '../../hub/random';
import {
  COLOR_NAME,
  ETERNAL_BY_ID,
  ETERNALS,
  FIELD_NAME,
  PLAYER_COLORS,
  presetById,
  ROW_IDS,
  STAR_LABEL,
  recipeById,
  recipesForSeatCount,
  suitColors,
} from './data';
import type {
  Action,
  Card,
  Color,
  CreateOptions,
  EternalId,
  EternalState,
  Face,
  Pending,
  Placed,
  PlayerState,
  RecipeId,
  RowId,
  StarId,
  Suit,
} from './types';

const COLORS: Color[] = ['red', 'blue', 'green', 'yellow', 'purple'];

function pushLog(state: EternalState, line: string) {
  state.log.unshift(line);
  if (state.log.length > 40) state.log.length = 40;
}

function drawRng(state: EternalState): number {
  return nextStateRandom(state);
}

function shuffle<T>(state: EternalState, items: T[]): T[] {
  return shuffleArray(items, () => drawRng(state));
}

function numberCard(id: string, suit: Suit, n: number, from?: EternalId): Card {
  return { id, kind: 'number', suit, n, from };
}

function takeCard(player: PlayerState, cardId: string): Card {
  const index = player.hand.findIndex((card) => card.id === cardId);
  if (index < 0) throw new Error('That card is not in your hand.');
  const [card] = player.hand.splice(index, 1);
  return card!;
}

function activePlayer(state: EternalState): PlayerState {
  const player = state.players[state.active];
  if (!player) throw new Error('No one is seated.');
  return player;
}

export function actorSeat(state: EternalState): number | null {
  if (state.outcome) return null;
  return state.active;
}

export function promptLine(state: EternalState): string {
  if (state.outcome === 'win') return 'Four stars. The stage is clear.';
  if (state.outcome === 'loss') return state.reason || 'The cycle stops.';
  if (state.pending?.kind === 'revive') return 'Choose who wakes.';
  if (state.pending?.kind === 'camp') return 'Lay the camp mark on another row.';
  if (state.pending?.kind === 'swap') return 'Choose the field card the minotaur replaces.';
  if (state.pending?.kind === 'witch') return 'The witch offers a jewel. Not 1, 5, and 9.';
  return 'Play a card, make a jewel, or pass a card.';
}

function cursedNumbers(state: EternalState): Set<number> {
  const banned = new Set<number>();
  for (const slot of state.revival) {
    if (slot.jewel) continue;
    for (const n of ETERNAL_BY_ID[slot.eternal].curseNumbers) banned.add(n);
  }
  return banned;
}

function cursedSuits(state: EternalState): Set<Suit> {
  const banned = new Set<Suit>();
  for (const slot of state.revival) {
    if (slot.jewel) continue;
    for (const suit of ETERNAL_BY_ID[slot.eternal].curseSuits) banned.add(suit);
  }
  return banned;
}

function rareCursed(state: EternalState): boolean {
  return state.revival.some((slot) => !slot.jewel && ETERNAL_BY_ID[slot.eternal].curseRare);
}

function cardBanned(state: EternalState, card: Card): boolean {
  if (card.kind !== 'number') return false;
  if (cursedNumbers(state).has(card.n)) return true;
  return cursedSuits(state).has(card.suit);
}

function isWild(placed: Placed): boolean {
  return placed.kind === 'card' && (placed.wild || placed.card.kind === 'rare');
}

function placedNumber(placed: Placed): number | null {
  if (placed.kind !== 'card' || placed.wild || placed.card.kind !== 'number') return null;
  return placed.card.n;
}

function leftOf(card: Card, face: Face | undefined): Color | null {
  if (card.kind !== 'number') return null;
  const [a, b] = suitColors(card.suit);
  if (a === b) return a;
  return face === 'b' ? b : a;
}

function rightOf(card: Card, face: Face | undefined): Color | null {
  if (card.kind !== 'number') return null;
  const [a, b] = suitColors(card.suit);
  if (a === b) return a;
  return face === 'b' ? a : b;
}

export function canPlace(state: EternalState, card: Card, rowId: RowId, face?: Face): boolean {
  const row = state.rows[rowId];
  if (!row || row.closed || row.cards.length >= 4) return false;
  if (card.kind === 'ability') return false;
  if (card.kind === 'rare') return !rareCursed(state);
  if (cardBanned(state, card)) return false;

  // Static per-card number restrictions of the official Field Cards
  if (row.rule === 'valley' && card.n % 2 !== 0) return false;
  if (row.rule === 'riverbank' && card.n % 2 === 0) return false;
  if (row.rule === 'forest' && (card.n === 3 || card.n === 5)) return false;
  if (row.rule === 'grassland' && ![1, 2, 3, 4, 8, 9].includes(card.n)) return false;
  if (row.rule === 'labyrinth' && ![3, 5, 8].includes(card.n)) return false;

  const prev = row.cards[row.cards.length - 1];
  if (!prev || prev.kind === 'mark' || isWild(prev)) {
    if (prev && isWild(prev) && (row.rule === 'mountain' || row.rule === 'cave')) {
      let contiguousWilds = 0;
      let idx = row.cards.length - 1;
      while (idx >= 0 && isWild(row.cards[idx])) {
        contiguousWilds += 1;
        idx -= 1;
      }
      const anchor = idx >= 0 ? row.cards[idx] : undefined;
      const anchorN = anchor ? placedNumber(anchor) : null;
      if (anchorN != null) {
        const stepsBack = 1 + contiguousWilds;
        if (row.rule === 'mountain' && card.n < anchorN + stepsBack) return false;
        if (row.rule === 'cave' && card.n > anchorN - stepsBack) return false;
      } else {
        if (row.rule === 'mountain' && card.n < 1 + contiguousWilds) return false;
        if (row.rule === 'cave' && card.n > 9 - contiguousWilds) return false;
      }
    }
    return true;
  }
  const prevN = placedNumber(prev);
  const myLeft = leftOf(card, face);
  if (prev.right && myLeft && prev.right === myLeft) return false;
  if (prevN != null && prevN === card.n) return false;
  if (row.rule === 'mountain' && prevN != null && card.n <= prevN) return false;
  if (row.rule === 'cave' && prevN != null && card.n >= prevN) return false;
  if (row.rule === 'desert' && prevN != null) {
    const diff = Math.abs(card.n - prevN);
    if (diff < 1 || diff > 2) return false;
  }
  return true;
}

export function legalFaces(state: EternalState, card: Card, rowId: RowId): Face[] {
  if (card.kind !== 'number') return canPlace(state, card, rowId) ? ['a'] : [];
  const [a, b] = suitColors(card.suit);
  if (a === b) return canPlace(state, card, rowId, 'a') ? ['a'] : [];
  return (['a', 'b'] as Face[]).filter((face) => canPlace(state, card, rowId, face));
}

function colorOptions(card: Card): Color[] {
  if (card.kind === 'rare') return [...COLORS];
  if (card.kind !== 'number') return [];
  const [a, b] = suitColors(card.suit);
  return a === b ? [a] : [a, b];
}

export function recipeWorks(recipe: RecipeId, cards: Card[]): boolean {
  const need = recipeById(recipe).count;
  if (cards.length !== need) return false;
  if (recipe === 'any2' || recipe === 'any3') return true;
  if (cards.some((card) => card.kind === 'ability')) return false;
  if (recipe === 'one-or-nine') {
    const card = cards[0];
    return !!card && (card.kind === 'rare' || (card.kind === 'number' && (card.n === 1 || card.n === 9)));
  }
  if (recipe === 'pair' || recipe === 'triple') {
    const fixed = cards.filter((card) => card.kind === 'number').map((card) => card.n);
    return fixed.every((n) => n === fixed[0]);
  }
  if (recipe === 'one-five-nine') return canHitNumbers(cards, [1, 5, 9]);
  if (recipe === 'same-color') return COLORS.some((color) => cards.every((card) => colorOptions(card).includes(color)));
  if (recipe === 'diff-color') return distinctColors(cards);
  return false;
}

function canHitNumbers(cards: Card[], need: number[]): boolean {
  const walk = (index: number, left: number[]): boolean => {
    if (index === cards.length) return left.length === 0;
    const card = cards[index];
    if (!card) return false;
    if (card.kind === 'rare') {
      for (let i = 0; i < left.length; i += 1) {
        if (walk(index + 1, left.filter((_, j) => j !== i))) return true;
      }
      return false;
    }
    if (card.kind !== 'number' || !left.includes(card.n)) return false;
    const at = left.indexOf(card.n);
    return walk(index + 1, left.filter((_, j) => j !== at));
  };
  return walk(0, [...need]);
}

function distinctColors(cards: Card[]): boolean {
  const walk = (index: number, used: Color[]): boolean => {
    if (index === cards.length) return new Set(used).size === used.length;
    const card = cards[index];
    if (!card) return false;
    for (const color of colorOptions(card)) {
      if (walk(index + 1, [...used, color])) return true;
    }
    return false;
  };
  return walk(0, []);
}

function subsets<T>(items: T[], count: number): T[][] {
  const out: T[][] = [];
  const walk = (start: number, acc: T[]) => {
    if (acc.length === count) {
      out.push([...acc]);
      return;
    }
    for (let i = start; i < items.length; i += 1) {
      acc.push(items[i]!);
      walk(i + 1, acc);
      acc.pop();
    }
  };
  walk(0, []);
  return out;
}

function jewelTargets(state: EternalState): number[] {
  return state.revival.map((slot, index) => (slot.jewel ? -1 : index)).filter((index) => index >= 0);
}

function findJewel(state: EternalState, hand: Card[], recipe: RecipeId): Card[] | null {
  const need = recipeById(recipe).count;
  if (hand.length < need) return null;
  for (const group of subsets(hand, need)) {
    if (recipeWorks(recipe, group)) return group;
  }
  return null;
}

function canGive(state: EternalState): boolean {
  const player = state.players[state.active];
  return !!player && state.hearts > 0 && player.hand.length > 0 && state.players.length > 1;
}

export function hasAction(state: EternalState, seat = state.active): boolean {
  if (state.pending) return state.pending.kind !== null && seat === state.active;
  const player = state.players[seat];
  if (!player || player.hand.length === 0) return false;
  for (const card of player.hand) {
    if (card.kind !== 'ability' && ROW_IDS.some((row) => legalFaces(state, card, row).length > 0)) return true;
    if (card.kind === 'ability') return true;
  }
  if (canGive(state) && seat === state.active) return true;
  if (jewelTargets(state).length === 0) return false;
  for (const recipe of state.recipes) {
    if (findJewel(state, player.hand, recipe)) return true;
  }
  return player.hand.length > 0;
}

function grantStar(state: EternalState, id: StarId) {
  if (state.stars.includes(id) || state.outcome) return;
  state.stars.push(id);
  pushLog(state, `A star lights: ${STAR_LABEL[id]}.`);
  if (state.stars.length >= 4) {
    state.outcome = 'win';
    state.reason = 'Four stars.';
    state.pending = null;
  }
}

function markWin(state: EternalState) {
  if (state.stars.length >= 4 && state.outcome !== 'loss') {
    state.outcome = 'win';
    state.reason = 'Four stars.';
    state.pending = null;
  }
}

function checkJewelStars(state: EternalState) {
  const first = [0, 1, 2].every((index) => state.revival[index]?.jewel);
  const second = [3, 4, 5].every((index) => state.revival[index]?.jewel);
  if (first) grantStar(state, 'jewels-3');
  if (second) grantStar(state, 'jewels-6');
  markWin(state);
}

function drawTo(state: EternalState, seat: number, count: number) {
  const player = state.players[seat];
  if (!player) return;
  while (player.hand.length < count && player.deck.length) {
    const card = player.deck.shift();
    if (card) player.hand.push(card);
  }
}

function drawExtra(state: EternalState, seat: number, count: number) {
  const player = state.players[seat];
  if (!player) return;
  let left = count;
  for (let step = 0; step < state.players.length && left > 0; step += 1) {
    const from = state.players[(seat + step) % state.players.length];
    while (from && left > 0 && from.deck.length) {
      const card = from.deck.shift();
      if (card) player.hand.push(card);
      left -= 1;
    }
  }
}

function spillRiver(state: EternalState, cards: Card[]): 'ok' | 'rare' | 'over' {
  state.river.push(...cards);
  if (state.river.length < 5) return 'ok';
  state.discard.push(...state.river);
  state.river = [];
  if (state.rarePile > 0) {
    state.rarePile -= 1;
    state.nid += 1;
    activePlayer(state).hand.push({ id: `rare-${state.nid}`, kind: 'rare', idNum: state.nid });
    pushLog(state, `${activePlayer(state).name} takes a rare card from the river.`);
    return 'rare';
  }
  return 'over';
}

function resolveRiverEnd(state: EternalState, spilled: 'ok' | 'rare' | 'over') {
  markWin(state);
  if (spilled === 'over' && state.outcome !== 'win') {
    state.outcome = 'loss';
    state.reason = 'The river runs out.';
    state.pending = null;
    pushLog(state, 'The river bonus is the end of the stage.');
  }
}

function finishTurn(state: EternalState) {
  if (state.outcome || state.pending) return;
  drawTo(state, state.active, 3);
  state.reveal = false;
  state.active = (state.active + 1) % state.players.length;
  if (!hasAction(state, state.active)) {
    state.outcome = 'loss';
    state.reason = `${state.players[state.active]?.name ?? 'A player'} cannot play a card.`;
    pushLog(state, state.reason);
  }
}

function placeOnRow(state: EternalState, rowId: RowId, placed: Placed) {
  state.rows[rowId].cards.push(placed);
  noteFill(state, rowId);
}

function noteFill(state: EternalState, rowId: RowId) {
  const row = state.rows[rowId];
  if (row.closed || row.cards.length < 4) return;
  row.lap += 1;
  if (row.lap <= 3) {
    const options = [...state.sleeping[rowId]];
    if (!options.length) {
      state.discard.push(...row.cards.flatMap((slot) => (slot.kind === 'card' ? [slot.card] : [])));
      row.cards = [];
      return;
    }
    state.pending = { kind: 'revive', row: rowId, options };
    pushLog(state, `${FIELD_NAME[row.rule]} is full. Choose which Eternal wakes!`);
    return;
  }
  closeRow(state, rowId);
  if (rowId === 'top') {
    const options = ROW_IDS.filter((id) => id !== 'top' && !state.rows[id].closed && state.rows[id].cards.length < 4);
    if (options.length) state.pending = { kind: 'camp', options };
    else pushLog(state, 'The camp mark has nowhere to land.');
  } else if (rowId === 'mid') {
    state.hearts = 3;
    pushLog(state, `${FIELD_NAME[row.rule]}’s fourth lap restores all 3 Hearts!`);
  } else {
    grantStar(state, 'bottom-lap');
    pushLog(state, `${FIELD_NAME[row.rule]}’s fourth lap lights a Star!`);
  }
}

function closeRow(state: EternalState, rowId: RowId) {
  const row = state.rows[rowId];
  row.closed = true;
  if (rowId !== 'mid') {
    pushLog(state, `${FIELD_NAME[row.rule]} closes.`);
  }
}

function playerVerb(name: string, thirdPerson: string, secondPerson: string): string {
  return name === 'You' ? secondPerson : thirdPerson;
}

function wake(state: EternalState, eternalId: EternalId) {
  const pending = state.pending;
  if (pending?.kind !== 'revive' || !pending.options.includes(eternalId)) {
    throw new Error('That eternal is not waiting in this row.');
  }
  const row = state.rows[pending.row];
  state.sleeping[pending.row] = state.sleeping[pending.row].filter((id) => id !== eternalId);
  state.revival.push({ eternal: eternalId, jewel: false });
  const player = activePlayer(state);
  const gained: Card[] = ETERNAL_BY_ID[eternalId].deck.map((spec, index) => {
    state.nid += 1;
    if (spec.kind === 'ability') return { id: `${eternalId}-ability-${state.nid}`, kind: 'ability' as const, eternal: eternalId };
    if (spec.kind === 'rare') return { id: `${eternalId}-rare-${state.nid}`, kind: 'rare' as const, idNum: state.nid };
    return numberCard(`${eternalId}-${index}-${state.nid}`, spec.suit!, spec.n!, eternalId);
  });
  const pile = state.ordered ? gained : shuffle(state, gained);
  player.deck.push(...pile);
  state.discard.push(...row.cards.flatMap((slot) => (slot.kind === 'card' ? [slot.card] : [])));
  row.cards = [];
  state.pending = null;
  pushLog(state, `${player.name} ${playerVerb(player.name, 'wakes', 'wake')} ${ETERNAL_BY_ID[eternalId].name}. ${ETERNAL_BY_ID[eternalId].curse}.`);
  if (state.revival.length === 9) grantStar(state, 'nine');
  markWin(state);
}

function offerJewel(state: EternalState, recipe: RecipeId, cards: Card[], target: number, free = false) {
  if (!state.recipes.includes(recipe)) throw new Error('That jewel is already made.');
  if (recipe === 'one-five-nine' && free) throw new Error('The witch cannot make 1, 5, and 9.');
  if (!free && !recipeWorks(recipe, cards)) throw new Error('Those cards do not make that jewel.');
  const slot = state.revival[target];
  if (!slot || slot.jewel) throw new Error('Choose an eternal that still bears a curse.');
  slot.jewel = true;
  state.recipes = state.recipes.filter((id) => id !== recipe);
  const jewelActor = activePlayer(state);
  pushLog(state, `${jewelActor.name} ${playerVerb(jewelActor.name, 'sets', 'set')} a jewel on ${ETERNAL_BY_ID[slot.eternal].name}.`);
  if (recipe === 'one-five-nine') grantStar(state, 'one-five-nine');
  checkJewelStars(state);
  if (!free && cards.length) {
    const spilled = spillRiver(state, cards);
    resolveRiverEnd(state, spilled);
  } else {
    markWin(state);
  }
}

function playField(state: EternalState, cardId: string, rowId: RowId, face?: Face) {
  if (state.pending) throw new Error('Finish the choice on the table.');
  const player = activePlayer(state);
  const card = player.hand.find((item) => item.id === cardId);
  if (!card) throw new Error('That card is not in your hand.');
  const faces = legalFaces(state, card, rowId);
  const chosen = face && faces.includes(face) ? face : faces[0];
  if (!chosen) throw new Error('That card cannot enter this row.');
  takeCard(player, cardId);
  const placed: Placed = {
    kind: 'card',
    card,
    left: leftOf(card, chosen),
    right: rightOf(card, chosen),
    wild: card.kind === 'rare',
  };
  const label = card.kind === 'rare' ? 'Rare' : card.kind === 'number' ? `${COLOR_NAME[leftOf(card, chosen) ?? 'red']} ${card.n}` : 'Card';
  pushLog(state, `${player.name} ${playerVerb(player.name, 'plays', 'play')} ${label} on ${FIELD_NAME[state.rows[rowId].rule]}.`);
  placeOnRow(state, rowId, placed);
  markWin(state);
}

function reduce(state: EternalState, action: Action) {
  if (action.type === 'disc') {
    const player = activePlayer(state);
    if (state.pending) throw new Error('Finish the choice on the table.');
    player.discs[action.slot] = action.at;
    return;
  }
  if (action.type === 'revive') {
    wake(state, action.eternal);
    finishTurn(state);
    return;
  }
  if (action.type === 'camp') {
    const pending = state.pending;
    if (pending?.kind !== 'camp' || !pending.options.includes(action.row)) {
      throw new Error('The camp mark cannot land there.');
    }
    const row = state.rows[action.row];
    const prevName = FIELD_NAME[row.rule];
    row.rule = 'camp';
    row.cards.push({ kind: 'mark' });
    state.pending = null;
    pushLog(state, `Camp covers the rest of ${prevName}.`);
    noteFill(state, action.row);
    finishTurn(state);
    return;
  }
  if (action.type === 'swap') {
    const pending = state.pending;
    if (pending?.kind !== 'swap') throw new Error('The minotaur is not waiting.');
    const row = state.rows[action.row];
    const slot = row.cards[action.index];
    if (!slot || slot.kind !== 'card' || row.closed) throw new Error('Choose a card on an open row.');
    const player = activePlayer(state);
    const ability = takeCard(player, pending.cardId);
    player.hand.push(slot.card);
    row.cards[action.index] = { kind: 'card', card: ability, left: null, right: null, wild: true };
    state.pending = null;
    pushLog(state, `${player.name} ${playerVerb(player.name, 'sets', 'set')} the minotaur in place of a field card.`);
    finishTurn(state);
    return;
  }
  if (action.type === 'witch') {
    if (state.pending?.kind !== 'witch') throw new Error('The witch is not offering a jewel.');
    if (action.recipe === 'one-five-nine') throw new Error('The witch cannot make 1, 5, and 9.');
    const player = activePlayer(state);
    const card = player.hand.find((item) => item.kind === 'ability' && item.eternal === 'witch');
    if (!card) throw new Error('The witch card is gone.');
    takeCard(player, card.id);
    state.discard.push(card);
    state.pending = null;
    offerJewel(state, action.recipe, [], action.target, true);
    finishTurn(state);
    return;
  }

  if (state.pending) throw new Error('Finish the choice on the table.');
  const player = activePlayer(state);

  if (action.type === 'field') {
    playField(state, action.cardId, action.row, action.face);
    finishTurn(state);
    return;
  }
  if (action.type === 'river') {
    const card = takeCard(player, action.cardId);
    pushLog(state, `${player.name} ${playerVerb(player.name, 'plays', 'play')} a card to the river.`);
    const spilled = spillRiver(state, [card]);
    resolveRiverEnd(state, spilled);
    finishTurn(state);
    return;
  }
  if (action.type === 'give') {
    if (!canGive(state)) throw new Error('No heart is left to spend.');
    if (action.to === state.active || !state.players[action.to]) throw new Error('Pass the card to someone else.');
    const card = takeCard(player, action.cardId);
    state.players[action.to]!.hand.push(card);
    state.hearts -= 1;
    pushLog(state, `${player.name} ${playerVerb(player.name, 'passes', 'pass')} a card to ${state.players[action.to]!.name}.`);
    finishTurn(state);
    return;
  }
  if (action.type === 'jewel') {
    const cards = action.cardIds.map((id) => takeCard(player, id));
    offerJewel(state, action.recipe, cards, action.target);
    finishTurn(state);
    return;
  }
  if (action.type === 'ability') {
    const card = player.hand.find((item) => item.id === action.cardId);
    if (!card || card.kind !== 'ability') throw new Error('Choose an ability card.');
    const kind = ETERNAL_BY_ID[card.eternal].ability;
    if (kind === 'swap') {
      const open = ROW_IDS.some((rowId) => state.rows[rowId].cards.some((slot) => slot.kind === 'card') && !state.rows[rowId].closed);
      if (!open) {
        takeCard(player, card.id);
        state.discard.push(card);
        pushLog(state, 'The minotaur card finds nothing to replace.');
        finishTurn(state);
        return;
      }
      state.pending = { kind: 'swap', cardId: card.id };
      return;
    }
    if (kind === 'jewel') {
      const recipe = state.recipes.find((id) => id !== 'one-five-nine');
      if (!recipe || !jewelTargets(state).length) {
        takeCard(player, card.id);
        state.discard.push(card);
        pushLog(state, 'The witch has no jewel left to offer.');
        finishTurn(state);
        return;
      }
      state.pending = { kind: 'witch' };
      return;
    }
    takeCard(player, card.id);
    if (kind === 'stage') {
      state.stageCards += 1;
      pushLog(state, `${player.name} adds a stage card (${state.stageCards}/3).`);
      if (state.stageCards >= 3) grantStar(state, 'abilities');
    } else if (kind === 'reveal') {
      state.reveal = true;
      state.discard.push(card);
      pushLog(state, 'Hands are open until this turn ends.');
    } else if (kind === 'heart') {
      if (state.hearts < 3) state.hearts += 1;
      state.discard.push(card);
      pushLog(state, 'A heart returns.');
    } else if (kind === 'rare-back') {
      const index = state.discard.findIndex((item) => item.kind === 'rare');
      if (index >= 0) {
        const [rare] = state.discard.splice(index, 1);
        if (rare) {
          state.rarePile += 1;
          pushLog(state, 'A rare card returns to the river pile.');
        }
      }
      state.discard.push(card);
    } else if (kind === 'draw') {
      state.discard.push(card);
      drawExtra(state, state.active, 3);
      pushLog(state, `${player.name} draws from the decks.`);
    }
    markWin(state);
    finishTurn(state);
    return;
  }
}

export function apply(state: EternalState, action: Action): EternalState {
  if (state.outcome) throw new Error('The stage is already over.');
  const next = structuredClone(state);
  reduce(next, action);
  return next;
}

function startingDeck(state: EternalState, color: Color, seat: number, count: number, ordered: boolean): Card[] {
  const main = [1, 2, 3, 4, 5].map((n) => numberCard(`s${seat}-${color}-${n}`, color, n));
  if (count !== 2) return ordered ? main : shuffle(state, main);
  const second = seat === 0 ? 'green' : 'yellow';
  const extra = [1, 2].map((n) => numberCard(`s${seat}-${second}-${n}`, second, n));
  const cards = [...main, ...extra];
  return ordered ? cards : shuffle(state, cards);
}

export function createGame(options: CreateOptions): EternalState {
  const count = options.players.length;
  if (count < 1 || count > 4) throw new Error('Seat 1 to 4 players.');
  const seed = options.seed ?? 1;
  const preset = presetById(options.preset);
  const state: EternalState = {
    seed,
    rng: seed >>> 0 || 1,
    preset: preset.id,
    players: [],
    rows: {
      top: { rule: preset.lanes.top, cards: [], lap: 0, closed: false },
      mid: { rule: preset.lanes.mid, cards: [], lap: 0, closed: false },
      bot: { rule: preset.lanes.bot, cards: [], lap: 0, closed: false },
    },
    sleeping: { top: [], mid: [], bot: [] },
    revival: [],
    recipes: recipesForSeatCount(count),
    river: [],
    rarePile: 3,
    hearts: 3,
    stageCards: 0,
    stars: [],
    discard: [],
    active: 0,
    pending: null,
    reveal: false,
    nid: 0,
    log: [`${preset.name}. Earn 4 of 6 Stars together!`],
    outcome: null,
    reason: '',
    ordered: !!options.ordered,
  };
  options.players.forEach((seat, index) => {
    const color = PLAYER_COLORS[index] ?? 'red';
    const deck = startingDeck(state, color, index, count, !!options.ordered);
    const hand = deck.splice(0, 3);
    state.players.push({
      id: index,
      name: seat.name.trim() || `Player ${index + 1}`,
      ai: seat.ai,
      color,
      hand,
      deck,
      discs: [null, null],
    });
  });
  for (const eternal of ETERNALS) state.sleeping[eternal.row].push(eternal.id);
  if (!hasAction(state, 0)) {
    state.outcome = 'loss';
    state.reason = 'No opening card.';
  }
  return state;
}

function scoreAction(state: EternalState, action: Action): number {
  const player = activePlayer(state);
  let base = 0;
  if (action.type === 'field') {
    const row = state.rows[action.row];
    const fills = row.cards.length === 3;
    const teammateSignaled = state.players.some(
      (p, idx) => idx !== state.active && p.discs.includes(action.row)
    );
    const signalAdjust = teammateSignaled && !fills ? -6 : 0;
    base = 14 + row.cards.length * 2 + (fills ? 28 + (player.deck.length <= 2 ? 18 : 0) : 0) + signalAdjust;
  } else if (action.type === 'river') {
    if (state.rarePile <= 0 && state.river.length >= 4) base = -80;
    else if (state.river.length === 4 && state.rarePile > 0) base = 16;
    else base = 3;
  } else if (action.type === 'jewel') {
    base = action.recipe === 'one-five-nine' ? 52 : 28;
  } else if (action.type === 'give') {
    base = 5;
  } else if (action.type === 'ability') {
    base = 18;
  }

  // Simulate outcome to prevent fatal self-starvation (e.g., spending last 2 cards on a Jewel with 0 deck)
  try {
    const next = apply(state, action);
    if (next.outcome === 'win') return base + 1000;
    if (next.outcome === 'loss') return base - 1000;
    const afterSelf = next.players[state.active];
    if (afterSelf) {
      const remainingCards = afterSelf.hand.length + afterSelf.deck.length;
      if (remainingCards === 0 && !next.pending) {
        return base - 500;
      }
      if (action.type === 'jewel' && remainingCards === 1 && afterSelf.deck.length === 0) {
        return base - 60;
      }
      if (afterSelf.deck.length > player.deck.length) {
        base += 20;
      }
    }
  } catch {
    return -1000;
  }

  return base;
}

function chooseAi(state: EternalState): Action {
  const pending = state.pending;
  if (pending?.kind === 'revive') {
    const prefer = pending.options.find((id) => id === 'king') ?? pending.options[0];
    if (!prefer) throw new Error('No eternal to wake.');
    return { type: 'revive', eternal: prefer };
  }
  if (pending?.kind === 'camp') {
    const row = pending.options[0];
    if (!row) throw new Error('No row for camp.');
    return { type: 'camp', row };
  }
  if (pending?.kind === 'swap') {
    for (const row of ROW_IDS) {
      const index = state.rows[row].cards.findIndex((slot) => slot.kind === 'card');
      if (index >= 0 && !state.rows[row].closed) return { type: 'swap', row, index };
    }
    throw new Error('No card to replace.');
  }
  if (pending?.kind === 'witch') {
    const recipe = state.recipes.find((id) => id !== 'one-five-nine');
    const target = jewelTargets(state)[0];
    if (!recipe || target == null) throw new Error('The witch has no offer.');
    return { type: 'witch', recipe, target };
  }
  const player = activePlayer(state);
  const ranked: { action: Action; score: number }[] = [];
  const consider = (action: Action, score = scoreAction(state, action)) => {
    ranked.push({ action, score });
  };
  for (const card of player.hand) {
    if (card.kind === 'ability') consider({ type: 'ability', cardId: card.id });
    else {
      for (const row of ROW_IDS) {
        const faces = legalFaces(state, card, row);
        if (faces[0]) consider({ type: 'field', cardId: card.id, row, face: faces[0] });
      }
      consider({ type: 'river', cardId: card.id });
    }
  }
  const targets = jewelTargets(state);
  if (targets.length) {
    for (const recipe of state.recipes) {
      const group = findJewel(state, player.hand, recipe);
      const target = targets[0];
      if (group && target != null) {
        consider({ type: 'jewel', recipe, cardIds: group.map((card) => card.id), target });
      }
    }
  }
  if (canGive(state)) {
    const card = player.hand[0];
    const to = state.players.findIndex((seat, index) => index !== state.active && seat.deck.length <= player.deck.length);
    if (card && to >= 0) consider({ type: 'give', cardId: card.id, to });
  }
  ranked.sort((left, right) => right.score - left.score);
  const chosen = ranked[0];
  if (!chosen) throw new Error('No action.');
  return chosen.action;
}

export function takeAiTurn(state: EternalState): EternalState {
  if (state.outcome) return state;
  return apply(state, chooseAi(state));
}


