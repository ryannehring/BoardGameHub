import React from 'react';
import { Snowflake } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const HothApp = React.lazy(() => import('./HothApp').then((m) => ({ default: m.HothApp })));

export const hothModule: GameModule = {
  id: 'battle-of-hoth',
  name: 'Star Wars: Battle of Hoth',
  shortBadge: 'HOTH',
  category: 'COMMAND-CARD BATTLE',
  genreGroup: 'tactical',
  coverImage: '/assets/hub/cover_hoth.webp',
  architectureSummary: '18-Scenario Hex Wargame + Custom SVG Meeples + 83 Official WebP Assets + Combat Dice',
  playersLabel: '2 Players / vs AI · TV + Phones or Own Screens',
  description:
    'Fight across the snow with orders, hex movement, and typed attack dice. Eighteen missions use the setups from the local workshop table. Each side brings a leader and five one-shot campaign cards.',
  features: ['18 Workshop Missions', 'Leaders + Campaign Cards', 'LAN 2P / Local / AI', 'TV Battlefield + Phone Hands'],
  ctaLabel: 'Play Battle of Hoth',
  turnLabel: 'Turn',
  playersSeparator: ' vs ',
  maxPlayers: 2,
  phoneOrientation: 'landscape',
  titleColor: '#7dd3fc',
  badgeBg: 'rgba(125, 211, 252, 0.18)',
  badgeColor: '#bae6fd',
  cardBorder: 'rgba(125, 211, 252, 0.5)',
  cardGradient: 'radial-gradient(circle at 80% 10%, rgba(56, 189, 248, 0.2) 0%, #101c2a 62%)',
  ctaClass: 'btn-primary',
  icon: Snowflake,
  Component: HothApp,
};
