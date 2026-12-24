import { createSeededRng, shuffleArray } from '../../hub/random';
import { distinctNames } from '../../hub/words';
import { CHARACTERS, DEFAULT_VILLAGER_NAMES, getDistribution, SCRIPTS } from './data';
import {
  acting,
  byId,
  canUse,
  charName,
  copyState,
  describeStatement,
  displayAlive,
  evalStatement,
  GameOver,
  goodCharacters,
  hasStatus,
  holder,
  effective,
  impairment,
  inPlay,
  isNightPhase,
  isSober,
  isTraveller,
  livingNeighbours,
  living,
  NeedInput,
  plain,
  Run,
  teamCharacters,
  teamOf,
  useLimit,
  validAnswer,
  villageCount,
  works,
  worksDead,
} from './scriptCore';
import {
  actCharacter,
  actLunatic,
  arbitraryDeaths,
  barberSwap,
  demonInfo,
  GUESS,
  inventStatement,
  minionInfo,
  moonchildKills,
  nextNightStep,
  pickGrandchild,
  pickTwin,
} from './scriptNight';
import type {
  Alignment,
  BotcGameState,
  BotcSetupConfig,
  CharacterId,
  ExecutionCause,
  PlayerState,
  PromptAnswer,
  ScriptPrompt,
  ScriptTask,
  Statement,
} from './types';

// ── SETUP ──

/** Changes the Outsider count for characters that say so, keeping the bag legal. */
function outsiderCount(base: number, evil: CharacterId[], roll: () => number, max: number): number {
  let n = base;
  if (evil.includes('baron')) n += 2;
  if (evil.includes('fang_gu')) n += 1;
  if (evil.includes('vigormortis')) n -= 1;
  if (evil.includes('godfather')) n += n <= 0 ? 1 : n >= max ? -1 : roll() < 0.5 ? -1 : 1;
  return Math.max(0, Math.min(max, n));
}

export function createScriptGame(config: BotcSetupConfig): BotcGameState {
  const rng = createSeededRng(config.seed);
  const scriptId = config.scriptId ?? 'trouble-brewing';
  const script = SCRIPTS[scriptId];
  const seats = [...config.seats];
  for (const name of DEFAULT_VILLAGER_NAMES) {
    if (seats.filter((x) => !x.travellerId).length >= 5) break;
    if (!seats.some((x) => x.name === name)) seats.push({ name, isAI: true });
  }
  // At most 15 characters from the script and 5 Travellers.
  let village = 0;
  let guests = 0;
  const table = seats.filter((x) => (x.travellerId ? ++guests <= 5 : ++village <= 15));
  village = Math.min(15, village);

  const ids = (team: string) => script.characters.filter((c) => c.team === team).map((c) => c.id);
  const base = getDistribution(village);
  const minions = shuffleArray(ids('minion'), rng.next).slice(0, base.minions);
  const demon = shuffleArray(ids('demon'), rng.next)[0];
  const allOutsiders = shuffleArray(ids('outsider'), rng.next);
  const nOut = outsiderCount(base.outsiders, [...minions, demon], rng.next, allOutsiders.length);
  const outsiders = allOutsiders.slice(0, nOut);
  const folk = shuffleArray(ids('townsfolk'), rng.next).slice(0, village - base.minions - 1 - nOut);
  const deck = shuffleArray([...folk, ...outsiders, ...minions, demon], rng.next);

  const taken = new Set<CharacterId>();
  const names = distinctNames(table.map((seat, i) => seat.name.trim() || `Villager ${i + 1}`));
  const players: PlayerState[] = table.map((seat, i) => {
    let roleId: CharacterId;
    if (seat.travellerId) {
      roleId = taken.has(seat.travellerId)
        ? (script.travellers.find((c) => !taken.has(c)) ?? seat.travellerId)
        : seat.travellerId;
      taken.add(roleId);
    } else {
      roleId = deck.shift()!;
    }
    return {
      id: seat.id || `p${i + 1}`,
      seatIndex: i,
      name: names[i],
      isAI: seat.isAI,
      roleId,
      perceivedRoleId: roleId,
      alignment: CHARACTERS[roleId].alignment,
      alive: true,
      hasGhostVote: true,
      isDrunk: false,
      isPoisoned: false,
      isProtectedByMonk: false,
      isRedHerring: false,
      virginAbilityUsed: false,
      slayerAbilityUsed: false,
      butlerMasterId: null,
      nominatedToday: false,
      wasNominatedToday: false,
      nightChoiceTargets: [],
      nightReady: false,
      nightInbox: [],
      publicClaim: teamOf(roleId) === 'traveller' ? roleId : null,
      look: seat.look,
      v: {
        gained: null,
        inert: false,
        uses: {},
        mem: {},
        secretAlive: false,
        tokens: 0,
        known: [],
        pendingFirst: true,
        gainedDay: 1,
      },
    };
  });

  const state: BotcGameState = {
    seed: config.seed >>> 0,
    rngState: rng.getState(),
    nextId: 1,
    scriptId,
    storytellerMode: config.storytellerMode,
    storytellerClientId: config.storytellerClientId ?? null,
    day: 1,
    phase: 'night_actions',
    players,
    demonBluffs: [],
    executedTodayId: null,
    executedTodayRoleId: null,
    tonightDeaths: [],
    nomination: null,
    onTheBlock: null,
    executionOccurredToday: false,
    winner: null,
    winReason: null,
    lastCutscene: null,
    speeches: [],
    log: [],
    story: [],
    together: Boolean(config.together),
    dawnAnnouncement: 'The first night. Look at your own screen in secret.',
    aiSpokeOnDay: 0,
    aiNominationsToday: 0,
    v2: {
      tasks: [{ k: 'setup' }, { k: 'night' }],
      answers: {},
      prompt: null,
      statuses: [],
      ready: false,
      step: 0,
      shown: null,
      raisedTonight: [],
      diedToday: [],
      outsiderDied: false,
      demonVoted: false,
      minionNominated: false,
      woke: [],
      abnormal: [],
      goonUsed: false,
      lunaticNote: null,
      arbitrary: 'none',
      haircut: false,
      fangGuJumped: false,
      mastermindDay: null,
      mourn: [],
      highVotes: 0,
      tallies: 0,
      lastNomination: null,
      butcherOpen: false,
      bishopNeeds: null,
      exiledToday: [],
    },
  };
  return advance(state);
}

/** The Storyteller's secret choices before the first night. */
function setupTask(r: Run): void {
  const { s, v } = r;
  const guests = s.players.filter(isTraveller);
  // About a third of Travellers are evil: usually none of 1, 1 of 2, and 1 or 2 of more.
  const evilCount =
    guests.length === 0
      ? 0
      : guests.length === 1
        ? Number(r.rand() < 0.15)
        : guests.length === 2
          ? Number(r.rand() < 0.65)
          : r.rand() < 0.7
            ? 1
            : 2;
  const evilOnes = r.shuffle(guests).slice(0, evilCount).map((p) => p.id);
  for (const p of guests) {
    p.alignment = r.st(
      `align:${p.id}`,
      `${p.name} is the ${charName(p.roleId)}`,
      'Are they good or evil? Only they find out.',
      [
        { id: 'good', label: 'Good' },
        { id: 'evil', label: 'Evil' },
      ],
      () => (evilOnes.includes(p.id) ? 'evil' : 'good')
    ) as Alignment;
  }
  const unused = (c: CharacterId) => !inPlay(s, c);
  for (const p of s.players) {
    if (p.roleId === 'drunk') {
      p.perceivedRoleId = r.stChar('drunkAs', `${p.name} is the Drunk`, 'But they don’t know it. Which Townsfolk do they think they are?', teamCharacters(s, 'townsfolk').filter(unused));
    }
    if (p.roleId === 'lunatic') {
      const real = s.players.find((q) => teamOf(q.roleId) === 'demon')!.roleId;
      p.perceivedRoleId = r.stChar('loonAs', `${p.name} is the Lunatic`, 'But they don’t know it. Which Demon do they think they are?', teamCharacters(s, 'demon'), () =>
        r.rand() < 0.5 ? real : r.pick(teamCharacters(s, 'demon'))
      );
    }
    if (p.roleId === 'evil_twin') pickTwin(r, p);
    if (p.roleId === 'grandmother') pickGrandchild(r, p);
  }
  if (s.players.some((p) => acting(p) === 'fortune_teller')) {
    r.stPlayer(
      'herring',
      'A false alarm for the Fortune Teller',
      'One good player always looks like the Demon to the Fortune Teller. Who?',
      s.players.filter((p) => p.alignment === 'good' && !isTraveller(p))
    ).isRedHerring = true;
  }
  const bluffs: CharacterId[] = [];
  const shownTo = s.players.filter((p) => p.roleId === 'drunk').map((p) => p.perceivedRoleId);
  // With fewer than 7 the Demon gets no such help, so there is nothing to choose.
  const helped = s.players.length - guests.length >= 7;
  for (let i = 0; helped && i < 3; i++) {
    const pool = goodCharacters(s).filter((c) => unused(c) && !bluffs.includes(c) && !shownTo.includes(c));
    if (!pool.length) break;
    bluffs.push(r.stChar(`bluff${i}`, `Safe lie ${i + 1} of 3 for the Demon`, 'The Demon hears about 3 characters that nobody has, and can pretend to be one of them.', pool));
  }
  s.demonBluffs = bluffs;
  v.ready = true;
  v.shown = Object.fromEntries(s.players.map((p) => [p.id, p.alive]));
  r.log(`The first night begins (${SCRIPTS[s.scriptId].name}, ${s.players.length} players).`, true);
  r.tell({ kind: 'dusk' });
  r.log(`Grimoire: ${s.players.map((p) => `${p.name} is the ${charName(p.roleId)}`).join(', ')}.`);
  const demon = s.players.find((p) => teamOf(p.roleId) === 'demon');
  for (const p of guests) {
    const evil = p.alignment === 'evil';
    if (evil && demon) p.v!.known = [demon.id];
    r.inform(
      p,
      'Your alignment',
      evil ? `You are evil. ${demon?.name} is the Demon.` : 'You are good.',
      { isEvilTeamInfo: evil, highlightPlayerIds: evil && demon ? [demon.id] : [] }
    );
  }
}

// ── TASK RUNNER ──

function runTask(r: Run, t: ScriptTask): void {
  const { s, v } = r;
  switch (t.k) {
    case 'setup':
      return setupTask(r);
    case 'night':
      return nextNightStep(r);
    case 'act':
      return actCharacter(r, t);
    case 'lunatic':
      return actLunatic(r, t);
    case '@minions':
      return minionInfo(r);
    case '@demon':
      return demonInfo(r);
    case '@arbitrary':
      if (v.arbitrary !== 'none') arbitraryDeaths(r, 'after', () => []);
      return;
    case '@barber':
      return barberSwap(r);
    case '@moonchild':
      return moonchildKills(r);
    case 'night-end':
      return nightEnd(r);
    case 'dawn':
      return dawn(r);
    case 'mourn':
      return mourn(r);
    case 'nominate':
      return nominate(r, t);
    case 'tally':
      return tally(r);
    case 'gunslinger':
      return gunslinger(r, t);
    case 'judge':
      return judge(r, t);
    case 'exile':
      return startExile(r, t);
    case 'slayer':
      return slayer(r, t);
    case 'gossip':
      return gossip(r, t);
    case 'juggle':
      return juggle(r, t);
    case 'artist':
      return artist(r, t);
    case 'savant':
      return savant(r, t);
    case 'token':
      return giveToken(r, t);
    case 'matron':
      return matron(r, t);
    case 'st-nominate':
      return storytellerPick(r, t);
    case 'madness':
      return madness(r, t);
    case 'judge-madness':
      return judgeMadness(r);
    case 'speech':
      return mutantSlip(r, t);
    case 'execute-block':
      // Ending the day a second time turns down the Butcher's extra nomination.
      if (s.executionOccurredToday) v.butcherOpen = false;
      return executeBlock(r);
    case 'dusk':
      return dusk(r);
    default:
  }
}

function sync(s: BotcGameState): void {
  if (!s.v2) return;
  for (const p of s.players) {
    const bad = impairment(s, p);
    p.isDrunk = bad === 'drunk';
    p.isPoisoned = bad === 'poisoned';
    p.isProtectedByMonk = Boolean(hasStatus(s, p, 'monk'));
  }
}

/** Runs queued steps until the queue is empty or somebody has to decide something. */
export function advance(start: BotcGameState): BotcGameState {
  let s = start;
  for (let guard = 0; guard < 600; guard++) {
    if (s.phase === 'game_over' || stillAwake(s).length) break;
    const tasks = s.v2!.tasks;
    if (!tasks.length) {
      // Moonchild and Klutz choose as soon as the town learns that they died.
      if (s.v2!.mourn.length && !isNightPhase(s)) {
        s = { ...s, v2: { ...s.v2!, tasks: [{ k: 'mourn' }] } };
        continue;
      }
      break;
    }
    const work = copyState(s);
    const task = work.v2!.tasks.shift()!;
    work.v2!.prompt = null;
    const run = new Run(work, work.v2!.answers);
    try {
      // The town hears of a death before anything else happens.
      if (task.k !== 'mourn' && work.v2!.mourn.length && !isNightPhase(work)) {
        work.v2!.tasks.unshift({ k: 'mourn' }, task);
      } else {
        runTask(run, task);
        work.v2!.answers = {};
        run.checkEnd();
      }
    } catch (e) {
      if (e instanceof NeedInput) {
        s = copyState(s);
        // Whoever chose at the start of the night is not asked again, as long as the choice still fits.
        const early = s.v2!.early?.[e.prompt.to];
        if (early?.answer && early.prompt.key === e.prompt.key && early.prompt.char === e.prompt.char) {
          delete s.v2!.early![e.prompt.to];
          if (validAnswer(e.prompt, early.answer)) {
            s.v2!.answers[e.prompt.key] = early.answer;
            continue;
          }
        }
        s.nextId += 1;
        s.v2!.prompt = { id: `q${s.nextId}`, ...e.prompt };
        sync(s);
        return s;
      }
      if (!(e instanceof GameOver)) throw e;
      work.v2!.prompt = null;
    }
    s = work;
  }
  sync(s);
  return s;
}

/** People who have not chosen yet while everybody chooses at the same time. */
export const stillAwake = (s: BotcGameState): PlayerState[] =>
  s.players.filter((p) => s.v2?.early?.[p.id] && !s.v2.early[p.id].answer);

/** So that people find their own choices on their phone again. */
function remember(s: BotcGameState, q: Omit<ScriptPrompt, 'id'>, a: PromptAnswer): void {
  const p = byId(s, q.to);
  if (!p || (p.isAI && !p.sub) || !isNightPhase(s) || q.key === GUESS) return;
  const say = a.pass ? q.pass : q.options?.find((o) => o.id === a.option)?.label;
  // The same question again, because the first answer did not fit any more.
  const before = (s.chosen ?? []).filter((x) => x.day !== s.day || x.by !== p.id || x.key !== q.key);
  s.chosen = [...before, { day: s.day, by: p.id, key: q.key, ids: a.pass ? [] : a.players ?? [], ...(!a.pass && a.character && { character: a.character }), ...(say && { say }) }];
}

/** A choice made while everybody chooses at the same time. */
export function answerEarly(prev: BotcGameState, playerId: string, answer: PromptAnswer): BotcGameState {
  const mine = prev.v2?.early?.[playerId];
  if (!mine || mine.answer || !validAnswer(mine.prompt, answer)) return prev;
  const s = copyState(prev);
  s.v2!.early![playerId].answer = answer;
  remember(s, mine.prompt, answer);
  if (mine.prompt.key === GUESS) s.guesses = [...(s.guesses ?? []), { day: s.day, by: playerId, who: answer.players![0] }];
  return advance(s);
}

function push(prev: BotcGameState, ...tasks: ScriptTask[]): BotcGameState {
  const s = copyState(prev);
  s.v2!.tasks.push(...tasks);
  return advance(s);
}

/** True when nothing is waiting for an answer, so players may act. */
const idle = (s: BotcGameState) => !s.v2!.prompt && s.v2!.tasks.length === 0;
export const dayOpen = (s: BotcGameState): boolean => s.phase === 'day_discussion' && idle(s);

/** Answers the open prompt. A late or wrong answer changes nothing. */
export function answerPrompt(
  prev: BotcGameState,
  promptId: string,
  answer: PromptAnswer
): BotcGameState {
  const q = prev.v2?.prompt;
  if (!q || q.id !== promptId || !validAnswer(q, answer)) return prev;
  const s = copyState(prev);
  s.v2!.answers[q.key] = answer;
  s.v2!.prompt = null;
  remember(s, q, answer);
  return advance(s);
}

// ── NIGHT TO DAY ──

function nightEnd(r: Run): void {
  const { s } = r;
  if (r.v.haircut) barberSwap(r);
  // If both twins are now on one side, the Storyteller picks a new twin.
  for (const p of s.players) {
    const other = byId(s, p.v!.mem.twin);
    if (other && other.alignment === p.alignment && works(s, p, 'evil_twin')) {
      pickTwin(r, p, 'The twins are on the same team now. Who is the new twin?');
      const t = byId(s, p.v!.mem.twin)!;
      r.inform(p, 'Your twin', `${t.name} is your twin. They are the ${charName(t.perceivedRoleId)}.`);
      r.inform(t, 'You have an Evil Twin', `${p.name} is the Evil Twin.`, { revealCharacterIds: ['evil_twin'] });
    }
  }
  s.phase = 'night_info';
  const late = Object.entries(r.v.early ?? {}).filter(([, x]) => x.answer && x.prompt.key !== GUESS).map(([id]) => id);
  if (late.length) s.chosen = s.chosen?.map((x) => (x.day === s.day && late.includes(x.by) ? { ...x, lost: true } : x));
  r.v.early = null;
  s.dawnAnnouncement = 'The night is almost over. Read your message in secret.';
  for (const p of s.players) p.nightReady = p.isAI;
  if (s.storytellerMode === 'auto' && s.players.every((p) => p.isAI)) r.v.tasks.push({ k: 'dawn' });
}

export function scriptReady(prev: BotcGameState, playerId: string): BotcGameState {
  if (prev.phase !== 'night_info' || !idle(prev)) return prev;
  const s = copyState(prev);
  const p = byId(s, playerId);
  if (!p) return prev;
  p.nightReady = true;
  if (s.storytellerMode === 'auto' && s.players.every((x) => x.isAI || x.nightReady)) {
    s.v2!.tasks.push({ k: 'dawn' });
    return advance(s);
  }
  return s;
}

export function scriptDawn(prev: BotcGameState): BotcGameState {
  return prev.phase === 'night_info' && idle(prev) ? push(prev, { k: 'dawn' }) : prev;
}

function dawn(r: Run): void {
  const { s, v } = r;
  const names = (ps: PlayerState[]) => ps.map((p) => p.name).join(' and ');
  const { died, back } = r.sunrise();
  v.raisedTonight = [];
  v.diedToday = [];
  v.outsiderDied = false;
  v.demonVoted = false;
  v.minionNominated = false;
  v.abnormal = [];
  v.arbitrary = 'none';
  v.lunaticNote = null;
  v.highVotes = 0;
  v.tallies = 0;
  v.lastNomination = null;
  v.butcherOpen = false;
  v.exiledToday = [];
  v.statuses = v.statuses.filter(
    (st) => !st.until || st.until.day > s.day || (st.until.day === s.day && st.until.at === 'dusk')
  );
  const bishop = holder(s, 'bishop');
  v.bishopNeeds = bishop ? (bishop.alignment === 'good' ? 'evil' : 'good') : null;
  if (s.day === 1) for (const p of s.players) p.v!.pendingFirst = false;
  for (const p of s.players) {
    p.nominatedToday = false;
    p.wasNominatedToday = false;
    p.nightReady = false;
    p.nightChoiceTargets = [];
  }
  s.nomination = null;
  s.onTheBlock = null;
  s.executionOccurredToday = false;
  s.executedTodayId = null;
  s.executedTodayRoleId = null;
  s.aiNominationsToday = 0;
  s.sleepy = [];
  s.roused = [];

  const deaths = died.length ? `${names(died)} died in the night.` : s.day > 1 ? 'Nobody died in the night.' : 'The game begins.';
  const raised = back.length ? ` ${names(back)} ${back.length > 1 ? 'are' : 'is'} alive again.` : '';
  s.dawnAnnouncement = plain(`Day ${s.day}. ${deaths}${raised}`.trim());
  r.log(`${s.dawnAnnouncement}`, true);
  r.tell({ kind: 'dawn', died: died.map((p) => p.id), back: back.map((p) => p.id) });
}

/** The Moonchild and the Klutz choose a player when they learn that they died. */
function mourn(r: Run): void {
  const { s, v } = r;
  const id = v.mourn.shift();
  const p = byId(s, id);
  if (!p) return;
  const c = acting(p);
  if (c !== 'klutz' && c !== 'moonchild') return;
  if (v.mourn.length) v.tasks.unshift({ k: 'mourn' });
  for (let i = 0; i < useLimit(s, p); i++) {
    const a = r.ask(p, `mourn:${p.id}:${i}`, {
      title: charName(c),
      text:
        c === 'klutz'
          ? 'You died. Choose an alive player. If they are evil, your team loses.'
          : 'You died. Choose an alive player. If they are good, they die tonight.',
      char: c,
      public: true,
      max: 1,
      not: (q) => (displayAlive(s, q) ? null : 'Dead'),
    });
    if (!a) return;
    const t = byId(s, a.players![0])!;
    p.publicClaim = c;
    r.log(`${p.name} (${charName(c)}) publicly chose ${t.name}.`, true);
    r.tell({
      kind: 'news',
      title: plain(`${p.name}, the ${charName(c)}, points at ${t.name}`),
      text: c === 'klutz' ? 'If that player is evil, the Klutz’s team loses right away.' : 'If that player is good, they die tonight.',
      whoId: p.id,
    });
    if (c === 'moonchild') {
      p.v!.mem.moon = { night: s.day + 1, id: t.id, good: t.alignment === 'good' };
    } else if (worksDead(s, p, 'klutz') && t.alignment === 'evil') {
      r.finish(
        p.alignment === 'good' ? 'evil' : 'good',
        `The Klutz (${p.name}) chose ${t.name}, who is evil.`
      );
    } else if (t.alignment === 'evil') {
      r.abnormal(p);
    }
  }
}

// ── NOMINATIONS AND VOTES ──

export const voudonActive = (s: BotcGameState): boolean => Boolean(holder(s, 'voudon'));
export const bishopActive = (s: BotcGameState): boolean => Boolean(holder(s, 'bishop'));

export function votesNeeded(s: BotcGameState): number {
  const base = voudonActive(s) ? 1 : Math.ceil(s.players.filter((p) => p.alive).length / 2);
  // The next nominee must beat the highest number so far, even if a tie cleared the block.
  const high = s.v2!.highVotes;
  return Math.max(base, high ? high + 1 : 0);
}

/** Why this player may not nominate now, or null. */
export function nominationBlock(s: BotcGameState, p: PlayerState): string | null {
  if (!dayOpen(s)) return 'Not now';
  if (bishopActive(s)) return 'Only the Storyteller nominates while the Bishop is in play';
  if (!p.alive) return 'Dead players can’t nominate';
  if (s.executionOccurredToday) {
    return s.v2!.butcherOpen && p.roleId === 'butcher' ? null : 'There was an execution today';
  }
  return p.nominatedToday ? 'You already nominated today' : null;
}

export function nomineeBlock(s: BotcGameState, q: PlayerState): string | null {
  if (isTraveller(q)) return 'Travellers are exiled, not executed';
  if (q.wasNominatedToday && !s.v2!.butcherOpen) return 'Already nominated today';
  return null;
}

export function scriptNominate(
  prev: BotcGameState,
  nominatorId: string,
  nomineeId: string
): BotcGameState {
  const p = byId(prev, nominatorId);
  const q = byId(prev, nomineeId);
  if (!p || !q || nominationBlock(prev, p) || nomineeBlock(prev, q)) return prev;
  return push(prev, { k: 'nominate', p: p.id, q: q.id });
}

/** A nomination by the Storyteller (Bishop). The automatic Storyteller chooses the nominee. */
export function storytellerNominate(prev: BotcGameState, nomineeId?: string): BotcGameState {
  if (!prev.v2 || !dayOpen(prev) || !bishopActive(prev) || prev.executionOccurredToday) return prev;
  const q = byId(prev, nomineeId);
  if (nomineeId && (!q || nomineeBlock(prev, q))) return prev;
  return push(prev, { k: 'st-nominate', q: nomineeId });
}

function storytellerPick(r: Run, t: ScriptTask): void {
  const { s, v } = r;
  let q = byId(s, t.q);
  if (!q) {
    const open = s.players.filter((x) => x.alive && !nomineeBlock(s, x));
    const due = open.filter((x) => x.alignment === v.bishopNeeds);
    if (!open.length) {
      v.bishopNeeds = null;
      return;
    }
    q = r.pick(due.length ? due : open);
    if (!due.length) v.bishopNeeds = null;
  }
  openVote(r, '', q);
}

/** A computer player only gets a vote out of the town. The people who had talked enough still have. */
const byPerson = (s: BotcGameState, id: string | undefined): boolean => (id ? !byId(s, id)?.isAI : s.storytellerMode === 'human');

/** Something has happened, so everybody is asked again if they have talked enough. */
function rouse(s: BotcGameState): void {
  s.roused = [...new Set([...(s.roused ?? []), ...(s.sleepy ?? [])])];
  s.sleepy = [];
}

function openVote(r: Run, nominatorId: string, q: PlayerState): void {
  const { s, v } = r;
  q.wasNominatedToday = true;
  if (q.alignment === v.bishopNeeds && !nominatorId) v.bishopNeeds = null;
  const n = s.players.length;
  s.nomination = {
    nominatorId,
    nomineeId: q.id,
    votesRequired: votesNeeded(s),
    votes: {},
    clockOrder: Array.from({ length: n }, (_, i) => s.players[(q.seatIndex + 1 + i) % n].id),
  };
  v.lastNomination = {
    nominatorId,
    nomineeId: q.id,
    votes: 0,
    previousBlock: s.onTheBlock,
    previousHigh: v.highVotes,
  };
  s.phase = 'day_voting';
  if (byPerson(s, nominatorId)) rouse(s);
  r.log(
    `${byId(s, nominatorId)?.name ?? 'The Storyteller'} nominated ${q.name} (${s.nomination.votesRequired} votes needed).`,
    true
  );
  r.tell({ kind: 'nominated', byId: nominatorId || null, whoId: q.id, needed: s.nomination.votesRequired });
}

function nominate(r: Run, t: ScriptTask): void {
  const { s, v } = r;
  const p = byId(s, t.p)!;
  const q = byId(s, t.q)!;
  p.nominatedToday = true;
  if (teamOf(p.roleId) === 'minion') v.minionNominated = true;
  if (v.butcherOpen && s.executionOccurredToday) v.butcherOpen = false;

  if (acting(q) === 'virgin' && canUse(s, q, 'virgin')) {
    const able = works(s, q, 'virgin');
    r.spend(q, 'virgin');
    const folk =
      teamOf(p.roleId) === 'townsfolk' ||
      (works(s, p, 'spy') &&
        r.stYesNo('spy', `${p.name} is the Spy`, 'They nominated the Virgin. Does the Spy look like a Townsfolk to them, and get executed right away?', () => r.rand() < 0.5));
    if (able && folk) {
      q.wasNominatedToday = true;
      r.log(`${p.name} nominated ${q.name} and is executed at once.`, true);
      execute(r, p, 'virgin', q.id);
      return;
    }
    if (folk) r.abnormal(q);
  }
  if (hasStatus(s, p, 'cursed') && villageCount(s) > 3) {
    if (r.kill(p, { cause: 'ability' })) {
      r.log(`${p.name} died while nominating ${q.name}. The vote goes on.`, true);
      r.tell({ kind: 'cursed', whoId: p.id, aboutId: q.id });
      r.checkEnd();
    }
  }
  openVote(r, p.id, q);
}

export function exileBlock(s: BotcGameState, q: PlayerState): string | null {
  if (!dayOpen(s)) return 'Not now';
  if (!isTraveller(q)) return 'Only Travellers can be exiled';
  if (!q.alive) return 'Already dead';
  return s.v2!.exiledToday.includes(q.id) ? 'Already called to exile today' : null;
}

/** Calls for a Traveller's exile. Anybody may, dead or alive. */
export function callExile(prev: BotcGameState, callerId: string, targetId: string): BotcGameState {
  const q = byId(prev, targetId);
  if (!prev.v2 || !byId(prev, callerId) || !q || exileBlock(prev, q)) return prev;
  return push(prev, { k: 'exile', p: callerId, q: targetId });
}

function startExile(r: Run, t: ScriptTask): void {
  const { s, v } = r;
  const q = byId(s, t.q)!;
  const n = s.players.length;
  v.exiledToday.push(q.id);
  s.nomination = {
    nominatorId: t.p!,
    nomineeId: q.id,
    votesRequired: Math.ceil(n / 2),
    votes: {},
    clockOrder: Array.from({ length: n }, (_, i) => s.players[(q.seatIndex + 1 + i) % n].id),
    exile: true,
  };
  s.phase = 'day_voting';
  if (byPerson(s, t.p)) rouse(s);
  r.log(`${byId(s, t.p)?.name} called for the exile of ${q.name} (${s.nomination.votesRequired} of ${n} players needed).`, true);
  r.tell({ kind: 'nominated', byId: t.p!, whoId: q.id, needed: s.nomination.votesRequired, exile: true });
}

export function scriptCanVote(
  s: BotcGameState,
  p: PlayerState
): { allowed: boolean; isGhostVote: boolean; reason?: string } {
  const no = (reason: string) => ({ allowed: false, isGhostVote: false, reason });
  if (s.phase !== 'day_voting' || !s.nomination) return no('No vote now');
  if (!idle(s)) return no('Waiting for a decision');
  if (handPassed(s, p.id)) return no('The hand has already passed you');
  // Exile is a group decision that abilities do not touch, and it costs no vote token.
  if (s.nomination.exile) return { allowed: true, isGhostVote: false };
  if (voudonActive(s)) {
    return p.roleId === 'voudon' || !p.alive
      ? { allowed: true, isGhostVote: false }
      : no('Only the Voudon and the dead can vote');
  }
  if (p.alive) {
    if (p.roleId === 'beggar' && p.v!.tokens < 1) return no('Beggar: you need a vote token');
    return { allowed: true, isGhostVote: false };
  }
  return p.hasGhostVote ? { allowed: true, isGhostVote: true } : no('Ghost vote already spent');
}

/** Raises or lowers a hand. It counts once the clock hand gets to that seat. */
export function scriptVote(prev: BotcGameState, id: string, choice: 'yes' | 'no'): BotcGameState {
  const p = byId(prev, id);
  if (!p || !prev.nomination || prev.phase !== 'day_voting' || handPassed(prev, id)) return prev;
  if (choice === 'yes' && !scriptCanVote(prev, p).allowed) return prev;
  const s = copyState(prev);
  s.nomination!.votes[id] = choice;
  s.nomination!.late = s.nomination!.late?.filter((x) => x !== id);
  return s;
}

/** The player whose hand has to be up for this Butler’s vote to count, if there is one. */
export function butlerMaster(s: BotcGameState, p: PlayerState): PlayerState | undefined {
  const master = byId(s, p.butlerMasterId);
  return master && !s.nomination?.exile && p.alive && works(s, p, 'butler') ? master : undefined;
}

// ── THE COUNT ──

/** The clock hand has already counted this seat, so its vote is final. */
export function handPassed(s: BotcGameState, id: string): boolean {
  const nom = s.nomination;
  return nom?.counted !== undefined && nom.clockOrder.indexOf(id) < nom.counted;
}

/** People who could vote but have not said yes or no. */
export const stillChoosing = (s: BotcGameState): PlayerState[] =>
  s.players.filter((p) => !p.isAI && !s.nomination?.votes[p.id] && scriptCanVote(s, p).allowed);

/** Somebody does not want to wait any longer. Whoever has not voted gets a few more seconds, and the whole town sees it. */
export function hurryVote(prev: BotcGameState, id: string): BotcGameState {
  const nom = prev.nomination;
  if (prev.phase !== 'day_voting' || !nom || nom.counted !== undefined || nom.hurry || !byId(prev, id) || !stillChoosing(prev).length) return prev;
  return { ...prev, nomination: { ...nom, hurry: id } };
}

/** Sends the clock hand around the table. */
export function startCount(prev: BotcGameState): BotcGameState {
  if (prev.phase !== 'day_voting' || !prev.nomination || prev.nomination.counted !== undefined || !idle(prev)) return prev;
  return { ...prev, nomination: { ...prev.nomination, counted: 0, late: stillChoosing(prev).map((p) => p.id) } };
}

/** Counts the next seat. Whoever has not raised a hand by now does not vote. */
export function countSeat(prev: BotcGameState, choice?: 'yes' | 'no'): BotcGameState {
  const nom = prev.nomination;
  const id = nom?.clockOrder[nom.counted ?? Infinity];
  if (prev.phase !== 'day_voting' || !nom || !id || !idle(prev)) return prev;
  const p = byId(prev, id)!;
  const wish = choice ?? nom.votes[id] ?? 'no';
  const master = butlerMaster(prev, p);
  const vote = scriptCanVote(prev, p).allowed && (!master || nom.votes[master.id] === 'yes') ? wish : 'no';
  return { ...prev, nomination: { ...nom, votes: { ...nom.votes, [id]: vote }, counted: nom.counted! + 1 } };
}

/** Bureaucrat and Thief change what a vote is worth. */
export function voteWeight(s: BotcGameState, p: PlayerState): number {
  if (s.nomination?.exile) return 1;
  return (hasStatus(s, p, 'votes3') ? 3 : 1) * (hasStatus(s, p, 'negative') ? -1 : 1);
}

export function countVotes(s: BotcGameState): number {
  return s.players.reduce(
    (n, p) => n + (s.nomination?.votes[p.id] === 'yes' ? voteWeight(s, p) : 0),
    0
  );
}

/** Yes votes to show, in any game. */
export function shownVotes(s: BotcGameState): number {
  if (!s.nomination) return 0;
  return s.v2 ? countVotes(s) : Object.values(s.nomination.votes).filter((x) => x === 'yes').length;
}

export function scriptTally(prev: BotcGameState): BotcGameState {
  return prev.phase === 'day_voting' && prev.nomination && idle(prev) ? push(prev, { k: 'tally' }) : prev;
}

function tally(r: Run): void {
  const { s, v } = r;
  const nom = s.nomination!;
  const q = byId(s, nom.nomineeId)!;
  // A Butler’s hand only counts while the Master’s is up. The clock hand has checked that already.
  if (nom.counted === undefined) {
    for (const p of s.players) {
      const master = butlerMaster(s, p);
      if (master && nom.votes[p.id] === 'yes' && nom.votes[master.id] !== 'yes') nom.votes[p.id] = 'no';
    }
  }
  const voters = s.players.filter((p) => nom.votes[p.id] === 'yes');
  const count = countVotes(s);
  const about = { kind: 'counted' as const, whoId: q.id, votes: count, needed: nom.votesRequired, voters: voters.map((p) => p.id) };

  if (nom.exile) {
    s.nomination = null;
    s.phase = 'day_discussion';
    if (count < nom.votesRequired) {
      r.log(`${q.name} is not exiled (${count} of ${nom.votesRequired}).`, true);
      r.tell({ ...about, exile: true, result: 'stays' });
      return;
    }
    const funny =
      works(s, q, 'deviant') &&
      r.stYesNo('funny', `${q.name} is the Deviant`, 'Were they funny today? Then they survive the exile.', () => r.rand() < 0.5);
    const died = !funny && r.kill(q, { cause: 'exile' });
    r.log(`${q.name} is exiled${died ? ' and dies' : ' but does not die'}.`, true);
    r.tell({ ...about, exile: true, result: died ? 'exiled' : 'unharmed' });
    return;
  }

  const free = voudonActive(s);
  for (const p of voters) {
    if (teamOf(p.roleId) === 'demon') v.demonVoted = true;
    if (free) continue;
    if (!p.alive) p.hasGhostVote = false;
    else if (p.roleId === 'beggar') p.v!.tokens -= 1;
  }
  const half = free ? 1 : Math.ceil(s.players.filter((p) => p.alive).length / 2);
  const names = voters.map((p) => p.name).join(', ') || 'nobody';
  let result = `needs ${nom.votesRequired}, so they are safe`;
  let outcome: 'block' | 'tie' | 'safe' = 'safe';
  if (count >= half && count > v.highVotes) {
    s.onTheBlock = { playerId: q.id, votes: count };
    v.highVotes = count;
    result = 'now about to die';
    outcome = 'block';
  } else if (count >= half && count === v.highVotes && s.onTheBlock) {
    s.onTheBlock = null;
    result = 'a tie, so nobody is about to die';
    outcome = 'tie';
  }
  // A later nominee needs more votes than any nominee today, even one who fell short of half.
  v.highVotes = Math.max(v.highVotes, count);
  if (v.lastNomination) v.lastNomination.votes = count;
  r.log(`${q.name} got ${count} vote${count === 1 ? '' : 's'} (${names}): ${result}.`, true);
  s.nomination = null;
  s.phase = 'day_discussion';
  // Alone with computer players there is no last call, so whoever wanted to end the day may answer this first.
  if (!s.together && outcome !== 'safe') rouse(s);
  r.tell({ ...about, result: outcome });
  v.tallies += 1;
  if (v.tallies === 1 && voters.length) {
    for (const g of s.players) {
      if (acting(g) === 'gunslinger' && g.alive) {
        v.tasks.unshift({ k: 'gunslinger', p: g.id, ids: voters.map((p) => p.id) });
      }
    }
  }
}

function gunslinger(r: Run, t: ScriptTask): void {
  const { s } = r;
  const g = byId(s, t.p)!;
  const a = r.ask(g, 'gun', {
    title: 'Gunslinger',
    text: 'The first vote is in. You may choose a player that voted: they die.',
    char: 'gunslinger',
    public: true,
    max: 1,
    pass: 'Hold fire',
    not: (q) => (!t.ids!.includes(q.id) ? 'Did not vote' : q.alive ? null : 'Dead'),
  });
  if (!a || a.pass) return;
  const q = byId(s, a.players![0])!;
  const died = works(s, g, 'gunslinger') && r.kill(q, { cause: 'ability', by: g });
  r.log(`${g.name} (Gunslinger) shot ${q.name}${died ? '. They die' : ', who did not die'}.`, true);
  r.tell({ kind: 'shot', byId: g.id, whoId: q.id, hit: died, gun: 'gunslinger' });
}

// ── EXECUTION ──

/** Public wording never explains why somebody lived. */
function execute(r: Run, chosen: PlayerState, cause: ExecutionCause, by?: string): void {
  const { s, v } = r;
  let t = chosen;
  const goat = holder(s, 'scapegoat');
  if (goat && goat.id !== t.id && goat.alignment === t.alignment && living(t)) {
    const key = teamOf(t.roleId) === 'demon' || t.roleId === 'saint';
    if (
      r.stYesNo(
        'goat',
        `${t.name} is about to be executed`,
        `${goat.name} is the Scapegoat and on the same team. Do they die instead?`,
        () => key || r.rand() < 0.4
      )
    ) {
      t = goat;
    }
  }
  s.executionOccurredToday = true;
  s.onTheBlock = null;
  v.highVotes = 0;
  v.lastNomination = null;

  const swapped = t.id === chosen.id ? {} : { insteadId: chosen.id };
  const tell = (outcome: 'dies' | 'lives' | 'was_dead') =>
    r.tell({ kind: 'execution', whoId: t.id, outcome, cause, ...(by && { byId: by }), ...swapped });
  if (v.mastermindDay === s.day) {
    r.log(`${t.name} is executed.`, true);
    tell('dies');
    r.finish(
      t.alignment === 'good' ? 'evil' : 'good',
      `The Mastermind made the town play one more day, and ${t.name}, who is ${t.alignment}, was executed.`
    );
  }
  const twins = r.twins();
  const saint = works(s, t, 'saint');
  const minion = teamOf(t.roleId) === 'minion' && living(t);
  const demon = teamOf(t.roleId) === 'demon' && living(t);
  const minstrels = minion ? s.players.filter((p) => p.id !== t.id && works(s, p, 'minstrel')) : [];
  const roleId = t.roleId;
  const wasAlive = t.alive;

  const died = r.kill(t, { cause: 'execution' });
  const verdict = !wasAlive ? 'but was already dead' : died ? 'and died' : 'but did not die';
  s.dawnAnnouncement = plain(`${t.name} was executed ${verdict}.`);
  r.log(s.dawnAnnouncement, true);
  tell(!wasAlive ? 'was_dead' : died ? 'dies' : 'lives');
  if (died) {
    s.executedTodayId = t.id;
    s.executedTodayRoleId = roleId;
  }
  if (twins && twins.good.id === t.id) {
    r.finish('evil', `${t.name}, the good twin, was executed.`);
  }
  if (died && saint) {
    r.finish(t.alignment === 'good' ? 'evil' : 'good', `The Saint (${t.name}) was executed.`);
  }
  if (died) {
    for (const m of minstrels) {
      for (const p of s.players) {
        if (p.id !== m.id && !isTraveller(p)) {
          r.addStatus('drunk', p, m, 'minstrel', { day: s.day + 1, at: 'dusk' });
        }
      }
      r.log(`A Minion died by execution, so everybody but ${m.name} was drunk until the next evening (Minstrel).`);
    }
  }
  if (
    demon &&
    !living(t) &&
    !s.players.some((p) => living(p) && teamOf(p.roleId) === 'demon') &&
    !r.goodBlocked() &&
    s.players.some((p) => works(s, p, 'mastermind'))
  ) {
    v.mastermindDay = s.day + 1;
    r.log('The Demon died by execution, but the Mastermind made the town play one more day.');
  }
  r.checkEnd();
  const butcher = s.players.find((p) => p.alive && acting(p) === 'butcher');
  v.butcherOpen = Boolean(butcher && works(s, butcher, 'butcher') && butcher.v!.mem.day !== s.day);
  if (v.butcherOpen) butcher!.v!.mem.day = s.day;
}

function executeBlock(r: Run): void {
  const { s } = r;
  const t = byId(s, s.onTheBlock?.playerId);
  if (t) execute(r, t, 'vote');
}

/** Somebody is done talking today, or changed their mind. */
export function wantNight(prev: BotcGameState, id: string, on = true): BotcGameState {
  if (!byId(prev, id) || isNightPhase(prev) || prev.phase === 'game_over') return prev;
  const others = (prev.sleepy ?? []).filter((x) => x !== id);
  return { ...prev, sleepy: on ? [...others, id] : others, roused: (prev.roused ?? []).filter((x) => x !== id) };
}

// ── WHISPERS ──

/** Few enough that people still talk out loud. */
export const WHISPERS_A_DAY = 3;
export const WHISPER_LENGTH = 140;

export const whispersLeft = (s: BotcGameState, id: string): number =>
  WHISPERS_A_DAY - (s.whispers ?? []).filter((w) => w.from === id && w.day === s.day).length;

/** Whoever can read one: people with their own screen, dead or alive. */
export const listeners = (s: BotcGameState, id: string): PlayerState[] => s.players.filter((p) => !p.isAI && p.id !== id);

/** Why somebody can’t whisper right now, or null. A vote that has just begun does not stop the letter on its way. */
export const whisperBlock = (s: BotcGameState, id: string): string | null =>
  isNightPhase(s) || s.phase === 'game_over' ? 'Not now' : whispersLeft(s, id) > 0 ? null : 'No more today';

/** A secret message to one other player. */
export function scriptWhisper(prev: BotcGameState, from: string, to: string, text: string): BotcGameState {
  const words = text.trim().slice(0, WHISPER_LENGTH);
  const me = byId(prev, from);
  const other = listeners(prev, from).find((p) => p.id === to);
  if (!words || !me || !other || whisperBlock(prev, from)) return prev;
  const s = copyState(prev);
  s.whispers = [...(s.whispers ?? []), { id: ++s.nextId, day: s.day, from, to, text: words }];
  s.log.push({ id: ++s.nextId, day: s.day, phase: s.phase, text: `${me.name} whispered something to ${other.name}.`, public: true });
  return s;
}

/** Somebody wants another game with the same people. */
export function wantAgain(prev: BotcGameState, id: string): BotcGameState {
  if (!byId(prev, id) || prev.phase !== 'game_over' || prev.again?.includes(id)) return prev;
  return { ...prev, again: [...(prev.again ?? []), id] };
}

/** Scenes on or off, for every screen. */
export const setBrisk = (prev: BotcGameState, brisk: boolean): BotcGameState => ({ ...prev, brisk });

/** Why the day can't end yet, or null. */
export function endDayBlock(s: BotcGameState): string | null {
  if (!dayOpen(s)) return 'Waiting for a decision';
  if (s.v2!.bishopNeeds && bishopActive(s) && s.storytellerMode === 'human' && !s.executionOccurredToday) {
    return `Bishop: first nominate ${s.v2!.bishopNeeds === 'evil' ? 'an evil' : 'a good'} player`;
  }
  return null;
}

/**
 * Ends the day: judges madness, executes whoever is about to die, and starts the night. If a
 * Butcher may still nominate, the day goes on once more after the execution.
 */
export function scriptEndDay(prev: BotcGameState): BotcGameState {
  if (endDayBlock(prev)) return prev;
  const v = prev.v2!;
  if (v.bishopNeeds && bishopActive(prev) && !prev.executionOccurredToday) return storytellerNominate(prev);
  return push(prev, { k: 'judge-madness' }, { k: 'execute-block' }, { k: 'dusk' });
}

/** The person who may still nominate somebody after the execution, being the Butcher. */
export const butcherToGo = (s: BotcGameState): PlayerState | undefined =>
  s.v2?.butcherOpen && s.executionOccurredToday && !bishopActive(s) ? s.players.find((p) => p.alive && !p.isAI && p.roleId === 'butcher') : undefined;

function dusk(r: Run): void {
  const { s, v } = r;
  if (v.butcherOpen && s.players.some((q) => q.alive && !nomineeBlock(s, q))) {
    s.dawnAnnouncement += ' The Butcher may nominate once more.';
    // The town was ready for the night. A computer nominates by itself; a person needs the time for it.
    const butcher = butcherToGo(s);
    if (butcher) {
      rouse(s);
      r.tell({ kind: 'news', title: plain(`${butcher.name} is the Butcher`), text: 'So they may nominate somebody once more today.', whoId: butcher.id });
    }
    // The offer stands until the day is ended again.
    v.tasks = [];
    return;
  }
  if (!s.executionOccurredToday) {
    r.log(`Day ${s.day} ends with no execution.`, true);
    r.tell({ kind: 'no_execution' });
  }
  if (v.mastermindDay === s.day) {
    r.finish('good', 'The Demon is dead, and nobody was executed on the Mastermind’s extra day.');
  }
  if (!s.executionOccurredToday) {
    if (villageCount(s) === 3) {
      const mayor = holder(s, 'mayor');
      if (mayor && !(mayor.alignment === 'good' && r.goodBlocked())) {
        r.finish(mayor.alignment, `Only 3 players live, nobody was executed, and ${mayor.name} is the Mayor.`);
      }
      const dud = !mayor && s.players.find((p) => living(p) && effective(p) === 'mayor' && impairment(s, p));
      if (dud) r.log(`${dud.name} (Mayor) was ${impairment(s, dud)}, so the town did not win with three players left.`);
    }
    if (s.players.some((p) => works(s, p, 'vortox'))) {
      r.finish('evil', 'Nobody was executed while the Vortox was in play.');
    }
  }
  v.statuses = v.statuses.filter(
    (st) => !st.until || st.until.day > s.day || (st.until.day === s.day && st.until.at === 'dawn')
  );
  s.day += 1;
  s.phase = 'night_actions';
  s.onTheBlock = null;
  s.nomination = null;
  s.tonightDeaths = [];
  v.step = 0;
  v.shown = Object.fromEntries(s.players.map((p) => [p.id, p.alive]));
  v.woke = [];
  v.goonUsed = false;
  v.butcherOpen = false;
  v.bishopNeeds = null;
  v.lastNomination = null;
  for (const p of s.players) {
    p.nightReady = false;
    p.butlerMasterId = null;
  }
  s.sleepy = [];
  s.roused = [];
  s.dawnAnnouncement = `Night ${s.day}. Look at your own screen in secret.`;
  r.log(`Night ${s.day} begins.`, true);
  r.tell({ kind: 'dusk' });
  v.tasks.push({ k: 'night' });
}

// ── MADNESS ──

/** The Storyteller executes a player for madness (Mutant, Cerenovus). */
export function executeForMadness(prev: BotcGameState, id: string): BotcGameState {
  const p = byId(prev, id);
  if (!prev.v2 || !p || !dayOpen(prev) || prev.executionOccurredToday || isTraveller(p)) return prev;
  return push(prev, { k: 'madness', p: id });
}

export function madnessReason(s: BotcGameState, p: PlayerState): string | null {
  const mad = hasStatus(s, p, 'mad');
  if (mad) return `Mad that they are the ${charName(mad.character!)}`;
  return works(s, p, 'mutant') ? 'Mutant: must not claim to be an Outsider' : null;
}

function madness(r: Run, t: ScriptTask): void {
  const p = byId(r.s, t.p)!;
  r.log(`The Storyteller executes ${p.name}.`, true);
  execute(r, p, 'storyteller');
}

/**
 * The automatic Storyteller judges madness from what was posted to the town feed: a mad player
 * must have claimed the right character today, and must not have claimed another since.
 */
function judgeMadness(r: Run): void {
  const { s } = r;
  if (s.storytellerMode === 'human' || s.executionOccurredToday) return;
  for (const p of s.players) {
    const mad = hasStatus(s, p, 'mad');
    if (!mad || !p.alive || isTraveller(p)) continue;
    const today = s.speeches.filter((x) => x.playerId === p.id && x.day === s.day && x.claimedRoleId);
    const said = today[today.length - 1]?.claimedRoleId === mad.character;
    const slipped = s.speeches.some(
      (x) => x.playerId === p.id && x.day === s.day && /\b(mad|madness|cerenovus)\b/i.test(x.text)
    );
    if (said && !slipped) continue;
    // "Might be executed": evil players don't get to profit from it.
    if (p.alignment === 'evil') continue;
    execute(r, p, 'storyteller');
    return;
  }
}

/** The automatic Storyteller executes a Mutant who claims to be an Outsider. */
function mutantSlip(r: Run, t: ScriptTask): void {
  const { s } = r;
  const p = byId(s, t.p)!;
  if (s.storytellerMode === 'human' || s.executionOccurredToday || !p.alive) return;
  if (p.publicClaim && teamOf(p.publicClaim) === 'outsider' && works(s, p, 'mutant')) execute(r, p, 'storyteller');
}

export function scriptSpeech(
  prev: BotcGameState,
  id: string,
  text: string,
  claim?: CharacterId | null,
  small?: boolean
): BotcGameState {
  const trimmed = text.trim();
  const p = byId(prev, id);
  if (!trimmed || !p) return prev;
  const s = copyState(prev);
  const me = byId(s, id)!;
  if (claim !== undefined && !isTraveller(me)) me.publicClaim = claim;
  s.nextId += 1;
  s.speeches.push({
    id: `sp_${s.nextId}`,
    day: s.day,
    playerId: id,
    playerName: me.name,
    text: trimmed.slice(0, 220),
    claimedRoleId: isTraveller(me) ? null : (claim ?? me.publicClaim),
    ...(small && { small }),
  });
  if (!claim || !dayOpen(prev)) return s;
  return push(s, { k: 'speech', p: id });
}

// ── DAY ABILITIES ──

export interface DayAbility {
  id: 'slayer' | 'gossip' | 'juggler' | 'artist' | 'savant' | 'token' | 'matron' | 'judge';
  label: string;
  /** Reason it can't be used now */
  reason?: string;
  /** Public claims are open to everyone, as a bluff */
  open?: boolean;
}

/** The day abilities this player could use or pretend to use. */
export function dayAbilities(s: BotcGameState, p: PlayerState): DayAbility[] {
  if (!s.v2 || s.phase === 'game_over' || isNightPhase(s)) return [];
  const out: DayAbility[] = [];
  const mine = acting(p);
  const script = SCRIPTS[s.scriptId].characters.map((c) => c.id);
  const able = p.alive || Boolean(hasStatus(s, p, 'ability'));
  const now = dayOpen(s) ? undefined : 'Not now';
  const spent = (c: CharacterId) => (canUse(s, p, c) ? undefined : 'Already used');
  const bluff = !isTraveller(p);
  if (able && ((script.includes('slayer') && bluff) || mine === 'slayer')) {
    out.push({ id: 'slayer', label: 'Slayer shot', open: true, reason: now ?? spent('slayer') });
  }
  if (able && ((script.includes('gossip') && bluff) || mine === 'gossip')) {
    out.push({
      id: 'gossip',
      label: 'Gossip statement',
      open: true,
      reason: now ?? (p.v!.mem.gossip?.day === s.day ? 'Once a day' : undefined),
    });
  }
  if (able && ((script.includes('juggler') && bluff) || mine === 'juggler')) {
    out.push({ id: 'juggler', label: 'Juggler guesses', open: true, reason: now ?? spent('juggler') });
  }
  if (able && mine === 'artist') out.push({ id: 'artist', label: 'Artist question', reason: now ?? spent('artist') });
  if (able && mine === 'savant') {
    const visits = s.day === p.v!.mem.day ? p.v!.uses.savant ?? 0 : 0;
    out.push({
      id: 'savant',
      label: 'Savant visit',
      reason: now ?? (visits >= useLimit(s, p) ? 'Once a day' : undefined),
    });
  }
  if (!p.alive && p.hasGhostVote && s.players.some((q) => q.roleId === 'beggar' && q.alive)) {
    out.push({ id: 'token', label: 'Give your vote to the Beggar', reason: now });
  }
  if (able && mine === 'matron') {
    out.push({ id: 'matron', label: 'Matron: swap seats', reason: now ?? (p.v!.mem.day === s.day ? 'Once a day' : undefined) });
  }
  if (able && mine === 'judge') {
    const last = s.nomination && !s.nomination.exile ? s.nomination : s.v2.lastNomination;
    const open = !s.v2.prompt && Boolean(last) && !s.nomination?.exile && !s.executionOccurredToday;
    out.push({
      id: 'judge',
      label: 'Judge: force the result',
      reason:
        spent('judge') ??
        (!open ? 'Nobody is nominated' : last!.nominatorId === p.id ? 'You made this nomination' : undefined),
    });
  }
  return out;
}

function allowed(s: BotcGameState, id: string, what: DayAbility['id']): PlayerState | null {
  const p = byId(s, id);
  return p && dayAbilities(s, p).some((a) => a.id === what && !a.reason) ? p : null;
}

export function scriptSlayer(prev: BotcGameState, id: string, targetId: string): BotcGameState {
  const q = byId(prev, targetId);
  if (!allowed(prev, id, 'slayer') || !q) return prev;
  return push(prev, { k: 'slayer', p: id, q: targetId });
}

function slayer(r: Run, t: ScriptTask): void {
  const { s } = r;
  const p = byId(s, t.p)!;
  const q = byId(s, t.q)!;
  r.spend(p, 'slayer');
  p.slayerAbilityUsed = true;
  rouse(s);
  p.publicClaim = isTraveller(p) ? p.publicClaim : 'slayer';
  const demon =
    teamOf(q.roleId) === 'demon' ||
    (works(s, p, 'slayer') &&
      worksDead(s, q, 'recluse') &&
      r.stYesNo('recluse', `${q.name} is the Recluse`, `${p.name} is the Slayer and shoots them. Does the Recluse look like the Demon, and die?`, () => r.rand() < 0.25));
  const died = demon && works(s, p, 'slayer') && r.kill(q, { cause: 'ability', by: p });
  r.log(`${p.name} claimed Slayer and shot ${q.name}${died ? '. They die' : '. Nothing happened'}.`, true);
  r.tell({ kind: 'shot', byId: p.id, whoId: q.id, hit: died, gun: 'slayer' });
}

const usable = (s: BotcGameState, st: Statement): boolean =>
  st.t !== 'free' ? Boolean(describeStatement(s, st)) : Boolean(st.text.trim()) && s.storytellerMode === 'human';

export function scriptGossip(prev: BotcGameState, id: string, st: Statement): BotcGameState {
  if (!allowed(prev, id, 'gossip') || !usable(prev, st)) return prev;
  return push(prev, { k: 'gossip', p: id, st });
}

/** A human Storyteller rules on any claim the app can't check, and may overrule the rest. */
function ruleOn(r: Run, st: Statement, title: string): boolean {
  const truth = evalStatement(r.s, st);
  return r.stYesNo('truth', title, `“${describeStatement(r.s, st)}” Is this true?`, () => truth ?? false);
}

function gossip(r: Run, t: ScriptTask): void {
  const { s } = r;
  const p = byId(s, t.p)!;
  const text = describeStatement(s, t.st!).slice(0, 200);
  const real = acting(p) === 'gossip';
  const truth = real && ruleOn(r, t.st!, `${p.name} is the Gossip`);
  p.v!.mem.gossip = { day: s.day, text, true: truth };
  p.publicClaim = isTraveller(p) ? p.publicClaim : 'gossip';
  r.log(`${p.name} made a Gossip statement: “${text}”`, true);
  s.speeches.push({
    id: r.id('sp'),
    day: s.day,
    playerId: p.id,
    playerName: p.name,
    text: `Gossip: ${text}`,
    claimedRoleId: isTraveller(p) ? null : 'gossip',
  });
}

export function scriptJuggle(
  prev: BotcGameState,
  id: string,
  guesses: Array<{ id: string; c: CharacterId }>
): BotcGameState {
  if (!allowed(prev, id, 'juggler') || guesses.length > 5) return prev;
  if (guesses.some((g) => !byId(prev, g.id) || !CHARACTERS[g.c])) return prev;
  return push(prev, { k: 'juggle', p: id, ids: guesses.map((g) => g.id), chars: guesses.map((g) => g.c) });
}

function juggle(r: Run, t: ScriptTask): void {
  const { s } = r;
  const p = byId(s, t.p)!;
  r.spend(p, 'juggler');
  const correct = t.ids!.filter((id, i) => byId(s, id)!.roleId === t.chars![i]).length;
  p.v!.mem.juggle = { day: s.day, correct };
  p.publicClaim = isTraveller(p) ? p.publicClaim : 'juggler';
  const text = t.ids!.length
    ? t.ids!.map((id, i) => `${byId(s, id)!.name} is the ${charName(t.chars![i])}`).join(', ')
    : 'no guesses';
  r.log(`${p.name} juggled: ${text}.`, true);
  s.speeches.push({
    id: r.id('sp'),
    day: s.day,
    playerId: p.id,
    playerName: p.name,
    text: `Juggler: ${text}.`.slice(0, 220),
    claimedRoleId: isTraveller(p) ? null : 'juggler',
  });
}

export function scriptArtist(prev: BotcGameState, id: string, st: Statement): BotcGameState {
  if (!allowed(prev, id, 'artist') || !usable(prev, st)) return prev;
  return push(prev, { k: 'artist', p: id, st });
}

function artist(r: Run, t: ScriptTask): void {
  const { s } = r;
  const p = byId(s, t.p)!;
  const text = describeStatement(s, t.st!).slice(0, 200);
  const lie = r.lies(p, 'artist');
  const truth = evalStatement(s, t.st!);
  const answer = r.st(
    'answer',
    `${p.name} is the Artist and asks`,
    `Is this true? “${text}” ${lie ? 'They have to hear a wrong answer.' : 'Answer honestly.'}`,
    s.storytellerMode === 'auto' && truth !== null
      ? [{ id: truth !== lie ? 'yes' : 'no', label: 'Answer' }]
      : [
          { id: 'yes', label: 'Yes' },
          { id: 'no', label: 'No' },
          { id: 'unknown', label: 'I don’t know' },
        ],
    () => (truth === null ? 'unknown' : truth !== lie ? 'yes' : 'no')
  );
  r.spend(p, 'artist');
  r.inform(p, 'Artist', `You asked: “${text}” The answer is ${answer === 'yes' ? 'yes' : answer === 'no' ? 'no' : 'I don’t know'}.`);
}

export function scriptSavant(prev: BotcGameState, id: string): BotcGameState {
  return allowed(prev, id, 'savant') ? push(prev, { k: 'savant', p: id }) : prev;
}

function savant(r: Run, t: ScriptTask): void {
  const { s } = r;
  const p = byId(s, t.p)!;
  const mem = p.v!.mem;
  if (mem.day !== s.day) p.v!.uses.savant = 0;
  mem.day = s.day;
  r.spend(p, 'savant');
  const lie = r.lies(p, 'savant');
  const one = describeStatement(s, inventStatement(r, !lie));
  const two = describeStatement(s, inventStatement(r, false, [one]));
  const rows = r.stTexts(
    'savant',
    `${p.name} is the Savant and visits you`,
    lie ? 'Tell them two false things. They are drunk or poisoned, or the Vortox is in play.' : 'Tell them one true and one false thing. They don’t find out which is which.',
    [
      { label: lie ? 'False' : 'True', suggestion: one },
      { label: 'False', suggestion: two },
    ]
  );
  const [a, b] = r.shuffle(rows);
  r.inform(p, 'Savant', `1) ${a}. 2) ${b}.`.replace(/\.\./g, '.'));
}

export function scriptGiveToken(prev: BotcGameState, id: string): BotcGameState {
  return allowed(prev, id, 'token') ? push(prev, { k: 'token', p: id }) : prev;
}

function giveToken(r: Run, t: ScriptTask): void {
  const { s } = r;
  const p = byId(s, t.p)!;
  const beggar = s.players.find((q) => q.roleId === 'beggar' && q.alive);
  if (!beggar) return;
  p.hasGhostVote = false;
  beggar.v!.tokens += 1;
  r.log(`${p.name} gave their vote token to the Beggar (${beggar.name}).`, true);
  r.inform(beggar, 'Beggar', `${p.name} is ${p.alignment}.`, {
    highlightPlayerIds: [p.id],
    suspicion: { [p.id]: p.alignment === 'evil' ? 80 : -60 },
  });
}

export function scriptMatron(prev: BotcGameState, id: string, pairs: [string, string][]): BotcGameState {
  if (!allowed(prev, id, 'matron') || !pairs.length || pairs.length > 3) return prev;
  if (pairs.some(([a, b]) => a === b || !byId(prev, a) || !byId(prev, b))) return prev;
  return push(prev, { k: 'matron', p: id, ids: pairs.flat() });
}

function matron(r: Run, t: ScriptTask): void {
  const { s } = r;
  const p = byId(s, t.p)!;
  p.v!.mem.day = s.day;
  if (!works(s, p, 'matron')) {
    r.log(`${p.name} (Matron) tried to swap seats, but nothing happened.`, true);
    r.tell({ kind: 'news', title: plain(`${p.name} is the Matron and tries to swap seats`), text: 'But nothing happens.', whoId: p.id });
    return;
  }
  const swaps: string[] = [];
  for (let i = 0; i < t.ids!.length; i += 2) {
    const a = s.players.findIndex((q) => q.id === t.ids![i]);
    const b = s.players.findIndex((q) => q.id === t.ids![i + 1]);
    [s.players[a], s.players[b]] = [s.players[b], s.players[a]];
    r.log(`${p.name} (Matron) swapped the seats of ${s.players[a].name} and ${s.players[b].name}.`, true);
    swaps.push(`${s.players[a].name} and ${s.players[b].name}`);
  }
  s.players.forEach((q, i) => (q.seatIndex = i));
  r.tell({ kind: 'news', title: plain(`${p.name} is the Matron and swaps seats`), text: `New neighbors: ${swaps.join(', ')} trade places.`, whoId: p.id });
}

export function scriptJudge(prev: BotcGameState, id: string, pass: boolean): BotcGameState {
  return allowed(prev, id, 'judge') ? push(prev, { k: 'judge', p: id, why: pass ? 'pass' : 'fail' }) : prev;
}

function judge(r: Run, t: ScriptTask): void {
  const { s, v } = r;
  const p = byId(s, t.p)!;
  const last = v.lastNomination!;
  const q = byId(s, last.nomineeId)!;
  const voting = s.phase === 'day_voting';
  const able = works(s, p, 'judge');
  r.spend(p, 'judge');
  r.log(`${p.name} (Judge) rules that ${q.name} is ${t.why === 'pass' ? 'executed' : 'spared'}.`, true);
  r.tell({
    kind: 'news',
    title: plain(`${p.name} is the Judge: ${q.name} is ${t.why === 'pass' ? 'executed' : 'spared'}`),
    text: able ? undefined : 'But the ruling has no effect.',
    whoId: p.id,
  });
  if (!able) {
    r.log('The ruling has no effect.', true);
    return;
  }
  s.nomination = null;
  s.phase = 'day_discussion';
  if (t.why === 'pass') {
    execute(r, q, 'judge', p.id);
    return;
  }
  s.onTheBlock = last.previousBlock;
  v.highVotes = last.previousHigh;
  if (voting) v.lastNomination = null;
}

// ── STORYTELLER OVERRIDES ──

export type Override =
  | { k: 'alive' | 'ghost' | 'drunk' | 'poisoned'; p: string }
  | { k: 'character'; p: string; c: CharacterId }
  | { k: 'alignment'; p: string }
  | { k: 'win'; align: Alignment };

/** Lets the human Storyteller change the Grimoire directly. Nothing triggers from it. */
export function storytellerOverride(prev: BotcGameState, o: Override): BotcGameState {
  if (!prev.v2 || prev.storytellerMode !== 'human' || prev.phase === 'game_over') return prev;
  const s = copyState(prev);
  const r = new Run(s, {});
  if (o.k === 'win') {
    try {
      r.finish(o.align, 'The Storyteller ended the game.');
    } catch (e) {
      if (!(e instanceof GameOver)) throw e;
    }
    s.v2!.prompt = null;
    return s;
  }
  const p = byId(s, o.p);
  if (!p) return prev;
  let note = '';
  switch (o.k) {
    case 'alive':
      if (living(p)) {
        p.alive = false;
        p.v!.secretAlive = false;
      } else {
        p.alive = true;
      }
      // By night the town finds out in the morning, like about every other death.
      if (isNightPhase(s)) note = p.alive ? `brought ${p.name} back to life` : `killed ${p.name}`;
      else r.tell({ kind: 'news', title: plain(p.alive ? `${p.name} is alive again` : `${p.name} is dead`), text: 'The Storyteller says so.', whoId: p.id });
      break;
    case 'ghost':
      p.hasGhostVote = !p.hasGhostVote;
      note = p.hasGhostVote ? `gave ${p.name} one more last vote` : `took away the last vote of ${p.name}`;
      break;
    case 'drunk':
    case 'poisoned': {
      const mine = (st: { playerId: string; type: string; sourceChar: CharacterId | null }) =>
        st.playerId === p.id && st.type === o.k && st.sourceChar === null;
      const had = s.v2!.statuses.some(mine);
      if (had) r.dropStatuses(mine);
      else r.addStatus(o.k, p, null, null, null);
      note = `${had ? 'cured' : 'made'} ${p.name}${had ? '' : ` ${o.k}`}`;
      break;
    }
    case 'alignment':
      r.setAlignment(p, p.alignment === 'good' ? 'evil' : 'good');
      note = `made ${p.name} ${p.alignment}`;
      break;
    case 'character':
      if (p.roleId !== o.c && !isTraveller(p) && teamOf(o.c) !== 'traveller') {
        r.become(p, o.c);
        note = `turned ${p.name} into the ${charName(o.c)}`;
      }
      break;
  }
  if (note) r.log(`The Storyteller ${note}.`);
  // A waiting question may no longer fit, so it is asked again from the new state.
  if (s.v2!.prompt) {
    s.v2!.prompt = null;
    return advance(s);
  }
  sync(s);
  return s;
}

/** Reminder tokens for the Grimoire view. */
export function reminders(s: BotcGameState, p: PlayerState): string[] {
  const out: string[] = [];
  const text: Record<string, string> = {
    sober: 'Sober and healthy',
    twice: 'Acts twice',
    safe: 'Can’t die tonight',
    monk: 'Safe from the Demon',
    survives: 'Survives execution',
    exorcised: 'Exorcised',
    cursed: 'Cursed',
    votes3: '3 votes',
    negative: 'Negative vote',
    ability: 'Keeps ability',
    vigor: 'Poisons a neighbor',
  };
  const bad = impairment(s, p);
  if (bad) out.push(bad === 'drunk' ? 'Drunk' : 'Poisoned');
  for (const st of s.v2!.statuses) {
    if (st.playerId !== p.id) continue;
    const label = st.type === 'mad' ? `Mad: ${charName(st.character!)}` : text[st.type];
    if (label && hasStatus(s, p, st.type) && !out.includes(label)) out.push(label);
  }
  const v = p.v!;
  if (v.gained) out.push(`Has the ${charName(v.gained)} ability${v.inert ? ' (no effect)' : ''}`);
  if (p.perceivedRoleId !== p.roleId) out.push(`Thinks: ${charName(p.perceivedRoleId)}`);
  if (p.isRedHerring) out.push('False alarm');
  if (v.secretAlive) out.push('Still lives');
  if (v.tokens) out.push(`${v.tokens} vote token${v.tokens > 1 ? 's' : ''}`);
  for (const q of s.players) {
    if (q.v!.mem.twin === p.id) out.push('Twin');
    if (q.v!.mem.grandchild === p.id) out.push('Grandchild');
    if (q.v!.mem.moon?.id === p.id) out.push('Moonchild’s choice');
  }
  if (isSober(s, p) && p.roleId === 'beggar') out.push('Always sober');
  return out;
}

export { displayAlive, isTraveller, livingNeighbours };
