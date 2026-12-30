import React from 'react';
import { ScrollText } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const PaxPamirApp = React.lazy(() =>
  import('./PaxPamirApp').then((m) => ({ default: m.PaxPamirApp }))
);

export const paxPamirModule: GameModule = {
  id: 'pax-pamir',
  name: 'Pax Pamir: 2nd Edition',
  shortBadge: 'Great Game',
  category: 'Card drafting & changing sides',
  genreGroup: 'tactical',
  coverImage: '/assets/hub/cover-pax-pamir.webp',
  architectureSummary: 'All 116 cards, the cloth map of Afghanistan, computer players for empty seats, and Wakhan, the automatic opponent.',
  playersLabel: '1–5 players',
  description:
    'Afghanistan in the 19th century: three powers want the land, and you help one of them. Buy cards, play them in front of you, and put armies, roads, tribes and spies on the map. Change sides when it pays off. The most points win.',
  features: [
    'Everything you can do, told in plain words',
    'See what a card brings before you buy it',
    'Four checks, counted step by step',
    'Online, on one device, or against the computer',
  ],
  ctaLabel: 'Play Pax Pamir',
  turnLabel: 'Turn',
  playersSeparator: ' · ',
  maxPlayers: 5,
  titleColor: '#e3c178',
  badgeBg: 'rgba(214, 181, 106, 0.2)',
  badgeColor: '#f3e4bc',
  cardBorder: 'rgba(215, 181, 106, 0.55)',
  cardGradient: 'radial-gradient(circle at 82% 0%, rgba(122, 68, 148, 0.44) 0%, #141628 66%)',
  ctaClass: 'btn-primary',
  icon: ScrollText,
  Component: PaxPamirApp,
};
