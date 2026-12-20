import React from 'react';
import { ScrollText } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const PaxPamirApp = React.lazy(() =>
  import('./PaxPamirApp').then((m) => ({ default: m.PaxPamirApp }))
);

export const paxPamirModule: GameModule = {
  id: 'pax-pamir',
  name: 'Pax Pamir: 2nd Edition',
  shortBadge: 'GREAT GAME',
  category: 'COALITION STRATEGY',
  genreGroup: 'tactical',
  coverImage: '/assets/hub/cover-pax-pamir.webp',
  architectureSummary:
    'Illustrated 19th-century lithograph court cards, painted Bazaar market board, woven Afghanistan cloth map, official reference sheets, AI rival, and LAN rooms.',
  playersLabel: '1–5 Players · AI & LAN',
  description:
    'Navigate the Great Game in 19th-century Afghanistan: shift loyalties among British, Russian, and Afghan coalitions, buy historical firmans from the Bazaar market, and rule six regions across four Dominance Checks.',
  features: ['All 116 Printed Cards & Abilities', 'Woven Cloth Map & Bazaar', 'Official Reference Aids', 'AI & LAN Multiplayer'],
  ctaLabel: 'Play Pax Pamir',
  turnLabel: 'Turn',
  playersSeparator: ' · ',
  maxPlayers: 5,
  titleColor: '#e3c178',
  badgeBg: 'rgba(214, 181, 106, 0.2)',
  badgeColor: '#f3e4bc',
  cardBorder: 'rgba(215, 181, 106, 0.55)',
  cardGradient: 'radial-gradient(circle at 82% 0%, rgba(122, 68, 148, 0.44) 0%, #141628 66%)',
  ctaClass: 'btn-primary',
  icon: ScrollText,
  Component: PaxPamirApp,
};
