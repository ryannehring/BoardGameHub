import React from 'react';
import { Flame } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const DuneRoot = React.lazy(() =>
  import('./DuneRoot').then((m) => ({ default: m.DuneRoot }))
);

export const duneImperiumUprisingModule: GameModule = {
  id: 'dune-imperium-uprising',
  name: 'Dune: Imperium – Uprising',
  shortBadge: 'ARRAKIS',
  category: 'Deckbuilding and worker placement',
  genreGroup: 'deckbuilder',
  coverImage: '/assets/hub/cover-dune-imperium-uprising.webp',
  architectureSummary:
    'A painted Arrakis board, nine leaders, cards, Spies, sandworms, optional contracts, and a second board for six players in two teams.',
  playersLabel: '2–4 or 6 players',
  description:
    'Lead a house on a desert planet and send your Agents to claim resources, make friends with the four Factions, and buy better cards for your deck. Place Spies, ride sandworms into the fight for each round’s prize, and be the first to 10 points when a round ends.',
  features: [
    'Nine leaders with their own abilities',
    'Spies, sandworms, and the Shield Wall',
    'Two-team game for six players included',
    'Online, on one device, or against the computer',
  ],
  ctaLabel: 'Play Dune: Uprising',
  turnLabel: 'Round',
  playersSeparator: ' · ',
  maxPlayers: 6,
  titleColor: '#f5b942',
  badgeBg: 'rgba(245, 185, 66, 0.2)',
  badgeColor: '#fef3c7',
  cardBorder: 'rgba(245, 185, 66, 0.58)',
  cardGradient: 'radial-gradient(circle at 82% 0%, rgba(194, 65, 12, 0.44) 0%, #14100d 66%)',
  ctaClass: 'btn-primary',
  icon: Flame,
  Component: DuneRoot,
};
