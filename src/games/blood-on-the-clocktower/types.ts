export type Alignment = 'good' | 'evil';
export type CharacterTeam = 'townsfolk' | 'outsider' | 'minion' | 'demon';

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
  | 'imp';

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
  bluffTip: string;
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
}

export interface ActiveNomination {
  nominatorId: string;
  nomineeId: string;
  votesRequired: number;
  /** playerId -> 'yes' | 'no' (undefined = undecided) */
  votes: Record<string, 'yes' | 'no'>;
  /** Index into clockwise voting order for TV clock-hand presentation */
  clockOrder: string[];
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
  kind: 'dawn_death' | 'dawn_peaceful' | 'execution' | 'virgin_trigger' | 'slayer_hit' | 'slayer_miss' | 'victory';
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
  scriptId: 'trouble-brewing';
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
}

export interface BotcSetupConfig {
  seed: number;
  storytellerMode: StorytellerMode;
  storytellerClientId?: string | null;
  seats: Array<{
    id?: string;
    name: string;
    isAI: boolean;
  }>;
}
