import { ALL_POWERS, BLIGHT_CARDS } from './powers';
import { SPIRITS } from './spirits';
import { PRUSSIA } from './prussia';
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
  state.log.unshift({
    id: `log_${state.turn}_${state.log.length}_${state.nextUnitSeq}`,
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

/** Health including a Fear card that weakens Invaders by their Strife. */
export function invaderHealth(state: GameState, unit: InvaderUnit): number {
  const max = invaderMaxHp(unit.type);
  return state.strifeSapsHealth ? Math.max(1, max - (unit.strife ?? 0)) : max;
}

/** Attack this land would Ravage with. Invaders with Strife spend it instead of dealing Damage. */
export function ravageAttack(land: LandState): number {
  return land.invaders.reduce((sum, unit) => sum + (unit.strife ? 0 : invaderAttack(unit.type)), 0);
}

export function canRavage(land: LandState): boolean {
  return land.invaders.length > 0 && !land.skipInvaderActions && !land.skipRavage;
}

export function canBuild(land: LandState): boolean {
  return land.invaders.length > 0 && !land.skipInvaderActions && !land.skipBuild;
}

export function dahanHealth(land: LandState): number {
  return 2 + (land.dahanHealthBonus ?? 0);
}

/** Dahan destroyed by this much Damage, wounded Dahan first. */
export function dahanLossFrom(land: LandState, damage: number): { lost: number; wounds: number } {
  if (land.dahanInvulnerable || land.dahan <= 0 || damage <= 0) return { lost: 0, wounds: land.dahanDamage };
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
  return lost;
}

/** Cards that use up a card play. Aid from Lesser Spirits does not. */
export function cardPlaysUsed(player: PlayerState): number {
  return player.played.filter((id) => id !== player.aidCard).length;
}

export function powerThresholdMet(player: PlayerState, cardId: string): boolean {
  const threshold = ALL_POWERS[cardId]?.threshold;
  if (!threshold) return false;
  return Boolean(player.thresholdCards?.includes(cardId)) ||
    meetsElementThreshold(getPlayerElements(player), threshold.elements);
}

export function invaderAttack(type: InvaderUnit['type']): number {
  if (type === 'city') return 3;
  if (type === 'town') return 2;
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
  return spirit.playsTrack[Math.max(0, idx)].value + (player.extraPlays ?? 0);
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

  return counts;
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
      // A Spread of Rampant Green: Creeping Jungle Growth
      if (
        p.spiritId === 'green' &&
        (land.terrain === 'jungle' || land.terrain === 'wetlands') &&
        isSacredSite(p, land)
      ) {
        total += 2;
      }
      // Encompassing Ward
      if (p.encompassingWardDefend > 0) {
        total += p.encompassingWardDefend;
      }
    }
  }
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

  const origins = Object.values(state.lands)
    .filter((l) => {
      if (targetDef.fromTerrain && l.terrain !== targetDef.fromTerrain) return false;
      if (targetDef.fromSacredSite) return isSacredSite(player, l);
      return (l.presence[player.id] ?? 0) > 0;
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
  let total = 0;
  for (const land of Object.values(state.lands)) {
    total += land.presence[playerId] ?? 0;
  }
  return total;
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
    state.pendingQueue.unshift(interaction);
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
    state.pending?.type === 'gather_tokens' && !state.pending.onCompleteTag &&
    !hasMovableInAdjacent(state, state.lands[state.pending.targetLandId], state.pending.allowedTypes)
  ) {
    state.pending = take();
  }
}

export function addFear(state: GameState, amount: number): void {
  if (amount <= 0 || state.winner) return;
  state.totalFearGenerated += amount;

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
        const [, middle, last] = PRUSSIA[state.prussiaLevel ?? 0].fear;
        const prevTerror = state.terrorLevel;
        if (state.fearDeck.length <= last) state.terrorLevel = 3;
        else if (state.fearDeck.length <= middle + last) state.terrorLevel = 2;

        addLog(
          state,
          'fear',
          `Fear Card earned! (${state.earnedFearCards.length} pending for next Invader Phase)`
        );
        if (state.terrorLevel > prevTerror) {
          addLog(
            state,
            'fear',
            `Terror Level increased to Level ${state.terrorLevel}!`
          );
        }
        if (state.fearDeck.length === 0) {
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

export function destroyInvaderUnit(
  state: GameState,
  landId: string,
  unitId: string
): InvaderUnit | null {
  const land = state.lands[landId];
  if (!land) return null;
  const idx = land.invaders.findIndex((u) => u.id === unitId);
  if (idx === -1) return null;
  const [removed] = land.invaders.splice(idx, 1);
  state.stats.invadersDestroyed += 1;
  const fear = invaderFearOnDestroy(removed.type);
  if (fear > 0) {
    addFear(state, fear);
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
  const matches = land.invaders
    .filter((u) => u.type === type)
    .sort((a, b) => b.damage - a.damage);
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
  const toDestroy: string[] = [];

  for (const unit of land.invaders) {
    if (types && !types.includes(unit.type)) continue;
    unit.damage += damagePerUnit;
    if (unit.damage >= invaderHealth(state, unit)) {
      toDestroy.push(unit.id);
    }
  }

  for (const id of toDestroy) {
    if (destroyInvaderUnit(state, landId, id)) {
      destroyedCount += 1;
    }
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
  while (rem > 0 && land.invaders.length > 0) {
    const killable = land.invaders
      .map((u) => ({
        unit: u,
        hpLeft: invaderHealth(state, u) - u.damage,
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
      const highest = [...land.invaders].sort(
        (a, b) => invaderMaxHp(b.type) - invaderMaxHp(a.type)
      )[0];
      highest.damage += rem;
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
  const land = state.lands[landId];
  if (!land || amount <= 0 || land.invaders.length === 0) return;

  const totalHpLeft = land.invaders.reduce(
    (sum, u) => sum + (invaderHealth(state, u) - u.damage),
    0
  );

  // If damage wipes every invader in the land, auto-resolve cleanly!
  if (amount >= totalHpLeft) {
    const count = land.invaders.length;
    const ids = land.invaders.map((u) => u.id);
    for (const id of ids) {
      destroyInvaderUnit(state, landId, id);
    }
    addLog(
      state,
      'power',
      `${title} dealt ${amount} Damage in ${landId}, wiping all ${count} Invader(s)!`
    );
    if (fearOnDestroy && count > 0) {
      addFear(state, fearOnDestroy);
    }
    return;
  }

  // If only 1 invader exists, apply directly!
  if (land.invaders.length === 1) {
    const u = land.invaders[0];
    u.damage += amount;
    if (u.damage >= invaderHealth(state, u)) {
      destroyInvaderUnit(state, landId, u.id);
      addLog(state, 'power', `${title} destroyed a ${u.type} in ${landId}.`);
      if (fearOnDestroy) addFear(state, fearOnDestroy);
    } else {
      addLog(
        state,
        'power',
        `${title} dealt ${amount} Damage to ${u.type} in ${landId}.`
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
  allowCascade = true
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
    if ((land.presence[player.id] ?? 0) > 0) {
      land.presence[player.id] -= 1;
      if (land.presence[player.id] <= 0) {
        delete land.presence[player.id];
      }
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
      state.blightPool = card.blightPerPlayer * state.players.length;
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
          data: {},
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
  if (!card) return false;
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
    if (getPresenceCountForPlayer(state, player.id) <= 0) {
      state.winner = 'invaders';
      state.phase = 'game_over';
      state.winLossReason = `Spirit Defeat! ${player.name} (${SPIRITS[player.spiritId].name}) has no Presence left on the island.`;
      addLog(state, 'system', state.winLossReason);
      return;
    }
  }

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
