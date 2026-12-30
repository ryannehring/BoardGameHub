import { DISCOVER_COST, SITE_SLOTS, TEMPLE_STACKS, boardSide, researchSpace } from '../data/board';
import { cardDef } from '../data/cards';
import type { ArnakState, Effect, PaymentSpec, Pending, PlayerState, ResBag, ResearchSpaceId, ResearchToken } from '../types';
import {
  artifactSlots,
  assistantDef,
  availableArchaeologists,
  bagTotal,
  canAfford,
  canPayResearch,
  canPlayCard,
  cardPrice,
  describeBag,
  digTargets,
  discountBag,
  discoverTargets,
  eligibleActivate,
  eligibleOvercome,
  findPayment,
  freeSpaces,
  guardianDef,
  isDiscovered,
  itemSlots,
  placedArchaeologists,
  playerOnSite,
  researchOptions,
  researchRow,
  siteEffect,
  siteOccupied,
  spend,
  templeTileCost,
} from './arnakEngine';
import { describeTravel } from './words';

/** The player after paying: what is left decides whether the rest of an effect still helps. */
function after(p: PlayerState, cost: ResBag): PlayerState {
  const left = { ...p, res: { ...p.res } };
  spend(left, cost);
  return left;
}

function reason(state: ArnakState, pi: number, p: PlayerState, e: Effect): string | null {
  const unless = (ok: boolean, why: string) => (ok ? null : why);
  switch (e.k) {
    case 'pay':
      return canAfford(p, e.r) ? nothing(state, pi, after(p, e.r), e.then) : `You need ${describeBag(e.r)} for this.`;
    case 'payTravel':
      return findPayment(state, p, e.icons) ? nothing(state, pi, p, e.then) : 'You cannot pay the way for this: no card, and no 2 coins for a plane.';
    case 'useUp':
      if (!e.then.length) return 'You would only use up a card.';
      return p.hand.length ? nothing(state, pi, p, e.then) : 'You have no other card in your hand to use up.';
    case 'choose': {
      const why = e.options.map((o) => nothing(state, pi, p, o));
      return why.includes(null) ? null : why[0];
    }
    case 'draw':
    case 'drawBottom':
    case 'drawKeep':
    case 'bottomKeep':
      return unless(p.deck.length > 0, 'Your deck is empty: there is no card to draw.');
    case 'exile':
      return unless(p.hand.length + p.play.length + p.fearTiles > 0, 'You have no card to exile.');
    case 'trade':
      return unless(p.res.tablet > 0 || p.res.arrowhead > 0, 'You have no tablet and no arrowhead to swap.');
    case 'refresh':
      return unless(p.assistants.some((a) => a.exhausted), 'None of your assistants has been used yet.');
    case 'travel': {
      const choice = state.pending?.type;
      if (choice === 'arch' || choice === 'payTravel' || p.assistants.some((a) => !a.exhausted
        && (a.gold ? assistantDef(a.id).gold : assistantDef(a.id).silver).options.some((o) => o.some((x) => x.k === 'payTravel')))) return null;
      if (state.turn.mainDone) return 'You have taken your action this turn, so there is no way left to pay.';
      return unless(
        availableArchaeologists(state, pi) > 0
          || state.board.sites.some((s) => s.guardian && playerOnSite(s, pi) && guardianDef(s.guardian).travel.length > 0),
        'Both of your archaeologists are out already, so there is no way left to pay.');
    }
    case 'arch':
      if (availableArchaeologists(state, pi) <= 0) return 'Both of your archaeologists are out already.';
      return unless(
        digTargets(state).some((d) => findPayment(state, p, d.cost, e.travelDiscount))
          || discoverTargets(state).some((d) => p.res.compass >= d.compasses - (e.compassDiscount ?? 0) && findPayment(state, p, d.cost, e.travelDiscount)),
        'You cannot pay the rest of the way to any site.');
    case 'freeDigL0':
      if (availableArchaeologists(state, pi) <= 0) return 'Both of your archaeologists are out already.';
      return unless(state.board.sites.some((s) => s.level === 0 && freeSpaces(s).length > 0), 'Every site in the bottom row is full.');
    case 'overcomeFree':
      return unless(eligibleOvercome(state, pi, !!e.notOccupiedByOthers).length > 0, e.notOccupiedByOthers ? 'There is no guardian you can reach.' : 'There is no guardian beside your archaeologists.');
    case 'activate': {
      const sites = eligibleActivate(state, pi, e.levels, !!e.unoccupied, !!e.mine)
        .filter((i) => SITE_SLOTS[i].level < 2 || !e.l2Surcharge || canAfford(p, e.l2Surcharge));
      return unless(sites.length > 0, e.mine
        ? 'None of your archaeologists is on a site you can use.'
        : e.levels.includes(0) ? 'Every site in the bottom row is taken.' : `Nobody has discovered a level-${e.levels[0]} site yet.`);
    }
    case 'buy': {
      const hidden = e.includeTop && (e.kind === 'item' ? state.board.itemDeck : state.board.artifactDeck).length > 0;
      const row = state.board.cardRow.some((id) => id && (e.kind === 'either' || cardDef(id).kind === e.kind) && canAfford(p, cardPrice(id, e.discount)));
      return unless(hidden || row, 'You cannot pay for any card in the row, not even with the discount.');
    }
    case 'gainCard':
      return unless((e.kind === 'item' ? itemSlots(state) : artifactSlots(state)).some((i) => state.board.cardRow[i]), `There is no ${e.kind} in the row.`);
    case 'research': {
      const discounts = e.discounts?.length ? e.discounts : [{}];
      const step = researchOptions(state, p, e.token).some((o) => discounts.some((d) => canPayResearch(p, o, d, e.free)));
      const tile = e.token !== 'book' && p.glass === 'temple'
        && TEMPLE_STACKS.some((_, i) => state.board.templeStacks[i] > 0 && discounts.some((d) => canAfford(p, discountBag(templeTileCost(i, state), d))));
      return unless(step || tile, e.free
        ? 'Your notebook cannot move up now: it can never be higher than your magnifying glass.'
        : 'You cannot pay for any step on the research track, not even with the discount.');
    }
    case 'gainAssistant':
      if (p.assistants.length >= 2) return 'You have two assistants already, and there is no room for a third.';
      return unless(state.board.assistantStacks.some((s) => s.length), 'No assistant is left.');
    case 'rescueAssistant':
      if (p.assistants.length >= 2) return 'You have two assistants already, and there is no room for a third.';
      return unless(!!state.board.rescueStack?.length, 'No assistant is waiting there any more.');
    case 'upgradeAssistant':
      return unless(p.assistants.some((a) => !a.gold), 'You have no silver assistant who could turn to gold.');
    case 'assistantSide':
      return unless(state.board.assistantStacks.some((s) => s.length), 'No assistant is left.');
    case 'swapAssistant':
      return unless(p.assistants.length > 0 && state.board.assistantStacks.some((s) => s.length), 'You have no assistant to swap.');
    case 'perGuardian':
      return unless(p.guardians.length > 0 || state.board.sites.some((s) => s.guardian && playerOnSite(s, pi)), 'You have not met a guardian yet.');
    case 'perIdol':
      return unless(p.idols > 0 || p.idolSlots.includes(true), 'You have no idol yet.');
    case 'perPlacedArch':
      return unless(placedArchaeologists(state, pi).length > 0, 'None of your archaeologists is on a site.');
    case 'moveGuardian':
      if (!state.board.sites.some((s) => s.guardian && playerOnSite(s, pi))) return 'There is no guardian beside your archaeologists.';
      return unless(state.board.sites.some((s) => s.level < 2 && isDiscovered(s) && !s.guardian && !siteOccupied(s)), 'There is no empty site to send the guardian to.');
    case 'revealSite':
      return unless(state.board.siteStacks[e.level].length > 0, 'No hidden site is left.');
    case 'hammer':
      return unless(state.board.itemExile.length > 0 || itemSlots(state).some((i) => state.board.cardRow[i]), 'There is no item to take.');
    case 'relocate': {
      const placed = placedArchaeologists(state, pi);
      if (!placed.length) return 'None of your archaeologists is on a site.';
      return unless(placed.some((a) => state.board.sites.some((s) => s.index !== a.site && e.levels.includes(s.level) && isDiscovered(s) && freeSpaces(s).length > 0)), 'There is no free site to move to.');
    }
    case 'stoneKey':
      return unless(p.idolSlots.includes(true), 'You have no idol in a slot yet.');
    default:
      return null;
  }
}

function nothing(state: ArnakState, pi: number, p: PlayerState, effects: readonly Effect[]): string | null {
  let first: string | null = null;
  for (const e of effects) {
    if (e.k === 'spend' && !canAfford(p, e.r)) return `You need ${describeBag(e.r)} for this.`;
    const why = reason(state, pi, p, e);
    if (!why) return null;
    first ??= why;
  }
  return first;
}

/** Why an effect would give nothing at all now. Null when at least one part of it helps. */
export function whyNothing(state: ArnakState, pi: number, effects: readonly Effect[]): string | null {
  return nothing(state, pi, state.players[pi], effects);
}

/** The same for a card from the hand: it is gone when its effect starts, and an artifact costs a tablet. */
export function whyCardDoesNothing(state: ArnakState, pi: number, uid: string, alt = false): string | null {
  const p = state.players[pi];
  const card = p.hand.find((c) => c.uid === uid);
  if (!card) return null;
  const def = cardDef(card.id);
  const cost = def.kind === 'artifact' ? { tablet: 1 } : {};
  const left = after({ ...p, hand: p.hand.filter((c) => c !== card), play: def.exileSelf ? p.play : [...p.play, card] }, cost);
  return nothing(state, pi, left, (alt ? def.passAlt : undefined) ?? def.effect);
}

/** The same for the reward of a site, once the way there is paid: the last card may be gone by then. */
export function whySiteGivesNothing(state: ArnakState, index: number, pay: PaymentSpec): string | null {
  const pi = state.turn.player;
  const p = state.players[pi];
  const left = after({ ...p, hand: p.hand.filter((c) => !pay.cards.includes(c.uid)) }, { coin: pay.coinPlanes * 2 });
  return nothing(state, pi, left, siteEffect(state.board.sites[index]));
}

/** An assistant who would help now: for free, or as the action of the turn. */
export function assistantHelps(state: ArnakState, pi: number, free: boolean): boolean {
  return state.players[pi].assistants.some((a) => {
    const side = a.gold ? assistantDef(a.id).gold : assistantDef(a.id).silver;
    return !a.exhausted && side.free === free && side.options.some((o) => !whyNothing(state, pi, o));
  });
}

/** Something in the camp would help now. */
export function campHelps(state: ArnakState, pi: number): boolean {
  const p = state.players[pi];
  return assistantHelps(state, pi, true)
    || (!state.turn.mainDone && assistantHelps(state, pi, false))
    || (p.idols > 0 && p.idolSlots.includes(false))
    || p.guardians.some((g) => !g.boonUsed && !whyNothing(state, pi, boonEffects(g.id)));
}

/** Free actions that would do something: worth a word before the turn ends. */
export function hasFreeAction(state: ArnakState, pi: number): boolean {
  return state.players[pi].hand.some((c) => cardDef(c.id).free && !canPlayCard(state, pi, c.uid) && !whyCardDoesNothing(state, pi, c.uid))
    || campHelps(state, pi);
}

export function boonEffects(guardianId: string): Effect[] {
  const g = guardianDef(guardianId);
  return g.boonTravel ? [{ k: 'travel', icons: [g.boonTravel] }] : g.boon ?? [];
}

// ---------------------------------------------------------------- Why something on the table cannot be used now

/** Where a choice is made: on the map, in the card row, on the research track, or in a window of its own. */
export function choicePlace(pend: Pending | null): 'map' | 'market' | 'research' | null {
  switch (pend?.type) {
    case 'arch':
    case 'freeDigL0':
    case 'overcome':
    case 'activate':
    case 'moveGuardian':
    case 'relocate':
      return 'map';
    case 'buy':
      return 'market';
    case 'research':
      return 'research';
    default:
      return null;
  }
}

const busy = (state: ArnakState): string | null =>
  state.pending ? 'Finish your current choice first.' : state.turn.mainDone ? 'You have taken your action this turn.' : null;

function short(p: PlayerState, cost: ResBag): string | null {
  const need = discountBag(cost, p.res);
  return bagTotal(need) ? `You still need ${describeBag(need)}.` : null;
}

function closestShort(p: PlayerState, costs: readonly ResBag[]): string | null {
  const needs = costs.map((c) => discountBag(c, p.res)).sort((a, b) => bagTotal(a) - bagTotal(b));
  return bagTotal(needs[0]) ? `You still need ${describeBag(needs[0])}.` : null;
}

/** What a card of the row costs now, with the discount of a running effect. */
export function priceNow(state: ArnakState, id: string): ResBag {
  const pend = state.pending;
  if (pend?.type !== 'buy' || (pend.kind !== 'either' && pend.kind !== cardDef(id).kind)) return cardPrice(id, 0);
  return pend.free ? {} : cardPrice(id, pend.discount);
}

/** All of these are about the player whose turn it is. */
export function whyNotBuy(state: ArnakState, id: string): string | null {
  const pend = state.pending;
  if (pend?.type !== 'buy') { const why = busy(state); if (why) return why; }
  else if (pend.kind !== 'either' && pend.kind !== cardDef(id).kind) return `This only brings you ${pend.kind === 'item' ? 'an item' : 'an artifact'}.`;
  return short(state.players[state.turn.player], priceNow(state, id));
}

/** For a site that does not glow. */
export function whyNotSite(state: ArnakState, index: number): string {
  const pi = state.turn.player;
  const p = state.players[pi];
  const site = state.board.sites[index];
  if (choicePlace(state.pending) === 'map') return 'You cannot use this site for your choice.';
  const why = busy(state);
  if (why) return why;
  if (site.guardian && playerOnSite(site, pi)) {
    const g = guardianDef(site.guardian);
    const need = discountBag(g.cost, p.res);
    const way = findPayment(state, p, g.travel, [], g.cost.coin ?? 0);
    return `To overcome the ${g.name} you still need ${bagTotal(need) ? describeBag(need) : way ? 'a card to use up' : `to pay ${describeTravel(g.travel)}`}.`;
  }
  if (availableArchaeologists(state, pi) <= 0) return 'Both of your archaeologists are out already. They come back when the round ends.';
  const found = isDiscovered(site);
  const compasses = DISCOVER_COST[site.level as 1 | 2];
  if (!found && p.res.compass < compasses) return `You need ${compasses} compasses, and you have ${p.res.compass}.`;
  if (found && !freeSpaces(site).length) return 'There is no free place for an archaeologist here.';
  const way = boardSide(state).sites[index].spaces[found ? freeSpaces(site)[0] : 0];
  return `You cannot pay the way: it takes ${describeTravel(way)}. Cards from your hand pay it, or a plane for 2 coins.`;
}

export function whyNotResearch(state: ArnakState, dest: ResearchSpaceId): string | null {
  const p = state.players[state.turn.player];
  const pend = state.pending;
  if (pend?.type !== 'research') { const why = busy(state); if (why) return why; }
  const steps = researchOptions(state, p, pend?.type === 'research' ? pend.token : undefined).filter((o) => o.dest === dest);
  if (!steps.length) return bookWaits(state, p, dest) ?? 'You cannot step here now. A marker climbs one row at a time, along the lines.';
  if (pend?.type === 'research' && pend.free) return null;
  const discounts = pend?.type === 'research' && pend.discounts.length ? pend.discounts : [{}];
  if (steps.some((o) => discounts.some((d) => canPayResearch(p, o, d)))) return null;
  if (steps.every((o) => o.idol) && !p.idols) return 'You need an idol for this step. Idols that are in a slot already do not count.';
  const eligible = steps.some((o) => !o.idol || p.idols > 0) ? steps.filter((o) => !o.idol || p.idols > 0) : steps;
  return closestShort(p, eligible.flatMap((o) => discounts.map((d) => discountBag(o.cost, d))));
}

/** The one rule about the two markers that everybody runs into. */
export function bookWaits(state: ArnakState, p: PlayerState, dest: ResearchSpaceId): string | null {
  return dest !== 'temple' && researchSpace(boardSide(state), p.book).next.includes(dest) && researchRow(dest) > researchRow(p.glass)
    ? 'The notebook waits: it can never be higher than your magnifying glass.'
    : null;
}

/** A step always brings points, but its reward can come to nothing. */
export function whyStepGivesNothing(state: ArnakState, pi: number, token: ResearchToken, dest: ResearchSpaceId, cost: ResBag): string | null {
  const row = boardSide(state).rows[researchRow(dest)];
  return row ? nothing(state, pi, after(state.players[pi], cost), row[token]) : null;
}

export function whyNotTemple(state: ArnakState, stack: number): string | null {
  const p = state.players[state.turn.player];
  const pend = state.pending;
  if (state.board.templeStacks[stack] <= 0) return 'No tile is left in this stack.';
  if (p.glass !== 'temple') return 'Your magnifying glass has to reach the Lost Temple first.';
  if (pend?.type !== 'research' || pend.token === 'book') { const why = busy(state); if (why) return why; }
  const discounts = pend?.type === 'research' && pend.discounts.length ? pend.discounts : [{}];
  const costs = discounts.map((d) => discountBag(templeTileCost(stack, state), d));
  return costs.some((c) => canAfford(p, c)) ? null : closestShort(p, costs);
}
