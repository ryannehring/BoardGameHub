import React from 'react';
import { Landmark } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const HegemonyApp = React.lazy(() =>
  import('./HegemonyApp').then((m) => ({
    default: m.HegemonyApp,
  }))
);

export const hegemonyModule: GameModule = {
  id: 'hegemony',
  name: 'Hegemony',
  shortBadge: 'Work & Politics',
  category: 'Economy and politics',
  genreGroup: 'euro',
  coverImage: '/assets/hub/cover-hegemony.webp',
  architectureSummary: 'Four classes with their own cards, seven laws to vote on, and 49 companies.',
  playersLabel: '2–4 players',
  description:
    'Lead the workers, the middle class, the capitalists or the State of one country. Send people to work, trade, and vote on laws that change wages, taxes and prices for everybody. After five rounds the most points win.',
  features: [
    'Four classes that play differently',
    'Seven laws the whole table votes on',
    '49 companies, strikes and unions',
    'Online, on one device, or against the computer',
  ],
  ctaLabel: 'Play Hegemony',
  turnLabel: 'Round',
  playersSeparator: ' vs ',
  maxPlayers: 4,
  titleColor: '#fde68a',
  badgeBg: 'rgba(56, 189, 248, 0.2)',
  badgeColor: '#7dd3fc',
  cardBorder: 'rgba(232, 193, 112, 0.55)',
  cardGradient:
    'radial-gradient(circle at 80% 12%, rgba(239, 68, 68, 0.22) 0%, rgba(15, 25, 42, 0.96) 65%)',
  ctaClass: 'btn-primary',
  icon: Landmark,
  Component: HegemonyApp,
};
