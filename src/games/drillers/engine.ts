import { generateCryptoSeed, nextStateRandom, resolveGameSeed, shuffleArray } from '../../hub/random';
import {
  buildMineFloors,
  CARGO_CAP_LEVELS,
  DRILLER_CARDS,
  FUEL_CAP_LEVELS,
  getDrillerCardDef,
  MECH_BY_ID,
  MILESTONES,
  MINERAL_INFO,
  UPGRADE_COSTS,
  UPGRADE_VPS,
} from './data';
import type {
  DrillerCardInstance,
  DrillerLogEntry,
  DrillerPlayer,
  DrillerScoreBreakdown,
  DrillersState,
  DrillerSettings,
  MechId,
  MineralType,
} from './types';

function cloneState(state: DrillersState): DrillersState {
  return JSON.parse(JSON.stringify(state)) as DrillersState;
}

export function getActivePlayer(state: DrillersState): DrillerPlayer {
  return state.players[state.activePlayerIndex];
}

export function getFuelCap(player: DrillerPlayer): number {
  const mechBonus = player.mechId === 'strider' ? 1 : 0;
  return FUEL_CAP_LEVELS[Math.min(3, player.fuelCapLevel)] + mechBonus;
}

export function getCargoCap(player: DrillerPlayer): number {
  const mechBonus = player.mechId === 'hauler' ? 1 : 0;
  return CARGO_CAP_LEVELS[Math.min(3, player.cargoCapLevel)] + mechBonus;
}

export function hasPermanent(
  player: DrillerPlayer,
  tag: NonNullable<ReturnType<typeof getDrillerCardDef>['effect']['passiveTag']>
): boolean {
  return player.permanents.some((c) => getDrillerCardDef(c.defId).effect.passiveTag === tag);
}

export function getFreeHoldLimit(player: DrillerPlayer): number {
  return hasPermanent(player, 'cheap-hold') ? 2 : 1;
}

export function getHoldFuelCost(player: DrillerPlayer, holdCount: number): number {
  return Math.max(0, holdCount - getFreeHoldLimit(player));
}

export function getTopDeckCard(player: DrillerPlayer): DrillerCardInstance | null {
  return player.deck.length > 0 ? player.deck[player.deck.length - 1] : null;
}

export function getMineralSellPrice(player: DrillerPlayer, mineral: MineralType): number {
  const bonus = hasPermanent(player, 'sell-bonus-1') ? 1 : 0;
  return MINERAL_INFO[mineral].credits + bonus;
}

export function getProgressUsage(player: DrillerPlayer): number {
  return player.progressTiles.length + player.overflow.length;
}

function addLog(
  state: DrillersState,
  playerName: string,
  category: DrillerLogEntry['category'],
  text: string
): void {
  state.log.unshift({
    id: state.nextLogId++,
    turn: state.turn,
    playerName,
    category,
    text,
  });
  if (state.log.length > 140) {
    state.log.length = 140;
  }
}

function makeCard(state: DrillersState, defId: string): DrillerCardInstance {
  return { uid: `d-${state.nextUid++}`, defId };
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

function refillShops(state: DrillersState): void {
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
  for (const ms of state.milestones) {
    if (ms.claimedByPlayerId !== null) continue;
    let achieved = false;
    if (ms.id === 'ms-deep-pioneer' && player.deepestFloorReached >= 4) achieved = true;
    if (ms.id === 'ms-barrier-breaker' && player.barriersBroken >= 2) achieved = true;
    if (ms.id === 'ms-gem-baron' && player.rubiesOrEmeraldsCollected >= 2) achieved = true;
    if (ms.id === 'ms-max-rig' && player.fuelCapLevel + player.cargoCapLevel >= 3) achieved = true;

    if (achieved) {
      ms.claimedByPlayerId = player.id;
      const def = MILESTONES.find((m) => m.id === ms.id)!;
      addLog(
        state,
        player.name,
        'milestone',
        `🏆 ${player.name} claims Milestone "${def.name}" (+${def.vp} VP)!`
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
    // Every OTHER player gets one final turn after this turn finishes
    state.finalTurnsRemaining = state.players.length - 1;
    addLog(
      state,
      'MINE CONTROL',
      'system',
      allTilesCleared
        ? `⚠️ All corridors & barriers excavated! Collapse sequence started — final round!`
        : `⚠️ ${player.name} filled their Progress Track! Collapse sequence started — final round!`
    );
  }
}

function buildStarterDeck(state: DrillersState): DrillerCardInstance[] {
  // Official 8-card starting deck: 7 starter mech cards + 1 Damage card
  const ids = [
    'start-thruster',
    'start-thruster',
    'start-auger',
    'start-auger',
    'start-cell',
    'start-cell',
    'start-clunker',
    'card-damage',
  ];
  return shuffleArray(ids.map((id) => makeCard(state, id)), () => nextStateRandom(state));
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
    // Solo mode automatically adds MAYDAY Corporate Bot!
    const usedMechs = new Set(configs.map((c) => c.mechId));
    const botMech = (['titan', 'strider', 'hauler', 'vector'] as MechId[]).find(
      (m) => !usedMechs.has(m)
    ) ?? 'vector';
    configs.push({
      id: 'corp-bot',
      name: 'MAYDAY Corp Bot',
      mechId: botMech,
      isAI: true,
      isCorpBot: true,
    });
  }

  const defaultTrackLen = configs.length <= 2 ? 10 : 8;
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
    damageSupply: 16,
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

  // Build Basic & Advanced shop decks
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

  // Initialize players
  for (const cfg of configs) {
    const mech = MECH_BY_ID[cfg.mechId];
    const player: DrillerPlayer = {
      id: cfg.id,
      name: cfg.name.trim() || mech.name,
      mechId: cfg.mechId,
      color: mech.color,
      isAI: Boolean(cfg.isAI),
      isCorpBot: Boolean(cfg.isCorpBot),
      floor: 0,
      fuel: mech.startFuelCap,
      fuelCapLevel: 0,
      cargoCapLevel: 0,
      credits: 2,
      cargo: [],
      overflow: [],
      progressTiles: [],
      dronesReady: 3,
      dronesMax: 3,
      deck: cfg.isCorpBot ? [] : buildStarterDeck(state),
      hand: [],
      played: [],
      discard: [],
      permanents: [],
      torsoUsedThisTurn: false,
      freeMoveUpUsedThisTurn: false,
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

  addLog(
    state,
    'MINE CONTROL',
    'system',
    `Descent initialized! ${state.players.length} rigs ready on the Surface. Progress Track target: ${settings.progressTrackLength} tiles.`
  );

  return state;
}

function beginPlayerTurn(state: DrillersState): void {
  const player = getActivePlayer(state);
  state.phase = 'operations';
  state.holdUids = [];
  player.torsoUsedThisTurn = false;
  player.freeMoveUpUsedThisTurn = false;

  const deepDrillBonus = player.floor >= 3 && hasPermanent(player, 'extra-drill-deep') ? 1 : 0;

  state.pool = {
    moves: 0,
    drills: deepDrillBonus,
    repairs: 0,
    remoteSells: 0,
    surfaceRepairedPaid: false,
    surfaceFreeRepairUsed: false,
  };

  if (deepDrillBonus > 0) {
    addLog(state, player.name, 'ops', `Thermal Lance Rig active on Floor ${player.floor} → +1 bonus Drill.`);
  }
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

  const cap = getFuelCap(player);
  const before = player.fuel;
  player.fuel = Math.min(cap, player.fuel + def.burnFuel);
  const gained = player.fuel - before;

  addLog(
    next,
    player.name,
    'ops',
    `Burns ${def.name} for +${gained} Fuel (${player.fuel}/${cap}).`
  );
  next.version++;
  return next;
}

export function playCardForEffect(state: DrillersState, cardUid: string): DrillersState {
  if (state.finished || state.phase !== 'operations') return state;
  const next = cloneState(state);
  const player = getActivePlayer(next);
  const idx = player.hand.findIndex((c) => c.uid === cardUid);
  if (idx === -1) return state;

  const def = getDrillerCardDef(player.hand[idx].defId);
  if (player.fuel < def.fuelCost) return state;

  const [card] = player.hand.splice(idx, 1);
  player.played.push(card);
  player.fuel -= def.fuelCost;

  const eff = def.effect;
  const notes: string[] = [];
  if (eff.fuelGain) {
    const cap = getFuelCap(player);
    player.fuel = Math.min(cap, player.fuel + eff.fuelGain);
    notes.push(`+${eff.fuelGain} Fuel`);
  }
  if (eff.moves) {
    next.pool.moves += eff.moves;
    notes.push(`+${eff.moves} Move`);
  }
  if (eff.drills) {
    next.pool.drills += eff.drills;
    notes.push(`+${eff.drills} Drill`);
  }
  if (eff.credits) {
    player.credits += eff.credits;
    notes.push(`+${eff.credits} Cr`);
  }
  if (eff.repair) {
    next.pool.repairs += eff.repair;
    notes.push(`+${eff.repair} Repair`);
  }
  if (eff.remoteSell) {
    next.pool.remoteSells += 1;
    notes.push('Remote Sell');
  }
  if (eff.rechargeDrone && player.dronesReady < player.dronesMax) {
    player.dronesReady += 1;
    notes.push('+1 Drone Ready');
  }
  if (eff.draw) {
    const drawn = drawPlayerCards(next, player, eff.draw);
    if (drawn > 0) notes.push(`Draw ${drawn}`);
  }

  addLog(
    next,
    player.name,
    'ops',
    `Plays ${def.name}${def.fuelCost > 0 ? ` (-${def.fuelCost} Fuel)` : ''} → ${notes.join(', ')}.`
  );
  next.version++;
  return next;
}

export function takeEmergencyDamage(state: DrillersState): DrillersState {
  if (state.finished || state.phase !== 'operations') return state;
  const next = cloneState(state);
  const player = getActivePlayer(next);
  const cap = getFuelCap(player);
  if (player.fuel >= cap) return state;

  if (next.damageSupply > 0) {
    next.damageSupply -= 1;
    player.discard.push(makeCard(next, 'card-damage'));
  } else {
    // Official penalty when damage stack runs out: strip most valuable mineral from deepest revealed floor
    const revealedFloors = [...next.floors].filter((f) => f.revealed && f.minerals.length > 0).reverse();
    if (revealedFloors.length > 0) {
      revealedFloors[0].minerals.pop();
    }
  }

  player.fuel = Math.min(cap, player.fuel + 2);
  addLog(
    next,
    player.name,
    'ops',
    `⚠️ Emergency Overdrive! Takes 1 Hull Damage (-2 VP) for +2 Fuel (${player.fuel}/${cap}).`
  );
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
    next.pool.drills += 2;
    addLog(next, player.name, 'ops', `TITAN-IV Rotary Overbore (-1 Fuel) → +2 Drills.`);
  } else if (player.mechId === 'strider') {
    next.pool.moves += 1;
    addLog(next, player.name, 'ops', `STRIDER-X Boost Jets → +1 free Move.`);
  } else if (player.mechId === 'hauler') {
    if (player.floor < 2) return state;
    player.credits += 1;
    addLog(next, player.name, 'ops', `HAULER-9 Bulk Sorter (Floor ${player.floor}) → +1 Credit.`);
  } else if (player.mechId === 'vector') {
    if (player.fuel < 1) return state;
    player.fuel -= 1;
    next.pool.drills += 1;
    next.pool.moves += 1;
    addLog(next, player.name, 'ops', `VECTOR-7 Drone Uplink (-1 Fuel) → +1 Drill, +1 Move.`);
  }

  player.torsoUsedThisTurn = true;
  next.version++;
  return next;
}

export function activateFreeMoveUp(state: DrillersState): DrillersState {
  if (state.finished || state.phase !== 'operations') return state;
  const next = cloneState(state);
  const player = getActivePlayer(next);
  if (player.floor <= 0 || player.freeMoveUpUsedThisTurn || !hasPermanent(player, 'free-move-up')) {
    return state;
  }

  player.floor -= 1;
  player.freeMoveUpUsedThisTurn = true;
  addLog(
    next,
    player.name,
    'mine',
    `Mag-Lev Ascent Winch pulls ${player.name} up to ${player.floor === 0 ? 'the Surface' : `Floor ${player.floor}`}.`
  );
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
  player.floor = targetFloor;
  if (targetFloor > player.deepestFloorReached) {
    player.deepestFloorReached = targetFloor;
  }

  addLog(
    next,
    player.name,
    'mine',
    `Moves ${direction} to ${targetFloor === 0 ? 'Surface (Floor 0)' : `Floor ${targetFloor} (${next.floors[targetFloor - 1].name})`}.`
  );
  checkMilestones(next, player);
  next.version++;
  return next;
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
  floor.minerals.push(...corridor.spawnsMinerals);
  player.progressTiles.push({
    id: corridor.id,
    name: corridor.name,
    kind: 'corridor',
    floor: floorLevel,
    vp: corridor.vp,
  });

  const extras: string[] = [];
  if (corridor.bonusCredits) {
    player.credits += corridor.bonusCredits;
    extras.push(`+${corridor.bonusCredits} Cr`);
  }
  if (corridor.bonusFuel) {
    const cap = getFuelCap(player);
    player.fuel = Math.min(cap, player.fuel + corridor.bonusFuel);
    extras.push(`+${corridor.bonusFuel} Fuel`);
  }
  if (corridor.bonusRepair) {
    next.pool.repairs += corridor.bonusRepair;
    extras.push(`+${corridor.bonusRepair} Repair`);
  }
  if (corridor.bonusDraw) {
    const d = drawPlayerCards(next, player, corridor.bonusDraw);
    if (d > 0) extras.push(`Draw ${d}`);
  }

  addLog(
    next,
    player.name,
    'mine',
    `⛏️ Excavates "${corridor.name}" (Floor ${floorLevel}, +${corridor.vp} VP${extras.length ? `, ${extras.join(', ')}` : ''}) → spawns ${corridor.spawnsMinerals.map((m) => MINERAL_INFO[m].name).join(' + ')}.`
  );
  checkMilestones(next, player);
  checkEndgameTrigger(next, player);
  next.version++;
  return next;
}

export function breakBarrier(state: DrillersState, targetFloorLevel: number): DrillersState {
  if (state.finished || state.phase !== 'operations') return state;
  const next = cloneState(state);
  const player = getActivePlayer(next);
  // Must stand on the floor directly above the barrier
  if (player.floor !== targetFloorLevel - 1) return state;

  const floor = next.floors[targetFloorLevel - 1];
  if (!floor || floor.revealed || !floor.barrier || floor.barrier.broken) return state;
  if (next.pool.drills < floor.barrier.drillCost) return state;

  next.pool.drills -= floor.barrier.drillCost;
  floor.barrier.broken = true;
  floor.revealed = true;
  player.floor = targetFloorLevel;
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
  });

  if (floor.barrier.bonusCredits) {
    player.credits += floor.barrier.bonusCredits;
  }

  if (floor.barrier.expandsAdvancedShop && !next.advancedShopExpanded) {
    next.advancedShopExpanded = true;
    refillShops(next);
    addLog(
      next,
      'MINE CONTROL',
      'system',
      `🔓 Floor 4 breached! Advanced Shop permanently expands to 5 slots!`
    );
  }

  addLog(
    next,
    player.name,
    'mine',
    `💥 Smashes ${floor.barrier.name} (+${floor.barrier.vp} VP) and drops into Floor ${targetFloorLevel}: ${floor.name}!`
  );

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

  const floor = next.floors[floorLevel - 1];
  if (!floor || !floor.revealed || mineralIndex < 0 || mineralIndex >= floor.minerals.length) {
    return state;
  }

  const [mineral] = floor.minerals.splice(mineralIndex, 1);
  next.pool.drills -= 1;

  const cap = getCargoCap(player);
  let overflowed = false;
  if (player.cargo.length < cap) {
    player.cargo.push(mineral);
  } else {
    player.overflow.push(mineral);
    overflowed = true;
  }

  if (mineral === 'ruby') {
    player.rubiesOrEmeraldsCollected += 2; // 1 Ruby satisfies Gem Baron immediately
  } else if (mineral === 'emerald') {
    player.rubiesOrEmeraldsCollected += 1;
  }

  addLog(
    next,
    player.name,
    'mine',
    `Extracts ${MINERAL_INFO[mineral].name}${overflowed ? ' (into OVERFLOW — shortens Progress Track!)' : ''}.`
  );

  checkMilestones(next, player);
  checkEndgameTrigger(next, player);
  next.version++;
  return next;
}

function triggerDroneFuelBonus(player: DrillerPlayer): boolean {
  if (hasPermanent(player, 'drone-fuel-1')) {
    const cap = getFuelCap(player);
    if (player.fuel < cap) {
      player.fuel = Math.min(cap, player.fuel + 1);
      return true;
    }
  }
  return false;
}

export function sellMineral(
  state: DrillersState,
  mineralIndex: number,
  fromOverflow: boolean,
  viaDroneOrRemote: boolean
): DrillersState {
  if (state.finished) return state;
  const next = cloneState(state);
  const player = getActivePlayer(next);

  const list = fromOverflow ? player.overflow : player.cargo;
  if (mineralIndex < 0 || mineralIndex >= list.length) return state;

  let usedLabel = 'Surface Market';
  if (state.phase === 'surfacing') {
    // Free unlimited selling on surface
  } else if (state.phase === 'operations' && viaDroneOrRemote) {
    if (next.pool.remoteSells > 0) {
      next.pool.remoteSells -= 1;
      usedLabel = 'Ore Chute';
    } else if (player.dronesReady > 0) {
      player.dronesReady -= 1;
      usedLabel = 'Logistics Drone';
      triggerDroneFuelBonus(player);
    } else {
      return state;
    }
  } else {
    return state;
  }

  const [mineral] = list.splice(mineralIndex, 1);
  const price = getMineralSellPrice(player, mineral);
  player.credits += price;

  addLog(
    next,
    player.name,
    state.phase === 'surfacing' ? 'surface' : 'ops',
    `Sells ${MINERAL_INFO[mineral].name} via ${usedLabel} for +${price} Credits.`
  );
  next.version++;
  return next;
}

export function sellAllMineralsOnSurface(state: DrillersState): DrillersState {
  if (state.finished || state.phase !== 'surfacing') return state;
  const next = cloneState(state);
  const player = getActivePlayer(next);
  const totalCount = player.cargo.length + player.overflow.length;
  if (totalCount === 0) return state;

  let earned = 0;
  for (const m of [...player.cargo, ...player.overflow]) {
    earned += getMineralSellPrice(player, m);
  }
  player.cargo = [];
  player.overflow = [];
  player.credits += earned;

  addLog(
    next,
    player.name,
    'surface',
    `Sells all ${totalCount} minerals on the Surface for +${earned} Credits.`
  );
  next.version++;
  return next;
}

export function buyShopCard(
  state: DrillersState,
  tier: 'basic' | 'advanced',
  cardUid: string,
  viaDrone: boolean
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

  player.credits -= def.cost;
  if (state.phase === 'operations') {
    player.dronesReady -= 1;
    triggerDroneFuelBonus(player);
  }

  const [bought] = shop.splice(idx, 1);
  if (def.kind === 'permanent') {
    player.permanents.push(bought);
  } else {
    // Official CGE rule: purchased Action cards go directly ON TOP of your Draw Deck!
    player.deck.push(bought);
  }

  addLog(
    next,
    player.name,
    state.phase === 'surfacing' ? 'surface' : 'ops',
    `Buys ${def.name} (${def.cost} Cr${state.phase === 'operations' ? ', Drone' : ''}) → ${def.kind === 'permanent' ? 'installed on Console' : 'placed on TOP of Deck!'}.`
  );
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
    addLog(
      next,
      player.name,
      'surface',
      `Upgrades Fuel Tank to Capacity ${getFuelCap(player)} (${cost} Cr).`
    );
  } else {
    player.cargoCapLevel += 1;
    addLog(
      next,
      player.name,
      'surface',
      `Upgrades Cargo Hold to Capacity ${getCargoCap(player)} (${cost} Cr).`
    );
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
  viaDroneOrPaid: boolean
): DrillersState {
  if (state.finished) return state;
  const next = cloneState(state);
  const player = getActivePlayer(next);

  let modeLabel = 'Repair action';
  if (next.pool.repairs > 0) {
    next.pool.repairs -= 1;
  } else if (state.phase === 'surfacing' && viaDroneOrPaid) {
    if (next.pool.surfaceRepairedPaid || player.credits < 2) return state;
    player.credits -= 2;
    next.pool.surfaceRepairedPaid = true;
    modeLabel = 'Surface Bay (2 Cr)';
  } else if (state.phase === 'operations' && viaDroneOrPaid && player.dronesReady > 0) {
    player.dronesReady -= 1;
    modeLabel = 'Repair Drone';
    triggerDroneFuelBonus(player);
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

  addLog(
    next,
    player.name,
    state.phase === 'surfacing' ? 'surface' : 'ops',
    `🔧 Repairs & removes ${def.name} from ${zone} (${modeLabel}).`
  );
  next.version++;
  return next;
}

export function finishOperations(state: DrillersState): DrillersState {
  if (state.finished || state.phase !== 'operations') return state;
  const next = cloneState(state);
  const player = getActivePlayer(next);

  if (player.floor === 0) {
    next.phase = 'surfacing';
    const cap = getFuelCap(player);
    player.fuel = cap;
    player.dronesReady = player.dronesMax;
    if (hasPermanent(player, 'surface-repair-free')) {
      next.pool.repairs += 1;
    }
    addLog(
      next,
      player.name,
      'surface',
      `Surfaces! Fuel tank refilled (${cap}/${cap}) & all ${player.dronesMax} Drones recharged.`
    );
  } else {
    next.phase = 'upkeep';
    // Auto-preselect 1 free hold card if player has any unplayed cards in hand
    next.holdUids = player.hand.length > 0 ? [player.hand[0].uid] : [];
  }

  next.version++;
  return next;
}

export function finishSurfacing(state: DrillersState): DrillersState {
  if (state.finished || state.phase !== 'surfacing') return state;
  const next = cloneState(state);
  const player = getActivePlayer(next);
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
      const tilesVP = p.progressTiles.reduce((s, t) => s + t.vp, 0);
      const milestonesVP = state.milestones
        .filter((m) => m.claimedByPlayerId === p.id)
        .reduce((s, m) => s + (MILESTONES.find((def) => def.id === m.id)?.vp ?? 0), 0);

      if (p.isCorpBot) {
        // Official CGE Solo Corp Bot scoring: ONLY minerals + mine tiles + milestones (no stranding/damage penalties!)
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
          cardsVP: 0,
          damagePenalty: 0,
          strandedPenalty: 0,
          totalVP: tilesVP + cargoVP + milestonesVP,
        };
      }

      const creditsVP = Math.floor(p.credits / 2);
      const allCargo = [...p.cargo, ...p.overflow];
      const rawCargoCredits = allCargo.reduce((s, m) => s + MINERAL_INFO[m].credits, 0);
      // Unsold cargo scores full credit-to-VP rate if surfaced, half if stranded underground
      const cargoVP = p.floor === 0 ? Math.floor(rawCargoCredits / 2) : Math.floor(rawCargoCredits / 4);
      const upgradesVP = UPGRADE_VPS[p.fuelCapLevel] + UPGRADE_VPS[p.cargoCapLevel];

      const allCards = [...p.deck, ...p.hand, ...p.played, ...p.discard, ...p.permanents];
      let cardsVP = 0;
      let damagePenalty = 0;
      for (const c of allCards) {
        const def = getDrillerCardDef(c.defId);
        if (def.vp < 0) {
          damagePenalty += def.vp;
        } else {
          cardsVP += def.vp;
        }
      }

      const strandedPenalty = p.floor > 0 ? -3 : 0;
      const totalVP =
        tilesVP +
        creditsVP +
        cargoVP +
        milestonesVP +
        upgradesVP +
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
        cardsVP,
        damagePenalty,
        strandedPenalty,
        totalVP,
      };
    })
    .sort((a, b) => b.totalVP - a.totalVP);
}

export function advanceToNextPlayer(state: DrillersState): void {
  // Check if final turns countdown has finished
  if (state.finalTurnsRemaining !== null) {
    if (state.finalTurnsRemaining <= 0) {
      state.finished = true;
      state.scores = calculateFinalScores(state);
      // In solo mode, tie goes to Corp Bot (official CGE rule: human must score strictly higher!)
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
      addLog(
        state,
        'MINE CONTROL',
        'system',
        `🏁 Expedition Complete! Winner: ${state.scores.find((s) => s.playerId === state.winnerId)?.name ?? 'Unknown'} (${state.scores[0]?.totalVP ?? 0} VP)!`
      );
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

  // Discard unheld hand cards & all played cards
  const holdSet = new Set(actualHold);
  const kept: DrillerCardInstance[] = [];
  for (const c of player.hand) {
    if (holdSet.has(c.uid)) kept.push(c);
    else player.discard.push(c);
  }
  for (const c of player.played) {
    player.discard.push(c);
  }
  player.hand = kept;
  player.played = [];

  // Refill shops & draw 3 fresh cards
  refillShops(next);
  drawPlayerCards(next, player, 3);

  addLog(
    next,
    player.name,
    'ops',
    `Upkeep complete: kept ${kept.length} card${kept.length === 1 ? '' : 's'}${actualCost > 0 ? ` (-${actualCost} Fuel)` : ''}, drew 3.`
  );

  advanceToNextPlayer(next);
  next.version++;
  return next;
}
