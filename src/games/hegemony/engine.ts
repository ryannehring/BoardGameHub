import { stepMulberry32 } from '../../hub/random';
import { distinctNames } from '../../hub/words';
import {
  BUSINESS_DEAL_DECK_BASE,
  CAPITALIST_DECK_BASE,
  CAPITALIST_MARKET_COMPANIES,
  CAPITALIST_STARTER_COMPANIES,
  capitalToWealthLevel,
  CLASSES_IN_PLAY,
  computeTaxMultiplier,
  COOP_FARM_DEF,
  ENDGAME_POLICY_VP_EXTREME,
  ENDGAME_POLICY_VP_MIDDLE,
  EXPORT_DECK_BASE,
  getBusinessDealSlots,
  getCorporateTax,
  getForeignImportPrice,
  getMinWageLevel,
  getPublicSectorLimit,
  getPublicServicePrice,
  getStateLoanLimit,
  IMMIGRATION_DECK_BASE,
  INCOME_TAX_TABLE,
  MIDDLE_DECK_BASE,
  MIDDLE_MARKET_COMPANIES,
  MIDDLE_PROSPERITY_VP,
  MIDDLE_STARTER_COMPANIES,
  POLICY_ORDER,
  POLITICAL_AGENDA_DECK_BASE,
  PUBLIC_SECTOR_COMPANIES_2P,
  PUBLIC_SECTOR_COMPANIES_3P4P,
  ROLE_META,
  STARTING_POLICIES,
  STATE_DECK_BASE,
  STATE_EVENT_DECK_BASE,
  WORKING_DECK_BASE,
  WORKING_PROSPERITY_VP,
  workersToPopulation,
} from './data';
import {
  CLASS_NAME,
  GOOD_WORD,
  lawChange,
  lawName,
  ledgerParts,
  listed,
  money,
  outputOf,
  plural,
  points,
  signed,
  SKILL_WORD,
  upper,
  WAGE_WORD,
} from './words';
import type {
  BasicActionPayload,
  BuySource,
  CivicRole,
  ClassLedger,
  ClassScore,
  CompanyDef,
  CompanyInstance,
  ElectionState,
  FreeActionPayload,
  GoodType,
  HegemonyCard,
  HegemonyCutsceneEvent,
  HegemonyPlayer,
  HegemonyState,
  Industry,
  MarketGoodType,
  PolicyId,
  PolicySection,
  RoleId,
  VoteResult,
  WorkerSkill,
  WorkerToken,
} from './types';

// ============================================================================
// DETERMINISTIC RNG HELPERS (stored cleanly in HegemonyState.rngState)
// ============================================================================

function nextRand(state: HegemonyState): number {
  const step = stepMulberry32(state.rngState);
  state.rngState = step.state;
  return step.value;
}

function shuffleWithState<T>(state: HegemonyState, items: readonly T[]): T[] {
  const arr = items.map((x) => x);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(nextRand(state) * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function cloneState(state: HegemonyState): HegemonyState {
  return structuredClone(state);
}

function makeWorker(
  state: HegemonyState,
  owner: 'working' | 'middle',
  skill: WorkerSkill,
  idHint?: string
): WorkerToken {
  if (idHint) {
    return {
      id: idHint,
      owner,
      skill,
      committed: false,
    };
  }
  const seq =
    state.nextWorkerSeq ??
    getTotalWorkersForClass(state, 'working') + getTotalWorkersForClass(state, 'middle') + 1;
  state.nextWorkerSeq = seq + 1;
  return {
    id: `${owner[0]}w_r${state.round}_${seq}`,
    owner,
    skill,
    committed: false,
  };
}

function instantiateCompany(def: CompanyDef, uid: string, active = true): CompanyInstance {
  return {
    uid,
    defId: def.id,
    name: def.name,
    owner: def.ownerType,
    industry: def.industry,
    cost: def.cost,
    produces: def.produces,
    baseOutput: def.baseOutput,
    machineryBonus: def.machineryBonus ?? 0,
    automated: Boolean(def.automated),
    slots: [...def.slots],
    middleBonusWcSkill: def.middleBonusWcSkill,
    middleBonusOutput: def.middleBonusOutput,
    wages: [...def.wages] as [number, number, number],
    wageLevel: 2,
    workers: [],
    bonusWorker: null,
    strike: false,
    machinery: false,
    active,
    image: def.image,
  };
}

// ============================================================================
// DERIVED METRIC HELPERS
// ============================================================================

export function getActiveRole(state: HegemonyState): RoleId {
  return state.turnOrder[state.activeRoleIndex] ?? state.turnOrder[0];
}

export function getTotalWorkersForClass(state: HegemonyState, role: 'working' | 'middle'): number {
  let count = state.unemployedWorkers.filter((w) => w.owner === role).length;
  for (const c of state.companies) {
    count += c.workers.filter((w) => w.owner === role).length;
    if (c.bonusWorker && c.bonusWorker.owner === role) count += 1;
  }
  return count;
}

export function getPopulation(state: HegemonyState, role: 'working' | 'middle'): number {
  return workersToPopulation(getTotalWorkersForClass(state, role));
}

export function isCompanyOperational(company: CompanyInstance): boolean {
  if (!company.active || company.strike) return false;
  if (company.automated) return true;
  return company.workers.length >= company.slots.length;
}

export function getStorageCap(player: HegemonyPlayer, good: MarketGoodType): number {
  if (player.id === 'capitalist') {
    const base = good === 'food' ? 8 : 12;
    return base + (player.extraStorage[good] ?? 0) * 8;
  }
  if (player.id === 'middle') return 8;
  return 99;
}

export function getStateTreasury(state: HegemonyState): number {
  return state.playerCount === 4 ? state.players.state.money : state.automatedStateTreasury;
}

function addStateTreasury(state: HegemonyState, amount: number): void {
  if (state.playerCount === 4) {
    state.players.state.money += amount;
  } else {
    state.automatedStateTreasury += amount;
  }
}

export function getAdjacentSections(section: PolicySection): PolicySection[] {
  if (section === 'A') return ['B'];
  if (section === 'C') return ['B'];
  return ['A', 'C'];
}

export function canWorkerFillSlot(worker: WorkerToken, required: WorkerSkill): boolean {
  if (required === 'unskilled') return true;
  return worker.skill === required;
}

export function getOpenSlotForWorker(company: CompanyInstance, worker: WorkerToken): { open: boolean; asBonus: boolean } {
  if (!company.active || company.automated) return { open: false, asBonus: false };
  // Middle Class company: core slots are Middle Class only; optional bonus slot is Working Class only
  if (company.owner === 'middle') {
    if (worker.owner === 'middle') {
      if (company.workers.length >= company.slots.length) return { open: false, asBonus: false };
      const filledSkills = [...company.workers.map((w) => w.skill)];
      // Check remaining required slots
      const remaining = [...company.slots];
      for (const fs of filledSkills) {
        const exact = remaining.indexOf(fs);
        if (exact >= 0) remaining.splice(exact, 1);
        else {
          const unsk = remaining.indexOf('unskilled');
          if (unsk >= 0) remaining.splice(unsk, 1);
        }
      }
      return { open: remaining.some((req) => canWorkerFillSlot(worker, req)), asBonus: false };
    }
    if (worker.owner === 'working' && company.middleBonusWcSkill && !company.bonusWorker) {
      return { open: canWorkerFillSlot(worker, company.middleBonusWcSkill), asBonus: true };
    }
    return { open: false, asBonus: false };
  }

  // Cooperative Farm: Working Class only
  if (company.owner === 'working' && worker.owner !== 'working') {
    return { open: false, asBonus: false };
  }

  // Capitalist & Public companies: accept Working or Middle Class workers
  if (company.workers.length >= company.slots.length) return { open: false, asBonus: false };
  const remaining = [...company.slots];
  for (const existing of company.workers) {
    const exact = remaining.indexOf(existing.skill);
    if (exact >= 0) remaining.splice(exact, 1);
    else {
      const unsk = remaining.indexOf('unskilled');
      if (unsk >= 0) remaining.splice(unsk, 1);
    }
  }
  return { open: remaining.some((req) => canWorkerFillSlot(worker, req)), asBonus: false };
}

export function getWorkersInIndustry(state: HegemonyState, role: 'working' | 'middle', industry: Industry): number {
  let count = 0;
  for (const c of state.companies) {
    if (c.industry !== industry || !c.active) continue;
    count += c.workers.filter((w) => w.owner === role).length;
    if (c.bonusWorker && c.bonusWorker.owner === role) count += 1;
  }
  return count;
}

export function canFormUnion(state: HegemonyState, industry: Industry): boolean {
  const wc = state.players.working;
  if (wc.unions.includes(industry)) return false;
  return getWorkersInIndustry(state, 'working', industry) >= 4;
}

/** Companies the Working Class can stop with a strike: never its own, and nobody walks out on high wages. */
export function canStrike(co: CompanyInstance): boolean {
  return (
    co.active &&
    !co.strike &&
    !co.automated &&
    co.owner !== 'working' &&
    co.wageLevel <= 2 &&
    co.workers.some((w) => w.owner === 'working' && !w.committed)
  );
}

export const takesMachine = (co: CompanyInstance): boolean =>
  co.owner === 'capitalist' && co.active && !co.machinery && co.machineryBonus > 0;

/** The unemployed workers who start in a new company at once. A job for anybody goes to an unskilled worker first. */
export function firstStaff(state: HegemonyState, def: CompanyDef): { workers: WorkerToken[]; bonus: WorkerToken | null } {
  const pool = [...state.unemployedWorkers];
  const hire = (skill: WorkerSkill, from: ReadonlyArray<WorkerToken['owner']>): WorkerToken | null => {
    const ours = (w: WorkerToken) => from.includes(w.owner);
    let at = pool.findIndex((w) => ours(w) && w.skill === skill);
    if (at < 0) at = pool.findIndex((w) => ours(w) && canWorkerFillSlot(w, skill));
    return at < 0 ? null : pool.splice(at, 1)[0];
  };
  const owners: WorkerToken['owner'][] =
    def.ownerType === 'middle' || def.ownerType === 'working' ? [def.ownerType] : ['working', 'middle'];
  const workers = def.automated ? [] : def.slots.map((s) => hire(s, owners)).filter((w) => w !== null);
  return { workers, bonus: def.middleBonusWcSkill ? hire(def.middleBonusWcSkill, ['working']) : null };
}

/** Whether this class could still take a free action this turn. */
export function canTakeFreeAction(state: HegemonyState, role: RoleId): boolean {
  const p = state.players[role];
  if (p.usedFreeActionThisTurn) return false;
  if (p.loans > 0 && p.money + p.revenue >= 50) return true;
  if (role === 'capitalist' || role === 'middle') return true; // a price can always be changed
  if (role === 'state') {
    return (
      getMinWageLevel(state.policies) < 3 &&
      state.companies.some((c) => c.owner === 'state' && c.active && !c.automated)
    );
  }
  const pop = getPopulation(state, role);
  return (
    p.goods.health >= pop ||
    p.goods.luxury >= pop ||
    (p.goods.education >= pop && state.unemployedWorkers.some((w) => w.owner === role && w.skill === 'unskilled'))
  );
}

// ============================================================================
// INTERNAL MUTATION HELPERS
// ============================================================================

/** One line of the story. `{working}` becomes a name, or "you" on that player's own device (see fillNames). */
function pushLog(state: HegemonyState, role: RoleId | null, text: string): void {
  const newest = state.log[0];
  state.log.unshift({ id: typeof newest === 'object' ? newest.id + 1 : 1, round: state.round, role, text });
  if (state.log.length > 100) state.log.length = 100;
}

/** Keeps the latest scenes, and the newest production and scoring pages so that they can be opened again. */
function pushScene(state: HegemonyState, scene: Omit<HegemonyCutsceneEvent, 'seq' | 'round'>): void {
  state.cutsceneSeq = (state.cutsceneSeq ?? 0) + 1;
  const all = [...(state.cutscenes ?? []), { ...scene, seq: state.cutsceneSeq, round: state.round }];
  const newest = (kind: HegemonyCutsceneEvent['kind']) => all.filter((e) => e.kind === kind).pop();
  const pages = [newest('production'), newest('scoring')];
  state.cutscenes = all.filter((e, i) => i >= all.length - 10 || pages.includes(e));
}

function gainProsperity(state: HegemonyState, role: 'working' | 'middle', delta: number): number {
  const p = state.players[role];
  let gainedVp = 0;
  const track = role === 'working' ? WORKING_PROSPERITY_VP : MIDDLE_PROSPERITY_VP;
  for (let i = 0; i < delta; i++) {
    if (p.prosperity < 10) {
      p.prosperity += 1;
      const pts = track[p.prosperity];
      p.vp += pts;
      gainedVp += pts;
    } else {
      // At max prosperity, still earn top track VP
      const pts = track[10];
      p.vp += pts;
      gainedVp += pts;
    }
  }
  return gainedVp;
}

function adjustLegitimacy(
  state: HegemonyState,
  target: CivicRole,
  delta: number
): void {
  if (state.playerCount < 4) return;
  const cur = state.players.state.legitimacy[target];
  state.players.state.legitimacy[target] = Math.max(1, Math.min(10, cur + delta));
}

/** Pays what must be paid, with loans if there is no other way. Returns how many loans that took. */
function forcePayMandatory(
  state: HegemonyState,
  role: RoleId,
  amount: number,
  recipient: RoleId | 'supply' | 'state_treasury'
): number {
  if (amount <= 0) return 0;
  const p = state.players[role];
  const loansBefore = p.loans;
  let owed = amount;

  if (role === 'capitalist') {
    // Capitalist pays from Revenue first, then Capital, then takes 50₻ Loan into Capital
    const fromRev = Math.min(p.revenue, owed);
    p.revenue -= fromRev;
    owed -= fromRev;
    while (p.money < owed) {
      p.loans += 1;
      p.money += 50;
      pushLog(state, null, `{${role}} ran out of money and took a loan of 50. It costs 5 each round.`);
    }
    p.money -= owed;
  } else if (role === 'state' && state.playerCount < 4) {
    state.automatedStateTreasury -= owed;
  } else {
    while (p.money < owed) {
      p.loans += 1;
      p.money += 50;
      pushLog(state, null, `{${role}} ran out of money and took a loan of 50. It costs 5 each round.`);
    }
    p.money -= owed;
  }

  if (recipient === 'state_treasury') {
    addStateTreasury(state, amount);
  } else if (recipient !== 'supply') {
    if (recipient === 'capitalist') {
      state.players.capitalist.revenue += amount;
    } else {
      state.players[recipient].money += amount;
    }
  }
  return p.loans - loansBefore;
}

function spendOptionalMoney(state: HegemonyState, role: RoleId, amount: number): boolean {
  if (amount <= 0) return true;
  const p = state.players[role];
  if (role === 'capitalist') {
    if (p.money + p.revenue < amount) return false;
    const fromCap = Math.min(p.money, amount);
    p.money -= fromCap;
    p.revenue -= amount - fromCap;
    return true;
  }
  if (p.money < amount) return false;
  p.money -= amount;
  return true;
}

function drawCardsForPlayer(state: HegemonyState, role: RoleId, count: number): void {
  const p = state.players[role];
  for (let i = 0; i < count; i++) {
    if (p.deck.length === 0) {
      if (p.discard.length === 0) break;
      p.deck = shuffleWithState(state, p.discard);
      p.discard = [];
    }
    const card = p.deck.shift();
    if (card) p.hand.push(card);
  }
}

/** Returns who came, in words for the story. */
function drawImmigration(state: HegemonyState, count: number, forRoles: ('working' | 'middle')[]): string[] {
  const came: string[] = [];
  for (let i = 0; i < count; i++) {
    const card = state.immigrationDeck.shift();
    if (!card) break;
    state.immigrationDeck.push(card);
    if (forRoles.includes('working')) {
      state.unemployedWorkers.push(makeWorker(state, 'working', card.workingSkill));
      came.push(`1 ${SKILL_WORD[card.workingSkill]} for {working}`);
    }
    if (forRoles.includes('middle') && state.playerCount >= 3) {
      state.unemployedWorkers.push(makeWorker(state, 'middle', card.middleSkill));
      came.push(`1 ${SKILL_WORD[card.middleSkill]} for {middle}`);
    }
  }
  return came;
}

function applyPolicyChangeEffects(state: HegemonyState, policyId: PolicyId): void {
  if (policyId === 'fiscal') {
    const limit = getPublicSectorLimit(state.policies);
    const pubCos = state.companies.filter((c) => c.owner === 'state');
    pubCos.forEach((c, idx) => {
      const shouldBeActive = idx < limit;
      if (c.active && !shouldBeActive) {
        // Closing public company returns workers to unemployed & refunds company cost to State Treasury
        for (const w of c.workers) {
          w.committed = false;
          state.unemployedWorkers.push(w);
        }
        c.workers = [];
        c.strike = false;
        addStateTreasury(state, c.cost);
      }
      c.active = shouldBeActive;
    });
  } else if (policyId === 'labor') {
    const minWage = getMinWageLevel(state.policies);
    for (const c of state.companies) {
      if (!c.automated && c.wageLevel < minWage) {
        c.wageLevel = minWage;
        if (minWage === 3) c.strike = false;
      }
    }
  } else if (policyId === 'foreignTrade') {
    const slots = getBusinessDealSlots(state.policies);
    while (state.businessDeals.length > slots) {
      const removed = state.businessDeals.pop();
      if (removed) state.businessDealDeck.push(removed);
    }
    while (state.businessDeals.length < slots && state.businessDealDeck.length > 0) {
      const next = state.businessDealDeck.shift();
      if (next) state.businessDeals.push(next);
    }
  }
}

/** Too many loans: the lenders take over, and the State starts again with their laws. */
function triggerImfIntervention(state: HegemonyState): void {
  if (state.playerCount < 4) return;
  const st = state.players.state;
  const limit = getStateLoanLimit(state.policies);
  if (st.loans < limit) return;

  // The printed laws of the lenders: 1C, 2C, 3A, 4B, 5C, 6B
  state.policies.fiscal = 'C';
  state.policies.labor = 'C';
  state.policies.taxation = 'A';
  state.policies.healthcare = 'B';
  state.policies.education = 'C';
  state.policies.foreignTrade = 'B';
  applyPolicyChangeEffects(state, 'fiscal');
  applyPolicyChangeEffects(state, 'labor');
  applyPolicyChangeEffects(state, 'foreignTrade');

  // State spends available treasury to settle loans and clears them
  const totalDebt = st.loans * 50;
  const paid = Math.min(st.money, totalDebt);
  st.money -= paid;
  st.loans = 0;

  // Halve all 3 Legitimacy tracks (rounded down, min 1)
  st.legitimacy.working = Math.max(1, Math.floor(st.legitimacy.working / 2));
  st.legitimacy.middle = Math.max(1, Math.floor(st.legitimacy.middle / 2));
  st.legitimacy.capitalist = Math.max(1, Math.floor(st.legitimacy.capitalist / 2));

  const summary = '{state} went broke. The lenders set six laws back, took what money there was, and every class trusts {state} only half as much.';
  pushLog(state, null, summary);
  pushScene(state, { kind: 'crisis', role: 'state', summary });
}

// ============================================================================
// CREATE GAME
// ============================================================================

/** For people without a wish: the State, because the computer is strongest with it, then the classes that are easier to learn. */
const DEAL_FIRST: readonly RoleId[] = ['state', 'working', 'capitalist', 'middle'];

/** Who leads which class, seat by seat: people get what they wished for if they can, and the computers take the rest. */
export function dealClasses(seats: ReadonlyArray<{ isAi: boolean; wish?: RoleId }>): RoleId[] {
  const left = new Set(CLASSES_IN_PLAY[Math.max(2, Math.min(4, seats.length)) as 2 | 3 | 4]);
  const got = seats.map(({ isAi, wish }) => (!isAi && wish && left.delete(wish) ? wish : null));
  const next = (order: readonly RoleId[]) => {
    const role = order.find((r) => left.has(r))!;
    left.delete(role);
    return role;
  };
  seats.forEach(({ isAi }, i) => { if (!isAi) got[i] ??= next(DEAL_FIRST); });
  return got.map((role) => role ?? next(CLASSES_IN_PLAY[4]));
}

export interface CreateHegemonyOptions {
  playerCount: 2 | 3 | 4;
  seats: Partial<Record<RoleId, { name: string; isAi: boolean }>>;
  seed: number;
}

export function createHegemonyGame(opts: CreateHegemonyOptions): HegemonyState {
  const { playerCount, seats, seed } = opts;
  const turnOrder = [...CLASSES_IN_PLAY[playerCount]];

  const makePlayer = (role: RoleId): HegemonyPlayer => {
    const cfg = seats[role] ?? { name: '', isAi: role !== turnOrder[0] };
    return {
      id: role,
      name: cfg.name.trim() || upper(CLASS_NAME[role]),
      isAi: cfg.isAi,
      vp: 0,
      money: role === 'working' ? 30 : role === 'middle' ? 40 : role === 'state' ? 120 : 0,
      revenue: role === 'capitalist' ? 120 : 0,
      prosperity: 0,
      wealthTrackPos: 0,
      legitimacy: { working: 2, middle: 2, capitalist: 2 },
      unions: [],
      loans: 0,
      extraStorage: {},
      goods:
        role === 'capitalist'
          ? { food: 1, luxury: 2, health: 0, education: 2, influence: 1 }
          : role === 'middle'
          ? { food: 1, luxury: 0, health: 1, education: 0, influence: 1 }
          : { food: 0, luxury: 0, health: 0, education: 0, influence: 1 },
      prices: { food: 12, luxury: 8, health: 8, education: 8 },
      hand: [],
      deck: [],
      discard: [],
      billMarkers: 3,
      usedFreeActionThisTurn: false,
      votingCubesReserve: 14,
    };
  };

  const state: HegemonyState = {
    seed,
    rngState: seed >>> 0,
    nextWorkerSeq: 1,
    playerCount,
    round: 1,
    phase: 'action',
    actionTurn: 1,
    activeRoleIndex: 0,
    turnOrder,
    players: {
      working: makePlayer('working'),
      middle: makePlayer('middle'),
      capitalist: makePlayer('capitalist'),
      state: makePlayer('state'),
    },
    policies: { ...STARTING_POLICIES },
    companies: [],
    capitalistMarket: [],
    capitalistCompanyDeck: [],
    middleMarket: [],
    middleCompanyDeck: [],
    unemployedWorkers: [],
    publicServices:
      playerCount === 2
        ? { health: 5, education: 5, influence: 3 }
        : { health: 6, education: 6, influence: 4 },
    automatedStateTreasury: 120,
    demonstrationActive: false,
    exportCard: EXPORT_DECK_BASE[0],
    exportDeck: [],
    businessDeals: [],
    businessDealDeck: [],
    immigrationDeck: [],
    stateEvents: [],
    stateEventDeck: [],
    stateAgenda: null,
    stateAgendaDeck: [],
    votingBag: { working: 8, middle: 8, capitalist: 8 },
    proposedBills: [],
    activeElection: null,
    log: [],
    winnerRole: null,
    finalBreakdown: null,
  };

  distinctNames(turnOrder.map((r) => state.players[r].name)).forEach((name, i) => {
    state.players[turnOrder[i]].name = name;
  });

  // Shuffle decks
  state.players.working.deck = shuffleWithState(state, WORKING_DECK_BASE);
  state.players.middle.deck = shuffleWithState(state, MIDDLE_DECK_BASE);
  state.players.capitalist.deck = shuffleWithState(state, CAPITALIST_DECK_BASE);
  state.players.state.deck = shuffleWithState(state, STATE_DECK_BASE);

  state.capitalistCompanyDeck = shuffleWithState(state, CAPITALIST_MARKET_COMPANIES);
  state.capitalistMarket = state.capitalistCompanyDeck.splice(0, 4);

  state.middleCompanyDeck = shuffleWithState(state, MIDDLE_MARKET_COMPANIES);
  state.middleMarket = state.middleCompanyDeck.splice(0, 3);

  const exportsShuffled = shuffleWithState(state, EXPORT_DECK_BASE);
  state.exportCard = exportsShuffled.shift()!;
  state.exportDeck = exportsShuffled;

  state.businessDealDeck = shuffleWithState(state, BUSINESS_DEAL_DECK_BASE);
  state.businessDeals = state.businessDealDeck.splice(0, getBusinessDealSlots(state.policies));

  state.immigrationDeck = shuffleWithState(state, IMMIGRATION_DECK_BASE);

  if (playerCount === 4) {
    state.stateEventDeck = shuffleWithState(state, STATE_EVENT_DECK_BASE);
    state.stateEvents = state.stateEventDeck.splice(0, 2);
    state.stateAgendaDeck = shuffleWithState(state, POLITICAL_AGENDA_DECK_BASE);
    state.stateAgenda = state.stateAgendaDeck.shift() ?? null;
  }

  // Instantiate starting companies
  const capStarters = CAPITALIST_STARTER_COMPANIES.map((def, i) => instantiateCompany(def, `c_start_${i}`, true));
  const midStarters =
    playerCount >= 3
      ? MIDDLE_STARTER_COMPANIES.map((def, i) => instantiateCompany(def, `m_start_${i}`, true))
      : [];
  const pubDefs = playerCount === 2 ? PUBLIC_SECTOR_COMPANIES_2P : PUBLIC_SECTOR_COMPANIES_3P4P;
  const pubLimit = getPublicSectorLimit(state.policies); // 3 at starting 1C
  const pubCompanies = pubDefs.map((def, i) => instantiateCompany(def, `p_pub_${i}`, i < pubLimit));

  state.companies = [...capStarters, ...midStarters, ...pubCompanies];

  // Official Starting Worker placements (10 workers per active worker class -> Pop 3!)
  const findCo = (defId: string) => state.companies.find((c) => c.defId === defId)!;
  if (playerCount === 2) {
    findCo('cap_start_supermarket').workers.push(
      makeWorker(state, 'working', 'agriculture', 'wc_s1'),
      makeWorker(state, 'working', 'unskilled', 'wc_s2')
    );
    findCo('cap_start_mall').workers.push(
      makeWorker(state, 'working', 'luxury', 'wc_s3'),
      makeWorker(state, 'working', 'unskilled', 'wc_s4')
    );
    findCo('pub_hosp_1').workers.push(
      makeWorker(state, 'working', 'healthcare', 'wc_s5'),
      makeWorker(state, 'working', 'unskilled', 'wc_s6')
    );
    findCo('pub_univ_1').workers.push(
      makeWorker(state, 'working', 'education', 'wc_s7'),
      makeWorker(state, 'working', 'unskilled', 'wc_s8')
    );
    state.unemployedWorkers.push(makeWorker(state, 'working', 'unskilled', 'wc_u1'));
    drawImmigration(state, 1, ['working']);
  } else {
    // 3P or 4P Official Setup
    findCo('cap_start_supermarket').workers.push(
      makeWorker(state, 'working', 'agriculture', 'wc_s1'),
      makeWorker(state, 'working', 'unskilled', 'wc_s2')
    );
    findCo('cap_start_college').workers.push(
      makeWorker(state, 'working', 'education', 'wc_s3'),
      makeWorker(state, 'working', 'unskilled', 'wc_s4')
    );
    findCo('pub_univ_hosp_1').workers.push(
      makeWorker(state, 'working', 'healthcare', 'wc_s5'),
      makeWorker(state, 'working', 'unskilled', 'wc_s6'),
      makeWorker(state, 'working', 'unskilled', 'wc_s7')
    );
    state.unemployedWorkers.push(makeWorker(state, 'working', 'unskilled', 'wc_u1'));
    drawImmigration(state, 2, ['working']);

    // Middle Class starters
    findCo('pub_tech_univ_1').workers.push(
      makeWorker(state, 'middle', 'education', 'mc_s1'),
      makeWorker(state, 'middle', 'unskilled', 'mc_s2'),
      makeWorker(state, 'middle', 'unskilled', 'mc_s3')
    );
    findCo('cap_start_mall').workers.push(
      makeWorker(state, 'middle', 'luxury', 'mc_s4'),
      makeWorker(state, 'middle', 'unskilled', 'mc_s5')
    );
    findCo('mid_start_conv_store').workers.push(makeWorker(state, 'middle', 'agriculture', 'mc_s6'));
    findCo('mid_start_doctors').workers.push(makeWorker(state, 'middle', 'healthcare', 'mc_s7'));
    state.unemployedWorkers.push(makeWorker(state, 'middle', 'luxury', 'mc_u1'));
    drawImmigration(state, 2, ['middle']);
  }

  // Draw 7 Action Cards for each active role
  for (const r of turnOrder) {
    drawCardsForPlayer(state, r, 7);
  }

  const computers = turnOrder.filter((r) => state.players[r].isAi);
  const leads = turnOrder.filter((r) => !state.players[r].isAi).map((r) => `{${r}}: ${CLASS_NAME[r]}.`);
  if (computers.length) leads.push(`The computer: ${listed(computers.map((r) => CLASS_NAME[r]))}.`);
  pushLog(state, null, `The game starts. ${leads.join(' ')}`);
  return state;
}

// ============================================================================
// TURN ADVANCEMENT & PHASE FLOW
// ============================================================================

function advanceActionTurn(state: HegemonyState): void {
  const curRole = getActiveRole(state);
  state.players[curRole].usedFreeActionThisTurn = false;
  state.mainDone = false;

  if (state.activeRoleIndex + 1 < state.turnOrder.length) {
    state.activeRoleIndex += 1;
    return;
  }

  // Finished one full cycle across all roles
  state.activeRoleIndex = 0;
  if (state.actionTurn < 5) {
    state.actionTurn += 1;
    return;
  }

  // All 5 Action Turns completed -> Run Production Phase!
  runProductionPhase(state);
}

/** After the main action. The free action may still follow it, so whoever can take one ends the turn by hand. */
function finishMainAction(state: HegemonyState): void {
  const role = getActiveRole(state);
  if (!state.players[role].isAi && canTakeFreeAction(state, role)) state.mainDone = true;
  else advanceActionTurn(state);
}

/** Ends a turn whose main action is done, without a free action. */
export function endTurn(prevState: HegemonyState, role: RoleId): HegemonyState {
  if (prevState.phase !== 'action' || prevState.activeElection || !prevState.mainDone) return prevState;
  if (getActiveRole(prevState) !== role) return prevState;
  const state = cloneState(prevState);
  advanceActionTurn(state);
  return state;
}

// ============================================================================
// SOMEBODY LEAVES, COMES BACK, OR COMES LATE
// ============================================================================

/** The computer plays for somebody whose device is gone (and casts the vote the table waits for), until they are back. */
export function setStandIn(prevState: HegemonyState, role: RoleId, on: boolean): HegemonyState {
  const before = prevState.players[role];
  if (prevState.phase === 'game_over' || !prevState.turnOrder.includes(role)) return prevState;
  if (on ? before.isAi : !before.standIn) return prevState;
  const state = cloneState(prevState);
  Object.assign(state.players[role], { isAi: on, standIn: on });
  pushLog(state, null, on ? `The computer plays for {${role}} now.` : `{${role}} came back and took over from the computer.`);
  const el = state.activeElection;
  if (on && el && !el.confirmedRoles.includes(role)) castVote(state, role, el.stances[role], 0);
  return state;
}

/** Somebody who comes late plays a class that the computer has played until now. */
export function takeOver(prevState: HegemonyState, role: RoleId, name: string): HegemonyState {
  if (prevState.phase === 'game_over' || !prevState.turnOrder.includes(role) || !prevState.players[role].isAi) return prevState;
  const state = cloneState(prevState);
  const others = state.turnOrder.filter((r) => r !== role).map((r) => state.players[r].name);
  const own = distinctNames([...others, name.trim() || 'Player']).pop()!;
  Object.assign(state.players[role], { name: own, isAi: false, standIn: false });
  pushLog(state, null, `{${role}} took over ${CLASS_NAME[role]} from the computer.`);
  return state;
}

// ============================================================================
// PLAY ACTION CARD FOR ITS PRINTED EFFECT
// ============================================================================

/** `companyUid`: where the machine goes or the strike happens. Without it the first company that fits is taken. */
export function playActionCardEffect(
  prevState: HegemonyState,
  role: RoleId,
  cardId: string,
  companyUid?: string
): HegemonyState {
  if (prevState.phase !== 'action' || prevState.activeElection || prevState.mainDone) return prevState;
  if (getActiveRole(prevState) !== role) return prevState;

  const state = cloneState(prevState);
  const p = state.players[role];
  const idx = p.hand.findIndex((c) => c.id === cardId);
  if (idx < 0) return prevState;

  const [card] = p.hand.splice(idx, 1);
  p.discard.push(card);
  /** What came of it, for the story. */
  const got: string[] = [];
  const pick = (fits: (c: CompanyInstance) => boolean) =>
    state.companies.find((c) => fits(c) && (!companyUid || c.uid === companyUid));

  for (const eff of card.effects) {
    switch (eff.kind) {
      case 'gain_money': {
        let amt = eff.amount ?? 0;
        if (role === 'working' && card.title === 'Union Dues Windfall') {
          amt += p.unions.length * 5;
        }
        if (role === 'capitalist') p.revenue += amt;
        else p.money += amt;
        got.push(money(amt));
        break;
      }
      case 'tax_subsidy': {
        p.money += eff.amount ?? 0;
        got.push(`${money(eff.amount ?? 0)} for the savings`);
        break;
      }
      case 'gain_influence': {
        p.goods.influence += eff.amount ?? 1;
        got.push(`${eff.amount ?? 1} Influence`);
        break;
      }
      case 'gain_vp': {
        p.vp += eff.amount ?? 1;
        got.push(points(eff.amount ?? 1));
        break;
      }
      case 'gain_good': {
        const g = eff.good ?? 'food';
        const amount = eff.amount ?? 1;
        const before = p.goods[g];
        p.goods[g] = g === 'influence' ? before + amount : Math.min(getStorageCap(p, g), before + amount);
        const lost = before + amount - p.goods[g];
        got.push(`${amount - lost} ${GOOD_WORD[g]}${lost ? ` (no room for ${lost} more)` : ''}`);
        break;
      }
      case 'gain_prosperity': {
        if (role === 'working' || role === 'middle') {
          const vp = gainProsperity(state, role, eff.amount ?? 1);
          got.push(`Prosperity ${p.prosperity} (${points(vp)})`);
        }
        break;
      }
      case 'gain_legitimacy': {
        const amt = eff.amount ?? 1;
        if (eff.targetRole && eff.targetRole !== 'state') {
          adjustLegitimacy(state, eff.targetRole, amt);
          got.push(`${amt} more trust from ${CLASS_NAME[eff.targetRole]}`);
        } else {
          adjustLegitimacy(state, 'working', amt);
          adjustLegitimacy(state, 'middle', amt);
          adjustLegitimacy(state, 'capitalist', amt);
          got.push(`${amt} more trust from every class`);
        }
        break;
      }
      case 'add_voting_cubes': {
        if (role !== 'state') {
          const toAdd = Math.min(p.votingCubesReserve, eff.amount ?? 3);
          p.votingCubesReserve -= toAdd;
          state.votingBag[role] += toAdd;
          got.push(`${plural(toAdd, 'cube')} into the voting bag`);
        }
        break;
      }
      case 'spawn_worker': {
        if (role === 'working' || role === 'middle') {
          for (let k = 0; k < (eff.amount ?? 1); k++) {
            state.unemployedWorkers.push(makeWorker(state, role, 'unskilled'));
          }
          got.push(plural(eff.amount ?? 1, 'new worker'));
        }
        break;
      }
      case 'install_machinery': {
        const target = pick(takesMachine);
        if (target) {
          target.machinery = true;
          got.push(`a machine for ${target.name} (${target.machineryBonus} more every round)`);
        } else if (state.companies.some(takesMachine)) {
          return prevState;
        } else {
          p.revenue += 15;
          got.push(`${money(15)}, because no company can take a machine`);
        }
        break;
      }
      case 'build_coop_farm': {
        const existingCoops = state.companies.filter((c) => c.defId === 'wc_coop_farm').length;
        if (existingCoops < 2) {
          const coop = instantiateCompany(COOP_FARM_DEF, `wc_coop_${existingCoops + 1}`, true);
          staffNewCompany(state, coop, COOP_FARM_DEF);
          state.companies.push(coop);
          got.push(`a Cooperative Farm with ${coop.workers.length} of 3 workers`);
        } else {
          p.goods.food += 2;
          got.push('2 food, because there are two farms already');
        }
        break;
      }
      case 'strike_wave': {
        const target = pick(canStrike);
        if (target) {
          target.strike = true;
          const summary = `{${role}} called a strike at ${target.name}.`;
          pushScene(state, { kind: 'strike', role, summary, companies: [{ name: target.name, image: target.image }] });
          got.push(`a strike at ${target.name}`);
        } else if (state.companies.some(canStrike)) {
          return prevState;
        }
        break;
      }
      case 'public_investment': {
        const amt = eff.amount ?? 3;
        state.publicServices.health = Math.min(18, state.publicServices.health + amt);
        state.publicServices.education = Math.min(18, state.publicServices.education + amt);
        state.publicServices.influence = Math.min(12, state.publicServices.influence + 2);
        got.push(`${amt} health care, ${amt} education and 2 Influence for the public services`);
        break;
      }
      default:
        break;
    }
  }

  pushLog(state, role, `{${role}} played “${card.title}”: ${listed(got)}.`);
  finishMainAction(state);
  return state;
}

/** Puts the unemployed workers who fit into a new company. They stay there until the end of the round. */
function staffNewCompany(state: HegemonyState, co: CompanyInstance, def: CompanyDef): void {
  const { workers, bonus } = firstStaff(state, def);
  const starting = [...workers, ...(bonus ? [bonus] : [])];
  for (const w of starting) w.committed = true;
  co.workers = workers;
  co.bonusWorker = bonus;
  state.unemployedWorkers = state.unemployedWorkers.filter((w) => !starting.includes(w));
}

/** Pays one seller and takes the goods from the store. Returns the cost, or null when it cannot be done. */
function buyFrom(
  state: HegemonyState,
  role: 'working' | 'middle',
  good: MarketGoodType,
  source: BuySource,
  qty: number
): number | null {
  if (source === 'capitalist' || source === 'middle') {
    if (source === role || !state.turnOrder.includes(source)) return null;
    const seller = state.players[source];
    const cost = seller.prices[good] * qty;
    if (seller.goods[good] < qty || !spendOptionalMoney(state, role, cost)) return null;
    seller.goods[good] -= qty;
    if (source === 'capitalist') seller.revenue += cost;
    else seller.money += cost;
    return cost;
  }
  if (source === 'public') {
    if ((good !== 'health' && good !== 'education') || state.publicServices[good] < qty) return null;
    const price = getPublicServicePrice(state.policies, good);
    if (!spendOptionalMoney(state, role, price * qty)) return null;
    state.publicServices[good] -= qty;
    addStateTreasury(state, price * qty);
    // Official State welfare bonus
    if (state.playerCount === 4) {
      if (price === 5) state.players.state.vp += 1;
      else if (price === 0) adjustLegitimacy(state, role, Math.max(1, Math.floor(qty / 3)));
    }
    return price * qty;
  }
  if (good !== 'food' && good !== 'luxury') return null;
  const imp = getForeignImportPrice(state.policies, good);
  if (!spendOptionalMoney(state, role, imp.total * qty)) return null;
  addStateTreasury(state, imp.tariff * qty);
  return imp.total * qty;
}

/** The classes, the one with the least trust in the State first. */
export const lowestTrust = (state: HegemonyState): CivicRole[] =>
  (['working', 'middle', 'capitalist'] as CivicRole[]).sort(
    (a, b) => state.players.state.legitimacy[a] - state.players.state.legitimacy[b]
  );

// ============================================================================
// DISCARD A CARD TO PERFORM A BASIC ACTION
// ============================================================================

export function performBasicAction(
  prevState: HegemonyState,
  role: RoleId,
  discardCardId: string,
  action: BasicActionPayload
): HegemonyState {
  if (prevState.phase !== 'action' || prevState.activeElection || prevState.mainDone) return prevState;
  if (getActiveRole(prevState) !== role) return prevState;

  const state = cloneState(prevState);
  const p = state.players[role];
  const cardIdx = p.hand.findIndex((c) => c.id === discardCardId);
  if (cardIdx < 0) return prevState;

  const consumeCard = () => {
    const [card] = p.hand.splice(cardIdx, 1);
    p.discard.push(card);
  };

  switch (action.kind) {
    case 'propose_bill': {
      const current = state.policies[action.policyId];
      if (!getAdjacentSections(current).includes(action.target)) return prevState;
      if (state.proposedBills.some((b) => b.policyId === action.policyId)) return prevState;
      if (p.billMarkers <= 0) return prevState;
      if (action.immediateVote && p.goods.influence < 1) return prevState;

      consumeCard();
      p.billMarkers -= 1;
      const change = `${lawChange(action.policyId, current, action.target)} (${lawName(action.policyId, action.target)})`;

      if (action.immediateVote) {
        p.goods.influence -= 1;
        pushLog(state, role, `{${role}} proposed ${change} and paid 1 Influence to vote at once.`);
        // The turn goes on when the vote is over.
        openElection(state, action.policyId, action.target, role, true);
        return state;
      }

      state.proposedBills.push({ policyId: action.policyId, target: action.target, proposer: role });
      pushLog(state, role, `{${role}} proposed ${change}. The vote is at the end of the round.`);
      finishMainAction(state);
      return state;
    }

    case 'assign_workers': {
      if (role !== 'working' && role !== 'middle') return prevState;
      if (action.assignments.length === 0 || action.assignments.length > 3) return prevState;
      const moved = new Map<string, number>();
      for (const a of action.assignments) {
        const targetCo = state.companies.find((c) => c.uid === a.companyUid);
        if (!targetCo) continue;

        // Locate non-committed worker owned by this class (unemployed or in another company)
        let worker: WorkerToken | null = null;
        const uIdx = state.unemployedWorkers.findIndex((w) => w.id === a.workerId && w.owner === role);
        if (uIdx >= 0) {
          worker = state.unemployedWorkers[uIdx];
        } else {
          for (const c of state.companies) {
            if (c.uid === targetCo.uid) continue;
            const wi = c.workers.findIndex((w) => w.id === a.workerId && w.owner === role && !w.committed);
            if (wi >= 0) {
              worker = c.workers[wi];
              break;
            }
            if (c.bonusWorker && c.bonusWorker.id === a.workerId && c.bonusWorker.owner === role && !c.bonusWorker.committed) {
              worker = c.bonusWorker;
              break;
            }
          }
        }
        if (!worker) continue;

        const slotCheck = getOpenSlotForWorker(targetCo, worker);
        if (!slotCheck.open) continue;

        // Remove from old location
        if (uIdx >= 0) {
          state.unemployedWorkers.splice(uIdx, 1);
        } else {
          for (const c of state.companies) {
            const wi = c.workers.findIndex((w) => w.id === worker!.id);
            if (wi >= 0) {
              c.workers.splice(wi, 1);
              break;
            }
            if (c.bonusWorker?.id === worker.id) {
              c.bonusWorker = null;
              break;
            }
          }
        }

        worker.committed = true;
        if (slotCheck.asBonus) targetCo.bonusWorker = worker;
        else targetCo.workers.push(worker);
        moved.set(targetCo.name, (moved.get(targetCo.name) ?? 0) + 1);
      }

      if (moved.size === 0) return prevState;
      consumeCard();
      const where = [...moved].map(([name, n], i) => `${i ? n : plural(n, 'worker')} to ${name}`);
      pushLog(state, role, `{${role}} sent ${listed(where)}.`);
      finishMainAction(state);
      return state;
    }

    case 'form_union': {
      if (role !== 'working') return prevState;
      if (!canFormUnion(state, action.industry)) return prevState;
      consumeCard();
      p.unions.push(action.industry);
      p.vp += 2;
      p.goods.influence += 1;
      const summary = `{${role}} founded the union of the ${SKILL_WORD[action.industry]}s: 2 points and 1 Influence.`;
      pushLog(state, role, summary);
      pushScene(state, { kind: 'union', role, summary, industry: action.industry });
      finishMainAction(state);
      return state;
    }

    case 'buy_goods': {
      if (role !== 'working' && role !== 'middle') return prevState;
      if (action.second?.source === action.source) return prevState;
      const pop = getPopulation(state, role);
      const bought: string[] = [];
      for (const order of [{ source: action.source, qty: action.qty }, ...(action.second ? [action.second] : [])]) {
        const qty = Math.max(1, Math.min(pop, Math.floor(order.qty)));
        const cost = buyFrom(state, role, action.good, order.source, qty);
        if (cost === null) return prevState;
        p.goods[action.good] += qty;
        const seller =
          order.source === 'public' ? 'the State' : order.source === 'foreign' ? 'abroad' : `{${order.source}}`;
        bought.push(`${qty} ${GOOD_WORD[action.good]} from ${seller} for ${cost ? money(cost) : 'nothing'}`);
      }

      consumeCard();
      pushLog(state, role, `{${role}} bought ${listed(bought)}.`);
      finishMainAction(state);
      return state;
    }

    case 'strike': {
      if (role !== 'working') return prevState;
      if (action.secondUid === action.companyUid) return prevState;
      const uids = [action.companyUid, ...(action.secondUid ? [action.secondUid] : [])];
      const struck = state.companies.filter((c) => uids.includes(c.uid) && canStrike(c));
      if (struck.length !== uids.length) return prevState;
      consumeCard();
      for (const c of struck) c.strike = true;
      const summary = `{${role}} called a strike at ${listed(struck.map((c) => c.name))}.`;
      pushLog(state, role, summary);
      pushScene(state, { kind: 'strike', role, summary, companies: struck.map((c) => ({ name: c.name, image: c.image })) });
      finishMainAction(state);
      return state;
    }

    case 'demonstration': {
      if (role !== 'working') return prevState;
      const unemployedWc = state.unemployedWorkers.filter((w) => w.owner === 'working').length;
      const openSlots = state.companies
        .filter((c) => c.active && !c.automated && c.owner !== 'middle')
        .reduce((acc, c) => acc + Math.max(0, c.slots.length - c.workers.length), 0);
      if (unemployedWc < openSlots + 2) return prevState;
      consumeCard();
      state.demonstrationActive = true;
      p.goods.influence += 2;
      p.vp += 2;
      if (state.playerCount === 4) adjustLegitimacy(state, 'working', -1);
      const summary = `{${role}} held a demonstration: 2 points and 2 Influence.`;
      pushLog(state, role, summary);
      pushScene(state, { kind: 'demonstration', role, summary });
      finishMainAction(state);
      return state;
    }

    case 'political_pressure': {
      if (role === 'state') return prevState;
      const toAdd = Math.min(p.votingCubesReserve, 3);
      if (toAdd <= 0) return prevState;
      consumeCard();
      p.votingCubesReserve -= toAdd;
      state.votingBag[role] += toAdd;
      pushLog(state, role, `{${role}} put ${plural(toAdd, 'cube')} into the voting bag.`);
      finishMainAction(state);
      return state;
    }

    case 'build_company': {
      if (role !== 'capitalist' && role !== 'middle') return prevState;
      const market = role === 'capitalist' ? state.capitalistMarket : state.middleMarket;
      const deck = role === 'capitalist' ? state.capitalistCompanyDeck : state.middleCompanyDeck;
      const maxOwned = role === 'capitalist' ? 12 : 8;
      if (state.companies.filter((c) => c.owner === role).length >= maxOwned) return prevState;

      const idx = market.findIndex((m) => m.id === action.defId);
      if (idx < 0) return prevState;
      const def = market[idx];
      if (!spendOptionalMoney(state, role, def.cost)) return prevState;

      consumeCard();
      market.splice(idx, 1);
      if (deck.length > 0) market.push(deck.shift()!);

      const uid = `${role[0]}_${def.id}_${state.companies.length + 1}`;
      const newCo = instantiateCompany(def, uid, true);
      newCo.wageLevel = getMinWageLevel(state.policies);

      staffNewCompany(state, newCo, def);
      state.companies.push(newCo);
      const started = newCo.workers.length + (newCo.bonusWorker ? 1 : 0);
      const missing = newCo.slots.length - newCo.workers.length;
      pushLog(
        state,
        role,
        `{${role}} built ${newCo.name} for ${money(def.cost)}. ${
          newCo.automated
            ? 'It runs without workers.'
            : `${started ? `${plural(started, 'worker')} started there at once` : 'Nobody works there yet'}${
                missing ? `, and it needs ${missing}${started ? ' more' : ''} to run.` : '.'
              }`
        }`
      );
      finishMainAction(state);
      return state;
    }

    case 'sell_company': {
      if (role !== 'capitalist' && role !== 'middle') return prevState;
      const idx = state.companies.findIndex((c) => c.uid === action.companyUid && c.owner === role);
      if (idx < 0) return prevState;
      consumeCard();
      const [co] = state.companies.splice(idx, 1);
      for (const w of co.workers) {
        w.committed = false;
        state.unemployedWorkers.push(w);
      }
      if (co.bonusWorker) {
        co.bonusWorker.committed = false;
        state.unemployedWorkers.push(co.bonusWorker);
      }
      p.money += co.cost;
      const jobs = co.workers.length + (co.bonusWorker ? 1 : 0);
      pushLog(
        state,
        role,
        `{${role}} sold ${co.name} for ${money(co.cost)}.${jobs ? ` ${plural(jobs, 'worker')} lost the job.` : ''}`
      );
      finishMainAction(state);
      return state;
    }

    case 'export_goods': {
      if (role === 'working') return prevState;
      const goods = [...new Set([action.good, ...(action.more ?? [])])];
      if (!goods.length) return prevState;
      const sold: Array<{ good: MarketGoodType; qty: number; payout: number }> = [];
      for (const good of goods) {
        const offer = state.exportCard.offers[good];
        if (!offer) return prevState;
        if (role === 'state') {
          if (good !== 'health' && good !== 'education') return prevState;
          if (state.publicServices[good] < offer.qty) return prevState;
        } else if (p.goods[good] < offer.qty) return prevState;
        sold.push({ good, qty: offer.qty, payout: offer.payout });
      }
      consumeCard();
      let total = 0;
      for (const { good, qty, payout } of sold) {
        if (role === 'state') state.publicServices[good as 'health' | 'education'] -= qty;
        else p.goods[good] -= qty;
        total += payout;
      }
      if (role === 'capitalist') p.revenue += total;
      else {
        p.money += total;
        if (role === 'middle') p.vp += sold.length; // Official MC Export +1 VP per transaction
      }
      const what = listed(sold.map(({ good, qty }) => `${qty} ${GOOD_WORD[good]}`));
      pushLog(
        state,
        role,
        `{${role}} sold ${what} abroad for ${money(total)}${
          role === 'middle' ? ` and ${points(sold.length)}` : ''
        }.`
      );
      finishMainAction(state);
      return state;
    }

    case 'business_deal': {
      if (role !== 'capitalist') return prevState;
      const dIdx = state.businessDeals.findIndex((d) => d.id === action.dealId);
      if (dIdx < 0) return prevState;
      const deal = state.businessDeals[dIdx];
      const tariff = state.policies.foreignTrade === 'C' ? 0 : deal.tariff;
      if (!spendOptionalMoney(state, role, deal.cost + tariff)) return prevState;

      consumeCard();
      state.businessDeals.splice(dIdx, 1);
      if (state.businessDealDeck.length > 0) {
        state.businessDeals.push(state.businessDealDeck.shift()!);
      }
      addStateTreasury(state, tariff);

      const cargo: string[] = [];
      for (const [g, qty] of Object.entries(deal.goods) as Array<[MarketGoodType, number]>) {
        const cap = getStorageCap(p, g);
        const lost = Math.max(0, p.goods[g] + qty - cap);
        p.goods[g] = Math.min(cap, p.goods[g] + qty);
        cargo.push(`${qty - lost} ${GOOD_WORD[g]}${lost ? ` (no room for ${lost} more)` : ''}`);
      }
      pushLog(state, role, `{${role}} made a business deal: ${listed(cargo)} from abroad for ${money(deal.cost + tariff)}.`);
      finishMainAction(state);
      return state;
    }

    case 'lobby': {
      if (role !== 'capitalist') return prevState;
      if (!spendOptionalMoney(state, 'capitalist', 30)) return prevState;
      consumeCard();
      p.goods.influence += 3;
      pushLog(state, role, `{${role}} paid ${money(30)} for 3 Influence.`);
      finishMainAction(state);
      return state;
    }

    case 'extra_shift': {
      if (role !== 'middle') return prevState;
      const co = state.companies.find((c) => c.uid === action.companyUid && c.owner === 'middle');
      if (!co || !isCompanyOperational(co)) return prevState;
      if (co.workers.every((w) => w.committed)) return prevState;

      consumeCard();
      for (const w of co.workers) w.committed = true;
      let output = co.baseOutput;
      if (co.bonusWorker) {
        co.bonusWorker.committed = true;
        output += co.middleBonusOutput ?? 0;
        const wage = co.wages[co.wageLevel - 1];
        forcePayMandatory(state, 'middle', wage, 'working');
      }
      const before = p.goods[co.produces];
      p.goods[co.produces] =
        co.produces === 'influence' ? before + output : Math.min(getStorageCap(p, co.produces), before + output);
      const lost = before + output - p.goods[co.produces];
      pushLog(
        state,
        role,
        `{${role}} ran an extra shift at ${co.name}: ${output - lost} ${GOOD_WORD[co.produces]}${
          lost ? ` (no room for ${lost} more)` : ''
        }.${co.bonusWorker ? ` {working} got ${money(co.wages[co.wageLevel - 1])} in wages.` : ''}`
      );
      finishMainAction(state);
      return state;
    }

    case 'state_event': {
      if (role !== 'state') return prevState;
      const evIdx = state.stateEvents.findIndex((e) => e.id === action.eventId);
      if (evIdx < 0) return prevState;
      const ev = state.stateEvents[evIdx];
      if (ev.actionCostGood) {
        const g = ev.actionCostGood.good;
        if (g === 'health' || g === 'education') {
          if (state.publicServices[g] < ev.actionCostGood.qty) return prevState;
        }
      }
      if (!spendOptionalMoney(state, 'state', ev.actionCostMoney)) return prevState;
      if (ev.actionCostGood && (ev.actionCostGood.good === 'health' || ev.actionCostGood.good === 'education')) {
        state.publicServices[ev.actionCostGood.good] -= ev.actionCostGood.qty;
      }
      consumeCard();
      state.stateEvents.splice(evIdx, 1);
      p.vp += ev.rewardVp;
      for (const [k, delta] of Object.entries(ev.rewardLegitimacy) as Array<[CivicRole, number]>) {
        adjustLegitimacy(state, k, delta);
      }
      const trust = (Object.entries(ev.rewardLegitimacy) as Array<[CivicRole, number]>).map(([k, n]) => `${ROLE_META[k].name} +${n}`);
      pushLog(state, role, `{${role}} solved “${ev.title}” for ${points(ev.rewardVp)}. Trust: ${trust.join(', ')}.`);
      finishMainAction(state);
      return state;
    }

    case 'meet_mps': {
      if (role !== 'state') return prevState;
      if (p.goods.influence < 2) return prevState;
      consumeCard();
      p.goods.influence -= 2;
      state.players[action.targetRole].goods.influence += 2;
      adjustLegitimacy(state, action.targetRole, 1);
      pushLog(
        state,
        role,
        `{${role}} gave 2 Influence to {${action.targetRole}}. The trust of ${CLASS_NAME[action.targetRole]} is ${
          p.legitimacy[action.targetRole]
        } now.`
      );
      finishMainAction(state);
      return state;
    }

    case 'extra_tax': {
      if (role !== 'state') return prevState;
      consumeCard();
      for (const other of state.turnOrder) {
        if (other !== 'state') forcePayMandatory(state, other, 10, 'state');
      }
      // Lose 1 Legitimacy with the 2 lowest legitimacy classes
      const lowest = lowestTrust(state).slice(0, 2);
      for (const r of lowest) adjustLegitimacy(state, r, -1);
      pushLog(
        state,
        role,
        `{${role}} took an extra tax: 10 from every class. ${upper(listed(lowest.map((r) => CLASS_NAME[r])))} trust {state} less now.`
      );
      finishMainAction(state);
      return state;
    }

    case 'campaign': {
      if (role !== 'state') return prevState;
      const pull = Math.min(3, state.publicServices.influence);
      if (pull <= 0) return prevState;
      consumeCard();
      state.publicServices.influence -= pull;
      p.goods.influence += pull;
      pushLog(state, role, `{${role}} took ${pull} Influence from the public services.`);
      finishMainAction(state);
      return state;
    }
  }
}

// ============================================================================
// FREE ACTIONS (1 per turn, no card discarded!)
// ============================================================================

export function performFreeAction(
  prevState: HegemonyState,
  role: RoleId,
  action: FreeActionPayload
): HegemonyState {
  if (prevState.phase !== 'action' || prevState.activeElection) return prevState;
  if (getActiveRole(prevState) !== role) return prevState;
  if (prevState.players[role].usedFreeActionThisTurn) return prevState;

  const state = cloneState(prevState);
  if (!applyFreeAction(state, role, action)) return prevState;
  state.players[role].usedFreeActionThisTurn = true;
  if (state.mainDone) advanceActionTurn(state);
  return state;
}

/** False when it is not allowed. */
function applyFreeAction(state: HegemonyState, role: RoleId, action: FreeActionPayload): boolean {
  const p = state.players[role];

  switch (action.kind) {
    case 'use_healthcare': {
      if (role !== 'working' && role !== 'middle') return false;
      const pop = getPopulation(state, role);
      if (p.goods.health < pop) return false;
      p.goods.health -= pop;
      state.unemployedWorkers.push(makeWorker(state, role, 'unskilled'));
      const vpGain = gainProsperity(state, role, 1);
      p.vp += 2;
      pushLog(state, role, `{${role}} used ${pop} health care: a new worker, Prosperity ${p.prosperity} and ${points(vpGain + 2)}.`);
      return true;
    }

    case 'use_education': {
      if (role !== 'working' && role !== 'middle') return false;
      const pop = getPopulation(state, role);
      if (p.goods.education < pop) return false;
      const w =
        state.unemployedWorkers.find((x) => x.id === action.workerId && x.owner === role && x.skill === 'unskilled') ??
        state.unemployedWorkers.find((x) => x.owner === role && x.skill === 'unskilled');
      if (!w) return false;
      p.goods.education -= pop;
      w.skill = action.targetSkill;
      const vpGain = gainProsperity(state, role, 1);
      pushLog(
        state,
        role,
        `{${role}} used ${pop} education: a worker became a ${SKILL_WORD[action.targetSkill]}. Prosperity ${p.prosperity} and ${points(vpGain)}.`
      );
      return true;
    }

    case 'use_luxury': {
      if (role !== 'working' && role !== 'middle') return false;
      const pop = getPopulation(state, role);
      if (p.goods.luxury < pop) return false;
      p.goods.luxury -= pop;
      const vpGain = gainProsperity(state, role, 1);
      pushLog(state, role, `{${role}} used ${pop} luxury: Prosperity ${p.prosperity} and ${points(vpGain)}.`);
      return true;
    }

    case 'adjust_price': {
      if (role !== 'capitalist' && role !== 'middle') return false;
      const valid = action.good === 'food' ? [9, 12, 15] : [5, 8, 10];
      if (!valid.includes(action.price)) return false;
      const before = p.prices[action.good];
      (p.prices as Record<MarketGoodType, number>)[action.good] = action.price;
      pushLog(state, role, `{${role}} changed the price of ${GOOD_WORD[action.good]} from ${before} to ${action.price}.`);
      return true;
    }

    case 'adjust_wage': {
      const co = state.companies.find((c) => c.uid === action.companyUid && c.owner === role);
      if (!co || !co.active || co.automated || role === 'working') return false;
      const minW = getMinWageLevel(state.policies);
      if (action.wageLevel < minW) return false;
      const before = co.wages[co.wageLevel - 1];
      const ended = co.strike && action.wageLevel === 3;
      co.wageLevel = action.wageLevel;
      if (action.wageLevel === 3) {
        co.strike = false;
        for (const w of co.workers) w.committed = true;
      }
      pushLog(
        state,
        role,
        `{${role}} changed the wage at ${co.name} from ${before} to ${co.wages[action.wageLevel - 1]} (${WAGE_WORD[action.wageLevel]}).${
          ended ? ' The strike is over.' : ''
        }`
      );
      return true;
    }

    case 'give_bonus': {
      if (role !== 'capitalist') return false;
      const co = state.companies.find((c) => c.uid === action.companyUid && c.owner === 'capitalist');
      if (!co || co.workers.length === 0) return false;
      if (!spendOptionalMoney(state, 'capitalist', 5)) return false;
      const workerOwner = co.workers[0].owner;
      state.players[workerOwner].money += 5;
      const ended = co.strike;
      co.strike = false;
      for (const w of co.workers) w.committed = true;
      pushLog(
        state,
        role,
        `{${role}} paid {${workerOwner}} a bonus of 5 at ${co.name}. ${
          ended ? 'The strike is over.' : 'The workers stay there until the end of the round.'
        }`
      );
      return true;
    }

    case 'buy_storage': {
      if (role !== 'capitalist') return false;
      if (!spendOptionalMoney(state, 'capitalist', 20)) return false;
      p.extraStorage[action.good] = (p.extraStorage[action.good] ?? 0) + 1;
      pushLog(state, role, `{${role}} built a store for 8 more ${GOOD_WORD[action.good]}.`);
      return true;
    }

    case 'pay_off_loan': {
      if (p.loans <= 0) return false;
      if (!spendOptionalMoney(state, role, 50)) return false;
      p.loans -= 1;
      pushLog(state, role, `{${role}} paid back a loan of 50.`);
      return true;
    }
  }
}

// ============================================================================
// PRODUCTION PHASE (Reverse Order: State -> Capitalist -> Middle -> Working)
// ============================================================================

function runProductionPhase(state: HegemonyState): void {
  /** What it did to each class, for the page everybody reads afterwards. The automated State has none. */
  const book: Partial<Record<RoleId, ClassLedger>> = {};
  const cash = (r: RoleId) => state.players[r].money + state.players[r].revenue;
  for (const r of state.turnOrder) {
    book[r] = {
      before: cash(r),
      after: 0,
      wagesIn: 0,
      wagesOut: 0,
      foodSold: 0,
      foodBought: 0,
      taxes: 0,
      loans: 0,
      unions: 0,
      eaten: 0,
      fromStore: 0,
      goods: [],
      onStrike: [],
      noWorkers: [],
    };
  }
  const pay = (from: RoleId, amount: number, to: RoleId | 'supply' | 'state_treasury', what: 'wages' | 'food' | 'taxes') => {
    const loans = forcePayMandatory(state, from, amount, to);
    const payer = book[from];
    const taker = to === 'supply' ? undefined : book[to === 'state_treasury' ? 'state' : to];
    if (payer) {
      payer.loans += loans;
      if (what === 'wages') payer.wagesOut += amount;
      else if (what === 'food') payer.foodBought += amount;
      else payer.taxes += amount;
    }
    if (taker) {
      if (what === 'wages') taker.wagesIn += amount;
      else if (what === 'food') taker.foodSold += amount;
      else taker.taxes += amount;
    }
  };

  // 1. Companies produce & pay wages
  for (const co of state.companies) {
    if (!isCompanyOperational(co)) {
      if (co.active) book[co.owner]?.[co.strike ? 'onStrike' : 'noWorkers'].push(co.name);
      continue;
    }

    // Pay wages
    if (!co.automated && co.owner !== 'working') {
      const wage = co.wages[co.wageLevel - 1];
      if (co.owner === 'middle') {
        if (co.bonusWorker && wage > 0) {
          pay('middle', wage, 'working', 'wages');
        }
      } else if (co.workers.length > 0 && wage > 0) {
        // Split proportionally if mixed WC/MC, or pay single owner
        const wcCount = co.workers.filter((w) => w.owner === 'working').length;
        const mcCount = co.workers.filter((w) => w.owner === 'middle').length;
        if (wcCount > 0 && mcCount === 0) {
          pay(co.owner, wage, 'working', 'wages');
        } else if (mcCount > 0 && wcCount === 0) {
          pay(co.owner, wage, 'middle', 'wages');
        } else {
          const wcShare = Math.round((wage * wcCount) / co.workers.length);
          pay(co.owner, wcShare, 'working', 'wages');
          pay(co.owner, wage - wcShare, 'middle', 'wages');
        }
      }
    }

    // Produce goods/services
    const qty = outputOf(co);
    const store = co.owner === 'state' ? state.publicServices : state.players[co.owner].goods;
    const good = co.owner === 'state' && (co.produces === 'food' || co.produces === 'luxury') ? null : co.produces;
    if (good) {
      const kept = store as Record<GoodType, number>;
      const cap =
        co.owner === 'state' ? qty + 6 : good === 'influence' ? Infinity : getStorageCap(state.players[co.owner], good);
      const wanted = kept[good] + qty;
      kept[good] = Math.min(cap, wanted);
      const goods = book[co.owner]?.goods;
      let line = goods?.find((g) => g.good === good);
      if (goods && !line) goods.push((line = { good, made: 0, lost: 0 }));
      if (line) {
        line.made += qty;
        line.lost += wanted - kept[good];
      }
    }
  }

  // Working Class Trade Unions produce +1 Influence each
  const wc = state.players.working;
  if (wc.unions.length > 0) {
    wc.goods.influence += wc.unions.length;
    book.working!.unions = wc.unions.length;
  }

  // 2. Mandatory Food Needs for Middle Class & Working Class (auto-buy from cheapest market!)
  const foodNeedRoles: ('middle' | 'working')[] =
    state.playerCount >= 3 ? ['middle', 'working'] : ['working'];
  for (const r of foodNeedRoles) {
    const p = state.players[r];
    const pop = getPopulation(state, r);
    const ownUsed = Math.min(p.goods.food, pop);
    p.goods.food -= ownUsed;
    let remaining = pop - ownUsed;

    while (remaining > 0) {
      // Find cheapest available Food source
      const options: Array<{ src: 'capitalist' | 'middle' | 'foreign'; price: number; tariff: number }> = [];
      if (state.players.capitalist.goods.food > 0) {
        options.push({ src: 'capitalist', price: state.players.capitalist.prices.food, tariff: 0 });
      }
      if (state.playerCount >= 3 && r !== 'middle' && state.players.middle.goods.food > 0) {
        options.push({ src: 'middle', price: state.players.middle.prices.food, tariff: 0 });
      }
      const imp = getForeignImportPrice(state.policies, 'food');
      options.push({ src: 'foreign', price: imp.total, tariff: imp.tariff });
      options.sort((a, b) => a.price - b.price);

      const best = options[0];
      if (best.src === 'capitalist') {
        const take = Math.min(remaining, state.players.capitalist.goods.food);
        state.players.capitalist.goods.food -= take;
        pay(r, take * best.price, 'capitalist', 'food');
        remaining -= take;
      } else if (best.src === 'middle') {
        const take = Math.min(remaining, state.players.middle.goods.food);
        state.players.middle.goods.food -= take;
        pay(r, take * best.price, 'middle', 'food');
        remaining -= take;
      } else {
        pay(r, remaining * best.price, 'supply', 'food');
        addStateTreasury(state, remaining * best.tariff);
        if (book.state) book.state.taxes += remaining * best.tariff;
        remaining = 0;
      }
    }
    Object.assign(book[r]!, { eaten: pop, fromStore: ownUsed });
  }

  // 3. Pay Taxes to State Treasury. A company on strike does not run, so nobody pays employment tax for it.
  const taxMult = computeTaxMultiplier(state.policies);
  const incRate = INCOME_TAX_TABLE[state.policies.labor][state.policies.taxation];

  // Capitalist Employment + Corporate Tax
  const capOps = state.companies.filter((c) => c.owner === 'capitalist' && isCompanyOperational(c)).length;
  const capEmpTax = capOps * taxMult;
  const capCorpTax = getCorporateTax(state.players.capitalist.revenue, state.policies.taxation);
  pay('capitalist', capEmpTax + capCorpTax, 'state_treasury', 'taxes');

  // Middle Class Taxes
  if (state.playerCount >= 3) {
    const mcOwnOps = state.companies.filter((c) => c.owner === 'middle' && isCompanyOperational(c)).length;
    const mcExtCos = state.companies.filter(
      (c) => c.owner !== 'middle' && isCompanyOperational(c) && c.workers.some((w) => w.owner === 'middle')
    ).length;
    const mcTax = mcOwnOps * taxMult + mcExtCos * incRate;
    pay('middle', mcTax, 'state_treasury', 'taxes');
  }

  // Working Class Income Tax
  const wcPop = getPopulation(state, 'working');
  pay('working', wcPop * incRate, 'state_treasury', 'taxes');

  // Strikes are over, and everybody can move again
  for (const co of state.companies) {
    co.strike = false;
    for (const w of co.workers) w.committed = false;
    if (co.bonusWorker) co.bonusWorker.committed = false;
  }

  state.phase = 'production';
  pushLog(state, null, `Round ${state.round} is over: wages, goods, food and taxes.`);
  for (const r of state.turnOrder) {
    const l = book[r]!;
    l.after = cash(r);
    const parts = ledgerParts(r, l).map((part) => `${part.label} ${signed(part.amount)}`);
    pushLog(state, null, `{${r}'s} money went from ${l.before} to ${l.after}${parts.length ? `: ${parts.join(', ')}` : ''}.`);
  }
  pushScene(state, { kind: 'production', role: state.turnOrder[0], summary: '', ledger: book });

  triggerImfIntervention(state);
}

// ============================================================================
// ELECTIONS PHASE & INTERACTIVE VOTING BAG
// ============================================================================

export function defaultStanceForPolicy(
  state: HegemonyState,
  role: RoleId,
  policyId: PolicyId,
  target: PolicySection,
  proposer: RoleId
): 'favor' | 'against' {
  if (role === proposer) return 'favor';
  const cur = state.policies[policyId];
  const scoreSec = (sec: PolicySection): number => {
    if (role === 'working') return sec === 'A' ? 3 : sec === 'B' ? 2 : 1;
    if (role === 'capitalist') return sec === 'C' ? 3 : sec === 'B' ? 2 : 1;
    if (role === 'middle') return sec === 'B' ? 3 : 1;
    // State prefers its Political Agenda target
    if (state.stateAgenda?.targets[policyId] === sec) return 4;
    return sec === 'B' ? 2 : 1;
  };
  return scoreSec(target) >= scoreSec(cur) ? 'favor' : 'against';
}

function draw5CubesFromBag(state: HegemonyState): CivicRole[] {
  const drawOne = (): CivicRole | null => {
    const total = state.votingBag.working + state.votingBag.middle + state.votingBag.capitalist;
    if (total <= 0) return null;
    const r = nextRand(state) * total;
    if (r < state.votingBag.working) {
      state.votingBag.working -= 1;
      return 'working';
    }
    if (r < state.votingBag.working + state.votingBag.middle) {
      state.votingBag.middle -= 1;
      return 'middle';
    }
    state.votingBag.capitalist -= 1;
    return 'capitalist';
  };

  const drawn: CivicRole[] = [];
  for (let i = 0; i < 5; i++) {
    let c = drawOne();
    if (!c) {
      refillVotingBag(state);
      refillVotingBag(state);
      c = drawOne();
    }
    if (c) drawn.push(c);
  }
  return drawn;
}

function refillVotingBag(state: HegemonyState): void {
  const addCubes = (r: CivicRole, qty: number) => {
    const p = state.players[r];
    const actual = Math.min(p.votingCubesReserve, qty);
    p.votingCubesReserve -= actual;
    state.votingBag[r] += actual;
  };

  addCubes('working', Math.ceil(getPopulation(state, 'working') / 2));
  const capOps = state.companies.filter((c) => c.owner === 'capitalist' && isCompanyOperational(c)).length;
  addCubes('capitalist', Math.max(1, Math.ceil(capOps / 2)));
  if (state.playerCount >= 3) {
    const mcPop = getPopulation(state, 'middle');
    const mcOps = state.companies.filter((c) => c.owner === 'middle' && isCompanyOperational(c)).length;
    addCubes('middle', Math.max(1, Math.ceil(Math.max(mcPop, mcOps) / 2)));
  } else {
    state.votingBag.middle += 2;
  }
}

/** Starts a vote. The computers have their votes ready at once, and nobody sees them before the count. */
function openElection(
  state: HegemonyState,
  policyId: PolicyId,
  targetSection: PolicySection,
  proposer: RoleId,
  immediate: boolean
): void {
  const stance = (r: RoleId) => defaultStanceForPolicy(state, r, policyId, targetSection, proposer);
  const el: ElectionState = {
    policyId,
    fromSection: state.policies[policyId],
    targetSection,
    proposer,
    stances: { working: stance('working'), middle: stance('middle'), capitalist: stance('capitalist'), state: stance('state') },
    drawnCubes: draw5CubesFromBag(state),
    influenceBids: {},
    confirmedRoles: [],
    immediate,
  };
  const cubes = getElectionTally(state, el);
  for (const r of state.turnOrder) {
    if (!state.players[r].isAi) continue;
    el.influenceBids[r] = computerBid(state, r, el, cubes);
    el.confirmedRoles.push(r);
  }
  state.activeElection = el;
  if (state.turnOrder.every((r) => el.confirmedRoles.includes(r))) resolveActiveElection(state);
}

/** A computer pays up to 2 Influence, for or against, unless the cubes have as good as decided it. */
function computerBid(
  state: HegemonyState,
  role: RoleId,
  el: ElectionState,
  cubes: { favor: number; against: number }
): number {
  const have = state.players[role].goods.influence;
  if (role === el.proposer) return Math.min(2, have);
  const ahead = el.stances[role] === 'favor' ? cubes.favor - cubes.against : cubes.against - cubes.favor;
  return have >= 2 && Math.abs(ahead) < 3 ? 2 : 0;
}

export function getElectionTally(state: HegemonyState, el: ElectionState): { favor: number; against: number; ignoredMiddle: number } {
  let favor = 0;
  let against = 0;
  let ignoredMiddle = 0;

  for (const cube of el.drawnCubes) {
    if (cube === 'middle' && state.playerCount === 2) {
      ignoredMiddle += 1;
      continue;
    }
    if (el.stances[cube] === 'favor') favor += 1;
    else against += 1;
  }

  for (const r of state.turnOrder) {
    const bid = el.influenceBids[r] ?? 0;
    if (bid <= 0) continue;
    if (el.stances[r] === 'favor') favor += bid;
    else against += bid;
  }

  return { favor, against, ignoredMiddle };
}

export function submitElectionVote(
  prevState: HegemonyState,
  role: RoleId,
  stance: 'favor' | 'against',
  influenceBid: number
): HegemonyState {
  const open = prevState.activeElection;
  if (!open || open.confirmedRoles.includes(role) || !prevState.turnOrder.includes(role)) return prevState;
  const state = cloneState(prevState);
  castVote(state, role, stance, influenceBid);
  return state;
}

/** The last vote brings the result. */
function castVote(state: HegemonyState, role: RoleId, stance: 'favor' | 'against', influenceBid: number): void {
  const el = state.activeElection!;
  el.stances[role] = role === el.proposer ? 'favor' : stance;
  el.influenceBids[role] = Math.max(0, Math.min(state.players[role].goods.influence, Math.floor(influenceBid)));
  el.confirmedRoles.push(role);
  if (state.turnOrder.every((r) => el.confirmedRoles.includes(r))) resolveActiveElection(state);
}

function resolveActiveElection(state: HegemonyState): void {
  const el = state.activeElection;
  if (!el) return;

  // Spend all committed influence bids
  for (const r of state.turnOrder) {
    const bid = el.influenceBids[r] ?? 0;
    if (bid > 0) state.players[r].goods.influence = Math.max(0, state.players[r].goods.influence - bid);
  }

  const tally = getElectionTally(state, el);
  let passed = tally.favor > tally.against;
  let tieBrokenByProposer = false;
  if (tally.favor === tally.against && state.players[el.proposer].goods.influence >= 1) {
    state.players[el.proposer].goods.influence -= 1;
    passed = true;
    tieBrokenByProposer = true;
  }

  const result: VoteResult = {
    policyId: el.policyId,
    from: el.fromSection,
    to: el.targetSection,
    cubes: el.drawnCubes,
    stances: el.stances,
    influence: el.influenceBids,
    favor: tally.favor,
    against: tally.against,
    passed,
    ...(tally.favor === tally.against ? { tie: tieBrokenByProposer ? ('won' as const) : ('lost' as const) } : {}),
    points: {},
  };

  // Return losing cubes back into Voting Bag; winning cubes return to player reserves!
  for (const cube of el.drawnCubes) {
    if (cube === 'middle' && state.playerCount === 2) {
      continue;
    }
    const cubeWon = (el.stances[cube] === 'favor') === passed;
    if (cubeWon) {
      state.players[cube].votingCubesReserve += 1;
    } else {
      state.votingBag[cube] += 1;
    }
  }

  // Return Bill marker to proposer
  state.players[el.proposer].billMarkers = Math.min(3, state.players[el.proposer].billMarkers + 1);

  if (passed) {
    state.policies[el.policyId] = el.targetSection;
    applyPolicyChangeEffects(state, el.policyId);
    result.points[el.proposer] = 3;

    // Award +1 VP to supporting players who contributed at least 1 vote
    for (const r of state.turnOrder) {
      if (r === el.proposer || el.stances[r] !== 'favor') continue;
      const contributedCube = r !== 'state' && el.drawnCubes.includes(r);
      const contributedInf = (el.influenceBids[r] ?? 0) > 0;
      if (contributedCube || contributedInf) result.points[r] = 1;
    }
    for (const [r, vp] of Object.entries(result.points) as Array<[RoleId, number]>) state.players[r].vp += vp;
  }
  const what = lawChange(el.policyId, el.fromSection, el.targetSection);
  const count = `${tally.favor} to ${tally.against}`;
  const summary = passed
    ? `{${el.proposer}} won the vote for ${what}, ${count}${tieBrokenByProposer ? ', and paid 1 Influence to win the tie' : ''}. ${upper(
        listed((Object.entries(result.points) as Array<[RoleId, number]>).map(([r, vp], i) => `{${r}}${i ? '' : ' got'} ${points(vp)}`))
      )}.`
    : `{${el.proposer}} lost the vote for ${what}, ${count}. ${lawName(el.policyId, el.fromSection)} stays.`;
  pushLog(state, null, summary);
  pushScene(state, { kind: 'election', role: el.proposer, summary, vote: result });

  const wasImmediate = el.immediate;
  state.activeElection = null;

  if (wasImmediate) {
    finishMainAction(state);
    return;
  }

  // Check next proposed bill in Elections Phase
  startNextElectionOrScore(state);
}

function startNextElectionOrScore(state: HegemonyState): void {
  if (state.proposedBills.length > 0) {
    // Process bills in official Policy 1..7 order
    state.proposedBills.sort(
      (a, b) => POLICY_ORDER.indexOf(a.policyId) - POLICY_ORDER.indexOf(b.policyId)
    );
    const next = state.proposedBills.shift()!;
    state.phase = 'elections';
    openElection(state, next.policyId, next.target, next.proposer, false);
    return;
  }

  runScoringPhase(state);
}

export function continueFromProduction(prevState: HegemonyState): HegemonyState {
  if (prevState.phase !== 'production') return prevState;
  const state = cloneState(prevState);

  if (state.proposedBills.length > 0) {
    refillVotingBag(state);
    startNextElectionOrScore(state);
  } else {
    runScoringPhase(state);
  }
  return state;
}

// ============================================================================
// SCORING PHASE & PREPARATION PHASE & ENDGAME
// ============================================================================

function runScoringPhase(state: HegemonyState): void {
  const before = Object.fromEntries(state.turnOrder.map((r) => [r, state.players[r].vp])) as Record<RoleId, number>;
  const why: Partial<Record<RoleId, Omit<ClassScore, 'gained' | 'total'>>> = {};

  // Working Class: +2 VP per Trade Union
  const wc = state.players.working;
  wc.vp += wc.unions.length * 2;
  why.working = { unions: wc.unions.length };

  // Middle Class: If operational MC companies > Prosperity, +1 Prosperity (+VP!)
  if (state.playerCount >= 3) {
    const mc = state.players.middle;
    const shops = state.companies.filter((c) => c.owner === 'middle' && isCompanyOperational(c)).length;
    const prosperityUp = shops > mc.prosperity;
    if (prosperityUp) gainProsperity(state, 'middle', 1);
    why.middle = { shops, prosperity: mc.prosperity, prosperityUp };
  }

  // Capitalist Class: Transfer Revenue -> Capital, score Wealth Track + (+3 VP per new space advanced!)
  const cap = state.players.capitalist;
  cap.money += cap.revenue;
  cap.revenue = 0;
  const step = capitalToWealthLevel(cap.money);
  const newSteps = Math.max(0, step - cap.wealthTrackPos);
  cap.wealthTrackPos += newSteps;
  cap.vp += step + newSteps * 3;
  why.capitalist = { saved: cap.money, step, newSteps };

  // State (4P): Unresolved Event penalties, 2-lowest Legitimacy VP, halve Legitimacy, Political Agenda!
  if (state.playerCount === 4) {
    const st = state.players.state;
    for (const ev of state.stateEvents) {
      for (const [k, delta] of Object.entries(ev.penaltyLegitimacy) as Array<[CivicRole, number]>) {
        adjustLegitimacy(state, k, delta);
      }
    }
    const missedEvents = state.stateEvents.map((ev) => ev.title);
    state.stateEvents = [];

    const trust = { ...st.legitimacy };
    const vals = Object.values(trust).sort((a, b) => a - b);
    st.vp += vals[0] + vals[1];

    // Halve all 3 legitimacy tracks rounded up
    for (const k of Object.keys(trust) as CivicRole[]) st.legitimacy[k] = Math.max(1, Math.ceil(trust[k] / 2));

    let agendaPoints = 0;
    if (state.stateAgenda) {
      for (const [pid, target] of Object.entries(state.stateAgenda.targets) as Array<[PolicyId, PolicySection]>) {
        if (state.policies[pid] === target) agendaPoints += 1;
      }
      st.vp += agendaPoints;
    }
    why.state = { trust, missedEvents, agendaPoints };
  }

  const scores: Partial<Record<RoleId, ClassScore>> = {};
  for (const r of state.turnOrder) {
    const total = state.players[r].vp;
    scores[r] = { ...why[r], gained: total - before[r], total };
  }
  state.phase = 'scoring';
  pushLog(
    state,
    null,
    `Points of round ${state.round}: ${state.turnOrder.map((r) => `{${r}} ${signed(scores[r]!.gained)}`).join(', ')}.`
  );
  pushScene(state, { kind: 'scoring', role: state.turnOrder[0], summary: '', scores });
}

export function continueFromScoring(prevState: HegemonyState): HegemonyState {
  if (prevState.phase !== 'scoring') return prevState;
  const state = cloneState(prevState);

  if (state.round >= 5) {
    finalizeGame(state);
    return state;
  }

  // Preparation Phase for Round + 1
  state.round += 1;
  state.actionTurn = 1;
  state.activeRoleIndex = 0;
  state.phase = 'action';
  state.demonstrationActive = false;

  // Pay 5 interest per active loan
  for (const r of state.turnOrder) {
    const p = state.players[r];
    if (p.loans > 0) {
      const interest = p.loans * 5;
      pushLog(state, null, `{${r}} paid ${interest} for ${p.loans === 1 ? 'a loan' : `${p.loans} loans`}.`);
      forcePayMandatory(state, r, interest, 'supply');
    }
    // Draw 5 cards (up to 7 hand)
    const need = Math.max(0, 7 - p.hand.length);
    drawCardsForPlayer(state, r, Math.min(5, need));
    p.usedFreeActionThisTurn = false;
  }

  // Immigration (Policy #7: A=0, B=1, C=2)
  const immCount = state.policies.immigration === 'A' ? 0 : state.policies.immigration === 'B' ? 1 : 2;
  const came = drawImmigration(state, immCount, state.playerCount >= 3 ? ['working', 'middle'] : ['working']);

  // Refresh Export card
  if (state.exportDeck.length > 0) {
    state.exportDeck.push(state.exportCard);
    state.exportCard = state.exportDeck.shift()!;
  }

  // Refresh State Events & Political Agenda (4P)
  if (state.playerCount === 4) {
    if (state.stateEventDeck.length < 2) {
      state.stateEventDeck = shuffleWithState(state, STATE_EVENT_DECK_BASE);
    }
    state.stateEvents = state.stateEventDeck.splice(0, 2);
    if (state.stateAgendaDeck.length === 0) {
      state.stateAgendaDeck = shuffleWithState(state, POLITICAL_AGENDA_DECK_BASE);
    }
    state.stateAgenda = state.stateAgendaDeck.shift() ?? null;
  }

  pushLog(
    state,
    null,
    `Round ${state.round} starts, with new cards for everybody. ${
      came.length ? `New workers came from abroad: ${listed(came)}.` : 'No new workers came from abroad.'
    }`
  );
  return state;
}

function finalizeGame(state: HegemonyState): void {
  const corePolicies: PolicyId[] = ['fiscal', 'labor', 'taxation', 'healthcare', 'education'];
  const countSection = (sec: PolicySection) => corePolicies.filter((pid) => state.policies[pid] === sec).length;

  const breakdown = {} as NonNullable<HegemonyState['finalBreakdown']>;

  for (const r of state.turnOrder) {
    const p = state.players[r];
    const baseVp = p.vp;
    let loanPenalty = 0;

    if (p.loans > 0) {
      if (r === 'capitalist') {
        loanPenalty = p.loans * 5;
      } else {
        const owed = p.loans * 55;
        const payable = Math.min(owed, Math.floor(p.money / 5) * 5);
        p.money -= payable;
        loanPenalty = Math.ceil((owed - payable) / 5);
      }
      p.loans = 0;
    }

    let policyVp = 0;
    let goodsVp = 0;
    let moneyVp = 0;

    if (r === 'working') {
      policyVp = ENDGAME_POLICY_VP_EXTREME[countSection('A')];
      moneyVp = Math.min(15, Math.floor(p.money / 10));
    } else if (r === 'state') {
      goodsVp =
        Math.floor(state.publicServices.health / 3) +
        Math.floor(state.publicServices.education / 3) +
        Math.floor(state.publicServices.influence / 3);
      moneyVp = Math.floor(p.money / 30);
    } else {
      policyVp = r === 'middle' ? ENDGAME_POLICY_VP_MIDDLE[countSection('B')] : ENDGAME_POLICY_VP_EXTREME[countSection('C')];
      goodsVp =
        Math.floor(p.goods.food / 2) +
        Math.floor(p.goods.luxury / 3) +
        Math.floor(p.goods.health / 3) +
        Math.floor(p.goods.education / 3);
      if (r === 'middle') moneyVp = Math.floor(p.money / 15);
    }

    const assetVp = goodsVp + moneyVp;
    const total = Math.max(0, baseVp + policyVp + assetVp - loanPenalty);
    p.vp = total;
    breakdown[r] = { baseVp, policyVp, assetVp, goodsVp, moneyVp, loanPenalty, total };
  }

  const ranked = [...state.turnOrder].sort((a, b) => state.players[b].vp - state.players[a].vp);
  state.winnerRole = ranked[0];
  state.finalBreakdown = breakdown;
  state.phase = 'game_over';
  pushLog(state, null, `The game is over. {${ranked[0]}} won with ${points(state.players[ranked[0]].vp)}.`);
}
