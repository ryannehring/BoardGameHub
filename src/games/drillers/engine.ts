import { generateCryptoSeed, nextStateRandom, resolveGameSeed, shuffleArray } from '../../hub/random';
import {
  buildMineFloors,
  CARGO_CAP_LEVELS,
  CGE_RULES,
  DRILLER_CARDS,
  FLOOR_STRANDED_PENALTY,
  FUEL_CAP_LEVELS,
  getDrillerCardDef,
  MECH_BY_ID,
  MILESTONES,
  MINERAL_INFO,
  MINERAL_ORDER,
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
  const info = MINERAL_INFO[mineral];
  const bonus = hasPermanent(player, 'sell-bonus-1') ? 1 : 0;
  const filled = player.market?.[mineral] ?? 0;
  const base = filled < info.marketSlots.length ? info.marketSlots[filled] : info.overflowCredits;
  return base + bonus;
}

export function getAvailableBatteryTiles(player: DrillerPlayer): ProgressTile[] {
  return player.progressTiles.filter((t) => t.hasBattery && !t.exhausted);
}

export function getProgressUsage(player: DrillerPlayer): number {
  return player.progressTiles.length + player.overflow.length;
}

function normalizeSecondPersonLog(playerName: string, text: string): string {
  if (playerName !== 'You') return text;
  const verbs: Array<[RegExp, string]> = [
    [/^Plays\b/, 'Play'],
    [/^Sells\b/, 'Sell'],
    [/^Moves\b/, 'Move'],
    [/^Collects\b/, 'Collect'],
    [/^Excavates\b/, 'Excavate'],
    [/^Smashes\b/, 'Smash'],
    [/^Repairs\b/, 'Repair'],
    [/^Buys\b/, 'Buy'],
    [/^Upgrades\b/, 'Upgrade'],
    [/^⛏️ Excavates\b/, '⛏️ Excavate'],
    [/^💥 Smashes\b/, '💥 Smash'],
    [/^🔧 Repairs\b/, '🔧 Repair'],
    [/\band moves free\b/, 'and move free'],
    [/\bTakes 1 Damage\b/, 'Take 1 Damage'],
    [/\bYou crosses\b/, 'You cross'],
  ];
  let out = text;
  for (const [rx, rep] of verbs) {
    out = out.replace(rx, rep);
  }
  return out;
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
    text: normalizeSecondPersonLog(playerName, text),
  });
  if (state.log.length > 140) {
    state.log.length = 140;
  }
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
  const progress = getProgressUsage(player);
  for (const ms of state.milestones) {
    if (ms.claimedByPlayerId !== null) continue;
    const def = MILESTONES.find((m) => m.id === ms.id);
    if (!def) continue;

    const achieved =
      def.progressThreshold !== undefined
        ? progress >= def.progressThreshold
        : (ms.id === 'ms-deep-pioneer' && player.deepestFloorReached >= 4) ||
          (ms.id === 'ms-barrier-breaker' && player.barriersBroken >= 2) ||
          (ms.id === 'ms-gem-baron' && player.rubiesOrEmeraldsCollected >= 2) ||
          (ms.id === 'ms-max-rig' && player.fuelCapLevel + player.cargoCapLevel >= 3);

    if (achieved) {
      ms.claimedByPlayerId = player.id;
      const catchUp = def.otherPlayersCredits ?? 0;
      if (catchUp > 0) {
        for (const other of state.players) {
          if (other.id !== player.id && !other.isCorpBot) {
            other.credits += catchUp;
          }
        }
      }
      addLog(
        state,
        player.name,
        'milestone',
        `🏆 ${player.name} crosses "${def.name}" (+${def.vp} VP${catchUp > 0 ? `; other drillers gain +${catchUp} Cr` : ''})!`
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
      'MINE CONTROL',
      'system',
      allTilesCleared
        ? `⚠️ All corridors & barriers excavated! Final round triggered!`
        : `⚠️ ${player.name}'s Progress Track met their Overflow threshold! Final round triggered!`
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
      name: 'MAYDAY Corp Bot',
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
      freeMoveUpUsedThisTurn: false,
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

  addLog(
    state,
    'MINE CONTROL',
    'system',
    `Descent initialized! ${state.players.length} rigs on Surface (10/10 Fuel, TORSO drawn, top deck visible on card stand).`
  );

  return state;
}

function beginPlayerTurn(state: DrillersState): void {
  const player = getActivePlayer(state);
  state.phase = 'operations';
  state.holdUids = [];
  player.torsoUsedThisTurn = false;
  player.freeMoveUpUsedThisTurn = false;
  player.overdriveUsedThisTurn = false;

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

export function convertFuelToMove(state: DrillersState): DrillersState {
  if (state.finished || state.phase !== 'operations') return state;
  const next = cloneState(state);
  const player = getActivePlayer(next);
  if (player.fuel < CGE_RULES.defaultMoveFuelCost) return state;

  player.fuel -= CGE_RULES.defaultMoveFuelCost;
  next.pool.moves += 1;
  addLog(next, player.name, 'ops', `Default Function (-${CGE_RULES.defaultMoveFuelCost} Fuel) → +1 Move.`);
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
  addLog(next, player.name, 'ops', `Default Function (-${CGE_RULES.defaultDrillFuelCost} Fuel) → +1 Drill.`);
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

  const cap = getFuelCap(player);
  const before = player.fuel;
  player.fuel = Math.min(cap, player.fuel + def.burnFuel);
  const gained = player.fuel - before;

  addLog(
    next,
    player.name,
    'ops',
    `Plays ${def.name} for Fuel → +${gained} Fuel (${player.fuel}/${cap}).`
  );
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
    const [shunted] = player.cargo.splice(overflowCargoIndex, 1);
    player.overflow.push(shunted);
  } else if (player.fuel < def.fuelCost) {
    return state;
  }

  const [card] = player.hand.splice(idx, 1);
  player.played.push(card);
  if (!def.effect.overflowMineralCost) {
    player.fuel -= def.fuelCost;
  }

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
    notes.push('+1 Drone Active');
  }
  if (eff.draw) {
    const drawn = drawPlayerCards(next, player, eff.draw);
    if (drawn > 0) notes.push(`Draw ${drawn}`);
  }

  addLog(
    next,
    player.name,
    'ops',
    `Plays ${def.name}${
      eff.overflowMineralCost
        ? ' (1 Storage mineral → Overflow)'
        : def.fuelCost > 0
          ? ` (-${def.fuelCost} Fuel)`
          : ''
    } → ${notes.join(', ')}.`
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
    }
  }

  player.fuel = Math.min(cap, player.fuel + CGE_RULES.overdriveFuelGain);
  addLog(
    next,
    player.name,
    'ops',
    `⚠️ Reactor Overdrive (1/turn)! Takes 1 Damage (-2 VP) to discard for +${CGE_RULES.overdriveFuelGain} Fuel (${player.fuel}/${cap}).`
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
    next.pool.drills += 1;
    addLog(next, player.name, 'ops', `TITAN-IV Rotary Overbore (-1 Fuel) → +1 Drill.`);
  } else if (player.mechId === 'strider') {
    if (player.fuel < 1) return state;
    player.fuel -= 1;
    next.pool.moves += 1;
    addLog(next, player.name, 'ops', `STRIDER-X Spider Leg Servo (-1 Fuel) → +1 Move.`);
  } else if (player.mechId === 'hauler') {
    if (player.floor < 2) return state;
    player.credits += 1;
    addLog(next, player.name, 'ops', `HAULER-9 Bulk Sorter (Floor ${player.floor}) → +1 Credit.`);
  } else if (player.mechId === 'vector') {
    if (player.fuel < 2) return state;
    player.fuel -= 2;
    next.pool.drills += 1;
    next.pool.moves += 1;
    addLog(next, player.name, 'ops', `VECTOR-7 Telemetry Pulse (-2 Fuel) → +1 Drill, +1 Move.`);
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
    hasBattery: Boolean(corridor.hasBattery),
    exhausted: false,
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
    `⛏️ Excavates "${corridor.name}" (Floor ${floorLevel}, +${corridor.vp} VP${corridor.hasBattery ? ' 🔋' : ''}${extras.length ? `, ${extras.join(', ')}` : ''}) → spawns ${corridor.spawnsMinerals.map((m) => MINERAL_INFO[m].name).join(' + ')}.`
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
    hasBattery: floor.barrier.hasBattery ?? true,
    exhausted: false,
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
    `💥 Smashes ${floor.barrier.name} (+${floor.barrier.vp} VP 🔋) and moves free onto Floor ${targetFloorLevel}: ${floor.name}!`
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

  const cap = getCargoCap(player);
  if (player.cargo.length >= cap) return state;

  const floor = next.floors[floorLevel - 1];
  if (!floor || !floor.revealed || mineralIndex < 0 || mineralIndex >= floor.minerals.length) {
    return state;
  }

  const [mineral] = floor.minerals.splice(mineralIndex, 1);
  next.pool.drills -= 1;
  player.cargo.push(mineral);

  if (mineral === 'ruby') {
    player.rubiesOrEmeraldsCollected += 2;
  } else if (mineral === 'emerald') {
    player.rubiesOrEmeraldsCollected += 1;
  }

  addLog(
    next,
    player.name,
    'mine',
    `Collects ${MINERAL_INFO[mineral].name} into Storage (${player.cargo.length}/${cap}).`
  );

  checkMilestones(next, player);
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

  let usedLabel = 'Surface Market';
  if (state.phase === 'surfacing') {
  } else if (state.phase === 'operations' && viaDroneOrRemote) {
    if (next.pool.remoteSells > 0) {
      next.pool.remoteSells -= 1;
      usedLabel = 'Ore Chute';
    } else if (player.dronesReady > 0) {
      player.dronesReady -= 1;
      usedLabel = 'Active Drone';
      triggerDroneFuelBonus(player);
    } else {
      return state;
    }
  } else {
    return state;
  }

  const [mineral] = player.cargo.splice(mineralIndex, 1);
  const { price, wentToOverflow } = recordMineralSaleToMarket(player, mineral);

  addLog(
    next,
    player.name,
    state.phase === 'surfacing' ? 'surface' : 'ops',
    `Sells ${MINERAL_INFO[mineral].name} via ${usedLabel} for +${price} Cr${wentToOverflow ? ' (Market column full → Overflow Zone!)' : ''}.`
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

  const count = player.cargo.length;
  let earned = 0;
  let anyOverflow = false;
  for (const m of player.cargo) {
    const { price, wentToOverflow } = recordMineralSaleToMarket(player, m);
    earned += price;
    if (wentToOverflow) anyOverflow = true;
  }
  player.cargo = [];

  addLog(
    next,
    player.name,
    'surface',
    `Sells all ${count} Storage ${count === 1 ? 'mineral' : 'minerals'} into Market for +${earned} Credits.`
  );

  if (anyOverflow) {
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
    player.name,
    state.phase === 'surfacing' ? 'surface' : 'ops',
    `Buys ${def.name} (${def.cost} Cr${chosenBattery ? ` + flips 🔋 ${chosenBattery.name}` : ''}${state.phase === 'operations' ? ', Drone' : ''}) → ${def.kind === 'permanent' ? 'placed beside Dashboard.' : 'placed on TOP of Deck!'}`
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
    player.name,
    state.phase === 'surfacing' ? 'surface' : 'ops',
    `🔄 Flips Shop Refresh Tile to cycle the ${tier === 'basic' ? 'Basic' : 'Advanced'} Shop offer!`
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
  addLog(
    next,
    player.name,
    'surface',
    `Discards ${def.name} from hand during Surfacing → +${CGE_RULES.surfaceDiscardCardCredits} Credits.`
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
      `Upgrades Fuel Cap to ${getFuelCap(player)} (${cost} Cr) & tops off tank.`
    );
  } else {
    player.cargoCapLevel += 1;
    addLog(
      next,
      player.name,
      'surface',
      `Upgrades Storage Cap to ${getCargoCap(player)} (${cost} Cr).`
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
  viaPaidSurface: boolean
): DrillersState {
  if (state.finished) return state;
  const next = cloneState(state);
  const player = getActivePlayer(next);

  let modeLabel = 'Repair effect';
  if (next.pool.repairs > 0) {
    next.pool.repairs -= 1;
  } else if (state.phase === 'surfacing' && viaPaidSurface) {
    if (next.pool.surfaceRepairedPaid || player.credits < CGE_RULES.surfacePaidRepairCost) {
      return state;
    }
    player.credits -= CGE_RULES.surfacePaidRepairCost;
    next.pool.surfaceRepairedPaid = true;
    modeLabel = `Surface Repair (${CGE_RULES.surfacePaidRepairCost} Cr)`;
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

  let drewReplacement = false;
  if (zone === 'hand') {
    drewReplacement = drawPlayerCards(next, player, 1) > 0;
  }

  addLog(
    next,
    player.name,
    state.phase === 'surfacing' ? 'surface' : 'ops',
    `🔧 Repairs & removes ${def.name} from ${zone} (${modeLabel}${drewReplacement ? ', drew 1 replacement card' : ''}).`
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
      `Surfaces! Fuel tank filled to ${cap}/${cap}.`
    );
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
        .reduce((s, m) => s + (MILESTONES.find((def) => def.id === m.id)?.vp ?? 0), 0);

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

      const strandedPenalty =
        p.floor === 0
          ? 0
          : (state.floors[p.floor - 1]?.endgameFloorPenalty ??
              FLOOR_STRANDED_PENALTY[p.floor] ??
              -3);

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
      addLog(
        state,
        'MINE CONTROL',
        'system',
        `🏁 Expedition Complete! Driller of Legend: ${state.scores.find((s) => s.playerId === state.winnerId)?.name ?? 'Unknown'} (${state.scores[0]?.totalVP ?? 0} VP)!`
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
