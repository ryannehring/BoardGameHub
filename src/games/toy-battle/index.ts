import React from 'react';
import { Castle } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const ToyBattleApp = React.lazy(() =>
  import('./ToyBattleApp').then((m) => ({ default: m.ToyBattleApp }))
);

export const toyBattleModule: GameModule = {
  id: 'toy-battle',
  name: 'Toy Battle',
  shortBadge: 'TOY BATTLE',
  category: 'AREA CONTROL DUEL',
  genreGroup: 'tactical',
  coverImage: '/assets/hub/cover-toy-battle.webp',
  architectureSummary: 'Graph Supply-Line Engine + 8 Terrain Boards (32 WebP) + Tactical AI',
  playersLabel: '2 Players / vs AI',
  description:
    'Command a 24-tile army of living toys across connected supply lines! Deploy Skully, Cap’n, Jumbo, Hook, XB-42, Star, Roxy, and Kwak the Viking Ducky to surround Medal Regions or storm the enemy HQ.',
  features: [
    '8 Official Terrains',
    'Official Art & Special Bases',
    'LAN 2P / Local / AI',
  ],
  ctaLabel: 'Play Toy Battle',
  turnLabel: 'Turn',
  playersSeparator: ' vs ',
  maxPlayers: 2,
  phoneOrientation: 'portrait',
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
