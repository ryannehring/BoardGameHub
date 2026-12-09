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
  genreGroup: 'tactical',
  coverImage: '/assets/hub/cover-wonderlands-war.webp',
  architectureSummary: 'Bag-Building Area Control Engine + 2–5P LAN & Hotseat + Tactical AI',
  playersLabel: '2–5 Players · LAN / Local / AI',
  description:
    'Walk the Mad Tea Party table, build your war bag with illustrated chips & Wonderlandians, and wage battle across five regions in 2–5P LAN, hotseat, or vs AI.',
  features: ['2–5P LAN & hotseat', 'Official TTS artwork', 'Expandable cards & boards', 'Tactical AI'],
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
