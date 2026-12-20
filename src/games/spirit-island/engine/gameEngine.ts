import { BOARD_TEMPLATES, buildInitialLands, getBoardNeighbors } from './boards';
import { PRUSSIA, prussiaInvaderDeck, readPrussiaLevel } from './prussia';
import {
  addBlightToLand,
  addFear,
  addLog,
  advancePending,
  autoDistributeDamage,
  canBuild,
  canRavage,
  cardPlaysUsed,
  countMovable,
  checkVictoryDefeat,
  cloneState,
  destroyInvaderUnit,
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
  invaderHealth,
  landMatchesInvaderCard,
  meetsElementThreshold,
  nextUnitId,
  powerThresholdMet,
  preventInvaderAction,
  queuePending,
} from './coreOps';
import { answerEffect, describeUnit, distinctUnits, queueFearContinue, settleEffects } from './branchAndClawEffects';
import { addInvader, buildInLand, ravageLand } from './invaderActions';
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
import { SPIRITS } from './spirits';
import { BRANCH_AND_CLAW_BLIGHT, BRANCH_AND_CLAW_FEARS, BRANCH_AND_CLAW_MAJORS, BRANCH_AND_CLAW_POWERS } from './branchAndClaw';
import {
  BoardId,
  ElementType,
  GameConfig,
  GameState,
  GrowthActionDef,
  InvaderCard,
  LandState,
  MovableTokenType,
  PlayerState,
  TerrainType,
} from './types';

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
      const dahan2Lands = Object.values(state.lands).filter(
        (l) => l.boardId === b && l.dahan === 2
      );
      for (const land of dahan2Lands) {
        addP(land, 2);
      }
      break;
    }
    case 'green': {
      const jungles = Object.values(state.lands)
        .filter((l) => l.boardId === b && l.terrain === 'jungle')
        .sort((a, b2) => a.landNumber - b2.landNumber);
      const wet = findHighestLandOfTerrain(state.lands, b, 'wetlands');
      if (jungles[0]) addP(jungles[0], 1);
      if (wet) addP(wet, 2);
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
  const initialBlight = config.useBlightedIslandCard
    ? numPlayers * 2 + 1
    : numPlayers * 5;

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
  const fearCount = PRUSSIA[prussiaLevel ?? 0].fear.reduce<number>((total, count) => total + count, 0);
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
  const invaderDeck = prussiaInvaderDeck(buildInvaderDeck(rng), prussiaLevel);

  const state: GameState = {
    seed: rngHolder.seed,
    rng: rngHolder.rng,
    boardMapVersion: 1,
    useBranchAndClawPowers: config.useBranchAndClawPowers ?? false,
    prussiaLevel,
    turn: 1,
    phase: 'spirit_phase',
    invaderSubPhase: null,
    activePlayerIndex: 0,
    boards: boardIds,
    lands,
    players,
    fearPool: numPlayers * 4,
    fearPoolMax: numPlayers * 4,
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

  // Official Initial Explore before Turn 1
  const firstCard = state.invaderDeck.shift() ?? null;
  if (firstCard) {
    const exploredCount = exploreMatchingLands(state, firstCard);
    state.buildCard = firstCard;
    addLog(
      state,
      'invader',
      `Initial Setup Explore: ${firstCard.label} — ${exploredCount} ${exploredCount === 1 ? 'Explorer' : 'Explorers'} arrived. (${firstCard.label} now in Build slot for Turn 1.)`
    );
  }

  addLog(
    state,
    'system',
    `Game started with ${numPlayers} ${numPlayers === 1 ? 'Spirit' : 'Spirits'}: ${players
      .map((p) => `${p.name} (${SPIRITS[p.spiritId].name})`)
      .join(', ')}.`
  );

  return state;
}

export function canExploreInto(state: GameState, land: LandState): boolean {
  if (land.skipInvaderActions || land.skipExplore) return false;
  if (land.isCoastal) return !state.exploreSkipsCoastal;
  return [land.id, ...land.adjacentLandIds].some((id) => {
    const source = state.lands[id];
    return source && !(state.diseaseHidesSource && source.disease) &&
      source.invaders.some((u) => u.type === 'town' || u.type === 'city');
  });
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
  return next;
}

function processNextGrowthAction(state: GameState, player: PlayerState): void {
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
    } else if (action.type === 'add_presence') {
      const spirit = SPIRITS[player.spiritId];
      const canEnergy = player.energyTrackRevealed < spirit.energyTrack.length;
      const canPlays = player.playsTrackRevealed < spirit.playsTrack.length;
      if (!canEnergy && !canPlays) {
        addLog(state, 'spirit', `${player.name} has no more Presence on tracks to place.`);
        continue;
      }
      const validLandIds = presenceTargets(state, player.id, action.range, action.terrainFilter);
      if (validLandIds.length === 0) continue;

      queuePending(state, {
        type: 'place_presence',
        playerId: player.id,
        range: action.range,
        terrainFilter: action.terrainFilter,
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

  if (pending.selectedTrack === 'energy') {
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
  addLog(
    next,
    'spirit',
    `${player.name} placed Presence in ${landId} from ${pending.selectedTrack === 'energy' ? 'Energy' : 'Card Plays'} track.`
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
  const inPlayed = player.played.indexOf(cardId);
  if (inPlayed !== -1) {
    // Unplay card and refund energy
    player.played.splice(inPlayed, 1);
    player.hand.push(cardId);
    player.energy += card.cost;
    return next;
  }

  const inHand = player.hand.indexOf(cardId);
  if (inHand === -1) return state;

  const maxPlays = getMaxCardPlays(player);
  if (cardPlaysUsed(player) >= maxPlays) return state;
  if (player.energy < card.cost) return state;

  player.hand.splice(inHand, 1);
  player.played.push(cardId);
  player.energy -= card.cost;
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

  const scourIsFast = powerId === 'scour_the_land' && state.phase === 'fast_powers' && powerThresholdMet(player, powerId);
  const speed =
    sourceKind === 'card'
      ? scourIsFast ? 'fast' : ALL_POWERS[powerId]?.speed
      : SPIRITS[player.spiritId].innate.speed;

  if (!speed) {
    return { canUse: false, isRepeat: false, usesSlowAsFast: false, reason: 'Unknown power' };
  }

  // Innate element check
  if (sourceKind === 'innate') {
    const spirit = SPIRITS[player.spiritId];
    const els = getPlayerElements(player);
    const anyTier = spirit.innate.tiers.some((t) =>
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
      ? player.repeatableCards.find((r) => r.cardId === powerId)
      : undefined;

  if (alreadyResolved && !repeatEntry) {
    return { canUse: false, isRepeat: false, usesSlowAsFast: false, reason: 'Already resolved' };
  }

  // Sky Stretches to Shore works in either direction.
  const flexible = (player.flexSpeedUsed ?? 0) < (player.flexSpeedAllowed ?? 0);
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
  const spirit = SPIRITS[nextPlayer.spiritId];

  const targetDef =
    sourceKind === 'card' ? ALL_POWERS[powerId].target : spirit.innate.target;
  const powerName =
    sourceKind === 'card' ? ALL_POWERS[powerId].name : spirit.innate.name;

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

  if (pending.isRepeat && !pending.isThresholdRepeat) {
    const idx = player.repeatableCards.findIndex((r) => r.cardId === pending.powerId);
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
    resolveInnatePower(next, player, targetId);
  }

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
    return next;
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
  if (!unitId && askWhichUnit(next, src, tokenType, 'push_unit', destLandId)) return settle(next);

  if (tokenType === 'dahan') {
    if (src.dahan <= 0) return state;
    src.dahan -= 1;
    dest.dahan += 1;
    if (dest.invaders.length > 0) p.pushedIntoInvaderLand = true;
    // Thunderspeaker: Ally of the Dahan
    const mover = getPlayer(next, p.playerId);
    if (mover.spiritId === 'thunderspeaker' && (src.presence[mover.id] ?? 0) > 0) {
      src.presence[mover.id] -= 1;
      if (src.presence[mover.id] <= 0) delete src.presence[mover.id];
      dest.presence[mover.id] = (dest.presence[mover.id] ?? 0) + 1;
      addLog(
        next,
        'spirit',
        `Ally of the Dahan: 1 Presence of ${mover.name} marched from ${src.id} -> ${dest.id}!`
      );
    }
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
  const tokenLabel = tokenType === 'dahan' ? 'Dahan' : tokenType[0].toUpperCase() + tokenType.slice(1);
  addLog(next, 'power', `Pushed 1 ${tokenLabel} from ${p.sourceLandId} -> ${destLandId}.`);

  const hasMoreInSrc = hasMovableInLand(src, p.allowedTypes);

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
  if (!unitId && askWhichUnit(next, src, tokenType, 'gather_unit', sourceLandId)) return settle(next);

  if (tokenType === 'dahan') {
    if (src.dahan <= 0) return state;
    src.dahan -= 1;
    dest.dahan += 1;
    // Thunderspeaker: Ally of the Dahan
    const mover = getPlayer(next, p.playerId);
    if (mover.spiritId === 'thunderspeaker' && (src.presence[mover.id] ?? 0) > 0) {
      src.presence[mover.id] -= 1;
      if (src.presence[mover.id] <= 0) delete src.presence[mover.id];
      dest.presence[mover.id] = (dest.presence[mover.id] ?? 0) + 1;
      addLog(
        next,
        'spirit',
        `Ally of the Dahan: 1 Presence of ${mover.name} marched from ${src.id} -> ${dest.id}!`
      );
    }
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
  const unit = land?.invaders.find((u) => u.id === unitId);
  if (!land || !unit) return state;

  const hpLeft = invaderHealth(next, unit) - unit.damage;
  const deal = Math.min(amount, p.remainingDamage, hpLeft);
  if (deal <= 0) return state;

  unit.damage += deal;
  p.remainingDamage -= deal;

  if (unit.damage >= invaderHealth(next, unit)) {
    destroyInvaderUnit(next, p.landId, unit.id);
    addLog(next, 'power', `${p.title} destroyed 1 ${unit.type} in ${p.landId}.`);
    if (p.fearOnDestroy) {
      const fearVal = p.fearOnDestroy;
      p.fearOnDestroy = 0;
      addFear(next, fearVal);
    }
  }

  if (p.remainingDamage <= 0 || land.invaders.length === 0) {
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

  land.presence[player.id] -= 1;
  if (land.presence[player.id] <= 0) delete land.presence[player.id];
  addLog(next, 'blight', `${player.name} destroyed 1 Presence in ${landId}.`);

  const remaining = [...p.remainingPlayerIds];
  advancePending(next);
  checkVictoryDefeat(next);
  if (next.winner) return settle(next);

  while (remaining.length > 0) {
    const nextPid = remaining.shift()!;
    if (getPresenceCountForPlayer(next, nextPid) > 0) {
      const nextPlayer = getPlayer(next, nextPid);
      const valid = Object.values(next.lands)
        .filter((l) => (l.presence[nextPid] ?? 0) > 0)
        .map((l) => l.id);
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
  if (!card || !target.played.includes(cardId) || card.cost > p.maxCost) return state;

  target.repeatableCards.push({ cardId, maxCost: p.maxCost });
  addLog(next, 'power', `${target.name} may Repeat ${card.name} this turn!`);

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

function exploreMatchingLands(state: GameState, card: InvaderCard): number {
  let count = 0;
  for (const land of Object.values(state.lands)) {
    if (!landMatchesInvaderCard(land, card) || !canExploreInto(state, land)) continue;
    if (preventInvaderAction(state, land, 'wilds')) continue;
    addInvader(state, land, 'explorer');
    count++;
  }
  return count;
}

const settle = (state: GameState): GameState => settleEffects(state, finishExplore);

/** Lets the player pick which Invader moves when Damage or Strife makes them different. */
function askWhichUnit(state: GameState, source: LandState, type: MovableTokenType, tag: string, landId: string): boolean {
  if (!state.pending) return false;
  const groups = distinctUnits(source.invaders.filter((u) => u.type === type));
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
  const count = exploreMatchingLands(state, card);
  addLog(state, 'invader', `Explore (${card.label}, Stage ${card.stage}): ${count} ${count === 1 ? 'Explorer' : 'Explorers'} arrived.`);
  state.invaderSubPhase = 'advance';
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
            const validLandIds = Object.values(next.lands)
              .filter((l) => (l.presence[first.id] ?? 0) > 0)
              .map((l) => l.id);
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
              const validLandIds = Object.values(next.lands)
                .filter((l) => (l.presence[p.id] ?? 0) > 0)
                .map((l) => l.id);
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
      const earned = next.earnedFearCards.splice(0);
      if (earned.length === 0) {
        addLog(next, 'fear', 'No earned Fear Cards to resolve this turn.');
        next.invaderSubPhase = 'ravage';
        return settle(next);
      }
      const paused = resolveNextFearCard(next, earned);
      next.invaderSubPhase = 'ravage';
      if (paused) return settle(next);
      return settle(next);
    }

    case 'ravage': {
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
      if (!next.buildCard) {
        addLog(next, 'invader', 'Build: No Build card.');
      } else {
        const card = next.buildCard;
        let townsBuilt = 0;
        let citiesBuilt = 0;
        for (const land of Object.values(next.lands)) {
          if (landMatchesInvaderCard(land, card) && canBuild(land)) {
            const buildType = buildInLand(next, land);
            if (buildType === 'city') citiesBuilt += 1;
            else if (buildType === 'town') townsBuilt += 1;
          }
        }
        addLog(
          next,
          'invader',
          (() => {
            const parts: string[] = [];
            if (townsBuilt > 0) parts.push(`${townsBuilt} ${townsBuilt === 1 ? 'Town' : 'Towns'}`);
            if (citiesBuilt > 0) parts.push(`${citiesBuilt} ${citiesBuilt === 1 ? 'City' : 'Cities'}`);
            return `Build (${card.label}): Built ${parts.length ? parts.join(' and ') : 'nothing'}.`;
          })()
        );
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
      if (next.prussiaLevel != null && card.hasEscalation) {
        const lands = Object.values(next.lands);
        for (const boardId of next.boards) {
          const board = lands.filter(land => land.boardId === boardId);
          if (!board.some(land => land.invaders.some(unit => unit.type === 'town' || unit.type === 'city'))) continue;
          const validLandIds = board.filter(land => !land.invaders.some(unit => unit.type === 'town')).map(land => land.id);
          if (validLandIds.length) queuePending(next, { type: 'prussia_land_rush', boardId, validLandIds });
        }
      }
      if (!next.pending) finishExplore(next);
      return settle(next);
    }

    case 'advance': {
      if (next.ravageCard) next.invaderDiscard.push(next.ravageCard);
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
    delete land.dahanHealthBonus;
  }

  delete state.strifeSapsHealth;
  delete state.exploreSkipsCoastal;
  delete state.diseaseHidesSource;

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
    delete player.coastalRange;
    delete player.flexSpeedAllowed;
    delete player.flexSpeedUsed;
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

function presenceTargets(state: GameState, playerId: string, range: number, terrains?: TerrainType[]) {
  const origins = Object.values(state.lands).filter(land => land.presence[playerId] > 0).map(land => land.id);
  const inRange = getLandsWithinRange(state, origins, range);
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
      action.validLandIds = presenceTargets(restored, action.playerId, action.range, action.terrainFilter);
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
