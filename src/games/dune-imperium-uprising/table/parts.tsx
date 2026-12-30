import React from 'react';
import { Check, Info, Star, Swords } from 'lucide-react';
import { DIU_TOKEN_ASSETS } from '../assets';
import { cardImg, contractImg, intrigueImg } from '../std/assets';
import { CARDS, CONTRACTS, INTRIGUES } from '../std/data';
import type { CardInst } from '../six/types';
import {
  agentsLeft, book, colorOf, isCommander, nameOf, playerAt, plural, seatOrder, shelves, small, spaceFacts, strengthOf, tileName, waitingSeat, who,
  type AnyPrompt, type AnyState, type Seat, type SpaceKey,
} from './facts';
import type { Inspect } from './dialogs';
import { Portrait } from './Portrait';

type Look = (i: Inspect) => void;

export const Res: React.FC<{ k: 'solari' | 'spice' | 'water'; n: number }> = ({ k, n }) => (
  <span className="dsx-res" title={k === 'solari' ? 'Solari' : k}><img src={DIU_TOKEN_ASSETS[k]} alt={k === 'solari' ? 'Solari' : k} />{n}</span>
);

// ---- Players ------------------------------------------------------------------------
export const Seats: React.FC<{ s: AnyState; me: Seat | null; small: boolean; onPlayer: (seat: Seat) => void }> = ({ s, me, small: tight, onPlayer }) => (
  <section className="dsx-seats" data-n={s.players.length} aria-label="Players">
    {seatOrder(s).map((seat) => {
      const p = playerAt(s, seat);
      const agents = agentsLeft(s, seat);
      const strength = strengthOf(s, seat);
      const fights = !isCommander(s, seat);
      return (
        <button
          key={seat} type="button" className="dsx-seat" style={{ ['--seat' as string]: colorOf(s.mode, seat) }} data-glide-spot={`seat-${seat}`}
          data-active={waitingSeat(s) === seat || undefined} data-me={seat === me || undefined} data-done={p.revealed || undefined} data-first={seat === s.first || undefined} onClick={() => onPlayer(seat)}
          aria-label={`${who(s, seat, me)}: ${plural(p.vp, 'point')}${fights ? `, strength ${strength}` : ', Commander'}, ${p.revealed ? 'done for this round' : `${plural(agents, 'Agent')} left`}${seat === s.first ? ', starts the round' : ''}`}
        >
          {!tight && <span className="dsx-seat-face"><Portrait id={p.leader} flipped={p.reverendMother} />{seat === s.first && <small>starts</small>}</span>}
          <span className="dsx-seat-top"><strong>{seat === me ? 'You' : tileName(s, seat)}</strong>{!tight && <b><Star size={13} aria-hidden="true" />{p.vp}</b>}</span>
          {tight ? (
            <span className="dsx-seat-nums">
              <b><Star size={13} aria-hidden="true" />{p.vp}</b>
              {fights && <span><Swords size={13} aria-hidden="true" />{strength}</span>}
              <span>{p.revealed ? <Check size={14} aria-hidden="true" /> : <><img src={DIU_TOKEN_ASSETS.agent} alt="" />{agents}</>}</span>
            </span>
          ) : (
            <>
              <span className="dsx-seat-nums"><Res k="solari" n={p.solari} /><Res k="spice" n={p.spice} /><Res k="water" n={p.water} /></span>
              <span className="dsx-seat-sub">
                {p.revealed ? 'Revealed' : plural(agents, 'Agent')}{!fights ? ' · Commander' : p.intrigues.length > 0 && ` · ${plural(p.intrigues.length, 'Intrigue card')}`}
              </span>
            </>
          )}
        </button>
      );
    })}
  </section>
);

// ---- Market -------------------------------------------------------------------------
export const Contracts: React.FC<{ s: AnyState; me: Seat | null; onLook: Look }> = ({ s, me, onLook }) => {
  const p = me != null ? playerAt(s, me) : null;
  const one = (c: CardInst, done = false) => (
    <button key={c.uid} type="button" className={done ? 'is-done' : ''} onClick={() => onLook({ kind: 'contract', id: c.id })} aria-label={`Contract ${CONTRACTS[c.id]!.name}${done ? ', done' : ''}`}><img src={contractImg(c.id)} alt="" /></button>
  );
  const own = p ? [...p.contracts, ...p.completed] : [];
  return (
    <>
      <div className="dsx-shelf"><h3>Contracts to take<small>{s.contractDeck.length} more in the pile</small></h3><div className="dsx-contracts">{s.contracts.length ? s.contracts.map((c) => one(c)) : <p>None are left. Taking a contract gives 2 Solari now.</p>}</div></div>
      {s.sardaukarContracts.length > 0 && <div className="dsx-shelf"><h3>Sardaukar contracts<small>Only Shaddam can take these</small></h3><div className="dsx-contracts">{s.sardaukarContracts.map((c) => one(c))}</div></div>}
      {p && own.length > 0 && <div className="dsx-shelf"><h3>Your contracts<small>{p.completed.length} done</small></h3><div className="dsx-contracts">{p.contracts.map((c) => one(c))}{p.completed.map((c) => one(c, true))}</div></div>}
    </>
  );
};

export const Market: React.FC<{ s: AnyState; me: Seat | null; reveal: AnyPrompt | null; onLook: (card: string, offer: string) => void; onBuy: (id: string) => void }> = ({ s, me, reveal, onLook, onBuy }) => (
  <>
    {shelves(s, me ?? 0).map(({ title, note, cards }) => (
      <div key={title} className="dsx-shelf">
        <h3>{title}<small>{note}</small></h3>
        <div className="dsx-cards">
          {cards.map((o) => {
            const b = reveal?.options.find((x) => x.id === `buy:${o.id}`);
            return (
              <div key={o.id} className="dsx-card" data-legal={b && !b.disabled || undefined} data-off={b?.disabled ? true : undefined}>
                <button type="button" className="dsx-card-art" onClick={() => onLook(o.card, o.id)} aria-label={`Read ${CARDS[o.card]!.name}, costs ${o.cost}`}><img src={cardImg(o.card)} alt="" loading="lazy" /></button>
                {b && <button type="button" className="dsx-buy" disabled={Boolean(b.disabled)} onClick={() => onBuy(b.id)}>{b.disabled ? `Costs ${o.cost}` : `Buy for ${o.cost}`}</button>}
              </div>
            );
          })}
        </div>
      </div>
    ))}
  </>
);

// ---- Places for a card --------------------------------------------------------------
export const Places: React.FC<{ s: AnyState; ids: readonly SpaceKey[]; focus: SpaceKey | null; onSpace: (id: SpaceKey) => void }> = ({ s, ids, focus, onSpace }) => (
  <ul className="dsx-places">
    {ids.map((id) => {
      const x = spaceFacts(s, id);
      return (
        <li key={id}>
          <button type="button" data-focus={id === focus || undefined} onClick={() => onSpace(id)}>
            <strong>{x.name}{x.fight && <Swords size={14} aria-label="Troops can go into the fight" />}</strong>
            <em>{x.price || 'free'}</em>
            <span>{x.text}{x.faction && ` 1 Influence with the ${x.faction}.`}</span>
          </button>
        </li>
      );
    })}
  </ul>
);

// ---- Hand ---------------------------------------------------------------------------
export interface HandProps {
  s: AnyState;
  me: Seat;
  /** Hand cards and Intrigue cards that can be played now. */
  usable: ReadonlySet<string>;
  /** Now is the time to choose a card. */
  choosing: boolean;
  uid: string | null;
  touch: boolean;
  onCard: (c: CardInst) => void;
  onIntrigue: (c: CardInst) => void;
  onLook: Look;
}
export const Hand: React.FC<HandProps> = ({ s, me, usable, choosing, uid, touch, onCard, onIntrigue, onLook }) => {
  const p = playerAt(s, me);
  return (
    <div className="dsx-hand-row">
      {p.hand.map((c, i) => (
        <div key={c.uid} className="dsx-card" data-chosen={uid === c.uid || undefined} data-legal={usable.has(c.uid) || undefined} data-off={choosing && !usable.has(c.uid) || undefined}>
          <button type="button" className="dsx-card-art" aria-pressed={choosing ? uid === c.uid : undefined} aria-label={`${CARDS[c.id]!.name}. ${book(s.mode).cardLines(c.id).map((l) => `${l.when}: ${l.text}.`).join(' ')}`} onClick={() => onCard(c)}>
            <img src={cardImg(c.id)} alt="" />{choosing && i < 9 && !touch && <kbd>{i + 1}</kbd>}
          </button>
          {!touch && <button type="button" className="dsx-i" aria-label={`Read ${CARDS[c.id]!.name}`} onClick={() => onLook({ kind: 'card', id: c.id })}><Info size={15} /></button>}
        </div>
      ))}
      {p.intrigues.map((c) => (
        <div key={c.uid} className="dsx-card is-intrigue" data-legal={usable.has(c.uid) || undefined}>
          <button type="button" className="dsx-card-art" aria-label={`Intrigue card: ${INTRIGUES[c.id]!.name}`} onClick={() => onIntrigue(c)}><img src={intrigueImg(c.id)} alt="" /></button>
        </div>
      ))}
      {!p.hand.length && !p.intrigues.length && <p className="dsx-note">Your hand is empty.</p>}
    </div>
  );
};

// ---- Log ----------------------------------------------------------------------------
export const Log: React.FC<{ s: AnyState; me: Seat | null }> = ({ s, me }) => {
  const list = [...s.log].reverse();
  return (
    <ol className="dsx-log">
      {list.map((l, i) => (
        <li key={l.id}>
          {list[i - 1]?.round !== l.round && l.round > 0 && <h3>Round {l.round}</h3>}
          {l.seat == null ? l.text : <><b style={{ color: colorOf(s.mode, l.seat) }}>{l.seat === me ? 'You' : nameOf(s, l.seat)}</b> {small(l.text)}</>}
        </li>
      ))}
    </ol>
  );
};
