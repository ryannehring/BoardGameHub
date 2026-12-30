import { nextStateRandom, shuffleArray } from '../../hub/random';
import {
  ALL_KINGDOM_CARDS,
  COUNCIL_IDS,
  FACTION_CARDS,
  HQ_CARDS,
  LOCATIONS,
  MAX_HAND_SIZE,
  MIN_HAND_SIZE,
  REGION_IDS,
  REGIONS,
} from './data';
import {
  Archetype,
  CardInstance,
  ClashReportSide,
  CommandKind,
  CouncilId,
  FactionCardDef,
  FactionId,
  InfluenceSource,
  LocationId,
  NewQuestion,
  OkcPlayerState,
  OkcSeason,
  OkcState,
  OccupiedKingdomSlot,
  PlacedRegionCard,
  Question,
  RegionId,
  RoadSpace,
  Trait,
} from './types';

export const TOOTH = 'gathering_adv_ritual_tooth';
const COUNCIL_BY_SUIT = { coins: 'relics', books: 'secrets', swords: 'oaths' } as const;

// ---------------------------------------------------------------------------
// Words for the chronicle. `{p1}` is read as "You" by p1 and as a name by the others (tell.ts).

export const who = (player: { id: string }) => `{${player.id}}`;
export const whose = (player: { id: string }) => `{${player.id}'s}`;
export const theRegion = (region: RegionId) =>
  REGIONS.find((r) => r.id === region)!.name.replace('The', 'the');
/** "in the Highlands", "on the Plateau" */
export const inRegion = (region: RegionId) => `${region === 'plateau' ? 'on' : 'in'} ${theRegion(region)}`;
export const atPlace = (place: LocationId) => `the ${LOCATIONS[place].name}`;
export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const list = (words: string[]) =>
  words.length < 2 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;

export function seasonOf(state: OkcState): OkcSeason {
  if (state.phase.startsWith('spring')) return 'Spring';
  if (state.phase.startsWith('summer')) return 'Summer';
  return state.phase === 'autumn_actions' ? 'Autumn' : 'Winter';
}

export function nextId(state: OkcState): number {
  state.lastId = (state.lastId ?? Math.max(0, ...state.log.map((entry) => entry.id))) + 1;
  return state.lastId;
}

export function tell(
  state: OkcState,
  text: string,
  { by, about, season = seasonOf(state) }: { by?: OkcPlayerState; about?: string[]; season?: OkcSeason } = {},
) {
  state.log.push({
    id: nextId(state),
    round: state.round,
    season,
    text,
    ...(by ? { by: by.id, faction: by.faction } : {}),
    ...(about?.length ? { about } : {}),
  });
  if (state.log.length > 200) state.log.splice(0, state.log.length - 200);
}

export function ask(state: OkcState, question: NewQuestion) {
  state.questions = [...(state.questions ?? []), { ...question, id: nextId(state) } as Question];
}

// ---------------------------------------------------------------------------
// Players

export const playerOf = (state: OkcState, id: string) => state.players.find((p) => p.id === id)!;
export const rivalsOf = (state: OkcState, id: string) => state.players.filter((p) => p.id !== id);

export function gainInfluence(
  state: OkcState,
  player: OkcPlayerState,
  amount: number,
  from: InfluenceSource,
  canDouble = true,
): number {
  const gained = amount > 0 && canDouble && state.unnaturalAbundanceThisRound ? amount * 2 : amount;
  if (gained === 0) return 0;
  // A match from before the ledger: everything up to now is one entry.
  player.ledger ??= player.influence > 0 ? { earlier: player.influence } : {};
  player.ledger[from] = (player.ledger[from] ?? 0) + gained;
  player.influence += gained;
  return gained;
}

export const playerHasKingdom = (player: OkcPlayerState, defId: string) =>
  player.occupiedKingdom.some((s) => s.kingdomDefId === defId) ||
  player.supplyKingdom.some((s) => s.defId === defId);

export const playerHasHq = (player: OkcPlayerState, defId: string) =>
  player.hqs.some((h) => h.defId === defId);

/** Who the match waits for. The hidden choices of spring are made by everybody at once. */
export function whoMustAct(state: OkcState): string[] {
  if (state.phase === 'game_over') return [];
  const inOrder = (needed: (p: OkcPlayerState) => boolean) =>
    state.orderTrack.filter((id) => needed(playerOf(state, id)));
  if (state.questions?.length) return inOrder((p) => state.questions!.some((q) => q.playerId === p.id));
  if (state.phase === 'spring_bids') return inOrder((p) => !p.bidCard && !p.bidResolved && p.hand.length > 0);
  if (state.phase === 'spring_region_cards') return inOrder((p) => !p.passedStep && p.hand.length > 0);
  return [state.activePlayerId];
}

// ---------------------------------------------------------------------------
// What a card is worth, with everything that changes it

export function getEffectiveCardDef(card: { defId: string; copiedDefId?: string }): FactionCardDef {
  const base = FACTION_CARDS[card.defId];
  const copied = card.copiedDefId ? FACTION_CARDS[card.copiedDefId] : undefined;
  if (!copied) return base;
  if (card.defId === TOOTH) {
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
    title: `${base.title}, now ${copied.title}`,
    strength: base.strength,
    sheetIndex: base.sheetIndex,
  };
}

export const titleOf = (card: { defId: string }) => FACTION_CARDS[card.defId].title;
export const named = (card: { defId: string; copiedDefId?: string }) =>
  `${titleOf(card)} (${getEffectiveCardDef(card).strength})`;

/** Does this card carry the printed text of `defId`, by itself or as a copy? */
export function hasText(card: CardInstance, defId: string): boolean {
  if (card.copiedDefId === defId) return true;
  return card.defId === defId && (!card.copiedDefId || card.defId === TOOTH);
}
/** The Agents of the basic decks: a rival Follower in the same battle kills them. */
export const fearsFollowers = (card: CardInstance) => (card.copiedDefId ?? card.defId).endsWith('_agent');

const poisoned = (state: OkcState, ownerId: string, region: RegionId) =>
  state.regionAttachments[region].some((a) => a.defId === 'kg_poisoners_ball' && a.ownerId !== ownerId);

const silencedByGuerrilla = (state: OkcState, ownerId: string, card: CardInstance, region: RegionId) =>
  getEffectiveCardDef(card).archetype !== 'heir' &&
  state.regionCards[region].some(
    (rc) =>
      rc.revealed &&
      rc.ownerId !== ownerId &&
      hasText(rc.card, 'uprising_adv_guerrilla') &&
      !poisoned(state, rc.ownerId, region),
  );

export function isCardBlankedInRegion(
  state: OkcState,
  ownerId: string,
  card: CardInstance,
  region?: RegionId,
): boolean {
  if (!region) return false;
  return poisoned(state, ownerId, region) || silencedByGuerrilla(state, ownerId, card, region);
}

/** The kind of a card; the Guerrilla Fighters take even that away. */
export function kindOf(state: OkcState, ownerId: string, card: CardInstance, region?: RegionId): Archetype | null {
  if (region && silencedByGuerrilla(state, ownerId, card, region)) return null;
  return getEffectiveCardDef(card).archetype;
}

export function getCardTraits(
  state: OkcState,
  player: OkcPlayerState,
  card: CardInstance,
  region?: RegionId,
): Trait[] {
  const blanked = isCardBlankedInRegion(state, player.id, card, region);
  const set = new Set<Trait>(blanked ? [] : getEffectiveCardDef(card).traits);
  for (const t of card.tempTraits) set.add(t);
  if (playerHasKingdom(player, 'kg_adventuring_party')) set.add('pathfinder');
  if (playerHasHq(player, 'hq_new_havens_harbour')) set.add('invulnerable');
  if (kindOf(state, player.id, card, region) === 'heir' && player.heirsResilientThisRound) set.add('resilient');
  if (state.arrowsBlankResilientThisRound) set.delete('resilient');
  return Array.from(set);
}

export function getCardCommands(
  state: OkcState,
  player: OkcPlayerState,
  card: CardInstance,
  region?: RegionId,
): CommandKind[] {
  const blanked = isCardBlankedInRegion(state, player.id, card, region);
  const set = new Set<CommandKind>(blanked ? [] : getEffectiveCardDef(card).commands);
  for (const c of card.tempCommands) set.add(c);
  const kind = kindOf(state, player.id, card, region);
  if (kind === 'trader' && playerHasHq(player, 'hq_wandering_embassy')) set.add('flank');
  if (kind === 'heir') {
    if (playerHasKingdom(player, 'kg_the_great_wing')) set.add('flank');
    if (player.heirsDeadlyThisRound) set.add('deadly');
    if (playerHasKingdom(player, 'kg_assassins_guild')) {
      set.add('deadly');
      set.add('retreat');
    }
    if (playerHasKingdom(player, 'kg_siege_commander')) set.add('deploy_1');
  }
  if ((kind === 'follower' || kind === 'cavalry') && playerHasKingdom(player, 'kg_countryside_reservists')) {
    set.add('deploy_1');
  }
  return Array.from(set);
}

export function getCardVotes(state: OkcState, player: OkcPlayerState, card: CardInstance): number {
  const def = getEffectiveCardDef(card);
  let votes = def.votes;
  if (votes === 0 && playerHasHq(player, 'hq_royal_bank')) votes += 1;
  if (def.archetype === 'follower' && playerHasKingdom(player, 'kg_tin_crowns')) {
    votes += state.orderTrack[0] === player.id ? 1 : 2;
  }
  return votes;
}

export function getCardLore(_state: OkcState, player: OkcPlayerState, card: CardInstance): number {
  const { lore } = getEffectiveCardDef(card);
  return lore === 1 && playerHasKingdom(player, 'kg_endless_library') ? 2 : lore;
}

/** Markers in councils count for the Syndicate, and while the Bringer of the Word sits in a council. */
export const markersCount = (state: OkcState, player: OkcPlayerState) =>
  playerHasHq(player, 'hq_the_syndicate') ||
  COUNCIL_IDS.some((id) =>
    state.councils[id].some((e) => e.ownerId === player.id && e.card?.defId === 'gathering_adv_bringer_word'),
  );

export function getCouncilVotes(state: OkcState, council: CouncilId, playerId: string): number {
  const player = playerOf(state, playerId);
  if (!player) return 0;
  let total = 0;
  for (const entry of state.councils[council]) {
    if (entry.ownerId !== playerId) continue;
    if (entry.isMarker) total += markersCount(state, player) ? 1 : 0;
    else if (entry.card) total += getCardVotes(state, player, entry.card);
  }
  return total;
}

// ---------------------------------------------------------------------------
// Bids and Kingdom cards

export function getBidStrength(state: OkcState, player: OkcPlayerState, card: CardInstance): number {
  if (state.royalSealTriggeredBy && state.royalSealTriggeredBy !== player.id) return 0;
  return getEffectiveCardDef(card).strength + (playerHasKingdom(player, 'kg_white_watchtowers') ? 5 : 0);
}

export function getOccupyingStrength(victim: OkcPlayerState, slotIndex: number): number {
  const slot = victim.occupiedKingdom[slotIndex];
  if (!slot) return 999;
  if (!slot.occupyingCard) return 10;
  return getEffectiveCardDef(slot.occupyingCard).strength + (playerHasKingdom(victim, 'kg_white_watchtowers') ? 5 : 0);
}

/** Why this Kingdom card cannot be stolen with this bid; null when it can. */
export function whyNotSteal(
  state: OkcState,
  thief: OkcPlayerState,
  bidCard: CardInstance,
  victim: OkcPlayerState,
  slotIndex: number,
): string | null {
  const slot = victim.occupiedKingdom[slotIndex];
  if (!slot || thief.id === victim.id) return 'That is your own card.';
  if (playerHasKingdom(thief, 'kg_white_watchtowers')) return 'You hold the White Watchtowers: no stealing.';
  if (slot.isMoonshineSlot) return 'Nobody can steal from Moonshine Cove.';
  const mine =
    getBidStrength(state, thief, bidCard) + (playerHasKingdom(thief, 'kg_emboldened_brigands') ? 3 : 0);
  const guard =
    getEffectiveCardDef(bidCard).archetype === 'champion' ? 0 : getOccupyingStrength(victim, slotIndex);
  return mine > guard ? null : `The guard has ${guard}. You need more than that, and your bid counts ${mine}.`;
}

export const canStealKingdomSlot = (...args: Parameters<typeof whyNotSteal>) => whyNotSteal(...args) === null;

/** The usual two spaces, without Moonshine Cove. */
export const usualSlots = (player: OkcPlayerState) =>
  player.occupiedKingdom.filter((s) => !s.isMoonshineSlot && s.occupyingCard);

export const needsRoom = (player: OkcPlayerState) =>
  usualSlots(player).length >= 2 && !playerHasKingdom(player, 'wkg_islands_in_sky');

export function roadCard(state: OkcState, space: RoadSpace): string | null {
  if (space === 'top') return state.kingdomDeck[0] ?? null;
  if (space === 'second') return state.kingdomDeck[1] ?? null;
  if (space === 'third') return state.kingdomDeck[2] ?? null;
  return state.greatRoad[space];
}

/** The spaces this player can take a card from, the face-up ones first. */
export function roadSpaces(state: OkcState, player: OkcPlayerState): RoadSpace[] {
  const spaces: RoadSpace[] = ['top', 0, 1, 2];
  if (playerHasKingdom(player, 'kg_old_kings_eye')) spaces.push('second', 'third');
  return spaces.filter((space) => roadCard(state, space));
}

export function takeFromRoad(state: OkcState, space: RoadSpace): string {
  const id = roadCard(state, space)!;
  if (typeof space === 'number') state.greatRoad[space] = null;
  else state.kingdomDeck.splice(state.kingdomDeck.indexOf(id), 1);
  ensureKingdomDeck(state);
  return id;
}

export function ensureKingdomDeck(state: OkcState) {
  if (state.kingdomDeck.length === 0 && state.kingdomDiscard.length > 0) {
    state.kingdomDeck = shuffleArray(state.kingdomDiscard, () => nextStateRandom(state));
    state.kingdomDiscard = [];
  }
}

export function changeHandSize(player: OkcPlayerState, by: number) {
  player.handSize = Math.min(MAX_HAND_SIZE, Math.max(MIN_HAND_SIZE, player.handSize + by));
}

/** A Kingdom card leaves its space; the card on it goes to its owner's hand or discard pile. */
export function emptySlot(
  state: OkcState,
  player: OkcPlayerState,
  slot: OccupiedKingdomSlot,
  occupierTo: 'hand' | 'discard' = 'hand',
): string {
  player.occupiedKingdom.splice(player.occupiedKingdom.indexOf(slot), 1);
  if (slot.kingdomDefId === 'kg_old_kings_signet') changeHandSize(player, -1);
  if (slot.occupyingCard) {
    if (occupierTo === 'hand') toHand(state, player, slot.occupyingCard);
    else player.discard.push(clean(slot.occupyingCard));
  }
  return slot.kingdomDefId;
}

export function fillSlot(
  state: OkcState,
  player: OkcPlayerState,
  kingdomDefId: string,
  card: CardInstance,
  { giveBack, moonshine = false }: { giveBack?: string; moonshine?: boolean } = {},
) {
  const old = moonshine
    ? player.occupiedKingdom.find((s) => s.isMoonshineSlot)
    : player.occupiedKingdom.find((s) => s.kingdomDefId === giveBack);
  if (old) state.kingdomDiscard.push(emptySlot(state, player, old));
  if (!moonshine && usualSlots(player).length >= 2) {
    // Islands in the Sky: an extra space guards itself
    player.discard.push(clean(card));
    player.occupiedKingdom.push({ kingdomDefId });
  } else {
    player.occupiedKingdom.push({
      kingdomDefId,
      occupyingCard: card,
      ...(moonshine ? { isMoonshineSlot: true } : {}),
    });
  }
  if (kingdomDefId === 'kg_old_kings_signet') changeHandSize(player, 1);
  afterAcquiring(state, player, kingdomDefId);
}

export function afterAcquiring(state: OkcState, player: OkcPlayerState, kingdomDefId: string) {
  if (!playerHasHq(player, 'hq_the_syndicate')) return;
  const council = COUNCIL_BY_SUIT[ALL_KINGDOM_CARDS[kingdomDefId].suit];
  const mine = state.councils[council].filter((e) => e.ownerId === player.id && e.isMarker);
  if (mine.length >= 2) return;
  state.councils[council].push({ ownerId: player.id, isMarker: true });
  tell(state, `${who(player)} put a marker on the ${councilName(council)}: 1 more vote there (The Syndicate).`, {
    by: player,
  });
}

export const councilName = (council: CouncilId) =>
  ({ relics: 'Council of Relics', secrets: 'Council of Secrets', oaths: 'Council of Oaths' })[council];

/** The bids are ordered, the highest first; equal bids in turn order. */
export function orderBids(state: OkcState) {
  state.bidQueue = state.players
    .filter((p) => p.bidCard && !p.bidResolved)
    .map((p) => ({ playerId: p.id, effectiveStrength: getBidStrength(state, p, p.bidCard!) }))
    .sort(
      (a, b) =>
        b.effectiveStrength - a.effectiveStrength ||
        state.orderTrack.indexOf(a.playerId) - state.orderTrack.indexOf(b.playerId),
    );
  if (state.bidQueue.length > 0) state.activePlayerId = state.bidQueue[0].playerId;
}

/** Writes down all bids in the order in which the players choose. */
export function reportBids(state: OkcState) {
  orderBids(state);
  state.bidReport = {
    id: nextId(state),
    round: state.round,
    bids: state.bidQueue.map(({ playerId, effectiveStrength }) => {
      const player = playerOf(state, playerId);
      const card = player.bidCard!;
      const printed = getEffectiveCardDef(card).strength;
      return {
        playerId,
        cardDefId: card.defId,
        strength: effectiveStrength,
        ...(effectiveStrength > printed ? { note: `${printed} + 5 White Watchtowers` } : {}),
      };
    }),
    ...(state.royalSealTriggeredBy ? { sealedBy: state.royalSealTriggeredBy } : {}),
  };
}

/** The bids are open and nobody can change them any more: the highest one chooses. */
export function startChoosing(state: OkcState) {
  const first = state.bidQueue[0] && playerOf(state, state.bidQueue[0].playerId);
  if (!first) return;
  tell(
    state,
    `The bids: ${state.bidReport!.bids.map((b) => `${who({ id: b.playerId })} ${b.strength}`).join(', ')}. ${who(first)} ${verb(first, 'chooses', 'choose')} first.`,
  );
  if (playerHasKingdom(first, 'kg_white_watchtowers')) {
    const gained = gainInfluence(state, first, 1, 'kingdom');
    tell(state, `White Watchtowers: ${gained} Influence for ${who(first)}, whose bid is the highest.`, { by: first });
  }
}

/** Another word for the player who reads it: "Rose chooses", "You choose". */
export const verb = (player: { id: string }, others: string, you: string) => `{${player.id}|${others}|${you}}`;

// ---------------------------------------------------------------------------
// The map

export function placedCards(state: OkcState, playerId: string) {
  return REGION_IDS.flatMap((region) =>
    state.regionCards[region].filter((rc) => rc.ownerId === playerId).map((rc) => ({ region, rc })),
  );
}
/** "Active" on the cards: face up next to a region. */
export const activeCards = (state: OkcState, playerId: string) =>
  placedCards(state, playerId).filter(({ rc }) => rc.revealed);

export const currentRegion = (state: OkcState): RegionId | null =>
  state.phase.startsWith('summer') && state.clashOrder ? (state.clashOrder[state.currentClashIndex] ?? null) : null;

/** Regions that have not fought yet, without the one that fights now. */
export const laterRegions = (state: OkcState): RegionId[] =>
  state.clashOrder ? state.clashOrder.slice(state.currentClashIndex + 1) : [];

/** The cards that count now: after a tie only the newly added ones. */
export const clashCards = (state: OkcState, region: RegionId) =>
  state.regionCards[region].filter((rc) => (rc.tieRound ?? 0) === (state.tieRound ?? 0));

export function lockedFor(state: OkcState, region: RegionId, playerId: string): boolean {
  if (!state.martialLawRegions.includes(region) || state.supportersUsedClashRegions.includes(region)) return false;
  const by = state.martialLawBy?.[region] ?? state.players.find((p) => p.faction === 'nobility')?.id;
  return by !== playerId;
}

export const supportersIn = (state: OkcState, region: RegionId, playerId: string) =>
  state.regionSupporters[region][playerId] ?? 0;

export function moveSupporters(state: OkcState, playerId: string, from: RegionId | 'lost', to: RegionId | 'ready', n = 1) {
  const player = playerOf(state, playerId);
  if (from === 'lost') player.supportersLost -= n;
  else state.regionSupporters[from][playerId] = supportersIn(state, from, playerId) - n;
  if (to === 'ready') player.supportersReady += n;
  else state.regionSupporters[to][playerId] = supportersIn(state, to, playerId) + n;
}

/** The strength of one side, line by line. Without the dead of the night; `hiddenToo` counts cards that lie face down. */
export function clashSide(
  state: OkcState,
  region: RegionId,
  playerId: string,
  { dead = [], hiddenToo = false }: { dead?: string[]; hiddenToo?: boolean } = {},
): ClashReportSide {
  const player = playerOf(state, playerId);
  const cards = clashCards(state, region)
    .filter((rc) => rc.ownerId === playerId && (rc.revealed || hiddenToo) && !dead.includes(rc.card.uid))
    .map((rc) => ({
      uid: rc.card.uid,
      defId: rc.card.defId,
      ...(rc.card.copiedDefId ? { copiedDefId: rc.card.copiedDefId } : {}),
      strength: getEffectiveCardDef(rc.card).strength,
      ...(rc.via ? { via: rc.via } : {}),
    }));
  const bonuses: ClashReportSide['bonuses'] = [];
  if (!state.supportersUsedClashRegions.includes(region)) {
    const supporters = supportersIn(state, region, playerId);
    if (supporters) {
      bonuses.push({ label: count(supporters, 'supporter'), amount: supporters });
      if (player.stonesBonusThisRound) bonuses.push({ label: 'School of the Stones', amount: supporters });
    }
    if (
      playerHasKingdom(player, 'wkg_the_wyrm') &&
      player.heraldLocation &&
      LOCATIONS[player.heraldLocation].region === region
    ) {
      bonuses.push({ label: 'The Wyrm with the Herald', amount: 5 });
    }
  }
  if (currentRegion(state) === region) {
    for (const bonus of state.clashBonuses ?? []) {
      if (bonus.playerId === playerId) bonuses.push({ label: bonus.label, amount: bonus.amount });
    }
  }
  let total = [...cards.map((c) => c.strength), ...bonuses.map((b) => b.amount)].reduce((sum, n) => sum + n, 0);
  const halved =
    total > 0 &&
    state.regionAttachments[region].some((a) => a.defId === 'kg_ruined_citadel' && a.ownerId !== playerId);
  if (halved) total = Math.ceil(total / 2);
  return { playerId, cards, bonuses, ...(halved ? { halvedBy: 'Ruined Citadel' } : {}), total };
}

export const computeClashStrength = (state: OkcState, region: RegionId, playerId: string) =>
  clashSide(state, region, playerId).total;

// ---------------------------------------------------------------------------
// Moving cards. Every card is in exactly one place, always.

/** What a card gained for a battle or a year does not go with it when it leaves the map. */
export function clean(card: CardInstance): CardInstance {
  card.deployInfluence = 0;
  card.tempCommands = [];
  card.tempTraits = [];
  delete card.copiedDefId;
  delete card.ambushFromDiscard;
  delete card.journeyAfterRetreat;
  return card;
}

/** The hand never holds more than the hand size: then the card waits on top of the deck. */
export function toHand(state: OkcState, player: OkcPlayerState, card: CardInstance) {
  clean(card);
  if (player.hand.length < player.handSize) {
    player.hand.push(card);
    return;
  }
  player.deck.unshift(card);
  tell(state, `${whose(player)} hand is full: the card goes on top of the deck.`, { by: player });
}

export function takeFrom(pile: CardInstance[], uid: string): CardInstance | undefined {
  const index = pile.findIndex((c) => c.uid === uid);
  return index < 0 ? undefined : pile.splice(index, 1)[0];
}

export function takeFromMap(state: OkcState, uid: string): PlacedRegionCard | undefined {
  for (const region of REGION_IDS) {
    const index = state.regionCards[region].findIndex((rc) => rc.card.uid === uid);
    if (index >= 0) return state.regionCards[region].splice(index, 1)[0];
  }
  return undefined;
}

export function newCard(state: OkcState, defId: string, ownerId: string): CardInstance {
  return {
    uid: `c_${state.round}_${nextId(state)}_${defId}`,
    defId,
    ownerId,
    originalFaction: FACTION_CARDS[defId].faction as FactionId,
    deployInfluence: 0,
    tempCommands: [],
    tempTraits: [],
  };
}

export function drawCards(state: OkcState, player: OkcPlayerState, most = 99) {
  for (let drawn = 0; drawn < most && player.hand.length < player.handSize; drawn++) {
    if (player.deck.length === 0) {
      if (player.discard.length === 0) return;
      player.deck = shuffleArray(player.discard, () => nextStateRandom(state));
      player.discard = [];
      const benefactor = player.supplyKingdom.findIndex((s) => s.defId === 'kg_mysterious_benefactor');
      if (benefactor >= 0) {
        state.kingdomDiscard.push(player.supplyKingdom.splice(benefactor, 1)[0].defId);
        tell(
          state,
          `${whose(player)} deck ran out, and the discard pile became the new one. The Mysterious Benefactor paid for it: the hand size stays ${player.handSize}.`,
          { by: player, about: [player.id] },
        );
      } else {
        changeHandSize(player, -1);
        tell(
          state,
          `${whose(player)} deck ran out: the discard pile became the new deck, and the hand size is ${player.handSize} now.`,
          { by: player, about: [player.id] },
        );
      }
      if (player.hand.length >= player.handSize) return;
    }
    player.hand.push(player.deck.shift()!);
  }
}

/** An entry leaves a council; `index` counts in that council. */
export function leaveCouncil(state: OkcState, council: CouncilId, index: number, to: 'usual' | 'deck' = 'usual') {
  const [entry] = state.councils[council].splice(index, 1);
  if (!entry?.card) return;
  const owner = playerOf(state, entry.ownerId);
  if (to === 'deck') owner.deck.unshift(clean(entry.card));
  else if (playerHasHq(owner, 'hq_wandering_embassy') || playerHasKingdom(owner, 'kg_airship_docks')) {
    toHand(state, owner, entry.card);
  } else if (entry.card.defId === 'gathering_adv_bringer_word') owner.lost.push(clean(entry.card));
  else owner.discard.push(clean(entry.card));
}

export function clearCouncil(state: OkcState, council: CouncilId, keepOf?: string) {
  for (let i = state.councils[council].length - 1; i >= 0; i--) {
    if (state.councils[council][i].ownerId !== keepOf) leaveCouncil(state, council, i);
  }
}

export function goOnJourney(state: OkcState, player: OkcPlayerState, card: CardInstance) {
  const pathfinder = getCardTraits(state, player, card).includes('pathfinder');
  const caves = pathfinder && playerHasKingdom(player, 'kg_glittering_caves');
  const lore = getCardLore(state, player, card) + (caves ? 1 : 0);
  const influence = caves ? gainInfluence(state, player, 1, 'kingdom') : 0;
  player.lore += lore;
  const name = titleOf(card);
  let after: string;
  if (playerHasKingdom(player, 'kg_airship_docks')) {
    player.deck.push(clean(card));
    after = 'The Airship Docks bring it back under the deck.';
  } else if (pathfinder) {
    player.discard.push(clean(card));
    after = 'It is a Pathfinder and goes to the discard pile.';
  } else {
    player.lost.push(clean(card));
    after = 'The card is lost.';
  }
  tell(
    state,
    `${who(player)} sent ${name} on a journey: ${lore} Lore${influence ? ` and ${influence} Influence` : ''}. ${after}`,
    { by: player },
  );
}

/** Every card in the match, wherever it is: for clearing marks, and for the test that none is ever lost. */
export function everyCard(state: OkcState): CardInstance[] {
  return [
    ...state.players.flatMap((p) => [
      ...p.hand,
      ...p.deck,
      ...p.discard,
      ...p.lost,
      ...p.burned,
      ...(p.bidCard ? [p.bidCard] : []),
      ...p.occupiedKingdom.flatMap((s) => (s.occupyingCard ? [s.occupyingCard] : [])),
    ]),
    ...REGION_IDS.flatMap((r) => state.regionCards[r].map((rc) => rc.card)),
    ...COUNCIL_IDS.flatMap((c) => state.councils[c].flatMap((e) => (e.card ? [e.card] : []))),
    ...Object.values(state.tiebreakPlayed).filter((c): c is CardInstance => c !== 'pass'),
  ];
}

/** Each command works once in a battle and once in autumn. */
export function freshCommands(state: OkcState) {
  for (const card of everyCard(state)) delete card.usedCommandsThisRound;
}

export const priceOf = (id: string) => FACTION_CARDS[id]?.loreCost ?? HQ_CARDS[id]?.loreCost ?? 99;
