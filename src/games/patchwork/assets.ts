/**
 * Local WebP artwork paths for Patchwork.
 * Every referenced asset under /assets/patchwork/ and /assets/hub/ is audited by
 * scripts/audit-assets.mjs and visually verified via checkerboard contact sheets.
 */
export const PATCHWORK_ASSETS = {
  hubCover: '/assets/hub/cover-patchwork.webp',
  tabletopBg: '/assets/patchwork/bg-tabletop.webp',
  quiltBoardLinen: '/assets/patchwork/quilt-board-linen.webp',
  timeBoardFelt: '/assets/patchwork/time-board-felt.webp',
  tokens: {
    button1: '/assets/patchwork/tokens/button-1.webp',
    button5: '/assets/patchwork/tokens/button-5.webp',
    tokenP1: '/assets/patchwork/tokens/token-p1.webp',
    tokenP2: '/assets/patchwork/tokens/token-p2.webp',
    neutralSpool: '/assets/patchwork/tokens/token-neutral.webp',
    leatherPatch: '/assets/patchwork/tokens/leather-patch.webp',
    bonus7x7: '/assets/patchwork/tokens/bonus-7x7.webp',
    scissors: '/assets/patchwork/tokens/scissors.webp',
  },
} as const;

/** Official Patchwork Automa cards (24 faces, the plain normal-deck back, 6 tactical backs). */
export function automaCardFace(cardNumber: number): string {
  return `/assets/patchwork/automa/card-${String(cardNumber).padStart(2, '0')}.webp`;
}

export function automaCardBack(deck: 'normal' | 'tactical', buttons: number | null): string {
  return deck === 'tactical' && buttons !== null
    ? `/assets/patchwork/automa/back-tactical-${buttons}.webp`
    : '/assets/patchwork/automa/back-normal.webp';
}
