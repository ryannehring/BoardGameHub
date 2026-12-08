import React, { useState } from 'react';
import { Sparkles, ZoomIn } from 'lucide-react';
import { FIGHTERS } from './fighters';
import { FightCardDef } from './types';

interface FightCardViewProps {
  card: FightCardDef;
  selected?: boolean;
  compact?: boolean;
  flipped?: boolean;
  badgeText?: string;
  width?: number;
  onClick?: () => void;
  onZoom?: () => void;
}

export const FightCardView: React.FC<FightCardViewProps> = ({
  card,
  selected,
  compact,
  flipped,
  badgeText,
  width: widthOverride,
  onClick,
  onZoom,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const fighter = FIGHTERS[card.fighterId];
  const width = widthOverride ?? (compact ? 128 : 186);

  // If no selection onClick is provided, clicking the entire card opens the inspector!
  const primaryClick = onClick ?? onZoom;
  const cardBtnClass = [
    'tt-card-btn',
    onClick ? 'is-selectable' : onZoom ? 'is-zoomable' : '',
    selected ? 'is-selected' : '',
    flipped ? 'is-flipped' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className="tt-card-wrap"
      style={
        {
          width,
          minWidth: width,
          '--tt-card-accent': fighter.color,
        } as React.CSSProperties
      }
    >
      <button
        type="button"
        className={cardBtnClass}
        onClick={primaryClick}
        onDoubleClick={onZoom ? () => onZoom() : undefined}
        disabled={!primaryClick}
        aria-label={`${fighter.name} — ${card.name}`}
        title={
          onZoom && !onClick
            ? `Click to inspect ${fighter.name} — ${card.name}`
            : `${fighter.name} — ${card.name}: ${
                flipped && card.flippedDescription
                  ? card.flippedDescription
                  : card.description
              }`
        }
      >
        {(badgeText || flipped) && (
          <div className="tt-card-badges">
            {badgeText && <span className="tt-card-badge">{badgeText}</span>}
            {flipped && <span className="tt-card-badge is-flipped">FLIPPED!</span>}
          </div>
        )}

        {!imgFailed ? (
          <div className="tt-card-art-frame">
            <img
              src={card.imageUrl}
              alt={`${fighter.name} - ${card.name}`}
              loading="lazy"
              decoding="async"
              onError={() => setImgFailed(true)}
              className={`tt-card-art-img${flipped ? ' is-flipped' : ''}`}
            />
          </div>
        ) : (
          <div
            className="tt-card-fallback"
            style={{
              padding: compact ? 8 : 11,
              minHeight: compact ? 150 : 216,
            }}
          >
            <div
              style={{
                fontSize: 10.5,
                fontWeight: 800,
                color: fighter.color,
                textTransform: 'uppercase',
              }}
            >
              {fighter.name}
            </div>
            <div
              className="font-display"
              style={{
                fontSize: compact ? 12 : 14,
                fontWeight: 700,
                color: '#fff',
              }}
            >
              {card.name}
            </div>
            {card.instantBonus && (
              <div
                style={{
                  fontSize: 10,
                  color: '#fde047',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 3,
                }}
              >
                <Sparkles size={10} /> {card.instantBonus.label}
              </div>
            )}
            <div
              style={{
                fontSize: compact ? 10.5 : 11.5,
                color: 'var(--text-secondary)',
                lineHeight: 1.35,
              }}
            >
              {flipped && card.flippedDescription
                ? card.flippedDescription
                : card.description}
            </div>
          </div>
        )}
      </button>

      {onZoom && onClick && (
        <button
          type="button"
          className="tt-card-zoom-btn"
          onClick={(e) => {
            e.stopPropagation();
            onZoom();
          }}
          title={`Inspect ${card.name}`}
          aria-label={`Inspect ${card.name}`}
        >
          <ZoomIn size={13} />
        </button>
      )}
    </div>
  );
};
