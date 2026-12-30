import React from 'react';
import { Crown } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const LazyHansaApp = React.lazy(() =>
  import('./HansaApp').then((m) => ({ default: m.HansaApp }))
);

export const hansaTeutonicaModule: GameModule = {
  id: 'hansa-teutonica',
  name: 'Hansa Teutonica',
  shortBadge: 'Roads & Offices',
  category: 'Classic strategy',
  genreGroup: 'euro',
  coverImage: '/assets/hub/cover-hansa-teutonica.webp',
  architectureSummary:
    'The large and the small map of the Big Box, five skills and all its markers, and computer players for empty seats.',
  playersLabel: '3–5 players',
  description:
    'Fill the roads between the old trading cities with your cubes, and open offices there. If somebody pushes you off a road, you even gain from it. The most points win.',
  features: [
    '27 cities on 34 roads',
    'Five skills that make you stronger',
    'Every move told in plain words',
    'Online, on one device, or against the computer',
  ],
  ctaLabel: 'Play Hansa Teutonica',
  turnLabel: 'Round',
  playersSeparator: ', ',
  maxPlayers: 5,
  phoneOrientation: 'portrait',
  titleColor: '#f5d27a',
  badgeBg: 'rgba(180, 120, 28, 0.25)',
  badgeColor: '#fde68a',
  cardBorder: 'rgba(214, 164, 72, 0.45)',
  cardGradient: 'linear-gradient(155deg, rgba(48, 32, 16, 0.92), rgba(20, 14, 9, 0.96))',
  ctaClass: 'btn-primary',
  icon: Crown,
  Component: LazyHansaApp,
};
