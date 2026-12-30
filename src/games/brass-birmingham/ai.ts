import {
  ALL_INDUSTRY_TYPES,
  EDGE_BY_ID,
  LINK_EDGES,
  LOCATION_BY_ID,
  edgeEnds,
  marketNextSellPrice,
} from './data';
import {
  applyAction,
  buildingsToSell,
  canDevelopIndustry,
  canScout,
  canTakeLoan,
  checkNetworkLegality,
  getActingPlayer,
  getActivePlayer,
  getConnectedComponent,
  getLegalBuildTargetsForCard,
  getLegalSingleNetworkEdges,
  getLowestTileDef,
  getPlayerIncomeLevel,
  getPlayerNetworkLocations,
  getSellableOptions,
  isConnectedToAnyMerchant,
  pickDefaultBeerSourcesForSale,
  planIronSupply,
} from './engine';
import type {
  BrassAction,
  BrassState,
  CardDef,
  IndustryType,
  PlayerState,
  SellTileSelection,
} from './types';

/** Own mines or breweries that still hold cubes or barrels have not paid yet: one more would not help. */
function ownStillFull(state: BrassState, playerId: string, type: IndustryType): boolean {
  return Object.values(state.boardTiles).some((slots) =>
    slots.some((t) => t && t.ownerId === playerId && t.type === type && !t.flipped)
  );
}

/** Is there a merchant who buys this, along links that stand (or would stand with `extra`)? */
function buyerInReach(state: BrassState, locationId: string, type: IndustryType, extra: string[] = []): boolean {
  const comp = getConnectedComponent(state, locationId, extra);
  return Object.entries(state.merchants).some(
    ([town, slots]) => comp.has(town) && slots.some((m) => m.demand === type || m.demand === 'wild')
  );
}

const isGoods = (type: IndustryType) => type === 'cotton' || type === 'manufacturer' || type === 'pottery';

function scoreCardKeepValue(state: BrassState, player: PlayerState, card: CardDef): number {
  if (card.kind === 'wild-location') return 55;
  if (card.kind === 'wild-industry') return 50;
  if (card.kind === 'industry') {
    const netSize = getPlayerNetworkLocations(state, player.id).size;
    return netSize > 0 ? 32 : 20;
  }
  // Location card: worth more if it still has empty build slots and we haven't built there in Canal Era
  const locId = card.locationId;
  if (!locId) return 5;
  const slots = state.boardTiles[locId] ?? [];
  const openCount = slots.filter((t) => !t).length;
  const alreadyMine = slots.some((t) => t && t.ownerId === player.id);
  if (openCount === 0) return 2;
  if (state.era === 'canal' && alreadyMine) return 4;
  return 14 + openCount * 4;
}

function pickWorstDiscardCard(state: BrassState, player: PlayerState): CardDef {
  const sorted = [...player.hand].sort(
    (a, b) => scoreCardKeepValue(state, player, a) - scoreCardKeepValue(state, player, b)
  );
  return sorted[0];
}

function chooseGloucesterDevelop(state: BrassState, player: PlayerState): IndustryType | null {
  // Prioritize clearing Canal-only L1 tiles, or Pottery L2/L4 stepping stones to 11/20 VP!
  const candidates: Array<{ ind: IndustryType; score: number }> = [];
  for (const ind of ALL_INDUSTRY_TYPES) {
    const chk = canDevelopIndustry(player, ind);
    if (!chk.ok || !chk.tileDef) continue;
    let score = 10;
    if (chk.tileDef.canalOnly) score += state.era === 'rail' ? 40 : 24;
    if (ind === 'pottery' && (chk.tileDef.level === 2 || chk.tileDef.level === 4)) score += 32;
    if (ind === 'cotton' && chk.tileDef.level === 1) score += 26;
    if (ind === 'manufacturer' && chk.tileDef.level === 1) score += 18;
    if (ind === 'brewery' && chk.tileDef.level === 1) score += 14;
    candidates.push({ ind, score });
  }
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0]?.ind ?? null;
}

function estimateLinkVpValue(state: BrassState, edgeId: string): number {
  const edge = EDGE_BY_ID[edgeId];
  if (!edge) return 0;
  let score = 0;
  for (const locId of edgeEnds(edge)) {
    const loc = LOCATION_BY_ID[locId];
    if (!loc) continue;
    if (loc.isMerchant) {
      score += 9;
    } else {
      for (const tile of state.boardTiles[locId] ?? []) {
        if (!tile) continue;
        score += tile.flipped ? tile.linkVp * 4.5 : tile.linkVp * 2;
      }
      score += loc.slots.length * 0.8;
    }
  }
  return score;
}

/** Always allowed: whatever the game waits for is answered, and the match goes on. */
function simplestAction(state: BrassState): BrassAction {
  const player = getActingPlayer(state);
  if (state.debts) {
    const { locationId, slotIndex } = buildingsToSell(state, player.id)[0];
    return { type: 'sell-building', playerId: player.id, locationId, slotIndex };
  }
  if (state.pendingGloucesterDevelop) return { type: 'resolve-gloucester-develop', playerId: player.id, industryType: null };
  return { type: 'pass', playerId: player.id, cardId: player.hand[0].id };
}

/** One step for the computer player, or the stand-in, whom the game waits for. */
export function playComputerStep(state: BrassState): BrassState {
  if (state.phase !== 'playing' || !getActingPlayer(state).ai) return state;
  try {
    return applyAction(state, chooseAiAction(state));
  } catch {
    return applyAction(state, simplestAction(state));
  }
}

export function chooseAiAction(state: BrassState): BrassAction {
  if (state.debts) return simplestAction(state);
  if (state.pendingGloucesterDevelop) {
    const pid = state.pendingGloucesterDevelop.playerId;
    const player = state.players.find((p) => p.id === pid)!;
    return {
      type: 'resolve-gloucester-develop',
      playerId: pid,
      industryType: chooseGloucesterDevelop(state, player),
    };
  }

  const player = getActivePlayer(state);
  const discardCard = pickWorstDiscardCard(state, player);
  const isLateGame = state.era === 'rail' && state.round >= state.maxRoundsPerEra - 2;
  const isEarlyEra = state.round <= 3;

  const candidates: Array<{ action: BrassAction; score: number }> = [];

  // 1. SELL Action (can chain multiple sellable tiles in one action!)
  const sellOptions = getSellableOptions(state, player.id);
  if (sellOptions.length > 0) {
    // Greedily chain as many valid sales as available beer supports
    const selectedSales: SellTileSelection[] = [];
    const usedBreweryCounts = new Map<string, number>();
    const usedMerchantBeer = new Set<string>();
    let sellScore = 0;

    // Sort highest VP + income tiles first
    const sortedOpts = [...sellOptions].sort(
      (a, b) => b.tile.vp * 3 + b.tile.incomeSteps * 2 - (a.tile.vp * 3 + a.tile.incomeSteps * 2)
    );

    for (const opt of sortedOpts) {
      // Pick best matching merchant (prefer one with available beer bonus!)
      const bestMerchant = [...opt.matchingMerchants].sort((a, b) => {
        const aFree = a.beerAvailable && !usedMerchantBeer.has(`${a.merchantId}:${a.merchantSlotIndex}`) ? 1 : 0;
        const bFree = b.beerAvailable && !usedMerchantBeer.has(`${b.merchantId}:${b.merchantSlotIndex}`) ? 1 : 0;
        return bFree - aFree;
      })[0];
      if (!bestMerchant) continue;

      const mKey = `${bestMerchant.merchantId}:${bestMerchant.merchantSlotIndex}`;
      const beerSources = pickDefaultBeerSourcesForSale(
        state,
        player.id,
        {
          ...opt,
          matchingMerchants: opt.matchingMerchants.map((m) =>
            `${m.merchantId}:${m.merchantSlotIndex}` === mKey && usedMerchantBeer.has(mKey)
              ? { ...m, beerAvailable: false }
              : m
          ),
          breweryBeerSources: opt.breweryBeerSources
            .map((b) => {
              const bk = `${b.locationId}:${b.slotIndex}`;
              const used = usedBreweryCounts.get(bk) ?? 0;
              return { ...b, resources: Math.max(0, b.resources - used) };
            })
            .filter((b) => b.resources > 0),
        },
        bestMerchant.merchantId,
        bestMerchant.merchantSlotIndex
      );

      if (!beerSources) continue;

      for (const src of beerSources) {
        if (src.kind === 'merchant') {
          usedMerchantBeer.add(`${src.merchantId}:${src.merchantSlotIndex}`);
          sellScore += 14; // Merchant beer bonus is huge!
        } else {
          const bk = `${src.locationId}:${src.slotIndex}`;
          usedBreweryCounts.set(bk, (usedBreweryCounts.get(bk) ?? 0) + 1);
        }
      }

      selectedSales.push({
        locationId: opt.locationId,
        slotIndex: opt.slotIndex,
        merchantId: bestMerchant.merchantId,
        merchantSlotIndex: bestMerchant.merchantSlotIndex,
        beerSources,
      });

      const eraMultiplier = state.era === 'canal' && opt.tile.level >= 2 ? 1.55 : 1;
      sellScore +=
        opt.tile.vp * 3.4 * eraMultiplier +
        opt.tile.incomeSteps * (isLateGame ? 1.0 : 3.2) +
        opt.tile.linkVp * 2.5 +
        14;
    }

    if (selectedSales.length > 0) {
      candidates.push({
        action: {
          type: 'sell',
          playerId: player.id,
          cardId: discardCard.id,
          sales: selectedSales,
        },
        score: sellScore,
      });
    }
  }

  // 2. BUILD Actions across every card in hand
  for (const card of player.hand) {
    const targets = getLegalBuildTargetsForCard(state, player.id, card);
    for (const t of targets) {
      const def = t.check.tileDef!;
      let score = 16;

      // VP & survival into Rail Era
      const survivesCanal = state.era === 'canal' && def.level >= 2;
      const vpWeight = state.era === 'rail' ? 3.5 : survivesCanal ? 4.4 : 2.1;
      score += def.vp * vpWeight;
      score += def.incomeSteps * (isLateGame ? 0.6 : 2.8);
      score += def.linkVp * (state.era === 'canal' ? 2.4 : 3.6);

      // Instant auto-sell profit for Coal Mines & Iron Works!
      if (def.type === 'iron') {
        let cubes = state.ironMarket.cubes;
        let revenue = 0;
        let sold = 0;
        for (let i = 0; i < def.resourceProduced && cubes < state.ironMarket.maxCubes; i++) {
          revenue += marketNextSellPrice(cubes, state.ironMarket.maxCubes);
          cubes++;
          sold++;
        }
        score += revenue * 2.3;
        if (sold === def.resourceProduced) score += 16; // Instant flip!
      } else if (def.type === 'coal') {
        if (isConnectedToAnyMerchant(state, t.locationId)) {
          let cubes = state.coalMarket.cubes;
          let revenue = 0;
          let sold = 0;
          for (let i = 0; i < def.resourceProduced && cubes < state.coalMarket.maxCubes; i++) {
            revenue += marketNextSellPrice(cubes, state.coalMarket.maxCubes);
            cubes++;
            sold++;
          }
          score += revenue * 2.2;
          if (sold === def.resourceProduced) score += 16;
        } else if (ownStillFull(state, player.id, 'coal')) {
          score -= 30;
        } else if (isEarlyEra) {
          score += 8;
        }
      } else if (def.type === 'brewery') {
        // Breweries are essential engines & double-link VP magnets!
        score += ownStillFull(state, player.id, 'brewery') ? -30 : state.era === 'rail' ? 22 : 17;
      } else if (def.type === 'pottery') {
        // Don't build L2/L4 1-VP pottery tiles unless desperate — Develop them!
        if (def.level === 2 || def.level === 4) {
          score -= 35;
        } else {
          score += 18;
        }
      }
      if (isGoods(def.type)) score += buyerInReach(state, t.locationId, def.type) ? 14 : -10;

      // Cost efficiency & card conservation
      score -= t.check.totalCost * (isLateGame ? 0.45 : 0.9);
      score -= scoreCardKeepValue(state, player, card) * 0.28;

      // Prefer building in central hubs with many connections
      const adjCount = LINK_EDGES.filter(
        (e) => e.modes.includes(state.era) && edgeEnds(e).includes(t.locationId)
      ).length;
      score += adjCount * 1.4;

      candidates.push({
        action: {
          type: 'build',
          playerId: player.id,
          cardId: card.id,
          locationId: t.locationId,
          slotIndex: t.slotIndex,
          industryType: t.industryType,
        },
        score,
      });
    }
  }

  // 3. NETWORK Actions (Single Canal/Rail + Double Rail in Rail Era)
  const singleEdges = getLegalSingleNetworkEdges(state, player.id);
  const scoredEdges = singleEdges
    .map((eid) => {
      const check = checkNetworkLegality(state, player.id, [eid]);
      const baseVal = estimateLinkVpValue(state, eid);
      const edge = EDGE_BY_ID[eid]!;
      // Bonus if connecting to a city we have a location card for or an unflipped sellable tile
      let strategicBonus = 0;
      for (const ep of edgeEnds(edge)) {
        if (LOCATION_BY_ID[ep]?.isMerchant) {
          strategicBonus += 10;
        }
        if (player.hand.some((c) => c.kind === 'location' && c.locationId === ep)) {
          strategicBonus += 4;
        }
      }
      // A link that lets an own building sell at last is worth more than any points for the link itself.
      for (const [locId, slots] of Object.entries(state.boardTiles)) {
        for (const tile of slots) {
          if (!tile || tile.flipped || tile.ownerId !== player.id) continue;
          if (isGoods(tile.type) && !buyerInReach(state, locId, tile.type) && buyerInReach(state, locId, tile.type, [eid])) {
            strategicBonus += 26;
          }
          if (tile.type === 'coal' && !isConnectedToAnyMerchant(state, locId) && isConnectedToAnyMerchant(state, locId, [eid])) {
            strategicBonus += 14;
          }
        }
      }
      const total = baseVal + strategicBonus + (state.era === 'rail' ? 12 : 9) - check.totalCost * 0.85;
      return { eid, score: total, check };
    })
    .sort((a, b) => b.score - a.score);

  for (const top of scoredEdges.slice(0, 6)) {
    candidates.push({
      action: {
        type: 'network',
        playerId: player.id,
        cardId: discardCard.id,
        edgeIds: [top.eid],
      },
      score: top.score,
    });
  }

  // Evaluate Double Rail combinations from top 4 single edges in Rail Era
  if (state.era === 'rail' && player.money >= 15 && player.linksRemaining >= 2) {
    const topSeeds = scoredEdges.slice(0, 4);
    for (const first of topSeeds) {
      const e1 = EDGE_BY_ID[first.eid]!;
      const net = getPlayerNetworkLocations(state, player.id);
      for (const end of edgeEnds(e1)) net.add(end);
      for (const edge2 of LINK_EDGES) {
        if (edge2.id === first.eid || state.links[edge2.id] || !edge2.modes.includes('rail')) continue;
        if (!edgeEnds(edge2).some((end) => net.has(end))) continue;
        const dblCheck = checkNetworkLegality(state, player.id, [first.eid, edge2.id]);
        if (!dblCheck.ok || dblCheck.legalBeerSources.length === 0) continue;

        // Prefer own brewery for beer
        const beer =
          dblCheck.legalBeerSources.find((b) => b.ownerId === player.id) ??
          dblCheck.legalBeerSources[0];
        const dblScore =
          estimateLinkVpValue(state, first.eid) +
          estimateLinkVpValue(state, edge2.id) +
          24 -
          dblCheck.totalCost * 0.65;
        candidates.push({
          action: {
            type: 'network',
            playerId: player.id,
            cardId: discardCard.id,
            edgeIds: [first.eid, edge2.id],
            beerSource: { locationId: beer.locationId, slotIndex: beer.slotIndex },
          },
          score: dblScore,
        });
      }
    }
  }

  // 4. DEVELOP Action (clear Canal-only L1 tiles or Pottery L2/L4 when Iron is affordable)
  const ironFor1 = planIronSupply(state, 1);
  const ironFor2 = planIronSupply(state, 2);
  const devChoices: Array<{ ind: IndustryType; priority: number }> = [];
  for (const ind of ALL_INDUSTRY_TYPES) {
    const chk = canDevelopIndustry(player, ind);
    if (!chk.ok || !chk.tileDef) continue;
    let prio = 0;
    if (state.era === 'rail' && chk.tileDef.canalOnly) prio = 38;
    else if (state.era === 'canal' && chk.tileDef.canalOnly && ind === 'cotton') prio = 26;
    else if (ind === 'pottery' && (chk.tileDef.level === 2 || chk.tileDef.level === 4)) prio = 34;
    else if (state.era === 'canal' && chk.tileDef.canalOnly && (ind === 'manufacturer' || ind === 'coal')) prio = 18;
    if (prio > 0) devChoices.push({ ind, priority: prio });
  }
  devChoices.sort((a, b) => b.priority - a.priority);

  if (devChoices.length >= 2 && player.money >= ironFor2.totalCost && ironFor2.totalCost <= 6 && !isLateGame) {
    candidates.push({
      action: {
        type: 'develop',
        playerId: player.id,
        cardId: discardCard.id,
        industries: [devChoices[0].ind, devChoices[1].ind],
      },
      score: (devChoices[0].priority + devChoices[1].priority) * 0.65 - ironFor2.totalCost * 1.6,
    });
  } else if (devChoices.length >= 1 && player.money >= ironFor1.totalCost && ironFor1.totalCost <= 4 && !isLateGame) {
    candidates.push({
      action: {
        type: 'develop',
        playerId: player.id,
        cardId: discardCard.id,
        industries: [devChoices[0].ind],
      },
      score: devChoices[0].priority * 0.85 - ironFor1.totalCost * 1.6,
    });
  }

  // 5. LOAN Action (proactive cash injection when low on funds)
  const loanCheck = canTakeLoan(player);
  if (loanCheck.ok) {
    let loanScore = 0;
    if (player.money <= 5) loanScore = 44;
    else if (player.money <= 11 && !isLateGame) loanScore = 30;
    else if (player.money <= 16 && state.era === 'canal' && state.round <= 4 && getPlayerIncomeLevel(player) >= 0) loanScore = 22;
    if (state.era === 'rail' && state.round === state.maxRoundsPerEra) loanScore -= 30;
    if (loanScore > 0) {
      candidates.push({
        action: {
          type: 'loan',
          playerId: player.id,
          cardId: discardCard.id,
        },
        score: loanScore,
      });
    }
  }

  // 6. SCOUT Action (if we have few good builds & plenty of cards)
  const scoutCheck = canScout(state, player);
  if (scoutCheck.ok && state.drawDeck.length >= 4 && !isLateGame) {
    const buildCount = candidates.filter((c) => c.action.type === 'build').length;
    if (buildCount === 0) {
      const sortedCards = [...player.hand].sort(
        (a, b) => scoreCardKeepValue(state, player, a) - scoreCardKeepValue(state, player, b)
      );
      candidates.push({
        action: {
          type: 'scout',
          playerId: player.id,
          cardIds: [sortedCards[0].id, sortedCards[1].id, sortedCards[2].id],
        },
        score: 21,
      });
    }
  }

  // 7. PASS fallback (always legal)
  candidates.push({
    action: {
      type: 'pass',
      playerId: player.id,
      cardId: discardCard.id,
    },
    score: -50,
  });

  candidates.sort((a, b) => b.score - a.score);
  return candidates[0].action;
}
