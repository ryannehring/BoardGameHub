import React from 'react';
import { Factory } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const BrassApp = React.lazy(() =>
  import('./BrassApp').then((m) => ({ default: m.BrassApp }))
);

export const brassBirminghamModule: GameModule = {
  id: 'brass-birmingham',
  name: 'Brass: Birmingham',
  shortBadge: 'INDUSTRIAL',
  category: 'Economic strategy',
  genreGroup: 'euro',
  coverImage: '/assets/hub/cover-brass-birmingham.webp',
  architectureSummary:
    'Painted 19th-century West Midlands map, 45 industry tiles across 6 tracks, dynamic coal, iron, and beer markets, and canal and rail eras.',
  playersLabel: '2–4 players',
  description:
    'Compete as Victorian factory owners in the English West Midlands: build cotton mills, coal mines, iron works, potteries, and breweries, link towns by canal and railway, and sell your goods for the most points.',
  features: [
    'Canal and railway eras',
    '45 industry tiles across 6 tracks',
    'Dynamic coal, iron, and beer markets',
    'Online, on one device, or against the computer',
  ],
  ctaLabel: 'Play Brass: Birmingham',
  turnLabel: 'Round',
  playersSeparator: ' · ',
  maxPlayers: 4,
  titleColor: '#f2c86b',
  badgeBg: 'rgba(216, 155, 50, 0.22)',
  badgeColor: '#fde6a6',
  cardBorder: 'rgba(216, 155, 50, 0.56)',
  cardGradient:
    'radial-gradient(circle at 82% 0%, rgba(168, 92, 32, 0.45) 0%, #17120e 68%)',
  ctaClass: 'btn-primary',
  icon: Factory,
  Component: BrassApp,
};
