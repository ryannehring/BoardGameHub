import type { CardArtKey } from './assets';

export type FactionId = 'emperor' | 'guild' | 'bene-gesserit' | 'fremen';

export type SpaceIcon =
  | 'emperor'
  | 'guild'
  | 'bene-gesserit'
  | 'fremen'
  | 'landsraad'
  | 'city'
  | 'desert';

export type LeaderId =
  | 'muad-dib'
  | 'feyd-rautha'
  | 'lady-jessica'
  | 'shaddam-iv'
  | 'princess-irulan'
  | 'staban-tuek'
  | 'gurney-halleck'
  | 'margot-fenring';

export type BoardSpaceId =
  // Emperor
  | 'sardaukar'
  | 'dutiful-service'
  // Spacing Guild
  | 'heighliner'
  | 'deliver-supplies'
  // Bene Gesserit
  | 'espionage'
  | 'secrets'
  // Fremen
  | 'desert-tactics'
  | 'fremkit'
  // Landsraad
  | 'high-council'
  | 'swordmaster'
  | 'assembly-hall'
  | 'gather-support'
  | 'accept-contract'
  // Cities
  | 'arrakeen'
  | 'spice-refinery'
  | 'research-station'
  | 'sietch-tabr'
  // Desert / Maker
  | 'imperial-basin'
  | 'hagga-basin'
  | 'deep-desert'
  | 'habanya-erg'
  | 'windswept-dunes';

export type ControlSpaceId = 'arrakeen' | 'spice-refinery' | 'imperial-basin';

export type ObservationPostId =
  | 'op-1'
  | 'op-2'
  | 'op-3'
  | 'op-4'
  | 'op-5'
  | 'op-6'
  | 'op-7'
  | 'op-8'
  | 'op-9'
  | 'op-10'
  | 'op-11'
  | 'op-12';

export interface ResourceBundle {
  spice?: number;
  solari?: number;
  water?: number;
  troops?: number;
  sandworms?: number;
  intrigue?: number;
  draw?: number;
  vp?: number;
  persuasion?: number;
  swords?: number;
  spy?: number;
  influence?: FactionId;
  anyInfluence?: number;
}

export interface LeaderDef {
  id: LeaderId;
  name: string;
  house: string;
  title: string;
  accentColor: string;
  passiveName: string;
  passiveText: string;
  signetName: string;
  signetText: string;
  difficulty: 'Standard' | 'Tactical' | 'Advanced';
}

export interface BoardSpaceDef {
  id: BoardSpaceId;
  name: string;
  icon: SpaceIcon;
  faction?: FactionId;
  isCombat: boolean;
  isMaker?: boolean;
  controlSpace?: boolean;
  minFremenInfluence?: number;
  cost: { spice?: number; solari?: number; water?: number };
  rewardSummary: string;
  detailText: string;
  /** Normalized SVG coordinates on the 1600×900 Arrakis board */
  x: number;
  y: number;
  w: number;
  h: number;
  linkedPosts: ObservationPostId[];
}

export interface ObservationPostDef {
  id: ObservationPostId;
  label: string;
  x: number;
  y: number;
  linkedSpaces: BoardSpaceId[];
}

export interface CardDef {
  id: string;
  name: string;
  cost: number;
  category: 'starter' | 'imperium' | 'reserve';
  factions: FactionId[];
  agentIcons: SpaceIcon[];
  artKey: CardArtKey;
  agentText?: string;
  revealText?: string;
  revealPersuasion: number;
  revealSwords: number;
  fremenBondPersuasion?: number;
  fremenBondSwords?: number;
  trashOnAgentPlay?: boolean;
  acquireVp?: number;
  acquireBonus?: ResourceBundle;
  agentBonus?: ResourceBundle;
  agentTrash?: boolean;
  agentBreachWall?: boolean;
  revealBonus?: ResourceBundle;
  copies: number;
}

export interface CardInstance {
  uid: string;
  defId: string;
}

export type IntrigueTiming = 'plot' | 'combat' | 'endgame';

export interface IntrigueDef {
  id: string;
  name: string;
  timing: IntrigueTiming;
  artKey: CardArtKey;
  text: string;
  copies: number;
  // Combat parameters
  combatSwords?: number;
  combatDeployTroops?: number;
  combatSummonWorm?: boolean;
  // Plot parameters
  plotEffect?: ResourceBundle;
  plotCost?: { spice?: number; solari?: number; water?: number };
  plotBreachWall?: boolean;
  // Endgame scoring
  endgameRule?: 'fremen-bond-vp' | 'alliance-vp' | 'spice-vp' | 'high-council-vp';
}

export interface IntrigueInstance {
  uid: string;
  defId: string;
}

export interface ContractDef {
  id: string;
  name: string;
  conditionText: string;
  rewardText: string;
  sardaukarOnly?: boolean;
  triggerSpaceId?: BoardSpaceId;
  triggerKind: 'visit-space' | 'harvest-spice' | 'summon-worm' | 'immediate';
  reward: ResourceBundle;
}

export interface ConflictReward {
  vp?: number;
  spice?: number;
  solari?: number;
  water?: number;
  troops?: number;
  intrigue?: number;
  spy?: number;
  anyInfluence?: number;
  controlSpaceId?: ControlSpaceId;
  label: string;
}

export interface ConflictDef {
  id: string;
  stage: 1 | 2 | 3;
  name: string;
  artKey: CardArtKey;
  shieldWallProtected?: boolean;
  controlSpaceId?: ControlSpaceId;
  first: ConflictReward;
  second: ConflictReward;
  third: ConflictReward;
}

export interface PlayerState {
  id: string;
  name: string;
  color: string;
  isAi: boolean;
  /** The computer plays for a person who is away. */
  standIn?: boolean;
  leaderId: LeaderId;
  vp: number;
  spice: number;
  solari: number;
  water: number;
  garrison: number;
  conflictTroops: number;
  conflictSandworms: number;
  conflictSwords: number;
  agentsTotal: number;
  agentsAvailable: number;
  spiesAvailable: number;
  hasMakerHooks: boolean;
  hasHighCouncil: boolean;
  hasSwordmaster: boolean;
  hasRevealed: boolean;
  revealPersuasion: number;
  revealBonusPersuasion: number;
  // Leader-specific trackers
  feydTrack: number; // 0..4
  jessicaMemories: number;
  jessicaReverendMother: boolean;
  jessicaUsedRepeatThisRound: boolean;
  // Faction influence (0..6)
  influence: Record<FactionId, number>;
  factionVpClaimed: Record<FactionId, boolean>;
  // Deck zones
  deck: CardInstance[];
  hand: CardInstance[];
  playArea: CardInstance[];
  discard: CardInstance[];
  // Intrigues & Contracts
  intrigues: IntrigueInstance[];
  contracts: string[]; // active uncompleted ContractDef IDs
  completedContracts: string[];
  // Round helpers
  combatPassed: boolean;
  playedCombatIntrigues: string[];
}

export interface ChoiceOption {
  id: string;
  label: string;
  detail: string;
  disabled?: boolean;
  disabledReason?: string;
}

export type PendingPrompt =
  | {
      kind: 'choose-space-option';
      playerId: string;
      spaceId: BoardSpaceId;
      title: string;
      subtitle: string;
      options: ChoiceOption[];
    }
  | {
      kind: 'spy-recall';
      playerId: string;
      spaceId: BoardSpaceId;
      cardUid: string;
      postId: ObservationPostId;
      mode: 'infiltrate' | 'gather-intel';
    }
  | {
      kind: 'place-spy';
      playerId: string;
      sourceLabel: string;
      eligiblePosts: ObservationPostId[];
      optional: boolean;
    }
  | {
      kind: 'deploy-troops';
      playerId: string;
      spaceId: BoardSpaceId;
      maxFromGarrison: number;
      recruitedNow: number;
    }
  | {
      kind: 'trash-card';
      playerId: string;
      sourceLabel: string;
      optional: boolean;
      rewardSpice?: number;
    }
  | {
      kind: 'choose-faction-influence';
      playerId: string;
      sourceLabel: string;
      amount: number;
      costSolari?: number;
      optional: boolean;
    }
  | {
      kind: 'claim-contract';
      playerId: string;
      sourceLabel: string;
      contractIds: string[];
      optional: boolean;
    }
  | {
      kind: 'signet-choice';
      playerId: string;
      leaderId: LeaderId;
      title: string;
      subtitle: string;
      options: ChoiceOption[];
    }
  | {
      kind: 'jessica-repeat';
      playerId: string;
      spaceId: BoardSpaceId;
    };

export interface CombatParticipantSummary {
  playerId: string;
  playerName: string;
  leaderId: LeaderId;
  color: string;
  troops: number;
  sandworms: number;
  swords: number;
  totalStrength: number;
  rank: number | null; // 1, 2, 3 or null
  doubledByWorm: boolean;
  rewardText: string;
}

export interface CombatReport {
  id: number;
  round: number;
  conflictId: string;
  conflictName: string;
  conflictStage: 1 | 2 | 3;
  artKey: CardArtKey;
  shieldWallBlockedWorms: boolean;
  participants: CombatParticipantSummary[];
  winnerId: string | null;
  summaryLine: string;
}

export interface LogEntry {
  id: number;
  round: number;
  phase: GamePhase;
  playerId?: string;
  text: string;
}

export type GamePhase =
  | 'agent-turns'
  | 'combat-intrigues'
  | 'round-cleanup'
  | 'game-over';

export interface DuneUprisingState {
  seed: number;
  rngState: number;
  nextUid: number;
  round: number;
  maxRounds: number;
  phase: GamePhase;
  firstPlayerIndex: number;
  activePlayerIndex: number;
  players: PlayerState[];
  // Board state
  occupiedSpaces: Partial<Record<BoardSpaceId, string[]>>; // playerIds currently on space
  observationPosts: Partial<Record<ObservationPostId, string>>; // playerId spy
  makerSpice: Record<'imperial-basin' | 'hagga-basin' | 'deep-desert', number>;
  controlMarkers: Record<ControlSpaceId, string | null>;
  alliances: Record<FactionId, string | null>;
  shieldWallIntact: boolean;
  swordmasterClaimed: boolean;
  // Decks & Markets
  imperiumDeck: CardInstance[];
  imperiumRow: CardInstance[];
  prepareTheWayStock: number;
  spiceMustFlowStock: number;
  conflictDeck: string[];
  activeConflictId: string | null;
  intrigueDeck: IntrigueInstance[];
  contractDeck: string[];
  contractMarket: string[];
  // Interactive prompt & combat cutscene
  pendingPrompts: PendingPrompt[];
  advanceTurnAfterPrompts: boolean;
  lastCombatReport: CombatReport | null;
  winnerIds: string[];
  log: LogEntry[];
}

export interface SetupPlayerConfig {
  id?: string;
  name: string;
  isAi: boolean;
  leaderId: LeaderId;
}

export type DuneAction =
  | {
      type: 'STAND_IN';
      playerId: string;
      on: boolean;
    }
  | {
      type: 'SEND_AGENT';
      playerId: string;
      cardUid: string;
      spaceId: BoardSpaceId;
    }
  | {
      type: 'REVEAL_TURN';
      playerId: string;
    }
  | {
      type: 'ACQUIRE_CARD';
      playerId: string;
      source: 'imperium-row' | 'prepare-the-way' | 'spice-must-flow';
      cardUid?: string;
    }
  | {
      type: 'END_REVEAL';
      playerId: string;
    }
  | {
      type: 'PLAY_INTRIGUE';
      playerId: string;
      intrigueUid: string;
    }
  | {
      type: 'PASS_COMBAT';
      playerId: string;
    }
  | {
      type: 'RESOLVE_PROMPT';
      playerId: string;
      choiceId: string;
      extraValue?: number;
      cardUid?: string;
      zone?: 'hand' | 'discard';
    };
