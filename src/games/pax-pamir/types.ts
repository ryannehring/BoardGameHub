export type Coalition = 'british' | 'russian' | 'afghan';
export type Suit = 'economic' | 'military' | 'political' | 'intelligence';
export type RegionId = 'transcaspia' | 'kabul' | 'punjab' | 'persia' | 'herat' | 'kandahar';
export type Impact = 'road' | 'army' | 'spy' | 'tribe' | 'leverage' | 'favor';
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
  patriot: boolean;
  prize: boolean;
  impacts: Impact[];
  actions: ActKind[];
  spies: Spy[];
}

export interface EventEffect {
  kind: 'rupees' | 'suit' | 'skim' | 'trim-army' | 'trim-road';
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
}

export interface DominanceCard {
  id: string;
  kind: 'dominance';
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
  dominantCoalition: Coalition | null;
  coalitionBlocks: Record<Coalition, number>;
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

export interface PamirState {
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
  over: boolean;
  winners: number[];
  reason: string;
  log: string[];
  ordered: boolean;
  stabilizing: boolean;
  /** Present only in games with the Wakhan opponent. */
  wakhan?: WakhanState;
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
  | { kind: 'spy'; owner: number; index: number; dir: 1 | -1 };

export type Action =
  | { type: 'purchase'; row: 0 | 1; col: number }
  | { type: 'play'; cardId: string; side: Side; waive?: boolean; roads?: string[]; spies?: string[] }
  | { type: 'tax'; cardId: string; from: { kind: 'player'; seat: number } | { kind: 'market' } | { kind: 'split'; takes: TaxTake[] } }
  | { type: 'gift'; cardId: string }
  | { type: 'build'; cardId: string; region: RegionId; armies: number; border?: string }
  | { type: 'move'; cardId: string; steps: MoveStep[] }
  | { type: 'betray'; cardId: string; owner: number; index: number; takePrize: boolean }
  | { type: 'battle'; cardId: string; site: { kind: 'region'; region: RegionId } | { kind: 'card'; owner: number; index: number }; picks: BattlePick[] }
  | { type: 'discard'; pile: 'court' | 'hand'; index: number }
  | { type: 'end' }
  /** Wakhan only: buy a market card as her one core action. A court card is then played with `play`. */
  | { type: 'radicalize'; row: 0 | 1; col: number }
  /** Wakhan only: ask the human holding a card hostage what they charge for using it. */
  | { type: 'ask-hostage'; cardId: string; act: ActKind }
  /** A human answers Wakhan's bribe: the rupees they take, or null to refuse when she cannot pay in full. */
  | { type: 'answer-bribe'; pay: number | null };

export interface CreateOptions {
  /** Wakhan must be the last seat, against one or two others. */
  players: { name: string; ai: boolean; loyalty?: Coalition; wakhan?: boolean }[];
  seed?: number;
  ordered?: boolean;
}
