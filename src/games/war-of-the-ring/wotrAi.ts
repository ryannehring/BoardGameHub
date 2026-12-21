import { EVENT_CARD_BY_ID } from './cardsData';
import { COMPANIONS, REGIONS, REGION_BY_ID } from './mapData';
import type { Side, WotrState } from './types';
import {
  FP_NATIONS,
  SHADOW_NATIONS,
  actionAdvancePolitics,
  actionAttack,
  actionDrawEventCard,
  actionHideFellowship,
  actionMoveArmy,
  actionMoveFellowship,
  actionMoveCharacters,
  actionMusterUnits,
  actionPlayEventCard,
  actionSeparateCompanion,
  actionSummonCharacter,
  canMoveArmyBetween,
  canPassActionTurn,
  canPlayEventCardWithDie,
  canSummonCharacter,
  confirmHuntAllocation,
  continueOrEndBattle,
  declareFellowship,
  discardExcessCard,
  endFellowshipPhase,
  enterMordor,
  getArmyUnitCount,
  getHuntAllocationBounds,
  getMusterTargetsForNation,
  getReachableRegionsForFellowship,
  getShadowEyesInHuntBox,
  getShortestDistance,
  getUnusedDice,
  otherSide,
  passActionTurn,
  resolveHuntDamageChoice,
  submitCombatCard,
  useElvenRing,
  type CharacterMove,
} from './wotrEngine';

export function getAiActingSide(state: WotrState): Side | null {
  if (state.winner || state.phase === 'game_over') return null;
  if (state.pendingHandDiscardSide) {
    return state.players[state.pendingHandDiscardSide].isAi ? state.pendingHandDiscardSide : null;
  }
  if (state.phase === 'hunt_damage') {
    return state.players.fp.isAi ? 'fp' : null;
  }
  if (state.phase === 'combat' && state.battle) {
    if (state.battle.step === 'choose_cards') {
      if (state.battle.fpCardId === null && state.players.fp.isAi) return 'fp';
      if (state.battle.shadowCardId === null && state.players.shadow.isAi) return 'shadow';
      return null;
    }
    return state.players[state.battle.attackerSide].isAi ? state.battle.attackerSide : null;
  }
  if (state.phase === 'fellowship_phase') {
    return state.players.fp.isAi ? 'fp' : null;
  }
  if (state.phase === 'hunt_allocation') {
    return state.players.shadow.isAi ? 'shadow' : null;
  }
  if (state.phase === 'action_resolution') {
    return state.players[state.activeSide].isAi ? state.activeSide : null;
  }
  return null;
}

function closestDistanceToMordorGate(regionId: string): number {
  return Math.min(
    getShortestDistance(regionId, 'minas_morgul'),
    getShortestDistance(regionId, 'morannon')
  );
}

function closestEnemyVpTarget(state: WotrState, fromId: string, side: Side): number {
  const enemy = otherSide(side);
  let best = 99;
  for (const r of REGIONS) {
    if (r.vp > 0 && r.nativeSide === enemy && state.regions[r.id].control !== side) {
      best = Math.min(best, getShortestDistance(fromId, r.id));
    }
  }
  return best;
}

export function takeWotrAiStep(state: WotrState): WotrState {
  const aiSide = getAiActingSide(state);
  if (!aiSide) return state;

  // 1. Hand-limit discard
  if (state.pendingHandDiscardSide === aiSide) {
    const hand = state.players[aiSide].hand;
    if (hand.length > 0) {
      return discardExcessCard(state, aiSide, hand[0]);
    }
  }

  // 2. Hunt Damage Absorption (FP)
  if (state.phase === 'hunt_damage' && state.pendingHunt && aiSide === 'fp') {
    const ph = state.pendingHunt;
    if (
      state.fellowship.guideId === 'gollum' &&
      !ph.willReveal &&
      !state.fellowship.revealed &&
      state.fellowship.mordorStep === null &&
      state.fellowship.corruption + ph.remainingDamage >= 9
    ) {
      return resolveHuntDamageChoice(state, 'gollum_reveal');
    }
    // Absorb with Companion if Corruption is dangerous (>= 6) or single hit >= 2 while Companions remain!
    if (
      state.fellowship.companions.length > 0 &&
      (state.fellowship.corruption + ph.remainingDamage >= 7 || ph.remainingDamage >= 2)
    ) {
      if (state.fellowship.guideId === 'gandalf_grey' && ph.remainingDamage >= 2) {
        return resolveHuntDamageChoice(state, 'guide');
      }
      return resolveHuntDamageChoice(state, 'random_companion');
    }
    return resolveHuntDamageChoice(state, 'ring');
  }

  // 3. Combat Decisions
  if (state.phase === 'combat' && state.battle) {
    const b = state.battle;
    if (b.step === 'choose_cards') {
      const hand = state.players[aiSide].hand;
      // Play a card in combat if hand >= 3 or strong combat effect in important battle
      const tDef = REGION_BY_ID[b.targetRegionId];
      const important = tDef.vp >= 1 || b.isSiege;
      if (hand.length >= 3 || (important && hand.length >= 1)) {
        return submitCombatCard(state, aiSide, hand[0]);
      }
      return submitCombatCard(state, aiSide, 'none');
    }
    // Attacker post-round choice: press attack if stronger or close to wiping defender!
    const atkArmy = state.regions[b.fromRegionId].army;
    const defArmy = b.isSiege
      ? state.regions[b.targetRegionId].besiegedArmy
      : state.regions[b.targetRegionId].army;
    const atkUnits = getArmyUnitCount(atkArmy);
    const defUnits = getArmyUnitCount(defArmy);
    if (b.isSiege) {
      const hasElite = atkArmy?.units.some((u) => u.elite > 0) ?? false;
      if (hasElite && atkUnits >= defUnits) {
        return continueOrEndBattle(state, 'press');
      }
      return continueOrEndBattle(state, 'cease');
    }
    if (atkUnits >= defUnits && atkUnits >= 2) {
      return continueOrEndBattle(state, 'press');
    }
    return continueOrEndBattle(state, 'cease');
  }

  // 4. Phase 2: Fellowship Phase (FP)
  if (state.phase === 'fellowship_phase' && aiSide === 'fp') {
    if (!state.fellowship.revealed && state.fellowship.mordorStep === null && state.fellowship.progress > 0) {
      const reachable = getReachableRegionsForFellowship(state, state.fellowship.progress);
      if (reachable.minas_morgul !== undefined || reachable.morannon !== undefined) {
        const entered = enterMordor(state);
        return endFellowshipPhase(entered);
      }
      // Declare in Lórien or another safe FP stronghold along the path if corruption >= 3 or progress >= 5
      if (state.fellowship.corruption >= 3 || state.fellowship.progress >= 5) {
        let bestReg: string | null = null;
        let bestDist = closestDistanceToMordorGate(state.fellowship.regionId);
        for (const rid of Object.keys(reachable)) {
          const d = closestDistanceToMordorGate(rid);
          const def = REGION_BY_ID[rid];
          const reg = state.regions[rid];
          const isSafeHaven =
            def &&
            (def.settlement === 'stronghold' || def.settlement === 'city') &&
            def.nativeSide === 'fp' &&
            reg.control === 'fp' &&
            !reg.besiegedArmy;
          if (d < bestDist && (isSafeHaven || state.fellowship.progress >= 6)) {
            bestDist = d;
            bestReg = rid;
          }
        }
        if (bestReg) {
          const declared = declareFellowship(state, bestReg);
          return endFellowshipPhase(declared);
        }
      }
    }
    return endFellowshipPhase(state);
  }

  // 5. Phase 3: Hunt Allocation (Shadow)
  if (state.phase === 'hunt_allocation' && aiSide === 'shadow') {
    const { min, max } = getHuntAllocationBounds(state);
    let desired = 1;
    if (state.fellowship.mordorStep !== null || state.fellowship.progress >= 4) {
      desired = 2;
    }
    if (state.fellowship.mordorStep !== null && state.fellowship.mordorStep >= 2) {
      desired = 3;
    }
    return confirmHuntAllocation(state, Math.max(min, Math.min(max, desired)));
  }

  // 6. Phase 5: Action Resolution
  if (state.phase === 'action_resolution') {
    const unused = getUnusedDice(state, aiSide);
    if (unused.length === 0) return state;

    if (aiSide === 'fp') {
      return takeFpActionStep(state, unused);
    }
    return takeShadowActionStep(state, unused);
  }

  return state;
}

function takeFpActionStep(state: WotrState, unused: ReturnType<typeof getUnusedDice>): WotrState {
  // Priority A: Hide revealed Fellowship immediately!
  if (state.fellowship.revealed) {
    const hideDie =
      state.fellowship.guideId === 'strider'
        ? unused[0]
        : unused.find((d) => d.face === 'character' || d.face === 'will_of_the_west');
    if (hideDie) {
      return actionHideFellowship(state, hideDie.id);
    }
    // Use an Elven Ring to convert a die to Character if Revealed in Mordor/danger!
    const fpRing = state.rings.find((r) => r.owner === 'fp');
    if (fpRing && !state.ringUsedThisTurn) {
      return useElvenRing(state, fpRing.id, unused[0].id, 'character');
    }
  }

  // Priority B: Crown Aragorn or Summon Gandalf the White with Will of the West!
  const willDie = unused.find((d) => d.face === 'will_of_the_west');
  if (willDie) {
    for (const hero of ['aragorn', 'gandalf_white'] as const) {
      const check = canSummonCharacter(state, hero);
      if (check.ok) {
        return actionSummonCharacter(state, willDie.id, hero, check.validRegionIds[0]);
      }
    }
  }

  // Priority C: Move the Fellowship toward Mount Doom when Hidden and Hunt risk is manageable!
  const charDie = unused.find((d) => d.face === 'character') ?? willDie;
  const eyes = getShadowEyesInHuntBox(state);
  if (
    charDie &&
    !state.fellowship.revealed &&
    (state.fellowship.corruption <= 8 || state.fellowship.mordorStep !== null || eyes <= 2)
  ) {
    // Separate Strider to Minas Tirith if within reach so Aragorn can be crowned!
    if (
      state.fellowship.companions.includes('strider') &&
      state.companions.aragorn.status === 'available' &&
      state.fellowship.mordorStep === null
    ) {
      const reach = getReachableRegionsForFellowship(
        state,
        state.fellowship.progress + COMPANIONS.strider.level
      );
      for (const gCity of ['minas_tirith', 'pelargir', 'dol_amroth']) {
        if (reach[gCity] !== undefined && state.regions[gCity].army?.side !== 'shadow') {
          return actionSeparateCompanion(state, charDie.id, 'strider', gCity);
        }
      }
    }
    return actionMoveFellowship(state, charDie.id);
  }

  // Priority D: Pass if fewer dice than Shadow to see Shadow's moves first
  if (canPassActionTurn(state) && state.fellowship.revealed === false && unused.length <= 2) {
    return passActionTurn(state);
  }

  // Priority E: Play helpful Event cards (healing corruption, special hunt tiles, mustering)
  for (const die of unused) {
    for (const cid of state.players.fp.hand) {
      if (canPlayEventCardWithDie(state, die, cid)) {
        const card = EVENT_CARD_BY_ID[cid];
        if (
          card.effectType === 'add_hunt_tile' ||
          (card.effectType === 'heal_corruption' && state.fellowship.corruption >= 2) ||
          card.effectType === 'muster_units' ||
          card.effectType === 'summon_ent_attack'
        ) {
          return actionPlayEventCard(state, die.id, cid);
        }
      }
    }
  }

  // Priority F: Muster units in Gondor / Rohan / Elves if At War, else advance Active Nations politically
  const musterDie = unused.find(
    (d) => d.face === 'muster' || d.face === 'muster_army' || d.face === 'will_of_the_west'
  );
  if (musterDie) {
    for (const nat of ['gondor', 'rohan', 'elves', 'dwarves', 'north'] as const) {
      if (state.politics[nat].step === 0) {
        const targets = getMusterTargetsForNation(state, nat);
        if (targets.length > 0) {
          if (state.reserves[nat].elite > 0) {
            const sh = targets.find((t) => REGION_BY_ID[t].settlement === 'stronghold' || REGION_BY_ID[t].settlement === 'city');
            if (sh) return actionMusterUnits(state, musterDie.id, nat, sh, 'elite');
          }
          if (state.reserves[nat].regular > 0) {
            return actionMusterUnits(state, musterDie.id, nat, targets[0], 'regular', targets[1]);
          }
        }
      }
    }
    for (const nat of ['gondor', 'rohan', 'elves', 'north', 'dwarves'] as const) {
      const pol = state.politics[nat];
      if (pol.step > 1 || (pol.step === 1 && pol.active)) {
        return actionAdvancePolitics(state, musterDie.id, nat);
      }
    }
  }

  // Priority G: Army counter-attack or reinforcement move
  const armyDie = unused.find(
    (d) => d.face === 'army' || d.face === 'muster_army' || d.face === 'will_of_the_west'
  );
  if (armyDie) {
    for (const r of REGIONS) {
      const reg = state.regions[r.id];
      if (reg.army?.side === 'fp' && getArmyUnitCount(reg.army) >= 3) {
        for (const nb of r.neighbors) {
          const chk = canMoveArmyBetween(state, 'fp', r.id, nb);
          const nbStack = state.regions[nb].army;
          if (chk.canAttack && nbStack && getArmyUnitCount(reg.army) > getArmyUnitCount(nbStack)) {
            return actionAttack(state, armyDie.id, r.id, nb);
          }
        }
      }
    }
  }

  // Priority H: Draw Event card if Event die
  const evDie = unused.find((d) => d.face === 'event' || d.face === 'will_of_the_west');
  if (evDie) {
    const kind = state.players.fp.characterDeck.length >= state.players.fp.strategyDeck.length ? 'character' : 'strategy';
    return actionDrawEventCard(state, evDie.id, kind);
  }

  // Fallback: play any playable card or use Elven Ring to turn a stuck die into Character!
  for (const die of unused) {
    for (const cid of state.players.fp.hand) {
      if (canPlayEventCardWithDie(state, die, cid)) {
        return actionPlayEventCard(state, die.id, cid);
      }
    }
  }
  const fpRing = state.rings.find((r) => r.owner === 'fp');
  if (fpRing && !state.ringUsedThisTurn && !state.fellowship.revealed) {
    return useElvenRing(state, fpRing.id, unused[0].id, 'character');
  }

  // Consume remaining unusable die gracefully by drawing/logging pass
  const fallback = cloneFallbackConsumeDie(state, unused[0].id);
  return fallback;
}

function takeShadowActionStep(state: WotrState, unused: ReturnType<typeof getUnusedDice>): WotrState {
  // Priority A: Summon Witch-king / Saruman / Mouth of Sauron for permanent extra Action Dice!
  const musterDie = unused.find((d) => d.face === 'muster' || d.face === 'muster_army');
  if (musterDie) {
    for (const minion of ['witch_king', 'saruman', 'mouth_of_sauron'] as const) {
      const check = canSummonCharacter(state, minion);
      if (check.ok) {
        return actionSummonCharacter(state, musterDie.id, minion, check.validRegionIds[0]);
      }
    }
  }

  // Priority B: Advance Sauron, Isengard, and Southrons to At War!
  if (musterDie) {
    for (const nat of SHADOW_NATIONS) {
      if (state.politics[nat].step > 0) {
        return actionAdvancePolitics(state, musterDie.id, nat);
      }
    }
  }

  // Priority C: Play high-impact Corruption / Hunt Tile / Muster Event cards!
  for (const die of unused) {
    for (const cid of state.players.shadow.hand) {
      if (canPlayEventCardWithDie(state, die, cid)) {
        const card = EVENT_CARD_BY_ID[cid];
        if (
          card.effectType === 'add_hunt_tile' ||
          card.effectType === 'corruption_attack' ||
          card.effectType === 'muster_units'
        ) {
          return actionPlayEventCard(state, die.id, cid);
        }
      }
    }
  }

  // Priority D: Attack adjacent / besieged Free Peoples Strongholds & Cities when Shadow has superior force!
  const attackDie = unused.find(
    (d) => d.face === 'army' || d.face === 'muster_army' || d.face === 'character'
  );
  if (attackDie) {
    // Check ongoing sieges first
    for (const r of REGIONS) {
      const reg = state.regions[r.id];
      if (
        reg.army?.side === 'shadow' &&
        reg.besiegedArmy?.side === 'fp' &&
        (attackDie.face !== 'character' || reg.army.nazgul > 0 || reg.army.minions.length > 0) &&
        getArmyUnitCount(reg.army) >= getArmyUnitCount(reg.besiegedArmy)
      ) {
        return actionAttack(state, attackDie.id, r.id, r.id);
      }
    }
    // Check adjacent attacks on FP settlements / armies
    let bestAtk: { from: string; to: string; score: number } | null = null;
    for (const r of REGIONS) {
      const reg = state.regions[r.id];
      if (!reg.army || reg.army.side !== 'shadow') continue;
      if (attackDie.face === 'character' && reg.army.nazgul === 0 && reg.army.minions.length === 0) continue;
      const myCount = getArmyUnitCount(reg.army);
      if (myCount < 2) continue;

      for (const nb of r.neighbors) {
        const chk = canMoveArmyBetween(state, 'shadow', r.id, nb);
        if (!chk.canAttack) continue;
        const defCount = getArmyUnitCount(state.regions[nb].army);
        if (myCount >= defCount) {
          const nbDef = REGION_BY_ID[nb];
          const score = (myCount - defCount) * 3 + nbDef.vp * 8;
          if (!bestAtk || score > bestAtk.score) {
            bestAtk = { from: r.id, to: nb, score };
          }
        }
      }
    }
    if (bestAtk) {
      return actionAttack(state, attackDie.id, bestAtk.from, bestAtk.to);
    }
  }

  // Priority E: March Shadow Armies closer to unconquered Free Peoples VP Cities & Strongholds!
  const armyDie = unused.find((d) => d.face === 'army' || d.face === 'muster_army');
  if (armyDie) {
    let bestMove: { from: string; to: string; score: number } | null = null;
    for (const r of REGIONS) {
      const reg = state.regions[r.id];
      if (!reg.army || reg.army.side !== 'shadow' || getArmyUnitCount(reg.army) < 2) continue;
      const curDist = closestEnemyVpTarget(state, r.id, 'shadow');
      for (const nb of r.neighbors) {
        const chk = canMoveArmyBetween(state, 'shadow', r.id, nb);
        if (!chk.canMove) continue;
        const nextDist = closestEnemyVpTarget(state, nb, 'shadow');
        const nbDef = REGION_BY_ID[nb];
        const captureBonus =
          nbDef.vp > 0 && nbDef.nativeSide === 'fp' && state.regions[nb].control !== 'shadow' ? 25 : 0;
        const gain = (curDist - nextDist) * 5 + captureBonus + getArmyUnitCount(reg.army);
        if (gain > 0 && (!bestMove || gain > bestMove.score)) {
          bestMove = { from: r.id, to: nb, score: gain };
        }
      }
    }
    if (bestMove) {
      return actionMoveArmy(state, armyDie.id, bestMove.from, bestMove.to);
    }
  }

  // Priority F: Muster reinforcements in Sauron / Isengard / Southron strongholds!
  if (musterDie) {
    for (const nat of SHADOW_NATIONS) {
      if (state.politics[nat].step === 0) {
        const targets = getMusterTargetsForNation(state, nat);
        if (targets.length > 0) {
          if (state.reserves[nat].elite > 0) {
            const sh = targets.find((t) => REGION_BY_ID[t].settlement === 'stronghold' || REGION_BY_ID[t].settlement === 'city');
            if (sh) return actionMusterUnits(state, musterDie.id, nat, sh, 'elite');
          }
          if (state.reserves[nat].regular > 0) {
            return actionMusterUnits(state, musterDie.id, nat, targets[0], 'regular', targets[1]);
          }
        }
      }
    }
  }

  // Priority G: Character die — one die moves any or all Nazgûl and Minions. Fly a Nazgûl onto the Fellowship's
  // region (for Hunt re-rolls), and send loose Nazgûl to lead the biggest Shadow armies that have no leader.
  const charDie = unused.find((d) => d.face === 'character');
  if (charDie) {
    const plan: CharacterMove[] = [];
    const planned = (rid: string) => plan.filter((m) => m.from === rid).length;
    const tryAdd = (move: CharacterMove) => {
      if (actionMoveCharacters(state, charDie.id, [...plan, move]) !== state) plan.push(move);
    };

    const fRid = state.fellowship.regionId;
    const fDef = REGION_BY_ID[fRid];
    const fReg = state.regions[fRid];
    const canLandOnFellowship =
      !(fDef.settlement === 'stronghold' && fReg.control === 'fp' && !fReg.besiegedArmy) &&
      fReg.loneNazgul === 0 &&
      (fReg.army?.nazgul ?? 0) === 0;
    if (canLandOnFellowship) {
      const nazSrc = REGIONS.find((r) => {
        if (r.id === fRid) return false;
        const rg = state.regions[r.id];
        return rg.loneNazgul > 0 || (rg.army?.side === 'shadow' && rg.army.nazgul > 1);
      });
      if (nazSrc) tryAdd({ who: 'nazgul', from: nazSrc.id, to: fRid });
    }

    const leaderless = REGIONS.filter((r) => {
      const a = state.regions[r.id].army;
      return a?.side === 'shadow' && a.nazgul === 0 && a.minions.length === 0 && getArmyUnitCount(a) >= 3;
    }).sort((a, b) => getArmyUnitCount(state.regions[b.id].army) - getArmyUnitCount(state.regions[a.id].army));
    for (const target of leaderless) {
      const src = REGIONS.find(
        (r) => r.id !== target.id && r.id !== fRid && state.regions[r.id].loneNazgul - planned(r.id) > 0
      );
      if (!src) break;
      tryAdd({ who: 'nazgul', from: src.id, to: target.id });
    }

    if (plan.length) {
      const moved = actionMoveCharacters(state, charDie.id, plan);
      if (moved !== state) return moved;
    }
  }

  // Priority H: Event die — draw Character or Strategy card
  const evDie = unused.find((d) => d.face === 'event');
  if (evDie) {
    const kind = state.players.shadow.characterDeck.length >= state.players.shadow.strategyDeck.length ? 'character' : 'strategy';
    return actionDrawEventCard(state, evDie.id, kind);
  }

  // Play any legal card in hand
  for (const die of unused) {
    for (const cid of state.players.shadow.hand) {
      if (canPlayEventCardWithDie(state, die, cid)) {
        return actionPlayEventCard(state, die.id, cid);
      }
    }
  }

  void FP_NATIONS;
  return cloneFallbackConsumeDie(state, unused[0].id);
}

function cloneFallbackConsumeDie(state: WotrState, dieId: string): WotrState {
  const next = structuredClone(state);
  const die = next.dice.find((d) => d.id === dieId);
  if (die) die.used = true;
  const opp = otherSide(next.activeSide);
  if (getUnusedDice(next, opp).length > 0) {
    next.activeSide = opp;
  } else if (getUnusedDice(next, next.activeSide).length === 0) {
    // Trigger end-of-round via pass/advance using a benign draw or next round
    return confirmRoundRolloverIfDone(next);
  }
  return next;
}

function confirmRoundRolloverIfDone(state: WotrState): WotrState {
  // Use actionDrawEventCard on a synthetic temporary event die so engine's exact victory-check & round-advance runs!
  state.dice.push({
    id: `rollover_${state.round}`,
    side: state.activeSide,
    face: 'event',
    used: false,
    inHuntBox: false,
  });
  return actionDrawEventCard(state, `rollover_${state.round}`, 'strategy');
}
