import React from 'react';
import { Compass } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const EndeavorDeepSeaApp = React.lazy(() => import('./EndeavorApp').then((m) => ({ default: m.EndeavorDeepSeaApp })));

export const endeavorDeepSeaModule: GameModule = {
  id: 'endeavor-deep-sea',
  name: 'Endeavor: Deep Sea',
  shortBadge: 'DEEP SEA',
  category: 'Exploration',
  genreGroup: 'euro',
  coverImage: '/assets/hub/cover-endeavor-deep-sea.webp',
  architectureSummary: 'An ocean that grows with every discovery, a crew of specialists, journals, and ten missions.',
  playersLabel: '1–4 players',
  description:
    'You lead a team of ocean researchers. Hire a crew, sail your submarines to places nobody has seen, and protect what you find. The most points win, or you reach the goals together.',
  features: ['Ten missions, and a different ocean every time', 'Your crew grows and gets better', 'Against each other or as one team', 'Online, on one device, or against the computer'],
  ctaLabel: 'Play Endeavor: Deep Sea',
  turnLabel: 'Round',
  playersSeparator: ' · ',
  maxPlayers: 4,
  titleColor: '#66def2',
  badgeBg: 'rgba(83, 211, 232, 0.18)',
  badgeColor: '#98eefc',
  cardBorder: 'rgba(83, 211, 232, 0.45)',
  cardGradient: 'radial-gradient(circle at 85% 0%, rgba(28, 134, 174, 0.4) 0%, #071d2c 60%)',
  ctaClass: 'btn-primary',
  icon: Compass,
  Component: EndeavorDeepSeaApp,
};
