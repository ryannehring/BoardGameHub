import {
  ABILITY_META,
  CITIES,
  CITY_BY_ID,
  CITY_ROUTES,
  ROUTE_BY_ID,
  ROUTES,
} from './data';
import {
  applyAction,
  getActingPlayerId,
  getActivePlayer,
  getCityController,
  getClaimRouteOptions,
  getEligibleBonusPlacementRoutes,
  getNextOpenOffice,
  getPlayerBursaMax,
  getPlayerById,
  getPlayerClavisMultiplier,
  getPlayerLiberMax,
  getPlayerOfficeCountInCity,
  isRouteCompleteForPlayer,
  playerHasOfficeInCity,
  playerMeetsPrivilege,
} from './engine';
import type { AbilityTrack, HansaAction, HansaPlayer, HansaState, PieceType } from './types';

function scoreCityDesirability(state: HansaState, player: HansaPlayer, cityId: string): number {
  const city = CITY_BY_ID[cityId];
  if (!city) return 0;
  let score = 0;

  // Early-to-mid game: upgrade cities are gold!
  if (city.upgradeTrack) {
    const tr = city.upgradeTrack;
    const cur = player.desk[tr];
    const max = ABILITY_META[tr].maxSteps;
    if (cur < max) {
      if (tr === 'actions') score += cur < 2 ? 32 : 20;
      else if (tr === 'privilegium') score += cur === 0 ? 22 : 12;
      else if (tr === 'clavis') score += cur < 2 ? 20 : 14;
      else if (tr === 'bursa') score += cur === 0 ? 18 : 10;
      else if (tr === 'liber') score += cur === 0 ? 14 : 9;
    }
  }

  // Open office value
  const open = getNextOpenOffice(state, cityId);
  if (open && playerMeetsPrivilege(player, open.def.privilege)) {
    score += 14;
    if (open.def.firstOfficeVp) score += 10;
    // Completing a city or seizing control
    const ctrl = getCityController(state, cityId);
    if (ctrl !== player.id) score += 8;
    // Adjacent to cities we already own -> builds our connected network!
    const touchesOwned = ROUTES.some(
      (r) =>
        (r.from === cityId && playerHasOfficeInCity(state, player.id, r.to)) ||
        (r.to === cityId && playerHasOfficeInCity(state, player.id, r.from))
    );
    if (touchesOwned) score += 12;
    if (city.isEastWest && !state.eastWestWinners.includes(player.id)) {
      score += 11;
    }
  }

  return score;
}

/** What another office in this city would bring, left of all the others. */
function scoreExtraOffice(state: HansaState, player: HansaPlayer, cityId: string): number {
  const mine = getPlayerOfficeCountInCity(state, player.id, cityId);
  const ruler = getCityController(state, cityId);
  const most = ruler ? getPlayerOfficeCountInCity(state, ruler, cityId) : 0;
  const linked = CITY_ROUTES[cityId].some((r) => playerHasOfficeInCity(state, player.id, r.from === cityId ? r.to : r.from));
  return (ruler !== player.id && mine + 1 > most ? 16 : 0)
    + (linked || mine > 0 ? 6 * getPlayerClavisMultiplier(player) : 0)
    + (CITY_BY_ID[cityId].isEastWest && mine === 0 ? 8 : 0);
}

function chooseRouteValue(state: HansaState, player: HansaPlayer, routeId: string): number {
  const r = ROUTE_BY_ID[routeId];
  if (!r) return -100;
  const slots = state.routeSpaces[routeId];
  let ownCount = 0;
  let oppCount = 0;
  let emptyCount = 0;
  for (const s of slots) {
    if (!s) emptyCount++;
    else if (s.ownerId === player.id) ownCount++;
    else oppCount++;
  }

  let val =
    scoreCityDesirability(state, player, r.from) + scoreCityDesirability(state, player, r.to);

  // Bonus Marker sitting on this route is huge!
  if (state.routeBonusMarkers[routeId]) {
    val += 24;
  }

  // Coellen-Warburg special bonus if we have a merchant
  if (routeId === 'coellen-warburg' && (player.supplyMerchants > 0 || slots.some((s) => s?.ownerId === player.id && s.pieceType === 'merchant'))) {
    const bestVacant = state.coellenSlots.find(
      (cs) => cs.occupantPlayerId === null && playerMeetsPrivilege(player, cs.privilege)
    );
    if (bestVacant) val += bestVacant.vp * 3;
  }

  // Prefer routes we already have pieces on & shorter routes
  val += ownCount * 16;
  val -= emptyCount * 4;
  val -= oppCount * 9;

  // Control bonus if we already control an endpoint!
  if (getCityController(state, r.from) === player.id) val += 10;
  if (getCityController(state, r.to) === player.id) val += 10;

  return val;
}

function chooseUpgradeTrackForBonus(player: HansaPlayer): AbilityTrack | null {
  const priority: AbilityTrack[] = ['actions', 'clavis', 'privilegium', 'bursa', 'liber'];
  let best: AbilityTrack | null = null;
  let bestScore = -1;
  for (const tr of priority) {
    const cur = player.desk[tr];
    const max = ABILITY_META[tr].maxSteps;
    if (cur >= max) continue;
    let s = (max - cur) * 2;
    if (tr === 'actions') s += cur < 3 ? 28 : 16;
    if (tr === 'clavis') s += cur < 2 ? 22 : 14;
    if (tr === 'privilegium') s += cur === 0 ? 20 : 12;
    if (tr === 'bursa') s += cur === 0 ? 15 : 8;
    if (tr === 'liber') s += cur === 0 ? 12 : 7;
    // Finishing a 4-point track is very lucrative
    if (tr !== 'clavis' && cur === max - 1) s += 18;
    if (s > bestScore) {
      bestScore = s;
      best = tr;
    }
  }
  return best;
}

export function chooseAiAction(state: HansaState): HansaAction {
  if (state.phase === 'game-over') {
    throw new Error('Cannot choose AI action after game-over.');
  }

  // 1. Exhaustive PendingPrompt handling
  if (state.pendingPrompt) {
    const prompt = state.pendingPrompt;
    switch (prompt.kind) {
      case 'displace-relocate': {
        const dp = getPlayerById(state, prompt.displacedPlayerId);
        let bestRouteId = prompt.allowedRouteIds[0];
        let bestSlot = 0;
        let bestVal = -9999;

        for (const rid of prompt.allowedRouteIds) {
          const slots = state.routeSpaces[rid] ?? [];
          const emptyIdx = slots.findIndex((s) => s === null);
          if (emptyIdx === -1) continue;
          const v = chooseRouteValue(state, dp, rid);
          if (v > bestVal) {
            bestVal = v;
            bestRouteId = rid;
            bestSlot = emptyIdx;
          }
        }
        return {
          type: 'resolve-displace-relocate',
          playerId: dp.id,
          routeId: bestRouteId,
          slotIndex: bestSlot,
        };
      }

      case 'claim-route-reward': {
        const p = getPlayerById(state, prompt.playerId);
        const options = getClaimRouteOptions(state, p.id, prompt.routeId, prompt.routePieces);
        const legal = options.filter((o) => o.ok);
        if (legal.length === 0) {
          return {
            type: 'resolve-claim-route',
            playerId: p.id,
            choice: { kind: 'none' },
          };
        }

        let bestOpt = legal[0];
        let bestScore = -9999;
        for (const opt of legal) {
          let sc = 0;
          if (opt.kind === 'coellen') {
            sc = (opt.vp ?? 7) * 5 + 15;
          } else if (opt.kind === 'upgrade' && opt.track) {
            const cur = p.desk[opt.track];
            const max = ABILITY_META[opt.track].maxSteps;
            sc = 22;
            if (opt.track === 'actions') sc += cur < 3 ? 26 : 14;
            else if (opt.track === 'clavis') sc += cur < 2 ? 20 : 12;
            else if (opt.track === 'privilegium') sc += cur === 0 ? 18 : 10;
            else if (opt.track === 'bursa') sc += cur === 0 ? 15 : 8;
            else if (opt.track === 'liber') sc += cur === 0 ? 12 : 6;
            if (opt.track !== 'clavis' && cur === max - 1) sc += 16;
            // Late game: slightly favor offices if near 20 VP or 8+ completed cities
            if (state.completedCitiesCount >= 7 || p.vp >= 15) sc -= 12;
          } else if (opt.kind === 'office') {
            sc = 24 + scoreCityDesirability(state, p, opt.cityId);
            const open = getNextOpenOffice(state, opt.cityId);
            if (open?.def.firstOfficeVp) sc += 14;
          }
          else if (opt.kind === 'extra-office') {
            // The marker keeps for a later road, so an ordinary office comes first.
            sc = 12 + scoreExtraOffice(state, p, opt.cityId);
          }
          if (sc > bestScore) {
            bestScore = sc;
            bestOpt = opt;
          }
        }

        if (bestOpt.kind === 'office' || bestOpt.kind === 'extra-office') {
          return {
            type: 'resolve-claim-route',
            playerId: p.id,
            choice: { kind: bestOpt.kind, cityId: bestOpt.cityId },
          };
        }
        if (bestOpt.kind === 'upgrade' && bestOpt.track) {
          return {
            type: 'resolve-claim-route',
            playerId: p.id,
            choice: { kind: 'upgrade', track: bestOpt.track, cityId: bestOpt.cityId },
          };
        }
        if (bestOpt.kind === 'coellen' && bestOpt.coellenIndex !== undefined) {
          return {
            type: 'resolve-claim-route',
            playerId: p.id,
            choice: { kind: 'coellen', coellenIndex: bestOpt.coellenIndex },
          };
        }
        return {
          type: 'resolve-claim-route',
          playerId: p.id,
          choice: { kind: 'none' },
        };
      }

      case 'place-replacement-bonus': {
        const p = getPlayerById(state, prompt.playerId);
        const eligible = getEligibleBonusPlacementRoutes(state);
        // Place replacement bonus marker on a route we like (or one we're near!)
        let bestRid = eligible[0];
        let bestScore = -9999;
        for (const rid of eligible) {
          const s = chooseRouteValue(state, p, rid);
          if (s > bestScore) {
            bestScore = s;
            bestRid = rid;
          }
        }
        return {
          type: 'resolve-place-bonus',
          playerId: p.id,
          routeId: bestRid,
        };
      }
    }
  }

  // 2. Normal Turn Decision
  const active = getActivePlayer(state);

  // 2A. Spend high-impact Bonus Markers cleanly when beneficial
  for (const bm of active.bonusMarkers) {
    if (bm.used) continue;
    if (bm.kind === 'actions-3' || bm.kind === 'actions-4') {
      if (state.actionsRemaining <= 1 && active.supplyTraders + active.supplyMerchants >= 2) {
        return { type: 'use-bonus-marker', playerId: active.id, markerId: bm.id };
      }
    } else if (bm.kind === 'develop') {
      const tr = chooseUpgradeTrackForBonus(active);
      if (tr) {
        return {
          type: 'use-bonus-marker',
          playerId: active.id,
          markerId: bm.id,
          upgradeTrack: tr,
        };
      }
    } else if (bm.kind === 'exchange-offices') {
      // Look for a city where swapping our office rightward gives us control!
      for (const c of CITIES) {
        const offices = state.cityOffices[c.id] ?? [];
        for (let i = 0; i + 1 < offices.length; i++) {
          const left = offices[i];
          const right = offices[i + 1];
          if (left && right && left.ownerId === active.id && right.ownerId !== active.id) {
            if (getCityController(state, c.id) !== active.id) {
              return {
                type: 'use-bonus-marker',
                playerId: active.id,
                markerId: bm.id,
                cityId: c.id,
                swapLeftIndex: i,
              };
            }
          }
        }
      }
    }
  }

  if (state.actionsRemaining <= 0) {
    return { type: 'end-turn', playerId: active.id };
  }

  // 2B. Claim any completed route immediately!
  const claimableRoutes = ROUTES.filter((r) => isRouteCompleteForPlayer(state, r.id, active.id));
  if (claimableRoutes.length > 0) {
    claimableRoutes.sort(
      (a, b) => chooseRouteValue(state, active, b.id) - chooseRouteValue(state, active, a.id)
    );
    return {
      type: 'claim-route',
      playerId: active.id,
      routeId: claimableRoutes[0].id,
    };
  }

  const totalSupply = active.supplyTraders + active.supplyMerchants;
  const totalStock = active.stockTraders + active.stockMerchants;

  // 2C. If Personal Supply is empty (or very low while Stock has plenty), take Bursa Income!
  if ((totalSupply === 0 || (totalSupply <= 1 && state.actionsRemaining >= 2 && totalStock >= 3)) && totalStock > 0) {
    const cap = Math.min(getPlayerBursaMax(active), totalStock);
    const hireMerchants = Math.min(active.stockMerchants, cap);
    const hireTraders = Math.min(active.stockTraders, cap - hireMerchants);
    if (hireTraders + hireMerchants > 0) {
      return {
        type: 'income',
        playerId: active.id,
        traders: hireTraders,
        merchants: hireMerchants,
      };
    }
  }

  // 2D. Place a Tradesman onto the highest-value route with an empty slot
  if (totalSupply > 0) {
    let bestPlacement: { routeId: string; slotIndex: number; pieceType: PieceType; score: number } | null = null;

    for (const r of ROUTES) {
      const slots = state.routeSpaces[r.id];
      const emptyIdx = slots.findIndex((s) => s === null);
      if (emptyIdx === -1) continue;

      let baseScore = chooseRouteValue(state, active, r.id);
      const ownOnRoute = slots.filter((s) => s?.ownerId === active.id).length;
      const oppOnRoute = slots.filter((s) => s !== null && s.ownerId !== active.id).length;
      // Big bonus if this placement completes the route!
      if (ownOnRoute === r.spaces - 1 && oppOnRoute === 0) {
        baseScore += 42;
      }

      // Decide whether to place a Merchant disc or Trader cube
      const needMerchantForEnd =
        [r.from, r.to].some((cid) => {
          const open = getNextOpenOffice(state, cid);
          return open && open.def.pieceType === 'merchant' && playerMeetsPrivilege(active, open.def.privilege);
        }) || r.id === 'coellen-warburg';
      const alreadyHasMerchantOnRoute = slots.some(
        (s) => s?.ownerId === active.id && s.pieceType === 'merchant'
      );

      const pieceType: PieceType =
        needMerchantForEnd && !alreadyHasMerchantOnRoute && active.supplyMerchants > 0
          ? 'merchant'
          : active.supplyTraders > 0
          ? 'trader'
          : 'merchant';

      if (!bestPlacement || baseScore > bestPlacement.score) {
        bestPlacement = { routeId: r.id, slotIndex: emptyIdx, pieceType, score: baseScore };
      }
    }

    // 2E. Also consider displacing an opponent piece (trader or merchant) if it's the LAST piece blocking our route completion!
    if (totalSupply >= 2) {
      for (const r of ROUTES) {
        const slots = state.routeSpaces[r.id];
        const ownCount = slots.filter((s) => s?.ownerId === active.id).length;
        const oppIdx = slots.findIndex((s) => s !== null && s.ownerId !== active.id);
        if (oppIdx !== -1 && ownCount === r.spaces - 1) {
          const victim = slots[oppIdx]!;
          const extraNeeded = victim.pieceType === 'merchant' ? 2 : 1;
          if (totalSupply >= 1 + extraNeeded) {
            const dispScore = chooseRouteValue(state, active, r.id) + (extraNeeded === 1 ? 34 : 28);
            if (!bestPlacement || dispScore > bestPlacement.score) {
              const myPieceType: PieceType = active.supplyTraders > 0 ? 'trader' : 'merchant';
              const remTraders = active.supplyTraders - (myPieceType === 'trader' ? 1 : 0);
              const paymentTraders = Math.min(remTraders, extraNeeded);
              const paymentMerchants = extraNeeded - paymentTraders;
              if (
                active.supplyMerchants >=
                (myPieceType === 'merchant' ? 1 : 0) + paymentMerchants
              ) {
                return {
                  type: 'displace-tradesman',
                  playerId: active.id,
                  routeId: r.id,
                  slotIndex: oppIdx,
                  myPieceType,
                  paymentTraders,
                  paymentMerchants,
                };
              }
            }
          }
        }
      }
    }

    if (bestPlacement) {
      return {
        type: 'place-tradesman',
        playerId: active.id,
        routeId: bestPlacement.routeId,
        slotIndex: bestPlacement.slotIndex,
        pieceType: bestPlacement.pieceType,
      };
    }
  }

  // 2F. Move up to the player's Liber limit of low-value pieces to higher-value empty slots
  const ownRoutePieces: Array<{ routeId: string; slotIndex: number; val: number }> = [];
  const emptyTargets: Array<{ routeId: string; slotIndex: number; val: number }> = [];
  for (const r of ROUTES) {
    const rv = chooseRouteValue(state, active, r.id);
    const ownOnRoute = state.routeSpaces[r.id].filter((s) => s?.ownerId === active.id).length;
    // Strip the single lifted piece's own presence bonus (+16) so stranded pieces don't look artificially better than open targets
    const srcVal = rv - (ownOnRoute === 1 ? 16 : 0);
    state.routeSpaces[r.id].forEach((s, idx) => {
      if (s?.ownerId === active.id) ownRoutePieces.push({ routeId: r.id, slotIndex: idx, val: srcVal });
      if (s === null) emptyTargets.push({ routeId: r.id, slotIndex: idx, val: rv });
    });
  }
  if (ownRoutePieces.length > 0 && emptyTargets.length > 0) {
    ownRoutePieces.sort((a, b) => a.val - b.val);
    emptyTargets.sort((a, b) => b.val - a.val);
    const moveCap = getPlayerLiberMax(active);
    const moves: Array<{
      fromRouteId: string;
      fromSlotIndex: number;
      toRouteId: string;
      toSlotIndex: number;
    }> = [];
    const usedTargets = new Set<number>();
    for (const src of ownRoutePieces) {
      if (moves.length >= moveCap) break;
      const dstIdx = emptyTargets.findIndex(
        (t, idx) => !usedTargets.has(idx) && t.routeId !== src.routeId && t.val > src.val + 10
      );
      if (dstIdx === -1) break;
      usedTargets.add(dstIdx);
      const dst = emptyTargets[dstIdx];
      moves.push({
        fromRouteId: src.routeId,
        fromSlotIndex: src.slotIndex,
        toRouteId: dst.routeId,
        toSlotIndex: dst.slotIndex,
      });
    }
    if (moves.length > 0) {
      return {
        type: 'move-tradesmen',
        playerId: active.id,
        moves,
      };
    }
  }

  // Fallback: end turn cleanly
  return { type: 'end-turn', playerId: active.id };
}

/** Something that is always possible. */
function simplestAction(state: HansaState): HansaAction {
  const playerId = getActingPlayerId(state);
  const prompt = state.pendingPrompt;
  if (prompt?.kind === 'displace-relocate') {
    if (prompt.pushedWaits === false) return { type: 'decline-free-pieces', playerId };
    const [routeId] = prompt.allowedRouteIds;
    return { type: 'resolve-displace-relocate', playerId, routeId, slotIndex: state.routeSpaces[routeId].findIndex((s) => s === null) };
  }
  if (prompt?.kind === 'claim-route-reward') return { type: 'resolve-claim-route', playerId, choice: { kind: 'none' } };
  if (prompt) return { type: 'resolve-place-bonus', playerId, routeId: getEligibleBonusPlacementRoutes(state)[0] };
  return { type: 'end-turn', playerId };
}

/** The next step of a computer player. Should the engine refuse the step it likes best, it takes a simple one, and nobody has to wait. */
export function playComputerStep(state: HansaState): HansaState {
  try {
    return applyAction(state, chooseAiAction(state));
  } catch {
    return applyAction(state, simplestAction(state));
  }
}
