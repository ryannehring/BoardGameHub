import React from 'react';
import { Compass } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const EndeavorDeepSeaApp = React.lazy(() =>
  import('./EndeavorApp').then((m) => ({ default: m.EndeavorDeepSeaApp }))
);

export const endeavorDeepSeaModule: GameModule = {
  id: 'endeavor-deep-sea',
  name: 'Endeavor: Deep Sea',
  shortBadge: 'DEEP SEA',
  category: 'OCEAN EXPLORATION',
  genreGroup: 'euro',
  coverImage: '/assets/endeavor-deep-sea/boards/mission-1.webp',
  architectureSummary: 'Modular Ocean Discovery + Specialist Engine + 1–4P Competitive / Co-op / Solo & LAN',
  playersLabel: '1–4 Players · LAN / Co-op / Solo / AI',
  description:
    'Lead a marine research institute across 3 official Missions. Recruit & promote Specialists, pilot submersibles into abyssal zones, publish Journals, and build positive Ocean Impact.',
  features: ['3 Official Missions', 'Competitive, Co-op & Solo', 'Official Retail TTS Art', '1–4P LAN & AI'],
  ctaLabel: 'Launch Deep Sea Expedition',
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
