import React from 'react';
import { Crown } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const CastlesOfBurgundyApp = React.lazy(() =>
  import('./CastlesOfBurgundyApp').then((m) => ({
    default: m.CastlesOfBurgundyApp,
  }))
);

export const castlesOfBurgundyModule: GameModule = {
  id: 'castles-of-burgundy',
  name: 'Castles of Burgundy',
  shortBadge: 'Dice & Tiles',
  category: 'Dice and tiles',
  genreGroup: 'euro',
  coverImage: '/assets/hub/cover_cob.webp',
  architectureSummary: 'All 8 buildings, 29 yellow tiles and 5 maps, 4 expansions, and computer players for empty seats.',
  playersLabel: '2–4 players · TV + phones',
  description:
    'Two dice, two actions. Take tiles, place them in your estate, sell goods, and fill your land with castles, ships and animals. The bigger the areas and the sooner they are full, the more points. The most points win.',
  features: [
    'Every tile explains itself with one tap',
    '5 maps and 4 expansions',
    'The table on the TV, your estate on your phone',
    'Online, on one device, or against the computer',
  ],
  ctaLabel: 'Play Castles of Burgundy',
  turnLabel: 'Round',
  playersSeparator: ', ',
  maxPlayers: 4,
  titleColor: '#fde68a',
  badgeBg: 'rgba(234, 179, 8, 0.2)',
  badgeColor: '#fef08a',
  cardBorder: 'rgba(234, 179, 8, 0.5)',
  cardGradient:
    'radial-gradient(circle at 80% 10%, rgba(202, 138, 4, 0.2) 0%, #101c2a 60%)',
  ctaClass: 'btn-primary',
  icon: Crown,
  Component: CastlesOfBurgundyApp,
};
