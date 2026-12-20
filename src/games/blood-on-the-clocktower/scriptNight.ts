import { CHARACTERS } from './data';
import {
  acting,
  byId,
  canUse,
  charName,
  describeStatement,
  displayAlive,
  evalStatement,
  goodCharacters,
  hasStatus,
  impairment,
  inPlay,
  isTraveller,
  keepsAbility,
  living,
  livingNeighbours,
  nearestTownsfolk,
  scriptCharacters,
  teamCharacters,
  teamOf,
  villageCount,
  works,
  worksDead,
  type Run,
} from './scriptCore';
import type {
  BotcGameState,
  CharacterId,
  CharacterTeam,
  PlayerState,
  PromptOption,
  ScriptTask,
  Statement,
} from './types';

type Step = { order: number; c: string };

/** Things that happen at a fixed point of the night but are not one character waking up. */
const SPECIAL_FIRST: Step[] = [
  { order: 5, c: '@minions' },
  { order: 8, c: '@lunatic' },
  { order: 8.5, c: '@demon' },
  { order: 90, c: '@end' },
];
const SPECIAL_OTHER: Step[] = [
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

/** Queues the next acting characters, or ends the night. */
export function nextNightStep(r: Run): void {
  const { s, v } = r;
  const steps = s.day === 1 ? FIRST : OTHER;
  while (v.step < steps.length) {
    const c = steps[v.step++].c;
    const queue: ScriptTask[] = [];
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
  r.log(`${p.name} chose the Goon (${q.name}) and is drunk.`);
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
  if (a.pass) r.log(`${p.name} (${charName(c)}) chose nobody.`);
  else {
    r.log(
      `${p.name} (${charName(c)}) chose ${players.map((q) => q.name).join(', ')}${
        a.character ? ` as ${charName(a.character)}` : ''
      }.`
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
          ? 'Choose a player: they die. If you choose yourself, a Minion becomes the Imp.'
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
    r.log(`${p.name} (${charName(c)}) has no ability, so ${t.name} is unharmed.`);
    return false;
  }
  if (!living(t)) return false;
  if (v.arbitrary !== 'none') {
    const stop = r.stYesNo(
      `spare:${t.id}`,
      `${p.name} attacks ${t.name}`,
      'The Pit-Hag made a Demon, so deaths tonight are up to you. Spare this player?',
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
      'Another player may die instead.',
      [
        { id: t.id, label: `${t.name} dies`, detail: 'Mayor' },
        ...others.map((q) => ({ id: q.id, label: q.name, detail: charName(q.roleId) })),
      ],
      () => (others.length && r.rand() < 0.65 ? r.pick(others).id : t.id)
    );
    victim = byId(s, to)!;
    if (victim.id !== t.id) r.log(`${victim.name} is attacked instead of the Mayor.`);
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
        'Shabaloth',
        'Is a player chosen last night brought back to life?',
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
            r.stPlayer('starpass', 'The Imp died', 'Choose which Minion becomes the Imp.', minions),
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
          'Choose which Townsfolk neighbour is poisoned.',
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
    targets.length ? targets.map((t) => t.name).join(', ') : 'nobody'
  }.`;
  for (const d of first ? [] : s.players) {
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
      `${q.name} (${charName(q.roleId)})`,
      `Does this player register as evil to the ${who}?`,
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
      `${q.name} (${charName(q.roleId)})`,
      `Does this player register as a ${CHARACTERS_LABEL[team]} to the ${who}?`,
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
    return r.stChar(`shown:${q.id}`, `${q.name} (${charName(q.roleId)})`, `Which character does the ${who} learn?`, pool, () =>
      r.rand() < 0.6 ? q.roleId : r.pick(pool)
    );
  }
  return q.roleId;
}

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
    n = r.stNumber('number', charName(c), `The true number is ${truth}. Choose a false one.`, from, truth);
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
    real = r.stPlayer('real', who, `Choose the ${CHARACTERS_LABEL[team]} to show.`, match);
    shown =
      teamOf(real.roleId) === team
        ? real.roleId
        : r.stChar('as', who, `${real.name} registers as which character?`, teamCharacters(s, team));
  } else {
    shown = r.stChar('as', who, 'Choose the false character to show.', teamCharacters(s, team));
    real = r.stPlayer('real', who, 'Choose the first player to point at.', others.filter((q) => q.roleId !== shown));
  }
  const decoy = r.stPlayer(
    'decoy',
    who,
    'Choose the other player to point at.',
    others.filter((q) => q.id !== real!.id && (!lie || q.roleId !== shown))
  );
  const pair = r.shuffle([real, decoy]);
  const weight = team === 'minion' ? 22 : -6;
  r.inform(p, who, `${pair[0].name} or ${pair[1].name} is the ${charName(shown)}.`, {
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
        charName(c),
        `${q.name} is the ${charName(q.roleId)}. Choose the false character to show.`,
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
export function pickTwin(r: Run, p: PlayerState, note = 'Choose the player who is the other twin.'): void {
  const { s } = r;
  const village = s.players.filter((q) => q.id !== p.id && !isTraveller(q));
  const pool = village.filter((q) => q.alignment !== p.alignment);
  if (!pool.length) return;
  const alive = pool.filter((q) => q.alive);
  p.v!.mem.twin = r.stPlayer(
    `twin:${p.id}`,
    'Evil Twin',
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
  p.v!.mem.grandchild = r.stPlayer('grandchild', 'Grandmother', 'Choose her grandchild.', pool).id;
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
        c === 'thief' ? 'Choose a player: their vote counts negatively tomorrow.' : 'Choose a player: their vote counts as 3 votes tomorrow.',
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
        `This player is ${p.alignment}. Choose the ability they gain.`,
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
      const t = r.stPlayer('who', 'Barista', 'Choose the player the Barista affects tonight.', pool, () =>
        r.pick(alive.length ? alive : pool)
      );
      const how = r.st(
        'how', 'Barista', `What happens to ${t.name}?`,
        [
          { id: 'sober', label: 'Sober, healthy and gets true info' },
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
        r.stYesNo('both', 'Harlot', `Do ${p.name} and ${t.name} both die?`, () => !ends && r.rand() < 0.35)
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
      r.log(`${p.name} (Philosopher) gained the ${charName(took)} ability${real ? '' : ', but it does not work'}.`);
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
        isGood && !lie ? t.roleId : r.stChar('good', 'Dreamer', `${t.name} is the ${charName(t.roleId)}. Choose the good character to show.`, goods, bluff);
      const evil =
        !isGood && !lie ? t.roleId : r.stChar('evil', 'Dreamer', `${t.name} is the ${charName(t.roleId)}. Choose the evil character to show.`, evils);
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
        `You are mad that you are the ${charName(a.character!)}. Until the next dawn, convince everyone that you are, or you might be executed.${
          s.storytellerMode === 'auto' ? ' The app only hears claims posted to the town feed, so post this claim today.' : ''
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
        r.log(`The ${charName(to)} is already in play, so nothing happens.`);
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
        ? r.stPlayer('a', 'Sage', 'Choose the first player to point at. The Demon must not be one of them.', pool.filter((q) => q.id !== killer.id))
        : killer;
      const b = r.stPlayer(
        'b', 'Sage', 'Choose the other player to point at.',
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
          : r.stPlayer('drunk', 'Sailor', 'Choose who is drunk until dusk.', [p, t], () =>
              teamOf(t.roleId) === 'townsfolk' ? t : p
            );
      r.addStatus('drunk', who, p, c, dusk);
      r.log(`${who.name} is drunk (Sailor).`);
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
      const t = r.stPlayer('which', 'Courtier', 'Choose which one is drunk.', match);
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
      const t = r.stPlayer('drunk', 'Innkeeper', 'Choose which of them is drunk until dusk.', a.players, () => {
        const good = a.players.filter((q) => q.alignment === 'good' && q.id !== p.id);
        return r.pick(good.length ? good : a.players);
      });
      for (const q of a.players) r.addStatus('safe', q, p, c, dawn);
      r.addStatus('drunk', t, p, c, dusk);
      r.log(`${t.name} is drunk (Innkeeper).`);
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
              r.stChar(`out${i}`, 'Godfather', `Choose a false Outsider to show instead of the ${charName(x)}.`, teamCharacters(s, 'outsider'))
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
      const a = choosePlayers(r, p, c, 'You may choose a player: they die, even if for some reason they could not.', {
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
      const t = r.stPlayer('gossip', 'The Gossip’s statement was true', `“${g.text}” Choose a player to die.`, pool, () => {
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
      if (r.stYesNo('tinker', `${p.name} is the Tinker`, 'Does the Tinker die tonight?', () => r.rand() < 0.15)) {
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
        who = r.stPlayer('false', 'Grandmother', 'Choose the player to show as her grandchild.', s.players.filter((q) => q.id !== p.id && !isTraveller(q)));
        shown = r.stChar('falseChar', 'Grandmother', `Choose the false character to show for ${who.name}.`, goodCharacters(s).filter((x) => x !== who.roleId));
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
      const a = choosePlayers(r, p, c, 'Choose a player: they are poisoned tonight and tomorrow day.');
      if (!a) return;
      touch(r, p, a.players[0]);
      if (ok()) r.addStatus('poisoned', a.players[0], p, c, dusk);
      return;
    }
    case 'monk': {
      const a = choosePlayers(r, p, c, 'Choose a player: they are safe from the Demon tonight.', { not: self(p) });
      if (!a) return;
      touch(r, p, a.players[0]);
      if (ok()) r.addStatus('monk', a.players[0], p, c, dawn);
      return;
    }
    case 'butler': {
      const a = choosePlayers(r, p, c, 'Choose a player: tomorrow you may only vote if they are voting too.', { not: self(p) });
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
      tellNumber(r, p, c, pairs, 3, (n) => `There ${n === 1 ? 'is 1 pair' : `are ${n} pairs`} of evil neighbours.`);
      return;
    }
    case 'empath': {
      const near = livingNeighbours(s, p);
      if (!near.length) return;
      const uniq = near.filter((q, i) => near.findIndex((x) => x.id === q.id) === i);
      tellNumber(
        r, p, c, uniq.filter((q) => seemsEvil(r, q, 'Empath')).length, 2,
        (n) => `${n} of your alive neighbours (${uniq.map((q) => q.name).join(' and ')}) ${n === 1 ? 'is' : 'are'} evil.`,
        (n) => Object.fromEntries(uniq.map((q) => [q.id, n === 0 ? -18 : n === 1 ? 14 : 30]))
      );
      return;
    }
    case 'fortune_teller': {
      const a = choosePlayers(r, p, c, 'Choose 2 players: you learn if either is a Demon.', { n: 2 });
      if (!a) return;
      for (const q of a.players) touch(r, p, q);
      const [x, y] = a.players;
      const hit = a.players.some((q) => q.isRedHerring || seemsTeam(r, q, 'demon', 'Fortune Teller'));
      tellYesNo(
        r, p, c, hit,
        (yes) => `${x.name} and ${y.name}: ${yes ? 'YES, one of them is a Demon.' : 'NO, neither is a Demon.'}`,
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
      const a = choosePlayers(r, p, c, 'You died tonight. Choose a player: you learn their character.');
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
      'The Pit-Hag made a Demon',
      'Deaths tonight are up to you. Kill a player?',
      [
        { id: 'none', label: 'No more deaths now' },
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
  const d = r.stPlayer('demon', 'The Barber died', 'Choose which Demon may swap two characters.', demons);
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
  const { s, v } = r;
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
    r.inform(demon, 'Lunatic', `${loon.name} is the Lunatic and thinks they are the Demon.${v.lunaticNote ? ` ${v.lunaticNote}` : ''}`, {
      highlightPlayerIds: [loon.id],
      revealCharacterIds: ['lunatic'],
      isEvilTeamInfo: true,
    });
  }
  if (loon && full) {
    const fake: PlayerState[] = [];
    for (let i = 0; i < minions.length; i++) {
      fake.push(
        r.stPlayer(`loonMinion${i}`, 'Lunatic', `Choose player ${i + 1} of ${minions.length} to show the Lunatic as a Minion.`, village.filter((p) => p.id !== loon.id && !fake.includes(p)))
      );
    }
    const bluffs: CharacterId[] = [];
    for (let i = 0; i < 3; i++) {
      bluffs.push(
        r.stChar(`loonBluff${i}`, 'Lunatic', `Choose good character ${i + 1} of 3 to show the Lunatic.`, goodCharacters(s).filter((x) => !bluffs.includes(x)))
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
