import React, { useEffect, useRef, useState } from 'react';
import { Check, Info, Undo2 } from 'lucide-react';
import { CoachTip, buzz, type FirstTimeTips, type FreshScreen } from '../../hub/partyCoach';
import { PartyDialog } from '../../hub/PartyDialog';
import { useMediaQuery } from '../../hub/useViewport';
import { fit } from '../../hub/words';
import { DERBY_ART, mascotArt } from './assets';
import type { CheerCounts } from './cheers';
import { MASCOTS, MASCOT_IDS, cardFootnote, cardText, slipsPerPlayer, tricksToSneak } from './data';
import { getPlayer, openSlips } from './engine';
import { PlayerDot, RaceCardFace, SlipPic, TrickChip, money, slipTitle } from './pieces';
import { BetRows, Chance, FormChips, RumorLine, SlipStand } from './SlipStand';
import type { DerbyAction, DerbyPlayer, DerbyState, MascotId, RaceCard, Slip } from './types';

/* What a player does before the race: bet, then cheat. */

interface StepProps {
  state: DerbyState;
  me: DerbyPlayer;
  tips: FirstTimeTips;
  times: number;
  offline: boolean;
  /** Fades a new screen in. */
  fresh: FreshScreen;
  onAction: (action: DerbyAction) => void;
}

const pays = (slip: Slip, times: number) => (slip.mascot
  ? `1st ${money(slip.first * times)} · 2nd ${money(slip.second * times)}`
  : `${money(slip.first * times)} if it happens`);

/** A bet of this player, in a slot that was there from the start. */
export const BetChip: React.FC<{ slip: Slip; times: number }> = ({ slip, times }) => (
  <span className="fd-bet" data-long={slip.longShot ?? undefined} style={{ '--slip': slip.mascot ? MASCOTS[slip.mascot].color : '#a855f7', ...fit(slipTitle(slip)) } as React.CSSProperties}>
    <SlipPic slip={slip} /><span><b>{slipTitle(slip)}</b><small>{slip.second ? `${money(slip.first * times)} or ${money(slip.second * times)}` : money(slip.first * times)}</small></span>
  </span>
);

/** The secret cards, with what each one does. */
const MyCards: React.FC<{ cards: readonly RaceCard[]; sneak: number; onClose: () => void }> = ({ cards, sneak, onClose }) => (
  <PartyDialog title="Your secret cards" onClose={onClose} maxWidth={620} className="fd-pop">
    <p>When all bets are in, you sneak {sneak === 1 ? 'one of these' : `${sneak} of these`} into the deck. Nobody sees which. So bet to match!</p>
    <div className="fd-cardrow">{cards.map((c) => <RaceCardFace key={c.id} card={c} />)}</div>
  </PartyDialog>
);

/** How long “Lefty is yours!” stays. */
const YOURS_MS = 2600;

export interface BettingProps extends StepProps {
  phone: boolean;
  tv: boolean;
  /** The slip this player has got ready. It is the mascot that counts: if somebody takes the top slip, the next one is offered. */
  choice: Slip | null;
  onChoose: (slip: Slip | null) => void;
  cheered: CheerCounts;
  onCheer: (id: MascotId) => void;
  onInspect: (id: MascotId) => void;
}

export const Betting: React.FC<BettingProps> = ({
  state, me, tips, times, offline, fresh, phone, tv, choice, onChoose, cheered, onCheer, onAction, onInspect,
}) => {
  const [cardsOpen, setCardsOpen] = useState(false);
  const calm = useMediaQuery('(prefers-reduced-motion: reduce)');
  // The whole stand needs a big screen. Anything smaller shows rows.
  const stand = useMediaQuery('(min-width: 1180px) and (min-height: 700px)');
  const myTurn = state.draft[0] === me.id;
  const more = state.draft.includes(me.id);
  const slip = choice && more ? openSlips(state).find((s) => (choice.mascot ? s.mascot === choice.mascot : s.id === choice.id)) ?? null : null;
  const taker = choice && more && slip?.id !== choice.id ? state.players.find((p) => p.id !== me.id && p.slips.some((s) => s.id === choice.id)) : null;
  const sneak = tricksToSneak(state.players.length);
  // The TV shows who picks when. The whole draft of a full table doesn't fit here, so only as many picks as there are players.
  const order = tv ? [] : state.draft.slice(0, state.players.length);

  // Bought! Say so where the thumb still is, and show the slot it went into.
  const [yours, setYours] = useState<Slip | null>(null);
  const had = useRef(me.slips.length);
  const count = me.slips.length;
  useEffect(() => {
    const bought = count > had.current;
    had.current = count;
    if (!bought) return;
    setYours(me.slips[count - 1]);
    if (phone) window.scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });
    const timer = window.setTimeout(() => setYours(null), YOURS_MS);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count]);

  const choose = more ? (s: Slip) => { buzz(8); onChoose(s); } : null;
  const take = () => {
    if (!slip) return;
    onAction({ type: 'TAKE_SLIP', playerId: me.id, slipId: slip.id });
    onChoose(null);
    if (tips.isNew('bet')) tips.gotIt('bet');
  };
  return (
    <div className="fd-panel" data-phase="betting" {...fresh}>
      <CoachTip tips={tips} id="bet" title="How a bet works">
        First place pays you the big number, second place the small one. The best slip on each mascot goes first!
      </CoachTip>
      {order.length > 0 && (
        <ol className="fd-draft" aria-label="Who picks next" data-many={order.length > 6 || undefined}>
          {order.map((id, i) => {
            const p = getPlayer(state, id)!;
            return <li key={`${id}-${state.draft.length - i}`} data-now={i === 0 || undefined} data-me={id === me.id || undefined}><PlayerDot player={p} />{i === 0 && <b>{id === me.id ? 'You' : p.name}</b>}</li>;
          })}
        </ol>
      )}
      <section className="fd-mine" aria-label="What you have">
        <h3>Your bets</h3>
        <ol>
          {Array.from({ length: slipsPerPlayer(state.players.length) }, (_, i) => (
            <li key={i}>{me.slips[i] ? <BetChip slip={me.slips[i]} times={times} /> : <span className="fd-bet is-open">Bet {i + 1}</span>}</li>
          ))}
        </ol>
        <button type="button" onClick={() => setCardsOpen(true)} aria-label="See what your secret cards do">
          <b>Your secret cards <Info size={17} aria-hidden="true" /></b>
          <span>{me.hand.map((c) => <TrickChip key={c.id} card={c} />)}</span>
        </button>
      </section>
      {!tv && !stand && <div className="fd-newsbox">{state.news.map((r) => <RumorLine key={r.mascot} rumor={r} />)}</div>}
      {stand
        ? <SlipStand state={state} picked={slip?.id} onTake={choose} onInspect={onInspect} meId={me.id} cheered={cheered} />
        : <BetRows state={state} picked={slip?.id} onTake={choose} onInspect={onInspect} wide={!phone} onCheer={offline ? undefined : onCheer} cheered={cheered} />}
      {(more || yours) && (
        <div className="fd-confirm" role="group" aria-label="Your choice" data-yours={yours ? '' : undefined}>
          {yours ? <p role="status"><Check size={24} aria-hidden="true" /> <span>{slipTitle(yours)} is yours!<small>{pays(yours, times)}</small></span></p> : (
            <>
              {taker && <p role="status">{taker.name} took {slip ? `the ${money(choice!.first * times)} one. This is the next.` : 'that one. Pick another.'}</p>}
              {slip ? (
                <button type="button" className="fd-btn is-go is-big" disabled={!myTurn || offline} onClick={take}>
                  <span>{myTurn ? `Bet on ${slipTitle(slip)}` : `${slipTitle(slip)}: wait for your turn`}<small>{pays(slip, times)}</small></span>
                </button>
              ) : !taker && <p>{myTurn ? 'Tap a mascot to choose it' : 'Tap one now to be ready for your turn'}</p>}
            </>
          )}
        </div>
      )}
      {cardsOpen && <MyCards cards={me.hand} sneak={sneak} onClose={() => setCardsOpen(false)} />}
    </div>
  );
};

/** Who has money on what, and what is in the deck: all that a cheat has to go on. */
export const WhoBetWhat: React.FC<{ state: DerbyState; meId: string }> = ({ state, meId }) => {
  const fans = (test: (s: Slip) => boolean) => state.players.flatMap((p) => p.slips.filter(test).map((s) => (
    <span key={s.id} data-me={p.id === meId || undefined}><PlayerDot player={p} /></span>
  )));
  const shots = state.players.flatMap((p) => p.slips.filter((s) => s.longShot).map((s) => ({ p, s })));
  return (
    <section className="fd-who" aria-label="What everyone bet on">
      <h3>What everyone bet on</h3>
      <ul>
        {MASCOT_IDS.map((id) => {
          const backers = fans((s) => s.mascot === id);
          return (
            <li key={id} style={{ '--slip': MASCOTS[id].color } as React.CSSProperties}>
              <img src={mascotArt(id)} alt="" />
              <b>{MASCOTS[id].name}</b><Chance state={state} id={id} />
              <span className="fd-who-fans">{backers.length ? backers : <small>nobody</small>}</span>
              <FormChips id={id} news={state.news} />
            </li>
          );
        })}
      </ul>
      {shots.length > 0 && <p>{shots.map(({ p, s }) => <span key={s.id}><PlayerDot player={p} /> {slipTitle(s)}</span>)}</p>}
    </section>
  );
};

/** What a trick card would do for this player's bets. */
function effect(card: RaceCard, me: DerbyPlayer): { text: string; good: boolean } | null {
  if (!card.who) return null;
  const { name } = MASCOTS[card.who];
  const helps = card.move === 'run' || card.move === 'shove';
  const mine = me.slips.some((s) => s.mascot === card.who);
  if (mine) return { text: helps ? `Helps ${name}, your bet` : `Hurts ${name}, your bet`, good: helps };
  return { text: helps ? `Helps ${name}. You didn’t bet on ${name}` : `Slows ${name} down. Good for you`, good: !helps };
}

/** `apart`: what everyone bet on is on the big half of the screen already. */
export const Fixing: React.FC<StepProps & { apart: boolean }> = ({ state, me, tips, times, offline, fresh, apart, onAction }) => {
  const [picked, setPicked] = useState<string[]>([]);
  const need = tricksToSneak(state.players.length);
  const waiting = state.players.filter((p) => p.sneaked === null);
  const last = waiting.length === 1;
  const toggle = (id: string) => {
    buzz(8);
    // With one card to pick, a second tap on it changes nothing: whoever taps twice means yes.
    setPicked((list) => (need === 1 ? [id] : list.includes(id) ? list.filter((x) => x !== id) : [...list, id].slice(-need)));
  };
  const facts = (
    <>
      <section className="fd-mine" aria-label="Your bets">
        <h3>Your bets</h3>
        <ol>{me.slips.map((s) => <li key={s.id}><BetChip slip={s} times={times} /></li>)}</ol>
      </section>
      {!apart && <WhoBetWhat state={state} meId={me.id} />}
    </>
  );
  if (me.sneaked) {
    return (
      <div className="fd-panel" data-phase="fixing" {...fresh}>
        <section className="fd-envelope">
          <div className="fd-envelope-art">
            <div>{me.sneaked.map((c) => <RaceCardFace key={c.id} card={c} brief />)}</div>
            <img src={DERBY_ART.envelope} alt="" />
          </div>
          <p>In it goes. The race starts when every envelope is in.</p>
          <ul>{waiting.map((p) => <li key={p.id}><PlayerDot player={p} /> {p.name} is choosing…</li>)}</ul>
          <button type="button" className="fd-btn is-quiet" disabled={offline} onClick={() => onAction({ type: 'TAKE_BACK', playerId: me.id })}><Undo2 size={17} /> Change my mind</button>
        </section>
        {facts}
      </div>
    );
  }
  const seal = () => {
    buzz([12, 40, 20]);
    onAction({ type: 'SNEAK', playerId: me.id, cardIds: picked });
    if (tips.isNew('sneak')) tips.gotIt('sneak');
  };
  return (
    <div className="fd-panel" data-phase="fixing" {...fresh}>
      <CoachTip tips={tips} id="sneak" title="Yes, you are allowed to cheat">
        Help a mascot you bet on, or trip up another one. Keep a straight face when your card comes up!
      </CoachTip>
      <div className="fd-hand">
        {me.hand.map((card) => {
          const does = effect(card, me);
          return (
            <button key={card.id} type="button" aria-pressed={picked.includes(card.id)} onClick={() => toggle(card.id)}>
              <RaceCardFace card={card} brief />
              <span>
                <strong>{cardText(card)}</strong>
                {cardFootnote(card) && <small>{cardFootnote(card)}</small>}
                {does && <em data-good={does.good || undefined}>{does.text}</em>}
              </span>
              <i aria-hidden="true">{picked.includes(card.id) && <Check size={20} />}</i>
            </button>
          );
        })}
      </div>
      {facts}
      <div className="fd-confirm">
        <button type="button" className="fd-btn is-go is-big" disabled={picked.length !== need || offline} onClick={seal}>
          {picked.length !== need ? (need === 1 ? 'Pick a card first' : picked.length ? 'Pick one more' : 'Pick two cards first') : last ? 'Seal it and start the race' : 'Seal the envelope'}
        </button>
      </div>
    </div>
  );
};
