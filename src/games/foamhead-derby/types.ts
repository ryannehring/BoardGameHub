export type MascotId = 'lefty' | 'conrad' | 'dolores' | 'fern';

export type MoveKind = 'run' | 'slip' | 'spin' | 'shove' | 'wave' | 'spill' | 'pep' | 'swap';

export interface RaceCard {
  id: string;
  move: MoveKind;
  /** Null for crowd cards, which act on the whole field. */
  who: MascotId | null;
  steps: number;
  /** The player who sneaked it in. Null for the cards everyone knows about. */
  by: string | null;
}

export interface Runner {
  /** 0 is the start box, 1-9 the track, 10 is over the line. */
  space: number;
  down: boolean;
  /** Dizzy: the next run goes the wrong way. */
  backward: boolean;
  place: number | null;
  falls: number;
}

export type Runners = Record<MascotId, Runner>;

export type BeatKind =
  | 'hop'
  | 'flop'
  | 'fall'
  | 'rise'
  | 'spin'
  | 'recover'
  | 'swap'
  | 'bonk'
  | 'photo'
  | 'finish'
  | 'dud'
  | 'overtime'
  | 'judges';

/** One thing to watch. A flipped card plays as a list of these, in order. */
export interface Beat {
  kind: BeatKind;
  who: MascotId[];
  /** The runners this beat changed, as they are afterwards. */
  after: Partial<Runners>;
}

export interface FlipRecord {
  /** Counts up through the whole game, so every screen can tell which flips it has shown. */
  seq: number;
  card: RaceCard;
  by: string;
  /** They had looked at it first. */
  peeked: boolean;
  before: Runners;
  beats: Beat[];
}

/** What the whole stadium talks about before the bets: one mascot has an extra card, this race only. */
export interface Rumor {
  mascot: MascotId;
  /** Good news is an extra run, bad news an extra slip. */
  good: boolean;
  /** Which of the stories, so every screen tells the same one. */
  line: number;
}

export type LongShotId =
  | 'bonk'
  | 'photo'
  | 'muddy'
  | 'clean'
  | 'pileup'
  | 'domino'
  | 'blowout'
  | 'stuck'
  | 'alldown'
  | 'quick'
  | 'marathon';

export interface Slip {
  id: string;
  mascot: MascotId | null;
  longShot: LongShotId | null;
  /** Pays this for first place, or when the long shot comes in. */
  first: number;
  second: number;
  lose: number;
}

export interface DerbyPlayer {
  id: string;
  name: string;
  color: string;
  isAi: boolean;
  /** Somebody who has left. The computer plays for them until they are back. */
  sub?: boolean;
  cash: number;
  slips: Slip[];
  /** Trick cards this player may sneak in. Private. */
  hand: RaceCard[];
  /** What they put in the envelope this race. Private until the payout. */
  sneaked: RaceCard[] | null;
  peeksLeft: number;
  /** Done pointing fingers, ready for the next race, or up for another match. */
  ready: boolean;
}

export interface SlipResult {
  slip: Slip;
  /** Money won or lost, with the Final's doubling already in it. */
  amount: number;
  place: 1 | 2 | null;
  hit: boolean;
}

export interface SneakResult {
  playerId: string;
  card: RaceCard;
  /** False when the race ended before it came up. */
  seen: boolean;
  /** Who pointed at the right player. */
  caughtBy: string[];
  /** How many of the others did not. Nobody is asked about a card that never came up. */
  fooled: number;
}

export interface RaceFacts {
  /** Someone ran into the back wall. */
  bonk: boolean;
  pileup: boolean;
  domino: boolean;
  overtime: number;
  /** Spaces between the winner and the next mascot when the winner crossed. */
  lead: number | null;
}

export interface RaceResult {
  race: number;
  double: boolean;
  first: MascotId | null;
  second: MascotId | null;
  /** Everyone, best to worst. */
  order: MascotId[];
  runners: Runners;
  facts: RaceFacts;
  hits: LongShotId[];
  slips: Record<string, SlipResult[]>;
  sneaks: SneakResult[];
  /** Money for seeing through the others, and for fooling them. */
  hunchPay: Record<string, number>;
  cashBefore: Record<string, number>;
  cashAfter: Record<string, number>;
  flips: number;
  peeks: Record<string, number>;
  buries: Record<string, number>;
}

export type DerbyPhase = 'betting' | 'fixing' | 'racing' | 'accusing' | 'payout' | 'game_over';

export interface DerbyLogEntry {
  id: number;
  race: number;
  text: string;
  mascot?: MascotId;
  /** The flip this line describes. Screens hold it back until that flip has played out. */
  flip?: number;
  /** Gives something away. Screens hold it back until the cheats have been told, or the champion is named. */
  hold?: 'cheats' | 'champion';
}

export interface DerbyAward {
  id: string;
  title: string;
  playerId: string;
  text: string;
}

export interface DerbyState {
  seed: number;
  rng: number;
  phase: DerbyPhase;
  race: number;
  totalRaces: number;
  /** The table asked for shorter pauses. Kept here so every screen stays in step. */
  brisk: boolean;
  players: DerbyPlayer[];
  /** Players still to pick a slip, in order. The first one is choosing now. */
  draft: string[];
  /** This race's rumors. Everybody has heard them. */
  news: Rumor[];
  /** Mascot slips left, best first. */
  slips: Record<MascotId, Slip[]>;
  longShots: Slip[];
  deck: RaceCard[];
  /** Cards flipped since the last reshuffle, oldest first. */
  flipped: RaceCard[];
  /** Sneaked cards that have come up this race, oldest first. */
  turnedUp: string[];
  /** Whose card was that? By card, then by who points: the player they point at. Private until the payout. */
  hunches: Record<string, Record<string, string>>;
  runners: Runners;
  facts: RaceFacts;
  /** Whose turn it is to flip. */
  flipper: string;
  /** The flipper is looking at the top card. */
  peeking: boolean;
  /** The flipper has buried a card, and still has to flip one. */
  buried: boolean;
  buries: Record<string, number>;
  flipsThisRace: number;
  flipSeq: number;
  /** The newest flips, oldest first, for screens that are still catching up. */
  recent: FlipRecord[];
  history: RaceResult[];
  awards: DerbyAward[];
  winners: string[];
  log: DerbyLogEntry[];
  nextId: number;
}

export type DerbyAction =
  | { type: 'TAKE_SLIP'; playerId: string; slipId: string }
  | { type: 'SNEAK'; playerId: string; cardIds: string[] }
  | { type: 'TAKE_BACK'; playerId: string }
  | { type: 'PEEK'; playerId: string }
  | { type: 'BURY'; playerId: string }
  | { type: 'FLIP'; playerId: string }
  /** Points at the players behind some secret cards. `done`: that was the last word. */
  | { type: 'ACCUSE'; playerId: string; hunches: Record<string, string>; done?: boolean }
  | { type: 'READY'; playerId: string }
  /** The match is over, and this player wants another one. */
  | { type: 'AGAIN'; playerId: string }
  /** Somebody has left, and the computer plays for them. */
  | { type: 'STAND_IN'; playerId: string }
  | { type: 'BACK'; playerId: string }
  | { type: 'SET_PACE'; brisk: boolean }
  | { type: 'NEXT_RACE' };

export interface DerbySeat {
  name: string;
  isAi: boolean;
}
