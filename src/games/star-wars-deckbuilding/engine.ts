import { createSeededRng, generateCryptoSeed, stepMulberry32 } from '../../hub/random';
import { distinctNames, listNames } from '../../hub/words';
import {
  getBaseDef,
  getBasePoolIds,
  getCardDef,
  getGalaxyDeckTemplateIds,
  getStarterDeckIds,
  otherFaction,
} from './data';
import type {
  CardDef,
  CardInstance,
  CardReward,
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
  const step = stepMulberry32(state.rngState);
  state.rngState = step.state;
  return step.value;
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

/*
 * The log and the events name the seats with tokens, because "you" is somebody else on every device (see tell.ts).
 * They speak in the past tense, where "you" and a name take the same verb.
 */
export const who = (seat: Faction): string => `{${seat}}`;
export const whose = (seat: Faction): string => `{${seat}'s}`;

const many = (n: number, one: string): string => `${n} ${one}${n === 1 ? '' : 's'}`;
export const cardsWord = (n: number): string => many(n, 'card');
export const resourcesWord = (n: number): string => many(n, 'resource');

/** "Boba Fett and 2 Stormtroopers" */
export function nameList(names: readonly string[]): string {
  const plural = (name: string) => (/[^aeiou]y$/.test(name) ? `${name.slice(0, -1)}ies` : /(s|Craft)$/.test(name) ? name : `${name}s`);
  return listNames([...new Set(names)].map((name) => {
    const n = names.filter((other) => other === name).length;
    return n === 1 ? name : `${n} ${plural(name)}`;
  }));
}

/** What a card gives when it is played: "2 attack, 1 Force". */
export function givesWords(def: CardDef): string {
  return [def.attack > 0 && `${def.attack} attack`, def.resources > 0 && resourcesWord(def.resources), def.force > 0 && `${def.force} Force`]
    .filter(Boolean)
    .join(', ');
}

/** What an attack on a row card brings: "3 resources and 2 Force". */
export function rewardWords(reward: CardReward): string {
  return listNames([
    reward.resources ? resourcesWord(reward.resources) : '',
    reward.force ? `${reward.force} Force` : '',
    reward.draw ? `draw ${cardsWord(reward.draw)}` : '',
    reward.repair ? `repair ${reward.repair}` : '',
    reward.exileUpTo ? `exile ${reward.exileUpTo > 1 ? 'up to ' : ''}${cardsWord(reward.exileUpTo)}` : '',
    reward.exileExactly ? `exile ${cardsWord(reward.exileExactly)}` : '',
    reward.freeFactionPurchase ? 'a free card from the row' : '',
  ].filter(Boolean));
}

/** A clause after "and" in a sentence: "gives 3 resources" or "lets you exile 1 card". */
export function rewardPhrase(reward: CardReward): string {
  const gives = listNames([
    reward.resources ? resourcesWord(reward.resources) : '',
    reward.force ? `${reward.force} Force` : '',
    reward.freeFactionPurchase ? 'a free card from the row' : '',
  ].filter(Boolean));
  const acts = listNames([
    reward.draw ? `draw ${cardsWord(reward.draw)}` : '',
    reward.repair ? `repair ${reward.repair}` : '',
    reward.exileUpTo ? `exile ${reward.exileUpTo > 1 ? 'up to ' : ''}${cardsWord(reward.exileUpTo)}` : '',
    reward.exileExactly ? `exile ${cardsWord(reward.exileExactly)}` : '',
  ].filter(Boolean));
  if (gives && acts) return `gives ${gives} and lets you ${acts}`;
  return acts ? `lets you ${acts}` : `gives ${gives}`;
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
  if (state.recentEvents.length > 24) {
    state.recentEvents.splice(0, state.recentEvents.length - 24);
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

/** Nothing left to exile, or fewer cards than must go: a question that nobody can answer would stop the match. */
function stillAsks(state: StarWarsDeckState, prompt: PendingPrompt): PendingPrompt | null {
  const { hand, discard } = getPlayer(state, prompt.faction);
  if (prompt.type === 'exile-cards') {
    return (prompt.fromHand ? hand.length : 0) + (prompt.fromDiscard ? discard.length : 0) > 0 ? prompt : null;
  }
  if (prompt.type === 'discard-from-hand' && prompt.count > hand.length) {
    return hand.length > 0 ? { ...prompt, count: hand.length } : null;
  }
  return prompt;
}

export function flushPendingPrompts(state: StarWarsDeckState): void {
  if (state.winner) return;
  if (state.prompt) state.prompt = stillAsks(state, state.prompt);
  while (!state.prompt && state.pendingStartPrompts.length > 0) {
    state.prompt = stillAsks(state, state.pendingStartPrompts.shift()!);
  }
}

export function moveForce(
  state: StarWarsDeckState,
  faction: Faction,
  amount: number,
  sourceLabel: string
): void {
  if (amount <= 0) return;
  const delta = faction === 'empire' ? -amount : amount;
  const before = state.forceTrack;
  const after = Math.max(-3, Math.min(3, before + delta));
  if (after === before) return;
  const had = hasForce(state, faction);
  state.forceTrack = after;
  const now = after === 0 ? ' It is in the middle now.' : !had && hasForce(state, faction) ? ` The Force is with ${who(faction)} now.` : '';
  addLog(state, faction, 'force', `${sourceLabel} moved the Force ${many(Math.abs(after - before), 'step')} toward ${who(faction)}.${now}`);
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

/** Draws, and tells it. */
export function drawAndTell(state: StarWarsDeckState, faction: Faction, amount: number, source: string): void {
  const drawn = drawCards(state, faction, amount);
  if (drawn > 0) addLog(state, faction, 'play', `${who(faction)} drew ${cardsWord(drawn)} (${source}).`);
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

/** The first new card takes the place that has just become free, so that no other card moves. */
export function replenishGalaxyRow(state: StarWarsDeckState, slot = GALAXY_ROW_SIZE): void {
  let place = slot;
  while (state.galaxyRow.length < GALAXY_ROW_SIZE) {
    if (state.galaxyDeck.length === 0) {
      if (state.galaxyDiscard.length === 0) break;
      state.galaxyDeck = shuffle(state.galaxyDiscard, () => nextStateRandom(state));
      state.galaxyDiscard = [];
      addLog(state, 'system', 'system', 'The galaxy discard pile was shuffled into a new galaxy deck.');
    }
    const nextCard = state.galaxyDeck.pop();
    if (!nextCard) break;
    state.galaxyRow.splice(place, 0, nextCard);
    place = GALAXY_ROW_SIZE;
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
      `${sourceLabel} repaired ${healed} damage on ${whose(faction)} base ${baseDef.name}: ${baseDef.hp - player.activeBase.damage} of ${baseDef.hp} hit points.`
    );
  }
  return healed;
}

/** Who or what hits a base. `label` is for the log, the ids are for the pictures in the scene. */
export interface HitSource {
  label: string;
  cardDefIds?: string[];
  baseDefId?: string;
}

/** What the shield of Hoth still stops this turn, from any source. */
export function shieldLeft(state: StarWarsDeckState, baseDefId: string): number {
  if (getBaseDef(baseDefId).abilityId !== 'hoth-shield') return 0;
  return Math.max(0, 2 - (state.turnPool.hothShieldUsedThisTurn ?? 0));
}

export function hitBase(
  state: StarWarsDeckState,
  attackerFaction: Faction,
  rawDamage: number,
  source: HitSource,
  isCombatAttack: boolean
): void {
  if (rawDamage <= 0 || state.winner) return;
  const opp = getOpponent(state, attackerFaction);
  if (!opp.activeBase) return;
  const baseDef = getBaseDef(opp.activeBase.defId);
  const owner = whose(opp.faction);

  const blocked = Math.min(shieldLeft(state, baseDef.id), rawDamage);
  const damage = rawDamage - blocked;
  if (blocked > 0) {
    state.turnPool.hothShieldUsedThisTurn = (state.turnPool.hothShieldUsedThisTurn ?? 0) + blocked;
    addLog(state, opp.faction, 'base', `The shield of ${baseDef.name} stopped ${blocked} damage.`);
  }
  if (isCombatAttack) {
    state.turnPool.baseAttackedThisTurn = true;
  }

  const before = Math.max(0, baseDef.hp - opp.activeBase.damage);
  opp.activeBase.damage += damage;
  const left = Math.max(0, baseDef.hp - opp.activeBase.damage);
  const destroyed = left === 0;
  if (damage > 0) {
    addLog(
      state,
      attackerFaction,
      'combat',
      isCombatAttack
        ? `${who(attackerFaction)} hit ${owner} base ${baseDef.name} for ${damage}: ${left} left (${source.label}).`
        : `${source.label} hit ${owner} base ${baseDef.name} for ${damage}: ${left} left.`
    );
  }
  if (destroyed) opp.destroyedBaseIds.push(baseDef.id);
  const { basesToWin } = state.settings;
  const lost = opp.destroyedBaseIds.length;

  pushActionEvent(state, {
    faction: attackerFaction,
    kind: source.baseDefId ? 'base-trigger' : 'attack',
    title: destroyed ? `${owner} base ${baseDef.name} was destroyed` : `${isCombatAttack ? who(attackerFaction) : source.label} hit ${owner} base ${baseDef.name}`,
    detail: destroyed
      ? `That is ${lost} of ${basesToWin}`
      : `${damage} damage, ${left} of ${baseDef.hp} hit points left${blocked > 0 ? `. The shield stopped ${blocked}` : ''}`,
    baseDefId: source.baseDefId ?? baseDef.id,
    attackerCardDefIds: source.cardDefIds,
    attackerBaseDefId: source.baseDefId,
    targetBaseDefId: baseDef.id,
    damageDealt: damage,
    shieldBlocked: blocked,
    targetHpBefore: before,
    targetHpAfter: left,
    targetMaxHp: baseDef.hp,
    targetDestroyed: destroyed,
    basesLost: destroyed ? lost : undefined,
  });

  if (destroyed) {
    onBaseDestroyedExpansion(state, opp.faction, opp.activeBase);
    opp.activeBase = null;
    // What was put off for this base must not hit the next one.
    opp.pendingYavin4FromDiscard = 0;
    addLog(state, attackerFaction, 'base', `${owner} base ${baseDef.name} was destroyed: ${lost} of ${basesToWin}.`);
    if (lost >= basesToWin) {
      state.winner = attackerFaction;
      state.winReason = `${who(attackerFaction)} destroyed ${lost} bases`;
      state.prompt = null;
      state.pendingStartPrompts = [];
      addLog(state, attackerFaction, 'system', `${state.winReason}, and that won the game.`);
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
      hitBase(state, activeFaction, 2, { label: 'Yavin 4', baseDefId: player.activeBase.defId }, false);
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
    addLog(state, activeFaction, 'play', `${who(opp.faction)} had no card in hand to discard (${sourceName}).`);
    return;
  }

  // Random only when the card says so (Rebel Commando with the Force). The computer picks at once.
  if (random || opp.isAI) {
    const chosen: CardInstance[] = random
      ? Array.from({ length: actualCount }, () => opp.hand.splice(Math.floor(nextStateRandom(state) * opp.hand.length), 1)[0])
      : [...opp.hand].sort((a, b) => aiDiscardPriority(b.defId) - aiDiscardPriority(a.defId)).slice(0, actualCount);
    opp.hand = opp.hand.filter((c) => !chosen.includes(c));
    for (const card of chosen) {
      resetCardInstance(card);
      opp.discard.push(card);
    }
    state.canUndo = false;
    tellDiscard(state, opp.faction, chosen, random ? `${sourceName}, at random` : sourceName);
    triggerYavin4IfActive(state, activeFaction, chosen.length);
    return;
  }

  // The question can come at once if both see their own cards at the same time.
  const activePlayer = getPlayer(state, activeFaction);
  if (activePlayer.isAI || state.settings.ownScreens) {
    queuePrompt(state, {
      type: 'discard-from-hand',
      faction: opp.faction,
      count: actualCount,
      reason: `${sourceName}: choose ${cardsWord(actualCount)} from your hand to discard.`,
      sourceName,
      triggerYavin4For: activeFaction,
    });
    return;
  }

  // Two people share this device: the opponent chooses when it is in their hands again.
  opp.pendingDiscardNextTurn += actualCount;
  opp.pendingDiscardFrom = [...(opp.pendingDiscardFrom ?? []), sourceName];
  if (
    opp.activeBase &&
    activePlayer.activeBase &&
    getBaseDef(activePlayer.activeBase.defId).abilityId === 'yavin4-discard-dmg'
  ) {
    opp.pendingYavin4FromDiscard += actualCount;
  }
  addLog(state, activeFaction, 'play', `${who(opp.faction)} must discard ${cardsWord(actualCount)} at the start of the next turn (${sourceName}).`);
}

function tellDiscard(state: StarWarsDeckState, faction: Faction, cards: CardInstance[], source?: string): void {
  if (cards.length === 0) return;
  const told = `${who(faction)} discarded ${nameList(cards.map((c) => getCardDef(c.defId).name))}`;
  addLog(state, faction, 'play', `${told}${source ? ` (${source})` : ''}.`);
  pushActionEvent(state, {
    faction,
    kind: 'discard',
    title: told,
    detail: source ? `Because of ${source}` : '',
    cardDefId: cards[0].defId,
  });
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
  if (!settings.ownScreens) delete settings.ownScreens;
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

  // The other player starts with the Force all the way on their side.
  state.activeFaction = firstSeat;
  state.forceTrack = firstSeat === 'empire' ? 3 : -3;
  addLog(
    state,
    'system',
    'system',
    `${who(firstSeat)} got the first turn, and the Force started with ${who(otherFaction(firstSeat))}. Destroy ${settings.basesToWin} bases to win.`
  );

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
  const givers: string[] = [];
  for (const ship of player.capitalShips) {
    ship.attacked = false;
    ship.abilityUsed = false;
    ship.bonusAttack = 0;
    const def = getCardDef(ship.defId);
    if (def.resources > 0) {
      state.turnPool.resources += def.resources;
      givers.push(def.name);
    }
  }
  if (givers.length > 0) {
    addLog(state, faction, 'play', `${nameList(givers)} gave ${who(faction)} ${resourcesWord(state.turnPool.resources)}.`);
  }

  if (player.activeBase) {
    player.activeBase.abilityUsed = false;
    player.activeBase.passiveUsedThisTurn = false;
  }

  // Max Force start-of-turn +1 Resource bonus
  if (hasMaxForce(state, faction)) {
    state.turnPool.resources += 1;
    addLog(state, faction, 'force', `The Force was all the way with ${who(faction)}: 1 extra resource.`);
  }

  // 1. If Base was destroyed, must choose a new Base first
  if (!player.activeBase && player.availableBaseIds.length > 0) {
    state.pendingStartPrompts.push({
      type: 'choose-base',
      faction,
      reason: 'Your base was destroyed. Choose your next one.',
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
    const sourceName = listNames([...new Set(player.pendingDiscardFrom ?? [])]) || undefined;
    player.pendingDiscardNextTurn = 0;
    player.pendingYavin4FromDiscard = 0;
    delete player.pendingDiscardFrom;
    if (count > 0) {
      state.pendingStartPrompts.push({
        type: 'discard-from-hand',
        faction,
        count,
        reason: `${sourceName ? `${sourceName}: choose` : 'Choose'} ${cardsWord(count)} from your hand to discard.`,
        sourceName,
        triggerYavin4For: yavin4For,
      });
    }
  }

  flushPendingPrompts(state);
  state.turnBegan = state.nextLogId;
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
  addLog(next, faction, 'base', `${who(faction)} chose a new base: ${baseDef.name} with ${baseDef.hp} hit points.`);
  pushActionEvent(next, {
    faction,
    kind: 'base-trigger',
    title: `${who(faction)} chose a new base: ${baseDef.name}`,
    detail: baseDef.abilityText,
    baseDefId: baseDef.id,
  });

  // Trigger "When revealed" & start-of-turn abilities on newly deployed Base
  switch (baseDef.abilityId) {
    case 'reveal-force-4':
      moveForce(next, faction, 4, baseDef.name);
      break;
    case 'reveal-exile-3':
      next.pendingStartPrompts.unshift({
        type: 'exile-cards',
        faction,
        maxCount: 3,
        fromHand: true,
        fromDiscard: true,
        reason: `${baseDef.name}: exile up to 3 cards from your hand or discard pile.`,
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
        reason: 'Mon Cala: take a Rebel or neutral card from the galaxy row into your hand, for free.',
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
        reason: 'Corellia: take an Empire or neutral card from the galaxy row into your hand, for free.',
      });
      break;
    case 'rodia-reveal-purge': {
      const enemy = enemyFaction(next, faction);
      const enemyCards = next.galaxyRow.filter((c) => getCardDef(c.defId).affiliation === enemy);
      const count = enemyCards.length;
      if (count > 0) {
        hitBase(next, faction, count, { label: 'Rodia', baseDefId: baseDef.id }, false);
        next.galaxyRow = next.galaxyRow.filter((c) => getCardDef(c.defId).affiliation !== enemy);
        for (const c of enemyCards) {
          next.galaxyDiscard.push(c);
        }
        replenishGalaxyRow(next);
        addLog(next, faction, 'base', `Rodia discarded ${many(count, 'enemy card')} from the galaxy row.`);
      } else {
        addLog(next, faction, 'base', 'Rodia found no enemy card in the galaxy row.');
      }
      break;
    }
    case 'tatooine-reveal-swap':
      next.turnPool.resources += 1;
      addLog(next, faction, 'base', `Tatooine gave ${who(faction)} 1 resource.`);
      next.pendingStartPrompts.unshift({
        type: 'tatooine-swap',
        faction,
        reason: 'Tatooine gave you 1 resource. You may also swap a card in the galaxy row with a Rebel card from the galaxy discard pile.',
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
      ? 'Princess Leia: take a Rebel card from the galaxy row for free. The Force is with you, so it goes on top of your deck.'
      : 'Princess Leia: take a Rebel card from the galaxy row for free. It goes to your discard pile.',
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
    reason: 'Grand Moff Tarkin: take an Empire card from the galaxy row into your hand. It leaves the game at the end of your turn.',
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
    addLog(state, faction, 'play', `${def.name}: the galaxy deck was empty.`);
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

  const gives = givesWords(def);
  const isShip = def.type === 'capital-ship';
  addLog(
    next,
    faction,
    'play',
    `${who(faction)} played ${def.name}${gives ? `: ${gives}` : ''}${isShip ? `, a ship with ${def.hp} hit points` : ''}.`
  );
  pushActionEvent(next, {
    faction,
    kind: 'play',
    title: `${who(faction)} played ${def.name}`,
    detail: isShip ? `A ship with ${def.hp} hit points. It stays in play` : gives || def.abilityText,
    cardDefId: def.id,
  });

  // Base passive: Ring of Kafrene / Bespin — first Neutral card played each turn → draw 1 card
  if (
    def.affiliation === 'neutral' &&
    player.activeBase &&
    getBaseDef(player.activeBase.defId).abilityId === 'neutral-play-draw-1' &&
    !player.activeBase.passiveUsedThisTurn
  ) {
    player.activeBase.passiveUsedThisTurn = true;
    drawAndTell(next, faction, 1, `${getBaseDef(player.activeBase.defId).name}, for the first neutral card`);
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
        reason: 'AT-AT: take a Trooper from your discard pile into your hand.',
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
        reason: "Jabba's Sail Barge: take a Bounty Hunter from your discard pile into your hand.",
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
        reason: 'Millennium Falcon: take a unique unit from your discard pile into your hand.',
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
        drawAndTell(next, faction, 1, def.name);
      }
      break;

    case 'if-opp-ship-draw-1':
      if (opp.capitalShips.length > 0) {
        card.abilityUsed = true;
        drawAndTell(next, faction, 1, def.name);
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
        drawAndTell(next, faction, 1, def.name);
      }
      break;
    }

    case 'krennic-draw': {
      card.abilityUsed = true;
      const isDeathStar = player.activeBase?.defId === 'base-death-star';
      drawAndTell(next, faction, isDeathStar ? 2 : 1, `${def.name}${isDeathStar ? ' with the Death Star' : ''}`);
      break;
    }

    case 'if-force-draw-1':
      if (hasForce(next, faction)) {
        card.abilityUsed = true;
        drawAndTell(next, faction, 1, `${def.name} with the Force`);
      }
      break;

    case 'if-force-repair-3':
      if (hasForce(next, faction)) {
        card.abilityUsed = true;
        repairBase(next, faction, 3, def.name);
      }
      break;

    case 'chewie-unique-draw': {
      const otherUnique = player.inPlay.some(
        (c) => c.uid !== card.uid && getCardDef(c.defId).unique
      );
      if (otherUnique) {
        card.abilityUsed = true;
        drawAndTell(next, faction, 1, def.name);
      }
      break;
    }

    case 'han-falcon-draw': {
      card.abilityUsed = true;
      const hasFalcon = player.inPlay.some((c) => c.defId === 'reb-falcon');
      drawAndTell(next, faction, hasFalcon ? 2 : 1, `${def.name}${hasFalcon ? ' with the Millennium Falcon' : ''}`);
      break;
    }

    case 'lando-draw-force-discard': {
      drawAndTell(next, faction, 1, def.name);
      if (hasForce(next, faction)) {
        card.abilityUsed = true;
        forceOpponentDiscard(next, faction, 1, false, def.name);
      }
      break;
    }

    case 'next-buy-to-top':
      next.turnPool.nextBuyToTop = true;
      addLog(next, faction, 'play', `${def.name}: the next card bought this turn goes on top of the deck.`);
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

  flushPendingPrompts(next);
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
        label: `${resourcesWord(def.choiceResources ?? 1)} or repair ${def.choiceRepair ?? 2}`,
      };
    }

    case 'leia-free-rebel':
      return {
        hasAbility: true,
        canUse: !state.prompt,
        label: 'Take a Rebel card for free',
      };

    case 'tarkin-borrow-empire':
      return {
        hasAbility: true,
        canUse: !state.prompt,
        label: 'Take an Empire card for this turn',
      };

    case 'discard-galaxy-row':
      return {
        hasAbility: true,
        canUse: !state.prompt && state.galaxyRow.length > 0,
        label: 'Discard a card from the row',
      };

    case 'at-at-recover-trooper': {
      const count = getRecoverCandidates(player, 'trooper').length;
      return {
        hasAbility: true,
        canUse: !state.prompt && count > 0,
        label: 'Take a Trooper back',
        reason: count === 0 ? 'No Trooper in your discard pile' : undefined,
      };
    }

    case 'sail-barge-recover-bh': {
      const count = getRecoverCandidates(player, 'bounty-hunter').length;
      return {
        hasAbility: true,
        canUse: !state.prompt && count > 0,
        label: 'Take a Bounty Hunter back',
        reason: count === 0 ? 'No Bounty Hunter in your discard pile' : undefined,
      };
    }

    case 'falcon-recover-unique': {
      const count = getRecoverCandidates(player, 'unique-unit').length;
      return {
        hasAbility: true,
        canUse: !state.prompt && count > 0,
        label: 'Take a unique unit back',
        reason: count === 0 ? 'No unique unit in your discard pile' : undefined,
      };
    }

    case 'if-force-destroy-ship': {
      const okForce = hasForce(state, faction);
      const hasShip = opp.capitalShips.length > 0;
      return {
        hasAbility: true,
        canUse: !state.prompt && okForce && hasShip,
        label: 'Destroy a ship',
        reason: !okForce ? 'Only while the Force is with you' : !hasShip ? 'No enemy ship in play' : undefined,
      };
    }

    case 'jabba-exile-draw': {
      const hasHand = player.hand.length > 0;
      const drawCount = hasForce(state, faction) ? 2 : 1;
      return {
        hasAbility: true,
        canUse: !state.prompt && hasHand,
        label: `Exile 1 card, draw ${drawCount}`,
        reason: !hasHand ? 'Your hand is empty' : undefined,
      };
    }

    case 'gozanti-discard-draw': {
      const hasHand = player.hand.length > 0;
      return {
        hasAbility: true,
        canUse: !state.prompt && hasHand,
        label: 'Discard 1 card, draw 1',
        reason: !hasHand ? 'Your hand is empty' : undefined,
      };
    }

    case 'croc-discard-repair': {
      const hasHand = player.hand.length > 0;
      return {
        hasAbility: true,
        canUse: !state.prompt && hasHand,
        label: 'Discard 1 card, repair 3',
        reason: !hasHand ? 'Your hand is empty' : undefined,
      };
    }

    case 'rodian-exile-1': {
      const hasTarget = player.hand.length + player.discard.length > 0;
      return {
        hasAbility: true,
        canUse: !state.prompt && hasTarget,
        label: 'Exile 1 card',
        reason: !hasTarget ? 'Your hand and discard pile are empty' : undefined,
      };
    }

    case 'exile-self-for-force-1':
      return {
        hasAbility: true,
        canUse: !state.prompt,
        label: 'Exile it for 1 Force',
      };

    case 'exile-self-deal-2': {
      const hasTarget = opp.activeBase !== null || opp.capitalShips.length > 0;
      return {
        hasAbility: true,
        canUse: !state.prompt && hasTarget,
        label: 'Exile it for 2 damage',
        reason: !hasTarget ? 'Nothing to hit' : undefined,
      };
    }

    case 'exile-self-repair-4': {
      const damaged = Boolean(player.activeBase && player.activeBase.damage > 0);
      return {
        hasAbility: true,
        canUse: !state.prompt && damaged,
        label: 'Exile it to repair 4',
        reason: !damaged ? 'Your base has no damage' : undefined,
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
        label: 'Exile it to buy a discarded card',
        reason: !eligible ? 'Nothing in the galaxy discard pile that you can pay' : undefined,
      };
    }

    case 'exile-self-exile-1': {
      const hasTarget = player.hand.length + player.discard.length > 0;
      return {
        hasAbility: true,
        canUse: !state.prompt && hasTarget,
        label: 'Exile it and 1 more card',
        reason: !hasTarget ? 'Your hand and discard pile are empty' : undefined,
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
        label: 'Exile it to destroy a ship',
        reason: !hasShipTarget ? 'No enemy ship in play or in the row' : undefined,
      };
    }

    case 'if-ship-draw-1': {
      const ok = player.capitalShips.length > 0;
      return {
        hasAbility: true,
        canUse: !state.prompt && ok,
        label: 'Draw 1 card',
        reason: !ok ? 'Only while you have a ship in play' : undefined,
      };
    }

    case 'if-opp-ship-draw-1': {
      const ok = opp.capitalShips.length > 0;
      return {
        hasAbility: true,
        canUse: !state.prompt && ok,
        label: 'Draw 1 card',
        reason: !ok ? 'Only while your opponent has a ship in play' : undefined,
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
        label: 'Draw 1 card',
        reason: !ok ? 'Needs another Trooper or Vehicle in play' : undefined,
      };
    }

    case 'if-force-draw-1': {
      const ok = hasForce(state, faction);
      return {
        hasAbility: true,
        canUse: !state.prompt && ok,
        label: 'Draw 1 card',
        reason: !ok ? 'Only while the Force is with you' : undefined,
      };
    }

    case 'if-force-repair-3': {
      const okForce = hasForce(state, faction);
      const damaged = Boolean(player.activeBase && player.activeBase.damage > 0);
      return {
        hasAbility: true,
        canUse: !state.prompt && okForce && damaged,
        label: 'Repair 3',
        reason: !okForce ? 'Only while the Force is with you' : !damaged ? 'Your base has no damage' : undefined,
      };
    }

    case 'chewie-unique-draw': {
      const ok = player.inPlay.some((c) => c.uid !== card.uid && getCardDef(c.defId).unique);
      return {
        hasAbility: true,
        canUse: !state.prompt && ok,
        label: 'Draw 1 card',
        reason: !ok ? 'Needs another unique unit in play' : undefined,
      };
    }

    case 'lando-draw-force-discard': {
      const ok = hasForce(state, faction);
      return {
        hasAbility: true,
        canUse: !state.prompt && ok,
        label: 'Opponent discards 1 card',
        reason: !ok ? 'Only while the Force is with you' : undefined,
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
        reason: 'AT-AT: take a Trooper from your discard pile into your hand.',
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
        reason: "Jabba's Sail Barge: take a Bounty Hunter from your discard pile into your hand.",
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
        reason: 'Millennium Falcon: take a unique unit from your discard pile into your hand.',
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
        reason: `Jabba the Hutt: exile 1 card from your hand to draw ${cardsWord(drawCount)}.`,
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
        reason: 'Gozanti Cruiser: discard 1 card from your hand to draw 1 card.',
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
        reason: 'C-ROC Cruiser: discard 1 card from your hand to repair 3 damage on your base.',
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
        reason: `${def.name}: you may exile 1 card from your hand or discard pile.`,
      });
      break;

    case 'exile-self-for-force-1': {
      const removed = removeCardFromPlayZones(player, card.uid);
      if (removed) {
        exileCard(next, faction, removed);
        addLog(next, faction, 'play', `${who(faction)} exiled ${def.name}.`);
        moveForce(next, faction, 1, def.name);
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
        addLog(next, faction, 'play', `${who(faction)} exiled ${def.name}.`);
        repairBase(next, faction, 4, def.name);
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
        reason: 'Kel Dor Mystic: exile it together with 1 card from your hand or discard pile.',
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
      drawAndTell(next, faction, 1, def.name);
      break;
    }

    case 'if-force-repair-3':
      card.abilityUsed = true;
      repairBase(next, faction, 3, def.name);
      break;

    case 'lando-draw-force-discard':
      card.abilityUsed = true;
      forceOpponentDiscard(next, faction, 1, false, def.name);
      break;

    default:
      if (!activateExpansionAbility(next, faction, card, def)) return state;
      break;
  }

  flushPendingPrompts(next);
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
      label: 'Destroy a ship for 4 resources',
      reason: !canAfford
        ? 'You have less than 4 resources'
        : !hasShipTarget
        ? 'No enemy ship in play, and no ship in the row'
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
      sourceName: 'Death Star',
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
    addLog(next, faction, 'play', `${who(faction)} took ${amount} attack (${cardName}).`);
  } else if (choice === 'resource') {
    next.turnPool.resources += amount;
    addLog(next, faction, 'play', `${who(faction)} took ${resourcesWord(amount)} (${cardName}).`);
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
    addLog(next, prompt.faction, 'play', `${who(prompt.faction)} took ${resourcesWord(prompt.resourcesAmount)} (${prompt.cardName}).`);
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
    const kept = `${who(prompt.faction)} kept all cards`;
    if (prompt.kind === 'b-wing') {
      const sourcePlayer = getPlayer(next, prompt.sourceFaction);
      const card = sourcePlayer.inPlay.find((c) => c.uid === prompt.cardUid);
      if (card) {
        card.bonusAttack += 2;
      } else {
        next.turnPool.bonusAttack += 2;
      }
      addLog(next, prompt.faction, 'play', `${kept}, so ${prompt.cardName} got 2 more attack.`);
    } else {
      addLog(next, prompt.faction, 'play', `${kept} (${prompt.cardName}).`);
      moveForce(next, prompt.sourceFaction, 1, prompt.cardName);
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
  const discarded: CardInstance[] = [];

  for (const uid of uniqueUids) {
    const idx = player.hand.findIndex((c) => c.uid === uid);
    if (idx === -1) return state;
    const [removed] = player.hand.splice(idx, 1);
    resetCardInstance(removed);
    player.discard.push(removed);
    discarded.push(removed);
  }

  next.prompt = null;
  tellDiscard(next, prompt.faction, discarded, prompt.sourceName);

  if (prompt.rewardDraw && prompt.rewardDraw > 0) {
    drawAndTell(next, prompt.faction, prompt.rewardDraw, 'Gozanti Cruiser');
  }
  if (prompt.rewardRepair && prompt.rewardRepair > 0) {
    repairBase(next, prompt.faction, prompt.rewardRepair, 'C-ROC Cruiser');
  }
  if (prompt.triggerYavin4For) {
    triggerYavin4IfActive(next, prompt.triggerYavin4For, discarded.length);
    // A discard that was put off can cost the player on turn a base.
    if (prompt.faction === next.activeFaction && !player.activeBase && player.availableBaseIds.length > 0) {
      next.pendingStartPrompts.push({ type: 'choose-base', faction: prompt.faction, reason: 'Your base was destroyed. Choose your next one.' });
    }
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
    addLog(next, prompt.faction, 'play', `${who(prompt.faction)} exiled ${nameList(exiledNames)}.`);
    if (prompt.drawOnExile && prompt.drawOnExile > 0) {
      drawAndTell(next, prompt.faction, prompt.drawOnExile, 'Jabba the Hutt');
    }
  } else {
    // Refund abilityUsed if player cancelled Jabba or Rodian without exiling anything
    if (prompt.sourceCardUid) {
      const src =
        player.inPlay.find((c) => c.uid === prompt.sourceCardUid) ??
        player.capitalShips.find((c) => c.uid === prompt.sourceCardUid);
      if (src) src.abilityUsed = false;
    }
    addLog(next, prompt.faction, 'play', `${who(prompt.faction)} exiled nothing.`);
  }

  flushPendingPrompts(next);
  next.version++;
  return next;
}

/** Puts a new card where it belongs, and returns the words for it: nothing for the usual place, the discard pile. */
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

  const toHand = ', straight into the hand';
  const toDeck = ', on top of the deck';
  let where = '';

  const expansionDest = purchaseDestinationExpansion(next, faction, def, isPurchase, overrideDest);

  // Fang Fighter printed ability: "When you purchase this unit, add it to your hand (and draw 1 card if the Force is with you)."
  if (isPurchase && def.effect === 'on-purchase-to-hand-force-draw') {
    player.hand.push(card);
    where = toHand;
    if (hasForce(next, faction)) drawAndTell(next, faction, 1, `${def.name} with the Force`);
  } else if (expansionDest) {
    if (expansionDest === 'hand') player.hand.push(card);
    else player.deck.push(card);
    where = expansionDest === 'hand' ? toHand : toDeck;
  } else if (overrideDest === 'hand') {
    player.hand.push(card);
    where = card.exileAtEndOfTurn ? ', for this turn only' : toHand;
  } else if (overrideDest === 'top-of-deck') {
    player.deck.push(card);
    where = toDeck;
  } else if (next.turnPool.nextBuyToHand) {
    next.turnPool.nextBuyToHand = false;
    player.hand.push(card);
    where = toHand;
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
    where = ', for this turn only (Jedha)';
  } else if (next.turnPool.nextBuyToTop) {
    next.turnPool.nextBuyToTop = false;
    player.deck.push(card);
    where = toDeck;
  } else if (
    isPurchase &&
    next.turnPool.purchasedCountThisTurn === 0 &&
    player.activeBase &&
    getBaseDef(player.activeBase.defId).abilityId === 'sullust-first-buy-top' &&
    !player.activeBase.passiveUsedThisTurn
  ) {
    player.activeBase.passiveUsedThisTurn = true;
    player.deck.push(card);
    where = `${toDeck} (Sullust)`;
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
      reason: `Quarren Mercenary: you may exile ${maxExile > 1 ? 'up to 2 cards' : '1 card'} from your hand or discard pile.`,
    });
  }

  // Clone Wars / Mandalorian purchase triggers (Hondo, Swoop Rider, Jar Jar, Super Commando, ...)
  onAcquireExpansion(next, faction, card, def, isPurchase);

  return where;
}

/** Everybody hears about a new card, not only when the computer gets it. */
export function tellNewCard(state: StarWarsDeckState, faction: Faction, def: CardDef, did: string, how: string): void {
  addLog(state, faction, 'buy', `${who(faction)} ${did} ${def.name} ${how}.`);
  pushActionEvent(state, {
    faction,
    kind: 'buy',
    title: `${who(faction)} ${did} ${def.name}`,
    detail: how.charAt(0).toUpperCase() + how.slice(1),
    cardDefId: def.id,
  });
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
    const where = finishCardAcquisition(
      next,
      prompt.faction,
      acquired,
      prompt.destination,
      prompt.exileAtEndOfTurn,
      isPurchase
    );
    replenishGalaxyRow(next, idx);
    next.canUndo = false;
    tellNewCard(next, prompt.faction, def, 'took', `for free${where} (${prompt.sourceName})`);
  } else {
    next.prompt = null;
    addLog(next, prompt.faction, 'play', `${who(prompt.faction)} took no card (${prompt.sourceName}).`);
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
      `${who(prompt.faction)} looked at 2 cards of the galaxy deck and discarded ${getCardDef(discardCard.defId).name} (Coruscant).`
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
  addLog(next, prompt.faction, 'play', `${prompt.sourceName} showed the top card of the galaxy deck: ${def.name}.`);

  if (def.affiliation === 'empire') {
    next.galaxyDeck.push(prompt.card);
    if (prompt.kind === 'scout-trooper') {
      moveForce(next, prompt.faction, 1, prompt.sourceName);
    } else {
      drawAndTell(next, prompt.faction, 1, prompt.sourceName);
    }
  } else if (def.affiliation === enemy) {
    next.galaxyDiscard.push(prompt.card);
    addLog(next, prompt.faction, 'play', `${def.name} went to the galaxy discard pile.`);
  } else {
    next.galaxyDeck.push(prompt.card);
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
      `Moff Jerjerrod swapped ${getCardDef(swappedOut.defId).name} in the row for ${getCardDef(prompt.card.defId).name} from the galaxy deck.`
    );
  } else {
    next.galaxyDeck.push(prompt.card);
    addLog(
      next,
      prompt.faction,
      'play',
      `${who(prompt.faction)} looked at the top card of the galaxy deck (Moff Jerjerrod).`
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
      `${prompt.sourceName} put ${getCardDef(removed.defId).name} from ${whose(opp.faction)} hand on top of the deck.`
    );
  } else {
    addLog(next, prompt.faction, 'play', `${who(prompt.faction)} looked at ${whose(opp.faction)} hand (${prompt.sourceName}).`);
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
      `${who(prompt.faction)} took ${getCardDef(card.defId).name} back from the discard pile (${prompt.sourceName}).`
    );
  }

  next.prompt = null;
  flushPendingPrompts(next);
  next.version++;
  return next;
}

/** A card in play as the one that hits. */
export function hitBy(player: PlayerState, label: string, uid: string | undefined): HitSource {
  const card = player.inPlay.find((c) => c.uid === uid) ?? player.capitalShips.find((c) => c.uid === uid);
  return { label, cardDefIds: card && [card.defId] };
}

/** Damage to a ship that the opponent has in play. */
export function hitShip(
  state: StarWarsDeckState,
  attackerFaction: Faction,
  shipUid: string,
  damage: number,
  source: HitSource,
  isCombatAttack: boolean
): void {
  const opp = getOpponent(state, attackerFaction);
  const idx = opp.capitalShips.findIndex((s) => s.uid === shipUid);
  if (idx === -1) return;
  const ship = opp.capitalShips[idx];
  const def = getCardDef(ship.defId);
  const hp = getShipHp(state, opp.faction, ship);
  const before = Math.max(0, hp - ship.damage);
  const left = Math.max(0, before - damage);
  const destroyed = left === 0;
  const by = isCombatAttack ? who(attackerFaction) : source.label;
  const target = `${whose(opp.faction)} ship ${def.name}`;
  const did = destroyed ? `${by} destroyed ${target}` : `${by} hit ${target}`;
  ship.damage += damage;
  addLog(state, attackerFaction, 'combat', `${did}${destroyed ? '' : ` for ${damage}: ${left} left`}${isCombatAttack ? ` (${source.label})` : ''}.`);
  pushActionEvent(state, {
    faction: attackerFaction,
    kind: 'attack',
    title: did,
    detail: destroyed ? `${damage} damage` : `${damage} damage, ${left} of ${hp} hit points left`,
    cardDefId: def.id,
    attackerCardDefIds: source.cardDefIds,
    attackerBaseDefId: source.baseDefId,
    targetCardDefId: def.id,
    damageDealt: damage,
    targetHpBefore: before,
    targetHpAfter: left,
    targetMaxHp: hp,
    targetDestroyed: destroyed,
  });
  if (destroyed) {
    opp.capitalShips.splice(idx, 1);
    resetCardInstance(ship);
    opp.discard.push(ship);
    onCapitalShipDestroyed(state, ship);
  }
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
  const source: HitSource = prompt.isBaseAbility
    ? { label: prompt.sourceName, baseDefId: player.activeBase?.defId }
    : hitBy(player, prompt.sourceName, prompt.sourceCardUid ?? prompt.selfCardUidToExile);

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
    const ship = opp.capitalShips[idx];
    hitShip(next, prompt.faction, ship.uid, getShipHp(next, opp.faction, ship) - ship.damage, source, false);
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
    replenishGalaxyRow(next, idx);
    next.canUndo = false;
    addLog(next, prompt.faction, 'combat', `${prompt.sourceName} destroyed ${def.name} in the galaxy row.`);
    pushActionEvent(next, {
      faction: prompt.faction,
      kind: 'attack',
      title: `${prompt.sourceName} destroyed ${def.name}`,
      detail: 'It was in the galaxy row',
      cardDefId: def.id,
      attackerCardDefIds: source.cardDefIds,
      attackerBaseDefId: source.baseDefId,
      targetCardDefId: def.id,
      damageDealt: def.hp,
      targetHpBefore: def.hp,
      targetHpAfter: 0,
      targetMaxHp: def.hp,
      targetDestroyed: true,
      targetInRow: true,
    });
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

  const source = hitBy(player, prompt.sourceName, prompt.selfCardUidToExile);
  if (target.kind === 'base') {
    if (!opp.activeBase) return state;
    hitBase(next, prompt.faction, prompt.damage, source, false);
  } else {
    if (!opp.capitalShips.some((s) => s.uid === target.uid)) return state;
    hitShip(next, prompt.faction, target.uid, prompt.damage, source, false);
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
    const where = finishCardAcquisition(
      next,
      prompt.faction,
      card,
      prompt.toHand ? 'hand' : undefined,
      false,
      true
    );
    tellNewCard(next, prompt.faction, def, 'bought', `from the galaxy discard pile for ${cost}${where} (exiled ${prompt.sourceName ?? 'Jawa Scavenger'})`);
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
    replenishGalaxyRow(next, idx);
    next.canUndo = false;
    addLog(next, prompt.faction, 'play', `${who(prompt.faction)} discarded ${getCardDef(removed.defId).name} from the galaxy row (${prompt.sourceName}).`);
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
      `${who(prompt.faction)} swapped ${getCardDef(rowCard.defId).name} in the row for ${dDef.name} from the galaxy discard pile (Tatooine).`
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
  const idx = next.galaxyRow.findIndex((c) => c.uid === cardUid);
  if (idx === -1) return state;

  const [card] = next.galaxyRow.splice(idx, 1);
  const def = getCardDef(card.defId);
  const cost = getEffectivePurchaseCost(next, card.defId);
  next.turnPool.resources -= cost;
  usedExpansionDiscounts(next, def);

  const where = finishCardAcquisition(next, faction, card, undefined, false, true);
  replenishGalaxyRow(next, idx);
  next.canUndo = false;
  tellNewCard(next, faction, def, 'bought', `for ${cost}${where}`);
  flushPendingPrompts(next);
  next.version++;
  return next;
}

export function canPurchaseOuterRimPilot(state: StarWarsDeckState): boolean {
  if (state.winner || state.prompt) return false;
  const top = state.outerRimPilots[state.outerRimPilots.length - 1];
  if (!top) return false;
  return state.turnPool.resources >= getEffectivePurchaseCost(state, top.defId);
}

/** `uid` is the pilot that was tapped: the second tap of a double tap must not buy the next one. */
export function purchaseOuterRimPilot(state: StarWarsDeckState, uid?: string): StarWarsDeckState {
  if (!canPurchaseOuterRimPilot(state)) return state;
  if (uid && state.outerRimPilots[state.outerRimPilots.length - 1]!.uid !== uid) return state;
  const next = cloneState(state);
  const faction = next.activeFaction;
  const card = next.outerRimPilots.pop();
  if (!card) return state;

  const pilotDef = getCardDef(card.defId);
  const cost = getEffectivePurchaseCost(next, card.defId);
  next.turnPool.resources -= cost;
  usedExpansionDiscounts(next, pilotDef);
  const where = finishCardAcquisition(next, faction, card, undefined, false, true);
  tellNewCard(next, faction, pilotDef, 'bought', `for ${cost}${where}`);
  flushPendingPrompts(next);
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
  replenishGalaxyRow(next, targetIdx);
  next.canUndo = false;

  const isOrdMantellHit =
    targetDef.affiliation === 'neutral' && isOrdMantellNeutralBountyReady(next);
  if (isOrdMantellHit && player.activeBase) {
    player.activeBase.passiveUsedThisTurn = true;
  }

  const myFaction = seatFaction(next, faction);
  const reward = targetDef.reward;
  // Assassin Droid / Koska Reeves: "If you defeat that unit, gain Resources equal to its cost."
  const specialBounty =
    targetDef.affiliation === 'neutral' &&
    !isOrdMantellHit &&
    committedUnits.some((u) => {
      const e = getCardDef(u.defId).effect;
      return e === 'assassin-neutral-attack' || e === 'koska-neutral-attack';
    });
  const got = isOrdMantellHit || specialBounty
    ? `${resourcesWord(targetDef.cost)}${isOrdMantellHit ? ' (Ord Mantell)' : ''}`
    : rewardWords(reward ?? (targetDef.affiliation === 'neutral' ? { resources: Math.max(1, Math.floor(targetDef.cost / 2)) } : {}));

  addLog(next, faction, 'combat', `${who(faction)} attacked ${targetDef.name} in the galaxy row.${got ? ` Reward: ${got}.` : ''}`);
  pushActionEvent(next, {
    faction,
    kind: 'attack',
    title: `${who(faction)} attacked ${targetDef.name}`,
    detail: got ? `Reward: ${got}` : 'It is gone from the row',
    cardDefId: targetDef.id,
    attackerCardDefIds: committedDefIds,
    targetCardDefId: targetDef.id,
    damageDealt: targetVal,
    targetHpBefore: targetVal,
    targetHpAfter: 0,
    targetMaxHp: targetVal,
    targetDestroyed: true,
    targetInRow: true,
  });

  // Grant printed reward (or Ord Mantell / optional neutral reward)
  if (isOrdMantellHit || specialBounty) {
    next.turnPool.resources += targetDef.cost;
  } else if (reward) {
    if (reward.resources) next.turnPool.resources += reward.resources;
    if (reward.force) moveForce(next, faction, reward.force, 'The reward');
    if (reward.draw) drawCards(next, faction, reward.draw);
    if (reward.repair) repairBase(next, faction, reward.repair, 'The reward');
    if (reward.exileUpTo && reward.exileUpTo > 0) {
      queuePrompt(next, {
        type: 'exile-cards',
        faction,
        maxCount: reward.exileUpTo,
        fromHand: true,
        fromDiscard: true,
        reason: `Your reward for ${targetDef.name}: you may exile ${reward.exileUpTo > 1 ? 'up to ' : ''}${cardsWord(reward.exileUpTo)} from your hand or discard pile.`,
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
          reason: `Your reward for ${targetDef.name}: you may exile ${cardsWord(count)} from your hand or discard pile.`,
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
        sourceName: `reward for ${targetDef.name}`,
        reason: `Your reward for ${targetDef.name}: take one of your cards from the galaxy row for free. It goes to your discard pile.`,
      });
    }
  } else if (targetDef.affiliation === 'neutral') {
    next.turnPool.resources += Math.max(1, Math.floor(targetDef.cost / 2));
  }

  // Unit-specific "When <this unit> defeats a target in the galaxy row" triggers
  for (const unit of committedUnits) {
    const uDef = getCardDef(unit.defId);
    switch (uDef.effect) {
      case 'on-defeat-row-draw-1':
        drawAndTell(next, faction, 1, uDef.name);
        break;
      case 'on-defeat-row-opp-discard-1':
        forceOpponentDiscard(next, faction, 1, false, uDef.name);
        break;
      case 'on-defeat-row-force-1':
        moveForce(next, faction, 1, uDef.name);
        break;
      case 'on-defeat-row-res-2':
        next.turnPool.resources += 2;
        addLog(next, faction, 'play', `${uDef.name} gave ${who(faction)} 2 resources.`);
        break;
      case 'on-defeat-row-exile-1':
        queuePrompt(next, {
          type: 'exile-cards',
          faction,
          maxCount: 1,
          fromHand: true,
          fromDiscard: true,
          reason: `${uDef.name}: you may exile 1 card from your hand or discard pile.`,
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

/** "Boba Fett and TIE Fighter", or "4 cards". */
const attackersLabel = (names: string[]): string =>
  names.length === 0 ? 'extra attack' : new Set(names).size <= 2 ? nameList(names) : cardsWord(names.length);

/** How much attack the opponent's base takes to fall now, the shield of Hoth included. */
export function attackNeeded(state: StarWarsDeckState): number {
  const base = getOpponent(state, state.activeFaction).activeBase;
  return base ? Math.max(1, getBaseDef(base.defId).hp - base.damage) + shieldLeft(state, base.defId) : 0;
}

/** Without explicit attackers only as many cards attack as it takes, and the rest stay ready. */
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
    const neededHp = Math.max(1, getShipHp(next, opp.faction, targetShip) - targetShip.damage);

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

    hitShip(next, faction, targetShip.uid, totalAttack, { label: attackersLabel(committedNames), cardDefIds: committedDefIds }, true);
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
    const auto = selectMinimalAttackersForTarget(next, attackNeeded(next));
    if (!auto) return state;
    for (const card of [...player.inPlay, ...player.capitalShips]) {
      if (!auto.attackerUids.includes(card.uid)) continue;
      card.attacked = true;
      totalAttack += getEffectiveCardAttack(next, card, false);
      committedNames.push(getCardDef(card.defId).name);
      committedDefIds.push(card.defId);
    }
    if (auto.useBonusAttack) {
      totalAttack += next.turnPool.bonusAttack;
      next.turnPool.bonusAttack = 0;
    }
  }

  if (totalAttack <= 0) return state;

  hitBase(next, faction, totalAttack, { label: attackersLabel(committedNames), cardDefIds: committedDefIds }, true);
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
    addLog(next, faction, 'play', `${nameList(exiledEotNames)} left the game at the end of the turn.`);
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
  // Ships stay in play. In the turn of the opponent "has attacked" says nothing about them.
  for (const ship of player.capitalShips) ship.attacked = false;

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

// =========================================================================
// SOMEBODY IS AWAY, OR SOMEBODY ELSE SITS DOWN
// =========================================================================

/** The computer plays for somebody who is away, until they are back. */
export function setStandIn(state: StarWarsDeckState, seat: Faction, on: boolean): StarWarsDeckState {
  const { isAI, standIn } = getPlayer(state, seat);
  if (state.winner || (on ? isAI : !standIn)) return state;
  const next = cloneState(state);
  const player = getPlayer(next, seat);
  player.isAI = on;
  if (on) player.standIn = true;
  else delete player.standIn;
  addLog(next, seat, 'system', on ? `The computer took over for ${who(seat)}.` : `${who(seat)} came back.`);
  next.version++;
  return next;
}

/** Somebody takes a seat for good: the one of the computer, or of somebody who has gone. */
export function takeOver(state: StarWarsDeckState, seat: Faction, name: string): StarWarsDeckState {
  if (state.winner) return state;
  const next = cloneState(state);
  const player = getPlayer(next, seat);
  const before = player.name;
  player.name = distinctNames([getOpponent(next, seat).name, name.trim() || before])[1]!;
  player.isAI = false;
  delete player.standIn;
  addLog(next, seat, 'system', player.name === before ? `${who(seat)} came back.` : `${who(seat)} took the seat of ${before}.`);
  next.version++;
  return next;
}
