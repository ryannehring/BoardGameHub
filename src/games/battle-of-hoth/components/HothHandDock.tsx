import React from 'react';
import { ChevronDown, ChevronUp, ZoomIn } from 'lucide-react';
import { CardHandFan } from '../../../hub/CardHandFan';
import type { SetupChoreographyResult } from '../../../hub/useSetupChoreography';
import { getHothCardImage, HOTH_EMBLEM_IMG } from '../hothAssets';
import { HOTH_DELUXE_ASSETS } from '../hothCutoutAssets';
import { cardDef, cardLabel, type HothState, type Side } from '../hothEngine';
import type { HothDockFanItem } from '../viewHelpers';

interface HothHandDockProps {
  dockSide: Side;
  dockOwner: HothState['players'][number];
  acting: HothState['players'][number];
  viewerPlayer: HothState['players'][number] | null;
  isHandExpanded: boolean;
  isPickDiscardMode: boolean;
  dockCards: string[];
  dockDeckCount: number;
  dockDiscard: string[];
  topDiscardUid: string | null;
  dockStatusLabel: string;
  dockStatusTone: string;
  covered: boolean;
  revealKey: string;
  dockFanItems: HothDockFanItem[];
  hoveredCard: { side: Side; uid: string } | null;
  setupAnim: SetupChoreographyResult;
  onSetHandOpenOverride: (open: boolean) => void;
  onSetRevealedKey: (key: string) => void;
  onSetHoveredCard: React.Dispatch<React.SetStateAction<{ side: Side; uid: string } | null>>;
  onSetZoomCard: (card: { side: Side; uid: string }) => void;
  onOpenDiscardModal: () => void;
}

export const HothHandDock: React.FC<HothHandDockProps> = ({
  dockSide,
  dockOwner,
  acting,
  viewerPlayer,
  isHandExpanded,
  isPickDiscardMode,
  dockCards,
  dockDeckCount,
  dockDiscard,
  topDiscardUid,
  dockStatusLabel,
  dockStatusTone,
  covered,
  revealKey,
  dockFanItems,
  hoveredCard,
  setupAnim,
  onSetHandOpenOverride,
  onSetRevealedKey,
  onSetHoveredCard,
  onSetZoomCard,
  onOpenDiscardModal,
}) => (
  <section
    className={`hoth-floating-hand ${dockSide === 'rebel' ? 'is-rebel' : 'is-empire'}${
      isHandExpanded ? ' is-open' : ' is-tucked'
    }`}
    aria-label="Command Card Hand"
  >
    {/* Floating Hovered Card Readout Pill */}
    {hoveredCard && (
      <div className="hoth-floating-tooltip" role="status">
        <strong style={{ color: '#fde68a', marginRight: 6 }}>
          {cardLabel(hoveredCard.uid).name}:
        </strong>
        <span>{cardLabel(hoveredCard.uid).text}</span>
      </div>
    )}

    {/* Compact Floating Control Pill */}
    <div className={`hoth-floating-bar ${setupAnim.waveClass('hand', 'slide')}`}>
      <div className="hoth-dock-title">
        <img src={HOTH_EMBLEM_IMG[dockSide]} alt={dockSide} />
        <span>
          {dockOwner.name.toUpperCase()} ·{' '}
          {isPickDiscardMode
            ? `${dockCards.length} DISCARDED`
            : `${dockOwner.hand.length} ${dockOwner.hand.length === 1 ? 'CARD' : 'CARDS'}`}
        </span>
      </div>
      <span className={`hoth-dock-status${dockStatusTone}`}>{dockStatusLabel}</span>
      {!covered && (
        <button
          type="button"
          className="hoth-hand-toggle-btn"
          onClick={() => onSetHandOpenOverride(!isHandExpanded)}
          title={isHandExpanded ? 'Tuck cards to clear lower hexes' : 'Raise command hand'}
        >
          {isHandExpanded ? (
            <>
              <ChevronDown size={12} /> Tuck
            </>
          ) : (
            <>
              <ChevronUp size={12} /> Hand
            </>
          )}
        </button>
      )}
    </div>

    {/* Transparent Floating Stage: Deck + Fanned Hand + Discard */}
    <div className="hoth-floating-stage">
      {/* Adjacent Draw Deck Pile */}
      <div
        className={`hoth-pile-stack is-deck${dockDeckCount > 1 ? ' has-depth' : ''} ${setupAnim.waveClass('hand', 'slide')}`}
        style={setupAnim.itemStyle('hand', 0, 70)}
        title={`${dockOwner.name}'s Command Deck (${dockDeckCount} remaining)`}
      >
        <div
          className={`hoth-pile-surface ${dockDeckCount > 0 ? 'is-card-back' : 'is-empty'}`}
        >
          {dockDeckCount > 0 ? (
            <img
              src={HOTH_DELUXE_ASSETS.commandCardBack}
              alt="Command deck"
              className="hoth-pile-art hoth-card-back-img"
              draggable={false}
            />
          ) : (
            <span>Empty</span>
          )}
        </div>
        <span className="hoth-pile-label">DECK · {dockDeckCount}</span>
      </div>

      {/* Center Fanned Command Card Hand */}
      <CardHandFan
        className="hoth-hand-fan"
        items={dockFanItems}
        getKey={(card) => card.uid}
        maxStepDeg={0}
        maxHalfSpreadDeg={0}
        arcDepth={0}
        maxDropPx={0}
        isSelected={(card) => card.selected}
        isPlayable={(card) => card.playable}
        isDim={(card) => !card.playable}
        getSlotClassName={(card) =>
          [
            card.blocked ? 'hoth-fan-slot is-blocked' : 'hoth-fan-slot',
            setupAnim.waveClass('hand', 'deal'),
          ]
            .filter(Boolean)
            .join(' ')
        }
        getSlotStyle={(_, idx) => setupAnim.itemStyle('hand', idx, 70)}
        empty={
          covered ? (
            <div className="hoth-covered-wrap">
              <div className="hoth-covered-backs-host" aria-hidden="true">
                <CardHandFan
                  className="hoth-covered-backs"
                  items={Array.from(
                    { length: Math.max(1, Math.min(7, acting.hand.length)) },
                    (_, idx) => idx
                  )}
                  getKey={(idx) => idx}
                  overlapPx={-14}
                  maxStepDeg={4.0}
                  maxHalfSpreadDeg={12}
                  arcDepth={2.2}
                  getSlotClassName={() =>
                    ['hoth-covered-slot', setupAnim.waveClass('hand', 'deal')]
                      .filter(Boolean)
                      .join(' ')
                  }
                  getSlotStyle={(_, idx) => setupAnim.itemStyle('hand', idx, 70)}
                  renderItem={() => (
                    <div className="hoth-covered-back">
                      <div className="hoth-pile-surface is-card-back">
                        <img
                          src={HOTH_DELUXE_ASSETS.commandCardBack}
                          alt=""
                          className="hoth-pile-art hoth-card-back-img"
                          draggable={false}
                        />
                      </div>
                    </div>
                  )}
                />
              </div>
              <div className="hoth-covered-cta">
                <span style={{ fontSize: 11.5, color: '#cbd5e1', fontWeight: 700 }}>
                  Pass &amp; Play · {acting.hand.length} Command Cards Hidden
                </span>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => onSetRevealedKey(revealKey)}
                >
                  Reveal {acting.name}’s Hand
                </button>
              </div>
            </div>
          ) : !viewerPlayer ? (
            <div className="hoth-hand-empty">
              {acting.name}’s Command Hand ({acting.hand.length} cards hidden) — Waiting for{' '}
              {acting.name}…
            </div>
          ) : (
            <div className="hoth-hand-empty">
              {isPickDiscardMode
                ? 'No cards in discard pile.'
                : 'No Command Cards remaining in hand.'}
            </div>
          )
        }
        renderItem={(card) => {
          const def = cardDef(card.uid);
          const label = cardLabel(card.uid);
          const imgUrl = getHothCardImage(dockSide, def.id);
          const isInteractive = card.playable && Boolean(card.onClick);
          const tagToneClass =
            card.tagTone === 'warn' ? ' is-warn' : card.tagTone === 'ice' ? ' is-ice' : '';

          return (
            <div
              className="hoth-fan-card-inner"
              onMouseEnter={() => onSetHoveredCard({ side: dockSide, uid: card.uid })}
              onMouseLeave={() =>
                onSetHoveredCard((cur) => (cur?.uid === card.uid ? null : cur))
              }
            >
              <button
                type="button"
                className="hoth-fan-card-btn"
                aria-disabled={!isInteractive || undefined}
                aria-label={`${card.tag ? `${card.tag}: ` : ''}${label.name} — ${label.text}`}
                onClick={() => {
                  if (isInteractive && card.onClick) card.onClick();
                }}
                title={`${label.name}: ${label.text}`}
              >
                <img
                  src={imgUrl}
                  alt={label.name}
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                />
                {card.tag && (
                  <span className={`hoth-card-tag${tagToneClass}`}>{card.tag}</span>
                )}
              </button>
              <button
                type="button"
                className="hoth-card-zoom"
                title={`Enlarge ${label.name}`}
                aria-label={`Enlarge ${label.name}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onSetZoomCard({ side: dockSide, uid: card.uid });
                }}
              >
                <ZoomIn size={11} />
              </button>
            </div>
          );
        }}
      />

      {/* Adjacent Discard Pile */}
      <button
        type="button"
        className={`hoth-pile-stack is-discard${dockDiscard.length > 1 ? ' has-depth' : ''}${
          dockDiscard.length > 0 && !covered ? ' is-clickable' : ''
        } ${setupAnim.waveClass('hand', 'slide')}`}
        style={setupAnim.itemStyle('hand', 1, 70)}
        disabled={dockDiscard.length === 0 || covered}
        onClick={() => {
          if (dockDiscard.length > 0 && !covered) onOpenDiscardModal();
        }}
        title={
          dockDiscard.length > 0
            ? `${dockOwner.name}'s Discard Pile (${dockDiscard.length}) — click to inspect`
            : `${dockOwner.name}'s Discard Pile (empty)`
        }
      >
        <div className={`hoth-pile-surface${topDiscardUid ? '' : ' is-empty'}`}>
          {topDiscardUid ? (
            <img
              className="hoth-pile-art"
              src={getHothCardImage(dockSide, cardDef(topDiscardUid).id)}
              alt={cardLabel(topDiscardUid).name}
              draggable={false}
            />
          ) : (
            <span>Empty</span>
          )}
        </div>
        <span className="hoth-pile-label">DISCARD · {dockDiscard.length}</span>
      </button>
    </div>
  </section>
);
