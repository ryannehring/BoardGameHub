import {
  buyBlackMarketTile,
  buyWorkers,
  canBuyWorkers,
  count,
  getActivePlayer,
  getSellSilver,
  hasKnowledge,
  hasShield,
  resolveBuildingTakeTile,
  resolveWarehouseSell,
  useDieSellGoods,
  useDieTakeTile,
  useDieTakeWorkers,
} from './cobEngine';
import { goodsWord } from './data';
import { toolsOf, waysTo, wayWords, type Way } from './moves';
import type { CobGameState, CobPlayerState, GoodsColor, HexTile, PlayerDie } from './types';
import type { TileSource } from './viewHelpers';

/*
 * The buttons on the card of a piece: every way to get it that is possible now, each with its price, and
 * otherwise the reason why there is none. Nothing is ever paid without one of these buttons.
 */

export type Move = (now: CobGameState) => CobGameState;
export interface Offer { label: string; move: Move }
export interface Offers { offers: Offer[]; note: string | null }

const no = (note: string): Offers => ({ offers: [], note });

const BONUS_FIRST = 'Use your bonus first.';
const ALL_USED = 'Both of your dice are used.';

/** "Your 5 needs 2 workers to reach depot 3. You have 1." */
const tooFar = ({ tool, workers }: Way, target: string, player: CobPlayerState) =>
  `${tool.id === 'white_die' ? 'The white' : 'Your'} ${tool.value} needs ${count(workers, 'worker')} to ${target}. You have ${player.workers || 'none'}.`;

export const storageIsFull = (player: CobPlayerState): boolean => player.storage.every(Boolean) && !hasShield(player, 4);

export function offersForTile(state: CobGameState, me: CobPlayerState, tile: HexTile, from: TileSource): Offers {
  const { pending } = state;
  if (pending?.type === 'building_take_tile' && typeof from === 'number') {
    if (!pending.allowedCategories.includes(tile.category)) return no('Your bonus is for another kind of tile.');
    return { offers: [{ label: 'Take it for free', move: (now) => resolveBuildingTakeTile(now, me.id, from, tile.id) }], note: storageNote(me) };
  }
  if (pending && pending.type !== 'castle_free_action' && pending.type !== 'white_die_action') return no(BONUS_FIRST);

  const offers: Offer[] = [];
  let why = '';
  if (typeof from === 'number') {
    const ways = waysTo(state, me, from, 'depot');
    for (const way of ways) {
      if (way.workers <= me.workers) offers.push({ label: `Take it ${wayWords(way)}`, move: (now) => useDieTakeTile(now, me.id, way.tool.id, from, tile.id) });
    }
    if (!offers.length) why = ways.length ? tooFar(ways[0], `reach depot ${from}`, me) : ALL_USED;
  }
  if (typeof from !== 'number' || hasKnowledge(me, 6)) {
    const blocked = pending ? BONUS_FIRST
      : me.boughtBlackMarketThisTurn ? 'You have already bought a tile this turn.'
      : me.silverlings < 2 ? `You need 2 silver. You have ${me.silverlings || 'none'}.` : null;
    if (!blocked) offers.push({ label: 'Buy it for 2 silver', move: (now) => buyBlackMarketTile(now, me.id, from, tile.id) });
    else if (!why) why = blocked;
  }
  return { offers, note: offers.length ? storageNote(me) : why };
}

const storageNote = (me: CobPlayerState) =>
  storageIsFull(me) ? 'Your storage is full. You choose next which tile you give up for it.' : 'It goes to your storage first. You place it with another die.';

export function offersForGoods(state: CobGameState, me: CobPlayerState, color: GoodsColor): Offers {
  const stack = me.goodsStorage.find((g) => g.colorIndex === color);
  if (!stack) return no('');
  const gain = `You get ${count(stack.count * state.players.length, 'point')} and ${getSellSilver(me, stack.count)} silver${hasKnowledge(me, 4) ? ' and 1 worker' : ''}.`;
  const { pending } = state;
  if (pending?.type === 'building_warehouse_sell') {
    return { offers: [{ label: `Sell ${goodsWord(color, stack.count)}, for free`, move: (now) => resolveWarehouseSell(now, me.id, color) }], note: gain };
  }
  if (pending && pending.type !== 'castle_free_action' && pending.type !== 'white_die_action') return no(BONUS_FIRST);
  const ways = waysTo(state, me, color, 'sell');
  const offers = ways.filter((way) => way.workers <= me.workers).map((way): Offer => ({
    label: `Sell ${goodsWord(color, stack.count)} ${wayWords(way)}`, move: (now) => useDieSellGoods(now, me.id, way.tool.id, color),
  }));
  return { offers, note: offers.length ? gain : ways.length ? tooFar(ways[0], `sell ${goodsWord(color)}`, me) : ALL_USED };
}

/** With one die only, when that die has been tapped. */
export function offersForWorkers(state: CobGameState, me: CobPlayerState, die?: PlayerDie): Offers {
  const n = hasKnowledge(me, 14) ? 4 : 2;
  const more = hasKnowledge(me, 13) ? ' and 1 silver' : '';
  const tools = toolsOf(state).filter((t) => !die || t.value === die.value);
  const offers = tools.map((tool): Offer => ({
    label: `Get ${n} workers${more} ${wayWords({ tool, workers: 0 })}`, move: (now) => useDieTakeWorkers(now, me.id, tool.id),
  }));
  if (!die && canBuyWorkers(state, me.id)) offers.push({ label: 'Buy 2 workers for 1 silver', move: (now) => buyWorkers(now, me.id) });
  if (offers.length) return { offers, note: null };
  return no(state.pending ? BONUS_FIRST : getActivePlayer(state).dice.every((d) => d.used) ? ALL_USED : 'This die is used.');
}
