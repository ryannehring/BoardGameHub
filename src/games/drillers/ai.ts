import { CGE_RULES, getDrillerCardDef, MINERAL_INFO, UPGRADE_COSTS } from './data';
import {
  activateFreeMoveUp,
  activateMechTorso,
  advanceToNextPlayer,
  breakBarrier,
  buyShopCard,
  checkEndgameTrigger,
  checkMilestones,
  completeUpkeep,
  convertFuelToDrill,
  convertFuelToMove,
  discardHandCardForCredits,
  drillCorridor,
  finishOperations,
  finishSurfacing,
  getActivePlayer,
  getAvailableBatteryTiles,
  getCargoCap,
  getFreeHoldLimit,
  getFuelCap,
  getMineralSellPrice,
  getTopDeckCard,
  hasPermanent,
  mineMineral,
  moveMech,
  playCardForEffect,
  playCardForFuel,
  repairCard,
  sellAllMineralsOnSurface,
  sellMineral,
  upgradeMechGauge,
} from './engine';
import type { DrillersState, MineralType } from './types';

function cloneState(state: DrillersState): DrillersState {
  return JSON.parse(JSON.stringify(state)) as DrillersState;
}

function mineralValue(m: MineralType): number {
  return MINERAL_INFO[m].credits;
}

/**
 * Official-style MAYDAY Corporate Solo Bot (1★..4★ difficulty).
 * Operates via streamlined Corp turns: sweeps shop, descends, breaks barriers/corridors,
 * extracts high-value minerals, claims milestones, and drives the collapse clock!
 */
export function executeCorpBotTurn(state: DrillersState): DrillersState {
  if (state.finished) return state;
  const next = cloneState(state);
  const bot = getActivePlayer(next);
  if (!bot.isCorpBot) return state;

  const diff = next.settings.soloDifficulty; // 1..4
  const actions: string[] = [];

  // 1. Cycle the Shop (removes lowest-cost Basic or highest-cost Advanced card depending on turn)
  if (next.turn % 2 === 0 && next.advancedShop.length > 0 && next.advancedDeck.length > 0) {
    const removed = next.advancedShop.shift();
    if (removed) actions.push(`sweeps ${getDrillerCardDef(removed.defId).name} from Advanced Shop`);
  } else if (next.basicShop.length > 0 && next.basicDeck.length > 0) {
    const removed = next.basicShop.shift();
    if (removed) actions.push(`sweeps ${getDrillerCardDef(removed.defId).name} from Basic Shop`);
  }

  // 2. Move toward the deepest locked barrier or any revealed floor with unexcavated corridors
  const revealedFloors = next.floors.filter((f) => f.revealed);
  const deepestRevealed = revealedFloors[revealedFloors.length - 1];
  const nextLockedFloor = next.floors.find((f) => !f.revealed && f.barrier && !f.barrier.broken);
  const currentFloorObj = bot.floor > 0 ? next.floors[bot.floor - 1] : null;
  const currentHasCorridor = currentFloorObj?.corridors.some((c) => !c.excavated) ?? false;

  if (nextLockedFloor && bot.floor === nextLockedFloor.level - 1 && (next.round >= nextLockedFloor.level - 1 || diff >= 3)) {
    // Smash the barrier!
    const b = nextLockedFloor.barrier!;
    b.broken = true;
    nextLockedFloor.revealed = true;
    bot.floor = nextLockedFloor.level;
    bot.barriersBroken += 1;
    if (bot.floor > bot.deepestFloorReached) bot.deepestFloorReached = bot.floor;
    bot.progressTiles.push({
      id: b.id,
      name: b.name,
      kind: 'barrier',
      floor: nextLockedFloor.level,
      vp: b.vp,
    });
    if (b.expandsAdvancedShop && !next.advancedShopExpanded) {
      next.advancedShopExpanded = true;
    }
    actions.push(`smashes ${b.name} (+${b.vp} VP) into Floor ${nextLockedFloor.level}`);
  } else if (bot.floor < deepestRevealed.level && (nextLockedFloor || !currentHasCorridor)) {
    bot.floor = Math.min(deepestRevealed.level, bot.floor + (diff >= 3 ? 2 : 1));
    if (bot.floor > bot.deepestFloorReached) bot.deepestFloorReached = bot.floor;
    actions.push(`descends to Floor ${bot.floor}`);
  } else if (!currentHasCorridor) {
    // Move toward another revealed floor that still has unexcavated corridors
    const targetFloor = [...revealedFloors]
      .reverse()
      .find((f) => f.corridors.some((c) => !c.excavated));
    if (targetFloor && targetFloor.level !== bot.floor) {
      const step = diff >= 3 ? 2 : 1;
      bot.floor =
        targetFloor.level < bot.floor
          ? Math.max(targetFloor.level, bot.floor - step)
          : Math.min(targetFloor.level, bot.floor + step);
      actions.push(`relocates to Floor ${bot.floor}`);
    }
  }

  // 3. Excavate an unexcavated corridor on current floor (if didn't just smash a barrier, or diff >= 4)
  const currFloor = bot.floor > 0 ? next.floors[bot.floor - 1] : null;
  if (currFloor && currFloor.revealed) {
    const corridor = currFloor.corridors.find((c) => !c.excavated);
    const shouldExcavate =
      corridor &&
      (diff >= 2 || next.round % 2 === 1) &&
      (actions.every((a) => !a.includes('smashes')) || diff >= 4);

    if (shouldExcavate && corridor) {
      corridor.excavated = true;
      currFloor.minerals.push(...corridor.spawnsMinerals);
      bot.progressTiles.push({
        id: corridor.id,
        name: corridor.name,
        kind: 'corridor',
        floor: currFloor.level,
        vp: corridor.vp,
      });
      actions.push(`excavates ${corridor.name} (+${corridor.vp} VP)`);
    }

    // 4. Mine highest-value mineral(s) on current floor
    const mineCount = diff >= 3 ? 2 : 1;
    for (let i = 0; i < mineCount; i++) {
      if (currFloor.minerals.length === 0) break;
      let bestIdx = 0;
      for (let j = 1; j < currFloor.minerals.length; j++) {
        if (mineralValue(currFloor.minerals[j]) > mineralValue(currFloor.minerals[bestIdx])) {
          bestIdx = j;
        }
      }
      const [taken] = currFloor.minerals.splice(bestIdx, 1);
      const pts = Math.max(1, Math.round(mineralValue(taken) / 2));
      bot.botMineralsVP += pts;
      if (taken === 'ruby') bot.rubiesOrEmeraldsCollected += 2;
      else if (taken === 'emerald') bot.rubiesOrEmeraldsCollected += 1;
      actions.push(`extracts ${MINERAL_INFO[taken].name} (+${pts} VP)`);
    }
  }

  // Refill shops
  while (next.basicShop.length < 4 && next.basicDeck.length > 0) {
    const c = next.basicDeck.pop();
    if (c) next.basicShop.push(c);
  }
  const advTarget = next.advancedShopExpanded ? 5 : 3;
  while (next.advancedShop.length < advTarget && next.advancedDeck.length > 0) {
    const c = next.advancedDeck.pop();
    if (c) next.advancedShop.push(c);
  }

  next.log.unshift({
    id: next.nextLogId++,
    turn: next.turn,
    playerName: bot.name,
    category: 'system',
    text: `🤖 MAYDAY (★${diff}): ${actions.join('; ') || 'scans tunnels'}.`,
  });

  checkMilestones(next, bot);
  checkEndgameTrigger(next, bot);
  advanceToNextPlayer(next);
  next.version++;
  return next;
}

/**
 * Step-by-step tactical AI for regular AI Drillers in 2–4P games.
 */
export function takeAiDrillerStep(state: DrillersState): DrillersState {
  if (state.finished) return state;
  const player = getActivePlayer(state);
  if (player.isCorpBot) {
    return executeCorpBotTurn(state);
  }

  // === UPKEEP PHASE ===
  if (state.phase === 'upkeep') {
    const freeLimit = getFreeHoldLimit(player);
    const ranked = [...player.hand]
      .filter((c) => getDrillerCardDef(c.defId).kind !== 'damage')
      .sort((a, b) => getDrillerCardDef(b.defId).cost - getDrillerCardDef(a.defId).cost);
    const hold = ranked.slice(0, freeLimit).map((c) => c.uid);
    return completeUpkeep(state, hold);
  }

  // === SURFACING PHASE ===
  if (state.phase === 'surfacing') {
    // 1. Sell all Storage minerals first
    if (player.cargo.length > 0) {
      return sellAllMineralsOnSurface(state);
    }

    // 2. Repair Damage or Worn Actuator if free repair or affordable paid Surface Repair (5 Cr)
    const canRepairNow =
      state.pool.repairs > 0 ||
      (!state.pool.surfaceRepairedPaid && player.credits >= CGE_RULES.surfacePaidRepairCost);
    if (canRepairNow) {
      const junkTarget = findJunkCardToRepair(player);
      if (junkTarget) {
        return repairCard(state, junkTarget.zone, junkTarget.uid, state.pool.repairs === 0);
      }
    }

    // 2b. Discard a Damage card from hand for +2 Credits if we can't repair it now
    const damageInHand = player.hand.find((c) => getDrillerCardDef(c.defId).kind === 'damage');
    if (damageInHand) {
      return discardHandCardForCredits(state, damageInHand.uid);
    }

    // 3. Buy highest-value affordable Advanced (battery-gated) or Basic card
    const availableBatteries = getAvailableBatteryTiles(player).sort((a, b) => a.vp - b.vp);
    const hasBattery = availableBatteries.length > 0;
    const allShop = [
      ...state.advancedShop.map((c) => ({ tier: 'advanced' as const, card: c })),
      ...state.basicShop.map((c) => ({ tier: 'basic' as const, card: c })),
    ]
      .filter((item) => {
        const def = getDrillerCardDef(item.card.defId);
        if (def.cost > player.credits) return false;
        if ((item.tier === 'advanced' || def.requiresBattery) && !hasBattery) return false;
        return true;
      })
      .sort((a, b) => {
        const da = getDrillerCardDef(a.card.defId);
        const db = getDrillerCardDef(b.card.defId);
        return db.vp * 3 + db.cost - (da.vp * 3 + da.cost);
      });

    // Upgrade Fuel or Cargo if affordable & beneficial
    const fuelUpgradeCost = player.fuelCapLevel < 3 ? UPGRADE_COSTS[player.fuelCapLevel] : 999;
    const cargoUpgradeCost = player.cargoCapLevel < 3 ? UPGRADE_COSTS[player.cargoCapLevel] : 999;

    if (
      player.credits >= fuelUpgradeCost &&
      player.fuelCapLevel <= player.cargoCapLevel &&
      player.fuelCapLevel < 2
    ) {
      return upgradeMechGauge(state, 'fuel');
    }
    if (player.credits >= cargoUpgradeCost && player.cargoCapLevel < 2) {
      return upgradeMechGauge(state, 'cargo');
    }
    if (allShop.length > 0 && (player.credits >= 4 || allShop[0].tier === 'basic' || getDrillerCardDef(allShop[0].card.defId).cost === 0)) {
      const pick = allShop[0];
      const def = getDrillerCardDef(pick.card.defId);
      const batteryId =
        pick.tier === 'advanced' || def.requiresBattery ? availableBatteries[0]?.id : undefined;
      return buyShopCard(state, pick.tier, pick.card.uid, false, batteryId);
    }
    if (player.credits >= fuelUpgradeCost) {
      return upgradeMechGauge(state, 'fuel');
    }
    if (player.credits >= cargoUpgradeCost) {
      return upgradeMechGauge(state, 'cargo');
    }
    return finishSurfacing(state);
  }

  // === OPERATIONS PHASE ===
  // 1. Use free Repair points immediately if available
  if (state.pool.repairs > 0) {
    const junk = findJunkCardToRepair(player);
    if (junk) return repairCard(state, junk.zone, junk.uid, false);
  }

  // 2. Use Remote Sell charges immediately if carrying Storage cargo
  if (state.pool.remoteSells > 0 && player.cargo.length > 0) {
    let bestIdx = 0;
    for (let i = 1; i < player.cargo.length; i++) {
      if (getMineralSellPrice(player, player.cargo[i]) > getMineralSellPrice(player, player.cargo[bestIdx])) {
        bestIdx = i;
      }
    }
    return sellMineral(state, bestIdx, false, true);
  }

  // Decide whether we want to head back to Surface (full cargo, low fuel, or final round!)
  const cargoCap = getCargoCap(player);
  const cargoFull = player.cargo.length >= cargoCap;
  const shouldAscend =
    player.floor > 0 &&
    (cargoFull ||
      (player.fuel <= 2 && player.hand.length === 0) ||
      (state.finalTurnsRemaining !== null && player.floor <= state.pool.moves + 2));

  // 3. Use free Mag-Lev Ascent Winch if ascending
  if (shouldAscend && !player.freeMoveUpUsedThisTurn && hasPermanent(player, 'free-move-up')) {
    return activateFreeMoveUp(state);
  }

  // 4. Play cards from hand
  if (player.hand.length > 0) {
    // First play 0-fuel-cost fuel gain cards (High-Octane, Fusion Core)
    const fuelCard = player.hand.find((c) => {
      const def = getDrillerCardDef(c.defId);
      return (
        !def.effect.overflowMineralCost &&
        def.fuelCost === 0 &&
        (def.effect.fuelGain ?? 0) > 0 &&
        player.fuel < getFuelCap(player)
      );
    });
    if (fuelCard) return playCardForEffect(state, fuelCard.uid);

    // If low on fuel (< 3), burn weakest burnable card for Fuel
    if (player.fuel < 3) {
      const burnable = [...player.hand]
        .filter((c) => getDrillerCardDef(c.defId).burnFuel > 0)
        .sort((a, b) => getDrillerCardDef(a.defId).cost - getDrillerCardDef(b.defId).cost);
      if (burnable.length > 0) {
        return playCardForFuel(state, burnable[0].uid);
      }
    }

    // Play highest-impact affordable effect card (skip Damage unless plenty of fuel)
    const playable = [...player.hand]
      .filter((c) => {
        const def = getDrillerCardDef(c.defId);
        if (def.effect.overflowMineralCost) {
          return player.cargo.length > 0 && !shouldAscend;
        }
        if (def.kind === 'damage') return player.fuel >= 4;
        return player.fuel >= def.fuelCost;
      })
      .sort((a, b) => {
        const da = getDrillerCardDef(a.defId);
        const db = getDrillerCardDef(b.defId);
        const scoreA =
          (shouldAscend ? (da.effect.moves ?? 0) * 4 : (da.effect.drills ?? 0) * 3 + (da.effect.moves ?? 0) * 2) +
          (da.effect.draw ?? 0) * 3;
        const scoreB =
          (shouldAscend ? (db.effect.moves ?? 0) * 4 : (db.effect.drills ?? 0) * 3 + (db.effect.moves ?? 0) * 2) +
          (db.effect.draw ?? 0) * 3;
        return scoreB - scoreA;
      });
    if (playable.length > 0) {
      const chosen = playable[0];
      const def = getDrillerCardDef(chosen.defId);
      if (def.effect.overflowMineralCost) {
        // Shunt cheapest cargo mineral to Overflow
        let cheapestIdx = 0;
        for (let i = 1; i < player.cargo.length; i++) {
          if (mineralValue(player.cargo[i]) < mineralValue(player.cargo[cheapestIdx])) {
            cheapestIdx = i;
          }
        }
        return playCardForEffect(state, chosen.uid, cheapestIdx);
      }
      return playCardForEffect(state, chosen.uid);
    }

    // Otherwise burn a card for fuel if fuel isn't maxed
    if (player.fuel < getFuelCap(player)) {
      const burnable = player.hand.find((c) => getDrillerCardDef(c.defId).burnFuel > 0);
      if (burnable) return playCardForFuel(state, burnable.uid);
    }
  }

  // 5. Activate Mech Torso ability if useful & affordable
  if (!player.torsoUsedThisTurn) {
    if (player.mechId === 'strider' && player.fuel >= 1) return activateMechTorso(state);
    if (player.mechId === 'hauler' && player.floor >= 2) return activateMechTorso(state);
    if (player.mechId === 'titan' && player.fuel >= 1) return activateMechTorso(state);
    if (player.mechId === 'vector' && player.fuel >= 2) return activateMechTorso(state);
  }

  // 6. Spend Drills on current floor: break barrier below, excavate corridor, or mine minerals!
  if (state.pool.drills > 0) {
    // Can break barrier directly below?
    if (player.floor >= 2 && player.floor < state.floors.length) {
      const nextFloor = state.floors[player.floor];
      if (
        !nextFloor.revealed &&
        nextFloor.barrier &&
        !nextFloor.barrier.broken &&
        state.pool.drills >= nextFloor.barrier.drillCost
      ) {
        return breakBarrier(state, nextFloor.level);
      }
    }

    if (player.floor >= 1) {
      const currFloor = state.floors[player.floor - 1];
      // Excavate corridor if affordable
      const corridor = currFloor.corridors
        .filter((c) => !c.excavated && c.drillCost <= state.pool.drills)
        .sort((a, b) => b.vp - a.vp)[0];
      if (corridor) {
        return drillCorridor(state, currFloor.level, corridor.id);
      }
      // Mine best mineral on floor if Storage has room
      if (currFloor.minerals.length > 0 && player.cargo.length < cargoCap) {
        let bestIdx = 0;
        for (let i = 1; i < currFloor.minerals.length; i++) {
          if (mineralValue(currFloor.minerals[i]) > mineralValue(currFloor.minerals[bestIdx])) {
            bestIdx = i;
          }
        }
        return mineMineral(state, currFloor.level, bestIdx);
      }
    }
  }

  // 7. Spend Moves
  if (state.pool.moves > 0) {
    if (shouldAscend && player.floor > 0) {
      return moveMech(state, 'up');
    }
    // Move down if next floor is revealed and there is actual work below (prevents Surface <-> Floor 1 ping-pong)
    if (player.floor < state.floors.length && state.floors[player.floor].revealed) {
      const currFloor = player.floor > 0 ? state.floors[player.floor - 1] : null;
      const currHasUnexcavated = currFloor?.corridors.some((c) => !c.excavated) ?? false;
      const currHasGoodMineral =
        player.cargo.length < cargoCap &&
        (currFloor?.minerals.some((m) => mineralValue(m) >= 5) ?? false);
      const hasWorkBelow = state.floors.slice(player.floor).some((fl, relIdx) => {
        if (!fl.revealed) return false;
        const absIdx = player.floor + relIdx;
        const nextSealedBelow =
          absIdx + 1 < state.floors.length &&
          !state.floors[absIdx + 1].revealed &&
          Boolean(state.floors[absIdx + 1].barrier && !state.floors[absIdx + 1].barrier!.broken);
        return (
          fl.corridors.some((c) => !c.excavated) ||
          (player.cargo.length < cargoCap && fl.minerals.length > 0) ||
          nextSealedBelow
        );
      });
      if (
        hasWorkBelow &&
        ((player.floor === 0 && !cargoFull) || (!currHasUnexcavated && !currHasGoodMineral))
      ) {
        return moveMech(state, 'down');
      }
    }
    // If on a depleted floor and can't go deeper, head up!
    if (player.floor > 0) {
      const currFloor = state.floors[player.floor - 1];
      const nextBlocked =
        player.floor >= state.floors.length || !state.floors[player.floor].revealed;
      if (
        currFloor.minerals.length === 0 &&
        currFloor.corridors.every((c) => c.excavated) &&
        nextBlocked
      ) {
        return moveMech(state, 'up');
      }
    }
  }

  // 8. Default Fuel Conversions (-3 Fuel -> +1 Move, -4 Fuel -> +1 Drill) when useful
  if (state.pool.moves === 0 && player.fuel >= CGE_RULES.defaultMoveFuelCost) {
    if (shouldAscend && player.floor > 0) {
      return convertFuelToMove(state);
    }
    if (player.floor === 0 && !cargoFull && state.floors[0].revealed) {
      return convertFuelToMove(state);
    }
  }
  if (player.floor >= 1 && player.fuel >= CGE_RULES.defaultDrillFuelCost) {
    const currFloor = state.floors[player.floor - 1];
    const nextFloor = player.floor < state.floors.length ? state.floors[player.floor] : null;
    const canFinishBarrier =
      nextFloor &&
      !nextFloor.revealed &&
      nextFloor.barrier &&
      !nextFloor.barrier.broken &&
      nextFloor.barrier.drillCost === state.pool.drills + 1;
    const canFinishCorridor = currFloor.corridors.some(
      (c) => !c.excavated && c.drillCost === state.pool.drills + 1
    );
    if (canFinishBarrier || canFinishCorridor) {
      return convertFuelToDrill(state);
    }
  }

  // 9. Use Drone to sell a Storage mineral while underground if hold is full
  if (player.floor > 0 && player.dronesReady > 0 && cargoFull && player.cargo.length > 0) {
    let bestIdx = 0;
    for (let i = 1; i < player.cargo.length; i++) {
      if (getMineralSellPrice(player, player.cargo[i]) > getMineralSellPrice(player, player.cargo[bestIdx])) {
        bestIdx = i;
      }
    }
    return sellMineral(state, bestIdx, false, true);
  }

  // 10. Finish Operations (enters Surfacing if on Floor 0, otherwise Upkeep)
  return finishOperations(state);
}

function findJunkCardToRepair(
  player: ReturnType<typeof getActivePlayer>
): { zone: 'hand' | 'discard' | 'played' | 'top-deck'; uid: string } | null {
  const top = getTopDeckCard(player);
  const pools: Array<{ zone: 'hand' | 'discard' | 'played' | 'top-deck'; cards: typeof player.hand }> = [
    { zone: 'discard', cards: player.discard },
    { zone: 'played', cards: player.played },
    { zone: 'hand', cards: player.hand },
    { zone: 'top-deck', cards: top ? [top] : [] },
  ];
  // First priority: Hull Damage (-2 VP)
  for (const p of pools) {
    const dmg = p.cards.find((c) => getDrillerCardDef(c.defId).kind === 'damage');
    if (dmg) return { zone: p.zone, uid: dmg.uid };
  }
  // Second priority: Worn Actuator (-1 VP)
  for (const p of pools) {
    const clunker = p.cards.find((c) => c.defId === 'start-clunker');
    if (clunker) return { zone: p.zone, uid: clunker.uid };
  }
  return null;
}
