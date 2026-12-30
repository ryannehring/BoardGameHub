/**
 * Automated players for the six-player game. Each candidate action is tried on a copy of the
 * state, played out to the end of the turn with simple choices, and the position is scored.
 * Hidden cards are shuffled in the copy first, so the AI never sees what it will draw.
 */
import { nextStateRandom, shuffleArray } from '../../../hub/random';
import { CARDS, CONFLICTS, SPACES } from './data';
import { alliesOf, applyInPlace, influenceWith, isCommander, legalActions, spiesOut, strengthOf, teamOf, unitsOf, waitingSeat, combatPlaces, SEATS } from './engine';
import type { Eff, Prompt, Seat, SixAction, SixState, Team } from './types';

const copy = (s: SixState): SixState => JSON.parse(JSON.stringify({ ...s, log: [] })) as SixState;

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

/** Standing of one team, higher is better. */
function teamValue(s: SixState, team: Team): number {
  let v = 0;
  const late = s.players.some((p) => p.vp >= 8) || s.round >= 7;
  for (const p of s.players) {
    if (p.team !== team) continue;
    v += p.vp * (late ? 16 : 12);
    v += Math.min(p.solari, 10) * 0.9 + Math.max(0, p.solari - 10) * 0.2;
    v += Math.min(p.spice, 9) * 1.15 + Math.max(0, p.spice - 9) * 0.2 + Math.min(p.water, 5) * 1.5;
    v += p.intrigues.length * 2.2 + p.contracts.length * 1.5 + p.completed.length * 0.8;
    v += p.garrison * 1.1 + spiesOut(s, p.seat).length * 1.1;
    if (p.council) v += Math.max(2, (9 - s.round) * 2.2);
    if (p.swordmasterBonus) v += Math.max(1, (9 - s.round) * 1.2);
    if (p.agents.includes('sm')) v += 3;
    v += p.agents.length * 2.5;
    const cards = [...p.deck, ...p.hand, ...p.discard, ...p.play];
    // Average quality matters more than deck size, so thinning weak cards is worth something.
    v += cards.reduce((n, c) => n + worth(c.id) - 2.4, 0) * Math.max(0.1, (10 - s.round) * 0.085);
    v += p.hand.reduce((n, c) => n + 0.4 + worth(c.id) * 0.12, 0);
    v += p.feydStep * 0.8 + p.memories * 0.8;
    for (const [track, n] of Object.entries(p.influence)) {
      v += n * 1.7 + (n >= 1 ? 0.4 : 0) + (n === 3 ? 1.2 : 0);
      void track;
    }
    for (const f of ['G', 'E', 'F'] as const) if (influenceWith(s, p.seat, f) >= 2) v += 0.6;
  }
  if (team === 'muaddib' && s.hooks) v += 6;
  return v;
}

/** Expected value of the current Conflict, shared out by strength so far. */
function conflictValue(s: SixState, team: Team): number {
  if (!s.conflict) return 0;
  const c = CONFLICTS[s.conflict]!;
  const list = SEATS.filter((x) => !isCommander(x)).map((seat) => {
    const p = s.players[seat]!;
    const open = unitsOf(s, seat) > 0 && !p.revealed ? 2.5 : 0;
    return { seat, strength: strengthOf(s, seat) + (strengthOf(s, seat) ? open : 0) };
  });
  const places = combatPlaces(list);
  const vals = [0, effValue(c.first) + 5, effValue(c.second), effValue(c.third)];
  const sure = s.players.filter((p) => !p.revealed).length;
  let v = 0;
  for (const x of list) {
    if (teamOf(x.seat) !== team) continue;
    const p = s.players[x.seat]!;
    const reward = vals[places[x.seat]!]! * (p.worms ? 1.9 : 1);
    const best = Math.max(0, ...list.filter((y) => y.seat !== x.seat).map((y) => y.strength));
    const hold = places[x.seat] === 1 ? Math.min(1, 0.45 + (x.strength - best) * 0.05 + (6 - sure) * 0.08) : 0.7;
    v += reward * hold + x.strength * 0.25;
  }
  return v;
}

export function evaluate(s: SixState, seat: Seat): number {
  const us = teamOf(seat);
  const them: Team = us === 'muaddib' ? 'shaddam' : 'muaddib';
  if (s.final) return (s.final.winners.includes(us) ? 1e4 : -1e4) + s.final.teams[us].vp;
  return teamValue(s, us) + conflictValue(s, us) - 0.75 * (teamValue(s, them) + conflictValue(s, them));
}

/** Shuffles everything this player can't see, in a copy. */
function hide(s: SixState, seat: Seat): SixState {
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

const cardIn = (s: SixState, uid: string) => s.players.flatMap((p) => [...p.hand, ...p.discard, ...p.play, ...p.deck]).find((c) => c.uid === uid)?.id;

/** A quick, sensible answer without looking ahead. Used inside play-outs and by the fast level. */
export function quickChoice(s: SixState, q: Prompt): string {
  const open = q.options.filter((o) => !o.disabled && o.id !== 'back');
  if (!open.length) return q.options.find((o) => !o.disabled)?.id ?? q.options[0]!.id;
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
  if (task.t === 'tradeGive') return has('none') ? 'none' : has('done') ? 'done' : ids[0]!;
  if (task.t === 'gather') return has('no') && me.spies === 0 ? ids[0]! : 'no';
  if (task.t === 'threatenAsk') return ids[0]!;
  if (task.t === 'deploy' || task.t === 'reinforceDeploy') return deployChoice(s, q.seat, open.map((o) => Number(o.id)));
  if (task.t === 'discard' || task.t === 'trashFrom') return best((o) => -worth(o.card!));
  if (task.t === 'topThree') return best((o) => (task.n === 0 ? 1 : -1) * worth(o.card!));
  if (task.t === 'passAlliance') return best((o) => (teamOf(Number(o.id)) === teamOf(q.seat) ? 1 : 0));
  if (task.t === 'concede') return q.seat === 2 || q.seat === 1 ? 'yes' : 'no';
  if (task.t === 'loseInfluence') return best((o) => { const [t, w] = o.id.split(':'); const n = s.players[Number(w)]!.influence[t as 'guild']; return -(n === 2 || n === 4 ? 10 : n); });
  const e = task.eff;
  if (e?.k === 'trash' || e?.k === 'sp' && (e.id === 'trashForDraw' || e.id === 'irulanTrash')) {
    const cards = open.filter((o) => o.card);
    const worst = cards.sort((a, b) => worth(a.card!) - worth(b.card!))[0];
    if (worst && (worth(worst.card!) < 2.4 || e.k === 'sp')) return worst.id;
    return has('skip') ? 'skip' : has('no') ? 'no' : ids[0]!;
  }
  if (e?.k === 'influence') return best((o) => {
    const [t, w] = o.id.split(':');
    const n = s.players[Number(w)]!.influence[t as 'guild'];
    return n === 1 ? 9 : n === 3 ? 8 : n === 0 ? 3 : n === 2 ? 4 : 1;
  });
  if (open.some((o) => o.card)) return best((o) => (o.card ? worth(o.card) : -1));
  return ids[0]!;
}
const conflictWon = (s: SixState, seat: Seat) => {
  const us = teamOf(seat);
  const all = SEATS.map((x) => ({ x, n: strengthOf(s, x) }));
  const top = Math.max(...all.map((a) => a.n));
  return all.filter((a) => a.n === top).length === 1 && teamOf(all.find((a) => a.n === top)!.x) === us;
};
function deployChoice(s: SixState, seat: Seat, options: number[]): string {
  const max = Math.max(...options);
  const mate = alliesOf(seat).find((a) => a !== seat)!;
  // Don't pile on when a teammate is already comfortably ahead.
  const top = Math.max(...SEATS.filter((x) => teamOf(x) !== teamOf(seat)).map((x) => strengthOf(s, x)));
  if (strengthOf(s, mate) > top + 8) return String(Math.min(...options.filter((n) => n >= Math.min(1, max))));
  return String(max);
}

function playOut(s: SixState, seat: Seat) {
  for (let i = 0; i < 60; i++) {
    if (!s.prompt || s.phase === 'over') return;
    const mine = s.prompt.seat === seat || s.turn?.seat === seat;
    if (!mine) return;
    applyInPlace(s, { type: 'choose', seat: s.prompt.seat, id: quickChoice(s, s.prompt) });
  }
}

/** Best action for the seat the game is waiting for. */
export function chooseAction(s: SixState, level: 'fast' | 'full' = 'full'): SixAction {
  const seat = waitingSeat(s)!;
  if (s.prompt && (level === 'fast' || ['deploy', 'reinforceDeploy', 'concede', 'tradeGive', 'threatenAsk'].includes(s.prompt.task.t) && s.turn?.seat !== seat)) {
    return { type: 'choose', seat, id: quickChoice(s, s.prompt) };
  }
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
    if (a.type === 'reveal') v -= s.players[seat]!.agents.length * 3;
    if (a.type === 'intrigue' || a.type === 'choose' && a.id.startsWith('plot:')) v -= 1.5;
    if (v > bestV) { bestV = v; best = a; }
  }
  return best;
}

function fastSend(s: SixState, a: SixAction): number {
  if (a.type !== 'send') return 0;
  const sp = SPACES[a.space];
  const c = s.players[a.seat]!.hand.find((x) => x.uid === a.uid)!;
  let v = effValue(sp.eff) + effValue(CARDS[c.id]!.agent) - (sp.cost?.solari ?? 0) * 0.5 - (sp.cost?.spice ?? 0) * 0.6 - (sp.cost?.water ?? 0) * 0.8;
  if (sp.track) v += 4;
  if (a.space === 'swordmaster') v += 9 - s.round;
  if (a.space === 'highCouncil' && !s.players[a.seat]!.council) v += 10 - s.round;
  v -= effValue(CARDS[c.id]!.reveal) * 0.6;
  if (a.recall) v -= 1;
  if (sp.maker) v += (s.bonusSpice[a.space] ?? 0) * 1.4;
  if (a.token === 'sm') v -= 2;
  return v;
}
