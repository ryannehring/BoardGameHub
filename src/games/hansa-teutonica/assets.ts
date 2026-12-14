import type { AbilityTrack, PlayerColorId } from './types';

export const HANSA_ASSETS = {
  cover: '/assets/hub/cover-hansa-teutonica.webp',
  playmat: '/assets/hansa-teutonica/bg-tabletop.webp',
  board: '/assets/hansa-teutonica/board-hansa.webp',
  cubes: {
    red: '/assets/hansa-teutonica/tokens/cube-red.webp',
    blue: '/assets/hansa-teutonica/tokens/cube-blue.webp',
    green: '/assets/hansa-teutonica/tokens/cube-green.webp',
    yellow: '/assets/hansa-teutonica/tokens/cube-yellow.webp',
    purple: '/assets/hansa-teutonica/tokens/cube-purple.webp',
  } as Record<PlayerColorId, string>,
  discs: {
    red: '/assets/hansa-teutonica/tokens/disc-red.webp',
    blue: '/assets/hansa-teutonica/tokens/disc-blue.webp',
    green: '/assets/hansa-teutonica/tokens/disc-green.webp',
    yellow: '/assets/hansa-teutonica/tokens/disc-yellow.webp',
    purple: '/assets/hansa-teutonica/tokens/disc-purple.webp',
  } as Record<PlayerColorId, string>,
  tokens: {
    bonusGold: '/assets/hansa-teutonica/tokens/bonus-gold.webp',
    bonusNormal: '/assets/hansa-teutonica/tokens/bonus-normal.webp',
    clavis: '/assets/hansa-teutonica/tokens/emblem-clavis.webp',
    bursa: '/assets/hansa-teutonica/tokens/emblem-bursa.webp',
    liber: '/assets/hansa-teutonica/tokens/emblem-liber.webp',
    privilegium: '/assets/hansa-teutonica/tokens/emblem-privilegium.webp',
  },
  trackIcon: (track: AbilityTrack): string => {
    switch (track) {
      case 'clavis':
        return '/assets/hansa-teutonica/tokens/emblem-clavis.webp';
      case 'bursa':
        return '/assets/hansa-teutonica/tokens/emblem-bursa.webp';
      case 'liber':
        return '/assets/hansa-teutonica/tokens/emblem-liber.webp';
      case 'privilegium':
        return '/assets/hansa-teutonica/tokens/emblem-privilegium.webp';
      case 'actions':
        return '/assets/hansa-teutonica/tokens/bonus-gold.webp';
    }
  },
} as const;
