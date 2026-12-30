import React from 'react';
import { Info } from 'lucide-react';
import { fit } from '../../hub/words';
import { getRacerDef } from './data';
import { getBorrowedPower, getPlayer, getRacerCards, getRacerDisplayName } from './engine';
import { RacerArt } from './RacerArt';
import { powersNow, statusOf, toYou } from './tell';
import type { ActiveRacer, MagicalAthleteState, RacerId } from './types';

/** Shows the printed cards of a racer: its current power first, then its own. */
export type ShowCards = (cards: RacerId[]) => void;

export const cardsOf = (state: MagicalAthleteState, racer: ActiveRacer): RacerId[] =>
  getRacerCards(state, racer);

export const OwnerTag: React.FC<{ state: MagicalAthleteState; ownerId: string; meId: string | null }> = ({ state, ownerId, meId }) => {
  const owner = getPlayer(state, ownerId);
  return owner ? <span className="ma-owner"><i style={{ background: owner.color }} />{ownerId === meId ? 'You' : owner.name}</span> : null;
};

/** What a racer can do right now, with the powers it has from others, and what to remember about it. */
export const Powers: React.FC<{ state: MagicalAthleteState; racer: ActiveRacer; meId: string | null; full: boolean }> = ({ state, racer, meId, full }) => {
  const { powers, notes, off } = powersNow(state, racer);
  return (
    <span className="ma-powers">
      {off && <span className="is-off">⟨NULL⟩ is behind it, so its power is off.</span>}
      {powers.map((p) => (
        <span key={p.id} className={off ? 'is-idle' : undefined}>{p.from && <b>From {p.from}: </b>}{full ? p.text : p.short}</span>
      ))}
      {notes.map((note) => <span key={note} className="is-note">{toYou(note, getPlayer(state, meId)?.name)}</span>)}
    </span>
  );
};

/** One racer in the race: whose it is, where it is, and what it can do. A tap shows its card. */
const RacerRow: React.FC<{ state: MagicalAthleteState; racer: ActiveRacer; meId: string | null; full: boolean; onCards: ShowCards }> = ({
  state, racer, meId, full, onCards,
}) => {
  const name = getRacerDisplayName(state, racer);
  const runs = state.phase === 'racing' && racer.instanceId === state.turn?.activeRacerId;
  return (
    <li>
      <button
        type="button"
        className={`ma-rr${full ? ' is-full' : ''}${runs ? ' is-running' : ''}${racer.eliminated ? ' is-out' : ''}`}
        style={{ '--owner': getPlayer(state, racer.ownerId)?.color } as React.CSSProperties}
        onClick={() => onCards(cardsOf(state, racer))}
      >
        <RacerArt racerId={racer.racerId} isWeremouth={racer.isWeremouth} borrowed={getBorrowedPower(state, racer)} size="4em" width="2.6em" />
        <span className="ma-rr-text">
          <span className="ma-rr-head">
            <strong style={fit(name)}>{name}</strong>
            <OwnerTag state={state} ownerId={racer.ownerId} meId={meId} />
            <em>{statusOf(state, racer)}</em>
          </span>
          <Powers state={state} racer={racer} meId={meId} full={full} />
        </span>
        <Info size={18} aria-hidden="true" />
      </button>
    </li>
  );
};

/** Everybody in the race, your own racers first and with every word of their powers. */
export const RacersPanel: React.FC<{
  state: MagicalAthleteState;
  meId: string | null;
  /** Every racer with its full text: there is room for it. */
  full?: boolean;
  /** Already on the screen, together with the question about it. */
  skip?: string | null;
  onCards: ShowCards;
}> = ({ state, meId, full = false, skip, onCards }) => {
  const mine = (r: ActiveRacer) => Number(r.ownerId === meId);
  const turn = (r: ActiveRacer) => state.turnOrderIds.indexOf(r.instanceId);
  const racers = state.activeRacers.filter((r) => r.instanceId !== skip).sort((a, b) => mine(b) - mine(a) || turn(a) - turn(b));
  if (racers.length === 0) return null;
  return (
    <ul className="ma-racers" aria-label="The racers and their powers">
      {racers.map((r) => <RacerRow key={r.instanceId} state={state} racer={r} meId={meId} full={full || r.ownerId === meId} onCards={onCards} />)}
    </ul>
  );
};

/** A racer to choose, with its whole text: for phones, where a printed card is too small to read. */
export const RacerChoice: React.FC<{
  id: RacerId;
  on: boolean;
  onPick: (() => void) | null;
  onCards: ShowCards;
}> = ({ id, on, onPick, onCards }) => {
  const { name, fullText } = getRacerDef(id);
  return (
    <li className={`ma-choice${on ? ' is-on' : ''}`} data-glide={id}>
      <button type="button" aria-pressed={onPick ? on : undefined} onClick={onPick ?? (() => onCards([id]))}>
        <RacerArt racerId={id} size="4.6em" width="2.9em" />
        <span><strong style={fit(name)}>{name}</strong><span>{fullText}</span></span>
      </button>
      <button type="button" className="ma-info" aria-label={`The card of ${name}`} onClick={() => onCards([id])}><Info size={20} /></button>
    </li>
  );
};
