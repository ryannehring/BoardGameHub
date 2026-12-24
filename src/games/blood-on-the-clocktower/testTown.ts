import { createBotcGame } from './engine';
import { nextStep, standIn, SUNRISE_MS, tired, type TownStep } from './run';
import { holdingUp } from './now';
import { aiVote, skipEarly, skipPrompt } from './scriptAi';
import {
  dayOpen, endDayBlock, nominationBlock, nomineeBlock, scriptDawn, scriptEndDay, scriptNominate, scriptReady, scriptVote, stillAwake, stillChoosing,
  storytellerNominate, wantNight,
} from './scriptEngine';
import type { BotcGameState, BotcSetupConfig, PlayerState, ScriptId } from './types';

/* Whole matches for the tests, played the way a living room does it: people tap, and the town does the rest. */

export const NOBODY: ReadonlySet<string> = new Set();
const NAMES = ['Rose', 'Max', 'Priya', 'Sam', 'Clara', 'Marcus', 'Evelyn', 'Arthur', 'Bea', 'Julian', 'Helena', 'Victor', 'Nora', 'Leo', 'Ida', 'Otto', 'Wilma'];

export const town = (seed: number, people: number, bots: number, scriptId: ScriptId = 'trouble-brewing', more: Partial<BotcSetupConfig> = {}) =>
  createBotcGame({
    seed, scriptId, storytellerMode: 'auto', together: people > 1,
    seats: Array.from({ length: people + bots }, (_, i) => ({ name: NAMES[i], isAI: i >= people })),
    ...more,
  });

/** What the people in the room do when the town waits for them. Null: nobody has anything to do. */
export function people(s: BotcGameState, gone = NOBODY): BotcGameState | null {
  const here = (p: PlayerState) => !p.isAI && !gone.has(p.id);
  if (s.v2!.prompt) return skipPrompt(s);
  const awake = stillAwake(s).filter(here)[0];
  if (awake) return skipEarly(s, awake.id);
  if (s.phase === 'night_info') {
    const reads = s.players.find((p) => here(p) && !p.nightReady);
    return reads ? scriptReady(s, reads.id) : s.storytellerMode === 'human' ? scriptDawn(s) : null;
  }
  if (s.phase === 'day_voting') {
    const p = stillChoosing(s).filter(here)[0];
    return p ? scriptVote(s, p.id, aiVote(s, p)) : null;
  }
  // Every other day the first player who may accuses somebody, so there are votes from people, too. Some towns can’t get enough of it.
  const by = s.players.find((p) => here(p) && !nominationBlock(s, p));
  const whom = s.players.find((q) => q.alive && q.id !== by?.id && !nomineeBlock(s, q));
  const keen = s.seed % 2 === 0 && s.players.filter((p) => p.wasNominatedToday).length < 3;
  if (by && whom && s.day % 2 === 0 && (!s.onTheBlock || keen)) return scriptNominate(s, by.id, whom.id);
  const next = s.players.find((p) => here(p) && !s.sleepy?.includes(p.id));
  if (next) return wantNight(s, next.id);
  if (s.storytellerMode !== 'human' || !dayOpen(s) || !tired(s, gone).enough) return null;
  // With a Bishop in town, it is the Storyteller who has to accuse somebody first.
  return endDayBlock(s) ? storytellerNominate(s) : scriptEndDay(s);
}

export interface Evening { end: BotcGameState; ms: number; did: TownStep['what'][]; stoodIn: number }

/** Plays a match to its end. `gone`: people whose phones are off. `onTable` sees every table on the way. */
export function evening(start: BotcGameState, { gone = NOBODY, onTable = () => {} }: { gone?: ReadonlySet<string>; onTable?: (s: BotcGameState, before: BotcGameState | null) => void } = {}): Evening {
  let s = start;
  const past: Evening = { end: s, ms: 0, did: [], stoodIn: 0 };
  onTable(s, null);
  for (let i = 0; i < 4000 && s.phase !== 'game_over'; i++) {
    const step = nextStep(s, gone);
    // People talk while the computer players wait for a quiet moment, and read their messages before the sun rises.
    const soon = step && step.wait < SUNRISE_MS ? step : null;
    const late = holdingUp(s);
    const asked = s.v2!.prompt && gone.has(s.v2!.prompt.to) ? s.v2!.prompt.to : null;
    const missing = asked ?? (late.length && late.every((p) => gone.has(p.id)) ? late[0].id : null);
    const next = soon ? soon.run(s) : missing ? standIn(s, missing) : people(s, gone);
    if (!next) throw new Error(`The town is stuck in ${s.phase} on day ${s.day}`);
    if (next === s) throw new Error(`Nothing came of "${soon?.what ?? (missing ? 'stand in' : 'people')}" in ${s.phase} on day ${s.day}`);
    if (soon) {
      past.ms += soon.wait;
      past.did.push(soon.what);
    } else if (missing) past.stoodIn++;
    onTable(next, s);
    s = next;
  }
  if (s.phase !== 'game_over') throw new Error('The evening never ends');
  return { ...past, end: s };
}
