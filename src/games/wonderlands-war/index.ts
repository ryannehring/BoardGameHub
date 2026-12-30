import React from 'react';
import { Crown } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const WonderlandApp = React.lazy(() =>
  import('./WonderlandApp').then((m) => ({ default: m.WonderlandApp }))
);

export const wonderlandModule: GameModule = {
  id: 'wonderlands-war',
  name: "Wonderland's War",
  shortBadge: 'WONDERLAND',
  category: 'Tea parties and battles',
  genreGroup: 'tactical',
  coverImage: '/assets/hub/cover-wonderlands-war.webp',
  architectureSummary: 'Five leaders, a tea table with new cups in every round, eight Wonderlandians, and five regions to fight for.',
  playersLabel: '2–5 players',
  description:
    'Walk around the Mad Hatter’s table and take cups that bring you supporters, helpers and chips for your bag. Then draw chips to win the regions, and stop before Madness costs you your army. After three rounds, the most points win.',
  features: ['Three tea parties, three wars', 'One more chip, or stop?', 'Five leaders with their own tricks', 'Online, on one device, or against the computer'],
  ctaLabel: "Play Wonderland's War",
  turnLabel: 'Round',
  playersSeparator: ' · ',
  maxPlayers: 5,
  titleColor: '#e4c27a',
  badgeBg: 'rgba(215, 177, 94, 0.18)',
  badgeColor: '#f3d48a',
  cardBorder: 'rgba(215, 177, 94, 0.45)',
  cardGradient: 'radial-gradient(circle at 85% 0%, rgba(142, 42, 54, 0.38) 0%, #14241c 58%)',
  ctaClass: 'btn-accent',
  icon: Crown,
  Component: WonderlandApp,
};
