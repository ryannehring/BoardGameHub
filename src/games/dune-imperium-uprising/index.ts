import React from 'react';
import { Flame } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const DuneApp = React.lazy(() =>
  import('./DuneApp').then((m) => ({ default: m.DuneApp }))
);

export const duneImperiumUprisingModule: GameModule = {
  id: 'dune-imperium-uprising',
  name: 'Dune: Imperium – Uprising',
  shortBadge: 'ARRAKIS',
  category: 'DECKBUILDING & WORKER PLACEMENT',
  genreGroup: 'deckbuilder',
  coverImage: '/assets/hub/cover-dune-imperium-uprising.webp',
  architectureSummary:
    'Painted 16:9 Arrakis parchment-and-brass strategy board, 8 asymmetric Leaders, 22 worker-placement spaces, 12 Spy Observation Posts, Sandworms with 2× Conflict rewards, destructible Shield Wall, CHOAM Contracts, Combat Cutscenes, AI & LAN rooms.',
  playersLabel: '1–4 Players · AI & LAN',
  description:
    'Command one of 8 asymmetric Leaders on Arrakis: deploy Spies onto Observation Posts, claim CHOAM Contracts, breach the Shield Wall, and ride colossal Sandworms into decisive Conflicts for double Victory Points.',
  features: [
    '8 Asymmetric Leaders & Signet Rings',
    'Spies, Observation Posts & Infiltration',
    'Sandworms (2× Rewards) & Shield Wall',
    'CHOAM Contracts, AI & LAN Rooms',
  ],
  ctaLabel: 'Play Dune: Uprising',
  turnLabel: 'Round',
  playersSeparator: ' · ',
  maxPlayers: 4,
  titleColor: '#f5b942',
  badgeBg: 'rgba(245, 185, 66, 0.2)',
  badgeColor: '#fef3c7',
  cardBorder: 'rgba(245, 185, 66, 0.58)',
  cardGradient: 'radial-gradient(circle at 82% 0%, rgba(194, 65, 12, 0.44) 0%, #14100d 66%)',
  ctaClass: 'btn-primary',
  icon: Flame,
  Component: DuneApp,
};
