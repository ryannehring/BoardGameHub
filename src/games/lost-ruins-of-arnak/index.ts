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
  shortBadge: 'ARNAK',
  category: 'DECK-BUILDING EXPEDITION',
  genreGroup: 'euro',
  coverImage: '/assets/hub/cover-lost-ruins-of-arnak.webp',
  architectureSummary: 'Modular Board + 212 Local WebP Cards/Tiles + Solo Rival & AI',
  playersLabel: '1–4 Players / Solo Rival / AI · TV + Phones',
  description:
    'Lead an expedition onto the uncharted island of Arnak! Combine deck-building, worker placement, and resource management across 40 Items, 35 Artifacts, 16 Site tiles, 15 Guardians, 12 Assistants, and the Bird Temple Research Track.',
  features: [
    'Bird Temple Board & Official Art',
    '40 Items • 35 Artifacts • 15 Guardians',
    'Official Solo Rival & AI Opponents',
    'LAN 2–4P / Local / Rulebook PDF',
    'TV Island + Phone Hands',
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
