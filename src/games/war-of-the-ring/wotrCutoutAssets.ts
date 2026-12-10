import type { ActionDieFace } from './types';

export const WOTR_CUTOUT_ASSETS = {
  tabletopBg: '/assets/wotr/bg-tabletop.webp',
  paintedBoard: '/assets/wotr/board-hd.webp',
  crests: {
    fp: '/assets/wotr/tokens/crest-fp.webp',
    shadow: '/assets/wotr/tokens/crest-shadow.webp',
  },
  tokens: {
    fellowship: '/assets/wotr/tokens/fellowship_counter.webp',
    corruption: '/assets/wotr/tokens/corruption_marker.webp',
    vpFp: '/assets/wotr/tokens/vp_fp.webp',
    vpShadow: '/assets/wotr/tokens/vp_shadow.webp',
  },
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
    fpLeader: '/assets/wotr/units/unit-fp-leader.webp',
    shadowRegular: '/assets/wotr/units/unit-shadow-regular.webp',
    shadowElite: '/assets/wotr/units/unit-shadow-elite.webp',
    nazgul: '/assets/wotr/units/unit-nazgul.webp',
    huntTileEye: '/assets/wotr/hunt/tile-hunt-eye.webp',
  },
} as const;
