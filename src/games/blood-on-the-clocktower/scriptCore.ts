import { nextStateRandom } from '../../hub/random';
import { CHARACTERS, SCRIPTS } from './data';
import type {
  Alignment,
  BotcGameState,
  CharacterId,
  CharacterTeam,
  NightMessage,
  PlayerState,
  PromptAnswer,
  PromptOption,
  ScriptPlayerState,
  ScriptPrompt,
  ScriptState,
  Statement,
  Status,
  StatusType,
  StoryBeat,
  TownAfter,
} from './types';

/**
 * Core of the script engine: who has an ability, who is drunk or poisoned, and what happens when
 * somebody dies. Every step runs on a copy of the state. When it needs a decision it throws
 * `NeedInput`; the copy is dropped, the prompt is stored, and the step runs again from the start
 * once the answer is in. The random state is part of the copy, so a rerun makes the same rolls.
 */
export class NeedInput extends Error {
  constructor(readonly prompt: Omit<ScriptPrompt, 'id'>) {
    super('input needed');
  }
}

export class GameOver extends Error {}

function copy<T>(x: T): T {
  if (Array.isArray(x)) return x.map(copy) as T;
  if (x && typeof x === 'object') {
    const out: Record<string, unknown> = {};
    for (const k in x) out[k] = k === 'nightInbox' ? [...(x[k] as unknown[])] : copy(x[k]);
    return out as T;
  }
  return x;
}

/** Copies the state. Log entries, speeches, messages and story events never change, so they are shared. */
export function copyState(s: BotcGameState): BotcGameState {
  return {
    ...copy({ ...s, log: [], speeches: [], story: [] }),
    log: [...s.log],
    speeches: [...s.speeches],
    story: [...(s.story ?? [])],
  };
}

// ── QUERIES ──

export const charName = (id: CharacterId): string => CHARACTERS[id].name;
export const teamOf = (id: CharacterId): CharacterTeam => CHARACTERS[id].team;
export const isTraveller = (p: PlayerState): boolean => teamOf(p.roleId) === 'traveller';
export const vOf = (p: PlayerState): ScriptPlayerState => p.v!;
/** Truly alive, which a Zombuul that fell once still is. */
export const living = (p: PlayerState): boolean => p.alive || Boolean(p.v?.secretAlive);
export const isNightPhase = (s: BotcGameState): boolean => s.phase.startsWith('night');

export function byId(s: BotcGameState, id: string | null | undefined): PlayerState | undefined {
  return id ? s.players.find((p) => p.id === id) : undefined;
}

/** The character whose ability this player has. */
export function effective(p: PlayerState): CharacterId {
  return p.v?.gained ?? (p.roleId === 'drunk' ? p.perceivedRoleId : p.roleId);
}

/** The character this player believes they are acting as. */
export function acting(p: PlayerState): CharacterId {
  return p.roleId === 'lunatic' ? p.perceivedRoleId : effective(p);
}

/** Alignment the player believes they have. */
export function shownAlignment(p: PlayerState): Alignment {
  return p.roleId === 'lunatic' ? 'evil' : p.alignment;
}

function statusActive(s: BotcGameState, st: Status, vis: Set<string>): boolean {
  if (!st.tied) return true;
  const src = byId(s, st.sourceId);
  return Boolean(src && st.sourceChar && works(s, src, st.sourceChar, vis));
}

export function hasStatus(
  s: BotcGameState,
  p: PlayerState,
  type: StatusType,
  vis: Set<string> = new Set()
): Status | undefined {
  return s.v2!.statuses.find(
    (st) => st.type === type && st.playerId === p.id && statusActive(s, st, vis)
  );
}

/** Dead players who keep their ability (Vigormortis, Bone Collector). */
export const keepsAbility = (s: BotcGameState, p: PlayerState, vis?: Set<string>): boolean =>
  Boolean(hasStatus(s, p, 'ability', vis));

export function isSober(s: BotcGameState, p: PlayerState, vis?: Set<string>): boolean {
  return p.roleId === 'beggar' || Boolean(hasStatus(s, p, 'sober', vis));
}

/** Characters who can’t be killed so easily, as long as their ability works. */
const PROTECTED = ['soldier', 'sailor', 'fool'] as const;

/** Nearest Townsfolk in one direction, alive or dead, skipping everyone else. */
export function nearestTownsfolk(
  s: BotcGameState,
  p: PlayerState,
  side: 1 | -1
): PlayerState | undefined {
  const n = s.players.length;
  for (let i = 1; i < n; i++) {
    const q = s.players[(p.seatIndex + side * i + n * i) % n];
    if (teamOf(q.roleId) === 'townsfolk') return q;
  }
  return undefined;
}

/** Who is drunk because a Philosopher took their ability. */
function philosopherVictim(s: BotcGameState, q: PlayerState): PlayerState | undefined {
  const same = s.players.filter((p) => p.id !== q.id && p.roleId === q.v!.gained);
  return same.find((p) => p.alive) ?? same[0];
}

export function impairment(
  s: BotcGameState,
  p: PlayerState,
  vis: Set<string> = new Set()
): 'drunk' | 'poisoned' | null {
  if (vis.has(p.id)) return null;
  vis.add(p.id);
  try {
    if (isSober(s, p, vis)) return null;
    if (p.roleId === 'drunk') return 'drunk';
    for (const st of s.v2!.statuses) {
      if (st.playerId !== p.id || (st.type !== 'drunk' && st.type !== 'poisoned')) continue;
      if (statusActive(s, st, vis)) return st.type;
    }
    for (const q of s.players) {
      if (q.id === p.id) continue;
      if (
        q.roleId === 'philosopher' &&
        q.v!.gained &&
        philosopherVictim(s, q)?.id === p.id &&
        works(s, q, q.v!.gained, vis)
      ) {
        return 'drunk';
      }
      if (teamOf(p.roleId) !== 'townsfolk') continue;
      if (
        effective(q) === 'no_dashii' &&
        (nearestTownsfolk(s, q, 1)?.id === p.id || nearestTownsfolk(s, q, -1)?.id === p.id) &&
        works(s, q, 'no_dashii', vis)
      ) {
        return 'poisoned';
      }
      const vigor = s.v2!.statuses.find((st) => st.type === 'vigor' && st.playerId === q.id);
      if (
        vigor &&
        nearestTownsfolk(s, q, vigor.side!)?.id === p.id &&
        statusActive(s, vigor, vis)
      ) {
        return 'poisoned';
      }
    }
    return null;
  } finally {
    vis.delete(p.id);
  }
}

/**
 * True while the player has this character's ability: right character, alive (or allowed to keep
 * it), not drunk and not poisoned. `evenDead` is for abilities that act on or after death.
 */
export function works(
  s: BotcGameState,
  p: PlayerState,
  char: CharacterId,
  vis?: Set<string>,
  evenDead = false
): boolean {
  if (effective(p) !== char || p.v!.inert) return false;
  if (!evenDead && !living(p) && !keepsAbility(s, p, vis)) return false;
  return impairment(s, p, vis) === null;
}

export const worksDead = (s: BotcGameState, p: PlayerState, char: CharacterId): boolean =>
  works(s, p, char, undefined, true);

export const holder = (s: BotcGameState, char: CharacterId): PlayerState | undefined =>
  s.players.find((p) => works(s, p, char));

/** Players who count for "only N players live": living, not Travellers. */
export const villageCount = (s: BotcGameState): number =>
  s.players.filter((p) => living(p) && !isTraveller(p)).length;

export function livingNeighbours(s: BotcGameState, p: PlayerState): PlayerState[] {
  const n = s.players.length;
  const out: PlayerState[] = [];
  for (const side of [1, -1]) {
    for (let i = 1; i < n; i++) {
      const q = s.players[(p.seatIndex + side * i + n * i) % n];
      if (q.alive) {
        out.push(q);
        break;
      }
    }
  }
  return out;
}

/** The town takes this player for a ghost, but a Zombuul that fell once lives on. Only they may know. */
export const looksDead = (s: BotcGameState, p: PlayerState): boolean => !displayAlive(s, p) && Boolean(p.v?.secretAlive);

/** What the town believes: deaths in the night stay hidden until dawn. */
export function displayAlive(s: BotcGameState, p: PlayerState): boolean {
  if (s.phase === 'game_over') return p.alive;
  if (s.v2) return s.v2.shown?.[p.id] ?? p.alive;
  // Games saved by the old engine: tonight's deaths stay hidden until dawn there too.
  return p.alive || (isNightPhase(s) && s.tonightDeaths.includes(p.id));
}

/** Everything about the town that all its people can see. */
export function townNow(s: BotcGameState): TownAfter {
  const dead = s.players.filter((p) => !displayAlive(s, p));
  return {
    day: s.day,
    night: isNightPhase(s),
    dead: dead.map((p) => p.id),
    ghosts: dead.filter((p) => p.hasGhostVote).map((p) => p.id),
    block: s.onTheBlock && { ...s.onTheBlock },
  };
}

export function scriptCharacters(s: BotcGameState): CharacterId[] {
  return SCRIPTS[s.scriptId].characters.map((c) => c.id);
}

export function goodCharacters(s: BotcGameState): CharacterId[] {
  return SCRIPTS[s.scriptId].characters.filter((c) => c.alignment === 'good').map((c) => c.id);
}

export function teamCharacters(s: BotcGameState, team: CharacterTeam): CharacterId[] {
  return SCRIPTS[s.scriptId].characters.filter((c) => c.team === team).map((c) => c.id);
}

export const inPlay = (s: BotcGameState, c: CharacterId): boolean =>
  s.players.some((p) => p.roleId === c);

export function useLimit(s: BotcGameState, p: PlayerState): number {
  return hasStatus(s, p, 'twice') ? 2 : 1;
}

export const canUse = (s: BotcGameState, p: PlayerState, char: CharacterId): boolean =>
  (p.v!.uses[char] ?? 0) < useLimit(s, p);

export function evalStatement(s: BotcGameState, st: Statement): boolean | null {
  switch (st.t) {
    case 'alignment':
      return byId(s, st.a)?.alignment === st.align;
    case 'character':
      return byId(s, st.a)?.roleId === st.c;
    case 'team': {
      const p = byId(s, st.a);
      return Boolean(p && teamOf(p.roleId) === st.team);
    }
    case 'same':
      return byId(s, st.a)?.alignment === byId(s, st.b)?.alignment;
    case 'inplay':
      return inPlay(s, st.c);
    case 'outsiders':
      return s.players.filter((p) => teamOf(p.roleId) === 'outsider').length === st.n;
    case 'impaired': {
      const p = byId(s, st.a);
      return Boolean(p && impairment(s, p));
    }
    default:
      return null;
  }
}

export function describeStatement(s: BotcGameState, st: Statement): string {
  const n = (id: string) => byId(s, id)?.name ?? 'Nobody';
  switch (st.t) {
    case 'alignment':
      return `${n(st.a)} is ${st.align}`;
    case 'character':
      return `${n(st.a)} is the ${charName(st.c)}`;
    case 'team':
      return `${n(st.a)} is ${/^[ou]/.test(st.team) ? 'an' : 'a'} ${CHARACTERS_TEAM[st.team]}`;
    case 'same':
      return `${n(st.a)} and ${n(st.b)} have the same alignment`;
    case 'inplay':
      return `The ${charName(st.c)} is in play`;
    case 'outsiders':
      return st.n === 1 ? 'Exactly 1 Outsider is in play' : `Exactly ${st.n} Outsiders are in play`;
    case 'impaired':
      return `${n(st.a)} is drunk or poisoned`;
    default:
      return st.text.trim();
  }
}

const CHARACTERS_TEAM: Record<CharacterTeam, string> = {
  townsfolk: 'Townsfolk',
  outsider: 'Outsider',
  minion: 'Minion',
  demon: 'Demon',
  traveller: 'Traveller',
};

export function validAnswer(prompt: Omit<ScriptPrompt, 'id'>, a: PromptAnswer | undefined): boolean {
  if (!a) return false;
  if (a.pass) return Boolean(prompt.pass);
  const ok = (list: PromptOption[], id: string | undefined) =>
    list.some((o) => o.id === id && !o.reason);
  if (prompt.players) {
    const ids = a.players ?? [];
    const { min, max, list } = prompt.players;
    if (ids.length < min || ids.length > max || new Set(ids).size !== ids.length) return false;
    if (!ids.every((id) => ok(list, id))) return false;
  }
  if (prompt.characters && !ok(prompt.characters.list, a.character)) return false;
  if (prompt.options && !ok(prompt.options, a.option)) return false;
  if (prompt.texts) {
    const texts = a.texts ?? [];
    if (texts.length !== prompt.texts.length || texts.some((t) => !t.trim())) return false;
  }
  return true;
}

const VERBS: Record<string, string> = { is: 'are', was: 'were', has: 'have', does: 'do', dies: 'die', survives: 'survive', Is: 'Are', Dies: 'Die' };

/** Keeps sentences correct for the solo player, whose name is "You" unless they change it. */
export function plain(text: string): string {
  return text
    .replace(/\bYou (is|was|has|does|dies|survives|Is|Dies)\b/g, (_, verb: string) => `You ${VERBS[verb]}`)
    .replace(/([a-z,] )You\b/g, '$1you');
}

// ── RUN CONTEXT ──

export interface PlayerSpec {
  title: string;
  text: string;
  note?: string;
  char?: CharacterId;
  public?: boolean;
  pass?: string;
  min?: number;
  max?: number;
  ordered?: boolean;
  /** Reason a player may not be chosen, or null */
  not?: (q: PlayerState) => string | null;
  characters?: PromptOption[];
  options?: PromptOption[];
}

export class Run {
  constructor(
    readonly s: BotcGameState,
    private readonly answers: Record<string, PromptAnswer>
  ) {}

  get v(): ScriptState {
    return this.s.v2!;
  }

  rand(): number {
    const h = { seed: 1, rng: this.s.rngState >>> 0 };
    const x = nextStateRandom(h);
    this.s.rngState = h.rng;
    return x;
  }

  pick<T>(items: readonly T[]): T {
    return items[Math.floor(this.rand() * items.length)];
  }

  shuffle<T>(items: readonly T[]): T[] {
    const a = [...items];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(this.rand() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  id(prefix: string): string {
    this.s.nextId += 1;
    return `${prefix}_${this.s.nextId}`;
  }

  log(text: string, isPublic = false): void {
    this.s.nextId += 1;
    this.s.log.push({
      id: this.s.nextId,
      day: this.s.day,
      phase: this.s.phase,
      text: plain(text),
      public: isPublic,
    });
  }

  /** Adds something the whole town sees. The screens find their own words for it. */
  tell(beat: StoryBeat): void {
    this.s.nextId += 1;
    this.s.story!.push({ ...beat, id: this.s.nextId, day: this.s.day, after: townNow(this.s) });
  }

  inform(p: PlayerState, title: string, body: string, extra: Partial<NightMessage> = {}): void {
    p.nightInbox.push({ id: this.id('msg'), night: this.s.day, title, body: plain(body), ...extra });
    this.log(`${p.name} was told: ${title}. ${body}${extra.detail ? ` ${extra.detail}` : ''}`);
  }

  private need(prompt: Omit<ScriptPrompt, 'id'>): PromptAnswer {
    const a = this.answers[prompt.key];
    if (validAnswer(prompt, a)) return a;
    throw new NeedInput(prompt);
  }

  /** Asks a player. Returns null when there is nothing legal to choose. */
  ask(p: PlayerState, key: string, spec: PlayerSpec): PromptAnswer | null {
    const prompt: Omit<ScriptPrompt, 'id'> = {
      key,
      to: p.id,
      title: spec.title,
      text: spec.text,
      note: spec.note,
      char: spec.char,
      public: spec.public,
      pass: spec.pass,
      options: spec.options,
    };
    if (spec.max) {
      const list = this.s.players.map((q) => {
        const reason = spec.not?.(q);
        return { id: q.id, label: q.name, ...(reason ? { reason } : {}) };
      });
      const min = spec.min ?? spec.max;
      if (list.filter((o) => !o.reason).length < min) return null;
      prompt.players = { min, max: spec.max, list, ordered: spec.ordered };
    }
    if (spec.characters) prompt.characters = { list: spec.characters };
    return this.need(prompt);
  }

  /**
   * A Storyteller decision. Only one option means there is nothing to decide. The automatic
   * Storyteller takes `pick`, the human one is asked and sees it as the suggestion.
   */
  st(
    key: string,
    title: string,
    text: string,
    options: PromptOption[],
    pick: () => string
  ): string {
    const open = options.filter((o) => !o.reason);
    if (open.length === 1) return open[0].id;
    const suggestion = pick();
    if (this.s.storytellerMode === 'auto') return suggestion;
    return this.need({ key, to: 'st', title, text, options, suggestion: { option: suggestion } })
      .option!;
  }

  stYesNo(key: string, title: string, text: string, pick: () => boolean): boolean {
    return (
      this.st(
        key,
        title,
        text,
        [
          { id: 'yes', label: 'Yes' },
          { id: 'no', label: 'No' },
        ],
        () => (pick() ? 'yes' : 'no')
      ) === 'yes'
    );
  }

  stPlayer(
    key: string,
    title: string,
    text: string,
    from: PlayerState[],
    pick?: () => PlayerState
  ): PlayerState {
    const id = this.st(
      key,
      title,
      text,
      from.map((p) => ({ id: p.id, label: p.name, detail: charName(p.roleId) })),
      () => (pick ? pick() : this.pick(from)).id
    );
    return byId(this.s, id)!;
  }

  stChar(
    key: string,
    title: string,
    text: string,
    from: CharacterId[],
    pick?: () => CharacterId
  ): CharacterId {
    return this.st(
      key,
      title,
      text,
      from.map((c) => ({ id: c, label: charName(c) })),
      () => (pick ? pick() : this.pick(from))
    ) as CharacterId;
  }

  stNumber(key: string, title: string, text: string, from: number[], near: number): number {
    return Number(
      this.st(
        key,
        title,
        text,
        from.map((n) => ({ id: String(n), label: String(n) })),
        () => {
          const close = from.filter((n) => Math.abs(n - near) <= 1);
          return String(this.pick(close.length ? close : from));
        }
      )
    );
  }

  /** Two lines of text from the Storyteller, pre-filled by the app. */
  stTexts(key: string, title: string, text: string, rows: { label: string; suggestion: string }[]) {
    const suggestion = rows.map((x) => x.suggestion);
    if (this.s.storytellerMode === 'auto') return suggestion;
    return this.need({
      key,
      to: 'st',
      title,
      text,
      texts: rows,
      suggestion: { texts: suggestion },
    }).texts!.map((t) => t.trim().slice(0, 200));
  }

  // ── EFFECTS ──

  addStatus(
    type: StatusType,
    target: PlayerState,
    source: PlayerState | null,
    sourceChar: CharacterId | null,
    until: Status['until'],
    extra: Partial<Status> = {}
  ): void {
    this.v.statuses.push({
      id: this.id('s'),
      type,
      playerId: target.id,
      sourceId: source?.id ?? null,
      sourceChar,
      until,
      tied: Boolean(source),
      ...extra,
    });
  }

  dropStatuses(test: (st: Status) => boolean): void {
    this.v.statuses = this.v.statuses.filter((st) => !test(st));
  }

  /** Marks an ability that went wrong because of another character (for the Mathematician). */
  abnormal(p: PlayerState): void {
    if (!this.v.abnormal.includes(p.id)) this.v.abnormal.push(p.id);
  }

  wake(p: PlayerState): void {
    if (!this.v.woke.includes(p.id)) this.v.woke.push(p.id);
  }

  spend(p: PlayerState, char: CharacterId): void {
    p.v!.uses[char] = (p.v!.uses[char] ?? 0) + 1;
  }

  /** Whether this player's information must or may be false right now. */
  lies(p: PlayerState, char: CharacterId): boolean {
    const s = this.s;
    if (isSober(s, p)) return false;
    const vortox = s.players.some((q) => works(s, q, 'vortox'));
    let lie = false;
    if (vortox && teamOf(char) === 'townsfolk') lie = true;
    else if (impairment(s, p) || p.v!.inert || effective(p) !== char) {
      lie = this.stYesNo(
        `lie:${p.id}:${char}`,
        `${p.name} is drunk or poisoned`,
        `Does the ${charName(char)} hear something wrong?`,
        () => this.rand() < 0.8
      );
    }
    if (lie) {
      this.abnormal(p);
      // Without a reason here, it was the Storyteller’s own idea.
      this.log(`What ${p.name} learns next is false (${vortox && teamOf(char) === 'townsfolk' ? 'Vortox' : impairment(s, p) ?? 'no ability'}).`);
    }
    return lie;
  }

  setAlignment(p: PlayerState, to: Alignment): void {
    if (p.alignment === to) return;
    p.alignment = to;
    // A Lunatic or Drunk who does not know their character would learn it from this.
    if (p.roleId !== 'lunatic') {
      this.inform(p, 'Your alignment changed', `You are now ${to}.`, { isEvilTeamInfo: to === 'evil' });
    }
  }

  /** Resets everything tied to having a character, as for a new character token. */
  private refresh(p: PlayerState): void {
    this.dropStatuses((st) => st.tied && st.sourceId === p.id);
    const v = p.v!;
    v.uses = {};
    v.mem = {};
    v.pendingFirst = true;
    v.gainedDay = this.s.day;
    if (p.roleId !== 'apprentice') {
      v.gained = null;
      v.inert = false;
    }
  }

  become(p: PlayerState, char: CharacterId, align: Alignment = p.alignment): void {
    this.dropStatuses(
      (st) => st.playerId === p.id && (st.type === 'ability' || st.type === 'vigor')
    );
    p.roleId = char;
    p.perceivedRoleId = char;
    p.alignment = align;
    this.refresh(p);
    this.inform(p, `You are now the ${charName(char)}`, `You are ${align}. ${CHARACTERS[char].ability}`, {
      revealCharacterIds: [char],
      isEvilTeamInfo: align === 'evil',
    });
  }

  revive(p: PlayerState): void {
    this.refresh(p);
    p.alive = true;
    p.hasGhostVote = true;
    this.s.tonightDeaths = this.s.tonightDeaths.filter((id) => id !== p.id);
    this.v.raisedTonight.push(p.id);
    this.log(`${p.name} (${charName(p.roleId)}) came back to life.`);
  }

  // ── DEATH ──

  private protection(t: PlayerState, cause: DeathCause): string | null {
    const s = this.s;
    if (cause === 'demon' && hasStatus(s, t, 'monk')) return 'the Monk';
    if (cause === 'demon' && works(s, t, 'soldier')) return 'the Soldier ability';
    if (isNightPhase(s) && hasStatus(s, t, 'safe')) return 'the Innkeeper';
    if (works(s, t, 'sailor')) return 'the Sailor ability';
    for (const lady of s.players) {
      if (lady.id === t.id || !works(s, lady, 'tea_lady')) continue;
      const near = livingNeighbours(s, lady);
      if (near.length === 2 && near.every((q) => q.alignment === 'good') && near.some((q) => q.id === t.id)) {
        return 'the Tea Lady';
      }
    }
    if (cause === 'execution') {
      if (hasStatus(s, t, 'survives')) return 'the Devil’s Advocate';
      const pacifist = holder(s, 'pacifist');
      if (pacifist && t.alignment === 'good') {
        const saved = this.stYesNo(
          `pacifist:${t.id}`,
          `${t.name} is good and about to die`,
          'The Pacifist is in play. Do they survive the execution?',
          () => {
            const first = !pacifist.v!.uses.saved;
            return this.rand() < (first ? 0.5 : 0.1);
          }
        );
        if (saved) {
          this.spend(pacifist, 'saved' as CharacterId);
          return 'the Pacifist';
        }
      }
    }
    return null;
  }

  /** Tries to kill a player. Returns false when something kept them alive. */
  kill(
    t: PlayerState,
    o: { cause: DeathCause; by?: PlayerState; sure?: boolean; instead?: () => boolean }
  ): boolean {
    const s = this.s;
    if (!living(t)) return false;
    if (!o.sure) {
      const why = this.protection(t, o.cause);
      if (why) {
        this.log(`${t.name} survived thanks to ${why}.`);
        if (o.by) this.abnormal(o.by);
        return false;
      }
      if (works(s, t, 'fool') && canUse(s, t, 'fool')) {
        this.spend(t, 'fool');
        this.log(`${t.name} survived thanks to the Fool ability.`);
        return false;
      }
    }
    if (o.instead?.()) return true;
    if (t.alive && works(s, t, 'zombuul') && !t.v!.mem.fell) {
      t.v!.mem.fell = true;
      t.alive = false;
      t.hasGhostVote = true;
      t.v!.secretAlive = true;
      this.markDeath(t);
      this.log(`${t.name} (Zombuul) looked dead, but lived on.`);
      return true;
    }
    // Somebody will ask in the end why a Soldier could die.
    const off = impairment(s, t);
    const lost = off && PROTECTED.find((c) => effective(t) === c && (c !== 'soldier' || o.cause === 'demon') && (c !== 'fool' || canUse(s, t, c)));
    this.die(t, o.cause, o.by);
    if (lost && !o.sure) this.log(`${t.name} (${charName(lost)}) was ${off}, so nothing protected them.`);
    return true;
  }

  private markDeath(t: PlayerState): void {
    const s = this.s;
    if (isNightPhase(s)) {
      if (!s.tonightDeaths.includes(t.id)) s.tonightDeaths.push(t.id);
      this.v.raisedTonight = this.v.raisedTonight.filter((id) => id !== t.id);
    } else {
      this.v.diedToday.push(t.id);
      if (teamOf(t.roleId) === 'outsider') this.v.outsiderDied = true;
    }
  }

  private die(t: PlayerState, cause: DeathCause, by?: PlayerState): void {
    const s = this.s;
    const had = (c: CharacterId) => works(s, t, c);
    const sweetheart = had('sweetheart');
    const barber = had('barber');
    const before = villageCount(s);
    const heir = s.players.find((p) => p.id !== t.id && living(p) && works(s, p, 'scarlet_woman'));
    const mourned = t.alive;
    const grannies = s.players.filter(
      (p) => p.id !== t.id && p.v!.mem.grandchild === t.id && works(s, p, 'grandmother')
    );
    t.alive = false;
    t.v!.secretAlive = false;
    t.v!.tokens = 0;
    if (mourned) {
      t.hasGhostVote = true;
      this.markDeath(t);
    }
    if (cause === 'demon' && by) t.v!.mem.killer = by.id;
    this.log(`${t.name} (${charName(t.roleId)}) died.`);

    if (barber) this.v.haircut = true;
    if (effective(t) === 'klutz' || effective(t) === 'moonchild') this.v.mourn.push(t.id);
    if (sweetheart) {
      const pool = s.players.filter((p) => p.id !== t.id && !isTraveller(p));
      const folk = pool.filter((p) => p.alive && teamOf(p.roleId) === 'townsfolk');
      const victim = this.stPlayer(
        `sweetheart:${t.id}`,
        'The Sweetheart died',
        'Who is drunk for the rest of the game?',
        pool,
        () => this.pick(folk.length ? folk : pool)
      );
      this.addStatus('drunk', victim, null, 'sweetheart', null);
      this.log(`${victim.name} was drunk from then on (Sweetheart).`);
    }
    if (cause === 'demon') {
      for (const g of grannies) this.kill(g, { cause: 'ability' });
    }
    if (
      teamOf(t.roleId) === 'demon' &&
      heir &&
      before >= 5 &&
      !s.players.some((p) => living(p) && teamOf(p.roleId) === 'demon')
    ) {
      this.become(heir, t.roleId);
    }
  }

  /** Ends the night for the town: everybody sees who died and who is back. */
  sunrise(): { died: PlayerState[]; back: PlayerState[] } {
    const { s, v } = this;
    const was = v.shown ?? {};
    // A player who died and came back the same night is announced only as back.
    const died = s.players.filter((p) => was[p.id] && !p.alive);
    const back = s.players.filter((p) => was[p.id] === false && p.alive);
    s.phase = 'day_discussion';
    v.shown = null;
    return { died, back };
  }

  finish(winner: Alignment, reason: string): never {
    const s = this.s;
    if (isNightPhase(s)) {
      const { died, back } = this.sunrise();
      if (died.length || back.length) {
        s.onTheBlock = null;
        this.tell({ kind: 'dawn', died: died.map((p) => p.id), back: back.map((p) => p.id) });
      }
    }
    s.phase = 'game_over';
    s.winner = winner;
    s.winReason = plain(reason);
    s.nomination = null;
    s.dawnAnnouncement = `${winner === 'good' ? 'GOOD' : 'EVIL'} WINS! ${reason}`;
    s.onTheBlock = null;
    this.v.shown = null;
    this.v.tasks = [];
    this.v.mourn = [];
    this.v.early = null;
    this.log(`Game over. ${winner === 'good' ? 'Good' : 'Evil'} wins: ${reason}`, true);
    this.tell({ kind: 'victory', winner, reason: s.winReason });
    throw new GameOver();
  }

  /** The living pair that stops good from winning, if any. */
  twins(): { evil: PlayerState; good: PlayerState } | null {
    const s = this.s;
    for (const p of s.players) {
      const other = byId(s, p.v!.mem.twin);
      if (!other || !works(s, p, 'evil_twin') || p.alignment === other.alignment) continue;
      return p.alignment === 'good' ? { good: p, evil: other } : { good: other, evil: p };
    }
    return null;
  }

  goodBlocked(): boolean {
    const t = this.twins();
    return Boolean(t && living(t.evil) && living(t.good));
  }

  checkEnd(): void {
    const s = this.s;
    if (s.phase === 'game_over' || !this.v.ready) return;
    if (this.v.mastermindDay !== null) return;
    const demon = s.players.some((p) => living(p) && teamOf(p.roleId) === 'demon');
    if (!demon && !this.goodBlocked()) this.finish('good', s.players.some((p) => teamOf(p.roleId) === 'demon') ? 'The Demon is dead.' : 'There is no Demon in town any more.');
    if (villageCount(s) <= 2) {
      this.finish(
        'evil',
        s.players.some((p) => p.alive && isTraveller(p))
          ? 'Only two players are left alive, not counting Travellers.'
          : 'Only two players are left alive.'
      );
    }
  }
}

export type DeathCause = 'demon' | 'ability' | 'execution' | 'exile';
