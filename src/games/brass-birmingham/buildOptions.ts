import { LOCATION_BY_ID } from './data';
import { cardMatchesBuild, checkBuildLegality, type BuildCheckResult } from './engine';
import type { BrassState, BuiltTile, CardDef, IndustryType } from './types';
import { INDUSTRY_ORDER } from './viewHelpers';

/** One building somebody could put into a town. */
export interface BuildOption {
  type: IndustryType;
  /** Where it can stand. They differ in what else they could take. */
  spaces: number[];
  /** For the first of the spaces. */
  check: BuildCheckResult;
  /** The building it would replace. */
  over?: BuiltTile;
}

/** The kinds of building a card is for. A city card is for everything that fits into the city. */
const isFor = (card: CardDef, type: IndustryType): boolean =>
  card.kind !== 'industry' || card.industryMatch === type || (card.industryMatch === 'cotton-manufacturer' && (type === 'cotton' || type === 'manufacturer'));

/** What `card` can build in a town. The space that was tapped comes first. What is not possible says why, and comes last. */
export function buildOptions(state: BrassState, playerId: string, card: CardDef, locationId: string, tapped: number | null): BuildOption[] {
  const loc = LOCATION_BY_ID[locationId];
  const tiles = state.boardTiles[locationId] ?? [];
  const check = (slot: number, type: IndustryType) => checkBuildLegality(state, playerId, card, locationId, slot, type);
  const options: BuildOption[] = [];
  for (const type of INDUSTRY_ORDER.filter((t) => isFor(card, t))) {
    const free = loc.slots.filter((s) => s.allowed.includes(type) && !tiles[s.slotIndex]).map((s) => s.slotIndex).sort((a, b) => Number(b === tapped) - Number(a === tapped));
    const open = free.filter((slot) => check(slot, type).ok);
    // Two spaces that take the same are one: there is nothing to choose.
    const kinds = (slot: number) => loc.slots[slot].allowed.join();
    const spaces = open.filter((slot, i) => open.findIndex((other) => kinds(other) === kinds(slot)) === i);
    if (spaces.length) options.push({ type, spaces, check: check(spaces[0], type) });
    else if (free.length) {
      const tries = free.map((slot) => ({ type, spaces: [slot], check: check(slot, type) }));
      options.push(tries.find((t) => t.check.tileDef) ?? tries[0]);
    }
    tiles.forEach((over, slot) => {
      if (over?.type !== type) return;
      const result = check(slot, type);
      // Nobody has asked about the others, so only say what is nearly possible.
      if (result.ok || result.tileDef || slot === tapped) options.push({ type, spaces: [slot], check: result, over });
    });
  }
  return options.sort((a, b) => Number(b.check.ok) - Number(a.check.ok) || Number(b.spaces[0] === tapped) - Number(a.spaces[0] === tapped));
}

/** Why the card is of no use in this town at all. */
export function wrongCard(state: BrassState, playerId: string, card: CardDef, locationId: string): string | null {
  const types = [...new Set(LOCATION_BY_ID[locationId].slots.flatMap((s) => s.allowed))];
  const tries = types.map((type) => cardMatchesBuild(state, playerId, card, locationId, type));
  return tries.some((t) => t.ok) ? null : types.some((t) => isFor(card, t)) ? tries[types.findIndex((t) => isFor(card, t))].reason ?? null : 'There is no space for it in this town.';
}
