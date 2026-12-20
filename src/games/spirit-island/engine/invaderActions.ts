import {
  addBlightToLand,
  addLog,
  autoDistributeDamage,
  canRavage,
  damageDahan,
  getEffectiveDefend,
  invaderAttack,
  nextUnitId,
  preventInvaderAction,
  queuePending,
} from './coreOps';
import type { GameState, InvaderUnit, LandState } from './types';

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
  if (preventInvaderAction(state, land, 'disease')) return null;
  const towns = land.invaders.filter((u) => u.type === 'town').length;
  const cities = land.invaders.filter((u) => u.type === 'city').length;
  const built = towns > cities ? 'city' : 'town';
  addInvader(state, land, built);
  return built;
}

/** One Ravage in one land. `reduction` lowers the Invaders' Damage before Defend. */
export function ravageLand(state: GameState, land: LandState, reduction = 0): void {
  if (!canRavage(land)) return;
  if (land.ravageBecomesBuild) {
    land.ravageBecomesBuild = false;
    addLog(state, 'invader', `Call to Trade: the Ravage in ${land.id} becomes a Build.`);
    if (!land.skipBuild) buildInLand(state, land);
    return;
  }

  let rawAttack = 0;
  let strifeSpent = 0;
  for (const unit of land.invaders) {
    if (unit.strife) {
      unit.strife -= 1;
      strifeSpent += 1;
    } else {
      rawAttack += invaderAttack(unit.type);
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
  if (netDamage >= 2) addBlightToLand(state, land.id, true);
  if (state.winner) return;

  const dahanKilled = damageDahan(land, netDamage);
  if (dahanKilled > 0) {
    addLog(state, 'invader', `Ravage in ${land.id} killed ${dahanKilled} Dahan (${land.dahan} surviving).`);
  }

  // 2 Damage per surviving Dahan, or per Dahan before the Ravage if Words of Warning is active
  const strikingDahan = land.dahanStrikeSimultaneous ? preRavageDahan : land.dahan;
  if (strikingDahan > 0 && land.invaders.length > 0) {
    const counterDmg = strikingDahan * 2;
    const res = autoDistributeDamage(state, land.id, counterDmg);
    addLog(
      state,
      'power',
      `Dahan ${land.dahanStrikeSimultaneous ? 'struck simultaneously' : 'counterattacked'} in ${land.id} for ${counterDmg} Damage (${res.destroyed} Invader(s) destroyed)!`
    );
  }
}
