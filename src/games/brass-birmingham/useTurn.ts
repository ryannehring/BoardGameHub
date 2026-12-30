import { useMemo, useState } from 'react';
import { listNames } from '../../hub/words';
import type { BuildPlace } from './BrassBoard';
import { cardName, cardNote, cardPhrase, EDGE_BY_ID, INDUSTRY_META, LINK_EDGES, LOCATION_BY_ID } from './data';
import {
  applyAction, canDevelopIndustry, canScout, canTakeLoan, checkBuildLegality, checkNetworkLegality, getLegalBuildTargetsForCard, getPlayerById, getPlayerIncomeLevel,
  getSellableOptions, linkName, planIronSupply, saleChoices, whyNothingToSell, type ResourceSourceRef,
} from './engine';
import { cityName, incomeChange, shortText, type ActionMode } from './tell';
import type { BrassAction, BrassState, CardDef, IndustryType, PlayerState, SellTileSelection } from './types';

export type TurnWindow =
  | { kind: 'build'; locationId: string; slotIndex: number | null }
  | { kind: 'sale'; key: string }
  | { kind: 'beer' };

export type Action = Exclude<ActionMode, 'idle'>;

/** What the last button does. While it does nothing yet, `why` says what is missing. */
export interface Confirm { label: string; note?: string; why?: string | null; onGo: () => void }

/** One place that can be chosen now, for the row of buttons and for the arrow keys. */
export interface Place { id: string; label: string; side?: string; chosen: boolean }

const keyOf = ({ locationId, slotIndex }: ResourceSourceRef): string => `${locationId}:${slotIndex}`;

/** Something chosen on this screen. It is over as soon as `step` changes. */
function useChoice<T>(step: string, start: T): [T, (next: T) => void] {
  const [choice, setChoice] = useState({ step, value: start });
  return [choice.step === step ? choice.value : start, (value) => setChoice({ step, value })];
}

/** "income £4 → £9", for all the chosen sales together. */
function incomeOf(state: BrassState, me: PlayerState, action: BrassAction): string {
  try {
    return incomeChange({ from: getPlayerIncomeLevel(me), to: getPlayerIncomeLevel(getPlayerById(applyAction(state, action), me.id)) });
  } catch {
    return 'more income';
  }
}

/** Why no card can build anything: mostly it is the money. */
function whyNoBuilding(state: BrassState, me: PlayerState): string {
  let least = Infinity;
  for (const card of me.hand) {
    for (const loc of Object.values(LOCATION_BY_ID)) {
      if (card.kind === 'location' && card.locationId !== loc.id) continue;
      for (const slot of loc.slots) {
        for (const type of slot.allowed) {
          const { tileDef, totalCost } = checkBuildLegality(state, me.id, card, loc.id, slot.slotIndex, type);
          if (tileDef) least = Math.min(least, totalCost);
        }
      }
    }
  }
  return least < Infinity ? `The cheapest building you could build costs £${least}, and you have £${me.money}.` : 'None of your cards can build anything now.';
}

function whyNoLink(state: BrassState, me: PlayerState): string | null {
  let reason: string | null = null;
  for (const { id } of LINK_EDGES) {
    const check = checkNetworkLegality(state, me.id, [id]);
    if (check.ok) return null;
    // Money or coal is what is missing. Everything else only means that the link is somewhere else.
    if (check.totalCost > 0 || me.linksRemaining < 1) reason = check.reason ?? reason;
  }
  return reason ?? 'There is no free link beside your towns.';
}

function whyNoDevelop(state: BrassState, me: PlayerState): string | null {
  const types = Object.keys(INDUSTRY_META) as IndustryType[];
  if (!types.some((type) => canDevelopIndustry(me, type).ok)) return 'There is no tile left in your stock that can go.';
  const { totalCost } = planIronSupply(state, 1);
  return totalCost > me.money ? `It takes 1 iron. That costs £${totalCost}, and you have £${me.money}.` : null;
}

/**
 * The turn of the one at this device: what is chosen, what is possible with it, and what every tap does.
 * A card or an action, whatever comes first.
 */
export function useTurn(state: BrassState, me: PlayerState | null, mine: boolean, act: (action: BrassAction) => void) {
  const moment = mine ? [state.era, state.round, state.activeTurnIdx, state.actionsTakenThisTurn, state.moves].join() : 'waiting';
  const [cardId, setCardId] = useChoice<string | null>(me?.hand.map((c) => c.id).join() ?? '', null);
  const [mode, setMode] = useChoice<ActionMode>(moment, 'idle');
  const [scouted, setScouted] = useChoice<readonly string[]>(moment, []);
  const [edges, setEdges] = useChoice<readonly string[]>(moment, []);
  const [beer, setBeer] = useChoice<ResourceSourceRef | null>(moment, null);
  const [sales, setSales] = useChoice<readonly SellTileSelection[]>(moment, []);
  const [open, setOpen] = useChoice<TurnWindow | null>(moment, null);

  const card = me?.hand.find((c) => c.id === cardId) ?? null;
  const phrase = card && cardPhrase(card);
  /** One of the seven actions can be chosen now, so nothing else is to be settled first. */
  const free = mine && !state.debts && !state.pendingGloucesterDevelop;

  // ---- What is possible ----
  const targets = useMemo(
    () => new Map(free && me ? me.hand.map((c) => [c.id, getLegalBuildTargetsForCard(state, me.id, c)] as const) : []),
    [state, me, free],
  );
  const sellable = useMemo(() => (free && me ? getSellableOptions(state, me.id) : []), [state, me, free]);
  const why = useMemo((): Partial<Record<Action, string>> => {
    if (!free || !me) return {};
    const reasons: Record<Action, string | null | undefined> = {
      build: [...targets.values()].some((t) => t.length > 0) ? null : whyNoBuilding(state, me),
      network: whyNoLink(state, me),
      develop: whyNoDevelop(state, me),
      sell: whyNothingToSell(state, me.id),
      loan: canTakeLoan(me).reason,
      scout: canScout(state, me).reason,
      pass: null,
    };
    return Object.fromEntries(Object.entries(reasons).filter(([, reason]) => reason));
  }, [state, me, free, targets]);

  const builds = useMemo(() => {
    const map = new Map<string, BuildPlace>();
    if (!card || (mode !== 'build' && mode !== 'idle')) return map;
    for (const { locationId, slotIndex, industryType, check } of targets.get(card.id) ?? []) {
      const key = keyOf({ locationId, slotIndex });
      const place = map.get(key);
      if (!place) map.set(key, { locationId, slotIndex, industries: [industryType], minCost: check.totalCost });
      else {
        place.industries.push(industryType);
        place.minCost = Math.min(place.minCost, check.totalCost);
      }
    }
    return map;
  }, [targets, card, mode]);

  /** The links that are open, with what each of them costs. For a second railway, that is what it adds. */
  const linking = free && mode === 'network';
  const firstLinks = useMemo(() => {
    const map = new Map<string, number>();
    if (!linking || !me) return map;
    for (const { id } of LINK_EDGES) {
      const check = checkNetworkLegality(state, me.id, [id]);
      if (check.ok) map.set(id, check.totalCost);
    }
    return map;
  }, [state, me, linking]);
  const first = state.era === 'rail' ? edges[0] : undefined;
  const links = useMemo(() => {
    if (!first || !me) return firstLinks;
    const alone = firstLinks.get(first) ?? 0;
    const map = new Map([[first, alone]]);
    for (const { id } of LINK_EDGES) {
      const check = id === first ? null : checkNetworkLegality(state, me.id, [first, id]);
      if (check?.ok) map.set(id, check.totalCost - alone);
    }
    return map;
  }, [state, me, first, firstLinks]);

  const network = me && edges.length ? checkNetworkLegality(state, me.id, [...edges], beer ?? undefined) : null;
  const beerFrom = network?.needsBeer ? beer ?? (network.legalBeerSources.length === 1 ? network.legalBeerSources[0] : null) : null;

  // ---- What every tap does ----
  const reset = () => {
    setMode('idle');
    setScouted([]);
    setEdges([]);
    setBeer(null);
    setSales([]);
    setOpen(null);
  };
  const pickMode = (next: Action) => {
    if (!free || why[next]) return;
    reset();
    setMode(next);
  };
  const pickCard = ({ id }: CardDef) => {
    if (mode !== 'scout') setCardId(id === cardId ? null : id);
    else if (scouted.includes(id)) setScouted(scouted.filter((other) => other !== id));
    else if (scouted.length < 3) setScouted([...scouted, id]);
  };
  const pickLink = (id: string) => {
    if (!links.has(id)) return;
    setBeer(null);
    if (edges.includes(id)) {
      const rest = edges.filter((e) => e !== id);
      setEdges(rest.length && me && checkNetworkLegality(state, me.id, rest).ok ? rest : []);
    } else if (state.era === 'canal' || edges.length === 0) setEdges([id]);
    else {
      const both = [edges[0], id];
      setEdges(both);
      if (me && checkNetworkLegality(state, me.id, both).legalBeerSources.length > 1) setOpen({ kind: 'beer' });
    }
  };
  const optionOf = (key: string) => sellable.find((o) => keyOf(o) === key);
  const pickSale = (key: string) => {
    const option = optionOf(key);
    if (!option) return;
    if (sales.some((s) => keyOf(s) === key)) return setSales(sales.filter((s) => keyOf(s) !== key));
    const ways = saleChoices(option, state, sales);
    if (ways.length === 1) setSales([...sales, { locationId: option.locationId, slotIndex: option.slotIndex, ...ways[0] }]);
    else if (ways.length > 1) setOpen({ kind: 'sale', key });
  };
  /** Buildings that can still be sold once the beer for the chosen ones is gone. */
  const forSale = new Set(mode === 'sell' ? sellable.filter((o) => sales.some((s) => keyOf(s) === keyOf(o)) || saleChoices(o, state, sales).length > 0).map(keyOf) : []);
  const sold = new Set(sales.map(keyOf));

  /** True if the tap was for the chosen action, and not to look at the town. */
  const pickTown = (locationId: string, slotIndex: number | null): boolean => {
    if (!free) return false;
    if (mode === 'sell' && slotIndex !== null && forSale.has(keyOf({ locationId, slotIndex }))) {
      pickSale(keyOf({ locationId, slotIndex }));
      return true;
    }
    if (!card || (mode !== 'build' && mode !== 'idle') || LOCATION_BY_ID[locationId]?.isMerchant) return false;
    if (mode === 'idle' && ![...builds.values()].some((b) => b.locationId === locationId)) return false;
    setMode('build');
    setOpen({ kind: 'build', locationId, slotIndex });
    return true;
  };

  // ---- The chosen action, ready to go ----
  const noCard = card ? null : 'Tap the card you give for it';
  const give = card ? cardNote(card) : '';
  const [scout1, scout2, scout3] = scouted;
  const linkNames = edges.map((id) => linkName(EDGE_BY_ID[id]));
  const paid = (cost: number, more = '') => `£${cost} of your £${me?.money}${more}, ${give}`;
  let confirm: Confirm | null = null;
  if (free && me && mode === 'network') {
    const canal = state.era === 'canal';
    const label = canal
      ? (linkNames[0] ? `Dig ${linkNames[0]}` : 'Dig the canal')
      : edges.length === 2 ? 'Build both' : (linkNames[0] ? `Build ${linkNames[0]}` : 'Build the railway');
    const notePrefix = edges.length === 2 ? `${listNames(linkNames)}: ` : '';
    confirm = {
      label,
      why: edges.length === 0 ? `Choose a ${canal ? 'canal' : 'railway'} first` : noCard ?? (network!.ok && (!network!.needsBeer || beerFrom) ? null : network!.reason ?? 'Choose the beer first'),
      note: network ? `${notePrefix}${paid(network.totalCost, beerFrom ? `, 1 beer from ${cityName(beerFrom.locationId)}` : '')}` : undefined,
      onGo: () => act({ type: 'network', playerId: me.id, cardId: card!.id, edgeIds: [...edges], ...(beerFrom && { beerSource: { locationId: beerFrom.locationId, slotIndex: beerFrom.slotIndex } }) }),
    };
  } else if (free && me && mode === 'sell') {
    const previewCardId = card?.id ?? me.hand[0]?.id;
    const previewAction: BrassAction | null = previewCardId ? { type: 'sell', playerId: me.id, cardId: previewCardId, sales: [...sales] } : null;
    confirm = {
      label: 'Sell', why: sales.length === 0 ? 'Choose a building first' : noCard,
      note: sales.length && previewAction ? `Your ${incomeOf(state, me, previewAction)}.${phrase ? ` It costs ${phrase}` : ''}` : undefined,
      onGo: () => { if (card) act({ type: 'sell', playerId: me.id, cardId: card.id, sales: [...sales] }); },
    };
  } else if (free && me && mode === 'loan') {
    confirm = { label: 'Take £30', why: noCard, note: `It costs ${phrase ?? ''}`, onGo: () => act({ type: 'loan', playerId: me.id, cardId: card!.id }) };
  } else if (free && me && mode === 'scout') {
    const missing = 3 - scouted.length;
    const scoutNames = scouted.map((id) => me.hand.find((c) => c.id === id)).filter((c): c is CardDef => Boolean(c)).map(cardName);
    confirm = {
      label: 'Take 2 jokers', why: missing ? `Tap ${missing} ${scouted.length ? 'more ' : ''}${missing === 1 ? 'card' : 'cards'}` : null,
      note: scoutNames.length ? `${listNames(scoutNames)} go away` : 'The 3 cards go away',
      onGo: () => act({ type: 'scout', playerId: me.id, cardIds: [scout1, scout2, scout3] }),
    };
  } else if (free && me && mode === 'pass') {
    confirm = { label: 'Pass', why: noCard, note: `It costs ${phrase ?? ''}`, onGo: () => act({ type: 'pass', playerId: me.id, cardId: card!.id }) };
  }

  const places: Place[] = mode === 'build'
    ? [...new Set([...builds.values()].map((b) => b.locationId))].map((id) => {
        const costs = [...builds.values()].filter((b) => b.locationId === id).map((b) => b.minCost);
        return { id, label: cityName(id), side: `£${Math.min(...costs)}`, chosen: false };
      })
    : mode === 'network'
      ? [...links].map(([id, cost]) => ({ id, label: linkName(EDGE_BY_ID[id]), side: state.era === 'rail' ? `${edges[0] && id !== edges[0] ? '+' : ''}£${cost}` : undefined, chosen: edges.includes(id) }))
      : mode === 'sell'
        ? sellable.filter((o) => forSale.has(keyOf(o))).map((o) => ({ id: keyOf(o), label: `${INDUSTRY_META[o.tile.type].label}, ${cityName(o.locationId)}`, chosen: sold.has(keyOf(o)) }))
        : [];
  const pickPlace = (id: string) => {
    if (mode === 'build') pickTown(id, null);
    else if (mode === 'network') pickLink(id);
    else pickSale(id);
  };

  /** For the arrow keys: every place on the map that can be tapped now. */
  const spots = mode === 'network' ? [...links.keys()].map((id) => `edge:${id}`) : mode === 'sell' ? [...forSale].map((key) => `slot:${key}`) : [...builds.keys()].map((key) => `slot:${key}`);

  return {
    moment, free, mode, card, phrase, scouted, edges, linkNames, sales, open, why, builds, links, firstLinks, forSale, sold, confirm, places, spots, sellable,
    /** The cards that can build something. Null while every card is good for what is chosen. */
    works: mode === 'build' ? new Set([...targets].filter(([, t]) => t.length > 0).map(([id]) => id)) : null,
    /** Other cards that can build in a town. */
    cardsFor: (locationId: string) => (me?.hand ?? []).filter((c) => c !== card && targets.get(c.id)?.some((t) => t.locationId === locationId)),
    beerSources: network?.legalBeerSources ?? [],
    short: me && free ? shortText(state, me, mode === 'network' ? network?.totalCost : 0) : null,
    chosen: mode === 'scout' ? scouted.length : mode === 'network' ? edges.length : sales.length,
    pickMode, pickCard, pickLink, pickSale, pickTown, pickPlace, reset, setCardId,
    openWindow: setOpen,
    addSale: (sale: SellTileSelection) => {
      setSales([...sales, sale]);
      setOpen(null);
    },
    takeBeer: (from: ResourceSourceRef | null) => {
      if (from) setBeer(from);
      else setEdges(edges.slice(0, 1));
      setOpen(null);
    },
  };
}
export type Turn = ReturnType<typeof useTurn>;
