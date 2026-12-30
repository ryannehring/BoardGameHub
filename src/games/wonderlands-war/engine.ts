/**
 * Local Wonderland's War table.
 * Ally set A. Forge uses a short three-track board.
 * Quest lines and the four unlocks are written for this table.
 * Each tea deals 16 cups plus a tray, which is shorter than the printed party.
 */
import { generateCryptoSeed, resolveGameSeed, stepMulberry32 } from '../../hub/random';
import { distinctNames, listNames } from '../../hub/words';
import {
  ALLY_NAME,
  ALLY_STRENGTH,
  ALLY_TYPES,
  buildRoundDeck,
  count,
  DIE_FACES,
  emptySupporters,
  FORGE_SPACES,
  PLATE_COUNT,
  QUESTS,
  questById,
  REGION_ORDER,
  REGION_TEXT,
  rewardsText,
  TILES,
  UNLOCKS,
  WONDERS,
  wonderById,
  wonderText,
} from './data';
import type {
  Action,
  AllyType,
  Battle,
  BattleReport,
  Chip,
  CreateOptions,
  FactionId,
  Pending,
  Player,
  RegionId,
  ReportRow,
  Reward,
  TeaCard,
  Tier,
  TrackId,
  WonderState,
} from './types';

export interface Breakdown {
  vp: number;
  castles: number;
  castleValue: number;
  quests: number;
  shards: number;
  total: number;
}

export interface BagCounts {
  total: number;
  madness: number;
  poison: number;
  allies: number;
}

const TRACKS: TrackId[] = ['leader', 'supporters', 'castle'];

function roll(state: WonderState): number {
  const step = stepMulberry32(state.rngSeed || 1);
  state.rngSeed = step.state;
  return step.value;
}

function shuffle<T>(state: WonderState, items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(roll(state) * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const LOG_MAX = 60;

function log(state: WonderState, message: string) {
  state.log.unshift(message);
  if (state.log.length > LOG_MAX) state.log.length = LOG_MAX;
}

/*
 * The log names a player by seat, and every screen puts in the name, or "you" for the one who reads it:
 * {0} is "Rose", {0s} is "Rose’s", and {0:is|are} takes the second word for "you".
 */
const who = (seat: number): string => `{${seat}}`;
const whose = (seat: number): string => `{${seat}s}`;

/** A number that only grows, for whatever needs a name of its own. */
function tick(state: WonderState): number {
  state.nextId += 1;
  return state.nextId;
}

function nid(state: WonderState): string {
  return `c${tick(state)}`;
}

function rollDie(state: WonderState): number {
  if (state.dieQueue.length) return state.dieQueue.shift() ?? 1;
  return DIE_FACES[Math.floor(roll(state) * DIE_FACES.length)] ?? 1;
}

/** A shard costs 1 point at the end. The Cheshire Cat may hand one on. */
function rollShards(state: WonderState, player: Player) {
  const n = rollDie(state);
  player.shards += n;
  state.lastRoll = { id: tick(state), seat: player.id, n };
  log(state, `${who(player.id)} rolled ${count(n, 'shard')}: minus ${count(n, 'point')}.`);
  if (player.faction === 'cheshire' && n >= 2) state.placeQueue.push({ kind: 'cheshire', seat: player.id });
}

export function moveDir(faction: FactionId): 1 | -1 {
  return faction === 'alice' ? -1 : 1;
}

export function crossesHead(from: number, to: number, dir: 1 | -1, n: number): boolean {
  if (from < 0 || to < 0 || to >= n || n <= 0) return false;
  let i = from;
  for (let step = 0; step < n; step += 1) {
    const next = dir === 1 ? (i + 1) % n : (i - 1 + n) % n;
    if (dir === 1 && next === 0) return true;
    if (dir === -1 && next === n - 1) return true;
    if (next === to) return false;
    i = next;
  }
  return false;
}

/** This cup stands behind the Head of the table: the player has to stop there first. */
export function pastHead(state: WonderState, player: Player, plate: number): boolean {
  return !player.hatterFree && crossesHead(player.pos, plate, moveDir(player.faction), state.plates.length);
}

export function canVisitHead(state: WonderState): boolean {
  const player = state.players[state.active];
  return state.phase === 'tea' && !state.pending && !!player && player.pos >= 0 && !player.hatterFree;
}

export function chipCanBeForged(chip: Chip, source: 'track' | 'chip'): boolean {
  return !(chip.kind === 'ally' && chip.ally === 'rook' && source === 'chip');
}

export function unitsInRegion(player: Player, region: RegionId): number {
  let n = player.supporters[region];
  if (player.leaderRegion === region) n += 1;
  n += player.wonders.filter((w) => w.region === region).length;
  return n;
}

export function bagCounts(player: Player): BagCounts {
  return {
    total: player.bag.length,
    madness: player.bag.filter((c) => c.kind === 'madness').length,
    poison: player.bag.filter((c) => c.kind === 'poison').length,
    allies: player.bag.filter((c) => c.kind === 'ally').length,
  };
}

function allChips(player: Player): Chip[] {
  return [
    ...player.bag,
    ...player.exhausted,
    ...player.active,
    ...player.tracks.leader,
    ...player.tracks.supporters,
    ...player.tracks.castle,
    ...(player.starred ? [player.starred] : []),
  ];
}

const alliesOf = (player: Player): Chip[] => allChips(player).filter((chip) => chip.kind === 'ally');

/** What the second part of each quest counts at the end. `most`: not more than that. */
const GOALS: Record<string, { need: number; most?: true; now: (player: Player) => number }> = {
  'quiet-cup': { need: 4, now: (player) => alliesOf(player).length },
  'brass-halt': { need: 2, now: (player) => allChips(player).filter((chip) => chip.kind === 'forge').length },
  'flower-count': { need: 3, now: (player) => alliesOf(player).filter(({ ally }) => ally === 'rose').length },
  'pool-win': { need: 3, now: (player) => player.castles.length },
  'witzend-eight': { need: 5, now: (player) => player.leaderStrength },
  'long-draw': { need: 6, now: (player) => alliesOf(player).filter(({ ally }) => ally === 'creature' || ally === 'rook').length },
  'shield-rest': { need: 1, most: true, now: (player) => player.shards },
  'castle-hold': { need: 5, now: (player) => player.castleValue },
};

/** How far a player is with the second part of a quest. */
export function questGoal(player: Player, questId: string): { now: number; need: number; met: boolean } {
  const goal = GOALS[questId];
  if (!goal) return { now: 0, need: 0, met: false };
  const now = goal.now(player);
  return { now, need: goal.need, met: goal.most ? now <= goal.need : now >= goal.need };
}

export function breakdown(state: WonderState, seat: number): Breakdown {
  const player = state.players[seat];
  let quests = 0;
  if (player) {
    for (const quest of player.quests) {
      const { met } = questGoal(player, quest.id);
      if (quest.feat && met) quests += 9;
      else if (quest.feat || met) quests += 3;
    }
  }
  const castles = (player?.castles.length ?? 0) * (player?.castleValue ?? 0);
  const vp = player?.vp ?? 0;
  const shards = player?.shards ?? 0;
  return {
    vp,
    castles: player?.castles.length ?? 0,
    castleValue: player?.castleValue ?? 0,
    quests,
    shards,
    total: vp + castles + quests - shards,
  };
}

/** What everybody may know: without the goals of secret quests, but with the feats that were seen in battle. */
export function publicScore(player: Player): number {
  const feats = player.quests.filter((quest) => quest.feat).length;
  return player.vp + player.castles.length * player.castleValue + feats * 3 - player.shards;
}

/** Units that a Madness or Poison chip costs this player, if it is drawn now. */
export function hazardCost(player: Player, chip: Pick<Chip, 'kind' | 'madness'>): number {
  if (chip.kind === 'poison') return 1;
  return player.madnessTrack.length + 1 + (chip.madness === 2 ? 1 : 0);
}

/** Nobody has to choose anything: the table goes on by itself, with `next`. */
export function goesOnAlone(state: WonderState): boolean {
  return state.phase === 'report' || (state.phase === 'battle' && !state.pending && !!state.battle?.opening);
}

export function actorSeat(state: WonderState): number | null {
  if (state.phase === 'game-over') return null;
  if (state.pending) return state.pending.seat;
  if (state.phase === 'wager') return state.wagerSeats.find((seat) => state.wagers[seat] == null) ?? null;
  if (state.phase === 'battle') {
    if (!state.battle || state.battle.opening || state.battle.done) return null;
    return state.battle.pulse;
  }
  if (state.phase === 'tea' || state.phase === 'venture') return state.active;
  return null;
}

function makeFaction(state: WonderState, strength: number): Chip {
  return { id: nid(state), kind: 'faction', name: 'House chip', strength };
}

function makeMadness(state: WonderState, madness: 1 | 2): Chip {
  return {
    id: nid(state),
    kind: 'madness',
    name: madness === 2 ? 'Deep madness' : 'Madness',
    strength: 0,
    madness,
  };
}

function makeAlly(state: WonderState, ally: AllyType, tier: Tier): Chip {
  return {
    id: nid(state),
    kind: 'ally',
    ally,
    tier,
    name: `${tier === 'weak' ? 'Weak' : 'Strong'} ${ALLY_NAME[ally].toLowerCase()}`,
    strength: ALLY_STRENGTH[ally][tier],
  };
}

function makeForge(state: WonderState): Chip {
  return { id: nid(state), kind: 'forge', name: 'Forge', strength: 1 };
}

function makeArtifact(state: WonderState): Chip {
  return { id: nid(state), kind: 'artifact', name: 'Relic', strength: 2 };
}

function makePoison(state: WonderState): Chip {
  return { id: nid(state), kind: 'poison', name: 'Poison', strength: 0 };
}

function makeWonderChip(state: WonderState, wonderId: string, name: string, strength: number): Chip {
  return { id: nid(state), kind: 'wonder', name, strength, wonderId };
}

function blankPlayer(options: CreateOptions['players'][number], id: number): Player {
  return {
    id,
    name: options.name.trim() || `Player ${id + 1}`,
    faction: options.faction,
    ai: options.ai,
    pos: -1,
    leaderStrength: 2,
    leaderRegion: null,
    ventured: false,
    teaCards: 0,
    supporterSupply: 14,
    supporters: emptySupporters(),
    castles: [],
    castleValue: 3,
    bag: [],
    exhausted: [],
    active: [],
    madnessTrack: [],
    tracks: { leader: [], supporters: [], castle: [] },
    starred: null,
    starUsed: false,
    shield: 'ready',
    shards: 0,
    vp: 0,
    unlocks: [],
    discs: 4,
    quests: [],
    poisonSupply: 0,
    poisonPlacedThisTurn: false,
    hatterRefilled: false,
    wonders: [],
    wonderReserve: [],
    arm: false,
  };
}

function clockwiseFrom(region: RegionId, closed: RegionId | null): RegionId {
  let i = REGION_ORDER.indexOf(region);
  for (let step = 0; step < REGION_ORDER.length; step += 1) {
    i = (i + 1) % REGION_ORDER.length;
    const next = REGION_ORDER[i];
    if (next && next !== closed) return next;
  }
  return 'red-keep';
}

function moveSteps(from: RegionId, steps: number, closed: RegionId | null): RegionId {
  let cur = from;
  for (let i = 0; i < steps; i += 1) cur = clockwiseFrom(cur, closed);
  return cur;
}

function dealTea(state: WonderState, round: 1 | 2 | 3) {
  const deck = shuffle(state, state.decks[round] ?? []);
  state.decks[round] = [];
  const plates = [];
  for (let i = 0; i < PLATE_COUNT; i += 1) {
    plates.push({ card: deck.shift() ?? null, poison: false });
  }
  state.plates = plates;
  state.tray = deck;
}

/** New cups for the empty places, but not where a leader stands. Returns how many. */
function refill(state: WonderState): number {
  let n = 0;
  state.plates.forEach((plate, index) => {
    const taken = state.players.some((player) => !player.ventured && player.pos === index);
    const card = plate.card || taken ? undefined : state.tray.shift();
    if (!card) return;
    plate.card = card;
    n += 1;
  });
  return n;
}

const newCups = (state: WonderState, n: number): string => (
  n ? count(n, 'new cup') : state.tray.length ? 'every empty spot had a leader on it' : 'no new cups are left'
);

/** Before the first chip. Supporters count nothing: they only let a player survive Madness. */
function startingParts(player: Player, region: RegionId): { leader: number; wonders: number; castle: number } {
  return {
    leader: player.leaderRegion === region ? player.leaderStrength : 0,
    wonders: player.wonders.filter((figure) => figure.region === region).reduce((sum, figure) => sum + (wonderById(figure.id)?.strength ?? 0), 0),
    castle: player.castles.includes(region) ? 2 : 0,
  };
}

export function createGame(options: CreateOptions): WonderState {
  const specs = options.players;
  if (specs.length < 2 || specs.length > 5) throw new Error('Wonderland’s War seats 2 to 5.');
  const factions = new Set(specs.map((p) => p.faction));
  if (factions.size !== specs.length) throw new Error('Each player needs a different faction.');

  const gameSeed = options.seed !== undefined ? resolveGameSeed(options.seed) : generateCryptoSeed();
  const state: WonderState = {
    round: 1,
    phase: 'tea',
    players: specs.map((spec, id) => blankPlayer(spec, id)),
    active: 0,
    plates: [],
    tray: [],
    decks: [[], buildRoundDeck(1), buildRoundDeck(2), buildRoundDeck(3)],
    market: [],
    wonderDeck: [],
    questDeck: [],
    supply: {},
    tiles: { 'red-keep': null, tulgey: null, meadow: null, pool: null, witzend: null },
    closed: specs.length < 5 ? 'meadow' : null,
    token: 'red-keep',
    regionQueue: [],
    battle: null,
    pending: null,
    placeQueue: [],
    awardQueue: [],
    forgeQueue: [],
    wagerSeats: [],
    wagers: {},
    afterPlace: null,
    log: [],
    ranking: [],
    seed: gameSeed,
    rngSeed: gameSeed,
    nextId: 0,
    dieQueue: [...(options.dieQueue ?? [])],
    drawScript: {},
  };
  if (options.drawScript) {
    for (const [seat, ids] of Object.entries(options.drawScript)) {
      state.drawScript[Number(seat)] = [...ids];
    }
  }
  for (const ally of ALLY_TYPES) {
    state.supply[`${ally}:weak`] = 4;
    state.supply[`${ally}:strong`] = 4;
  }
  for (const player of state.players) {
    const bag = [1, 2, 2, 3].map((strength) => makeFaction(state, strength));
    bag.push(makeMadness(state, 1), makeMadness(state, 1));
    player.bag = shuffle(state, bag);
    if (player.faction === 'jabberwock') player.poisonSupply = state.players.length + 2;
  }
  const wonderDeck = shuffle(state, WONDERS);
  state.market = wonderDeck.splice(0, 3);
  state.wonderDeck = wonderDeck;
  // The Meadow is closed with fewer than five: nobody could ever do this feat there.
  state.questDeck = shuffle(state, QUESTS.map((q) => q.id).filter((id) => id !== 'flower-count' || !state.closed));
  const tileDeck = shuffle(state, TILES);
  let tileIndex = 0;
  for (const region of REGION_ORDER) {
    if (region === state.closed) continue;
    const tile = tileDeck[tileIndex];
    tileIndex += 1;
    if (tile) state.tiles[region] = [...tile];
  }
  if (options.debugPlates) {
    state.plates = options.debugPlates.slice(0, PLATE_COUNT).map((card) => ({ card, poison: false }));
    while (state.plates.length < PLATE_COUNT) state.plates.push({ card: null, poison: false });
    state.tray = [...(options.debugTray ?? [])];
  } else {
    dealTea(state, 1);
  }
  const origin = state.closed ? clockwiseFrom(state.closed, state.closed) : 'red-keep';
  const steps = rollDie(state);
  state.token = moveSteps(origin, steps, state.closed);
  if (state.closed) log(state, 'The Meadow is closed: it needs five players.');
  log(state, `Round 1 began with a tea party. The first battle will be for ${REGION_TEXT[state.token]}.`);
  resumeTea(state);
  return state;
}

function tileValue(state: WonderState, region: RegionId): number {
  return state.tiles[region]?.[state.round - 1] ?? 0;
}

function canPlaceCastle(state: WonderState, seat: number, region: RegionId): boolean {
  const player = state.players[seat];
  if (!player || state.closed === region) return false;
  if (player.castles.includes(region) || player.castles.length >= 5) return false;
  return true;
}

function choiceOptions(state: WonderState, seat: number, region: RegionId): Array<'vp' | 'castle'> {
  const options: Array<'vp' | 'castle'> = ['vp'];
  if (canPlaceCastle(state, seat, region)) options.push('castle');
  return options;
}

function pullChip(state: WonderState, seat: number): Chip | null {
  const player = state.players[seat];
  if (!player) return null;
  const script = state.drawScript[seat];
  if (script && script.length) {
    const id = script.shift();
    const index = player.bag.findIndex((chip) => chip.id === id);
    if (index >= 0) return player.bag.splice(index, 1)[0] ?? null;
  }
  if (!player.bag.length) return null;
  const index = Math.floor(roll(state) * player.bag.length);
  return player.bag.splice(index, 1)[0] ?? null;
}

function giveAlly(state: WonderState, seat: number, ally: AllyType, tier: Tier) {
  const key = `${ally}:${tier}`;
  if ((state.supply[key] ?? 0) > 0) {
    state.supply[key] = (state.supply[key] ?? 0) - 1;
    state.players[seat]?.bag.push(makeAlly(state, ally, tier));
    return;
  }
  const options = ALLY_TYPES.filter((other) => (state.supply[`${other}:${tier}`] ?? 0) > 0);
  if (options.length === 1 && options[0]) {
    giveAlly(state, seat, options[0], tier);
    return;
  }
  if (options.length > 1) {
    state.placeQueue.push({ kind: 'ally', seat, tier, options });
    return;
  }
  log(state, `No ${tier} ally chips are left for ${who(seat)}.`);
}

function applyReward(state: WonderState, seat: number, reward: Reward, banner: { used: boolean }) {
  const player = state.players[seat];
  if (!player) return;
  switch (reward.kind) {
    case 'shards':
      rollShards(state, player);
      break;
    case 'leader':
      if (player.leaderStrength >= 6) {
        log(state, `${whose(seat)} leader has the highest strength, 6, already${player.shards > 0 ? ': 1 shard went away instead' : ''}.`);
        if (player.shards > 0) player.shards -= 1;
      } else {
        player.leaderStrength += 1;
        log(state, `${whose(seat)} leader has strength ${player.leaderStrength} now.`);
      }
      break;
    case 'madness-out': {
      const index = player.bag.findIndex((chip) => chip.kind === 'madness' && chip.madness !== 2);
      if (index >= 0) {
        player.bag.splice(index, 1);
      } else log(state, `${who(seat)} had no Madness chip to throw out.`);
      break;
    }
    case 'supporters': {
      let n = reward.n;
      if (!banner.used && player.unlocks.includes('banner')) {
        n += 1;
        banner.used = true;
      }
      const left = Math.min(n, player.supporterSupply);
      if (left > 0) {
        state.placeQueue.push({
          kind: 'supporters',
          seat,
          left,
          split: player.faction === 'queen',
        });
      }
      break;
    }
    case 'castle':
      if (REGION_ORDER.some((region) => canPlaceCastle(state, seat, region))) {
        state.placeQueue.push({ kind: 'castle', seat });
      }
      break;
    case 'quest': {
      const id = state.questDeck.shift();
      if (id) {
        player.quests.push({ id, feat: false });
      } else log(state, `No quests are left for ${who(seat)}.`);
      break;
    }
    case 'quest-pick': {
      const options = [state.questDeck.shift(), state.questDeck.shift()].filter((id): id is string => !!id);
      if (options.length === 1) {
        player.quests.push({ id: options[0], feat: false });
      } else if (options.length === 2) {
        state.placeQueue.push({ kind: 'quest', seat, options });
      }
      break;
    }
    case 'unlock':
      if (player.discs > 0 && UNLOCKS.some((u) => !player.unlocks.includes(u.id))) {
        state.placeQueue.push({ kind: 'unlock', seat });
      }
      break;
    case 'wonder':
      if (state.market.length) state.placeQueue.push({ kind: 'wonder', seat });
      break;
    case 'ally':
      giveAlly(state, seat, reward.ally, reward.tier);
      break;
    case 'forge':
      player.bag.push(makeForge(state));
      break;
    default:
      break;
  }
}

function resumeTea(state: WonderState) {
  const player = state.players[state.active];
  if (!player || player.ventured) return;
  if (player.wonderReserve.length) {
    const wonderId = player.wonderReserve[0];
    if (wonderId) {
      state.phase = 'tea';
      state.pending = { kind: 'figure', seat: player.id, wonderId };
      return;
    }
  }
  const cups = state.plates.some((plate) => plate.card);
  if (player.teaCards >= 4 || !cups) {
    state.phase = 'venture';
    state.pending = null;
    return;
  }
  if (
    player.faction === 'jabberwock' &&
    !player.poisonPlacedThisTurn &&
    player.poisonSupply > 0 &&
    cups &&
    !state.plates.some((plate) => plate.poison)
  ) {
    state.phase = 'tea';
    state.pending = { kind: 'poison', seat: player.id };
    return;
  }
  state.phase = 'tea';
  state.pending = null;
}

function endTeaTurn(state: WonderState) {
  if (state.players.every((player) => player.ventured)) {
    startWar(state);
    return;
  }
  const count = state.players.length;
  for (let step = 1; step <= count; step += 1) {
    const index = (state.active + step) % count;
    const player = state.players[index];
    if (player && !player.ventured) {
      state.active = index;
      player.poisonPlacedThisTurn = false;
      resumeTea(state);
      return;
    }
  }
}

/** Something may have run out since the cup was taken: then there is nothing to ask. */
function stillOpen(state: WonderState, next: Pending): boolean {
  const player = state.players[next.seat];
  if (!player) return false;
  if (next.kind === 'supporters') {
    next.left = Math.min(next.left, player.supporterSupply);
    if (next.left <= 0) log(state, `${who(next.seat)} had no supporters left to place.`);
    return next.left > 0;
  }
  if (next.kind === 'castle') return REGION_ORDER.some((region) => canPlaceCastle(state, next.seat, region));
  if (next.kind === 'cheshire') return player.shards > 0;
  return true;
}

function openPlace(state: WonderState) {
  if (state.pending) return;
  while (state.placeQueue.length) {
    const next = state.placeQueue.shift()!;
    if (!stillOpen(state, next)) continue;
    state.pending = next;
    return;
  }
  if (state.afterPlace === 'end-turn') {
    state.afterPlace = null;
    endTeaTurn(state);
  }
}

function finishPending(state: WonderState) {
  state.pending = null;
  const turnEnds = state.afterPlace === 'end-turn';
  openPlace(state);
  // A lost Wonderlandian has come back, and the turn itself begins now: the next one, or the poison.
  if (!turnEnds && !state.pending && state.phase === 'tea') resumeTea(state);
  pump(state);
}

interface CupChoice {
  half?: 0 | 1;
  corrupt?: boolean;
}

export function rewardsOf(card: TeaCard, { half, corrupt }: CupChoice): Reward[] {
  return [
    ...card.fixed,
    ...(card.choice && half != null ? card.choice[half] : []),
    ...(card.corrupt && corrupt ? [{ kind: 'shards' } as Reward, ...card.corrupt] : []),
  ];
}

function takeCard(state: WonderState, index: number, opts: CupChoice) {
  const plate = state.plates[index];
  const card = plate?.card;
  if (!card) throw new Error('That cup is empty.');
  if (card.choice && opts.half == null) throw new Error('Choose a half of the card.');
  if (card.corrupt && opts.corrupt == null) throw new Error('Choose whether to take the shards.');
  const player = state.players[state.active];
  if (!player) throw new Error('No active player.');
  plate.card = null;
  player.teaCards += 1;
  const rewards = rewardsOf(card, opts);
  log(state, `${who(player.id)} took ${card.label}: ${rewardsText(rewards)}.`);
  if (plate.poison) {
    plate.poison = false;
    if (player.faction === 'jabberwock') {
      player.poisonSupply += 1;
      log(state, `${who(player.id)} took back the poison from that cup.`);
    } else {
      player.bag.push(makePoison(state));
      log(state, `The cup was poisoned: a Poison chip went into ${whose(player.id)} bag.`);
    }
  }
  state.afterPlace = 'end-turn';
  const banner = { used: false };
  for (const reward of rewards) applyReward(state, player.id, reward, banner);
  openPlace(state);
  pump(state);
}

function takePlate(state: WonderState, index: number, opts: CupChoice) {
  if (state.phase !== 'tea' || state.pending) throw new Error('You cannot take a cup right now.');
  const player = state.players[state.active];
  const plate = state.plates[index];
  if (!player || !plate?.card) throw new Error('That cup is empty.');
  if (pastHead(state, player, index)) throw new Error('Go to the Head of the table first.');
  if (player.hatterFree) delete player.hatterFree;
  else player.pos = index;
  takeCard(state, index, opts);
}

/** Every leader who comes to the Head of the table stops there: new cups, and a roll for shards. */
function goToHead(state: WonderState) {
  const player = state.players[state.active];
  if (!player || !canVisitHead(state)) throw new Error('You cannot go to the Head of the table right now.');
  player.pos = -1;
  log(state, `${who(player.id)} came to the Head of the table: ${newCups(state, refill(state))}.`);
  rollShards(state, player);
  openPlace(state);
}

function fillAsHatter(state: WonderState) {
  const player = state.players[state.active];
  if (state.phase !== 'tea' || state.pending || player?.faction !== 'hatter' || player.hatterRefilled) {
    throw new Error('The Hatter can do this only once in a tea party.');
  }
  player.hatterRefilled = true;
  player.hatterFree = true;
  log(state, `${who(player.id)} filled the table again (${newCups(state, refill(state))}) and may take any cup.`);
}

function placeSupporters(state: WonderState, region: RegionId, wanted: number) {
  const pending = state.pending;
  if (pending?.kind !== 'supporters') throw new Error('No supporters to place.');
  if (state.closed === region) throw new Error('That region is closed.');
  const player = state.players[pending.seat];
  if (!player) throw new Error('Missing player.');
  // Never more than there are: a match that was saved with too many must be able to go on.
  const left = Math.min(pending.left, player.supporterSupply);
  const n = pending.split ? Math.min(Math.max(wanted, 1), left) : left;
  player.supporterSupply -= n;
  player.supporters[region] += n;
  pending.left = left - n;
  if (n) log(state, `${who(pending.seat)} placed ${count(n, 'supporter')} in ${REGION_TEXT[region]}.`);
  if (pending.left <= 0) finishPending(state);
}

function placeFigure(state: WonderState, region: RegionId) {
  const pending = state.pending;
  if (pending?.kind !== 'figure') throw new Error('No wonder to place.');
  if (state.closed === region) throw new Error('That region is closed.');
  const player = state.players[pending.seat];
  if (!player) throw new Error('Missing player.');
  const reserve = player.wonderReserve.indexOf(pending.wonderId);
  if (reserve >= 0) player.wonderReserve.splice(reserve, 1);
  const existing = player.wonders.find((figure) => figure.id === pending.wonderId);
  if (existing) existing.region = region;
  else player.wonders.push({ id: pending.wonderId, region });
  log(state, `${who(pending.seat)} sent ${wonderText(pending.wonderId)} to ${REGION_TEXT[region]}.`);
  finishPending(state);
}

function placeCastle(state: WonderState, region: RegionId) {
  const pending = state.pending;
  if (pending?.kind !== 'castle') throw new Error('No castle to place.');
  if (!canPlaceCastle(state, pending.seat, region)) throw new Error('You cannot place a castle there.');
  const player = state.players[pending.seat];
  if (!player) return;
  player.castles.push(region);
  log(state, `${who(pending.seat)} built a castle in ${REGION_TEXT[region]}.`);
  finishPending(state);
}

function placeLeader(state: WonderState, region: RegionId) {
  if (state.phase !== 'venture' || state.pending) throw new Error('You cannot place a leader right now.');
  if (state.closed === region) throw new Error('That region is closed.');
  const player = state.players[state.active];
  if (!player) throw new Error('No active player.');
  player.leaderRegion = region;
  player.ventured = true;
  log(state, `${whose(player.id)} leader went to ${REGION_TEXT[region]}.`);
  endTeaTurn(state);
  pump(state);
}

function exhaustOne(state: WonderState, player: Player, chip: Chip) {
  delete chip.counted;
  if (chip.kind === 'ally' && chip.ally === 'creature' && chip.tier) {
    const other: Tier = chip.tier === 'weak' ? 'strong' : 'weak';
    state.supply[`${chip.ally}:${chip.tier}`] = (state.supply[`${chip.ally}:${chip.tier}`] ?? 0) + 1;
    const key = `creature:${other}`;
    if ((state.supply[key] ?? 0) > 0) {
      state.supply[key] = (state.supply[key] ?? 0) - 1;
      player.exhausted.push(makeAlly(state, 'creature', other));
      return;
    }
  }
  player.exhausted.push(chip);
}

function loseUnits(state: WonderState, seat: number, region: RegionId, n: number) {
  const player = state.players[seat];
  if (!player) return;
  let left = n;
  while (left > 0 && player.supporters[region] > 0) {
    player.supporters[region] -= 1;
    player.supporterSupply = Math.min(14, player.supporterSupply + 1);
    left -= 1;
  }
  while (left > 0) {
    const index = player.wonders.findIndex((figure) => figure.region === region);
    if (index < 0) break;
    const [figure] = player.wonders.splice(index, 1);
    if (figure) player.wonderReserve.push(figure.id);
    left -= 1;
  }
  if (left > 0 && player.leaderRegion === region) {
    player.leaderRegion = null;
  }
}

function bustPlayer(state: WonderState, seat: number) {
  const battle = state.battle;
  const player = state.players[seat];
  if (!battle || !player || battle.busted.includes(seat)) return;
  battle.busted.push(seat);
  battle.strength[seat] = 0;
  for (const chip of player.active) exhaustOne(state, player, chip);
  player.active = [];
  player.arm = false;
  player.shield = 'ready';
}

function refreshMadness(state: WonderState, seat: number) {
  const player = state.players[seat];
  if (!player) return;
  player.bag.push(...player.exhausted, ...player.madnessTrack);
  player.exhausted = [];
  player.madnessTrack = [];
  log(state, `That was ${whose(seat)} fourth Madness chip: all used chips went back into the bag.`);
}

function resolveHazard(state: WonderState, seat: number, chip: Chip) {
  const battle = state.battle;
  const player = state.players[seat];
  if (!battle || !player) return;
  battle.draws += 1;
  const before = unitsInRegion(player, battle.region);
  loseUnits(state, seat, battle.region, hazardCost(player, chip));
  if (chip.kind === 'poison') {
    const owner = state.players.find((p) => p.faction === 'jabberwock');
    if (owner) owner.poisonSupply += 1;
  } else player.madnessTrack.push(chip);
  const left = unitsInRegion(player, battle.region);
  const drew = `${who(seat)} drew a ${chip.kind === 'poison' ? 'Poison' : chip.madness === 2 ? 'double Madness' : 'Madness'} chip`;
  log(state, left ? `${drew}: ${count(before - left, 'unit')} lost, ${left} left.` : `${drew} and lost the last unit there: out of this battle.`);
  if (!left) bustPlayer(state, seat);
  if (player.madnessTrack.length >= 4) refreshMadness(state, seat);
}

/** "a house chip", "a weak rose", "the Caterpillar". */
const chipText = (chip: Chip): string => (chip.kind === 'wonder' ? wonderText(chip.wonderId ?? '') : `a ${chip.name.toLowerCase()}`);

function hasEdge(player: Player, chip: Chip): boolean {
  return chip.kind === 'faction' && player.unlocks.includes('edge');
}

function commitChip(
  state: WonderState,
  seat: number,
  chip: Chip,
  opts: { double: boolean; returned: boolean; armed: boolean }
) {
  const player = state.players[seat];
  const battle = state.battle;
  if (!player || !battle) return;
  if (chip.kind === 'madness' || chip.kind === 'poison') {
    resolveHazard(state, seat, chip);
    return;
  }
  battle.draws += 1;
  const edge = hasEdge(player, chip);
  const rook = chip.kind === 'ally' && chip.ally === 'rook';
  const times = (opts.armed && !rook ? 2 : 1) * (opts.double ? 2 : 1);
  const strength = (chip.strength + (edge ? 1 : 0)) * times;
  if (opts.returned) {
    const exhausted = player.exhausted.pop();
    if (!exhausted) throw new Error('No used chip to put back.');
    player.bag.push(exhausted);
  }
  chip.counted = strength;
  player.active.push(chip);
  const now = (battle.strength[seat] ?? 0) + strength;
  battle.strength[seat] = now;
  if (chip.kind === 'ally' && chip.ally === 'flamingo') player.arm = true;
  log(
    state,
    `${who(seat)} drew ${chipText(chip)}: ${chip.strength}${edge ? ', +1 for Sharper service' : ''}${times > 1 ? `, doubled ${times > 2 ? 'twice ' : ''}to ${strength}` : ''}. Now ${now}.${opts.returned ? ' A used chip went back into the bag.' : ''}`
  );
}

function armFlags(player: Player, chip: Chip): { apply: boolean; consume: boolean } {
  if (!player.arm) return { apply: false, consume: false };
  if (chip.kind === 'madness' || chip.kind === 'poison') return { apply: false, consume: false };
  if (chip.kind === 'ally' && chip.ally === 'rook') return { apply: false, consume: true };
  return { apply: true, consume: true };
}

function presentChip(state: WonderState, item: { seat: number; chip: Chip }): boolean {
  const player = state.players[item.seat];
  if (!player) return false;
  const chip = item.chip;
  if ((chip.kind === 'madness' || chip.kind === 'poison') && player.shield === 'ready') {
    state.pending = { kind: 'shield', seat: item.seat, chip };
    return true;
  }
  const flags = armFlags(player, chip);
  if (flags.consume) player.arm = false;
  if (chip.kind === 'ally' && chip.ally === 'soldier') {
    state.pending = { kind: 'soldier', seat: item.seat, chip, armed: flags.apply };
    return true;
  }
  commitChip(state, item.seat, chip, { double: false, returned: false, armed: flags.apply });
  return false;
}

function alive(battle: Battle, seat: number): boolean {
  return !battle.halted.includes(seat) && !battle.busted.includes(seat);
}

/** The report is written while the battle is counted. */
function reportOf(state: WonderState, battle: Battle): BattleReport {
  battle.report ??= {
    id: tick(state),
    round: state.round,
    region: battle.region,
    winner: null,
    tied: false,
    rows: battle.participants.map((seat) => ({
      seat,
      strength: battle.strength[seat] ?? 0,
      out: battle.busted.includes(seat),
      points: 0,
      castle: false,
      extras: [],
    })),
    bets: [],
    before: state.players.map(publicScore),
    after: [],
  };
  return battle.report;
}

function rowOf(state: WonderState, battle: Battle, seat: number): ReportRow {
  return reportOf(state, battle).rows.find((row) => row.seat === seat)!;
}

function closeBattle(state: WonderState) {
  const battle = state.battle;
  if (!battle || battle.done) return;
  battle.done = true;
  reportOf(state, battle);
  scoreAwards(state);
  state.phase = 'award';
}

function endIfReady(state: WonderState): boolean {
  const battle = state.battle;
  if (!battle) return false;
  if (battle.done) return true;
  const contenders = battle.participants.filter((seat) => !battle.busted.includes(seat));
  const aliveSeats = battle.participants.filter((seat) => alive(battle, seat));
  if (!aliveSeats.length) {
    closeBattle(state);
    return true;
  }
  const capped = contenders.filter((seat) => (battle.strength[seat] ?? 0) >= 25);
  if (capped.length) {
    battle.capTie = capped.length >= 2;
    closeBattle(state);
    return true;
  }
  if (aliveSeats.length === 1) {
    const seat = aliveSeats[0];
    if (seat == null) return false;
    const lead = battle.strength[seat] ?? 0;
    const ahead = contenders.filter((other) => other !== seat).every((other) => (battle.strength[other] ?? 0) < lead);
    if (ahead) {
      battle.halted.push(seat);
      closeBattle(state);
      return true;
    }
  }
  return false;
}

function advancePulse(state: WonderState) {
  const battle = state.battle;
  if (!battle || battle.done) return;
  const current = battle.pulse ?? battle.participants[0] ?? 0;
  const index = Math.max(0, battle.participants.indexOf(current));
  let next: number | null = null;
  for (let step = 1; step < battle.participants.length; step += 1) {
    const seat = battle.participants[(index + step) % battle.participants.length];
    if (seat != null && alive(battle, seat)) {
      next = seat;
      break;
    }
  }
  if (next == null) {
    endIfReady(state);
    return;
  }
  battle.pulse = next;
  endIfReady(state);
}

function afterChip(state: WonderState) {
  const battle = state.battle;
  if (!battle || battle.done) {
    pump(state);
    return;
  }
  if (!battle.queue.length) {
    if (!endIfReady(state) && !battle.opening && !battle.done) advancePulse(state);
  }
  pump(state);
}

function openDraw(state: WonderState) {
  const battle = state.battle;
  if (!battle) return;
  battle.queue = [];
  battle.opening = true;
  for (const seat of battle.participants) {
    const chip = pullChip(state, seat);
    if (!chip) {
      battle.halted.push(seat);
      log(state, `${whose(seat)} bag is empty: no more chips in this battle.`);
      continue;
    }
    battle.queue.push({ seat, chip });
  }
  state.phase = 'battle';
}

function scoreAwards(state: WonderState) {
  const battle = state.battle;
  if (!battle) return;
  const tile = tileValue(state, battle.region);
  const contenders = battle.participants.filter((seat) => !battle.busted.includes(seat));
  state.awardQueue = [];
  if (!contenders.length) {
    battle.winner = null;
    battle.tied = false;
    log(state, `Everybody is out: nobody gets anything for ${REGION_TEXT[battle.region]}.`);
    return;
  }
  const capped = contenders.filter((seat) => (battle.strength[seat] ?? 0) >= 25);
  const first =
    battle.capTie && capped.length >= 2
      ? capped
      : contenders.filter((seat) => (battle.strength[seat] ?? 0) === Math.max(...contenders.map((s) => battle.strength[s] ?? 0)));
  if (first.length > 1) {
    battle.winner = null;
    battle.tied = true;
    reportOf(state, battle).tied = true;
    for (const seat of first) state.awardQueue.push({ seat, options: choiceOptions(state, seat, battle.region) });
    log(state, `${listNames(first.map(who))} tied for ${REGION_TEXT[battle.region]}. Each takes ${count(tile, 'point')} or a castle.`);
    return;
  }
  const seat = first[0];
  if (seat == null) return;
  battle.winner = seat;
  battle.tied = false;
  reportOf(state, battle).winner = seat;
  const player = state.players[seat];
  if (!player) return;
  if (battle.participants.length === 1) {
    state.awardQueue.push({ seat, options: choiceOptions(state, seat, battle.region) });
    log(state, `${who(seat)} {${seat}:was|were} alone in ${REGION_TEXT[battle.region]}.`);
    return;
  }
  const row = rowOf(state, battle, seat);
  row.points = tile;
  player.vp += tile;
  if (canPlaceCastle(state, seat, battle.region)) {
    player.castles.push(battle.region);
    row.castle = true;
  }
  log(state, `${who(seat)} won ${REGION_TEXT[battle.region]} with ${row.strength}: ${count(tile, 'point')}${row.castle ? ' and a castle' : ''}.`);
  const rest = contenders.filter((other) => other !== seat);
  if (!rest.length) return;
  const secondBest = Math.max(...rest.map((other) => battle.strength[other] ?? 0));
  const seconds = rest.filter((other) => (battle.strength[other] ?? 0) === secondBest);
  const share = Math.ceil(Math.ceil(tile / 2) / seconds.length);
  for (const second of seconds) {
    const other = state.players[second];
    if (!other) continue;
    other.vp += share;
    rowOf(state, battle, second).points = share;
    log(state, `${who(second)} came second with ${secondBest}: ${count(share, 'point')}.`);
  }
}

/** Points that are not for a region. The final count tells them apart. */
function earn(player: Player, by: 'gifts' | 'forge', n: number) {
  player.vp += n;
  const { gifts = 0, forge = 0 } = player.earned ?? {};
  player.earned = { gifts, forge, [by]: (by === 'gifts' ? gifts : forge) + n };
}

function markFeats(state: WonderState) {
  const battle = state.battle;
  if (!battle) return;
  for (const seat of battle.participants) {
    const player = state.players[seat];
    if (!player) continue;
    const busted = battle.busted.includes(seat);
    const halted = battle.halted.includes(seat);
    const last = player.active[player.active.length - 1];
    const onForge = FORGE_SPACES.includes(battle.strength[seat] ?? 0);
    for (const quest of player.quests) {
      if (quest.feat) continue;
      let ok = false;
      if (quest.id === 'quiet-cup') ok = battle.region === 'tulgey' && !!last && last.strength === 1 && !busted;
      else if (quest.id === 'brass-halt') ok = battle.region === 'red-keep' && halted && onForge && !busted;
      else if (quest.id === 'flower-count') ok = battle.region === 'meadow' && player.active.length >= 2 && !busted;
      else if (quest.id === 'pool-win') ok = battle.region === 'pool' && battle.winner === seat;
      else if (quest.id === 'witzend-eight') ok = battle.region === 'witzend' && (battle.strength[seat] ?? 0) === 8 && !busted;
      else if (quest.id === 'long-draw') ok = player.active.length >= 4 && !busted;
      else if (quest.id === 'shield-rest') ok = !busted && player.shield === 'ready' && player.active.length >= 3;
      else if (quest.id === 'castle-hold') ok = !busted && battle.castleAtStart[seat] === true;
      if (ok) {
        quest.feat = true;
        const title = questById(quest.id)?.title ?? quest.id;
        rowOf(state, battle, seat).extras.push(`Quest “${title}”: 3 points`);
        log(state, `${who(seat)} did the feat of the quest “${title}”: 3 points.`);
      }
    }
  }
}

function resolveEnds(state: WonderState) {
  const battle = state.battle;
  if (!battle) return;
  for (const seat of battle.participants) {
    const player = state.players[seat];
    if (!player) continue;
    const { extras } = rowOf(state, battle, seat);
    const busted = battle.busted.includes(seat);
    const roses = player.active.filter((chip) => chip.kind === 'ally' && chip.ally === 'rose').length;
    if (roses && !busted) {
      earn(player, 'gifts', roses);
      extras.push(`Roses: ${count(roses, 'point')}`);
      log(state, `${who(seat)} got ${count(roses, 'point')} for roses.`);
    }
    for (const figure of player.wonders.filter((item) => item.region === battle.region)) {
      const wonder = wonderById(figure.id);
      const tell = (gift: string) => {
        extras.push(`${wonder?.name}: ${gift}`);
        log(state, `${wonderText(figure.id).replace('the', 'The')} brought ${who(seat)} ${gift}.`);
      };
      if (wonder?.end === 'win3' && battle.winner === seat) {
        earn(player, 'gifts', 3);
        tell('3 points');
      } else if (wonder?.end === 'nobust1' && !busted) {
        earn(player, 'gifts', 1);
        tell('1 point');
      } else if (wonder?.end === 'supporter' && !busted && player.supporterSupply > 0) {
        player.supporterSupply -= 1;
        player.supporters[battle.region] += 1;
        tell('1 supporter');
      } else if (wonder?.end === 'halt-shard' && battle.halted.includes(seat) && player.shards > 0) {
        player.shards -= 1;
        tell('1 shard less');
      } else if (wonder?.end === 'forge-mark2' && !busted && FORGE_SPACES.includes(battle.strength[seat] ?? 0)) {
        earn(player, 'gifts', 2);
        tell('2 points');
      } else if (wonder?.end === 'win-forge' && battle.winner === seat) {
        player.bag.push(makeForge(state));
        tell('a forge chip');
      }
    }
  }
}

function gainAnyWeak(state: WonderState, seat: number): AllyType | null {
  const ally = ALLY_TYPES.find((type) => (state.supply[`${type}:weak`] ?? 0) > 0);
  if (!ally) return null;
  giveAlly(state, seat, ally, 'weak');
  return ally;
}

function resolveWagers(state: WonderState) {
  const battle = state.battle;
  if (!battle) return;
  const { bets } = reportOf(state, battle);
  for (const seat of state.wagerSeats) {
    const pick = state.wagers[seat];
    const player = state.players[seat];
    if (pick == null || pick < 0 || !player) continue;
    if (battle.winner == null) {
      bets.push({ seat, pick, right: null, text: 'Nobody won, so the bet does not count' });
      log(state, `${who(seat)} bet on ${who(pick)}, but nobody won.`);
    } else if (pick === battle.winner) {
      const ally = gainAnyWeak(state, seat);
      const gift = ally ? `a weak ${ALLY_NAME[ally].toLowerCase()} for the bag` : 'but no weak ally chip is left';
      bets.push({ seat, pick, right: true, text: gift });
      log(state, `${who(seat)} bet on ${who(pick)} and {${seat}:was|were} right: ${gift}.`);
    } else {
      player.shards += 1;
      bets.push({ seat, pick, right: false, text: '1 shard, minus 1 point' });
      log(state, `${who(seat)} bet on ${who(pick)} and {${seat}:was|were} wrong: 1 shard, minus 1 point.`);
    }
  }
}

function beginRegion(state: WonderState) {
  while (state.regionQueue.length) {
    const region = state.regionQueue.shift();
    if (!region || region === state.closed) continue;
    const participants = state.players.map((player) => player.id).filter((id) => unitsInRegion(state.players[id], region) > 0);
    if (!participants.length) continue;
    const battle: Battle = {
      region,
      participants,
      strength: {},
      halted: [],
      busted: [],
      queue: [],
      opening: false,
      done: false,
      pulse: null,
      capTie: false,
      winner: null,
      tied: false,
      castleAtStart: {},
      shieldAtStart: {},
      draws: 0,
      start: {},
    };
    state.battle = battle;
    for (const seat of participants) {
      const player = state.players[seat];
      if (!player) continue;
      player.active = [];
      player.arm = false;
      player.shield = 'ready';
      const parts = startingParts(player, region);
      battle.start![seat] = parts;
      battle.strength[seat] = parts.leader + parts.wonders + parts.castle;
      battle.castleAtStart[seat] = player.castles.includes(region);
      battle.shieldAtStart[seat] = 'ready';
    }
    state.wagers = {};
    state.awardQueue = [];
    state.forgeQueue = [];
    const outsiders = state.players.map((player) => player.id).filter((id) => !participants.includes(id));
    log(state, `The battle for ${REGION_TEXT[region]} began, ${count(tileValue(state, region), 'point')}: ${listNames(participants.map(who))}${participants.length === 1 ? ' alone' : ''}.`);
    if (participants.length >= 2 && outsiders.length) {
      state.phase = 'wager';
      state.wagerSeats = outsiders;
      return;
    }
    state.wagerSeats = [];
    openDraw(state);
    return;
  }
  endWar(state);
}

function warOrder(state: WonderState): RegionId[] {
  const open = REGION_ORDER.filter((region) => region !== state.closed);
  const start = open.indexOf(state.token);
  if (start < 0) return open;
  return [...open.slice(start), ...open.slice(0, start)];
}

/** The printed end of a tea party: the war gets harder for everybody, and most of all for who has the most shards. */
function endTeaParty(state: WonderState) {
  const madder = (player: Player) => player.bag.push(makeMadness(state, 1));
  state.players.forEach(madder);
  log(state, 'The tea party was over: 1 more Madness chip for every bag.');
  const most = Math.max(...state.players.map((player) => player.shards));
  const mostly = most > 0 ? state.players.filter((player) => player.shards === most) : [];
  state.mostShards = mostly.map((player) => player.id);
  for (const player of mostly) {
    madder(player);
    const off = Math.ceil(player.shards / 2);
    player.shards -= off;
    log(state, `${who(player.id)} had the most shards: another Madness chip, but ${count(off, 'shard')} went away.`);
  }
}

function startWar(state: WonderState) {
  endTeaParty(state);
  state.regionQueue = warOrder(state);
  state.battle = null;
  state.pending = null;
  state.placeQueue = [];
  beginRegion(state);
}

function endWar(state: WonderState) {
  for (const player of state.players) {
    player.bag.push(...player.exhausted);
    player.exhausted = [];
    player.bag.push(...player.madnessTrack);
    player.madnessTrack = [];
    player.leaderRegion = null;
    player.ventured = false;
    player.teaCards = 0;
    player.pos = -1;
    player.hatterRefilled = false;
    delete player.hatterFree;
    player.arm = false;
    player.active = [];
    player.poisonPlacedThisTurn = false;
  }
  state.wonderDeck.push(...state.market);
  state.market = [];
  state.wonderDeck = shuffle(state, state.wonderDeck);
  state.market = state.wonderDeck.splice(0, 3);
  state.battle = null;
  state.pending = null;
  if (state.round >= 3) {
    state.phase = 'game-over';
    state.ranking = state.players
      .map((player) => ({
        seat: player.id,
        total: breakdown(state, player.id).total,
        shards: player.shards,
        castles: player.castles.length,
      }))
      .sort(
        (a, b) =>
          b.total - a.total ||
          a.shards - b.shards ||
          b.castles - a.castles ||
          a.seat - b.seat
      )
      .map(({ seat, total }) => ({ seat, total }));
    log(state, 'The last battle was over.');
    return;
  }
  state.round += 1;
  const steps = rollDie(state);
  state.token = moveSteps(state.token, steps, state.closed);
  dealTea(state, state.round as 1 | 2 | 3);
  const lowest = Math.min(...state.players.map(publicScore));
  state.active = state.players.findIndex((player) => publicScore(player) === lowest);
  log(state, `Round ${state.round} began with a tea party. The first battle will be for ${REGION_TEXT[state.token]}.`);
  resumeTea(state);
}

function grantChoice(state: WonderState, seat: number, choice: 'vp' | 'castle') {
  const region = state.battle?.region;
  const player = state.players[seat];
  if (!region || !player) return;
  if (choice === 'castle') {
    if (!canPlaceCastle(state, seat, region)) throw new Error('You cannot place a castle there.');
    player.castles.push(region);
    rowOf(state, state.battle!, seat).castle = true;
    log(state, `${who(seat)} built a castle there.`);
    return;
  }
  const tile = tileValue(state, region);
  player.vp += tile;
  rowOf(state, state.battle!, seat).points = tile;
  log(state, `${who(seat)} took ${count(tile, 'point')}.`);
}

function buildForge(state: WonderState): { seat: number; source: 'track' | 'chip' }[] {
  const battle = state.battle;
  if (!battle) return [];
  const jobs: { seat: number; source: 'track' | 'chip' }[] = [];
  for (const seat of battle.participants) {
    if (battle.busted.includes(seat)) continue;
    if (FORGE_SPACES.includes(battle.strength[seat] ?? 0)) jobs.push({ seat, source: 'track' });
    for (const chip of state.players[seat]?.active ?? []) {
      if (chip.kind === 'forge') jobs.push({ seat, source: 'chip' });
    }
  }
  return jobs;
}

export function forgeChipOptions(state: WonderState): Chip[] {
  const pending = state.pending;
  if (pending?.kind !== 'forge') return [];
  const player = state.players[pending.seat];
  if (!player) return [];
  return player.active.filter((chip) => chipCanBeForged(chip, pending.source));
}

export function forgeTracksOpen(state: WonderState, seat: number): TrackId[] {
  const player = state.players[seat];
  if (!player) return [];
  return TRACKS.filter((track) => player.tracks[track].length < 3);
}

function cleanupBattle(state: WonderState) {
  const battle = state.battle;
  if (battle) {
    for (const seat of battle.participants) {
      const player = state.players[seat];
      if (!player) continue;
      for (const chip of player.active) exhaustOne(state, player, chip);
      player.active = [];
      player.arm = false;
    }
  }
  state.battle = null;
  state.wagerSeats = [];
  state.wagers = {};
  state.pending = null;
  beginRegion(state);
}

function continueBattle(state: WonderState): boolean {
  const battle = state.battle;
  // The next first chip waits for `next`, so that everybody can see them one after the other.
  if (!battle || battle.done || !battle.opening || battle.queue.length) return false;
  battle.opening = false;
  if (endIfReady(state)) return true;
  battle.pulse = battle.participants.find((seat) => alive(battle, seat)) ?? null;
  return false;
}

/** Everybody has to draw a first chip. */
function dealFirstChip(state: WonderState) {
  const item = state.battle?.queue[0];
  if (item && presentChip(state, item)) return;
  state.battle?.queue.shift();
  pump(state);
}

function continueAward(state: WonderState): boolean {
  if (state.awardQueue.length) {
    const item = state.awardQueue[0];
    if (!item) return false;
    if (item.options.length <= 1) {
      grantChoice(state, item.seat, item.options[0] ?? 'vp');
      state.awardQueue.shift();
      return true;
    }
    state.pending = { kind: 'award', seat: item.seat, options: [...item.options] };
    return false;
  }
  const battle = state.battle;
  if (!battle) return false;
  markFeats(state);
  resolveEnds(state);
  resolveWagers(state);
  state.report = { ...reportOf(state, battle), after: state.players.map(publicScore) };
  delete battle.report;
  // The battle stays on the table until everybody has seen what came of it.
  state.phase = 'report';
  return false;
}

function continueForge(state: WonderState): boolean {
  while (state.forgeQueue.length) {
    const job = state.forgeQueue[0];
    if (!job) break;
    const player = state.players[job.seat];
    const chips = player?.active.filter((chip) => chipCanBeForged(chip, job.source)) ?? [];
    const tracks = forgeTracksOpen(state, job.seat);
    const star = player ? !player.starUsed : false;
    if (!chips.length || (!tracks.length && !star)) {
      state.forgeQueue.shift();
      continue;
    }
    state.pending = { kind: 'forge', seat: job.seat, source: job.source };
    return false;
  }
  cleanupBattle(state);
  return true;
}

function pump(state: WonderState) {
  for (let i = 0; i < 200; i += 1) {
    if (state.pending || state.phase === 'game-over') return;
    if (state.phase === 'tea' || state.phase === 'venture' || state.phase === 'wager' || state.phase === 'report') return;
    if (state.phase === 'battle') {
      if (!continueBattle(state)) return;
      continue;
    }
    if (state.phase === 'award') {
      if (!continueAward(state)) return;
      continue;
    }
    if (state.phase === 'forge') {
      if (!continueForge(state)) return;
      continue;
    }
    return;
  }
  throw new Error('Game loop stalled.');
}

function doDraw(state: WonderState) {
  const battle = state.battle;
  if (state.phase !== 'battle' || state.pending || !battle) throw new Error('You cannot draw right now.');
  if (battle.opening || battle.done || battle.pulse == null) throw new Error('You cannot draw right now.');
  const seat = battle.pulse;
  if (!alive(battle, seat)) throw new Error('You are finished in this battle.');
  const chip = pullChip(state, seat);
  if (!chip) {
    doHalt(state);
    return;
  }
  battle.queue = [{ seat, chip }];
  if (presentChip(state, battle.queue[0]!)) return;
  battle.queue.shift();
  afterChip(state);
}

function doHalt(state: WonderState) {
  const battle = state.battle;
  if (state.phase !== 'battle' || state.pending || !battle) throw new Error('You cannot halt right now.');
  if (battle.opening || battle.pulse == null) throw new Error('The first draw is required.');
  const seat = battle.pulse;
  const player = state.players[seat];
  if (!player || battle.busted.includes(seat)) throw new Error('You are finished in this battle.');
  if (!battle.halted.includes(seat)) battle.halted.push(seat);
  const less = player.unlocks.includes('poise') && player.shards > 0;
  if (less) player.shards -= 1;
  log(state, `${who(seat)} stopped at ${battle.strength[seat] ?? 0}${player.bag.length ? '' : ' with an empty bag'}.${less ? ' Steady hand: 1 shard went away.' : ''}`);
  if (!endIfReady(state)) advancePulse(state);
  pump(state);
}

function answerShield(state: WonderState, use: boolean) {
  const pending = state.pending;
  const battle = state.battle;
  if (pending?.kind !== 'shield' || !battle) throw new Error('No shield choice.');
  const player = state.players[pending.seat];
  if (!player) return;
  if (use) {
    player.shield = 'used';
    player.bag.push(pending.chip);
    log(state, `${who(pending.seat)} drew a ${pending.chip.kind === 'poison' ? 'Poison' : 'Madness'} chip and sent it back with the shield.`);
  } else {
    commitChip(state, pending.seat, pending.chip, { double: false, returned: false, armed: false });
  }
  battle.queue.shift();
  state.pending = null;
  afterChip(state);
}

function answerSoldier(state: WonderState, mode: 'double' | 'return') {
  const pending = state.pending;
  const battle = state.battle;
  if (pending?.kind !== 'soldier' || !battle) throw new Error('No soldier choice.');
  if (mode === 'return' && !state.players[pending.seat]?.exhausted.length) {
    throw new Error('No used chip to put back.');
  }
  commitChip(state, pending.seat, pending.chip, {
    double: mode === 'double',
    returned: mode === 'return',
    armed: pending.armed,
  });
  battle.queue.shift();
  state.pending = null;
  afterChip(state);
}

function doForge(state: WonderState, chipId: string, track: TrackId | 'star') {
  const pending = state.pending;
  if (pending?.kind !== 'forge') throw new Error('No forge is open.');
  const player = state.players[pending.seat];
  if (!player) return;
  const index = player.active.findIndex((chip) => chip.id === chipId);
  const chip = index >= 0 ? player.active[index] : undefined;
  if (!chip || !chipCanBeForged(chip, pending.source)) throw new Error('That chip cannot be forged now.');
  let gain = '4 points';
  delete chip.counted;
  if (track === 'star') {
    if (player.starUsed) throw new Error('The star is already used.');
    player.starUsed = true;
    player.starred = chip;
    earn(player, 'forge', 4);
  } else {
    if (player.tracks[track].length >= 3) throw new Error('That track is full.');
    player.tracks[track].push(chip);
    if (track === 'leader') {
      gain = player.leaderStrength >= 6 ? '1 shard less' : 'leader +1 strength';
      if (player.leaderStrength >= 6) {
        if (player.shards > 0) player.shards -= 1;
      } else player.leaderStrength += 1;
    } else if (track === 'supporters') {
      gain = '2 more supporters';
      player.supporterSupply = Math.min(14, player.supporterSupply + 2);
    } else {
      player.castleValue = Math.min(6, player.castleValue + 1);
      gain = `castles count ${player.castleValue} now`;
    }
    if (player.tracks[track].length === 3) {
      player.bag.push(makeArtifact(state));
      gain += ' and a relic for the bag';
    }
  }
  player.active.splice(index, 1);
  const more = (chip.kind === 'ally' && chip.ally === 'rose' ? 2 : 0) + (player.unlocks.includes('vault') ? 1 : 0);
  if (more) earn(player, 'forge', more);
  log(state, `${who(pending.seat)} forged ${chipText(chip)}: ${gain}${more ? `, and ${count(more, 'point')} more` : ''}.`);
  state.forgeQueue.shift();
  state.pending = null;
  pump(state);
}

/** Who plays a seat: a person, or the computer. Possible at any time, also in the middle of a question. */
function changeSeat(state: WonderState, action: Extract<Action, { type: 'stand-in' | 'take-over' }>) {
  const player = state.players[action.seat];
  if (!player || state.phase === 'game-over') throw new Error('Nobody can change seats now.');
  if (action.type === 'take-over') {
    if (!player.ai) throw new Error('Somebody plays there already.');
    const before = player.name;
    const others = state.players.filter((other) => other !== player).map((other) => other.name);
    player.name = distinctNames([...others, action.name.trim() || before]).pop()!;
    player.ai = false;
    delete player.standIn;
    log(state, `${who(player.id)} {${player.id}:plays|play} for ${before} now.`);
    return;
  }
  if (action.on ? player.ai : !player.standIn) return;
  player.ai = action.on;
  if (action.on) player.standIn = true;
  else delete player.standIn;
  log(state, action.on ? `The computer plays for ${who(player.id)} now.` : `${who(player.id)} {${player.id}:is|are} back.`);
}

function dispatch(state: WonderState, action: Action) {
  switch (action.type) {
    case 'take':
      takePlate(state, action.plate, action);
      return;
    case 'head':
      goToHead(state);
      return;
    case 'hatter':
      fillAsHatter(state);
      return;
    case 'supporters':
      placeSupporters(state, action.region, action.count);
      return;
    case 'figure':
      placeFigure(state, action.region);
      return;
    case 'castle':
      placeCastle(state, action.region);
      return;
    case 'unlock': {
      const pending = state.pending;
      if (pending?.kind !== 'unlock') throw new Error('No unlock is open.');
      const player = state.players[pending.seat];
      if (!player || player.discs <= 0 || player.unlocks.includes(action.id) || !UNLOCKS.some((u) => u.id === action.id)) {
        throw new Error('That unlock is not available.');
      }
      player.unlocks.push(action.id);
      player.discs -= 1;
      const skill = UNLOCKS.find((u) => u.id === action.id);
      log(state, `${who(pending.seat)} learned “${skill?.name}”: ${skill?.detail}.`);
      finishPending(state);
      return;
    }
    case 'wonder': {
      const pending = state.pending;
      if (pending?.kind !== 'wonder') throw new Error('No wonder is open.');
      const card = state.market.find((item) => item.id === action.id);
      if (!card) throw new Error('That wonder is gone.');
      state.market = state.market.filter((item) => item.id !== action.id);
      const replacement = state.wonderDeck.shift();
      if (replacement) state.market.push(replacement);
      const player = state.players[pending.seat];
      state.pending = null;
      if (card.kind === 'figure') state.placeQueue.unshift({ kind: 'figure', seat: pending.seat, wonderId: card.id });
      else if (player) {
        player.bag.push(makeWonderChip(state, card.id, card.name, card.strength), makeWonderChip(state, card.id, card.name, card.strength));
        log(state, `${who(pending.seat)} put two ${card.name} chips into the bag.`);
      }
      openPlace(state);
      pump(state);
      return;
    }
    case 'quest': {
      const pending = state.pending;
      if (pending?.kind !== 'quest' || !pending.options.includes(action.id)) throw new Error('That quest is not available.');
      state.players[pending.seat]?.quests.push({ id: action.id, feat: false });
      log(state, `${who(pending.seat)} kept one of two secret quests.`);
      finishPending(state);
      return;
    }
    case 'ally': {
      const pending = state.pending;
      if (pending?.kind !== 'ally' || !pending.options.includes(action.ally)) throw new Error('That ally is not available.');
      const key = `${action.ally}:${pending.tier}`;
      if ((state.supply[key] ?? 0) <= 0) throw new Error('That ally is gone.');
      state.supply[key] = (state.supply[key] ?? 0) - 1;
      state.players[pending.seat]?.bag.push(makeAlly(state, action.ally, pending.tier));
      log(state, `${who(pending.seat)} took a ${pending.tier} ${ALLY_NAME[action.ally].toLowerCase()} instead.`);
      state.pending = null;
      openPlace(state);
      pump(state);
      return;
    }
    case 'cheshire': {
      const pending = state.pending;
      if (pending?.kind !== 'cheshire') throw new Error('No shard gift is open.');
      const player = state.players[pending.seat];
      if (!player) return;
      if (action.target != null) {
        if (action.target === pending.seat || !state.players[action.target] || player.shards < 1) {
          throw new Error('Choose someone else.');
        }
        player.shards -= 1;
        state.players[action.target]!.shards += 1;
        log(state, `${who(pending.seat)} handed 1 shard to ${who(action.target)}, which costs 1 point.`);
      } else {
        log(state, `${who(pending.seat)} kept all the shards.`);
      }
      finishPending(state);
      return;
    }
    case 'poison': {
      const pending = state.pending;
      if (pending?.kind !== 'poison') throw new Error('No poison to place.');
      const plate = state.plates[action.plate];
      const player = state.players[pending.seat];
      if (!plate?.card || !player || player.poisonSupply <= 0) throw new Error('Choose a cup with a card.');
      plate.poison = true;
      player.poisonSupply -= 1;
      player.poisonPlacedThisTurn = true;
      log(state, `${who(pending.seat)} poisoned the cup ${plate.card.label}.`);
      finishPending(state);
      return;
    }
    case 'leader':
      placeLeader(state, action.region);
      return;
    case 'wager': {
      if (state.phase !== 'wager' || !state.battle) throw new Error('Nobody can bet right now.');
      const seat = state.wagerSeats.find((id) => state.wagers[id] == null);
      if (seat == null) throw new Error('All bets are in.');
      if (action.pick !== null && !state.battle.participants.includes(action.pick)) throw new Error('Bet on somebody who fights here.');
      state.wagers[seat] = action.pick ?? -1;
      log(state, action.pick === null ? `${who(seat)} did not bet.` : `${who(seat)} made a bet.`);
      if (state.wagerSeats.every((id) => state.wagers[id] != null)) {
        openDraw(state);
        pump(state);
      }
      return;
    }
    case 'draw':
      doDraw(state);
      return;
    case 'halt':
      doHalt(state);
      return;
    case 'shield':
      answerShield(state, action.use);
      return;
    case 'soldier':
      answerSoldier(state, action.mode);
      return;
    case 'forge':
      doForge(state, action.chipId, action.track);
      return;
    case 'forge-skip': {
      if (state.pending?.kind !== 'forge') throw new Error('No forge is open.');
      log(state, `${who(state.pending.seat)} forged nothing.`);
      state.forgeQueue.shift();
      state.pending = null;
      pump(state);
      return;
    }
    case 'award': {
      const pending = state.pending;
      if (pending?.kind !== 'award' || !pending.options.includes(action.choice)) throw new Error('That award is not open.');
      grantChoice(state, pending.seat, action.choice);
      state.awardQueue.shift();
      state.pending = null;
      pump(state);
      return;
    }
    case 'next':
      if (!goesOnAlone(state)) throw new Error('Somebody has to choose first.');
      if (state.phase === 'battle') dealFirstChip(state);
      else {
        state.phase = 'forge';
        state.forgeQueue = buildForge(state);
        pump(state);
      }
      return;
    case 'stand-in':
    case 'take-over':
      changeSeat(state, action);
      return;
    default: {
      const neverAction: never = action;
      throw new Error(`Unknown action ${JSON.stringify(neverAction)}`);
    }
  }
}

export function apply(state: WonderState, action: Action): WonderState {
  const next = structuredClone(state);
  dispatch(next, action);
  return next;
}

function rewardScore(rewards: Reward[], player?: Player): number {
  let score = 0;
  for (const reward of rewards) {
    if (reward.kind === 'supporters') score += Math.min(reward.n, player?.supporterSupply ?? reward.n) * 2;
    else if (reward.kind === 'castle') score += 5;
    else if (reward.kind === 'ally') score += reward.tier === 'strong' ? 4 : 2;
    else if (reward.kind === 'quest' || reward.kind === 'quest-pick') score += 3;
    else if (reward.kind === 'unlock' || reward.kind === 'wonder') score += 3;
    else if (reward.kind === 'leader' || reward.kind === 'forge' || reward.kind === 'madness-out') score += 2;
    else if (reward.kind === 'shards') score -= 1;
  }
  return score;
}

function bestRegion(state: WonderState, seat: number, castleBias: boolean): RegionId {
  const player = state.players[seat];
  const open = REGION_ORDER.filter((region) => region !== state.closed);
  let best = open[0] ?? 'pool';
  let bestScore = -999;
  for (let idx = 0; idx < open.length; idx += 1) {
    const region = open[idx]!;
    if (!player) break;
    const myUnits = unitsInRegion(player, region);
    const rivalUnits = state.players.reduce(
      (sum, other) => (other.id === seat ? sum : sum + unitsInRegion(other, region)),
      0
    );
    let score = state.tiles[region]?.[state.round - 1] ?? 0;
    // Encourage building a solid beachhead (up to 3 supporters) without piling 100% into one region
    score += Math.min(player.supporters[region], 3) * 1.6;
    if (player.supporters[region] >= 4 && !castleBias) score -= (player.supporters[region] - 3) * 1.8;
    // Reward contesting open / lightly-defended regions so AIs fight across all Wonderland regions
    if (myUnits === 0 && rivalUnits <= 2 && !castleBias) score += 2.2;
    if (rivalUnits >= 5 && myUnits < rivalUnits && !castleBias) score -= (rivalUnits - 4) * 0.6;
    if (player.leaderRegion === region) score += 1.5;
    if (player.wonders.some((figure) => figure.region === region)) score += 1.8;
    if (castleBias && !player.castles.includes(region) && myUnits > 0) score += 5;
    if (castleBias && player.castles.includes(region)) score -= 3;
    // Small deterministic per-seat tie-breaker so multiple AIs spread naturally across equal regions
    score += (((seat * 5 + idx * 3 + state.round) % 5) - 2) * 0.25;
    if (score > bestScore) {
      bestScore = score;
      best = region;
    }
  }
  return best;
}

/** A computer player draws on, unless its lead is good enough, or the next Madness chip too dangerous. */
function drawsOn(battle: Battle, player: Player): boolean {
  if (!player.bag.length) return false;
  const strength = battle.strength[player.id] ?? 0;
  const rivals = battle.participants.filter((seat) => seat !== player.id && !battle.busted.includes(seat)).map((seat) => battle.strength[seat] ?? 0);
  const best = Math.max(0, ...rivals);
  const risk = player.bag.filter((chip) => chip.kind === 'madness' || chip.kind === 'poison').length / player.bag.length;
  const deadly = player.shield !== 'ready' && player.madnessTrack.length + 1 >= unitsInRegion(player, battle.region);
  if (strength > best) return !FORGE_SPACES.includes(strength) && strength < 14 && risk < (deadly ? 0.25 : 0.5);
  if (deadly) {
    const second = rivals.filter((other) => other > strength).length < 2;
    if ((second && risk >= 0.3) || (best - strength >= 9 && risk >= 0.25)) return false;
  }
  return risk < 0.65 || strength < 8;
}

function chooseAi(state: WonderState): Action {
  const pending = state.pending;
  if (pending?.kind === 'poison') {
    let best = 0;
    let bestScore = -999;
    state.plates.forEach((plate, index) => {
      if (!plate.card) return;
      const score = rewardScore(plate.card.fixed);
      if (score > bestScore) {
        bestScore = score;
        best = index;
      }
    });
    return { type: 'poison', plate: best };
  }
  if (pending?.kind === 'supporters') {
    const region = bestRegion(state, pending.seat, false);
    let count = pending.left;
    if (pending.split && count > 1) {
      // The Red Queen spreads them when the next one is better off somewhere else.
      const players = state.players.map((player) => (player.id === pending.seat ? { ...player, supporters: { ...player.supporters, [region]: player.supporters[region] + 1 } } : player));
      if (bestRegion({ ...state, players }, pending.seat, false) !== region) count = 1;
    }
    return { type: 'supporters', region, count };
  }
  if (pending?.kind === 'figure') return { type: 'figure', region: bestRegion(state, pending.seat, false) };
  if (pending?.kind === 'castle') {
    const open = REGION_ORDER.filter((region) => canPlaceCastle(state, pending.seat, region));
    const ranked = [...open].sort((a, b) => {
      const player = state.players[pending.seat];
      const score = (region: RegionId) =>
        (state.tiles[region]?.[state.round - 1] ?? 0) + (player ? unitsInRegion(player, region) * 3 : 0);
      return score(b) - score(a);
    });
    return { type: 'castle', region: ranked[0] ?? 'pool' };
  }
  if (pending?.kind === 'unlock') {
    const order = ['edge', 'vault', 'banner', 'poise'];
    const player = state.players[pending.seat];
    const id = order.find((unlock) => !player?.unlocks.includes(unlock)) ?? 'edge';
    return { type: 'unlock', id };
  }
  if (pending?.kind === 'wonder') {
    const card = [...state.market].sort((a, b) => b.strength - a.strength)[0];
    return { type: 'wonder', id: card?.id ?? state.market[0]?.id ?? 'walrus' };
  }
  if (pending?.kind === 'quest') return { type: 'quest', id: pending.options[0] ?? 'quiet-cup' };
  if (pending?.kind === 'ally') return { type: 'ally', ally: pending.options[0] ?? 'soldier' };
  if (pending?.kind === 'cheshire') {
    const rivals = state.players.filter((player) => player.id !== pending.seat);
    const target = [...rivals].sort((a, b) => publicScore(b) - publicScore(a))[0];
    return { type: 'cheshire', target: target?.id ?? null };
  }
  if (pending?.kind === 'shield') {
    const player = state.players[pending.seat];
    const units = player && state.battle ? unitsInRegion(player, state.battle.region) : 0;
    const loss = player ? hazardCost(player, pending.chip) : 1;
    return { type: 'shield', use: loss >= units || loss >= 3 };
  }
  if (pending?.kind === 'soldier') return { type: 'soldier', mode: 'double' };
  if (pending?.kind === 'award') {
    if (pending.options.includes('castle') && state.round < 3) return { type: 'award', choice: 'castle' };
    return { type: 'award', choice: pending.options[0] ?? 'vp' };
  }
  if (pending?.kind === 'forge') {
    const player = state.players[pending.seat];
    const chips = forgeChipOptions(state);
    const tracks = player ? forgeTracksOpen(state, pending.seat) : [];
    if (!player || !chips.length) return { type: 'forge-skip' };
    const star = !player.starUsed;
    let track: TrackId | 'star' | undefined;
    if (state.round === 3 && star) track = 'star';
    else if (player.leaderStrength < 4 && tracks.includes('leader')) track = 'leader';
    else if (player.castleValue < 5 && player.castles.length && tracks.includes('castle')) track = 'castle';
    else track = star ? 'star' : tracks.includes('supporters') ? 'supporters' : tracks[0];
    // The chip leaves the bag for good, so it is a weak one. A rose brings points.
    const loss = (chip: Chip) => chip.strength - (chip.ally === 'rose' ? 2 : 0) + (chip.kind === 'forge' ? 1 : 0);
    const chip = [...chips].sort((a, b) => loss(a) - loss(b))[0];
    if (!track || !chip) return { type: 'forge-skip' };
    return { type: 'forge', chipId: chip.id, track };
  }
  if (state.phase === 'venture') return { type: 'leader', region: bestRegion(state, state.active, true) };
  if (state.phase === 'wager' && state.battle) {
    const pick = [...state.battle.participants].sort(
      (a, b) => (state.battle?.strength[b] ?? 0) - (state.battle?.strength[a] ?? 0)
    )[0];
    return { type: 'wager', pick: pick ?? 0 };
  }
  const fighter = state.battle?.pulse != null ? state.players[state.battle.pulse] : undefined;
  if (state.phase === 'battle' && fighter) return { type: drawsOn(state.battle!, fighter) ? 'draw' : 'halt' };
  return chooseCup(state);
}

/** Going to the Head of the table costs about two shards. */
const HEAD_COST = 2.5;
/** What a cup that nobody has seen yet is worth on average. */
const NEW_CUP = 5;

function chooseCup(state: WonderState): Action {
  const player = state.players[state.active];
  if (!player) throw new Error('No active player.');
  const best = (reach: (plate: number) => boolean) => {
    let found: { score: number; action: Action } | null = null;
    state.plates.forEach(({ card, poison }, plate) => {
      if (!card || !reach(plate)) return;
      for (const half of card.choice ? ([0, 1] as const) : [undefined]) {
        for (const corrupt of card.corrupt ? [true, false] : [undefined]) {
          const score = rewardScore(rewardsOf(card, { half, corrupt }), player) - (poison ? 6 : 0);
          if (!found || score > found.score) found = { score, action: { type: 'take', plate, half, corrupt } };
        }
      }
    });
    return found as { score: number; action: Action } | null;
  };
  const ahead = best((plate) => !pastHead(state, player, plate));
  const empty = state.plates.filter((plate) => !plate.card).length;
  if (player.faction === 'hatter' && !player.hatterRefilled && empty >= 3) return { type: 'hatter' };
  if (canVisitHead(state)) {
    const there = Math.max(best(() => true)?.score ?? 0, empty && state.tray.length ? NEW_CUP : 0) - HEAD_COST;
    if (!ahead || there > ahead.score) return { type: 'head' };
  }
  return ahead?.action ?? { type: 'leader', region: bestRegion(state, player.id, true) };
}

/** Simple steps that are possible now, if the first idea of a computer player was refused. */
function simpleSteps(state: WonderState): Action[] {
  const pending = state.pending;
  const open = REGION_ORDER.filter((region) => region !== state.closed);
  const cups = state.plates.flatMap((plate, i) => (plate.card ? [i] : []));
  switch (pending?.kind) {
    case 'poison':
      return cups.map((plate) => ({ type: 'poison', plate }));
    case 'supporters':
      return open.map((region) => ({ type: 'supporters', region, count: pending.left }));
    case 'figure':
      return open.map((region) => ({ type: 'figure', region }));
    case 'castle':
      return open.map((region) => ({ type: 'castle', region }));
    case 'unlock':
      return UNLOCKS.map(({ id }) => ({ type: 'unlock', id }));
    case 'wonder':
      return state.market.map(({ id }) => ({ type: 'wonder', id }));
    case 'quest':
      return pending.options.map((id) => ({ type: 'quest', id }));
    case 'ally':
      return pending.options.map((ally) => ({ type: 'ally', ally }));
    case 'cheshire':
      return [{ type: 'cheshire', target: null }];
    case 'shield':
      return [{ type: 'shield', use: false }];
    case 'soldier':
      return [{ type: 'soldier', mode: 'double' }];
    case 'award':
      return pending.options.map((choice) => ({ type: 'award', choice }));
    case 'forge':
      return [{ type: 'forge-skip' }];
    default:
      if (state.phase === 'venture') return open.map((region) => ({ type: 'leader', region }));
      if (state.phase === 'wager') return [{ type: 'wager', pick: null }];
      if (state.phase === 'battle') return [{ type: 'halt' }];
      return [...cups.map((plate): Action => ({ type: 'take', plate, half: 0, corrupt: false })), { type: 'head' }];
  }
}

/**
 * What the table does without a person: the next first chip, the end of a report, or one step of a computer
 * player. The state comes back as it is when a person has to choose.
 */
export function computerStep(state: WonderState): WonderState {
  if (goesOnAlone(state)) return apply(state, { type: 'next' });
  const seat = actorSeat(state);
  if (seat == null || !state.players[seat]?.ai) return state;
  try {
    return apply(state, chooseAi(state));
  } catch {
    for (const action of simpleSteps(state)) {
      try {
        return apply(state, action);
      } catch {
        // The next one.
      }
    }
    return state;
  }
}

export function debugBattle(state: WonderState, region: RegionId): WonderState {
  const next = structuredClone(state);
  next.pending = null;
  next.placeQueue = [];
  next.afterPlace = null;
  next.awardQueue = [];
  next.forgeQueue = [];
  next.regionQueue = [region];
  next.battle = null;
  beginRegion(next);
  pump(next);
  return next;
}

export function supporterCard(id: string, n: number): TeaCard {
  return { id, label: 'A pouring', fixed: [{ kind: 'supporters', n }] };
}
