import React from 'react';
import { Crown } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const CastlesOfBurgundyApp = React.lazy(() =>
  import('./CastlesOfBurgundyApp').then((m) => ({
    default: m.CastlesOfBurgundyApp,
  }))
);

export const castlesOfBurgundyModule: GameModule = {
  id: 'castles-of-burgundy',
  name: 'Castles of Burgundy',
  shortBadge: 'BURGUNDY',
  category: 'DICE EURO STRATEGY',
  genreGroup: 'euro',
  coverImage: '/assets/hub/cover_cob.webp',
  architectureSummary: 'SVG 37-Hex Estate + 76 SE WebP Tiles + Hub RollingDie + Inspector',
  playersLabel: '1–4 Players / vs AI · TV + Phones',
  description:
    'Roll dice to draft hex tiles, trade goods, and construct a thriving medieval French estate! Features 37-hex estates, all 8 Buildings, all 26 Knowledge tiles, and an interactive Icon Guide. Add Bonus Tiles, White Castles, Inns, Shields and the Border Posts estate during setup.',
  features: [
    '5 Estates (37 Hexes)',
    '4 Optional Expansions',
    '8 Buildings • 26 Knowledge Tiles',
    'Interactive Icon Guide',
    'LAN 2–4P / Local / AI',
    'TV Board + Phone Estates',
  ],
  ctaLabel: 'Play Castles of Burgundy',
  turnLabel: 'Round',
  playersSeparator: ', ',
  maxPlayers: 4,
  titleColor: '#fde68a',
  badgeBg: 'rgba(234, 179, 8, 0.2)',
  badgeColor: '#fef08a',
  cardBorder: 'rgba(234, 179, 8, 0.5)',
  cardGradient:
    'radial-gradient(circle at 80% 10%, rgba(202, 138, 4, 0.2) 0%, #101c2a 60%)',
  ctaClass: 'btn-primary',
  icon: Crown,
  Component: CastlesOfBurgundyApp,
};
