import React from 'react';
import { Flame } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const SpiritIslandApp = React.lazy(() =>
  import('./SpiritIslandApp').then((m) => ({ default: m.SpiritIslandApp }))
);

export const spiritIslandModule: GameModule = {
  id: 'spirit-island',
  name: 'Spirit Island',
  shortBadge: 'SPIRIT ISLAND',
  category: 'CO-OP STRATEGY',
  playersLabel: '1–4 Players',
  description:
    'Defend your island from colonial Invaders as elemental Spirits! Grow your Presence across modular boards A–D, draft Minor & Major Powers, unleash Elemental Innates, and drive the Invaders out in terror.',
  features: [
    '6 Official Spirits',
    '36 Minor • 22 Major • 15 Fear',
    'Official Card Art',
    'LAN Lobby & Seat Lock',
  ],
  ctaLabel: 'Play Spirit Island',
  turnLabel: 'Turn',
  playersSeparator: ', ',
  maxPlayers: 4,
  titleColor: 'var(--gold-bright)',
  badgeBg: 'rgba(56, 189, 248, 0.18)',
  badgeColor: '#7dd3fc',
  cardBorder: 'rgba(56, 189, 248, 0.45)',
  cardGradient:
    'radial-gradient(circle at 80% 10%, rgba(14, 165, 233, 0.16) 0%, #101c2a 60%)',
  ctaClass: 'btn-accent',
  icon: Flame,
  Component: SpiritIslandApp,
};
