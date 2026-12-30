export type ElementType =
  | 'sun'
  | 'moon'
  | 'fire'
  | 'air'
  | 'water'
  | 'earth'
  | 'plant'
  | 'animal';

export const ALL_ELEMENTS: ElementType[] = [
  'sun',
  'moon',
  'fire',
  'air',
  'water',
  'earth',
  'plant',
  'animal',
];

export type TerrainType = 'jungle' | 'mountain' | 'sands' | 'wetlands';

export type BoardId = 'A' | 'B' | 'C' | 'D';

export type PrussiaLevel = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/** Adversaries added after Prussia. Prussia itself stays in `prussiaLevel`, which old saves and rooms use. */
export interface AdversaryChoice {
  id: 'england' | 'sweden';
  level: PrussiaLevel;
}

export type ScenarioId = 'blitz' | 'heart' | 'terror' | 'insurrection';

export type SpiritId =
  | 'lightning'
  | 'river'
  | 'earth'
  | 'shadows'
  | 'thunderspeaker'
  | 'green'
  | 'eyes'
  | 'ocean'
  | 'bringer';

export type PowerSpeed = 'fast' | 'slow';

export type PowerDeckType = 'unique' | 'minor' | 'major';

export type TargetType = 'land' | 'spirit' | 'self' | 'another_spirit';

export type LandFilterType =
  | 'any'
  | 'coastal'
  | 'inland'
  | 'has_invaders'
  | 'no_invaders'
  | 'has_town_or_city'
  | 'has_dahan'
  | 'has_blight'
  | 'no_blight'
  | 'jungle_or_sands'
  | 'jungle_or_wetlands'
  | 'mountain_or_wetlands'
  | 'wetlands_or_sands'
  | 'mountain_or_jungle'
  | 'mountain'
  | 'coastal_or_wetlands'
  | 'has_city'
  | 'dahan_or_invaders';

export type GamePhase =
  | 'setup'
  | 'spirit_phase'
  | 'fast_powers'
  | 'invader_phase'
  | 'slow_powers'
  | 'game_over';

export type InvaderSubPhase =
  | 'blighted_island'
  | 'fear'
  | 'immigration' // England's extra Build slot
  | 'ravage'
  | 'build'
  | 'explore'
  | 'advance';

export type InvaderCardTerrain =
  | TerrainType
  | 'coastal'
  | 'jungle_mountain'
  | 'jungle_sands'
  | 'jungle_wetlands'
  | 'mountain_sands'
  | 'mountain_wetlands'
  | 'sands_wetlands';

export interface InvaderCard {
  id: string;
  stage: 1 | 2 | 3;
  terrain: InvaderCardTerrain;
  label: string;
  hasEscalation?: boolean;
}

export interface InvaderUnit {
  id: string;
  type: 'explorer' | 'town' | 'city';
  damage: number;
  strife?: number;
}

export interface LandState {
  id: string; // e.g., "A-1"
  boardId: BoardId;
  landNumber: number; // 1..8, or 0 for an Ocean
  isOcean?: boolean; // joined to its coast only while Ocean's Hungry Grasp has Presence on the board
  dread?: boolean; // Fear from Powers here also adds Defend this turn
  terrain: TerrainType;
  isCoastal: boolean;
  adjacentLandIds: string[];
  invaders: InvaderUnit[];
  dahan: number;
  dahanDamage: number;
  blight: number;
  wilds?: number;
  disease?: number;
  beasts?: number;
  // Branch & Claw effects that last until Time Passes
  skipRavage?: boolean;
  skipBuild?: boolean;
  skipExplore?: boolean;
  ravageBecomesBuild?: boolean;
  ravageTurnedBy?: string; // caster who turns this land's Ravage on adjacent Invaders
  mistsBy?: string; // caster who may Push each Invader added here
  portents?: number; // Fear the next time an Invader is destroyed here
  dahanHealthBonus?: number;
  presence: Record<string, number>; // playerId -> count
  defend: number;
  skipInvaderActions: boolean;
  dahanInvulnerable: boolean;
  dahanStrikeSimultaneous?: boolean;
  preventBlight?: boolean;
  dahanWarded?: boolean; // Infinite Vitality: Dahan ignore Damage and Destruction
  vengeance?: { by: string; reach: boolean }[]; // Vengeance of the Dead, one entry per use
  avenged?: number; // Town, City and Dahan destroyed here by the current action
}

export interface TrackSpace {
  value: number;
  element?: ElementType;
  anyElement?: boolean;
  reclaimOne?: boolean;
  label?: string;
}

export type GrowthActionDef =
  | { type: 'reclaim_all' }
  | { type: 'gain_power' }
  | { type: 'add_presence'; range: number; terrainFilter?: TerrainType[]; into?: PresenceArea }
  | { type: 'gain_energy'; amount: number }
  | { type: 'reclaim_one' }
  | { type: 'presence_into_oceans' }
  | { type: 'presence_from_oceans' }
  | { type: 'extra_card_play' };

/** Limits a Growth's Presence to part of the island. */
export type PresenceArea = 'ocean' | 'coastal' | 'dahan_or_invaders' | 'dahan';

export interface GrowthOptionDef {
  id: string;
  label: string;
  description: string;
  actions: GrowthActionDef[];
}

export interface PowerTargetDef {
  targetType: TargetType;
  range: number; // -1 for spirit/any
  fromSacredSite?: boolean;
  fromTerrain?: TerrainType;
  landFilter?: LandFilterType;
  targetDescription: string;
}

export interface ElementThreshold {
  elements: Partial<Record<ElementType, number>>;
  description: string;
  repeatPower?: boolean;
}

export interface PowerCardDef {
  id: string;
  name: string;
  deck: PowerDeckType;
  spiritId?: SpiritId;
  imageUrl?: string;
  cost: number;
  speed: PowerSpeed;
  elements: ElementType[];
  target: PowerTargetDef;
  description: string;
  threshold?: ElementThreshold;
}

export interface InnateTierDef {
  tierIndex: number;
  elements: Partial<Record<ElementType, number>>;
  description: string;
}

export interface InnatePowerDef {
  id: string;
  name: string;
  speed: PowerSpeed;
  target: PowerTargetDef;
  tiers: InnateTierDef[];
  fastWith?: Partial<Record<ElementType, number>>; // "This Power may be Fast" with these Elements
}

export interface SpiritDef {
  id: SpiritId;
  name: string;
  subtitle: string;
  color: string;
  accentColor: string;
  complexity: 'Low' | 'Moderate' | 'High';
  stats: {
    offense: number;
    control: number;
    fear: number;
    defense: number;
    utility: number;
  };
  specialRuleName: string;
  specialRuleText: string;
  energyTrack: TrackSpace[];
  playsTrack: TrackSpace[];
  growthOptions: GrowthOptionDef[];
  innate: InnatePowerDef;
  innate2?: InnatePowerDef;
  uniqueCardIds: string[];
  setupDescription: string;
}

export interface FearCardDef {
  id: string;
  name: string;
  imageUrl?: string;
  terror1: string;
  terror2: string;
  terror3: string;
}

export interface BlightCardDef {
  id: string;
  name: string;
  imageUrl?: string;
  blightPerPlayer: number;
  immediateText: string;
  immediateEffect?: boolean;
  ongoingText: string;
}

export interface PlayerState {
  id: string;
  name: string;
  spiritId: SpiritId;
  startingBoardId: BoardId;
  color: string;
  energy: number;
  energyTrackRevealed: number; // number of spaces uncovered (min 1)
  playsTrackRevealed: number; // number of spaces uncovered (min 1)
  hand: string[]; // power card IDs
  played: string[]; // power card IDs played this turn
  resolvedPowers: string[]; // power card IDs (or innate ID) resolved this turn
  /** Repeats granted this turn. `cardId: '*'` may Repeat any Power Card in play (within `maxCost`, not one in `not`); `pay` repeats cost Energy again. */
  repeatableCards: { cardId: string; maxCost?: number; pay?: boolean; group?: string; not?: string[] }[];
  discard: string[]; // power card IDs
  growthDone: boolean;
  chosenGrowthId: string | null;
  remainingGrowthActions: GrowthActionDef[];
  reclaimOneUsedThisTurn: boolean;
  readyForNextPhase: boolean;
  bonusElements: Partial<Record<ElementType, number>>;
  slowAsFastAllowed: number; // from Lightning's Boon or Lightning's Swift Strike
  slowAsFastUsed: number;
  giftOfConstancyActive: boolean;
  encompassingWardDefend: number; // +2 defend in all lands with presence
  bonusRange: number; // from Reaching Grasp (+2 Range)
  coastalRange?: number; // from Sky Stretches to Shore
  flexSpeedAllowed?: number; // Slow as Fast, or Fast as Slow
  flexSpeedUsed?: number;
  thresholdCards?: string[]; // cards whose elemental thresholds are met this turn
  forgetAtEnd?: string[];
  extraPlays?: number; // from Back Against the Wall
  aidCard?: string; // from Aid from Lesser Spirits: in play every turn
  anyElements?: ElementType[]; // chosen this turn for uncovered "any Element" spaces
  drowned?: number; // Health of drowned Invaders not yet exchanged for Energy
  madeFast?: string[]; // Slow cards used as Fast this turn (Blitz lowers their cost)
  destroyedPresence?: number; // Presence destroyed so far, kept off the board
  turnPlays?: number; // extra card plays for this turn only
  entwinedWith?: string[]; // Entwined Power: Spirits whose Presence this one may target from
}

export type MovableTokenType = 'explorer' | 'town' | 'city' | 'dahan' | 'beasts' | 'blight';

export type PendingInteraction =
  | {
      type: 'gain_power_deck';
      playerId: string;
    }
  | {
      type: 'gain_power_draft';
      playerId: string;
      deck: 'minor' | 'major';
      options: string[];
      keepAll?: boolean; // gain a Major without forgetting a card
      effectKey?: string;
    }
  | {
      type: 'forget_power';
      playerId: string;
      reason: string;
    }
  | {
      type: 'place_presence';
      playerId: string;
      range: number;
      terrainFilter?: TerrainType[];
      into?: PresenceArea;
      selectedTrack: 'energy' | 'plays';
      validLandIds: string[];
      fromDestroyed?: boolean; // Steady Regeneration: a destroyed Presence returns instead of one from a track
    }
  | {
      type: 'reclaim_one';
      playerId: string;
      source: 'track' | 'gift_of_constancy' | 'growth';
    }
  | {
      type: 'target_power';
      playerId: string;
      sourceKind: 'card' | 'innate';
      powerId: string;
      powerName: string;
      targetDef: PowerTargetDef;
      validLandIds: string[];
      validPlayerIds: string[];
      useShadowsReach: boolean;
      canUseShadowsReach: boolean;
      isRepeat?: boolean;
      isThresholdRepeat?: boolean;
      markSlowAsFast?: boolean;
    }
  | {
      type: 'choose_option';
      playerId: string;
      title: string;
      description: string;
      landId?: string;
      options: { id: string; label: string; detail: string; disabled?: boolean }[];
      callbackTag: string;
      effectKey?: string; // the waiting effect step reads the answer under this key
      relatedPlayerId?: string;
    }
  | {
      type: 'choose_elements';
      playerId: string;
      targetPlayerId: string;
      count: number;
      chosen: ElementType[];
      title: string;
      fromTrack?: boolean; // sets an uncovered "any Element" space; the player may wait
    }
  | {
      type: 'push_tokens';
      playerId: string;
      sourceLandId: string;
      allowedTypes: MovableTokenType[];
      maxCount: number;
      movedCount: number;
      title: string;
      onCompleteTag?: string;
      pushedIntoInvaderLand?: boolean;
      required?: boolean;
      destLandIds?: string[];
      unitIds?: string[]; // only these Invaders may move
    }
  | {
      type: 'gather_tokens';
      playerId: string;
      targetLandId: string;
      allowedTypes: MovableTokenType[];
      maxCount: number;
      movedCount: number;
      title: string;
      onCompleteTag?: string;
      required?: boolean;
    }
  | {
      type: 'assign_damage';
      playerId: string;
      landId: string;
      remainingDamage: number;
      totalDamage: number;
      title: string;
      fearOnDestroy?: number;
      onCompleteTag?: string;
    }
  | {
      type: 'blight_cascade';
      sourceLandId: string;
      validLandIds: string[];
      remainingQueue: string[]; // any more lands waiting to receive blight
    }
  | {
      type: 'destroy_presence';
      playerId: string;
      validLandIds: string[];
      reason: string;
      remainingPlayerIds: string[];
    }
  | {
      type: 'prussia_land_rush';
      boardId: BoardId;
      validLandIds: string[];
    }
  | {
      type: 'choose_fear_land';
      fearCardId: string;
      terrorLevel: 1 | 2 | 3;
      title: string;
      description: string;
      validLandIds: string[];
      effectKey: string;
      remainingFearIds: string[];
    }
  | {
      type: 'choose_effect_land';
      playerId: string;
      title: string;
      description: string;
      validLandIds: string[];
      effectKey: string;
      skipLabel?: string; // present when the player may decline
    }
  | {
      // Never shown to a player: the rest of an effect, waiting for earlier choices.
      type: 'effect_step';
      playerId: string;
      script: string;
      step: number;
      landId?: string;
      targetPlayerId?: string;
      data: Record<string, string | number | boolean>;
    }
  | {
      type: 'repeat_power';
      playerId: string;
      targetPlayerId: string;
      maxCost: number;
      remainingRepeats: number;
      title: string;
      pay?: boolean; // the Repeat costs the card's Energy again
    };

export interface LogEntry {
  id: string;
  turn: number;
  phase: GamePhase;
  category: 'system' | 'spirit' | 'power' | 'invader' | 'fear' | 'blight';
  message: string;
}

export interface SetupPlayerConfig {
  name: string;
  spiritId: SpiritId;
  boardId: BoardId;
}

/** The Power being used right now, until everything it caused has settled. */
export interface PowerInUse {
  playerId: string;
  landId?: string;
  // Bringer's Powers only frighten: what they would have done, by Invader.
  dream?: { hurt: Record<string, number>; done: string[] };
  vengeance?: boolean; // Vengeance of the Dead's own Damage, which cannot set it off again
}

export interface GameConfig {
  players: SetupPlayerConfig[];
  useBlightedIslandCard: boolean;
  useBranchAndClawPowers?: boolean;
  prussiaLevel?: PrussiaLevel | null;
  adversary?: AdversaryChoice | null;
  scenario?: ScenarioId | null;
  seed?: number;
}

export interface GameState {
  seed?: number;
  rng?: number;
  boardMapVersion?: 1;
  useBranchAndClawPowers?: boolean;
  prussiaLevel?: PrussiaLevel | null;
  adversary?: AdversaryChoice | null;
  scenario?: ScenarioId | null;
  power?: PowerInUse;
  // England
  immigrationSlot?: boolean;
  immigrationCard?: InvaderCard | null;
  noFearResolved?: boolean; // no Fear Card resolved this Invader Phase
  // Scenarios
  innerLandIds?: string[]; // Guard the Isle's Heart
  ritualing?: boolean; // a Ritual's cost is being paid
  rituals?: number; // Rituals of Terror performed
  raids?: Record<string, number>; // Dahan Insurrection: Dahan that moved into each land
  reprisals?: { from: string; type: 'town' | 'explorer' }[];
  uprising?: 'due' | 'done';
  shownFearIds?: string[]; // Fear Cards turned face up early
  turn: number;
  phase: GamePhase;
  invaderSubPhase: InvaderSubPhase | null;
  activePlayerIndex: number;
  boards: BoardId[];
  lands: Record<string, LandState>;
  players: PlayerState[];
  // Fear & Terror
  fearPool: number; // remaining fear tokens until next Fear Card
  fearPoolMax: number; // 4 * players
  totalFearGenerated: number;
  fearDeck: string[];
  earnedFearCards: string[];
  discardedFearCards: string[];
  terrorLevel: 1 | 2 | 3;
  // Branch & Claw Fear effects that last until Time Passes
  strifeSapsHealth?: boolean;
  exploreSkipsCoastal?: boolean;
  diseaseHidesSource?: boolean;
  /** Fear Card limits on Building this turn. */
  buildBans?: ('city_lands' | 'dahan_outnumber' | 'dahan' | 'coastal_city' | 'coastal')[];
  /** Avoid the Dahan (Terror I): no Explore into lands with 2 or more Dahan this turn. */
  exploreAvoidsDahan?: boolean;
  /** Dahan on their Guard: Terror Level whose Defend per Dahan applies this turn, counted when Invaders deal Damage. */
  dahanGuard?: number;
  /** Choke the Land with Green was already offered for this Invader step. */
  chokeAsked?: 'ravage' | 'build';
  /** Belief Takes Root: Defend 2 in all lands with Presence this turn. */
  beliefDefend?: boolean;
  // Blight
  blightPool: number;
  isBlightedIsland: boolean;
  useBlightedIslandCard: boolean;
  blightCardId: string | null;
  // Invaders
  invaderDeck: InvaderCard[];
  ravageCard: InvaderCard | null;
  buildCard: InvaderCard | null;
  exploreCard: InvaderCard | null;
  invaderDiscard: InvaderCard[];
  // Power Decks
  minorDeck: string[];
  minorDiscard: string[];
  majorDeck: string[];
  majorDiscard: string[];
  // Interactive state
  pending: PendingInteraction | null;
  pendingQueue: PendingInteraction[];
  selectedLandId: string | null;
  // Outcome
  winner: 'spirits' | 'invaders' | null;
  winLossReason: string | null;
  // Log
  log: LogEntry[];
  // Helper counters
  nextUnitSeq: number;
  nextLogSeq?: number;
  stats: {
    invadersDestroyed: number;
    blightAdded: number;
    fearCardsResolved: number;
    powersUsed: number;
  };
}
