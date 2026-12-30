import { cardDef } from '../data/cards';
import { IDOL_SLOT_OPTIONS, IDOL_SLOT_POINTS, SITE_SLOTS, TEMPLE_STACKS, boardSide } from '../data/board';
import type { AnswerValue, ArnakAction, ArnakState, CardInst, PlayerState, Pending, TravelIcon } from '../types';
import {
  applyArnakAction,
  assistantDef,
  availableArchaeologists,
  canAfford,
  canPayResearch,
  canPlayCard,
  cardPrice,
  digTargets,
  discoverTargets,
  eligibleActivate,
  eligibleOvercome,
  findPayment,
  freeSpaces,
  guardianDef,
  isDiscovered,
  placedArchaeologists,
  researchOptions,
  researchRow,
  runRivalTurn,
  scorePlayer,
  templeTileCost,
  discountBag,
} from './arnakEngine';

export const AI_WEIGHTS = {
  coin: 0.9,
  compass: 1.0,
  tablet: 1.3,
  arrowhead: 1.9,
  jewel: 2.8,
  glassRow: 2.4,
  bookRow: 1.6,
};
const RES_KEYS_AI = ['coin', 'compass', 'tablet', 'arrowhead', 'jewel'] as const;
const ASSISTANT_PREFERENCE = ['a611', 'a610', 'a607', 'a608', 'a603', 'a601', 'a602', 'a606', 'a604', 'a703', 'a605', 'a609'];
const ROUND_RES_FACTOR = [1, 1, 0.95, 0.8, 0.35];

function cardKeepValue(c: CardInst): number {
  const d = cardDef(c.id);
  if (d.kind === 'fear') return 0.15;
  if (d.kind === 'funding' || d.kind === 'exploration') return 0.75;
  return 1.4;
}

/** Heuristic position value for a player: final-score points plus the worth of resources and engine. */
export function evaluate(state: ArnakState, pi: number): number {
  const p = state.players[pi];
  const s = scorePlayer(p, state);
  const round = state.round;
  const left = Math.max(0, 5 - round);
  const rf = state.gameOver ? 0 : ROUND_RES_FACTOR[round - 1] ?? 0.3;
  let v = s.total;
  for (const k of RES_KEYS_AI) v += p.res[k] * AI_WEIGHTS[k] * rf;
  if (state.gameOver) return v;
  // Engine value: bought cards will be played again in later rounds.
  for (const c of [...p.deck, ...p.hand, ...p.play]) {
    const d = cardDef(c.id);
    if (d.kind === 'item') v += 0.55 * left + 0.2;
    else if (d.kind === 'artifact') v += 0.45 * left;
    else if (d.kind === 'fear') v -= 0.35 * left;
  }
  // Cards in hand: the first ones can still send archaeologists out (worth a dig), the rest are spare travel/effects.
  const archLeft = availableArchaeologists(state, pi);
  const handVals = p.hand.map(cardKeepValue).sort((a, b) => b - a);
  const active = state.turn.player === pi;
  handVals.forEach((hv, i) => {
    if (p.passed) {
      // Kept cards only replace next round's draws.
      v += Math.min(hv, 0.45);
      return;
    }
    const digSlot = i < archLeft && hv > 0.3 && left >= 0;
    v += (digSlot ? hv + 0.8 : hv) * (active ? 1 : 0.7);
  });
  for (const a of p.assistants) v += (a.gold ? 1.6 : 1.2) * (left + 0.8) + (a.exhausted ? 0 : 0.5);
  for (const g of p.guardians) if (!g.boonUsed) v += 1.0;
  v += p.idols * 0.6 * Math.min(1, left);
  // Snake Temple: a token still below the rescue bridge needs an idol from the crates to cross it.
  if (boardSide(state).rescue && left > 0) {
    const waiting = [p.glass, p.book].filter((t) => researchRow(t) < 4).length;
    v += Math.min(p.idols, waiting) * 1.6;
  }
  // Archaeologists sitting with an awake guardian will bring Fear home.
  if (!p.noGuardianFear) {
    for (const site of state.board.sites) {
      if (site.guardian && site.spaces.some((o) => o?.player === pi)) v -= 1.25 + 0.3 * left;
    }
  }
  // Research momentum: being higher on the track opens better rows later.
  const rowOf = (sp: string) => (sp === 'temple' ? 8 : Number(sp.slice(1, 2)) || 0);
  const momentum = Math.min(1, (left + 1) / 3);
  v += rowOf(p.glass) * AI_WEIGHTS.glassRow * momentum + rowOf(p.book) * AI_WEIGHTS.bookRow * momentum;
  v += availableArchaeologists(state, pi) * 0.15;
  return v;
}

// ---------------------------------------------------------------- quick (non-simulating) decisions

function worstCard(cards: CardInst[]): CardInst | undefined {
  return [...cards].sort((a, b) => cardKeepValue(a) - cardKeepValue(b))[0];
}

function bestCard(cards: CardInst[]): CardInst | undefined {
  return [...cards].sort((a, b) => cardKeepValue(b) - cardKeepValue(a))[0];
}

export function quickAnswer(state: ArnakState): AnswerValue {
  const pend = state.pending!;
  const pi = state.turn.player;
  const p = state.players[pi];
  switch (pend.type) {
    case 'option': {
      const picked = pend.picked ?? [];
      const idx = pend.options.findIndex((o, i) => !o.disabled && !picked.includes(i));
      if (idx < 0) return { kind: 'skip' };
      return { kind: 'option', index: idx };
    }
    case 'selectCard': {
      if (pend.purpose === 'exile') {
        const fear = [...p.play, ...p.hand].find((c) => cardDef(c.id).kind === 'fear');
        if (fear) return { kind: 'card', uid: fear.uid };
        if (pend.allowFearTile) return { kind: 'fearTile' };
        const basic = p.play.find((c) => ['funding', 'exploration'].includes(cardDef(c.id).kind));
        if (basic && state.round >= 2) return { kind: 'card', uid: basic.uid };
        return { kind: 'skip' };
      }
      if (pend.purpose === 'useUp') {
        const c = worstCard(p.hand);
        if (!c) return { kind: 'skip' };
        if (pend.optional && cardKeepValue(c) > 1.3 && !(pend.then ?? []).length) return { kind: 'skip' };
        return { kind: 'card', uid: c.uid };
      }
      if (pend.purpose === 'keep') {
        const c = bestCard(pend.drawn ?? []);
        return c ? { kind: 'card', uid: c.uid } : { kind: 'skip' };
      }
      return { kind: 'skip' };
    }
    case 'arch': {
      const choice = bestArchTarget(state, pend.travelDiscount, pend.compassDiscount);
      return choice ?? { kind: 'skip' };
    }
    case 'freeDigL0': {
      const sites = state.board.sites.filter((s) => s.level === 0 && freeSpaces(s).length);
      const order = [3, 4, 2, 1, 0];
      const site = order.map((i) => sites.find((s) => s.index === i)).find(Boolean);
      return site ? { kind: 'site', site: site.index, space: freeSpaces(site)[0] } : { kind: 'skip' };
    }
    case 'buy': {
      const opts = buyOptions(state, pend);
      opts.sort((a, b) => b.points - a.points);
      return opts[0] ? { kind: 'buy', slot: opts[0].slot } : { kind: 'skip' };
    }
    case 'artifactEffect':
      return { kind: 'option', index: 0 };
    case 'research': {
      if (pend.token !== 'book' && p.glass === 'temple') {
        for (let s = 0; s < TEMPLE_STACKS.length; s++) {
          for (let d = 0; d < Math.max(1, pend.discounts.length); d++) {
            if (state.board.templeStacks[s] > 0 && canAfford(p, discountBag(templeTileCost(s, state), pend.discounts[d]))) return { kind: 'temple', stack: s, discount: d };
          }
        }
      }
      for (const o of researchOptions(state, p, pend.token)) {
        for (let d = 0; d < Math.max(1, pend.discounts.length); d++) {
          if (canPayResearch(p, o, pend.discounts[d], pend.free)) return { kind: 'research', token: o.token, dest: o.dest, discount: d };
        }
      }
      return { kind: 'skip' };
    }
    case 'lostTempleBonus':
      return { kind: 'bonus', index: 0 };
    case 'researchBonusChoice':
      return { kind: 'bonus', index: Math.max(0, (state.board.rowBonus ?? []).findIndex(Boolean)) };
    case 'rescueAssistant': {
      const stack = state.board.rescueStack ?? [];
      const best = [...stack].sort((a, b) => ASSISTANT_PREFERENCE.indexOf(a) - ASSISTANT_PREFERENCE.indexOf(b))[0];
      return { kind: 'assistant', index: stack.indexOf(best) };
    }
    case 'overcome': {
      const t = eligibleOvercome(state, pi, pend.notOccupiedByOthers);
      return t.length ? { kind: 'site', site: t[0] } : { kind: 'skip' };
    }
    case 'activate': {
      const t = eligibleActivate(state, pi, pend.levels, pend.unoccupied, pend.mine).filter((s) => !pend.used.includes(s));
      const affordable = t.filter((s) => !(state.board.sites[s].level === 2 && pend.l2Surcharge && !canAfford(p, pend.l2Surcharge)));
      return affordable.length ? { kind: 'site', site: affordable[affordable.length - 1] } : { kind: 'skip' };
    }
    case 'pickAssistant': {
      const stacks = state.board.assistantStacks.map((s, i) => ({ id: s[0], i })).filter((x) => x.id);
      stacks.sort((a, b) => ASSISTANT_PREFERENCE.indexOf(a.id) - ASSISTANT_PREFERENCE.indexOf(b.id));
      return stacks[0] ? { kind: 'assistant', index: stacks[0].i } : { kind: 'skip' };
    }
    case 'pickOwnAssistant': {
      if (pend.purpose === 'upgrade') {
        const i = p.assistants.findIndex((a) => !a.gold);
        return i >= 0 ? { kind: 'assistant', index: i } : { kind: 'skip' };
      }
      if (pend.purpose === 'refresh') {
        const i = p.assistants.findIndex((a) => a.exhausted);
        return i >= 0 ? { kind: 'assistant', index: i } : { kind: 'skip' };
      }
      return { kind: 'skip' };
    }
    case 'idolSlotEffect':
      return { kind: 'option', index: p.res.coin > 0 ? 0 : 1 };
    case 'payTravel': {
      const pay = findPayment(state, p, pend.icons);
      return pay ? { kind: 'pay', pay } : { kind: 'skip' };
    }
    case 'moveGuardian':
    case 'relocate':
    case 'stoneKey':
      return { kind: 'skip' };
  }
}

function buyOptions(state: ArnakState, pend: Extract<Pending, { type: 'buy' }>) {
  const p = state.players[state.turn.player];
  const out: { slot: number | 'top'; points: number }[] = [];
  state.board.cardRow.forEach((id, slot) => {
    if (!id) return;
    const d = cardDef(id);
    if (pend.kind !== 'either' && d.kind !== pend.kind) return;
    if (!pend.free && !canAfford(p, cardPrice(id, pend.discount))) return;
    out.push({ slot, points: d.points });
  });
  if (pend.topCard && (pend.free || canAfford(p, cardPrice(pend.topCard, pend.discount)))) out.push({ slot: 'top', points: cardDef(pend.topCard).points });
  return out;
}

function bestArchTarget(state: ArnakState, discount: TravelIcon[] = [], compassDiscount = 0): AnswerValue | null {
  const pi = state.turn.player;
  const p = state.players[pi];
  for (const d of discoverTargets(state)) {
    const need = Math.max(0, d.compasses - compassDiscount);
    if (p.res.compass < need) continue;
    const pay = findPayment(state, p, d.cost, discount);
    if (pay) return { kind: 'site', site: d.site, pay };
  }
  const digs = digTargets(state).sort((a, b) => SITE_SLOTS[b.site].level - SITE_SLOTS[a.site].level);
  for (const d of digs) {
    const pay = findPayment(state, p, d.cost, discount);
    if (pay) return { kind: 'site', site: d.site, space: d.space, pay };
  }
  return null;
}

// ---------------------------------------------------------------- simulation helpers

function settle(state: ArnakState, pi: number, depth = 0): ArnakState {
  let s = state;
  let guard = 0;
  while (s.pending && !s.gameOver && s.turn.player === pi && !s.rivalTurn && guard++ < 25) {
    const ans = depth < 1 ? smartAnswer(s, depth + 1) : quickAnswer(s);
    const res = applyArnakAction(s, pi, { t: 'answer', value: ans });
    if (res.error) {
      const fallback = applyArnakAction(s, pi, { t: 'answer', value: { kind: 'skip' } });
      if (fallback.error) break;
      s = fallback.state;
    } else s = res.state;
  }
  return s;
}

function simulate(state: ArnakState, pi: number, actions: ArnakAction[], depth = 0): ArnakState | null {
  // Without the journal, which every step would copy.
  let s: ArnakState = { ...state, log: [] };
  for (const a of actions) {
    const res = applyArnakAction(s, pi, a);
    if (res.error) return null;
    s = settle(res.state, pi, depth);
  }
  return s;
}

/** Simulation-backed answer: try candidate answers and keep the best evaluation. */
function smartAnswer(state: ArnakState, depth = 0): AnswerValue {
  const pend = state.pending!;
  const pi = state.turn.player;
  const p = state.players[pi];
  const candidates: AnswerValue[] = [];
  switch (pend.type) {
    case 'option':
      pend.options.forEach((o, i) => {
        if (!o.disabled && !(pend.picked ?? []).includes(i)) candidates.push({ kind: 'option', index: i });
      });
      if (pend.skippable) candidates.push({ kind: 'skip' });
      break;
    case 'buy':
      for (const o of buyOptions(state, pend)) candidates.push({ kind: 'buy', slot: o.slot });
      candidates.push({ kind: 'skip' });
      break;
    case 'artifactEffect':
      candidates.push({ kind: 'option', index: 0 }, { kind: 'skip' });
      break;
    case 'activate': {
      const t = eligibleActivate(state, pi, pend.levels, pend.unoccupied, pend.mine).filter((s) => !pend.used.includes(s));
      for (const s of t) candidates.push({ kind: 'site', site: s });
      candidates.push({ kind: 'skip' });
      break;
    }
    case 'research': {
      for (const o of researchOptions(state, p, pend.token)) {
        for (let d = 0; d < Math.max(1, pend.discounts.length); d++) candidates.push({ kind: 'research', token: o.token, dest: o.dest, discount: d });
      }
      if (pend.token !== 'book' && p.glass === 'temple') {
        for (let s = 0; s < TEMPLE_STACKS.length; s++) for (let d = 0; d < Math.max(1, pend.discounts.length); d++) candidates.push({ kind: 'temple', stack: s, discount: d });
      }
      candidates.push({ kind: 'skip' });
      break;
    }
    case 'arch': {
      for (const d of discoverTargets(state)) {
        if (p.res.compass < Math.max(0, d.compasses - pend.compassDiscount)) continue;
        const pay = findPayment(state, p, d.cost, pend.travelDiscount);
        if (pay) candidates.push({ kind: 'site', site: d.site, pay });
      }
      for (const d of digTargets(state)) {
        const pay = findPayment(state, p, d.cost, pend.travelDiscount);
        if (pay) candidates.push({ kind: 'site', site: d.site, space: d.space, pay });
      }
      candidates.push({ kind: 'skip' });
      break;
    }
    case 'pickAssistant':
      state.board.assistantStacks.forEach((s, i) => s.length && candidates.push({ kind: 'assistant', index: i }));
      break;
    case 'idolSlotEffect':
      IDOL_SLOT_OPTIONS.forEach((_, i) => candidates.push({ kind: 'option', index: i }));
      break;
    case 'researchBonusChoice':
      (state.board.rowBonus ?? []).forEach((b, i) => b && candidates.push({ kind: 'bonus', index: i }));
      break;
    case 'lostTempleBonus':
      state.board.lostTempleBonus.forEach((_, i) => candidates.push({ kind: 'bonus', index: i }));
      break;
    default:
      return quickAnswer(state);
  }
  if (candidates.length <= 1) return candidates[0] ?? quickAnswer(state);
  let best: { a: AnswerValue; v: number } | null = null;
  for (const a of candidates) {
    const res = applyArnakAction(state, pi, { t: 'answer', value: a });
    if (res.error) continue;
    const s = settle(res.state, pi, depth + 1);
    const v = evaluate(s, pi);
    if (!best || v > best.v) best = { a, v };
  }
  return best?.a ?? quickAnswer(state);
}

// ---------------------------------------------------------------- turn planning

function mainCandidates(state: ArnakState, pi: number): ArnakAction[][] {
  const p = state.players[pi];
  const out: ArnakAction[][] = [];
  const freeCards = (exclude: string[]) =>
    p.hand
      .filter((c) => !exclude.includes(c.uid))
      .filter((c) => {
        const d = cardDef(c.id);
        return d.free && d.kind !== 'fear' && d.effect.every((e) => e.k === 'gain');
      })
      .map((c) => ({ t: 'playCard', uid: c.uid }) as ArnakAction);
  const withPrefix = (main: ArnakAction, used: string[]) => {
    out.push([main]);
    const pre = freeCards(used);
    if (pre.length) out.push([...pre, main]);
  };

  if (availableArchaeologists(state, pi) > 0) {
    for (const d of digTargets(state)) {
      const pay = findPayment(state, p, d.cost);
      if (pay) withPrefix({ t: 'dig', site: d.site, space: d.space, pay }, pay.cards);
    }
    for (const d of discoverTargets(state)) {
      const pay = findPayment(state, p, d.cost);
      if (pay) withPrefix({ t: 'discover', site: d.site, pay }, pay.cards);
    }
  }
  for (const site of state.board.sites) {
    if (!site.guardian || !site.spaces.some((o) => o?.player === pi)) continue;
    const g = guardianDef(site.guardian);
    const pay = findPayment(state, p, g.travel, [], g.cost.coin ?? 0);
    if (!pay) continue;
    if (g.useUp) {
      const u = worstCard(p.hand.filter((c) => !pay.cards.includes(c.uid)));
      if (!u) continue;
      withPrefix({ t: 'overcome', site: site.index, pay: { ...pay, useUp: u.uid } }, [...pay.cards, u.uid]);
    } else withPrefix({ t: 'overcome', site: site.index, pay }, pay.cards);
  }
  state.board.cardRow.forEach((id, slot) => {
    if (id) withPrefix({ t: 'buy', slot }, []);
  });
  for (const o of researchOptions(state, p)) withPrefix({ t: 'research', token: o.token, dest: o.dest }, []);
  if (p.glass === 'temple') TEMPLE_STACKS.forEach((_, i) => withPrefix({ t: 'templeTile', stack: i }, []));
  for (const c of p.hand) {
    const d = cardDef(c.id);
    if (d.kind === 'fear' || d.free) continue;
    if (!canPlayCard(state, pi, c.uid)) withPrefix({ t: 'playCard', uid: c.uid }, [c.uid]);
    if (d.passAlt && !canPlayCard(state, pi, c.uid, true)) out.push([{ t: 'playCard', uid: c.uid, alt: true }]);
  }
  p.assistants.forEach((a, i) => {
    if (a.exhausted) return;
    const side = a.gold ? assistantDef(a.id).gold : assistantDef(a.id).silver;
    if (!side.free) out.push([{ t: 'assistant', index: i }]);
  });
  return out;
}

function freeCandidates(state: ArnakState, pi: number): ArnakAction[] {
  const p = state.players[pi];
  const out: ArnakAction[] = [];
  for (const c of p.hand) {
    const d = cardDef(c.id);
    if (d.free && d.kind !== 'fear' && !canPlayCard(state, pi, c.uid)) out.push({ t: 'playCard', uid: c.uid });
    if (d.passAlt && d.free && !state.turn.mainDone && !canPlayCard(state, pi, c.uid, true)) {
      // pass alternatives are handled with the pass decision
    }
  }
  p.assistants.forEach((a, i) => {
    if (a.exhausted) return;
    const side = a.gold ? assistantDef(a.id).gold : assistantDef(a.id).silver;
    if (!side.free) return;
    side.options.forEach((opt, oi) => {
      if (opt.some((e) => e.k === 'travel')) return;
      out.push({ t: 'assistant', index: i, option: oi });
    });
  });
  if (p.idols > 0 && p.idolSlots.some((u) => !u)) IDOL_SLOT_OPTIONS.forEach((_, i) => out.push({ t: 'idol', option: i }));
  p.guardians.forEach((g, i) => {
    if (g.boonUsed) return;
    const def = guardianDef(g.id);
    if (!def.boonTravel) out.push({ t: 'boon', index: i });
  });
  return out;
}

/** Decide the next action for an AI-controlled player (or answer its pending decision). */
export function chooseAiAction(state: ArnakState): ArnakAction {
  const pi = state.turn.player;
  if (state.pending) return { t: 'answer', value: smartAnswer(state) };
  const p = state.players[pi];
  const base = evaluate(state, pi);

  // Free actions that clearly help
  let bestFree: { a: ArnakAction; v: number } | null = null;
  for (const a of freeCandidates(state, pi)) {
    const s = simulate(state, pi, [a]);
    if (!s) continue;
    let v = evaluate(s, pi);
    if (a.t === 'idol') {
      const slot = p.idolSlots.findIndex((u) => !u);
      v -= state.round < 5 ? 0.4 : 0; // keep slots flexible early
      if (slot >= 0 && IDOL_SLOT_POINTS[slot] >= 3 && state.round < 4) v -= 1;
    }
    if (!bestFree || v > bestFree.v) bestFree = { a, v };
  }
  const freeThreshold = state.turn.mainDone ? 0.05 : 0.25;
  if (bestFree && bestFree.v > base + freeThreshold) return bestFree.a;

  if (state.turn.mainDone) return { t: 'endTurn' };

  let bestMain: { seq: ArnakAction[]; v: number } | null = null;
  for (const seq of mainCandidates(state, pi)) {
    const s = simulate(state, pi, seq);
    if (!s) continue;
    const v = evaluate(s, pi);
    if (!bestMain || v > bestMain.v) bestMain = { seq, v };
  }
  const passState = simulate(state, pi, [{ t: 'pass' }]);
  const passValue = passState ? evaluate(passState, pi) : base;
  if (bestMain && bestMain.v > passValue + 0.1) return bestMain.seq[0];
  return { t: 'pass' };
}

/**
 * The next step of the computer or of the solo rival. Gives back the same state when nobody but a person has to
 * move. A move that the engine refuses must not stop the table, so there is always something simpler to do.
 */
export function computerStep(state: ArnakState): ArnakState {
  if (state.gameOver) return state;
  if (state.rivalTurn) return runRivalTurn(state);
  const pi = state.turn.player;
  if (!state.players[pi].isAi) return state;
  const ideas: (() => ArnakAction)[] = [
    () => chooseAiAction(state),
    () => (state.pending ? { t: 'answer', value: quickAnswer(state) } : { t: 'endTurn' }),
    () => (state.pending ? { t: 'answer', value: { kind: 'skip' } } : { t: 'pass' }),
  ];
  for (const idea of ideas) {
    try {
      const res = applyArnakAction(state, pi, idea());
      if (!res.error) return res.state;
    } catch {
      // The next idea is simpler.
    }
  }
  return state;
}

export type { PlayerState };
