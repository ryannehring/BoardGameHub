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
  category: 'SOCIAL DEDUCTION',
  genreGroup: 'party',
  coverImage: '/assets/hub/cover-blood-on-the-clocktower.webp',
  architectureSummary:
    'Jackbox-style TV Projector Board + Phone Controllers (scannable LAN QR code, privacy-shielded roles & midnight prompts), full 22-character Trouble Brewing engine, Auto/Human Storyteller, and Solo vs AI.',
  playersLabel: '5–15 Players · TV/Phones & AI',
  description:
    'Project the Ravenswood Bluff Town Square onto a TV while players secretly read roles, act at midnight, take detective notes, and raise voting hands from their phones—or play solo vs AI.',
  features: [
    'Jackbox TV Main Screen + Phone Controllers',
    'Scannable LAN QR Code & 4-Letter Room Codes',
    'All 22 Trouble Brewing Roles + Auto-Storyteller',
    'Solo vs AI Villagers & Human Grimoire Mode',
  ],
  ctaLabel: 'Play Blood on the Clocktower',
  turnLabel: 'Round',
  playersSeparator: ' · ',
  maxPlayers: 15,
  phoneOrientation: 'portrait',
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
