import React from 'react';
import { Gem } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const EternalDecksApp = React.lazy(() =>
  import('./EternalDecksApp').then((m) => ({ default: m.EternalDecksApp }))
);

export const eternalDecksModule: GameModule = {
  id: 'eternal-decks',
  name: 'Eternal Decks',
  shortBadge: 'CO-OP',
  category: 'CO-OP CARD PLACEMENT',
  genreGroup: 'coop',
  coverImage: '/assets/hub/cover-eternal-decks.webp',
  architectureSummary: 'Printed 8-Card Eternal Decks + 4 Official Field Presets + 63 Woodblock WebP Cards + LAN Co-op + Hub GameMenu',
  playersLabel: '1–4 Players / LAN / AI',
  description:
    'Share three mystical field lanes, awaken 9 woodblock Eternals, craft Jewels to seal their curses, and light 4 of 6 Stars together before the River runs dry.',
  features: [
    'All 9 Printed Eternal Decks & Art',
    '4 Official Field Card Board Presets',
    'Jewel Crafting & Communication Discs',
    'LAN Co-op / Hotseat / AI Partners',
  ],
  ctaLabel: 'Play Eternal Decks',
  turnLabel: 'Turn',
  playersSeparator: ' · ',
  maxPlayers: 4,
  titleColor: '#f2d48a',
  badgeBg: 'rgba(242, 212, 138, 0.16)',
  badgeColor: '#f2d48a',
  cardBorder: 'rgba(216, 178, 102, 0.55)',
  cardGradient: 'radial-gradient(circle at 85% 10%, rgba(141, 107, 181, 0.32) 0%, #0d141c 65%)',
  ctaClass: 'btn-primary',
  icon: Gem,
  Component: EternalDecksApp,
};
