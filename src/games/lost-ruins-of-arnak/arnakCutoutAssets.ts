import type { PlayerColor, Res } from './types';

export const ARNAK_DELUXE_ASSETS = {
  tabletopBg: '/assets/arnak/bg-tabletop.webp',
  hubCover: '/assets/hub/cover-lost-ruins-of-arnak.webp',
  resources3d: {
    coin: '/assets/arnak/tokens/resource-coin-3d.webp',
    compass: '/assets/arnak/tokens/resource-compass-3d.webp',
    tablet: '/assets/arnak/tokens/resource-tablet-3d.webp',
    arrowhead: '/assets/arnak/tokens/resource-arrowhead-3d.webp',
    jewel: '/assets/arnak/tokens/resource-ruby-3d.webp',
  } satisfies Record<Res, string>,
  archaeologists: {
    red: '/assets/arnak/tokens/meeple-archaeologist-red.webp',
    blue: '/assets/arnak/tokens/meeple-archaeologist-blue.webp',
    green: '/assets/arnak/tokens/meeple-archaeologist-green.webp',
    yellow: '/assets/arnak/tokens/meeple-archaeologist-yellow.webp',
  } satisfies Record<PlayerColor, string>,
} as const;
