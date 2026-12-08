import React from 'react';
import './cardHandFan.css';

export interface FanStyleOptions {
  /** 0-based index of this card in the hand. */
  index: number;
  /** Total number of cards in the hand. */
  count: number;
  /** Maximum angle per step from center in degrees (default 3.4). */
  maxStepDeg?: number;
  /** Maximum total half-fan spread in degrees so large hands don't over-tilt (default 10). */
  maxHalfSpreadDeg?: number;
  /** Parabolic drop factor multiplied by offset² in px (default 2.0). */
  arcDepth?: number;
  /** Maximum parabolic vertical drop in px (default 18). */
  maxDropPx?: number;
  /** Optional explicit overlap override in px (negative overlaps, positive spaces). */
  overlapPx?: number;
  /** When true, returns zero tilt/drop/overlap for flat layouts. */
  flat?: boolean;
}

export interface FanCardCssVars extends React.CSSProperties {
  '--hf-angle': string;
  '--hf-drop': string;
  '--hf-z': number;
  '--hf-overlap': string;
}

/**
 * Computes sensible negative horizontal overlap (per side) based on hand size
 * so small hands breathe cleanly and large hands stay compact on one row.
 */
export function defaultFanOverlapPx(count: number): number {
  if (count <= 3) return 4;
  if (count <= 5) return -6;
  if (count <= 7) return -11;
  if (count <= 9) return -16;
  return -22;
}

/**
 * Pure helper computing symmetrical fan rotation, parabolic arc drop, z-order,
 * and horizontal overlap as CSS custom properties for `.hub-hand-slot`.
 */
export function computeFanCardVars({
  index,
  count,
  maxStepDeg = 3.4,
  maxHalfSpreadDeg = 10,
  arcDepth = 2.0,
  maxDropPx = 18,
  overlapPx,
  flat = false,
}: FanStyleOptions): FanCardCssVars {
  if (flat || count <= 1) {
    return {
      '--hf-angle': '0deg',
      '--hf-drop': '0px',
      '--hf-z': index + 1,
      '--hf-overlap': `${overlapPx ?? (flat ? 0 : 4)}px`,
    };
  }
  const mid = (count - 1) / 2;
  const offset = index - mid;
  const maxOffset = Math.max(mid, 1);
  const stepDeg = Math.min(maxStepDeg, maxHalfSpreadDeg / maxOffset);
  const angle = Number((offset * stepDeg).toFixed(2));
  const drop = Number(Math.min(maxDropPx, offset * offset * arcDepth).toFixed(2));
  const overlap = overlapPx ?? defaultFanOverlapPx(count);
  return {
    '--hf-angle': `${angle}deg`,
    '--hf-drop': `${drop}px`,
    '--hf-z': index + 1,
    '--hf-overlap': `${overlap}px`,
  };
}

export interface CardHandSlotProps {
  index: number;
  count: number;
  selected?: boolean;
  playable?: boolean;
  dim?: boolean;
  flat?: boolean;
  maxStepDeg?: number;
  maxHalfSpreadDeg?: number;
  arcDepth?: number;
  maxDropPx?: number;
  overlapPx?: number;
  className?: string;
  cardClassName?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}

/**
 * Individual card slot inside a `.hub-hand-fan`.
 * Keeps the outer slot stationary (preventing hover jitter) and transforms the
 * inner `.hub-hand-card` wrapper cleanly on hover or keyboard `:focus-visible`.
 */
export const CardHandSlot: React.FC<CardHandSlotProps> = ({
  index,
  count,
  selected = false,
  playable = false,
  dim = false,
  flat = false,
  maxStepDeg,
  maxHalfSpreadDeg,
  arcDepth,
  maxDropPx,
  overlapPx,
  className,
  cardClassName,
  style,
  children,
}) => {
  const vars = computeFanCardVars({
    index,
    count,
    maxStepDeg,
    maxHalfSpreadDeg,
    arcDepth,
    maxDropPx,
    overlapPx,
    flat,
  });

  return (
    <div
      className={className ? `hub-hand-slot ${className}` : 'hub-hand-slot'}
      style={{ ...vars, ...style }}
      data-selected={selected ? 'true' : undefined}
      data-playable={playable ? 'true' : undefined}
      data-dim={dim ? 'true' : undefined}
    >
      <div className={cardClassName ? `hub-hand-card ${cardClassName}` : 'hub-hand-card'}>
        {children}
      </div>
    </div>
  );
};

export interface CardHandFanProps<T> {
  items: readonly T[];
  getKey: (item: T, index: number) => React.Key;
  renderItem: (item: T, index: number) => React.ReactNode;
  isSelected?: (item: T, index: number) => boolean;
  isPlayable?: (item: T, index: number) => boolean;
  isDim?: (item: T, index: number) => boolean;
  getSlotClassName?: (item: T, index: number) => string | undefined;
  getCardClassName?: (item: T, index: number) => string | undefined;
  getSlotStyle?: (item: T, index: number) => React.CSSProperties | undefined;
  empty?: React.ReactNode;
  flat?: boolean;
  maxStepDeg?: number;
  maxHalfSpreadDeg?: number;
  arcDepth?: number;
  maxDropPx?: number;
  overlapPx?: number;
  mobileLayout?: 'wrap' | 'scroll';
  className?: string;
  style?: React.CSSProperties;
  ariaLabel?: string;
  testId?: string;
}

/**
 * Shared Board Game Hub fanned card hand component.
 * Provides consistent Steam-style fan arc, spring hover/focus-visible lift,
 * zero mouse-click focus stickiness, and automatic mobile flattening.
 */
export function CardHandFan<T>({
  items,
  getKey,
  renderItem,
  isSelected,
  isPlayable,
  isDim,
  getSlotClassName,
  getCardClassName,
  getSlotStyle,
  empty,
  flat = false,
  maxStepDeg,
  maxHalfSpreadDeg,
  arcDepth,
  maxDropPx,
  overlapPx,
  mobileLayout = 'wrap',
  className,
  style,
  ariaLabel,
  testId,
}: CardHandFanProps<T>) {
  const rootClass = [
    'hub-hand-fan',
    flat ? 'is-flat' : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={rootClass}
      style={style}
      data-mobile={mobileLayout}
      aria-label={ariaLabel}
      data-testid={testId}
    >
      {items.length === 0
        ? empty ?? null
        : items.map((item, index) => (
            <CardHandSlot
              key={getKey(item, index)}
              index={index}
              count={items.length}
              selected={isSelected?.(item, index)}
              playable={isPlayable?.(item, index)}
              dim={isDim?.(item, index)}
              flat={flat}
              maxStepDeg={maxStepDeg}
              maxHalfSpreadDeg={maxHalfSpreadDeg}
              arcDepth={arcDepth}
              maxDropPx={maxDropPx}
              overlapPx={overlapPx}
              className={getSlotClassName?.(item, index)}
              cardClassName={getCardClassName?.(item, index)}
              style={getSlotStyle?.(item, index)}
            >
              {renderItem(item, index)}
            </CardHandSlot>
          ))}
    </div>
  );
}
