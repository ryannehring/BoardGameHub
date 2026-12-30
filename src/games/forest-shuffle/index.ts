import React from 'react';
import { TreePine } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const ForestShuffleApp = React.lazy(() =>
  import('./ForestShuffleApp').then((m) => ({ default: m.ForestShuffleApp }))
);

export const forestShuffleModule: GameModule = {
  id: 'forest-shuffle',
  name: 'Forest Shuffle',
  shortBadge: 'Trees & Animals',
  category: 'Card game',
  genreGroup: 'deckbuilder',
  coverImage: '/assets/hub/cover-forest-shuffle.webp',
  architectureSummary: 'All 158 cards of the forest, 72 more from the Alps and the woodland edge, and six different caves.',
  playersLabel: '2–5 players',
  description:
    'Plant trees, and make them a home for deer, owls, butterflies and mushrooms. You pay for every card with others from your hand. When the third winter card comes up, the forest with the most points wins.',
  features: [
    'Every card explained in plain words',
    'See what a card brings before you play it',
    'More animals from the Alps and the woodland edge',
    'Online, on one device, or against the computer',
  ],
  ctaLabel: 'Play Forest Shuffle',
  turnLabel: 'Turn',
  playersSeparator: 'vs',
  maxPlayers: 5,
  phoneOrientation: 'portrait',
  titleColor: '#86efac',
  badgeBg: 'rgba(21, 128, 61, 0.28)',
  badgeColor: '#bbf7d0',
  cardBorder: 'rgba(74, 222, 128, 0.45)',
  cardGradient: 'linear-gradient(155deg, rgba(16, 44, 24, 0.94), rgba(8, 22, 14, 0.96))',
  ctaClass: 'btn-success',
  icon: TreePine,
  Component: ForestShuffleApp,
};
