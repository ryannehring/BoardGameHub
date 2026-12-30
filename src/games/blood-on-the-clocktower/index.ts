import React from 'react';
import { Clock } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const BloodOnTheClocktowerApp = React.lazy(() =>
  import('./BloodOnTheClocktowerApp').then((m) => ({ default: m.BloodOnTheClocktowerApp }))
);

export const bloodOnTheClocktowerModule: GameModule = {
  id: 'blood-on-the-clocktower',
  name: 'Blood on the Clocktower',
  shortBadge: 'Lies & Votes',
  category: 'Social deduction',
  genreGroup: 'party',
  coverImage: '/assets/hub/cover-blood-on-the-clocktower.webp',
  architectureSummary:
    'All three scripts of the box, 15 Travellers, and computer players for empty places.',
  playersLabel: '5–20 players · TV + phones',
  description:
    'A Demon lives among you and kills by night. By day you talk, accuse and vote until you find them, or until it is too late. The town square is on the TV; who you are is on your phone. New players are shown how it works as they go.',
  features: [
    'First time? Your phone shows you how',
    'The clock hand counts every vote',
    'The app tells the story, or one of you does',
    'Computer players fill the empty places',
  ],
  ctaLabel: 'Play Blood on the Clocktower',
  turnLabel: 'Day',
  playersSeparator: ' · ',
  maxPlayers: 20,
  titleColor: '#f87171',
  badgeBg: 'rgba(185, 28, 28, 0.26)',
  badgeColor: '#fecaca',
  cardBorder: 'rgba(220, 38, 38, 0.54)',
  cardGradient:
    'radial-gradient(circle at 82% 0%, rgba(153, 27, 27, 0.5) 0%, #140b16 68%)',
  ctaClass: 'btn-primary',
  icon: Clock,
  Component: BloodOnTheClocktowerApp,
};
