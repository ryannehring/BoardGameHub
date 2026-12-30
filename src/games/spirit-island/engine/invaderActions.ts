import {
  addBlightToLand,
  addLog,
  autoDistributeDamage,
  canBuild,
  canRavage,
  damageDahan,
  getEffectiveDefend,
  invaderAttack,
  landMatchesInvaderCard,
  nextUnitId,
  preventInvaderAction,
  queuePending,
} from './coreOps';
import { facing } from './adversaries';
import type { GameState, InvaderCard, InvaderUnit, LandState } from './types';

/** Put a new Invader in a land. Confounding Mists may Push it straight out again. */
export function addInvader(state: GameState, land: LandState, type: InvaderUnit['type']): void {
  land.invaders.push({ id: nextUnitId(state), type, damage: 0 });
  if (!land.mistsBy) return;
  queuePending(state, {
    type: 'push_tokens',
    playerId: land.mistsBy,
    sourceLandId: land.id,
    allowedTypes: [type],
    maxCount: 1,
    movedCount: 0,
    title: `Confounding Mists: Push the new ${type === 'city' ? 'City' : type === 'town' ? 'Town' : 'Explorer'}`,
    pushedIntoInvaderLand: false,
  });
}

/** One Build in one land. Returns what was built. */
export function buildInLand(state: GameState, land: LandState): 'town' | 'city' | null {
  const towns = land.invaders.filter((u) => u.type === 'town').length;
  const cities = land.invaders.filter((u) => u.type === 'city').length;
  const built = towns > cities ? 'city' : 'town';
  // Overseas Trade Seem Safer: a Build that would add a City adds nothing.
  if (built === 'city' && land.isCoastal && state.buildBans?.includes('coastal_city')) return null;
  if (preventInvaderAction(state, land, 'disease')) return null;
  addInvader(state, land, built);
  return built;
}

/** Every Build one Invader card causes. Lands are chosen before anything is built. */
export function buildForCard(state: GameState, card: InvaderCard, title = 'Build'): void {
  const built = { town: 0, city: 0 };
  const lands = Object.values(state.lands).filter((land) => landMatchesInvaderCard(land, card) && canBuild(state, land));
  for (const land of lands) {
    const type = buildInLand(state, land);
    if (type) built[type] += 1;
  }
  const parts = [
    built.town > 0 ? `${built.town} ${built.town === 1 ? 'Town' : 'Towns'}` : '',
    built.city > 0 ? `${built.city} ${built.city === 1 ? 'City' : 'Cities'}` : '',
  ].filter(Boolean);
  addLog(state, 'invader', `${title} (${card.label}): Built ${parts.length ? parts.join(' and ') : 'nothing'}.`);
}

export function canExploreInto(state: GameState, land: LandState): boolean {
  if (land.skipInvaderActions || land.skipExplore) return false;
  if (state.exploreAvoidsDahan && land.dahan >= 2) return false;
  if (land.isCoastal) return !state.exploreSkipsCoastal;
  return [land.id, ...land.adjacentLandIds].some((id) => {
    const source = state.lands[id];
    return source && !(state.diseaseHidesSource && source.disease) &&
      source.invaders.some((u) => u.type === 'town' || u.type === 'city');
  });
}

/** Adds an Explorer to each land the card reaches and returns those lands. */
export function exploreForCard(state: GameState, card: InvaderCard): string[] {
  const sources = Object.values(state.lands).filter((land) => landMatchesInvaderCard(land, card) && canExploreInto(state, land));
  return sources.filter((land) => {
    if (preventInvaderAction(state, land, 'wilds')) return false;
    addInvader(state, land, 'explorer');
    return true;
  }).map((land) => land.id);
}

/** One Ravage in one land. `reduction` lowers the Invaders' Damage before Defend. */
export function ravageLand(state: GameState, land: LandState, reduction = 0): void {
  // A Ravage is the Invaders' doing, even when one of Bringer's Powers causes it.
  if (state.power?.dream) delete state.power.dream;
  if (!canRavage(land)) return;
  if (land.ravageBecomesBuild) {
    land.ravageBecomesBuild = false;
    addLog(state, 'invader', `Call to Trade: the Ravage in ${land.id} becomes a Build.`);
    if (canBuild(state, land)) buildInLand(state, land);
    return;
  }

  let rawAttack = 0;
  let strifeSpent = 0;
  for (const unit of land.invaders) {
    if (unit.strife) {
      unit.strife -= 1;
      strifeSpent += 1;
    } else {
      rawAttack += invaderAttack(unit.type, state);
    }
  }
  if (strifeSpent > 0) {
    addLog(state, 'invader', `Strife kept ${strifeSpent} ${strifeSpent === 1 ? 'Invader' : 'Invaders'} from fighting in ${land.id}.`);
  }
  rawAttack = Math.max(0, rawAttack - reduction);
  const defend = getEffectiveDefend(state, land);
  const netDamage = Math.max(0, rawAttack - defend);
  addLog(
    state,
    'invader',
    `Ravage in ${land.id}: ${rawAttack} Attack - ${defend} Defend = ${netDamage} Net Damage.`
  );

  if (land.ravageTurnedBy) {
    addLog(state, 'power', `The Invaders of ${land.id} turn on their neighbors.`);
    queuePending(state, {
      type: 'effect_step',
      playerId: land.ravageTurnedBy,
      script: 'turned_ravage',
      step: 0,
      landId: land.id,
      data: { name: 'Instruments of their own Ruin', left: netDamage, splitLands: land.adjacentLandIds.join(',') },
    });
    return;
  }

  const preRavageDahan = land.dahan;

  // Damage to land -> Blight if >= 2
  const blightBefore = land.blight;
  if (netDamage >= 2) addBlightToLand(state, land.id, true);
  if (state.winner) return;
  if (netDamage >= 6 && facing(state, 'sweden', 1)) {
    addLog(state, 'invader', `Heavy mining: the Ravage in ${land.id} adds 1 more Blight.`);
    addBlightToLand(state, land.id, false, false);
    if (state.winner) return;
  }
  if (land.blight > blightBefore && facing(state, 'sweden', 5)) {
    queuePending(state, {
      type: 'effect_step', playerId: state.players[0].id, script: 'sweden_mining_rush', step: 0, landId: land.id, data: { name: 'Mining Rush' },
    });
  }

  const dahanKilled = damageDahan(land, netDamage);
  if (dahanKilled > 0) {
    addLog(state, 'invader', `Ravage in ${land.id} killed ${dahanKilled} Dahan (${land.dahan} surviving).`);
    // Thunderspeaker's Sworn to Victory: 1 of its Presence within 1 for each Dahan lost.
    for (const p of state.players) {
      if (p.spiritId !== 'thunderspeaker') continue;
      queuePending(state, {
        type: 'effect_step', playerId: p.id, script: 'sworn_to_victory', step: 0,
        data: { name: 'Sworn to Victory', land: land.id, left: dahanKilled, v: 2 },
      });
    }
  }

  // 2 Damage per surviving Dahan, or per Dahan before the Ravage if Words of Warning is active
  const strikingDahan = land.dahanStrikeSimultaneous ? preRavageDahan : land.dahan;
  if (strikingDahan > 0 && land.invaders.length > 0) {
    const counterDmg = strikingDahan * 2;
    const res = autoDistributeDamage(state, land.id, counterDmg);
    addLog(
      state,
      'power',
      `Dahan ${land.dahanStrikeSimultaneous ? 'struck simultaneously' : 'counterattacked'} in ${land.id} for ${counterDmg} Damage (${res.destroyed} ${res.destroyed === 1 ? 'Invader' : 'Invaders'} destroyed)!`
    );
  }
}
