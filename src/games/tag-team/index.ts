import React from 'react';
import { Swords } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const TagTeamApp = React.lazy(() =>
  import('./TagTeamApp').then((m) => ({ default: m.TagTeamApp }))
);

export const tagTeamModule: GameModule = {
  id: 'tag-team',
  name: 'Tag Team',
  shortBadge: 'TAG TEAM',
  category: 'AUTO-BATTLER DUEL',
  genreGroup: 'deckbuilder',
  coverImage: '/assets/hub/cover_tagteam.webp',
  architectureSummary:
    'Full-Bleed Arena Stage + Clash Step Engine + CardHandFan Deck Builder + Contextual Board/Card Inspector',
  playersLabel: '2 Players / vs AI',
  description:
    'Draft a duo of legendary Fighters in this fast-paced deck-programming brawler! Never shuffle your deck—secretly slide 1 new card into your exact turn order each round to block combos, build Power Cubes, and score a Knockout.',
  features: [
    '12 Official Fighters • 120 Cards (+6 Arthur’s Legacy optional)',
    'Fanned Deck Programming & Board Inspector',
    'LAN 2P / Local / AI',
  ],
  ctaLabel: 'Play Tag Team',
  turnLabel: 'Round',
  playersSeparator: ' vs ',
  maxPlayers: 2,
  titleColor: '#fb923c',
  badgeBg: 'rgba(251, 146, 60, 0.2)',
  badgeColor: '#fdba74',
  cardBorder: 'rgba(251, 146, 60, 0.5)',
  cardGradient:
    'radial-gradient(circle at 80% 10%, rgba(249, 115, 22, 0.18) 0%, #101c2a 60%)',
  ctaClass: 'btn-primary',
  icon: Swords,
  Component: TagTeamApp,
};
