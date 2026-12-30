import { createSeededRng, generateCryptoSeed } from '../../hub/random';
import { distinctNames } from '../../hub/words';
import {
  buildCultRitualDeck,
  buildNavigationDeck,
  buildRolePool,
  CHARACTER_CATALOG,
  CREW_AVATARS,
  FACTION_META,
  getMapNode,
  getMutinyThreshold,
  MAX_PLAYERS,
  MIN_PLAYERS,
  ROLE_META,
  STARTING_GUNS,
} from './data';
import type {
  CourseKey,
  CreateGameOptions,
  Faction,
  FeedTheKrakenState,
  GamePhase,
  LogEntry,
  MapNode,
  NavColor,
  NavEffect,
  NavigationCard,
  PlayerState,
  PrivateIntelEntry,
  RoleId,
  StoryEvent,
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

/** A screen never has more than a few of these to catch up on. The log keeps everything. */
const STORY_LENGTH = 8;

type Untold<T> = T extends StoryEvent ? Omit<T, 'id' | 'round'> : never;

function tell(state: FeedTheKrakenState, event: Untold<StoryEvent>): void {
  const told = { ...event, id: state.nextId++, round: state.round } as StoryEvent;
  state.story = [...(state.story ?? []), told].slice(-STORY_LENGTH);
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
    pushLog(state, 'info', `The cards from the sea are shuffled back into the deck (${state.navDeck.length} cards).`);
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

  const names = distinctNames(options.players.map((p, idx) => p.name.trim() || `Sailor ${idx + 1}`));
  const players: PlayerState[] = options.players.map((p, idx) => {
    const role: RoleId = rolePool[idx];
    const faction: Faction = ROLE_META[role].faction;
    return {
      id: p.id || `p_${idx + 1}`,
      name: names[idx],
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
    story: [],
    guesses: [],
    truths: [],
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
          ? `The other pirate${mates.length > 1 ? 's' : ''}: ${mates.join(', ')}.`
          : 'You are the only pirate this time.';
    } else if (p.role === 'cult_leader' && startingCultists.length > 0) {
      detail = `Your first follower: ${startingCultists.map((c) => c.name).join(', ')}.`;
    } else if (p.role === 'cultist' && cultLeader) {
      detail = `Your cult leader is ${cultLeader.name}.`;
    }
    pushIntel(state, p.id, {
      kind: 'role_briefing',
      title: `You are ${p.role === 'cult_leader' ? 'the' : 'a'} ${meta.name.toLowerCase()}`,
      detail,
      revealedFaction: p.faction,
      revealedRole: p.role,
    });
  }

  pushLog(
    state,
    'info',
    `The ship sets sail with a crew of ${count}. ${captain.name} is the first captain.`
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
    pushLog(next, 'info', 'Everyone knows their team. Round 1 begins.');
  }
  return next;
}

/** Host shortcut to begin voyage immediately from role_briefing. */
export function beginVoyageNow(state: FeedTheKrakenState): FeedTheKrakenState {
  if (state.phase !== 'role_briefing') return state;
  const next = cloneState(state);
  for (const p of next.players) p.briefingConfirmed = true;
  next.phase = 'appoint_team';
  pushLog(next, 'info', 'Round 1 begins.');
  return next;
}

function enterAppointTeam(state: FeedTheKrakenState): void {
  state.lieutenantId = null;
  state.navigatorId = null;
  state.mutinyBids = {};
  state.mutinyThresholdBonus = 0;
  state.mutinyTiedIds = [];
  state.tieChooserId = null;
  state.pendingNav = null;
  state.pendingActorId = null;
  state.telescopeCard = null;
  state.activeRitual = null;
  state.pendingNavEffectAfterMap = null;

  // Ensure current Captain is alive (safety net)
  const cap = getPlayer(state, state.captainId);
  if (!cap || cap.overboard) {
    const replacement = selectNextDrunkCaptain(state, state.captainId);
    if (replacement) state.captainId = replacement.id;
  }

  // Official rule: with too few people left, the signs are ignored.
  const available = getEligibleOfficers(state, false);
  const totalOtherAlive = getEligibleOfficers(state, true);
  if (available.length < Math.min(2, totalOtherAlive.length)) {
    for (const p of state.players) {
      p.offDuty = false;
    }
    pushLog(state, 'info', 'Too few people are left, so nobody has to rest this time.');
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
      ? `${cap?.name ?? 'The captain'} draws two cards for the new navigator.`
      : `${cap?.name ?? 'The captain'} draws two secret cards.`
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

  const cap = getPlayer(next, next.captainId);
  pushLog(
    next,
    'info',
    `Captain ${cap?.name} wants ${lt.name} as lieutenant and ${nav.name} as navigator.`
  );

  // Guns lie open on the table, so everybody can see when a mutiny is impossible and which bags are empty.
  const voters = getEligibleMutinyVoters(next);
  const guns = voters.reduce((n, p) => n + p.guns, 0);
  const threshold = getMutinyThreshold(next.players.length);
  if (guns < threshold) {
    pushLog(next, 'mutiny', `No vote this time: the crew has ${guns === 0 ? 'no guns' : guns === 1 ? 'only 1 gun' : `only ${guns} guns`} left, and a mutiny takes ${threshold}.`);
    tell(next, { kind: 'no_vote', guns, threshold });
    startNavigationDraft(next, false);
    return next;
  }
  for (const p of voters) if (p.guns === 0) next.mutinyBids[p.id] = 0;
  next.phase = 'mutiny';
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
  const threshold = Math.max(1, getMutinyThreshold(state.players.length) + (state.mutinyThresholdBonus ?? 0));
  state.mutinyThresholdBonus = 0;
  const oldCaptain = getPlayer(state, state.captainId);

  const reveal = voters.map((p) => ({
    playerId: p.id,
    name: p.name,
    guns: state.mutinyBids[p.id] ?? 0,
    silenced: p.silenced,
  }));
  state.lastMutinyReveal = reveal;
  const totalGuns = reveal.reduce((sum, r) => sum + r.guns, 0);
  const vote = { kind: 'mutiny' as const, captainId: state.captainId, bids: reveal, threshold };
  const from = gunsFrom(reveal);
  state.votes = [
    ...(state.votes ?? []),
    {
      round: state.round, captainId: state.captainId, lieutenantId: state.lieutenantId, navigatorId: state.navigatorId,
      guns: Object.fromEntries(reveal.filter((r) => r.guns > 0).map((r) => [r.playerId, r.guns])), won: totalGuns >= threshold,
    },
  ];

  if (totalGuns < threshold) {
    // Failed Mutiny -> guns are KEPT!
    pushLog(
      state,
      'mutiny',
      totalGuns === 0
        ? `Nobody puts in a gun. ${oldCaptain?.name} stays captain.`
        : `The mutiny fails with ${totalGuns} of ${threshold} guns (${from}). ${oldCaptain?.name} stays captain.`
    );
    tell(state, { ...vote, newCaptainId: null, tied: [] });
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

  const gunsLeft = Object.fromEntries(
    reveal.filter((r) => r.guns > 0).map((r) => [r.playerId, getPlayer(state, r.playerId)!.guns])
  );

  // Determine highest gun bidder among non-silenced voters (silenced count as 0 for captaincy!)
  let maxGuns = 0;
  for (const r of reveal) {
    if (!r.silenced && r.guns > maxGuns) maxGuns = r.guns;
  }
  const contenders =
    maxGuns > 0
      ? reveal.filter((r) => !r.silenced && r.guns === maxGuns).map((r) => r.playerId)
      : [];
  const won = `Mutiny with ${totalGuns} guns (${from})!`;
  const passed = passedOver(reveal);
  const because = passed.length ? ` ${joinNames(passed)} put in more, but a silenced player can’t be captain.` : '';

  if (contenders.length === 1) {
    const newCap = getPlayer(state, contenders[0])!;
    state.captainId = newCap.id;
    pushLog(
      state,
      'mutiny',
      `${won} ${newCap.name} is the new captain.${because}`
    );
    tell(state, { ...vote, newCaptainId: newCap.id, tied: [], after: { captainId: newCap.id, guns: gunsLeft } });
    enterAppointTeam(state);
    return state;
  }

  if (contenders.length > 1) {
    // Official tie-break: the old captain crosses somebody out, who crosses out the next one, until one is left.
    state.mutinyTiedIds = contenders;
    state.tieChooserId = null;
    state.phase = 'mutiny_tiebreak';
    pushLog(
      state,
      'mutiny',
      `${won} It’s a tie between ${joinNames(contenders.map((id) => getPlayer(state, id)?.name ?? id))}.${because} ${oldCaptain?.name} crosses somebody out.`
    );
    tell(state, { ...vote, newCaptainId: null, tied: contenders, after: { guns: gunsLeft } });
    return state;
  }

  // Edge case: only silenced players spent guns -> pass captaincy clockwise
  const fallback = selectNextDrunkCaptain(state, state.captainId);
  if (fallback) {
    state.captainId = fallback.id;
    pushLog(state, 'mutiny', `${won} A silenced player can’t be captain, so ${fallback.name} takes over.`);
    tell(state, { ...vote, newCaptainId: fallback.id, tied: [], after: { captainId: fallback.id, guns: gunsLeft } });
  }
  enterAppointTeam(state);
  return state;
}

const joinNames = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

/** “Blackbeard 2, Anne Bonny 1” */
export const gunsFrom = (bids: readonly { name: string; guns: number }[]): string =>
  bids.filter((b) => b.guns > 0).sort((a, b) => b.guns - a.guns).map((b) => `${b.name} ${b.guns}`).join(', ');

/** Silenced players who put in more guns than anybody who may be captain. */
export function passedOver(bids: readonly { name: string; guns: number; silenced: boolean }[]): string[] {
  const best = Math.max(0, ...bids.filter((b) => !b.silenced).map((b) => b.guns));
  return bids.filter((b) => b.silenced && b.guns > best).map((b) => b.name);
}

/** Who decides the tie right now: the old captain first, then whoever has just been crossed out. */
export const tieChooser = (state: FeedTheKrakenState): string => state.tieChooserId ?? state.captainId;

/** During mutiny_tiebreak one tied player after the other is crossed out. */
export function eliminateMutinyTieContender(
  state: FeedTheKrakenState,
  eliminatePlayerId: string
): FeedTheKrakenState {
  if (state.phase !== 'mutiny_tiebreak') return state;
  if (!state.mutinyTiedIds.includes(eliminatePlayerId)) return state;

  const next = cloneState(state);
  const dropped = getPlayer(next, eliminatePlayerId);
  const chooser = getPlayer(next, tieChooser(next));
  next.mutinyTiedIds = next.mutinyTiedIds.filter((id) => id !== eliminatePlayerId);
  const decision = { kind: 'tie_broken' as const, byId: tieChooser(next), droppedId: eliminatePlayerId };

  if (next.mutinyTiedIds.length > 1) {
    next.tieChooserId = eliminatePlayerId;
    pushLog(next, 'mutiny', `${chooser?.name} crosses out ${dropped?.name}. Now ${dropped?.name} crosses out the next one.`);
    tell(next, { ...decision, newCaptainId: null });
  } else {
    const winner = getPlayer(next, next.mutinyTiedIds[0])!;
    next.captainId = winner.id;
    tell(next, { ...decision, newCaptainId: winner.id, after: { captainId: winner.id } });
    pushLog(next, 'mutiny', `${chooser?.name} crosses out ${dropped?.name}. ${winner.name} is the new captain.`);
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
    pushLog(next, 'action', `The captain’s card is in the logbook. ${lt?.name} chooses next.`);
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
    `The lieutenant’s card is in the logbook. ${nav?.name} gets both.`
  );
  return next;
}

const keyOf = ({ color, effect }: NavigationCard): CourseKey => ({ color, effect });

/** Writes down what everyone at the wheel really had. */
function recordTruth(state: FeedTheKrakenState, played: NavigationCard | null): void {
  const nav = state.pendingNav;
  if (!nav || !state.navigatorId) return;
  const drawn = (cards: NavigationCard[], chosen: NavigationCard | null) =>
    [...cards].sort((a, b) => Number(b.id === chosen?.id) - Number(a.id === chosen?.id)).map(keyOf);
  state.truths = [
    ...(state.truths ?? []),
    {
      round: state.round,
      captainId: state.captainId,
      captain: drawn(nav.captainDraw, nav.captainChosen),
      lieutenantId: state.lieutenantId,
      lieutenant: drawn(nav.lieutenantDraw, nav.lieutenantChosen),
      navigatorId: state.navigatorId,
      played: played && keyOf(played),
    },
  ];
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
  recordTruth(next, chosen);

  const cap = getPlayer(next, next.captainId);
  const nav = getPlayer(next, next.navigatorId);
  if (cap) cap.captainResumes += 1;

  next.playedNavHistory.push({
    round: next.round,
    card: chosen,
    captainId: next.captainId,
    lieutenantId: next.lieutenantId,
    navigatorId: next.navigatorId ?? next.captainId,
  });

  // Move The Instabil
  const fromNode = getMapNode(next.journey, next.shipNodeId);
  const destId = fromNode.edges[chosen.color] ?? next.shipNodeId;
  const destNode = getMapNode(next.journey, destId);
  next.shipNodeId = destNode.id;
  next.shipHistory.push(destNode.id);

  const tone: LogEntry['tone'] =
    chosen.color === 'blue' ? 'sailor' : chosen.color === 'red' ? 'pirate' : 'cult';

  pushLog(
    next,
    tone,
    `${nav?.name} plays ${chosen.color}. The ship sails to ${destNode.name}.`
  );

  const hasMapAction = destNode.action !== 'none' && !next.consumedActionNodes.includes(destNode.id);
  const bets = (next.bets ?? []).filter((b) => b.round === next.round);
  tell(next, {
    kind: 'course',
    card: chosen,
    captainId: next.captainId,
    lieutenantId: next.lieutenantId,
    navigatorId: next.navigatorId ?? next.captainId,
    from: fromNode.id,
    to: destNode.id,
    action: hasMapAction ? destNode.action : 'none',
    ...(bets.length > 0 && { bets: Object.fromEntries(bets.map((b) => [b.by, b.color])) }),
    after: { shipNodeId: destNode.id },
  });

  // Check Harbor Victory immediately!
  if (destNode.harborWinner) {
    return finishWithVictory(
      next,
      destNode.harborWinner,
      `The ship has reached ${destNode.name}.`
    );
  }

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
    if (destNode.action === 'feed_the_kraken' && otherAlive.length > 0) {
      next.phase = 'map_feed_kraken';
      return next;
    }
  }

  return triggerNavCardEffect(next, chosen.effect);
}

/** Somebody has to steer: the last one on board can't jump, or the ship would lie still for ever. */
export const mayJump = (state: FeedTheKrakenState): boolean => getAlivePlayers(state).length > 1;

/** Navigator refuses orders and Jumps Overboard -> triggers Emergency Navigation! */
export function navigatorJumpOverboard(state: FeedTheKrakenState): FeedTheKrakenState {
  if (state.phase !== 'nav_navigator' || !state.pendingNav) return state;
  const nav = getPlayer(state, state.navigatorId);
  if (!nav || nav.overboard || !mayJump(state)) return state;

  const next = cloneState(state);
  const nextNav = getPlayer(next, nav.id)!;
  nextNav.overboard = true;
  recordTruth(next, null);
  // Discard both navigation options secretly
  next.navDiscard.push(...next.pendingNav!.navigatorOptions);
  next.pendingNav = null;
  next.navigatorId = null;

  pushLog(
    next,
    'action',
    `${nextNav.name} refuses to steer and jumps overboard. Both cards are thrown away unseen.`
  );
  tell(next, { kind: 'overboard', playerId: nextNav.id });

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
  pushLog(next, 'action', `${target.name} is the new navigator. There is no vote this time.`);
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
    title: `${nextTarget.name} is a ${ROLE_META[nextTarget.role].name.toLowerCase()}`,
    detail: `That is what you found in ${nextTarget.name}’s cabin. You may tell the others, or lie about it.`,
    targetPlayerId: nextTarget.id,
    revealedFaction: nextTarget.faction,
    revealedRole: nextTarget.role,
  });
  pushLog(
    next,
    'action',
    `Captain ${cap.name} searched ${nextTarget.name}’s cabin and knows their team now.`
  );
  tell(next, { kind: 'cabin_searched', captainId: cap.id, playerId: nextTarget.id });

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
    `Captain ${cap?.name} has ${target.name} flogged.`
  );
  return next;
}

/**
 * Map Action Step 2: whoever is flogged secretly puts the card of their own team away. The other two are
 * shuffled, so not even they know which is which.
 */
export function putTeamCardAway(state: FeedTheKrakenState, team: Faction): FeedTheKrakenState {
  if (state.phase !== 'map_flogging_reveal') return state;
  const target = getPlayer(state, state.pendingActorId);
  if (!target || target.faction !== team) return state;

  const next = cloneState(state);
  next.floggingCards = shuffleWith((['sailor', 'pirate', 'cult'] as const).filter((f) => f !== team), nextRng(next));
  next.phase = 'map_flogging_turn';
  return next;
}

/** Map Action Step 3: the captain turns one of the two over. It shows a team this player is NOT on. */
export function turnFloggingCard(state: FeedTheKrakenState, at: number): FeedTheKrakenState {
  const notFaction = state.floggingCards?.[at];
  if (state.phase !== 'map_flogging_turn' || !state.pendingActorId || !notFaction) return state;

  const next = cloneState(state);
  const nextTarget = getPlayer(next, state.pendingActorId)!;
  nextTarget.floggedNotFaction = notFaction;
  nextTarget.immuneToConversion = true;
  next.pendingActorId = null;
  next.floggingCards = undefined;

  const label = `NOT a ${FACTION_META[notFaction].name.toLowerCase()}`;
  pushLog(
    next,
    'action',
    `${nextTarget.name} is ${label}. That is certain.`
  );
  tell(next, { kind: 'flogged', playerId: nextTarget.id, notFaction, captainId: next.captainId, at });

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
    `Captain ${cap?.name} silenced ${nextTarget.name}: no talking, and never captain again.`
  );
  tell(next, { kind: 'tongue_cut', captainId: next.captainId, playerId: nextTarget.id });

  return continueAfterMapAction(next);
}

/** Map Action: Feed the Kraken! The captain throws another player to the Kraken. */
export function resolveFeedTheKraken(
  state: FeedTheKrakenState,
  targetPlayerId: string
): FeedTheKrakenState {
  if (state.phase !== 'map_feed_kraken') return state;
  const target = getPlayer(state, targetPlayerId);
  // Official rule: it has to be another player. Or a cult leader who is captain would win on the spot.
  if (!target || target.overboard || target.id === state.captainId) return state;

  const next = cloneState(state);
  const nextTarget = getPlayer(next, targetPlayerId)!;
  const cap = getPlayer(next, next.captainId);
  nextTarget.overboard = true;

  const fed = { kind: 'fed' as const, captainId: next.captainId, playerId: nextTarget.id };

  // OFFICIAL RULE: If the Cult Leader is sacrificed on a Feed the Kraken space -> CULT WINS INSTANTLY!
  if (nextTarget.initialRole === 'cult_leader') {
    tell(next, { ...fed, wasLeader: true });
    return finishWithVictory(
      next,
      'cult',
      `${nextTarget.name} was the cult leader, and was fed to the Kraken.`
    );
  }

  pushLog(
    next,
    'cult',
    `Captain ${cap?.name} fed ${nextTarget.name} to the Kraken. It was not the cult leader.`
  );
  tell(next, { ...fed, wasLeader: false });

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
      const fromId = state.captainId;
      state.captainId = nextCap.id;
      pushLog(
        state,
        'action',
        `Captain ${oldName} is drunk. ${nextCap.name} has finished the fewest rounds as captain and takes over.`
      );
      tell(state, {
        kind: 'captain_drunk',
        fromId,
        toId: nextCap.id,
        turns: nextCap.captainResumes,
        after: { captainId: nextCap.id },
      });
    }
    return finishRound(state);
  }

  if (effect === 'armed') {
    if (nav && !nav.overboard) {
      nav.guns += 1;
      pushLog(state, 'pirate', `The card says “armed”: ${nav.name} gets a gun and has ${nav.guns} now.`);
      tell(state, { kind: 'gun_change', playerId: nav.id, change: 1, after: { guns: { [nav.id]: nav.guns } } });
    }
    return finishRound(state);
  }

  if (effect === 'disarmed') {
    if (nav && !nav.overboard && nav.guns > 0) {
      nav.guns -= 1;
      pushLog(state, 'sailor', `The card says “disarmed”: ${nav.name} loses a gun and has ${nav.guns} left.`);
      tell(state, { kind: 'gun_change', playerId: nav.id, change: -1, after: { guns: { [nav.id]: nav.guns } } });
    } else if (nav && !nav.overboard) {
      pushLog(state, 'sailor', `The card says “disarmed”, but ${nav.name} has no gun to lose.`);
      tell(state, { kind: 'gun_change', playerId: nav.id, change: 0 });
    }
    return finishRound(state);
  }

  if (effect === 'mermaid') {
    if (otherAlive.length > 0 && state.navDiscard.length > 0) {
      state.phase = 'nav_mermaid_target';
      return state;
    }
    pushLog(state, 'info', 'The mermaid has nothing to tell: no cards have been thrown away.');
    return finishRound(state);
  }

  if (effect === 'telescope') {
    if (otherAlive.length > 0) {
      // As full as it will be for the next draw, or the telescope would show a card that is shuffled away again.
      ensureNavDeck(state);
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
      pushLog(state, 'cult', 'The cult has used up all its rituals.');
      tell(state, { kind: 'ritual_fizzles', why: 'no_cards' });
      return finishRound(state);
    }
    if (!leader || leader.overboard) {
      pushLog(state, 'cult', 'The ritual fails: the cult leader is no longer on board.');
      tell(state, { kind: 'ritual_fizzles', why: 'no_leader' });
      return finishRound(state);
    }

    state.activeRitual = ritual;
    pushLog(state, 'cult', `The cult performs a ritual: ${ritual.title.toLowerCase()}.`);

    if (ritual.type === 'conversion') {
      const targets = getEligibleConversionTargets(state);
      if (targets.length === 0) {
        pushLog(state, 'cult', 'The ritual fails: there is nobody left who could join.');
        tell(state, { kind: 'ritual_fizzles', why: 'no_target' });
        return finishRound(state);
      }
      tell(state, { kind: 'ritual_begins', ritual: ritual.type });
      state.phase = 'ritual_conversion';
      return state;
    }

    if (ritual.type === 'guns_stash') {
      tell(state, { kind: 'ritual_begins', ritual: ritual.type });
      state.phase = 'ritual_guns_stash';
      return state;
    }

    if (ritual.type === 'cult_cabin_search') {
      tell(state, { kind: 'ritual_begins', ritual: ritual.type });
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

  pushIntel(next, target.id, {
    kind: 'mermaid',
    title: 'The mermaid’s secret',
    detail: `${shuffled.length === 1 ? 'This card was' : 'These cards were'} thrown away last. Ask yourself who did it.`,
    cards: shuffled,
  });
  pushLog(
    next,
    'pirate',
    `Captain ${cap?.name} let ${target.name} see the last ${shuffled.length === 1 ? 'card' : `${shuffled.length} cards`} that were thrown away.`
  );
  tell(next, { kind: 'mermaid', captainId: next.captainId, playerId: target.id, count: shuffled.length });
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
  ensureNavDeck(next);
  const top = next.navDeck[0] ?? null;
  if (!top) return finishRound(next);

  const cap = getPlayer(next, next.captainId);
  next.pendingActorId = target.id;
  next.telescopeCard = top;
  next.phase = 'nav_telescope_decide';
  pushLog(
    next,
    'pirate',
    `Captain ${cap?.name} hands ${target.name} the telescope.`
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
    title: 'What you saw in the telescope',
    detail: keepOnTop ? 'This is the next card on the deck.' : 'This was the next card. You threw it away.',
    cards: [peeked],
  });
  pushLog(
    next,
    'pirate',
    `${actor.name} saw the next card and ${keepOnTop ? 'left it on the deck' : 'threw it away'}.`
  );
  tell(next, { kind: 'telescope', playerId: actor.id, kept: keepOnTop });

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
    title: `${nextTarget.name} follows you now`,
    detail: `${nextTarget.name} was a ${prevRole.toLowerCase()} until tonight.`,
    targetPlayerId: nextTarget.id,
    revealedFaction: 'cult',
    revealedRole: 'cultist',
  });
  pushIntel(next, nextTarget.id, {
    kind: 'conversion',
    title: 'You are in the cult now!',
    detail: `Forget your old team. You win with ${leader.name}, your cult leader: get the ship to the Kraken in the north, or get ${leader.name} fed to the Kraken.`,
    targetPlayerId: leader.id,
    revealedFaction: 'cult',
    revealedRole: 'cultist',
  });

  pushLog(
    next,
    'cult',
    'Somebody has secretly joined the cult.'
  );
  tell(next, { kind: 'ritual_done', ritual: 'conversion' });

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
        title: `${count === 1 ? 'A gun' : `${count} guns`} under your pillow`,
        detail: 'A gift from the cult leader. That does not make you a member of the cult.',
      });
    }
  }
  if (leader) {
    pushIntel(next, leader.id, {
      kind: 'guns_stash',
      title: 'Where you hid the guns',
      detail: `${notes.join(', ')}.`,
    });
  }

  pushLog(next, 'cult', `Three hidden guns turn up: ${notes.join(', ')}.`);
  tell(next, {
    kind: 'ritual_done',
    ritual: 'guns_stash',
    gifts: Object.fromEntries(entries),
    after: { guns: Object.fromEntries(entries.map(([pid]) => [pid, getPlayer(next, pid)!.guns])) },
  });

  return finishRound(next);
}

/** Whose cabins the Cult Leader searches: this round's captain, lieutenant and navigator. */
export function getSearchedCrew(state: FeedTheKrakenState): PlayerState[] {
  return [...new Set([state.captainId, state.lieutenantId, state.navigatorId])]
    .map((id) => getPlayer(state, id))
    .filter((p): p is PlayerState => Boolean(p));
}

/** Cult Ritual 3: Cult Leader acknowledges their secret Cult Cabin Search of the bridge crew. */
export function resolveRitualCultSearch(state: FeedTheKrakenState): FeedTheKrakenState {
  if (state.phase !== 'ritual_cult_search') return state;
  const next = cloneState(state);
  const leader = getCultLeader(next);
  // Written down only now: a letter that arrives during the ritual would give the leader away.
  if (leader) {
    pushIntel(next, leader.id, {
      kind: 'cult_search',
      title: 'What you found in the cabins',
      detail: getSearchedCrew(next).filter((p) => p.id !== leader.id).map((p) => `${p.name}: ${ROLE_META[p.role].name.toLowerCase()}`).join(', '),
    });
  }

  pushLog(
    next,
    'cult',
    'The cult leader knows the teams of this round’s captain, lieutenant and navigator.'
  );
  tell(next, { kind: 'ritual_done', ritual: 'cult_cabin_search' });

  return finishRound(next);
}

/**
 * After every voyage the off-duty signs move on to whoever has just steered: the navigator, from seven
 * players on the lieutenant as well, and from nine on even the captain.
 */
function passOffDutySigns(state: FeedTheKrakenState): void {
  const last = state.playedNavHistory[state.playedNavHistory.length - 1];
  const crew = state.players.length;
  const tired = last ? [last.navigatorId, crew >= 7 && last.lieutenantId, crew >= 9 && last.captainId] : [];
  for (const p of state.players) p.offDuty = !p.overboard && tired.includes(p.id);
}

/** Where the three colors lead from here, if that ends the voyage. */
export function endsFrom(state: FeedTheKrakenState): Partial<Record<NavColor, Faction>> {
  const { edges } = getMapNode(state.journey, state.shipNodeId);
  const ends: Partial<Record<NavColor, Faction>> = {};
  for (const color of ['red', 'yellow', 'blue'] as const) {
    const winner = edges[color] && getMapNode(state.journey, edges[color]).harborWinner;
    if (winner) ends[color] = winner;
  }
  return ends;
}

/** Teams whose harbor the ship can't reach any more, whatever is played. */
export function teamsWithoutHarbor(state: FeedTheKrakenState): Faction[] {
  const reached = new Set<Faction>();
  const seen = new Set<string>();
  const sail = (node: MapNode) => {
    if (seen.has(node.id)) return;
    seen.add(node.id);
    if (node.harborWinner) reached.add(node.harborWinner);
    for (const to of Object.values(node.edges)) if (to) sail(getMapNode(state.journey, to));
  };
  sail(getMapNode(state.journey, state.shipNodeId));
  return (['sailor', 'pirate', 'cult'] as const).filter((f) => !reached.has(f));
}

function finishRound(state: FeedTheKrakenState): FeedTheKrakenState {
  passOffDutySigns(state);
  state.round += 1;
  enterAppointTeam(state);
  const ends = endsFrom(state);
  if (Object.keys(ends).length) tell(state, { kind: 'crossroads', ends, lost: teamsWithoutHarbor(state) });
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

  pushLog(state, 'victory', `${FACTION_META[winner].team} win${winner === 'cult' ? 's' : ''}! ${reason}`);

  tell(state, { kind: 'victory', winner });
  return state;
}

/** The round of the ritual that is running or has just ended, for guesses that arrive a moment late. */
export function ritualRound(state: FeedTheKrakenState): number | null {
  if (state.phase.startsWith('ritual_')) return state.round;
  const last = [...(state.story ?? [])].reverse().find((e) => e.kind === 'ritual_done');
  return last && last.round === state.round - 1 ? last.round : null;
}

/** While the Cult Leader acts, everyone else names a suspect, so all phones look equally busy. Players overboard may guess along. */
export function guessLeader(state: FeedTheKrakenState, playerId: string, who: string): FeedTheKrakenState {
  const round = ritualRound(state);
  const guesser = getPlayer(state, playerId);
  if (round === null || !guesser || playerId === who || !getPlayer(state, who)) return state;
  if (state.guesses?.some((g) => g.by === playerId && g.round === round)) return state;
  return { ...state, guesses: [...(state.guesses ?? []), { round, by: playerId, who }] };
}

const STEERING: readonly GamePhase[] = ['nav_captain', 'nav_lieutenant', 'nav_navigator'];

/** Whoever has no hand in this round's cards may bet on the next color. That goes for players overboard, too. */
export const mayBet = (state: FeedTheKrakenState, playerId: string): boolean =>
  STEERING.includes(state.phase) && Boolean(getPlayer(state, playerId)) && ![state.captainId, state.lieutenantId, state.navigatorId].includes(playerId);

export const betOf = (state: FeedTheKrakenState, playerId: string): NavColor | undefined =>
  state.bets?.find((b) => b.by === playerId && b.round === state.round)?.color;

/** It can change until the card lies on the table. */
export function betOnCourse(state: FeedTheKrakenState, playerId: string, color: NavColor): FeedTheKrakenState {
  if (!mayBet(state, playerId) || betOf(state, playerId) === color) return state;
  const others = (state.bets ?? []).filter((b) => b.by !== playerId || b.round !== state.round);
  return { ...state, bets: [...others, { round: state.round, by: playerId, color }] };
}

/** When it is over: this player is ready for another voyage. */
export function wantAgain(state: FeedTheKrakenState, playerId: string): FeedTheKrakenState {
  if (state.phase !== 'game_over' || !getPlayer(state, playerId) || state.again?.includes(playerId)) return state;
  return { ...state, again: [...(state.again ?? []), playerId] };
}

export const setBrisk = (state: FeedTheKrakenState, brisk: boolean): FeedTheKrakenState => ({ ...state, brisk });

/** Helper identifying which player(s) currently need to take an action in `state.phase`. */
export function getActiveActors(state: FeedTheKrakenState): string[] {
  switch (state.phase) {
    case 'role_briefing':
      return state.players.filter((p) => !p.briefingConfirmed).map((p) => p.id);
    case 'mutiny_tiebreak':
      return [tieChooser(state)];
    case 'appoint_team':
    case 'nav_captain':
    case 'emergency_navigator':
    case 'map_cabin_search':
    case 'map_flogging_target':
    case 'map_flogging_turn':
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

/** Look up a character ability card definition by ID. */
export function getCharacterDef(id: PlayerState['characterId']) {
  if (!id) return null;
  return CHARACTER_CATALOG.find((c) => c.id === id) ?? null;
}

/** Check whether a player can currently activate their once-per-voyage character ability. */
export function canUseCharacterAbility(
  state: FeedTheKrakenState,
  playerId: string
): { allowed: boolean; reason?: string } {
  const player = getPlayer(state, playerId);
  if (!player || !player.characterId) return { allowed: false, reason: 'No character card.' };
  if (player.characterUsed) return { allowed: false, reason: 'Already used.' };
  if (player.overboard) return { allowed: false, reason: 'Overboard.' };
  if (state.phase === 'game_over') return { allowed: false, reason: 'Game over.' };
  if (state.phase === 'role_briefing') return { allowed: false, reason: 'Wait for Round 1.' };

  switch (player.characterId) {
    case 'bosun':
      if (state.phase !== 'mutiny') return { allowed: false, reason: 'Use during Mutiny.' };
      if (!state.lieutenantId || !state.navigatorId) return { allowed: false, reason: 'Needs both officers.' };
      return { allowed: true };
    case 'archivist': {
      const canCaptain = state.phase === 'nav_captain' && state.captainId === playerId && Boolean(state.pendingNav?.captainDraw.length);
      const canLt = state.phase === 'nav_lieutenant' && state.lieutenantId === playerId && Boolean(state.pendingNav?.lieutenantDraw.length);
      const canNav = state.phase === 'nav_navigator' && state.navigatorId === playerId && Boolean(state.pendingNav?.navigatorOptions.length);
      if (!canCaptain && !canLt && !canNav) return { allowed: false, reason: 'Use on your navigation draw.' };
      return { allowed: true };
    }
    case 'chief_cook':
      if (state.phase !== 'mutiny') return { allowed: false, reason: 'Use during Mutiny.' };
      if (!selectNextDrunkCaptain(state, state.captainId)) return { allowed: false, reason: 'No other captain.' };
      return { allowed: true };
    case 'quartermaster':
      if (state.phase !== 'appoint_team') return { allowed: false, reason: 'Use before Mutiny.' };
      return { allowed: true };
    case 'lookout':
      if (state.phase !== 'appoint_team') return { allowed: false, reason: 'Use during team appointment.' };
      return { allowed: true };
    case 'agitator':
      if (state.phase !== 'mutiny') return { allowed: false, reason: 'Use during Mutiny.' };
      return { allowed: true };
  }
}

/** Activate a player's once-per-voyage character ability. */
export function useCharacterAbility(
  state: FeedTheKrakenState,
  playerId: string
): FeedTheKrakenState {
  if (!canUseCharacterAbility(state, playerId).allowed) return state;
  const next = cloneState(state);
  const player = getPlayer(next, playerId)!;
  player.characterUsed = true;

  switch (player.characterId) {
    case 'bosun': {
      const oldLt = next.lieutenantId;
      next.lieutenantId = next.navigatorId;
      next.navigatorId = oldLt;
      const ltName = next.lieutenantId ? getPlayer(next, next.lieutenantId)?.name : 'Lieutenant';
      const navName = next.navigatorId ? getPlayer(next, next.navigatorId)?.name : 'Navigator';
      pushLog(next, 'action', `${player.name} used Bosun (Swap Officers): ${ltName} is now Lieutenant and ${navName} is now Navigator.`);
      break;
    }
    case 'archivist': {
      const nav = next.pendingNav!;
      ensureNavDeck(next, 2);
      if (next.phase === 'nav_captain') {
        next.navDiscard.push(...nav.captainDraw);
        nav.captainDraw = drawNavCards(next, 2);
      } else if (next.phase === 'nav_lieutenant') {
        next.navDiscard.push(...nav.lieutenantDraw);
        nav.lieutenantDraw = drawNavCards(next, 2);
      } else if (next.phase === 'nav_navigator') {
        next.navDiscard.push(...nav.navigatorOptions);
        nav.navigatorOptions = drawNavCards(next, 2);
      }
      pushLog(next, 'action', `${player.name} used Archivist (Fresh Charts) and drew 2 new navigation cards.`);
      break;
    }
    case 'chief_cook': {
      const oldCap = getPlayer(next, next.captainId)!;
      const newCap = selectNextDrunkCaptain(next, next.captainId)!;
      next.captainId = newCap.id;
      pushLog(next, 'action', `${player.name} used Chief Cook (Spiced Rum): ${oldCap.name} steps down and ${newCap.name} becomes Captain!`);
      tell(next, { kind: 'captain_drunk', fromId: oldCap.id, toId: newCap.id, turns: 1, after: { captainId: newCap.id } });
      enterAppointTeam(next);
      break;
    }
    case 'quartermaster': {
      player.guns += 1;
      pushLog(next, 'action', `${player.name} used Quartermaster (Hidden Pistol) and claimed +1 gun.`);
      tell(next, { kind: 'gun_change', playerId: player.id, change: 1, after: { guns: { [player.id]: player.guns } } });
      break;
    }
    case 'lookout': {
      ensureNavDeck(next, 1);
      const topCard = next.navDeck[0];
      if (topCard) {
        pushIntel(next, player.id, {
          kind: 'telescope',
          title: 'Lookout peeked at the deck',
          detail: `The next navigation card on top is ${topCard.color} (${topCard.title}).`,
          cards: [topCard],
        });
      }
      pushLog(next, 'action', `${player.name} used Lookout (Crow’s Nest) to peek at the top navigation card.`);
      break;
    }
    case 'agitator': {
      next.mutinyThresholdBonus = (next.mutinyThresholdBonus ?? 0) - 1;
      const newThreshold = Math.max(1, getMutinyThreshold(next.players.length) + next.mutinyThresholdBonus);
      pushLog(next, 'mutiny', `${player.name} used Agitator (Rally Crew): mutiny threshold is lowered to ${newThreshold} gun${newThreshold === 1 ? '' : 's'} this round!`);
      break;
    }
  }
  return next;
}
