import React from 'react';
import { Flag } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const MagicalAthleteApp = React.lazy(() =>
  import('./MagicalAthleteApp').then((m) => ({ default: m.MagicalAthleteApp }))
);

export const magicalAthleteModule: GameModule = {
  id: 'magical-athlete',
  name: 'Magical Athlete',
  shortBadge: 'Racers & Powers',
  category: 'Party race',
  genreGroup: 'party',
  coverImage: '/assets/hub/cover-magical-athlete.webp',
  architectureSummary: 'All 72 racers of the first box and of Second Wind, 4 tracks, and 13 Twist cards.',
  playersLabel: '2–6 players · TV + phones',
  description:
    'Pick a team of silly racers and send them into four races, one after the other. You only roll a die, but every racer breaks the rules in its own way. The most points win.',
  features: [
    '72 racers, each with a power of its own',
    '4 tracks and 13 Twist cards',
    'Learn it in two minutes',
    'Online, on a TV with phones, or against the computer',
  ],
  ctaLabel: 'Play Magical Athlete',
  turnLabel: 'Race',
  playersSeparator: ' · ',
  maxPlayers: 6,
  titleColor: '#fef08a',
  badgeBg: 'rgba(250, 204, 21, 0.24)',
  badgeColor: '#fef08a',
  cardBorder: 'rgba(250, 204, 21, 0.56)',
  cardGradient:
    'radial-gradient(circle at 80% 0%, rgba(236, 72, 153, 0.36) 0%, #0f172a 70%)',
  ctaClass: 'btn-primary',
  icon: Flag,
  Component: MagicalAthleteApp,
};
