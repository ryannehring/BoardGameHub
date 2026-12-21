import React from 'react';
import { Castle } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const EverdellApp = React.lazy(() =>
  import('./EverdellApp').then((m) => ({ default: m.EverdellApp }))
);

export const everdellModule: GameModule = {
  id: 'everdell',
  name: 'Everdell',
  shortBadge: 'Tableau & Workers',
  category: 'Worker Placement & City Builder',
  genreGroup: 'euro',
  coverImage: '/assets/hub/cover-everdell.webp',
  architectureSummary:
    'Official Workshop base board, 128 cards (48 unique), 11 Forest Locations, 4 Basic & 16 Special Events, real 2D resource tokens, 2–4P AI & phone tabs.',
  playersLabel: '2–4 Players',
  description:
    'Send critter workers along the valley for twigs, resin, pebbles, and berries, build a 15-card city with Occupied-Token free Critters, and prepare through all four seasons.',
  features: [
    '128 real cards & Occupied-Token pairs',
    '11 Forest Locations & 20 Events',
    'Independent seasons & Autumn Journey',
    '2–4P AI, Local, LAN & phone layout',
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
