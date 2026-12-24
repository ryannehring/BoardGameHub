import React from 'react';
import { Clock } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const BloodOnTheClocktowerApp = React.lazy(() =>
  import('./BloodOnTheClocktowerApp').then((m) => ({ default: m.BloodOnTheClocktowerApp }))
);

export const bloodOnTheClocktowerModule: GameModule = {
  id: 'blood-on-the-clocktower',
  name: 'Blood on the Clocktower',
  shortBadge: 'TV + PHONES',
  category: 'SOCIAL DEDUCTION • TV + PHONES',
  genreGroup: 'party',
  coverImage: '/assets/hub/cover-blood-on-the-clocktower.webp',
  architectureSummary:
    'A town square with a clock on the TV and a secret phone for every player (scan the code to join). All three base-box scripts with 15 Travellers, the app or one of you as the Storyteller, first-time help on the phone, and computer players for empty places.',
  playersLabel: '5–20 Players · TV + Phones & AI',
  description:
    'A Demon lives among you and kills by night. By day you talk, accuse and vote until you find them, or until it is too late. The town square is on the TV; who you are is on your phone. New players are shown how it works as they go.',
  features: [
    'TV board + phones: scan the code and play',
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
