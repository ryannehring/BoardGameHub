import { resolveGameSeed, stepMulberry32 } from '../../hub/random';
import {
  BOARD_SPACES,
  BOARD_SPACE_ORDER,
  CARDS,
  CONFLICTS,
  CONTRACTS,
  FACTION_META,
  INTRIGUES,
  LEADERS,
  OBSERVATION_POSTS,
  OBSERVATION_POST_ORDER,
  PLAYER_COLORS,
  PUBLIC_CONTRACT_IDS,
  STARTER_DECK_LIST,
} from './data';
import type {
  BoardSpaceId,
  CardInstance,
  ChoiceOption,
  CombatParticipantSummary,
  ConflictReward,
  DuneAction,
  DuneUprisingState,
  FactionId,
  IntrigueInstance,
  ObservationPostId,
  PendingPrompt,
  PlayerState,
  ResourceBundle,
  SetupPlayerConfig,
} from './types';

// ── Deterministic PRNG (pure Mulberry32 step stored in state.rngState) ──

function nextRandom(state: DuneUprisingState): number {
  const step = stepMulberry32(state.rngState);
  state.rngState = step.state;
  return step.value;
}

function shuffleInPlace<T>(state: DuneUprisingState, arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(nextRandom(state) * (i + 1));
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return arr;
}

function allocUid(state: DuneUprisingState, prefix: string): string {
  const id = state.nextUid;
  state.nextUid += 1;
  return `${prefix}-${id}`;
}

function cloneState(state: DuneUprisingState): DuneUprisingState {
  return JSON.parse(JSON.stringify(state)) as DuneUprisingState;
}

function possessiveName(player: PlayerState): string {
  return player.name === 'You' ? 'Your' : `${player.name}'s`;
}

function verbFor(player: PlayerState, pluralForYou: string, singularForOthers: string): string {
  return player.name === 'You' ? pluralForYou : singularForOthers;
}

function addLog(state: DuneUprisingState, text: string, playerId?: string): void {
  const id = (state.log[0]?.id ?? 0) + 1;
  state.log.unshift({
    id,
    round: state.round,
    phase: state.phase,
    playerId,
    text,
  });
  if (state.log.length > 200) {
    state.log.length = 200;
  }
}

export function getPlayer(state: DuneUprisingState, playerId: string): PlayerState {
  const found = state.players.find((p) => p.id === playerId);
  if (!found) throw new Error(`Unknown player: ${playerId}`);
  return found;
}

export function getActivePrompt(state: DuneUprisingState): PendingPrompt | null {
  return state.pendingPrompts[0] ?? null;
}

export function getCurrentActorId(state: DuneUprisingState): string | null {
  if (state.phase === 'game-over') return null;
  const prompt = getActivePrompt(state);
  if (prompt) return prompt.playerId;
  return state.players[state.activePlayerIndex]?.id ?? null;
}

export function getPlayerConflictStrength(player: PlayerState): number {
  return player.conflictTroops * 2 + player.conflictSandworms * 3 + player.conflictSwords;
}

export function getSwordmasterCost(state: DuneUprisingState): number {
  return state.swordmasterClaimed ? 6 : 8;
}

export function isSandwormBlockedThisRound(state: DuneUprisingState): boolean {
  if (!state.activeConflictId) return false;
  const conflict = CONFLICTS[state.activeConflictId];
  return Boolean(conflict?.shieldWallProtected && state.shieldWallIntact);
}

export function getOpenObservationPosts(state: DuneUprisingState): ObservationPostId[] {
  return OBSERVATION_POST_ORDER.filter((postId) => !state.observationPosts[postId]);
}

export function getPlayerSpyPostForSpace(
  state: DuneUprisingState,
  playerId: string,
  spaceId: BoardSpaceId
): ObservationPostId | null {
  const space = BOARD_SPACES[spaceId];
  for (const postId of space.linkedPosts) {
    if (state.observationPosts[postId] === playerId) {
      return postId;
    }
  }
  return null;
}

// ── Setup ──

export function createInitialState(
  configs: SetupPlayerConfig[],
  seedInput?: number | string
): DuneUprisingState {
  if (configs.length < 2 || configs.length > 4) {
    throw new Error('Dune: Imperium – Uprising supports 2 to 4 players.');
  }

  const seed = resolveGameSeed(seedInput);
  const state: DuneUprisingState = {
    seed,
    rngState: seed | 0,
    nextUid: 1,
    round: 1,
    maxRounds: 10,
    phase: 'agent-turns',
    firstPlayerIndex: 0,
    activePlayerIndex: 0,
    players: [],
    occupiedSpaces: {},
    observationPosts: {},
    makerSpice: {
      'imperial-basin': 0,
      'hagga-basin': 0,
      'deep-desert': 0,
    },
    controlMarkers: {
      arrakeen: null,
      'spice-refinery': null,
      'imperial-basin': null,
    },
    alliances: {
      emperor: null,
      guild: null,
      'bene-gesserit': null,
      fremen: null,
    },
    shieldWallIntact: true,
    swordmasterClaimed: false,
    imperiumDeck: [],
    imperiumRow: [],
    prepareTheWayStock: 8,
    spiceMustFlowStock: 10,
    conflictDeck: [],
    activeConflictId: null,
    intrigueDeck: [],
    contractDeck: [],
    contractMarket: [],
    pendingPrompts: [],
    advanceTurnAfterPrompts: false,
    lastCombatReport: null,
    winnerIds: [],
    log: [],
  };

  // Build Imperium Deck
  const imperiumCards: CardInstance[] = [];
  for (const def of Object.values(CARDS)) {
    if (def.category !== 'imperium') continue;
    for (let i = 0; i < def.copies; i += 1) {
      imperiumCards.push({ uid: allocUid(state, 'imp'), defId: def.id });
    }
  }
  shuffleInPlace(state, imperiumCards);
  state.imperiumDeck = imperiumCards;
  for (let i = 0; i < 5; i += 1) {
    const next = state.imperiumDeck.pop();
    if (next) state.imperiumRow.push(next);
  }

  // Build Conflict Deck: 1 Stage I + 5 Stage II + 4 Stage III (10 rounds total)
  const stage1 = Object.values(CONFLICTS)
    .filter((c) => c.stage === 1)
    .map((c) => c.id);
  const stage2 = Object.values(CONFLICTS)
    .filter((c) => c.stage === 2)
    .map((c) => c.id);
  const stage3 = Object.values(CONFLICTS)
    .filter((c) => c.stage === 3)
    .map((c) => c.id);
  shuffleInPlace(state, stage1);
  shuffleInPlace(state, stage2);
  shuffleInPlace(state, stage3);
  // Stack so pop() draws Stage I first, then Stage II, then Stage III
  const orderedConflicts = [
    ...stage1.slice(0, 1),
    ...stage2.slice(0, 5),
    ...stage3.slice(0, 4),
  ];
  state.conflictDeck = orderedConflicts.reverse();

  // Build Intrigue Deck
  const intrigues: IntrigueInstance[] = [];
  for (const def of Object.values(INTRIGUES)) {
    for (let i = 0; i < def.copies; i += 1) {
      intrigues.push({ uid: allocUid(state, 'int'), defId: def.id });
    }
  }
  shuffleInPlace(state, intrigues);
  state.intrigueDeck = intrigues;

  // Build Contract Deck & 2-card Contract Market
  state.contractDeck = shuffleInPlace(state, [...PUBLIC_CONTRACT_IDS]);
  for (let i = 0; i < 2; i += 1) {
    const cId = state.contractDeck.pop();
    if (cId) state.contractMarket.push(cId);
  }

  // Create Players
  state.players = configs.map((cfg, idx) => {
    const id = cfg.id ?? `p${idx + 1}`;
    const starterList =
      cfg.leaderId === 'staban-tuek'
        ? STARTER_DECK_LIST.filter((c) => c !== 'diplomacy')
        : [...STARTER_DECK_LIST];

    const deck: CardInstance[] = starterList.map((defId) => ({
      uid: allocUid(state, `s${idx + 1}`),
      defId,
    }));
    shuffleInPlace(state, deck);

    const player: PlayerState = {
      id,
      name: cfg.name,
      color: PLAYER_COLORS[idx % PLAYER_COLORS.length]!,
      isAi: cfg.isAi,
      leaderId: cfg.leaderId,
      vp: configs.length === 4 ? 1 : 0, // Standard 4-player starts at 1 VP
      spice: 0,
      solari: 0,
      water: 1,
      garrison: 3,
      conflictTroops: 0,
      conflictSandworms: 0,
      conflictSwords: 0,
      agentsTotal: 2,
      agentsAvailable: 2,
      spiesAvailable: 3,
      hasMakerHooks: false,
      hasHighCouncil: false,
      hasSwordmaster: false,
      hasRevealed: false,
      revealPersuasion: 0,
      revealBonusPersuasion: 0,
      feydTrack: 0,
      jessicaMemories: 0,
      jessicaReverendMother: false,
      jessicaUsedRepeatThisRound: false,
      influence: {
        emperor: 0,
        guild: 0,
        'bene-gesserit': 0,
        fremen: 0,
      },
      factionVpClaimed: {
        emperor: false,
        guild: false,
        'bene-gesserit': false,
        fremen: false,
      },
      deck,
      hand: [],
      playArea: [],
      discard: [],
      intrigues: [],
      contracts: cfg.leaderId === 'shaddam-iv' ? ['con-sardaukar-1', 'con-sardaukar-2'] : [],
      completedContracts: [],
      combatPassed: false,
      playedCombatIntrigues: [],
    };
    return player;
  });

  // Leader starting setups
  for (const player of state.players) {
    if (player.leaderId === 'staban-tuek') {
      // Staban Tuek starts with 1 Spy on Imperial Court / Arrakeen Gate Post
      const startPost = getOpenObservationPosts(state)[0];
      if (startPost && player.spiesAvailable > 0) {
        state.observationPosts[startPost] = player.id;
        player.spiesAvailable -= 1;
      }
    }
    drawCards(state, player, 5);
  }

  // Flip Round 1 Conflict
  state.activeConflictId = state.conflictDeck.pop() ?? null;
  const firstConflict = state.activeConflictId ? CONFLICTS[state.activeConflictId] : null;
  addLog(
    state,
    `Round 1 begins! Conflict I revealed: ${firstConflict?.name ?? 'Unknown'}. The Shield Wall stands intact.`
  );

  return state;
}

// ── Core Deck & Resource Helpers ──

function drawCards(state: DuneUprisingState, player: PlayerState, count: number): number {
  let drawn = 0;
  for (let i = 0; i < count; i += 1) {
    if (player.deck.length === 0) {
      if (player.discard.length === 0) break;
      player.deck = shuffleInPlace(state, [...player.discard]);
      player.discard = [];
    }
    const card = player.deck.pop();
    if (card) {
      player.hand.push(card);
      drawn += 1;
    }
  }
  return drawn;
}

function drawIntrigue(state: DuneUprisingState, player: PlayerState, count = 1): number {
  let drawn = 0;
  for (let i = 0; i < count; i += 1) {
    const next = state.intrigueDeck.pop();
    if (!next) break;
    player.intrigues.push(next);
    drawn += 1;
  }
  return drawn;
}

function gainInfluence(
  state: DuneUprisingState,
  player: PlayerState,
  faction: FactionId,
  amount = 1
): void {
  const prev = player.influence[faction];
  const next = Math.min(6, prev + amount);
  if (next === prev) return;
  player.influence[faction] = next;
  addLog(
    state,
    `${player.name} rose to ${next} ${FACTION_META[faction].name} Influence.`,
    player.id
  );

  // Princess Irulan Passive: Emperor Influence grants +1 Solari (+1 Intrigue at 2+)
  if (player.leaderId === 'princess-irulan' && faction === 'emperor') {
    player.solari += 1;
    let extra = '+1 Solari';
    if (next >= 2 && drawIntrigue(state, player, 1) > 0) {
      extra += ' & +1 Intrigue';
    }
    addLog(state, `${player.name} triggered Imperial Birthright (${extra}).`, player.id);
  }

  // Lady Jessica Memory on Bene Gesserit
  if (player.leaderId === 'lady-jessica' && faction === 'bene-gesserit') {
    gainJessicaMemory(state, player, 1);
  }

  // 2-Influence VP milestone
  if (next >= 2 && !player.factionVpClaimed[faction]) {
    player.factionVpClaimed[faction] = true;
    player.vp += 1;
    addLog(
      state,
      `${player.name} reached 2 ${FACTION_META[faction].name} Influence and earned +1 point!`,
      player.id
    );
    // Lady Margot Fenring passive: reaching 2 Influence with any faction places 1 Spy (or +2 Solari)
    if (player.leaderId === 'margot-fenring') {
      if (player.spiesAvailable > 0 && getOpenObservationPosts(state).length > 0) {
        queuePlaceSpy(state, player.id, 'Arrakis Informant (2 Influence)', true);
      } else {
        player.solari += 2;
        addLog(
          state,
          `${player.name} triggered Arrakis Informant (+2 Solari).`,
          player.id
        );
      }
    }
  }

  // 4+ Influence Alliance Token (claim or steal if strictly higher than current holder)
  if (next >= 4) {
    const holderId = state.alliances[faction];
    if (holderId !== player.id) {
      const holderInf = holderId ? getPlayer(state, holderId).influence[faction] : 0;
      if (!holderId || next > holderInf) {
        if (holderId) {
          const prevHolder = getPlayer(state, holderId);
          prevHolder.vp = Math.max(0, prevHolder.vp - 1);
          addLog(
            state,
            `${player.name} stole the ${FACTION_META[faction].name} Alliance (+1 point) from ${prevHolder.name} (-1 point)!`,
            player.id
          );
        } else {
          addLog(
            state,
            `${player.name} claimed the ${FACTION_META[faction].name} Alliance (+1 point)!`,
            player.id
          );
        }
        state.alliances[faction] = player.id;
        player.vp += 1;
      }
    }
  }
}

function gainJessicaMemory(state: DuneUprisingState, player: PlayerState, amount: number): void {
  if (player.leaderId !== 'lady-jessica') return;
  player.jessicaMemories += amount;
  if (!player.jessicaReverendMother && player.jessicaMemories >= 2) {
    player.jessicaReverendMother = true;
    addLog(
      state,
      `${player.name} ascended into Reverend Mother Jessica (may pay 1 Water once/round on Fremen or Bene Gesserit spaces to double rewards)!`,
      player.id
    );
  }
}

function breachShieldWall(state: DuneUprisingState, player: PlayerState, source: string): void {
  if (!state.shieldWallIntact) return;
  state.shieldWallIntact = false;
  addLog(
    state,
    `${player.name} BREACHED THE SHIELD WALL via ${source}! Sandworms can now storm Arrakeen, Spice Refinery, and Imperial Basin!`,
    player.id
  );
}

function summonSandworms(state: DuneUprisingState, player: PlayerState, count: number): void {
  if (count <= 0) return;
  player.conflictSandworms += count;
  addLog(
    state,
    `${player.name} summoned ${count} colossal ${count === 1 ? 'Sandworm' : 'Sandworms'} (+${count * 3} Strength & 2× Conflict rewards)!`,
    player.id
  );
  // Muad'Dib passive: draw 1 Intrigue when summoning Sandworms
  if (player.leaderId === 'muad-dib') {
    const drawn = drawIntrigue(state, player, 1);
    if (drawn > 0) {
      addLog(state, `${player.name} triggered Lead the Way (+1 Intrigue).`, player.id);
    }
  }
  checkContracts(state, player, 'summon-worm');
}

function queuePlaceSpy(
  state: DuneUprisingState,
  playerId: string,
  sourceLabel: string,
  optional = true
): void {
  const player = getPlayer(state, playerId);
  const eligiblePosts = getOpenObservationPosts(state);
  if (player.spiesAvailable <= 0 || eligiblePosts.length === 0) return;
  state.pendingPrompts.push({
    kind: 'place-spy',
    playerId,
    sourceLabel,
    eligiblePosts,
    optional,
  });
}

function queueTrashCard(
  state: DuneUprisingState,
  playerId: string,
  sourceLabel: string,
  optional = true,
  rewardSpice?: number
): void {
  const player = getPlayer(state, playerId);
  if (player.hand.length === 0 && player.discard.length === 0) return;
  state.pendingPrompts.push({
    kind: 'trash-card',
    playerId,
    sourceLabel,
    optional,
    rewardSpice,
  });
}

function queueFactionInfluenceChoice(
  state: DuneUprisingState,
  playerId: string,
  sourceLabel: string,
  amount = 1,
  costSolari?: number,
  optional = false
): void {
  state.pendingPrompts.push({
    kind: 'choose-faction-influence',
    playerId,
    sourceLabel,
    amount,
    costSolari,
    optional,
  });
}

function queueClaimContract(
  state: DuneUprisingState,
  playerId: string,
  sourceLabel: string,
  optional = false
): void {
  if (state.contractMarket.length === 0) return;
  state.pendingPrompts.push({
    kind: 'claim-contract',
    playerId,
    sourceLabel,
    contractIds: [...state.contractMarket],
    optional,
  });
}

function applyResourceBundle(
  state: DuneUprisingState,
  player: PlayerState,
  bundle: ResourceBundle | undefined,
  sourceLabel: string
): number {
  if (!bundle) return 0;
  let recruited = 0;
  if (bundle.spice) player.spice += bundle.spice;
  if (bundle.solari) player.solari += bundle.solari;
  if (bundle.water) player.water += bundle.water;
  if (bundle.troops) {
    player.garrison += bundle.troops;
    recruited += bundle.troops;
  }
  if (bundle.vp) player.vp += bundle.vp;
  if (bundle.persuasion) player.revealBonusPersuasion += bundle.persuasion;
  if (bundle.swords) player.conflictSwords += bundle.swords;
  if (bundle.draw) drawCards(state, player, bundle.draw);
  if (bundle.intrigue) drawIntrigue(state, player, bundle.intrigue);
  if (bundle.influence) gainInfluence(state, player, bundle.influence, 1);
  if (bundle.anyInfluence) {
    queueFactionInfluenceChoice(state, player.id, sourceLabel, bundle.anyInfluence, undefined, false);
  }
  if (bundle.spy) {
    queuePlaceSpy(state, player.id, sourceLabel, true);
  }
  if (bundle.sandworms) {
    if (player.hasMakerHooks && player.influence.fremen >= 2 && !isSandwormBlockedThisRound(state)) {
      summonSandworms(state, player, bundle.sandworms);
    }
  }
  return recruited;
}

function checkContracts(
  state: DuneUprisingState,
  player: PlayerState,
  triggerKind: 'visit-space' | 'harvest-spice' | 'summon-worm',
  spaceId?: BoardSpaceId
): void {
  const remaining: string[] = [];
  for (const contractId of player.contracts) {
    const def = CONTRACTS[contractId];
    if (!def) continue;
    let matched = false;
    if (def.triggerKind === triggerKind) {
      if (triggerKind === 'visit-space') {
        matched =
          def.triggerSpaceId === spaceId ||
          (def.id === 'con-espionage' && (spaceId === 'espionage' || spaceId === 'secrets')) ||
          (def.id === 'con-sardaukar-1' && (spaceId === 'sardaukar' || spaceId === 'gather-support'));
      } else {
        matched = true;
      }
    }
    if (matched) {
      player.completedContracts.push(contractId);
      applyResourceBundle(state, player, def.reward, `Contract: ${def.name}`);
      addLog(
        state,
        `${player.name} fulfilled Contract "${def.name}" (${def.rewardText})!`,
        player.id
      );
    } else {
      remaining.push(contractId);
    }
  }
  player.contracts = remaining;
}

// ── Legal Move & Eligibility Queries ──

export interface SpaceEligibility {
  legal: boolean;
  reason?: string;
  requiresInfiltrate?: boolean;
  infiltratePostId?: ObservationPostId;
  gatherIntelPostId?: ObservationPostId;
}

export function getSpaceEligibility(
  state: DuneUprisingState,
  playerId: string,
  cardUid: string,
  spaceId: BoardSpaceId
): SpaceEligibility {
  if (state.phase !== 'agent-turns') {
    return { legal: false, reason: 'Not in Agent Turns phase' };
  }
  if (state.pendingPrompts.length > 0) {
    return { legal: false, reason: 'Resolve pending choice first' };
  }
  const active = state.players[state.activePlayerIndex];
  if (!active || active.id !== playerId) {
    return { legal: false, reason: 'Not your turn' };
  }
  if (active.hasRevealed) {
    return { legal: false, reason: 'Already revealed this round' };
  }
  if (active.agentsAvailable <= 0) {
    return { legal: false, reason: 'No Agents remaining' };
  }

  const cardInst = active.hand.find((c) => c.uid === cardUid);
  if (!cardInst) {
    return { legal: false, reason: 'Card not in hand' };
  }
  const cardDef = CARDS[cardInst.defId];
  const space = BOARD_SPACES[spaceId];
  if (!cardDef || !space) {
    return { legal: false, reason: 'Invalid card or space' };
  }

  if (!cardDef.agentIcons.includes(space.icon)) {
    return { legal: false, reason: `Requires ${space.icon.replace('-', ' ')} icon` };
  }

  if (spaceId === 'swordmaster' && active.hasSwordmaster) {
    return { legal: false, reason: 'Already own 3rd Agent' };
  }

  if (space.minFremenInfluence && active.influence.fremen < space.minFremenInfluence) {
    return { legal: false, reason: `Requires ${space.minFremenInfluence}+ Fremen Influence` };
  }

  // Cost checks
  const solariCost =
    spaceId === 'swordmaster' ? getSwordmasterCost(state) : (space.cost.solari ?? 0);
  if (solariCost > active.solari) {
    return { legal: false, reason: `Need ${solariCost} Solari` };
  }
  if ((space.cost.spice ?? 0) > active.spice) {
    return { legal: false, reason: `Need ${space.cost.spice} Spice` };
  }
  if ((space.cost.water ?? 0) > active.water) {
    return { legal: false, reason: `Need ${space.cost.water} Water` };
  }

  // Occupancy & Spy Infiltration check
  const occupants = state.occupiedSpaces[spaceId] ?? [];
  const spyPost = getPlayerSpyPostForSpace(state, playerId, spaceId);

  if (occupants.includes(playerId)) {
    return { legal: false, reason: 'Your Agent is already here' };
  }
  if (occupants.length > 0) {
    if (spyPost) {
      return {
        legal: true,
        requiresInfiltrate: true,
        infiltratePostId: spyPost,
      };
    }
    return { legal: false, reason: 'Occupied (need Spy to Infiltrate)' };
  }

  return {
    legal: true,
    gatherIntelPostId: spyPost ?? undefined,
  };
}

export function getLegalSpacesForCard(
  state: DuneUprisingState,
  playerId: string,
  cardUid: string
): BoardSpaceId[] {
  return BOARD_SPACE_ORDER.filter(
    (spaceId) => getSpaceEligibility(state, playerId, cardUid, spaceId).legal
  );
}

export function getLegalCardsForSpace(
  state: DuneUprisingState,
  playerId: string,
  spaceId: BoardSpaceId
): CardInstance[] {
  if (state.phase !== 'agent-turns' || state.pendingPrompts.length > 0) return [];
  const active = state.players[state.activePlayerIndex];
  if (!active || active.id !== playerId || active.hasRevealed || active.agentsAvailable <= 0) {
    return [];
  }
  return active.hand.filter((c) => getSpaceEligibility(state, playerId, c.uid, spaceId).legal);
}

export interface RevealPreview {
  persuasion: number;
  swords: number;
  projectedStrength: number;
  fremenBondActive: boolean;
  highCouncilBonus: number;
  muadDibBonus: number;
  gurneyBonus: number;
}

export function previewRevealTotals(state: DuneUprisingState, playerId: string): RevealPreview {
  const player = getPlayer(state, playerId);
  const allPlayed = [...player.playArea, ...player.hand];
  const fremenCardCount = allPlayed.filter((c) =>
    CARDS[c.defId]?.factions.includes('fremen')
  ).length;

  const highCouncilBonus = player.hasHighCouncil ? 2 : 0;
  let persuasion = player.revealBonusPersuasion + highCouncilBonus;
  let swords = 0;
  let fremenBondActive = false;

  for (const inst of player.hand) {
    const def = CARDS[inst.defId];
    if (!def) continue;
    persuasion += def.revealPersuasion;
    swords += def.revealSwords;
    const isFremen = def.factions.includes('fremen');
    if (isFremen && fremenCardCount >= 2) {
      fremenBondActive = true;
      if (def.fremenBondPersuasion) persuasion += def.fremenBondPersuasion;
      if (def.fremenBondSwords) swords += def.fremenBondSwords;
    }
  }

  const muadDibBonus = player.leaderId === 'muad-dib' && player.influence.fremen >= 2 ? 1 : 0;
  persuasion += muadDibBonus;

  const projectedStrength = getPlayerConflictStrength(player) + swords;
  const gurneyBonus = player.leaderId === 'gurney-halleck' && projectedStrength >= 6 ? 2 : 0;
  persuasion += gurneyBonus;

  return {
    persuasion,
    swords,
    projectedStrength,
    fremenBondActive,
    highCouncilBonus,
    muadDibBonus,
    gurneyBonus,
  };
}

export function canPlayIntrigue(
  state: DuneUprisingState,
  playerId: string,
  intrigueUid: string
): { legal: boolean; reason?: string } {
  if (state.pendingPrompts.length > 0) {
    return { legal: false, reason: 'Resolve pending choice first' };
  }
  const active = state.players[state.activePlayerIndex];
  if (!active || active.id !== playerId) {
    return { legal: false, reason: 'Not your turn' };
  }
  const inst = active.intrigues.find((i) => i.uid === intrigueUid);
  if (!inst) return { legal: false, reason: 'Intrigue not in hand' };
  const def = INTRIGUES[inst.defId];
  if (!def) return { legal: false, reason: 'Unknown Intrigue' };

  if (def.timing === 'endgame') {
    return { legal: false, reason: 'Scored automatically at Game Over' };
  }
  if (def.timing === 'plot') {
    if (state.phase !== 'agent-turns') {
      return { legal: false, reason: 'Plot Intrigues play during Agent/Reveal turns' };
    }
    if ((def.plotCost?.spice ?? 0) > active.spice) {
      return { legal: false, reason: `Need ${def.plotCost?.spice} Spice` };
    }
    if ((def.plotCost?.solari ?? 0) > active.solari) {
      return { legal: false, reason: `Need ${def.plotCost?.solari} Solari` };
    }
    if ((def.plotCost?.water ?? 0) > active.water) {
      return { legal: false, reason: `Need ${def.plotCost?.water} Water` };
    }
    return { legal: true };
  }
  if (def.timing === 'combat') {
    if (state.phase !== 'combat-intrigues') {
      return { legal: false, reason: 'Combat Intrigues play during Combat Showdown' };
    }
    if (getPlayerConflictStrength(active) <= 0 && !def.combatDeployTroops && !def.combatSummonWorm) {
      return { legal: false, reason: 'Need forces in the Conflict' };
    }
    return { legal: true };
  }
  return { legal: false, reason: 'Cannot play now' };
}

// ── Space Execution ──

function executeAgentPlacement(
  state: DuneUprisingState,
  player: PlayerState,
  cardUid: string,
  spaceId: BoardSpaceId,
  spyRecallAction: 'none' | 'infiltrate' | 'gather-intel',
  spyPostId?: ObservationPostId
): void {
  const space = BOARD_SPACES[spaceId];
  const cardIdx = player.hand.findIndex((c) => c.uid === cardUid);
  if (cardIdx < 0) throw new Error('Card not in hand');
  const [cardInst] = player.hand.splice(cardIdx, 1);
  const cardDef = CARDS[cardInst!.defId]!;

  // Pay space costs
  const solariCost =
    spaceId === 'swordmaster' ? getSwordmasterCost(state) : (space.cost.solari ?? 0);
  player.solari -= solariCost;
  player.spice -= space.cost.spice ?? 0;
  player.water -= space.cost.water ?? 0;

  // Move agent to space
  player.agentsAvailable -= 1;
  const occ = state.occupiedSpaces[spaceId] ?? [];
  occ.push(player.id);
  state.occupiedSpaces[spaceId] = occ;

  // Handle Spy recall
  if (spyRecallAction !== 'none' && spyPostId) {
    delete state.observationPosts[spyPostId];
    player.spiesAvailable += 1;
    if (spyRecallAction === 'infiltrate') {
      addLog(
        state,
        `${player.name} recalled a Spy from ${OBSERVATION_POSTS[spyPostId].label} to Infiltrate ${space.name}!`,
        player.id
      );
    } else if (spyRecallAction === 'gather-intel') {
      drawCards(state, player, 1);
      addLog(
        state,
        `${player.name} recalled a Spy from ${OBSERVATION_POSTS[spyPostId].label} to Gather Intelligence (+1 Card)!`,
        player.id
      );
    }
  }

  // Trigger Staban Tuek passive for any opponent holding a Spy linked to this space
  for (const postId of space.linkedPosts) {
    const watcherId = state.observationPosts[postId];
    if (watcherId && watcherId !== player.id) {
      const watcher = getPlayer(state, watcherId);
      if (watcher.leaderId === 'staban-tuek') {
        watcher.spice += 1;
        addLog(
          state,
          `${possessiveName(watcher)} Unseen Network spy at ${OBSERVATION_POSTS[postId].label} earned +1 Spice!`,
          watcher.id
        );
      }
    }
  }

  // Control Marker payout to controller
  if (space.controlSpace) {
    const controllerId = state.controlMarkers[spaceId as 'arrakeen' | 'spice-refinery' | 'imperial-basin'];
    if (controllerId) {
      const controller = getPlayer(state, controllerId);
      if (spaceId === 'imperial-basin') {
        controller.spice += 1;
        addLog(state, `${controller.name} collected +1 Spice from controlling Imperial Basin.`, controller.id);
      } else {
        controller.solari += 1;
        addLog(state, `${controller.name} collected +1 Solari from controlling ${space.name}.`, controller.id);
      }
    }
  }

  // Place card in playArea (or trash if Seek Allies)
  if (cardDef.trashOnAgentPlay) {
    addLog(
      state,
      `${player.name} played ${cardDef.name} (trashed) to send an Agent to ${space.name}.`,
      player.id
    );
  } else {
    player.playArea.push(cardInst!);
    addLog(
      state,
      `${player.name} played ${cardDef.name} to send an Agent to ${space.name}.`,
      player.id
    );
  }

  // Card Agent Effects
  let recruitedNow = 0;
  if (cardDef.agentBonus) {
    recruitedNow += applyResourceBundle(state, player, cardDef.agentBonus, cardDef.name);
  }
  if (cardDef.agentTrash) {
    queueTrashCard(state, player.id, cardDef.name, true);
  }
  if (cardDef.agentBreachWall) {
    breachShieldWall(state, player, cardDef.name);
  }
  if (cardDef.id === 'signet-ring') {
    triggerSignetRing(state, player);
  }

  // Faction influence on faction spaces
  if (space.faction) {
    gainInfluence(state, player, space.faction, 1);
  }

  // Resolve Space Primary Effects
  recruitedNow += resolveSpaceEffect(state, player, spaceId);

  // Contracts triggered by visiting this space
  checkContracts(state, player, 'visit-space', spaceId);

  // Reverend Mother Jessica optional repeat on Fremen / Bene Gesserit spaces
  if (
    player.leaderId === 'lady-jessica' &&
    player.jessicaReverendMother &&
    !player.jessicaUsedRepeatThisRound &&
    player.water >= 1 &&
    (space.faction === 'fremen' || space.faction === 'bene-gesserit')
  ) {
    state.pendingPrompts.push({
      kind: 'jessica-repeat',
      playerId: player.id,
      spaceId,
    });
  }

  // If this is a Combat Space, queue explicit Troop Deployment prompt
  if (space.isCombat) {
    // Note: some spaces (like hagga-basin/deep-desert) don't recruit troops, but player may still deploy up to 2 from garrison
    const canDeploy = Math.min(player.garrison, 2 + recruitedNow);
    if (canDeploy > 0) {
      state.pendingPrompts.push({
        kind: 'deploy-troops',
        playerId: player.id,
        spaceId,
        maxFromGarrison: canDeploy,
        recruitedNow,
      });
    }
  }

  // If no prompts pending, advance to next player immediately; otherwise flag post-prompt turn advance
  if (state.pendingPrompts.length === 0) {
    state.advanceTurnAfterPrompts = false;
    advanceAgentTurn(state);
  } else {
    state.advanceTurnAfterPrompts = true;
  }
}

function resolveSpaceEffect(
  state: DuneUprisingState,
  player: PlayerState,
  spaceId: BoardSpaceId,
  isRepeat = false
): number {
  let recruited = 0;

  switch (spaceId) {
    case 'sardaukar': {
      player.garrison += 4;
      recruited += 4;
      drawIntrigue(state, player, 1);
      addLog(state, `${player.name} recruited 4 Sardaukar Troops and drew 1 Intrigue.`, player.id);
      break;
    }
    case 'dutiful-service': {
      if (isRepeat) {
        player.solari += 2;
        break;
      }
      const hasContracts = state.contractMarket.length > 0;
      state.pendingPrompts.push({
        kind: 'choose-space-option',
        playerId: player.id,
        spaceId,
        title: 'Dutiful Service',
        subtitle: 'Choose your Imperial commission:',
        options: [
          {
            id: 'claim-contract',
            label: 'Claim a CHOAM Contract',
            detail: hasContracts
              ? `Pick from ${state.contractMarket.length} open contract${state.contractMarket.length === 1 ? '' : 's'}`
              : 'No contracts left',
            disabled: !hasContracts,
            disabledReason: 'No contracts in market',
          },
          {
            id: 'take-solari',
            label: 'Take +2 Solari',
            detail: 'Immediate imperial stipend',
          },
        ],
      });
      break;
    }
    case 'heighliner': {
      player.garrison += 5;
      recruited += 5;
      addLog(state, `${player.name} mobilized 5 Troops via Guild Heighliner.`, player.id);
      break;
    }
    case 'deliver-supplies': {
      player.water += 1;
      addLog(state, `${player.name} received +1 Water from Spacing Guild supply drop.`, player.id);
      break;
    }
    case 'espionage': {
      drawCards(state, player, 1);
      queuePlaceSpy(state, player.id, 'Espionage', true);
      addLog(state, `${player.name} drew 1 card at Espionage.`, player.id);
      break;
    }
    case 'secrets': {
      drawIntrigue(state, player, 1);
      const richRival = state.players.some((p) => p.id !== player.id && p.intrigues.length >= 4);
      if (richRival) {
        drawIntrigue(state, player, 1);
        addLog(state, `${player.name} uncovered 2 Intrigue cards at Secrets (rival held 4+).`, player.id);
      } else {
        addLog(state, `${player.name} drew 1 Intrigue card at Secrets.`, player.id);
      }
      break;
    }
    case 'desert-tactics': {
      player.garrison += 1;
      recruited += 1;
      queueTrashCard(state, player.id, 'Desert Tactics', true);
      addLog(state, `${player.name} recruited 1 Troop at Desert Tactics.`, player.id);
      break;
    }
    case 'fremkit': {
      drawCards(state, player, 1);
      addLog(state, `${player.name} drew 1 card at Fremkit.`, player.id);
      break;
    }
    case 'high-council': {
      if (!player.hasHighCouncil) {
        player.hasHighCouncil = true;
        addLog(
          state,
          `${player.name} claimed a permanent High Council Seat (+2 Persuasion every Reveal)!`,
          player.id
        );
      } else {
        player.spice += 2;
        player.garrison += 1;
        recruited += 1;
        drawIntrigue(state, player, 1);
        addLog(
          state,
          `${player.name} leveraged their High Council Seat (+2 Spice, +1 Troop, +1 Intrigue).`,
          player.id
        );
      }
      break;
    }
    case 'swordmaster': {
      player.hasSwordmaster = true;
      player.agentsTotal += 1;
      player.agentsAvailable += 1;
      state.swordmasterClaimed = true;
      addLog(
        state,
        `${player.name} recruited a Swordmaster (unlocked 3rd permanent Agent)!`,
        player.id
      );
      break;
    }
    case 'assembly-hall': {
      drawIntrigue(state, player, 1);
      player.revealBonusPersuasion += 1;
      addLog(
        state,
        `${player.name} drew 1 Intrigue and gained +1 Persuasion this round at Assembly Hall.`,
        player.id
      );
      break;
    }
    case 'gather-support': {
      const canPay = player.solari >= 2;
      state.pendingPrompts.push({
        kind: 'choose-space-option',
        playerId: player.id,
        spaceId,
        title: 'Gather Support',
        subtitle: 'Choose your recruitment package:',
        options: [
          {
            id: 'free-troops',
            label: '+2 Troops (Free)',
            detail: 'Recruit 2 Troops to your garrison',
          },
          {
            id: 'paid-water',
            label: 'Pay 2 Solari → +2 Troops & +1 Water',
            detail: 'Recruit 2 Troops and acquire 1 Water',
            disabled: !canPay,
            disabledReason: 'Need 2 Solari',
          },
        ],
      });
      break;
    }
    case 'accept-contract': {
      player.solari += 2;
      queueClaimContract(state, player.id, 'Accept Contract', false);
      addLog(state, `${player.name} collected +2 Solari at Accept Contract.`, player.id);
      break;
    }
    case 'arrakeen': {
      player.garrison += 1;
      recruited += 1;
      drawCards(state, player, 1);
      addLog(state, `${player.name} recruited 1 Troop and drew 1 card at Arrakeen.`, player.id);
      break;
    }
    case 'spice-refinery': {
      const hasSpice = player.spice >= 1;
      state.pendingPrompts.push({
        kind: 'choose-space-option',
        playerId: player.id,
        spaceId,
        title: 'Spice Refinery',
        subtitle: 'Choose your refining operation:',
        options: [
          {
            id: 'free-solari',
            label: '+2 Solari',
            detail: 'Standard CHOAM payout',
          },
          {
            id: 'refine-spice',
            label: 'Pay 1 Spice → +4 Solari',
            detail: 'Refine melange for double Solari',
            disabled: !hasSpice,
            disabledReason: 'Need 1 Spice',
          },
        ],
      });
      break;
    }
    case 'research-station': {
      drawCards(state, player, 2);
      player.garrison += 2;
      recruited += 2;
      addLog(
        state,
        `${player.name} drew 2 cards and recruited 2 Troops at Research Station.`,
        player.id
      );
      break;
    }
    case 'sietch-tabr': {
      if (!player.hasMakerHooks) {
        player.hasMakerHooks = true;
        player.water += 1;
        addLog(
          state,
          `${player.name} claimed Maker Hooks and +1 Water at Sietch Tabr! They can now summon Sandworms!`,
          player.id
        );
      } else {
        state.pendingPrompts.push({
          kind: 'choose-space-option',
          playerId: player.id,
          spaceId,
          title: 'Sietch Tabr',
          subtitle: 'You already hold Maker Hooks. Choose your Fremen rite:',
          options: [
            {
              id: 'water-troop',
              label: '+1 Water & +1 Troop',
              detail: 'Reinforce your Sietch reserves',
            },
            {
              id: 'breach-wall',
              label: 'Breach the Shield Wall (+1 Water)',
              detail: 'Permanently destroy the Shield Wall so Sandworms can storm all Conflicts!',
              disabled: !state.shieldWallIntact,
              disabledReason: 'Shield Wall already breached',
            },
          ],
        });
      }
      break;
    }
    case 'imperial-basin': {
      const bonus = state.makerSpice['imperial-basin'];
      state.makerSpice['imperial-basin'] = 0;
      const total = 1 + bonus;
      player.spice += total;
      addLog(
        state,
        `${player.name} harvested ${total} Spice (1 + ${bonus} Maker bonus) from Imperial Basin.`,
        player.id
      );
      checkContracts(state, player, 'harvest-spice');
      break;
    }
    case 'hagga-basin': {
      const bonus = state.makerSpice['hagga-basin'];
      const wormBlocked = isSandwormBlockedThisRound(state);
      const canWorm = player.hasMakerHooks && !wormBlocked;
      state.pendingPrompts.push({
        kind: 'choose-space-option',
        playerId: player.id,
        spaceId,
        title: 'Hagga Basin',
        subtitle: 'Harvest spice or summon Shai-Hulud:',
        options: [
          {
            id: 'harvest',
            label: `Harvest ${2 + bonus} Spice`,
            detail: `2 base + ${bonus} accumulated Maker Spice`,
          },
          {
            id: 'summon-worm',
            label: 'Summon 1 Sandworm (+3 Str & 2× Conflict Rewards)',
            detail: 'Requires Maker Hooks & unblocked Conflict',
            disabled: !canWorm,
            disabledReason: !player.hasMakerHooks
              ? 'Need Maker Hooks (visit Sietch Tabr)'
              : 'Shield Wall blocks Sandworms in this Conflict',
          },
        ],
      });
      break;
    }
    case 'deep-desert': {
      const bonus = state.makerSpice['deep-desert'];
      const wormBlocked = isSandwormBlockedThisRound(state);
      const canWorm = player.hasMakerHooks && !wormBlocked;
      state.pendingPrompts.push({
        kind: 'choose-space-option',
        playerId: player.id,
        spaceId,
        title: 'Deep Desert',
        subtitle: 'Harvest rich melange or summon twin Sandworms:',
        options: [
          {
            id: 'harvest',
            label: `Harvest ${4 + bonus} Spice`,
            detail: `4 base + ${bonus} accumulated Maker Spice`,
          },
          {
            id: 'summon-worms',
            label: 'Summon 2 Sandworms (+6 Str & 2× Conflict Rewards)',
            detail: 'Requires Maker Hooks & unblocked Conflict',
            disabled: !canWorm,
            disabledReason: !player.hasMakerHooks
              ? 'Need Maker Hooks (visit Sietch Tabr)'
              : 'Shield Wall blocks Sandworms in this Conflict',
          },
        ],
      });
      break;
    }
    case 'habanya-erg': {
      player.garrison += 1;
      recruited += 1;
      player.water += 1;
      drawCards(state, player, 1);
      addLog(
        state,
        `${player.name} recruited 1 Troop, recovered 1 Water, and drew 1 card at Habanya Erg.`,
        player.id
      );
      break;
    }
    case 'windswept-dunes': {
      player.water += 1;
      queuePlaceSpy(state, player.id, 'Windswept Dunes', true);
      addLog(state, `${player.name} collected +1 Water at Windswept Dunes.`, player.id);
      break;
    }
  }

  return recruited;
}

function triggerSignetRing(state: DuneUprisingState, player: PlayerState): void {
  const leader = LEADERS[player.leaderId];
  switch (player.leaderId) {
    case 'muad-dib': {
      drawCards(state, player, 1);
      addLog(state, `${player.name} triggered ${leader.signetName} (+1 Card).`, player.id);
      break;
    }
    case 'feyd-rautha': {
      if (player.feydTrack < 4) {
        player.feydTrack += 1;
        const step = player.feydTrack;
        if (step === 1) {
          queuePlaceSpy(state, player.id, 'Feyd Training Step 1', true);
          addLog(state, `${player.name} reached Training Step 1 (Place 1 Spy).`, player.id);
        } else if (step === 2) {
          player.garrison += 1;
          queueTrashCard(state, player.id, 'Feyd Training Step 2', true);
          addLog(state, `${player.name} reached Training Step 2 (+1 Troop & Trash 1).`, player.id);
        } else if (step === 3) {
          player.spice += 2;
          addLog(state, `${player.name} reached Training Step 3 (+2 Spice).`, player.id);
        } else {
          player.water += 1;
          drawIntrigue(state, player, 1);
          addLog(state, `${player.name} reached Training Step 4 (+1 Water & +1 Intrigue).`, player.id);
        }
      } else {
        player.garrison += 1;
        player.conflictSwords += 1;
        addLog(state, `${player.name} triggered maxed Gladiator Mastery (+1 Troop & +1 Sword).`, player.id);
      }
      break;
    }
    case 'lady-jessica': {
      const canSpy = player.spiesAvailable > 0 && getOpenObservationPosts(state).length > 0;
      state.pendingPrompts.push({
        kind: 'signet-choice',
        playerId: player.id,
        leaderId: 'lady-jessica',
        title: 'Signet Ring: Water of Life',
        subtitle: 'Choose your Bene Gesserit blessing (+1 Memory):',
        options: [
          { id: 'water', label: '+1 Water (+1 Memory)', detail: 'Store desert water and build Other Memories' },
          {
            id: 'spy',
            label: 'Place 1 Spy (+1 Memory)',
            detail: 'Deploy a Spy to any open Observation Post',
            disabled: !canSpy,
            disabledReason: 'No Spies or open posts available',
          },
        ],
      });
      break;
    }
    case 'shaddam-iv': {
      const canBuy = player.solari >= 3;
      state.pendingPrompts.push({
        kind: 'signet-choice',
        playerId: player.id,
        leaderId: 'shaddam-iv',
        title: 'Signet Ring: Golden Lion Throne',
        subtitle: 'Exercise Imperial authority:',
        options: [
          { id: 'solari', label: '+2 Solari', detail: 'Collect Imperial taxes' },
          {
            id: 'influence',
            label: 'Pay 3 Solari → +1 Any Influence',
            detail: 'Purchase favor with any Faction',
            disabled: !canBuy,
            disabledReason: 'Need 3 Solari',
          },
        ],
      });
      break;
    }
    case 'princess-irulan': {
      const hasTrashable = player.hand.length > 0 || player.discard.length > 0;
      state.pendingPrompts.push({
        kind: 'signet-choice',
        playerId: player.id,
        leaderId: 'princess-irulan',
        title: "Signet Ring: Chronicler's Insight",
        subtitle: 'Shape the Imperial narrative:',
        options: [
          {
            id: 'persuasion',
            label: '+2 Persuasion this round & +1 Solari',
            detail: 'Boost buying power for your Reveal turn',
          },
          {
            id: 'trash-spice',
            label: 'Trash 1 Card → +2 Spice',
            detail: 'Thin your deck and claim 2 Spice',
            disabled: !hasTrashable,
            disabledReason: 'No card in hand or discard to trash',
          },
        ],
      });
      break;
    }
    case 'staban-tuek': {
      const canSpy = player.spiesAvailable > 0 && getOpenObservationPosts(state).length > 0;
      state.pendingPrompts.push({
        kind: 'signet-choice',
        playerId: player.id,
        leaderId: 'staban-tuek',
        title: 'Signet Ring: Smuggler Contacts',
        subtitle: 'Leverage your hidden channels:',
        options: [
          {
            id: 'spy',
            label: 'Place 1 Spy',
            detail: 'Expand your Unseen Network',
            disabled: !canSpy,
            disabledReason: 'No Spies or open posts available',
          },
          {
            id: 'resources',
            label: '+2 Solari & +1 Spice',
            detail: 'Collect smuggler tariffs',
          },
        ],
      });
      break;
    }
    case 'gurney-halleck': {
      player.garrison += 1;
      player.conflictSwords += 2;
      addLog(
        state,
        `${player.name} triggered Warmaster Command (+1 Troop & +2 Combat Swords).`,
        player.id
      );
      break;
    }
    case 'margot-fenring': {
      player.revealBonusPersuasion += 1;
      queuePlaceSpy(state, player.id, 'Whispered Intrigue', true);
      addLog(
        state,
        `${player.name} triggered Whispered Intrigue (+1 Persuasion & Place 1 Spy).`,
        player.id
      );
      break;
    }
  }
}

// ── Reveal Turn, Market Acquisition & Combat Resolution ──

function performRevealTurn(state: DuneUprisingState, player: PlayerState): void {
  const revealedCards = [...player.hand];
  player.playArea.push(...revealedCards);
  player.hand = [];

  // Count total Fremen cards in playArea (including those played on Agent turns) for Fremen Bond
  const fremenCardCount = player.playArea.filter((c) =>
    CARDS[c.defId]?.factions.includes('fremen')
  ).length;

  let persuasion = player.revealBonusPersuasion + (player.hasHighCouncil ? 2 : 0);
  let swords = 0;

  for (const inst of revealedCards) {
    const def = CARDS[inst.defId];
    if (!def) continue;
    persuasion += def.revealPersuasion;
    swords += def.revealSwords;
    // Fremen Bond triggers if player has another Fremen card in playArea
    const isFremenCard = def.factions.includes('fremen');
    const hasBond = isFremenCard && fremenCardCount >= 2;
    if (hasBond) {
      if (def.fremenBondPersuasion) persuasion += def.fremenBondPersuasion;
      if (def.fremenBondSwords) swords += def.fremenBondSwords;
    }
    if (def.revealBonus) {
      applyResourceBundle(state, player, def.revealBonus, `${def.name} (Reveal)`);
    }
  }

  // Muad'Dib passive on Reveal: Fremen >= 2 grants +1 Persuasion
  if (player.leaderId === 'muad-dib' && player.influence.fremen >= 2) {
    persuasion += 1;
  }

  player.conflictSwords += swords;

  // Gurney Halleck passive: Conflict Strength >= 6 grants +2 Persuasion & +1 Intrigue
  if (player.leaderId === 'gurney-halleck' && getPlayerConflictStrength(player) >= 6) {
    persuasion += 2;
    drawIntrigue(state, player, 1);
    addLog(
      state,
      `${player.name} triggered Always Smiling (6+ Strength → +2 Persuasion & +1 Intrigue)!`,
      player.id
    );
  }

  player.hasRevealed = true;
  player.revealPersuasion = persuasion;

  addLog(
    state,
    `${player.name} revealed ${revealedCards.length} ${revealedCards.length === 1 ? 'card' : 'cards'} for ${persuasion} Persuasion and +${swords} Swords (Total Conflict Strength: ${getPlayerConflictStrength(player)}).`,
    player.id
  );
}

function advanceAgentTurn(state: DuneUprisingState): void {
  if (state.players.every((p) => p.hasRevealed)) {
    // Move to Combat Intrigues phase
    enterCombatPhase(state);
    return;
  }

  const total = state.players.length;
  for (let offset = 1; offset <= total; offset += 1) {
    const idx = (state.activePlayerIndex + offset) % total;
    if (!state.players[idx]!.hasRevealed) {
      state.activePlayerIndex = idx;
      return;
    }
  }
}

function enterCombatPhase(state: DuneUprisingState): void {
  // Check if any player has a playable Combat Intrigue
  for (const p of state.players) {
    p.combatPassed = !p.intrigues.some((i) => INTRIGUES[i.defId]?.timing === 'combat');
  }

  if (state.players.every((p) => p.combatPassed)) {
    resolveCombat(state);
    return;
  }

  state.phase = 'combat-intrigues';
  // Start with first player who hasn't passed
  const total = state.players.length;
  for (let offset = 0; offset < total; offset += 1) {
    const idx = (state.firstPlayerIndex + offset) % total;
    if (!state.players[idx]!.combatPassed) {
      state.activePlayerIndex = idx;
      break;
    }
  }
  addLog(state, `Combat Showdown begins! Players may play Combat Intrigue cards or Pass.`);
}

function advanceCombatTurn(state: DuneUprisingState): void {
  if (state.players.every((p) => p.combatPassed)) {
    resolveCombat(state);
    return;
  }
  const total = state.players.length;
  for (let offset = 1; offset <= total; offset += 1) {
    const idx = (state.activePlayerIndex + offset) % total;
    if (!state.players[idx]!.combatPassed) {
      state.activePlayerIndex = idx;
      return;
    }
  }
  resolveCombat(state);
}

function applyConflictReward(
  state: DuneUprisingState,
  player: PlayerState,
  reward: ConflictReward,
  multiplier: number
): string {
  const parts: string[] = [];
  if (reward.vp) {
    const v = reward.vp * multiplier;
    player.vp += v;
    parts.push(`+${v} points`);
  }
  if (reward.spice) {
    const v = reward.spice * multiplier;
    player.spice += v;
    parts.push(`+${v} Spice`);
  }
  if (reward.solari) {
    const v = reward.solari * multiplier;
    player.solari += v;
    parts.push(`+${v} Solari`);
  }
  if (reward.water) {
    const v = reward.water * multiplier;
    player.water += v;
    parts.push(`+${v} Water`);
  }
  if (reward.troops) {
    const v = reward.troops * multiplier;
    player.garrison += v;
    parts.push(`+${v} Troops`);
  }
  if (reward.intrigue) {
    const v = reward.intrigue * multiplier;
    drawIntrigue(state, player, v);
    parts.push(`+${v} Intrigue`);
  }
  if (reward.spy) {
    for (let i = 0; i < reward.spy * multiplier; i += 1) {
      queuePlaceSpy(state, player.id, 'Conflict Reward', true);
    }
    parts.push(`Place ${reward.spy * multiplier} Spy`);
  }
  if (reward.anyInfluence) {
    const v = reward.anyInfluence * multiplier;
    queueFactionInfluenceChoice(state, player.id, 'Conflict Reward', v, undefined, false);
    parts.push(`+${v} Any Influence`);
  }
  if (reward.controlSpaceId) {
    state.controlMarkers[reward.controlSpaceId] = player.id;
    parts.push(`Control ${BOARD_SPACES[reward.controlSpaceId].name}`);
  }
  return parts.length > 0 ? parts.join(' · ') : 'No reward';
}

function resolveCombat(state: DuneUprisingState): void {
  const conflict = state.activeConflictId ? CONFLICTS[state.activeConflictId] : null;
  if (!conflict) {
    finishRoundCleanup(state);
    return;
  }

  const wallBlockedWorms = Boolean(conflict.shieldWallProtected && state.shieldWallIntact);

  // Rank players with strength > 0
  const ranked = state.players
    .map((p) => ({
      player: p,
      strength: getPlayerConflictStrength(p),
    }))
    .sort((a, b) => b.strength - a.strength);

  const participants: CombatParticipantSummary[] = [];
  let winnerId: string | null = null;

  // Group ties
  let idx = 0;
  let currentPlace = 1; // 1 = first, 2 = second, 3 = third
  while (idx < ranked.length) {
    const str = ranked[idx]!.strength;
    const tiedGroup: PlayerState[] = [];
    while (idx < ranked.length && ranked[idx]!.strength === str) {
      tiedGroup.push(ranked[idx]!.player);
      idx += 1;
    }

    if (str <= 0) {
      for (const p of tiedGroup) {
        participants.push({
          playerId: p.id,
          playerName: p.name,
          leaderId: p.leaderId,
          color: p.color,
          troops: p.conflictTroops,
          sandworms: p.conflictSandworms,
          swords: p.conflictSwords,
          totalStrength: 0,
          rank: null,
          doubledByWorm: false,
          rewardText: 'Did not contest',
        });
      }
      continue;
    }

    // Standard Dune: Imperium tie rule — tied players receive the next-lower tier reward
    const awardTier = tiedGroup.length > 1 ? currentPlace + 1 : currentPlace;
    const maxTier = state.players.length >= 3 ? 3 : 2;
    const rewardObj: ConflictReward | null =
      awardTier === 1
        ? conflict.first
        : awardTier === 2 && maxTier >= 2
          ? conflict.second
          : awardTier === 3 && maxTier >= 3
            ? conflict.third
            : null;

    if (awardTier === 1 && tiedGroup.length === 1) {
      winnerId = tiedGroup[0]!.id;
    }

    for (const p of tiedGroup) {
      const doubled = !wallBlockedWorms && p.conflictSandworms > 0 && Boolean(rewardObj);
      const rewardText = rewardObj
        ? applyConflictReward(state, p, rewardObj, doubled ? 2 : 1)
        : 'Outranked';
      participants.push({
        playerId: p.id,
        playerName: p.name,
        leaderId: p.leaderId,
        color: p.color,
        troops: p.conflictTroops,
        sandworms: p.conflictSandworms,
        swords: p.conflictSwords,
        totalStrength: str,
        rank: awardTier <= maxTier ? awardTier : null,
        doubledByWorm: doubled,
        rewardText: doubled ? `${rewardText} (2× SANDWORM!)` : rewardText,
      });
    }

    currentPlace += tiedGroup.length;
  }

  const winner = winnerId ? getPlayer(state, winnerId) : null;
  const summaryLine = winner
    ? `${winner.name} won "${conflict.name}" with ${getPlayerConflictStrength(winner)} Strength!`
    : `No outright victor in "${conflict.name}" — tied or uncontested forces split lower spoils.`;

  state.lastCombatReport = {
    id: (state.lastCombatReport?.id ?? 0) + 1,
    round: state.round,
    conflictId: conflict.id,
    conflictName: conflict.name,
    conflictStage: conflict.stage,
    artKey: conflict.artKey,
    shieldWallBlockedWorms: wallBlockedWorms,
    participants,
    winnerId,
    summaryLine,
  };

  addLog(state, `Combat Resolved — ${summaryLine}`);

  // If combat rewards queued prompts (Spy / Any Influence), pause cleanup until resolved
  if (state.pendingPrompts.length > 0) {
    state.phase = 'round-cleanup';
    return;
  }

  finishRoundCleanup(state);
}

function finishRoundCleanup(state: DuneUprisingState): void {
  // Phase 4: Makers — add +1 bonus Spice to unvisited Maker spaces
  const makerIds: Array<'imperial-basin' | 'hagga-basin' | 'deep-desert'> = [
    'imperial-basin',
    'hagga-basin',
    'deep-desert',
  ];
  for (const mId of makerIds) {
    if (!state.occupiedSpaces[mId] || state.occupiedSpaces[mId]!.length === 0) {
      state.makerSpice[mId] += 1;
    }
  }

  // Check Endgame Trigger: 10+ VP or Round 10 completed (or Conflict Deck empty)
  const vpReached = state.players.some((p) => p.vp >= 10);
  if (vpReached || state.round >= state.maxRounds || state.conflictDeck.length === 0) {
    finalizeGameOver(state);
    return;
  }

  // Phase 5: Recall & New Round
  state.round += 1;
  state.firstPlayerIndex = (state.firstPlayerIndex + 1) % state.players.length;
  state.activePlayerIndex = state.firstPlayerIndex;
  state.occupiedSpaces = {};
  state.phase = 'agent-turns';

  for (const p of state.players) {
    p.agentsAvailable = p.agentsTotal;
    p.conflictTroops = 0;
    p.conflictSandworms = 0;
    p.conflictSwords = 0;
    p.hasRevealed = false;
    p.revealPersuasion = 0;
    p.revealBonusPersuasion = 0;
    p.combatPassed = false;
    p.playedCombatIntrigues = [];
    p.jessicaUsedRepeatThisRound = false;

    // Discard play area & any unplayed hand cards, then draw 5 fresh cards
    p.discard.push(...p.playArea, ...p.hand);
    p.playArea = [];
    p.hand = [];
    drawCards(state, p, 5);
  }

  state.activeConflictId = state.conflictDeck.pop() ?? null;
  const nextConflict = state.activeConflictId ? CONFLICTS[state.activeConflictId] : null;
  addLog(
    state,
    `Round ${state.round} begins! ${state.players[state.firstPlayerIndex]!.name} is First Player. Conflict ${nextConflict?.stage ?? ''}: ${nextConflict?.name ?? 'Final Skirmish'}.`
  );
}

function finalizeGameOver(state: DuneUprisingState): void {
  // Score Endgame Intrigues
  for (const p of state.players) {
    const allCards = [...p.deck, ...p.hand, ...p.playArea, ...p.discard];
    const fremenCount = allCards.filter((c) => CARDS[c.defId]?.factions.includes('fremen')).length;
    const allianceCount = (Object.values(state.alliances) as Array<string | null>).filter(
      (id) => id === p.id
    ).length;

    for (const inst of p.intrigues) {
      const def = INTRIGUES[inst.defId];
      if (!def || def.timing !== 'endgame') continue;
      let bonusVp = 0;
      if (def.endgameRule === 'fremen-bond-vp') {
        bonusVp = fremenCount >= 5 ? 2 : fremenCount >= 3 ? 1 : 0;
      } else if (def.endgameRule === 'alliance-vp') {
        bonusVp = allianceCount >= 2 ? 2 : allianceCount >= 1 ? 1 : 0;
      } else if (def.endgameRule === 'spice-vp') {
        bonusVp = p.spice >= 5 ? 1 : 0;
      } else if (def.endgameRule === 'high-council-vp') {
        bonusVp = p.hasHighCouncil ? 1 : 0;
      }
      if (bonusVp > 0) {
        p.vp += bonusVp;
        addLog(
          state,
          `${p.name} scored Endgame Intrigue "${def.name}" (+${bonusVp} points)!`,
          p.id
        );
      }
    }
  }

  // Tiebreakers: VP -> Spice -> Solari -> Water -> Garrison
  const sorted = [...state.players].sort((a, b) => {
    if (b.vp !== a.vp) return b.vp - a.vp;
    if (b.spice !== a.spice) return b.spice - a.spice;
    if (b.solari !== a.solari) return b.solari - a.solari;
    if (b.water !== a.water) return b.water - a.water;
    return b.garrison - a.garrison;
  });

  const best = sorted[0]!;
  state.winnerIds = sorted
    .filter(
      (p) =>
        p.vp === best.vp &&
        p.spice === best.spice &&
        p.solari === best.solari &&
        p.water === best.water &&
        p.garrison === best.garrison
    )
    .map((p) => p.id);

  state.phase = 'game-over';
  const winnerPlayers = state.winnerIds.map((id) => getPlayer(state, id));
  const winnerNames = winnerPlayers.map((p) => p.name).join(' & ');
  const winVerb =
    winnerPlayers.length > 1
      ? 'share victory'
      : verbFor(winnerPlayers[0]!, 'claim the Golden Lion Throne', 'claims the Golden Lion Throne');
  addLog(
    state,
    `Game Over after Round ${state.round}! ${winnerNames} ${winVerb} with ${best.vp} points!`
  );
}

// ── Main Pure Reducer ──

export function applyAction(prevState: DuneUprisingState, action: DuneAction): DuneUprisingState {
  const state = cloneState(prevState);
  if (state.phase === 'game-over') return prevState;

  switch (action.type) {
    case 'STAND_IN': {
      const player = getPlayer(state, action.playerId);
      if (action.on ? player.isAi : !player.standIn) return prevState;
      player.isAi = action.on;
      player.standIn = action.on || undefined;
      addLog(state, action.on ? `${player.name} is away. The computer plays for them.` : `${player.name} plays again.`, player.id);
      return state;
    }

    case 'SEND_AGENT': {
      const elig = getSpaceEligibility(state, action.playerId, action.cardUid, action.spaceId);
      if (!elig.legal) {
        throw new Error(elig.reason ?? 'Illegal agent placement');
      }
      const player = getPlayer(state, action.playerId);

      if (elig.requiresInfiltrate && elig.infiltratePostId) {
        state.pendingPrompts.unshift({
          kind: 'spy-recall',
          playerId: player.id,
          spaceId: action.spaceId,
          cardUid: action.cardUid,
          postId: elig.infiltratePostId,
          mode: 'infiltrate',
        });
        return state;
      }

      if (elig.gatherIntelPostId) {
        state.pendingPrompts.unshift({
          kind: 'spy-recall',
          playerId: player.id,
          spaceId: action.spaceId,
          cardUid: action.cardUid,
          postId: elig.gatherIntelPostId,
          mode: 'gather-intel',
        });
        return state;
      }

      executeAgentPlacement(state, player, action.cardUid, action.spaceId, 'none');
      return state;
    }

    case 'REVEAL_TURN': {
      if (state.phase !== 'agent-turns' || state.pendingPrompts.length > 0) {
        throw new Error('Cannot reveal right now');
      }
      const active = state.players[state.activePlayerIndex];
      if (!active || active.id !== action.playerId || active.hasRevealed) {
        throw new Error('Not eligible to reveal');
      }
      performRevealTurn(state, active);
      return state;
    }

    case 'ACQUIRE_CARD': {
      if (state.phase !== 'agent-turns' || state.pendingPrompts.length > 0) {
        throw new Error('Cannot acquire card right now');
      }
      const active = state.players[state.activePlayerIndex];
      if (!active || active.id !== action.playerId || !active.hasRevealed) {
        throw new Error('Must reveal before acquiring cards');
      }

      if (action.source === 'prepare-the-way') {
        const def = CARDS['prepare-the-way']!;
        if (state.prepareTheWayStock <= 0 || active.revealPersuasion < def.cost) {
          throw new Error('Cannot acquire Prepare the Way');
        }
        active.revealPersuasion -= def.cost;
        state.prepareTheWayStock -= 1;
        active.discard.push({ uid: allocUid(state, 'ptw'), defId: def.id });
        addLog(state, `${active.name} acquired Prepare the Way (2 Persuasion).`, active.id);
        return state;
      }

      if (action.source === 'spice-must-flow') {
        const def = CARDS['spice-must-flow']!;
        if (state.spiceMustFlowStock <= 0 || active.revealPersuasion < def.cost) {
          throw new Error('Cannot acquire The Spice Must Flow');
        }
        active.revealPersuasion -= def.cost;
        state.spiceMustFlowStock -= 1;
        active.vp += 1;
        active.discard.push({ uid: allocUid(state, 'smf'), defId: def.id });
        addLog(state, `${active.name} acquired The Spice Must Flow (+1 point)!`, active.id);
        return state;
      }

      // Imperium Row
      const rowIdx = state.imperiumRow.findIndex((c) => c.uid === action.cardUid);
      if (rowIdx < 0) throw new Error('Card not in Imperium Row');
      const [inst] = state.imperiumRow.splice(rowIdx, 1);
      const def = CARDS[inst!.defId]!;
      if (active.revealPersuasion < def.cost) {
        throw new Error(`Need ${def.cost} Persuasion`);
      }
      active.revealPersuasion -= def.cost;
      active.discard.push(inst!);
      if (def.acquireVp) active.vp += def.acquireVp;
      if (def.acquireBonus) applyResourceBundle(state, active, def.acquireBonus, def.name);

      // Replenish Imperium Row
      const next = state.imperiumDeck.pop();
      if (next) state.imperiumRow.push(next);

      addLog(
        state,
        `${active.name} acquired ${def.name} (${def.cost} Persuasion)${def.acquireVp ? ` and gained +${def.acquireVp} points!` : '.'}`,
        active.id
      );
      return state;
    }

    case 'END_REVEAL': {
      if (state.phase !== 'agent-turns' || state.pendingPrompts.length > 0) {
        throw new Error('Cannot end reveal right now');
      }
      const active = state.players[state.activePlayerIndex];
      if (!active || active.id !== action.playerId || !active.hasRevealed) {
        throw new Error('Must reveal first');
      }
      active.revealPersuasion = 0;
      advanceAgentTurn(state);
      return state;
    }

    case 'PLAY_INTRIGUE': {
      const check = canPlayIntrigue(state, action.playerId, action.intrigueUid);
      if (!check.legal) throw new Error(check.reason ?? 'Cannot play Intrigue');
      const player = getPlayer(state, action.playerId);
      const idx = player.intrigues.findIndex((i) => i.uid === action.intrigueUid);
      const [inst] = player.intrigues.splice(idx, 1);
      const def = INTRIGUES[inst!.defId]!;

      if (def.timing === 'plot') {
        player.spice -= def.plotCost?.spice ?? 0;
        player.solari -= def.plotCost?.solari ?? 0;
        player.water -= def.plotCost?.water ?? 0;
        if (def.plotEffect) {
          applyResourceBundle(state, player, def.plotEffect, `Intrigue: ${def.name}`);
          if (player.hasRevealed && def.plotEffect.persuasion) {
            player.revealPersuasion += def.plotEffect.persuasion;
          }
        }
        if (def.plotBreachWall) {
          breachShieldWall(state, player, def.name);
        }
        addLog(state, `${player.name} played Plot Intrigue "${def.name}".`, player.id);
        return state;
      }

      if (def.timing === 'combat') {
        player.playedCombatIntrigues.push(def.name);
        if (def.combatSummonWorm && player.hasMakerHooks && !isSandwormBlockedThisRound(state)) {
          summonSandworms(state, player, 1);
        } else if (def.combatSwords) {
          player.conflictSwords += def.combatSwords;
        }
        if (def.combatDeployTroops && player.garrison > 0) {
          const deployed = Math.min(player.garrison, def.combatDeployTroops);
          player.garrison -= deployed;
          player.conflictTroops += deployed;
        }
        // Reset other players' pass flag if they still have combat intrigues so they can react!
        for (const p of state.players) {
          if (p.id !== player.id && p.intrigues.some((i) => INTRIGUES[i.defId]?.timing === 'combat')) {
            p.combatPassed = false;
          }
        }
        addLog(
          state,
          `${player.name} played Combat Intrigue "${def.name}" (Strength now ${getPlayerConflictStrength(player)})!`,
          player.id
        );
        // Check if player still has combat intrigues; if not, auto-mark passed and advance
        if (!player.intrigues.some((i) => INTRIGUES[i.defId]?.timing === 'combat')) {
          player.combatPassed = true;
        }
        advanceCombatTurn(state);
        return state;
      }

      return state;
    }

    case 'PASS_COMBAT': {
      if (state.phase !== 'combat-intrigues' || state.pendingPrompts.length > 0) {
        throw new Error('Not in Combat Showdown');
      }
      const active = state.players[state.activePlayerIndex];
      if (!active || active.id !== action.playerId) {
        throw new Error('Not your Combat turn');
      }
      active.combatPassed = true;
      addLog(state, `${active.name} passed on Combat Intrigues.`, active.id);
      advanceCombatTurn(state);
      return state;
    }

    case 'RESOLVE_PROMPT': {
      const prompt = state.pendingPrompts[0];
      if (!prompt) throw new Error('No pending prompt');
      if (prompt.playerId !== action.playerId) throw new Error('Prompt belongs to another player');

      const player = getPlayer(state, prompt.playerId);
      state.pendingPrompts.shift();

      switch (prompt.kind) {
        case 'spy-recall': {
          if (action.choiceId === 'cancel') {
            return state;
          }
          if (prompt.mode === 'infiltrate') {
            executeAgentPlacement(state, player, prompt.cardUid, prompt.spaceId, 'infiltrate', prompt.postId);
          } else {
            const recall = action.choiceId === 'recall-draw' ? 'gather-intel' : 'none';
            executeAgentPlacement(state, player, prompt.cardUid, prompt.spaceId, recall, prompt.postId);
          }
          return state;
        }

        case 'choose-space-option': {
          const opt = prompt.options.find((o) => o.id === action.choiceId);
          if (!opt || opt.disabled) throw new Error(opt?.disabledReason ?? 'Invalid option');
          resolveSpaceOption(state, player, prompt.spaceId, action.choiceId);
          break;
        }

        case 'place-spy': {
          if (action.choiceId !== 'skip') {
            const postId = action.choiceId as ObservationPostId;
            if (!OBSERVATION_POSTS[postId] || state.observationPosts[postId]) {
              throw new Error('Observation Post unavailable');
            }
            if (player.spiesAvailable <= 0) throw new Error('No Spies available');
            state.observationPosts[postId] = player.id;
            player.spiesAvailable -= 1;
            addLog(
              state,
              `${player.name} placed a Spy at ${OBSERVATION_POSTS[postId].label}.`,
              player.id
            );
            if (player.leaderId === 'lady-jessica') {
              gainJessicaMemory(state, player, 1);
            }
            // Refresh any remaining queued place-spy prompts so their eligiblePosts stay live!
            const liveOpen = getOpenObservationPosts(state);
            state.pendingPrompts = state.pendingPrompts.filter((p) => {
              if (p.kind !== 'place-spy') return true;
              p.eligiblePosts = liveOpen;
              const owner = getPlayer(state, p.playerId);
              return liveOpen.length > 0 && owner.spiesAvailable > 0;
            });
          } else {
            addLog(state, `${player.name} declined to place a Spy.`, player.id);
          }
          break;
        }

        case 'deploy-troops': {
          const count = Math.max(
            0,
            Math.min(prompt.maxFromGarrison, player.garrison, action.extraValue ?? Number(action.choiceId) ?? 0)
          );
          if (count > 0) {
            player.garrison -= count;
            player.conflictTroops += count;
            addLog(
              state,
              `${player.name} deployed ${count} ${count === 1 ? 'Troop' : 'Troops'} into the Conflict (Strength: ${getPlayerConflictStrength(player)}).`,
              player.id
            );
          } else {
            addLog(state, `${player.name} kept their Troops in garrison.`, player.id);
          }
          break;
        }

        case 'trash-card': {
          if (action.choiceId !== 'skip' && action.cardUid) {
            const zone = action.zone ?? 'hand';
            const pile = zone === 'hand' ? player.hand : player.discard;
            const idx = pile.findIndex((c) => c.uid === action.cardUid);
            if (idx < 0) throw new Error('Card not found to trash');
            const [trashed] = pile.splice(idx, 1);
            const name = CARDS[trashed!.defId]?.name ?? trashed!.defId;
            if (prompt.rewardSpice) {
              player.spice += prompt.rewardSpice;
            }
            addLog(
              state,
              `${player.name} trashed ${name} from ${zone}${prompt.rewardSpice ? ` (+${prompt.rewardSpice} Spice)` : ''}.`,
              player.id
            );
          } else {
            addLog(state, `${player.name} skipped trashing a card.`, player.id);
          }
          break;
        }

        case 'choose-faction-influence': {
          if (action.choiceId !== 'skip') {
            const faction = action.choiceId as FactionId;
            if (!FACTION_META[faction]) throw new Error('Invalid faction');
            if (prompt.costSolari) {
              if (player.solari < prompt.costSolari) throw new Error('Not enough Solari');
              player.solari -= prompt.costSolari;
            }
            gainInfluence(state, player, faction, prompt.amount);
          }
          break;
        }

        case 'claim-contract': {
          if (action.choiceId !== 'skip') {
            const idx = state.contractMarket.indexOf(action.choiceId);
            if (idx < 0) throw new Error('Contract unavailable');
            const [cId] = state.contractMarket.splice(idx, 1);
            player.contracts.push(cId!);
            const nextC = state.contractDeck.pop();
            if (nextC) state.contractMarket.push(nextC);
            addLog(
              state,
              `${player.name} claimed CHOAM Contract "${CONTRACTS[cId!]?.name ?? cId}".`,
              player.id
            );
            // Refresh any remaining queued claim-contract prompts
            state.pendingPrompts = state.pendingPrompts.filter((p) => {
              if (p.kind !== 'claim-contract') return true;
              p.contractIds = [...state.contractMarket];
              return state.contractMarket.length > 0;
            });
          }
          break;
        }

        case 'signet-choice': {
          const opt = prompt.options.find((o) => o.id === action.choiceId);
          if (!opt || opt.disabled) throw new Error(opt?.disabledReason ?? 'Invalid option');
          resolveSignetChoice(state, player, prompt.leaderId, action.choiceId);
          break;
        }

        case 'jessica-repeat': {
          if (action.choiceId === 'repeat' && player.water >= 1) {
            player.water -= 1;
            player.jessicaUsedRepeatThisRound = true;
            addLog(
              state,
              `${player.name} spent 1 Water as Reverend Mother Jessica to repeat ${BOARD_SPACES[prompt.spaceId].name}!`,
              player.id
            );
            resolveSpaceEffect(state, player, prompt.spaceId, true);
          }
          break;
        }
      }

      // Check if all prompts are now cleared
      if (state.pendingPrompts.length === 0) {
        if (state.phase === 'round-cleanup') {
          state.advanceTurnAfterPrompts = false;
          finishRoundCleanup(state);
        } else if (state.phase === 'agent-turns' && state.advanceTurnAfterPrompts) {
          state.advanceTurnAfterPrompts = false;
          advanceAgentTurn(state);
        }
      }

      return state;
    }
  }
}

function resolveSpaceOption(
  state: DuneUprisingState,
  player: PlayerState,
  spaceId: BoardSpaceId,
  choiceId: string
): void {
  if (spaceId === 'dutiful-service') {
    if (choiceId === 'claim-contract') {
      queueClaimContract(state, player.id, 'Dutiful Service', false);
    } else {
      player.solari += 2;
      addLog(state, `${player.name} took +2 Solari at Dutiful Service.`, player.id);
    }
    return;
  }

  if (spaceId === 'gather-support') {
    player.garrison += 2;
    if (choiceId === 'paid-water') {
      player.solari -= 2;
      player.water += 1;
      addLog(
        state,
        `${player.name} paid 2 Solari at Gather Support for +2 Troops & +1 Water.`,
        player.id
      );
    } else {
      addLog(state, `${player.name} recruited +2 Troops at Gather Support.`, player.id);
    }
    return;
  }

  if (spaceId === 'spice-refinery') {
    if (choiceId === 'refine-spice') {
      player.spice -= 1;
      player.solari += 4;
      addLog(state, `${player.name} refined 1 Spice into +4 Solari at Spice Refinery.`, player.id);
    } else {
      player.solari += 2;
      addLog(state, `${player.name} collected +2 Solari at Spice Refinery.`, player.id);
    }
    return;
  }

  if (spaceId === 'sietch-tabr') {
    player.water += 1;
    if (choiceId === 'breach-wall') {
      breachShieldWall(state, player, 'Sietch Tabr');
    } else {
      player.garrison += 1;
      addLog(state, `${player.name} gained +1 Water & +1 Troop at Sietch Tabr.`, player.id);
      // Adjust pending deploy-troops max if already queued, or push one if garrison was previously 0
      const deployP = state.pendingPrompts.find(
        (p) => p.kind === 'deploy-troops' && p.playerId === player.id
      );
      if (deployP && deployP.kind === 'deploy-troops') {
        deployP.recruitedNow += 1;
        deployP.maxFromGarrison = Math.min(player.garrison, 2 + deployP.recruitedNow);
      } else {
        state.pendingPrompts.push({
          kind: 'deploy-troops',
          playerId: player.id,
          spaceId: 'sietch-tabr',
          maxFromGarrison: Math.min(player.garrison, 3),
          recruitedNow: 1,
        });
      }
    }
    return;
  }

  if (spaceId === 'hagga-basin') {
    if (choiceId === 'summon-worm') {
      summonSandworms(state, player, 1);
    } else {
      const bonus = state.makerSpice['hagga-basin'];
      state.makerSpice['hagga-basin'] = 0;
      const total = 2 + bonus;
      player.spice += total;
      addLog(
        state,
        `${player.name} harvested ${total} Spice (2 + ${bonus} Maker bonus) from Hagga Basin.`,
        player.id
      );
      checkContracts(state, player, 'harvest-spice');
    }
    return;
  }

  if (spaceId === 'deep-desert') {
    if (choiceId === 'summon-worms') {
      summonSandworms(state, player, 2);
    } else {
      const bonus = state.makerSpice['deep-desert'];
      state.makerSpice['deep-desert'] = 0;
      const total = 4 + bonus;
      player.spice += total;
      addLog(
        state,
        `${player.name} harvested ${total} Spice (4 + ${bonus} Maker bonus) from Deep Desert.`,
        player.id
      );
      checkContracts(state, player, 'harvest-spice');
    }
  }
}

function resolveSignetChoice(
  state: DuneUprisingState,
  player: PlayerState,
  leaderId: PlayerState['leaderId'],
  choiceId: string
): void {
  if (leaderId === 'lady-jessica') {
    if (choiceId === 'water') {
      player.water += 1;
      gainJessicaMemory(state, player, 1);
      addLog(state, `${player.name} chose +1 Water (+1 Memory) via Water of Life.`, player.id);
    } else {
      gainJessicaMemory(state, player, 1);
      queuePlaceSpy(state, player.id, 'Water of Life', true);
    }
    return;
  }

  if (leaderId === 'shaddam-iv') {
    if (choiceId === 'solari') {
      player.solari += 2;
      addLog(state, `${player.name} collected +2 Solari via Golden Lion Throne.`, player.id);
    } else {
      queueFactionInfluenceChoice(state, player.id, 'Golden Lion Throne', 1, 3, false);
    }
    return;
  }

  if (leaderId === 'princess-irulan') {
    if (choiceId === 'persuasion') {
      player.revealBonusPersuasion += 2;
      player.solari += 1;
      addLog(
        state,
        `${player.name} gained +2 Persuasion & +1 Solari via Chronicler's Insight.`,
        player.id
      );
    } else {
      queueTrashCard(state, player.id, "Chronicler's Insight", false, 2);
    }
    return;
  }

  if (leaderId === 'staban-tuek') {
    if (choiceId === 'spy') {
      queuePlaceSpy(state, player.id, 'Smuggler Contacts', true);
    } else {
      player.solari += 2;
      player.spice += 1;
      addLog(state, `${player.name} gained +2 Solari & +1 Spice via Smuggler Contacts.`, player.id);
    }
  }
}
