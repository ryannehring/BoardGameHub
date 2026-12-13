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
  /** Starting role (useful for post-game reveal & Cult Leader sacrifice check). */
  initialRole: RoleId;
  /** Current role (changes to 'cultist' if converted by Cult Ritual). */
  role: RoleId;
  /** Current allegiance. */
  faction: Faction;
  guns: number;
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
  | 'map_tongue'
  | 'map_feed_kraken'
  | 'nav_mermaid_target'
  | 'nav_telescope_target'
  | 'nav_telescope_decide'
  | 'ritual_conversion'
  | 'ritual_guns_stash'
  | 'ritual_cult_search'
  | 'game_over';

export interface CutsceneEvent {
  id: number;
  kind:
    | 'mutiny_success'
    | 'mutiny_failed'
    | 'navigation_played'
    | 'jump_overboard'
    | 'flogging_revealed'
    | 'tongue_cut'
    | 'feed_kraken'
    | 'cult_ritual'
    | 'captain_drunk'
    | 'victory';
  kicker: string;
  title: string;
  subtitle: string;
  accentColor: string;
  navColor?: NavColor;
  navEffect?: NavEffect;
  actorName?: string;
  targetName?: string;
  actorArt?: string;
  targetArt?: string;
  mutinyTotal?: number;
  mutinyThreshold?: number;
  mutinyBids?: Array<{ playerId: string; name: string; guns: number; silenced: boolean }>;
  detailLines: string[];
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
  playedNavHistory: Array<{ round: number; card: NavigationCard; captainId: string; navigatorId: string }>;
  /** Cult Ritual draw pile (5 cards: 3 Conversion, 1 Guns Stash, 1 Cult Cabin Search). */
  ritualDeck: CultRitualCard[];
  activeRitual: CultRitualCard | null;
  /** Secret mutiny bids (playerId -> committed guns) while phase === 'mutiny'. */
  mutinyBids: Record<string, number>;
  /** Last revealed mutiny bids for UI recap. */
  lastMutinyReveal: Array<{ playerId: string; name: string; guns: number; silenced: boolean }>;
  /** Tied player IDs remaining during mutiny_tiebreak. */
  mutinyTiedIds: string[];
  /** Ongoing navigation card draft state. */
  pendingNav: PendingNavigation | null;
  /** Active target during Flogging reveal / Telescope decide. */
  pendingActorId: string | null;
  /** Top card peeked during Telescope action (visible ONLY to pendingActorId). */
  telescopeCard: NavigationCard | null;
  /** Whether a nav card effect still needs to fire after a Map Action finishes. */
  pendingNavEffectAfterMap: NavEffect | null;
  /** Private intel log per player ID (NEVER shown on TV Screen!). */
  privateIntel: Record<string, PrivateIntelEntry[]>;
  /** Public chronicle log (safe for TV Screen). */
  log: LogEntry[];
  /** Next monotonic ID for logs/cutscenes/intel. */
  nextId: number;
  /** Latest dramatic public event for TV & Tabletop Cutscene Modal. */
  lastCutscene: CutsceneEvent | null;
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
