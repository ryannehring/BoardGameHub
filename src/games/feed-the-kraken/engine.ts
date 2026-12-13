import { createSeededRng, generateCryptoSeed } from '../../hub/random';
import { FTK_ASSETS } from './assets';
import {
  buildCultRitualDeck,
  buildNavigationDeck,
  buildRolePool,
  CHARACTER_CATALOG,
  CREW_AVATARS,
  FACTION_META,
  getMapNode,
  getMutinyThreshold,
  MAP_ACTION_INFO,
  MAX_PLAYERS,
  MIN_PLAYERS,
  NAV_EFFECT_INFO,
  ROLE_META,
  STARTING_GUNS,
} from './data';
import type {
  CreateGameOptions,
  CutsceneEvent,
  Faction,
  FeedTheKrakenState,
  LogEntry,
  NavColor,
  NavEffect,
  NavigationCard,
  PlayerState,
  PrivateIntelEntry,
  RoleId,
} from './types';

function nextRng(state: { seed: number; rngCounter: number }): () => number {
  const rng = createSeededRng((state.seed ^ Math.imul(state.rngCounter + 1, 0x9e3779b1)) >>> 0);
  state.rngCounter += 1;
  return () => rng.next();
}

function shuffleWith<T>(items: readonly T[], rngNext: () => number): T[] {
  const arr = items.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rngNext() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function cloneState(state: FeedTheKrakenState): FeedTheKrakenState {
  return structuredClone(state);
}

function pushLog(state: FeedTheKrakenState, tone: LogEntry['tone'], text: string): void {
  state.log.unshift({
    id: state.nextId++,
    round: state.round,
    tone,
    text,
  });
  if (state.log.length > 160) state.log.length = 160;
}

function pushIntel(
  state: FeedTheKrakenState,
  playerId: string,
  entry: Omit<PrivateIntelEntry, 'id' | 'round'>
): void {
  if (!state.privateIntel[playerId]) state.privateIntel[playerId] = [];
  state.privateIntel[playerId].unshift({
    ...entry,
    id: `intel_${state.nextId++}`,
    round: state.round,
  });
}

function setCutscene(state: FeedTheKrakenState, ev: Omit<CutsceneEvent, 'id'>): void {
  state.lastCutscene = { ...ev, id: state.nextId++ };
}

export function getPlayer(state: FeedTheKrakenState, playerId: string | null | undefined): PlayerState | undefined {
  if (!playerId) return undefined;
  return state.players.find((p) => p.id === playerId);
}

export function getAlivePlayers(state: FeedTheKrakenState): PlayerState[] {
  return state.players.filter((p) => !p.overboard);
}

export function getCultLeader(state: FeedTheKrakenState): PlayerState | undefined {
  return state.players.find((p) => p.initialRole === 'cult_leader');
}

export function getEligibleOfficers(state: FeedTheKrakenState, allowOffDuty = false): PlayerState[] {
  return state.players.filter(
    (p) => !p.overboard && p.id !== state.captainId && (allowOffDuty || !p.offDuty)
  );
}

export function getEligibleMutinyVoters(state: FeedTheKrakenState): PlayerState[] {
  return state.players.filter((p) => !p.overboard && p.id !== state.captainId);
}

export function getEligibleConversionTargets(state: FeedTheKrakenState): PlayerState[] {
  return state.players.filter(
    (p) => !p.overboard && p.faction !== 'cult' && !p.immuneToConversion
  );
}

export function getLegalFloggingChoices(player: PlayerState): Faction[] {
  const all: Faction[] = ['sailor', 'pirate', 'cult'];
  return all.filter((f) => f !== player.faction);
}

/**
 * Finds the next Captain clockwise from `fromCaptainId` with the fewest captainResumes,
 * ignoring overboard and silenced players (and excluding `fromCaptainId` if anyone else qualifies).
 */
export function selectNextDrunkCaptain(state: FeedTheKrakenState, fromCaptainId: string): PlayerState | null {
  const n = state.players.length;
  const fromIdx = Math.max(
    0,
    state.players.findIndex((p) => p.id === fromCaptainId)
  );
  const clockwiseOthers: PlayerState[] = [];
  for (let offset = 1; offset < n; offset++) {
    const p = state.players[(fromIdx + offset) % n];
    if (!p.overboard && !p.silenced) clockwiseOthers.push(p);
  }
  if (clockwiseOthers.length === 0) {
    // Fallback: any alive non-Captain, or current Captain if everyone else is silenced/overboard
    for (let offset = 1; offset < n; offset++) {
      const p = state.players[(fromIdx + offset) % n];
      if (!p.overboard) clockwiseOthers.push(p);
    }
  }
  if (clockwiseOthers.length === 0) {
    return getPlayer(state, fromCaptainId) ?? null;
  }
  let minResumes = Infinity;
  for (const p of clockwiseOthers) {
    if (p.captainResumes < minResumes) minResumes = p.captainResumes;
  }
  return clockwiseOthers.find((p) => p.captainResumes === minResumes) ?? clockwiseOthers[0];
}

/** Ensure at least `needed` cards in navDeck by shuffling navDiscard back when < 4 remain. */
function ensureNavDeck(state: FeedTheKrakenState, minThreshold = 4): void {
  if (state.navDeck.length < minThreshold && state.navDiscard.length > 0) {
    const rngNext = nextRng(state);
    const combined = [...state.navDeck, ...state.navDiscard];
    state.navDeck = shuffleWith(combined, rngNext);
    state.navDiscard = [];
    pushLog(state, 'info', `Navigation deck reshuffled with the Deep Sea (${state.navDeck.length} cards).`);
  }
}

function drawNavCards(state: FeedTheKrakenState, count: number): NavigationCard[] {
  ensureNavDeck(state, Math.max(4, count));
  const drawn: NavigationCard[] = [];
  for (let i = 0; i < count; i++) {
    if (state.navDeck.length === 0 && state.navDiscard.length > 0) {
      ensureNavDeck(state, 1);
    }
    const card = state.navDeck.shift();
    if (card) drawn.push(card);
  }
  return drawn;
}

function navCardArt(color: NavColor): string {
  if (color === 'blue') return FTK_ASSETS.cards.navBlue;
  if (color === 'red') return FTK_ASSETS.cards.navRed;
  return FTK_ASSETS.cards.navYellow;
}

function factionCardArt(faction: Faction, isLeader = false): string {
  if (faction === 'sailor') return FTK_ASSETS.cards.sailor;
  if (faction === 'pirate') return FTK_ASSETS.cards.pirate;
  return isLeader ? FTK_ASSETS.cards.cultLeader : FTK_ASSETS.cards.cultist;
}

export function createFeedTheKrakenGame(options: CreateGameOptions): FeedTheKrakenState {
  const count = options.players.length;
  if (count < MIN_PLAYERS || count > MAX_PLAYERS) {
    throw new Error(`Feed the Kraken requires between ${MIN_PLAYERS} and ${MAX_PLAYERS} players (got ${count}).`);
  }
  const seed = options.seed ?? generateCryptoSeed();
  const journey = options.journey ?? (count <= 6 ? 'quick' : 'long');
  const useCharacters = Boolean(options.useCharacters);

  const rngBox = { seed, rngCounter: 0 };
  const rolePool = shuffleWith(buildRolePool(count, nextRng(rngBox)), nextRng(rngBox));
  const charPool = useCharacters
    ? shuffleWith(CHARACTER_CATALOG.map((c) => c.id), nextRng(rngBox))
    : [];

  const players: PlayerState[] = options.players.map((p, idx) => {
    const role: RoleId = rolePool[idx];
    const faction: Faction = ROLE_META[role].faction;
    return {
      id: p.id || `p_${idx + 1}`,
      name: p.name.trim() || `Sailor ${idx + 1}`,
      seatIndex: idx,
      avatarId: p.avatarId || CREW_AVATARS[idx % CREW_AVATARS.length].id,
      isAi: Boolean(p.isAi),
      initialRole: role,
      role,
      faction,
      guns: STARTING_GUNS,
      offDuty: false,
      silenced: false,
      overboard: false,
      immuneToConversion: false,
      floggedNotFaction: null,
      captainResumes: 0,
      characterId: useCharacters && charPool[idx] ? charPool[idx] : null,
      characterUsed: false,
      briefingConfirmed: Boolean(p.isAi),
    };
  });

  // Random starting Captain
  const startCapIdx = Math.floor(nextRng(rngBox)() * players.length);
  const captain = players[startCapIdx];

  const navDeck = shuffleWith(buildNavigationDeck(journey), nextRng(rngBox));
  const ritualDeck = shuffleWith(buildCultRitualDeck(), nextRng(rngBox));
  const startNodeId = journey === 'quick' ? 'q_start' : 'l_start';

  const state: FeedTheKrakenState = {
    seed,
    rngCounter: rngBox.rngCounter,
    journey,
    useCharacters,
    round: 1,
    phase: 'role_briefing',
    players,
    shipNodeId: startNodeId,
    shipHistory: [startNodeId],
    consumedActionNodes: [],
    captainId: captain.id,
    lieutenantId: null,
    navigatorId: null,
    navDeck,
    navDiscard: [],
    playedNavHistory: [],
    ritualDeck,
    activeRitual: null,
    mutinyBids: {},
    lastMutinyReveal: [],
    mutinyTiedIds: [],
    pendingNav: null,
    pendingActorId: null,
    telescopeCard: null,
    pendingNavEffectAfterMap: null,
    privateIntel: {},
    log: [],
    nextId: 1,
    lastCutscene: null,
    winnerFaction: null,
    winReason: null,
  };

  // Populate secret opening briefings (Pirates know each other; 11p Cultist knows Cult Leader)
  const pirates = players.filter((p) => p.role === 'pirate');
  const cultLeader = players.find((p) => p.role === 'cult_leader');
  const startingCultists = players.filter((p) => p.role === 'cultist');

  for (const p of players) {
    const meta = ROLE_META[p.role];
    let detail = meta.description;
    if (p.role === 'pirate') {
      const mates = pirates.filter((m) => m.id !== p.id).map((m) => m.name);
      detail =
        mates.length > 0
          ? `Your fellow Pirate${mates.length > 1 ? 's' : ''}: ${mates.join(', ')}. Steer West to Crimson Cove!`
          : 'You are the lone Pirate aboard (5-player random deal)! Sow chaos and steer West to Crimson Cove!';
    } else if (p.role === 'cult_leader' && startingCultists.length > 0) {
      detail = `Your starting Cultist is ${startingCultists.map((c) => c.name).join(', ')}.`;
    } else if (p.role === 'cultist' && cultLeader) {
      detail = `Your Cult Leader is ${cultLeader.name}. Help them reach the Kraken or be sacrificed!`;
    }
    pushIntel(state, p.id, {
      kind: 'role_briefing',
      title: `Secret Allegiance: ${meta.name}`,
      detail,
      revealedFaction: p.faction,
      revealedRole: p.role,
    });
  }

  pushLog(
    state,
    'info',
    `The Instabil sets sail on the ${journey === 'quick' ? 'Quick' : 'Long'} Journey with ${count} crew. ${captain.name} takes the Captain’s Logbook!`
  );

  // If all players are AI (e.g. headless self-play), jump straight to appoint_team
  if (state.players.every((p) => p.briefingConfirmed)) {
    state.phase = 'appoint_team';
  }

  return state;
}

/** Human confirms they checked their secret role card; transitions when all are ready. */
export function confirmRoleBriefing(state: FeedTheKrakenState, playerId: string): FeedTheKrakenState {
  if (state.phase !== 'role_briefing') return state;
  const next = cloneState(state);
  const p = getPlayer(next, playerId);
  if (!p) return state;
  p.briefingConfirmed = true;
  if (next.players.every((pl) => pl.briefingConfirmed)) {
    next.phase = 'appoint_team';
    pushLog(next, 'info', 'All crew have checked their Sea Bags. Round 1 begins!');
  }
  return next;
}

/** Host shortcut to begin voyage immediately from role_briefing. */
export function beginVoyageNow(state: FeedTheKrakenState): FeedTheKrakenState {
  if (state.phase !== 'role_briefing') return state;
  const next = cloneState(state);
  for (const p of next.players) p.briefingConfirmed = true;
  next.phase = 'appoint_team';
  pushLog(next, 'info', 'The anchor is raised! Round 1 begins.');
  return next;
}

function enterAppointTeam(state: FeedTheKrakenState): void {
  state.lieutenantId = null;
  state.navigatorId = null;
  state.mutinyBids = {};
  state.mutinyTiedIds = [];
  state.pendingNav = null;
  state.pendingActorId = null;
  state.telescopeCard = null;
  state.activeRitual = null;
  state.pendingNavEffectAfterMap = null;

  // Ensure current Captain is alive (safety net)
  const cap = getPlayer(state, state.captainId);
  if (!cap || cap.overboard) {
    const replacement = selectNextDrunkCaptain(state, state.captainId);
    if (replacement) {
      state.captainId = replacement.id;
      replacement.offDuty = false;
    }
  } else {
    cap.offDuty = false;
  }

  // Official rule: if fewer than 2 non-off-duty alive crewmates exist besides Captain, clear all Off-Duty signs
  const available = getEligibleOfficers(state, false);
  const totalOtherAlive = getEligibleOfficers(state, true);
  if (available.length < Math.min(2, totalOtherAlive.length)) {
    for (const p of state.players) {
      p.offDuty = false;
    }
    pushLog(state, 'info', 'All Off-Duty signs are cleared — the entire crew returns to active duty.');
  }

  state.phase = 'appoint_team';
}

function startNavigationDraft(state: FeedTheKrakenState, isEmergency: boolean): void {
  ensureNavDeck(state, 4);
  const capDraw = drawNavCards(state, 2);
  const ltDraw = state.lieutenantId ? drawNavCards(state, 2) : [];

  state.pendingNav = {
    captainDraw: capDraw,
    captainChosen: null,
    lieutenantDraw: ltDraw,
    lieutenantChosen: null,
    navigatorOptions: [],
    playedCard: null,
    isEmergency,
  };
  state.phase = 'nav_captain';
  const cap = getPlayer(state, state.captainId);
  pushLog(
    state,
    'action',
    isEmergency
      ? `Emergency Navigation! ${cap?.name ?? 'Captain'} draws 2 navigation cards.`
      : `Navigation begins! ${cap?.name ?? 'Captain'} draws 2 secret navigation cards.`
  );
}

/** Captain appoints Lieutenant and Navigator for the round. */
export function appointNavigationTeam(
  state: FeedTheKrakenState,
  lieutenantId: string | null,
  navigatorId: string
): FeedTheKrakenState {
  if (state.phase !== 'appoint_team') return state;
  const eligible = getEligibleOfficers(state, false);
  const alive = getAlivePlayers(state);

  // Extreme late-game edge case: only 1 or 2 alive players remain
  if (alive.length <= 2) {
    const next = cloneState(state);
    const other = eligible[0] ?? alive.find((p) => p.id !== next.captainId) ?? null;
    next.lieutenantId = null;
    next.navigatorId = other ? other.id : next.captainId;
    startNavigationDraft(next, false);
    return next;
  }

  if (!lieutenantId || lieutenantId === navigatorId) return state;
  const lt = eligible.find((p) => p.id === lieutenantId);
  const nav = eligible.find((p) => p.id === navigatorId);
  if (!lt || !nav) return state;

  const next = cloneState(state);
  next.lieutenantId = lt.id;
  next.navigatorId = nav.id;
  next.mutinyBids = {};
  next.mutinyTiedIds = [];
  next.phase = 'mutiny';

  const cap = getPlayer(next, next.captainId);
  pushLog(
    next,
    'info',
    `Captain ${cap?.name} appoints ${lt.name} as Lieutenant and ${nav.name} as Navigator. Will the crew mutiny?`
  );
  return next;
}

/** Any alive non-Captain player secretly commits 0..guns during the Mutiny phase. */
export function submitMutinyBid(
  state: FeedTheKrakenState,
  playerId: string,
  guns: number
): FeedTheKrakenState {
  if (state.phase !== 'mutiny') return state;
  const voter = getPlayer(state, playerId);
  if (!voter || voter.overboard || voter.id === state.captainId) return state;
  if (playerId in state.mutinyBids) return state;

  const clamped = Math.max(0, Math.min(voter.guns, Math.floor(guns)));
  const next = cloneState(state);
  next.mutinyBids[playerId] = clamped;

  const eligibleVoters = getEligibleMutinyVoters(next);
  const allSubmitted = eligibleVoters.every((p) => p.id in next.mutinyBids);
  if (!allSubmitted) return next;

  return resolveMutinyReveal(next);
}

function resolveMutinyReveal(state: FeedTheKrakenState): FeedTheKrakenState {
  const voters = getEligibleMutinyVoters(state);
  const threshold = getMutinyThreshold(state.players.length);
  const oldCaptain = getPlayer(state, state.captainId);

  const reveal = voters.map((p) => ({
    playerId: p.id,
    name: p.name,
    guns: state.mutinyBids[p.id] ?? 0,
    silenced: p.silenced,
  }));
  state.lastMutinyReveal = reveal;
  const totalGuns = reveal.reduce((sum, r) => sum + r.guns, 0);

  if (totalGuns < threshold) {
    // Failed Mutiny -> guns are KEPT!
    pushLog(
      state,
      'mutiny',
      `Mutiny FAILED (${totalGuns}/${threshold} guns). All guns are kept! Captain ${oldCaptain?.name} holds the bridge.`
    );
    setCutscene(state, {
      kind: 'mutiny_failed',
      kicker: `MUTINY VOTE • ROUND ${state.round}`,
      title: 'Mutiny Quelled!',
      subtitle: `${totalGuns} of ${threshold} guns revealed — Captain ${oldCaptain?.name} keeps command (all guns kept).`,
      accentColor: '#38bdf8',
      actorName: oldCaptain?.name,
      actorArt: FTK_ASSETS.pieces.captain,
      targetName: `${totalGuns} / ${threshold} Guns`,
      targetArt: FTK_ASSETS.pieces.gun,
      mutinyTotal: totalGuns,
      mutinyThreshold: threshold,
      mutinyBids: reveal,
      detailLines: reveal.map((r) => `${r.name}: ${r.guns} gun${r.guns === 1 ? '' : 's'}${r.silenced ? ' (Silenced)' : ''}`),
    });
    startNavigationDraft(state, false);
    return state;
  }

  // Successful Mutiny -> ALL revealed guns are DISCARDED!
  for (const r of reveal) {
    const pl = getPlayer(state, r.playerId);
    if (pl && r.guns > 0) {
      pl.guns = Math.max(0, pl.guns - r.guns);
    }
  }

  // Determine highest gun bidder among non-silenced voters (silenced count as 0 for captaincy!)
  let maxGuns = 0;
  for (const r of reveal) {
    if (!r.silenced && r.guns > maxGuns) maxGuns = r.guns;
  }
  const contenders =
    maxGuns > 0
      ? reveal.filter((r) => !r.silenced && r.guns === maxGuns).map((r) => r.playerId)
      : [];

  if (contenders.length === 1) {
    const newCap = getPlayer(state, contenders[0])!;
    state.captainId = newCap.id;
    newCap.offDuty = false;
    pushLog(
      state,
      'mutiny',
      `MUTINY SUCCEEDS (${totalGuns}/${threshold} guns spent)! ${newCap.name} seizes the Captain’s Logbook with ${maxGuns} gun${maxGuns === 1 ? '' : 's'}!`
    );
    setCutscene(state, {
      kind: 'mutiny_success',
      kicker: `MUTINY SUCCEEDS • ROUND ${state.round}`,
      title: `${newCap.name} Seizes Command!`,
      subtitle: `${totalGuns}/${threshold} guns spent — ${oldCaptain?.name} is overthrown!`,
      accentColor: '#f87171',
      actorName: newCap.name,
      actorArt: FTK_ASSETS.pieces.captain,
      targetName: oldCaptain?.name ?? 'Former Captain',
      targetArt: FTK_ASSETS.pieces.gun,
      mutinyTotal: totalGuns,
      mutinyThreshold: threshold,
      mutinyBids: reveal,
      detailLines: [
        `All ${totalGuns} committed guns were discarded.`,
        `${newCap.name} is the new Captain and appoints a fresh bridge crew.`,
      ],
    });
    enterAppointTeam(state);
    return state;
  }

  if (contenders.length > 1) {
    // Tie-break: outgoing Captain eliminates tied contenders until 1 remains
    state.mutinyTiedIds = contenders;
    state.phase = 'mutiny_tiebreak';
    const names = contenders.map((id) => getPlayer(state, id)?.name ?? id).join(', ');
    pushLog(
      state,
      'mutiny',
      `MUTINY SUCCEEDS (${totalGuns}/${threshold} guns spent), tied at ${maxGuns} guns (${names})! Outgoing Captain ${oldCaptain?.name} breaks the tie.`
    );
    setCutscene(state, {
      kind: 'mutiny_success',
      kicker: `MUTINY TIE-BREAK • ROUND ${state.round}`,
      title: 'Deadlock on the Deck!',
      subtitle: `${totalGuns}/${threshold} guns spent! ${names} tied at ${maxGuns} guns — ${oldCaptain?.name} must eliminate a contender.`,
      accentColor: '#fb923c',
      actorName: oldCaptain?.name,
      actorArt: FTK_ASSETS.pieces.captain,
      targetName: `${contenders.length}-Way Tie`,
      targetArt: FTK_ASSETS.pieces.gun,
      mutinyTotal: totalGuns,
      mutinyThreshold: threshold,
      mutinyBids: reveal,
      detailLines: [
        `All ${totalGuns} committed guns were discarded.`,
        `${oldCaptain?.name} chooses which tied mutineer lowers their pistol.`,
      ],
    });
    return state;
  }

  // Edge case: only silenced players spent guns -> pass captaincy clockwise
  const fallback = selectNextDrunkCaptain(state, state.captainId);
  if (fallback) {
    state.captainId = fallback.id;
    fallback.offDuty = false;
    pushLog(
      state,
      'mutiny',
      `MUTINY SUCCEEDS (${totalGuns}/${threshold} guns, silenced voters ineligible for office)! ${fallback.name} takes command.`
    );
  }
  enterAppointTeam(state);
  return state;
}

/** Outgoing Captain eliminates one tied contender during mutiny_tiebreak. */
export function eliminateMutinyTieContender(
  state: FeedTheKrakenState,
  eliminatePlayerId: string
): FeedTheKrakenState {
  if (state.phase !== 'mutiny_tiebreak') return state;
  if (!state.mutinyTiedIds.includes(eliminatePlayerId)) return state;

  const next = cloneState(state);
  const dropped = getPlayer(next, eliminatePlayerId);
  next.mutinyTiedIds = next.mutinyTiedIds.filter((id) => id !== eliminatePlayerId);
  pushLog(next, 'mutiny', `${dropped?.name} lowers their pistol and forfeits the Captaincy.`);

  if (next.mutinyTiedIds.length === 1) {
    const winner = getPlayer(next, next.mutinyTiedIds[0])!;
    next.captainId = winner.id;
    winner.offDuty = false;
    pushLog(next, 'mutiny', `${winner.name} wins the tie-break and becomes the new Captain!`);
    enterAppointTeam(next);
  }
  return next;
}

/** Captain picks 1 of their 2 drawn navigation cards to pass into the Logbook. */
export function captainPickNavCard(
  state: FeedTheKrakenState,
  chosenCardId: string
): FeedTheKrakenState {
  if (state.phase !== 'nav_captain' || !state.pendingNav) return state;
  const chosen = state.pendingNav.captainDraw.find((c) => c.id === chosenCardId);
  if (!chosen) return state;

  const next = cloneState(state);
  const pNav = next.pendingNav!;
  const discarded = pNav.captainDraw.filter((c) => c.id !== chosenCardId);
  next.navDiscard.push(...discarded);
  pNav.captainChosen = chosen;

  if (next.lieutenantId && pNav.lieutenantDraw.length > 0) {
    next.phase = 'nav_lieutenant';
    const lt = getPlayer(next, next.lieutenantId);
    pushLog(next, 'action', `Captain sealed 1 card in the Logbook. Lieutenant ${lt?.name} now chooses.`);
  } else {
    // 2-player survivor fallback
    pNav.navigatorOptions = [chosen];
    next.phase = 'nav_navigator';
  }
  return next;
}

/** Lieutenant picks 1 of their 2 drawn navigation cards to pass into the Logbook. */
export function lieutenantPickNavCard(
  state: FeedTheKrakenState,
  chosenCardId: string
): FeedTheKrakenState {
  if (state.phase !== 'nav_lieutenant' || !state.pendingNav) return state;
  const chosen = state.pendingNav.lieutenantDraw.find((c) => c.id === chosenCardId);
  if (!chosen) return state;

  const next = cloneState(state);
  const pNav = next.pendingNav!;
  const discarded = pNav.lieutenantDraw.filter((c) => c.id !== chosenCardId);
  next.navDiscard.push(...discarded);
  pNav.lieutenantChosen = chosen;

  const pair = [pNav.captainChosen, chosen].filter((c): c is NavigationCard => Boolean(c));
  pNav.navigatorOptions = shuffleWith(pair, nextRng(next));
  next.phase = 'nav_navigator';

  const nav = getPlayer(next, next.navigatorId);
  pushLog(
    next,
    'action',
    `Lieutenant sealed 1 card in the Logbook. Navigator ${nav?.name} receives 2 secret courses.`
  );
  return next;
}

/** Navigator chooses 1 of the 2 Logbook cards to steer The Instabil! */
export function navigatorPlayNavCard(
  state: FeedTheKrakenState,
  chosenCardId: string
): FeedTheKrakenState {
  if (state.phase !== 'nav_navigator' || !state.pendingNav) return state;
  const chosen = state.pendingNav.navigatorOptions.find((c) => c.id === chosenCardId);
  if (!chosen) return state;

  const next = cloneState(state);
  const pNav = next.pendingNav!;
  const discarded = pNav.navigatorOptions.filter((c) => c.id !== chosenCardId);
  next.navDiscard.push(...discarded);
  pNav.playedCard = chosen;

  const cap = getPlayer(next, next.captainId);
  const nav = getPlayer(next, next.navigatorId);
  if (cap) cap.captainResumes += 1;

  next.playedNavHistory.push({
    round: next.round,
    card: chosen,
    captainId: next.captainId,
    navigatorId: next.navigatorId ?? next.captainId,
  });

  // Move The Instabil
  const fromNode = getMapNode(next.journey, next.shipNodeId);
  const destId = fromNode.edges[chosen.color] ?? next.shipNodeId;
  const destNode = getMapNode(next.journey, destId);
  next.shipNodeId = destNode.id;
  next.shipHistory.push(destNode.id);

  const colorLabel = chosen.color === 'blue' ? 'BLUE (East)' : chosen.color === 'red' ? 'RED (West)' : 'YELLOW (North)';
  const tone: LogEntry['tone'] =
    chosen.color === 'blue' ? 'sailor' : chosen.color === 'red' ? 'pirate' : 'cult';
  const effInfo = NAV_EFFECT_INFO[chosen.effect];

  pushLog(
    next,
    tone,
    `Navigator ${nav?.name} steers ${colorLabel} [${effInfo.short}]! The Instabil sails to ${destNode.name}.`
  );

  // Check Harbor Victory immediately!
  if (destNode.harborWinner) {
    return finishWithVictory(
      next,
      destNode.harborWinner,
      `The Instabil sailed into ${destNode.name}! ${FACTION_META[destNode.harborWinner].plural} claim the voyage!`
    );
  }

  const hasMapAction = destNode.action !== 'none' && !next.consumedActionNodes.includes(destNode.id);
  const mapInfo = MAP_ACTION_INFO[destNode.action];

  setCutscene(next, {
    kind: 'navigation_played',
    kicker: `COURSE REVEALED • ROUND ${next.round}`,
    title: `${chosen.title} — ${destNode.name}`,
    subtitle: `Navigator ${nav?.name} steered ${colorLabel}.`,
    accentColor: chosen.color === 'blue' ? '#38bdf8' : chosen.color === 'red' ? '#f87171' : '#facc15',
    navColor: chosen.color,
    navEffect: chosen.effect,
    actorName: nav?.name ?? 'Navigator',
    actorArt: navCardArt(chosen.color),
    targetName: destNode.name,
    targetArt: FTK_ASSETS.pieces.ship,
    detailLines: [
      `Card Effect: ${effInfo.title} — ${effInfo.description}`,
      ...(hasMapAction ? [`Map Space: ${mapInfo.title} — ${mapInfo.description}`] : []),
    ],
  });

  // Resolve unconsumed Map Action FIRST (official rule: Move -> Map Action -> Card Effect)
  if (hasMapAction) {
    next.consumedActionNodes.push(destNode.id);
    next.pendingNavEffectAfterMap = chosen.effect;
    const otherAlive = getAlivePlayers(next).filter((p) => p.id !== next.captainId);

    if (destNode.action === 'cabin_search' && otherAlive.length > 0) {
      next.phase = 'map_cabin_search';
      return next;
    }
    if (destNode.action === 'flogging' && otherAlive.length > 0) {
      next.phase = 'map_flogging_target';
      return next;
    }
    if (destNode.action === 'off_with_tongue') {
      const unsilenced = otherAlive.filter((p) => !p.silenced);
      if (unsilenced.length > 0) {
        next.phase = 'map_tongue';
        return next;
      }
    }
    if (destNode.action === 'feed_the_kraken') {
      next.phase = 'map_feed_kraken';
      return next;
    }
  }

  return triggerNavCardEffect(next, chosen.effect);
}

/** Navigator refuses orders and Jumps Overboard -> triggers Emergency Navigation! */
export function navigatorJumpOverboard(state: FeedTheKrakenState): FeedTheKrakenState {
  if (state.phase !== 'nav_navigator' || !state.pendingNav) return state;
  const nav = getPlayer(state, state.navigatorId);
  if (!nav || nav.overboard) return state;

  const next = cloneState(state);
  const nextNav = getPlayer(next, nav.id)!;
  nextNav.overboard = true;
  // Discard both navigation options secretly
  next.navDiscard.push(...next.pendingNav!.navigatorOptions);
  next.pendingNav = null;
  next.navigatorId = null;

  pushLog(
    next,
    'action',
    `MAN OVERBOARD! ${nextNav.name} refuses the Logbook and leaps into the dark sea! (Cards discarded secretly.)`
  );
  setCutscene(next, {
    kind: 'jump_overboard',
    kicker: `MAN OVERBOARD • ROUND ${next.round}`,
    title: `${nextNav.name} Jumps Overboard!`,
    subtitle: '“I will not carry out these commands!” Both navigation cards vanish into the Deep Sea.',
    accentColor: '#fb923c',
    actorName: nextNav.name,
    actorArt: FTK_ASSETS.pieces.navigator,
    targetName: 'Emergency Navigation',
    targetArt: FTK_ASSETS.pieces.ship,
    detailLines: [
      `${nextNav.name} is eliminated from the voyage (but still wins if their faction wins!).`,
      'The Captain immediately appoints an Emergency Navigator (Off-Duty allowed, no Mutiny!).',
    ],
  });

  // Check if Captain has an eligible Emergency Navigator (Off-Duty allowed, != Captain, != Lieutenant if possible)
  const aliveOthers = getAlivePlayers(next).filter((p) => p.id !== next.captainId);
  const nonLtOthers = aliveOthers.filter((p) => p.id !== next.lieutenantId);
  if (nonLtOthers.length === 0) {
    // Only Captain + Lieutenant remain -> finish immediately with Lieutenant as Navigator
    next.navigatorId = aliveOthers[0]?.id ?? next.captainId;
    next.lieutenantId = null;
    startNavigationDraft(next, true);
    return next;
  }

  next.phase = 'emergency_navigator';
  return next;
}

/** Captain picks a new Emergency Navigator (Off-Duty allowed, no Mutiny). */
export function appointEmergencyNavigator(
  state: FeedTheKrakenState,
  navigatorId: string
): FeedTheKrakenState {
  if (state.phase !== 'emergency_navigator') return state;
  const target = getPlayer(state, navigatorId);
  if (!target || target.overboard || target.id === state.captainId || target.id === state.lieutenantId) {
    return state;
  }

  const next = cloneState(state);
  next.navigatorId = target.id;
  pushLog(next, 'action', `Emergency Navigator appointed: ${target.name}. No mutiny permitted!`);
  startNavigationDraft(next, true);
  return next;
}

/** Map Action: Captain secretly inspects target's faction (+ target becomes immune to Cult Conversion). */
export function resolveCabinSearch(
  state: FeedTheKrakenState,
  targetPlayerId: string
): FeedTheKrakenState {
  if (state.phase !== 'map_cabin_search') return state;
  const target = getPlayer(state, targetPlayerId);
  if (!target || target.overboard || target.id === state.captainId) return state;

  const next = cloneState(state);
  const nextTarget = getPlayer(next, targetPlayerId)!;
  const cap = getPlayer(next, next.captainId)!;
  nextTarget.immuneToConversion = true;

  pushIntel(next, cap.id, {
    kind: 'cabin_search',
    title: `Cabin Search: ${nextTarget.name}`,
    detail: `You secretly searched ${nextTarget.name}’s cabin — they are currently a ${FACTION_META[nextTarget.faction].name.toUpperCase()} (${ROLE_META[nextTarget.role].name}). They are now immune to Cult Conversion.`,
    targetPlayerId: nextTarget.id,
    revealedFaction: nextTarget.faction,
    revealedRole: nextTarget.role,
  });
  pushLog(
    next,
    'action',
    `Cabin Search! Captain ${cap.name} secretly searched ${nextTarget.name}’s cabin (${nextTarget.name} is now immune to Cult Conversion).`
  );

  return continueAfterMapAction(next);
}

/** Map Action Step 1: Captain chooses who gets Flogged. */
export function selectFloggingTarget(
  state: FeedTheKrakenState,
  targetPlayerId: string
): FeedTheKrakenState {
  if (state.phase !== 'map_flogging_target') return state;
  const target = getPlayer(state, targetPlayerId);
  if (!target || target.overboard || target.id === state.captainId) return state;

  const next = cloneState(state);
  const cap = getPlayer(next, next.captainId);
  next.pendingActorId = target.id;
  next.phase = 'map_flogging_reveal';
  pushLog(
    next,
    'action',
    `Flogging! Captain ${cap?.name} orders ${target.name} to the mast — ${target.name} must publicly prove one faction they do NOT belong to.`
  );
  return next;
}

/** Map Action Step 2: Flogged player publicly reveals ONE faction they do NOT belong to. */
export function resolveFloggingReveal(
  state: FeedTheKrakenState,
  notFaction: Faction
): FeedTheKrakenState {
  if (state.phase !== 'map_flogging_reveal' || !state.pendingActorId) return state;
  const target = getPlayer(state, state.pendingActorId);
  if (!target || target.faction === notFaction) return state;

  const next = cloneState(state);
  const nextTarget = getPlayer(next, target.id)!;
  nextTarget.floggedNotFaction = notFaction;
  nextTarget.immuneToConversion = true;
  next.pendingActorId = null;

  const label = `NOT a ${FACTION_META[notFaction].name}`;
  pushLog(
    next,
    'action',
    `${nextTarget.name} was flogged and publicly proved: “I am ${label}!” (Immune to Cult Conversion.)`
  );
  setCutscene(next, {
    kind: 'flogging_revealed',
    kicker: `FLOGGING VERDICT • ROUND ${next.round}`,
    title: `${nextTarget.name} is ${label}!`,
    subtitle: 'Public truth verified at the mast — and they can no longer be converted by the Cult.',
    accentColor: FACTION_META[notFaction].color,
    actorName: nextTarget.name,
    actorArt: FTK_ASSETS.pieces.flogging,
    targetName: label,
    targetArt: factionCardArt(notFaction),
    detailLines: [
      `Confirmed publicly: ${nextTarget.name} does NOT belong to the ${FACTION_META[notFaction].plural}.`,
      `${nextTarget.name} is now immune to future Cult Conversions.`,
    ],
  });

  return continueAfterMapAction(next);
}

/** Map Action: Off with the Tongue! Captain silences another player permanently. */
export function resolveOffWithTongue(
  state: FeedTheKrakenState,
  targetPlayerId: string
): FeedTheKrakenState {
  if (state.phase !== 'map_tongue') return state;
  const target = getPlayer(state, targetPlayerId);
  if (!target || target.overboard || target.silenced || target.id === state.captainId) return state;

  const next = cloneState(state);
  const nextTarget = getPlayer(next, targetPlayerId)!;
  const cap = getPlayer(next, next.captainId);
  nextTarget.silenced = true;

  pushLog(
    next,
    'action',
    `OFF WITH THE TONGUE! Captain ${cap?.name} silenced ${nextTarget.name} — they may no longer speak or become Captain!`
  );
  setCutscene(next, {
    kind: 'tongue_cut',
    kicker: `OFF WITH THE TONGUE • ROUND ${next.round}`,
    title: `${nextTarget.name} Has Been Silenced!`,
    subtitle: `Captain ${cap?.name} cut ${nextTarget.name}’s tongue — no words allowed, and they can never hold the Captain’s Logbook.`,
    accentColor: '#f87171',
    actorName: cap?.name ?? 'Captain',
    actorArt: FTK_ASSETS.pieces.captain,
    targetName: nextTarget.name,
    targetArt: FTK_ASSETS.pieces.offDuty,
    detailLines: [
      `${nextTarget.name} may still gesture, vote in mutinies (guns count toward total), and sail as Lieutenant/Navigator.`,
      'Their guns count as 0 for becoming Captain, and Drunk skips them.',
    ],
  });

  return continueAfterMapAction(next);
}

/** Map Action: Feed the Kraken! Captain throws ANY alive player (even self) to the Kraken! */
export function resolveFeedTheKraken(
  state: FeedTheKrakenState,
  targetPlayerId: string
): FeedTheKrakenState {
  if (state.phase !== 'map_feed_kraken') return state;
  const target = getPlayer(state, targetPlayerId);
  if (!target || target.overboard) return state;

  const next = cloneState(state);
  const nextTarget = getPlayer(next, targetPlayerId)!;
  const cap = getPlayer(next, next.captainId);
  nextTarget.overboard = true;

  // OFFICIAL RULE: If the Cult Leader is sacrificed on a Feed the Kraken space -> CULT WINS INSTANTLY!
  if (nextTarget.initialRole === 'cult_leader') {
    return finishWithVictory(
      next,
      'cult',
      `THE CULT LEADER WAS FED TO THE KRAKEN! ${nextTarget.name} embraced the abyss — the Cult of the Kraken WINS!`
    );
  }

  pushLog(
    next,
    'cult',
    `FEED THE KRAKEN! Captain ${cap?.name} cast ${nextTarget.name} into the waves — the Kraken devours them, yet the sea stays quiet (NOT the Cult Leader!).`
  );
  setCutscene(next, {
    kind: 'feed_kraken',
    kicker: `SACRIFICE TO THE DEEP • ROUND ${next.round}`,
    title: `${nextTarget.name} Fed to the Kraken!`,
    subtitle: 'The tentacles drag them beneath the waves — they were NOT the Cult Leader!',
    accentColor: '#facc15',
    actorName: cap?.name ?? 'Captain',
    actorArt: FTK_ASSETS.pieces.kraken,
    targetName: nextTarget.name,
    targetArt: FTK_ASSETS.cards.ritual,
    detailLines: [
      `${nextTarget.name} is eliminated from the rest of the voyage (their faction stays secret!).`,
      'They still win if their team achieves victory.',
    ],
  });

  // If the Captain sacrificed themselves, pass Captaincy clockwise
  if (nextTarget.id === next.captainId) {
    const replacement = selectNextDrunkCaptain(next, next.captainId);
    if (replacement) {
      next.captainId = replacement.id;
      replacement.offDuty = false;
      pushLog(next, 'info', `${replacement.name} inherits the Captain’s Logbook.`);
    }
  }

  return continueAfterMapAction(next);
}

function continueAfterMapAction(state: FeedTheKrakenState): FeedTheKrakenState {
  const effect = state.pendingNavEffectAfterMap;
  state.pendingNavEffectAfterMap = null;
  if (!effect) return finishRound(state);
  return triggerNavCardEffect(state, effect);
}

function triggerNavCardEffect(state: FeedTheKrakenState, effect: NavEffect): FeedTheKrakenState {
  const cap = getPlayer(state, state.captainId);
  const nav = getPlayer(state, state.navigatorId);
  const otherAlive = getAlivePlayers(state).filter((p) => p.id !== state.captainId);

  if (effect === 'drunk') {
    const nextCap = selectNextDrunkCaptain(state, state.captainId);
    if (nextCap && nextCap.id !== state.captainId) {
      const oldName = cap?.name ?? 'Captain';
      state.captainId = nextCap.id;
      nextCap.offDuty = false;
      pushLog(
        state,
        'action',
        `Drunk Captain! ${oldName} passes out — ${nextCap.name} (fewest résumés: ${nextCap.captainResumes}) claims the Captain’s Logbook!`
      );
      setCutscene(state, {
        kind: 'captain_drunk',
        kicker: `DRUNK CAPTAIN • ROUND ${state.round}`,
        title: `${nextCap.name} Takes the Helm!`,
        subtitle: `${oldName} had too much rum — Captaincy passes clockwise to ${nextCap.name}.`,
        accentColor: '#fbbf24',
        actorName: nextCap.name,
        actorArt: FTK_ASSETS.pieces.captain,
        targetName: oldName,
        targetArt: FTK_ASSETS.cards.navBlue,
        detailLines: [
          `${nextCap.name} had the fewest captaincy résumés clockwise (${nextCap.captainResumes}).`,
          `${nextCap.name} will appoint next round’s Lieutenant and Navigator.`,
        ],
      });
    }
    return finishRound(state);
  }

  if (effect === 'armed') {
    if (nav && !nav.overboard) {
      nav.guns += 1;
      pushLog(state, 'pirate', `Armed! Navigator ${nav.name} claims +1 Gun (now ${nav.guns}).`);
    }
    return finishRound(state);
  }

  if (effect === 'disarmed') {
    if (nav && !nav.overboard && nav.guns > 0) {
      nav.guns -= 1;
      pushLog(state, 'sailor', `Disarmed! Navigator ${nav.name} loses 1 Gun (now ${nav.guns}).`);
    } else if (nav) {
      pushLog(state, 'sailor', `Disarmed! Navigator ${nav.name} had no guns to lose.`);
    }
    return finishRound(state);
  }

  if (effect === 'mermaid') {
    if (otherAlive.length > 0 && state.navDiscard.length > 0) {
      state.phase = 'nav_mermaid_target';
      return state;
    }
    pushLog(state, 'info', 'Mermaid surfaced, but no discarded cards were in the Deep Sea.');
    return finishRound(state);
  }

  if (effect === 'telescope') {
    if (otherAlive.length > 0) {
      ensureNavDeck(state, 1);
      if (state.navDeck.length > 0) {
        state.phase = 'nav_telescope_target';
        return state;
      }
    }
    return finishRound(state);
  }

  if (effect === 'cult_uprising') {
    const ritual = state.ritualDeck.shift() ?? null;
    const leader = getCultLeader(state);
    if (!ritual) {
      pushLog(state, 'cult', 'Cult Uprising! All 5 Cult Ritual cards have already been performed.');
      return finishRound(state);
    }
    if (!leader || leader.overboard) {
      pushLog(state, 'cult', `Cult Ritual (${ritual.title}) fizzles — the Cult Leader is no longer aboard.`);
      return finishRound(state);
    }

    state.activeRitual = ritual;
    pushLog(state, 'cult', `CULT UPRISING! Ritual drawn: “${ritual.title}” — crew close your eyes!`);

    if (ritual.type === 'conversion') {
      const targets = getEligibleConversionTargets(state);
      if (targets.length === 0) {
        pushLog(state, 'cult', 'Conversion Ritual fails — no unconverted, non-immune crew remain!');
        return finishRound(state);
      }
      state.phase = 'ritual_conversion';
      return state;
    }

    if (ritual.type === 'guns_stash') {
      state.phase = 'ritual_guns_stash';
      return state;
    }

    if (ritual.type === 'cult_cabin_search') {
      // Immediately record secret intel for the Cult Leader on the current bridge crew
      const bridgeIds = Array.from(
        new Set([state.captainId, state.lieutenantId, state.navigatorId].filter((x): x is string => Boolean(x)))
      );
      const summary = bridgeIds
        .map((id) => {
          const pl = getPlayer(state, id);
          return pl ? `${pl.name}: ${ROLE_META[pl.role].name}` : '';
        })
        .filter(Boolean)
        .join(' • ');
      pushIntel(state, leader.id, {
        kind: 'cult_search',
        title: 'Cult Cabin Search (Bridge Crew)',
        detail: `Secretly inspected the navigation team: ${summary}`,
      });
      state.phase = 'ritual_cult_search';
      return state;
    }
  }

  return finishRound(state);
}

/** Navigation Card Effect: Captain picks who peeks at up to 3 discarded Deep Sea cards. */
export function resolveMermaidTarget(
  state: FeedTheKrakenState,
  targetPlayerId: string
): FeedTheKrakenState {
  if (state.phase !== 'nav_mermaid_target') return state;
  const target = getPlayer(state, targetPlayerId);
  if (!target || target.overboard || target.id === state.captainId) return state;

  const next = cloneState(state);
  const cap = getPlayer(next, next.captainId);
  const lastThree = next.navDiscard.slice(-3);
  const shuffled = shuffleWith(lastThree, nextRng(next));
  const summary = shuffled.map((c) => c.title).join(', ');

  pushIntel(next, target.id, {
    kind: 'mermaid',
    title: 'Mermaid’s Whisper (Deep Sea)',
    detail: `You secretly inspected ${shuffled.length} discarded navigation card${shuffled.length === 1 ? '' : 's'}: ${summary}.`,
    cards: shuffled,
  });
  pushLog(
    next,
    'pirate',
    `Mermaid! Captain ${cap?.name} let ${target.name} secretly inspect ${shuffled.length} discarded card${shuffled.length === 1 ? '' : 's'} from the Deep Sea.`
  );
  return finishRound(next);
}

/** Navigation Card Effect: Captain picks who uses the Telescope. */
export function selectTelescopeTarget(
  state: FeedTheKrakenState,
  targetPlayerId: string
): FeedTheKrakenState {
  if (state.phase !== 'nav_telescope_target') return state;
  const target = getPlayer(state, targetPlayerId);
  if (!target || target.overboard || target.id === state.captainId) return state;

  const next = cloneState(state);
  ensureNavDeck(next, 1);
  const top = next.navDeck[0] ?? null;
  if (!top) return finishRound(next);

  const cap = getPlayer(next, next.captainId);
  next.pendingActorId = target.id;
  next.telescopeCard = top;
  next.phase = 'nav_telescope_decide';
  pushLog(
    next,
    'pirate',
    `Telescope! Captain ${cap?.name} hands the spyglass to ${target.name} to inspect the top navigation card.`
  );
  return next;
}

/** Target decides whether to keep the top card on the deck or discard it to Deep Sea. */
export function decideTelescopeCard(
  state: FeedTheKrakenState,
  keepOnTop: boolean
): FeedTheKrakenState {
  if (state.phase !== 'nav_telescope_decide' || !state.pendingActorId || !state.telescopeCard) {
    return state;
  }
  const next = cloneState(state);
  const actor = getPlayer(next, next.pendingActorId)!;
  const peeked = next.telescopeCard!;

  if (!keepOnTop && next.navDeck.length > 0) {
    const removed = next.navDeck.shift()!;
    next.navDiscard.push(removed);
  }

  pushIntel(next, actor.id, {
    kind: 'telescope',
    title: 'Telescope Sighting',
    detail: `You saw ${peeked.title} on top of the deck and chose to ${keepOnTop ? 'KEEP IT on top' : 'DISCARD IT to the Deep Sea'}.`,
    cards: [peeked],
  });
  pushLog(
    next,
    'pirate',
    `Telescope: ${actor.name} looked through the spyglass and chose to ${keepOnTop ? 'keep the top card' : 'discard the top card'}.`
  );

  next.pendingActorId = null;
  next.telescopeCard = null;
  return finishRound(next);
}

/** Cult Ritual 1: Cult Leader secretly converts a non-immune crewmate to Cultist. */
export function resolveRitualConversion(
  state: FeedTheKrakenState,
  targetPlayerId: string
): FeedTheKrakenState {
  if (state.phase !== 'ritual_conversion') return state;
  const target = getPlayer(state, targetPlayerId);
  if (!target || target.overboard || target.faction === 'cult' || target.immuneToConversion) {
    return state;
  }

  const next = cloneState(state);
  const nextTarget = getPlayer(next, targetPlayerId)!;
  const leader = getCultLeader(next)!;
  const prevRole = ROLE_META[nextTarget.role].name;

  nextTarget.role = 'cultist';
  nextTarget.faction = 'cult';

  pushIntel(next, leader.id, {
    kind: 'conversion',
    title: `Converted ${nextTarget.name}!`,
    detail: `${nextTarget.name} (formerly ${prevRole}) has joined the Cult of the Kraken!`,
    targetPlayerId: nextTarget.id,
    revealedFaction: 'cult',
    revealedRole: 'cultist',
  });
  pushIntel(next, nextTarget.id, {
    kind: 'conversion',
    title: 'You Have Been Converted to the Cult!',
    detail: `The Kraken calls! Your Cult Leader is ${leader.name}. Abandon your old allegiance — steer North to the Kraken or feed ${leader.name} to the Kraken!`,
    targetPlayerId: leader.id,
    revealedFaction: 'cult',
    revealedRole: 'cultist',
  });

  pushLog(
    next,
    'cult',
    'Cult Ritual Complete: A crewmate was secretly converted to the Cult of the Kraken!'
  );
  setCutscene(next, {
    kind: 'cult_ritual',
    kicker: `CULT RITUAL COMPLETE • ROUND ${next.round}`,
    title: 'Conversion in the Dark!',
    subtitle: 'Open your eyes — one crewmate now secretly serves the Kraken!',
    accentColor: '#facc15',
    actorName: 'Cult of the Kraken',
    actorArt: FTK_ASSETS.cards.ritual,
    targetName: 'New Cultist Recruited',
    targetArt: FTK_ASSETS.pieces.kraken,
    detailLines: [
      'Check your phone Sea Bag privately to see if your allegiance has changed!',
      'Players who have been Cabin Searched or Flogged could not be converted.',
    ],
  });

  return finishRound(next);
}

/** Cult Ritual 2: Cult Leader secretly distributes 3 guns among alive players. */
export function resolveRitualGunsStash(
  state: FeedTheKrakenState,
  distribution: Record<string, number>
): FeedTheKrakenState {
  if (state.phase !== 'ritual_guns_stash') return state;
  const entries = Object.entries(distribution).filter(([, count]) => count > 0);
  const total = entries.reduce((sum, [, c]) => sum + Math.floor(c), 0);
  if (total !== 3) return state;

  for (const [pid, count] of entries) {
    const pl = getPlayer(state, pid);
    if (!pl || pl.overboard || !Number.isInteger(count) || count < 0) return state;
  }

  const next = cloneState(state);
  const leader = getCultLeader(next);
  const notes: string[] = [];
  for (const [pid, count] of entries) {
    const pl = getPlayer(next, pid)!;
    pl.guns += count;
    notes.push(`${pl.name} (+${count})`);
    if (leader && pid !== leader.id) {
      pushIntel(next, pid, {
        kind: 'guns_stash',
        title: 'Secret Gun Cache!',
        detail: `You found +${count} extra flintlock pistol${count === 1 ? '' : 's'} slipped into your bunk during the Cult Ritual.`,
      });
    }
  }
  if (leader) {
    pushIntel(next, leader.id, {
      kind: 'guns_stash',
      title: 'Cult’s Guns Stash Distributed',
      detail: `Distributed 3 hidden guns: ${notes.join(', ')}.`,
    });
  }

  pushLog(
    next,
    'cult',
    'Cult Ritual Complete: The Cult’s Guns Stash (+3 guns) was secretly distributed among the crew!'
  );
  setCutscene(next, {
    kind: 'cult_ritual',
    kicker: `CULT RITUAL COMPLETE • ROUND ${next.round}`,
    title: 'The Cult’s Guns Stash!',
    subtitle: 'Three extra flintlocks have mysteriously appeared among the crew.',
    accentColor: '#facc15',
    actorName: 'Hidden Armory',
    actorArt: FTK_ASSETS.cards.ritual,
    targetName: '+3 Flintlocks',
    targetArt: FTK_ASSETS.pieces.gun,
    detailLines: [
      'Check your gun count — someone is heavily armed for the next mutiny!',
    ],
  });

  return finishRound(next);
}

/** Cult Ritual 3: Cult Leader acknowledges their secret Cult Cabin Search of the bridge crew. */
export function resolveRitualCultSearch(state: FeedTheKrakenState): FeedTheKrakenState {
  if (state.phase !== 'ritual_cult_search') return state;
  const next = cloneState(state);

  pushLog(
    next,
    'cult',
    'Cult Ritual Complete: The Cult Leader secretly searched the cabins of the Navigation Team!'
  );
  setCutscene(next, {
    kind: 'cult_ritual',
    kicker: `CULT RITUAL COMPLETE • ROUND ${next.round}`,
    title: 'Cult Cabin Search!',
    subtitle: 'The Cult Leader now knows the true loyalties of the Captain, Lieutenant, and Navigator.',
    accentColor: '#facc15',
    actorName: 'Cult Leader',
    actorArt: FTK_ASSETS.cards.ritual,
    targetName: 'Bridge Exposed',
    targetArt: FTK_ASSETS.pieces.cabinSearch,
    detailLines: [
      'The Cult Leader inspected the Sea Bags of this round’s Navigation Team in secret.',
    ],
  });

  return finishRound(next);
}

function finishRound(state: FeedTheKrakenState): FeedTheKrakenState {
  // Put this round's Lieutenant and Navigator Off-Duty (unless now Captain or overboard)
  const lt = getPlayer(state, state.lieutenantId);
  const nav = getPlayer(state, state.navigatorId);
  if (lt && !lt.overboard && lt.id !== state.captainId) lt.offDuty = true;
  if (nav && !nav.overboard && nav.id !== state.captainId) nav.offDuty = true;

  state.round += 1;
  enterAppointTeam(state);
  return state;
}

function finishWithVictory(
  state: FeedTheKrakenState,
  winner: Faction,
  reason: string
): FeedTheKrakenState {
  state.winnerFaction = winner;
  state.winReason = reason;
  state.phase = 'game_over';

  const winners = state.players.filter((p) => p.faction === winner).map((p) => p.name);
  pushLog(state, 'victory', `VICTORY — ${FACTION_META[winner].plural.toUpperCase()} WIN! ${reason}`);

  setCutscene(state, {
    kind: 'victory',
    kicker: `VOYAGE CONCLUDED • ROUND ${state.round}`,
    title: `${FACTION_META[winner].plural} Win!`,
    subtitle: reason,
    accentColor: FACTION_META[winner].color,
    actorName: FACTION_META[winner].plural,
    actorArt: factionCardArt(winner, winner === 'cult'),
    targetName: `${winners.length} Victorious`,
    targetArt: FTK_ASSETS.pieces.ship,
    detailLines: [
      `Winners: ${winners.join(', ')}`,
      ...state.players.map(
        (p) =>
          `${p.name} — ${ROLE_META[p.role].name}${p.role !== p.initialRole ? ` (converted from ${ROLE_META[p.initialRole].name})` : ''}${p.overboard ? ' [Overboard]' : ''}`
      ),
    ],
  });
  return state;
}

/** Helper identifying which player(s) currently need to take an action in `state.phase`. */
export function getActiveActors(state: FeedTheKrakenState): string[] {
  switch (state.phase) {
    case 'role_briefing':
      return state.players.filter((p) => !p.briefingConfirmed).map((p) => p.id);
    case 'appoint_team':
    case 'mutiny_tiebreak':
    case 'nav_captain':
    case 'emergency_navigator':
    case 'map_cabin_search':
    case 'map_flogging_target':
    case 'map_tongue':
    case 'map_feed_kraken':
    case 'nav_mermaid_target':
    case 'nav_telescope_target':
      return [state.captainId];
    case 'mutiny':
      return getEligibleMutinyVoters(state)
        .filter((p) => !(p.id in state.mutinyBids))
        .map((p) => p.id);
    case 'nav_lieutenant':
      return state.lieutenantId ? [state.lieutenantId] : [];
    case 'nav_navigator':
      return state.navigatorId ? [state.navigatorId] : [];
    case 'map_flogging_reveal':
    case 'nav_telescope_decide':
      return state.pendingActorId ? [state.pendingActorId] : [];
    case 'ritual_conversion':
    case 'ritual_guns_stash':
    case 'ritual_cult_search': {
      const leader = getCultLeader(state);
      return leader && !leader.overboard ? [leader.id] : [];
    }
    case 'game_over':
      return [];
  }
}
