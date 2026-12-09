import type { MechColor, MineralType } from './types';

export const DRILLERS_ASSETS = {
  tabletopBg: '/assets/drillers/bg-tabletop.webp',
  hubCover: '/assets/hub/cover_drillers.webp',
  cardBacks: {
    basic: '/assets/drillers/cards/card-back-basic.webp',
    advanced: '/assets/drillers/cards/card-back-advanced.webp',
  },
  cards: {
    'start-torso': '/assets/drillers/cards/start-torso.webp',
    'start-thruster': '/assets/drillers/cards/start-thruster.webp',
    'start-auger': '/assets/drillers/cards/start-auger.webp',
    'start-cell': '/assets/drillers/cards/start-cell.webp',
    'start-clunker': '/assets/drillers/cards/start-clunker.webp',
    'card-damage': '/assets/drillers/cards/card-damage.webp',
    'basic-hydraulic-drill': '/assets/drillers/cards/basic-hydraulic-drill.webp',
    'basic-cable-hoist': '/assets/drillers/cards/basic-cable-hoist.webp',
    'basic-high-octane': '/assets/drillers/cards/basic-high-octane.webp',
    'basic-field-welder': '/assets/drillers/cards/basic-field-welder.webp',
    'basic-seismic-scan': '/assets/drillers/cards/basic-seismic-scan.webp',
    'basic-ore-chute': '/assets/drillers/cards/basic-ore-chute.webp',
    'basic-perm-refinery': '/assets/drillers/cards/basic-perm-refinery.webp',
    'basic-perm-cryo': '/assets/drillers/cards/basic-perm-cryo.webp',
    'adv-zero-cost-overclock': '/assets/drillers/cards/adv-zero-cost-overclock.webp',
    'adv-plasma-bore': '/assets/drillers/cards/adv-plasma-bore.webp',
    'adv-grav-elevator': '/assets/drillers/cards/adv-grav-elevator.webp',
    'adv-overflow-converter': '/assets/drillers/cards/adv-overflow-converter.webp',
    'adv-fusion-core': '/assets/drillers/cards/adv-fusion-core.webp',
    'adv-swarm-dock': '/assets/drillers/cards/adv-swarm-dock.webp',
    'adv-nanite-bay': '/assets/drillers/cards/adv-nanite-bay.webp',
    'adv-quantum-excavator': '/assets/drillers/cards/adv-quantum-excavator.webp',
    'adv-perm-deep-cutter': '/assets/drillers/cards/adv-perm-deep-cutter.webp',
    'adv-perm-winch': '/assets/drillers/cards/adv-perm-winch.webp',
    'adv-perm-welder': '/assets/drillers/cards/adv-perm-welder.webp',
    'adv-perm-relay': '/assets/drillers/cards/adv-perm-relay.webp',
  } as Record<string, string>,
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

export function getDrillerCardArtUrl(cardId: string): string | undefined {
  return DRILLERS_ASSETS.cards[cardId];
}
