import type { HotkeySpec } from '../../hub/CombatCutsceneShell';
import type { SetupWave } from '../../hub/useSetupChoreography';
import { bordersFor, busy, isPrinted, purchaseBlocker, purchaseCost } from './engine';
import { PAX_PAMIR_CUTOUT_ASSETS } from './paxPamirCutoutAssets';
import type { ActKind, Card, Coalition, PamirState, RegionId, Suit } from './types';
import { rupees } from './words';

export const ACT_NAME: Record<ActKind, string> = {
  tax: 'Tax',
  gift: 'Gift',
  build: 'Build',
  move: 'Move',
  betray: 'Betray',
  battle: 'Battle',
};

export const SUIT_SYMBOL: Record<Suit, string> = {
  economic: '✦',
  military: '⚔',
  political: '♛',
  intelligence: '◉',
};

/**
 * Geographic SVG geometry (0..1000 x 0..562.5 viewBox matching 16:9 silk cloth map)
 * Inner indigo embroidered frame: x ∈ [88, 912], y ∈ [79, 484].
 * Every adjacent pair shares an exact quadratic Bezier seam matching data.ts NEIGHBORS.
 */
export const REGION_GEO: Record<
  RegionId,
  {
    x: number;
    y: number;
    labelX?: number;
    labelY: number;
    /** How wide the pieces may spread, in % of the cloth. */
    room: number;
    path: string;
  }
> = {
  transcaspia: {
    x: 256,
    y: 146,
    labelY: 105,
    room: 30,
    path: 'M 88 79 L 452 79 Q 446 148 420 212 Q 255 204 88 224 Z',
  },
  kabul: {
    x: 590,
    y: 170,
    labelY: 114,
    room: 26,
    path: 'M 452 79 L 756 79 Q 742 174 714 266 Q 610 258 504 276 Q 466 238 420 212 Q 446 148 452 79 Z',
  },
  punjab: {
    x: 824,
    y: 276,
    labelY: 186,
    room: 15,
    path: 'M 756 79 L 912 79 L 912 484 L 766 484 Q 746 374 714 266 Q 742 174 756 79 Z',
  },
  herat: {
    x: 280,
    y: 292,
    labelY: 244,
    room: 32,
    path: 'M 88 224 Q 255 204 420 212 Q 466 238 504 276 Q 480 336 446 390 Q 268 358 88 356 Z',
  },
  persia: {
    x: 248,
    y: 426,
    labelX: 224,
    labelY: 390,
    room: 34,
    path: 'M 88 356 Q 268 358 446 390 Q 476 436 496 484 L 88 484 Z',
  },
  kandahar: {
    x: 604,
    y: 374,
    labelY: 318,
    room: 24,
    path: 'M 504 276 Q 610 258 714 266 Q 746 374 766 484 L 496 484 Q 476 436 446 390 Q 480 336 504 276 Z',
  },
};

export const BORDER_SEAMS: Record<string, { d: string; mx: number; my: number; angle: number }> = {
  'kabul|transcaspia': { d: 'M 452 79 Q 446 148 420 212', mx: 441, my: 147, angle: -77 },
  'herat|transcaspia': { d: 'M 88 224 Q 255 204 420 212', mx: 332, my: 210, angle: -2 },
  'herat|kabul': { d: 'M 420 212 Q 466 238 504 276', mx: 464, my: 241, angle: 37 },
  'herat|kandahar': { d: 'M 504 276 Q 480 336 446 390', mx: 478, my: 335, angle: -63 },
  'herat|persia': { d: 'M 88 356 Q 268 358 446 390', mx: 348, my: 372, angle: 7 },
  'kandahar|persia': { d: 'M 446 390 Q 476 436 496 484', mx: 474, my: 437, angle: 62 },
  'kabul|kandahar': { d: 'M 504 276 Q 610 258 714 266', mx: 610, my: 265, angle: -3 },
  'kabul|punjab': { d: 'M 756 79 Q 742 174 714 266', mx: 739, my: 173, angle: -77 },
  'kandahar|punjab': { d: 'M 714 266 Q 746 374 766 484', mx: 743, my: 375, angle: 77 },
};

/**
 * Printed-board geometry: on the real map Persia borders Transcaspia and Herat only
 * (never Kandahar), so Herat runs down to the southern frame between them.
 */
export const PRINTED_REGION_GEO: typeof REGION_GEO = {
  ...REGION_GEO,
  transcaspia: {
    ...REGION_GEO.transcaspia,
    path: 'M 88 79 L 452 79 Q 446 148 420 212 Q 340 210 262 222 Q 175 222 88 236 Z',
  },
  herat: {
    x: 375,
    y: 330,
    labelX: 375,
    labelY: 280,
    room: 19,
    path: 'M 262 222 Q 340 210 420 212 Q 466 238 504 276 Q 470 380 458 484 L 300 484 Q 250 360 262 222 Z',
  },
  persia: {
    x: 175,
    y: 380,
    labelX: 175,
    labelY: 300,
    room: 16,
    path: 'M 88 236 Q 175 222 262 222 Q 250 360 300 484 L 88 484 Z',
  },
  kandahar: {
    ...REGION_GEO.kandahar,
    x: 612,
    path: 'M 504 276 Q 610 258 714 266 Q 746 374 766 484 L 458 484 Q 470 380 504 276 Z',
  },
};

export const PRINTED_BORDER_SEAMS: Record<string, { d: string; mx: number; my: number; angle: number }> = {
  'kabul|transcaspia': BORDER_SEAMS['kabul|transcaspia']!,
  'herat|kabul': BORDER_SEAMS['herat|kabul']!,
  'kabul|kandahar': BORDER_SEAMS['kabul|kandahar']!,
  'kabul|punjab': BORDER_SEAMS['kabul|punjab']!,
  'kandahar|punjab': BORDER_SEAMS['kandahar|punjab']!,
  'persia|transcaspia': { d: 'M 88 236 Q 175 222 262 222', mx: 175, my: 225, angle: -4 },
  'herat|transcaspia': { d: 'M 262 222 Q 340 210 420 212', mx: 340, my: 213, angle: 0 },
  'herat|persia': { d: 'M 262 222 Q 250 360 300 484', mx: 266, my: 356, angle: 80 },
  'herat|kandahar': { d: 'M 504 276 Q 470 380 458 484', mx: 476, my: 380, angle: -80 },
};

export function mapGeometry(game: PamirState) {
  const printed = isPrinted(game);
  return {
    geo: printed ? PRINTED_REGION_GEO : REGION_GEO,
    seams: printed ? PRINTED_BORDER_SEAMS : BORDER_SEAMS,
    borders: bordersFor(game),
  };
}

export const BORDER_SUITS: readonly Suit[] = ['political', 'intelligence', 'economic', 'military'];
export const VP_TRACK_STOPS = Array.from({ length: 17 }, (_, i) => i);

export function vpTrackCoord(vp: number): { leftPct: number; topPct: number } {
  const clamped = Math.max(0, Math.min(16, vp));
  // 0..10 run left-to-right across the top embroidered floral border;
  // 11..16 run right-to-left along the bottom-right floral border (compact, symmetrical).
  if (clamped <= 10) {
    return { leftPct: 12 + clamped * 7.6, topPct: 6.4 };
  }
  const idx = clamped - 11; // 0..5
  return { leftPct: 88 - idx * 7.6, topPct: 93.4 };
}

export const SEAT_CYLINDER_KEYS = ['blue', 'amber', 'red', 'ivory', 'black'] as const;
/** The same in the waiting room. */
export const SEAT_COLORS: readonly string[] = ['#2f62a3', '#b8691a', '#a62f2f', '#8d8265', '#3a3d46'];

export type Place = { in: 'market'; row: number; col: number; rupees: number } | { in: 'hand' | 'court'; seat: number; index: number };

/** Why the active player cannot buy this card. */
export function buyBlocker(game: PamirState, row: number, col: number): string | null {
  if (isPrinted(game)) return busy(game) ? 'Finish what is open first.' : purchaseBlocker(game, row, col);
  const card = game.market[row]?.[col]?.card;
  const cost = purchaseCost(game, row, col);
  const { rupees: purse } = game.players[game.active]!;
  if (!card) return 'There is no card.';
  if (game.pending) return 'Finish discarding first.';
  if (game.actionsTaken >= 2) return 'Both actions are used up.';
  if (game.tainted.includes(card.id)) return 'You placed a rupee on this card this turn, so you cannot buy it now.';
  return purse < cost ? `It costs ${rupees(cost)}, and you have ${purse}.` : null;
}

/** Where a card lies now; null once it is gone. */
export function placeOf(game: PamirState, cardId: string): { card: Card; place: Place } | null {
  for (const [row, slots] of game.market.entries()) {
    const col = slots.findIndex((slot) => slot.card?.id === cardId);
    if (col >= 0) return { card: slots[col]!.card!, place: { in: 'market', row, col, rupees: slots[col]!.rupees } };
  }
  for (const person of game.players) {
    for (const pile of ['court', 'hand'] as const) {
      const index = person[pile].findIndex((card) => card.id === cardId);
      if (index >= 0) return { card: person[pile][index]!, place: { in: pile, seat: person.id, index } };
    }
  }
  return null;
}

export function seatCylinderSrc(seat: number): string {
  const key = SEAT_CYLINDER_KEYS[seat % SEAT_CYLINDER_KEYS.length]!;
  return PAX_PAMIR_CUTOUT_ASSETS.cylinders[key];
}

export function coalitionInk(coalition: Coalition): string {
  return coalition === 'russian' ? '#1c140a' : '#ffffff';
}

export const PAMIR_HOTKEYS: HotkeySpec[] = [
  { keys: ['E'], label: 'End your turn' },
  { keys: ['1–9'], label: 'Answer an open question' },
  { keys: ['S'], label: 'If it were scored now' },
  { keys: ['L'], label: 'What happened so far' },
  { keys: ['G'], label: 'All the rules' },
  { keys: ['W'], label: 'How Wakhan decides, when she plays' },
  { keys: ['C'], label: 'Scenes for battles and checks on or off' },
  { keys: ['P'], label: 'Look at the table while a scene is open' },
  { keys: ['Esc'], label: 'Close, or choose again' },
  { keys: ['?'], label: 'This list' },
];

/** Each line stays long enough to be read. */
export const SETUP_LINE_MS = 1100;
export const PAMIR_SETUP_WAVES: readonly SetupWave[] = [
  { id: 'board', label: 'The map is rolled out', delayMs: 0 },
  { id: 'market', label: 'The market is laid out', delayMs: SETUP_LINE_MS },
  { id: 'own', label: 'Everybody gets 4 rupees and 10 pieces', delayMs: 2 * SETUP_LINE_MS },
];
