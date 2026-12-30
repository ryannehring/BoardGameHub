import { createSeededRng } from '../../hub/random';
import { faceOf, facesOf } from './data';
import { HAND_LIMIT, activePlayer, applyForestAction, blockedBy, choiceNow, earnsBonus, fitsStep, hasLeaf, placesFor } from './engine';
import { SIDES, census, rivalsOf, scorePlayer, treeName, withCard, type Rivals } from './scoring';
import type { CardFace, ChoiceStep, FaceKey, ForestAction, ForestPlayer, ForestShuffleState, ForestStep, PlantedTree } from './types';

/*
 * The computer weighs every card it could play in points: what the forest is worth with it, what it brings
 * (cards, another turn), what may still come of it, and what it costs. The strong one plans ahead and pays
 * with the leaves that bring the bonus. The easy one plays much by chance, like somebody at their first game.
 */

const A_CARD = 1.1;
const A_TURN = 3;

/** Cards that score little at first and more as the forest grows. */
const PROMISE: Readonly<Record<string, number>> = {
  Beech: 3, Oak: 3, 'Horse Chestnut': 2.5, Sycamore: 3, 'Silver Fir': 4, Lynx: 4, 'Wild Boar': 4, 'Wild Boar (♀)': 4, Wolf: 4, 'Roe Deer': 2, 'Red Deer': 2,
  'Beech Marten': 4, 'European Hare': 2, 'Mountain Hare': 2, 'Red Fox': 2, Fireflies: 3, 'Fire Salamander': 2, 'Common Toad': 2, 'Tree Frog': 1, 'Tree Ferns': 3,
  Moss: 4, 'Wild Strawberries': 2, Squeaker: 1.5, Goshawk: 2, 'Fallow Deer': 2, Digitalis: 2, 'Barn Owl': 2, 'Golden Eagle': 2, 'Stone Pine': 3,
};
const promiseOf = (face: CardFace): number =>
  (face.drawsOn ? 5 : 0) + (face.tags.includes('Butterfly') || face.tags.includes('Bat') ? 2 : 0) + (PROMISE[face.name] ?? 0);

interface Mind {
  state: ForestShuffleState;
  player: ForestPlayer;
  rivals: Rivals;
  points: number;
  /** How much of the game is left, from 1 to 0. */
  ahead: number;
  sharp: boolean;
  rough: () => number;
  /** What it has weighed already. */
  known: Map<string, Play[]>;
}

interface Play {
  card: string;
  key: FaceKey;
  face: CardFace;
  tree?: string;
  /** In points, before the price. */
  worth: number;
}

function stepWorth({ state, player }: Mind, step: ForestStep, hand: number): number {
  const room = Math.max(0, HAND_LIMIT - hand);
  const own = census(player);
  switch (step.kind) {
    case 'draw': return Math.min(step.n, room) * A_CARD;
    case 'draw-per': return Math.min(step.per === 'Hare' ? own.hares : own.tag('Deer'), room) * A_CARD;
    case 'another-turn': return !step.withBat || own.tag('Bat') > 0 ? A_TURN : 0;
    case 'free-play': return player.hand.some((id) => facesOf(id).some(([key, face]) => fitsStep(step, face) && !blockedBy(player, key, face, true))) ? 3 : 0;
    case 'clearing-to-cave': return state.clearing.filter((id) => !step.tags || facesOf(id).some(([, f]) => f.tags.some((t) => step.tags!.includes(t)))).length;
    case 'take-clearing-to-cave': return Math.min(step.remaining, state.clearing.length + 1);
    case 'take-clearing-to-hand': return 1.4;
    case 'bats-to-hand': return state.clearing.filter((id) => facesOf(id).some(([, f]) => f.tags.includes('Bat'))).length * A_CARD;
    case 'tuck-hand-to-cave': return 0.8 * hand;
    default: return 1.5;
  }
}

/** Trees that make no difference to each other count as one place. */
function differentPlaces(player: ForestPlayer, key: FaceKey, face: CardFace): PlantedTree[] {
  if (key === 'whole') return [];
  const seen = new Set<string>();
  return placesFor(player, key, face).filter((tree) => {
    const sort = `${treeName(tree)} ${SIDES.map((s) => `${tree[s].length}${tree[s].some((c) => faceOf(c.defId, s)?.tags.includes('Bat')) ? 'b' : ''}`)}`;
    return !seen.has(sort) && Boolean(seen.add(sort));
  });
}

/** Every way to play this card, each at its best place. */
function playsOf(mind: Mind, card: string, free: boolean): Play[] {
  const known = mind.known.get(`${card} ${free}`);
  if (known) return known;
  const { player, rivals, points } = mind;
  const plays = facesOf(card).flatMap(([key, face]): Play[] => {
    if (blockedBy(player, key, face, true)) return [];
    const at = differentPlaces(player, key, face).map((tree) => ({ tree, worth: scorePlayer(withCard(player, card, key, tree), rivals).total - points }));
    const best = at.length > 0 ? at.reduce((a, b) => (b.worth > a.worth ? b : a)) : null;
    const gain = best ? best.worth : scorePlayer(withCard(player, card, key), rivals).total - points;
    let worth = mind.sharp ? gain + 0.5 * promiseOf(face) * mind.ahead : 0.05 * gain;
    if (key === 'whole') worth += player.forest.length < 2 ? 5 : player.forest.length < 6 ? 2.5 * mind.ahead : 1;
    if (!free) for (const step of face.effect ?? []) worth += stepWorth(mind, step, player.hand.length - 1 - face.cost);
    return [{ card, key, face, tree: best?.tree.uid, worth: worth + mind.rough() }];
  });
  mind.known.set(`${card} ${free}`, plays);
  return plays;
}

/** What a card is good for as long as it stays in the hand. */
const keepWorth = (mind: Mind, card: string): number => Math.max(0.6, ...playsOf(mind, card, false).map((p) => 0.6 * (p.worth - p.face.cost * A_CARD)));

/** The cheapest way to pay, or one that brings the bonus when that is worth more. */
function payFor(mind: Mind, play: Play, keep: ReadonlyMap<string, number>): { pay: string[]; net: number } | null {
  const others = [...mind.player.hand];
  others.splice(others.indexOf(play.card), 1);
  if (others.length < play.face.cost) return null;
  const cheapest = (from: string[]) => [...from].sort((a, b) => keep.get(a)! - keep.get(b)!).slice(0, play.face.cost);
  const price = (pay: string[]) => pay.reduce((sum, id) => sum + keep.get(id)!, 0);
  const plain = cheapest(others);
  const options = [plain];
  const matching = others.filter((id) => hasLeaf(id, play.face.symbol));
  if (mind.sharp && play.face.bonus && play.face.cost > 0 && matching.length >= play.face.cost) options.push(cheapest(matching));
  return options
    .map((pay) => ({
      pay,
      net: play.worth - price(pay) + (earnsBonus(pay, play.face) ? play.face.bonus!.reduce((sum, step) => sum + stepWorth(mind, step, mind.player.hand.length - 1 - pay.length), 0) : 0),
    }))
    .reduce((a, b) => (b.net > a.net ? b : a));
}

function think(state: ForestShuffleState): Mind {
  const player = activePlayer(state);
  // For somebody who is away it does its best.
  const sharp = player.aiDifficulty === 'sharp' || Boolean(player.standIn);
  const rivals = rivalsOf(state, player.id);
  const rng = createSeededRng(state.seed + state.nextLogId * 7919).next;
  const start = 158 - 6 * state.players.length;
  return {
    known: new Map(), state, player, rivals, sharp, points: scorePlayer(player, rivals).total, ahead: Math.min(1, state.deck.length / start),
    rough: sharp ? () => 0 : () => rng() * 14 - 7,
  };
}

function bestPaid(mind: Mind): { action: ForestAction; net: number } | null {
  const hand = [...new Set(mind.player.hand)];
  const keep = new Map(hand.map((id) => [id, keepWorth(mind, id)]));
  let best: { action: ForestAction; net: number } | null = null;
  for (const id of hand) {
    for (const play of playsOf(mind, id, false)) {
      const paid = payFor(mind, play, keep);
      if (!paid || (best && paid.net <= best.net)) continue;
      best = { action: { type: 'play', card: id, face: play.key, tree: play.tree, pay: paid.pay }, net: paid.net };
    }
  }
  return best;
}

const least = (mind: Mind, cards: readonly string[]): string[] =>
  [...cards].map((id) => ({ id, keep: keepWorth(mind, id) })).sort((a, b) => a.keep - b.keep).map((c) => c.id);

function choose(mind: Mind, step: ChoiceStep): ForestAction {
  const { state, player } = mind;
  switch (step.kind) {
    case 'take-clearing-to-hand': return { type: 'take', card: least(mind, state.clearing).at(-1)! };
    case 'take-clearing-to-cave': return { type: 'take', card: state.clearing[0] };
    case 'tuck-hand-to-cave': return { type: 'to-cave', cards: player.hand.filter((id) => keepWorth(mind, id) < (mind.sharp ? 1.9 : 0.8)) };
    case 'play-saplings': return { type: 'saplings', cards: least(mind, player.hand).slice(0, Math.min(3, Math.max(1, player.hand.length - 3))) };
    case 'free-play': {
      const fitting = player.hand.flatMap((id) => playsOf(mind, id, true)).filter((p) => fitsStep(step, p.face));
      if (fitting.length === 0) return { type: 'done' };
      const best = fitting.reduce((a, b) => (b.worth > a.worth ? b : a));
      return best.worth > 0.3 ? { type: 'free-play', card: best.card, face: best.key, tree: best.tree } : { type: 'done' };
    }
    case 'mole-play': {
      const best = bestPaid(mind);
      return best && best.net > 0.5 ? best.action : { type: 'done' };
    }
  }
}

function draw(mind: Mind): ForestAction {
  const best = least(mind, mind.state.clearing).at(-1);
  return best && keepWorth(mind, best) > 1.6 ? { type: 'draw-clearing', card: best } : { type: 'draw-deck' };
}

export function chooseForestAction(state: ForestShuffleState): ForestAction {
  const mind = think(state);
  const { player } = mind;
  const step = choiceNow(state);
  if (step) return choose(mind, step);
  if (state.drawsThisTurn > 0) return draw(mind);

  const best = bestPaid(mind);
  const room = HAND_LIMIT - player.hand.length;
  const drawing = Math.min(2, room) * A_CARD + (player.hand.length < 4 ? (mind.sharp ? 3.5 : 1) : 0);
  if (best && best.net > drawing) return best.action;
  if (room > 0 && (player.forest.length > 0 || player.hand.length < 7)) return draw(mind);
  return best && best.net > 0 ? best.action : { type: 'sapling', card: least(mind, player.hand)[0] };
}

/** One move of the computer. If its idea is not allowed, it does something simple instead of standing still. */
export function playComputer(state: ForestShuffleState): ForestShuffleState {
  const hand = activePlayer(state).hand;
  const ideas: (() => ForestAction)[] = [
    () => chooseForestAction(state),
    ...(choiceNow(state) ? [() => ({ type: 'done' }) as const] : [() => ({ type: 'draw-deck' }) as const, () => ({ type: 'sapling', card: hand[0] }) as const]),
  ];
  for (const idea of ideas) {
    try {
      return applyForestAction(state, idea());
    } catch {
      // The next idea is simpler.
    }
  }
  return state;
}
