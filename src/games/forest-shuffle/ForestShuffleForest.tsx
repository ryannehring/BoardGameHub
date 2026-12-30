import React, { useLayoutEffect, useRef } from 'react';
import { useGlide } from '../../hub/useGlide';
import { FS_ASSETS } from './assets';
import { cardOf, faceOf } from './data';
import { placeText } from './engine';
import { Points } from './pieces';
import { SIDES, isSapling, treeName, type ForestScore } from './scoring';
import { pointsWord, signed } from './tell';
import type { CardSlot, ForestPlayer, PlantedTree } from './types';
import type { Play } from './usePlay';

/** Which card of this forest came last. Numbers only grow. */
export const newestUid = (player: ForestPlayer): string | null =>
  player.forest.flatMap((tree) => [tree.uid, ...SIDES.flatMap((side) => tree[side].map((card) => card.uid))])
    .reduce<string | null>((best, uid) => (best === null || Number(uid.slice(1)) > Number(best.slice(1)) ? uid : best), null);

const HALF: Readonly<Record<CardSlot, string>> = { top: 'is-top', bottom: 'is-bottom', left: 'is-left', right: 'is-right' };

const TreeCell: React.FC<{
  tree: PlantedTree;
  score: ForestScore;
  newest: string | null;
  glideFrom: string;
  /** A card looks for a place: what it would bring at this tree. */
  offer: { play: NonNullable<Play['play']>; gain: number | null } | null;
  onOpen: (uid: string) => void;
  onPlace: (uid: string) => void;
}> = ({ tree, score, newest, glideFrom, offer, onOpen, onPlace }) => {
  const name = isSapling(tree) ? 'Sapling' : treeName(tree);
  const face = offer?.play.face as CardSlot | undefined;
  const open = offer !== null && offer.gain !== null;
  return (
    <li className="fs-tree" data-offer={offer ? (open ? 'yes' : 'no') : undefined} data-uid={tree.uid}>
      {SIDES.map((side) => {
        const cards = tree[side];
        const card = cards[cards.length - 1];
        if (!card) return <i key={side} className={`fs-place ${HALF[side]}`} aria-hidden="true" />;
        const what = faceOf(card.defId, side)!;
        return (
          <button
            key={side} type="button" className={`fs-half ${HALF[side]}`} data-glide={card.uid} data-glide-from={glideFrom} data-newest={card.uid === newest || undefined} data-stack={cards.length > 1 || undefined}
            onClick={() => onOpen(card.uid)} tabIndex={open ? -1 : undefined} aria-label={`${cards.length > 1 ? `${cards.length} cards, on top a ` : ''}${what.name}, ${placeText(side, tree)}`}
          >
            <span><img src={cardOf(card.defId).image} alt="" draggable={false} /></span>
            {cards.length > 1 && <b className="fs-stack">{cards.length}</b>}
            {card.uid in score.cards && <Points n={cards.reduce((n, c) => n + (score.cards[c.uid] ?? 0), 0)} acornSize={side === 'left' || side === 'right' ? 12 : 15} />}
          </button>
        );
      })}
      <button type="button" className="fs-trunk" data-glide={tree.uid} data-glide-from={glideFrom} data-newest={tree.uid === newest || undefined} onClick={() => onOpen(tree.uid)} tabIndex={open ? -1 : undefined}>
        <img src={isSapling(tree) ? FS_ASSETS.cardBack : cardOf(tree.defId).image} alt="" draggable={false} />
        <span>{name}</span>
        {tree.uid in score.cards && !isSapling(tree) && <Points n={score.cards[tree.uid]} />}
      </button>
      {open && face && (
        <button type="button" className="fs-put" onClick={() => onPlace(tree.uid)} aria-label={`Put the ${offer.play.card.name} ${placeText(face, tree)}: ${signed(offer.gain!)} ${pointsWord(offer.gain!)}`}>
          <span className={`fs-ghost ${HALF[face]}`}><img src={cardOf(offer.play.id).image} alt="" /></span>
          <b data-less={offer.gain! < 0 || undefined}>{signed(offer.gain!)}</b>
        </button>
      )}
    </li>
  );
};

interface ForestProps {
  player: ForestPlayer;
  score: ForestScore;
  /** Names what is shown: the match, and whose forest. */
  board: string;
  /** Where new cards of this player come from. */
  glideFrom: string;
  play: Play;
  mine: boolean;
  hold: boolean;
  /** What to say while there is no tree. */
  empty: string;
  onOpen: (uid: string) => void;
}

export const Forest: React.FC<ForestProps> = ({ player, score, board, glideFrom, play, mine, hold, empty, onOpen }) => {
  const root = useRef<HTMLUListElement>(null);
  useGlide(root, board, { hold });
  const newest = newestUid(player);
  const places = mine ? play.places : null;
  const first = places && player.forest.find((tree) => places.has(tree.uid))?.uid;
  // What has just come, or the first tree with room, must not be out of sight.
  const show = first ?? newest;
  const shown = useRef({ board, show });
  useLayoutEffect(() => {
    const before = shown.current;
    shown.current = { board, show };
    if (!show || (before.board === board && before.show === show)) return;
    root.current?.querySelector(`[data-uid="${show}"], [data-glide="${show}"]`)?.closest('.fs-tree')
      ?.scrollIntoView({ block: 'nearest', behavior: before.board === board ? 'smooth' : 'instant' });
  }, [board, show]);
  return (
    <ul ref={root} className="fs-trees" data-many={player.forest.length > 14 ? 'very' : player.forest.length > 6 || undefined}>
      {player.forest.length === 0 && <li className="fs-empty">{empty}</li>}
      {player.forest.map((tree) => (
        <TreeCell
          key={tree.uid} tree={tree} score={score} newest={newest} glideFrom={glideFrom} onOpen={onOpen} onPlace={play.placeAt}
          offer={places && play.play ? { play: play.play, gain: places.get(tree.uid) ?? null } : null}
        />
      ))}
    </ul>
  );
};
