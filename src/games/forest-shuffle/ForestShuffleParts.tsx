import React, { useRef } from 'react';
import { Snowflake } from 'lucide-react';
import { useGlide } from '../../hub/useGlide';
import { badgeFit } from '../../hub/words';
import { FS_ASSETS } from './assets';
import { faceOf, facesOf } from './data';
import { CLEARING_LIMIT, HAND_LIMIT, cardName, fitsStep, hasLeaf, nCards } from './engine';
import type { Look } from './ForestShuffleSheets';
import { CardPicture, CardTile, Leaf } from './pieces';
import type { ForestScore } from './scoring';
import { POINT_KINDS, isFlip, leavesText, markedText, pointsWord, stepsText } from './tell';
import type { FaceKey, ForestPlayer, ForestShuffleState } from './types';
import { pileOf, type Play } from './usePlay';

/* The parts of the table. A phone shows one after the other, a laptop all at once. */

/** Three snowflakes: how near the end is. */
export const WinterPill: React.FC<{ n: number; onOpen: () => void }> = ({ n, onOpen }) => (
  <button type="button" className="fs-winter-pill" data-near={n === 2 || undefined} onClick={onOpen} aria-label={`Winter cards: ${n} of 3. What does that mean?`}>
    {[0, 1, 2].map((i) => <Snowflake key={i} size={17} data-on={i < n || undefined} aria-hidden="true" />)}
  </button>
);

/** Whose hand a card has just come from. */
const lastPlayer = (state: ForestShuffleState): string | undefined => [...state.log].reverse().find((entry) => entry.face)?.playerId;

export const Clearing: React.FC<{ state: ForestShuffleState; play: Play; hold: boolean; onLook: (look: Look) => void }> = ({ state, play, hold, onLook }) => {
  const root = useRef<HTMLUListElement>(null);
  useGlide(root, state.seed, { hold });
  const { clearing, deck, drawsThisTurn } = state;
  const marks = play.marking?.zone === 'clearing';
  const canDraw = play.mine && play.whyNotTake === null;
  const flipped = state.log.slice(-8).filter(isFlip).flatMap((entry) => entry.cards!);
  return (
    <section className="fs-clearing" data-marks={marks || undefined} style={{ '--art': `url(${FS_ASSETS.clearingBoard})` } as React.CSSProperties} data-glide-spot="clearing">
      <button type="button" className="fs-deck" onClick={() => play.take()} disabled={!canDraw}>
        <img src={FS_ASSETS.cardBack} alt="" draggable={false} data-glide-spot="deck" />
        <span>
          <b>{canDraw ? (drawsThisTurn > 0 ? 'Draw the second card' : 'Draw a card') : 'The deck'}</b>
          <small>{play.mine && !marks && play.whyNotTake ? play.whyNotTake : `${nCards(deck.length)} left`}</small>
        </span>
      </button>
      <ul ref={root} className="fs-cards" data-many={clearing.length > 6 || undefined}>
        {clearing.length === 0 && <li className="fs-empty">There are no open cards in the clearing. Cards that people pay with come here.</li>}
        {pileOf(clearing).map(({ key, id }) => (
          <CardTile
            key={key} id={id} glide={key} glideFrom={flipped.includes(id) ? 'deck' : `seat-${lastPlayer(state)}`} marked={marks ? play.marked.includes(key) : undefined}
            onTap={() => (marks ? play.mark(key) : onLook({ zone: 'clearing', key }))} onLook={() => onLook({ zone: 'clearing', key })}
          />
        ))}
      </ul>
      {clearing.length >= CLEARING_LIMIT - 3 && <p className="fs-full">{clearing.length} open cards. With {CLEARING_LIMIT} at the end of a turn, all of them leave the game.</p>}
    </section>
  );
};

export const Hand: React.FC<{
  state: ForestShuffleState;
  me: ForestPlayer;
  play: Play;
  /** Cards that have just come. */
  fresh: readonly string[];
  hold: boolean;
  numbered?: boolean;
  onLook: (look: Look) => void;
}> = ({ state, me, play, fresh, hold, numbered, onLook }) => {
  const root = useRef<HTMLUListElement>(null);
  useGlide(root, `${state.seed}-${me.id}`, { hold });
  const marks = play.marking?.zone === 'hand';
  const choosing = play.step?.kind === 'free-play' && !play.play ? play.step : null;
  const leaf = play.play && play.bonusPossible ? play.play.card.symbol : null;
  const open = state.log.slice(-4).flatMap((entry) => (entry.playerId === me.id && !entry.face ? entry.cards ?? [] : []));
  return (
    <ul ref={root} className="fs-cards fs-hand" data-many={me.hand.length > 6 || undefined} data-glide-spot={`seat-${me.id}`}>
      {me.hand.length === 0 && <li className="fs-empty">You have no cards in your hand.</li>}
      {pileOf(me.hand).map(({ key, id }, i) => {
        const chosen = play.play?.key === key;
        const marking = marks && !chosen;
        const fits = choosing !== null && facesOf(id).some(([side, face]) => fitsStep(choosing, face) && !play.whyNot(face, side));
        return (
          <CardTile
            key={key} id={id} glide={key} glideFrom={open.includes(id) ? 'clearing' : 'deck'} fresh={fresh.includes(key)} chosen={chosen} marked={marking ? play.marked.includes(key) : undefined}
            glow={fits || (leaf !== null && !chosen && hasLeaf(id, leaf))} dim={choosing !== null && !fits} hotkey={numbered ? String((i + 1) % 10) : undefined}
            onTap={() => (marking ? play.mark(key) : onLook({ zone: 'hand', key }))} onLook={() => onLook({ zone: 'hand', key })}
          />
        );
      })}
    </ul>
  );
};

export const handCount = ({ hand }: ForestPlayer): string => `${hand.length} of ${HAND_LIMIT} cards`;

/** What has been chosen so far, and the buttons for it. */
export const PlayBar: React.FC<{
  play: Play;
  /** The forest is on another page: opens it. */
  onTrees?: () => void;
}> = ({ play: { step, after, play, price, paid, marked, marking, bonus, bonusPossible, places, placeAt, useMarked, done, cancel }, onTrees }) => {
  if (play) {
    const { card } = play;
    const bonusText = card.bonus && price > 0 && (bonus ? <><b>Same leaf!</b> You also {stepsText(card.bonus)}.</>
      : bonusPossible ? <>Pay with {price === 1 ? 'a bright card' : 'bright cards'} (<Leaf leaf={card.symbol} size={17} /> {leavesText(price, card.symbol)}), and you also {stepsText(card.bonus)}.</> : null);
    return (
      <div className="fs-bar" data-good={bonus || undefined}>
        {bonusText && <p>{bonusText}</p>}
        <b>{!places || onTrees ? `${marked.length} of ${price} paid` : places.size === 1 ? 'One tree has room: choose it' : `${places.size} trees have room: choose one`}</b>
        <button type="button" onClick={cancel}>Cancel</button>
        {play.face === 'whole' ? <button type="button" className="is-go" disabled={!paid} onClick={() => placeAt()}>Plant it</button>
          : onTrees && <button type="button" className="is-go" disabled={!paid} onClick={onTrees}>Choose a tree</button>}
      </div>
    );
  }
  if (!step) return null;
  return (
    <div className="fs-bar">
      {after.length > 0 && <p>After that you {stepsText(after)}.</p>}
      {!marking && <span>{step.kind === 'free-play' ? `The bright cards fit.${step.used ? '' : ' It costs nothing.'}` : 'You pay for each of them as usual. New clearing cards and effects happen after you finish.'}</span>}
      <button type="button" onClick={done}>{step.used ? 'Done' : 'No thanks'}</button>
      {marking && <button type="button" className="is-go" disabled={marked.length === 0} onClick={useMarked}>{markedText(step, marked.length)}</button>}
    </div>
  );
};

/** Points by kind, for whoever wonders where they come from. */
export const Kinds: React.FC<{ score: ForestScore }> = ({ score }) => {
  const kinds = POINT_KINDS.filter(({ id }) => score.kinds[id] !== 0);
  return kinds.length === 0 ? null : <p className="fs-kindline">{kinds.map(({ id, label }) => <span key={id}>{label} <b>{score.kinds[id]}</b></span>)}</p>;
};

export const Players: React.FC<{
  state: ForestShuffleState;
  scores: ReadonlyMap<string, ForestScore>;
  meId: string | null;
  nameOf: (player: ForestPlayer) => string;
  viewedId: string;
  /** With room for where the points come from. */
  full?: boolean;
  onView: (id: string) => void;
  onLook: (look: Look) => void;
}> = ({ state, scores, meId, nameOf, viewedId, full, onView, onLook }) => (
  <ul className="fs-players">
    {state.players.map((p, i) => {
      const { total } = scores.get(p.id)!;
      const last = [...state.log].reverse().find((entry) => entry.playerId === p.id && entry.cards);
      const lastName = last && (last.face ? faceOf(last.cards![0], last.face)!.name : cardName(last.cards![0]));
      const active = state.phase === 'playing' && i === state.activePlayerIndex;
      return (
        <li key={p.id} data-active={active || undefined} data-viewed={p.id === viewedId || undefined} style={{ '--seat': p.color } as React.CSSProperties} data-glide-spot={p.id === meId ? undefined : `seat-${p.id}`}>
          <button type="button" className="fs-player" onClick={() => onView(p.id)} aria-label={`${p.name}, ${total} ${pointsWord(total)}. See the forest`}>
            <span className="fs-face-badge" style={badgeFit(p.name.trim().slice(0, 2).toUpperCase())}>{p.name.trim().slice(0, 2).toUpperCase()}</span>
            <span><b>{nameOf(p)}</b><small>{nCards(p.hand.length)} · {p.forest.length} {p.forest.length === 1 ? 'tree' : 'trees'}{p.caveCards.length > 0 && ` · ${p.caveCards.length} in the cave`}</small></span>
            <strong>{total}<small>{pointsWord(total)}</small></strong>
          </button>
          {full && <Kinds score={scores.get(p.id)!} />}
          {last && (
            <button type="button" className="fs-last" onClick={() => onLook({ zone: 'card', id: last.cards![0], face: last.face })} aria-label={`${last.face ? 'Played last' : 'Took last'}: ${lastName}`}>
              <CardPicture id={last.cards![0]} face={last.face} /><span><small>{last.face ? 'Played last' : 'Took last'}</small>{lastName}</span>
            </button>
          )}
        </li>
      );
    })}
  </ul>
);

export interface Showing {
  title: string;
  cards: readonly string[];
  /** What the card was played as. */
  face?: FaceKey;
  /** They are in this player's hand now. */
  own?: boolean;
}

/** The card of somebody else's move, or the ones this player has just drawn. It takes no taps and leaves by itself. */
export const Shown: React.FC<Showing> = ({ title, cards, face, own }) => (
  <aside className="fs-shown" data-own={own || undefined} aria-hidden="true">
    <div className="fs-shown-pics">{cards.slice(0, 3).map((id, i) => <CardPicture key={`${id} ${i}`} id={id} face={face} />)}</div>
    <p><b>{title}</b><span>{cards.length > 3 ? `and ${cards.length - 3} more` : cards.map((id) => (face ? faceOf(id, face)?.name : cardName(id))).join(', ')}</span></p>
  </aside>
);
