/**
 * Lost Ruins of Arnak — shared types.
 * The full match state is plain JSON so it can be synced over the hub's LAN rooms.
 */

export type Res = 'coin' | 'compass' | 'tablet' | 'arrowhead' | 'jewel';
export type ResBag = Partial<Record<Res, number>>;
export type TravelIcon = 'boot' | 'car' | 'ship' | 'plane';
export type PlayerColor = 'red' | 'blue' | 'yellow' | 'green';
export type SiteLevel = 0 | 1 | 2;
export type ResearchToken = 'glass' | 'book';
/** Which side of the main board is in play. */
export type BoardSide = 'bird' | 'snake';
export type BirdSpaceId =
  | 'start'
  | 'r1L' | 'r1R' | 'r2L' | 'r2R' | 'r3' | 'r4L' | 'r4M' | 'r4R' | 'r5' | 'r6L' | 'r6R' | 'r7L' | 'r7R'
  | 'temple';
export type SnakeSpaceId =
  | 'start'
  | 'r1L' | 'r1R' | 'r2L' | 'r2M' | 'r2R' | 'r3L' | 'r3R' | 'r4' | 'r5L' | 'r5R' | 'r6L' | 'r6R' | 'r7'
  | 'temple';
export type ResearchSpaceId = BirdSpaceId | SnakeSpaceId;
export type BonusType = 'draw' | 'compass' | 'trade' | 'tablet' | 'exile' | 'coin';
export type IdolType = 'coin' | 'compass' | 'tablet' | 'exile' | 'trade' | 'refresh';

/** Serializable effect DSL used by cards, sites, idols, assistants, guardians and the research track. */
export type Effect =
  | { k: 'gain'; r: ResBag }
  | { k: 'fear' }
  | { k: 'draw'; n: number }
  | { k: 'drawBottom'; n: number }
  | { k: 'exile' }
  | { k: 'useUp'; then: Effect[]; required?: boolean }
  | { k: 'pay'; r: ResBag; then: Effect[] }
  | { k: 'payTravel'; icons: TravelIcon[]; then: Effect[] }
  | { k: 'travel'; icons: TravelIcon[] }
  | { k: 'choose'; options: Effect[][]; labels?: string[]; pick?: number }
  | { k: 'trade' }
  | { k: 'refresh'; n: number }
  | { k: 'arch'; travelDiscount?: TravelIcon[]; compassDiscount?: number }
  | { k: 'freeDigL0'; times: 1 | 2 }
  | { k: 'overcomeFree'; notOccupiedByOthers?: boolean }
  | { k: 'activate'; levels: SiteLevel[]; unoccupied?: boolean; mine?: boolean; l2Surcharge?: ResBag; count?: number; exclude?: number[] }
  | { k: 'buy'; kind: 'item' | 'artifact' | 'either'; discount: number; includeTop?: boolean }
  | { k: 'gainCard'; kind: 'item' | 'artifact'; dest?: 'hand' | 'top' }
  | { k: 'research'; discounts?: ResBag[]; token?: ResearchToken; free?: boolean }
  | { k: 'idolSlot' }
  | { k: 'gainAssistant' }
  | { k: 'upgradeAssistant' }
  | { k: 'perGuardian'; max: number }
  | { k: 'perIdol'; max: number }
  | { k: 'perPlacedArch' }
  | { k: 'drawKeep'; n: number }
  | { k: 'bottomKeep'; n: number }
  | { k: 'assistantSide'; side: 'silver' | 'gold' }
  | { k: 'swapAssistant' }
  | { k: 'moveGuardian' }
  | { k: 'ocarina' }
  | { k: 'revealSite'; level: 1 | 2 }
  | { k: 'hammer' }
  | { k: 'relocate'; levels: SiteLevel[] }
  | { k: 'stoneKey' }
  | { k: 'noGuardianFear' }
  /** Snake Temple: take one of the survivors waiting on the research track. */
  | { k: 'rescueAssistant' }
  /** Snake Temple: choose one of the bonus tiles left in the top row. */
  | { k: 'rowBonus'; space: ResearchSpaceId }
  // ---- internal steps (created by the engine while resolving choices) ----
  | { k: 'spend'; r: ResBag }
  | { k: 'returnArch'; site: number; space: number }
  | { k: 'activateSite'; site: number }
  | { k: 'takeFromExile'; id: string }
  | { k: 'freeSlot'; slot: number }
  | { k: 'drawKeepCount'; n: number; bottom: boolean };

export type CardKind = 'item' | 'artifact' | 'fear' | 'funding' | 'exploration';

export interface CardDef {
  id: string;
  name: string;
  kind: CardKind;
  /** Coins for items, compasses for artifacts. */
  cost: number;
  points: number;
  travel: TravelIcon[];
  /** True if the effect is a free action (lightning icon). */
  free: boolean;
  /** "Exile this card to ..." */
  exileSelf?: boolean;
  effect: Effect[];
  /** Alternative "OR pass to gain ..." effect (Watch, Chronometer, Sundial). */
  passAlt?: Effect[];
  text: string;
}

export interface CardInst {
  uid: string;
  id: string;
}

export interface AssistantInst {
  id: string;
  gold: boolean;
  exhausted: boolean;
}

export interface GuardianInst {
  id: string;
  boonUsed: boolean;
}

export interface PlayerState {
  id: string;
  name: string;
  color: PlayerColor;
  isAi: boolean;
  /** A person who is away: the computer plays for them until they are back. */
  standIn?: boolean;
  res: Record<Res, number>;
  deck: CardInst[];
  hand: CardInst[];
  play: CardInst[];
  /** Idols sitting in the supply crates (not yet in a slot). */
  idols: number;
  /** Four idol slots, true = occupied by an idol. */
  idolSlots: boolean[];
  guardians: GuardianInst[];
  assistants: AssistantInst[];
  glass: ResearchSpaceId;
  book: ResearchSpaceId;
  templeOrder: number | null;
  templeTiles: number[];
  fearTiles: number;
  passed: boolean;
  /** Round-scoped flags. */
  noGuardianFear: boolean;
  allPlanes: boolean;
}

export interface Occupant {
  /** Player index, or -1 for the solo rival. */
  player: number;
  /** Which of this owner's archaeologists it is, so that the eye can follow a piece that moves. */
  n?: number;
}

export interface SiteState {
  index: number;
  level: SiteLevel;
  /** Site tile id for L1/L2 once discovered; L0 sites are always discovered. */
  tile: string | null;
  /** Idols still waiting on an undiscovered site: first = face up, second = face down (L2). */
  idols: IdolType[];
  guardian: string | null;
  /** One entry per archaeologist space; null = empty. */
  spaces: (Occupant | null)[];
  /** Blocked spaces (2-3 player games block some level-0 second spaces). */
  blocked: boolean[];
}

export interface BoardState {
  sites: SiteState[];
  cardRow: (string | null)[];
  itemDeck: string[];
  artifactDeck: string[];
  itemExile: string[];
  artifactExile: string[];
  fearDeck: number;
  siteStacks: { 1: string[]; 2: string[] };
  guardianStack: string[];
  assistantStacks: string[][];
  /** Face-up research bonus tiles by research space. */
  researchBonus: Partial<Record<ResearchSpaceId, BonusType>>;
  /** Snake Temple: bonus tiles left to right in the row where each arrival chooses one; null = empty slot. */
  rowBonus?: (BonusType | null)[];
  /** Snake Temple: survivors on the assistant rescue space, top first. */
  rescueStack?: string[];
  lostTempleBonus: BonusType[];
  /** Remaining temple tiles per stack: [11, 6L, 6R, 2L, 2M, 2R]. */
  templeStacks: number[];
  templeArrivals: number;
}

/** Interactive decision currently awaited from the active player. */
export type Pending =
  | { type: 'option'; prompt: string; options: { label: string; effects: Effect[]; disabled?: boolean }[]; pick: number; skippable: boolean; picked?: number[] }
  | { type: 'selectCard'; prompt: string; purpose: 'exile' | 'useUp' | 'keep' | 'topReturn'; from: ('hand' | 'play' | 'drawn')[]; optional: boolean; then?: Effect[]; drawn?: CardInst[]; keepCount?: number; allowFearTile?: boolean; allowTopReturn?: boolean }
  | { type: 'arch'; prompt: string; travelDiscount: TravelIcon[]; compassDiscount: number; skippable: boolean }
  | { type: 'freeDigL0'; times: 1 | 2 }
  | { type: 'buy'; kind: 'item' | 'artifact' | 'either'; discount: number; topCard?: string | null; free: boolean; dest?: 'hand' | 'top' | 'bottom' }
  | { type: 'artifactEffect'; card: CardInst }
  | { type: 'research'; discounts: ResBag[]; token?: ResearchToken; free: boolean }
  | { type: 'researchBonusChoice'; space: ResearchSpaceId }
  | { type: 'lostTempleBonus' }
  | { type: 'rescueAssistant' }
  | { type: 'overcome'; free: boolean; notOccupiedByOthers: boolean }
  | { type: 'activate'; levels: SiteLevel[]; unoccupied: boolean; mine: boolean; l2Surcharge?: ResBag; remaining: number; used: number[] }
  | { type: 'pickAssistant'; purpose: 'gain' | 'silverEffect' | 'goldEffect' | 'swapIn'; swapOut?: number }
  | { type: 'pickOwnAssistant'; purpose: 'upgrade' | 'refresh' | 'swapOut'; remaining?: number }
  | { type: 'idolSlotEffect' }
  | { type: 'payTravel'; icons: TravelIcon[]; then: Effect[] }
  | { type: 'moveGuardian' }
  | { type: 'relocate'; levels: SiteLevel[] }
  | { type: 'stoneKey' };

export interface TurnState {
  player: number;
  mainDone: boolean;
  /** Travel icons generated during this turn (assistants, boons, coins). */
  pool: TravelIcon[];
}

export interface RivalState {
  difficulty: number;
  stack: string[];
  used: string[];
  arrows: Record<string, 'left' | 'right'>;
  glass: ResearchSpaceId;
  templeOrder: number | null;
  cards: string[];
  guardians: string[];
  idolsUnique: IdolType[];
  idolsDupes: number;
  templeTiles: number[];
  assistantsTaken: number;
  lastAction: string | null;
}

/** What happened, in the past tense and starting with the name of who did it: "Max went to the Sea Tower." */
export interface LogEntry {
  n: number;
  player: number | null;
  text: string;
  /** Entries of one turn belong together. */
  turn?: number;
  /** The resources this entry tells about, so that a turn can be summed up. */
  gain?: ResBag;
  /** It happened to this player when the round ended, not in a turn of theirs. */
  roundEnd?: true;
}

/** What changed when a round ended. */
export interface RoundNote {
  /** The round that begins now; 6 after the last one. */
  round: number;
  /** Who was still beside a guardian, and got a Fear card. */
  fear: { player: number; guardian: string }[];
  /** Cards that left the row. */
  gone: string[];
  /** Who starts; null against the rival and after the last round. */
  start: number | null;
}

export interface ArnakCutsceneEvent {
  seq: number;
  kind: 'guardian_awaken' | 'guardian_defeat' | 'discover' | 'temple' | 'lost_temple';
  /** Player index, or -1 for the solo rival. */
  player: number;
  siteIdx?: number;
  level?: 1 | 2;
  guardianId?: string;
  /** The discovered site tile, and the idols that lay there. */
  tile?: string;
  idols?: IdolType[];
  /** Points of a temple tile, or for reaching the Lost Temple. */
  templePoints?: number;
  /** Lost Temple: 0 = the first to arrive. */
  place?: number;
}

export interface ArnakState {
  version: 1;
  /** Absent on games from before the Snake Temple side: those use the Bird Temple. */
  boardSide?: BoardSide;
  seed: number;
  players: PlayerState[];
  round: number;
  startPlayer: number;
  turn: TurnState;
  board: BoardState;
  pending: Pending | null;
  queue: Effect[];
  rival: RivalState | null;
  /** Rival takes its turn when it is "rival's turn" in solo games. */
  rivalTurn: boolean;
  log: LogEntry[];
  /** Counts the turns, for the log. */
  turnNo?: number;
  roundNote?: RoundNote;
  uidCounter: number;
  rng: number;
  gameOver: boolean;
  finalScores: ScoreBreakdown[] | null;
  rivalScore: ScoreBreakdown | null;
  winners: number[];
  lastEvent: string | null;
  cutsceneSeq?: number;
  lastCutscene?: ArnakCutsceneEvent | null;
}

export interface ScoreBreakdown {
  research: number;
  temple: number;
  idols: number;
  guardians: number;
  cards: number;
  fear: number;
  total: number;
}

export interface PaymentSpec {
  cards: string[];
  coinPlanes: number;
  pool: number[];
  /** Card used up to pay a guardian's "use up a card" cost. */
  useUp?: string;
}

export type ArnakAction =
  | { t: 'dig'; site: number; space: number; pay: PaymentSpec }
  | { t: 'discover'; site: number; pay: PaymentSpec }
  | { t: 'overcome'; site: number; pay: PaymentSpec }
  | { t: 'buy'; slot: number }
  | { t: 'playCard'; uid: string; alt?: boolean }
  | { t: 'research'; token: ResearchToken; dest: ResearchSpaceId }
  | { t: 'templeTile'; stack: number }
  | { t: 'assistant'; index: number; option?: number }
  | { t: 'idol'; option: number }
  | { t: 'boon'; index: number }
  | { t: 'pass' }
  | { t: 'endTurn' }
  /** The computer takes over a seat whose person is away, or gives it back. Allowed at any time. */
  | { t: 'standIn'; player: number; on: boolean }
  /** Somebody comes late and goes on for a computer player. */
  | { t: 'takeOver'; player: number; name: string }
  | { t: 'answer'; value: AnswerValue };

export type AnswerValue =
  | { kind: 'option'; index: number }
  | { kind: 'skip' }
  | { kind: 'card'; uid: string }
  | { kind: 'fearTile' }
  | { kind: 'cards'; uids: string[] }
  | { kind: 'site'; site: number; space?: number; pay?: PaymentSpec }
  | { kind: 'buy'; slot: number | 'top' }
  | { kind: 'research'; token: ResearchToken; dest: ResearchSpaceId; discount?: number }
  | { kind: 'temple'; stack: number; discount?: number }
  | { kind: 'assistant'; index: number }
  | { kind: 'bonus'; index: number }
  | { kind: 'pay'; pay: PaymentSpec }
  | { kind: 'relocate'; fromSite: number; fromSpace: number; toSite: number; toSpace: number }
  | { kind: 'moveGuardian'; fromSite: number; toSite: number };
