import React, { useLayoutEffect, useRef } from 'react';
import { Check, FastForward } from 'lucide-react';
import { fit, youFirst } from '../../hub/words';
import { DERBY_ART, mascotArt } from './assets';
import { HUNCH_MIN_PLAYERS, HUNCH_PAY, LONG_SHOTS, MASCOTS, MASCOT_IDS } from './data';
import { cheatTally, getPlayer, isFinal, standings, winnings } from './engine';
import { Confetti, PlayerDot, RaceCardFace, SlipPic, SlipTicket, TrickChip, money, signedMoney, slipTitle } from './pieces';
import { cashText, orNames, shownCash, someNames, verdict, type Crowning, type PayoutView } from './payout';
import type { DerbyPlayer, DerbyState, MascotId, RaceResult, SlipResult, SneakResult } from './types';

/** First and second on the winner's stand, and the rest looking on. */
export const Podium: React.FC<{ first: MascotId | null; second: MascotId | null; others?: MascotId[] }> = ({ first, second, others = [] }) => (
  <div className="fd-podium">
    <img className="fd-podium-stand" src={DERBY_ART.podium} alt="" />
    {second && <img className="is-second" src={mascotArt(second, 'cheer')} alt={`${MASCOTS[second].name}, second`} />}
    {first && <img className="is-first" src={mascotArt(first, 'cheer')} alt={`${MASCOTS[first].name}, first`} />}
    {others[0] && <img className="is-third" src={mascotArt(others[0], 'stand')} alt="" />}
  </div>
);

/** A slip with its result stamped on it. */
const StampedSlip: React.FC<{ result: SlipResult }> = ({ result }) => (
  <span className="fd-stamped" data-hit={result.hit || undefined}>
    <SlipPic slip={result.slip} />
    <span>
      {slipTitle(result.slip)}
      {result.place && <i> {result.place === 1 ? '1st' : '2nd'}</i>}
    </span>
    <b>{signedMoney(result.amount)}</b>
  </span>
);

const tallyText = ({ caught, fooled }: { caught: number; fooled: number }) =>
  [...(caught ? [`Caught ${caught}`] : []), ...(fooled ? [`Fooled ${fooled}`] : [])].join(' · ');

/** What playing detective brought, on the same kind of slip. */
const StampedHunch: React.FC<{ result: RaceResult; playerId: string }> = ({ result, playerId }) => (
  <span className="fd-stamped is-hunch" data-hit>
    <img className="fd-pic" src={DERBY_ART.binoculars} alt="" /><span>{tallyText(cheatTally([result], playerId))}</span><b>{signedMoney(result.hunchPay[playerId])}</b>
  </span>
);

/** One secret card at a time: first who points at whom, then whose it really was. */
const SecretReveal: React.FC<{ state: DerbyState; payout: PayoutView; meId?: string | null }> = ({ state, payout, meId }) => {
  const { result, step, told } = payout;
  const nameOf = (id: string) => (id === meId ? 'You' : getPlayer(state, id)?.name ?? '');
  const owner = (sneak: SneakResult) => getPlayer(state, sneak.playerId)!;
  if (step.kind === 'unseen') {
    const late = result.sneaks.filter((s) => !s.seen);
    return (
      <section className="fd-reveal is-unseen">
        <h2>{late.length === 1 ? 'This one never came up' : 'These never came up'}</h2>
        <ul>{late.map((s) => <li key={s.card.id}><RaceCardFace card={s.card} brief /><strong><PlayerDot player={owner(s)} /> {nameOf(s.playerId)}</strong></li>)}</ul>
      </section>
    );
  }
  const seen = result.sneaks.filter((s) => s.seen);
  const sneak = seen.find((s) => s.card.id === step.cardId);
  if (!sneak) return null;
  const open = told.has(sneak.card.id);
  const pointed = state.hunches[sneak.card.id] ?? {};
  const accused = state.players.map((p) => ({ p, by: state.players.filter((o) => pointed[o.id] === p.id) })).filter((a) => a.by.length);
  const detectives = state.players.length >= HUNCH_MIN_PLAYERS;
  return (
    <section className="fd-reveal" data-open={open || undefined}>
      <div className="fd-reveal-now" key={sneak.card.id}>
        <RaceCardFace card={sneak.card} />
        <div>
          <h2 aria-live="polite">{open ? <>It was <PlayerDot player={owner(sneak)} /> {sneak.playerId === meId ? 'you' : owner(sneak).name}!</> : detectives ? 'Whose card was that?' : 'A secret card!'}</h2>
          {detectives && (
            <ul className="fd-accused" aria-label="Who points at whom">
              {accused.map(({ p, by }) => (
                <li key={p.id} data-right={(open && p.id === sneak.playerId) || undefined} data-wrong={(open && p.id !== sneak.playerId) || undefined}>
                  <span>{by.map((o) => <PlayerDot key={o.id} player={o} />)}</span><i aria-label="point at">👉</i><b><PlayerDot player={p} /> {nameOf(p.id)}</b>
                </li>
              ))}
              {!accused.length && <li>Nobody had a clue</li>}
            </ul>
          )}
          <ul className="fd-verdict">
            {open && detectives && verdict(sneak, result.double ? 2 : 1, nameOf).map((v) => <li key={v.kind} data-kind={v.kind}>{v.text} <b>{v.pay}</b></li>)}
          </ul>
        </div>
      </div>
      <ol className="fd-strip" aria-label="All secret cards">
        {seen.map((s) => (
          <li key={s.card.id} data-now={s === sneak || undefined}><TrickChip card={s.card} />{told.has(s.card.id) ? <strong><PlayerDot player={owner(s)} /> {nameOf(s.playerId)}</strong> : <strong>?</strong>}</li>
        ))}
      </ol>
    </section>
  );
};

/** Rows that trade places glide past each other instead of jumping. Each row says who it is with `data-row`. */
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
      // The one that has just been counted climbs over the others.
      if (moved && !calm) row.animate([{ transform: `translateY(${moved}px)`, zIndex: moved > 0 ? 1 : 0 }, { transform: 'none', zIndex: moved > 0 ? 1 : 0 }], { duration: 650, easing: 'cubic-bezier(.3, .1, .2, 1)' });
    }
    tops.current = now;
  });
  return list;
}

/** Everybody in one line: the bets, the secret cards, what playing detective brought, and the money. */
const Ledger: React.FC<{ state: DerbyState; payout: PayoutView; meId?: string | null }> = ({ state, payout, meId }) => {
  const { result, step, paid, done } = payout;
  // The richest go on top, except in the Final: the order would give the champion away.
  const worth = (p: DerbyPlayer) => (isFinal(state) ? result.cashBefore[p.id] : shownCash(state, p, null, payout));
  const rows = [...state.players].sort((a, b) => worth(b) - worth(a));
  const list = useGlidingRows();
  return (
    <ol className="fd-ledger" aria-label="Winnings" ref={list}>
      <li className="fd-ledger-head" aria-hidden="true"><span /><span /><span>Bets</span><span>Sneaked in</span><span>This race</span><span>Money</span><span /></li>
      {rows.map((p) => {
        const shown = paid.has(p.id);
        const total = winnings(result, p.id);
        return (
          <li key={p.id} data-row={p.id} data-shown={shown || undefined} data-now={step.playerId === p.id || undefined} data-me={p.id === meId || undefined}>
            <PlayerDot player={p} />
            <strong>{p.id === meId ? 'You' : p.name}</strong>
            <span className="fd-ledger-slips">
              {result.slips[p.id].map((r) => (shown
                ? <StampedSlip key={r.slip.id} result={r} />
                : <span key={r.slip.id} className="fd-stamped is-waiting"><SlipPic slip={r.slip} /></span>))}
              {shown && result.hunchPay[p.id] > 0 && <StampedHunch result={result} playerId={p.id} />}
            </span>
            <span className="fd-ledger-sneaks">{result.sneaks.filter((s) => s.playerId === p.id).map((s) => <span key={s.card.id} data-unseen={!s.seen || undefined}><TrickChip card={s.card} />{!s.seen && <small>never came up</small>}</span>)}</span>
            <b className="fd-ledger-sum" data-good={total > 0 || undefined}>{shown ? signedMoney(total) : '…'}</b>
            <span className="fd-ledger-cash"><img src={DERBY_ART.coin} alt="" /> {cashText(state, p, null, payout, false)}</span>
            <span className="fd-ledger-ready">{done && p.ready && <Check size={20} aria-label="Ready" />}</span>
          </li>
        );
      })}
    </ol>
  );
};

/** Payday on a shared screen: the podium, the long shots, who cheated, and then the money, one at a time. */
export const PayoutShow: React.FC<{ state: DerbyState; payout: PayoutView; meId?: string | null; onSkip?: () => void }> = ({ state, payout, meId, onSkip }) => {
  const { result, step, done } = payout;
  const shots = state.players.flatMap((p) => result.slips[p.id].filter((r) => r.slip.longShot).map((r) => ({ p, r })));
  return (
    <div className="fd-payout" data-step={step.kind} data-many={state.players.length > 5 || undefined}>
      <div className="fd-payout-top">
        <Podium first={result.first} second={result.second} others={result.order.slice(2)} />
        <div className="fd-payout-title">
          <h2>{result.first ? `${MASCOTS[result.first].name} wins!` : 'What a race!'}</h2>
          {result.second && <p>{MASCOTS[result.second].name} takes second.{result.double ? ' Everything counts double.' : ''}</p>}
        </div>
        {onSkip && !done && (
          <button type="button" className="fd-btn is-quiet" onClick={onSkip}><FastForward size={17} /> Skip ahead</button>
        )}
      </div>
      {step.kind === 'shots' && (
        <section className="fd-payout-shots">
          <h3>And the long shots?</h3>
          <ul>
            {shots.map(({ p, r }) => (
              <li key={r.slip.id} data-hit={r.hit || undefined}>
                <SlipPic slip={r.slip} /> <span><b>{LONG_SHOTS[r.slip.longShot!].name}</b><small>if {LONG_SHOTS[r.slip.longShot!].when}</small></span>
                <strong><PlayerDot player={p} /> {r.hit ? `It came in! ${signedMoney(r.amount)}` : 'Missed'}</strong>
              </li>
            ))}
          </ul>
        </section>
      )}
      {(step.kind === 'ask' || step.kind === 'secret' || step.kind === 'unseen') && <SecretReveal state={state} payout={payout} meId={meId} />}
      {(step.kind === 'player' || done) && <Ledger state={state} payout={payout} meId={meId} />}
    </div>
  );
};

/** The end of the night: who won it all, and the silly prizes. `brief` leaves out the prizes. */
export const ChampionBoard: React.FC<{
  state: DerbyState; crowning: Crowning; meId?: string | null; brief?: boolean; /** The whole screen of a TV: mascots, confetti, and a drum to wait with. */ show?: boolean;
  /** Taps on the drums, on all phones together. */ drums?: number; children?: React.ReactNode;
}> = ({ state, crowning, meId, brief, show, drums = 0, children }) => {
  const rows = standings(state);
  const names = state.winners.map((id) => getPlayer(state, id)!);
  // Read out from last place up. The last ones left stay a secret together.
  const hidden = (i: number) => !crowning.crowned && i < rows.length - crowning.shown;
  const left = crowning.crowned ? null : crowning.finalists?.map((id) => getPlayer(state, id)!) ?? null;
  const coin = <span className="fd-champion-coin" data-hit={!crowning.crowned && drums > 0 ? drums % 2 : undefined}><img src={DERBY_ART.coin} alt="" /></span>;
  return (
    <div className="fd-champion" data-crowned={crowning.crowned || undefined} data-show={show || undefined}>
      {show && crowning.crowned && <Confetti />}
      <header>
        {(!show || crowning.crowned) && coin}
        <div aria-live="polite">
          <p>{crowning.crowned ? 'Champion of the Foamhead Derby' : show || brief ? 'And the champion is…' : 'The final count'}</p>
          <h2>{crowning.crowned ? youFirst(names.map((p) => (p.id === meId ? 'You' : p.name))).join(' & ')
            : left ? `${orNames(youFirst(left.map((p) => (p.id === meId ? 'You' : p.name))))}?`
            : show ? 'The final count' : '…'}</h2>
        </div>
      </header>
      <div className="fd-champion-cols">
        <ol className="fd-finalrank" aria-label="Final standings">
          {rows.map((p, i) => (
            <li key={p.id} data-hidden={hidden(i) || undefined} data-me={p.id === meId || undefined} data-won={state.winners.includes(p.id) || undefined}>
              {/* A tie for first would show in the numbers. */}
              <i>{hidden(i) ? i + 1 : 1 + rows.filter((o) => o.cash > p.cash).length}</i>
              <PlayerDot player={p} />
              <span><strong>{p.id === meId ? 'You' : p.name}</strong><small>{tallyText(cheatTally(state.history, p.id))}</small></span>
              <b>{money(p.cash)}</b>
            </li>
          ))}
        </ol>
        {show && !crowning.crowned && (
          <div className="fd-champion-wait">
            {left && (
              <ul data-many={left.length > 2 || undefined}>
                {left.map((p, i) => <li key={p.id} style={{ '--i': i / left.length } as React.CSSProperties}><PlayerDot player={p} /><b style={fit(p.name)}>{p.name}</b></li>)}
              </ul>
            )}
            {coin}
            <p>Drumroll, everybody! Tap the drum on your phone.</p>
          </div>
        )}
        {!brief && crowning.crowned && (
          <ul className="fd-awards" aria-label="Awards">
            {[...rows].sort((a, b) => Number(b.id === meId) - Number(a.id === meId)).map((p, i) => (
              <li key={p.id} style={{ '--i': i } as React.CSSProperties}>
                <span><PlayerDot player={p} /> {p.id === meId ? 'You' : p.name}</span>
                {state.awards.filter((a) => a.playerId === p.id).map((a) => <p key={a.id}><strong>{a.title}</strong> {a.text}</p>)}
              </li>
            ))}
          </ul>
        )}
      </div>
      {crowning.crowned && children}
      {show && (
        <div className="fd-party" aria-hidden="true">{MASCOT_IDS.map((id) => <img key={id} src={mascotArt(id, crowning.crowned ? 'cheer' : 'stand')} alt="" />)}</div>
      )}
    </div>
  );
};

/** One player's own payday: the bets while they wait, then what came of them. */
export const MyPayout: React.FC<{ state: DerbyState; meId: string; payout: PayoutView; times: number }> = ({ state, meId, payout, times }) => {
  const { result, told } = payout;
  const shown = payout.paid.has(meId);
  const total = winnings(result, meId);
  const pay = money(HUNCH_PAY * times);
  const nameOf = (id: string) => getPlayer(state, id)?.name ?? '';
  // Only what this player had a hand in: their own cards, and the ones they pointed at somebody for.
  const detectives = state.players.length >= HUNCH_MIN_PLAYERS;
  const news = result.sneaks.filter((s) => told.has(s.card.id)).flatMap(({ card, playerId, seen, caughtBy, fooled }) => {
    const guess = state.hunches[card.id]?.[meId];
    if (playerId === meId) {
      if (!detectives) return [];
      const earned = `+${money(fooled * HUNCH_PAY * times)}`;
      const text = !seen ? 'Yours never came up. Bad luck.'
        : !caughtBy.length ? `You fooled everybody! ${earned}`
        : !fooled ? 'Everybody knew it was you.'
        : `${someNames(caughtBy.map(nameOf))} knew it was you. You fooled ${fooled === 1 ? 'one' : fooled}: ${earned}`;
      return [{ card, text, good: fooled > 0 }];
    }
    if (!guess) return [];
    return [guess === playerId ? { card, text: `You were right, it was ${nameOf(playerId)}! +${pay}`, good: true } : { card, text: `It was ${nameOf(playerId)}, not ${nameOf(guess)}.`, good: false }];
  });
  // In the order of the show first. Once it is over: what brought money.
  if (shown) news.sort((a, b) => Number(b.good) - Number(a.good));
  return (
    <section className="fd-mypay" data-shown={shown || undefined}>
      {shown && (
        <p className="fd-mypay-sum" data-good={total > 0 || undefined}>
          <b>{signedMoney(total)}</b> <span>{isFinal(state) ? 'in the Final' : `Now you have ${money(getPlayer(state, meId)!.cash)}`}</span>
        </p>
      )}
      {result.slips[meId].map((r) => (shown
        ? <StampedSlip key={r.slip.id} result={r} />
        : <SlipTicket key={r.slip.id} slip={r.slip} times={times} />))}
      {news.map(({ card, text, good }) => (
        <p key={card.id} className="fd-mypay-note" data-good={good || undefined}><TrickChip card={card} /> <span>{text}</span></p>
      ))}
    </section>
  );
};
