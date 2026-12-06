import {
  generateCryptoSeed,
  nextStateRandom,
  resolveGameSeed,
  shuffleArray as shuffle,
} from '../../hub/random';
import {
  BASES,
  CARDS,
  GALAXY_ROW_SIZE,
  getBaseDef,
  getCardDef,
  HAND_SIZE,
  otherFaction,
  OUTER_RIM_PILOT_COUNT,
  STARTING_BASE_ID,
} from './data';
import type {
  CardInstance,
  Faction,
  LogEntry,
  MatchSettings,
  PlayerState,
  StarWarsDeckState,
} from './types';

export const DEFAULT_SETTINGS: MatchSettings = {
  basePool: 'full',
  basesToWin: 3,
  allowAttackNeutral: false,
};

function cloneState(state: StarWarsDeckState): StarWarsDeckState {
  return JSON.parse(JSON.stringify(state)) as StarWarsDeckState;
}

export function playerIndex(faction: Faction): 0 | 1 {
  return faction === 'empire' ? 0 : 1;
}

export function getPlayer(state: StarWarsDeckState, faction: Faction): PlayerState {
  return state.players[playerIndex(faction)];
}

export function getOpponent(state: StarWarsDeckState, faction: Faction): PlayerState {
  return state.players[playerIndex(otherFaction(faction))];
}

export function hasForce(state: StarWarsDeckState, faction: Faction): boolean {
  return faction === 'empire' ? state.forceTrack < 0 : state.forceTrack > 0;
}

export function hasMaxForce(state: StarWarsDeckState, faction: Faction): boolean {
  return faction === 'empire' ? state.forceTrack === -3 : state.forceTrack === 3;
}

function addLog(
  state: StarWarsDeckState,
  faction: Faction | 'system',
  category: LogEntry['category'],
  text: string
): void {
  state.log.unshift({
    id: state.nextLogId++,
    turn: state.turn,
    faction,
    category,
    text,
  });
  if (state.log.length > 120) {
    state.log.length = 120;
  }
}

function makeInstance(state: StarWarsDeckState, defId: string): CardInstance {
  return {
    uid: `c-${state.nextUid++}`,
    defId,
    damage: 0,
    attacked: false,
    abilityUsed: false,
    bonusAttack: 0,
  };
}

function moveForce(state: StarWarsDeckState, faction: Faction, amount: number, source?: string): void {
  if (amount <= 0) return;
  const before = state.forceTrack;
  const delta = faction === 'empire' ? -amount : amount;
  state.forceTrack = Math.max(-3, Math.min(3, state.forceTrack + delta));
  if (state.forceTrack !== before) {
    const label = faction === 'empire' ? 'Empire' : 'Rebels';
    addLog(
      state,
      faction,
      'force',
      `${label} shifts the Force by ${amount}${source ? ` (${source})` : ''} → ${formatForceTrack(state.forceTrack)}.`
    );
  }
}

export function formatForceTrack(forceTrack: number): string {
  if (forceTrack === 0) return 'Balanced (0)';
  if (forceTrack < 0) return `Empire ${Math.abs(forceTrack)}${forceTrack === -3 ? ' (MAX)' : ''}`;
  return `Rebel ${forceTrack}${forceTrack === 3 ? ' (MAX)' : ''}`;
}

function drawCards(state: StarWarsDeckState, faction: Faction, count: number): number {
  const player = getPlayer(state, faction);
  let drawn = 0;
  for (let i = 0; i < count; i++) {
    if (player.deck.length === 0) {
      if (player.discard.length === 0) break;
      player.deck = shuffle(player.discard, () => nextStateRandom(state));
      player.discard = [];
    }
    const next = player.deck.pop();
    if (!next) break;
    next.damage = 0;
    next.attacked = false;
    next.abilityUsed = false;
    next.bonusAttack = 0;
    player.hand.push(next);
    drawn++;
  }
  if (drawn > 0) {
    state.canUndo = false;
  }
  return drawn;
}

function replenishGalaxyRow(state: StarWarsDeckState): void {
  while (state.galaxyRow.length < GALAXY_ROW_SIZE) {
    if (state.galaxyDeck.length === 0) {
      if (state.galaxyDiscard.length === 0) break;
      state.galaxyDeck = shuffle(state.galaxyDiscard, () => nextStateRandom(state));
      state.galaxyDiscard = [];
      addLog(state, 'system', 'system', 'Galaxy Discard reshuffled into the Galaxy Deck.');
    }
    const next = state.galaxyDeck.pop();
    if (!next) break;
    state.galaxyRow.push(next);
  }
}

function repairBase(state: StarWarsDeckState, faction: Faction, amount: number, source: string): void {
  const player = getPlayer(state, faction);
  if (!player.activeBase || player.activeBase.damage <= 0 || amount <= 0) return;
  const repaired = Math.min(player.activeBase.damage, amount);
  player.activeBase.damage -= repaired;
  addLog(
    state,
    faction,
    'base',
    `${player.name} repairs ${repaired} damage on ${getBaseDef(player.activeBase.defId).name} (${source}).`
  );
}

function dealDirectDamageToBase(
  state: StarWarsDeckState,
  attackerFaction: Faction,
  amount: number,
  source: string,
  respectHothShield: boolean
): void {
  if (amount <= 0 || state.winner) return;
  const defender = getOpponent(state, attackerFaction);
  if (!defender.activeBase) return;

  const baseDef = getBaseDef(defender.activeBase.defId);
  let dmg = amount;
  if (respectHothShield && baseDef.abilityId === 'hoth-shield' && !state.turnPool.baseAttackedThisTurn) {
    const blocked = Math.min(dmg, 2);
    dmg -= blocked;
    if (blocked > 0) {
      addLog(state, defender.id, 'base', `Hoth Planetary Shield absorbs ${blocked} damage!`);
    }
  }
  if (respectHothShield) {
    state.turnPool.baseAttackedThisTurn = true;
  }

  if (dmg <= 0) return;
  defender.activeBase.damage += dmg;
  addLog(
    state,
    attackerFaction,
    'combat',
    `${getPlayer(state, attackerFaction).name} deals ${dmg} damage to ${baseDef.name} (${source}).`
  );

  if (defender.activeBase.damage >= baseDef.hp) {
    defender.destroyedBaseIds.push(baseDef.id);
    defender.activeBase = null;
    addLog(
      state,
      attackerFaction,
      'base',
      `💥 ${baseDef.name} is DESTROYED! (${defender.destroyedBaseIds.length}/${state.settings.basesToWin} bases destroyed)`
    );
    if (defender.destroyedBaseIds.length >= state.settings.basesToWin) {
      state.winner = attackerFaction;
      state.winReason = `${getPlayer(state, attackerFaction).name} destroyed ${state.settings.basesToWin} enemy bases!`;
      state.prompt = null;
      addLog(state, 'system', 'system', `🏆 Victory! ${state.winReason}`);
    }
  }
}

function buildStarterDeck(state: StarWarsDeckState, faction: Faction): CardInstance[] {
  const cards: CardInstance[] = [];
  const shuttle = faction === 'empire' ? 'emp-shuttle' : 'reb-shuttle';
  const trooper = faction === 'empire' ? 'emp-stormtrooper' : 'reb-trooper';
  const forceUser = faction === 'empire' ? 'emp-inquisitor' : 'reb-guardian';
  for (let i = 0; i < 7; i++) cards.push(makeInstance(state, shuttle));
  for (let i = 0; i < 2; i++) cards.push(makeInstance(state, trooper));
  cards.push(makeInstance(state, forceUser));
  return shuffle(cards, () => nextStateRandom(state));
}

function buildGalaxyDeck(state: StarWarsDeckState): CardInstance[] {
  const cards: CardInstance[] = [];
  for (const def of CARDS) {
    for (let i = 0; i < def.copiesInGalaxy; i++) {
      cards.push(makeInstance(state, def.id));
    }
  }
  return shuffle(cards, () => nextStateRandom(state));
}

function buildBasePool(faction: Faction, pool: MatchSettings['basePool']): string[] {
  return BASES.filter(
    (b) => b.faction === faction && !b.isStarting && (pool === 'full' || b.isStarterPool)
  ).map((b) => b.id);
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
  const seed = options.seed != null ? resolveGameSeed(options.seed) : generateCryptoSeed();
  const settings: MatchSettings = {
    ...DEFAULT_SETTINGS,
    ...options.settings,
  };

  const state: StarWarsDeckState = {
    seed,
    rng: seed >>> 0,
    version: 1,
    turn: 1,
    activeFaction: 'empire', // Empire always takes the first turn
    forceTrack: 3, // Force starts fully on the Rebel side (+3)
    players: [
      {
        id: 'empire',
        name: options.empireName?.trim() || 'Galactic Empire',
        isAI: Boolean(options.empireAI),
        activeBase: {
          defId: STARTING_BASE_ID.empire,
          damage: 0,
          abilityUsed: false,
          passiveUsedThisTurn: false,
        },
        availableBaseIds: buildBasePool('empire', settings.basePool),
        destroyedBaseIds: [],
        deck: [],
        hand: [],
        inPlay: [],
        capitalShips: [],
        discard: [],
        pendingDiscardNextTurn: 0,
      },
      {
        id: 'rebel',
        name: options.rebelName?.trim() || 'Rebel Alliance',
        isAI: Boolean(options.rebelAI),
        activeBase: {
          defId: STARTING_BASE_ID.rebel,
          damage: 0,
          abilityUsed: false,
          passiveUsedThisTurn: false,
        },
        availableBaseIds: buildBasePool('rebel', settings.basePool),
        destroyedBaseIds: [],
        deck: [],
        hand: [],
        inPlay: [],
        capitalShips: [],
        discard: [],
        pendingDiscardNextTurn: 0,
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
    },
    prompt: null,
    winner: null,
    winReason: null,
    settings,
    log: [],
    nextUid: 1,
    nextLogId: 1,
    canUndo: false,
  };

  state.players[0].deck = buildStarterDeck(state, 'empire');
  state.players[1].deck = buildStarterDeck(state, 'rebel');
  state.galaxyDeck = buildGalaxyDeck(state);
  for (let i = 0; i < OUTER_RIM_PILOT_COUNT; i++) {
    state.outerRimPilots.push(makeInstance(state, 'neu-outer-rim-pilot'));
  }

  replenishGalaxyRow(state);
  drawCards(state, 'empire', HAND_SIZE);
  drawCards(state, 'rebel', HAND_SIZE);
  state.canUndo = false;

  addLog(
    state,
    'system',
    'system',
    `Match begins! ${state.players[0].name} takes Turn 1. The Force starts with the Rebels (+3).`
  );

  return state;
}

function flushPendingStartPrompts(state: StarWarsDeckState): void {
  if (state.prompt || state.winner) return;
  const active = getPlayer(state, state.activeFaction);
  if (active.pendingDiscardNextTurn > 0) {
    const count = Math.min(active.pendingDiscardNextTurn, active.hand.length);
    active.pendingDiscardNextTurn = 0;
    if (count > 0) {
      state.prompt = {
        type: 'discard-from-hand',
        faction: state.activeFaction,
        count,
        reason: `Enemy disruption: discard ${count} card${count > 1 ? 's' : ''} from your hand.`,
      };
    }
  }
}

function runStartOfTurnTriggers(state: StarWarsDeckState): void {
  const faction = state.activeFaction;
  const player = getPlayer(state, faction);

  // 1. Balance of the Force max-space bonus (+1 Resource)
  if (hasMaxForce(state, faction)) {
    state.turnPool.resources += 1;
    addLog(state, faction, 'force', `${player.name} controls the Force at max → +1 Resource.`);
  }

  // 2. Active Capital Ships start-of-turn income & triggers
  for (const ship of player.capitalShips) {
    ship.attacked = false;
    ship.abilityUsed = false;
    ship.bonusAttack = 0;
    const def = getCardDef(ship.defId);
    if (def.resources > 0) {
      state.turnPool.resources += def.resources;
    }
    if (def.force > 0) {
      moveForce(state, faction, def.force, def.name);
    }
    if (def.effect === 'ship-shield-repair-1') {
      repairBase(state, faction, 1, def.name);
    } else if (def.effect === 'ship-draw-if-force' && hasForce(state, faction)) {
      const drawn = drawCards(state, faction, 1);
      if (drawn > 0) {
        addLog(state, faction, 'play', `${def.name} (Force active) draws 1 card.`);
      }
    }
  }

  if (player.capitalShips.length > 0) {
    const shipRes = player.capitalShips.reduce((sum, s) => sum + getCardDef(s.defId).resources, 0);
    if (shipRes > 0) {
      addLog(state, faction, 'play', `${player.name}'s Capital Ships generate +${shipRes} Resource${shipRes > 1 ? 's' : ''}.`);
    }
  }

  // 3. Active Base start-of-turn reset & Coruscant scry
  if (player.activeBase) {
    player.activeBase.abilityUsed = false;
    player.activeBase.passiveUsedThisTurn = false;
    const baseDef = getBaseDef(player.activeBase.defId);
    if (baseDef.abilityId === 'coruscant-scry' && !state.prompt) {
      const topCards: CardInstance[] = [];
      for (let i = 0; i < 2; i++) {
        if (state.galaxyDeck.length === 0 && state.galaxyDiscard.length > 0) {
          state.galaxyDeck = shuffle(state.galaxyDiscard, () => nextStateRandom(state));
          state.galaxyDiscard = [];
        }
        const c = state.galaxyDeck.pop();
        if (c) topCards.push(c);
      }
      if (topCards.length === 2) {
        state.canUndo = false;
        state.prompt = {
          type: 'coruscant-scry',
          faction,
          cards: topCards,
        };
      } else if (topCards.length === 1) {
        state.galaxyDeck.push(topCards[0]);
      }
    }
  }

  // 4. Pending discards (if no prompt currently blocking)
  flushPendingStartPrompts(state);
}

function beginTurn(state: StarWarsDeckState): void {
  state.turnPool = {
    resources: 0,
    bonusAttack: 0,
    nextBuyToTop: false,
    nextBuyToHand: false,
    baseAttackedThisTurn: false,
  };
  state.canUndo = false;

  const active = getPlayer(state, state.activeFaction);
  addLog(state, 'system', 'system', `--- Turn ${state.turn}: ${active.name} ---`);

  if (!active.activeBase && active.availableBaseIds.length > 0) {
    state.prompt = {
      type: 'choose-base',
      faction: state.activeFaction,
      reason: 'Your previous Base was destroyed. Choose your next Base!',
    };
    return;
  }

  runStartOfTurnTriggers(state);
}

export function chooseNextBase(state: StarWarsDeckState, baseId: string): StarWarsDeckState {
  if (state.winner || state.prompt?.type !== 'choose-base') return state;
  const next = cloneState(state);
  const faction = next.prompt!.faction;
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

  const baseDef = getBaseDef(baseId);
  addLog(next, faction, 'base', `${player.name} deploys new Base: ${baseDef.name} (${baseDef.hp} HP)!`);

  // Run start-of-turn resources & capital ships first
  runStartOfTurnTriggers(next);

  // Trigger on-reveal base abilities
  switch (baseDef.abilityId) {
    case 'alderaan-force-4':
      moveForce(next, faction, 4, baseDef.name);
      break;
    case 'bespin-neutral-res': {
      const drawn = drawCards(next, faction, 1);
      if (drawn > 0) addLog(next, faction, 'base', `Bespin revealed → drew 1 card.`);
      break;
    }
    case 'mon-cala-free-buy': {
      const eligible = next.galaxyRow.some((c) => {
        const aff = getCardDef(c.defId).affiliation;
        return aff === faction || aff === 'neutral';
      });
      if (eligible) {
        next.prompt = {
          type: 'free-acquire',
          faction,
          maxCost: null,
          reason: 'Mon Cala revealed: Acquire 1 Rebel or Neutral card from the Galaxy Row for free.',
        };
      }
      break;
    }
    case 'corellia-free-buy': {
      const eligible = next.galaxyRow.some((c) => {
        const def = getCardDef(c.defId);
        return (def.affiliation === faction || def.affiliation === 'neutral') && def.cost <= 5;
      });
      if (eligible) {
        next.prompt = {
          type: 'free-acquire',
          faction,
          maxCost: 5,
          reason: 'Corellia revealed: Acquire 1 Empire or Neutral card (cost 5 or less) from the Galaxy Row for free.',
        };
      }
      break;
    }
    case 'dagobah-exile-3':
      if (player.hand.length + player.discard.length > 0) {
        next.prompt = {
          type: 'exile-cards',
          faction,
          maxCount: 3,
          fromHand: true,
          fromDiscard: true,
          reason: 'Dagobah revealed: Exile up to 3 cards from your hand and/or discard pile.',
        };
      }
      break;
    case 'mustafar-force-exile':
      moveForce(next, faction, 2, baseDef.name);
      if (player.discard.length > 0) {
        next.prompt = {
          type: 'exile-cards',
          faction,
          maxCount: 2,
          fromHand: false,
          fromDiscard: true,
          reason: 'Mustafar revealed: Exile up to 2 cards from your discard pile.',
        };
      }
      break;
    case 'kessel-exile-res':
      next.turnPool.resources += 2;
      addLog(next, faction, 'base', `Kessel revealed → +2 Resources this turn.`);
      if (player.hand.length + player.discard.length > 0) {
        next.prompt = {
          type: 'exile-cards',
          faction,
          maxCount: 2,
          fromHand: true,
          fromDiscard: true,
          reason: 'Kessel revealed: Exile up to 2 cards from your hand or discard pile.',
        };
      }
      break;
    default:
      break;
  }

  flushPendingStartPrompts(next);
  next.version++;
  return next;
}

export function getEffectiveCardAttack(
  state: StarWarsDeckState,
  card: CardInstance,
  isTargetGalaxyRow: boolean
): number {
  const def = getCardDef(card.defId);
  let atk = def.attack + card.bonusAttack;
  if (isTargetGalaxyRow && def.effect === 'bounty-bonus-attack-2') {
    atk += 2;
  }
  return Math.max(0, atk);
}

export function getEffectivePurchaseCost(state: StarWarsDeckState, defId: string): number {
  const def = getCardDef(defId);
  const player = getPlayer(state, state.activeFaction);
  let discount = 0;
  if (def.traits.includes('Fighter')) {
    for (const ship of player.capitalShips) {
      if (getCardDef(ship.defId).effect === 'ship-fighter-discount') {
        discount += 1;
      }
    }
  }
  return Math.max(0, def.cost - discount);
}

export function playCard(state: StarWarsDeckState, cardUid: string): StarWarsDeckState {
  if (state.winner || state.prompt) return state;
  const next = cloneState(state);
  next.canUndo = true;
  const faction = next.activeFaction;
  const player = getPlayer(next, faction);
  const idx = player.hand.findIndex((c) => c.uid === cardUid);
  if (idx === -1) return state;

  const [card] = player.hand.splice(idx, 1);
  const def = getCardDef(card.defId);
  card.attacked = false;
  card.abilityUsed = false;
  card.bonusAttack = 0;

  if (def.type === 'capital-ship') {
    player.capitalShips.push(card);
  } else {
    player.inPlay.push(card);
  }

  // Printed base stats
  if (def.resources > 0) {
    next.turnPool.resources += def.resources;
  }
  if (def.force > 0) {
    moveForce(next, faction, def.force, def.name);
  }

  const notes: string[] = [];
  if (def.attack > 0) notes.push(`${def.attack} Atk`);
  if (def.resources > 0) notes.push(`+${def.resources} Res`);
  if (def.force > 0) notes.push(`+${def.force} Force`);

  // Base passive triggers on card play
  if (player.activeBase) {
    const baseDef = getBaseDef(player.activeBase.defId);
    if (
      baseDef.abilityId === 'endor-garrison' &&
      def.type === 'unit' &&
      (def.traits.includes('Trooper') || def.traits.includes('Fighter'))
    ) {
      card.bonusAttack += 1;
      notes.push('+1 Atk (Endor)');
    }
    if (
      baseDef.abilityId === 'bespin-neutral-res' &&
      def.affiliation === 'neutral' &&
      !player.activeBase.passiveUsedThisTurn
    ) {
      player.activeBase.passiveUsedThisTurn = true;
      next.turnPool.resources += 1;
      notes.push('+1 Res (Bespin)');
    }
    if (
      baseDef.abilityId === 'ord-mantell-neutral-draw' &&
      (def.affiliation === 'neutral' || def.traits.includes('Bounty Hunter')) &&
      !player.activeBase.passiveUsedThisTurn
    ) {
      player.activeBase.passiveUsedThisTurn = true;
      const drawn = drawCards(next, faction, 1);
      if (drawn > 0) notes.push('Draw 1 (Ord Mantell)');
    }
  }

  // Automatic on-play card effects
  const forceActive = hasForce(next, faction);
  switch (def.effect) {
    case 'choice-inquisitor':
      next.prompt = {
        type: 'choice-inquisitor',
        faction,
        cardUid: card.uid,
        cardName: def.name,
      };
      break;
    case 'draw-1': {
      const drawn = drawCards(next, faction, 1);
      if (drawn > 0) notes.push('Draw 1');
      break;
    }
    case 'draw-2': {
      const drawn = drawCards(next, faction, 2);
      if (drawn > 0) notes.push(`Draw ${drawn}`);
      break;
    }
    case 'if-force-attack-2':
      if (forceActive) {
        card.bonusAttack += 2;
        notes.push('+2 Atk (Force)');
      }
      break;
    case 'if-force-attack-4':
      if (forceActive) {
        card.bonusAttack += 4;
        notes.push('+4 Atk (Force)');
      }
      break;
    case 'if-force-draw-1':
      if (forceActive) {
        const drawn = drawCards(next, faction, 1);
        if (drawn > 0) notes.push('Draw 1 (Force)');
      }
      break;
    case 'if-force-resources-2':
      if (forceActive) {
        next.turnPool.resources += 2;
        notes.push('+2 Res (Force)');
      }
      break;
    case 'if-force-repair-3':
      if (forceActive) {
        repairBase(next, faction, 3, def.name);
        notes.push('Repair 3 (Force)');
      }
      break;
    case 'opponent-discard-1':
      getOpponent(next, faction).pendingDiscardNextTurn += 1;
      notes.push('Opp discards 1 next turn');
      break;
    case 'repair-2':
      repairBase(next, faction, 2, def.name);
      notes.push('Repair 2');
      break;
    case 'repair-3':
      repairBase(next, faction, 3, def.name);
      notes.push('Repair 3');
      break;
    case 'next-buy-to-top':
      next.turnPool.nextBuyToTop = true;
      notes.push('Next buy → top of deck');
      break;
    case 'next-buy-to-hand':
      next.turnPool.nextBuyToHand = true;
      notes.push('Next buy → hand');
      break;
    case 'han-falcon-synergy': {
      const hasFalcon = player.inPlay.some((c) => c.defId === 'reb-falcon');
      const count = hasFalcon ? 2 : 1;
      const drawn = drawCards(next, faction, count);
      if (drawn > 0) notes.push(`Draw ${drawn}${hasFalcon ? ' (Falcon!)' : ''}`);
      break;
    }
    case 'chewie-unique-synergy': {
      const otherUnique =
        player.inPlay.some((c) => c.uid !== card.uid && getCardDef(c.defId).unique) ||
        player.capitalShips.some((c) => getCardDef(c.defId).unique);
      if (otherUnique) {
        const drawn = drawCards(next, faction, 1);
        if (drawn > 0) notes.push('Draw 1 (Unique)');
      }
      break;
    }
    case 'fighter-synergy-attack-1': {
      const others = player.inPlay.filter(
        (c) => c.uid !== card.uid && getCardDef(c.defId).traits.includes('Fighter')
      ).length;
      if (others > 0) {
        card.bonusAttack += others;
        notes.push(`+${others} Atk (Fighters)`);
      }
      break;
    }
    case 'trooper-synergy-attack-1': {
      const others = player.inPlay.filter(
        (c) => c.uid !== card.uid && getCardDef(c.defId).traits.includes('Trooper')
      ).length;
      if (others > 0) {
        card.bonusAttack += others;
        notes.push(`+${others} Atk (Troopers)`);
      }
      break;
    }
    case 'capital-ship-synergy-draw': {
      if (player.capitalShips.length > 0) {
        const drawn = drawCards(next, faction, 1);
        if (drawn > 0) notes.push('Draw 1 (Capital Ship)');
      }
      break;
    }
    case 'tarkin-command': {
      const drawn = drawCards(next, faction, 1);
      if (drawn > 0) notes.push('Draw 1');
      getOpponent(next, faction).pendingDiscardNextTurn += 1;
      notes.push('Opp discards 1 next turn');
      break;
    }
    case 'palpatine-force-drain': {
      if (forceActive) {
        const drawn = drawCards(next, faction, 1);
        if (drawn > 0) notes.push('Draw 1 (Force)');
        getOpponent(next, faction).pendingDiscardNextTurn += 1;
        notes.push('Opp discards 1 (Force)');
      }
      break;
    }
    case 'yoda-force-mastery': {
      if (forceActive) {
        repairBase(next, faction, 2, def.name);
        const drawn = drawCards(next, faction, 1);
        notes.push(`Repair 2${drawn > 0 ? ', Draw 1' : ''} (Force)`);
      }
      break;
    }
    default:
      break;
  }

  addLog(
    next,
    faction,
    'play',
    `${player.name} plays ${def.name}${notes.length ? ` (${notes.join(', ')})` : ''}.`
  );

  next.version++;
  return next;
}

export function playAllSimpleCards(state: StarWarsDeckState): StarWarsDeckState {
  if (state.winner || state.prompt) return state;
  let current = state;
  const player = getPlayer(current, current.activeFaction);
  const simpleIds = player.hand
    .filter((c) => getCardDef(c.defId).effect !== 'choice-inquisitor')
    .map((c) => c.uid);
  for (const uid of simpleIds) {
    if (current.prompt || current.winner) break;
    current = playCard(current, uid);
  }
  return current;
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
    return { hasAbility: true, canUse: false, label: 'Used', reason: 'Already used this turn' };
  }

  switch (def.effect) {
    case 'exile-for-force-1':
      return { hasAbility: true, canUse: !state.prompt, label: 'Exile → +1 Force' };
    case 'if-force-destroy-ship': {
      const forceOk = hasForce(state, faction);
      const hasShip = opp.capitalShips.length > 0;
      return {
        hasAbility: true,
        canUse: !state.prompt && forceOk && hasShip,
        label: 'Destroy Ship',
        reason: !forceOk
          ? 'Requires the Force'
          : !hasShip
          ? 'Opponent has no Capital Ships'
          : undefined,
      };
    }
    case 'exile-1-hand-or-discard': {
      const hasTarget = player.hand.length + player.discard.length > 0;
      return {
        hasAbility: true,
        canUse: !state.prompt && hasTarget,
        label: 'Exile 1 Card',
        reason: !hasTarget ? 'No cards in hand or discard' : undefined,
      };
    }
    case 'ship-exile-discard': {
      const hasTarget = player.discard.length > 0;
      return {
        hasAbility: true,
        canUse: !state.prompt && hasTarget,
        label: 'Exile Discard',
        reason: !hasTarget ? 'Discard pile is empty' : undefined,
      };
    }
    case 'falcon-recover-unique': {
      const hasUnique = player.discard.some((c) => getCardDef(c.defId).unique);
      return {
        hasAbility: true,
        canUse: !state.prompt && hasUnique,
        label: 'Recover Unique',
        reason: !hasUnique ? 'No Unique cards in discard' : undefined,
      };
    }
    case 'scry-own-deck-1': {
      const hasDeck = player.deck.length + player.discard.length > 0;
      return {
        hasAbility: true,
        canUse: !state.prompt && hasDeck,
        label: 'Scout Top Card',
        reason: !hasDeck ? 'No cards in deck' : undefined,
      };
    }
    case 'jawa-buy-galaxy-discard': {
      const canAfford = state.turnPool.resources >= 1;
      const hasEligible = state.galaxyDiscard.some((c) => {
        const d = getCardDef(c.defId);
        return (d.affiliation === faction || d.affiliation === 'neutral') && d.cost <= 4;
      });
      return {
        hasAbility: true,
        canUse: !state.prompt && canAfford && hasEligible,
        label: 'Salvage (1 Res)',
        reason: !canAfford
          ? 'Needs 1 Resource'
          : !hasEligible
          ? 'No eligible cards (cost ≤ 4) in Galaxy Discard'
          : undefined,
      };
    }
    case 'exile-from-galaxy-row':
      return {
        hasAbility: true,
        canUse: !state.prompt && state.galaxyRow.length > 0,
        label: 'Clear Row Card',
      };
    default:
      return { hasAbility: false, canUse: false, label: '' };
  }
}

export function activateCardAbility(state: StarWarsDeckState, cardUid: string): StarWarsDeckState {
  if (state.winner || state.prompt) return state;
  const next = cloneState(state);
  const faction = next.activeFaction;
  const player = getPlayer(next, faction);
  const opp = getOpponent(next, faction);

  let card = player.inPlay.find((c) => c.uid === cardUid);
  let fromShips = false;
  if (!card) {
    card = player.capitalShips.find((c) => c.uid === cardUid);
    fromShips = true;
  }
  if (!card) return state;

  const avail = getCardAbilityAvailability(next, card);
  if (!avail.hasAbility || !avail.canUse) return state;

  const def = getCardDef(card.defId);

  switch (def.effect) {
    case 'exile-for-force-1': {
      if (fromShips) {
        player.capitalShips = player.capitalShips.filter((c) => c.uid !== cardUid);
      } else {
        player.inPlay = player.inPlay.filter((c) => c.uid !== cardUid);
      }
      next.exiled.push(card);
      moveForce(next, faction, 1, `${def.name} exiled`);
      addLog(next, faction, 'play', `${player.name} exiles ${def.name} to gain +1 Force.`);
      break;
    }
    case 'if-force-destroy-ship': {
      card.abilityUsed = true;
      if (opp.capitalShips.length === 1) {
        const [destroyed] = opp.capitalShips.splice(0, 1);
        destroyed.damage = 0;
        opp.discard.push(destroyed);
        addLog(
          next,
          faction,
          'combat',
          `⚔️ ${def.name} uses the Force to destroy ${getCardDef(destroyed.defId).name}!`
        );
      } else {
        next.prompt = {
          type: 'destroy-enemy-ship',
          faction,
          sourceName: def.name,
        };
      }
      break;
    }
    case 'exile-1-hand-or-discard':
      card.abilityUsed = true;
      next.prompt = {
        type: 'exile-cards',
        faction,
        maxCount: 1,
        fromHand: true,
        fromDiscard: true,
        reason: `${def.name}: Exile up to 1 card from your hand or discard pile.`,
      };
      break;
    case 'ship-exile-discard':
      card.abilityUsed = true;
      next.prompt = {
        type: 'exile-cards',
        faction,
        maxCount: 1,
        fromHand: false,
        fromDiscard: true,
        reason: `${def.name}: Exile up to 1 card from your discard pile.`,
      };
      break;
    case 'falcon-recover-unique':
      card.abilityUsed = true;
      next.prompt = {
        type: 'recover-unique',
        faction,
        reason: 'Millennium Falcon: Return 1 Unique card from your discard pile to your hand.',
      };
      break;
    case 'scry-own-deck-1': {
      card.abilityUsed = true;
      if (player.deck.length === 0 && player.discard.length > 0) {
        player.deck = shuffle(player.discard, () => nextStateRandom(next));
        player.discard = [];
      }
      const top = player.deck.pop();
      if (top) {
        next.canUndo = false;
        next.prompt = {
          type: 'scry-own-deck',
          faction,
          card: top,
        };
      }
      break;
    }
    case 'jawa-buy-galaxy-discard':
      card.abilityUsed = true;
      next.turnPool.resources -= 1;
      next.prompt = {
        type: 'jawa-buy-discard',
        faction,
        maxCost: 4,
      };
      break;
    case 'exile-from-galaxy-row':
      card.abilityUsed = true;
      next.prompt = {
        type: 'exile-galaxy-row',
        faction,
        sourceName: def.name,
      };
      break;
    default:
      return state;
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
    return { hasAbility: true, canUse: false, label: 'Used', reason: 'Already used this turn' };
  }

  switch (baseDef.abilityId) {
    case 'sullust-exile': {
      const canAfford = state.turnPool.resources >= 1;
      const hasCard = player.hand.length + player.discard.length > 0;
      return {
        hasAbility: true,
        canUse: !state.prompt && canAfford && hasCard,
        label: 'Exile Card (1 Res)',
        reason: !canAfford ? 'Needs 1 Resource' : !hasCard ? 'No cards to exile' : undefined,
      };
    }
    case 'death-star-laser': {
      const canAfford = state.turnPool.resources >= 4;
      const hasTarget = opp.capitalShips.length > 0 || opp.activeBase !== null;
      return {
        hasAbility: true,
        canUse: !state.prompt && canAfford && hasTarget,
        label: opp.capitalShips.length > 0 ? 'Superlaser: Destroy Ship (4 Res)' : 'Superlaser: 4 Dmg (4 Res)',
        reason: !canAfford ? 'Needs 4 Resources' : !hasTarget ? 'No valid target' : undefined,
      };
    }
    case 'rodia-repair': {
      const canAfford = state.turnPool.resources >= 2;
      const damaged = player.activeBase.damage > 0;
      return {
        hasAbility: true,
        canUse: !state.prompt && canAfford && damaged,
        label: 'Repair 2 (2 Res)',
        reason: !canAfford ? 'Needs 2 Resources' : !damaged ? 'Base is at full HP' : undefined,
      };
    }
    default:
      return { hasAbility: false, canUse: false, label: '' };
  }
}

export function activateBaseAbility(state: StarWarsDeckState): StarWarsDeckState {
  if (state.winner || state.prompt) return state;
  const avail = getBaseAbilityAvailability(state);
  if (!avail.hasAbility || !avail.canUse) return state;

  const next = cloneState(state);
  const faction = next.activeFaction;
  const player = getPlayer(next, faction);
  const opp = getOpponent(next, faction);
  if (!player.activeBase) return state;
  const baseDef = getBaseDef(player.activeBase.defId);

  player.activeBase.abilityUsed = true;

  switch (baseDef.abilityId) {
    case 'sullust-exile':
      next.turnPool.resources -= 1;
      next.prompt = {
        type: 'exile-cards',
        faction,
        maxCount: 1,
        fromHand: true,
        fromDiscard: true,
        reason: 'Sullust: Exile 1 card from your hand or discard pile.',
      };
      break;
    case 'death-star-laser':
      next.turnPool.resources -= 4;
      if (opp.capitalShips.length === 1) {
        const [destroyed] = opp.capitalShips.splice(0, 1);
        destroyed.damage = 0;
        opp.discard.push(destroyed);
        addLog(
          next,
          faction,
          'combat',
          `☄️ Death Star Superlaser vaporizes ${getCardDef(destroyed.defId).name}!`
        );
      } else if (opp.capitalShips.length > 1) {
        next.prompt = {
          type: 'destroy-enemy-ship',
          faction,
          sourceName: 'Death Star Superlaser',
        };
      } else {
        dealDirectDamageToBase(next, faction, 4, 'Death Star Superlaser', false);
      }
      break;
    case 'rodia-repair':
      next.turnPool.resources -= 2;
      repairBase(next, faction, 2, 'Rodia');
      break;
    default:
      return state;
  }

  next.version++;
  return next;
}

export function resolveInquisitorChoice(
  state: StarWarsDeckState,
  choice: 'attack' | 'resource' | 'force'
): StarWarsDeckState {
  if (state.winner || state.prompt?.type !== 'choice-inquisitor') return state;
  const next = cloneState(state);
  const { faction, cardUid, cardName } = next.prompt as Extract<
    NonNullable<StarWarsDeckState['prompt']>,
    { type: 'choice-inquisitor' }
  >;
  const player = getPlayer(next, faction);
  next.prompt = null;

  if (choice === 'attack') {
    const card = player.inPlay.find((c) => c.uid === cardUid);
    if (card) {
      card.bonusAttack += 1;
    } else {
      next.turnPool.bonusAttack += 1;
    }
    addLog(next, faction, 'play', `${cardName} chooses +1 Attack.`);
  } else if (choice === 'resource') {
    next.turnPool.resources += 1;
    addLog(next, faction, 'play', `${cardName} chooses +1 Resource.`);
  } else {
    moveForce(next, faction, 1, cardName);
  }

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
  if (uniqueUids.length !== prompt.count) return state;

  const next = cloneState(state);
  const player = getPlayer(next, prompt.faction);
  const discardedNames: string[] = [];

  for (const uid of uniqueUids) {
    const idx = player.hand.findIndex((c) => c.uid === uid);
    if (idx === -1) return state;
    const [removed] = player.hand.splice(idx, 1);
    player.discard.push(removed);
    discardedNames.push(getCardDef(removed.defId).name);
  }

  next.prompt = null;
  addLog(next, prompt.faction, 'play', `${player.name} discards: ${discardedNames.join(', ')}.`);
  flushPendingStartPrompts(next);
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
    next.exiled.push(removed);
    exiledNames.push(getCardDef(removed.defId).name);
  }

  next.prompt = null;
  if (exiledNames.length > 0) {
    addLog(next, prompt.faction, 'play', `${player.name} exiles: ${exiledNames.join(', ')}.`);
  } else {
    addLog(next, prompt.faction, 'play', `${player.name} chose not to exile any cards.`);
  }
  flushPendingStartPrompts(next);
  next.version++;
  return next;
}

export function resolveFreeAcquire(
  state: StarWarsDeckState,
  cardUid: string | null
): StarWarsDeckState {
  if (state.winner || state.prompt?.type !== 'free-acquire') return state;
  const prompt = state.prompt;
  const next = cloneState(state);
  const player = getPlayer(next, prompt.faction);

  if (cardUid) {
    const idx = next.galaxyRow.findIndex((c) => c.uid === cardUid);
    if (idx === -1) return state;
    const def = getCardDef(next.galaxyRow[idx].defId);
    if (def.affiliation !== prompt.faction && def.affiliation !== 'neutral') return state;
    if (prompt.maxCost !== null && def.cost > prompt.maxCost) return state;

    const [acquired] = next.galaxyRow.splice(idx, 1);
    player.discard.push(acquired);
    replenishGalaxyRow(next);
    next.canUndo = false;
    addLog(next, prompt.faction, 'buy', `${player.name} acquires ${def.name} for free!`);
  }

  next.prompt = null;
  flushPendingStartPrompts(next);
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
  flushPendingStartPrompts(next);
  next.version++;
  return next;
}

export function resolveScryOwnDeck(
  state: StarWarsDeckState,
  discardIt: boolean
): StarWarsDeckState {
  if (state.winner || state.prompt?.type !== 'scry-own-deck') return state;
  const prompt = state.prompt;
  const next = cloneState(state);
  const player = getPlayer(next, prompt.faction);
  const card = prompt.card;

  if (discardIt) {
    player.discard.push(card);
    addLog(next, prompt.faction, 'play', `Scouted & discarded ${getCardDef(card.defId).name}.`);
  } else {
    player.deck.push(card);
    addLog(next, prompt.faction, 'play', `Scouted & kept ${getCardDef(card.defId).name} on top of deck.`);
  }
  next.prompt = null;
  next.version++;
  return next;
}

export function resolveRecoverUnique(
  state: StarWarsDeckState,
  cardUid: string | null
): StarWarsDeckState {
  if (state.winner || state.prompt?.type !== 'recover-unique') return state;
  const prompt = state.prompt;
  const next = cloneState(state);
  const player = getPlayer(next, prompt.faction);

  if (cardUid) {
    const idx = player.discard.findIndex((c) => c.uid === cardUid);
    if (idx === -1) return state;
    const def = getCardDef(player.discard[idx].defId);
    if (!def.unique) return state;
    const [card] = player.discard.splice(idx, 1);
    player.hand.push(card);
    addLog(next, prompt.faction, 'play', `Millennium Falcon returns ${def.name} to hand!`);
  }

  next.prompt = null;
  next.version++;
  return next;
}

export function resolveDestroyEnemyShip(
  state: StarWarsDeckState,
  shipUid: string
): StarWarsDeckState {
  if (state.winner || state.prompt?.type !== 'destroy-enemy-ship') return state;
  const prompt = state.prompt;
  const next = cloneState(state);
  const opp = getOpponent(next, prompt.faction);
  const idx = opp.capitalShips.findIndex((s) => s.uid === shipUid);
  if (idx === -1) return state;

  const [destroyed] = opp.capitalShips.splice(idx, 1);
  destroyed.damage = 0;
  opp.discard.push(destroyed);
  addLog(
    next,
    prompt.faction,
    'combat',
    `💥 ${prompt.sourceName} destroys ${getCardDef(destroyed.defId).name}!`
  );
  next.prompt = null;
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
    if ((def.affiliation !== prompt.faction && def.affiliation !== 'neutral') || def.cost > prompt.maxCost) {
      return state;
    }
    const [card] = next.galaxyDiscard.splice(idx, 1);
    player.discard.push(card);
    addLog(next, prompt.faction, 'buy', `Jawa Scavenger salvages ${def.name} from Galaxy Discard!`);
  }

  next.prompt = null;
  next.version++;
  return next;
}

export function resolveExileGalaxyRow(
  state: StarWarsDeckState,
  cardUid: string | null
): StarWarsDeckState {
  if (state.winner || state.prompt?.type !== 'exile-galaxy-row') return state;
  const prompt = state.prompt;
  const next = cloneState(state);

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
      `${prompt.sourceName} clears ${getCardDef(removed.defId).name} from the Galaxy Row.`
    );
  }

  next.prompt = null;
  next.version++;
  return next;
}

export function canPurchaseGalaxyCard(state: StarWarsDeckState, cardUid: string): boolean {
  if (state.winner || state.prompt) return false;
  const card = state.galaxyRow.find((c) => c.uid === cardUid);
  if (!card) return false;
  const def = getCardDef(card.defId);
  if (def.affiliation !== state.activeFaction && def.affiliation !== 'neutral') return false;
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

  let destLabel = 'discard';
  if (next.turnPool.nextBuyToHand) {
    next.turnPool.nextBuyToHand = false;
    player.hand.push(card);
    destLabel = 'hand';
  } else if (
    def.affiliation === 'neutral' &&
    player.activeBase &&
    getBaseDef(player.activeBase.defId).abilityId === 'jedha-neutral-hand' &&
    !player.activeBase.passiveUsedThisTurn
  ) {
    player.activeBase.passiveUsedThisTurn = true;
    player.hand.push(card);
    destLabel = 'hand (Jedha)';
  } else if (next.turnPool.nextBuyToTop) {
    next.turnPool.nextBuyToTop = false;
    player.deck.push(card);
    destLabel = 'top of deck';
  } else {
    player.discard.push(card);
  }

  // Tatooine neutral rebate
  if (
    def.affiliation === 'neutral' &&
    player.activeBase &&
    getBaseDef(player.activeBase.defId).abilityId === 'tatooine-neutral-rebate' &&
    !player.activeBase.passiveUsedThisTurn
  ) {
    player.activeBase.passiveUsedThisTurn = true;
    next.turnPool.resources += 1;
    addLog(next, faction, 'base', `Tatooine rebate → +1 Resource.`);
  }

  replenishGalaxyRow(next);
  next.canUndo = false;
  addLog(next, faction, 'buy', `${player.name} purchases ${def.name} (${cost} Res → ${destLabel}).`);
  next.version++;
  return next;
}

export function canPurchaseOuterRimPilot(state: StarWarsDeckState): boolean {
  if (state.winner || state.prompt) return false;
  if (state.outerRimPilots.length === 0) return false;
  return state.turnPool.resources >= 2;
}

export function purchaseOuterRimPilot(state: StarWarsDeckState): StarWarsDeckState {
  if (!canPurchaseOuterRimPilot(state)) return state;
  const next = cloneState(state);
  const faction = next.activeFaction;
  const player = getPlayer(next, faction);
  const card = next.outerRimPilots.pop();
  if (!card) return state;

  next.turnPool.resources -= 2;

  let destLabel = 'discard';
  if (next.turnPool.nextBuyToHand) {
    next.turnPool.nextBuyToHand = false;
    player.hand.push(card);
    destLabel = 'hand';
  } else if (
    player.activeBase &&
    getBaseDef(player.activeBase.defId).abilityId === 'jedha-neutral-hand' &&
    !player.activeBase.passiveUsedThisTurn
  ) {
    player.activeBase.passiveUsedThisTurn = true;
    player.hand.push(card);
    destLabel = 'hand (Jedha)';
  } else if (next.turnPool.nextBuyToTop) {
    next.turnPool.nextBuyToTop = false;
    player.deck.push(card);
    destLabel = 'top of deck';
  } else {
    player.discard.push(card);
  }

  if (
    player.activeBase &&
    getBaseDef(player.activeBase.defId).abilityId === 'tatooine-neutral-rebate' &&
    !player.activeBase.passiveUsedThisTurn
  ) {
    player.activeBase.passiveUsedThisTurn = true;
    next.turnPool.resources += 1;
    addLog(next, faction, 'base', `Tatooine rebate → +1 Resource.`);
  }

  addLog(next, faction, 'buy', `${player.name} purchases Outer Rim Pilot (2 Res → ${destLabel}).`);
  next.version++;
  return next;
}

export function getReadyUnitAttack(state: StarWarsDeckState, isTargetGalaxyRow: boolean): number {
  const player = getPlayer(state, state.activeFaction);
  const unitSum = player.inPlay
    .filter((c) => !c.attacked)
    .reduce((sum, c) => sum + getEffectiveCardAttack(state, c, isTargetGalaxyRow), 0);
  return unitSum + state.turnPool.bonusAttack;
}

export function getReadyTotalAttack(state: StarWarsDeckState): number {
  const player = getPlayer(state, state.activeFaction);
  const unitSum = player.inPlay
    .filter((c) => !c.attacked)
    .reduce((sum, c) => sum + getEffectiveCardAttack(state, c, false), 0);
  const shipSum = player.capitalShips
    .filter((c) => !c.attacked)
    .reduce((sum, c) => sum + getEffectiveCardAttack(state, c, false), 0);
  return unitSum + shipSum + state.turnPool.bonusAttack;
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
  const enemyFaction = otherFaction(state.activeFaction);
  const validAffiliation =
    def.affiliation === enemyFaction ||
    (state.settings.allowAttackNeutral && def.affiliation === 'neutral');
  if (!validAffiliation) return false;

  const targetVal = def.targetValue ?? def.cost;
  const player = getPlayer(state, state.activeFaction);

  if (attackerUids && attackerUids.length > 0) {
    let total = 0;
    for (const uid of attackerUids) {
      const unit = player.inPlay.find((c) => c.uid === uid && !c.attacked);
      if (!unit) return false;
      total += getEffectiveCardAttack(state, unit, true);
    }
    return total + state.turnPool.bonusAttack >= targetVal;
  }

  return getReadyUnitAttack(state, true) >= targetVal;
}

/**
 * Picks a smart minimal set of ready Units whose attack meets or exceeds targetVal.
 * Prioritizes Bounty Hunter units (+2 vs Galaxy Row) first!
 */
export function selectMinimalAttackersForRow(
  state: StarWarsDeckState,
  targetVal: number
): { unitUids: string[]; useBonusAttack: boolean } | null {
  const player = getPlayer(state, state.activeFaction);
  const readyUnits = player.inPlay
    .filter((c) => !c.attacked && getEffectiveCardAttack(state, c, true) > 0)
    .sort((a, b) => {
      const aBounty = getCardDef(a.defId).effect === 'bounty-bonus-attack-2' ? 1 : 0;
      const bBounty = getCardDef(b.defId).effect === 'bounty-bonus-attack-2' ? 1 : 0;
      if (bBounty !== aBounty) return bBounty - aBounty;
      return getEffectiveCardAttack(state, a, true) - getEffectiveCardAttack(state, b, true);
    });

  // Try exact/minimal sum with greedy smallest-overshoot subset (n is small, <= 12)
  let bestUids: string[] | null = null;
  let bestSum = Infinity;
  let bestUseBonus = false;

  const search = (index: number, currentUids: string[], currentSum: number) => {
    if (currentSum >= targetVal) {
      if (
        currentSum < bestSum ||
        (currentSum === bestSum && (!bestUids || currentUids.length < bestUids.length))
      ) {
        bestSum = currentSum;
        bestUids = [...currentUids];
        bestUseBonus = false;
      }
      return;
    }
    if (currentSum + state.turnPool.bonusAttack >= targetVal && state.turnPool.bonusAttack > 0) {
      const totalWithBonus = currentSum + state.turnPool.bonusAttack;
      if (totalWithBonus < bestSum) {
        bestSum = totalWithBonus;
        bestUids = [...currentUids];
        bestUseBonus = true;
      }
    }
    if (index >= readyUnits.length || currentUids.length >= 6) return;
    const u = readyUnits[index];
    const atk = getEffectiveCardAttack(state, u, true);
    search(index + 1, [...currentUids, u.uid], currentSum + atk);
    search(index + 1, currentUids, currentSum);
  };

  search(0, [], 0);
  if (bestUids) {
    return { unitUids: bestUids, useBonusAttack: bestUseBonus };
  }

  // Fallback: commit all ready units + bonus attack
  const allUids = readyUnits.map((u) => u.uid);
  const allSum = readyUnits.reduce((s, u) => s + getEffectiveCardAttack(state, u, true), 0);
  if (allSum + state.turnPool.bonusAttack >= targetVal) {
    return { unitUids: allUids, useBonusAttack: allSum < targetVal };
  }
  return null;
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

  if (explicitAttackerUids && explicitAttackerUids.length > 0) {
    chosenUids = explicitAttackerUids;
    const sum = chosenUids.reduce((acc, uid) => {
      const u = player.inPlay.find((c) => c.uid === uid && !c.attacked);
      return acc + (u ? getEffectiveCardAttack(next, u, true) : 0);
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

  for (const uid of chosenUids) {
    const unit = player.inPlay.find((c) => c.uid === uid);
    if (unit) unit.attacked = true;
  }
  if (useBonus) {
    next.turnPool.bonusAttack = 0;
  }

  // Remove defeated card & replenish Galaxy Row
  next.galaxyRow.splice(targetIdx, 1);
  next.galaxyDiscard.push(targetCard);
  replenishGalaxyRow(next);
  next.canUndo = false;

  const verb = faction === 'empire' ? 'Bounty Hunts' : 'Sabotages';
  const reward = targetDef.reward;
  addLog(
    next,
    faction,
    'combat',
    `🎯 ${player.name} ${verb} ${targetDef.name} (Target ${targetVal}) → ${reward?.summary ?? 'Cleared'}.`
  );

  // Grant printed reward
  if (reward) {
    if (reward.resources) next.turnPool.resources += reward.resources;
    if (reward.force) moveForce(next, faction, reward.force, `${targetDef.name} reward`);
    if (reward.draw) drawCards(next, faction, reward.draw);
    if (reward.repair) repairBase(next, faction, reward.repair, `${targetDef.name} reward`);
  }

  // Passive triggers on defeating a Galaxy Row card
  const hasBoba = player.inPlay.some((c) => getCardDef(c.defId).effect === 'bounty-draw-1');
  if (hasBoba) {
    const drawn = drawCards(next, faction, 1);
    if (drawn > 0) addLog(next, faction, 'play', `Boba Fett bounty trigger → drew 1 card!`);
  }

  const interdictors = player.capitalShips.filter(
    (s) => getCardDef(s.defId).effect === 'ship-bounty-reward-1'
  ).length;
  if (interdictors > 0) {
    next.turnPool.resources += interdictors;
    addLog(next, faction, 'play', `Interdictor trigger → +${interdictors} Resource.`);
  }

  if (player.activeBase) {
    const baseDef = getBaseDef(player.activeBase.defId);
    if (baseDef.abilityId === 'kafrene-bounty-bonus') {
      next.turnPool.resources += 1;
      moveForce(next, faction, 1, 'Ring of Kafrene');
      addLog(next, faction, 'base', `Ring of Kafrene trigger → +1 Resource & +1 Force.`);
    } else if (baseDef.abilityId === 'yavin4-sabotage-dmg') {
      dealDirectDamageToBase(next, faction, 2, 'Yavin 4 Sabotage', false);
    }
  }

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

  let totalAttack = 0;
  const committedNames: string[] = [];

  if (explicitAttackerUids && explicitAttackerUids.length > 0) {
    for (const uid of explicitAttackerUids) {
      const unit = player.inPlay.find((c) => c.uid === uid && !c.attacked);
      const ship = player.capitalShips.find((c) => c.uid === uid && !c.attacked);
      const card = unit ?? ship;
      if (!card) return state;
      const atk = getEffectiveCardAttack(next, card, false);
      card.attacked = true;
      totalAttack += atk;
      committedNames.push(getCardDef(card.defId).name);
    }
    if (next.turnPool.bonusAttack > 0) {
      totalAttack += next.turnPool.bonusAttack;
      next.turnPool.bonusAttack = 0;
    }
  } else {
    // Commit all ready Units & Capital Ships with attack > 0
    for (const unit of player.inPlay) {
      if (!unit.attacked) {
        const atk = getEffectiveCardAttack(next, unit, false);
        if (atk > 0) {
          unit.attacked = true;
          totalAttack += atk;
          committedNames.push(getCardDef(unit.defId).name);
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
        }
      }
    }
    if (next.turnPool.bonusAttack > 0) {
      totalAttack += next.turnPool.bonusAttack;
      next.turnPool.bonusAttack = 0;
    }
  }

  if (totalAttack <= 0) return state;

  let remainingDmg = totalAttack;
  const sourceSummary = committedNames.length <= 2 ? committedNames.join(' + ') : `${committedNames.length} attackers`;

  // Apply damage to Capital Ships first (targeted ship first, then any remaining ships in order)
  if (opp.capitalShips.length > 0) {
    const orderedIndices: number[] = [];
    if (targetShipUid) {
      const tIdx = opp.capitalShips.findIndex((s) => s.uid === targetShipUid);
      if (tIdx !== -1) orderedIndices.push(tIdx);
    }
    for (let i = 0; i < opp.capitalShips.length; i++) {
      if (!orderedIndices.includes(i)) orderedIndices.push(i);
    }

    const destroyedUids = new Set<string>();
    for (const idx of orderedIndices) {
      if (remainingDmg <= 0) break;
      const ship = opp.capitalShips[idx];
      const shipDef = getCardDef(ship.defId);
      const shipHp = shipDef.hp ?? 3;
      const needed = Math.max(0, shipHp - ship.damage);
      const dealt = Math.min(remainingDmg, needed);
      ship.damage += dealt;
      remainingDmg -= dealt;

      if (ship.damage >= shipHp) {
        destroyedUids.add(ship.uid);
        addLog(
          next,
          faction,
          'combat',
          `💥 ${player.name} destroys ${shipDef.name} (${dealt} dmg from ${sourceSummary})!`
        );
      } else {
        addLog(
          next,
          faction,
          'combat',
          `⚔️ ${player.name} deals ${dealt} damage to ${shipDef.name} (${ship.damage}/${shipHp}).`
        );
      }
    }

    if (destroyedUids.size > 0) {
      const survivors: CardInstance[] = [];
      for (const s of opp.capitalShips) {
        if (destroyedUids.has(s.uid)) {
          s.damage = 0;
          opp.discard.push(s);
        } else {
          survivors.push(s);
        }
      }
      opp.capitalShips = survivors;
    }
  }

  // Overflow damage hits the opponent's Active Base
  if (remainingDmg > 0 && opp.activeBase) {
    dealDirectDamageToBase(next, faction, remainingDmg, sourceSummary, true);
  }

  next.version++;
  return next;
}

export function endTurn(state: StarWarsDeckState): StarWarsDeckState {
  if (state.winner || state.prompt) return state;
  const next = cloneState(state);
  const faction = next.activeFaction;
  const player = getPlayer(next, faction);

  // Move remaining hand and played units to discard (Capital Ships remain in play!)
  for (const c of player.hand) {
    c.attacked = false;
    c.abilityUsed = false;
    c.bonusAttack = 0;
    player.discard.push(c);
  }
  for (const c of player.inPlay) {
    c.attacked = false;
    c.abilityUsed = false;
    c.bonusAttack = 0;
    player.discard.push(c);
  }
  player.hand = [];
  player.inPlay = [];

  // Draw fresh hand of 5 cards
  drawCards(next, faction, HAND_SIZE);

  // Advance to next player's turn
  next.activeFaction = otherFaction(faction);
  next.turn += 1;
  beginTurn(next);
  next.version++;
  return next;
}
