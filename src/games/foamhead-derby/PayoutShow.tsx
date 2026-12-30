import React, { useLayoutEffect, useRef } from 'react';
import { Check, FastForward } from 'lucide-react';
import { fit, youFirst } from '../../hub/words';
import { DERBY_ART, mascotArt } from './assets';
import { MASCOTS, MASCOT_IDS, SIDE_BETS, lifeOutcomeFor } from './data';
import { getPlayer, isFinal, standings, ticketTitle, winnings } from './engine';
import { Confetti, PlayerDot, SideBetCard, StackPic, TicketBadge } from './pieces';
import { cashText, money, orNames, shownCash, signedMoney, type Crowning, type PayoutView } from './payout';
import { placeWord } from './tally';
import type { DerbyPlayer, DerbyState, MascotId, Runners, TicketResult } from './types';

/** Official 4-place podium showing finishers and DQ badges. */
export const Podium: React.FC<{ order: readonly MascotId[]; runners: Runners }> = ({ order, runners }) => (
  <div className="fd-podium-hs">
    <img className="fd-podium-stand" src={DERBY_ART.podium} alt="Race Podium" />
    <ol className="fd-podium-slots" aria-label="Finishing order">
      {([0, 1, 2, 3] as const).map((idx) => {
        const id = order[idx];
        if (!id) return null;
        const r = runners[id];
        return (
          <li key={id} data-place={idx + 1} data-dq={r.status === 'dq' || undefined}>
            <img src={mascotArt(id)} alt={`${MASCOTS[id].name}, ${placeWord(idx + 1)}`} />
            <strong>{MASCOTS[id].name}</strong>
            <span>
              {r.status === 'dq'
                ? r.payoutPlace !== null && r.payoutPlace !== r.podiumPlace
                  ? `DQ (${r.dqReason === 'knockout' ? 'KO' : 'OOB'}) · pays ${placeWord(r.payoutPlace)}`
                  : `DQ (${r.dqReason === 'knockout' ? 'KO' : 'OOB'})`
                : placeWord(idx + 1)}
            </span>
          </li>
        );
      })}
    </ol>
  </div>
);

const StampedTicket: React.FC<{ result: TicketResult; partyMode?: boolean }> = ({ result, partyMode }) => (
  <span className="fd-stamped" data-hit={result.hit || undefined}>
    <StackPic stack={result.ticket.stack} />
    <span>
      {ticketTitle(result.ticket, partyMode)}
      {result.ticket.doubled && <em> ×2</em>}
      {result.place && <i> {placeWord(result.place)}</i>}
    </span>
    <b>{signedMoney(result.amount)}</b>
  </span>
);

function useGlidingRows() {
  const list = useRef<HTMLOListElement>(null);
  const tops = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const now = new Map<string, number>();
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    for (const row of list.current?.querySelectorAll<HTMLElement>('[data-row]') ?? []) {
      const id = row.dataset.row!;
      const moved = (tops.current.get(id) ?? row.offsetTop) - row.offsetTop;
      now.set(id, row.offsetTop);
      if (moved && !calm) {
        row.animate(
          [{ transform: `translateY(${moved}px)`, zIndex: moved > 0 ? 1 : 0 }, { transform: 'none', zIndex: moved > 0 ? 1 : 0 }],
          { duration: 600, easing: 'cubic-bezier(.3, .1, .2, 1)' }
        );
      }
    }
    tops.current = now;
  });
  return list;
}

const Ledger: React.FC<{ state: DerbyState; payout: PayoutView; meId?: string | null }> = ({ state, payout, meId }) => {
  const { result, step, paid, done } = payout;
  const worth = (p: DerbyPlayer) => (isFinal(state) ? result.cashBefore[p.id] : shownCash(state, p, null, payout));
  const rows = [...state.players].sort((a, b) => worth(b) - worth(a));
  const list = useGlidingRows();

  return (
    <ol className="fd-ledger" aria-label="Payouts" ref={list}>
      <li className="fd-ledger-head" aria-hidden="true">
        <span /><span /><span>Tickets</span><span>This race</span><span>Total</span><span />
      </li>
      {rows.map((p) => {
        const shown = paid.has(p.id);
        const total = winnings(result, p.id);
        return (
          <li
            key={p.id}
            data-row={p.id}
            data-shown={shown || undefined}
            data-now={step.playerId === p.id || undefined}
            data-me={p.id === meId || undefined}
          >
            <PlayerDot player={p} />
            <strong>{p.id === meId ? 'You' : p.name}</strong>
            <span className="fd-ledger-slips">
              {(result.tickets[p.id] ?? []).map((r) =>
                shown ? (
                  <StampedTicket key={r.ticket.id} result={r} partyMode={state.partyMode} />
                ) : (
                  <span key={r.ticket.id} className="fd-stamped is-waiting">
                    <StackPic stack={r.ticket.stack} />
                  </span>
                )
              )}
            </span>
            <b className="fd-ledger-sum" data-good={total > 0 || undefined}>
              {shown ? signedMoney(total) : '…'}
            </b>
            <span className="fd-ledger-cash">
              <img src={DERBY_ART.coin} alt="" /> {cashText(state, p, null, payout, false)}
            </span>
            <span className="fd-ledger-ready">{done && p.ready && <Check size={20} aria-label="Ready" />}</span>
          </li>
        );
      })}
    </ol>
  );
};

export const PayoutShow: React.FC<{
  state: DerbyState;
  payout: PayoutView;
  meId?: string | null;
  onSkip?: () => void;
}> = ({ state, payout, meId, onSkip }) => {
  const { result, step, done } = payout;
  return (
    <div className="fd-payout" data-step={step.kind} data-many={state.players.length > 5 || undefined}>
      <div className="fd-payout-top">
        <Podium order={result.order} runners={result.runners} />
        <div className="fd-payout-title">
          <h2>
            {result.order[0]
              ? result.runners[result.order[0]].status === 'dq'
                ? `All mascots DQed in Race ${result.race}!`
                : `${MASCOTS[result.order[0]].name} wins Race ${result.race}!`
              : 'Race Complete!'}
          </h2>
          <p>
            Side Bet: <b>{SIDE_BETS[result.sideBet].short}</b> → <strong>{result.sideBetYes ? 'YES!' : 'NO'}</strong>
          </p>
        </div>
        {onSkip && !done && (
          <button type="button" className="fd-btn is-quiet" onClick={onSkip}>
            <FastForward size={17} /> Skip ahead
          </button>
        )}
      </div>

      {step.kind === 'sidebet' && (
        <section className="fd-payout-shots">
          <SideBetCard id={result.sideBet} yes={result.sideBetYes} />
        </section>
      )}

      {result.partyPots && (
        <div className="fd-party-pots" aria-label="Split pot payouts">
          {([1, 2, 3] as const).map((place) => {
            const p = result.partyPots![place];
            return (
              <span key={place}>
                <b>{placeWord(place)} (${p.pot})</b>{' '}
                {p.winners > 0 ? `÷ ${p.winners} = $${p.share}` : 'no winners'}
              </span>
            );
          })}
          <span>
            <b>Side Bet (${result.partyPots.side.pot})</b>{' '}
            {result.partyPots.side.winners > 0 ? `÷ ${result.partyPots.side.winners} = $${result.partyPots.side.share}` : 'no winners'}
          </span>
        </div>
      )}

      {(step.kind === 'player' || done) && <Ledger state={state} payout={payout} meId={meId} />}
    </div>
  );
};

/** Final standings + official $0–$100+ Life Outcomes from the Hot Streak rulebook. */
export const ChampionBoard: React.FC<{
  state: DerbyState;
  crowning: Crowning;
  meId?: string | null;
  brief?: boolean;
  show?: boolean;
  drums?: number;
  children?: React.ReactNode;
}> = ({ state, crowning, meId, brief, show, drums = 0, children }) => {
  const rows = standings(state);
  const names = state.winners.map((id) => getPlayer(state, id)!);
  const hidden = (i: number) => !crowning.crowned && i < rows.length - crowning.shown;
  const left = crowning.crowned ? null : crowning.finalists?.map((id) => getPlayer(state, id)!) ?? null;
  const coin = (
    <span className="fd-champion-coin" data-hit={!crowning.crowned && drums > 0 ? drums % 2 : undefined}>
      <img src={DERBY_ART.coin} alt="" />
    </span>
  );

  return (
    <div className="fd-champion" data-crowned={crowning.crowned || undefined} data-show={show || undefined}>
      {show && crowning.crowned && <Confetti />}
      <header>
        {(!show || crowning.crowned) && coin}
        <div aria-live="polite">
          <p>{crowning.crowned ? 'Hot Streak Champion!' : show || brief ? 'And the champion is…' : 'Final Count'}</p>
          <h2>
            {crowning.crowned
              ? youFirst(names.map((p) => (p.id === meId ? 'You' : p.name))).join(' & ')
              : left
              ? `${orNames(youFirst(left.map((p) => (p.id === meId ? 'You' : p.name))))}?`
              : show
              ? 'Final Count'
              : '…'}
          </h2>
        </div>
      </header>

      <div className="fd-champion-cols">
        <ol className="fd-finalrank" aria-label="Final standings">
          {rows.map((p, i) => (
            <li
              key={p.id}
              data-hidden={hidden(i) || undefined}
              data-me={p.id === meId || undefined}
              data-won={state.winners.includes(p.id) || undefined}
            >
              <i>{hidden(i) ? i + 1 : 1 + rows.filter((o) => o.cash > p.cash).length}</i>
              <PlayerDot player={p} />
              <span><strong>{p.id === meId ? 'You' : p.name}</strong></span>
              <b>{money(p.cash)}</b>
            </li>
          ))}
        </ol>

        {show && !crowning.crowned && (
          <div className="fd-champion-wait">
            {left && (
              <ul data-many={left.length > 2 || undefined}>
                {left.map((p, i) => (
                  <li key={p.id} style={{ '--i': i / left.length } as React.CSSProperties}>
                    <PlayerDot player={p} />
                    <b style={fit(p.name)}>{p.name}</b>
                  </li>
                ))}
              </ul>
            )}
            {coin}
            <p>Drumroll! Tap the drum on your phone.</p>
          </div>
        )}

        {!brief && crowning.crowned && (
          <ul className="fd-awards" aria-label="Life outcomes">
            {[...rows]
              .sort((a, b) => Number(b.id === meId) - Number(a.id === meId))
              .map((p, i) => (
                <li key={p.id} style={{ '--i': i } as React.CSSProperties}>
                  <span><PlayerDot player={p} /> {p.id === meId ? 'You' : p.name} ({money(p.cash)})</span>
                  <p>{state.lifeOutcomes[p.id] ?? lifeOutcomeFor(p.cash)}</p>
                </li>
              ))}
          </ul>
        )}
      </div>

      {crowning.crowned && children}

      {show && (
        <div className="fd-party" aria-hidden="true">
          {MASCOT_IDS.map((id) => (
            <img key={id} src={mascotArt(id)} alt="" />
          ))}
        </div>
      )}
    </div>
  );
};

export const MyPayout: React.FC<{ state: DerbyState; meId: string; payout: PayoutView }> = ({
  state,
  meId,
  payout,
}) => {
  const { result, paid } = payout;
  const shown = paid.has(meId);
  const total = winnings(result, meId);

  return (
    <section className="fd-mypay" data-shown={shown || undefined}>
      {shown && (
        <p className="fd-mypay-sum" data-good={total > 0 || undefined}>
          <b>{signedMoney(total)}</b>{' '}
          <span>{isFinal(state) ? 'in the Final' : `Now you have ${money(getPlayer(state, meId)!.cash)}`}</span>
        </p>
      )}
      <SideBetCard id={result.sideBet} yes={result.sideBetYes} compact />
      {(result.tickets[meId] ?? []).map((r) =>
        shown ? <StampedTicket key={r.ticket.id} result={r} partyMode={state.partyMode} /> : <TicketBadge key={r.ticket.id} ticket={r.ticket} partyMode={state.partyMode} />
      )}
    </section>
  );
};
