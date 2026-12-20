import { CHARACTERS } from './data';
import {
  acting,
  byId,
  charName,
  displayAlive,
  effective,
  hasStatus,
  isTraveller,
  shownAlignment,
  teamCharacters,
  teamOf,
  validAnswer,
} from './scriptCore';
import {
  answerPrompt,
  bishopActive,
  callExile,
  countVotes,
  createScriptGame,
  dayAbilities,
  dayOpen,
  exileBlock,
  nominationBlock,
  nomineeBlock,
  scriptArtist,
  scriptCanVote,
  scriptDawn,
  scriptEndDay,
  scriptGiveToken,
  scriptGossip,
  scriptJudge,
  scriptJuggle,
  scriptMatron,
  scriptNominate,
  scriptSavant,
  scriptSlayer,
  scriptSpeech,
  scriptTally,
  scriptVote,
  storytellerNominate,
} from './scriptEngine';
import type {
  BotcGameState,
  BotcSetupConfig,
  CharacterId,
  PlayerState,
  PromptAnswer,
  ScriptPrompt,
} from './types';

/**
 * AI players for the script engine. They only use what their seat knows: their own character, their
 * messages, public claims, votes and deaths the town has seen.
 */
function roll(s: BotcGameState, p: PlayerState, salt: number): number {
  let h = (s.seed ^ Math.imul(s.day * 131 + p.seatIndex * 17 + salt * 7919 + 1, 2654435761)) >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 2246822507) >>> 0;
  h = (h ^ (h >>> 13)) >>> 0;
  return (h % 10000) / 10000;
}
const pick = <T>(s: BotcGameState, p: PlayerState, salt: number, items: readonly T[]): T =>
  items[Math.floor(roll(s, p, salt) * items.length)];

const isEvil = (p: PlayerState) => shownAlignment(p) === 'evil';

/** Higher means more suspicious to this player. Evil players never suspect those they know. */
export function suspicion(s: BotcGameState, me: PlayerState): Record<string, number> {
  const out: Record<string, number> = {};
  const evil = isEvil(me);
  for (const q of s.players) {
    if (q.id === me.id) continue;
    let x = 10 + Math.floor(roll(s, q, me.seatIndex + 40) * 6) - 3;
    if (!displayAlive(s, q)) x -= 8;
    if (!evil) {
      const claim = q.publicClaim;
      if (claim && !isTraveller(q)) {
        if (claim === me.perceivedRoleId) x += 25;
        else if (s.players.some((o) => o.id !== q.id && !isTraveller(o) && o.publicClaim === claim)) x += 8;
        if (claim === 'saint' || claim === 'klutz') x -= 5;
      }
    }
    out[q.id] = x;
  }
  for (const m of me.nightInbox) {
    for (const [id, n] of Object.entries(m.suspicion ?? {})) if (id in out && !evil) out[id] += n;
  }
  if (evil) {
    for (const id of me.v!.known) if (id in out) out[id] = -100;
    if (me.roleId === 'lunatic') {
      for (const m of me.nightInbox) {
        if (m.title === 'Demon info') for (const id of m.highlightPlayerIds ?? []) out[id] = -100;
      }
    }
  }
  return out;
}

/** The character this AI tells the town it is. */
export function aiClaim(s: BotcGameState, me: PlayerState): CharacterId | null {
  if (isTraveller(me)) return null;
  const mad = hasStatus(s, me, 'mad');
  if (mad) return mad.character!;
  const own = me.perceivedRoleId;
  if (!isEvil(me) && CHARACTERS[own].alignment === 'good' && own !== 'mutant') return own;
  const bluffs = [...me.nightInbox].reverse().find((m) => m.title === 'Demon info')?.revealCharacterIds;
  const pool = bluffs?.length
    ? bluffs
    : teamCharacters(s, 'townsfolk').filter((c) => c !== own);
  // Keeps the same story from day to day.
  if (me.publicClaim && pool.includes(me.publicClaim)) return me.publicClaim;
  return pool[(s.seed + me.seatIndex * 7) % pool.length];
}

// ── ANSWERS ──

/** Characters whose ability helps the player chosen. */
const KIND: CharacterId[] = ['monk', 'innkeeper', 'bureaucrat', 'devils_advocate'];
/** Characters who would rather choose the dead than the living, or the other way round. */
const DEAD_OK: CharacterId[] = ['professor', 'bone_collector'];

function choosePlayers(s: BotcGameState, q: ScriptPrompt, me: PlayerState): string[] {
  const { list, max } = q.players!;
  const susp = suspicion(s, me);
  const evil = isEvil(me);
  const c = q.char;
  const open = list.filter((o) => !o.reason).map((o) => o.id);
  const alive = (id: string) => displayAlive(s, byId(s, id)!);
  // Evil wants harm for the players it does not know, good for the ones it suspects.
  const kind = c && KIND.includes(c);
  const score = (id: string): number => {
    if (id === me.id) {
      if (c === 'innkeeper' || c === 'devils_advocate') return 12;
      return kind ? -1 : -500;
    }
    let x = susp[id] ?? 0;
    if (kind || c === 'klutz') x = -x;
    // Good Professors and Bone Collectors raise people they trust.
    if (c && DEAD_OK.includes(c)) return evil ? (susp[id] === -100 ? 50 : 0) : -x;
    if (c === 'butler' || c === 'dreamer') x = -Math.abs(x - 10);
    // Better to waste a choice on the dead than to hurt your own side, unless a Demon has to kill.
    if (!alive(id)) x -= c && teamOf(c) === 'demon' ? 200 : 60;
    return x;
  };
  return open.sort((a, b) => score(b) - score(a) || a.localeCompare(b)).slice(0, max);
}

function chooseCharacter(
  s: BotcGameState,
  q: ScriptPrompt,
  me: PlayerState,
  target: PlayerState | undefined
): CharacterId {
  const open = q.characters!.list.filter((o) => !o.reason).map((o) => o.id as CharacterId);
  const has = (c: CharacterId | null | undefined) => Boolean(c && open.includes(c));
  if (q.char === 'gambler' && target) {
    // Your own character is a safe guess if you would rather not risk it.
    if (target.id === me.id) return me.perceivedRoleId;
    if (isTraveller(target)) return target.roleId;
    if (has(target.publicClaim)) return target.publicClaim!;
  }
  if (q.char === 'courtier') return pick(s, me, 3, teamCharacters(s, 'demon').filter(has));
  if (q.char === 'pit_hag') {
    const pool = open.filter((c) => teamOf(c) !== 'demon' && c !== target?.publicClaim);
    const out = pool.filter((c) => teamOf(c) === 'outsider');
    return pick(s, me, 4, isEvil(me) && out.length ? out : pool);
  }
  if (q.char === 'philosopher') {
    const good = open.filter((c) => teamOf(c) === 'townsfolk' && !s.players.some((p) => p.publicClaim === c));
    return pick(s, me, 5, good.length ? good : open);
  }
  return pick(s, me, 6, open);
}

/** Whether to decline a "you may". */
function wantsPass(s: BotcGameState, q: ScriptPrompt, me: PlayerState): boolean {
  const susp = suspicion(s, me);
  const open = (q.players?.list ?? []).filter((o) => !o.reason).map((o) => susp[o.id] ?? -500);
  switch (q.char) {
    case 'gunslinger':
      return Math.max(...open) < (isEvil(me) ? 10 : 35);
    case 'po':
      return s.day % 3 === 2;
    case 'assassin':
      return s.day < 3 && roll(s, me, 8) < 0.6;
    case 'professor':
    case 'bone_collector':
      return open.length < 2 && roll(s, me, 9) < 0.5;
    case 'seamstress':
      return s.day < 2;
    case 'courtier':
      return s.day < 2 && roll(s, me, 10) < 0.5;
    case 'barber':
      return roll(s, me, 11) < 0.5;
    default:
      return false;
  }
}

/** A legal answer to a prompt, for AI players and for skipping somebody who left. */
export function aiAnswer(s: BotcGameState, q: ScriptPrompt): PromptAnswer {
  if (q.suggestion) return q.suggestion;
  const me = byId(s, q.to)!;
  const a: PromptAnswer = {};
  if (q.pass && wantsPass(s, q, me)) return { pass: true };
  if (q.players) a.players = choosePlayers(s, q, me);
  if (q.char === 'gambler' && a.players && s.day % 2 === 1) {
    if (!q.players!.list.find((o) => o.id === me.id)?.reason) a.players = [me.id];
  }
  if (q.characters) a.character = chooseCharacter(s, q, me, byId(s, a.players?.[0]));
  if (q.options) {
    const open = q.options.filter((o) => !o.reason);
    a.option = (q.char === 'harlot' && isEvil(me) ? open.find((o) => o.id === 'no') : undefined)?.id ?? open[0].id;
  }
  if (!validAnswer(q, a) && q.pass) return { pass: true };
  return a;
}

/** Answers every prompt that is waiting for an AI player. */
export function runScriptPrompts(prev: BotcGameState): BotcGameState {
  let s = prev;
  for (let i = 0; i < 80; i++) {
    const q = s.v2!.prompt;
    if (!q || !byId(s, q.to)?.isAI) break;
    const next = answerPrompt(s, q.id, aiAnswer(s, q));
    if (next === s) break;
    s = next;
  }
  return s;
}

/** Answers for one player who is not responding. */
export function skipPrompt(s: BotcGameState): BotcGameState {
  const q = s.v2?.prompt;
  return q ? answerPrompt(s, q.id, aiAnswer(s, q)) : s;
}

export function runScriptNight(prev: BotcGameState): BotcGameState {
  const s = runScriptPrompts(prev);
  if (
    s.phase === 'night_info' &&
    s.storytellerMode === 'auto' &&
    s.players.every((p) => p.isAI || p.nightReady)
  ) {
    return scriptDawn(s);
  }
  return s;
}

// ── DAY ──

function line(s: BotcGameState, me: PlayerState, claim: CharacterId): string {
  const name = charName(claim);
  if (hasStatus(s, me, 'mad')) return `I’m the ${name}. Please believe me.`;
  if (!isEvil(me) && claim === me.perceivedRoleId) {
    const info = [...me.nightInbox].reverse().find((m) => m.title === charName(effective(me)));
    if (info) return `I’m the ${name}. Night ${info.night}: “${info.body}”`.slice(0, 220);
  }
  const lines = [
    `I’m the ${name}. What does everyone else have?`,
    `${name} here. Nothing useful from me so far.`,
    `I’m the ${name}, and I’d like to hear from the quiet players.`,
  ];
  return s.day === 1 ? pick(s, me, 12, lines) : `Still the ${name}. Who looks worst to you today?`;
}

/** Up to four AI players speak each day, and everyone whom the Cerenovus made mad. */
export function runScriptChatter(prev: BotcGameState): BotcGameState {
  if (prev.phase !== 'day_discussion' || prev.aiSpokeOnDay >= prev.day) return prev;
  let s = runScriptPrompts(prev);
  const ais = s.players.filter((p) => p.isAI && p.alive && !isTraveller(p));
  const start = ais.length ? (s.day - 1) * 4 : 0;
  const turn = new Set(Array.from({ length: Math.min(4, ais.length) }, (_, i) => ais[(start + i) % ais.length].id));
  for (const { id } of ais) {
    const me = byId(s, id)!;
    if (!turn.has(id) && !hasStatus(s, me, 'mad')) continue;
    if (s.phase !== 'day_discussion') break;
    const claim = aiClaim(s, me)!;
    s = runScriptPrompts(scriptSpeech(s, id, line(s, me, claim), claim));
  }
  return { ...s, aiSpokeOnDay: s.day };
}

const top = (s: BotcGameState, me: PlayerState, from: PlayerState[]): PlayerState | undefined => {
  const susp = suspicion(s, me);
  return from
    .filter((q) => q.id !== me.id)
    .sort((a, b) => susp[b.id] - susp[a.id] || a.seatIndex - b.seatIndex)[0];
};

/** One AI player uses one day ability, if any wants to. */
function useDayAbility(prev: BotcGameState): BotcGameState {
  for (const me of prev.players) {
    if (!me.isAI) continue;
    const ready = dayAbilities(prev, me).filter((a) => !a.reason).map((a) => a.id);
    if (!ready.length) continue;
    const c = acting(me);
    const alive = prev.players.filter((q) => q.alive && q.id !== me.id);
    const suspect = top(prev, me, alive);
    if (!suspect) continue;
    if (ready.includes('slayer') && c === 'slayer' && prev.day >= 2) return scriptSlayer(prev, me.id, suspect.id);
    if (ready.includes('gossip') && c === 'gossip') {
      return scriptGossip(prev, me.id, { t: 'alignment', a: suspect.id, align: 'evil' });
    }
    if (ready.includes('juggler') && c === 'juggler' && me.v!.gainedDay === prev.day) {
      const guesses = prev.players
        .filter((q) => q.id !== me.id && q.publicClaim && !isTraveller(q))
        .slice(0, 5)
        .map((q) => ({ id: q.id, c: q.publicClaim! }));
      if (guesses.length) return scriptJuggle(prev, me.id, guesses);
    }
    if (ready.includes('artist') && prev.day >= 2) {
      return scriptArtist(prev, me.id, { t: 'team', a: suspect.id, team: 'demon' });
    }
    if (ready.includes('savant')) return scriptSavant(prev, me.id);
    if (ready.includes('matron') && roll(prev, me, 20) < 0.3) {
      const other = pick(prev, me, 21, alive);
      const second = alive.find((q) => q.id !== other.id);
      if (second) return scriptMatron(prev, me.id, [[other.id, second.id]]);
    }
    if (ready.includes('token')) {
      const beggar = prev.players.find((q) => q.roleId === 'beggar' && q.alive)!;
      const view = suspicion(prev, me)[beggar.id];
      if ((isEvil(me) ? view === -100 : view < 10) && roll(prev, me, 22) < 0.3) {
        return scriptGiveToken(prev, me.id);
      }
    }
    if (ready.includes('judge')) {
      const last = prev.v2!.lastNomination;
      const q = byId(prev, last?.nomineeId);
      if (q) {
        const view = q.id === me.id ? -100 : suspicion(prev, me)[q.id];
        const block = prev.onTheBlock?.playerId === q.id;
        if (block && view <= -50) return scriptJudge(prev, me.id, false);
        if (!block && !isEvil(me) && q.alive && view >= 45) return scriptJudge(prev, me.id, true);
      }
    }
    // A Traveller who looks bad is exiled; with few players left, any of them may be.
    const guest = top(prev, me, prev.players.filter((q) => !exileBlock(prev, q)));
    if (guest && !prev.v2!.exiledToday.length) {
      const few = prev.players.filter((q) => q.alive && !isTraveller(q)).length <= 4;
      const view = suspicion(prev, me)[guest.id];
      if (view > (few && !isEvil(me) ? 11 : 45)) return callExile(prev, me.id, guest.id);
    }
  }
  return prev;
}

export function runScriptVotes(prev: BotcGameState): BotcGameState {
  if (prev.phase !== 'day_voting' || !prev.nomination || prev.v2!.prompt) return runScriptPrompts(prev);
  let s = prev;
  const nom = prev.nomination;
  const target = byId(s, nom.nomineeId)!;
  const left = s.players.filter((p) => p.alive && !isTraveller(p)).length;
  // Butlers wait until their Master has voted.
  const order = [...s.players].sort((a, b) => Number(Boolean(a.butlerMasterId)) - Number(Boolean(b.butlerMasterId)));
  for (const { id } of order) {
    const me = byId(s, id)!;
    if (!me.isAI || s.nomination!.votes[id] !== undefined) continue;
    const may = scriptCanVote(s, me);
    const view = me.id === target.id ? -100 : suspicion(s, me)[target.id];
    let yes = may.allowed && view > -50;
    if (yes && may.isGhostVote && left > 4) yes = false;
    if (yes && nom.exile) yes = view >= (left <= 4 ? 11 : 30) && (!isEvil(me) || roll(s, me, 30) < 0.5);
    else if (yes && isEvil(me)) yes = roll(s, me, 31 + target.seatIndex) < 0.8;
    else if (yes) yes = view >= 12 || (left <= 4 && roll(s, me, 31 + target.seatIndex) < 0.5);
    s = scriptVote(s, id, yes ? 'yes' : 'no');
  }
  const judge = s.players.find((p) => p.isAI && dayAbilities(s, p).some((a) => a.id === 'judge' && !a.reason));
  if (judge && !nom.exile) {
    const view = judge.id === target.id ? -100 : suspicion(s, judge)[target.id];
    if (view <= -50 && countVotes(s) >= nom.votesRequired) return runScriptPrompts(scriptJudge(s, judge.id, false));
  }
  return s.players.every((p) => p.isAI) ? runScriptPrompts(scriptTally(s)) : s;
}

/** One AI ability or nomination. Never ends the day, so a host can press it while people talk. */
export const runScriptAiMove = (prev: BotcGameState): BotcGameState => runScriptDayTurn(prev, false);

/** One step of the day for the AI players: an ability, a nomination, or ending the day. */
export function runScriptDayTurn(prev: BotcGameState, mayEnd = true): BotcGameState {
  let s = runScriptPrompts(prev);
  if (!dayOpen(s)) return s;
  s = runScriptChatter(s);
  if (!dayOpen(s)) return s;
  const used = useDayAbility(s);
  if (used !== s) {
    s = runScriptPrompts(used);
    return s.phase === 'day_voting' ? runScriptVotes(s) : s;
  }
  const open = (from: BotcGameState) =>
    from.phase === 'day_voting' ? runScriptVotes(from) : runScriptPrompts(from);
  if (bishopActive(s) && !s.executionOccurredToday) {
    if (s.storytellerMode === 'auto' && s.aiNominationsToday < 2) {
      const next = storytellerNominate(s);
      return open({ ...next, aiNominationsToday: s.aiNominationsToday + 1 });
    }
  } else if (s.aiNominationsToday < 2 || s.v2!.butcherOpen) {
    const able = s.players.filter((p) => p.isAI && !nominationBlock(s, p));
    if (able.length) {
      const me = pick(s, able[0], 60 + s.aiNominationsToday, able);
      const q = top(s, me, s.players.filter((x) => x.alive && !nomineeBlock(s, x)));
      if (q && suspicion(s, me)[q.id] > -50) {
        const next = scriptNominate({ ...s, aiNominationsToday: s.aiNominationsToday + 1 }, me.id, q.id);
        return open(next);
      }
    }
  }
  return mayEnd ? runScriptPrompts(scriptEndDay(s)) : s;
}

/** Plays a whole game with AI in every seat. `each` sees every step. */
export function playScriptGame(
  config: BotcSetupConfig,
  each: (s: BotcGameState) => BotcGameState = (s) => s,
  maxSteps = 600
): BotcGameState {
  let s = each(createScriptGame(config));
  for (let i = 0; i < maxSteps && s.phase !== 'game_over'; i++) {
    if (s.v2!.prompt?.to === 'st') s = skipPrompt(s);
    else if (s.v2!.prompt) s = runScriptPrompts(s);
    else if (s.phase === 'night_info') s = scriptDawn(s);
    else if (s.phase === 'day_voting') s = runScriptVotes(s);
    else if (bishopActive(s) && s.storytellerMode === 'human' && s.v2!.bishopNeeds && !s.executionOccurredToday) {
      s = storytellerNominate(s);
    } else s = runScriptDayTurn(s);
    s = each(s);
  }
  return s;
}
