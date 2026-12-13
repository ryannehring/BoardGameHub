import type { IndustryType, LocationRegionColor } from './types';

export const BRASS_ASSETS = {
  cover: '/assets/hub/cover-brass-birmingham.webp',
  playmat: '/assets/brass-birmingham/bg-tabletop.webp',
  boardMidlands: '/assets/brass-birmingham/board-midlands.webp',
  matCourtyard: '/assets/brass-birmingham/mat-courtyard.webp',
  portraits: [
    '/assets/brass-birmingham/portraits/p1.webp',
    '/assets/brass-birmingham/portraits/p2.webp',
    '/assets/brass-birmingham/portraits/p3.webp',
    '/assets/brass-birmingham/portraits/p4.webp',
  ] as const,
  cards: {
    region: {
      blue: '/assets/brass-birmingham/cards/region-blue.webp',
      teal: '/assets/brass-birmingham/cards/region-teal.webp',
      red: '/assets/brass-birmingham/cards/region-red.webp',
      yellow: '/assets/brass-birmingham/cards/region-yellow.webp',
      purple: '/assets/brass-birmingham/cards/region-purple.webp',
      merchant: '/assets/brass-birmingham/cards/wild-location.webp',
    } as Record<LocationRegionColor, string>,
    wildLocation: '/assets/brass-birmingham/cards/wild-location.webp',
    wildIndustry: '/assets/brass-birmingham/cards/wild-industry.webp',
    cardBack: '/assets/brass-birmingham/cards/card-back.webp',
  },
  tokens: {
    coal: '/assets/brass-birmingham/tokens/coal.webp',
    iron: '/assets/brass-birmingham/tokens/iron.webp',
    beer: '/assets/brass-birmingham/tokens/beer.webp',
    canalBarge: '/assets/brass-birmingham/tokens/canal-barge.webp',
    locomotive: '/assets/brass-birmingham/tokens/locomotive.webp',
    coin: '/assets/brass-birmingham/tokens/coin.webp',
  },
  industries: {
    cotton: '/assets/brass-birmingham/tokens/industry-cotton.webp',
    coal: '/assets/brass-birmingham/tokens/industry-coal.webp',
    iron: '/assets/brass-birmingham/tokens/industry-iron.webp',
    manufacturer: '/assets/brass-birmingham/tokens/industry-manufacturer.webp',
    pottery: '/assets/brass-birmingham/tokens/industry-pottery.webp',
    brewery: '/assets/brass-birmingham/tokens/industry-brewery.webp',
  } as Record<IndustryType, string>,
} as const;
