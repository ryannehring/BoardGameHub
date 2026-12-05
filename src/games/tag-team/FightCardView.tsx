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
  onClick?: () => void;
  onZoom?: () => void;
}

export const FightCardView: React.FC<FightCardViewProps> = ({
  card,
  selected,
  compact,
  flipped,
  badgeText,
  onClick,
  onZoom,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const fighter = FIGHTERS[card.fighterId];
  const width = compact ? 138 : 196;

  // If no selection onClick is provided, clicking the entire card enlarges it!
  const primaryClick = onClick ?? onZoom;
  const cursorStyle = onClick
    ? 'pointer'
    : onZoom
    ? 'zoom-in'
    : 'default';

  return (
    <div
      style={{
        position: 'relative',
        width,
        minWidth: width,
        display: 'inline-flex',
      }}
    >
      <button
        type="button"
        onClick={primaryClick}
        onDoubleClick={onZoom ? () => onZoom() : undefined}
        disabled={!primaryClick}
        title={
          onZoom && !onClick
            ? `Click to enlarge ${fighter.name} — ${card.name}`
            : `${fighter.name} — ${card.name}: ${
                flipped && card.flippedDescription
                  ? card.flippedDescription
                  : card.description
              }`
        }
        style={{
          textAlign: 'left',
          width: '100%',
          padding: 0,
          borderRadius: 11,
          overflow: 'hidden',
          background: '#111e2d',
          border: `2.5px solid ${
            selected
              ? '#fde047'
              : flipped
              ? '#4ade80'
              : `${fighter.color}88`
          }`,
          boxShadow: selected
            ? '0 0 20px rgba(250, 204, 21, 0.45)'
            : '0 6px 16px rgba(0,0,0,0.4)',
          display: 'flex',
          flexDirection: 'column',
          cursor: cursorStyle,
          opacity: 1,
          position: 'relative',
          transition: 'transform 0.14s, border-color 0.14s',
          transform: selected ? 'translateY(-4px)' : undefined,
        }}
      >
        {/* Top Floating Badge */}
        {(badgeText || flipped) && (
          <div
            style={{
              position: 'absolute',
              top: 6,
              left: 6,
              zIndex: 5,
              display: 'flex',
              gap: 4,
            }}
          >
            {badgeText && (
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 800,
                  padding: '2px 6px',
                  borderRadius: 5,
                  background: 'rgba(9, 17, 26, 0.88)',
                  border: '1px solid rgba(250, 204, 21, 0.6)',
                  color: '#fde047',
                }}
              >
                {badgeText}
              </span>
            )}
            {flipped && (
              <span
                style={{
                  fontSize: 9.5,
                  fontWeight: 800,
                  padding: '2px 6px',
                  borderRadius: 5,
                  background: 'rgba(22, 163, 74, 0.92)',
                  color: '#fff',
                }}
              >
                FLIPPED!
              </span>
            )}
          </div>
        )}

        {/* Official Card Image (with crisp text fallback if offline) */}
        {!imgFailed ? (
          <div
            style={{
              width: '100%',
              aspectRatio: '0.715',
              overflow: 'hidden',
              background: '#0b131e',
            }}
          >
            <img
              src={card.imageUrl}
              alt={`${fighter.name} - ${card.name}`}
              loading="lazy"
              decoding="async"
              onError={() => setImgFailed(true)}
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                display: 'block',
                transform: flipped ? 'rotate(180deg)' : undefined,
              }}
            />
          </div>
        ) : (
          <div
            style={{
              padding: compact ? 8 : 11,
              display: 'flex',
              flexDirection: 'column',
              gap: 5,
              minHeight: compact ? 155 : 220,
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

      {/* Corner Zoom Button (shown whenever onZoom is provided alongside an onClick) */}
      {onZoom && onClick && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onZoom();
          }}
          title="Enlarge card"
          style={{
            position: 'absolute',
            top: 6,
            right: 6,
            zIndex: 10,
            width: 26,
            height: 26,
            borderRadius: '50%',
            background: 'rgba(9, 17, 26, 0.88)',
            border: '1px solid rgba(250, 204, 21, 0.65)',
            color: '#fde047',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'zoom-in',
          }}
        >
          <ZoomIn size={13} />
        </button>
      )}
    </div>
  );
};
