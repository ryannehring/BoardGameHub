import type { CSSProperties } from 'react';
import './elementTokens.css';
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

// Faces of the Workshop element tokens, in their printed order.
const tokenOrder: ElementType[] = ['sun', 'moon', 'fire', 'air', 'water', 'earth', 'plant', 'animal'];

export function ElementIcon({ element, size = 16, count, showLabel }: ElementIconProps) {
  const label = ELEMENT_META[element].label;
  const name = count === undefined ? label : `${count} ${label}`;
  const tokenStyle = {
    '--si-element-size': `${size}px`,
    '--si-element-face': `${tokenOrder.indexOf(element) * 100 / (tokenOrder.length - 1)}%`,
  } as CSSProperties;
  return (
    <span role="img" aria-label={name} title={name} className="si-element" style={tokenStyle}>
      <span className="si-element__token" aria-hidden="true" />
      {count !== undefined && <b aria-hidden="true">{count}</b>}
      {showLabel && <span aria-hidden="true">{label}</span>}
    </span>
  );
}
