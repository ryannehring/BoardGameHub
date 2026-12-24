import React, { useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { buzz } from '../../hub/partyCoach';
import { fit } from '../../hub/words';
import { HUNCH_PAY, MASCOTS, cardTitle, tricksToSneak } from './data';
import { getPlayer, secretsSeen, stakes } from './engine';
import { PlayerDot, RaceCardFace, SlipPic, TrickChip, money, slipTitle } from './pieces';
import { isFaceDown, type RaceView } from './playback';
import type { DerbyPlayer, DerbyState, RaceCard } from './types';

/* "Whose card was that?" Pointing fingers during the race, and the answers after it. */

/** Secret cards this screen has read out so far. */
export function secretsShown(state: DerbyState, view: RaceView) {
  const hidden = isFaceDown(view) ? view.flip!.card.id : null;
  return secretsSeen(state).filter((s) => s.card.id !== hidden);
}

/** What a player bet on: the only clue there is. */
export const Backing: React.FC<{ player: DerbyPlayer }> = ({ player }) => {
  const bets = player.slips.filter((s, i, all) => all.findIndex((o) => slipTitle(o) === slipTitle(s)) === i);
  return <span className="fd-backing">{bets.map((s) => <SlipPic key={s.id} slip={s} alt={slipTitle(s)} />)}</span>;
};

/** What has become of this player's own secret card, and how to look. */
function myCard(card: RaceCard, state: DerbyState, view: RaceView): string {
  if (state.turnedUp.includes(card.id) && !(isFaceDown(view) && view.flip!.card.id === card.id)) return 'It came up. Look innocent!';
  if (card.who && view.runners[card.who].place !== null) return `Too late: ${MASCOTS[card.who].name} has finished.`;
  return view.busy || state.phase === 'racing' ? 'Still in the deck. Say nothing!' : 'It never came up.';
}

/** On a player's phone: their own secret card, then every other one so far, and who they think is behind it. One card open at a time. */
export const Suspects: React.FC<{
  state: DerbyState; view: RaceView; me: DerbyPlayer; disabled?: boolean; onPoint: (cardId: string, suspectId: string) => void;
}> = ({ state, view, me, disabled, onPoint }) => {
  const secrets = secretsShown(state, view).filter((s) => s.owner !== me.id);
  const own = me.sneaked ?? [];
  const mine = (cardId: string) => state.hunches[cardId]?.[me.id];
  const open = secrets.filter((s) => !mine(s.card.id));
  const [picked, setPicked] = useState<string | null>(null);
  const at = picked && secrets.some((s) => s.card.id === picked) ? picked : open[0]?.card.id;
  if (!secrets.length && !own.length) return null;
  const others = state.players.filter((p) => p.id !== me.id);
  /** The cards already pinned on somebody who can't be behind any more. The next one takes the first of them back. */
  const pinned = (id: string) => {
    const cards = secrets.filter((s) => s.card.id !== at && mine(s.card.id) === id).map(({ card }) => `${card.who ? `${MASCOTS[card.who].name} ` : ''}${cardTitle(card)}`);
    return cards.length >= tricksToSneak(state.players.length) ? cards : null;
  };
  return (
    <section className="fd-suspects" aria-label="Secret cards">
      {own.length > 0 && (
        <div>
          <h3>Your own secret {own.length === 1 ? 'card' : 'cards'}</h3>
          <ul>{own.map((card) => <li key={card.id} data-own><TrickChip card={card} /><span>{myCard(card, state, view)}</span></li>)}</ul>
        </div>
      )}
      {secrets.length > 0 && (
        <div>
          <h3>Who sneaked {secrets.length === 1 ? 'this' : 'these'} in? <small>Every right guess pays {money(HUNCH_PAY * stakes(state))}, and so does everybody your own card fools.</small></h3>
          <ol>
            {secrets.map(({ card }) => {
              const guess = getPlayer(state, mine(card.id));
              if (card.id !== at) {
                return (
                  <li key={card.id}>
                    <button type="button" className="fd-suspects-row" onClick={() => setPicked(card.id)}>
                      <TrickChip card={card} />
                      <span>{guess ? <><PlayerDot player={guess} /> {guess.name}</> : 'Who was it?'}</span>
                      <ChevronDown size={18} aria-hidden="true" />
                    </button>
                  </li>
                );
              }
              return (
                <li key={card.id} data-open>
                  <TrickChip card={card} />
                  <div role="group" aria-label="Who was it?">
                    {others.map((p) => (
                      <button key={p.id} type="button" className="fd-suspect" aria-pressed={guess?.id === p.id} disabled={disabled} onClick={() => { buzz(10); onPoint(card.id, p.id); setPicked(null); }}>
                        <PlayerDot player={p} /><b style={fit(p.name)}>{p.name}</b>
                        {pinned(p.id) ? <small>You said: {pinned(p.id)!.join(', ')}</small> : <Backing player={p} />}
                      </button>
                    ))}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </section>
  );
};

/** For everybody to look at while the fingers point: the cards, and nothing about who. */
export const SecretBoard: React.FC<{ state: DerbyState; meId?: string | null; /** People answer on their phones. */ phones?: boolean }> = ({ state, meId, phones }) => {
  const secrets = secretsSeen(state);
  const done = state.players.filter((p) => p.ready).length;
  return (
    <div className="fd-secretboard" data-many={secrets.length > 5 || undefined}>
      <h2>Who sneaked {secrets.length === 1 ? 'this card' : 'these cards'} in?</h2>
      <p>{phones ? 'Point at somebody on your phone.' : 'Point at somebody.'} The pictures below show what everyone bet on.</p>
      <ul className="fd-evidence">{secrets.map(({ card }) => <li key={card.id}><RaceCardFace card={card} brief /></li>)}</ul>
      <ul className="fd-crew">
        {state.players.map((p) => (
          <li key={p.id} data-ready={p.ready || undefined}><PlayerDot player={p} /><b>{p.id === meId ? 'You' : p.name}</b><Backing player={p} />{p.ready && <Check size={20} aria-label="Done" />}</li>
        ))}
      </ul>
      <p role="status"><b>{done} of {state.players.length}</b> have made up their minds</p>
    </div>
  );
};
