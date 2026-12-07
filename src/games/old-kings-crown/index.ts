import React from 'react';
import { Crown } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const OldKingsCrownApp = React.lazy(() =>
  import('./OldKingsCrownApp').then((m) => ({ default: m.OldKingsCrownApp })),
);

export const oldKingsCrownModule: GameModule = {
  id: 'old-kings-crown',
  name: 'The Old King’s Crown',
  shortBadge: 'SUCCESSION • 2–4P',
  category: 'Asymmetric Tactics • Lane Clashes & Council Intrigue',
  genreGroup: 'tactical',
  coverImage: '/assets/old-kings-crown/cover.webp',
  architectureSummary:
    '4 Asymmetric Factions, 51 Base + 15 Wild Kingdom Cards, Great Road Bidding, 3 Regions / 6 Locations, 3 Councils, Sites of Power & Tactical AI.',
  playersLabel: '1–4 Players (Solo vs AI, Local Pass & Play, or LAN)',
  description:
    'Lead the Nobility, Uprising, Clans, or Gathering in Pablo Clark’s acclaimed war of succession. Outbid rivals along the Great Road, bluff and clash across the Highlands, Plateau, and Lowlands, sway the Three Councils, and awaken your Site of Power.',
  features: [
    'All 4 Asymmetric Factions with Unique Sites of Power, HQs & Tactics',
    'All 51 Official Kingdom Cards + Optional 15 Wild Kingdom Expansion Cards',
    'Simultaneous Secret Spring Bids & 3-Region Summer Clashes (Ambush, Flank, Deadly)',
    'Three Councils (Relics, Secrets, Oaths), Heralds, Supporters & Attrition',
    'Solo vs 1–3 AI, Local Pass & Play Curtain, LAN Multiplayer & Seeded PRNG',
  ],
  ctaLabel: 'Claim the Crown',
  turnLabel: 'Round',
  playersSeparator: ' vs ',
  maxPlayers: 4,
  titleColor: '#fde68a',
  badgeBg: 'rgba(217, 155, 38, 0.24)',
  badgeColor: '#fcd34d',
  cardBorder: 'rgba(240, 196, 90, 0.48)',
  cardGradient:
    'linear-gradient(145deg, rgba(22, 28, 45, 0.96) 0%, rgba(34, 24, 18, 0.96) 100%)',
  ctaClass: 'btn-primary',
  icon: Crown,
  Component: OldKingsCrownApp,
};
