import React from 'react';
import { Trophy } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const FoamheadDerbyApp = React.lazy(() =>
  import('./FoamheadDerbyApp').then((m) => ({ default: m.FoamheadDerbyApp }))
);

export const foamheadDerbyModule: GameModule = {
  id: 'foamhead-derby',
  name: 'Hot Streak',
  shortBadge: 'PARTY BETS',
  category: 'MASCOT RACE BETTING • TV + PHONES',
  genreGroup: 'party',
  coverImage: '/assets/hub/cover-foamhead-derby.webp',
  architectureSummary:
    'Official 100% Hot Streak rules by Jon Perry / CMYK: TV stadium + phone controllers, 53-card racing deck, 12 YES/NO side bets, Safe/Risky tickets, automatic 9+ Player split-pot mode, collisions, swerves, DQs, mat folding, Auto Dealer mode, and big-screen tutorial.',
  playersLabel: '2–20 Players · TV + Phones, Own Screens or Solo',
  description:
    'Bet on Mum, Dangle, Hurley, and Gobbler across 3 chaotic mascot races. Play tickets Safe or Risky, sneak a secret card into the 18-card deck, burn 3 cards, and scream as mascots swerve, collide, and get disqualified!',
  features: [
    '100% Official Hot Streak 2nd Printing Rules & Card Art',
    'Safe vs Risky Betting Tickets + 12 Live YES/NO Side Bets',
    'Swerves, Collisions, Knockouts, Out-of-Bounds DQs & Mat Folding',
    'Toggleable Auto Dealer Flip Mode & Big-Screen TV Tutorial',
    'Automatic 9+ Player Party Mode (Split $18/$12/$6/$18 Pots)',
    'Official $0–$100+ Life Outcomes at Game End',
  ],
  ctaLabel: 'Play Hot Streak',
  turnLabel: 'Race',
  playersSeparator: ' · ',
  maxPlayers: 20,
  titleColor: '#ffe08a',
  badgeBg: 'rgba(247, 197, 49, 0.22)',
  badgeColor: '#ffe08a',
  cardBorder: 'rgba(247, 197, 49, 0.55)',
  cardGradient: 'radial-gradient(circle at 80% 0%, rgba(234, 88, 12, 0.36) 0%, #0b1226 70%)',
  ctaClass: 'btn-primary',
  icon: Trophy,
  Component: FoamheadDerbyApp,
};
