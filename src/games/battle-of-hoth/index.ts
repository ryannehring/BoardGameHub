import React from 'react';
import { Snowflake } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const HothApp = React.lazy(() => import('./HothApp').then((m) => ({ default: m.HothApp })));

export const hothModule: GameModule = {
  id: 'battle-of-hoth',
  name: 'Star Wars: Battle of Hoth',
  shortBadge: 'HOTH',
  category: 'Battle with cards and dice',
  genreGroup: 'tactical',
  coverImage: '/assets/hub/cover_hoth.webp',
  architectureSummary: 'All 18 missions on a map of snow, three leaders and five support cards for each side, and a computer player.',
  playersLabel: '2 players · TV + phones',
  description:
    'The Rebellion and the Empire fight in the snow. Play a card to give your units their orders, move them, and roll the dice. Destroyed units and mission goals bring medals, and enough medals win.',
  features: [
    '18 missions, from a first skirmish to the big assault',
    'Snowspeeders, AT-ATs, and dice that fall one by one',
    'The map on the TV, your cards on your phone',
    'Online, on one device, or against the computer',
  ],
  ctaLabel: 'Play Battle of Hoth',
  turnLabel: 'Turn',
  playersSeparator: ' vs ',
  maxPlayers: 2,
  titleColor: '#7dd3fc',
  badgeBg: 'rgba(125, 211, 252, 0.18)',
  badgeColor: '#bae6fd',
  cardBorder: 'rgba(125, 211, 252, 0.5)',
  cardGradient: 'radial-gradient(circle at 80% 10%, rgba(56, 189, 248, 0.2) 0%, #101c2a 62%)',
  ctaClass: 'btn-primary',
  icon: Snowflake,
  Component: HothApp,
};
