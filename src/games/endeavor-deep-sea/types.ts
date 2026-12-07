export type FactionId = 'sharks' | 'rangers' | 'clearwater' | 'octopus';

export type AttributeId = 'reputation' | 'inspiration' | 'coordination' | 'ingenuity';

export type FieldSymbol = 'blue' | 'yellow' | 'brown' | 'green';

export type ActionType = 'travel' | 'sonar' | 'dive' | 'conserve' | 'journal';

export type GameMode = 'competitive' | 'coop' | 'solo';

export type CoopDifficulty = 4 | 5 | 6 | 7;

export type Reward =
  | { kind: 'attr'; attr: AttributeId; n?: number }
  | { kind: 'anyAttr' }
  | { kind: 'lowestAttr' }
  | { kind: 'research'; n: number }
  | { kind: 'impact'; n?: number }
  | { kind: 'disc'; n?: number }
  | { kind: 'promote' }
  | { kind: 'discover'; minDepth: number; maxDepth: number }
  | { kind: 'freeAction'; action: ActionType; discount?: number; techBonus?: number; extraDive?: boolean; anySameDepth?: boolean }
  | { kind: 'field'; field: FieldSymbol };

export interface ActionChoice {
  /** If length > 1, player picks ONE of these action types (a "/" choice). */
  options: ActionType[];
  /** Optional modifiers from special Journal/Dive actions */
  discount?: number;
  techBonus?: number;
  extraDive?: boolean;
  anySameDepth?: boolean;
  /** Optional restricted sonar depth range (e.g. Journal 3-5) */
  sonarDiscover?: [number, number];
  /** Special action: copy another specialist's actions (Robotics Engineer) */
  copySpecialist?: boolean;
  /** Special action: promote a specialist directly */
  promoteOnly?: boolean;
}

export type Tier5ScoreKey =
  | 'biotechnologist' // 1 per depth where you have a Journal disc
  | 'ichthyologist' // 1 per Conserve disc in your best single zone
  | 'adventurer' // 1 per 3 zones where you have any disc or vessel
  | 'robotics-engineer' // flat 4 VP
  | 'fleet-coordinator' // 1 per 2 completed links shared with opponents
  | 'mentor' // 1 per other Senior specialist
  | 'dive-team-leader' // 1 per 2 empty dive sites in ocean
  | 'ocean-historian' // 3 per complete set of 4 field symbols
  | 'biogeographer'; // 1 per zone where you have a Conserve disc

export interface SpecialistDef {
  id: string;
  tier: 0 | 1 | 2 | 3 | 4 | 5; // 0 = Team Leader
  juniorName: string;
  seniorName: string;
  juniorRewards: Reward[];
  juniorActions: ActionChoice[]; // Executed in any order (multiple entries = AND)
  seniorRewards: Reward[];
  seniorActions: ActionChoice[];
  seniorScoreKey?: Tier5ScoreKey;
  seniorScoreText?: string;
}

export interface OwnedSpecialist {
  uid: string;
  defId: string;
  senior: boolean;
  occupied: boolean;
}

export interface SonarSpaceDef {
  id: string;
  discover?: [number, number];
  rewards?: Reward[];
}

export interface ConserveSiteDef {
  id: string;
  cost: number;
  rewards: Reward[];
  discover?: [number, number];
}

export interface JournalSiteDef {
  id: string;
  field: FieldSymbol;
}

export interface ZoneLinkDef {
  a: string; // site id (sonar space id, conserve site id, or journal site id)
  b: string;
  rewards: Reward[];
}

export interface ZoneDef {
  id: string;
  name: string;
  depth: 1 | 2 | 3 | 4 | 5;
  missionOnly?: boolean;
  discoveryBonus: Reward[];
  arrivalBonus: Reward[];
  diveCount?: number;
  diveBonus?: Reward[];
  sonarTracks: { id: string; spaces: SonarSpaceDef[] }[];
  conserveSites: ConserveSiteDef[];
  journalSites: JournalSiteDef[];
  links: ZoneLinkDef[];
  specialRule?: string;
}

export interface PlacedZone {
  zoneId: string;
  col: number; // 0..4 (A..E)
  depth: 1 | 2 | 3 | 4 | 5;
  diveTokens: string[]; // DiveTokenDef ids (top is index 0)
  /** Map of siteId (sonar space id, conserve site id, or journal site id) -> player index */
  discs: Record<string, number>;
  /** Links already completed (index into ZoneDef.links) */
  completedLinks: number[];
}

export interface JournalDef {
  id: string;
  title: string;
  anchor: boolean;
  cost: number;
  vp: number;
  fields: FieldSymbol[];
  youRewards: Reward[];
  otherRewards: Reward[];
  actionSlots?: ActionChoice[]; // One-time permanent disc action circles on the journal
  summary: string;
}

export interface OwnedJournal {
  defId: string;
  usedSlots: boolean[];
}

export interface DiveTokenDef {
  id: string;
  name: string;
  research: number;
  effectLabel: string;
  effect: Reward | { kind: 'discardDiscFor5Research' };
}

export interface ImpactHexDef {
  id: string;
  x: number; // 0..100 percentage for board layout
  y: number;
  entry?: boolean;
  neighbors: string[];
  vp: 0 | 1 | 2;
  infinite?: boolean;
  rewards: Reward[];
}

export type GoalMetricId =
  | 'sonar-all'
  | 'journal-all'
  | 'conserve-all'
  | 'sonar-bc'
  | 'presence-de'
  | 'zones-d234'
  | 'sonar-d12'
  | 'journal-vessel-d345'
  | 'best-field';

export interface ScenarioGoalDef {
  id: string;
  title: string;
  description: string;
  metric: GoalMetricId;
  firstBonus: number;
  secondBonus: number;
  fieldMajorityBonus?: number; // Mission 3 Goal 3
  coopThresholds: Record<1 | 2 | 3 | 4, number>;
}

export interface ScenarioDef {
  id: 'mission-1' | 'mission-2' | 'mission-3';
  number: number;
  name: string;
  subtitle: string;
  columns: number;
  startingZones: { col: number; depth: 1 | 2 | 3 | 4 | 5; zoneId: string | 'random' }[];
  launchZoneId: string | 'any-depth-1';
  impactHexes: ImpactHexDef[];
  coopImpactThresholds: Record<1 | 2 | 3 | 4, number>;
  goals: ScenarioGoalDef[];
}

export interface BonusGoalDef {
  id: string;
  title: string;
  description: string;
  metric: 'leftover-research' | 'full-zones' | 'rep-insp' | 'coord-ing' | 'all-players-zones' | 'junior-specs';
  thresholds: Record<1 | 2 | 3 | 4, number>;
}

export interface SetbackDef {
  id: string;
  title: string;
  description: string;
}

export interface VesselState {
  id: string;
  zoneId: string;
}

export interface PlayerState {
  id: number;
  name: string;
  faction: FactionId;
  ai: boolean;
  attributes: Record<AttributeId, number>; // 0..12
  research: number; // 0..12
  stagingDiscs: number;
  vessels: VesselState[];
  vesselsUnlocked: number; // 1 initially, 2 at Ing 2, 3 at Ing 7
  specialists: OwnedSpecialist[];
  journals: OwnedJournal[];
  storedDiveToken: string | null;
  pendingDiveTokens: string[]; // Revealed this turn, must resolve or store 1 before ending turn
  bonusFields: FieldSymbol[]; // From Mission 3 Impact hexes
  passed: boolean;
}

export type PendingPrompt =
  | { kind: 'any-attr'; seat: number }
  | { kind: 'lowest-attr'; seat: number; options: AttributeId[] }
  | { kind: 'promote'; seat: number }
  | { kind: 'impact'; seat: number }
  | { kind: 'discover-draw'; seat: number; minDepth: number; maxDepth: number }
  | { kind: 'discover-place'; seat: number; drawnIds: string[] }
  | { kind: 'reassign'; seat: number; remaining: number }
  | { kind: 'dive-resolve'; seat: number; tokenId: string }
  | { kind: 'action-step'; seat: number; remaining: ActionChoice[]; sourceLabel: string }
  | { kind: 'copy-specialist'; seat: number }
  | { kind: 'pick-launch'; seat: number };

export type Phase = 'recruit' | 'reassign' | 'activation' | 'game-over';

export interface ScoreBreakdown {
  seat: number;
  attributes: number;
  impact: number;
  journals: number;
  tier5: number;
  goals: number[];
  leftovers: number;
  total: number;
}

export interface EndeavorState {
  scenarioId: ScenarioDef['id'];
  mode: GameMode;
  coopDifficulty: CoopDifficulty;
  round: number;
  maxRounds: number;
  phase: Phase;
  wavePlayer: number;
  activePlayer: number;
  /** Tracks which players have finished the current preparation step */
  prepDone: number[];
  players: PlayerState[];
  /** Placed Ocean Zones on the 5x5 grid */
  zones: PlacedZone[];
  /** Remaining face-down zone stacks per depth (1..5) */
  zoneDecks: Record<1 | 2 | 3 | 4 | 5, string[]>;
  /** Remaining Dive token supply & discard */
  diveDeck: string[];
  diveDiscard: string[];
  /** Specialist supply: tier 1-4 counts by defId, plus 3 visible Tier-5 pockets */
  specialistSupply: Record<string, number>;
  tier5Pockets: string[][]; // 3 stacks of Tier 5 defIds (top is index 0)
  /** Face-up Journal display (4 cards) & face-down deck */
  journalDisplay: string[];
  journalDeck: string[];
  /** Impact Board occupancy: hexId -> list of player seats (1 normally, unlimited on infinite hex) */
  impactOccupancy: Record<string, number[]>;
  /** Active Co-op/Solo bonus goals & setbacks */
  coopDeck: { kind: 'bonus' | 'setback'; id: string }[];
  activeBonusGoals: string[];
  triggeredSetbacks: string[];
  /** Pending interactive choice queue (front is current prompt) */
  pending: PendingPrompt[];
  /** Whether the active player already took their main specialist/journal activation this turn */
  turnActivated: boolean;
  /** Track links shared between players for Fleet Coordinator scoring */
  sharedLinksCount: Record<number, number>;
  log: string[];
  scores: ScoreBreakdown[];
  coopResult?: {
    won: boolean;
    achieved: number;
    needed: number;
    details: { title: string; met: boolean; current: number; target: number }[];
  };
  seed?: number;
  rngSeed: number;
  nextUid: number;
}

export type GameAction =
  | { type: 'recruit'; defId: string }
  | { type: 'reassign-pick'; uid: string }
  | { type: 'reassign-done' }
  | { type: 'activate-specialist'; uid: string }
  | { type: 'activate-journal'; journalId: string; slotIndex: number }
  | { type: 'use-stored-dive'; mode: 'research' | 'effect' }
  | { type: 'resolve-dive'; mode: 'research' | 'effect' | 'store' }
  | { type: 'end-turn' }
  | { type: 'pass' }
  | { type: 'do-travel'; vesselId: string; targetZoneId: string; stepIndex: number }
  | { type: 'do-sonar'; zoneId: string; trackId: string; stepIndex: number }
  | { type: 'do-dive'; zoneId: string; stepIndex: number }
  | { type: 'do-conserve'; zoneId: string; siteId: string; stepIndex: number }
  | { type: 'do-journal'; zoneId: string; siteId: string; journalId: string; stepIndex: number }
  | { type: 'skip-action-step'; stepIndex?: number }
  | { type: 'choose-attr'; attr: AttributeId }
  | { type: 'choose-promote'; uid: string | null }
  | { type: 'choose-impact'; hexId: string }
  | { type: 'discover-draw'; depths: [1 | 2 | 3 | 4 | 5, 1 | 2 | 3 | 4 | 5] }
  | { type: 'discover-place'; zoneId: string; col: number }
  | { type: 'choose-copy'; uid: string }
  | { type: 'choose-launch'; zoneId: string };

export interface CreateEndeavorOptions {
  players: { name: string; faction: FactionId; ai: boolean }[];
  scenarioId?: ScenarioDef['id'];
  mode?: GameMode;
  coopDifficulty?: CoopDifficulty;
  seed?: number;
}
