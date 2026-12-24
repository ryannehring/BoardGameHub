import { CHARACTERS } from './data';
import {
  acting,
  byId,
  charName,
  displayAlive,
  effective,
  hasStatus,
  isTraveller,
  livingNeighbours,
  shownAlignment,
  teamCharacters,
  teamOf,
  validAnswer,
} from './scriptCore';
import {
  answerEarly,
  answerPrompt,
  bishopActive,
  butlerMaster,
  callExile,
  countSeat,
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
import { TOLD } from './scriptNight';
import type {
  BotcGameState,
  BotcSetupConfig,
  CharacterId,
  NightMessage,
  PlayerState,
  PromptAnswer,
  ScriptPrompt,
} from './types';

type Question = Omit<ScriptPrompt, 'id'>;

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

/** Their messages say who has a certain character. There is only one of each, so nobody else can have it. */
const NAMES_ONE: readonly CharacterId[] = ['washerwoman', 'librarian', 'undertaker', 'ravenkeeper', 'grandmother'];

/** What this player has learned that does not go with what somebody else says about themselves. */
function clash(me: PlayerState, q: PlayerState): NightMessage | undefined {
  if (!q.publicClaim || isTraveller(q) || isEvil(me)) return undefined;
  return me.nightInbox.find((m) => {
    const [shown, ...more] = m.revealCharacterIds ?? [];
    return shown === q.publicClaim && !more.length && !m.highlightPlayerIds?.includes(q.id) && NAMES_ONE.some((c) => charName(c) === m.title);
  });
}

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
        if (clash(me, q)) x += 24;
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

function choosePlayers(s: BotcGameState, q: Question, me: PlayerState): string[] {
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
  q: Question,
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
function wantsPass(s: BotcGameState, q: Question, me: PlayerState): boolean {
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
export function aiAnswer(s: BotcGameState, q: Question): PromptAnswer {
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

/** Chooses for one player while everybody chooses at the same time. */
export function skipEarly(s: BotcGameState, playerId: string): BotcGameState {
  const early = s.v2?.early?.[playerId];
  return early && !early.answer ? answerEarly(s, playerId, aiAnswer(s, early.prompt)) : s;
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

const NAMED = ['washerwoman', 'librarian', 'investigator'];

/** What a liar says they learned. It reads just like the message a real one gets. */
export function madeUp(s: BotcGameState, me: PlayerState, claim: CharacterId): { night: number; body: string } | null {
  // Night 1 stories stay the same from day to day.
  const first = { ...s, day: 1 };
  const others = s.players.filter((q) => q.id !== me.id && !isTraveller(q));
  const two = (at: BotcGameState, from: PlayerState[], salt: number) => {
    const a = pick(at, me, salt, from);
    return [a, pick(at, me, salt + 1, from.filter((q) => q.id !== a.id))];
  };
  const strangers = others.filter((q) => !me.v!.known.includes(q.id));
  if (NAMED.includes(claim) && strangers.length > 1) {
    const team = claim === 'washerwoman' ? 'townsfolk' : claim === 'librarian' ? 'outsider' : 'minion';
    const [a, b] = two(first, claim === 'investigator' ? strangers : others, 70);
    const shown = pick(first, me, 72, teamCharacters(s, team).filter((c) => c !== claim));
    return { night: 1, body: TOLD.pair(a.name, b.name, charName(shown)) };
  }
  if (claim === 'chef') {
    return { night: 1, body: TOLD.chef(roll(first, me, 73) < 0.6 ? 0 : 1) };
  }
  if (claim === 'empath') {
    const near = livingNeighbours(s, me).filter((q, i, all) => all.findIndex((x) => x.id === q.id) === i);
    // Points at a stranger, never at their own team.
    const n = near.some((q) => me.v!.known.includes(q.id)) || roll(first, me, 74) < 0.5 ? 0 : 1;
    return { night: s.day, body: TOLD.empath(n, near.map((q) => q.name)) };
  }
  if (claim === 'fortune_teller') {
    const [a, b] = two(s, others, 75);
    const yes = strangers.includes(a) && strangers.includes(b) && roll(s, me, 77) < 0.4;
    return { night: s.day, body: TOLD.fortuneTeller(yes, a.name, b.name) };
  }
  return null;
}

/** A message somebody got, the way they would tell it themselves. */
export const inMyWords = (body: string): string =>
  body
    .replace(/\bYou are\b/g, 'I am').replace(/\byou are\b/g, 'I am')
    .replace(/\bYour\b/g, 'My').replace(/\byour\b/g, 'my')
    .replace(/\bYou\b/g, 'I').replace(/\byou\b/g, 'me');

/** Something nobody has said yet, or the whole town sounds like one machine. */
function fresh(s: BotcGameState, me: PlayerState, salt: number, lines: readonly string[]): string {
  const said = new Set(s.speeches.map((x) => x.text));
  const left = lines.filter((x) => ![...said].some((y) => y.endsWith(x)));
  return pick(s, me, salt, left.length ? left : lines);
}

const FIRST_DAY = [
  'What does everybody else have?', 'Nothing useful from me so far.', 'Who else has something to tell?', 'And I don’t trust anybody yet.',
  'Ask me anything you like.', 'I slept like a stone last night.', 'Let’s hear from the quiet ones, too.', 'Has anybody noticed something strange?',
  'I’d love to know who is lying already.', 'That’s all I can say for now.',
];
const LATER = [
  'Who looks worst to you today?', 'Nothing new from me.', 'Has anybody changed their story?', 'Somebody here is lying to us.',
  'Think back: who voted for whom?', 'I say we decide something today.', 'Who has learned something new?', 'I still have a bad feeling.',
  'Whom would the Demon want to keep alive?', 'Let’s not waste the day.',
];

/** `small`: it only says who they are, which is written next to their name anyway. */
function line(s: BotcGameState, me: PlayerState, claim: CharacterId): { text: string; small?: boolean } {
  const name = charName(claim);
  if (hasStatus(s, me, 'mad')) return { text: `I’m the ${name}. Please believe me.` };
  const info =
    !isEvil(me) && claim === me.perceivedRoleId
      ? [...me.nightInbox].reverse().find((m) => m.title === charName(effective(me)))
      : madeUp(s, me, claim);
  if (info) return { text: `I’m the ${name}. Night ${info.night}: ${inMyWords(info.body)}` };
  return { text: s.day === 1 ? `I’m the ${name}. ${fresh(s, me, 12, FIRST_DAY)}` : `Still the ${name}. ${fresh(s, me, 12, LATER)}`, small: true };
}

/** What a computer player says when the town wants them dead. Good or evil, they all sound the same. */
export function defend(prev: BotcGameState): BotcGameState {
  const nom = prev.nomination;
  const me = byId(prev, nom?.nomineeId);
  if (prev.phase !== 'day_voting' || !nom || nom.defended || !me?.isAI) return prev;
  const by = byId(prev, nom.nominatorId);
  const claim = isTraveller(me) ? null : me.publicClaim;
  // High time to tell the town who they are. For somebody who has left, the computer makes no claims.
  const first = !claim && !nom.exile && !isTraveller(me) && !me.sub ? aiClaim(prev, me) : null;
  const news = first && line(prev, me, first);
  const words =
    nom.exile ? 'I only came to visit! Why should I have to go?'
    : claim === 'saint' || first === 'saint' ? 'Stop! I’m the Saint. If you execute me, we all lose!'
    : news ? `Wait! ${news.small ? `I’m the ${charName(first!)}! Without me it only gets harder.` : news.text}`
    : claim && by && by.publicClaim === claim && !isTraveller(by) ? `There can be only one ${charName(claim)}, and that’s me. So who is lying, ${by.name}?`
    : fresh(prev, me, 90, [
        ...(claim ? [`I’m the ${charName(claim)}! Without me it only gets harder.`, `You would execute the ${charName(claim)}? The Demon will thank you.`] : []),
        ...(by && by.id !== me.id ? [`${by.name}, why are you in such a hurry to get rid of me?`] : []),
        'You have got the wrong one. Think again!',
        'Me? Look at who has been quiet all day!',
        'If you do this, you will be sorry tomorrow morning.',
        'I have nothing to hide. Can everybody here say that?',
      ]);
  const s = scriptSpeech(prev, me.id, words, first ?? undefined, !first);
  return { ...s, nomination: { ...s.nomination!, defended: true } };
}

/**
 * The next AI player who has something to say today, or null. Up to four of them speak each day, and
 * everyone whom the Cerenovus made mad.
 */
export function nextSpeaker(s: BotcGameState): PlayerState | null {
  if (!dayOpen(s) || s.aiSpokeOnDay >= s.day) return null;
  // The computer plays for somebody who has left, but it does not talk for them.
  const ais = s.players.filter((p) => p.isAI && !p.sub && !isTraveller(p));
  const spoke = (p: PlayerState) => s.speeches.some((x) => x.playerId === p.id && x.day === s.day);
  const mad = ais.find((p) => p.alive && hasStatus(s, p, 'mad') && !spoke(p));
  if (mad) return mad;
  const living = ais.filter((p) => p.alive);
  const start = (s.day - 1) * 4;
  const turn = Array.from({ length: Math.min(4, living.length) }, (_, i) => living[(start + i) % living.length]);
  return turn.find((p) => !spoke(p)) ?? null;
}

/** One AI player tells the town who they are. Marks the day once they have all had their say. */
export function runSpeaker(prev: BotcGameState): BotcGameState {
  const me = nextSpeaker(prev);
  if (!me) return prev.phase === 'day_discussion' && prev.aiSpokeOnDay < prev.day ? { ...prev, aiSpokeOnDay: prev.day } : prev;
  const claim = aiClaim(prev, me)!;
  const { text, small } = line(prev, me, claim);
  const s = runScriptPrompts(scriptSpeech(prev, me.id, text, claim, small));
  return nextSpeaker(s) ? s : { ...s, aiSpokeOnDay: s.day };
}

/** Everything the AI players have to say today, at once. */
export function runScriptChatter(prev: BotcGameState): BotcGameState {
  if (prev.phase !== 'day_discussion' || prev.aiSpokeOnDay >= prev.day) return prev;
  let s = runScriptPrompts(prev);
  for (let i = 0; i <= s.players.length && s.phase === 'day_discussion' && s.aiSpokeOnDay < s.day; i++) s = runSpeaker(s);
  return s;
}

const top = (s: BotcGameState, me: PlayerState, from: PlayerState[]): PlayerState | undefined => {
  const susp = suspicion(s, me);
  return from
    .filter((q) => q.id !== me.id)
    .sort((a, b) => susp[b.id] - susp[a.id] || a.seatIndex - b.seatIndex)[0];
};

/** The computer answers and votes for somebody who has left. It does not accuse anybody in their name, or use up what they can do. */
const startsThings = (p: PlayerState) => p.isAI && !p.sub;

/** One AI player uses one day ability, if any wants to. */
function useDayAbility(prev: BotcGameState): BotcGameState {
  for (const me of prev.players) {
    if (!startsThings(me)) continue;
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

/** Whether this AI player raises a hand in the vote that is open. */
export function aiVote(s: BotcGameState, me: PlayerState): 'yes' | 'no' {
  const nom = s.nomination!;
  const target = byId(s, nom.nomineeId)!;
  const left = s.players.filter((p) => p.alive && !isTraveller(p)).length;
  const may = scriptCanVote(s, me);
  // The one last vote of a dead person is theirs, however long they are away.
  if (may.isGhostVote && (me.sub || !me.isAI)) return 'no';
  const master = butlerMaster(s, me);
  const susp = suspicion(s, me);
  // A good reason makes others think, unless it comes from somebody who looks bad.
  const view = me.id === target.id ? -100 : susp[target.id] + (nom.reasoned && !isEvil(me) && (susp[nom.nominatorId] ?? 0) < 20 ? 2 : 0);
  let yes = may.allowed && view > -50 && (!master || nom.votes[master.id] === 'yes');
  // Whoever accuses somebody means it.
  if (yes && nom.nominatorId === me.id && !nom.exile) return 'yes';
  if (yes && may.isGhostVote && left > 4) yes = false;
  if (yes && nom.exile) yes = view >= (left <= 4 ? 11 : 30) && (!isEvil(me) || roll(s, me, 30) < 0.5);
  else if (yes && isEvil(me)) yes = roll(s, me, 31 + target.seatIndex) < 0.8;
  else if (yes) yes = view >= 12 || (left <= 4 && roll(s, me, 31 + target.seatIndex) < 0.5);
  return yes ? 'yes' : 'no';
}

/** An AI Judge stops a vote that would hurt their own side. */
function judgeSteps(s: BotcGameState): BotcGameState {
  const nom = s.nomination!;
  const judge = s.players.find((p) => startsThings(p) && dayAbilities(s, p).some((a) => a.id === 'judge' && !a.reason));
  if (!judge || nom.exile) return s;
  const view = judge.id === nom.nomineeId ? -100 : suspicion(s, judge)[nom.nomineeId];
  return view <= -50 && countVotes(s) >= nom.votesRequired ? runScriptPrompts(scriptJudge(s, judge.id, false)) : s;
}

/** All AI players vote at once. */
export function runScriptVotes(prev: BotcGameState): BotcGameState {
  if (prev.phase !== 'day_voting' || !prev.nomination || prev.v2!.prompt) return runScriptPrompts(prev);
  let s = prev;
  // Butlers wait until their Master has voted.
  const order = [...s.players].sort((a, b) => Number(Boolean(a.butlerMasterId)) - Number(Boolean(b.butlerMasterId)));
  for (const { id } of order) {
    const me = byId(s, id)!;
    if (me.isAI && s.nomination!.votes[id] === undefined) s = scriptVote(s, id, aiVote(s, me));
  }
  const ruled = judgeSteps(s);
  if (ruled !== s) return ruled;
  return s.players.every((p) => p.isAI) ? runScriptPrompts(scriptTally(s)) : s;
}

/** The clock hand counts one more seat. After the last one, the votes are in. */
export function moveHand(prev: BotcGameState): BotcGameState {
  const nom = prev.nomination;
  if (prev.phase !== 'day_voting' || nom?.counted === undefined || prev.v2!.prompt) return prev;
  const id = nom.clockOrder[nom.counted];
  if (!id) {
    const ruled = judgeSteps(prev);
    return ruled !== prev ? ruled : runScriptPrompts(scriptTally(prev));
  }
  // A Butler has to know now whether the Master’s hand is up, even if the hand gets there later.
  let s = prev;
  const master = butlerMaster(s, byId(s, id)!);
  if (master?.isAI && !s.nomination!.votes[master.id]) s = scriptVote(s, master.id, aiVote(s, master));
  const me = byId(s, id)!;
  return countSeat(s, me.isAI && !s.nomination!.votes[id] ? aiVote(s, me) : undefined);
}

/** How sure a computer player is when it has more than a bad feeling */
const SURE = 20;

/** Why an AI player accuses somebody. It never tells more than this player knows, and evil players sound the same. `small`: just a feeling. */
function reason(s: BotcGameState, me: PlayerState, q: PlayerState): { text: string; small?: boolean } {
  const claim = isTraveller(q) ? null : q.publicClaim;
  const told = isEvil(me) ? undefined : [...me.nightInbox].reverse().find((m) => (m.suspicion?.[q.id] ?? 0) > 0);
  if (told) return { text: `I learned something in night ${told.night}: ${inMyWords(told.body)} So why not ${q.name}?` };
  const other = clash(me, q);
  if (other) return { text: `${q.name} can’t be the ${charName(claim!)}! I learned in night ${other.night}: ${inMyWords(other.body)} And nobody is in this game twice.` };
  if (claim && claim === me.publicClaim) return { text: `${q.name} and I both say we are the ${charName(claim)}. And I’m not the one who is lying!` };
  const rival = claim && s.players.find((o) => o.id !== q.id && o.id !== me.id && !isTraveller(o) && o.publicClaim === claim);
  if (rival) return { text: `${q.name} and ${rival.name} both say they are the ${charName(claim)}. One of them is lying.` };
  // Everybody has seen who whispers with whom.
  const letter = (s.whispers ?? []).filter((w) => w.day === s.day && (w.from === q.id || w.to === q.id)).at(-1);
  const friend = letter && byId(s, letter.from === q.id ? letter.to : letter.from)?.name;
  const feeling = fresh(s, me, 70 + s.aiNominationsToday, friend ? [
    `${q.name} and ${friend} are whispering. What is so secret, ${q.name}?`,
    `What have you been whispering about with ${friend}, ${q.name}?`,
  ] : [
    ...(claim ? [`${q.name} says they are the ${charName(claim)}. Does anybody really believe that?`] : [`${q.name} has not told us who they are. Why not?`]),
    `I have no proof, but I have a bad feeling about ${q.name}.`,
    `Somebody has to go, and I trust ${q.name} the least.`,
    `Watch ${q.name}. Something about that story does not fit.`,
    `If I had to bet, I would bet on ${q.name}.`,
  ]);
  return { text: feeling, small: true };
}

/**
 * How often computer players may accuse somebody today. Around a table the day belongs to the people who
 * talk, so once has to do. When only a few are left and nobody is about to die, they try once more.
 */
function accusationsLeft(s: BotcGameState): number {
  const few = s.players.filter((p) => p.alive && !isTraveller(p)).length <= 4;
  return (!s.together || (few && !s.onTheBlock) ? 2 : 1) - s.aiNominationsToday;
}

/** Which computer player accuses whom. Mostly somebody who has learned something, so that it is worth a vote. */
function nextAccusation(s: BotcGameState): { me: PlayerState; q: PlayerState } | null {
  const open = s.players.filter((x) => x.alive && !nomineeBlock(s, x));
  const all = s.players
    // A Butler can’t even vote alone.
    .filter((p) => startsThings(p) && !nominationBlock(s, p) && !p.butlerMasterId)
    .flatMap((me) => {
      const q = top(s, me, open);
      const view = q ? suspicion(s, me)[q.id] : -100;
      return q && view > -50 ? [{ me, q, view, sure: view >= SURE && !isEvil(me) }] : [];
    });
  const sure = all.filter((x) => x.sure).sort((a, b) => b.view - a.view);
  // Somebody is about to die already. Without a good reason, that is enough for a room full of people.
  const from = s.together && s.onTheBlock ? sure : all;
  if (!from.length) return null;
  return sure.length && roll(s, sure[0].me, 60 + s.aiNominationsToday) < 0.75 ? sure[0] : pick(s, from[0].me, 64 + s.aiNominationsToday, from);
}

/** One AI ability or nomination. The vote stays open, and the day never ends. The same table: nobody wants to. */
export function runScriptAiMove(prev: BotcGameState): BotcGameState {
  return dayOpen(prev) ? runScriptDayTurn(prev, false, false) : prev;
}

/** One step of the day for the AI players: an ability, a nomination, or ending the day. */
export function runScriptDayTurn(prev: BotcGameState, mayEnd = true, mayVote = true): BotcGameState {
  let s = runScriptPrompts(prev);
  if (!dayOpen(s)) return s;
  s = runScriptChatter(s);
  if (!dayOpen(s)) return s;
  const open = (from: BotcGameState) =>
    from.phase === 'day_voting' && mayVote ? runScriptVotes(from) : runScriptPrompts(from);
  const used = useDayAbility(s);
  if (used !== s) return open(runScriptPrompts(used));
  if (bishopActive(s) && !s.executionOccurredToday) {
    if (s.storytellerMode === 'auto' && s.aiNominationsToday < 2) {
      const next = storytellerNominate(s);
      return open({ ...next, aiNominationsToday: s.aiNominationsToday + 1 });
    }
  } else if (accusationsLeft(s) > 0 || s.v2!.butcherOpen) {
    const by = nextAccusation(s);
    if (by) {
      const next = scriptNominate({ ...s, aiNominationsToday: s.aiNominationsToday + 1 }, by.me.id, by.q.id);
      if (next.phase !== 'day_voting') return open(next);
      const { text, small } = reason(next, by.me, by.q);
      const heard = scriptSpeech(next, by.me.id, text, undefined, small);
      return open({ ...heard, nomination: { ...heard.nomination!, reasoned: !small } });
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
