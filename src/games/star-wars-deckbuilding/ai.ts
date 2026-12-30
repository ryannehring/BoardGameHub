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
  getRecoverCandidates,
  hasForce,
  hasMaxForce,
  playCard,
  purchaseGalaxyCard,
  purchaseOuterRimPilot,
  resolveChoiceResOrRepair,
  resolveChooseDamageTarget,
  resolveCoruscantScry,
  resolveDestroyCapitalShip,
  resolveDiscardFromHand,
  resolveExileCards,
  resolveExileGalaxyRow,
  resolveFreeAcquire,
  resolveInquisitorChoice,
  resolveJawaBuyDiscard,
  resolveJerjerrodScry,
  resolveOpponentChoice,
  resolvePeekOpponentHand,
  resolveRecoverDiscard,
  resolveRevealGalaxyTop,
  resolveTatooineSwap,
} from './engine';
import type { CardInstance, Faction, PickPrompt, StarWarsDeckState } from './types';
import {
  attackGalaxyShip,
  getRowShipAttack,
  isStarterCard,
  resolvePick,
} from './expansionEngine';
import { canSeatBuyAffiliation, enemyFaction, isOwnAffiliation } from './factions';
import { getShipHp } from './engine';

function isStarterWeakCard(defId: string): boolean {
  if (
    defId === 'emp-shuttle' ||
    defId === 'reb-shuttle' ||
    defId === 'emp-stormtrooper' ||
    defId === 'reb-trooper'
  ) {
    return true;
  }
  // Expansion starters: shuttles and the two starting troopers
  if (!isStarterCard(defId)) return false;
  const def = getCardDef(defId);
  return def.cost === 0 && (def.resources === 1 || def.attack === 2);
}

function cardBuyScore(state: StarWarsDeckState, card: CardInstance, faction: Faction): number {
  const def = getCardDef(card.defId);
  let score = def.cost * 3 + def.attack * 1.4 + def.resources * 1.5 + def.force * 2.2;
  if (def.type === 'capital-ship') score += 5 + (def.hp ?? 3) * 0.8;
  if (def.unique) score += 2.5;
  if (isOwnAffiliation(state, faction, def.affiliation)) score += 1.5;
  if (
    def.effect === 'leia-free-rebel' ||
    def.effect === 'tarkin-borrow-empire' ||
    def.effect === 'krennic-draw' ||
    def.effect === 'han-falcon-draw' ||
    def.effect === 'lando-draw-force-discard'
  ) {
    score += 3.5;
  }
  if ((def.effect === 'rodian-exile-1' || def.effect === 'on-purchase-exile-1-or-2') && state.turn <= 8) {
    score += 3;
  }
  return score;
}

function cardDiscardPriority(defId: string): number {
  const def = getCardDef(defId);
  if (def.cost === 0 && def.attack === 0 && def.resources === 1) return 100; // Shuttles
  if (def.cost === 0 && def.attack === 2) return 80; // Starter troopers
  if (def.cost === 0) return 60; // Inquisitor / Guardian
  return Math.max(1, 40 - def.cost * 4 - (def.unique ? 10 : 0));
}

function playPriority(card: CardInstance): number {
  const def = getCardDef(card.defId);
  let p = 0;
  // Play Force-gaining cards first so "If Force is with you" triggers for other cards!
  if (def.force > 0) p += 55 + def.force * 5;
  // Play Capital Ships early so TIE Fighter draw triggers
  if (def.type === 'capital-ship') p += 45;
  // Play Falcon before Han, Uniques before Chewbacca, Troopers/Vehicles before Veers
  if (def.id === 'reb-falcon') p += 42;
  if (def.unique && def.effect !== 'chewie-unique-draw' && def.effect !== 'han-falcon-draw') p += 20;
  if (def.traits.includes('Trooper') || def.traits.includes('Vehicle')) p += 18;
  // Choice cards early for Force
  if (def.effect === 'choice-inquisitor' || def.effect === 'choice-lobot') p += 30;
  // Draw cards early
  if (def.effect === 'krennic-draw' || def.effect === 'lando-draw-force-discard') p += 28;
  // Conditional Force cards later
  if (
    def.effect === 'if-force-draw-1' ||
    def.effect === 'if-force-repair-3' ||
    def.effect === 'if-force-destroy-ship' ||
    def.effect === 'leia-free-rebel' ||
    def.effect === 'jerjerrod-scry-swap' ||
    def.effect === 'jyn-peek-hand'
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
        if (def.abilityId === 'mon-cala-free-hand' || def.abilityId === 'corellia-free-hand') {
          const bestRow = state.galaxyRow
            .filter((c) => {
              const cd = getCardDef(c.defId);
              return canSeatBuyAffiliation(state, faction, cd.affiliation);
            })
            .reduce((m, c) => Math.max(m, getCardDef(c.defId).cost), 0);
          score += bestRow * 3.2;
        }
        if (def.abilityId === 'death-star-laser') {
          score += opp.capitalShips.length > 0 ? 12 : 6;
        }
        if (def.abilityId === 'hoth-shield' || def.abilityId === 'endor-trooper-vehicle-atk' || def.abilityId === 'yavin4-discard-dmg') {
          score += 7;
        }
        if (def.abilityId === 'reveal-exile-3' && weakCount >= 4 && totalDeckSize > 8) {
          score += 9;
        }
        if (def.abilityId === 'reveal-force-4' && !hasForce(state, faction)) {
          score += 8;
        }
        if (def.abilityId === 'rodia-reveal-purge') {
          const enemy = enemyFaction(state, faction);
          const enemyRowCount = state.galaxyRow.filter((c) => getCardDef(c.defId).affiliation === enemy).length;
          score += enemyRowCount * 3.5;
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
          e === 'while-force-atk-2' ||
          e === 'while-force-atk-4' ||
          e === 'if-force-draw-1' ||
          e === 'if-force-repair-3' ||
          e === 'if-force-destroy-ship' ||
          e === 'leia-free-rebel'
        );
      });
      if (!hasMaxForce(state, faction) && (!hasForce(state, faction) || hasForceCardInHand)) {
        return resolveInquisitorChoice(state, 'force');
      }
      const currentRes = state.turnPool.resources;
      const unlocksBuy = state.galaxyRow.some((c) => {
        const d = getCardDef(c.defId);
        const cost = getEffectivePurchaseCost(state, c.defId);
        return (
          canSeatBuyAffiliation(state, faction, d.affiliation) &&
          cost > currentRes &&
          cost <= currentRes + prompt.amount
        );
      });
      if (unlocksBuy || state.turn <= 4) {
        return resolveInquisitorChoice(state, 'resource');
      }
      return resolveInquisitorChoice(state, 'attack');
    }

    case 'choice-res-or-repair': {
      const baseDamage = player.activeBase?.damage ?? 0;
      if (baseDamage >= prompt.repairAmount && baseDamage >= 4) {
        return resolveChoiceResOrRepair(state, 'repair');
      }
      return resolveChoiceResOrRepair(state, 'resources');
    }

    case 'opponent-choice': {
      const hasWeakCard = player.hand.some((c) => isStarterWeakCard(c.defId));
      if (player.hand.length > 0 && hasWeakCard) {
        return resolveOpponentChoice(state, 'discard');
      }
      return resolveOpponentChoice(state, 'bonus');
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
      const totalCards =
        player.deck.length + player.hand.length + player.discard.length + player.inPlay.length;
      const weak = candidates
        .filter((c) => isStarterWeakCard(c.defId))
        .sort((a, b) => cardDiscardPriority(b.defId) - cardDiscardPriority(a.defId));
      const maxSafe = Math.max(0, Math.min(prompt.maxCount, totalCards - 6));
      if (prompt.exactCount !== undefined) {
        if (weak.length >= prompt.exactCount && totalCards > 6) {
          return resolveExileCards(
            state,
            weak.slice(0, prompt.exactCount).map((c) => c.uid)
          );
        }
        return resolveExileCards(state, []);
      }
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
            prompt.allowedAffiliations.includes(def.affiliation) &&
            (prompt.maxCost === null || def.cost <= prompt.maxCost)
          );
        })
        .sort((a, b) => cardBuyScore(state, b, faction) - cardBuyScore(state, a, faction));
      return resolveFreeAcquire(state, eligible[0]?.uid ?? null, false);
    }

    case 'coruscant-scry': {
      const sorted = [...prompt.cards].sort((a, b) => {
        const da = getCardDef(a.defId);
        const db = getCardDef(b.defId);
        const own = (aff: string) => isOwnAffiliation(state, faction, aff as never);
        const sa = own(da.affiliation) ? da.cost + 5 : da.affiliation === 'neutral' ? da.cost : -da.cost;
        const sb = own(db.affiliation) ? db.cost + 5 : db.affiliation === 'neutral' ? db.cost : -db.cost;
        return sb - sa;
      });
      return resolveCoruscantScry(state, sorted[0].uid);
    }

    case 'reveal-galaxy-top':
      return resolveRevealGalaxyTop(state);

    case 'jerjerrod-scry': {
      if (prompt.canSwap) {
        const topDef = getCardDef(prompt.card.defId);
        const enemy = enemyFaction(state, faction);
        if (isOwnAffiliation(state, faction, topDef.affiliation) && topDef.cost >= 4) {
          const worstRow = state.galaxyRow.find((c) => getCardDef(c.defId).affiliation === enemy);
          if (worstRow) {
            return resolveJerjerrodScry(state, worstRow.uid);
          }
        }
      }
      return resolveJerjerrodScry(state, null);
    }

    case 'peek-opponent-hand': {
      if (prompt.canPlaceOnTop && opp.hand.length > 0) {
        const bestOppCard = [...opp.hand].sort(
          (a, b) => getCardDef(b.defId).cost - getCardDef(a.defId).cost
        )[0];
        return resolvePeekOpponentHand(state, bestOppCard.uid);
      }
      return resolvePeekOpponentHand(state, null);
    }

    case 'recover-discard': {
      const candidates = getRecoverCandidates(player, prompt.filter).sort(
        (a, b) => getCardDef(b.defId).cost - getCardDef(a.defId).cost
      );
      return resolveRecoverDiscard(state, candidates[0]?.uid ?? null, false);
    }

    case 'destroy-capital-ship': {
      if (prompt.allowOppShips && opp.capitalShips.length > 0) {
        const bestShip = [...opp.capitalShips].sort(
          (a, b) => (getCardDef(b.defId).hp ?? 0) - (getCardDef(a.defId).hp ?? 0)
        )[0];
        return resolveDestroyCapitalShip(state, { zone: 'opp-play', uid: bestShip.uid });
      }
      const enemy = enemyFaction(state, faction);
      const rowShips = state.galaxyRow
        .filter((c) => {
          const d = getCardDef(c.defId);
          return (
            d.type === 'capital-ship' &&
            (prompt.allowAnyGalaxyShips || (prompt.allowEnemyGalaxyShips && d.affiliation === enemy))
          );
        })
        .sort((a, b) => getCardDef(b.defId).cost - getCardDef(a.defId).cost);
      if (rowShips.length > 0) {
        return resolveDestroyCapitalShip(state, { zone: 'galaxy-row', uid: rowShips[0].uid });
      }
      return resolveDestroyCapitalShip(state, null);
    }

    case 'choose-damage-target': {
      if (opp.capitalShips.length > 0) {
        const killable = opp.capitalShips.find(
          (s) => getShipHp(state, opp.faction, s) - s.damage <= prompt.damage
        );
        if (killable) {
          return resolveChooseDamageTarget(state, { kind: 'ship', uid: killable.uid });
        }
      }
      if (opp.activeBase) {
        return resolveChooseDamageTarget(state, { kind: 'base' });
      }
      if (opp.capitalShips.length > 0) {
        return resolveChooseDamageTarget(state, { kind: 'ship', uid: opp.capitalShips[0].uid });
      }
      return resolveChooseDamageTarget(state, null);
    }

    case 'jawa-buy-discard': {
      const eligible = state.galaxyDiscard
        .filter((c) => {
          const d = getCardDef(c.defId);
          return (
            canSeatBuyAffiliation(state, faction, d.affiliation) &&
            state.turnPool.resources >= getEffectivePurchaseCost(state, c.defId)
          );
        })
        .sort((a, b) => cardBuyScore(state, b, faction) - cardBuyScore(state, a, faction));
      return resolveJawaBuyDiscard(state, eligible[0]?.uid ?? null);
    }

    case 'exile-galaxy-row': {
      const enemy = enemyFaction(state, faction);
      const enemyCards = state.galaxyRow
        .filter((c) => getCardDef(c.defId).affiliation === enemy)
        .sort((a, b) => getCardDef(b.defId).cost - getCardDef(a.defId).cost);
      return resolveExileGalaxyRow(state, enemyCards[0]?.uid ?? null, false);
    }

    case 'tatooine-swap': {
      const rebelDiscards = state.galaxyDiscard
        .filter((c) => getCardDef(c.defId).affiliation === 'rebel')
        .sort((a, b) => getCardDef(b.defId).cost - getCardDef(a.defId).cost);
      const empRow = state.galaxyRow
        .filter((c) => getCardDef(c.defId).affiliation === 'empire')
        .sort((a, b) => getCardDef(b.defId).cost - getCardDef(a.defId).cost);
      if (rebelDiscards.length > 0 && empRow.length > 0) {
        return resolveTatooineSwap(state, {
          rowCardUid: empRow[0].uid,
          discardCardUid: rebelDiscards[0].uid,
        });
      }
      return resolveTatooineSwap(state, null);
    }

    case 'pick':
      return resolvePick(state, chooseAiPick(state, prompt));
  }
}

function costOf(defId: string | undefined): number {
  return defId ? getCardDef(defId).cost : 0;
}

/** AI choice for the generic Clone Wars / Mandalorian prompts. */
function chooseAiPick(state: StarWarsDeckState, prompt: PickPrompt): string[] {
  const enabled = prompt.options.filter((o) => !o.disabled);
  const byCostDesc = [...enabled].sort((a, b) => costOf(b.defId) - costOf(a.defId));
  const byCostAsc = [...enabled].sort((a, b) => costOf(a.defId) - costOf(b.defId));
  const ids = (o: { id: string } | undefined) => (o ? [o.id] : []);
  const has = (id: string) => enabled.some((o) => o.id === id);
  const faction = prompt.faction;
  const shown = prompt.shownDefIds?.[0];

  switch (prompt.kind) {
    case 'reveal-discard':
      return [shown && (isStarterWeakCard(shown) || costOf(shown) <= 1) && has('discard') ? 'discard' : 'keep'];
    case 'reveal-draw':
      return has('draw') ? ['draw'] : ['keep'];
    case 'reveal-info':
      return ['ok'];
    case 'ahsoka-swap': {
      const best = byCostDesc[0];
      return best && costOf(best.defId) > costOf(shown) ? [best.id] : [];
    }
    case 'dropship':
      return byCostDesc[0] ? [byCostDesc[0].id] : [];
    case 'sep-row-exile':
    case 'grievous':
      return ids(byCostAsc[0]);
    case 'tri-ship': {
      const opp = getOpponent(state, faction);
      const target = [...opp.capitalShips].sort(
        (a, b) => getShipHp(state, opp.faction, a) - a.damage - (getShipHp(state, opp.faction, b) - b.damage)
      )[0];
      return target && has(target.uid) ? [target.uid] : [];
    }
    case 'jar-jar':
      return has('give') ? ['give'] : ['keep'];
    case 'cad-bane':
      return has('destroy') ? ['destroy'] : has('exile') ? ['exile'] : [];
    case 'consular':
      return [];
    case 'paz': {
      const best = [...enabled].sort((a, b) => Number(b.id) - Number(a.id))[0];
      return ids(best);
    }
    case 'langskib':
      return hasForce(state, otherFaction(faction)) && has('neutral') ? ['neutral'] : ['res'];
    case 'geonosis':
    case 'droid-exile-buy': {
      const best = byCostDesc.find((o) => costOf(o.defId) > 0);
      return ids(best);
    }
    case 'mando-card': {
      const weak = enabled.find((o) => o.defId && isStarterWeakCard(o.defId));
      return ids(weak ?? byCostDesc[0]);
    }
    case 'mando-where':
      return [shown && isStarterWeakCard(shown) ? 'exile' : 'top'];
    case 'hijack-buy':
      return [costOf(shown) >= 4 ? 'take' : 'decline'];
    case 'dooku-row': {
      const enemy = enemyFaction(state, faction);
      const target = byCostDesc.find((o) => o.defId && getCardDef(o.defId).affiliation === enemy) ?? byCostDesc[0];
      return ids(target);
    }
    default:
      if (byCostDesc.length === 0) return [];
      return [byCostDesc[0].id];
  }
}

/** Which Clone Wars / Mandalorian activated abilities the AI uses while it plays out its hand. */
function shouldUseExpansionAbility(state: StarWarsDeckState, card: CardInstance): boolean {
  const def = getCardDef(card.defId);
  const faction = state.activeFaction;
  const player = getPlayer(state, faction);
  const opp = getOpponent(state, faction);
  switch (def.effect) {
    case 'reveal-top-may-discard':
    case 'reveal-top-jedi-draw-else-discard':
    case 'reveal-top-jedi-trooper-draw':
    case 'reveal-top-fighter-trooper-atk-2':
    case 'ahsoka-reveal-swap':
    case 'mace-reveal-atk':
    case 'dropship-reveal-5':
    case 'other-trooper-repair-2':
    case 'jedi-or-trooper-deal-2':
    case 'neutral-deal-2':
    case 'cody-trooper-top':
    case 'padme-draw':
    case 'trench-draw':
    case 'grogu-draw':
    case 'unit-to-deck-top':
    case 'exile-sep-row-draw-1':
    case 'exile-sep-row-force-2':
    case 'exile-sep-row-repair-2':
    case 'stap-row-force-1':
    case 'wat-tambor-neutral-swap':
    case 'next-droid-to-top':
    case 'ship-next-buy-to-top':
    case 'next-bh-trooper-to-hand':
    case 'ventress-clear-neutrals':
    case 'dooku-exile-swap':
    case 'other-neutral-draw-1':
    case 'force-next-neutral-discount-2':
    case 'cad-bane-choose':
    case 'firespray-recover-neutral':
    case 'langskib-choose':
    case 'hunter-neutralize-atk':
    case 'armorer-repair':
    case 'neutral-destroy-ship':
    case 'bo-katan-recover':
    case 'neutral-draw-1':
      return true;
    case 'buy-droid-from-exile':
      return (player.exile ?? []).some((c) => {
        const d = getCardDef(c.defId);
        return (
          d.traits.includes('Droid') &&
          d.cost > 0 &&
          canSeatBuyAffiliation(state, faction, d.affiliation) &&
          getEffectivePurchaseCost(state, c.defId) <= state.turnPool.resources
        );
      });
    case 'exile-sep-row-ship-dmg-3':
      return opp.capitalShips.length > 0;
    case 'nute-row-replace':
      return (player.exile ?? []).some((c) => !isStarterCard(c.defId) && getCardDef(c.defId).cost >= 3);
    case 'axe-woves-neutralize':
      return hasForce(state, otherFaction(faction)) && Math.abs(state.forceTrack) >= 2;
    default:
      return false;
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
    const ordered = [...player.hand].sort((a, b) => playPriority(b) - playPriority(a));
    return playCard(state, ordered[0].uid);
  }

  // 3. Use high-value activated card abilities
  for (const card of [...player.inPlay, ...player.capitalShips]) {
    const avail = getCardAbilityAvailability(state, card);
    if (!avail.hasAbility || !avail.canUse) continue;
    const def = getCardDef(card.defId);

    if (
      def.effect === 'choice-res-or-repair' ||
      def.effect === 'if-force-destroy-ship' ||
      def.effect === 'leia-free-rebel' ||
      def.effect === 'tarkin-borrow-empire' ||
      def.effect === 'at-at-recover-trooper' ||
      def.effect === 'sail-barge-recover-bh' ||
      def.effect === 'falcon-recover-unique' ||
      def.effect === 'if-ship-draw-1' ||
      def.effect === 'if-opp-ship-draw-1' ||
      def.effect === 'if-trooper-or-vehicle-draw-1' ||
      def.effect === 'if-force-draw-1' ||
      def.effect === 'if-force-repair-3' ||
      def.effect === 'chewie-unique-draw' ||
      def.effect === 'lando-draw-force-discard'
    ) {
      return activateCardAbility(state, card.uid);
    }
    if (def.effect === 'rodian-exile-1') {
      const hasWeak =
        player.discard.some((c) => isStarterWeakCard(c.defId)) ||
        player.hand.some((c) => isStarterWeakCard(c.defId));
      const totalDeck =
        player.deck.length + player.hand.length + player.discard.length + player.inPlay.length;
      if (hasWeak && totalDeck > 7) {
        return activateCardAbility(state, card.uid);
      }
    }
    if (def.effect === 'exile-self-for-force-1') {
      const totalDeck =
        player.deck.length + player.hand.length + player.discard.length + player.inPlay.length;
      if (!hasMaxForce(state, faction) && totalDeck >= 11 && state.turn >= 6) {
        return activateCardAbility(state, card.uid);
      }
    }
    if (def.effect === 'exile-self-repair-4' && player.activeBase && player.activeBase.damage >= 6) {
      return activateCardAbility(state, card.uid);
    }
    if (def.effect === 'exile-self-destroy-ship' && opp.capitalShips.some((s) => (getCardDef(s.defId).hp ?? 0) >= 5)) {
      return activateCardAbility(state, card.uid);
    }
    if (shouldUseExpansionAbility(state, card)) {
      return activateCardAbility(state, card.uid);
    }
  }

  // 3b. Trask target / Mandalorian Hijacker attacks on galaxy-row capital ships
  for (const c of state.galaxyRow) {
    const info = getRowShipAttack(state, c.uid);
    if (info?.canAttack && (info.mode === 'trask' || getCardDef(c.defId).cost >= 4)) {
      return attackGalaxyShip(state, c.uid);
    }
  }

  // 4. Use activated Base abilities (Death Star Superlaser)
  const baseAvail = getBaseAbilityAvailability(state);
  if (baseAvail.hasAbility && baseAvail.canUse && player.activeBase) {
    if (opp.capitalShips.length > 0) {
      return activateBaseAbility(state);
    }
  }

  // 5. Check if AI has lethal damage on opponent's base right now (accounting for zero ship spillover)
  const readyTotalAtk = getReadyTotalAttack(state);
  const oppShipHp = opp.capitalShips.reduce(
    (s, ship) => s + Math.max(0, getShipHp(state, opp.faction, ship) - ship.damage),
    0
  );
  const oppBaseRemaining = opp.activeBase
    ? Math.max(0, getBaseDef(opp.activeBase.defId).hp - opp.activeBase.damage)
    : 0;
  const hothBuffer =
    opp.activeBase &&
    getBaseDef(opp.activeBase.defId).abilityId === 'hoth-shield'
      ? Math.max(0, 2 - (state.turnPool.hothShieldUsedThisTurn ?? 0))
      : 0;
  const canDestroyBaseNow =
    opp.activeBase !== null &&
    (opp.capitalShips.length === 0
      ? readyTotalAtk >= oppBaseRemaining + hothBuffer
      : readyTotalAtk >= oppShipHp + oppBaseRemaining + hothBuffer);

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
          (reward?.exileUpTo ?? 0) * 2 +
          (reward?.freeFactionPurchase ? 8 : 0) +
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
      (c) => c.defId === 'neu-outer-rim-pilot' || c.defId === 'cwn-outer-rim-pilot'
    ).length;
    if (ownedPilots < 3) {
      return purchaseOuterRimPilot(state);
    }
  }

  // 7b. Spend leftover Resources on attack (Hutt Fighter, Paz Vizsla)
  for (const card of player.inPlay) {
    const e = getCardDef(card.defId).effect;
    if (e !== 'spend-2-atk-2' && e !== 'paz-spend-atk') continue;
    const avail = getCardAbilityAvailability(state, card);
    if (avail.canUse) return activateCardAbility(state, card.uid);
  }

  // 8. Attack enemy Capital Ships / Base with all remaining ready attackers
  if (readyTotalAtk > 0 && (opp.activeBase !== null || opp.capitalShips.length > 0)) {
    const targetShip =
      opp.capitalShips.length > 0
        ? [...opp.capitalShips].sort(
            (a, b) =>
              getShipHp(state, opp.faction, a) - a.damage - (getShipHp(state, opp.faction, b) - b.damage)
          )[0].uid
        : undefined;
    return attackOpponent(state, undefined, targetShip);
  }

  // 9. End turn
  return endTurn(state);
}

/** An answer that is always allowed: nothing, or the first thing there is. */
function simplestAnswer(state: StarWarsDeckState): StarWarsDeckState {
  const prompt = state.prompt!;
  const player = getPlayer(state, prompt.faction);
  switch (prompt.type) {
    case 'choose-base': return chooseNextBase(state, player.availableBaseIds[0]!);
    case 'discard-from-hand': return resolveDiscardFromHand(state, player.hand.slice(0, prompt.count).map((c) => c.uid));
    case 'choice-inquisitor': return resolveInquisitorChoice(state, 'attack');
    case 'choice-res-or-repair': return resolveChoiceResOrRepair(state, 'resources');
    case 'opponent-choice': return resolveOpponentChoice(state, 'bonus');
    case 'exile-cards': return resolveExileCards(state, []);
    case 'free-acquire': return resolveFreeAcquire(state, null);
    case 'coruscant-scry': return resolveCoruscantScry(state, prompt.cards[0]!.uid);
    case 'reveal-galaxy-top': return resolveRevealGalaxyTop(state);
    case 'jerjerrod-scry': return resolveJerjerrodScry(state, null);
    case 'peek-opponent-hand': return resolvePeekOpponentHand(state, null);
    case 'recover-discard': return resolveRecoverDiscard(state, null);
    case 'destroy-capital-ship': return resolveDestroyCapitalShip(state, null);
    case 'choose-damage-target': return resolveChooseDamageTarget(state, null);
    case 'jawa-buy-discard': return resolveJawaBuyDiscard(state, null);
    case 'exile-galaxy-row': return resolveExileGalaxyRow(state, null);
    case 'tatooine-swap': return resolveTatooineSwap(state, null);
    case 'pick': return resolvePick(state, prompt.options.filter((o) => !o.disabled).slice(0, prompt.min).map((o) => o.id));
  }
}

/** One step of the computer. If its idea is refused it does something simpler, so that the match never stands still. */
export function computerStep(state: StarWarsDeckState): StarWarsDeckState {
  if (state.winner) return state;
  try {
    const next = takeAiStep(state);
    if (next !== state) return next;
  } catch {
    // The simple way below.
  }
  return state.prompt ? simplestAnswer(state) : endTurn(state);
}
