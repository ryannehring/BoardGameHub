import React, { useState } from 'react';
import { ZoomIn } from 'lucide-react';
import { ElementType, PowerCardDef } from '../engine/types';
import { ElementIcon } from './ElementIcon';

interface PowerCardViewProps {
  card: PowerCardDef;
  isPlayed?: boolean;
  isResolved?: boolean;
  canUseNow?: boolean;
  usesSlowAsFast?: boolean;
  isRepeat?: boolean;
  thresholdMet?: boolean;
  disabled?: boolean;
  actionLabel?: string;
  onClick?: () => void;
  onZoom?: () => void;
}

export const PowerCardView: React.FC<PowerCardViewProps> = ({
  card,
  isPlayed,
  isResolved,
  canUseNow,
  usesSlowAsFast,
  isRepeat,
  thresholdMet,
  disabled,
  actionLabel,
  onClick,
  onZoom,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  const classes = [
    'power-card',
    card.deck === 'major' ? 'deck-major' : '',
    onClick && !disabled ? 'clickable' : '',
    isPlayed ? 'played' : '',
    isResolved && !isRepeat ? 'resolved' : '',
    canUseNow ? (card.speed === 'fast' || usesSlowAsFast ? 'usable-now' : 'usable-slow') : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div style={{ position: 'relative', display: 'inline-flex', flexShrink: 0 }}>
      <button
        type="button"
        className={classes}
        onClick={onClick}
        onDoubleClick={() => onZoom?.()}
        disabled={disabled || !onClick}
      >
        {card.imageUrl && !imgFailed && (
          <div
            style={{
              width: 'calc(100% + 16px)',
              margin: '-8px -8px 4px -8px',
              height: 54,
              overflow: 'hidden',
              borderTopLeftRadius: 7,
              borderTopRightRadius: 7,
              borderBottom: '1px solid rgba(255,255,255,0.1)',
              position: 'relative',
              background: '#09111a',
            }}
          >
            <img
              src={card.imageUrl}
              alt={card.name}
              loading="lazy"
              onError={() => setImgFailed(true)}
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                objectPosition: '50% 24%',
                display: 'block',
              }}
            />
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background:
                  'linear-gradient(180deg, rgba(8,14,22,0.12) 0%, rgba(12,22,36,0.58) 100%)',
                pointerEvents: 'none',
              }}
            />
          </div>
        )}

        <div className="power-card-header">
          <div className="power-cost-badge" title={`Cost: ${card.cost} Energy`}>
            {card.cost}
          </div>
          <div className="power-card-name">{card.name}</div>
          <span className={`speed-badge ${card.speed}`}>
            {usesSlowAsFast ? 'Fast*' : card.speed}
          </span>
        </div>

        <div className="power-elements-row">
          {card.elements.map((el, i) => (
            <ElementIcon key={`${el}_${i}`} element={el} size={13} />
          ))}
          {card.deck === 'major' && (
            <span
              style={{
                marginLeft: 'auto',
                fontSize: 9,
                fontWeight: 700,
                textTransform: 'uppercase',
                color: '#d8b4fe',
                letterSpacing: '0.06em',
              }}
            >
              Major
            </span>
          )}
        </div>

        <div className="power-target-line">{card.target.targetDescription}</div>

        <div className="power-desc">{card.description}</div>

        {card.threshold && (
          <div
            className="power-threshold"
            style={
              thresholdMet
                ? {
                    background: 'rgba(52, 211, 153, 0.16)',
                    borderColor: 'rgba(52, 211, 153, 0.5)',
                    color: '#6ee7b7',
                  }
                : undefined
            }
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 3, flexWrap: 'wrap', marginBottom: 2 }}>
              {(Object.entries(card.threshold.elements) as [ElementType, number][]).map(
                ([el, count]) => (
                  <ElementIcon key={el} element={el} size={11} count={count} />
                )
              )}
              {thresholdMet && <span style={{ fontWeight: 700, fontSize: 9.5 }}>ACTIVE</span>}
            </div>
            {card.threshold.description}
          </div>
        )}

        {actionLabel && (
          <div
            style={{
              marginTop: 'auto',
              paddingTop: 3,
              textAlign: 'center',
              fontSize: 10.5,
              fontWeight: 700,
              color: isRepeat
                ? '#c084fc'
                : canUseNow
                ? '#7dd3fc'
                : isResolved
                ? '#64748b'
                : '#e8c170',
            }}
          >
            {actionLabel}
          </div>
        )}
      </button>

      {onZoom && (
        <button
          type="button"
          title={`Inspect full card: ${card.name}`}
          onClick={(e) => {
            e.stopPropagation();
            onZoom();
          }}
          style={{
            position: 'absolute',
            top: 4,
            right: 4,
            width: 22,
            height: 22,
            borderRadius: 99,
            border: '1px solid rgba(255,255,255,0.28)',
            background: 'rgba(8, 15, 25, 0.78)',
            color: '#e2e8f0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            padding: 0,
            zIndex: 4,
          }}
        >
          <ZoomIn size={12} />
        </button>
      )}
    </div>
  );
};
