import React from 'react';
import { Info } from 'lucide-react';
import { getRacerCardUrl } from './assets';
import { getRacerDef } from './data';
import type { RacerId } from './types';

export interface RacerCardProps {
  racerId: RacerId;
  selected?: boolean;
  disabled?: boolean;
  compact?: boolean;
  badge?: string;
  ctaLabel?: string;
  hotkey?: string;
  isWeremouth?: boolean;
  onSelect?: () => void;
  onInspect: (racerId: RacerId) => void;
}

/**
 * Rock-steady upright Racer Card displaying the official CMYK / Angela Kirkwood
 * card scan from Workshop mod 3571528259. Zero nested interactive elements:
 * outer <div> wraps sibling primary-select, corner inspect (ⓘ), and footer CTA <button>s.
 */
export const RacerCard: React.FC<RacerCardProps> = ({
  racerId,
  selected = false,
  disabled = false,
  compact = false,
  badge,
  ctaLabel,
  hotkey,
  onSelect,
  onInspect,
}) => {
  const def = getRacerDef(racerId);

  return (
    <div
      className={`ma-racer-card${selected ? ' is-selected' : ''}${compact ? ' is-compact' : ''}${
        disabled ? ' is-disabled' : ''
      }`}
      style={{
        ['--rc-primary' as string]: def.primaryColor,
        ['--rc-accent' as string]: def.accentColor,
      }}
    >
      {/* Sibling primary action area */}
      <button
        type="button"
        className="ma-racer-card-body"
        disabled={disabled || !onSelect}
        onClick={onSelect}
        aria-label={`${def.name} — ${def.powerName}`}
      >
        <div className="ma-racer-card-img-wrap">
          <img
            src={getRacerCardUrl(racerId)}
            alt={`${def.name} — ${def.powerName}: ${def.fullText}`}
            loading="lazy"
            decoding="async"
            draggable={false}
          />
        </div>
      </button>

      {/* Top-left status/hotkey pill kept clear of corner ⓘ button */}
      {(badge || hotkey) && (
        <div className="ma-racer-top-pills">
          {hotkey && <kbd className="ma-card-kbd">{hotkey}</kbd>}
          {badge && <span className="ma-racer-badge-pill">{badge}</span>}
        </div>
      )}

      {/* Sibling corner inspect button (never nested inside another button!) */}
      <button
        type="button"
        className="ma-racer-inspect-btn"
        aria-label={`Inspect ${def.name}`}
        title={`Inspect ${def.name} rules`}
        onClick={() => onInspect(racerId)}
      >
        <Info size={13} />
      </button>

      {/* Optional sibling footer CTA */}
      {ctaLabel && onSelect && (
        <button
          type="button"
          className={`ma-btn ma-card-cta${selected ? ' is-gold' : ''}`}
          disabled={disabled}
          onClick={onSelect}
        >
          {ctaLabel}
        </button>
      )}
    </div>
  );
};
