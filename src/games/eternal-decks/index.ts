import React from 'react';
import { Gem } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const EternalDecksApp = React.lazy(() =>
  import('./EternalDecksApp').then((m) => ({ default: m.EternalDecksApp }))
);

export const eternalDecksModule: GameModule = {
  id: 'eternal-decks',
  name: 'Eternal Decks',
  shortBadge: 'ETERNAL',
  category: 'CO-OP CARD PLACEMENT',
  genreGroup: 'coop',
  architectureSummary: 'Stage A beginner lanes, local hotseat, and partner turns on this machine',
  playersLabel: '1–4 Players / vs AI',
  description:
    'Share three lanes and six stars. Play number cards in climbing, falling, or open rows, wake the eternals, and cover their curses before the river runs out.',
  features: ['Local hotseat', 'AI partners', 'Stage A beginner'],
  ctaLabel: 'Play Eternal Decks',
  turnLabel: 'Turn',
  playersSeparator: ' · ',
  maxPlayers: 4,
  titleColor: '#f2d48a',
  badgeBg: 'rgba(242, 212, 138, 0.16)',
  badgeColor: '#f2d48a',
  cardBorder: 'rgba(60, 126, 168, 0.55)',
  cardGradient: 'radial-gradient(circle at 90% 0%, rgba(60, 126, 168, 0.35) 0%, #0e1c24 62%)',
  ctaClass: 'btn-primary',
  icon: Gem,
  Component: EternalDecksApp,
};
