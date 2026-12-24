import React from 'react';
import { Ship } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const FeedTheKrakenApp = React.lazy(() =>
  import('./FeedTheKrakenApp').then((m) => ({ default: m.FeedTheKrakenApp }))
);

export const feedTheKrakenModule: GameModule = {
  id: 'feed-the-kraken',
  name: 'Feed the Kraken',
  shortBadge: 'DEDUCTION',
  category: 'SOCIAL DEDUCTION • TV + PHONES',
  genreGroup: 'party',
  coverImage: '/assets/hub/cover-feed-the-kraken.webp',
  architectureSummary:
    'A big painted sea chart on the TV and a secret phone for every player (scan the code to join), 5–11P official rules (Quick & Long Journeys, Mutinies, Cult Rituals), first-time help on the phone, and computer players for empty places.',
  playersLabel: '5–11 Players · TV + Phones & AI',
  description:
    'Sailors, pirates and a cult share one ship, and nobody admits which team they are on. The chart is on the TV; your secrets, your cards and your guns are on your phone. New players are shown how it works as they go.',
  features: [
    'TV board + phones: scan the code and play',
    'First time? Your phone shows you how',
    'Secret mutinies, floggings & cult rituals',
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
