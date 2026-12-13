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
  category: 'ECONOMIC STRATEGY',
  genreGroup: 'euro',
  coverImage: '/assets/hub/cover-brass-birmingham.webp',
  architectureSummary:
    'Painted 19th-century West Midlands cartographic board, 45 industry tiles across 6 tracks, dynamic Coal/Iron/Beer markets, Canal & Rail eras, tactical AI, and LAN rooms.',
  playersLabel: '2–4 Players · AI & LAN',
  description:
    'Compete as Victorian entrepreneurs in the English West Midlands from 1770 to 1870: build cotton mills, coal mines, iron works, potteries, and breweries, link cities by canal and rail, and dominate dynamic markets.',
  features: [
    'Canal & Rail Eras (2–4P Scaled)',
    '45 Industry Tiles & 6 Tracks',
    'Dynamic Coal, Iron & Beer Markets',
    'Tactical AI & LAN Multiplayer',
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
