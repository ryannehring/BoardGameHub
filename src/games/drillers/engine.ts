import { generateCryptoSeed, nextStateRandom, resolveGameSeed, shuffleArray } from '../../hub/random';
import { distinctNames, listNames } from '../../hub/words';
import {
  buildMineFloors,
  CARGO_CAP_LEVELS,
  CGE_RULES,
  DRILLER_CARDS,
  FLOOR_STRANDED_PENALTY,
  FUEL_CAP_LEVELS,
  getDrillerCardDef,
  MECH_BY_ID,
  MILESTONE_BY_ID,
  MILESTONES,
  MINERAL_INFO,
  MINERAL_ORDER,
  UPGRADE_COSTS,
  UPGRADE_VPS,
} from './data';
import type {
  BarrierTile,
  CorridorTile,
  DrillerCardInstance,
  DrillerLogEntry,
  DrillerPlayer,
  DrillerScoreBreakdown,
  DrillersState,
  DrillerSettings,
  MechId,
  MineFloor,
  MineralType,
  ProgressTile,
} from './types';

function cloneState(state: DrillersState): DrillersState {
  return JSON.parse(JSON.stringify(state)) as DrillersState;
}

export function getActivePlayer(state: DrillersState): DrillerPlayer {
  return state.players[state.activePlayerIndex];
}

export function getFuelCap(player: DrillerPlayer): number {
  return FUEL_CAP_LEVELS[Math.min(FUEL_CAP_LEVELS.length - 1, player.fuelCapLevel)];
}

export function getCargoCap(player: DrillerPlayer): number {
  return CARGO_CAP_LEVELS[Math.min(CARGO_CAP_LEVELS.length - 1, player.cargoCapLevel)];
}

/** How many machines of a kind this player owns. The shop has two of each, and both work. */
function countPermanents(
  player: DrillerPlayer,
  tag: NonNullable<ReturnType<typeof getDrillerCardDef>['effect']['passiveTag']>
): number {
  return player.permanents.filter((c) => getDrillerCardDef(c.defId).effect.passiveTag === tag).length;
}

/** Free moves up that this player still has in this turn. */
export function getWinchesLeft(player: DrillerPlayer): number {
  return countPermanents(player, 'free-move-up') - (player.winchesUsed ?? 0);
}

export function getFreeHoldLimit(player: DrillerPlayer): number {
  return 1 + countPermanents(player, 'cheap-hold');
}

export function getHoldFuelCost(player: DrillerPlayer, holdCount: number): number {
  return Math.max(0, holdCount - getFreeHoldLimit(player));
}

export function getTopDeckCard(player: DrillerPlayer): DrillerCardInstance | null {
  return player.deck.length > 0 ? player.deck[player.deck.length - 1] : null;
}

export function getMineralSellPrice(player: DrillerPlayer, mineral: MineralType): number {
  const info = MINERAL_INFO[mineral];
  const filled = player.market?.[mineral] ?? 0;
  const base = filled < info.marketSlots.length ? info.marketSlots[filled] : info.overflowCredits;
  return base + countPermanents(player, 'sell-bonus-1');
}

/** What each of these pieces brings if they are sold one after the other. */
export function getSalePrices(player: DrillerPlayer, minerals: readonly MineralType[]): number[] {
  const market = { ...emptyMarket(), ...player.market };
  return minerals.map((mineral) => {
    const price = getMineralSellPrice({ ...player, market }, mineral);
    market[mineral] += 1;
    return price;
  });
}

/** Whether this many more places on the track would fill it, and so start the last round. */
export function wouldFillTrack(state: DrillersState, player: DrillerPlayer, places: number): boolean {
  return state.endgameTriggeredBy === null && places > 0 && getProgressUsage(player) + places >= state.settings.progressTrackLength;
}

/** Points that a digger loses if the game ends while it is down there. */
export function getFloorPenalty(state: DrillersState, floor: number): number {
  return floor === 0 ? 0 : Math.abs(state.floors[floor - 1]?.endgameFloorPenalty ?? FLOOR_STRANDED_PENALTY[floor] ?? -3);
}

export interface DigTargets {
  ore: boolean;
  tunnels: CorridorTile[];
  barrier: BarrierTile | null;
}

/** What the active player can dig right now, with the Drills they have. */
export function getDigTargets(state: DrillersState): DigTargets {
  const player = getActivePlayer(state);
  const { drills } = state.pool;
  const here = player.floor > 0 ? state.floors[player.floor - 1] : undefined;
  const below = state.floors[player.floor];
  return {
    ore: drills > 0 && Boolean(here?.minerals.length) && player.cargo.length < getCargoCap(player),
    tunnels: here?.corridors.filter((c) => !c.excavated && c.drillCost <= drills) ?? [],
    barrier: below && !below.revealed && below.barrier && below.barrier.drillCost <= drills ? below.barrier : null,
  };
}

/** Where the active player can drive right now. A winch needs no Move for the way up. */
export function getDrives(state: DrillersState): { up: boolean; down: boolean; freeUp: boolean } {
  const player = getActivePlayer(state);
  const freeUp = player.floor > 0 && getWinchesLeft(player) > 0;
  return {
    up: freeUp || (player.floor > 0 && state.pool.moves > 0),
    down: state.pool.moves > 0 && Boolean(state.floors[player.floor]?.revealed),
    freeUp,
  };
}

/** Ore whose column in the market is full takes a place on the track: how many of these pieces would. */
export function countOverflow(player: DrillerPlayer, minerals: readonly MineralType[]): number {
  return MINERAL_ORDER.reduce((n, kind) => {
    const free = Math.max(0, MINERAL_INFO[kind].marketSlots.length - (player.market?.[kind] ?? 0));
    return n + Math.max(0, minerals.filter((m) => m === kind).length - free);
  }, 0);
}

export function getAvailableBatteryTiles(player: DrillerPlayer): ProgressTile[] {
  return player.progressTiles.filter((t) => t.hasBattery && !t.exhausted);
}

export function getProgressUsage(player: DrillerPlayer): number {
  return player.progressTiles.length + player.overflow.length;
}

/** "1 Move", "2 Moves", "3 fuel". */
export const amount = (n: number, thing: 'Move' | 'Drill' | 'point' | 'credit' | 'card' | 'piece' | 'fuel'): string =>
  `${n} ${thing}${n === 1 || thing === 'fuel' ? '' : 's'}`;

export const placeName = (floor: number): string => (floor === 0 ? 'the Surface' : `Floor ${floor}`);

/** "2 silver and 1 ruby" */
export const oreList = (minerals: readonly MineralType[]): string =>
  listNames(MINERAL_ORDER.flatMap((kind) => {
    const n = minerals.filter((m) => m === kind).length;
    return n === 0 ? [] : [`${n} ${n === 1 ? MINERAL_INFO[kind].name.toLowerCase() : MINERAL_INFO[kind].many}`];
  }));

/** The text goes on after the player's name, in the past tense, so that "You" and "Rose" both fit. */
export function addLog(
  state: DrillersState,
  player: DrillerPlayer | null,
  category: DrillerLogEntry['category'],
  text: string,
  more: Pick<DrillerLogEntry, 'by' | 'floor' | 'moment' | 'ore' | 'deal'> = {}
): void {
  state.log.unshift({
    id: state.nextLogId++,
    turn: state.turn,
    playerName: player?.name ?? 'The mine',
    category,
    text,
    ...(player && { playerId: player.id, floor: player.floor }),
    ...(player?.standIn && { by: 'computer' }),
    ...more,
  });
  if (state.log.length > 140) {
    state.log.length = 140;
  }
}

export function addOre(state: DrillersState, floor: MineFloor, minerals: readonly MineralType[]): void {
  floor.minerals.push(...minerals);
  floor.oreIds?.push(...minerals.map(() => state.nextUid++));
}

/** The digger picks up a piece of ore from its floor. */
export function loadOre(player: DrillerPlayer, floor: MineFloor, index: number): MineralType {
  const [mineral] = floor.minerals.splice(index, 1);
  player.cargo.push(mineral);
  const [id] = floor.oreIds?.splice(index, 1) ?? [];
  if (id !== undefined) player.cargoIds?.push(id);
  return mineral;
}

function unloadOre(player: DrillerPlayer, index: number): MineralType {
  player.cargoIds?.splice(index, 1);
  return player.cargo.splice(index, 1)[0];
}

function makeCard(state: DrillersState, defId: string): DrillerCardInstance {
  return { uid: `d-${state.nextUid++}`, defId };
}

function emptyMarket(): Record<MineralType, number> {
  return { silver: 0, gold: 0, sapphire: 0, emerald: 0, ruby: 0 };
}

function drawPlayerCards(state: DrillersState, player: DrillerPlayer, count: number): number {
  let drawn = 0;
  for (let i = 0; i < count; i++) {
    if (player.deck.length === 0) {
      if (player.discard.length === 0) break;
      player.deck = shuffleArray(player.discard, () => nextStateRandom(state));
      player.discard = [];
    }
    const top = player.deck.pop();
    if (!top) break;
    player.hand.push(top);
    drawn++;
  }
  return drawn;
}

export function refillShops(state: DrillersState): void {
  while (state.basicShop.length < 4 && state.basicDeck.length > 0) {
    const next = state.basicDeck.pop();
    if (next) state.basicShop.push(next);
  }
  const advTarget = state.advancedShopExpanded ? 5 : 3;
  while (state.advancedShop.length < advTarget && state.advancedDeck.length > 0) {
    const next = state.advancedDeck.pop();
    if (next) state.advancedShop.push(next);
  }
}

export function checkMilestones(state: DrillersState, player: DrillerPlayer): void {
  const progress = getProgressUsage(player);
  for (const ms of state.milestones) {
    if (ms.claimedByPlayerId !== null) continue;
    const def = MILESTONE_BY_ID[ms.id];
    if (!def) continue;

    if (progress >= def.progressThreshold) {
      ms.claimedByPlayerId = player.id;
      const catchUp = def.otherPlayersCredits;
      for (const other of state.players) {
        if (other.id !== player.id && !other.isCorpBot) other.credits += catchUp;
      }
      addLog(
        state,
        player,
        'milestone',
        `filled ${def.progressThreshold} places on the track first: +${amount(def.vp, 'point')}.${state.players.some((p) => p !== player && !p.isCorpBot) ? ` Everybody else got ${amount(catchUp, 'credit')}.` : ''}`,
        { moment: { kind: 'milestone', milestoneId: ms.id } }
      );
    }
  }
}

export function checkEndgameTrigger(state: DrillersState, player: DrillerPlayer): void {
  if (state.endgameTriggeredBy !== null) return;
  const allTilesCleared = state.floors.every(
    (f) => f.revealed && f.corridors.every((c) => c.excavated)
  );
  if (getProgressUsage(player) >= state.settings.progressTrackLength || allTilesCleared) {
    state.endgameTriggeredBy = player.id;
    state.finalTurnsRemaining = state.players.length - 1;
    addLog(
      state,
      player,
      'milestone',
      `${allTilesCleared ? 'dug the last tunnel of the mine' : 'filled the whole track'}. That starts the last round: everybody else gets one more turn.`,
      { moment: { kind: 'last-round', allDug: allTilesCleared } }
    );
  }
}

function buildStarterDeck(state: DrillersState): DrillerCardInstance[] {
  const baseEight = [
    'start-thruster',
    'start-thruster',
    'start-auger',
    'start-auger',
    'start-cell',
    'start-cell',
    'start-clunker',
    'card-damage',
  ];
  const shuffled = shuffleArray(
    baseEight.map((id) => makeCard(state, id)),
    () => nextStateRandom(state)
  );
  shuffled.push(makeCard(state, 'start-torso'));
  return shuffled;
}

export interface PlayerSetupConfig {
  id: string;
  name: string;
  mechId: MechId;
  isAI?: boolean;
  isCorpBot?: boolean;
}

export interface CreateDrillersOptions {
  players: PlayerSetupConfig[];
  settings?: Partial<DrillerSettings>;
  seed?: number;
}

export function createDrillersGame(options: CreateDrillersOptions): DrillersState {
  const seed = options.seed !== undefined ? resolveGameSeed(options.seed) : generateCryptoSeed();
  const configs = [...options.players];
  if (configs.length === 1) {
    const usedMechs = new Set(configs.map((c) => c.mechId));
    const botMech =
      (['titan', 'strider', 'hauler', 'vector'] as MechId[]).find((m) => !usedMechs.has(m)) ??
      'vector';
    configs.push({
      id: 'corp-bot',
      name: 'MAYDAY',
      mechId: botMech,
      isAI: true,
      isCorpBot: true,
    });
  }

  const defaultTrackLen = configs.length <= 2 ? 10 : 9;
  const settings: DrillerSettings = {
    soloDifficulty: options.settings?.soloDifficulty ?? 2,
    progressTrackLength: options.settings?.progressTrackLength ?? defaultTrackLen,
  };

  const state: DrillersState = {
    version: 1,
    seed,
    rng: seed >>> 0,
    turn: 1,
    round: 1,
    activePlayerIndex: 0,
    phase: 'operations',
    players: [],
    floors: buildMineFloors(),
    basicShop: [],
    basicDeck: [],
    advancedShop: [],
    advancedDeck: [],
    advancedShopExpanded: false,
    damageSupply: CGE_RULES.damageDeckSize,
    milestones: MILESTONES.map((m) => ({ id: m.id, claimedByPlayerId: null })),
    pool: {
      moves: 0,
      drills: 0,
      repairs: 0,
      remoteSells: 0,
      surfaceRepairedPaid: false,
      surfaceFreeRepairUsed: false,
    },
    holdUids: [],
    endgameTriggeredBy: null,
    finalTurnsRemaining: null,
    finished: false,
    scores: [],
    winnerId: null,
    settings,
    log: [],
    nextUid: 1,
    nextLogId: 1,
  };

  const basicCards: DrillerCardInstance[] = [];
  const advCards: DrillerCardInstance[] = [];
  for (const def of DRILLER_CARDS) {
    for (let i = 0; i < def.copiesInShop; i++) {
      if (def.tier === 'basic') basicCards.push(makeCard(state, def.id));
      if (def.tier === 'advanced') advCards.push(makeCard(state, def.id));
    }
  }
  state.basicDeck = shuffleArray(basicCards, () => nextStateRandom(state));
  state.advancedDeck = shuffleArray(advCards, () => nextStateRandom(state));
  refillShops(state);
  for (const floor of state.floors) floor.oreIds = floor.minerals.map(() => state.nextUid++);

  for (const cfg of configs) {
    const mech = MECH_BY_ID[cfg.mechId];
    const player: DrillerPlayer = {
      id: cfg.id,
      name: cfg.name.trim() || mech.name,
      mechId: cfg.mechId,
      // The robot drives none of the four diggers.
      color: cfg.isCorpBot ? '#cbd5e1' : mech.color,
      isAI: Boolean(cfg.isAI),
      isCorpBot: Boolean(cfg.isCorpBot),
      floor: 0,
      fuel: mech.startFuelCap,
      fuelCapLevel: 0,
      cargoCapLevel: 0,
      credits: 2,
      cargo: [],
      cargoIds: [],
      market: emptyMarket(),
      overflow: [],
      progressTiles: [],
      shopRefreshReady: true,
      dronesReady: 3,
      dronesMax: 3,
      deck: cfg.isCorpBot ? [] : buildStarterDeck(state),
      hand: [],
      played: [],
      discard: [],
      permanents: [],
      torsoUsedThisTurn: false,
      overdriveUsedThisTurn: false,
      deepestFloorReached: 0,
      barriersBroken: 0,
      rubiesOrEmeraldsCollected: 0,
      botMineralsVP: 0,
    };
    if (!cfg.isCorpBot) {
      drawPlayerCards(state, player, 3);
    }
    state.players.push(player);
  }

  addLog(state, null, 'system', 'The mine is open. Every digger stands on the Surface with a full tank.');

  return state;
}

function beginPlayerTurn(state: DrillersState): void {
  const player = getActivePlayer(state);
  state.phase = 'operations';
  state.holdUids = [];
  player.torsoUsedThisTurn = false;
  delete player.winchesUsed;
  player.overdriveUsedThisTurn = false;

  const deepDrillBonus = player.floor >= 3 ? countPermanents(player, 'extra-drill-deep') : 0;

  state.pool = {
    moves: 0,
    drills: deepDrillBonus,
    repairs: 0,
    remoteSells: 0,
    surfaceRepairedPaid: false,
    surfaceFreeRepairUsed: false,
  };

  if (deepDrillBonus > 0) {
    addLog(state, player, 'ops', `got ${amount(deepDrillBonus, 'Drill')} for free from Thermal Lance Rig.`);
  }
}

export function convertFuelToMove(state: DrillersState): DrillersState {
  if (state.finished || state.phase !== 'operations') return state;
  const next = cloneState(state);
  const player = getActivePlayer(next);
  if (player.fuel < CGE_RULES.defaultMoveFuelCost) return state;

  player.fuel -= CGE_RULES.defaultMoveFuelCost;
  next.pool.moves += 1;
  addLog(next, player, 'ops', `paid ${amount(CGE_RULES.defaultMoveFuelCost, 'fuel')} for 1 Move.`);
  next.version++;
  return next;
}

export function convertFuelToDrill(state: DrillersState): DrillersState {
  if (state.finished || state.phase !== 'operations') return state;
  const next = cloneState(state);
  const player = getActivePlayer(next);
  if (player.fuel < CGE_RULES.defaultDrillFuelCost) return state;

  player.fuel -= CGE_RULES.defaultDrillFuelCost;
  next.pool.drills += 1;
  addLog(next, player, 'ops', `paid ${amount(CGE_RULES.defaultDrillFuelCost, 'fuel')} for 1 Drill.`);
  next.version++;
  return next;
}

export function playCardForFuel(state: DrillersState, cardUid: string): DrillersState {
  if (state.finished || state.phase !== 'operations') return state;
  const next = cloneState(state);
  const player = getActivePlayer(next);
  const idx = player.hand.findIndex((c) => c.uid === cardUid);
  if (idx === -1) return state;

  const def = getDrillerCardDef(player.hand[idx].defId);
  if (def.burnFuel <= 0) return state;

  const [card] = player.hand.splice(idx, 1);
  player.played.push(card);

  const before = player.fuel;
  player.fuel = Math.min(getFuelCap(player), player.fuel + def.burnFuel);
  addLog(next, player, 'ops', `burned ${def.name}: +${amount(player.fuel - before, 'fuel')}.`);
  next.version++;
  return next;
}

export function playCardForEffect(
  state: DrillersState,
  cardUid: string,
  overflowCargoIndex = 0
): DrillersState {
  if (state.finished || state.phase !== 'operations') return state;
  const next = cloneState(state);
  const player = getActivePlayer(next);
  const idx = player.hand.findIndex((c) => c.uid === cardUid);
  if (idx === -1) return state;

  const def = getDrillerCardDef(player.hand[idx].defId);
  if (def.effect.overflowMineralCost) {
    if (
      player.cargo.length === 0 ||
      overflowCargoIndex < 0 ||
      overflowCargoIndex >= player.cargo.length
    ) {
      return state;
    }
    player.overflow.push(unloadOre(player, overflowCargoIndex));
  } else if (player.fuel < def.fuelCost) {
    return state;
  }

  const [card] = player.hand.splice(idx, 1);
  player.played.push(card);
  if (!def.effect.overflowMineralCost) {
    player.fuel -= def.fuelCost;
  }

  const eff = def.effect;
  const gains: string[] = [];
  if (eff.fuelGain) {
    player.fuel = Math.min(getFuelCap(player), player.fuel + eff.fuelGain);
    gains.push(amount(eff.fuelGain, 'fuel'));
  }
  if (eff.drills) {
    next.pool.drills += eff.drills;
    gains.push(amount(eff.drills, 'Drill'));
  }
  if (eff.moves) {
    next.pool.moves += eff.moves;
    gains.push(amount(eff.moves, 'Move'));
  }
  if (eff.credits) {
    player.credits += eff.credits;
    gains.push(amount(eff.credits, 'credit'));
  }
  if (eff.repair) {
    next.pool.repairs += eff.repair;
    gains.push(`${amount(eff.repair, 'card')} to remove`);
  }
  if (eff.remoteSell) {
    next.pool.remoteSells += 1;
    gains.push('a sale from the mine');
  }
  if (eff.rechargeDrone && player.dronesReady < player.dronesMax) {
    player.dronesReady += 1;
    gains.push('a drone back');
  }
  if (eff.draw) {
    const drawn = drawPlayerCards(next, player, eff.draw);
    if (drawn > 0) gains.push(`${amount(drawn, 'card')} drawn`);
  }

  const gaveUp = eff.overflowMineralCost ? player.overflow[player.overflow.length - 1] : null;
  addLog(
    next,
    player,
    'ops',
    `${gaveUp ? `gave up ${MINERAL_INFO[gaveUp].one} and ` : ''}played ${def.name}${gains.length > 0 ? `: ${listNames(gains)}` : ''}.`
  );

  if (eff.overflowMineralCost) {
    checkMilestones(next, player);
    checkEndgameTrigger(next, player);
  }
  next.version++;
  return next;
}

export function takeEmergencyDamage(state: DrillersState): DrillersState {
  if (state.finished || state.phase !== 'operations') return state;
  const next = cloneState(state);
  const player = getActivePlayer(next);
  const cap = getFuelCap(player);
  if (player.overdriveUsedThisTurn || player.fuel >= cap) return state;

  player.overdriveUsedThisTurn = true;
  if (next.damageSupply > 0) {
    next.damageSupply -= 1;
    player.discard.push(makeCard(next, 'card-damage'));
  } else {
    const revealedFloors = [...next.floors].filter((f) => f.revealed && f.minerals.length > 0).reverse();
    if (revealedFloors.length > 0) {
      revealedFloors[0].minerals.pop();
      revealedFloors[0].oreIds?.pop();
    }
  }

  const before = player.fuel;
  player.fuel = Math.min(cap, player.fuel + CGE_RULES.overdriveFuelGain);
  addLog(next, player, 'ops', `used Overdrive: +${amount(player.fuel - before, 'fuel')} for a Damage card.`);
  next.version++;
  return next;
}

export function activateMechTorso(state: DrillersState): DrillersState {
  if (state.finished || state.phase !== 'operations') return state;
  const next = cloneState(state);
  const player = getActivePlayer(next);
  if (player.torsoUsedThisTurn) return state;

  if (player.mechId === 'titan') {
    if (player.fuel < 1) return state;
    player.fuel -= 1;
    next.pool.drills += 1;
    addLog(next, player, 'ops', 'got 1 Drill for 1 fuel with the Titan.');
  } else if (player.mechId === 'strider') {
    if (player.fuel < 1) return state;
    player.fuel -= 1;
    next.pool.moves += 1;
    addLog(next, player, 'ops', 'got 1 Move for 1 fuel with the Strider.');
  } else if (player.mechId === 'hauler') {
    if (player.floor < 2) return state;
    player.credits += 1;
    addLog(next, player, 'ops', 'got 1 credit with the Hauler.');
  } else if (player.mechId === 'vector') {
    if (player.fuel < 2) return state;
    player.fuel -= 2;
    next.pool.drills += 1;
    next.pool.moves += 1;
    addLog(next, player, 'ops', 'got 1 Drill and 1 Move for 2 fuel with the Vector.');
  }

  player.torsoUsedThisTurn = true;
  next.version++;
  return next;
}

export function activateFreeMoveUp(state: DrillersState): DrillersState {
  if (state.finished || state.phase !== 'operations') return state;
  const next = cloneState(state);
  const player = getActivePlayer(next);
  if (player.floor <= 0 || getWinchesLeft(player) <= 0) return state;

  player.floor -= 1;
  player.winchesUsed = (player.winchesUsed ?? 0) + 1;
  next.pool.drove = 'up';
  addLog(next, player, 'mine', `took the winch up to ${placeName(player.floor)} for free.`);
  next.version++;
  return next;
}

export function moveMech(state: DrillersState, direction: 'up' | 'down'): DrillersState {
  if (state.finished || state.phase !== 'operations' || state.pool.moves < 1) return state;
  const next = cloneState(state);
  const player = getActivePlayer(next);
  const targetFloor = direction === 'up' ? player.floor - 1 : player.floor + 1;

  if (targetFloor < 0 || targetFloor > next.floors.length) return state;
  if (targetFloor > 0) {
    const floorObj = next.floors[targetFloor - 1];
    if (!floorObj.revealed) return state;
  }

  next.pool.moves -= 1;
  next.pool.drove = direction;
  player.floor = targetFloor;
  if (targetFloor > player.deepestFloorReached) {
    player.deepestFloorReached = targetFloor;
  }

  addLog(next, player, 'mine', `drove ${direction} to ${placeName(targetFloor)}.`);
  checkMilestones(next, player);
  next.version++;
  return next;
}

/** A tunnel is dug: who, what it brought, and the ore that lies free now. */
export function logTunnel(state: DrillersState, player: DrillerPlayer, tile: CorridorTile, gains: readonly string[]): void {
  addLog(state, player, 'mine', `dug the ${tile.name}: +${listNames(gains)}. ${oreList(tile.spawnsMinerals)} can be taken there now.`, {
    moment: { kind: 'tunnel', tileId: tile.id },
  });
}

export function drillCorridor(
  state: DrillersState,
  floorLevel: number,
  corridorId: string
): DrillersState {
  if (state.finished || state.phase !== 'operations') return state;
  const next = cloneState(state);
  const player = getActivePlayer(next);
  if (player.floor !== floorLevel || floorLevel < 1) return state;

  const floor = next.floors[floorLevel - 1];
  if (!floor || !floor.revealed) return state;
  const corridor = floor.corridors.find((c) => c.id === corridorId && !c.excavated);
  if (!corridor || next.pool.drills < corridor.drillCost) return state;

  next.pool.drills -= corridor.drillCost;
  corridor.excavated = true;
  addOre(next, floor, corridor.spawnsMinerals);
  player.progressTiles.push({
    id: corridor.id,
    name: corridor.name,
    kind: 'corridor',
    floor: floorLevel,
    vp: corridor.vp,
    hasBattery: Boolean(corridor.hasBattery),
    exhausted: false,
  });

  const gains = [amount(corridor.vp, 'point')];
  if (corridor.bonusCredits) {
    player.credits += corridor.bonusCredits;
    gains.push(amount(corridor.bonusCredits, 'credit'));
  }
  if (corridor.bonusFuel) {
    player.fuel = Math.min(getFuelCap(player), player.fuel + corridor.bonusFuel);
    gains.push(amount(corridor.bonusFuel, 'fuel'));
  }
  if (corridor.bonusRepair) {
    next.pool.repairs += corridor.bonusRepair;
    gains.push('1 card to remove');
  }
  if (corridor.bonusDraw) {
    const d = drawPlayerCards(next, player, corridor.bonusDraw);
    if (d > 0) gains.push(`${amount(d, 'card')} drawn`);
  }

  logTunnel(next, player, corridor, gains);
  checkMilestones(next, player);
  checkEndgameTrigger(next, player);
  next.version++;
  return next;
}

export function logBarrier(state: DrillersState, player: DrillerPlayer, tile: BarrierTile, credits: number): void {
  const gains = [amount(tile.vp, 'point'), ...(credits > 0 ? [amount(credits, 'credit')] : [])];
  addLog(state, player, 'mine', `broke the ${tile.name}: +${listNames(gains)}. Floor ${tile.floor} is open.`, {
    moment: { kind: 'barrier', tileId: tile.id },
  });
}

export function expandAdvancedShop(state: DrillersState): void {
  if (state.advancedShopExpanded) return;
  state.advancedShopExpanded = true;
  refillShops(state);
  addLog(state, null, 'system', 'The advanced shop shows 5 cards from now on.');
}

export function breakBarrier(state: DrillersState, targetFloorLevel: number): DrillersState {
  if (state.finished || state.phase !== 'operations') return state;
  const next = cloneState(state);
  const player = getActivePlayer(next);
  if (player.floor !== targetFloorLevel - 1) return state;

  const floor = next.floors[targetFloorLevel - 1];
  if (!floor || floor.revealed || !floor.barrier || floor.barrier.broken) return state;
  if (next.pool.drills < floor.barrier.drillCost) return state;

  next.pool.drills -= floor.barrier.drillCost;
  floor.barrier.broken = true;
  floor.revealed = true;
  player.floor = targetFloorLevel;
  next.pool.drove = 'down';
  player.barriersBroken += 1;
  if (targetFloorLevel > player.deepestFloorReached) {
    player.deepestFloorReached = targetFloorLevel;
  }

  player.progressTiles.push({
    id: floor.barrier.id,
    name: floor.barrier.name,
    kind: 'barrier',
    floor: targetFloorLevel,
    vp: floor.barrier.vp,
    hasBattery: floor.barrier.hasBattery ?? true,
    exhausted: false,
  });

  if (floor.barrier.bonusCredits) {
    player.credits += floor.barrier.bonusCredits;
  }

  logBarrier(next, player, floor.barrier, floor.barrier.bonusCredits ?? 0);
  if (floor.barrier.expandsAdvancedShop) expandAdvancedShop(next);

  checkMilestones(next, player);
  checkEndgameTrigger(next, player);
  next.version++;
  return next;
}

export function mineMineral(
  state: DrillersState,
  floorLevel: number,
  mineralIndex: number
): DrillersState {
  if (state.finished || state.phase !== 'operations' || state.pool.drills < 1) return state;
  const next = cloneState(state);
  const player = getActivePlayer(next);
  if (player.floor !== floorLevel || floorLevel < 1) return state;

  const cap = getCargoCap(player);
  if (player.cargo.length >= cap) return state;

  const floor = next.floors[floorLevel - 1];
  if (!floor || !floor.revealed || mineralIndex < 0 || mineralIndex >= floor.minerals.length) {
    return state;
  }

  const mineral = loadOre(player, floor, mineralIndex);
  next.pool.drills -= 1;

  if (mineral === 'ruby') {
    player.rubiesOrEmeraldsCollected += 2;
  } else if (mineral === 'emerald') {
    player.rubiesOrEmeraldsCollected += 1;
  }

  addLog(next, player, 'mine', `took ${MINERAL_INFO[mineral].one}.`, { ore: true });

  checkMilestones(next, player);
  next.version++;
  return next;
}

function triggerDroneFuelBonus(player: DrillerPlayer): void {
  player.fuel = Math.min(getFuelCap(player), player.fuel + countPermanents(player, 'drone-fuel-1'));
}

function recordMineralSaleToMarket(player: DrillerPlayer, mineral: MineralType): {
  price: number;
  wentToOverflow: boolean;
} {
  if (!player.market) player.market = emptyMarket();
  const info = MINERAL_INFO[mineral];
  const price = getMineralSellPrice(player, mineral);
  const filled = player.market[mineral] ?? 0;
  let wentToOverflow = false;
  if (filled < info.marketSlots.length) {
    player.market[mineral] = filled + 1;
  } else {
    player.overflow.push(mineral);
    wentToOverflow = true;
  }
  player.credits += price;
  return { price, wentToOverflow };
}

const overflowNote = (pieces: number): string =>
  pieces === 0 ? '' : ` ${pieces === 1 ? 'One piece' : `${pieces} pieces`} found no room in the market and went to the track.`;

export function sellMineral(
  state: DrillersState,
  mineralIndex: number,
  _fromOverflow: boolean,
  viaDroneOrRemote: boolean
): DrillersState {
  if (state.finished) return state;
  const next = cloneState(state);
  const player = getActivePlayer(next);

  if (mineralIndex < 0 || mineralIndex >= player.cargo.length) return state;

  let how = '';
  if (state.phase === 'operations' && viaDroneOrRemote) {
    if (next.pool.remoteSells > 0) {
      next.pool.remoteSells -= 1;
      how = 'from the mine ';
    } else if (player.dronesReady > 0) {
      player.dronesReady -= 1;
      how = 'by drone ';
      triggerDroneFuelBonus(player);
    } else {
      return state;
    }
  } else if (state.phase !== 'surfacing') {
    return state;
  }

  const mineral = unloadOre(player, mineralIndex);
  const { price, wentToOverflow } = recordMineralSaleToMarket(player, mineral);

  addLog(
    next,
    player,
    state.phase === 'surfacing' ? 'surface' : 'ops',
    `sold ${MINERAL_INFO[mineral].one} ${how}for ${amount(price, 'credit')}.${overflowNote(wentToOverflow ? 1 : 0)}`,
    { deal: true }
  );

  if (wentToOverflow) {
    checkMilestones(next, player);
    checkEndgameTrigger(next, player);
  }
  next.version++;
  return next;
}

export function sellAllMineralsOnSurface(state: DrillersState): DrillersState {
  if (state.finished || state.phase !== 'surfacing') return state;
  const next = cloneState(state);
  const player = getActivePlayer(next);
  if (player.cargo.length === 0) return state;

  const sold = player.cargo;
  let earned = 0;
  let overflowed = 0;
  for (const m of sold) {
    const { price, wentToOverflow } = recordMineralSaleToMarket(player, m);
    earned += price;
    if (wentToOverflow) overflowed += 1;
  }
  player.cargo = [];
  if (player.cargoIds) player.cargoIds = [];

  addLog(next, player, 'surface', `sold ${oreList(sold)} for ${amount(earned, 'credit')}.${overflowNote(overflowed)}`, { deal: true });

  if (overflowed > 0) {
    checkMilestones(next, player);
    checkEndgameTrigger(next, player);
  }
  next.version++;
  return next;
}

export function buyShopCard(
  state: DrillersState,
  tier: 'basic' | 'advanced',
  cardUid: string,
  viaDrone: boolean,
  batteryTileId?: string
): DrillersState {
  if (state.finished) return state;
  const next = cloneState(state);
  const player = getActivePlayer(next);

  if (state.phase === 'operations') {
    if (!viaDrone || player.dronesReady <= 0) return state;
  } else if (state.phase !== 'surfacing') {
    return state;
  }

  const shop = tier === 'basic' ? next.basicShop : next.advancedShop;
  const idx = shop.findIndex((c) => c.uid === cardUid);
  if (idx === -1) return state;

  const def = getDrillerCardDef(shop[idx].defId);
  if (player.credits < def.cost) return state;

  let chosenBattery: ProgressTile | undefined;
  if (tier === 'advanced' || def.requiresBattery) {
    const batteries = getAvailableBatteryTiles(player);
    if (batteries.length === 0) return state;
    chosenBattery = batteryTileId
      ? batteries.find((b) => b.id === batteryTileId)
      : batteries[0];
    if (!chosenBattery) return state;
  }

  player.credits -= def.cost;
  if (chosenBattery) {
    chosenBattery.exhausted = true;
  }
  if (state.phase === 'operations') {
    player.dronesReady -= 1;
    triggerDroneFuelBonus(player);
  }

  const [bought] = shop.splice(idx, 1);
  if (def.kind === 'permanent') {
    player.permanents.push(bought);
  } else {
    player.deck.push(bought);
  }

  addLog(
    next,
    player,
    state.phase === 'surfacing' ? 'surface' : 'ops',
    `bought ${def.name}${state.phase === 'operations' ? ' by drone' : ''} for ${amount(def.cost, 'credit')}${chosenBattery ? ' and a battery' : ''}.${def.kind === 'permanent' ? ' It works from now on.' : ''}`,
    { deal: true }
  );
  next.version++;
  return next;
}

export function useShopRefreshTile(
  state: DrillersState,
  tier: 'basic' | 'advanced'
): DrillersState {
  if (state.finished) return state;
  if (state.phase !== 'surfacing' && state.phase !== 'operations') return state;
  const next = cloneState(state);
  const player = getActivePlayer(next);
  if (!player.shopRefreshReady) return state;

  player.shopRefreshReady = false;
  if (tier === 'basic') {
    next.basicDeck.unshift(...next.basicShop);
    next.basicShop = [];
  } else {
    next.advancedDeck.unshift(...next.advancedShop);
    next.advancedShop = [];
  }
  refillShops(next);

  addLog(
    next,
    player,
    state.phase === 'surfacing' ? 'surface' : 'ops',
    `put new cards into the ${tier} shop.`
  );
  next.version++;
  return next;
}

export function discardHandCardForCredits(
  state: DrillersState,
  cardUid: string
): DrillersState {
  if (state.finished || state.phase !== 'surfacing') return state;
  const next = cloneState(state);
  const player = getActivePlayer(next);
  const idx = player.hand.findIndex((c) => c.uid === cardUid);
  if (idx === -1) return state;

  const [card] = player.hand.splice(idx, 1);
  player.discard.push(card);
  player.credits += CGE_RULES.surfaceDiscardCardCredits;

  const def = getDrillerCardDef(card.defId);
  addLog(next, player, 'surface', `put away ${def.name} for ${amount(CGE_RULES.surfaceDiscardCardCredits, 'credit')}.`);
  next.version++;
  return next;
}

export function upgradeMechGauge(
  state: DrillersState,
  kind: 'fuel' | 'cargo'
): DrillersState {
  if (state.finished || state.phase !== 'surfacing') return state;
  const next = cloneState(state);
  const player = getActivePlayer(next);

  const level = kind === 'fuel' ? player.fuelCapLevel : player.cargoCapLevel;
  if (level >= 3) return state;
  const cost = UPGRADE_COSTS[level];
  if (player.credits < cost) return state;

  player.credits -= cost;
  if (kind === 'fuel') {
    player.fuelCapLevel += 1;
    player.fuel = getFuelCap(player);
    addLog(next, player, 'surface', `built a bigger tank for ${amount(cost, 'credit')}: it holds ${getFuelCap(player)} now.`, { deal: true });
  } else {
    player.cargoCapLevel += 1;
    addLog(next, player, 'surface', `built a bigger storage for ${amount(cost, 'credit')}: it holds ${getCargoCap(player)} ore now.`, { deal: true });
  }

  checkMilestones(next, player);
  next.version++;
  return next;
}

export type RepairZone = 'hand' | 'discard' | 'played' | 'top-deck';

export function repairCard(
  state: DrillersState,
  zone: RepairZone,
  cardUid: string,
  viaPaidSurface: boolean
): DrillersState {
  if (state.finished) return state;
  const next = cloneState(state);
  const player = getActivePlayer(next);

  let price = '';
  if (next.pool.repairs > 0) {
    next.pool.repairs -= 1;
  } else if (state.phase === 'surfacing' && viaPaidSurface) {
    if (next.pool.surfaceRepairedPaid || player.credits < CGE_RULES.surfacePaidRepairCost) {
      return state;
    }
    player.credits -= CGE_RULES.surfacePaidRepairCost;
    next.pool.surfaceRepairedPaid = true;
    price = ` for ${amount(CGE_RULES.surfacePaidRepairCost, 'credit')}`;
  } else {
    return state;
  }

  let removed: DrillerCardInstance | undefined;
  if (zone === 'hand') {
    const idx = player.hand.findIndex((c) => c.uid === cardUid);
    if (idx !== -1) [removed] = player.hand.splice(idx, 1);
  } else if (zone === 'discard') {
    const idx = player.discard.findIndex((c) => c.uid === cardUid);
    if (idx !== -1) [removed] = player.discard.splice(idx, 1);
  } else if (zone === 'played') {
    const idx = player.played.findIndex((c) => c.uid === cardUid);
    if (idx !== -1) [removed] = player.played.splice(idx, 1);
  } else if (zone === 'top-deck') {
    const top = getTopDeckCard(player);
    if (top && top.uid === cardUid) {
      removed = player.deck.pop();
    }
  }

  if (!removed) return state;

  const def = getDrillerCardDef(removed.defId);
  if (def.kind === 'damage') {
    next.damageSupply += 1;
  }

  const drewOne = zone === 'hand' && drawPlayerCards(next, player, 1) > 0;
  addLog(
    next,
    player,
    state.phase === 'surfacing' ? 'surface' : 'ops',
    `removed ${def.name} from the deck${price || ' for good'}${drewOne ? ' and drew a new card' : ''}.`
  );
  next.version++;
  return next;
}

export function finishOperations(state: DrillersState): DrillersState {
  if (state.finished || state.phase !== 'operations') return state;
  const next = cloneState(state);
  const player = getActivePlayer(next);

  next.pool.moves = 0;
  next.pool.drills = 0;

  if (player.floor === 0) {
    next.phase = 'surfacing';
    player.fuel = getFuelCap(player);
    player.dronesReady = player.dronesMax;
    next.pool.repairs += countPermanents(player, 'surface-repair-free');
    addLog(next, player, 'surface', 'stopped on the Surface: the tank is full, and all drones are back.');
  } else {
    next.phase = 'upkeep';
    next.holdUids = player.hand.length > 0 ? [player.hand[0].uid] : [];
  }

  next.version++;
  return next;
}

export function finishSurfacing(state: DrillersState): DrillersState {
  if (state.finished || state.phase !== 'surfacing') return state;
  const next = cloneState(state);
  const player = getActivePlayer(next);
  player.fuel = getFuelCap(player);
  next.phase = 'upkeep';
  next.holdUids = player.hand.length > 0 ? [player.hand[0].uid] : [];
  next.version++;
  return next;
}

export function toggleHoldCard(state: DrillersState, cardUid: string): DrillersState {
  if (state.finished || state.phase !== 'upkeep') return state;
  const next = cloneState(state);
  const player = getActivePlayer(next);
  if (!player.hand.some((c) => c.uid === cardUid)) return state;

  if (next.holdUids.includes(cardUid)) {
    next.holdUids = next.holdUids.filter((u) => u !== cardUid);
  } else {
    const newCount = next.holdUids.length + 1;
    const cost = getHoldFuelCost(player, newCount);
    if (cost > player.fuel) return state;
    next.holdUids.push(cardUid);
  }

  next.version++;
  return next;
}

export function calculateFinalScores(state: DrillersState): DrillerScoreBreakdown[] {
  return state.players
    .map((p): DrillerScoreBreakdown => {
      const tilesVP = p.progressTiles.reduce(
        (s, t) => s + Math.max(0, t.vp - (t.exhausted ? CGE_RULES.batteryExhaustVpPenalty : 0)),
        0
      );
      const milestonesVP = state.milestones
        .filter((m) => m.claimedByPlayerId === p.id)
        .reduce((s, m) => s + (MILESTONE_BY_ID[m.id]?.vp ?? 0), 0);

      if (p.isCorpBot) {
        const cargoVP = p.botMineralsVP;
        return {
          playerId: p.id,
          name: p.name,
          mechId: p.mechId,
          isCorpBot: true,
          tilesVP,
          creditsVP: 0,
          cargoVP,
          milestonesVP,
          upgradesVP: 0,
          shopRefreshVP: 0,
          cardsVP: 0,
          damagePenalty: 0,
          strandedPenalty: 0,
          remainingCredits: 0,
          remainingFuel: 0,
          totalVP: tilesVP + cargoVP + milestonesVP,
        };
      }

      const creditsVP = Math.floor(p.credits / CGE_RULES.creditsPerEndgameVP);

      let cargoVP = 0;
      for (const m of p.cargo) cargoVP += MINERAL_INFO[m].vp;
      for (const m of p.overflow) cargoVP += MINERAL_INFO[m].vp;
      for (const m of MINERAL_ORDER) {
        cargoVP += (p.market?.[m] ?? 0) * MINERAL_INFO[m].vp;
      }

      const upgradesVP = UPGRADE_VPS[p.fuelCapLevel] + UPGRADE_VPS[p.cargoCapLevel];
      const shopRefreshVP = p.shopRefreshReady ? CGE_RULES.unusedShopRefreshVP : 0;

      const allCards = [...p.deck, ...p.hand, ...p.played, ...p.discard, ...p.permanents];
      let cardsVP = 0;
      let damagePenalty = 0;
      for (const c of allCards) {
        const def = getDrillerCardDef(c.defId);
        if (def.vp < 0) damagePenalty += def.vp;
        else cardsVP += def.vp;
      }

      const strandedPenalty = p.floor === 0 ? 0 : -getFloorPenalty(state, p.floor);

      const totalVP =
        tilesVP +
        creditsVP +
        cargoVP +
        milestonesVP +
        upgradesVP +
        shopRefreshVP +
        cardsVP +
        damagePenalty +
        strandedPenalty;

      return {
        playerId: p.id,
        name: p.name,
        mechId: p.mechId,
        isCorpBot: false,
        tilesVP,
        creditsVP,
        cargoVP,
        milestonesVP,
        upgradesVP,
        shopRefreshVP,
        cardsVP,
        damagePenalty,
        strandedPenalty,
        remainingCredits: p.credits,
        remainingFuel: p.fuel,
        totalVP,
      };
    })
    .sort(
      (a, b) =>
        b.totalVP - a.totalVP ||
        b.remainingCredits - a.remainingCredits ||
        b.remainingFuel - a.remainingFuel
    );
}

/** The computer moves a seat while its person is away, also in the middle of a turn. Or the person is back. */
export function setStandIn(state: DrillersState, playerId: string, on: boolean): DrillersState {
  const seat = state.players.find((p) => p.id === playerId);
  if (state.finished || !seat || (on ? seat.isAI : !seat.standIn)) return state;
  const next = cloneState(state);
  const player = next.players.find((p) => p.id === playerId)!;
  player.isAI = on;
  if (on) player.standIn = true;
  else delete player.standIn;
  addLog(next, player, 'system', on ? 'went away. The computer took over.' : 'came back to the table.', { by: 'seat' });
  next.version++;
  return next;
}

/** Somebody who came late plays a computer player's digger from now on. */
export function takeOver(state: DrillersState, playerId: string, name: string): DrillersState {
  const seat = state.players.find((p) => p.id === playerId);
  if (state.finished || !seat?.isAI || seat.isCorpBot) return state;
  const next = cloneState(state);
  const player = next.players.find((p) => p.id === playerId)!;
  const others = next.players.filter((p) => p !== player).map((p) => p.name);
  player.name = distinctNames([...others, name.trim() || seat.name]).pop()!;
  player.isAI = false;
  delete player.standIn;
  addLog(next, player, 'system', `took over from ${seat.name}.`, { by: 'seat' });
  next.version++;
  return next;
}

export function advanceToNextPlayer(state: DrillersState): void {
  if (state.finalTurnsRemaining !== null) {
    if (state.finalTurnsRemaining <= 0) {
      state.finished = true;
      state.scores = calculateFinalScores(state);
      if (
        state.scores.length === 2 &&
        state.scores[0].totalVP === state.scores[1].totalVP &&
        state.scores.some((s) => s.isCorpBot)
      ) {
        const bot = state.scores.find((s) => s.isCorpBot)!;
        state.winnerId = bot.playerId;
      } else {
        state.winnerId = state.scores[0]?.playerId ?? null;
      }
      const winner = state.scores.find((s) => s.playerId === state.winnerId);
      if (winner) addLog(state, null, 'system', `The mine is closed. ${winner.name} won with ${amount(winner.totalVP, 'point')}.`);
      return;
    }
    state.finalTurnsRemaining -= 1;
  }

  state.activePlayerIndex = (state.activePlayerIndex + 1) % state.players.length;
  if (state.activePlayerIndex === 0) {
    state.round += 1;
  }
  state.turn += 1;
  beginPlayerTurn(state);
}

export function completeUpkeep(state: DrillersState, explicitHoldUids?: string[]): DrillersState {
  if (state.finished || state.phase !== 'upkeep') return state;
  const next = cloneState(state);
  const player = getActivePlayer(next);

  const chosenHold = explicitHoldUids ?? next.holdUids;
  const validHold = chosenHold.filter((uid) => player.hand.some((c) => c.uid === uid));
  const holdCost = getHoldFuelCost(player, validHold.length);
  const actualHold = holdCost <= player.fuel ? validHold : validHold.slice(0, getFreeHoldLimit(player));
  const actualCost = getHoldFuelCost(player, actualHold.length);

  player.fuel -= actualCost;

  const holdSet = new Set(actualHold);
  const kept: DrillerCardInstance[] = [];
  for (const c of player.hand) {
    if (holdSet.has(c.uid)) kept.push(c);
    else player.discard.push(c);
  }
  for (const c of player.played) {
    player.discard.push(c);
  }
  player.hand = [...kept];
  player.played = [];

  refillShops(next);
  const drawn = drawPlayerCards(next, player, 3);

  addLog(
    next,
    player,
    'ops',
    `ended the turn: kept ${kept.length === 0 ? 'no card' : amount(kept.length, 'card')}${actualCost > 0 ? ` for ${amount(actualCost, 'fuel')}` : ''} and drew ${drawn}.`
  );

  advanceToNextPlayer(next);
  next.version++;
  return next;
}
