import { generateCryptoSeed, resolveGameSeed } from '../../../hub/random';
import { distinctNames, listNames } from '../../../hub/words';
import { ARTIFACTS, BASIC_CARDS, ITEMS, cardDef } from '../data/cards';
import {
  ASSISTANTS,
  BONUS_EFFECT,
  BONUS_POOL,
  DISCOVER_COST,
  GUARDIANS,
  IDOL_POOL,
  IDOL_REWARD,
  IDOL_SLOT_OPTIONS,
  SITE_TILES,
  STARTING_RESOURCES,
  TEMPLE_STACKS,
  boardSide,
  researchSpace,
  type BonusSlot,
} from '../data/board';
import type {
  AnswerValue,
  ArnakAction,
  ArnakState,
  BoardSide,
  BonusType,
  CardInst,
  Effect,
  PaymentSpec,
  Pending,
  PlayerColor,
  PlayerState,
  ResBag,
  ResearchSpaceId,
  ResearchToken,
  RoundNote,
  SiteLevel,
  SiteState,
  TravelIcon,
} from '../types';
import {
  addBags,
  addLog,
  applyPayment,
  assistantDef,
  availableArchaeologists,
  canAfford,
  canPayResearch,
  checkPayment,
  clone,
  cur,
  describeBag,
  discountBag,
  drawCards,
  emitCutscene,
  exileCardId,
  freeSpaces,
  gain,
  gainFear,
  guardianDef,
  isDiscovered,
  itemSlots,
  artifactSlots,
  makeCard,
  newArchaeologist,
  otherOnSite,
  placedArchaeologists,
  playerOnSite,
  refillCardRow,
  removeFrom,
  researchOptions,
  researchPoints,
  researchRow,
  scorePlayer,
  scoreRival,
  shuffle,
  soloOutcome,
  siteEffect,
  siteName,
  siteOccupied,
  spend,
} from './core';
import { rivalSetupRound, rivalTakeTurn } from './rival';
import { describeEffects, describeTravel, theCard, theSite } from './words';

export * from './core';

export interface NewPlayerSpec {
  name: string;
  color: PlayerColor;
  isAi: boolean;
}

export interface CreateOptions {
  players: NewPlayerSpec[];
  seed?: number;
  /** Solo game against the rival expedition; 0-5 red tiles. */
  soloDifficulty?: number;
  /** Side of the main board; the Bird Temple unless chosen. */
  side?: BoardSide;
}

const COLOR_ORDER: PlayerColor[] = ['red', 'blue', 'yellow', 'green'];

export function createArnakGame(opts: CreateOptions): ArnakState {
  const n = opts.players.length;
  if (n < 1 || n > 4) throw new Error('Arnak needs 1-4 players');
  const solo = n === 1;
  const stackCount = solo ? 2 : n;
  const seed = opts.seed !== undefined ? resolveGameSeed(opts.seed) : generateCryptoSeed();
  const state: ArnakState = {
    version: 1,
    ...(opts.side === 'snake' ? { boardSide: 'snake' as const } : {}),
    seed,
    players: [],
    round: 1,
    startPlayer: 0,
    turn: { player: 0, mainDone: false, pool: [] },
    board: {
      sites: [],
      cardRow: [null, null, null, null, null, null],
      itemDeck: [],
      artifactDeck: [],
      itemExile: [],
      artifactExile: [],
      fearDeck: 19 - 2 * n,
      siteStacks: { 1: [], 2: [] },
      guardianStack: [],
      assistantStacks: [[], [], []],
      researchBonus: {},
      lostTempleBonus: [],
      templeStacks: TEMPLE_STACKS.map(() => stackCount),
      templeArrivals: 0,
    },
    pending: null,
    queue: [],
    rival: null,
    rivalTurn: false,
    log: [],
    uidCounter: 0,
    rng: seed >>> 0,
    gameOver: false,
    finalScores: null,
    rivalScore: null,
    winners: [],
    lastEvent: null,
    turnNo: 1,
  };

  const side = boardSide(state);

  // Sites, idols and stacks
  const idols = shuffle(state, IDOL_POOL);
  const blockedSecond: boolean[] = [false, false, false, false, false];
  if (n <= 2) blockedSecond.fill(true);
  else if (n === 3) shuffle(state, [0, 1, 2, 3, 4]).slice(0, 3).forEach((i) => (blockedSecond[i] = true));
  state.board.sites = side.sites.map((slot) => {
    const site: SiteState = {
      index: slot.index,
      level: slot.level,
      tile: null,
      idols: [],
      guardian: null,
      spaces: slot.spaces.map(() => null),
      blocked: slot.spaces.map((_, i) => slot.level === 0 && i === 1 && blockedSecond[slot.index]),
    };
    if (slot.level === 1) site.idols = [idols.shift()!];
    if (slot.level === 2) site.idols = [idols.shift()!, idols.shift()!];
    return site;
  });
  state.board.siteStacks[1] = shuffle(state, SITE_TILES.filter((t) => t.level === 1).map((t) => t.id));
  state.board.siteStacks[2] = shuffle(state, SITE_TILES.filter((t) => t.level === 2).map((t) => t.id));
  state.board.guardianStack = shuffle(state, GUARDIANS.map((g) => g.id));
  const assistants = shuffle(state, ASSISTANTS.map((a) => a.id));
  if (side.rescue) {
    // One survivor per player waits on the research track; the supply gets two stacks of 3 and the rest.
    state.board.rescueStack = assistants.splice(0, stackCount);
    state.board.assistantStacks = [assistants.slice(0, 3), assistants.slice(3, 6), assistants.slice(6)];
  } else state.board.assistantStacks = [assistants.slice(0, 4), assistants.slice(4, 8), assistants.slice(8, 12)];

  // Card decks and row
  state.board.itemDeck = shuffle(state, ITEMS.map((c) => c.id));
  state.board.artifactDeck = shuffle(state, ARTIFACTS.map((c) => c.id));
  state.board.cardRow[0] = state.board.artifactDeck.shift()!;
  for (let i = 1; i < 6; i++) state.board.cardRow[i] = state.board.itemDeck.shift()!;

  // Research bonus tiles
  const bonus = shuffle(state, BONUS_POOL);
  state.board.lostTempleBonus = bonus.splice(0, stackCount);
  const getsTile = (slot: BonusSlot) => slot === 'all' || n >= (slot === '4' ? 4 : 3);
  for (const space of Object.values(side.spaces)) {
    if (space.bonusRow) {
      state.board.rowBonus = space.bonusRow.map((slot) => (getsTile(slot) ? bonus.shift()! : null));
    }
    if (!space.bonus || !getsTile(space.bonus)) continue;
    state.board.researchBonus[space.id] = bonus.shift() as BonusType;
  }

  // Players
  const usedColors = new Set<PlayerColor>();
  state.players = opts.players.map((spec, i) => {
    let color = spec.color;
    if (usedColors.has(color)) color = COLOR_ORDER.find((c) => !usedColors.has(c)) ?? color;
    usedColors.add(color);
    const p: PlayerState = {
      id: 'p' + (i + 1),
      name: spec.name || `Explorer ${i + 1}`,
      color,
      isAi: spec.isAi,
      res: { coin: 0, compass: 0, tablet: 0, arrowhead: 0, jewel: 0 },
      deck: [],
      hand: [],
      play: [],
      idols: 0,
      idolSlots: [false, false, false, false],
      guardians: [],
      assistants: [],
      glass: 'start',
      book: 'start',
      templeOrder: null,
      templeTiles: [],
      fearTiles: 0,
      passed: false,
      noGuardianFear: false,
      allPlanes: false,
    };
    const basics = BASIC_CARDS.map((c) => makeCard(state, c.id));
    p.deck = shuffle(state, [...basics, makeCard(state, 'fear'), makeCard(state, 'fear')]);
    // solo human plays second
    gain(p, STARTING_RESOURCES[solo ? 1 : i]);
    drawCards(p, 5);
    return p;
  });

  if (solo) {
    state.rival = {
      difficulty: Math.max(0, Math.min(5, opts.soloDifficulty ?? 2)),
      stack: [],
      used: [],
      arrows: {},
      glass: 'start',
      templeOrder: null,
      cards: [],
      guardians: [],
      idolsUnique: [],
      idolsDupes: 0,
      templeTiles: [],
      assistantsTaken: 0,
      lastAction: null,
    };
    rivalSetupRound(state, true);
    state.rivalTurn = true;
  }

  addLog(state, null, `Round 1 began. ${solo ? 'The rival' : state.players[0].name} starts.`);
  return state;
}

// ---------------------------------------------------------------- effect queue

function enqueueFront(state: ArnakState, effects: Effect[]): void {
  state.queue.unshift(...clone(effects));
}

function setPending(state: ArnakState, pending: Pending): void {
  state.pending = pending;
}

export function runQueue(state: ArnakState): void {
  let guard = 0;
  while (!state.pending && state.queue.length > 0 && guard++ < 500) {
    const e = state.queue.shift()!;
    applyEffect(state, e);
  }
}

const plural = (n: number, one: string): string => `${n} ${one}${n === 1 ? '' : 's'}`;

function hasExileTargets(p: PlayerState): boolean {
  return p.hand.length + p.play.length > 0 || p.fearTiles > 0;
}

export function eligibleOvercome(state: ArnakState, player: number, notOccupiedByOthers: boolean): number[] {
  return state.board.sites
    .filter((s) => s.guardian && (notOccupiedByOthers ? !otherOnSite(s, player) : playerOnSite(s, player)))
    .map((s) => s.index);
}

export function eligibleActivate(state: ArnakState, player: number, levels: SiteLevel[], unoccupied: boolean, mine: boolean): number[] {
  return state.board.sites
    .filter((s) => levels.includes(s.level) && isDiscovered(s))
    .filter((s) => (unoccupied ? !siteOccupied(s) : true))
    .filter((s) => (mine ? playerOnSite(s, player) : true))
    .map((s) => s.index);
}

export function digTargets(state: ArnakState): { site: number; space: number; cost: TravelIcon[] }[] {
  const out: { site: number; space: number; cost: TravelIcon[] }[] = [];
  for (const s of state.board.sites) {
    if (!isDiscovered(s)) continue;
    for (const sp of freeSpaces(s)) out.push({ site: s.index, space: sp, cost: boardSide(state).sites[s.index].spaces[sp] });
  }
  return out;
}

export function discoverTargets(state: ArnakState): { site: number; cost: TravelIcon[]; compasses: number }[] {
  return state.board.sites
    .filter((s) => s.level > 0 && !isDiscovered(s) && state.board.siteStacks[s.level as 1 | 2].length > 0)
    .map((s) => ({ site: s.index, cost: boardSide(state).sites[s.index].spaces[0], compasses: DISCOVER_COST[s.level as 1 | 2] }));
}

function applyEffect(state: ArnakState, e: Effect): void {
  const pi = state.turn.player;
  const p = state.players[pi];
  switch (e.k) {
    case 'gain':
      gain(p, e.r);
      addLog(state, pi, `${p.name} got ${describeBag(e.r)}.`, e.r);
      return;
    case 'spend':
      spend(p, e.r);
      return;
    case 'fear':
      gainFear(state, p);
      addLog(state, pi, `${p.name} got a Fear card.`);
      return;
    case 'draw': {
      const d = drawCards(p, e.n);
      if (d) addLog(state, pi, `${p.name} drew ${plural(d, 'card')}.`);
      return;
    }
    case 'drawBottom': {
      let d = 0;
      for (let i = 0; i < e.n; i++) {
        const c = p.deck.pop();
        if (!c) break;
        p.hand.push(c);
        d++;
      }
      if (d) addLog(state, pi, `${p.name} drew ${plural(d, 'card')}.`);
      return;
    }
    case 'exile': {
      if (!hasExileTargets(p)) return;
      const fear = p.fearTiles > 0 || [...p.hand, ...p.play].some((c) => cardDef(c.id).kind === 'fear');
      setPending(state, {
        type: 'selectCard',
        prompt: `Pick a card that leaves the game for good, or skip. ${fear ? 'Fear is a good choice.' : 'Without a weak card you draw the better ones more often.'}`,
        purpose: 'exile',
        from: ['hand', 'play'],
        optional: true,
        allowFearTile: p.fearTiles > 0,
      });
      return;
    }
    case 'useUp':
      if (p.hand.length === 0) return;
      setPending(state, {
        type: 'selectCard',
        prompt: e.required
          ? 'Pick one card from your hand to use up. You get it back in a later round.'
          : `Use up one card from your hand to ${describeEffects(e.then)}, or skip.`,
        purpose: 'useUp',
        from: ['hand'],
        optional: !e.required,
        then: e.then,
      });
      return;
    case 'pay':
      if (!canAfford(p, e.r)) return;
      setPending(state, {
        type: 'option',
        prompt: `Pay ${describeBag(e.r)} to ${describeEffects(e.then)}?`,
        options: [{ label: `Pay ${describeBag(e.r)}`, effects: [{ k: 'spend', r: e.r }, ...e.then] }],
        pick: 1,
        skippable: true,
      });
      return;
    case 'payTravel':
      setPending(state, { type: 'payTravel', icons: e.icons, then: e.then });
      return;
    case 'travel':
      state.turn.pool.push(...e.icons);
      addLog(state, pi, `${p.name} got ${describeTravel(e.icons)} for this turn.`);
      return;
    case 'choose':
      setPending(state, {
        type: 'option',
        prompt: e.pick && e.pick > 1 ? `Choose ${e.pick} different things.` : 'Choose what you want to get.',
        options: e.options.map((effects, i) => ({ label: e.labels?.[i] ?? `Option ${i + 1}`, effects })),
        pick: e.pick ?? 1,
        skippable: false,
        picked: [],
      });
      return;
    case 'trade': {
      const opts = [
        { label: 'A tablet for an arrowhead', effects: [{ k: 'spend', r: { tablet: 1 } }, { k: 'gain', r: { arrowhead: 1 } }] as Effect[], disabled: p.res.tablet < 1 },
        { label: 'An arrowhead for a jewel', effects: [{ k: 'spend', r: { arrowhead: 1 } }, { k: 'gain', r: { jewel: 1 } }] as Effect[], disabled: p.res.arrowhead < 1 },
      ];
      if (opts.every((o) => o.disabled)) return;
      setPending(state, { type: 'option', prompt: 'Swap a tablet for an arrowhead, or an arrowhead for a jewel, or skip.', options: opts, pick: 1, skippable: true });
      return;
    }
    case 'refresh':
      if (!p.assistants.some((a) => a.exhausted)) return;
      setPending(state, { type: 'pickOwnAssistant', purpose: 'refresh', remaining: e.n });
      return;
    case 'arch': {
      if (availableArchaeologists(state, pi) <= 0) return;
      const paid = [
        e.travelDiscount?.length ? describeTravel(e.travelDiscount) : '',
        e.compassDiscount ? `${e.compassDiscount} compasses if you discover` : '',
      ].filter(Boolean);
      setPending(state, {
        type: 'arch',
        prompt: `Send an archaeologist to a site or discover a new one, or skip.${paid.length ? ` Already paid: ${listNames(paid)}.` : ''}`,
        travelDiscount: e.travelDiscount ?? [],
        compassDiscount: e.compassDiscount ?? 0,
        skippable: true,
      });
      return;
    }
    case 'freeDigL0': {
      if (availableArchaeologists(state, pi) <= 0) return;
      const any = state.board.sites.some((s) => s.level === 0 && freeSpaces(s).length > 0);
      if (!any) return;
      setPending(state, { type: 'freeDigL0', times: e.times });
      return;
    }
    case 'overcomeFree': {
      const targets = eligibleOvercome(state, pi, !!e.notOccupiedByOthers);
      if (!targets.length) return;
      setPending(state, { type: 'overcome', free: true, notOccupiedByOthers: !!e.notOccupiedByOthers });
      return;
    }
    case 'activate': {
      const targets = eligibleActivate(state, pi, e.levels, !!e.unoccupied, !!e.mine).filter((s) => !(e.exclude ?? []).includes(s));
      if (!targets.length) return;
      setPending(state, { type: 'activate', levels: e.levels, unoccupied: !!e.unoccupied, mine: !!e.mine, l2Surcharge: e.l2Surcharge, remaining: e.count ?? 1, used: e.exclude ?? [] });
      return;
    }
    case 'activateSite': {
      const site = state.board.sites[e.site];
      addLog(state, pi, `${p.name} used ${theSite(site)}.`);
      enqueueFront(state, siteEffect(site));
      return;
    }
    case 'buy': {
      const top = e.includeTop
        ? e.kind === 'item'
          ? state.board.itemDeck[0] ?? null
          : state.board.artifactDeck[0] ?? null
        : null;
      setPending(state, { type: 'buy', kind: e.kind, discount: e.discount, topCard: top, free: false });
      return;
    }
    case 'gainCard': {
      const slots = e.kind === 'item' ? itemSlots(state) : artifactSlots(state);
      if (!slots.some((i) => state.board.cardRow[i])) return;
      setPending(state, { type: 'buy', kind: e.kind, discount: 0, free: true, dest: e.dest ?? (e.kind === 'item' ? 'bottom' : undefined) });
      return;
    }
    case 'research':
      setPending(state, { type: 'research', discounts: e.discounts ?? [], token: e.token, free: !!e.free });
      return;
    case 'idolSlot':
      setPending(state, { type: 'idolSlotEffect' });
      return;
    case 'gainAssistant':
      if (!state.board.assistantStacks.some((s) => s.length) || p.assistants.length >= 2) return;
      setPending(state, { type: 'pickAssistant', purpose: 'gain' });
      return;
    case 'upgradeAssistant': {
      const silver = p.assistants.filter((a) => !a.gold);
      if (!silver.length) return;
      if (silver.length === 1) {
        silver[0].gold = true;
        silver[0].exhausted = false;
        addLog(state, pi, `${p.name} turned the ${assistantDef(silver[0].id).name} to gold.`);
        return;
      }
      setPending(state, { type: 'pickOwnAssistant', purpose: 'upgrade' });
      return;
    }
    case 'perGuardian': {
      const onSites = state.board.sites.filter((s) => s.guardian && playerOnSite(s, pi)).length;
      const n = Math.min(e.max, onSites + p.guardians.length);
      if (n) applyEffect(state, { k: 'gain', r: { compass: n } });
      return;
    }
    case 'perIdol': {
      const n = Math.min(e.max, p.idols + p.idolSlots.filter(Boolean).length);
      if (n) applyEffect(state, { k: 'gain', r: { compass: n } });
      return;
    }
    case 'perPlacedArch': {
      const n = placedArchaeologists(state, pi).length;
      if (n) applyEffect(state, { k: 'gain', r: { compass: n } });
      return;
    }
    case 'drawKeep':
    case 'bottomKeep': {
      const max = Math.min(e.n, p.deck.length);
      if (max <= 0) return;
      const bottom = e.k === 'bottomKeep';
      setPending(state, {
        type: 'option',
        prompt: `How many cards do you want to look at${bottom ? ', from the bottom of your deck' : ''}? You keep one, the others are used up.`,
        options: Array.from({ length: max }, (_, i) => ({ label: plural(i + 1, 'card'), effects: [{ k: 'drawKeepCount', n: i + 1, bottom }] as Effect[] })),
        pick: 1,
        skippable: false,
      });
      return;
    }
    case 'drawKeepCount': {
      const drawn: CardInst[] = [];
      for (let i = 0; i < e.n; i++) {
        const c = e.bottom ? p.deck.pop() : p.deck.shift();
        if (c) drawn.push(c);
      }
      if (drawn.length <= 1) {
        p.hand.push(...drawn);
        if (drawn.length) addLog(state, pi, `${p.name} drew 1 card.`);
        return;
      }
      setPending(state, { type: 'selectCard', prompt: 'Keep one of these cards.', purpose: 'keep', from: ['drawn'], optional: false, drawn, keepCount: 1, allowTopReturn: !e.bottom });
      return;
    }
    case 'assistantSide':
      if (!state.board.assistantStacks.some((s) => s.length)) return;
      setPending(state, { type: 'pickAssistant', purpose: e.side === 'gold' ? 'goldEffect' : 'silverEffect' });
      return;
    case 'swapAssistant':
      if (!p.assistants.length || !state.board.assistantStacks.some((s) => s.length)) return;
      setPending(state, { type: 'pickOwnAssistant', purpose: 'swapOut' });
      return;
    case 'moveGuardian': {
      const from = state.board.sites.filter((s) => s.guardian && playerOnSite(s, pi));
      const to = state.board.sites.filter((s) => s.level < 2 && isDiscovered(s) && !s.guardian && !siteOccupied(s));
      if (!from.length || !to.length) return;
      setPending(state, { type: 'moveGuardian' });
      return;
    }
    case 'ocarina': {
      p.allPlanes = true;
      addLog(state, pi, `${p.name} turned every travel symbol into a plane for this round.`);
      const placed = placedArchaeologists(state, pi);
      if (!placed.length) return;
      setPending(state, {
        type: 'option',
        prompt: 'Which archaeologist comes back to you? You can send them out again this round. Or skip.',
        options: placed.map((pl) => ({ label: `From ${siteName(state.board.sites[pl.site])}`, effects: [{ k: 'returnArch', site: pl.site, space: pl.space }] as Effect[] })),
        pick: 1,
        skippable: true,
      });
      return;
    }
    case 'returnArch': {
      const site = state.board.sites[e.site];
      if (site.spaces[e.space]?.player === pi) site.spaces[e.space] = null;
      addLog(state, pi, `${p.name} took an archaeologist back from ${theSite(site)}.`);
      return;
    }
    case 'revealSite': {
      const stack = state.board.siteStacks[e.level];
      const tileId = stack.shift();
      if (!tileId) return;
      stack.push(tileId);
      const tile = SITE_TILES.find((t) => t.id === tileId)!;
      state.lastEvent = `reveal:${tileId}`;
      addLog(state, pi, `${p.name} used a hidden level-${e.level} site.`);
      enqueueFront(state, tile.effect);
      return;
    }
    case 'hammer': {
      const slots = itemSlots(state).filter((i) => state.board.cardRow[i]);
      if (slots.length) {
        const i = slots[slots.length - 1];
        const id = state.board.cardRow[i]!;
        state.board.cardRow[i] = null;
        state.board.itemExile.push(id);
        addLog(state, pi, `${p.name} exiled ${theCard(id)} from the row.`);
      }
      const ex = [...new Set(state.board.itemExile)];
      if (!ex.length) return;
      setPending(state, {
        type: 'option',
        prompt: 'Pick an item from the exiled cards, or skip. It goes to the bottom of your deck.',
        options: ex.map((id) => ({ label: cardDef(id).name, effects: [{ k: 'takeFromExile', id }] as Effect[] })),
        pick: 1,
        skippable: true,
      });
      return;
    }
    case 'takeFromExile': {
      const i = state.board.itemExile.indexOf(e.id);
      if (i < 0) return;
      state.board.itemExile.splice(i, 1);
      p.deck.push(makeCard(state, e.id));
      addLog(state, pi, `${p.name} took ${theCard(e.id)} from the exiled cards.`);
      return;
    }
    case 'relocate': {
      const placed = placedArchaeologists(state, pi);
      if (!placed.length) return;
      setPending(state, { type: 'relocate', levels: e.levels });
      return;
    }
    case 'stoneKey': {
      const used = p.idolSlots.map((u, i) => (u ? i : -1)).filter((i) => i >= 0);
      if (!used.length) return;
      setPending(state, {
        type: 'option',
        prompt: 'Which idol do you take back out of its slot, so that you can use it again? Or skip.',
        options: used.map((i) => ({ label: `Idol slot ${i + 1}`, effects: [{ k: 'freeSlot', slot: i }] as Effect[] })),
        pick: 1,
        skippable: true,
      });
      return;
    }
    case 'freeSlot':
      if (p.idolSlots[e.slot]) {
        p.idolSlots[e.slot] = false;
        p.idols += 1;
        addLog(state, pi, `${p.name} took an idol back out of its slot.`);
      }
      return;
    case 'rescueAssistant':
      if (!state.board.rescueStack?.length || p.assistants.length >= 2) return;
      setPending(state, { type: 'rescueAssistant' });
      return;
    case 'rowBonus': {
      const left = (state.board.rowBonus ?? []).flatMap((b, i) => (b ? [i] : []));
      if (left.length === 1) takeRowBonus(state, pi, left[0]);
      else if (left.length) setPending(state, { type: 'researchBonusChoice', space: e.space });
      return;
    }
    case 'noGuardianFear':
      p.noGuardianFear = true;
      addLog(state, pi, `${p.name} got protection from guardians for this round.`);
      return;
  }
}

// ---------------------------------------------------------------- core moves

function placeArchaeologist(state: ArnakState, pi: number, siteIdx: number, space: number): void {
  state.board.sites[siteIdx].spaces[space] = newArchaeologist(state, pi);
}

function doDig(state: ArnakState, pi: number, siteIdx: number, space: number, pay: PaymentSpec | null, discount: TravelIcon[]): string | null {
  const p = state.players[pi];
  const site = state.board.sites[siteIdx];
  if (!site || !isDiscovered(site)) return 'That site has not been discovered.';
  if (availableArchaeologists(state, pi) <= 0) return 'Both of your archaeologists are already on sites.';
  if (!freeSpaces(site).includes(space)) return 'That space is not available.';
  if (pay) {
    const check = checkPayment(state, p, pay, boardSide(state).sites[siteIdx].spaces[space], discount);
    if (!check.ok) return check.error ?? 'Invalid payment.';
    applyPayment(state, p, pay);
  }
  placeArchaeologist(state, pi, siteIdx, space);
  addLog(state, pi, `${p.name} went to ${theSite(site)}.`);
  state.lastEvent = `dig:${siteIdx}`;
  enqueueFront(state, siteEffect(site));
  return null;
}

function doDiscover(state: ArnakState, pi: number, siteIdx: number, pay: PaymentSpec, travelDiscount: TravelIcon[], compassDiscount: number): string | null {
  const p = state.players[pi];
  const site = state.board.sites[siteIdx];
  if (!site || site.level === 0 || isDiscovered(site)) return 'Choose an undiscovered site.';
  if (availableArchaeologists(state, pi) <= 0) return 'Both of your archaeologists are already on sites.';
  const level = site.level as 1 | 2;
  if (!state.board.siteStacks[level].length) return 'No site tiles left for that level.';
  const compasses = Math.max(0, DISCOVER_COST[level] - compassDiscount);
  if (p.res.compass < compasses) return `You need ${compasses} compasses to discover this site.`;
  const check = checkPayment(state, p, pay, boardSide(state).sites[siteIdx].spaces[0], travelDiscount);
  if (!check.ok) return check.error ?? 'Invalid payment.';
  applyPayment(state, p, pay);
  p.res.compass -= compasses;
  placeArchaeologist(state, pi, siteIdx, 0);
  const idols = site.idols;
  site.idols = [];
  p.idols += idols.length;
  const tileId = state.board.siteStacks[level].shift()!;
  site.tile = tileId;
  site.guardian = state.board.guardianStack.shift() ?? null;
  const tile = SITE_TILES.find((t) => t.id === tileId)!;
  addLog(state, pi, `${p.name} discovered a level-${level} site.`);
  addLog(state, pi, `${p.name} got ${plural(idols.length, 'idol')}.`);
  if (site.guardian) addLog(state, pi, `The ${guardianDef(site.guardian).name} woke up.`);
  emitCutscene(state, {
    kind: site.guardian ? 'guardian_awaken' : 'discover',
    player: pi,
    siteIdx,
    level,
    tile: tileId,
    idols,
    ...(site.guardian ? { guardianId: site.guardian } : {}),
  });
  state.lastEvent = `discover:${siteIdx}`;
  const reward = idols[0] ? IDOL_REWARD[idols[0]].effect : [];
  enqueueFront(state, [...reward, ...tile.effect]);
  return null;
}

function overcomeGuardian(state: ArnakState, pi: number, siteIdx: number): void {
  const p = state.players[pi];
  const site = state.board.sites[siteIdx];
  if (!site.guardian) return;
  const guardianId = site.guardian;
  p.guardians.push({ id: guardianId, boonUsed: false });
  addLog(state, pi, `${p.name} overcame the ${guardianDef(guardianId).name}.`);
  emitCutscene(state, { kind: 'guardian_defeat', player: pi, siteIdx, guardianId });
  state.lastEvent = `overcome:${siteIdx}`;
  site.guardian = null;
}

/** Snake Temple top row: take one bonus tile and leave the others. */
function takeRowBonus(state: ArnakState, pi: number, slot: number): string | null {
  const b = state.board.rowBonus?.[slot];
  if (!b) return 'Choose one of the bonus tiles left in this row.';
  state.board.rowBonus![slot] = null;
  addLog(state, pi, `${state.players[pi].name} took a bonus tile.`);
  enqueueFront(state, BONUS_EFFECT[b].effect);
  return null;
}

function doResearch(state: ArnakState, pi: number, token: ResearchToken, dest: ResearchSpaceId, discount: ResBag | undefined, free: boolean): string | null {
  const p = state.players[pi];
  const opt = researchOptions(state, p).find((o) => o.token === token && o.dest === dest);
  if (!opt) return 'You cannot move that research token there.';
  const cost = free ? {} : discountBag(opt.cost, discount);
  if (!canPayResearch(p, opt, discount, free)) {
    return opt.idol ? 'You need an idol in your supply crates to cross this bridge.' : `You need ${describeBag(cost)} to research there.`;
  }
  spend(p, cost);
  const idolPaid = opt.idol && !free;
  if (idolPaid) p.idols -= 1;
  p[token] = dest;
  const row = researchRow(dest);
  const effects: Effect[] = [];
  const paid = idolPaid ? ' for an idol' : Object.keys(cost).length ? ` for ${describeBag(cost)}` : '';
  state.lastEvent = `research:${token}:${dest}`;
  if (dest === 'temple') {
    p.templeOrder = state.board.templeArrivals++;
    const templePoints = researchPoints(dest, token, p.templeOrder, boardSide(state));
    addLog(state, pi, `${p.name} reached the Lost Temple${paid}.`);
    emitCutscene(state, { kind: 'lost_temple', player: pi, place: p.templeOrder, templePoints });
    if (state.board.lostTempleBonus.length) {
      setPending(state, { type: 'lostTempleBonus' });
    }
    return null;
  }
  addLog(state, pi, `${p.name} moved the ${token === 'glass' ? 'magnifying glass' : 'notebook'} up to row ${row}${paid}.`);
  const side = boardSide(state);
  const rowDef = side.rows[row];
  effects.push(...(token === 'glass' ? rowDef.glass : rowDef.book));
  const bonus = state.board.researchBonus[dest];
  if (bonus) {
    delete state.board.researchBonus[dest];
    addLog(state, pi, `${p.name} took a bonus tile.`);
    // Resolving either first is allowed. A drawn card can also be exiled, so it comes before the row's exile.
    if (bonus === 'draw' && effects.some((e) => e.k === 'exile')) effects.unshift(...BONUS_EFFECT[bonus].effect);
    else effects.push(...BONUS_EFFECT[bonus].effect);
  }
  if (researchSpace(side, dest).bonusRow) effects.push({ k: 'rowBonus', space: dest });
  enqueueFront(state, effects);
  return null;
}

export function templeTileCost(stack: number, state: Pick<ArnakState, 'boardSide'>): ResBag {
  const costs = boardSide(state).templeCosts;
  return TEMPLE_STACKS[stack].groups.reduce<ResBag>((acc, g) => addBags(acc, costs[g]), {});
}

function doTempleTile(state: ArnakState, pi: number, stack: number, discount: ResBag | undefined): string | null {
  const p = state.players[pi];
  if (p.glass !== 'temple') return 'Reach the Lost Temple with your magnifying glass first.';
  if (!TEMPLE_STACKS[stack] || state.board.templeStacks[stack] <= 0) return 'That temple stack is empty.';
  const cost = discountBag(templeTileCost(stack, state), discount);
  if (!canAfford(p, cost)) return `You need ${describeBag(cost)} for that temple tile.`;
  spend(p, cost);
  state.board.templeStacks[stack] -= 1;
  const pts = TEMPLE_STACKS[stack].points;
  p.templeTiles.push(pts);
  addLog(state, pi, `${p.name} took a temple tile worth ${pts} points.`);
  emitCutscene(state, { kind: 'temple', player: pi, templePoints: pts });
  state.lastEvent = `temple:${stack}`;
  return null;
}

/** Price of a card in the row (after a discount), in coins (items) or compasses (artifacts). */
export function cardPrice(id: string, discount: number): ResBag {
  const def = cardDef(id);
  const n = Math.max(0, def.cost - discount);
  return def.kind === 'item' ? { coin: n } : { compass: n };
}

function takeRowCard(state: ArnakState, slot: number | 'top', kind: 'item' | 'artifact' | 'either'): string | null {
  if (slot === 'top') return null;
  const id = state.board.cardRow[slot];
  if (!id) return null;
  const def = cardDef(id);
  if (kind !== 'either' && def.kind !== kind) return null;
  return id;
}

function doBuy(
  state: ArnakState,
  pi: number,
  slot: number | 'top',
  opts: { kind: 'item' | 'artifact' | 'either'; discount: number; free: boolean; topCard?: string | null; dest?: 'hand' | 'top' | 'bottom' }
): string | null {
  const p = state.players[pi];
  let id: string | null;
  if (slot === 'top') {
    if (!opts.topCard) return 'No top card to buy.';
    id = opts.topCard;
  } else {
    id = takeRowCard(state, slot, opts.kind);
  }
  if (!id) return 'Choose a card from the card row.';
  const def = cardDef(id);
  if (opts.kind !== 'either' && def.kind !== opts.kind) return `Choose ${opts.kind === 'item' ? 'an item' : 'an artifact'}.`;
  const price = opts.free ? {} : cardPrice(id, opts.discount);
  if (!canAfford(p, price)) return `You need ${describeBag(price)} to buy ${def.name}.`;
  spend(p, price);
  if (slot === 'top') {
    if (def.kind === 'item') state.board.itemDeck.shift();
    else state.board.artifactDeck.shift();
  } else {
    state.board.cardRow[slot] = null;
  }
  const card = makeCard(state, id);
  addLog(state, pi, `${p.name} ${opts.free ? 'took' : 'bought'} ${theCard(id)} ${Object.keys(price).length ? `for ${describeBag(price)}` : 'for free'}.`);
  state.lastEvent = `buy:${id}`;
  if (def.kind === 'item') {
    const dest = opts.dest ?? 'bottom';
    if (dest === 'hand') p.hand.push(card);
    else if (dest === 'top') p.deck.unshift(card);
    else p.deck.push(card);
  } else {
    p.play.push(card);
    setPending(state, { type: 'artifactEffect', card });
  }
  return null;
}

// ---------------------------------------------------------------- round flow

function nextActivePlayer(state: ArnakState, from: number): number | null {
  const n = state.players.length;
  for (let k = 1; k <= n; k++) {
    const i = (from + k) % n;
    if (!state.players[i].passed) return i;
  }
  return null;
}

function beginTurn(state: ArnakState, player: number): void {
  state.turnNo = (state.turnNo ?? 0) + 1;
  state.turn = { player, mainDone: false, pool: [] };
}

export function endTurn(state: ArnakState): void {
  refillCardRow(state);
  state.turn.pool = [];
  if (state.rival) {
    const rivalDone = state.rival.stack.length === 0;
    const human = state.players[0];
    if (human.passed && rivalDone) {
      endRound(state);
      return;
    }
    if (!rivalDone) {
      state.rivalTurn = true;
      state.turn = { player: 0, mainDone: true, pool: [] };
      return;
    }
    beginTurn(state, 0);
    return;
  }
  const next = nextActivePlayer(state, state.turn.player);
  if (next === null) {
    endRound(state);
    return;
  }
  beginTurn(state, next);
}

/** Called after the rival finishes a turn in solo games. */
export function afterRivalTurn(state: ArnakState): void {
  state.rivalTurn = false;
  refillCardRow(state);
  const human = state.players[0];
  if (human.passed) {
    if (state.rival && state.rival.stack.length > 0) {
      state.rivalTurn = true;
      return;
    }
    endRound(state);
    return;
  }
  beginTurn(state, 0);
}

function endRound(state: ArnakState): void {
  state.turnNo = (state.turnNo ?? 0) + 1;
  const note: RoundNote = { round: state.round + 1, fear: [], gone: [], start: null };
  state.roundNote = note;
  // Return archaeologists, gain fear from guardians
  for (const site of state.board.sites) {
    site.spaces.forEach((o, i) => {
      if (!o) return;
      if (o.player >= 0 && site.guardian && !state.players[o.player].noGuardianFear) {
        gainFear(state, state.players[o.player]);
        note.fear.push({ player: o.player, guardian: site.guardian });
      }
      site.spaces[i] = null;
    });
  }
  state.players.forEach((p, i) => {
    const beside = note.fear.filter((f) => f.player === i).map((f) => `the ${guardianDef(f.guardian).name}`);
    if (!beside.length) return;
    addLog(state, i, `${p.name} stood beside ${listNames(beside)} at the end of the round and got ${beside.length === 1 ? 'a Fear card' : `${beside.length} Fear cards`}.`);
    state.log[state.log.length - 1].roundEnd = true;
  });
  if (state.round >= 5) {
    finishGame(state);
    return;
  }
  for (const p of state.players) {
    const shuffled = shuffle(state, p.play);
    p.play = [];
    p.deck.push(...shuffled);
    p.assistants.forEach((a) => (a.exhausted = false));
    p.passed = false;
    p.noGuardianFear = false;
    p.allPlanes = false;
  }
  const row = state.board.cardRow;
  const left = state.round - 1;
  const right = state.round;
  if (row[left]) {
    note.gone.push(row[left]!);
    state.board.artifactExile.push(row[left]!);
    row[left] = null;
  }
  if (right < 6 && row[right]) {
    note.gone.push(row[right]!);
    state.board.itemExile.push(row[right]!);
    row[right] = null;
  }
  state.round += 1;
  refillCardRow(state);
  for (const p of state.players) drawCards(p, Math.max(0, 5 - p.hand.length));
  if (state.rival) {
    rivalSetupRound(state, false);
    state.rivalTurn = true;
    state.turn = { player: 0, mainDone: true, pool: [] };
  } else {
    state.startPlayer = (state.startPlayer + 1) % state.players.length;
    note.start = state.startPlayer;
    beginTurn(state, state.startPlayer);
  }
  addLog(state, null, `Round ${state.round} began. ${state.rival ? 'The rival' : state.players[state.startPlayer].name} starts.`);
  state.lastEvent = `round:${state.round}`;
}

function finishGame(state: ArnakState): void {
  state.gameOver = true;
  state.pending = null;
  state.queue = [];
  state.finalScores = state.players.map((p) => scorePlayer(p, state));
  state.rivalScore = scoreRival(state);
  const scores = state.finalScores;
  let best: number[] = [];
  const key = (i: number) => [scores[i].total, -(state.players[i].templeOrder ?? 99), scores[i].research];
  for (let i = 0; i < state.players.length; i++) {
    if (!best.length) {
      best = [i];
      continue;
    }
    const a = key(i);
    const b = key(best[0]);
    const cmp = a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
    if (cmp > 0) best = [i];
    else if (cmp === 0) best.push(i);
  }
  state.winners = best;
  if (state.rivalScore) {
    const outcome = soloOutcome(
      { ...scores[0], templeOrder: state.players[0].templeOrder },
      { ...state.rivalScore, templeOrder: state.rival?.templeOrder ?? null },
    );
    state.winners = outcome === 'lost' ? [] : [0];
  }
  addLog(state, null, 'The last round is over.');
  state.lastEvent = 'gameOver';
}

// ---------------------------------------------------------------- legality helpers for UI / AI

export function canPlayCard(state: ArnakState, pi: number, uid: string, alt = false): string | null {
  const p = state.players[pi];
  const c = p.hand.find((x) => x.uid === uid);
  if (!c) return 'That card is not in your hand.';
  const def = cardDef(c.id);
  if (def.kind === 'fear') return 'Fear cards have no effect.';
  if (alt) {
    if (!def.passAlt) return 'This card has no pass option.';
    if (state.turn.mainDone) return 'You already took your main action.';
  } else if (!def.free && state.turn.mainDone) return 'You already took your main action this turn.';
  if (def.kind === 'artifact' && p.res.tablet < 1) return 'Playing an artifact from your hand costs 1 tablet.';
  return null;
}

export function isMyDecision(state: ArnakState, pi: number): boolean {
  return !state.gameOver && !state.rivalTurn && state.turn.player === pi;
}

// ---------------------------------------------------------------- reducer

function isTravelOnlyAction(state: ArnakState, pi: number, action: ArnakAction): boolean {
  const p = state.players[pi];
  if (action.t === 'boon') {
    const g = p.guardians[action.index];
    return !!g && !g.boonUsed && !!guardianDef(g.id).boonTravel;
  }
  if (action.t === 'assistant') {
    const a = p.assistants[action.index];
    if (!a || a.exhausted) return false;
    const side = a.gold ? assistantDef(a.id).gold : assistantDef(a.id).silver;
    const opt = side.options.length === 1 ? 0 : action.option ?? -1;
    return side.free && !!side.options[opt] && side.options[opt].every((e) => e.k === 'travel');
  }
  return false;
}

export interface ActionResult {
  state: ArnakState;
  error?: string;
}

/** A phone that is asleep must not stop the table: the computer plays for its person until they are back. */
function changeSeat(input: ArnakState, action: Extract<ArnakAction, { t: 'standIn' | 'takeOver' }>): ActionResult {
  const before = input.players[action.player];
  const toComputer = action.t === 'standIn' && action.on;
  if (!before || input.gameOver) return { state: input, error: 'Nobody can take over now.' };
  if (toComputer === before.isAi) return { state: input, error: toComputer ? 'The computer plays this seat already.' : 'Somebody plays this seat already.' };
  if (action.t === 'standIn' && !action.on && !before.standIn) return { state: input, error: 'Nobody was away here.' };
  const state = clone(input);
  const p = state.players[action.player];
  p.isAi = toComputer;
  if (toComputer) p.standIn = true;
  else delete p.standIn;
  if (action.t === 'takeOver') {
    p.name = distinctNames([...state.players.filter((o) => o !== p).map((o) => o.name), action.name.trim() || before.name]).pop()!;
    addLog(state, null, `${p.name} came in and goes on for ${before.name}.`);
  } else addLog(state, null, toComputer ? `${p.name} was away, so the computer took over.` : `${p.name} came back.`);
  return { state };
}

export function applyArnakAction(input: ArnakState, pi: number, action: ArnakAction): ActionResult {
  if (action.t === 'standIn' || action.t === 'takeOver') return changeSeat(input, action);
  if (input.gameOver) return { state: input, error: 'The game is over.' };
  if (input.rivalTurn) return { state: input, error: 'Wait for the rival expedition.' };
  if (input.turn.player !== pi) return { state: input, error: 'It is not your turn.' };
  const state = clone(input);
  state.lastEvent = null;
  const p = state.players[pi];
  const err = (msg: string): ActionResult => ({ state: input, error: msg });

  if (state.pending && action.t !== 'answer') {
    // Travel-only boosts (guardian boons, assistants) may be used while paying for a decision.
    if (!isTravelOnlyAction(state, pi, action)) return err('Finish the current decision first.');
  }

  switch (action.t) {
    case 'answer': {
      if (!state.pending) return err('There is nothing to answer.');
      const e = resolvePending(state, pi, action.value);
      if (e) return err(e);
      break;
    }
    case 'dig': {
      if (state.turn.mainDone) return err('You already took your main action.');
      const e = doDig(state, pi, action.site, action.space, action.pay, []);
      if (e) return err(e);
      state.turn.mainDone = true;
      break;
    }
    case 'discover': {
      if (state.turn.mainDone) return err('You already took your main action.');
      const e = doDiscover(state, pi, action.site, action.pay, [], 0);
      if (e) return err(e);
      state.turn.mainDone = true;
      break;
    }
    case 'overcome': {
      if (state.turn.mainDone) return err('You already took your main action.');
      const site = state.board.sites[action.site];
      if (!site?.guardian) return err('There is no guardian there.');
      if (!playerOnSite(site, pi)) return err('You need an archaeologist on that site.');
      const g = guardianDef(site.guardian);
      if (!canAfford(p, g.cost)) return err(`You need ${describeBag(g.cost)} to overcome it.`);
      const check = checkPayment(state, p, action.pay, g.travel, [], g.cost.coin ?? 0);
      if (!check.ok) return err(check.error ?? 'Invalid payment.');
      if (g.useUp) {
        const u = action.pay.useUp;
        if (!u || !p.hand.some((c) => c.uid === u) || action.pay.cards.includes(u)) return err('Choose a card from your hand to use up.');
      }
      applyPayment(state, p, action.pay);
      if (g.useUp && action.pay.useUp) {
        const c = removeFrom(p.hand, action.pay.useUp);
        if (c) p.play.push(c);
      }
      spend(p, g.cost);
      overcomeGuardian(state, pi, action.site);
      state.turn.mainDone = true;
      break;
    }
    case 'buy': {
      if (state.turn.mainDone) return err('You already took your main action.');
      const e = doBuy(state, pi, action.slot, { kind: 'either', discount: 0, free: false });
      if (e) return err(e);
      state.turn.mainDone = true;
      break;
    }
    case 'playCard': {
      const why = canPlayCard(state, pi, action.uid, action.alt);
      if (why) return err(why);
      const card = removeFrom(p.hand, action.uid)!;
      const def = cardDef(card.id);
      if (def.kind === 'artifact') spend(p, { tablet: 1 });
      if (def.exileSelf) exileCardId(state, card.id);
      else p.play.push(card);
      addLog(state, pi, `${p.name} played ${theCard(card.id)}.`);
      if (action.alt) addLog(state, pi, `${p.name} passed.`);
      state.lastEvent = `play:${card.id}`;
      if (action.alt) {
        state.turn.mainDone = true;
        p.passed = true;
        enqueueFront(state, def.passAlt!);
      } else {
        if (!def.free) state.turn.mainDone = true;
        enqueueFront(state, def.effect);
      }
      break;
    }
    case 'research': {
      if (state.turn.mainDone) return err('You already took your main action.');
      const e = doResearch(state, pi, action.token, action.dest, undefined, false);
      if (e) return err(e);
      state.turn.mainDone = true;
      break;
    }
    case 'templeTile': {
      if (state.turn.mainDone) return err('You already took your main action.');
      const e = doTempleTile(state, pi, action.stack, undefined);
      if (e) return err(e);
      state.turn.mainDone = true;
      break;
    }
    case 'assistant': {
      const a = p.assistants[action.index];
      if (!a) return err('No such assistant.');
      if (a.exhausted) return err('That assistant is exhausted.');
      const def = assistantDef(a.id);
      const side = a.gold ? def.gold : def.silver;
      if (!side.free && state.turn.mainDone) return err('That assistant needs your main action.');
      const opt = side.options.length === 1 ? 0 : action.option ?? -1;
      if (!side.options[opt]) return err('Choose one of the assistant options.');
      a.exhausted = true;
      if (!side.free) state.turn.mainDone = true;
      addLog(state, pi, `${p.name} used the ${def.name}.`);
      // Travel must be there at once, also while a choice is open that it pays for.
      if (side.options[opt].every((e) => e.k === 'travel')) side.options[opt].forEach((e) => applyEffect(state, e));
      else enqueueFront(state, side.options[opt]);
      break;
    }
    case 'idol': {
      if (p.idols <= 0) return err('You have no idols in your supply crates.');
      const slot = p.idolSlots.findIndex((u) => !u);
      if (slot < 0) return err('All idol slots are full.');
      const opt = IDOL_SLOT_OPTIONS[action.option];
      if (!opt) return err('Choose an idol slot effect.');
      p.idols -= 1;
      p.idolSlots[slot] = true;
      addLog(state, pi, `${p.name} put an idol in a slot.`);
      enqueueFront(state, opt.effect);
      break;
    }
    case 'boon': {
      const gInst = p.guardians[action.index];
      if (!gInst || gInst.boonUsed) return err('That boon is not available.');
      const g = guardianDef(gInst.id);
      gInst.boonUsed = true;
      addLog(state, pi, `${p.name} used the bonus of the ${g.name}.`);
      if (g.boonTravel) applyEffect(state, { k: 'travel', icons: [g.boonTravel] });
      else enqueueFront(state, g.boon ?? []);
      break;
    }
    case 'pass': {
      if (state.turn.mainDone) return err('You already took your main action — end your turn instead.');
      p.passed = true;
      state.turn.mainDone = true;
      addLog(state, pi, `${p.name} passed.`);
      state.lastEvent = 'pass';
      break;
    }
    case 'endTurn': {
      if (!state.turn.mainDone) return err('Take a main action or pass first.');
      endTurn(state);
      return { state };
    }
    default:
      return err('Unknown action.');
  }

  runQueue(state);
  // A pass ends the turn as soon as its effects resolve.
  if (!state.pending && p.passed && state.turn.player === pi && !state.gameOver) endTurn(state);
  return { state };
}

// ---------------------------------------------------------------- pending resolution

function resolvePending(state: ArnakState, pi: number, v: AnswerValue): string | null {
  const pend = state.pending!;
  const p = state.players[pi];
  const done = () => {
    state.pending = null;
  };
  switch (pend.type) {
    case 'option': {
      if (v.kind === 'skip') {
        if (!pend.skippable) return 'You must choose an option.';
        done();
        return null;
      }
      if (v.kind !== 'option') return 'Choose an option.';
      const opt = pend.options[v.index];
      if (!opt || opt.disabled) return 'That option is not available.';
      const picked = pend.picked ?? [];
      if (picked.includes(v.index)) return 'Choose a different option.';
      picked.push(v.index);
      if (picked.length < pend.pick) {
        pend.picked = picked;
        return null;
      }
      done();
      enqueueFront(state, picked.flatMap((i) => pend.options[i].effects));
      return null;
    }
    case 'selectCard': {
      if (v.kind === 'skip') {
        if (!pend.optional) return 'You must choose a card.';
        if (pend.purpose === 'topReturn') finishKeep(state, p, pend.drawn ?? []);
        done();
        return null;
      }
      if (v.kind === 'fearTile' && pend.purpose === 'exile' && p.fearTiles > 0) {
        p.fearTiles -= 1;
        addLog(state, pi, `${p.name} exiled a Fear tile.`);
        done();
        return null;
      }
      if (v.kind !== 'card') return 'Choose a card.';
      if (pend.purpose === 'exile') {
        const c = (pend.from.includes('hand') ? removeFrom(p.hand, v.uid) : null) ?? (pend.from.includes('play') ? removeFrom(p.play, v.uid) : null);
        if (!c) return 'Choose a card from your hand or play area.';
        exileCardId(state, c.id);
        addLog(state, pi, `${p.name} exiled ${theCard(c.id)}.`);
        done();
        return null;
      }
      if (pend.purpose === 'useUp') {
        const c = removeFrom(p.hand, v.uid);
        if (!c) return 'Choose a card from your hand.';
        p.play.push(c);
        done();
        enqueueFront(state, pend.then ?? []);
        return null;
      }
      if (pend.purpose === 'keep') {
        const drawn = pend.drawn ?? [];
        const i = drawn.findIndex((c) => c.uid === v.uid);
        if (i < 0) return 'Choose one of the drawn cards.';
        p.hand.push(drawn[i]);
        addLog(state, pi, `${p.name} kept 1 of ${drawn.length} cards.`);
        const rest = drawn.filter((_, j) => j !== i);
        if (rest.length >= 1 && pend.allowTopReturn) {
          // Crystal Earring: may return one to the top of the deck
          state.pending = { type: 'selectCard', prompt: 'Put one of these back on top of your deck, or skip. The others are used up.', purpose: 'topReturn', from: ['drawn'], optional: true, drawn: rest };
          return null;
        }
        finishKeep(state, p, rest);
        done();
        return null;
      }
      if (pend.purpose === 'topReturn') {
        const drawn = pend.drawn ?? [];
        const i = drawn.findIndex((c) => c.uid === v.uid);
        if (i < 0) return 'Choose one of the drawn cards.';
        p.deck.unshift(drawn[i]);
        finishKeep(state, p, drawn.filter((_, j) => j !== i));
        done();
        return null;
      }
      return 'Unsupported card choice.';
    }
    case 'arch': {
      if (v.kind === 'skip') {
        done();
        return null;
      }
      if (v.kind !== 'site' || !v.pay) return 'Choose a site and pay its travel cost.';
      const site = state.board.sites[v.site];
      if (!site) return 'Unknown site.';
      const e = isDiscovered(site)
        ? doDig(state, pi, v.site, v.space ?? freeSpaces(site)[0] ?? -1, v.pay, pend.travelDiscount)
        : doDiscover(state, pi, v.site, v.pay, pend.travelDiscount, pend.compassDiscount);
      if (e) return e;
      // doDig/doDiscover pushed effects to the front; clear the pending afterwards
      done();
      return null;
    }
    case 'freeDigL0': {
      if (v.kind === 'skip') {
        done();
        return null;
      }
      if (v.kind !== 'site') return 'Choose a level-0 site.';
      const site = state.board.sites[v.site];
      if (!site || site.level !== 0) return 'Choose a level-0 site.';
      const space = v.space ?? freeSpaces(site)[0];
      if (space === undefined || !freeSpaces(site).includes(space)) return 'That space is not available.';
      placeArchaeologist(state, pi, v.site, space);
      addLog(state, pi, `${p.name} went to ${theSite(site)}.`);
      done();
      const eff = siteEffect(site);
      if (pend.times === 2) {
        state.pending = {
          type: 'option',
          prompt: 'Do you want the reward of this site once or twice?',
          options: [
            { label: 'Once', effects: eff },
            { label: 'Twice', effects: [...eff, ...eff] },
          ],
          pick: 1,
          skippable: false,
        };
      } else enqueueFront(state, eff);
      return null;
    }
    case 'buy': {
      if (v.kind === 'skip') {
        done();
        return null;
      }
      if (v.kind !== 'buy') return 'Choose a card.';
      done();
      const e = doBuy(state, pi, v.slot, { kind: pend.kind, discount: pend.discount, free: pend.free, topCard: pend.topCard, dest: pend.dest });
      if (e) {
        state.pending = pend;
        return e;
      }
      return null;
    }
    case 'artifactEffect': {
      done();
      if (v.kind === 'option' && v.index === 0) enqueueFront(state, cardDef(pend.card.id).effect);
      return null;
    }
    case 'research': {
      if (v.kind === 'skip') {
        done();
        return null;
      }
      const discount = v.kind === 'research' || v.kind === 'temple' ? pend.discounts[v.discount ?? 0] : undefined;
      if (v.kind === 'temple') {
        if (pend.token === 'book') return 'This research only moves your notebook.';
        done();
        const e = doTempleTile(state, pi, v.stack, discount);
        if (e) {
          state.pending = pend;
          return e;
        }
        return null;
      }
      if (v.kind !== 'research') return 'Choose where to research.';
      if (pend.token && v.token !== pend.token) return `This research must use your ${pend.token === 'book' ? 'notebook' : 'magnifying glass'}.`;
      done();
      const e = doResearch(state, pi, v.token, v.dest, discount, pend.free);
      if (e) {
        state.pending = pend;
        return e;
      }
      return null;
    }
    case 'lostTempleBonus': {
      if (v.kind !== 'bonus') return 'Choose a bonus tile.';
      const b = state.board.lostTempleBonus[v.index];
      if (!b) return 'Choose a bonus tile.';
      state.board.lostTempleBonus.splice(v.index, 1);
      done();
      addLog(state, pi, `${p.name} took a bonus tile.`);
      enqueueFront(state, BONUS_EFFECT[b].effect);
      return null;
    }
    case 'researchBonusChoice': {
      if (v.kind !== 'bonus') return 'Choose a bonus tile.';
      done();
      const e = takeRowBonus(state, pi, v.index);
      if (e) state.pending = pend;
      return e;
    }
    case 'rescueAssistant': {
      if (v.kind !== 'assistant') return 'Choose an assistant to rescue.';
      const stack = state.board.rescueStack ?? [];
      const [id] = stack[v.index] ? stack.splice(v.index, 1) : [];
      if (!id) return 'Choose an assistant to rescue.';
      p.assistants.push({ id, gold: false, exhausted: true });
      addLog(state, pi, `${p.name} rescued the ${assistantDef(id).name}.`);
      done();
      return null;
    }
    case 'overcome': {
      if (v.kind === 'skip') {
        done();
        return null;
      }
      if (v.kind !== 'site') return 'Choose a guardian.';
      if (!eligibleOvercome(state, pi, pend.notOccupiedByOthers).includes(v.site)) return 'You cannot overcome that guardian.';
      done();
      overcomeGuardian(state, pi, v.site);
      return null;
    }
    case 'activate': {
      if (v.kind === 'skip') {
        done();
        return null;
      }
      if (v.kind !== 'site') return 'Choose a site.';
      const ok = eligibleActivate(state, pi, pend.levels, pend.unoccupied, pend.mine).filter((s) => !pend.used.includes(s));
      if (!ok.includes(v.site)) return 'You cannot activate that site.';
      const site = state.board.sites[v.site];
      if (site.level === 2 && pend.l2Surcharge) {
        if (!canAfford(p, pend.l2Surcharge)) return `Activating a level-2 site costs ${describeBag(pend.l2Surcharge)} first.`;
        spend(p, pend.l2Surcharge);
      }
      const remaining = pend.remaining - 1;
      const used = [...pend.used, v.site];
      done();
      const effects: Effect[] = [{ k: 'activateSite', site: v.site }];
      enqueueFront(state, effects);
      if (remaining > 0) {
        const more = eligibleActivate(state, pi, pend.levels, pend.unoccupied, pend.mine).filter((s) => !used.includes(s));
        if (more.length) {
          // queue a follow-up activation after this site's effects
          state.queue.splice(1, 0, { k: 'activate', levels: pend.levels, unoccupied: pend.unoccupied, mine: pend.mine, count: remaining, exclude: used });
        }
      }
      return null;
    }
    case 'pickAssistant': {
      if (v.kind === 'skip' && pend.purpose !== 'gain') {
        done();
        return null;
      }
      if (v.kind !== 'assistant') return 'Choose an assistant from the supply board.';
      const stack = state.board.assistantStacks[v.index];
      if (!stack?.length) return 'That stack is empty.';
      const id = stack[0];
      const def = assistantDef(id);
      if (pend.purpose === 'gain') {
        stack.shift();
        p.assistants.push({ id, gold: false, exhausted: false });
        addLog(state, pi, `${p.name} got the ${def.name} as an assistant.`);
        done();
        return null;
      }
      if (pend.purpose === 'swapIn') {
        const out = p.assistants[pend.swapOut ?? -1];
        if (!out) return 'Invalid assistant.';
        stack.shift();
        stack.unshift(out.id);
        p.assistants[pend.swapOut!] = { id, gold: out.gold, exhausted: false };
        addLog(state, pi, `${p.name} swapped the ${assistantDef(out.id).name} for the ${def.name}.`);
        done();
        return null;
      }
      const side = pend.purpose === 'goldEffect' ? def.gold : def.silver;
      done();
      addLog(state, pi, `${p.name} used the ${def.name} from the offer.`);
      if (side.options.length === 1) enqueueFront(state, side.options[0]);
      else state.pending = { type: 'option', prompt: `Choose what the ${def.name} does for you.`, options: side.options.map((o, i) => ({ label: side.labels[i], effects: o })), pick: 1, skippable: false };
      return null;
    }
    case 'pickOwnAssistant': {
      if (v.kind === 'skip') {
        done();
        return null;
      }
      if (v.kind !== 'assistant') return 'Choose one of your assistants.';
      const a = p.assistants[v.index];
      if (!a) return 'Choose one of your assistants.';
      if (pend.purpose === 'upgrade') {
        if (a.gold) return 'That assistant is already gold.';
        a.gold = true;
        a.exhausted = false;
        addLog(state, pi, `${p.name} turned the ${assistantDef(a.id).name} to gold.`);
        done();
        return null;
      }
      if (pend.purpose === 'refresh') {
        if (!a.exhausted) return 'That assistant is already ready.';
        a.exhausted = false;
        addLog(state, pi, `${p.name} made the ${assistantDef(a.id).name} ready again.`);
        const remaining = (pend.remaining ?? 1) - 1;
        if (remaining > 0 && p.assistants.some((x) => x.exhausted)) {
          state.pending = { type: 'pickOwnAssistant', purpose: 'refresh', remaining };
        } else done();
        return null;
      }
      // swapOut
      state.pending = { type: 'pickAssistant', purpose: 'swapIn', swapOut: v.index };
      return null;
    }
    case 'idolSlotEffect': {
      if (v.kind !== 'option') return 'Choose an idol slot effect.';
      const opt = IDOL_SLOT_OPTIONS[v.index];
      if (!opt) return 'Choose an idol slot effect.';
      done();
      enqueueFront(state, opt.effect);
      return null;
    }
    case 'payTravel': {
      if (v.kind === 'skip') {
        done();
        return null;
      }
      if (v.kind !== 'pay') return 'Choose how to pay the travel cost.';
      const check = checkPayment(state, p, v.pay, pend.icons, []);
      if (!check.ok) return check.error ?? 'Invalid payment.';
      applyPayment(state, p, v.pay);
      done();
      enqueueFront(state, pend.then);
      return null;
    }
    case 'moveGuardian': {
      if (v.kind === 'skip') {
        done();
        return null;
      }
      if (v.kind !== 'moveGuardian') return 'Choose a guardian and a destination.';
      const from = state.board.sites[v.fromSite];
      const to = state.board.sites[v.toSite];
      if (!from?.guardian || !playerOnSite(from, pi)) return 'Choose a guardian on a site you occupy.';
      if (!to || to.level > 1 || !isDiscovered(to) || to.guardian || siteOccupied(to)) return 'Choose an unoccupied level-0 or level-1 site without a guardian.';
      addLog(state, pi, `${p.name} sent the ${guardianDef(from.guardian).name} to ${theSite(to)}.`);
      to.guardian = from.guardian;
      from.guardian = null;
      done();
      enqueueFront(state, [{ k: 'activateSite', site: to.index }]);
      return null;
    }
    case 'relocate': {
      if (v.kind === 'skip') {
        done();
        return null;
      }
      if (v.kind !== 'relocate') return 'Choose an archaeologist and a destination.';
      const from = state.board.sites[v.fromSite];
      const to = state.board.sites[v.toSite];
      if (!from || from.spaces[v.fromSpace]?.player !== pi) return 'Choose one of your placed archaeologists.';
      if (!to || v.toSite === v.fromSite || !pend.levels.includes(to.level) || !isDiscovered(to)) return 'Choose a discovered site of the right level.';
      if (!freeSpaces(to).includes(v.toSpace)) return 'That space is not available.';
      to.spaces[v.toSpace] = from.spaces[v.fromSpace];
      from.spaces[v.fromSpace] = null;
      addLog(state, pi, `${p.name} moved an archaeologist to ${theSite(to)}.`);
      done();
      enqueueFront(state, [{ k: 'activateSite', site: to.index }]);
      return null;
    }
    case 'stoneKey':
      done();
      return null;
  }
  return 'Unsupported decision.';
}

function finishKeep(state: ArnakState, p: PlayerState, rest: CardInst[]): void {
  p.play.push(...rest);
}

// ---------------------------------------------------------------- rival turn entry point

export function runRivalTurn(input: ArnakState): ArnakState {
  if (!input.rival || !input.rivalTurn || input.gameOver) return input;
  const state = clone(input);
  state.lastEvent = null;
  state.turnNo = (state.turnNo ?? 0) + 1;
  rivalTakeTurn(state);
  if (state.log[state.log.length - 1]?.turn !== state.turnNo) addLog(state, -1, 'The rival rested.');
  afterRivalTurn(state);
  return state;
}

/** What the player has to decide, in one or two sentences. */
export function pendingSummary(p: Pending | null): string {
  if (!p) return '';
  switch (p.type) {
    case 'option':
      return p.pick > 1 && p.picked?.length ? `${p.prompt} ${p.picked.length} of ${p.pick} chosen.` : p.prompt;
    case 'selectCard':
    case 'arch':
      return p.prompt;
    case 'freeDigL0':
      return 'Send an archaeologist to one of the five sites in the bottom row for free, or skip.';
    case 'buy': {
      const what = p.kind === 'either' ? 'a card' : p.kind === 'item' ? 'an item' : 'an artifact';
      if (!p.free) return `Buy ${what} from the row, ${p.discount} cheaper than printed, or skip.`;
      return `Take ${what} from the row for free, or skip.${p.dest === 'hand' ? ' It goes to your hand.' : p.dest === 'top' ? ' It goes on top of your deck.' : ''}`;
    }
    case 'artifactEffect':
      return `Use the effect of the ${cardDef(p.card.id).name} now, for free?`;
    case 'research':
      return p.free
        ? 'Move your notebook one row up for free, or skip.'
        : `Move one row up the research track, ${p.discounts.map(describeBag).join(' or ')} cheaper, or skip.`;
    case 'researchBonusChoice':
      return 'Pick one of these bonus tiles. The others stay for whoever comes later.';
    case 'lostTempleBonus':
      return 'You reached the Lost Temple! Pick one bonus tile.';
    case 'rescueAssistant':
      return 'Pick one assistant to rescue. They are tired, and can help you from the next round on.';
    case 'overcome':
      return 'Tap a glowing guardian to overcome it without paying its price, or skip.';
    case 'activate':
      return `${p.remaining > 1 ? 'Tap two different sites, one after the other. You get both rewards' : 'Tap a site to get its reward'} without sending an archaeologist, or skip.${p.l2Surcharge ? ` A level-2 site costs ${describeBag(p.l2Surcharge)} first.` : ''}`;
    case 'pickAssistant':
      return p.purpose === 'gain'
        ? 'Pick an assistant. They help you once in every round.'
        : p.purpose === 'swapIn'
        ? 'Pick the assistant you want instead.'
        : `Pick an assistant from the offer and use the ${p.purpose === 'goldEffect' ? 'gold' : 'silver'} side once.`;
    case 'pickOwnAssistant':
      return p.purpose === 'upgrade'
        ? 'Pick the assistant who turns to gold: stronger, and ready again.'
        : p.purpose === 'refresh'
        ? 'Pick a used assistant. They can help you once more this round.'
        : 'Pick the assistant you give away, or skip.';
    case 'idolSlotEffect':
      return 'Pick one of the five idol rewards.';
    case 'payTravel':
      return `Pay ${describeTravel(p.icons)} to ${describeEffects(p.then)}, or skip. A card pays, or a plane hired for 2 coins.`;
    case 'moveGuardian':
      return 'Tap the guardian beside your archaeologist that you want to send away, or skip.';
    case 'relocate':
      return 'Tap the archaeologist you want to move, or skip.';
    case 'stoneKey':
      return 'Which idol do you take back out of its slot?';
  }
}

export { cardDef };
