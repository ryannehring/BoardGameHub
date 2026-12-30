import React from 'react';
import { Crown } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const OldKingsCrownApp = React.lazy(() => import('./OldKingsCrownApp').then((m) => ({ default: m.OldKingsCrownApp })));

export const oldKingsCrownModule: GameModule = {
  id: 'old-kings-crown',
  name: 'The Old King’s Crown',
  shortBadge: 'Bids & Battles',
  category: 'Bidding and battles',
  genreGroup: 'tactical',
  coverImage: '/assets/old-kings-crown/cover.webp',
  architectureSummary: 'Four peoples with their own cards, 51 Kingdom cards and 15 Wild ones, three regions to fight for, and three councils.',
  playersLabel: '2–4 players',
  description:
    'The old king is dead, and everybody wants his crown. Bid in secret for powerful Kingdom cards, lay hidden cards in three regions, and win the battles there. Whoever has the most Influence after a few years wins.',
  features: [
    'Four peoples, each with its own cards and tricks',
    'Everybody chooses in secret, then all cards are turned over at once',
    'Three battles every year, told card by card',
    'Online, on one device, or against the computer',
  ],
  ctaLabel: 'Claim the Crown',
  turnLabel: 'Round',
  playersSeparator: ' vs ',
  maxPlayers: 4,
  titleColor: '#fde68a',
  badgeBg: 'rgba(217, 155, 38, 0.24)',
  badgeColor: '#fcd34d',
  cardBorder: 'rgba(240, 196, 90, 0.48)',
  cardGradient: 'linear-gradient(145deg, rgba(22, 28, 45, 0.96) 0%, rgba(34, 24, 18, 0.96) 100%)',
  ctaClass: 'btn-primary',
  icon: Crown,
  Component: OldKingsCrownApp,
};
