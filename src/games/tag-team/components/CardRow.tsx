import React, { useLayoutEffect, useRef } from 'react';
import { ALL_FIGHT_CARDS } from '../fighters';
import { FightCardView } from '../FightCardView';
import type { HelpTarget } from '../TagTeamHelpCard';
import { TT_CUTOUT_ASSETS } from '../ttCutoutAssets';
import type { DeckSlot } from '../types';
import { showInRow, type Side } from '../viewHelpers';

interface CardRowProps {
  side: Side;
  title: string;
  slots: readonly DeckSlot[];
  /** This device may see all of them, not only what has been turned over. */
  open: boolean;
  mine: boolean;
  /** Cards turned over in this round. Null outside the fight. */
  turned: number | null;
  /** The last of them still counts: its turn is being told, or it has ended the match. */
  onStage: boolean;
  /** The newest card in the row, which only its owner knows. */
  newUid?: string;
  cardClass?: string;
  cardStyle?: (index: number) => React.CSSProperties | undefined;
  onHelp: (target: HelpTarget) => void;
  children?: React.ReactNode;
}

/** The cards of one team in the order in which they are turned over. */
export const CardRow: React.FC<CardRowProps> = ({ side, title, slots, open, mine, turned, onStage, newUid, cardClass = '', cardStyle, onHelp, children }) => {
  const row = useRef<HTMLOListElement>(null);
  // A long row keeps the card that counts in sight.
  const now = turned === null ? null : onStage ? turned - 1 : turned;
  const at = newUid ? slots.findIndex((slot) => slot.uid === newUid) : Math.min(now ?? 0, slots.length - 1);
  useLayoutEffect(() => showInRow(row.current, row.current?.children[at]), [at, slots.length]);

  return (
    <section className="tt-row" data-side={side} data-mine={mine || undefined}>
      <header><h2>{title}</h2>{children}</header>
      <ol ref={row}>
        {slots.map((slot, i) => {
          const seen = open || (turned !== null && i < turned);
          const state = i === now ? 'now' : turned !== null && i < turned ? 'done' : undefined;
          return (
            <li key={seen ? slot.uid : `closed-${i}`} data-state={state} className={cardClass} style={cardStyle?.(i)}>
              {seen ? (
                <FightCardView
                  card={ALL_FIGHT_CARDS[slot.cardId]} flipped={slot.flipped} badge={`${i + 1}${slot.uid === newUid ? ' new' : ''}`}
                  onZoom={() => onHelp({ kind: 'card', id: slot.cardId, flipped: slot.flipped })}
                />
              ) : (
                <span className="tt-card is-closed"><img src={TT_CUTOUT_ASSETS.cardBackFighter} alt={`Card ${i + 1}, face down`} /><span className="tt-card-badge">{i + 1}</span></span>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
};
