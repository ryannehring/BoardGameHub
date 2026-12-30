import React from 'react';
import { Flame } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const SpiritIslandApp = React.lazy(() =>
  import('./SpiritIslandApp').then((m) => ({ default: m.SpiritIslandApp }))
);

export const spiritIslandModule: GameModule = {
  id: 'spirit-island',
  name: 'Spirit Island',
  shortBadge: 'Play together',
  category: 'Cooperative',
  genreGroup: 'coop',
  coverImage: '/assets/hub/cover-spirit-island.webp',
  architectureSummary: 'Four island boards, 9 spirits, 3 enemy nations, 4 stories, and the Branch & Claw expansion.',
  playersLabel: '1–4 players · TV + phones',
  description:
    'You are spirits of an island, and settlers keep landing on it. Play power cards together to stop their attacks and scare them away. You all win if they are gone before the island is spoiled.',
  features: [
    'Everybody plays on the same side',
    '9 spirits, four of them easy to start with',
    'The island on the TV, your cards on your phone',
    'Online, on one device, or alone',
  ],
  ctaLabel: 'Play Spirit Island',
  turnLabel: 'Turn',
  playersSeparator: ', ',
  maxPlayers: 4,
  titleColor: 'var(--gold-bright)',
  badgeBg: 'rgba(56, 189, 248, 0.18)',
  badgeColor: '#7dd3fc',
  cardBorder: 'rgba(56, 189, 248, 0.45)',
  cardGradient:
    'radial-gradient(circle at 80% 10%, rgba(14, 165, 233, 0.16) 0%, #101c2a 60%)',
  ctaClass: 'btn-accent',
  icon: Flame,
  Component: SpiritIslandApp,
};
