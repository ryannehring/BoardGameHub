/**
 * Rules engine for the official six-player team game. Pure and deterministic: every public
 * function takes a state and returns a new one, and all randomness comes from `state.rng`.
 *
 * The flow is a small machine. `stack` holds JSON tasks; `run` executes them until a player has
 * to decide something, which becomes `prompt`. `applyAction` answers the prompt or takes a turn.
 */
import { nextStateRandom, shuffleArray } from '../../../hub/random';
import { changeSeat } from '../table/seats';
import {
  ALLY_DECK, BATTLE_ICON_NAMES, BOARD_TRACKS, CARDS, CITY_POSTS, CONFLICTS, CONTRACTS, CONTRACT_DECK,
  condText, contractText, costText, effText, effsText, FACTION_POSTS, FEYD_TRACK, ICON_NAMES, IMPERIUM_DECK, INTRIGUES, INTRIGUE_DECK,
  LEADERS, MAKER_SPACES, MUADDIB_DECK, OBJECTIVES, POST_IDS, POST_NAMES, REVEREND_MOTHER, SHADDAM_DECK, SPACES, SPACE_IDS, SPECIALS,
  TRACKS, TRACK_NAMES, TRACK_OF, intrigueText, payText, spacesAtPost,
} from './data';
import type {
  AgentToken, CardInst, Cond, Cost, Eff, FactionIcon, Group, LeaderId, PointKind, PostId, Prompt, PromptOption, Seat,
  SixAction, SixPlayer, SixSetup, SixState, SpaceId, Task, Team, Track, Turn, WonCard,
} from './types';

export const SEATS: Seat[] = [0, 1, 2, 3, 4, 5];
export const teamOf = (seat: Seat): Team => (seat % 2 === 0 ? 'muaddib' : 'shaddam');
export const commanderOf = (seat: Seat): Seat => (seat % 2 === 0 ? 0 : 3);
export const isCommander = (seat: Seat): boolean => seat === 0 || seat === 3;
/** Seats run clockwise, so a Commander's left-hand Ally is two seats on. */
export const leftAlly = (c: Seat): Seat => (c + 2) % 6;
export const rightAlly = (c: Seat): Seat => (c + 4) % 6;
export const alliesOf = (seat: Seat): [Seat, Seat] => {
  const c = commanderOf(seat);
  return [leftAlly(c), rightAlly(c)];
};
export const teammatesOf = (seat: Seat): Seat[] => SEATS.filter((s) => s !== seat && teamOf(s) === teamOf(seat));
const opponentsFrom = (seat: Seat): Seat[] => [1, 3, 5].map((d) => (seat + d) % 6);
const personalTrack = (seat: Seat): Track | null => (seat === 0 ? 'fremen' : seat === 3 ? 'emperor' : null);
const personalIcon = (seat: Seat): FactionIcon | null => (seat === 0 ? 'F' : seat === 3 ? 'E' : null);

export const TOKEN_NAMES: Record<AgentToken, string> = {
  a1: 'Agent', a2: 'Agent', left: 'Left Agent', right: 'Right Agent', sm: 'Swordmaster',
};

// ---- Small helpers ------------------------------------------------------------------
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const rnd = (s: SixState) => () => nextStateRandom(s);
const uid = (s: SixState, p: string): string => `${p}${s.nextId++}`;
const inst = (s: SixState, id: string): CardInst => ({ uid: uid(s, 'c'), id });
export const nameOf = (s: SixState, seat: Seat): string => s.players[seat]!.name;
const cardName = (id: string) => CARDS[id]?.name ?? INTRIGUES[id]?.name ?? CONTRACTS[id]?.name ?? id;
const P = (s: SixState, seat: Seat): SixPlayer => s.players[seat]!;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const small = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
const push = (s: SixState, ...tasks: Task[]) => {
  for (let i = tasks.length - 1; i >= 0; i--) s.stack.push(tasks[i]!);
};

function log(s: SixState, seat: Seat | null, text: string) {
  s.log.push({ id: uid(s, 'l'), round: s.round, seat, text, step: s.step });
  if (s.log.length > 260) s.log.splice(0, s.log.length - 260);
}

/** The player whose troops, swords and board Influence an effect of `seat` uses. */
export function unitSeat(s: SixState, seat: Seat): Seat | null {
  if (!isCommander(seat)) return seat;
  return s.turn && s.turn.seat === seat ? s.turn.ally : null;
}
const isTurn = (s: SixState, seat: Seat) => s.turn?.seat === seat;

/** Influence used for requirements: a Commander uses the higher of their two Allies. */
export function influenceWith(s: SixState, seat: Seat, icon: FactionIcon): number {
  const track = TRACK_OF[icon];
  if (!isCommander(seat)) return P(s, seat).influence[track];
  const best = Math.max(...alliesOf(seat).map((a) => P(s, a).influence[track]));
  const own = personalTrack(seat);
  return personalIcon(seat) === icon && own ? Math.max(best, P(s, seat).influence[own]) : best;
}
/** Influence on one track of the board, as a player has it. */
export function trackInfluence(s: SixState, seat: Seat, track: Track): number {
  if (track === 'emperor' || track === 'fremen') return P(s, seat).influence[track];
  if (!isCommander(seat)) return P(s, seat).influence[track];
  return Math.max(...alliesOf(seat).map((a) => P(s, a).influence[track]));
}

export const hooksFor = (s: SixState, seat: Seat): boolean => teamOf(seat) === 'muaddib' && s.hooks;
export function wormAllowed(s: SixState): boolean {
  const c = s.conflict ? CONFLICTS[s.conflict] : undefined;
  if (!c || s.turn?.noDeploy) return false;
  return !(c.at && s.shieldWall);
}
export const spiesOut = (s: SixState, seat: Seat): PostId[] => POST_IDS.filter((p) => s.posts[p]?.includes(seat));
export const unitsOf = (s: SixState, seat: Seat): number => P(s, seat).troops + P(s, seat).worms;
export function strengthOf(s: SixState, seat: Seat): number {
  const p = P(s, seat);
  return p.troops + p.worms === 0 ? 0 : p.troops * 2 + p.worms * 3 + p.swords;
}
export const agentsAt = (s: SixState, space: SpaceId) => s.agents[space] ?? [];
const spiedSpaces = (s: SixState, seat: Seat): SpaceId[] => spiesOut(s, seat).flatMap((p) => spacesAtPost(p));

// ---- Setup --------------------------------------------------------------------------
export const DEFAULT_ALLIES: Record<Seat, LeaderId> = { 2: 'gurney', 4: 'jessica', 1: 'feyd', 5: 'margot' };

function emptyTurn(seat: Seat, kind: Turn['kind'], ally: Seat | null = null): Turn {
  return {
    seat, ally, kind, space: null, token: null, card: null, groups: [], recruited: 0, fromGarrison: 0, deployed: 0,
    deployAsked: 0, deployRecruits: false, noDeploy: false, recalledSpy: false, spiceGained: false, harvested: 0,
    guildDiscarded: false, influenceBonus: 0, persuasion: 0, contractsHeld: [], revealed: [], repeated: false, guildSpies: 0,
  };
}

export function createSixGame(setup: SixSetup): SixState {
  const leaders = SEATS.map((seat): LeaderId => (seat === 0 ? 'muaddib' : seat === 3 ? 'shaddam' : setup.seats[seat]?.leader ?? DEFAULT_ALLIES[seat]!));
  if (new Set(leaders).size !== 6) throw new Error('Each player needs a different leader.');
  const s: SixState = {
    mode: 'six', version: 1, seed: setup.seed >>> 0 || 1, rng: setup.seed >>> 0 || 1, nextId: 1, step: 0, round: 0, phase: 'setup',
    first: 1, active: 3, players: [], agents: {}, posts: {}, bonusSpice: {},
    control: { arrakeen: null, spiceRefinery: null, imperialBasin: null }, shieldWall: true, hooks: false,
    alliances: { greatHouses: null, guild: null, bg: null, fringe: null, emperor: null, fremen: null },
    swordmasterTaken: false, deck: [], row: [], throne: [], prepareTheWay: 8, spiceMustFlow: 10, manipulated: null,
    intrigueDeck: [], intrigueDiscard: [], contractDeck: [], contracts: [], sardaukarContracts: [], conflictDeck: [],
    conflict: null, turn: null, stack: [], prompt: null, passes: 0, log: [], combat: null, final: null,
  };
  const r = rnd(s);
  s.players = SEATS.map((seat): SixPlayer => {
    const leader = leaders[seat]!;
    const commander = isCommander(seat);
    const list = seat === 0 ? MUADDIB_DECK : seat === 3 ? SHADDAM_DECK : leader === 'staban' ? ALLY_DECK.filter((c) => c !== 'diplomacy') : ALLY_DECK;
    return {
      seat, team: teamOf(seat), commander, leader, name: setup.seats[seat]?.name?.trim() || LEADERS[leader].name,
      human: setup.seats[seat]?.human ?? false, vp: commander ? 4 : 1, points: { start: commander ? 4 : 1 }, solari: 0, spice: 0, water: 1,
      deck: shuffleArray(list.map((id) => inst(s, id)), r), hand: [], discard: [], play: [], intrigues: [],
      supply: commander ? 0 : 9, garrison: commander ? 0 : 3, troops: 0, worms: 0, swords: 0, spies: 3,
      agents: commander ? ['left', 'right'] : ['a1', 'a2'], swordmasterSent: false, swordmasterBonus: false, council: false, revealed: false,
      influence: { greatHouses: 0, guild: 0, bg: 0, fringe: 0, emperor: 0, fremen: 0 },
      contracts: [], completed: [], won: [], callToArms: false, feydStep: 0, memories: 0, reverendMother: false,
    };
  });
  s.deck = shuffleArray(IMPERIUM_DECK.map((id) => inst(s, id)), r);
  s.row = s.deck.splice(0, 5);
  s.intrigueDeck = shuffleArray(INTRIGUE_DECK.map((id) => inst(s, id)), r);
  s.contractDeck = shuffleArray(CONTRACT_DECK.map((id) => inst(s, id)), r);
  s.contracts = s.contractDeck.splice(0, 2);
  s.sardaukarContracts = ['sardaukarRecall', 'sardaukarCard'].map((id) => inst(s, id));
  const two = shuffleArray(Object.values(CONFLICTS).filter((c) => c.level === 2).map((c) => c.id), r).slice(0, 5);
  const three = shuffleArray(Object.values(CONFLICTS).filter((c) => c.level === 3).map((c) => c.id), r);
  s.conflictDeck = [...two, ...three];

  // Objectives go to the four Allies. Each team ends with one Desert Mouse and one Crysknife.
  const allies: Seat[] = [1, 2, 4, 5];
  const dealt = shuffleArray(['desertMouse', 'desertMouse4to6p', 'crysknife', 'crysknife4to6p'], r);
  const has = (id: string) => allies[dealt.indexOf(id)]!;
  if (teamOf(has('desertMouse')) === teamOf(has('desertMouse4to6p'))) {
    const giver = has('desertMouse4to6p');
    const taker = ({ 1: 2, 2: 1, 4: 5, 5: 4 } as Record<Seat, Seat>)[giver]!;
    const gi = allies.indexOf(giver);
    const ti = allies.indexOf(taker);
    [dealt[gi], dealt[ti]] = [dealt[ti]!, dealt[gi]!];
    log(s, giver, `Swapped the second Desert Mouse card with ${nameOf(s, taker)}`);
  }
  allies.forEach((seat, i) => P(s, seat).won.push({ id: dealt[i]!, icon: OBJECTIVES[dealt[i]!]!.icon, faceUp: true, objective: true }));
  s.first = has('desertMouse');
  log(s, s.first, 'Got the First Player marker');
  push(s, { t: 'throne', seat: 3 }, { t: 'round', seat: s.first });
  run(s);
  return s;
}

// ---- Machine ------------------------------------------------------------------------
type Handler = (s: SixState, t: Task) => void;
const H: Record<string, Handler> = {};

function run(s: SixState) {
  let guard = 0;
  while (!s.prompt && s.stack.length) {
    if (++guard > 4000) throw new Error('This move does not come to an end. Please choose another one.');
    const t = s.stack.pop()!;
    const h = H[t.t];
    if (!h) throw new Error(`Unknown task ${t.t}`);
    h(s, t);
  }
}

function ask(s: SixState, task: Task, title: string, text: string, options: PromptOption[], kind: Prompt['kind'] = 'choice') {
  if (!options.some((o) => !o.disabled)) return false;
  const opts = [...options];
  // A choice opened from the turn menu can be put back.
  if (task.g && kind === 'choice' || task.g && kind === 'post') opts.push({ id: 'back', label: 'Back', detail: 'Choose something else first' });
  s.prompt = { id: uid(s, 'q'), seat: task.seat, kind, title, text, options: opts, task: { ...task } };
  return true;
}
/** Removes the link to the turn menu once something was committed. */
const commit = (t: Task): Task => {
  const { g: _g, pick: _p, ...rest } = t;
  return rest;
};

const eff = (seat: Seat, e: Eff, from: Partial<Task> = {}): Task => ({ t: 'eff', seat, eff: e, ...from });
const effs = (seat: Seat, list: Eff[], from: Partial<Task> = {}): Task[] => list.map((e) => eff(seat, e, from));

// ---- Cards, resources, units --------------------------------------------------------
function gain(s: SixState, seat: Seat, r: { solari?: number; spice?: number; water?: number }, why = '') {
  const p = P(s, seat);
  const parts: string[] = [];
  if (r.solari) { p.solari += r.solari; parts.push(`${r.solari} Solari`); }
  if (r.spice) {
    p.spice += r.spice;
    parts.push(`${r.spice} spice`);
    if (isTurn(s, seat)) s.turn!.spiceGained = true;
  }
  if (r.water) { p.water += r.water; parts.push(`${r.water} water`); }
  if (parts.length) log(s, seat, `Gained ${parts.join(' and ')}${why ? ` (${why})` : ''}`);
}

function score(s: SixState, seat: Seat, n: number, why: string, kind: PointKind) {
  const p = P(s, seat);
  const before = p.vp;
  p.vp = Math.max(0, before + n);
  // A match from before the list was kept starts it with what it has.
  p.points ??= { before };
  p.points[kind] = (p.points[kind] ?? 0) + p.vp - before;
  log(s, seat, `${n > 0 ? 'Gained' : 'Lost'} ${plural(Math.abs(n), 'point')} (${why})`);
}

function recruit(s: SixState, owner: Seat | null, n: number) {
  if (owner == null) return;
  const p = P(s, owner);
  const got = Math.min(n, p.supply);
  p.supply -= got;
  p.garrison += got;
  if (s.turn && unitSeat(s, s.turn.seat) === owner) s.turn.recruited += got;
  if (got) log(s, owner, `Recruited ${plural(got, 'troop')}`);
  else log(s, owner, 'Had no troops left to recruit');
}

function deploy(s: SixState, owner: Seat, n: number) {
  const p = P(s, owner);
  const k = Math.min(n, p.garrison);
  if (k <= 0) return;
  p.garrison -= k;
  p.troops += k;
  if (s.turn && unitSeat(s, s.turn.seat) === owner) {
    const fresh = Math.min(k, s.turn.recruited);
    s.turn.recruited -= fresh;
    s.turn.fromGarrison += k - fresh;
    s.turn.deployed += k;
  }
  log(s, owner, `Sent ${plural(k, 'troop')} into the fight`);
}

function retreat(s: SixState, owner: Seat, n: number) {
  const p = P(s, owner);
  const k = Math.min(n, p.troops);
  p.troops -= k;
  p.garrison += k;
  if (k) log(s, owner, `Pulled ${plural(k, 'troop')} back from the fight`);
  settleSwords(s, owner);
}
/** Swords are lost once an Ally has revealed and has no units, or whenever combat has started. */
function settleSwords(s: SixState, owner: Seat) {
  const p = P(s, owner);
  if (p.troops + p.worms === 0 && (p.revealed || s.phase === 'combat')) p.swords = 0;
}

function drawCards(s: SixState, seat: Seat, n: number): CardInst[] {
  const p = P(s, seat);
  const got: CardInst[] = [];
  for (let i = 0; i < n; i++) {
    if (!p.deck.length) {
      if (!p.discard.length) break;
      p.deck = shuffleArray(p.discard, rnd(s));
      p.discard = [];
    }
    got.push(p.deck.shift()!);
  }
  return got;
}
function drawEffect(s: SixState, seat: Seat, n: number) {
  const got = drawCards(s, seat, n);
  if (!got.length) return;
  log(s, seat, `Drew ${plural(got.length, 'card')}`);
  // Cards drawn during your Reveal turn are revealed at once.
  if (s.turn?.kind === 'reveal' && isTurn(s, seat)) {
    const before = [...revealedCards(s, seat)];
    const beforePlay = [...P(s, seat).play];
    revealCards(s, seat, got);
    // Cards that count other cards were already resolved, so add what the new ones are worth.
    const has = (id: string, list: CardInst[]) => list.filter((c) => CARDS[c.id]!.reveal.some((e) => e.k === 'sp' && e.id === id)).length;
    for (const c of got) {
      const d = CARDS[c.id]!;
      if (d.factions.includes('E')) addSwords(s, seat, has('perEmperor', before));
      if (givesSwords(d.reveal)) addSwords(s, seat, has('perSwordCard', before));
      if (d.factions.includes('F')) s.turn.persuasion += 2 * has('perFremen', beforePlay.filter((x) => before.includes(x)));
    }
  }
  else P(s, seat).hand.push(...got);
}
function drawIntrigue(s: SixState, seat: Seat, n: number) {
  let k = 0;
  for (let i = 0; i < n; i++) {
    if (!s.intrigueDeck.length) {
      s.intrigueDeck = shuffleArray(s.intrigueDiscard, rnd(s));
      s.intrigueDiscard = [];
    }
    const c = s.intrigueDeck.shift();
    if (!c) break;
    P(s, seat).intrigues.push(c);
    k++;
  }
  if (k) log(s, seat, `Drew ${plural(k, 'Intrigue card')}`);
}

/** Discards a card from hand and queues anything printed for that moment. */
function discardFromHand(s: SixState, seat: Seat, cuid: string) {
  const p = P(s, seat);
  const i = p.hand.findIndex((c) => c.uid === cuid);
  if (i < 0) return;
  const [c] = p.hand.splice(i, 1);
  discarded(s, seat, c!);
}
function discarded(s: SixState, seat: Seat, c: CardInst) {
  P(s, seat).discard.push(c);
  log(s, seat, `Discarded ${cardName(c.id)}`);
  if (isTurn(s, seat) && CARDS[c.id]!.factions.includes('G')) s.turn!.guildDiscarded = true;
  push(s, ...effs(seat, CARDS[c.id]!.whenDiscarded ?? []));
}

/** Removes a card from hand, discard pile or play. Reserve cards go back to their stack. */
function trashCard(s: SixState, seat: Seat, cuid: string): CardInst | null {
  const p = P(s, seat);
  for (const zone of [p.hand, p.discard, p.play]) {
    const i = zone.findIndex((c) => c.uid === cuid);
    if (i < 0) continue;
    const [c] = zone.splice(i, 1);
    if (c!.id === 'prepareTheWay') s.prepareTheWay++;
    if (c!.id === 'theSpiceMustFlow') s.spiceMustFlow++;
    log(s, seat, `Trashed ${cardName(c!.id)}`);
    push(s, ...effs(seat, CARDS[c!.id]!.whenTrashed ?? []));
    return c!;
  }
  return null;
}

// ---- Influence and Alliances --------------------------------------------------------
function moveInfluence(s: SixState, owner: Seat, track: Track, delta: number) {
  const p = P(s, owner);
  const from = p.influence[track];
  const to = Math.max(0, Math.min(6, from + delta));
  if (to === from) {
    if (delta > 0) log(s, owner, `Stayed at the top of the ${TRACK_NAMES[track]} track`);
    return;
  }
  p.influence[track] = to;
  log(s, owner, `${delta > 0 ? 'Gained' : 'Lost'} ${Math.abs(to - from)} Influence with the ${TRACK_NAMES[track]} (now ${to})`);
  const step = delta > 0 ? 1 : -1;
  for (let v = from + step; delta > 0 ? v <= to : v >= to; v += step) {
    if (step > 0) reached(s, owner, track, v);
    else if (v === 1) score(s, owner, -1, `below 2 Influence with the ${TRACK_NAMES[track]}`, 'influence');
  }
  updateAlliance(s, owner, track, delta);
}

function reached(s: SixState, owner: Seat, track: Track, v: number) {
  const p = P(s, owner);
  if (track === 'emperor' || track === 'fremen') {
    const team = [owner, ...teammatesOf(owner)];
    if (v === 1) team.forEach((m) => gain(s, m, track === 'emperor' ? { solari: 1 } : { spice: 1 }, `${TRACK_NAMES[track]} track`));
    if (v === 2) score(s, owner, 1, `2 Influence with the ${TRACK_NAMES[track]}`, 'influence');
    if (v === 3) {
      if (track === 'fremen') team.forEach((m) => gain(s, m, { water: 1 }, 'Fremen track'));
      else push(s, ...team.map((m) => eff(m, { k: 'spy' }, { src: 'Emperor track' })));
    }
    return;
  }
  if (v === 2) {
    score(s, owner, 1, `2 Influence with the ${TRACK_NAMES[track]}`, 'influence');
    if (track === 'bg' && p.leader === 'margot') gain(s, owner, { spice: 2 }, 'Loyalty');
    if (track === 'greatHouses' && p.leader === 'irulan') drawIntrigue(s, owner, 1);
  }
  if (v === 4) {
    if (track === 'greatHouses') recruit(s, owner, 2);
    if (track === 'guild') gain(s, owner, { solari: 3 }, 'Spacing Guild track');
    if (track === 'bg') drawIntrigue(s, owner, 1);
    if (track === 'fringe') push(s, eff(owner, { k: 'spy' }, { src: 'Fringe Worlds track' }));
  }
}

function setAlliance(s: SixState, track: Track, to: Seat | null) {
  const from = s.alliances[track];
  if (from === to) return;
  s.alliances[track] = to;
  if (from != null) score(s, from, -1, `lost the Alliance with the ${TRACK_NAMES[track]}`, 'alliance');
  if (to != null) score(s, to, 1, `Alliance with the ${TRACK_NAMES[track]}`, 'alliance');
}
function updateAlliance(s: SixState, mover: Seat, track: Track, delta: number) {
  const holder = s.alliances[track];
  const v = P(s, mover).influence[track];
  if (delta > 0) {
    if (holder == null ? v >= 4 : holder !== mover && v > P(s, holder).influence[track]) setAlliance(s, track, mover);
    return;
  }
  if (holder !== mover) return;
  const others = [1, 2, 3, 4, 5].map((d) => (mover + d) % 6).filter((o) => !isCommander(o));
  const best = Math.max(...others.map((o) => P(s, o).influence[track]));
  if (best >= 4 && best > v) {
    const tied = others.filter((o) => P(s, o).influence[track] === best);
    if (tied.length === 1) setAlliance(s, track, tied[0]!);
    else push(s, { t: 'passAlliance', seat: mover, x: track, seats: tied });
  } else if (v < 4) setAlliance(s, track, null);
}
H.passAlliance = (s, t) => {
  if (t.pick) return setAlliance(s, t.x as Track, Number(t.pick));
  ask(s, t, `Alliance with the ${TRACK_NAMES[t.x as Track]}`, 'You lost the Alliance, and several players are tied for it. Who gets it?', t.seats!.map((o) => ({ id: String(o), label: nameOf(s, o), seat: o })));
};

interface TrackPick { track: Track; owner: Seat }
/** Which cubes an effect with this icon may move for `seat`. */
function trackPicks(s: SixState, seat: Seat, icon: FactionIcon | 'any'): TrackPick[] {
  const owner = unitSeat(s, seat);
  const out: TrackPick[] = [];
  const icons: FactionIcon[] = icon === 'any' ? ['E', 'G', 'B', 'F'] : [icon];
  for (const i of icons) if (owner != null) out.push({ track: TRACK_OF[i], owner });
  const own = personalTrack(seat);
  if (own && icons.includes(personalIcon(seat)!)) out.push({ track: own, owner: seat });
  return out;
}
/** The bonuses printed on the tracks, besides the points. */
const TRACK_BONUS: Record<Track, Record<number, string>> = {
  greatHouses: { 4: 'recruit 2 troops' }, guild: { 4: 'gain 3 Solari' }, bg: { 4: 'draw an Intrigue card' }, fringe: { 4: 'place a Spy' },
  emperor: { 1: '1 Solari for each of your team', 3: 'a Spy for each of your team' }, fremen: { 1: '1 spice for each of your team', 3: '1 water for each of your team' },
};
/** "1 → 2: 1 point": what steps on a track are worth. */
function stepText(s: SixState, owner: Seat, track: Track, delta: number): string {
  const from = P(s, owner).influence[track];
  const to = Math.max(0, Math.min(6, from + delta));
  const holder = s.alliances[track];
  const best = Math.max(...SEATS.filter((o) => o !== owner && !isCommander(o)).map((o) => P(s, o).influence[track]));
  const worth: string[] = [];
  if (from < 2 && to >= 2) worth.push('1 point');
  for (let v = from + 1; v <= to; v++) if (TRACK_BONUS[track][v]) worth.push(TRACK_BONUS[track][v]!);
  if (to >= 4 && delta > 0 && holder !== owner && (holder == null || to > P(s, holder).influence[track])) worth.push(holder == null ? 'the Alliance, 1 point' : `the Alliance from ${nameOf(s, holder)}, 1 point`);
  if (from >= 2 && to < 2) worth.push('lose 1 point');
  if (delta < 0 && holder === owner && (to < 4 || best > to)) worth.push('lose the Alliance and 1 point');
  return `${from} → ${to}${worth.length ? `: ${worth.join(', ')}` : ''}`;
}
const trackOption = (s: SixState, p: TrackPick, delta: number, actor: Seat): PromptOption => {
  const v = P(s, p.owner).influence[p.track];
  return {
    id: `${p.track}:${p.owner}`, track: p.track,
    label: TRACK_NAMES[p.track],
    detail: `${p.owner === actor ? '' : `${nameOf(s, p.owner)}: `}${stepText(s, p.owner, p.track, delta)}`,
    ...(delta < 0 && v < 1 ? { disabled: 'No Influence to lose' } : {}),
    ...(delta > 0 && v >= 6 ? { disabled: 'Already at the top' } : {}),
  };
};

// ---- Conditions and costs -----------------------------------------------------------
export function condMet(s: SixState, seat: Seat, c: Cond, cuid?: string): boolean {
  const p = P(s, seat);
  const own = unitSeat(s, seat);
  const t = isTurn(s, seat) ? s.turn : null;
  const inPlay = (f: FactionIcon) => p.play.some((x) => x.uid !== cuid && CARDS[x.id]!.factions.includes(f));
  if (c.inf && influenceWith(s, seat, c.inf[0]) < c.inf[1]) return false;
  if (c.alliance && !hasAlliance(s, seat, c.alliance)) return false;
  if (c.anyAlliance && !TRACKS.some((x) => s.alliances[x] === seat)) return false;
  if (c.bond && !inPlay('F')) return false;
  if (c.otherInPlay && !inPlay(c.otherInPlay)) return false;
  if (c.maker && !(t?.space && SPACES[t.space].maker)) return false;
  if (c.factionSpace && !(t?.space && SPACES[t.space].track)) return false;
  if (c.recalledSpy && !t?.recalledSpy) return false;
  if (c.spiesOut && spiesOut(s, seat).length < c.spiesOut) return false;
  if (c.council && !p.council) return false;
  if (c.noCouncil && p.council) return false;
  if (c.swordmaster && !p.swordmasterBonus) return false;
  if (c.contracts && p.completed.length < c.contracts) return false;
  if (c.units && (own == null || unitsOf(s, own) < c.units)) return false;
  if (c.worm && (own == null || P(s, own).worms < 1)) return false;
  if (c.makerSpied && !spiedSpaces(s, seat).some((x) => SPACES[x].maker)) return false;
  if (c.spiceGained && !t?.spiceGained) return false;
  if (c.guildDiscarded && !t?.guildDiscarded) return false;
  if (c.strength && (own == null || strengthOf(s, own) < c.strength)) return false;
  if (c.hooks && !hooksFor(s, seat)) return false;
  if (c.wormAllowed && !wormAllowed(s)) return false;
  return true;
}
export function hasAlliance(s: SixState, seat: Seat, icon: FactionIcon): boolean {
  if (s.alliances[TRACK_OF[icon]] === seat) return true;
  const own = personalTrack(seat);
  return personalIcon(seat) === icon && !!own && s.alliances[own] === seat;
}

const emperorInPlay = (s: SixState, seat: Seat, cuid?: string) => P(s, seat).play.filter((c) => c.uid !== cuid && CARDS[c.id]!.factions.includes('E'));
const emperorInHand = (s: SixState, seat: Seat) => P(s, seat).hand.filter((c) => CARDS[c.id]!.factions.includes('E'));

/** Null when the cost can be paid, otherwise the reason it can't. */
export function cantPay(s: SixState, seat: Seat, c: Cost, cuid?: string): string | null {
  const p = P(s, seat);
  const own = unitSeat(s, seat);
  if (c.solari && p.solari < c.solari) return `Needs ${c.solari} Solari`;
  if (c.spice && p.spice < c.spice) return `Needs ${c.spice} spice`;
  if (c.water && p.water < c.water) return `Needs ${c.water} water`;
  if (c.discard && p.hand.length < c.discard) return `Needs ${plural(c.discard, 'card')} in hand`;
  if (c.trashIntrigue && p.intrigues.length < c.trashIntrigue) return 'Needs an Intrigue card';
  if (c.loseInfluence && trackPicks(s, seat, 'any').reduce((n, x) => n + P(s, x.owner).influence[x.track], 0) < c.loseInfluence) return `Needs ${c.loseInfluence} Influence to lose`;
  if (c.recallSpies && spiesOut(s, seat).length < c.recallSpies) return `Needs ${plural(c.recallSpies, 'Spy', 'Spies')} on the board`;
  if (c.retreat && (own == null || P(s, own).troops < c.retreat)) return `Needs ${c.retreat} troops in the fight`;
  if (c.retreatUpTo && (own == null || P(s, own).troops < 1)) return 'Needs a troop in the fight';
  if (c.trashEmperorInPlay && !emperorInPlay(s, seat, cuid).length) return 'Needs another Emperor card in play';
  if (c.trashEmperorFromHand && !emperorInHand(s, seat).length) return 'Needs an Emperor card in hand';
  return null;
}
/** Queues the parts of a cost that need choices, after taking the fixed parts. */
function payCost(s: SixState, seat: Seat, c: Cost, cuid?: string) {
  const p = P(s, seat);
  p.solari -= c.solari ?? 0;
  p.spice -= c.spice ?? 0;
  p.water -= c.water ?? 0;
  const paid = costText({ solari: c.solari, spice: c.spice, water: c.water });
  if (paid) log(s, seat, `Paid ${paid}`);
  const own = unitSeat(s, seat);
  if (c.retreat && own != null) retreat(s, own, c.retreat);
  const q: Task[] = [];
  for (let i = 0; i < (c.discard ?? 0); i++) q.push({ t: 'discard', seat });
  for (let i = 0; i < (c.trashIntrigue ?? 0); i++) q.push({ t: 'trashIntrigue', seat });
  for (let i = 0; i < (c.loseInfluence ?? 0); i++) q.push({ t: 'loseInfluence', seat });
  for (let i = 0; i < (c.recallSpies ?? 0); i++) q.push({ t: 'recallSpy', seat });
  if (c.retreatUpTo) q.push({ t: 'retreatN', seat, nums: [1, c.retreatUpTo] });
  if (c.trashEmperorInPlay) q.push({ t: 'trashFrom', seat, x: 'emperorPlay', uid: cuid });
  if (c.trashEmperorFromHand) q.push({ t: 'trashFrom', seat, x: 'emperorHand', uid: cuid });
  push(s, ...q);
}

const cardOptions = (cards: CardInst[]): PromptOption[] => cards.map((c) => ({ id: c.uid, label: cardName(c.id), card: c.id }));

H.discard = (s, t) => {
  const p = P(s, t.seat);
  if (t.pick) return discardFromHand(s, t.seat, t.pick);
  if (p.hand.length === 1) return discardFromHand(s, t.seat, p.hand[0]!.uid);
  const by = s.turn && s.turn.seat !== t.seat && t.src ? `${nameOf(s, s.turn.seat)} used ${t.src}: each opponent discards a card. ` : '';
  ask(s, t, 'Discard a card', `${by}It comes back when you shuffle.`, cardOptions(p.hand));
};
H.trashIntrigue = (s, t) => {
  const p = P(s, t.seat);
  if (t.pick) {
    const i = p.intrigues.findIndex((c) => c.uid === t.pick);
    const [c] = p.intrigues.splice(i, 1);
    log(s, t.seat, `Trashed the Intrigue card ${cardName(c!.id)}`);
    return;
  }
  ask(s, t, 'Trash an Intrigue card', 'It leaves the game.', p.intrigues.map((c) => ({ id: c.uid, label: cardName(c.id), intrigue: c.id })));
};
H.loseInfluence = (s, t) => {
  if (t.pick) {
    const [track, owner] = t.pick.split(':');
    return moveInfluence(s, Number(owner), track as Track, -1);
  }
  ask(s, t, 'Lose 1 Influence', 'On which track?', trackPicks(s, t.seat, 'any').map((x) => trackOption(s, x, -1, t.seat)));
};
H.recallSpy = (s, t) => {
  if (t.pick) return recallSpyFrom(s, t.seat, t.pick as PostId);
  const out = spiesOut(s, t.seat);
  if (out.length === 1) return recallSpyFrom(s, t.seat, out[0]!);
  ask(s, t, 'Take back a Spy', 'Which one?', postOptions(out), 'post');
};
const postOptions = (posts: PostId[]): PromptOption[] => posts.map((p) => {
  const label = POST_NAMES[p];
  const detail = spacesAtPost(p).map((x) => SPACES[x].name).join(', ');
  return { id: p, label, post: p, ...(detail && detail !== label ? { detail } : {}) };
});
function recallSpyFrom(s: SixState, seat: Seat, post: PostId) {
  const list = s.posts[post] ?? [];
  const i = list.indexOf(seat);
  if (i < 0) return;
  list.splice(i, 1);
  s.posts[post] = list;
  P(s, seat).spies++;
  if (isTurn(s, seat)) s.turn!.recalledSpy = true;
  log(s, seat, `Took back a Spy from ${POST_NAMES[post]}`);
}
H.retreatN = (s, t) => {
  const own = unitSeat(s, t.seat);
  if (own == null) return;
  if (t.pick) return retreat(s, own, Number(t.pick));
  const [lo, hi] = t.nums!;
  const max = Math.min(hi!, P(s, own).troops);
  ask(s, t, 'Pull troops back', 'How many troops leave the fight? They go back to the garrison.', range(lo!, max).map((n) => ({ id: String(n), label: plural(n, 'troop') })));
};
const range = (a: number, b: number) => Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i);
H.trashFrom = (s, t) => {
  if (t.pick) {
    trashCard(s, t.seat, t.pick);
    return;
  }
  const list = t.x === 'emperorPlay' ? emperorInPlay(s, t.seat, t.uid) : emperorInHand(s, t.seat);
  ask(s, t, 'Trash an Emperor card', `${t.x === 'emperorPlay' ? 'Another Emperor card you have in play' : 'An Emperor card from your hand'}. It leaves the game.`, cardOptions(list));
};

// ---- Effects ------------------------------------------------------------------------
H.eff = (s, t) => {
  const e = t.eff!;
  const seat = t.seat;
  const own = unitSeat(s, seat);
  const src = t.src ?? '';
  switch (e.k) {
    case 'gain': return gain(s, seat, e, src);
    case 'troops': return recruit(s, own, e.n);
    case 'draw': return drawEffect(s, seat, e.n);
    case 'intrigue': return drawIntrigue(s, seat, e.n);
    case 'vp': {
      const prize = s.phase === 'combat' && s.combat && src.startsWith(CONFLICTS[s.combat.conflict]!.name);
      return score(s, seat, e.n, src || 'card effect', prize ? 'fight' : src === cardName('theSpiceMustFlow') ? 'spice' : 'card');
    }
    case 'persuasion': if (s.turn) s.turn.persuasion += e.n; return;
    case 'swords': {
      if (own == null) return;
      P(s, own).swords += e.n;
      log(s, own, `Added ${plural(e.n, 'sword')}`);
      return;
    }
    case 'influence': {
      if (t.pick) {
        const [track, owner] = t.pick.split(':');
        return moveInfluence(s, Number(owner), track as Track, e.n ?? 1);
      }
      const picks = trackPicks(s, seat, e.f);
      if (!picks.length) return;
      if (picks.length === 1) return moveInfluence(s, picks[0]!.owner, picks[0]!.track, e.n ?? 1);
      ask(s, t, `Gain ${e.n ?? 1} Influence`, `${src ? `${src}. ` : ''}On which track?`, picks.map((x) => trackOption(s, x, e.n ?? 1, seat)));
      return;
    }
    case 'influencePick': {
      const list = t.list ?? [];
      if (t.pick) {
        const chosen = [...list, t.pick];
        if (chosen.length < e.count) return push(s, { ...commit(t), list: chosen });
        return push(s, ...chosen.map((f) => eff(seat, { k: 'influence', f: f as FactionIcon }, { src })));
      }
      const opts = e.of.filter((f) => !list.includes(f)).map((f): PromptOption => {
        const picks = trackPicks(s, seat, f);
        return { id: f, label: picks.map((x) => TRACK_NAMES[x.track]).join(' or ') || ICON_NAMES[f], track: TRACK_OF[f], detail: picks.length === 1 ? stepText(s, picks[0]!.owner, picks[0]!.track, 1) : undefined };
      });
      ask(s, t, e.count === 1 ? 'Gain 1 Influence' : `Choose ${e.count} Factions (${list.length + 1} of ${e.count})`, `${src ? `${src}. ` : ''}${e.count === 1 ? 'With which Faction?' : 'You gain 1 Influence with each of them.'}`, opts);
      return;
    }
    case 'spy': return placeSpy(s, t);
    case 'trash': {
      if (t.pick === 'skip') return;
      if (t.pick) { trashCard(s, seat, t.pick); return; }
      const opts = trashOptions(s, seat);
      if (opts.length) ask(s, t, 'Trash a card', 'It leaves the game, so you draw your better cards more often. You may keep them all.', [...opts, { id: 'skip', label: 'Keep them all' }]);
      return;
    }
    case 'trashSelf': if (t.uid) trashCard(s, seat, t.uid); return;
    case 'contract': return takeContract(s, t);
    case 'reinforce': return reinforce(s, t);
    case 'trade': return push(s, { ...t, t: 'trade' });
    case 'recallAgent': return recallAgent(s, t);
    case 'worm': {
      if (own == null || !wormAllowed(s)) return log(s, seat, 'Could not summon a sandworm');
      P(s, own).worms += e.n;
      if (s.turn && unitSeat(s, s.turn.seat) === own) s.turn.deployed += e.n;
      return log(s, own, `Summoned ${plural(e.n, 'sandworm')} into the fight`);
    }
    case 'wall': {
      if (!s.shieldWall) return;
      if (t.pick === 'yes') {
        s.shieldWall = false;
        return log(s, seat, 'Removed the Shield Wall');
      }
      if (t.pick === 'no') return;
      ask(s, t, 'Remove the Shield Wall?', 'It keeps sandworms out of the fights for Arrakeen, Spice Refinery and Imperial Basin. Once removed, it is gone for the rest of the game.', [{ id: 'yes', label: 'Remove it' }, { id: 'no', label: 'Leave it' }]);
      return;
    }
    case 'control': {
      s.control[e.at] = seat;
      return log(s, seat, `Took control of ${SPACES[e.at].name}`);
    }
    case 'if': {
      if (condMet(s, seat, e.c, t.uid)) push(s, ...effs(seat, e.e, { uid: t.uid, src }));
      return;
    }
    case 'pay': {
      const why = cantPay(s, seat, e.cost, t.uid);
      if (t.pick === 'yes' && !why) {
        push(s, ...effs(seat, e.e, { uid: t.uid, src }));
        return payCost(s, seat, e.cost, t.uid);
      }
      if (t.pick || why) return;
      ask(s, t, `${effsText(e.e)}?`, `${src ? `${src}. ` : ''}For this you ${small(payText(e.cost))}.`, [
        { id: 'yes', label: payText(e.cost), detail: effsText(e.e) },
        { id: 'no', label: e.cost.solari || e.cost.spice || e.cost.water ? "Don't pay" : 'No, thanks' },
      ]);
      return;
    }
    case 'or': {
      const why = e.o.map((o) => (o.c && !condMet(s, seat, o.c, t.uid) ? `Needs ${condText(o.c)}` : o.cost ? cantPay(s, seat, o.cost, t.uid) : null));
      if (t.pick === 'no') return;
      if (t.pick) {
        const o = e.o[Number(t.pick)]!;
        push(s, ...effs(seat, o.e, { uid: t.uid, src }));
        if (o.cost) payCost(s, seat, o.cost, t.uid);
        return;
      }
      const opts = e.o.map((o, i): PromptOption => ({ id: String(i), label: effsText(o.e), detail: o.cost ? payText(o.cost) : undefined, ...(why[i] ? { disabled: why[i]! } : {}) }));
      if (e.o.every((o) => o.cost)) opts.push({ id: 'no', label: 'Do neither' });
      ask(s, t, 'Choose one', src, opts);
      return;
    }
    case 'sp': {
      const h = SP[e.id];
      if (!h) throw new Error(`Unknown effect ${e.id}`);
      return h(s, t);
    }
  }
};

/** The cards somebody may trash, the starting cards first: those are the ones to get rid of. */
const trashOptions = (s: SixState, seat: Seat): PromptOption[] => {
  const p = P(s, seat);
  const zone = (list: CardInst[], where: string) => cardOptions(list).map((o) => ({ ...o, detail: where }));
  return [...zone(p.hand, 'In your hand'), ...zone(p.discard, 'In your discard pile'), ...zone(p.play, 'Played this round')]
    .sort((a, b) => CARDS[a.card!]!.cost - CARDS[b.card!]!.cost);
};

function placeSpy(s: SixState, t: Task) {
  const e = t.eff as Extract<Eff, { k: 'spy' }>;
  const seat = t.seat;
  const p = P(s, seat);
  if (t.pick === 'skip') return;
  const turnPosts = isTurn(s, seat) && s.turn!.space ? SPACES[s.turn!.space].posts : [];
  const open = e.share === 'space'
    ? turnPosts.filter((x) => !(s.posts[x] ?? []).includes(seat))
    : POST_IDS.filter((x) => (!e.on || e.on.includes(x)) && (e.share === 'any' ? !(s.posts[x] ?? []).includes(seat) : !(s.posts[x] ?? []).length));
  if (p.spies === 0) {
    if (t.pick) {
      recallSpyFrom(s, seat, t.pick as PostId);
      return push(s, commit(t));
    }
    const out = spiesOut(s, seat);
    if (!out.length || !POST_IDS.length) return;
    ask(s, t, 'Take back a Spy first?', 'All your Spies are on the board. Take one back to place it somewhere else.', [...postOptions(out), { id: 'skip', label: 'Leave them', detail: 'Place no Spy' }], 'post');
    return;
  }
  if (t.pick) {
    const post = t.pick as PostId;
    s.posts[post] = [...(s.posts[post] ?? []), seat];
    p.spies--;
    log(s, seat, `Placed a Spy at ${POST_NAMES[post]}`);
    if (t.x === 'staban') push(s, { t: 'stabanSpy', seat, x: post });
    return;
  }
  if (!open.length) return log(s, seat, 'Had no free place for a Spy');
  ask(s, t, 'Place a Spy', `Tap a glowing circle${e.onText ? ` (${e.onText})` : ''}. Take the Spy back later to enter a space that is taken, or to draw a card.`, [...postOptions(open), { id: 'skip', label: 'Place no Spy' }], 'post');
}

// Contracts
function refillContracts(s: SixState) {
  while (s.contracts.length < 2 && s.contractDeck.length) s.contracts.push(s.contractDeck.shift()!);
}
function giveContract(s: SixState, seat: Seat, c: CardInst) {
  P(s, seat).contracts.push(c);
  log(s, seat, `Took the contract ${CONTRACTS[c.id]!.name}`);
  if (CONTRACTS[c.id]!.immediate) completeContract(s, seat, c.uid);
}
function completeContract(s: SixState, seat: Seat, cuid: string) {
  const p = P(s, seat);
  const i = p.contracts.findIndex((c) => c.uid === cuid);
  if (i < 0) return;
  const [c] = p.contracts.splice(i, 1);
  p.completed.push(c!);
  log(s, seat, `Completed the contract ${CONTRACTS[c!.id]!.name}`);
  push(s, ...effs(seat, CONTRACTS[c!.id]!.reward, { src: `Contract: ${CONTRACTS[c!.id]!.name}` }));
}
function takeContract(s: SixState, t: Task) {
  const extra = t.seat === 3 ? s.sardaukarContracts : [];
  if (t.pick === 'solari') return gain(s, t.seat, { solari: 2 }, 'no contracts left');
  if (t.pick) {
    for (const zone of [s.contracts, s.sardaukarContracts]) {
      const i = zone.findIndex((c) => c.uid === t.pick);
      if (i < 0) continue;
      const [c] = zone.splice(i, 1);
      refillContracts(s);
      return giveContract(s, t.seat, c!);
    }
    return;
  }
  if (!s.contracts.length && !extra.length) return gain(s, t.seat, { solari: 2 }, 'no contracts left');
  const opts = [...s.contracts, ...extra].map((c): PromptOption => ({ id: c.uid, label: CONTRACTS[c.id]!.name, contract: c.id, detail: contractText(c.id) }));
  if (!s.contracts.length) opts.push({ id: 'solari', label: 'Gain 2 Solari', detail: 'No other contracts are left' });
  ask(s, t, 'Take a contract', 'Do what it says in a later turn, and you get its reward.', opts);
}

// Reinforce: three troops between the two Allies, who may each deploy theirs.
function reinforce(s: SixState, t: Task) {
  const [a, b] = alliesOf(t.seat);
  if (t.pick) {
    const n = Number(t.pick);
    const parts: [Seat, number][] = [[a, n], [b, 3 - n]];
    for (const [who, k] of parts) if (k) {
      const before = P(s, who).garrison;
      const was = s.turn?.recruited ?? 0;
      recruit(s, who, k);
      const got = P(s, who).garrison - before;
      // These troops are offered for deployment right away, not through the space.
      if (s.turn) s.turn.recruited = was;
      if (got) push(s, { t: 'reinforceDeploy', seat: who, n: got });
    }
    return;
  }
  ask(s, t, 'Reinforce', 'Share out three troops between the two Allies of your team. Each of them may send theirs into the fight at once.', [3, 2, 1, 0].map((n) => ({
    id: String(n), label: `${nameOf(s, a)} ${n}, ${nameOf(s, b)} ${3 - n}`, detail: `Left in their supplies: ${P(s, a).supply} and ${P(s, b).supply}`,
  })));
}
H.reinforceDeploy = (s, t) => {
  if (t.pick) {
    const n = Number(t.pick);
    if (n && s.turn && unitSeat(s, s.turn.seat) === t.seat) s.turn.recruited += n;
    return deploy(s, t.seat, n);
  }
  if (s.turn?.noDeploy) return;
  ask(s, t, 'Send troops into the fight?', deployText(t.n!), range(0, t.n!).reverse().map((n) => deployOption(s, t.seat, n)));
};
const deployText = (n: number) => `Up to ${plural(n, 'troop')} can go now. Troops you send are used up after the fight.`;
const deployOption = (s: SixState, seat: Seat, n: number): PromptOption => {
  const p = P(s, seat);
  const strength = p.troops + n + p.worms ? (p.troops + n) * 2 + p.worms * 3 + p.swords : 0;
  return { id: String(n), label: n ? `Send ${plural(n, 'troop')}` : 'Send none', detail: `Strength ${strength}` };
};

// Trade: one type of good each way, or nothing.
const GOODS = ['solari', 'spice', 'water'] as const;
type Good = (typeof GOODS)[number];
H.trade = (s, t) => {
  const mates = teammatesOf(t.seat);
  if (t.pick) return push(s, { t: 'tradeGive', seat: t.seat, seats: [t.seat, Number(t.pick)], list: [] });
  ask(s, t, 'Trade', 'With whom? Each of you may give the other any amount of one thing.', mates.map((m) => {
    const p = P(s, m);
    return { id: String(m), seat: m, label: nameOf(s, m), detail: `${p.solari} Solari, ${p.spice} spice, ${p.water} water, ${p.intrigues.length} Intrigue` };
  }));
};
/** `list` collects the gifts: "solari:3" or "intrigue:uid,uid", one entry per trader. */
H.tradeGive = (s, t) => {
  const [a, b] = t.seats as [Seat, Seat];
  const done = t.list!;
  if (done.length === 2) {
    applyGift(s, a, b, done[0]!);
    applyGift(s, b, a, done[1]!);
    return;
  }
  const giver = done.length === 0 ? a : b;
  const to = giver === a ? b : a;
  const p = P(s, giver);
  const next = (gift: string) => push(s, { ...commit(t), seat: giver === a ? b : a, list: [...done, gift], x: undefined, uid: undefined });
  const other = done.length ? ` ${nameOf(s, to)} offers ${giftText(s, to, done[0]!)}.` : '';
  if (!t.x) {
    if (t.pick === 'none') return next('none');
    if (t.pick) return push(s, { ...commit(t), seat: giver, x: t.pick });
    ask(s, { ...t, seat: giver }, `Trade with ${nameOf(s, to)}`, `What will you give?${other}`, [
      ...GOODS.map((g): PromptOption => ({ id: g, label: `Give ${g === 'solari' ? 'Solari' : g}`, detail: `You have ${p[g]}`, ...(p[g] ? {} : { disabled: 'You have none' }) })),
      { id: 'intrigue', label: 'Give Intrigue cards', detail: `You have ${p.intrigues.length}`, ...(p.intrigues.length ? {} : { disabled: 'You have none' }) },
      { id: 'none', label: 'Give nothing' },
    ]);
    return;
  }
  if (t.x === 'intrigue') {
    const chosen = (t.uid ?? '').split(',').filter(Boolean);
    if (t.pick === 'done') return next(`intrigue:${chosen.join(',')}`);
    if (t.pick) {
      chosen.push(t.pick);
      if (chosen.length === p.intrigues.length) return next(`intrigue:${chosen.join(',')}`);
      return push(s, { ...commit(t), uid: chosen.join(',') });
    }
    const opts = p.intrigues.filter((c) => !chosen.includes(c.uid)).map((c): PromptOption => ({ id: c.uid, label: cardName(c.id), intrigue: c.id }));
    if (chosen.length) opts.push({ id: 'done', label: `Give ${chosen.length} card${chosen.length === 1 ? '' : 's'}` });
    ask(s, { ...t, seat: giver }, 'Give Intrigue cards', `To ${nameOf(s, to)}. Chosen: ${chosen.length}.`, opts);
    return;
  }
  const good = t.x as Good;
  if (t.pick) return next(`${good}:${t.pick}`);
  ask(s, { ...t, seat: giver }, `Give ${good === 'solari' ? 'Solari' : good}`, `To ${nameOf(s, to)}.`, range(1, p[good]).map((n) => ({ id: String(n), label: String(n) })));
};
const giftText = (s: SixState, seat: Seat, gift: string): string => {
  const [k, v] = gift.split(':');
  if (k === 'none') return 'nothing';
  if (k === 'intrigue') return `${v!.split(',').length} Intrigue card${v!.includes(',') ? 's' : ''}`;
  void seat; void s;
  return `${v} ${k === 'solari' ? 'Solari' : k}`;
};
function applyGift(s: SixState, from: Seat, to: Seat, gift: string) {
  const [k, v] = gift.split(':');
  if (k === 'intrigue') {
    for (const id of v!.split(',')) {
      const i = P(s, from).intrigues.findIndex((c) => c.uid === id);
      if (i >= 0) P(s, to).intrigues.push(...P(s, from).intrigues.splice(i, 1));
    }
  } else if (k !== 'none') {
    P(s, from)[k as Good] -= Number(v);
    P(s, to)[k as Good] += Number(v);
    if (k === 'spice' && isTurn(s, to)) s.turn!.spiceGained = true;
  }
  log(s, from, `Gave ${nameOf(s, to)} ${giftText(s, from, gift)}`);
}

function otherAgents(s: SixState, seat: Seat): { space: SpaceId; token: AgentToken }[] {
  return SPACE_IDS.flatMap((space) => agentsAt(s, space)
    .filter((a) => a.seat === seat && !(isTurn(s, seat) && s.turn!.space === space && s.turn!.token === a.token))
    .map((a) => ({ space, token: a.token })));
}
function recallAgent(s: SixState, t: Task) {
  const list = otherAgents(s, t.seat);
  if (!list.length) return;
  const choice = t.pick ? list.find((a) => `${a.space}:${a.token}` === t.pick) : list.length === 1 && !t.g ? list[0] : undefined;
  if (choice) {
    s.agents[choice.space] = agentsAt(s, choice.space).filter((a) => !(a.seat === t.seat && a.token === choice.token));
    P(s, t.seat).agents.push(choice.token);
    return log(s, t.seat, `Took back an Agent from ${SPACES[choice.space].name}`);
  }
  ask(s, t, 'Take back an Agent', 'You can send it again this round.', list.map((a) => ({ id: `${a.space}:${a.token}`, label: SPACES[a.space].name, detail: TOKEN_NAMES[a.token], space: a.space })));
}

// ---- One-off effects ----------------------------------------------------------------
const SP: Record<string, Handler> = {};
const yesNo = (s: SixState, t: Task, title: string, text: string, yes: string, no = 'No') => ask(s, t, title, text, [{ id: 'yes', label: yes }, { id: 'no', label: no }]);

SP.spaceInfluence = (s, t) => {
  const track = t.x as Track;
  const n = 1 + (s.turn?.influenceBonus ?? 0);
  const owner = track === 'emperor' || track === 'fremen' ? t.seat : unitSeat(s, t.seat);
  if (owner != null) moveInfluence(s, owner, track, n);
};
SP.secrets = (s, t) => {
  for (const o of opponentsFrom(t.seat)) {
    const hand = P(s, o).intrigues;
    if (hand.length < 4) continue;
    const [c] = hand.splice(Math.floor(nextStateRandom(s) * hand.length), 1);
    P(s, t.seat).intrigues.push(c!);
    log(s, t.seat, `Took an Intrigue card from ${nameOf(s, o)}`);
  }
};
SP.council = (s, t) => {
  const p = P(s, t.seat);
  if (!p.council) {
    p.council = true;
    return log(s, t.seat, 'Took a seat on the High Council');
  }
  push(s, ...effs(t.seat, [{ k: 'gain', spice: 2 }, { k: 'intrigue', n: 1 }, { k: 'troops', n: 3 }], { src: 'High Council' }));
};
SP.takeCouncil = (s, t) => {
  P(s, t.seat).council = true;
  log(s, t.seat, 'Took a seat on the High Council');
};
SP.swordmaster = (s, t) => {
  const p = P(s, t.seat);
  p.swordmasterBonus = true;
  p.agents.push('sm');
  s.swordmasterTaken = true;
  log(s, t.seat, 'Got the Swordmaster');
};
SP.assembly = () => undefined;
SP.hooks = (s, t) => {
  if (teamOf(t.seat) === 'shaddam') return log(s, t.seat, 'Could not take Maker Hooks');
  if (!s.hooks) {
    s.hooks = true;
    log(s, t.seat, "Took Maker Hooks for both of Muad'Dib's Allies");
  }
};
const harvest = (base: number, bonus: boolean): Handler => (s, t) => {
  const space = s.turn?.space;
  if (!space || !s.turn) return;
  let n = base;
  if (bonus) {
    n += s.bonusSpice[space] ?? 0;
    s.bonusSpice[space] = 0;
  }
  if (!n) return;
  s.turn.harvested += n;
  gain(s, t.seat, { spice: n }, SPACES[space].name);
};
SP.harvest0 = harvest(0, true);
SP.harvest1 = harvest(1, true);
SP.harvest2 = harvest(2, true);
SP.harvested2 = harvest(2, false);
SP.harvested4 = harvest(4, false);

SP.contractDone = (s, t) => completeContract(s, t.seat, t.uid!);

/** Commander: this resource or that one, and the activated Ally gains the other. */
const split = (a: { water?: number; solari?: number; spice?: number }, b: { water?: number; solari?: number; spice?: number }): Handler => (s, t) => {
  const ally = unitSeat(s, t.seat);
  const text = (r: typeof a) => effText({ k: 'gain', ...r }).replace('Gain ', '');
  if (t.pick) {
    const mine = t.pick === 'a' ? a : b;
    gain(s, t.seat, mine, t.src);
    if (ally != null) gain(s, ally, t.pick === 'a' ? b : a, t.src);
    return;
  }
  const who = ally != null ? nameOf(s, ally) : 'your Ally';
  ask(s, t, 'What do you take?', `${who} gets the other one.`, [{ id: 'a', label: `You gain ${text(a)}`, detail: `${who} gains ${text(b)}` }, { id: 'b', label: `You gain ${text(b)}`, detail: `${who} gains ${text(a)}` }]);
};
SP.critical = split({ water: 1 }, { solari: 2 });
SP.usul = split({ water: 1 }, { spice: 1 });
SP.alliesTwoTroops = (s, t) => alliesOf(t.seat).forEach((a) => recruit(s, a, 2));
SP.distribute = (s, t) => {
  const [a, b] = alliesOf(t.seat);
  const two = s.contracts.slice(0, 2);
  if (!two.length) return;
  const name = (i: number) => CONTRACTS[two[i]!.id]!.name;
  if (two.length === 1) return push(s, { t: 'giveOne', seat: t.seat });
  ask(s, { ...commit(t), t: 'giveBoth' }, 'Share out the contracts', 'Each Ally gets one.', [
    { id: '0', label: `${nameOf(s, a)}: ${name(0)}`, detail: `${nameOf(s, b)}: ${name(1)}`, contract: two[0]!.id },
    { id: '1', label: `${nameOf(s, a)}: ${name(1)}`, detail: `${nameOf(s, b)}: ${name(0)}`, contract: two[1]!.id },
  ]);
};
H.giveBoth = (s, t) => {
  const [a, b] = alliesOf(t.seat);
  const two = s.contracts.splice(0, 2);
  refillContracts(s);
  const i = Number(t.pick);
  giveContract(s, a, two[i]!);
  giveContract(s, b, two[1 - i]!);
};
H.giveOne = (s, t) => {
  if (t.pick) {
    const [c] = s.contracts.splice(0, 1);
    return giveContract(s, Number(t.pick), c!);
  }
  ask(s, t, 'Give the last contract', 'To which Ally?', alliesOf(t.seat).map((x) => ({ id: String(x), label: nameOf(s, x), seat: x })));
};
H.throne = (s, t) => {
  if (t.pick) {
    const i = s.row.findIndex((c) => c.uid === t.pick);
    const [c] = s.row.splice(i, 1, ...s.deck.splice(0, 1));
    s.throne.push(c!);
    return log(s, t.seat, `Moved ${cardName(c!.id)} to the Throne Row`);
  }
  const opts = s.row.map((c): PromptOption => ({ id: c.uid, label: cardName(c.id), card: c.id, ...(CARDS[c.id]!.factions.includes('F') ? { disabled: 'Fremen cards can’t be moved' } : {}) }));
  ask(s, t, 'Throne Row', "Move a card from the Market to the Throne Row. Only Shaddam's team can buy it there.", opts);
};
SP.throne = (s, t) => push(s, { ...t, t: 'throne' });

SP.commandRespect = (s, t) => {
  if (t.pick === 'yes') {
    push(s, { t: 'trade', seat: t.seat });
    if (t.uid) trashCard(s, t.seat, t.uid);
    return;
  }
  if (!t.pick) yesNo(s, t, 'Trade with a teammate?', 'For this the card Command Respect is trashed: it leaves the game.', 'Trash it and trade', 'Not now');
};
SP.demandAttention = (s, t) => {
  if (t.pick === 'yes') {
    payCost(s, t.seat, { spice: 4 });
    s.turn!.influenceBonus = 1;
    if (t.uid) trashCard(s, t.seat, t.uid);
    return;
  }
  if (!t.pick && P(s, t.seat).spice >= 4) yesNo(s, t, 'Gain 2 Influence instead of 1?', 'For this you pay 4 spice, and the card Demand Attention is trashed.', 'Pay 4 spice', "Don't pay");
};
SP.subversive = (s, t) => {
  s.turn!.influenceBonus = 1;
  if (t.uid) trashCard(s, t.seat, t.uid);
};
SP.overthrow = (s) => { s.turn!.influenceBonus = 1; };
SP.treacherous = (s, t) => {
  const list = emperorInHand(s, t.seat);
  if (t.pick === 'no') return;
  if (t.pick) {
    s.turn!.influenceBonus = 1;
    trashCard(s, t.seat, t.pick);
    if (t.uid) trashCard(s, t.seat, t.uid);
    return;
  }
  if (list.length) ask(s, t, 'Treacherous Maneuver', 'Trash this card and an Emperor card from your hand to gain 2 Influence instead of 1. Which Emperor card?', [...cardOptions(list), { id: 'no', label: 'Keep them all' }]);
};
SP.threatenSpice = (s, t) => {
  const p = P(s, t.seat);
  const allies = alliesOf(t.seat);
  const total = p.spice + allies.reduce((n, a) => n + P(s, a).spice, 0);
  if (t.pick === 'self') return push(s, { t: 'threatenPay', seat: t.seat, uid: t.uid, nums: [0, 0] });
  if (t.pick === 'ask') return push(s, { t: 'threatenAsk', seat: allies[0], uid: t.uid, nums: [] });
  if (t.pick || total < 7) return;
  ask(s, t, 'Gain 1 point?', `For this you pay 7 spice, and the card Threaten Spice Production is trashed. You have ${p.spice} spice.`, [
    { id: 'self', label: 'Pay 7 spice yourself', ...(p.spice < 7 ? { disabled: 'Needs 7 spice' } : {}) },
    { id: 'ask', label: 'Ask your Allies to help', detail: allies.map((a) => `${nameOf(s, a)} has ${P(s, a).spice}`).join(', ') },
    { id: 'no', label: "Don't pay" },
  ]);
};
H.threatenAsk = (s, t) => {
  const c = commanderOf(t.seat);
  const allies = alliesOf(c);
  if (t.pick) {
    const nums = [...t.nums!, Number(t.pick)];
    return nums.length === 2 ? push(s, { t: 'threatenPay', seat: c, uid: t.uid, nums }) : push(s, { ...commit(t), seat: allies[1], nums });
  }
  const left = 7 - t.nums!.reduce((a, b) => a + b, 0);
  const max = Math.min(left, P(s, t.seat).spice);
  ask(s, t, 'Give spice?', `${nameOf(s, c)} needs 7 spice for 1 point and has ${P(s, c).spice}.${t.nums!.length ? ` ${nameOf(s, allies[0])} gives ${t.nums![0]}.` : ''}`, range(0, max).reverse().map((n) => ({ id: String(n), label: n ? `Give ${n} spice` : 'Give nothing' })));
};
H.threatenPay = (s, t) => {
  const allies = alliesOf(t.seat);
  const rest = 7 - t.nums![0]! - t.nums![1]!;
  if (P(s, t.seat).spice < rest) return log(s, t.seat, 'Could not get 7 spice together');
  allies.forEach((a, i) => {
    if (!t.nums![i]) return;
    P(s, a).spice -= t.nums![i]!;
    log(s, a, `Gave ${t.nums![i]} spice`);
  });
  P(s, t.seat).spice -= rest;
  score(s, t.seat, 1, 'Threaten Spice Production', 'card');
  if (t.uid) trashCard(s, t.seat, t.uid);
};
SP.returnToHand = (s, t) => {
  const p = P(s, t.seat);
  const i = p.play.findIndex((c) => c.uid === t.uid);
  if (i < 0) return;
  p.hand.push(...p.play.splice(i, 1));
  log(s, t.seat, 'Took the card back into the hand');
};
SP.bondMove = (s, t) => {
  const own = unitSeat(s, t.seat);
  if (own == null || t.pick === 'no') return;
  const p = P(s, own);
  if (t.pick === 'retreat') return retreat(s, own, 1);
  if (t.pick === 'deploy') return own === t.seat ? deploy(s, own, 1) : push(s, { t: 'reinforceDeploy', seat: own, n: 1 });
  ask(s, t, 'Move a troop?', own === t.seat ? 'You may send one into the fight or pull one back.' : `${nameOf(s, own)} may send one into the fight, or you pull one back.`, [
    { id: 'deploy', label: 'Send 1 troop into the fight', ...(!p.garrison ? { disabled: 'No troops in the garrison' } : {}) },
    { id: 'retreat', label: 'Pull 1 troop back', ...(!p.troops ? { disabled: 'No troops in the fight' } : {}) },
    { id: 'no', label: 'Neither' },
  ]);
};
SP.discardAll = (s, t) => push(s, ...opponentsFrom(t.seat).filter((o) => P(s, o).hand.length).map((o): Task => ({ t: 'discard', seat: o, src: 'Covert Operation' })));
SP.discardOne = (s, t) => { if (P(s, t.seat).hand.length) push(s, { ...t, t: 'discard' }); };
SP.deployRecruits = (s) => { s.turn!.deployRecruits = true; };
const addSwords = (s: SixState, seat: Seat, n: number) => { if (n) push(s, eff(seat, { k: 'swords', n })); };
/** "Revealed" counts cards revealed this turn. Agent-turn cards stay in play but were not revealed. */
const revealedCards = (s: SixState, seat: Seat) => P(s, seat).play.filter((c) => s.turn?.revealed.includes(c.uid));
SP.perEmperor = (s, t) => addSwords(s, t.seat, revealedCards(s, t.seat).filter((c) => CARDS[c.id]!.factions.includes('E')).length);
const givesSwords = (list: Eff[]): boolean => list.some((e) => e.k === 'swords' || e.k === 'sp' && e.id === 'perEmperor' || (e.k === 'if' || e.k === 'pay') && givesSwords(e.e) || e.k === 'or' && e.o.some((o) => givesSwords(o.e)));
SP.perSwordCard = (s, t) => addSwords(s, t.seat, revealedCards(s, t.seat).filter((c) => c.uid !== t.uid && givesSwords(CARDS[c.id]!.reveal)).length);
SP.perFremen = (s, t) => { s.turn!.persuasion += 2 * P(s, t.seat).play.filter((c) => CARDS[c.id]!.factions.includes('F')).length; };
SP.perContract = (s, t) => { s.turn!.persuasion += P(s, t.seat).completed.length; };
SP.perWorm = (s, t) => {
  const own = unitSeat(s, t.seat);
  if (own != null && P(s, own).worms) drawEffect(s, t.seat, P(s, own).worms);
};
SP.guildSpy = (s) => { s.turn!.guildSpies++; };
SP.topThree = (s, t) => {
  const p = P(s, t.seat);
  if (p.deck.length < 3) return;
  push(s, { t: 'topThree', seat: t.seat, list: p.deck.slice(0, 3).map((c) => c.uid), n: 0 });
};
H.topThree = (s, t) => {
  const p = P(s, t.seat);
  const verbs = ['Draw', 'Discard', 'Trash'];
  const cards = t.list!.map((u) => p.deck.find((c) => c.uid === u)!);
  const act = (c: CardInst, n: number) => {
    p.deck = p.deck.filter((x) => x.uid !== c.uid);
    if (n === 0) p.hand.push(c);
    else if (n === 1) discarded(s, t.seat, c);
    else {
      p.hand.push(c);
      trashCard(s, t.seat, c.uid);
    }
  };
  if (t.pick) {
    const c = cards.find((x) => x.uid === t.pick)!;
    push(s, { t: 'topThree', seat: t.seat, n: t.n! + 1, list: t.list!.filter((u) => u !== t.pick) });
    return act(c, t.n!);
  }
  if (t.n === 2) return act(cards[0]!, 2);
  ask(s, t, `${verbs[t.n!]} one of these cards`, t.n === 0 ? 'After that you discard one and trash the last one.' : 'The other one is trashed: it leaves the game.', cardOptions(cards));
};

// Acquiring cards
interface Offer { id: string; card: string; cost: number; where: string }
export function marketFor(s: SixState, seat: Seat): Offer[] {
  const out: Offer[] = s.row.map((c) => ({ id: c.uid, card: c.id, cost: CARDS[c.id]!.cost, where: 'Market' }));
  if (teamOf(seat) === 'shaddam') out.push(...s.throne.map((c) => ({ id: c.uid, card: c.id, cost: CARDS[c.id]!.cost, where: 'Throne Row' })));
  if (s.manipulated?.seat === seat) out.push({ id: s.manipulated.card.uid, card: s.manipulated.card.id, cost: Math.max(0, CARDS[s.manipulated.card.id]!.cost - 1), where: 'Set aside for you' });
  if (s.prepareTheWay > 0) out.push({ id: 'prepareTheWay', card: 'prepareTheWay', cost: 2, where: 'Always there' });
  if (s.spiceMustFlow > 0) out.push({ id: 'theSpiceMustFlow', card: 'theSpiceMustFlow', cost: 9, where: 'Always there' });
  return out;
}
function acquire(s: SixState, seat: Seat, offerId: string, how: 'Bought' | 'Got', toHand = false) {
  let c: CardInst | undefined;
  if (offerId === 'prepareTheWay') { s.prepareTheWay--; c = inst(s, offerId); }
  else if (offerId === 'theSpiceMustFlow') { s.spiceMustFlow--; c = inst(s, offerId); }
  else if (s.manipulated?.card.uid === offerId) { c = s.manipulated.card; s.manipulated = null; }
  else {
    const i = s.row.findIndex((x) => x.uid === offerId);
    if (i >= 0) [c] = s.row.splice(i, 1, ...s.deck.splice(0, 1));
    else {
      const j = s.throne.findIndex((x) => x.uid === offerId);
      [c] = s.throne.splice(j, 1);
    }
  }
  const p = P(s, seat);
  (toHand ? p.hand : p.discard).push(c!);
  log(s, seat, `${how} ${cardName(c!.id)}${toHand ? ' into the hand' : ''}`);
  const q = effs(seat, CARDS[c!.id]!.acquire ?? [], { src: cardName(c!.id) });
  if (c!.id === 'theSpiceMustFlow') {
    const done = p.contracts.filter((x) => CONTRACTS[x.id]!.acquire);
    q.push(...done.map((x): Task => eff(seat, { k: 'sp', id: 'contractDone' }, { uid: x.uid })));
    if (isTurn(s, seat)) for (let i = 0; i < s.turn!.guildSpies; i++) {
      for (const post of FACTION_POSTS) if (s.posts[post]?.includes(seat)) {
        const icon = ({ greatHouses: 'E', guild: 'G', bg: 'B', fringe: 'F' } as Record<string, FactionIcon>)[post]!;
        q.push(eff(seat, { k: 'influence', f: icon }, { src: 'Guild Spy' }));
      }
    }
  }
  if (p.callToArms && isTurn(s, seat) && s.turn!.kind === 'reveal') q.push(eff(seat, { k: 'troops', n: 1 }));
  push(s, ...q);
}
const acquireUpTo = (max: number, hand: (s: SixState, seat: Seat) => boolean): Handler => (s, t) => {
  if (t.pick) return acquire(s, t.seat, t.pick, 'Got', hand(s, t.seat));
  const list = marketFor(s, t.seat).map((o) => ({ ...o, cost: CARDS[o.card]!.cost })).filter((o) => o.where !== 'Set aside for you' && (max === 1 ? o.cost === 1 : o.cost <= max));
  if (list.length) ask(s, t, 'Get a card for free', `One that costs ${max === 1 ? '1' : `${max} or less`}. It goes ${hand(s, t.seat) ? 'into your hand' : 'to your discard pile'}.`, list.map((o) => ({ id: o.id, label: cardName(o.card), card: o.card, detail: `Costs ${o.cost}` })));
};
SP.acquire3 = acquireUpTo(3, () => false);
SP.acquire3hand = acquireUpTo(3, (s, seat) => { const u = unitSeat(s, seat); return u != null && P(s, u).worms > 0; });
SP.acquire1hand = acquireUpTo(1, () => true);
SP.acquireSolari = (s, t) => {
  if (t.pick === 'no') return;
  const p = P(s, t.seat);
  const list = marketFor(s, t.seat).filter((o) => o.where !== 'Set aside for you');
  if (t.pick) {
    const o = list.find((x) => x.id === t.pick)!;
    p.solari -= o.cost;
    log(s, t.seat, `Paid ${o.cost} Solari`);
    return acquire(s, t.seat, o.id, 'Bought', true);
  }
  if (!list.some((o) => o.cost <= p.solari)) return;
  ask(s, t, 'Price Is No Object', `Buy a card with Solari. It goes into your hand. You have ${p.solari}.`, [
    ...list.map((o): PromptOption => ({ id: o.id, label: cardName(o.card), card: o.card, detail: `${o.cost} Solari`, ...(o.cost > p.solari ? { disabled: `Needs ${o.cost} Solari` } : {}) })),
    { id: 'no', label: "Don't buy" },
  ]);
};
SP.irulanTrash = (s, t) => {
  const p = P(s, t.seat);
  if (t.pick) {
    const c = trashCard(s, t.seat, t.pick);
    if (c && CARDS[c.id]!.cost >= 1) gain(s, t.seat, { spice: 2 }, "Chronicler's Insight");
    return;
  }
  if (p.hand.length) ask(s, t, "Chronicler's Insight", 'Trash a card from your hand. If it costs 1 or more, you gain 2 spice.', cardOptions(p.hand).map((o) => ({ ...o, detail: `Costs ${CARDS[o.card!]!.cost}` })));
};
SP.trashForDraw = (s, t) => {
  if (t.pick === 'no') return;
  if (t.pick) {
    push(s, eff(t.seat, { k: 'draw', n: 1 }));
    trashCard(s, t.seat, t.pick);
    return;
  }
  const opts = trashOptions(s, t.seat);
  if (opts.length) ask(s, t, 'Trash a card to draw one?', 'It leaves the game. You may keep them all.', [...opts, { id: 'no', label: 'Keep them all' }]);
};
SP.manipulate = (s, t) => {
  if (t.pick) {
    const i = s.row.findIndex((c) => c.uid === t.pick);
    const [c] = s.row.splice(i, 1, ...s.deck.splice(0, 1));
    s.manipulated = { seat: t.seat, card: c! };
    return log(s, t.seat, `Set ${cardName(c!.id)} aside with Manipulate`);
  }
  ask(s, t, 'Manipulate', 'Set a card from the Market aside. Only you can buy it, for 1 less, when you reveal this round.', cardOptions(s.row));
};
SP.callToArms = (s, t) => { P(s, t.seat).callToArms = true; };
SP.garrison4 = (s, t) => {
  const own = unitSeat(s, t.seat);
  if (own == null || s.turn?.noDeploy || !P(s, own).garrison) return;
  push(s, { t: 'reinforceDeploy', seat: own, n: Math.min(4, P(s, own).garrison) });
};
SP.retreatAny = (s, t) => {
  const own = unitSeat(s, t.seat);
  if (own == null) return;
  if (t.pick) return retreat(s, own, Number(t.pick));
  ask(s, t, 'Pull troops back', 'How many troops leave the fight? They go back to the garrison.', range(0, P(s, own).troops).map((n) => ({ id: String(n), label: n ? plural(n, 'troop') : 'None' })));
};
SP.retreatOne = (s, t) => {
  const own = unitSeat(s, t.seat);
  if (own == null || !P(s, own).troops || t.pick === 'no') return;
  if (t.pick) return retreat(s, own, 1);
  yesNo(s, t, 'Pull a troop back?', 'It leaves the fight and goes back to the garrison.', 'Pull 1 troop back');
};
const flip = (icon: 'mouse' | 'ornithopter' | 'crysknife'): Handler => (s, t) => {
  const list = P(s, t.seat).won;
  const can = list.map((w, i) => ({ w, i })).filter(({ w }) => w.faceUp && (w.icon === icon || w.icon === 'wild'));
  const do_ = (i: number) => {
    list[i]!.faceUp = false;
    score(s, t.seat, 1, `Intrigue card ${cardName(icon === 'mouse' ? 'desertMouse' : icon)}`, 'card');
  };
  if (t.pick) return do_(Number(t.pick));
  if (can.length === 1) return do_(can[0]!.i);
  if (can.length) ask(s, t, 'Turn a card face down', 'Which one? You gain 1 point for it.', can.map(({ w, i }) => ({ id: String(i), label: wonName(w), detail: BATTLE_ICON_NAMES[w.icon] })));
};
export const wonName = (w: WonCard) => CONFLICTS[w.id]?.name ?? OBJECTIVES[w.id]?.name ?? w.id;
SP.flipMouse = flip('mouse');
SP.flipOrnithopter = flip('ornithopter');
SP.flipCrysknife = flip('crysknife');
export const shadowAllianceMet = (s: SixState, seat: Seat): boolean => BOARD_TRACKS.some((x) => {
  const h = s.alliances[x];
  return h != null && teamOf(h) !== teamOf(seat) && trackInfluence(s, seat, x) >= 4;
});
SP.shadowAlliance = (s, t) => { if (shadowAllianceMet(s, t.seat)) score(s, t.seat, 1, 'Shadow Alliance', 'card'); };
export const spiceCards = (p: SixPlayer) => [...p.deck, ...p.hand, ...p.discard, ...p.play].filter((c) => c.id === 'theSpiceMustFlow').length;
SP.spiceTrade = (s, t) => {
  if (spiceCards(P(s, t.seat)) < 2) return;
  score(s, t.seat, 1, 'Secure Spice Trade', 'card');
  gain(s, t.seat, { spice: 2 });
};
SP.intrigueSwap = (s, t) => {
  const p = P(s, t.seat);
  if (t.pick === 'no' || !p.intrigues.length) return;
  if (t.pick) {
    const i = p.intrigues.findIndex((c) => c.uid === t.pick);
    const [c] = p.intrigues.splice(i, 1);
    log(s, t.seat, `Trashed the Intrigue card ${cardName(c!.id)}`);
    return drawIntrigue(s, t.seat, 1);
  }
  ask(s, t, 'Swap an Intrigue card?', 'Trash one of them to draw a new one.', [...p.intrigues.map((c): PromptOption => ({ id: c.uid, label: cardName(c.id), intrigue: c.id })), { id: 'no', label: 'Keep them' }]);
};

// Leader abilities
SP.signet = (s, t) => {
  const p = P(s, t.seat);
  const go = (list: Eff[]) => push(s, ...effs(t.seat, list, { src: 'Signet Ring', ...(t.g ? { g: t.g } : {}) }));
  switch (p.leader) {
    case 'muaddib': return go([{ k: 'draw', n: 1 }]);
    case 'shaddam': return SP.shaddamSignet!(s, t);
    case 'staban': return push(s, { ...commit(t), t: 'eff', eff: { k: 'spy' }, x: 'staban', src: 'Unseen Network' });
    case 'amber': return go([{ k: 'gain', solari: 1 }, { k: 'if', c: { anyAlliance: true }, e: [{ k: 'gain', spice: 1 }] }]);
    case 'gurney': return go([{ k: 'troops', n: 1 }]);
    case 'margot': return go([{ k: 'spy', on: CITY_POSTS, onText: 'a City post' }]);
    case 'irulan': return SP.irulanSignet!(s, t);
    case 'feyd': return SP.feydSignet!(s, t);
    case 'jessica': return go([p.reverendMother ? { k: 'pay', cost: { spice: 1 }, e: [{ k: 'gain', water: 1 }] } : { k: 'pay', cost: { spice: 1 }, e: [{ k: 'intrigue', n: 1 }, { k: 'sp', id: 'memory' }] }]);
  }
};
SP.memory = (s, t) => {
  const p = P(s, t.seat);
  if (!p.supply) return;
  p.supply--;
  p.memories++;
  log(s, t.seat, 'Added a memory');
};
SP.shaddamSignet = (s, t) => {
  // The ban on deploying starts as soon as the ring is used.
  if (s.turn) s.turn.noDeploy = true;
  push(s, eff(t.seat, { k: 'or', o: [{ e: [{ k: 'gain', solari: 1 }, { k: 'troops', n: 1 }] }, { cost: { solari: 3 }, e: [{ k: 'influence', f: 'any' }] }] }, { src: 'Emperor of the Known Universe' }));
};
SP.irulanSignet = (s, t) => {
  if (t.pick === 'no') return;
  if (t.pick) return push(s, eff(t.seat, { k: 'sp', id: t.pick }));
  const ones = marketFor(s, t.seat).some((o) => CARDS[o.card]!.cost === 1 && o.where !== 'Set aside for you');
  ask(s, t, "Chronicler's Insight", 'Choose one.', [
    { id: 'acquire1hand', label: 'Get a card that costs 1 for free', detail: 'It goes into your hand', ...(ones ? {} : { disabled: 'No card costs 1' }) },
    { id: 'irulanTrash', label: 'Trash a card from your hand', detail: 'If it costs 1 or more, you gain 2 spice', ...(P(s, t.seat).hand.length ? {} : { disabled: 'Your hand is empty' }) },
    { id: 'no', label: 'Do neither' },
  ]);
};
SP.feydSignet = (s, t) => {
  const p = P(s, t.seat);
  const next = FEYD_TRACK[p.feydStep]!.next;
  if (!next.length) return log(s, t.seat, 'Had already finished the Training track');
  const go = (n: number) => {
    p.feydStep = n;
    log(s, t.seat, `Moved along the Training track (${small(FEYD_TRACK[n]!.text)})`);
    push(s, ...effs(t.seat, FEYD_TRACK[n]!.reward, { src: 'Personal Training' }));
  };
  if (t.pick) return go(Number(t.pick));
  if (next.length === 1) return go(next[0]!);
  ask(s, t, 'Personal Training', 'Choose the next step on your Training track.', next.map((n): PromptOption => {
    const [e] = FEYD_TRACK[n]!.reward;
    return { id: String(n), label: FEYD_TRACK[n]!.text, detail: e?.k === 'pay' && cantPay(s, t.seat, e.cost) ? 'You have no Solari, so this gives you nothing' : undefined };
  }));
};
H.stabanSpy = (s, t) => {
  const post = t.x as PostId;
  if (post === 'landsraad1' || post === 'landsraad2') push(s, eff(t.seat, { k: 'pay', cost: { spice: 1 }, e: [{ k: 'gain', solari: 3 }] }, { src: 'Unseen Network' }));
  if (FACTION_POSTS.includes(post)) push(s, eff(t.seat, { k: 'pay', cost: { solari: 2 }, e: [{ k: 'intrigue', n: 1 }] }, { src: 'Unseen Network' }));
};
SP.jessicaFlip = (s, t) => {
  const p = P(s, t.seat);
  if (t.pick === 'yes') {
    const n = p.memories;
    p.supply += n;
    p.memories = 0;
    p.reverendMother = true;
    log(s, t.seat, 'Became Reverend Mother');
    return drawEffect(s, t.seat, n);
  }
  if (!t.pick) yesNo(s, t, 'Other Memories', `Give up your ${plural(p.memories, 'memory', 'memories')} and draw ${plural(p.memories, 'card')}? Your leader then turns over for the rest of the game.`, `Draw ${plural(p.memories, 'card')} and turn over`, 'Not now');
};
SP.repeatSpace = (s, t) => {
  if (t.pick === 'yes') {
    payCost(s, t.seat, { water: 1 });
    s.turn!.repeated = true;
    addGroups(s, SPACES[s.turn!.space!].eff, `${SPACES[s.turn!.space!].name} again`);
    return;
  }
  if (!t.pick) yesNo(s, t, 'Reverend Mother', `Pay 1 water to get what ${SPACES[s.turn!.space!].name} gives once more?`, 'Pay 1 water', "Don't pay");
};

// ---- Agent turns --------------------------------------------------------------------
export interface SendCheck {
  ok: boolean;
  reason?: string;
  /** Posts whose Spy may be recalled to enter an occupied space. Empty when the space is free. */
  infiltrate: PostId[];
  tokens: { token: AgentToken; ally: Seat | null }[];
}
/** Commander tokens fix the Ally; the Swordmaster token may activate either. */
export function tokenChoices(s: SixState, seat: Seat): { token: AgentToken; ally: Seat | null }[] {
  const locked = isTurn(s, seat) ? s.turn!.ally : null;
  const p = P(s, seat);
  const out: { token: AgentToken; ally: Seat | null }[] = [];
  for (const token of p.agents) {
    if (!isCommander(seat)) out.push({ token, ally: null });
    else if (token === 'left') out.push({ token, ally: leftAlly(seat) });
    else if (token === 'right') out.push({ token, ally: rightAlly(seat) });
    else out.push({ token, ally: leftAlly(seat) }, { token, ally: rightAlly(seat) });
  }
  const ok = out.filter((x) => locked == null || x.ally === locked);
  if (isCommander(seat)) return ok;
  // An Ally's two ordinary Agents are the same; offer one of them.
  const seen = new Set<string>();
  return ok.filter((x) => { const k = x.token === 'sm' ? 'sm' : 'a'; if (seen.has(k)) return false; seen.add(k); return true; });
}

export function spaceCost(s: SixState, space: SpaceId): Cost {
  if (space === 'swordmaster') return { solari: s.swordmasterTaken ? 6 : 8 };
  return SPACES[space].cost ?? {};
}

export function checkSend(s: SixState, seat: Seat, cuid: string, space: SpaceId): SendCheck {
  const no = (reason: string): SendCheck => ({ ok: false, reason, infiltrate: [], tokens: [] });
  if (s.phase !== 'turns' || s.active !== seat || s.prompt || s.turn?.kind !== 'start') return no('Not your turn');
  const p = P(s, seat);
  const c = p.hand.find((x) => x.uid === cuid);
  if (!c) return no('Card not in hand');
  const def = CARDS[c.id]!;
  const sp = SPACES[space];
  if (sp.owner && (sp.owner !== teamOf(seat) || !isCommander(seat))) return no(`Only ${sp.owner === 'muaddib' ? "Muad'Dib" : 'Shaddam'} can use this space`);
  const tokens = tokenChoices(s, seat);
  if (!p.agents.length) return no('No Agents left');
  if (!tokens.length) return no(`No Agent left for ${nameOf(s, s.turn.ally!)}`);
  if (!def.icons.length) return no('This card cannot send an Agent. Keep it for the reveal');
  const mySpyPosts = sp.posts.filter((x) => s.posts[x]?.includes(seat));
  if (!def.icons.includes(sp.icon) && !(def.icons.includes('Y') && mySpyPosts.length)) {
    return no(`Needs a card with the ${ICON_NAMES[sp.icon]} symbol${def.icons.includes('Y') ? ', or your Spy next to the space' : ''}`);
  }
  if (sp.need && !def.ignoreInfluence && influenceWith(s, seat, sp.need[0]) < sp.need[1]) return no(`Needs ${sp.need[1]} Influence with the ${TRACK_NAMES[TRACK_OF[sp.need[0]]]}`);
  if (space === 'swordmaster' && p.swordmasterBonus) return no('You already have your Swordmaster');
  const cost = cantPay(s, seat, spaceCost(s, space));
  if (cost) return no(cost);
  const here = agentsAt(s, space);
  if (here.some((a) => a.seat === seat)) return no('You already have an Agent there');
  if (here.length && !mySpyPosts.length) return no(`${here.map((a) => nameOf(s, a.seat)).join(' and ')} ${here.length === 1 ? 'is' : 'are'} there already. Only a Spy next to it would let you in`);
  return { ok: true, infiltrate: here.length ? mySpyPosts : [], tokens };
}

function addGroups(s: SixState, list: Eff[], src: string, cuid?: string, x?: string) {
  for (const e of list) s.turn!.groups.push({ id: uid(s, 'g'), src, eff: e, ...(cuid ? { uid: cuid } : {}), ...(x ? { x } : {}) } as Group);
}

function doSend(s: SixState, a: Extract<SixAction, { type: 'send' }>) {
  const seat = a.seat;
  const chk = checkSend(s, seat, a.uid, a.space);
  if (!chk.ok) throw new Error(chk.reason);
  const tok = chk.tokens.find((x) => x.token === a.token && (x.ally === (a.ally ?? x.ally)));
  if (!tok) throw new Error('That Agent cannot be used now');
  const p = P(s, seat);
  const sp = SPACES[a.space];
  if (chk.infiltrate.length) {
    const post = a.recall ?? (chk.infiltrate.length === 1 ? chk.infiltrate[0] : undefined);
    if (!post || !chk.infiltrate.includes(post)) throw new Error('Choose the Spy to take back');
    recallSpyFrom(s, seat, post);
  }
  const t = s.turn!;
  t.kind = 'agent';
  t.ally = tok.ally;
  t.space = a.space;
  t.token = a.token;
  t.card = a.uid;
  t.contractsHeld = p.contracts.map((c) => c.uid);
  const i = p.hand.findIndex((c) => c.uid === a.uid);
  const [c] = p.hand.splice(i, 1);
  p.play.push(c!);
  const def = CARDS[c!.id]!;
  p.agents.splice(p.agents.indexOf(a.token), 1);
  if (a.token === 'sm') p.swordmasterSent = true;
  s.agents[a.space] = [...agentsAt(s, a.space), { seat, token: a.token }];
  log(s, seat, `Sent ${a.token === 'sm' ? 'the Swordmaster' : 'an Agent'} to ${sp.name} with ${def.name}${tok.ally != null ? `, for ${nameOf(s, tok.ally)}` : ''}`);

  payCost(s, seat, spaceCost(s, a.space));
  if (sp.control && s.control[sp.control] != null) {
    gain(s, s.control[sp.control]!, sp.control === 'imperialBasin' ? { spice: 1 } : { solari: 1 }, `controls ${sp.name}`);
  }
  if (sp.maker) for (const o of SEATS) {
    if (o !== seat && P(s, o).leader === 'staban' && sp.posts.some((x) => s.posts[x]?.includes(o))) gain(s, o, { spice: 1 }, 'Smuggle Spice');
  }
  // Groups the player can resolve in any order.
  addGroups(s, def.agent, def.name, c!.uid);
  if (sp.track) s.turn!.groups.push({ id: uid(s, 'g'), src: sp.name, eff: { k: 'sp', id: 'spaceInfluence' }, uid: sp.track });
  addGroups(s, sp.eff, sp.name);
  for (const k of p.contracts) if (CONTRACTS[k.id]!.space === a.space) s.turn!.groups.push({ id: uid(s, 'g'), src: `Contract: ${CONTRACTS[k.id]!.name}`, eff: { k: 'sp', id: 'contractDone' }, uid: k.uid });
  if (p.leader === 'jessica') {
    if (!p.reverendMother && p.memories > 0 && sp.icon === 'B') addGroups(s, [{ k: 'sp', id: 'jessicaFlip' }], 'Other Memories');
    if (p.reverendMother && (sp.icon === 'B' || sp.icon === 'F')) addGroups(s, [{ k: 'sp', id: 'repeatSpace' }], 'Reverend Mother');
  }
  push(s, { t: 'gather', seat }, { t: 'menu', seat });
}

H.gather = (s, t) => {
  if (t.pick === 'no') return;
  if (t.pick) {
    recallSpyFrom(s, t.seat, t.pick as PostId);
    return drawEffect(s, t.seat, 1);
  }
  const posts = SPACES[s.turn!.space!].posts.filter((x) => s.posts[x]?.includes(t.seat));
  if (posts.length) ask(s, t, 'Take back your Spy?', 'Your Spy watches this space. Take it back to draw a card, or leave it there for later.', [...postOptions(posts), { id: 'no', label: 'Leave it there' }], 'post');
};

// ---- The menu of effects still to resolve --------------------------------------------
const isSp = (g: Group, ...ids: string[]) => g.eff.k === 'sp' && ids.includes(g.eff.id);
const MODIFIERS = ['demandAttention', 'subversive', 'treacherous', 'overthrow'];
const AUTO_SP = new Set(['secrets', 'council', 'swordmaster', 'assembly', 'alliesTwoTroops', 'subversive', 'overthrow', 'returnToHand', 'deployRecruits', 'perEmperor', 'perSwordCard', 'perFremen', 'perContract', 'guildSpy', 'harvest0', 'harvest1', 'harvest2', 'callToArms', 'takeCouncil', 'spaceInfluence', 'discardAll', 'memory']);

/** Deployment at a Combat space: this turn's recruits plus up to two from the garrison. */
export function deployLimit(s: SixState): number {
  const t = s.turn;
  if (!t || t.kind !== 'agent' || t.noDeploy || !t.space) return 0;
  const own = unitSeat(s, t.seat);
  if (own == null) return 0;
  const g = P(s, own).garrison;
  if (SPACES[t.space].combat) return Math.min(g, t.recruited + Math.max(0, 2 - t.fromGarrison));
  return t.deployRecruits ? Math.min(g, t.recruited) : 0;
}

type GroupState = 'auto' | 'open' | 'waiting';
/** Whether a group resolves by itself, needs the player, or can't do anything yet. */
function groupState(s: SixState, g: Group, interactive: boolean): GroupState {
  const seat = s.turn!.seat;
  const p = P(s, seat);
  const e = g.eff;
  switch (e.k) {
    case 'if': return condMet(s, seat, e.c, g.uid) ? 'auto' : 'waiting';
    case 'pay': return cantPay(s, seat, e.cost, g.uid) ? 'waiting' : 'open';
    case 'draw': return interactive && p.deck.length < e.n && p.discard.length ? 'open' : 'auto';
    case 'gain': case 'troops': case 'intrigue': case 'vp': case 'persuasion': case 'swords': case 'worm': case 'control': return 'auto';
    case 'influence': return trackPicks(s, seat, e.f).length <= 1 ? 'auto' : 'open';
    case 'trashSelf': return s.turn!.groups.some((x) => x !== g && x.uid === g.uid) ? 'waiting' : 'auto';
    case 'wall': return s.shieldWall ? 'open' : 'auto';
    case 'recallAgent': return otherAgents(s, seat).length ? 'open' : 'waiting';
    case 'trash': return trashOptions(s, seat).length ? 'open' : 'waiting';
    case 'sp': {
      if (e.id === 'spaceInfluence') return s.turn!.groups.some((x) => isSp(x, ...MODIFIERS) && groupState(s, x, false) !== 'waiting') ? 'waiting' : 'auto';
      if (AUTO_SP.has(e.id)) return 'auto';
      if (e.id === 'contractDone') return contractIsSimple(p, g.uid!) ? 'auto' : 'open';
      if (e.id === 'demandAttention') return p.spice >= 4 ? 'open' : 'waiting';
      if (e.id === 'treacherous') return emperorInHand(s, seat).length ? 'open' : 'waiting';
      if (e.id === 'threatenSpice') return p.spice + alliesOf(seat).reduce((n, a) => n + P(s, a).spice, 0) >= 7 ? 'open' : 'waiting';
      if (e.id === 'acquireSolari') return marketFor(s, seat).some((o) => o.where !== 'Set aside for you' && o.cost <= p.solari) ? 'open' : 'waiting';
      if (e.id === 'intrigueSwap') return p.intrigues.length ? 'open' : 'waiting';
      if (e.id === 'repeatSpace') return p.water >= 1 && !s.turn!.repeated ? 'open' : 'waiting';
      if (e.id === 'discardOne' || e.id === 'irulanTrash') return p.hand.length ? 'open' : 'waiting';
      if (e.id === 'topThree') return p.deck.length >= 3 ? 'open' : 'waiting';
      if (e.id === 'bondMove' || e.id === 'retreatOne') {
        const own = unitSeat(s, seat);
        return own != null && (P(s, own).troops || e.id === 'bondMove' && P(s, own).garrison) ? 'open' : 'waiting';
      }
      if (e.id === 'perWorm') {
        const own = unitSeat(s, seat);
        return own != null && P(s, own).worms ? 'open' : 'waiting';
      }
      if (e.id === 'signet') return signetAuto(p) ? 'auto' : p.leader === 'feyd' && !FEYD_TRACK[p.feydStep]!.next.length ? 'waiting' : p.leader === 'jessica' && p.spice < 1 ? 'waiting' : 'open';
      return 'open';
    }
    default: return 'open';
  }
}
const contractIsSimple = (p: SixPlayer, cuid: string) => {
  const c = p.contracts.find((x) => x.uid === cuid);
  return !c || CONTRACTS[c.id]!.reward.every((e) => e.k === 'gain' || e.k === 'troops' || e.k === 'influence');
};
const signetAuto = (p: SixPlayer) => ['muaddib', 'amber', 'gurney'].includes(p.leader);
/** Optional groups may be left when ending the turn. */
function optional(g: Group): boolean {
  const e = g.eff;
  if (e.k === 'pay' || e.k === 'trash' || e.k === 'wall' || e.k === 'spy' || e.k === 'trade') return true;
  if (e.k === 'or') return e.o.every((o) => o.cost);
  return e.k === 'sp' && !!SPECIALS[e.id]?.optional;
}
function groupLabel(s: SixState, g: Group): string {
  if (isSp(g, 'signet')) {
    const p = P(s, s.turn!.seat);
    return p.leader === 'jessica' && p.reverendMother ? 'Signet Ring: Water of Life' : `Signet Ring: ${LEADERS[p.leader].signetName}`;
  }
  if (isSp(g, 'spaceInfluence')) return `Gain 1 Influence with the ${TRACK_NAMES[g.uid as Track]}`;
  // The choice itself says what each part needs.
  return effText(g.eff.k === 'or' ? { k: 'or', o: g.eff.o.map((o) => ({ ...o, c: undefined })) } : g.eff);
}

/** Where the effect comes from; the Signet Ring says what it does. */
const groupDetail = (s: SixState, g: Group): string => {
  const p = P(s, s.turn!.seat);
  return isSp(g, 'signet') ? (p.leader === 'jessica' && p.reverendMother ? REVEREND_MOTHER : LEADERS[p.leader]).signetText.replace(/\.$/, '') : g.src;
};

/** What has to be done before the turn can end. */
const endFirst = (s: SixState, g: Group): string => {
  const what = small(groupLabel(s, g));
  return what.length > 40 ? `First take what ${g.src} gives` : `First: ${what}`;
};

/** A task for one group, with its effect's printed card. */
const groupTask = (s: SixState, g: Group, link: boolean): Task => {
  const base: Task = { t: 'eff', seat: s.turn!.seat, eff: g.eff, uid: g.uid, src: g.src };
  if (isSp(g, 'spaceInfluence')) return { ...base, x: g.uid, uid: undefined };
  return link ? { ...base, g } : base;
};

H.menu = (s, t) => {
  const turn = s.turn;
  if (!turn || turn.seat !== t.seat) return;
  if (t.pick) return menuPick(s, t);
  // Contracts for harvesting complete once enough spice was taken from the space.
  if (turn.kind === 'agent') for (const c of P(s, t.seat).contracts) {
    const need = CONTRACTS[c.id]!.harvest;
    if (need && turn.harvested >= need && turn.contractsHeld.includes(c.uid) && !turn.groups.some((g) => g.uid === c.uid)) {
      turn.groups.push({ id: uid(s, 'g'), src: `Contract: ${CONTRACTS[c.id]!.name}`, eff: { k: 'sp', id: 'contractDone' }, uid: c.uid });
    }
  }
  const interactive = turn.groups.filter((g) => groupState(s, g, false) === 'open');
  // The Influence for the space comes last, after anything that may pay for a second one.
  const ready = turn.groups.filter((g) => groupState(s, g, interactive.length > 0) === 'auto');
  const auto = ready.find((g) => !isSp(g, 'spaceInfluence')) ?? ready[0];
  if (auto) {
    turn.groups = turn.groups.filter((g) => g !== auto);
    push(s, groupTask(s, auto, false), t);
    if (auto.eff.k === 'if') {
      // Its parts become separate effects, so the player can still order them.
      s.stack.pop();
      addGroups(s, auto.eff.e, auto.src, auto.uid);
    }
    return;
  }
  const open = turn.groups.filter((g) => groupState(s, g, true) === 'open');
  const limit = deployLimit(s);
  const newRecruits = limit > 0 && (turn.deployAsked < 1 || turn.recruited > turn.deployAsked - 1);
  const plots = playablePlots(s, t.seat);
  const must = open.filter((g) => !optional(g));
  if (turn.kind === 'agent') {
    if (!plots.length) {
      if (!open.length && newRecruits) return push(s, { t: 'deploy', seat: unitSeat(s, t.seat)!, n: limit }, t);
      if (!open.length) return endTurn(s);
      if (open.length === 1 && !newRecruits) {
        turn.groups = turn.groups.filter((g) => g !== open[0]);
        return push(s, groupTask(s, open[0]!, false), t);
      }
    }
  }
  const own = unitSeat(s, t.seat);
  const opts: PromptOption[] = open.map((g) => ({ id: `g:${g.id}`, label: groupLabel(s, g), detail: `${groupDetail(s, g)}${optional(g) ? ' · optional' : ''}` }));
  for (const g of turn.groups) if (!open.includes(g) && (g.eff.k === 'pay' || isSp(g, 'demandAttention', 'threatenSpice', 'treacherous', 'acquireSolari', 'repeatSpace'))) {
    const why = g.eff.k === 'pay' ? cantPay(s, t.seat, g.eff.cost, g.uid) : 'You can’t do this now';
    opts.push({ id: `g:${g.id}`, label: groupLabel(s, g), detail: groupDetail(s, g), disabled: why ?? 'You can’t do this now' });
  }
  if (limit > 0) opts.push({ id: 'deploy', label: own === t.seat ? `Send up to ${plural(limit, 'troop')} into the fight` : `Ask ${nameOf(s, own!)} to send up to ${plural(limit, 'troop')} into the fight`, detail: 'Optional' });
  if (turn.kind === 'reveal') {
    for (const o of marketFor(s, t.seat)) opts.push({ id: `buy:${o.id}`, label: cardName(o.card), card: o.card, detail: `${o.where}, ${o.cost} persuasion`, ...(o.cost > turn.persuasion ? { disabled: `Needs ${o.cost} persuasion` } : {}) });
  }
  for (const c of plots) opts.push({ id: `plot:${c.uid}`, label: `Play ${cardName(c.id)}`, intrigue: c.id, detail: intrigueText(c.id, 'plot') });
  opts.push({ id: 'end', label: 'End turn', ...(must.length ? { disabled: endFirst(s, must[0]!) } : {}) });
  if (turn.kind === 'agent') return void ask(s, t, 'Your Agent turn', 'Take what it gives, in any order.', opts, 'menu');
  ask(s, t, 'Your reveal', turn.persuasion ? `Buy cards with your ${turn.persuasion} persuasion. They go to your discard pile and come back when you shuffle.` : 'You have no persuasion left.', opts, 'reveal');
};

function menuPick(s: SixState, t: Task) {
  const turn = s.turn!;
  const back: Task = commit(t);
  const [kind, id] = [t.pick!.split(':')[0], t.pick!.split(':').slice(1).join(':')];
  if (kind === 'g') {
    const g = turn.groups.find((x) => x.id === id)!;
    turn.groups = turn.groups.filter((x) => x !== g);
    return push(s, groupTask(s, g, true), back);
  }
  if (kind === 'deploy') return push(s, { t: 'deploy', seat: unitSeat(s, t.seat)!, n: deployLimit(s) }, back);
  if (kind === 'buy') {
    const o = marketFor(s, t.seat).find((x) => x.id === id)!;
    turn.persuasion -= o.cost;
    push(s, back);
    return acquire(s, t.seat, id, 'Bought');
  }
  if (kind === 'plot') {
    push(s, back);
    return playIntrigue(s, t.seat, id, 'plot');
  }
  // Ending the turn. Recruits that were never offered for deployment are offered now.
  if (turn.kind === 'agent' && deployLimit(s) > 0 && turn.deployAsked === 0) return push(s, { t: 'deploy', seat: unitSeat(s, t.seat)!, n: deployLimit(s) }, { t: 'endTurn', seat: t.seat });
  endTurn(s);
}
H.endTurn = (s) => endTurn(s);

H.deploy = (s, t) => {
  const limit = deployLimit(s);
  if (t.pick) {
    deploy(s, t.seat, Number(t.pick));
    s.turn!.deployAsked = 1 + s.turn!.recruited;
    return;
  }
  if (limit <= 0) return;
  const who = s.turn!.seat === t.seat ? '' : `${nameOf(s, s.turn!.seat)} sent an Agent for you. `;
  ask(s, t, 'Send troops into the fight?', `${who}${deployText(limit)}`, range(0, limit).reverse().map((n) => deployOption(s, t.seat, n)));
};

// ---- Intrigue cards -----------------------------------------------------------------
/** Plot cards that move the Ally's units or Influence need an activated Ally first. */
export function plotNeedsAlly(id: string): boolean {
  const text = JSON.stringify(INTRIGUES[id]?.plot ?? []);
  return /"troops"|"influence|loseInfluence|"worm"|garrison4/.test(text);
}
/** Whether playing the card would do anything at all. */
function usable(s: SixState, seat: Seat, list: Eff[]): boolean {
  return list.some((e) => {
    switch (e.k) {
      case 'if': return condMet(s, seat, e.c) && usable(s, seat, e.e);
      case 'pay': return !cantPay(s, seat, e.cost);
      case 'or': return e.o.some((o) => (!o.c || condMet(s, seat, o.c)) && (!o.cost || !cantPay(s, seat, o.cost)) && usable(s, seat, o.e));
      case 'wall': return s.shieldWall;
      case 'worm': return wormAllowed(s);
      case 'sp': {
        if (e.id === 'garrison4') { const u = unitSeat(s, seat); return u != null && P(s, u).garrison > 0 && !s.turn?.noDeploy; }
        if (e.id === 'callToArms') return !P(s, seat).callToArms;
        if (e.id === 'shadowAlliance') return shadowAllianceMet(s, seat);
        if (e.id === 'spiceTrade') return spiceCards(P(s, seat)) >= 2;
        if (e.id.startsWith('flip')) {
          const icon = ({ flipMouse: 'mouse', flipOrnithopter: 'ornithopter', flipCrysknife: 'crysknife' } as Record<string, string>)[e.id];
          return P(s, seat).won.some((w) => w.faceUp && (w.icon === icon || w.icon === 'wild'));
        }
        if (e.id === 'retreatAny') { const u = unitSeat(s, seat); return u != null && P(s, u).troops > 0; }
        return true;
      }
      default: return true;
    }
  });
}
export function plotReason(s: SixState, seat: Seat, id: string): string | null {
  const def = INTRIGUES[id];
  if (!def?.plot) return def?.combat ? 'Keep it for the fight' : 'Keep it for the end of the game';
  if (id === 'distraction' && (s.turn?.deployed ?? 0) < 3) return 'First send 3 or more troops into the fight in one turn';
  if (!usable(s, seat, def.plot)) return 'It would do nothing now';
  return null;
}
const playablePlots = (s: SixState, seat: Seat) => P(s, seat).intrigues.filter((c) => !plotReason(s, seat, c.id));
/** At the start of a Commander's turn the Ally choice comes first, so test with each Ally. */
export function startPlots(s: SixState, seat: Seat): { card: CardInst; allies: (Seat | null)[]; reason: string | null }[] {
  const t = s.turn;
  return P(s, seat).intrigues.map((card) => {
    if (!isCommander(seat) || t?.ally != null || !plotNeedsAlly(card.id)) return { card, allies: [t?.ally ?? null], reason: plotReason(s, seat, card.id) };
    const can = alliesOf(seat).filter((a) => allyOpen(s, seat, a));
    const tries = can.map((a) => { const c = { ...s, turn: { ...t!, ally: a } }; return { a, reason: plotReason(c, seat, card.id) }; });
    const good = tries.filter((x) => !x.reason);
    return { card, allies: good.map((x) => x.a), reason: good.length ? null : tries[0]?.reason ?? null };
  });
}
/** A Commander can always activate either Ally by revealing. */
const allyOpen = (s: SixState, seat: Seat, ally: Seat) => { void s; return teamOf(seat) === teamOf(ally); };

function playIntrigue(s: SixState, seat: Seat, cuid: string, how: 'plot' | 'combat' | 'endgame') {
  const p = P(s, seat);
  const i = p.intrigues.findIndex((c) => c.uid === cuid);
  if (i < 0) throw new Error('You do not hold that Intrigue card');
  const [c] = p.intrigues.splice(i, 1);
  s.intrigueDiscard.push(c!);
  const ally = isCommander(seat) && how === 'combat' ? unitSeat(s, seat) : null;
  log(s, seat, `Played ${cardName(c!.id)}${ally != null ? ` for ${nameOf(s, ally)}` : ''}`);
  push(s, ...effs(seat, INTRIGUES[c!.id]![how]!, { src: cardName(c!.id) }));
}

// ---- Reveal turns -------------------------------------------------------------------
function revealCards(s: SixState, seat: Seat, cards: CardInst[]) {
  P(s, seat).play.push(...cards);
  s.turn!.revealed.push(...cards.map((c) => c.uid));
  for (const c of cards) addGroups(s, CARDS[c.id]!.reveal, cardName(c.id), c.uid);
}
/** Gurney gains 1 persuasion when he reveals with this much strength in the fight. */
const ALWAYS_SMILING: Cond = { strength: 10 };
function doReveal(s: SixState, seat: Seat, ally?: Seat) {
  const p = P(s, seat);
  const t = s.turn!;
  if (isCommander(seat)) {
    const a = t.ally ?? ally;
    if (a == null || teamOf(a) !== teamOf(seat) || isCommander(a)) throw new Error('Choose an Ally first');
    t.ally = a;
  }
  t.kind = 'reveal';
  const hand = p.hand;
  p.hand = [];
  log(s, seat, `${hand.length ? `Revealed ${plural(hand.length, 'card')}` : 'Revealed an empty hand'}${t.ally != null ? `, for ${nameOf(s, t.ally)}` : ''}`);
  revealCards(s, seat, hand);
  if (p.council) addGroups(s, [{ k: 'persuasion', n: 2 }], 'High Council');
  if (agentsAt(s, 'assemblyHall').some((a) => a.seat === seat)) addGroups(s, [{ k: 'persuasion', n: 1 }], 'Assembly Hall');
  if (p.swordmasterBonus) addGroups(s, [{ k: 'swords', n: 2 }], 'Swordmaster Bonus token');
  const lead: Partial<Record<LeaderId, Eff>> = {
    muaddib: { k: 'if', c: { worm: true }, e: [{ k: 'intrigue', n: 1 }] },
    amber: { k: 'sp', id: 'retreatOne' },
    gurney: { k: 'if', c: ALWAYS_SMILING, e: [{ k: 'persuasion', n: 1 }] },
    feyd: { k: 'pay', cost: { recallSpies: 1 }, e: [{ k: 'swords', n: 2 }] },
  };
  if (lead[p.leader]) addGroups(s, [lead[p.leader]!], LEADERS[p.leader].abilityName);
  push(s, { t: 'menu', seat });
}

function endTurn(s: SixState) {
  const t = s.turn!;
  const p = P(s, t.seat);
  if (t.kind === 'reveal') {
    p.revealed = true;
    p.discard.push(...p.play);
    p.play = [];
    p.callToArms = false;
    if (s.manipulated?.seat === t.seat) s.manipulated = null;
    const own = unitSeat(s, t.seat);
    if (own != null) settleSwords(s, own);
  }
  s.turn = null;
  nextTurn(s, (t.seat + 1) % 6);
}

function nextTurn(s: SixState, from: Seat) {
  for (let d = 0; d < 6; d++) {
    const seat = (from + d) % 6;
    if (P(s, seat).revealed) continue;
    s.active = seat;
    s.turn = emptyTurn(seat, 'start');
    return;
  }
  push(s, { t: 'combat', seat: s.first });
}

// ---- Rounds -------------------------------------------------------------------------
H.round = (s) => {
  s.round++;
  s.phase = 'turns';
  s.passes = 0;
  s.conflict = s.conflictDeck.shift() ?? null;
  const c = CONFLICTS[s.conflict!]!;
  log(s, null, `Round ${s.round}: ${c.name}`);
  for (const p of s.players) {
    p.revealed = false;
    p.hand.push(...drawCards(s, p.seat, 5));
  }
  push(s, { t: 'firstTurn', seat: s.first });
  const holder = c.at ? s.control[c.at] : null;
  if (holder != null && P(s, holder).supply > 0) push(s, { t: 'defend', seat: holder });
};
H.firstTurn = (s, t) => nextTurn(s, t.seat);
H.defend = (s, t) => {
  if (t.pick === 'no') return;
  if (t.pick) {
    P(s, t.seat).supply--;
    P(s, t.seat).troops++;
    return log(s, t.seat, 'Sent a troop from the supply into the fight');
  }
  const at = SPACES[CONFLICTS[s.conflict!]!.at!].name;
  yesNo(s, t, `Defend ${at}?`, `The fight is about ${at}, and you control it. You may send 1 troop from your supply for free.`, 'Send 1 troop', 'Send none');
};

// ---- Combat -------------------------------------------------------------------------
H.combat = (s) => {
  s.phase = 'combat';
  s.turn = null;
  s.passes = 0;
  for (const seat of SEATS) settleSwords(s, seat);
  s.active = s.first;
  push(s, { t: 'combatTurn', seat: s.first });
};
/** The Allies a player can play a Combat card for. */
const fightersFor = (s: SixState, seat: Seat): Seat[] => (isCommander(seat) ? alliesOf(seat) : [seat]).filter((a) => unitsOf(s, a) > 0);
H.combatTurn = (s, t) => {
  const seat = t.seat;
  s.turn = null;
  if (s.passes >= 6) return push(s, { t: 'rewards', seat: s.first });
  s.active = seat;
  const next: Task = { t: 'combatTurn', seat: (seat + 1) % 6 };
  if (t.pick && t.pick !== 'pass') {
    const [cuid, ally] = t.pick.split(':');
    s.passes = 0;
    s.turn = emptyTurn(seat, 'combat', isCommander(seat) ? Number(ally) : null);
    push(s, { t: 'endCombatCard', seat }, next);
    return playIntrigue(s, seat, cuid!, 'combat');
  }
  if (t.pick === 'pass') {
    s.passes++;
    return push(s, next);
  }
  const opts: PromptOption[] = [];
  for (const a of fightersFor(s, seat)) for (const c of P(s, seat).intrigues) {
    const def = INTRIGUES[c.id]!;
    if (!def.combat) continue;
    const probe: SixState = { ...s, turn: emptyTurn(seat, 'combat', isCommander(seat) ? a : null) };
    const ok = usable(probe, seat, def.combat);
    opts.push({ id: `${c.uid}:${a}`, label: `${def.name}${isCommander(seat) ? ` for ${nameOf(s, a)}` : ''}`, intrigue: c.id, detail: intrigueText(c.id, 'combat'), ...(ok ? {} : { disabled: 'It would do nothing now' }) });
  }
  if (!opts.some((o) => !o.disabled)) {
    s.passes++;
    return push(s, next);
  }
  ask(s, t, 'The fight', 'Play an Intrigue card to get stronger, or pass. The fight ends when everybody passes in a row.', [...opts, { id: 'pass', label: 'Pass' }], 'combat');
};
H.endCombatCard = (s) => {
  for (const seat of SEATS) settleSwords(s, seat);
  s.turn = null;
};

/** Reward places by strength. Ties take the next lower reward, as printed on page 13. */
export function combatPlaces(list: { seat: Seat; strength: number }[]): Record<Seat, 0 | 1 | 2 | 3> {
  const out: Record<Seat, 0 | 1 | 2 | 3> = {};
  list.forEach((x) => { out[x.seat] = 0; });
  let left = list.filter((x) => x.strength > 0);
  const take = () => {
    const top = Math.max(...left.map((x) => x.strength));
    const tied = left.filter((x) => x.strength === top);
    left = left.filter((x) => x.strength !== top);
    return tied;
  };
  if (!left.length) return out;
  const a = take();
  if (a.length > 1) {
    a.forEach((x) => { out[x.seat] = 2; });
    if (a.length === 2 && left.length) {
      const b = take();
      if (b.length === 1) out[b[0]!.seat] = 3;
    }
    return out;
  }
  out[a[0]!.seat] = 1;
  if (!left.length) return out;
  const b = take();
  if (b.length > 1) {
    b.forEach((x) => { out[x.seat] = 3; });
    return out;
  }
  out[b[0]!.seat] = 2;
  if (!left.length) return out;
  const c = take();
  if (c.length === 1) out[c[0]!.seat] = 3;
  return out;
}

H.rewards = (s, t) => {
  s.turn = null;
  // Two Allies on one team who tie may settle it: one concedes the greater reward.
  const str = SEATS.map((seat) => ({ seat, strength: strengthOf(s, seat) }));
  const conceded = t.list ?? [];
  const eff_ = str.map((x) => ({ ...x, strength: x.strength > 0 ? x.strength - (conceded.includes(String(x.seat)) ? 0.5 : 0) : 0 }));
  for (const team of [[2, 4], [1, 5]] as [Seat, Seat][]) {
    const key = `asked${team[0]}`;
    if (conceded.includes(key)) continue;
    const [a, b] = team.map((x) => str[x]!) as [{ seat: Seat; strength: number }, { seat: Seat; strength: number }];
    if (a.strength > 0 && a.strength === b.strength) {
      return push(s, { t: 'concede', seat: a.seat, seats: team, list: [...conceded, key], x: 'a' });
    }
  }
  const places = combatPlaces(eff_);
  s.combat = {
    id: uid(s, 'k'), round: s.round, conflict: s.conflict!,
    ranks: str.filter((x) => x.strength > 0).map((x) => ({ seat: x.seat, strength: x.strength, troops: P(s, x.seat).troops, worms: P(s, x.seat).worms, swords: P(s, x.seat).swords, place: places[x.seat]! }))
      .sort((x, y) => (x.place || 9) - (y.place || 9) || y.strength - x.strength),
  };
  const c = CONFLICTS[s.conflict!]!;
  const winner = s.combat.ranks.find((x) => x.place === 1);
  s.combat.pair = Boolean(winner && pairFor(s, winner.seat, c.id));
  if (!s.combat.ranks.length) log(s, null, 'Nobody sent troops into the fight');
  const q: Task[] = [];
  const order = [1, 2, 3].flatMap((pl) => range(0, 5).map((d) => (s.first + d) % 6).filter((seat) => places[seat] === pl));
  for (const seat of order) {
    const pl = places[seat]!;
    const list = pl === 1 ? c.first : pl === 2 ? c.second : c.third;
    log(s, seat, `Took the ${['', 'first', 'second', 'third'][pl]} prize with ${str[seat]!.strength} strength`);
    const twice = P(s, seat).worms > 0;
    q.push(...effs(seat, list, { src: c.name }));
    if (twice) q.push(...effs(seat, list.filter((e) => e.k !== 'control'), { src: `${c.name} (sandworm)` }));
    if (pl === 1) q.push({ t: 'takeConflict', seat });
  }
  push(s, ...q, { t: 'afterCombat', seat: s.first });
};
H.concede = (s, t) => {
  const [a, b] = t.seats as [Seat, Seat];
  const me = t.seat;
  const mate = me === a ? b : a;
  if (t.pick === 'yes') return push(s, { t: 'rewards', seat: s.first, list: [...t.list!, String(me)] });
  if (t.pick === 'no') {
    return t.x === 'a' ? push(s, { ...commit(t), seat: mate, x: 'b' }) : push(s, { t: 'rewards', seat: s.first, list: t.list });
  }
  yesNo(s, t, 'You and your teammate are tied', `Leave the better prize to ${nameOf(s, mate)} and take the next one? If neither of you gives way, the tie stands.`, `Leave it to ${nameOf(s, mate)}`, 'No');
};
/** The face-up card of a player that makes a pair with this Conflict card. */
export const pairFor = (s: SixState, seat: Seat, conflict: string): WonCard | undefined => {
  const { icon } = CONFLICTS[conflict]!;
  return icon === 'wild' ? undefined : P(s, seat).won.find((w) => w.faceUp && w.icon === icon);
};
H.takeConflict = (s, t) => {
  const c = CONFLICTS[s.conflict!]!;
  const p = P(s, t.seat);
  const match = pairFor(s, t.seat, c.id);
  p.won.push({ id: c.id, icon: c.icon, faceUp: !match });
  log(s, t.seat, `Kept the card ${c.name}`);
  if (match) {
    match.faceUp = false;
    score(s, t.seat, 1, `two ${small(BATTLE_ICON_NAMES[c.icon])} pictures`, 'pair');
  }
};
H.afterCombat = (s) => {
  for (const p of s.players) {
    p.supply += p.troops;
    p.troops = 0;
    p.worms = 0;
    p.swords = 0;
  }
  s.conflict = null;
  // Makers
  for (const m of MAKER_SPACES) if (!agentsAt(s, m).length) s.bonusSpice[m] = (s.bonusSpice[m] ?? 0) + 1;
  // Recall
  for (const space of SPACE_IDS) for (const a of agentsAt(s, space)) if (a.token !== 'sm') P(s, a.seat).agents.push(a.token);
  s.agents = {};
  for (const p of s.players) {
    if (p.swordmasterSent) p.agents = p.agents.filter((x) => x !== 'sm');
    p.swordmasterSent = false;
    const order: AgentToken[] = ['a1', 'a2', 'left', 'right', 'sm'];
    p.agents.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  }
  if (s.players.some((p) => p.vp >= 10) || !s.conflictDeck.length) {
    s.phase = 'endgame';
    log(s, null, 'The last fight is over');
    return push(s, ...range(0, 5).map((d): Task => ({ t: 'endgame', seat: (s.first + d) % 6 })), { t: 'final', seat: s.first });
  }
  s.first = (s.first + 1) % 6;
  push(s, { t: 'round', seat: s.first });
};

// ---- Endgame ------------------------------------------------------------------------
H.endgame = (s, t) => {
  const p = P(s, t.seat);
  s.active = t.seat;
  if (t.pick === 'done') return;
  if (t.pick === 'wild') {
    push(s, commit(t));
    return push(s, { t: 'matchWild', seat: t.seat });
  }
  if (t.pick) {
    push(s, commit(t));
    return playIntrigue(s, t.seat, t.pick, 'endgame');
  }
  const opts = p.intrigues.filter((c) => INTRIGUES[c.id]!.endgame).map((c): PromptOption => ({
    id: c.uid, label: cardName(c.id), intrigue: c.id, detail: intrigueText(c.id, 'endgame'),
    ...(usable(s, t.seat, INTRIGUES[c.id]!.endgame!) ? {} : { disabled: 'You don’t have what it asks for' }),
  }));
  const wild = p.won.some((w) => w.faceUp && w.icon === 'wild') && p.won.some((w) => w.faceUp && w.icon !== 'wild');
  if (wild) opts.push({ id: 'wild', label: 'Match your wild picture', detail: 'It makes a pair with any other card: 1 point' });
  if (!opts.some((o) => !o.disabled)) return;
  ask(s, t, 'The last points', 'Play your Endgame cards for more points, then tap Done.', [...opts, { id: 'done', label: 'Done' }], 'endgame');
};
H.matchWild = (s, t) => {
  const p = P(s, t.seat);
  const can = p.won.map((w, i) => ({ w, i })).filter(({ w }) => w.faceUp && w.icon !== 'wild');
  const go = (i: number) => {
    p.won[i]!.faceUp = false;
    p.won.find((w) => w.faceUp && w.icon === 'wild')!.faceUp = false;
    score(s, t.seat, 1, 'a picture matched with the wild one', 'pair');
  };
  if (t.pick) return go(Number(t.pick));
  if (can.length === 1) return go(can[0]!.i);
  ask(s, t, 'Match the wild picture', 'Which card makes the pair?', can.map(({ w, i }) => ({ id: String(i), label: wonName(w), detail: BATTLE_ICON_NAMES[w.icon] })));
};
H.final = (s) => {
  const sum = (team: Team) => s.players.filter((p) => p.team === team).reduce((a, p) => ({
    vp: a.vp + p.vp, spice: a.spice + p.spice, solari: a.solari + p.solari, water: a.water + p.water, garrison: a.garrison + p.garrison,
  }), { vp: 0, spice: 0, solari: 0, water: 0, garrison: 0 });
  const teams = { muaddib: sum('muaddib'), shaddam: sum('shaddam') };
  const steps = [['vp', 'points'], ['spice', 'spice'], ['solari', 'Solari'], ['water', 'water'], ['garrison', 'troops in the garrison']] as const;
  let winners: Team[] = ['muaddib', 'shaddam'];
  let decidedBy = 'nothing';
  for (const [k, label] of steps) {
    if (teams.muaddib[k] === teams.shaddam[k]) continue;
    winners = [teams.muaddib[k] > teams.shaddam[k] ? 'muaddib' : 'shaddam'];
    decidedBy = label;
    break;
  }
  s.final = { teams, winners, decidedBy };
  s.phase = 'over';
  s.turn = null;
  log(s, null, winners.length === 2 ? 'Both teams win together' : `${winners[0] === 'muaddib' ? "Muad'Dib" : 'Shaddam'}’s team wins`);
};

// ---- Public API ---------------------------------------------------------------------
/** The seat the game is waiting for, or null when it is over. */
export const waitingSeat = (s: SixState): Seat | null => (s.phase === 'over' ? null : s.prompt ? s.prompt.seat : s.active);

export function applyAction(state: SixState, a: SixAction): SixState {
  const s = clone(state);
  applyInPlace(s, a);
  return s;
}
/** Same as `applyAction`, but changes the given state. The AI uses it on its own copies. */
export function applyInPlace(s: SixState, a: SixAction) {
  if (a.type === 'stand-in' || a.type === 'take-over') {
    const news = s.phase === 'over' ? null : changeSeat(s.players, a);
    if (news) log(s, null, news);
    return;
  }
  if (s.phase === 'over') throw new Error('The game is over');
  if (a.seat !== waitingSeat(s)) throw new Error(`It is ${nameOf(s, waitingSeat(s)!)}’s decision`);
  s.step = (s.step ?? 0) + 1;
  if (a.type === 'choose') {
    const q = s.prompt;
    const o = q?.options.find((x) => x.id === a.id);
    if (!q || !o) throw new Error('That choice is not available');
    if (o.disabled) throw new Error(o.disabled);
    s.prompt = null;
    if (a.id === 'back') s.turn!.groups.push(q.task.g!);
    else push(s, { ...q.task, pick: a.id });
    return run(s);
  }
  if (s.prompt || s.turn?.kind !== 'start') throw new Error('Finish the current decision first');
  if (a.type === 'send') doSend(s, a);
  else if (a.type === 'reveal') doReveal(s, a.seat, a.ally);
  else {
    const entry = startPlots(s, a.seat).find((x) => x.card.uid === a.uid);
    if (!entry) throw new Error('You do not hold that Intrigue card');
    if (entry.reason) throw new Error(entry.reason);
    if (entry.allies[0] != null && s.turn.ally == null) {
      const ally = a.ally ?? (entry.allies.length === 1 ? entry.allies[0] : undefined);
      if (ally == null || !entry.allies.includes(ally)) throw new Error('Choose an Ally first');
      s.turn.ally = ally;
      log(s, a.seat, `Chose ${nameOf(s, ally)} for this turn`);
    }
    playIntrigue(s, a.seat, a.uid, 'plot');
  }
  run(s);
}

/** Every legal action for the seat the game is waiting for. */
export function legalActions(s: SixState): SixAction[] {
  const seat = waitingSeat(s);
  if (seat == null) return [];
  if (s.prompt) return s.prompt.options.filter((o) => !o.disabled).map((o) => ({ type: 'choose', seat, id: o.id }));
  const out: SixAction[] = [];
  const p = P(s, seat);
  if (p.agents.length) {
    const seen = new Set<string>();
    for (const c of p.hand) {
      if (seen.has(c.id)) continue;
      seen.add(c.id);
      for (const space of SPACE_IDS) {
        const chk = checkSend(s, seat, c.uid, space);
        if (!chk.ok) continue;
        for (const x of chk.tokens) for (const recall of chk.infiltrate.length ? chk.infiltrate : [undefined]) {
          out.push({ type: 'send', seat, uid: c.uid, space, token: x.token, ...(x.ally != null ? { ally: x.ally } : {}), ...(recall ? { recall } : {}) });
        }
      }
    }
  }
  if (isCommander(seat)) {
    for (const a of s.turn?.ally != null ? [s.turn.ally] : alliesOf(seat)) out.push({ type: 'reveal', seat, ally: a });
  } else out.push({ type: 'reveal', seat });
  for (const x of startPlots(s, seat)) if (!x.reason) for (const a of x.allies) out.push({ type: 'intrigue', seat, uid: x.card.uid, ...(a != null && s.turn?.ally == null ? { ally: a } : {}) });
  return out;
}

/** Strength and persuasion a Reveal turn would give right now, before any choices. */
export function revealPreview(s: SixState, seat: Seat): { persuasion: number; swords: number } {
  const c = clone(s);
  let persuasion = 0;
  let swords = 0;
  const p = P(c, seat);
  const add = (list: Eff[], id: string) => list.forEach((e) => {
    if (e.k === 'persuasion') persuasion += e.n;
    else if (e.k === 'swords') swords += e.n;
    else if (e.k === 'if' && condMet(c, seat, e.c, id)) add(e.e, id);
    else if (e.k === 'sp' && e.id === 'perFremen') persuasion += 2 * p.play.filter((x) => CARDS[x.id]!.factions.includes('F')).length;
    else if (e.k === 'sp' && e.id === 'perContract') persuasion += p.completed.length;
    else if (e.k === 'sp' && e.id === 'perEmperor') swords += hand.filter((x) => CARDS[x.id]!.factions.includes('E')).length;
  });
  const hand = [...p.hand];
  p.play.push(...hand);
  hand.forEach((x) => add(CARDS[x.id]!.reveal, x.uid));
  if (p.council) persuasion += 2;
  if (agentsAt(c, 'assemblyHall').some((a) => a.seat === seat)) persuasion += 1;
  if (p.swordmasterBonus) swords += 2;
  p.swords += swords;
  if (p.leader === 'gurney' && condMet(c, seat, ALWAYS_SMILING)) persuasion += 1;
  return { persuasion, swords };
}
