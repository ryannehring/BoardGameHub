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

export type SpiritId =
  | 'lightning'
  | 'river'
  | 'earth'
  | 'shadows'
  | 'thunderspeaker'
  | 'green'
  | 'eyes';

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
  | 'mountain_or_jungle';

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
}

export interface LandState {
  id: string; // e.g., "A-1"
  boardId: BoardId;
  landNumber: number; // 1..8
  terrain: TerrainType;
  isCoastal: boolean;
  adjacentLandIds: string[];
  invaders: InvaderUnit[];
  dahan: number;
  dahanDamage: number;
  blight: number;
  wilds?: number;
  disease?: number;
  presence: Record<string, number>; // playerId -> count
  defend: number;
  skipInvaderActions: boolean;
  dahanInvulnerable: boolean;
  dahanStrikeSimultaneous?: boolean;
  preventBlight?: boolean;
}

export interface TrackSpace {
  value: number;
  element?: ElementType;
  reclaimOne?: boolean;
  label?: string;
}

export type GrowthActionDef =
  | { type: 'reclaim_all' }
  | { type: 'gain_power' }
  | { type: 'add_presence'; range: number; terrainFilter?: TerrainType[] }
  | { type: 'gain_energy'; amount: number };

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
}

export interface SpiritDef {
  id: SpiritId;
  name: string;
  subtitle: string;
  color: string;
  accentColor: string;
  complexity: 'Low' | 'Moderate';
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
  repeatableCards: { cardId: string; maxCost?: number }[]; // cards granted a repeat this turn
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
}

export type MovableTokenType = 'explorer' | 'town' | 'city' | 'dahan';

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
      selectedTrack: 'energy' | 'plays';
      validLandIds: string[];
    }
  | {
      type: 'reclaim_one';
      playerId: string;
      source: 'track' | 'gift_of_constancy';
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
      options: { id: string; label: string; detail: string }[];
      callbackTag: string;
      relatedPlayerId?: string;
    }
  | {
      type: 'choose_elements';
      playerId: string;
      targetPlayerId: string;
      count: number;
      chosen: ElementType[];
      title: string;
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
      type: 'repeat_power';
      playerId: string;
      targetPlayerId: string;
      maxCost: number;
      remainingRepeats: number;
      title: string;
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

export interface GameConfig {
  players: SetupPlayerConfig[];
  useBlightedIslandCard: boolean;
  useBranchAndClawPowers?: boolean;
  prussiaLevel?: PrussiaLevel | null;
  seed?: number;
}

export interface GameState {
  seed?: number;
  rng?: number;
  boardMapVersion?: 1;
  useBranchAndClawPowers?: boolean;
  prussiaLevel?: PrussiaLevel | null;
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
  stats: {
    invadersDestroyed: number;
    blightAdded: number;
    fearCardsResolved: number;
    powersUsed: number;
  };
}
