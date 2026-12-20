export type Alignment = 'good' | 'evil';
export type CharacterTeam = 'townsfolk' | 'outsider' | 'minion' | 'demon' | 'traveller';
export type ScriptId = 'trouble-brewing' | 'bad-moon-rising' | 'sects-and-violets';

export type CharacterId =
  // Townsfolk (13)
  | 'washerwoman'
  | 'librarian'
  | 'investigator'
  | 'chef'
  | 'empath'
  | 'fortune_teller'
  | 'undertaker'
  | 'monk'
  | 'ravenkeeper'
  | 'virgin'
  | 'slayer'
  | 'soldier'
  | 'mayor'
  // Outsiders (4)
  | 'butler'
  | 'drunk'
  | 'recluse'
  | 'saint'
  // Minions (4)
  | 'poisoner'
  | 'spy'
  | 'scarlet_woman'
  | 'baron'
  // Demon (1)
  | 'imp'
  // Bad Moon Rising (25)
  | 'grandmother'
  | 'sailor'
  | 'chambermaid'
  | 'exorcist'
  | 'innkeeper'
  | 'gambler'
  | 'gossip'
  | 'courtier'
  | 'professor'
  | 'minstrel'
  | 'tea_lady'
  | 'pacifist'
  | 'fool'
  | 'tinker'
  | 'moonchild'
  | 'goon'
  | 'lunatic'
  | 'godfather'
  | 'devils_advocate'
  | 'assassin'
  | 'mastermind'
  | 'zombuul'
  | 'pukka'
  | 'shabaloth'
  | 'po'
  // Sects & Violets (25)
  | 'clockmaker'
  | 'dreamer'
  | 'snake_charmer'
  | 'mathematician'
  | 'flowergirl'
  | 'town_crier'
  | 'oracle'
  | 'savant'
  | 'seamstress'
  | 'philosopher'
  | 'artist'
  | 'juggler'
  | 'sage'
  | 'mutant'
  | 'sweetheart'
  | 'barber'
  | 'klutz'
  | 'evil_twin'
  | 'witch'
  | 'cerenovus'
  | 'pit_hag'
  | 'fang_gu'
  | 'vigormortis'
  | 'no_dashii'
  | 'vortox'
  // Travellers (15)
  | 'bureaucrat'
  | 'thief'
  | 'gunslinger'
  | 'scapegoat'
  | 'beggar'
  | 'apprentice'
  | 'matron'
  | 'judge'
  | 'bishop'
  | 'voudon'
  | 'barista'
  | 'harlot'
  | 'butcher'
  | 'bone_collector'
  | 'deviant';

export interface CharacterDef {
  id: CharacterId;
  name: string;
  team: CharacterTeam;
  alignment: Alignment;
  ability: string;
  firstNightOrder: number | null;
  otherNightOrder: number | null;
  wakesFirstNight: boolean;
  wakesOtherNights: boolean;
  hasNightChoice: 'none' | 'single' | 'single_other' | 'pair';
  firstNightChoice: 'none' | 'single' | 'single_other' | 'pair';
  hasDayAbility?: boolean;
  setupMod?: string;
  bluffTip?: string;
}

export type StorytellerMode = 'auto' | 'human';

export type GamePhase =
  | 'night_actions'      // Step 1 of Night: Players with active choices (Poisoner/Monk/Imp/Fortune Teller/Butler) act; others confirm ready
  | 'night_ravenkeeper'  // Interlude if Ravenkeeper died tonight: Ravenkeeper picks 1 player to inspect
  | 'night_info'         // Step 2 of Night: Computed info cards delivered privately to phones; everyone confirms ready for Dawn
  | 'day_discussion'     // Day: Open discussion, Slayer Shot, Nominations
  | 'day_voting'         // Day: Active Clocktower nomination vote on the brass dial
  | 'game_over';         // Victory & full Grimoire reveal

export interface NightMessage {
  id: string;
  night: number;
  title: string;
  body: string;
  detail?: string;
  highlightPlayerIds?: string[];
  revealCharacterIds?: CharacterId[];
  isEvilTeamInfo?: boolean;
  isGrimoireView?: boolean;
  /** How much this message makes the AI player who read it suspect others */
  suspicion?: Record<string, number>;
}

export interface PlayerState {
  id: string;
  seatIndex: number;
  name: string;
  isAI: boolean;
  /** True character in the Grimoire */
  roleId: CharacterId;
  /** Character shown to this player on their phone (for Drunk, this is a Townsfolk!) */
  perceivedRoleId: CharacterId;
  alignment: Alignment;
  alive: boolean;
  /** Dead players keep 1 Ghost Vote for the rest of the game */
  hasGhostVote: boolean;
  /** Grimoire reminder statuses */
  isDrunk: boolean;
  isPoisoned: boolean;
  isProtectedByMonk: boolean;
  isRedHerring: boolean;
  /** Tracking one-shot powers & daily limits */
  virginAbilityUsed: boolean;
  slayerAbilityUsed: boolean;
  butlerMasterId: string | null;
  nominatedToday: boolean;
  wasNominatedToday: boolean;
  /** Pending night submission */
  nightChoiceTargets: string[];
  nightReady: boolean;
  /** Private log of night messages visible ONLY on this player's phone/Grimoire */
  nightInbox: NightMessage[];
  /** AI / tabletop public claim (optional, populated by AI or player quick-claim) */
  publicClaim: CharacterId | null;
  /** Extra state used only by the script engine (other editions and Travellers) */
  v?: ScriptPlayerState;
}

export interface ActiveNomination {
  nominatorId: string;
  nomineeId: string;
  votesRequired: number;
  /** playerId -> 'yes' | 'no' (undefined = undecided) */
  votes: Record<string, 'yes' | 'no'>;
  /** Index into clockwise voting order for TV clock-hand presentation */
  clockOrder: string[];
  /** True when this is a call to exile a Traveller rather than a nomination */
  exile?: boolean;
}

export interface OnTheBlockState {
  playerId: string;
  votes: number;
}

export interface PublicSpeechEntry {
  id: string;
  day: number;
  playerId: string;
  playerName: string;
  text: string;
  claimedRoleId?: CharacterId | null;
}

export interface ClocktowerEventCutscene {
  id: number;
  kind: 'dawn_death' | 'dawn_peaceful' | 'execution' | 'virgin_trigger' | 'slayer_hit' | 'slayer_miss' | 'victory' | 'day_death' | 'exile';
  kicker: string;
  title: string;
  subtitle: string;
  subjectPlayerId?: string;
  secondaryPlayerId?: string;
  tone: 'good' | 'evil' | 'neutral';
}

export interface ClocktowerLogEntry {
  id: number;
  day: number;
  phase: GamePhase;
  text: string;
  public: boolean;
}

export interface BotcGameState {
  seed: number;
  rngState: number;
  nextId: number;
  scriptId: ScriptId;
  storytellerMode: StorytellerMode;
  storytellerClientId: string | null;
  day: number;
  phase: GamePhase;
  players: PlayerState[];
  /** 3 Good characters not in play, shown to the Demon on Night 1 */
  demonBluffs: CharacterId[];
  /** Player executed on the previous day (for Undertaker) */
  executedTodayId: string | null;
  executedTodayRoleId: CharacterId | null;
  /** Deaths that occurred during the current night (announced at Dawn) */
  tonightDeaths: string[];
  /** Current nomination on the Clocktower dial */
  nomination: ActiveNomination | null;
  /** Player currently marked for execution at Dusk */
  onTheBlock: OnTheBlockState | null;
  /** Whether an execution has already happened today */
  executionOccurredToday: boolean;
  /** Winner once phase === 'game_over' */
  winner: Alignment | null;
  winReason: string | null;
  /** Latest dramatic public event for TV & desktop cutscenes */
  lastCutscene: ClocktowerEventCutscene | null;
  /** Public town-square claims/discussion feed (especially lively with AI seats) */
  speeches: PublicSpeechEntry[];
  /** Public + Storyteller chronicle */
  log: ClocktowerLogEntry[];
  /** Public announcements for the TV banner */
  dawnAnnouncement: string;
  /** Track AI speech turn so AI only speaks once per day phase */
  aiSpokeOnDay: number;
  /** Track AI nominations count today */
  aiNominationsToday: number;
  /**
   * Present when the game runs on the script engine. Every new game does; states without it were
   * saved by the old Trouble Brewing engine and keep running on it.
   */
  v2?: ScriptState;
  /** Old engine only: most votes any nominee got today, which a later nominee must beat. */
  highVotesToday?: number;
  /** Old engine only: players the Imp attacked who did not die. */
  impMissedIds?: string[];
}

export interface BotcSetupConfig {
  seed: number;
  storytellerMode: StorytellerMode;
  storytellerClientId?: string | null;
  /** Defaults to Trouble Brewing */
  scriptId?: ScriptId;
  seats: Array<{
    id?: string;
    name: string;
    isAI: boolean;
    /** Seat joins as this Traveller instead of drawing a character */
    travellerId?: CharacterId;
  }>;
}

// ── SCRIPT ENGINE (Bad Moon Rising, Sects & Violets, Travellers) ──

export type StatusType =
  | 'drunk'
  | 'poisoned'
  | 'sober'          // Barista: sober, healthy and gets true info
  | 'twice'          // Barista: ability works twice
  | 'safe'           // Innkeeper: can't die tonight
  | 'monk'           // Monk: safe from the Demon
  | 'survives'       // Devil's Advocate: survives execution
  | 'exorcised'
  | 'mad'
  | 'cursed'
  | 'votes3'
  | 'negative'
  | 'ability'        // Has their ability although dead
  | 'vigor';         // Vigormortis: this dead Minion poisons the nearest Townsfolk on one side

export interface Status {
  id: string;
  type: StatusType;
  playerId: string;
  sourceId: string | null;
  sourceChar: CharacterId | null;
  /** Null lasts for the rest of the game */
  until: { day: number; at: 'dawn' | 'dusk' } | null;
  /** True when the effect stops while its source has no ability */
  tied: boolean;
  character?: CharacterId;
  side?: 1 | -1;
}

/** A claim the app can check against the Grimoire. */
export type Statement =
  | { t: 'alignment'; a: string; align: Alignment }
  | { t: 'character'; a: string; c: CharacterId }
  | { t: 'team'; a: string; team: CharacterTeam }
  | { t: 'same'; a: string; b: string }
  | { t: 'inplay'; c: CharacterId }
  | { t: 'outsiders'; n: number }
  | { t: 'impaired'; a: string }
  | { t: 'free'; text: string };

export interface PromptOption {
  id: string;
  label: string;
  detail?: string;
  /** Set when the option is not allowed */
  reason?: string;
}

export interface ScriptPrompt {
  id: string;
  key: string;
  /** Player id, or 'st' for the human Storyteller */
  to: string;
  title: string;
  text: string;
  note?: string;
  char?: CharacterId;
  /** True when the whole town may know who is choosing */
  public?: boolean;
  /** Choose between min and max players */
  players?: { min: number; max: number; list: PromptOption[]; ordered?: boolean };
  characters?: { list: PromptOption[] };
  options?: PromptOption[];
  texts?: { label: string; suggestion: string }[];
  /** Label of the button that declines, when declining is legal */
  pass?: string;
  /** The app's own pick, offered to the Storyteller */
  suggestion?: PromptAnswer;
}

export interface PromptAnswer {
  players?: string[];
  character?: CharacterId;
  option?: string;
  texts?: string[];
  pass?: boolean;
}

export interface ScriptMemory {
  last?: { night: number; id: string };
  chosen?: string[];
  charged?: boolean;
  grandchild?: string;
  twin?: string;
  gossip?: { day: number; text: string; true: boolean };
  juggle?: { day: number; correct: number };
  moon?: { night: number; id: string; good: boolean };
  killer?: string;
  fell?: boolean;
  day?: number;
}

export interface ScriptPlayerState {
  /** Ability gained by the Philosopher or Apprentice */
  gained: CharacterId | null;
  /** The gained ability was chosen while drunk or poisoned, so it never works */
  inert: boolean;
  /** Times each once-per-game or once-per-day ability was used */
  uses: Record<string, number>;
  mem: ScriptMemory;
  /** Zombuul: looks dead but still lives */
  secretAlive: boolean;
  /** Vote tokens given to the Beggar */
  tokens: number;
  /** Evil players this player was told about */
  known: string[];
  /** "You start knowing" ability still to resolve */
  pendingFirst: boolean;
  /** Night on which the current character was gained */
  gainedDay: number;
}

export interface ScriptTask {
  k: string;
  p?: string;
  q?: string;
  c?: CharacterId;
  first?: boolean;
  ids?: string[];
  chars?: CharacterId[];
  st?: Statement;
  why?: string;
}

export interface ScriptState {
  tasks: ScriptTask[];
  answers: Record<string, PromptAnswer>;
  prompt: ScriptPrompt | null;
  statuses: Status[];
  /** Characters have been dealt and the Storyteller has finished setting up */
  ready: boolean;
  step: number;
  /** Life as the town saw it at dusk; null by day */
  shown: Record<string, boolean> | null;
  raisedTonight: string[];
  diedToday: string[];
  outsiderDied: boolean;
  demonVoted: boolean;
  minionNominated: boolean;
  woke: string[];
  abnormal: string[];
  goonUsed: boolean;
  lunaticNote: string | null;
  /** Pit-Hag made a Demon tonight */
  arbitrary: 'none' | 'open' | 'no_deaths';
  haircut: boolean;
  fangGuJumped: boolean;
  mastermindDay: number | null;
  mourn: string[];
  highVotes: number;
  tallies: number;
  lastNomination: {
    nominatorId: string;
    nomineeId: string;
    votes: number;
    previousBlock: OnTheBlockState | null;
    previousHigh: number;
  } | null;
  /** Butcher may nominate once more today */
  butcherOpen: boolean;
  /** Alignment the Storyteller must still nominate today because of the Bishop */
  bishopNeeds: Alignment | null;
  exiledToday: string[];
}
