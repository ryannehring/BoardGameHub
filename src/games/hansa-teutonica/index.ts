import React from 'react';
import { Crown } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const LazyHansaApp = React.lazy(() =>
  import('./HansaApp').then((m) => ({ default: m.HansaApp }))
);

export const hansaTeutonicaModule: GameModule = {
  id: 'hansa-teutonica',
  name: 'Hansa Teutonica: Big Box',
  shortBadge: 'HANSA',
  category: 'Interactive Route-Building Euro',
  genreGroup: 'euro',
  coverImage: '/assets/hub/cover-hansa-teutonica.webp',
  architectureSummary:
    'Illuminated Northern Germany parchment map + 3D wooden cubes & discs + Writing Desk upgrade engine + 15 Big Box Bonus Markers + 3–5P AI & LAN',
  playersLabel: '3–5 Players / vs AI / LAN',
  description:
    'Andreas Steding’s legendary interactive Eurogame of medieval Hanseatic trade networks! Place wooden cubes & merchant discs across 27 cities, bump opponents for free reinforcements, upgrade 5 Writing Desk tracks, race for the Arnheim–Stendal East–West Route, and spend 15 Big Box Bonus Markers.',
  features: [
    '27 Hanseatic Cities (3P & 4–5P Maps)',
    '5 Writing Desk Upgrade Tracks',
    '15 Big Box Bonus Markers',
    'Coellen 7/8/9/11 & East–West Bonus',
  ],
  ctaLabel: 'Play Hansa Teutonica',
  turnLabel: 'Turn',
  playersSeparator: ' vs ',
  maxPlayers: 5,
  titleColor: '#f5d27a',
  badgeBg: 'rgba(180, 120, 28, 0.25)',
  badgeColor: '#fde68a',
  cardBorder: 'rgba(214, 164, 72, 0.45)',
  cardGradient: 'linear-gradient(155deg, rgba(48, 32, 16, 0.92), rgba(20, 14, 9, 0.96))',
  ctaClass: 'btn-primary',
  icon: Crown,
  Component: LazyHansaApp,
};
