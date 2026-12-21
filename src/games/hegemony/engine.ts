import { stepMulberry32 } from '../../hub/random';
import {
  BUSINESS_DEAL_DECK_BASE,
  CAPITALIST_DECK_BASE,
  CAPITALIST_MARKET_COMPANIES,
  CAPITALIST_STARTER_COMPANIES,
  CAPITALIST_WEALTH_THRESHOLDS,
  capitalToWealthLevel,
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
  POLICY_DEFS,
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
import type {
  BasicActionPayload,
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
  RoundSummaryLine,
  WageLevel,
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

// ============================================================================
// INTERNAL MUTATION HELPERS
// ============================================================================

function pushLog(state: HegemonyState, text: string): void {
  state.log.unshift(`R${state.round} · ${text}`);
  if (state.log.length > 100) state.log.length = 100;
}

function emitCutscene(
  state: HegemonyState,
  kind: HegemonyCutsceneEvent['kind'],
  role: RoleId,
  summary: string
): void {
  const seq = (state.cutsceneSeq ?? 0) + 1;
  state.cutsceneSeq = seq;
  state.lastCutscene = { seq, kind, role, round: state.round, summary };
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
  target: 'working' | 'middle' | 'capitalist',
  delta: number
): void {
  if (state.playerCount < 4) return;
  const cur = state.players.state.legitimacy[target];
  state.players.state.legitimacy[target] = Math.max(1, Math.min(10, cur + delta));
}

function forcePayMandatory(
  state: HegemonyState,
  role: RoleId,
  amount: number,
  recipient: RoleId | 'supply' | 'state_treasury'
): void {
  if (amount <= 0) return;
  const p = state.players[role];
  let owed = amount;

  if (role === 'capitalist') {
    // Capitalist pays from Revenue first, then Capital, then takes 50₻ Loan into Capital
    const fromRev = Math.min(p.revenue, owed);
    p.revenue -= fromRev;
    owed -= fromRev;
    while (p.money < owed) {
      p.loans += 1;
      p.money += 50;
      pushLog(state, `${p.name} took a 50₻ Loan (Total: ${p.loans}).`);
    }
    p.money -= owed;
  } else if (role === 'state' && state.playerCount < 4) {
    state.automatedStateTreasury -= owed;
  } else {
    while (p.money < owed) {
      p.loans += 1;
      p.money += 50;
      pushLog(state, `${p.name} took a 50₻ Loan (Total: ${p.loans}).`);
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

function drawImmigration(state: HegemonyState, count: number, forRoles: ('working' | 'middle')[]): void {
  for (let i = 0; i < count; i++) {
    const card = state.immigrationDeck.shift();
    if (!card) break;
    state.immigrationDeck.push(card);
    if (forRoles.includes('working')) {
      state.unemployedWorkers.push(makeWorker(state, 'working', card.workingSkill));
    }
    if (forRoles.includes('middle') && state.playerCount >= 3) {
      state.unemployedWorkers.push(makeWorker(state, 'middle', card.middleSkill));
    }
  }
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

function triggerImfIntervention(state: HegemonyState, summary: RoundSummaryLine[]): void {
  if (state.playerCount < 4) return;
  const st = state.players.state;
  const limit = getStateLoanLimit(state.policies);
  if (st.loans < limit) return;

  // IMF Intervention! Force austerity policies (1C, 2C, 3A, 4B, 5C, 6B)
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

  const msg = 'IMF INTERVENTION! Austerity imposed (1C/2C/3A/4B/5C/6B), loans cleared, and State Legitimacy halved!';
  summary.push({ role: 'state', text: msg });
  pushLog(state, msg);
}

// ============================================================================
// CREATE GAME
// ============================================================================

export interface CreateHegemonyOptions {
  playerCount: 2 | 3 | 4;
  seats: Partial<Record<RoleId, { name: string; isAi: boolean }>>;
  seed: number;
}

export function createHegemonyGame(opts: CreateHegemonyOptions): HegemonyState {
  const { playerCount, seats, seed } = opts;
  const turnOrder: RoleId[] =
    playerCount === 2
      ? ['working', 'capitalist']
      : playerCount === 3
      ? ['working', 'middle', 'capitalist']
      : ['working', 'middle', 'capitalist', 'state'];

  const makePlayer = (role: RoleId): HegemonyPlayer => {
    const cfg = seats[role] ?? {
      name: ROLE_META[role].name,
      isAi: role !== turnOrder[0],
    };
    return {
      id: role,
      name: cfg.name.trim() || ROLE_META[role].name,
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
    lastPhaseSummary: [],
    log: [],
    winnerRole: null,
    finalBreakdown: null,
  };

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

  pushLog(
    state,
    `Hegemony started (${playerCount}P: ${turnOrder.map((r) => ROLE_META[r].shortName).join(' vs ')}). Policies: 1C/2B/3A/4B/5C/6B/7B (Tax Mult ×5).`
  );
  return state;
}

// ============================================================================
// TURN ADVANCEMENT & PHASE FLOW
// ============================================================================

function advanceActionTurn(state: HegemonyState): void {
  const curRole = getActiveRole(state);
  state.players[curRole].usedFreeActionThisTurn = false;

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

// ============================================================================
// PLAY ACTION CARD FOR ITS PRINTED EFFECT
// ============================================================================

export function playActionCardEffect(
  prevState: HegemonyState,
  role: RoleId,
  cardId: string
): HegemonyState {
  if (prevState.phase !== 'action' || prevState.activeElection) return prevState;
  if (getActiveRole(prevState) !== role) return prevState;

  const state = cloneState(prevState);
  const p = state.players[role];
  const idx = p.hand.findIndex((c) => c.id === cardId);
  if (idx < 0) return prevState;

  const [card] = p.hand.splice(idx, 1);
  p.discard.push(card);

  for (const eff of card.effects) {
    switch (eff.kind) {
      case 'gain_money': {
        let amt = eff.amount ?? 0;
        if (role === 'working' && card.title === 'Union Dues Windfall') {
          amt += p.unions.length * 5;
        }
        if (role === 'capitalist') p.revenue += amt;
        else p.money += amt;
        break;
      }
      case 'tax_subsidy': {
        p.money += eff.amount ?? 0;
        break;
      }
      case 'gain_influence': {
        p.goods.influence += eff.amount ?? 1;
        break;
      }
      case 'gain_vp': {
        p.vp += eff.amount ?? 1;
        break;
      }
      case 'gain_good': {
        const g = eff.good ?? 'food';
        if (g === 'influence') {
          p.goods.influence += eff.amount ?? 1;
        } else {
          const cap = getStorageCap(p, g);
          p.goods[g] = Math.min(cap, p.goods[g] + (eff.amount ?? 1));
        }
        break;
      }
      case 'gain_prosperity': {
        if (role === 'working' || role === 'middle') {
          gainProsperity(state, role, eff.amount ?? 1);
        }
        break;
      }
      case 'gain_legitimacy': {
        const amt = eff.amount ?? 1;
        if (eff.targetRole && eff.targetRole !== 'state') {
          adjustLegitimacy(state, eff.targetRole, amt);
        } else {
          adjustLegitimacy(state, 'working', amt);
          adjustLegitimacy(state, 'middle', amt);
          adjustLegitimacy(state, 'capitalist', amt);
        }
        break;
      }
      case 'add_voting_cubes': {
        if (role !== 'state') {
          const toAdd = Math.min(p.votingCubesReserve, eff.amount ?? 3);
          p.votingCubesReserve -= toAdd;
          state.votingBag[role] += toAdd;
        }
        break;
      }
      case 'spawn_worker': {
        if (role === 'working' || role === 'middle') {
          for (let k = 0; k < (eff.amount ?? 1); k++) {
            state.unemployedWorkers.push(makeWorker(state, role, 'unskilled'));
          }
        }
        break;
      }
      case 'install_machinery': {
        const target = state.companies.find(
          (c) => c.owner === 'capitalist' && c.active && !c.machinery && c.machineryBonus > 0
        );
        if (target) {
          target.machinery = true;
        } else {
          p.revenue += 15;
        }
        break;
      }
      case 'build_coop_farm': {
        const existingCoops = state.companies.filter((c) => c.defId === 'wc_coop_farm').length;
        if (existingCoops < 2) {
          const coop = instantiateCompany(COOP_FARM_DEF, `wc_coop_${existingCoops + 1}`, true);
          // Auto-staff up to 3 unskilled unemployed WC workers if available
          for (let k = 0; k < 3; k++) {
            const wi = state.unemployedWorkers.findIndex((w) => w.owner === 'working');
            if (wi >= 0) {
              const [w] = state.unemployedWorkers.splice(wi, 1);
              w.committed = true;
              coop.workers.push(w);
            }
          }
          state.companies.push(coop);
        } else {
          p.goods.food += 2;
        }
        break;
      }
      case 'strike_wave': {
        const target = state.companies.find(
          (c) =>
            c.active &&
            !c.strike &&
            !c.automated &&
            c.wageLevel <= 2 &&
            c.workers.some((w) => w.owner === 'working' && !w.committed)
        );
        if (target) {
          target.strike = true;
          emitCutscene(state, 'strike', role, `Strike wave halted production at ${target.name}.`);
        }
        break;
      }
      case 'public_investment': {
        const amt = eff.amount ?? 3;
        state.publicServices.health = Math.min(18, state.publicServices.health + amt);
        state.publicServices.education = Math.min(18, state.publicServices.education + amt);
        state.publicServices.influence = Math.min(12, state.publicServices.influence + 2);
        break;
      }
      default:
        break;
    }
  }

  pushLog(state, `${p.name} played "${card.title}" — ${card.effectText}`);
  advanceActionTurn(state);
  return state;
}

// ============================================================================
// DISCARD A CARD TO PERFORM A BASIC ACTION
// ============================================================================

export function performBasicAction(
  prevState: HegemonyState,
  role: RoleId,
  discardCardId: string,
  action: BasicActionPayload
): HegemonyState {
  if (prevState.phase !== 'action' || prevState.activeElection) return prevState;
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

      if (action.immediateVote) {
        p.goods.influence -= 1;
        pushLog(
          state,
          `${p.name} proposed ${POLICY_DEFS[action.policyId].name} → ${action.target} & spent 1 Influence for an IMMEDIATE VOTE!`
        );
        state.activeElection = createElection(state, action.policyId, action.target, role, true);
        // Do NOT advance turn yet; turn advances once the Immediate Vote resolves!
        return state;
      }

      state.proposedBills.push({ policyId: action.policyId, target: action.target, proposer: role });
      pushLog(
        state,
        `${p.name} proposed a Bill: ${POLICY_DEFS[action.policyId].name} (${current} → ${action.target}).`
      );
      advanceActionTurn(state);
      return state;
    }

    case 'assign_workers': {
      if (role !== 'working' && role !== 'middle') return prevState;
      if (action.assignments.length === 0 || action.assignments.length > 3) return prevState;
      let moved = 0;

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
        moved += 1;
      }

      if (moved === 0) return prevState;
      consumeCard();
      pushLog(state, `${p.name} assigned ${moved} Worker${moved > 1 ? 's' : ''} to companies.`);
      advanceActionTurn(state);
      return state;
    }

    case 'form_union': {
      if (role !== 'working') return prevState;
      if (!canFormUnion(state, action.industry)) return prevState;
      consumeCard();
      p.unions.push(action.industry);
      p.vp += 2;
      p.goods.influence += 1;
      const summary = `${p.name} formed the ${action.industry.toUpperCase()} Trade Union! (+2 VP, +1 Influence)`;
      pushLog(state, summary);
      emitCutscene(state, 'union', role, summary);
      advanceActionTurn(state);
      return state;
    }

    case 'buy_goods': {
      if (role !== 'working' && role !== 'middle') return prevState;
      const pop = getPopulation(state, role);
      const qty = Math.max(1, Math.min(pop, action.qty));
      let unitPrice = 0;

      if (action.source === 'capitalist') {
        const cap = state.players.capitalist;
        if (cap.goods[action.good] < qty) return prevState;
        unitPrice = cap.prices[action.good];
        if (!spendOptionalMoney(state, role, unitPrice * qty)) return prevState;
        cap.goods[action.good] -= qty;
        cap.revenue += unitPrice * qty;
      } else if (action.source === 'middle') {
        if (state.playerCount < 3 || role === 'middle') return prevState;
        const mid = state.players.middle;
        if (mid.goods[action.good] < qty) return prevState;
        unitPrice = mid.prices[action.good];
        if (!spendOptionalMoney(state, role, unitPrice * qty)) return prevState;
        mid.goods[action.good] -= qty;
        mid.money += unitPrice * qty;
      } else if (action.source === 'public') {
        if (action.good !== 'health' && action.good !== 'education') return prevState;
        if (state.publicServices[action.good] < qty) return prevState;
        unitPrice = getPublicServicePrice(state.policies, action.good);
        if (!spendOptionalMoney(state, role, unitPrice * qty)) return prevState;
        state.publicServices[action.good] -= qty;
        addStateTreasury(state, unitPrice * qty);
        // Official State Welfare bonus!
        if (state.playerCount === 4) {
          if (unitPrice === 5) state.players.state.vp += 1;
          else if (unitPrice === 0) {
            const legGain = Math.max(1, Math.floor(qty / 3));
            adjustLegitimacy(state, role, legGain);
          }
        }
      } else if (action.source === 'foreign') {
        if (action.good !== 'food' && action.good !== 'luxury') return prevState;
        const imp = getForeignImportPrice(state.policies, action.good);
        unitPrice = imp.total;
        if (!spendOptionalMoney(state, role, unitPrice * qty)) return prevState;
        addStateTreasury(state, imp.tariff * qty);
      } else {
        return prevState;
      }

      consumeCard();
      p.goods[action.good] += qty;
      pushLog(
        state,
        `${p.name} bought ${qty} ${action.good} from ${action.source} for ${unitPrice * qty}₻.`
      );
      advanceActionTurn(state);
      return state;
    }

    case 'strike': {
      if (role !== 'working') return prevState;
      const co = state.companies.find((c) => c.uid === action.companyUid);
      if (
        !co ||
        !co.active ||
        co.strike ||
        co.automated ||
        co.wageLevel > 2 ||
        !co.workers.some((w) => w.owner === 'working' && !w.committed)
      ) {
        return prevState;
      }
      consumeCard();
      co.strike = true;
      co.strike = true;
      const summary = `${p.name} called a STRIKE at ${co.name}! (Production halted until wage L3 or bonus)`;
      pushLog(state, summary);
      emitCutscene(state, 'strike', role, summary);
      advanceActionTurn(state);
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
      const summary = `${p.name} organized a mass DEMONSTRATION! (+2 Influence, +2 VP)`;
      pushLog(state, summary);
      emitCutscene(state, 'demonstration', role, summary);
      advanceActionTurn(state);
      return state;
    }

    case 'political_pressure': {
      if (role === 'state') return prevState;
      const toAdd = Math.min(p.votingCubesReserve, 3);
      if (toAdd <= 0) return prevState;
      consumeCard();
      p.votingCubesReserve -= toAdd;
      state.votingBag[role] += toAdd;
      pushLog(state, `${p.name} applied Political Pressure (+${toAdd} cubes into Voting Bag).`);
      advanceActionTurn(state);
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

      // Auto-hire matching unemployed workers right away (just like the official Build Company rule!)
      if (!newCo.automated) {
        const preferredOwner: ('working' | 'middle')[] =
          role === 'middle' ? ['middle'] : ['working', 'middle'];
        for (const req of newCo.slots) {
          const wi = state.unemployedWorkers.findIndex(
            (w) => preferredOwner.includes(w.owner) && canWorkerFillSlot(w, req)
          );
          if (wi >= 0) {
            const [w] = state.unemployedWorkers.splice(wi, 1);
            w.committed = true;
            newCo.workers.push(w);
          }
        }
        // Middle Class can also hire a Working Class bonus worker if available
        if (role === 'middle' && newCo.middleBonusWcSkill) {
          const wi = state.unemployedWorkers.findIndex(
            (w) => w.owner === 'working' && canWorkerFillSlot(w, newCo.middleBonusWcSkill!)
          );
          if (wi >= 0) {
            const [w] = state.unemployedWorkers.splice(wi, 1);
            w.committed = true;
            newCo.bonusWorker = w;
          }
        }
      }

      state.companies.push(newCo);
      pushLog(
        state,
        `${p.name} built ${newCo.name} (${def.cost}₻) — ${
          newCo.automated
            ? 'Automated!'
            : `${newCo.workers.length}/${newCo.slots.length} workers staffed`
        }.`
      );
      advanceActionTurn(state);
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
      if (role === 'capitalist') p.money += co.cost;
      else p.money += co.cost;
      pushLog(state, `${p.name} sold ${co.name} for +${co.cost}₻.`);
      advanceActionTurn(state);
      return state;
    }

    case 'export_goods': {
      if (role === 'working') return prevState;
      const offer = state.exportCard.offers[action.good];
      if (!offer) return prevState;
      if (role === 'state') {
        if (action.good !== 'health' && action.good !== 'education') return prevState;
        if (state.publicServices[action.good] < offer.qty) return prevState;
        consumeCard();
        state.publicServices[action.good] -= offer.qty;
        p.money += offer.payout;
      } else {
        if (p.goods[action.good] < offer.qty) return prevState;
        consumeCard();
        p.goods[action.good] -= offer.qty;
        if (role === 'capitalist') p.revenue += offer.payout;
        else {
          p.money += offer.payout;
          p.vp += 1; // Official MC Export +1 VP!
        }
      }
      pushLog(
        state,
        `${p.name} exported ${offer.qty} ${action.good} to Foreign Market for +${offer.payout}₻${
          role === 'middle' ? ' (+1 VP)' : ''
        }.`
      );
      advanceActionTurn(state);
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

      for (const [g, qty] of Object.entries(deal.goods) as Array<[MarketGoodType, number]>) {
        const cap = getStorageCap(p, g);
        p.goods[g] = Math.min(cap, p.goods[g] + qty);
      }
      pushLog(
        state,
        `${p.name} completed Business Deal "${deal.name}" (${deal.cost}₻${tariff > 0 ? ` + ${tariff}₻ tariff` : ''}).`
      );
      advanceActionTurn(state);
      return state;
    }

    case 'lobby': {
      if (role !== 'capitalist') return prevState;
      if (!spendOptionalMoney(state, 'capitalist', 30)) return prevState;
      consumeCard();
      p.goods.influence += 3;
      pushLog(state, `${p.name} lobbied Parliament (-30₻, +3 Influence).`);
      advanceActionTurn(state);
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
      if (co.produces === 'influence') {
        p.goods.influence += output;
      } else {
        p.goods[co.produces] = Math.min(getStorageCap(p, co.produces), p.goods[co.produces] + output);
      }
      pushLog(state, `${p.name} ran an Extra Shift at ${co.name} (+${output} ${co.produces}).`);
      advanceActionTurn(state);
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
      for (const [k, delta] of Object.entries(ev.rewardLegitimacy) as Array<['working' | 'middle' | 'capitalist', number]>) {
        adjustLegitimacy(state, k, delta);
      }
      pushLog(state, `${p.name} resolved Event "${ev.title}" (+${ev.rewardVp} VP & Legitimacy).`);
      advanceActionTurn(state);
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
        `${p.name} met with ${ROLE_META[action.targetRole].name} MPs (gave 2 Influence, +1 Legitimacy).`
      );
      advanceActionTurn(state);
      return state;
    }

    case 'extra_tax': {
      if (role !== 'state') return prevState;
      consumeCard();
      for (const other of state.turnOrder) {
        if (other !== 'state') forcePayMandatory(state, other, 10, 'state');
      }
      // Lose 1 Legitimacy with the 2 lowest legitimacy classes
      const sorted: ('working' | 'middle' | 'capitalist')[] = ['working', 'middle', 'capitalist'];
      sorted.sort((a, b) => p.legitimacy[a] - p.legitimacy[b]);
      adjustLegitimacy(state, sorted[0], -1);
      adjustLegitimacy(state, sorted[1], -1);
      pushLog(state, `${p.name} levied an Extra Tax (+10₻ from each class, -1 Legitimacy to 2 lowest).`);
      advanceActionTurn(state);
      return state;
    }

    case 'campaign': {
      if (role !== 'state') return prevState;
      const pull = Math.min(3, state.publicServices.influence);
      if (pull <= 0) return prevState;
      consumeCard();
      state.publicServices.influence -= pull;
      p.goods.influence += pull;
      pushLog(state, `${p.name} ran a Media Campaign (+${pull} personal Influence from Public Services).`);
      advanceActionTurn(state);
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
  const p = state.players[role];

  switch (action.kind) {
    case 'use_healthcare': {
      if (role !== 'working' && role !== 'middle') return prevState;
      const pop = getPopulation(state, role);
      if (p.goods.health < pop) return prevState;
      p.goods.health -= pop;
      state.unemployedWorkers.push(makeWorker(state, role, 'unskilled'));
      const vpGain = gainProsperity(state, role, 1);
      p.vp += 2;
      p.usedFreeActionThisTurn = true;
      pushLog(state, `${p.name} used ${pop} Health (+1 Worker, +1 Prosperity, +${vpGain + 2} VP).`);
      return state;
    }

    case 'use_education': {
      if (role !== 'working' && role !== 'middle') return prevState;
      const pop = getPopulation(state, role);
      if (p.goods.education < pop) return prevState;
      const w =
        state.unemployedWorkers.find((x) => x.id === action.workerId && x.owner === role && x.skill === 'unskilled') ??
        state.unemployedWorkers.find((x) => x.owner === role && x.skill === 'unskilled');
      if (!w) return prevState;
      p.goods.education -= pop;
      w.skill = action.targetSkill;
      const vpGain = gainProsperity(state, role, 1);
      p.usedFreeActionThisTurn = true;
      pushLog(state, `${p.name} used ${pop} Education (upgraded worker → ${action.targetSkill}, +${vpGain} VP).`);
      return state;
    }

    case 'use_luxury': {
      if (role !== 'working' && role !== 'middle') return prevState;
      const pop = getPopulation(state, role);
      if (p.goods.luxury < pop) return prevState;
      p.goods.luxury -= pop;
      const vpGain = gainProsperity(state, role, 1);
      p.usedFreeActionThisTurn = true;
      pushLog(state, `${p.name} used ${pop} Luxury (+1 Prosperity, +${vpGain} VP).`);
      return state;
    }

    case 'adjust_price': {
      if (role !== 'capitalist' && role !== 'middle') return prevState;
      const valid = action.good === 'food' ? [9, 12, 15] : [5, 8, 10];
      if (!valid.includes(action.price)) return prevState;
      (p.prices as Record<MarketGoodType, number>)[action.good] = action.price;
      p.usedFreeActionThisTurn = true;
      pushLog(state, `${p.name} set ${action.good} price to ${action.price}₻.`);
      return state;
    }

    case 'adjust_wage': {
      const co = state.companies.find((c) => c.uid === action.companyUid && c.owner === role);
      if (!co || !co.active || co.automated) return prevState;
      const minW = getMinWageLevel(state.policies);
      if (action.wageLevel < minW) return prevState;
      co.wageLevel = action.wageLevel;
      if (action.wageLevel === 3) {
        co.strike = false;
        for (const w of co.workers) w.committed = true;
      }
      p.usedFreeActionThisTurn = true;
      pushLog(state, `${p.name} adjusted ${co.name} wage to L${action.wageLevel} (${co.wages[action.wageLevel - 1]}₻).`);
      return state;
    }

    case 'give_bonus': {
      if (role !== 'capitalist') return prevState;
      const co = state.companies.find((c) => c.uid === action.companyUid && c.owner === 'capitalist');
      if (!co || co.workers.length === 0) return prevState;
      if (!spendOptionalMoney(state, 'capitalist', 5)) return prevState;
      const workerOwner = co.workers[0].owner;
      state.players[workerOwner].money += 5;
      co.strike = false;
      for (const w of co.workers) w.committed = true;
      p.usedFreeActionThisTurn = true;
      pushLog(state, `${p.name} paid a 5₻ Bonus at ${co.name} (workers committed & strike cleared).`);
      return state;
    }

    case 'buy_storage': {
      if (role !== 'capitalist') return prevState;
      if (!spendOptionalMoney(state, 'capitalist', 20)) return prevState;
      p.extraStorage[action.good] = (p.extraStorage[action.good] ?? 0) + 1;
      p.usedFreeActionThisTurn = true;
      pushLog(state, `${p.name} expanded ${action.good} Storage (+8 capacity for 20₻).`);
      return state;
    }

    case 'pay_off_loan': {
      if (p.loans <= 0) return prevState;
      if (!spendOptionalMoney(state, role, 50)) return prevState;
      p.loans -= 1;
      p.usedFreeActionThisTurn = true;
      pushLog(state, `${p.name} paid off a 50₻ Loan! (Remaining: ${p.loans})`);
      return state;
    }
  }
}

// ============================================================================
// PRODUCTION PHASE (Reverse Order: State -> Capitalist -> Middle -> Working)
// ============================================================================

function runProductionPhase(state: HegemonyState): void {
  const summary: RoundSummaryLine[] = [];
  summary.push({ role: 'system', text: `=== ROUND ${state.round} PRODUCTION PHASE ===` });

  // 1. Companies produce & pay wages
  for (const co of state.companies) {
    if (!isCompanyOperational(co)) continue;

    // Pay wages
    if (!co.automated && co.owner !== 'working') {
      const wage = co.wages[co.wageLevel - 1];
      if (co.owner === 'middle') {
        if (co.bonusWorker && wage > 0) {
          forcePayMandatory(state, 'middle', wage, 'working');
        }
      } else if (co.workers.length > 0 && wage > 0) {
        // Split proportionally if mixed WC/MC, or pay single owner
        const wcCount = co.workers.filter((w) => w.owner === 'working').length;
        const mcCount = co.workers.filter((w) => w.owner === 'middle').length;
        if (wcCount > 0 && mcCount === 0) {
          forcePayMandatory(state, co.owner, wage, 'working');
        } else if (mcCount > 0 && wcCount === 0) {
          forcePayMandatory(state, co.owner, wage, 'middle');
        } else {
          const wcShare = Math.round((wage * wcCount) / co.workers.length);
          forcePayMandatory(state, co.owner, wcShare, 'working');
          forcePayMandatory(state, co.owner, wage - wcShare, 'middle');
        }
      }
    }

    // Produce goods/services
    let qty = co.baseOutput;
    if (co.machinery) qty += co.machineryBonus;
    if (co.owner === 'middle' && co.bonusWorker) qty += co.middleBonusOutput ?? 0;

    if (co.owner === 'state') {
      if (co.produces === 'health' || co.produces === 'education' || co.produces === 'influence') {
        const cap = qty + 6;
        state.publicServices[co.produces] = Math.min(cap, state.publicServices[co.produces] + qty);
      }
    } else {
      const ownerP = state.players[co.owner];
      if (co.produces === 'influence') {
        ownerP.goods.influence += qty;
      } else {
        const cap = getStorageCap(ownerP, co.produces);
        ownerP.goods[co.produces] = Math.min(cap, ownerP.goods[co.produces] + qty);
      }
    }
  }

  // Working Class Trade Unions produce +1 Influence each
  const wc = state.players.working;
  if (wc.unions.length > 0) {
    wc.goods.influence += wc.unions.length;
    summary.push({ role: 'working', text: `Trade Unions generated +${wc.unions.length} Influence.` });
  }

  // Clear strikes & committed workers after production
  for (const co of state.companies) {
    co.strike = false;
    for (const w of co.workers) w.committed = false;
    if (co.bonusWorker) co.bonusWorker.committed = false;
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
    let spent = 0;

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
        forcePayMandatory(state, r, take * best.price, 'capitalist');
        spent += take * best.price;
        remaining -= take;
      } else if (best.src === 'middle') {
        const take = Math.min(remaining, state.players.middle.goods.food);
        state.players.middle.goods.food -= take;
        forcePayMandatory(state, r, take * best.price, 'middle');
        spent += take * best.price;
        remaining -= take;
      } else {
        forcePayMandatory(state, r, remaining * best.price, 'supply');
        addStateTreasury(state, remaining * best.tariff);
        spent += remaining * best.price;
        remaining = 0;
      }
    }
    summary.push({
      role: r,
      text: `Covered ${pop} Food needs (${ownUsed} stored, paid ${spent}₻ for rest).`,
    });
  }

  // 3. Pay Taxes to State Treasury
  const taxMult = computeTaxMultiplier(state.policies);
  const incRate = INCOME_TAX_TABLE[state.policies.labor][state.policies.taxation];

  // Capitalist Employment + Corporate Tax
  const capOps = state.companies.filter((c) => c.owner === 'capitalist' && isCompanyOperational(c)).length;
  const capEmpTax = capOps * taxMult;
  const capCorpTax = getCorporateTax(state.players.capitalist.revenue, state.policies.taxation);
  forcePayMandatory(state, 'capitalist', capEmpTax + capCorpTax, 'state_treasury');
  summary.push({
    role: 'capitalist',
    text: `Paid ${capEmpTax}₻ Employment Tax (${capOps}×${taxMult}) + ${capCorpTax}₻ Corporate Tax.`,
  });

  // Middle Class Taxes
  if (state.playerCount >= 3) {
    const mcOwnOps = state.companies.filter((c) => c.owner === 'middle' && isCompanyOperational(c)).length;
    const mcExtCos = state.companies.filter(
      (c) => c.owner !== 'middle' && c.active && c.workers.some((w) => w.owner === 'middle')
    ).length;
    const mcTax = mcOwnOps * taxMult + mcExtCos * incRate;
    forcePayMandatory(state, 'middle', mcTax, 'state_treasury');
    summary.push({
      role: 'middle',
      text: `Paid ${mcTax}₻ Tax (${mcOwnOps}×${taxMult} Emp + ${mcExtCos}×${incRate} Inc).`,
    });
  }

  // Working Class Income Tax
  const wcPop = getPopulation(state, 'working');
  const wcTax = wcPop * incRate;
  forcePayMandatory(state, 'working', wcTax, 'state_treasury');
  summary.push({
    role: 'working',
    text: `Paid ${wcTax}₻ Income Tax (${wcPop} Pop × ${incRate}₻).`,
  });

  // IMF Intervention check for 4P State
  triggerImfIntervention(state, summary);

  state.lastPhaseSummary = summary;
  state.phase = 'production';
  pushLog(state, `Round ${state.round} Production & Taxes complete (Tax Multiplier ×${taxMult}).`);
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

function draw5CubesFromBag(state: HegemonyState): ('working' | 'middle' | 'capitalist')[] {
  const drawOne = (): 'working' | 'middle' | 'capitalist' | null => {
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

  const drawn: ('working' | 'middle' | 'capitalist')[] = [];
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
  const addCubes = (r: 'working' | 'middle' | 'capitalist', qty: number) => {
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

function createElection(
  state: HegemonyState,
  policyId: PolicyId,
  targetSection: PolicySection,
  proposer: RoleId,
  immediate: boolean
): ElectionState {
  const stances: Record<RoleId, 'favor' | 'against'> = {
    working: defaultStanceForPolicy(state, 'working', policyId, targetSection, proposer),
    middle: defaultStanceForPolicy(state, 'middle', policyId, targetSection, proposer),
    capitalist: defaultStanceForPolicy(state, 'capitalist', policyId, targetSection, proposer),
    state: defaultStanceForPolicy(state, 'state', policyId, targetSection, proposer),
  };
  const drawnCubes = draw5CubesFromBag(state);
  const influenceBids: Partial<Record<RoleId, number>> = {};
  const confirmedRoles: RoleId[] = [];

  // Auto-decide AI influence bids right away!
  for (const r of state.turnOrder) {
    if (state.players[r].isAi) {
      const p = state.players[r];
      const wantsPass = stances[r] === 'favor';
      const wantsSpend = p.goods.influence > 0 && (r === proposer || (wantsPass && p.goods.influence >= 2));
      influenceBids[r] = wantsSpend ? Math.min(2, p.goods.influence) : 0;
      confirmedRoles.push(r);
    }
  }

  return {
    policyId,
    fromSection: state.policies[policyId],
    targetSection,
    proposer,
    stances,
    drawnCubes,
    influenceBids,
    confirmedRoles,
    immediate,
  };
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
  if (!prevState.activeElection) return prevState;
  const state = cloneState(prevState);
  const el = state.activeElection!;
  const p = state.players[role];
  const clampedBid = Math.max(0, Math.min(p.goods.influence, Math.floor(influenceBid)));

  el.stances[role] = role === el.proposer ? 'favor' : stance;
  el.influenceBids[role] = clampedBid;
  if (!el.confirmedRoles.includes(role)) {
    el.confirmedRoles.push(role);
  }

  // If all active roles have confirmed, resolve immediately!
  const allConfirmed = state.turnOrder.every((r) => el.confirmedRoles.includes(r));
  if (allConfirmed) {
    resolveActiveElection(state);
  }
  return state;
}

export function forceResolveElection(prevState: HegemonyState): HegemonyState {
  if (!prevState.activeElection) return prevState;
  const state = cloneState(prevState);
  resolveActiveElection(state);
  return state;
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
    state.players[el.proposer].vp += 3;

    // Award +1 VP to supporting players who contributed at least 1 vote
    for (const r of state.turnOrder) {
      if (r === el.proposer || el.stances[r] !== 'favor') continue;
      const contributedCube = r !== 'state' && el.drawnCubes.includes(r);
      const contributedInf = (el.influenceBids[r] ?? 0) > 0;
      if (contributedCube || contributedInf) {
        state.players[r].vp += 1;
      }
    }
    const summary = `BILL PASSED (${tally.favor}–${tally.against}${tieBrokenByProposer ? ', tie broken with 1 Influence' : ''}): ${POLICY_DEFS[el.policyId].name} shifted ${el.fromSection} → ${el.targetSection}! ${state.players[el.proposer].name} +3 VP.`;
    pushLog(state, summary);
    emitCutscene(state, 'election', el.proposer, summary);
  } else {
    const summary = `BILL REJECTED (${tally.favor}–${tally.against}): ${POLICY_DEFS[el.policyId].name} stays at ${el.fromSection}.`;
    pushLog(state, summary);
    emitCutscene(state, 'election', el.proposer, summary);
  }

  const wasImmediate = el.immediate;
  state.activeElection = null;

  if (wasImmediate) {
    advanceActionTurn(state);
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
    state.activeElection = createElection(state, next.policyId, next.target, next.proposer, false);
    // If all players are AI (e.g., automated test / AI-only), resolve right away
    if (state.turnOrder.every((r) => state.activeElection!.confirmedRoles.includes(r))) {
      resolveActiveElection(state);
    }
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
  const summary: RoundSummaryLine[] = [];
  summary.push({ role: 'system', text: `=== ROUND ${state.round} SCORING PHASE ===` });

  // Working Class: +2 VP per Trade Union
  const wc = state.players.working;
  const wcUnionVp = wc.unions.length * 2;
  wc.vp += wcUnionVp;
  summary.push({
    role: 'working',
    text: `Trade Unions (${wc.unions.length}): +${wcUnionVp} VP (Prosperity Lv ${wc.prosperity}).`,
  });

  // Middle Class: If operational MC companies > Prosperity, +1 Prosperity (+VP!)
  if (state.playerCount >= 3) {
    const mc = state.players.middle;
    const mcOps = state.companies.filter((c) => c.owner === 'middle' && isCompanyOperational(c)).length;
    if (mcOps > mc.prosperity) {
      const gained = gainProsperity(state, 'middle', 1);
      summary.push({
        role: 'middle',
        text: `${mcOps} operational firms > Prosperity ${mc.prosperity - 1} → +1 Prosperity (+${gained} VP)!`,
      });
    } else {
      summary.push({
        role: 'middle',
        text: `${mcOps} operational firms (Prosperity Lv ${mc.prosperity}).`,
      });
    }
  }

  // Capitalist Class: Transfer Revenue -> Capital, score Wealth Track + (+3 VP per new space advanced!)
  const cap = state.players.capitalist;
  cap.money += cap.revenue;
  cap.revenue = 0;
  const newWealthLvl = capitalToWealthLevel(cap.money);
  const advanceSpaces = Math.max(0, newWealthLvl - cap.wealthTrackPos);
  if (advanceSpaces > 0) cap.wealthTrackPos = newWealthLvl;
  const capRoundVp = newWealthLvl + advanceSpaces * 3;
  cap.vp += capRoundVp;
  summary.push({
    role: 'capitalist',
    text: `Capital ${cap.money}₻ (Lv ${newWealthLvl} ≥ ${CAPITALIST_WEALTH_THRESHOLDS[newWealthLvl]}₻): +${newWealthLvl} VP${
      advanceSpaces > 0 ? ` + ${advanceSpaces * 3} VP Wealth advance` : ''
    }!`,
  });

  // State (4P): Unresolved Event penalties, 2-lowest Legitimacy VP, halve Legitimacy, Political Agenda!
  if (state.playerCount === 4) {
    const st = state.players.state;
    for (const ev of state.stateEvents) {
      for (const [k, delta] of Object.entries(ev.penaltyLegitimacy) as Array<['working' | 'middle' | 'capitalist', number]>) {
        adjustLegitimacy(state, k, delta);
      }
      summary.push({ role: 'state', text: `Unresolved Event "${ev.title}" penalized Legitimacy!` });
    }
    state.stateEvents = [];

    const vals = [st.legitimacy.working, st.legitimacy.middle, st.legitimacy.capitalist].sort((a, b) => a - b);
    const legVp = vals[0] + vals[1];
    st.vp += legVp;

    // Halve all 3 legitimacy tracks rounded up
    st.legitimacy.working = Math.max(1, Math.ceil(st.legitimacy.working / 2));
    st.legitimacy.middle = Math.max(1, Math.ceil(st.legitimacy.middle / 2));
    st.legitimacy.capitalist = Math.max(1, Math.ceil(st.legitimacy.capitalist / 2));

    let agendaVp = 0;
    if (state.stateAgenda) {
      for (const [pid, target] of Object.entries(state.stateAgenda.targets) as Array<[PolicyId, PolicySection]>) {
        if (state.policies[pid] === target) agendaVp += 1;
      }
      st.vp += agendaVp;
    }
    summary.push({
      role: 'state',
      text: `Legitimacy (2 lowest = ${vals[0]}+${vals[1]}): +${legVp} VP • Political Agenda: +${agendaVp} VP.`,
    });
  }

  state.lastPhaseSummary = summary;
  state.phase = 'scoring';
  pushLog(state, `Round ${state.round} Scoring complete.`);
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

  // Pay 5₻ loan interest per active loan
  for (const r of state.turnOrder) {
    const p = state.players[r];
    if (p.loans > 0) {
      forcePayMandatory(state, r, p.loans * 5, 'supply');
    }
    // Draw 5 cards (up to 7 hand)
    const need = Math.max(0, 7 - p.hand.length);
    drawCardsForPlayer(state, r, Math.min(5, need));
    p.usedFreeActionThisTurn = false;
  }

  // Immigration (Policy #7: A=0, B=1, C=2)
  const immCount = state.policies.immigration === 'A' ? 0 : state.policies.immigration === 'B' ? 1 : 2;
  if (immCount > 0) {
    drawImmigration(state, immCount, state.playerCount >= 3 ? ['working', 'middle'] : ['working']);
  }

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

  pushLog(state, `=== ROUND ${state.round}/5 BEGINS === (+${immCount} Immigration, new Export & cards drawn).`);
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
    let assetVp = 0;

    if (r === 'working') {
      policyVp = ENDGAME_POLICY_VP_EXTREME[countSection('A')];
      assetVp = Math.min(15, Math.floor(p.money / 10));
    } else if (r === 'middle') {
      policyVp = ENDGAME_POLICY_VP_MIDDLE[countSection('B')];
      const goodsVp =
        Math.floor(p.goods.food / 2) +
        Math.floor(p.goods.luxury / 3) +
        Math.floor(p.goods.health / 3) +
        Math.floor(p.goods.education / 3);
      assetVp = goodsVp + Math.floor(p.money / 15);
    } else if (r === 'capitalist') {
      policyVp = ENDGAME_POLICY_VP_EXTREME[countSection('C')];
      assetVp =
        Math.floor(p.goods.food / 2) +
        Math.floor(p.goods.luxury / 3) +
        Math.floor(p.goods.health / 3) +
        Math.floor(p.goods.education / 3);
    } else {
      assetVp =
        Math.floor(state.publicServices.health / 3) +
        Math.floor(state.publicServices.education / 3) +
        Math.floor(state.publicServices.influence / 3) +
        Math.floor(p.money / 30);
    }

    const total = Math.max(0, baseVp + policyVp + assetVp - loanPenalty);
    p.vp = total;
    breakdown[r] = { baseVp, policyVp, assetVp, loanPenalty, total };
  }

  const ranked = [...state.turnOrder].sort((a, b) => state.players[b].vp - state.players[a].vp);
  state.winnerRole = ranked[0];
  state.finalBreakdown = breakdown;
  state.phase = 'game_over';
  pushLog(state, `GAME OVER! ${state.players[ranked[0]].name} wins Hegemony with ${state.players[ranked[0]].vp} VP!`);
}
