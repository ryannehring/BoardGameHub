import { BOARD_TEMPLATES, buildInitialLands, getBoardNeighbors } from './boards';
import { adversaryInPlay, adversaryInvaderDeck, facing, fearDeckSizes, readAdversary } from './adversaries';
import { readPrussiaLevel } from './prussia';
import { innerLands, readScenario } from './scenarios';
import {
  addBlightToLand,
  addFear,
  addLog,
  advancePending,
  autoDistributeDamage,
  buildingCount,
  canHoldPresence,
  canBuild,
  canRavage,
  cardCost,
  cardPlaysUsed,
  cardValue,
  countMovable,
  checkVictoryDefeat,
  cloneState,
  drownAdrift,
  getLandsWithinRange,
  getMaxCardPlays,
  getMaxEnergyPerTurn,
  getPlayer,
  getPlayerElements,
  getPresenceCountForPlayer,
  getTotalSlowAsFastAllowance,
  getValidTargetLands,
  hasMovableInAdjacent,
  hasMovableInLand,
  hasReclaimOneUnlocked,
  healthLeft,
  hurtInvader,
  landMatchesInvaderCard,
  landsWithPresence,
  matchesLandFilter,
  meetsElementThreshold,
  moveDahan,
  nextUnitId,
  powerThresholdMet,
  pushableUnits,
  queuePending,
  destroyPresence,
  moveIsStale,
  strikable,
  syncOceans,
  unsetAnyElements,
} from './coreOps';
import { answerEffect, describeUnit, distinctUnits, queueFearContinue, settleEffects } from './branchAndClawEffects';
import { hasGuidedSetup, insurrectionGoalMet, queueAfterExplore, queueAftermath, queueSetup, ritualLands } from './baseBoxEffects';
import { queueChokeTheLand, queueSteadyRegeneration, queueVengeance } from './baseGameEffects';
import { addInvader, buildForCard, exploreForCard, ravageLand } from './invaderActions';
import {
  applyFearLandEffect,
  resolveChooseOption,
  resolveInnatePower,
  resolveNextFearCard,
  resolvePowerCardOnLand,
  resolvePowerCardOnSpirit,
  runPostCallback,
} from './effects';
import {
  generateCryptoSeed,
  nextStateRandom,
  resolveGameSeed,
} from '../../../hub/random';
import {
  ALL_POWERS,
  BASE_BLIGHT_CARDS,
  BASE_FEAR_CARDS,
  BLIGHT_CARDS,
  buildInvaderDeck,
  MAJOR_POWERS,
  MINOR_POWERS,
  shuffleArray,
} from './powers';
import { spiritInnates, SPIRITS } from './spirits';
import { BRANCH_AND_CLAW_BLIGHT, BRANCH_AND_CLAW_FEARS, BRANCH_AND_CLAW_MAJORS, BRANCH_AND_CLAW_POWERS } from './branchAndClaw';
import {
  BoardId,
  ElementType,
  GameConfig,
  GameState,
  InvaderUnit,
  LandState,
  MovableTokenType,
  PlayerState,
  PresenceArea,
  TerrainType,
} from './types';

export { canExploreInto } from './invaderActions';

function findHighestLandOfTerrain(
  lands: Record<string, LandState>,
  boardId: BoardId,
  terrain: TerrainType
): LandState {
  const matches = Object.values(lands)
    .filter((l) => l.boardId === boardId && l.terrain === terrain)
    .sort((a, b) => b.landNumber - a.landNumber);
  return matches[0];
}

function placeInitialSpiritPresence(state: GameState, player: PlayerState): void {
  const b = player.startingBoardId;
  const addP = (land: LandState, count: number) => {
    land.presence[player.id] = (land.presence[player.id] ?? 0) + count;
  };

  switch (player.spiritId) {
    case 'eyes': {
      addP(findHighestLandOfTerrain(state.lands, b, 'jungle'), 2);
      break;
    }
    case 'ocean': {
      // The second Presence goes to a Coastal land its player chooses.
      addP(state.lands[`${b}-0`], 1);
      break;
    }
    case 'bringer':
    case 'lightning': {
      const sands = findHighestLandOfTerrain(state.lands, b, 'sands');
      addP(sands, 2);
      break;
    }
    case 'river': {
      const wetlands = findHighestLandOfTerrain(state.lands, b, 'wetlands');
      addP(wetlands, 1);
      break;
    }
    case 'earth': {
      const mtn = findHighestLandOfTerrain(state.lands, b, 'mountain');
      const jng = findHighestLandOfTerrain(state.lands, b, 'jungle');
      addP(mtn, 2);
      addP(jng, 1);
      break;
    }
    case 'shadows': {
      const jng = findHighestLandOfTerrain(state.lands, b, 'jungle');
      const land5 = state.lands[`${b}-5`];
      addP(jng, 2);
      if (land5) addP(land5, 1);
      break;
    }
    case 'thunderspeaker': {
      // 1 each in the 2 lands with the most Dahan (each printed board has exactly 2 lands with 2 Dahan).
      const most = Object.values(state.lands)
        .filter((l) => l.boardId === b && !l.isOcean)
        .sort((x, y) => y.dahan - x.dahan || x.landNumber - y.landNumber)
        .slice(0, 2);
      for (const land of most) addP(land, 1);
      break;
    }
    case 'green': {
      // 1 in the highest-numbered Wetland and 1 in the Jungle without Dahan.
      const jungle = Object.values(state.lands)
        .filter((l) => l.boardId === b && l.terrain === 'jungle')
        .sort((x, y) => x.dahan - y.dahan || x.landNumber - y.landNumber)[0];
      const wet = findHighestLandOfTerrain(state.lands, b, 'wetlands');
      if (jungle) addP(jungle, 1);
      if (wet) addP(wet, 1);
      break;
    }
  }
}

export function createGame(
  config: GameConfig,
  customRng?: () => number
): GameState {
  const seed = config.seed != null ? resolveGameSeed(config.seed) : generateCryptoSeed();
  const rngHolder = { seed, rng: seed >>> 0 };
  const rng = customRng ?? (() => nextStateRandom(rngHolder));
  const boardIds = config.players.map((p) => p.boardId);
  let unitSeq = 0;
  const genId = () => {
    unitSeq += 1;
    return `u_${unitSeq}`;
  };

  const lands = buildInitialLands(boardIds, genId);
  const prussiaLevel = readPrussiaLevel(config.prussiaLevel);
  if (prussiaLevel !== null && prussiaLevel >= 1) {
    for (const boardId of boardIds) {
      lands[`${boardId}-3`].invaders.push({ id: genId(), type: 'town', damage: 0 });
    }
  }

  const adversary = prussiaLevel === null ? readAdversary(config.adversary) : null;
  const scenario = readScenario(config.scenario);
  const rules = { prussiaLevel, adversary };
  const addUnit = (landId: string, type: 'town' | 'city') => lands[landId].invaders.push({ id: genId(), type, damage: 0 });
  for (const boardId of boardIds) {
    if (facing(rules, 'england', 2)) {
      addUnit(`${boardId}-1`, 'city');
      addUnit(`${boardId}-2`, 'town');
    }
    if (facing(rules, 'sweden', 2)) {
      addUnit(`${boardId}-4`, 'city');
      lands[`${boardId}-5`].blight += lands[`${boardId}-4`].blight;
      lands[`${boardId}-4`].blight = 0;
    }
    if (facing(rules, 'sweden', 6)) {
      addUnit(`${boardId}-8`, 'town');
      lands[`${boardId}-8`].blight += 1;
    }
  }
  if (config.players.some((p) => p.spiritId === 'ocean')) {
    for (const boardId of boardIds) {
      lands[`${boardId}-0`] = {
        id: `${boardId}-0`, boardId, landNumber: 0, isOcean: true, terrain: 'wetlands', isCoastal: true, adjacentLandIds: [],
        invaders: [], dahan: 0, dahanDamage: 0, blight: 0, presence: {}, defend: 0, skipInvaderActions: false, dahanInvulnerable: false,
      };
    }
  }

  const players: PlayerState[] = config.players.map((cfg, idx) => {
    const spirit = SPIRITS[cfg.spiritId];
    return {
      id: `p_${idx + 1}`,
      name: cfg.name.trim() || `Player ${idx + 1}`,
      spiritId: cfg.spiritId,
      startingBoardId: cfg.boardId,
      color: spirit.color,
      energy: 0,
      energyTrackRevealed: 1,
      playsTrackRevealed: 1,
      hand: [...spirit.uniqueCardIds],
      played: [],
      resolvedPowers: [],
      repeatableCards: [],
      discard: [],
      growthDone: false,
      chosenGrowthId: null,
      remainingGrowthActions: [],
      reclaimOneUsedThisTurn: false,
      readyForNextPhase: false,
      bonusElements: {},
      slowAsFastAllowed: 0,
      slowAsFastUsed: 0,
      giftOfConstancyActive: false,
      encompassingWardDefend: 0,
      bonusRange: 0,
    };
  });

  const numPlayers = players.length;
  // Standard Spirit Island errata: Healthy Island has 2 * players + 1 blight if Blighted Island Card used, else 5 * players
  const initialBlight = (config.useBlightedIslandCard
    ? numPlayers * 2 + 1
    : numPlayers * 5) + (scenario === 'blitz' ? numPlayers : 0);

  const branchAndClaw = config.useBranchAndClawPowers === true;
  if (branchAndClaw) {
    // Each board starts with Disease in land 2, and Beasts in its first land without printed pieces.
    for (const boardId of boardIds) {
      lands[`${boardId}-2`].disease = 1;
      const open = BOARD_TEMPLATES[boardId].lands.find((l) => !l.initialInvaders.length && !l.initialDahan && !l.initialBlight);
      if (open) lands[`${boardId}-${open.landNumber}`].beasts = 1;
    }
  }

  const blightIds = shuffleArray(
    [...Object.keys(BASE_BLIGHT_CARDS), ...(branchAndClaw ? Object.keys(BRANCH_AND_CLAW_BLIGHT) : [])],
    rng
  );
  // Rituals of Terror plays with every Fear Card.
  const fearCount = scenario === 'terror' ? Infinity : fearDeckSizes(rules).reduce<number>((total, count) => total + count, 0);
  const fearDeck = shuffleArray(
    [...Object.keys(BASE_FEAR_CARDS), ...(branchAndClaw ? Object.keys(BRANCH_AND_CLAW_FEARS) : [])],
    rng
  ).slice(0, fearCount);
  const minorIds = Object.keys(MINOR_POWERS);
  if (branchAndClaw) minorIds.push(...Object.keys(BRANCH_AND_CLAW_POWERS));
  const minorDeck = shuffleArray(minorIds, rng);
  const majorDeck = shuffleArray(
    [...Object.keys(MAJOR_POWERS), ...(branchAndClaw ? Object.keys(BRANCH_AND_CLAW_MAJORS) : [])],
    rng
  );
  const invaderDeck = adversaryInvaderDeck(buildInvaderDeck(rng), rules);
  const fearPerCard = numPlayers * (facing(rules, 'england', 6) ? 5 : 4);

  const state: GameState = {
    seed: rngHolder.seed,
    rng: rngHolder.rng,
    boardMapVersion: 1,
    useBranchAndClawPowers: config.useBranchAndClawPowers ?? false,
    prussiaLevel,
    ...(adversary ? { adversary } : {}),
    ...(scenario ? { scenario } : {}),
    ...(facing(rules, 'england', 3) ? { immigrationSlot: true, immigrationCard: null } : {}),
    ...(scenario === 'heart' ? { innerLandIds: innerLands(boardIds) } : {}),
    turn: 1,
    phase: 'spirit_phase',
    invaderSubPhase: null,
    activePlayerIndex: 0,
    boards: boardIds,
    lands,
    players,
    fearPool: fearPerCard,
    fearPoolMax: fearPerCard,
    totalFearGenerated: 0,
    fearDeck,
    earnedFearCards: [],
    discardedFearCards: [],
    terrorLevel: 1,
    blightPool: initialBlight,
    isBlightedIsland: false,
    useBlightedIslandCard: config.useBlightedIslandCard,
    blightCardId: config.useBlightedIslandCard ? blightIds[0] : null,
    invaderDeck,
    ravageCard: null,
    buildCard: null,
    exploreCard: null,
    invaderDiscard: [],
    minorDeck,
    minorDiscard: [],
    majorDeck,
    majorDiscard: [],
    pending: null,
    pendingQueue: [],
    selectedLandId: null,
    winner: null,
    winLossReason: null,
    log: [],
    nextUnitSeq: unitSeq,
    stats: {
      invadersDestroyed: 0,
      blightAdded: 0,
      fearCardsResolved: 0,
      powersUsed: 0,
    },
  };

  for (const player of state.players) {
    placeInitialSpiritPresence(state, player);
  }

  const startMessage = `Game started with ${numPlayers} ${numPlayers === 1 ? 'Spirit' : 'Spirits'}: ${players
    .map((p) => `${p.name} (${SPIRITS[p.spiritId].name})`)
    .join(', ')}.`;
  if (hasGuidedSetup(state)) {
    syncOceans(state);
    queueSetup(state, startMessage);
    return settle(state);
  }

  // Official Initial Explore before Turn 1
  const firstCard = state.invaderDeck.shift() ?? null;
  if (firstCard) {
    const exploredCount = exploreForCard(state, firstCard).length;
    state.buildCard = firstCard;
    addLog(
      state,
      'invader',
      `Initial Setup Explore: ${firstCard.label} — ${exploredCount} ${exploredCount === 1 ? 'Explorer' : 'Explorers'} arrived. (${firstCard.label} now in Build slot for Turn 1.)`
    );
  }

  addLog(state, 'system', startMessage);

  return state;
}

// === SPIRIT PHASE ===
export function setActivePlayerIndex(state: GameState, idx: number): GameState {
  if (idx < 0 || idx >= state.players.length) return state;
  const next = cloneState(state);
  next.activePlayerIndex = idx;
  return next;
}

export function setSelectedLand(state: GameState, landId: string | null): GameState {
  const next = cloneState(state);
  next.selectedLandId = landId;
  return next;
}

export function chooseGrowthOption(
  state: GameState,
  playerId: string,
  growthOptionId: string
): GameState {
  if (state.phase !== 'spirit_phase' || state.pending) return state;
  const next = cloneState(state);
  const player = getPlayer(next, playerId);
  if (player.growthDone || player.chosenGrowthId) return state;

  const spirit = SPIRITS[player.spiritId];
  const option = spirit.growthOptions.find((g) => g.id === growthOptionId);
  if (!option) return state;

  player.chosenGrowthId = growthOptionId;
  player.remainingGrowthActions = [...option.actions];
  addLog(next, 'spirit', `${player.name} chose Growth: ${option.label}.`);
  processNextGrowthAction(next, player);
  return settle(next);
}

function processNextGrowthAction(state: GameState, player: PlayerState): void {
  // Presence and cards gained outside Growth, such as during setup, come through here too.
  if (!player.chosenGrowthId && !player.growthDone) return;
  while (player.remainingGrowthActions.length > 0) {
    const action = player.remainingGrowthActions.shift()!;
    if (action.type === 'reclaim_all') {
      if (player.discard.length > 0) {
        player.hand.push(...player.discard);
        player.discard = [];
        addLog(state, 'spirit', `${player.name} reclaimed all Power Cards.`);
      }
    } else if (action.type === 'gain_energy') {
      player.energy += action.amount;
      addLog(state, 'spirit', `${player.name} gained +${action.amount} Energy.`);
    } else if (action.type === 'gain_power') {
      queuePending(state, {
        type: 'gain_power_deck',
        playerId: player.id,
      });
      return;
    } else if (action.type === 'extra_card_play') {
      player.turnPlays = (player.turnPlays ?? 0) + 1;
      addLog(state, 'spirit', `${player.name} gains 1 more Card Play this turn.`);
    } else if (action.type === 'reclaim_one') {
      if (!player.discard.length) continue;
      queuePending(state, { type: 'reclaim_one', playerId: player.id, source: 'growth' });
      return;
    } else if (action.type === 'presence_into_oceans' || action.type === 'presence_from_oceans') {
      queuePending(state, {
        type: 'effect_step', playerId: player.id, script: action.type === 'presence_into_oceans' ? 'growth:into_oceans' : 'growth:from_oceans',
        step: 0, data: { name: 'Growth' },
      });
      return;
    } else if (action.type === 'add_presence') {
      const spirit = SPIRITS[player.spiritId];
      const canEnergy = player.energyTrackRevealed < spirit.energyTrack.length;
      const canPlays = player.playsTrackRevealed < spirit.playsTrack.length;
      // A Spread of Rampant Green's Steady Regeneration: destroyed Presence may come back through Growth.
      const regrows = player.spiritId === 'green' && (player.destroyedPresence ?? 0) > 0;
      if (!canEnergy && !canPlays && !regrows) {
        addLog(state, 'spirit', `${player.name} has no more Presence on tracks to place.`);
        continue;
      }
      const validLandIds = presenceTargets(state, player.id, action.range, action.terrainFilter, action.into);
      if (validLandIds.length === 0) continue;
      if (regrows) {
        queueSteadyRegeneration(state, player, action.range, validLandIds);
        return;
      }

      queuePending(state, {
        type: 'place_presence',
        playerId: player.id,
        range: action.range,
        terrainFilter: action.terrainFilter,
        ...(action.into ? { into: action.into } : {}),
        selectedTrack: canEnergy ? 'energy' : 'plays',
        validLandIds,
      });
      return;
    }
  }

  // All growth actions done -> automatically grant turn Energy income!
  if (!player.growthDone) {
    player.growthDone = true;
    const income = getMaxEnergyPerTurn(player) + (player.extraPlays ?? 0); // Back Against the Wall adds 1 of each
    player.energy += income;
    addLog(
      state,
      'spirit',
      `${player.name} completed Growth and gained ${income} Energy income (Total: ${player.energy}).`
    );
  }
}

export function choosePowerDeck(
  state: GameState,
  deck: 'minor' | 'major',
  customRng?: () => number
): GameState {
  if (!state.pending || state.pending.type !== 'gain_power_deck') return state;
  const next = cloneState(state);
  const rng = customRng ?? (() => nextStateRandom(next));
  const playerId = next.pending!.type === 'gain_power_deck' ? next.pending!.playerId : '';

  const drawFrom = deck === 'minor' ? next.minorDeck : next.majorDeck;
  const discardFrom = deck === 'minor' ? next.minorDiscard : next.majorDiscard;

  const drawn: string[] = [];
  for (let i = 0; i < 4; i++) {
    if (drawFrom.length === 0 && discardFrom.length > 0) {
      drawFrom.push(...shuffleArray(discardFrom.splice(0), rng));
    }
    if (drawFrom.length > 0) {
      drawn.push(drawFrom.shift()!);
    }
  }

  next.pending = {
    type: 'gain_power_draft',
    playerId,
    deck,
    options: drawn,
  };
  return next;
}

export function draftPowerCard(state: GameState, cardId: string): GameState {
  if (!state.pending || state.pending.type !== 'gain_power_draft') return state;
  const next = cloneState(state);
  const pending = next.pending!;
  if (pending.type !== 'gain_power_draft') return state;
  if (!pending.options.includes(cardId)) return state;

  const player = getPlayer(next, pending.playerId);
  player.hand.push(cardId);
  const rejected = pending.options.filter((id) => id !== cardId);
  if (pending.deck === 'minor') {
    next.minorDiscard.push(...rejected);
  } else {
    next.majorDiscard.push(...rejected);
  }

  addLog(
    next,
    'spirit',
    `${player.name} gained ${pending.deck === 'major' ? 'Major' : 'Minor'} Power: ${ALL_POWERS[cardId].name}.`
  );

  answerEffect(next, pending.effectKey, cardId);
  if (pending.deck === 'major' && !pending.keepAll) {
    next.pending = {
      type: 'forget_power',
      playerId: player.id,
      reason: `You gained a Major Power (${ALL_POWERS[cardId].name}). Choose 1 Power Card to Forget permanently.`,
    };
  } else {
    advancePending(next);
    if (!next.pending) {
      processNextGrowthAction(next, player);
    }
  }
  return settle(next);
}

export function forgetPowerCard(state: GameState, cardId: string): GameState {
  if (!state.pending || state.pending.type !== 'forget_power') return state;
  const next = cloneState(state);
  const pending = next.pending!;
  if (pending.type !== 'forget_power') return state;

  const player = getPlayer(next, pending.playerId);
  const removeFrom = (arr: string[]) => {
    const idx = arr.indexOf(cardId);
    if (idx !== -1) {
      arr.splice(idx, 1);
      return true;
    }
    return false;
  };

  const removed =
    removeFrom(player.hand) ||
    removeFrom(player.discard) ||
    removeFrom(player.played);
  if (!removed) return state;
  if (player.aidCard === cardId) player.aidCard = undefined;

  const card = ALL_POWERS[cardId];
  if (card?.deck === 'minor') next.minorDiscard.push(cardId);
  else if (card?.deck === 'major') next.majorDiscard.push(cardId);

  addLog(next, 'spirit', `${player.name} forgot ${card?.name ?? cardId}.`);
  advancePending(next);
  if (!next.pending) {
    processNextGrowthAction(next, player);
  }
  return settle(next);
}

export function selectPresenceTrack(
  state: GameState,
  track: 'energy' | 'plays'
): GameState {
  if (!state.pending || state.pending.type !== 'place_presence') return state;
  const next = cloneState(state);
  const pending = next.pending!;
  if (pending.type !== 'place_presence') return state;

  const player = getPlayer(next, pending.playerId);
  const spirit = SPIRITS[player.spiritId];
  if (track === 'energy' && player.energyTrackRevealed >= spirit.energyTrack.length) {
    return state;
  }
  if (track === 'plays' && player.playsTrackRevealed >= spirit.playsTrack.length) {
    return state;
  }

  if (pending.fromDestroyed) return state;
  pending.selectedTrack = track;
  return next;
}

export function placePresenceOnLand(state: GameState, landId: string): GameState {
  if (!state.pending || state.pending.type !== 'place_presence') return state;
  const next = cloneState(state);
  const pending = next.pending!;
  if (pending.type !== 'place_presence') return state;
  if (!pending.validLandIds.includes(landId)) return state;

  const player = getPlayer(next, pending.playerId);
  const spirit = SPIRITS[player.spiritId];

  if (pending.fromDestroyed) {
    player.destroyedPresence = Math.max(0, (player.destroyedPresence ?? 0) - 1);
  } else if (pending.selectedTrack === 'energy') {
    if (player.energyTrackRevealed < spirit.energyTrack.length) {
      player.energyTrackRevealed += 1;
    }
  } else {
    if (player.playsTrackRevealed < spirit.playsTrack.length) {
      player.playsTrackRevealed += 1;
    }
  }

  const land = next.lands[landId];
  land.presence[player.id] = (land.presence[player.id] ?? 0) + 1;
  syncOceans(next);
  addLog(
    next,
    'spirit',
    `${player.name} placed Presence in ${land.isOcean ? `the Ocean of board ${land.boardId}` : landId} ${pending.fromDestroyed ? 'from its destroyed Presence' : `from ${pending.selectedTrack === 'energy' ? 'Energy' : 'Card Plays'} track`}.`
  );

  advancePending(next);
  if (!next.pending) {
    processNextGrowthAction(next, player);
  }
  return settle(next);
}

export function beginReclaimOne(state: GameState, playerId: string): GameState {
  if (state.phase !== 'spirit_phase' || state.pending) return state;
  const next = cloneState(state);
  const player = getPlayer(next, playerId);
  if (
    !hasReclaimOneUnlocked(player) ||
    player.reclaimOneUsedThisTurn ||
    player.discard.length === 0
  ) {
    return state;
  }
  queuePending(next, {
    type: 'reclaim_one',
    playerId,
    source: 'track',
  });
  return next;
}

export function selectReclaimOneCard(state: GameState, cardId: string): GameState {
  if (!state.pending || state.pending.type !== 'reclaim_one') return state;
  const next = cloneState(state);
  const pending = next.pending!;
  if (pending.type !== 'reclaim_one') return state;

  const player = getPlayer(next, pending.playerId);
  const idx = player.discard.indexOf(cardId);
  if (idx === -1) return state;

  player.discard.splice(idx, 1);
  player.hand.push(cardId);
  if (pending.source === 'track') {
    player.reclaimOneUsedThisTurn = true;
  }
  addLog(next, 'spirit', `${player.name} reclaimed ${ALL_POWERS[cardId].name}.`);
  advancePending(next);
  return settle(next);
}

export function togglePlayCard(
  state: GameState,
  playerId: string,
  cardId: string
): GameState {
  if (state.phase !== 'spirit_phase' || state.pending) return state;
  const next = cloneState(state);
  const player = getPlayer(next, playerId);
  if (!player.growthDone || player.readyForNextPhase) return state;

  const card = ALL_POWERS[cardId];
  if (!card) return state;

  if (cardId === player.aidCard) return state;
  const cost = cardCost(state, cardId);
  const inPlayed = player.played.indexOf(cardId);
  if (inPlayed !== -1) {
    // Blitz: Energy this card gave may already be spent.
    if (player.energy + cost < 0) return state;
    // Unplay card and refund energy
    player.played.splice(inPlayed, 1);
    player.hand.push(cardId);
    player.energy += cost;
    return next;
  }

  const inHand = player.hand.indexOf(cardId);
  if (inHand === -1) return state;

  const maxPlays = getMaxCardPlays(player);
  if (cardPlaysUsed(player) >= maxPlays) return state;
  if (player.energy < cost) return state;

  player.hand.splice(inHand, 1);
  player.played.push(cardId);
  player.energy -= cost;
  return next;
}

export function togglePlayerReady(state: GameState, playerId: string): GameState {
  if (state.phase !== 'spirit_phase' || state.pending) return state;
  const next = cloneState(state);
  const player = getPlayer(next, playerId);
  if (!player.growthDone) return state;

  player.readyForNextPhase = !player.readyForNextPhase;

  if (next.players.every((p) => p.readyForNextPhase)) {
    next.phase = 'fast_powers';
    for (const p of next.players) {
      p.readyForNextPhase = false;
    }
    next.activePlayerIndex = 0;
    addLog(next, 'system', '--- Fast Powers Phase ---');
  } else if (player.readyForNextPhase) {
    // Auto-switch to next unready player for smooth hot-seat play!
    const nextIdx = next.players.findIndex((p) => !p.readyForNextPhase);
    if (nextIdx !== -1) next.activePlayerIndex = nextIdx;
  }

  return next;
}

// === FAST & SLOW POWERS PHASES ===
export interface PowerAvailability {
  canUse: boolean;
  isRepeat: boolean;
  usesSlowAsFast: boolean;
  reason?: string;
}

export function getPowerAvailability(
  state: GameState,
  player: PlayerState,
  sourceKind: 'card' | 'innate',
  powerId: string
): PowerAvailability {
  if (state.phase !== 'fast_powers' && state.phase !== 'slow_powers') {
    return { canUse: false, isRepeat: false, usesSlowAsFast: false, reason: 'Not in a Powers Phase' };
  }
  if (state.pending) {
    return { canUse: false, isRepeat: false, usesSlowAsFast: false, reason: 'Finish current action first' };
  }

  const scourIsFast = state.phase === 'fast_powers' && mayBeFast(player, sourceKind, powerId);
  const speed =
    scourIsFast ? 'fast' : sourceKind === 'card'
      ? ALL_POWERS[powerId]?.speed
      : spiritInnates(player.spiritId).find((innate) => innate.id === powerId)?.speed;

  if (!speed) {
    return { canUse: false, isRepeat: false, usesSlowAsFast: false, reason: 'Unknown power' };
  }

  // Innate element check
  if (sourceKind === 'innate') {
    const els = getPlayerElements(player);
    const anyTier = spiritInnates(player.spiritId).find((innate) => innate.id === powerId)!.tiers.some((t) =>
      meetsElementThreshold(els, t.elements)
    );
    if (!anyTier) {
      return { canUse: false, isRepeat: false, usesSlowAsFast: false, reason: 'Element threshold not met' };
    }
  } else {
    if (!player.played.includes(powerId)) {
      return { canUse: false, isRepeat: false, usesSlowAsFast: false, reason: 'Not played this turn' };
    }
  }

  const alreadyResolved = player.resolvedPowers.includes(powerId);
  const repeatEntry =
    sourceKind === 'card'
      ? findRepeat(state, player, powerId)
      : undefined;

  if (alreadyResolved && !repeatEntry) {
    return { canUse: false, isRepeat: false, usesSlowAsFast: false, reason: 'Already resolved' };
  }
  if (alreadyResolved && repeatEntry?.pay && player.energy < cardCost(state, powerId)) {
    return { canUse: false, isRepeat: false, usesSlowAsFast: false, reason: `Repeat costs ${cardCost(state, powerId)} Energy` };
  }

  // Sky Stretches to Shore works in either direction.
  const flexible = (player.flexSpeedUsed ?? 0) < (player.flexSpeedAllowed ?? 0);
  if (state.scenario === 'blitz') {
    // Every Power is Fast. An effect that would make a Slow one Fast still lowers its cost.
    const isRepeat = Boolean(alreadyResolved && repeatEntry);
    if (state.phase === 'fast_powers') {
      return { canUse: true, isRepeat, usesSlowAsFast: speed === 'slow' && player.slowAsFastUsed < getTotalSlowAsFastAllowance(player) };
    }
    return flexible
      ? { canUse: true, isRepeat, usesSlowAsFast: true }
      : { canUse: false, isRepeat: false, usesSlowAsFast: false, reason: 'Blitz: every Power is Fast (already passed)' };
  }
  if (state.phase === 'fast_powers') {
    if (speed === 'fast') {
      return { canUse: true, isRepeat: Boolean(alreadyResolved && repeatEntry), usesSlowAsFast: false };
    }
    const allowed = getTotalSlowAsFastAllowance(player);
    if (player.slowAsFastUsed < allowed || flexible) {
      return {
        canUse: true,
        isRepeat: Boolean(alreadyResolved && repeatEntry),
        usesSlowAsFast: true,
      };
    }
    return { canUse: false, isRepeat: false, usesSlowAsFast: false, reason: 'Slow Power' };
  } else {
    // Slow powers phase
    if (speed === 'slow') {
      return { canUse: true, isRepeat: Boolean(alreadyResolved && repeatEntry), usesSlowAsFast: false };
    }
    if (flexible) return { canUse: true, isRepeat: Boolean(alreadyResolved && repeatEntry), usesSlowAsFast: true };
    return { canUse: false, isRepeat: false, usesSlowAsFast: false, reason: 'Fast Power (already passed)' };
  }
}

function getPowerExtraRange(player: PlayerState, powerId: string): number {
  const els = getPlayerElements(player);
  if (powerId === 'sap_the_strength' && els.air >= 1) return 1;
  if (powerId === 'talons_of_lightning' && els.fire >= 3 && els.air >= 3) return 2;
  return 0;
}

export function beginUsePower(
  state: GameState,
  playerId: string,
  sourceKind: 'card' | 'innate',
  powerId: string
): GameState {
  const player = getPlayer(state, playerId);
  const avail = getPowerAvailability(state, player, sourceKind, powerId);
  if (!avail.canUse) return state;

  const next = cloneState(state);
  const nextPlayer = getPlayer(next, playerId);
  const power = sourceKind === 'card'
    ? ALL_POWERS[powerId]
    : spiritInnates(nextPlayer.spiritId).find((innate) => innate.id === powerId)!;
  const targetDef = power.target;
  const powerName = power.name;

  const extraRange = sourceKind === 'card' ? getPowerExtraRange(nextPlayer, powerId) : 0;

  const validLandIds =
    targetDef.targetType === 'land'
      ? getValidTargetLands(next, nextPlayer, targetDef, false, extraRange)
      : [];

  let validPlayerIds: string[] = [];
  if (targetDef.targetType === 'spirit') {
    validPlayerIds = next.players.map((p) => p.id);
  } else if (targetDef.targetType === 'self') {
    validPlayerIds = [nextPlayer.id];
  } else if (targetDef.targetType === 'another_spirit') {
    validPlayerIds =
      next.players.length === 1
        ? [nextPlayer.id]
        : next.players.filter((p) => p.id !== nextPlayer.id).map((p) => p.id);
  }

  const canUseShadowsReach =
    targetDef.targetType === 'land' &&
    nextPlayer.spiritId === 'shadows' &&
    nextPlayer.energy >= 1;

  queuePending(next, {
    type: 'target_power',
    playerId,
    sourceKind,
    powerId,
    powerName,
    targetDef,
    validLandIds,
    validPlayerIds,
    useShadowsReach: false,
    canUseShadowsReach,
    isRepeat: avail.isRepeat,
    markSlowAsFast: avail.usesSlowAsFast,
  });

  return next;
}

export function toggleShadowsReach(state: GameState): GameState {
  if (!state.pending || state.pending.type !== 'target_power') return state;
  if (!state.pending.canUseShadowsReach) return state;

  const next = cloneState(state);
  const pending = next.pending!;
  if (pending.type !== 'target_power') return state;

  const player = getPlayer(next, pending.playerId);
  pending.useShadowsReach = !pending.useShadowsReach;
  const extraRange =
    pending.sourceKind === 'card' ? getPowerExtraRange(player, pending.powerId) : 0;
  pending.validLandIds = getValidTargetLands(
    next,
    player,
    pending.targetDef,
    pending.useShadowsReach,
    extraRange
  );
  return next;
}

export function cancelPendingTargeting(state: GameState): GameState {
  if (!state.pending || state.pending.type !== 'target_power') return state;
  const next = cloneState(state);
  advancePending(next);
  return settle(next);
}

export function confirmPowerTarget(state: GameState, targetId: string): GameState {
  if (!state.pending || state.pending.type !== 'target_power') return state;
  const next = cloneState(state);
  const pending = next.pending!;
  if (pending.type !== 'target_power') return state;

  const isLandTarget = pending.targetDef.targetType === 'land';
  if (isLandTarget && !pending.validLandIds.includes(targetId)) return state;
  if (!isLandTarget && !pending.validPlayerIds.includes(targetId)) return state;

  const player = getPlayer(next, pending.playerId);

  if (pending.useShadowsReach) {
    player.energy -= 1;
    addLog(
      next,
      'spirit',
      `${player.name} paid 1 Energy for Shadows of the Dahan to reach ${targetId}.`
    );
  }

  next.power = {
    playerId: player.id,
    ...(isLandTarget ? { landId: targetId } : {}),
    ...(player.spiritId === 'bringer' ? { dream: { hurt: {}, done: [] } } : {}),
  };
  if (next.scenario === 'blitz' && !pending.isRepeat) giveBlitzRebate(next, player, pending);

  if (pending.isRepeat && !pending.isThresholdRepeat) {
    const entry = findRepeat(next, player, pending.powerId);
    const idx = entry ? player.repeatableCards.indexOf(entry) : -1;
    // A card Repeated through one Power's grant can't take that Power's other Repeats too.
    if (entry?.group) for (const other of player.repeatableCards) if (other !== entry && other.group === entry.group) other.not = [...(other.not ?? []), pending.powerId];
    if (idx !== -1 && player.repeatableCards[idx].pay) {
      const cost = Math.max(0, cardCost(next, pending.powerId));
      if (player.energy < cost) return state;
      player.energy -= cost;
      addLog(next, 'spirit', `${player.name} paid ${cost} Energy to Repeat ${pending.powerName}.`);
    }
    if (idx !== -1) player.repeatableCards.splice(idx, 1);
  } else if (!pending.isRepeat && !player.resolvedPowers.includes(pending.powerId)) {
    player.resolvedPowers.push(pending.powerId);
  }

  if (pending.markSlowAsFast) {
    if (next.phase === 'fast_powers' && player.slowAsFastUsed < getTotalSlowAsFastAllowance(player)) player.slowAsFastUsed += 1;
    else player.flexSpeedUsed = (player.flexSpeedUsed ?? 0) + 1;
  }

  advancePending(next);

  if (pending.sourceKind === 'card') {
    if (isLandTarget) {
      resolvePowerCardOnLand(next, player, pending.powerId, targetId);
      settle(next);
      const threshold = ALL_POWERS[pending.powerId].threshold;
      if (!next.winner && !pending.isRepeat && threshold?.repeatPower &&
          powerThresholdMet(player, pending.powerId)) {
        queuePending(next, {
          ...pending,
          powerName: `Repeat ${ALL_POWERS[pending.powerId].name}`,
          validLandIds: getValidTargetLands(next, player, pending.targetDef, false),
          useShadowsReach: false,
          canUseShadowsReach: player.spiritId === 'shadows' && player.energy >= 1,
          isRepeat: true,
          isThresholdRepeat: true,
          markSlowAsFast: false,
        });
      }
    } else {
      resolvePowerCardOnSpirit(next, player, pending.powerId, targetId);
    }
  } else {
    resolveInnatePower(next, player, targetId, pending.powerId);
  }

  return settle(next);
}

/** The Repeat a card may use: one granted for that card, else one for any card it fits. */
function findRepeat(state: GameState, player: PlayerState, cardId: string): PlayerState['repeatableCards'][number] | undefined {
  return player.repeatableCards.find((r) => r.cardId === cardId) ??
    player.repeatableCards.find((r) => r.cardId === '*' && !r.not?.includes(cardId) &&
      (r.maxCost === undefined || cardValue(state, player, cardId) <= r.maxCost));
}

/** Powers whose printed text says "This Power may be Fast" once enough Elements are showing. */
function mayBeFast(player: PlayerState, sourceKind: 'card' | 'innate', powerId: string): boolean {
  if (sourceKind === 'card') return powerId === 'scour_the_land' && powerThresholdMet(player, powerId);
  const fastWith = spiritInnates(player.spiritId).find((innate) => innate.id === powerId)?.fastWith;
  return Boolean(fastWith && meetsElementThreshold(getPlayerElements(player), fastWith));
}

/** Blitz: Fast Innate Powers, and Slow Powers an effect made Fast, give 1 Energy. Fast cards were cheaper to play. */
function giveBlitzRebate(
  state: GameState,
  player: PlayerState,
  use: { sourceKind: 'card' | 'innate'; powerId: string; markSlowAsFast?: boolean }
): void {
  if (state.phase !== 'fast_powers') return;
  const printed = use.sourceKind === 'card'
    ? ALL_POWERS[use.powerId].speed
    : spiritInnates(player.spiritId).find((innate) => innate.id === use.powerId)!.speed;
  const madeFast = printed === 'slow' && (use.markSlowAsFast || mayBeFast(player, use.sourceKind, use.powerId));
  if (!madeFast && !(use.sourceKind === 'innate' && printed === 'fast')) return;
  player.energy += 1;
  if (use.sourceKind === 'card') player.madeFast = [...(player.madeFast ?? []), use.powerId];
  addLog(state, 'spirit', `Blitz: ${player.name} gained 1 Energy for a Fast Power.`);
}

/** Opens the choice for an uncovered "any Element" space. The player may make it at any time in the turn. */
export function beginAnyElement(state: GameState, playerId: string): GameState {
  if (state.pending || state.winner || unsetAnyElements(getPlayer(state, playerId)) <= 0) return state;
  const next = cloneState(state);
  queuePending(next, {
    type: 'choose_elements', playerId, targetPlayerId: playerId, count: 1, chosen: [], fromTrack: true,
    title: 'Any Element: choose what your Presence track gives this turn',
  });
  return next;
}

export function cancelAnyElement(state: GameState): GameState {
  if (state.pending?.type !== 'choose_elements' || !state.pending.fromTrack) return state;
  const next = cloneState(state);
  advancePending(next);
  return settle(next);
}

/** Rituals of Terror: the Spirits start the Ritual together. The land can still be declined. */
export function beginRitual(state: GameState): GameState {
  if (state.pending || state.winner || !ritualLands(state).length) return state;
  const next = cloneState(state);
  queuePending(next, { type: 'effect_step', playerId: next.players[0].id, script: 'ritual', step: 0, data: { name: 'Ritual of Terror' } });
  return settle(next);
}

export function advanceFromPowersPhase(state: GameState): GameState {
  if (state.pending || state.winner) return state;
  const next = cloneState(state);

  if (next.phase === 'fast_powers') {
    next.phase = 'invader_phase';
    next.invaderSubPhase = 'blighted_island';
    addLog(next, 'system', '--- Invader Phase ---');
    return next;
  }

  if (next.phase === 'slow_powers') {
    runTimePasses(next);
    return settle(next);
  }

  return state;
}

// === INTERACTIVE PROMPT RESOLVERS ===
export function selectChooseOption(state: GameState, optionId: string): GameState {
  if (!state.pending || state.pending.type !== 'choose_option') return state;
  const next = cloneState(state);
  const p = next.pending!;
  if (p.type !== 'choose_option') return state;
  if (!p.options.some(option => option.id === optionId && !option.disabled)) return state;

  advancePending(next);
  if (p.callbackTag === 'push_unit' && next.pending?.type === 'push_tokens') {
    const unit = next.lands[next.pending.sourceLandId].invaders.find(u => u.id === optionId);
    return unit ? pushOneToken(next, unit.type, p.landId!, unit.id) : next;
  }
  if (p.callbackTag === 'gather_unit' && next.pending?.type === 'gather_tokens') {
    const unit = next.lands[p.landId!].invaders.find(u => u.id === optionId);
    return unit ? gatherOneToken(next, p.landId!, unit.type, unit.id) : next;
  }
  resolveChooseOption(next, p.callbackTag, optionId, p.playerId, p.landId, p.relatedPlayerId, p.effectKey);
  return settle(next);
}

export function toggleChooseElement(state: GameState, el: ElementType): GameState {
  if (!state.pending || state.pending.type !== 'choose_elements') return state;
  const next = cloneState(state);
  const p = next.pending!;
  if (p.type !== 'choose_elements') return state;

  const idx = p.chosen.indexOf(el);
  if (idx !== -1) {
    p.chosen.splice(idx, 1);
  } else if (p.chosen.length < p.count) {
    p.chosen.push(el);
  }
  return next;
}

export function confirmChooseElements(state: GameState): GameState {
  if (!state.pending || state.pending.type !== 'choose_elements') return state;
  const next = cloneState(state);
  const p = next.pending!;
  if (p.type !== 'choose_elements' || p.chosen.length !== p.count) return state;

  const target = getPlayer(next, p.targetPlayerId);
  const caster = getPlayer(next, p.playerId);
  if (p.fromTrack) {
    target.anyElements = [...(target.anyElements ?? []), ...p.chosen];
    addLog(next, 'spirit', `${target.name} set an any-Element space to ${p.chosen.join(', ')} this turn.`);
    advancePending(next);
    return settle(next);
  }
  for (const el of p.chosen) {
    target.bonusElements[el] = (target.bonusElements[el] ?? 0) + 1;
    if (caster.id !== target.id) {
      caster.bonusElements[el] = (caster.bonusElements[el] ?? 0) + 1;
    }
  }
  addLog(
    next,
    'power',
    `${target.name}${caster.id !== target.id ? ` and ${caster.name}` : ''} gained bonus Elements: ${p.chosen.join(', ')}.`
  );
  advancePending(next);
  return settle(next);
}

export function pushOneToken(
  state: GameState,
  tokenType: MovableTokenType,
  destLandId: string,
  unitId?: string
): GameState {
  if (!state.pending || state.pending.type !== 'push_tokens') return state;
  const next = cloneState(state);
  const p = next.pending!;
  if (p.type !== 'push_tokens') return state;
  if (!p.allowedTypes.includes(tokenType)) return state;

  const src = next.lands[p.sourceLandId];
  const dest = next.lands[destLandId];
  if (!src || !dest || !src.adjacentLandIds.includes(destLandId)) return state;
  if (p.destLandIds && !p.destLandIds.includes(destLandId)) return state;
  const movable = pushableUnits(src, p);
  if (unitId && !movable.some((u) => u.id === unitId)) return state;
  if (!unitId && askWhichUnit(next, src, movable, tokenType, 'push_unit', destLandId)) return settle(next);

  if (tokenType === 'dahan') {
    if (src.dahan <= 0) return state;
    moveDahan(next, src, dest, p.playerId);
    if (dest.invaders.length > 0) p.pushedIntoInvaderLand = true;
  } else if (tokenType === 'beasts' || tokenType === 'blight') {
    if (!countMovable(src, tokenType)) return state;
    src[tokenType] = (src[tokenType] ?? 0) - 1;
    dest[tokenType] = (dest[tokenType] ?? 0) + 1;
  } else {
    const pick = movable.find((u) => unitId ? u.id === unitId : u.type === tokenType);
    if (!pick) return state;
    src.invaders.splice(src.invaders.indexOf(pick), 1);
    dest.invaders.push(pick);
  }

  p.movedCount += 1;
  const tokenLabel = tokenType === 'dahan' ? 'Dahan' : tokenType[0].toUpperCase() + tokenType.slice(1);
  addLog(next, 'power', `Pushed 1 ${tokenLabel} from ${p.sourceLandId} -> ${destLandId}.`);

  const hasMoreInSrc = p.unitIds ? pushableUnits(src, p).length > 0 : hasMovableInLand(src, p.allowedTypes);

  if (p.movedCount >= p.maxCount || !hasMoreInSrc) {
    const tag = p.onCompleteTag;
    const playerId = p.playerId;
    const landId = p.sourceLandId;
    const pushedIntoInv = p.pushedIntoInvaderLand;
    advancePending(next);
    if (tag) {
      runPostCallback(next, tag, playerId, landId, {
        pushedIntoInvaderLand: pushedIntoInv,
      });
    }
  }
  return settle(next);
}

export function finishPushTokens(state: GameState): GameState {
  if (!state.pending || state.pending.type !== 'push_tokens') return state;
  const next = cloneState(state);
  const p = next.pending!;
  if (p.type !== 'push_tokens' || p.required) return state;
  const tag = p.onCompleteTag;
  const playerId = p.playerId;
  const landId = p.sourceLandId;
  const pushedIntoInv = p.pushedIntoInvaderLand;
  advancePending(next);
  if (tag) {
    runPostCallback(next, tag, playerId, landId, {
      pushedIntoInvaderLand: pushedIntoInv,
    });
  }
  return settle(next);
}

export function gatherOneToken(
  state: GameState,
  sourceLandId: string,
  tokenType: MovableTokenType,
  unitId?: string
): GameState {
  if (!state.pending || state.pending.type !== 'gather_tokens') return state;
  const next = cloneState(state);
  const p = next.pending!;
  if (p.type !== 'gather_tokens') return state;
  if (!p.allowedTypes.includes(tokenType)) return state;

  const src = next.lands[sourceLandId];
  const dest = next.lands[p.targetLandId];
  if (!src || !dest || !dest.adjacentLandIds.includes(sourceLandId)) return state;
  if (!unitId && askWhichUnit(next, src, src.invaders, tokenType, 'gather_unit', sourceLandId)) return settle(next);

  if (tokenType === 'dahan') {
    if (src.dahan <= 0) return state;
    moveDahan(next, src, dest, p.playerId);
  } else if (tokenType === 'beasts' || tokenType === 'blight') {
    if (!countMovable(src, tokenType)) return state;
    src[tokenType] = (src[tokenType] ?? 0) - 1;
    dest[tokenType] = (dest[tokenType] ?? 0) + 1;
  } else {
    const idx = src.invaders.findIndex((u) => unitId ? u.id === unitId : u.type === tokenType);
    if (idx === -1) return state;
    const [unit] = src.invaders.splice(idx, 1);
    dest.invaders.push(unit);
  }

  p.movedCount += 1;
  addLog(next, 'power', `Gathered 1 ${tokenType} from ${sourceLandId} -> ${p.targetLandId}.`);

  const hasMoreAdj = hasMovableInAdjacent(next, dest, p.allowedTypes);

  if (p.movedCount >= p.maxCount || !hasMoreAdj) {
    const tag = p.onCompleteTag;
    const playerId = p.playerId;
    const landId = p.targetLandId;
    advancePending(next);
    if (tag) {
      runPostCallback(next, tag, playerId, landId);
    }
  }
  return settle(next);
}

export function finishGatherTokens(state: GameState): GameState {
  if (!state.pending || state.pending.type !== 'gather_tokens') return state;
  const next = cloneState(state);
  const p = next.pending!;
  if (p.type !== 'gather_tokens' || p.required) return state;
  const tag = p.onCompleteTag;
  const playerId = p.playerId;
  const landId = p.targetLandId;
  advancePending(next);
  if (tag) {
    runPostCallback(next, tag, playerId, landId);
  }
  return settle(next);
}

export function assignDamageToUnit(
  state: GameState,
  unitId: string,
  amount = 1
): GameState {
  if (!state.pending || state.pending.type !== 'assign_damage') return state;
  const next = cloneState(state);
  const p = next.pending!;
  if (p.type !== 'assign_damage') return state;

  const land = next.lands[p.landId];
  const unit = strikable(next, land).find((u) => u.id === unitId);
  if (!land || !unit) return state;

  // Excess Damage may be wasted on one Invader to spare another.
  const deal = Math.min(amount, p.remainingDamage);
  if (deal <= 0) return state;

  p.remainingDamage -= deal;

  if (hurtInvader(next, p.landId, unit, deal)) {
    addLog(next, 'power', `${p.title} destroyed 1 ${unit.type} in ${p.landId}.`);
    if (p.fearOnDestroy) {
      const fearVal = p.fearOnDestroy;
      p.fearOnDestroy = 0;
      addFear(next, fearVal);
    }
  }

  if (p.remainingDamage <= 0 || strikable(next, land).length === 0) {
    advancePending(next);
  }
  return settle(next);
}

export function autoOptimizeRemainingDamage(state: GameState): GameState {
  if (!state.pending || state.pending.type !== 'assign_damage') return state;
  const next = cloneState(state);
  const p = next.pending!;
  if (p.type !== 'assign_damage') return state;

  const res = autoDistributeDamage(next, p.landId, p.remainingDamage);
  if (res.destroyed > 0 && p.fearOnDestroy) {
    addFear(next, p.fearOnDestroy);
  }
  addLog(
    next,
    'power',
    `${p.title} auto-distributed ${p.remainingDamage} Damage in ${p.landId} (${res.destroyed} destroyed).`
  );
  advancePending(next);
  return settle(next);
}

export function chooseBlightCascadeLand(state: GameState, landId: string): GameState {
  if (!state.pending || state.pending.type !== 'blight_cascade') return state;
  const next = cloneState(state);
  const p = next.pending!;
  if (p.type !== 'blight_cascade' || !p.validLandIds.includes(landId)) return state;

  advancePending(next);
  addBlightToLand(next, landId, true);
  return settle(next);
}

export function chooseDestroyPresenceLand(
  state: GameState,
  landId: string
): GameState {
  if (!state.pending || state.pending.type !== 'destroy_presence') return state;
  const next = cloneState(state);
  const p = next.pending!;
  if (p.type !== 'destroy_presence' || !p.validLandIds.includes(landId)) return state;

  const land = next.lands[landId];
  const player = getPlayer(next, p.playerId);
  if ((land.presence[player.id] ?? 0) <= 0) return state;

  destroyPresence(next, land, player.id);
  addLog(next, 'blight', `${player.name} destroyed 1 Presence in ${landId}.`);

  const remaining = [...p.remainingPlayerIds];
  advancePending(next);
  checkVictoryDefeat(next);
  if (next.winner) return settle(next);

  while (remaining.length > 0) {
    const nextPid = remaining.shift()!;
    if (getPresenceCountForPlayer(next, nextPid) > 0) {
      const nextPlayer = getPlayer(next, nextPid);
      const valid = landsWithPresence(next, nextPid).map((l) => l.id);
      const prefix = p.reason.split(':')[0] || 'Blighted Island';
      queuePending(
        next,
        {
          type: 'destroy_presence',
          playerId: nextPid,
          validLandIds: valid,
          reason: `${prefix}: ${nextPlayer.name} must destroy 1 Presence.`,
          remainingPlayerIds: remaining,
        },
        true
      );
      break;
    }
  }

  return settle(next);
}

export function chooseFearLand(state: GameState, landId: string): GameState {
  if (!state.pending || state.pending.type !== 'choose_fear_land') return state;
  const next = cloneState(state);
  const p = next.pending!;
  if (p.type !== 'choose_fear_land' || !p.validLandIds.includes(landId)) return state;

  const remainingFearIds = [...p.remainingFearIds];
  const effectKey = p.effectKey;
  advancePending(next);
  applyFearLandEffect(next, effectKey, landId);

  queueFearContinue(next, remainingFearIds);
  return settle(next);
}

/** Answers a Branch & Claw land choice. An empty id declines an optional one. */
export function chooseEffectLand(state: GameState, landId: string): GameState {
  if (state.pending?.type !== 'choose_effect_land') return state;
  if (landId ? !state.pending.validLandIds.includes(landId) : !state.pending.skipLabel) return state;
  const next = cloneState(state);
  const { effectKey } = state.pending;
  advancePending(next);
  answerEffect(next, effectKey, landId);
  return settle(next);
}

export function chooseRepeatPowerCard(state: GameState, cardId: string): GameState {
  if (!state.pending || state.pending.type !== 'repeat_power') return state;
  const next = cloneState(state);
  const p = next.pending!;
  if (p.type !== 'repeat_power') return state;

  const target = getPlayer(next, p.targetPlayerId);
  const card = ALL_POWERS[cardId];
  if (!card || !target.played.includes(cardId) || cardValue(next, target, cardId) > p.maxCost) return state;

  if (p.pay && target.repeatableCards.some((r) => r.cardId === cardId && r.pay)) return state;
  target.repeatableCards.push({ cardId, maxCost: p.maxCost, ...(p.pay ? { pay: true } : {}) });
  addLog(next, 'power', `${target.name} may Repeat ${card.name} this turn${p.pay ? ' by paying its cost again' : ''}.`);

  p.remainingRepeats -= 1;
  if (p.remainingRepeats <= 0) {
    advancePending(next);
  }
  return settle(next);
}

export function skipRepeatPower(state: GameState): GameState {
  if (!state.pending || state.pending.type !== 'repeat_power') return state;
  const next = cloneState(state);
  advancePending(next);
  return settle(next);
}

/** Runs everything that follows from the last change, until a player has to choose or nothing is left. */
function settle(state: GameState): GameState {
  for (let guard = 0; guard < 500; guard++) {
    syncOceans(state);
    drownAdrift(state);
    settleEffects(state, finishExplore);
    if (state.winner) { delete state.power; return state; }
    // Earlier effects can leave a Push or Gather with nothing left to move.
    const stale = state.pending;
    if (stale && moveIsStale(state, stale) && (stale.type === 'push_tokens' || stale.type === 'gather_tokens')) {
      advancePending(state);
      const tag = stale.onCompleteTag;
      if (tag) {
        const at = stale.type === 'push_tokens' ? stale.sourceLandId : stale.targetLandId;
        runPostCallback(state, tag, stale.playerId, at, stale.type === 'push_tokens' ? { pushedIntoInvaderLand: stale.pushedIntoInvaderLand } : undefined);
      }
      continue;
    }
    if (Object.values(state.lands).some((land) => land.isOcean && (land.invaders.length || land.dahan))) continue;
    if (state.pending || state.pendingQueue.length) return state;

    // Nothing is being resolved any more.
    delete state.power;
    syncOceans(state, true);
    if (queueVengeance(state)) continue;
    if (queueAftermath(state)) continue;
    if (state.uprising === 'due') {
      state.uprising = 'done';
      queuePending(state, { type: 'effect_step', playerId: state.players[0].id, script: 'uprising', step: 0, data: {} });
      continue;
    }
    const growing = state.phase === 'spirit_phase' && state.players.find((p) => p.chosenGrowthId && !p.growthDone);
    if (growing) {
      processNextGrowthAction(state, growing);
      continue;
    }
    judgeTable(state);
    return state;
  }
  throw new Error('The table did not settle.');
}

/** Ends the game on the extra conditions of Adversaries and Scenarios, between actions. */
function judgeTable(state: GameState): void {
  const end = (winner: 'spirits' | 'invaders', reason: string) => {
    if (state.winner) return;
    state.winner = winner;
    state.phase = 'game_over';
    state.winLossReason = reason;
    addLog(state, 'system', reason);
  };
  const lands = Object.values(state.lands);
  if (state.scenario === 'insurrection') {
    if (insurrectionGoalMet(state)) end('spirits', 'Insurrection Victory! The Dahan hold their own across the island.');
    if (lands.reduce((sum, land) => sum + land.dahan, 0) < 2 * state.players.length) {
      end('invaders', 'Insurrection Defeat! Fewer than 2 Dahan per player are left.');
    }
  }
  const proud = facing(state, 'england') && lands.find((land) => buildingCount(land) >= 7);
  if (proud) end('invaders', `England Defeat! ${proud.id} holds ${buildingCount(proud)} Towns and Cities, and the colony can stand on its own.`);
  if (state.scenario === 'heart' && state.turn > 1) {
    const lost = state.innerLandIds?.find((id) => buildingCount(state.lands[id]) > 0);
    if (lost) end('invaders', `Heart Defeat! The Invaders settled in the Inner land ${lost}.`);
  }
}

/** Lets the player pick which Invader moves when Damage or Strife makes them different. */
function askWhichUnit(state: GameState, source: LandState, units: InvaderUnit[], type: MovableTokenType, tag: string, landId: string): boolean {
  if (!state.pending) return false;
  const groups = distinctUnits(units.filter((u) => u.type === type));
  if (groups.length < 2) return false;
  const move = state.pending;
  state.pendingQueue.unshift(move);
  state.pending = {
    type: 'choose_option',
    playerId: 'playerId' in move ? move.playerId : state.players[0].id,
    title: tag === 'push_unit' ? `Push from ${source.id} to ${landId}` : `Gather from ${source.id}`,
    description: 'Choose which piece moves.',
    landId,
    options: groups.map(({ unit, count }) => ({ id: unit.id, label: describeUnit(state, unit), detail: `${count} in ${source.id}.` })),
    callbackTag: tag,
  };
  return true;
}

function finishExplore(state: GameState): void {
  const card = state.exploreCard!;
  const lands = exploreForCard(state, card);
  const count = lands.length;
  addLog(state, 'invader', `Explore (${card.label}, Stage ${card.stage}): ${count} ${count === 1 ? 'Explorer' : 'Explorers'} arrived.`);
  state.invaderSubPhase = 'advance';
  queueAfterExplore(state, lands, Boolean(card.hasEscalation));
}

export function chooseLandRushLand(state: GameState, landId: string): GameState {
  const pending = state.pending;
  if (pending?.type !== 'prussia_land_rush' || !pending.validLandIds.includes(landId)) return state;
  const next = cloneState(state);
  advancePending(next);
  const lastRush = !next.pending;
  addInvader(next, next.lands[landId], 'town');
  addLog(next, 'invader', `Land Rush added a Town to ${landId}.`);
  if (lastRush) queuePending(next, { type: 'effect_step', playerId: next.players[0].id, script: 'finish_explore', step: 0, data: {} });
  return settle(next);
}

/** Choke the Land with Green is offered once before each Ravage and Build step. True if it was just offered. */
function askChoke(state: GameState, kind: 'ravage' | 'build'): boolean {
  if (state.chokeAsked === kind) { delete state.chokeAsked; return false; }
  const card = kind === 'ravage' ? state.ravageCard : state.buildCard;
  if (!card || !state.players.some((p) => p.spiritId === 'green')) return false;
  const lands = Object.values(state.lands).filter((land) =>
    landMatchesInvaderCard(land, card) && (kind === 'ravage' ? canRavage(land) : canBuild(state, land)));
  if (!queueChokeTheLand(state, kind, lands)) return false;
  state.chokeAsked = kind;
  return true;
}

// === INVADER PHASE STEP-BY-STEP ===
export function stepInvaderPhase(state: GameState): GameState {
  if (state.phase !== 'invader_phase' || state.pending || state.winner) return state;
  const next = cloneState(state);

  switch (next.invaderSubPhase) {
    case 'blighted_island': {
      if (next.isBlightedIsland && next.blightCardId) {
        const card = BLIGHT_CARDS[next.blightCardId];
        if (card?.id === 'downward_spiral') {
          const playersWithPresence = next.players.filter(
            (p) => getPresenceCountForPlayer(next, p.id) > 0
          );
          if (playersWithPresence.length > 0) {
            const [first, ...rest] = playersWithPresence;
            const validLandIds = landsWithPresence(next, first.id).map((l) => l.id);
            queuePending(next, {
              type: 'destroy_presence',
              playerId: first.id,
              validLandIds,
              reason: `Downward Spiral: ${first.name} must destroy 1 Presence.`,
              remainingPlayerIds: rest.map((p) => p.id),
            });
            addLog(
              next,
              'blight',
              `Blighted Island (Downward Spiral): Each Spirit must destroy 1 Presence!`
            );
          }
        } else if (card?.id === 'memory_fades_to_dust') {
          for (const p of next.players) {
            const totalCards = p.hand.length + p.discard.length + p.played.length;
            const hasPresence = getPresenceCountForPlayer(next, p.id) > 0;
            if (totalCards > 0 && hasPresence) {
              queuePending(next, {
                type: 'choose_option',
                playerId: p.id,
                title: `Memory Fades to Dust (${p.name})`,
                description:
                  'At the start of each Invader Phase, each Spirit must Forget 1 Power Card or destroy 1 Presence.',
                options: [
                  {
                    id: 'forget_card',
                    label: 'Forget 1 Power Card',
                    detail: 'Permanently discard 1 Power Card from hand, discard, or play',
                  },
                  {
                    id: 'destroy_presence',
                    label: 'Destroy 1 Presence',
                    detail: 'Remove 1 of your Presence from the island',
                  },
                ],
                callbackTag: 'memory_fades_choice',
              });
            } else if (hasPresence) {
              const validLandIds = landsWithPresence(next, p.id).map((l) => l.id);
              queuePending(next, {
                type: 'destroy_presence',
                playerId: p.id,
                validLandIds,
                reason: `Memory Fades to Dust: ${p.name} must destroy 1 Presence.`,
                remainingPlayerIds: [],
              });
            }
          }
          addLog(
            next,
            'blight',
            `Blighted Island (Memory Fades to Dust): Each Spirit must Forget a Power Card or destroy 1 Presence!`
          );
        }
      }
      next.invaderSubPhase = 'fear';
      return settle(next);
    }

    case 'fear': {
      const after = next.immigrationSlot ? 'immigration' : 'ravage';
      if (next.scenario === 'terror') {
        addLog(next, 'fear', 'Earned Fear Cards wait for the Ritual of Terror.');
        next.noFearResolved = true;
        next.invaderSubPhase = after;
        return settle(next);
      }
      const earned = next.earnedFearCards.splice(0);
      next.noFearResolved = earned.length === 0;
      if (earned.length === 0) {
        addLog(next, 'fear', 'No earned Fear Cards to resolve this turn.');
        next.invaderSubPhase = after;
        return settle(next);
      }
      resolveNextFearCard(next, earned);
      next.invaderSubPhase = after;
      return settle(next);
    }

    case 'immigration': {
      if (!next.immigrationCard) {
        addLog(next, 'invader', 'High Immigration: No card in the extra Build slot.');
      } else {
        const times = facing(next, 'england', 6) && next.noFearResolved ? 2 : 1;
        queuePending(next, { type: 'effect_step', playerId: next.players[0].id, script: 'england_build', step: 0, data: { times } });
      }
      next.invaderSubPhase = 'ravage';
      return settle(next);
    }

    case 'ravage': {
      if (askChoke(next, 'ravage')) return settle(next);
      if (!next.ravageCard) {
        addLog(next, 'invader', 'Ravage: No Ravage card on Turn 1.');
      } else {
        const card = next.ravageCard;
        const matching = Object.values(next.lands).filter(
          (l) =>
            landMatchesInvaderCard(l, card) && canRavage(l)
        );
        if (matching.length === 0) {
          addLog(next, 'invader', `Ravage (${card.label}): No Invaders ravaged.`);
        } else if (next.scenario === 'insurrection' || facing(next, 'sweden')) {
          queuePending(next, {
            type: 'effect_step', playerId: next.players[0].id, script: 'ravage_lands', step: 0,
            data: { lands: matching.map((l) => l.id).join(',') },
          });
        } else {
          for (const land of matching) {
            if (next.winner) break;
            ravageLand(next, land);
          }
        }
      }
      checkVictoryDefeat(next);
      next.invaderSubPhase = 'build';
      return settle(next);
    }

    case 'build': {
      if (askChoke(next, 'build')) return settle(next);
      if (!next.buildCard) {
        addLog(next, 'invader', 'Build: No Build card.');
      } else {
        buildForCard(next, next.buildCard);
      }
      next.invaderSubPhase = 'explore';
      return settle(next);
    }

    case 'explore': {
      if (next.invaderDeck.length === 0) {
        next.winner = 'invaders';
        next.phase = 'game_over';
        next.winLossReason =
          'Time Defeat! The Invader Deck ran out before the Spirits could secure victory.';
        addLog(next, 'system', next.winLossReason);
        return settle(next);
      }

      const card = next.invaderDeck.shift()!;
      next.exploreCard = card;
      if (adversaryInPlay(next)?.def.id === 'prussia' && card.hasEscalation) {
        const lands = Object.values(next.lands);
        for (const boardId of next.boards) {
          const board = lands.filter(land => land.boardId === boardId && !land.isOcean);
          if (!board.some(land => land.invaders.some(unit => unit.type === 'town' || unit.type === 'city'))) continue;
          const validLandIds = board.filter(land => !land.invaders.some(unit => unit.type === 'town')).map(land => land.id);
          if (validLandIds.length) queuePending(next, { type: 'prussia_land_rush', boardId, validLandIds });
        }
      }
      if (facing(next, 'england') && card.hasEscalation) {
        queuePending(next, { type: 'effect_step', playerId: next.players[0].id, script: 'england_boom', step: 0, data: {} });
        queuePending(next, { type: 'effect_step', playerId: next.players[0].id, script: 'finish_explore', step: 0, data: {} });
        return settle(next);
      }
      if (!next.pending) finishExplore(next);
      return settle(next);
    }

    case 'advance': {
      if (next.immigrationSlot) {
        if (next.immigrationCard) next.invaderDiscard.push(next.immigrationCard);
        next.immigrationCard = next.ravageCard;
        if (next.ravageCard && next.ravageCard.stage >= 2 && !facing(next, 'england', 4)) {
          next.invaderDiscard.push(next.ravageCard);
          next.immigrationSlot = false;
          next.immigrationCard = null;
          addLog(next, 'invader', 'High Immigration ends: a Stage II card reached the extra Build slot.');
        }
      } else if (next.ravageCard) next.invaderDiscard.push(next.ravageCard);
      next.ravageCard = next.buildCard;
      next.buildCard = next.exploreCard;
      next.exploreCard = null;
      next.invaderSubPhase = null;
      next.phase = 'slow_powers';
      next.activePlayerIndex = 0;
      addLog(next, 'system', '--- Slow Powers Phase ---');
      return settle(next);
    }

    default:
      return settle(next);
  }
}

function runTimePasses(state: GameState): void {
  addLog(state, 'system', `--- Time Passes (End of Turn ${state.turn}) ---`);

  // Heal all damage & reset temporary land effects
  for (const land of Object.values(state.lands)) {
    for (const u of land.invaders) u.damage = 0;
    land.dahanDamage = 0;
    land.defend = 0;
    land.skipInvaderActions = false;
    land.dahanInvulnerable = false;
    land.dahanStrikeSimultaneous = false;
    land.preventBlight = false;
    delete land.skipRavage;
    delete land.skipBuild;
    delete land.skipExplore;
    delete land.ravageBecomesBuild;
    delete land.ravageTurnedBy;
    delete land.mistsBy;
    delete land.portents;
    delete land.dread;
    delete land.dahanHealthBonus;
    delete land.dahanWarded;
    delete land.vengeance;
    delete land.avenged;
  }

  delete state.strifeSapsHealth;
  delete state.exploreSkipsCoastal;
  delete state.diseaseHidesSource;
  delete state.buildBans;
  delete state.exploreAvoidsDahan;
  delete state.dahanGuard;
  delete state.beliefDefend;

  // Discard played cards & reset per-turn Spirit state
  for (const player of state.players) {
    for (const id of player.forgetAtEnd ?? []) {
      const at = player.played.indexOf(id);
      if (at < 0) continue;
      player.played.splice(at, 1);
      (ALL_POWERS[id].deck === 'minor' ? state.minorDiscard : state.majorDiscard).push(id);
      addLog(state, 'power', `${player.name} forgot ${ALL_POWERS[id].name}.`);
    }
    const spent = player.played.filter((id) => id !== player.aidCard);
    const hadConstancy = player.giftOfConstancyActive && spent.length > 0;
    player.discard.push(...spent);
    player.played = player.aidCard && player.played.includes(player.aidCard) ? [player.aidCard] : [];
    delete player.forgetAtEnd;
    delete player.thresholdCards;
    delete player.anyElements;
    delete player.madeFast;
    delete player.coastalRange;
    delete player.flexSpeedAllowed;
    delete player.flexSpeedUsed;
    delete player.turnPlays;
    delete player.entwinedWith;
    player.resolvedPowers = [];
    player.repeatableCards = [];
    player.growthDone = false;
    player.chosenGrowthId = null;
    player.remainingGrowthActions = [];
    player.reclaimOneUsedThisTurn = false;
    player.readyForNextPhase = false;
    player.bonusElements = {};
    player.slowAsFastAllowed = 0;
    player.slowAsFastUsed = 0;
    player.giftOfConstancyActive = false;
    player.encompassingWardDefend = 0;
    player.bonusRange = 0;

    if (hadConstancy) {
      queuePending(state, {
        type: 'reclaim_one',
        playerId: player.id,
        source: 'gift_of_constancy',
      });
    }
  }

  state.turn += 1;
  state.phase = 'spirit_phase';
  state.activePlayerIndex = 0;
  addLog(state, 'system', `=== Turn ${state.turn}: Spirit Phase ===`);
}

// === SAVE / LOAD ===
const SAVE_KEY = 'spirit_island_sim_save_v1';

function presenceTargets(state: GameState, playerId: string, range: number, terrains?: TerrainType[], into?: PresenceArea) {
  if (into === 'ocean') return Object.values(state.lands).filter(land => land.isOcean).map(land => land.id);
  const origins = landsWithPresence(state, playerId).map(land => land.id);
  const player = getPlayer(state, playerId);
  const inRange = getLandsWithinRange(state, origins, range).filter(id => canHoldPresence(player, state.lands[id], false));
  if (into) return inRange.filter(id => !state.lands[id].isOcean && matchesLandFilter(state.lands[id], into === 'dahan' ? 'has_dahan' : into));
  return terrains?.length ? inRange.filter(id => terrains.includes(state.lands[id].terrain)) : inRange;
}

// Older saves include their old map graph and cached targets. Restore the board
// underneath the existing position without running setup or moving any pieces.
export function restoreBoardMap(state: GameState): GameState {
  if (state.boardMapVersion === 1) return state;
  const restored = cloneState(state);
  const neighbors = getBoardNeighbors(restored.boards);
  for (const land of Object.values(restored.lands)) {
    const printed = BOARD_TEMPLATES[land.boardId].lands[land.landNumber - 1];
    land.terrain = printed.terrain;
    land.isCoastal = printed.isCoastal;
    land.adjacentLandIds = neighbors[land.id];
  }
  restored.boardMapVersion = 1;
  for (const action of [restored.pending, ...restored.pendingQueue]) {
    if (action?.type === 'place_presence') {
      action.validLandIds = presenceTargets(restored, action.playerId, action.range, action.terrainFilter, action.into);
    } else if (action?.type === 'target_power' && action.targetDef.targetType === 'land') {
      const player = getPlayer(restored, action.playerId);
      const extraRange = action.sourceKind === 'card' ? getPowerExtraRange(player, action.powerId) : 0;
      action.validLandIds = getValidTargetLands(restored, player, action.targetDef, action.useShadowsReach, extraRange);
    } else if (action?.type === 'blight_cascade') {
      action.validLandIds = [...neighbors[action.sourceLandId]];
    }
  }
  if (restored.pending?.type === 'place_presence' && restored.pending.validLandIds.length === 0) {
    const player = getPlayer(restored, restored.pending.playerId);
    advancePending(restored);
    if (!player.growthDone) processNextGrowthAction(restored, player);
  }
  return restored;
}

export function saveGameToStorage(state: GameState): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

export function loadGameFromStorage(): GameState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    return restoreBoardMap(JSON.parse(raw) as GameState);
  } catch {
    return null;
  }
}

export function clearSavedGame(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // ignore
  }
}
