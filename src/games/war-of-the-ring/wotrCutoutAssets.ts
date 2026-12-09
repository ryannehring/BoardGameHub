import type { ActionDieFace } from './types';

export const WOTR_CUTOUT_ASSETS = {
  fpDice: {
    character: '/assets/wotr/dice/die-fp-character.webp',
    army: '/assets/wotr/dice/die-fp-army.webp',
    muster: '/assets/wotr/dice/die-fp-muster.webp',
    event: '/assets/wotr/dice/die-fp-event.webp',
    muster_army: '/assets/wotr/dice/die-fp-muster-army.webp',
    will_of_the_west: '/assets/wotr/dice/die-fp-will-of-the-west.webp',
  } satisfies Partial<Record<ActionDieFace, string>>,
  shadowDice: {
    character: '/assets/wotr/dice/die-shadow-character.webp',
    army: '/assets/wotr/dice/die-shadow-army.webp',
    muster: '/assets/wotr/dice/die-shadow-muster.webp',
    event: '/assets/wotr/dice/die-shadow-event.webp',
    muster_army: '/assets/wotr/dice/die-shadow-muster-army.webp',
    eye: '/assets/wotr/dice/die-shadow-eye.webp',
  } satisfies Partial<Record<ActionDieFace, string>>,
  units: {
    fpRegular: '/assets/wotr/units/unit-fp-regular.webp',
    fpElite: '/assets/wotr/units/unit-fp-elite.webp',
    shadowRegular: '/assets/wotr/units/unit-shadow-regular.webp',
    shadowElite: '/assets/wotr/units/unit-shadow-elite.webp',
    nazgul: '/assets/wotr/units/unit-nazgul.webp',
    huntTileEye: '/assets/wotr/hunt/tile-hunt-eye.webp',
  },
} as const;
