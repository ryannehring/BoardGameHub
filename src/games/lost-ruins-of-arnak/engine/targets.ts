import { TEMPLE_STACKS } from '../data/board';
import { cardDef } from '../data/cards';
import type { ArnakState, ResearchSpaceId, ResearchToken, TravelIcon } from '../types';
import {
  availableArchaeologists,
  canAfford,
  canPayResearch,
  canPlayCard,
  cardPrice,
  digTargets,
  discountBag,
  discoverTargets,
  eligibleActivate,
  eligibleOvercome,
  findPayment,
  freeSpaces,
  guardianDef,
  isDiscovered,
  placedArchaeologists,
  playerOnSite,
  researchOptions,
  siteOccupied,
  templeTileCost,
} from './arnakEngine';
import { assistantHelps, whyCardDoesNothing } from './hints';

export interface BoardTargets {
  spaces?: { site: number; space: number }[];
  discover?: number[];
  sites?: number[];
  guardians?: number[];
  rowSlots?: number[];
  research?: { token: ResearchToken; dest: ResearchSpaceId }[];
  temple?: number[];
  archaeologists?: { site: number; space: number }[];
}

/** Where the player could act now: these places glow. */
export function targetsOf(state: ArnakState, archFrom: { site: number } | null = null, guardFrom: number | null = null): BoardTargets {
  const pi = state.turn.player;
  const me = state.players[pi];
  const pend = state.pending;
  const { sites, cardRow, templeStacks } = state.board;
  const canGo = availableArchaeologists(state, pi) > 0;
  const digs = (discount?: TravelIcon[]) =>
    digTargets(state).filter((d) => findPayment(state, me, d.cost, discount)).map((d) => ({ site: d.site, space: d.space }));
  const finds = (cheaper = 0, discount?: TravelIcon[]) =>
    discoverTargets(state).filter((d) => me.res.compass >= d.compasses - cheaper && findPayment(state, me, d.cost, discount)).map((d) => d.site);
  const spacesOn = (index: number) => freeSpaces(sites[index]).map((space) => ({ site: index, space }));

  switch (pend?.type) {
    case undefined:
      if (state.turn.mainDone) return {};
      return {
        spaces: canGo ? digs() : [],
        discover: canGo ? finds() : [],
        guardians: sites
          .filter((s) => {
            if (!s.guardian || !playerOnSite(s, pi)) return false;
            const g = guardianDef(s.guardian);
            const pay = canAfford(me, g.cost) && findPayment(state, me, g.travel, [], g.cost.coin ?? 0);
            return Boolean(pay) && !(g.useUp && pay && me.hand.length <= pay.cards.length);
          })
          .map((s) => s.index),
        rowSlots: cardRow.flatMap((id, i) => (id && canAfford(me, cardPrice(id, 0)) ? [i] : [])),
        research: researchOptions(state, me).filter((o) => canPayResearch(me, o)),
        temple: me.glass === 'temple' ? TEMPLE_STACKS.flatMap((_, i) => (templeStacks[i] > 0 && canAfford(me, templeTileCost(i, state)) ? [i] : [])) : [],
      };
    case 'arch':
      return { spaces: digs(pend.travelDiscount), discover: finds(pend.compassDiscount, pend.travelDiscount) };
    case 'freeDigL0':
      return { spaces: sites.filter((s) => s.level === 0).flatMap((s) => spacesOn(s.index)) };
    case 'buy':
      return {
        rowSlots: cardRow.flatMap((id, i) =>
          id && (pend.kind === 'either' || cardDef(id).kind === pend.kind) && (pend.free || canAfford(me, cardPrice(id, pend.discount))) ? [i] : []
        ),
      };
    case 'research': {
      const discounts = pend.discounts.length ? pend.discounts : [{}];
      return {
        research: researchOptions(state, me, pend.token).filter((o) => discounts.some((d) => canPayResearch(me, o, d, pend.free))),
        temple: pend.token !== 'book' && me.glass === 'temple'
          ? TEMPLE_STACKS.flatMap((_, i) => (templeStacks[i] > 0 && discounts.some((d) => canAfford(me, discountBag(templeTileCost(i, state), d))) ? [i] : []))
          : [],
      };
    }
    case 'overcome':
      return { guardians: eligibleOvercome(state, pi, pend.notOccupiedByOthers) };
    case 'activate':
      return {
        sites: eligibleActivate(state, pi, pend.levels, pend.unoccupied, pend.mine).filter(
          (i) => !pend.used.includes(i) && !(sites[i].level === 2 && pend.l2Surcharge && !canAfford(me, pend.l2Surcharge))
        ),
      };
    case 'moveGuardian':
      return guardFrom === null
        ? { guardians: sites.filter((s) => s.guardian && playerOnSite(s, pi)).map((s) => s.index) }
        : { sites: sites.filter((s) => s.level < 2 && isDiscovered(s) && !s.guardian && !siteOccupied(s)).map((s) => s.index) };
    case 'relocate':
      return archFrom
        ? { spaces: sites.filter((s) => s.index !== archFrom.site && pend.levels.includes(s.level) && isDiscovered(s)).flatMap((s) => spacesOn(s.index)) }
        : { archaeologists: placedArchaeologists(state, pi) };
    default:
      return {};
  }
}

/** What the player whose turn it is can do with their action, in words. */
export function actionsNow(state: ArnakState): string[] {
  const pi = state.turn.player;
  const { spaces, discover, rowSlots, research, temple, guardians } = targetsOf(state);
  const plays = state.players[pi].hand.some((c) => !cardDef(c.id).free && !canPlayCard(state, pi, c.uid) && !whyCardDoesNothing(state, pi, c.uid));
  return [
    ...(spaces?.length || discover?.length ? ['go to a site'] : []),
    ...(rowSlots?.length ? ['buy a card'] : []),
    ...(research?.length || temple?.length ? ['research'] : []),
    ...(guardians?.length ? ['overcome a guardian'] : []),
    ...(plays ? ['play a card'] : []),
    ...(assistantHelps(state, pi, false) ? ['use your assistant'] : []),
  ];
}
