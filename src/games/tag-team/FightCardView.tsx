import React, { useState } from 'react';
import { Info } from 'lucide-react';
import { FIGHTERS } from './fighters';
import type { FightCardDef } from './types';

interface FightCardViewProps {
  card: FightCardDef;
  /** In pixels. Without it the card is as wide as its place. */
  width?: number;
  selected?: boolean;
  /** A Summoning card that has been turned around. */
  flipped?: boolean;
  badge?: string;
  /** Picks the card. Without it, a tap on the card shows it large. */
  onClick?: () => void;
  onZoom?: () => void;
}

export const FightCardView: React.FC<FightCardViewProps> = ({ card, width, selected, flipped, badge, onClick, onZoom }) => {
  const [failed, setFailed] = useState(false);
  const fighter = FIGHTERS[card.fighterId];
  const name = `${card.name}, ${fighter.name}`;
  return (
    <div className="tt-card" style={{ width, '--tt-fighter-color': fighter.color } as React.CSSProperties}>
      <button
        type="button" className="tt-card-face" data-selected={selected || undefined} aria-pressed={onClick ? Boolean(selected) : undefined}
        onClick={onClick ?? onZoom} disabled={!onClick && !onZoom} aria-label={onClick ? name : `${name}: show it large`}
      >
        {failed
          ? <span className="tt-card-words"><b>{card.name}</b>{flipped && card.flippedDescription ? card.flippedDescription : card.description}</span>
          : <img src={card.imageUrl} alt="" decoding="async" data-flipped={flipped || undefined} onError={() => setFailed(true)} />}
      </button>
      {badge && <span className="tt-card-badge">{badge}</span>}
      {onClick && onZoom && <button type="button" className="tt-card-info" onClick={onZoom} aria-label={`${card.name}: show it large`}><Info size={18} /></button>}
    </div>
  );
};
