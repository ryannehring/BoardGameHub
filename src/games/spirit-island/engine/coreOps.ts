import { ALL_POWERS, BLIGHT_CARDS } from './powers';
import { SPIRITS } from './spirits';
import { facing, fearDeckSizes } from './adversaries';
import {
  ALL_ELEMENTS,
  ElementType,
  GameState,
  InvaderCard,
  InvaderUnit,
  LandFilterType,
  LandState,
  LogEntry,
  MovableTokenType,
  PendingInteraction,
  PlayerState,
  PowerTargetDef,
} from './types';

export function cloneState(state: GameState): GameState {
  return structuredClone(state);
}

export function nextUnitId(state: GameState): string {
  state.nextUnitSeq += 1;
  return `u_${state.nextUnitSeq}`;
}

export function addLog(
  state: GameState,
  category: LogEntry['category'],
  message: string
): void {
  state.nextLogSeq = (state.nextLogSeq ?? state.log.length) + 1;
  state.log.unshift({
    id: `log_${state.turn}_${state.nextLogSeq}`,
    turn: state.turn,
    phase: state.phase,
    category,
    message,
  });
  if (state.log.length > 200) {
    state.log.length = 200;
  }
}

export function getPlayer(state: GameState, playerId: string): PlayerState {
  const p = state.players.find((pl) => pl.id === playerId);
  if (!p) throw new Error(`Player not found: ${playerId}`);
  return p;
}

export function invaderMaxHp(type: InvaderUnit['type']): number {
  if (type === 'city') return 3;
  if (type === 'town') return 2;
  return 1;
}

/** Health including an Adversary's bonus and a Fear card that weakens Invaders by their Strife. */
export function invaderHealth(state: GameState, unit: InvaderUnit): number {
  const max = invaderMaxHp(unit.type) + (unit.type !== 'explorer' && facing(state, 'england', 5) ? 1 : 0);
  return state.strifeSapsHealth ? Math.max(1, max - (unit.strife ?? 0)) : max;
}

/** Attack this land would Ravage with. Invaders with Strife spend it instead of dealing Damage. */
export function ravageAttack(state: GameState, land: LandState): number {
  return land.invaders.reduce((sum, unit) => sum + (unit.strife ? 0 : invaderAttack(unit.type, state)), 0);
}

export function canRavage(land: LandState): boolean {
  return land.invaders.length > 0 && !land.skipInvaderActions && !land.skipRavage;
}

export function canBuild(state: GameState, land: LandState): boolean {
  if (land.skipInvaderActions || land.skipBuild) return false;
  if (state.buildBans && !land.isOcean && fearBansBuild(state, land)) return false;
  if (land.invaders.length > 0) return true;
  // England's settlers also Build next to enough Towns and Cities.
  return !land.isOcean && facing(state, 'england', 1) &&
    land.adjacentLandIds.reduce((sum, id) => sum + buildingCount(state.lands[id]), 0) >= 2;
}

/** Fear Cards that stop Builds in some lands this turn. */
function fearBansBuild(state: GameState, land: LandState): boolean {
  const bans = state.buildBans ?? [];
  const tc = buildingCount(land);
  return (bans.includes('city_lands') && land.invaders.some((u) => u.type === 'city')) ||
    (bans.includes('dahan_outnumber') && land.dahan > tc) ||
    (bans.includes('dahan') && land.dahan > 0) ||
    (bans.includes('coastal') && land.isCoastal);
}

export function buildingCount(land: LandState | undefined): number {
  return land?.invaders.filter((u) => u.type !== 'explorer').length ?? 0;
}

export function dahanHealth(land: LandState): number {
  return 2 + (land.dahanHealthBonus ?? 0);
}

/** Dahan destroyed by this much Damage, wounded Dahan first. */
export function dahanLossFrom(land: LandState, damage: number): { lost: number; wounds: number } {
  if (land.dahanInvulnerable || land.dahanWarded || land.dahan <= 0 || damage <= 0) return { lost: 0, wounds: land.dahanDamage };
  const health = dahanHealth(land);
  let wounds = land.dahanDamage;
  let lost = 0;
  if (health === 2) {
    // Each wound sits on a different Dahan.
    const finished = Math.min(wounds, damage, land.dahan);
    const left = damage - finished;
    const healthy = land.dahan - wounds;
    const killed = Math.min(healthy, Math.floor(left / 2));
    lost = finished + killed;
    wounds = wounds - finished + (healthy > killed && left % 2 ? 1 : 0);
  } else {
    lost = Math.min(land.dahan, Math.floor((damage + wounds) / health));
    wounds = (damage + wounds) % health;
  }
  return { lost, wounds: lost < land.dahan ? wounds : 0 };
}

export function damageDahan(land: LandState, damage: number): number {
  const { lost, wounds } = dahanLossFrom(land, damage);
  land.dahan -= lost;
  land.dahanDamage = wounds;
  noteAvenged(land, lost);
  return lost;
}

/** Vengeance of the Dead counts Towns, Cities and Dahan destroyed in its land until the current action ends. */
export function noteAvenged(land: LandState, count: number, state?: GameState): void {
  if (count <= 0 || !land.vengeance?.length || state?.power?.vengeance) return;
  land.avenged = (land.avenged ?? 0) + count;
}

/** Cards that use up a card play. Aid from Lesser Spirits does not. */
export function cardPlaysUsed(player: PlayerState): number {
  return player.played.filter((id) => id !== player.aidCard).length;
}

/** What playing a card costs now. Blitz takes 1 off Fast cards, so a free one gives 1 Energy. */
export function cardCost(state: Pick<GameState, 'scenario'>, cardId: string): number {
  const card = ALL_POWERS[cardId];
  return card.cost - (state.scenario === 'blitz' && card.speed === 'fast' ? 1 : 0);
}

/** The cost other effects see, such as Repeats limited by cost. */
export function cardValue(state: GameState, player: PlayerState, cardId: string): number {
  const card = ALL_POWERS[cardId];
  const cheaper = state.scenario === 'blitz' && (card.speed === 'fast' || player.madeFast?.includes(cardId));
  return Math.max(0, card.cost - (cheaper ? 1 : 0));
}

export function powerThresholdMet(player: PlayerState, cardId: string): boolean {
  const threshold = ALL_POWERS[cardId]?.threshold;
  if (!threshold) return false;
  return Boolean(player.thresholdCards?.includes(cardId)) ||
    meetsElementThreshold(getPlayerElements(player), threshold.elements);
}

export function invaderAttack(type: InvaderUnit['type'], state?: GameState): number {
  const steel = state !== undefined && facing(state, 'sweden', 3);
  if (type === 'city') return steel ? 5 : 3;
  if (type === 'town') return steel ? 3 : 2;
  return 1;
}

export function invaderFearOnDestroy(type: InvaderUnit['type']): number {
  if (type === 'city') return 2;
  if (type === 'town') return 1;
  return 0;
}

export function getMaxEnergyPerTurn(player: PlayerState): number {
  const spirit = SPIRITS[player.spiritId];
  const idx = Math.min(player.energyTrackRevealed - 1, spirit.energyTrack.length - 1);
  return spirit.energyTrack[Math.max(0, idx)].value;
}

export function getMaxCardPlays(player: PlayerState): number {
  const spirit = SPIRITS[player.spiritId];
  const idx = Math.min(player.playsTrackRevealed - 1, spirit.playsTrack.length - 1);
  return spirit.playsTrack[Math.max(0, idx)].value + (player.extraPlays ?? 0) + (player.turnPlays ?? 0);
}

export function hasReclaimOneUnlocked(player: PlayerState): boolean {
  const spirit = SPIRITS[player.spiritId];
  for (let i = 0; i < player.playsTrackRevealed && i < spirit.playsTrack.length; i++) {
    if (spirit.playsTrack[i].reclaimOne) return true;
  }
  return false;
}

export function getPlayerElements(
  player: PlayerState
): Record<ElementType, number> {
  const counts: Record<ElementType, number> = {
    sun: 0,
    moon: 0,
    fire: 0,
    air: 0,
    water: 0,
    earth: 0,
    plant: 0,
    animal: 0,
  };

  for (const cardId of player.played) {
    const card = ALL_POWERS[cardId];
    if (!card) continue;
    for (const el of card.elements) {
      counts[el] += 1;
    }
  }

  const spirit = SPIRITS[player.spiritId];
  for (let i = 0; i < player.energyTrackRevealed && i < spirit.energyTrack.length; i++) {
    const el = spirit.energyTrack[i].element;
    if (el) counts[el] += 1;
  }
  for (let i = 0; i < player.playsTrackRevealed && i < spirit.playsTrack.length; i++) {
    const el = spirit.playsTrack[i].element;
    if (el) counts[el] += 1;
  }

  for (const el of ALL_ELEMENTS) {
    counts[el] += player.bonusElements[el] ?? 0;
  }
  for (const el of player.anyElements ?? []) counts[el] += 1;

  return counts;
}

/** Uncovered "any Element" spaces the player has not set this turn. */
export function unsetAnyElements(player: PlayerState): number {
  const spirit = SPIRITS[player.spiritId];
  const spaces = [
    ...spirit.energyTrack.slice(0, player.energyTrackRevealed),
    ...spirit.playsTrack.slice(0, player.playsTrackRevealed),
  ];
  return spaces.filter((space) => space.anyElement).length - (player.anyElements?.length ?? 0);
}

export function meetsElementThreshold(
  have: Record<ElementType, number>,
  req: Partial<Record<ElementType, number>>
): boolean {
  for (const [el, needed] of Object.entries(req) as [ElementType, number][]) {
    if ((have[el] ?? 0) < needed) return false;
  }
  return true;
}

export function isSacredSite(player: PlayerState, land: LandState): boolean {
  const count = land.presence[player.id] ?? 0;
  if (count >= 2) return true;
  // River's Domain: Presence in Wetlands counts as Sacred Sites
  if (player.spiritId === 'river' && land.terrain === 'wetlands' && count >= 1) {
    return true;
  }
  return false;
}

export function getEffectiveDefend(state: GameState, land: LandState): number {
  let total = land.defend;
  for (const p of state.players) {
    const count = land.presence[p.id] ?? 0;
    if (count > 0) {
      // Vital Strength of the Earth: Earth's Vitality
      if (p.spiritId === 'earth' && isSacredSite(p, land)) {
        total += 3;
      }
      // Encompassing Ward
      if (p.encompassingWardDefend > 0) {
        total += p.encompassingWardDefend;
      }
    }
  }
  // Fear Cards whose Defend depends on the pieces there when Invaders deal Damage.
  if (state.dahanGuard && !land.isOcean) {
    total += state.dahanGuard === 1 ? land.dahan : state.dahanGuard === 2 ? (land.dahan ? 1 + land.dahan : 0) : 2 * land.dahan;
  }
  if (state.beliefDefend && !land.isOcean && Object.values(land.presence).some((n) => n > 0)) total += 2;
  return total;
}

export function getTotalSlowAsFastAllowance(player: PlayerState): number {
  let allowed = player.slowAsFastAllowed;
  if (player.spiritId === 'lightning') {
    const els = getPlayerElements(player);
    allowed += els.air;
  }
  return allowed;
}

/** An Ocean only counts while Ocean's Hungry Grasp has Presence on its board. */
export function inPlay(land: LandState): boolean {
  return !land.isOcean || land.adjacentLandIds.length > 0;
}

export function landsWithPresence(state: GameState, playerId: string): LandState[] {
  return Object.values(state.lands).filter((land) => (land.presence[playerId] ?? 0) > 0 && inPlay(land));
}

/** Ocean's Hungry Grasp stays in Oceans and Coastal lands. Other Spirits only reach an Ocean through a Power. */
export function canHoldPresence(player: PlayerState, land: LandState, viaPower: boolean): boolean {
  if (player.spiritId === 'ocean') return land.isCoastal;
  return !land.isOcean || (viaPower && inPlay(land));
}

/** Joins each Ocean to its coast while it is in play. Closing one waits until nothing is being resolved. */
export function syncOceans(state: GameState, mayClose = false): void {
  for (const land of Object.values(state.lands)) {
    if (!land.isOcean) continue;
    const board = Object.values(state.lands).filter((l) => l.boardId === land.boardId);
    const open = state.players.some((p) => p.spiritId === 'ocean' && board.some((l) => (l.presence[p.id] ?? 0) > 0));
    const coast = board.filter((l) => l.isCoastal && !l.isOcean);
    if (open && !land.adjacentLandIds.length) {
      land.adjacentLandIds = coast.map((l) => l.id);
      for (const l of coast) l.adjacentLandIds.push(land.id);
    } else if (!open && mayClose && land.adjacentLandIds.length) {
      land.adjacentLandIds = [];
      for (const l of coast) l.adjacentLandIds = l.adjacentLandIds.filter((id) => id !== land.id);
    }
  }
}

export function getLandsWithinRange(
  state: GameState,
  originLandIds: string[],
  maxRange: number
): string[] {
  const visited = new Map<string, number>();
  const queue: { id: string; dist: number }[] = [];

  for (const id of originLandIds) {
    if (state.lands[id] && !visited.has(id)) {
      visited.set(id, 0);
      queue.push({ id, dist: 0 });
    }
  }

  while (queue.length > 0) {
    const curr = queue.shift()!;
    if (curr.dist >= maxRange) continue;
    const land = state.lands[curr.id];
    if (!land) continue;
    for (const adj of land.adjacentLandIds) {
      if (!visited.has(adj) && state.lands[adj]) {
        visited.set(adj, curr.dist + 1);
        queue.push({ id: adj, dist: curr.dist + 1 });
      }
    }
  }

  return Array.from(visited.keys());
}

export function matchesLandFilter(
  land: LandState,
  filter?: LandFilterType
): boolean {
  switch (filter ?? 'any') {
    case 'any':
      return true;
    case 'coastal':
      return land.isCoastal;
    case 'inland':
      return !land.isCoastal;
    case 'has_invaders':
      return land.invaders.length > 0;
    case 'no_invaders':
      return land.invaders.length === 0;
    case 'has_town_or_city':
      return land.invaders.some((u) => u.type === 'town' || u.type === 'city');
    case 'has_dahan':
      return land.dahan > 0;
    case 'has_blight':
      return land.blight > 0;
    case 'no_blight':
      return land.blight === 0;
    case 'jungle_or_sands':
      return land.terrain === 'jungle' || land.terrain === 'sands';
    case 'jungle_or_wetlands':
      return land.terrain === 'jungle' || land.terrain === 'wetlands';
    case 'mountain_or_wetlands':
      return land.terrain === 'mountain' || land.terrain === 'wetlands';
    case 'wetlands_or_sands':
      return land.terrain === 'wetlands' || land.terrain === 'sands';
    case 'mountain_or_jungle':
      return land.terrain === 'mountain' || land.terrain === 'jungle';
    case 'mountain':
      return land.terrain === 'mountain';
    case 'coastal_or_wetlands':
      return land.isCoastal || land.terrain === 'wetlands';
    case 'has_city':
      return land.invaders.some((u) => u.type === 'city');
    case 'dahan_or_invaders':
      return land.dahan > 0 || land.invaders.length > 0;
    default:
      return true;
  }
}

export function getValidTargetLands(
  state: GameState,
  player: PlayerState,
  targetDef: PowerTargetDef,
  useShadowsReach: boolean,
  extraRange = 0
): string[] {
  if (targetDef.targetType !== 'land') return [];

  if (
    useShadowsReach &&
    player.spiritId === 'shadows' &&
    player.energy >= 1
  ) {
    return Object.values(state.lands)
      .filter((l) => l.dahan > 0 && matchesLandFilter(l, targetDef.landFilter))
      .map((l) => l.id);
  }

  // Entwined Power lets Spirits target from each other's Presence.
  const sources = [player, ...state.players.filter(p => player.entwinedWith?.includes(p.id))];
  const origins = Object.values(state.lands)
    .filter((l) => {
      if (!inPlay(l)) return false;
      if (targetDef.fromTerrain && l.terrain !== targetDef.fromTerrain) return false;
      if (targetDef.fromSacredSite) return sources.some(p => isSacredSite(p, l));
      return sources.some(p => (l.presence[p.id] ?? 0) > 0);
    })
    .map((l) => l.id);

  if (origins.length === 0) return [];
  const effectiveRange = Math.max(0, targetDef.range + (player.bonusRange ?? 0) + extraRange);
  const inRange = getLandsWithinRange(state, origins, effectiveRange);
  if (player.coastalRange) {
    for (const id of getLandsWithinRange(state, origins, effectiveRange + player.coastalRange)) {
      if (state.lands[id].isCoastal && !inRange.includes(id)) inRange.push(id);
    }
  }
  return inRange.filter((id) => matchesLandFilter(state.lands[id], targetDef.landFilter));
}

export function getPresenceCountForPlayer(
  state: GameState,
  playerId: string
): number {
  return landsWithPresence(state, playerId).reduce((total, land) => total + land.presence[playerId], 0);
}

export function hasMovableInLand(land: LandState, types: MovableTokenType[]): boolean {
  return types.some(type => countMovable(land, type) > 0);
}

export function countMovable(land: LandState, type: MovableTokenType): number {
  if (type === 'dahan') return land.dahan;
  if (type === 'beasts') return land.beasts ?? 0;
  if (type === 'blight') return land.blight;
  return land.invaders.filter(unit => unit.type === type).length;
}

/** Invaders a Push may still move. */
/** How many pieces of each allowed type this Push can still move. */
export function pushCounts(land: LandState | undefined, push: { allowedTypes: MovableTokenType[]; unitIds?: string[] }): { type: MovableTokenType; count: number }[] {
  if (!land) return [];
  return push.allowedTypes
    .map((type) => ({ type, count: push.unitIds ? pushableUnits(land, push).filter((u) => u.type === type).length : countMovable(land, type) }))
    .filter(({ count }) => count > 0);
}

export function pushableUnits(land: LandState, push: { allowedTypes: MovableTokenType[]; unitIds?: string[] }): InvaderUnit[] {
  return land.invaders.filter((u) => push.allowedTypes.includes(u.type) && (!push.unitIds || push.unitIds.includes(u.id)));
}

/** Dahan Insurrection: a Dahan that moves strikes where its move ends. */
function trackRaid(state: GameState, from: LandState, to: LandState): void {
  if (state.scenario !== 'insurrection') return;
  const raids = state.raids ??= {};
  // Dahan look alike, so one that has not moved yet goes first.
  if ((raids[from.id] ?? 0) >= from.dahan) raids[from.id] = from.dahan - 1;
  raids[to.id] = (raids[to.id] ?? 0) + 1;
}

/** Moves 1 Dahan. The Spirit whose effect moves it may bring Presence along (Ally of the Dahan). */
export function moveDahan(state: GameState, from: LandState, to: LandState, moverId?: string): void {
  trackRaid(state, from, to);
  from.dahan -= 1;
  to.dahan += 1;
  // Thunderspeaker's Ally of the Dahan: its Presence may follow any Dahan leaving its land.
  // Asked right after the current move (script: ally_of_the_dahan).
  void moverId;
  for (const p of state.players) {
    if (p.spiritId !== 'thunderspeaker' || !(from.presence[p.id] ?? 0) || from.id === to.id) continue;
    state.pendingQueue.unshift({
      type: 'effect_step', playerId: p.id, script: 'ally_of_the_dahan', step: 0,
      data: { name: 'Ally of the Dahan', from: from.id, to: to.id, v: 2 },
    });
  }
}

export function removePresence(land: LandState, playerId: string): void {
  land.presence[playerId] = (land.presence[playerId] ?? 0) - 1;
  if (land.presence[playerId] <= 0) delete land.presence[playerId];
}

/** Destroyed Presence leaves the board, but some Powers and Spirits can bring it back. */
export function destroyPresence(state: GameState, land: LandState, playerId: string, count = 1): void {
  for (let i = 0; i < count && (land.presence[playerId] ?? 0) > 0; i++) {
    removePresence(land, playerId);
    const player = state.players.find(p => p.id === playerId);
    if (player) player.destroyedPresence = (player.destroyedPresence ?? 0) + 1;
  }
}

/** A Push or Gather that can no longer move anything. */
export function moveIsStale(state: GameState, p: PendingInteraction): boolean {
  if (p.type === 'push_tokens') {
    const land = state.lands[p.sourceLandId];
    if (!land) return true;
    const left = p.unitIds ? pushableUnits(land, p).length > 0 : hasMovableInLand(land, p.allowedTypes);
    const to = (p.destLandIds ?? land.adjacentLandIds).filter(id => state.lands[id] && land.adjacentLandIds.includes(id));
    return !left || !to.length;
  }
  if (p.type === 'gather_tokens') {
    const land = state.lands[p.targetLandId];
    return !land || !hasMovableInAdjacent(state, land, p.allowedTypes);
  }
  return false;
}

export function movePresence(from: LandState, to: LandState, playerId: string): void {
  removePresence(from, playerId);
  to.presence[playerId] = (to.presence[playerId] ?? 0) + 1;
}

export function hasMovableInAdjacent(state: GameState, land: LandState, types: MovableTokenType[]): boolean {
  return land.adjacentLandIds.some(id => state.lands[id] && hasMovableInLand(state.lands[id], types));
}

export function queuePending(
  state: GameState,
  interaction: PendingInteraction,
  front = false
): void {
  if (interaction.type === 'effect_step') {
    state.pendingQueue.push(interaction);
  } else if (!state.pending) {
    state.pending = interaction;
  } else if (front) {
    // It belongs to the answer just given, so it comes before the question that has moved up meanwhile.
    state.pendingQueue.unshift(state.pending);
    state.pending = interaction;
  } else {
    state.pendingQueue.push(interaction);
  }
}

export function advancePending(state: GameState): void {
  // A waiting effect step runs in settleEffects, after the current answer has been applied.
  const take = () => state.pendingQueue[0]?.type === 'effect_step' ? null : state.pendingQueue.shift() ?? null;
  state.pending = take();
  // Earlier effects can move the last eligible piece before an optional Gather begins.
  while (
    (state.pending?.type === 'gather_tokens' && !state.pending.onCompleteTag &&
    !hasMovableInAdjacent(state, state.lands[state.pending.targetLandId], state.pending.allowedTypes)) ||
    (state.pending?.type === 'push_tokens' && state.pending.unitIds &&
    !pushableUnits(state.lands[state.pending.sourceLandId], state.pending).length)
  ) {
    state.pending = take();
  }
}

/** Fear from a Power counts as generated in its target land. Pass null for Fear that has no land of its own. */
export function addFear(state: GameState, amount: number, landId: string | null | undefined = state.power?.landId): void {
  if (amount <= 0 || state.winner) return;
  state.totalFearGenerated += amount;
  const land = state.power && landId ? state.lands[landId] : undefined;
  if (land?.dread) {
    land.defend += amount;
    addLog(state, 'power', `Dread Apparitions added Defend ${amount} in ${land.id}.`);
  }

  let remaining = amount;
  while (remaining > 0) {
    if (remaining < state.fearPool) {
      state.fearPool -= remaining;
      remaining = 0;
    } else {
      remaining -= state.fearPool;
      state.fearPool = state.fearPoolMax;
      if (state.fearDeck.length > 0) {
        const earned = state.fearDeck.shift()!;
        state.earnedFearCards.push(earned);
        const [, middle, last] = fearDeckSizes(state);
        const prevTerror = state.terrorLevel;
        if (state.scenario === 'terror') { /* only the Ritual raises it */ }
        else if (state.fearDeck.length <= last) state.terrorLevel = 3;
        else if (state.fearDeck.length <= middle + last) state.terrorLevel = 2;

        addLog(
          state,
          'fear',
          state.scenario === 'terror'
            ? `Fear Card earned! (${state.earnedFearCards.length} waiting for the Ritual of Terror)`
            : `Fear Card earned! (${state.earnedFearCards.length} pending for next Invader Phase)`
        );
        if (state.terrorLevel > prevTerror) {
          addLog(
            state,
            'fear',
            `Terror Level increased to Level ${state.terrorLevel}!`
          );
        }
        if (state.fearDeck.length === 0 && state.scenario === 'insurrection') {
          state.uprising ??= 'due';
          addLog(state, 'fear', 'The Fear Deck is empty. The Dahan rise up across the island!');
        } else if (state.fearDeck.length === 0 && state.scenario !== 'terror') {
          state.winner = 'spirits';
          state.phase = 'game_over';
          state.winLossReason =
            'Fear Victory! The Invaders flee the island in utter terror after the Fear Deck was emptied.';
          addLog(state, 'system', state.winLossReason);
          return;
        }
      }
    }
  }
  checkVictoryDefeat(state);
}

/** Damage on an Invader, counting what one of Bringer's Powers has only dreamed so far. */
export function unitDamage(state: GameState, unit: InvaderUnit): number {
  return unit.damage + (state.power?.dream?.hurt[unit.id] ?? 0);
}

export function healthLeft(state: GameState, unit: InvaderUnit): number {
  return invaderHealth(state, unit) - unitDamage(state, unit);
}

/** Invaders a Power can still hurt. Bringer's Powers pass over those they already "destroyed". */
export function strikable(state: GameState, land: LandState | undefined): InvaderUnit[] {
  const done = state.power?.dream?.done;
  return (land?.invaders ?? []).filter((u) => !done?.includes(u.id));
}

/** Deals Damage to one Invader and destroys it if that is enough. Returns true if it was really destroyed. */
export function hurtInvader(state: GameState, landId: string, unit: InvaderUnit, amount: number): boolean {
  const dream = state.power?.dream;
  if (dream) dream.hurt[unit.id] = (dream.hurt[unit.id] ?? 0) + amount;
  else unit.damage += amount;
  return healthLeft(state, unit) <= 0 && destroyInvaderUnit(state, landId, unit.id) !== null;
}

/** Dahan destroyed outright, wounded ones last unless `woundedFirst`. Bringer's Powers leave Dahan alone. */
export function destroyDahan(state: GameState, land: LandState, count = Infinity): number {
  if (state.power?.dream || land.dahanWarded) return 0;
  const lost = Math.min(land.dahan, count);
  land.dahan -= lost;
  noteAvenged(land, lost, state);
  return lost;
}

function dreamOfDestroying(state: GameState, land: LandState, unit: InvaderUnit): void {
  const dream = state.power!.dream!;
  if (dream.done.includes(unit.id)) return;
  dream.done.push(unit.id);
  const fear = unit.type === 'city' ? 5 : unit.type === 'town' ? 2 : 0;
  const name = unit.type === 'city' ? 'City' : unit.type === 'town' ? 'Town' : 'Explorer';
  addLog(state, 'power', `Nightmares haunt a ${name} in ${land.id}${fear ? ` (+${fear} Fear)` : ''}.`.replace('a Explorer', 'an Explorer'));
  addFear(state, fear, land.id);
  if (unit.type === 'city' || state.winner || !land.adjacentLandIds.length) return;
  const open = [state.pending, ...state.pendingQueue].find(
    (p) => p?.type === 'push_tokens' && p.unitIds && p.sourceLandId === land.id
  );
  if (open?.type === 'push_tokens' && open.unitIds) {
    open.unitIds.push(unit.id);
    open.maxCount += 1;
    return;
  }
  queuePending(state, {
    type: 'push_tokens', playerId: state.power!.playerId, sourceLandId: land.id, allowedTypes: ['explorer', 'town'],
    maxCount: 1, movedCount: 0, title: 'To Dream a Thousand Deaths: Push each Invader your Power would destroy',
    pushedIntoInvaderLand: false, required: true, unitIds: [unit.id],
  });
}

/** Destroys an Invader by drowning. Ocean's Hungry Grasp trades the drowned Health for Energy. */
export function drownInvader(state: GameState, landId: string, unitId: string): void {
  const drowned = destroyInvaderUnit(state, landId, unitId, true);
  const ocean = state.players.find((p) => p.spiritId === 'ocean');
  if (!drowned || !ocean) return;
  const name = drowned.type === 'city' ? 'City' : drowned.type === 'town' ? 'Town' : 'Explorer';
  const health = (ocean.drowned ?? 0) + invaderMaxHp(drowned.type);
  const energy = Math.floor(health / state.players.length);
  ocean.drowned = health % state.players.length;
  ocean.energy += energy;
  addLog(state, 'power', `1 ${name} drowned${energy ? ` (+${energy} Energy for ${ocean.name})` : ''}.`);
}

/** Invaders and Dahan that were moved into an Ocean drown. */
export function drownAdrift(state: GameState): void {
  for (const land of Object.values(state.lands)) {
    if (!land.isOcean) continue;
    for (const unit of [...land.invaders]) drownInvader(state, land.id, unit.id);
    if (land.dahan > 0) {
      addLog(state, 'power', `${land.dahan} Dahan drowned in the Ocean of board ${land.boardId}.`);
      noteAvenged(land, land.dahan, state);
      land.dahan = 0;
    }
    land.dahanDamage = 0;
  }
}

/** `real` destroys even while one of Bringer's Powers resolves: drowning and lost Health are not its doing. */
export function destroyInvaderUnit(
  state: GameState,
  landId: string,
  unitId: string,
  real = false
): InvaderUnit | null {
  const land = state.lands[landId];
  if (!land) return null;
  const idx = land.invaders.findIndex((u) => u.id === unitId);
  if (idx === -1) return null;
  if (state.power?.dream && !real) {
    dreamOfDestroying(state, land, land.invaders[idx]);
    return null;
  }
  const [removed] = land.invaders.splice(idx, 1);
  state.stats.invadersDestroyed += 1;
  if (removed.type !== 'explorer') noteAvenged(land, 1, state);
  if (state.scenario === 'insurrection' && removed.type !== 'explorer') {
    (state.reprisals ??= []).push({ from: landId, type: removed.type === 'city' ? 'town' : 'explorer' });
  }
  const fear = invaderFearOnDestroy(removed.type);
  if (fear > 0) {
    addFear(state, fear, null);
  }
  if (land.portents) {
    const extra = land.portents;
    land.portents = 0;
    addFear(state, extra);
    addLog(state, 'power', `Portents of Disaster generated ${extra} Fear in ${landId}.`);
  }
  checkVictoryDefeat(state);
  return removed;
}

export function destroyInvaderOfType(
  state: GameState,
  landId: string,
  type: InvaderUnit['type']
): InvaderUnit | null {
  const land = state.lands[landId];
  if (!land) return null;
  const matches = strikable(state, land)
    .filter((u) => u.type === type)
    .sort((a, b) => unitDamage(state, b) - unitDamage(state, a));
  if (matches.length === 0) return null;
  return destroyInvaderUnit(state, landId, matches[0].id);
}

export function removeInvaderOfType(
  state: GameState,
  landId: string,
  type: InvaderUnit['type']
): InvaderUnit | null {
  // Remove does NOT grant Fear (official Spirit Island rule)
  const land = state.lands[landId];
  if (!land) return null;
  const idx = land.invaders.findIndex((u) => u.type === type);
  if (idx === -1) return null;
  const [removed] = land.invaders.splice(idx, 1);
  checkVictoryDefeat(state);
  return removed;
}

export function dealDamageToEachInvader(
  state: GameState,
  landId: string,
  damagePerUnit: number,
  types?: InvaderUnit['type'][]
): number {
  const land = state.lands[landId];
  if (!land || damagePerUnit <= 0) return 0;
  let destroyedCount = 0;

  for (const unit of strikable(state, land)) {
    if (types && !types.includes(unit.type)) continue;
    if (hurtInvader(state, landId, unit, damagePerUnit)) destroyedCount += 1;
  }
  return destroyedCount;
}

export function autoDistributeDamage(
  state: GameState,
  landId: string,
  amount: number
): { destroyed: number; fearExtra: number } {
  const land = state.lands[landId];
  if (!land || amount <= 0) return { destroyed: 0, fearExtra: 0 };

  let rem = amount;
  let destroyed = 0;

  // Greedy optimal: finish highest-value units we can actually kill (City > Town > Explorer), then wound highest remaining
  while (rem > 0 && strikable(state, land).length > 0) {
    const targets = strikable(state, land);
    const killable = targets
      .map((u) => ({
        unit: u,
        hpLeft: healthLeft(state, u),
        priority: u.type === 'city' ? 3 : u.type === 'town' ? 2 : 1,
      }))
      .filter((x) => x.hpLeft <= rem)
      .sort((a, b) => b.priority - a.priority || a.hpLeft - b.hpLeft);

    if (killable.length > 0) {
      const target = killable[0];
      rem -= target.hpLeft;
      destroyInvaderUnit(state, landId, target.unit.id);
      destroyed += 1;
    } else {
      // Can't kill any remaining unit; wound the highest-priority one
      const highest = targets.sort(
        (a, b) => invaderMaxHp(b.type) - invaderMaxHp(a.type)
      )[0];
      hurtInvader(state, landId, highest, rem);
      rem = 0;
    }
  }

  return { destroyed, fearExtra: 0 };
}

export function applyDamageOrPrompt(
  state: GameState,
  playerId: string,
  landId: string,
  amount: number,
  title: string,
  fearOnDestroy?: number
): void {
  const targets = strikable(state, state.lands[landId]);
  if (amount <= 0 || targets.length === 0) return;

  const totalHpLeft = targets.reduce((sum, u) => sum + healthLeft(state, u), 0);
  const dreaming = Boolean(state.power?.dream);

  // A lone Invader leaves nothing to choose, and Bringer's dreamed destruction
  // converts immediately to Fear/Push. Otherwise, with several Invaders the
  // player may waste excess Damage on one to spare another, so prompt below.
  if (amount >= totalHpLeft && (targets.length === 1 || dreaming)) {
    const count = targets.length;
    const ids = targets.map((u) => u.id);
    for (const id of ids) {
      destroyInvaderUnit(state, landId, id);
    }
    addLog(
      state,
      'power',
      dreaming
        ? `${title} haunted every Invader in ${landId}.`
        : `${title} dealt ${amount} Damage in ${landId}, wiping all ${count} ${count === 1 ? 'Invader' : 'Invaders'}!`
    );
    if (fearOnDestroy && count > 0) {
      addFear(state, fearOnDestroy);
    }
    return;
  }

  // If only 1 invader exists, apply directly!
  if (targets.length === 1) {
    const u = targets[0];
    if (hurtInvader(state, landId, u, amount)) {
      addLog(state, 'power', `${title} destroyed a ${u.type} in ${landId}.`);
      if (fearOnDestroy) addFear(state, fearOnDestroy);
    } else {
      addLog(
        state,
        'power',
        `${title} dealt ${amount} ${dreaming ? 'dreamed ' : ''}Damage to ${u.type} in ${landId}.`
      );
    }
    return;
  }

  queuePending(state, {
    type: 'assign_damage',
    playerId,
    landId,
    remainingDamage: amount,
    totalDamage: amount,
    title,
    fearOnDestroy,
  });
}

export function addBlightToLand(
  state: GameState,
  landId: string,
  allowCascade = true,
  harmsPresence = true
): void {
  const land = state.lands[landId];
  if (!land || state.winner) return;

  if (land.preventBlight) {
    addLog(
      state,
      'power',
      `Infinite Vitality prevented Blight from being added to ${landId}!`
    );
    return;
  }

  const hadBlightBefore = land.blight > 0;
  land.blight += 1;
  state.blightPool -= 1;
  state.stats.blightAdded += 1;

  // Destroy 1 presence of each Spirit in this land
  for (const player of state.players) {
    if (harmsPresence && (land.presence[player.id] ?? 0) > 0) {
      destroyPresence(state, land, player.id);
      addLog(
        state,
        'blight',
        `Blight in ${landId} destroyed 1 Presence of ${player.name}!`
      );
    }
  }

  addLog(state, 'blight', `1 Blight added to ${landId} (Blight Pool: ${Math.max(0, state.blightPool)}).`);

  // Check Blight Pool exhaustion / Blighted Island flip
  if (state.blightPool <= 0) {
    if (!state.isBlightedIsland && state.useBlightedIslandCard && state.blightCardId) {
      const card = BLIGHT_CARDS[state.blightCardId];
      state.isBlightedIsland = true;
      state.blightPool = (card.blightPerPlayer - (state.scenario === 'blitz' ? 1 : 0)) * state.players.length;
      addLog(
        state,
        'blight',
        `THE ISLAND IS BLIGHTED! Revealed "${card.name}": ${card.immediateText}`
      );
      if (card.immediateEffect) {
        queuePending(state, {
          type: 'effect_step',
          playerId: state.players[0].id,
          script: `blight:${card.id}`,
          step: 0,
          data: { v: 2 },
        });
      }
    } else {
      state.blightPool = 0;
      state.winner = 'invaders';
      state.phase = 'game_over';
      state.winLossReason =
        'Blight Defeat! The Blight Pool has been exhausted and the island is ruined.';
      addLog(state, 'system', state.winLossReason);
      return;
    }
  }

  checkVictoryDefeat(state);
  if (state.winner) return;

  // Cascade blight if land already had blight
  if (hadBlightBefore && allowCascade && land.adjacentLandIds.length > 0) {
    addLog(
      state,
      'blight',
      `Blight cascades from ${landId}! Choose an adjacent land to receive 1 Blight.`
    );
    queuePending(state, {
      type: 'blight_cascade',
      sourceLandId: landId,
      validLandIds: [...land.adjacentLandIds],
      remainingQueue: [],
    });
  }
}

export function removeBlightFromLand(state: GameState, landId: string): boolean {
  const land = state.lands[landId];
  if (!land || land.blight <= 0) return false;
  land.blight -= 1;
  state.blightPool += 1;
  addLog(state, 'power', `Removed 1 Blight from ${landId} (Blight Pool: ${state.blightPool}).`);
  return true;
}

export function addLandToken(state: GameState, land: LandState, token: 'wilds' | 'disease' | 'beasts'): void {
  land[token] = (land[token] ?? 0) + 1;
  const name = token === 'wilds' ? 'Wilds' : token === 'beasts' ? 'Beasts' : 'Disease';
  addLog(state, 'power', `Added 1 ${name} to ${land.id}.`);
}

export function preventInvaderAction(state: GameState, land: LandState, token: 'wilds' | 'disease'): boolean {
  const count = land[token] ?? 0;
  if (count === 0) return false;
  land[token] = count - 1;
  const effect = token === 'wilds' ? 'Wilds prevented an Explore' : 'Disease prevented a Build';
  addLog(state, 'invader', `${effect} in ${land.id}.`);
  return true;
}

export function landMatchesInvaderCard(
  land: LandState,
  card: InvaderCard | null
): boolean {
  if (!card || land.isOcean) return false;
  if (card.terrain === 'coastal') return land.isCoastal;
  if (
    card.terrain === 'jungle' ||
    card.terrain === 'mountain' ||
    card.terrain === 'sands' ||
    card.terrain === 'wetlands'
  ) {
    return land.terrain === card.terrain;
  }
  const parts = card.terrain.split('_');
  return parts.includes(land.terrain);
}

export function checkVictoryDefeat(state: GameState): void {
  if (state.winner) return;

  // Defeat: any Spirit has 0 Presence on the island
  for (const player of state.players) {
    if (state.ritualing) break; // the third Ritual of Terror wins before its cost can lose
    if (getPresenceCountForPlayer(state, player.id) <= 0) {
      state.winner = 'invaders';
      state.phase = 'game_over';
      state.winLossReason = `Spirit Defeat! ${player.name} (${SPIRITS[player.spiritId].name}) has no Presence left on the island.`;
      addLog(state, 'system', state.winLossReason);
      return;
    }
  }

  if (state.scenario === 'insurrection') return; // judged once each effect has settled

  // Victory based on Terror Level
  let explorers = 0;
  let towns = 0;
  let cities = 0;
  for (const land of Object.values(state.lands)) {
    for (const u of land.invaders) {
      if (u.type === 'explorer') explorers++;
      else if (u.type === 'town') towns++;
      else if (u.type === 'city') cities++;
    }
  }

  if (state.terrorLevel === 1 && explorers + towns + cities === 0) {
    state.winner = 'spirits';
    state.phase = 'game_over';
    state.winLossReason =
      'Terror Level I Victory! Every single Invader has been driven from the island!';
    addLog(state, 'system', state.winLossReason);
  } else if (state.terrorLevel === 2 && towns + cities === 0) {
    state.winner = 'spirits';
    state.phase = 'game_over';
    state.winLossReason =
      'Terror Level II Victory! All Towns and Cities have been destroyed!';
    addLog(state, 'system', state.winLossReason);
  } else if (state.terrorLevel === 3 && cities === 0) {
    state.winner = 'spirits';
    state.phase = 'game_over';
    state.winLossReason =
      'Terror Level III Victory! Every Invader City has fallen!';
    addLog(state, 'system', state.winLossReason);
  }
}
