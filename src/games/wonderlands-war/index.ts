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
  category: 'TEA AND BATTLE',
  playersLabel: '2–5 Players / vs AI',
  description:
    'Walk the tea table, fill a bag, and fight for five regions. Three rounds of drafting and area control, on one machine or against AI.',
  features: ['2–5 hotseat', 'AI opponents', 'Ally set A'],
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
