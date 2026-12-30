import React from 'react';
import { Gem } from 'lucide-react';
import type { GameModule } from '../../hub/types';

const EternalDecksApp = React.lazy(() =>
  import('./EternalDecksApp').then((m) => ({ default: m.EternalDecksApp }))
);

export const eternalDecksModule: GameModule = {
  id: 'eternal-decks',
  name: 'Eternal Decks',
  shortBadge: 'One team',
  category: 'Cooperative card game',
  genreGroup: 'coop',
  coverImage: '/assets/hub/cover-eternal-decks.webp',
  architectureSummary: 'All six stages, 15 kinds of lanes, and 20 Eternals with their own decks.',
  playersLabel: '1–4 players',
  description:
    'You are one team. Fill three lanes with cards to wake the Eternals, and make Jewels to end their curses. Light four Stars before somebody runs out of cards, and you all win.',
  features: [
    'You win or lose together',
    'Point at a lane, but never say your numbers',
    'Six stages, from the first evening to the Dragon',
    'Online, on one device, or against the computer',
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
