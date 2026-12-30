import React, { useEffect, useRef, useState } from 'react';
import { FOTF_ASSETS } from './assets';
import { REGIONS, SYMBOL_META } from './data';
import { andList, symbolCount } from './tell';
import type { PlayerCard, PlayerSeat, SymbolType } from './types';

export const SYMBOLS: readonly SymbolType[] = ['friendship', 'valor', 'cloak', 'ring'];

/** The symbols somebody has collected. */
export const Symbols: React.FC<{ seat: PlayerSeat }> = ({ seat }) => (
  <span className="fotf-symbols" aria-label={`Symbols: ${andList(SYMBOLS.map((s) => symbolCount(s, seat.tokens[s])))}`}>
    {SYMBOLS.map((s) => <span key={s} data-none={seat.tokens[s] === 0 || undefined}><img src={FOTF_ASSETS.tokens[s]} alt="" /><b key={seat.tokens[s]}>{seat.tokens[s]}</b></span>)}
  </span>
);

/** A card in a list: its symbols say more to a newcomer than its name. */
export const cardWord = (card: PlayerCard): string =>
  card.eventId ? card.title : `${card.title} (${card.symbols.map((s) => SYMBOL_META[s].label).join(', ')})`;

export const CardSymbols: React.FC<{ card: PlayerCard }> = ({ card }) => (
  <span className="fotf-card-symbols">{card.symbols.map((s, i) => <img key={i} src={FOTF_ASSETS.tokens[s]} alt={SYMBOL_META[s].label} />)}</span>
);

interface FateHandProps {
  seat: PlayerSeat;
  /** Whose cards these are. */
  label: string;
  /** Cards wait to be picked: only these can be. */
  picks: ((card: PlayerCard) => boolean) | null;
  picked: string | null;
  onCard: (card: PlayerCard) => void;
  onSymbols: () => void;
}

/** How long a new card is marked, whether it was drawn or somebody else gave it. */
const NEW_MS = 12000;

export const FateHand: React.FC<FateHandProps> = ({ seat, label, picks, picked, onCard, onSymbols }) => {
  const row = useRef<HTMLDivElement>(null);
  const uids = seat.hand.map((c) => c.uid);
  const known = useRef(uids);
  const [fresh, setFresh] = useState<readonly string[]>([]);
  useEffect(() => {
    const came = uids.filter((uid) => !known.current.includes(uid));
    known.current = uids;
    if (!came.length) return;
    setFresh(came);
    // New cards come last. In a long row they would not be seen.
    row.current?.scrollTo({ left: row.current.scrollWidth, behavior: 'smooth' });
    window.setTimeout(() => setFresh((now) => (now === came ? [] : now)), NEW_MS);
  }, [uids.join()]);
  return (
    <section className="fotf-hand" aria-label={label} data-picking={picks !== null || undefined}>
      <button type="button" className="fotf-tokens" title="What the symbols do" onClick={onSymbols}><Symbols seat={seat} /></button>
      <div className="fotf-cards" ref={row}>
        {seat.hand.length === 0 && <p>No cards in hand</p>}
        {seat.hand.map((card) => (
          <button
            key={card.uid} type="button" className="fotf-card" disabled={picks !== null && !picks(card)} aria-pressed={picks ? card.uid === picked : undefined}
            data-event={card.kind === 'event' || undefined} data-new={fresh.includes(card.uid) || undefined}
            style={{ '--region': card.region ? REGIONS[card.region].color : '#b58947' } as React.CSSProperties} onClick={() => onCard(card)}
          >
            <b>{card.title}</b>
            {card.kind === 'event' ? <small>Free to play</small> : <CardSymbols card={card} />}
          </button>
        ))}
      </div>
    </section>
  );
};
