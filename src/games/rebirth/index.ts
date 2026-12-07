import React from 'react';
import { Sprout } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const RebirthApp = React.lazy(() =>
  import('./RebirthApp').then((m) => ({ default: m.RebirthApp }))
);

export const rebirthModule: GameModule = {
  id: 'rebirth',
  name: 'Rebirth',
  shortBadge: 'REBIRTH',
  category: 'TILE LAYING',
  genreGroup: 'euro',
  coverImage: '/assets/rebirth/boards/scotland.webp',
  architectureSummary: 'Reiner Knizia Dual-Map Hex Engine (Scotland & Ireland) + 2–4P LAN & Tactical AI',
  playersLabel: '2–4 Players · LAN / Local / AI',
  description:
    'Rebuild Scotland and Ireland in harmony with nature. Chain Energy & Food Farms, contest Castles & Settlements, and chase Cathedrals, Round Towers, and Missions.',
  features: ['Scotland & Ireland maps', 'Official TTS board & tile art', 'Card & board zoom', '2–4P LAN & AI'],
  ctaLabel: 'Play Rebirth',
  turnLabel: 'Turn',
  playersSeparator: ' · ',
  maxPlayers: 4,
  titleColor: '#86d98a',
  badgeBg: 'rgba(118, 200, 122, 0.18)',
  badgeColor: '#baf5be',
  cardBorder: 'rgba(118, 200, 122, 0.45)',
  cardGradient: 'radial-gradient(circle at 85% 0%, rgba(57, 176, 222, 0.34) 0%, #11271c 60%)',
  ctaClass: 'btn-accent',
  icon: Sprout,
  Component: RebirthApp,
};
