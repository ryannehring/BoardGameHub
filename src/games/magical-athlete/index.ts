import React from 'react';
import { Flag } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const MagicalAthleteApp = React.lazy(() =>
  import('./MagicalAthleteApp').then((m) => ({ default: m.MagicalAthleteApp }))
);

export const magicalAthleteModule: GameModule = {
  id: 'magical-athlete',
  name: 'Magical Athlete',
  shortBadge: 'PARTY RACE',
  category: 'RACING CHAOS • TV/IPAD + PHONES',
  genreGroup: 'party',
  coverImage: '/assets/hub/cover-magical-athlete.webp',
  architectureSummary:
    'Shared iPad/TV Stadium Board + QR Phone Controllers (hostAsDisplay), painted folding stadium oval, all 72 Original + Second Wind racers, 4 tracks, 13 Twist cards, and tactical AI.',
  playersLabel: '2–6 Players · Phones, Computers or Shared Board',
  description:
    'The chaotic fantasy track-and-field draft-and-race game — featuring both the Original Base Game and Second Wind expansion! Play together from your own phones and computers, or put the stadium track on an iPad or TV.',
  features: [
    'Play on Phones & Computers, No TV Needed',
    'Optional iPad/TV Shared Board',
    'All 72 Racers (Original + Second Wind)',
    '4 Tracks & 13 Twist Cards',
    '2P Double-Racer & 6P AI Support',
  ],
  ctaLabel: 'Play Magical Athlete',
  turnLabel: 'Round',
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
