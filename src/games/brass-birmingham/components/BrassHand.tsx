import React, { useEffect, useRef } from 'react';
import { Info } from 'lucide-react';
import { fit } from '../../../hub/words';
import { BRASS_ASSETS } from '../assets';
import { cardName } from '../data';
import type { CardDef } from '../types';
import { breakable, cardArt, cardColor, cardKinds } from '../viewHelpers';

/** The most words fit when the second building goes below the first. */
const lines = (card: CardDef, short = false): string[] => (card.industryMatch === 'cotton-manufacturer' ? [short ? 'Cotton or' : 'Cotton mill or', 'manufacturer'] : [cardName(card)]);

interface BrassHandProps {
  hand: readonly CardDef[];
  chosen: readonly string[];
  /** The cards that work for the chosen action. Null while every card does. */
  works: ReadonlySet<string> | null;
  numbered: boolean;
  /** Little room for each card. */
  narrow: boolean;
  onCard: (card: CardDef) => void;
  onInfo: (card: CardDef) => void;
  /** The mouse is on it: the map shows what it could do. */
  onPoint?: (cardId: string | null) => void;
}

export const BrassHand: React.FC<BrassHandProps> = ({ hand, chosen, works, numbered, narrow, onCard, onInfo, onPoint }) => {
  const row = useRef<HTMLDivElement>(null);
  const last = chosen[chosen.length - 1];
  useEffect(() => {
    row.current?.querySelector('[data-chosen]')?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  }, [last]);
  return (
    <div ref={row} className="bb-cards" data-count={hand.length}>
      {hand.map((card, i) => (
        <div
          key={card.id} className="bb-card" data-chosen={chosen.includes(card.id) || undefined} data-works={works ? works.has(card.id) : undefined}
          onMouseEnter={() => onPoint?.(card.id)} onMouseLeave={() => onPoint?.(null)}
        >
          <button type="button" className="bb-card-pick" aria-pressed={chosen.includes(card.id)} onClick={() => onCard(card)}>
            <span className="bb-card-name" style={{ background: cardColor(card), ...fit(lines(card).join(' ')) }}>{lines(card, narrow).map((line) => <i key={line}>{breakable(line)}</i>)}</span>
            <span className="bb-card-art">
              <img src={cardArt(card)} alt="" draggable={false} />
              {numbered && <kbd>{i + 1}</kbd>}
              {cardKinds(card).length > 0 && (
                <span className="bb-card-kinds">{cardKinds(card).map((kind) => <img key={kind} src={BRASS_ASSETS.industries[kind]} alt="" draggable={false} />)}</span>
              )}
            </span>
          </button>
          {card.kind !== 'wild-location' && card.kind !== 'wild-industry' && (
            <button type="button" className="bb-card-info" aria-label={`About ${cardName(card)}`} title={`About ${cardName(card)}`} onClick={() => onInfo(card)}><Info size={14} /></button>
          )}
        </div>
      ))}
    </div>
  );
};
