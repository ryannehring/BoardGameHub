export type RoleId = 'working' | 'middle' | 'capitalist' | 'state';

/** The classes with cubes in the voting bag. */
export type CivicRole = 'working' | 'middle' | 'capitalist';

export type PolicyId =
  | 'fiscal'
  | 'labor'
  | 'taxation'
  | 'healthcare'
  | 'education'
  | 'foreignTrade'
  | 'immigration';

export type PolicySection = 'A' | 'B' | 'C';

export type Industry = 'agriculture' | 'luxury' | 'healthcare' | 'education' | 'media';

export type WorkerSkill = Industry | 'unskilled';

export type GoodType = 'food' | 'luxury' | 'health' | 'education' | 'influence';

export type MarketGoodType = 'food' | 'luxury' | 'health' | 'education';

export type WageLevel = 1 | 2 | 3;

export type RoundPhase = 'action' | 'production' | 'elections' | 'scoring' | 'game_over';

export interface WorkerToken {
  id: string;
  owner: 'working' | 'middle';
  skill: WorkerSkill;
  committed: boolean;
}

export interface CompanyDef {
  id: string;
  name: string;
  ownerType: 'capitalist' | 'middle' | 'state' | 'working';
  industry: Industry;
  cost: number;
  produces: GoodType;
  baseOutput: number;
  /** Bonus output if a Machinery token is attached (Capitalist companies) */
  machineryBonus?: number;
  /** Automated Capitalist companies operate with 0 workers! */
  automated?: boolean;
  /** Worker slots required to operate (for Capitalist / State / Working Coop) */
  slots: WorkerSkill[];
  /** For Middle Class companies: requires Middle Class slots, plus optional Working Class bonus slot */
  middleBonusWcSkill?: WorkerSkill;
  middleBonusOutput?: number;
  /** Wages [L1, L2, L3] paid to ALL workers on the company combined */
  wages: [number, number, number];
  /** Local WebP image path */
  image: string;
  /** Whether this is a starting company */
  starter?: 'all' | '2p' | '3p4p';
}

export interface CompanyInstance {
  uid: string;
  defId: string;
  name: string;
  owner: RoleId;
  industry: Industry;
  cost: number;
  produces: GoodType;
  baseOutput: number;
  machineryBonus: number;
  automated: boolean;
  slots: WorkerSkill[];
  middleBonusWcSkill?: WorkerSkill;
  middleBonusOutput?: number;
  wages: [number, number, number];
  wageLevel: WageLevel;
  workers: WorkerToken[];
  /** Optional Working Class bonus worker on a Middle Class company */
  bonusWorker: WorkerToken | null;
  strike: boolean;
  machinery: boolean;
  active: boolean;
  image: string;
}

export interface HegemonyCardEffect {
  kind:
    | 'gain_money'
    | 'gain_influence'
    | 'gain_vp'
    | 'gain_good'
    | 'gain_prosperity'
    | 'gain_legitimacy'
    | 'add_voting_cubes'
    | 'spawn_worker'
    | 'upgrade_worker'
    | 'propose_bill_free'
    | 'install_machinery'
    | 'build_coop_farm'
    | 'tax_subsidy'
    | 'public_investment'
    | 'strike_wave'
    | 'market_boom'
    | 'lobby_push';
  amount?: number;
  good?: GoodType;
  industry?: Industry;
  targetRole?: RoleId;
  policyId?: PolicyId;
  policySection?: PolicySection;
  costMoney?: number;
  costInfluence?: number;
}

export interface HegemonyCard {
  id: string;
  role: RoleId;
  title: string;
  effectText: string;
  effects: HegemonyCardEffect[];
}

export interface ExportCard {
  id: string;
  offers: Record<MarketGoodType, { qty: number; payout: number }>;
}

export interface BusinessDealCard {
  id: string;
  name: string;
  cost: number;
  goods: Partial<Record<MarketGoodType, number>>;
  tariff: number;
}

export interface StateEventCard {
  id: string;
  title: string;
  description: string;
  actionCostMoney: number;
  actionCostGood?: { good: MarketGoodType; qty: number };
  rewardVp: number;
  rewardLegitimacy: Partial<Record<CivicRole, number>>;
  penaltyLegitimacy: Partial<Record<CivicRole, number>>;
  penaltyMoney?: number;
}

export interface PoliticalAgendaCard {
  id: string;
  title: string;
  targets: Partial<Record<PolicyId, PolicySection>>;
}

export interface ImmigrationCard {
  id: string;
  workingSkill: WorkerSkill;
  middleSkill: WorkerSkill;
}

export interface GoodsInventory {
  food: number;
  luxury: number;
  health: number;
  education: number;
  influence: number;
}

export interface GoodsPrices {
  food: 9 | 12 | 15;
  luxury: 5 | 8 | 10;
  health: 5 | 8 | 10;
  education: 5 | 8 | 10;
}

export interface HegemonyPlayer {
  id: RoleId;
  name: string;
  isAi: boolean;
  /** The computer plays for a person whose device is gone. */
  standIn?: boolean;
  vp: number;
  /** Cash on hand (Working Income / Middle Income / Capitalist Capital / State Treasury) */
  money: number;
  /** Capitalist only: current round Revenue (taxed before moving to Capital) */
  revenue: number;
  /** Working & Middle Class Prosperity track index (0..10) */
  prosperity: number;
  /** Capitalist Wealth Track highest space reached (0..15) */
  wealthTrackPos: number;
  /** State Legitimacy (1..10) for each social class */
  legitimacy: Record<CivicRole, number>;
  /** Working Class Trade Unions formed by industry */
  unions: Industry[];
  /** Number of active 50₻ Loans */
  loans: number;
  /** Number of extra storage upgrades purchased (Capitalist) */
  extraStorage: Partial<Record<MarketGoodType, number>>;
  /** Resources in storage / personal pool */
  goods: GoodsInventory;
  /** Selling prices for Capitalist & Middle Class */
  prices: GoodsPrices;
  /** Action cards in hand */
  hand: HegemonyCard[];
  deck: HegemonyCard[];
  discard: HegemonyCard[];
  /** Remaining Bill markers (starts at 3) */
  billMarkers: number;
  /** Whether the player already used their 1 Free Action on this turn */
  usedFreeActionThisTurn: boolean;
  /** Number of Voting cubes remaining in personal reserve */
  votingCubesReserve: number;
}

export interface ProposedBill {
  policyId: PolicyId;
  target: PolicySection;
  proposer: RoleId;
}

export interface ElectionState {
  policyId: PolicyId;
  fromSection: PolicySection;
  targetSection: PolicySection;
  proposer: RoleId;
  /** Each player's stance on this bill */
  stances: Record<RoleId, 'favor' | 'against'>;
  /** 5 cubes drawn from the voting bag */
  drawnCubes: CivicRole[];
  /** Additional Influence spent by players during this election */
  influenceBids: Partial<Record<RoleId, number>>;
  /** Players who have confirmed their Influence bid */
  confirmedRoles: RoleId[];
  /** Whether this was triggered as an Immediate Vote during Action Phase */
  immediate: boolean;
}

/** What a vote came to. */
export interface VoteResult {
  policyId: PolicyId;
  from: PolicySection;
  to: PolicySection;
  cubes: CivicRole[];
  stances: Record<RoleId, 'favor' | 'against'>;
  influence: Partial<Record<RoleId, number>>;
  favor: number;
  against: number;
  passed: boolean;
  /** Only after a tie: whether the one who proposed it paid 1 Influence to win it. */
  tie?: 'won' | 'lost';
  points: Partial<Record<RoleId, number>>;
}

/** The end of a round in numbers, for one class. */
export interface ClassLedger {
  /** All the money of the class; for the Capitalists income and savings together. */
  before: number;
  after: number;
  wagesIn: number;
  wagesOut: number;
  /** Food the class sold to others, and what it paid for its own. */
  foodSold: number;
  foodBought: number;
  /** Taxes the class paid; for the State what came in. */
  taxes: number;
  /** New loans of 50 each. */
  loans: number;
  /** Influence from trade unions. */
  unions: number;
  eaten: number;
  fromStore: number;
  goods: Array<{ good: GoodType; made: number; lost: number }>;
  /** Companies that made nothing. */
  onStrike: string[];
  noWorkers: string[];
}

/** The points of one class at the end of a round, with what they came from. */
export interface ClassScore {
  gained: number;
  total: number;
  unions?: number;
  shops?: number;
  prosperity?: number;
  prosperityUp?: boolean;
  saved?: number;
  step?: number;
  newSteps?: number;
  trust?: Record<CivicRole, number>;
  missedEvents?: string[];
  agendaPoints?: number;
}

/**
 * Something the whole table should see. In `text`, `{working}` stands for whoever leads that class and
 * `{working's}` for what is theirs, so that every device can say "you" and "your".
 */
export interface HegemonyCutsceneEvent {
  seq: number;
  kind: 'election' | 'strike' | 'demonstration' | 'union' | 'crisis' | 'production' | 'scoring';
  role: RoleId;
  round: number;
  summary: string;
  companies?: Array<{ name: string; image: string }>;
  industry?: Industry;
  vote?: VoteResult;
  ledger?: Partial<Record<RoleId, ClassLedger>>;
  scores?: Partial<Record<RoleId, ClassScore>>;
}

/** One line of the story of the match. `text` uses the same `{working}` as a scene does. */
export interface LogEntry {
  id: number;
  round: number;
  /** Whose move it was; null for what nobody did by choice, such as a loan or the result of a vote. */
  role: RoleId | null;
  text: string;
}

export interface HegemonyState {
  seed: number;
  rngState: number;
  nextWorkerSeq?: number;
  playerCount: 2 | 3 | 4;
  round: number; // 1..5
  phase: RoundPhase;
  /** 1..5 within the Action Phase */
  actionTurn: number;
  /** Active role index within `turnOrder` */
  activeRoleIndex: number;
  /** The main action of this turn is done, and the free action is still open. */
  mainDone?: boolean;
  turnOrder: RoleId[];
  players: Record<RoleId, HegemonyPlayer>;
  /** Active policies (1..7) */
  policies: Record<PolicyId, PolicySection>;
  /** All companies on the board (Private Capitalist, Private Middle, Public State, Working Coop) */
  companies: CompanyInstance[];
  /** Market decks & face-up displays */
  capitalistMarket: CompanyDef[];
  capitalistCompanyDeck: CompanyDef[];
  middleMarket: CompanyDef[];
  middleCompanyDeck: CompanyDef[];
  /** Unemployed workers waiting on the main board */
  unemployedWorkers: WorkerToken[];
  /** Public Services stock on the main board (Health, Education, Influence) */
  publicServices: {
    health: number;
    education: number;
    influence: number;
  };
  /** State treasury when State is automated (2P / 3P) */
  automatedStateTreasury: number;
  /** Demonstration active in Unemployed Workers area */
  demonstrationActive: boolean;
  /** Current Foreign Market Export offer */
  exportCard: ExportCard;
  exportDeck: ExportCard[];
  /** Face-up Business Deals (0/1/2 based on Foreign Trade policy) */
  businessDeals: BusinessDealCard[];
  businessDealDeck: BusinessDealCard[];
  /** Immigration deck */
  immigrationDeck: ImmigrationCard[];
  /** State Events (4P) */
  stateEvents: StateEventCard[];
  stateEventDeck: StateEventCard[];
  /** State Political Agenda (4P) */
  stateAgenda: PoliticalAgendaCard | null;
  stateAgendaDeck: PoliticalAgendaCard[];
  /** Shared Voting Bag */
  votingBag: {
    working: number;
    middle: number;
    capitalist: number;
  };
  /** Proposed bills waiting for Elections Phase */
  proposedBills: ProposedBill[];
  /** Active interactive Election (immediate or Elections Phase) */
  activeElection: ElectionState | null;
  /** The story of the match, newest first. Older matches have plain strings. */
  log: Array<string | LogEntry>;
  cutsceneSeq?: number;
  /** The latest scenes, oldest first, so that two in a row are both seen. */
  cutscenes?: HegemonyCutsceneEvent[];
  winnerRole: RoleId | null;
  finalBreakdown: Record<RoleId, FinalPoints> | null;
}

export interface FinalPoints {
  baseVp: number;
  policyVp: number;
  /** Goods and money left over, together and one by one. */
  assetVp: number;
  goodsVp?: number;
  moneyVp?: number;
  loanPenalty: number;
  total: number;
}

export type BuySource = 'capitalist' | 'middle' | 'public' | 'foreign';

export type BasicActionPayload =
  | { kind: 'propose_bill'; policyId: PolicyId; target: PolicySection; immediateVote?: boolean }
  | { kind: 'assign_workers'; assignments: Array<{ workerId: string; companyUid: string; asBonus?: boolean }> }
  | { kind: 'form_union'; industry: Industry }
  | {
      kind: 'buy_goods';
      good: MarketGoodType;
      source: BuySource;
      qty: number;
      /** The same good from another seller. */
      second?: { source: BuySource; qty: number };
    }
  | { kind: 'strike'; companyUid: string; secondUid?: string }
  | { kind: 'demonstration' }
  | { kind: 'political_pressure' }
  | { kind: 'build_company'; defId: string }
  | { kind: 'sell_company'; companyUid: string }
  | { kind: 'export_goods'; good: MarketGoodType; more?: MarketGoodType[] }
  | { kind: 'business_deal'; dealId: string }
  | { kind: 'lobby' }
  | { kind: 'extra_shift'; companyUid: string }
  | { kind: 'state_event'; eventId: string }
  | { kind: 'meet_mps'; targetRole: CivicRole }
  | { kind: 'extra_tax' }
  | { kind: 'campaign' };

export type FreeActionPayload =
  | { kind: 'use_healthcare' }
  | { kind: 'use_education'; workerId: string; targetSkill: Industry }
  | { kind: 'use_luxury' }
  | { kind: 'adjust_price'; good: MarketGoodType; price: number }
  | { kind: 'adjust_wage'; companyUid: string; wageLevel: WageLevel }
  | { kind: 'give_bonus'; companyUid: string }
  | { kind: 'buy_storage'; good: MarketGoodType }
  | { kind: 'pay_off_loan' };
