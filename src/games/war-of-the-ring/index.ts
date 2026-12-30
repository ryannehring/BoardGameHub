import React from 'react';
import { Crown } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const WarOfTheRingApp = React.lazy(() => import('./WarOfTheRingApp').then((m) => ({ default: m.WarOfTheRingApp })));

export const warOfTheRingModule: GameModule = {
  id: 'war-of-the-ring',
  name: 'War of the Ring',
  shortBadge: 'Ring & Armies',
  category: 'War and a secret journey',
  genreGroup: 'tactical',
  coverImage: '/assets/wotr/cover.webp',
  architectureSummary: 'The whole map of Middle-earth, all 96 cards of the second edition, companions and minions, and a computer player for both sides.',
  playersLabel: '2 players',
  description:
    'One of you carries the Ring to Mount Doom in secret, the other one hunts it with the armies of the Shadow. Roll your dice, and use each one to march, recruit, play a card or move the Fellowship. The Ring in the fire wins, or enough conquered cities, or a Ring-bearer who gives in.',
  features: [
    'Two sides that play completely differently',
    'A hunt for the Ring, die by die',
    'Armies, sieges, and heroes on a painted map',
    'Online, on one device, or against the computer',
  ],
  ctaLabel: 'Play War of the Ring',
  turnLabel: 'Round',
  playersSeparator: ' vs ',
  maxPlayers: 2,
  titleColor: '#fde68a',
  badgeBg: 'rgba(217, 119, 6, 0.24)',
  badgeColor: '#fcd34d',
  cardBorder: 'rgba(245, 158, 11, 0.48)',
  cardGradient: 'linear-gradient(145deg, rgba(30, 24, 16, 0.96) 0%, rgba(17, 24, 39, 0.96) 100%)',
  ctaClass: 'btn-primary',
  icon: Crown,
  Component: WarOfTheRingApp,
};
