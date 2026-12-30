import { createSeededRng } from '../../hub/random';
import { distinctNames, listNames } from '../../hub/words';
import {
  ABILITY_META,
  ACTION_TRACK_VALUES,
  ADJACENT_ROUTES,
  BONUS_MARKER_META,
  BURSA_TRACK_VALUES,
  CITIES,
  CITY_BY_ID,
  CLAVIS_TRACK_VALUES,
  COELLEN_SPACES,
  EAST_WEST_BONUSES,
  FINISHED_SKILL_VP,
  GOLD_STARTING_MARKERS,
  LIBER_TRACK_VALUES,
  PLAYER_COLORS,
  PRIVILEGE_META,
  PRIVILEGE_ORDER,
  PRIVILEGIUM_TRACK_VALUES,
  REGULAR_BONUS_MARKERS,
  ROUTE_BY_ID,
  ROUTES,
  TARGET_COMPLETED_CITIES,
  TARGET_VP_END,
  cityName,
  getCityOfficeDefs,
  pieceWord,
  roadName,
  scoreBonusMarkersCount,
  skillValue,
  skillWords,
} from './data';
import type {
  AbilityTrack,
  BonusMarker,
  ClaimReward,
  EndKind,
  FinalScoreBreakdown,
  HansaAction,
  HansaCutsceneEvent,
  HansaPlayer,
  HansaSeatConfig,
  HansaState,
  MapVariant,
  MovePieceStep,
  OfficeSlotDef,
  PieceType,
  PlacedPiece,
  PrivilegeColor,
} from './types';

function shuffleWithSeed<T>(items: T[], seed: number): { shuffled: T[]; nextRngState: number } {
  const rng = createSeededRng(seed);
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return { shuffled: arr, nextRngState: rng.getState() };
}

export function getPlayerActionsMax(player: HansaPlayer): number {
  return ACTION_TRACK_VALUES[Math.min(player.desk.actions, ACTION_TRACK_VALUES.length - 1)];
}

export function getPlayerPrivilege(player: HansaPlayer): PrivilegeColor {
  return PRIVILEGIUM_TRACK_VALUES[
    Math.min(player.desk.privilegium, PRIVILEGIUM_TRACK_VALUES.length - 1)
  ];
}

export function getPlayerLiberMax(player: HansaPlayer): number {
  return LIBER_TRACK_VALUES[Math.min(player.desk.liber, LIBER_TRACK_VALUES.length - 1)];
}

export function getPlayerBursaMax(player: HansaPlayer): number {
  return BURSA_TRACK_VALUES[Math.min(player.desk.bursa, BURSA_TRACK_VALUES.length - 1)];
}

export function getPlayerClavisMultiplier(player: HansaPlayer): number {
  return CLAVIS_TRACK_VALUES[Math.min(player.desk.clavis, CLAVIS_TRACK_VALUES.length - 1)];
}

export function privilegeRank(color: PrivilegeColor): number {
  return PRIVILEGE_ORDER.indexOf(color);
}

export function playerMeetsPrivilege(player: HansaPlayer, required: PrivilegeColor): boolean {
  return privilegeRank(getPlayerPrivilege(player)) >= privilegeRank(required);
}

export function getPlayerById(state: HansaState, playerId: string): HansaPlayer {
  const p = state.players.find((pl) => pl.id === playerId);
  if (!p) throw new Error(`Unknown player: ${playerId}`);
  return p;
}

export function getActivePlayer(state: HansaState): HansaPlayer {
  return state.players[state.activePlayerIndex];
}

export function getActingPlayerId(state: HansaState): string {
  if (state.pendingPrompt) {
    if (state.pendingPrompt.kind === 'displace-relocate') {
      return state.pendingPrompt.displacedPlayerId;
    }
    return state.pendingPrompt.playerId;
  }
  return state.players[state.activePlayerIndex].id;
}

export function getNextOpenOffice(
  state: HansaState,
  cityId: string
): { slotIndex: number; def: OfficeSlotDef } | null {
  const city = CITY_BY_ID[cityId];
  if (!city) return null;
  const defs = getCityOfficeDefs(city, state.mapVariant);
  const occupants = state.cityOffices[cityId] ?? [];
  for (let i = 0; i < defs.length; i++) {
    if (!occupants[i]) {
      return { slotIndex: i, def: defs[i] };
    }
  }
  return null;
}

export function isCityCompleted(state: HansaState, cityId: string): boolean {
  return getNextOpenOffice(state, cityId) === null;
}

/**
 * Whoever has the most offices in a city rules it, extra offices included. If two have the same number, the
 * office furthest to the right decides. Extra offices are left of the printed ones, each new one further left.
 */
export function getCityController(state: HansaState, cityId: string): string | null {
  const counts: Record<string, number> = {};
  const rightmost: Record<string, number> = {};
  (state.cityOffices[cityId] ?? []).forEach((office, idx) => {
    if (!office) return;
    counts[office.ownerId] = (counts[office.ownerId] ?? 0) + 1;
    rightmost[office.ownerId] = idx;
  });
  (state.cityAnnexes[cityId] ?? []).forEach((extra, idx) => {
    counts[extra.ownerId] = (counts[extra.ownerId] ?? 0) + 1;
    rightmost[extra.ownerId] ??= -1 - idx;
  });
  let ruler: string | null = null;
  for (const id of Object.keys(counts)) {
    if (ruler === null || counts[id] > counts[ruler] || (counts[id] === counts[ruler] && rightmost[id] > rightmost[ruler])) ruler = id;
  }
  return ruler;
}

export function playerHasOfficeInCity(
  state: HansaState,
  playerId: string,
  cityId: string
): boolean {
  const printed = state.cityOffices[cityId] ?? [];
  if (printed.some((o) => o?.ownerId === playerId)) return true;
  const annexes = state.cityAnnexes[cityId] ?? [];
  return annexes.some((a) => a.ownerId === playerId);
}

export function getPlayerOfficeCountInCity(
  state: HansaState,
  playerId: string,
  cityId: string
): number {
  const printed = (state.cityOffices[cityId] ?? []).filter((o) => o?.ownerId === playerId).length;
  const annexes = (state.cityAnnexes[cityId] ?? []).filter((a) => a.ownerId === playerId).length;
  return printed + annexes;
}

export function getPlayerTotalOffices(state: HansaState, playerId: string): number {
  let total = 0;
  for (const c of CITIES) {
    total += getPlayerOfficeCountInCity(state, playerId, c.id);
  }
  return total;
}

/**
 * The cities with an office of this player that hang together by roads, whether anybody has pieces on those or
 * not. The biggest network is the one with the most offices: two in the same city count twice.
 */
export function getLargestConnectedNetwork(state: HansaState, playerId: string): { size: number; offices: number; cityIds: string[] } {
  const own = new Set(CITIES.filter((c) => playerHasOfficeInCity(state, playerId, c.id)).map((c) => c.id));
  const seen = new Set<string>();
  let best = { size: 0, offices: 0, cityIds: [] as string[] };
  for (const start of own) {
    if (seen.has(start)) continue;
    seen.add(start);
    const cityIds = [start];
    for (const at of cityIds) {
      for (const road of ROUTES) {
        const next = road.from === at ? road.to : road.to === at ? road.from : null;
        if (!next || !own.has(next) || seen.has(next)) continue;
        seen.add(next);
        cityIds.push(next);
      }
    }
    const offices = cityIds.reduce((n, id) => n + getPlayerOfficeCountInCity(state, playerId, id), 0);
    if (offices > best.offices) best = { size: cityIds.length, offices, cityIds };
  }
  return best;
}

export function isEastWestConnected(state: HansaState, playerId: string): boolean {
  if (!playerHasOfficeInCity(state, playerId, 'arnheim')) return false;
  if (!playerHasOfficeInCity(state, playerId, 'stendal')) return false;
  const visited = new Set<string>(['arnheim']);
  const q = ['arnheim'];
  while (q.length > 0) {
    const cur = q.shift()!;
    if (cur === 'stendal') return true;
    for (const r of ROUTES) {
      let nb: string | null = null;
      if (r.from === cur) nb = r.to;
      else if (r.to === cur) nb = r.from;
      if (nb && !visited.has(nb) && playerHasOfficeInCity(state, playerId, nb)) {
        visited.add(nb);
        q.push(nb);
      }
    }
  }
  return false;
}

export function isRouteCompleteForPlayer(
  state: HansaState,
  routeId: string,
  playerId: string
): boolean {
  const slots = state.routeSpaces[routeId];
  if (!slots || slots.length === 0) return false;
  return slots.every((s) => s !== null && s.ownerId === playerId);
}

/**
 * Closest available routes (by BFS hop distance in the route-adjacency graph) with >= 1 empty space.
 * Official rule: displaced pieces must go onto empty spaces on adjacent routes; if all adjacent routes
 * are full, expand to the next closest ring of routes.
 */
export function getClosestRelocationRoutes(state: HansaState, originRouteId: string): string[] {
  const visited = new Set<string>([originRouteId]);
  let frontier = ADJACENT_ROUTES[originRouteId] ?? [];

  while (frontier.length > 0) {
    const withEmpty = frontier.filter((rid) =>
      (state.routeSpaces[rid] ?? []).some((slot) => slot === null)
    );
    if (withEmpty.length > 0) {
      return withEmpty;
    }
    const nextFrontier: string[] = [];
    for (const rid of frontier) {
      visited.add(rid);
    }
    for (const rid of frontier) {
      for (const nb of ADJACENT_ROUTES[rid] ?? []) {
        if (!visited.has(nb) && !nextFrontier.includes(nb)) {
          nextFrontier.push(nb);
        }
      }
    }
    frontier = nextFrontier;
  }

  // Extreme fallback if every other route on the entire map is completely full
  if ((state.routeSpaces[originRouteId] ?? []).some((s) => s === null)) {
    return [originRouteId];
  }
  return [];
}

/** A new marker goes on a road without a marker and without pieces, with a free office at one of its ends. */
export function getEligibleBonusPlacementRoutes(state: HansaState): string[] {
  const unmarked = ROUTES.filter((r) => !state.routeBonusMarkers[r.id]);
  const useful = unmarked.filter((r) => !isCityCompleted(state, r.from) || !isCityCompleted(state, r.to));
  const empty = useful.filter((r) => state.routeSpaces[r.id].every((piece) => !piece));
  // The rules do not say what happens when no road is like that. Somewhere it must go, or the turn never ends.
  return (empty.length ? empty : useful.length ? useful : unmarked).map((r) => r.id);
}

/** Markers that can still be drawn. For every one that was taken in this turn, one is spoken for. */
export const markersLeft = (state: HansaState): number => Math.max(0, state.bonusStack.length - state.pendingBonusReplacements);

/** One thing that a claimed road can bring. */
export interface ClaimChoice {
  kind: 'office' | 'extra-office' | 'upgrade' | 'coellen';
  cityId: string;
  ok: boolean;
  /** Why it is not possible. */
  reason?: string;
  /** What it needs: the color and the shape of the office. */
  privilege?: PrivilegeColor;
  /** The piece of this road that is used up. */
  pieceType?: PieceType;
  slotIndex?: number;
  track?: AbilityTrack;
  coellenIndex?: number;
  vp?: number;
}

/** An unused marker "Extra office". One that was taken with the road that is being claimed cannot be used for it. */
export function extraOfficeMarker(state: HansaState, player: HansaPlayer): BonusMarker | undefined {
  const { pendingPrompt } = state;
  const justTaken = pendingPrompt?.kind === 'claim-route-reward' ? pendingPrompt.claimedBonusMarker?.id : undefined;
  return player.bonusMarkers.find((m) => m.kind === 'extra-post' && !m.used && m.id !== justTaken);
}

/** Everything that this road offers, also what is not possible now, with the reason. */
export function getClaimRouteOptions(state: HansaState, playerId: string, routeId: string, routePieces: PieceType[]): ClaimChoice[] {
  const route = ROUTE_BY_ID[routeId];
  if (!route) return [];
  const player = getPlayerById(state, playerId);
  const needs = (privilege: PrivilegeColor, pieceType: PieceType): string | undefined => (
    !playerMeetsPrivilege(player, privilege) ? `You need the color ${PRIVILEGE_META[privilege].label}. Improve “${ABILITY_META.privilegium.name}” in ${ABILITY_META.privilegium.cityName}.`
    : !routePieces.includes(pieceType) ? `You need a ${pieceWord(pieceType)} on this road.`
    : undefined
  );
  const choices: ClaimChoice[] = [];

  for (const cityId of [route.from, route.to]) {
    const { upgradeTrack } = CITY_BY_ID[cityId];
    const open = getNextOpenOffice(state, cityId);
    const reason = open ? needs(open.def.privilege, open.def.pieceType) : `${cityName(cityId)} is full.`;
    choices.push({ kind: 'office', cityId, ok: !reason, reason, slotIndex: open?.slotIndex, privilege: open?.def.privilege, pieceType: open?.def.pieceType, vp: open?.def.firstOfficeVp });

    if (extraOfficeMarker(state, player)) {
      const free = !state.cityOffices[cityId][0];
      choices.push({
        kind: 'extra-office', cityId, ok: !free, reason: free ? `Somebody needs an office in ${cityName(cityId)} first.` : undefined,
        pieceType: routePieces.includes('trader') ? 'trader' : 'merchant',
      });
    }

    if (upgradeTrack) {
      const finished = player.desk[upgradeTrack] >= ABILITY_META[upgradeTrack].maxSteps;
      choices.push({ kind: 'upgrade', cityId, track: upgradeTrack, ok: !finished, reason: finished ? 'This skill is finished.' : undefined });
    }
  }

  if (routeId === 'coellen-warburg') {
    for (const place of state.coellenSlots) {
      const reason = place.occupantPlayerId ? `${getPlayerById(state, place.occupantPlayerId).name} has a disc here.` : needs(place.privilege, 'merchant');
      choices.push({ kind: 'coellen', cityId: 'coellen', coellenIndex: place.index, privilege: place.privilege, pieceType: 'merchant', vp: place.vp, ok: !reason, reason });
    }
  }
  return choices;
}

export function createInitialState(opts: {
  playerCount: 3 | 4 | 5;
  seed: number;
  seats: HansaSeatConfig[];
  mapVariant?: MapVariant;
}): HansaState {
  const mapVariant: MapVariant =
    opts.mapVariant ?? (opts.playerCount === 3 ? 'tight-3' : 'standard-4-5');

  const players: HansaPlayer[] = opts.seats.slice(0, opts.playerCount).map((seat, idx) => {
    const col = PLAYER_COLORS[seat.colorId];
    const supplyTraders = 5 + idx; // 1st=5, 2nd=6, 3rd=7, 4th=8, 5th=9
    const stockTraders = 11 - supplyTraders; // 1st=6, 2nd=5, 3rd=4, 4th=3, 5th=2
    return {
      id: `p${idx + 1}`,
      name: seat.name.trim() || `Player ${idx + 1}`,
      colorId: seat.colorId,
      colorHex: col.hex,
      ai: seat.ai,
      vp: 0,
      desk: {
        actions: 0,
        privilegium: 0,
        liber: 0,
        bursa: 0,
        clavis: 0,
      },
      supplyTraders,
      supplyMerchants: 1,
      stockTraders,
      stockMerchants: 0,
      bonusMarkers: [],
    };
  });

  // Shuffle 3 gold starting markers onto the 3 taverns
  const goldMarkers: BonusMarker[] = GOLD_STARTING_MARKERS.map((kind, i) => ({
    id: `bm-gold-${i + 1}`,
    kind,
    gold: true,
    used: false,
  }));
  const gShuf = shuffleWithSeed(goldMarkers, opts.seed ^ 0x51a7b3);

  const regularMarkers: BonusMarker[] = REGULAR_BONUS_MARKERS.map((kind, i) => ({
    id: `bm-reg-${i + 1}`,
    kind,
    gold: false,
    used: false,
  }));
  const rShuf = shuffleWithSeed(regularMarkers, gShuf.nextRngState ^ 0x9e3779b9);

  const cityOffices: Record<string, Array<null>> = {};
  const cityAnnexes: Record<string, []> = {};
  for (const c of CITIES) {
    const defs = getCityOfficeDefs(c, mapVariant);
    cityOffices[c.id] = defs.map(() => null);
    cityAnnexes[c.id] = [];
  }

  const routeSpaces: Record<string, Array<null>> = {};
  const routeBonusMarkers: Record<string, BonusMarker | null> = {};
  let goldIdx = 0;
  for (const r of ROUTES) {
    routeSpaces[r.id] = Array.from({ length: r.spaces }, () => null);
    if (r.tavern && goldIdx < gShuf.shuffled.length) {
      routeBonusMarkers[r.id] = gShuf.shuffled[goldIdx++];
    } else {
      routeBonusMarkers[r.id] = null;
    }
  }

  const coellenSlots = COELLEN_SPACES.map((cs) => ({
    index: cs.index,
    privilege: cs.privilege,
    vp: cs.vp,
    occupantPlayerId: null,
  }));

  const firstActions = getPlayerActionsMax(players[0]);

  return {
    seed: opts.seed,
    rngState: rShuf.nextRngState || 123456789,
    playerCount: opts.playerCount,
    mapVariant,
    phase: 'playing',
    endReason: null,
    turnNumber: 1,
    activePlayerIndex: 0,
    actionsRemaining: firstActions,
    actionsMaxThisTurn: firstActions,
    pendingBonusReplacements: 0,
    players,
    cityOffices,
    cityAnnexes,
    routeSpaces,
    routeBonusMarkers,
    bonusStack: rShuf.shuffled,
    coellenSlots,
    eastWestWinners: [],
    completedCitiesCount: 0,
    completedCityIds: [],
    pendingPrompt: null,
    lastCutscene: null,
    cutsceneCounter: 0,
    logCounter: 1,
    log: [
      {
        id: 1,
        turn: 1,
        text: `The game begins: 3 golden markers are on the map, ${rShuf.shuffled.length} more in the pile.`,
      },
    ],
    finalScores: null,
    winnerIds: [],
  };
}

function cloneState(state: HansaState): HansaState {
  return {
    ...state,
    players: state.players.map((p) => ({
      ...p,
      desk: { ...p.desk },
      bonusMarkers: p.bonusMarkers.map((b) => ({ ...b })),
    })),
    cityOffices: Object.fromEntries(
      Object.entries(state.cityOffices).map(([k, v]) => [k, v.map((o) => (o ? { ...o } : null))])
    ),
    cityAnnexes: Object.fromEntries(
      Object.entries(state.cityAnnexes).map(([k, v]) => [k, v.map((a) => ({ ...a }))])
    ),
    routeSpaces: Object.fromEntries(
      Object.entries(state.routeSpaces).map(([k, v]) => [k, v.map((s) => (s ? { ...s } : null))])
    ),
    routeBonusMarkers: Object.fromEntries(
      Object.entries(state.routeBonusMarkers).map(([k, v]) => [k, v ? { ...v } : null])
    ),
    bonusStack: state.bonusStack.map((b) => ({ ...b })),
    coellenSlots: state.coellenSlots.map((c) => ({ ...c })),
    eastWestWinners: [...state.eastWestWinners],
    completedCityIds: [...state.completedCityIds],
    pendingPrompt: JSON.parse(JSON.stringify(state.pendingPrompt)),
    log: [...state.log],
    winnerIds: [...state.winnerIds],
  };
}

/** `text` goes on after the name of the player: "put a cube on Stade–Hamburg." {them} and {their} stand for `target`. */
/** `player` did this. Things that only happened to them are `passive`: the computer that plays for them has not done those. */
function pushLog(st: HansaState, player: HansaPlayer | null, text: string, { target, passive }: { target?: HansaPlayer; passive?: boolean } = {}): void {
  const active = getActivePlayer(st);
  st.logCounter += 1;
  st.log.push({
    id: st.logCounter, turn: st.turnNumber, turnOf: active.standIn ? undefined : active.id, playerId: player?.id, who: player?.name,
    by: player?.standIn && !passive ? 'computer' : undefined, targetId: target?.id, text,
  });
  if (st.log.length > 180) st.log.splice(0, st.log.length - 180);
}

function emitCutscene(st: HansaState, event: Omit<HansaCutsceneEvent, 'id' | 'logId'>): void {
  st.cutsceneCounter += 1;
  st.lastCutscene = { ...event, id: st.cutsceneCounter, logId: st.logCounter };
}

const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;

function newPieceId(st: HansaState): string {
  st.pieceCounter = (st.pieceCounter ?? 0) + 1;
  return `piece-${st.pieceCounter}`;
}

function toSupply(player: HansaPlayer, piece: PieceType): void {
  if (piece === 'merchant') player.supplyMerchants += 1;
  else player.supplyTraders += 1;
}

function toStock(player: HansaPlayer, piece: PieceType): void {
  if (piece === 'merchant') player.stockMerchants += 1;
  else player.stockTraders += 1;
}

export function computeFinalScores(state: HansaState): FinalScoreBreakdown[] {
  const results = state.players.map((p): FinalScoreBreakdown => {
    const inGameVp = p.vp;
    const maxedTracksVp = (['actions', 'privilegium', 'liber', 'bursa'] as const)
      .filter((track) => p.desk[track] >= ABILITY_META[track].maxSteps).length * FINISHED_SKILL_VP;
    const bonusMarkerCount = p.bonusMarkers.length;
    const bonusMarkersVp = scoreBonusMarkersCount(bonusMarkerCount);
    const coellenVp = state.coellenSlots.filter((cs) => cs.occupantPlayerId === p.id).reduce((n, cs) => n + cs.vp, 0);
    const controlledCitiesCount = CITIES.filter((c) => getCityController(state, c.id) === p.id).length;
    const controlledCitiesVp = controlledCitiesCount * 2;
    const network = getLargestConnectedNetwork(state, p.id);
    const clavisMultiplier = getPlayerClavisMultiplier(p);
    const largestNetworkVp = network.offices * clavisMultiplier;
    return {
      playerId: p.id,
      inGameVp,
      maxedTracksVp,
      bonusMarkersVp,
      coellenVp,
      controlledCitiesCount,
      controlledCitiesVp,
      largestNetworkCities: network.size,
      largestNetworkOffices: network.offices,
      clavisMultiplier,
      largestNetworkVp,
      totalVp: inGameVp + maxedTracksVp + bonusMarkersVp + coellenVp + controlledCitiesVp + largestNetworkVp,
      totalOffices: getPlayerTotalOffices(state, p.id),
      bonusMarkerCount,
    };
  });
  // After a tie, whoever has improved Actions less is ahead, and then whoever has more points from connected offices.
  const actionSteps = (s: FinalScoreBreakdown) => getPlayerById(state, s.playerId).desk.actions;
  return results.sort((a, b) => b.totalVp - a.totalVp || actionSteps(a) - actionSteps(b) || b.largestNetworkVp - a.largestNetworkVp);
}

function finalizeGame(st: HansaState, kind: EndKind): void {
  st.phase = 'game-over';
  st.endKind = kind;
  st.endAfterClaim = undefined;
  st.endReason = kind === 'points' ? `${listNames(st.players.filter((p) => p.vp >= TARGET_VP_END).map((p) => p.name))} reached ${TARGET_VP_END} points.`
    : kind === 'cities' ? `${TARGET_COMPLETED_CITIES} cities are full.`
    : 'No marker is left in the pile.';
  st.pendingPrompt = null;
  st.actionsRemaining = 0;
  const scores = computeFinalScores(st);
  const [top] = scores;
  const actionSteps = (id: string) => getPlayerById(st, id).desk.actions;
  st.finalScores = scores;
  st.winnerIds = scores
    .filter((s) => s.totalVp === top.totalVp && actionSteps(s.playerId) === actionSteps(top.playerId) && s.largestNetworkVp === top.largestNetworkVp)
    .map((s) => s.playerId);
  pushLog(st, null, `The game is over. ${st.endReason}`);
}

/** Points come only while a road is claimed. The one that ends the game is finished first. */
function givePoints(st: HansaState, player: HansaPlayer, points: number, why: string): void {
  player.vp += points;
  pushLog(st, player, `got ${plural(points, 'point')} ${why}.`, { passive: true });
  if (player.vp >= TARGET_VP_END) st.endAfterClaim ??= 'points';
}

/** The first three who link Arnheim and Stendal with their offices get a reward. */
function linkEastWest(st: HansaState, player: HansaPlayer): number {
  const reward = EAST_WEST_BONUSES[st.eastWestWinners.length];
  if (!reward || st.eastWestWinners.includes(player.id) || !isEastWestConnected(st, player.id)) return 0;
  st.eastWestWinners.push(player.id);
  givePoints(st, player, reward, 'for linking Arnheim and Stendal');
  return reward;
}

/** The freed piece goes to the player's own supply. What is better now counts at once, also a new action. */
function improveSkill(st: HansaState, player: HansaPlayer, track: AbilityTrack): void {
  const { name, maxSteps, pieceTypeOnDesk } = ABILITY_META[track];
  if (player.desk[track] >= maxSteps) throw new Error(`“${name}” is finished.`);
  const actions = getPlayerActionsMax(player);
  player.desk[track] += 1;
  toSupply(player, pieceTypeOnDesk);
  const more = getPlayerActionsMax(player) - actions;
  st.actionsRemaining += more;
  st.actionsMaxThisTurn += more;
  const level = player.desk[track];
  const same = skillValue(track, level) === skillValue(track, level - 1);
  pushLog(st, player, `improved “${name}”: ${same ? `still ${skillValue(track, level)}, but the next step brings more` : `now ${skillWords(track, level)}`}.`);
}

function advanceTurn(st: HansaState): void {
  const active = getActivePlayer(st);
  if (st.pendingBonusReplacements > 0) {
    const needed = st.pendingBonusReplacements;
    st.pendingBonusReplacements = 0;
    // Only in matches from before the claim itself ended the game.
    if (st.bonusStack.length < needed) return finalizeGame(st, 'markers');
    st.pendingPrompt = { kind: 'place-replacement-bonus', playerId: active.id, markersToPlace: st.bonusStack.splice(0, needed) };
    return;
  }
  st.activePlayerIndex = (st.activePlayerIndex + 1) % st.players.length;
  if (st.activePlayerIndex === 0) st.turnNumber += 1;
  st.actionsRemaining = getPlayerActionsMax(getActivePlayer(st));
  st.actionsMaxThisTurn = st.actionsRemaining;
}

/** Lifts all the pieces first, so that they can also change places with each other. */
function movePieces(st: HansaState, moves: readonly MovePieceStep[], mayMove: (piece: PlacedPiece) => boolean, refusal: string): PlacedPiece[] {
  const lifted = moves.map(({ fromRouteId, fromSlotIndex }) => {
    const piece = st.routeSpaces[fromRouteId]?.[fromSlotIndex];
    if (!piece || !mayMove(piece)) throw new Error(refusal);
    st.routeSpaces[fromRouteId][fromSlotIndex] = null;
    return piece;
  });
  moves.forEach(({ toRouteId, toSlotIndex }, i) => {
    freeHouse(st, toRouteId, toSlotIndex)[toSlotIndex] = lifted[i];
  });
  return lifted;
}

/** The houses of a road, if this one is free. */
function freeHouse(st: HansaState, routeId: string, slotIndex: number): (PlacedPiece | null)[] {
  const houses = st.routeSpaces[routeId];
  if (!houses || !(slotIndex in houses)) throw new Error('There is no such house.');
  if (houses[slotIndex]) throw new Error('That house is taken.');
  return houses;
}

const roadsOf = (moves: readonly MovePieceStep[]): string => listNames([...new Set(moves.map((m) => roadName(m.toRouteId)))]);

/** What came from the stock goes back there, and what came from the supply into the supply. */
function returnFreePieces(st: HansaState): void {
  const prompt = st.pendingPrompt;
  if (prompt?.kind !== 'displace-relocate') return;
  const player = getPlayerById(st, prompt.displacedPlayerId);
  const own = prompt.remainingPieces.length - (prompt.fromSupply ?? 0);
  prompt.remainingPieces.forEach((piece, i) => (i < own ? toStock : toSupply)(player, piece));
  st.pendingPrompt = null;
}

/** Free pieces for somebody who is pushed out: from the stock, or from the own supply when the stock is empty. */
function takeFreePieces(player: HansaPlayer, most: number): { pieces: PieceType[]; fromSupply: number } {
  const pieces: PieceType[] = [];
  let fromSupply = 0;
  while (pieces.length < most) {
    if (player.stockTraders > 0) { player.stockTraders -= 1; pieces.push('trader'); }
    else if (player.stockMerchants > 0) { player.stockMerchants -= 1; pieces.push('merchant'); }
    else if (player.supplyTraders > 0) { player.supplyTraders -= 1; pieces.push('trader'); fromSupply += 1; }
    else if (player.supplyMerchants > 0) { player.supplyMerchants -= 1; pieces.push('merchant'); fromSupply += 1; }
    else break;
  }
  return { pieces, fromSupply };
}

function resolvePrompt(st: HansaState, action: HansaAction): HansaState {
  const prompt = st.pendingPrompt!;

  if (prompt.kind === 'displace-relocate') {
    const player = getPlayerById(st, prompt.displacedPlayerId);
    if ((action.type !== 'resolve-displace-relocate' && action.type !== 'decline-free-pieces') || action.playerId !== player.id) {
      throw new Error(`First ${player.name} puts the pushed piece on another road.`);
    }
    if (action.type === 'decline-free-pieces') {
      if (prompt.pushedWaits !== false) throw new Error('The pushed piece needs a new place.');
      returnFreePieces(st);
      return st;
    }
    if (!prompt.allowedRouteIds.includes(action.routeId)) throw new Error('It must go to one of the closest roads with a free house.');
    const houses = freeHouse(st, action.routeId, action.slotIndex);
    const pieceType = prompt.remainingPieces.shift()!;
    houses[action.slotIndex] = { ownerId: player.id, pieceType, id: prompt.remainingIds?.shift() ?? newPieceId(st) };
    pushLog(st, player, `put ${prompt.pushedWaits === false ? 'a free' : 'the pushed'} ${pieceWord(pieceType)} on ${roadName(action.routeId)}.`);
    prompt.pushedWaits = false;
    prompt.fromSupply = Math.min(prompt.fromSupply ?? 0, prompt.remainingPieces.length);
    prompt.allowedRouteIds = getClosestRelocationRoutes(st, prompt.originRouteId);
    if (prompt.remainingPieces.length === 0) st.pendingPrompt = null;
    else if (prompt.allowedRouteIds.length === 0) returnFreePieces(st);
    return st;
  }

  const player = getPlayerById(st, prompt.playerId);
  if (prompt.kind === 'place-replacement-bonus') {
    if (action.type !== 'resolve-place-bonus' || action.playerId !== player.id) throw new Error(`First ${player.name} puts a new marker on the map.`);
    if (!getEligibleBonusPlacementRoutes(st).includes(action.routeId)) {
      throw new Error('A new marker goes on an empty road without a marker, next to a city with a free office.');
    }
    const marker = prompt.markersToPlace.shift()!;
    st.routeBonusMarkers[action.routeId] = marker;
    pushLog(st, player, `put a new marker, “${BONUS_MARKER_META[marker.kind].title}”, on ${roadName(action.routeId)}.`);
    if (prompt.markersToPlace.length === 0) {
      st.pendingPrompt = null;
      advanceTurn(st);
    }
    return st;
  }

  if (action.type !== 'resolve-claim-route' || action.playerId !== player.id) throw new Error(`First ${player.name} chooses what the claimed road brings.`);
  return finishClaim(st, player, action.choice);
}

function finishClaim(st: HansaState, player: HansaPlayer, choice: Extract<HansaAction, { type: 'resolve-claim-route' }>['choice']): HansaState {
  const prompt = st.pendingPrompt;
  if (prompt?.kind !== 'claim-route-reward') return st;
  const { routeId, routePieces, routePieceIds = [] } = prompt;
  const picked = choice.kind === 'none' ? null : getClaimRouteOptions(st, player.id, routeId, routePieces).find((o) => (
    o.kind === choice.kind && (choice.kind === 'coellen' ? o.coellenIndex === choice.coellenIndex : o.cityId === choice.cityId && (choice.kind !== 'upgrade' || o.track === choice.track))
  ));
  if (picked === undefined) throw new Error('This road does not offer that.');
  if (picked && !picked.ok) throw new Error(picked.reason);

  const pieces = routePieces.map((pieceType, i): PlacedPiece => ({ ownerId: player.id, pieceType, id: routePieceIds[i] ?? newPieceId(st) }));
  // The houses are in order, from the first city of the road to the second one: the closest piece moves in.
  if (picked?.cityId === ROUTE_BY_ID[routeId].to) pieces.reverse();
  const take = (pieceType: PieceType): PlacedPiece => pieces.splice(pieces.findIndex((p) => p.pieceType === pieceType), 1)[0];
  let reward: ClaimReward = { kind: 'none' };
  let link = 0;

  if (picked?.kind === 'office' || picked?.kind === 'extra-office') {
    const { kind, cityId } = picked;
    const pieceType = picked.pieceType!;
    const before = getCityController(st, cityId);
    if (kind === 'office') st.cityOffices[cityId][picked.slotIndex!] = take(pieceType);
    else {
      const marker = extraOfficeMarker(st, player)!;
      marker.used = true;
      st.cityAnnexes[cityId].push({ ...take(pieceType), markerId: marker.id });
    }
    pushLog(st, player, `opened an ${kind === 'office' ? '' : 'extra '}office in ${cityName(cityId)}.`);
    const coin = kind === 'office' ? picked.vp : undefined;
    if (coin) givePoints(st, player, coin, `for the gold coin in ${cityName(cityId)}`);
    const full = isCityCompleted(st, cityId) && !st.completedCityIds.includes(cityId);
    if (full) {
      st.completedCityIds.push(cityId);
      st.completedCitiesCount = st.completedCityIds.length;
      pushLog(st, null, `${cityName(cityId)} is full: ${st.completedCitiesCount} of ${TARGET_COMPLETED_CITIES} full cities.`);
      if (st.completedCitiesCount >= TARGET_COMPLETED_CITIES) st.endAfterClaim ??= 'cities';
    }
    reward = { kind, cityId, pieceType, coin, full, rulesNow: before !== player.id && getCityController(st, cityId) === player.id };
    link = linkEastWest(st, player);
  } else if (picked?.kind === 'upgrade') {
    improveSkill(st, player, picked.track!);
    reward = { kind: 'upgrade', cityId: picked.cityId, track: picked.track!, level: player.desk[picked.track!] };
  } else if (picked?.kind === 'coellen') {
    const place = st.coellenSlots[picked.coellenIndex!];
    place.occupantPlayerId = player.id;
    place.pieceId = take('merchant').id;
    pushLog(st, player, `put a disc in Coellen: ${place.vp} points at the end.`);
    reward = { kind: 'coellen', vp: place.vp, pieceType: 'merchant' };
  } else {
    pushLog(st, player, 'took no office and no skill.');
  }

  for (const { pieceType } of pieces) toStock(player, pieceType);
  st.pendingPrompt = null;
  if (st.endAfterClaim) finalizeGame(st, st.endAfterClaim);
  else {
    emitCutscene(st, {
      kind: link ? 'east-west' : reward.kind === 'coellen' ? 'coellen' : 'route-claimed',
      actorPlayerId: player.id,
      routeId,
      cityId: picked?.cityId,
      vpDelta: link || (reward.kind === 'coellen' ? reward.vp : undefined),
      reward,
      marker: prompt.claimedBonusMarker?.kind,
      rulers: prompt.rulers,
    });
  }
  return st;
}

function playMarker(st: HansaState, active: HansaPlayer, action: Extract<HansaAction, { type: 'use-bonus-marker' }>): HansaState {
  const marker = active.bonusMarkers.find((m) => m.id === action.markerId && !m.used);
  if (!marker) throw new Error('You do not have this marker, or it is used.');
  marker.used = true;
  const { title } = BONUS_MARKER_META[marker.kind];
  switch (marker.kind) {
    case 'actions-3':
    case 'actions-4': {
      const more = marker.kind === 'actions-3' ? 3 : 4;
      st.actionsRemaining += more;
      st.actionsMaxThisTurn += more;
      pushLog(st, active, `used the marker “${title}”.`);
      return st;
    }
    case 'develop':
      if (!action.upgradeTrack) throw new Error('Choose a skill.');
      pushLog(st, active, `used the marker “${title}”.`);
      improveSkill(st, active, action.upgradeTrack);
      return st;
    case 'extra-post':
      throw new Error(BONUS_MARKER_META['extra-post'].text);
    case 'exchange-offices': {
      const { cityId = '', swapLeftIndex: left = -1 } = action;
      const offices = st.cityOffices[cityId] ?? [];
      const [a, b] = [offices[left], offices[left + 1]];
      if (!a || !b) throw new Error('Choose two offices next to each other.');
      if (a.ownerId !== active.id && b.ownerId !== active.id) throw new Error('One of the two offices must be yours.');
      const before = getCityController(st, cityId);
      offices[left] = b;
      offices[left + 1] = a;
      const other = getPlayerById(st, a.ownerId === active.id ? b.ownerId : a.ownerId);
      const rules = before !== active.id && getCityController(st, cityId) === active.id;
      pushLog(st, active, `${other === active ? 'swapped two offices' : 'swapped offices with {them}'} in ${cityName(cityId)}${rules ? ', to rule the city' : ''}.`, { target: other });
      return st;
    }
    case 'move-3': {
      const moves = action.opponentMoves ?? [];
      if (moves.length === 0 || moves.length > 3) throw new Error('Choose 1 to 3 pieces of the others.');
      const moved = movePieces(st, moves, (piece) => piece.ownerId !== active.id, 'This marker moves the pieces of the others.');
      const owners = [...new Set(moved.map((piece) => piece.ownerId))];
      const what = owners.length > 1 ? `${moved.length} pieces of the others` : moved.length > 1 ? `${moved.length} of {their} pieces` : `{their} ${pieceWord(moved[0].pieceType)}`;
      pushLog(st, active, `moved ${what} to ${roadsOf(moves)}.`, { target: owners.length > 1 ? undefined : getPlayerById(st, owners[0]) });
      return st;
    }
  }
}

/** Somebody goes and the computer plays for them, or somebody plays instead of the computer. */
function changeSeat(prev: HansaState, action: Extract<HansaAction, { type: 'stand-in' | 'take-over' }>): HansaState {
  const st = cloneState(prev);
  const seat = st.players.find((p) => p.id === action.playerId);
  if (action.type === 'take-over') {
    if (!seat?.ai) return prev;
    const before = seat.name;
    const others = st.players.filter((p) => p !== seat).map((p) => p.name);
    seat.name = distinctNames([...others, action.name.trim() || before]).pop()!;
    seat.ai = false;
    seat.standIn = undefined;
    pushLog(st, seat, `took over from ${before}.`, { passive: true });
    return st;
  }
  if (!seat || (action.on ? seat.ai : !seat.standIn)) return prev;
  seat.ai = action.on;
  seat.standIn = action.on || undefined;
  pushLog(st, seat, action.on ? 'went away. The computer took over.' : 'came back to the table.', { passive: true });
  return st;
}

export function applyAction(state: HansaState, action: HansaAction): HansaState {
  if (state.phase === 'game-over') throw new Error('The game is over.');
  if (action.type === 'stand-in' || action.type === 'take-over') return changeSeat(state, action);
  const st = cloneState(state);
  if (st.pendingPrompt) return resolvePrompt(st, action);

  const active = getActivePlayer(st);
  if (action.playerId !== active.id) throw new Error(`It is ${active.name}’s turn.`);
  if (action.type === 'end-turn') {
    advanceTurn(st);
    return st;
  }
  if (action.type === 'use-bonus-marker') return playMarker(st, active, action);
  if (st.actionsRemaining < 1) throw new Error('You have no actions left in this turn.');

  switch (action.type) {
    case 'place-tradesman': {
      const { routeId, slotIndex, pieceType } = action;
      const houses = freeHouse(st, routeId, slotIndex);
      if ((pieceType === 'merchant' ? active.supplyMerchants : active.supplyTraders) < 1) throw new Error(`You have no ${pieceWord(pieceType)} to place.`);
      if (pieceType === 'merchant') active.supplyMerchants -= 1;
      else active.supplyTraders -= 1;
      houses[slotIndex] = { ownerId: active.id, pieceType, id: newPieceId(st) };
      pushLog(st, active, `put a ${pieceWord(pieceType)} on ${roadName(routeId)}.`);
      break;
    }

    case 'displace-tradesman': {
      const { routeId, slotIndex, myPieceType, paymentTraders, paymentMerchants } = action;
      const houses = st.routeSpaces[routeId];
      const victim = houses?.[slotIndex];
      if (!victim) throw new Error('Nobody is there.');
      if (victim.ownerId === active.id) throw new Error('This piece is yours.');
      const price = victim.pieceType === 'merchant' ? 2 : 1;
      if (paymentTraders < 0 || paymentMerchants < 0 || paymentTraders + paymentMerchants !== price) {
        throw new Error(`Pushing out a ${pieceWord(victim.pieceType)} costs ${plural(price, 'more piece')}.`);
      }
      const cubes = paymentTraders + (myPieceType === 'trader' ? 1 : 0);
      const discs = paymentMerchants + (myPieceType === 'merchant' ? 1 : 0);
      if (active.supplyTraders < cubes || active.supplyMerchants < discs) throw new Error('You do not have enough pieces for that.');
      active.supplyTraders -= cubes;
      active.supplyMerchants -= discs;
      active.stockTraders += paymentTraders;
      active.stockMerchants += paymentMerchants;
      houses[slotIndex] = { ownerId: active.id, pieceType: myPieceType, id: newPieceId(st) };

      const pushed = getPlayerById(st, victim.ownerId);
      const { pieces, fromSupply } = takeFreePieces(pushed, price);
      pushLog(st, active, `pushed {their} ${pieceWord(victim.pieceType)} off ${roadName(routeId)}.`, { target: pushed });
      emitCutscene(st, {
        kind: 'displaced', actorPlayerId: active.id, targetPlayerId: pushed.id, routeId, pushed: victim.pieceType, free: pieces.length,
      });
      const allowedRouteIds = getClosestRelocationRoutes(st, routeId);
      st.pendingPrompt = {
        kind: 'displace-relocate',
        displacedPlayerId: pushed.id,
        displacerPlayerId: active.id,
        originRouteId: routeId,
        originSlotIndex: slotIndex,
        remainingPieces: [victim.pieceType, ...pieces],
        remainingIds: [victim.id ?? newPieceId(st), ...pieces.map(() => newPieceId(st))],
        fromSupply,
        pushedWaits: true,
        allowedRouteIds,
      };
      if (allowedRouteIds.length === 0) returnFreePieces(st);
      break;
    }

    case 'move-tradesmen': {
      const most = getPlayerLiberMax(active);
      if (action.moves.length === 0 || action.moves.length > most) throw new Error(`You may move 1 to ${most} pieces.`);
      const moved = movePieces(st, action.moves, (piece) => piece.ownerId === active.id, 'You can only move your own pieces.');
      pushLog(st, active, `moved ${moved.length === 1 ? `a ${pieceWord(moved[0].pieceType)}` : `${moved.length} pieces`} to ${roadsOf(action.moves)}.`);
      break;
    }

    case 'income': {
      const { traders, merchants } = action;
      const most = getPlayerBursaMax(active);
      if (traders < 0 || merchants < 0 || traders + merchants < 1) throw new Error('Take at least one piece.');
      if (traders + merchants > most) throw new Error(`You may take ${most} pieces with one Income.`);
      if (traders > active.stockTraders || merchants > active.stockMerchants) throw new Error('There are not so many in your stock.');
      active.stockTraders -= traders;
      active.stockMerchants -= merchants;
      active.supplyTraders += traders;
      active.supplyMerchants += merchants;
      pushLog(st, active, `took ${listNames([traders && plural(traders, 'cube'), merchants && plural(merchants, 'disc')].filter((x) => typeof x === 'string'))} with Income.`);
      break;
    }

    case 'claim-route': {
      const { routeId } = action;
      if (!isRouteCompleteForPlayer(st, routeId, active.id)) throw new Error('A road is yours when your pieces are in all of its houses.');
      const pieces = st.routeSpaces[routeId].map((piece) => piece!);
      st.routeSpaces[routeId] = pieces.map(() => null);
      pushLog(st, active, `claimed ${roadName(routeId)}.`);

      const rulers: { playerId: string; cityId: string }[] = [];
      for (const cityId of [ROUTE_BY_ID[routeId].from, ROUTE_BY_ID[routeId].to]) {
        const ruler = getCityController(st, cityId);
        if (!ruler) continue;
        rulers.push({ playerId: ruler, cityId });
        givePoints(st, getPlayerById(st, ruler), 1, `for ruling ${cityName(cityId)}`);
      }

      const marker = st.routeBonusMarkers[routeId];
      if (marker) {
        // A new one has to be drawn for it. If there is none, the game ends with this claim.
        if (markersLeft(st) === 0) st.endAfterClaim ??= 'markers';
        st.routeBonusMarkers[routeId] = null;
        active.bonusMarkers.push({ ...marker, used: false });
        st.pendingBonusReplacements += 1;
        pushLog(st, active, `took the marker “${BONUS_MARKER_META[marker.kind].title}”.`);
      }

      st.pendingPrompt = {
        kind: 'claim-route-reward',
        playerId: active.id,
        routeId,
        routePieces: pieces.map((piece) => piece.pieceType),
        routePieceIds: pieces.map((piece) => piece.id ?? newPieceId(st)),
        claimedBonusMarker: marker ? { ...marker } : null,
        rulers,
      };
      break;
    }

    default:
      throw new Error('That is not possible now.');
  }
  st.actionsRemaining -= 1;
  return st;
}
