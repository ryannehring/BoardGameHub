import React from 'react';
import { Crown } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const WarOfTheRingApp = React.lazy(() =>
  import('./WarOfTheRingApp').then((m) => ({ default: m.WarOfTheRingApp }))
);

export const warOfTheRingModule: GameModule = {
  id: 'war-of-the-ring',
  name: 'War of the Ring (2E)',
  shortBadge: 'MIDDLE-EARTH • 1–2P',
  category: 'Grand Strategy • Asymmetric War & Hidden Quest',
  genreGroup: 'tactical',
  coverImage: '/assets/wotr/cover.webp',
  architectureSummary:
    '105 calibrated Middle-earth regions, 8 Nations & Political Track, 96 Base 2E Event Cards, Action Dice, Elven Rings, Hunt Pool & Tactical AI.',
  playersLabel: '1–2 Players (Solo vs AI, Local 2P, or LAN)',
  description:
    'Guide Frodo & the Fellowship secretly from Rivendell to the Crack of Doom—or lead the Armies of the West & Dark Lord Sauron across all 105 regions of Middle-earth with Action Dice, Stronghold Sieges, and 96 official Event Cards.',
  features: [
    'All 105 Middle-earth Regions & Seam-Free Hi-Res Board',
    'Action Dice, 3 Elven Rings & 16+ Hunt Tiles',
    'All 8 Nations on the Political Track & Stronghold Sieges',
    'All 96 Official 2E Event Cards + 14 Companions & Minions',
    'Play Free Peoples or Shadow vs Tactical AI, Local, or LAN',
  ],
  ctaLabel: 'Enter Middle-earth',
  turnLabel: 'Round',
  playersSeparator: ' vs ',
  maxPlayers: 2,
  titleColor: '#fde68a',
  badgeBg: 'rgba(217, 119, 6, 0.24)',
  badgeColor: '#fcd34d',
  cardBorder: 'rgba(245, 158, 11, 0.48)',
  cardGradient: 'linear-gradient(145deg, rgba(30, 24, 16, 0.96) 0%, rgba(17, 24, 39, 0.96) 100%)',
  ctaClass: 'btn-primary',
  icon: Crown,
  Component: WarOfTheRingApp,
};
