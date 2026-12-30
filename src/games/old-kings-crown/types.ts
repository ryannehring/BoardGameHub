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
  /** What this people does, in one sentence. */
  tagline: string;
  /** How hard it is for somebody new. */
  forNewcomers: string;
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
  temporaryToken?: boolean; // Only in matches from before: a stand-in card for The Sword That Slept
  copiedDefId?: string; // What Shapeshifter's Mirror or Ritual of the Tooth added to this card
  ambushFromDiscard?: boolean; // The Door in the Night paid for an Ambush from the Discard Pile
  journeyAfterRetreat?: boolean; // Smuggler's Pass
  usedThisRound?: boolean; // The card's own autumn action (The High Court, Gilded Wall, Bringer of the Word)
}

export interface OccupiedKingdomSlot {
  kingdomDefId: string;
  /** Missing on the extra spaces of Islands in the Sky. */
  occupyingCard?: CardInstance;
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
  /** 0 or missing: laid for the first Clash here; 1, 2...: added to break a tie, only these count then. */
  tieRound?: number;
  /** How the card got here, when it was not simply laid here in spring. */
  via?: 'ambush' | 'flank' | 'deploy' | 'swap' | 'lost';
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
  /** The computer plays this seat until its person is back. */
  standIn?: boolean;
  aiDifficulty?: 'normal' | 'veteran';
  influence: number;
  /** Where the Influence came from; the sum is always `influence`. */
  ledger?: Partial<Record<InfluenceSource, number>>;
  /** Supporters put down in this turn; they can still be taken back. */
  placedThisTurn?: Partial<Record<RegionId, number>>;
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

export type InfluenceSource =
  | 'places'
  | 'heralds'
  | 'relics'
  | 'kingdom'
  | 'people'
  | 'lore'
  | 'earlier'; // matches from before the ledger existed

export interface PendingBidQueueItem {
  playerId: string;
  effectiveStrength: number;
}

/** All bids of a year, turned over at the same moment. */
export interface BidReport {
  id: number;
  round: number;
  /** In the order in which the players choose. */
  bids: { playerId: string; cardDefId: string; strength: number; note?: string }[];
  /** Who set all other bids to 0 with the Royal Seal. */
  sealedBy?: string;
}

export interface ClashReportCard {
  uid: string;
  defId: string;
  copiedDefId?: string;
  strength: number;
  via?: PlacedRegionCard['via'];
  /** Set when the card left the battle in the night. */
  killedBy?: string;
  wentTo?: 'hand' | 'discard' | 'lost';
}

export interface ClashReportSide {
  playerId: string;
  cards: ClashReportCard[];
  bonuses: { label: string; amount: number }[];
  /** The word for what halved the strength. */
  halvedBy?: string;
  total: number;
}

/** One battle, counted: everything a player needs to see why it was won or lost. */
export interface ClashReport {
  id: number;
  round: number;
  /** 1 to 3: which battle of the year. */
  battle: number;
  region: RegionId;
  /** 1, 2...: the battle was fought again after a tie, with new cards only. */
  tieRound: number;
  /** No Day and no Night here (Cracked Sundial). */
  onlyStrength?: boolean;
  lowestWins?: boolean;
  night: string[];
  sides: ClashReportSide[];
  outcome: 'won' | 'tie' | 'nobody';
  winnerId: string | null;
}

export type OkcSeason = 'Spring' | 'Summer' | 'Autumn' | 'Winter' | 'Setup';

export interface OkcLogEntry {
  id: number;
  round: number;
  season: OkcSeason;
  /** `{p1}` stands for a player, so that everybody can read "you" for themselves (tell.ts). */
  text: string;
  faction?: FactionId;
  by?: string;
  /** The players it happened to. */
  about?: string[];
}

/** What a player picks from: a card, a place, a rival, or one of a few sentences. */
export interface Choice {
  id: string;
  label: string;
  note?: string;
  card?: { defId: string; copiedDefId?: string };
  kingdom?: string;
  tactic?: string;
  region?: RegionId;
  place?: LocationId;
  council?: CouncilId;
  playerId?: string;
  /** How good it is for the computer; 0 or less is only taken when it must be. */
  worth?: number;
}

export interface Step {
  ask: string;
  /** Regions and places are also tapped on the map. */
  kind: 'card' | 'kingdom' | 'tactic' | 'region' | 'place' | 'council' | 'supporter' | 'player' | 'option';
  min: number;
  max: number;
  choices: Choice[];
  /** Hidden cards that this player may see now. */
  show?: Choice[];
  /** What the button says when nothing is picked and that is allowed. */
  nothing?: string;
}

/** A question the match waits for, often to somebody whose turn it is not. */
export type Question = { id: number; playerId: string } & (
  | { kind: 'royal_seal' }
  | { kind: 'raided'; by: string; count: number }
  | { kind: 'necropolis' }
  | { kind: 'powder' }
  | { kind: 'spy'; region: RegionId }
  | { kind: 'innkeeper'; region: RegionId }
  | { kind: 'foragers'; found: string[] }
  | { kind: 'enchantress'; left: number }
  | { kind: 'tourney' }
  | { kind: 'reward'; places: LocationId[]; why: string; withInfluence: boolean }
  | { kind: 'queen' }
  | { kind: 'turn_order' }
);

type WithoutId<T> = T extends unknown ? Omit<T, 'id'> : never;
export type NewQuestion = WithoutId<Question>;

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
  martialLawBy?: Partial<Record<RegionId, string>>;
  clashOrder: [RegionId, RegionId, RegionId] | null;
  currentClashIndex: number; // 0, 1, 2
  supportersUsedClashRegions: RegionId[]; // Regions that already had their first Clash this Round
  tiedPlayerIds: string[];
  tiebreakPlayed: Record<string, CardInstance | 'pass'>;
  bidReport?: BidReport;
  clashReport?: ClashReport;
  /** Which fight about the current Region this is: 0 the first, then one more after each tie. */
  tieRound?: number;
  /** Strength that is not on a card (The Sword That Slept), for the current Clash only. */
  clashBonuses?: { playerId: string; label: string; amount: number }[];
  /** This Region is settled; the next Clash begins when all questions are answered. */
  clashDone?: boolean;
  questions?: Question[];
  /** Grand Tourney: the cards chosen so far, hidden until everybody has chosen. */
  tourney?: Record<string, string>;
  /** Running number for questions, reports and log entries. */
  lastId?: number;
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
  /** What decided between equal Influence. */
  tieBrokenBy?: 'crown' | 'favour' | 'order';
  log: OkcLogEntry[];
}

/** 'top' is the face-up card on the Kingdom deck; 'second' and 'third' are for the owner of Old King's Eye. */
export type RoadSpace = 'top' | 'second' | 'third' | 0 | 1 | 2;

export type OkcAction =
  | { type: 'SUBMIT_BID'; playerId: string; cardUid: string }
  | { type: 'KEEP_BID'; playerId: string }
  | { type: 'PLACE_HERALD'; playerId: string; location: LocationId }
  | {
      type: 'SUBMIT_REGION_CARDS';
      playerId: string;
      assignments: Partial<Record<RegionId, string>>; // region -> cardUid in hand
    }
  | { type: 'PLACE_SUPPORTERS'; playerId: string; region: RegionId; count: number }
  | { type: 'TAKE_BACK_SUPPORTER'; playerId: string; region: RegionId }
  | {
      type: 'SET_CLASH_ORDER';
      playerId: string;
      order: [RegionId, RegionId, RegionId];
    }
  /** Everything that a card, a Tactic, a place... lets a player do. powers.ts asks for the picks. */
  | { type: 'USE_POWER'; playerId: string; power: string; picks: string[][] }
  | { type: 'PASS_STEP'; playerId: string }
  | { type: 'SUBMIT_TIEBREAK'; playerId: string; cardUid: string | null } // null = pass
  | { type: 'AUTUMN_GOVERN'; playerId: string; cardUid: string; council: CouncilId }
  | { type: 'AUTUMN_JOURNEY'; playerId: string; cardUid: string }
  /** The computer plays for somebody who is gone, until they are back. */
  | { type: 'STAND_IN'; playerId: string; on: boolean }
  /** A person sits down where a computer played. */
  | { type: 'TAKE_OVER'; playerId: string; name: string };
