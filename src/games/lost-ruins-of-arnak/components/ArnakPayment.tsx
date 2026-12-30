import React, { useState } from 'react';
import { cardImageUrl } from '../assets';
import { cardDef } from '../data/cards';
import { EMPTY_PAYMENT, assistantDef, cardTravel, checkPayment, findPayment, guardianDef, poolTravel, travelCovers } from '../engine/core';
import type { ArnakAction, ArnakState, PaymentSpec, ResBag, TravelIcon } from '../types';
import { Cost, TravelChip, glyphs } from './ArnakPieces';
import { Sheet } from './ArnakSheets';

export interface PayRequest {
  title: string;
  art?: React.ReactNode;
  /** What it brings, in words. */
  gives?: string;
  cost: readonly TravelIcon[];
  /** Travel that comes with the effect that lets you go. */
  discount?: readonly TravelIcon[];
  /** Paid besides the way. */
  price?: ResBag;
  /** A card has to be used up as well. */
  useUp?: boolean;
  /** Why it would bring nothing after this payment. */
  nothing?: (pay: PaymentSpec) => string | null;
  yes: string;
}

/** The part of a way that is not paid yet. */
function stillOpen(paid: TravelIcon[], cost: readonly TravelIcon[]): TravelIcon[] {
  let open = [...cost];
  for (let some = 0; some < 1 << cost.length; some++) {
    const rest = cost.filter((_, i) => some & (1 << i));
    if (rest.length < open.length && travelCovers(paid, cost.filter((_, i) => !(some & (1 << i))))) open = rest;
  }
  return open;
}

const flip = <T,>(list: readonly T[], x: T): T[] => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);

/** How a way is paid. The cheapest payment is picked already, so most people only have to say yes. */
export const PaymentSheet: React.FC<{
  state: ArnakState;
  req: PayRequest;
  onConfirm: (pay: PaymentSpec) => void;
  onCancel: () => void;
  onAction: (a: ArnakAction) => void;
}> = ({ state, req, onConfirm, onCancel, onAction }) => {
  const player = state.players[state.turn.player];
  const cost = [...req.cost];
  const discount = [...(req.discount ?? [])];
  const price = req.price ?? {};
  const [pay, setPay] = useState<PaymentSpec>(() => findPayment(state, player, cost, discount, price.coin) ?? EMPTY_PAYMENT);
  const change = (part: Partial<PaymentSpec>) => setPay((now) => ({ ...now, ...part }));

  const check = checkPayment(state, player, pay, cost, discount, price.coin);
  const open = stillOpen(check.icons, cost);
  const lock = !check.ok
    ? open.length ? `Still to pay: ${glyphs(open)}` : check.error ?? null
    : req.useUp && !pay.useUp
    ? 'Pick the card that you use up as well.'
    : null;
  const nothing = lock ? null : req.nothing?.(pay) ?? null;

  /** Things on the table that pay for a way when they are used. */
  const helpers: { label: string; act: ArnakAction }[] = [
    ...player.guardians.flatMap((g, index) => {
      const icon = guardianDef(g.id).boonTravel;
      return icon && !g.boonUsed ? [{ label: `${glyphs([icon])} from the ${guardianDef(g.id).name}`, act: { t: 'boon' as const, index } }] : [];
    }),
    ...player.assistants.flatMap((a, index) => {
      const d = assistantDef(a.id);
      const side = a.gold ? d.gold : d.silver;
      if (a.exhausted || !side.free) return [];
      return side.options.flatMap((o, option) =>
        o.every((e) => e.k === 'travel') ? [{ label: `${d.name}: ${side.labels[option]}`, act: { t: 'assistant' as const, index, option } }] : []
      );
    }),
  ];

  return (
    <Sheet
      title={req.title}
      art={req.art}
      onClose={onCancel}
      lock={lock ?? (nothing && `It would bring you nothing now. ${nothing}`)}
      actions={
        <>
          <button type="button" className={`arnak-btn ${nothing ? 'ghost' : 'emerald'}`} disabled={lock !== null} onClick={() => onConfirm(pay)}>
            {req.yes}{nothing && ' anyway'}
          </button>
          <button type="button" className="arnak-btn ghost" onClick={onCancel}>
            Go back
          </button>
        </>
      }
    >
      {req.gives && <p>{req.gives}</p>}
      <p className="arnak-inline">
        It costs
        {cost.map((icon, i) => (
          <TravelChip key={i} icon={icon} />
        ))}
        {Object.values(price).some(Boolean) && <Cost bag={price} />}
        {req.useUp && 'and a card to use up'}
        {discount.length > 0 && <>. You have {glyphs(discount)} for it already</>}
      </p>

      {cost.length > 0 && (
        <>
          <div className="arnak-field-label">Pay with cards from your hand</div>
          <div className="arnak-pick is-hand">
            {player.hand.map((c) => (
              <button
                key={c.uid}
                type="button"
                className={pay.cards.includes(c.uid) ? 'on' : ''}
                aria-pressed={pay.cards.includes(c.uid)}
                aria-label={`${cardDef(c.id).name}, pays ${cardTravel(player, c.id).join(' and ')}`}
                onClick={() => change({ cards: flip(pay.cards, c.uid), useUp: pay.useUp === c.uid ? undefined : pay.useUp })}
              >
                <img src={cardImageUrl(c.id, player.color)} alt="" draggable={false} />
                <span>{glyphs(cardTravel(player, c.id))}</span>
              </button>
            ))}
            {player.hand.length === 0 && <p className="arnak-muted">Your hand is empty.</p>}
          </div>
          <p className="arnak-muted">
            {player.allPlanes ? 'The Guardian’s Ocarina helps: in this round everything of yours pays like a plane ✈️.' : 'Anything pays for a boot 🥾, and a plane ✈️ pays for anything.'}
          </p>
          <div className="arnak-inline arnak-stepper">
            Planes for 2 coins each
            <button type="button" className="arnak-btn ghost" aria-label="One plane less" disabled={pay.coinPlanes < 1} onClick={() => change({ coinPlanes: pay.coinPlanes - 1 })}>
              −
            </button>
            <b>{pay.coinPlanes}</b>
            <button
              type="button"
              className="arnak-btn ghost"
              aria-label="One plane more"
              disabled={(pay.coinPlanes + 1) * 2 > player.res.coin - (price.coin ?? 0)}
              onClick={() => change({ coinPlanes: pay.coinPlanes + 1 })}
            >
              +
            </button>
          </div>
          {state.turn.pool.length > 0 && (
            <div className="arnak-inline">
              From this turn
              {state.turn.pool.map((icon, i) => (
                <button
                  key={i}
                  type="button"
                  className={`arnak-pool${pay.pool.includes(i) ? ' on' : ''}`}
                  aria-pressed={pay.pool.includes(i)}
                  onClick={() => change({ pool: flip(pay.pool, i) })}
                >
                  <TravelChip icon={poolTravel(player, icon)} />
                </button>
              ))}
            </div>
          )}
          {helpers.length > 0 && (
            <div className="arnak-itembtns">
              {helpers.map((h) => (
                <button key={h.label} type="button" className="arnak-btn teal" onClick={() => onAction(h.act)}>
                  {h.label}
                </button>
              ))}
            </div>
          )}
        </>
      )}

      {req.useUp && (
        <>
          <div className="arnak-field-label">And use up one card</div>
          <div className="arnak-pick is-hand">
            {player.hand
              .filter((c) => !pay.cards.includes(c.uid))
              .map((c) => (
                <button
                  key={c.uid}
                  type="button"
                  className={pay.useUp === c.uid ? 'on' : ''}
                  aria-pressed={pay.useUp === c.uid}
                  aria-label={cardDef(c.id).name}
                  onClick={() => change({ useUp: c.uid })}
                >
                  <img src={cardImageUrl(c.id, player.color)} alt="" draggable={false} />
                </button>
              ))}
          </div>
        </>
      )}
    </Sheet>
  );
};
