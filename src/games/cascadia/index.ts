import React from 'react';
import { Trees } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const CascadiaApp = React.lazy(() =>
  import('./CascadiaApp').then((m) => ({ default: m.CascadiaApp }))
);

export const cascadiaModule: GameModule = {
  id: 'cascadia',
  name: 'Cascadia',
  shortBadge: 'Tile & Wildlife',
  category: 'Spatial Puzzle & Pattern Building',
  genreGroup: 'euro',
  coverImage: '/assets/hub/cover-cascadia.webp',
  architectureSummary:
    '85 real transparent Workshop hex tiles, 5 3-hex starters, all 20 A–D + Family + Intermediate scoring cards, 1–4P AI & phone-friendly pinch/zoom map.',
  playersLabel: '1–4 Players',
  description:
    'Draft Pacific Northwest habitat tiles and wooden wildlife tokens across 20 turns to weave sprawling corridors and complete dynamic species scoring goals.',
  features: [
    'All 85 habitat tiles & 5 starters',
    '20 A–D + Family + Intermediate cards',
    'Nature Tokens & overpopulation rules',
    '1–4P Solo, AI, Local & LAN',
  ],
  ctaLabel: 'Play Cascadia',
  turnLabel: 'Turn',
  playersSeparator: 'vs',
  maxPlayers: 4,
  phoneOrientation: 'portrait',
  titleColor: '#86efac',
  badgeBg: 'rgba(22, 163, 74, 0.25)',
  badgeColor: '#bbf7d0',
  cardBorder: 'rgba(74, 222, 128, 0.45)',
  cardGradient: 'linear-gradient(155deg, rgba(16, 48, 36, 0.94), rgba(8, 22, 24, 0.96))',
  ctaClass: 'btn-success',
  icon: Trees,
  Component: CascadiaApp,
};
