import React, { useMemo, useState } from 'react';
import { CARD_BACK_URL, FEAR_TILE_URL, PLAYER_COLOR_HEX, assistantUrl, cardImageUrl, guardianUrl, playerBoardUrl, resourceUrl } from '../assets';
import { cardDef } from '../data/cards';
import { assistantDef, checkPayment, findPayment, guardianDef } from '../engine/core';
import type { ArnakAction, ArnakState, PaymentSpec, PlayerState, TravelIcon } from '../types';
import { IDOL_SLOT_OPTIONS, IDOL_SLOT_POINTS } from '../data/board';

export const TRAVEL_GLYPH: Record<TravelIcon, string> = { boot: '🥾', car: '🚙', ship: '⛴️', plane: '✈️' };

export const TravelChip: React.FC<{ icon: TravelIcon; dim?: boolean }> = ({ icon, dim }) => (
  <span className={`arnak-travel-icon ${icon}`} style={dim ? { opacity: 0.4 } : undefined} title={icon}>
    {TRAVEL_GLYPH[icon]}
  </span>
);

export const ResourceRow: React.FC<{ p: PlayerState; size?: 'sm' | 'md' }> = ({ p }) => (
  <div className="arnak-res-row">
    {(['coin', 'compass', 'tablet', 'arrowhead', 'jewel'] as const).map((k) => (
      <span key={k} className={`arnak-res ${p.res[k] === 0 ? 'zero' : ''}`} title={k}>
        <img src={resourceUrl(k)} alt={k} />
        {p.res[k]}
      </span>
    ))}
  </div>
);

// ---------------------------------------------------------------- payment modal

export interface PayRequest {
  title: string;
  subtitle?: string;
  cost: TravelIcon[];
  discount: TravelIcon[];
  coinsReserved?: number;
  needsUseUp?: boolean;
  extraNote?: string;
}

export const PaymentModal: React.FC<{
  state: ArnakState;
  player: PlayerState;
  req: PayRequest;
  onConfirm: (pay: PaymentSpec) => void;
  onCancel: () => void;
  onAction: (a: ArnakAction) => void;
}> = ({ state, player, req, onConfirm, onCancel, onAction }) => {
  const suggestion = useMemo(
    () => findPayment(state, player, req.cost, req.discount, req.coinsReserved ?? 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  const [cards, setCards] = useState<string[]>(suggestion?.cards ?? []);
  const [planes, setPlanes] = useState<number>(suggestion?.coinPlanes ?? 0);
  const [pool, setPool] = useState<number[]>(suggestion?.pool ?? []);
  const [useUp, setUseUp] = useState<string | null>(null);
  const validPool = pool.filter((i) => i < state.turn.pool.length);
  const pay: PaymentSpec = { cards, coinPlanes: planes, pool: validPool, useUp: useUp ?? undefined };
  const check = checkPayment(state, player, pay, req.cost, req.discount, req.coinsReserved ?? 0);
  const useUpOk = !req.needsUseUp || (useUp && !cards.includes(useUp));
  const toggle = (uid: string) => setCards((c) => (c.includes(uid) ? c.filter((x) => x !== uid) : [...c, uid]));
  const travelBoons = player.guardians.map((g, i) => ({ g, i })).filter(({ g }) => !g.boonUsed && guardianDef(g.id).boonTravel);
  const travelAssistants = player.assistants
    .map((a, i) => ({ a, i }))
    .filter(({ a }) => !a.exhausted)
    .flatMap(({ a, i }) => {
      const side = a.gold ? assistantDef(a.id).gold : assistantDef(a.id).silver;
      return side.options
        .map((o, oi) => ({ o, oi }))
        .filter(({ o }) => side.free && o.every((e) => e.k === 'travel'))
        .map(({ oi }) => ({ i, oi, label: `${assistantDef(a.id).name}: ${side.labels[oi]}` }));
    });

  return (
    <div className="arnak-modal-backdrop" onClick={onCancel}>
      <div className="arnak-modal arnak-panel" onClick={(e) => e.stopPropagation()}>
        <h2>{req.title}</h2>
        {req.subtitle && <p style={{ margin: '0 0 10px', fontSize: 13.5 }}>{req.subtitle}</p>}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
          <strong style={{ fontSize: 13 }}>Travel cost:</strong>
          {req.cost.length ? req.cost.map((c, i) => <TravelChip key={i} icon={c} />) : <em>none</em>}
          {req.discount.length > 0 && (
            <>
              <strong style={{ fontSize: 13, marginLeft: 8 }}>Discount:</strong>
              {req.discount.map((c, i) => (
                <TravelChip key={`d${i}`} icon={c} />
              ))}
            </>
          )}
          {req.extraNote && <span style={{ fontSize: 13, fontWeight: 700, color: '#7a2c12' }}>{req.extraNote}</span>}
        </div>
        {player.allPlanes && <p style={{ fontSize: 12.5, margin: '0 0 8px', color: '#1d4f7a', fontWeight: 700 }}>Guardian's Ocarina: all your travel icons count as planes this round.</p>}
        <div style={{ fontSize: 12.5, fontWeight: 800, margin: '4px 0' }}>Spend cards for their travel value:</div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', paddingTop: 8 }}>
          {player.hand.map((c) => (
            <div key={c.uid} className={`arnak-pay-card ${cards.includes(c.uid) ? 'on' : ''}`} onClick={() => toggle(c.uid)} title={cardDef(c.id).name}>
              <img src={cardImageUrl(c.id, player.color)} alt={cardDef(c.id).name} />
            </div>
          ))}
          {player.hand.length === 0 && <em style={{ fontSize: 13 }}>Your hand is empty.</em>}
        </div>
        <div style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap', marginTop: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <strong style={{ fontSize: 13 }}>Hire planes (2 coins each):</strong>
            <button type="button" className="arnak-btn small" onClick={() => setPlanes((n) => Math.max(0, n - 1))}>−</button>
            <span style={{ fontWeight: 800, minWidth: 16, textAlign: 'center' }}>{planes}</span>
            <button type="button" className="arnak-btn small" onClick={() => setPlanes((n) => n + 1)} disabled={(planes + 1) * 2 > player.res.coin - (req.coinsReserved ?? 0)}>+</button>
          </div>
          {state.turn.pool.length > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <strong style={{ fontSize: 13 }}>Travel tokens:</strong>
              {state.turn.pool.map((icon, i) => (
                <span key={i} onClick={() => setPool((p) => (p.includes(i) ? p.filter((x) => x !== i) : [...p, i]))} style={{ cursor: 'pointer', outline: pool.includes(i) ? '3px solid #2c8c86' : 'none', borderRadius: '50%' }}>
                  <TravelChip icon={icon} />
                </span>
              ))}
            </div>
          )}
        </div>
        {(travelBoons.length > 0 || travelAssistants.length > 0) && (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
            {travelBoons.map(({ g, i }) => (
              <button key={`b${i}`} type="button" className="arnak-btn small teal" onClick={() => onAction({ t: 'boon', index: i })}>
                Use {guardianDef(g.id).name} boon ({guardianDef(g.id).boonTravel})
              </button>
            ))}
            {travelAssistants.map((t) => (
              <button key={`a${t.i}-${t.oi}`} type="button" className="arnak-btn small teal" onClick={() => onAction({ t: 'assistant', index: t.i, option: t.oi })}>
                {t.label}
              </button>
            ))}
          </div>
        )}
        {req.needsUseUp && (
          <div style={{ marginTop: 12 }}>
            <strong style={{ fontSize: 13 }}>This guardian also needs you to use up a card:</strong>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', paddingTop: 8 }}>
              {player.hand
                .filter((c) => !cards.includes(c.uid))
                .map((c) => (
                  <div key={c.uid} className={`arnak-pay-card ${useUp === c.uid ? 'on' : ''}`} onClick={() => setUseUp(c.uid)}>
                    <img src={cardImageUrl(c.id, player.color)} alt={cardDef(c.id).name} />
                  </div>
                ))}
            </div>
          </div>
        )}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 16, gap: 10, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 12.5, fontWeight: 700, color: check.ok && useUpOk ? '#1f6b3a' : '#9b1c1c' }}>
            {check.ok ? (useUpOk ? 'Ready to go.' : 'Choose a card to use up.') : check.error}
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="arnak-btn" onClick={onCancel}>Cancel</button>
            <button type="button" className="arnak-btn primary" disabled={!check.ok || !useUpOk} onClick={() => onConfirm(pay)}>
              Confirm
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------- player board (tent)

export const PlayerBoard: React.FC<{
  state: ArnakState;
  p: PlayerState;
  interactive: boolean;
  onAction: (a: ArnakAction) => void;
  onHover: (img: string | null, caption?: string) => void;
}> = ({ state, p, interactive, onAction, onHover }) => {
  const [idolMenu, setIdolMenu] = useState(false);
  const [assistantMenu, setAssistantMenu] = useState<number | null>(null);
  const slotX = [46.9, 55.6, 64.2, 72.8];
  const nextSlot = p.idolSlots.findIndex((u) => !u);
  const canIdol = interactive && p.idols > 0 && nextSlot >= 0 && !state.pending;
  return (
    <div>
      <div className="arnak-pboard">
        <img className="pb-bg" src={playerBoardUrl(p.color)} alt={`${p.name}'s camp`} draggable={false} />
        {/* deck */}
        <div className="pb-abs" style={{ left: '5%', top: '14%', width: '17%', height: '72%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {p.deck.length > 0 && <img src={CARD_BACK_URL} alt="Deck" style={{ height: '92%', borderRadius: 5, boxShadow: '0 3px 8px rgba(0,0,0,.6)' }} />}
          <span className="ab-count" style={{ left: '50%', top: '92%' }}>{p.deck.length}</span>
        </div>
        {/* idol slots */}
        {p.idolSlots.map((used, i) => (
          <div
            key={i}
            className="pb-abs"
            title={used ? 'Idol slot used' : `Empty idol slot (${IDOL_SLOT_POINTS[i]} pts at game end)`}
            style={{ left: `${slotX[i] - 4.2}%`, top: '2%', width: '8.4%', height: '26%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            {used && <div style={{ width: '84%', aspectRatio: '1', borderRadius: '30%', background: 'radial-gradient(circle at 40% 35%, #f7d77a, #a87418)', border: '2px solid #4a3006', boxShadow: '0 2px 6px rgba(0,0,0,.6)' }} />}
            {!used && canIdol && i === nextSlot && (
              <button type="button" className="ab-spot target" style={{ position: 'static', transform: 'none', width: '78%', aspectRatio: '1' }} onClick={() => setIdolMenu((v) => !v)} title="Place an idol" />
            )}
          </div>
        ))}
        {/* idols in crates */}
        <div className="pb-abs" style={{ left: '43%', top: '68%', display: 'flex', gap: 3, alignItems: 'center' }} title="Idols in your supply crates">
          {Array.from({ length: p.idols }).map((_, i) => (
            <div key={i} style={{ width: 18, height: 18, borderRadius: 5, background: 'radial-gradient(circle at 40% 35%, #f7d77a, #a87418)', border: '2px solid #4a3006' }} />
          ))}
        </div>
        {/* assistants */}
        {[0, 1].map((slot) => {
          const a = p.assistants[slot];
          const top = slot === 0 ? 5 : 52;
          if (!a) return null;
          const def = assistantDef(a.id);
          const side = a.gold ? def.gold : def.silver;
          const usable = interactive && !a.exhausted && (!state.pending || side.options.some((o) => o.every((e) => e.k === 'travel'))) && (side.free || !state.turn.mainDone);
          return (
            <div key={slot} className="pb-abs" style={{ left: '82%', top: `${top}%`, width: '15%', height: '43%' }}>
              <img
                src={assistantUrl(a.id, a.gold)}
                alt={def.name}
                className={usable ? 'ab-target' : ''}
                style={{ width: '100%', height: '100%', objectFit: 'contain', borderRadius: 6, transform: a.exhausted ? 'rotate(90deg) scale(0.8)' : undefined, filter: a.exhausted ? 'grayscale(0.6) brightness(0.8)' : undefined, cursor: usable ? 'pointer' : 'default' }}
                onMouseEnter={() => onHover(assistantUrl(a.id, a.gold), `${def.name} (${a.gold ? 'gold' : 'silver'})${a.exhausted ? ' — exhausted' : ''}`)}
                onMouseLeave={() => onHover(null)}
                onClick={() => {
                  if (!usable) return;
                  if (side.options.length === 1) onAction({ t: 'assistant', index: slot });
                  else setAssistantMenu(assistantMenu === slot ? null : slot);
                }}
              />
              {assistantMenu === slot && (
                <div className="arnak-card-menu arnak-panel" style={{ left: 'auto', right: 0, transform: 'translateY(-6px)' }}>
                  {side.options.map((_, oi) => (
                    <button key={oi} type="button" className="arnak-btn small" onClick={() => { setAssistantMenu(null); onAction({ t: 'assistant', index: slot, option: oi }); }}>
                      {side.labels[oi]}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
        {idolMenu && canIdol && (
          <div className="arnak-card-menu arnak-panel" style={{ left: `${slotX[nextSlot]}%`, bottom: '30%', transform: 'translate(-50%, 0)' }}>
            <div style={{ fontSize: 11.5, fontWeight: 800 }}>Place an idol (slot worth {IDOL_SLOT_POINTS[nextSlot]} pts if left empty):</div>
            {IDOL_SLOT_OPTIONS.map((o, i) => (
              <button key={i} type="button" className="arnak-btn small" onClick={() => { setIdolMenu(false); onAction({ t: 'idol', option: i }); }}>
                {o.label}
              </button>
            ))}
            <button type="button" className="arnak-btn small ghost" style={{ color: '#3b2614' }} onClick={() => setIdolMenu(false)}>Cancel</button>
          </div>
        )}
      </div>
      {(p.guardians.length > 0 || p.templeTiles.length > 0 || p.fearTiles > 0) && (
        <div style={{ display: 'flex', gap: 6, marginTop: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          {p.guardians.map((g, i) => {
            const def = guardianDef(g.id);
            const usable = interactive && !g.boonUsed && (!state.pending || !!def.boonTravel);
            return (
              <div key={i} style={{ position: 'relative', width: 54 }} title={`${def.name} — boon: ${def.boonText}${g.boonUsed ? ' (used)' : ''}`}>
                <img
                  src={guardianUrl(g.id)}
                  alt={def.name}
                  className={usable ? 'ab-target' : ''}
                  style={{ width: '100%', borderRadius: 6, filter: g.boonUsed ? 'grayscale(1) brightness(0.6)' : undefined, cursor: usable ? 'pointer' : 'default' }}
                  onMouseEnter={() => onHover(guardianUrl(g.id), `${def.name} — boon: ${def.boonText}${g.boonUsed ? ' (used)' : ''}`)}
                  onMouseLeave={() => onHover(null)}
                  onClick={() => usable && onAction({ t: 'boon', index: i })}
                />
              </div>
            );
          })}
          {p.templeTiles.map((pts, i) => (
            <span key={`t${i}`} className="arnak-res" title="Temple tile">🏛️ {pts}</span>
          ))}
          {p.fearTiles > 0 && (
            <span className="arnak-res" title="Fear tiles (−2 each)">
              <img src={FEAR_TILE_URL} alt="fear tile" /> ×{p.fearTiles}
            </span>
          )}
        </div>
      )}
    </div>
  );
};

export function colorHex(p: PlayerState): string {
  return PLAYER_COLOR_HEX[p.color];
}
