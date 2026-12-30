/** The computer players. Everything a class can do now gets a rough worth in points, and they take the best. */
import { resolveGameSeed, stepMulberry32 } from '../../hub/random';
import {
  actionsFor, buyOffers, CIVIC, emptySlots, GOODS, nextProsperity, spendable, withPicks,
  type ActionDef, type ActionOption, type Pick,
} from './actions';
import { computeTaxMultiplier, getMinWageLevel } from './data';
import {
  canTakeFreeAction, continueFromProduction, continueFromScoring, defaultStanceForPolicy, endTurn, firstStaff, getActiveRole, getOpenSlotForWorker, getPopulation,
  getStorageCap, getWorkersInIndustry, isCompanyOperational, lowestTrust, performBasicAction, performFreeAction, playActionCardEffect, takesMachine,
} from './engine';
import type {
  BasicActionPayload, CivicRole, CompanyInstance, FreeActionPayload, GoodType, HegemonyCard, HegemonyState, MarketGoodType, PolicyId, PolicySection, RoleId,
} from './types';
import { goodFor, outputOf } from './words';

type Action = BasicActionPayload | FreeActionPayload;

export interface Idea {
  def: ActionDef;
  option: ActionOption;
  action: Action;
  worth: number;
}

/** What one Influence and one cube in the bag bring, roughly. */
const INFLUENCE = 0.8;
const CUBE = 0.25;
const PRICE: Record<GoodType, number> = { food: 12, luxury: 8, health: 8, education: 8, influence: 6 };

/** Ends of rounds still to come, with this one. */
const roundsLeft = (s: HegemonyState) => 6 - s.round;
const lastTurn = (s: HegemonyState) => s.round >= 5 && s.actionTurn >= 5;
const wageOf = (c: CompanyInstance) => c.wages[c.wageLevel - 1];

/** What one money brings. For the Capitalists it is a part of the next savings step, which counts in every round that is left. */
function moneyWorth(s: HegemonyState, role: RoleId): number {
  if (role === 'capitalist') return (3 + roundsLeft(s)) / (spendable(s, role) < 200 ? 25 : 50);
  return role === 'state' ? 0.04 : 0.12;
}

/** Money that is not needed for wages, food and taxes at the end of this round. */
function spare(s: HegemonyState, role: RoleId): number {
  let due = 0;
  for (const c of s.companies) {
    if (c.automated || !isCompanyOperational(c)) continue;
    if (c.owner === role) due += role === 'middle' ? (c.bonusWorker ? wageOf(c) : 0) : wageOf(c);
    else if (c.owner === 'middle') due -= role === 'working' && c.bonusWorker ? wageOf(c) : 0;
    else due -= (wageOf(c) * c.workers.filter((w) => w.owner === role).length) / c.slots.length;
  }
  if (role === 'working' || role === 'middle') {
    const pop = getPopulation(s, role);
    due += Math.max(0, pop - s.players[role].goods.food) * PRICE.food + pop * 4;
  }
  return spendable(s, role) - Math.max(0, due);
}

/** Only the two classes with the least trust count, and half of it stays for the next round. */
const trustWorth = (s: HegemonyState, who: CivicRole, n: number) => n * (lowestTrust(s).slice(0, 2).includes(who) ? 1.5 : 0.4);

/** Points for using health care, education or luxury once. */
const useWorth = (s: HegemonyState, role: 'working' | 'middle', good: GoodType) =>
  nextProsperity(s, role).vp + (good === 'health' ? 3 : good === 'education' ? 1 : 0);

function goodsWorth(s: HegemonyState, role: RoleId, good: GoodType, n: number): number {
  if (good === 'influence') return n * INFLUENCE;
  const room = Math.min(n, getStorageCap(s.players[role], good) - s.players[role].goods[good]);
  if ((role === 'working' || role === 'middle') && good !== 'food') return ((room * useWorth(s, role, good)) / getPopulation(s, role)) * 0.7;
  return room * PRICE[good] * moneyWorth(s, role) * (role === 'capitalist' ? 0.25 : 1);
}

const bestMachine = (s: HegemonyState) =>
  s.companies.filter(takesMachine).sort((a, b) => Number(isCompanyOperational(b)) - Number(isCompanyOperational(a)) || b.machineryBonus - a.machineryBonus)[0];

export function cardWorth(s: HegemonyState, role: RoleId, card: HegemonyCard): number {
  return card.effects.reduce((sum, { kind, amount = 1, good, targetRole }) => {
    switch (kind) {
      case 'gain_vp': return sum + amount;
      case 'gain_money':
      case 'tax_subsidy': return sum + amount * moneyWorth(s, role);
      case 'gain_influence': return sum + amount * INFLUENCE;
      case 'add_voting_cubes': return sum + Math.min(amount, s.players[role].votingCubesReserve) * CUBE;
      case 'gain_good': return sum + goodsWorth(s, role, good!, amount);
      case 'gain_prosperity': return sum + (role === 'working' || role === 'middle' ? nextProsperity(s, role).vp : 0);
      case 'gain_legitimacy': return sum + (targetRole ? [targetRole as CivicRole] : CIVIC).reduce((n, r) => n + trustWorth(s, r, amount), 0);
      case 'spawn_worker': return sum + 1;
      case 'public_investment': return sum + 2.5;
      case 'install_machinery': {
        const co = bestMachine(s);
        const full = co && s.players[role].goods[co.produces] >= 6;
        return sum + (full ? 0 : co ? co.machineryBonus * PRICE[co.produces] * 0.2 * roundsLeft(s) : 15) * moneyWorth(s, role);
      }
      case 'build_coop_farm': return sum + (s.unemployedWorkers.filter((w) => w.owner === role).length >= 3 ? 24 * roundsLeft(s) * moneyWorth(s, role) : 0);
      default: return sum;
    }
  }, 0);
}

// ---------------------------------------------------------------- Jobs

/** Which unemployed workers could go to this company, and what that brings. */
function crewFor(s: HegemonyState, role: 'working' | 'middle', co: CompanyInstance, most: number): { picks: Pick[]; worth: number } {
  const idle = s.unemployedWorkers.filter((w) => w.owner === role && getOpenSlotForWorker(co, w).open);
  const picks: Pick[] = [];
  if (!idle.length) return { picks, worth: 0 };
  const bonus = getOpenSlotForWorker(co, idle[0]).asBonus;
  const places = bonus ? [co.middleBonusWcSkill!] : emptySlots(co);
  for (const place of [...places].sort((a, b) => Number(a === 'unskilled') - Number(b === 'unskilled'))) {
    // Whoever has no training goes first, so that the trained ones are free for their own trade
    const at = Math.max(idle.findIndex((w) => w.skill === place), place === 'unskilled' ? 0 : -1);
    if (at < 0 || !idle.length || picks.length >= most) continue;
    picks.push({ workerId: idle.splice(at, 1)[0].id, companyUid: co.uid });
  }
  if (picks.length < places.length) return { picks, worth: 0.2 * picks.length };
  const share = bonus ? 1 : (co.workers.filter((w) => w.owner === role).length + picks.length) / co.slots.length;
  const brings = co.owner === role ? outputOf(co) * PRICE[co.produces] : wageOf(co) * share;
  const n = role === 'working' ? getWorkersInIndustry(s, role, co.industry) : 0;
  const union = role === 'working' && !s.players.working.unions.includes(co.industry) ? (n + picks.length >= 4 && n < 4 ? 4 : 0.5) : 0;
  return { picks, worth: brings * Math.min(3, roundsLeft(s)) * moneyWorth(s, role) + union };
}

/** Up to 3 workers, each where they bring the most. */
function bestPicks(s: HegemonyState, role: 'working' | 'middle'): { picks: Pick[]; worth: number } {
  let picks: Pick[] = [];
  let worth = 0;
  while (picks.length < 3) {
    const table = withPicks(s, picks);
    const [best] = table.companies
      .map((co) => crewFor(table, role, co, 3 - picks.length))
      .filter((crew) => crew.picks.length > 0)
      .sort((a, b) => b.worth / b.picks.length - a.worth / a.picks.length);
    if (!best) break;
    picks = [...picks, ...best.picks];
    worth += best.worth;
  }
  return { picks, worth };
}

// ---------------------------------------------------------------- Laws

/** Not more than three proposals each round, and one of each class, or the votes take over the evening. */
function lawWorth(s: HegemonyState, role: RoleId, pid: PolicyId, target: PolicySection): number {
  if (s.proposedBills.length >= 3 || s.proposedBills.some((b) => b.proposer === role)) return 0;
  const worth = (sec: PolicySection): number => {
    if (role === 'state') return s.stateAgenda?.targets[pid] === sec ? 2 : 0;
    if (goodFor(pid, sec) === role) return 4;
    return sec === 'B' && role !== 'middle' ? 1 : 0;
  };
  const gain = worth(target) - worth(s.policies[pid]);
  if (gain <= 0) return 0;
  const voters = CIVIC.filter((r) => s.turnOrder.includes(r));
  const all = voters.reduce((n, r) => n + s.votingBag[r], 0);
  const yes = voters.filter((r) => defaultStanceForPolicy(s, r, pid, target, role) === 'favor').reduce((n, r) => n + s.votingBag[r], 0);
  const share = all ? yes / all : 0;
  return share * share * (3 - 2 * share) * (3 + gain);
}

// ---------------------------------------------------------------- What everything is worth

function exportTrip(s: HegemonyState, role: RoleId): { goods: MarketGoodType[]; worth: number } {
  if (role === 'working') return { goods: [], worth: 0 };
  const family = role === 'middle' ? role : null;
  const p = s.players[role];
  const allowed: MarketGoodType[] = role === 'state' ? ['health', 'education'] : GOODS;
  const picks = allowed
    .filter((g) => (role === 'state' ? s.publicServices[g as 'health' | 'education'] : p.goods[g]) >= s.exportCard.offers[g].qty)
    .map((g) => {
      const { qty, payout } = s.exportCard.offers[g];
      const kept = role === 'state' ? qty / 2 : family ? Math.max(0, qty - Math.max(0, p.goods[g] - getPopulation(s, family))) * 0.8 : qty * 0.3;
      return { g, worth: payout * moneyWorth(s, role) + (role === 'middle' ? 1 : 0) - kept };
    })
    .filter((x) => x.worth > 0);
  return { goods: picks.map((x) => x.g), worth: picks.reduce((sum, x) => sum + x.worth, 0) };
}

function worthOf(s: HegemonyState, role: RoleId, a: Action, free: number): number {
  const p = s.players[role];
  const family = role === 'working' || role === 'middle' ? role : null;
  switch (a.kind) {
    case 'form_union': return (2 + INFLUENCE) * (1 + roundsLeft(s));
    case 'demonstration': return 2 + 2 * INFLUENCE;
    case 'political_pressure': return Math.min(3, p.votingCubesReserve) * CUBE;
    case 'propose_bill': return lawWorth(s, role, a.policyId, a.target);
    case 'assign_workers': return family ? bestPicks(s, family).worth : 0;
    case 'buy_goods': {
      // Only what completes one use, and nothing that could not be used any more
      const n = a.qty + (a.second?.qty ?? 0);
      if (!family || a.good === 'food' || lastTurn(s) || p.goods[a.good] + n < getPopulation(s, family)) return 0;
      if (a.good === 'education' && !s.unemployedWorkers.some((w) => w.owner === role && w.skill === 'unskilled')) return 0;
      const offers = buyOffers(s, role, a.good);
      const cost = [a, ...(a.second ? [a.second] : [])].reduce((sum, { source, qty }) => sum + qty * offers.find((o) => o.source === source)!.price, 0);
      return cost > free ? 0 : useWorth(s, family, a.good) - cost * moneyWorth(s, role) * 0.5;
    }
    case 'build_company': {
      const def = [...s.capitalistMarket, ...s.middleMarket].find((m) => m.id === a.defId)!;
      const { workers, bonus } = firstStaff(s, def);
      if (def.cost > free || (!def.automated && workers.length < def.slots.length)) return 0;
      const same = s.companies.filter((c) => c.owner === role && c.produces === def.produces && isCompanyOperational(c)).length;
      const wage = def.ownerType === 'middle' && !bonus ? 0 : def.wages[getMinWageLevel(s.policies) - 1];
      const perRound = ((def.baseOutput + (bonus ? def.middleBonusOutput ?? 0 : 0)) * PRICE[def.produces]) / (1 + same / 2) - wage - computeTaxMultiplier(s.policies);
      const shops = s.companies.filter((c) => c.owner === 'middle' && isCompanyOperational(c)).length;
      return (perRound * roundsLeft(s) - def.cost) * moneyWorth(s, role) * 0.6 + (role === 'middle' && shops <= p.prosperity ? nextProsperity(s, role).vp : 0);
    }
    case 'sell_company': {
      const co = s.companies.find((c) => c.uid === a.companyUid)!;
      return s.round >= 5 && !isCompanyOperational(co) ? co.cost * moneyWorth(s, role) : 0;
    }
    case 'export_goods': {
      const trip = exportTrip(s, role);
      // Score the whole trip once on the first good so all offers compete together against cards.
      return trip.goods[0] === a.good ? trip.worth : 0;
    }
    case 'business_deal': {
      const deal = s.businessDeals.find((d) => d.id === a.dealId)!;
      const cost = deal.cost + (s.policies.foreignTrade === 'C' ? 0 : deal.tariff);
      if (cost > free) return 0;
      return Object.entries(deal.goods).reduce((sum, [g, n]) => sum + goodsWorth(s, role, g as GoodType, n), 0) * 1.4 - cost * moneyWorth(s, role);
    }
    case 'extra_shift': {
      const co = s.companies.find((c) => c.uid === a.companyUid)!;
      return goodsWorth(s, role, co.produces, outputOf(co)) - (co.bonusWorker ? wageOf(co) * moneyWorth(s, role) : 0);
    }
    case 'state_event': {
      const ev = s.stateEvents.find((e) => e.id === a.eventId)!;
      if (ev.actionCostMoney > free) return 0;
      const trust = CIVIC.reduce((n, r) => n + trustWorth(s, r, (ev.rewardLegitimacy[r] ?? 0) - (ev.penaltyLegitimacy[r] ?? 0)), 0);
      return ev.rewardVp + trust - ev.actionCostMoney * moneyWorth(s, role);
    }
    case 'meet_mps': return trustWorth(s, a.targetRole, 1) - 2 * INFLUENCE + 0.5;
    case 'campaign': return Math.min(3, s.publicServices.influence) * INFLUENCE * 0.6;
    case 'extra_tax': return free < 0 ? 6 : 0;

    case 'use_healthcare': return family ? useWorth(s, family, 'health') : 0;
    case 'use_luxury': return family ? useWorth(s, family, 'luxury') : 0;
    case 'use_education': {
      const open = s.companies.some((c) => c.active && c.owner !== (role === 'working' ? 'middle' : 'working') && emptySlots(c).includes(a.targetSkill));
      return family ? useWorth(s, family, 'education') + (open ? 0.5 : 0) : 0;
    }
    case 'give_bonus': return s.companies.find((c) => c.uid === a.companyUid)?.strike ? 2 : 0;
    case 'adjust_wage': {
      const co = s.companies.find((c) => c.uid === a.companyUid)!;
      if (co.strike) return a.wageLevel === 3 && free > co.wages[2] ? 1 : 0;
      return role === 'capitalist' ? (wageOf(co) - co.wages[a.wageLevel - 1]) * roundsLeft(s) * moneyWorth(s, role) : 0;
    }
    case 'adjust_price': {
      // Cheaper when the store is full, dearer when it is nearly empty
      const levels = a.good === 'food' ? [9, 12, 15] : [5, 8, 10];
      const store = p.goods[a.good] / getStorageCap(p, a.good);
      return a.price === levels[store > 0.6 ? 0 : store > 0.25 ? 1 : 2] ? 0.5 : 0;
    }
    case 'pay_off_loan': return free >= 75 || s.round >= 5 ? 1 : 0;
    default: return 0;
  }
}

/** Fills in what the list leaves open: who goes where, and how much is bought. */
function filled(s: HegemonyState, role: RoleId, a: Action): Action {
  if (role !== 'working' && role !== 'middle') return a;
  if (a.kind === 'assign_workers') return { ...a, assignments: bestPicks(s, role).picks };
  if (a.kind !== 'buy_goods') return a;
  const need = getPopulation(s, role) - s.players[role].goods[a.good];
  const offers = buyOffers(s, role, a.good).filter((o) => !o.lock);
  const qty = Math.min(need, offers.find((o) => o.source === a.source)!.max);
  const [other] = offers.filter((o) => o.source !== a.source && o.max >= need - qty).sort((x, y) => x.price - y.price);
  return need > qty && other ? { ...a, qty, second: { source: other.source, qty: need - qty } } : { ...a, qty };
}

/** What this class could do now, the best first. */
export function ideas(s: HegemonyState, role: RoleId): Idea[] {
  const free = spare(s, role);
  return actionsFor(s, role)
    .flatMap((def) => def.options.filter((o) => !o.lock).map((option) => {
      const action = filled(s, role, option.payload);
      return { def, option, action, worth: worthOf(s, role, action, free) };
    }))
    .filter((idea) => idea.worth > 0)
    .sort((a, b) => b.worth - a.worth);
}

/** How often each class notices a free action or a card option, so a first-time guest can stay in the race. */
const SEES: Record<RoleId, number> = { working: 0.6, middle: 0.25, capitalist: 1, state: 0.35 };

const notices = (s: HegemonyState, role: RoleId, what: string): boolean =>
  stepMulberry32(resolveGameSeed(`${s.seed} ${s.round} ${role} ${what}`)).value < SEES[role];

/** One step of the computer that is to move; with computers only, also the next step after a round. */
export function runHegemonyAiStep(s: HegemonyState): HegemonyState {
  if (s.phase === 'game_over' || s.activeElection) return s;
  if (s.phase !== 'action') {
    if (!s.turnOrder.every((r) => s.players[r].isAi)) return s;
    return s.phase === 'production' ? continueFromProduction(s) : continueFromScoring(s);
  }
  const role = getActiveRole(s);
  if (!s.players[role].isAi) return s;

  const best = ideas(s, role).filter(({ def }) => notices(s, role, `${s.actionTurn} ${def.free ? 'free' : def.key}`));
  // A free action is a step of its own, so that people can follow it
  if (canTakeFreeAction(s, role)) {
    for (const { def, action } of best) {
      if (!def.free) continue;
      const next = performFreeAction(s, role, action as FreeActionPayload);
      if (next !== s) return next;
    }
  }
  // Somebody left after their main action
  if (s.mainDone) return endTurn(s, role);

  const cards = s.players[role].hand.map((card) => ({ card, worth: cardWorth(s, role, card) * (notices(s, role, `${s.actionTurn} ${card.id}`) ? 1 : 0.3) })).sort((a, b) => b.worth - a.worth);
  for (const { def, action, worth } of best) {
    if (def.free || worth < cards[0].worth) continue;
    const combined = action.kind === 'export_goods'
      ? (() => {
          const trip = exportTrip(s, role).goods;
          return trip.length ? { kind: 'export_goods' as const, good: trip[0], ...(trip.length > 1 && { more: trip.slice(1) }) } : action;
        })()
      : action;
    const next = performBasicAction(s, role, cards[cards.length - 1].card.id, combined as BasicActionPayload);
    if (next !== s) return next;
  }
  const [{ card }] = cards;
  return playActionCardEffect(s, role, card.id, card.effects.some((e) => e.kind === 'install_machinery') ? bestMachine(s)?.uid : undefined);
}
