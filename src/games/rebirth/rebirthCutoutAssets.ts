import type { ClanId } from './types';

export const REBIRTH_DELUXE_ASSETS = {
  tabletopBg: '/assets/rebirth/bg-tabletop.webp',
  celticSeaBg: '/assets/rebirth/bg-celtic-sea.webp',
  hubCover: '/assets/hub/cover-rebirth.webp',
  castles: {
    orange: '/assets/rebirth/pieces/castle-orange.webp',
    beige: '/assets/rebirth/pieces/castle-beige.webp',
    pink: '/assets/rebirth/pieces/castle-pink.webp',
    blue: '/assets/rebirth/pieces/castle-blue.webp',
  } satisfies Record<ClanId, string>,
  cathedrals: {
    orange: '/assets/rebirth/pieces/cathedral-orange.webp',
    beige: '/assets/rebirth/pieces/cathedral-beige.webp',
    pink: '/assets/rebirth/pieces/cathedral-pink.webp',
    blue: '/assets/rebirth/pieces/cathedral-blue.webp',
  } satisfies Record<ClanId, string>,
} as const;
