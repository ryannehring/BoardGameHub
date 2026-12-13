import React from 'react';
import { Flame } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const FateApp = React.lazy(() =>
  import('./FateApp').then((m) => ({ default: m.FateApp }))
);

export const fateOfTheFellowshipModule: GameModule = {
  id: 'fate-of-the-fellowship',
  name: 'Lord of the Rings: Fate of the Fellowship',
  shortBadge: 'CO-OP QUEST',
  category: 'COOPERATIVE STRATEGY',
  genreGroup: 'coop',
  coverImage: '/assets/hub/cover-fate-of-the-fellowship.webp',
  architectureSummary:
    'Painted 16:9 Middle-earth relief map with 24 locations, 13 oil-painted heroes, 4+1 action economy, Dual-Banner Shadow deck, Barad-dûr Battle & Search dice cutscenes, cooperative AI, and LAN rooms.',
  playersLabel: '1–4 Players · Solo, Co-op AI & LAN',
  description:
    'Work together across Middle-earth in Matt Leacock’s Pandemic-system adventure: guide Frodo & Sam to Mount Doom, defend Free Peoples Havens along Shadow battle lines, complete story objectives, and destroy the One Ring before Hope falls to zero.',
  features: [
    '13 Asymmetric Fellowship Heroes',
    '4+1 Dual-Character Turn Economy',
    'Dual-Banner Shadow Deck & Nazgûl Hunt',
    'Barad-dûr Battle & Search Dice Cutscenes',
  ],
  ctaLabel: 'Play Fate of the Fellowship',
  turnLabel: 'Round',
  playersSeparator: ' · ',
  maxPlayers: 4,
  titleColor: '#f5c76b',
  badgeBg: 'rgba(217, 119, 6, 0.24)',
  badgeColor: '#fde68a',
  cardBorder: 'rgba(217, 155, 56, 0.56)',
  cardGradient:
    'radial-gradient(circle at 80% 0%, rgba(185, 62, 28, 0.42) 0%, #14110e 68%)',
  ctaClass: 'btn-primary',
  icon: Flame,
  Component: FateApp,
};
