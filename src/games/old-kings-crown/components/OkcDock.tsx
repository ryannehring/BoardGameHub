import React, { useRef } from 'react';
import { Eye, Search } from 'lucide-react';
import { useGlide } from '../../../hub/useGlide';
import { getEffectiveCardDef, titleOf } from '../rules';
import type { CardInstance } from '../types';
import { CardNumbers, CardPic, cardWords, type Travel } from './OkcBits';

export interface DockButton {
  id: string;
  label: string;
  /** The step that moves the game on. */
  go?: boolean;
  /** It cannot be tapped yet, and its label says why. */
  off?: boolean;
  onTap: () => void;
}

interface OkcDockProps {
  /** null: nobody may see a hand here (somebody watches). */
  hand: readonly CardInstance[] | null;
  /** Several people share this device: the hand opens when its owner says so. */
  closed?: { label: string; onOpen: () => void } | null;
  picked: string | null;
  /** Where a card is planned to go: "Highlands". */
  tags: Readonly<Record<string, string>>;
  /** A tap picks the card. Otherwise it opens it in large. */
  picking: boolean;
  buttons: readonly DockButton[];
  travel: Travel;
  onPick: (uid: string) => void;
  onLook: (card: CardInstance) => void;
}

/** The hand and the buttons, always in the same place at the bottom. */
export const OkcDock: React.FC<OkcDockProps> = ({ hand, closed, picked, tags, picking, buttons, travel, onPick, onLook }) => {
  const card = hand?.find((c) => c.uid === picked);
  const root = useRef<HTMLDivElement>(null);
  useGlide(root, travel.board, travel);
  return (
    <footer className="okc-dock" data-glide-spot="hand">
      {card && (
        <button type="button" className="okc-picked" onClick={() => onLook(card)}>
          <span>
            <strong>{titleOf(card)}</strong> <small>{cardWords(card)}</small>
            {getEffectiveCardDef(card).rulesText && <small className="okc-picked-text">{getEffectiveCardDef(card).rulesText}</small>}
          </span>
          <Search size={20} aria-label="Show it large" />
        </button>
      )}
      {buttons.length > 0 && (
        <div className="okc-do">
          {buttons.map((b) => <button key={b.id} type="button" className={b.go ? 'okc-go' : 'okc-btn'} disabled={b.off} onClick={b.onTap}>{b.label}</button>)}
        </div>
      )}
      {closed ? (
        <button type="button" className="okc-btn okc-closed" onClick={closed.onOpen}><Eye size={18} aria-hidden="true" /> {closed.label}</button>
      ) : hand && (
        <div ref={root} className="okc-hand" style={{ '--n': Math.max(5, hand.length) } as React.CSSProperties} role="group" aria-label="Your hand">
          {hand.length === 0 && <p className="okc-empty">No hand cards. You draw new ones in spring.</p>}
          {hand.map((c, i) => (
            <button
              key={c.uid} type="button" className="okc-hand-card" aria-pressed={picking ? c.uid === picked : undefined} data-tagged={tags[c.uid] ? true : undefined} data-glide={`card-${c.uid}`}
              onClick={() => (picking ? onPick(c.uid) : onLook(c))} aria-label={`${titleOf(c)}, strength ${getEffectiveCardDef(c).strength}`} title={i < 9 ? `${titleOf(c)} (${i + 1})` : titleOf(c)}
            >
              <CardPic card={c} />
              {tags[c.uid] ? <em>{tags[c.uid]}</em> : <CardNumbers card={c} />}
            </button>
          ))}
        </div>
      )}
    </footer>
  );
};
