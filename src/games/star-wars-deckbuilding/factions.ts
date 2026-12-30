import { FACTION_LABEL } from './expansionData';
import type { CardAffiliation, Edition, Faction, FactionId, MatchSettings, StarWarsDeckState } from './types';
import type { LobbyMember } from '../../hub/lanSync';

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

// ---------------------------------------------------------------- before the match

export const ALL_FACTIONS: readonly FactionId[] = ['empire', 'rebel', 'separatist', 'republic', 'mandalorian'];

export const BOX_FACTIONS: Record<Edition, { empire: FactionId; rebel: FactionId }> = {
  og: { empire: 'empire', rebel: 'rebel' },
  cw: { empire: 'separatist', rebel: 'republic' },
};

export const settingsFactions = (settings: MatchSettings): { empire: FactionId; rebel: FactionId } => settings.factions ?? BOX_FACTIONS[settings.edition ?? 'og'];

/** The settings of a room are plain data from another device, so every part is checked. */
export function roomSettings(raw: Record<string, unknown> | undefined): MatchSettings {
  const edition: Edition = raw?.edition === 'cw' ? 'cw' : 'og';
  const sides = raw?.factions as { empire?: unknown; rebel?: unknown } | undefined;
  const known = (x: unknown): x is FactionId => ALL_FACTIONS.includes(x as FactionId);
  return {
    basePool: raw?.basePool === 'full' ? 'full' : 'starter',
    basesToWin: raw?.basesToWin === 4 ? 4 : 3,
    allowAttackNeutral: Boolean(raw?.allowAttackNeutral),
    edition,
    factions: sides && known(sides.empire) && known(sides.rebel) && sides.empire !== sides.rebel ? { empire: sides.empire, rebel: sides.rebel } : BOX_FACTIONS[edition],
    payOffNeutral: Boolean(raw?.payOffNeutral),
  };
}

/** The rules say who begins only for the two sides of one box. */
export function firstSeat(settings: MatchSettings): Faction | null {
  const box = BOX_FACTIONS[settings.edition ?? 'og'];
  const sides = settingsFactions(settings);
  return sides.empire === box.empire && sides.rebel === box.rebel ? 'empire' : null;
}

const SIDE_COLOR: Record<FactionId, string> = { empire: '#b3282d', rebel: '#1f78b4', republic: '#a8650a', separatist: '#6d4bc4', mandalorian: '#5b6b80' };
export const sideColor = (id: FactionId): string => SIDE_COLOR[id];

/** Who plays which side: everybody gets what they tapped, the one who tapped last goes first, and the other one gets the free side. */
export function sidesOf<T extends { member?: LobbyMember | null }>(people: readonly T[]): Partial<Record<Faction, T>> {
  const wish = (person: T | undefined) => {
    const side = person?.member?.meta?.side;
    return side === 'empire' || side === 'rebel' ? { side: side as Faction, at: Number(person?.member?.meta?.sideAt) || 0 } : null;
  };
  const [a, b] = people;
  const [mine, theirs] = [wish(a), wish(b)];
  const first = mine && (!theirs || theirs.side !== mine.side || mine.at >= theirs.at) ? mine.side
    : theirs ? (theirs.side === 'rebel' ? 'empire' : 'rebel')
    : 'empire';
  return first === 'empire' ? { empire: a, rebel: b } : { empire: b, rebel: a };
}

/** Goes with a tap on a side, so that everybody knows which tap was the last one. */
export const nextWish = (members: readonly LobbyMember[]): string => String(1 + Math.max(0, ...members.map((m) => Number(m.meta?.sideAt) || 0)));
