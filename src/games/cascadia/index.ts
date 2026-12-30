import React from 'react';
import { Trees } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const CascadiaApp = React.lazy(() =>
  import('./CascadiaApp').then((m) => ({ default: m.CascadiaApp }))
);

export const cascadiaModule: GameModule = {
  id: 'cascadia',
  name: 'Cascadia',
  shortBadge: 'Tiles & Animals',
  category: 'Tile laying puzzle',
  genreGroup: 'euro',
  coverImage: '/assets/hub/cover-cascadia.webp',
  architectureSummary: 'All 85 tiles, 5 starting lands and every goal card, and computer players for empty seats.',
  playersLabel: '1–4 players',
  description:
    'Take a tile and an animal, 20 times. Build a land of forests and rivers in which bears find a partner, hawks have the sky for themselves and salmon swim in a row. The most points win.',
  features: [
    'Every goal told in plain words',
    'An easy family game, or surprise goals',
    'See what a place brings before you decide',
    'Online, on one device, or against the computer',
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
