import {
  nextStateRandom,
  resolveGameSeed,
  shuffleArray,
} from '../../hub/random';
import {
  ALL_KINGDOM_CARDS,
  BASE_KINGDOM_CARDS,
  FACTION_CARDS,
  FACTIONS,
  getFactionBasicDeckIds,
  HQ_CARDS,
  LOCATION_ORDER,
  LOCATIONS,
  REGION_IDS,
  REGIONS,
  TACTICS,
  WILD_KINGDOM_CARDS,
} from './data';
import {
  CardInstance,
  CommandKind,
  CouncilId,
  FactionCardDef,
  LocationId,
  OkcAction,
  OkcConfig,
  OkcPlayerState,
  OkcState,
  RegionId,
  Trait,
} from './types';

const COUNCIL_BY_SUIT: Record<'coins' | 'books' | 'swords', CouncilId> = {
  coins: 'relics',
  books: 'secrets',
  swords: 'oaths',
};

function addLog(
  state: OkcState,
  season: 'Spring' | 'Summer' | 'Autumn' | 'Winter' | 'Setup',
  text: string,
  playerId?: string,
) {
  const player = playerId
    ? state.players.find((p) => p.id === playerId)
    : undefined;
  state.log.push({
    id: state.log.length + 1,
    round: state.round,
    season,
    text,
    faction: player?.faction,
  });
  if (state.log.length > 160) {
    state.log.splice(0, state.log.length - 160);
  }
}

export function gainInfluence(
  state: OkcState,
  player: OkcPlayerState,
  amount: number,
  allowDouble = true,
): number {
  if (amount <= 0) return 0;
  const finalAmt =
    allowDouble && state.unnaturalAbundanceThisRound ? amount * 2 : amount;
  player.influence += finalAmt;
  return finalAmt;
}

export function playerHasKingdom(
  player: OkcPlayerState,
  defId: string,
): boolean {
  return (
    player.occupiedKingdom.some((s) => s.kingdomDefId === defId) ||
    player.supplyKingdom.some((s) => s.defId === defId)
  );
}

export function playerHasHq(player: OkcPlayerState, defId: string): boolean {
  return player.hqs.some((h) => h.defId === defId);
}

export function getEffectiveCardDef(card: CardInstance): FactionCardDef {
  const base = FACTION_CARDS[card.defId];
  if (!card.copiedDefId) return base;
  const copied = FACTION_CARDS[card.copiedDefId];
  if (!copied) return base;
  // Ritual of the Tooth adds printed Strength/Traits/Commands; Shapeshifter's Mirror keeps base Strength
  if (card.defId === 'gathering_adv_ritual_tooth') {
    return {
      ...base,
      strength: base.strength + copied.strength,
      traits: Array.from(new Set([...base.traits, ...copied.traits])),
      commands: Array.from(new Set([...base.commands, ...copied.commands])),
    };
  }
  return {
    ...copied,
    id: base.id,
    faction: base.faction,
    title: `${base.title} (${copied.title})`,
    strength: base.strength,
    sheetIndex: base.sheetIndex,
  };
}

export function isCardBlankedInRegion(
  state: OkcState,
  ownerId: string,
  card: CardInstance,
  region?: RegionId,
): boolean {
  if (!region) return false;
  // Poisoner's Ball placed by an opponent blanks printed info except Strength & Archetype
  const poison = state.regionAttachments[region].some(
    (a) => a.defId === 'kg_poisoners_ball' && a.ownerId !== ownerId,
  );
  if (poison) return true;
  // Guerrilla Fighters Active from an opponent blanks non-Heir cards
  const def = getEffectiveCardDef(card);
  if (def.archetype !== 'heir') {
    const oppGuerrilla = state.regionCards[region].some(
      (rc) =>
        rc.revealed &&
        rc.ownerId !== ownerId &&
        rc.card.defId === 'uprising_adv_guerrilla',
    );
    if (oppGuerrilla) return true;
  }
  return false;
}

export function getCardTraits(
  state: OkcState,
  player: OkcPlayerState,
  card: CardInstance,
  region?: RegionId,
): Trait[] {
  const def = getEffectiveCardDef(card);
  const blanked = isCardBlankedInRegion(state, player.id, card, region);
  const set = new Set<Trait>(blanked ? [] : def.traits);
  for (const t of card.tempTraits) set.add(t);
  if (playerHasKingdom(player, 'kg_adventuring_party')) set.add('pathfinder');
  if (playerHasHq(player, 'hq_new_havens_harbour')) set.add('invulnerable');
  if (def.archetype === 'heir' && player.heirsResilientThisRound) {
    set.add('resilient');
  }
  if (state.arrowsBlankResilientThisRound) {
    set.delete('resilient');
  }
  return Array.from(set);
}

export function getCardCommands(
  state: OkcState,
  player: OkcPlayerState,
  card: CardInstance,
  region?: RegionId,
): CommandKind[] {
  const def = getEffectiveCardDef(card);
  const blanked = isCardBlankedInRegion(state, player.id, card, region);
  const set = new Set<CommandKind>(blanked ? [] : def.commands);
  for (const c of card.tempCommands) set.add(c);
  if (def.archetype === 'trader' && playerHasHq(player, 'hq_wandering_embassy')) {
    set.add('flank');
  }
  if (def.archetype === 'heir') {
    if (playerHasKingdom(player, 'kg_the_great_wing')) set.add('flank');
    if (player.heirsDeadlyThisRound) set.add('deadly');
    if (playerHasKingdom(player, 'kg_assassins_guild')) {
      set.add('deadly');
      set.add('retreat');
    }
    if (playerHasKingdom(player, 'kg_siege_commander')) set.add('deploy_1');
  }
  if (
    (def.archetype === 'follower' || def.archetype === 'cavalry') &&
    playerHasKingdom(player, 'kg_countryside_reservists')
  ) {
    set.add('deploy_1');
  }
  return Array.from(set);
}

export function getCardVotes(
  state: OkcState,
  player: OkcPlayerState,
  card: CardInstance,
): number {
  const def = getEffectiveCardDef(card);
  let v = def.votes;
  if (v === 0 && playerHasHq(player, 'hq_royal_bank')) {
    v += 1;
  }
  if (def.archetype === 'follower' && playerHasKingdom(player, 'kg_tin_crowns')) {
    v += state.orderTrack[0] === player.id ? 1 : 2;
  }
  return v;
}

export function getCardLore(
  _state: OkcState,
  player: OkcPlayerState,
  card: CardInstance,
): number {
  const def = getEffectiveCardDef(card);
  let l = def.lore;
  if (def.lore === 1 && playerHasKingdom(player, 'kg_endless_library')) {
    l += 1;
  }
  return l;
}

export function getMaxKingdomSlots(player: OkcPlayerState): number {
  let slots = 2;
  if (playerHasHq(player, 'hq_moonshine_cove')) slots += 1;
  if (playerHasKingdom(player, 'wkg_islands_in_sky')) slots += 4;
  return slots;
}

export function getBidStrength(
  state: OkcState,
  player: OkcPlayerState,
  card: CardInstance,
): number {
  if (
    state.royalSealTriggeredBy &&
    state.royalSealTriggeredBy !== player.id
  ) {
    return 0;
  }
  const def = getEffectiveCardDef(card);
  let s = def.strength;
  if (playerHasKingdom(player, 'kg_white_watchtowers')) s += 5;
  return s;
}

export function getOccupyingStrength(
  victim: OkcPlayerState,
  slotIndex: number,
): number {
  const slot = victim.occupiedKingdom[slotIndex];
  if (!slot) return 999;
  if (playerHasKingdom(victim, 'wkg_islands_in_sky') && slotIndex >= 2) {
    return 10;
  }
  let s = getEffectiveCardDef(slot.occupyingCard).strength;
  if (playerHasKingdom(victim, 'kg_white_watchtowers')) s += 5;
  return s;
}

export function canStealKingdomSlot(
  state: OkcState,
  thief: OkcPlayerState,
  bidCard: CardInstance,
  victim: OkcPlayerState,
  slotIndex: number,
): boolean {
  if (thief.id === victim.id) return false;
  if (playerHasKingdom(thief, 'kg_white_watchtowers')) return false;
  const slot = victim.occupiedKingdom[slotIndex];
  if (!slot || slot.isMoonshineSlot) return false;

  const bidDef = getEffectiveCardDef(bidCard);
  let attackStr = getBidStrength(state, thief, bidCard);
  if (playerHasKingdom(thief, 'kg_emboldened_brigands')) attackStr += 3;

  // Champion site-of-power cards treat Occupying card Strength as 0!
  const occStr =
    bidDef.archetype === 'champion' ? 0 : getOccupyingStrength(victim, slotIndex);
  return attackStr > occStr;
}

export function getCouncilVotes(
  state: OkcState,
  council: CouncilId,
  playerId: string,
): number {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return 0;
  const hasBringerInAnyCouncil = (['relics', 'secrets', 'oaths'] as CouncilId[]).some(
    (cid) =>
      state.councils[cid].some(
        (e) =>
          e.ownerId === playerId &&
          e.card?.defId === 'gathering_adv_bringer_word',
      ),
  );
  let total = 0;
  for (const entry of state.councils[council]) {
    if (entry.ownerId !== playerId) continue;
    if (entry.isMarker) {
      // Syndicate markers always count +1; Bringer markers count while Bringer is in a Council
      if (playerHasHq(player, 'hq_the_syndicate') || hasBringerInAnyCouncil) {
        total += 1;
      }
    } else if (entry.card) {
      total += getCardVotes(state, player, entry.card);
    }
  }
  return total;
}

export function computeClashStrength(
  state: OkcState,
  region: RegionId,
  playerId: string,
): number {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return 0;
  const activeCards = state.regionCards[region].filter(
    (rc) => rc.ownerId === playerId && rc.revealed,
  );
  let str = 0;
  for (const rc of activeCards) {
    str += getEffectiveCardDef(rc.card).strength;
  }
  const isFirstClash = !state.supportersUsedClashRegions.includes(region);
  if (isFirstClash) {
    const supCount = state.regionSupporters[region][playerId] ?? 0;
    const perSup = player.stonesBonusThisRound ? 2 : 1;
    str += supCount * perSup;

    if (
      playerHasKingdom(player, 'wkg_the_wyrm') &&
      player.heraldLocation &&
      LOCATIONS[player.heraldLocation].region === region
    ) {
      str += 5;
    }
  }

  // Ruined Citadel placed by an opponent halves total Strength (rounded up)
  const oppCitadel = state.regionAttachments[region].some(
    (a) => a.defId === 'kg_ruined_citadel' && a.ownerId !== playerId,
  );
  if (oppCitadel && str > 0) {
    str = Math.ceil(str / 2);
  }
  return str;
}

function drawCardsUpToTarget(
  state: OkcState,
  player: OkcPlayerState,
  maxDrawCount?: number,
) {
  const target = player.handSize;
  let drawn = 0;
  const cap = maxDrawCount ?? 99;
  while (player.hand.length < target && drawn < cap) {
    if (player.deck.length === 0) {
      if (player.discard.length === 0) break;
      // Attrition!
      player.deck = shuffleArray(player.discard, () => nextStateRandom(state));
      player.discard = [];
      const benefactorIdx = player.supplyKingdom.findIndex(
        (s) => s.defId === 'kg_mysterious_benefactor',
      );
      if (benefactorIdx >= 0) {
        const [removed] = player.supplyKingdom.splice(benefactorIdx, 1);
        state.kingdomDiscard.push(removed.defId);
        addLog(
          state,
          'Spring',
          `${player.name} discarded Mysterious Benefactor to prevent Attrition!`,
          player.id,
        );
      } else {
        player.handSize = Math.max(3, player.handSize - 1);
        addLog(
          state,
          'Spring',
          `Attrition! ${player.name} reshuffled their Discard Pile — Hand Size is now ${player.handSize}.`,
          player.id,
        );
      }
      if (player.hand.length >= player.handSize) break;
    }
    const nextCard = player.deck.shift();
    if (!nextCard) break;
    player.hand.push(nextCard);
    drawn += 1;
  }
}

function ensureKingdomDeck(state: OkcState) {
  if (state.kingdomDeck.length === 0 && state.kingdomDiscard.length > 0) {
    state.kingdomDeck = shuffleArray(state.kingdomDiscard, () =>
      nextStateRandom(state),
    );
    state.kingdomDiscard = [];
  }
}

function refillGreatRoad(state: OkcState, initialSetup = false) {
  if (!initialSetup) {
    const toDiscard = state.greatRoadTakenCountThisRound > 0 ? 1 : 2;
    let discarded = 0;
    // Discard from rightmost Great Road slots [2 -> 1 -> 0 -> deck_top]
    for (let i = 2; i >= 0 && discarded < toDiscard; i--) {
      if (state.greatRoad[i]) {
        state.kingdomDiscard.push(state.greatRoad[i]!);
        state.greatRoad[i] = null;
        discarded++;
      }
    }
    if (discarded < toDiscard && state.kingdomDeck.length > 0) {
      state.kingdomDiscard.push(state.kingdomDeck.shift()!);
    }
    // Slide remaining cards rightmost
    const remaining = state.greatRoad.filter((x): x is string => x !== null);
    state.greatRoad = [null, null, null];
    let writeIdx = 2;
    for (let i = remaining.length - 1; i >= 0; i--) {
      state.greatRoad[writeIdx--] = remaining[i];
    }
  }
  // Fill empty slots from right to left [2, 1, 0]
  for (let i = 2; i >= 0; i--) {
    if (!state.greatRoad[i]) {
      ensureKingdomDeck(state);
      state.greatRoad[i] = state.kingdomDeck.shift() ?? null;
    }
  }
  ensureKingdomDeck(state);
}

export function createOkcGame(config: OkcConfig): OkcState {
  const seed = resolveGameSeed(config.seed);
  const rngHolder = { seed, rng: seed };

  const wildCount = config.wildKingdomCount ?? 0;
  let kingdomIds: string[];
  if (wildCount > 0) {
    const shuffledWild = shuffleArray(
      WILD_KINGDOM_CARDS.map((c) => c.id),
      () => nextStateRandom(rngHolder),
    ).slice(0, wildCount);
    const shuffledBase = shuffleArray(
      BASE_KINGDOM_CARDS.map((c) => c.id),
      () => nextStateRandom(rngHolder),
    ).slice(0, Math.max(0, 30 - shuffledWild.length));
    kingdomIds = shuffleArray(
      [...shuffledWild, ...shuffledBase],
      () => nextStateRandom(rngHolder),
    );
  } else {
    kingdomIds = shuffleArray(
      BASE_KINGDOM_CARDS.map((c) => c.id),
      () => nextStateRandom(rngHolder),
    );
  }

  let uidSeq = 1;
  const players: OkcPlayerState[] = config.players.map((pCfg) => {
    const basic = getFactionBasicDeckIds(pCfg.faction);
    const makeCard = (defId: string): CardInstance => ({
      uid: `c_${uidSeq++}_${defId}`,
      defId,
      ownerId: pCfg.id,
      originalFaction: pCfg.faction,
      deployInfluence: 0,
      tempCommands: [],
      tempTraits: [],
    });

    const heirCard = makeCard(basic.heirId);
    const shuffledDeck = shuffleArray(
      basic.deckIds.map(makeCard),
      () => nextStateRandom(rngHolder),
    );
    const hand = [heirCard, ...shuffledDeck.splice(0, 5)];

    const locMarkers: Record<LocationId, number> = {
      castle: 0,
      wilderness: 0,
      harvest_field: 0,
      battlefield: 0,
      shrine: 0,
      necropolis: 0,
    };

    return {
      id: pCfg.id,
      name: pCfg.name,
      faction: pCfg.faction,
      isAi: pCfg.isAi,
      aiDifficulty: pCfg.aiDifficulty ?? 'normal',
      influence: 0,
      lore: 0,
      handSize: 6,
      deck: shuffledDeck,
      hand,
      discard: [],
      lost: [],
      burned: [],
      siteOfPowerCards: [...basic.siteCardIds],
      siteOfPowerHqs: [...basic.siteHqIds],
      hqs: [],
      tactics: basic.tacticIds.map((tid) => ({
        defId: tid,
        exhausted: false,
        burned: false,
        markers: TACTICS[tid].setupMarkers ?? 0,
      })),
      occupiedKingdom: [],
      supplyKingdom: [],
      heraldLocation: null,
      supportersReady: 5,
      supportersLost: 0,
      bidCard: null,
      bidResolved: false,
      governedThisRound: false,
      journeyedThisRound: false,
      usedCouncilSecrets: false,
      usedCouncilOaths: false,
      usedFavourThisRound: 0,
      usedSimulacrumThisRound: false,
      passedStep: false,
      heirsResilientThisRound: false,
      heirsDeadlyThisRound: false,
      eliminateBonusThisRound: false,
      stormsBonusThisRound: false,
      stonesBonusThisRound: false,
      secretMarkersByLocation: locMarkers,
    };
  });

  const orderTrack = shuffleArray(
    players.map((p) => p.id),
    () => nextStateRandom(rngHolder),
  );

  const emptyRegionSupporters = (): Record<string, number> =>
    Object.fromEntries(players.map((p) => [p.id, 0]));

  const state: OkcState = {
    seed,
    rng: rngHolder.rng,
    round: 1,
    maxRounds: config.maxRounds,
    wildKingdomCount: wildCount,
    phase: 'spring_bids',
    players,
    orderTrack,
    activePlayerId: orderTrack[0],
    kingdomDeck: kingdomIds,
    greatRoad: [null, null, null],
    kingdomDiscard: [],
    kingdomBurned: [],
    regionCards: { highlands: [], plateau: [], lowlands: [] },
    regionSupporters: {
      highlands: emptyRegionSupporters(),
      plateau: emptyRegionSupporters(),
      lowlands: emptyRegionSupporters(),
    },
    regionAttachments: { highlands: [], plateau: [], lowlands: [] },
    locationAttachments: {
      castle: [],
      wilderness: [],
      harvest_field: [],
      battlefield: [],
      shrine: [],
      necropolis: [],
    },
    martialLawRegions: [],
    clashOrder: null,
    currentClashIndex: 0,
    supportersUsedClashRegions: [],
    tiedPlayerIds: [],
    tiebreakPlayed: {},
    pendingClashWinnerId: null,
    lastClashSummary: null,
    councils: { relics: [], secrets: [], oaths: [] },
    favourHolderId: null,
    favourUses: 3,
    arrowsBlankResilientThisRound: false,
    unnaturalAbundanceThisRound: false,
    bidQueue: [],
    greatRoadTakenCountThisRound: 0,
    royalSealTriggeredBy: null,
    winnerId: null,
    log: [],
  };

  refillGreatRoad(state, true);
  addLog(
    state,
    'Setup',
    `Year 1 begins (${config.maxRounds}-Round game, Seed #${seed}). Place secret Spring Bids for the Great Road!`,
  );
  return state;
}

function onKingdomCardAcquiredTrigger(
  state: OkcState,
  player: OkcPlayerState,
  kingdomDefId: string,
) {
  const kDef = ALL_KINGDOM_CARDS[kingdomDefId];
  if (!kDef) return;
  if (playerHasHq(player, 'hq_the_syndicate')) {
    const council = COUNCIL_BY_SUIT[kDef.suit];
    const existingMarkers = state.councils[council].filter(
      (e) => e.ownerId === player.id && e.isMarker,
    ).length;
    if (existingMarkers < 2) {
      state.councils[council].push({ ownerId: player.id, isMarker: true });
      addLog(
        state,
        'Spring',
        `${player.name}’s Syndicate placed a Vote Marker on ${council.toUpperCase()}.`,
        player.id,
      );
    }
  }
}

function occupyKingdomCardForPlayer(
  state: OkcState,
  player: OkcPlayerState,
  kingdomDefId: string,
  occupyingCard: CardInstance,
  replaceSlotIndex?: number,
  isMoonshineSlot = false,
) {
  if (isMoonshineSlot) {
    const existingIdx = player.occupiedKingdom.findIndex((s) => s.isMoonshineSlot);
    if (existingIdx >= 0) {
      const [old] = player.occupiedKingdom.splice(existingIdx, 1);
      if (old.kingdomDefId === 'kg_old_kings_signet') {
        player.handSize = Math.max(3, player.handSize - 1);
      }
      state.kingdomDiscard.push(old.kingdomDefId);
      player.hand.push(old.occupyingCard);
    }
    player.occupiedKingdom.push({
      kingdomDefId,
      occupyingCard,
      isMoonshineSlot: true,
    });
  } else if (playerHasKingdom(player, 'wkg_islands_in_sky') && player.occupiedKingdom.length >= 2) {
    // Islands in the Sky: discard occupying card, store protected at Strength 10
    player.discard.push(occupyingCard);
    player.occupiedKingdom.push({ kingdomDefId, occupyingCard });
  } else {
    const regularSlots = player.occupiedKingdom.filter((s) => !s.isMoonshineSlot);
    if (regularSlots.length >= 2) {
      const idx =
        replaceSlotIndex !== undefined &&
        player.occupiedKingdom[replaceSlotIndex] &&
        !player.occupiedKingdom[replaceSlotIndex].isMoonshineSlot
          ? replaceSlotIndex
          : player.occupiedKingdom.findIndex((s) => !s.isMoonshineSlot);
      if (idx >= 0) {
        const [old] = player.occupiedKingdom.splice(idx, 1);
        if (old.kingdomDefId === 'kg_old_kings_signet') {
          player.handSize = Math.max(3, player.handSize - 1);
        }
        state.kingdomDiscard.push(old.kingdomDefId);
        player.hand.push(old.occupyingCard);
      }
    }
    player.occupiedKingdom.push({ kingdomDefId, occupyingCard });
  }

  if (kingdomDefId === 'kg_old_kings_signet') {
    player.handSize += 1;
  }
  onKingdomCardAcquiredTrigger(state, player, kingdomDefId);
}

function recomputeBidQueue(state: OkcState) {
  state.bidQueue = state.players
    .filter((p) => !p.bidResolved && p.bidCard !== null)
    .map((p) => ({
      playerId: p.id,
      effectiveStrength: getBidStrength(state, p, p.bidCard!),
    }))
    .sort((a, b) => {
      if (b.effectiveStrength !== a.effectiveStrength) {
        return b.effectiveStrength - a.effectiveStrength;
      }
      return (
        state.orderTrack.indexOf(a.playerId) -
        state.orderTrack.indexOf(b.playerId)
      );
    });
  if (state.bidQueue.length > 0) {
    state.activePlayerId = state.bidQueue[0].playerId;
  }
}

function advanceTurnOrderStep(
  state: OkcState,
  onComplete: (st: OkcState) => void,
) {
  const nextId = state.orderTrack.find((pid) => {
    const p = state.players.find((pl) => pl.id === pid)!;
    return !p.passedStep;
  });
  if (nextId) {
    state.activePlayerId = nextId;
  } else {
    for (const p of state.players) p.passedStep = false;
    onComplete(state);
  }
}

function removeCardFromCouncil(
  state: OkcState,
  entry: { card?: CardInstance; ownerId: string; isMarker?: boolean },
  destination: 'discard' | 'top_deck' = 'discard',
) {
  if (!entry.card) return;
  const owner = state.players.find((p) => p.id === entry.ownerId);
  if (!owner) return;
  if (destination === 'top_deck') {
    owner.deck.unshift(entry.card);
    return;
  }
  if (
    playerHasHq(owner, 'hq_wandering_embassy') ||
    playerHasKingdom(owner, 'kg_airship_docks')
  ) {
    owner.hand.push(entry.card);
  } else if (entry.card.defId === 'gathering_adv_bringer_word') {
    owner.lost.push(entry.card);
  } else {
    owner.discard.push(entry.card);
  }
}

function performJourneyWithCard(
  state: OkcState,
  player: OkcPlayerState,
  card: CardInstance,
  season: 'Spring' | 'Summer' | 'Autumn',
) {
  const loreAmt = getCardLore(state, player, card);
  const traits = getCardTraits(state, player, card);
  const isPathfinder = traits.includes('pathfinder');
  let totalLore = loreAmt;
  if (isPathfinder && playerHasKingdom(player, 'kg_glittering_caves')) {
    gainInfluence(state, player, 1);
    totalLore += 1;
  }
  player.lore += totalLore;
  if (playerHasKingdom(player, 'kg_airship_docks')) {
    player.deck.push(card);
  } else if (isPathfinder) {
    player.discard.push(card);
  } else {
    player.lost.push(card);
  }
  addLog(
    state,
    season,
    `${player.name} Journeyed with ${getEffectiveCardDef(card).title} (+${totalLore} Lore${isPathfinder ? ', Pathfinder -> Discard' : ' -> Lost Pile'}).`,
    player.id,
  );
}

function eliminateCardInClash(
  state: OkcState,
  region: RegionId,
  card: CardInstance,
  eliminatedTitles: string[],
): boolean {
  const owner = state.players.find((p) => p.id === card.ownerId);
  if (!owner) return false;
  const traits = getCardTraits(state, owner, card, region);
  if (traits.includes('invulnerable')) return false;

  const idx = state.regionCards[region].findIndex(
    (rc) => rc.card.uid === card.uid,
  );
  if (idx < 0) return false;
  state.regionCards[region].splice(idx, 1);
  const def = getEffectiveCardDef(card);
  eliminatedTitles.push(`${owner.name}’s ${def.title}`);

  card.deployInfluence = 0;
  card.tempCommands = [];
  card.tempTraits = [];
  card.usedCommandsThisRound = [];

  if (card.temporaryToken) {
    return true;
  }

  if (
    def.archetype === 'heir' &&
    playerHasKingdom(owner, 'kg_siege_commander')
  ) {
    owner.hand.push(card);
    const scIdx = owner.occupiedKingdom.findIndex(
      (s) => s.kingdomDefId === 'kg_siege_commander',
    );
    if (scIdx >= 0) {
      const [sc] = owner.occupiedKingdom.splice(scIdx, 1);
      state.kingdomDiscard.push(sc.kingdomDefId);
      owner.hand.push(sc.occupyingCard);
    }
  } else if (playerHasKingdom(owner, 'kg_old_kings_helm')) {
    owner.hand.push(card);
  } else if (traits.includes('resilient')) {
    owner.discard.push(card);
  } else {
    owner.lost.push(card);
  }
  return true;
}

function beginRegionClash(state: OkcState) {
  if (!state.clashOrder || state.currentClashIndex >= 3) {
    state.phase = 'autumn_actions';
    for (const p of state.players) p.passedStep = false;
    state.activePlayerId = state.orderTrack[0];
    addLog(
      state,
      'Autumn',
      `Autumn begins! In turn order, Govern, Journey, spend Lore at your Site of Power, and activate Autumn Commands.`,
    );
    return;
  }

  const region = state.clashOrder[state.currentClashIndex];
  for (const rc of state.regionCards[region]) {
    rc.revealed = true;
  }

  // School of the Storms check (before resolving Region)
  for (const p of state.players) {
    if (!p.stormsBonusThisRound) continue;
    const mySup = state.regionSupporters[region][p.id] ?? 0;
    const maxOtherSup = Math.max(
      0,
      ...state.players
        .filter((o) => o.id !== p.id)
        .map((o) => state.regionSupporters[region][o.id] ?? 0),
    );
    if (mySup > 0 && mySup > maxOtherSup) {
      gainInfluence(state, p, 1);
      addLog(
        state,
        'Summer',
        `School of the Storms: ${p.name} has the most Supporters in ${REGIONS.find((r) => r.id === region)!.name} (+1 Influence).`,
        p.id,
      );
    }
    const myCards = state.regionCards[region].filter(
      (rc) => rc.ownerId === p.id && rc.revealed,
    ).length;
    const maxOtherCards = Math.max(
      0,
      ...state.players
        .filter((o) => o.id !== p.id)
        .map(
          (o) =>
            state.regionCards[region].filter(
              (rc) => rc.ownerId === o.id && rc.revealed,
            ).length,
        ),
    );
    if (myCards > 0 && myCards > maxOtherCards) {
      p.lore += 1;
      addLog(
        state,
        'Summer',
        `School of the Storms: ${p.name} has the most Active cards in ${REGIONS.find((r) => r.id === region)!.name} (+1 Lore).`,
        p.id,
      );
    }
  }

  const skipDayNight = state.regionAttachments[region].some(
    (a) => a.defId === 'kg_cracked_sundial',
  );
  if (skipDayNight) {
    addLog(
      state,
      'Summer',
      `Cracked Sundial skips Day & Night Steps in ${REGIONS.find((r) => r.id === region)!.name}!`,
    );
    resolveNightAndTallyClash(state, region);
    return;
  }

  for (const p of state.players) p.passedStep = false;
  state.phase = 'summer_clash_day';
  state.activePlayerId = state.orderTrack[0];
  addLog(
    state,
    'Summer',
    `Clash ${state.currentClashIndex + 1}/3 in ${REGIONS.find((r) => r.id === region)!.name} — cards revealed! Day Action Step begins.`,
  );
}

function resolveNightAndTallyClash(state: OkcState, region: RegionId) {
  // Reveal any newly added Ambush cards
  for (const rc of state.regionCards[region]) {
    rc.revealed = true;
  }

  const eliminatedTitles: string[] = [];
  const snapshot = [...state.regionCards[region]];
  const toEliminate = new Map<string, { card: CardInstance; killerIds: Set<string> }>();

  const markEliminate = (target: CardInstance, killerId?: string) => {
    const existing = toEliminate.get(target.uid);
    if (existing) {
      if (killerId) existing.killerIds.add(killerId);
    } else {
      toEliminate.set(target.uid, {
        card: target,
        killerIds: killerId ? new Set([killerId]) : new Set(),
      });
    }
  };

  for (const rc of snapshot) {
    const owner = state.players.find((p) => p.id === rc.ownerId)!;
    const def = getEffectiveCardDef(rc.card);
    const blanked = isCardBlankedInRegion(state, owner.id, rc.card, region);
    const cmds = getCardCommands(state, owner, rc.card, region);

    // Agent Night vulnerability: if opponent has an Active Follower, Eliminate this Agent
    if (!blanked && rc.card.defId.endsWith('_agent')) {
      const oppHasFollower = snapshot.some(
        (o) =>
          o.ownerId !== owner.id &&
          getEffectiveCardDef(o.card).archetype === 'follower',
      );
      if (oppHasFollower) {
        markEliminate(rc.card);
      }
    }

    // Guerrilla Fighters Night vulnerability: if opponent has an Active Heir, Eliminate
    if (rc.card.defId === 'uprising_adv_guerrilla') {
      const oppHasHeir = snapshot.some(
        (o) =>
          o.ownerId !== owner.id &&
          getEffectiveCardDef(o.card).archetype === 'heir',
      );
      if (oppHasHeir) {
        // Self-eliminates despite Invulnerable per Ruling Rule!
        const idx = state.regionCards[region].findIndex(
          (x) => x.card.uid === rc.card.uid,
        );
        if (idx >= 0) {
          state.regionCards[region].splice(idx, 1);
          owner.lost.push(rc.card);
          eliminatedTitles.push(`${owner.name}’s Guerrilla Fighters`);
        }
      }
    }

    // Assassins' Guild Night vulnerability on Heir
    if (
      def.archetype === 'heir' &&
      playerHasKingdom(owner, 'kg_assassins_guild')
    ) {
      const oppHasFollower = snapshot.some(
        (o) =>
          o.ownerId !== owner.id &&
          getEffectiveCardDef(o.card).archetype === 'follower',
      );
      if (oppHasFollower) {
        const idx = state.regionCards[region].findIndex(
          (x) => x.card.uid === rc.card.uid,
        );
        if (idx >= 0) {
          state.regionCards[region].splice(idx, 1);
          owner.lost.push(rc.card);
          eliminatedTitles.push(`${owner.name}’s ${def.title}`);
        }
      }
    }

    // Black Powder Ploy: Eliminate all opponent Captains & Heirs
    if (!blanked && rc.card.defId === 'uprising_adv_black_powder') {
      let hitAny = false;
      for (const opp of snapshot) {
        if (opp.ownerId === owner.id) continue;
        const oDef = getEffectiveCardDef(opp.card);
        if (oDef.archetype === 'captain' || oDef.archetype === 'heir') {
          markEliminate(opp.card, owner.id);
          hitAny = true;
        }
      }
      if (hitAny) {
        gainInfluence(state, owner, 1);
      }
    }

    // Deadly Command: Eliminates all opponent Active cards in the Clash!
    if (cmds.includes('deadly')) {
      for (const opp of snapshot) {
        if (opp.ownerId !== owner.id) {
          markEliminate(opp.card, owner.id);
        }
      }
    }
  }

  const successfulKillers = new Set<string>();
  for (const { card, killerIds } of toEliminate.values()) {
    if (eliminateCardInClash(state, region, card, eliminatedTitles)) {
      for (const kid of killerIds) successfulKillers.add(kid);
    }
  }

  if (eliminatedTitles.length > 0) {
    for (const p of state.players) {
      if (playerHasKingdom(p, 'wkg_blood_seeking_box')) {
        gainInfluence(state, p, 1);
        p.lore += 1;
      }
      if (successfulKillers.has(p.id)) {
        if (p.eliminateBonusThisRound) {
          gainInfluence(state, p, 1);
          p.lore += 1;
        }
        if (playerHasKingdom(p, 'kg_assassins_guild')) {
          gainInfluence(state, p, 1);
        }
      }
    }
    addLog(
      state,
      'Summer',
      `Night Effects Eliminated: ${eliminatedTitles.join(', ')}.`,
    );
  }

  tallyAndConcludeClash(state, region, eliminatedTitles);
}

function tallyAndConcludeClash(
  state: OkcState,
  region: RegionId,
  eliminatedTitles: string[] = [],
) {
  const strengthByPlayer: Record<string, number> = {};
  for (const p of state.players) {
    strengthByPlayer[p.id] = computeClashStrength(state, region, p.id);
  }
  if (!state.supportersUsedClashRegions.includes(region)) {
    state.supportersUsedClashRegions.push(region);
  }

  const ritualEyeActive = state.regionCards[region].some(
    (rc) =>
      rc.revealed &&
      rc.card.defId === 'gathering_adv_ritual_eye' &&
      !isCardBlankedInRegion(state, rc.ownerId, rc.card, region),
  );

  const positivePlayers = state.players.filter(
    (p) => (strengthByPlayer[p.id] ?? 0) > 0,
  );
  if (positivePlayers.length === 0) {
    state.lastClashSummary = {
      region,
      winnerId: null,
      strengthByPlayer,
      eliminatedCardTitles: eliminatedTitles,
    };
    addLog(
      state,
      'Summer',
      `No faction had Strength above 0 in ${REGIONS.find((r) => r.id === region)!.name} — no rewards claimed.`,
    );
    state.currentClashIndex += 1;
    beginRegionClash(state);
    return;
  }

  const targetStrength = ritualEyeActive
    ? Math.min(...positivePlayers.map((p) => strengthByPlayer[p.id]))
    : Math.max(...positivePlayers.map((p) => strengthByPlayer[p.id]));

  const winners = positivePlayers.filter(
    (p) => strengthByPlayer[p.id] === targetStrength,
  );

  if (winners.length === 1) {
    const winner = winners[0];
    state.lastClashSummary = {
      region,
      winnerId: winner.id,
      strengthByPlayer,
      eliminatedCardTitles: eliminatedTitles,
    };
    awardPreRewardClashWinBonuses(state, region, winner);
    state.pendingClashWinnerId = winner.id;
    state.phase = 'summer_claim_reward';
    state.activePlayerId = winner.id;
    addLog(
      state,
      'Summer',
      `${winner.name} ${winner.name === 'You' ? 'win' : 'wins'} the Clash in ${REGIONS.find((r) => r.id === region)!.name} (${targetStrength} Strength${ritualEyeActive ? ', Ritual of the Eye!' : ''})! Choose a Location reward.`,
      winner.id,
    );
    return;
  }

  // Tie! Check if any tied player has cards in Hand for a tiebreaker Clash
  const orderedTied = state.orderTrack.filter((pid) =>
    winners.some((w) => w.id === pid),
  );
  const canTiebreak = orderedTied.some(
    (pid) => state.players.find((p) => p.id === pid)!.hand.length > 0,
  );
  if (!canTiebreak) {
    state.lastClashSummary = {
      region,
      winnerId: null,
      strengthByPlayer,
      eliminatedCardTitles: eliminatedTitles,
    };
    addLog(
      state,
      'Summer',
      `Clash in ${REGIONS.find((r) => r.id === region)!.name} ended in an unbreakable tie at ${targetStrength} Strength — no rewards claimed.`,
    );
    state.currentClashIndex += 1;
    beginRegionClash(state);
    return;
  }

  state.tiedPlayerIds = orderedTied;
  state.tiebreakPlayed = {};
  state.phase = 'summer_clash_tiebreak';
  state.activePlayerId = orderedTied[0];
  addLog(
    state,
    'Summer',
    `Tie at ${targetStrength} Strength in ${REGIONS.find((r) => r.id === region)!.name}! Tied factions may commit 1 tiebreaker card from Hand or Pass.`,
  );
}

function awardPreRewardClashWinBonuses(
  state: OkcState,
  region: RegionId,
  winner: OkcPlayerState,
) {
  const myActive = state.regionCards[region].filter(
    (rc) => rc.ownerId === winner.id && rc.revealed,
  );
  if (myActive.some((rc) => rc.card.defId === 'clans_adv_riders_north_sky')) {
    gainInfluence(state, winner, 1);
    addLog(
      state,
      'Summer',
      `Riders of the North Sky grants ${winner.name} +1 Influence!`,
      winner.id,
    );
  }
  if (
    playerHasKingdom(winner, 'kg_old_kings_signet') &&
    myActive.some((rc) => getEffectiveCardDef(rc.card).archetype === 'heir')
  ) {
    gainInfluence(state, winner, 1);
    addLog(
      state,
      'Summer',
      `Old King’s Signet grants ${winner.name} +1 Influence for winning with an Active Heir!`,
      winner.id,
    );
  }
}

function applyLocationNonInfluenceReward(
  state: OkcState,
  player: OkcPlayerState,
  location: LocationId,
  opts: {
    castleCardUid?: string;
    castleCouncil?: CouncilId;
    wildernessCardUid?: string;
    claimFavour?: boolean;
    shrineCardUids?: string[];
    necropolisDiscardUids?: string[];
  },
) {
  switch (location) {
    case 'castle': {
      if (opts.castleCardUid && opts.castleCouncil) {
        let chosen: CardInstance | undefined;
        const hIdx = player.hand.findIndex((c) => c.uid === opts.castleCardUid);
        if (hIdx >= 0) {
          [chosen] = player.hand.splice(hIdx, 1);
        } else {
          for (const rid of REGION_IDS) {
            const rIdx = state.regionCards[rid].findIndex(
              (rc) => rc.ownerId === player.id && rc.card.uid === opts.castleCardUid,
            );
            if (rIdx >= 0) {
              chosen = state.regionCards[rid].splice(rIdx, 1)[0].card;
              break;
            }
          }
        }
        if (chosen && getCardVotes(state, player, chosen) > 0) {
          // Discard all existing cards at that Council!
          const oldEntries = state.councils[opts.castleCouncil].splice(0);
          for (const e of oldEntries) {
            removeCardFromCouncil(state, e, 'discard');
          }
          state.councils[opts.castleCouncil].push({
            card: chosen,
            ownerId: player.id,
          });
          addLog(
            state,
            'Summer',
            `Castle: ${player.name} Governed ${getEffectiveCardDef(chosen).title} into ${opts.castleCouncil.toUpperCase()} and cleared all prior Council cards!`,
            player.id,
          );
        }
      }
      break;
    }
    case 'wilderness': {
      if (opts.wildernessCardUid) {
        let chosen: CardInstance | undefined;
        const hIdx = player.hand.findIndex(
          (c) => c.uid === opts.wildernessCardUid,
        );
        if (hIdx >= 0) {
          [chosen] = player.hand.splice(hIdx, 1);
        } else {
          for (const rid of REGION_IDS) {
            const rIdx = state.regionCards[rid].findIndex(
              (rc) =>
                rc.ownerId === player.id && rc.card.uid === opts.wildernessCardUid,
            );
            if (rIdx >= 0) {
              chosen = state.regionCards[rid].splice(rIdx, 1)[0].card;
              break;
            }
          }
        }
        if (chosen && getCardLore(state, player, chosen) > 0) {
          performJourneyWithCard(state, player, chosen, 'Summer');
        }
      }
      break;
    }
    case 'harvest_field': {
      if (opts.claimFavour !== false) {
        state.favourHolderId = player.id;
        state.favourUses = 3;
        addLog(
          state,
          'Summer',
          `Harvest Field: ${player.name} claimed the Kingdom’s Favour (${FACTIONS[player.faction].favourTitle}, III uses)!`,
          player.id,
        );
      }
      break;
    }
    case 'battlefield':
      break;
    case 'shrine': {
      if (opts.shrineCardUids && opts.shrineCardUids.length > 0) {
        let moved = 0;
        for (const uid of opts.shrineCardUids.slice(0, 3)) {
          const hIdx = player.hand.findIndex((c) => c.uid === uid);
          if (hIdx >= 0) {
            const [c] = player.hand.splice(hIdx, 1);
            player.deck.push(c);
            moved++;
            continue;
          }
          for (const rid of REGION_IDS) {
            const rIdx = state.regionCards[rid].findIndex(
              (rc) => rc.ownerId === player.id && rc.card.uid === uid,
            );
            if (rIdx >= 0) {
              const [rc] = state.regionCards[rid].splice(rIdx, 1);
              rc.card.deployInfluence = 0;
              player.deck.push(rc.card);
              moved++;
              break;
            }
          }
        }
        if (moved > 0) {
          addLog(
            state,
            'Summer',
            `Shrine: ${player.name} tucked ${moved} card(s) to the bottom of their Deck.`,
            player.id,
          );
        }
      }
      break;
    }
    case 'necropolis': {
      if (player.discard.length > 0) {
        const shuffled = shuffleArray(player.discard, () =>
          nextStateRandom(state),
        );
        player.discard = [];
        player.deck.push(...shuffled);
      }
      drawCardsUpToTarget(state, player, 3);
      if (opts.necropolisDiscardUids && opts.necropolisDiscardUids.length > 0) {
        for (const uid of opts.necropolisDiscardUids) {
          const idx = player.hand.findIndex((c) => c.uid === uid);
          if (idx >= 0) {
            player.discard.push(player.hand.splice(idx, 1)[0]);
          }
        }
      }
      addLog(
        state,
        'Summer',
        `Necropolis: ${player.name} shuffled their Discard Pile and drew fresh reinforcements.`,
        player.id,
      );
      break;
    }
  }
}

function runWinterAndAdvanceRound(state: OkcState) {
  // 1. Winter Effects Step
  for (const p of state.players) {
    if (playerHasKingdom(p, 'wkg_a_dread_deal')) {
      if (p.lost.length > 0) {
        p.burned.push(...p.lost.splice(0));
        p.lore += 2;
        addLog(
          state,
          'Winter',
          `A Dread Deal: ${p.name} Burned their Lost Pile for +2 Lore!`,
          p.id,
        );
      } else {
        const idx = p.occupiedKingdom.findIndex(
          (s) => s.kingdomDefId === 'wkg_a_dread_deal',
        );
        if (idx >= 0) {
          const [old] = p.occupiedKingdom.splice(idx, 1);
          state.kingdomDiscard.push(old.kingdomDefId);
          p.hand.push(old.occupyingCard);
        }
      }
    }
    if (playerHasKingdom(p, 'wkg_the_wyrm')) {
      for (const rid of REGION_IDS) {
        state.regionSupporters[rid][p.id] = 0;
      }
    }
  }

  // Discard round-scoped Region attachments (Cracked Sundial, Poisoner's Ball, Ruined Citadel, Sudden Eclipse)
  for (const rid of REGION_IDS) {
    state.regionAttachments[rid] = state.regionAttachments[rid].filter((att) => {
      if (
        att.defId === 'kg_cracked_sundial' ||
        att.defId === 'kg_poisoners_ball' ||
        att.defId === 'kg_ruined_citadel' ||
        att.defId === 'wkg_sudden_eclipse'
      ) {
        state.kingdomDiscard.push(att.defId);
        return false;
      }
      att.usedThisRound = false;
      return true;
    });
  }

  // 2. Clean Up Step
  for (const p of state.players) {
    p.heraldLocation = null;
    if (!p.stonesBonusThisRound) {
      for (const rid of REGION_IDS) {
        const count = state.regionSupporters[rid][p.id] ?? 0;
        if (count > 0) {
          p.supportersLost += count;
          state.regionSupporters[rid][p.id] = 0;
        }
      }
    }
  }

  for (const rid of REGION_IDS) {
    const remaining: typeof state.regionCards[RegionId] = [];
    for (const rc of state.regionCards[rid]) {
      rc.card.tempCommands = [];
      rc.card.tempTraits = [];
      rc.card.usedCommandsThisRound = [];
      rc.card.copiedDefId = undefined;
      if (rc.card.temporaryToken) {
        continue;
      }
      if (rc.card.deployInfluence > 0) {
        rc.card.deployInfluence -= 1;
        rc.revealed = true;
        remaining.push(rc);
      } else {
        const owner = state.players.find((p) => p.id === rc.ownerId);
        owner?.discard.push(rc.card);
      }
    }
    state.regionCards[rid] = remaining;
  }

  // 3. Check End of Game vs Next Round
  if (state.round >= state.maxRounds) {
    for (const p of state.players) {
      if (playerHasKingdom(p, 'wkg_once_crown_found')) {
        p.influence += 3;
        addLog(
          state,
          'Winter',
          `The Once Crown, Found grants ${p.name} +3 final Influence!`,
          p.id,
        );
      }
      if (
        p.siteOfPowerCards.length === 0 &&
        p.siteOfPowerHqs.length === 0 &&
        p.lore >= 2
      ) {
        const bonus = Math.floor(p.lore / 2);
        p.influence += bonus;
        addLog(
          state,
          'Winter',
          `${p.name} completed their Site of Power and converts ${p.lore} Lore into +${bonus} Influence!`,
          p.id,
        );
      }
    }

    const maxInf = Math.max(...state.players.map((p) => p.influence));
    const tied = state.players.filter((p) => p.influence === maxInf);
    let winner = tied[0];
    if (tied.length > 1) {
      const onceCrownHolder = tied.find((p) =>
        playerHasKingdom(p, 'wkg_once_crown_found'),
      );
      const favourHolder = tied.find((p) => p.id === state.favourHolderId);
      if (onceCrownHolder) {
        winner = onceCrownHolder;
      } else if (favourHolder) {
        winner = favourHolder;
      } else {
        winner = [...tied].sort(
          (a, b) =>
            state.orderTrack.indexOf(a.id) - state.orderTrack.indexOf(b.id),
        )[0];
      }
    }
    state.winnerId = winner.id;
    state.phase = 'game_over';
    addLog(
      state,
      'Winter',
      `The Crown is claimed! ${winner.name} (${FACTIONS[winner.faction].name}) wins with ${winner.influence} Influence!`,
      winner.id,
    );
    return;
  }

  // Advance Round & Start of the Year!
  state.round += 1;
  state.clashOrder = null;
  state.currentClashIndex = 0;
  state.supportersUsedClashRegions = [];
  state.martialLawRegions = [];
  state.arrowsBlankResilientThisRound = false;
  state.unnaturalAbundanceThisRound = false;
  state.greatRoadTakenCountThisRound = 0;
  state.royalSealTriggeredBy = null;

  for (const p of state.players) {
    p.bidCard = null;
    p.bidResolved = false;
    p.governedThisRound = false;
    p.journeyedThisRound = false;
    p.usedCouncilSecrets = false;
    p.usedCouncilOaths = false;
    p.usedFavourThisRound = 0;
    p.usedSimulacrumThisRound = false;
    p.passedStep = false;
    p.heirsResilientThisRound = false;
    p.heirsDeadlyThisRound = false;
    p.eliminateBonusThisRound = false;
    p.stormsBonusThisRound = false;
    p.stonesBonusThisRound = false;
    for (const s of p.occupiedKingdom) s.usedThisRound = false;
    for (const s of p.supplyKingdom) s.usedThisRound = false;
    for (const h of p.hqs) h.usedThisRound = false;
    for (const t of p.tactics) t.usedThisRound = false;
    drawCardsUpToTarget(state, p);
  }

  // Adjust Order Track descending by Influence, reversing tied relative order!
  const prevOrder = [...state.orderTrack];
  const sorted = [...state.players].sort((a, b) => {
    if (b.influence !== a.influence) return b.influence - a.influence;
    // Reverse previous order among ties!
    return prevOrder.indexOf(b.id) - prevOrder.indexOf(a.id);
  });
  let newOrder = sorted.map((p) => p.id);
  const propagandaOwner = state.players.find((p) =>
    playerHasKingdom(p, 'kg_propaganda_advisor'),
  );
  if (propagandaOwner) {
    newOrder = [
      propagandaOwner.id,
      ...newOrder.filter((id) => id !== propagandaOwner.id),
    ];
  }
  state.orderTrack = newOrder;
  state.activePlayerId = newOrder[0];
  state.phase = 'spring_bids';
  addLog(
    state,
    'Spring',
    `Year ${state.round} of ${state.maxRounds} begins! Order Track: ${newOrder.map((id) => state.players.find((p) => p.id === id)!.name).join(' → ')}.`,
  );
}

export function applyOkcAction(prev: OkcState, action: OkcAction): OkcState {
  if (prev.phase === 'game_over') return prev;
  const state: OkcState = structuredClone(prev);
  const player = state.players.find((p) => p.id === action.playerId);
  if (!player) return prev;

  switch (action.type) {
    case 'SUBMIT_BID': {
      if (state.phase !== 'spring_bids' || player.bidCard) return prev;
      const idx = player.hand.findIndex((c) => c.uid === action.cardUid);
      if (idx < 0) return prev;
      const [card] = player.hand.splice(idx, 1);
      player.bidCard = card;

      // Auto-advance if any player had 0 cards in hand
      for (const p of state.players) {
        if (!p.bidCard && p.hand.length === 0) {
          p.bidResolved = true;
        }
      }
      if (state.players.every((p) => p.bidCard !== null || p.bidResolved)) {
        state.phase = 'spring_resolve_bids';
        recomputeBidQueue(state);
        // White Watchtowers +1i if resolving 1st Bid
        if (state.bidQueue.length > 0) {
          const firstPlayer = state.players.find(
            (p) => p.id === state.bidQueue[0].playerId,
          )!;
          if (playerHasKingdom(firstPlayer, 'kg_white_watchtowers')) {
            gainInfluence(state, firstPlayer, 1);
          }
        }
        addLog(
          state,
          'Spring',
          `Spring Bids revealed! Highest Bid resolves first.`,
        );
      }
      return state;
    }

    case 'ACTIVATE_ROYAL_SEAL': {
      if (state.phase !== 'spring_resolve_bids') return prev;
      const tac = player.tactics.find(
        (t) => t.defId === 'tac_royal_seal' && !t.exhausted && !t.burned,
      );
      if (!tac) return prev;
      tac.exhausted = true;
      state.royalSealTriggeredBy = player.id;
      recomputeBidQueue(state);
      addLog(
        state,
        'Spring',
        `${player.name} activated Royal Seal — all opponents’ Bidding Strength is set to 0 this Round!`,
        player.id,
      );
      return state;
    }

    case 'RESOLVE_BID': {
      if (
        state.phase !== 'spring_resolve_bids' ||
        state.activePlayerId !== player.id ||
        !player.bidCard
      ) {
        return prev;
      }
      const bidCard = player.bidCard;
      player.bidCard = null;
      player.bidResolved = true;

      if (action.choice === 'take_road') {
        const slotKey = action.roadSlot ?? 2;
        let kId: string | null = null;
        if (slotKey === 'deck_top') {
          kId = state.kingdomDeck.shift() ?? null;
          ensureKingdomDeck(state);
        } else if (
          typeof slotKey === 'number' &&
          slotKey >= 0 &&
          slotKey <= 2 &&
          state.greatRoad[slotKey]
        ) {
          kId = state.greatRoad[slotKey];
          state.greatRoad[slotKey] = null;
        }
        if (!kId) {
          player.hand.push(bidCard);
        } else {
          state.greatRoadTakenCountThisRound += 1;
          const kDef = ALL_KINGDOM_CARDS[kId];
          if (kDef.acquireMode === 'supply') {
            player.discard.push(bidCard);
            player.supplyKingdom.push({ defId: kId });
            if (kId === 'kg_old_kings_eye') player.lore += 1;
            onKingdomCardAcquiredTrigger(state, player, kId);
          } else if (kDef.acquireMode === 'region') {
            const reg = action.targetRegion ?? 'highlands';
            player.discard.push(bidCard);
            state.regionAttachments[reg].push({
              defId: kId,
              ownerId: player.id,
            });
            onKingdomCardAcquiredTrigger(state, player, kId);
          } else if (kDef.acquireMode === 'location') {
            const loc = action.targetLocation ?? 'battlefield';
            player.discard.push(bidCard);
            state.locationAttachments[loc].push({
              defId: kId,
              ownerId: player.id,
            });
            onKingdomCardAcquiredTrigger(state, player, kId);
          } else if (kDef.acquireMode === 'instant') {
            if (kId === 'kg_the_beacon') {
              player.discard.push(bidCard);
              state.kingdomDiscard.push(kId);
              // Acquire lowest-cost card on Site of Power!
              const candidates = [
                ...player.siteOfPowerCards.map((cid) => ({
                  id: cid,
                  cost: FACTION_CARDS[cid].loreCost ?? 99,
                  isHq: false,
                })),
                ...player.siteOfPowerHqs.map((hid) => ({
                  id: hid,
                  cost: HQ_CARDS[hid].loreCost,
                  isHq: true,
                })),
              ].sort((a, b) => a.cost - b.cost);
              if (candidates.length > 0) {
                const pick = candidates[0];
                if (pick.isHq) {
                  player.siteOfPowerHqs = player.siteOfPowerHqs.filter(
                    (x) => x !== pick.id,
                  );
                  player.hqs.push({
                    defId: pick.id,
                    markers: HQ_CARDS[pick.id].setupMarkers ?? 0,
                  });
                } else {
                  player.siteOfPowerCards = player.siteOfPowerCards.filter(
                    (x) => x !== pick.id,
                  );
                  player.hand.push({
                    uid: `c_beacon_${state.round}_${pick.id}`,
                    defId: pick.id,
                    ownerId: player.id,
                    originalFaction: player.faction,
                    deployInfluence: 0,
                    tempCommands: [],
                    tempTraits: [],
                  });
                }
              }
            } else if (kId === 'wkg_a_last_gift') {
              player.burned.push(bidCard);
              player.handSize += 2;
              state.kingdomDiscard.push(kId);
            } else if (kId === 'wkg_the_sun_vault') {
              player.burned.push(bidCard);
              gainInfluence(state, player, Math.max(1, 7 - state.round));
              state.kingdomDiscard.push(kId);
            }
            onKingdomCardAcquiredTrigger(state, player, kId);
          } else {
            occupyKingdomCardForPlayer(
              state,
              player,
              kId,
              bidCard,
              action.replaceSlotIndex,
            );
          }
          addLog(
            state,
            'Spring',
            `${player.name} acquired ${kDef.title} from the Great Road.`,
            player.id,
          );
        }
      } else if (
        action.choice === 'steal' &&
        action.stealTargetPlayerId &&
        action.stealSlotIndex !== undefined
      ) {
        const victim = state.players.find(
          (p) => p.id === action.stealTargetPlayerId,
        );
        if (
          victim &&
          canStealKingdomSlot(
            state,
            player,
            bidCard,
            victim,
            action.stealSlotIndex,
          )
        ) {
          const [stolen] = victim.occupiedKingdom.splice(
            action.stealSlotIndex,
            1,
          );
          if (stolen.kingdomDefId === 'kg_old_kings_signet') {
            victim.handSize = Math.max(3, victim.handSize - 1);
          }
          victim.hand.push(stolen.occupyingCard);
          occupyKingdomCardForPlayer(
            state,
            player,
            stolen.kingdomDefId,
            bidCard,
            action.replaceSlotIndex,
          );
          // Emboldened Brigands trigger
          for (const p of state.players) {
            if (playerHasKingdom(p, 'kg_emboldened_brigands')) {
              gainInfluence(state, p, 1);
            }
          }
          addLog(
            state,
            'Spring',
            `${player.name} stole ${ALL_KINGDOM_CARDS[stolen.kingdomDefId].title} from ${victim.name}!`,
            player.id,
          );
        } else {
          player.hand.push(bidCard);
        }
      } else {
        player.hand.push(bidCard);
        addLog(
          state,
          'Spring',
          `${player.name} returned their Bidding card to Hand.`,
          player.id,
        );
      }

      recomputeBidQueue(state);
      if (state.bidQueue.length === 0) {
        refillGreatRoad(state, false);
        state.phase = 'spring_heralds';
        for (const p of state.players) p.passedStep = false;
        state.activePlayerId = state.orderTrack[0];
        addLog(
          state,
          'Spring',
          `Great Road replenished. In turn order, place your Herald on a Location.`,
        );
      }
      return state;
    }

    case 'PLACE_HERALD': {
      if (
        state.phase !== 'spring_heralds' ||
        state.activePlayerId !== player.id
      ) {
        return prev;
      }
      player.heraldLocation = action.location;
      player.passedStep = true;
      addLog(
        state,
        'Spring',
        `${player.name} placed their Herald at ${LOCATIONS[action.location].name}.`,
        player.id,
      );
      advanceTurnOrderStep(state, (st) => {
        st.phase = 'spring_region_cards';
        addLog(
          st,
          'Spring',
          `Simultaneously place 1 secret Faction Card next to each of the 3 Regions!`,
        );
      });
      return state;
    }

    case 'SUBMIT_REGION_CARDS': {
      if (state.phase !== 'spring_region_cards') return prev;
      const alreadyPlaced = REGION_IDS.some((r) =>
        state.regionCards[r].some((rc) => rc.ownerId === player.id && !rc.revealed),
      );
      if (alreadyPlaced) return prev;

      const usedUids = new Set<string>();
      for (const rid of REGION_IDS) {
        const uid = action.assignments[rid];
        if (!uid || usedUids.has(uid)) continue;
        const idx = player.hand.findIndex((c) => c.uid === uid);
        if (idx >= 0) {
          const [card] = player.hand.splice(idx, 1);
          usedUids.add(uid);
          state.regionCards[rid].push({
            card,
            ownerId: player.id,
            revealed: false,
          });
        }
      }
      player.passedStep = true;

      if (state.players.every((p) => p.passedStep || p.hand.length === 0)) {
        for (const p of state.players) p.passedStep = false;
        state.phase = 'spring_actions';
        state.activePlayerId = state.orderTrack[0];
        addLog(
          state,
          'Spring',
          `Region cards deployed! Spring Action Step: deploy Supporters & activate Spring abilities in turn order.`,
        );
      }
      return state;
    }

    case 'PLACE_SUPPORTERS': {
      if (
        state.phase !== 'spring_actions' ||
        state.activePlayerId !== player.id ||
        action.count <= 0 ||
        player.supportersReady < action.count
      ) {
        return prev;
      }
      player.supportersReady -= action.count;
      state.regionSupporters[action.region][player.id] =
        (state.regionSupporters[action.region][player.id] ?? 0) + action.count;
      addLog(
        state,
        'Spring',
        `${player.name} placed ${action.count} Supporter(s) in ${REGIONS.find((r) => r.id === action.region)!.name}.`,
        player.id,
      );
      return state;
    }

    case 'SET_CLASH_ORDER': {
      if (
        state.phase !== 'summer_clash_order' ||
        state.activePlayerId !== player.id
      ) {
        return prev;
      }
      const unique = new Set(action.order);
      if (unique.size !== 3) return prev;
      state.clashOrder = [...action.order];
      state.currentClashIndex = 0;
      addLog(
        state,
        'Summer',
        `${player.name} set the Clash Order: I. ${REGIONS.find((r) => r.id === action.order[0])!.name} → II. ${REGIONS.find((r) => r.id === action.order[1])!.name} → III. ${REGIONS.find((r) => r.id === action.order[2])!.name}.`,
        player.id,
      );
      beginRegionClash(state);
      return state;
    }

    case 'USE_COMMAND': {
      if (state.activePlayerId !== player.id) return prev;
      if (state.phase === 'summer_clash_day' && state.clashOrder) {
        const curRegion = state.clashOrder[state.currentClashIndex];
        const rcIdx = state.regionCards[curRegion].findIndex(
          (rc) =>
            rc.ownerId === player.id &&
            rc.revealed &&
            rc.card.uid === action.cardUid,
        );
        if (rcIdx < 0) return prev;
        const rc = state.regionCards[curRegion][rcIdx];
        if (rc.card.usedCommandsThisRound?.includes(action.command)) return prev;
        const cmds = getCardCommands(state, player, rc.card, curRegion);
        if (!cmds.includes(action.command)) return prev;

        if (action.command === 'ambush') {
          if (
            state.martialLawRegions.includes(curRegion) &&
            !state.players
              .find((p) => p.faction === 'nobility')
              ?.id.includes(player.id)
          ) {
            return prev;
          }
          const srcList = action.fromDiscard ? player.discard : player.hand;
          const cIdx = action.targetCardUid
            ? srcList.findIndex((c) => c.uid === action.targetCardUid)
            : 0;
          if (cIdx < 0 || !srcList[cIdx]) return prev;
          const [added] = srcList.splice(cIdx, 1);
          // Mark ambush used so neither printed nor temporary Ambush can trigger twice in the same Clash
          rc.card.usedCommandsThisRound = [
            ...(rc.card.usedCommandsThisRound ?? []),
            'ambush',
          ];
          rc.card.tempCommands = rc.card.tempCommands.filter(
            (c) => c !== 'ambush',
          );
          state.regionCards[curRegion].push({
            card: added,
            ownerId: player.id,
            revealed: false,
            isAmbush: true,
          });
          addLog(
            state,
            'Summer',
            `${player.name} triggered Ambush with ${getEffectiveCardDef(rc.card).title}, committing an extra card to ${REGIONS.find((r) => r.id === curRegion)!.name}!`,
            player.id,
          );
          return state;
        }

        if (action.command === 'retreat') {
          const [removed] = state.regionCards[curRegion].splice(rcIdx, 1);
          removed.card.usedCommandsThisRound = [
            ...(removed.card.usedCommandsThisRound ?? []),
            'retreat',
          ];
          removed.card.deployInfluence = 0;
          player.hand.push(removed.card);
          if (
            player.heraldLocation &&
            LOCATIONS[player.heraldLocation].region === curRegion
          ) {
            player.heraldLocation = null;
          }
          const sups = state.regionSupporters[curRegion][player.id] ?? 0;
          if (sups > 0) {
            state.regionSupporters[curRegion][player.id] = 0;
            player.supportersReady += sups;
          }
          if (
            playerHasKingdom(player, 'kg_smugglers_pass') &&
            getCardLore(state, player, removed.card) > 0
          ) {
            const hIdx = player.hand.findIndex(
              (c) => c.uid === removed.card.uid,
            );
            if (hIdx >= 0) {
              const [jCard] = player.hand.splice(hIdx, 1);
              performJourneyWithCard(state, player, jCard, 'Summer');
            }
          } else {
            addLog(
              state,
              'Summer',
              `${player.name} Retreated ${getEffectiveCardDef(removed.card).title} (and recalled Supporters/Herald) to safety!`,
              player.id,
            );
          }
          return state;
        }

        if (action.command === 'flank') {
          const dest = action.targetRegion;
          if (!dest || dest === curRegion) return prev;
          const destIdx = state.clashOrder.indexOf(dest);
          if (destIdx <= state.currentClashIndex) return prev;
          if (state.martialLawRegions.includes(dest) && player.faction !== 'nobility') {
            return prev;
          }
          const [moved] = state.regionCards[curRegion].splice(rcIdx, 1);
          moved.card.usedCommandsThisRound = [
            ...(moved.card.usedCommandsThisRound ?? []),
            'flank',
          ];
          moved.revealed = true;
          state.regionCards[dest].push(moved);
          if (
            moved.card.defId === 'clans_adv_raid_and_raze' &&
            (action.moveSupportersCount ?? 0) > 0
          ) {
            const avail = state.regionSupporters[curRegion][player.id] ?? 0;
            const mv = Math.min(avail, action.moveSupportersCount ?? 0);
            state.regionSupporters[curRegion][player.id] -= mv;
            state.regionSupporters[dest][player.id] =
              (state.regionSupporters[dest][player.id] ?? 0) + mv;
          }
          addLog(
            state,
            'Summer',
            `${player.name} Flanked ${getEffectiveCardDef(moved.card).title} to ${REGIONS.find((r) => r.id === dest)!.name}!`,
            player.id,
          );
          return state;
        }
      }

      if (state.phase === 'autumn_actions') {
        for (const rid of REGION_IDS) {
          const rIdx = state.regionCards[rid].findIndex(
            (rc) => rc.ownerId === player.id && rc.card.uid === action.cardUid,
          );
          if (rIdx < 0) continue;
          const rc = state.regionCards[rid][rIdx];
          if (rc.card.usedCommandsThisRound?.includes(action.command)) return prev;
          const cmds = getCardCommands(state, player, rc.card, rid);
          if (!cmds.includes(action.command)) return prev;

          if (action.command === 'rally_self') {
            const [removed] = state.regionCards[rid].splice(rIdx, 1);
            removed.card.usedCommandsThisRound = [
              ...(removed.card.usedCommandsThisRound ?? []),
              'rally_self',
            ];
            removed.card.deployInfluence = 0;
            player.hand.push(removed.card);
            addLog(
              state,
              'Autumn',
              `${player.name} Rallied ${getEffectiveCardDef(removed.card).title} back to Hand.`,
              player.id,
            );
            return state;
          }
          if (action.command === 'rally_two') {
            const targets = new Set(
              [action.cardUid, action.targetCardUid, action.secondTargetCardUid].filter(
                (x): x is string => !!x,
              ),
            );
            let count = 0;
            for (const checkR of REGION_IDS) {
              for (let i = state.regionCards[checkR].length - 1; i >= 0; i--) {
                const item = state.regionCards[checkR][i];
                if (
                  item.ownerId === player.id &&
                  targets.has(item.card.uid) &&
                  count < 2
                ) {
                  state.regionCards[checkR].splice(i, 1);
                  item.card.deployInfluence = 0;
                  player.hand.push(item.card);
                  count++;
                }
              }
            }
            addLog(
              state,
              'Autumn',
              `${player.name} Rallied ${count} Active card(s) back to Hand.`,
              player.id,
            );
            return state;
          }
          if (action.command === 'deploy_1') {
            if (rc.card.deployInfluence > 0) return prev;
            rc.card.usedCommandsThisRound = [
              ...(rc.card.usedCommandsThisRound ?? []),
              'deploy_1',
            ];
            rc.card.deployInfluence += 1;
            if (
              rc.card.defId === 'nobility_adv_gilded_wall' &&
              (state.regionSupporters[rid][player.id] ?? 0) >= 2
            ) {
              rc.card.deployInfluence += 1;
              gainInfluence(state, player, 1);
            }
            addLog(
              state,
              'Autumn',
              `${player.name} Deployed ${getEffectiveCardDef(rc.card).title} in ${REGIONS.find((r) => r.id === rid)!.name} to remain Active next Year!`,
              player.id,
            );
            return state;
          }
        }
      }
      return prev;
    }

    case 'USE_FAVOUR': {
      if (state.activePlayerId !== player.id) return prev;
      const holdsFavour = state.favourHolderId === player.id;
      const hasSplendid = playerHasKingdom(player, 'kg_splendid_guard');
      const maxUses = holdsFavour ? (hasSplendid ? 2 : 1) : hasSplendid ? 1 : 0;
      if (player.usedFavourThisRound >= maxUses) return prev;

      const favSeason = FACTIONS[player.faction].favourSeason;
      if (
        (favSeason === 'spring' && state.phase !== 'spring_actions') ||
        (favSeason === 'day' && state.phase !== 'summer_clash_day') ||
        (favSeason === 'autumn' && state.phase !== 'autumn_actions')
      ) {
        return prev;
      }

      player.usedFavourThisRound += 1;
      if (holdsFavour) {
        state.favourUses -= 1;
        if (state.favourUses <= 0) {
          state.favourHolderId = null;
          state.favourUses = 3;
        }
      }

      if (player.faction === 'nobility') {
        if (action.option === 'resilient') {
          player.heirsResilientThisRound = true;
          addLog(
            state,
            'Spring',
            `Regal Guard: ${player.name}’s Heirs gain Resilient this Round!`,
            player.id,
          );
        } else {
          gainInfluence(state, player, 1);
          addLog(
            state,
            'Spring',
            `Regal Guard: ${player.name} gained +1 Influence!`,
            player.id,
          );
        }
      } else if (player.faction === 'uprising') {
        const reg = action.swapRegion ?? action.targetRegion;
        if (reg && action.swapCardUid) {
          const rIdx = state.regionCards[reg].findIndex(
            (rc) => rc.ownerId === player.id && !rc.revealed,
          );
          const hIdx = player.hand.findIndex((c) => c.uid === action.swapCardUid);
          if (rIdx >= 0 && hIdx >= 0) {
            const old = state.regionCards[reg][rIdx].card;
            state.regionCards[reg][rIdx].card = player.hand[hIdx];
            player.hand[hIdx] = old;
          }
        }
        addLog(
          state,
          'Spring',
          `Spy Network: ${player.name} scouted enemy placements and adjusted their Region card.`,
          player.id,
        );
      } else if (player.faction === 'clans' && state.clashOrder) {
        const curRegion = state.clashOrder[state.currentClashIndex];
        const loc =
          action.targetLocation ??
          REGIONS.find((r) => r.id === curRegion)!.locations[0];
        if (LOCATIONS[loc].region === curRegion) {
          player.heraldLocation = loc;
        }
        let moved = 0;
        for (const rid of REGION_IDS) {
          if (rid === curRegion || moved >= 2) continue;
          const avail = state.regionSupporters[rid][player.id] ?? 0;
          const take = Math.min(avail, 2 - moved);
          if (take > 0) {
            state.regionSupporters[rid][player.id] -= take;
            state.regionSupporters[curRegion][player.id] =
              (state.regionSupporters[curRegion][player.id] ?? 0) + take;
            moved += take;
          }
        }
        addLog(
          state,
          'Summer',
          `Prophet of the Waves: ${player.name} moved their Herald to ${LOCATIONS[loc].name} and surged ${moved} Supporter(s) into the Clash!`,
          player.id,
        );
      } else if (player.faction === 'gathering') {
        if (player.heraldLocation) {
          const hReg = LOCATIONS[player.heraldLocation].region;
          const idx = state.regionCards[hReg].findIndex(
            (rc) =>
              rc.ownerId === player.id &&
              (!action.targetCardUid || rc.card.uid === action.targetCardUid),
          );
          if (idx >= 0) {
            const [rc] = state.regionCards[hReg].splice(idx, 1);
            rc.card.deployInfluence = 0;
            player.hand.push(rc.card);
            addLog(
              state,
              'Autumn',
              `Herald of the Moon: ${player.name} recalled ${getEffectiveCardDef(rc.card).title} to Hand.`,
              player.id,
            );
          }
        }
      }
      return state;
    }

    case 'USE_TACTIC': {
      if (state.activePlayerId !== player.id) return prev;
      const tac = player.tactics.find(
        (t) => t.defId === action.tacticDefId && !t.exhausted && !t.burned,
      );
      if (!tac) return prev;
      const tDef = TACTICS[tac.defId];
      if (!tDef) return prev;
      if (
        (tDef.season === 'spring' && state.phase !== 'spring_actions') ||
        (tDef.season === 'day' && state.phase !== 'summer_clash_day') ||
        (tDef.season === 'autumn' && state.phase !== 'autumn_actions')
      ) {
        return prev;
      }

      const consumeTactic = () => {
        if (tac.markers > 0) {
          tac.markers -= 1;
          if (tac.markers <= 0) tac.exhausted = true;
        } else {
          tac.exhausted = true;
        }
      };

      switch (tac.defId) {
        case 'tac_martial_law': {
          const reg = action.targetRegion ?? 'highlands';
          consumeTactic();
          if (!state.martialLawRegions.includes(reg)) {
            state.martialLawRegions.push(reg);
          }
          addLog(
            state,
            'Spring',
            `Martial Law declared by ${player.name} in ${REGIONS.find((r) => r.id === reg)!.name}!`,
            player.id,
          );
          return state;
        }
        case 'tac_witch_trial': {
          const council = action.targetCouncil ?? 'relics';
          consumeTactic();
          const keep: typeof state.councils[CouncilId] = [];
          for (const e of state.councils[council]) {
            if (e.ownerId !== player.id) {
              removeCardFromCouncil(state, e, 'discard');
            } else {
              keep.push(e);
            }
          }
          state.councils[council] = keep;
          // Optionally move own council cards to top of deck for +1 Lore each
          if (action.targetCardUid === 'RECALL_OWN') {
            for (const cid of ['relics', 'secrets', 'oaths'] as CouncilId[]) {
              const remain: typeof state.councils[CouncilId] = [];
              for (const e of state.councils[cid]) {
                if (e.ownerId === player.id && e.card) {
                  player.deck.unshift(e.card);
                  player.lore += 1;
                } else {
                  remain.push(e);
                }
              }
              state.councils[cid] = remain;
            }
          }
          addLog(
            state,
            'Autumn',
            `Witch Trial: ${player.name} purged opponent cards from ${council.toUpperCase()}!`,
            player.id,
          );
          return state;
        }
        case 'tac_school_of_stones': {
          consumeTactic();
          player.stonesBonusThisRound = true;
          addLog(
            state,
            'Spring',
            `School of the Stones: ${player.name}’s Supporters grant +2 Strength and remain on the Map this Winter!`,
            player.id,
          );
          return state;
        }
        case 'tac_school_of_streets': {
          consumeTactic();
          player.heirsDeadlyThisRound = true;
          player.eliminateBonusThisRound = true;
          addLog(
            state,
            'Spring',
            `School of the Streets: ${player.name}’s Heirs gain Deadly, and Eliminations grant +1 Influence & +1 Lore!`,
            player.id,
          );
          return state;
        }
        case 'tac_night_raids': {
          consumeTactic();
          const count = player.occupiedKingdom.length;
          if (count > 0) {
            for (const opp of state.players) {
              if (opp.id === player.id) continue;
              for (let i = 0; i < count && opp.hand.length > 0; i++) {
                // Discard lowest-strength card
                opp.hand.sort(
                  (a, b) =>
                    getEffectiveCardDef(a).strength -
                    getEffectiveCardDef(b).strength,
                );
                opp.discard.push(opp.hand.shift()!);
              }
            }
          }
          addLog(
            state,
            'Spring',
            `Night Raids: ${player.name} forced each rival to discard ${count} card(s)!`,
            player.id,
          );
          return state;
        }
        case 'tac_safehouses': {
          if (!state.clashOrder) return prev;
          const curRegion = state.clashOrder[state.currentClashIndex];
          const rc = state.regionCards[curRegion].find(
            (x) =>
              x.ownerId === player.id &&
              x.revealed &&
              (!action.targetCardUid || x.card.uid === action.targetCardUid),
          );
          if (!rc) return prev;
          consumeTactic();
          if (!rc.card.tempCommands.includes('retreat')) {
            rc.card.tempCommands.push('retreat');
          }
          addLog(
            state,
            'Summer',
            `Safehouses: ${player.name} granted Retreat to ${getEffectiveCardDef(rc.card).title}.`,
            player.id,
          );
          return state;
        }
        case 'tac_false_orders': {
          consumeTactic();
          const r1 = action.targetRegion ?? 'highlands';
          const r2 = action.targetRegion2 ?? 'lowlands';
          if (r1 !== r2) {
            for (const opp of state.players) {
              if (opp.id === player.id) continue;
              if (action.targetPlayerId && opp.id !== action.targetPlayerId) {
                continue;
              }
              const c1 = state.regionCards[r1].find(
                (rc) => rc.ownerId === opp.id && !rc.revealed,
              );
              const c2 = state.regionCards[r2].find(
                (rc) => rc.ownerId === opp.id && !rc.revealed,
              );
              if (c1 && c2) {
                const tmp = c1.card;
                c1.card = c2.card;
                c2.card = tmp;
              }
            }
          }
          addLog(
            state,
            'Spring',
            `False Orders: ${player.name} scrambled opponent face-down Region deployments!`,
            player.id,
          );
          return state;
        }
        case 'tac_school_of_storms': {
          consumeTactic();
          player.stormsBonusThisRound = true;
          addLog(
            state,
            'Spring',
            `School of the Storms: ${player.name} will dictate Clash Order this Summer and earn Supporter/Card bonuses!`,
            player.id,
          );
          return state;
        }
        case 'tac_sea_lanes': {
          if (!state.clashOrder) return prev;
          const curRegion = state.clashOrder[state.currentClashIndex];
          const rc = state.regionCards[curRegion].find((x) => {
            if (x.ownerId !== player.id || !x.revealed) return false;
            const a = getEffectiveCardDef(x.card).archetype;
            return (
              (a === 'heir' || a === 'captain' || a === 'war_machine') &&
              (!action.targetCardUid || x.card.uid === action.targetCardUid)
            );
          });
          if (!rc) return prev;
          consumeTactic();
          if (!rc.card.tempCommands.includes('flank')) {
            rc.card.tempCommands.push('flank');
          }
          addLog(
            state,
            'Summer',
            `Sea Lanes: ${player.name} granted Flank to ${getEffectiveCardDef(rc.card).title}!`,
            player.id,
          );
          return state;
        }
        case 'tac_river_runners': {
          const victim = state.players.find(
            (p) => p.id === action.targetPlayerId && p.id !== player.id,
          );
          const sIdx = action.targetSlotIndex ?? 0;
          const hIdx = action.targetCardUid
            ? player.hand.findIndex((c) => c.uid === action.targetCardUid)
            : 0;
          if (
            !victim ||
            !victim.occupiedKingdom[sIdx] ||
            victim.occupiedKingdom[sIdx].isMoonshineSlot ||
            hIdx < 0 ||
            !player.hand[hIdx]
          ) {
            return prev;
          }
          consumeTactic();
          const [occCard] = player.hand.splice(hIdx, 1);
          const [taken] = victim.occupiedKingdom.splice(sIdx, 1);
          victim.hand.push(taken.occupyingCard);
          occupyKingdomCardForPlayer(state, player, taken.kingdomDefId, occCard);
          addLog(
            state,
            'Autumn',
            `River Runners: ${player.name} seized ${ALL_KINGDOM_CARDS[taken.kingdomDefId].title} from ${victim.name}!`,
            player.id,
          );
          return state;
        }
        case 'tac_salt_toughness': {
          consumeTactic();
          // Pull highest-strength cards from Active & Discard up to handSize
          while (player.hand.length < player.handSize && player.discard.length > 0) {
            player.discard.sort(
              (a, b) =>
                getEffectiveCardDef(b).strength - getEffectiveCardDef(a).strength,
            );
            player.hand.push(player.discard.shift()!);
          }
          for (const rid of REGION_IDS) {
            for (let i = state.regionCards[rid].length - 1; i >= 0; i--) {
              if (player.hand.length >= player.handSize) break;
              const rc = state.regionCards[rid][i];
              if (rc.ownerId === player.id && rc.card.deployInfluence === 0) {
                state.regionCards[rid].splice(i, 1);
                player.hand.push(rc.card);
              }
            }
          }
          addLog(
            state,
            'Autumn',
            `Salt Toughness: ${player.name} recovered veterans into their Hand (${player.hand.length}/${player.handSize})!`,
            player.id,
          );
          return state;
        }
        case 'tac_ritual_sacrifice': {
          consumeTactic();
          let sacrificed = 0;
          const wanted = [
            action.targetCardUid,
            action.secondCardUid,
            action.thirdCardUid,
          ].filter((x): x is string => !!x);
          if (wanted.length > 0) {
            for (const uid of wanted) {
              const dIdx = player.discard.findIndex((c) => c.uid === uid);
              if (dIdx >= 0 && sacrificed < 3) {
                player.lost.push(player.discard.splice(dIdx, 1)[0]);
                player.lore += 1;
                sacrificed++;
                continue;
              }
              for (const rid of REGION_IDS) {
                const rIdx = state.regionCards[rid].findIndex(
                  (rc) => rc.ownerId === player.id && rc.card.uid === uid,
                );
                if (rIdx >= 0 && sacrificed < 3) {
                  const [rc] = state.regionCards[rid].splice(rIdx, 1);
                  player.lost.push(rc.card);
                  player.lore += 1;
                  sacrificed++;
                  break;
                }
              }
            }
          } else {
            while (sacrificed < 3 && player.discard.length > 0) {
              player.lost.push(player.discard.shift()!);
              player.lore += 1;
              sacrificed++;
            }
          }
          if (player.discard.length > 0 && player.hand.length < player.handSize) {
            player.hand.push(player.discard.pop()!);
          }
          addLog(
            state,
            'Autumn',
            `Ritual Sacrifice: ${player.name} moved ${sacrificed} card(s) to the Lost Pile (+${sacrificed} Lore)!`,
            player.id,
          );
          return state;
        }
        case 'tac_moonlit_foragers': {
          if (player.hand.length === 0) return prev;
          const pool =
            state.kingdomDiscard.length > 0
              ? state.kingdomDiscard
              : state.kingdomDeck;
          if (pool.length === 0) return prev;
          consumeTactic();
          const occIdx = action.targetCardUid
            ? player.hand.findIndex((c) => c.uid === action.targetCardUid)
            : 0;
          const [occCard] = player.hand.splice(Math.max(0, occIdx), 1);
          const pickIdx = Math.floor(
            nextStateRandom(state) * Math.min(5, pool.length),
          );
          const [kId] = pool.splice(pickIdx, 1);
          occupyKingdomCardForPlayer(state, player, kId, occCard);
          addLog(
            state,
            'Spring',
            `Moonlit Foragers: ${player.name} scavenged ${ALL_KINGDOM_CARDS[kId].title}!`,
            player.id,
          );
          return state;
        }
        case 'tac_out_beyond_lights': {
          const r1 = action.targetRegion ?? 'highlands';
          const r2 = action.targetRegion2 ?? 'lowlands';
          if (r1 === r2) return prev;
          const c1 = state.regionCards[r1].find((rc) => rc.ownerId === player.id);
          const c2 = state.regionCards[r2].find((rc) => rc.ownerId === player.id);
          if (!c1 || !c2) return prev;
          consumeTactic();
          const tmp = c1.card;
          c1.card = c2.card;
          c2.card = tmp;
          addLog(
            state,
            'Summer',
            `Out Beyond the Lights: ${player.name} swapped two Active Region cards!`,
            player.id,
          );
          return state;
        }
        case 'tac_school_of_stars': {
          if (!state.clashOrder || player.lost.length === 0) return prev;
          const curRegion = state.clashOrder[state.currentClashIndex];
          const sups = state.regionSupporters[curRegion][player.id] ?? 0;
          if (sups < 2) return prev;
          consumeTactic();
          state.regionSupporters[curRegion][player.id] -= 2;
          player.supportersLost += 2;
          const lIdx = action.targetCardUid
            ? player.lost.findIndex((c) => c.uid === action.targetCardUid)
            : player.lost.reduce(
                (best, c, i, arr) =>
                  getEffectiveCardDef(c).strength >
                  getEffectiveCardDef(arr[best]).strength
                    ? i
                    : best,
                0,
              );
          const [summoned] = player.lost.splice(Math.max(0, lIdx), 1);
          state.regionCards[curRegion].push({
            card: summoned,
            ownerId: player.id,
            revealed: true,
          });
          addLog(
            state,
            'Summer',
            `School of the Stars: ${player.name} summoned ${getEffectiveCardDef(summoned).title} from the Lost Pile into the Clash!`,
            player.id,
          );
          return state;
        }
      }
      return prev;
    }

    case 'USE_HQ': {
      if (state.activePlayerId !== player.id) return prev;
      const hq = player.hqs.find(
        (h) => h.defId === action.hqDefId && !h.usedThisRound,
      );
      if (!hq) return prev;

      if (hq.defId === 'hq_royal_bank' && state.phase === 'autumn_actions') {
        hq.usedThisRound = true;
        const notFirst = state.orderTrack[0] !== player.id;
        const doCaptain =
          notFirst || action.option === 'captain' || action.option === 'both';
        const doInf =
          notFirst || action.option === 'influence' || action.option === 'both';
        if (doCaptain) {
          const capIdx = player.discard.findIndex(
            (c) => getEffectiveCardDef(c).archetype === 'captain',
          );
          if (capIdx >= 0) {
            player.hand.push(player.discard.splice(capIdx, 1)[0]);
          }
        }
        if (doInf) gainInfluence(state, player, 1);
        addLog(
          state,
          'Autumn',
          `${player.name} activated Royal Bank!`,
          player.id,
        );
        return state;
      }

      if (hq.defId === 'hq_moonshine_cove' && state.phase === 'autumn_actions') {
        const capIdx = player.hand.findIndex((c) => {
          const a = getEffectiveCardDef(c).archetype;
          return (
            (a === 'captain' || a === 'champion') &&
            (!action.targetCardUid || c.uid === action.targetCardUid)
          );
        });
        if (capIdx < 0) return prev;
        const slotKey = action.roadSlot ?? 2;
        let kId: string | null = null;
        if (slotKey === 'deck_top') {
          kId = state.kingdomDeck.shift() ?? null;
          ensureKingdomDeck(state);
        } else if (
          typeof slotKey === 'number' &&
          state.greatRoad[slotKey]
        ) {
          kId = state.greatRoad[slotKey];
          state.greatRoad[slotKey] = null;
          ensureKingdomDeck(state);
          state.greatRoad[slotKey] = state.kingdomDeck.shift() ?? null;
        }
        if (!kId) return prev;
        hq.usedThisRound = true;
        const [occ] = player.hand.splice(capIdx, 1);
        occupyKingdomCardForPlayer(state, player, kId, occ, undefined, true);
        addLog(
          state,
          'Autumn',
          `Moonshine Cove: ${player.name} smuggled ${ALL_KINGDOM_CARDS[kId].title} off the Great Road!`,
          player.id,
        );
        return state;
      }

      if (
        hq.defId === 'hq_wandering_embassy' &&
        state.phase === 'summer_clash_day' &&
        state.clashOrder
      ) {
        const curRegion = state.clashOrder[state.currentClashIndex];
        const council = action.targetCouncil ?? 'oaths';
        const rIdx = state.regionCards[curRegion].findIndex(
          (rc) =>
            rc.ownerId === player.id &&
            rc.revealed &&
            getCardCommands(state, player, rc.card, curRegion).includes('flank'),
        );
        if (rIdx < 0) return prev;
        hq.usedThisRound = true;
        const [moved] = state.regionCards[curRegion].splice(rIdx, 1);
        state.councils[council].push({ card: moved.card, ownerId: player.id });
        addLog(
          state,
          'Summer',
          `Wandering Embassy: ${player.name} sailed ${getEffectiveCardDef(moved.card).title} into ${council.toUpperCase()}!`,
          player.id,
        );
        return state;
      }

      if (
        hq.defId === 'hq_new_havens_harbour' &&
        state.phase === 'spring_actions'
      ) {
        const reg = action.targetRegion ?? 'highlands';
        const mv = Math.min(2, player.supportersLost);
        if (mv <= 0) return prev;
        hq.usedThisRound = true;
        player.supportersLost -= mv;
        state.regionSupporters[reg][player.id] =
          (state.regionSupporters[reg][player.id] ?? 0) + mv;
        addLog(
          state,
          'Spring',
          `New Havens Harbour: ${player.name} deployed ${mv} Supporter(s) from the Lost Pile to ${REGIONS.find((r) => r.id === reg)!.name}!`,
          player.id,
        );
        return state;
      }

      if (
        hq.defId === 'hq_door_in_the_night' &&
        state.phase === 'summer_clash_day' &&
        state.clashOrder &&
        hq.markers > 0
      ) {
        const curRegion = state.clashOrder[state.currentClashIndex];
        const rc = state.regionCards[curRegion].find(
          (x) =>
            x.ownerId === player.id &&
            x.revealed &&
            (!action.targetCardUid || x.card.uid === action.targetCardUid),
        );
        if (!rc) return prev;
        hq.usedThisRound = true;
        hq.markers -= 1;
        if (!rc.card.tempCommands.includes('ambush')) {
          rc.card.tempCommands.push('ambush');
        }
        addLog(
          state,
          'Summer',
          `The Door in the Night: ${player.name} granted Ambush to ${getEffectiveCardDef(rc.card).title}!`,
          player.id,
        );
        return state;
      }
      return prev;
    }

    case 'USE_KINGDOM_CARD': {
      if (state.activePlayerId !== player.id) return prev;
      const occSlotIdx = player.occupiedKingdom.findIndex(
        (s) => s.kingdomDefId === action.kingdomDefId && !s.usedThisRound,
      );
      const regAttRegion = REGION_IDS.find((r) =>
        state.regionAttachments[r].some(
          (a) =>
            a.defId === action.kingdomDefId &&
            a.ownerId === player.id &&
            !a.usedThisRound,
        ),
      );
      if (occSlotIdx < 0 && !regAttRegion) {
        // Also allow Ritual of the Tooth / The High Court / Bringer of the Word special card actions!
        if (
          action.kingdomDefId === 'gathering_adv_ritual_tooth' &&
          state.phase === 'summer_clash_day' &&
          state.clashOrder &&
          player.lost.length > 0
        ) {
          const curRegion = state.clashOrder[state.currentClashIndex];
          const rc = state.regionCards[curRegion].find(
            (x) =>
              x.ownerId === player.id &&
              x.card.defId === 'gathering_adv_ritual_tooth' &&
              !x.card.copiedDefId,
          );
          if (!rc) return prev;
          player.lost.sort(
            (a, b) =>
              getEffectiveCardDef(b).strength - getEffectiveCardDef(a).strength,
          );
          const [burned] = player.lost.splice(0, 1);
          player.burned.push(burned);
          rc.card.copiedDefId = burned.defId;
          addLog(
            state,
            'Summer',
            `Ritual of the Tooth: ${player.name} Burned ${FACTION_CARDS[burned.defId].title} (+${FACTION_CARDS[burned.defId].strength} Strength)!`,
            player.id,
          );
          return state;
        }
        return prev;
      }

      const discardThisOccupied = (alsoDiscardOccupier = false) => {
        if (occSlotIdx >= 0) {
          const [removed] = player.occupiedKingdom.splice(occSlotIdx, 1);
          state.kingdomDiscard.push(removed.kingdomDefId);
          if (alsoDiscardOccupier) {
            player.discard.push(removed.occupyingCard);
          } else {
            player.hand.push(removed.occupyingCard);
          }
        }
      };
      if (occSlotIdx >= 0) {
        player.occupiedKingdom[occSlotIdx].usedThisRound = true;
      }

      const kid = action.kingdomDefId;
      if (kid === 'kg_monument_builders' && state.phase === 'spring_actions') {
        const councilsWithCard = (['relics', 'secrets', 'oaths'] as CouncilId[]).filter(
          (cid) => state.councils[cid].some((e) => e.ownerId === player.id && !!e.card),
        );
        if (councilsWithCard.length > 0) gainInfluence(state, player, 1);
        if (councilsWithCard.length === 3) {
          gainInfluence(state, player, 2);
          discardThisOccupied(false);
        }
        addLog(state, 'Spring', `${player.name} activated Monument Builders!`, player.id);
        return state;
      }
      if (kid === 'kg_forgotten_palace' && state.phase === 'spring_actions') {
        const tac = player.tactics.find((t) => !t.burned);
        if (!tac) return prev;
        const bonus = tac.exhausted ? 1 : 3;
        tac.burned = true;
        player.lore += bonus;
        addLog(state, 'Spring', `Forgotten Palace: ${player.name} Burned a Tactic for +${bonus} Lore!`, player.id);
        return state;
      }
      if (kid === 'kg_remote_bothies' && state.phase === 'spring_actions') {
        if (player.lore === 0) gainInfluence(state, player, 1);
        else player.lore += 1;
        addLog(state, 'Spring', `${player.name} activated Remote Bothies.`, player.id);
        return state;
      }
      if (kid === 'kg_forged_royal_pardons' && state.phase === 'spring_actions') {
        if (player.discard.length > 0) {
          player.discard.sort(
            (a, b) => getEffectiveCardDef(b).strength - getEffectiveCardDef(a).strength,
          );
          player.hand.push(player.discard.shift()!);
          addLog(state, 'Spring', `Forged Royal Pardons: ${player.name} reclaimed a card from Discard.`, player.id);
        }
        return state;
      }
      if (kid === 'kg_rumours_in_dark' && state.phase === 'spring_actions') {
        const cnt = player.hand.length;
        player.deck.push(...player.hand.splice(0));
        drawCardsUpToTarget(state, player, cnt);
        addLog(state, 'Spring', `Rumours in the Dark: ${player.name} cycled ${cnt} cards.`, player.id);
        return state;
      }
      if (kid === 'kg_the_boatman' && state.phase === 'spring_actions') {
        if (player.hand.length > 0 && player.lost.length > 0) {
          player.hand.sort(
            (a, b) => getEffectiveCardDef(a).strength - getEffectiveCardDef(b).strength,
          );
          player.lost.sort(
            (a, b) => getEffectiveCardDef(b).strength - getEffectiveCardDef(a).strength,
          );
          const out = player.hand.shift()!;
          const inn = player.lost.shift()!;
          player.lost.push(out);
          player.hand.push(inn);
          addLog(state, 'Spring', `The Boatman: ${player.name} rescued ${getEffectiveCardDef(inn).title} from the Lost Pile!`, player.id);
        }
        return state;
      }
      if (kid === 'kg_grand_tourney' && state.phase === 'spring_actions') {
        const entries = state.players
          .filter((p) => p.hand.length > 0)
          .map((p) => {
            const best = [...p.hand].sort(
              (a, b) => getEffectiveCardDef(b).strength - getEffectiveCardDef(a).strength,
            )[0];
            return { player: p, card: best, str: getEffectiveCardDef(best).strength };
          });
        const counts = new Map<number, number>();
        for (const e of entries) counts.set(e.str, (counts.get(e.str) ?? 0) + 1);
        const unique = entries
          .filter((e) => counts.get(e.str) === 1)
          .sort((a, b) => b.str - a.str);
        if (unique.length > 0) {
          gainInfluence(state, unique[0].player, 2);
          addLog(state, 'Spring', `Grand Tourney won by ${unique[0].player.name} (+2 Influence)!`, unique[0].player.id);
        }
        discardThisOccupied(false);
        return state;
      }
      if (kid === 'kg_sirens_pool' && state.phase === 'spring_actions') {
        const loc = action.targetLocation ?? player.heraldLocation ?? 'battlefield';
        for (const p of state.players) {
          if (p.heraldLocation) p.heraldLocation = loc;
        }
        discardThisOccupied(false);
        addLog(state, 'Spring', `The Siren’s Pool pulled all Heralds to ${LOCATIONS[loc].name}!`, player.id);
        return state;
      }
      if (kid === 'kg_curious_ring' && state.phase === 'spring_actions') {
        const ex = player.tactics.find((t) => t.exhausted && !t.burned);
        if (ex) {
          ex.exhausted = false;
          ex.markers = TACTICS[ex.defId].setupMarkers ?? 0;
          discardThisOccupied(true);
          addLog(state, 'Spring', `Curious Ring refreshed ${TACTICS[ex.defId].title}!`, player.id);
        }
        return state;
      }
      if (kid === 'kg_cracked_sundial' && state.phase === 'spring_actions') {
        const reg = action.targetRegion ?? 'plateau';
        discardThisOccupied(true);
        // Move from discard to regionAttachment
        state.kingdomDiscard.pop();
        state.regionAttachments[reg].push({ defId: kid, ownerId: player.id });
        addLog(state, 'Spring', `Cracked Sundial placed on ${REGIONS.find((r) => r.id === reg)!.name}!`, player.id);
        return state;
      }
      if (kid === 'wkg_unnatural_abundance' && state.phase === 'spring_actions') {
        state.unnaturalAbundanceThisRound = true;
        discardThisOccupied(false);
        addLog(state, 'Spring', `Unnatural Abundance! Herald Rewards disabled & all other Influence DOUBLED this Round!`, player.id);
        return state;
      }
      if (kid === 'wkg_arrows_bright_true' && state.phase === 'spring_actions') {
        state.arrowsBlankResilientThisRound = true;
        addLog(state, 'Spring', `Arrows, Bright & True blanks Resilient this Round!`, player.id);
        return state;
      }
      if (
        kid === 'kg_sword_that_slept' &&
        state.phase === 'summer_clash_day' &&
        state.clashOrder
      ) {
        const curRegion = state.clashOrder[state.currentClashIndex];
        // Add +5 strength via temporary helper or bonus card boost: give +1i or boost active card via deploy/copied? Better: attach a +5 Clash boost card or add a 5-str token! Let's add a temporary +5 strength via `Ritual` or directly grant +5 via a temp virtual card or boost:
        const myCard = state.regionCards[curRegion].find(
          (rc) => rc.ownerId === player.id && rc.revealed,
        );
        if (myCard) {
          // Give +5 by temporarily copying a +5 boost or adding a Followers token? Even cleaner: grant +1 Influence immediately OR add temporary 5-strength Follower? Wait: let's add a revealed 5-strength War Machine token that discards in Winter!
          state.regionCards[curRegion].push({
            card: {
              uid: `sword_${state.round}_${player.id}`,
              defId: `${player.faction}_cavalry`,
              ownerId: player.id,
              originalFaction: player.faction,
              deployInfluence: 0,
              tempCommands: [],
              tempTraits: ['invulnerable'],
              temporaryToken: true,
            },
            ownerId: player.id,
            revealed: true,
          });
        }
        discardThisOccupied(true);
        addLog(state, 'Summer', `The Sword That Slept awakens for +5 Clash Strength!`, player.id);
        return state;
      }
      if (
        (kid === 'kg_old_kings_spear' ||
          kid === 'kg_old_kings_shield' ||
          kid === 'kg_swansong_horn' ||
          kid === 'kg_smugglers_pass') &&
        state.phase === 'summer_clash_day' &&
        state.clashOrder
      ) {
        const curRegion = state.clashOrder[state.currentClashIndex];
        const rc = state.regionCards[curRegion].find(
          (x) =>
            x.ownerId === player.id &&
            x.revealed &&
            (!action.targetCardUid || x.card.uid === action.targetCardUid),
        );
        if (!rc) return prev;
        if (kid === 'kg_old_kings_spear') {
          rc.card.tempCommands.push('deadly');
          discardThisOccupied(true);
        } else if (kid === 'kg_old_kings_shield') {
          rc.card.tempTraits.push('invulnerable');
          discardThisOccupied(false);
        } else if (kid === 'kg_swansong_horn') {
          rc.card.tempCommands.push('ambush');
        } else if (kid === 'kg_smugglers_pass') {
          rc.card.tempCommands.push('retreat');
        }
        addLog(state, 'Summer', `${player.name} activated ${ALL_KINGDOM_CARDS[kid].title}!`, player.id);
        return state;
      }
      if (kid === 'kg_mustering_banner' && state.phase === 'autumn_actions') {
        let rec = 0;
        while (rec < 2 && player.supportersLost > 0) {
          player.supportersLost -= 1;
          player.supportersReady += 1;
          rec += 1;
        }
        for (const rid of REGION_IDS) {
          while (rec < 2 && (state.regionSupporters[rid][player.id] ?? 0) > 0) {
            state.regionSupporters[rid][player.id] -= 1;
            player.supportersReady += 1;
            rec += 1;
          }
        }
        addLog(state, 'Autumn', `Mustering Banner recovered ${rec} Supporter(s).`, player.id);
        return state;
      }
      if (kid === 'kg_unearthed_iron_gear' && state.phase === 'autumn_actions') {
        for (const rid of REGION_IDS) {
          const idx = state.regionCards[rid].findIndex(
            (rc) => rc.ownerId === player.id,
          );
          if (idx >= 0) {
            const [rc] = state.regionCards[rid].splice(idx, 1);
            rc.card.deployInfluence = 0;
            player.hand.push(rc.card);
            addLog(state, 'Autumn', `Unearthed Iron Gear recalled ${getEffectiveCardDef(rc.card).title} to Hand.`, player.id);
            break;
          }
        }
        return state;
      }
      if (kid === 'kg_blue_hour_bell' && state.phase === 'autumn_actions') {
        player.deck.unshift(...player.lost.splice(0));
        discardThisOccupied(false);
        addLog(state, 'Autumn', `Blue Hour Bell returned ${player.name}’s Lost Pile to top of Deck!`, player.id);
        return state;
      }
      if (kid === 'kg_abandoned_estate' && state.phase === 'autumn_actions') {
        for (const cid of ['relics', 'secrets', 'oaths'] as CouncilId[]) {
          const idx = state.councils[cid].findIndex(
            (e) => e.ownerId === player.id && !!e.card,
          );
          if (idx >= 0) {
            const [rem] = state.councils[cid].splice(idx, 1);
            removeCardFromCouncil(state, rem, 'discard');
            player.handSize += 1;
            discardThisOccupied(false);
            addLog(state, 'Autumn', `Abandoned Estate increased ${player.name}’s Hand Size to ${player.handSize}!`, player.id);
            break;
          }
        }
        return state;
      }
      if (kid === 'wkg_the_laboratory' && state.phase === 'autumn_actions') {
        if (player.lost.length > 0) {
          player.lost.sort(
            (a, b) => getEffectiveCardDef(b).strength - getEffectiveCardDef(a).strength,
          );
          player.hand.push(player.lost.shift()!);
          addLog(state, 'Autumn', `The Laboratory recovered a card from the Lost Pile!`, player.id);
        }
        return state;
      }
      if (kid === 'kg_midnight_court' && regAttRegion && state.phase === 'autumn_actions') {
        const att = state.regionAttachments[regAttRegion].find(
          (a) => a.defId === kid && a.ownerId === player.id,
        );
        const rcIdx = state.regionCards[regAttRegion].findIndex(
          (rc) => rc.ownerId === player.id && getCardVotes(state, player, rc.card) > 0,
        );
        if (att && rcIdx >= 0) {
          att.usedThisRound = true;
          const [rc] = state.regionCards[regAttRegion].splice(rcIdx, 1);
          const council = action.targetCouncil ?? 'oaths';
          state.councils[council].push({ card: rc.card, ownerId: player.id });
          addLog(state, 'Autumn', `Midnight Court Governed ${getEffectiveCardDef(rc.card).title} into ${council.toUpperCase()}!`, player.id);
        }
        return state;
      }
      if (kid === 'wkg_sudden_eclipse' && regAttRegion && state.phase === 'autumn_actions') {
        const att = state.regionAttachments[regAttRegion].find(
          (a) => a.defId === kid && a.ownerId === player.id,
        );
        if (att) {
          att.usedThisRound = true;
          const loc = REGIONS.find((r) => r.id === regAttRegion)!.locations[0];
          gainInfluence(state, player, LOCATIONS[loc].baseInfluence);
          addLog(state, 'Autumn', `Sudden Eclipse claimed ${LOCATIONS[loc].name} reward in Autumn!`, player.id);
        }
        return state;
      }
      return state;
    }

    case 'PASS_STEP': {
      if (state.activePlayerId !== player.id) return prev;
      player.passedStep = true;

      if (state.phase === 'spring_actions') {
        advanceTurnOrderStep(state, (st) => {
          st.phase = 'summer_clash_order';
          const stormsPlayer = st.players.find((p) => p.stormsBonusThisRound);
          st.activePlayerId =
            stormsPlayer?.id ?? st.orderTrack[st.orderTrack.length - 1];
          addLog(
            st,
            'Summer',
            `Summer begins! ${st.players.find((p) => p.id === st.activePlayerId)!.name} places Clash Markers I, II, III.`,
          );
        });
        return state;
      }

      if (state.phase === 'summer_clash_day' && state.clashOrder) {
        const curRegion = state.clashOrder[state.currentClashIndex];
        advanceTurnOrderStep(state, (st) => {
          resolveNightAndTallyClash(st, curRegion);
        });
        return state;
      }

      if (state.phase === 'autumn_actions') {
        // Also auto-trigger Bringer of the Word / High Court passive Council perks before ending turn
        for (const cid of ['relics', 'secrets', 'oaths'] as CouncilId[]) {
          if (
            state.councils[cid].some(
              (e) =>
                e.ownerId === player.id &&
                e.card?.defId === 'gathering_adv_bringer_word',
            )
          ) {
            state.councils[cid].push({ ownerId: player.id, isMarker: true });
          }
        }
        advanceTurnOrderStep(state, (st) => {
          runWinterAndAdvanceRound(st);
        });
        return state;
      }
      return prev;
    }

    case 'SUBMIT_TIEBREAK': {
      if (
        state.phase !== 'summer_clash_tiebreak' ||
        state.activePlayerId !== player.id ||
        !state.clashOrder
      ) {
        return prev;
      }
      const curRegion = state.clashOrder[state.currentClashIndex];
      if (action.cardUid) {
        const idx = player.hand.findIndex((c) => c.uid === action.cardUid);
        if (idx >= 0) {
          const [card] = player.hand.splice(idx, 1);
          state.tiebreakPlayed[player.id] = card;
        } else {
          state.tiebreakPlayed[player.id] = 'pass';
        }
      } else {
        state.tiebreakPlayed[player.id] = 'pass';
      }

      const nextTied = state.tiedPlayerIds.find(
        (pid) => state.tiebreakPlayed[pid] === undefined,
      );
      if (nextTied) {
        state.activePlayerId = nextTied;
        return state;
      }

      // All tied players responded!
      const committed = state.tiedPlayerIds
        .map((pid) => ({ pid, val: state.tiebreakPlayed[pid] }))
        .filter(
          (x): x is { pid: string; val: CardInstance } =>
            x.val !== undefined && x.val !== 'pass',
        );

      if (committed.length === 0) {
        addLog(
          state,
          'Summer',
          `All tied players passed the Tiebreaker — no rewards claimed.`,
        );
        state.currentClashIndex += 1;
        beginRegionClash(state);
        return state;
      }

      for (const c of committed) {
        state.regionCards[curRegion].push({
          card: c.val,
          ownerId: c.pid,
          revealed: true,
        });
      }
      state.tiedPlayerIds = [];
      state.tiebreakPlayed = {};
      resolveNightAndTallyClash(state, curRegion);
      return state;
    }

    case 'CLAIM_CLASH_REWARD': {
      if (
        state.phase !== 'summer_claim_reward' ||
        state.activePlayerId !== player.id ||
        !state.clashOrder
      ) {
        return prev;
      }
      const curRegion = state.clashOrder[state.currentClashIndex];
      const regionInfo = REGIONS.find((r) => r.id === curRegion)!;
      if (!regionInfo.locations.includes(action.location)) return prev;

      // 1. Herald Reward
      if (
        !state.unnaturalAbundanceThisRound &&
        player.heraldLocation === action.location
      ) {
        let heraldInf = 1;
        for (const opp of state.players) {
          if (opp.id !== player.id && opp.heraldLocation === action.location) {
            if (opp.influence > 0) {
              opp.influence -= 1;
              heraldInf += 1;
            }
          }
        }
        gainInfluence(state, player, heraldInf, false);

        // Council of Relics cash-in!
        const wantRelics = action.spendRelicVotes ?? 0;
        if (wantRelics > 0) {
          let cashed = 0;
          const remain: typeof state.councils.relics = [];
          for (const e of state.councils.relics) {
            if (e.ownerId === player.id && cashed < wantRelics) {
              const v = e.isMarker
                ? 1
                : e.card
                  ? getCardVotes(state, player, e.card)
                  : 0;
              gainInfluence(state, player, v);
              removeCardFromCouncil(state, e, 'discard');
              cashed += 1;
            } else {
              remain.push(e);
            }
          }
          state.councils.relics = remain;
        }
        addLog(
          state,
          'Summer',
          `Herald Reward at ${LOCATIONS[action.location].name}: ${player.name} gained +${heraldInf} Influence!`,
          player.id,
        );
      }

      // 2. Location Reward (unless Sudden Eclipse is attached to this Region)
      const eclipseBlank = state.regionAttachments[curRegion].some(
        (a) => a.defId === 'wkg_sudden_eclipse',
      );
      if (!eclipseBlank) {
        const locInfo = LOCATIONS[action.location];
        const gained = gainInfluence(state, player, locInfo.baseInfluence);
        addLog(
          state,
          'Summer',
          `${player.name} claimed ${locInfo.name} (+${gained} Influence).`,
          player.id,
        );
        applyLocationNonInfluenceReward(state, player, action.location, {
          castleCardUid: action.castleCardUid,
          castleCouncil: action.castleCouncil,
          wildernessCardUid: action.wildernessCardUid,
          claimFavour: action.claimFavour,
          shrineCardUids: action.shrineCardUids,
          necropolisDiscardUids: action.necropolisDiscardUids,
        });

        // Location attachments (Merchants' Guild & The Golden Caravan)
        const nextLocIdx =
          (LOCATION_ORDER.indexOf(action.location) + 1) % LOCATION_ORDER.length;
        const nextLoc = LOCATION_ORDER[nextLocIdx];
        const stay: typeof state.locationAttachments[LocationId] = [];
        for (const att of state.locationAttachments[action.location]) {
          const attOwner = state.players.find((p) => p.id === att.ownerId);
          if (att.defId === 'kg_merchants_guild' && attOwner) {
            gainInfluence(state, attOwner, 1);
            stay.push(att);
          } else if (att.defId === 'wkg_golden_caravan' && attOwner) {
            if (attOwner.id === player.id) {
              gainInfluence(state, player, 2);
              state.locationAttachments[nextLoc].push(att);
            } else {
              gainInfluence(state, player, 1);
              stay.push(att);
            }
          } else {
            stay.push(att);
          }
        }
        state.locationAttachments[action.location] = stay;
      }

      state.pendingClashWinnerId = null;
      state.currentClashIndex += 1;
      beginRegionClash(state);
      return state;
    }

    case 'AUTUMN_GOVERN': {
      if (
        state.phase !== 'autumn_actions' ||
        state.activePlayerId !== player.id ||
        player.governedThisRound
      ) {
        return prev;
      }
      const idx = player.hand.findIndex((c) => c.uid === action.cardUid);
      if (idx < 0) return prev;
      const card = player.hand[idx];
      const votes = getCardVotes(state, player, card);
      if (votes <= 0) return prev;

      player.hand.splice(idx, 1);
      player.governedThisRound = true;
      state.councils[action.council].push({ card, ownerId: player.id });
      addLog(
        state,
        'Autumn',
        `${player.name} Governed ${getEffectiveCardDef(card).title} (${votes} Vote${votes > 1 ? 's' : ''}) into ${COUNCIL_BY_SUIT.coins === action.council ? 'Council of Relics' : action.council === 'secrets' ? 'Council of Secrets' : 'Council of Oaths'}.`,
        player.id,
      );
      return state;
    }

    case 'AUTUMN_JOURNEY': {
      if (
        state.phase !== 'autumn_actions' ||
        state.activePlayerId !== player.id ||
        player.journeyedThisRound
      ) {
        return prev;
      }
      let chosen: CardInstance | undefined;
      const hIdx = player.hand.findIndex((c) => c.uid === action.cardUid);
      if (hIdx >= 0) {
        if (getCardLore(state, player, player.hand[hIdx]) <= 0) return prev;
        [chosen] = player.hand.splice(hIdx, 1);
      } else if (playerHasKingdom(player, 'kg_adventuring_party')) {
        for (const rid of REGION_IDS) {
          const rIdx = state.regionCards[rid].findIndex(
            (rc) => rc.ownerId === player.id && rc.card.uid === action.cardUid,
          );
          if (rIdx >= 0) {
            if (
              getCardLore(state, player, state.regionCards[rid][rIdx].card) <= 0
            ) {
              return prev;
            }
            chosen = state.regionCards[rid].splice(rIdx, 1)[0].card;
            break;
          }
        }
      }
      if (!chosen) return prev;
      player.journeyedThisRound = true;
      performJourneyWithCard(state, player, chosen, 'Autumn');
      return state;
    }

    case 'BUY_SITE_OF_POWER': {
      if (state.activePlayerId !== player.id) return prev;
      // Check own Site of Power first, or opponent's if Binding Stone!
      let seller: OkcPlayerState | undefined = state.players.find(
        (p) =>
          p.siteOfPowerCards.includes(action.targetId) ||
          p.siteOfPowerHqs.includes(action.targetId),
      );
      if (!seller) return prev;
      if (
        seller.id !== player.id &&
        !playerHasKingdom(player, 'wkg_binding_stone')
      ) {
        return prev;
      }

      if (seller.siteOfPowerCards.includes(action.targetId)) {
        const cDef = FACTION_CARDS[action.targetId];
        const cost = cDef.loreCost ?? 99;
        if (player.lore < cost) return prev;
        player.lore -= cost;
        seller.siteOfPowerCards = seller.siteOfPowerCards.filter(
          (id) => id !== action.targetId,
        );
        player.hand.push({
          uid: `c_sop_${state.round}_${action.targetId}`,
          defId: action.targetId,
          ownerId: player.id,
          originalFaction: cDef.faction,
          deployInfluence: 0,
          tempCommands: [],
          tempTraits: [],
        });

        // The Queen, Long Ago on-acquire ability: Govern up to 3 cards from Lost/Discard into different Councils!
        if (action.targetId === 'nobility_adv_queen_long_ago') {
          for (const cid of ['relics', 'secrets', 'oaths'] as CouncilId[]) {
            const pool = [...player.lost, ...player.discard].filter(
              (c) => getCardVotes(state, player, c) > 0,
            );
            if (pool.length === 0) break;
            pool.sort(
              (a, b) => getCardVotes(state, player, b) - getCardVotes(state, player, a),
            );
            const pick = pool[0];
            const lIdx = player.lost.findIndex((c) => c.uid === pick.uid);
            if (lIdx >= 0) player.lost.splice(lIdx, 1);
            else {
              const dIdx = player.discard.findIndex((c) => c.uid === pick.uid);
              if (dIdx >= 0) player.discard.splice(dIdx, 1);
            }
            state.councils[cid].push({ card: pick, ownerId: player.id });
          }
        }
        addLog(
          state,
          'Autumn',
          `${player.name} spent ${cost} Lore to acquire ${cDef.title} from Site of Power!`,
          player.id,
        );
        return state;
      }

      if (
        seller.id === player.id &&
        seller.siteOfPowerHqs.includes(action.targetId)
      ) {
        const hDef = HQ_CARDS[action.targetId];
        if (player.lore < hDef.loreCost) return prev;
        player.lore -= hDef.loreCost;
        seller.siteOfPowerHqs = seller.siteOfPowerHqs.filter(
          (id) => id !== action.targetId,
        );
        player.hqs.push({
          defId: action.targetId,
          markers: hDef.setupMarkers ?? 0,
        });
        addLog(
          state,
          'Autumn',
          `${player.name} spent ${hDef.loreCost} Lore to establish HQ: ${hDef.title}!`,
          player.id,
        );
        return state;
      }
      return prev;
    }

    case 'USE_COUNCIL_SECRETS': {
      if (
        state.phase !== 'autumn_actions' ||
        state.activePlayerId !== player.id ||
        player.usedCouncilSecrets
      ) {
        return prev;
      }
      const votes = getCouncilVotes(state, 'secrets', player.id);
      if (votes <= 0) return prev;
      player.usedCouncilSecrets = true;
      const locs: LocationId[] =
        action.locations.length > 0
          ? action.locations.slice(0, votes)
          : Array<LocationId>(votes).fill('harvest_field');
      for (const loc of locs) {
        player.secretMarkersByLocation[loc] =
          (player.secretMarkersByLocation[loc] ?? 0) + 1;
      }
      addLog(
        state,
        'Autumn',
        `Council of Secrets: ${player.name} placed ${locs.length} Secret Marker(s).`,
        player.id,
      );
      for (const loc of LOCATION_ORDER) {
        if ((player.secretMarkersByLocation[loc] ?? 0) >= 4) {
          player.secretMarkersByLocation[loc] -= 4;
          applyLocationNonInfluenceReward(state, player, loc, {
            castleCardUid: action.rewardCardUid,
            castleCouncil: action.rewardCouncil,
            wildernessCardUid: action.rewardCardUid,
            claimFavour: true,
          });
        }
      }
      return state;
    }

    case 'USE_COUNCIL_OATHS': {
      if (
        state.phase !== 'autumn_actions' ||
        state.activePlayerId !== player.id ||
        player.usedCouncilOaths
      ) {
        return prev;
      }
      const myVotes = getCouncilVotes(state, 'oaths', player.id);
      if (myVotes <= 0) return prev;
      player.usedCouncilOaths = true;
      const maxOther = Math.max(
        0,
        ...state.players
          .filter((o) => o.id !== player.id)
          .map((o) => getCouncilVotes(state, 'oaths', o.id)),
      );
      const cap = myVotes > maxOther ? myVotes + 1 : myVotes;
      let recovered = 0;
      while (recovered < cap && player.supportersLost > 0) {
        player.supportersLost -= 1;
        player.supportersReady += 1;
        recovered += 1;
      }
      for (const rid of REGION_IDS) {
        while (
          recovered < cap &&
          (state.regionSupporters[rid][player.id] ?? 0) > 0
        ) {
          state.regionSupporters[rid][player.id] -= 1;
          player.supportersReady += 1;
          recovered += 1;
        }
      }
      addLog(
        state,
        'Autumn',
        `Council of Oaths: ${player.name} rallied ${recovered} Supporter(s) back to their Player Board!`,
        player.id,
      );
      return state;
    }
  }
}
