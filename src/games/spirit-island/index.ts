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
  genreGroup: 'coop',
  coverImage: '/assets/spirit-island/portraits/river.webp',
  architectureSummary: 'Modular Engine + SVG Island Map + Local WebP Art + Workshop Catalog',
  playersLabel: '1–4 Players',
  description:
    'Defend the island as one of seven spirits. Gather the Dahan with Eyes Watch from the Trees or face Brandenburg-Prussia across four modular boards.',
  features: [
    '7 Playable Spirits',
    'Brandenburg-Prussia Levels 0–6',
    'Branch & Claw Token Powers',
    'Workshop Collection',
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
