import { createSeededRng, shuffleArray } from '../../hub/random';
import {
  CHARACTER_LIST,
  CHARACTERS,
  DEFAULT_VILLAGER_NAMES,
  getDistribution,
  MINION_IDS,
  OUTSIDER_IDS,
  TOWNSFOLK_IDS,
} from './data';
import {
  createScriptGame,
  scriptCanVote,
  scriptDawn,
  scriptEndDay,
  scriptNominate,
  scriptReady,
  scriptSlayer,
  scriptSpeech,
  scriptTally,
  scriptVote,
} from './scriptEngine';
import type {
  Alignment,
  BotcGameState,
  BotcSetupConfig,
  CharacterId,
  ClocktowerEventCutscene,
  NightMessage,
  PlayerState,
} from './types';

/** Deterministic Mulberry32 step stored right in JSON-serializable state. */
function nextRand(state: BotcGameState): number {
  let t = (state.rngState + 0x6d2b79f5) | 0;
  state.rngState = t;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function randPick<T>(state: BotcGameState, items: readonly T[]): T {
  return items[Math.floor(nextRand(state) * items.length)];
}

function randShuffle<T>(state: BotcGameState, items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(nextRand(state) * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function allocId(state: BotcGameState, prefix: string): string {
  state.nextId += 1;
  return `${prefix}_${state.nextId}`;
}

function pushLog(state: BotcGameState, text: string, isPublic = true): void {
  state.nextId += 1;
  state.log.push({
    id: state.nextId,
    day: state.day,
    phase: state.phase,
    text,
    public: isPublic,
  });
}

function setCutscene(
  state: BotcGameState,
  payload: Omit<ClocktowerEventCutscene, 'id'>
): void {
  state.nextId += 1;
  state.lastCutscene = {
    id: state.nextId,
    ...payload,
  };
}

function isImpaired(player: PlayerState): boolean {
  return player.isDrunk || player.isPoisoned;
}

function registersAsEvil(state: BotcGameState, player: PlayerState): boolean {
  if (player.roleId === 'recluse' && !isImpaired(player)) {
    return nextRand(state) < 0.55;
  }
  if (player.roleId === 'spy' && !isImpaired(player)) {
    return nextRand(state) < 0.45;
  }
  return player.alignment === 'evil';
}

function getAlivePlayers(state: BotcGameState): PlayerState[] {
  return state.players.filter((p) => p.alive);
}

export function getPlayerById(state: BotcGameState, id: string | null | undefined): PlayerState | undefined {
  if (!id) return undefined;
  return state.players.find((p) => p.id === id);
}

/**
 * Returns the target selection required from this player during `night_actions`.
 * Uses `perceivedRoleId` so a Drunk who believes they are Fortune Teller or Monk
 * still receives the authentic waking prompt on their phone!
 */
export function getRequiredNightChoice(
  state: BotcGameState,
  player: PlayerState
): 'none' | 'single' | 'single_other' | 'pair' {
  if (state.v2) return 'none';
  if (state.phase === 'night_ravenkeeper') {
    if (
      state.tonightDeaths.includes(player.id) &&
      player.perceivedRoleId === 'ravenkeeper' &&
      !player.nightReady
    ) {
      return 'single';
    }
    return 'none';
  }
  if (state.phase !== 'night_actions' || !player.alive) return 'none';
  const def = CHARACTERS[player.perceivedRoleId];
  return state.day === 1 ? def.firstNightChoice : def.hasNightChoice;
}

/** Whether a player can legally cast a vote during the current nomination. */
export function canPlayerVote(
  state: BotcGameState,
  player: PlayerState
): { allowed: boolean; isGhostVote: boolean; reason?: string } {
  if (state.v2) return scriptCanVote(state, player);
  if (state.phase !== 'day_voting' || !state.nomination) {
    return { allowed: false, isGhostVote: false, reason: 'No active nomination' };
  }
  if (player.alive) {
    // Official Butler restriction: Butler may only vote if their Master is currently voting YES
    if (
      player.roleId === 'butler' &&
      !isImpaired(player) &&
      player.butlerMasterId &&
      state.nomination.votes[player.butlerMasterId] !== 'yes'
    ) {
      const master = getPlayerById(state, player.butlerMasterId);
      return {
        allowed: false,
        isGhostVote: false,
        reason: `Butler: wait for Master (${master?.name ?? 'Master'}) to raise hand`,
      };
    }
    return { allowed: true, isGhostVote: false };
  }
  if (player.hasGhostVote) {
    return { allowed: true, isGhostVote: true };
  }
  return { allowed: false, isGhostVote: false, reason: 'Ghost vote already spent' };
}

/**
 * Every new game, plain Trouble Brewing included, runs on the script engine. The functions below
 * still run games saved by the old Trouble Brewing engine (states without `v2`) to the end.
 */
export function createBotcGame(config: BotcSetupConfig): BotcGameState {
  return createScriptGame(config);
}

/** Deals a game the way the old Trouble Brewing engine did. Only tests use it, to stand in for old saves. */
export function createLegacyGame(config: BotcSetupConfig): BotcGameState {
  const rng = createSeededRng(config.seed);
  const seats = [...config.seats];
  // Pad to minimum 5 players with AI villagers if fewer seats were supplied
  let padIdx = 0;
  while (seats.length < 5) {
    const candidate = DEFAULT_VILLAGER_NAMES[padIdx % DEFAULT_VILLAGER_NAMES.length];
    padIdx++;
    if (!seats.some((s) => s.name === candidate)) {
      seats.push({ name: candidate, isAI: true });
    }
  }
  const clampedSeats = seats.slice(0, 15);
  const count = clampedSeats.length;

  const baseDist = getDistribution(count);
  const chosenMinions = shuffleArray(MINION_IDS, rng.next).slice(0, baseDist.minions);
  const hasBaron = chosenMinions.includes('baron');

  let outsiderCount = baseDist.outsiders + (hasBaron ? 2 : 0);
  outsiderCount = Math.min(OUTSIDER_IDS.length, outsiderCount);
  const townsfolkCount = Math.max(0, count - baseDist.demons - baseDist.minions - outsiderCount);

  const shuffledTownsfolk = shuffleArray(TOWNSFOLK_IDS, rng.next);
  const chosenTownsfolk = shuffledTownsfolk.slice(0, townsfolkCount);
  const unusedTownsfolk = shuffledTownsfolk.slice(townsfolkCount);

  const shuffledOutsiders = shuffleArray(OUTSIDER_IDS, rng.next);
  const chosenOutsiders = shuffledOutsiders.slice(0, outsiderCount);
  const unusedOutsiders = shuffledOutsiders.slice(outsiderCount);

  const deck: CharacterId[] = shuffleArray(
    [
      ...chosenTownsfolk,
      ...chosenOutsiders,
      ...chosenMinions,
      'imp',
    ],
    rng.next
  );

  let drunkFakeTownsfolk: CharacterId | null = null;
  if (deck.includes('drunk') && unusedTownsfolk.length > 0) {
    drunkFakeTownsfolk = unusedTownsfolk.shift()!;
  }

  // 3 Good characters not in play for Demon Bluffs
  const bluffPool: CharacterId[] = shuffleArray([...unusedTownsfolk, ...unusedOutsiders], rng.next);
  const demonBluffs = bluffPool.slice(0, 3);

  const players: PlayerState[] = clampedSeats.map((seat, idx) => {
    const roleId = deck[idx];
    const def = CHARACTERS[roleId];
    const isDrunk = roleId === 'drunk';
    const perceivedRoleId = isDrunk && drunkFakeTownsfolk ? drunkFakeTownsfolk : roleId;
    return {
      id: seat.id || `p${idx + 1}`,
      seatIndex: idx,
      name: seat.name.trim() || `Villager ${idx + 1}`,
      isAI: seat.isAI,
      roleId,
      perceivedRoleId,
      alignment: def.alignment,
      alive: true,
      hasGhostVote: true,
      isDrunk,
      isPoisoned: false,
      isProtectedByMonk: false,
      isRedHerring: false,
      virginAbilityUsed: false,
      slayerAbilityUsed: false,
      butlerMasterId: null,
      nominatedToday: false,
      wasNominatedToday: false,
      nightChoiceTargets: [],
      nightReady: false,
      nightInbox: [],
      publicClaim: null,
    };
  });

  // Assign Fortune Teller's Red Herring to a random Good player
  const goodPlayers = players.filter((p) => p.alignment === 'good');
  if (goodPlayers.length > 0) {
    const herring = goodPlayers[Math.floor(rng.next() * goodPlayers.length)];
    herring.isRedHerring = true;
  }

  const state: BotcGameState = {
    seed: config.seed >>> 0,
    rngState: rng.getState(),
    nextId: 1,
    scriptId: 'trouble-brewing',
    storytellerMode: config.storytellerMode,
    storytellerClientId: config.storytellerClientId ?? null,
    day: 1,
    phase: 'night_actions',
    players,
    demonBluffs,
    executedTodayId: null,
    executedTodayRoleId: null,
    tonightDeaths: [],
    nomination: null,
    onTheBlock: null,
    executionOccurredToday: false,
    winner: null,
    winReason: null,
    lastCutscene: null,
    speeches: [],
    log: [],
    dawnAnnouncement: 'Night 1 descends over Ravenswood Bluff. Check your phones in secret!',
    aiSpokeOnDay: 0,
    aiNominationsToday: 0,
  };

  pushLog(
    state,
    `The clock strikes midnight over Ravenswood Bluff (${count} townsfolk gathered — Trouble Brewing).`,
    true
  );
  pushLog(
    state,
    `Grimoire dealt. Demon Bluffs: ${demonBluffs.map((b) => CHARACTERS[b].name).join(', ')}.`,
    false
  );

  return state;
}

function cloneState(state: BotcGameState): BotcGameState {
  return structuredClone(state);
}

/**
 * Submits a player's Night Step 1 action (or Ready confirmation if they have no choice),
 * or a Ravenkeeper's dying inspection choice during `night_ravenkeeper`,
 * or "Ready for Dawn" during `night_info`.
 */
export function submitNightAction(
  prev: BotcGameState,
  playerId: string,
  targets: string[] = []
): BotcGameState {
  if (prev.v2) return scriptReady(prev, playerId);
  if (
    prev.phase !== 'night_actions' &&
    prev.phase !== 'night_ravenkeeper' &&
    prev.phase !== 'night_info'
  ) {
    return prev;
  }
  const state = cloneState(prev);
  const player = getPlayerById(state, playerId);
  if (!player) return prev;

  if (state.phase === 'night_info') {
    player.nightReady = true;
    const allHumansReady = state.players.every((p) => p.isAI || p.nightReady);
    if (allHumansReady && state.storytellerMode === 'auto') {
      return advanceToDawn(state);
    }
    return state;
  }

  if (state.phase === 'night_ravenkeeper') {
    if (!state.tonightDeaths.includes(player.id) || player.perceivedRoleId !== 'ravenkeeper') {
      return prev;
    }
    const targetId = targets[0];
    const target = getPlayerById(state, targetId);
    if (!target) return prev;
    player.nightChoiceTargets = [target.id];
    player.nightReady = true;

    // Resolve Ravenkeeper inspection immediately
    let revealedRole: CharacterId = target.roleId;
    if (isImpaired(player)) {
      const otherRoles = CHARACTER_LIST.map((c) => c.id).filter((r) => r !== target.roleId);
      revealedRole = randPick(state, otherRoles);
    } else if (target.roleId === 'recluse' && nextRand(state) < 0.4) {
      revealedRole = randPick(state, [...MINION_IDS, 'imp']);
    } else if (target.roleId === 'spy' && nextRand(state) < 0.4) {
      revealedRole = randPick(state, TOWNSFOLK_IDS);
    }
    player.nightInbox.push({
      id: allocId(state, 'msg'),
      night: state.day,
      title: 'Ravenkeeper’s Final Vision',
      body: `As darkness claims you, your ravens whisper that ${target.name} is the ${CHARACTERS[revealedRole].name}.`,
      highlightPlayerIds: [target.id],
      revealCharacterIds: [revealedRole],
    });
    pushLog(
      state,
      `Ravenkeeper (${player.name}) inspected ${target.name} and learned ${CHARACTERS[revealedRole].name}.`,
      false
    );
    return finalizeNightInfoPhase(state);
  }

  // phase === 'night_actions'
  const req = getRequiredNightChoice(state, player);
  if (req === 'single') {
    const t = getPlayerById(state, targets[0]);
    if (!t) return prev;
    player.nightChoiceTargets = [t.id];
  } else if (req === 'single_other') {
    const t = getPlayerById(state, targets[0]);
    if (!t || t.id === player.id) return prev;
    player.nightChoiceTargets = [t.id];
  } else if (req === 'pair') {
    const unique = Array.from(new Set(targets)).filter((tid) => Boolean(getPlayerById(state, tid)));
    if (unique.length !== 2) return prev;
    player.nightChoiceTargets = unique;
  } else {
    player.nightChoiceTargets = [];
  }
  player.nightReady = true;

  // If every player (human + AI) is ready in Auto-Storyteller mode, automatically resolve the night!
  if (state.storytellerMode === 'auto' && state.players.every((p) => p.nightReady)) {
    return resolveNightActions(state);
  }
  return state;
}

/**
 * Resolves Night Step 1 in exact official Trouble Brewing night order:
 * Poisoner -> Butler -> Monk -> Imp (with Soldier/Monk/Mayor/Starpass/Scarlet Woman) -> Ravenkeeper check -> Info delivery.
 */
export function resolveNightActions(prev: BotcGameState): BotcGameState {
  if (prev.v2) return prev;
  if (prev.phase !== 'night_actions') return prev;
  const state = cloneState(prev);

  // Clear previous night reminders
  for (const p of state.players) {
    p.isPoisoned = false;
    p.isProtectedByMonk = false;
  }
  state.tonightDeaths = [];

  // 1. Poisoner
  const poisoner = state.players.find((p) => p.alive && p.roleId === 'poisoner' && !p.isDrunk);
  if (poisoner && poisoner.nightChoiceTargets[0]) {
    const victim = getPlayerById(state, poisoner.nightChoiceTargets[0]);
    if (victim) {
      victim.isPoisoned = true;
      pushLog(state, `Poisoner (${poisoner.name}) poisoned ${victim.name}.`, false);
    }
  }

  // 2. Butler
  const butler = state.players.find((p) => p.alive && p.roleId === 'butler');
  if (butler && butler.nightChoiceTargets[0]) {
    const master = getPlayerById(state, butler.nightChoiceTargets[0]);
    if (master && master.id !== butler.id) {
      butler.butlerMasterId = master.id;
      pushLog(state, `Butler (${butler.name}) chose ${master.name} as Master.`, false);
    }
  }

  // 3. Monk (Night 2+)
  if (state.day >= 2) {
    const monk = state.players.find((p) => p.alive && p.roleId === 'monk' && !isImpaired(p));
    if (monk && monk.nightChoiceTargets[0]) {
      const target = getPlayerById(state, monk.nightChoiceTargets[0]);
      if (target && target.id !== monk.id) {
        target.isProtectedByMonk = true;
        pushLog(state, `Monk (${monk.name}) protected ${target.name} tonight.`, false);
      }
    }
  }

  // 4. Imp Attack (Night 2+)
  if (state.day >= 2) {
    const imp = state.players.find((p) => p.alive && p.roleId === 'imp');
    if (imp && !isImpaired(imp) && imp.nightChoiceTargets[0]) {
      let target = getPlayerById(state, imp.nightChoiceTargets[0]);
      if (target && target.alive) {
        if (target.id === imp.id) {
          // Official Imp Starpass!
          imp.alive = false;
          state.tonightDeaths.push(imp.id);
          pushLog(state, `Imp (${imp.name}) killed themselves in the night (Starpass)!`, false);

          const aliveMinions = state.players.filter(
            (p) => p.alive && CHARACTERS[p.roleId].team === 'minion'
          );
          if (aliveMinions.length > 0) {
            const successor =
              aliveMinions.find((m) => m.roleId === 'scarlet_woman') ??
              randPick(state, aliveMinions);
            successor.roleId = 'imp';
            successor.perceivedRoleId = 'imp';
            successor.nightInbox.push({
              id: allocId(state, 'msg'),
              night: state.day,
              title: 'The Demon Crown Passes to You!',
              body: `The Imp (${imp.name}) sacrificed themselves. You are now the Imp!`,
              highlightPlayerIds: [imp.id],
              revealCharacterIds: ['imp'],
              isEvilTeamInfo: true,
            });
            pushLog(state, `${successor.name} became the new Imp via Starpass.`, false);
          }
        } else {
          const blockedByMonk = target.isProtectedByMonk;
          const blockedBySoldier = target.roleId === 'soldier' && !isImpaired(target);

          if (blockedByMonk || blockedBySoldier) {
            state.impMissedIds = [...(state.impMissedIds ?? []), target.id];
            pushLog(
              state,
              `Imp attacked ${target.name}, but ${blockedByMonk ? 'the Monk’s protection' : 'the Soldier’s steel'} saved them!`,
              false
            );
          } else {
            // Mayor bounce check
            if (target.roleId === 'mayor' && !isImpaired(target) && nextRand(state) < 0.65) {
              const bounceCandidates = state.players.filter(
                (p) =>
                  p.alive &&
                  p.id !== target!.id &&
                  p.roleId !== 'imp' &&
                  !p.isProtectedByMonk &&
                  !(p.roleId === 'soldier' && !isImpaired(p))
              );
              if (bounceCandidates.length > 0) {
                const redirected = randPick(state, bounceCandidates);
                pushLog(
                  state,
                  `Imp attacked the Mayor (${target.name}), but the blow bounced onto ${redirected.name}!`,
                  false
                );
                target = redirected;
              }
            }
            target.alive = false;
            state.tonightDeaths.push(target.id);
            pushLog(state, `Imp (${imp.name}) slew ${target.name} during Night ${state.day}.`, false);
          }
        }
      }
    } else if (imp && isImpaired(imp)) {
      pushLog(state, `Imp (${imp.name}) was poisoned and failed to kill tonight.`, false);
    }
  }

  // Check if a Ravenkeeper (or Drunk who thinks they are Ravenkeeper) died tonight
  const deadRavenkeeper = state.players.find(
    (p) => state.tonightDeaths.includes(p.id) && p.perceivedRoleId === 'ravenkeeper'
  );
  if (deadRavenkeeper) {
    deadRavenkeeper.nightReady = false;
    deadRavenkeeper.nightChoiceTargets = [];
    state.phase = 'night_ravenkeeper';
    state.dawnAnnouncement = 'The night is not yet over… shadows stir around the clocktower.';
    return state;
  }

  return finalizeNightInfoPhase(state);
}

function getAliveNeighbors(state: BotcGameState, player: PlayerState): [PlayerState, PlayerState] | null {
  const n = state.players.length;
  let cw: PlayerState | null = null;
  let ccw: PlayerState | null = null;
  for (let step = 1; step < n; step++) {
    const candidate = state.players[(player.seatIndex + step) % n];
    if (candidate.alive) {
      cw = candidate;
      break;
    }
  }
  for (let step = 1; step < n; step++) {
    const candidate = state.players[(player.seatIndex - step + n) % n];
    if (candidate.alive) {
      ccw = candidate;
      break;
    }
  }
  if (!cw || !ccw) return null;
  return [cw, ccw];
}

function finalizeNightInfoPhase(state: BotcGameState): BotcGameState {
  const imp = state.players.find((p) => p.roleId === 'imp');
  const minions = state.players.filter((p) => CHARACTERS[p.roleId].team === 'minion');

  // Night 1 Evil Team Knowledge (Minions learn Demon; Demon learns Minions + 3 Bluffs), with 7 or more players
  if (state.day === 1 && state.players.length >= 7) {
    if (imp) {
      const minionNames = minions.map((m) => m.name).join(', ') || 'None';
      const bluffNames = state.demonBluffs.map((b) => CHARACTERS[b].name).join(', ');
      imp.nightInbox.push({
        id: allocId(state, 'msg'),
        night: 1,
        title: 'Demon’s Night 1 Briefing',
        body: `Your Minion${minions.length === 1 ? '' : 's'}: ${minionNames}.`,
        detail: `3 Not-in-Play Bluffs: ${bluffNames}`,
        highlightPlayerIds: minions.map((m) => m.id),
        revealCharacterIds: [...state.demonBluffs],
        isEvilTeamInfo: true,
      });
    }
    for (const m of minions) {
      const fellowMinions = minions.filter((o) => o.id !== m.id);
      const extra =
        fellowMinions.length > 0
          ? ` Fellow Minion${fellowMinions.length === 1 ? '' : 's'}: ${fellowMinions
              .map((o) => o.name)
              .join(', ')}.`
          : '';
      m.nightInbox.push({
        id: allocId(state, 'msg'),
        night: 1,
        title: 'Minion’s Night 1 Briefing',
        body: `Your Demon is ${imp ? imp.name : 'Unknown'}.${extra}`,
        highlightPlayerIds: [
          ...(imp ? [imp.id] : []),
          ...fellowMinions.map((o) => o.id),
        ],
        isEvilTeamInfo: true,
      });
    }
  }

  // Deliver role-specific info to every alive player (and perceived Drunk roles!)
  for (const player of state.players) {
    const startInboxCount = player.nightInbox.length;
    if (!player.alive) {
      // Dead players still mark ready quickly unless Ravenkeeper already got a vision
      player.nightReady = player.isAI;
      continue;
    }

    const perceived = player.perceivedRoleId;
    const impaired = isImpaired(player);
    const others = state.players.filter((p) => p.id !== player.id);

    if (state.day === 1 && perceived === 'washerwoman') {
      const realTownsfolk = others.filter(
        (p) =>
          CHARACTERS[p.roleId].team === 'townsfolk' ||
          (p.roleId === 'spy' && !isImpaired(p) && nextRand(state) < 0.35)
      );
      if (!impaired && realTownsfolk.length > 0) {
        const trueP = randPick(state, realTownsfolk);
        const shownRole =
          CHARACTERS[trueP.roleId].team === 'townsfolk'
            ? trueP.roleId
            : randPick(state, TOWNSFOLK_IDS.filter((r) => r !== 'washerwoman'));
        const decoy = randPick(state, others.filter((o) => o.id !== trueP.id));
        const pair = randShuffle(state, [trueP, decoy]);
        player.nightInbox.push({
          id: allocId(state, 'msg'),
          night: 1,
          title: 'Washerwoman’s Vision',
          body: `One of ${pair[0].name} or ${pair[1].name} is the ${CHARACTERS[shownRole].name}.`,
          highlightPlayerIds: [pair[0].id, pair[1].id],
          revealCharacterIds: [shownRole],
        });
      } else {
        const pair = randShuffle(state, others).slice(0, 2);
        const falseRole = randPick(state, TOWNSFOLK_IDS.filter((r) => r !== 'washerwoman'));
        player.nightInbox.push({
          id: allocId(state, 'msg'),
          night: 1,
          title: 'Washerwoman’s Vision',
          body: `One of ${pair[0].name} or ${pair[1].name} is the ${CHARACTERS[falseRole].name}.`,
          highlightPlayerIds: [pair[0].id, pair[1].id],
          revealCharacterIds: [falseRole],
        });
      }
    } else if (state.day === 1 && perceived === 'librarian') {
      const realOutsiders = others.filter(
        (p) =>
          CHARACTERS[p.roleId].team === 'outsider' ||
          (p.roleId === 'spy' && !isImpaired(p) && nextRand(state) < 0.3)
      );
      if (!impaired) {
        if (realOutsiders.length === 0) {
          player.nightInbox.push({
            id: allocId(state, 'msg'),
            night: 1,
            title: 'Librarian’s Ledger',
            body: 'There are ZERO Outsiders in play tonight.',
          });
        } else {
          const trueO = randPick(state, realOutsiders);
          const shownRole =
            CHARACTERS[trueO.roleId].team === 'outsider'
              ? trueO.roleId
              : randPick(state, OUTSIDER_IDS);
          const decoy = randPick(state, others.filter((o) => o.id !== trueO.id));
          const pair = randShuffle(state, [trueO, decoy]);
          player.nightInbox.push({
            id: allocId(state, 'msg'),
            night: 1,
            title: 'Librarian’s Ledger',
            body: `One of ${pair[0].name} or ${pair[1].name} is the ${CHARACTERS[shownRole].name}.`,
            highlightPlayerIds: [pair[0].id, pair[1].id],
            revealCharacterIds: [shownRole],
          });
        }
      } else {
        const pair = randShuffle(state, others).slice(0, 2);
        const falseRole = randPick(state, OUTSIDER_IDS);
        player.nightInbox.push({
          id: allocId(state, 'msg'),
          night: 1,
          title: 'Librarian’s Ledger',
          body: `One of ${pair[0].name} or ${pair[1].name} is the ${CHARACTERS[falseRole].name}.`,
          highlightPlayerIds: [pair[0].id, pair[1].id],
          revealCharacterIds: [falseRole],
        });
      }
    } else if (state.day === 1 && perceived === 'investigator') {
      const realMinions = others.filter(
        (p) =>
          CHARACTERS[p.roleId].team === 'minion' ||
          (p.roleId === 'recluse' && !isImpaired(p) && nextRand(state) < 0.4)
      );
      if (!impaired && realMinions.length > 0) {
        const trueM = randPick(state, realMinions);
        const shownRole =
          CHARACTERS[trueM.roleId].team === 'minion'
            ? trueM.roleId
            : randPick(state, MINION_IDS);
        const decoy = randPick(state, others.filter((o) => o.id !== trueM.id));
        const pair = randShuffle(state, [trueM, decoy]);
        player.nightInbox.push({
          id: allocId(state, 'msg'),
          night: 1,
          title: 'Investigator’s Dossier',
          body: `One of ${pair[0].name} or ${pair[1].name} is the ${CHARACTERS[shownRole].name}.`,
          highlightPlayerIds: [pair[0].id, pair[1].id],
          revealCharacterIds: [shownRole],
        });
      } else {
        const pair = randShuffle(state, others).slice(0, 2);
        const falseRole = randPick(state, MINION_IDS);
        player.nightInbox.push({
          id: allocId(state, 'msg'),
          night: 1,
          title: 'Investigator’s Dossier',
          body: `One of ${pair[0].name} or ${pair[1].name} is the ${CHARACTERS[falseRole].name}.`,
          highlightPlayerIds: [pair[0].id, pair[1].id],
          revealCharacterIds: [falseRole],
        });
      }
    } else if (state.day === 1 && perceived === 'chef') {
      const evilFlags = state.players.map((p) => registersAsEvil(state, p));
      let pairs = 0;
      for (let i = 0; i < state.players.length; i++) {
        if (evilFlags[i] && evilFlags[(i + 1) % state.players.length]) {
          pairs += 1;
        }
      }
      if (impaired) {
        pairs = pairs === 0 ? 1 : Math.max(0, pairs + (nextRand(state) < 0.5 ? -1 : 1));
      }
      player.nightInbox.push({
        id: allocId(state, 'msg'),
        night: 1,
        title: 'Chef’s Reading',
        body: `There ${pairs === 1 ? 'is 1 pair' : `are ${pairs} pairs`} of adjacent evil players in the circle.`,
      });
    } else if (perceived === 'empath') {
      const neighbors = getAliveNeighbors(state, player);
      if (neighbors) {
        let evilCount =
          (registersAsEvil(state, neighbors[0]) ? 1 : 0) +
          (neighbors[1].id !== neighbors[0].id && registersAsEvil(state, neighbors[1]) ? 1 : 0);
        if (impaired) {
          const alts = [0, 1, 2].filter((v) => v !== evilCount);
          evilCount = randPick(state, alts);
        }
        player.nightInbox.push({
          id: allocId(state, 'msg'),
          night: state.day,
          title: `Empath’s Sense (Night ${state.day})`,
          body: `${evilCount} of your alive neighbors (${neighbors[0].name} & ${neighbors[1].name}) ${evilCount === 1 ? 'is' : 'are'} evil.`,
          highlightPlayerIds: [neighbors[0].id, neighbors[1].id],
        });
      }
    } else if (perceived === 'fortune_teller') {
      const chosen = player.nightChoiceTargets
        .map((tid) => getPlayerById(state, tid))
        .filter((p): p is PlayerState => Boolean(p));
      if (chosen.length === 2) {
        let detectsDemon = chosen.some(
          (t) =>
            t.roleId === 'imp' ||
            t.isRedHerring ||
            (t.roleId === 'recluse' && !isImpaired(t) && nextRand(state) < 0.45)
        );
        if (impaired) {
          detectsDemon = !detectsDemon;
        }
        player.nightInbox.push({
          id: allocId(state, 'msg'),
          night: state.day,
          title: `Fortune Teller’s Reading (Night ${state.day})`,
          body: `${chosen[0].name} & ${chosen[1].name}: ${
            detectsDemon ? 'YES — a Demon aura registers!' : 'NO — neither registers as a Demon.'
          }`,
          highlightPlayerIds: [chosen[0].id, chosen[1].id],
        });
      }
    } else if (state.day >= 2 && perceived === 'undertaker') {
      if (state.executedTodayId && state.executedTodayRoleId) {
        const execPlayer = getPlayerById(state, state.executedTodayId);
        let shownRole: CharacterId = state.executedTodayRoleId;
        if (impaired) {
          const alts = CHARACTER_LIST.map((c) => c.id).filter((r) => r !== shownRole);
          shownRole = randPick(state, alts);
        } else if (shownRole === 'spy' && nextRand(state) < 0.45) {
          shownRole = randPick(state, TOWNSFOLK_IDS);
        } else if (shownRole === 'recluse' && nextRand(state) < 0.35) {
          shownRole = randPick(state, [...MINION_IDS, 'imp']);
        }
        player.nightInbox.push({
          id: allocId(state, 'msg'),
          night: state.day,
          title: `Undertaker’s Autopsy (Night ${state.day})`,
          body: `${execPlayer?.name ?? 'The executed villager'} was the ${CHARACTERS[shownRole].name}.`,
          highlightPlayerIds: execPlayer ? [execPlayer.id] : [],
          revealCharacterIds: [shownRole],
        });
      }
    } else if (player.roleId === 'spy' && !isImpaired(player)) {
      const grimSummary = state.players
        .map((p) => `${p.name}: ${CHARACTERS[p.roleId].name}${p.alive ? '' : ' (Dead)'}${p.isDrunk ? ' [Drunk]' : ''}${p.isPoisoned ? ' [Poisoned]' : ''}`)
        .join(' · ');
      player.nightInbox.push({
        id: allocId(state, 'msg'),
        night: state.day,
        title: `Spy’s Grimoire Glimpse (Night ${state.day})`,
        body: grimSummary,
        isGrimoireView: true,
      });
    }

    if (player.nightInbox.length === startInboxCount) {
      player.nightInbox.push({
        id: allocId(state, 'msg'),
        night: state.day,
        title: `Night ${state.day} Passes`,
        body: 'The clocktower chimes in the mist. No new visions arrive for you tonight.',
      });
    }

    // AI players auto-ready for Dawn; human phones wait to confirm reading their private report
    player.nightReady = player.isAI;
  }

  state.phase = 'night_info';
  state.dawnAnnouncement = `Night ${state.day} whispers have been delivered to phones. Tap Ready for Dawn!`;

  // If there are NO human players at all (pure AI simulation), go straight to Dawn!
  if (state.storytellerMode === 'auto' && state.players.every((p) => p.nightReady)) {
    return advanceToDawn(state);
  }
  return state;
}

/** Transitions from Night Info to Day Discussion, announcing night casualties publicly. */
export function advanceToDawn(prev: BotcGameState): BotcGameState {
  if (prev.v2) return scriptDawn(prev);
  const state = cloneState(prev);

  // Check if Evil already won at night (<= 2 alive and Demon alive)
  const alive = getAlivePlayers(state);
  const aliveImp = alive.some((p) => p.roleId === 'imp');
  if (alive.length <= 2 && aliveImp) {
    return finishGame(
      state,
      'evil',
      `Only ${alive.length} villagers remain alive as Dawn breaks—the Imp claims Ravenswood Bluff!`
    );
  }
  if (!aliveImp) {
    return finishGame(state, 'good', 'The Demon perished in the night—Good triumphs over Ravenswood Bluff!');
  }

  const deadNames = state.tonightDeaths
    .map((id) => getPlayerById(state, id)?.name)
    .filter((n): n is string => Boolean(n));

  if (state.day === 1) {
    state.dawnAnnouncement =
      'Dawn breaks on Day 1! Discuss your visions, share clues, and nominate a suspect.';
    pushLog(state, 'Day 1 dawns over Ravenswood Bluff. The town awakens.', true);
  } else if (deadNames.length > 0) {
    const namesStr = deadNames.join(' & ');
    state.dawnAnnouncement = `Dawn breaks on Day ${state.day} — ${namesStr} died in the night!`;
    pushLog(state, `Day ${state.day} dawns: ${namesStr} died during the night.`, true);
    setCutscene(state, {
      kind: 'dawn_death',
      kicker: `DAWN OF DAY ${state.day}`,
      title: `${namesStr} Died in the Night`,
      subtitle: 'A velvet death shroud drapes the cobblestone seat. Their Ghost Vote remains.',
      subjectPlayerId: state.tonightDeaths[0],
      tone: 'evil',
    });
  } else {
    state.dawnAnnouncement = `Dawn breaks on Day ${state.day} — a peaceful night! Nobody died.`;
    pushLog(state, `Day ${state.day} dawns: Nobody died in the night!`, true);
    setCutscene(state, {
      kind: 'dawn_peaceful',
      kicker: `DAWN OF DAY ${state.day}`,
      title: 'A Peaceful Night!',
      subtitle: 'Everyone survived until sunrise. Did the Monk, Soldier, or Poisoner intervene?',
      tone: 'good',
    });
  }

  // Reset daily tracking
  for (const p of state.players) {
    p.nominatedToday = false;
    p.wasNominatedToday = false;
    p.nightChoiceTargets = [];
    p.nightReady = false;
  }
  state.nomination = null;
  state.onTheBlock = null;
  state.highVotesToday = 0;
  state.executionOccurredToday = false;
  state.executedTodayId = null;
  state.executedTodayRoleId = null;
  state.phase = 'day_discussion';
  return state;
}

/** Records a public speech / role claim in the Town Square feed. */
export function postPublicSpeech(
  prev: BotcGameState,
  playerId: string,
  text: string,
  claimedRoleId?: CharacterId | null
): BotcGameState {
  if (prev.v2) return scriptSpeech(prev, playerId, text, claimedRoleId);
  const trimmed = text.trim();
  if (!trimmed) return prev;
  const state = cloneState(prev);
  const player = getPlayerById(state, playerId);
  if (!player) return prev;
  if (claimedRoleId !== undefined) {
    player.publicClaim = claimedRoleId;
  }
  state.speeches.push({
    id: allocId(state, 'sp'),
    day: state.day,
    playerId: player.id,
    playerName: player.name,
    text: trimmed.slice(0, 220),
    claimedRoleId: claimedRoleId ?? player.publicClaim,
  });
  return state;
}

/** Public Day Ability: Slayer Shot (anyone may publicly claim Slayer and fire once per game). */
export function declareSlayerShot(
  prev: BotcGameState,
  actorId: string,
  targetId: string
): BotcGameState {
  if (prev.v2) return scriptSlayer(prev, actorId, targetId);
  if (prev.phase !== 'day_discussion') return prev;
  const state = cloneState(prev);
  const actor = getPlayerById(state, actorId);
  const target = getPlayerById(state, targetId);
  if (!actor || !target || !actor.alive || !target.alive || actor.slayerAbilityUsed || actor.id === target.id) {
    return prev;
  }

  actor.slayerAbilityUsed = true;
  actor.publicClaim = 'slayer';

  const isRealHealthySlayer = actor.roleId === 'slayer' && !isImpaired(actor);
  const targetIsDemon =
    target.roleId === 'imp' ||
    (target.roleId === 'recluse' && !isImpaired(target) && nextRand(state) < 0.25);

  if (isRealHealthySlayer && targetIsDemon) {
    const aliveBefore = getAlivePlayers(state).length;
    target.alive = false;
    pushLog(
      state,
      `SLAYER SHOT! ${actor.name} fired a silver bolt at ${target.name} — and ${target.name} fell dead instantly!`,
      true
    );

    if (target.roleId === 'imp') {
      const scarlet = state.players.find(
        (p) => p.alive && p.roleId === 'scarlet_woman' && !isImpaired(p)
      );
      if (scarlet && aliveBefore >= 5) {
        scarlet.roleId = 'imp';
        scarlet.perceivedRoleId = 'imp';
        scarlet.nightInbox.push({
          id: allocId(state, 'msg'),
          night: state.day,
          title: 'Scarlet Woman Ascends!',
          body: `The Slayer felled the Imp while ${aliveBefore} lived. You are now the Imp!`,
          revealCharacterIds: ['imp'],
          isEvilTeamInfo: true,
        });
        pushLog(state, `Scarlet Woman (${scarlet.name}) secretly became the new Imp!`, false);
        setCutscene(state, {
          kind: 'slayer_hit',
          kicker: 'SLAYER SHOT',
          title: `${actor.name} Slew ${target.name}!`,
          subtitle: 'The silver bolt struck true—yet an ominous chill lingers in Ravenswood Bluff…',
          subjectPlayerId: actor.id,
          secondaryPlayerId: target.id,
          tone: 'good',
        });
        return state;
      }
      setCutscene(state, {
        kind: 'slayer_hit',
        kicker: 'SLAYER SHOT',
        title: `${actor.name} Slew the Demon!`,
        subtitle: `${target.name} crumbles to ash in the town square!`,
        subjectPlayerId: actor.id,
        secondaryPlayerId: target.id,
        tone: 'good',
      });
      return finishGame(state, 'good', `The Slayer (${actor.name}) shot and killed the Imp (${target.name})!`);
    }

    // Recluse died to Slayer shot!
    setCutscene(state, {
      kind: 'slayer_hit',
      kicker: 'SLAYER SHOT',
      title: `${actor.name} Struck ${target.name}!`,
      subtitle: `${target.name} collapsed in the square—yet the game continues!`,
      subjectPlayerId: actor.id,
      secondaryPlayerId: target.id,
      tone: 'neutral',
    });
    return state;
  }

  pushLog(
    state,
    `${actor.name} claimed Slayer and shot ${target.name}… nothing happened.`,
    true
  );
  setCutscene(state, {
    kind: 'slayer_miss',
    kicker: 'SLAYER SHOT',
    title: `${actor.name} Fired at ${target.name}`,
    subtitle: 'Silence falls across the square… nothing happens.',
    subjectPlayerId: actor.id,
    secondaryPlayerId: target.id,
    tone: 'neutral',
  });
  return state;
}

/** Opens a public nomination during Day Discussion (handling Virgin trigger immediately). */
export function openNomination(
  prev: BotcGameState,
  nominatorId: string,
  nomineeId: string
): BotcGameState {
  if (prev.v2) return scriptNominate(prev, nominatorId, nomineeId);
  if (prev.phase !== 'day_discussion' || prev.executionOccurredToday) return prev;
  const state = cloneState(prev);
  const nominator = getPlayerById(state, nominatorId);
  const nominee = getPlayerById(state, nomineeId);
  if (!nominator || !nominee || !nominator.alive || nominator.nominatedToday || nominee.wasNominatedToday) {
    return prev;
  }

  nominator.nominatedToday = true;
  nominee.wasNominatedToday = true;

  // Check Virgin Trigger
  if (nominee.roleId === 'virgin' && !nominee.virginAbilityUsed) {
    nominee.virginAbilityUsed = true;
    const nominatorIsTownsfolk =
      CHARACTERS[nominator.roleId].team === 'townsfolk' ||
      (nominator.roleId === 'spy' && !isImpaired(nominator) && nextRand(state) < 0.5);

    if (nominee.alive && !isImpaired(nominee) && nominatorIsTownsfolk) {
      nominator.alive = false;
      state.executedTodayId = nominator.id;
      state.executedTodayRoleId = nominator.roleId;
      state.executionOccurredToday = true;
      state.onTheBlock = null;
      pushLog(
        state,
        `VIRGIN TRIGGER! ${nominator.name} nominated ${nominee.name} (the Virgin) and was immediately executed!`,
        true
      );
      setCutscene(state, {
        kind: 'virgin_trigger',
        kicker: 'THE VIRGIN’S PURITY',
        title: `${nominator.name} Is Immediately Executed!`,
        subtitle: `Nominating ${nominee.name} invoked the Virgin’s wrath—ending the day’s executions.`,
        subjectPlayerId: nominator.id,
        secondaryPlayerId: nominee.id,
        tone: 'good',
      });

      const aliveAfter = getAlivePlayers(state);
      if (aliveAfter.length <= 2 && aliveAfter.some((p) => p.roleId === 'imp')) {
        return finishGame(state, 'evil', 'Only 2 villagers remain alive—Evil claims Ravenswood Bluff!');
      }
      return state;
    }
  }

  const aliveCount = getAlivePlayers(state).length;
  const minThreshold = Math.ceil(aliveCount / 2);
  // The nominee must beat the most votes anyone got today, even after a tie cleared the block.
  const high = Math.max(state.onTheBlock?.votes ?? 0, state.highVotesToday ?? 0);
  const votesRequired = Math.max(minThreshold, high ? high + 1 : 0);

  // Clockwise order starting immediately after nominee, ending on nominee
  const n = state.players.length;
  const clockOrder: string[] = [];
  for (let step = 1; step <= n; step++) {
    clockOrder.push(state.players[(nominee.seatIndex + step) % n].id);
  }

  state.nomination = {
    nominatorId: nominator.id,
    nomineeId: nominee.id,
    votesRequired,
    votes: {},
    clockOrder,
  };
  state.phase = 'day_voting';
  pushLog(
    state,
    `${nominator.name} nominated ${nominee.name} for execution (${votesRequired} votes needed).`,
    true
  );
  return state;
}

/** Casts or updates a player's vote ('yes' = raise hand, 'no' = lower hand) during a nomination. */
export function castVote(
  prev: BotcGameState,
  voterId: string,
  choice: 'yes' | 'no'
): BotcGameState {
  if (prev.v2) return scriptVote(prev, voterId, choice);
  if (prev.phase !== 'day_voting' || !prev.nomination) return prev;
  const state = cloneState(prev);
  const voter = getPlayerById(state, voterId);
  if (!voter || !state.nomination) return prev;

  if (choice === 'yes') {
    const check = canPlayerVote(state, voter);
    if (!check.allowed) return prev;
  }

  state.nomination.votes[voter.id] = choice;

  // If a Butler's Master lowered their hand, automatically lower the Butler's hand too
  if (choice === 'no') {
    for (const p of state.players) {
      if (p.alive && p.roleId === 'butler' && !isImpaired(p) && p.butlerMasterId === voter.id) {
        if (state.nomination.votes[p.id] === 'yes') {
          state.nomination.votes[p.id] = 'no';
        }
      }
    }
  }

  return state;
}

/** Tallies the current nomination vote, spending dead Ghost Votes and updating On The Block. */
export function tallyNominationVote(prev: BotcGameState): BotcGameState {
  if (prev.v2) return scriptTally(prev);
  if (prev.phase !== 'day_voting' || !prev.nomination) return prev;
  const state = cloneState(prev);
  const nom = state.nomination!;
  const nominee = getPlayerById(state, nom.nomineeId);

  let yesCount = 0;
  const votersYes: string[] = [];
  for (const p of state.players) {
    if (nom.votes[p.id] === 'yes') {
      if (p.alive) {
        yesCount += 1;
        votersYes.push(p.name);
      } else if (p.hasGhostVote) {
        yesCount += 1;
        p.hasGhostVote = false;
        votersYes.push(`${p.name} (Ghost)`);
      }
    }
  }

  const aliveCount = getAlivePlayers(state).length;
  const majorityThreshold = Math.ceil(aliveCount / 2);

  const high = Math.max(state.onTheBlock?.votes ?? 0, state.highVotesToday ?? 0);
  state.highVotesToday = Math.max(high, yesCount);
  if (yesCount >= majorityThreshold) {
    if (yesCount > high) {
      state.onTheBlock = { playerId: nom.nomineeId, votes: yesCount };
      pushLog(
        state,
        `Vote tallied: ${nominee?.name} received ${yesCount} votes (${votersYes.join(', ') || 'none'}) and is NOW ON THE BLOCK!`,
        true
      );
    } else if (yesCount === high && state.onTheBlock) {
      const prevOnBlock = getPlayerById(state, state.onTheBlock.playerId);
      state.onTheBlock = null;
      pushLog(
        state,
        `Vote tallied: ${nominee?.name} tied ${prevOnBlock?.name} with ${yesCount} votes — THE BLOCK IS CLEARED!`,
        true
      );
    } else {
      pushLog(
        state,
        `Vote tallied: ${nominee?.name} received ${yesCount} votes (not enough to beat ${high}).`,
        true
      );
    }
  } else {
    pushLog(
      state,
      `Vote tallied: ${nominee?.name} received ${yesCount}/${majorityThreshold} votes (safe).`,
      true
    );
  }

  state.nomination = null;
  state.phase = 'day_discussion';
  return state;
}

/** Ends the Day at Dusk: executes whoever is On the Block (if any), checks win conditions, and begins the next Night. */
export function endDayToNight(prev: BotcGameState): BotcGameState {
  if (prev.v2) return scriptEndDay(prev);
  if (prev.phase !== 'day_discussion') return prev;
  const state = cloneState(prev);

  if (state.onTheBlock && !state.executionOccurredToday) {
    const victim = getPlayerById(state, state.onTheBlock.playerId);
    if (victim && victim.alive) {
      const aliveBefore = getAlivePlayers(state).length;
      victim.alive = false;
      state.executedTodayId = victim.id;
      state.executedTodayRoleId = victim.roleId;
      state.executionOccurredToday = true;
      pushLog(
        state,
        `EXECUTION AT DUSK: ${victim.name} was executed with ${state.onTheBlock.votes} votes!`,
        true
      );

      // 1. Saint Execution Loss
      if (victim.roleId === 'saint' && !isImpaired(victim)) {
        setCutscene(state, {
          kind: 'execution',
          kicker: `DUSK OF DAY ${state.day}`,
          title: `${victim.name} Was Executed — THE SAINT!`,
          subtitle: 'Executing the innocent Saint seals the town’s doom!',
          subjectPlayerId: victim.id,
          tone: 'evil',
        });
        return finishGame(
          state,
          'evil',
          `The town executed the Saint (${victim.name}) — Evil wins immediately!`
        );
      }

      // 2. Imp Execution (check Scarlet Woman)
      if (victim.roleId === 'imp') {
        const scarlet = state.players.find(
          (p) => p.alive && p.roleId === 'scarlet_woman' && !isImpaired(p)
        );
        if (scarlet && aliveBefore >= 5) {
          scarlet.roleId = 'imp';
          scarlet.perceivedRoleId = 'imp';
          scarlet.nightInbox.push({
            id: allocId(state, 'msg'),
            night: state.day + 1,
            title: 'Scarlet Woman Ascends!',
            body: `${victim.name} (the Imp) was executed while ${aliveBefore} lived. You are now the Imp!`,
            revealCharacterIds: ['imp'],
            isEvilTeamInfo: true,
          });
          pushLog(state, `Scarlet Woman (${scarlet.name}) secretly became the new Imp!`, false);
        } else {
          setCutscene(state, {
            kind: 'execution',
            kicker: `DUSK OF DAY ${state.day}`,
            title: `${victim.name} Was Executed — THE DEMON FALLS!`,
            subtitle: 'Ravenswood Bluff is saved from the shadow of the Clocktower!',
            subjectPlayerId: victim.id,
            tone: 'good',
          });
          return finishGame(
            state,
            'good',
            `The Demon (${victim.name}) was executed on Day ${state.day} — Good wins!`
          );
        }
      }

      setCutscene(state, {
        kind: 'execution',
        kicker: `DUSK OF DAY ${state.day}`,
        title: `${victim.name} Was Executed`,
        subtitle: 'The bell tolls as dusk settles over Ravenswood Bluff.',
        subjectPlayerId: victim.id,
        tone: 'neutral',
      });
    }
  } else if (!state.executionOccurredToday) {
    pushLog(state, `Dusk falls on Day ${state.day} with no execution.`, true);
    // Mayor 3-Alive Victory!
    const aliveNow = getAlivePlayers(state);
    if (
      aliveNow.length === 3 &&
      aliveNow.some((p) => p.roleId === 'mayor' && !isImpaired(p))
    ) {
      const mayor = aliveNow.find((p) => p.roleId === 'mayor')!;
      return finishGame(
        state,
        'good',
        `Final 3 ended with no execution while the Mayor (${mayor.name}) lived — Good wins!`
      );
    }
  }

  // Evil 2-Alive Victory
  const aliveEnd = getAlivePlayers(state);
  if (aliveEnd.length <= 2 && aliveEnd.some((p) => p.roleId === 'imp')) {
    return finishGame(
      state,
      'evil',
      `Only ${aliveEnd.length} villagers remain alive with the Demon untouched — Evil wins!`
    );
  }

  // Advance to Next Night
  state.day += 1;
  state.phase = 'night_actions';
  state.onTheBlock = null;
  state.highVotesToday = 0;
  state.nomination = null;
  state.tonightDeaths = [];
  state.aiNominationsToday = 0;
  for (const p of state.players) {
    p.nightChoiceTargets = [];
    p.nightReady = false;
  }
  state.dawnAnnouncement = `Night ${state.day} falls over Ravenswood Bluff. Check your phones in secret!`;
  pushLog(state, `Night ${state.day} begins. Close your eyes and check your phones.`, true);
  return state;
}

function finishGame(
  state: BotcGameState,
  winner: Alignment,
  reason: string
): BotcGameState {
  state.phase = 'game_over';
  state.winner = winner;
  state.winReason = reason;
  state.nomination = null;
  state.dawnAnnouncement =
    winner === 'good' ? `GOOD WINS! ${reason}` : `EVIL WINS! ${reason}`;
  pushLog(state, `GAME OVER — ${winner.toUpperCase()} WINS: ${reason}`, true);
  setCutscene(state, {
    kind: 'victory',
    kicker: 'FINAL GRIMOIRE REVEAL',
    title: winner === 'good' ? 'Good Triumphs Over the Clocktower!' : 'Evil Claims Ravenswood Bluff!',
    subtitle: reason,
    tone: winner,
  });
  return state;
}

// ── HUMAN STORYTELLER GRIMOIRE TOOLS ──

export function storytellerToggleStatus(
  prev: BotcGameState,
  targetId: string,
  field: 'alive' | 'isPoisoned' | 'isProtectedByMonk' | 'hasGhostVote'
): BotcGameState {
  const state = cloneState(prev);
  const target = getPlayerById(state, targetId);
  if (!target) return prev;
  target[field] = !target[field];
  pushLog(
    state,
    `Storyteller toggled ${field} on ${target.name} → ${String(target[field])}.`,
    false
  );
  return state;
}

export function storytellerSendWhisper(
  prev: BotcGameState,
  targetId: string,
  title: string,
  body: string
): BotcGameState {
  if (!body.trim()) return prev;
  const state = cloneState(prev);
  const target = getPlayerById(state, targetId);
  if (!target) return prev;
  target.nightInbox.push({
    id: allocId(state, 'st'),
    night: state.day,
    title: title.trim() || `Storyteller Whisper (Night ${state.day})`,
    body: body.trim().slice(0, 260),
  });
  pushLog(state, `Storyteller whispered to ${target.name}.`, false);
  return state;
}
