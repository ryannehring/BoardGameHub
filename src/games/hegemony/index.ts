import React from 'react';
import { Landmark } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const HegemonyApp = React.lazy(() =>
  import('./HegemonyApp').then((m) => ({
    default: m.HegemonyApp,
  }))
);

export const hegemonyModule: GameModule = {
  id: 'hegemony',
  name: 'Hegemony',
  shortBadge: 'ASYMMETRIC',
  category: 'POLITICO-ECONOMIC STRATEGY',
  genreGroup: 'euro',
  coverImage: '/assets/hub/cover-hegemony.webp',
  architectureSummary: '4-Class Asymmetric Engine + 7-Policy Politics Table + Voting Bag + 49 Workshop WebP Companies + Hub GameMenu',
  playersLabel: '2–4 Players / vs AI',
  description:
    'Lead the Working Class, Middle Class, Capitalist Class, or the State across 5 rounds of asymmetric politics and economics. Propose Bills, vote via the Voting Bag, build companies, organize strikes & unions, and shape 7 national policies.',
  features: [
    'Working, Middle, Capitalist & State',
    '7 Interlocking Policies & Voting Bag',
    '49 Workshop Company Cards & Aids',
    'LAN 2–4P / Pass-and-Play / Smart AI',
  ],
  ctaLabel: 'Play Hegemony',
  turnLabel: 'Round',
  playersSeparator: ' vs ',
  maxPlayers: 4,
  titleColor: '#fde68a',
  badgeBg: 'rgba(56, 189, 248, 0.2)',
  badgeColor: '#7dd3fc',
  cardBorder: 'rgba(232, 193, 112, 0.55)',
  cardGradient:
    'radial-gradient(circle at 80% 12%, rgba(239, 68, 68, 0.22) 0%, rgba(15, 25, 42, 0.96) 65%)',
  ctaClass: 'btn-primary',
  icon: Landmark,
  Component: HegemonyApp,
};
