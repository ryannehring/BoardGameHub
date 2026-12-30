import React from 'react';
import { Ship } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const FeedTheKrakenApp = React.lazy(() =>
  import('./FeedTheKrakenApp').then((m) => ({ default: m.FeedTheKrakenApp }))
);

export const feedTheKrakenModule: GameModule = {
  id: 'feed-the-kraken',
  name: 'Feed the Kraken',
  shortBadge: 'Secret Teams',
  category: 'Social deduction',
  genreGroup: 'party',
  coverImage: '/assets/hub/cover-feed-the-kraken.webp',
  architectureSummary:
    'The short and the long trip, every sailor, pirate and cult card, and computer players for empty places.',
  playersLabel: '5–11 players · TV + phones',
  description:
    'Sailors, pirates and a cult share one ship, and nobody admits which team they are on. The chart is on the TV; your secrets, your cards and your guns are on your phone. New players are shown how it works as they go.',
  features: [
    'Lie as much as you like: only your phone knows',
    'First time? Your phone shows you how',
    'Secret votes, mutinies and cult rituals',
    'Computer players fill the empty places',
  ],
  ctaLabel: 'Play Feed the Kraken',
  turnLabel: 'Round',
  playersSeparator: ' · ',
  maxPlayers: 11,
  titleColor: '#f4d38c',
  badgeBg: 'rgba(14, 116, 144, 0.28)',
  badgeColor: '#bae6fd',
  cardBorder: 'rgba(212, 169, 98, 0.56)',
  cardGradient:
    'radial-gradient(circle at 80% 0%, rgba(14, 116, 144, 0.44) 0%, #0d1620 68%)',
  ctaClass: 'btn-primary',
  icon: Ship,
  Component: FeedTheKrakenApp,
};
