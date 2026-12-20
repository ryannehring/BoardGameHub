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
  architectureSummary: 'Stages A to F and A+ to E+ + 23 Printed Eternals + Official Setup Table + LAN Co-op + Hub GameMenu',
  playersLabel: '1–4 Players / LAN / AI',
  description:
    'Fill three field lanes together, wake Eternals and seal their curses with Jewels. Six stages, from lighting Stars to the Gate Keeper and the Dragon.',
  features: [
    '23 Printed Eternals & Their Decks',
    'Stages A to F, Plus A+ to E+',
    'Jewel Crafting & Communication Discs',
    'LAN Co-op / Hotseat / AI Partners / 3-Golem Solo',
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
