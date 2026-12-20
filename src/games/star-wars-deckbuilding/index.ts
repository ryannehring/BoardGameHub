import React from 'react';
import { Sparkles } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const StarWarsDeckbuildingApp = React.lazy(() =>
  import('./StarWarsDeckbuildingApp').then((m) => ({ default: m.StarWarsDeckbuildingApp }))
);

export const starWarsDeckbuildingModule: GameModule = {
  id: 'star-wars-deckbuilding',
  name: 'Star Wars: The Deckbuilding Game',
  shortBadge: 'SWDBG',
  category: 'HEAD-TO-HEAD DECKBUILDER',
  genreGroup: 'deckbuilder',
  coverImage: '/assets/hub/cover_starwars.webp',
  architectureSummary: '90-Card Galaxy Engine + Custom Vector CardView + useLanRoom Sync',
  playersLabel: '2 Players / vs AI',
  description:
    'Command the Galactic Empire or Rebel Alliance across the 90-card Core Set Galaxy Deck and all 20 planetary Bases. Contest the Balance of the Force, deploy Capital Ships, sabotage enemy row reinforcements, and destroy 3 enemy Bases to win.',
  features: ['90 Galaxy Cards + 20 Bases', 'Balance of the Force Track', 'LAN 2P / Local / AI'],
  ctaLabel: 'Play SW: Deckbuilding',
  turnLabel: 'Turn',
  playersSeparator: ' vs ',
  maxPlayers: 2,
  phoneOrientation: 'landscape',
  titleColor: '#fbbf24',
  badgeBg: 'rgba(251, 191, 36, 0.18)',
  badgeColor: '#fde68a',
  cardBorder: 'rgba(251, 191, 36, 0.5)',
  cardGradient:
    'radial-gradient(circle at 82% 14%, rgba(239, 68, 68, 0.22) 0%, rgba(14, 165, 233, 0.14) 44%, #101c2a 76%)',
  ctaClass: 'btn-primary',
  icon: Sparkles,
  Component: StarWarsDeckbuildingApp,
};
