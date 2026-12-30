import React, { useRef } from 'react';
import { useGlide } from '../../../hub/useGlide';
import { COALITION_NAME } from '../data';
import { courtLimit, cylindersInPlay, handLimit, influence, isFavoredCard, isPrinted } from '../engine';
import type { Ledger } from '../ledger';
import { PAX_PAMIR_CUTOUT_ASSETS as ART } from '../paxPamirCutoutAssets';
import { pieces, points } from '../tell';
import type { CourtCard, PamirState, PlayerState } from '../types';
import { seatCylinderSrc } from '../viewHelpers';
import { rupees } from '../words';
import { CardFace, CardLine, nameOfCard, Rupees, SideBadge, Spies, SpyMarks } from './CardFaces';

interface CourtRowProps {
  game: PamirState;
  person: PlayerState;
  ledger: Ledger;
  me: number | null;
  /** Small cards, for a phone. */
  small?: boolean;
  /** This player is about to use one of the cards. */
  open?: boolean;
  chosen?: string | null;
  hold: boolean;
  onCard: (card: CourtCard) => void;
}

/** The cards in front of one player, from left to right. */
const CourtRow: React.FC<CourtRowProps> = ({ game, person, ledger, me, small, open, chosen, hold, onCard }) => {
  const cards = useRef<HTMLDivElement>(null);
  useGlide(cards, `${game.seed}-${person.id}`, { hold });
  return (
    <div className="pp-row">
      <div ref={cards} className="pp-cards">
        {person.court.map((card) => {
          const used = game.active === person.id && person.used.includes(card.id);
          const free = open && !used && card.actions.length > 0 && isFavoredCard(game, person.id, card);
          const mark = used ? <b className="pp-mark">Used</b> : free ? <b className="pp-mark is-free">Free</b> : null;
          return (
            <button
              key={card.id} type="button" className="pp-card" data-small={small || undefined} data-glide={card.id} data-glide-from={person.id === me ? 'hand' : `seat-${person.id}`}
              data-used={used || undefined} data-chosen={chosen === card.id || undefined} aria-label={`${nameOfCard(card)} in ${person.id === me ? 'your court' : `the court of ${person.name}`}`} onClick={() => onCard(card)}
            >
              {small
                ? <span className="pp-line"><CardLine card={card} /><span className="pp-marks">{mark}<SpyMarks game={game} card={card} ledger={ledger} /></span></span>
                : <><CardFace card={card}>{mark}</CardFace><Spies game={game} card={card} ledger={ledger} me={me} /></>}
            </button>
          );
        })}
      </div>
    </div>
  );
};

/** What the others see of a player: what is counted at a check, and the cards in front of them. */
export const CourtPanel: React.FC<CourtRowProps & { onPerson: (seat: number) => void; onWakhan: () => void }> = ({ onPerson, onWakhan, ...row }) => {
  const { game, person, me } = row;
  const mine = person.id === me;
  return (
    <section className="pp-court" data-active={(game.active === person.id && !game.over) || undefined} aria-label={mine ? 'Your court' : `Court of ${person.name}`}>
      <button type="button" className="pp-who" onClick={() => onPerson(person.id)} aria-label={`${mine ? 'You' : person.name}: what the numbers mean`}>
        <img src={seatCylinderSrc(person.id)} alt="" />
        <strong>{mine ? 'You' : person.name}</strong>
        {person.wakhan ? <span className="pp-side is-all">All three sides</span> : <SideBadge side={person.loyalty} />}
        <span>Pieces in play <b>{cylindersInPlay(game, person.id)}</b></span>
        {!person.wakhan && <span>Influence <b>{influence(game, person)}</b></span>}
        <span>{person.court.length} of {pieces(courtLimit(person), 'card')}{!person.wakhan && `, ${person.hand.length} in hand`}</span>
      </button>
      {person.wakhan && isPrinted(game) && <button type="button" className="pp-btn is-quiet" data-testid="pp-wakhan-open" onClick={onWakhan}>How she decides</button>}
      {person.court.length ? <CourtRow {...row} /> : <p className="pp-none">No cards in this court yet.</p>}
    </section>
  );
};

interface MineProps {
  game: PamirState;
  person: PlayerState;
  ledger: Ledger;
  me: number | null;
  small: boolean;
  open: boolean;
  chosen: string | null;
  hold: boolean;
  /** Where in the market a card has been lying. */
  boughtFrom: (cardId: string) => string | undefined;
  onHand: (card: CourtCard) => void;
  onCourt: (card: CourtCard) => void;
}

/** One's own cards: in the hand, and in front of one. */
export const Mine: React.FC<MineProps> = ({ game, person, ledger, me, small, open, chosen, hold, boughtFrom, onHand, onCourt }) => {
  const hand = useRef<HTMLDivElement>(null);
  useGlide(hand, `${game.seed}-${person.id}`, { hold });
  const over = person.hand.length - handLimit(person);
  const limit = courtLimit(person);
  const room = limit - person.court.length;
  return (
    <div className="pp-own" data-small={small || undefined}>
      <section data-glide-spot="hand" data-testid="pp-hand" data-empty={!person.hand.length || undefined} aria-label={me === person.id ? 'Your hand' : `Hand of ${person.name}`}>
        <h3>
          {person.hand.length ? 'Your hand' : 'No cards in your hand'}
          {over > 0 && <small> {!small && 'only '}{handLimit(person)} may stay</small>}
        </h3>
        {!person.hand.length && <p>A card you buy comes here first.</p>}
        <div className="pp-row">
          <div ref={hand} className="pp-cards">
            {person.hand.map((card) => (
              <button
                key={card.id} type="button" className="pp-card" data-small={small || undefined} data-glide={card.id} data-glide-from={boughtFrom(card.id)} data-chosen={chosen === card.id || undefined}
                aria-label={`${nameOfCard(card)} in your hand`} onClick={() => onHand(card)}
              >
                {small ? <span className="pp-line"><CardLine card={card} turnsTo={card.patriot && card.loyalty !== person.loyalty && !person.wakhan ? card.loyalty : null} /></span> : <CardFace card={card} turnsTo={card.patriot && card.loyalty !== person.loyalty && !person.wakhan ? card.loyalty : null} />}
              </button>
            ))}
          </div>
        </div>
      </section>
      <section data-testid="pp-own-court" data-empty={!person.court.length || undefined} aria-label={me === person.id ? 'Your court' : `Court of ${person.name}`}>
        <h3>
          {person.court.length ? 'In front of you' : 'No cards in front of you'}
          {person.court.length > 0 && <small> {room < 0 ? `${-room} too many` : small ? `${person.court.length} of ${limit}` : room ? `room for ${room} more` : 'full'}</small>}
        </h3>
        {!person.court.length && <p>A card you play lies here, and you can use what it does.</p>}
        {person.court.length > 0 && <CourtRow game={game} person={person} ledger={ledger} me={me} small={small} open={open} chosen={chosen} hold={hold} onCard={onCourt} />}
      </section>
    </div>
  );
};

/** All players in one line: name, side, points and rupees. */
export const Pills: React.FC<{ game: PamirState; me: number | null; actor: number | null; vp: readonly number[]; onPerson: (seat: number) => void }> = ({ game, me, actor, vp, onPerson }) => (
  <div className="pp-pills">
    {game.players.map((person) => (
      <button
        key={person.id} type="button" data-now={actor === person.id || undefined} data-glide-spot={`seat-${person.id}`} onClick={() => onPerson(person.id)}
        aria-label={`${person.id === me ? 'You' : person.name}: ${person.wakhan ? 'all three sides' : COALITION_NAME[person.loyalty]}, ${points(vp[person.id] ?? 0)}, ${rupees(person.rupees)}`}
      >
        <img src={seatCylinderSrc(person.id)} alt="" />
        <b className="pp-name">{person.id === me ? 'You' : person.name}</b>
        <i aria-hidden="true" />
        {!person.wakhan && <img src={ART.blocks[person.loyalty]} alt="" className="pp-backs" />}
        <b className="pp-vp">{vp[person.id] ?? 0}<small> {vp[person.id] === 1 ? 'point' : 'points'}</small></b>
        <Rupees n={person.rupees} />
      </button>
    ))}
  </div>
);
