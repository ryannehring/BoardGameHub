import { createSeededRng, generateCryptoSeed } from '../../hub/random';
import {
  getBaseDef,
  getBasePoolIds,
  getCardDef,
  getGalaxyDeckTemplateIds,
  getStarterDeckIds,
  otherFaction,
} from './data';
import type {
  CardAffiliation,
  CardDef,
  CardInstance,
  Faction,
  GameActionEvent,
  MatchSettings,
  PendingPrompt,
  PlayerState,
  RecoverFilter,
  StarWarsDeckState,
} from './types';
import {
  canSeatBuyAffiliation,
  enemyFaction,
  factionPlural,
  gameEdition,
  isEnemyAffiliation,
  seatFaction,
  seatFactionFromSettings,
} from './factions';
import { FACTION_STARTING_BASE } from './expansionData';
import {
  activateExpansionAbility,
  activateExpansionBaseAbility,
  afterAttackExpansion,
  expansionAttackBonus,
  expansionPurchaseDiscount,
  getExpansionAbility,
  getExpansionBaseAbility,
  onAcquireExpansion,
  onBaseDestroyedExpansion,
  onBaseRevealedExpansion,
  onBeginTurnExpansion,
  onCapitalShipDestroyed,
  onCardPlayedExpansion,
  onEndTurnExpansion,
  onRowCardAddedExpansion,
  onRowTargetDefeatedExpansion,
  purchaseDestinationExpansion,
  usedExpansionDiscounts,
} from './expansionEngine';

export const GALAXY_ROW_SIZE = 6;
export const HAND_SIZE = 5;
export const OUTER_RIM_PILOT_COUNT = 10;

export const DEFAULT_SETTINGS: MatchSettings = {
  basePool: 'full',
  basesToWin: 3,
  allowAttackNeutral: false,
};

export function nextStateRandom(state: StarWarsDeckState): number {
  let t = (state.rngState + 0x6d2b79f5) | 0;
  state.rngState = t;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function shuffle<T>(items: T[], rand: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function cloneState(state: StarWarsDeckState): StarWarsDeckState {
  return structuredClone(state);
}

export function getPlayer(state: StarWarsDeckState, faction: Faction): PlayerState {
  return faction === 'empire' ? state.players[0] : state.players[1];
}

export function getOpponent(state: StarWarsDeckState, faction: Faction): PlayerState {
  return faction === 'empire' ? state.players[1] : state.players[0];
}

export function hasForce(state: StarWarsDeckState, faction: Faction): boolean {
  return faction === 'empire' ? state.forceTrack < 0 : state.forceTrack > 0;
}

export function hasMaxForce(state: StarWarsDeckState, faction: Faction): boolean {
  return faction === 'empire' ? state.forceTrack === -3 : state.forceTrack === 3;
}

export function addLog(
  state: StarWarsDeckState,
  faction: Faction | 'system',
  category: StarWarsDeckState['log'][number]['category'],
  text: string
): void {
  state.log.unshift({
    id: state.nextLogId++,
    turn: state.turn,
    faction,
    category,
    text,
  });
  if (state.log.length > 140) {
    state.log.length = 140;
  }
}

export function pushActionEvent(
  state: StarWarsDeckState,
  event: Omit<GameActionEvent, 'id'>
): void {
  if (!state.recentEvents) state.recentEvents = [];
  const id = state.nextEventId ? state.nextEventId++ : (state.nextEventId = 2, 1);
  state.recentEvents.push({ id, ...event });
  if (state.recentEvents.length > 12) {
    state.recentEvents.splice(0, state.recentEvents.length - 12);
  }
}

export function resetCardInstance(card: CardInstance, preserveExileEot = false): void {
  card.damage = 0;
  card.attacked = false;
  card.abilityUsed = false;
  card.bonusAttack = 0;
  if (!preserveExileEot) {
    card.exileAtEndOfTurn = false;
    if (card.rowBonusAttack) delete card.rowBonusAttack;
  }
}

export function makeCardInstance(state: StarWarsDeckState, defId: string): CardInstance {
  return {
    uid: `c-${state.nextUid++}`,
    defId,
    damage: 0,
    attacked: false,
    abilityUsed: false,
    bonusAttack: 0,
  };
}

export function queuePrompt(state: StarWarsDeckState, prompt: PendingPrompt): void {
  if (!state.prompt) {
    state.prompt = prompt;
  } else {
    state.pendingStartPrompts.push(prompt);
  }
}

export function flushPendingPrompts(state: StarWarsDeckState): void {
  if (state.prompt || state.winner) return;
  while (state.pendingStartPrompts.length > 0) {
    const nextPrompt = state.pendingStartPrompts.shift()!;
    state.prompt = nextPrompt;
    return;
  }
}

export function moveForce(
  state: StarWarsDeckState,
  faction: Faction,
  amount: number,
  sourceLabel?: string
): void {
  if (amount <= 0) return;
  const delta = faction === 'empire' ? -amount : amount;
  const before = state.forceTrack;
  const after = Math.max(-3, Math.min(3, before + delta));
  state.forceTrack = after;
  if (after !== before) {
    const side =
      after < 0
        ? `${factionPlural(seatFaction(state, 'empire'))} ${Math.abs(after)}`
        : after > 0
        ? `${factionPlural(seatFaction(state, 'rebel'))} ${after}`
        : 'Balanced (0)';
    addLog(
      state,
      faction,
      'force',
      `${sourceLabel ? `${sourceLabel}: ` : ''}Force shifts +${amount} toward ${factionPlural(
        seatFaction(state, faction)
      )} (${side}).`
    );
  }
}

export function drawCards(state: StarWarsDeckState, faction: Faction, count: number): number {
  const player = getPlayer(state, faction);
  let drawn = 0;
  for (let i = 0; i < count; i++) {
    if (player.deck.length === 0) {
      if (player.discard.length === 0) break;
      player.deck = shuffle(player.discard, () => nextStateRandom(state));
      player.discard = [];
    }
    const top = player.deck.pop();
    if (!top) break;
    player.hand.push(top);
    drawn++;
  }
  if (drawn > 0) {
    state.canUndo = false;
  }
  return drawn;
}

/**
 * Exile a card for a seat: into that player's own exile pile (Clone Wars rules) when they have one,
 * otherwise into the shared exile pile (original rules).
 */
export function exileCard(state: StarWarsDeckState, seat: Faction, card: CardInstance): void {
  resetCardInstance(card);
  const player = getPlayer(state, seat);
  if (player.exile) {
    player.exile.push(card);
  } else {
    state.exiled.push(card);
  }
  if (seat === state.activeFaction) {
    state.turnPool.exiledThisTurn = (state.turnPool.exiledThisTurn ?? 0) + 1;
  }
}

/** Printed hit points plus Naboo's +2 while it is the owner's base. */
export function getShipHp(state: StarWarsDeckState, ownerSeat: Faction | null, card: CardInstance): number {
  const hp = getCardDef(card.defId).hp ?? 3;
  if (!ownerSeat) return hp;
  const owner = getPlayer(state, ownerSeat);
  if (owner.activeBase && getBaseDef(owner.activeBase.defId).abilityId === 'naboo-ship-hp-2') {
    return hp + 2;
  }
  return hp;
}

export function replenishGalaxyRow(state: StarWarsDeckState): void {
  while (state.galaxyRow.length < GALAXY_ROW_SIZE) {
    if (state.galaxyDeck.length === 0) {
      if (state.galaxyDiscard.length === 0) break;
      state.galaxyDeck = shuffle(state.galaxyDiscard, () => nextStateRandom(state));
      state.galaxyDiscard = [];
      addLog(state, 'system', 'system', 'Galaxy Discard reshuffled into a fresh Galaxy Deck.');
    }
    const nextCard = state.galaxyDeck.pop();
    if (!nextCard) break;
    state.galaxyRow.push(nextCard);
    onRowCardAddedExpansion(state, nextCard);
  }
}

export function repairBase(
  state: StarWarsDeckState,
  faction: Faction,
  amount: number,
  sourceLabel: string
): number {
  const player = getPlayer(state, faction);
  if (!player.activeBase || amount <= 0) return 0;
  const healed = Math.min(player.activeBase.damage, amount);
  player.activeBase.damage -= healed;
  if (healed > 0) {
    const baseDef = getBaseDef(player.activeBase.defId);
    addLog(
      state,
      faction,
      'base',
      `${sourceLabel} repairs ${healed} damage on ${baseDef.name} (${baseDef.hp - player.activeBase.damage}/${baseDef.hp} HP).`
    );
  }
  return healed;
}

export function dealDirectDamageToBase(
  state: StarWarsDeckState,
  attackerFaction: Faction,
  rawDamage: number,
  sourceLabel: string,
  isCombatAttack: boolean
): void {
  if (rawDamage <= 0 || state.winner) return;
  const opp = getOpponent(state, attackerFaction);
  if (!opp.activeBase) return;
  const baseDef = getBaseDef(opp.activeBase.defId);

  let finalDamage = rawDamage;
  // Hoth Planetary Shield: prevent the first 2 damage dealt to Hoth each turn (any source!)
  if (baseDef.abilityId === 'hoth-shield') {
    const shieldUsed = state.turnPool.hothShieldUsedThisTurn ?? 0;
    const shieldRem = Math.max(0, 2 - shieldUsed);
    if (shieldRem > 0) {
      const blocked = Math.min(shieldRem, rawDamage);
      finalDamage = rawDamage - blocked;
      state.turnPool.hothShieldUsedThisTurn = shieldUsed + blocked;
      addLog(
        state,
        opp.faction,
        'base',
        `Hoth Planetary Shield prevents ${blocked} damage (${rawDamage} → ${finalDamage}).`
      );
      pushActionEvent(state, {
        faction: opp.faction,
        kind: 'base-trigger',
        title: 'Hoth Planetary Shield',
        detail: `Prevented ${blocked} damage (${rawDamage} → ${finalDamage})`,
        baseDefId: baseDef.id,
      });
    }
  }
  if (isCombatAttack) {
    state.turnPool.baseAttackedThisTurn = true;
  }

  opp.activeBase.damage += finalDamage;
  const remaining = Math.max(0, baseDef.hp - opp.activeBase.damage);
  const isPluralSource = sourceLabel.includes(' + ') || /\battackers$/.test(sourceLabel);
  addLog(
    state,
    attackerFaction,
    'combat',
    `${sourceLabel} ${isPluralSource ? 'deal' : 'deals'} ${finalDamage} damage to ${baseDef.name} (${remaining}/${baseDef.hp} HP).`
  );

  if (opp.activeBase.damage >= baseDef.hp) {
    opp.destroyedBaseIds.push(baseDef.id);
    onBaseDestroyedExpansion(state, opp.faction, opp.activeBase);
    opp.activeBase = null;
    addLog(
      state,
      attackerFaction,
      'base',
      `💥 ${baseDef.name} DESTROYED! (${opp.destroyedBaseIds.length}/${state.settings.basesToWin} bases destroyed)`
    );
    pushActionEvent(state, {
      faction: attackerFaction,
      kind: 'attack',
      title: `${baseDef.name} Destroyed!`,
      detail: `${sourceLabel} dealt ${finalDamage} damage (${opp.destroyedBaseIds.length}/${state.settings.basesToWin})`,
      baseDefId: baseDef.id,
    });
    if (opp.destroyedBaseIds.length >= state.settings.basesToWin) {
      state.winner = attackerFaction;
      state.winReason = `${getPlayer(state, attackerFaction).name} destroyed ${opp.destroyedBaseIds.length} enemy Bases!`;
      state.prompt = null;
      state.pendingStartPrompts = [];
      addLog(state, attackerFaction, 'system', `🏆 ${state.winReason}`);
    }
  }
}

function triggerYavin4IfActive(
  state: StarWarsDeckState,
  activeFaction: Faction,
  discardedCount: number
): void {
  if (discardedCount <= 0 || state.winner) return;
  const player = getPlayer(state, activeFaction);
  if (player.activeBase && getBaseDef(player.activeBase.defId).abilityId === 'yavin4-discard-dmg') {
    for (let i = 0; i < discardedCount; i++) {
      if (state.winner) break;
      pushActionEvent(state, {
        faction: activeFaction,
        kind: 'base-trigger',
        title: 'Yavin 4 Triggers!',
        detail: 'Opponent discarded → 2 direct damage to enemy Base',
        baseDefId: 'base-yavin4',
      });
      dealDirectDamageToBase(state, activeFaction, 2, 'Yavin 4', false);
    }
  }
}

function aiDiscardPriority(defId: string): number {
  const def = getCardDef(defId);
  if (def.cost === 0 && def.attack === 0 && def.resources === 1) return 100;
  if (def.cost === 0 && def.attack === 2) return 80;
  if (def.cost === 0) return 60;
  return Math.max(1, 40 - def.cost * 4 - (def.unique ? 10 : 0));
}

export function forceOpponentDiscard(
  state: StarWarsDeckState,
  activeFaction: Faction,
  count: number,
  random: boolean,
  sourceName: string
): void {
  const opp = getOpponent(state, activeFaction);
  const actualCount = Math.min(count, opp.hand.length);
  if (actualCount <= 0) {
    addLog(state, activeFaction, 'play', `${sourceName}: ${opp.name} has no cards in hand to discard.`);
    return;
  }

  // Random discard happens immediately ONLY when card explicitly specifies random (Rebel Commando + Force)
  if (random) {
    const discardedNames: string[] = [];
    const discardedIds: string[] = [];
    for (let i = 0; i < actualCount; i++) {
      if (opp.hand.length === 0) break;
      const idx = Math.floor(nextStateRandom(state) * opp.hand.length);
      const [removed] = opp.hand.splice(idx, 1);
      resetCardInstance(removed);
      opp.discard.push(removed);
      discardedNames.push(getCardDef(removed.defId).name);
      discardedIds.push(removed.defId);
    }
    state.canUndo = false;
    addLog(
      state,
      activeFaction,
      'play',
      `${sourceName} (Force random): ${opp.name} discards ${discardedNames.join(', ')}.`
    );
    if (discardedIds[0]) {
      pushActionEvent(state, {
        faction: opp.faction,
        kind: 'discard',
        title: `${opp.name} Discards (Random)`,
        detail: `${sourceName} (Force): ${discardedNames.join(', ')} discarded at random`,
        cardDefId: discardedIds[0],
      });
    }
    triggerYavin4IfActive(state, activeFaction, discardedNames.length);
    return;
  }

  // If opponent is AI, let AI choose its discard immediately during active player's turn and reveal it via spotlight!
  if (opp.isAI) {
    const sorted = [...opp.hand].sort(
      (a, b) => aiDiscardPriority(b.defId) - aiDiscardPriority(a.defId)
    );
    const chosen = sorted.slice(0, actualCount);
    const names: string[] = [];
    const ids: string[] = [];
    for (const c of chosen) {
      const idx = opp.hand.findIndex((h) => h.uid === c.uid);
      if (idx !== -1) {
        const [removed] = opp.hand.splice(idx, 1);
        resetCardInstance(removed);
        opp.discard.push(removed);
        names.push(getCardDef(removed.defId).name);
        ids.push(removed.defId);
      }
    }
    state.canUndo = false;
    addLog(state, opp.faction, 'play', `${sourceName}: ${opp.name} chooses to discard ${names.join(', ')}.`);
    if (ids[0]) {
      pushActionEvent(state, {
        faction: opp.faction,
        kind: 'discard',
        title: `${opp.name} Discards`,
        detail: `${sourceName}: ${opp.name} chose to discard ${names.join(', ')}`,
        cardDefId: ids[0],
      });
    }
    triggerYavin4IfActive(state, activeFaction, names.length);
    return;
  }

  // Human opponent: if active player is AI (so human's hand is already visible at bottom), prompt immediately!
  const activePlayer = getPlayer(state, activeFaction);
  if (activePlayer.isAI) {
    queuePrompt(state, {
      type: 'discard-from-hand',
      faction: opp.faction,
      count: actualCount,
      reason: `${sourceName}: Choose ${actualCount} card${actualCount > 1 ? 's' : ''} from your hand to discard.`,
      triggerYavin4For: activeFaction,
    });
    return;
  }

  // Human vs Human (Local 2P privacy): defer discard to start of opponent's turn while preserving Yavin 4 trigger!
  opp.pendingDiscardNextTurn += actualCount;
  if (
    activePlayer.activeBase &&
    getBaseDef(activePlayer.activeBase.defId).abilityId === 'yavin4-discard-dmg'
  ) {
    opp.pendingYavin4FromDiscard += actualCount;
  }
  addLog(
    state,
    activeFaction,
    'play',
    `${sourceName}: ${opp.name} must discard ${actualCount} card${actualCount > 1 ? 's' : ''} at the start of their turn.`
  );
}

export function getEffectivePurchaseCost(state: StarWarsDeckState, cardDefId: string): number {
  const def = getCardDef(cardDefId);
  return Math.max(0, def.cost - expansionPurchaseDiscount(state, def));
}

export function getEffectiveCardAttack(
  state: StarWarsDeckState,
  card: CardInstance,
  isTargetGalaxyRow: boolean,
  ownerFaction: Faction = state.activeFaction
): number {
  const def = getCardDef(card.defId);
  const faction = ownerFaction;
  const player = getPlayer(state, faction);

  let atk = def.attack + card.bonusAttack;

  // Dynamic "While the Force is with you" bonuses
  if (def.effect === 'while-force-atk-4' && hasForce(state, faction)) {
    atk += 4;
  }
  if (def.effect === 'while-force-atk-2' && hasForce(state, faction)) {
    atk += 2;
  }

  // Baze Malbus: +1 Attack for each Rebel base in opponent's victory pile (own destroyed bases)
  if (def.effect === 'baze-destroyed-bases-atk') {
    atk += player.destroyedBaseIds.length;
  }

  // Imperial Carrier / Venator aura: each of your Fighter units gains +1 Attack
  if (def.type === 'unit' && def.traits.includes('Fighter')) {
    const carrierCount = player.capitalShips.filter(
      (s) => getCardDef(s.defId).effect === 'while-in-play-fighters-atk-1'
    ).length;
    atk += carrierCount;
  }

  // Admiral Piett aura: each of your Capital Ships gains +1 Attack
  if (def.type === 'capital-ship') {
    const piettCount = player.inPlay.filter(
      (u) => getCardDef(u.defId).effect === 'while-in-play-ships-atk-1'
    ).length;
    atk += piettCount;
  }

  // Endor passive: each Trooper and Vehicle unit gains +1 Attack
  if (
    def.type === 'unit' &&
    (def.traits.includes('Trooper') || def.traits.includes('Vehicle')) &&
    player.activeBase &&
    getBaseDef(player.activeBase.defId).abilityId === 'endor-trooper-vehicle-atk'
  ) {
    atk += 1;
  }

  // Clone Wars / Mandalorian passives and auras (and Rodian Gunslinger's row bonus)
  atk += expansionAttackBonus(state, card, def, player, faction, isTargetGalaxyRow);

  return Math.max(0, atk);
}

export function getRecoverCandidates(player: PlayerState, filter: RecoverFilter): CardInstance[] {
  return player.discard.filter((c) => {
    const def = getCardDef(c.defId);
    if (filter === 'trooper') return def.traits.includes('Trooper');
    if (filter === 'bounty-hunter') return def.traits.includes('Bounty Hunter');
    return def.unique && def.type === 'unit';
  });
}

export function isSimpleAutoPlayCard(def: CardDef): boolean {
  switch (def.effect) {
    case 'choice-inquisitor':
    case 'choice-lobot':
    case 'choice-res-or-repair':
    case 'leia-free-rebel':
    case 'tarkin-borrow-empire':
    case 'discard-galaxy-row':
    case 'at-at-recover-trooper':
    case 'sail-barge-recover-bh':
    case 'falcon-recover-unique':
    case 'scout-reveal-galaxy':
    case 'interceptor-reveal-galaxy':
    case 'jerjerrod-scry-swap':
    case 'jyn-peek-hand':
    case 'if-force-destroy-ship':
    case 'opp-choice-discard-or-atk2':
    case 'opp-choice-discard-or-force1':
      return false;
    default:
      return true;
  }
}

export interface CreateGameOptions {
  empireName?: string;
  rebelName?: string;
  empireAI?: boolean;
  rebelAI?: boolean;
  settings?: Partial<MatchSettings>;
  seed?: number;
}

export function createStarWarsDeckGame(options: CreateGameOptions = {}): StarWarsDeckState {
  const seed = options.seed ?? generateCryptoSeed();
  const seeded = createSeededRng(seed);
  const rng = seeded.next;
  const settings: MatchSettings = {
    ...DEFAULT_SETTINGS,
    ...(options.settings ?? {}),
  };
  // Expansion fields are only stored when used, so original games keep their exact old shape.
  if (!settings.edition || settings.edition === 'og') delete settings.edition;
  if (!settings.payOffNeutral) delete settings.payOffNeutral;
  if (
    !settings.factions ||
    (settings.factions.empire === 'empire' && settings.factions.rebel === 'rebel')
  ) {
    delete settings.factions;
  } else if (settings.factions.empire === settings.factions.rebel) {
    throw new Error('Both seats cannot play the same faction');
  }
  const firstFaction = seatFactionFromSettings(settings, 'empire');
  const secondFaction = seatFactionFromSettings(settings, 'rebel');
  const edition = settings.edition ?? 'og';
  const isStandardOg = !settings.factions && edition === 'og';
  const isStandardCw = edition === 'cw' && firstFaction === 'separatist' && secondFaction === 'republic';
  // Clone Wars rules: each player keeps a personal exile pile.
  const personalExile =
    edition === 'cw' ||
    [firstFaction, secondFaction].some((f) => f === 'republic' || f === 'separatist');

  const state: StarWarsDeckState = {
    version: 1,
    seed,
    rngState: seed | 0,
    turn: 1,
    activeFaction: 'empire',
    forceTrack: 3, // Rebels start at Max Force (+3) since Empire goes first
    players: [
      {
        faction: 'empire',
        name: options.empireName?.trim() || 'Galactic Empire',
        isAI: Boolean(options.empireAI),
        deck: [],
        hand: [],
        inPlay: [],
        capitalShips: [],
        discard: [],
        activeBase: {
          defId: FACTION_STARTING_BASE[firstFaction],
          damage: 0,
          abilityUsed: false,
          passiveUsedThisTurn: false,
        },
        availableBaseIds: getBasePoolIds(firstFaction, settings.basePool),
        destroyedBaseIds: [],
        pendingDiscardNextTurn: 0,
        pendingYavin4FromDiscard: 0,
      },
      {
        faction: 'rebel',
        name: options.rebelName?.trim() || 'Rebel Alliance',
        isAI: Boolean(options.rebelAI),
        deck: [],
        hand: [],
        inPlay: [],
        capitalShips: [],
        discard: [],
        activeBase: {
          defId: FACTION_STARTING_BASE[secondFaction],
          damage: 0,
          abilityUsed: false,
          passiveUsedThisTurn: false,
        },
        availableBaseIds: getBasePoolIds(secondFaction, settings.basePool),
        destroyedBaseIds: [],
        pendingDiscardNextTurn: 0,
        pendingYavin4FromDiscard: 0,
      },
    ],
    galaxyDeck: [],
    galaxyRow: [],
    galaxyDiscard: [],
    outerRimPilots: [],
    exiled: [],
    turnPool: {
      resources: 0,
      bonusAttack: 0,
      nextBuyToTop: false,
      nextBuyToHand: false,
      baseAttackedThisTurn: false,
      hothShieldUsedThisTurn: 0,
      purchasedCountThisTurn: 0,
    },
    prompt: null,
    pendingStartPrompts: [],
    settings,
    winner: null,
    winReason: null,
    log: [],
    recentEvents: [],
    nextUid: 1,
    nextLogId: 1,
    nextEventId: 1,
    canUndo: true,
  };

  if (personalExile) {
    state.players[0].exile = [];
    state.players[1].exile = [];
  }

  // Build Galaxy Deck (90 cards)
  const galaxyIds = shuffle(getGalaxyDeckTemplateIds([firstFaction, secondFaction], edition), rng);
  state.galaxyDeck = galaxyIds.map((id) => makeCardInstance(state, id));

  // Build 10 Outer Rim Pilots
  const pilotId = edition === 'cw' ? 'cwn-outer-rim-pilot' : 'neu-outer-rim-pilot';
  for (let i = 0; i < OUTER_RIM_PILOT_COUNT; i++) {
    state.outerRimPilots.push(makeCardInstance(state, pilotId));
  }

  // Build Starter Decks & deal opening 5-card hands
  for (const faction of ['empire', 'rebel'] as const) {
    const player = getPlayer(state, faction);
    const starterIds = shuffle(getStarterDeckIds(seatFactionFromSettings(settings, faction)), rng);
    player.deck = starterIds.map((id) => makeCardInstance(state, id));
    for (let i = 0; i < HAND_SIZE; i++) {
      const card = player.deck.pop();
      if (card) player.hand.push(card);
    }
  }

  // Original: Empire first. Clone Wars: Separatists first. Mandalorian / cross-edition: random.
  let firstSeat: Faction = 'empire';
  if (!isStandardOg && !isStandardCw) {
    firstSeat = rng() < 0.5 ? 'empire' : 'rebel';
  }

  // Advance state.rngState using rng so future draws diverge cleanly from setup
  state.rngState = Math.floor(rng() * 0x7fffffff) || 1;

  // Deal initial 6-card Galaxy Row
  replenishGalaxyRow(state);

  if (isStandardOg) {
    addLog(
      state,
      'system',
      'system',
      `Match started! Empire takes Turn 1; Rebels begin with Max Force (+3). First to destroy ${settings.basesToWin} Bases wins.`
    );
  } else {
    // The other player starts with the Force all the way to their side.
    state.activeFaction = firstSeat;
    state.forceTrack = firstSeat === 'empire' ? 3 : -3;
    const first = factionPlural(seatFaction(state, firstSeat));
    const second = factionPlural(seatFaction(state, otherFaction(firstSeat)));
    addLog(
      state,
      'system',
      'system',
      `Match started! ${first} take Turn 1; ${second} begin with Max Force. First to destroy ${settings.basesToWin} Bases wins.`
    );
  }

  beginTurn(state);
  return state;
}

function beginTurn(state: StarWarsDeckState): void {
  if (state.winner) return;
  const faction = state.activeFaction;
  const player = getPlayer(state, faction);

  state.turnPool = {
    resources: 0,
    bonusAttack: 0,
    nextBuyToTop: false,
    nextBuyToHand: false,
    baseAttackedThisTurn: false,
    hothShieldUsedThisTurn: 0,
    purchasedCountThisTurn: 0,
  };
  state.canUndo = true;
  state.pendingStartPrompts = [];

  // Refresh persistent Capital Ships & grant their passive resources
  for (const ship of player.capitalShips) {
    ship.attacked = false;
    ship.abilityUsed = false;
    ship.bonusAttack = 0;
    const def = getCardDef(ship.defId);
    if (def.resources > 0) {
      state.turnPool.resources += def.resources;
    }
  }

  if (player.activeBase) {
    player.activeBase.abilityUsed = false;
    player.activeBase.passiveUsedThisTurn = false;
  }

  // Max Force start-of-turn +1 Resource bonus
  if (hasMaxForce(state, faction)) {
    state.turnPool.resources += 1;
    addLog(state, faction, 'force', `${player.name} holds Max Force → +1 Resource.`);
  }

  // 1. If Base was destroyed, must choose a new Base first
  if (!player.activeBase && player.availableBaseIds.length > 0) {
    state.pendingStartPrompts.push({
      type: 'choose-base',
      faction,
      reason: 'Your previous Base was destroyed. Choose your next Planetary Base to deploy.',
    });
  } else if (player.activeBase) {
    // Ongoing start-of-turn Base abilities (Coruscant)
    const baseDef = getBaseDef(player.activeBase.defId);
    if (baseDef.abilityId === 'coruscant-scry') {
      enqueueCoruscantScry(state, faction);
    }
  }

  // Clone Wars / Mandalorian start-of-turn effects (Mygeeto, Arvala-VII, Coruscant reveal, Aurore exiles)
  onBeginTurnExpansion(state, faction);

  // 2. Apply any forced start-of-turn discards (Local 2P privacy handoff)
  if (player.pendingDiscardNextTurn > 0) {
    const count = Math.min(player.pendingDiscardNextTurn, player.hand.length);
    const yavin4For = player.pendingYavin4FromDiscard > 0 ? otherFaction(faction) : undefined;
    player.pendingDiscardNextTurn = 0;
    player.pendingYavin4FromDiscard = 0;
    if (count > 0) {
      state.pendingStartPrompts.push({
        type: 'discard-from-hand',
        faction,
        count,
        reason: `Enemy disruption forces you to discard ${count} card${count > 1 ? 's' : ''} from your hand.`,
        triggerYavin4For: yavin4For,
      });
    }
  }

  flushPendingPrompts(state);
}

function enqueueCoruscantScry(state: StarWarsDeckState, faction: Faction): void {
  const revealed: CardInstance[] = [];
  for (let i = 0; i < 2; i++) {
    if (state.galaxyDeck.length === 0 && state.galaxyDiscard.length > 0) {
      state.galaxyDeck = shuffle(state.galaxyDiscard, () => nextStateRandom(state));
      state.galaxyDiscard = [];
    }
    const top = state.galaxyDeck.pop();
    if (top) revealed.push(top);
  }
  if (revealed.length === 2) {
    state.pendingStartPrompts.push({
      type: 'coruscant-scry',
      faction,
      cards: revealed,
    });
  } else if (revealed.length === 1) {
    state.galaxyDeck.push(revealed[0]);
  }
}

export function chooseNextBase(state: StarWarsDeckState, baseId: string): StarWarsDeckState {
  if (state.winner || state.prompt?.type !== 'choose-base') return state;
  const faction = state.prompt.faction;
  const next = cloneState(state);
  const player = getPlayer(next, faction);
  const idx = player.availableBaseIds.indexOf(baseId);
  if (idx === -1) return state;

  player.availableBaseIds.splice(idx, 1);
  player.activeBase = {
    defId: baseId,
    damage: 0,
    abilityUsed: false,
    passiveUsedThisTurn: false,
  };
  next.prompt = null;
  next.canUndo = false;

  const baseDef = getBaseDef(baseId);
  addLog(next, faction, 'base', `🪐 ${player.name} deploys ${baseDef.name} (${baseDef.hp} HP)!`);
  pushActionEvent(next, {
    faction,
    kind: 'base-trigger',
    title: `${player.name} Deploys ${baseDef.name}`,
    detail: baseDef.abilityText,
    baseDefId: baseDef.id,
  });

  // Trigger "When revealed" & start-of-turn abilities on newly deployed Base
  switch (baseDef.abilityId) {
    case 'reveal-force-4':
      moveForce(next, faction, 4, `${baseDef.name} revealed`);
      break;
    case 'reveal-exile-3':
      next.pendingStartPrompts.unshift({
        type: 'exile-cards',
        faction,
        maxCount: 3,
        fromHand: true,
        fromDiscard: true,
        reason: `${baseDef.name} revealed: Exile up to 3 cards from your hand or discard pile.`,
      });
      break;
    case 'mon-cala-free-hand':
      next.pendingStartPrompts.unshift({
        type: 'free-acquire',
        faction,
        allowedAffiliations: ['rebel', 'neutral'],
        destination: 'hand',
        maxCost: null,
        sourceName: 'Mon Cala',
        reason: 'Mon Cala revealed: Purchase a Rebel or neutral card from the galaxy row for free and add it to your hand.',
      });
      break;
    case 'corellia-free-hand':
      next.pendingStartPrompts.unshift({
        type: 'free-acquire',
        faction,
        allowedAffiliations: ['empire', 'neutral'],
        destination: 'hand',
        maxCost: null,
        sourceName: 'Corellia',
        reason: 'Corellia revealed: Purchase an Empire or neutral card from the galaxy row for free and add it to your hand.',
      });
      break;
    case 'rodia-reveal-purge': {
      const enemy = enemyFaction(next, faction);
      const enemyCards = next.galaxyRow.filter((c) => getCardDef(c.defId).affiliation === enemy);
      const count = enemyCards.length;
      if (count > 0) {
        dealDirectDamageToBase(next, faction, count, `Rodia (${count} enemy row cards)`, false);
        next.galaxyRow = next.galaxyRow.filter((c) => getCardDef(c.defId).affiliation !== enemy);
        for (const c of enemyCards) {
          next.galaxyDiscard.push(c);
        }
        replenishGalaxyRow(next);
        addLog(next, faction, 'base', `Rodia discards ${count} enemy card${count > 1 ? 's' : ''} from the Galaxy Row.`);
      } else {
        addLog(next, faction, 'base', `Rodia revealed: 0 enemy cards in the Galaxy Row.`);
      }
      break;
    }
    case 'tatooine-reveal-swap':
      next.turnPool.resources += 1;
      addLog(next, faction, 'base', `Tatooine revealed → +1 Resource.`);
      next.pendingStartPrompts.unshift({
        type: 'tatooine-swap',
        faction,
        reason: 'Tatooine revealed (+1 Res): Swap a card in the galaxy row with a Rebel card from the galaxy discard pile (or Skip).',
      });
      break;
    case 'coruscant-scry':
      enqueueCoruscantScry(next, faction);
      break;
    default:
      onBaseRevealedExpansion(next, faction, baseDef);
      break;
  }

  flushPendingPrompts(next);
  next.version++;
  return next;
}

function openLeiaPrompt(state: StarWarsDeckState, faction: Faction, card: CardInstance, canDefer: boolean): void {
  const withForce = hasForce(state, faction);
  queuePrompt(state, {
    type: 'free-acquire',
    faction,
    allowedAffiliations: ['rebel'],
    destination: withForce ? 'top-of-deck' : 'discard',
    maxCost: null,
    sourceName: 'Princess Leia',
    sourceCardUid: card.uid,
    canDefer,
    reason: withForce
      ? 'Princess Leia: Purchase a Rebel card from the galaxy row for FREE and place it on top of your deck!'
      : 'Princess Leia: Purchase a Rebel card from the galaxy row for FREE (gains Top-of-Deck if the Force is with you).',
  });
}

function openTarkinPrompt(state: StarWarsDeckState, faction: Faction, card: CardInstance, canDefer: boolean): void {
  queuePrompt(state, {
    type: 'free-acquire',
    faction,
    allowedAffiliations: ['empire'],
    destination: 'hand',
    exileAtEndOfTurn: true,
    maxCost: null,
    sourceName: 'Grand Moff Tarkin',
    sourceCardUid: card.uid,
    canDefer,
    reason: 'Grand Moff Tarkin: Add an Empire card from the galaxy row to your hand (exiled at end of turn).',
  });
}

function openGalaxyRevealPrompt(
  state: StarWarsDeckState,
  faction: Faction,
  def: CardDef,
  kind: 'scout-trooper' | 'tie-interceptor'
): void {
  if (state.galaxyDeck.length === 0 && state.galaxyDiscard.length > 0) {
    state.galaxyDeck = shuffle(state.galaxyDiscard, () => nextStateRandom(state));
    state.galaxyDiscard = [];
  }
  const top = state.galaxyDeck.pop();
  if (!top) {
    addLog(state, faction, 'play', `${def.name}: Galaxy Deck is empty.`);
    return;
  }
  state.canUndo = false;
  queuePrompt(state, {
    type: 'reveal-galaxy-top',
    faction,
    card: top,
    sourceName: def.name,
    kind,
  });
}

export function playCard(state: StarWarsDeckState, cardUid: string): StarWarsDeckState {
  if (state.winner || state.prompt) return state;
  const next = cloneState(state);
  const faction = next.activeFaction;
  const player = getPlayer(next, faction);
  const opp = getOpponent(next, faction);
  const handIdx = player.hand.findIndex((c) => c.uid === cardUid);
  if (handIdx === -1) return state;

  const [card] = player.hand.splice(handIdx, 1);
  // Guarantee no stale tapped/used/damage flags ever carry over from previous turns or discards
  resetCardInstance(card, true);
  const def = getCardDef(card.defId);

  if (def.type === 'capital-ship') {
    player.capitalShips.push(card);
  } else {
    player.inPlay.push(card);
  }

  // Printed stats
  if (def.resources > 0) {
    next.turnPool.resources += def.resources;
  }
  if (def.force > 0) {
    moveForce(next, faction, def.force, def.name);
  }

  addLog(
    next,
    faction,
    'play',
    `${player.name} plays ${def.name}${def.type === 'capital-ship' ? ' (Capital Ship deployed)' : ''}.`
  );

  // Emit action spotlight for opponent/AI plays and notable special plays
  if (player.isAI || def.type === 'capital-ship' || def.cost >= 3) {
    const statParts: string[] = [];
    if (def.attack > 0) statParts.push(`+${def.attack} Atk`);
    if (def.resources > 0) statParts.push(`+${def.resources} Res`);
    if (def.force > 0) statParts.push(`+${def.force} Force`);
    if (def.type === 'capital-ship' && def.hp) statParts.push(`${def.hp} HP`);
    pushActionEvent(next, {
      faction,
      kind: 'play',
      title: `${player.name} plays ${def.name}`,
      detail: statParts.length > 0 ? statParts.join(' · ') : def.abilityText,
      cardDefId: def.id,
    });
  }

  // Base passive: Ring of Kafrene / Bespin — first Neutral card played each turn → draw 1 card
  if (
    def.affiliation === 'neutral' &&
    player.activeBase &&
    getBaseDef(player.activeBase.defId).abilityId === 'neutral-play-draw-1' &&
    !player.activeBase.passiveUsedThisTurn
  ) {
    player.activeBase.passiveUsedThisTurn = true;
    const drawn = drawCards(next, faction, 1);
    if (drawn > 0) {
      const bDef = getBaseDef(player.activeBase.defId);
      addLog(
        next,
        faction,
        'base',
        `${bDef.name} triggers on Neutral play → drew 1 card!`
      );
      pushActionEvent(next, {
        faction,
        kind: 'base-trigger',
        title: `${bDef.name} Triggers!`,
        detail: `First Neutral play (${def.name}) → Drew 1 card`,
        baseDefId: bDef.id,
      });
    }
  }

  // Clone Wars / Mandalorian on-play triggers (base passives, Jar Jar)
  onCardPlayedExpansion(next, faction, card, def);

  // Card play effects
  switch (def.effect) {
    case 'choice-inquisitor':
      card.abilityUsed = true;
      queuePrompt(next, {
        type: 'choice-inquisitor',
        faction,
        cardUid: card.uid,
        cardName: def.name,
        amount: 1,
      });
      break;

    case 'choice-lobot':
      card.abilityUsed = true;
      queuePrompt(next, {
        type: 'choice-inquisitor',
        faction,
        cardUid: card.uid,
        cardName: def.name,
        amount: 2,
      });
      break;

    case 'choice-res-or-repair':
      card.abilityUsed = true;
      queuePrompt(next, {
        type: 'choice-res-or-repair',
        faction,
        cardUid: card.uid,
        cardName: def.name,
        resourcesAmount: def.choiceResources ?? 1,
        repairAmount: def.choiceRepair ?? 2,
      });
      break;

    case 'leia-free-rebel':
      openLeiaPrompt(next, faction, card, true);
      break;

    case 'tarkin-borrow-empire':
      openTarkinPrompt(next, faction, card, true);
      break;

    case 'discard-galaxy-row':
      queuePrompt(next, {
        type: 'exile-galaxy-row',
        faction,
        sourceName: def.name,
        sourceCardUid: card.uid,
        canDefer: true,
      });
      break;

    case 'at-at-recover-trooper':
      queuePrompt(next, {
        type: 'recover-discard',
        faction,
        filter: 'trooper',
        sourceName: def.name,
        sourceCardUid: card.uid,
        canDefer: true,
        reason: 'AT-AT: Add a Trooper from your discard pile to your hand.',
      });
      break;

    case 'sail-barge-recover-bh':
      queuePrompt(next, {
        type: 'recover-discard',
        faction,
        filter: 'bounty-hunter',
        sourceName: def.name,
        sourceCardUid: card.uid,
        canDefer: true,
        reason: "Jabba's Sail Barge: Add a Bounty Hunter from your discard pile to your hand.",
      });
      break;

    case 'falcon-recover-unique':
      queuePrompt(next, {
        type: 'recover-discard',
        faction,
        filter: 'unique-unit',
        sourceName: def.name,
        sourceCardUid: card.uid,
        canDefer: true,
        reason: 'Millennium Falcon: Add a unique unit from your discard pile to your hand.',
      });
      break;

    case 'scout-reveal-galaxy':
      card.abilityUsed = true;
      openGalaxyRevealPrompt(next, faction, def, 'scout-trooper');
      break;

    case 'interceptor-reveal-galaxy':
      card.abilityUsed = true;
      openGalaxyRevealPrompt(next, faction, def, 'tie-interceptor');
      break;

    case 'jerjerrod-scry-swap': {
      card.abilityUsed = true;
      if (next.galaxyDeck.length === 0 && next.galaxyDiscard.length > 0) {
        next.galaxyDeck = shuffle(next.galaxyDiscard, () => nextStateRandom(next));
        next.galaxyDiscard = [];
      }
      const top = next.galaxyDeck.pop();
      if (top) {
        next.canUndo = false;
        queuePrompt(next, {
          type: 'jerjerrod-scry',
          faction,
          card: top,
          canSwap: hasForce(next, faction),
        });
      }
      break;
    }

    case 'jyn-peek-hand':
      card.abilityUsed = true;
      next.canUndo = false;
      queuePrompt(next, {
        type: 'peek-opponent-hand',
        faction,
        canPlaceOnTop: hasForce(next, faction) && opp.hand.length > 0,
        sourceName: def.name,
      });
      break;

    case 'if-force-destroy-ship':
      if (hasForce(next, faction) && opp.capitalShips.length > 0) {
        // Explicit target prompt even if opponent has only 1 Capital Ship!
        queuePrompt(next, {
          type: 'destroy-capital-ship',
          faction,
          sourceName: def.name,
          allowOppShips: true,
          allowEnemyGalaxyShips: false,
          allowAnyGalaxyShips: false,
          sourceCardUid: card.uid,
        });
      }
      break;

    case 'if-ship-draw-1':
      if (player.capitalShips.length > 0) {
        card.abilityUsed = true;
        const d = drawCards(next, faction, 1);
        if (d > 0) addLog(next, faction, 'play', `${def.name} (Capital Ship in play) → drew 1 card!`);
      }
      break;

    case 'if-opp-ship-draw-1':
      if (opp.capitalShips.length > 0) {
        card.abilityUsed = true;
        const d = drawCards(next, faction, 1);
        if (d > 0) addLog(next, faction, 'play', `${def.name} (enemy Capital Ship in play) → drew 1 card!`);
      }
      break;

    case 'if-trooper-or-vehicle-draw-1': {
      const hasSynergy = player.inPlay.some((c) => {
        if (c.uid === card.uid) return false;
        const d = getCardDef(c.defId);
        return d.traits.includes('Trooper') || d.traits.includes('Vehicle');
      });
      if (hasSynergy) {
        card.abilityUsed = true;
        const d = drawCards(next, faction, 1);
        if (d > 0) addLog(next, faction, 'play', `${def.name} (Trooper/Vehicle in play) → drew 1 card!`);
      }
      break;
    }

    case 'krennic-draw': {
      card.abilityUsed = true;
      const isDeathStar = player.activeBase?.defId === 'base-death-star';
      const count = isDeathStar ? 2 : 1;
      const d = drawCards(next, faction, count);
      if (d > 0) {
        addLog(
          next,
          faction,
          'play',
          `${def.name}${isDeathStar ? ' (Death Star)' : ''} → drew ${d} card${d > 1 ? 's' : ''}!`
        );
      }
      break;
    }

    case 'if-force-draw-1':
      if (hasForce(next, faction)) {
        card.abilityUsed = true;
        const d = drawCards(next, faction, 1);
        if (d > 0) addLog(next, faction, 'play', `${def.name} (Force) → drew 1 card!`);
      }
      break;

    case 'if-force-repair-3':
      if (hasForce(next, faction)) {
        card.abilityUsed = true;
        repairBase(next, faction, 3, `${def.name} (Force)`);
      }
      break;

    case 'chewie-unique-draw': {
      const otherUnique = player.inPlay.some(
        (c) => c.uid !== card.uid && getCardDef(c.defId).unique
      );
      if (otherUnique) {
        card.abilityUsed = true;
        const d = drawCards(next, faction, 1);
        if (d > 0) addLog(next, faction, 'play', `Chewbacca (Unique unit in play) → drew 1 card!`);
      }
      break;
    }

    case 'han-falcon-draw': {
      card.abilityUsed = true;
      const hasFalcon = player.inPlay.some((c) => c.defId === 'reb-falcon');
      const count = hasFalcon ? 2 : 1;
      const d = drawCards(next, faction, count);
      if (d > 0) {
        addLog(
          next,
          faction,
          'play',
          `Han Solo${hasFalcon ? ' + Millennium Falcon' : ''} → drew ${d} card${d > 1 ? 's' : ''}!`
        );
      }
      break;
    }

    case 'lando-draw-force-discard': {
      const d = drawCards(next, faction, 1);
      if (d > 0) addLog(next, faction, 'play', `Lando Calrissian → drew 1 card!`);
      if (hasForce(next, faction)) {
        card.abilityUsed = true;
        forceOpponentDiscard(next, faction, 1, false, 'Lando Calrissian (Force)');
      }
      break;
    }

    case 'next-buy-to-top':
      next.turnPool.nextBuyToTop = true;
      addLog(next, faction, 'play', `${def.name}: Next card purchased this turn goes on top of your deck.`);
      break;

    case 'opp-discard-1':
      forceOpponentDiscard(next, faction, 1, false, def.name);
      break;

    case 'opp-discard-1-force-random':
      forceOpponentDiscard(next, faction, 1, hasForce(next, faction), def.name);
      break;

    case 'opp-choice-discard-or-atk2':
      card.abilityUsed = true;
      queuePrompt(next, {
        type: 'opponent-choice',
        faction: opp.faction,
        sourceFaction: faction,
        cardUid: card.uid,
        cardName: def.name,
        kind: 'b-wing',
      });
      break;

    case 'opp-choice-discard-or-force1':
      card.abilityUsed = true;
      queuePrompt(next, {
        type: 'opponent-choice',
        faction: opp.faction,
        sourceFaction: faction,
        cardUid: card.uid,
        cardName: def.name,
        kind: 'duros-spy',
      });
      break;

    default:
      break;
  }

  next.version++;
  return next;
}

export function playAllSimpleCards(state: StarWarsDeckState): StarWarsDeckState {
  let curr = state;
  while (!curr.winner && !curr.prompt) {
    const player = getPlayer(curr, curr.activeFaction);
    const simple = player.hand.find((c) => isSimpleAutoPlayCard(getCardDef(c.defId)));
    if (!simple) break;
    const next = playCard(curr, simple.uid);
    if (next === curr) break;
    curr = next;
  }
  return curr;
}

export interface AbilityAvailability {
  hasAbility: boolean;
  canUse: boolean;
  label: string;
  reason?: string;
}

export function getCardAbilityAvailability(
  state: StarWarsDeckState,
  card: CardInstance
): AbilityAvailability {
  const def = getCardDef(card.defId);
  const faction = state.activeFaction;
  const player = getPlayer(state, faction);
  const opp = getOpponent(state, faction);

  if (card.abilityUsed) {
    switch (def.effect) {
      case 'choice-res-or-repair':
      case 'leia-free-rebel':
      case 'tarkin-borrow-empire':
      case 'discard-galaxy-row':
      case 'at-at-recover-trooper':
      case 'sail-barge-recover-bh':
      case 'falcon-recover-unique':
      case 'if-force-destroy-ship':
      case 'jabba-exile-draw':
      case 'gozanti-discard-draw':
      case 'croc-discard-repair':
      case 'rodian-exile-1':
        return { hasAbility: true, canUse: false, label: 'Used', reason: 'Already used this turn' };
      default: {
        const exp = getExpansionAbility(state, card, def);
        if (exp) return { hasAbility: true, canUse: false, label: 'Used', reason: 'Already used this turn' };
        return { hasAbility: false, canUse: false, label: '' };
      }
    }
  }

  switch (def.effect) {
    case 'choice-res-or-repair': {
      if (def.type !== 'capital-ship') return { hasAbility: false, canUse: false, label: '' };
      return {
        hasAbility: true,
        canUse: !state.prompt,
        label: `Choose: +${def.choiceResources} Res / Repair ${def.choiceRepair}`,
      };
    }

    case 'leia-free-rebel':
      return {
        hasAbility: true,
        canUse: !state.prompt,
        label: 'Free Rebel Buy',
      };

    case 'tarkin-borrow-empire':
      return {
        hasAbility: true,
        canUse: !state.prompt,
        label: 'Draft Empire Card',
      };

    case 'discard-galaxy-row':
      return {
        hasAbility: true,
        canUse: !state.prompt && state.galaxyRow.length > 0,
        label: 'Clear Row Card',
      };

    case 'at-at-recover-trooper': {
      const count = getRecoverCandidates(player, 'trooper').length;
      return {
        hasAbility: true,
        canUse: !state.prompt && count > 0,
        label: 'Recover Trooper',
        reason: count === 0 ? 'No Trooper in discard' : undefined,
      };
    }

    case 'sail-barge-recover-bh': {
      const count = getRecoverCandidates(player, 'bounty-hunter').length;
      return {
        hasAbility: true,
        canUse: !state.prompt && count > 0,
        label: 'Recover Bounty Hunter',
        reason: count === 0 ? 'No Bounty Hunter in discard' : undefined,
      };
    }

    case 'falcon-recover-unique': {
      const count = getRecoverCandidates(player, 'unique-unit').length;
      return {
        hasAbility: true,
        canUse: !state.prompt && count > 0,
        label: 'Recover Unique',
        reason: count === 0 ? 'No Unique unit in discard' : undefined,
      };
    }

    case 'if-force-destroy-ship': {
      const okForce = hasForce(state, faction);
      const hasShip = opp.capitalShips.length > 0;
      return {
        hasAbility: true,
        canUse: !state.prompt && okForce && hasShip,
        label: 'Destroy Enemy Ship',
        reason: !okForce ? 'Requires the Force' : !hasShip ? 'No enemy Capital Ship' : undefined,
      };
    }

    case 'jabba-exile-draw': {
      const hasHand = player.hand.length > 0;
      const drawCount = hasForce(state, faction) ? 2 : 1;
      return {
        hasAbility: true,
        canUse: !state.prompt && hasHand,
        label: `Exile Hand → Draw ${drawCount}`,
        reason: !hasHand ? 'No cards in hand' : undefined,
      };
    }

    case 'gozanti-discard-draw': {
      const hasHand = player.hand.length > 0;
      return {
        hasAbility: true,
        canUse: !state.prompt && hasHand,
        label: 'Discard 1 → Draw 1',
        reason: !hasHand ? 'No cards in hand' : undefined,
      };
    }

    case 'croc-discard-repair': {
      const hasHand = player.hand.length > 0;
      return {
        hasAbility: true,
        canUse: !state.prompt && hasHand,
        label: 'Discard 1 → Repair 3',
        reason: !hasHand ? 'No cards in hand' : undefined,
      };
    }

    case 'rodian-exile-1': {
      const hasTarget = player.hand.length + player.discard.length > 0;
      return {
        hasAbility: true,
        canUse: !state.prompt && hasTarget,
        label: 'Exile 1 Card',
        reason: !hasTarget ? 'No cards in hand or discard' : undefined,
      };
    }

    case 'exile-self-for-force-1':
      return {
        hasAbility: true,
        canUse: !state.prompt,
        label: 'Exile → +1 Force',
      };

    case 'exile-self-deal-2': {
      const hasTarget = opp.activeBase !== null || opp.capitalShips.length > 0;
      return {
        hasAbility: true,
        canUse: !state.prompt && hasTarget,
        label: 'Exile → Deal 2 Dmg',
        reason: !hasTarget ? 'No enemy target' : undefined,
      };
    }

    case 'exile-self-repair-4': {
      const damaged = Boolean(player.activeBase && player.activeBase.damage > 0);
      return {
        hasAbility: true,
        canUse: !state.prompt && damaged,
        label: 'Exile → Repair 4',
        reason: !damaged ? 'Base is at full HP' : undefined,
      };
    }

    case 'exile-self-jawa-buy': {
      const eligible = state.galaxyDiscard.some((c) => {
        const d = getCardDef(c.defId);
        return (
          canSeatBuyAffiliation(state, faction, d.affiliation) &&
          state.turnPool.resources >= getEffectivePurchaseCost(state, c.defId)
        );
      });
      return {
        hasAbility: true,
        canUse: !state.prompt && eligible,
        label: 'Exile → Buy Discard',
        reason: !eligible ? 'No affordable card in Galaxy Discard' : undefined,
      };
    }

    case 'exile-self-exile-1': {
      const hasTarget = player.hand.length + player.discard.length > 0;
      return {
        hasAbility: true,
        canUse: !state.prompt && hasTarget,
        label: 'Exile Self → Exile 1',
        reason: !hasTarget ? 'No cards in hand or discard' : undefined,
      };
    }

    case 'exile-self-destroy-ship': {
      const enemy = enemyFaction(state, faction);
      const hasShipTarget =
        opp.capitalShips.length > 0 ||
        state.galaxyRow.some((c) => {
          const d = getCardDef(c.defId);
          return d.type === 'capital-ship' && d.affiliation === enemy;
        });
      return {
        hasAbility: true,
        canUse: !state.prompt && hasShipTarget,
        label: 'Exile → Destroy Ship',
        reason: !hasShipTarget ? 'No enemy Capital Ship in play or Galaxy Row' : undefined,
      };
    }

    case 'if-ship-draw-1': {
      const ok = player.capitalShips.length > 0;
      return {
        hasAbility: true,
        canUse: !state.prompt && ok,
        label: 'Ship Bonus: Draw 1',
        reason: !ok ? 'Requires a Capital Ship in play' : undefined,
      };
    }

    case 'if-opp-ship-draw-1': {
      const ok = opp.capitalShips.length > 0;
      return {
        hasAbility: true,
        canUse: !state.prompt && ok,
        label: 'Enemy Ship: Draw 1',
        reason: !ok ? 'Requires enemy Capital Ship in play' : undefined,
      };
    }

    case 'if-trooper-or-vehicle-draw-1': {
      const ok = player.inPlay.some((c) => {
        if (c.uid === card.uid) return false;
        const d = getCardDef(c.defId);
        return d.traits.includes('Trooper') || d.traits.includes('Vehicle');
      });
      return {
        hasAbility: true,
        canUse: !state.prompt && ok,
        label: 'Synergy: Draw 1',
        reason: !ok ? 'Requires another Trooper or Vehicle in play' : undefined,
      };
    }

    case 'if-force-draw-1': {
      const ok = hasForce(state, faction);
      return {
        hasAbility: true,
        canUse: !state.prompt && ok,
        label: 'Force: Draw 1',
        reason: !ok ? 'Requires the Force' : undefined,
      };
    }

    case 'if-force-repair-3': {
      const okForce = hasForce(state, faction);
      const damaged = Boolean(player.activeBase && player.activeBase.damage > 0);
      return {
        hasAbility: true,
        canUse: !state.prompt && okForce && damaged,
        label: 'Force: Repair 3',
        reason: !okForce ? 'Requires the Force' : !damaged ? 'Base is at full HP' : undefined,
      };
    }

    case 'chewie-unique-draw': {
      const ok = player.inPlay.some((c) => c.uid !== card.uid && getCardDef(c.defId).unique);
      return {
        hasAbility: true,
        canUse: !state.prompt && ok,
        label: 'Unique Ally: Draw 1',
        reason: !ok ? 'Requires another Unique unit in play' : undefined,
      };
    }

    case 'lando-draw-force-discard': {
      const ok = hasForce(state, faction);
      return {
        hasAbility: true,
        canUse: !state.prompt && ok,
        label: 'Force: Opp Discards 1',
        reason: !ok ? 'Requires the Force' : undefined,
      };
    }

    default:
      return getExpansionAbility(state, card, def) ?? { hasAbility: false, canUse: false, label: '' };
  }
}

export function removeCardFromPlayZones(player: PlayerState, cardUid: string): CardInstance | null {
  const uIdx = player.inPlay.findIndex((c) => c.uid === cardUid);
  if (uIdx !== -1) {
    return player.inPlay.splice(uIdx, 1)[0];
  }
  const sIdx = player.capitalShips.findIndex((c) => c.uid === cardUid);
  if (sIdx !== -1) {
    return player.capitalShips.splice(sIdx, 1)[0];
  }
  return null;
}

export function activateCardAbility(state: StarWarsDeckState, cardUid: string): StarWarsDeckState {
  if (state.winner || state.prompt) return state;
  const next = cloneState(state);
  const faction = next.activeFaction;
  const player = getPlayer(next, faction);

  const card =
    player.inPlay.find((c) => c.uid === cardUid) ??
    player.capitalShips.find((c) => c.uid === cardUid);
  if (!card) return state;

  const avail = getCardAbilityAvailability(next, card);
  if (!avail.hasAbility || !avail.canUse) return state;

  const def = getCardDef(card.defId);

  switch (def.effect) {
    case 'choice-res-or-repair':
      card.abilityUsed = true;
      queuePrompt(next, {
        type: 'choice-res-or-repair',
        faction,
        cardUid: card.uid,
        cardName: def.name,
        resourcesAmount: def.choiceResources ?? 1,
        repairAmount: def.choiceRepair ?? 2,
      });
      break;

    case 'leia-free-rebel':
      openLeiaPrompt(next, faction, card, false);
      break;

    case 'tarkin-borrow-empire':
      openTarkinPrompt(next, faction, card, false);
      break;

    case 'discard-galaxy-row':
      queuePrompt(next, {
        type: 'exile-galaxy-row',
        faction,
        sourceName: def.name,
        sourceCardUid: card.uid,
        canDefer: false,
      });
      break;

    case 'at-at-recover-trooper':
      queuePrompt(next, {
        type: 'recover-discard',
        faction,
        filter: 'trooper',
        sourceName: def.name,
        sourceCardUid: card.uid,
        canDefer: false,
        reason: 'AT-AT: Add a Trooper from your discard pile to your hand.',
      });
      break;

    case 'sail-barge-recover-bh':
      queuePrompt(next, {
        type: 'recover-discard',
        faction,
        filter: 'bounty-hunter',
        sourceName: def.name,
        sourceCardUid: card.uid,
        canDefer: false,
        reason: "Jabba's Sail Barge: Add a Bounty Hunter from your discard pile to your hand.",
      });
      break;

    case 'falcon-recover-unique':
      queuePrompt(next, {
        type: 'recover-discard',
        faction,
        filter: 'unique-unit',
        sourceName: def.name,
        sourceCardUid: card.uid,
        canDefer: false,
        reason: 'Millennium Falcon: Add a unique unit from your discard pile to your hand.',
      });
      break;

    case 'if-force-destroy-ship':
      queuePrompt(next, {
        type: 'destroy-capital-ship',
        faction,
        sourceName: def.name,
        allowOppShips: true,
        allowEnemyGalaxyShips: false,
        allowAnyGalaxyShips: false,
        sourceCardUid: card.uid,
      });
      break;

    case 'jabba-exile-draw': {
      card.abilityUsed = true;
      const drawCount = hasForce(next, faction) ? 2 : 1;
      queuePrompt(next, {
        type: 'exile-cards',
        faction,
        maxCount: 1,
        exactCount: 1,
        fromHand: true,
        fromDiscard: false,
        drawOnExile: drawCount,
        sourceCardUid: card.uid,
        reason: `Jabba the Hutt: Exile 1 card from your hand to draw ${drawCount} card${drawCount > 1 ? 's' : ''}.`,
      });
      break;
    }

    case 'gozanti-discard-draw':
      card.abilityUsed = true;
      queuePrompt(next, {
        type: 'discard-from-hand',
        faction,
        count: 1,
        rewardDraw: 1,
        sourceCardUid: card.uid,
        canCancel: true,
        reason: 'Gozanti Cruiser: Discard 1 card from your hand to draw 1 card.',
      });
      break;

    case 'croc-discard-repair':
      card.abilityUsed = true;
      queuePrompt(next, {
        type: 'discard-from-hand',
        faction,
        count: 1,
        rewardRepair: 3,
        sourceCardUid: card.uid,
        canCancel: true,
        reason: 'C-ROC Cruiser: Discard 1 card from your hand to repair 3 damage from your base.',
      });
      break;

    case 'rodian-exile-1':
      card.abilityUsed = true;
      queuePrompt(next, {
        type: 'exile-cards',
        faction,
        maxCount: 1,
        fromHand: true,
        fromDiscard: true,
        sourceCardUid: card.uid,
        reason: `${def.name}: Exile up to 1 card from your hand or discard pile.`,
      });
      break;

    case 'exile-self-for-force-1': {
      const removed = removeCardFromPlayZones(player, card.uid);
      if (removed) {
        exileCard(next, faction, removed);
        moveForce(next, faction, 1, `${def.name} exiled`);
        addLog(next, faction, 'play', `${player.name} exiles ${def.name} → +1 Force!`);
      }
      break;
    }

    case 'exile-self-deal-2':
      queuePrompt(next, {
        type: 'choose-damage-target',
        faction,
        damage: 2,
        sourceName: def.name,
        selfCardUidToExile: card.uid,
      });
      break;

    case 'exile-self-repair-4': {
      const removed = removeCardFromPlayZones(player, card.uid);
      if (removed) {
        exileCard(next, faction, removed);
        repairBase(next, faction, 4, `${def.name} exiled`);
      }
      break;
    }

    case 'exile-self-jawa-buy':
      queuePrompt(next, {
        type: 'jawa-buy-discard',
        faction,
        selfCardUidToExile: card.uid,
      });
      break;

    case 'exile-self-exile-1':
      queuePrompt(next, {
        type: 'exile-cards',
        faction,
        maxCount: 1,
        exactCount: 1,
        fromHand: true,
        fromDiscard: true,
        selfCardUidToExile: card.uid,
        reason: 'Kel Dor Mystic: Exile Kel Dor Mystic and 1 card from your hand or discard pile.',
      });
      break;

    case 'exile-self-destroy-ship':
      queuePrompt(next, {
        type: 'destroy-capital-ship',
        faction,
        sourceName: def.name,
        allowOppShips: true,
        allowEnemyGalaxyShips: true,
        allowAnyGalaxyShips: false,
        selfCardUidToExile: card.uid,
      });
      break;

    case 'if-ship-draw-1':
    case 'if-opp-ship-draw-1':
    case 'if-trooper-or-vehicle-draw-1':
    case 'if-force-draw-1':
    case 'chewie-unique-draw': {
      card.abilityUsed = true;
      const d = drawCards(next, faction, 1);
      if (d > 0) addLog(next, faction, 'play', `${def.name} → drew 1 card!`);
      break;
    }

    case 'if-force-repair-3':
      card.abilityUsed = true;
      repairBase(next, faction, 3, `${def.name} (Force)`);
      break;

    case 'lando-draw-force-discard':
      card.abilityUsed = true;
      forceOpponentDiscard(next, faction, 1, false, 'Lando Calrissian (Force)');
      break;

    default:
      if (!activateExpansionAbility(next, faction, card, def)) return state;
      break;
  }

  next.version++;
  return next;
}

export function getBaseAbilityAvailability(state: StarWarsDeckState): AbilityAvailability {
  const player = getPlayer(state, state.activeFaction);
  const opp = getOpponent(state, state.activeFaction);
  if (!player.activeBase) return { hasAbility: false, canUse: false, label: '' };
  const baseDef = getBaseDef(player.activeBase.defId);

  if (player.activeBase.abilityUsed) {
    if (baseDef.abilityId === 'death-star-laser' || getExpansionBaseAbility(state, baseDef)) {
      return { hasAbility: true, canUse: false, label: 'Used', reason: 'Already used this turn' };
    }
    return { hasAbility: false, canUse: false, label: '' };
  }

  if (baseDef.abilityId === 'death-star-laser') {
    const canAfford = state.turnPool.resources >= 4;
    const hasShipTarget =
      opp.capitalShips.length > 0 ||
      state.galaxyRow.some((c) => getCardDef(c.defId).type === 'capital-ship');
    return {
      hasAbility: true,
      canUse: !state.prompt && canAfford && hasShipTarget,
      label: 'Superlaser: Destroy Ship (4 Res)',
      reason: !canAfford
        ? 'Needs 4 Resources'
        : !hasShipTarget
        ? 'No Capital Ship in play or Galaxy Row'
        : undefined,
    };
  }

  return getExpansionBaseAbility(state, baseDef) ?? { hasAbility: false, canUse: false, label: '' };
}

export function activateBaseAbility(state: StarWarsDeckState): StarWarsDeckState {
  if (state.winner || state.prompt) return state;
  const avail = getBaseAbilityAvailability(state);
  if (!avail.hasAbility || !avail.canUse) return state;

  const next = cloneState(state);
  const faction = next.activeFaction;
  const player = getPlayer(next, faction);
  if (!player.activeBase) return state;
  const baseDef = getBaseDef(player.activeBase.defId);

  if (baseDef.abilityId === 'death-star-laser') {
    player.activeBase.abilityUsed = true;
    next.turnPool.resources -= 4;
    // Always open explicit target modal (even when only 1 target exists!)
    queuePrompt(next, {
      type: 'destroy-capital-ship',
      faction,
      sourceName: 'Death Star Superlaser',
      allowOppShips: true,
      allowEnemyGalaxyShips: false,
      allowAnyGalaxyShips: true,
      resourceCostToRefundOnCancel: 4,
      isBaseAbility: true,
    });
    next.version++;
    return next;
  }

  if (activateExpansionBaseAbility(next, faction, baseDef)) {
    next.version++;
    return next;
  }

  return state;
}

// =========================================================================
// PROMPT RESOLVERS
// =========================================================================

export function resolveInquisitorChoice(
  state: StarWarsDeckState,
  choice: 'attack' | 'resource' | 'force'
): StarWarsDeckState {
  if (state.winner || state.prompt?.type !== 'choice-inquisitor') return state;
  const next = cloneState(state);
  const { faction, cardUid, cardName, amount } = next.prompt as Extract<
    PendingPrompt,
    { type: 'choice-inquisitor' }
  >;
  const player = getPlayer(next, faction);
  next.prompt = null;

  if (choice === 'attack') {
    const card = player.inPlay.find((c) => c.uid === cardUid);
    if (card) {
      card.bonusAttack += amount;
    } else {
      next.turnPool.bonusAttack += amount;
    }
    addLog(next, faction, 'play', `${cardName} chooses +${amount} Attack.`);
  } else if (choice === 'resource') {
    next.turnPool.resources += amount;
    addLog(next, faction, 'play', `${cardName} chooses +${amount} Resource${amount > 1 ? 's' : ''}.`);
  } else {
    moveForce(next, faction, amount, cardName);
  }

  flushPendingPrompts(next);
  next.version++;
  return next;
}

export function resolveChoiceResOrRepair(
  state: StarWarsDeckState,
  choice: 'resources' | 'repair'
): StarWarsDeckState {
  if (state.winner || state.prompt?.type !== 'choice-res-or-repair') return state;
  const prompt = state.prompt;
  const playerBefore = getPlayer(state, prompt.faction);
  if (choice === 'repair' && (!playerBefore.activeBase || playerBefore.activeBase.damage <= 0)) {
    return state;
  }

  const next = cloneState(state);
  next.prompt = null;
  if (choice === 'resources') {
    next.turnPool.resources += prompt.resourcesAmount;
    addLog(
      next,
      prompt.faction,
      'play',
      `${prompt.cardName} chooses +${prompt.resourcesAmount} Resource${prompt.resourcesAmount > 1 ? 's' : ''}.`
    );
  } else {
    repairBase(next, prompt.faction, prompt.repairAmount, prompt.cardName);
  }

  flushPendingPrompts(next);
  next.version++;
  return next;
}

export function resolveOpponentChoice(
  state: StarWarsDeckState,
  choice: 'discard' | 'bonus'
): StarWarsDeckState {
  if (state.winner || state.prompt?.type !== 'opponent-choice') return state;
  const prompt = state.prompt;
  const chooserBefore = getPlayer(state, prompt.faction);
  if (choice === 'discard' && chooserBefore.hand.length === 0) return state;

  const next = cloneState(state);
  next.prompt = null;

  if (choice === 'discard') {
    forceOpponentDiscard(next, prompt.sourceFaction, 1, false, prompt.cardName);
  } else {
    if (prompt.kind === 'b-wing') {
      const sourcePlayer = getPlayer(next, prompt.sourceFaction);
      const card = sourcePlayer.inPlay.find((c) => c.uid === prompt.cardUid);
      if (card) {
        card.bonusAttack += 2;
      } else {
        next.turnPool.bonusAttack += 2;
      }
      addLog(
        next,
        prompt.faction,
        'play',
        `${getPlayer(next, prompt.faction).name} declines discard → ${prompt.cardName} gains +2 Attack!`
      );
    } else {
      moveForce(next, prompt.sourceFaction, 1, `${prompt.cardName} (opponent declined discard)`);
    }
  }

  flushPendingPrompts(next);
  next.version++;
  return next;
}

export function resolveDiscardFromHand(
  state: StarWarsDeckState,
  cardUids: string[]
): StarWarsDeckState {
  if (state.winner || state.prompt?.type !== 'discard-from-hand') return state;
  const prompt = state.prompt;
  const uniqueUids = Array.from(new Set(cardUids));

  // Allow cancelling optional activated discard abilities (Gozanti / C-ROC) without burning abilityUsed
  if (uniqueUids.length === 0 && prompt.canCancel) {
    const next = cloneState(state);
    const player = getPlayer(next, prompt.faction);
    if (prompt.sourceCardUid) {
      const src =
        player.inPlay.find((c) => c.uid === prompt.sourceCardUid) ??
        player.capitalShips.find((c) => c.uid === prompt.sourceCardUid);
      if (src) src.abilityUsed = false;
    }
    next.prompt = null;
    flushPendingPrompts(next);
    next.version++;
    return next;
  }

  if (uniqueUids.length !== prompt.count) return state;

  const next = cloneState(state);
  const player = getPlayer(next, prompt.faction);
  const discardedNames: string[] = [];
  const discardedIds: string[] = [];

  for (const uid of uniqueUids) {
    const idx = player.hand.findIndex((c) => c.uid === uid);
    if (idx === -1) return state;
    const [removed] = player.hand.splice(idx, 1);
    resetCardInstance(removed);
    player.discard.push(removed);
    discardedNames.push(getCardDef(removed.defId).name);
    discardedIds.push(removed.defId);
  }

  next.prompt = null;
  addLog(next, prompt.faction, 'play', `${player.name} discards: ${discardedNames.join(', ')}.`);
  if (discardedIds[0]) {
    pushActionEvent(next, {
      faction: prompt.faction,
      kind: 'discard',
      title: `${player.name} Discards`,
      detail: `Discarded ${discardedNames.join(', ')}`,
      cardDefId: discardedIds[0],
    });
  }

  if (prompt.rewardDraw && prompt.rewardDraw > 0) {
    const drawn = drawCards(next, prompt.faction, prompt.rewardDraw);
    if (drawn > 0) {
      addLog(next, prompt.faction, 'play', `Gozanti Cruiser → drew ${drawn} card.`);
    }
  }
  if (prompt.rewardRepair && prompt.rewardRepair > 0) {
    repairBase(next, prompt.faction, prompt.rewardRepair, 'C-ROC Cruiser');
  }
  if (prompt.triggerYavin4For) {
    triggerYavin4IfActive(next, prompt.triggerYavin4For, discardedNames.length);
  }

  flushPendingPrompts(next);
  next.version++;
  return next;
}

export function resolveExileCards(
  state: StarWarsDeckState,
  cardUids: string[]
): StarWarsDeckState {
  if (state.winner || state.prompt?.type !== 'exile-cards') return state;
  const prompt = state.prompt;
  const uniqueUids = Array.from(new Set(cardUids));
  if (uniqueUids.length > prompt.maxCount) return state;
  // Note: if exactCount is required, allow empty [] as Cancel/Skip (refunding nothing / not triggering reward)
  if (prompt.exactCount !== undefined && uniqueUids.length !== 0 && uniqueUids.length !== prompt.exactCount) {
    return state;
  }

  const next = cloneState(state);
  const player = getPlayer(next, prompt.faction);
  const exiledNames: string[] = [];

  for (const uid of uniqueUids) {
    let removed: CardInstance | undefined;
    if (prompt.fromHand) {
      const hIdx = player.hand.findIndex((c) => c.uid === uid);
      if (hIdx !== -1) {
        [removed] = player.hand.splice(hIdx, 1);
      }
    }
    if (!removed && prompt.fromDiscard) {
      const dIdx = player.discard.findIndex((c) => c.uid === uid);
      if (dIdx !== -1) {
        [removed] = player.discard.splice(dIdx, 1);
      }
    }
    if (!removed) return state;
    exileCard(next, prompt.faction, removed);
    exiledNames.push(getCardDef(removed.defId).name);
  }

  if (exiledNames.length > 0 && prompt.selfCardUidToExile) {
    const selfRemoved = removeCardFromPlayZones(player, prompt.selfCardUidToExile);
    if (selfRemoved) {
      exileCard(next, prompt.faction, selfRemoved);
      exiledNames.unshift(getCardDef(selfRemoved.defId).name);
    }
  }

  next.prompt = null;
  if (exiledNames.length > 0) {
    addLog(next, prompt.faction, 'play', `${player.name} exiles: ${exiledNames.join(', ')}.`);
    if (prompt.drawOnExile && prompt.drawOnExile > 0) {
      const drawn = drawCards(next, prompt.faction, prompt.drawOnExile);
      if (drawn > 0) {
        addLog(
          next,
          prompt.faction,
          'play',
          `Jabba the Hutt → drew ${drawn} card${drawn > 1 ? 's' : ''}!`
        );
      }
    }
  } else {
    // Refund abilityUsed if player cancelled Jabba or Rodian without exiling anything
    if (prompt.sourceCardUid) {
      const src =
        player.inPlay.find((c) => c.uid === prompt.sourceCardUid) ??
        player.capitalShips.find((c) => c.uid === prompt.sourceCardUid);
      if (src) src.abilityUsed = false;
    }
    addLog(next, prompt.faction, 'play', `${player.name} chose not to exile any cards.`);
  }

  flushPendingPrompts(next);
  next.version++;
  return next;
}

export function finishCardAcquisition(
  next: StarWarsDeckState,
  faction: Faction,
  card: CardInstance,
  overrideDest?: 'discard' | 'hand' | 'top-of-deck',
  overrideExileAtEndOfTurn?: boolean,
  isPurchase = true
): string {
  const player = getPlayer(next, faction);
  const def = getCardDef(card.defId);

  if (overrideExileAtEndOfTurn) {
    card.exileAtEndOfTurn = true;
  }

  let destLabel = 'discard';

  const expansionDest = purchaseDestinationExpansion(next, faction, def, isPurchase, overrideDest);

  // Fang Fighter printed ability: "When you purchase this unit, add it to your hand (and draw 1 card if the Force is with you)."
  if (isPurchase && def.effect === 'on-purchase-to-hand-force-draw') {
    player.hand.push(card);
    destLabel = 'hand (Fang Fighter)';
    if (hasForce(next, faction)) {
      const d = drawCards(next, faction, 1);
      if (d > 0) addLog(next, faction, 'buy', `Fang Fighter (Force) → drew 1 card!`);
    }
  } else if (expansionDest) {
    if (expansionDest.zone === 'hand') player.hand.push(card);
    else player.deck.push(card);
    destLabel = expansionDest.label;
  } else if (overrideDest === 'hand') {
    player.hand.push(card);
    destLabel = card.exileAtEndOfTurn ? 'hand (exile EOT)' : 'hand';
  } else if (overrideDest === 'top-of-deck') {
    player.deck.push(card);
    destLabel = 'top of deck';
  } else if (next.turnPool.nextBuyToHand) {
    next.turnPool.nextBuyToHand = false;
    player.hand.push(card);
    destLabel = 'hand';
  } else if (
    isPurchase &&
    def.affiliation === 'neutral' &&
    player.activeBase &&
    getBaseDef(player.activeBase.defId).abilityId === 'jedha-neutral-hand-exile' &&
    !player.activeBase.passiveUsedThisTurn
  ) {
    player.activeBase.passiveUsedThisTurn = true;
    card.exileAtEndOfTurn = true;
    player.hand.push(card);
    destLabel = 'hand (Jedha · exile EOT)';
  } else if (next.turnPool.nextBuyToTop) {
    next.turnPool.nextBuyToTop = false;
    player.deck.push(card);
    destLabel = 'top of deck';
  } else if (
    isPurchase &&
    next.turnPool.purchasedCountThisTurn === 0 &&
    player.activeBase &&
    getBaseDef(player.activeBase.defId).abilityId === 'sullust-first-buy-top' &&
    !player.activeBase.passiveUsedThisTurn
  ) {
    player.activeBase.passiveUsedThisTurn = true;
    player.deck.push(card);
    destLabel = 'top of deck (Sullust)';
  } else {
    player.discard.push(card);
  }

  if (isPurchase) {
    next.turnPool.purchasedCountThisTurn += 1;
  }

  // Quarren Mercenary printed ability: "When you purchase this unit, exile 1 card (up to 2 if Force is with you)."
  if (isPurchase && def.effect === 'on-purchase-exile-1-or-2') {
    const maxExile = hasForce(next, faction) ? 2 : 1;
    queuePrompt(next, {
      type: 'exile-cards',
      faction,
      maxCount: maxExile,
      fromHand: true,
      fromDiscard: true,
      reason: `Quarren Mercenary purchased: Exile up to ${maxExile} card${maxExile > 1 ? 's' : ''} from your hand or discard pile.`,
    });
  }

  // Clone Wars / Mandalorian purchase triggers (Hondo, Swoop Rider, Jar Jar, Super Commando, ...)
  onAcquireExpansion(next, faction, card, def, isPurchase);

  return destLabel;
}

export function resolveFreeAcquire(
  state: StarWarsDeckState,
  cardUid: string | null,
  defer = false
): StarWarsDeckState {
  if (state.winner || state.prompt?.type !== 'free-acquire') return state;
  const prompt = state.prompt;
  const next = cloneState(state);
  const player = getPlayer(next, prompt.faction);

  if (defer && prompt.canDefer) {
    // Keep sourceCard.abilityUsed = false so player can trigger Leia/Tarkin later this turn!
    next.prompt = null;
    flushPendingPrompts(next);
    next.version++;
    return next;
  }

  // Mark source card ability as used (when picking a card or explicitly skipping)
  if (prompt.sourceCardUid) {
    const src =
      player.inPlay.find((c) => c.uid === prompt.sourceCardUid) ??
      player.capitalShips.find((c) => c.uid === prompt.sourceCardUid);
    if (src) src.abilityUsed = true;
  }

  if (cardUid) {
    const idx = next.galaxyRow.findIndex((c) => c.uid === cardUid);
    if (idx === -1) return state;
    const def = getCardDef(next.galaxyRow[idx].defId);
    if (!prompt.allowedAffiliations.includes(def.affiliation)) return state;
    if (prompt.maxCost !== null && def.cost > prompt.maxCost) return state;

    const [acquired] = next.galaxyRow.splice(idx, 1);
    const isPurchase = !prompt.exileAtEndOfTurn; // Tarkin "Add to hand" is not a purchase; Leia/Mon Cala/Corellia are free purchases!
    next.prompt = null;
    const destLabel = finishCardAcquisition(
      next,
      prompt.faction,
      acquired,
      prompt.destination,
      prompt.exileAtEndOfTurn,
      isPurchase
    );
    replenishGalaxyRow(next);
    next.canUndo = false;
    addLog(
      next,
      prompt.faction,
      'buy',
      `${prompt.sourceName}: ${player.name} takes ${def.name} for FREE (→ ${destLabel})!`
    );
  } else {
    next.prompt = null;
    addLog(next, prompt.faction, 'play', `${prompt.sourceName}: skipped free acquisition.`);
  }

  flushPendingPrompts(next);
  next.version++;
  return next;
}

export function resolveCoruscantScry(
  state: StarWarsDeckState,
  keepOnTopUid: string
): StarWarsDeckState {
  if (state.winner || state.prompt?.type !== 'coruscant-scry') return state;
  const prompt = state.prompt;
  const next = cloneState(state);
  const keepCard = prompt.cards.find((c) => c.uid === keepOnTopUid);
  const discardCard = prompt.cards.find((c) => c.uid !== keepOnTopUid);
  if (!keepCard) return state;

  next.galaxyDeck.push(keepCard);
  if (discardCard) {
    next.galaxyDiscard.push(discardCard);
    addLog(
      next,
      prompt.faction,
      'base',
      `Coruscant intel: kept ${getCardDef(keepCard.defId).name} on top, discarded ${getCardDef(discardCard.defId).name}.`
    );
  }
  next.prompt = null;
  flushPendingPrompts(next);
  next.version++;
  return next;
}

export function resolveRevealGalaxyTop(state: StarWarsDeckState): StarWarsDeckState {
  if (state.winner || state.prompt?.type !== 'reveal-galaxy-top') return state;
  const prompt = state.prompt;
  const next = cloneState(state);
  const def = getCardDef(prompt.card.defId);
  const enemy = enemyFaction(next, prompt.faction);
  next.prompt = null;

  if (def.affiliation === 'empire') {
    next.galaxyDeck.push(prompt.card);
    if (prompt.kind === 'scout-trooper') {
      moveForce(next, prompt.faction, 1, `${prompt.sourceName} revealed ${def.name}`);
    } else {
      const drawn = drawCards(next, prompt.faction, 1);
      addLog(
        next,
        prompt.faction,
        'play',
        `${prompt.sourceName} revealed ${def.name} (Empire) → drew ${drawn} card!`
      );
    }
  } else if (def.affiliation === enemy) {
    next.galaxyDiscard.push(prompt.card);
    addLog(
      next,
      prompt.faction,
      'play',
      `${prompt.sourceName} revealed enemy ${def.name} → discarded from Galaxy Deck!`
    );
  } else {
    next.galaxyDeck.push(prompt.card);
    addLog(
      next,
      prompt.faction,
      'play',
      `${prompt.sourceName} revealed neutral ${def.name} → returned to top of Galaxy Deck.`
    );
  }

  flushPendingPrompts(next);
  next.version++;
  return next;
}

export function resolveJerjerrodScry(
  state: StarWarsDeckState,
  swapRowCardUid: string | null
): StarWarsDeckState {
  if (state.winner || state.prompt?.type !== 'jerjerrod-scry') return state;
  const prompt = state.prompt;
  const next = cloneState(state);
  next.prompt = null;

  if (swapRowCardUid && prompt.canSwap) {
    const idx = next.galaxyRow.findIndex((c) => c.uid === swapRowCardUid);
    if (idx === -1) return state;
    const swappedOut = next.galaxyRow[idx];
    next.galaxyRow[idx] = prompt.card;
    next.galaxyDeck.push(swappedOut);
    addLog(
      next,
      prompt.faction,
      'play',
      `Moff Jerjerrod swaps ${getCardDef(swappedOut.defId).name} onto top of Galaxy Deck for ${getCardDef(prompt.card.defId).name}!`
    );
  } else {
    next.galaxyDeck.push(prompt.card);
    addLog(
      next,
      prompt.faction,
      'play',
      `Moff Jerjerrod scouts ${getCardDef(prompt.card.defId).name} and leaves it on top of Galaxy Deck.`
    );
  }

  flushPendingPrompts(next);
  next.version++;
  return next;
}

export function resolvePeekOpponentHand(
  state: StarWarsDeckState,
  placeOnTopUid: string | null
): StarWarsDeckState {
  if (state.winner || state.prompt?.type !== 'peek-opponent-hand') return state;
  const prompt = state.prompt;
  const next = cloneState(state);
  const opp = getOpponent(next, prompt.faction);
  next.prompt = null;

  if (placeOnTopUid && prompt.canPlaceOnTop) {
    const idx = opp.hand.findIndex((c) => c.uid === placeOnTopUid);
    if (idx === -1) return state;
    const [removed] = opp.hand.splice(idx, 1);
    opp.deck.push(removed);
    addLog(
      next,
      prompt.faction,
      'play',
      `${prompt.sourceName} places ${getCardDef(removed.defId).name} from ${opp.name}'s hand on top of their deck!`
    );
  } else {
    addLog(next, prompt.faction, 'play', `${prompt.sourceName} scouts ${opp.name}'s hand.`);
  }

  flushPendingPrompts(next);
  next.version++;
  return next;
}

export function resolveRecoverDiscard(
  state: StarWarsDeckState,
  cardUid: string | null,
  defer = false
): StarWarsDeckState {
  if (state.winner || state.prompt?.type !== 'recover-discard') return state;
  const prompt = state.prompt;
  const next = cloneState(state);
  const player = getPlayer(next, prompt.faction);

  if (defer && prompt.canDefer) {
    next.prompt = null;
    flushPendingPrompts(next);
    next.version++;
    return next;
  }

  if (prompt.sourceCardUid) {
    const src = player.inPlay.find((c) => c.uid === prompt.sourceCardUid);
    if (src) src.abilityUsed = true;
  }

  if (cardUid) {
    const candidates = getRecoverCandidates(player, prompt.filter);
    if (!candidates.some((c) => c.uid === cardUid)) return state;
    const idx = player.discard.findIndex((c) => c.uid === cardUid);
    if (idx === -1) return state;
    const [card] = player.discard.splice(idx, 1);
    resetCardInstance(card);
    player.hand.push(card);
    addLog(
      next,
      prompt.faction,
      'play',
      `${prompt.sourceName} returns ${getCardDef(card.defId).name} from discard to hand!`
    );
  }

  next.prompt = null;
  flushPendingPrompts(next);
  next.version++;
  return next;
}

export function resolveDestroyCapitalShip(
  state: StarWarsDeckState,
  target: { zone: 'opp-play' | 'galaxy-row'; uid: string } | null
): StarWarsDeckState {
  if (state.winner || state.prompt?.type !== 'destroy-capital-ship') return state;
  const prompt = state.prompt;
  const next = cloneState(state);
  const player = getPlayer(next, prompt.faction);
  const opp = getOpponent(next, prompt.faction);

  if (!target) {
    // Cancelled — refund Death Star cost if applicable, keep card ability unused
    if (prompt.resourceCostToRefundOnCancel) {
      next.turnPool.resources += prompt.resourceCostToRefundOnCancel;
    }
    if (prompt.isBaseAbility && player.activeBase) {
      player.activeBase.abilityUsed = false;
    }
    next.prompt = null;
    flushPendingPrompts(next);
    next.version++;
    return next;
  }

  if (target.zone === 'opp-play') {
    if (!prompt.allowOppShips) return state;
    const idx = opp.capitalShips.findIndex((s) => s.uid === target.uid);
    if (idx === -1) return state;
    const [destroyed] = opp.capitalShips.splice(idx, 1);
    resetCardInstance(destroyed);
    opp.discard.push(destroyed);
    addLog(
      next,
      prompt.faction,
      'combat',
      `💥 ${prompt.sourceName} destroys ${getCardDef(destroyed.defId).name}!`
    );
    onCapitalShipDestroyed(next, destroyed);
    pushActionEvent(next, {
      faction: prompt.faction,
      kind: 'attack',
      title: `${prompt.sourceName} Destroys Ship!`,
      detail: `${getCardDef(destroyed.defId).name} destroyed`,
      cardDefId: destroyed.defId,
    });
  } else {
    const idx = next.galaxyRow.findIndex((c) => c.uid === target.uid);
    if (idx === -1) return state;
    const def = getCardDef(next.galaxyRow[idx].defId);
    if (def.type !== 'capital-ship') return state;
    const enemy = enemyFaction(next, prompt.faction);
    if (!prompt.allowAnyGalaxyShips && !(prompt.allowEnemyGalaxyShips && def.affiliation === enemy)) {
      return state;
    }
    const [destroyed] = next.galaxyRow.splice(idx, 1);
    next.galaxyDiscard.push(destroyed);
    onCapitalShipDestroyed(next, destroyed);
    replenishGalaxyRow(next);
    next.canUndo = false;
    addLog(
      next,
      prompt.faction,
      'combat',
      `💥 ${prompt.sourceName} destroys ${def.name} in the Galaxy Row!`
    );
  }

  if (prompt.selfCardUidToExile) {
    const selfRemoved = removeCardFromPlayZones(player, prompt.selfCardUidToExile);
    if (selfRemoved) {
      exileCard(next, prompt.faction, selfRemoved);
    }
  }
  if (prompt.sourceCardUid) {
    const src = player.inPlay.find((c) => c.uid === prompt.sourceCardUid);
    if (src) src.abilityUsed = true;
  }

  next.prompt = null;
  flushPendingPrompts(next);
  next.version++;
  return next;
}

export function resolveChooseDamageTarget(
  state: StarWarsDeckState,
  target: { kind: 'base' } | { kind: 'ship'; uid: string } | null
): StarWarsDeckState {
  if (state.winner || state.prompt?.type !== 'choose-damage-target') return state;
  const prompt = state.prompt;
  const next = cloneState(state);
  const player = getPlayer(next, prompt.faction);
  const opp = getOpponent(next, prompt.faction);

  if (!target) {
    next.prompt = null;
    flushPendingPrompts(next);
    next.version++;
    return next;
  }

  if (target.kind === 'base') {
    if (!opp.activeBase) return state;
    dealDirectDamageToBase(next, prompt.faction, prompt.damage, prompt.sourceName, false);
  } else {
    const idx = opp.capitalShips.findIndex((s) => s.uid === target.uid);
    if (idx === -1) return state;
    const ship = opp.capitalShips[idx];
    const shipDef = getCardDef(ship.defId);
    const shipHp = getShipHp(next, opp.faction, ship);
    ship.damage += prompt.damage;
    if (ship.damage >= shipHp) {
      opp.capitalShips.splice(idx, 1);
      resetCardInstance(ship);
      opp.discard.push(ship);
      onCapitalShipDestroyed(next, ship);
      addLog(
        next,
        prompt.faction,
        'combat',
        `💥 ${prompt.sourceName} deals ${prompt.damage} damage and destroys ${shipDef.name}!`
      );
      pushActionEvent(next, {
        faction: prompt.faction,
        kind: 'attack',
        title: `${prompt.sourceName} Destroys ${shipDef.name}!`,
        detail: `Dealt ${prompt.damage} direct damage`,
        cardDefId: shipDef.id,
      });
    } else {
      addLog(
        next,
        prompt.faction,
        'combat',
        `⚔️ ${prompt.sourceName} deals ${prompt.damage} damage to ${shipDef.name} (${ship.damage}/${shipHp}).`
      );
      pushActionEvent(next, {
        faction: prompt.faction,
        kind: 'attack',
        title: `${prompt.sourceName} Hits ${shipDef.name}`,
        detail: `Dealt ${prompt.damage} direct damage (${ship.damage}/${shipHp})`,
        cardDefId: shipDef.id,
      });
    }
  }

  if (prompt.selfCardUidToExile) {
    const selfRemoved = removeCardFromPlayZones(player, prompt.selfCardUidToExile);
    if (selfRemoved) {
      exileCard(next, prompt.faction, selfRemoved);
    }
  }

  next.prompt = null;
  flushPendingPrompts(next);
  next.version++;
  return next;
}

export function resolveJawaBuyDiscard(
  state: StarWarsDeckState,
  cardUid: string | null
): StarWarsDeckState {
  if (state.winner || state.prompt?.type !== 'jawa-buy-discard') return state;
  const prompt = state.prompt;
  const next = cloneState(state);
  const player = getPlayer(next, prompt.faction);

  if (cardUid) {
    const idx = next.galaxyDiscard.findIndex((c) => c.uid === cardUid);
    if (idx === -1) return state;
    const def = getCardDef(next.galaxyDiscard[idx].defId);
    if (!canSeatBuyAffiliation(next, prompt.faction, def.affiliation)) return state;
    const cost = getEffectivePurchaseCost(next, def.id);
    if (next.turnPool.resources < cost) return state;

    const selfRemoved = removeCardFromPlayZones(player, prompt.selfCardUidToExile);
    if (selfRemoved) {
      exileCard(next, prompt.faction, selfRemoved);
    }
    next.turnPool.resources -= cost;
    usedExpansionDiscounts(next, def);
    const [card] = next.galaxyDiscard.splice(idx, 1);
    next.prompt = null;
    const destLabel = finishCardAcquisition(
      next,
      prompt.faction,
      card,
      prompt.toHand ? 'hand' : undefined,
      false,
      true
    );
    addLog(
      next,
      prompt.faction,
      'buy',
      `${prompt.sourceName ?? 'Jawa Scavenger'} (exiled) purchases ${def.name} from Galaxy Discard (${cost} Res → ${destLabel})!`
    );
  } else {
    next.prompt = null;
  }

  flushPendingPrompts(next);
  next.version++;
  return next;
}

export function resolveExileGalaxyRow(
  state: StarWarsDeckState,
  cardUid: string | null,
  defer = false
): StarWarsDeckState {
  if (state.winner || state.prompt?.type !== 'exile-galaxy-row') return state;
  const prompt = state.prompt;
  const next = cloneState(state);
  const player = getPlayer(next, prompt.faction);

  if (defer && prompt.canDefer) {
    next.prompt = null;
    flushPendingPrompts(next);
    next.version++;
    return next;
  }

  if (prompt.sourceCardUid) {
    const src = player.inPlay.find((c) => c.uid === prompt.sourceCardUid);
    if (src) src.abilityUsed = true;
  }

  if (cardUid) {
    const idx = next.galaxyRow.findIndex((c) => c.uid === cardUid);
    if (idx === -1) return state;
    const [removed] = next.galaxyRow.splice(idx, 1);
    next.galaxyDiscard.push(removed);
    replenishGalaxyRow(next);
    next.canUndo = false;
    addLog(
      next,
      prompt.faction,
      'play',
      `${prompt.sourceName} discards ${getCardDef(removed.defId).name} from the Galaxy Row.`
    );
  }

  next.prompt = null;
  flushPendingPrompts(next);
  next.version++;
  return next;
}

export function resolveTatooineSwap(
  state: StarWarsDeckState,
  swap: { rowCardUid: string; discardCardUid: string } | null
): StarWarsDeckState {
  if (state.winner || state.prompt?.type !== 'tatooine-swap') return state;
  const prompt = state.prompt;
  const next = cloneState(state);

  if (swap) {
    const rIdx = next.galaxyRow.findIndex((c) => c.uid === swap.rowCardUid);
    const dIdx = next.galaxyDiscard.findIndex((c) => c.uid === swap.discardCardUid);
    if (rIdx === -1 || dIdx === -1) return state;
    const dDef = getCardDef(next.galaxyDiscard[dIdx].defId);
    if (dDef.affiliation !== 'rebel') return state;

    const rowCard = next.galaxyRow[rIdx];
    const discardCard = next.galaxyDiscard[dIdx];
    next.galaxyRow[rIdx] = discardCard;
    next.galaxyDiscard[dIdx] = rowCard;
    addLog(
      next,
      prompt.faction,
      'base',
      `Tatooine swaps ${getCardDef(rowCard.defId).name} out for Rebel ${dDef.name}!`
    );
  }

  next.prompt = null;
  flushPendingPrompts(next);
  next.version++;
  return next;
}

// =========================================================================
// PURCHASING
// =========================================================================

export function canPurchaseGalaxyCard(state: StarWarsDeckState, cardUid: string): boolean {
  if (state.winner || state.prompt) return false;
  const card = state.galaxyRow.find((c) => c.uid === cardUid);
  if (!card) return false;
  const def = getCardDef(card.defId);
  if (!canSeatBuyAffiliation(state, state.activeFaction, def.affiliation)) return false;
  return state.turnPool.resources >= getEffectivePurchaseCost(state, card.defId);
}

export function purchaseGalaxyCard(state: StarWarsDeckState, cardUid: string): StarWarsDeckState {
  if (!canPurchaseGalaxyCard(state, cardUid)) return state;
  const next = cloneState(state);
  const faction = next.activeFaction;
  const player = getPlayer(next, faction);
  const idx = next.galaxyRow.findIndex((c) => c.uid === cardUid);
  if (idx === -1) return state;

  const [card] = next.galaxyRow.splice(idx, 1);
  const def = getCardDef(card.defId);
  const cost = getEffectivePurchaseCost(next, card.defId);
  next.turnPool.resources -= cost;
  usedExpansionDiscounts(next, def);

  const destLabel = finishCardAcquisition(next, faction, card, undefined, false, true);

  replenishGalaxyRow(next);
  next.canUndo = false;
  addLog(next, faction, 'buy', `${player.name} purchases ${def.name} (${cost} Res → ${destLabel}).`);
  if (player.isAI) {
    pushActionEvent(next, {
      faction,
      kind: 'buy',
      title: `${player.name} Purchases ${def.name}`,
      detail: `Cost ${cost} Res → ${destLabel}`,
      cardDefId: def.id,
    });
  }
  next.version++;
  return next;
}

export function canPurchaseOuterRimPilot(state: StarWarsDeckState): boolean {
  if (state.winner || state.prompt) return false;
  const top = state.outerRimPilots[state.outerRimPilots.length - 1];
  if (!top) return false;
  return state.turnPool.resources >= getEffectivePurchaseCost(state, top.defId);
}

export function purchaseOuterRimPilot(state: StarWarsDeckState): StarWarsDeckState {
  if (!canPurchaseOuterRimPilot(state)) return state;
  const next = cloneState(state);
  const faction = next.activeFaction;
  const player = getPlayer(next, faction);
  const card = next.outerRimPilots.pop();
  if (!card) return state;

  const pilotDef = getCardDef(card.defId);
  const cost = getEffectivePurchaseCost(next, card.defId);
  next.turnPool.resources -= cost;
  usedExpansionDiscounts(next, pilotDef);
  const destLabel = finishCardAcquisition(next, faction, card, undefined, false, true);

  addLog(next, faction, 'buy', `${player.name} purchases Outer Rim Pilot (${cost} Res → ${destLabel}).`);
  next.version++;
  return next;
}

// =========================================================================
// COMBAT & GALAXY ROW TARGETING
// =========================================================================

export function getReadyUnitAttack(state: StarWarsDeckState, isTargetGalaxyRow: boolean): number {
  const player = getPlayer(state, state.activeFaction);
  const unitSum = player.inPlay
    .filter((c) => !c.attacked)
    .reduce((sum, c) => sum + getEffectiveCardAttack(state, c, isTargetGalaxyRow), 0);
  const shipSum = player.capitalShips
    .filter((c) => !c.attacked)
    .reduce((sum, c) => sum + getEffectiveCardAttack(state, c, isTargetGalaxyRow), 0);
  return unitSum + shipSum + state.turnPool.bonusAttack;
}

export function getReadyTotalAttack(state: StarWarsDeckState): number {
  return getReadyUnitAttack(state, false);
}

export function isOrdMantellNeutralBountyReady(state: StarWarsDeckState): boolean {
  const player = getPlayer(state, state.activeFaction);
  return Boolean(
    player.activeBase &&
      getBaseDef(player.activeBase.defId).abilityId === 'ord-mantell-neutral-bounty' &&
      !player.activeBase.passiveUsedThisTurn
  );
}

export function canTargetGalaxyCardAffiliation(state: StarWarsDeckState, def: CardDef): boolean {
  // Capital Ships in the Galaxy Row do NOT have a target value and cannot be bounty hunted/sabotaged!
  if (def.type === 'capital-ship') return false;
  if (isEnemyAffiliation(state, state.activeFaction, def.affiliation)) return true;
  if (def.affiliation === 'neutral') {
    return (
      isNeutralRowTargetOpen(state) ||
      getSpecialNeutralAttackers(state).length > 0
    );
  }
  return false;
}

/** Neutral row cards are targetable by everyone (optional rule or Ord Mantell). */
export function isNeutralRowTargetOpen(state: StarWarsDeckState): boolean {
  return state.settings.allowAttackNeutral || isOrdMantellNeutralBountyReady(state);
}

/** Ready Assassin Droids / Koska Reeves that may attack a neutral unit in the galaxy row. */
export function getSpecialNeutralAttackers(state: StarWarsDeckState): CardInstance[] {
  const player = getPlayer(state, state.activeFaction);
  return player.inPlay.filter((c) => {
    if (c.attacked) return false;
    const e = getCardDef(c.defId).effect;
    return e === 'assassin-neutral-attack' || e === 'koska-neutral-attack';
  });
}

/**
 * Legal attacker set for a neutral row unit that is only targetable through Assassin Droid / Koska Reeves:
 * Assassin Droid lets other units join; Koska Reeves attacks alone.
 */
function isLegalSpecialNeutralSet(state: StarWarsDeckState, attackerUids: string[]): boolean {
  const player = getPlayer(state, state.activeFaction);
  const effects = attackerUids.map((uid) => {
    const c = player.inPlay.find((u) => u.uid === uid) ?? player.capitalShips.find((u) => u.uid === uid);
    return c ? getCardDef(c.defId).effect : null;
  });
  if (effects.includes('assassin-neutral-attack')) return true;
  return attackerUids.length === 1 && effects[0] === 'koska-neutral-attack';
}

function selectSpecialNeutralAttackers(
  state: StarWarsDeckState,
  targetVal: number
): { unitUids: string[]; useBonusAttack: boolean } | null {
  const specials = getSpecialNeutralAttackers(state);
  const bonus = state.turnPool.bonusAttack;
  // Koska alone (no bonus attack joins her attack)
  for (const k of specials) {
    if (getCardDef(k.defId).effect !== 'koska-neutral-attack') continue;
    if (getEffectiveCardAttack(state, k, true) >= targetVal) return { unitUids: [k.uid], useBonusAttack: false };
  }
  const droid = specials.find((c) => getCardDef(c.defId).effect === 'assassin-neutral-attack');
  if (!droid) return null;
  const player = getPlayer(state, state.activeFaction);
  const others = [...player.inPlay, ...player.capitalShips]
    .filter((c) => !c.attacked && c.uid !== droid.uid && getEffectiveCardAttack(state, c, true) > 0)
    .sort((a, b) => getEffectiveCardAttack(state, b, true) - getEffectiveCardAttack(state, a, true));
  const uids = [droid.uid];
  let sum = getEffectiveCardAttack(state, droid, true);
  for (const c of others) {
    if (sum >= targetVal) break;
    uids.push(c.uid);
    sum += getEffectiveCardAttack(state, c, true);
  }
  if (sum >= targetVal) return { unitUids: uids, useBonusAttack: false };
  if (sum + bonus >= targetVal) return { unitUids: uids, useBonusAttack: true };
  return null;
}

export function canAttackGalaxyCard(
  state: StarWarsDeckState,
  targetUid: string,
  attackerUids?: string[]
): boolean {
  if (state.winner || state.prompt) return false;
  const target = state.galaxyRow.find((c) => c.uid === targetUid);
  if (!target) return false;
  const def = getCardDef(target.defId);
  if (!canTargetGalaxyCardAffiliation(state, def)) return false;

  const targetVal = def.targetValue ?? def.cost;
  const player = getPlayer(state, state.activeFaction);

  const needsSpecial = def.affiliation === 'neutral' && !isNeutralRowTargetOpen(state);
  if (needsSpecial) {
    if (!attackerUids || attackerUids.length === 0) {
      return selectSpecialNeutralAttackers(state, targetVal) !== null;
    }
    if (!isLegalSpecialNeutralSet(state, attackerUids)) return false;
    const soloKoska = attackerUids.length === 1 && getCardDef(
      (player.inPlay.find((c) => c.uid === attackerUids[0]) ?? { defId: 'neu-outer-rim-pilot' }).defId
    ).effect === 'koska-neutral-attack';
    let total = 0;
    for (const uid of attackerUids) {
      const attacker =
        player.inPlay.find((c) => c.uid === uid && !c.attacked) ??
        player.capitalShips.find((c) => c.uid === uid && !c.attacked);
      if (!attacker) return false;
      total += getEffectiveCardAttack(state, attacker, true);
    }
    return total + (soloKoska ? 0 : state.turnPool.bonusAttack) >= targetVal;
  }

  if (attackerUids && attackerUids.length > 0) {
    let total = 0;
    for (const uid of attackerUids) {
      const attacker =
        player.inPlay.find((c) => c.uid === uid && !c.attacked) ??
        player.capitalShips.find((c) => c.uid === uid && !c.attacked);
      if (!attacker) return false;
      total += getEffectiveCardAttack(state, attacker, true);
    }
    return total + state.turnPool.bonusAttack >= targetVal;
  }

  return getReadyUnitAttack(state, true) >= targetVal;
}

function isBountyTriggerUnit(def: CardDef): boolean {
  return (
    def.effect === 'on-defeat-row-draw-1' ||
    def.effect === 'on-defeat-row-opp-discard-1' ||
    def.effect === 'on-defeat-row-force-1' ||
    def.effect === 'on-defeat-row-res-2' ||
    def.effect === 'on-defeat-row-exile-1'
  );
}

export function selectMinimalAttackersForRow(
  state: StarWarsDeckState,
  targetVal: number
): { unitUids: string[]; useBonusAttack: boolean } | null {
  const player = getPlayer(state, state.activeFaction);
  const readyAttackers = [...player.inPlay, ...player.capitalShips]
    .filter((c) => !c.attacked && getEffectiveCardAttack(state, c, true) > 0)
    .sort((a, b) => {
      const aTrig = isBountyTriggerUnit(getCardDef(a.defId)) ? 1 : 0;
      const bTrig = isBountyTriggerUnit(getCardDef(b.defId)) ? 1 : 0;
      if (bTrig !== aTrig) return bTrig - aTrig;
      return getEffectiveCardAttack(state, a, true) - getEffectiveCardAttack(state, b, true);
    });

  let bestUids: string[] | null = null;
  let bestScore = -Infinity;
  let bestUseBonus = false;
  let visits = 0;

  const search = (index: number, currentUids: string[], currentSum: number, triggerCount: number) => {
    if (visits > 2500) return;
    visits++;
    if (currentSum >= targetVal) {
      // Strongly prefer including bounty-trigger units, then minimal overshoot, then fewer attackers
      const score = triggerCount * 50 - (currentSum - targetVal) * 4 - currentUids.length;
      if (score > bestScore) {
        bestScore = score;
        bestUids = [...currentUids];
        bestUseBonus = false;
      }
      return;
    }
    if (currentSum + state.turnPool.bonusAttack >= targetVal && state.turnPool.bonusAttack > 0) {
      const totalWithBonus = currentSum + state.turnPool.bonusAttack;
      const score = triggerCount * 50 - (totalWithBonus - targetVal) * 4 - currentUids.length - 0.5;
      if (score > bestScore) {
        bestScore = score;
        bestUids = [...currentUids];
        bestUseBonus = true;
      }
    }
    if (index >= readyAttackers.length || currentUids.length >= 6) return;
    const u = readyAttackers[index];
    const atk = getEffectiveCardAttack(state, u, true);
    const trig = isBountyTriggerUnit(getCardDef(u.defId)) ? 1 : 0;
    search(index + 1, [...currentUids, u.uid], currentSum + atk, triggerCount + trig);
    search(index + 1, currentUids, currentSum, triggerCount);
  };

  search(0, [], 0, 0);
  if (bestUids) {
    return { unitUids: bestUids, useBonusAttack: bestUseBonus };
  }

  const allUids = readyAttackers.map((u) => u.uid);
  const allSum = readyAttackers.reduce((s, u) => s + getEffectiveCardAttack(state, u, true), 0);
  if (allSum + state.turnPool.bonusAttack >= targetVal) {
    return { unitUids: allUids, useBonusAttack: allSum < targetVal };
  }
  return null;
}

/**
 * Selects the minimal subset of ready attackers (Units + Capital Ships) needed to destroy
 * a single enemy Capital Ship (minimizing wasted overkill since excess damage never spills over).
 * If total ready attack is less than targetHp, commits all ready attackers to maximize chip damage.
 */
export function selectMinimalAttackersForTarget(
  state: StarWarsDeckState,
  targetHp: number
): { attackerUids: string[]; useBonusAttack: boolean; totalAttack: number } | null {
  const player = getPlayer(state, state.activeFaction);
  const readyAttackers = [...player.inPlay, ...player.capitalShips]
    .filter((c) => !c.attacked && getEffectiveCardAttack(state, c, false) > 0)
    .sort((a, b) => getEffectiveCardAttack(state, a, false) - getEffectiveCardAttack(state, b, false));

  const bonus = state.turnPool.bonusAttack;
  const attacks = readyAttackers.map((c) => getEffectiveCardAttack(state, c, false));
  const allSum = attacks.reduce((s, v) => s + v, 0);
  if (allSum + bonus <= 0) return null;

  // Cannot destroy in one strike: commit all ready attackers + bonus to deal maximum chip damage
  if (allSum + bonus < targetHp) {
    return {
      attackerUids: readyAttackers.map((c) => c.uid),
      useBonusAttack: bonus > 0,
      totalAttack: allSum + bonus,
    };
  }

  const suffixSum = new Array<number>(attacks.length + 1).fill(0);
  for (let i = attacks.length - 1; i >= 0; i--) {
    suffixSum[i] = suffixSum[i + 1] + attacks[i];
  }

  let bestUids: string[] | null = null;
  let bestUseBonus = false;
  let bestTotal = 0;
  let bestScore = -Infinity;
  let visits = 0;

  const search = (index: number, currentUids: string[], currentSum: number) => {
    if (visits > 2500) return;
    visits++;

    if (currentSum >= targetHp) {
      const overshoot = currentSum - targetHp;
      const score = -overshoot * 10 - currentUids.length;
      if (score > bestScore) {
        bestScore = score;
        bestUids = [...currentUids];
        bestUseBonus = false;
        bestTotal = currentSum;
      }
      return;
    }

    if (bonus > 0 && currentSum + bonus >= targetHp) {
      const overshoot = currentSum + bonus - targetHp;
      const score = -overshoot * 10 - currentUids.length - 0.5;
      if (score > bestScore) {
        bestScore = score;
        bestUids = [...currentUids];
        bestUseBonus = true;
        bestTotal = currentSum + bonus;
      }
    }

    if (index >= readyAttackers.length || currentUids.length >= 8) return;
    if (currentSum + suffixSum[index] + bonus < targetHp) return;

    const card = readyAttackers[index];
    search(index + 1, [...currentUids, card.uid], currentSum + attacks[index]);
    search(index + 1, currentUids, currentSum);
  };

  search(0, [], 0);
  if (bestUids !== null) {
    return { attackerUids: bestUids, useBonusAttack: bestUseBonus, totalAttack: bestTotal };
  }

  return {
    attackerUids: readyAttackers.map((c) => c.uid),
    useBonusAttack: allSum < targetHp && bonus > 0,
    totalAttack: allSum + (allSum < targetHp ? bonus : 0),
  };
}

export function attackGalaxyCard(
  state: StarWarsDeckState,
  targetUid: string,
  explicitAttackerUids?: string[]
): StarWarsDeckState {
  if (!canAttackGalaxyCard(state, targetUid, explicitAttackerUids)) return state;
  const next = cloneState(state);
  const faction = next.activeFaction;
  const player = getPlayer(next, faction);
  const targetIdx = next.galaxyRow.findIndex((c) => c.uid === targetUid);
  if (targetIdx === -1) return state;

  const targetCard = next.galaxyRow[targetIdx];
  const targetDef = getCardDef(targetCard.defId);
  const targetVal = targetDef.targetValue ?? targetDef.cost;

  let chosenUids: string[];
  let useBonus = false;
  const specialNeutral = targetDef.affiliation === 'neutral' && !isNeutralRowTargetOpen(next);

  if (specialNeutral && (!explicitAttackerUids || explicitAttackerUids.length === 0)) {
    const auto = selectSpecialNeutralAttackers(next, targetVal);
    if (!auto) return state;
    chosenUids = auto.unitUids;
    useBonus = auto.useBonusAttack;
  } else if (explicitAttackerUids && explicitAttackerUids.length > 0) {
    chosenUids = explicitAttackerUids;
    const sum = chosenUids.reduce((acc, uid) => {
      const attacker =
        player.inPlay.find((c) => c.uid === uid && !c.attacked) ??
        player.capitalShips.find((c) => c.uid === uid && !c.attacked);
      return acc + (attacker ? getEffectiveCardAttack(next, attacker, true) : 0);
    }, 0);
    if (sum < targetVal) {
      if (sum + next.turnPool.bonusAttack < targetVal) return state;
      useBonus = true;
    }
  } else {
    const auto = selectMinimalAttackersForRow(next, targetVal);
    if (!auto) return state;
    chosenUids = auto.unitUids;
    useBonus = auto.useBonusAttack;
  }

  const committedUnits: CardInstance[] = [];
  const committedDefIds: string[] = [];
  for (const uid of chosenUids) {
    const unit = player.inPlay.find((c) => c.uid === uid);
    if (unit) {
      unit.attacked = true;
      committedUnits.push(unit);
      committedDefIds.push(unit.defId);
      continue;
    }
    const ship = player.capitalShips.find((c) => c.uid === uid);
    if (ship) {
      ship.attacked = true;
      committedDefIds.push(ship.defId);
    }
  }
  if (useBonus) {
    next.turnPool.bonusAttack = 0;
  }

  // Remove defeated card & replenish Galaxy Row
  next.galaxyRow.splice(targetIdx, 1);
  next.galaxyDiscard.push(targetCard);
  replenishGalaxyRow(next);
  next.canUndo = false;

  const isOrdMantellHit =
    targetDef.affiliation === 'neutral' && isOrdMantellNeutralBountyReady(next);
  if (isOrdMantellHit && player.activeBase) {
    player.activeBase.passiveUsedThisTurn = true;
  }

  const myFaction = seatFaction(next, faction);
  const verb = myFaction === 'empire' ? 'Bounty Hunts' : myFaction === 'rebel' ? 'Sabotages' : 'Defeats';
  const reward = targetDef.reward;
  // Assassin Droid / Koska Reeves: "If you defeat that unit, gain Resources equal to its cost."
  const specialBounty =
    targetDef.affiliation === 'neutral' &&
    !isOrdMantellHit &&
    committedUnits.some((u) => {
      const e = getCardDef(u.defId).effect;
      return e === 'assassin-neutral-attack' || e === 'koska-neutral-attack';
    });
  const rewardSummary = isOrdMantellHit
    ? `Ord Mantell: +${targetDef.cost} Res`
    : specialBounty
    ? `+${targetDef.cost} Res`
    : reward?.summary ?? (targetDef.affiliation === 'neutral' ? `+${Math.max(1, Math.floor(targetDef.cost / 2))} Res` : 'Cleared');

  addLog(
    next,
    faction,
    'combat',
    `🎯 ${player.name} ${verb} ${targetDef.name} (Target ${targetVal}) → ${rewardSummary}.`
  );
  pushActionEvent(next, {
    faction,
    kind: 'attack',
    title: `${player.name} ${verb} ${targetDef.name}`,
    detail: `Reward: ${rewardSummary}`,
    cardDefId: targetDef.id,
    attackerCardDefIds: committedDefIds,
    targetCardDefId: targetDef.id,
    damageDealt: targetVal,
    targetHpBefore: targetVal,
    targetHpAfter: 0,
    targetMaxHp: targetVal,
    targetDestroyed: true,
  });

  // Grant printed reward (or Ord Mantell / optional neutral reward)
  if (isOrdMantellHit || specialBounty) {
    next.turnPool.resources += targetDef.cost;
  } else if (reward) {
    if (reward.resources) next.turnPool.resources += reward.resources;
    if (reward.force) moveForce(next, faction, reward.force, `${targetDef.name} reward`);
    if (reward.draw) drawCards(next, faction, reward.draw);
    if (reward.repair) repairBase(next, faction, reward.repair, `${targetDef.name} reward`);
    if (reward.exileUpTo && reward.exileUpTo > 0) {
      queuePrompt(next, {
        type: 'exile-cards',
        faction,
        maxCount: reward.exileUpTo,
        fromHand: true,
        fromDiscard: true,
        reason: `${targetDef.name} reward: Exile up to ${reward.exileUpTo} card${reward.exileUpTo > 1 ? 's' : ''} from your hand or discard pile.`,
      });
    }
    if (reward.exileExactly && reward.exileExactly > 0) {
      const available = player.hand.length + player.discard.length;
      const count = Math.min(reward.exileExactly, available);
      if (count > 0) {
        queuePrompt(next, {
          type: 'exile-cards',
          faction,
          maxCount: count,
          exactCount: count,
          fromHand: true,
          fromDiscard: true,
          reason: `${targetDef.name} reward: Exile ${count} card${count > 1 ? 's' : ''} from your hand or discard pile (rewards are optional).`,
        });
      }
    }
    if (reward.freeFactionPurchase) {
      queuePrompt(next, {
        type: 'free-acquire',
        faction,
        allowedAffiliations: [myFaction],
        destination: 'discard',
        maxCost: null,
        sourceName: `${targetDef.name} Reward`,
        reason: `${targetDef.name} reward: Purchase a ${factionPlural(myFaction)} card from the galaxy row for free!`,
      });
    }
  } else if (targetDef.affiliation === 'neutral') {
    next.turnPool.resources += Math.max(1, Math.floor(targetDef.cost / 2));
  }

  // Unit-specific "When <this unit> defeats a target in the galaxy row" triggers
  for (const unit of committedUnits) {
    const uDef = getCardDef(unit.defId);
    switch (uDef.effect) {
      case 'on-defeat-row-draw-1': {
        const d = drawCards(next, faction, 1);
        if (d > 0) addLog(next, faction, 'play', `${uDef.name} defeats a target → drew 1 card!`);
        break;
      }
      case 'on-defeat-row-opp-discard-1':
        forceOpponentDiscard(next, faction, 1, false, 'Cassian Andor');
        break;
      case 'on-defeat-row-force-1':
        moveForce(next, faction, 1, 'Bossk bounty');
        break;
      case 'on-defeat-row-res-2':
        next.turnPool.resources += 2;
        addLog(next, faction, 'play', `Dengar defeats a target → +2 Resources!`);
        break;
      case 'on-defeat-row-exile-1':
        queuePrompt(next, {
          type: 'exile-cards',
          faction,
          maxCount: 1,
          fromHand: true,
          fromDiscard: true,
          reason: 'IG-88 defeated a target: Exile up to 1 card from your hand or discard pile.',
        });
        break;
      default:
        break;
    }
  }

  // Clone Wars / Mandalorian defeat triggers (Grievous, Latts Razzi, The Mandalorian, Nevarro)
  onRowTargetDefeatedExpansion(next, faction, targetDef, committedUnits);
  // Vulture Droid: after it attacks, it must be exiled
  afterAttackExpansion(next, faction, chosenUids);

  flushPendingPrompts(next);
  next.version++;
  return next;
}

export function attackOpponent(
  state: StarWarsDeckState,
  explicitAttackerUids?: string[],
  targetShipUid?: string
): StarWarsDeckState {
  if (state.winner || state.prompt) return state;
  const next = cloneState(state);
  const faction = next.activeFaction;
  const player = getPlayer(next, faction);
  const opp = getOpponent(next, faction);

  if (!opp.activeBase && opp.capitalShips.length === 0) return state;

  // Official FFG Rule: While any enemy Capital Ship is in play, an attack MUST target
  // one single enemy Capital Ship, and excess damage NEVER spills over to another ship or the Base!
  if (opp.capitalShips.length > 0) {
    const shipIdx = targetShipUid
      ? opp.capitalShips.findIndex((s) => s.uid === targetShipUid)
      : 0;
    const resolvedIdx = shipIdx !== -1 ? shipIdx : 0;
    const targetShip = opp.capitalShips[resolvedIdx];
    const shipDef = getCardDef(targetShip.defId);
    const shipHp = getShipHp(next, opp.faction, targetShip);
    const neededHp = Math.max(1, shipHp - targetShip.damage);

    let totalAttack = 0;
    const committedNames: string[] = [];
    const committedDefIds: string[] = [];

    if (explicitAttackerUids && explicitAttackerUids.length > 0) {
      for (const uid of explicitAttackerUids) {
        const card =
          player.inPlay.find((c) => c.uid === uid && !c.attacked) ??
          player.capitalShips.find((c) => c.uid === uid && !c.attacked);
        if (!card) return state;
        const atk = getEffectiveCardAttack(next, card, false);
        card.attacked = true;
        totalAttack += atk;
        committedNames.push(getCardDef(card.defId).name);
        committedDefIds.push(card.defId);
      }
      if (totalAttack < neededHp && next.turnPool.bonusAttack > 0) {
        totalAttack += next.turnPool.bonusAttack;
        next.turnPool.bonusAttack = 0;
      }
    } else {
      const auto = selectMinimalAttackersForTarget(next, neededHp);
      if (!auto) return state;
      for (const uid of auto.attackerUids) {
        const card =
          player.inPlay.find((c) => c.uid === uid && !c.attacked) ??
          player.capitalShips.find((c) => c.uid === uid && !c.attacked);
        if (card) {
          card.attacked = true;
          totalAttack += getEffectiveCardAttack(next, card, false);
          committedNames.push(getCardDef(card.defId).name);
          committedDefIds.push(card.defId);
        }
      }
      if (auto.useBonusAttack && next.turnPool.bonusAttack > 0) {
        totalAttack += next.turnPool.bonusAttack;
        next.turnPool.bonusAttack = 0;
      }
    }

    if (totalAttack <= 0) return state;

    const sourceSummary =
      committedNames.length === 0
        ? 'Bonus Attack'
        : committedNames.length <= 2
        ? committedNames.join(' + ')
        : `${committedNames.length} attackers`;

    const hpBefore = Math.max(0, shipHp - targetShip.damage);
    targetShip.damage += totalAttack;
    if (targetShip.damage >= shipHp) {
      opp.capitalShips.splice(resolvedIdx, 1);
      resetCardInstance(targetShip);
      opp.discard.push(targetShip);
      onCapitalShipDestroyed(next, targetShip);
      addLog(
        next,
        faction,
        'combat',
        `💥 ${player.name} destroys ${shipDef.name} (${totalAttack} atk from ${sourceSummary}; no spillover)!`
      );
      pushActionEvent(next, {
        faction,
        kind: 'attack',
        title: `${shipDef.name} Destroyed!`,
        detail: `${sourceSummary} dealt ${totalAttack} attack (no spillover)`,
        cardDefId: shipDef.id,
        attackerCardDefIds: committedDefIds,
        targetCardDefId: shipDef.id,
        damageDealt: totalAttack,
        targetHpBefore: hpBefore,
        targetHpAfter: 0,
        targetMaxHp: shipHp,
        targetDestroyed: true,
      });
    } else {
      const hpAfter = Math.max(0, shipHp - targetShip.damage);
      addLog(
        next,
        faction,
        'combat',
        `⚔️ ${player.name} deals ${totalAttack} damage to ${shipDef.name} (${targetShip.damage}/${shipHp}).`
      );
      pushActionEvent(next, {
        faction,
        kind: 'attack',
        title: `Strike on ${shipDef.name}`,
        detail: `${sourceSummary} dealt ${totalAttack} damage (${hpAfter}/${shipHp} HP left)`,
        cardDefId: shipDef.id,
        attackerCardDefIds: committedDefIds,
        targetCardDefId: shipDef.id,
        damageDealt: totalAttack,
        targetHpBefore: hpBefore,
        targetHpAfter: hpAfter,
        targetMaxHp: shipHp,
        targetDestroyed: false,
      });
    }

    afterAttackExpansion(next, faction, committedUidsOf(player, committedDefIds, state));
    flushPendingPrompts(next);
    next.version++;
    return next;
  }

  // 0 enemy Capital Ships in play -> attack the opponent's Active Base directly
  if (!opp.activeBase) return state;

  let totalAttack = 0;
  const committedNames: string[] = [];
  const committedDefIds: string[] = [];

  if (explicitAttackerUids && explicitAttackerUids.length > 0) {
    for (const uid of explicitAttackerUids) {
      const card =
        player.inPlay.find((c) => c.uid === uid && !c.attacked) ??
        player.capitalShips.find((c) => c.uid === uid && !c.attacked);
      if (!card) return state;
      const atk = getEffectiveCardAttack(next, card, false);
      card.attacked = true;
      totalAttack += atk;
      committedNames.push(getCardDef(card.defId).name);
      committedDefIds.push(card.defId);
    }
    if (next.turnPool.bonusAttack > 0) {
      totalAttack += next.turnPool.bonusAttack;
      next.turnPool.bonusAttack = 0;
    }
  } else {
    for (const unit of player.inPlay) {
      if (!unit.attacked) {
        const atk = getEffectiveCardAttack(next, unit, false);
        if (atk > 0) {
          unit.attacked = true;
          totalAttack += atk;
          committedNames.push(getCardDef(unit.defId).name);
          committedDefIds.push(unit.defId);
        }
      }
    }
    for (const ship of player.capitalShips) {
      if (!ship.attacked) {
        const atk = getEffectiveCardAttack(next, ship, false);
        if (atk > 0) {
          ship.attacked = true;
          totalAttack += atk;
          committedNames.push(getCardDef(ship.defId).name);
          committedDefIds.push(ship.defId);
        }
      }
    }
    if (next.turnPool.bonusAttack > 0) {
      totalAttack += next.turnPool.bonusAttack;
      next.turnPool.bonusAttack = 0;
    }
  }

  if (totalAttack <= 0) return state;

  const sourceSummary =
    committedNames.length === 0
      ? 'Bonus Attack'
      : committedNames.length <= 2
      ? committedNames.join(' + ')
      : `${committedNames.length} attackers`;

  const oppBaseBefore = opp.activeBase ? getBaseDef(opp.activeBase.defId) : null;
  const baseHpBefore =
    oppBaseBefore && opp.activeBase ? Math.max(0, oppBaseBefore.hp - opp.activeBase.damage) : 0;
  const shieldUsedBefore = next.turnPool.hothShieldUsedThisTurn;
  dealDirectDamageToBase(next, faction, totalAttack, sourceSummary, true);
  const shieldBlocked = Math.max(0, next.turnPool.hothShieldUsedThisTurn - shieldUsedBefore);
  if (oppBaseBefore) {
    const destroyed = opp.activeBase === null;
    const baseHpAfter =
      destroyed || !opp.activeBase ? 0 : Math.max(0, oppBaseBefore.hp - opp.activeBase.damage);
    const isPluralSummary = sourceSummary.includes(' + ') || /\battackers$/.test(sourceSummary);
    pushActionEvent(next, {
      faction,
      kind: 'attack',
      title: destroyed ? `${oppBaseBefore.name} Destroyed!` : `Assault on ${oppBaseBefore.name}`,
      detail: `${sourceSummary} ${isPluralSummary ? 'attack' : 'attacks'} for ${totalAttack}${shieldBlocked > 0 ? ` (Hoth Shield blocked ${shieldBlocked})` : ''} → ${baseHpAfter}/${oppBaseBefore.hp} HP`,
      baseDefId: oppBaseBefore.id,
      attackerCardDefIds: committedDefIds,
      targetBaseDefId: oppBaseBefore.id,
      damageDealt: Math.max(0, totalAttack - shieldBlocked),
      shieldBlocked,
      targetHpBefore: baseHpBefore,
      targetHpAfter: baseHpAfter,
      targetMaxHp: oppBaseBefore.hp,
      targetDestroyed: destroyed,
    });
  }

  afterAttackExpansion(next, faction, committedUidsOf(player, committedDefIds, state));
  flushPendingPrompts(next);
  next.version++;
  return next;
}

/** Cards that attacked during this action (attacked now, not attacked before). */
function committedUidsOf(player: PlayerState, _ids: string[], before: StarWarsDeckState): string[] {
  const prev = getPlayer(before, player.faction);
  const wasAttacked = new Set(
    [...prev.inPlay, ...prev.capitalShips].filter((c) => c.attacked).map((c) => c.uid)
  );
  return [...player.inPlay, ...player.capitalShips]
    .filter((c) => c.attacked && !wasAttacked.has(c.uid))
    .map((c) => c.uid);
}

export function endTurn(state: StarWarsDeckState): StarWarsDeckState {
  if (state.winner || state.prompt) return state;
  const next = cloneState(state);
  const faction = next.activeFaction;
  const player = getPlayer(next, faction);

  // Exile any temporary end-of-turn cards (Grand Moff Tarkin / Jedha) across all zones
  const exiledEotNames: string[] = [];
  const filterEot = (list: CardInstance[]): CardInstance[] => {
    const kept: CardInstance[] = [];
    for (const c of list) {
      if (c.exileAtEndOfTurn) {
        c.exileAtEndOfTurn = false;
        c.attacked = false;
        c.abilityUsed = false;
        c.bonusAttack = 0;
        c.damage = 0;
        exileCard(next, faction, c);
        exiledEotNames.push(getCardDef(c.defId).name);
      } else {
        kept.push(c);
      }
    }
    return kept;
  };

  player.hand = filterEot(player.hand);
  player.inPlay = filterEot(player.inPlay);
  player.capitalShips = filterEot(player.capitalShips);
  player.discard = filterEot(player.discard);
  player.deck = filterEot(player.deck);

  if (exiledEotNames.length > 0) {
    addLog(
      next,
      faction,
      'play',
      `End of turn: Exiled temporary card${exiledEotNames.length > 1 ? 's' : ''}: ${exiledEotNames.join(', ')}.`
    );
  }

  // Move remaining hand and played units to discard (Capital Ships remain in play!)
  for (const c of player.hand) {
    resetCardInstance(c);
    player.discard.push(c);
  }
  for (const c of player.inPlay) {
    resetCardInstance(c);
    player.discard.push(c);
  }
  player.hand = [];
  player.inPlay = [];

  // Mygeeto keeps unspent resources
  onEndTurnExpansion(next, faction);

  // Draw fresh hand of 5 cards
  drawCards(next, faction, HAND_SIZE);

  // Advance to next player's turn
  next.activeFaction = otherFaction(faction);
  next.turn += 1;
  beginTurn(next);
  next.version++;
  return next;
}
