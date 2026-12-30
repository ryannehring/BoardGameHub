import React, { useRef } from 'react';
import { Check, Eye, RotateCcw, RotateCw, Undo2 } from 'lucide-react';
import { useGlide } from '../../hub/useGlide';
import { ANIMAL_META, CASCADIA_ASSETS } from './assets';
import type { Placing } from './CascadiaBoard';
import { getScoringCard } from './data';
import { getLegalTokenCoords, lastTurnChanges, sumPoints } from './engine';
import { handTile, isLand, kindImage, kindLabel, KINDS, pointsWord, previewText, signed, tileText } from './tell';
import type { CascadiaPlayer, CascadiaState, PointKind, Points } from './types';

/** The picture of an animal, a pinecone, or a piece of one of the five lands. */
export const KindIcon: React.FC<{ kind: PointKind }> = ({ kind }) => (isLand(kind)
  ? <i className="cas-kind is-land" style={{ backgroundImage: `url(${kindImage(kind)})` }} aria-hidden="true" />
  : <img className="cas-kind" src={kindImage(kind)} alt="" />);

/** What a land is worth, kind by kind. What the last turn has changed stands out. A tap explains it. */
const PointsRow: React.FC<{ points: Points; changes: Partial<Points> | null; onKind: (kind: PointKind) => void }> = ({ points, changes, onKind }) => (
  <div className="cas-points">
    {KINDS.map((kind) => {
      const change = changes?.[kind];
      return (
        <button key={kind} type="button" data-new={change ? (change < 0 ? 'less' : 'more') : undefined} onClick={() => onKind(kind)} aria-label={`${kindLabel(kind)}: ${points[kind]}${change ? `, last turn ${signed(change)}` : ''}`}>
          <KindIcon kind={kind} /><b>{points[kind]}</b>{change && <em>{signed(change)}</em>}
        </button>
      );
    })}
  </div>
);

interface CascadiaDockProps {
  state: CascadiaState;
  /** Whose land is on the map. */
  player: CascadiaPlayer;
  /** "Your land", "The land of Hank". */
  title: string;
  points: Points;
  /** What this device has to place, and what the chosen place would bring. */
  placing: Placing | null;
  preview: Partial<Points> | null;
  /** Why the last tap on the map did nothing. */
  hint: string | null;
  onTurn: (by: number) => void;
  onPlace: () => void;
  onPutBack: () => void;
  onGiveBack: () => void;
  onKind: (kind: PointKind) => void;
  /** Back to the own land, while somebody else’s is shown. */
  onHome?: () => void;
  /** On a phone the pairs are on another page. */
  onMarket?: () => void;
}

/** Under the map, always as high: what you hold and what to do with it, or else what the land is worth. */
export const CascadiaDock: React.FC<CascadiaDockProps> = ({
  state, player, title, points, placing, preview, hint, onTurn, onPlace, onPutBack, onGiveBack, onKind, onHome, onMarket,
}) => {
  const dock = useRef<HTMLElement>(null);
  useGlide(dock, `${state.seed}-${player.id}`);
  const { cards } = state.scoringConfig;
  const holds = state.phase === 'playing' && state.players[state.activePlayerIndex].id === player.id && state.turnStep !== 'draft';
  const tile = state.turnStep === 'place-tile' ? handTile(state) : null;
  const animal = state.draftedToken;

  if (!holds || !animal || (onHome && !placing)) {
    const changes = lastTurnChanges(player, cards);
    const last = changes && sumPoints(changes);
    return (
      <section ref={dock} className="cas-dock" data-glide-spot="hand">
        <header>
          <h2><i className="cas-swatch" style={{ background: player.color }} />{title}: {sumPoints(points)}&nbsp;{pointsWord(sumPoints(points))}</h2>
          {onHome ? <button type="button" className="cas-btn" onClick={onHome}><Eye size={16} /> My land</button>
            : onMarket ? <button type="button" className="cas-btn is-primary" onClick={onMarket}>To the pairs</button>
            : last !== null && <span className="cas-last-turn" data-less={last < 0 || undefined}>Last turn {last === 0 ? '0' : signed(last)}</span>}
        </header>
        <PointsRow points={points} changes={changes} onKind={onKind} />
      </section>
    );
  }

  const { one } = ANIMAL_META[animal];
  const { wish } = getScoringCard(animal, cards[animal]);
  const homeless = placing?.kind === 'animal' && getLegalTokenCoords(player.board, animal).length === 0;
  const text = hint ?? (homeless ? `None of your free tiles shows ${ANIMAL_META[animal].a}. It goes back into the bag, and your turn ends.`
    : preview ? previewText(preview, tile ? null : animal, wish)
    : tile ? tileText(tile) : wish);
  return (
    <section ref={dock} className="cas-dock" data-step={tile ? 'tile' : 'animal'}>
      <div className="cas-hand" data-glide-spot="hand">
        {tile && (
          <span data-glide="hand-tile" data-glide-from="taken-tile">
            <img src={tile.image} alt="The tile" style={{ transform: `rotate(${(placing?.kind === 'tile' ? placing.rotation : 0) * 60}deg)` }} />
          </span>
        )}
        <span data-glide="hand-animal" data-glide-from="taken-animal"><img src={CASCADIA_ASSETS.tokens[animal]} alt={`The ${one}`} /></span>
      </div>
      <p key={hint ?? undefined} data-hint={hint ? true : undefined}>{placing ? text : `${player.name} has this in hand.`}</p>
      {placing && (
        <div className="cas-dock-go">
          {placing.kind === 'tile' ? (
            <>
              <button type="button" className="cas-btn" onClick={onPutBack}><Undo2 size={17} /> Put back</button>
              <button type="button" className="cas-btn is-turn" onClick={() => onTurn(-1)} aria-label="Turn the tile to the left"><RotateCcw size={20} /></button>
              <button type="button" className="cas-btn is-turn" onClick={() => onTurn(1)} aria-label="Turn the tile to the right"><RotateCw size={20} /></button>
            </>
          ) : (
            <button type="button" className={`cas-btn ${homeless ? 'is-primary' : ''}`} onClick={onGiveBack}>Give the {one} back</button>
          )}
          <button type="button" className="cas-btn is-primary cas-place" disabled={!placing.spot} onClick={onPlace}><Check size={18} /> Place</button>
        </div>
      )}
    </section>
  );
};
