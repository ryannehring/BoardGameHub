/**
 * Patchwork Automa — the official solo opponent by Lines J. Hutter & Morten Monrad Pedersen
 * (Automa Factory), published by Lookout Games (2018).
 *
 * Every number below was read off the printed card faces (24 Automa cards, two decks) and the
 * four-page English rules sheet. Pure data + pure decision helpers: no React, no randomness.
 */
import { listNames } from '../../hub/words';
import { TRACK_LAST_SPACE, PATCH_BY_ID } from './data';
import type {
  AutomaDeckKind,
  AutomaDecision,
  AutomaFilter,
  AutomaFilterStep,
  AutomaLevel,
  PatchDef,
} from './types';

export interface AutomaCardDef {
  /** Card number printed bottom-left (1–24). It has no effect during play. */
  number: number;
  deck: AutomaDeckKind;
  /** Virtual buttons shown at the top: Automa can take a patch costing at most this. */
  buttons: number;
  /** Filters 1–3 printed on the card, applied top to bottom. Card 12 prints none. */
  filters: readonly AutomaFilter[];
  /** Buttons Automa gets each time it triggers button income (bottom right, 0–5). */
  income: number;
}

const T: AutomaFilter = 'time';
const B: AutomaFilter = 'buttons';
const S: AutomaFilter = 'size';
const N: AutomaFilter = 'neutral';

/** Normal deck: cards 1–12, no buttons on the back. */
export const AUTOMA_NORMAL_DECK: readonly AutomaCardDef[] = [
  { number: 1, deck: 'normal', buttons: 1, filters: [T, B, N], income: 4 },
  { number: 2, deck: 'normal', buttons: 2, filters: [T, B, N], income: 4 },
  { number: 3, deck: 'normal', buttons: 3, filters: [T, S, N], income: 3 },
  { number: 4, deck: 'normal', buttons: 4, filters: [T, S, N], income: 1 },
  { number: 5, deck: 'normal', buttons: 5, filters: [T, B, N], income: 1 },
  { number: 6, deck: 'normal', buttons: 6, filters: [T, S, N], income: 0 },
  { number: 7, deck: 'normal', buttons: 7, filters: [B, S, N], income: 0 },
  { number: 8, deck: 'normal', buttons: 8, filters: [S, B, N], income: 0 },
  { number: 9, deck: 'normal', buttons: 8, filters: [B, T, N], income: 0 },
  { number: 10, deck: 'normal', buttons: 10, filters: [B, S, N], income: 0 },
  { number: 11, deck: 'normal', buttons: 10, filters: [B, S, N], income: 0 },
  { number: 12, deck: 'normal', buttons: 0, filters: [], income: 5 },
];

/** Tactical deck: cards 13–24, their button value is also printed on the back. */
export const AUTOMA_TACTICAL_DECK: readonly AutomaCardDef[] = [
  { number: 13, deck: 'tactical', buttons: 1, filters: [T, B, N], income: 5 },
  { number: 14, deck: 'tactical', buttons: 1, filters: [T, S, N], income: 4 },
  { number: 15, deck: 'tactical', buttons: 3, filters: [T, B, N], income: 4 },
  { number: 16, deck: 'tactical', buttons: 3, filters: [T, S, N], income: 3 },
  { number: 17, deck: 'tactical', buttons: 4, filters: [T, B, N], income: 1 },
  { number: 18, deck: 'tactical', buttons: 4, filters: [T, S, N], income: 1 },
  { number: 19, deck: 'tactical', buttons: 6, filters: [T, S, N], income: 0 },
  { number: 20, deck: 'tactical', buttons: 6, filters: [B, S, N], income: 0 },
  { number: 21, deck: 'tactical', buttons: 8, filters: [S, B, N], income: 0 },
  { number: 22, deck: 'tactical', buttons: 8, filters: [B, S, N], income: 0 },
  { number: 23, deck: 'tactical', buttons: 10, filters: [B, T, N], income: 0 },
  { number: 24, deck: 'tactical', buttons: 10, filters: [S, B, N], income: 0 },
];

export const AUTOMA_CARD_BY_NUMBER: Readonly<Record<number, AutomaCardDef>> =
  Object.fromEntries(
    [...AUTOMA_NORMAL_DECK, ...AUTOMA_TACTICAL_DECK].map((c) => [c.number, c])
  );

export function getAutomaDeck(kind: AutomaDeckKind): readonly AutomaCardDef[] {
  return kind === 'tactical' ? AUTOMA_TACTICAL_DECK : AUTOMA_NORMAL_DECK;
}

/** Cards discarded unseen at setup. */
export const AUTOMA_SETUP_DISCARDS = 2;

export interface AutomaLevelDef {
  level: AutomaLevel;
  name: string;
  /** The 7×7 marker button goes this many spaces before the final space. */
  spacesFromEnd: number;
  scoresButtons: boolean;
  scoresPatchesWithButtons: boolean;
  scoresButtonsOnPatches: boolean;
}

export const AUTOMA_LEVELS: readonly AutomaLevelDef[] = [
  { level: 1, name: 'Intern', spacesFromEnd: 1, scoresButtons: false, scoresPatchesWithButtons: false, scoresButtonsOnPatches: false },
  { level: 2, name: 'Apprentice', spacesFromEnd: 9, scoresButtons: true, scoresPatchesWithButtons: false, scoresButtonsOnPatches: false },
  { level: 3, name: 'Fellow', spacesFromEnd: 12, scoresButtons: true, scoresPatchesWithButtons: true, scoresButtonsOnPatches: false },
  { level: 4, name: 'Master', spacesFromEnd: 15, scoresButtons: true, scoresPatchesWithButtons: false, scoresButtonsOnPatches: true },
  { level: 5, name: 'Legend', spacesFromEnd: 18, scoresButtons: true, scoresPatchesWithButtons: true, scoresButtonsOnPatches: true },
];

export const ROMAN: Record<AutomaLevel, string> = { 1: 'I', 2: 'II', 3: 'III', 4: 'IV', 5: 'V' };

export function getAutomaLevel(level: AutomaLevel): AutomaLevelDef {
  return AUTOMA_LEVELS[level - 1] ?? AUTOMA_LEVELS[0];
}

/** "the 7 by 7, its buttons and 1 for each patch with buttons" */
export function automaScores({ scoresButtons, scoresPatchesWithButtons, scoresButtonsOnPatches }: AutomaLevelDef): string {
  return listNames([
    'the 7 by 7',
    ...(scoresButtons ? ['its buttons'] : []),
    ...(scoresPatchesWithButtons ? ['1 for each patch with buttons'] : []),
    ...(scoresButtonsOnPatches ? ['1 for each button on its patches'] : []),
  ]);
}

export function getAutomaMarkerSpace(level: AutomaLevel): number {
  return TRACK_LAST_SPACE - getAutomaLevel(level).spacesFromEnd;
}

export const AUTOMA_FILTER_LABEL: Record<AutomaFilter, string> = {
  time: 'Stays behind you',
  buttons: 'Most buttons',
  size: 'Most squares',
  neutral: 'Last in the row',
};

export const AUTOMA_FILTER_TEXT: Record<AutomaFilter, string> = {
  time: 'its token does not pass yours.',
  buttons: 'the patch with the most buttons sewn on.',
  size: 'the patch that covers the most squares.',
  neutral: 'of the three patches on offer, the one that comes last.',
};

export interface AutomaChoiceInput {
  /** Patch ids at circle positions 0..2 (fewer near the end of the game). */
  nextPatchIds: readonly string[];
  automaPos: number;
  opponentPos: number;
  card: AutomaCardDef;
}

export interface AutomaChoice {
  affordable: number[];
  outcome: AutomaDecision['outcome'];
  steps: AutomaFilterStep[];
  chosenCircleIndex: number | null;
}

function keepBest(
  cands: readonly number[],
  score: (idx: number) => number
): number[] {
  const best = Math.max(...cands.map(score));
  return cands.filter((i) => score(i) === best);
}

/**
 * Pure Automa patch choice (rules: "Automa's Turn" cases A/B/C and the Filters box).
 * Returns circle indices so callers can describe and apply it.
 */
export function chooseAutomaPatch(input: AutomaChoiceInput): AutomaChoice {
  const { nextPatchIds, automaPos, opponentPos, card } = input;
  const patches: PatchDef[] = nextPatchIds
    .slice(0, 3)
    .map((id) => PATCH_BY_ID[id])
    .filter((p): p is PatchDef => Boolean(p));
  const affordable = patches
    .map((p, i) => ({ p, i }))
    .filter(({ p }) => p.buttonCost <= card.buttons)
    .map(({ i }) => i);

  if (affordable.length === 0) {
    return { affordable, outcome: 'pass', steps: [], chosenCircleIndex: null };
  }
  if (affordable.length === 1) {
    return { affordable, outcome: 'single', steps: [], chosenCircleIndex: affordable[0] };
  }

  let cands = affordable;
  const steps: AutomaFilterStep[] = [];
  for (const filter of card.filters) {
    if (cands.length <= 1) break;
    let kept: number[];
    if (filter === 'time') {
      kept = cands.filter(
        (i) => Math.min(TRACK_LAST_SPACE, automaPos + patches[i].timeCost) <= opponentPos
      );
    } else if (filter === 'buttons') {
      kept = keepBest(cands, (i) => patches[i].buttonIncome);
    } else if (filter === 'size') {
      kept = keepBest(cands, (i) => patches[i].cells.length);
    } else {
      kept = keepBest(cands, (i) => i);
    }
    if (kept.length === 0) {
      steps.push({ filter, kept: [...cands], skipped: true });
      continue;
    }
    steps.push({ filter, kept, skipped: false });
    cands = kept;
  }
  // Every card with more than one affordable patch ends on the neutral-token filter, which
  // always leaves one; the fallback only guards against malformed data.
  const chosen = cands.length === 1 ? cands[0] : Math.max(...cands);
  return { affordable, outcome: 'filtered', steps, chosenCircleIndex: chosen };
}

export function describePatchList(ids: readonly string[], idxs: readonly number[]): string {
  const names = idxs.map((i) => PATCH_BY_ID[ids[i]]?.name ?? '?');
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}
