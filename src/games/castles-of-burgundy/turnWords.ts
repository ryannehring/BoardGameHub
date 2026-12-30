import {
  count,
  getActivePlayer,
  getPhaseLetter,
  getPlayer,
  hasKnowledge,
  isLastRound,
  tileWords,
} from './cobEngine';
import { BUILDING_META, PHASE_COMPLETION_BONUS } from './data';
import { diceWords, toolsOf, waysTo, waysToPlace } from './moves';
import type { CobGameState, CobLogEntry, CobPendingAction, CobPlayerState, GoodsColor, HexTile } from './types';
import { DEPOT_NUMBERS } from './viewHelpers';

/*
 * What the screens say. Everything here only reads the public state, so it is the same on the TV,
 * on a phone and on a laptop.
 */

/** What a player does with a bonus: told to that player, and for "Max is …". */
export function pendingWords(state: CobGameState, pending: CobPendingAction): { own: string; doing: string } {
  switch (pending.type) {
    case 'choose_start_castle':
      return { own: 'Choose a castle space for your first castle.', doing: 'choosing a space for the first castle' };
    case 'storage_replace':
      return { own: 'Your storage is full. Which tile do you give up?', doing: 'making room in the storage' };
    case 'castle_free_action':
      return { own: 'Castle! One extra action, with any number you like.', doing: 'using the extra action of a castle' };
    case 'white_die_action':
      return {
        own: `White Castle! One extra action with the white die, a ${state.whiteDie}. Workers can change it.`,
        doing: 'using the extra action of a White Castle',
      };
    case 'ship_choose_depot':
      return {
        own: pending.firstDepotChosen === undefined
          ? 'Your ship has landed! Choose the depot whose goods you take.'
          : 'You may also take the goods from a depot next to it. If not, choose Done.',
        doing: 'choosing goods for the ship',
      };
    case 'ship_choose_color':
      return { own: 'Choose one kind of goods. You get all of it, from every depot.', doing: 'choosing goods for the ship' };
    case 'building_take_tile':
      return {
        own: {
          workshop: 'Workshop! Take any building from the depots, for free.',
          church: 'Church! Take any castle, mine or yellow tile from the depots, for free.',
          market: 'Market! Take any ship or animal tile from the depots, for free.',
        }[pending.buildingType],
        doing: `choosing a tile for the ${BUILDING_META[pending.buildingType].name}`,
      };
    case 'building_city_hall_place':
      return { own: 'City Hall! Place one more tile from your storage, whatever its number.', doing: 'placing one more tile with the City Hall' };
    case 'building_warehouse_sell':
      return { own: 'Warehouse! Choose one kind of goods to sell, without a die.', doing: 'choosing goods to sell in the Warehouse' };
    case 'crane_choose':
      return { own: 'Crane! Choose the building whose bonus you want.', doing: 'choosing a bonus for the Crane' };
    case 'geese_choose':
      return { own: 'Geese! Choose the animals that score once more.', doing: 'choosing animals for the geese' };
    case 'shield_choose_player':
      return { own: 'Choose whose yellow tiles count for you, too.', doing: 'choosing whose yellow tiles to share' };
    case 'shield_tribute':
      return { own: 'End of the phase: pay 1 silver for each shield you want to keep.', doing: 'paying to keep the shields' };
    case 'storage_trim':
      return { own: 'Your extra storage is gone. Give up tiles until you have 3.', doing: 'giving up stored tiles' };
  }
}

/** What this screen looks at and what is picked on it. */
export interface Picked {
  /** A picked stored tile, and on how many spaces it fits now. */
  tile?: HexTile;
  spaces?: number;
  /** The space that is marked for it. */
  marked?: { workers: number; lost: string | null };
  /** A phone: the line is short there. */
  phone?: boolean;
  /** It shows the depots instead of the estate. */
  atDepots?: boolean;
}

const orWords = (all: readonly (string | number)[]): string => (all.length > 1 ? `${all.slice(0, -1).join(', ')} or ${all[all.length - 1]}` : String(all[0]));

/** The actions that are possible now, in words. Two workers are always possible. */
function possibleActions(state: CobGameState, player: CobPlayerState, short = false): string {
  const reach = (target: number, context: 'depot' | 'sell') => waysTo(state, player, target, context).some((way) => way.workers <= player.workers);
  const ways = [
    DEPOT_NUMBERS.some((n) => state.depots[n].tiles.length > 0 && reach(n, 'depot')) && 'take a tile',
    player.storage.some((t) => t && Object.keys(waysToPlace(state, player, t)).length > 0) && 'place a stored one',
    player.goodsStorage.some((g) => reach(g.colorIndex, 'sell')) && 'sell goods',
    `get ${hasKnowledge(player, 14) ? 4 : 2} workers`,
  ].filter(Boolean) as string[];
  if (ways[0] !== 'take a tile') ways[0] = ways[0].replace('a stored one', 'a stored tile');
  else if (short && ways[1] === 'place a stored one') ways.splice(0, 2, 'take or place a tile');
  return orWords(ways);
}

export const canBuyTile = (state: CobGameState, player: CobPlayerState): boolean =>
  player.silverlings >= 2 && !player.boughtBlackMarketThisTurn && state.blackDepot.length + (state.innStack?.length ?? 0) > 0;

function ownTurnText(state: CobGameState, player: CobPlayerState, picked: Picked): string {
  const { pending } = state;
  if (picked.tile && picked.marked) {
    const { workers, lost } = picked.marked;
    return [`Place ${tileWords(picked.tile)} here?`, workers ? `It costs ${count(workers, 'worker')}.` : '', lost ?? ''].filter(Boolean).join(' ');
  }
  const picksPlace = !pending || pending.type === 'castle_free_action' || pending.type === 'white_die_action' || pending.type === 'building_city_hall_place';
  if (picked.tile && picksPlace) {
    if (picked.spaces) return `Choose a glowing space for ${tileWords(picked.tile)}.`;
    const dice = pending ? '' : diceWords(toolsOf(state));
    return `${dice ? `Your ${dice} finds` : 'There is'} no space for ${tileWords(picked.tile)} next to your tiles. ${picked.tile.category === 'animal' ? 'They wait' : 'It waits'} in your storage.`;
  }
  if (pending) return pendingWords(state, pending).own;

  const left = player.dice.filter((d) => !d.used);
  if (left.length === 0) {
    return canBuyTile(state, player) ? 'Both dice are used. Buy a tile from the Black Market for 2 silver, or end your turn.' : 'All done. End your turn.';
  }
  if (picked.atDepots) {
    const full = DEPOT_NUMBERS.filter((n) => state.depots[n].tiles.length > 0);
    const free = full.filter((n) => waysTo(state, player, n, 'depot').some((way) => !way.workers));
    const paid = full.filter((n) => !free.includes(n) && waysTo(state, player, n, 'depot').some((way) => way.workers <= player.workers));
    const canPlace = player.storage.some((t) => t && Object.keys(waysToPlace(state, player, t)).length > 0);
    const canSell = player.goodsStorage.some((g) => waysTo(state, player, g.colorIndex, 'sell').some((way) => way.workers <= player.workers));
    const workersAction = `get ${hasKnowledge(player, 14) ? 4 : 2} workers`;
    const prefix = left.length === 2 ? 'Your turn! ' : `One action left (${left[0].value}): `;
    const choices = [
      free.length > 0 && `take from depot ${orWords(free)}`,
      canPlace && 'place a tile',
      canSell && 'sell goods',
      workersAction,
    ].filter(Boolean) as string[];
    const lead = free.length > 0
      ? `${prefix}${choices[0][0].toUpperCase()}${choices[0].slice(1)}${choices.length > 1 ? `, ${choices.length > 2 ? `${choices.slice(1, -1).join(', ')} or ${choices[choices.length - 1]}` : `or ${choices[1]}`}` : ''}.`
      : full.length === 0
      ? `${prefix}No tiles left in the depots. ${choices[0][0].toUpperCase()}${choices[0].slice(1)}${choices.length > 1 ? `, ${choices.length > 2 ? `${choices.slice(1, -1).join(', ')} or ${choices[choices.length - 1]}` : `or ${choices[1]}`}` : ''}.`
      : `${prefix}Depot ${diceWords(toolsOf(state))} is empty. ${choices[0][0].toUpperCase()}${choices[0].slice(1)}${choices.length > 1 ? `, ${choices.length > 2 ? `${choices.slice(1, -1).join(', ')} or ${choices[choices.length - 1]}` : `or ${choices[1]}`}` : ''}.`;
    const workerNote = full.length === 0 || free.length === full.length
      ? ''
      : !player.workers
      ? 'You have no workers to change a die.'
      : paid.length > 0
      ? hasKnowledge(player, 8)
        ? 'A worker moves a die by up to 2.'
        : 'Each worker moves a die by 1.'
      : '';
    return [lead, workerNote].filter(Boolean).join(' ');
  }
  const actions = possibleActions(state, player, picked.phone && left.length === 2);
  if (left.length === 1) return `One action left, with your ${left[0].value}: ${actions}.`;
  return picked.phone ? `Your turn! ${actions[0].toUpperCase()}${actions.slice(1)}.` : `Your turn! Two dice, two actions: ${actions}.`;
}

/**
 * The one line that says what is happening and what this player does now. `me` is null on a screen that only
 * watches. On a device that goes round, `shared`, the line begins with the name.
 */
export function turnText(state: CobGameState, me: string | null, picked: Picked = {}, shared = false): string {
  if (state.gameOver) {
    const [winner] = state.winnerIds.map((id) => getPlayer(state, id));
    const total = state.finalScores?.find((s) => s.playerId === winner.id)?.totalVp;
    return winner.id === me && !shared ? `You win with ${total} points!` : `${winner.name} wins with ${total} points!`;
  }
  const { pending } = state;
  const player = pending ? getPlayer(state, pending.playerId) : getActivePlayer(state);
  if (player.id === me) {
    if (player.standIn) {
      return `The computer is ${pending ? pendingWords(state, pending).doing : 'playing'} for ${shared ? player.name : 'you'}.`;
    }
    const text = ownTurnText(state, player, picked);
    return shared && player.name !== 'You' ? `${player.name}: ${text.replace(/^Your turn! /, '')}` : text;
  }
  const now = `${player.name} is ${pending ? pendingWords(state, pending).doing : 'playing'}.`;
  const at = me === null ? -1 : state.turnOrder.indexOf(me) - state.currentTurnIndex;
  if (me === null) return now;
  if (at < 0) return `${now} ${isLastRound(state) ? 'You are done.' : 'You had your turn.'}`;
  if (at === 0) return now;
  return `${now} ${at === 1 ? 'You are next.' : `Then ${state.turnOrder.slice(state.currentTurnIndex + 1, state.currentTurnIndex + at).map((id) => getPlayer(state, id).name).join(' and ')}, then you.`}`;
}

/** The own name at the start of a message becomes "You". A new round ends with who goes first. */
export const toldTo = (state: CobGameState, { by, message }: CobLogEntry, me: string | null): string => {
  const name = state.players.find((p) => p.id === me)?.name;
  if (!name) return message;
  if (by === me && message.startsWith(`${name} `)) {
    const rest = message.slice(name.length);
    return `You${rest.startsWith(' was ') ? ` were${rest.slice(4)}` : rest}`;
  }
  const first = `. ${name} goes first.`;
  return !by && message.endsWith(first) ? `${message.slice(0, -first.length)}. You go first.` : message;
};

/** What a screen tells already: not who wins before the count, and no new goods before the white die lies still. */
export const newsOf = (state: CobGameState, counted: boolean, rolling: boolean): CobLogEntry[] =>
  (state.gameOver ? !counted : rolling && !state.log[0]?.by) ? state.log.slice(1) : state.log;

/**
 * What happened since this player's last own move, newest first: the moves of the others, and what came by
 * itself, such as silver from the mines.
 */
export function newsFor(state: CobGameState, me: string | null, shared = false): string[] {
  const mine = (e: CobLogEntry) => e.by === me && !e.auto;
  const last = me === null ? -1 : state.log.findIndex(mine);
  const since = last === -1 ? state.log : state.log.slice(0, last);
  return since.slice(0, 40).map((e) => toldTo(state, e, shared ? null : me));
}

/** Points that were made with one move, with the reason for each part. */
export interface ScoreStory {
  id: string;
  by: string;
  tile?: HexTile;
  goods?: GoodsColor;
  parts: { points: number; why: string }[];
  total: number;
}

const logNumber = (id: string) => Number(id.slice(id.lastIndexOf('_') + 1)) || 0;

/** The newest move that made points after the entry `sinceId`, or null. A move begins with a placed tile or a sale. */
export function newestScore(state: CobGameState, sinceId: string | null): ScoreStory | null {
  const since = sinceId ? logNumber(sinceId) : 0;
  const at = state.log.findIndex((e) => e.points && logNumber(e.id) > since);
  if (at === -1) return null;
  const { by } = state.log[at];
  const parts: ScoreStory['parts'] = [];
  for (const entry of state.log.slice(at)) {
    if (logNumber(entry.id) <= since || (entry.by && entry.by !== by && !entry.auto)) break;
    if (entry.points && entry.by === by) parts.unshift({ points: entry.points, why: entry.why ?? '' });
    if (entry.did === 'place' || entry.did === 'sell') {
      return { id: entry.id, by: by!, tile: entry.tile, goods: entry.goods, parts, total: parts.reduce((n, p) => n + p.points, 0) };
    }
  }
  // The geese score a second time, after their tile was told.
  return { id: state.log[at].id, by: by!, parts, total: parts.reduce((n, p) => n + p.points, 0) };
}

/** The oldest move that made points after `sinceId`, with the id of its own latest entry so no follow-up score is skipped. */
export function oldestScore(state: CobGameState, sinceId: string | null): (ScoreStory & { lastId: string }) | null {
  const since = sinceId ? logNumber(sinceId) : 0;
  const unread = state.log.filter((e) => logNumber(e.id) > since).reverse();
  const firstAt = unread.findIndex((e) => e.points && e.by);
  if (firstAt === -1) return null;
  const by = unread[firstAt].by!;
  let anchor = unread[firstAt];
  for (let i = firstAt - 1; i >= 0; i--) {
    const e = unread[i];
    if (e.by && e.by !== by && !e.auto) break;
    if (e.did === 'place' || e.did === 'sell') {
      anchor = e;
      break;
    }
  }
  const parts: ScoreStory['parts'] = [];
  let lastId = unread[firstAt].id;
  for (let i = firstAt; i < unread.length; i++) {
    const e = unread[i];
    if (i > firstAt && (e.did === 'place' || e.did === 'sell' || (e.by && e.by !== by && !e.auto))) break;
    if (e.points && e.by === by) {
      parts.push({ points: e.points, why: e.why ?? '' });
      lastId = e.id;
    } else if (e.did && e.by === by && i > firstAt) {
      break;
    }
  }
  return {
    id: anchor.did === 'place' || anchor.did === 'sell' ? anchor.id : unread[firstAt].id,
    lastId,
    by,
    tile: anchor.did === 'place' ? anchor.tile : undefined,
    goods: anchor.did === 'sell' ? anchor.goods : undefined,
    parts,
    total: parts.reduce((n, p) => n + p.points, 0),
  };
}

/** What a new round changes, for the line across the table. */
export function roundMoment(state: CobGameState): { title: string; text: string } {
  const letter = getPhaseLetter(state);
  if (isLastRound(state)) return { title: 'Last round of the game!', text: 'What you place now still counts.' };
  if (state.roundInPhase === 1) {
    const last = state.phaseIndex === state.totalPhases - 1;
    return {
      title: `Phase ${letter} begins`,
      text: `${last ? 'It is the last one. ' : ''}New tiles in every depot. Filling an area now gives ${PHASE_COMPLETION_BONUS[letter]} extra points.`,
    };
  }
  return { title: `Round ${state.roundInPhase} of 5`, text: `The white die shows ${state.whiteDie}. Everybody has new dice.` };
}
