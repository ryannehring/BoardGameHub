import React from 'react';
import { Waves } from 'lucide-react';
import { cardName, ED_ASSETS, ETERNAL_BY_ID, FIELD_NAME, RULE_LINE, RULE_SHORT } from '../data';
import { bonusLeft, canSoloDraw, isOpenSkull, legalFaces, rowNeed, whiteSkullSpots } from '../engine';
import type { HelpTarget } from '../EternalHelpCard';
import { discText, emptySeats, nameOf, pointersAt, riverLoses, waysFor } from '../tell';
import type { Card, EternalState, RowId } from '../types';
import { laneProblem, placedFace } from '../viewHelpers';
import { InspectCorner, Pointers, WoodblockCard } from './EternalCardVisuals';

/** Where a new card on the table comes from: this hand, somebody else at the table, or the Gate Keeper. */
const cameFrom = (state: EternalState, seat: number | null) => {
  const by = state.last?.seat ?? null;
  return by === null ? 'gk' : by === seat ? 'hand' : `seat-${by}`;
};

const isNew = (state: EternalState, at: RowId | 'river', id: string | undefined): true | undefined =>
  (id !== undefined && state.last?.at === at && state.last.ids.includes(id)) || undefined;

const REWARD: Record<RowId, string> = { top: 'the Camp card', mid: 'all Hearts back', bot: 'a Star' };

interface LaneProps {
  state: EternalState;
  row: RowId;
  /** The seat whose cards are on this screen. */
  seat: number | null;
  /** Who "you" are here. Nobody, when several people share this device. */
  me: number | null;
  /** This device may act now. */
  mine: boolean;
  picked: Card | null;
  /** A card of two colors goes here, and only its side is missing. */
  aimed: boolean;
  onPlay: (row: RowId) => void;
  onCover: (row: RowId, index: number) => void;
  onSwap: (row: RowId, index: number) => void;
  onCamp: (row: RowId) => void;
  /** A tap where nothing can happen. */
  onEmpty: (row: RowId) => void;
  onHelp: (target: HelpTarget) => void;
  className?: string;
  style?: React.CSSProperties;
  sleepClass?: string;
}

export function Lane({ state, row, seat, me, mine, picked, aimed, onPlay, onCover, onSwap, onCamp, onEmpty, onHelp, className = '', style, sleepClass = '' }: LaneProps) {
  const lane = state.rows[row];
  const name = FIELD_NAME[lane.rule];
  const need = lane.closed ? Math.max(4, lane.cards.length) : rowNeed(state, row);
  const skull = lane.cards.findIndex((slot) => isOpenSkull(slot));
  const next = skull >= 0 ? skull : lane.cards.length;

  const pending = state.pending;
  const camp = mine && pending?.kind === 'camp' && pending.options.includes(row);
  const swap = mine && pending?.kind === 'swap';
  const waking = pending?.kind === 'revive' && pending.row === row;
  const covers = picked?.kind === 'skull' && picked.suit === 'white' ? whiteSkullSpots(state).filter((spot) => spot.row === row).map((spot) => spot.index) : [];
  const placing = picked && picked.kind !== 'ability' && picked.kind !== 'special' ? picked : null;
  const fits = Boolean(placing && !covers.length && waysFor(state, placing).lanes.includes(row));
  const problem = placing && !fits && !covers.length && !lane.closed ? laneProblem(state, placing, row) : null;
  const target = fits || camp;

  const sleeping = state.sleeping[row];
  const last = !sleeping.length && !lane.closed ? `${REWARD[row]}${row === 'bot' && state.egg ? ' and the Dragon' : ''}` : null;
  const chip = waking ? 'Full! Who wakes?'
    : fits ? (legalFaces(state, placing!, row).length > 1 ? 'Fits both ways' : 'Fits')
    : covers.length ? 'Tap a Skull'
    : camp ? 'Camp can go here'
    : problem;
  const moved = state.last?.at === row || undefined;

  return (
    <article
      className={`ed-lane ${className}`} style={{ ...style, '--n': need } as React.CSSProperties} data-row={row} data-closed={lane.closed || undefined} data-moved={moved}
      data-state={target || waking ? 'go' : problem ? 'no' : undefined} data-aimed={aimed || undefined}
      onClick={(e) => { if (mine && !(e.target as Element).closest('button')) onEmpty(row); }}
    >
      <header>
        <b>{name}</b>
        {chip && <em data-tone={problem ? 'no' : 'go'}>{chip}</em>}
        <span>{RULE_SHORT[lane.rule]}{last && <>. <i>Full: {last}</i></>}</span>
        <Pointers who={pointersAt(state, row)} me={me} text={(who) => discText(state, row, who)} />
        {lane.closed ? <small>Finished</small> : (
          <span className="ed-laps" role="img" aria-label={`Filled ${lane.lap} of 4 times`}>{[0, 1, 2, 3].map((i) => <i key={i} data-on={i < lane.lap || undefined} />)}</span>
        )}
      </header>
      <div className="ed-lane-row">
        <button type="button" className="ed-field" aria-label={`${name}: ${RULE_LINE[lane.rule]}`} onClick={() => onHelp({ kind: 'field', rule: lane.rule, row })}>
          <img src={ED_ASSETS.field(lane.rule)} alt="" draggable={false} />
          <InspectCorner />
        </button>
        <div className="ed-cells">
          <div>
            {lane.cards.map((slot, index) => {
              if (slot.kind === 'mark') {
                return (
                  <span key={slot.id ?? `mark-${index}`} className="ed-cell" data-new={isNew(state, row, slot.id)} data-glide={slot.id ?? `mark-${row}`} data-glide-from={cameFrom(state, seat)}>
                    <span className="ed-card-art"><img src={ED_ASSETS.field('camp')} alt="Camp card" draggable={false} /></span>
                  </span>
                );
              }
              const { card } = slot;
              const tag = covers.includes(index) ? 'Cover' : swap ? 'Take' : null;
              return (
                <button
                  key={card.id} type="button" className="ed-cell" data-new={isNew(state, row, card.id)} data-tag={tag ? '' : undefined} data-next={(target && index === next) || undefined}
                  data-glide={card.id} data-glide-from={cameFrom(state, seat)}
                  aria-label={`${tag ? `${tag} ` : ''}${cardName(card)}, card ${index + 1} on ${name}`}
                  onClick={() => (covers.includes(index) ? onCover(row, index) : swap ? onSwap(row, index) : onHelp({ kind: 'card', card }))}
                >
                  <WoodblockCard card={card} face={placedFace(slot)} wild={slot.wild} />
                  {tag && <b className="ed-cell-tag">{tag}</b>}
                </button>
              );
            })}
            {Array.from({ length: Math.max(0, need - lane.cards.length) }, (_, i) => {
              const index = lane.cards.length + i;
              return <span key={`space-${index}`} className="ed-cell ed-space" data-next={(target && index === next) || undefined}>{index + 1}</span>;
            })}
          </div>
        </div>
        {sleeping.length > 0 && (
          <button
            type="button" className={`ed-sleepers ${sleepClass}`} data-many={sleeping.length} onClick={() => onHelp({ kind: 'sleepers', row })}
            aria-label={`Asleep beside ${name}: ${sleeping.map((id) => ETERNAL_BY_ID[id].name).join(', ')}`}
          >
            {sleeping.map((id) => <span key={id}><img src={ED_ASSETS.eternal(id)} alt="" draggable={false} /><small>{ETERNAL_BY_ID[id].name}</small></span>)}
            <InspectCorner />
          </button>
        )}
      </div>
      {target && (
        <button
          type="button" className="ed-hit" data-testid={`ed-play-${row}`} aria-label={fits ? `Play ${cardName(placing!)} on ${name}` : `Put the Camp card on ${name}`}
          onClick={() => (fits ? onPlay(row) : onCamp(row))}
        />
      )}
    </article>
  );
}

function riverShort(state: EternalState): string {
  const left = bonusLeft(state);
  if (!left) return state.dragon ? 'The Dragon protects you' : state.river.length === 4 ? 'One more card, and you all lose!' : 'If it fills up, you all lose!';
  if (state.purplePile) return `Full: uses 1 of ${left} bonus ${left === 1 ? 'card' : 'cards'} left`;
  return left === 1 ? 'Full: uses your last Rare' : `Full: uses 1 of ${left} Rares left`;
}

export function River({ state, seat, me, picked, onPut, onInfo, onHelp, className = '', style }: {
  state: EternalState;
  seat: number | null;
  me: number | null;
  /** Only while this device may act. */
  picked: Card | null;
  onPut: () => void;
  onInfo: () => void;
  onHelp: (target: HelpTarget) => void;
  className?: string;
  style?: React.CSSProperties;
}) {
  const { river, purplePile, rarePile, dragon } = state;
  const fits = picked !== null && waysFor(state, picked).river;
  const danger = riverLoses(state);
  const left = bonusLeft(state);
  return (
    <article className={`ed-lane ed-river ${className}`} style={{ ...style, '--n': Math.max(5, river.length) } as React.CSSProperties} data-row="river" data-glide-spot="river" data-state={fits ? 'go' : undefined} data-danger={danger || undefined} data-moved={state.last?.at === 'river' || undefined}>
      <header>
        <b><Waves size={16} aria-hidden="true" /> River</b>
        <span>{river.length} of 5. <i>{riverShort(state)}</i></span>
        <Pointers who={pointersAt(state, 'river')} me={me} text={(who) => discText(state, 'river', who)} />
      </header>
      <div className="ed-lane-row">
        <div className="ed-cells">
          <div>
            {river.map((card) => (
              <button
                key={card.id} type="button" className="ed-cell" data-new={isNew(state, 'river', card.id)} data-glide={card.id} data-glide-from={cameFrom(state, seat)}
                aria-label={`${cardName(card)} in the River`} onClick={() => onHelp({ kind: 'card', card })}
              >
                <WoodblockCard card={card} />
              </button>
            ))}
            {Array.from({ length: Math.max(0, 5 - river.length) }, (_, i) => (
              <span key={`space-${river.length + i}`} className="ed-cell ed-space" data-next={(fits && i === 0) || undefined}>{river.length + i + 1}</span>
            ))}
          </div>
        </div>
        <button type="button" className="ed-bonus" onClick={onInfo} aria-label={`${purplePile ? 'Bonus cards' : 'Rares'} left: ${left}. What is the River?`}>
          <img src={!left && dragon ? ED_ASSETS.dragon : purplePile?.length ? ED_ASSETS.card('purple', purplePile[0]!) : ED_ASSETS.rare} alt="" draggable={false} data-gone={(!left && !dragon) || undefined} />
          <span><b>{purplePile ? [...purplePile, ...Array<string>(rarePile).fill('Rare')].join(', ') || '0' : left}</b> {purplePile ? 'left' : left === 1 ? 'Rare left' : 'Rares left'}</span>
          <InspectCorner />
        </button>
      </div>
      {fits && <button type="button" className="ed-hit" data-testid="ed-river" aria-label={`Put ${cardName(picked)} into the River`} onClick={onPut} />}
    </article>
  );
}

/** Everybody else at the table, in the order in which they play. */
export function Partners({ state, seat, open, onDraw, className = '', style }: {
  state: EternalState;
  /** Whose cards are on this screen: they are not listed here. */
  seat: number | null;
  /** Everybody’s cards may be seen. */
  open: boolean;
  /** With Golems: a disc draws a card for one of them. */
  onDraw: ((seat: number) => void) | null;
  className?: string;
  style?: React.CSSProperties;
}) {
  const { players, active, outcome } = state;
  const empty = emptySeats(state);
  const first = seat ?? players.length - 1;
  const others = players.map((_, i) => (first + 1 + i) % players.length).filter((i) => i !== seat);
  if (!others.length) return null;
  return (
    <section className={`ed-partners ${className}`} style={style} aria-label={seat === null ? 'The team' : 'Your partners'}>
      {others.map((i) => {
        const player = players[i]!;
        const total = player.hand.length + player.deck.length;
        const now = !outcome && i === active;
        const next = !outcome && i === (active + 1) % players.length;
        return (
          <div key={player.id} className="ed-partner" data-glide-spot={`seat-${i}`} data-now={now || undefined} data-tone={empty.includes(i) ? 'danger' : total <= 2 && !outcome ? 'low' : undefined}>
            <img src={ED_ASSETS.tokens.disc[player.color]} alt="" draggable={false} />
            <span>
              <b>{nameOf(player)}</b>
              <small>{player.hand.length ? `${player.hand.length} in hand` : 'No card in hand'}, {player.deck.length} in deck</small>
            </span>
            {(now || next) && <em>{now ? 'Plays now' : 'Plays next'}</em>}
            {open && player.hand.length > 0 && <span className="ed-partner-hand">{player.hand.map((card) => <WoodblockCard key={card.id} card={card} />)}</span>}
            {onDraw && state.solo && (player.draws ?? 0) > 0 && (
              <button type="button" className="ed-btn" disabled={!canSoloDraw(state, i)} onClick={() => onDraw(i)}>Draw a card ({player.draws} {player.draws === 1 ? 'disc' : 'discs'})</button>
            )}
          </div>
        );
      })}
    </section>
  );
}
