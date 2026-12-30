import React from 'react';
import type { ActionType, AttributeId, FieldSymbol } from '../types';

export type SymbolName = AttributeId | ActionType | FieldSymbol | 'research' | 'impact' | 'disc' | 'promote' | 'anyTrack' | 'lowestTrack' | 'points' | 'you' | 'others';

const ART = '/assets/endeavor-deep-sea';
const token = (id: string) => ({ src: `${ART}/tokens/${id}.webp`, w: 180, h: 180 });
const journal = (id: string) => ({ src: `${ART}/journals/${id}.webp`, w: 380, h: 531 });
const board = { src: `${ART}/boards/player-rangers.webp`, w: 1400, h: 903 };

/** Where each printed symbol is: its middle, and half of its size, in pixels of that picture */
const PLACES: Record<SymbolName, { src: string; w: number; h: number; x: number; y: number; r: number }> = {
  reputation: { ...board, x: 204, y: 115, r: 42 },
  inspiration: { ...board, x: 204, y: 268, r: 42 },
  coordination: { ...board, x: 204, y: 422, r: 42 },
  ingenuity: { ...board, x: 204, y: 575, r: 42 },
  travel: { ...token('dive-travel'), x: 90, y: 127, r: 35 },
  sonar: { ...token('dive-sonar'), x: 90, y: 127, r: 32 },
  dive: { ...token('dive-dive'), x: 90, y: 127, r: 35 },
  conserve: { ...token('dive-conserve-disc'), x: 60, y: 125, r: 35 },
  journal: { ...token('dive-journal'), x: 90, y: 127, r: 35 },
  disc: { ...token('dive-disc'), x: 90, y: 127, r: 32 },
  impact: { ...token('dive-impact'), x: 90, y: 125, r: 33 },
  promote: { ...token('dive-promote'), x: 93, y: 127, r: 35 },
  anyTrack: { ...token('dive-any-attr'), x: 90, y: 124, r: 27 },
  lowestTrack: { ...token('dive-lowest-attr'), x: 90, y: 124, r: 27 },
  research: { ...token('dive-4res'), x: 39, y: 90, r: 26 },
  blue: { ...journal('journal-9'), x: 343, y: 150, r: 28 },
  yellow: { ...journal('journal-0'), x: 345, y: 252, r: 28 },
  brown: { ...journal('journal-3'), x: 343, y: 355, r: 28 },
  green: { ...journal('journal-3'), x: 343, y: 457, r: 28 },
  points: { ...journal('journal-9'), x: 240, y: 150, r: 33 },
  you: { ...journal('journal-3'), x: 55, y: 252, r: 21 },
  others: { ...journal('journal-3'), x: 55, y: 355, r: 21 },
};

/** A symbol as it is printed on the cards, cut out of their pictures. It is as large as the text around it. */
export const Symbol: React.FC<{ name: SymbolName; label?: string }> = ({ name, label }) => {
  const { src, w, h, x, y, r } = PLACES[name];
  const em = (pixels: number) => `${(pixels / (2 * r)).toFixed(3)}em`;
  return (
    <span
      className="eds-sym" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}
      style={{ backgroundImage: `url(${src})`, backgroundSize: `${em(w)} ${em(h)}`, backgroundPosition: `${em(r - x)} ${em(r - y)}` }}
    />
  );
};
