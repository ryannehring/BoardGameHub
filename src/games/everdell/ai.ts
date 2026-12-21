import { BASIC_EVENTS, BASIC_LOCATIONS, EVERDELL_CARD_MAP, JOURNEY_SLOTS } from './data';
import {
  canAfford,
  canClaimBasicEvent,
  canClaimSpecialEvent,
  canPlayCard,
  citySpacesUsed,
  CITY_LIMIT,
  findFreeOccupationCard,
  getLegalJudgeSwaps,
  getPlacedWorkerSpots,
  hasCardInCity,
} from './engine';
import type { EverdellAction, EverdellState, Resource } from './types';

export function chooseEverdellAiAction(state: EverdellState): EverdellAction {
  const player = state.players[state.activePlayerIndex];
  const sharp = player.aiDifficulty === 'sharp';

  // Resolve any pending choice immediately and safely
  if (state.pending) {
    const p = state.pending;
    const owner = state.players.find((pl) => pl.id === p.playerId) ?? player;
    if (p.kind === 'choose-any-resource') {
      const order: Resource[] = ['berry', 'resin', 'twig', 'pebble'];
      // Pick whichever resource player has fewest of
      const best = [...order].sort((a, b) => owner.resources[a] - owner.resources[b])[0];
      return { type: 'resolve-any-resource', resource: best };
    }
    if (p.kind === 'summer-meadow') {
      const idx = state.meadow.findIndex((m) => m !== null);
      if (idx >= 0) return { type: 'resolve-summer-meadow', meadowIndex: idx };
      return { type: 'resolve-skip' };
    }
    if (p.kind === 'haven-discard' || p.kind === 'journey-discard' || p.kind === 'discard-draw' || p.kind === 'discard-for-any' || p.kind === 'discard-for-vp') {
      if (owner.hand.length > 0) return { type: 'resolve-discard-hand', handIndex: owner.hand.length - 1 };
      return { type: 'resolve-skip' };
    }
    if (p.kind === 'ranger-move') {
      const fromSpots = getPlacedWorkerSpots(state, owner.id);
      if (fromSpots.length > 0) {
        const from = fromSpots[0];
        const openBasic = BASIC_LOCATIONS.find((b) => {
          if (from.zone === 'basic' && from.id === b.id) return false;
          if (b.haven) return false;
          const ws = state.basicWorkers[b.id] ?? [];
          return b.shared || ws.length === 0;
        });
        if (openBasic) {
          return {
            type: 'resolve-ranger-move',
            from,
            to: { zone: 'basic', id: openBasic.id },
          };
        }
      }
      return { type: 'resolve-skip' };
    }
    if (p.kind === 'spend-for-vp') {
      const cap = Math.min(p.maxAmount, owner.resources[p.resource]);
      const amt = sharp ? cap : Math.min(1, cap);
      const opp = p.giveToOpponent ? state.players.find((pl) => pl.id !== owner.id) : undefined;
      return { type: 'resolve-amount', amount: amt, ...(opp ? { targetOpponentId: opp.id } : {}) };
    }
    if (p.kind === 'copy-green') {
      const pools =
        p.ownerId === 'any'
          ? state.players.filter((pl) => pl.id !== owner.id).flatMap((pl) => pl.city)
          : (state.players.find((pl) => pl.id === p.ownerId)?.city ?? []);
      const legal = pools.filter(
        (c) =>
          c.uid !== p.excludeUid &&
          c.defId !== p.excludeDefId &&
          EVERDELL_CARD_MAP[c.defId]?.category === 'green'
      );
      if (legal.length > 0) {
        const pick =
          legal.find((c) => ['mine', 'twig-barge', 'resin-refinery', 'general-store', 'farm'].includes(c.defId)) ??
          legal[0];
        return { type: 'resolve-select-city-card', cardUid: pick.uid };
      }
      return { type: 'resolve-skip' };
    }
    if (p.kind === 'ruins-target') {
      const c = owner.city.find((x) => EVERDELL_CARD_MAP[x.defId]?.kind === 'construction');
      if (c) return { type: 'resolve-select-city-card', cardUid: c.uid };
      return { type: 'resolve-skip' };
    }
    if (p.kind === 'free-play-revealed') {
      const pick = p.cards.findIndex((cid) => {
        const d = EVERDELL_CARD_MAP[cid];
        return d && d.baseVp <= p.maxCost;
      });
      return { type: 'resolve-free-revealed', pickIndex: pick >= 0 ? pick : null };
    }
    return { type: 'resolve-skip' };
  }

  // Claim Events immediately if available!
  if (player.availableWorkers > 0) {
    for (const eid of state.specialEventIds) {
      if (!state.specialEventOwners[eid] && canClaimSpecialEvent(player, eid)) {
        return { type: 'claim-special-event', eventId: eid };
      }
    }
    for (const ev of BASIC_EVENTS) {
      if (!state.basicEventOwners[ev.id] && canClaimBasicEvent(player, ev.id)) {
        return { type: 'claim-basic-event', eventId: ev.id };
      }
    }
  }

  // Score playable cards (free Occupied Token plays & early Green Production strongly favored!)
  let bestCardVal = 0;
  let bestCardAction: EverdellAction | null = null;
  const checkSource = (source: 'hand' | 'meadow', list: (string | null)[]) => {
    list.forEach((cid, idx) => {
      if (!cid) return;
      const check = canPlayCard(state, player, source, idx);
      if (!check.ok) return;
      const def = EVERDELL_CARD_MAP[cid];
      if (!def) return;
      let val = def.baseVp + 1.5;
      if (check.freeVia) val += 5.5;
      if (def.category === 'green') val += player.season === 'winter' || player.season === 'spring' ? 4.5 : 1.0;
      if (def.category === 'purple' && (player.season === 'summer' || player.season === 'autumn')) val += 3.5;
      if (def.id === 'fool') val = sharp ? 2.5 : 1.2;
      if (source === 'meadow') val += 0.6;
      if (val > bestCardVal) {
        bestCardVal = val;
        // Make the payment choice explicitly (engine no longer auto-spends).
        if (def.id === 'fool') {
          const targets = state.players.filter(
            (p) => p.id !== player.id && citySpacesUsed(p.city) < CITY_LIMIT && !hasCardInCity(p, 'fool')
          );
          targets.sort((a, b) => citySpacesUsed(b.city) - citySpacesUsed(a.city));
          bestCardAction = { type: 'play-card', source, index: idx, targetOpponentId: targets[0]?.id };
        } else if (findFreeOccupationCard(player, def)) {
          bestCardAction = { type: 'play-card', source, index: idx, payOccupied: true };
        } else {
          const hasJudge = hasCardInCity(player, 'judge');
          let sacrificeUid: string | undefined;
          let judgeSwap: { give: Resource; for: Resource } | undefined;
          if (!canAfford(player.resources, def.cost, 0, 0)) {
            if (hasJudge) {
              judgeSwap = getLegalJudgeSwaps(player.resources, def.cost, 0, 0)[0];
            }
            if (!judgeSwap) {
              if (def.kind === 'construction') sacrificeUid = player.city.find((c) => c.defId === 'crane')?.uid;
              if (def.kind === 'critter') sacrificeUid = player.city.find((c) => c.defId === 'innkeeper')?.uid;
              const discAny = sacrificeUid && def.kind === 'construction' ? 3 : 0;
              const discBerry = sacrificeUid && def.kind === 'critter' ? 3 : 0;
              if (hasJudge && !canAfford(player.resources, def.cost, discAny, discBerry)) {
                judgeSwap = getLegalJudgeSwaps(player.resources, def.cost, discAny, discBerry)[0];
              }
            }
          }
          bestCardAction = {
            type: 'play-card',
            source,
            index: idx,
            ...(sacrificeUid ? { sacrificeUid } : {}),
            ...(judgeSwap ? { judgeSwap } : {}),
          };
        }
      }
    });
  };
  checkSource('hand', player.hand);
  checkSource('meadow', state.meadow);

  if (bestCardAction && (sharp ? bestCardVal >= 3.0 : bestCardVal >= 2.0)) {
    return bestCardAction;
  }

  // Place a worker if available
  if (player.availableWorkers > 0) {
    // Prefer Journey in Autumn with big hand!
    if (player.season === 'autumn') {
      for (const j of [...JOURNEY_SLOTS].reverse()) {
        if (player.hand.length >= j.vp && (j.shared || state.journeyWorkers[j.vp].length === 0)) {
          return { type: 'place-journey', slotVp: j.vp };
        }
      }
    }

    // Prefer Forest Locations
    const maxW = state.players.length === 4 ? 2 : 1;
    for (const fid of state.forestIds) {
      const ws = state.forestWorkers[fid] ?? [];
      if (ws.length < maxW && !(state.players.length === 4 && ws.includes(player.id))) {
        return { type: 'place-forest', forestId: fid };
      }
    }

    // Basic Locations (prioritize scarce resources)
    const prio = sharp
      ? ['1-pebble', '2-resin', '3-twigs', '1-berry', '1-resin-1-card', '2-twigs-1-card', '1-berry-1-card', '2-cards-1-vp', 'haven']
      : ['3-twigs', '2-resin', '1-pebble', '1-berry', '2-twigs-1-card', '1-resin-1-card', '1-berry-1-card', '2-cards-1-vp', 'haven'];
    for (const lid of prio) {
      const loc = BASIC_LOCATIONS.find((b) => b.id === lid)!;
      if (loc.shared || state.basicWorkers[lid].length === 0) {
        return { type: 'place-basic', locationId: lid };
      }
    }
  }

  // Play any fallback legal card if city has room
  if (bestCardAction && citySpacesUsed(player.city) < CITY_LIMIT) {
    return bestCardAction;
  }

  // Otherwise prepare for the next season!
  if (player.availableWorkers === 0) {
    return { type: 'prepare-season' };
  }
  return { type: 'place-basic', locationId: 'haven' };
}
