export type RegionId =
  | 'eriador'
  | 'wilderland'
  | 'borderlands'
  | 'rohan'
  | 'gondor'
  | 'mordor';

export type LocationId =
  | 'the-shire'
  | 'bree'
  | 'weathertop'
  | 'rivendell'
  | 'goblin-town'
  | 'woodland-realm'
  | 'erebor'
  | 'dol-guldur'
  | 'lothlorien'
  | 'moria'
  | 'dunland'
  | 'isengard'
  | 'fangorn'
  | 'fords-of-isen'
  | 'helms-deep'
  | 'edoras'
  | 'minas-tirith'
  | 'osgiliath'
  | 'pelargir'
  | 'minas-morgul'
  | 'black-gate'
  | 'cirith-ungol'
  | 'barad-dur'
  | 'mount-doom';

export type CharacterId =
  | 'frodo-sam'
  | 'gandalf'
  | 'aragorn'
  | 'legolas'
  | 'gimli'
  | 'boromir'
  | 'merry-pippin'
  | 'arwen'
  | 'faramir'
  | 'galadriel'
  | 'eomer'
  | 'eowyn'
  | 'elrond';

export type SymbolType = 'friendship' | 'valor' | 'cloak' | 'ring';

export type TroopFaction = 'gondor' | 'rohan' | 'elf' | 'dwarf';

export type DifficultyId = 'introductory' | 'standard' | 'heroic';

export type GameMode = 'solo' | 'coop';

export type ShadowBanner = 'march' | 'hunt';

export type SearchDieFace = 'slip' | 'weary' | 'exposed' | 'recall';

export type BattleDieFace = 'rout' | 'exchange' | 'overrun' | 'nazgul';

export type EventCardId =
  | 'eagles-of-the-misty-mountains'
  | 'anduril-reforged'
  | 'lembas-bread'
  | 'lighting-the-beacons'
  | 'phial-of-galadriel'
  | 'horn-of-the-mark'
  | 'shadowfax-ride'
  | 'mithril-coat';

export type ObjectiveId =
  | 'destroy-the-ring'
  | 'council-of-elrond'
  | 'defend-helms-deep'
  | 'march-of-the-ents'
  | 'paths-of-the-dead'
  | 'blessing-of-lorien'
  | 'siege-of-minas-tirith'
  | 'reclaim-moria'
  | 'stand-at-black-gate';

export interface RegionDef {
  id: RegionId;
  name: string;
  color: string;
  badgeColor: string;
  darkRegion?: boolean;
  labelX: number;
  labelY: number;
}

export interface LocationDef {
  id: LocationId;
  name: string;
  region: RegionId;
  x: number; // SVG 0..1440
  y: number; // SVG 0..810
  connections: LocationId[];
  stealthConnections?: LocationId[]; // mountain / secret paths (Moria, Cirith Ungol, etc.)
  startsAsHaven?: boolean;
  havenFaction?: TroopFaction;
  startsAsShadowStronghold?: boolean;
  /** Next location along the Shadow battle line toward Free Peoples Havens */
  battleLineNext?: LocationId;
  flavor: string;
}

export interface CharacterDef {
  id: CharacterId;
  name: string;
  title: string;
  startLocation: LocationId;
  accentColor: string;
  isRingBearer?: boolean;
  abilityName: string;
  abilitySummary: string;
  passiveSummary: string;
}

export interface PlayerCard {
  uid: string;
  kind: 'region' | 'event' | 'skies-darken';
  region?: RegionId;
  symbols: SymbolType[];
  eventId?: EventCardId;
  title: string;
}

export interface ShadowCard {
  uid: string;
  id: string;
  title: string;
  region: RegionId;
  targetLocation: LocationId;
  /** Banner printed on the BACK of this card (determines the NEXT drawn card's top/bottom mode!) */
  backBanner: ShadowBanner;
  marchCount: number;
  spawnCount: number;
  moveNazgul: boolean;
  eyeMovesHere: boolean;
}

export interface ObjectiveDef {
  id: ObjectiveId;
  title: string;
  isFinal?: boolean;
  location: LocationId;
  requiredSymbols: Partial<Record<SymbolType, number>>;
  requiresRingBearer?: boolean;
  requiresNoShadowAtLocation?: boolean;
  requiresMinFriendlyTroops?: number;
  requiresCapturedStronghold?: LocationId;
  hopeReward: number;
  tokenReward?: SymbolType;
  flavor: string;
}

export interface ObjectiveProgress {
  id: ObjectiveId;
  completed: boolean;
  completedRound?: number;
  /** Who did it, for the ending. */
  doneBy?: { hero: CharacterId; seat: number };
}

export interface LocationState {
  id: LocationId;
  friendlyTroops: number;
  friendlyFaction: TroopFaction;
  shadowTroops: number;
  hasHaven: boolean;
  hasShadowStronghold: boolean;
}

export interface CharacterState {
  id: CharacterId;
  location: LocationId;
  ownerPlayerIndex: number;
  abilityUsedThisTurn: boolean;
}

export interface PlayerSeat {
  index: number;
  name: string;
  isAi: boolean;
  /** The computer plays this seat only while its person is away. */
  standIn?: boolean;
  characterIds: CharacterId[];
  hand: PlayerCard[];
  tokens: Record<SymbolType, number>;
}

export interface BattleRollReport {
  id: string;
  locationId: LocationId;
  characterId: CharacterId;
  actorPlayerIndex: number;
  diceCount: number;
  diceFaces: BattleDieFace[];
  /** How often each die was rolled again, so that only that die turns. */
  rolls?: number[];
  rerollsSpent: number;
  valorBonusSpent: number;
  nazgulPresent: boolean;
  inHaven: boolean;
  friendlyBefore: number;
  shadowBefore: number;
  shadowRemoved: number;
  friendlyRemoved: number;
  nazgulPushed: boolean;
}

export interface SearchRollReport {
  id: string;
  locationId: LocationId;
  regionId: RegionId;
  actorPlayerIndex: number;
  diceCount: number;
  cloaksSpent: number;
  usedOneRing: boolean;
  diceFaces: SearchDieFace[];
  rolls?: number[];
  rerollsSpent: number;
  samAidUsed: boolean;
  hopeLost: number;
  nazgulRecalled: boolean;
  /** Something protects Frodo and Sam from this search, whatever the dice say. */
  shielded?: boolean;
}

/** The map at one moment. The lists follow LOCATION_IDS. */
export interface BoardShot {
  friends: number[];
  enemies: number[];
  /** One letter for each place: h = Haven, s = enemy stronghold, . = neither */
  places: string;
  heroes: Partial<Record<CharacterId, LocationId>>;
  nazgul: RegionId[];
  eye: RegionId;
  hope: number;
  threatStep: number;
  shadowLeft: number;
  objectives?: ObjectiveProgress[];
}

/** What every device shows step by step, and the map right after it. */
export type StoryEvent = { id: number; after: BoardShot } & StoryNews;

export type StoryNews =
  | {
      kind: 'card';
      title: string;
      march: boolean;
      from: LocationId;
      /** Where it ends: the same place when new enemies come. */
      to: LocationId;
      count: number;
      /** Enemies and friends who fell there, one for one. */
      lost: number;
      nazgul?: { from: RegionId; to: RegionId };
      eye?: RegionId;
      hopeLost?: number;
    }
  | {
      kind: 'darken';
      region: RegionId;
      place: LocationId;
      count: number;
      /** Frodo and Sam were in that region. */
      found: boolean;
      shielded?: boolean;
      hopeLost: number;
      /** Shadow cards after every turn from now on. */
      cards: number;
      more: boolean;
    }
  | { kind: 'fallen'; place: LocationId }
  | { kind: 'freed'; place: LocationId; hero: CharacterId; seat: number; hope: number }
  | { kind: 'quest'; quest: ObjectiveId; hero: CharacterId; seat: number; hope: number; token?: SymbolType; left: number }
  | { kind: 'battle'; battle: BattleRollReport }
  | { kind: 'search'; search: SearchRollReport };

export type PendingPrompt =
  | {
      kind: 'battle-mitigate';
      battle: BattleRollReport;
    }
  | {
      kind: 'search-mitigate';
      search: SearchRollReport;
    }
  | {
      kind: 'discard-to-limit';
      playerIndex: number;
      mustDiscard: number;
    }
  | {
      kind: 'mirror-reorder';
      playerIndex: number;
      cardUids: string[];
    };

export type TurnPhase = 'actions' | 'draw' | 'shadow' | 'game-over';

export interface LogEntry {
  id: string;
  round: number;
  tone: 'info' | 'action' | 'combat' | 'shadow' | 'hope' | 'objective';
  /** `{2}` stands for the person in seat 2, who reads "you" there. */
  text: string;
  /** Whose turn it was. */
  seat?: number;
  /** Where it happened. */
  at?: LocationId;
  /** Hope after it, when it changed. */
  hope?: number;
}

export interface SetupConfig {
  seed: number;
  mode: GameMode;
  difficulty: DifficultyId;
  playerCount: number; // 1 for solo, 2..4 for coop
  seats: Array<{
    name: string;
    isAi: boolean;
    characterIds: CharacterId[];
  }>;
}

export interface FateGameState {
  seed: number;
  rngCalls: number;
  nextUid: number;
  mode: GameMode;
  difficulty: DifficultyId;
  round: number;
  phase: TurnPhase;
  status: 'playing' | 'won' | 'lost';
  endReason: string | null;

  hope: number;
  maxHope: number;
  threatStep: number; // 0..5 -> threatRate [2,2,3,3,4,4]
  eyeRegion: RegionId;
  nazgulRegions: RegionId[]; // up to 4 Nazgûl patrolling regions

  locations: Record<LocationId, LocationState>;
  characters: Record<CharacterId, CharacterState>;
  activeCharacterOrder: CharacterId[];

  players: PlayerSeat[];
  activePlayerIndex: number;

  // 4+1 Turn Economy
  primaryCharacterId: CharacterId | null;
  secondaryCharacterId: CharacterId | null;
  primaryActionsLeft: number; // up to 4
  secondaryActionsLeft: number; // up to 1
  activeTurnCharacterId: CharacterId | null;
  /** Once you start taking actions with your secondary character, primary is finished */
  lockedToSecondary: boolean;

  objectives: ObjectiveProgress[];

  playerDeck: PlayerCard[];
  playerDiscard: PlayerCard[];
  shadowDeck: ShadowCard[];
  shadowDiscard: ShadowCard[];
  shadowCardsRemainingToDraw: number;

  // Global supply pools
  friendlySupply: number;
  shadowSupply: number;

  pendingPrompt: PendingPrompt | null;

  /** The newest big moments, oldest first, for every device to tell one after the other. */
  story?: StoryEvent[];
  /** Every Haven that fell. */
  fallen?: LocationId[];

  // Passive turn flags (e.g. Mithril Coat / Phial of Galadriel)
  ignoreNextSearchDamage: boolean;

  log: LogEntry[];
}

export type FateAction =
  | {
      type: 'TRAVEL';
      characterId: CharacterId;
      destination: LocationId;
      bringTroops: number;
      cloaksToSpend?: number;
      useOneRing?: boolean;
      useCardUid?: string; // for stealth path or card spend
      bringCompanionId?: CharacterId; // Merry & Pippin free tag-along
    }
  | { type: 'PREPARE'; characterId: CharacterId; cardUid?: string; chosenSymbol?: SymbolType }
  | { type: 'MUSTER'; characterId: CharacterId; spendValorToken?: boolean }
  | { type: 'ATTACK'; characterId: CharacterId; diceCount: number }
  | { type: 'BATTLE_REROLL'; dieIndex: number }
  | { type: 'BATTLE_SPEND_VALOR' }
  | { type: 'BATTLE_CONFIRM' }
  | { type: 'SEARCH_REROLL'; dieIndex: number; useSamAid?: boolean }
  | { type: 'SEARCH_USE_RING' }
  | { type: 'SEARCH_CONFIRM' }
  | { type: 'CAPTURE'; characterId: CharacterId }
  | {
      type: 'SHARE_CARD';
      fromPlayerIndex: number;
      toPlayerIndex: number;
      cardUid: string;
      /** The hero of the person on turn who does it. */
      characterId?: CharacterId;
    }
  | { type: 'COMPLETE_OBJECTIVE'; characterId: CharacterId; objectiveId: ObjectiveId }
  | {
      type: 'USE_CHARACTER_ABILITY';
      characterId: CharacterId;
      targetLocation?: LocationId;
      targetCharacterId?: CharacterId;
      cardUid?: string;
    }
  | { type: 'REORDER_SHADOW_TOP'; orderedUids: string[] }
  | {
      type: 'PLAY_EVENT';
      playerIndex: number;
      cardUid: string;
      targetLocation?: LocationId;
      targetCharacterId?: CharacterId;
    }
  | { type: 'DISCARD_HAND_CARD'; playerIndex: number; cardUid: string }
  | { type: 'END_ACTIONS' }
  | { type: 'DRAW_PLAYER_CARDS' }
  | { type: 'DRAW_NEXT_SHADOW_CARD' }
  /** The computer plays for somebody who is away, until they are back. */
  | { type: 'STAND_IN'; seat: number; on: boolean }
  /** A person sits down in the place of a computer player. */
  | { type: 'TAKE_OVER'; seat: number; name: string };
