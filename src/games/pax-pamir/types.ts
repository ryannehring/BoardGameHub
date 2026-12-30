export type Coalition = 'british' | 'russian' | 'afghan';
export type Suit = 'economic' | 'military' | 'political' | 'intelligence';
export type RegionId = 'transcaspia' | 'kabul' | 'punjab' | 'persia' | 'herat' | 'kandahar';
/** `favor` is the old catalogue's own-suit icon; printed cards name the suit they favor. */
export type Impact =
  | 'road'
  | 'army'
  | 'spy'
  | 'tribe'
  | 'leverage'
  | 'favor'
  | 'favor-economic'
  | 'favor-military'
  | 'favor-political'
  | 'favor-intelligence';

/** Special abilities printed in a text box on twenty court cards. */
export type Ability =
  | 'indispensable-advisors'
  | 'insurrection'
  | 'claim-of-ancient-lineage'
  | 'bodyguards'
  | 'citadel'
  | 'strange-bedfellows'
  | 'civil-service-reforms'
  | 'safe-house'
  | 'charismatic-courtiers'
  | 'blackmail'
  | 'indian-supplies'
  | 'well-connected'
  | 'herat-influence'
  | 'persian-influence'
  | 'russian-influence'
  | 'infrastructure'
  | 'savvy-operator'
  | 'irregulars';

/** Effects printed on the twelve event cards (purchased) and their discard halves. */
export type EventCode =
  | 'new-tactics'
  | 'koh-i-noor'
  | 'courtly-manners'
  | 'rumor'
  | 'conflict-fatigue'
  | 'nationalism'
  | 'public-withdrawal'
  | 'nation-building'
  | 'persian-aristocracy'
  | 'persuasive-methods'
  | 'pashtunwali-values'
  | 'rebuke';

export type DiscardCode =
  | 'favor-military'
  | 'embarrassment-of-riches'
  | 'disregard-for-customs'
  | 'failure-to-impress'
  | 'riots-punjab'
  | 'riots-herat'
  | 'no-effect'
  | 'riots-kabul'
  | 'riots-persia'
  | 'confidence-failure'
  | 'favor-intelligence'
  | 'favor-political';
export type ActKind = 'tax' | 'gift' | 'build' | 'move' | 'betray' | 'battle';
export type Side = 'left' | 'right';

export interface Spy {
  seat: number;
}

export interface CourtCard {
  id: string;
  kind: 'court';
  name?: string;
  flavor?: string;
  image?: string;
  suit: Suit;
  loyalty: Coalition;
  region: RegionId;
  rank: 1 | 2 | 3;
  /** When set, `loyalty` is this patriot's coalition. */
  patriot: boolean;
  prize: boolean;
  impacts: Impact[];
  actions: ActKind[];
  spies: Spy[];
  /** Printed card number (1-100). Old-catalogue cards have none. */
  num?: number;
  /** Coalition of the prize when it differs from `loyalty` (printed cards). */
  prizeLoyalty?: Coalition;
  ability?: Ability;
}

export interface EventEffect {
  /** `printed`: see the card's `code` / `discardCode`. */
  kind: 'rupees' | 'suit' | 'skim' | 'trim-army' | 'trim-road' | 'printed';
  n?: number;
  suit?: Suit;
}

export interface EventCard {
  id: string;
  kind: 'event';
  name: string;
  image?: string;
  buy: EventEffect;
  discard: EventEffect;
  buyLine: string;
  discardLine: string;
  num?: number;
  code?: EventCode;
  discardCode?: DiscardCode;
  /** Printed titles of the two halves. */
  buyTitle?: string;
  discardTitle?: string;
}

export interface DominanceCard {
  id: string;
  kind: 'dominance';
  num?: number;
  image?: string;
}

export type Card = CourtCard | EventCard | DominanceCard;

export interface MarketSlot {
  card: Card | null;
  rupees: number;
}

export interface Prize {
  loyalty: Coalition;
  name: string;
}

export interface PlayerState {
  id: number;
  name: string;
  ai: boolean;
  loyalty: Coalition;
  rupees: number;
  vp: number;
  /** Cylinders still on the personal board. Tribes, spies, and gifts spend these. */
  supply: number;
  gifts: number;
  prizes: Prize[];
  court: CourtCard[];
  hand: CourtCard[];
  used: string[];
  /** The official automated opponent. Her `loyalty` always holds her current pragmatic loyalty. */
  wakhan?: boolean;
  /** The computer plays this seat while its person is away. */
  standIn?: boolean;
  /** Printed rules: which of the 2/4/6 gift spaces hold a cylinder. */
  giftSpaces?: [boolean, boolean, boolean];
  /** Printed rules: purchased events in front of this player until the next Dominance Check. */
  marks?: EventCode[];
}

/** One thing Wakhan did or skipped this turn, with the rule that decided it. */
export interface WakhanNote {
  at: 'line' | 'ambition' | 'bonus' | 'cleanup' | 'bribe';
  /** Action line (0-2) of her AI card, for `at: 'line'`. */
  line?: number;
  done: boolean;
  text: string;
  why?: string;
  /** Seat she acted against, if any. */
  target?: number;
}

/** A bribe Wakhan owes a human, who may waive any part of it. */
export interface WakhanBribe {
  /** `play`: she bought a card for a region this seat rules. `hostage`: this seat holds the card she wants to use. */
  kind: 'play' | 'hostage';
  seat: number;
  cardId: string;
  act?: ActKind;
  amount: number;
  /** What she can actually pay right now. */
  purse: number;
}

export interface WakhanState {
  seat: number;
  /** AI card numbers; the first entry is the top of the face-down deck, whose back is showing. */
  deck: number[];
  /** Face-up AI cards; the last entry is the one she is using. */
  discard: number[];
  phase: 'actions' | 'bonus';
  line: number;
  skipped: number;
  /** Court cards already considered in this turn's bonus pass. */
  visited: string[];
  /** A card bought this action that still has to be played. */
  playing: string | null;
  ask: WakhanBribe | null;
  agreed: { cardId: string; pay: number } | null;
  notes: WakhanNote[];
}

export interface DominanceReport {
  checkNumber: number;
  successful: boolean;
  /** Printed rules: the last check, scored double. */
  final?: boolean;
  dominantCoalition: Coalition | null;
  coalitionBlocks: Record<Coalition, number>;
  /** How many blocks a coalition had to be ahead of both others. */
  needed?: number;
  /** Number of its log line. */
  n?: number;
  awards: {
    seat: number;
    name: string;
    loyalty: Coalition;
    vpDelta: number;
    vpAfter: number;
    basis: number;
  }[];
  triggeredBySeat: number;
}

/** One button of a prompt. `value` is sent back in an `answer` action. */
export interface PromptOption {
  value: string;
  label: string;
  /** Why the option cannot be taken right now. */
  disabled?: string;
}

export type PromptKind =
  | 'bribe'
  | 'waive'
  | 'road'
  | 'spy'
  | 'relocate'
  | 'leverage'
  | 'prize'
  | 'safe-house'
  | 'blackmail'
  | 'infrastructure'
  | 'rumor'
  | 'persuasive-methods'
  | 'pashtunwali-values'
  | 'rebuke'
  | 'confidence-failure';

/** A choice the rules hand to one seat in the middle of something else. */
export interface Prompt {
  /** A new number for every question, also when two look the same. */
  n?: number;
  kind: PromptKind;
  seat: number;
  title: string;
  text: string;
  options: PromptOption[];
  /** Data the engine needs to carry on; not for display. */
  ctx: Record<string, unknown>;
}

/** Work still to do once the current prompt is answered (a stack; the last entry runs first). */
export interface Task {
  t: string;
  [key: string]: unknown;
}

/** One line of the log; its text names seats as tokens, see `words.ts`. */
export interface News {
  n: number;
  turn: number;
  text: string;
  /** Told across the table as well: a red card has come, or somebody has changed sides. */
  moment?: 'red' | 'side';
  /** It follows from the line before, and is read together with it. */
  more?: true;
}

/** A piece that a battle removed. `seat`: whose tribe or spy it was. */
export interface Hit {
  kind: 'tribe' | 'spy' | 'army' | 'road';
  seat?: number;
  coalition?: Coalition;
}

export interface LastBattle {
  seat: number;
  where: string;
  cardId: string;
  /** Number of its log line. */
  n?: number;
  hits?: Hit[];
  /** Log lines of what was lost because of it; still growing while `open`. */
  after?: string[];
  open?: boolean;
  /** Log lines written when that was the case no longer. */
  told?: number;
}

export interface PamirState {
  /** 2 = printed deck and rules. Missing in games saved before it; those use `legacy/`. */
  version?: 2;
  seed: number;
  rng: number;
  players: PlayerState[];
  deck: Card[];
  market: MarketSlot[][];
  armies: Record<RegionId, Record<Coalition, number>>;
  roads: Record<string, Record<Coalition, number>>;
  tribes: Record<RegionId, number[]>;
  favored: Suit;
  pool: Record<Coalition, number>;
  freshBlocks: Record<Coalition, number>;
  freshCylinders: number[];
  tainted: string[];
  actionsTaken: number;
  active: number;
  pending: { kind: 'cleanup'; pile: 'court' | 'hand' } | null;
  checks: number;
  lastDominance?: DominanceReport | null;
  /** All checks of this match, oldest first. */
  reports?: DominanceReport[];
  over: boolean;
  winners: number[];
  reason: string;
  /** Newest first. Matches from before, and those under the old rules, have plain sentences. */
  log: (string | News)[];
  /** Log lines written so far. */
  told?: number;
  /** How many of them the last step wrote. */
  fresh?: number;
  /** Turns begun so far. */
  turn?: number;
  /** Questions asked so far. */
  asked?: number;
  /** Who ruled the regions, in the order of `REGIONS`, when the log last told it. */
  rulers?: (number | null)[];
  /** The card being played: its log line grows with every symbol. */
  telling?: { n: number; cardId: string; head: string; parts: [one: string, some: string][]; favored?: Suit } | null;
  ordered: boolean;
  stabilizing: boolean;
  /** Present only in games with the Wakhan opponent. */
  wakhan?: WakhanState;
  /** Printed rules only. */
  prompt?: Prompt | null;
  tasks?: Task[];
  /** Discarded events in force until the next Dominance Check. */
  effects?: DiscardCode[];
  /** Pieces placed this turn, as location keys, which a full supply may not take back. */
  placed?: string[];
  /** The last battle this turn, for its scene. */
  lastBattle?: LastBattle | null;
}

/** One source of a tax split across several players and market cards. */
export type TaxTake =
  | { kind: 'player'; seat: number; n: number }
  | { kind: 'market'; row: number; col: number; n: number };

export type BattlePick =
  | { kind: 'tribe'; seat: number; region: RegionId }
  | { kind: 'army'; region: RegionId; coalition: Coalition }
  | { kind: 'road'; border: string; coalition: Coalition }
  | { kind: 'spy'; owner: number; index: number; spy: number };

export type MoveStep =
  | { kind: 'army'; from: RegionId; to: RegionId }
  /** Printed rules with Nationalism: a tribe moves like an army. */
  | { kind: 'tribe'; from: RegionId; to: RegionId }
  /** `to` (printed rules) names the destination card, for Well-Connected and Strange Bedfellows. */
  | { kind: 'spy'; owner: number; index: number; dir: 1 | -1; to?: { owner: number; index: number } };

export type Action =
  | { type: 'purchase'; row: 0 | 1; col: number }
  | { type: 'play'; cardId: string; side: Side; waive?: boolean; roads?: string[]; spies?: string[] }
  | { type: 'tax'; cardId: string; from: { kind: 'player'; seat: number } | { kind: 'market' } | { kind: 'split'; takes: TaxTake[] } }
  /** Printed rules: `space` is the 2/4/6 gift space (0-2); left out, the cheapest open one. */
  | { type: 'gift'; cardId: string; space?: number }
  | {
      type: 'build';
      cardId: string;
      /** Old rules: armies in one region and at most one road. */
      region?: RegionId;
      armies?: number;
      border?: string;
      /** Printed rules: each army (a region) or road (a border) in order. */
      pieces?: BuildPiece[];
    }
  | { type: 'move'; cardId: string; steps: MoveStep[] }
  /** Printed rules: leave `takePrize` out to be asked once the card is gone. */
  | { type: 'betray'; cardId: string; owner: number; index: number; takePrize?: boolean }
  | { type: 'battle'; cardId: string; site: { kind: 'region'; region: RegionId } | { kind: 'card'; owner: number; index: number }; picks: BattlePick[] }
  | { type: 'discard'; pile: 'court' | 'hand'; index: number }
  | { type: 'end' }
  /** Wakhan only: buy a market card as her one core action. A court card is then played with `play`. */
  | { type: 'radicalize'; row: 0 | 1; col: number }
  /** Wakhan only: ask the human holding a card hostage what they charge for using it. */
  | { type: 'ask-hostage'; cardId: string; act: ActKind }
  /** A human answers Wakhan's bribe: the rupees they take, or null to refuse when she cannot pay in full. */
  | { type: 'answer-bribe'; pay: number | null }
  /** Printed rules: answer the open prompt with one of its option values. */
  | { type: 'answer'; value: string };

/** Who plays a seat; allowed at any time. */
export type HandOver =
  /** The computer plays for a person who is away, or stops doing so. */
  | { type: 'stand-in'; seat: number; on: boolean }
  /** Somebody who comes late plays on for a computer player. */
  | { type: 'take-over'; seat: number; name: string };

export type BuildPiece = { kind: 'army'; region: RegionId } | { kind: 'road'; border: string };

export interface CreateOptions {
  /** Wakhan must be the last seat, against one or two others. */
  players: { name: string; ai: boolean; loyalty?: Coalition; wakhan?: boolean }[];
  seed?: number;
  ordered?: boolean;
}

/** Old-rules move step and action shapes, used only by `legacy/`. */
export type LegacyMoveStep =
  | { kind: 'army'; from: RegionId; to: RegionId }
  | { kind: 'spy'; owner: number; index: number; dir: 1 | -1 };

export type LegacyAction =
  | Exclude<Action, { type: 'build' } | { type: 'move' } | { type: 'betray' } | { type: 'answer' }>
  | { type: 'build'; cardId: string; region: RegionId; armies: number; border?: string }
  | { type: 'move'; cardId: string; steps: LegacyMoveStep[] }
  | { type: 'betray'; cardId: string; owner: number; index: number; takePrize: boolean };
