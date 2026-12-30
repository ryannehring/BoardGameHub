import React from 'react';
import { Check, Info } from 'lucide-react';
import { ACORN, LEAVES, TAGS, type Print } from './assets';
import { cardOf, facesOf } from './data';
import { cardName } from './engine';
import type { DwellerTag, FaceKey, TreeSymbol } from './types';

/** Half the size of a symbol on the pictures of the cards, which are 280 wide. */
const SIGN_R = 13;

const Sign: React.FC<{ print: Print; size: number; className?: string; style?: React.CSSProperties }> = ({ print, size, className = '', style }) => {
  const k = size / (2 * SIGN_R);
  return (
    <span
      className={`fs-sign ${className}`} aria-hidden="true"
      style={{ width: size, height: size, backgroundImage: `url(${print.image})`, backgroundSize: `${280 * k}px auto`, backgroundPosition: `${-(print.x - SIGN_R) * k}px ${-(print.y - SIGN_R) * k}px`, ...style }}
    />
  );
};

export const Leaf: React.FC<{ leaf: TreeSymbol; size?: number }> = ({ leaf, size = 20 }) => <Sign print={LEAVES[leaf]} size={size} className="is-leaf" style={{ borderColor: LEAVES[leaf].color }} />;
export const Tag: React.FC<{ tag: DwellerTag; size?: number }> = ({ tag, size = 22 }) => <Sign print={TAGS[tag]} size={size} />;

/** Points, with the acorn that stands for them on the cards. */
export const Points: React.FC<{ n: number; className?: string; acornSize?: number }> = ({ n, className = '', acornSize = 15 }) => (
  <span className={`fs-points ${className}`} data-none={n === 0 || undefined} aria-label={`${n} ${n === 1 ? 'point' : 'points'}`}>{n}<Sign print={ACORN} size={acornSize} /></span>
);

/** What a card costs, as on its corner. */
export const Price: React.FC<{ n: number }> = ({ n }) => <b className="fs-price" aria-label={n === 0 ? 'free' : `costs ${n}`}>{n}</b>;

/** A small card. With `face`, the half that was not played is dark. */
export const CardPicture: React.FC<{ id: string; face?: FaceKey }> = ({ id, face }) => (
  <span className="fs-pic" data-face={face}><img src={cardOf(id).image} alt="" draggable={false} /></span>
);

interface CardTileProps {
  id: string;
  onTap: () => void;
  onLook: () => void;
  /** Names the card for pieces that travel. */
  glide: string;
  glideFrom: string;
  /** The card has just come. */
  fresh?: boolean;
  /** A tap marks the card, and it is marked or not. Without this, a tap shows it. */
  marked?: boolean;
  /** It fits what is happening now. */
  glow?: boolean;
  /** It does not. */
  dim?: boolean;
  /** This is the card that is being played. */
  chosen?: boolean;
  /** Its key on the keyboard. */
  hotkey?: string;
}

/** Long words get a place to break, for narrow phones. */
const breakable = (name: string): string =>
  name.replace(/(Tortoise|Straw|Black|Elder|Caper|Sala|Chante|Wood|Pipi|Barba|Nightin)(shell|berries|berry|caillie|mander|relle|pecker|strelle|stelle|gale)/, '$1\u00AD$2');

/** A card that somebody can read: the picture, and beside or below it what it can be played as. */
export const CardTile: React.FC<CardTileProps> = ({ id, onTap, onLook, glide, glideFrom, fresh, marked, glow, dim, chosen, hotkey }) => (
  <li
    className="fs-tile" data-glide={glide} data-glide-from={glideFrom} data-marking={marked !== undefined || undefined}
    data-marked={marked || undefined} data-glow={glow || undefined} data-dim={dim || undefined} data-chosen={chosen || undefined}
  >
    <button type="button" className="fs-tile-main" onClick={onTap} aria-pressed={marked} aria-label={cardName(id)}>
      <span className="fs-tile-pic"><img src={cardOf(id).image} alt="" draggable={false} /></span>
      <span className="fs-tile-faces">
        {facesOf(id).map(([key, face]) => <span key={key}><Price n={face.cost} /><Leaf leaf={face.symbol} size={18} /><span>{breakable(face.name)}</span></span>)}
      </span>
      {(chosen || fresh) && <em>{chosen ? 'this one' : 'new'}</em>}
      {marked !== undefined && <i className="fs-check" aria-hidden="true">{marked && <Check size={18} strokeWidth={3.5} />}</i>}
      {hotkey && <kbd>{hotkey}</kbd>}
    </button>
    {marked !== undefined && <button type="button" className="fs-look" onClick={onLook} aria-label={`Look at ${cardName(id)}`}><Info size={20} /></button>}
  </li>
);

/** The upper half of a card with a number at everything it shows. The texts beside it explain them. */
export const CardLegend: React.FC = () => (
  <span className="fs-legend">
    <img src={cardOf('base-2661-54').image} alt="A Tawny Owl with numbers: 1 at the price, 2 at the leaf, 3 at the kind of animal, 4 at the effect, 5 at the bonus, 6 at the points" />
    {([[20, 15], [79, 15], [10, 47], [6, 87], [28, 87], [95, 87]] as const).map(([x, y], i) => <i key={i} aria-hidden="true" style={{ left: `${x}%`, top: `${y}%` }}>{i + 1}</i>)}
  </span>
);
