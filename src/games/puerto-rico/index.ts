import React from 'react';
import { Ship } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const PuertoRicoApp = React.lazy(() =>
  import('./PuertoRicoApp').then((m) => ({
    default: m.PuertoRicoApp,
  }))
);

export const puertoRicoModule: GameModule = {
  id: 'puerto-rico',
  name: 'Puerto Rico',
  shortBadge: 'SPECIAL EDITION',
  category: 'CLASSIC ROLE-SELECTION EURO',
  genreGroup: 'euro',
  coverImage: '/assets/puerto-rico/se_harbor_bg.webp',
  architectureSummary: '2–5P Pure Engine + 53 SE WebP Assets + Hub BattleEffects + AI',
  playersLabel: '2–5 Players / vs AI',
  description:
    'Lead 1897 San Juan in this Special Edition classic! Draft Roles, cultivate Plantations & Quarries, construct all 23 Buildings, trade at the Market, and ship cargo for Victory Points.',
  features: [
    'Official 2–5P Rules & 2P Variant',
    'All 23 Buildings & 7 Roles',
    'Special Edition 1897 Visuals',
    'LAN 2–5P / Local / Tactical AI',
  ],
  ctaLabel: 'Play Puerto Rico',
  turnLabel: 'Round',
  playersSeparator: ', ',
  maxPlayers: 5,
  titleColor: '#fde68a',
  badgeBg: 'rgba(212, 166, 74, 0.24)',
  badgeColor: '#fef08a',
  cardBorder: 'rgba(212, 166, 74, 0.58)',
  cardGradient:
    'radial-gradient(circle at 80% 12%, rgba(217, 119, 6, 0.26) 0%, rgba(14, 30, 44, 0.96) 65%)',
  ctaClass: 'btn-primary',
  icon: Ship,
  Component: PuertoRicoApp,
};
