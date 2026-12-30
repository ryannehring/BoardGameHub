import { LOCATION_IDS, LOCATIONS, OBJECTIVES } from './data';
import { canPaySymbols, canShareWith, getCharacterRemainingActions, getObjectiveReadiness } from './engine';
import { heroInText, placeInText } from './tell';
import type { CharacterId, EventCardId, FateGameState, LocationId, ObjectiveId, PlayerSeat } from './types';

/*
 * What a hero can do right now. A reason is short, because it stands on the button that is off.
 */

export type Deed = 'travel' | 'collect' | 'troops' | 'fight' | 'free' | 'give' | 'ability';
export type Locks = Record<Deed, string | null>;

/** Heroes who pick a place for their ability. */
const AIMED: readonly CharacterId[] = ['gandalf', 'legolas', 'eomer'];
export const isAimed = (hero: CharacterId): boolean => AIMED.includes(hero);

export const sharePartners = (state: FateGameState, hero: CharacterId): PlayerSeat[] =>
  state.players.filter((p) => p.index !== state.activePlayerIndex && canShareWith(state, hero, p.index));

export function abilityTargets(state: FateGameState, hero: CharacterId): LocationId[] {
  const here = state.characters[hero].location;
  const near = LOCATIONS[here].connections;
  if (hero === 'gandalf') return LOCATION_IDS.filter((id) => id !== here && state.locations[id].hasHaven);
  if (hero === 'legolas') return [here, ...near].filter((id) => state.locations[id].shadowTroops > 0);
  if (hero === 'eomer') return [...near];
  return [];
}

export function eventTargets(state: FateGameState, card: EventCardId): LocationId[] | null {
  if (card === 'eagles-of-the-misty-mountains' || card === 'lighting-the-beacons') return LOCATION_IDS.filter((id) => state.locations[id].hasHaven);
  if (card === 'anduril-reforged') return LOCATION_IDS.filter((id) => state.locations[id].shadowTroops > 0);
  return null;
}

function abilityLock(state: FateGameState, hero: CharacterId): string | null {
  if (state.characters[hero].abilityUsedThisTurn) return 'Used this turn';
  const here = state.locations[state.characters[hero].location];
  switch (hero) {
    case 'frodo-sam': return here.hasHaven ? null : 'Only in a Haven';
    case 'aragorn':
    case 'faramir': return here.shadowTroops > 0 ? null : 'No enemy here';
    case 'gandalf': return abilityTargets(state, hero).length ? null : 'No other Haven';
    case 'legolas': return abilityTargets(state, hero).length ? null : 'No enemy near';
    case 'gimli': return state.friendlySupply > 0 ? null : 'No troops left';
    case 'galadriel': return state.shadowDeck.length > 0 ? null : 'No card left';
    case 'elrond': return state.playerDiscard.some((c) => c.kind === 'region') ? null : 'No used card';
    default: return null;
  }
}

export function locksOf(state: FateGameState, hero: CharacterId): Locks {
  const seat = state.players[state.activePlayerIndex];
  const here = state.locations[state.characters[hero].location];
  const spent = getCharacterRemainingActions(state, hero) > 0 ? null : 'No action left';
  return {
    travel: spent,
    collect: spent ?? (here.hasHaven ? null : 'Only in a Haven'),
    troops: spent ?? (state.friendlySupply <= 0 ? 'No troops left' : here.hasHaven || seat.tokens.valor > 0 ? null : 'Haven or Valor'),
    fight: spent ?? (here.shadowTroops <= 0 ? 'No enemy here' : here.friendlyTroops <= 0 ? 'No troops here' : null),
    free: spent ?? (!here.hasShadowStronghold ? 'No stronghold' : here.shadowTroops > 0 ? 'Beat them first' : here.friendlyTroops > 0 || seat.tokens.valor > 0 ? null : 'Troop or Valor'),
    give: spent ?? (seat.hand.length === 0 ? 'No cards' : sharePartners(state, hero).length ? null : 'Nobody here'),
    ability: abilityLock(state, hero),
  };
}

/** The hero who acts next: whoever is in the middle of it, or whoever still can. */
export function heroOnTurn(state: FateGameState): CharacterId {
  const { characterIds } = state.players[state.activePlayerIndex];
  const last = state.activeTurnCharacterId ?? characterIds[0];
  if (getCharacterRemainingActions(state, last) > 0) return last;
  return characterIds.find((id) => getCharacterRemainingActions(state, id) > 0) ?? last;
}

/** What this hero's first step takes away from the other one, who still has some left. */
export function lostActions(state: FateGameState, hero: CharacterId): { hero: CharacterId; left: number } | null {
  const first = state.primaryCharacterId;
  if (!first || first === hero || state.lockedToSecondary || state.primaryActionsLeft <= 0) return null;
  return { hero: first, left: state.primaryActionsLeft };
}

const low = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/** What a person has to know about a quest: who of their heroes can do it, or what is missing. */
export function questHint(state: FateGameState, seat: PlayerSeat, id: ObjectiveId): { ready: boolean; text: string } {
  const def = OBJECTIVES[id];
  const mayAct = state.activePlayerIndex === seat.index;
  const can = seat.characterIds.map((hero) => ({ hero, ...getObjectiveReadiness(state, hero, id) }));
  const now = can.find((c) => c.canComplete);
  if (now) return { ready: true, text: `${heroInText(now.hero)} can do this now.` };
  if (def.isFinal && !can.some((c) => c.reason?.startsWith('Costs') || c.hero === 'frodo-sam')) return { ready: false, text: 'Frodo and Sam do this last.' };
  const there = can.find((c) => state.characters[c.hero].location === def.location && (!def.requiresRingBearer || c.hero === 'frodo-sam'));
  if (there?.reason?.startsWith('Costs')) return { ready: false, text: `Not enough symbols yet: it ${low(there.reason)}.` };
  if (there?.reason === 'No action left' && !mayAct) return { ready: true, text: `${heroInText(there.hero)} can do this next turn.` };
  if (there?.reason) return { ready: false, text: `${heroInText(there.hero)}: ${low(there.reason)}.` };
  if (def.isFinal) return { ready: false, text: `${can.find((c) => c.hero === 'frodo-sam')?.reason}.` };
  return { ready: false, text: `${canPaySymbols(seat, def.requiredSymbols) ? 'You can pay it, but nobody' : 'Nobody'} of yours is at ${placeInText(def.location)} yet.` };
}
