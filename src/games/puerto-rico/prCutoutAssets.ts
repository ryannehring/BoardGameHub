import type { GoodType } from './types';

export const PR_CUTOUT_ASSETS = {
  tabletopBg: '/assets/puerto-rico/bg-tabletop.webp',
  colonist: '/assets/puerto-rico/tokens/meeple-colonist.webp',
  barrels: {
    corn: '/assets/puerto-rico/tokens/barrel-corn.webp',
    indigo: '/assets/puerto-rico/tokens/barrel-indigo.webp',
    sugar: '/assets/puerto-rico/tokens/barrel-sugar.webp',
    tobacco: '/assets/puerto-rico/tokens/barrel-tobacco.webp',
    coffee: '/assets/puerto-rico/tokens/barrel-coffee.webp',
  } satisfies Record<GoodType, string>,
} as const;
