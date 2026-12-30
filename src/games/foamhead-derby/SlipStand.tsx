import React from 'react';
import { Check, Info, X } from 'lucide-react';
import { mascotArt } from './assets';
import { MASCOTS, MASCOT_IDS, MASCOT_PAYOUTS, SIDE_BET_PAYOUTS, TIER_NAMES } from './data';
import { PlayerDot, RaceCardFace, SideBetCard, money } from './pieces';
import type { DerbyState, MascotId, RaceCard, TicketRisk, TicketStack } from './types';

/** Groups the public face-up racing deck by mascot lane + Green multi-cards. */
export const PublicDeckDisplay: React.FC<{ cards: readonly RaceCard[]; compact?: boolean }> = ({ cards, compact }) => {
  const groups: Array<{ key: string; label: string; color: string; items: RaceCard[] }> = [
    ...MASCOT_IDS.map((id) => ({
      key: id,
      label: MASCOTS[id].name,
      color: MASCOTS[id].color,
      items: cards.filter((c) => c.who === id),
    })),
    {
      key: 'green',
      label: 'All (Green)',
      color: '#16a34a',
      items: cards.filter((c) => c.who === null),
    },
  ].filter((g) => g.items.length > 0);

  return (
    <section className="fd-pubdeck" data-compact={compact || undefined} aria-label="Face-up racing deck cards">
      <header>
        <h3>Public racing deck ({cards.length} face up)</h3>
        <span>Secret cards get added before the race (always 18 total).</span>
      </header>
      <div className="fd-pubdeck-rows">
        {groups.map((g) => (
          <div key={g.key} className="fd-pubdeck-group" style={{ '--slip': g.color } as React.CSSProperties}>
            <b>{g.label}</b>
            <div>
              {g.items.map((c) => (
                <RaceCardFace key={c.id} card={c} brief className="fd-pubdeck-card" />
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};

export interface SlipStandProps {
  state: DerbyState;
  /** Non-null when this device can draft a ticket. */
  onSelectStack?: ((stack: TicketStack) => void) | null;
  pickedStack?: TicketStack | null;
  pickedRisk?: TicketRisk;
  onInspect: (id: MascotId) => void;
  meId?: string | null;
}

const backersOf = (state: DerbyState, stack: TicketStack) =>
  state.players.flatMap((p) =>
    p.tickets.filter((t) => t.stack === stack).map((t) => ({ p, t }))
  );

/**
 * The 6 Hot Streak betting stacks: 4 Mascots + YES + NO (around the live Side Bet card),
 * paired with the face-up public racing deck.
 */
export const SlipStand: React.FC<SlipStandProps> = ({
  state,
  onSelectStack,
  pickedStack,
  onInspect,
  meId,
}) => {
  const renderStack = (stack: TicketStack) => {
    const remaining = state.stacks[stack];
    const topTier = remaining[0];
    const isSide = stack === 'yes' || stack === 'no';
    const accent = isSide ? (stack === 'yes' ? '#16a34a' : '#dc2626') : MASCOTS[stack].color;
    const isSelected = pickedStack === stack;

    const safePay = topTier === undefined ? '' : isSide
      ? `Safe: ${money(SIDE_BET_PAYOUTS[topTier].safe[0])} / ${money(SIDE_BET_PAYOUTS[topTier].safe[1])}`
      : `Safe: ${MASCOT_PAYOUTS[topTier].safe.map(money).join('/')}`;
    const riskyPay = topTier === undefined ? '' : isSide
      ? `Risky: ${money(SIDE_BET_PAYOUTS[topTier].risky[0])} / ${money(SIDE_BET_PAYOUTS[topTier].risky[1])}`
      : `Risky: ${MASCOT_PAYOUTS[topTier].risky.map(money).join('/')}`;

    return (
      <section
        key={stack}
        className={`fd-booth${isSide ? ' is-side' : ''}`}
        data-picked={isSelected || undefined}
        style={{ '--slip': accent } as React.CSSProperties}
        aria-label={isSide ? `Side bet ${stack.toUpperCase()}` : MASCOTS[stack].name}
      >
        <header>
          {isSide ? (
            <i className={`fd-pic is-${stack}`}>
              {stack === 'yes' ? <Check strokeWidth={3} /> : <X strokeWidth={3} />}
            </i>
          ) : (
            <img src={mascotArt(stack)} alt="" />
          )}
          <div>
            <h3>{isSide ? stack.toUpperCase() : MASCOTS[stack].name}</h3>
            <p>{topTier !== undefined ? `${TIER_NAMES[topTier]} (${remaining.length} left)` : 'Sold out'}</p>
          </div>
          {!isSide && (
            <button type="button" className="fd-info" onClick={() => onInspect(stack)} aria-label={`About ${MASCOTS[stack].name}`}>
              <Info size={17} />
            </button>
          )}
        </header>

        {topTier !== undefined ? (
          <div className="fd-stack-pays">
            <span>{safePay}</span>
            <span className="is-risky">{riskyPay}</span>
          </div>
        ) : (
          <p className="fd-soldout">All tickets taken</p>
        )}

        {onSelectStack && topTier !== undefined && (
          <button
            type="button"
            className={`fd-take-btn${isSelected ? ' is-selected' : ''}`}
            aria-pressed={isSelected}
            onClick={() => onSelectStack(stack)}
          >
            {isSelected ? 'Selected' : `Pick ${isSide ? stack.toUpperCase() : MASCOTS[stack].name}`}
          </button>
        )}

        <footer aria-label="Backers">
          {backersOf(state, stack).map(({ p, t }) => (
            <span key={t.id} data-me={p.id === meId || undefined}>
              <PlayerDot player={p} /> {t.risk === 'risky' ? 'Risky' : 'Safe'}{t.doubled ? ' · ×2' : ''}
            </span>
          ))}
        </footer>
      </section>
    );
  };

  return (
    <div className="fd-stand">
      <div className="fd-sidebet-row">
        {renderStack('yes')}
        <SideBetCard id={state.activeSideBet} yes={state.facts.sideBetYes} />
        {renderStack('no')}
      </div>
      <div className="fd-booths">
        {MASCOT_IDS.map((id) => renderStack(id))}
      </div>
      <PublicDeckDisplay cards={state.publicDeck} />
    </div>
  );
};
