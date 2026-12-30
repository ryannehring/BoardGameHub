import type { HotkeySpec } from '../../hub/CombatCutsceneShell';
import { shuffleArray } from '../../hub/random';
import type { SetupWave } from '../../hub/useSetupChoreography';
import { getRosterList } from './fighters';
import type { FighterId } from './types';

export type Side = 0 | 1;
export const SIDES = [0, 1] as const;

export type Team = [FighterId, FighterId];

/** The rulebook's teams for a first match. */
export const FIRST_TEAMS: readonly Team[] = [['joan', 'ching-shih'], ['bodvar', 'wong-fei-hung']];

export const AI_NAMES = ['Nora'];

const free = (taken: readonly string[], legacy: boolean): FighterId[] =>
  getRosterList(legacy).map((f) => f.id).filter((id) => !taken.includes(id));

/** What somebody has picked, without fighters of the other team or from a box that stays closed. Gaps are filled. */
export function freeTeam(wish: readonly string[], taken: readonly string[], legacy: boolean): Team {
  const open = free(taken, legacy);
  const picked = open.filter((id) => wish.includes(id)).sort((a, b) => wish.indexOf(a) - wish.indexOf(b));
  const ready = FIRST_TEAMS.find((team) => team.every((id) => open.includes(id))) ?? [];
  return [...new Set([...picked, ...ready, ...open])].slice(0, 2) as Team;
}

export const surpriseTeam = (taken: readonly string[], legacy: boolean): Team => shuffleArray(free(taken, legacy)).slice(0, 2) as Team;

/** Brings a card of a long row into sight. Only the row moves, never the page. */
export function showInRow(row: Element | null, card: Element | null | undefined): void {
  if (!row || !card) return;
  const [at, box] = [card.getBoundingClientRect(), row.getBoundingClientRect()];
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  row.scrollTo({ left: row.scrollLeft + at.left - box.left - (box.width - at.width) / 2, behavior: still ? 'instant' : 'smooth' });
}

export const TAG_TEAM_SETUP_WAVES: readonly SetupWave[] = [
  { id: 'board', label: 'The ring is set up…', delayMs: 0 },
  { id: 'fighters', label: 'The fighters come in…', delayMs: 320 },
  { id: 'decks', label: 'Everybody gets two cards…', delayMs: 920 },
  { id: 'stage', label: 'Ready for the first fight!', delayMs: 1480 },
];

export const TAG_TEAM_HOTKEYS: HotkeySpec[] = [
  { keys: ['Space', 'Enter'], label: 'Go on: turn over the next card, or lock in the new one' },
  { keys: ['1', '–', '3'], label: 'Pick one of the three new cards, or answer a question' },
  { keys: ['←', '→'], label: 'Move the new card in your row' },
  { keys: ['A'], label: 'Cards turn over by themselves, on or off' },
  { keys: ['P'], label: 'Look at the table during a scene' },
  { keys: ['L'], label: 'What happened so far' },
  { keys: ['G'], label: 'All the rules' },
  { keys: ['C'], label: 'Fight scenes on or off' },
  { keys: ['?'], label: 'These keys' },
  { keys: ['Esc'], label: 'Close what is open' },
];
