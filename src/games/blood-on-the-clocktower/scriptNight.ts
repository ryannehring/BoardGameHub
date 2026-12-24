import { listNames } from '../../hub/words';
import { CHARACTERS } from './data';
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
  impairment,
  inPlay,
  isTraveller,
  keepsAbility,
  living,
  looksDead,
  livingNeighbours,
  nearestTownsfolk,
  NeedInput,
  Run,
  scriptCharacters,
  shownAlignment,
  teamCharacters,
  teamOf,
  villageCount,
  works,
  worksDead,
} from './scriptCore';
import type {
  BotcGameState,
  CharacterId,
  CharacterTeam,
  PlayerState,
  PromptOption,
  ScriptPrompt,
  ScriptTask,
  Statement,
} from './types';

type Step = { order: number; c: string };

/** Things that happen at a fixed point of the night but are not one character waking up. */
const SPECIAL_FIRST: Step[] = [
  { order: 5, c: '@minions' },
  { order: 8.5, c: '@demon' },
  { order: 9, c: '@early' },
  { order: 9.5, c: '@lunatic' },
  { order: 90, c: '@end' },
];
const SPECIAL_OTHER: Step[] = [
  { order: 0.5, c: '@early' },
  { order: 20, c: '@lunatic' },
  { order: 32.5, c: '@arbitrary' },
  { order: 40, c: '@barber' },
  { order: 50, c: '@moonchild' },
  { order: 52, c: '@late' },
  { order: 90, c: '@end' },
];
/** Listed in the night order only as reminders; handled when they happen. */
const PASSIVE: CharacterId[] = ['lunatic', 'barber', 'moonchild', 'sweetheart', 'scarlet_woman'];

function nightSteps(first: boolean): Step[] {
  const rows = Object.values(CHARACTERS)
    .filter((c) => !PASSIVE.includes(c.id) && !(c.id === 'grandmother' && !first))
    .map((c) => ({ order: (first ? c.firstNightOrder : c.otherNightOrder) ?? 0, c: c.id as string }))
    .filter((x) => x.order > 0);
  return [...rows, ...(first ? SPECIAL_FIRST : SPECIAL_OTHER)].sort((a, b) => a.order - b.order);
}
const FIRST = nightSteps(true);
const OTHER = nightSteps(false);

/** Abilities that only act on "your 1st night"; a character gained later uses them that night. */
const FIRST_ONLY: CharacterId[] = [
  'grandmother', 'clockmaker', 'evil_twin', 'godfather',
  'washerwoman', 'librarian', 'investigator', 'chef',
];

function actors(s: BotcGameState, c: CharacterId): PlayerState[] {
  return s.players.filter((p) => {
    if (acting(p) !== c) return false;
    if (c === 'sage' || c === 'ravenkeeper') return Boolean(p.v!.mem.killer) || s.tonightDeaths.includes(p.id);
    return living(p) || keepsAbility(s, p);
  });
}

// ── EVERYBODY CHOOSES AT THE SAME TIME ──

/** Prompt key of the tap that changes nothing, for people who have no choice to make tonight. */
export const GUESS = 'guess';

/** What this player will be asked tonight, as far as that is known at the start of the night. */
function firstQuestion(s: BotcGameState, p: PlayerState): Omit<ScriptPrompt, 'id'> | null {
  const steps = (s.day === 1 ? FIRST : OTHER).slice(s.v2!.step);
  for (const { c } of steps) {
    const task: ScriptTask | null =
      c === '@lunatic' && p.roleId === 'lunatic'
        ? { k: 'lunatic', p: p.id }
        : c === acting(p) && actors(s, c as CharacterId).some((q) => q.id === p.id)
          ? { k: 'act', p: p.id, c: c as CharacterId, first: s.day === 1 }
          : null;
    if (!task) continue;
    const run = new Run(copyState(s), {});
    try {
      if (task.k === 'lunatic') actLunatic(run, task);
      else actCharacter(run, task);
    } catch (e) {
      // A question for somebody else, such as the Storyteller, has to wait until the night gets there.
      if (e instanceof NeedInput) return e.prompt.to === p.id ? e.prompt : null;
      if (!(e instanceof GameOver)) throw e;
    }
  }
  return null;
}

/** Looks like a real choice from across the table, so nobody can tell who has one. */
function sleeperQuestion(s: BotcGameState, p: PlayerState): Omit<ScriptPrompt, 'id'> {
  // Some Travellers choose before everybody else.
  const chose = (s.day === 1 ? FIRST : OTHER).slice(0, s.v2!.step).some(({ c }) => c === acting(p) && actors(s, c as CharacterId).some((q) => q.id === p.id));
  const evil = shownAlignment(p) === 'evil';
  const [title, why] = chose ? ['You are done', 'You have chosen already.']
    : looksDead(s, p) ? ['You only look dead', 'Everybody thinks you are a ghost, but you live on. After a day on which nobody dies, you kill again.']
    : !displayAlive(s, p) ? ['You are a ghost', 'Nothing happens to you at night any more.']
    : ['You sleep tonight', 'You have nothing to decide.'];
  return {
    key: GUESS,
    to: p.id,
    title,
    text: `${why} Tap ${evil ? 'any player' : 'the player you suspect most'}, so that nobody can tell.${evil ? '' : ' You find it again under “Secrets”.'}`,
    players: {
      min: 1,
      max: 1,
      list: s.players.map((q) => ({ id: q.id, label: q.name, ...(q.id === p.id && { reason: 'Not yourself' }) })),
    },
  };
}

/** Queues the next acting characters, or ends the night. */
export function nextNightStep(r: Run): void {
  const { s, v } = r;
  const steps = s.day === 1 ? FIRST : OTHER;
  while (v.step < steps.length) {
    const c = steps[v.step++].c;
    const queue: ScriptTask[] = [];
    if (c === '@early') {
      if (!s.together) continue;
      v.early = Object.fromEntries(
        s.players
          .filter((p) => !p.isAI)
          .map((p) => [p.id, { prompt: firstQuestion(s, p) ?? sleeperQuestion(s, p), answer: null }])
      );
      v.tasks.unshift({ k: 'night' });
      return;
    }
    if (c === '@end') {
      queue.push({ k: 'night-end' });
    } else if (c === '@late') {
      for (const p of s.players) {
        if (p.v!.pendingFirst && (living(p) || keepsAbility(s, p)) && FIRST_ONLY.includes(acting(p))) {
          queue.push({ k: 'act', p: p.id, c: acting(p), first: true });
        }
      }
    } else if (c === '@lunatic') {
      for (const p of s.players) if (p.roleId === 'lunatic' && living(p)) queue.push({ k: 'lunatic', p: p.id });
    } else if (c.startsWith('@')) {
      queue.push({ k: c });
    } else {
      for (const p of actors(s, c as CharacterId)) {
        const task: ScriptTask = { k: 'act', p: p.id, c: c as CharacterId, first: s.day === 1 };
        queue.push(task);
        if (hasStatus(s, p, 'twice') && c !== 'apprentice') queue.push({ ...task, why: 'again' });
      }
    }
    if (queue.length) {
      v.tasks.unshift(...queue, { k: 'night' });
      return;
    }
  }
}

const TODAY = 'dusk' as const;
const until = (s: BotcGameState, at: 'dawn' | 'dusk', days = 0) => ({ day: s.day + days, at });

const dead = (q: PlayerState) => (q.alive ? null : 'Dead');
const self = (p: PlayerState) => (q: PlayerState) => (q.id === p.id ? 'Not yourself' : null);
const any =
  (...tests: Array<(q: PlayerState) => string | null>) =>
  (q: PlayerState) =>
    tests.reduce<string | null>((a, t) => a ?? t(q), null);

function charOptions(ids: CharacterId[], why?: (c: CharacterId) => string | null): PromptOption[] {
  return ids.map((c) => {
    const reason = why?.(c);
    return { id: c, label: charName(c), ...(reason ? { reason } : {}) };
  });
}

/** The first player each night whose ability chooses the Goon becomes drunk and turns the Goon. */
function touch(r: Run, p: PlayerState, q: PlayerState): void {
  const { s, v } = r;
  if (v.goonUsed || q.id === p.id || !works(s, q, 'goon')) return;
  v.goonUsed = true;
  r.addStatus('drunk', p, q, 'goon', until(s, TODAY));
  r.log(`${p.name} chose the Goon (${q.name}) and got drunk.`);
  r.setAlignment(q, p.alignment);
}

function choosePlayers(
  r: Run,
  p: PlayerState,
  c: CharacterId,
  text: string,
  o: {
    n?: number;
    not?: (q: PlayerState) => string | null;
    pass?: string;
    note?: string;
    ordered?: boolean;
    characters?: PromptOption[];
    key?: string;
  } = {}
): { players: PlayerState[]; character?: CharacterId; pass: boolean } | null {
  r.wake(p);
  const a = r.ask(p, o.key ?? 'choose', {
    title: charName(c),
    text,
    char: c,
    max: o.n ?? 1,
    not: o.not,
    pass: o.pass,
    note: o.note,
    ordered: o.ordered,
    characters: o.characters,
  });
  if (!a) return null;
  const players = (a.players ?? []).map((id) => byId(r.s, id)!);
  // A Demon without its ability is a story of its own, and whoever only asks something hears a wrong answer.
  const off = teamOf(c) !== 'demon' && !works(r.s, p, c) ? impairment(r.s, p) : null;
  if (a.pass) r.log(`${p.name} (${charName(c)}) chose nobody.`);
  else {
    r.log(
      `${p.name} (${charName(c)}) chose ${listNames(players.map((q) => (q.id === p.id ? 'themselves' : q.name)))}${
        a.character ? ` as ${charName(a.character)}` : ''
      }${off ? `, but was ${off}` : ''}.`
    );
  }
  return { players, character: a.character, pass: Boolean(a.pass) };
}

// ── DEMON ATTACKS ──

/** Asks for a Demon's targets. Shared by real Demons and the Lunatic. */
function demonTargets(r: Run, p: PlayerState, c: CharacterId): PlayerState[] | null {
  const { s, v } = r;
  const mem = p.v!.mem;
  const note = p.roleId === 'lunatic' ? undefined : v.lunaticNote ?? undefined;
  if (c === 'zombuul' && v.diedToday.length > 0) return null;
  if (c === 'po') {
    const three = Boolean(mem.charged);
    const a = three
      ? choosePlayers(r, p, c, 'You chose nobody last time. Choose 3 players: they die in this order.', {
          n: Math.min(3, s.players.length),
          ordered: true,
          note,
        })
      : choosePlayers(r, p, c, 'Choose a player: they die. Or choose nobody and choose 3 players next time.', {
          pass: 'Choose nobody',
          note,
        });
    mem.charged = Boolean(a?.pass);
    return a?.players ?? [];
  }
  const two = c === 'shabaloth';
  const a = choosePlayers(
    r,
    p,
    c,
    c === 'pukka'
      ? 'Choose a player: they are poisoned. The player you poisoned before dies.'
      : two
        ? 'Choose 2 players: they die in this order.'
        : c === 'imp'
          ? 'Choose a player to kill. If you choose yourself, you die, and a Minion becomes the new Imp.'
          : 'Choose a player: they die.',
    { n: two ? 2 : 1, ordered: two, note }
  );
  return a?.players ?? [];
}

function demonKill(
  r: Run,
  p: PlayerState,
  t: PlayerState,
  c: CharacterId,
  instead?: () => boolean
): boolean {
  const { s, v } = r;
  if (!works(s, p, c)) {
    if (living(t)) r.abnormal(p);
    const off = impairment(s, p);
    r.log(`${p.name} (${charName(c)}) ${off ? `was ${off}` : 'had no ability'}, so ${t.name} was unharmed.`);
    return false;
  }
  if (!living(t)) return false;
  if (v.arbitrary !== 'none') {
    const stop = r.stYesNo(
      `spare:${t.id}`,
      `${p.name} attacks ${t.name}`,
      'The Pit-Hag made a new Demon, so you decide who dies tonight. Does this player survive?',
      () => v.arbitrary === 'no_deaths'
    );
    if (stop) {
      r.log(`${t.name} was spared.`);
      return false;
    }
  }
  let victim = t;
  if (works(s, t, 'mayor')) {
    const others = s.players.filter((q) => q.alive && q.id !== t.id && q.id !== p.id);
    const to = r.st(
      'mayor',
      'The Mayor would die',
      'Somebody else may die instead. Who dies?',
      [
        { id: t.id, label: t.name, detail: 'Mayor' },
        ...others.map((q) => ({ id: q.id, label: q.name, detail: charName(q.roleId) })),
      ],
      () => (others.length && r.rand() < 0.65 ? r.pick(others).id : t.id)
    );
    victim = byId(s, to)!;
    if (victim.id !== t.id) r.log(`The Mayor was lucky: ${victim.name} was attacked instead.`);
  }
  return r.kill(victim, { cause: 'demon', by: p, instead });
}

function demonAct(r: Run, p: PlayerState, c: CharacterId, first: boolean): void {
  const { s, v } = r;
  const mem = p.v!.mem;
  const held = Boolean(hasStatus(s, p, 'exorcised'));

  if (c === 'shabaloth') {
    const back = (mem.chosen ?? [])
      .map((id) => byId(s, id)!)
      .filter((q) => !living(q) && !isTraveller(q));
    if (back.length && works(s, p, c)) {
      const id = r.st(
        'regurgitate',
        `${p.name} is the Shabaloth`,
        'Does somebody they killed last night come back to life?',
        [
          { id: 'none', label: 'Nobody' },
          ...back.map((q) => ({ id: q.id, label: q.name, detail: charName(q.roleId) })),
        ],
        () => (!p.v!.uses.back && r.rand() < 0.4 ? r.pick(back).id : 'none')
      );
      if (id !== 'none') {
        p.v!.uses.back = 1;
        r.revive(byId(s, id)!);
      }
    }
    mem.chosen = [];
  }

  if (c === 'pukka') {
    const old = v.statuses.filter(
      (st) => st.type === 'poisoned' && st.sourceId === p.id && st.sourceChar === 'pukka'
    );
    const targets = held ? [] : demonTargets(r, p, c) ?? [];
    for (const t of targets) {
      touch(r, p, t);
      if (works(s, p, c)) r.addStatus('poisoned', t, p, 'pukka', null);
      else r.abnormal(p);
    }
    if (works(s, p, c)) {
      for (const st of old) {
        const t = byId(s, st.playerId)!;
        if (!first) demonKill(r, p, t, c);
        r.dropStatuses((x) => x.id === st.id);
      }
    }
    return;
  }

  if (held || first) return;
  const targets = demonTargets(r, p, c);
  if (!targets) return;
  if (c === 'shabaloth') mem.chosen = targets.map((t) => t.id);

  for (const t of targets) {
    touch(r, p, t);
    if (c === 'imp' && t.id === p.id && works(s, p, c)) {
      if (r.kill(p, { cause: 'demon', by: p })) {
        const minions = s.players.filter((q) => q.alive && teamOf(q.roleId) === 'minion');
        const already = s.players.some((q) => living(q) && teamOf(q.roleId) === 'demon');
        if (minions.length && !already) {
          r.become(
            r.stPlayer('starpass', 'The Imp died', 'Which Minion is the new Imp?', minions),
            'imp'
          );
        }
      }
      continue;
    }
    const wasMinion = teamOf(t.roleId) === 'minion';
    const jump =
      c === 'fang_gu' && !v.fangGuJumped && teamOf(t.roleId) === 'outsider' && t.id !== p.id
        ? () => {
            v.fangGuJumped = true;
            r.become(t, 'fang_gu', 'evil');
            r.kill(p, { cause: 'ability', sure: true });
            return true;
          }
        : undefined;
    const died = demonKill(r, p, t, c, jump);
    if (died && c === 'vigormortis' && wasMinion && !living(t)) {
      r.addStatus('ability', t, p, 'vigormortis', null);
      const cw = nearestTownsfolk(s, t, 1);
      const ccw = nearestTownsfolk(s, t, -1);
      if (cw && ccw) {
        const side = r.st(
          'vigor',
          `The Vigormortis killed ${t.name}`,
          'Which Townsfolk beside them is poisoned?',
          cw.id === ccw.id
            ? [{ id: '1', label: cw.name }]
            : [
                { id: '1', label: cw.name, detail: charName(cw.roleId) },
                { id: '-1', label: ccw.name, detail: charName(ccw.roleId) },
              ],
          () => (cw.alive === ccw.alive ? r.pick(['1', '-1']) : cw.alive ? '1' : '-1')
        );
        r.addStatus('vigor', t, p, 'vigormortis', null, { side: Number(side) as 1 | -1 });
      }
    }
  }
}

function lunaticAct(r: Run, p: PlayerState, first: boolean): void {
  const { s, v } = r;
  const c = p.perceivedRoleId;
  if (first && c !== 'pukka') return;
  const targets = demonTargets(r, p, c);
  if (!targets) return;
  if (c === 'shabaloth') p.v!.mem.chosen = targets.map((t) => t.id);
  for (const t of targets) touch(r, p, t);
  v.lunaticNote = `The Lunatic (${p.name}) chose ${
    targets.length ? listNames(targets.map((t) => t.name)) : 'nobody'
  }.`;
  for (const d of s.players) {
    if (living(d) && teamOf(d.roleId) === 'demon') {
      r.inform(d, 'The Lunatic chose', v.lunaticNote, { isEvilTeamInfo: true });
    }
  }
}

// ── INFORMATION ──

/** Recluse and Spy may register as something else. */
function seemsEvil(r: Run, q: PlayerState, who: string): boolean {
  const { s } = r;
  if (worksDead(s, q, 'recluse') || worksDead(s, q, 'spy')) {
    return r.stYesNo(
      `evil:${q.id}:${who}`,
      `${q.name} is the ${charName(q.roleId)}`,
      `They can look good or evil. Do they look evil to the ${who}?`,
      () => r.rand() < 0.5
    );
  }
  return q.alignment === 'evil';
}

function seemsTeam(r: Run, q: PlayerState, team: CharacterTeam, who: string): boolean {
  const { s } = r;
  const may =
    (worksDead(s, q, 'recluse') && (team === 'minion' || team === 'demon')) ||
    (worksDead(s, q, 'spy') && (team === 'townsfolk' || team === 'outsider'));
  if (may) {
    return r.stYesNo(
      `team:${q.id}:${who}:${team}`,
      `${q.name} is the ${charName(q.roleId)}`,
      `But do they look like ${team === 'outsider' ? 'an' : 'a'} ${CHARACTERS_LABEL[team]} to the ${who}?`,
      () => r.rand() < 0.35
    );
  }
  return teamOf(q.roleId) === team;
}

const CHARACTERS_LABEL: Record<CharacterTeam, string> = {
  townsfolk: 'Townsfolk',
  outsider: 'Outsider',
  minion: 'Minion',
  demon: 'Demon',
  traveller: 'Traveller',
};

/** A character to show for a player whose token may register as something else. */
function shownCharacter(r: Run, q: PlayerState, who: string): CharacterId {
  const { s } = r;
  if (worksDead(s, q, 'recluse') || worksDead(s, q, 'spy')) {
    const teams: CharacterTeam[] =
      q.roleId === 'recluse' ? ['minion', 'demon'] : ['townsfolk', 'outsider'];
    const pool = [q.roleId, ...teams.flatMap((t) => teamCharacters(s, t))];
    return r.stChar(`shown:${q.id}`, `${q.name} is the ${charName(q.roleId)}`, `But which character does the ${who} see?`, pool, () =>
      r.rand() < 0.6 ? q.roleId : r.pick(pool)
    );
  }
  return q.roleId;
}

/** Who a question to the Storyteller is about. */
const about = (p: PlayerState, c: CharacterId): string =>
  p.roleId === c ? `${p.name} is the ${charName(c)}` : p.v!.gained === c ? `${p.name} has the ability of the ${charName(c)}` : `${p.name} thinks they are the ${charName(c)}`;

const WRONG = 'What they hear tonight is wrong.';

/** Tells a number, true or false. */
function tellNumber(
  r: Run,
  p: PlayerState,
  c: CharacterId,
  truth: number,
  max: number,
  body: (n: number) => string,
  suspicion?: (n: number) => Record<string, number>
): void {
  r.wake(p);
  let n = truth;
  if (r.lies(p, c)) {
    const from = Array.from({ length: Math.max(max, 1) + 1 }, (_, i) => i).filter((x) => x !== truth);
    n = r.stNumber('number', about(p, c), `${WRONG} The true number is ${truth}. Which number do they hear?`, from, truth);
  }
  r.inform(p, charName(c), body(n), { suspicion: suspicion?.(n) });
}

function tellYesNo(
  r: Run,
  p: PlayerState,
  c: CharacterId,
  truth: boolean,
  body: (yes: boolean) => string,
  suspicion?: (yes: boolean) => Record<string, number>
): void {
  r.wake(p);
  const yes = r.lies(p, c) ? !truth : truth;
  r.inform(p, charName(c), body(yes), { suspicion: suspicion?.(yes) });
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** What people learn at night. The stories computer players make up use the same words. */
export const TOLD = {
  pair: (a: string, b: string, character: string) => `${a} or ${b} is the ${character}.`,
  chef: (n: number) => (n === 1 ? 'There is 1 pair of evil players who sit side by side.' : `There are ${n} pairs of evil players who sit side by side.`),
  empath: (n: number, near: string[]) => `${n} of your living neighbors (${near.join(' and ')}) ${n === 1 ? 'is' : 'are'} evil.`,
  fortuneTeller: (yes: boolean, a: string, b: string) => `${a} and ${b}: ${yes ? 'YES, one of them is a Demon.' : 'NO, neither is a Demon.'}`,
};

function pairInfo(r: Run, p: PlayerState, c: CharacterId, team: CharacterTeam): void {
  const { s } = r;
  const others = s.players.filter((q) => q.id !== p.id && !isTraveller(q));
  const who = charName(c);
  r.wake(p);
  const lie = r.lies(p, c);
  let real: PlayerState | null = null;
  let shown: CharacterId;
  if (!lie) {
    const match = others.filter((q) => seemsTeam(r, q, team, who));
    if (!match.length) {
      r.inform(p, who, `There are no ${CHARACTERS_LABEL[team]}s in play.`);
      return;
    }
    real = r.stPlayer('real', about(p, c), `They see two players. One of them really is ${team === 'outsider' ? 'an' : 'a'} ${CHARACTERS_LABEL[team]}. Who?`, match);
    shown =
      teamOf(real.roleId) === team
        ? real.roleId
        : r.stChar('as', about(p, c), `Which character do they see for ${real.name}?`, teamCharacters(s, team));
  } else {
    shown = r.stChar('as', about(p, c), `${WRONG} Which character do they hear about?`, teamCharacters(s, team));
    real = r.stPlayer('real', about(p, c), 'They see two players, but both are wrong. Who is the first?', others.filter((q) => q.roleId !== shown));
  }
  const decoy = r.stPlayer(
    'decoy',
    about(p, c),
    'Who is the other player they see?',
    others.filter((q) => q.id !== real!.id && (!lie || q.roleId !== shown))
  );
  const pair = r.shuffle([real, decoy]);
  const weight = team === 'minion' ? 22 : -6;
  r.inform(p, who, TOLD.pair(pair[0].name, pair[1].name, charName(shown)), {
    highlightPlayerIds: pair.map((q) => q.id),
    revealCharacterIds: [shown],
    suspicion: Object.fromEntries(pair.map((q) => [q.id, weight])),
  });
}

function learnCharacter(r: Run, p: PlayerState, c: CharacterId, q: PlayerState, body: (n: string) => string) {
  r.wake(p);
  const { s } = r;
  const shown = r.lies(p, c)
    ? r.stChar(
        'false',
        about(p, c),
        `${WRONG} ${q.name} is the ${charName(q.roleId)}. What do they hear instead?`,
        scriptCharacters(s).filter((x) => x !== q.roleId),
        q.publicClaim && q.publicClaim !== q.roleId ? () => q.publicClaim! : undefined
      )
    : shownCharacter(r, q, charName(c));
  r.inform(p, charName(c), body(charName(shown)), {
    highlightPlayerIds: [q.id],
    revealCharacterIds: [shown],
    suspicion: { [q.id]: CHARACTERS[shown].alignment === 'evil' ? 60 : -30 },
  });
}

function clockDistance(s: BotcGameState): number {
  const n = s.players.length;
  let best = 0;
  for (const d of s.players.filter((q) => teamOf(q.roleId) === 'demon')) {
    for (const m of s.players.filter((q) => teamOf(q.roleId) === 'minion')) {
      const gap = Math.abs(d.seatIndex - m.seatIndex);
      const steps = Math.min(gap, n - gap);
      if (!best || steps < best) best = steps;
    }
  }
  return best;
}

/** Invents a claim that is true or false, for the Savant. */
export function inventStatement(r: Run, truth: boolean, avoid: string[] = []): Statement {
  const { s } = r;
  const village = s.players.filter((p) => !isTraveller(p));
  let st: Statement = { t: 'outsiders', n: 0 };
  for (let i = 0; i < 80; i++) {
    const [a, b] = r.shuffle(village);
    const kind = r.pick(['same', 'inplay', 'outsiders', 'team', 'character', 'impaired'] as const);
    if (kind === 'same') st = { t: 'same', a: a.id, b: b.id };
    else if (kind === 'inplay') st = { t: 'inplay', c: r.pick(goodCharacters(s)) };
    else if (kind === 'outsiders') st = { t: 'outsiders', n: Math.floor(r.rand() * 4) };
    else if (kind === 'impaired') st = { t: 'impaired', a: a.id };
    else if (kind === 'team') st = { t: 'team', a: a.id, team: r.pick(['townsfolk', 'outsider', 'minion'] as const) };
    else st = { t: 'character', a: a.id, c: r.pick(goodCharacters(s)) };
    if (evalStatement(s, st) === truth && !avoid.includes(describeStatement(s, st))) return st;
  }
  const real = s.players.filter((p) => teamOf(p.roleId) === 'outsider').length;
  return { t: 'outsiders', n: truth ? real : real + 1 };
}

/** The Twin: a player of the opposite alignment, chosen by the Storyteller. */
export function pickTwin(r: Run, p: PlayerState, note = 'Who is their twin on the other team?'): void {
  const { s } = r;
  const village = s.players.filter((q) => q.id !== p.id && !isTraveller(q));
  const pool = village.filter((q) => q.alignment !== p.alignment);
  if (!pool.length) return;
  const alive = pool.filter((q) => q.alive);
  p.v!.mem.twin = r.stPlayer(
    `twin:${p.id}`,
    `${p.name} is the Evil Twin`,
    note,
    pool,
    () => r.pick(alive.length ? alive : pool)
  ).id;
}

export function tellTwins(r: Run, p: PlayerState): void {
  const q = byId(r.s, p.v!.mem.twin);
  if (!q) return;
  r.wake(p);
  r.inform(p, 'Your twin', `${q.name} is your twin. They are the ${charName(q.perceivedRoleId)}.`, {
    highlightPlayerIds: [q.id],
    suspicion: { [q.id]: -50 },
  });
  r.inform(q, 'You have an Evil Twin', `${p.name} is the Evil Twin. One of you is good and one is evil.`, {
    highlightPlayerIds: [p.id],
    revealCharacterIds: ['evil_twin'],
    suspicion: { [p.id]: p.alignment === 'evil' ? 90 : -50 },
  });
}

export function pickGrandchild(r: Run, p: PlayerState): void {
  const { s } = r;
  const pool = s.players.filter(
    (q) => q.id !== p.id && !isTraveller(q) && q.alignment === 'good' && CHARACTERS[q.roleId].alignment === 'good'
  );
  if (!pool.length) return;
  p.v!.mem.grandchild = r.stPlayer('grandchild', about(p, 'grandmother'), 'Which good player is their grandchild?', pool).id;
}

// ── ONE CHARACTER ACTS ──

export function actCharacter(r: Run, task: ScriptTask): void {
  const { s, v } = r;
  const p = byId(s, task.p)!;
  const c = task.c!;
  const first = Boolean(task.first);
  if (acting(p) !== c) return;
  const onDeath = c === 'sage' || c === 'ravenkeeper';
  if (!onDeath && !living(p) && !keepsAbility(s, p)) return;
  if (FIRST_ONLY.includes(c) && first) p.v!.pendingFirst = false;
  const mem = p.v!.mem;
  const ok = () => works(s, p, c);
  const dusk = until(s, 'dusk');
  const dawn = until(s, 'dawn');

  // The Lunatic acts at their own place in the order, not at the Demon's.
  if (p.roleId === 'lunatic') return;
  if (teamOf(c) === 'demon') {
    demonAct(r, p, c, s.day === 1);
    return;
  }

  switch (c) {
    // ── Travellers ──
    case 'bureaucrat':
    case 'thief': {
      const a = choosePlayers(
        r, p, c,
        c === 'thief' ? 'Choose a player: tomorrow their vote counts as minus 1.' : 'Choose a player: tomorrow their vote counts as 3 votes.',
        { not: self(p) }
      );
      if (!a) return;
      touch(r, p, a.players[0]);
      if (ok()) r.addStatus(c === 'thief' ? 'negative' : 'votes3', a.players[0], p, c, dusk);
      return;
    }
    case 'apprentice': {
      const good = p.alignment === 'good';
      const pool = (good ? teamCharacters(s, 'townsfolk') : teamCharacters(s, 'minion')).filter(
        (x) => x !== 'scarlet_woman' && x !== 'baron' && !inPlay(s, x)
      );
      const gained = r.stChar(
        'apprentice', `${p.name} is the Apprentice`,
        `They are ${p.alignment}. Which ability do they get?`,
        pool.length ? pool : good ? teamCharacters(s, 'townsfolk') : teamCharacters(s, 'minion')
      );
      r.wake(p);
      p.v!.gained = gained;
      p.v!.uses = {};
      p.v!.pendingFirst = true;
      r.inform(p, 'Apprentice', `You gain the ${charName(gained)} ability: ${CHARACTERS[gained].ability}`, {
        revealCharacterIds: [gained],
      });
      if (gained === 'evil_twin') pickTwin(r, p);
      if (gained === 'grandmother') pickGrandchild(r, p);
      return;
    }
    case 'barista': {
      const pool = s.players.filter((q) => q.id !== p.id);
      const alive = pool.filter((q) => q.alive);
      const t = r.stPlayer('who', `${p.name} is the Barista`, 'Who gets a drink from them tonight?', pool, () =>
        r.pick(alive.length ? alive : pool)
      );
      const how = r.st(
        'how', `${p.name} is the Barista`, `What does the drink do to ${t.name}?`,
        [
          { id: 'sober', label: 'They are sober and healthy, and hear the truth' },
          { id: 'twice', label: 'Their ability works twice' },
        ],
        () => (impairment(s, t) || r.rand() < 0.4 ? 'sober' : 'twice')
      ) as 'sober' | 'twice';
      if (!ok()) return;
      r.addStatus(how, t, p, c, dusk);
      r.inform(
        t, 'The Barista served you',
        how === 'sober'
          ? 'Until dusk you are sober and healthy, and your information is true.'
          : 'Until dusk your ability works twice.',
        { revealCharacterIds: ['barista'] }
      );
      return;
    }
    case 'harlot': {
      const a = choosePlayers(r, p, c, 'Choose a living player. If they agree, you learn their character, but you both might die.', { not: dead });
      if (!a) return;
      const t = a.players[0];
      touch(r, p, t);
      const yes = r.ask(t, 'agree', {
        title: 'The Harlot chose you',
        text: `Show ${p.name} your character? If you do, you both might die.`,
        char: 'harlot',
        options: [{ id: 'yes', label: 'Show it' }, { id: 'no', label: 'Refuse' }],
      });
      if (yes?.option !== 'yes') {
        r.inform(p, 'Harlot', `${t.name} refused.`);
        return;
      }
      learnCharacter(r, p, c, t, (n) => `${t.name} is the ${n}.`);
      if (!ok()) return;
      const ends = teamOf(t.roleId) === 'demon' || villageCount(s) <= 3;
      if (
        r.stYesNo('both', `${p.name} is the Harlot`, `${t.name} told them who they are. Do both of them die?`, () => !ends && r.rand() < 0.35)
      ) {
        r.kill(t, { cause: 'ability', by: p });
        r.kill(p, { cause: 'ability' });
      }
      return;
    }
    case 'bone_collector': {
      if (!canUse(s, p, c)) return;
      if (!s.players.some((q) => !q.alive)) return;
      const a = choosePlayers(r, p, c, 'You may choose a dead player: they regain their ability until dusk.', {
        not: (q) => (q.alive ? 'Alive' : null),
        pass: 'Not tonight',
      });
      if (!a || a.pass) return;
      r.spend(p, c);
      const t = a.players[0];
      touch(r, p, t);
      if (!ok() || living(t) || keepsAbility(s, t)) return;
      r.addStatus('ability', t, p, c, dusk);
      t.v!.uses = {};
      t.v!.pendingFirst = true;
      t.v!.gainedDay = s.day;
      if (t.roleId === 'philosopher') t.v!.gained = null;
      return;
    }

    // ── Sects & Violets ──
    case 'philosopher': {
      if (p.v!.gained || !canUse(s, p, c)) return;
      r.wake(p);
      const a = r.ask(p, 'choose', {
        title: 'Philosopher',
        text: 'You may choose a good character and gain that ability. If they are in play, they become drunk.',
        char: c,
        pass: 'Not tonight',
        characters: charOptions(goodCharacters(s), (x) => (x === 'philosopher' ? 'Your own character' : null)),
      });
      if (!a || a.pass) return;
      const took = a.character!;
      const real = ok();
      r.spend(p, c);
      p.v!.gained = took;
      p.v!.inert = !real;
      p.v!.pendingFirst = true;
      p.v!.gainedDay = s.day;
      if (!real) r.abnormal(p);
      r.log(`${p.name} (Philosopher) gained the ${charName(took)} ability${real ? '' : ', but it did not work'}.`);
      r.inform(p, 'Philosopher', `You gained the ${charName(took)} ability: ${CHARACTERS[took].ability}`, {
        revealCharacterIds: [took],
      });
      return;
    }
    case 'clockmaker':
      tellNumber(r, p, c, clockDistance(s), Math.floor(s.players.length / 2), (n) =>
        `The Demon is ${plural(n, 'step')} from the nearest Minion.`
      );
      return;
    case 'dreamer': {
      const a = choosePlayers(r, p, c, 'Choose a player: you learn 1 good and 1 evil character, and one is right.', {
        not: any(self(p), (q) => (isTraveller(q) ? 'Traveller' : null)),
      });
      if (!a) return;
      const t = a.players[0];
      touch(r, p, t);
      const goods = goodCharacters(s).filter((x) => x !== t.roleId);
      const evils = scriptCharacters(s).filter((x) => CHARACTERS[x].alignment === 'evil' && x !== t.roleId);
      const lie = r.lies(p, c);
      const isGood = CHARACTERS[t.roleId].alignment === 'good';
      const bluff = t.publicClaim && goods.includes(t.publicClaim) ? () => t.publicClaim! : undefined;
      const good =
        isGood && !lie ? t.roleId : r.stChar('good', about(p, c), `${t.name} is the ${charName(t.roleId)}. Which good character do they see?`, goods, bluff);
      const evil =
        !isGood && !lie ? t.roleId : r.stChar('evil', about(p, c), `${t.name} is the ${charName(t.roleId)}. Which evil character do they see?`, evils);
      r.inform(p, 'Dreamer', `${t.name} is either the ${charName(good)} or the ${charName(evil)}.`, {
        highlightPlayerIds: [t.id],
        revealCharacterIds: [good, evil],
        suspicion: { [t.id]: t.publicClaim && t.publicClaim !== good ? 25 : -8 },
      });
      return;
    }
    case 'snake_charmer': {
      const a = choosePlayers(r, p, c, 'Choose an alive player. If you choose the Demon, you swap characters and alignments.', { not: dead });
      if (!a) return;
      const t = a.players[0];
      touch(r, p, t);
      if (teamOf(t.roleId) !== 'demon') {
        r.inform(p, 'Snake Charmer', `${t.name} did not swap with you.`, { suspicion: { [t.id]: -25 } });
        return;
      }
      if (!ok()) {
        r.abnormal(p);
        r.inform(p, 'Snake Charmer', `${t.name} did not swap with you.`, { suspicion: { [t.id]: -25 } });
        return;
      }
      const [pr, pa, tr, ta] = [p.roleId, p.alignment, t.roleId, t.alignment];
      r.become(p, tr, ta);
      r.become(t, pr, pa);
      r.addStatus('poisoned', t, null, 'snake_charmer', null);
      return;
    }
    case 'evil_twin':
      if (!byId(s, mem.twin)) pickTwin(r, p);
      tellTwins(r, p);
      return;
    case 'witch': {
      if (villageCount(s) <= 3) return;
      const a = choosePlayers(r, p, c, 'Choose a player: if they nominate tomorrow, they die.');
      if (!a) return;
      touch(r, p, a.players[0]);
      if (ok()) r.addStatus('cursed', a.players[0], p, c, dusk);
      return;
    }
    case 'cerenovus': {
      const a = choosePlayers(
        r, p, c,
        'Choose a player and a good character: tomorrow they must try to convince everyone they are it, or they might be executed.',
        { characters: charOptions(goodCharacters(s)) }
      );
      if (!a) return;
      const t = a.players[0];
      touch(r, p, t);
      if (!ok()) return;
      r.addStatus('mad', t, p, c, until(s, 'dawn', 1), { character: a.character });
      r.inform(
        t, 'The Cerenovus chose you',
        `Until the next morning, make everybody believe that you are the ${charName(a.character!)}. If you don’t try, you might be executed.${
          s.storytellerMode === 'auto' ? ' So say it today, with “Say who you are”.' : ''
        }`,
        { revealCharacterIds: [a.character!] }
      );
      return;
    }
    case 'pit_hag': {
      const a = choosePlayers(r, p, c, 'Choose a player and a character. If it is not in play, they become it.', {
        not: (q) => (isTraveller(q) ? 'Traveller' : null),
        characters: charOptions(scriptCharacters(s)),
      });
      if (!a) return;
      const t = a.players[0];
      const to = a.character!;
      touch(r, p, t);
      if (!ok()) {
        if (!inPlay(s, to)) r.abnormal(p);
        return;
      }
      if (inPlay(s, to)) {
        r.log(`The ${charName(to)} was already in the game, so nothing happened.`);
        return;
      }
      const wasDemon = teamOf(t.roleId) === 'demon';
      const old = s.players.filter((q) => q.id !== t.id && living(q) && teamOf(q.roleId) === 'demon');
      r.become(t, to);
      if (to === 'evil_twin') pickTwin(r, t);
      if (teamOf(to) === 'demon') {
        v.arbitrary = wasDemon ? 'no_deaths' : 'open';
        arbitraryDeaths(r, 'before', () => (!wasDemon && t.alignment === 'evil' && t.alive ? old : []));
      }
      return;
    }
    case 'flowergirl':
      tellYesNo(r, p, c, v.demonVoted, (y) => (y ? 'Yes, a Demon voted today.' : 'No, no Demon voted today.'));
      return;
    case 'town_crier':
      tellYesNo(r, p, c, v.minionNominated, (y) =>
        y ? 'Yes, a Minion nominated today.' : 'No, no Minion nominated today.'
      );
      return;
    case 'oracle': {
      const gone = s.players.filter((q) => !living(q));
      tellNumber(r, p, c, gone.filter((q) => seemsEvil(r, q, 'Oracle')).length, gone.length, (n) =>
        n === 1 ? '1 dead player is evil.' : `${n} dead players are evil.`
      );
      return;
    }
    case 'seamstress': {
      if (!canUse(s, p, c)) return;
      const a = choosePlayers(r, p, c, 'You may choose 2 players: you learn if they are the same alignment.', {
        n: 2,
        not: self(p),
        pass: 'Not tonight',
      });
      if (!a || a.pass) return;
      r.spend(p, c);
      const [x, y] = a.players;
      touch(r, p, x);
      touch(r, p, y);
      tellYesNo(
        r, p, c,
        seemsEvil(r, x, 'Seamstress') === seemsEvil(r, y, 'Seamstress'),
        (yes) => `${x.name} and ${y.name} ${yes ? 'have the same alignment' : 'have different alignments'}.`
      );
      return;
    }
    case 'juggler': {
      const j = mem.juggle;
      if (!j || j.day !== s.day - 1 || j.day !== p.v!.gainedDay) return;
      tellNumber(r, p, c, j.correct, 5, (n) => `${n} of your guesses ${n === 1 ? 'was' : 'were'} right.`);
      return;
    }
    case 'mathematician': {
      const count = v.abnormal.filter((id) => id !== p.id).length;
      tellNumber(r, p, c, count, Math.max(3, count + 1), (n) =>
        `${plural(n, 'player’s ability', 'players’ abilities')} worked abnormally since dawn.`
      );
      return;
    }
    case 'sage': {
      const killer = byId(s, mem.killer);
      if (!killer || !s.tonightDeaths.includes(p.id)) return;
      mem.killer = undefined;
      r.wake(p);
      const pool = s.players.filter((q) => q.id !== p.id && !isTraveller(q));
      const lie = r.lies(p, c) || !worksDead(s, p, c);
      const a = lie
        ? r.stPlayer('a', about(p, c), `${WRONG} They see two players, but not the Demon. Who is the first?`, pool.filter((q) => q.id !== killer.id))
        : killer;
      const b = r.stPlayer(
        'b', about(p, c), lie ? 'Who is the other player they see?' : 'They see two players. One is the Demon that killed them. Who is the other?',
        pool.filter((q) => q.id !== a.id && q.id !== killer.id),
        () => {
          const alive = pool.filter((q) => q.alive && q.id !== a.id && q.id !== killer.id);
          return r.pick(alive.length ? alive : pool.filter((q) => q.id !== a.id && q.id !== killer.id));
        }
      );
      const pair = r.shuffle([a, b]);
      r.inform(p, 'Sage', `The Demon that killed you is ${pair[0].name} or ${pair[1].name}.`, {
        highlightPlayerIds: pair.map((q) => q.id),
        suspicion: Object.fromEntries(pair.map((q) => [q.id, 45])),
      });
      return;
    }

    // ── Bad Moon Rising ──
    case 'sailor': {
      const a = choosePlayers(r, p, c, 'Choose an alive player: either you or they are drunk until dusk.', { not: dead });
      if (!a) return;
      const t = a.players[0];
      touch(r, p, t);
      if (!ok()) return;
      const who =
        t.id === p.id
          ? p
          : r.stPlayer('drunk', about(p, c), 'Which of the two is drunk until the next evening?', [p, t], () =>
              teamOf(t.roleId) === 'townsfolk' ? t : p
            );
      r.addStatus('drunk', who, p, c, dusk);
      r.log(`${who.name} got drunk (Sailor).`);
      return;
    }
    case 'courtier': {
      if (!canUse(s, p, c)) return;
      r.wake(p);
      const a = r.ask(p, 'choose', {
        title: 'Courtier',
        text: 'You may choose a character: they are drunk for 3 nights and 3 days.',
        char: c,
        pass: 'Not tonight',
        characters: charOptions(scriptCharacters(s)),
      });
      if (!a || a.pass) return;
      r.spend(p, c);
      r.log(`${p.name} (Courtier) chose the ${charName(a.character!)}.`);
      const match = s.players.filter((q) => q.roleId === a.character);
      if (!match.length) return;
      const t = r.stPlayer('which', about(p, c), 'Which one is drunk?', match);
      touch(r, p, t);
      if (ok()) r.addStatus('drunk', t, p, c, until(s, 'dusk', 2));
      else r.abnormal(p);
      return;
    }
    case 'innkeeper': {
      const a = choosePlayers(r, p, c, 'Choose 2 players: they can’t die tonight, but 1 is drunk until dusk.', { n: 2 });
      if (!a) return;
      for (const q of a.players) touch(r, p, q);
      if (!ok()) return;
      const t = r.stPlayer('drunk', about(p, c), 'Which of the two is drunk until the next evening?', a.players, () => {
        const good = a.players.filter((q) => q.alignment === 'good' && q.id !== p.id);
        return r.pick(good.length ? good : a.players);
      });
      for (const q of a.players) r.addStatus('safe', q, p, c, dawn);
      r.addStatus('drunk', t, p, c, dusk);
      r.log(`${t.name} got drunk (Innkeeper).`);
      return;
    }
    case 'gambler': {
      const a = choosePlayers(r, p, c, 'Choose a player and guess their character. If you are wrong, you die.', {
        characters: charOptions([
          ...scriptCharacters(s),
          ...s.players.filter(isTraveller).map((q) => q.roleId),
        ]),
      });
      if (!a) return;
      touch(r, p, a.players[0]);
      if (a.players[0].roleId === a.character) return;
      if (ok()) r.kill(p, { cause: 'ability' });
      else r.abnormal(p);
      return;
    }
    case 'devils_advocate': {
      const a = choosePlayers(r, p, c, 'Choose a living player: if executed tomorrow, they don’t die.', {
        not: any(dead, (q) =>
          mem.last?.id === q.id && mem.last.night === s.day - 1 ? 'Chosen last night' : null
        ),
      });
      if (!a) return;
      const t = a.players[0];
      mem.last = { night: s.day, id: t.id };
      touch(r, p, t);
      if (ok()) r.addStatus('survives', t, p, c, dusk);
      return;
    }
    case 'exorcist': {
      const a = choosePlayers(r, p, c, 'Choose a player. If they are the Demon, they learn who you are and don’t wake tonight.', {
        not: (q) => (mem.last?.id === q.id && mem.last.night === s.day - 1 ? 'Chosen last night' : null),
      });
      if (!a) return;
      const t = a.players[0];
      mem.last = { night: s.day, id: t.id };
      touch(r, p, t);
      if (teamOf(t.roleId) !== 'demon') return;
      if (!ok()) {
        r.abnormal(p);
        return;
      }
      r.addStatus('exorcised', t, p, c, dawn);
      r.abnormal(t);
      r.inform(t, 'The Exorcist chose you', `${p.name} is the Exorcist. You don’t wake tonight.`, {
        highlightPlayerIds: [p.id],
        revealCharacterIds: ['exorcist'],
        isEvilTeamInfo: true,
      });
      return;
    }
    case 'godfather': {
      if (first) {
        r.wake(p);
        const out = s.players.filter((q) => teamOf(q.roleId) === 'outsider').map((q) => q.roleId);
        const lie = out.length > 0 && r.lies(p, c);
        const shown = lie
          ? out.map((x, i) =>
              r.stChar(`out${i}`, about(p, c), `${WRONG} Which Outsider do they hear about instead of the ${charName(x)}?`, teamCharacters(s, 'outsider'))
            )
          : out;
        r.inform(p, 'Godfather', shown.length ? `Outsiders in play: ${[...new Set(shown)].map(charName).join(', ')}.` : 'There are no Outsiders in play.', {
          revealCharacterIds: shown,
          isEvilTeamInfo: true,
        });
        return;
      }
      if (!v.outsiderDied) return;
      const a = choosePlayers(r, p, c, 'An Outsider died today. Choose a player: they die.');
      if (!a) return;
      touch(r, p, a.players[0]);
      if (ok()) r.kill(a.players[0], { cause: 'ability', by: p });
      else r.abnormal(p);
      return;
    }
    case 'assassin': {
      if (!canUse(s, p, c)) return;
      const a = choosePlayers(r, p, c, 'Once per game you may choose a player to kill. Nothing can save them.', {
        pass: 'Not tonight',
      });
      if (!a || a.pass) return;
      r.spend(p, c);
      // "Even if for some reason they could not" also beats the Goon making the Assassin drunk.
      const able = ok();
      touch(r, p, a.players[0]);
      if (able) r.kill(a.players[0], { cause: 'ability', by: p, sure: true });
      else r.abnormal(p);
      return;
    }
    case 'gossip': {
      const g = mem.gossip;
      if (!g || g.day !== s.day - 1 || !g.true) return;
      if (!ok()) {
        r.abnormal(p);
        return;
      }
      const pool = s.players.filter((q) => q.alive);
      const t = r.stPlayer('gossip', 'The Gossip’s statement was true', `“${g.text}” Who dies because of it?`, pool, () => {
        const mild = pool.filter((q) => teamOf(q.roleId) !== 'demon' && !hasStatus(s, q, 'safe'));
        return r.pick(mild.length ? mild : pool);
      });
      r.kill(t, { cause: 'ability', by: p });
      return;
    }
    case 'professor': {
      if (!canUse(s, p, c)) return;
      if (!s.players.some((q) => !displayAlive(s, q) && !q.alive)) return;
      const a = choosePlayers(r, p, c, 'You may choose a dead player: if they are a Townsfolk, they are resurrected.', {
        not: (q) => (q.alive ? 'Alive' : null),
        pass: 'Not tonight',
      });
      if (!a || a.pass) return;
      r.spend(p, c);
      const t = a.players[0];
      touch(r, p, t);
      if (teamOf(t.roleId) !== 'townsfolk') return;
      if (ok()) r.revive(t);
      else r.abnormal(p);
      return;
    }
    case 'tinker': {
      if (!ok() || (villageCount(s) <= 3 && s.storytellerMode === 'auto')) return;
      if (r.stYesNo('tinker', `${p.name} is the Tinker`, 'Do they die tonight?', () => r.rand() < 0.15)) {
        r.kill(p, { cause: 'ability' });
      }
      return;
    }
    case 'grandmother': {
      if (!byId(s, mem.grandchild)) pickGrandchild(r, p);
      const child = byId(s, mem.grandchild);
      if (!child) return;
      r.wake(p);
      let who = child;
      let shown = child.roleId;
      if (r.lies(p, c)) {
        who = r.stPlayer('false', about(p, c), `${WRONG} Who do they think is their grandchild?`, s.players.filter((q) => q.id !== p.id && !isTraveller(q)));
        shown = r.stChar('falseChar', about(p, c), `Which character do they see for ${who.name}?`, goodCharacters(s).filter((x) => x !== who.roleId));
      }
      r.inform(p, 'Grandmother', `${who.name} is your grandchild. They are the ${charName(shown)}.`, {
        highlightPlayerIds: [who.id],
        revealCharacterIds: [shown],
        suspicion: { [who.id]: -60 },
      });
      return;
    }
    case 'chambermaid': {
      const a = choosePlayers(r, p, c, 'Choose 2 alive players: you learn how many woke tonight due to their ability.', {
        n: 2,
        not: any(self(p), dead),
      });
      if (!a) return;
      for (const q of a.players) touch(r, p, q);
      const [x, y] = a.players;
      tellNumber(r, p, c, a.players.filter((q) => v.woke.includes(q.id)).length, 2, (n) =>
        `${n} of ${x.name} and ${y.name} woke tonight.`
      );
      return;
    }

    // ── Trouble Brewing (when played with Travellers) ──
    case 'poisoner': {
      const a = choosePlayers(r, p, c, 'Choose a player to poison, for tonight and tomorrow. What they learn may be wrong, and what they do fails.');
      if (!a) return;
      touch(r, p, a.players[0]);
      if (ok()) r.addStatus('poisoned', a.players[0], p, c, dusk);
      return;
    }
    case 'monk': {
      const a = choosePlayers(r, p, c, 'Choose a player to protect. The Demon can’t kill them tonight.', { not: self(p) });
      if (!a) return;
      touch(r, p, a.players[0]);
      if (ok()) r.addStatus('monk', a.players[0], p, c, dawn);
      return;
    }
    case 'butler': {
      const a = choosePlayers(r, p, c, 'Choose your master. Tomorrow your vote only counts if they vote too.', { not: self(p) });
      if (a) p.butlerMasterId = a.players[0].id;
      return;
    }
    case 'washerwoman':
      pairInfo(r, p, c, 'townsfolk');
      return;
    case 'librarian':
      pairInfo(r, p, c, 'outsider');
      return;
    case 'investigator':
      pairInfo(r, p, c, 'minion');
      return;
    case 'chef': {
      const evil = s.players.map((q) => seemsEvil(r, q, 'Chef'));
      const pairs = evil.filter((e, i) => e && evil[(i + 1) % evil.length]).length;
      tellNumber(r, p, c, pairs, 3, TOLD.chef);
      return;
    }
    case 'empath': {
      const near = livingNeighbours(s, p);
      if (!near.length) return;
      const uniq = near.filter((q, i) => near.findIndex((x) => x.id === q.id) === i);
      tellNumber(
        r, p, c, uniq.filter((q) => seemsEvil(r, q, 'Empath')).length, 2,
        (n) => TOLD.empath(n, uniq.map((q) => q.name)),
        (n) => Object.fromEntries(uniq.map((q) => [q.id, n === 0 ? -18 : n === 1 ? 14 : 30]))
      );
      return;
    }
    case 'fortune_teller': {
      const a = choosePlayers(r, p, c, 'Choose 2 players. In the morning you learn if one of them is the Demon.', { n: 2 });
      if (!a) return;
      for (const q of a.players) touch(r, p, q);
      const [x, y] = a.players;
      const hit = a.players.some((q) => q.isRedHerring || seemsTeam(r, q, 'demon', 'Fortune Teller'));
      tellYesNo(
        r, p, c, hit,
        (yes) => TOLD.fortuneTeller(yes, x.name, y.name),
        (yes) => ({ [x.id]: yes ? 25 : -15, [y.id]: yes ? 25 : -15 })
      );
      return;
    }
    case 'undertaker': {
      const t = byId(s, s.executedTodayId);
      if (!t) return;
      learnCharacter(r, p, c, t, (n) => `${t.name} was the ${n}.`);
      return;
    }
    case 'ravenkeeper': {
      if (!s.tonightDeaths.includes(p.id) || mem.day === s.day) return;
      mem.day = s.day;
      const a = choosePlayers(r, p, c, 'You died tonight! Choose a player, and you learn who they really are.');
      if (!a) return;
      learnCharacter(r, p, c, a.players[0], (n) => `${a.players[0].name} is the ${n}.`);
      return;
    }
    case 'spy': {
      r.wake(p);
      if (!ok()) return;
      r.inform(
        p, 'Spy',
        s.players
          .map((q) => `${q.name}: ${charName(q.roleId)}${living(q) ? '' : ' (dead)'}${impairment(s, q) ? ` (${impairment(s, q)})` : ''}`)
          .join(' · '),
        { isGrimoireView: true, isEvilTeamInfo: true }
      );
      return;
    }
    default:
  }
}

/** Runs a Lunatic's fake Demon turn. */
export function actLunatic(r: Run, task: ScriptTask): void {
  const p = byId(r.s, task.p)!;
  if (p.roleId === 'lunatic' && living(p)) lunaticAct(r, p, r.s.day === 1);
}

/** Storyteller kills after the Pit-Hag makes a Demon. */
export function arbitraryDeaths(r: Run, when: string, auto: () => PlayerState[]): void {
  const { s } = r;
  const planned = auto().map((p) => p.id);
  for (let i = 0; i < s.players.length; i++) {
    const pool = s.players.filter((p) => living(p));
    const id = r.st(
      `pit:${when}:${i}`,
      'The Pit-Hag made a new Demon',
      'So you decide who dies tonight. Does anybody die now?',
      [
        { id: 'none', label: 'Nobody else' },
        ...pool.map((p) => ({ id: p.id, label: p.name, detail: charName(p.roleId) })),
      ],
      () => planned.find((x) => living(byId(s, x)!)) ?? 'none'
    );
    if (id === 'none') break;
    planned.splice(planned.indexOf(id), planned.includes(id) ? 1 : 0);
    r.kill(byId(s, id)!, { cause: 'ability' });
  }
}

/** The dead Barber lets the Demon swap two characters. */
export function barberSwap(r: Run): void {
  const { s, v } = r;
  if (!v.haircut) return;
  v.haircut = false;
  const demons = s.players.filter((p) => living(p) && teamOf(p.roleId) === 'demon');
  if (!demons.length) return;
  const d = r.stPlayer('demon', 'The Barber died', 'Which Demon may swap two characters?', demons);
  const a = r.ask(d, 'swap', {
    title: 'The Barber died',
    text: 'You may choose 2 players (not another Demon) to swap characters.',
    char: 'barber',
    max: 2,
    not: (q) =>
      isTraveller(q) ? 'Traveller' : q.id !== d.id && teamOf(q.roleId) === 'demon' ? 'Another Demon' : null,
    pass: 'Swap nobody',
  });
  if (!a || a.pass) {
    r.log(`${d.name} swapped nobody (Barber).`);
    return;
  }
  const [x, y] = a.players!.map((id) => byId(s, id)!);
  const [cx, cy] = [x.roleId, y.roleId];
  r.log(`${d.name} swapped ${x.name} and ${y.name} (Barber).`);
  r.become(x, cy);
  r.become(y, cx);
  for (const p of [x, y]) if (p.roleId === 'evil_twin') pickTwin(r, p);
}

export function moonchildKills(r: Run): void {
  const { s } = r;
  for (const p of s.players) {
    const moon = p.v!.mem.moon;
    if (!moon || moon.night !== s.day) continue;
    p.v!.mem.moon = undefined;
    const t = byId(s, moon.id);
    if (!t || !moon.good) continue;
    if (worksDead(s, p, 'moonchild')) r.kill(t, { cause: 'ability', by: p });
    else r.abnormal(p);
  }
}

export function minionInfo(r: Run): void {
  const { s } = r;
  if (s.players.filter((p) => !isTraveller(p)).length < 7) return;
  const demon = s.players.find((p) => teamOf(p.roleId) === 'demon');
  const minions = s.players.filter((p) => teamOf(p.roleId) === 'minion');
  if (!demon) return;
  for (const m of minions) {
    const mates = minions.filter((x) => x.id !== m.id);
    m.v!.known = [demon.id, ...mates.map((x) => x.id)];
    r.inform(
      m, 'Minion info',
      `${demon.name} is the Demon.${mates.length ? ` Your fellow Minion${mates.length > 1 ? 's are' : ' is'} ${mates.map((x) => x.name).join(', ')}.` : ''}`,
      { highlightPlayerIds: [demon.id, ...mates.map((x) => x.id)], isEvilTeamInfo: true }
    );
  }
}

export function demonInfo(r: Run): void {
  const { s } = r;
  const village = s.players.filter((p) => !isTraveller(p));
  const full = village.length >= 7;
  const demon = s.players.find((p) => teamOf(p.roleId) === 'demon');
  const minions = s.players.filter((p) => teamOf(p.roleId) === 'minion');
  const loon = s.players.find((p) => p.roleId === 'lunatic');
  const names = (ids: CharacterId[]) => ids.map(charName).join(', ');
  if (demon && full) {
    demon.v!.known = minions.map((m) => m.id);
    r.inform(demon, 'Demon info', `Your Minion${minions.length > 1 ? 's are' : ' is'} ${minions.map((m) => m.name).join(', ')}.`, {
      detail: `Not in play: ${names(s.demonBluffs)}.`,
      highlightPlayerIds: minions.map((m) => m.id),
      revealCharacterIds: [...s.demonBluffs],
      isEvilTeamInfo: true,
    });
  }
  if (loon && demon) {
    r.inform(demon, 'Lunatic', `${loon.name} is the Lunatic and thinks they are the Demon.`, {
      highlightPlayerIds: [loon.id],
      revealCharacterIds: ['lunatic'],
      isEvilTeamInfo: true,
    });
  }
  if (loon && full) {
    const fake: PlayerState[] = [];
    for (let i = 0; i < minions.length; i++) {
      fake.push(
        r.stPlayer(`loonMinion${i}`, `${loon.name} is the Lunatic`, `They think they are the Demon. Who do they think is ${minions.length > 1 ? `Minion ${i + 1} of ${minions.length}` : 'their Minion'}?`, village.filter((p) => p.id !== loon.id && !fake.includes(p)))
      );
    }
    const bluffs: CharacterId[] = [];
    for (let i = 0; i < 3; i++) {
      bluffs.push(
        r.stChar(`loonBluff${i}`, `${loon.name} is the Lunatic`, `They think they are the Demon. Which character do they hear is safe to claim? (${i + 1} of 3)`, goodCharacters(s).filter((x) => !bluffs.includes(x)))
      );
    }
    r.inform(loon, 'Demon info', `Your Minion${fake.length > 1 ? 's are' : ' is'} ${fake.map((m) => m.name).join(', ')}.`, {
      detail: `Not in play: ${names(bluffs)}.`,
      highlightPlayerIds: fake.map((m) => m.id),
      revealCharacterIds: bluffs,
      isEvilTeamInfo: true,
    });
  }
}
