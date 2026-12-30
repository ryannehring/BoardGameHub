export type FactionId = 'alice' | 'hatter' | 'queen' | 'jabberwock' | 'cheshire';

export type RegionId = 'red-keep' | 'tulgey' | 'meadow' | 'pool' | 'witzend';

export type AllyType = 'soldier' | 'flamingo' | 'rose' | 'rook' | 'creature';

export type Tier = 'weak' | 'strong';

export type TrackId = 'leader' | 'supporters' | 'castle';

export type ChipKind = 'faction' | 'ally' | 'forge' | 'madness' | 'poison' | 'wonder' | 'artifact';

export interface Chip {
  id: string;
  kind: ChipKind;
  name: string;
  strength: number;
  madness?: 1 | 2;
  ally?: AllyType;
  tier?: Tier;
  wonderId?: string;
  /** What it brought in the battle it lies in, with every bonus. */
  counted?: number;
}

export type Reward =
  | { kind: 'supporters'; n: number }
  | { kind: 'shards' }
  | { kind: 'castle' }
  | { kind: 'leader' }
  | { kind: 'quest' }
  | { kind: 'quest-pick' }
  | { kind: 'madness-out' }
  | { kind: 'unlock' }
  | { kind: 'wonder' }
  | { kind: 'ally'; ally: AllyType; tier: Tier }
  | { kind: 'forge' };

export interface TeaCard {
  id: string;
  label: string;
  fixed: Reward[];
  choice?: [Reward[], Reward[]];
  corrupt?: Reward[];
}

export interface Plate {
  card: TeaCard | null;
  poison: boolean;
}

export type WonderKind = 'figure' | 'chips';

export type WonderEnd = 'win3' | 'nobust1' | 'supporter' | 'halt-shard' | 'forge-mark2' | 'win-forge';

export interface WonderCard {
  id: string;
  name: string;
  kind: WonderKind;
  strength: number;
  blurb: string;
  end?: WonderEnd;
}

export interface QuestDef {
  id: string;
  title: string;
  feat: string;
  objective: string;
}

export interface QuestState {
  id: string;
  feat: boolean;
}

export interface FigurePlace {
  id: string;
  region: RegionId;
}

export interface Player {
  id: number;
  name: string;
  faction: FactionId;
  ai: boolean;
  /** The computer plays for this person until they are back. */
  standIn?: boolean;
  pos: number;
  leaderStrength: number;
  leaderRegion: RegionId | null;
  ventured: boolean;
  teaCards: number;
  supporterSupply: number;
  supporters: Record<RegionId, number>;
  castles: RegionId[];
  castleValue: number;
  bag: Chip[];
  exhausted: Chip[];
  active: Chip[];
  madnessTrack: Chip[];
  tracks: Record<TrackId, Chip[]>;
  starred: Chip | null;
  starUsed: boolean;
  shield: 'ready' | 'used';
  shards: number;
  vp: number;
  /** The part of `vp` that is not for a region: roses and Wonderlandians, and forged chips. */
  earned?: { gifts: number; forge: number };
  unlocks: string[];
  discs: number;
  quests: QuestState[];
  poisonSupply: number;
  poisonPlacedThisTurn: boolean;
  hatterRefilled: boolean;
  /** The Hatter has filled the table: his next cup may stand anywhere, and he does not walk to it. */
  hatterFree?: boolean;
  wonders: FigurePlace[];
  wonderReserve: string[];
  arm: boolean;
}

export interface Battle {
  region: RegionId;
  participants: number[];
  strength: Record<number, number>;
  halted: number[];
  busted: number[];
  queue: { seat: number; chip: Chip }[];
  opening: boolean;
  done: boolean;
  pulse: number | null;
  capTie: boolean;
  winner: number | null;
  tied: boolean;
  castleAtStart: Record<number, boolean>;
  shieldAtStart: Record<number, 'ready' | 'used'>;
  draws: number;
  /** What everybody had before the first chip. */
  start?: Record<number, { leader: number; wonders: number; castle: number }>;
  /** Written while the battle is counted, and shown when it is complete. */
  report?: BattleReport;
}

export interface ReportRow {
  seat: number;
  strength: number;
  out: boolean;
  /** For the region itself. */
  points: number;
  castle: boolean;
  /** Everything else that this battle brought: "Walrus: 3 points". */
  extras: string[];
}

/** What came of a battle. It stays in the state, so that every device can show it in peace. */
export interface BattleReport {
  id: number;
  round: number;
  region: RegionId;
  winner: number | null;
  tied: boolean;
  rows: ReportRow[];
  bets: { seat: number; pick: number; right: boolean | null; text: string }[];
  /** What everybody could see of the scores, before and after. */
  before: number[];
  after: number[];
}

export type Pending =
  | { kind: 'poison'; seat: number }
  | { kind: 'supporters'; seat: number; left: number; split: boolean }
  | { kind: 'figure'; seat: number; wonderId: string }
  | { kind: 'castle'; seat: number }
  | { kind: 'unlock'; seat: number }
  | { kind: 'wonder'; seat: number }
  | { kind: 'quest'; seat: number; options: string[] }
  | { kind: 'ally'; seat: number; tier: Tier; options: AllyType[] }
  | { kind: 'cheshire'; seat: number }
  | { kind: 'shield'; seat: number; chip: Chip }
  | { kind: 'soldier'; seat: number; chip: Chip; armed: boolean }
  | { kind: 'award'; seat: number; options: Array<'vp' | 'castle'> }
  | { kind: 'forge'; seat: number; source: 'track' | 'chip' };

export type Phase = 'tea' | 'venture' | 'wager' | 'battle' | 'award' | 'report' | 'forge' | 'game-over';

export interface ScoreRank {
  seat: number;
  total: number;
}

export interface WonderState {
  round: number;
  phase: Phase;
  players: Player[];
  active: number;
  plates: Plate[];
  tray: TeaCard[];
  decks: TeaCard[][];
  market: WonderCard[];
  wonderDeck: WonderCard[];
  questDeck: string[];
  supply: Record<string, number>;
  tiles: Record<RegionId, [number, number, number] | null>;
  closed: RegionId | null;
  token: RegionId;
  regionQueue: RegionId[];
  battle: Battle | null;
  pending: Pending | null;
  placeQueue: Pending[];
  awardQueue: { seat: number; options: Array<'vp' | 'castle'> }[];
  forgeQueue: { seat: number; source: 'track' | 'chip' }[];
  wagerSeats: number[];
  /** -1: this player does not bet. */
  wagers: Record<number, number>;
  afterPlace: 'end-turn' | null;
  /** The newest first. {0} stands for the player in seat 0, see `who` in the engine. */
  log: string[];
  ranking: ScoreRank[];
  seed?: number;
  rngSeed: number;
  nextId: number;
  dieQueue: number[];
  drawScript: Record<number, string[]>;
  report?: BattleReport;
  lastRoll?: { id: number; seat: number; n: number };
  /** Who had the most shards when the last tea party was over. */
  mostShards?: number[];
}

export type Action =
  | { type: 'take'; plate: number; half?: 0 | 1; corrupt?: boolean }
  /** Stop at the Head of the table: new cups, and the shard die. Then take any cup. */
  | { type: 'head' }
  /** The Hatter fills the table, and then takes any cup. */
  | { type: 'hatter' }
  | { type: 'supporters'; region: RegionId; count: number }
  | { type: 'figure'; region: RegionId }
  | { type: 'castle'; region: RegionId }
  | { type: 'unlock'; id: string }
  | { type: 'wonder'; id: string }
  | { type: 'quest'; id: string }
  | { type: 'ally'; ally: AllyType }
  | { type: 'cheshire'; target: number | null }
  | { type: 'poison'; plate: number }
  | { type: 'leader'; region: RegionId }
  | { type: 'wager'; pick: number | null }
  | { type: 'draw' }
  | { type: 'halt' }
  | { type: 'shield'; use: boolean }
  | { type: 'soldier'; mode: 'double' | 'return' }
  | { type: 'forge'; chipId: string; track: TrackId | 'star' }
  | { type: 'forge-skip' }
  | { type: 'award'; choice: 'vp' | 'castle' }
  /** Nobody has to choose anything: the next first chip is dealt, or the report of a battle has been read. */
  | { type: 'next' }
  /** The computer plays for somebody who is away, until they are back. */
  | { type: 'stand-in'; seat: number; on: boolean }
  /** Somebody who came late plays on for a computer player. */
  | { type: 'take-over'; seat: number; name: string };

export interface CreateOptions {
  players: { name: string; faction: FactionId; ai: boolean }[];
  seed?: number;
  dieQueue?: number[];
  drawScript?: Record<number, string[]>;
  debugPlates?: TeaCard[];
  debugTray?: TeaCard[];
}
