import React, { useState } from 'react';
import { Check, Info, Undo2 } from 'lucide-react';
import { CoachTip, buzz, useFreshScreen, type FirstTimeTips, type FreshScreen } from '../../hub/partyCoach';
import { PartyDialog } from '../../hub/PartyDialog';
import { DERBY_ART, mascotArt } from './assets';
import { MASCOTS, MASCOT_IDS, PARTY_POTS, SIDE_BETS, TIER_NAMES, cardFootnote, cardText, sneakCountFor, ticketsPerPlayer } from './data';
import { getPlayer, isFinal, stackName } from './engine';
import { PlayerDot, RaceCardFace, SideBetCard, TicketBadge, payoutLine } from './pieces';
import { PublicDeckDisplay, SlipStand } from './SlipStand';
import type { DerbyAction, DerbyPlayer, DerbyState, MascotId, RaceCard, TicketRisk, TicketStack } from './types';

interface StepProps {
  state: DerbyState;
  me: DerbyPlayer;
  tips: FirstTimeTips;
  offline: boolean;
  fresh: FreshScreen;
  onAction: (action: DerbyAction) => void;
}

const MyHandModal: React.FC<{ cards: readonly RaceCard[]; sneak: number; onClose: () => void }> = ({ cards, sneak, onClose }) => (
  <PartyDialog title="Your secret hand" onClose={onClose} maxWidth={700} className="fd-pop">
    <p>
      After betting closes, secretly add {sneak === 1 ? '1 of these cards' : `${sneak} of these cards`} into the 18-card racing deck.
    </p>
    <div className="fd-cardrow">
      {cards.map((c) => (
        <RaceCardFace key={c.id} card={c} />
      ))}
    </div>
  </PartyDialog>
);

export const Betting: React.FC<StepProps & { phone: boolean; tv: boolean; onInspect: (id: MascotId) => void }> = ({
  state,
  me,
  tips,
  offline,
  fresh,
  tv,
  onAction,
  onInspect,
}) => {
  const [pickedStack, setPickedStack] = useState<TicketStack | null>(null);
  const [risk, setRisk] = useState<TicketRisk>('safe');
  const [handOpen, setHandOpen] = useState(false);

  const myTurn = state.draft[0] === me.id;
  const sneak = sneakCountFor(state.players.length);
  const slots = ticketsPerPlayer(state.players.length);
  const activeTier = pickedStack && state.stacks[pickedStack].length > 0 ? state.stacks[pickedStack][0] : null;
  const validStack = activeTier !== null ? pickedStack : null;

  const take = () => {
    if (!validStack || !myTurn) return;
    buzz([10, 25]);
    onAction({ type: 'TAKE_TICKET', playerId: me.id, stack: validStack, risk });
    setPickedStack(null);
    setRisk('safe');
    if (tips.isNew('bet')) tips.gotIt('bet');
  };

  return (
    <div className="fd-panel" data-phase="betting" {...fresh}>
      <CoachTip tips={tips} id="bet" title="Drafting tickets">
        Pick a mascot (pays 1st/2nd/3rd) or YES/NO on the side bet. Choose <b>Safe</b> or <b>Risky</b> right after picking!
      </CoachTip>

      {!tv && (
        <ol className="fd-draft" aria-label="Draft order">
          {state.draft.slice(0, state.players.length).map((id, i) => {
            const p = getPlayer(state, id)!;
            return (
              <li key={`${id}-${state.draft.length - i}`} data-now={i === 0 || undefined} data-me={id === me.id || undefined}>
                <PlayerDot player={p} />
                {i === 0 && <b>{id === me.id ? 'You' : p.name}</b>}
              </li>
            );
          })}
        </ol>
      )}

      <section className="fd-mine" aria-label="Your tickets">
        <h3>Your tickets ({me.tickets.length}/{slots})</h3>
        <ol>
          {Array.from({ length: slots }, (_, i) => (
            <li key={i}>
              {me.tickets[i] ? (
                <TicketBadge ticket={me.tickets[i]} />
              ) : (
                <span className="fd-bet is-open">Ticket {i + 1}</span>
              )}
            </li>
          ))}
        </ol>
        <button type="button" onClick={() => setHandOpen(true)} className="fd-hand-btn">
          <b>Your secret hand ({me.hand.length} cards) <Info size={16} aria-hidden="true" /></b>
          <span className="fd-hand-mini">
            {me.hand.map((c) => (
              <RaceCardFace key={c.id} card={c} brief />
            ))}
          </span>
        </button>
      </section>

      <SlipStand
        state={state}
        onSelectStack={myTurn ? (s) => { buzz(8); setPickedStack(s); } : null}
        pickedStack={validStack}
        pickedRisk={risk}
        onInspect={onInspect}
        meId={me.id}
      />

      {myTurn && (
        <div className="fd-confirm" role="group" aria-label="Confirm your ticket">
          {validStack && activeTier !== null ? (
            <>
              <div className="fd-risk-toggle" role="group" aria-label="Choose Safe or Risky">
                {(['safe', 'risky'] as TicketRisk[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    className={`fd-risk-btn${risk === r ? ' is-on' : ''}`}
                    data-risk={r}
                    aria-pressed={risk === r}
                    onClick={() => setRisk(r)}
                  >
                    <strong>{r === 'safe' ? 'Safe' : 'Risky!'}</strong>
                    <small>{payoutLine(validStack, activeTier, r)}</small>
                  </button>
                ))}
              </div>
              <button type="button" className="fd-btn is-go is-big" disabled={offline} onClick={take}>
                Take {stackName(validStack)} ({TIER_NAMES[activeTier].replace(' Bet', '')} · {risk === 'safe' ? 'Safe' : 'Risky'})
              </button>
            </>
          ) : (
            <p>Select a Mascot or YES/NO ticket stack above.</p>
          )}
        </div>
      )}

      {handOpen && <MyHandModal cards={me.hand} sneak={sneak} onClose={() => setHandOpen(false)} />}
    </div>
  );
};

/** Race 3 Twist: choose exactly ONE of your drafted tickets to DOUBLE (negative amounts double too!). */
export const Doubling: React.FC<StepProps> = ({ state, me, offline, fresh, onAction }) => {
  const [chosen, setChosen] = useState<string | null>(null);
  const waiting = state.players.filter((p) => !p.ready);

  if (me.ready) {
    return (
      <div className="fd-panel" data-phase="doubling" {...fresh}>
        <section className="fd-mine">
          <h3>Double locked!</h3>
          <ol>{me.tickets.map((t) => <li key={t.id}><TicketBadge ticket={t} /></li>)}</ol>
          <p className="fd-fine">Waiting for {waiting.map((p) => p.name).join(', ')}…</p>
        </section>
      </div>
    );
  }

  return (
    <div className="fd-panel" data-phase="doubling" {...fresh}>
      <section className="fd-double-box">
        <h3>Final Race Twist: Double One Ticket</h3>
        <p>Pick one ticket to pay out <b>×2</b>. Warning: negative risky side-bet losses are doubled too!</p>
        <div className="fd-double-grid">
          {me.tickets.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`fd-double-pick${chosen === t.id ? ' is-on' : ''}`}
              aria-pressed={chosen === t.id}
              onClick={() => { buzz(8); setChosen(t.id); }}
            >
              <TicketBadge ticket={{ ...t, doubled: chosen === t.id }} />
            </button>
          ))}
        </div>
      </section>
      <div className="fd-confirm">
        <button
          type="button"
          className="fd-btn is-go is-big"
          disabled={!chosen || offline}
          onClick={() => chosen && onAction({ type: 'PICK_DOUBLE', playerId: me.id, ticketId: chosen })}
        >
          {chosen ? 'Lock in ×2 Double' : 'Tap a ticket to double it'}
        </button>
      </div>
    </div>
  );
};

export const Fixing: React.FC<StepProps> = ({ state, me, tips, offline, fresh, onAction }) => {
  const [picked, setPicked] = useState<string[]>([]);
  const need = sneakCountFor(state.players.length);
  const waiting = state.players.filter((p) => p.sneaked === null);
  const last = waiting.length === 1;
  const freshInner = useFreshScreen(`fix-${state.race}-${me.sneaked === null}`);

  const toggle = (id: string) => {
    buzz(8);
    setPicked((list) =>
      need === 1 ? [id] : list.includes(id) ? list.filter((x) => x !== id) : [...list, id].slice(-need)
    );
  };

  if (me.sneaked) {
    return (
      <div className="fd-panel" data-phase="fixing" {...fresh} {...freshInner}>
        <section className="fd-envelope">
          <div className="fd-envelope-art">
            <div>{me.sneaked.map((c) => <RaceCardFace key={c.id} card={c} brief />)}</div>
            <img src={DERBY_ART.envelope} alt="" />
          </div>
          <p>Added to the 18-card racing deck. Waiting for everyone else…</p>
          <ul>
            {waiting.map((p) => (
              <li key={p.id}><PlayerDot player={p} /> {p.name} is choosing…</li>
            ))}
          </ul>
          <button
            type="button"
            className="fd-btn is-quiet"
            disabled={offline}
            onClick={() => onAction({ type: 'TAKE_BACK', playerId: me.id })}
          >
            <Undo2 size={17} /> Change my mind
          </button>
        </section>
        <section className="fd-mine">
          <h3>Your tickets{isFinal(state) ? ' (Final)' : ''}</h3>
          <ol>{me.tickets.map((t) => <li key={t.id}><TicketBadge ticket={t} /></li>)}</ol>
        </section>
        <PublicDeckDisplay cards={state.publicDeck} compact />
      </div>
    );
  }

  return (
    <div className="fd-panel" data-phase="fixing" {...fresh} {...freshInner}>
      <CoachTip tips={tips} id="sneak" title="Sneak in a secret card">
        Pick {need === 1 ? '1 card' : `${need} cards`} from your hand to shuffle into the racing deck. Remember: 3 cards get burned before the race!
      </CoachTip>

      <div className="fd-hand">
        {me.hand.map((card) => (
          <button
            key={card.id}
            type="button"
            aria-pressed={picked.includes(card.id)}
            onClick={() => toggle(card.id)}
          >
            <RaceCardFace card={card} />
            <span>
              <strong>{cardText(card)}</strong>
              {cardFootnote(card) && <small>{cardFootnote(card)}</small>}
            </span>
            <i aria-hidden="true">{picked.includes(card.id) && <Check size={20} />}</i>
          </button>
        ))}
      </div>

      <section className="fd-mine">
        <h3>Your tickets &amp; Side Bet</h3>
        <SideBetCard id={state.activeSideBet} yes={state.facts.sideBetYes} compact />
        <ol>{me.tickets.map((t) => <li key={t.id}><TicketBadge ticket={t} /></li>)}</ol>
      </section>

      <PublicDeckDisplay cards={state.publicDeck} compact />

      <div className="fd-confirm">
        <button
          type="button"
          className="fd-btn is-go is-big"
          disabled={picked.length !== need || offline}
          onClick={() => {
            buzz([12, 35, 20]);
            onAction({ type: 'SNEAK', playerId: me.id, cardIds: picked });
            if (tips.isNew('sneak')) tips.gotIt('sneak');
          }}
        >
          {picked.length !== need
            ? need === 1 ? 'Pick a card first' : `Pick ${need - picked.length} more card${need - picked.length === 1 ? '' : 's'}`
            : last ? 'Sneak it in & start the race!' : 'Add secret card to deck'}
        </button>
      </div>
    </div>
  );
};

/** Official 9+ Player Variant (pp. 28–29): simultaneous Mascot + YES/NO bets with split pots ($18/$12/$6/$18). */
export const PartyBetting: React.FC<StepProps & { onInspect: (id: MascotId) => void }> = ({
  state,
  me,
  offline,
  fresh,
  onAction,
  onInspect,
}) => {
  const [mascot, setMascot] = useState<MascotId | null>(null);
  const [side, setSide] = useState<'yes' | 'no' | null>(null);
  const [doubled, setDoubled] = useState<'mascot' | 'side' | null>(null);
  const final = isFinal(state);
  const lockedCount = state.players.filter((p) => p.ready).length;
  const ready = Boolean(mascot && side && (!final || doubled));

  if (me.ready) {
    return (
      <div className="fd-panel fd-party-bet" data-phase="betting" {...fresh}>
        <section className="fd-mine">
          <h3>Bets locked in! ({lockedCount}/{state.players.length} ready)</h3>
          <ol>{me.tickets.map((t) => <li key={t.id}><TicketBadge ticket={t} partyMode /></li>)}</ol>
          <button
            type="button"
            className="fd-btn is-quiet"
            disabled={offline}
            onClick={() => onAction({ type: 'RETRACT_PARTY_BET', playerId: me.id })}
          >
            <Undo2 size={17} /> Change my bets
          </button>
        </section>
        <PublicDeckDisplay cards={state.publicDeck} compact />
      </div>
    );
  }

  return (
    <div className="fd-panel fd-party-bet" data-phase="betting" {...fresh}>
      <div className="fd-party-pots" aria-label="Split pot sizes">
        <span><b>1st</b> ${PARTY_POTS[1]}</span>
        <span><b>2nd</b> ${PARTY_POTS[2]}</span>
        <span><b>3rd</b> ${PARTY_POTS[3]}</span>
        <span><b>Side Bet</b> ${PARTY_POTS.side}</span>
      </div>

      <section className="fd-party-section">
        <h3>1. Pick a Mascot</h3>
        <div className="fd-party-mascots">
          {MASCOT_IDS.map((id) => {
            const on = mascot === id;
            return (
              <div
                key={id}
                className={`fd-party-card${on ? ' is-on' : ''}`}
                style={{ '--slip': MASCOTS[id].color } as React.CSSProperties}
              >
                <button
                  type="button"
                  className="fd-party-pick"
                  aria-pressed={on}
                  onClick={() => { buzz(8); setMascot(id); }}
                >
                  <img src={mascotArt(id)} alt="" />
                  <strong>{MASCOTS[id].name}</strong>
                </button>
                <button
                  type="button"
                  className="fd-info fd-party-info"
                  onClick={() => onInspect(id)}
                  aria-label={`About ${MASCOTS[id].name}`}
                >
                  <Info size={16} />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      <section className="fd-party-section">
        <h3>2. Side Bet (YES or NO)</h3>
        <SideBetCard id={state.activeSideBet} yes={false} compact />
        <div className="fd-party-side">
          {(['yes', 'no'] as const).map((choice) => (
            <button
              key={choice}
              type="button"
              className={`fd-risk-btn${side === choice ? ' is-on' : ''}`}
              data-risk={choice === 'yes' ? 'safe' : 'risky'}
              aria-pressed={side === choice}
              onClick={() => { buzz(8); setSide(choice); }}
            >
              <strong>{choice.toUpperCase()}</strong>
              <small>Split ${PARTY_POTS.side} pot</small>
            </button>
          ))}
        </div>
      </section>

      {final && (
        <section className="fd-party-section">
          <h3>3. Final Race Twist: Double One Bet</h3>
          <div className="fd-party-side">
            <button
              type="button"
              className={`fd-risk-btn${doubled === 'mascot' ? ' is-on' : ''}`}
              data-risk="risky"
              aria-pressed={doubled === 'mascot'}
              onClick={() => { buzz(8); setDoubled('mascot'); }}
            >
              <strong>Double Mascot (×2)</strong>
              <small>{mascot ? MASCOTS[mascot].name : 'Pick mascot above'}</small>
            </button>
            <button
              type="button"
              className={`fd-risk-btn${doubled === 'side' ? ' is-on' : ''}`}
              data-risk="risky"
              aria-pressed={doubled === 'side'}
              onClick={() => { buzz(8); setDoubled('side'); }}
            >
              <strong>Double Side Bet (×2)</strong>
              <small>{side ? side.toUpperCase() : 'Pick YES/NO above'}</small>
            </button>
          </div>
        </section>
      )}

      <PublicDeckDisplay cards={state.publicDeck} compact />

      <div className="fd-confirm">
        <button
          type="button"
          className="fd-btn is-go is-big"
          disabled={!ready || offline}
          onClick={() => {
            if (!mascot || !side || (final && !doubled)) return;
            buzz([12, 35]);
            onAction({
              type: 'SUBMIT_PARTY_BET',
              playerId: me.id,
              mascot,
              side,
              ...(final && doubled ? { doubled } : {}),
            });
          }}
        >
          {!mascot
            ? 'Pick a Mascot first'
            : !side
            ? 'Pick YES or NO'
            : final && !doubled
            ? 'Pick which bet to double (×2)'
            : `Lock in: ${MASCOTS[mascot].name} + ${side.toUpperCase()}${final && doubled ? ` (${doubled === 'mascot' ? MASCOTS[mascot].name : side.toUpperCase()} ×2)` : ''}`}
        </button>
      </div>
    </div>
  );
};

/** Compact summary of who holds which ticket during fixing on desktop. */
export const WhoBetWhat: React.FC<{ state: DerbyState; meId: string }> = ({ state, meId }) => (
  <section className="fd-who" aria-label="What everyone bet on">
    <h3>Active Side Bet &amp; Tickets</h3>
    <p className="fd-who-sb">{SIDE_BETS[state.activeSideBet].question}</p>
    <ul>
      {state.players.map((p) => (
        <li key={p.id} data-me={p.id === meId || undefined}>
          <PlayerDot player={p} />
          <b>{p.id === meId ? 'You' : p.name}</b>
          <span>
            {p.tickets
              .map((t) =>
                `${t.stack === 'yes' || t.stack === 'no' ? t.stack.toUpperCase() : MASCOTS[t.stack].name} (${t.risk}${t.doubled ? ', ×2' : ''})`
              )
              .join(' · ')}
          </span>
        </li>
      ))}
    </ul>
  </section>
);
