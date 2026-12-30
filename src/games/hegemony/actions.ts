/**
 * What a class can do, as plain data for the phone and the laptop: every basic and free action with its
 * choices and, when a choice is closed, the reason in words. Pure and read-only; the engine stays the
 * judge (actions.test.ts checks that each lock agrees with it).
 */
import { HEGEMONY_CUTOUT_ASSETS } from './cutoutAssets';
import {
  COOP_FARM_DEF,
  getForeignImportPrice,
  getMinWageLevel,
  getPublicServicePrice,
  GOOD_META,
  HEGEMONY_ASSETS,
  INDUSTRY_META,
  MIDDLE_PROSPERITY_VP,
  POLICY_ORDER,
  ROLE_META,
  WORKING_PROSPERITY_VP,
} from './data';
import {
  canStrike,
  firstStaff,
  getAdjacentSections,
  getOpenSlotForWorker,
  getPopulation,
  getStorageCap,
  getWorkersInIndustry,
  isCompanyOperational,
  lowestTrust,
  takesMachine,
} from './engine';
import type {
  BasicActionPayload,
  BuySource,
  CivicRole,
  CompanyDef,
  CompanyInstance,
  FreeActionPayload,
  HegemonyCard,
  HegemonyState,
  Industry,
  MarketGoodType,
  PolicyId,
  PolicySection,
  RoleId,
  WageLevel,
  WorkerToken,
} from './types';
import {
  CLASS_NAME,
  GOOD_WORD,
  lawChange,
  lawName,
  lawText,
  listed,
  money,
  outputOf,
  plural,
  points,
  SKILL_WORD,
  staffWords,
  upper,
  WAGE_WORD,
} from './words';

export const INDUSTRIES: Industry[] = ['agriculture', 'luxury', 'healthcare', 'education', 'media'];
export const GOODS: MarketGoodType[] = ['food', 'luxury', 'health', 'education'];
export const CIVIC: CivicRole[] = ['working', 'middle', 'capitalist'];

const RES = HEGEMONY_CUTOUT_ASSETS.resources;
const PEOPLE = HEGEMONY_CUTOUT_ASSETS.workers;

export type ActionKey = BasicActionPayload['kind'] | FreeActionPayload['kind'];

export type TabId = 'class' | 'jobs' | 'policies' | 'market' | 'state';

export interface ActionOption {
  id: string;
  title: string;
  detail: string;
  img?: string;
  /** Printed reason this choice is closed, or null when it can be taken. */
  lock: string | null;
  /** This is how it is already. The engine would allow it, but it changes nothing. */
  current?: boolean;
  /** Wording of the confirm button. */
  confirm: string;
  payload: BasicActionPayload | FreeActionPayload;
}

export interface ActionDef {
  key: ActionKey;
  free: boolean;
  tab: TabId;
  label: string;
  sub: string;
  img: string;
  options: ActionOption[];
  /** Shown when there is nothing to choose from at all. */
  empty?: string;
}

/** Money a class can spend by choice: the Capitalists may use income and savings together. */
export function spendable(state: HegemonyState, role: RoleId): number {
  const p = state.players[role];
  return role === 'capitalist' ? p.money + p.revenue : p.money;
}

const short = (have: number, cost: number) => (have < cost ? `Costs ${cost}, you have ${money(have)}` : null);

/** "Rose", or "the Capitalists" for a computer in the middle of a sentence. */
export const nameIn = (state: HegemonyState, role: RoleId): string => state.players[role].name.replace(/^The /, 'the ');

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
  /** In the middle of a sentence: "from Rose", "from the State", "from abroad". */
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
      name: 'the State',
      price: getPublicServicePrice(state.policies, good),
      stock: state.publicServices[good],
    });
  }
  for (const r of ['capitalist', 'middle'] as const) {
    if (!state.turnOrder.includes(r)) continue;
    const p = state.players[r];
    out.push({ source: r, name: nameIn(state, r), price: p.prices[good], stock: p.goods[good] });
  }
  if (good === 'food' || good === 'luxury') {
    out.push({ source: 'foreign', name: 'abroad', price: getForeignImportPrice(state.policies, good).total, stock: null });
  }
  return out;
}

/** `spent`: money that another part of the same purchase needs already. */
export function buyOffers(state: HegemonyState, role: RoleId, good: MarketGoodType, spent = 0): BuyOffer[] {
  if (role !== 'working' && role !== 'middle') return [];
  const pop = getPopulation(state, role);
  const cash = spendable(state, role) - spent;
  return sellersOf(state, good)
    .filter((s) => s.source !== role)
    .map((s) => {
      const afford = s.price === 0 ? pop : Math.floor(cash / s.price);
      const max = Math.max(0, Math.min(pop, s.stock ?? pop, afford));
      const lock = s.stock === 0 ? 'Sold out' : afford < 1 ? `One costs ${s.price}, you have ${money(cash)}` : null;
      return { ...s, max, lock };
    });
}

// ---------------------------------------------------------------- Laws

export function billLock(state: HegemonyState, role: RoleId, policyId: PolicyId, target: PolicySection): string | null {
  const cur = state.policies[policyId];
  if (cur === target) return 'In force now';
  if (!getAdjacentSections(cur).includes(target)) return 'A law moves only one step at a time';
  const bill = state.proposedBills.find((b) => b.policyId === policyId);
  if (bill) return `The table votes about ${lawChange(policyId, cur, bill.target)} at the end of the round already`;
  if (state.players[role].billMarkers <= 0) return 'You have 3 proposals waiting already';
  return null;
}

// ---------------------------------------------------------------- Companies

/** What a company makes, needs and pays, in one line. */
export function companyFacts(def: CompanyDef): string {
  const bonus = def.middleBonusWcSkill
    ? ` With ${def.middleBonusWcSkill === 'unskilled' ? 'any worker' : `a ${SKILL_WORD[def.middleBonusWcSkill]}`} of the Working Class it makes ${def.middleBonusOutput} more, for a wage of ${def.wages.join(', ')}.`
    : '';
  return `Makes ${def.baseOutput} ${GOOD_WORD[def.produces]} each round. ${
    def.automated ? 'It runs without workers.' : `Needs ${staffWords(def.slots)}.`
  }${!def.middleBonusWcSkill && def.wages.some(Boolean) ? ` Wages: ${def.wages[0]} low, ${def.wages[1]} medium, ${def.wages[2]} high.` : bonus}`;
}

/** Who starts at once when this company is built. */
export function startText(state: HegemonyState, def: CompanyDef): string {
  if (def.automated) return 'It starts at once.';
  const { workers, bonus } = firstStaff(state, def);
  const n = workers.length + (bonus ? 1 : 0);
  const missing = def.slots.length - workers.length;
  if (!n) return 'No unemployed worker fits, so it stands still until somebody comes.';
  return `${upper(plural(n, 'unemployed worker'))} ${n === 1 ? 'starts' : 'start'} here at once${
    missing ? `, and it needs ${missing} more to run` : ''
  }.`;
}

// ---------------------------------------------------------------- Cards

/** Cards that work at one company ask which one. */
export function cardChoice(state: HegemonyState, card: HegemonyCard): { ask: string; options: ActionOptionLite[] } | null {
  const has = (kind: string) => card.effects.some((e) => e.kind === kind);
  if (has('install_machinery')) {
    const fits = state.companies.filter(takesMachine);
    return fits.length
      ? {
          ask: 'Which company gets the machine?',
          options: fits.map((c) => ({
            id: c.uid,
            title: c.name,
            detail: `Makes ${c.machineryBonus} more ${GOOD_WORD[c.produces]} each round${isCompanyOperational(c) ? '' : ', once it has workers'}`,
            img: c.image,
          })),
        }
      : null;
  }
  if (has('strike_wave')) {
    const fits = state.companies.filter(canStrike);
    return fits.length
      ? { ask: 'Where do your workers strike?', options: fits.map((c) => ({ id: c.uid, title: c.name, detail: strikeDetail(c), img: c.image })) }
      : null;
  }
  return null;
}

export type ActionOptionLite = Omit<ActionOption, 'lock' | 'confirm' | 'payload' | 'current'>;

const strikeDetail = (c: CompanyInstance) =>
  `${upper(CLASS_NAME[c.owner])} · ${WAGE_WORD[c.wageLevel]} wage, ${c.wages[c.wageLevel - 1]}`;

export const nextProsperity = (state: HegemonyState, role: 'working' | 'middle') => {
  const step = Math.min(10, state.players[role].prosperity + 1);
  return { step, vp: (role === 'working' ? WORKING_PROSPERITY_VP : MIDDLE_PROSPERITY_VP)[step] };
};

/** What the card will do right now, where its text alone does not say it. */
export function cardNotes(state: HegemonyState, role: RoleId, card: HegemonyCard): string[] {
  const p = state.players[role];
  const notes: string[] = [];
  for (const eff of card.effects) {
    if (eff.kind === 'gain_prosperity' && (role === 'working' || role === 'middle')) {
      const { step, vp } = nextProsperity(state, role);
      notes.push(`Your Prosperity will be ${step}, which gives ${points(vp)}.`);
    }
    if (eff.kind === 'gain_good' && eff.good && eff.good !== 'influence') {
      const what = GOOD_WORD[eff.good];
      const lost = p.goods[eff.good] + (eff.amount ?? 1) - getStorageCap(p, eff.good);
      if (lost > 0) notes.push(`Your store has no room for ${lost} ${what}.`);
      if ((role === 'working' || role === 'middle') && eff.good !== 'food') {
        const then = p.goods[eff.good] + (eff.amount ?? 1) - Math.max(0, lost);
        const pop = getPopulation(state, role);
        notes.push(then < pop ? `Then you have ${then} ${what}. With ${pop} you can use it for points.` : `Then you have ${then} ${what}, enough to use it for points with a free action.`);
      }
    }
    if (eff.kind === 'add_voting_cubes') notes.push('For every vote five cubes are drawn from the bag. Yours vote as you do.');
    if (eff.kind === 'gain_money' && role === 'working' && card.title === 'Union Dues Windfall' && p.unions.length)
      notes.push(`You have ${plural(p.unions.length, 'union')}, so it is ${money((eff.amount ?? 0) + p.unions.length * 5)}.`);
    if (eff.kind === 'install_machinery' && !state.companies.some(takesMachine))
      notes.push('None of your companies can take a machine now. You get 15 money instead.');
    if (eff.kind === 'strike_wave' && !state.companies.some(canStrike))
      notes.push('There is no company to strike at now, so you only get the Influence.');
    if (eff.kind === 'build_coop_farm') {
      const { workers } = firstStaff(state, COOP_FARM_DEF);
      notes.push(
        state.companies.filter((c) => c.defId === COOP_FARM_DEF.id).length >= 2
          ? 'You have two farms already. You get 2 food instead.'
          : workers.length === 3
          ? '3 of your unemployed workers start there at once.'
          : `It needs 3 workers to run, and ${workers.length ? `only ${workers.length} of yours ${workers.length === 1 ? 'is' : 'are'}` : 'none of yours is'} unemployed.`
      );
    }
  }
  return notes;
}

// ---------------------------------------------------------------- Action lists

function basicActions(state: HegemonyState, role: RoleId): ActionDef[] {
  const p = state.players[role];
  const cash = spendable(state, role);
  const defs: ActionDef[] = [];
  const basic = (
    key: BasicActionPayload['kind'],
    tab: TabId,
    img: string,
    label: string,
    sub: string,
    options: Array<Omit<ActionOption, 'payload'> & { payload: BasicActionPayload }>,
    empty?: string
  ) => defs.push({ key, tab, img, label, sub, options, empty, free: false });

  if (role === 'working' || role === 'middle') {
    const movers = movableWorkers(state, role);
    const anyOpen = movers.some((m) => openCompaniesFor(state, m).length > 0);
    basic('assign_workers', 'jobs', role === 'working' ? PEOPLE.workingSkilled : PEOPLE.middleSkilled, 'Send workers to work', 'Up to 3 workers take open jobs', [
      {
        id: 'assign',
        title: 'Send workers to work',
        detail: '',
        confirm: 'Send',
        lock: !movers.length
          ? 'All your workers stay where they are until the end of the round'
          : !anyOpen
          ? 'No open job fits your workers'
          : null,
        payload: { kind: 'assign_workers', assignments: [] },
      },
    ]);
    const pop = getPopulation(state, role);
    basic(
      'buy_goods',
      'market',
      RES.health,
      'Buy goods',
      `Up to ${pop} of one kind from each of 2 sellers`,
      GOODS.flatMap((good) =>
        buyOffers(state, role, good).map((o) => ({
          id: `${good}:${o.source}`,
          title: `${GOOD_META[good].name} from ${o.name}`,
          detail: `${o.price} each`,
          confirm: `Buy ${GOOD_WORD[good]}`,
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
      PEOPLE.workingUnskilled,
      'Found a union',
      '2 points and 1 Influence now, and again every round',
      INDUSTRIES.map((ind) => {
        const n = getWorkersInIndustry(state, 'working', ind);
        return {
          id: ind,
          title: `Union of the ${SKILL_WORD[ind]}s`,
          detail: `${n || 'None'} of your workers ${n === 1 ? 'works' : 'work'} in ${INDUSTRY_META[ind].name.toLowerCase()}`,
          confirm: `Found the union of the ${SKILL_WORD[ind]}s`,
          lock: p.unions.includes(ind)
            ? 'You have this union already'
            : n < 4
            ? 'A union needs 4'
            : null,
          payload: { kind: 'form_union' as const, industry: ind },
        };
      })
    );
    basic(
      'strike',
      'jobs',
      HEGEMONY_ASSETS.tokens.strike,
      'Call a strike',
      'Up to 2 companies make nothing until they pay high wages or a bonus',
      state.companies
        .filter((c) => c.owner !== 'working' && c.workers.some((w) => w.owner === 'working'))
        .map((c) => ({
          id: c.uid,
          title: c.name,
          detail: strikeDetail(c),
          img: c.image,
          confirm: `Strike at ${c.name}`,
          lock: canStrike(c)
            ? null
            : c.strike
            ? 'On strike already'
            : c.wageLevel > 2
            ? 'It pays high wages already'
            : 'Your workers there stay until the end of the round',
          payload: { kind: 'strike' as const, companyUid: c.uid },
        })),
      'None of your workers has a job with somebody else yet.'
    );
    const unemployed = state.unemployedWorkers.filter((w) => w.owner === 'working').length;
    const open = state.companies
      .filter((c) => c.active && !c.automated && c.owner !== 'middle')
      .reduce((acc, c) => acc + Math.max(0, c.slots.length - c.workers.length), 0);
    basic('demonstration', 'jobs', HEGEMONY_ASSETS.tokens.demo, 'Hold a demonstration', '2 points and 2 Influence, when many are unemployed', [
      {
        id: 'demo',
        title: 'Hold a demonstration',
        detail: `You get 2 points and 2 Influence.${state.playerCount === 4 ? ' Your trust in the State goes down 1.' : ''}`,
        img: HEGEMONY_ASSETS.tokens.demo,
        confirm: 'Hold a demonstration',
        lock:
          unemployed < open + 2
            ? `Needs ${open + 2} unemployed workers (2 more than there are open jobs), you have ${unemployed}`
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
      role === 'capitalist' ? '/assets/hegemony/companies/cap_clinic.webp' : '/assets/hegemony/companies/mid_pharmacy.webp',
      role === 'capitalist' ? 'Build a company' : 'Open a shop',
      'Unemployed workers who fit start there at once',
      (role === 'capitalist' ? state.capitalistMarket : state.middleMarket).map((m) => ({
        id: m.id,
        title: `${m.name}: ${money(m.cost)}`,
        detail: `${companyFacts(m)} ${startText(state, m)}`,
        img: m.image,
        confirm: `Build ${m.name} for ${m.cost}`,
        lock: full ? `You have ${max} already, and that is the most` : short(cash, m.cost),
        payload: { kind: 'build_company' as const, defId: m.id },
      })),
      'Nothing is for sale now.'
    );
  }

  if (role === 'middle') {
    basic(
      'extra_shift',
      'jobs',
      '/assets/hegemony/companies/mid_organic_farm.webp',
      'Extra shift',
      'One of your shops makes its goods right now',
      state.companies
        .filter((c) => c.owner === 'middle')
        .map((c) => ({
          id: c.uid,
          title: c.name,
          detail: `Makes ${outputOf(c)} ${GOOD_WORD[c.produces]} now${
            c.bonusWorker ? `, and you pay ${nameIn(state, 'working')} ${c.wages[c.wageLevel - 1]} in wages` : ''
          }`,
          img: c.image,
          confirm: `Extra shift at ${c.name}`,
          lock: !isCompanyOperational(c)
            ? 'It needs more workers to run'
            : c.workers.every((w) => w.committed)
            ? 'Its workers have worked enough this round'
            : null,
          payload: { kind: 'extra_shift' as const, companyUid: c.uid },
        })),
      'You have no shops.'
    );
  }

  if (role !== 'working') {
    basic(
      'export_goods',
      'market',
      RES.money,
      'Sell goods abroad',
      role === 'middle' ? 'For money and 1 point for each kind sold' : 'For money. Up to one offer of each kind',
      (role === 'state' ? (['health', 'education'] as MarketGoodType[]) : GOODS).map((g) => {
        const off = state.exportCard.offers[g];
        const have = role === 'state' ? state.publicServices[g as 'health' | 'education'] : p.goods[g];
        return {
          id: g,
          title: `${off.qty} ${GOOD_WORD[g]} for ${money(off.payout)}`,
          detail: `${role === 'state' ? 'The public services have' : 'You have'} ${have}`,
          img: RES[g],
          confirm: `Sell ${off.qty} ${GOOD_WORD[g]} for ${off.payout}`,
          lock: have < off.qty ? `Needs ${off.qty} ${GOOD_WORD[g]}, ${role === 'state' ? 'there are' : 'you have'} ${have}` : null,
          payload: { kind: 'export_goods' as const, good: g },
        };
      })
    );
  }

  if (role === 'capitalist') {
    basic(
      'business_deal',
      'market',
      RES.luxury,
      'Business deal',
      'Buy a shipload of goods from abroad',
      state.businessDeals.map((d) => {
        const total = d.cost + (state.policies.foreignTrade === 'C' ? 0 : d.tariff);
        const goods = Object.entries(d.goods) as Array<[MarketGoodType, number]>;
        const lost = goods.filter(([g, n]) => p.goods[g] + n > getStorageCap(p, g));
        return {
          id: d.id,
          title: `${upper(listed(goods.map(([g, n]) => `${n} ${GOOD_WORD[g]}`)))} for ${money(total)}`,
          detail: `${d.name}${total > d.cost ? `, with ${total - d.cost} import tax for the State` : ''}${
            lost.length ? `. Your store has no room for all the ${listed(lost.map(([g]) => GOOD_WORD[g]))}` : ''
          }`,
          img: RES[goods[0][0]],
          confirm: `Make the deal for ${total}`,
          lock: short(cash, total),
          payload: { kind: 'business_deal' as const, dealId: d.id },
        };
      }),
      'The law on foreign trade allows no business deals now.'
    );
    basic('lobby', 'policies', RES.influence, 'Pay for Influence', '30 money for 3 Influence', [
      {
        id: 'lobby',
        title: '3 Influence for 30 money',
        detail: 'Influence adds votes when the table votes about a law.',
        img: RES.influence,
        confirm: 'Pay 30 for 3 Influence',
        lock: short(cash, 30),
        payload: { kind: 'lobby' },
      },
    ]);
  }

  if (role === 'state') {
    basic(
      'state_event',
      'state',
      PEOPLE.stateServant,
      'Solve an event',
      'Points and trust, before it costs you trust',
      state.stateEvents.map((ev) => {
        const g = ev.actionCostGood;
        const trust = CIVIC.filter((c) => ev.rewardLegitimacy[c]).map((c) => `${CLASS_NAME[c]} ${ev.rewardLegitimacy[c]}`);
        const goodShort =
          g && (g.good === 'health' || g.good === 'education') && state.publicServices[g.good] < g.qty
            ? `Needs ${g.qty} ${GOOD_WORD[g.good]}, the public services have ${state.publicServices[g.good]}`
            : null;
        return {
          id: ev.id,
          title: `${ev.title}: ${points(ev.rewardVp)}`,
          detail: `${ev.description} Costs ${money(ev.actionCostMoney)}${
            g ? ` and ${g.qty} ${GOOD_WORD[g.good]}` : ''
          }.${trust.length ? ` More trust from ${listed(trust)}.` : ''}`,
          confirm: `Solve it for ${ev.actionCostMoney}`,
          lock: goodShort ?? short(cash, ev.actionCostMoney),
          payload: { kind: 'state_event' as const, eventId: ev.id },
        };
      }),
      'Both events of this round are solved.'
    );
    basic(
      'meet_mps',
      'state',
      RES.influence,
      'Win trust',
      'Give a class 2 Influence for 1 more trust',
      CIVIC.map((c) => ({
        id: c,
        title: upper(CLASS_NAME[c]),
        detail: `Trust ${p.legitimacy[c]} → ${Math.min(10, p.legitimacy[c] + 1)}`,
        confirm: `Give ${CLASS_NAME[c]} 2 Influence`,
        lock: p.goods.influence < 2 ? `Needs 2 Influence, you have ${p.goods.influence}` : null,
        payload: { kind: 'meet_mps' as const, targetRole: c },
      }))
    );
    const pull = Math.min(3, state.publicServices.influence);
    basic('campaign', 'state', RES.influence, 'Take Influence', 'Up to 3 Influence from the public services', [
      {
        id: 'campaign',
        title: `Take ${pull} Influence`,
        detail: 'From the public services. You need it to win trust and to win votes.',
        img: RES.influence,
        confirm: `Take ${pull} Influence`,
        lock: pull <= 0 ? 'The public services have no Influence left' : null,
        payload: { kind: 'campaign' },
      },
    ]);
    const lowest = lowestTrust(state).slice(0, 2);
    basic('extra_tax', 'state', RES.money, 'Extra tax', '10 money from every class, but it costs trust', [
      {
        id: 'tax',
        title: 'Take an extra tax',
        detail: `Every class pays you 10 money. The 2 classes that trust you least trust you 1 less: ${listed(lowest.map((r) => CLASS_NAME[r]))}.`,
        img: RES.money,
        confirm: 'Take the extra tax',
        lock: null,
        payload: { kind: 'extra_tax' },
      },
    ]);
  }

  basic(
    'propose_bill',
    'policies',
    PEOPLE.votingCubes,
    'Propose a law',
    'Move a law one step. The whole table votes',
    POLICY_ORDER.flatMap((pid) =>
      getAdjacentSections(state.policies[pid]).map((sec) => ({
        id: `${pid}:${sec}`,
        title: `${upper(lawChange(pid, state.policies[pid], sec))} (${lawName(pid, sec)})`,
        detail: lawText(state, pid, sec),
        confirm: 'Propose it',
        lock: billLock(state, role, pid, sec),
        payload: { kind: 'propose_bill' as const, policyId: pid, target: sec },
      }))
    )
  );
  if (role !== 'state') {
    const add = Math.min(3, p.votingCubesReserve);
    basic('political_pressure', 'policies', PEOPLE.votingCubes, 'Fill the voting bag', '3 of your cubes, so that more of yours are drawn', [
      {
        id: 'pressure',
        title: `Put ${plural(add, 'cube')} into the voting bag`,
        detail: `5 cubes are drawn for every vote, and yours vote as you do. In the bag now: ${state.votingBag[role]} of yours, ${
          state.votingBag.working + state.votingBag.middle + state.votingBag.capitalist
        } in all.`,
        img: PEOPLE.votingCubes,
        confirm: `Put ${plural(add, 'cube')} into the bag`,
        lock: add <= 0 ? 'All your cubes are in the bag already' : null,
        payload: { kind: 'political_pressure' },
      },
    ]);
  }
  if (role === 'capitalist' || role === 'middle') {
    basic(
      'sell_company',
      'jobs',
      RES.money,
      role === 'capitalist' ? 'Sell a company' : 'Sell a shop',
      'You get its price back, its workers lose the job',
      state.companies
        .filter((c) => c.owner === role)
        .map((c) => {
          const lost = c.workers.length + (c.bonusWorker ? 1 : 0);
          return {
            id: c.uid,
            title: `${c.name}: ${money(c.cost)}`,
            detail: lost === 0 ? 'Nobody loses a job.' : lost === 1 ? '1 worker loses the job.' : `${lost} workers lose their jobs.`,
            img: c.image,
            confirm: `Sell ${c.name} for ${c.cost}`,
            lock: null,
            payload: { kind: 'sell_company' as const, companyUid: c.uid },
          };
        }),
      role === 'capitalist' ? 'You have no companies.' : 'You have no shops.'
    );
  }
  return defs;
}

function freeActions(state: HegemonyState, role: RoleId): ActionDef[] {
  const p = state.players[role];
  const cash = spendable(state, role);
  const used = p.usedFreeActionThisTurn ? 'You have taken your free action this turn' : null;
  const defs: ActionDef[] = [];
  const free = (
    key: FreeActionPayload['kind'],
    tab: TabId,
    img: string,
    label: string,
    sub: string,
    options: Array<Omit<ActionOption, 'payload'> & { payload: FreeActionPayload }>,
    empty?: string
  ) =>
    defs.push({ key, tab, img, label, sub, empty, free: true, options: options.map((o) => ({ ...o, lock: used ?? o.lock })) });

  if (role === 'working' || role === 'middle') {
    const pop = getPopulation(state, role);
    const lack = (g: MarketGoodType) =>
      p.goods[g] < pop ? `Needs ${pop} ${GOOD_WORD[g]} (your population), you have ${p.goods[g]}` : null;
    const { step, vp } = nextProsperity(state, role);
    const up = `Your Prosperity goes up to ${step}: ${points(vp)}.`;
    free('use_healthcare', 'class', RES.health, 'Use health care', `${points(vp + 2)} and a new worker for ${pop} health care`, [
      {
        id: 'health',
        title: `Use ${pop} health care`,
        detail: `${up} You get 2 points more and a new unskilled worker.`,
        img: RES.health,
        confirm: `Use ${pop} health care`,
        lock: lack('health'),
        payload: { kind: 'use_healthcare' },
      },
    ]);
    free('use_luxury', 'class', RES.luxury, 'Use luxury', `${points(vp)} for ${pop} luxury`, [
      {
        id: 'luxury',
        title: `Use ${pop} luxury`,
        detail: up,
        img: RES.luxury,
        confirm: `Use ${pop} luxury`,
        lock: lack('luxury'),
        payload: { kind: 'use_luxury' },
      },
    ]);
    const pupil = state.unemployedWorkers.find((w) => w.owner === role && w.skill === 'unskilled');
    free(
      'use_education',
      'class',
      RES.education,
      'Use education',
      `${points(vp)} and a trained worker for ${pop} education`,
      INDUSTRIES.map((ind) => ({
        id: ind,
        title: `Train a ${SKILL_WORD[ind]}`,
        detail: `For one of your unskilled unemployed workers. ${up}`,
        img: RES.education,
        confirm: `Train a ${SKILL_WORD[ind]}`,
        lock: lack('education') ?? (pupil ? null : 'None of your unemployed workers is unskilled'),
        payload: { kind: 'use_education' as const, workerId: pupil?.id ?? '', targetSkill: ind },
      }))
    );
  }

  if (role !== 'working') {
    const min = getMinWageLevel(state.policies);
    free(
      'adjust_wage',
      'jobs',
      RES.money,
      'Change a wage',
      'A high wage ends a strike and keeps the workers there',
      state.companies
        .filter((c) => c.owner === role && c.active && !c.automated && c.wages.some(Boolean))
        .flatMap((c) =>
          ([1, 2, 3] as WageLevel[]).map((lvl) => ({
            id: `${c.uid}:${lvl}`,
            title: `${c.name}: ${WAGE_WORD[lvl]} wage, ${c.wages[lvl - 1]}`,
            detail: `Pays ${c.wages[c.wageLevel - 1]} now.${
              lvl === 3 ? ` ${c.strike ? 'It ends the strike, and the' : 'The'} workers stay until the end of the round.` : ''
            }`,
            img: c.image,
            confirm: `Set the wage to ${c.wages[lvl - 1]}`,
            current: lvl === c.wageLevel,
            lock:
              lvl === c.wageLevel ? 'This is the wage now' : lvl < min ? `The law demands ${WAGE_WORD[min]} wages or more` : null,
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
      RES.money,
      'Change a price',
      'What the others pay for your goods',
      GOODS.flatMap((g) =>
        (g === 'food' ? [9, 12, 15] : [5, 8, 10]).map((price) => ({
          id: `${g}:${price}`,
          title: `${GOOD_META[g].name} for ${price}`,
          detail: `Costs ${p.prices[g]} now. You have ${p.goods[g]} to sell.`,
          img: RES[g],
          confirm: `Sell ${GOOD_WORD[g]} for ${price}`,
          current: price === p.prices[g],
          lock: price === p.prices[g] ? 'This is the price now' : null,
          payload: { kind: 'adjust_price' as const, good: g, price },
        }))
      )
    );
  }
  if (role === 'capitalist') {
    free(
      'give_bonus',
      'jobs',
      RES.money,
      'Pay a bonus',
      '5 money end a strike and keep the workers there',
      state.companies
        .filter((c) => c.owner === 'capitalist' && c.workers.length > 0)
        .sort((a, b) => Number(b.strike) - Number(a.strike))
        .map((c) => ({
          id: c.uid,
          title: c.name,
          detail: c.strike ? 'On strike. The bonus ends it.' : 'The workers can neither leave nor strike until the end of the round.',
          img: c.image,
          confirm: `Pay a bonus at ${c.name}`,
          // The engine would still take the 5 money, but there is nobody left to keep.
          current: !c.strike && c.workers.every((w) => w.committed),
          lock:
            !c.strike && c.workers.every((w) => w.committed) ? 'The workers stay there already' : short(cash, 5),
          payload: { kind: 'give_bonus' as const, companyUid: c.uid },
        })),
      'Nobody works in your companies.'
    );
    free(
      'buy_storage',
      'class',
      RES.food,
      'Build a store',
      '20 money for 8 more of one kind of goods',
      GOODS.map((g) => ({
        id: g,
        title: `Store for ${GOOD_WORD[g]}`,
        detail: `Room for ${getStorageCap(p, g)} now, ${getStorageCap(p, g) + 8} then. You have ${p.goods[g]}.`,
        img: RES[g],
        confirm: `Build it for 20`,
        lock: short(cash, 20),
        payload: { kind: 'buy_storage' as const, good: g },
      }))
    );
  }
  if (p.loans > 0) {
    free('pay_off_loan', 'class', RES.money, 'Pay back a loan', `50 money. You have ${plural(p.loans, 'loan')}`, [
      {
        id: 'loan',
        title: 'Pay back 50',
        detail: 'A loan costs 5 money each round, and points at the end.',
        img: RES.money,
        confirm: 'Pay back 50',
        lock: short(cash, 50),
        payload: { kind: 'pay_off_loan' },
      },
    ]);
  }
  return defs;
}

export const actionsFor = (state: HegemonyState, role: RoleId): ActionDef[] => [
  ...basicActions(state, role),
  ...freeActions(state, role),
];

/** Why the whole action is closed, or null when at least one choice is open. */
export function actionLock(def: ActionDef): string | null {
  if (!def.options.length) return def.empty ?? 'Nothing to choose from';
  if (def.options.some((o) => !o.lock)) return null;
  const reasons = new Set(def.options.map((o) => o.lock));
  return reasons.size === 1 ? def.options[0].lock : 'Not possible now. Tap to see why';
}

/** The action a newcomer can take on the very first turn without thinking twice. */
export function goodStart(state: HegemonyState, role: RoleId): ActionKey | null {
  if (state.round > 1 || state.actionTurn > 1 || state.mainDone) return null;
  const keys: Record<RoleId, ActionKey[]> = {
    working: ['assign_workers'],
    middle: ['assign_workers', 'build_company'],
    capitalist: ['build_company', 'export_goods'],
    state: ['state_event'],
  };
  const defs = actionsFor(state, role);
  return keys[role].find((key) => defs.some((d) => d.key === key && !actionLock(d))) ?? null;
}
