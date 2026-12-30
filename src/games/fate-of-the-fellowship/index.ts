import React from 'react';
import { Flame } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const FateApp = React.lazy(() =>
  import('./FateApp').then((m) => ({ default: m.FateApp }))
);

export const fateOfTheFellowshipModule: GameModule = {
  id: 'fate-of-the-fellowship',
  name: 'Lord of the Rings: Fate of the Fellowship',
  shortBadge: 'All for one',
  category: 'Cooperative adventure',
  genreGroup: 'coop',
  coverImage: '/assets/hub/cover-fate-of-the-fellowship.webp',
  architectureSummary:
    'A painted map of Middle-earth with 24 places, 13 heroes, 9 quests, 42 cards and 16 Shadow cards.',
  playersLabel: '1–4 players',
  description:
    'Lead the heroes of Middle-earth and win or lose together. Finish the quests, hold the Havens against the marching enemies, and bring Frodo and Sam to Mount Doom before all Hope is gone.',
  features: [
    'Everybody leads two heroes',
    'Plan every turn together, with open cards',
    'A new set of quests in every game',
    'Online, on one device, or against the computer',
  ],
  ctaLabel: 'Play Fate of the Fellowship',
  turnLabel: 'Round',
  playersSeparator: ' · ',
  maxPlayers: 4,
  titleColor: '#f5c76b',
  badgeBg: 'rgba(217, 119, 6, 0.24)',
  badgeColor: '#fde68a',
  cardBorder: 'rgba(217, 155, 56, 0.56)',
  cardGradient:
    'radial-gradient(circle at 80% 0%, rgba(185, 62, 28, 0.42) 0%, #14110e 68%)',
  ctaClass: 'btn-primary',
  icon: Flame,
  Component: FateApp,
};
