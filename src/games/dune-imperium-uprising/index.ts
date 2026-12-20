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
  category: 'DECKBUILDING & WORKER PLACEMENT',
  genreGroup: 'deckbuilder',
  coverImage: '/assets/hub/cover-dune-imperium-uprising.webp',
  architectureSummary:
    'Painted 16:9 Arrakis parchment-and-brass strategy board, 8 asymmetric Leaders, 22 worker-placement spaces, 12 Spy Observation Posts, Sandworms with 2× Conflict rewards, destructible Shield Wall, CHOAM Contracts, Combat Cutscenes, AI & LAN rooms. Plus the official six-player team game on its own board.',
  playersLabel: '1–4 or 6 Players · AI & LAN',
  description:
    'Command one of 8 asymmetric Leaders on Arrakis: deploy Spies onto Observation Posts, claim CHOAM Contracts, breach the Shield Wall, and ride colossal Sandworms into decisive Conflicts for double Victory Points.',
  features: [
    '8 Asymmetric Leaders & Signet Rings',
    'Spies, Observation Posts & Infiltration',
    'Sandworms (2× Rewards) & Shield Wall',
    'CHOAM Contracts, AI & LAN Rooms',
    'Six-Player Teams: Muad’Dib vs Shaddam',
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
