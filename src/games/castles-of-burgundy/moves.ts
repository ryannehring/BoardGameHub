import {
  chooseStartCastle,
  count,
  getActivePlayer,
  getEstateMap,
  getLegalPlacementHexes,
  getWorkersNeededForDie,
  resolveCityHallPlace,
  useDiePlaceTile,
} from './cobEngine';
import type { CobGameState, CobPlayerState, HexTile } from './types';

/*
 * What can be done right now, and what it costs. Nobody has to pick a die first: every piece and every space
 * knows which dice reach it, so the player only chooses between ways that exist.
 */

/** A die that can be spent now, or something that works like one. Without a value it stands for any number. */
export interface Tool { id: string; value: number | null }

/** One way to pay: with this die, and so many workers. */
export interface Way { tool: Tool; workers: number }

export function toolsOf(state: CobGameState): Tool[] {
  const { pending } = state;
  if (pending?.type === 'castle_free_action') return [{ id: 'castle_free', value: null }];
  if (pending?.type === 'white_die_action') return [{ id: 'white_die', value: state.whiteDie }];
  if (pending) return [];
  const free = getActivePlayer(state).dice.filter((d) => !d.used);
  // Two dice with the same number are the same choice.
  return free.filter((d, i) => free.findIndex((o) => o.value === d.value) === i).map(({ id, value }) => ({ id, value }));
}

const byPrice = (a: Way, b: Way) => a.workers - b.workers;

/** Every way to take from a depot or to sell goods, the cheapest first. Some may cost more workers than there are. */
export const waysTo = (state: CobGameState, player: CobPlayerState, target: number, context: 'depot' | 'sell'): Way[] =>
  toolsOf(state)
    .map((tool) => ({ tool, workers: tool.value === null ? 0 : getWorkersNeededForDie(player, tool.value, target, context) }))
    .sort(byPrice);

/** The spaces where a tile can go now, each with the ways to pay for it, the cheapest first. */
export function waysToPlace(state: CobGameState, player: CobPlayerState, tile: HexTile): Record<string, Way[]> {
  const spaces: Record<string, Way[]> = {};
  const tools = state.pending?.type === 'building_city_hall_place' ? [{ id: 'city_hall', value: null }] : toolsOf(state);
  for (const tool of tools) {
    for (const { hex, workersNeeded } of getLegalPlacementHexes(player, tile, tool.value ?? undefined)) {
      (spaces[hex.id] ??= []).push({ tool, workers: workersNeeded });
    }
  }
  for (const ways of Object.values(spaces)) ways.sort(byPrice);
  return spaces;
}

/** On some maps the players choose where their first castle stands. */
export const startSpaces = (player: CobPlayerState): Record<string, Way[]> =>
  Object.fromEntries(getEstateMap(player.estateId).hexes.filter((h) => h.category === 'castle').map((h) => [h.id, [{ tool: { id: 'start', value: null }, workers: 0 }]]));

export function placeTile(state: CobGameState, playerId: string, { tool }: Way, storageIndex: number, hexId: string): CobGameState {
  if (tool.id === 'start') return chooseStartCastle(state, playerId, hexId);
  if (tool.id === 'city_hall') return resolveCityHallPlace(state, playerId, storageIndex, hexId);
  return useDiePlaceTile(state, playerId, tool.id, storageIndex, hexId);
}

/** "with your 5 and 2 workers", "for free" */
export const wayWords = ({ tool, workers }: Way): string =>
  tool.value === null ? 'for free' : `with ${tool.id === 'white_die' ? 'the white' : 'your'} ${tool.value}${workers ? ` and ${count(workers, 'worker')}` : ''}`;

/** "5 or 2" */
export const diceWords = (tools: readonly Tool[]): string => tools.map((t) => t.value).join(' or ');

/** An answer to an old table must not be played on a new one: the same turn, the same question, the same dice. */
export function isSameMoment(then: CobGameState, now: CobGameState): boolean {
  const key = (s: CobGameState) => JSON.stringify([
    s.phaseIndex, s.roundInPhase, s.currentTurnIndex, s.pending, s.players.map((p) => [p.dice.map((d) => d.used), p.boughtBlackMarketThisTurn, Boolean(p.isAi)]),
  ]);
  return key(then) === key(now);
}
