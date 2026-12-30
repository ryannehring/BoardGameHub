import React from 'react';
import { Ship } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const PuertoRicoApp = React.lazy(() =>
  import('./PuertoRicoApp').then((m) => ({
    default: m.PuertoRicoApp,
  }))
);

export const puertoRicoModule: GameModule = {
  id: 'puerto-rico',
  name: 'Puerto Rico',
  shortBadge: 'Roles & Harvest',
  category: 'Classic strategy',
  genreGroup: 'euro',
  coverImage: '/assets/hub/cover-puerto-rico.webp',
  architectureSummary:
    'All 23 buildings and 7 roles, a harvest and ships that everybody can follow, and computer players for empty seats.',
  playersLabel: '2–5 players',
  description:
    'Pick a role, and everybody at the table gets to do it. Plant fields, bring in workers, harvest, sell or ship your barrels, and build up your city. The most points win.',
  features: [
    'All 23 buildings & 7 roles',
    'Special rules for two players',
    'Every step told in plain words',
    'Online, on one device, or against the computer',
  ],
  ctaLabel: 'Play Puerto Rico',
  turnLabel: 'Round',
  playersSeparator: ', ',
  maxPlayers: 5,
  titleColor: '#fde68a',
  badgeBg: 'rgba(212, 166, 74, 0.24)',
  badgeColor: '#fef08a',
  cardBorder: 'rgba(212, 166, 74, 0.58)',
  cardGradient:
    'radial-gradient(circle at 80% 12%, rgba(217, 119, 6, 0.26) 0%, rgba(14, 30, 44, 0.96) 65%)',
  ctaClass: 'btn-primary',
  icon: Ship,
  Component: PuertoRicoApp,
};
