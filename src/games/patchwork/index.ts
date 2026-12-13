import React from 'react';
import { Scissors } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const PatchworkApp = React.lazy(() =>
  import('./PatchworkApp').then((m) => ({ default: m.PatchworkApp }))
);

export const patchworkModule: GameModule = {
  id: 'patchwork',
  name: 'Patchwork',
  shortBadge: 'QUILTING',
  category: 'POLYOMINO EURO DUEL',
  genreGroup: 'euro',
  coverImage: '/assets/hub/cover-patchwork.webp',
  architectureSummary:
    'Woven linen 9×9 quilt mats, 54-space embroidered felt spiral Time Board, 33 stitched fabric polyominoes, 7×7 bonus race, tactical AI & LAN.',
  playersLabel: '2 Players · AI & LAN',
  description:
    'Craft the richest 9×9 patchwork quilt in Uwe Rosenberg’s acclaimed two-player puzzle duel: draft fabric polyominoes around the Neutral Spool, balance buttons against time on the spiral track, and race for 1×1 leather patches.',
  features: [
    '33 Fabric Polyominoes & Rotate/Flip',
    '54-Space Spiral Track & 5 Leather Patches',
    '7×7 Bonus Tile & Exact Scoring',
    'Casual/Master AI & LAN Multiplayer',
  ],
  ctaLabel: 'Play Patchwork',
  turnLabel: 'Turn',
  playersSeparator: ' vs ',
  maxPlayers: 2,
  titleColor: '#f5c26b',
  badgeBg: 'rgba(217, 119, 54, 0.24)',
  badgeColor: '#fde68a',
  cardBorder: 'rgba(217, 119, 54, 0.56)',
  cardGradient:
    'radial-gradient(circle at 82% 8%, rgba(180, 96, 36, 0.36) 0%, #1a120c 66%)',
  ctaClass: 'btn-primary',
  icon: Scissors,
  Component: PatchworkApp,
};
