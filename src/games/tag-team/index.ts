import React from 'react';
import { Swords } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const TagTeamApp = React.lazy(() =>
  import('./TagTeamApp').then((m) => ({ default: m.TagTeamApp }))
);

export const tagTeamModule: GameModule = {
  id: 'tag-team',
  name: 'Tag Team',
  shortBadge: 'Two against two',
  category: 'Card fight for two',
  genreGroup: 'deckbuilder',
  coverImage: '/assets/hub/cover_tagteam.webp',
  architectureSummary:
    'All 12 fighters with their boards and 120 cards, six more fighters from Arthur’s Legacy, and a computer opponent.',
  playersLabel: '2 players',
  description:
    'Lead a team of two fighters, each with their own cards and their own trick. Both teams turn over their cards at the same time, and after each fight you add one card to your row. Knock out one fighter of the other team, and you win.',
  features: [
    '12 fighters, and 6 more from Arthur’s Legacy',
    'Two good teams are ready for your first match',
    'Every turn is told step by step',
    'Online, on one device, or against the computer',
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
