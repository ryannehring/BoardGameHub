import React from 'react';
import { TreePine } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const ForestShuffleApp = React.lazy(() =>
  import('./ForestShuffleApp').then((m) => ({ default: m.ForestShuffleApp }))
);

export const forestShuffleModule: GameModule = {
  id: 'forest-shuffle',
  name: 'Forest Shuffle',
  shortBadge: 'Card Engine',
  category: 'Tableau Builder & Set Collection',
  genreGroup: 'deckbuilder',
  coverImage: '/assets/hub/cover-forest-shuffle.webp',
  architectureSummary:
    '158 real Base cards + Alpine (36) + Woodland Edge (36) + Collector’s Caves from Workshop mod 3527256518, exact Lua-ported scoring, 2–5P AI & mobile tabs.',
  playersLabel: '2–5 Players',
  description:
    'Plant trees and tuck split wildlife cards around them by paying with cards from your hand. Trigger golden Color Bonuses before the third Winter card arrives!',
  features: [
    'Base + Alpine + Woodland Edge + Caves',
    'Official Clearing board & 3-Winter end',
    'Exact Lua-ported species scoring',
    '2–5P AI, Local, LAN & phone layout',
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
