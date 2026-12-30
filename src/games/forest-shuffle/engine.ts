import { createSeededRng, shuffleArray } from '../../hub/random';
import { distinctNames } from '../../hub/words';
import { CAVE_DEFS, FOREST_CARDS, faceOf, facesOf } from './data';
import { census, dwellersOf, isSapling, isShrub, scoreForest, treeName } from './scoring';
import type {
  CardFace,
  CardSlot,
  ChoiceStep,
  FaceKey,
  ForestAction,
  ForestExpansions,
  ForestLogEntry,
  ForestPlayer,
  ForestSeatConfig,
  ForestShuffleState,
  ForestStep,
  PlantedTree,
  TreeSymbol,
} from './types';

export const HAND_LIMIT = 10;
/** With this many cards at the end of a turn, the clearing is emptied. */
export const CLEARING_LIMIT = 10;
const LOG_LENGTH = 240;
export const ANOTHER_TURN = 'got another turn';
export const WITH_BONUS = ' and got its bonus';

/** Cards taken out at the start, by number of players: base game, one expansion, both. */
const REMOVED = [
  { 2: 30, 3: 20, 4: 10, 5: 0 },
  { 2: 55, 3: 40, 4: 25, 5: 10 },
  { 2: 90, 3: 60, 4: 45, 5: 30 },
] as const;

export const NO_EXPANSIONS: ForestExpansions = { alpine: false, woodland: false, collectorsCaves: false };

// What can be done -----------------------------------------------------------

const AUTOMATIC = ['flip', 'draw', 'draw-per', 'another-turn', 'bats-to-hand', 'clearing-to-cave', 'empty-clearing'];
const isChoice = (step: ForestStep): step is ChoiceStep => !AUTOMATIC.includes(step.kind);

export const activePlayer = (state: ForestShuffleState): ForestPlayer => state.players[state.activePlayerIndex];

/** What the player has to decide now, beyond the usual turn. */
export function choiceNow(state: ForestShuffleState): ChoiceStep | null {
  const step = state.pending[0];
  return state.phase === 'playing' && step && isChoice(step) ? step : null;
}

export const hasLeaf = (cardId: string, leaf: TreeSymbol): boolean => facesOf(cardId).some(([, face]) => face.symbol === leaf);

export const earnsBonus = (pay: readonly string[], face: CardFace): boolean =>
  Boolean(face.bonus) && face.cost > 0 && pay.length === face.cost && pay.every((id) => hasLeaf(id, face.symbol));

/** Hares, toads and butterflies over a nettle share a place. Everything else needs an empty one. */
export function hasRoom(tree: PlantedTree, side: CardSlot, face: CardFace): boolean {
  const there = tree[side].map((card) => faceOf(card.defId, side));
  if (there.length === 0) return true;
  if (face.name === 'European Hare') return there.every((f) => f?.name === face.name);
  if (face.name === 'Common Toad') return there.length === 1 && there[0]?.name === face.name;
  return side === 'top' && face.tags.includes('Butterfly') && there.every((f) => f?.tags.includes('Butterfly'))
    && tree.bottom.some((card) => faceOf(card.defId, 'bottom')?.name === 'Stinging Nettle');
}

export const placesFor = (player: ForestPlayer, side: CardSlot, face: CardFace): PlantedTree[] =>
  player.forest.filter((tree) => hasRoom(tree, side, face));

/** Why this cannot be played now, or null. `free` leaves out the price. */
export function blockedBy(player: ForestPlayer, key: FaceKey, face: CardFace, free = false): string | null {
  if (key !== 'whole') {
    if (player.forest.length === 0) return 'You need a tree first';
    if (placesFor(player, key, face).length === 0) return `No tree has room ${{ top: 'on top', bottom: 'under it', left: 'on its left', right: 'on its right' }[key]}`;
  }
  const others = player.hand.length - 1;
  if (free || others >= face.cost) return null;
  return `It costs ${nCards(face.cost)}, and you have ${others === 0 ? 'no other card' : `only ${others} more`}`;
}

export const fitsStep = (step: Extract<ChoiceStep, { kind: 'free-play' }>, face: CardFace): boolean => {
  if (step.squeaker) return face.name === 'Squeaker';
  if ((step.filterKind === 'tree' || step.filterKind === 'sapling') && !face.tags.includes('Tree')) return false;
  if (step.filterKind === 'shrub' && !face.tags.includes('Shrub')) return false;
  if (step.filterKind === 'dweller' && (face.tags.includes('Tree') || face.tags.includes('Shrub'))) return false;
  return !step.filterTag || face.tags.includes(step.filterTag);
};

const canPlayFree = (player: ForestPlayer, step: Extract<ChoiceStep, { kind: 'free-play' }>): boolean =>
  player.hand.some((id) => facesOf(id).some(([key, face]) => fitsStep(step, face) && !blockedBy(player, key, face, true)));

/** False when there is nothing to choose from. */
export function canChoose(state: ForestShuffleState, step: ChoiceStep): boolean {
  const player = activePlayer(state);
  switch (step.kind) {
    case 'take-clearing-to-hand': return state.clearing.length > 0 && player.hand.length < HAND_LIMIT;
    case 'take-clearing-to-cave': return state.clearing.length > 0;
    case 'free-play': return canPlayFree(player, step);
    case 'mole-play': return player.hand.some((id) => facesOf(id).some(([key, face]) => !blockedBy(player, key, face)));
    default: return player.hand.length > 0;
  }
}

// Words ------------------------------------------------------------------------

export const nCards = (n: number): string => (n === 1 ? '1 card' : `${n} cards`);

const NO_ARTICLE = ['Blackberries', 'Digitalis', 'Edelweiss', 'Fireflies', 'Moss', 'Tree Ferns', 'Wild Strawberries'];
export const withArticle = (name: string): string =>
  (NO_ARTICLE.includes(name) ? name : `${/^(?!eu)[aeio]/i.test(name) ? 'an' : 'a'} ${name}`);

/** "Lynx / Raccoon" for a split card. */
export const cardName = (id: string): string => facesOf(id).map(([, face]) => face.name).join(' / ');
/** "an Oak", "a Lynx / Raccoon card". */
const aCard = (id: string): string => `${withArticle(cardName(id))}${facesOf(id).length > 1 ? ' card' : ''}`;

export const placeText = (side: CardSlot, tree: PlantedTree): string =>
  `${{ top: 'on top of', bottom: 'under', left: 'to the left of', right: 'to the right of' }[side]} ${isSapling(tree) ? 'a sapling' : `the ${treeName(tree)}`}`;

function tell(state: ForestShuffleState, player: ForestPlayer, text: string, more: Pick<ForestLogEntry, 'cards' | 'face'> = {}): void {
  state.log.push({ id: state.nextLogId++, turn: state.turn, playerId: player.id, playerName: player.name, text, ...more });
}

function tellAll(state: ForestShuffleState, text: string, more: Pick<ForestLogEntry, 'cards' | 'event' | 'n'> = {}): void {
  state.log.push({ id: state.nextLogId++, turn: state.turn, playerId: 'system', playerName: '', text, ...more });
}

const thanksTo = (step: ForestStep): string => (step.from ? ` thanks to the ${step.from}` : '');

// Things that happen -------------------------------------------------------------

function finishGame(state: ForestShuffleState): void {
  state.phase = 'finished';
  state.pending = [];
  state.extraTurns = 0;
  const scores = scoreForest(state);
  const best = Math.max(...scores.map((s) => s.total));
  state.winners = scores.filter((s) => s.total === best).map((s) => s.playerId);
}

const WINTER_TEXT = [
  'The first winter card came up. The third one ends the game',
  'The second winter card came up. One more, and the game is over at once',
  'The third winter card came up. The game is over',
];

/** The next card. A winter card on the way counts, and the third one ends the game: then there is no card. */
function fromDeck(state: ForestShuffleState): string | null {
  for (let id = state.deck.pop(); id !== undefined; id = state.deck.pop()) {
    if (!id.startsWith('WINTER:')) return id;
    state.winterCount += 1;
    tellAll(state, WINTER_TEXT[state.winterCount - 1], { event: 'winter', n: state.winterCount });
    if (state.winterCount >= 3) break;
  }
  finishGame(state);
  return null;
}

/** Draws up to `n` cards, but never more than the hand can hold. */
function drawCards(state: ForestShuffleState, player: ForestPlayer, n: number): number {
  let drawn = 0;
  while (drawn < n && player.hand.length < HAND_LIMIT) {
    const id = fromDeck(state);
    if (!id) break;
    player.hand.push(id);
    drawn += 1;
  }
  return drawn;
}

function intoCave(state: ForestShuffleState, player: ForestPlayer, ids: readonly string[]): void {
  player.caveCards.push(...ids);
  if (player.caveId !== 'supply' || ids.length === 0) return;
  const drawn = drawCards(state, player, ids.length);
  if (drawn > 0) tell(state, player, `drew ${nCards(drawn)} thanks to the Supply Cave`);
}

function drawAndTell(state: ForestShuffleState, player: ForestPlayer, n: number, step: ForestStep): void {
  if (n === 0) return;
  const drawn = drawCards(state, player, n);
  if (drawn > 0) tell(state, player, `drew ${nCards(drawn)}${thanksTo(step)}`);
  else if (state.phase === 'playing') tell(state, player, `drew nothing, because 10 cards in the hand are the most`);
}

/** One step that needs no decision. */
function run(state: ForestShuffleState, player: ForestPlayer, step: ForestStep): void {
  switch (step.kind) {
    case 'flip': {
      const id = fromDeck(state);
      if (!id) return;
      state.clearing.push(id);
      tellAll(state, `From the deck, ${aCard(id)} came into the clearing`, { cards: [id] });
      return;
    }
    case 'draw':
      drawAndTell(state, player, step.n, step);
      return;
    case 'draw-per':
      drawAndTell(state, player, step.per === 'Hare' ? census(player).hares : census(player).tag('Deer'), step);
      return;
    case 'another-turn':
      if (!step.withBat || census(player).tag('Bat') > 0) state.extraTurns += 1;
      else tell(state, player, `got no other turn: the ${step.from} needs a bat in the forest`);
      return;
    case 'bats-to-hand': {
      const bats = state.clearing.filter((id) => facesOf(id).some(([, face]) => face.tags.includes('Bat'))).slice(0, HAND_LIMIT - player.hand.length);
      if (bats.length === 0) return;
      take(state.clearing, bats);
      player.hand.push(...bats);
      tell(state, player, `took ${bats.length === 1 ? 'a bat' : `${bats.length} bats`} from the clearing${thanksTo(step)}`, { cards: bats });
      return;
    }
    case 'clearing-to-cave': {
      const { tags } = step;
      const swept = tags ? state.clearing.filter((id) => facesOf(id).some(([, face]) => face.tags.some((t) => tags.includes(t)))) : [...state.clearing];
      if (swept.length === 0) return;
      take(state.clearing, swept);
      tell(state, player, `put ${nCards(swept.length)} from the clearing into the cave${thanksTo(step)}`);
      intoCave(state, player, swept);
      return;
    }
    case 'empty-clearing':
      if (state.clearing.length === 0) return;
      tell(state, player, `emptied the clearing${thanksTo(step)}: ${nCards(state.clearing.length)} left the game`);
      state.removed.push(...state.clearing);
      state.clearing = [];
  }
}

/** The step in front is done. What came of it happens now. */
function finishStep(state: ForestShuffleState): void {
  const step = state.pending.shift();
  if (step && isChoice(step) && step.later) state.pending.unshift(...step.later);
}

/** Goes on until somebody has to decide something. */
function advance(state: ForestShuffleState): void {
  const player = activePlayer(state);
  while (state.phase === 'playing' && state.pending.length > 0) {
    const step = state.pending[0];
    if (isChoice(step)) {
      if (canChoose(state, step)) return;
      if (!step.used) tell(state, player, `could not use the ${step.from ?? 'card'}: ${nothingToChoose(state, step)}`);
      finishStep(state);
    } else {
      state.pending.shift();
      run(state, player, step);
    }
  }
  if (state.phase === 'playing') endTurn(state);
}

/** What a free card has to be, in words. */
const FREE_WORDS: Partial<Record<string, string>> = {
  Paw: 'pawed animal', Deer: 'deer', Bat: 'bat', Bird: 'bird', Insect: 'insect', Butterfly: 'butterfly', Amphibian: 'amphibian', Plant: 'plant', Alps: 'card from the Alps',
};
export const freeWord = (step: Extract<ChoiceStep, { kind: 'free-play' }>): string => (step.squeaker ? 'Squeaker' : FREE_WORDS[step.filterTag ?? ''] ?? 'card');

function nothingToChoose(state: ForestShuffleState, step: ChoiceStep): string {
  if (step.kind === 'take-clearing-to-hand' && state.clearing.length > 0) return 'the hand is full';
  if (step.kind === 'take-clearing-to-hand' || step.kind === 'take-clearing-to-cave') return 'the clearing is empty';
  return step.kind === 'free-play' ? `no ${freeWord(step)} in the hand that fits` : 'no card in the hand for it';
}

function endTurn(state: ForestShuffleState): void {
  if (state.clearing.length >= CLEARING_LIMIT) {
    const n = state.clearing.length;
    state.removed.push(...state.clearing);
    state.clearing = [];
    tellAll(state, `The clearing had ${n} cards, so all of them left the game`, { event: 'clearing', n });
  }
  state.drawsThisTurn = 0;
  state.turnUid = state.nextUid;
  state.again = state.extraTurns > 0;
  if (state.again) {
    state.extraTurns -= 1;
    tell(state, activePlayer(state), ANOTHER_TURN);
    return;
  }
  state.activePlayerIndex = (state.activePlayerIndex + 1) % state.players.length;
  state.turn += 1;
}

// A turn -------------------------------------------------------------------------

/** Takes one copy of each of these cards out of a pile. */
function take(pile: string[], ids: readonly string[]): void {
  for (const id of ids) {
    const at = pile.indexOf(id);
    if (at < 0) throw new Error('This card is not there anymore.');
    pile.splice(at, 1);
  }
}

const plant = (state: ForestShuffleState, player: ForestPlayer, defId: string): PlantedTree => {
  const tree: PlantedTree = { uid: `t${state.nextUid++}`, defId, top: [], bottom: [], left: [], right: [] };
  player.forest.push(tree);
  return tree;
};

/** Mushrooms start to work on the player's next turn, shrubs and the Black Trumpet with the next card. */
function drawsFor(state: ForestShuffleState, player: ForestPlayer, uid: string, key: FaceKey, tags: readonly string[], onTree: boolean): ForestStep[] {
  const early = (other: string) => Number(other.slice(1)) < (state.turnUid ?? Infinity);
  const helpers = [
    ...player.forest.flatMap((t) => ({ uid: t.uid, face: faceOf(t.defId, 'whole') })),
    ...dwellersOf(player.forest).filter((d) => d.face.name === 'Black Trumpet' || early(d.uid)),
  ].filter((h) => h.uid !== uid && h.face?.drawsOn && ((onTree && h.face.drawsOn === key) || tags.includes(h.face.drawsOn)));
  const names = helpers.map((h) => h.face!.name);
  return [...new Set(names)].map((from) => ({ kind: 'draw', n: names.filter((n) => n === from).length, from }));
}

const named = (steps: readonly ForestStep[] | undefined, from: string): ForestStep[] => (steps ?? []).map((step) => ({ ...step, from }));

/** Puts a card into the forest and returns what happens because of it, in the printed order. */
function place(state: ForestShuffleState, player: ForestPlayer, id: string, key: FaceKey, tree: PlantedTree | null, use: { effect: boolean; bonus: boolean }): ForestStep[] {
  const face = faceOf(id, key)!;
  let uid: string;
  if (tree && key !== 'whole') {
    uid = `a${state.nextUid++}`;
    tree[key].push({ uid, defId: id });
  } else {
    uid = plant(state, player, id).uid;
  }
  return [
    ...(face.tags.includes('Tree') ? [{ kind: 'flip' } as const] : []),
    ...drawsFor(state, player, uid, key, face.tags, Boolean(tree && !isShrub(tree))),
    ...(use.effect ? named(face.effect, face.name) : []),
    ...(use.bonus ? named(face.bonus, face.name) : []),
  ];
}

function plantSaplings(state: ForestShuffleState, player: ForestPlayer, ids: readonly string[]): ForestStep[] {
  take(player.hand, ids);
  const uids = ids.map(() => plant(state, player, 'sapling').uid);
  return [...uids.map(() => ({ kind: 'flip' }) as const), ...uids.flatMap((uid) => drawsFor(state, player, uid, 'whole', ['Tree'], false))];
}

function faceToPlay(id: string, key: FaceKey): CardFace {
  const face = faceOf(id, key);
  if (!face) throw new Error('This card has no such side.');
  return face;
}

function treeToUse(player: ForestPlayer, key: FaceKey, uid: string | undefined, face: CardFace): PlantedTree | null {
  if (key === 'whole') return null;
  const tree = player.forest.find((t) => t.uid === uid);
  if (!tree) throw new Error('Choose a tree for it first.');
  if (!hasRoom(tree, key, face)) throw new Error('There is no room at this place.');
  return tree;
}

const howPlayed = (face: CardFace, key: FaceKey, tree: PlantedTree | null): string =>
  (tree && key !== 'whole' ? `played ${withArticle(face.name)} ${placeText(key, tree)}` : `planted ${withArticle(face.name)}`);

/** Draw two cards, play a card, or a sapling. */
function takeTurn(state: ForestShuffleState, player: ForestPlayer, action: ForestAction): void {
  if (action.type === 'draw-deck' || action.type === 'draw-clearing') {
    if (player.hand.length >= HAND_LIMIT) throw new Error('Your hand is full: 10 cards are the most.');
    if (action.type === 'draw-deck') {
      if (drawCards(state, player, 1) === 0) return;
      tell(state, player, state.drawsThisTurn ? 'drew a second card' : 'drew a card');
    } else {
      take(state.clearing, [action.card]);
      player.hand.push(action.card);
      tell(state, player, `took ${aCard(action.card)} from the clearing`, { cards: [action.card] });
    }
    state.drawsThisTurn += 1;
    if (state.drawsThisTurn >= 2 || player.hand.length >= HAND_LIMIT) endTurn(state);
    return;
  }
  if (state.drawsThisTurn > 0) throw new Error('Take your second card first.');
  if (action.type === 'sapling') {
    state.pending.push(...plantSaplings(state, player, [action.card]));
    tell(state, player, 'planted a sapling');
    advance(state);
    return;
  }
  if (action.type !== 'play') throw new Error('That does not work now.');
  state.pending.push(...playPaid(state, player, action));
  advance(state);
}

function playPaid(state: ForestShuffleState, player: ForestPlayer, action: Extract<ForestAction, { type: 'play' }>): ForestStep[] {
  const face = faceToPlay(action.card, action.face);
  if (action.pay.length !== face.cost) throw new Error(`It costs ${nCards(face.cost)}.`);
  const tree = treeToUse(player, action.face, action.tree, face);
  take(player.hand, [action.card, ...action.pay]);
  state.clearing.push(...action.pay);
  const bonus = earnsBonus(action.pay, face);
  tell(state, player, `${howPlayed(face, action.face, tree)}${bonus ? WITH_BONUS : ''}`, { cards: [action.card], face: action.face });
  if (bonus && player.caveId === 'smugglers') {
    intoCave(state, player, [state.clearing.pop()!]);
    tell(state, player, 'put one of the paid cards into the Smugglers’ Cave');
  }
  return place(state, player, action.card, action.face, tree, { effect: true, bonus });
}

/** Something a played card lets the player do. */
function takeChoice(state: ForestShuffleState, player: ForestPlayer, step: ChoiceStep, action: ForestAction): void {
  if (action.type === 'done') {
    finishStep(state);
  } else if (step.kind === 'mole-play' && action.type === 'play') {
    step.used = true;
    step.later = [...(step.later ?? []), ...playPaid(state, player, action)];
  } else if (step.kind === 'free-play' && action.type === 'free-play') {
    const face = faceToPlay(action.card, action.face);
    if (!fitsStep(step, face)) throw new Error(`It has to be ${withArticle(freeWord(step))}.`);
    const tree = treeToUse(player, action.face, action.tree, face);
    take(player.hand, [action.card]);
    tell(state, player, `${howPlayed(face, action.face, tree)} for free`, { cards: [action.card], face: action.face });
    step.used = true;
    step.later = [...(step.later ?? []), ...place(state, player, action.card, action.face, tree, { effect: false, bonus: false })];
    step.remaining -= 1;
    if (step.remaining <= 0) finishStep(state);
  } else if (step.kind === 'play-saplings' && action.type === 'saplings') {
    if (action.cards.length > 0) {
      step.used = true;
      step.later = plantSaplings(state, player, action.cards);
      tell(state, player, action.cards.length === 1 ? 'planted a sapling' : `planted ${action.cards.length} saplings`);
    }
    finishStep(state);
  } else if (step.kind === 'tuck-hand-to-cave' && action.type === 'to-cave') {
    finishStep(state);
    if (action.cards.length > 0) {
      take(player.hand, action.cards);
      tell(state, player, `put ${nCards(action.cards.length)} from the hand into the cave`);
      intoCave(state, player, action.cards);
      if (state.phase === 'playing') drawAndTell(state, player, action.cards.length, step);
    }
  } else if ((step.kind === 'take-clearing-to-hand' || step.kind === 'take-clearing-to-cave') && action.type === 'take') {
    const cave = step.kind === 'take-clearing-to-cave';
    take(state.clearing, [action.card]);
    step.used = true;
    step.remaining -= 1;
    if (step.remaining <= 0) finishStep(state);
    tell(state, player, cave ? `put ${aCard(action.card)} into the cave` : `took ${aCard(action.card)} from the clearing`, { cards: [action.card] });
    if (cave) intoCave(state, player, [action.card]);
    else player.hand.push(action.card);
  } else {
    throw new Error('Finish what your last card lets you do first.');
  }
  advance(state);
}

/** Who sits on a seat can change at any time, also in the middle of a turn. */
function changeSeat(state: ForestShuffleState, action: Extract<ForestAction, { type: 'stand-in' | 'take-over' }>): void {
  const player = state.players.find((p) => p.id === action.playerId);
  if (!player) throw new Error('There is no such seat.');
  const others = state.players.filter((p) => p !== player).map((p) => p.name);
  if (action.type === 'stand-in') {
    if (action.on ? player.isAi : !player.standIn) return;
    player.isAi = action.on;
    player.standIn = action.on || undefined;
    tellAll(state, action.on ? `The computer plays for ${player.name} now` : `${player.name} plays again`);
    return;
  }
  if (!player.isAi) throw new Error('Somebody plays there already.');
  const before = player.name;
  player.isAi = false;
  player.standIn = undefined;
  player.name = distinctNames([...others, action.name.trim() || before])[others.length];
  tellAll(state, player.name === before ? `${player.name} plays now` : `${player.name} plays for ${before} now`);
}

export function applyForestAction(prev: ForestShuffleState, action: ForestAction): ForestShuffleState {
  if (prev.phase !== 'playing') throw new Error('The game is over.');
  const state: ForestShuffleState = JSON.parse(JSON.stringify(prev));
  if (action.type === 'stand-in' || action.type === 'take-over') {
    changeSeat(state, action);
  } else {
    const player = activePlayer(state);
    const step = choiceNow(state);
    if (step) takeChoice(state, player, step, action);
    else takeTurn(state, player, action);
  }
  if (state.log.length > LOG_LENGTH) state.log.splice(0, state.log.length - LOG_LENGTH);
  return state;
}

// The start ------------------------------------------------------------------------

export function createForestShuffleGame(seats: readonly ForestSeatConfig[], seed: number, expansions: ForestExpansions = NO_EXPANSIONS): ForestShuffleState {
  if (seats.length < 2 || seats.length > 5) throw new Error('Forest Shuffle is for 2 to 5 players.');
  const rng = createSeededRng(seed).next;
  const used = FOREST_CARDS.filter((card) => card.expansion === 'base' || expansions[card.expansion]);
  const removed = REMOVED[Number(expansions.alpine) + Number(expansions.woodland)][seats.length as 2 | 3 | 4 | 5];
  const pool = shuffleArray(used.flatMap((card) => Array.from({ length: card.count }, () => card.id)), rng).slice(removed);
  const caves = expansions.collectorsCaves ? shuffleArray(CAVE_DEFS.filter((c) => c.id !== 'standard').map((c) => c.id), rng) : [];
  const players = seats.map((seat, i): ForestPlayer => ({
    id: seat.id, name: seat.name, color: seat.color, isAi: seat.isAi, aiDifficulty: seat.aiDifficulty,
    caveId: caves[i] ?? 'standard', caveCards: [], hand: pool.splice(0, 6), forest: [],
  }));
  // The last third holds two winter cards, and the third one lies on top of it.
  const third = Math.floor(pool.length / 3);
  const deck = [...shuffleArray([...pool.slice(third * 2), 'WINTER:0', 'WINTER:1'], rng), 'WINTER:2', ...pool.slice(0, third * 2)];
  const state: ForestShuffleState = {
    seed, nextUid: 1, nextLogId: 1, expansions, players, activePlayerIndex: 0, turn: 1, deck, clearing: [], removed: [],
    winterCount: 0, drawsThisTurn: 0, extraTurns: 0, turnUid: 1, pending: [], phase: 'playing', winners: [], log: [],
  };
  tellAll(state, `Everybody got 6 cards. The deck has ${deck.length}, and three of them are winter cards`);
  return state;
}

