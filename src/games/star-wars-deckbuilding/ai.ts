import { getBaseDef, getCardDef, otherFaction } from './data';
import {
  activateBaseAbility,
  activateCardAbility,
  attackGalaxyCard,
  attackOpponent,
  canAttackGalaxyCard,
  canPurchaseGalaxyCard,
  canPurchaseOuterRimPilot,
  chooseNextBase,
  endTurn,
  getBaseAbilityAvailability,
  getCardAbilityAvailability,
  getEffectivePurchaseCost,
  getOpponent,
  getPlayer,
  getReadyTotalAttack,
  hasForce,
  hasMaxForce,
  playCard,
  purchaseGalaxyCard,
  purchaseOuterRimPilot,
  resolveCoruscantScry,
  resolveDestroyEnemyShip,
  resolveDiscardFromHand,
  resolveExileCards,
  resolveExileGalaxyRow,
  resolveFreeAcquire,
  resolveInquisitorChoice,
  resolveJawaBuyDiscard,
  resolveRecoverUnique,
  resolveScryOwnDeck,
} from './engine';
import type { CardInstance, Faction, StarWarsDeckState } from './types';

function isStarterWeakCard(defId: string): boolean {
  return (
    defId === 'emp-shuttle' ||
    defId === 'reb-shuttle' ||
    defId === 'emp-stormtrooper' ||
    defId === 'reb-trooper'
  );
}

function cardBuyScore(state: StarWarsDeckState, card: CardInstance, faction: Faction): number {
  const def = getCardDef(card.defId);
  let score = def.cost * 3 + def.attack * 1.4 + def.resources * 1.5 + def.force * 2.2;
  if (def.type === 'capital-ship') score += 5 + (def.hp ?? 3) * 0.8;
  if (def.unique) score += 2.5;
  if (def.affiliation === faction) score += 1.5;
  if (def.effect === 'draw-1' || def.effect === 'tarkin-command' || def.effect === 'han-falcon-synergy') {
    score += 3;
  }
  if (def.effect === 'exile-1-hand-or-discard' && state.turn <= 8) score += 3;
  return score;
}

function cardDiscardPriority(defId: string): number {
  const def = getCardDef(defId);
  if (def.cost === 0 && def.attack === 0 && def.resources === 1) return 100; // Shuttles
  if (def.cost === 0 && def.attack === 2) return 80; // Starter troopers
  if (def.cost === 0) return 60; // Inquisitor / Guardian
  return Math.max(1, 40 - def.cost * 4 - (def.unique ? 10 : 0));
}

function playPriority(state: StarWarsDeckState, card: CardInstance): number {
  const def = getCardDef(card.defId);
  let p = 0;
  // Play Force-gaining cards first so "If Force is with you" triggers for other cards!
  if (def.force > 0) p += 50 + def.force * 5;
  // Play Capital Ships early so TIE Fighter / Krennic / Y-wing draw triggers
  if (def.type === 'capital-ship') p += 45;
  // Play Falcon before Han, Uniques before Chewbacca
  if (def.id === 'reb-falcon') p += 42;
  if (def.unique && def.effect !== 'chewie-unique-synergy' && def.effect !== 'han-falcon-synergy') p += 20;
  // Play Troopers / Fighters before synergy cards
  if (def.traits.includes('Trooper') && def.effect !== 'trooper-synergy-attack-1') p += 18;
  if (def.traits.includes('Fighter') && def.effect !== 'fighter-synergy-attack-1') p += 18;
  // Draw cards early
  if (def.effect === 'draw-1' || def.effect === 'tarkin-command') p += 30;
  // Choice cards after seeing full hand if possible, or early for Force
  if (def.effect === 'choice-inquisitor') p += 25;
  // Conditional Force cards later
  if (
    def.effect === 'if-force-attack-2' ||
    def.effect === 'if-force-attack-4' ||
    def.effect === 'if-force-draw-1' ||
    def.effect === 'if-force-repair-3' ||
    def.effect === 'palpatine-force-drain' ||
    def.effect === 'yoda-force-mastery'
  ) {
    p -= 20;
  }
  return p;
}

function resolveAiPrompt(state: StarWarsDeckState): StarWarsDeckState {
  const prompt = state.prompt;
  if (!prompt) return state;
  const faction = prompt.faction;
  const player = getPlayer(state, faction);
  const opp = getOpponent(state, faction);

  switch (prompt.type) {
    case 'choose-base': {
      let bestId = player.availableBaseIds[0];
      let bestScore = -Infinity;
      const totalDeckSize = player.deck.length + player.hand.length + player.discard.length;
      const weakCount = [...player.deck, ...player.hand, ...player.discard].filter((c) =>
        isStarterWeakCard(c.defId)
      ).length;

      for (const baseId of player.availableBaseIds) {
        const def = getBaseDef(baseId);
        let score = def.hp * 1.2;
        if (def.abilityId === 'mon-cala-free-buy' || def.abilityId === 'corellia-free-buy') {
          const maxCost = def.abilityId === 'corellia-free-buy' ? 5 : 99;
          const bestRow = state.galaxyRow
            .filter((c) => {
              const cd = getCardDef(c.defId);
              return (cd.affiliation === faction || cd.affiliation === 'neutral') && cd.cost <= maxCost;
            })
            .reduce((m, c) => Math.max(m, getCardDef(c.defId).cost), 0);
          score += bestRow * 3;
        }
        if (def.abilityId === 'death-star-laser') {
          score += opp.capitalShips.length > 0 ? 12 : 6;
        }
        if (def.abilityId === 'hoth-shield' || def.abilityId === 'endor-garrison' || def.abilityId === 'yavin4-sabotage-dmg') {
          score += 7;
        }
        if (
          (def.abilityId === 'dagobah-exile-3' ||
            def.abilityId === 'kessel-exile-res' ||
            def.abilityId === 'mustafar-force-exile') &&
          weakCount >= 4 &&
          totalDeckSize > 8
        ) {
          score += 9;
        }
        if (def.abilityId === 'alderaan-force-4' && !hasForce(state, faction)) {
          score += 8;
        }
        if (score > bestScore) {
          bestScore = score;
          bestId = baseId;
        }
      }
      return chooseNextBase(state, bestId);
    }

    case 'choice-inquisitor': {
      const hasForceCardInHand = player.hand.some((c) => {
        const e = getCardDef(c.defId).effect;
        return (
          e === 'if-force-attack-2' ||
          e === 'if-force-attack-4' ||
          e === 'if-force-draw-1' ||
          e === 'if-force-repair-3' ||
          e === 'palpatine-force-drain' ||
          e === 'yoda-force-mastery'
        );
      });
      if (!hasMaxForce(state, faction) && (!hasForce(state, faction) || hasForceCardInHand)) {
        return resolveInquisitorChoice(state, 'force');
      }
      // Check if +1 resource unlocks a Galaxy Row card
      const currentRes = state.turnPool.resources;
      const unlocksBuy = state.galaxyRow.some((c) => {
        const d = getCardDef(c.defId);
        const cost = getEffectivePurchaseCost(state, c.defId);
        return (d.affiliation === faction || d.affiliation === 'neutral') && cost === currentRes + 1;
      });
      if (unlocksBuy || state.turn <= 4) {
        return resolveInquisitorChoice(state, 'resource');
      }
      return resolveInquisitorChoice(state, 'attack');
    }

    case 'discard-from-hand': {
      const sorted = [...player.hand].sort(
        (a, b) => cardDiscardPriority(b.defId) - cardDiscardPriority(a.defId)
      );
      return resolveDiscardFromHand(
        state,
        sorted.slice(0, prompt.count).map((c) => c.uid)
      );
    }

    case 'exile-cards': {
      const candidates: CardInstance[] = [];
      if (prompt.fromDiscard) candidates.push(...player.discard);
      if (prompt.fromHand) candidates.push(...player.hand);
      const totalCards = player.deck.length + player.hand.length + player.discard.length + player.inPlay.length;
      const weak = candidates
        .filter((c) => isStarterWeakCard(c.defId))
        .sort((a, b) => cardDiscardPriority(b.defId) - cardDiscardPriority(a.defId));
      // Keep at least 6 total cards in deck
      const maxSafe = Math.max(0, Math.min(prompt.maxCount, totalCards - 6));
      return resolveExileCards(
        state,
        weak.slice(0, maxSafe).map((c) => c.uid)
      );
    }

    case 'free-acquire': {
      const eligible = state.galaxyRow
        .filter((c) => {
          const def = getCardDef(c.defId);
          return (
            (def.affiliation === faction || def.affiliation === 'neutral') &&
            (prompt.maxCost === null || def.cost <= prompt.maxCost)
          );
        })
        .sort((a, b) => cardBuyScore(state, b, faction) - cardBuyScore(state, a, faction));
      return resolveFreeAcquire(state, eligible[0]?.uid ?? null);
    }

    case 'coruscant-scry': {
      const sorted = [...prompt.cards].sort((a, b) => {
        const da = getCardDef(a.defId);
        const db = getCardDef(b.defId);
        const sa = da.affiliation === faction ? da.cost + 5 : da.affiliation === 'neutral' ? da.cost : -da.cost;
        const sb = db.affiliation === faction ? db.cost + 5 : db.affiliation === 'neutral' ? db.cost : -db.cost;
        return sb - sa;
      });
      return resolveCoruscantScry(state, sorted[0].uid);
    }

    case 'scry-own-deck': {
      const discardIt = isStarterWeakCard(prompt.card.defId) && state.turn >= 5;
      return resolveScryOwnDeck(state, discardIt);
    }

    case 'recover-unique': {
      const uniques = player.discard
        .filter((c) => getCardDef(c.defId).unique)
        .sort((a, b) => getCardDef(b.defId).cost - getCardDef(a.defId).cost);
      return resolveRecoverUnique(state, uniques[0]?.uid ?? null);
    }

    case 'destroy-enemy-ship': {
      const ships = [...opp.capitalShips].sort(
        (a, b) => (getCardDef(b.defId).hp ?? 0) - (getCardDef(a.defId).hp ?? 0)
      );
      return resolveDestroyEnemyShip(state, ships[0].uid);
    }

    case 'jawa-buy-discard': {
      const eligible = state.galaxyDiscard
        .filter((c) => {
          const d = getCardDef(c.defId);
          return (d.affiliation === faction || d.affiliation === 'neutral') && d.cost <= prompt.maxCost;
        })
        .sort((a, b) => cardBuyScore(state, b, faction) - cardBuyScore(state, a, faction));
      return resolveJawaBuyDiscard(state, eligible[0]?.uid ?? null);
    }

    case 'exile-galaxy-row': {
      const enemy = otherFaction(faction);
      const enemyCards = state.galaxyRow
        .filter((c) => getCardDef(c.defId).affiliation === enemy)
        .sort((a, b) => getCardDef(b.defId).cost - getCardDef(a.defId).cost);
      return resolveExileGalaxyRow(state, enemyCards[0]?.uid ?? null);
    }
  }
}

export function takeAiStep(state: StarWarsDeckState): StarWarsDeckState {
  if (state.winner) return state;

  // 1. Always resolve active prompt first
  if (state.prompt) {
    return resolveAiPrompt(state);
  }

  const faction = state.activeFaction;
  const player = getPlayer(state, faction);
  const opp = getOpponent(state, faction);

  // 2. Play cards from hand in smart priority order
  if (player.hand.length > 0) {
    const ordered = [...player.hand].sort((a, b) => playPriority(state, b) - playPriority(state, a));
    return playCard(state, ordered[0].uid);
  }

  // 3. Use high-value activated card abilities
  for (const card of [...player.inPlay, ...player.capitalShips]) {
    const avail = getCardAbilityAvailability(state, card);
    if (!avail.hasAbility || !avail.canUse) continue;
    const def = getCardDef(card.defId);

    if (
      def.effect === 'if-force-destroy-ship' ||
      def.effect === 'falcon-recover-unique' ||
      def.effect === 'scry-own-deck-1'
    ) {
      return activateCardAbility(state, card.uid);
    }
    if (def.effect === 'exile-1-hand-or-discard' || def.effect === 'ship-exile-discard') {
      const hasWeakToExile =
        player.discard.some((c) => isStarterWeakCard(c.defId)) ||
        (def.effect === 'exile-1-hand-or-discard' && player.hand.some((c) => isStarterWeakCard(c.defId)));
      const totalDeck = player.deck.length + player.hand.length + player.discard.length + player.inPlay.length;
      if (hasWeakToExile && totalDeck > 7) {
        return activateCardAbility(state, card.uid);
      }
    }
    if (def.effect === 'exile-for-force-1') {
      // Exile Outer Rim Pilot if Force isn't maxed and deck is large enough
      const totalDeck = player.deck.length + player.hand.length + player.discard.length + player.inPlay.length;
      if (!hasMaxForce(state, faction) && totalDeck >= 11 && state.turn >= 6) {
        return activateCardAbility(state, card.uid);
      }
    }
    if (def.effect === 'exile-from-galaxy-row') {
      const enemy = otherFaction(faction);
      const scaryEnemy = state.galaxyRow.some(
        (c) => getCardDef(c.defId).affiliation === enemy && getCardDef(c.defId).cost >= 5
      );
      if (scaryEnemy) {
        return activateCardAbility(state, card.uid);
      }
    }
    if (def.effect === 'jawa-buy-galaxy-discard') {
      const goodSalvage = state.galaxyDiscard.some((c) => {
        const d = getCardDef(c.defId);
        return (d.affiliation === faction || d.affiliation === 'neutral') && d.cost >= 2 && d.cost <= 4;
      });
      if (goodSalvage) {
        return activateCardAbility(state, card.uid);
      }
    }
  }

  // 4. Use activated Base abilities (Death Star, Sullust, Rodia)
  const baseAvail = getBaseAbilityAvailability(state);
  if (baseAvail.hasAbility && baseAvail.canUse && player.activeBase) {
    const baseDef = getBaseDef(player.activeBase.defId);
    if (baseDef.abilityId === 'death-star-laser') {
      return activateBaseAbility(state);
    }
    if (baseDef.abilityId === 'sullust-exile') {
      const hasWeak = [...player.hand, ...player.discard].some((c) => isStarterWeakCard(c.defId));
      const totalDeck = player.deck.length + player.hand.length + player.discard.length + player.inPlay.length;
      if (hasWeak && totalDeck > 7) {
        return activateBaseAbility(state);
      }
    }
    if (baseDef.abilityId === 'rodia-repair' && player.activeBase.damage >= 4) {
      return activateBaseAbility(state);
    }
  }

  // 5. Check if AI has lethal damage on opponent's base right now!
  const readyTotalAtk = getReadyTotalAttack(state);
  const oppShipHp = opp.capitalShips.reduce(
    (s, ship) => s + Math.max(0, (getCardDef(ship.defId).hp ?? 3) - ship.damage),
    0
  );
  const oppBaseRemaining = opp.activeBase
    ? Math.max(0, getBaseDef(opp.activeBase.defId).hp - opp.activeBase.damage)
    : 0;
  const hothBuffer =
    opp.activeBase &&
    getBaseDef(opp.activeBase.defId).abilityId === 'hoth-shield' &&
    !state.turnPool.baseAttackedThisTurn
      ? 2
      : 0;
  const canDestroyBaseNow =
    opp.activeBase !== null && readyTotalAtk >= oppShipHp + oppBaseRemaining + hothBuffer;

  // 6. Bounty Hunt / Sabotage in Galaxy Row (unless destroying the final winning base right now!)
  const isWinningKill =
    canDestroyBaseNow && opp.destroyedBaseIds.length + 1 >= state.settings.basesToWin;
  if (!isWinningKill) {
    const attackableRow = state.galaxyRow
      .filter((c) => canAttackGalaxyCard(state, c.uid))
      .map((c) => {
        const def = getCardDef(c.defId);
        const reward = def.reward;
        const val =
          (reward?.resources ?? 0) * 2 +
          (reward?.force ?? 0) * 2.5 +
          def.cost * 1.3 -
          (def.targetValue ?? def.cost) * 0.9;
        return { card: c, val, cost: def.cost };
      })
      .filter((entry) => entry.val >= 1.5 || entry.cost >= 5)
      .sort((a, b) => b.val - a.val);

    if (attackableRow.length > 0) {
      return attackGalaxyCard(state, attackableRow[0].card.uid);
    }
  }

  // 7. Purchase best affordable card from Galaxy Row
  const buyable = state.galaxyRow
    .filter((c) => canPurchaseGalaxyCard(state, c.uid))
    .sort((a, b) => cardBuyScore(state, b, faction) - cardBuyScore(state, a, faction));

  if (buyable.length > 0) {
    return purchaseGalaxyCard(state, buyable[0].uid);
  }

  // Or buy an Outer Rim Pilot if 2+ resources remain and AI has fewer than 3 pilots
  if (canPurchaseOuterRimPilot(state)) {
    const ownedPilots = [...player.deck, ...player.hand, ...player.discard, ...player.inPlay].filter(
      (c) => c.defId === 'neu-outer-rim-pilot'
    ).length;
    if (ownedPilots < 3) {
      return purchaseOuterRimPilot(state);
    }
  }

  // 8. Attack enemy Capital Ships / Base with all remaining ready attackers
  if (readyTotalAtk > 0 && (opp.activeBase !== null || opp.capitalShips.length > 0)) {
    // Target weakest ship first to maximize kills & overflow
    const targetShip =
      opp.capitalShips.length > 0
        ? [...opp.capitalShips].sort(
            (a, b) =>
              (getCardDef(a.defId).hp ?? 3) - a.damage - ((getCardDef(b.defId).hp ?? 3) - b.damage)
          )[0].uid
        : undefined;
    return attackOpponent(state, undefined, targetShip);
  }

  // 9. End turn
  return endTurn(state);
}
