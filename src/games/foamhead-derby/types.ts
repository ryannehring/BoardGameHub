export type MascotId = 'mum' | 'dangle' | 'hurley' | 'gobbler';

export type SwerveDir = 'left' | 'right' | null;

export type CardMoveKind =
  | 'move'
  | 'recover_move'
  | 'star'
  | 'fall'
  | 'turn'
  | 'green_move'
  | 'green_recover_move';

export interface RaceCard {
  id: string;
  /** Filename key under /assets/foamhead-derby/cards/<artKey>.webp */
  artKey: string;
  kind: CardMoveKind;
  /** Null for green multi-cards, which affect all active mascots simultaneously. */
  who: MascotId | null;
  steps: number;
  swerve: SwerveDir;
  /** Special-border starting card (Recover Then 2) included in Race 1's face-up deck. */
  starter?: boolean;
  /** Player who sneaked this card into the deck during the current race, or null if public. */
  by: string | null;
}

export type RunnerStatus = 'racing' | 'finished' | 'dq';

export interface Runner {
  /** Column 0..12 on the mat (2 is start), 13 is past the checkered finish line. */
  col: number;
  /** Lane 0 (Mum/top) through 3 (Gobbler/bottom). */
  lane: number;
  down: boolean;
  backward: boolean;
  status: RunnerStatus;
  dqReason: 'knockout' | 'oob' | null;
  /** Visual podium slot (1st..4th). */
  podiumPlace: 1 | 2 | 3 | 4 | null;
  /** Payout place (equals podiumPlace unless simultaneously DQed, which pays the lower slot). */
  payoutPlace: 1 | 2 | 3 | 4 | null;
  falls: number;
}

export type Runners = Record<MascotId, Runner>;

export type BeatKind =
  | 'move'
  | 'crawl'
  | 'swerve'
  | 'fall'
  | 'recover'
  | 'turn'
  | 'collide'
  | 'dq_ko'
  | 'dq_oob'
  | 'finish'
  | 'dud'
  | 'fold'
  | 'reshuffle'
  | 'sidebet_yes';

/** One visual/animated step produced by playing a card or folding the mat. */
export interface Beat {
  kind: BeatKind;
  who: MascotId[];
  /** Snapshot of the changed runners after this beat. */
  after: Partial<Runners>;
  /** Back edge column after a fold beat. */
  backEdge?: number;
  /** Short optional detail for commentary (e.g. collided target or reshuffle burn count). */
  detail?: string;
}

export interface FlipRecord {
  /** Monotonic sequence counter across the whole match. */
  seq: number;
  card: RaceCard;
  /** Player ID who flipped it, or 'dealer' in Auto Dealer mode. */
  by: string;
  before: Runners;
  beforeBackEdge: number;
  beforeFoldLevel: number;
  beats: Beat[];
}

export type TicketStack = MascotId | 'yes' | 'no';
export type TicketTier = 0 | 1 | 2; // 0 = Top, 1 = Middle, 2 = Bottom
export type TicketRisk = 'safe' | 'risky';

export interface Ticket {
  id: string;
  stack: TicketStack;
  tier: TicketTier;
  risk: TicketRisk;
  /** Race 3 twist: player chooses 1 of their tickets to pay (or lose!) double. */
  doubled?: boolean;
}

export type SideBetId =
  | 'bottom2_gobbler'
  | 'bottom2_mum'
  | 'bottom2_hurley'
  | 'bottom2_dangle'
  | 'two_fallen'
  | 'two_at_finish'
  | 'any_dq'
  | 'crawl_final_stretch'
  | 'empty_final_stretch_on_win'
  | 'out_of_bounds'
  | 'two_same_space'
  | 'knocked_out';

export interface DerbyPlayer {
  id: string;
  name: string;
  color: string;
  isAi: boolean;
  /** Away player whose seat is temporarily controlled by AI. */
  sub?: boolean;
  cash: number;
  tickets: Ticket[];
  /** Private hand of racing cards. */
  hand: RaceCard[];
  /** Card(s) secretly submitted for this race. */
  sneaked: RaceCard[] | null;
  /** Whether the player finished choosing their Race 3 double, ready for next race, or rematch. */
  ready: boolean;
}

export interface TicketResult {
  ticket: Ticket;
  /** Signed dollar delta (with Race 3 doubling already applied if ticket.doubled). */
  amount: number;
  place: 1 | 2 | 3 | 4 | null;
  hit: boolean;
}

export interface RaceFacts {
  /** First legal on-track column (increases when mat folds: 0 -> 3 -> 6 -> 10). */
  backEdge: number;
  /** Number of times the mat has been folded this race (0..3). */
  foldLevel: number;
  /** True once the active side bet condition has flipped to YES. */
  sideBetYes: boolean;
  twoFallen: boolean;
  twoAtFinish: boolean;
  anyDq: boolean;
  crawlFinalStretch: boolean;
  emptyFinalStretchOnWin: boolean | null;
  outOfBounds: boolean;
  twoSameSpace: boolean;
  knockedOut: boolean;
}

export interface PartyPotSlot {
  pot: number;
  winners: number;
  share: number;
}

export interface PartyPotsResult {
  1: PartyPotSlot;
  2: PartyPotSlot;
  3: PartyPotSlot;
  side: PartyPotSlot;
}

export interface RaceResult {
  race: number;
  isFinal: boolean;
  /** Mascots in podium order (1st, 2nd, 3rd, 4th). */
  order: MascotId[];
  runners: Runners;
  sideBet: SideBetId;
  sideBetYes: boolean;
  facts: RaceFacts;
  tickets: Record<string, TicketResult[]>;
  partyPots?: PartyPotsResult;
  cashBefore: Record<string, number>;
  cashAfter: Record<string, number>;
  flips: number;
  folds: number;
}

export type DerbyPhase = 'betting' | 'doubling' | 'fixing' | 'racing' | 'payout' | 'game_over';

export interface DerbyLogEntry {
  id: number;
  race: number;
  text: string;
  mascot?: MascotId;
  flip?: number;
  hold?: 'champion';
}

export interface DerbyState {
  seed: number;
  rng: number;
  phase: DerbyPhase;
  race: number;
  totalRaces: number;
  /** Shorter animation pauses across every screen. */
  brisk: boolean;
  /** Auto Dealer flip mode: cards reveal automatically during racing without manual FlipPad turns. */
  autoFlip: boolean;
  /** Automatically true when 9+ players join (official 9+ Player Variant, pp. 28–29). */
  partyMode: boolean;
  /** Unused cards remaining in the 53-card box (used in 9+ mode to swap 3 new cards between races). */
  reserveDeck: RaceCard[];
  players: DerbyPlayer[];
  /** Seat index that drafts first this race (rotates clockwise each race). */
  firstDrafter: number;
  /** Remaining snake draft seat IDs; draft[0] picks next. */
  draft: string[];
  /** Remaining side bet cards for future races. */
  sideBetDeck: SideBetId[];
  /** Current race's face-up YES/NO side bet card. */
  activeSideBet: SideBetId;
  /** Public face-up racing deck cards shown during betting/fixing (sorted by mascot then green). */
  publicDeck: RaceCard[];
  /** Available betting ticket tiers per stack (0 = Top, 1 = Middle, 2 = Bottom). */
  stacks: Record<TicketStack, TicketTier[]>;
  /** Face-down draw pile during racing. */
  deck: RaceCard[];
  /** Cards flipped face-up since the last reshuffle. */
  flipped: RaceCard[];
  /** 3 cards burned face-down on "3, 2, 1… GO!" (reshuffled back in when deck runs out). */
  burned: RaceCard[];
  runners: Runners;
  facts: RaceFacts;
  /** Whose turn it is to flip (unused when autoFlip is true). */
  flipper: string;
  flipsThisRace: number;
  flipSeq: number;
  /** Recent flips with beat playback data. */
  recent: FlipRecord[];
  history: RaceResult[];
  /** Official $0–$100+ Life Outcome line per player ID at game_over. */
  lifeOutcomes: Record<string, string>;
  winners: string[];
  log: DerbyLogEntry[];
  nextId: number;
}

export type DerbyAction =
  | { type: 'TAKE_TICKET'; playerId: string; stack: TicketStack; risk: TicketRisk }
  | { type: 'PICK_DOUBLE'; playerId: string; ticketId: string }
  | { type: 'SUBMIT_PARTY_BET'; playerId: string; mascot: MascotId; side: 'yes' | 'no'; doubled?: 'mascot' | 'side' }
  | { type: 'RETRACT_PARTY_BET'; playerId: string }
  | { type: 'SNEAK'; playerId: string; cardIds: string[] }
  | { type: 'TAKE_BACK'; playerId: string }
  | { type: 'FLIP'; playerId?: string }
  | { type: 'SET_AUTO_FLIP'; autoFlip: boolean }
  | { type: 'SET_PACE'; brisk: boolean }
  | { type: 'READY'; playerId: string }
  | { type: 'AGAIN'; playerId: string }
  | { type: 'STAND_IN'; playerId: string }
  | { type: 'BACK'; playerId: string }
  | { type: 'NEXT_RACE' };

export interface DerbySeat {
  name: string;
  isAi: boolean;
}
