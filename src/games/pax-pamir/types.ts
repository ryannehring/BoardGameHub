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
}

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
  | { type: 'tax'; cardId: string; from: { kind: 'player'; seat: number } | { kind: 'market' } }
  | { type: 'gift'; cardId: string }
  | { type: 'build'; cardId: string; region: RegionId; armies: number; border?: string }
  | { type: 'move'; cardId: string; steps: MoveStep[] }
  | { type: 'betray'; cardId: string; owner: number; index: number; takePrize: boolean }
  | { type: 'battle'; cardId: string; site: { kind: 'region'; region: RegionId } | { kind: 'card'; owner: number; index: number }; picks: BattlePick[] }
  | { type: 'discard'; pile: 'court' | 'hand'; index: number }
  | { type: 'end' };

export interface CreateOptions {
  players: { name: string; ai: boolean; loyalty?: Coalition }[];
  seed?: number;
  ordered?: boolean;
}
