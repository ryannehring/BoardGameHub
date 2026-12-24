import { CHARACTERS } from './data';
import { FACE } from './help';
import { byId, charName, teamOf } from './scriptCore';
import { listNames } from '../../hub/words';
import { lastDeed, person, recapOf, votes } from './story';
import type { BotcGameState, CharacterId, PlayerState, StoryEvent } from './types';

/* When everything is over: what really happened, night by night. It all comes from the Storyteller’s own notes. */

export interface TrueLine { id: number; icon: string; text: string; /** They were told something false, and this is why. */ wrong?: string }
export interface TrueDay { id: string; title: string; night: boolean; lines: TrueLine[] }

const COUNTED = { block: 'enough to die', tie: 'a tie, which saved everybody', safe: 'not enough', exiled: 'enough', unharmed: 'enough, but they lived', stays: 'not enough' };
const WRONG: Record<string, string> = { poisoned: 'False: they were poisoned', drunk: 'False: they were drunk', Vortox: 'False: the Vortox was in play' };

/** What became of whoever somebody chose at night. All the others only asked something. */
const DID: Readonly<Record<string, (whom: string, as?: string) => string>> = {
  Assassin: (x) => `attacked ${x}`,
  Godfather: (x) => `attacked ${x}`,
  Poisoner: (x) => `poisoned ${x}`,
  Pukka: (x) => `poisoned ${x}`,
  Monk: (x) => `protected ${x}`,
  Innkeeper: (x) => `protected ${x}`,
  "Devil's Advocate": (x) => `protected ${x} from being executed`,
  Witch: (x) => `cursed ${x}`,
  Butler: (x) => `chose ${x} as their Master`,
  Bureaucrat: (x) => `made the vote of ${x} count as 3`,
  Thief: (x) => `made the vote of ${x} count as −1`,
  Sailor: (x) => `went drinking with ${x}`,
  Exorcist: (x) => `kept watch over ${x}`,
  Professor: (x) => `tried to bring back ${x}`,
  Harlot: (x) => `visited ${x}`,
  Courtier: (x) => `got ${x} drunk`,
  'Snake Charmer': (x) => `tried to charm ${x}`,
  'Bone Collector': (x) => `gave ${x} their ability back until dusk`,
  Gambler: (x, as) => `guessed that ${x === 'themselves' ? 'they were' : `${x} was`} the ${as}`,
  'Pit-Hag': (x, as) => `wanted to turn ${x} into the ${as}`,
  Cerenovus: (x, as) => `wanted ${x} to claim to be the ${as}`,
};
/** These say who they killed, too, when somebody dies of it. */
const KILLERS = ['Assassin', 'Godfather', ...Object.values(CHARACTERS).filter((c) => c.team === 'demon' && c.id !== 'pukka').map((c) => c.name)];

function deed(role: string, whom: string): string {
  const [who, as] = whom.split(' as ');
  return DID[role] ? DID[role](who, as) : KILLERS.includes(role) ? `attacked ${who}` : `asked about ${who}`;
}

/** Notes that the list of characters or the line before already tells. */
const KNOWN = ['Minion info', 'Demon info', 'Your alignment', 'The Lunatic chose', 'You have an Evil Twin', 'Philosopher', 'The Cerenovus chose you'];

/** Notes that are about what happened to somebody. They were written to that player, and here the others read them. */
const RETOLD: [title: string, body: RegExp, icon: CharacterId, text: string][] = [
  ['Your twin', /^(.+) is your twin\. They are the (.+)\.$/, 'evil_twin', '@ was the evil twin of $1, the $2.'],
  ['The Exorcist chose you', /^.*$/, 'exorcist', '@ slept all night, because the Exorcist chose them.'],
  ['The Barista served you', /^.*sober.*$/, 'barista', '@ was sober and healthy until dusk (Barista).'],
  ['The Barista served you', /^.*twice.*$/, 'barista', 'The ability of @ worked twice until dusk (Barista).'],
  ['Apprentice', /^You gain the (.+?) ability: .*$/, 'apprentice', '@ (Apprentice) got the ability of the $1.'],
  ['Lunatic', /^(.+?) is the Lunatic and thinks .*$/, 'lunatic', '@ knew that $1 was the Lunatic.'],
  ['Artist', /^You asked: (“.*”) The answer is (.+)\.$/, 'artist', '@ (Artist) asked $1 and heard: $2.'],
];
const about = (body: string) =>
  body
    .replace(/ is your grandchild\. They are the (.+)\.$/, ' is their grandchild, the $1.')
    .replace('The Demon that killed you', 'The Demon who killed them')
    .replace(/\byour\b/g, 'their');

/** The headline of that day, told afterwards. */
const afterwards = (title: string) =>
  title
    .replace(/^(.+), the (Klutz|Moonchild), points at (.+)$/, '$1 ($2) pointed at $3')
    .replace(/^(.+) is the Matron and tries to swap seats$/, '$1 (Matron) tried to swap seats')
    .replace(/^(.+) is the Matron and swaps seats$/, '$1 (Matron) swapped seats')
    .replace(/^(.+) is the Judge: (.+) is (.+)$/, '$1 (Judge) decided: $2 was $3')
    .replace(/ is (alive again|dead)$/, ' was $1');

export function truthOf(s: BotcGameState): TrueDay[] {
  const days = new Map<string, TrueDay>();
  const add = (day: number, night: boolean, line: TrueLine) => {
    const id = `${day}-${night ? 'a' : 'b'}`;
    if (!days.has(id)) days.set(id, { id, title: `${night ? 'Night' : 'Day'} ${day}`, night, lines: [] });
    days.get(id)!.lines.push(line);
  };
  /** The character of that moment, if the note names it: people may become somebody else later. */
  const iconOf = (name: string, role?: string): string => {
    const then = Object.values(CHARACTERS).find((c) => c.name === role)?.id ?? s.players.find((x) => x.name === name)?.roleId;
    return then ? FACE[then] : '•';
  };
  let wrong: { name: string; why: string } | null = null;
  /** The last choice, as long as nothing else has happened: what comes of it often says it all. */
  let chose: { line: TrueLine; list: TrueLine[]; name: string; role: string; whom: string } | null = null;
  for (const l of s.log) {
    if (l.public || l.text.startsWith('Grimoire:')) continue;
    const night = l.phase.startsWith('night');
    const put = (icon: string, text: string, more?: Partial<TrueLine>) => {
      add(l.day, night, { id: l.id, icon, text, ...more });
      chose = null;
    };
    const lie = /^What (.+) learns next is false(?: \((.+)\))?\.$/.exec(l.text);
    if (lie) { wrong = { name: lie[1], why: WRONG[lie[2]] ?? 'That was false' }; continue; }
    const told = /^(.+?) was told: (.+?)\. (.*)$/.exec(l.text);
    if (told) {
      const [, name, title, body] = told;
      const lied = wrong?.name === name ? wrong.why : undefined;
      wrong = null;
      if (KNOWN.includes(title)) continue;
      if (/^You are now the /.test(title)) put('🔄', `${name} became ${title.slice(12)}.`);
      else if (title === 'Your alignment changed') put('🔄', `${name} changed sides: now ${/evil/.test(body) ? 'evil' : 'good'}.`);
      else if (title === 'Spy') put(iconOf(name), `${name} saw who everybody is.`);
      else {
        const other = RETOLD.find(([t, re]) => t === title && re.test(body));
        if (other) put(FACE[other[2]], body.replace(other[1], other[3]).replace('@', name));
        // Nothing came of it. The choice itself is there already.
        else if (/ did not swap with you\.$/.test(body)) continue;
        else {
          if (chose?.name === name && chose.role === title && chose.whom.split(/, | and /).every((x) => body.includes(x))) chose.list.splice(chose.list.indexOf(chose.line), 1);
          put(iconOf(name, title), `${name} (${title}) learned: ${about(body)}`, { wrong: lied });
        }
      }
      continue;
    }
    const died = /^(.+?) \((.+?)\) died\.$/.exec(l.text);
    if (died) {
      // By day the whole town saw it, and the story below has it.
      if (!night) continue;
      const self = chose?.whom === 'themselves' && chose.name === died[1];
      const by = chose && (self || chose.whom === died[1]) && KILLERS.includes(chose.role) ? chose : null;
      if (by) by.list.splice(by.list.indexOf(by.line), 1);
      put('🕯️', by ? `${by.name} (${by.role}) killed ${self ? 'themselves' : `${died[1]}, the ${died[2]}`}.` : `${died[1]}, the ${died[2]}, died.`);
      continue;
    }
    const did = /^(.+?) \((.+?)\) chose (.+?)(, but was .+)?\.$/.exec(l.text);
    if (did && did[3] === 'nobody') continue;
    const by = /^(.+?) \((.+?)\) /.exec(l.text);
    put(by ? iconOf(by[1], by[2]) : /^The Storyteller /.test(l.text) ? '📖' : l.text.startsWith('The Mayor ') ? FACE.mayor : / survived | was spared|unharmed/.test(l.text) ? '🛡️' : / drunk/.test(l.text) ? '🍺' : / came back /.test(l.text) ? '✨' : '•', did ? `${did[1]} (${did[2]}) ${deed(did[2], did[3])}${DID[did[2]] ? did[4] ?? '' : ''}.` : l.text);
    const { lines } = days.get(`${l.day}-${night ? 'a' : 'b'}`)!;
    if (did) chose = { line: lines.at(-1)!, list: lines, name: did[1], role: did[2], whom: did[3] };
  }
  for (const w of s.whispers ?? []) add(w.day, false, { id: w.id, icon: '🤫', text: `${byId(s, w.from)?.name} whispered to ${byId(s, w.to)?.name}: “${w.text}”` });
  const told = s.story ?? [];
  for (const e of told) {
    const the = (id: string) => `${byId(s, id)?.name}, the ${charName(byId(s, id)!.roleId)},`;
    const line = (icon: string, text: string | null) => text && add(e.day, false, { id: e.id, icon, text });
    if (e.kind === 'counted') line('✋', voteLine(s, e, told));
    else if (e.kind === 'execution') line('⚖️', e.outcome === 'dies' ? `${the(e.whoId)} was executed.` : recapOf(e, s, null));
    else if (e.kind === 'news') line('📣', `${afterwards(e.title)}.`);
    else if (e.kind === 'no_execution') line('📣', recapOf(e, s, null));
    else if (e.kind === 'shot' || e.kind === 'cursed') line(e.kind === 'shot' ? '🏹' : '🧿', recapOf(e, s, null));
  }
  return [...days.values()]
    .filter((d) => d.lines.length)
    .sort((a, b) => Number(a.id.split('-')[0]) - Number(b.id.split('-')[0]) || a.id.localeCompare(b.id))
    .map((d) => ({ ...d, lines: d.lines.sort((a, b) => a.id - b.id) }));
}

/** “Rose nominated Max: 3 votes, not enough.” */
function voteLine(s: BotcGameState, e: Counted, told: readonly StoryEvent[]): string {
  const name = (id: string) => byId(s, id)?.name ?? '';
  const start = told.filter((x) => x.kind === 'nominated' && x.id < e.id && x.whoId === e.whoId).at(-1);
  const by = start?.kind === 'nominated' ? start.byId : null;
  const self = by === e.whoId;
  const whom = self ? 'themselves' : name(e.whoId);
  const who = by ? name(by) : 'The Storyteller';
  const what = e.exile ? (self ? `${who} wanted to leave` : `${who} wanted to send ${whom} away`) : `${who} nominated ${whom}`;
  const brave = !self && !e.exile && e.voters.includes(e.whoId) ? ` Even ${whom} voted yes!` : '';
  return `${what}: ${e.votes ? `${votes(e.votes)}, ${COUNTED[e.result]}` : 'nobody voted yes'}.${brave}`;
}
type Counted = Extract<StoryEvent, { kind: 'counted' }>;

/** Among several people in a room, computer players win no prizes. */
const crowd = (s: BotcGameState): PlayerState[] => (s.players.filter((p) => !p.isAI || p.sub).length > 1 ? s.players.filter((p) => !p.isAI || p.sub) : s.players);

/** Who was right about the evil players most often, by day and at night? Only counts good players. */
function bestDetective(s: BotcGameState): { ids: string[]; right: number } | null {
  const evil = (id: string) => byId(s, id)?.alignment === 'evil';
  const told = s.story ?? [];
  const scores = crowd(s).filter((p) => p.alignment === 'good').map((p) => {
    const nights = (s.guesses ?? []).filter((g) => g.by === p.id && evil(g.who)).length;
    // A nomination and the yes that goes with it are one opinion.
    const days = told.flatMap((e) => (e.kind === 'counted' && e.whoId !== p.id && (e.voters.includes(p.id) || told.some((x) => x.kind === 'nominated' && x.byId === p.id && x.whoId === e.whoId && x.day === e.day)) ? [e.whoId] : []));
    const right = nights + days.filter(evil).length;
    return { id: p.id, right, score: right * 2 - days.filter((id) => !evil(id)).length };
  }).filter((x) => x.right > 1 && x.score > 0);
  const best = Math.max(0, ...scores.map((x) => x.score));
  const top = scores.filter((x) => x.score === best);
  // They all get the same words, so take those who were right just as often.
  const right = Math.max(0, ...top.map((x) => x.right));
  return top.length ? { ids: top.filter((x) => x.right === right).map((x) => x.id), right } : null;
}

/** The evil player whose story the town believed for longest. */
function bestLiar(s: BotcGameState): { p: PlayerState; accused: boolean } | null {
  const told = s.story ?? [];
  const against = (p: PlayerState) => told.reduce((n, e) => n + (e.kind === 'counted' && e.whoId === p.id ? Math.max(0, e.votes) : 0), 0);
  const liars = crowd(s).filter((p) => p.alignment === 'evil' && teamOf(p.roleId) !== 'traveller' && p.publicClaim && p.publicClaim !== p.roleId);
  const best = [...liars].sort((a, b) => against(a) - against(b) || Number(teamOf(b.roleId) === 'demon') - Number(teamOf(a.roleId) === 'demon'))[0];
  if (!best) return null;
  const accused = told.some((e) => (e.kind === 'nominated' || e.kind === 'shot') && e.whoId === best.id);
  // Whoever was caught did not lie that well after all.
  return !accused || (s.winner === 'evil' && best.alive) ? { p: best, accused } : null;
}

export interface Award { icon: string; title: string; text: string }

/** Something to clap for, whoever has won. */
export function awardsOf(s: BotcGameState, meId: string | null): Award[] {
  const list: Award[] = [];
  const deed = lastDeed(s);
  if (deed) {
    const p = person(s, deed.byId, meId);
    list.push({ icon: deed.what === 'shot' ? '🏹' : '👉', title: 'Hero of the town', text: `${p.name} ${deed.what === 'shot' ? 'shot' : 'pointed at'} the Demon on day ${s.day}.` });
  }
  const sharp = bestDetective(s);
  if (sharp) {
    const names = sharp.ids.map((id) => person(s, id, meId).name);
    list.push({ icon: '🔍', title: sharp.ids.length > 1 ? 'Best detectives' : 'Best detective', text: `${listNames(names)} ${sharp.ids.length > 1 || sharp.ids[0] === meId ? 'were' : 'was'} right about the evil players ${sharp.right === 2 ? 'twice' : `${sharp.right} times`}.` });
  }
  const liar = bestLiar(s);
  if (liar) {
    const p = person(s, liar.p.id, meId);
    list.push({ icon: '🎭', title: 'Best liar', text: `${p.name} said “I’m the ${charName(liar.p.publicClaim!)}”, and ${liar.accused ? 'got away with it' : `nobody ever pointed at ${p.me ? 'you' : 'them'}`}.` });
  }
  const ghost = list.length < 3 && firstGhost(s);
  if (ghost) {
    const p = person(s, ghost.id, meId);
    list.push({ icon: '👻', title: 'First ghost', text: `${p.name} died first, ${ghost.when}${byId(s, ghost.id)!.alignment === s.winner ? ', and still won' : ''}.` });
  }
  return list;
}

/** Whoever died first also deserves something. Only if it was just one of them. */
function firstGhost(s: BotcGameState): { id: string; when: string } | null {
  const people = crowd(s).map((p) => p.id);
  const e = (s.story ?? []).find((x) => x.after.dead.some((id) => people.includes(id)));
  const dead = e?.after.dead.filter((id) => people.includes(id)) ?? [];
  return e && e.kind !== 'victory' && dead.length === 1 ? { id: dead[0], when: e.kind === 'dawn' ? `in night ${e.day}` : `on day ${e.day}` } : null;
}

/** What is worth knowing about somebody once the cards are open. */
export function fateOf(s: BotcGameState, p: PlayerState, meId: string | null): string {
  const me = person(s, p.id, meId);
  const notes: string[] = [];
  if (p.perceivedRoleId !== p.roleId) notes.push(`Thought ${me.me ? 'you were' : 'they were'} the ${charName(p.perceivedRoleId)}`);
  const usual = teamOf(p.roleId) === 'traveller' || (p.alignment === 'evil') !== ['minion', 'demon'].includes(teamOf(p.roleId));
  if (usual) notes.push(p.alignment === 'evil' ? 'Evil' : 'Good');
  // Nothing after the last time they came back counts, so take the last beat in which they fell.
  const told = s.story ?? [];
  const end = told.filter((e, i) => e.after.dead.includes(p.id) && !told[i - 1]?.after.dead.includes(p.id)).at(-1);
  if (!p.alive && end) notes.push(end.kind === 'dawn' ? `Died in night ${end.day}` : end.kind === 'execution' ? `Executed on day ${end.day}` : `Died on day ${end.day}`);
  if (p.publicClaim && ![p.roleId, p.perceivedRoleId].includes(p.publicClaim as CharacterId) && teamOf(p.roleId) !== 'traveller') notes.push(`Said: ${charName(p.publicClaim as CharacterId)}`);
  return notes.join(' · ');
}
