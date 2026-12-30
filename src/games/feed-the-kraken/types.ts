export type Faction = 'sailor' | 'pirate' | 'cult';

export type RoleId = 'sailor' | 'pirate' | 'cult_leader' | 'cultist';

export type JourneyType = 'quick' | 'long';

export type NavColor = 'blue' | 'red' | 'yellow';

export type NavEffect =
  | 'drunk'
  | 'disarmed'
  | 'armed'
  | 'mermaid'
  | 'telescope'
  | 'cult_uprising';

export interface NavigationCard {
  id: string;
  color: NavColor;
  effect: NavEffect;
  title: string;
  description: string;
}

export type MapActionType =
  | 'none'
  | 'cabin_search'
  | 'flogging'
  | 'off_with_tongue'
  | 'feed_the_kraken';

export type HarborWinner = 'sailor' | 'pirate' | 'cult' | null;

export interface MapNode {
  id: string;
  name: string;
  x: number; // Percentage 0..100 on the 16:9 voyage chart
  y: number; // Percentage 0..100 on the 16:9 voyage chart
  row: number;
  action: MapActionType;
  harborWinner?: HarborWinner;
  edges: {
    red: string | null;    // West -> Crimson Cove (Pirates)
    yellow: string | null; // North -> Kraken's Maw (Cult)
    blue: string | null;   // East -> Bluewater Bay (Sailors)
  };
}

export type CultRitualType = 'conversion' | 'guns_stash' | 'cult_cabin_search';

export interface CultRitualCard {
  id: string;
  type: CultRitualType;
  title: string;
  description: string;
}

export type CharacterId =
  | 'agitator'
  | 'archivist'
  | 'bosun'
  | 'chief_cook'
  | 'quartermaster'
  | 'lookout';

export interface CharacterDef {
  id: CharacterId;
  name: string;
  title: string;
  timing: string;
  description: string;
}

export interface PrivateIntelEntry {
  id: string;
  round: number;
  kind: 'role_briefing' | 'cabin_search' | 'cult_search' | 'mermaid' | 'telescope' | 'conversion' | 'guns_stash';
  title: string;
  detail: string;
  targetPlayerId?: string;
  revealedFaction?: Faction;
  revealedRole?: RoleId;
  cards?: NavigationCard[];
}

export interface PlayerState {
  id: string;
  name: string;
  seatIndex: number;
  avatarId: string;
  isAi: boolean;
  /** Somebody who has left. The computer plays for them until they are back. */
  sub?: boolean;
  /** Starting role (useful for post-game reveal & Cult Leader sacrifice check). */
  initialRole: RoleId;
  /** Current role (changes to 'cultist' if converted by Cult Ritual). */
  role: RoleId;
  /** Current allegiance. */
  faction: Faction;
  guns: number;
  /** Helped to steer last round, so this player can't be lieutenant or navigator now. */
  offDuty: boolean;
  silenced: boolean;
  overboard: boolean;
  /** True after being targeted by Cabin Search or Flogging (immune to Cult Conversion). */
  immuneToConversion: boolean;
  /** Public "I am NOT a ..." faction revealed via Flogging. */
  floggedNotFaction: Faction | null;
  /** Number of navigation cards resolved while this player was Captain (résumé count for Drunk). */
  captainResumes: number;
  /** Optional one-time Character ability. */
  characterId: CharacterId | null;
  characterUsed: boolean;
  /** Whether the player has acknowledged the opening Secret Role Briefing. */
  briefingConfirmed: boolean;
}

export type GamePhase =
  | 'role_briefing'
  | 'appoint_team'
  | 'mutiny'
  | 'mutiny_tiebreak'
  | 'nav_captain'
  | 'nav_lieutenant'
  | 'nav_navigator'
  | 'emergency_navigator'
  | 'map_cabin_search'
  | 'map_flogging_target'
  | 'map_flogging_reveal'
  | 'map_flogging_turn'
  | 'map_tongue'
  | 'map_feed_kraken'
  | 'nav_mermaid_target'
  | 'nav_telescope_target'
  | 'nav_telescope_decide'
  | 'ritual_conversion'
  | 'ritual_guns_stash'
  | 'ritual_cult_search'
  | 'game_over';

export interface MutinyBid {
  playerId: string;
  name: string;
  guns: number;
  silenced: boolean;
}

/** What an event changed, so a screen can show the change once its scene has played. */
export interface StoryAfter {
  captainId?: string;
  shipNodeId?: string;
  guns?: Record<string, number>;
}

type Told =
  | { kind: 'mutiny'; captainId: string; bids: MutinyBid[]; threshold: number; newCaptainId: string | null; tied: string[] }
  | { kind: 'no_vote'; guns: number; threshold: number }
  | { kind: 'tie_broken'; byId: string; droppedId: string; newCaptainId: string | null }
  | { kind: 'course'; card: NavigationCard; captainId: string; lieutenantId: string | null; navigatorId: string; from: string; to: string; action: MapActionType; /** Who had bet on which color. */ bets?: Record<string, NavColor> }
  | { kind: 'captain_drunk'; fromId: string; toId: string; turns: number }
  | { kind: 'gun_change'; playerId: string; change: -1 | 0 | 1 }
  | { kind: 'cabin_searched'; captainId: string; playerId: string }
  | { kind: 'flogged'; playerId: string; notFaction: Faction; /** Who turned over which of the two cards. */ captainId?: string; at?: number }
  | { kind: 'tongue_cut'; captainId: string; playerId: string }
  | { kind: 'fed'; captainId: string; playerId: string; wasLeader: boolean }
  | { kind: 'overboard'; playerId: string }
  | { kind: 'mermaid'; captainId: string; playerId: string; count: number }
  | { kind: 'telescope'; playerId: string; kept: boolean }
  | { kind: 'ritual_begins'; ritual: CultRitualType }
  | { kind: 'ritual_done'; ritual: CultRitualType; /** Who found how many hidden guns. */ gifts?: Record<string, number> }
  | { kind: 'ritual_fizzles'; why: 'no_cards' | 'no_leader' | 'no_target' }
  /** The next card can end the voyage. `ends` says for whom, `lost` which teams can't get home any more. */
  | { kind: 'crossroads'; ends: Partial<Record<NavColor, Faction>>; lost: Faction[] }
  | { kind: 'victory'; winner: Faction };

/** Something the whole table gets to see. Every screen plays these one after the other. */
export type StoryEvent = { id: number; round: number; after?: StoryAfter } & Told;
export type StoryKind = StoryEvent['kind'];

/** During a ritual everyone names who they think leads the cult. Shown when the game is over. */
export interface Guess {
  round: number;
  by: string;
  who: string;
}

/** What somebody without a hand at the wheel expects the next card to be. Everybody sees it when the card turns over. */
export interface CourseBet {
  round: number;
  by: string;
  color: NavColor;
}

/** A vote that is over. Everybody has seen who put in how many guns. */
export interface Vote {
  round: number;
  captainId: string;
  lieutenantId: string | null;
  navigatorId: string | null;
  /** Only the bags that were not empty. */
  guns: Record<string, number>;
  /** There were enough, and the captain lost the job. */
  won: boolean;
}

export type CourseKey = Pick<NavigationCard, 'color' | 'effect'>;

/** What really happened at the wheel. Nobody sees it before the end. */
export interface Truth {
  round: number;
  captainId: string;
  /** The cards the captain drew, the chosen one first. */
  captain: CourseKey[];
  lieutenantId: string | null;
  lieutenant: CourseKey[];
  navigatorId: string;
  /** Null: the navigator jumped overboard instead. */
  played: CourseKey | null;
}

export interface LogEntry {
  id: number;
  round: number;
  tone: 'info' | 'sailor' | 'pirate' | 'cult' | 'mutiny' | 'action' | 'victory';
  text: string;
}

export interface PendingNavigation {
  captainDraw: NavigationCard[];
  captainChosen: NavigationCard | null;
  lieutenantDraw: NavigationCard[];
  lieutenantChosen: NavigationCard | null;
  /** Two shuffled cards passed to the Navigator. */
  navigatorOptions: NavigationCard[];
  playedCard: NavigationCard | null;
  isEmergency: boolean;
}

export interface FeedTheKrakenState {
  seed: number;
  rngCounter: number;
  journey: JourneyType;
  useCharacters: boolean;
  round: number;
  phase: GamePhase;
  players: PlayerState[];
  shipNodeId: string;
  /** Path of node IDs visited by The Instabil (for glowing wake trail). */
  shipHistory: string[];
  /** Node IDs whose Map Action token has already been triggered & removed. */
  consumedActionNodes: string[];
  captainId: string;
  lieutenantId: string | null;
  navigatorId: string | null;
  /** Navigation draw & discard piles (Deep Sea). */
  navDeck: NavigationCard[];
  navDiscard: NavigationCard[];
  /** Played navigation cards kept as public voyage history. */
  playedNavHistory: Array<{
    round: number;
    card: NavigationCard;
    captainId: string;
    lieutenantId?: string | null;
    navigatorId: string;
  }>;
  /** Cult Ritual draw pile (5 cards: 3 Conversion, 1 Guns Stash, 1 Cult Cabin Search). */
  ritualDeck: CultRitualCard[];
  activeRitual: CultRitualCard | null;
  /** Secret mutiny bids (playerId -> committed guns) while phase === 'mutiny'. */
  mutinyBids: Record<string, number>;
  /** Temporary modifier to the mutiny threshold for this round (e.g. Agitator: -1). */
  mutinyThresholdBonus?: number;
  /** Last revealed mutiny bids for UI recap. */
  lastMutinyReveal: MutinyBid[];
  /** Tied player IDs remaining during mutiny_tiebreak. */
  mutinyTiedIds: string[];
  /** Whoever was crossed out last crosses out the next one. Null: the captain begins. */
  tieChooserId?: string | null;
  /** Ongoing navigation card draft state. */
  pendingNav: PendingNavigation | null;
  /** Active target during Flogging reveal / Telescope decide. */
  pendingActorId: string | null;
  /** Flogging: the two cards that are left, face down. Nobody knows which is which. */
  floggingCards?: Faction[];
  /** Top card peeked during Telescope action (visible ONLY to pendingActorId). */
  telescopeCard: NavigationCard | null;
  /** Whether a nav card effect still needs to fire after a Map Action finishes. */
  pendingNavEffectAfterMap: NavEffect | null;
  /** Private intel log per player ID (NEVER shown on TV Screen!). */
  privateIntel: Record<string, PrivateIntelEntry[]>;
  /** Public chronicle log (safe for TV Screen). */
  log: LogEntry[];
  /** Next monotonic ID for log, story and intel. */
  nextId: number;
  /** The latest public events, oldest first. Rooms saved by an older version have none. */
  story?: StoryEvent[];
  /** Who suspects whom. Nobody sees these before the end. */
  guesses?: Guess[];
  /** The round of a ritual that somebody has left: nobody waits for any more taps. */
  hurried?: number;
  bets?: CourseBet[];
  votes?: Vote[];
  /** Every draw at the wheel, for the big reveal at the end. */
  truths?: Truth[];
  /** When it is over: who wants to play again. */
  again?: string[];
  /** Shorter scenes, for tables that ask for it. Shared, so phones and TV keep the same pace. */
  brisk?: boolean;
  winnerFaction: Faction | null;
  winReason: string | null;
}

export interface SetupPlayerInput {
  id?: string;
  name: string;
  isAi: boolean;
  avatarId?: string;
}

export interface CreateGameOptions {
  players: SetupPlayerInput[];
  journey?: JourneyType;
  useCharacters?: boolean;
  seed?: number;
}
