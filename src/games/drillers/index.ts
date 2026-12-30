import React from 'react';
import { Pickaxe } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const DrillersApp = React.lazy(() =>
  import('./DrillersApp').then((m) => ({ default: m.DrillersApp }))
);

export const drillersModule: GameModule = {
  id: 'drillers',
  name: 'Drillers',
  shortBadge: 'Mining',
  category: 'Deck building',
  genreGroup: 'deckbuilder',
  coverImage: '/assets/hub/cover_drillers.webp',
  architectureSummary: 'A mine with six floors, four diggers and 26 kinds of cards, and computer players for empty seats.',
  playersLabel: '1–4 players',
  description:
    'Drive your digger down the mine, dig out tunnels and ore, and get back up before the tank is empty. On the Surface you sell the ore and buy better cards. The most points win.',
  features: [
    'Burn a card for fuel, or play it: you decide',
    'Six floors, and the best ore is at the bottom',
    'You always see which card comes next',
    'Online, on one device, or against the computer',
  ],
  ctaLabel: 'Play Drillers',
  turnLabel: 'Round',
  playersSeparator: ', ',
  maxPlayers: 4,
  titleColor: '#fbbf24',
  badgeBg: 'rgba(245, 158, 11, 0.18)',
  badgeColor: '#fde68a',
  cardBorder: 'rgba(245, 158, 11, 0.5)',
  cardGradient:
    'radial-gradient(circle at 80% 15%, rgba(245, 158, 11, 0.24) 0%, rgba(194, 65, 12, 0.14) 42%, #111827 76%)',
  ctaClass: 'btn-primary',
  icon: Pickaxe,
  Component: DrillersApp,
};
