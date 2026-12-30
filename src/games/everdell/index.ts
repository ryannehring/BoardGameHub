import React from 'react';
import { Castle } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const EverdellApp = React.lazy(() =>
  import('./EverdellApp').then((m) => ({ default: m.EverdellApp }))
);

export const everdellModule: GameModule = {
  id: 'everdell',
  name: 'Everdell',
  shortBadge: 'Workers & Cards',
  category: 'Worker placement',
  genreGroup: 'euro',
  coverImage: '/assets/hub/cover-everdell.webp',
  architectureSummary: 'The printed board, all 128 cards, 11 forest places, and 20 events.',
  playersLabel: '2–4 players',
  description:
    'Send your animals out for twigs, resin, pebbles and berries, build a small city of up to 15 cards, and end the year with more points than your friends.',
  features: [
    'All 128 cards and 20 events',
    'Different forest places every time',
    'Buildings let animals in for free',
    'Online, on one device, or against the computer',
  ],
  ctaLabel: 'Play Everdell',
  turnLabel: 'Turn',
  playersSeparator: 'vs',
  maxPlayers: 4,
  phoneOrientation: 'portrait',
  titleColor: '#fde68a',
  badgeBg: 'rgba(217, 119, 6, 0.25)',
  badgeColor: '#fef08a',
  cardBorder: 'rgba(232, 193, 112, 0.45)',
  cardGradient: 'linear-gradient(155deg, rgba(46, 36, 18, 0.94), rgba(16, 22, 14, 0.96))',
  ctaClass: 'btn-primary',
  icon: Castle,
  Component: EverdellApp,
};
