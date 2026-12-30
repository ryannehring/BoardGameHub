import { useState } from 'react';
import { faceOf } from './data';
import { HAND_LIMIT, blockedBy, choiceNow, earnsBonus, fitsStep, freeWord, hasLeaf, placesFor, withArticle } from './engine';
import { gainOf } from './scoring';
import type { Draft } from './tell';
import type { CardFace, ChoiceStep, FaceKey, ForestAction, ForestPlayer, ForestShuffleState } from './types';

/** The same card can be in a pile more than once, so its place among its copies names it. */
export interface PileCard {
  key: string;
  id: string;
}

export const pileOf = (ids: readonly string[]): PileCard[] => {
  const copies = new Map<string, number>();
  return ids.map((id) => {
    const n = (copies.get(id) ?? 0) + 1;
    copies.set(id, n);
    return { id, key: `${id}#${n}` };
  });
};
export const idOf = (key: string): string => key.slice(0, key.lastIndexOf('#'));

interface Choice {
  /** What this player wants to play. */
  play: { key: string; face: FaceKey } | null;
  marked: readonly string[];
}
const NOTHING: Choice = { play: null, marked: [] };

/** Cards to mark: to pay with, or for the effect that waits. */
interface Marking {
  zone: 'hand' | 'clearing';
  most: number;
}

const markingFor = (step: ChoiceStep | null, hand: number): Marking | null => {
  switch (step?.kind) {
    case 'tuck-hand-to-cave':
    case 'play-saplings': return { zone: 'hand', most: Infinity };
    case 'take-clearing-to-hand': return { zone: 'clearing', most: Math.min(step.remaining, HAND_LIMIT - hand) };
    case 'take-clearing-to-cave': return { zone: 'clearing', most: step.remaining };
    default: return null;
  }
};

const UNFINISHED = 'First finish your last card';

/**
 * What this player is about to do: which card, paid with what, at which tree. It is over as soon as the
 * table moves on, so nothing of it can be left for the next turn.
 */
export function usePlay(state: ForestShuffleState, me: ForestPlayer | null, mine: boolean, act: (...actions: ForestAction[]) => void) {
  const moment = JSON.stringify([mine, state.turn, state.again, state.nextUid, state.drawsThisTurn, state.pending[0], state.clearing, me?.hand]);
  const [made, setMade] = useState({ moment, choice: NOTHING });
  const choice = made.moment === moment ? made.choice : NOTHING;
  const choose = (next: Choice) => setMade({ moment, choice: next });

  const step = mine ? choiceNow(state) : null;
  const hand = me?.hand ?? [];
  const id = choice.play && idOf(choice.play.key);
  const face = choice.play && faceOf(id!, choice.play.face);
  const play = choice.play && face ? { ...choice.play, id: id!, card: face, free: step?.kind === 'free-play' } : null;
  const price = play && !play.free ? play.card.cost : 0;
  const paid = play !== null && choice.marked.length === price;
  const marking: Marking | null = play ? (price > 0 ? { zone: 'hand', most: price } : null) : markingFor(step, hand.length);
  const marked = choice.marked.map(idOf);

  /** Why this half cannot be played now, or null. */
  const whyNot = (card: CardFace, key: FaceKey): string | null => {
    if (!me || !mine) return 'It is not your turn';
    if (step?.kind === 'free-play') return fitsStep(step, card) ? blockedBy(me, key, card, true) : `Only ${withArticle(freeWord(step))} is free now`;
    if (step && step.kind !== 'mole-play') return UNFINISHED;
    if (state.drawsThisTurn > 0) return 'First take your second card';
    return blockedBy(me, key, card);
  };

  const commit = (card: string, key: FaceKey, tree?: string) => act(step?.kind === 'free-play' ? { type: 'free-play', card, face: key, tree } : { type: 'play', card, face: key, tree, pay: marked });

  return {
    step,
    /** What the last card brings once this step is done. */
    after: step ? state.pending.slice(1).filter(({ kind }) => kind !== 'flip') : [],
    play, price, paid, marking, marked: choice.marked, whyNot,
    /** For the line that says what to do. */
    draft: { play: play && { id: play.id, face: play.face, free: play.free }, marked: choice.marked.length } satisfies Draft,
    /** The payment earns the bonus. */
    bonus: play !== null && paid && earnsBonus(marked, play.card),
    /** Enough cards with the right leaf are there for the bonus. */
    bonusPossible: Boolean(play?.card.bonus) && price > 0
      && hand.filter((other) => hasLeaf(other, play!.card.symbol)).length - Number(hasLeaf(play!.id, play!.card.symbol)) >= price,
    /** Trees with room for the card, and the points it would bring there. */
    places: me && play && paid && play.face !== 'whole'
      ? new Map(placesFor(me, play.face, play.card).map((tree) => [tree.uid, gainOf(state, me, play.id, play.face, tree)]))
      : null,
    mine,
    /** A sapling is a whole turn. */
    canPlantSapling: mine && !step && state.drawsThisTurn === 0,
    /** Why this player cannot take a card now, or null. */
    whyNotTake: play ? 'First play your card, or cancel' : step ? UNFINISHED : hand.length >= HAND_LIMIT ? 'Your hand is full' : null,
    /** From the clearing, or without a name the next one of the deck. */
    take: (card?: string) => act(card ? { type: 'draw-clearing', card } : { type: 'draw-deck' }),
    start: (key: string, faceKey: FaceKey) => {
      const free = step?.kind === 'free-play' || faceOf(idOf(key), faceKey)!.cost === 0;
      if (free && faceKey === 'whole') commit(idOf(key), faceKey);
      else choose({ play: { key, face: faceKey }, marked: [] });
    },
    /** With as many marks as there can be, the first one moves on. */
    mark: (key: string) => {
      if (choice.marked.includes(key)) {
        choose({ ...choice, marked: choice.marked.filter((k) => k !== key) });
        return;
      }
      const most = marking?.most ?? 1;
      if (most <= 0) return;
      choose({ ...choice, marked: [...choice.marked, key].slice(-most) });
    },
    placeAt: (tree?: string) => { if (play) commit(play.id, play.face, tree); },
    plantSapling: (key: string) => act({ type: 'sapling', card: idOf(key) }),
    /** Uses the marked cards for the effect that waits. */
    useMarked: () => {
      if (step?.kind === 'tuck-hand-to-cave') act({ type: 'to-cave', cards: marked });
      else if (step?.kind === 'play-saplings') act({ type: 'saplings', cards: marked });
      else act(...marked.map((card) => ({ type: 'take', card }) as const));
    },
    done: () => act({ type: 'done' }),
    cancel: () => choose(NOTHING),
  };
}
export type Play = ReturnType<typeof usePlay>;
