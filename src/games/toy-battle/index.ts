import React from 'react';
import { Castle } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const ToyBattleApp = React.lazy(() =>
  import('./ToyBattleApp').then((m) => ({ default: m.ToyBattleApp }))
);

export const toyBattleModule: GameModule = {
  id: 'toy-battle',
  name: 'Toy Battle',
  shortBadge: 'Toys & Medals',
  category: 'Area control duel',
  genreGroup: 'tactical',
  coverImage: '/assets/hub/cover-toy-battle.webp',
  architectureSummary: 'All 9 boards, the 24 troops of each army, and a computer player for an empty seat.',
  playersLabel: '2 players · TV + phones',
  description:
    'Two armies of toys fight over a small board. Place your troops in an unbroken line, use their tricks, and walk into the enemy headquarters, or win more medals.',
  features: [
    '9 boards, each with a twist',
    '8 kinds of troops, and their tricks',
    'See what a move does before you decide',
    'Online, on one device, or against the computer',
  ],
  ctaLabel: 'Play Toy Battle',
  turnLabel: 'Round',
  playersSeparator: ' vs ',
  maxPlayers: 2,
  titleColor: '#4ade80',
  badgeBg: 'rgba(74, 222, 128, 0.2)',
  badgeColor: '#86efac',
  cardBorder: 'rgba(74, 222, 128, 0.5)',
  cardGradient:
    'radial-gradient(circle at 80% 10%, rgba(34, 197, 94, 0.18) 0%, #101c2a 60%)',
  ctaClass: 'btn-success',
  icon: Castle,
  Component: ToyBattleApp,
};
