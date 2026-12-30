import { readingMs } from '../../hub/autoCloseCutscenes';
import { personOf } from '../../hub/words';
import { countEmptySpaces, getCrossedIncomeSpaces, isAutomaSeat } from './engine';
import { sceneText } from './tell';
import type { LogEntry, PatchworkEvent, PatchworkState, PlayerId } from './types';

/*
 * A move changes everything at once, but people want to follow it: the patch lands, the token walks from space
 * to space, and a blue button pays where it lies. This turns two pictures of the table into that story.
 */

export interface Beat {
  /** Whose move it is. */
  id: PlayerId;
  /** Where the token stands now. */
  at: number;
  /** How many buttons this player has now. */
  purse: number;
  /** What the line tells. */
  say?: LogEntry;
  /** A few words beside the token. */
  bubble?: string;
  /** A pop-up. The story goes on when it is closed. */
  scene?: PatchworkEvent;
  /** The patch that this move has brought, and where it lay among the three on offer. */
  bought?: { id: string; slot: number };
  ms: number;
}

/** A patch travels to the cloth, or a card is turned over. */
const PATCH_MS = 1400;
const SET_OFF_MS = 600;
export const STEP_MS = 300;
/** Long enough to read the line and the words beside the token. */
const PAYS_MS = 1500;
const SCENE_MS = 2800;
/** Everybody learns what the buttons are for from the first income. After that, only a big one of one's own gets a pop-up. */
const BIG_INCOME = 3;

export const storyMs = (beats: readonly Beat[]): number => beats.reduce((ms, beat) => ms + beat.ms, 0);

/** `meId` is whose device this is, or null if everybody's moves count the same here. */
export function beatsOf(before: PatchworkState, after: PatchworkState, meId: PlayerId | null = null): Beat[] {
  const log = after.log.filter((e) => e.id >= before.nextLogId && !(e.by === 'seat') && e.tone !== 'victory');
  const events = after.events.filter((e) => e.id >= before.nextEventId);
  return (['p1', 'p2'] as const).flatMap((id) => moveOf(id, before, after, log.filter((e) => e.actorId === id), events, meId === null || meId === id));
}

function moveOf(id: PlayerId, before: PatchworkState, after: PatchworkState, log: readonly LogEntry[], events: readonly PatchworkEvent[], own: boolean): Beat[] {
  if (log.length === 0) return [];
  const from = before.players[id];
  const to = after.players[id];
  /** A phone that was asleep gets several moves at once. Then only the way is told. */
  const many = after.turn > before.turn + 1;
  const crossed = getCrossedIncomeSpaces(from.timePos, to.timePos);
  const each = !many && to.advancesTaken > from.advancesTaken && !isAutomaSeat(after, id) ? 1 : 0;
  const pays = many || !crossed.length ? 0 : (to.totalIncomeEarned - from.totalIncomeEarned) / crossed.length;
  const free = many ? [] : after.claimedLeatherSpaces.filter((s) => !before.claimedLeatherSpaces.includes(s));
  const told = (tone: LogEntry['tone']) => log.find((e) => e.tone === tone);
  const sewn = to.placedPatches.slice(from.placedPatches.length).find((p) => !p.isLeather);
  const choice = isAutomaSeat(after, id) ? after.automa?.lastDecision : null;
  const bought = many ? undefined
    : sewn ? { id: sewn.patchId, slot: sewn.slot ?? 0 }
    : choice?.chosenPatchId ? { id: choice.chosenPatchId, slot: choice.chosenCircleIndex ?? 0 }
    : undefined;

  let at = from.timePos;
  let purse = to.buttons - each * (to.timePos - from.timePos) - pays * crossed.length;
  let say: LogEntry | undefined = many ? undefined : log[0];
  const beats: Beat[] = [];
  const beat = (ms: number, more: Partial<Beat> = {}) => {
    say = more.say ?? say;
    beats.push({ id, at, purse, say, ms, ...more });
  };
  const scene = (event: PatchworkEvent | undefined, tone: LogEntry['tone']) => {
    if (!event) return;
    const words = 'playerId' in event ? sceneText(event, personOf(after.players[id].name, own), isAutomaSeat(after, id)) : null;
    const ms = Math.max(SCENE_MS, words ? readingMs(`${words.title} ${words.text}`) : SCENE_MS);
    beat(ms, { say: told(tone), scene: event });
  };

  beat(each ? SET_OFF_MS : PATCH_MS, { bought });
  scene(events.find((e) => e.kind === 'seven-by-seven' && e.playerId === id), 'bonus');
  while (at < to.timePos) {
    at += 1;
    purse += each;
    beat(STEP_MS);
    if (!many && crossed.includes(at)) {
      purse += pays;
      beat(PAYS_MS, { say: told('income'), bubble: `+${pays}` });
    }
    if (free.includes(at) && (isAutomaSeat(after, id) || countEmptySpaces(to.grid) > 0)) beat(PAYS_MS, { say: told('leather'), bubble: 'Free patch' });
  }
  const income = events.find((e) => e.kind === 'income-harvest' && e.playerId === id);
  if (!many && income?.kind === 'income-harvest' && (!from.totalIncomeEarned || (own && income.incomeEarned >= BIG_INCOME))) scene(income, 'income');
  scene(events.find((e) => e.kind === 'automa-bonus' && e.playerId === id), 'bonus');
  return beats;
}
