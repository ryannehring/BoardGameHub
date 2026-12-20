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
  genreGroup: 'tactical',
  coverImage: '/assets/hub/cover-feed-the-kraken.webp',
  architectureSummary:
    'Jackbox-style TV Projector Board + Phone Controllers (QR join), painted 17th-century sea chart, 5–11P official rules (Quick & Long Journeys, Mutinies, Cult Rituals), and tactical AI crew.',
  playersLabel: '5–11 Players · TV + Phones & AI',
  description:
    'Hidden-role maritime deduction aboard The Instabil! Project the ocean chart onto your TV while players join on their phones for secret factions, hidden gun mutinies, navigation drafting, and Kraken rituals.',
  features: [
    'Jackbox TV Board + Phone QR Play',
    '5–11 Players (Quick & Long Maps)',
    'Secret Mutinies, Flogging & Cult Rituals',
    'Solo vs Tactical AI Crewmates',
  ],
  ctaLabel: 'Play Feed the Kraken',
  turnLabel: 'Round',
  playersSeparator: ' · ',
  maxPlayers: 11,
  phoneOrientation: 'portrait',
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
