import React from 'react';
import { Compass } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const LostRuinsOfArnakApp = React.lazy(() =>
  import('./LostRuinsOfArnakApp').then((m) => ({
    default: m.LostRuinsOfArnakApp,
  }))
);

export const lostRuinsOfArnakModule: GameModule = {
  id: 'lost-ruins-of-arnak',
  name: 'Lost Ruins of Arnak',
  shortBadge: 'Jungle & Temple',
  category: 'Worker placement',
  genreGroup: 'euro',
  coverImage: '/assets/hub/cover-lost-ruins-of-arnak.webp',
  architectureSummary: 'Both sides of the board, all 75 cards to buy, 16 hidden sites, 15 guardians and 12 assistants.',
  playersLabel: '1–4 players · TV + phones',
  description:
    'Lead an expedition on a lost island: send out archaeologists, discover sites and idols, overcome the guardians that wake up, and climb to the temple. After five rounds the most points win.',
  features: [
    'Other sites and guardians in every match',
    'Two temples to climb, one easy and one harder',
    'What you can do now glows, and every price is told',
    'Online, on one device, or against the computer',
  ],
  ctaLabel: 'Play Lost Ruins of Arnak',
  turnLabel: 'Round',
  playersSeparator: ', ',
  maxPlayers: 4,
  titleColor: '#fcd34d',
  badgeBg: 'rgba(217, 119, 6, 0.22)',
  badgeColor: '#fde68a',
  cardBorder: 'rgba(217, 119, 6, 0.5)',
  cardGradient:
    'radial-gradient(circle at 80% 10%, rgba(44, 140, 134, 0.22) 0%, #101c2a 60%)',
  ctaClass: 'btn-accent',
  icon: Compass,
  Component: LostRuinsOfArnakApp,
};
