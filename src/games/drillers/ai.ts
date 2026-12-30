import { CGE_RULES, getDrillerCardDef, MINERAL_INFO, UPGRADE_COSTS } from './data';
import {
  activateFreeMoveUp,
  activateMechTorso,
  addLog,
  addOre,
  amount,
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
  expandAdvancedShop,
  finishOperations,
  finishSurfacing,
  getActivePlayer,
  getAvailableBatteryTiles,
  getCargoCap,
  getFreeHoldLimit,
  getFuelCap,
  getMineralSellPrice,
  getTopDeckCard,
  getWinchesLeft,
  loadOre,
  logBarrier,
  logTunnel,
  mineMineral,
  moveMech,
  playCardForEffect,
  playCardForFuel,
  refillShops,
  repairCard,
  sellAllMineralsOnSurface,
  sellMineral,
  upgradeMechGauge,
} from './engine';
import type { DrillerPlayer, DrillersState, MineFloor, MineralType } from './types';

const mineralValue = (m: MineralType): number => MINERAL_INFO[m].credits;

/** Where the best one in a list is. */
function bestIndex<T>(list: readonly T[], worth: (item: T) => number): number {
  let best = 0;
  for (let i = 1; i < list.length; i++) if (worth(list[i]) > worth(list[best])) best = i;
  return best;
}

/** The points that MAYDAY gets for a piece of ore. */
const corpOreVP = (m: MineralType): number => Math.max(1, Math.round(mineralValue(m) / 2));

/**
 * MAYDAY, the rival of somebody who plays alone, has rules of its own: no cards, no fuel, no storage. In each
 * turn it takes a card out of the shop, goes down a floor or breaks a barrier, digs a tunnel and takes ore.
 * One call is one of these steps, so that people can follow it.
 */
function takeCorpBotStep(state: DrillersState): DrillersState {
  if (state.finished || !getActivePlayer(state).isCorpBot) return state;
  const next: DrillersState = JSON.parse(JSON.stringify(state));
  const bot = getActivePlayer(next);
  const level = next.settings.soloDifficulty; // 1..4
  const started = next.corpNext;
  delete next.corpNext;
  next.version++;

  const stop = (then: DrillersState['corpNext']) => {
    checkMilestones(next, bot);
    checkEndgameTrigger(next, bot);
    next.corpNext = then;
    return next;
  };

  if (!started) {
    bot.cargo = [];
    if (bot.cargoIds) bot.cargoIds = [];
    const [shop, deck] = next.turn % 2 === 0 && next.advancedShop.length > 0 && next.advancedDeck.length > 0
      ? [next.advancedShop, next.advancedDeck]
      : [next.basicShop, next.basicDeck];
    const removed = deck.length > 0 ? shop.shift() : undefined;
    if (removed) {
      refillShops(next);
      addLog(next, bot, 'system', `took ${getDrillerCardDef(removed.defId).name} out of the shop.`);
      return stop('move');
    }
  }
  if (!started || started === 'move') {
    const moved = moveCorpBot(next, bot, level);
    // After a barrier it has no time to dig as well, except at the highest level.
    if (moved) return stop(moved === 'barrier' && level < 4 ? 'ore' : 'dig');
  }
  const here = bot.floor > 0 ? next.floors[bot.floor - 1] : null;
  if (here && started !== 'ore' && started !== 'more-ore' && started !== 'end') {
    const tunnel = here.corridors.find((c) => !c.excavated);
    if (tunnel && (level >= 2 || next.round % 2 === 1)) {
      tunnel.excavated = true;
      addOre(next, here, tunnel.spawnsMinerals);
      bot.progressTiles.push({ id: tunnel.id, name: tunnel.name, kind: 'corridor', floor: here.level, vp: tunnel.vp });
      logTunnel(next, bot, tunnel, [amount(tunnel.vp, 'point')]);
      return stop('ore');
    }
  }
  if (here && started !== 'end' && here.minerals.length > 0) {
    const taken = loadOre(bot, here, bestIndex(here.minerals, mineralValue));
    const points = corpOreVP(taken);
    bot.botMineralsVP += points;
    if (taken === 'ruby') bot.rubiesOrEmeraldsCollected += 2;
    else if (taken === 'emerald') bot.rubiesOrEmeraldsCollected += 1;
    addLog(next, bot, 'mine', `took ${MINERAL_INFO[taken].one}: +${amount(points, 'point')}.`, { ore: true });
    return stop(level >= 3 && started !== 'more-ore' ? 'more-ore' : 'end');
  }
  advanceToNextPlayer(next);
  return next;
}

/** Down to the next barrier and through it, or to a floor where there still is something to dig. */
function moveCorpBot(state: DrillersState, bot: DrillerPlayer, level: number): 'barrier' | 'moved' | null {
  const open = state.floors.filter((f) => f.revealed);
  const deepest = open[open.length - 1].level;
  const sealed = state.floors.find((f) => !f.revealed && f.barrier && !f.barrier.broken);
  const hasTunnel = (floor: MineFloor | undefined) => floor?.corridors.some((c) => !c.excavated) ?? false;
  const digsHere = hasTunnel(state.floors[bot.floor - 1]);
  const step = level >= 3 ? 2 : 1;

  if (sealed?.barrier && bot.floor === sealed.level - 1 && (state.round >= sealed.level - 1 || level >= 3)) {
    const { barrier } = sealed;
    barrier.broken = true;
    sealed.revealed = true;
    bot.floor = sealed.level;
    bot.barriersBroken += 1;
    bot.deepestFloorReached = Math.max(bot.deepestFloorReached, bot.floor);
    bot.progressTiles.push({ id: barrier.id, name: barrier.name, kind: 'barrier', floor: sealed.level, vp: barrier.vp });
    logBarrier(state, bot, barrier, 0);
    if (barrier.expandsAdvancedShop) expandAdvancedShop(state);
    return 'barrier';
  }
  const target = bot.floor < deepest && (sealed || !digsHere) ? deepest
    : digsHere ? bot.floor
    : [...open].reverse().find(hasTunnel)?.level ?? bot.floor;
  if (target === bot.floor) return null;
  const down = target > bot.floor;
  bot.floor = down ? Math.min(target, bot.floor + step) : Math.max(target, bot.floor - step);
  bot.deepestFloorReached = Math.max(bot.deepestFloorReached, bot.floor);
  addLog(state, bot, 'mine', `drove ${down ? 'down' : 'up'} to Floor ${bot.floor}.`);
  return 'moved';
}

/**
 * The next step of whichever computer player has the turn. If its plan is refused, it ends its turn instead of
 * standing still.
 */
export function playComputerStep(state: DrillersState): DrillersState {
  const player = getActivePlayer(state);
  if (state.finished || !player.isAI) return state;
  if (player.isCorpBot) return takeCorpBotStep(state);
  const next = takeAiDrillerStep(state);
  if (next !== state) return next;
  if (state.phase === 'operations') return finishOperations(state);
  return state.phase === 'surfacing' ? finishSurfacing(state) : completeUpkeep(state, []);
}

/** One step of a computer player who drives a digger by the same rules as everybody. */
export function takeAiDrillerStep(state: DrillersState): DrillersState {
  if (state.finished) return state;
  const player = getActivePlayer(state);
  if (state.phase === 'surfacing') return shopStep(state, player);
  if (state.phase === 'operations') return mineStep(state, player);
  const keep = [...player.hand]
    .filter((c) => getDrillerCardDef(c.defId).kind !== 'damage')
    .sort((a, b) => getDrillerCardDef(b.defId).cost - getDrillerCardDef(a.defId).cost)
    .slice(0, getFreeHoldLimit(player));
  return completeUpkeep(state, keep.map((c) => c.uid));
}

/** On the Surface: sell, throw out bad cards, build, buy. */
function shopStep(state: DrillersState, player: DrillerPlayer): DrillersState {
  if (player.cargo.length > 0) return sellAllMineralsOnSurface(state);

  const canRepairNow =
    state.pool.repairs > 0 ||
    (!state.pool.surfaceRepairedPaid && player.credits >= CGE_RULES.surfacePaidRepairCost);
  const junk = canRepairNow ? findJunkCardToRepair(player) : null;
  if (junk) return repairCard(state, junk.zone, junk.uid, state.pool.repairs === 0);

  const damageInHand = player.hand.find((c) => getDrillerCardDef(c.defId).kind === 'damage');
  if (damageInHand) return discardHandCardForCredits(state, damageInHand.uid);

  const batteries = getAvailableBatteryTiles(player).sort((a, b) => a.vp - b.vp);
  const worth = (defId: string) => getDrillerCardDef(defId).vp * 3 + getDrillerCardDef(defId).cost;
  const offers = [
    ...state.advancedShop.map((card) => ({ tier: 'advanced' as const, card })),
    ...state.basicShop.map((card) => ({ tier: 'basic' as const, card })),
  ]
    .filter(({ tier, card }) => getDrillerCardDef(card.defId).cost <= player.credits && (tier === 'basic' || batteries.length > 0))
    .sort((a, b) => worth(b.card.defId) - worth(a.card.defId));

  const fuelCost = UPGRADE_COSTS[player.fuelCapLevel] ?? Infinity;
  const cargoCost = UPGRADE_COSTS[player.cargoCapLevel] ?? Infinity;
  if (player.credits >= fuelCost && player.fuelCapLevel <= player.cargoCapLevel && player.fuelCapLevel < 2) {
    return upgradeMechGauge(state, 'fuel');
  }
  if (player.credits >= cargoCost && player.cargoCapLevel < 2) return upgradeMechGauge(state, 'cargo');
  const [pick] = offers;
  if (pick && (player.credits >= 4 || pick.tier === 'basic' || getDrillerCardDef(pick.card.defId).cost === 0)) {
    return buyShopCard(state, pick.tier, pick.card.uid, false, pick.tier === 'advanced' ? batteries[0].id : undefined);
  }
  if (player.credits >= fuelCost) return upgradeMechGauge(state, 'fuel');
  if (player.credits >= cargoCost) return upgradeMechGauge(state, 'cargo');
  return finishSurfacing(state);
}

type Work = 'moves' | 'drills';

/** With less fuel than this, in the tank and in the hand, there is not much more to do in a turn. */
const TIRED = 8;

/** The most Moves or Drills a player can have in this turn, with the whole hand and the whole tank. */
function mostOf(kind: Work, state: DrillersState, player: DrillerPlayer): number {
  const cards = player.hand.map((c) => getDrillerCardDef(c.defId));
  const price = kind === 'moves' ? CGE_RULES.defaultMoveFuelCost : CGE_RULES.defaultDrillFuelCost;
  const own = player.torsoUsedThisTurn ? 0
    : player.mechId === 'vector' ? 2
    : player.mechId === (kind === 'moves' ? 'strider' : 'titan') ? 1 : 0;
  let most = 0;
  for (let plan = 0; plan < 2 ** cards.length; plan++) {
    let fuel = player.fuel;
    let got = state.pool[kind];
    cards.forEach((def, i) => {
      const gain = def.effect.overflowMineralCost ? 0 : def.effect[kind] ?? 0;
      if (gain > 0 && plan & (1 << i)) {
        got += gain;
        fuel -= def.fuelCost;
      } else fuel += def.burnFuel;
    });
    if (own > 0 && fuel >= own) {
      got += 1;
      fuel -= own;
    }
    if (fuel >= 0) most = Math.max(most, got + Math.floor(fuel / price));
  }
  return most;
}

/** The best thing that this many Drills can do on the floor where the player stands. */
function bestDig(state: DrillersState, player: DrillerPlayer, drills: number): { cost: number; worth: number; dig: () => DrillersState } | null {
  const floor = state.floors[player.floor - 1];
  if (!floor || drills < 1) return null;
  const full = player.cargo.length >= getCargoCap(player);
  const below = state.floors[player.floor];
  const barrier = below && !below.revealed && !full ? below.barrier : null;
  if (barrier && barrier.drillCost <= drills) {
    return { cost: barrier.drillCost, worth: 9, dig: () => breakBarrier(state, below.level) };
  }
  const [tunnel] = floor.corridors
    .filter((c) => !c.excavated && c.drillCost <= drills)
    .sort((a, b) => b.vp - a.vp || a.drillCost - b.drillCost);
  if (tunnel) return { cost: tunnel.drillCost, worth: 9, dig: () => drillCorridor(state, floor.level, tunnel.id) };
  if (full || floor.minerals.length === 0) return null;
  const ore = bestIndex(floor.minerals, mineralValue);
  return { cost: 1, worth: mineralValue(floor.minerals[ore]), dig: () => mineMineral(state, floor.level, ore) };
}

/** A step on the way to more Moves or Drills. The same state again if nothing gives any. */
function getMore(kind: Work, state: DrillersState, player: DrillerPlayer): DrillersState {
  const own = player.mechId === 'vector' || player.mechId === (kind === 'moves' ? 'strider' : 'titan');
  if (own && !player.torsoUsedThisTurn) {
    const next = activateMechTorso(state);
    if (next !== state) return next;
  }
  const cards = player.hand.map((card) => ({ card, def: getDrillerCardDef(card.defId) }));
  const useful = cards
    .filter(({ def }) => (def.effect[kind] ?? 0) > 0 && (def.effect.overflowMineralCost ? player.cargo.length > 0 : def.fuelCost <= player.fuel))
    .sort((a, b) => b.def.effect[kind]! - a.def.effect[kind]! || a.def.fuelCost - b.def.fuelCost);
  if (useful.length > 0) {
    const cheapest = bestIndex(player.cargo, (m) => -mineralValue(m));
    return playCardForEffect(state, useful[0].card.uid, cheapest);
  }
  const room = getFuelCap(player) - player.fuel;
  const gift = cards.find(({ def }) => (def.effect.fuelGain ?? 0) > 0 && room >= 2);
  if (gift) return playCardForEffect(state, gift.card.uid);
  const draws = cards.find(({ def }) => (def.effect.draw ?? 0) > 0 && !def.effect.fuelGain && player.fuel >= def.fuelCost + 3);
  if (draws) return playCardForEffect(state, draws.card.uid);
  const paid = kind === 'moves' ? convertFuelToMove(state) : convertFuelToDrill(state);
  if (paid !== state) return paid;
  const [burn] = cards.filter(({ def }) => def.burnFuel > 0).sort((a, b) => a.def.cost - b.def.cost);
  return burn && room > 0 ? playCardForFuel(state, burn.card.uid) : state;
}

/** In the mine: dig what is worth it, go where there is more, and come up with a full storage. */
function mineStep(state: DrillersState, player: DrillerPlayer): DrillersState {
  const junk = state.pool.repairs > 0 ? findJunkCardToRepair(player) : null;
  if (junk) return repairCard(state, junk.zone, junk.uid, false);
  const sellBest = () => sellMineral(state, bestIndex(player.cargo, (m) => getMineralSellPrice(player, m)), false, true);
  if (state.pool.remoteSells > 0 && player.cargo.length > 0) return sellBest();

  const { floor } = player;
  // Whoever is up with ore, or has just come up, stays there: sell, fill the tank, and go down again next turn.
  if (floor === 0 && (player.cargo.length > 0 || state.pool.drove === 'up')) return finishOperations(state);

  const lastTurn = state.endgameTriggeredBy !== null;
  const full = player.cargo.length >= getCargoCap(player);
  const canGetUp = (s: DrillersState, p: DrillerPlayer) => mostOf('moves', s, p) + getWinchesLeft(p) >= p.floor;
  const reachesTop = canGetUp(state, player);

  const plan = bestDig(state, player, mostOf('drills', state, player));
  if (plan && plan.cost <= state.pool.drills) return plan.dig();

  const isWork = (f: MineFloor, i: number) =>
    f.revealed && (f.corridors.some((c) => !c.excavated) || (!full && f.minerals.length > 0) || state.floors[i + 1]?.revealed === false);
  const workBelow = state.floors.findIndex((f, i) => i >= floor && isWork(f, i));
  // Little fuel left, and the Surface is near: up for a full tank.
  const strength = player.fuel + player.hand.reduce((n, c) => n + getDrillerCardDef(c.defId).burnFuel, 0);
  const tired = reachesTop && strength < TIRED && (player.cargo.length > 0 || !plan);
  const goesUp = floor > 0 && (state.pool.drove === 'up' || tired || (full && !(plan && plan.worth >= 9)));

  if (plan && !goesUp && (plan.worth >= 5 || workBelow < 0)) {
    const next = getMore('drills', state, player);
    // In the last turn everybody wants to be on the Surface at the end.
    if (next !== state && !(lastTurn && reachesTop && !canGetUp(next, getActivePlayer(next)))) return next;
  }
  // Drills that are left are gone after this turn.
  const small = bestDig(state, player, state.pool.drills);
  if (small) return small.dig();

  // Too deep to get up in this turn: a drone sells a piece and makes room for the next one.
  if (full && floor > 0 && !reachesTop && player.dronesReady > 0) return sellBest();

  const down = !goesUp && workBelow >= 0 && (!lastTurn || (floor === 0 && workBelow === 0));
  // It has just come down to something big: with the next cards there may be enough Drills for it.
  const waits = state.pool.drove === 'down' && isWork(state.floors[floor - 1], floor - 1);
  const up = !down && floor > 0 && (goesUp || lastTurn || (reachesTop && player.cargo.length > 0) || (workBelow < 0 && !waits));
  if (!down && !up) return finishOperations(state);
  if (up && getWinchesLeft(player) > 0) return activateFreeMoveUp(state);
  const moved = moveMech(state, down ? 'down' : 'up');
  if (moved !== state) return moved;
  const next = getMore('moves', state, player);
  return next === state ? finishOperations(state) : next;
}

function findJunkCardToRepair(
  player: DrillerPlayer
): { zone: 'hand' | 'discard' | 'played' | 'top-deck'; uid: string } | null {
  const top = getTopDeckCard(player);
  const pools: Array<{ zone: 'hand' | 'discard' | 'played' | 'top-deck'; cards: typeof player.hand }> = [
    { zone: 'discard', cards: player.discard },
    { zone: 'played', cards: player.played },
    { zone: 'hand', cards: player.hand },
    { zone: 'top-deck', cards: top ? [top] : [] },
  ];
  // Damage costs 2 points, the Worn Actuator 1.
  for (const isJunk of [(defId: string) => getDrillerCardDef(defId).kind === 'damage', (defId: string) => defId === 'start-clunker']) {
    for (const { zone, cards } of pools) {
      const card = cards.find((c) => isJunk(c.defId));
      if (card) return { zone, uid: card.uid };
    }
  }
  return null;
}
