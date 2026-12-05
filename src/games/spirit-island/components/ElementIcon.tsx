import React from 'react';
import { ElementType, TerrainType } from '../engine/types';

export const ELEMENT_META: Record<
  ElementType,
  { label: string; color: string; bg: string }
> = {
  sun: { label: 'Sun', color: '#facc15', bg: 'rgba(250, 204, 21, 0.18)' },
  moon: { label: 'Moon', color: '#cbd5e1', bg: 'rgba(203, 213, 225, 0.18)' },
  fire: { label: 'Fire', color: '#fb923c', bg: 'rgba(251, 146, 60, 0.2)' },
  air: { label: 'Air', color: '#c084fc', bg: 'rgba(192, 132, 252, 0.2)' },
  water: { label: 'Water', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.2)' },
  earth: { label: 'Earth', color: '#a8a29e', bg: 'rgba(168, 162, 158, 0.22)' },
  plant: { label: 'Plant', color: '#4ade80', bg: 'rgba(74, 222, 128, 0.2)' },
  animal: { label: 'Animal', color: '#f87171', bg: 'rgba(248, 113, 113, 0.2)' },
};

export const TERRAIN_META: Record<
  TerrainType,
  { label: string; fill: string; fillHover: string; stroke: string; badge: string }
> = {
  jungle: {
    label: 'Jungle',
    fill: '#1e5c3a',
    fillHover: '#267349',
    stroke: '#123b24',
    badge: '#22c55e',
  },
  mountain: {
    label: 'Mountain',
    fill: '#5b6370',
    fillHover: '#6e7786',
    stroke: '#333942',
    badge: '#94a3b8',
  },
  sands: {
    label: 'Sands',
    fill: '#b58d4b',
    fillHover: '#c99f58',
    stroke: '#6e5225',
    badge: '#eab308',
  },
  wetlands: {
    label: 'Wetlands',
    fill: '#226c78',
    fillHover: '#2b8290',
    stroke: '#13424a',
    badge: '#38bdf8',
  },
};

interface ElementIconProps {
  element: ElementType;
  size?: number;
  count?: number;
  showLabel?: boolean;
}

export const ElementIcon: React.FC<ElementIconProps> = ({
  element,
  size = 16,
  count,
  showLabel,
}) => {
  const meta = ELEMENT_META[element];

  const renderGlyph = () => {
    switch (element) {
      case 'sun':
        return (
          <g fill={meta.color} stroke={meta.color} strokeWidth="1.4">
            <circle cx="12" cy="12" r="4.5" />
            <line x1="12" y1="2" x2="12" y2="5" />
            <line x1="12" y1="19" x2="12" y2="22" />
            <line x1="2" y1="12" x2="5" y2="12" />
            <line x1="19" y1="12" x2="22" y2="12" />
            <line x1="4.9" y1="4.9" x2="7.1" y2="7.1" />
            <line x1="16.9" y1="16.9" x2="19.1" y2="19.1" />
            <line x1="19.1" y1="4.9" x2="16.9" y2="7.1" />
            <line x1="7.1" y1="16.9" x2="4.9" y2="19.1" />
          </g>
        );
      case 'moon':
        return (
          <path
            d="M17.5 14.8A7 7 0 0 1 9.2 6.5a7 7 0 1 0 8.3 8.3z"
            fill={meta.color}
          />
        );
      case 'fire':
        return (
          <path
            d="M12.5 2.5c.8 3.2-2.2 5.2-2.2 7.8 0 1.4 1 2.4 2.2 2.4 1.5 0 2.5-1.5 2.3-3.4 2.4 1.7 3.7 4.2 3.7 6.8a6.5 6.5 0 1 1-13 0c0-4 2.8-7.4 7-13.6z"
            fill={meta.color}
          />
        );
      case 'air':
        return (
          <g fill="none" stroke={meta.color} strokeWidth="2.1" strokeLinecap="round">
            <path d="M3 9h12a2.5 2.5 0 1 0-2.5-2.5" />
            <path d="M3 13.5h15a2.5 2.5 0 1 1-2.5 2.5" />
            <path d="M5 18h6" />
          </g>
        );
      case 'water':
        return (
          <path
            d="M12 2.8C12 2.8 5.5 10.2 5.5 15a6.5 6.5 0 1 0 13 0C18.5 10.2 12 2.8 12 2.8z"
            fill={meta.color}
          />
        );
      case 'earth':
        return (
          <path
            d="M3 18.5L9.5 6.5l4.2 6.2 2.6-3.7L21 18.5H3z"
            fill={meta.color}
          />
        );
      case 'plant':
        return (
          <path
            d="M19.5 4.5C12 4.5 6.5 8.5 5.5 16.5l-1.5 3 2.5.5 1.2-2.3c5.8-.3 11.3-4.6 11.8-13.2z"
            fill={meta.color}
          />
        );
      case 'animal':
        return (
          <g fill={meta.color}>
            <circle cx="7" cy="9" r="2.2" />
            <circle cx="12" cy="6.8" r="2.2" />
            <circle cx="17" cy="9" r="2.2" />
            <path d="M7.5 15.2c0-2.4 2-4.2 4.5-4.2s4.5 1.8 4.5 4.2c0 2-1.8 3.6-4.5 3.6s-4.5-1.6-4.5-3.6z" />
          </g>
        );
    }
  };

  return (
    <span
      title={meta.label}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 3,
        padding: count !== undefined || showLabel ? '2px 5px' : '2px',
        borderRadius: 5,
        background: meta.bg,
        border: `1px solid ${meta.color}44`,
        lineHeight: 1,
      }}
    >
      <svg width={size} height={size} viewBox="0 0 24 24">
        {renderGlyph()}
      </svg>
      {count !== undefined && (
        <span style={{ fontSize: 11, fontWeight: 700, color: meta.color }}>
          {count}
        </span>
      )}
      {showLabel && (
        <span style={{ fontSize: 10.5, fontWeight: 600, color: meta.color }}>
          {meta.label}
        </span>
      )}
    </span>
  );
};
