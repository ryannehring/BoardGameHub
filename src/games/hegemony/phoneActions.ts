/**
 * What the active class can do, as plain data for the phone layout: every basic and free action with
 * its choices and, when a choice is closed, the reason in words. Pure and read-only; the engine stays
 * the judge (phoneActions.test.ts checks that each lock agrees with it).
 */
import { HEGEMONY_CUTOUT_ASSETS } from './cutoutAssets';
import {
  GOOD_META,
  INDUSTRY_META,
  POLICY_DEFS,
  POLICY_ORDER,
  ROLE_META,
  getForeignImportPrice,
  getMinWageLevel,
  getPublicServicePrice,
} from './data';
import {
  getAdjacentSections,
  getOpenSlotForWorker,
  getPopulation,
  getStorageCap,
  getWorkersInIndustry,
  isCompanyOperational,
} from './engine';
import type {
  BasicActionPayload,
  CompanyInstance,
  FreeActionPayload,
  HegemonyState,
  Industry,
  MarketGoodType,
  PolicyId,
  PolicySection,
  RoleId,
  WageLevel,
  WorkerToken,
} from './types';

export const INDUSTRIES: Industry[] = ['agriculture', 'luxury', 'healthcare', 'education', 'media'];
export const GOODS: MarketGoodType[] = ['food', 'luxury', 'health', 'education'];
export const CIVIC: Array<'working' | 'middle' | 'capitalist'> = ['working', 'middle', 'capitalist'];
export type BuySource = 'public' | 'capitalist' | 'middle' | 'foreign';

const RES = HEGEMONY_CUTOUT_ASSETS.resources;

export type ActionKey =
  | 'assign_workers'
  | 'buy_goods'
  | 'form_union'
  | 'strike'
  | 'demonstration'
  | 'build_company'
  | 'extra_shift'
  | 'export_goods'
  | 'business_deal'
  | 'lobby'
  | 'sell_company'
  | 'state_event'
  | 'meet_mps'
  | 'campaign'
  | 'extra_tax'
  | 'propose_bill'
  | 'political_pressure'
  | 'use_healthcare'
  | 'use_luxury'
  | 'use_education'
  | 'adjust_wage'
  | 'adjust_price'
  | 'give_bonus'
  | 'buy_storage'
  | 'pay_off_loan';

export type PhoneTab = 'class' | 'jobs' | 'policies' | 'market' | 'state';

export interface PhoneOption {
  id: string;
  title: string;
  detail: string;
  img?: string;
  /** Printed reason this choice is closed, or null when it can be taken. */
  lock: string | null;
  /** Wording of the confirm button. */
  confirm: string;
  payload: BasicActionPayload | FreeActionPayload;
}

export interface PhoneActionDef {
  key: ActionKey;
  free: boolean;
  tab: PhoneTab;
  label: string;
  sub: string;
  options: PhoneOption[];
  /** Shown when there is nothing to choose from at all. */
  empty?: string;
}

/** Money a class can spend by choice: the Capitalist may use Capital and Revenue together. */
export function spendable(state: HegemonyState, role: RoleId): number {
  const p = state.players[role];
  return role === 'capitalist' ? p.money + p.revenue : p.money;
}

const short = (have: number, cost: number) => (have < cost ? `Costs ${cost}₻, you have ${have}₻` : null);

export function needsWorkers(co: CompanyInstance): number {
  return co.automated ? 0 : Math.max(0, co.slots.length - co.workers.length);
}

/** The slots still empty, in printed order (an unskilled slot can hold any worker). */
export function emptySlots(co: CompanyInstance): CompanyInstance['slots'] {
  const left = [...co.slots];
  for (const w of co.workers) {
    const exact = left.indexOf(w.skill);
    const at = exact >= 0 ? exact : left.indexOf('unskilled');
    if (at >= 0) left.splice(at, 1);
  }
  return left;
}

// ---------------------------------------------------------------- Workers

export interface Pick {
  workerId: string;
  companyUid: string;
}

/** The table as it will look after `picks`, so the next worker only sees slots that are still free. */
export function withPicks(state: HegemonyState, picks: Pick[]): HegemonyState {
  if (!picks.length) return state;
  let unemployed = [...state.unemployedWorkers];
  const companies = state.companies.map((c) => ({ ...c, workers: [...c.workers] }));
  for (const pick of picks) {
    const target = companies.find((c) => c.uid === pick.companyUid);
    let worker = unemployed.find((w) => w.id === pick.workerId);
    if (worker) unemployed = unemployed.filter((w) => w.id !== pick.workerId);
    for (const c of companies) {
      const inside = c.workers.find((w) => w.id === pick.workerId);
      if (inside) {
        worker = inside;
        c.workers = c.workers.filter((w) => w.id !== pick.workerId);
      } else if (c.bonusWorker?.id === pick.workerId) {
        worker = c.bonusWorker;
        c.bonusWorker = null;
      }
    }
    if (!worker || !target) continue;
    const moved = { ...worker, committed: true };
    if (getOpenSlotForWorker(target, worker).asBonus) target.bonusWorker = moved;
    else target.workers.push(moved);
  }
  return { ...state, unemployedWorkers: unemployed, companies };
}

export interface MovableWorker {
  worker: WorkerToken;
  /** Where the worker is now; null means unemployed. */
  from: CompanyInstance | null;
}

export function movableWorkers(state: HegemonyState, role: RoleId): MovableWorker[] {
  const out: MovableWorker[] = state.unemployedWorkers
    .filter((w) => w.owner === role)
    .map((worker) => ({ worker, from: null }));
  for (const c of state.companies) {
    for (const w of [...c.workers, ...(c.bonusWorker ? [c.bonusWorker] : [])]) {
      if (w.owner === role && !w.committed) out.push({ worker: w, from: c });
    }
  }
  return out;
}

export function openCompaniesFor(state: HegemonyState, m: MovableWorker): CompanyInstance[] {
  return state.companies.filter((c) => c.uid !== m.from?.uid && getOpenSlotForWorker(c, m.worker).open);
}

/**
 * The picks that still work on this table, in order (at most 3). A pick drops out when its worker can
 * no longer move or its job is gone, for example after the move that freed that job is taken back.
 */
export function validPicks(state: HegemonyState, role: RoleId, picks: Pick[]): Pick[] {
  const ok: Pick[] = [];
  for (const pick of picks) {
    if (ok.length >= 3) break;
    const sim = withPicks(state, ok);
    const m = movableWorkers(sim, role).find((x) => x.worker.id === pick.workerId);
    if (m && openCompaniesFor(sim, m).some((c) => c.uid === pick.companyUid)) ok.push(pick);
  }
  return ok;
}

// ---------------------------------------------------------------- Buying

export interface BuyOffer {
  source: BuySource;
  name: string;
  price: number;
  /** Units for sale; null when the supply never runs out. */
  stock: number | null;
  max: number;
  lock: string | null;
}

type Seller = Omit<BuyOffer, 'max' | 'lock'>;

export function sellersOf(state: HegemonyState, good: MarketGoodType): Seller[] {
  const out: Seller[] = [];
  if (good === 'health' || good === 'education') {
    out.push({
      source: 'public',
      name: 'Public Services',
      price: getPublicServicePrice(state.policies, good),
      stock: state.publicServices[good],
    });
  }
  out.push({
    source: 'capitalist',
    name: state.players.capitalist.name,
    price: state.players.capitalist.prices[good],
    stock: state.players.capitalist.goods[good],
  });
  if (state.playerCount >= 3) {
    out.push({
      source: 'middle',
      name: state.players.middle.name,
      price: state.players.middle.prices[good],
      stock: state.players.middle.goods[good],
    });
  }
  if (good === 'food' || good === 'luxury') {
    out.push({
      source: 'foreign',
      name: 'Foreign import',
      price: getForeignImportPrice(state.policies, good).total,
      stock: null,
    });
  }
  return out;
}

export function buyOffers(state: HegemonyState, role: RoleId, good: MarketGoodType): BuyOffer[] {
  if (role !== 'working' && role !== 'middle') return [];
  const pop = getPopulation(state, role);
  const cash = spendable(state, role);
  return sellersOf(state, good)
    .filter((s) => s.source !== role)
    .map((s) => {
      const afford = s.price === 0 ? pop : Math.floor(cash / s.price);
      const max = Math.max(0, Math.min(pop, s.stock ?? pop, afford));
      const lock = s.stock === 0 ? 'Sold out' : afford < 1 ? `One costs ${s.price}₻, you have ${cash}₻` : null;
      return { ...s, max, lock };
    });
}

// ---------------------------------------------------------------- Bills

export function billLock(state: HegemonyState, role: RoleId, policyId: PolicyId, target: PolicySection): string | null {
  const cur = state.policies[policyId];
  if (cur === target) return 'In force now';
  if (!getAdjacentSections(cur).includes(target)) return 'Policies move one step at a time';
  const bill = state.proposedBills.find((b) => b.policyId === policyId);
  if (bill) return `${state.players[bill.proposer].name} already has a bill here (→ ${bill.target})`;
  if (state.players[role].billMarkers <= 0) return 'All 3 of your bill markers are in use';
  return null;
}

// ---------------------------------------------------------------- Action lists

function basicActions(state: HegemonyState, role: RoleId): PhoneActionDef[] {
  const p = state.players[role];
  const cash = spendable(state, role);
  const defs: PhoneActionDef[] = [];
  const basic = (
    key: ActionKey,
    tab: PhoneTab,
    label: string,
    sub: string,
    options: Array<Omit<PhoneOption, 'payload'> & { payload: BasicActionPayload }>,
    empty?: string
  ) => defs.push({ key, tab, label, sub, options, empty, free: false });

  if (role === 'working' || role === 'middle') {
    const movers = movableWorkers(state, role);
    const anyOpen = movers.some((m) => openCompaniesFor(state, m).length > 0);
    basic('assign_workers', 'jobs', 'Assign workers', 'Send up to 3 workers to open jobs', [
      {
        id: 'assign',
        title: 'Assign workers',
        detail: '',
        confirm: 'Assign',
        lock: !movers.length
          ? 'All your workers are committed'
          : !anyOpen
          ? 'No open job fits your free workers'
          : null,
        payload: { kind: 'assign_workers', assignments: [] },
      },
    ]);
    basic(
      'buy_goods',
      'market',
      'Buy goods or services',
      `Up to ${getPopulation(state, role)} of one kind from one seller`,
      GOODS.flatMap((good) =>
        buyOffers(state, role, good).map((o) => ({
          id: `${good}:${o.source}`,
          title: `${GOOD_META[good].name} from ${o.name}`,
          detail: `${o.price}₻ each`,
          confirm: `Buy ${GOOD_META[good].name}`,
          lock: o.lock,
          payload: { kind: 'buy_goods' as const, good, source: o.source, qty: Math.max(1, o.max) },
        }))
      )
    );
  }

  if (role === 'working') {
    basic(
      'form_union',
      'jobs',
      'Form a trade union',
      '+2 VP and +1 Influence, needs 4 workers in one industry',
      INDUSTRIES.map((ind) => {
        const n = getWorkersInIndustry(state, 'working', ind);
        return {
          id: ind,
          title: `${INDUSTRY_META[ind].name} union`,
          detail: `${n} of 4 workers employed there`,
          confirm: `Form ${INDUSTRY_META[ind].name} union`,
          lock: p.unions.includes(ind)
            ? 'You already have this union'
            : n < 4
            ? `Needs ${4 - n} more worker${n === 3 ? '' : 's'} in ${INDUSTRY_META[ind].name}`
            : null,
          payload: { kind: 'form_union' as const, industry: ind },
        };
      })
    );
    basic(
      'strike',
      'jobs',
      'Strike at a company',
      'Stops production until the wage is L3 or a bonus is paid',
      state.companies
        .filter((c) => c.workers.some((w) => w.owner === 'working'))
        .map((c) => ({
          id: c.uid,
          title: c.name,
          detail: `${ROLE_META[c.owner].name} · wage L${c.wageLevel}`,
          img: c.image,
          confirm: `Strike at ${c.name}`,
          lock: c.strike
            ? 'Already on strike'
            : !c.active
            ? 'Closed under the fiscal policy'
            : c.automated
            ? 'Runs without workers'
            : c.wageLevel > 2
            ? 'Already pays the top wage (L3)'
            : !c.workers.some((w) => w.owner === 'working' && !w.committed)
            ? 'Your workers there are committed'
            : null,
          payload: { kind: 'strike' as const, companyUid: c.uid },
        })),
      'None of your workers has a job yet.'
    );
    const unemployed = state.unemployedWorkers.filter((w) => w.owner === 'working').length;
    const open = state.companies
      .filter((c) => c.active && !c.automated && c.owner !== 'middle')
      .reduce((acc, c) => acc + Math.max(0, c.slots.length - c.workers.length), 0);
    basic('demonstration', 'jobs', 'Demonstration', '+2 Influence and +2 VP', [
      {
        id: 'demo',
        title: 'Hold a demonstration',
        detail: `+2 Influence and +2 VP${state.playerCount === 4 ? '. The State loses 1 Legitimacy with you.' : '.'}`,
        confirm: 'Demonstrate',
        lock:
          unemployed < open + 2
            ? `Needs ${open + 2} unemployed workers (2 more than the ${open} open jobs), you have ${unemployed}`
            : null,
        payload: { kind: 'demonstration' },
      },
    ]);
  }

  if (role === 'capitalist' || role === 'middle') {
    const max = role === 'capitalist' ? 12 : 8;
    const full = state.companies.filter((c) => c.owner === role).length >= max;
    basic(
      'build_company',
      'market',
      'Build a company',
      'Opens with matching unemployed workers',
      (role === 'capitalist' ? state.capitalistMarket : state.middleMarket).map((m) => ({
        id: m.id,
        title: m.name,
        detail: `${m.cost}₻ · makes ${m.baseOutput} ${GOOD_META[m.produces].name} · ${
          m.automated
            ? 'automated, no workers'
            : `needs ${m.slots.map((s) => INDUSTRY_META[s].short).join(' + ')}${
                m.wages.some(Boolean) ? ` · wages ${m.wages.join('/')}₻` : ''
              }`
        }`,
        img: m.image,
        confirm: `Build ${m.name} for ${m.cost}₻`,
        lock: full ? `You already own ${max} companies` : short(cash, m.cost),
        payload: { kind: 'build_company' as const, defId: m.id },
      })),
      'No companies are for sale.'
    );
  }

  if (role === 'middle') {
    basic(
      'extra_shift',
      'jobs',
      'Extra shift',
      'One of your firms produces again right now',
      state.companies
        .filter((c) => c.owner === 'middle')
        .map((c) => ({
          id: c.uid,
          title: c.name,
          detail: `+${c.baseOutput + (c.bonusWorker ? c.middleBonusOutput ?? 0 : 0)} ${GOOD_META[c.produces].name}${
            c.bonusWorker ? `, pays the working class ${c.wages[c.wageLevel - 1]}₻` : ''
          }`,
          img: c.image,
          confirm: `Run a shift at ${c.name}`,
          lock: !isCompanyOperational(c)
            ? c.strike
              ? 'On strike'
              : 'Not fully staffed'
            : c.workers.every((w) => w.committed)
            ? 'Its workers are committed this round'
            : null,
          payload: { kind: 'extra_shift' as const, companyUid: c.uid },
        })),
      'You own no firms.'
    );
  }

  if (role !== 'working') {
    basic(
      'export_goods',
      'market',
      'Export goods',
      role === 'middle' ? 'Sell abroad for money and +1 VP' : 'Sell abroad for money',
      (role === 'state' ? (['health', 'education'] as MarketGoodType[]) : GOODS).map((g) => {
        const off = state.exportCard.offers[g];
        const have = role === 'state' ? state.publicServices[g as 'health' | 'education'] : p.goods[g];
        return {
          id: g,
          title: `${off.qty} ${GOOD_META[g].name} for ${off.payout}₻`,
          detail: `${role === 'state' ? 'Public Services hold' : 'You have'} ${have}`,
          img: RES[g],
          confirm: `Export ${off.qty} ${GOOD_META[g].name} for ${off.payout}₻`,
          lock: have < off.qty ? `Needs ${off.qty}, only ${have} in stock` : null,
          payload: { kind: 'export_goods' as const, good: g },
        };
      })
    );
  }

  if (role === 'capitalist') {
    basic(
      'business_deal',
      'market',
      'Business deal',
      'Buy a load of foreign goods',
      state.businessDeals.map((d) => {
        const total = d.cost + (state.policies.foreignTrade === 'C' ? 0 : d.tariff);
        const goods = Object.entries(d.goods) as Array<[MarketGoodType, number]>;
        const lost = goods.filter(([g, n]) => p.goods[g] + n > getStorageCap(p, g));
        return {
          id: d.id,
          title: d.name,
          detail: `${goods.map(([g, n]) => `${n} ${GOOD_META[g].name}`).join(' + ')} for ${total}₻${
            total > d.cost ? ` (tariff ${total - d.cost}₻ included)` : ''
          }${lost.length ? `. Not enough storage for all the ${lost.map(([g]) => GOOD_META[g].name).join(' and ')}.` : ''}`,
          confirm: `Take the deal for ${total}₻`,
          lock: short(cash, total),
          payload: { kind: 'business_deal' as const, dealId: d.id },
        };
      }),
      'No deals on offer while trade is protectionist (6A).'
    );
    basic('lobby', 'policies', 'Lobby', 'Pay 30₻ for 3 Influence', [
      {
        id: 'lobby',
        title: 'Lobby parliament',
        detail: 'Pay 30₻, gain 3 Influence.',
        img: RES.influence,
        confirm: 'Lobby for 30₻',
        lock: short(cash, 30),
        payload: { kind: 'lobby' },
      },
    ]);
  }

  if (role === 'state') {
    basic(
      'state_event',
      'state',
      'Resolve an event',
      'VP and Legitimacy, before it turns against you',
      state.stateEvents.map((ev) => {
        const g = ev.actionCostGood;
        const legit = CIVIC.filter((c) => ev.rewardLegitimacy[c])
          .map((c) => `+${ev.rewardLegitimacy[c]} ${ROLE_META[c].shortName}`)
          .join(', ');
        const goodShort =
          g && (g.good === 'health' || g.good === 'education') && state.publicServices[g.good] < g.qty
            ? `Needs ${g.qty} public ${GOOD_META[g.good].name}, only ${state.publicServices[g.good]} left`
            : null;
        return {
          id: ev.id,
          title: ev.title,
          detail: `${ev.description} Costs ${ev.actionCostMoney}₻${
            g ? ` + ${g.qty} ${GOOD_META[g.good].name}` : ''
          }. Gives +${ev.rewardVp} VP${legit ? ` and Legitimacy ${legit}` : ''}.`,
          confirm: `Resolve ${ev.title}`,
          lock: goodShort ?? short(cash, ev.actionCostMoney),
          payload: { kind: 'state_event' as const, eventId: ev.id },
        };
      }),
      'No events are open.'
    );
    basic(
      'meet_mps',
      'state',
      'Meet with MPs',
      'Give a class 2 Influence for +1 Legitimacy',
      CIVIC.map((c) => ({
        id: c,
        title: ROLE_META[c].name,
        detail: `Legitimacy ${p.legitimacy[c]} → ${Math.min(10, p.legitimacy[c] + 1)}. ${state.players[c].name} gets 2 Influence.`,
        confirm: `Meet the ${ROLE_META[c].shortName} MPs`,
        lock: p.goods.influence < 2 ? `Needs 2 Influence, you have ${p.goods.influence}` : null,
        payload: { kind: 'meet_mps' as const, targetRole: c },
      }))
    );
    const pull = Math.min(3, state.publicServices.influence);
    basic('campaign', 'state', 'Media campaign', 'Take up to 3 Influence from Public Services', [
      {
        id: 'campaign',
        title: 'Run a media campaign',
        detail: `Move ${pull} Influence from Public Services to yourself.`,
        img: RES.influence,
        confirm: `Take ${pull} Influence`,
        lock: pull <= 0 ? 'Public Services have no Influence left' : null,
        payload: { kind: 'campaign' },
      },
    ]);
    basic('extra_tax', 'state', 'Extra tax', '10₻ from every class, costs Legitimacy', [
      {
        id: 'tax',
        title: 'Levy an extra tax',
        detail: 'Every other class pays you 10₻. You lose 1 Legitimacy with each of your 2 lowest classes.',
        img: RES.money,
        confirm: 'Levy the tax',
        lock: null,
        payload: { kind: 'extra_tax' },
      },
    ]);
  }

  basic(
    'propose_bill',
    'policies',
    'Propose a bill',
    `Move a policy one step · ${p.billMarkers} of 3 markers left`,
    POLICY_ORDER.flatMap((pid) =>
      getAdjacentSections(state.policies[pid]).map((sec) => ({
        id: `${pid}:${sec}`,
        title: `${POLICY_DEFS[pid].name} → ${sec}`,
        detail: POLICY_DEFS[pid].sections[sec].summary,
        confirm: `Propose ${POLICY_DEFS[pid].number}${sec}`,
        lock: billLock(state, role, pid, sec),
        payload: { kind: 'propose_bill' as const, policyId: pid, target: sec },
      }))
    )
  );
  if (role !== 'state') {
    const add = Math.min(3, p.votingCubesReserve);
    basic('political_pressure', 'policies', 'Political pressure', 'Add 3 of your cubes to the voting bag', [
      {
        id: 'pressure',
        title: 'Apply political pressure',
        detail: `Put ${add} of your cubes into the voting bag (${p.votingCubesReserve} in reserve).`,
        img: HEGEMONY_CUTOUT_ASSETS.workers.votingCubes,
        confirm: `Add ${add} cubes`,
        lock: add <= 0 ? 'You have no voting cubes in reserve' : null,
        payload: { kind: 'political_pressure' },
      },
    ]);
  }
  if (role === 'capitalist' || role === 'middle') {
    basic(
      'sell_company',
      'jobs',
      'Sell a company',
      'Get its price back, its workers become unemployed',
      state.companies
        .filter((c) => c.owner === role)
        .map((c) => {
          const lost = c.workers.length + (c.bonusWorker ? 1 : 0);
          return {
            id: c.uid,
            title: c.name,
            detail: `+${c.cost}₻. ${
              lost === 0 ? 'No one loses a job' : lost === 1 ? '1 worker loses their job' : `${lost} workers lose their jobs`
            }.`,
            img: c.image,
            confirm: `Sell ${c.name} for ${c.cost}₻`,
            lock: null,
            payload: { kind: 'sell_company' as const, companyUid: c.uid },
          };
        }),
      'You own no companies.'
    );
  }
  return defs;
}

function freeActions(state: HegemonyState, role: RoleId): PhoneActionDef[] {
  const p = state.players[role];
  const cash = spendable(state, role);
  const used = p.usedFreeActionThisTurn ? 'Free action already used this turn' : null;
  const defs: PhoneActionDef[] = [];
  const free = (
    key: ActionKey,
    tab: PhoneTab,
    label: string,
    sub: string,
    options: Array<Omit<PhoneOption, 'payload'> & { payload: FreeActionPayload }>,
    empty?: string
  ) =>
    defs.push({ key, tab, label, sub, empty, free: true, options: options.map((o) => ({ ...o, lock: used ?? o.lock })) });

  if (role === 'working' || role === 'middle') {
    const pop = getPopulation(state, role);
    const lack = (g: MarketGoodType) =>
      p.goods[g] < pop ? `Needs ${pop} ${GOOD_META[g].name} (your population), you have ${p.goods[g]}` : null;
    free('use_healthcare', 'class', 'Use healthcare', `${pop} Health: new worker, +1 Prosperity, +2 VP`, [
      {
        id: 'health',
        title: 'Use healthcare',
        detail: `Spend ${pop} Health: gain an unskilled worker, +1 Prosperity and +2 VP on top of the Prosperity VP.`,
        img: RES.health,
        confirm: `Spend ${pop} Health`,
        lock: lack('health'),
        payload: { kind: 'use_healthcare' },
      },
    ]);
    free('use_luxury', 'class', 'Use luxury', `${pop} Luxury: +1 Prosperity`, [
      {
        id: 'luxury',
        title: 'Use luxury',
        detail: `Spend ${pop} Luxury: +1 Prosperity and its VP.`,
        img: RES.luxury,
        confirm: `Spend ${pop} Luxury`,
        lock: lack('luxury'),
        payload: { kind: 'use_luxury' },
      },
    ]);
    const pupil = state.unemployedWorkers.find((w) => w.owner === role && w.skill === 'unskilled');
    free(
      'use_education',
      'class',
      'Use education',
      `${pop} Education: train a worker, +1 Prosperity`,
      INDUSTRIES.map((ind) => ({
        id: ind,
        title: `Train for ${INDUSTRY_META[ind].name}`,
        detail: `Spend ${pop} Education: an unskilled unemployed worker becomes a ${INDUSTRY_META[ind].name} worker, +1 Prosperity.`,
        img: RES.education,
        confirm: `Train for ${INDUSTRY_META[ind].name}`,
        lock: lack('education') ?? (pupil ? null : 'You have no unskilled unemployed worker'),
        payload: { kind: 'use_education' as const, workerId: pupil?.id ?? '', targetSkill: ind },
      }))
    );
  }

  const wageFirms = state.companies.filter((c) => c.owner === role && c.active && !c.automated);
  if (role !== 'working') {
    const min = getMinWageLevel(state.policies);
    free(
      'adjust_wage',
      'jobs',
      'Set a wage',
      `Legal minimum is L${min}. L3 ends a strike and commits the workers`,
      wageFirms.flatMap((c) =>
        ([1, 2, 3] as WageLevel[]).map((lvl) => ({
          id: `${c.uid}:${lvl}`,
          title: `${c.name}: L${lvl} · ${c.wages[lvl - 1]}₻`,
          detail: `Now L${c.wageLevel} · ${c.wages[c.wageLevel - 1]}₻${
            lvl === 3 ? (c.strike ? '. Ends the strike and commits its workers.' : '. Commits its workers.') : ''
          }`,
          img: c.image,
          confirm: `Set wage to L${lvl}`,
          lock:
            lvl === c.wageLevel
              ? 'Current wage'
              : lvl < min
              ? `Below the legal minimum (L${min}, policy 2${state.policies.labor})`
              : null,
          payload: { kind: 'adjust_wage' as const, companyUid: c.uid, wageLevel: lvl },
        }))
      ),
      'You have no company that pays wages.'
    );
  }

  if (role === 'capitalist' || role === 'middle') {
    free(
      'adjust_price',
      'class',
      'Set a price',
      'What the other classes pay for your goods',
      GOODS.flatMap((g) =>
        (g === 'food' ? [9, 12, 15] : [5, 8, 10]).map((price) => ({
          id: `${g}:${price}`,
          title: `${GOOD_META[g].name}: ${price}₻`,
          detail: `Now ${p.prices[g]}₻ · ${p.goods[g]} in stock`,
          img: RES[g],
          confirm: `Sell ${GOOD_META[g].name} at ${price}₻`,
          lock: price === p.prices[g] ? 'Current price' : null,
          payload: { kind: 'adjust_price' as const, good: g, price },
        }))
      )
    );
  }
  if (role === 'capitalist') {
    free(
      'give_bonus',
      'jobs',
      'Pay a bonus',
      '5₻: ends a strike and commits the workers',
      state.companies
        .filter((c) => c.owner === 'capitalist' && c.workers.length > 0)
        .sort((a, b) => Number(b.strike) - Number(a.strike))
        .map((c) => ({
          id: c.uid,
          title: c.name,
          detail: c.strike ? 'On strike. The bonus ends it.' : 'Commits its workers, so they cannot leave or strike.',
          img: c.image,
          confirm: `Pay 5₻ at ${c.name}`,
          // Like "Current wage/price": the engine would still take the 5₻, but
          // there is nobody left to commit, so don't offer the no-op trap.
          lock:
            !c.strike && c.workers.every((w) => w.committed) && (!c.bonusWorker || c.bonusWorker.committed)
              ? 'Current workers are committed'
              : short(cash, 5),
          payload: { kind: 'give_bonus' as const, companyUid: c.uid },
        })),
      'None of your companies has workers.'
    );
    free(
      'buy_storage',
      'class',
      'Buy storage',
      '20₻ for 8 more space',
      GOODS.map((g) => ({
        id: g,
        title: `${GOOD_META[g].name} storage`,
        detail: `Holds ${getStorageCap(p, g)} now, ${getStorageCap(p, g) + 8} after. You have ${p.goods[g]}.`,
        img: RES[g],
        confirm: `Buy ${GOOD_META[g].name} storage for 20₻`,
        lock: short(cash, 20),
        payload: { kind: 'buy_storage' as const, good: g },
      }))
    );
  }
  if (p.loans > 0) {
    free('pay_off_loan', 'class', 'Pay off a loan', `50₻ each, you have ${p.loans}`, [
      {
        id: 'loan',
        title: 'Pay off a loan',
        detail: `Pay 50₻. ${p.loans - 1} left afterwards.`,
        img: RES.money,
        confirm: 'Pay 50₻',
        lock: short(cash, 50),
        payload: { kind: 'pay_off_loan' },
      },
    ]);
  }
  return defs;
}

export function phoneActions(state: HegemonyState, role: RoleId): PhoneActionDef[] {
  return [...basicActions(state, role), ...freeActions(state, role)];
}

/** Why the whole action is closed, or null when at least one choice is open. */
export function actionLock(def: PhoneActionDef): string | null {
  if (!def.options.length) return def.empty ?? 'Nothing to choose from';
  if (def.options.some((o) => !o.lock)) return null;
  const reasons = new Set(def.options.map((o) => o.lock));
  return reasons.size === 1 ? def.options[0].lock : 'Nothing available now, tap to see why';
}
