import type { HotkeySpec } from '../../hub/CombatCutsceneShell';
import { generateRoomCode } from '../../hub/lanNetwork';
import type { SetupWave } from '../../hub/useSetupChoreography';
import { borderEnds, COALITION_HEX, isCourt, PAMIR_ASSETS, REGION_NAME } from './data';
import { bordersFor, isPrinted } from './engine';
import { PAX_PAMIR_CUTOUT_ASSETS } from './paxPamirCutoutAssets';
import type { ActKind, BattlePick, Card, Coalition, CourtCard, DominanceReport, Impact, PamirState, RegionId, Suit } from './types';

export const ACT_NAME: Record<ActKind, string> = {
  tax: 'Tax',
  gift: 'Gift',
  build: 'Build',
  move: 'Move',
  betray: 'Betray',
  battle: 'Battle',
};

export const IMPACT_LABEL: Record<Impact, string> = {
  road: 'Road',
  army: 'Army',
  spy: 'Spy',
  tribe: 'Tribe',
  leverage: '+2 ₹',
  favor: 'Favor',
  'favor-economic': 'Favor: Economic',
  'favor-military': 'Favor: Military',
  'favor-political': 'Favor: Political',
  'favor-intelligence': 'Favor: Intelligence',
};

export const SUIT_SYMBOL: Record<Suit, string> = {
  economic: '✦',
  military: '⚔',
  political: '♛',
  intelligence: '◉',
};

export const HELP = [
  'Take up to two actions per turn. Court cards of the favored suit act without using one of them.',
  'Buy from the priced Bazaar columns (0–5 rupees; doubled when Military is favored). Pay one rupee onto each card to the left in that row.',
  'Play a court card onto either end of your court. If another player rules its region, you owe them a bribe of one rupee per tribe they have there; you can pay, ask them to waive part of it, or cancel.',
  'Rule a region by having at least one tribe there and more tribes plus loyal armies than any other player has.',
  'Four Dominance Checks come out of the deck. If one coalition leads by 4+ blocks, its loyalists score by influence; otherwise players score by cylinders in play. The last check scores double.',
  'Court cards show special abilities; read them with ⓘ. Events do one thing when bought and another when discarded from the market.',
  'Wakhan, the official automated opponent, can join one or two players. Her AI cards and reasons are shown above the courts.',
  'A 4+ VP lead immediately after any Dominance Check ends the game in triumph.',
];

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
    subtitle: string;
    path: string;
  }
> = {
  transcaspia: {
    x: 256,
    y: 146,
    labelY: 105,
    subtitle: 'Bukhara & Steppe',
    path: 'M 88 79 L 452 79 Q 446 148 420 212 Q 255 204 88 224 Z',
  },
  kabul: {
    x: 590,
    y: 170,
    labelY: 114,
    subtitle: 'Durrani Seat',
    path: 'M 452 79 L 756 79 Q 742 174 714 266 Q 610 258 504 276 Q 466 238 420 212 Q 446 148 452 79 Z',
  },
  punjab: {
    x: 824,
    y: 276,
    labelY: 186,
    subtitle: 'Indus & Lahore',
    path: 'M 756 79 L 912 79 L 912 484 L 766 484 Q 746 374 714 266 Q 742 174 756 79 Z',
  },
  herat: {
    x: 280,
    y: 292,
    labelY: 244,
    subtitle: 'Western Citadel',
    path: 'M 88 224 Q 255 204 420 212 Q 466 238 504 276 Q 480 336 446 390 Q 268 358 88 356 Z',
  },
  persia: {
    x: 248,
    y: 426,
    labelX: 224,
    labelY: 390,
    subtitle: 'Qajar Frontier',
    path: 'M 88 356 Q 268 358 446 390 Q 476 436 496 484 L 88 484 Z',
  },
  kandahar: {
    x: 604,
    y: 374,
    labelY: 318,
    subtitle: 'Southern Passes',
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
    subtitle: 'Western Citadel',
    path: 'M 262 222 Q 340 210 420 212 Q 466 238 504 276 Q 470 380 458 484 L 300 484 Q 250 360 262 222 Z',
  },
  persia: {
    x: 175,
    y: 380,
    labelX: 175,
    labelY: 300,
    subtitle: 'Qajar Frontier',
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

export const HERO_PREVIEW_CARDS = [
  { img: '/assets/pax-pamir/printed/card-3.webp', title: 'Prince Akbar Khan', loyalty: 'afghan' as Coalition },
  { img: '/assets/pax-pamir/printed/card-70.webp', title: 'Alexander Griboyedov', loyalty: 'russian' as Coalition },
  { img: '/assets/pax-pamir/printed/card-24.webp', title: 'Ranjit Singh', loyalty: 'afghan' as Coalition },
  { img: '/assets/pax-pamir/printed/card-32.webp', title: 'Army of the Indus', loyalty: 'british' as Coalition },
];

export const WAKHAN_SEAT = { name: 'Wakhan', ai: true, wakhan: true };

export interface Draft {
  name: string;
  ai: boolean;
  loyalty: Coalition;
}

export function borderLabel(id: string): string {
  const [left, right] = borderEnds(id);
  return `${REGION_NAME[left]} – ${REGION_NAME[right]}`;
}

export function pickKey(pick: BattlePick): string {
  if (pick.kind === 'army') return `army:${pick.region}:${pick.coalition}`;
  if (pick.kind === 'tribe') return `tribe:${pick.region}:${pick.seat}`;
  if (pick.kind === 'road') return `road:${pick.border}:${pick.coalition}`;
  return `spy:${pick.owner}:${pick.index}:${pick.spy}`;
}

export function randomRoomCode(): string {
  return generateRoomCode('');
}

export const SEAT_CYLINDER_KEYS = ['blue', 'amber', 'red', 'ivory', 'black'] as const;

export function seatCylinderSrc(seat: number): string {
  const key = SEAT_CYLINDER_KEYS[seat % SEAT_CYLINDER_KEYS.length]!;
  return PAX_PAMIR_CUTOUT_ASSETS.cylinders[key];
}

/** A printed card shows a coalition only when it is a patriot. */
export function ribbonOf(card: CourtCard): string {
  return card.num && !card.patriot ? '#b9a27a' : COALITION_HEX[card.loyalty];
}

export function coalitionInk(coalition: Coalition): string {
  return coalition === 'russian' ? '#1c140a' : '#ffffff';
}


export const PAMIR_HOTKEYS: HotkeySpec[] = [
  { keys: ['E'], label: 'End Turn / Cleanup (when legal)' },
  { keys: ['1–9'], label: 'Answer the open question (printed rules)' },
  { keys: ['P'], label: 'Peek Board during Dominance / Battle cutscene' },
  { keys: ['L'], label: 'Toggle Court Chronicle log' },
  { keys: ['G'], label: 'Open Official Reference Sheets' },
  { keys: ['R'], label: 'Toggle Quick Rules Summary' },
  { keys: ['W'], label: 'Wakhan’s AI cards and decisions (when Wakhan plays)' },
  { keys: ['C'], label: 'Toggle Combat & Dominance Cutscenes ON / OFF' },
  { keys: ['?'], label: 'Open or close Keyboard Hotkeys' },
  { keys: ['Esc'], label: 'Close modals or cancel current selection' },
];

export interface PamirClashEvent {
  id: number;
  kind: 'dominance' | 'battle';
  title: string;
  subtitle: string;
  leftRole: string;
  leftName: string;
  leftSub: string;
  leftImg: string;
  leftBadge: string;
  rightRole: string;
  rightName: string;
  rightSub: string;
  rightImg: string;
  rightBadge: string;
  centerPrimary: string;
  centerSecondary?: string;
  dominance?: DominanceReport | null;
}

export const PAMIR_SETUP_WAVES: readonly SetupWave[] = [
  {
    id: 'board',
    label: 'Unfurling the Woven Afghanistan Cloth Map…',
    delayMs: 0,
  },
  {
    id: 'market',
    label: 'Dealing the Painted Bazaar Market (12 Opening Cards)…',
    delayMs: 420,
  },
  {
    id: 'courts',
    label: 'Setting Player Courts, Rupees & Cylinders…',
    delayMs: 1040,
  },
  {
    id: 'dock',
    label: 'Preparing Action Dock & Court Chronicle…',
    delayMs: 1560,
  },
];

