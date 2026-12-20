import { FACTION_LABEL } from './expansionData';
import type { CardAffiliation, Edition, Faction, FactionId, MatchSettings, StarWarsDeckState } from './types';

/**
 * Seats are always keyed 'empire' (first seat, players[0]) and 'rebel' (second seat, players[1]).
 * The faction a seat actually plays comes from settings.factions; older games have none and
 * play Empire vs Rebels.
 */
export function seatFactionFromSettings(settings: Pick<MatchSettings, 'factions'> | undefined, seat: Faction): FactionId {
  return settings?.factions?.[seat] ?? seat;
}

export function seatFaction(state: Pick<StarWarsDeckState, 'settings'>, seat: Faction): FactionId {
  return seatFactionFromSettings(state.settings, seat);
}

export function enemyFaction(state: Pick<StarWarsDeckState, 'settings'>, seat: Faction): FactionId {
  return seatFaction(state, seat === 'empire' ? 'rebel' : 'empire');
}

export function gameEdition(state: Pick<StarWarsDeckState, 'settings'>): Edition {
  return state.settings.edition ?? 'og';
}

/** Card belongs to the seat's own faction. */
export function isOwnAffiliation(state: Pick<StarWarsDeckState, 'settings'>, seat: Faction, aff: CardAffiliation): boolean {
  return aff === seatFaction(state, seat);
}

/** Card belongs to the opponent's faction. */
export function isEnemyAffiliation(state: Pick<StarWarsDeckState, 'settings'>, seat: Faction, aff: CardAffiliation): boolean {
  return aff === enemyFaction(state, seat);
}

/** Purchasable by this seat: own faction or neutral. */
export function canSeatBuyAffiliation(state: Pick<StarWarsDeckState, 'settings'>, seat: Faction, aff: CardAffiliation): boolean {
  return aff === 'neutral' || isOwnAffiliation(state, seat, aff);
}

export function factionShort(id: FactionId): string {
  return FACTION_LABEL[id].short;
}

export function factionLong(id: FactionId): string {
  return FACTION_LABEL[id].long;
}

export function factionPlural(id: FactionId): string {
  return FACTION_LABEL[id].plural;
}

export function seatLabel(state: Pick<StarWarsDeckState, 'settings'>, seat: Faction): string {
  return factionPlural(seatFaction(state, seat));
}

/** True when this game is not plain Empire vs Rebels with the original neutral deck. */
export function isExpansionGame(state: Pick<StarWarsDeckState, 'settings'>): boolean {
  return Boolean(state.settings.factions) || gameEdition(state) !== 'og';
}
