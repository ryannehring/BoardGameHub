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
  | { kind: 'freeAction'; action: ActionType; discount?: number; techBonus?: number; extraDive?: boolean; anySameDepth?: boolean; here?: boolean; notToDepth?: number }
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
  /** Instead of one of the options, the player may promote a specialist */
  orPromote?: boolean;
  /** The action must be performed in this Ocean Zone */
  onlyZone?: string;
  /** The Travel must start in this Ocean Zone */
  fromZone?: string;
  /** The Travel may not end at this depth */
  notToDepth?: number;
  /** This is already the bonus Conserve of a "Conserve again here" zone */
  isRepeat?: boolean;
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
  /** A zone discovered here may be placed without a zone directly above it */
  ignoreAbove?: boolean;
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
  rewards?: Reward[];
}

export interface DiveSiteDef {
  id: string;
  count: number;
  bonus?: Reward[];
}

/** Where a Vessel must be to use a site in a zone that Vessels cannot enter */
export type CaveSide = 'up' | 'left' | 'right';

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
  /** Vessels can never enter or cross this zone */
  noVessels?: boolean;
  /** Site id (including dive site ids) -> side the Vessel must be on */
  siteSides?: Record<string, CaveSide>;
  /** Separate dive sites, when the zone has more than one */
  diveSites?: DiveSiteDef[];
  /** A Dive reveals two tokens: keep one, discard the other */
  diveKeepOneOfTwo?: boolean;
  /** When the last Dive token leaves, each player with a Vessel here may Travel from here */
  travelWhenDiveEmpty?: boolean;
  /** diveBonus applies only with your own disc in one of these sites */
  diveBonusNeedsDiscIn?: string[];
  /** A Dive gives 1 Research per own disc in these sites */
  diveResearchPerDiscIn?: string[];
  /** With your disc in this site, a Conserve here lets you Conserve here once more */
  conserveAgainWithDiscIn?: string;
  /** After a Conserve here you may Travel from this zone */
  travelAfterConserve?: boolean;
  /** Leaving this zone by Travel gives these rewards with your disc in one of the sites */
  leaveBonus?: { discIn: string[]; rewards: Reward[] };
  /** Extra Tech level for Travel that starts here */
  leaveTechBonus?: number;
  /** Each player may have only one Vessel here */
  oneVesselPerPlayer?: boolean;
}

export interface PlacedZone {
  zoneId: string;
  col: number; // 0 = column A
  depth: 1 | 2 | 3 | 4 | 5;
  diveTokens: string[]; // DiveTokenDef ids (top is index 0)
  /** Dive site id of each entry in diveTokens (only zones with several dive sites) */
  diveTokenSites?: string[];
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
  vp: number;
  infinite?: boolean;
  rewards: Reward[];
  /** Named part of the Impact board (dolphin, rescue grid, ...) */
  group?: string;
  /** Ocean column this hex stands for */
  column?: number;
  /** Closed until this Ocean Zone is in the ocean */
  opensWithZone?: string;
  /** Impact must come directly from this Ocean Zone */
  onlyFromZone?: string;
  /** Impact gained directly from a Conserve action may go here, adjacent or not */
  directConserve?: 'always' | 'once-per-zone';
  /** Impact must come from one of these depths */
  depths?: number[];
  /** Open only when every other hex that is not infinite is taken */
  onlyWhenFull?: boolean;
  /** Placing here lets the player pick the scoring option of this goal */
  choosesGoal?: string;
  /** VP is lost until the owner's Cleanup progress reaches this value (then the hex scores 0) */
  cleanAt?: number;
}

/** What an Impact was gained from. No source = not gained from an Ocean Zone. */
export interface ImpactSource {
  zoneId: string;
  depth: number;
  /** Set only for symbols printed on the zone itself */
  direct?: 'conserve' | 'zone';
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
  | 'best-field'
  /** Scored by ScenarioGoalDef.rule */
  | 'rule';

export type SiteKind = 'sonar' | 'conserve' | 'journal';

/** Data description of a printed goal. Every rule gives one number per player. */
export type GoalRule =
  | {
      kind: 'count';
      /** 'disc' counts discs (and Vessels), 'zone' counts zones that hold at least one */
      per: 'disc' | 'zone';
      sites?: SiteKind[]; // default: any disc
      vessels?: boolean;
      cols?: number[];
      depths?: number[];
      /** Columns from this zone's column towards one side, its own column included */
      fromZone?: { zoneId: string; side: 'left' | 'right' };
    }
  | { kind: 'discovered' }
  | { kind: 'cleanup' }
  | { kind: 'impact-group'; group: string }
  | { kind: 'milestone'; key: string }
  | { kind: 'best-field' }
  | { kind: 'field-sets' };

export type CoopCheck =
  | 'sum' // all players' values added up (default)
  | 'distinct-zones' // zones where any player counts
  | 'each-player' // the lowest player value
  | 'shared-zones' // zones where every player counts
  | 'ocean-zones' // all zones in the ocean
  | 'by-round'; // the milestone happened by the end of this round

export interface GoalScoring {
  rule: GoalRule;
  vpPer?: number; // default 1
  coopThresholds: Record<1 | 2 | 3 | 4, number>;
  coopCheck?: CoopCheck;
  /** Milestone checked by 'by-round', when the rule itself is not that milestone */
  coopMilestone?: string;
}

export interface GoalOptionDef extends GoalScoring {
  id: string;
  label: string;
  description: string;
  /** What the team counts, if it is not the same for all options */
  counts?: string;
}
export interface ScenarioGoalDef {
  id: string;
  title: string;
  /** What brings points, without the bonus for whoever has the most */
  description: string;
  /** What the team counts */
  counts?: string;
  metric: GoalMetricId;
  firstBonus: number;
  secondBonus: number;
  fieldMajorityBonus?: number; // Mission 3 Goal 3
  coopThresholds: Record<1 | 2 | 3 | 4, number>;
  /** Printed scoring (metric is 'rule') */
  scoring?: GoalScoring;
  /** Scoring options: one is picked during play, for all players. None picked = no scoring. */
  options?: GoalOptionDef[];
  /** VP for the player who picked the option */
  chooserVp?: number;
  /** +vp for most zones discovered at a depth or in a column */
  majorities?: { depth?: number; col?: number; vp: number }[];
}

export interface CleanupTrackDef {
  max: number;
  /** Marker spots on the printed track, % of the Impact board picture */
  spots: { x: number; y: number }[];
}

export interface ScenarioDef {
  id:
    | 'mission-1'
    | 'mission-2'
    | 'mission-3'
    | 'mission-4'
    | 'mission-5'
    | 'mission-6'
    | 'mission-7'
    | 'mission-8'
    | 'mission-9'
    | 'mission-10';
  number: number;
  name: string;
  subtitle: string;
  columns: number;
  startingZones: { col: number; depth: 1 | 2 | 3 | 4 | 5; zoneId: string | 'random' }[];
  launchZoneId: string | 'any-depth-1';
  impactHexes: ImpactHexDef[];
  coopImpactThresholds: Record<1 | 2 | 3 | 4, number>;
  goals: ScenarioGoalDef[];
  /** Printed zones and full Impact placement rules (all missions of new games) */
  printed?: PrintedMissionRules;
}

export interface PrintedMissionRules {
  /** Short rule lines shown to the players */
  rules: string[];
  /** Printed Impact board picture that the hexes sit on */
  impactBoard: { aspect: number; hexWidth: number };
  removeDepths?: number[];
  /** Deal the starting zones of depth 1 to random columns */
  shuffleStartColumns?: boolean;
  /** Mix a mission zone into a stack: all of it, or its top / bottom four boards */
  shuffleIn?: { zoneId: string; depth: 1 | 2 | 3 | 4 | 5; where: 'all' | 'top4-for-1-2p' };
  /** Every Impact must be placed when a hex is open (no skipping) */
  mustPlaceImpact?: boolean;
  /** Each player picks the first Launch zone in turn order */
  chooseInitialLaunch?: boolean;
  /** Later Vessels may launch at any depth-1 zone */
  laterLaunchAnywhere?: boolean;
  /** This zone must be placed directly below the other one */
  placeBelow?: { zoneId: string; below: string };
  /** Highest Cleanup progress needed before a depth can be discovered */
  discoverLocks?: { depth: number; cleanup: number }[];
  cleanup?: CleanupTrackDef;
  /** All your Impact markers stay in one group of hexes */
  oneGroupPerPlayer?: boolean;
  /** Impact moves your marker to an adjacent empty hex */
  movingMarkers?: boolean;
  /** Extra VP for a marker in the same column as this zone */
  columnBonus?: { zoneId: string; vp: number };
  /** +VP for each marker in your second-largest cluster */
  secondClusterVp?: number;
  /** Remember who discovered each zone */
  markDiscoveries?: boolean;
  /** The player who discovers this zone picks the option of this goal */
  discovererChoosesGoal?: { zoneId: string; goalId: string };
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
  /** Progress on the Cleanup track */
  cleanup?: number;
  /** This person is away and the computer plays for them until they are back */
  standIn?: boolean;
}

export type PendingPrompt =
  | { kind: 'any-attr'; seat: number }
  | { kind: 'lowest-attr'; seat: number; options: AttributeId[] }
  | { kind: 'promote'; seat: number }
  | { kind: 'impact'; seat: number; source?: ImpactSource }
  | { kind: 'discover-draw'; seat: number; minDepth: number; maxDepth: number; ignoreAbove?: boolean; source?: ImpactSource }
  | { kind: 'discover-place'; seat: number; drawnIds: string[]; ignoreAbove?: boolean }
  | { kind: 'move-zone'; seat: number; zoneId: string; placing: string }
  | { kind: 'dive-keep'; seat: number; tokenIds: string[] }
  | { kind: 'goal-option'; seat: number; goalId: string }
  | { kind: 'reassign'; seat: number; remaining: number }
  /** `spend`: this token cannot be kept, because another one was kept instead */
  | { kind: 'dive-resolve'; seat: number; tokenId: string; spend?: boolean }
  | { kind: 'action-step'; seat: number; remaining: ActionChoice[]; sourceLabel: string }
  | { kind: 'copy-specialist'; seat: number }
  | { kind: 'pick-launch'; seat: number }
  /** Setback: give back one own disc, from a protected site or from depth 1 or 2 */
  | { kind: 'return-disc'; seat: number; from: 'conserve' | 'shallow' }
  /** Setback: the lowest track goes down, or a promoted specialist turns back */
  | { kind: 'funding'; seat: number }
  /** Setback: which of the fullest depth-3 zones goes away */
  | { kind: 'close-zone'; seat: number; options: string[] };

export type Phase = 'recruit' | 'reassign' | 'activation' | 'game-over';

/** Something that happened. tell.ts puts it into words, for each viewer in their own. */
export interface GameEvent {
  id: number;
  round: number;
  kind:
    | 'start'
    | 'round'
    | 'bonus'
    | 'setback'
    | 'hire'
    | 'no-hire'
    | 'discs'
    | 'take-back'
    | 'crew'
    | 'use-journal'
    | 'travel'
    | 'launch'
    | 'sonar'
    | 'dive'
    | 'keep-token'
    | 'token-research'
    | 'token-effect'
    | 'store'
    | 'conserve'
    | 'cleanup'
    | 'journal'
    | 'link'
    | 'discover'
    | 'move-zone'
    | 'ocean-full'
    | 'oil-rig'
    | 'promote'
    | 'impact'
    | 'skip-impact'
    | 'lost-impact'
    | 'track'
    | 'goal'
    | 'pass'
    | 'drift'
    | 'close-zone'
    | 'disc-back'
    | 'track-down'
    | 'demote'
    | 'away'
    | 'back'
    | 'take-over'
    | 'over';
  /** Who did it. Missing: it happens to everybody. */
  seat?: number;
  zone?: string;
  /** Zone or Impact space before the move */
  from?: string;
  /** Impact space of the marker */
  hex?: string;
  /** Specialist, journal, Dive token, goal or team card */
  card?: string;
  senior?: boolean;
  attr?: AttributeId;
  col?: number;
  n?: number;
  /** Discs that came back from the crew */
  freed?: number;
  /** The option of a goal, or who had the seat before */
  name?: string;
  /** What it brought, and to whom */
  got?: { seat: number; reward: Reward }[];
}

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

export interface TeamGoal {
  title: string;
  /** What is counted, in words */
  what?: string;
  met: boolean;
  current: number;
  target: number;
  note?: string;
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
  /** The active player has used the Dive token they kept, which also counts as a turn */
  tokenUsed?: boolean;
  /** Track links shared between players for Fleet Coordinator scoring */
  sharedLinksCount: Record<number, number>;
  /** Games of printed missions only */
  mission?: {
    /** Goal id -> chosen option and who chose it */
    goalChoices: Record<string, { optionId: string; seat: number }>;
    /** Zone id -> player who discovered it */
    discoveredBy: Record<string, number>;
    /** Event key -> players in order, with the round it happened */
    milestones: Record<string, { seat: number; round: number }[]>;
    /** Zones already used for a once-per-zone Impact hex */
    usedZones: string[];
  };
  /** What happened, oldest first */
  events?: GameEvent[];
  /** Sentences of matches saved before there were events, newest first */
  log: string[];
  scores: ScoreBreakdown[];
  coopResult?: {
    won: boolean;
    achieved: number;
    needed: number;
    details: TeamGoal[];
  };
  seed?: number;
  rngSeed: number;
  nextUid: number;
  /** Data version at creation. Missions 1-3 games without it keep the legacy data. */
  dataVersion?: number;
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
  | { type: 'do-dive'; zoneId: string; stepIndex: number; siteId?: string }
  | { type: 'do-conserve'; zoneId: string; siteId: string; stepIndex: number }
  | { type: 'do-journal'; zoneId: string; siteId: string; journalId: string; stepIndex: number }
  | { type: 'do-promote'; stepIndex: number }
  | { type: 'skip-action-step'; stepIndex?: number }
  | { type: 'choose-attr'; attr: AttributeId }
  | { type: 'choose-promote'; uid: string | null }
  | { type: 'choose-impact'; hexId: string | null; fromHexId?: string }
  | { type: 'choose-goal-option'; optionId: string }
  | { type: 'keep-dive'; index: number }
  | { type: 'move-zone'; col: number }
  | { type: 'discover-draw'; depths: [1 | 2 | 3 | 4 | 5, 1 | 2 | 3 | 4 | 5] }
  | { type: 'discover-place'; zoneId: string; col: number }
  | { type: 'choose-copy'; uid: string }
  | { type: 'choose-launch'; zoneId: string }
  | { type: 'return-disc'; zoneId: string; siteId: string }
  | { type: 'cut-track'; attr: AttributeId }
  | { type: 'demote'; uid: string }
  | { type: 'close-zone'; zoneId: string }
  | { type: 'stand-in'; seat: number; on: boolean }
  | { type: 'take-over'; seat: number; name: string };

export interface CreateEndeavorOptions {
  players: { name: string; faction: FactionId; ai: boolean }[];
  scenarioId?: ScenarioDef['id'];
  mode?: GameMode;
  coopDifficulty?: CoopDifficulty;
  seed?: number;
}
