import { createSeededRng } from '../../hub/random';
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
  getCityOfficeDefs,
  scoreBonusMarkersCount,
} from './data';
import type {
  AbilityTrack,
  BonusMarker,
  FinalScoreBreakdown,
  HansaAction,
  HansaCutsceneEvent,
  HansaLogEntry,
  HansaPlayer,
  HansaSeatConfig,
  HansaState,
  MapVariant,
  OfficeSlotDef,
  PieceType,
  PrivilegeColor,
} from './types';

function nextRng(state: HansaState): { val: number; nextRngState: number } {
  const s = (Math.imul(state.rngState, 1664525) + 1013904223) >>> 0;
  return { val: s / 0x100000000, nextRngState: s };
}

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
 * Official Hansa Teutonica City Control:
 * Player with the MOST total offices (printed + annexes) controls the city.
 * Tiebreaker: player occupying the RIGHTMOST printed office space (or latest annex if tied with annexes).
 */
export function getCityController(state: HansaState, cityId: string): string | null {
  const printed = state.cityOffices[cityId] ?? [];
  const annexes = state.cityAnnexes[cityId] ?? [];
  const counts: Record<string, number> = {};
  const rightmostRank: Record<string, number> = {};

  printed.forEach((occ, idx) => {
    if (!occ) return;
    counts[occ.ownerId] = (counts[occ.ownerId] ?? 0) + 1;
    // Printed slots have positive indices 0..3; higher index = further right
    rightmostRank[occ.ownerId] = idx + 1;
  });

  annexes.forEach((anx, idx) => {
    counts[anx.ownerId] = (counts[anx.ownerId] ?? 0) + 1;
    // Annexes sit outside the city to the right of printed offices (or tiebreak below printed if needed,
    // official rule: annex is placed outside the city; printed rightmost wins over annex, or rightmost among annexes)
    if (rightmostRank[anx.ownerId] === undefined) {
      rightmostRank[anx.ownerId] = -100 + idx;
    }
  });

  let bestPlayer: string | null = null;
  let bestCount = 0;
  let bestRank = -9999;

  for (const pid of Object.keys(counts)) {
    const c = counts[pid];
    const r = rightmostRank[pid] ?? -9999;
    if (c > bestCount || (c === bestCount && r > bestRank)) {
      bestCount = c;
      bestRank = r;
      bestPlayer = pid;
    }
  }
  return bestPlayer;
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
 * Largest connected component of cities in which playerId has >= 1 office.
 * Connection is along map routes (routes do NOT need pieces on them).
 */
export function getLargestConnectedNetwork(
  state: HansaState,
  playerId: string
): { size: number; cityIds: string[] } {
  const ownedCities = new Set<string>();
  for (const c of CITIES) {
    if (playerHasOfficeInCity(state, playerId, c.id)) {
      ownedCities.add(c.id);
    }
  }
  if (ownedCities.size === 0) return { size: 0, cityIds: [] };

  const visited = new Set<string>();
  let best: string[] = [];

  for (const startId of ownedCities) {
    if (visited.has(startId)) continue;
    const comp: string[] = [];
    const q: string[] = [startId];
    visited.add(startId);
    while (q.length > 0) {
      const cur = q.shift()!;
      comp.push(cur);
      for (const r of ROUTES) {
        let nb: string | null = null;
        if (r.from === cur) nb = r.to;
        else if (r.to === cur) nb = r.from;
        if (nb && ownedCities.has(nb) && !visited.has(nb)) {
          visited.add(nb);
          q.push(nb);
        }
      }
    }
    if (comp.length > best.length) {
      best = comp;
    }
  }
  return { size: best.length, cityIds: best };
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

export function getEligibleBonusPlacementRoutes(state: HansaState): string[] {
  const preferred = ROUTES.filter((r) => {
    if (state.routeBonusMarkers[r.id]) return false;
    const bothComplete = isCityCompleted(state, r.from) && isCityCompleted(state, r.to);
    return !bothComplete;
  }).map((r) => r.id);

  if (preferred.length > 0) return preferred;
  return ROUTES.filter((r) => !state.routeBonusMarkers[r.id]).map((r) => r.id);
}

export interface ClaimRouteOption {
  kind: 'office' | 'upgrade' | 'coellen';
  cityId: string;
  label: string;
  subtitle: string;
  ok: boolean;
  reason?: string;
  track?: AbilityTrack;
  coellenIndex?: number;
  privilege?: PrivilegeColor;
  pieceType?: PieceType;
  vp?: number;
}

export function getClaimRouteOptions(
  state: HansaState,
  playerId: string,
  routeId: string,
  routePieces: PieceType[]
): ClaimRouteOption[] {
  const route = ROUTE_BY_ID[routeId];
  const player = getPlayerById(state, playerId);
  if (!route) return [];

  const hasTrader = routePieces.includes('trader');
  const hasMerchant = routePieces.includes('merchant');
  const options: ClaimRouteOption[] = [];

  for (const cid of [route.from, route.to]) {
    const city = CITY_BY_ID[cid];
    if (!city) continue;
    const open = getNextOpenOffice(state, cid);
    if (open) {
      const privOk = playerMeetsPrivilege(player, open.def.privilege);
      const pieceOk = open.def.pieceType === 'trader' ? hasTrader : hasMerchant;
      const ok = privOk && pieceOk;
      let reason: string | undefined;
      if (!privOk) {
        reason = `Requires ${PRIVILEGE_META[open.def.privilege].label} Privilege (you have ${PRIVILEGE_META[getPlayerPrivilege(player)].label})`;
      } else if (!pieceOk) {
        reason =
          open.def.pieceType === 'merchant'
            ? 'Requires a Merchant (disc) on this route'
            : 'Requires a Trader (cube) on this route';
      }
      options.push({
        kind: 'office',
        cityId: cid,
        label: `Establish Office in ${city.name}`,
        subtitle: `Slot ${open.slotIndex + 1} · ${PRIVILEGE_META[open.def.privilege].label} ${
          open.def.pieceType === 'merchant' ? 'Merchant (Disc)' : 'Trader (Cube)'
        }${open.def.firstOfficeVp ? ` · +${open.def.firstOfficeVp} PP` : ''}`,
        ok,
        reason,
        privilege: open.def.privilege,
        pieceType: open.def.pieceType,
      });
    } else {
      options.push({
        kind: 'office',
        cityId: cid,
        label: `Establish Office in ${city.name}`,
        subtitle: 'All printed offices are filled',
        ok: false,
        reason: `${city.name} is already completed`,
      });
    }

    if (city.upgradeTrack) {
      const track = city.upgradeTrack;
      const meta = ABILITY_META[track];
      const curLevel = player.desk[track];
      const maxed = curLevel >= meta.maxSteps;
      options.push({
        kind: 'upgrade',
        cityId: cid,
        track,
        label: `Develop ${meta.name} (${city.name})`,
        subtitle: maxed
          ? 'Track already fully developed'
          : `Step ${curLevel + 1}/${meta.maxSteps} · Releases 1 ${
              meta.pieceTypeOnDesk === 'merchant' ? 'Merchant disc' : 'Trader cube'
            } to Stock`,
        ok: !maxed,
        reason: maxed ? `${meta.name} is already maxed` : undefined,
      });
    }
  }

  // Coellen Special Merchant Table (only when claiming Coellen - Warburg!)
  if (routeId === 'coellen-warburg') {
    for (const cs of state.coellenSlots) {
      const privOk = playerMeetsPrivilege(player, cs.privilege);
      const vacant = cs.occupantPlayerId === null;
      const ok = vacant && hasMerchant && privOk;
      let reason: string | undefined;
      if (!vacant) {
        const occ = getPlayerById(state, cs.occupantPlayerId!);
        reason = `Occupied by ${occ.name}`;
      } else if (!hasMerchant) {
        reason = 'Requires a Merchant (disc) on Coellen–Warburg';
      } else if (!privOk) {
        reason = `Requires ${PRIVILEGE_META[cs.privilege].label} Privilege`;
      }
      options.push({
        kind: 'coellen',
        cityId: 'coellen',
        coellenIndex: cs.index,
        privilege: cs.privilege,
        pieceType: 'merchant',
        vp: cs.vp,
        label: `Coellen Special Niche (${cs.vp} PP)`,
        subtitle: `${PRIVILEGE_META[cs.privilege].label} Privilege · Places 1 Merchant disc permanently for ${cs.vp} PP at game end`,
        ok,
        reason,
      });
    }
  }

  return options;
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
      name: seat.name.trim() || col.defaultName,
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
        text: `Hansa Teutonica: Big Box begins (${opts.playerCount} players · ${
          mapVariant === 'tight-3' ? '3-Player Map' : '4–5 Player Map'
        }). 3 Gold Bonus Markers placed on the Taverns; ${rShuf.shuffled.length} markers in the stack.`,
        tone: 'system',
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
    pendingPrompt: state.pendingPrompt
      ? state.pendingPrompt.kind === 'displace-relocate'
        ? {
            ...state.pendingPrompt,
            remainingPieces: [...state.pendingPrompt.remainingPieces],
            allowedRouteIds: [...state.pendingPrompt.allowedRouteIds],
          }
        : state.pendingPrompt.kind === 'claim-route-reward'
        ? {
            ...state.pendingPrompt,
            routePieces: [...state.pendingPrompt.routePieces],
            claimedBonusMarker: state.pendingPrompt.claimedBonusMarker
              ? { ...state.pendingPrompt.claimedBonusMarker }
              : null,
          }
        : {
            ...state.pendingPrompt,
            markersToPlace: state.pendingPrompt.markersToPlace.map((m) => ({ ...m })),
          }
      : null,
    log: [...state.log],
    winnerIds: [...state.winnerIds],
  };
}

function pushLog(
  st: HansaState,
  text: string,
  playerId?: string,
  tone: HansaLogEntry['tone'] = 'info'
): void {
  st.logCounter += 1;
  st.log.push({ id: st.logCounter, turn: st.turnNumber, playerId, text, tone });
  if (st.log.length > 180) {
    st.log.splice(0, st.log.length - 180);
  }
}

function emitCutscene(st: HansaState, event: Omit<HansaCutsceneEvent, 'id'>): void {
  st.cutsceneCounter += 1;
  st.lastCutscene = { ...event, id: st.cutsceneCounter };
}

export function computeFinalScores(state: HansaState): FinalScoreBreakdown[] {
  const results: FinalScoreBreakdown[] = state.players.map((p) => {
    // 1. In-game VP
    const inGameVp = p.vp;

    // 2. +4 PP for each maxed ability EXCEPT Clavis Urbis
    let maxedTracksVp = 0;
    const fourPtTracks: AbilityTrack[] = ['actions', 'privilegium', 'liber', 'bursa'];
    for (const tr of fourPtTracks) {
      if (p.desk[tr] >= ABILITY_META[tr].maxSteps) {
        maxedTracksVp += 4;
      }
    }

    // 3. Bonus markers triangular scale
    const bonusMarkerCount = p.bonusMarkers.length;
    const bonusMarkersVp = scoreBonusMarkersCount(bonusMarkerCount);

    // 4. Coellen special niches
    const coellenVp = state.coellenSlots
      .filter((cs) => cs.occupantPlayerId === p.id)
      .reduce((acc, cs) => acc + cs.vp, 0);

    // 5. Controlled cities (+2 PP each)
    let controlledCitiesCount = 0;
    for (const c of CITIES) {
      if (getCityController(state, c.id) === p.id) {
        controlledCitiesCount += 1;
      }
    }
    const controlledCitiesVp = controlledCitiesCount * 2;

    // 6. Largest connected network * Clavis Urbis multiplier
    const largestNet = getLargestConnectedNetwork(state, p.id);
    const clavisMultiplier = getPlayerClavisMultiplier(p);
    const largestNetworkVp = largestNet.size * clavisMultiplier;

    const totalVp =
      inGameVp +
      maxedTracksVp +
      bonusMarkersVp +
      coellenVp +
      controlledCitiesVp +
      largestNetworkVp;

    return {
      playerId: p.id,
      inGameVp,
      maxedTracksVp,
      bonusMarkersVp,
      coellenVp,
      controlledCitiesCount,
      controlledCitiesVp,
      largestNetworkCities: largestNet.size,
      clavisMultiplier,
      largestNetworkVp,
      totalVp,
      totalOffices: getPlayerTotalOffices(state, p.id),
      bonusMarkerCount,
    };
  });

  return results.sort((a, b) => {
    if (b.totalVp !== a.totalVp) return b.totalVp - a.totalVp;
    if (b.controlledCitiesCount !== a.controlledCitiesCount) {
      return b.controlledCitiesCount - a.controlledCitiesCount;
    }
    if (b.totalOffices !== a.totalOffices) return b.totalOffices - a.totalOffices;
    return b.bonusMarkerCount - a.bonusMarkerCount;
  });
}

function finalizeGame(st: HansaState, reason: string): void {
  st.phase = 'game-over';
  st.endReason = reason;
  st.pendingPrompt = null;
  st.actionsRemaining = 0;
  const scores = computeFinalScores(st);
  st.finalScores = scores;
  const top = scores[0];
  st.winnerIds = scores
    .filter(
      (s) =>
        s.totalVp === top.totalVp &&
        s.controlledCitiesCount === top.controlledCitiesCount &&
        s.totalOffices === top.totalOffices &&
        s.bonusMarkerCount === top.bonusMarkerCount
    )
    .map((s) => s.playerId);

  const winnerNames = st.winnerIds.map((id) => getPlayerById(st, id).name).join(' & ');
  pushLog(
    st,
    `Game Over (${reason})! ${winnerNames} win${st.winnerIds.length === 1 ? 's' : ''} with ${top.totalVp} PP!`,
    st.winnerIds[0],
    'score'
  );
  emitCutscene(st, {
    kind: 'game-over',
    actorPlayerId: st.winnerIds[0],
    title: `${winnerNames} Triumph${st.winnerIds.length === 1 ? 's' : ''}!`,
    subtitle: `End trigger: ${reason} · Final score: ${top.totalVp} PP`,
    vpDelta: top.totalVp,
    details: scores.map(
      (sc, idx) =>
        `#${idx + 1} ${getPlayerById(st, sc.playerId).name}: ${sc.totalVp} PP (${sc.inGameVp} board + ${sc.largestNetworkVp} net + ${sc.controlledCitiesVp} cities + ${sc.maxedTracksVp} desk + ${sc.bonusMarkersVp} bonus + ${sc.coellenVp} Coellen)`
    ),
  });
}

function awardVp(st: HansaState, playerId: string, amount: number): boolean {
  if (amount <= 0) return false;
  const p = getPlayerById(st, playerId);
  p.vp += amount;
  if (p.vp >= TARGET_VP_END && st.phase === 'playing') {
    finalizeGame(st, `${p.name} reached ${p.vp} Prestige Points`);
    return true;
  }
  return false;
}

function checkEastWestConnection(st: HansaState, playerId: string): boolean {
  if (st.eastWestWinners.length >= EAST_WEST_BONUSES.length) return false;
  if (st.eastWestWinners.includes(playerId)) return false;
  if (!isEastWestConnected(st, playerId)) return false;

  const bonus = EAST_WEST_BONUSES[st.eastWestWinners.length];
  st.eastWestWinners.push(playerId);
  const p = getPlayerById(st, playerId);
  pushLog(
    st,
    `${p.name} completed the East–West Trade Route (Arnheim ↔ Stendal) for +${bonus} PP!`,
    playerId,
    'score'
  );
  emitCutscene(st, {
    kind: 'east-west',
    actorPlayerId: playerId,
    title: 'East–West Trade Route Connected!',
    subtitle: `${p.name} linked Arnheim to Stendal (+${bonus} PP)`,
    vpDelta: bonus,
    details: [
      `Award #${st.eastWestWinners.length} of 3 (${EAST_WEST_BONUSES.join(' / ')} PP)`,
      `Continuous chain of offices spanning the entire Hanseatic League.`,
    ],
  });
  return awardVp(st, playerId, bonus);
}

function upgradePlayerTrack(st: HansaState, player: HansaPlayer, track: AbilityTrack): string {
  const meta = ABILITY_META[track];
  if (player.desk[track] >= meta.maxSteps) {
    throw new Error(`${meta.name} is already fully developed.`);
  }
  player.desk[track] += 1;
  // Official rule: removing a piece from the Writing Desk places it into your General Stock!
  if (meta.pieceTypeOnDesk === 'merchant') {
    player.stockMerchants += 1;
  } else {
    player.stockTraders += 1;
  }
  const newLabel =
    track === 'actions'
      ? `${getPlayerActionsMax(player)} Actions`
      : track === 'privilegium'
      ? `${PRIVILEGE_META[getPlayerPrivilege(player)].label} Privilege`
      : track === 'liber'
      ? `Move ${getPlayerLiberMax(player)}`
      : track === 'bursa'
      ? getPlayerBursaMax(player) >= 99
        ? 'Income ALL'
        : `Income ${getPlayerBursaMax(player)}`
      : `${getPlayerClavisMultiplier(player)}× Network Keys`;

  return `${meta.name} → ${newLabel} (+1 ${
    meta.pieceTypeOnDesk === 'merchant' ? 'Merchant disc' : 'Trader cube'
  } to Stock)`;
}

function advanceTurn(st: HansaState): void {
  if (st.phase === 'game-over') return;
  const active = getActivePlayer(st);

  // Check if any bonus markers claimed this turn must be replaced from the face-down stack
  if (st.pendingBonusReplacements > 0) {
    const needed = st.pendingBonusReplacements;
    st.pendingBonusReplacements = 0;
    if (st.bonusStack.length < needed) {
      // Official rule: if the bonus marker stack runs out when replenishing, the game ends immediately!
      finalizeGame(st, 'Bonus Marker stack exhausted');
      return;
    }
    const drawn = st.bonusStack.splice(0, needed);
    const eligible = getEligibleBonusPlacementRoutes(st);
    if (eligible.length > 0) {
      st.pendingPrompt = {
        kind: 'place-replacement-bonus',
        playerId: active.id,
        markersToPlace: drawn,
      };
      return;
    }
  }

  st.activePlayerIndex = (st.activePlayerIndex + 1) % st.players.length;
  if (st.activePlayerIndex === 0) {
    st.turnNumber += 1;
  }
  const nextP = getActivePlayer(st);
  const maxAct = getPlayerActionsMax(nextP);
  st.actionsRemaining = maxAct;
  st.actionsMaxThisTurn = maxAct;
}

export function applyAction(state: HansaState, action: HansaAction): HansaState {
  if (state.phase === 'game-over') {
    throw new Error('The game has already ended.');
  }

  const st = cloneState(state);

  // Keep rngState deterministic even if unused in a step
  if (st.rngState === 0) {
    st.rngState = nextRng(st).nextRngState;
  }

  // 1. Pending prompt handlers (must be resolved before normal actions)
  if (st.pendingPrompt) {
    if (st.pendingPrompt.kind === 'displace-relocate') {
      if (action.type !== 'resolve-displace-relocate') {
        throw new Error('Displaced player must place their relocated tradesmen first.');
      }
      if (action.playerId !== st.pendingPrompt.displacedPlayerId) {
        throw new Error('Only the displaced player can place these relocated tradesmen.');
      }
      if (!st.pendingPrompt.allowedRouteIds.includes(action.routeId)) {
        throw new Error('You must place displaced pieces on the closest available adjacent route.');
      }
      const rSlots = st.routeSpaces[action.routeId];
      if (!rSlots || action.slotIndex < 0 || action.slotIndex >= rSlots.length) {
        throw new Error('Invalid route space.');
      }
      if (rSlots[action.slotIndex] !== null) {
        throw new Error('That route space is already occupied.');
      }

      const pieceType = st.pendingPrompt.remainingPieces.shift()!;
      rSlots[action.slotIndex] = { ownerId: action.playerId, pieceType };
      const dp = getPlayerById(st, action.playerId);
      const rDef = ROUTE_BY_ID[action.routeId];
      pushLog(
        st,
        `${dp.name} relocated a ${pieceType === 'merchant' ? 'Merchant disc' : 'Trader cube'} onto ${
          CITY_BY_ID[rDef.from].name
        }–${CITY_BY_ID[rDef.to].name}.`,
        dp.id,
        'displace'
      );

      if (st.pendingPrompt.remainingPieces.length === 0) {
        st.pendingPrompt = null;
        if (st.actionsRemaining <= 0) {
          // Do not auto-end turn if active player has unused bonus markers? Actually allow explicit End Turn
          // so players can still play Bonus Markers even at 0 actions!
        }
      } else {
        const nextAllowed = getClosestRelocationRoutes(st, st.pendingPrompt.originRouteId);
        if (nextAllowed.length === 0) {
          // Map completely saturated: return remaining to personal supply
          for (const rem of st.pendingPrompt.remainingPieces) {
            if (rem === 'merchant') dp.supplyMerchants += 1;
            else dp.supplyTraders += 1;
          }
          st.pendingPrompt = null;
        } else {
          st.pendingPrompt.allowedRouteIds = nextAllowed;
        }
      }
      return st;
    }

    if (st.pendingPrompt.kind === 'claim-route-reward') {
      if (action.type !== 'resolve-claim-route') {
        throw new Error('Choose a reward for the claimed trade route first.');
      }
      if (action.playerId !== st.pendingPrompt.playerId) {
        throw new Error('Only the active player can resolve the claimed route.');
      }

      const prompt = st.pendingPrompt;
      const player = getPlayerById(st, prompt.playerId);
      const route = ROUTE_BY_ID[prompt.routeId];
      const piecesRemaining = [...prompt.routePieces];
      let usedPiece: PieceType | null = null;
      let cutsceneTitle = `Route Claimed: ${CITY_BY_ID[route.from].name}–${CITY_BY_ID[route.to].name}`;
      let cutsceneSub = '';
      const cutsceneDetails: string[] = [];
      let cutsceneKind: HansaCutsceneEvent['kind'] = 'route-claimed';
      let vpDelta = 0;

      if (action.choice.kind === 'office') {
        const cid = action.choice.cityId;
        if (cid !== route.from && cid !== route.to) {
          throw new Error('Selected city is not an endpoint of this route.');
        }
        const open = getNextOpenOffice(st, cid);
        if (!open) throw new Error(`${CITY_BY_ID[cid].name} has no open offices.`);
        if (!playerMeetsPrivilege(player, open.def.privilege)) {
          throw new Error(
            `Requires ${PRIVILEGE_META[open.def.privilege].label} Privilege.`
          );
        }
        const pIdx = piecesRemaining.indexOf(open.def.pieceType);
        if (pIdx === -1) {
          throw new Error(
            `No ${open.def.pieceType === 'merchant' ? 'Merchant disc' : 'Trader cube'} on this route.`
          );
        }
        piecesRemaining.splice(pIdx, 1);
        usedPiece = open.def.pieceType;

        st.cityOffices[cid][open.slotIndex] = {
          ownerId: player.id,
          pieceType: usedPiece,
        };

        const cityName = CITY_BY_ID[cid].name;
        cutsceneSub = `${player.name} established a ${
          usedPiece === 'merchant' ? 'Merchant' : 'Trader'
        } office in ${cityName}`;
        cutsceneDetails.push(
          `Office #${open.slotIndex + 1} (${PRIVILEGE_META[open.def.privilege].label})`
        );

        pushLog(
          st,
          `${player.name} established a ${
            usedPiece === 'merchant' ? 'Merchant' : 'Trader'
          } office in ${cityName} (${PRIVILEGE_META[open.def.privilege].label}).`,
          player.id,
          'info'
        );

        // Return leftover route pieces to General Stock BEFORE endgame checks
        for (const rem of piecesRemaining) {
          if (rem === 'merchant') player.stockMerchants += 1;
          else player.stockTraders += 1;
        }
        st.pendingPrompt = null;

        // Corner city +1 PP immediate bonus
        if (open.def.firstOfficeVp) {
          vpDelta += open.def.firstOfficeVp;
          cutsceneDetails.push(`First-office corner city bonus: +${open.def.firstOfficeVp} PP`);
          pushLog(
            st,
            `${player.name} earned +${open.def.firstOfficeVp} PP for the first office in ${cityName}!`,
            player.id,
            'score'
          );
          if (awardVp(st, player.id, open.def.firstOfficeVp)) return st;
        }

        // Check City Completion
        if (isCityCompleted(st, cid) && !st.completedCityIds.includes(cid)) {
          st.completedCityIds.push(cid);
          st.completedCitiesCount = st.completedCityIds.length;
          cutsceneDetails.push(
            `${cityName} completed! (${st.completedCitiesCount}/${TARGET_COMPLETED_CITIES} cities)`
          );
          pushLog(
            st,
            `${cityName} is now completed (${st.completedCitiesCount}/${TARGET_COMPLETED_CITIES})!`,
            player.id,
            'score'
          );
          if (st.completedCitiesCount >= TARGET_COMPLETED_CITIES) {
            finalizeGame(st, `${TARGET_COMPLETED_CITIES} cities completed`);
            return st;
          }
        }

        // Check East-West Connection (Arnheim <-> Stendal)
        if (checkEastWestConnection(st, player.id)) return st;
      } else if (action.choice.kind === 'upgrade') {
        const cid = action.choice.cityId;
        if (cid !== route.from && cid !== route.to) {
          throw new Error('Upgrade city must be an endpoint of the claimed route.');
        }
        const city = CITY_BY_ID[cid];
        if (!city || city.upgradeTrack !== action.choice.track) {
          throw new Error(`${city?.name ?? cid} does not offer that upgrade.`);
        }
        const summary = upgradePlayerTrack(st, player, action.choice.track);
        cutsceneSub = `${player.name} developed ${summary}`;
        cutsceneDetails.push(`Upgraded at ${city.name}`);
        pushLog(st, `${player.name} upgraded ${summary} at ${city.name}.`, player.id, 'info');

        for (const rem of piecesRemaining) {
          if (rem === 'merchant') player.stockMerchants += 1;
          else player.stockTraders += 1;
        }
        st.pendingPrompt = null;
      } else if (action.choice.kind === 'coellen') {
        if (prompt.routeId !== 'coellen-warburg') {
          throw new Error('Coellen Special Table can only be claimed via Coellen–Warburg.');
        }
        const slotObj = st.coellenSlots[action.choice.coellenIndex];
        if (!slotObj) throw new Error('Invalid Coellen niche.');
        if (slotObj.occupantPlayerId !== null) {
          throw new Error('That Coellen niche is already occupied.');
        }
        if (!playerMeetsPrivilege(player, slotObj.privilege)) {
          throw new Error(
            `Requires ${PRIVILEGE_META[slotObj.privilege].label} Privilege.`
          );
        }
        const mIdx = piecesRemaining.indexOf('merchant');
        if (mIdx === -1) {
          throw new Error('Requires a Merchant (disc) on Coellen–Warburg.');
        }
        piecesRemaining.splice(mIdx, 1);
        slotObj.occupantPlayerId = player.id;

        cutsceneKind = 'coellen';
        cutsceneTitle = `Coellen Special Niche Claimed!`;
        cutsceneSub = `${player.name} placed a Merchant disc on the ${slotObj.vp} PP (${PRIVILEGE_META[slotObj.privilege].label}) space`;
        cutsceneDetails.push(`Locked in +${slotObj.vp} Prestige Points for end-game scoring!`);
        pushLog(
          st,
          `${player.name} placed a Merchant disc in Coellen's ${slotObj.vp} PP (${PRIVILEGE_META[slotObj.privilege].label}) special niche!`,
          player.id,
          'score'
        );

        for (const rem of piecesRemaining) {
          if (rem === 'merchant') player.stockMerchants += 1;
          else player.stockTraders += 1;
        }
        st.pendingPrompt = null;
      } else {
        // 'none' — player chose to clear the route without building/upgrading (e.g. only to grab Bonus Marker or score Control)
        cutsceneSub = `${player.name} cleared ${CITY_BY_ID[route.from].name}–${CITY_BY_ID[route.to].name}`;
        for (const rem of piecesRemaining) {
          if (rem === 'merchant') player.stockMerchants += 1;
          else player.stockTraders += 1;
        }
        st.pendingPrompt = null;
      }

      if (prompt.claimedBonusMarker) {
        cutsceneDetails.push(
          `Bonus Marker claimed: ${BONUS_MARKER_META[prompt.claimedBonusMarker.kind].title}`
        );
      }
      // Only emit route-claimed cutscene if east-west didn't already emit a bigger cutscene on this action
      if (!st.lastCutscene || st.lastCutscene.kind !== 'east-west' || st.lastCutscene.id !== st.cutsceneCounter) {
        emitCutscene(st, {
          kind: cutsceneKind,
          actorPlayerId: player.id,
          title: cutsceneTitle,
          subtitle: cutsceneSub,
          vpDelta: vpDelta > 0 ? vpDelta : undefined,
          details: cutsceneDetails,
          routeId: prompt.routeId,
          cityId:
            action.choice.kind === 'coellen'
              ? 'coellen'
              : action.choice.kind !== 'none'
              ? action.choice.cityId
              : undefined,
        });
      }
      return st;
    }

    if (st.pendingPrompt.kind === 'place-replacement-bonus') {
      if (action.type !== 'resolve-place-bonus') {
        throw new Error('Place the replacement Bonus Marker onto an eligible route first.');
      }
      if (action.playerId !== st.pendingPrompt.playerId) {
        throw new Error('Only the active player places the replacement Bonus Marker.');
      }
      const eligible = getEligibleBonusPlacementRoutes(st);
      if (!eligible.includes(action.routeId)) {
        throw new Error('Select a route with no Bonus Marker and at least one uncompleted city.');
      }
      const marker = st.pendingPrompt.markersToPlace.shift()!;
      st.routeBonusMarkers[action.routeId] = marker;
      const rDef = ROUTE_BY_ID[action.routeId];
      const p = getPlayerById(st, action.playerId);
      pushLog(
        st,
        `${p.name} placed a new Bonus Marker (${BONUS_MARKER_META[marker.kind].shortTitle}) on ${
          CITY_BY_ID[rDef.from].name
        }–${CITY_BY_ID[rDef.to].name}.`,
        p.id,
        'bonus'
      );

      if (st.pendingPrompt.markersToPlace.length === 0) {
        st.pendingPrompt = null;
        advanceTurn(st);
      }
      return st;
    }
  }

  // 2. Standard turn actions (only active player may act)
  const active = getActivePlayer(st);
  if (action.playerId !== active.id) {
    throw new Error(`It is currently ${active.name}'s turn.`);
  }

  switch (action.type) {
    case 'place-tradesman': {
      if (st.actionsRemaining < 1) throw new Error('No actions remaining this turn.');
      const rSlots = st.routeSpaces[action.routeId];
      if (!rSlots || action.slotIndex < 0 || action.slotIndex >= rSlots.length) {
        throw new Error('Invalid route space.');
      }
      if (rSlots[action.slotIndex] !== null) {
        throw new Error('That space is already occupied — use Displace instead.');
      }
      if (action.pieceType === 'trader') {
        if (active.supplyTraders < 1) throw new Error('No Traders (cubes) in your Personal Supply.');
        active.supplyTraders -= 1;
      } else {
        if (active.supplyMerchants < 1) {
          throw new Error('No Merchants (discs) in your Personal Supply.');
        }
        active.supplyMerchants -= 1;
      }
      rSlots[action.slotIndex] = { ownerId: active.id, pieceType: action.pieceType };
      st.actionsRemaining -= 1;
      const rDef = ROUTE_BY_ID[action.routeId];
      pushLog(
        st,
        `${active.name} placed a ${
          action.pieceType === 'merchant' ? 'Merchant disc' : 'Trader cube'
        } on ${CITY_BY_ID[rDef.from].name}–${CITY_BY_ID[rDef.to].name}.`,
        active.id,
        'info'
      );
      return st;
    }

    case 'displace-tradesman': {
      if (st.actionsRemaining < 1) throw new Error('No actions remaining this turn.');
      const rSlots = st.routeSpaces[action.routeId];
      if (!rSlots || action.slotIndex < 0 || action.slotIndex >= rSlots.length) {
        throw new Error('Invalid route space.');
      }
      const victim = rSlots[action.slotIndex];
      if (!victim) throw new Error('Space is empty — use Place Tradesman instead.');
      if (victim.ownerId === active.id) {
        throw new Error('You cannot displace your own tradesman.');
      }

      const requiredExtra = victim.pieceType === 'merchant' ? 2 : 1;
      if (action.paymentTraders + action.paymentMerchants !== requiredExtra) {
        throw new Error(
          `Displacing a ${victim.pieceType === 'merchant' ? 'Merchant' : 'Trader'} costs ${requiredExtra} extra piece${
            requiredExtra === 1 ? '' : 's'
          } returned to Stock.`
        );
      }

      const totalTradersNeeded =
        (action.myPieceType === 'trader' ? 1 : 0) + action.paymentTraders;
      const totalMerchantsNeeded =
        (action.myPieceType === 'merchant' ? 1 : 0) + action.paymentMerchants;

      if (active.supplyTraders < totalTradersNeeded) {
        throw new Error('Not enough Traders in Personal Supply for displacement.');
      }
      if (active.supplyMerchants < totalMerchantsNeeded) {
        throw new Error('Not enough Merchants in Personal Supply for displacement.');
      }

      // Deduct active player's placed piece + return payment to General Stock
      active.supplyTraders -= totalTradersNeeded;
      active.supplyMerchants -= totalMerchantsNeeded;
      active.stockTraders += action.paymentTraders;
      active.stockMerchants += action.paymentMerchants;

      // Replace piece on route
      rSlots[action.slotIndex] = { ownerId: active.id, pieceType: action.myPieceType };
      st.actionsRemaining -= 1;

      // Displaced opponent receives their removed piece + bonus pieces from their General Stock!
      const opp = getPlayerById(st, victim.ownerId);
      const relocatedPieces: PieceType[] = [victim.pieceType];
      let bonusToPull = requiredExtra;
      while (bonusToPull > 0 && (opp.stockTraders > 0 || opp.stockMerchants > 0)) {
        if (opp.stockTraders > 0) {
          opp.stockTraders -= 1;
          relocatedPieces.push('trader');
        } else if (opp.stockMerchants > 0) {
          opp.stockMerchants -= 1;
          relocatedPieces.push('merchant');
        }
        bonusToPull -= 1;
      }

      const rDef = ROUTE_BY_ID[action.routeId];
      const routeName = `${CITY_BY_ID[rDef.from].name}–${CITY_BY_ID[rDef.to].name}`;
      pushLog(
        st,
        `${active.name} displaced ${opp.name}'s ${
          victim.pieceType === 'merchant' ? 'Merchant disc' : 'Trader cube'
        } on ${routeName} (paid ${requiredExtra} to Stock; ${opp.name} relocates ${
          relocatedPieces.length
        } piece${relocatedPieces.length === 1 ? '' : 's'})!`,
        active.id,
        'displace'
      );

      emitCutscene(st, {
        kind: 'displaced',
        actorPlayerId: active.id,
        targetPlayerId: opp.id,
        title: 'Route Space Displaced!',
        subtitle: `${active.name} bumped ${opp.name} off ${routeName}`,
        details: [
          `${active.name} paid ${requiredExtra} piece${requiredExtra === 1 ? '' : 's'} to Stock.`,
          `${opp.name} immediately places ${relocatedPieces.length} piece${
            relocatedPieces.length === 1 ? '' : 's'
          } (including ${relocatedPieces.length - 1} free from Stock) on adjacent routes!`,
        ],
        routeId: action.routeId,
      });

      const allowedRoutes = getClosestRelocationRoutes(st, action.routeId);
      if (allowedRoutes.length === 0) {
        for (const pt of relocatedPieces) {
          if (pt === 'merchant') opp.supplyMerchants += 1;
          else opp.supplyTraders += 1;
        }
      } else {
        st.pendingPrompt = {
          kind: 'displace-relocate',
          displacedPlayerId: opp.id,
          displacerPlayerId: active.id,
          originRouteId: action.routeId,
          remainingPieces: relocatedPieces,
          allowedRouteIds: allowedRoutes,
        };
      }
      return st;
    }

    case 'move-tradesmen': {
      if (st.actionsRemaining < 1) throw new Error('No actions remaining this turn.');
      const maxMoves = getPlayerLiberMax(active);
      if (action.moves.length === 0 || action.moves.length > maxMoves) {
        throw new Error(`You may move between 1 and ${maxMoves} tradesmen.`);
      }
      const pickedKeys = new Set<string>();
      const movedPieces: PieceType[] = [];

      // Validate & lift all source pieces first so swaps/chains work cleanly
      for (const mv of action.moves) {
        const key = `${mv.fromRouteId}:${mv.fromSlotIndex}`;
        if (pickedKeys.has(key)) throw new Error('Cannot move the same piece twice.');
        pickedKeys.add(key);
        const src = st.routeSpaces[mv.fromRouteId]?.[mv.fromSlotIndex];
        if (!src || src.ownerId !== active.id) {
          throw new Error('You may only move your own tradesmen.');
        }
        movedPieces.push(src.pieceType);
        st.routeSpaces[mv.fromRouteId][mv.fromSlotIndex] = null;
      }

      // Drop pieces into destination empty spaces
      for (let i = 0; i < action.moves.length; i++) {
        const mv = action.moves[i];
        const dstArr = st.routeSpaces[mv.toRouteId];
        if (!dstArr || mv.toSlotIndex < 0 || mv.toSlotIndex >= dstArr.length) {
          throw new Error('Invalid destination route space.');
        }
        if (dstArr[mv.toSlotIndex] !== null) {
          throw new Error('Destination space must be empty.');
        }
        dstArr[mv.toSlotIndex] = { ownerId: active.id, pieceType: movedPieces[i] };
      }

      st.actionsRemaining -= 1;
      pushLog(
        st,
        `${active.name} moved ${action.moves.length} tradesman${
          action.moves.length === 1 ? '' : 's'
        } across trade routes (Liber Sophiae).`,
        active.id,
        'info'
      );
      return st;
    }

    case 'income': {
      if (st.actionsRemaining < 1) throw new Error('No actions remaining this turn.');
      const totalRequested = action.traders + action.merchants;
      if (totalRequested <= 0) throw new Error('Choose at least 1 piece to hire from Stock.');
      const maxHire = getPlayerBursaMax(active);
      if (totalRequested > maxHire) {
        throw new Error(`Your Bursa allows hiring at most ${maxHire} pieces per action.`);
      }
      if (action.traders > active.stockTraders || action.merchants > active.stockMerchants) {
        throw new Error('Not enough pieces in General Stock.');
      }

      active.stockTraders -= action.traders;
      active.stockMerchants -= action.merchants;
      active.supplyTraders += action.traders;
      active.supplyMerchants += action.merchants;
      st.actionsRemaining -= 1;

      const parts: string[] = [];
      if (action.traders > 0) parts.push(`${action.traders} Trader${action.traders === 1 ? '' : 's'}`);
      if (action.merchants > 0) {
        parts.push(`${action.merchants} Merchant${action.merchants === 1 ? '' : 's'}`);
      }
      pushLog(
        st,
        `${active.name} took Income (Bursa): hired ${parts.join(' & ')} from Stock into Supply.`,
        active.id,
        'info'
      );
      return st;
    }

    case 'claim-route': {
      if (st.actionsRemaining < 1) throw new Error('No actions remaining this turn.');
      if (!isRouteCompleteForPlayer(st, action.routeId, active.id)) {
        throw new Error('Every space on this route must be occupied by your tradesmen.');
      }

      const route = ROUTE_BY_ID[action.routeId];
      const rSlots = st.routeSpaces[action.routeId];
      const routePieces: PieceType[] = rSlots.map((s) => s!.pieceType);

      // Clear route immediately
      st.routeSpaces[action.routeId] = rSlots.map(() => null);
      st.actionsRemaining -= 1;

      // Step A: Adjacent City Control Bonus (+1 PP per endpoint to whoever currently controls it!)
      for (const cid of [route.from, route.to]) {
        const controllerId = getCityController(st, cid);
        if (controllerId) {
          const ctrlPlayer = getPlayerById(st, controllerId);
          pushLog(
            st,
            `${ctrlPlayer.name} scored +1 PP for controlling ${CITY_BY_ID[cid].name} (adjacent to claimed route)!`,
            ctrlPlayer.id,
            'score'
          );
          if (awardVp(st, controllerId, 1)) {
            // Return route pieces to stock on immediate game-over
            for (const pt of routePieces) {
              if (pt === 'merchant') active.stockMerchants += 1;
              else active.stockTraders += 1;
            }
            return st;
          }
        }
      }

      // Step B: Claim Bonus Marker on this route if present
      const marker = st.routeBonusMarkers[action.routeId];
      if (marker) {
        st.routeBonusMarkers[action.routeId] = null;
        active.bonusMarkers.push({ ...marker, used: false });
        st.pendingBonusReplacements += 1;
        pushLog(
          st,
          `${active.name} claimed Bonus Marker: ${BONUS_MARKER_META[marker.kind].title}!`,
          active.id,
          'bonus'
        );
      }

      // Step C: Explicit reward prompt (Office, Upgrade, Coellen, or None)
      st.pendingPrompt = {
        kind: 'claim-route-reward',
        playerId: active.id,
        routeId: action.routeId,
        routePieces,
        claimedBonusMarker: marker ? { ...marker } : null,
      };
      return st;
    }

    case 'use-bonus-marker': {
      const mIdx = active.bonusMarkers.findIndex((m) => m.id === action.markerId && !m.used);
      if (mIdx === -1) throw new Error('Bonus Marker not found or already used.');
      const marker = active.bonusMarkers[mIdx];

      switch (marker.kind) {
        case 'actions-3': {
          marker.used = true;
          st.actionsRemaining += 3;
          st.actionsMaxThisTurn += 3;
          pushLog(st, `${active.name} spent +3 Actions Bonus Marker!`, active.id, 'bonus');
          return st;
        }
        case 'actions-4': {
          marker.used = true;
          st.actionsRemaining += 4;
          st.actionsMaxThisTurn += 4;
          pushLog(st, `${active.name} spent +4 Actions Bonus Marker!`, active.id, 'bonus');
          return st;
        }
        case 'develop': {
          if (!action.upgradeTrack) throw new Error('Choose an ability track to develop.');
          const summary = upgradePlayerTrack(st, active, action.upgradeTrack);
          marker.used = true;
          pushLog(
            st,
            `${active.name} spent Develop Ability Bonus Marker: ${summary}!`,
            active.id,
            'bonus'
          );
          return st;
        }
        case 'extra-post': {
          if (!action.cityId || !CITY_BY_ID[action.cityId]) {
            throw new Error('Choose a city for your Additional Trading Post.');
          }
          const pt: PieceType = action.pieceType ?? (active.supplyTraders > 0 ? 'trader' : 'merchant');
          if (pt === 'trader') {
            if (active.supplyTraders < 1) throw new Error('Need 1 Trader in Supply.');
            active.supplyTraders -= 1;
          } else {
            if (active.supplyMerchants < 1) throw new Error('Need 1 Merchant in Supply.');
            active.supplyMerchants -= 1;
          }
          st.cityAnnexes[action.cityId].push({
            ownerId: active.id,
            pieceType: pt,
            markerId: marker.id,
          });
          marker.used = true;
          pushLog(
            st,
            `${active.name} spent Additional Trading Post Bonus Marker to annex ${
              CITY_BY_ID[action.cityId].name
            }!`,
            active.id,
            'bonus'
          );
          checkEastWestConnection(st, active.id);
          return st;
        }
        case 'exchange-offices': {
          if (!action.cityId || action.swapLeftIndex === undefined) {
            throw new Error('Choose a city and two adjacent occupied offices to swap.');
          }
          const offices = st.cityOffices[action.cityId];
          if (!offices) throw new Error('Unknown city.');
          const i = action.swapLeftIndex;
          if (i < 0 || i + 1 >= offices.length || !offices[i] || !offices[i + 1]) {
            throw new Error('Both adjacent offices must be occupied to exchange.');
          }
          const leftOcc = offices[i]!;
          const rightOcc = offices[i + 1]!;
          if (leftOcc.ownerId !== active.id && rightOcc.ownerId !== active.id) {
            throw new Error('One of the swapped offices should belong to you.');
          }
          offices[i] = rightOcc;
          offices[i + 1] = leftOcc;
          marker.used = true;
          pushLog(
            st,
            `${active.name} spent Exchange Offices Bonus Marker in ${
              CITY_BY_ID[action.cityId].name
            } (swapped slots ${i + 1} & ${i + 2})!`,
            active.id,
            'bonus'
          );
          return st;
        }
        case 'move-3': {
          const moves = action.opponentMoves ?? [];
          if (moves.length === 0 || moves.length > 3) {
            throw new Error("Select 1 to 3 opponents' tradesmen on routes to move.");
          }
          const picked = new Set<string>();
          const lifted: Array<{ ownerId: string; pieceType: PieceType }> = [];
          for (const mv of moves) {
            const key = `${mv.fromRouteId}:${mv.fromSlotIndex}`;
            if (picked.has(key)) throw new Error('Cannot move the same piece twice.');
            picked.add(key);
            const src = st.routeSpaces[mv.fromRouteId]?.[mv.fromSlotIndex];
            if (!src || src.ownerId === active.id) {
              throw new Error("You can only move opponents' tradesmen with this Bonus Marker.");
            }
            lifted.push({ ...src });
            st.routeSpaces[mv.fromRouteId][mv.fromSlotIndex] = null;
          }
          for (let i = 0; i < moves.length; i++) {
            const mv = moves[i];
            const dst = st.routeSpaces[mv.toRouteId];
            if (!dst || mv.toSlotIndex < 0 || mv.toSlotIndex >= dst.length) {
              throw new Error('Invalid destination space.');
            }
            if (dst[mv.toSlotIndex] !== null) {
              throw new Error('Destination space must be empty.');
            }
            dst[mv.toSlotIndex] = lifted[i];
          }
          marker.used = true;
          pushLog(
            st,
            `${active.name} spent Move 3 Opponents' Tradesmen Bonus Marker (${moves.length} relocated)!`,
            active.id,
            'bonus'
          );
          return st;
        }
      }
      return st;
    }

    case 'end-turn': {
      advanceTurn(st);
      return st;
    }

    default:
      throw new Error(`Unhandled action: ${(action as HansaAction).type}`);
  }
}
