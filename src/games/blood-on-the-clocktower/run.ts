import { aiVote, defend, moveHand, nextSpeaker, runScriptAiMove, runScriptPrompts, runSpeaker, skipEarly, skipPrompt } from './scriptAi';
import { byId, isNightPhase } from './scriptCore';
import { answerPrompt, dayOpen, endDayBlock, scriptDawn, scriptEndDay, scriptReady, scriptVote, startCount, stillChoosing } from './scriptEngine';
import type { BotcGameState, PlayerState } from './types';

/*
 * What the town does by itself, and how long it takes over it. One screen runs this for the whole room, and
 * only while no scene is playing, so nobody ever has to press "next" on the TV.
 */

export interface TownStep {
  what: 'choose' | 'dawn' | 'speak' | 'count' | 'hand' | 'move' | 'dusk';
  /** Stays the same while the town waits for the same thing, so nobody’s tap starts the clock again. */
  key: string;
  wait: number;
  /** Everybody sees the seconds go by. */
  counted?: boolean;
  run: (s: BotcGameState) => BotcGameState;
}

/** The last chance to nominate somebody before night falls. */
export const LAST_CALL_MS = 10_000;
/** A computer player has accused somebody since people were ready. Now they may have something to say after all. */
export const SECOND_CALL_MS = 18_000;
/** A message waits in its phone. Nobody has to decide anything, so a phone that sleeps cannot keep the sun down. */
const ASLEEP_MS = 15_000;
/** Most people have put their message away. The others find it on their phone in the morning, too. */
export const SUNRISE_MS = 45_000;
/** Everybody has voted: a breath before the clock hand starts. */
const BEFORE_COUNT_MS = 2600;
/** Whoever accuses somebody has to be heard first. */
const AFTER_WORDS_MS = 6500;
/** What the last voters still get once somebody wants to go on */
export const HURRY_MS = 15_000;
/** Computer players only accuse somebody when nothing has happened for a while, or people are done talking. */
const QUIET_MS = 90_000;

/** The clock hand takes its time, but never more than a quarter of a minute for the whole table. */
export const seatMs = (seats: number) => Math.floor(Math.min(1500, Math.max(900, 15_000 / seats)));
/** It stops for a good look at every raised hand, and passes the others a little sooner. */
const PASS_BY = 0.7;

/** People who are here and play themselves. */
const present = (s: BotcGameState, away: ReadonlySet<string>): PlayerState[] => s.players.filter((p) => !p.isAI && !away.has(p.id));

export interface Tired { yes: number; of: number; /** More than half of them: the day ends. */ enough: boolean }

/** How many people have talked enough today. Whoever has said so may put the phone away, and still counts. */
export function tired(s: BotcGameState, away: ReadonlySet<string>): Tired {
  const ready = (p: PlayerState) => Boolean(s.sleepy?.includes(p.id));
  const people = s.players.filter((p) => !p.isAI && (ready(p) || !away.has(p.id)));
  const yes = people.filter(ready).length;
  return { yes, of: people.length, enough: yes * 2 > people.length };
}

/** Everybody who had something to say has said it. */
const spoken = (s: BotcGameState): BotcGameState => (s.aiSpokeOnDay < s.day ? { ...s, aiSpokeOnDay: s.day } : s);
/** One computer player uses an ability or nominates somebody. */
export const act = (s: BotcGameState) => runScriptAiMove(spoken(s));
export const wantsToAct = (s: BotcGameState) => act(s).nextId !== s.nextId;

/** The next thing that happens without anybody touching a screen, or null while the town waits for a person. */
export function nextStep(s: BotcGameState, away: ReadonlySet<string>): TownStep | null {
  if (!s.v2 || s.phase === 'game_over') return null;
  const phones = Boolean(s.together);
  const asked = s.v2.prompt;
  if (asked) {
    if (!byId(s, asked.to)?.isAI) return null;
    // By day the whole town watches somebody choose.
    return { what: 'choose', key: `choose-${asked.id}`, wait: isNightPhase(s) ? 700 : 3600, run: runScriptPrompts };
  }
  if (s.phase === 'night_info') {
    const unread = s.players.filter((p) => !p.isAI && !p.nightReady);
    if (!unread.length || !present(s, away).length) return null;
    const run = (x: BotcGameState) => x.players.filter((p) => !p.isAI && !p.nightReady).reduce((at, p) => scriptReady(at, p.id), x);
    if (unread.every((p) => away.has(p.id))) return { what: 'dawn', key: `dawn-${s.day}`, wait: ASLEEP_MS, run };
    const most = unread.length * 2 < s.players.filter((p) => !p.isAI).length;
    return phones && most ? { what: 'dawn', key: `late-${s.day}`, wait: SUNRISE_MS, counted: true, run } : null;
  }
  if (isNightPhase(s)) return null;
  if (s.phase === 'day_voting') {
    const nom = s.nomination!;
    if (nom.counted !== undefined) {
      const down = nom.counted > 0 && nom.votes[nom.clockOrder[nom.counted - 1]] === 'no';
      return { what: 'hand', key: `hand-${nom.nomineeId}-${nom.counted}`, wait: Math.floor(seatMs(nom.clockOrder.length) * (down ? PASS_BY : 1)), run: moveHand };
    }
    const byAI = byId(s, nom.nominatorId)?.isAI;
    // First whoever accused them has to be heard.
    if (byId(s, nom.nomineeId)?.isAI && !nom.defended) return { what: 'speak', key: `defend-${nom.nomineeId}`, wait: byAI ? AFTER_WORDS_MS : 1500, run: defend };
    if (!stillChoosing(s).length) return { what: 'count', key: `count-${nom.nomineeId}`, wait: BEFORE_COUNT_MS, run: startCount };
    return nom.hurry ? { what: 'count', key: `hurry-${s.day}-${nom.nomineeId}`, wait: HURRY_MS, counted: true, run: startCount } : null;
  }
  if (!dayOpen(s)) return null;
  if (nextSpeaker(s)) {
    const first = !s.speeches.some((x) => x.day === s.day);
    return { what: 'speak', key: `speak-${s.day}-${s.speeches.length}`, wait: phones ? (first ? 6500 : 7600) : first ? 1800 : 6400, run: runSpeaker };
  }
  if (tired(s, away).enough) {
    if (wantsToAct(s)) return { what: 'move', key: `move-${s.nextId}`, wait: phones ? 4000 : 1600, run: act };
    if (s.storytellerMode === 'human' || endDayBlock(s)) return null;
    const accuser = byId(s, s.v2.lastNomination?.nominatorId);
    return {
      // Something has happened since the last call: then there is a new one.
      what: 'dusk', key: `dusk-${s.day}-${s.story?.at(-1)?.id ?? 0}`, counted: phones && !s.executionOccurredToday, run: scriptEndDay,
      wait: !phones ? 900 : s.executionOccurredToday ? 4000 : accuser?.isAI ? SECOND_CALL_MS : LAST_CALL_MS,
    };
  }
  if (phones && !s.onTheBlock && !s.executionOccurredToday && wantsToAct(s)) return { what: 'move', key: `quiet-${s.nextId}`, wait: QUIET_MS, run: act };
  return null;
}

/** The Storyteller leaves the rest of the setup to the app. */
export function finishSetup(s: BotcGameState): BotcGameState {
  let at = s;
  while (at.v2 && !at.v2.ready && at.v2.prompt?.to === 'st' && at.v2.prompt.suggestion) {
    const next = answerPrompt(at, at.v2.prompt.id, at.v2.prompt.suggestion);
    if (next === at) break;
    at = next;
  }
  return at;
}

/** Nothing goes on until the person who tells the story does something. */
export function needsTeller(s: BotcGameState, away: ReadonlySet<string>): boolean {
  if (!s.v2 || s.storytellerMode !== 'human' || s.phase === 'game_over') return false;
  if (!s.v2.ready || s.v2.prompt?.to === 'st') return true;
  if (s.phase === 'night_info') return s.players.every((p) => p.isAI || p.nightReady);
  return dayOpen(s) && (tired(s, away).enough || s.executionOccurredToday);
}

/** The Storyteller has gone home. The app tells the rest of the story. */
export function tellByItself(s: BotcGameState): BotcGameState {
  if (!s.v2 || s.storytellerMode !== 'human') return s;
  let at: BotcGameState = { ...finishSetup(s), storytellerMode: 'auto', storytellerClientId: null };
  if (at.v2!.prompt?.to === 'st') at = skipPrompt(at);
  return at.phase === 'night_info' && at.players.every((p) => p.isAI || p.nightReady) ? scriptDawn(at) : at;
}

/** The Storyteller is back, and goes on from where the app is now. */
export const tellAgain = (s: BotcGameState, clientId: string): BotcGameState =>
  s.v2 && s.storytellerMode === 'auto' && s.phase !== 'game_over' ? { ...s, storytellerMode: 'human', storytellerClientId: clientId } : s;

/** What the others are waiting for right now, done by the computer, and only this once. */
export function chooseFor(s: BotcGameState, id: string): BotcGameState {
  const p = byId(s, id);
  if (!p || !s.v2 || p.isAI || s.phase === 'game_over') return s;
  if (s.v2!.early?.[p.id] && !s.v2!.early[p.id].answer) return skipEarly(s, p.id);
  if (s.v2!.prompt?.to === p.id) return skipPrompt(s);
  if (s.phase === 'night_info') return scriptReady(s, p.id);
  return s.phase === 'day_voting' ? scriptVote(s, p.id, aiVote(s, p)) : s;
}

const change = (s: BotcGameState, id: string, patch: Partial<PlayerState>): BotcGameState => ({ ...s, players: s.players.map((p) => (p.id === id ? { ...p, ...patch } : p)) });

/** Somebody has left, and the others wait for them. The computer plays for them until they are back. */
export function standIn(s: BotcGameState, id: string): BotcGameState {
  const p = byId(s, id);
  if (!p || !s.v2 || p.isAI || s.phase === 'game_over') return s;
  // Some guests choose before the others. Then they are asked once more, together with everybody.
  return skipEarly(change(chooseFor(s, id), id, { isAI: true, sub: true, subSince: s.nextId }), id);
}

/** They are back, and play for themselves again. */
export const takeBack = (s: BotcGameState, id: string): BotcGameState => (byId(s, id)?.sub ? change(s, id, { isAI: false, sub: undefined, subSince: undefined }) : s);
