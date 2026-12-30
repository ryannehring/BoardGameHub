import React from 'react';
import { ZoomIn } from 'lucide-react';
import { cardImage, cardName, COLOR_NAME, ED_ASSETS, ETERNAL_BY_ID, suitColors } from '../data';
import type { Card, Color, Face, PlayerState } from '../types';

/** What the card shows in one glance: with the full color name, and with a letter where the card is narrow. */
function badge(card: Card, face: Face, wild: boolean): [long: string, short: string] {
  if (card.kind === 'ability') return [ETERNAL_BY_ID[card.eternal].name, wild ? 'Wild' : 'Power'];
  if (card.kind === 'rare') return ['Wild Rare', 'Wild'];
  if (card.kind === 'skull') return [cardName(card), 'Skull'];
  if (card.kind === 'special') return [cardName(card), cardName(card)];
  const [a, b] = suitColors(card.suit);
  const letter = (color: Color) => COLOR_NAME[color][0];
  if (a === b) return [`${COLOR_NAME[a]} ${card.n}`, `${letter(a)} ${card.n}`];
  const sides = (face === 'b' ? [b, a] : [a, b]).map(letter).join('|');
  // A narrow space, so that it fits on the smallest cards.
  return [`${sides} ${card.n}`, `${sides}\u202f${card.n}`];
}

export function WoodblockCard({ card, face = 'a', wild = false, plain }: { card: Card; face?: Face; wild?: boolean; /** Only the picture. */ plain?: boolean }) {
  const [long, short] = badge(card, face, wild);
  return (
    <span className="ed-card-art" data-flipped={face === 'b' || undefined}>
      <img src={cardImage(card)} alt={cardName(card)} draggable={false} />
      {!plain && (
        <span className="ed-card-badge" data-long={long.length > 8 || undefined} aria-hidden="true">
          <b>{long}</b>
          <b>{short}</b>
        </span>
      )}
    </span>
  );
}

/** A small mark in the corner: there is more to read here. */
export const InspectCorner = () => (
  <span className="ed-inspect-corner" aria-hidden="true">
    <ZoomIn size={12} />
  </span>
);

/** Who points at a place with their signal discs. */
export const Pointers = ({ who, me, text }: { who: PlayerState[]; me: number | null; text: (name: string) => string }) =>
  who.length ? (
    <span className="ed-pointers">
      {who.map((player, i) => {
        const name = player.id === me ? 'You' : player.name;
        return (
          <span key={i} title={text(name)}>
            <img src={ED_ASSETS.tokens.disc[player.color]} alt={text(name)} draggable={false} />
            <small aria-hidden="true">{name}</small>
          </span>
        );
      })}
    </span>
  ) : null;
