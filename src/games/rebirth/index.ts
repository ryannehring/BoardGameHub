import React from 'react';
import { Sprout } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const RebirthApp = React.lazy(() =>
  import('./RebirthApp').then((m) => ({ default: m.RebirthApp }))
);

export const rebirthModule: GameModule = {
  id: 'rebirth',
  name: 'Rebirth',
  shortBadge: 'Farms & Castles',
  category: 'Tile laying',
  genreGroup: 'euro',
  coverImage: '/assets/hub/cover-rebirth.webp',
  architectureSummary: 'Both sides of the printed map, the tiles of four clans, and every mission card.',
  playersLabel: '2–4 players · TV + phones',
  description:
    'Bring Scotland or Ireland back to life, one tile at a time. Connect your Food and Energy tiles, win the settlements, hold castles, and do what your secret missions ask for. The most points win.',
  features: [
    'Two maps: Scotland and Ireland',
    'See what a space brings before you decide',
    'Secret missions stay on your own phone',
    'Online, on one device, or against the computer',
  ],
  ctaLabel: 'Play Rebirth',
  turnLabel: 'Turn',
  playersSeparator: ' · ',
  maxPlayers: 4,
  titleColor: '#86d98a',
  badgeBg: 'rgba(118, 200, 122, 0.18)',
  badgeColor: '#baf5be',
  cardBorder: 'rgba(118, 200, 122, 0.45)',
  cardGradient: 'radial-gradient(circle at 85% 0%, rgba(57, 176, 222, 0.34) 0%, #11271c 60%)',
  ctaClass: 'btn-accent',
  icon: Sprout,
  Component: RebirthApp,
};
