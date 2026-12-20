/**
 * Rules for the Clone Wars Edition and the Mandalorian Faction Pack.
 * Pure and deterministic like engine.ts; engine.ts calls the hooks below at fixed points.
 */
import { getBaseDef, getCardDef } from './data';
import { FACTION_STARTERS } from './expansionData';
import {
  addLog,
  cloneState,
  dealDirectDamageToBase,
  drawCards,
  exileCard,
  finishCardAcquisition,
  flushPendingPrompts,
  getEffectiveCardAttack,
  getEffectivePurchaseCost,
  getOpponent,
  getPlayer,
  getShipHp,
  hasForce,
  moveForce,
  nextStateRandom,
  pushActionEvent,
  queuePrompt,
  removeCardFromPlayZones,
  repairBase,
  replenishGalaxyRow,
  resetCardInstance,
  shuffle,
} from './engine';
import type { AbilityAvailability } from './engine';
import { canSeatBuyAffiliation, enemyFaction, factionPlural, seatFaction } from './factions';
import type {
  ActiveBaseState,
  BaseDef,
  CardDef,
  CardInstance,
  Faction,
  PickOption,
  PickPrompt,
  PlayerState,
  StarWarsDeckState,
} from './types';

// =========================================================================
// Small helpers
// =========================================================================

const STARTER_IDS = new Set(Object.values(FACTION_STARTERS).flat());

export function isStarterCard(defId: string): boolean {
  return STARTER_IDS.has(defId);
}

function has(def: CardDef, trait: CardDef['traits'][number]): boolean {
  return def.traits.includes(trait);
}

function isUnit(def: CardDef): boolean {
  return def.type === 'unit';
}

export function getExilePile(state: StarWarsDeckState, seat: Faction): CardInstance[] {
  return getPlayer(state, seat).exile ?? [];
}

function baseAbility(player: PlayerState): BaseDef['abilityId'] | null {
  return player.activeBase ? getBaseDef(player.activeBase.defId).abilityId : null;
}

function forceIsNeutral(state: StarWarsDeckState): boolean {
  return state.forceTrack === 0;
}

/** Moves the Force marker toward the neutral space; returns how many spaces it moved. */
function moveForceTowardNeutral(state: StarWarsDeckState, seat: Faction, steps: number, source: string): number {
  const before = state.forceTrack;
  if (before === 0 || steps <= 0) return 0;
  const after = before > 0 ? Math.max(0, before - steps) : Math.min(0, before + steps);
  state.forceTrack = after;
  const moved = Math.abs(before - after);
  addLog(state, seat, 'force', `${source}: Force moves ${moved} toward neutral (${after === 0 ? 'neutral' : after}).`);
  return moved;
}

function cardOption(card: CardInstance, disabled?: string): PickOption {
  return { id: card.uid, label: getCardDef(card.defId).name, defId: card.defId, uid: card.uid, disabled };
}

function choiceOption(id: string, label: string, disabled?: string): PickOption {
  return { id, label, disabled };
}

interface PickSpec {
  kind: string;
  title: string;
  reason: string;
  options: PickOption[];
  min?: number;
  max?: number;
  skipLabel?: string;
  shownDefIds?: string[];
  sourceUid?: string;
  data?: PickPrompt['data'];
  held?: CardInstance[];
  front?: boolean;
}

function queuePick(state: StarWarsDeckState, seat: Faction, spec: PickSpec): void {
  const prompt: PickPrompt = {
    type: 'pick',
    faction: seat,
    kind: spec.kind,
    title: spec.title,
    reason: spec.reason,
    options: spec.options,
    min: spec.min ?? 1,
    max: spec.max ?? 1,
    skipLabel: spec.skipLabel,
    shownDefIds: spec.shownDefIds,
    sourceUid: spec.sourceUid,
    data: spec.data,
    held: spec.held,
  };
  if (spec.front) {
    if (state.prompt) state.pendingStartPrompts.unshift(prompt);
    else state.prompt = prompt;
  } else {
    queuePrompt(state, prompt);
  }
}

/** Card the player has in play (unit or ship) by uid. */
function findInPlay(player: PlayerState, uid: string | undefined): CardInstance | undefined {
  if (!uid) return undefined;
  return player.inPlay.find((c) => c.uid === uid) ?? player.capitalShips.find((c) => c.uid === uid);
}

/** Make sure the deck has a card to reveal (shuffling the discard pile in if needed). */
function ensureDeck(state: StarWarsDeckState, player: PlayerState): boolean {
  if (player.deck.length > 0) return true;
  if (player.discard.length === 0) return false;
  player.deck = shuffle(player.discard, () => nextStateRandom(state));
  player.discard = [];
  return true;
}

/**
 * Reveal the top card of your deck (it stays there). Obi-Wan Kenobi: "When you reveal Obi-Wan
 * Kenobi from the top of your deck, add him to your hand and reveal the next card instead."
 */
function revealTopOwn(state: StarWarsDeckState, seat: Faction, source: string): CardInstance | null {
  const player = getPlayer(state, seat);
  state.canUndo = false;
  for (let guard = 0; guard < 60; guard++) {
    if (!ensureDeck(state, player)) return null;
    const top = player.deck[player.deck.length - 1];
    if (getCardDef(top.defId).effect === 'obi-wan-reveal') {
      player.deck.pop();
      player.hand.push(top);
      addLog(state, seat, 'play', `${source} reveals Obi-Wan Kenobi → added to hand; revealing the next card.`);
      continue;
    }
    addLog(state, seat, 'play', `${source} reveals ${getCardDef(top.defId).name} from the top of the deck.`);
    return top;
  }
  return null;
}

function rowCardsWhere(state: StarWarsDeckState, test: (def: CardDef) => boolean): CardInstance[] {
  return state.galaxyRow.filter((c) => test(getCardDef(c.defId)));
}

function neutralCardsInPlay(player: PlayerState, excludeUid?: string): number {
  return [...player.inPlay, ...player.capitalShips].filter(
    (c) => c.uid !== excludeUid && getCardDef(c.defId).affiliation === 'neutral'
  ).length;
}

// =========================================================================
// Attack & cost modifiers
// =========================================================================

export function expansionAttackBonus(
  state: StarWarsDeckState,
  card: CardInstance,
  def: CardDef,
  player: PlayerState,
  seat: Faction,
  isRow: boolean
): number {
  let atk = 0;
  const unitsInPlay = player.inPlay;
  const shipsInPlay = player.capitalShips;
  const countIn = (list: CardInstance[], effect: CardDef['effect']) =>
    list.filter((c) => getCardDef(c.defId).effect === effect).length;

  if (isRow) {
    if (def.effect === 'row-attack-atk-2') atk += 2;
    atk += card.rowBonusAttack ?? 0;
  }

  switch (def.effect) {
    case 'other-trooper-atk-2':
      if (unitsInPlay.some((c) => c.uid !== card.uid && has(getCardDef(c.defId), 'Trooper'))) atk += 2;
      break;
    case 'rex-unique-atk': {
      const uniquesInPlay = [...state.players[0].inPlay, ...state.players[1].inPlay].filter(
        (c) => getCardDef(c.defId).unique
      ).length;
      const uniquesInRow = rowCardsWhere(state, (d) => d.unique && isUnit(d)).length;
      atk += uniquesInPlay + uniquesInRow;
      break;
    }
    case 'while-force-atk-3':
      if (hasForce(state, seat)) atk += 3;
      break;
    case 'exiled-this-turn-atk-2':
      if (seat === state.activeFaction && (state.turnPool.exiledThisTurn ?? 0) > 0) atk += 2;
      break;
    case 'bh-in-row-atk-2':
      if (rowCardsWhere(state, (d) => has(d, 'Bounty Hunter')).length > 0) atk += 2;
      break;
    case 'embo-neutral-atk':
      atk += Math.min(6, neutralCardsInPlay(player, card.uid));
      break;
    default:
      break;
  }

  if (isUnit(def)) {
    if (has(def, 'Trooper')) {
      if (hasForce(state, seat)) atk += countIn(unitsInPlay, 'aura-force-troopers-atk-1');
      atk += countIn(shipsInPlay, 'aura-troopers-atk-1');
    }
    if (def.unique) {
      atk += countIn(unitsInPlay, 'aura-unique-atk') * (hasForce(state, seat) ? 2 : 1);
    }
    if (def.affiliation === 'neutral') {
      atk += countIn(shipsInPlay, 'aura-neutral-units-atk-1');
    }
    if (has(def, 'Droid') && baseAbility(player) === 'felucia-droid-atk-1') atk += 1;
  }
  return atk;
}

export function expansionPurchaseDiscount(state: StarWarsDeckState, def: CardDef): number {
  let discount = 0;
  if (def.affiliation === 'neutral') discount += state.turnPool.nextNeutralDiscount ?? 0;
  const player = getPlayer(state, state.activeFaction);
  if (
    def.affiliation === 'mandalorian' &&
    player.activeBase &&
    baseAbility(player) === 'glavis-mando-discount-1' &&
    !player.activeBase.passiveUsedThisTurn
  ) {
    discount += 1;
  }
  return discount;
}

/** Spend one-shot purchase discounts after a paid purchase. */
export function usedExpansionDiscounts(state: StarWarsDeckState, def: CardDef): void {
  if (def.affiliation === 'neutral' && state.turnPool.nextNeutralDiscount) {
    state.turnPool.nextNeutralDiscount = 0;
  }
  const player = getPlayer(state, state.activeFaction);
  if (def.affiliation === 'mandalorian' && player.activeBase && baseAbility(player) === 'glavis-mando-discount-1') {
    player.activeBase.passiveUsedThisTurn = true;
  }
}

// =========================================================================
// Purchases
// =========================================================================

export function purchaseDestinationExpansion(
  state: StarWarsDeckState,
  _seat: Faction,
  def: CardDef,
  isPurchase: boolean,
  overrideDest: 'discard' | 'hand' | 'top-of-deck' | undefined
): { zone: 'hand' | 'top'; label: string } | null {
  if (!isPurchase) return null;
  if (def.effect === 'vulture-droid' || def.effect === 'super-commando' || def.effect === 'protectorate-fighter') {
    return { zone: 'hand', label: `hand (${def.name})` };
  }
  if (overrideDest) return null;
  if ((state.turnPool.nextBhTrooperToHand ?? 0) > 0 && (has(def, 'Bounty Hunter') || has(def, 'Trooper'))) {
    state.turnPool.nextBhTrooperToHand = (state.turnPool.nextBhTrooperToHand ?? 1) - 1;
    return { zone: 'hand', label: 'hand' };
  }
  if ((state.turnPool.nextDroidToTop ?? 0) > 0 && has(def, 'Droid')) {
    state.turnPool.nextDroidToTop = (state.turnPool.nextDroidToTop ?? 1) - 1;
    return { zone: 'top', label: 'top of deck (MTT)' };
  }
  return null;
}

export function onAcquireExpansion(
  state: StarWarsDeckState,
  seat: Faction,
  card: CardInstance,
  def: CardDef,
  isPurchase: boolean
): void {
  if (!isPurchase) return;
  const player = getPlayer(state, seat);

  if (def.effect === 'super-commando' && hasForce(state, seat)) {
    queuePrompt(state, {
      type: 'exile-cards',
      faction: seat,
      maxCount: 1,
      fromHand: true,
      fromDiscard: true,
      reason: 'Super Commando purchased (Force): You may exile 1 card from your hand or discard pile.',
    });
  }
  if (def.effect === 'protectorate-fighter' && forceIsNeutral(state)) {
    if (drawCards(state, seat, 1) > 0) addLog(state, seat, 'buy', 'Protectorate Fighter (Force neutral) → drew 1 card!');
  }
  if (def.effect === 'jar-jar') {
    queueJarJar(state, seat, card.uid, 'purchase');
  }
  // Hondo Ohnaka: "When you purchase a card with a cost of 4 or more, draw 1 card."
  if (def.cost >= 4) {
    for (const h of player.inPlay) {
      if (getCardDef(h.defId).effect !== 'hondo-big-buy-draw') continue;
      if (drawCards(state, seat, 1) > 0) addLog(state, seat, 'buy', `Hondo Ohnaka (${def.name}) → drew 1 card!`);
    }
  }
  // Balutar Swoop Rider: "When you purchase a card, move the Force marker 1 space toward neutral."
  for (const r of player.inPlay) {
    if (getCardDef(r.defId).effect !== 'swoop-buy-neutralize') continue;
    moveForceTowardNeutral(state, seat, 1, 'Balutar Swoop Rider');
  }
}

function queueJarJar(state: StarWarsDeckState, seat: Faction, uid: string, when: 'purchase' | 'play'): void {
  const canPay = state.turnPool.resources >= 2;
  queuePick(state, seat, {
    kind: 'jar-jar',
    title: 'Jar Jar Binks',
    reason: `You ${when === 'play' ? 'played' : 'purchased'} Jar Jar Binks. You may spend 2 Resources to gain 1 Force and place him in your opponent's discard pile.`,
    options: [
      choiceOption('give', 'Spend 2 Res: +1 Force, give him away', canPay ? undefined : 'Needs 2 Resources'),
      choiceOption('keep', 'Keep Jar Jar'),
    ],
    shownDefIds: ['cwn-jar-jar-binks'],
    data: { uid },
  });
}

// =========================================================================
// Playing cards
// =========================================================================

export function onCardPlayedExpansion(
  state: StarWarsDeckState,
  seat: Faction,
  card: CardInstance,
  def: CardDef
): void {
  const player = getPlayer(state, seat);
  const ability = baseAbility(player);
  if (ability === 'christophsis' && has(def, 'Transport')) {
    repairBase(state, seat, 1, `Christophsis (${def.name})`);
  }
  if (ability === 'kalevala-trooper-repair-1' && has(def, 'Trooper')) {
    repairBase(state, seat, 1, `Kalevala (${def.name})`);
  }
  if (has(def, 'Trooper') && !state.turnPool.firstTrooperPlayed) {
    state.turnPool.firstTrooperPlayed = true;
    if (ability === 'kamino-trooper-recover') {
      const troopers = player.discard.filter((c) => has(getCardDef(c.defId), 'Trooper'));
      if (troopers.length > 0) {
        queuePick(state, seat, {
          kind: 'to-hand',
          title: 'Kamino',
          reason: 'Kamino: add a Trooper from your discard pile to your hand.',
          options: troopers.map((c) => cardOption(c)),
          min: 0,
          skipLabel: 'Skip',
          data: { source: 'Kamino', from: 'discard' },
        });
      }
    }
  }
  if (def.effect === 'jar-jar') {
    queueJarJar(state, seat, card.uid, 'play');
  }
}

// =========================================================================
// Turn start / end, bases
// =========================================================================

export function onBeginTurnExpansion(state: StarWarsDeckState, seat: Faction): void {
  const player = getPlayer(state, seat);
  if (player.capitalShips.length > 0) state.turnPool.hadShipAtStart = true;
  if (player.carriedResources && player.carriedResources > 0) {
    state.turnPool.resources += player.carriedResources;
    addLog(state, seat, 'base', `Mygeeto: ${player.carriedResources} unspent Resources carried over.`);
    player.carriedResources = 0;
  }
  const ability = baseAbility(player);
  if (ability === 'arvala-turn-start') arvalaTrigger(state, seat);
  if (ability === 'turn-start-reveal-may-discard') coruscantRevealTrigger(state, seat, false);
  const owed = player.pendingExileNextTurn ?? 0;
  if (owed > 0) {
    player.pendingExileNextTurn = 0;
    for (let i = 0; i < owed; i++) {
      state.pendingStartPrompts.push({
        type: 'exile-cards',
        faction: seat,
        maxCount: 1,
        fromHand: true,
        fromDiscard: true,
        reason: 'Aurore-class Freighter was defeated: you may exile 1 card from your hand or discard pile.',
      });
    }
  }
}

function arvalaTrigger(state: StarWarsDeckState, seat: Faction): void {
  if (forceIsNeutral(state)) {
    state.turnPool.resources += 1;
    addLog(state, seat, 'base', 'Arvala-VII (Force neutral) → +1 Resource.');
  } else {
    moveForceTowardNeutral(state, seat, 1, 'Arvala-VII');
  }
}

function coruscantRevealTrigger(state: StarWarsDeckState, seat: Faction, front: boolean): void {
  const top = revealTopOwn(state, seat, 'Coruscant');
  if (!top) return;
  const prompt: PickPrompt = {
    type: 'pick',
    faction: seat,
    kind: 'reveal-discard',
    title: 'Coruscant',
    reason: 'Coruscant: the top card of your deck is revealed. You may discard it.',
    options: [choiceOption('discard', 'Discard it'), choiceOption('keep', 'Leave it on top')],
    min: 1,
    max: 1,
    shownDefIds: [top.defId],
    data: { uid: top.uid, source: 'Coruscant' },
  };
  if (front) state.pendingStartPrompts.unshift(prompt);
  else state.pendingStartPrompts.push(prompt);
}

export function onBaseRevealedExpansion(state: StarWarsDeckState, seat: Faction, baseDef: BaseDef): void {
  const player = getPlayer(state, seat);
  const own = seatFaction(state, seat);
  const enemy = enemyFaction(state, seat);
  const front = (p: PickSpec) => queueFrontPick(state, seat, p);
  switch (baseDef.abilityId) {
    case 'reveal-free-own-or-neutral-hand':
      state.pendingStartPrompts.unshift({
        type: 'free-acquire',
        faction: seat,
        allowedAffiliations: [own, 'neutral'],
        destination: 'hand',
        maxCost: null,
        sourceName: baseDef.name,
        reason: `${baseDef.name} revealed: Purchase a ${factionPlural(own)} or neutral card from the galaxy row for free and add it to your hand.`,
      });
      break;
    case 'christophsis':
      if (player.activeBase) {
        player.activeBase.damage += 4;
        addLog(state, seat, 'base', `Christophsis revealed: it takes 4 damage (${baseDef.hp - player.activeBase.damage}/${baseDef.hp} HP).`);
      }
      break;
    case 'turn-start-reveal-may-discard':
      coruscantRevealTrigger(state, seat, true);
      break;
    case 'arvala-turn-start':
      arvalaTrigger(state, seat);
      break;
    case 'tython-reveal-neutralize':
      moveForceTowardNeutral(state, seat, 3, 'Tython');
      break;
    case 'ryloth-reveal': {
      const enemies = rowCardsWhere(state, (d) => d.affiliation === enemy);
      if (enemies.length > 0) {
        front({
          kind: 'ryloth-exile',
          title: 'Ryloth',
          reason: 'Ryloth revealed: exile 1 enemy card from the galaxy row.',
          options: enemies.map((c) => cardOption(c)),
        });
      } else {
        queueRylothTop(state, seat, true);
      }
      break;
    }
    case 'cato-neimoidia-reveal': {
      const enemies = rowCardsWhere(state, (d) => d.affiliation === enemy);
      if (enemies.length > 0) {
        front({
          kind: 'cato-discard',
          title: 'Cato Neimoidia',
          reason: 'Cato Neimoidia revealed: discard 1 enemy card from the galaxy row.',
          options: enemies.map((c) => cardOption(c)),
        });
      }
      break;
    }
    case 'lola-sayu-reveal': {
      const opp = getOpponent(state, seat);
      if (opp.discard.length > 0) {
        front({
          kind: 'lola-sayu',
          title: 'Lola Sayu',
          reason: "Lola Sayu revealed: place 1 card from your opponent's discard pile facedown under this base.",
          options: opp.discard.map((c) => cardOption(c)),
        });
      }
      break;
    }
    case 'trask-reveal': {
      const ships = rowCardsWhere(state, (d) => d.type === 'capital-ship');
      if (ships.length > 0) {
        front({
          kind: 'trask',
          title: 'Trask',
          reason: 'Trask revealed: choose a capital ship in the galaxy row. Your units can attack it this turn; if you destroy it, you get it for free.',
          options: ships.map((c) => cardOption(c)),
        });
      }
      break;
    }
    default:
      break;
  }
}

function queueFrontPick(state: StarWarsDeckState, seat: Faction, spec: PickSpec): void {
  const prompt: PickPrompt = {
    type: 'pick',
    faction: seat,
    kind: spec.kind,
    title: spec.title,
    reason: spec.reason,
    options: spec.options,
    min: spec.min ?? 1,
    max: spec.max ?? 1,
    skipLabel: spec.skipLabel,
    shownDefIds: spec.shownDefIds,
    data: spec.data,
  };
  state.pendingStartPrompts.unshift(prompt);
}

function queueRylothTop(state: StarWarsDeckState, seat: Faction, front: boolean): void {
  const player = getPlayer(state, seat);
  if (player.discard.length === 0) return;
  const spec: PickSpec = {
    kind: 'ryloth-top',
    title: 'Ryloth',
    reason: 'Ryloth: place 1 card from your discard pile on top of your deck.',
    options: player.discard.map((c) => cardOption(c)),
  };
  if (front) queueFrontPick(state, seat, spec);
  else queuePick(state, seat, spec);
}

export function onEndTurnExpansion(state: StarWarsDeckState, seat: Faction): void {
  const player = getPlayer(state, seat);
  if (baseAbility(player) === 'mygeeto-keep-resources' && state.turnPool.resources > 0) {
    player.carriedResources = (player.carriedResources ?? 0) + state.turnPool.resources;
    addLog(state, seat, 'base', `Mygeeto keeps ${state.turnPool.resources} unspent Resources for next turn.`);
  }
}

export function onBaseDestroyedExpansion(state: StarWarsDeckState, ownerSeat: Faction, base: ActiveBaseState): void {
  if (!base.underCards || base.underCards.length === 0) return;
  const opp = getOpponent(state, ownerSeat);
  for (const c of base.underCards) opp.discard.push(c);
  addLog(state, opp.faction, 'base', `Lola Sayu destroyed: ${base.underCards.length} card returned to ${opp.name}'s discard pile.`);
  base.underCards = [];
}

export function getExpansionBaseAbility(state: StarWarsDeckState, baseDef: BaseDef): AbilityAvailability | null {
  if (baseDef.abilityId !== 'geonosis-droid-buyback') return null;
  const player = getPlayer(state, state.activeFaction);
  const droids = player.discard.filter((c) => has(getCardDef(c.defId), 'Droid'));
  const affordable = droids.some((c) => getCardDef(c.defId).cost <= state.turnPool.resources);
  return {
    hasAbility: true,
    canUse: !state.prompt && affordable,
    label: 'Geonosis: Buy Back Droid',
    reason: droids.length === 0 ? 'No Droid in your discard pile' : !affordable ? 'Not enough Resources' : undefined,
  };
}

export function activateExpansionBaseAbility(state: StarWarsDeckState, seat: Faction, baseDef: BaseDef): boolean {
  if (baseDef.abilityId !== 'geonosis-droid-buyback') return false;
  const player = getPlayer(state, seat);
  if (!player.activeBase) return false;
  const droids = player.discard.filter((c) => has(getCardDef(c.defId), 'Droid'));
  player.activeBase.abilityUsed = true;
  queuePick(state, seat, {
    kind: 'geonosis',
    title: 'Geonosis',
    reason: 'Spend Resources equal to the cost of a Droid in your discard pile to add it to your hand.',
    options: droids.map((c) => {
      const cost = getCardDef(c.defId).cost;
      return { ...cardOption(c, cost > state.turnPool.resources ? `Costs ${cost}` : undefined), label: `${getCardDef(c.defId).name} (${cost} Res)` };
    }),
    min: 0,
    skipLabel: 'Cancel',
    data: { refundBase: true },
  });
  return true;
}

// =========================================================================
// Galaxy row hooks
// =========================================================================

/** Nute Gunray: the next card to leave the row is replaced from your exile pile. */
export function onRowCardAddedExpansion(state: StarWarsDeckState, card: CardInstance): void {
  if (!state.turnPool || !state.turnPool.nuteReplace) return;
  const seat = state.activeFaction;
  state.turnPool.nuteReplace -= 1;
  const candidates = getExilePile(state, seat).filter((c) => !isStarterCard(c.defId));
  if (candidates.length === 0) {
    addLog(state, seat, 'play', 'Nute Gunray: no non-starter card in your exile pile to put into the galaxy row.');
    return;
  }
  queuePick(state, seat, {
    kind: 'nute-replace',
    title: 'Nute Gunray',
    reason: `A card left the galaxy row. Replace the new card (${getCardDef(card.defId).name}) with a non-starter card from your exile pile.`,
    options: candidates.map((c) => cardOption(c)),
    shownDefIds: [card.defId],
    data: { newUid: card.uid },
  });
}

export function onRowTargetDefeatedExpansion(
  state: StarWarsDeckState,
  seat: Faction,
  targetDef: CardDef,
  committedUnits: CardInstance[]
): void {
  const player = getPlayer(state, seat);
  for (const unit of committedUnits) {
    const uDef = getCardDef(unit.defId);
    switch (uDef.effect) {
      case 'grievous-double-reward': {
        const droids = player.hand.filter((c) => has(getCardDef(c.defId), 'Droid'));
        if (droids.length > 0 && targetDef.reward) {
          queuePick(state, seat, {
            kind: 'grievous',
            title: 'General Grievous',
            reason: `Exile a Droid from your hand to receive ${targetDef.name}'s reward (${targetDef.reward.summary}) a second time.`,
            options: droids.map((c) => cardOption(c)),
            min: 0,
            skipLabel: 'Skip',
            data: { targetDefId: targetDef.id },
          });
        }
        break;
      }
      case 'latts-razzi-bounty': {
        const inPlay = player.inPlay.filter((c) => has(getCardDef(c.defId), 'Bounty Hunter')).length;
        const inRow = rowCardsWhere(state, (d) => has(d, 'Bounty Hunter')).length;
        const gain = inPlay + inRow;
        if (gain > 0) {
          state.turnPool.resources += gain;
          addLog(state, seat, 'play', `Latts Razzi defeats a target → +${gain} Resources (${gain} Bounty Hunters).`);
        }
        break;
      }
      case 'mando-bounty-discard':
        if (player.discard.length > 0) {
          queuePick(state, seat, {
            kind: 'mando-card',
            title: 'The Mandalorian',
            reason: 'Choose a card in your discard pile. Next you place it on top of your deck or exile it.',
            options: player.discard.map((c) => cardOption(c)),
            min: 0,
            skipLabel: 'Skip',
          });
        }
        break;
      default:
        break;
    }
  }
  if (baseAbility(player) === 'nevarro-defeat-draw-1') {
    if (drawCards(state, seat, 1) > 0) addLog(state, seat, 'base', 'Nevarro: target defeated → drew 1 card!');
  }
}

/** Grant a target's printed reward again (General Grievous). */
function grantRewardAgain(state: StarWarsDeckState, seat: Faction, targetDef: CardDef): void {
  const reward = targetDef.reward;
  if (!reward) return;
  const player = getPlayer(state, seat);
  if (reward.resources) state.turnPool.resources += reward.resources;
  if (reward.force) moveForce(state, seat, reward.force, `${targetDef.name} reward (Grievous)`);
  if (reward.draw) drawCards(state, seat, reward.draw);
  if (reward.repair) repairBase(state, seat, reward.repair, `${targetDef.name} reward (Grievous)`);
  if (reward.exileUpTo) {
    queuePrompt(state, {
      type: 'exile-cards',
      faction: seat,
      maxCount: reward.exileUpTo,
      fromHand: true,
      fromDiscard: true,
      reason: `${targetDef.name} reward again: Exile up to ${reward.exileUpTo} card${reward.exileUpTo > 1 ? 's' : ''} from your hand or discard pile.`,
    });
  }
  if (reward.exileExactly) {
    const count = Math.min(reward.exileExactly, player.hand.length + player.discard.length);
    if (count > 0) {
      queuePrompt(state, {
        type: 'exile-cards',
        faction: seat,
        maxCount: count,
        exactCount: count,
        fromHand: true,
        fromDiscard: true,
        reason: `${targetDef.name} reward again: Exile ${count} card${count > 1 ? 's' : ''}.`,
      });
    }
  }
  if (reward.freeFactionPurchase) {
    const own = seatFaction(state, seat);
    queuePrompt(state, {
      type: 'free-acquire',
      faction: seat,
      allowedAffiliations: [own],
      destination: 'discard',
      maxCost: null,
      sourceName: `${targetDef.name} Reward`,
      reason: `${targetDef.name} reward again: Purchase a ${factionPlural(own)} card from the galaxy row for free!`,
    });
  }
  addLog(state, seat, 'play', `General Grievous: ${targetDef.name}'s reward again (${reward.summary}).`);
}

/** Vulture Droid: "After this unit attacks, you must exile this card." */
export function afterAttackExpansion(state: StarWarsDeckState, seat: Faction, attackerUids: string[]): void {
  const player = getPlayer(state, seat);
  for (const uid of attackerUids) {
    const unit = player.inPlay.find((c) => c.uid === uid);
    if (!unit || getCardDef(unit.defId).effect !== 'vulture-droid') continue;
    const removed = removeCardFromPlayZones(player, uid);
    if (removed) {
      exileCard(state, seat, removed);
      addLog(state, seat, 'play', 'Vulture Droid attacked → exiled.');
    }
  }
}

/** Aurore-class Freighter: "When this card is defeated, each player may exile 1 card from their hand or discard pile." */
export function onCapitalShipDestroyed(state: StarWarsDeckState, ship: CardInstance): void {
  if (getCardDef(ship.defId).effect !== 'aurore-defeated-exile') return;
  const seat = state.activeFaction;
  const me = getPlayer(state, seat);
  const opp = getOpponent(state, seat);
  if (me.hand.length + me.discard.length > 0) {
    queuePrompt(state, {
      type: 'exile-cards',
      faction: seat,
      maxCount: 1,
      fromHand: true,
      fromDiscard: true,
      reason: 'Aurore-class Freighter was defeated: you may exile 1 card from your hand or discard pile.',
    });
  }
  if (opp.hand.length + opp.discard.length > 0) {
    if (opp.isAI || me.isAI) {
      queuePrompt(state, {
        type: 'exile-cards',
        faction: opp.faction,
        maxCount: 1,
        fromHand: true,
        fromDiscard: true,
        reason: 'Aurore-class Freighter was defeated: you may exile 1 card from your hand or discard pile.',
      });
    } else {
      // Two humans: the opponent chooses privately at the start of their next turn.
      opp.pendingExileNextTurn = (opp.pendingExileNextTurn ?? 0) + 1;
      addLog(state, seat, 'play', `Aurore-class Freighter defeated: ${opp.name} may exile 1 card at the start of their turn.`);
    }
  }
}

// =========================================================================
// Activated card abilities
// =========================================================================

function avail(canUse: boolean, label: string, reason?: string): AbilityAvailability {
  return { hasAbility: true, canUse, label, reason: canUse ? undefined : reason };
}

export function getExpansionAbility(
  state: StarWarsDeckState,
  card: CardInstance,
  def: CardDef
): AbilityAvailability | null {
  const seat = state.activeFaction;
  const player = getPlayer(state, seat);
  const opp = getOpponent(state, seat);
  const free = !state.prompt;
  const deckOrDiscard = player.deck.length + player.discard.length > 0;
  const sepRow = rowCardsWhere(state, (d) => d.affiliation === 'separatist').length > 0;
  const neutral = forceIsNeutral(state);
  const force = hasForce(state, seat);
  const otherTrooper = player.inPlay.some((c) => c.uid !== card.uid && has(getCardDef(c.defId), 'Trooper'));

  switch (def.effect) {
    case 'reveal-top-may-discard':
    case 'reveal-top-jedi-draw-else-discard':
    case 'reveal-top-jedi-trooper-draw':
    case 'reveal-top-fighter-trooper-atk-2':
    case 'ahsoka-reveal-swap':
    case 'mace-reveal-atk':
      return avail(free && deckOrDiscard, 'Reveal Top Card', 'Your deck and discard pile are empty');
    case 'dropship-reveal-5':
      return avail(free && deckOrDiscard, 'Reveal Top 5', 'Your deck and discard pile are empty');
    case 'other-trooper-repair-2': {
      const damaged = Boolean(player.activeBase && player.activeBase.damage > 0);
      return avail(free && otherTrooper && damaged, 'Repair 2', !otherTrooper ? 'Needs another Trooper in play' : 'Base is at full HP');
    }
    case 'jedi-or-trooper-deal-2': {
      const ok = otherTrooper || player.inPlay.some((c) => has(getCardDef(c.defId), 'Jedi'));
      return avail(free && ok && Boolean(opp.activeBase), 'Deal 2 to Base', !ok ? 'Needs a Jedi or another Trooper in play' : 'No enemy base');
    }
    case 'cody-trooper-top': {
      const ok = player.discard.some((c) => has(getCardDef(c.defId), 'Trooper'));
      return avail(free && ok, force ? 'Trooper → Hand' : 'Trooper → Deck Top', 'No Trooper in discard');
    }
    case 'padme-draw':
    case 'trench-draw':
    case 'grogu-draw':
      return avail(free && deckOrDiscard, 'Draw', 'No cards to draw');
    case 'unit-to-deck-top': {
      const ok = player.inPlay.some((c) => c.uid !== card.uid);
      return avail(free && ok, 'Unit → Deck Top', 'No other unit in play');
    }
    case 'exile-sep-row-draw-1':
      return avail(free && sepRow, 'Exile Row → Draw 1', 'No Separatist card in the galaxy row');
    case 'exile-sep-row-ship-dmg-3':
      return avail(free && sepRow, 'Exile Row → 3 Ship Dmg', 'No Separatist card in the galaxy row');
    case 'exile-sep-row-force-2':
      return avail(free && sepRow, 'Exile Row → +2 Force', 'No Separatist card in the galaxy row');
    case 'exile-sep-row-repair-2':
      return avail(free && sepRow, 'Exile Row → Repair 2', 'No Separatist card in the galaxy row');
    case 'nute-row-replace':
      return avail(free, 'Arm Row Replace');
    case 'stap-row-force-1': {
      const enemy = enemyFaction(state, seat);
      const e = rowCardsWhere(state, (d) => d.affiliation === enemy).length;
      const s = rowCardsWhere(state, (d) => d.affiliation === 'separatist').length;
      return avail(free && e > s, '+1 Force', `Needs more enemy than Separatist row cards (${e} vs ${s})`);
    }
    case 'wat-tambor-neutral-swap': {
      const ok = rowCardsWhere(state, (d) => d.affiliation === 'neutral').length > 0;
      return avail(free && ok, 'Discard Neutral Row Card', 'No neutral card in the galaxy row');
    }
    case 'next-droid-to-top':
      return avail(free, 'Next Droid → Deck Top');
    case 'ship-next-buy-to-top':
      return avail(free, 'Next Buy → Deck Top');
    case 'next-bh-trooper-to-hand':
      return avail(free, 'Next BH/Trooper → Hand');
    case 'foundling-next-to-hand':
      return avail(free, 'Exile → Next BH/Trooper to Hand');
    case 'ventress-clear-neutrals': {
      const ok = rowCardsWhere(state, (d) => d.affiliation === 'neutral' && isUnit(d)).length > 0 ||
        (force && rowCardsWhere(state, (d) => d.affiliation === enemyFaction(state, seat) && isUnit(d)).length > 0);
      return avail(free && ok, 'Clear Row Units', 'No neutral unit in the galaxy row');
    }
    case 'dooku-exile-swap': {
      const ex = getExilePile(state, seat).some((c) => !isStarterCard(c.defId));
      const units = rowCardsWhere(state, isUnit).length > 0;
      return avail(free && force && ex && units, 'Swap Row ↔ Exile', !force ? 'Requires the Force' : !ex ? 'No non-starter card in your exile pile' : 'No unit in the galaxy row');
    }
    case 'protocol-droid-dig':
      return avail(free && state.galaxyDeck.length > 0, 'Exile → Dig Galaxy Deck', 'Galaxy deck is empty');
    case 'other-neutral-draw-1': {
      const ok = neutralCardsInPlay(player, card.uid) > 0;
      return avail(free && ok, 'Draw 1', 'Needs another neutral card in play');
    }
    case 'force-next-neutral-discount-2':
      return avail(free && force, 'Next Neutral −2 Cost', 'Requires the Force');
    case 'spend-2-atk-2':
      return avail(free && state.turnPool.resources >= 2, 'Spend 2 Res → +2 Atk', 'Needs 2 Resources');
    case 'exile-self-buy-discard-to-hand': {
      const ok = state.galaxyDiscard.some(
        (c) => canSeatBuyAffiliation(state, seat, getCardDef(c.defId).affiliation) &&
          getEffectivePurchaseCost(state, c.defId) <= state.turnPool.resources
      );
      return avail(free && ok, 'Exile → Buy From Discard', 'No affordable card in the galaxy discard pile');
    }
    case 'cad-bane-choose': {
      const n = neutralCardsInPlay(player);
      const anyChoice = opp.capitalShips.length > 0 || player.hand.length + player.discard.length > 0;
      return avail(free && n >= 3 && anyChoice, 'Choose Effect', n < 3 ? `Needs 3 neutral cards in play (${n})` : 'Nothing to resolve');
    }
    case 'firespray-recover-neutral': {
      const ok = player.discard.some((c) => {
        const d = getCardDef(c.defId);
        return d.affiliation === 'neutral' && isUnit(d);
      });
      return avail(free && ok, 'Recover Neutral Unit', 'No neutral unit in discard');
    }
    case 'consular-swap-top':
      return avail(free && player.hand.length > 0 && deckOrDiscard, 'Swap Hand ↔ Deck Top', player.hand.length === 0 ? 'No cards in hand' : 'No deck to swap with');
    case 'buy-droid-from-exile': {
      const droids = getExilePile(state, seat).filter((c) => {
        const d = getCardDef(c.defId);
        return has(d, 'Droid') && canSeatBuyAffiliation(state, seat, d.affiliation);
      });
      const ok = droids.some((c) => getEffectivePurchaseCost(state, c.defId) <= state.turnPool.resources);
      return avail(free && ok, 'Buy Droid From Exile', droids.length === 0 ? 'No Droid in your exile pile' : 'Not enough Resources');
    }
    case 'paz-spend-atk':
      return avail(free && state.turnPool.resources > 0, 'Spend Res → Atk', 'No Resources to spend');
    case 'neutral-deal-2':
      return avail(free && neutral && Boolean(opp.activeBase), 'Deal 2 to Base', !neutral ? 'Force must be neutral' : 'No enemy base');
    case 'langskib-choose':
      return avail(free, 'Choose Effect');
    case 'hunter-neutralize-atk':
      return avail(free && force, 'Neutralize → +Atk', 'Requires the Force');
    case 'axe-woves-neutralize':
      return avail(free, 'To Galaxy Deck → Neutral');
    case 'armorer-repair': {
      const damaged = Boolean(player.activeBase && player.activeBase.damage > 0);
      return avail(free && damaged, neutral ? 'Repair 5' : 'Repair 3', 'Base is at full HP');
    }
    case 'neutral-destroy-ship':
      return avail(free && neutral && opp.capitalShips.length > 0, 'Destroy Enemy Ship', !neutral ? 'Force must be neutral' : 'No enemy capital ship');
    case 'bo-katan-recover': {
      const ok = player.discard.some((c) => getCardDef(c.defId).affiliation === 'mandalorian');
      return avail(free && neutral && ok, 'Recover Mandalorian', !neutral ? 'Force must be neutral' : 'No Mandalorian card in discard');
    }
    case 'neutral-draw-1':
      return avail(free && neutral && deckOrDiscard, 'Draw 1', 'Force must be neutral');
    default:
      return null;
  }
}

export function activateExpansionAbility(
  state: StarWarsDeckState,
  seat: Faction,
  card: CardInstance,
  def: CardDef
): boolean {
  const player = getPlayer(state, seat);
  const opp = getOpponent(state, seat);
  const name = def.name;
  card.abilityUsed = true;

  const sepRowPick = (next: string, reason: string) =>
    queuePick(state, seat, {
      kind: 'sep-row-exile',
      title: name,
      reason,
      options: rowCardsWhere(state, (d) => d.affiliation === 'separatist').map((c) => cardOption(c)),
      min: 0,
      skipLabel: 'Cancel',
      sourceUid: card.uid,
      data: { next, refund: true },
    });

  switch (def.effect) {
    case 'reveal-top-may-discard': {
      const top = revealTopOwn(state, seat, name);
      if (!top) break;
      queuePick(state, seat, {
        kind: 'reveal-discard',
        title: name,
        reason: `${name}: the top card of your deck is revealed. You may discard it.`,
        options: [choiceOption('discard', 'Discard it'), choiceOption('keep', 'Leave it on top')],
        shownDefIds: [top.defId],
        data: { uid: top.uid, source: name },
      });
      break;
    }
    case 'reveal-top-jedi-draw-else-discard': {
      const top = revealTopOwn(state, seat, name);
      if (!top) break;
      const jedi = has(getCardDef(top.defId), 'Jedi');
      queuePick(state, seat, {
        kind: jedi ? 'reveal-draw' : 'reveal-discard',
        title: name,
        reason: jedi ? `${name}: it is a Jedi. You may draw it.` : `${name}: it is not a Jedi. You may discard it.`,
        options: jedi
          ? [choiceOption('draw', 'Draw it'), choiceOption('keep', 'Leave it on top')]
          : [choiceOption('discard', 'Discard it'), choiceOption('keep', 'Leave it on top')],
        shownDefIds: [top.defId],
        data: { uid: top.uid, source: name },
      });
      break;
    }
    case 'reveal-top-jedi-trooper-draw': {
      const top = revealTopOwn(state, seat, name);
      if (!top) break;
      const d = getCardDef(top.defId);
      const ok = has(d, 'Jedi') || has(d, 'Trooper');
      queuePick(state, seat, {
        kind: ok ? 'reveal-draw' : 'reveal-info',
        title: name,
        reason: ok ? `${name}: it is a ${has(d, 'Jedi') ? 'Jedi' : 'Trooper'}. You may draw it.` : `${name}: not a Jedi or Trooper. It stays on top.`,
        options: ok ? [choiceOption('draw', 'Draw it'), choiceOption('keep', 'Leave it on top')] : [choiceOption('ok', 'OK')],
        shownDefIds: [top.defId],
        data: { uid: top.uid, source: name },
      });
      break;
    }
    case 'reveal-top-fighter-trooper-atk-2': {
      const top = revealTopOwn(state, seat, name);
      if (!top) break;
      const d = getCardDef(top.defId);
      const ok = has(d, 'Fighter') || has(d, 'Trooper');
      if (ok) card.bonusAttack += 2;
      queuePick(state, seat, {
        kind: 'reveal-info',
        title: name,
        reason: ok ? `${name}: ${d.name} is a ${has(d, 'Fighter') ? 'Fighter' : 'Trooper'} → +2 Attack.` : `${name}: ${d.name} is not a Fighter or Trooper. No bonus.`,
        options: [choiceOption('ok', 'OK')],
        shownDefIds: [top.defId],
      });
      break;
    }
    case 'mace-reveal-atk': {
      const top = revealTopOwn(state, seat, name);
      if (!top) break;
      const d = getCardDef(top.defId);
      const bonus = hasForce(state, seat) ? Math.min(5, d.cost) : 0;
      card.bonusAttack += bonus;
      queuePick(state, seat, {
        kind: 'reveal-info',
        title: name,
        reason: hasForce(state, seat) ? `${name}: ${d.name} costs ${d.cost} → +${bonus} Attack.` : `${name}: the Force is not with you. No bonus.`,
        options: [choiceOption('ok', 'OK')],
        shownDefIds: [top.defId],
      });
      break;
    }
    case 'ahsoka-reveal-swap': {
      const top = revealTopOwn(state, seat, name);
      if (!top) break;
      if (hasForce(state, seat) && player.discard.length > 0) {
        queuePick(state, seat, {
          kind: 'ahsoka-swap',
          title: name,
          reason: `${name}: you may swap the revealed ${getCardDef(top.defId).name} with a card from your discard pile.`,
          options: player.discard.map((c) => cardOption(c)),
          min: 0,
          skipLabel: 'Leave it on top',
          shownDefIds: [top.defId],
          data: { uid: top.uid },
        });
      } else {
        queuePick(state, seat, {
          kind: 'reveal-info',
          title: name,
          reason: hasForce(state, seat) ? `${name}: your discard pile is empty.` : `${name}: the Force is not with you, so you cannot swap.`,
          options: [choiceOption('ok', 'OK')],
          shownDefIds: [top.defId],
        });
      }
      break;
    }
    case 'dropship-reveal-5': {
      const held: CardInstance[] = [];
      for (let i = 0; i < 5; i++) {
        if (!ensureDeck(state, player)) break;
        const c = player.deck.pop();
        if (c) held.push(c);
      }
      state.canUndo = false;
      const troopers = held.filter((c) => has(getCardDef(c.defId), 'Trooper'));
      addLog(state, seat, 'play', `${name} reveals ${held.map((c) => getCardDef(c.defId).name).join(', ') || 'nothing'}.`);
      queuePick(state, seat, {
        kind: 'dropship',
        title: name,
        reason: troopers.length > 0 ? 'Add a revealed Trooper to your hand. The rest go back on top in the order revealed.' : 'No Trooper revealed. The cards go back on top in the order revealed.',
        options: troopers.length > 0 ? troopers.map((c) => cardOption(c)) : [choiceOption('ok', 'OK')],
        shownDefIds: held.map((c) => c.defId),
        held,
      });
      break;
    }
    case 'other-trooper-repair-2':
      repairBase(state, seat, 2, name);
      break;
    case 'jedi-or-trooper-deal-2':
      dealDirectDamageToBase(state, seat, 2, name, false);
      break;
    case 'neutral-deal-2':
      dealDirectDamageToBase(state, seat, 2, name, false);
      break;
    case 'cody-trooper-top': {
      const toHand = hasForce(state, seat);
      queuePick(state, seat, {
        kind: 'cody',
        title: name,
        reason: toHand ? 'The Force is with you: add a Trooper from your discard pile to your hand.' : 'Place a Trooper from your discard pile on top of your deck.',
        options: player.discard.filter((c) => has(getCardDef(c.defId), 'Trooper')).map((c) => cardOption(c)),
        min: 0,
        skipLabel: 'Cancel',
        sourceUid: card.uid,
        data: { toHand, refund: true },
      });
      break;
    }
    case 'padme-draw': {
      const n = player.activeBase?.defId === 'base-rep-naboo' ? 2 : 1;
      const d = drawCards(state, seat, n);
      addLog(state, seat, 'play', `${name}${n === 2 ? ' (Naboo)' : ''} → drew ${d} card${d === 1 ? '' : 's'}.`);
      break;
    }
    case 'trench-draw': {
      const n = state.turnPool.hadShipAtStart ? 2 : 1;
      const d = drawCards(state, seat, n);
      addLog(state, seat, 'play', `${name}${n === 2 ? ' (capital ship at turn start)' : ''} → drew ${d} card${d === 1 ? '' : 's'}.`);
      break;
    }
    case 'grogu-draw': {
      const n = player.inPlay.some((c) => c.defId === 'man-the-mandalorian') ? 2 : 1;
      const d = drawCards(state, seat, n);
      addLog(state, seat, 'play', `${name}${n === 2 ? ' (with The Mandalorian)' : ''} → drew ${d} card${d === 1 ? '' : 's'}.`);
      break;
    }
    case 'unit-to-deck-top':
      queuePick(state, seat, {
        kind: 'unit-top',
        title: name,
        reason: 'Place another unit you have in play on top of your deck.',
        options: player.inPlay.filter((c) => c.uid !== card.uid).map((c) => cardOption(c)),
        min: 0,
        skipLabel: 'Cancel',
        sourceUid: card.uid,
        data: { refund: true },
      });
      break;
    case 'exile-sep-row-draw-1':
      sepRowPick('draw', 'Exile a Separatist card from the galaxy row. If you do, draw 1 card.');
      break;
    case 'exile-sep-row-ship-dmg-3':
      sepRowPick('ship', 'Exile a Separatist card from the galaxy row. If you do, you may deal 3 damage to an enemy capital ship.');
      break;
    case 'exile-sep-row-force-2':
      sepRowPick('force', 'Exile a Separatist card from the galaxy row. If you do, gain 2 Force.');
      break;
    case 'exile-sep-row-repair-2':
      sepRowPick('repair', 'Exile a Separatist card from the galaxy row. If you do, repair 2 damage from your base.');
      break;
    case 'nute-row-replace':
      state.turnPool.nuteReplace = (state.turnPool.nuteReplace ?? 0) + 1;
      addLog(state, seat, 'play', `${name}: the next card to leave the galaxy row will be replaced from your exile pile.`);
      break;
    case 'stap-row-force-1':
      moveForce(state, seat, 1, name);
      break;
    case 'wat-tambor-neutral-swap':
      queuePick(state, seat, {
        kind: 'wat-neutral',
        title: name,
        reason: 'Discard 1 neutral card from the galaxy row.',
        options: rowCardsWhere(state, (d) => d.affiliation === 'neutral').map((c) => cardOption(c)),
        min: 0,
        skipLabel: 'Cancel',
        sourceUid: card.uid,
        data: { refund: true },
      });
      break;
    case 'next-droid-to-top':
      state.turnPool.nextDroidToTop = (state.turnPool.nextDroidToTop ?? 0) + 1;
      addLog(state, seat, 'play', `${name}: the next Droid you purchase this turn goes on top of your deck.`);
      break;
    case 'ship-next-buy-to-top':
      state.turnPool.nextBuyToTop = true;
      addLog(state, seat, 'play', `${name}: the next card you purchase this turn goes on top of your deck.`);
      break;
    case 'next-bh-trooper-to-hand':
      state.turnPool.nextBhTrooperToHand = (state.turnPool.nextBhTrooperToHand ?? 0) + 1;
      addLog(state, seat, 'play', `${name}: the next Bounty Hunter or Trooper you purchase this turn goes to your hand.`);
      break;
    case 'foundling-next-to-hand': {
      const removed = removeCardFromPlayZones(player, card.uid);
      if (removed) exileCard(state, seat, removed);
      state.turnPool.nextBhTrooperToHand = (state.turnPool.nextBhTrooperToHand ?? 0) + 1;
      addLog(state, seat, 'play', `${name} exiled: the next Bounty Hunter or Trooper you purchase this turn goes to your hand.`);
      break;
    }
    case 'ventress-clear-neutrals': {
      const neutrals = rowCardsWhere(state, (d) => d.affiliation === 'neutral' && isUnit(d));
      state.galaxyRow = state.galaxyRow.filter((c) => !neutrals.includes(c));
      state.galaxyDiscard.push(...neutrals);
      state.canUndo = false;
      addLog(state, seat, 'play', `${name} discards ${neutrals.length} neutral unit${neutrals.length === 1 ? '' : 's'} from the galaxy row.`);
      const enemy = enemyFaction(state, seat);
      const enemies = rowCardsWhere(state, (d) => d.affiliation === enemy && isUnit(d));
      if (hasForce(state, seat) && enemies.length > 0) {
        queuePick(state, seat, {
          kind: 'ventress-enemy',
          title: name,
          reason: 'The Force is with you: discard 1 enemy unit from the galaxy row.',
          options: enemies.map((c) => cardOption(c)),
          min: 0,
          skipLabel: 'Skip',
        });
      } else {
        replenishGalaxyRow(state);
      }
      break;
    }
    case 'dooku-exile-swap':
      queuePick(state, seat, {
        kind: 'dooku-row',
        title: name,
        reason: 'Choose a unit in the galaxy row to swap with a non-starter card from your exile pile.',
        options: rowCardsWhere(state, isUnit).map((c) => cardOption(c)),
        min: 0,
        skipLabel: 'Cancel',
        sourceUid: card.uid,
        data: { refund: true },
      });
      break;
    case 'protocol-droid-dig':
      protocolDroidDig(state, seat, card);
      break;
    case 'other-neutral-draw-1':
    case 'neutral-draw-1': {
      const d = drawCards(state, seat, 1);
      if (d > 0) addLog(state, seat, 'play', `${name} → drew 1 card!`);
      break;
    }
    case 'force-next-neutral-discount-2':
      state.turnPool.nextNeutralDiscount = (state.turnPool.nextNeutralDiscount ?? 0) + 2;
      addLog(state, seat, 'play', `${name}: the next neutral card you purchase costs 2 less.`);
      break;
    case 'spend-2-atk-2':
      state.turnPool.resources -= 2;
      card.bonusAttack += 2;
      addLog(state, seat, 'play', `${name}: spent 2 Resources → +2 Attack.`);
      break;
    case 'exile-self-buy-discard-to-hand':
      card.abilityUsed = false;
      queuePrompt(state, {
        type: 'jawa-buy-discard',
        faction: seat,
        selfCardUidToExile: card.uid,
        toHand: true,
        sourceName: name,
      });
      break;
    case 'cad-bane-choose': {
      const hasCards = player.hand.length + player.discard.length > 0;
      queuePick(state, seat, {
        kind: 'cad-bane',
        title: name,
        reason: 'Choose one.',
        options: [
          choiceOption('destroy', 'Destroy an enemy capital ship', opp.capitalShips.length > 0 ? undefined : 'No enemy capital ship'),
          choiceOption('exile', 'Exile 1 card from hand or discard', hasCards ? undefined : 'No cards to exile'),
        ],
        min: 0,
        skipLabel: 'Cancel',
        sourceUid: card.uid,
        data: { refund: true },
      });
      break;
    }
    case 'firespray-recover-neutral':
      queuePick(state, seat, {
        kind: 'firespray',
        title: name,
        reason: 'Add a neutral unit from your discard pile to your hand. A Bounty Hunter gains 2 Attack against galaxy-row targets this turn.',
        options: player.discard
          .filter((c) => {
            const d = getCardDef(c.defId);
            return d.affiliation === 'neutral' && isUnit(d);
          })
          .map((c) => cardOption(c)),
        min: 0,
        skipLabel: 'Cancel',
        sourceUid: card.uid,
        data: { refund: true },
      });
      break;
    case 'consular-swap-top':
      queuePick(state, seat, {
        kind: 'consular',
        title: name,
        reason: 'Choose a card in your hand to swap with the top card of your deck.',
        options: player.hand.map((c) => cardOption(c)),
        min: 0,
        skipLabel: 'Cancel',
        sourceUid: card.uid,
        data: { refund: true },
      });
      break;
    case 'buy-droid-from-exile':
      queuePick(state, seat, {
        kind: 'droid-exile-buy',
        title: name,
        reason: 'Purchase a Droid from your exile pile as if it were in the galaxy row.',
        options: getExilePile(state, seat)
          .filter((c) => {
            const d = getCardDef(c.defId);
            return has(d, 'Droid') && canSeatBuyAffiliation(state, seat, d.affiliation);
          })
          .map((c) => {
            const cost = getEffectivePurchaseCost(state, c.defId);
            return {
              ...cardOption(c, cost > state.turnPool.resources ? `Costs ${cost}` : undefined),
              label: `${getCardDef(c.defId).name} (${cost} Res)`,
            };
          }),
        min: 0,
        skipLabel: 'Cancel',
        sourceUid: card.uid,
        data: { refund: true },
      });
      break;
    case 'paz-spend-atk': {
      const res = state.turnPool.resources;
      queuePick(state, seat, {
        kind: 'paz',
        title: name,
        reason: 'Spend up to 3 Resources. Paz Vizsla gains 1 Attack for each.',
        options: [1, 2, 3].map((n) => choiceOption(String(n), `Spend ${n} → +${n} Atk`, n > res ? `Only ${res} Res` : undefined)),
        min: 0,
        skipLabel: 'Cancel',
        sourceUid: card.uid,
        data: { refund: true },
      });
      break;
    }
    case 'langskib-choose':
      queuePick(state, seat, {
        kind: 'langskib',
        title: name,
        reason: 'Choose one.',
        options: [
          choiceOption('neutral', 'Move the Force to neutral', forceIsNeutral(state) ? 'Already neutral' : undefined),
          choiceOption('res', 'Gain 3 Resources'),
        ],
        min: 0,
        skipLabel: 'Cancel',
        sourceUid: card.uid,
        data: { refund: true },
      });
      break;
    case 'hunter-neutralize-atk': {
      const moved = moveForceTowardNeutral(state, seat, 3, name);
      card.bonusAttack += moved;
      addLog(state, seat, 'play', `${name} gains +${moved} Attack.`);
      break;
    }
    case 'axe-woves-neutralize': {
      const removed = removeCardFromPlayZones(player, card.uid);
      if (removed) {
        resetCardInstance(removed);
        state.galaxyDeck.push(removed);
        state.canUndo = false;
      }
      moveForceTowardNeutral(state, seat, 3, name);
      addLog(state, seat, 'play', `${name} goes on top of the galaxy deck.`);
      break;
    }
    case 'armorer-repair':
      repairBase(state, seat, forceIsNeutral(state) ? 5 : 3, name);
      break;
    case 'neutral-destroy-ship':
      queuePrompt(state, {
        type: 'destroy-capital-ship',
        faction: seat,
        sourceName: name,
        allowOppShips: true,
        allowEnemyGalaxyShips: false,
        allowAnyGalaxyShips: false,
        sourceCardUid: card.uid,
      });
      card.abilityUsed = false;
      break;
    case 'bo-katan-recover':
      queuePick(state, seat, {
        kind: 'to-hand',
        title: name,
        reason: 'Add a Mandalorian card from your discard pile to your hand.',
        options: player.discard.filter((c) => getCardDef(c.defId).affiliation === 'mandalorian').map((c) => cardOption(c)),
        min: 0,
        skipLabel: 'Cancel',
        sourceUid: card.uid,
        data: { source: name, from: 'discard', refund: true },
      });
      break;
    default:
      card.abilityUsed = false;
      return false;
  }
  return true;
}

/**
 * Protocol Droid: exile it, discard galaxy cards until one of your faction appears,
 * then swap that card with a neutral unit in the galaxy row.
 */
function protocolDroidDig(state: StarWarsDeckState, seat: Faction, card: CardInstance): void {
  const player = getPlayer(state, seat);
  const removed = removeCardFromPlayZones(player, card.uid);
  if (removed) exileCard(state, seat, removed);
  const own = seatFaction(state, seat);
  state.canUndo = false;
  const discarded: string[] = [];
  let found: CardInstance | null = null;
  // The galaxy deck is not reshuffled during this search: it stops when the deck runs out.
  while (state.galaxyDeck.length > 0) {
    const c = state.galaxyDeck.pop()!;
    state.galaxyDiscard.push(c);
    discarded.push(getCardDef(c.defId).name);
    if (getCardDef(c.defId).affiliation === own) {
      found = c;
      break;
    }
  }
  addLog(state, seat, 'play', `Protocol Droid discards ${discarded.length} galaxy card${discarded.length === 1 ? '' : 's'}${found ? ` and finds ${getCardDef(found.defId).name}` : ''}.`);
  if (!found) return;
  const neutrals = rowCardsWhere(state, (d) => d.affiliation === 'neutral' && isUnit(d));
  if (neutrals.length === 0) {
    addLog(state, seat, 'play', 'Protocol Droid: no neutral unit in the galaxy row to swap.');
    return;
  }
  queuePick(state, seat, {
    kind: 'protocol-swap',
    title: 'Protocol Droid',
    reason: `Swap ${getCardDef(found.defId).name} (now in the galaxy discard pile) with a neutral unit in the galaxy row.`,
    options: neutrals.map((c) => cardOption(c)),
    shownDefIds: [found.defId],
    data: { foundUid: found.uid },
  });
}

// =========================================================================
// Special attacks: Trask and Mandalorian Hijacker on galaxy-row capital ships
// =========================================================================

export interface RowShipAttack {
  mode: 'trask' | 'hijacker';
  attackerUids: string[];
  attack: number;
  hp: number;
  canAttack: boolean;
  reason?: string;
}

/** How (and whether) the active player can attack a capital ship in the galaxy row. */
export function getRowShipAttack(state: StarWarsDeckState, shipUid: string): RowShipAttack | null {
  if (state.winner) return null;
  const ship = state.galaxyRow.find((c) => c.uid === shipUid);
  if (!ship || getCardDef(ship.defId).type !== 'capital-ship') return null;
  const hp = getShipHp(state, null, ship);
  const player = getPlayer(state, state.activeFaction);
  const blocked = state.prompt ? 'Finish the open choice first' : undefined;

  if (state.turnPool.traskTargetUid === shipUid) {
    const units = player.inPlay.filter((c) => !c.attacked && getEffectiveCardAttack(state, c, false) > 0);
    const attack = units.reduce((s, c) => s + getEffectiveCardAttack(state, c, false), 0) + state.turnPool.bonusAttack;
    return {
      mode: 'trask',
      attackerUids: units.map((c) => c.uid),
      attack,
      hp,
      canAttack: !blocked && attack >= hp,
      reason: blocked ?? (attack < hp ? `Needs ${hp} Attack from your units (${attack})` : undefined),
    };
  }
  const hijackers = player.inPlay.filter((c) => !c.attacked && getCardDef(c.defId).effect === 'hijacker-ship-attack');
  if (hijackers.length === 0) return null;
  const best = [...hijackers].sort((a, b) => getEffectiveCardAttack(state, b, false) - getEffectiveCardAttack(state, a, false))[0];
  const attack = getEffectiveCardAttack(state, best, false);
  return {
    mode: 'hijacker',
    attackerUids: [best.uid],
    attack,
    hp,
    canAttack: !blocked && attack >= hp,
    reason: blocked ?? (attack < hp ? `Hijacker has ${attack} Attack; ship has ${hp} HP` : undefined),
  };
}

/** Attack a galaxy-row capital ship (Trask target, or a Mandalorian Hijacker attacking alone). */
export function attackGalaxyShip(state: StarWarsDeckState, shipUid: string): StarWarsDeckState {
  const info = getRowShipAttack(state, shipUid);
  if (!info || !info.canAttack) return state;
  const next = cloneState(state);
  const seat = next.activeFaction;
  const player = getPlayer(next, seat);
  const idx = next.galaxyRow.findIndex((c) => c.uid === shipUid);
  const [ship] = next.galaxyRow.splice(idx, 1);
  const shipDef = getCardDef(ship.defId);
  const attackerDefIds: string[] = [];
  for (const uid of info.attackerUids) {
    const u = player.inPlay.find((c) => c.uid === uid);
    if (u) {
      u.attacked = true;
      attackerDefIds.push(u.defId);
    }
  }
  if (info.mode === 'trask') next.turnPool.bonusAttack = 0;
  next.canUndo = false;
  addLog(next, seat, 'combat', `💥 ${player.name} destroys ${shipDef.name} in the galaxy row (${info.attack} Attack).`);
  pushActionEvent(next, {
    faction: seat,
    kind: 'attack',
    title: `${shipDef.name} Destroyed!`,
    detail: info.mode === 'trask' ? 'Trask: the ship is yours for free' : 'Mandalorian Hijacker strikes',
    cardDefId: shipDef.id,
    attackerCardDefIds: attackerDefIds,
    targetCardDefId: shipDef.id,
    damageDealt: info.attack,
    targetHpBefore: info.hp,
    targetHpAfter: 0,
    targetMaxHp: info.hp,
    targetDestroyed: true,
  });
  onCapitalShipDestroyed(next, ship);

  if (info.mode === 'trask') {
    next.turnPool.traskTargetUid = null;
    const dest = finishCardAcquisition(next, seat, ship, 'hand', false, true);
    addLog(next, seat, 'buy', `Trask: ${player.name} takes ${shipDef.name} for free (→ ${dest}).`);
    replenishGalaxyRow(next);
  } else {
    queuePick(next, seat, {
      kind: 'hijack-buy',
      title: 'Mandalorian Hijacker',
      reason: `You destroyed ${shipDef.name}. Exile the Hijacker to purchase the ship for free and add it to your hand?`,
      options: [choiceOption('take', 'Exile Hijacker, take the ship'), choiceOption('decline', 'Discard the ship')],
      shownDefIds: [shipDef.id],
      held: [ship],
      data: { hijackerUid: info.attackerUids[0] },
    });
  }
  afterAttackExpansion(next, seat, info.attackerUids);
  flushPendingPrompts(next);
  next.version++;
  return next;
}

// =========================================================================
// Clone Wars optional rule: paying off neutral cards
// =========================================================================

export function canPayOffNeutral(state: StarWarsDeckState, uid: string): boolean {
  if (!state.settings.payOffNeutral || state.winner || state.prompt) return false;
  const c = state.galaxyRow.find((x) => x.uid === uid);
  if (!c) return false;
  const def = getCardDef(c.defId);
  return def.affiliation === 'neutral' && state.turnPool.resources >= def.cost;
}

export function payOffNeutral(state: StarWarsDeckState, uid: string): StarWarsDeckState {
  if (!canPayOffNeutral(state, uid)) return state;
  const next = cloneState(state);
  const seat = next.activeFaction;
  const idx = next.galaxyRow.findIndex((c) => c.uid === uid);
  const [card] = next.galaxyRow.splice(idx, 1);
  const def = getCardDef(card.defId);
  next.turnPool.resources -= def.cost;
  next.galaxyDiscard.push(card);
  next.canUndo = false;
  addLog(next, seat, 'buy', `${getPlayer(next, seat).name} pays off ${def.name} (${def.cost} Res) → galaxy discard.`);
  replenishGalaxyRow(next);
  flushPendingPrompts(next);
  next.version++;
  return next;
}

// =========================================================================
// Resolving the generic choice
// =========================================================================

export function isPickOptionLegal(prompt: PickPrompt, ids: string[]): boolean {
  const unique = Array.from(new Set(ids));
  if (unique.length !== ids.length) return false;
  // A required choice with nothing choosable resolves as "nothing" so the game never stalls.
  const enabled = prompt.options.filter((o) => !o.disabled).length;
  const min = Math.min(prompt.min, enabled);
  if (unique.length < min || unique.length > prompt.max) return false;
  return unique.every((id) => prompt.options.some((o) => o.id === id && !o.disabled));
}

function findCardAnywhere(player: PlayerState, uid: string): { list: CardInstance[]; idx: number } | null {
  for (const list of [player.hand, player.discard, player.deck, player.inPlay, player.capitalShips]) {
    const idx = list.findIndex((c) => c.uid === uid);
    if (idx !== -1) return { list, idx };
  }
  return null;
}

function takeFromRow(state: StarWarsDeckState, uid: string): { card: CardInstance; idx: number } | null {
  const idx = state.galaxyRow.findIndex((c) => c.uid === uid);
  if (idx === -1) return null;
  return { card: state.galaxyRow.splice(idx, 1)[0], idx };
}

function damageEnemyShip(state: StarWarsDeckState, seat: Faction, uid: string, amount: number, source: string): void {
  const opp = getOpponent(state, seat);
  const idx = opp.capitalShips.findIndex((s) => s.uid === uid);
  if (idx === -1) return;
  const ship = opp.capitalShips[idx];
  const hp = getShipHp(state, opp.faction, ship);
  const def = getCardDef(ship.defId);
  ship.damage += amount;
  if (ship.damage >= hp) {
    opp.capitalShips.splice(idx, 1);
    resetCardInstance(ship);
    opp.discard.push(ship);
    addLog(state, seat, 'combat', `💥 ${source} deals ${amount} damage and destroys ${def.name}!`);
    onCapitalShipDestroyed(state, ship);
  } else {
    addLog(state, seat, 'combat', `⚔️ ${source} deals ${amount} damage to ${def.name} (${ship.damage}/${hp}).`);
  }
  pushActionEvent(state, {
    faction: seat,
    kind: 'attack',
    title: `${source} Hits ${def.name}`,
    detail: `Dealt ${amount} damage`,
    cardDefId: def.id,
  });
}

export function resolvePick(state: StarWarsDeckState, optionIds: string[]): StarWarsDeckState {
  if (state.winner || state.prompt?.type !== 'pick') return state;
  const prompt = state.prompt;
  if (!isPickOptionLegal(prompt, optionIds)) return state;
  const next = cloneState(state);
  next.prompt = null;
  const seat = prompt.faction;
  const player = getPlayer(next, seat);
  const opp = getOpponent(next, seat);
  const data = prompt.data ?? {};
  const choice = optionIds[0] ?? null;
  const source = findInPlay(player, prompt.sourceUid);

  // Skipping a choice that was the whole ability gives the ability back.
  if (!choice && data.refund && source) source.abilityUsed = false;
  if (!choice && data.refundBase && player.activeBase) player.activeBase.abilityUsed = false;

  switch (prompt.kind) {
    case 'reveal-discard':
      if (choice === 'discard') {
        const top = player.deck[player.deck.length - 1];
        if (top && top.uid === data.uid) {
          player.deck.pop();
          player.discard.push(top);
          addLog(next, seat, 'play', `${String(data.source)}: discarded ${getCardDef(top.defId).name}.`);
        }
      }
      break;
    case 'reveal-draw':
      if (choice === 'draw') {
        const top = player.deck[player.deck.length - 1];
        if (top && top.uid === data.uid) {
          player.deck.pop();
          player.hand.push(top);
          addLog(next, seat, 'play', `${String(data.source)}: drew ${getCardDef(top.defId).name}.`);
        }
      }
      break;
    case 'reveal-info':
      break;
    case 'ahsoka-swap':
      if (choice) {
        const top = player.deck[player.deck.length - 1];
        const dIdx = player.discard.findIndex((c) => c.uid === choice);
        if (top && top.uid === data.uid && dIdx !== -1) {
          const [fromDiscard] = player.discard.splice(dIdx, 1);
          player.deck[player.deck.length - 1] = fromDiscard;
          player.discard.push(top);
          addLog(next, seat, 'play', `Ahsoka Tano swaps ${getCardDef(top.defId).name} with ${getCardDef(fromDiscard.defId).name} from the discard pile.`);
        }
      }
      break;
    case 'dropship': {
      const held = prompt.held ?? [];
      const keep = choice ? held.find((c) => c.uid === choice) : undefined;
      if (keep) {
        player.hand.push(keep);
        addLog(next, seat, 'play', `Gauntlet Dropship: ${getCardDef(keep.defId).name} added to hand.`);
      }
      const rest = held.filter((c) => c !== keep);
      for (let i = rest.length - 1; i >= 0; i--) player.deck.push(rest[i]);
      break;
    }
    case 'cody':
      if (choice) {
        const idx = player.discard.findIndex((c) => c.uid === choice);
        if (idx !== -1) {
          const [c] = player.discard.splice(idx, 1);
          if (data.toHand) player.hand.push(c);
          else player.deck.push(c);
          next.canUndo = false;
          addLog(next, seat, 'play', `Clone Commander Cody: ${getCardDef(c.defId).name} → ${data.toHand ? 'hand' : 'top of deck'}.`);
        }
      }
      break;
    case 'unit-top':
      if (choice) {
        const removed = removeCardFromPlayZones(player, choice);
        if (removed) {
          resetCardInstance(removed);
          player.deck.push(removed);
          addLog(next, seat, 'play', `AT-TE places ${getCardDef(removed.defId).name} on top of the deck.`);
        }
      }
      break;
    case 'to-hand':
      if (choice) {
        const idx = player.discard.findIndex((c) => c.uid === choice);
        if (idx !== -1) {
          const [c] = player.discard.splice(idx, 1);
          resetCardInstance(c);
          player.hand.push(c);
          addLog(next, seat, 'play', `${String(data.source)}: ${getCardDef(c.defId).name} returns to hand.`);
        }
      }
      break;
    case 'sep-row-exile':
      if (choice) {
        const taken = takeFromRow(next, choice);
        if (taken) {
          exileCard(next, seat, taken.card);
          next.canUndo = false;
          addLog(next, seat, 'play', `${source ? getCardDef(source.defId).name : 'Card'} exiles ${getCardDef(taken.card.defId).name} from the galaxy row.`);
          replenishGalaxyRow(next);
          const nxt = data.next;
          if (nxt === 'draw') drawCards(next, seat, 1);
          if (nxt === 'force') moveForce(next, seat, 2, 'AAT');
          if (nxt === 'repair') repairBase(next, seat, 2, 'Munificent-class Frigate');
          if (nxt === 'ship' && opp.capitalShips.length > 0) {
            queuePick(next, seat, {
              kind: 'tri-ship',
              title: 'Tri-Fighter',
              reason: 'You may deal 3 damage to a capital ship your opponent has in play.',
              options: opp.capitalShips.map((c) => cardOption(c)),
              min: 0,
              skipLabel: 'Skip',
            });
          }
        }
      }
      break;
    case 'tri-ship':
      if (choice) damageEnemyShip(next, seat, choice, 3, 'Tri-Fighter');
      break;
    case 'wat-neutral':
      if (choice) {
        const taken = takeFromRow(next, choice);
        if (taken) {
          next.galaxyDiscard.push(taken.card);
          next.canUndo = false;
          addLog(next, seat, 'play', `Wat Tambor discards ${getCardDef(taken.card.defId).name} from the galaxy row.`);
          const seps = next.galaxyDiscard.filter((c) => getCardDef(c.defId).affiliation === 'separatist');
          if (hasForce(next, seat) && seps.length > 0) {
            queuePick(next, seat, {
              kind: 'wat-replace',
              title: 'Wat Tambor',
              reason: 'The Force is with you: you may replace it with a Separatist card from the galaxy discard pile.',
              options: seps.map((c) => cardOption(c)),
              min: 0,
              skipLabel: 'Refill from the deck',
              data: { slot: taken.idx },
            });
          } else {
            replenishGalaxyRow(next);
          }
        }
      }
      break;
    case 'wat-replace': {
      if (choice) {
        const dIdx = next.galaxyDiscard.findIndex((c) => c.uid === choice);
        if (dIdx !== -1) {
          const [c] = next.galaxyDiscard.splice(dIdx, 1);
          const slot = Math.min(Number(data.slot ?? next.galaxyRow.length), next.galaxyRow.length);
          next.galaxyRow.splice(slot, 0, c);
          addLog(next, seat, 'play', `Wat Tambor puts ${getCardDef(c.defId).name} into the galaxy row.`);
        }
      }
      replenishGalaxyRow(next);
      break;
    }
    case 'ventress-enemy':
      if (choice) {
        const taken = takeFromRow(next, choice);
        if (taken) {
          next.galaxyDiscard.push(taken.card);
          addLog(next, seat, 'play', `Asajj Ventress discards ${getCardDef(taken.card.defId).name} from the galaxy row.`);
        }
      }
      replenishGalaxyRow(next);
      break;
    case 'dooku-row':
      if (choice) {
        queuePick(next, seat, {
          kind: 'dooku-exile',
          title: 'Count Dooku',
          reason: `Choose the non-starter card from your exile pile that takes ${getCardDef(next.galaxyRow.find((c) => c.uid === choice)!.defId).name}'s place.`,
          options: getExilePile(next, seat).filter((c) => !isStarterCard(c.defId)).map((c) => cardOption(c)),
          data: { rowUid: choice },
        });
      }
      break;
    case 'dooku-exile': {
      const pile = getExilePile(next, seat);
      const eIdx = pile.findIndex((c) => c.uid === choice);
      const rIdx = next.galaxyRow.findIndex((c) => c.uid === data.rowUid);
      if (eIdx !== -1 && rIdx !== -1) {
        const [fromExile] = pile.splice(eIdx, 1);
        const rowCard = next.galaxyRow[rIdx];
        next.galaxyRow[rIdx] = fromExile;
        pile.push(rowCard);
        next.canUndo = false;
        addLog(next, seat, 'play', `Count Dooku swaps ${getCardDef(rowCard.defId).name} (to exile) with ${getCardDef(fromExile.defId).name} (to the galaxy row).`);
      }
      break;
    }
    case 'nute-replace': {
      const pile = getExilePile(next, seat);
      const eIdx = pile.findIndex((c) => c.uid === choice);
      const rIdx = next.galaxyRow.findIndex((c) => c.uid === data.newUid);
      if (eIdx !== -1 && rIdx !== -1) {
        const [fromExile] = pile.splice(eIdx, 1);
        const drawn = next.galaxyRow[rIdx];
        next.galaxyRow[rIdx] = fromExile;
        next.galaxyDeck.push(drawn);
        addLog(next, seat, 'play', `Nute Gunray puts ${getCardDef(fromExile.defId).name} from exile into the galaxy row.`);
      }
      break;
    }
    case 'jar-jar':
      if (choice === 'give' && next.turnPool.resources >= 2) {
        const found = findCardAnywhere(player, String(data.uid));
        if (found) {
          const [jj] = found.list.splice(found.idx, 1);
          resetCardInstance(jj);
          next.turnPool.resources -= 2;
          opp.discard.push(jj);
          moveForce(next, seat, 1, 'Jar Jar Binks');
          next.canUndo = false;
          addLog(next, seat, 'play', `Jar Jar Binks goes to ${opp.name}'s discard pile.`);
        }
      }
      break;
    case 'protocol-swap': {
      const dIdx = next.galaxyDiscard.findIndex((c) => c.uid === data.foundUid);
      const rIdx = next.galaxyRow.findIndex((c) => c.uid === choice);
      if (dIdx !== -1 && rIdx !== -1) {
        const [found] = next.galaxyDiscard.splice(dIdx, 1);
        const neutral = next.galaxyRow[rIdx];
        next.galaxyRow[rIdx] = found;
        next.galaxyDiscard.push(neutral);
        addLog(next, seat, 'play', `Protocol Droid swaps ${getCardDef(neutral.defId).name} out for ${getCardDef(found.defId).name}.`);
      }
      break;
    }
    case 'cad-bane':
      if (choice === 'destroy') {
        queuePrompt(next, {
          type: 'destroy-capital-ship',
          faction: seat,
          sourceName: 'Cad Bane',
          allowOppShips: true,
          allowEnemyGalaxyShips: false,
          allowAnyGalaxyShips: false,
        });
      } else if (choice === 'exile') {
        queuePrompt(next, {
          type: 'exile-cards',
          faction: seat,
          maxCount: 1,
          fromHand: true,
          fromDiscard: true,
          reason: 'Cad Bane: exile 1 card from your hand or discard pile.',
        });
      }
      break;
    case 'firespray':
      if (choice) {
        const idx = player.discard.findIndex((c) => c.uid === choice);
        if (idx !== -1) {
          const [c] = player.discard.splice(idx, 1);
          resetCardInstance(c);
          if (has(getCardDef(c.defId), 'Bounty Hunter')) c.rowBonusAttack = 2;
          player.hand.push(c);
          addLog(next, seat, 'play', `Fett's Firespray returns ${getCardDef(c.defId).name} to hand.`);
        }
      }
      break;
    case 'consular':
      if (choice) {
        const hIdx = player.hand.findIndex((c) => c.uid === choice);
        if (hIdx !== -1 && ensureDeck(next, player)) {
          const [fromHand] = player.hand.splice(hIdx, 1);
          const top = player.deck.pop()!;
          player.deck.push(fromHand);
          player.hand.push(top);
          next.canUndo = false;
          addLog(next, seat, 'play', 'Consular-class Cruiser swaps a card in hand with the top card of the deck.');
        }
      }
      break;
    case 'droid-exile-buy':
      if (choice) {
        const pile = getExilePile(next, seat);
        const eIdx = pile.findIndex((c) => c.uid === choice);
        if (eIdx !== -1) {
          const def = getCardDef(pile[eIdx].defId);
          const cost = getEffectivePurchaseCost(next, def.id);
          if (cost <= next.turnPool.resources) {
            const [c] = pile.splice(eIdx, 1);
            next.turnPool.resources -= cost;
            const dest = finishCardAcquisition(next, seat, c, undefined, false, true);
            addLog(next, seat, 'buy', `Droid Control Ship: purchases ${def.name} from exile (${cost} Res → ${dest}).`);
          }
        }
      }
      break;
    case 'geonosis':
      if (choice) {
        const idx = player.discard.findIndex((c) => c.uid === choice);
        if (idx !== -1) {
          const def = getCardDef(player.discard[idx].defId);
          if (def.cost <= next.turnPool.resources) {
            const [c] = player.discard.splice(idx, 1);
            next.turnPool.resources -= def.cost;
            player.hand.push(c);
            addLog(next, seat, 'base', `Geonosis: ${def.name} back to hand (${def.cost} Res).`);
          }
        }
      }
      break;
    case 'paz':
      if (choice) {
        const n = Number(choice);
        if (source && n <= next.turnPool.resources) {
          next.turnPool.resources -= n;
          source.bonusAttack += n;
          addLog(next, seat, 'play', `Paz Vizsla spends ${n} Resources → +${n} Attack.`);
        }
      }
      break;
    case 'langskib':
      if (choice === 'neutral') moveForceTowardNeutral(next, seat, 3, 'Survivor Langskib');
      if (choice === 'res') {
        next.turnPool.resources += 3;
        addLog(next, seat, 'play', 'Survivor Langskib → +3 Resources.');
      }
      break;
    case 'ryloth-exile':
      if (choice) {
        const taken = takeFromRow(next, choice);
        if (taken) {
          exileCard(next, seat, taken.card);
          addLog(next, seat, 'base', `Ryloth exiles ${getCardDef(taken.card.defId).name} from the galaxy row.`);
          replenishGalaxyRow(next);
        }
      }
      queueRylothTop(next, seat, false);
      break;
    case 'ryloth-top':
      if (choice) {
        const idx = player.discard.findIndex((c) => c.uid === choice);
        if (idx !== -1) {
          const [c] = player.discard.splice(idx, 1);
          player.deck.push(c);
          addLog(next, seat, 'base', `Ryloth places ${getCardDef(c.defId).name} on top of the deck.`);
        }
      }
      break;
    case 'cato-discard':
      if (choice) {
        const taken = takeFromRow(next, choice);
        if (taken) {
          next.galaxyDiscard.push(taken.card);
          next.canUndo = false;
          addLog(next, seat, 'base', `Cato Neimoidia discards ${getCardDef(taken.card.defId).name} from the galaxy row.`);
          const enemy = enemyFaction(next, seat);
          const others = next.galaxyDiscard.filter(
            (c) => c.uid !== taken.card.uid && getCardDef(c.defId).affiliation === enemy && c.defId !== taken.card.defId
          );
          if (others.length > 0) {
            queuePick(next, seat, {
              kind: 'cato-replace',
              title: 'Cato Neimoidia',
              reason: 'Replace it with a different enemy card from the galaxy discard pile and gain Resources equal to its cost.',
              options: others.map((c) => cardOption(c)),
              data: { slot: taken.idx },
            });
          } else {
            replenishGalaxyRow(next);
          }
        }
      }
      break;
    case 'cato-replace': {
      const dIdx = next.galaxyDiscard.findIndex((c) => c.uid === choice);
      if (dIdx !== -1) {
        const [c] = next.galaxyDiscard.splice(dIdx, 1);
        const slot = Math.min(Number(data.slot ?? next.galaxyRow.length), next.galaxyRow.length);
        next.galaxyRow.splice(slot, 0, c);
        const cost = getCardDef(c.defId).cost;
        next.turnPool.resources += cost;
        addLog(next, seat, 'base', `Cato Neimoidia puts ${getCardDef(c.defId).name} into the galaxy row → +${cost} Resources.`);
      }
      replenishGalaxyRow(next);
      break;
    }
    case 'lola-sayu': {
      const idx = opp.discard.findIndex((c) => c.uid === choice);
      if (idx !== -1 && player.activeBase) {
        const [c] = opp.discard.splice(idx, 1);
        player.activeBase.underCards = [...(player.activeBase.underCards ?? []), c];
        addLog(next, seat, 'base', `Lola Sayu holds ${getCardDef(c.defId).name} from ${opp.name}'s discard pile.`);
      }
      break;
    }
    case 'trask':
      if (choice) {
        next.turnPool.traskTargetUid = choice;
        const c = next.galaxyRow.find((x) => x.uid === choice);
        if (c) addLog(next, seat, 'base', `Trask: your units can attack ${getCardDef(c.defId).name} in the galaxy row this turn.`);
      }
      break;
    case 'grievous':
      if (choice) {
        const idx = player.hand.findIndex((c) => c.uid === choice);
        if (idx !== -1) {
          const [c] = player.hand.splice(idx, 1);
          exileCard(next, seat, c);
          grantRewardAgain(next, seat, getCardDef(String(data.targetDefId)));
        }
      }
      break;
    case 'mando-card':
      if (choice) {
        const c = player.discard.find((x) => x.uid === choice);
        if (c) {
          queuePick(next, seat, {
            kind: 'mando-where',
            title: 'The Mandalorian',
            reason: `Place ${getCardDef(c.defId).name} on top of your deck, or exile it.`,
            options: [choiceOption('top', 'Top of deck'), choiceOption('exile', 'Exile it')],
            shownDefIds: [c.defId],
            data: { uid: c.uid },
          });
        }
      }
      break;
    case 'mando-where': {
      const idx = player.discard.findIndex((c) => c.uid === data.uid);
      if (idx !== -1) {
        const [c] = player.discard.splice(idx, 1);
        if (choice === 'top') {
          player.deck.push(c);
          addLog(next, seat, 'play', `The Mandalorian places ${getCardDef(c.defId).name} on top of the deck.`);
        } else {
          exileCard(next, seat, c);
          addLog(next, seat, 'play', `The Mandalorian exiles ${getCardDef(c.defId).name}.`);
        }
      }
      break;
    }
    case 'hijack-buy': {
      const ship = (prompt.held ?? [])[0];
      if (!ship) break;
      if (choice === 'take') {
        const hijacker = removeCardFromPlayZones(player, String(data.hijackerUid));
        if (hijacker) exileCard(next, seat, hijacker);
        const dest = finishCardAcquisition(next, seat, ship, 'hand', false, true);
        addLog(next, seat, 'buy', `Mandalorian Hijacker exiled: ${player.name} takes ${getCardDef(ship.defId).name} for free (→ ${dest}).`);
      } else {
        next.galaxyDiscard.push(ship);
      }
      replenishGalaxyRow(next);
      break;
    }
    default:
      break;
  }

  flushPendingPrompts(next);
  next.version++;
  return next;
}

