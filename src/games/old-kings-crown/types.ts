export type FactionId = 'nobility' | 'uprising' | 'clans' | 'gathering';

export type RegionId = 'highlands' | 'plateau' | 'lowlands';

export type LocationId =
  | 'castle'
  | 'wilderness'
  | 'harvest_field'
  | 'battlefield'
  | 'shrine'
  | 'necropolis';

export type CouncilId = 'relics' | 'secrets' | 'oaths';

export type SuitId = 'coins' | 'books' | 'swords';

export type Archetype =
  | 'ruse'
  | 'trader'
  | 'follower'
  | 'agent'
  | 'cavalry'
  | 'war_machine'
  | 'captain'
  | 'heir'
  | 'champion';

export type Trait = 'resilient' | 'invulnerable' | 'pathfinder';

export type CommandKind =
  | 'ambush'
  | 'retreat'
  | 'flank'
  | 'rally_self'
  | 'rally_two'
  | 'deploy_1'
  | 'deadly';

export type SeasonTag =
  | 'spring'
  | 'day'
  | 'night'
  | 'autumn'
  | 'winter'
  | 'passive'
  | 'instant';

export interface FactionCardDef {
  id: string;
  faction: FactionId;
  title: string;
  strength: number;
  archetype: Archetype;
  votes: number;
  lore: number;
  traits: Trait[];
  commands: CommandKind[];
  loreCost?: number; // present on Advanced Faction Cards on Site of Power
  startsInHand?: boolean; // Heir starts in Hand
  sheetIndex: number; // 0..17 in 5x4 faction sheet
  rulesText?: string;
  flavorText?: string;
}

export interface HqCardDef {
  id: string;
  faction: FactionId;
  title: string;
  loreCost: number;
  season: SeasonTag;
  setupMarkers?: number;
  sheetIndex: number; // 0..5 in 6x1 hq_cards.webp
  rulesText: string;
  flavorText?: string;
}

export interface TacticDef {
  id: string;
  faction: FactionId;
  title: string;
  season: SeasonTag;
  setupMarkers?: number;
  sheetIndex: number; // 0..15 in 4x4 tactics.webp
  rulesText: string;
}

export interface KingdomCardDef {
  id: string;
  title: string;
  suit: SuitId;
  expansion: 'base' | 'wild';
  sheetIndex: number; // 0..50 in 9x6 kingdom_cards.webp, or 0..14 in 4x4 wild_kingdom_cards.webp
  acquireMode: 'occupy' | 'supply' | 'region' | 'location' | 'instant';
  season: SeasonTag;
  rulesText: string;
}

export interface FactionInfo {
  id: FactionId;
  name: string;
  shortName: string;
  color: string;
  accent: string;
  tagline: string;
  favourTitle: string;
  favourSeason: 'spring' | 'day' | 'autumn';
  favourText: string;
  cardSheet: string;
  playerBoard: string;
}

export interface RegionInfo {
  id: RegionId;
  name: string;
  subtitle: string;
  locations: [LocationId, LocationId];
}

export interface LocationInfo {
  id: LocationId;
  region: RegionId;
  name: string;
  baseInfluence: number;
  rewardText: string;
}

export interface CardInstance {
  uid: string;
  defId: string;
  ownerId: string; // current controlling player ID (supports Binding Stone Allies!)
  originalFaction: FactionId;
  deployInfluence: number; // Influence tokens placed via Deploy (1)
  tempCommands: CommandKind[]; // Temporary Commands gained for Clash / Round
  tempTraits: Trait[]; // Temporary Traits gained for Clash / Round
  usedCommandsThisRound?: CommandKind[]; // Commands already resolved on this card during this Clash / Round
  temporaryToken?: boolean; // Synthetic virtual token (e.g., The Sword That Slept) removed in Winter cleanup
  copiedDefId?: string; // Shapeshifter's Mirror copy target
}

export interface OccupiedKingdomSlot {
  kingdomDefId: string;
  occupyingCard: CardInstance;
  isMoonshineSlot?: boolean;
  usedThisRound?: boolean;
}

export interface TacticState {
  defId: string;
  exhausted: boolean;
  burned: boolean;
  markers: number;
  usedThisRound?: boolean;
}

export interface HqState {
  defId: string;
  markers: number;
  usedThisRound?: boolean;
}

export interface SupplyKingdomState {
  defId: string;
  usedThisRound?: boolean;
}

export interface CouncilEntry {
  card?: CardInstance; // undefined if a Faction Marker (The Syndicate / Bringer of the Word)
  ownerId: string;
  isMarker?: boolean;
}

export interface PlacedRegionCard {
  card: CardInstance;
  ownerId: string;
  revealed: boolean;
  isAmbush?: boolean;
}

export interface MapKingdomAttachment {
  defId: string;
  ownerId: string;
  usedThisRound?: boolean;
}

export interface OkcPlayerState {
  id: string;
  name: string;
  faction: FactionId;
  isAi: boolean;
  aiDifficulty?: 'normal' | 'veteran';
  influence: number;
  lore: number;
  handSize: number;
  deck: CardInstance[];
  hand: CardInstance[];
  discard: CardInstance[];
  lost: CardInstance[];
  burned: CardInstance[];
  siteOfPowerCards: string[]; // FactionCardDef.id
  siteOfPowerHqs: string[]; // HqCardDef.id
  hqs: HqState[];
  tactics: TacticState[];
  occupiedKingdom: OccupiedKingdomSlot[];
  supplyKingdom: SupplyKingdomState[];
  heraldLocation: LocationId | null;
  supportersReady: number;
  supportersLost: number;
  // Per-step / per-round tracking
  bidCard: CardInstance | null;
  bidResolved: boolean;
  governedThisRound: boolean;
  journeyedThisRound: boolean;
  usedCouncilSecrets: boolean;
  usedCouncilOaths: boolean;
  usedFavourThisRound: number;
  usedSimulacrumThisRound: boolean;
  passedStep: boolean;
  // Temporary round buffs from Tactics / Favour / Cards
  heirsResilientThisRound: boolean;
  heirsDeadlyThisRound: boolean;
  eliminateBonusThisRound: boolean; // School of the Streets: +1i & +1p on Eliminate
  stormsBonusThisRound: boolean; // School of the Storms: +1i most supporters, +1p most Active cards
  stonesBonusThisRound: boolean; // School of the Stones: Supporters +1 extra Str & stay on map
  secretMarkersByLocation: Record<LocationId, number>; // Council of Secrets markers
}

export type OkcPhase =
  | 'spring_bids'
  | 'spring_resolve_bids'
  | 'spring_heralds'
  | 'spring_region_cards'
  | 'spring_actions'
  | 'summer_clash_order'
  | 'summer_clash_day'
  | 'summer_clash_tiebreak'
  | 'summer_claim_reward'
  | 'autumn_actions'
  | 'game_over';

export interface PendingBidQueueItem {
  playerId: string;
  effectiveStrength: number;
}

export interface ClashSummary {
  region: RegionId;
  winnerId: string | null;
  strengthByPlayer: Record<string, number>;
  eliminatedCardTitles: string[];
}

export interface OkcLogEntry {
  id: number;
  round: number;
  season: 'Spring' | 'Summer' | 'Autumn' | 'Winter' | 'Setup';
  text: string;
  faction?: FactionId;
}

export interface OkcConfig {
  players: {
    id: string;
    name: string;
    faction: FactionId;
    isAi: boolean;
    aiDifficulty?: 'normal' | 'veteran';
  }[];
  maxRounds: 4 | 5 | 6;
  wildKingdomCount?: 0 | 5 | 10 | 15;
  seed?: number;
}

export interface OkcState {
  seed: number;
  rng: number;
  round: number;
  maxRounds: 4 | 5 | 6;
  wildKingdomCount: 0 | 5 | 10 | 15;
  phase: OkcPhase;
  players: OkcPlayerState[];
  orderTrack: string[]; // playerIds from 1st to last
  activePlayerId: string; // current turn-order actor (when applicable)
  // Great Road & Kingdom Deck
  kingdomDeck: string[]; // KingdomCardDef.id (index 0 = top of deck, face-up as 4th Great Road card!)
  greatRoad: (string | null)[]; // 3 face-up slots [left, mid, right] (+ kingdomDeck[0] = 4 total)
  kingdomDiscard: string[];
  kingdomBurned: string[];
  // Map state
  regionCards: Record<RegionId, PlacedRegionCard[]>;
  regionSupporters: Record<RegionId, Record<string, number>>; // region -> playerId -> count
  regionAttachments: Record<RegionId, MapKingdomAttachment[]>;
  locationAttachments: Record<LocationId, MapKingdomAttachment[]>;
  martialLawRegions: RegionId[]; // Regions locked by Martial Law this Round
  clashOrder: [RegionId, RegionId, RegionId] | null;
  currentClashIndex: number; // 0, 1, 2
  supportersUsedClashRegions: RegionId[]; // Regions that already had their first Clash this Round
  tiedPlayerIds: string[];
  tiebreakPlayed: Record<string, CardInstance | 'pass'>;
  pendingClashWinnerId: string | null;
  lastClashSummary: ClashSummary | null;
  // Councils
  councils: Record<CouncilId, CouncilEntry[]>;
  // Kingdom's Favour
  favourHolderId: string | null; // null = sitting on Harvest Field
  favourUses: number; // 3, 2, 1 (0 -> returns to Harvest Field)
  // Round-wide modifiers (Wild Kingdom)
  arrowsBlankResilientThisRound: boolean;
  unnaturalAbundanceThisRound: boolean;
  // Spring Bid resolution queue
  bidQueue: PendingBidQueueItem[];
  greatRoadTakenCountThisRound: number;
  royalSealTriggeredBy: string | null;
  // Winner
  winnerId: string | null;
  log: OkcLogEntry[];
}

export type OkcAction =
  | { type: 'SUBMIT_BID'; playerId: string; cardUid: string }
  | {
      type: 'RESOLVE_BID';
      playerId: string;
      choice: 'take_road' | 'steal' | 'return_hand';
      roadSlot?: 'deck_top' | 0 | 1 | 2;
      replaceSlotIndex?: number;
      targetLocation?: LocationId;
      targetRegion?: RegionId;
      stealTargetPlayerId?: string;
      stealSlotIndex?: number;
      useMoonshineSlot?: boolean;
    }
  | { type: 'ACTIVATE_ROYAL_SEAL'; playerId: string }
  | { type: 'PLACE_HERALD'; playerId: string; location: LocationId }
  | {
      type: 'SUBMIT_REGION_CARDS';
      playerId: string;
      assignments: Record<RegionId, string>; // region -> cardUid in hand
    }
  | {
      type: 'PLACE_SUPPORTERS';
      playerId: string;
      region: RegionId;
      count: number;
    }
  | {
      type: 'SET_CLASH_ORDER';
      playerId: string;
      order: [RegionId, RegionId, RegionId];
    }
  | {
      type: 'USE_COMMAND';
      playerId: string;
      cardUid: string;
      command: CommandKind;
      targetCardUid?: string;
      secondTargetCardUid?: string;
      targetRegion?: RegionId;
      moveSupportersCount?: number; // Raid & Raze
      fromDiscard?: boolean; // The Door in the Night 2nd marker
    }
  | {
      type: 'USE_FAVOUR';
      playerId: string;
      option?: 'influence' | 'resilient'; // Nobility Regal Guard
      targetRegion?: RegionId; // Uprising Spy Network / Clans Prophet / Gathering Moon
      swapRegion?: RegionId;
      swapCardUid?: string;
      targetLocation?: LocationId; // Clans Prophet of the Waves
      targetCardUid?: string; // Gathering Herald of the Moon
    }
  | {
      type: 'USE_TACTIC';
      playerId: string;
      tacticDefId: string;
      targetRegion?: RegionId;
      targetRegion2?: RegionId;
      targetCouncil?: CouncilId;
      targetPlayerId?: string;
      targetSlotIndex?: number;
      targetCardUid?: string;
      secondCardUid?: string;
      thirdCardUid?: string;
    }
  | {
      type: 'USE_HQ';
      playerId: string;
      hqDefId: string;
      option?: 'captain' | 'influence' | 'both';
      targetCardUid?: string;
      roadSlot?: 'deck_top' | 0 | 1 | 2;
      targetCouncil?: CouncilId;
      targetRegion?: RegionId;
      extraMarker?: boolean;
    }
  | {
      type: 'USE_KINGDOM_CARD';
      playerId: string;
      kingdomDefId: string;
      targetRegion?: RegionId;
      targetLocation?: LocationId;
      targetCouncil?: CouncilId;
      targetCardUid?: string;
      secondCardUid?: string;
      targetPlayerId?: string;
      roadSlot?: 'deck_top' | 0 | 1 | 2;
    }
  | { type: 'PASS_STEP'; playerId: string }
  | {
      type: 'SUBMIT_TIEBREAK';
      playerId: string;
      cardUid: string | null; // null = pass
    }
  | {
      type: 'CLAIM_CLASH_REWARD';
      playerId: string;
      location: LocationId;
      spendRelicVotes?: number;
      // Optional Location secondary reward parameters:
      castleCardUid?: string;
      castleCouncil?: CouncilId;
      wildernessCardUid?: string;
      claimFavour?: boolean;
      shrineCardUids?: string[];
      necropolisDiscardUids?: string[];
    }
  | {
      type: 'AUTUMN_GOVERN';
      playerId: string;
      cardUid: string;
      council: CouncilId;
    }
  | {
      type: 'AUTUMN_JOURNEY';
      playerId: string;
      cardUid: string;
    }
  | {
      type: 'BUY_SITE_OF_POWER';
      playerId: string;
      targetId: string; // FactionCardDef.id or HqCardDef.id
      queenCouncils?: Partial<Record<CouncilId, string>>; // The Queen Long Ago: up to 3 cards from Lost/Discard
    }
  | {
      type: 'USE_COUNCIL_SECRETS';
      playerId: string;
      locations: LocationId[]; // 1 location per vote in Secrets
      triggerLocation?: LocationId; // if >=4 markers, claim non-Influence reward
      rewardCardUid?: string;
      rewardCouncil?: CouncilId;
    }
  | {
      type: 'USE_COUNCIL_OATHS';
      playerId: string;
    };
