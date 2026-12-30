import React, { useRef } from 'react';
import { useGlide } from '../../../hub/useGlide';
import { PAMIR_ASSETS } from '../data';
import { purchaseBlocker, purchaseCost } from '../engine';
import { sideChange } from '../tell';
import type { Card, PamirState } from '../types';
import { rupees } from '../words';
import { CardFace, nameOfCard, Rupees } from './CardFaces';

interface MarketProps {
  game: PamirState;
  /** Whose prices are shown. */
  buyer: number;
  /** This player may buy a card right now. */
  open: boolean;
  hold: boolean;
  onCard: (card: Card) => void;
  children?: React.ReactNode;
}

/** Two rows of cards for sale. The price grows to the right, where the deck lies. */
export const Market: React.FC<MarketProps> = ({ game, buyer, open, hold, onCard, children }) => {
  const cards = useRef<HTMLDivElement>(null);
  useGlide(cards, game.seed, { hold });
  const double = game.favored === 'military';
  return (
    <section className="pp-market" aria-label="Market">
      <header>
        <h2>Market</h2>
        <p>{double ? 'Military is favored: every card costs double.' : <>Tap a card to read it.<span> What you pay goes onto the cards to its left.</span></>}</p>
      </header>
      {children}
      <div className="pp-stall">
        <div ref={cards} className="pp-slots">
          {game.market[0]!.map((_slot, col) => (
            <span key={col} className="pp-price" style={{ gridColumn: col + 1 }}>{col === 0 ? 'Free' : rupees(double ? col * 2 : col)}</span>
          ))}
          {game.market.map((slots, row) => slots.map(({ card, rupees: lying }, col) => {
            const cost = purchaseCost(game, row, col, buyer);
            return (
              <span key={`${row}-${col}`} className="pp-slot" style={{ gridColumn: col + 1, gridRow: row + 2 }} data-glide-spot={`slot-${row}-${col}`}>
                {card ? (
                  <button
                    key={card.id} type="button" className="pp-card" data-glide={card.id} data-glide-from="deck" data-testid={`pp-buy-${row}-${col}`}
                    data-can={(open && !purchaseBlocker(game, row, col)) || undefined} onClick={() => onCard(card)}
                    aria-label={`${nameOfCard(card)}, ${cost ? rupees(cost) : 'free'}`}
                  >
                    <CardFace card={card} turnsTo={card.kind === 'court' ? sideChange(game, card, buyer)?.side : null}>
                      {lying > 0 && <Rupees n={lying} title={`${rupees(lying)} on the card: whoever buys it gets them`} />}
                      {col > 0 && cost === 0 && <b className="pp-gratis">Free for you</b>}
                    </CardFace>
                  </button>
                ) : <span className="pp-empty">Empty</span>}
              </span>
            );
          }))}
          <span className="pp-deck" data-glide-spot="deck">
            {game.deck.length > 0 && <img src={PAMIR_ASSETS.cardBack} alt="" />}
            {game.deck.length ? `${game.deck.length} more ${game.deck.length === 1 ? 'card' : 'cards'}` : 'No more cards'}
          </span>
        </div>
      </div>
    </section>
  );
};
