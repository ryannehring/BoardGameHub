import React from 'react';
import { ABILITY_NAME, COALITION_HEX, COALITION_NAME, PAMIR_ASSETS, REGION_NAME, SUIT_HEX, SUIT_NAME } from '../data';
import type { Ledger } from '../ledger';
import { PAX_PAMIR_CUTOUT_ASSETS as ART } from '../paxPamirCutoutAssets';
import { pieces } from '../tell';
import type { Card, Coalition, CourtCard, Impact, PamirState, Suit } from '../types';
import { ACT_NAME, coalitionInk, seatCylinderSrc, SUIT_SYMBOL } from '../viewHelpers';

export const Rupees: React.FC<{ n: number; title?: string }> = ({ n, title }) => (
  <span className="pp-rupees" title={title}><img src={ART.tokens.rupeeCoin} alt="Rupees:" />{n}</span>
);

/** The mark in the corner of a card: its suit, and one star for each rank. */
export const SuitBadge: React.FC<{ suit: Suit; rank?: number }> = ({ suit, rank = 0 }) => (
  <span className="pp-suit" style={{ background: SUIT_HEX[suit] }} title={rank ? `${SUIT_NAME[suit]}, ${pieces(rank, 'star')}` : SUIT_NAME[suit]}>
    {SUIT_SYMBOL[suit]}{rank > 0 && <i>{'★'.repeat(rank)}</i>}
  </span>
);

export const SideBadge: React.FC<{ side: Coalition }> = ({ side }) => (
  <span className="pp-side" style={{ background: COALITION_HEX[side], color: coalitionInk(side) }}>{COALITION_NAME[side]}</span>
);

function impactTag(impact: Impact, n: number, suit: Suit): string {
  if (impact === 'tribe') return pieces(n, 'tribe');
  if (impact === 'army') return pieces(n, 'army', 'armies');
  if (impact === 'road') return pieces(n, 'road');
  if (impact === 'spy') return pieces(n, 'spy', 'spies');
  if (impact === 'leverage') return '+2 rupees';
  return `${SUIT_SYMBOL[impact === 'favor' ? suit : (impact.slice(6) as Suit)]} favored`;
}

/** What the card does at once, and in blue what it can do later. */
const Tags: React.FC<{ card: CourtCard }> = ({ card }) => (
  <span className="pp-tags">
    {[...new Set(card.impacts)].map((impact) => <i key={impact}>{impactTag(impact, card.impacts.filter((other) => other === impact).length, card.suit)}</i>)}
    {card.actions.map((act) => <i key={act} data-kind="act">{ACT_NAME[act]}</i>)}
    {card.ability && <i data-kind="ability">{ABILITY_NAME[card.ability]}</i>}
  </span>
);

export const nameOfCard = (card: Card): string => (card.kind === 'dominance' ? 'Dominance Check' : card.name ?? (card.kind === 'court' ? REGION_NAME[card.region] : 'Event'));

/** The painting of a card, for a list or an answer. The cards of the old game had no name and no text on their pictures. */
export const Thumb: React.FC<{ card: Card }> = ({ card }) => (
  <span className="pp-thumb" data-kind={card.num ? card.kind : undefined}><img src={card.image ?? PAMIR_ASSETS.dominance} alt="" /></span>
);

/** A card as it lies on the table. The whole text opens with a tap. */
export const CardFace: React.FC<{ card: Card; /** The side this card would turn its player to. */ turnsTo?: Coalition | null; children?: React.ReactNode }> = ({ card, turnsTo, children }) => {
  if (card.kind !== 'court') {
    const red = card.kind === 'dominance';
    return (
      <span className="pp-face" data-kind={card.kind}>
        <span className="pp-art"><img src={card.image ?? PAMIR_ASSETS.dominance} alt="" loading="lazy" />{children}</span>
        <strong>{nameOfCard(card)}</strong>
        <span className="pp-about">{red ? 'Whoever buys it has the points counted at once.' : card.buyLine}</span>
      </span>
    );
  }
  return (
    <span className="pp-face">
      <span className="pp-art" data-kind={card.num ? 'court' : undefined}>
        <img src={card.image} alt="" loading="lazy" />
        <SuitBadge suit={card.suit} rank={card.rank} />
        <em>{REGION_NAME[card.region]}</em>
        {children}
      </span>
      <strong style={card.patriot || !card.num ? { background: COALITION_HEX[card.loyalty], color: coalitionInk(card.loyalty) } : undefined}>{nameOfCard(card)}</strong>
      <Tags card={card} />
      {turnsTo && <span className="pp-turns">Makes you {COALITION_NAME[turnsTo]}</span>}
    </span>
  );
};

/** A card in a list: a small picture, the name, and where it belongs. */
export const CardLine: React.FC<{ card: Card; note?: React.ReactNode; turnsTo?: Coalition | null }> = ({ card, note, turnsTo }) => (
  <>
    <Thumb card={card} />
    <span className="pp-words">
      <strong>{nameOfCard(card)}</strong>
      <small>
        {note ?? (card.kind === 'court'
          ? <><b style={{ color: SUIT_HEX[card.suit] }}>{SUIT_SYMBOL[card.suit]}{'★'.repeat(card.rank)}</b> {REGION_NAME[card.region]}</>
          : card.kind === 'event' ? 'Event' : 'Red card')}
      </small>
      {turnsTo && <span className="pp-turns-sm">→ {COALITION_NAME[turnsTo]}</span>}
    </span>
  </>
);

/** On a small card: only whose spies, and how many. */
export const SpyMarks: React.FC<{ game: PamirState; card: CourtCard; ledger: Ledger }> = ({ game, card, ledger }) => {
  const newest = ledger.changes || -1;
  return (
    <>
      {game.players.map(({ id, name }) => {
        const here = ledger.at[`spy:${card.id}:${id}`] ?? [];
        return here.length > 0 && <i key={id} data-new={here.some((piece) => piece.since === newest) || undefined}><img src={seatCylinderSrc(id)} alt={`Spies of ${name}:`} />{here.length}</i>;
      })}
    </>
  );
};

/** Whose spies lie on a card. The ones that have just come stand out. */
export const Spies: React.FC<{ game: PamirState; card: CourtCard; ledger: Ledger; me: number | null }> = ({ game, card, ledger, me }) => {
  const newest = ledger.changes || -1;
  return (
    <>
      {game.players.map(({ id, name }) => {
        const here = ledger.at[`spy:${card.id}:${id}`] ?? [];
        return here.length > 0 && (
          <span key={id} className="pp-spies" data-new={here.some((piece) => piece.since === newest) || undefined}>
            <img src={seatCylinderSrc(id)} alt="" />{pieces(here.length, 'spy', 'spies')} · {id === me ? 'You' : name}
          </span>
        );
      })}
    </>
  );
};
