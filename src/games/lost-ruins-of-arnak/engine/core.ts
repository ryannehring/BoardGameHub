import { shuffleArray, stepMulberry32 } from '../../../hub/random';
import { listNames } from '../../../hub/words';
import { cardDef } from '../data/cards';
import {
  ASSISTANTS,
  GUARDIANS,
  SITE_SLOTS,
  SITE_TILES,
  TEMPLE_POINTS,
  IDOL_SLOT_POINTS,
  boardSide,
  researchSpace,
  type BoardSideDef,
} from '../data/board';
import type {
  ArnakCutsceneEvent,
  ArnakState,
  CardInst,
  Effect,
  Occupant,
  PaymentSpec,
  PlayerState,
  Res,
  ResBag,
  ResearchSpaceId,
  ScoreBreakdown,
  SiteState,
  TravelIcon,
} from '../types';

export const RES_KEYS: Res[] = ['coin', 'compass', 'tablet', 'arrowhead', 'jewel'];
export const RES_LABEL: Record<Res, string> = {
  coin: 'coin',
  compass: 'compass',
  tablet: 'tablet',
  arrowhead: 'arrowhead',
  jewel: 'jewel',
};

/** A copy of plain data. Written out, because the computer player tries hundreds of moves on copies of the match. */
export function clone<T>(v: T): T {
  if (typeof v !== 'object' || v === null) return v;
  if (Array.isArray(v)) return v.map((x) => clone(x)) as T;
  const out: Record<string, unknown> = {};
  for (const k in v) if (v[k] !== undefined) out[k] = clone(v[k]);
  return out as T;
}

/** Deterministic mulberry32 RNG stored in the state so LAN replays stay consistent. */
export function nextRandom(state: ArnakState): number {
  const step = stepMulberry32(state.rng);
  state.rng = step.state;
  return step.value;
}

export function shuffle<T>(state: ArnakState, items: readonly T[]): T[] {
  return shuffleArray(items, () => nextRandom(state));
}

export function newUid(state: ArnakState): string {
  state.uidCounter += 1;
  return 'c' + state.uidCounter;
}

export function makeCard(state: ArnakState, id: string): CardInst {
  return { uid: newUid(state), id };
}

export function addLog(state: ArnakState, player: number | null, text: string, gain?: ResBag): void {
  const n = (state.log[state.log.length - 1]?.n ?? 0) + 1;
  state.log.push({ n, player, text, ...(state.turnNo ? { turn: state.turnNo } : {}), ...(gain ? { gain } : {}) });
  if (state.log.length > 160) state.log.splice(0, state.log.length - 160);
}

/** Emit a structured, JSON-serializable cutscene event for UI pop-ups (never parsed from logs). */
export function emitCutscene(
  state: ArnakState,
  event: Omit<ArnakCutsceneEvent, 'seq'>
): void {
  const seq = (state.cutsceneSeq ?? 0) + 1;
  state.cutsceneSeq = seq;
  state.lastCutscene = { ...event, seq };
}

export function cur(state: ArnakState): PlayerState {
  return state.players[state.turn.player];
}

/** "2 coins", "1 jewel": one entry for each kind. */
export const bagParts = (bag: ResBag): string[] =>
  RES_KEYS.filter((k) => (bag[k] ?? 0) > 0).map((k) => {
    const n = bag[k] ?? 0;
    const name = RES_LABEL[k];
    return `${n} ${n === 1 ? name : name === 'compass' ? 'compasses' : name + 's'}`;
  });

export const describeBag = (bag: ResBag): string => listNames(bagParts(bag)) || 'nothing';

export function bagTotal(bag: ResBag): number {
  return RES_KEYS.reduce((s, k) => s + (bag[k] ?? 0), 0);
}

export function addBags(a: ResBag, b: ResBag): ResBag {
  const out: ResBag = {};
  for (const k of RES_KEYS) {
    const v = (a[k] ?? 0) + (b[k] ?? 0);
    if (v) out[k] = v;
  }
  return out;
}

export function discountBag(cost: ResBag, discount: ResBag | undefined): ResBag {
  const out: ResBag = {};
  for (const k of RES_KEYS) {
    const v = Math.max(0, (cost[k] ?? 0) - (discount?.[k] ?? 0));
    if (v) out[k] = v;
  }
  return out;
}

export function canAfford(p: PlayerState, bag: ResBag): boolean {
  return RES_KEYS.every((k) => p.res[k] >= (bag[k] ?? 0));
}

export function spend(p: PlayerState, bag: ResBag): void {
  for (const k of RES_KEYS) p.res[k] -= bag[k] ?? 0;
}

export function gain(p: PlayerState, bag: ResBag): void {
  for (const k of RES_KEYS) p.res[k] += bag[k] ?? 0;
}

// ---------------------------------------------------------------- cards & decks

export function drawCards(p: PlayerState, n: number): number {
  let drawn = 0;
  for (let i = 0; i < n; i++) {
    const c = p.deck.shift();
    if (!c) break;
    p.hand.push(c);
    drawn++;
  }
  return drawn;
}

export function gainFear(state: ArnakState, p: PlayerState): void {
  if (state.board.fearDeck > 0) {
    state.board.fearDeck -= 1;
    p.play.push(makeCard(state, 'fear'));
  } else {
    p.fearTiles += 1;
  }
}

/** Send a card to its exile pile. Fear cards go back to the Fear deck. */
export function exileCardId(state: ArnakState, id: string): void {
  const def = cardDef(id);
  if (def.kind === 'fear') state.board.fearDeck += 1;
  else if (def.kind === 'item') state.board.itemExile.push(id);
  else if (def.kind === 'artifact') state.board.artifactExile.push(id);
}

export function removeFrom(list: CardInst[], uid: string): CardInst | null {
  const i = list.findIndex((c) => c.uid === uid);
  if (i < 0) return null;
  return list.splice(i, 1)[0];
}

export function allCards(p: PlayerState): CardInst[] {
  return [...p.deck, ...p.hand, ...p.play];
}

// ---------------------------------------------------------------- board helpers

export function placedArchaeologists(state: ArnakState, player: number): { site: number; space: number }[] {
  const out: { site: number; space: number }[] = [];
  for (const s of state.board.sites) {
    s.spaces.forEach((o, i) => {
      if (o && o.player === player) out.push({ site: s.index, space: i });
    });
  }
  return out;
}

/** A piece that comes onto the board: the smallest number none of this owner's pieces there has. */
export function newArchaeologist(state: ArnakState, player: number): Occupant {
  const used = new Set(state.board.sites.flatMap((s) => s.spaces.map((o) => (o?.player === player ? o.n : 0))));
  let n = 1;
  while (used.has(n)) n++;
  return { player, n };
}

export function availableArchaeologists(state: ArnakState, player: number): number {
  return 2 - placedArchaeologists(state, player).length;
}

export function isDiscovered(site: SiteState): boolean {
  return site.level === 0 || site.tile !== null;
}

export function siteOccupied(site: SiteState): boolean {
  return site.spaces.some((s) => s !== null);
}

export function playerOnSite(site: SiteState, player: number): boolean {
  return site.spaces.some((s) => s?.player === player);
}

export function otherOnSite(site: SiteState, player: number): boolean {
  return site.spaces.some((s) => s !== null && s.player !== player);
}

export function freeSpaces(site: SiteState): number[] {
  const out: number[] = [];
  site.spaces.forEach((o, i) => {
    if (!o && !site.blocked[i]) out.push(i);
  });
  return out;
}

export function siteEffect(site: SiteState): Effect[] {
  if (site.level === 0) return SITE_SLOTS[site.index].effect ?? [];
  const tile = SITE_TILES.find((t) => t.id === site.tile);
  return tile ? tile.effect : [];
}

export function siteName(site: SiteState): string {
  if (site.level === 0) return SITE_SLOTS[site.index].name ?? `Site ${site.index + 1}`;
  return `Level-${site.level} site ${site.index - (site.level === 1 ? 4 : 12)}`;
}

export function guardianDef(id: string) {
  const g = GUARDIANS.find((x) => x.id === id);
  if (!g) throw new Error('Unknown guardian ' + id);
  return g;
}

export function assistantDef(id: string) {
  const a = ASSISTANTS.find((x) => x.id === id);
  if (!a) throw new Error('Unknown assistant ' + id);
  return a;
}

/** Card row: slots [0, round-1] hold artifacts, [round, 5] hold items. */
export function artifactSlots(state: ArnakState): number[] {
  return Array.from({ length: Math.min(state.round, 6) }, (_, i) => i);
}

export function itemSlots(state: ArnakState): number[] {
  const out: number[] = [];
  for (let i = Math.min(state.round, 6); i < 6; i++) out.push(i);
  return out;
}

export function refillCardRow(state: ArnakState): void {
  const row = state.board.cardRow;
  const arts = artifactSlots(state);
  if (state.board.artifactDeck.length > 0) {
    const present = arts.map((i) => row[i]).filter((c): c is string => !!c);
    arts.forEach((i) => (row[i] = null));
    // slide toward the moon staff (rightmost artifact slot)
    for (let k = 0; k < present.length; k++) row[arts[arts.length - present.length + k]] = present[k];
    for (const i of arts) {
      if (row[i] === null && state.board.artifactDeck.length > 0) row[i] = state.board.artifactDeck.shift()!;
    }
  }
  const items = itemSlots(state);
  if (state.board.itemDeck.length > 0) {
    const present = items.map((i) => row[i]).filter((c): c is string => !!c);
    items.forEach((i) => (row[i] = null));
    for (let k = 0; k < present.length; k++) row[items[k]] = present[k];
    for (let j = items.length - 1; j >= 0; j--) {
      const i = items[j];
      if (row[i] === null && state.board.itemDeck.length > 0) row[i] = state.board.itemDeck.shift()!;
    }
  }
}

// ---------------------------------------------------------------- travel payment

const TRAVEL_RANK: Record<TravelIcon, number> = { boot: 0, car: 1, ship: 1, plane: 2 };

/** Does a multiset of provided icons cover a travel cost? Planes pay for anything; cars and ships pay for themselves and boots. */
export function travelCovers(provided: TravelIcon[], cost: TravelIcon[]): boolean {
  const avail = { boot: 0, car: 0, ship: 0, plane: 0 } as Record<TravelIcon, number>;
  for (const p of provided) avail[p]++;
  const need = { boot: 0, car: 0, ship: 0, plane: 0 } as Record<TravelIcon, number>;
  for (const c of cost) need[c]++;
  // planes in the cost only by planes
  if (avail.plane < need.plane) return false;
  avail.plane -= need.plane;
  for (const t of ['car', 'ship'] as const) {
    const use = Math.min(avail[t], need[t]);
    avail[t] -= use;
    const rest = need[t] - use;
    if (rest > avail.plane) return false;
    avail.plane -= rest;
  }
  const leftover = avail.boot + avail.car + avail.ship + avail.plane;
  return leftover >= need.boot;
}

export function cardTravel(p: PlayerState, id: string): TravelIcon[] {
  const icons = cardDef(id).travel;
  return p.allPlanes ? icons.map(() => 'plane') : icons;
}

export function poolTravel(p: PlayerState, icon: TravelIcon): TravelIcon {
  return p.allPlanes ? 'plane' : icon;
}

export interface PaymentCheck {
  ok: boolean;
  error?: string;
  icons: TravelIcon[];
}

export function checkPayment(
  state: ArnakState,
  p: PlayerState,
  pay: PaymentSpec,
  cost: TravelIcon[],
  discount: TravelIcon[],
  coinsReserved = 0
): PaymentCheck {
  const icons: TravelIcon[] = [...discount];
  const seen = new Set<string>();
  for (const uid of pay.cards) {
    if (seen.has(uid)) return { ok: false, error: 'Card used twice.', icons };
    seen.add(uid);
    const c = p.hand.find((x) => x.uid === uid);
    if (!c) return { ok: false, error: 'That card is not in your hand.', icons };
    if (pay.useUp === uid) return { ok: false, error: 'A card cannot be used up and spent for travel.', icons };
    icons.push(...cardTravel(p, c.id));
  }
  if (pay.coinPlanes < 0 || p.res.coin - coinsReserved < pay.coinPlanes * 2) {
    return { ok: false, error: 'Not enough coins to hire a plane.', icons };
  }
  for (let i = 0; i < pay.coinPlanes; i++) icons.push('plane');
  const poolSeen = new Set<number>();
  for (const i of pay.pool) {
    if (poolSeen.has(i) || i < 0 || i >= state.turn.pool.length) return { ok: false, error: 'Invalid travel token.', icons };
    poolSeen.add(i);
    icons.push(poolTravel(p, state.turn.pool[i]));
  }
  if (!travelCovers(icons, cost)) return { ok: false, error: 'That does not cover the travel cost.', icons };
  return { ok: true, icons };
}

export function applyPayment(state: ArnakState, p: PlayerState, pay: PaymentSpec): void {
  for (const uid of pay.cards) {
    const c = removeFrom(p.hand, uid);
    if (c) p.play.push(c);
  }
  p.res.coin -= pay.coinPlanes * 2;
  const idx = [...pay.pool].sort((a, b) => b - a);
  for (const i of idx) state.turn.pool.splice(i, 1);
}

export const EMPTY_PAYMENT: PaymentSpec = { cards: [], coinPlanes: 0, pool: [] };

/**
 * Find the cheapest way to pay a travel cost (used by the AI and as the UI's suggested payment).
 * Prefers Fear cards and pool tokens, then cards with weak effects, and hires planes last.
 */
export function findPayment(
  state: ArnakState,
  p: PlayerState,
  cost: TravelIcon[],
  discount: TravelIcon[] = [],
  coinsReserved = 0,
  exclude: string[] = []
): PaymentSpec | null {
  if (travelCovers(discount, cost)) return { cards: [], coinPlanes: 0, pool: [] };
  const hand = p.hand.filter((c) => !exclude.includes(c.uid));
  const cardCost = (c: CardInst) => {
    const d = cardDef(c.id);
    if (d.kind === 'fear') return 0.1;
    if (d.kind === 'funding' || d.kind === 'exploration') return 1;
    if (d.kind === 'artifact') return 2.2 + d.points * 0.2;
    return 1.6 + d.points * 0.2;
  };
  let best: { pay: PaymentSpec; score: number } | null = null;
  const n = Math.min(hand.length, 10);
  const poolIdx = state.turn.pool.map((_, i) => i);
  const maxPlanes = Math.max(0, Math.floor((p.res.coin - coinsReserved) / 2));
  for (let mask = 0; mask < 1 << n; mask++) {
    const cards: string[] = [];
    let score = 0;
    for (let i = 0; i < n; i++) {
      if (mask & (1 << i)) {
        cards.push(hand[i].uid);
        score += cardCost(hand[i]);
      }
    }
    if (best && score >= best.score) continue;
    for (let planes = 0; planes <= Math.min(maxPlanes, cost.length); planes++) {
      for (let usePool = 0; usePool <= 1; usePool++) {
        const pay: PaymentSpec = { cards, coinPlanes: planes, pool: usePool ? poolIdx : [] };
        const s = score + planes * 2.6 + (usePool ? 0.05 * poolIdx.length : 0);
        if (best && s >= best.score) continue;
        if (checkPayment(state, p, pay, cost, discount, coinsReserved).ok) best = { pay, score: s };
      }
    }
  }
  if (!best) return null;
  // trim pool tokens that are not needed
  if (best.pay.pool.length) {
    const trimmed = { ...best.pay, pool: [...best.pay.pool] };
    for (let i = trimmed.pool.length - 1; i >= 0; i--) {
      const attempt = { ...trimmed, pool: trimmed.pool.filter((_, j) => j !== i) };
      if (checkPayment(state, p, attempt, cost, discount, coinsReserved).ok) trimmed.pool = attempt.pool;
    }
    best.pay = trimmed;
  }
  return best.pay;
}

// ---------------------------------------------------------------- research

export function researchRow(space: ResearchSpaceId): number {
  // Space ids carry their row on both sides of the board.
  return space === 'start' ? 0 : space === 'temple' ? 8 : Number(space[1]);
}

export interface ResearchOption {
  token: 'glass' | 'book';
  dest: ResearchSpaceId;
  cost: ResBag;
  /** The bridge also costs an idol from the supply crates (Snake Temple). */
  idol?: boolean;
}

export function researchOptions(state: ArnakState, p: PlayerState, tokenFilter?: 'glass' | 'book'): ResearchOption[] {
  const out: ResearchOption[] = [];
  const side = boardSide(state);
  for (const token of ['glass', 'book'] as const) {
    if (tokenFilter && token !== tokenFilter) continue;
    const from = p[token];
    for (const dest of researchSpace(side, from).next) {
      if (token === 'book') {
        if (dest === 'temple') continue;
        if (researchRow(dest) > researchRow(p.glass)) continue;
      }
      const def = researchSpace(side, dest);
      out.push(def.idol ? { token, dest, cost: def.cost, idol: true } : { token, dest, cost: def.cost });
    }
  }
  return out;
}

/** Can the player pay for this step? Discounts never cover the idol; a free move waives the whole cost. */
export function canPayResearch(p: PlayerState, o: ResearchOption, discount?: ResBag, free = false): boolean {
  return free || ((!o.idol || p.idols > 0) && canAfford(p, discountBag(o.cost, discount)));
}

export function researchPoints(space: ResearchSpaceId, token: 'glass' | 'book', templeOrder: number | null, side: BoardSideDef): number {
  if (space === 'temple') return templeOrder !== null ? TEMPLE_POINTS[Math.min(templeOrder, 3)] : 0;
  const row = side.rows[researchRow(space)];
  return token === 'glass' ? row.glassPoints : row.bookPoints;
}

// ---------------------------------------------------------------- scoring

/** `state` supplies the board side, whose research rows score differently. */
export function scorePlayer(p: PlayerState, state: Pick<ArnakState, 'boardSide'>): ScoreBreakdown {
  const side = boardSide(state);
  const research = researchPoints(p.glass, 'glass', p.templeOrder, side) + researchPoints(p.book, 'book', null, side);
  const temple = p.templeTiles.reduce((a, b) => a + b, 0);
  const slotted = p.idolSlots.filter(Boolean).length;
  const emptySlotPts = p.idolSlots.reduce((s, used, i) => s + (used ? 0 : IDOL_SLOT_POINTS[i]), 0);
  const idols = (p.idols + slotted) * 3 + emptySlotPts;
  const guardians = p.guardians.length * 5;
  let cards = 0;
  let fearCards = 0;
  for (const c of allCards(p)) {
    const d = cardDef(c.id);
    if (d.kind === 'fear') fearCards++;
    else cards += d.points;
  }
  const fear = 0 - fearCards - p.fearTiles * 2;
  const total = research + temple + idols + guardians + cards + fear;
  return { research, temple, idols, guardians, cards, fear, total };
}

/**
 * Solo result. The rulebook: more points wins; ties go to whoever reached the Lost Temple first,
 * then to the higher research score; otherwise it stays a tie.
 */
export function soloOutcome(
  you: { total: number; research: number; templeOrder: number | null },
  rival: { total: number; research: number; templeOrder: number | null },
): 'won' | 'lost' | 'tie' {
  const temple = (order: number | null) => (order === null ? Infinity : order);
  const cmp =
    you.total - rival.total ||
    temple(rival.templeOrder) - temple(you.templeOrder) ||
    you.research - rival.research;
  return cmp > 0 ? 'won' : cmp < 0 ? 'lost' : 'tie';
}

export function scoreRival(state: ArnakState): ScoreBreakdown | null {
  const r = state.rival;
  if (!r) return null;
  const research = researchPoints(r.glass, 'glass', r.templeOrder, boardSide(state));
  const temple = r.templeTiles.reduce((a, b) => a + b, 0);
  const idols = r.idolsUnique.length * 3 + r.idolsDupes * 2;
  const guardians = r.guardians.length * 5;
  const cards = r.cards.reduce((s, id) => s + cardDef(id).points, 0);
  const total = research + temple + idols + guardians + cards;
  return { research, temple, idols, guardians, cards, fear: 0, total };
}
