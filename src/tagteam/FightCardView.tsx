import React from 'react';
import { Flame, Heart, Shield, Skull, Sparkles, Swords, Zap } from 'lucide-react';
import { FIGHTERS } from './fighters';
import { FightCardDef } from './types';

interface FightCardViewProps {
  card: FightCardDef;
  selected?: boolean;
  compact?: boolean;
  badgeText?: string;
  onClick?: () => void;
}

export const FightCardView: React.FC<FightCardViewProps> = ({
  card,
  selected,
  compact,
  badgeText,
  onClick,
}) => {
  const fighter = FIGHTERS[card.fighterId];

  const renderTagIcon = (tag: FightCardDef['tags'][number]) => {
    switch (tag) {
      case 'attack':
        return <Swords size={11} color="#f87171" />;
      case 'block':
        return <Shield size={11} color="#38bdf8" />;
      case 'direct':
        return <Flame size={11} color="#fb923c" />;
      case 'heal':
        return <Heart size={11} color="#4ade80" />;
      case 'power':
        return <Zap size={11} color="#c084fc" />;
      case 'counter':
        return <Sparkles size={11} color="#facc15" />;
      case 'poison':
        return <Skull size={11} color="#a855f7" />;
    }
  };

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      style={{
        textAlign: 'left',
        width: compact ? 156 : 210,
        minWidth: compact ? 156 : 196,
        padding: compact ? '7px 8px' : '10px 11px',
        borderRadius: 11,
        background: selected
          ? `linear-gradient(180deg, ${fighter.color}38 0%, #142233 100%)`
          : 'linear-gradient(180deg, #1b2d42 0%, #111e2d 100%)',
        border: `2px solid ${
          selected ? '#fde047' : `${fighter.color}77`
        }`,
        boxShadow: selected
          ? '0 0 18px rgba(250, 204, 21, 0.35)'
          : '0 6px 16px rgba(0,0,0,0.35)',
        display: 'flex',
        flexDirection: 'column',
        gap: compact ? 4 : 6,
        cursor: onClick ? 'pointer' : 'default',
        opacity: 1,
        transition: 'transform 0.14s, border-color 0.14s',
      }}
    >
      {/* Fighter Header Strip */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 6,
        }}
      >
        <span
          style={{
            fontSize: compact ? 10 : 11,
            fontWeight: 800,
            textTransform: 'uppercase',
            letterSpacing: '0.06em',
            color: fighter.color,
          }}
        >
          {fighter.name}
        </span>
        {badgeText ? (
          <span
            style={{
              fontSize: 9.5,
              padding: '1px 5px',
              borderRadius: 4,
              background: 'rgba(255,255,255,0.1)',
              color: 'var(--gold-bright)',
              fontWeight: 700,
            }}
          >
            {badgeText}
          </span>
        ) : card.isStarting ? (
          <span
            style={{
              fontSize: 9,
              padding: '1px 5px',
              borderRadius: 4,
              background: 'rgba(148, 179, 209, 0.18)',
              color: 'var(--text-secondary)',
              fontWeight: 700,
            }}
          >
            START
          </span>
        ) : null}
      </div>

      {/* Card Title */}
      <div
        className="font-display"
        style={{
          fontSize: compact ? 12 : 14,
          fontWeight: 700,
          color: '#f8fafc',
          lineHeight: 1.2,
        }}
      >
        {card.name}
      </div>

      {/* Instant Bonus Banner */}
      {card.instantBonus && (
        <div
          style={{
            padding: '3px 6px',
            borderRadius: 5,
            background: 'rgba(250, 204, 21, 0.18)',
            border: '1px solid rgba(250, 204, 21, 0.45)',
            fontSize: 10,
            fontWeight: 700,
            color: '#fde047',
            display: 'flex',
            alignItems: 'center',
            gap: 4,
          }}
        >
          <Sparkles size={11} />
          <span>{card.instantBonus.label}</span>
        </div>
      )}

      {/* Tag Chips */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
        {card.tags.map((t) => (
          <span
            key={t}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 3,
              fontSize: 9.5,
              fontWeight: 700,
              textTransform: 'uppercase',
              padding: '2px 5px',
              borderRadius: 4,
              background: 'rgba(8, 15, 24, 0.55)',
              color: 'var(--text-secondary)',
            }}
          >
            {renderTagIcon(t)}
            {t}
          </span>
        ))}
      </div>

      {/* Rules Text */}
      <div
        style={{
          fontSize: compact ? 10.5 : 11.5,
          lineHeight: 1.38,
          color: 'var(--text-secondary)',
          flex: 1,
        }}
      >
        {card.description}
      </div>
    </button>
  );
};
