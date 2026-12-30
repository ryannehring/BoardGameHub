import type { CountRow } from '../../hub/finalCount';
import { listNames, personOf, youFirst, type Person } from '../../hub/words';
import { ALL_BUILDING_IDS, BUILDINGS, GOOD_INFO, GOODS_ORDER, PR_ASSETS, ROLES } from './data';
import {
  bestStorage, canBuildBuilding, canDrawHacienda, canPassOptionalWharf, canTakeField, computePlayerProduction, computeScores, getActor, getBuildingCost, getEmptyCitySlots, getEmptyIslandSlots,
  getLegalShipments, getSellableGoods, getTotalGoods, getTradePrice, getUsedCitySpaces, getWorkersToPlace, hasBuilding, idleFields, keepBarrels, mayTakeQuarry,
} from './puertoRicoEngine';
import type { BuildingId, Extra, FieldLack, GoodType, HarvestRow, IslandTileKind, PrEvent, PuertoRicoPlayer, PuertoRicoState, RoleId, SkipReason } from './types';

/* The game in plain words. The line, the pop-ups, the final count and the history all take their sentences from here. */

const count = (n: number, one: string): string => `${n} ${n === 1 ? one : `${one}s`}`;
export const coins = (n: number): string => count(n, 'coin');
export const points = (n: number): string => count(n, 'point');
export const workers = (n: number): string => count(n, 'worker');

export const an = (word: string): string => `${/^[IO]/i.test(word) ? 'an' : 'a'} ${word}`;
const capital = (text: string): string => text[0].toUpperCase() + text.slice(1);
export const goodWord = (good: GoodType): string => GOOD_INFO[good].name.toLowerCase();
export const tileWord = (tile: IslandTileKind): string => (tile === 'quarry' ? 'quarry' : `${goodWord(tile)} field`);

/** "2 corn and 1 indigo", or "nothing". */
export function barrelsText(barrels: Partial<Record<GoodType, number>>, money = 0): string {
  const kinds = GOODS_ORDER.filter((g) => barrels[g]).map((g) => `${barrels[g]} ${goodWord(g)}`);
  return listNames(money > 0 ? [...kinds, coins(money)] : kinds) || 'nothing';
}

/** The building a kind of field needs. Indigo and sugar have a small and a large one. */
const WORKS: Record<Exclude<GoodType, 'corn'>, string> = { indigo: 'Indigo Plant', sugar: 'Sugar Mill', tobacco: 'Tobacco Storage', coffee: 'Coffee Roaster' };

/** What fields that give nothing lack: "1 coffee field needs a worker". */
export function idleText({ idle }: HarvestRow): string[] {
  return idle.map(({ good, count: n, why }) => {
    if (why === 'supply') return `${n} ${goodWord(good)} missing: no barrels are left`;
    const [needs, hands] = n === 1 ? ['field needs', 'a worker'] : ['fields need', 'workers'];
    const works = good === 'corn' ? '' : WORKS[good];
    return `${n} ${goodWord(good)} ${needs} ${
      why === 'staff' ? `${hands} in the ${works}`
      : why === 'building' ? `${an(works)} with ${hands}`
      : why === 'worker+staff' ? `${hands} here and in the ${works}`
      : why === 'worker+building' ? `${hands} and ${an(works)}`
      : hands
    }`;
  });
}

/** What the next harvest will miss on this island. */
export function idleHints(player: PuertoRicoPlayer): string[] {
  const idle: HarvestRow['idle'] = [];
  for (const { good, why } of idleFields(player)) {
    const same = idle.find((i) => i.good === good && i.why === why);
    if (same) same.count += 1;
    else idle.push({ good, count: 1, why });
  }
  return idleText({ player: 0, got: {}, coins: 0, idle });
}

/** What a field is good for. */
export function fieldText(tile: IslandTileKind): string {
  if (tile === 'quarry') return 'With a worker on it, each building costs you 1 coin less. More quarries save more, up to a limit for each building.';
  const sells = GOOD_INFO[tile].tradeValue;
  const price = sells > 0 ? `The trading house pays ${coins(sells)} for it.` : 'The trading house pays nothing for it, but on a ship it counts like all the others.';
  return `${tile === 'corn' ? 'With a worker on it, it gives 1 corn at every harvest. It needs no building.' : `With a worker on it and one in ${an(WORKS[tile])}, it gives 1 ${goodWord(tile)} at every harvest.`} ${price}`;
}

/** Why this player cannot buy a building right now, or null. */
export function buildingLack(state: PuertoRicoState, seat: number, id: BuildingId): string | null {
  const player = state.players[seat];
  const price = getBuildingCost(state, seat, id);
  if (hasBuilding(player, id)) return 'You have this building. Nobody can have the same one twice.';
  if ((state.buildingSupply[id] ?? 0) <= 0) return 'None is left.';
  if (getUsedCitySpaces(player) + BUILDINGS[id].citySpaces > 12) return `It needs ${count(BUILDINGS[id].citySpaces, 'place')} in your city, and there is no room.`;
  if (player.doubloons < price) return `It costs you ${coins(price)}, and you have ${player.doubloons}.`;
  return null;
}

/** From ships and buildings. What a large building adds comes with the final count. */
export const pointsSoFar = ({ vpChips, buildings }: PuertoRicoPlayer): number => buildings.reduce((sum, b) => sum + BUILDINGS[b.buildingId].vp, vpChips);

/** What only the person gets who picks a role: "If you pick it, you pay 1 coin less." */
export const pickText = (id: RoleId): string => `If you pick it, y${ROLES[id].privilegeSummary.slice(1)}`;

/** What a role would bring this player right now, for somebody who is still choosing. */
export function roleHint(state: PuertoRicoState, seat: number, id: RoleId): string | null {
  const kind = ROLES[id].baseKind;
  const me = { ...state.players[seat], doubloons: state.players[seat].doubloons + state.roleDoubloons[id] };
  const picked: PuertoRicoState = { ...state, players: state.players.map((p, i) => (i === seat ? me : p)), roleChooserIndex: seat, activePlayerIndex: seat };
  switch (kind) {
    case 'settler':
      return me.island.length >= 12 ? 'Your island is full, so you would get nothing.' : null;
    case 'mayor': {
      const got = Math.ceil(state.colonistShip / state.players.length) + Math.min(1, state.colonistSupply);
      const free = getEmptyCitySlots(me) + getEmptyIslandSlots(me);
      return `You would get ${workers(got)}, and ${free === 0 ? 'you have no free place' : `you have ${count(free, 'free place')}`} for ${got === 1 ? 'it' : 'them'}.`;
    }
    case 'builder': {
      const n = ALL_BUILDING_IDS.filter((b) => canBuildBuilding({ ...picked, phase: 'builder' }, seat, b)).length;
      return `You would have ${coins(me.doubloons)}, ${n === 0 ? 'not enough for a building' : `enough for ${n === 1 ? 'one building' : `one of ${n} buildings`}`}.`;
    }
    case 'craftsman': {
      const harvest = forecastText(me);
      return harvest === 'nothing' ? 'Your fields would give nothing yet.' : `Your fields would give ${harvest}, and you get 1 more.`;
    }
    case 'trader': {
      const best = Math.max(-1, ...getSellableGoods(state, seat).map((g) => getTradePrice({ ...picked, phase: 'trader' }, seat, g)));
      if (best < 0) return getTotalGoods(me) > 0 ? 'The trading house already has what you could sell.' : 'You have no barrels to sell.';
      const good = getSellableGoods(state, seat).find((g) => getTradePrice({ ...picked, phase: 'trader' }, seat, g) === best)!;
      return `You could sell 1 ${goodWord(good)} for ${coins(best)}.`;
    }
    case 'captain': {
      const meta = { privilegeUsed: false, wharfUsedBy: [], consecutiveNoShip: 0, inStorageSubphase: false, storagePendingPlayers: [] };
      const [best] = getLegalShipments({ ...picked, phase: 'captain', captainMeta: meta }, seat).sort((a, b) => b.vpEarned - a.vpEarned);
      return best ? `You could load ${best.quantity} ${goodWord(best.good)} for ${points(best.vpEarned)}.`
        : getTotalGoods(me) > 0 ? 'No ship has room for your barrels.' : 'You have no barrels to load.';
    }
    case 'prospector':
      return null;
  }
}

/** What the next harvest would bring: "2 corn and 1 indigo". */
export const forecastText = (player: PuertoRicoPlayer): string => barrelsText(computePlayerProduction(player));

const LAST_ROUND: Record<'workers' | 'points' | 'city', (who: Person) => string> = {
  workers: () => 'There are not enough workers left for the worker ship.',
  points: () => 'All the points have been given out.',
  city: (who) => `${capital(who.whose)} city is full.`,
};

function skipText(people: Person[], why: SkipReason, trading: boolean): string {
  const who = [...people].sort((a, b) => Number(b.me) - Number(a.me));
  const low = listNames(who.map((p) => p.low));
  if (why === 'nothing') return `${capital(low)} ${who.length > 1 ? 'have' : who[0].has} no barrels to ${trading ? 'sell' : 'load'}.`;
  if (why === 'full') return `The trading house is full, so ${low} cannot sell.`;
  if (why === 'taken') return `The trading house already has what ${low} could sell.`;
  return `No ship has room for ${listNames(who.map((p) => p.whose))} barrels.`;
}

/** "Rose took a coffee field." `youId` is the player this device speaks to. */
export function eventText(event: PrEvent, players: readonly PuertoRicoPlayer[], youId: string | null): string {
  const seat = (i: number): Person => personOf(players[i].name, players[i].id === youId);
  switch (event.kind) {
    case 'round': {
      const who = seat(event.governor);
      return event.round === 1 ? `${who.name} ${who.is} governor and pick${who.s} first.`
        : `Round ${event.round}: ${who.low} ${who.is} governor now. Roles nobody picked got a coin.`;
    }
    case 'role':
      return `${seat(event.player).name} picked the ${ROLES[event.role].name}${event.coins > 0 ? ` and got ${coins(event.coins)}` : ''}.`;
    case 'workers': {
      const got = event.got.map((n, i) => ({ n, who: seat(i) })).filter(({ n }) => n > 0).sort((a, b) => Number(b.who.me) - Number(a.who.me));
      return got.length > 0 ? `New workers: ${listNames(got.map(({ n, who }) => `${n} for ${who.low}`))}.` : 'No new workers came.';
    }
    case 'placed': {
      const who = seat(event.player);
      return `${who.name} ${who.has} placed ${who.me ? 'your' : 'the'} workers${event.waiting > 0 ? `, and ${event.waiting} ${event.waiting === 1 ? 'waits' : 'wait'} in town` : ''}.`;
    }
    case 'worker-ship':
      return `The worker ship has ${workers(event.aboard)} for the next Mayor.`;
    case 'field':
      return `${seat(event.player).name} ${event.drawn ? 'drew' : 'took'} ${an(tileWord(event.tile))}${event.drawn ? ' with the Hacienda' : ''}${event.worker ? ', with a worker on it' : ''}.`;
    case 'build':
      return `${seat(event.player).name} built ${an(BUILDINGS[event.building].name)} for ${event.cost > 0 ? coins(event.cost) : 'free'}${event.worker ? ', with a worker in it' : ''}.`;
    case 'harvest': {
      const rows = event.rows.map((row) => ({ who: seat(row.player), row })).filter(({ row }) => Object.keys(row.got).length > 0);
      if (rows.length === 0) return 'The harvest: nobody got anything.';
      return `The harvest: ${rows.map(({ who, row }) => `${who.low} ${barrelsText(row.got, row.coins)}`).join('; ')}.`;
    }
    case 'bonus':
      return `${seat(event.player).name} took 1 more ${goodWord(event.good)} for picking the Craftsman.`;
    case 'sell':
      return `${seat(event.player).name} sold 1 ${goodWord(event.good)} for ${coins(event.coins)}.`;
    case 'ship':
      return event.ship === null
        ? `${seat(event.player).name} shipped ${event.count} ${goodWord(event.good)} from the Wharf for ${points(event.points)}.`
        : `${seat(event.player).name} loaded ${event.count} ${goodWord(event.good)} for ${points(event.points)}.`;
    case 'pass':
      return `${seat(event.player).name} ${event.role === 'settler' ? 'took no field' : event.role === 'builder' ? 'built nothing' : event.role === 'trader' ? 'sold nothing' : 'did not use the Wharf'}.`;
    case 'skip':
      return skipText(event.players.map(seat), event.why, event.role === 'trader');
    case 'sailed':
      return `The ship with ${event.count} ${goodWord(event.good)} was full and has sailed. It is back empty.`;
    case 'house-cleared':
      return 'The trading house was full. It is empty again.';
    case 'spoiled':
      return `${seat(event.player).name} kept ${barrelsText(event.kept)}, and ${barrelsText(event.lost)} spoiled.`;
    case 'last-round':
      return `${LAST_ROUND[event.why](seat(event.why === 'city' ? event.player : 0))} This is the last round.`;
    case 'over':
      return 'The game is over.';
    case 'away': {
      const who = seat(event.player);
      return event.on ? `${who.name} went away. The computer took over.` : `${who.name} came back to the table.`;
    }
    case 'take-over': {
      const who = seat(event.player);
      return `${who.name} play${who.s} for ${event.before} now.`;
    }
  }
}

const EXTRAS: Record<Extra, string> = {
  trader: '1 for picking the Trader', captain: '1 for picking the Captain', small_market: '1 from the Small Market', large_market: '2 from the Large Market', harbor: '1 from the Harbor',
};

const SCENES = ['harvest', 'build', 'sell', 'ship'] as const;
/** What is worth a pop-up on every screen. */
export type SceneEvent = Extract<PrEvent, { kind: (typeof SCENES)[number] }>;
export const isScene = (event: PrEvent): event is SceneEvent => (SCENES as readonly string[]).includes(event.kind);

/** The words of a pop-up. `why` explains a price or points that are more than usual. */
export function sceneText(event: SceneEvent, players: readonly PuertoRicoPlayer[], youId: string | null): { kicker: string; title: string; text?: string; why?: string } {
  if (event.kind === 'harvest') return { kicker: 'The Craftsman', title: 'The harvest is in!' };
  const who = players[event.player].id === youId ? 'You' : players[event.player].name;
  if (event.kind === 'build') {
    return { kicker: 'The Builder', title: `${who} built ${an(BUILDINGS[event.building].name)}`, text: BUILDINGS[event.building].effect };
  }
  const good = goodWord(event.good);
  const why = (base: string) => (event.extras.length > 0 ? `${listNames([base, ...event.extras.map((e) => EXTRAS[e])])}.` : undefined);
  return event.kind === 'sell'
    ? { kicker: 'The Trader', title: `${who} sold 1 ${good}`, text: `+${coins(event.coins)}`, why: why(`${GOOD_INFO[event.good].tradeValue} for the ${good}`) }
    : { kicker: event.ship === null ? 'The Wharf' : 'The Captain', title: `${who} ${event.ship === null ? 'shipped' : 'loaded'} ${event.count} ${good}`, text: `+${points(event.points)}`, why: why(`${event.count} for the ${event.count === 1 ? 'barrel' : 'barrels'}`) };
}

/** More than this nobody reads. */
const MOST_NEWS = 14;
const OWN_MOVES: readonly PrEvent['kind'][] = ['role', 'placed', 'field', 'build', 'bonus', 'sell', 'ship', 'pass', 'spoiled'];

/** What has happened since the last move of `seat`, the newest first. Right after that move, it is what came of it. */
export function newsFor(state: PuertoRicoState, seat: number | null, youId: string | null): string[] {
  const news: PrEvent[] = [];
  for (const event of [...(state.events ?? [])].reverse()) {
    if (news.length === MOST_NEWS) break;
    const isOwnEnd = 'player' in event && event.player === seat && OWN_MOVES.includes(event.kind);
    if (isOwnEnd && news.length > 0) break;
    news.push(event);
    if (isOwnEnd) break;
  }
  return news.map((event, i) => {
    const own = i === 0 && event.kind === 'harvest' ? event.rows.find((row) => state.players[row.player].id === youId) : undefined;
    // What everybody got was in the pop-up, and is too long for the line.
    return own ? `The harvest gave you ${barrelsText(own.got, own.coins)}.` : eventText(event, state.players, youId);
  });
}

export interface Table {
  state: PuertoRicoState;
  /** The seat this device speaks to, or null for somebody who only watches. */
  seat: number | null;
  /** It has to do something now, on this device. */
  mine: boolean;
  /** Several people play on this device, so nobody is simply "you". */
  shared?: boolean;
  /** The final count has been told. */
  counted?: boolean;
}

/** Whose turn it is, and what this player does now. */
export function nowText({ state, seat, mine, shared, counted }: Table): string {
  if (state.phase === 'game_over') return counted ? overText(state, shared ? null : seat) : 'That was the last round. Now the points are counted.';
  const actor = getActor(state);
  const player = state.players[actor];
  if (mine) return `${shared ? player.name : 'Your turn'}: ${ownText(state, actor)}`;
  if (shared && !player.isAi) return `Now it is ${player.name}’s turn.`;
  const doing = player.standIn ? `The computer plays for ${actor === seat ? 'you' : player.name}.` : `${player.name} is ${DOING[doingNow(state)]}.`;
  const next = (actor + 1) % state.players.length;
  const soon = ['settler', 'mayor', 'builder'].includes(state.phase) && next === seat && !shared && !state.actedPlayerIndices.includes(next);
  return `${seat === null && !shared ? 'You are watching. ' : ''}${doing}${soon ? ' You are next.' : ''}`;
}

type Doing = Exclude<PuertoRicoState['phase'], 'game_over'> | 'storage';
const doingNow = ({ phase, captainMeta }: PuertoRicoState): Doing => (captainMeta?.inStorageSubphase ? 'storage' : phase as Doing);
const DOING: Record<Doing, string> = {
  select_role: 'picking a role card', settler: 'taking a field', mayor: 'placing workers', builder: 'building',
  craftsman: 'taking 1 more barrel', trader: 'selling a barrel', captain: 'loading a ship', storage: 'choosing what to keep',
};

/** Short enough for one row on a small phone. */
function ownText(state: PuertoRicoState, actor: number): string {
  const player = state.players[actor];
  switch (doingNow(state)) {
    case 'select_role': return 'pick a role card.';
    case 'settler':
      if (!canTakeField(state, actor)) return canDrawHacienda(state, actor) ? 'draw a surprise field.' : player.island.length >= 12 ? 'island full, tap Go on.' : 'no field left, tap Go on.';
      if (state.settlerMeta?.haciendaUsedBy.includes(actor)) return mayTakeQuarry(state, actor) ? 'one more field or quarry.' : 'take one more field.';
      if (mayTakeQuarry(state, actor)) return 'take a field or a quarry.';
      return 'take a field.';
    case 'mayor': {
      const open = getWorkersToPlace(player);
      return open > 0 ? `place ${workers(open)}.` : 'tap Confirm.';
    }
    case 'builder':
      return ALL_BUILDING_IDS.some((id) => canBuildBuilding(state, actor, id)) ? 'buy a building.' : 'too few coins, tap Go on.';
    case 'craftsman': return 'take 1 more barrel.';
    case 'trader': return 'sell a barrel.';
    case 'captain': return canPassOptionalWharf(state, actor) ? 'use your Wharf?' : 'load a ship.';
    case 'storage': return 'choose what to keep.';
  }
}

/** "Rose won with 42 points, you have 35." */
function overText(state: PuertoRicoState, seat: number | null): string {
  const scores = computeScores(state);
  const total = (i: number) => scores.find((s) => s.playerIndex === i)!.totalVp;
  const names = youFirst(state.winnerIndices.map((i) => (i === seat ? 'You' : state.players[i].name)));
  const mine = seat !== null && !state.winnerIndices.includes(seat) ? `, you have ${total(seat)}` : '';
  return `${listNames(names)} won with ${points(total(state.winnerIndices[0]))}${mine}.`;
}

/** The line across the table when a round begins. */
export function roundText({ round, players, governorIndex }: PuertoRicoState, youId: string | null): { title: string; text: string } {
  const who = personOf(players[governorIndex].name, players[governorIndex].id === youId);
  return round === 1
    ? { title: `${who.name} ${who.is} governor!`, text: `The governor picks the first role card. Next round it is somebody else.` }
    : { title: `Round ${round}`, text: `${who.name} ${who.is} governor now and pick${who.s} first. The roles nobody picked have a coin more on them.` };
}

/** Why the game ends with this round. */
export function lastRoundText({ events, players }: PuertoRicoState, youId: string | null): string {
  const event = events?.find((e) => e.kind === 'last-round');
  if (event?.kind !== 'last-round') return 'After this round the points are counted.';
  const who = event.why === 'city' ? event.player : 0;
  return `${LAST_ROUND[event.why](personOf(players[who].name, players[who].id === youId))} After this round the points are counted.`;
}

/** What spoils with this choice, for the button: "Keep these. 2 corn spoil." */
export function storageText(player: PuertoRicoPlayer, choice = bestStorage(player)): string {
  const { kept, lost } = keepBarrels(player, choice.warehouse, choice.single);
  return `Keep ${barrelsText(kept)}${Object.keys(lost).length > 0 ? `. ${capital(barrelsText(lost))} ${Object.values(lost).reduce((a, b) => a + b, 0) === 1 ? 'spoils' : 'spoil'}` : ''}`;
}

const LARGE: readonly { id: BuildingId; note: string }[] = [
  { id: 'guild_hall', note: '2 for each big harvest building, 1 for each small one.' },
  { id: 'residence', note: '4 points, and more for a nearly full island.' },
  { id: 'fortress', note: '1 for every 3 workers.' },
  { id: 'customs_house', note: '1 for every 4 points from shipping.' },
  { id: 'city_hall', note: '1 for each building that is not for the harvest.' },
];

/** How the final count is told: ships first, then the city, and the large buildings last. */
export function finalRows(state: PuertoRicoState): CountRow[] {
  const scores = computeScores(state);
  const each = (of: (seat: number) => number) => Object.fromEntries(scores.map((s) => [s.playerId, of(s.playerIndex)]));
  const worth = (seat: number, harvest: boolean) => state.players[seat].buildings
    .map(({ buildingId }) => BUILDINGS[buildingId]).filter((b) => Boolean(b.produces) === harvest).reduce((sum, b) => sum + b.vp, 0);
  return [
    { label: 'Shipping', note: 'The points for loading barrels on ships.', image: PR_ASSETS.ships[6], points: each((i) => state.players[i].vpChips) },
    { label: 'Harvest buildings', note: 'For indigo, sugar, tobacco and coffee.', image: BUILDINGS.indigo_plant.imageUrl, points: each((i) => worth(i, true)) },
    { label: 'Other buildings', note: 'Each one is worth its points, with or without a worker.', image: BUILDINGS.small_market.imageUrl, points: each((i) => worth(i, false)) },
    ...LARGE.map(({ id, note }) => ({
      label: `Bonus: ${BUILDINGS[id].name}`, note, image: BUILDINGS[id].imageUrl, points: each((i) => scores.find((s) => s.playerIndex === i)!.largeBuildingBonuses[id] ?? 0),
    })),
  ];
}

/** Why somebody won although another player has as many points. */
export function tieText(state: PuertoRicoState): string | undefined {
  const scores = computeScores(state);
  return scores.filter((s) => s.totalVp === scores[0].totalVp).length > state.winnerIndices.length ? 'A tie, and more coins and barrels decide it' : undefined;
}
