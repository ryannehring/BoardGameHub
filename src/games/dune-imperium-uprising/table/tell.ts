/** What happened and what to do now, in whole sentences. */
import { listNames } from '../../../hub/words';
import { CARDS } from '../std/data';
import { agentsLeft, fighters, nameOf, placesFor, playerAt, small, spaceFacts, turnAlly, waitingSeat, who, type AnyState, type Seat } from './facts';

export interface Told {
  key: string;
  /** The move it belongs to, and who made that move. */
  step: number | undefined;
  mover: Seat | null;
  seat: Seat | null;
  text: string;
}

const SENT = /^(Sent (?:an Agent|the Swordmaster)) to (.+?) with .+?(, for .+)?$/;
const COUNT = /^(Recruited|Drew|Added|Gained|Revealed) (\d+) (.+)$/;
/** Of no interest for anybody else, or told by the fight scene. The log keeps them. */
const SKIPPED = /^(Paid|Kept the card) /;

/** "Recruited 1 troop" twice is "Recruited 2 troops". */
function addUp(texts: string[]): string[] {
  const out: string[] = [];
  const one = (noun: string) => noun.replace(/^(troop|card|Intrigue card|sword)s$/, '$1');
  for (const text of texts) {
    const now = COUNT.exec(text);
    const at = now ? out.findIndex((x) => { const was = COUNT.exec(x); return was?.[1] === now[1] && one(was![3]!) === one(now[3]!); }) : -1;
    if (at < 0) { out.push(text); continue; }
    const sum = Number(COUNT.exec(out[at]!)![2]) + Number(now![2]);
    out[at] = `${now![1]} ${sum} ${one(now![3]!).replace(/^(troop|card|Intrigue card|sword)$/, '$1s')}`;
  }
  return out;
}

/** One move of one player: "Gurney sent an Agent to Arrakeen, recruited 2 troops and drew 1 card." */
function sentence(s: AnyState, seat: Seat, texts: string[], me: Seat | null): string {
  let place = '';
  const plain = texts.filter((t) => texts.length === 1 || !SKIPPED.test(t)).map((t) => {
    const sent = SENT.exec(t);
    if (!sent) return t;
    place = sent[2]!;
    return `${sent[1]} to ${place}${sent[3] ?? ''}`;
  });
  const short = addUp(plain)
    .map((t) => (place && t.endsWith(` (${place})`) ? t.slice(0, -place.length - 3) : t))
    .map((t) => (texts.length > 1 ? t.replace(/^(Gained 1 point) \(2 Influence .+\)$/, '$1') : t))
    // The same reason twice in a row is said once, at the end.
    .map((t, i, all) => { const why = / \([^()]+\)$/.exec(t)?.[0]; return why && all[i + 1]?.endsWith(why) ? t.slice(0, -why.length) : t; });
  const parts = short.map((t, i) => {
    const verb = t.split(' ')[0]!;
    // "gained 1 spice and 1 point", with the verb only once.
    return i && short[i - 1]!.split(' ')[0] === verb && /^\w+ \d/.test(t) ? t.slice(verb.length + 1) : small(t);
  });
  const text = `${who(s, seat, me)} ${listNames(parts)}.`;
  return me == null || me === seat ? text : aboutYou(text, nameOf(s, me));
}

/** "from Rose" is "from you" on Rose's own device. */
function aboutYou(text: string, name: string): string {
  const n = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return text.replace(new RegExp(`\\b(from|for|with|to|and) ${n}(?![\\p{L}\\p{N}])`, 'gu'), '$1 you');
}

const told = new WeakMap<AnyState, Map<Seat | null, Told[]>>();
/** The log in sentences, the oldest first. */
export function tell(s: AnyState, me: Seat | null): Told[] {
  const known = told.get(s) ?? new Map<Seat | null, Told[]>();
  told.set(s, known);
  const done = known.get(me);
  if (done) return done;
  const out: Told[] = [];
  let run: { seat: Seat; step: number | undefined; texts: string[]; key: string } | null = null;
  let mover: Seat | null = null;
  let step: number | undefined;
  const close = () => {
    if (run) out.push({ key: run.key, step: run.step, mover, seat: run.seat, text: sentence(s, run.seat, run.texts, me) });
    run = null;
  };
  for (const l of s.log) {
    // A match from before the moves were numbered has one sentence for each entry.
    const fresh = l.step == null || l.step !== step;
    if (fresh || l.seat == null || run?.seat !== l.seat) close();
    if (fresh) { step = l.step; mover = l.seat; }
    if (l.seat == null) out.push({ key: l.id, step: l.step, mover, seat: null, text: /[.!?]$/.test(l.text) ? l.text : `${l.text}.` });
    else if (run) (run as { texts: string[] }).texts.push(l.text);
    else run = { seat: l.seat, step: l.step, texts: [l.text], key: l.id };
  }
  close();
  known.set(me, out);
  return out;
}

const MOST_NEWS = 14;
/** Everything since this player's last turn, the newest first. The moves of the turn they are in come along. */
export function newsFor(s: AnyState, me: Seat | null): string[] {
  const out: string[] = [];
  let others = false;
  for (const t of [...tell(s, me)].reverse()) {
    const mine = me != null && t.mover === me;
    if (mine && others || out.length >= MOST_NEWS) break;
    others ||= !mine;
    out.push(t.text);
  }
  return out;
}

/** What the last move told, for the time it takes to read it. Empty when it was only a small decision. */
export const lastMove = (s: AnyState): string =>
  tell(s, null).filter((t) => t.step === (s.step ?? -1)).map((t) => t.text).join(' ');

/** "You 5, Ben 7", or empty while nobody has sent troops. */
export const fightNow = (s: AnyState, me: Seat | null): string => fighters(s).map((x) => `${who(s, x.seat, me)} ${x.strength}`).join(', ');

export interface Hand { uid: string | null; touch: boolean }

/** What this player does now. */
export function yourMove(s: AnyState, me: Seat, { uid, touch }: Hand): string {
  const tap = touch ? 'tap' : 'click';
  const q = s.prompt;
  const p = playerAt(s, me);
  if (!q) {
    const card = p.hand.find((c) => c.uid === uid);
    const agents = agentsLeft(s, me);
    const ally = turnAlly(s);
    const forWhom = ally != null ? ` This turn is for ${nameOf(s, ally)}.` : '';
    if (card) {
      return placesFor(s, me, card.uid).length
        ? `${CARDS[card.id]!.name}: ${tap} a glowing space to ${touch ? 'see what it gives' : 'send your Agent there'}.`
        : `${CARDS[card.id]!.name} ${CARDS[card.id]!.icons.length ? 'cannot go anywhere now' : 'is only for the reveal'}.`;
    }
    if (!agents) return `Your Agents are out. Reveal your hand to buy cards.${forWhom}`;
    if (!p.hand.some((c) => placesFor(s, me, c.uid).length)) return `None of your cards can send an Agent now. Reveal your hand.${forWhom}`;
    return `Your turn: ${tap} a glowing card to send an Agent (${agents} left).${forWhom}`;
  }
  switch (q.kind) {
    case 'menu': {
      const place = s.turn?.space ? spaceFacts(s, s.turn.space).name : '';
      return q.options.some((o) => !o.disabled && o.id !== 'end' && !o.id.startsWith('plot:'))
        ? `Take what ${place} gives, in any order.`
        : `You have everything from ${place}. End your turn.`;
    }
    case 'reveal':
      return q.options.some((o) => !o.disabled && o.id.startsWith('buy:'))
        ? `Buy cards with your ${s.turn!.persuasion} persuasion, then end your turn.`
        : s.turn!.persuasion ? 'There is nothing you can buy now. End your turn.' : 'You have no persuasion left. End your turn.';
    case 'combat': return 'The fight: play an Intrigue card, or pass.';
    case 'endgame': return 'The last points: play an Intrigue card, or tap Done.';
    case 'post': return /^Place/.test(q.title) ? `Put a Spy on a glowing circle: ${tap} it.` : `Your choice: ${small(q.title)}${/[.?!]$/.test(q.title) ? '' : '.'}`;
    default: return q.title === 'Choose one' ? `${q.text}: choose one.` : `Your choice: ${/^(Gain|Lose|Trash|Discard|Take|Send|Pull|Swap|Move|Remove|Get|Give|Choose|Turn|Match)/.test(q.title) ? small(q.title) : q.title}${/[.?!]$/.test(q.title) ? '' : '.'}`;
  }
}

/** Who has the next turn after this one, as long as somebody still has cards to play. */
function nextUp(s: AnyState): Seat | null {
  const n = s.players.length;
  for (let d = 1; d < n; d++) {
    const seat = (s.active + d) % n;
    if (!playerAt(s, seat).revealed) return seat;
  }
  return null;
}

/** What everybody else is waiting for. */
export function theirMove(s: AnyState, me: Seat | null): string {
  const seat = waitingSeat(s);
  if (seat == null) return 'The match is over.';
  const name = nameOf(s, seat);
  const q = s.prompt;
  const t = q?.title ?? '';
  let now: string;
  if (!q) now = agentsLeft(s, seat) ? `${name} is choosing a card.` : `${name} reveals the rest of their hand.`;
  else if (q.kind === 'menu') now = `${name} takes what ${s.turn?.space ? spaceFacts(s, s.turn.space).name : 'the space'} gives.`;
  else if (q.kind === 'reveal') now = `${name} is buying cards.`;
  else if (q.kind === 'combat') now = `The fight: ${name} may play a card, or pass.`;
  else if (q.kind === 'endgame') now = `The last points: ${name} may play a card.`;
  else if (/^Place a Spy/.test(t)) now = `${name} is placing a Spy.`;
  else if (/^Take back/.test(t)) now = `${name} may take back ${/Agent/.test(t) ? 'an Agent' : 'a Spy'}.`;
  else if (/^Send troops/.test(t)) now = `${name} may send troops.`;
  else if (/^Discard/.test(t)) now = `${name} has to discard a card.`;
  else if (/^Trash/.test(t)) now = `${name} may trash a card.`;
  else if (/^(Gain|Lose) \d+ Influence|Factions/.test(t)) now = `${name} is choosing a Faction.`;
  else if (/^Get a card/.test(t)) now = `${name} is choosing a card.`;
  else now = `${name} is choosing.`;
  if (me == null || s.phase !== 'turns' || q && seat !== s.active) return now;
  if (playerAt(s, me).revealed) return `${now} You are done for this round.`;
  return nextUp(s) === me ? `${now} You are next.` : now;
}
