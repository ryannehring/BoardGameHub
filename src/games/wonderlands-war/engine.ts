/**
 * Local Wonderland's War table.
 * Ally set A. Forge uses a short three-track board.
 * Quest lines and the four unlocks are written for this table.
 * Each tea deals 16 cups plus a tray, which is shorter than the printed party.
 */
import { generateCryptoSeed, resolveGameSeed } from '../../hub/random';
import {
  ALLY_NAME,
  ALLY_STRENGTH,
  ALLY_TYPES,
  buildRoundDeck,
  DIE_FACES,
  emptySupporters,
  FORGE_SPACES,
  PLATE_COUNT,
  QUESTS,
  questById,
  REGION_ORDER,
  TILES,
  UNLOCKS,
  WONDERS,
  wonderById,
} from './data';
import type {
  Action,
  AllyType,
  Battle,
  Chip,
  CreateOptions,
  FactionId,
  Pending,
  Player,
  RegionId,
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

function mulberry(seed: number): { next: () => number; seed: () => number } {
  let a = seed >>> 0;
  return {
    next() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    seed: () => a >>> 0,
  };
}

function roll(state: WonderState): number {
  const rng = mulberry(state.rngSeed || 1);
  const n = rng.next();
  state.rngSeed = rng.seed();
  return n;
}

function shuffle<T>(state: WonderState, items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(roll(state) * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function log(state: WonderState, message: string) {
  state.log.unshift(message);
  if (state.log.length > 40) state.log.length = 40;
}

function nid(state: WonderState): string {
  state.nextId += 1;
  return `c${state.nextId}`;
}

function rollDie(state: WonderState): number {
  if (state.dieQueue.length) return state.dieQueue.shift() ?? 1;
  return DIE_FACES[Math.floor(roll(state) * DIE_FACES.length)] ?? 1;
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

function objectiveMet(player: Player, questId: string): boolean {
  const chips = allChips(player);
  const allies = chips.filter((c) => c.kind === 'ally');
  switch (questId) {
    case 'quiet-cup':
      return allies.length >= 4;
    case 'brass-halt':
      return chips.filter((c) => c.kind === 'forge').length >= 2;
    case 'flower-count':
      return allies.filter((c) => c.ally === 'rose').length >= 3;
    case 'pool-win':
      return player.castles.length >= 3;
    case 'witzend-eight':
      return player.leaderStrength >= 5;
    case 'long-draw':
      return allies.filter((c) => c.ally === 'creature' || c.ally === 'rook').length >= 6;
    case 'shield-rest':
      return player.shards <= 1;
    case 'castle-hold':
      return player.castleValue >= 5;
    default:
      return false;
  }
}

export function breakdown(state: WonderState, seat: number): Breakdown {
  const player = state.players[seat];
  let quests = 0;
  if (player) {
    for (const quest of player.quests) {
      const obj = objectiveMet(player, quest.id);
      if (quest.feat && obj) quests += 9;
      else if (quest.feat || obj) quests += 3;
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

export function promptLine(state: WonderState): string {
  const pending = state.pending;
  if (state.phase === 'game-over') return 'The table is scored.';
  if (pending?.kind === 'poison') return 'Poison a cup.';
  if (pending?.kind === 'supporters') {
    return pending.split ? `Place supporters, ${pending.left} left. Split if you want.` : `Place ${pending.left} supporters in one region.`;
  }
  if (pending?.kind === 'figure') return 'Place this wonder in a region.';
  if (pending?.kind === 'castle') return 'Place a castle in a region you do not hold.';
  if (pending?.kind === 'unlock') return 'Choose a table unlock.';
  if (pending?.kind === 'wonder') return 'Take one face-up wonder.';
  if (pending?.kind === 'quest') return 'Keep one quest.';
  if (pending?.kind === 'ally') return 'That strength is gone. Take another of the same strength.';
  if (pending?.kind === 'cheshire') return 'The die showed 2 or 3. Hand 1 shard away, or keep them.';
  if (pending?.kind === 'shield') return 'Spend your shield to send this chip back to the bag?';
  if (pending?.kind === 'soldier') return 'Double the card soldier, or return an exhausted chip.';
  if (pending?.kind === 'award') return 'Take the points, or take the castle.';
  if (pending?.kind === 'forge') return 'Forge a chip, or skip.';
  if (state.phase === 'venture') return 'Place your leader in a region.';
  if (state.phase === 'wager') return 'Name who you think will win this battle.';
  if (state.phase === 'battle') return 'Draw a chip, or halt.';
  if (state.phase === 'tea') return 'Take a cup in your direction. Passing the head rolls shards.';
  return '';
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

function refill(state: WonderState) {
  for (const plate of state.plates) {
    if (!plate.card && state.tray.length) plate.card = state.tray.shift() ?? null;
  }
}

function startingStrength(state: WonderState, seat: number, region: RegionId): number {
  const player = state.players[seat];
  if (!player) return 0;
  let strength = 0;
  if (player.leaderRegion === region) strength += player.leaderStrength;
  for (const figure of player.wonders) {
    if (figure.region !== region) continue;
    strength += wonderById(figure.id)?.strength ?? 0;
  }
  if (unitsInRegion(player, region) > 0 && player.castles.includes(region)) strength += 2;
  return strength;
}

export function createGame(options: CreateOptions): WonderState {
  const specs = options.players;
  if (specs.length < 2 || specs.length > 5) throw new Error('Wonderland’s War seats 2 to 5.');
  const factions = new Set(specs.map((p) => p.faction));
  if (factions.size !== specs.length) throw new Error('Each player needs a different faction.');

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
    seed: options.seed !== undefined ? resolveGameSeed(options.seed) : generateCryptoSeed(),
    rngSeed: options.seed !== undefined ? resolveGameSeed(options.seed) : generateCryptoSeed(),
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
  state.questDeck = shuffle(state, QUESTS.map((q) => q.id));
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
  log(state, `The battle token starts in ${regionName(state.token)}.`);
  if (state.closed) log(state, 'The Meadow stays quiet with fewer than five at the table.');
  resumeTea(state);
  return state;
}

function regionName(region: RegionId): string {
  return (
    {
      'red-keep': 'the Red Keep',
      tulgey: 'Tulgey Wood',
      meadow: 'the Meadow of Living Flowers',
      pool: 'the Pool of Tears',
      witzend: 'Witzend',
    } as const
  )[region];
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
  log(state, `No ${tier} ally chips are left.`);
}

function applyReward(state: WonderState, seat: number, reward: Reward, banner: { used: boolean }) {
  const player = state.players[seat];
  if (!player) return;
  switch (reward.kind) {
    case 'shards': {
      const n = rollDie(state);
      player.shards += n;
      log(state, `${player.name} rolls ${n} shard${n === 1 ? '' : 's'}.`);
      if (player.faction === 'cheshire' && (n === 2 || n === 3) && state.players.length > 1) {
        state.placeQueue.push({ kind: 'cheshire', seat });
      }
      break;
    }
    case 'leader':
      if (player.leaderStrength >= 6) {
        if (player.shards > 0) player.shards -= 1;
        log(state, `${player.name}'s leader is already 6. A shard is discarded.`);
      } else {
        player.leaderStrength += 1;
        log(state, `${player.name}'s leader is now strength ${player.leaderStrength}.`);
      }
      break;
    case 'madness-out': {
      const index = player.bag.findIndex((chip) => chip.kind === 'madness' && chip.madness !== 2);
      if (index >= 0) {
        player.bag.splice(index, 1);
        log(state, `${player.name} removes a madness chip from the bag.`);
      }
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
        log(state, `${player.name} takes the quest “${questById(id)?.title ?? id}”.`);
      }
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
      log(state, `${player.name} gains a forge chip.`);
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

function openPlace(state: WonderState) {
  if (state.pending) return;
  if (state.placeQueue.length) {
    state.pending = state.placeQueue.shift() ?? null;
    return;
  }
  if (state.afterPlace === 'end-turn') {
    state.afterPlace = null;
    endTeaTurn(state);
  }
}

function finishPending(state: WonderState) {
  state.pending = null;
  openPlace(state);
  pump(state);
}

function takeCard(
  state: WonderState,
  index: number,
  opts: { half?: 0 | 1; corrupt?: boolean }
) {
  const plate = state.plates[index];
  const card = plate?.card;
  if (!card) throw new Error('That cup is empty.');
  if (card.choice && opts.half == null) throw new Error('Choose a half of the card.');
  if (card.corrupt && opts.corrupt == null) throw new Error('Choose whether to take the shards.');
  const player = state.players[state.active];
  if (!player) throw new Error('No active player.');
  plate.card = null;
  if (plate.poison) {
    plate.poison = false;
    if (player.faction === 'jabberwock') {
      player.poisonSupply += 1;
      log(state, `${player.name} takes the poisoned cup and returns the chip.`);
    } else {
      player.bag.push(makePoison(state));
      log(state, `${player.name} takes the poisoned cup. Poison goes in the bag.`);
    }
  }
  player.teaCards += 1;
  const rewards = [...card.fixed];
  if (card.choice && opts.half != null) rewards.push(...card.choice[opts.half]);
  if (card.corrupt && opts.corrupt) rewards.push({ kind: 'shards' }, ...card.corrupt);
  log(state, `${player.name} takes ${card.label}.`);
  state.afterPlace = 'end-turn';
  const banner = { used: false };
  for (const reward of rewards) applyReward(state, player.id, reward, banner);
  openPlace(state);
  pump(state);
}

function takePlate(state: WonderState, index: number, opts: { half?: 0 | 1; corrupt?: boolean }) {
  if (state.phase !== 'tea' || state.pending) throw new Error('You cannot take a cup right now.');
  const player = state.players[state.active];
  const plate = state.plates[index];
  if (!player || !plate?.card) throw new Error('That cup is empty.');
  if (crossesHead(player.pos, index, moveDir(player.faction), state.plates.length)) {
    log(state, `${player.name} passes the head of the table.`);
    refill(state);
    const n = rollDie(state);
    player.shards += n;
    log(state, `${player.name} rolls ${n} shard${n === 1 ? '' : 's'}.`);
    if (player.faction === 'cheshire' && (n === 2 || n === 3) && state.players.length > 1) {
      state.placeQueue.push({ kind: 'cheshire', seat: player.id });
    }
  }
  if (!state.plates[index]?.card) throw new Error('That cup is empty.');
  player.pos = index;
  takeCard(state, index, opts);
}

function placeSupporters(state: WonderState, region: RegionId, count: number) {
  const pending = state.pending;
  if (pending?.kind !== 'supporters') throw new Error('No supporters to place.');
  if (state.closed === region) throw new Error('That region is closed.');
  const player = state.players[pending.seat];
  if (!player) throw new Error('Missing player.');
  if (!pending.split && count !== pending.left) throw new Error('Place all of those supporters in one region.');
  if (count < 1 || count > pending.left || count > player.supporterSupply) {
    throw new Error('That supporter count is not available.');
  }
  player.supporterSupply -= count;
  player.supporters[region] += count;
  pending.left -= count;
  log(state, `${player.name} places ${count} in ${regionName(region)}.`);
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
  log(state, `${player.name} places ${wonderById(pending.wonderId)?.name ?? 'a wonder'} in ${regionName(region)}.`);
  finishPending(state);
}

function placeCastle(state: WonderState, region: RegionId) {
  const pending = state.pending;
  if (pending?.kind !== 'castle') throw new Error('No castle to place.');
  if (!canPlaceCastle(state, pending.seat, region)) throw new Error('You cannot place a castle there.');
  const player = state.players[pending.seat];
  if (!player) return;
  player.castles.push(region);
  log(state, `${player.name} places a castle in ${regionName(region)}.`);
  finishPending(state);
}

function placeLeader(state: WonderState, region: RegionId) {
  if (state.phase !== 'venture' || state.pending) throw new Error('You cannot place a leader right now.');
  if (state.closed === region) throw new Error('That region is closed.');
  const player = state.players[state.active];
  if (!player) throw new Error('No active player.');
  player.leaderRegion = region;
  player.ventured = true;
  log(state, `${player.name} sends their leader to ${regionName(region)}.`);
  endTeaTurn(state);
  pump(state);
}

function exhaustOne(state: WonderState, player: Player, chip: Chip) {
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
  log(state, `${player.name} busts.`);
}

function refreshMadness(state: WonderState, seat: number) {
  const player = state.players[seat];
  if (!player) return;
  player.bag.push(...player.exhausted, ...player.madnessTrack);
  player.exhausted = [];
  player.madnessTrack = [];
  log(state, `${player.name} sweeps exhausted chips and madness back into the bag.`);
}

function resolveHazard(state: WonderState, seat: number, chip: Chip) {
  const battle = state.battle;
  const player = state.players[seat];
  if (!battle || !player) return;
  battle.draws += 1;
  if (chip.kind === 'poison') {
    loseUnits(state, seat, battle.region, 1);
    const owner = state.players.find((p) => p.faction === 'jabberwock');
    if (owner) owner.poisonSupply += 1;
    log(state, `${player.name} draws poison and loses a unit.`);
  } else {
    player.madnessTrack.push(chip);
    const space = player.madnessTrack.length;
    const loss = space + (chip.madness === 2 ? 1 : 0);
    loseUnits(state, seat, battle.region, loss);
    log(state, `${player.name} draws ${chip.name} and loses ${loss} unit${loss === 1 ? '' : 's'}.`);
  }
  const gone = unitsInRegion(player, battle.region) === 0;
  const filled = player.madnessTrack.length >= 4;
  if (gone) bustPlayer(state, seat);
  if (filled) refreshMadness(state, seat);
}

function printedStrength(player: Player, chip: Chip): number {
  let strength = chip.strength;
  if (chip.kind === 'faction' && player.unlocks.includes('edge')) strength += 1;
  return strength;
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
  let strength = printedStrength(player, chip);
  const rook = chip.kind === 'ally' && chip.ally === 'rook';
  if (opts.armed && !rook) strength *= 2;
  if (opts.double) strength *= 2;
  if (opts.returned) {
    const exhausted = player.exhausted.pop();
    if (!exhausted) throw new Error('No exhausted chip to return.');
    player.bag.push(exhausted);
    log(state, `${player.name} returns an exhausted chip to the bag.`);
  }
  player.active.push(chip);
  battle.strength[seat] = (battle.strength[seat] ?? 0) + strength;
  if (chip.kind === 'ally' && chip.ally === 'flamingo') player.arm = true;
  log(state, `${player.name} plays ${chip.name} for ${strength}.`);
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

function closeBattle(state: WonderState) {
  const battle = state.battle;
  if (!battle || battle.done) return;
  battle.done = true;
  scoreAwards(state);
  state.phase = 'award';
}

function endIfReady(state: WonderState): boolean {
  const battle = state.battle;
  if (!battle) return false;
  if (battle.done) return true;
  if (battle.draws >= 20) {
    for (const seat of battle.participants) {
      if (alive(battle, seat)) battle.halted.push(seat);
    }
    log(state, 'The battle is called.');
    closeBattle(state);
    return true;
  }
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
      log(state, `${state.players[seat]?.name ?? 'A player'} has an empty bag and halts.`);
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
    log(state, `Everyone busts in ${regionName(battle.region)}.`);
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
    for (const seat of first) state.awardQueue.push({ seat, options: choiceOptions(state, seat, battle.region) });
    log(state, `The battle in ${regionName(battle.region)} is a tie.`);
    return;
  }
  const seat = first[0];
  if (seat == null) return;
  battle.winner = seat;
  battle.tied = false;
  const player = state.players[seat];
  if (!player) return;
  if (battle.participants.length === 1) {
    state.awardQueue.push({ seat, options: choiceOptions(state, seat, battle.region) });
    log(state, `${player.name} is alone in ${regionName(battle.region)}.`);
    return;
  }
  player.vp += tile;
  log(state, `${player.name} wins ${regionName(battle.region)} for ${tile}.`);
  if (canPlaceCastle(state, seat, battle.region)) {
    player.castles.push(battle.region);
    log(state, `${player.name} places a castle there.`);
  }
  const rest = contenders.filter((other) => other !== seat);
  if (!rest.length) return;
  const secondBest = Math.max(...rest.map((other) => battle.strength[other] ?? 0));
  const seconds = rest.filter((other) => (battle.strength[other] ?? 0) === secondBest);
  const share = Math.ceil(Math.ceil(tile / 2) / seconds.length);
  for (const second of seconds) {
    const other = state.players[second];
    if (!other) continue;
    other.vp += share;
    log(state, `${other.name} takes ${share} for second.`);
  }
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
        log(state, `${player.name} completes the feat on “${questById(quest.id)?.title ?? quest.id}”.`);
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
    const busted = battle.busted.includes(seat);
    if (!busted) {
      const roses = player.active.filter((chip) => chip.kind === 'ally' && chip.ally === 'rose').length;
      if (roses) {
        player.vp += roses;
        log(state, `${player.name} takes ${roses} from roses.`);
      }
    }
    for (const figure of player.wonders.filter((item) => item.region === battle.region)) {
      const end = wonderById(figure.id)?.end;
      const name = wonderById(figure.id)?.name ?? 'A wonder';
      if (end === 'win3' && battle.winner === seat) {
        player.vp += 3;
        log(state, `${name} gives ${player.name} 3.`);
      } else if (end === 'nobust1' && !busted) {
        player.vp += 1;
        log(state, `${name} gives ${player.name} 1.`);
      } else if (end === 'supporter' && !busted && player.supporterSupply > 0) {
        player.supporterSupply -= 1;
        player.supporters[battle.region] += 1;
        log(state, `${name} places a supporter for ${player.name}.`);
      } else if (end === 'halt-shard' && battle.halted.includes(seat) && player.shards > 0) {
        player.shards -= 1;
        log(state, `${name} discards a shard for ${player.name}.`);
      } else if (end === 'forge-mark2' && !busted && FORGE_SPACES.includes(battle.strength[seat] ?? 0)) {
        player.vp += 2;
        log(state, `${name} gives ${player.name} 2.`);
      } else if (end === 'win-forge' && battle.winner === seat) {
        player.bag.push(makeForge(state));
        log(state, `${name} gives ${player.name} a forge chip.`);
      }
    }
  }
}

function gainAnyWeak(state: WonderState, seat: number): boolean {
  const ally = ALLY_TYPES.find((type) => (state.supply[`${type}:weak`] ?? 0) > 0);
  if (!ally) return false;
  giveAlly(state, seat, ally, 'weak');
  return true;
}

function resolveWagers(state: WonderState) {
  const battle = state.battle;
  if (!battle || battle.tied || battle.winner == null || battle.participants.length < 2) return;
  for (const seat of state.wagerSeats) {
    const pick = state.wagers[seat];
    const player = state.players[seat];
    if (pick == null || !player) continue;
    if (pick === battle.winner) {
      const gained = gainAnyWeak(state, seat);
      log(state, gained ? `${player.name} wagered well and gains a weak ally.` : `${player.name} wagered well, but no weak ally is left.`);
    } else {
      player.shards += 1;
      log(state, `${player.name} wagered wrong and takes a shard.`);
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
    };
    state.battle = battle;
    for (const seat of participants) {
      const player = state.players[seat];
      if (!player) continue;
      player.active = [];
      player.arm = false;
      player.shield = 'ready';
      battle.strength[seat] = startingStrength(state, seat, region);
      battle.castleAtStart[seat] = player.castles.includes(region);
      battle.shieldAtStart[seat] = 'ready';
    }
    state.wagers = {};
    state.awardQueue = [];
    state.forgeQueue = [];
    const outsiders = state.players.map((player) => player.id).filter((id) => !participants.includes(id));
    log(state, `Battle in ${regionName(region)}.`);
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

function startWar(state: WonderState) {
  state.regionQueue = warOrder(state);
  state.battle = null;
  state.pending = null;
  state.placeQueue = [];
  log(state, `Round ${state.round} goes to war.`);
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
    log(state, 'The war is scored.');
    return;
  }
  state.round += 1;
  const steps = rollDie(state);
  state.token = moveSteps(state.token, steps, state.closed);
  log(state, `A truce. The token moves to ${regionName(state.token)}.`);
  const round = state.round as 1 | 2 | 3;
  dealTea(state, round);
  state.active = 0;
  resumeTea(state);
}

function grantChoice(state: WonderState, seat: number, choice: 'vp' | 'castle') {
  const region = state.battle?.region;
  const player = state.players[seat];
  if (!region || !player) return;
  if (choice === 'castle') {
    if (!canPlaceCastle(state, seat, region)) throw new Error('You cannot place a castle there.');
    player.castles.push(region);
    log(state, `${player.name} takes the castle.`);
    return;
  }
  const tile = tileValue(state, region);
  player.vp += tile;
  log(state, `${player.name} takes ${tile}.`);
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
  if (!battle || battle.done) return false;
  if (battle.queue.length) {
    const item = battle.queue[0];
    if (!item) return false;
    if (presentChip(state, item)) return false;
    battle.queue.shift();
    if (!battle.queue.length) {
      if (endIfReady(state)) return true;
      if (!battle.opening && !battle.done) advancePulse(state);
    }
    return true;
  }
  if (battle.opening) {
    battle.opening = false;
    if (endIfReady(state)) return true;
    battle.pulse = battle.participants.find((seat) => alive(battle, seat)) ?? null;
    if (battle.pulse == null) {
      closeBattle(state);
      return true;
    }
    if (endIfReady(state)) return true;
    return false;
  }
  return false;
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
  markFeats(state);
  resolveEnds(state);
  state.phase = 'forge';
  state.forgeQueue = buildForge(state);
  return true;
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
  resolveWagers(state);
  cleanupBattle(state);
  return true;
}

function pump(state: WonderState) {
  for (let i = 0; i < 200; i += 1) {
    if (state.pending || state.phase === 'game-over') return;
    if (state.phase === 'tea' || state.phase === 'venture' || state.phase === 'wager') return;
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
    log(state, `${state.players[seat]?.name ?? 'A player'}'s bag is empty.`);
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
  if (player.unlocks.includes('poise') && player.shards > 0) {
    player.shards -= 1;
    log(state, `${player.name} discards a shard.`);
  }
  log(state, `${player.name} halts at ${battle.strength[seat] ?? 0}.`);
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
    log(state, `${player.name} spends the shield.`);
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
    throw new Error('No exhausted chip to return.');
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
  if (track === 'star') {
    if (player.starUsed) throw new Error('The star is already used.');
    player.starUsed = true;
    player.starred = chip;
    player.vp += 4;
  } else {
    if (player.tracks[track].length >= 3) throw new Error('That track is full.');
    player.tracks[track].push(chip);
    if (track === 'leader') {
      if (player.leaderStrength >= 6) {
        if (player.shards > 0) player.shards -= 1;
      } else player.leaderStrength += 1;
    } else if (track === 'supporters') {
      player.supporterSupply = Math.min(14, player.supporterSupply + 2);
    } else {
      player.castleValue = Math.min(6, player.castleValue + 1);
    }
    if (player.tracks[track].length === 3) {
      player.bag.push(makeArtifact(state));
      log(state, `${player.name} finishes a forge track and gains a relic.`);
    }
  }
  player.active.splice(index, 1);
  if (chip.kind === 'ally' && chip.ally === 'rose') {
    player.vp += 2;
    log(state, `${player.name} takes 2 for forging a rose.`);
  }
  if (player.unlocks.includes('vault')) player.vp += 1;
  log(state, `${player.name} forges ${chip.name}.`);
  state.forgeQueue.shift();
  state.pending = null;
  pump(state);
}

function dispatch(state: WonderState, action: Action) {
  switch (action.type) {
    case 'take':
      takePlate(state, action.plate, action);
      return;
    case 'hatter': {
      if (state.phase !== 'tea' || state.pending) throw new Error('You cannot do that right now.');
      const player = state.players[state.active];
      if (!player || player.faction !== 'hatter' || player.hatterRefilled) {
        throw new Error('The Hatter has already refilled this tea.');
      }
      refill(state);
      player.hatterRefilled = true;
      if (!state.plates[action.plate]?.card) throw new Error('That cup is empty.');
      log(state, `${player.name} refills the empty cups and takes one without moving.`);
      takeCard(state, action.plate, action);
      return;
    }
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
      log(state, `${player.name} unlocks ${UNLOCKS.find((u) => u.id === action.id)?.name ?? 'an ability'}.`);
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
        log(state, `${player.name} adds two ${card.name} chips to the bag.`);
      }
      openPlace(state);
      pump(state);
      return;
    }
    case 'quest': {
      const pending = state.pending;
      if (pending?.kind !== 'quest' || !pending.options.includes(action.id)) throw new Error('That quest is not available.');
      state.players[pending.seat]?.quests.push({ id: action.id, feat: false });
      log(state, `${state.players[pending.seat]?.name ?? 'A player'} keeps “${questById(action.id)?.title ?? action.id}”.`);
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
        log(state, `${player.name} gives a shard to ${state.players[action.target]?.name}.`);
      } else {
        log(state, `${player.name} keeps the shards.`);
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
      log(state, `${player.name} poisons ${plate.card.label}.`);
      finishPending(state);
      return;
    }
    case 'leader':
      placeLeader(state, action.region);
      return;
    case 'wager': {
      if (state.phase !== 'wager' || !state.battle) throw new Error('No wager is open.');
      const seat = state.wagerSeats.find((id) => state.wagers[id] == null);
      if (seat == null) throw new Error('Wagers are in.');
      if (!state.battle.participants.includes(action.pick)) throw new Error('Wager on someone in the battle.');
      state.wagers[seat] = action.pick;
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
      log(state, `${state.players[state.pending.seat]?.name ?? 'A player'} skips a forge.`);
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

function rewardScore(rewards: Reward[]): number {
  let score = 0;
  for (const reward of rewards) {
    if (reward.kind === 'supporters') score += reward.n * 2;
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
    return { type: 'supporters', region: bestRegion(state, pending.seat, false), count: pending.left };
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
    const target = [...rivals].sort((a, b) => breakdown(state, b.id).total - breakdown(state, a.id).total)[0];
    return { type: 'cheshire', target: target?.id ?? null };
  }
  if (pending?.kind === 'shield') {
    const player = state.players[pending.seat];
    const battle = state.battle;
    const units = player && battle ? unitsInRegion(player, battle.region) : 0;
    const space = (player?.madnessTrack.length ?? 0) + 1;
    const loss = pending.chip.kind === 'poison' ? 1 : space + (pending.chip.madness === 2 ? 1 : 0);
    return { type: 'shield', use: loss >= units || (pending.chip.kind === 'madness' && space >= 3) };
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
    let track: TrackId | 'star' | null = null;
    if (player.leaderStrength < 4 && tracks.includes('leader')) track = 'leader';
    else if (player.castleValue < 5 && tracks.includes('castle')) track = 'castle';
    else if (tracks.includes('supporters')) track = 'supporters';
    else if (!player.starUsed) track = 'star';
    else if (tracks[0]) track = tracks[0];
    const chip = [...chips].sort((a, b) => b.strength - a.strength)[0];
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
  if (state.phase === 'battle' && state.battle && state.battle.pulse != null) {
    const seat = state.battle.pulse;
    const player = state.players[seat];
    const strength = state.battle.strength[seat] ?? 0;
    const others = state.battle.participants.filter((other) => other !== seat && !state.battle?.busted.includes(other));
    const bestOther = others.reduce((max, other) => Math.max(max, state.battle?.strength[other] ?? 0), 0);
    const madness = player ? player.bag.filter((chip) => chip.kind === 'madness' || chip.kind === 'poison').length : 0;
    const ratio = player && player.bag.length ? madness / player.bag.length : 1;
    const ahead = strength > bestOther;
    const onForge = FORGE_SPACES.includes(strength);
    if (!player || player.bag.length === 0 || (ahead && (onForge || strength >= 14 || ratio >= 0.5)) || (!ahead && ratio >= 0.65 && strength >= 8)) {
      return { type: 'halt' };
    }
    return { type: 'draw' };
  }
  const player = state.players[state.active];
  if (!player) throw new Error('No active player.');
  let best: { score: number; action: Action } | null = null;
  for (let index = 0; index < state.plates.length; index += 1) {
    const plate = state.plates[index];
    if (!plate?.card) continue;
    const card = plate.card;
    const halves: Array<0 | 1 | undefined> = card.choice ? [0, 1] : [undefined];
    const corrupts: Array<boolean | undefined> = card.corrupt ? [true, false] : [undefined];
    for (const half of halves) {
      for (const corrupt of corrupts) {
        const rewards = [...card.fixed];
        if (half != null && card.choice) rewards.push(...card.choice[half]);
        if (corrupt && card.corrupt) rewards.push({ kind: 'shards' }, ...card.corrupt);
        let score = rewardScore(rewards);
        if (plate.poison && player.faction !== 'jabberwock') score -= 6;
        if (crossesHead(player.pos, index, moveDir(player.faction), state.plates.length)) score -= 2;
        const action: Action = { type: 'take', plate: index, half, corrupt };
        if (!best || score > best.score) best = { score, action };
      }
    }
  }
  if (!best) return { type: 'leader', region: bestRegion(state, player.id, true) };
  const empties = state.plates.filter((plate) => !plate.card).length;
  if (player.faction === 'hatter' && !player.hatterRefilled && empties >= 3 && best.action.type === 'take') {
    return { ...best.action, type: 'hatter' };
  }
  return best.action;
}

export function takeAiTurn(state: WonderState): WonderState {
  if (state.phase === 'game-over') return state;
  const seat = actorSeat(state);
  if (seat == null) throw new Error(`No actor during ${state.phase}.`);
  if (!state.players[seat]?.ai) return state;
  return apply(state, chooseAi(state));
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
