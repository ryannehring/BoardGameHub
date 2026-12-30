import type { CountRow } from '../../hub/finalCount';
import { personOf, type Person } from '../../hub/words';
import { PATCHWORK_ASSETS } from './assets';
import { TRACK_LAST_SPACE } from './data';
import { getAvailablePatches, getOpponentId, getScoreBreakdown, isAutomaSeat, type MovePreview } from './engine';
import type { LogEntry, PatchDef, PatchworkEvent, PatchworkState, PlayerId, ScoreBreakdown } from './types';

/* The game in plain words. The phone, the laptop and the help all take their sentences from here. */

export const count = (n: number, one: string): string => `${n} ${one}${n === 1 ? '' : 's'}`;

/** "7 squares, 2 buttons sewn on" */
export const patchText = ({ cells, buttonIncome }: Pick<PatchDef, 'cells' | 'buttonIncome'>): string =>
  `${count(cells.length, 'square')}${buttonIncome ? `, ${count(buttonIncome, 'button')} sewn on` : ''}`;

/** Under "Advance for 4 buttons": what else it brings, or how far it goes. */
export function advanceNote({ incomeButtons, leatherSpaces, reachesFinish }: MovePreview, other: string): string {
  const free = leatherSpaces.length === 1 ? 'a free patch' : `${leatherSpaces.length} free patches`;
  return leatherSpaces.length ? `Plus ${incomeButtons ? `${count(incomeButtons, 'button')} and ` : ''}${free}`
    : incomeButtons ? `Plus ${incomeButtons} at the blue button`
    : reachesFinish ? 'To the last space'
    : `To the space after ${other}`;
}

/** Whoever has to do something now. */
export const actingId = ({ pendingPrompt, activePlayerId }: PatchworkState): PlayerId => pendingPrompt?.playerId ?? activePlayerId;

/** The one who has moved last is on again. */
export function goesAgain({ log, turn, activePlayerId }: PatchworkState): boolean {
  const last = log.filter((e) => e.turn < turn && e.by !== 'seat').pop();
  return last?.actorId === activePlayerId;
}

export interface Table {
  state: PatchworkState;
  /** The seat of this device, or null for somebody who only watches. */
  meId: PlayerId | null;
  /** Several people play on this device, so nobody is simply "you". */
  shared?: boolean;
  /** Something is on its way to the cloth. */
  placing?: { free: boolean; /** Where it lies now, or null if it lies nowhere yet. */ fits: boolean | null; /** Buttons that are missing to buy it. */ short: number; anywhere: boolean } | null;
  /** The winner has been named on this device. */
  counted?: boolean;
}

/** Whose turn it is, and what this player does now. Short: on a small phone there is one row for it, and two for the news. */
export function nowText({ state, meId, shared = false, placing, counted }: Table): string {
  const { players, pendingPrompt } = state;
  if (state.phase === 'game-over') return counted ? overText(state, shared ? null : meId) : 'That was the last move. Now the points are counted.';
  const id = actingId(state);
  const acting = players[id];
  const other = players[getOpponentId(id)];
  const mine = id === meId && !acting.ai;
  const who = personOf(acting.name, mine && !shared);
  const than = personOf(other.name, other.id === meId && !shared).low;

  if (placing?.free) {
    if (placing.fits === null) return 'A free patch! Tap an empty square.';
    return placing.fits ? 'Is this the right square? Then tap Stitch.' : 'This square is covered. Tap an empty one.';
  }
  if (placing) {
    if (!placing.anywhere) return 'This one fits nowhere on your cloth any more.';
    if (!placing.fits) return 'It does not fit there. Move it, Rotate or Flip.';
    if (placing.short > 0) return `${count(placing.short, 'button')} short. You can try it out, but not buy it yet.`;
    return mine ? 'Drag it where you want it, then tap Stitch.' : 'Try it out. You can buy it when it is your turn.';
  }

  if (mine) {
    const start = goesAgain(state) ? `${who.name} ${shared ? 'goes' : 'go'} again.` : shared ? `${who.whose} turn.` : 'Your turn.';
    // Why a patch cannot be bought is written on it.
    return `${start} ${getAvailablePatches(state, id).some((o) => o.isLegal) ? 'Buy a patch, or Advance.' : 'You can only Advance.'}`;
  }

  if (shared) return `${who.name} is next.`;

  const automa = isAutomaSeat(state, id);
  const playing = acting.standIn ? `The computer (for ${id === meId ? 'you' : acting.name})` : who.name;
  const now = pendingPrompt ? `${playing} is placing a free patch.`
    : other.timePos >= TRACK_LAST_SPACE ? `${playing} plays on until the last space.`
    : goesAgain(state) ? `${playing} goes again${acting.timePos < other.timePos ? `, still behind ${than}` : ': the token on top plays'}.`
    : automa ? `${playing} turns over its next card.`
    : `${playing} is choosing.`;
  return meId === null ? `You are watching. ${now}` : now;
}

/** What a free patch is good for. There may be a second one from the same move. */
export const freeNote = ({ pendingPrompt }: PatchworkState): string =>
  `It covers one square, and that saves 2 points.${pendingPrompt?.remainingSpaces.length ? ' Then comes another one.' : ''}`;

/** Why the one who has just moved is on again, or null if that is not so. */
export function whyAgain(state: PatchworkState, meId: PlayerId | null): string | null {
  if (state.phase !== 'playing' || state.pendingPrompt || !goesAgain(state)) return null;
  const mover = state.players[state.activePlayerId];
  const other = state.players[getOpponentId(mover.id)];
  const who = personOf(mover.name, mover.id === meId);
  const than = personOf(other.name, other.id === meId);
  return other.timePos >= TRACK_LAST_SPACE ? `${than.name} ${than.is} at the end already.`
    : mover.timePos < other.timePos ? `${who.name} ${who.is} still behind ${than.low} on the track.`
    : `On the same space as ${than.low}, but ${who.whose} token is on top.`;
}

/** "The game is over: Max won with 22 points, you have 16." */
function overText(state: PatchworkState, meId: PlayerId | null): string {
  const id = state.winnerId ?? 'p1';
  const points = (of: PlayerId) => getScoreBreakdown(state, of).finalScore;
  const winner = personOf(state.players[id].name, id === meId);
  const loser = personOf(state.players[getOpponentId(id)].name, getOpponentId(id) === meId);
  return state.tiebreakerUsed
    ? `The game is over: ${count(points(id), 'point')} each, and ${winner.low} got to the last space first.`
    : `The game is over: ${winner.low} won with ${count(points(id), 'point')}, ${loser.low} ${loser.has} ${points(getOpponentId(id))}.`;
}

/** "Max bought Loom Frame for 2 buttons and moved 1 space." Lines without a name are from matches of an older version. */
export function logText({ actorId, name, text, by }: LogEntry, meId: PlayerId | null): string {
  if (!name) return text;
  const who = personOf(name, actorId === meId);
  return `${by === 'computer' ? `The computer (for ${who.low})` : who.name} ${text}`;
}

/** More than this nobody reads. */
const MOST_NEWS = 12;

/**
 * What the others have done since the last move of `playerId`, the newest first. If nothing has happened since,
 * it is what that move has brought. For somebody who only watches, it is what happened lately.
 */
export function newsFor(log: readonly LogEntry[], playerId: PlayerId | null, meId: PlayerId | null): string[] {
  const own = (e: LogEntry) => e.actorId === playerId && !e.by;
  let from = log.length;
  while (from > 0 && !own(log[from - 1])) from -= 1;
  if (from === log.length) while (from > 0 && own(log[from - 1]) && log[from - 1].turn === log[log.length - 1].turn) from -= 1;
  return log.slice(Math.max(from, log.length - MOST_NEWS)).reverse().map((entry) => logText(entry, meId));
}

export function sceneText(event: PatchworkEvent, who: Person, automa = false): { kicker: string; title: string; text: string } | null {
  switch (event.kind) {
    case 'seven-by-seven':
      return { kicker: '7 by 7', title: `${who.name} filled a square of 7 by 7!`, text: 'Only the first one gets this: 7 points at the end.' };
    case 'automa-bonus':
      return { kicker: '7 by 7', title: `${who.name} got to the red rosette first`, text: 'So it gets the 7 points for 7 by 7. Nobody else can get them now.' };
    case 'income-harvest':
      return {
        kicker: 'A blue button',
        title: `${who.name} ${who.me ? 'get' : 'gets'} ${count(event.incomeEarned, 'button')}!`,
        text: `${event.triggersCrossed > 1 ? `The token passed ${event.triggersCrossed} blue buttons.` : 'The token passed a blue button.'} ${automa ? 'Its card tells how many it gets.' : `Each time, every button sewn on ${who.me ? 'your' : 'the'} cloth pays 1.`}`,
      };
    default:
      return null;
  }
}

/** How the final count is told. What costs points comes last, because it decides most matches. */
export function finalRows(state: PatchworkState): CountRow[] {
  const scores = { p1: getScoreBreakdown(state, 'p1'), p2: getScoreBreakdown(state, 'p2') };
  const each = (of: (score: ScoreBreakdown) => number) => ({ p1: of(scores.p1), p2: of(scores.p2) });
  const { tokens } = PATCHWORK_ASSETS;
  return [
    { label: 'Buttons', note: 'Every button is 1 point.', image: tokens.button5, points: each((s) => s.buttons) },
    { label: 'Patches with buttons', note: 'At this level, Automa gets 1 point for each.', image: tokens.button1, points: each((s) => s.automa?.patchPoints ?? 0) },
    { label: 'Buttons on its patches', note: 'At this level, Automa gets 1 point for each.', image: tokens.button1, points: each((s) => s.automa?.patchButtonPoints ?? 0) },
    { label: '7 by 7', note: isAutomaSeat(state, 'p2') && state.sevenBySevenClaimedBy === 'p2' ? `${state.players.p2.name} got to the red rosette first: 7 points.` : '7 points for the first full square of 7 by 7.', image: tokens.bonus7x7, points: each((s) => s.sevenBySevenBonus) },
    { label: 'Empty squares', note: 'Every empty square costs 2 points.', image: tokens.scissors, points: each((s) => 0 - s.emptyPenalty) },
  ];
}

/** Why somebody won although both have as many points. */
export const tieText = ({ tiebreakerUsed, winnerId, players }: PatchworkState, meId: PlayerId | null): string | undefined =>
  (tiebreakerUsed && winnerId ? `A tie, and ${personOf(players[winnerId].name, winnerId === meId).low} got to the last space first` : undefined);
