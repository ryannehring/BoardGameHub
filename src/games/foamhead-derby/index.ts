import React from 'react';
import { Trophy } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const FoamheadDerbyApp = React.lazy(() =>
  import('./FoamheadDerbyApp').then((m) => ({ default: m.FoamheadDerbyApp }))
);

export const foamheadDerbyModule: GameModule = {
  id: 'foamhead-derby',
  name: 'Foamhead Derby',
  shortBadge: 'PARTY BETS',
  category: 'MASCOT RACE BETTING • TV + PHONES',
  genreGroup: 'party',
  coverImage: '/assets/hub/cover-foamhead-derby.webp',
  architectureSummary:
    'A BoardGameHub original: TV stadium with phone controllers, secret cards, live cheers, a step-by-step race playback shared by every screen, and computer players.',
  playersLabel: '2–8 Players · TV + Phones, Own Screens or Solo',
  description:
    'Four foam mascots, one race, and everybody cheats. Bet on a sock, a cone, a donut or a cactus, sneak a secret card into the deck, then take turns flipping and hold your breath.',
  features: [
    'Learn It in a Minute, Play It in Half an Hour',
    'Hold the Card on Your Phone for a Drumroll',
    'Sneak In a Card, Then Guess Who Cheated',
    'Cheer From Your Phone on the TV',
    'Computer Players Fill Empty Seats',
  ],
  ctaLabel: 'Play Foamhead Derby',
  turnLabel: 'Race',
  playersSeparator: ' · ',
  maxPlayers: 8,
  titleColor: '#ffe08a',
  badgeBg: 'rgba(247, 197, 49, 0.22)',
  badgeColor: '#ffe08a',
  cardBorder: 'rgba(247, 197, 49, 0.55)',
  cardGradient: 'radial-gradient(circle at 80% 0%, rgba(47, 123, 255, 0.4) 0%, #0b1226 70%)',
  ctaClass: 'btn-primary',
  icon: Trophy,
  Component: FoamheadDerbyApp,
};
