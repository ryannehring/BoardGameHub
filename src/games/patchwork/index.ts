import React from 'react';
import { Scissors } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const PatchworkApp = React.lazy(() =>
  import('./PatchworkApp').then((m) => ({ default: m.PatchworkApp }))
);

export const patchworkModule: GameModule = {
  id: 'patchwork',
  name: 'Patchwork',
  shortBadge: 'Sewing & Buttons',
  category: 'Puzzle for two',
  genreGroup: 'euro',
  coverImage: '/assets/hub/cover-patchwork.webp',
  architectureSummary: 'All 33 patches, the printed time track, and the Automa with its 24 cards.',
  playersLabel: '2 players',
  description:
    'Buy patches with buttons and sew them on your cloth, so that as few squares as possible stay empty. Whoever is behind on the track plays. At the end, every button is a point, and every empty square costs 2.',
  features: [
    'All 33 patches: turn them, flip them, try them out',
    'Free patches and a race for 7 by 7',
    'An opponent with rules of its own, for one player',
    'Online, on one device, or against the computer',
  ],
  ctaLabel: 'Play Patchwork',
  turnLabel: 'Turn',
  playersSeparator: ' vs ',
  maxPlayers: 2,
  titleColor: '#f5c26b',
  badgeBg: 'rgba(217, 119, 54, 0.24)',
  badgeColor: '#fde68a',
  cardBorder: 'rgba(217, 119, 54, 0.56)',
  cardGradient:
    'radial-gradient(circle at 82% 8%, rgba(180, 96, 36, 0.36) 0%, #1a120c 66%)',
  ctaClass: 'btn-primary',
  icon: Scissors,
  Component: PatchworkApp,
};
