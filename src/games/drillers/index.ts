import React from 'react';
import { Pickaxe } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const DrillersApp = React.lazy(() =>
  import('./DrillersApp').then((m) => ({ default: m.DrillersApp }))
);

export const drillersModule: GameModule = {
  id: 'drillers',
  name: 'Drillers',
  shortBadge: 'DRILL',
  category: 'MECH MINING DECKBUILDER',
  genreGroup: 'deckbuilder',
  coverImage: '/assets/hub/cover_drillers.webp',
  architectureSummary: 'SVG Mine Shaft + Custom Mech Art + Solo MAYDAY Bot + useLanRoom',
  playersLabel: '1–4 Players / Solo Bot',
  description:
    'Pilot industrial mining mechs through a 6-floor subterranean shaft. Plan turns with Future Sight card stands, burn cards for Fuel or play Effects, smash Barriers, deploy Drones, and haul rare minerals back to the Surface before the collapse.',
  features: ['Future Sight Card Stand', '6-Level Mine + Drones', 'Solo MAYDAY Bot / LAN 2–4P'],
  ctaLabel: 'Play Drillers',
  turnLabel: 'Round',
  playersSeparator: ', ',
  maxPlayers: 4,
  titleColor: '#fbbf24',
  badgeBg: 'rgba(245, 158, 11, 0.18)',
  badgeColor: '#fde68a',
  cardBorder: 'rgba(245, 158, 11, 0.5)',
  cardGradient:
    'radial-gradient(circle at 80% 15%, rgba(245, 158, 11, 0.24) 0%, rgba(194, 65, 12, 0.14) 42%, #111827 76%)',
  ctaClass: 'btn-primary',
  icon: Pickaxe,
  Component: DrillersApp,
};
