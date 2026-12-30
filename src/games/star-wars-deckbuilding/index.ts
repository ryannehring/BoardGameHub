import React from 'react';
import { Sparkles } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const StarWarsDeckbuildingApp = React.lazy(() =>
  import('./StarWarsDeckbuildingApp').then((m) => ({ default: m.StarWarsDeckbuildingApp }))
);

export const starWarsDeckbuildingModule: GameModule = {
  id: 'star-wars-deckbuilding',
  name: 'Star Wars: The Deckbuilding Game',
  shortBadge: 'SWDBG',
  category: 'Deck building, one against one',
  genreGroup: 'deckbuilder',
  coverImage: '/assets/hub/cover_starwars.webp',
  architectureSummary: 'With all the cards and bases of the original game, the Clone Wars and the Mandalorians.',
  playersLabel: '2 players',
  description:
    'One of you leads the Empire, the other one the Rebels. Play your five cards, buy better ones, and send your ships against the base of the other side. Whoever destroys three bases first wins.',
  features: ['Your deck gets better every turn', 'Darth Vader, Luke, Leia and the big ships', 'The Force changes sides', 'Online, on one device, or against the computer'],
  ctaLabel: 'Play SW: Deckbuilding',
  turnLabel: 'Turn',
  playersSeparator: ' vs ',
  maxPlayers: 2,
  titleColor: '#fbbf24',
  badgeBg: 'rgba(251, 191, 36, 0.18)',
  badgeColor: '#fde68a',
  cardBorder: 'rgba(251, 191, 36, 0.5)',
  cardGradient:
    'radial-gradient(circle at 82% 14%, rgba(239, 68, 68, 0.22) 0%, rgba(14, 165, 233, 0.14) 44%, #101c2a 76%)',
  ctaClass: 'btn-primary',
  icon: Sparkles,
  Component: StarWarsDeckbuildingApp,
};
