import React from 'react';
import { Layers, Sparkles } from 'lucide-react';
import { CardHandFan } from '../../../hub/CardHandFan';
import type { SetupChoreographyResult } from '../../../hub/useSetupChoreography';
import { ROLE_META } from '../data';
import { playActionCardEffect } from '../engine';
import type { HegemonyCard, HegemonyPlayer, HegemonyState, RoleId } from '../types';
import { getCardEffectBadges } from '../viewHelpers';

export interface HegHandDockProps {
  gameState: HegemonyState;
  activeRole: RoleId;
  activePlayer: HegemonyPlayer;
  viewedRole: RoleId;
  viewedPlayer: HegemonyPlayer;
  canControlActive: boolean;
  selectedCard: HegemonyCard | null;
  setSelectedCardId: (id: string | null) => void;
  handTucked: boolean;
  setHandTucked: React.Dispatch<React.SetStateAction<boolean>>;
  setPileModal: (m: 'deck' | 'discard' | null) => void;
  setupAnim: SetupChoreographyResult;
  mutateShared: (fn: (s: HegemonyState) => HegemonyState) => void;
}

export const HegHandDock: React.FC<HegHandDockProps> = ({
  gameState,
  activeRole,
  activePlayer,
  viewedRole,
  viewedPlayer,
  canControlActive,
  selectedCard,
  setSelectedCardId,
  handTucked,
  setHandTucked,
  setPileModal,
  setupAnim,
  mutateShared,
}) => {
  if (gameState.phase === 'game_over') return null;
  const viewedRoleMeta = ROLE_META[viewedRole];
  const hand = viewedPlayer.hand;
  const topDiscard = viewedPlayer.discard[viewedPlayer.discard.length - 1] ?? null;
  const statusText = canControlActive
    ? 'Your Turn · Select a card to Play or Discard'
    : gameState.phase !== 'action'
    ? `${gameState.phase.toUpperCase()} Phase · Hover cards to inspect`
    : activePlayer.isAi
    ? `${activePlayer.name} thinking…`
    : `Waiting for ${activePlayer.name}…`;

  return (
    <section className={`heg-hand-dock-wrap${handTucked ? ' is-tucked' : ''}`} data-role={viewedRole} aria-label="Action Card Hand">
      <div className="heg-hand-dock-tray">
        <div className="heg-hand-dock-header">
          <div className="heg-hand-dock-ident">
            <span className="heg-hand-role-dot" />
            <strong style={{ fontSize: 11.5, letterSpacing: '0.07em', textTransform: 'uppercase', color: viewedRoleMeta.accent }}>
              {viewedPlayer.name} — Hand ({hand.length})
            </strong>
            <span className={`heg-hand-dock-status${canControlActive ? ' is-turn' : ''}`}>
              {statusText}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 10.5, fontWeight: 700, color: '#94a3b8' }}>
              Bills: <strong style={{ color: '#e2e8f0' }}>{viewedPlayer.billMarkers}/3</strong>
            </span>
            {canControlActive && selectedCard && (
              <button
                type="button"
                className="heg-btn heg-btn-gold"
                style={{ padding: '4px 10px', fontSize: 11 }}
                onClick={() =>
                  mutateShared((s) => playActionCardEffect(s, activeRole, selectedCard.id))
                }
              >
                <Sparkles size={12} /> Play: {selectedCard.title}
              </button>
            )}
            <button
              type="button"
              className="heg-btn"
              style={{ padding: '3px 8px', fontSize: 10.5 }}
              onClick={() => setHandTucked((v) => !v)}
              title="Toggle Action Card Hand dock (H)"
            >
              {handTucked ? 'Show Hand ▲ (H)' : 'Hide Hand ▼ (H)'}
            </button>
          </div>
        </div>

        {!handTucked && (
          <div className="heg-hand-dock">
            {/* Left Flanking Pile: Class Draw Deck */}
            <button
              type="button"
              className={`heg-pile-stack${viewedPlayer.deck.length > 0 ? ' has-depth' : ''} ${setupAnim.waveClass('hand', 'slide')}`}
              style={setupAnim.itemStyle('hand', 0, 70)}
              onClick={() => setPileModal('deck')}
              title={`${viewedPlayer.name}'s Draw Deck (${viewedPlayer.deck.length} cards)`}
            >
              <div className="heg-pile-crest">
                <Layers size={18} color={viewedRoleMeta.accent} />
                <span style={{ fontSize: 9, fontWeight: 900, letterSpacing: '0.08em', textTransform: 'uppercase', color: viewedRoleMeta.accent }}>
                  {viewedRoleMeta.shortName}
                </span>
                <span style={{ fontSize: 8.5, color: '#94a3b8', fontWeight: 700 }}>
                  {viewedPlayer.deck.length > 0 ? 'Action Deck' : 'Reshuffles'}
                </span>
              </div>
              <span className="heg-pile-label">Deck {viewedPlayer.deck.length}</span>
            </button>

            {/* Center: Tactile Symmetrical Fanned Hand */}
            <CardHandFan
              className="heg-hand-fan"
              items={hand}
              getKey={(card) => card.id}
              isSelected={(card) => canControlActive && selectedCard?.id === card.id}
              isPlayable={() => canControlActive}
              isDim={() => !canControlActive}
              getSlotClassName={() => setupAnim.waveClass('hand', 'deal')}
              getSlotStyle={(_, idx) => setupAnim.itemStyle('hand', idx, 65)}
              empty={<div className="heg-hand-empty">No action cards remaining in hand this round.</div>}
              renderItem={(card, idx) => {
                const isPlayable = canControlActive;
                const isSel = canControlActive && selectedCard?.id === card.id;
                const badges = getCardEffectBadges(card);
                return (
                  <button
                    type="button"
                    data-role={card.role}
                    className={`heg-fan-card ${isPlayable ? 'is-playable' : 'is-dim'}${isSel ? ' is-selected' : ''}`}
                    aria-pressed={isSel}
                    onClick={() => {
                      if (isPlayable) setSelectedCardId(card.id);
                    }}
                    title={`${card.title} — ${card.effectText}`}
                  >
                    <div className="heg-fan-card-band">
                      <span>{ROLE_META[card.role].shortName}</span>
                      {isSel ? (
                        <span className="heg-fan-card-selected-pill">ACTIVE</span>
                      ) : (
                        <span style={{ opacity: 0.72 }}>#{idx + 1}</span>
                      )}
                    </div>
                    <div className="heg-fan-card-content">
                      <div className="heg-fan-card-title">{card.title}</div>
                      <div className="heg-fan-card-sub">{card.subtitle}</div>
                      <div className="heg-fan-card-body">{card.effectText}</div>
                      {badges.length > 0 && (
                        <div className="heg-fan-card-chips">
                          {badges.map((b, bi) => (
                            <span key={bi} className="heg-fan-card-chip">
                              {b}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </button>
                );
              }}
            />

            {/* Right Flanking Pile: Discard Pile */}
            <button
              type="button"
              className={`heg-pile-stack${viewedPlayer.discard.length > 1 ? ' has-depth' : ''} ${setupAnim.waveClass('hand', 'slide')}`}
              style={setupAnim.itemStyle('hand', 1, 70)}
              onClick={() => setPileModal('discard')}
              title={`${viewedPlayer.name}'s Discard Pile (${viewedPlayer.discard.length} cards) — click to inspect`}
            >
              <div className="heg-pile-crest">
                {topDiscard ? (
                  <>
                    <span style={{ fontSize: 8, fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.07em', color: viewedRoleMeta.accent }}>
                      Last Played
                    </span>
                    <span className="heg-pile-top-title">{topDiscard.title}</span>
                  </>
                ) : (
                  <span style={{ fontSize: 9.5, color: '#64748b', fontWeight: 700 }}>Empty</span>
                )}
              </div>
              <span className="heg-pile-label">Discard {viewedPlayer.discard.length}</span>
            </button>
          </div>
        )}
      </div>
    </section>
  );
};
