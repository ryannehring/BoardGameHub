/**
 * Automated players for the printed 1–4 player game. Each candidate action is tried on a copy of
 * the state, played out to the end of the turn with simple choices, and the position is scored.
 * Hidden cards are shuffled in the copy first, so the AI never sees what it will draw.
 */
import { nextStateRandom, shuffleArray } from '../../../hub/random';
import type { Eff, FactionIcon } from '../six/types';
import { CARDS, CONFLICTS, FACTIONS, SPACES } from './data';
import { applyInPlace, combatPlaces, legalActions, spiesOut, strengthOf, unitsOf, waitingSeat } from './engine';
import type { Seat, StdAction, StdPrompt, StdState } from './types';

const copy = (s: StdState): StdState => JSON.parse(JSON.stringify({ ...s, log: [] })) as StdState;

/** Rough worth of a list of effects, in points where 1 Solari is about 1. */
function effValue(list: Eff[]): number {
  let v = 0;
  for (const e of list) {
    switch (e.k) {
      case 'gain': v += (e.solari ?? 0) + (e.spice ?? 0) * 1.4 + (e.water ?? 0) * 1.8; break;
      case 'troops': v += e.n * 1.6; break;
      case 'draw': v += e.n * 2; break;
      case 'intrigue': v += e.n * 2.4; break;
      case 'vp': v += e.n * 12; break;
      case 'persuasion': v += e.n * 1.3; break;
      case 'swords': v += e.n; break;
      case 'influence': v += 4 * (e.n ?? 1); break;
      case 'influencePick': v += 4 * e.count; break;
      case 'spy': v += 1.5; break;
      case 'contract': v += 2.5; break;
      case 'control': v += 4; break;
      case 'if': v += effValue(e.e) * 0.6; break;
      case 'pay': v += effValue(e.e) * 0.4; break;
      case 'or': v += Math.max(...e.o.map((o) => effValue(o.e) * (o.cost ? 0.6 : 1))); break;
      case 'worm': v += e.n * 4; break;
      case 'sp': v += 1.5; break;
      default: v += 1;
    }
  }
  return v;
}
const cardWorth = new Map<string, number>();
function worth(id: string): number {
  let v = cardWorth.get(id);
  if (v == null) {
    const c = CARDS[id]!;
    v = c.cost * 1.1 + effValue(c.reveal) * 0.5 + effValue(c.agent) * 0.35 + c.icons.length * 0.25;
    cardWorth.set(id, v);
  }
  return v;
}

/** Standing of one player, higher is better. */
function playerValue(s: StdState, seat: Seat): number {
  const p = s.players[seat]!;
  const late = s.players.some((x) => x.vp >= 8) || s.round >= 7;
  let v = p.vp * (late ? 16 : 12);
  v += Math.min(p.solari, 10) * 0.9 + Math.max(0, p.solari - 10) * 0.2;
  v += Math.min(p.spice, 9) * 1.15 + Math.max(0, p.spice - 9) * 0.2 + Math.min(p.water, 5) * 1.5;
  v += p.intrigues.length * 2.2 + p.contracts.length * 1.5 + p.completed.length * 0.8;
  v += p.garrison * 1.1 + spiesOut(s, seat).length * 1.1;
  if (p.council) v += Math.max(2, (9 - s.round) * 2.2);
  if (p.swordmaster) v += Math.max(3, (9 - s.round) * 2);
  if (p.hooks) v += 4;
  v += p.agents * 2.5;
  const cards = [...p.deck, ...p.hand, ...p.discard, ...p.play];
  // Average quality matters more than deck size, so thinning weak cards is worth something.
  v += cards.reduce((n, c) => n + worth(c.id) - 2.4, 0) * Math.max(0.1, (10 - s.round) * 0.085);
  v += p.hand.reduce((n, c) => n + 0.4 + worth(c.id) * 0.12, 0);
  v += p.feydStep * 0.8 + p.memories * 0.8;
  for (const f of FACTIONS) {
    const n = p.influence[f];
    v += n * 1.7 + (n >= 1 ? 0.4 : 0) + (n === 3 ? 1.2 : 0);
    if (f !== 'B' && n >= 2) v += 0.6;
  }
  return v;
}

/** Expected value of the current Conflict, shared out by strength so far. */
function conflictValue(s: StdState, seat: Seat): number {
  if (!s.conflict) return 0;
  const c = CONFLICTS[s.conflict]!;
  const list = s.players.map((p) => {
    const open = unitsOf(s, p.seat) > 0 && !p.revealed ? 2.5 : 0;
    return { seat: p.seat, strength: strengthOf(s, p.seat) + (strengthOf(s, p.seat) ? open : 0) };
  });
  const places = combatPlaces(list, s.players.length);
  const vals = [0, effValue(c.first) + 5, effValue(c.second), effValue(c.third)];
  const sure = s.players.filter((p) => !p.revealed).length;
  const x = list[seat]!;
  const p = s.players[seat]!;
  const reward = vals[places[seat]!]! * (p.worms ? 1.9 : 1);
  const best = Math.max(0, ...list.filter((y) => y.seat !== seat).map((y) => y.strength));
  const hold = places[seat] === 1 ? Math.min(1, 0.45 + (x.strength - best) * 0.05 + (4 - sure) * 0.1) : 0.7;
  return reward * hold + x.strength * 0.25;
}

export function evaluate(s: StdState, seat: Seat): number {
  if (s.final) return (s.final.winners.includes(seat) ? 1e4 : -1e4) + s.players[seat]!.vp;
  const mine = playerValue(s, seat) + conflictValue(s, seat);
  const others = s.players.filter((p) => p.seat !== seat).map((p) => playerValue(s, p.seat) + conflictValue(s, p.seat));
  return mine - 0.7 * Math.max(...others);
}

/** Shuffles everything this player can't see, in a copy. */
function hide(s: StdState, seat: Seat): StdState {
  const c = copy(s);
  const r = () => nextStateRandom(c);
  c.rng = (c.rng ^ 0x5bd1e995) >>> 0;
  for (const p of c.players) {
    if (p.seat === seat) p.deck = shuffleArray(p.deck, r);
    else {
      const pool = shuffleArray([...p.deck, ...p.hand], r);
      p.hand = pool.splice(0, p.hand.length);
      p.deck = pool;
    }
  }
  c.deck = shuffleArray(c.deck, r);
  c.intrigueDeck = shuffleArray(c.intrigueDeck, r);
  c.contractDeck = shuffleArray(c.contractDeck, r);
  return c;
}

const influenceScore = (n: number) => (n === 1 ? 9 : n === 3 ? 8 : n === 0 ? 3 : n === 2 ? 4 : 1);

/** A quick, sensible answer without looking ahead. Used inside play-outs and by the fast level. */
export function quickChoice(s: StdState, q: StdPrompt): string {
  const open = q.options.filter((o) => !o.disabled && o.id !== 'back');
  const ids = open.map((o) => o.id);
  const has = (id: string) => ids.includes(id);
  const best = (f: (o: (typeof open)[number]) => number) => [...open].sort((a, b) => f(b) - f(a))[0]!.id;
  const task = q.task;
  const me = s.players[q.seat]!;
  if (q.kind === 'menu') {
    const g = ids.find((i) => i.startsWith('g:'));
    if (g) return g;
    if (has('deploy') && (s.turn?.deployAsked ?? 0) === 0) return 'deploy';
    return has('end') ? 'end' : ids[0]!;
  }
  if (q.kind === 'reveal') {
    const g = ids.find((i) => i.startsWith('g:'));
    if (g) return g;
    const buys = open.filter((o) => o.id.startsWith('buy:'));
    if (buys.length) return buys.sort((a, b) => worth(b.card!) - worth(a.card!))[0]!.id;
    return has('end') ? 'end' : ids[0]!;
  }
  if (q.kind === 'combat') return has('pass') && ids.length > 1 && conflictWon(s, q.seat) ? 'pass' : ids[0]!;
  if (q.kind === 'endgame') return ids[0]!;
  if (task.t === 'infiltrate') return ids.find((i) => i !== 'cancel') ?? ids[0]!;
  if (task.t === 'gather') return has('no') && me.spies === 0 ? ids[0]! : 'no';
  if (task.t === 'deploy' || task.t === 'deployN') return String(Math.max(...open.map((o) => Number(o.id))));
  if (task.t === 'discard' || task.t === 'trashFrom') return best((o) => -worth(o.card!));
  if (task.t === 'topThree') return best((o) => (task.n === 0 ? 1 : -1) * worth(o.card!));
  if (task.t === 'passAlliance') return ids[0]!;
  if (task.t === 'loseInfluence') return best((o) => { const n = me.influence[o.id as FactionIcon]; return -(n === 2 || n === 4 ? 10 : n); });
  const e = task.eff;
  if (e?.k === 'trash' || e?.k === 'sp' && (e.id === 'trashForDraw' || e.id === 'irulanTrash')) {
    const cards = open.filter((o) => o.card);
    const worst = cards.sort((a, b) => worth(a.card!) - worth(b.card!))[0];
    if (worst && (worth(worst.card!) < 2.4 || e.k === 'sp')) return worst.id;
    return has('skip') ? 'skip' : has('no') ? 'no' : ids[0]!;
  }
  if (e?.k === 'influence' || e?.k === 'influencePick') return best((o) => (o.faction ? influenceScore(me.influence[o.faction]) : 0));
  if (open.some((o) => o.card)) return best((o) => (o.card ? worth(o.card) : -1));
  return ids[0]!;
}
const conflictWon = (s: StdState, seat: Seat) => {
  const all = s.players.map((p) => ({ x: p.seat, n: strengthOf(s, p.seat) }));
  const top = Math.max(...all.map((a) => a.n));
  return all.filter((a) => a.n === top).length === 1 && all.find((a) => a.n === top)!.x === seat;
};

function playOut(s: StdState, seat: Seat) {
  for (let i = 0; i < 60; i++) {
    if (!s.prompt || s.phase === 'over') return;
    const mine = s.prompt.seat === seat || s.turn?.seat === seat;
    if (!mine) return;
    applyInPlace(s, { type: 'choose', seat: s.prompt.seat, id: quickChoice(s, s.prompt) });
  }
}

/** Best action for the seat the game is waiting for. */
export function chooseAction(s: StdState, level: 'fast' | 'full' = 'full'): StdAction {
  const seat = waitingSeat(s)!;
  if (s.prompt && level === 'fast') return { type: 'choose', seat, id: quickChoice(s, s.prompt) };
  let list = legalActions(s).filter((a) => a.type !== 'choose' || a.id !== 'back');
  if (list.length === 1) return list[0]!;
  if (level === 'fast') {
    const sends = list.filter((a) => a.type === 'send');
    if (sends.length) return sends.sort((a, b) => fastSend(s, b) - fastSend(s, a))[0]!;
    return list.find((a) => a.type === 'reveal')!;
  }
  if (list.length > 26) {
    // Keep the most promising sends so a turn stays quick.
    const other = list.filter((a) => a.type !== 'send');
    const sends = list.filter((a) => a.type === 'send').sort((a, b) => fastSend(s, b) - fastSend(s, a)).slice(0, 22);
    list = [...sends, ...other];
  }
  const base = hide(s, seat);
  let best = list[0]!;
  let bestV = -Infinity;
  for (const a of list) {
    const c = copy(base);
    let v: number;
    try {
      applyInPlace(c, a);
      playOut(c, seat);
      v = evaluate(c, seat);
    } catch {
      continue;
    }
    // Revealing gives up the remaining Agents, and Intrigue cards are worth keeping for a real gain.
    if (a.type === 'reveal') v -= s.players[seat]!.agents * 3;
    if (a.type === 'intrigue' || a.type === 'choose' && a.id.startsWith('plot:')) v -= 1.5;
    if (v > bestV) { bestV = v; best = a; }
  }
  return best;
}

function fastSend(s: StdState, a: StdAction): number {
  if (a.type !== 'send') return 0;
  const sp = SPACES[a.space];
  const c = s.players[a.seat]!.hand.find((x) => x.uid === a.uid)!;
  let v = effValue(sp.eff) + effValue(CARDS[c.id]!.agent) - (sp.cost?.solari ?? 0) * 0.5 - (sp.cost?.spice ?? 0) * 0.6 - (sp.cost?.water ?? 0) * 0.8;
  if (sp.faction) v += 4;
  if (a.space === 'swordmaster') v += 10 - s.round;
  if (a.space === 'highCouncil' && !s.players[a.seat]!.council) v += 10 - s.round;
  v -= effValue(CARDS[c.id]!.reveal) * 0.6;
  if (a.recall) v -= 1;
  if (sp.maker) v += (s.bonusSpice[a.space] ?? 0) * 1.4;
  return v;
}
