import React, { useEffect, useState } from 'react';
import { isTypingInInput } from '../../../hub/useTabletopPreferences';
import { X } from 'lucide-react';
import {
  BONUS_BACK_URL,
  CARD_BACK_URL,
  FEAR_TILE_URL,
  PLAYER_COLOR_HEX,
  RULEBOOK_URL,
  assistantUrl,
  bonusUrl,
  cardImageUrl,
} from '../assets';
import {
  BONUS_EFFECT,
  IDOL_SLOT_OPTIONS,
  BOARD_SIDES,
  TEMPLE_STACKS,
} from '../data/board';
import { cardDef } from '../data/cards';
import {
  assistantDef,
  canAfford,
  canPayResearch,
  cardPrice,
  describeBag,
  discountBag,
  guardianDef,
  pendingSummary,
  researchOptions,
  scorePlayer,
  scoreRival,
  soloOutcome,
  templeTileCost,
} from '../engine/arnakEngine';
import type { AnswerValue, ArnakState, BoardSide, Pending, PlayerState, ScoreBreakdown, TravelIcon } from '../types';
import { AstrolabeRingsSvg, TravelChip } from './ArnakPieces';

// ---------------------------------------------------------------- Pending Decision Overlay

export const PendingDecisionPanel: React.FC<{
  state: ArnakState;
  player: PlayerState;
  onAnswer: (val: AnswerValue) => void;
  onOpenPayModal: (icons: TravelIcon[]) => void;
  onHover: (img: string | null, caption?: string) => void;
}> = ({ state, player, onAnswer, onOpenPayModal, onHover }) => {
  const pend = state.pending;
  const [discountIdx, setDiscountIdx] = useState(0);
  const [peek, setPeek] = useState(false);
  useEffect(() => {
    setPeek(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'p' && !e.defaultPrevented && !isTypingInInput(e) && !e.ctrlKey && !e.metaKey && !e.altKey) setPeek((v) => !v);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pend?.type]);
  if (!pend) return null;

  const summary = pendingSummary(pend);

  // Board-targeting pendings render as a non-blocking floating torn-parchment banner
  // so the player can click directly on the island board, market row, or research track!
  const isBoardTargeting =
    pend.type === 'arch' ||
    pend.type === 'freeDigL0' ||
    pend.type === 'overcome' ||
    pend.type === 'activate' ||
    pend.type === 'moveGuardian' ||
    pend.type === 'relocate' ||
    pend.type === 'buy' ||
    pend.type === 'research';

  if (isBoardTargeting) {
    return (
      <div className="arnak-torn-strip arnak-pending-banner">
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="arnak-pending-banner-text">{summary}</div>

          {pend.type === 'buy' && pend.topCard && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
              <img
                src={cardImageUrl(pend.topCard)}
                alt={cardDef(pend.topCard).name}
                style={{ width: 42, borderRadius: 4, cursor: 'pointer', boxShadow: '0 2px 6px rgba(0,0,0,0.4)' }}
                onMouseEnter={() =>
                  onHover(cardImageUrl(pend.topCard!), `Top of deck: ${cardDef(pend.topCard!).name}`)
                }
                onMouseLeave={() => onHover(null)}
                onClick={() => onAnswer({ kind: 'buy', slot: 'top' })}
              />
              <button
                type="button"
                className="arnak-btn small primary"
                disabled={!pend.free && !canAfford(player, cardPrice(pend.topCard, pend.discount))}
                onClick={() => onAnswer({ kind: 'buy', slot: 'top' })}
              >
                Buy Top: {cardDef(pend.topCard).name} ({describeBag(cardPrice(pend.topCard, pend.discount))})
              </button>
            </div>
          )}

          {pend.type === 'research' && (
            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 6, alignItems: 'center' }}>
              {pend.discounts.length > 1 &&
                pend.discounts.map((d, idx) => (
                  <button
                    key={idx}
                    type="button"
                    className={`arnak-btn small ${discountIdx === idx ? 'teal' : 'ghost'}`}
                    style={discountIdx === idx ? undefined : { color: '#3b2412' }}
                    onClick={() => setDiscountIdx(idx)}
                  >
                    −{describeBag(d)}
                  </button>
                ))}
              {researchOptions(state, player, pend.token).map((o) => {
                const cost = pend.free ? {} : discountBag(o.cost, pend.discounts[discountIdx]);
                const ok = canPayResearch(player, o, pend.discounts[discountIdx], pend.free);
                const price = [o.idol && !pend.free ? '1 idol' : '', Object.keys(cost).length ? describeBag(cost) : ''];
                return (
                  <button
                    key={`${o.token}-${o.dest}`}
                    type="button"
                    className="arnak-btn small primary"
                    disabled={!ok}
                    onClick={() =>
                      onAnswer({ kind: 'research', token: o.token, dest: o.dest, discount: discountIdx })
                    }
                  >
                    {o.token === 'glass' ? '🔍' : '📓'} {o.dest} (
                    {price.filter(Boolean).join(', ') || 'Free'})
                  </button>
                );
              })}
              {pend.token !== 'book' &&
                player.glass === 'temple' &&
                TEMPLE_STACKS.map((st, idx) => {
                  if (state.board.templeStacks[idx] <= 0) return null;
                  const cost = discountBag(templeTileCost(idx, state), pend.discounts[discountIdx]);
                  const ok = canAfford(player, cost);
                  return (
                    <button
                      key={`t-${idx}`}
                      type="button"
                      className="arnak-btn small teal"
                      disabled={!ok}
                      onClick={() => onAnswer({ kind: 'temple', stack: idx, discount: discountIdx })}
                    >
                      🏛️ {st.points}p ({describeBag(cost)})
                    </button>
                  );
                })}
            </div>
          )}
        </div>

        <button
          type="button"
          className="arnak-btn small ghost"
          style={{ color: '#3b2412', borderColor: 'rgba(91,58,26,0.45)', flex: '0 0 auto' }}
          onClick={() => onAnswer({ kind: 'skip' })}
        >
          Skip
        </button>
      </div>
    );
  }

  // Artifact Free Effect uses the full Celestial Focus treatment (ss_3!)
  if (pend.type === 'artifactEffect') {
    const def = cardDef(pend.card.id);
    return (
      <div className="arnak-focus-backdrop">
        <div className="arnak-focus-stage">
          <AstrolabeRingsSvg />
          <div className="arnak-focus-center-row">
            <div className="arnak-focus-visual card-frame">
              <img src={cardImageUrl(pend.card.id)} alt={def.name} />
            </div>
            <div className="arnak-focus-actions">
              <button
                type="button"
                className="arnak-btn emerald arnak-focus-cta"
                onClick={() => onAnswer({ kind: 'option', index: 0 })}
              >
                Trigger Effect Free
              </button>
              <button
                type="button"
                className="arnak-btn ghost"
                onClick={() => onAnswer({ kind: 'skip' })}
              >
                Skip Effect
              </button>
            </div>
          </div>
          <div className="arnak-focus-tooltips">
            <div className="arnak-torn-strip arnak-focus-tooltip-card">
              <strong>Newly Acquired Artifact: {def.name}</strong>
              {def.text}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const peekButton = (
    <button type="button" className="arnak-btn emerald arnak-peek-btn" onClick={() => setPeek((v) => !v)}>
      {peek ? 'Return to Choice' : 'Peek Board'}
    </button>
  );
  if (peek) return peekButton;

  // All other interactive choices appear in a centered Steam Folio Decision Dialog
  return (
    <div className="arnak-modal-backdrop" role="dialog" aria-modal="true" aria-label="Expedition Choice">
      <div className="arnak-modal arnak-folio" style={{ maxWidth: 660 }}>
        <div
          className="arnak-title"
          style={{ fontSize: 18, color: '#ffe6a8', marginBottom: 4, letterSpacing: '0.06em' }}
        >
          EXPEDITION CHOICE
        </div>
        <p style={{ margin: '0 0 14px', fontSize: 14, color: '#f3e4c5' }}>{summary}</p>

        {pend.type === 'option' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {pend.options.map((opt, idx) => {
              const already = (pend.picked ?? []).includes(idx);
              return (
                <button
                  key={idx}
                  type="button"
                  className="arnak-btn primary"
                  disabled={opt.disabled || already}
                  onClick={() => onAnswer({ kind: 'option', index: idx })}
                >
                  {already ? `✓ ${opt.label}` : opt.label}
                </button>
              );
            })}
            {pend.skippable && (
              <button type="button" className="arnak-btn ghost" onClick={() => onAnswer({ kind: 'skip' })}>
                Skip
              </button>
            )}
          </div>
        )}

        {pend.type === 'selectCard' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {pend.from.includes('drawn') && pend.drawn && (
              <div>
                <div className="arnak-field-label">Revealed Cards</div>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  {pend.drawn.map((c) => (
                    <div
                      key={c.uid}
                      className="arnak-pay-card"
                      style={{ width: 92 }}
                      onClick={() => onAnswer({ kind: 'card', uid: c.uid })}
                      onMouseEnter={() =>
                        onHover(cardImageUrl(c.id, player.color), cardDef(c.id).name)
                      }
                      onMouseLeave={() => onHover(null)}
                    >
                      <img src={cardImageUrl(c.id, player.color)} alt={cardDef(c.id).name} />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {pend.from.includes('hand') && player.hand.length > 0 && (
              <div>
                <div className="arnak-field-label">From Your Hand</div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {player.hand.map((c) => (
                    <div
                      key={c.uid}
                      className="arnak-pay-card"
                      style={{ width: 82 }}
                      onClick={() => onAnswer({ kind: 'card', uid: c.uid })}
                      onMouseEnter={() =>
                        onHover(cardImageUrl(c.id, player.color), cardDef(c.id).name)
                      }
                      onMouseLeave={() => onHover(null)}
                    >
                      <img src={cardImageUrl(c.id, player.color)} alt={cardDef(c.id).name} />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {pend.from.includes('play') && player.play.length > 0 && (
              <div>
                <div className="arnak-field-label">From Play Area</div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {player.play.map((c) => (
                    <div
                      key={c.uid}
                      className="arnak-pay-card"
                      style={{ width: 82 }}
                      onClick={() => onAnswer({ kind: 'card', uid: c.uid })}
                      onMouseEnter={() =>
                        onHover(cardImageUrl(c.id, player.color), cardDef(c.id).name)
                      }
                      onMouseLeave={() => onHover(null)}
                    >
                      <img src={cardImageUrl(c.id, player.color)} alt={cardDef(c.id).name} />
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {pend.allowFearTile && player.fearTiles > 0 && (
                <button
                  type="button"
                  className="arnak-btn teal"
                  onClick={() => onAnswer({ kind: 'fearTile' })}
                >
                  <img src={FEAR_TILE_URL} alt="Fear" style={{ width: 16, height: 16 }} /> Exile Fear
                  Tile (−2 VP)
                </button>
              )}
              {pend.optional && (
                <button
                  type="button"
                  className="arnak-btn ghost"
                  onClick={() => onAnswer({ kind: 'skip' })}
                >
                  {pend.purpose === 'topReturn' ? 'Use Up All (Return None)' : 'Skip'}
                </button>
              )}
            </div>
          </div>
        )}

        {pend.type === 'lostTempleBonus' && (
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {state.board.lostTempleBonus.map((b, idx) => (
              <button
                key={idx}
                type="button"
                className="arnak-btn primary"
                style={{ flexDirection: 'column', padding: 10, minWidth: 110 }}
                onClick={() => onAnswer({ kind: 'bonus', index: idx })}
              >
                <img src={bonusUrl(b)} alt={b} style={{ width: 48, height: 48, borderRadius: 6 }} />
                <span style={{ fontSize: 11 }}>{BONUS_EFFECT[b].text}</span>
              </button>
            ))}
          </div>
        )}

        {pend.type === 'researchBonusChoice' && (
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {(state.board.rowBonus ?? []).map(
              (b, idx) =>
                b && (
                  <button
                    key={idx}
                    type="button"
                    className="arnak-btn primary"
                    style={{ flexDirection: 'column', padding: 10, minWidth: 110 }}
                    onClick={() => onAnswer({ kind: 'bonus', index: idx })}
                  >
                    <img src={bonusUrl(b)} alt={b} style={{ width: 48, height: 48, borderRadius: 6 }} />
                    <span style={{ fontSize: 11 }}>{BONUS_EFFECT[b].text}</span>
                  </button>
                )
            )}
          </div>
        )}

        {pend.type === 'rescueAssistant' && (
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            {(state.board.rescueStack ?? []).map((id, idx) => {
              const def = assistantDef(id);
              return (
                <button
                  key={id}
                  type="button"
                  className="arnak-btn primary"
                  style={{ flexDirection: 'column', padding: 8, width: 136 }}
                  onClick={() => onAnswer({ kind: 'assistant', index: idx })}
                  title={`Silver: ${def.silver.labels.join(' / ')} • Gold: ${def.gold.labels.join(' / ')}`}
                >
                  <img src={assistantUrl(id, false)} alt={def.name} style={{ width: '100%', borderRadius: 5 }} />
                  <span style={{ fontSize: 11.5 }}>{def.name}</span>
                </button>
              );
            })}
          </div>
        )}

        {pend.type === 'pickAssistant' && (
          <div>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
              {state.board.assistantStacks.map((stack, idx) => {
                const topId = stack[0];
                if (!topId) return null;
                const def = assistantDef(topId);
                const showGold = pend.purpose === 'goldEffect';
                return (
                  <button
                    key={idx}
                    type="button"
                    className="arnak-btn primary"
                    style={{ flexDirection: 'column', padding: 8, width: 136 }}
                    onClick={() => onAnswer({ kind: 'assistant', index: idx })}
                    onMouseEnter={() =>
                      onHover(assistantUrl(topId, showGold), `${def.name} (${stack.length} left)`)
                    }
                    onMouseLeave={() => onHover(null)}
                  >
                    <img
                      src={assistantUrl(topId, showGold)}
                      alt={def.name}
                      style={{ width: '100%', borderRadius: 5 }}
                    />
                    <span style={{ fontSize: 11.5 }}>{def.name}</span>
                  </button>
                );
              })}
            </div>
            {pend.purpose !== 'gain' && (
              <button
                type="button"
                className="arnak-btn ghost"
                onClick={() => onAnswer({ kind: 'skip' })}
              >
                Skip
              </button>
            )}
          </div>
        )}

        {pend.type === 'pickOwnAssistant' && (
          <div>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
              {player.assistants.map((a, idx) => {
                const def = assistantDef(a.id);
                const disabled =
                  (pend.purpose === 'upgrade' && a.gold) ||
                  (pend.purpose === 'refresh' && !a.exhausted);
                return (
                  <button
                    key={idx}
                    type="button"
                    className="arnak-btn primary"
                    disabled={disabled}
                    style={{ flexDirection: 'column', padding: 8, width: 126 }}
                    onClick={() => onAnswer({ kind: 'assistant', index: idx })}
                  >
                    <img
                      src={assistantUrl(a.id, a.gold)}
                      alt={def.name}
                      style={{ width: '100%', borderRadius: 5 }}
                    />
                    <span style={{ fontSize: 11.5 }}>{def.name}</span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              className="arnak-btn ghost"
              onClick={() => onAnswer({ kind: 'skip' })}
            >
              Skip
            </button>
          </div>
        )}

        {pend.type === 'idolSlotEffect' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {IDOL_SLOT_OPTIONS.map((opt, idx) => (
              <button
                key={idx}
                type="button"
                className="arnak-btn primary"
                onClick={() => onAnswer({ kind: 'option', index: idx })}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}

        {pend.type === 'payTravel' && (
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            {pend.icons.map((ic, i) => (
              <TravelChip key={i} icon={ic} />
            ))}
            <button
              type="button"
              className="arnak-btn primary"
              onClick={() => onOpenPayModal(pend.icons)}
            >
              Pay Travel Cost
            </button>
            <button
              type="button"
              className="arnak-btn ghost"
              onClick={() => onAnswer({ kind: 'skip' })}
            >
              Skip
            </button>
          </div>
        )}
      </div>
      {peekButton}
    </div>
  );
};

// ---------------------------------------------------------------- Bottom-Right Supply Assistants Dock (ss_0 & ss_1)

export const SupplyAssistantsBox: React.FC<{
  state: ArnakState;
  canPick?: boolean;
  onPick?: (idx: number) => void;
  onHover: (img: string | null, caption?: string) => void;
  setupClassName?: string;
  setupStyle?: React.CSSProperties;
}> = ({ state, canPick, onPick, onHover, setupClassName, setupStyle }) => (
  <div
    className={`arnak-assistants-dock${setupClassName ? ` ${setupClassName}` : ''}`}
    style={setupStyle}
    aria-label="Available Assistants"
  >
    <div className="arnak-assistants-grid">
      {state.board.assistantStacks.map((stack, i) => {
        const top = stack[0];
        if (!top) {
          return (
            <div
              key={i}
              className="arnak-asst-slot"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 10,
                opacity: 0.4,
                cursor: 'default',
              }}
            >
              Empty
            </div>
          );
        }
        const def = assistantDef(top);
        return (
          <button
            key={i}
            type="button"
            className={`arnak-asst-slot ${canPick ? 'target' : ''}`}
            onMouseEnter={() =>
              onHover(
                assistantUrl(top, false),
                `${def.name} (${stack.length} left) — Silver: ${def.silver.labels.join(' / ')} • Gold: ${def.gold.labels.join(' / ')}`
              )
            }
            onMouseLeave={() => onHover(null)}
            onClick={() => canPick && onPick?.(i)}
            title={`${def.name}: ${def.silver.labels.join(' / ')}`}
          >
            <img src={assistantUrl(top, false)} alt={def.name} draggable={false} />
            <span className="arnak-asst-count">{stack.length}</span>
          </button>
        );
      })}
    </div>
  </div>
);

// ---------------------------------------------------------------- Slide-out Expedition Journal Drawer

export const JournalDrawer: React.FC<{
  state: ArnakState;
  onClose: () => void;
}> = ({ state, onClose }) => (
  <div className="arnak-drawer" role="dialog" aria-modal="false" aria-label="Expedition Journal">
    <div className="arnak-drawer-head">
      <h3>Expedition Journal</h3>
      <button type="button" className="arnak-icon-btn" onClick={onClose} aria-label="Close journal">
        <X size={16} />
      </button>
    </div>
    <div className="arnak-log-list">
      {[...state.log].reverse().slice(0, 60).map((entry) => (
        <div key={entry.n} className="arnak-log-item">
          {entry.player !== null && entry.player >= 0 && (
            <span
              className="arnak-dot"
              style={{
                background: PLAYER_COLOR_HEX[state.players[entry.player].color],
                marginRight: 6,
                verticalAlign: 'middle',
              }}
            />
          )}
          {entry.text}
        </div>
      ))}
    </div>
  </div>
);

// ---------------------------------------------------------------- Slide-out Card Piles Drawer

export const PilesDrawer: React.FC<{
  state: ArnakState;
  player: PlayerState;
  onHover: (img: string | null, caption?: string) => void;
  onClose: () => void;
  onInspectCard?: (id: string) => void;
}> = ({ state, player, onHover, onClose, onInspectCard }) => (
  <div className="arnak-drawer" role="dialog" aria-modal="false" aria-label="Expedition Cards and Piles">
    <div className="arnak-drawer-head">
      <h3>Expedition Cards &amp; Piles</h3>
      <button type="button" className="arnak-icon-btn" onClick={onClose} aria-label="Close piles">
        <X size={16} />
      </button>
    </div>
    <div style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div>
        <div className="arnak-field-label">
          {player.name}'s Play Area ({player.play.length})
        </div>
        {player.play.length === 0 ? (
          <div style={{ fontSize: 12, opacity: 0.65 }}>No cards played yet this round.</div>
        ) : (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {player.play.map((c) => (
              <img
                key={c.uid}
                src={cardImageUrl(c.id, player.color)}
                alt={cardDef(c.id).name}
                style={{ width: 66, borderRadius: 5, cursor: 'pointer' }}
                onMouseEnter={() => onHover(cardImageUrl(c.id, player.color), cardDef(c.id).text)}
                onMouseLeave={() => onHover(null)}
                onClick={() => onInspectCard?.(c.id)}
              />
            ))}
          </div>
        )}
      </div>

      <div>
        <div className="arnak-field-label">
          {player.name}'s Draw Deck ({player.deck.length})
        </div>
        <div style={{ fontSize: 12, opacity: 0.78 }}>
          {player.deck.length} card{player.deck.length === 1 ? '' : 's'} remaining in draw pile.
        </div>
      </div>

      <div>
        <div className="arnak-field-label">
          Supply Decks &amp; Exile
        </div>
        <div style={{ fontSize: 12, lineHeight: 1.6, opacity: 0.88 }}>
          <div>🏺 Artifact Deck: <strong>{state.board.artifactDeck.length}</strong> (Exiled: {state.board.artifactExile.length})</div>
          <div>🧭 Item Deck: <strong>{state.board.itemDeck.length}</strong> (Exiled: {state.board.itemExile.length})</div>
          <div>👁️ Fear Deck: <strong>{state.board.fearDeck}</strong></div>
        </div>
      </div>

      {(state.board.artifactExile.length > 0 || state.board.itemExile.length > 0) && (
        <div>
          <div className="arnak-field-label">Recently Exiled</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {[...state.board.artifactExile, ...state.board.itemExile].slice(-8).map((id, i) => (
              <img
                key={`${id}-${i}`}
                src={cardImageUrl(id)}
                alt={cardDef(id).name}
                style={{ width: 58, borderRadius: 4, opacity: 0.85 }}
                onMouseEnter={() => onHover(cardImageUrl(id), cardDef(id).name)}
                onMouseLeave={() => onHover(null)}
                onClick={() => onInspectCard?.(id)}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  </div>
);

// ---------------------------------------------------------------- Final Score Modal

const SCORE_ROWS: [keyof ScoreBreakdown, string][] = [
  ['research', 'Research'],
  ['temple', 'Temple'],
  ['idols', 'Idols'],
  ['guardians', 'Guardians'],
  ['cards', 'Cards'],
  ['fear', 'Fear'],
  ['total', 'Total'],
];

export const ScoreModal: React.FC<{
  state: ArnakState;
  onNewGame: () => void;
  onBackHome: () => void;
  /** Phones: one column per expedition, and a way back to the finished table. */
  phone?: boolean;
  onViewBoard?: () => void;
}> = ({ state, onNewGame, onBackHome, phone, onViewBoard }) => {
  const scores = state.finalScores ?? state.players.map((p) => scorePlayer(p, state));
  const rivalSc = state.rivalScore ?? scoreRival(state);
  const solo = rivalSc
    ? soloOutcome(
        { ...scores[0], templeOrder: state.players[0].templeOrder },
        { ...rivalSc, templeOrder: state.rival?.templeOrder ?? null },
      )
    : null;
  const soloWon = solo === 'won';
  const soloTie = solo === 'tie';

  return (
    <div className="arnak-modal-backdrop" role="dialog" aria-modal="true" aria-label="Expedition Complete — Final Scoring">
      <div className="arnak-modal arnak-parchment">
        <h2>Expedition Complete — Final Scoring</h2>
        <p style={{ margin: '0 0 14px', fontSize: 14.5, fontWeight: 600 }}>
          {rivalSc
            ? soloWon
              ? scores[0].total > rivalSc.total
                ? `Victory! ${state.players[0].name} outscored the Rival Expedition (${scores[0].total} to ${rivalSc.total}).`
                : `Victory! ${state.players[0].name} wins the tiebreak (${scores[0].total} points each).`
              : soloTie
              ? `Tie game (${scores[0].total} points each)!`
              : rivalSc.total > scores[0].total
              ? `The Rival Expedition prevails (${rivalSc.total} to ${scores[0].total}).`
              : `The Rival Expedition wins the tiebreak (${rivalSc.total} points each).`
            : state.winners.length === 1
            ? `🏆 ${state.players[state.winners[0]].name} leads the most successful expedition with ${scores[state.winners[0]].total} points!`
            : `🏆 Tie between ${state.winners.map((i) => state.players[i].name).join(' & ')}!`}
        </p>

        {phone && (
          <table className="arnak-score-table">
            <thead>
              <tr>
                <th>VP</th>
                {state.players.map((p) => (
                  <th key={p.id}>
                    <span className="arnak-dot" style={{ background: PLAYER_COLOR_HEX[p.color] }} />
                    <div className="arnak-ph-score-name">{p.name}</div>
                  </th>
                ))}
                {rivalSc && <th>Rival</th>}
              </tr>
            </thead>
            <tbody>
              {SCORE_ROWS.map(([key, label]) => (
                <tr key={key} className={key === 'total' ? 'winner' : ''}>
                  <td>{label}</td>
                  {scores.map((s, i) => (
                    <td key={i}>{s[key]}</td>
                  ))}
                  {rivalSc && <td>{rivalSc[key]}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {!phone && (
        <table className="arnak-score-table">
          <thead>
            <tr>
              <th>Expedition</th>
              <th>Research</th>
              <th>Temple</th>
              <th>Idols</th>
              <th>Guardians</th>
              <th>Cards</th>
              <th>Fear</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {state.players.map((p, i) => {
              const s = scores[i];
              const isWin = state.winners.includes(i) && (!rivalSc || soloWon || soloTie);
              return (
                <tr key={p.id} className={isWin ? 'winner' : ''}>
                  <td>
                    <span
                      className="arnak-dot"
                      style={{
                        background: PLAYER_COLOR_HEX[p.color],
                        verticalAlign: 'middle',
                        marginRight: 6,
                      }}
                    />
                    {p.name}
                  </td>
                  <td>{s.research}</td>
                  <td>{s.temple}</td>
                  <td>{s.idols}</td>
                  <td>{s.guardians}</td>
                  <td>{s.cards}</td>
                  <td>{s.fear}</td>
                  <td>
                    <strong>{s.total}</strong>
                  </td>
                </tr>
              );
            })}
            {rivalSc && (
              <tr className={!soloWon && !soloTie ? 'winner' : ''}>
                <td>Rival Expedition</td>
                <td>{rivalSc.research}</td>
                <td>{rivalSc.temple}</td>
                <td>{rivalSc.idols}</td>
                <td>{rivalSc.guardians}</td>
                <td>{rivalSc.cards}</td>
                <td>0</td>
                <td>
                  <strong>{rivalSc.total}</strong>
                </td>
              </tr>
            )}
          </tbody>
        </table>
        )}

        <div
          className="arnak-modal-foot"
          style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}
        >
          {onViewBoard && (
            <button
              type="button"
              className="arnak-btn ghost"
              style={{ color: '#2c1b0e', borderColor: 'rgba(91,58,26,0.45)' }}
              onClick={onViewBoard}
            >
              View Board
            </button>
          )}
          <button
            type="button"
            className="arnak-btn ghost"
            style={{ color: '#2c1b0e', borderColor: 'rgba(91,58,26,0.45)' }}
            onClick={onBackHome}
          >
            Back to Hub
          </button>
          <button type="button" className="arnak-btn emerald" onClick={onNewGame}>
            New Expedition
          </button>
        </div>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------- Rules & Reference Modal

export const RulesModal: React.FC<{ side: BoardSide; onClose: () => void }> = ({ side, onClose }) => (
  <div
    className="arnak-modal-backdrop"
    role="dialog"
    aria-modal="true"
    aria-label="Lost Ruins of Arnak — Expedition Guide"
    onClick={onClose}
  >
    <div className="arnak-modal arnak-parchment" onClick={(e) => e.stopPropagation()}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 10,
          gap: 10,
          flexWrap: 'wrap',
        }}
      >
        <h2 style={{ margin: 0 }}>Lost Ruins of Arnak — Expedition Guide</h2>
        <a
          href={RULEBOOK_URL}
          target="_blank"
          rel="noreferrer"
          className="arnak-btn small teal"
          style={{ textDecoration: 'none' }}
        >
          Official Rulebook (PDF)
        </a>
      </div>
      <div style={{ fontSize: 13.5, lineHeight: 1.55, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div>
          <strong>5 Rounds • 1 Main Action + Unlimited Free Actions (⚡) per turn:</strong>
          <ul style={{ margin: '4px 0 0 18px', padding: 0 }}>
            <li>
              <strong>Dig at a Site:</strong> Pay travel icons (cards, boons, or 2 Coins for a ✈️ Plane) to place an archaeologist on an open discovered site and gain its reward.
            </li>
            <li>
              <strong>Discover a New Site:</strong> Pay 3 Compasses (Level 1) or 6 Compasses (Level 2) + travel to claim Idol(s), reveal a new Site tile, and awaken a Guardian.
            </li>
            <li>
              <strong>Overcome a Guardian:</strong> At a site where you have an archaeologist, pay the Guardian's cost for 5 VP + a one-time Boon.
            </li>
            <li>
              <strong>Buy a Card:</strong> Artifacts (left of the glowing blue Moon Staff) cost Compasses and trigger immediately for free; Items (right) cost Coins and go to the bottom of your deck.
            </li>
            <li>
              <strong>Research:</strong> Pay bridge resources to advance your Magnifying Glass (🔍) or Notebook (📓) up the {BOARD_SIDES[side].name} track on the right.
            </li>
          </ul>
        </div>
        <div>
          <strong>Travel Hierarchy:</strong> 🥾 Boot is covered by any icon. 🚙 Car and ⛴️ Ship do not substitute for each other. ✈️ Plane covers anything (or hire a Plane for 2 Coins).
        </div>
        {side === 'snake' && (
          <div>
            <strong>Assistant Rescue (row 4):</strong> Survivors wait on this space. Crossing the bridge to it costs 1
            idol from your supply crates, never one in a slot. Your 🔍 then takes 1 assistant of your choice, exhausted
            until refreshed. In row 7 you choose 1 of the bonus tiles left there.
          </div>
        )}
        <div>
          <strong>{BOARD_SIDES[side].name} Research Row Rewards:</strong>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
              gap: 4,
              marginTop: 5,
              fontSize: 12,
            }}
          >
            {BOARD_SIDES[side].rows.slice(1).map((r) => (
              <div
                key={r.row}
                style={{ background: 'rgba(44,27,14,0.08)', padding: '4px 7px', borderRadius: 4 }}
              >
                <strong>Row {r.row}:</strong> 🔍 {r.glassText} ({r.glassPoints}p) • 📓 {r.bookText} (
                {r.bookPoints}p)
              </div>
            ))}
          </div>
        </div>
      </div>
      <div
        className="arnak-modal-foot"
        style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 14 }}
      >
        <button type="button" className="arnak-btn emerald" onClick={onClose}>
          Got It
        </button>
      </div>
    </div>
  </div>
);

export { BONUS_BACK_URL, CARD_BACK_URL, guardianDef };
export type { Pending };
