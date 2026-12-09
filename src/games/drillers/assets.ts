import type { MechColor, MineralType } from './types';

export const DRILLERS_ASSETS = {
  tabletopBg: '/assets/drillers/bg-tabletop.webp',
  hubCover: '/assets/hub/cover_drillers.webp',
  cardBacks: {
    basic: '/assets/drillers/cards/card-back-basic.webp',
    advanced: '/assets/drillers/cards/card-back-advanced.webp',
  },
  tokens: {
    credit: '/assets/drillers/tokens/token-credit.webp',
    droneReady: '/assets/drillers/tokens/token-drone-ready.webp',
    droneSpent: '/assets/drillers/tokens/token-drone-spent.webp',
  },
  minerals: {
    silver: '/assets/drillers/tokens/mineral-silver.webp',
    gold: '/assets/drillers/tokens/mineral-gold.webp',
    sapphire: '/assets/drillers/tokens/mineral-sapphire.webp',
    emerald: '/assets/drillers/tokens/mineral-emerald.webp',
    ruby: '/assets/drillers/tokens/mineral-ruby.webp',
  } satisfies Record<MineralType, string>,
  mechs: {
    yellow: '/assets/drillers/mechs/mech-yellow.webp',
    red: '/assets/drillers/mechs/mech-red.webp',
    blue: '/assets/drillers/mechs/mech-blue.webp',
    purple: '/assets/drillers/mechs/mech-purple.webp',
  } satisfies Record<MechColor, string>,
} as const;
