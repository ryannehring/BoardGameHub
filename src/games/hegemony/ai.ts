import { getPublicServicePrice, POLICY_ORDER } from './data';
import {
  canFormUnion,
  continueFromProduction,
  continueFromScoring,
  getActiveRole,
  getAdjacentSections,
  getOpenSlotForWorker,
  getPopulation,
  isCompanyOperational,
  performBasicAction,
  performFreeAction,
  playActionCardEffect,
} from './engine';
import type { HegemonyState, Industry, MarketGoodType, PolicyId, PolicySection, RoleId } from './types';

function tryFreeActionsForAi(state: HegemonyState, role: RoleId): HegemonyState {
  const p = state.players[role];
  if (p.usedFreeActionThisTurn) return state;

  // 1. Pay off loan if rich
  if (p.loans > 0 && ((role === 'capitalist' ? p.money + p.revenue : p.money) >= 75)) {
    const next = performFreeAction(state, role, { kind: 'pay_off_loan' });
    if (next !== state) return next;
  }

  // 2. Working & Middle Class: convert Health / Education / Luxury into Prosperity VP!
  if (role === 'working' || role === 'middle') {
    const pop = getPopulation(state, role);
    if (p.goods.health >= pop) {
      const next = performFreeAction(state, role, { kind: 'use_healthcare' });
      if (next !== state) return next;
    }
    if (p.goods.luxury >= pop) {
      const next = performFreeAction(state, role, { kind: 'use_luxury' });
      if (next !== state) return next;
    }
    if (p.goods.education >= pop) {
      const unsk = state.unemployedWorkers.find((w) => w.owner === role && w.skill === 'unskilled');
      if (unsk) {
        const skills: Industry[] = ['agriculture', 'luxury', 'healthcare', 'education', 'media'];
        const openSlotSkill = skills.find((sk) =>
          state.companies.some((c) => {
            if (!c.active || c.automated || c.workers.length >= c.slots.length) return false;
            return getOpenSlotForWorker(c, { ...unsk, skill: sk }).open;
          })
        );
        const unionSkill =
          role === 'working'
            ? skills.find((sk) => !p.unions.includes(sk))
            : undefined;
        const targetSkill = openSlotSkill ?? unionSkill ?? skills[(state.round + state.actionTurn) % skills.length];
        const next = performFreeAction(state, role, {
          kind: 'use_education',
          workerId: unsk.id,
          targetSkill,
        });
        if (next !== state) return next;
      }
    }
  }

  // 3. Capitalist: clear a strike on a lucrative company with 5₻ Bonus!
  if (role === 'capitalist') {
    const struck = state.companies.find((c) => c.owner === 'capitalist' && c.strike && c.workers.length > 0);
    if (struck && p.money + p.revenue >= 10) {
      const next = performFreeAction(state, role, { kind: 'give_bonus', companyUid: struck.uid });
      if (next !== state) return next;
    }
  }

  return state;
}

function desiredPolicyTarget(state: HegemonyState, role: RoleId): { policyId: PolicyId; target: PolicySection } | null {
  if (state.players[role].billMarkers <= 0) return null;
  const preferred: Record<RoleId, PolicySection> = {
    working: 'A',
    middle: 'B',
    capitalist: 'C',
    state: 'B',
  };

  for (const pid of POLICY_ORDER.slice(0, 6)) {
    if (state.proposedBills.some((b) => b.policyId === pid)) continue;
    const cur = state.policies[pid];
    const goal =
      role === 'state' && state.stateAgenda?.targets[pid]
        ? state.stateAgenda.targets[pid]!
        : preferred[role];
    if (cur === goal) continue;
    const adj = getAdjacentSections(cur);
    if (adj.includes(goal)) return { policyId: pid, target: goal };
    // Step toward goal via B
    if (adj.includes('B')) return { policyId: pid, target: 'B' };
  }
  return null;
}

/**
 * Runs a single AI decision step for the active AI role (or advances AI-only phase summaries).
 */
export function runHegemonyAiStep(prevState: HegemonyState): HegemonyState {
  if (prevState.phase === 'game_over' || prevState.activeElection) return prevState;

  // If all players are AI (e.g. headless simulation), advance production/scoring phases too
  const allAi = prevState.turnOrder.every((r) => prevState.players[r].isAi);
  if (prevState.phase === 'production') {
    return allAi ? continueFromProduction(prevState) : prevState;
  }
  if (prevState.phase === 'scoring') {
    return allAi ? continueFromScoring(prevState) : prevState;
  }

  const role = getActiveRole(prevState);
  const player = prevState.players[role];
  if (!player.isAi || player.hand.length === 0) return prevState;

  // Step 1: Take a high-value Free Action first if available
  const state = tryFreeActionsForAi(prevState, role);
  const p = state.players[role];
  const discardId = p.hand[p.hand.length - 1].id;

  // Step 2: Role-specific strategic Main Action!
  if (role === 'working') {
    // a) Form a Trade Union whenever eligible!
    const industries: Industry[] = ['agriculture', 'luxury', 'healthcare', 'education', 'media'];
    for (const ind of industries) {
      if (canFormUnion(state, ind)) {
        const res = performBasicAction(state, role, discardId, { kind: 'form_union', industry: ind });
        if (res !== state) return res;
      }
    }

    // b) Assign unemployed Working Class workers into open slots!
    const unemployed = state.unemployedWorkers.filter((w) => w.owner === 'working');
    if (unemployed.length > 0) {
      const assigns: Array<{ workerId: string; companyUid: string }> = [];
      const usedCo = new Set<string>();
      for (const w of unemployed) {
        if (assigns.length >= 3) break;
        const co = state.companies.find((c) => !usedCo.has(c.uid) && getOpenSlotForWorker(c, w).open);
        if (co) {
          assigns.push({ workerId: w.id, companyUid: co.uid });
          usedCo.add(co.uid);
        }
      }
      if (assigns.length > 0) {
        const res = performBasicAction(state, role, discardId, { kind: 'assign_workers', assignments: assigns });
        if (res !== state) return res;
      }
    }

    // c) Buy Public Health or Education if cheap (0 or 5) & we need it for Prosperity!
    const pop = getPopulation(state, 'working');
    for (const g of ['health', 'education'] as const) {
      const price = getPublicServicePrice(state.policies, g);
      if (price <= 5 && state.publicServices[g] >= pop && p.goods[g] < pop && p.money >= price * pop + 10) {
        const res = performBasicAction(state, role, discardId, { kind: 'buy_goods', good: g, source: 'public', qty: pop });
        if (res !== state) return res;
      }
    }

    // d) Propose Socialist Bill once per round
    if (state.actionTurn === 3) {
      const bill = desiredPolicyTarget(state, 'working');
      if (bill) {
        const res = performBasicAction(state, role, discardId, {
          kind: 'propose_bill',
          policyId: bill.policyId,
          target: bill.target,
          immediateVote: false,
        });
        if (res !== state) return res;
      }
    }
  } else if (role === 'capitalist') {
    // a) Build an affordable company (prefer Automated or high output!)
    const totalCash = p.money + p.revenue;
    const affordable = [...state.capitalistMarket]
      .filter((m) => m.cost <= totalCash - 20)
      .sort((a, b) => (b.automated ? 20 : b.baseOutput * 2) - (a.automated ? 20 : a.baseOutput * 2));
    if (affordable.length > 0 && state.companies.filter((c) => c.owner === 'capitalist').length < 9) {
      const res = performBasicAction(state, role, discardId, { kind: 'build_company', defId: affordable[0].id });
      if (res !== state) return res;
    }

    // b) Export surplus goods for big Revenue!
    for (const g of ['luxury', 'food', 'health', 'education'] as MarketGoodType[]) {
      const offer = state.exportCard.offers[g];
      if (p.goods[g] >= offer.qty && (g !== 'food' || p.goods.food >= offer.qty + 2)) {
        const res = performBasicAction(state, role, discardId, { kind: 'export_goods', good: g });
        if (res !== state) return res;
      }
    }

    // c) Complete a Business Deal if available
    if (state.businessDeals.length > 0 && totalCash >= 45) {
      const deal = state.businessDeals[0];
      const res = performBasicAction(state, role, discardId, { kind: 'business_deal', dealId: deal.id });
      if (res !== state) return res;
    }

    // d) Propose Neoliberal Bill
    if (state.actionTurn === 4) {
      const bill = desiredPolicyTarget(state, 'capitalist');
      if (bill) {
        const res = performBasicAction(state, role, discardId, {
          kind: 'propose_bill',
          policyId: bill.policyId,
          target: bill.target,
        });
        if (res !== state) return res;
      }
    }
  } else if (role === 'middle') {
    // a) Build Middle Class company if affordable & fewer than 5 companies
    const mcCount = state.companies.filter((c) => c.owner === 'middle').length;
    const affordable = state.middleMarket.find((m) => m.cost <= p.money - 12);
    if (affordable && mcCount < 5) {
      const res = performBasicAction(state, role, discardId, { kind: 'build_company', defId: affordable.id });
      if (res !== state) return res;
    }

    // b) Assign unemployed Middle Class workers
    const unemployed = state.unemployedWorkers.filter((w) => w.owner === 'middle');
    if (unemployed.length > 0) {
      const assigns: Array<{ workerId: string; companyUid: string }> = [];
      for (const w of unemployed.slice(0, 3)) {
        const co = state.companies.find((c) => getOpenSlotForWorker(c, w).open);
        if (co) assigns.push({ workerId: w.id, companyUid: co.uid });
      }
      if (assigns.length > 0) {
        const res = performBasicAction(state, role, discardId, { kind: 'assign_workers', assignments: assigns });
        if (res !== state) return res;
      }
    }

    // c) Export for cash + 1 VP
    for (const g of ['luxury', 'health', 'education', 'food'] as MarketGoodType[]) {
      const offer = state.exportCard.offers[g];
      if (p.goods[g] >= offer.qty && (g !== 'food' || p.goods.food >= offer.qty + 3)) {
        const res = performBasicAction(state, role, discardId, { kind: 'export_goods', good: g });
        if (res !== state) return res;
      }
    }

    // d) Extra Shift on an operational Middle Class company!
    const extraCo = state.companies.find(
      (c) => c.owner === 'middle' && isCompanyOperational(c) && c.workers.some((w) => !w.committed)
    );
    if (extraCo && state.actionTurn === 2) {
      const res = performBasicAction(state, role, discardId, { kind: 'extra_shift', companyUid: extraCo.uid });
      if (res !== state) return res;
    }
  } else if (role === 'state') {
    // a) Resolve an active State Event if affordable!
    for (const ev of state.stateEvents) {
      const res = performBasicAction(state, role, discardId, { kind: 'state_event', eventId: ev.id });
      if (res !== state) return res;
    }

    // b) Meet with MPs of the lowest-Legitimacy class if State has ≥2 Influence!
    if (p.goods.influence >= 2) {
      const legRoles: ('working' | 'middle' | 'capitalist')[] = ['working', 'middle', 'capitalist'];
      legRoles.sort((a, b) => p.legitimacy[a] - p.legitimacy[b]);
      const lowest = legRoles[0];
      const res = performBasicAction(state, role, discardId, { kind: 'meet_mps', targetRole: lowest });
      if (res !== state) return res;
    }

    // c) Propose a Bill matching Political Agenda
    if (state.actionTurn === 3) {
      const bill = desiredPolicyTarget(state, 'state');
      if (bill) {
        const res = performBasicAction(state, role, discardId, {
          kind: 'propose_bill',
          policyId: bill.policyId,
          target: bill.target,
        });
        if (res !== state) return res;
      }
    }
  }

  // Fallback: Play highest-value Action Card effect directly from hand!
  return playActionCardEffect(state, role, p.hand[0].id);
}
