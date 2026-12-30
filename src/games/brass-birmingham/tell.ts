import type { CountRow } from '../../hub/finalCount';
import { listNames, personOf } from '../../hub/words';
import { BRASS_ASSETS } from './assets';
import { INDUSTRY_META, incomeSpaceToLevel, LOCATION_BY_ID, tileTitle } from './data';
import { getActingPlayer, getPlayerIncomeLevel, pounds, type BuildCheckResult } from './engine';
import type { BeerSourceChoice, BrassCutsceneEvent, BrassState, EraScoringEntry, IndustryTileDef, IndustryType, LogEntry, MerchantBonusKind, PlayerState, SellTileSelection } from './types';

/* The game in plain words. The phone, the laptop and the dialogs all take their sentences from here. */

export type ActionMode = 'idle' | 'build' | 'network' | 'develop' | 'sell' | 'loan' | 'scout' | 'pass';

/** The seven actions have the same names everywhere. */
export const ACTION_NAMES: Record<Exclude<ActionMode, 'idle'>, string> = {
  build: 'Build', network: 'Link', develop: 'Develop', sell: 'Sell', loan: 'Loan', scout: 'Scout', pass: 'Pass',
};

export const pointsText = (n: number): string => `${n} ${Math.abs(n) === 1 ? 'point' : 'points'}`;
/** What somebody gets at the end of each round: "+£4", "£0", "−£3". */
export const incomeText = (level: number): string => (level < 0 ? pounds(level) : level === 0 ? '£0' : `+£${level}`);
/** "earn £4", "earns £0", "pay £3 interest", "pays £3 interest". */
export const earnsText = (level: number, you = false): string =>
  level < 0 ? `${you ? 'pay' : 'pays'} £${-level} interest` : `${you ? 'earn' : 'earns'} £${level}`;
export const canalOrRailway = (state: BrassState): string => (state.era === 'canal' ? 'canal' : 'railway');
export const linksText = (n: number, state: BrassState): string => `${n} ${canalOrRailway(state)}${n === 1 ? '' : 's'}`;
export const eraName = (state: BrassState): string => (state.era === 'canal' ? 'Canals' : 'Railways');
export const cityName = (id: string): string => LOCATION_BY_ID[id]?.name ?? id;

/** What the income becomes when a building turns over. */
export function incomeAfter(player: PlayerState, steps: number): { from: number; to: number } {
  return { from: getPlayerIncomeLevel(player), to: incomeSpaceToLevel(Math.min(99, player.incomeSpace + steps)) };
}
export const incomeChange = ({ from, to }: { from: number; to: number }): string => (from === to ? `income stays ${pounds(from)}` : `income ${pounds(from)} → ${pounds(to)}`);

export const isLastRound = (state: BrassState): boolean => state.round >= state.maxRoundsPerEra;

/** After paying `cost`, the money does not last for the interest at the end of the round. After the last round nobody pays any. */
export function shortText(state: BrassState, player: PlayerState, cost = 0): string | null {
  const income = getPlayerIncomeLevel(player);
  const money = player.money - cost;
  if (income >= 0 || money < 0 || money + income >= 0 || (state.era === 'rail' && isLastRound(state))) return null;
  return `At the end of the round you owe £${-income} and ${cost ? 'then' : 'now'} you have £${money}.`;
}

export interface Now {
  state: BrassState;
  /** The seat of this device, or null for somebody who only watches. */
  meId: string | null;
  /** This device has to do something now. */
  mine: boolean;
  /** Several people play on this device, so nobody is simply "you". */
  shared?: boolean;
  mode?: ActionMode;
  /** The chosen card: "the card Dudley". */
  card?: string | null;
  /** The chosen link name(s): "Kidderminster – Worcester". */
  links?: readonly string[];
  /** How many places are open to the chosen action with this card. */
  places?: number;
  /** Links, tiles, sales or cards that are chosen already. */
  chosen?: number;
  /** The final count has been told. */
  counted?: boolean;
}

/** Whose turn it is, and what this player does now. Two rows on a small phone. */
export function nowText(now: Now): string {
  const { state, meId, mine, shared, counted } = now;
  if (state.phase === 'game-over') return counted ? overText(state, shared ? null : meId) : 'That was the last round. Now the points are counted.';
  const acting = getActingPlayer(state);
  if (!mine) return meId === null && !shared ? `You are watching. ${othersText(state, meId)}` : othersText(state, meId);
  const text = mineText(now, acting);
  return shared ? `${acting.name}: ${text[0].toLowerCase()}${text.slice(1)}` : text;
}

function mineText({ state, mode = 'idle', card = null, links, places = 0, chosen = 0, shared }: Now, me: PlayerState): string {
  if (state.debts) return `You owe £${state.debts[0].owed}. Which building do you sell?`;
  if (state.pendingGloucesterDevelop) return 'Your gift: one old tile may go for free.';
  const canal = state.era === 'canal';
  const giveCard = 'Now tap the card you give for it.';
  switch (mode) {
    case 'build': return !card ? 'Tap a marked card. With these you can build.' : places > 0 ? `Tap a green space for ${card}. The price is on it.` : `Nothing to build with ${card}. Try a marked one.`;
    case 'network': {
      const where = links?.length ? listNames(links) : null;
      if (chosen === 0) return canal ? 'Tap a green line. A canal costs £3.' : 'Tap a green line. The coal is in the price.';
      if (!card) return where ? `${where}. ${giveCard}` : giveCard;
      if (canal) return where ? `Dig ${where} with ${card}?` : `Dig this canal with ${card}?`;
      if (chosen === 2) return where ? `Build ${where} with ${card}?` : `Build these two with ${card}?`;
      return places > 1
        ? (where ? `Build ${where} (${card}), or tap a second (1 beer).` : `Build it (${card}), or tap a second one: that takes 1 beer.`)
        : (where ? `Build ${where} with ${card}?` : `Build this railway with ${card}?`);
    }
    case 'develop': return card ? `Which old tiles leave? (${card})` : 'Which card do you give for it?';
    case 'sell': return chosen === 0 ? 'Tap a building with a yellow frame.' : card ? `Not sold yet: tap Sell (${card}), or add another.` : giveCard;
    case 'loan': return card ? `Borrow £30 with ${card}?` : 'Which card do you give for it?';
    case 'scout': return `Choose 3 cards for 2 jokers: ${chosen} of 3.`;
    case 'pass': return card ? `Do nothing with this action? (${card})` : 'Which card do you give for it?';
  }
  if (card) return places > 0 ? `Tap a green space, or pick an action. It costs ${card}.` : `Pick an action. ${card[0].toUpperCase()}${card.slice(1)} can build nothing now.`;
  const short = shortText(state, me);
  if (short) return `${short} Sell something, or take a loan.`;
  if (state.actionsTakenThisTurn > 0) {
    const next = state.turnOrder[state.activeTurnIdx + 1];
    const after = next ? `it is ${personOf(state.players.find((p) => p.id === next)!.name, false).whose} turn` : !isLastRound(state) ? 'the round is over' : canal ? 'the canals are counted' : 'the game is over';
    return `One more action, then ${after}.`;
  }
  const turn = shared ? '' : 'Your turn, ';
  return `${turn}${state.actionsAllowedThisTurn === 1 ? 'one action' : 'two actions'}: pick a card, then what to do.`;
}

function othersText(state: BrassState, meId: string | null): string {
  const acting = getActingPlayer(state);
  const who = acting.standIn ? `The computer (for ${acting.id === meId ? 'you' : acting.name})` : acting.ai ? `The computer ${acting.name}` : acting.name;
  if (state.debts) return `${who} has to sell a building to pay the interest.`;
  if (state.pendingGloucesterDevelop) return `${who} is choosing a gift from Gloucester.`;
  const next = state.turnOrder[state.activeTurnIdx + 1];
  const of = state.actionsAllowedThisTurn > 1 ? `, action ${state.actionsTakenThisTurn + 1} of ${state.actionsAllowedThisTurn}` : '';
  return `${who} is choosing${of}.${meId && next === meId ? ' You are next.' : ''}`;
}

/** "Max won with 76 points, you have 69." */
function overText({ players, winnerIds }: BrassState, meId: string | null): string {
  const winner = players.find((p) => p.id === winnerIds[0]) ?? players[0];
  const me = players.find((p) => p.id === meId);
  return winner.id === meId ? `You won with ${pointsText(winner.vp)}.` : `${winner.name} won with ${pointsText(winner.vp)}${me ? `, you have ${me.vp}` : ''}.`;
}

/** A line of the log for the one who reads it: "You built …", "Your brewery in Stone …". */
export function logText({ actorId, text, by }: LogEntry, { players }: BrassState, youId: string | null): string {
  const name = players.find((p) => p.id === (actorId ?? youId))?.name;
  // "First Rose, then Max." says "First you, then Max." to Rose.
  if (!actorId && name) return text.replace(/First .+$/, (order) => order.split(/(, then | and |, |\.$)/).map((part) => (part === name ? 'you' : part === `First ${name}` ? 'First you' : part)).join(''));
  if (!name || !text.startsWith(name)) return text;
  const rest = text.slice(name.length);
  const { name: Who, low, whose } = personOf(name, actorId === youId);
  if (rest.startsWith('’s ')) return `${whose[0].toUpperCase()}${whose.slice(1)} ${rest.slice(3)}`;
  return by === 'computer' ? `For ${low}, the computer${rest}` : `${Who}${rest}`;
}

/** The log as pieces of news, the newest first: every move with what it has caused. */
export function newsGroups(log: readonly LogEntry[]): LogEntry[][] {
  const groups: LogEntry[][] = [];
  let group: LogEntry[] = [];
  for (const entry of log) {
    group.unshift(entry);
    if (entry.more) continue;
    groups.push(group);
    group = [];
  }
  return groups;
}

/** More than this nobody reads. */
const MOST_NEWS = 16;

/** A move in the order that helps `youId` most: what it was, then what it did to you, then the rest. */
function told(group: readonly LogEntry[], youId: string | null): readonly LogEntry[] {
  const [first, ...rest] = group;
  return [first, ...rest.filter((entry) => entry.actorId === youId), ...rest.filter((entry) => entry.actorId !== youId)];
}

/**
 * What has happened since the last move of `meId`, the newest first. Right after that move, it is what the move
 * has brought. For somebody who only watches, it is what happened lately.
 */
export function newsFor(state: BrassState, meId: string | null, youId: string | null): string[] {
  const news: string[] = [];
  for (const group of newsGroups(state.log)) {
    const own = group[0].actorId === meId && group[0].tone === 'action' && !group[0].by;
    if (own && news.length > 0) break;
    news.push(told(group, youId).map((entry) => logText(entry, state, youId)).join(' '));
    if (own || news.length === MOST_NEWS) break;
  }
  return news;
}

/** "You get £4." For a device that several people share, everybody is named. */
function incomeNews(state: BrassState, youId: string | null): string {
  const end = state.lastRoundEnd;
  if (!end) return '';
  const row = end.rows.find((r) => r.playerId === youId);
  if (!row) {
    const rows = end.rows.filter((r) => r.income !== 0);
    return rows.length ? `${rows.map((r) => `${state.players.find((p) => p.id === r.playerId)?.name} ${r.income > 0 ? `gets £${r.income}` : `pays £${-r.income}`}`).join(', ')}.` : '';
  }
  if (row.sold.length) return `You owed £${-row.income} and had to sell your ${listNames(row.sold.map((s) => `${INDUSTRY_META[s.type].label.toLowerCase()} in ${cityName(s.locationId)}`))}.`;
  if (row.pointsLost) return `You could not pay your interest and lost ${pointsText(row.pointsLost)}.`;
  return row.income > 0 ? `You get £${row.income}.` : row.income < 0 ? `You pay £${-row.income} interest for your loans.` : '';
}

/** Who begins the new round, and why. */
function orderNews(state: BrassState, youId: string | null): string {
  const end = state.lastRoundEnd;
  const first = state.players.find((p) => p.id === state.turnOrder[0]);
  if (!end || !first) return '';
  const spent = (id: string) => end.rows.find((r) => r.playerId === id)?.spent ?? 0;
  const least = state.turnOrder.slice(1).every((id) => spent(id) > spent(first.id));
  const you = first.id === youId;
  return least ? (you ? 'You spent least, so you begin.' : `${first.name} spent least and begins.`) : you ? 'You begin.' : `${first.name} begins.`;
}

/** What to tell across the table when a round begins. `id` is new for each of them. */
export function roundMoment(state: BrassState, youId: string | null): { id: string; title: string; text: string } {
  const { era, round, maxRoundsPerEra, players, drawDeck } = state;
  const canal = era === 'canal';
  const id = `${era}-${round}`;
  if (round === 1 && canal) {
    const first = players.find((p) => p.id === state.turnOrder[0])!;
    return { id, title: 'The canals begin', text: `${first.id === youId ? 'You begin' : `${first.name} begins`}. In the first round everybody has one action, after that two.` };
  }
  const order = orderNews(state, youId);
  if (round === 1) return { id, title: 'The railways begin', text: `The canals and all level I buildings are gone, and everybody has 8 new cards. A railway costs £5 and 1 coal. ${order}` };
  const money = incomeNews(state, youId);
  if (round === maxRoundsPerEra) {
    return canal
      ? { id, title: 'Last round of the canals', text: `When it ends, all canals and all level I buildings leave the map. Level II and higher stay. ${money} ${order}`.trim() }
      : { id, title: 'The last round', text: `What has not turned over when it ends brings no points. ${money} ${order}`.trim() };
  }
  // The deck lasts for all but the last few rounds: from then on the hands get smaller.
  const cards = drawDeck.length === 0 && players.every((p) => p.hand.length === 8 - 2) ? ' There are no new cards any more: play the ones you hold.' : '';
  return { id, title: `Round ${round} of ${maxRoundsPerEra}`, text: `${money} ${order}${cards}`.trim() };
}

/** The pop-up after a big sale, and after the canals. */
export function sceneText(state: BrassState, event: BrassCutsceneEvent, youId: string | null): { kicker: string; title: string; text: string } {
  if (event.kind === 'era-scoring') {
    return { kicker: 'Halfway', title: 'The canals are counted', text: 'Now all canals and all level I buildings leave the map. Level II and higher stay, and are counted once more at the end.' };
  }
  const who = personOf(event.actorName ?? '', event.actorId === youId);
  if (event.kind === 'market-boom') return { kicker: 'Iron', title: `${who.name} got £${event.moneyGained ?? 0}!`, text: `The market needed iron, and bought it from the new iron works in ${event.locationName}.` };
  const sold = event.sold ?? (event.industryType ? [{ type: event.industryType, from: event.locationName, to: event.merchantName }] : []);
  const goods = (type: IndustryType) => INDUSTRY_META[type].goods;
  const ways = listNames(sold.map((s) => `${goods(s.type)} from ${s.from} to ${s.to}`));
  return {
    kicker: 'Sold',
    title: `${who.name} sold ${listNames([...new Set(sold.map((s) => goods(s.type)))])}!`,
    text: `${ways[0]?.toUpperCase() ?? ''}${ways.slice(1)}.${event.bonusText ? ` The merchant’s beer brought a gift: ${event.bonusText}.` : ''}`,
  };
}

/** How the final count is told. The rows add up to the points on the track. */
export function finalRows({ lastCanalScoring, lastRailScoring, players }: BrassState): CountRow[] {
  const canal = new Map((lastCanalScoring ?? []).map((e) => [e.playerId, e]));
  const rail = new Map((lastRailScoring ?? []).map((e) => [e.playerId, e]));
  const each = (of: (canal: EraScoringEntry | undefined, rail: EraScoringEntry | undefined) => number) =>
    Object.fromEntries(players.map((p) => [p.id, of(canal.get(p.id), rail.get(p.id))]));
  return [
    { label: 'Canals', note: 'Each canal, for the towns at its two ends', image: BRASS_ASSETS.tokens.canalBarge, points: each((c) => c?.linkVp ?? 0) },
    { label: 'Buildings halfway', note: 'All that had turned over when the canals ended', image: BRASS_ASSETS.industries.cotton, points: each((c) => c?.industryVp ?? 0) },
    { label: 'Gifts from merchants', note: 'For using their beer, less what unpaid interest has cost', image: BRASS_ASSETS.tokens.beer, points: each((c, r) => (c?.vpBefore ?? 0) + (r ? r.vpBefore - (c?.vpAfter ?? 0) : 0)) },
    { label: 'Railways', note: 'Each railway, for the towns at its two ends', image: BRASS_ASSETS.tokens.locomotive, points: each((_, r) => r?.linkVp ?? 0) },
    { label: 'Buildings at the end', note: 'All that have turned over by now', image: BRASS_ASSETS.industries.pottery, points: each((_, r) => r?.industryVp ?? 0) },
  ];
}

/** Why somebody won although another player has as many points. */
export function tieText({ players, winnerIds }: BrassState): string | undefined {
  const winner = players.find((p) => p.id === winnerIds[0]);
  const tied = players.filter((p) => p.vp === winner?.vp && p !== winner);
  if (!winner || tied.length === 0) return undefined;
  const income = getPlayerIncomeLevel(winner);
  if (tied.every((p) => getPlayerIncomeLevel(p) < income)) return 'A tie, and the higher income decides it';
  return tied.every((p) => getPlayerIncomeLevel(p) < income || p.money < winner.money) ? 'A tie in points and income, and more money decides it' : 'A tie in everything, and whoever moved earlier wins it';
}

/** "Cotton mill I in Stone". */
export const buildingIn = (type: IndustryType, level: number, locationId: string): string => `${tileTitle(type, level)} in ${cityName(locationId)}`;

/** Whose it is, for the one who reads it: "your", "Max’s". */
export const whoseText = (state: BrassState, ownerId: string, youId: string | null): string => personOf(state.players.find((p) => p.id === ownerId)?.name ?? '', ownerId === youId).whose;

/** What a price is made of. */
export function priceText({ tileDef, coalPlan, ironPlan }: BuildCheckResult): string {
  const parts = [`£${tileDef?.cost ?? 0} for the building`];
  const add = (what: string, market: number, cost: number, sources: readonly { locationId: string; count: number }[]) => {
    for (const { locationId, count } of sources) parts.push(`${count} ${what} from ${cityName(locationId)} for free`);
    if (market > 0) parts.push(`£${cost} for ${market} ${what} from the market`);
  };
  if (coalPlan) add('coal', coalPlan.marketCount, coalPlan.totalCost, coalPlan.mineSources);
  if (ironPlan) add('iron', ironPlan.marketCount, ironPlan.totalCost, ironPlan.worksSources);
  return `${listNames(parts)}.`;
}

export interface Fact { word: string; text: string }

/** What a building does, and what it brings when. */
export function buildingFacts({ era }: BrassState, player: PlayerState, def: IndustryTileDef): Fact[] {
  const { goods, sellable } = INDUSTRY_META[def.type];
  const rail = era === 'rail';
  const amount = def.type === 'brewery' && rail ? def.railEraResourceProduced ?? def.resourceProduced : def.resourceProduced;
  const { from, to } = incomeAfter(player, def.incomeSteps);
  return [
    ...(def.type === 'coal' ? [{ word: 'Gives', text: `${amount} coal to everybody who is linked to it. With a link to a merchant town, the market buys some at once.` }]
      : def.type === 'iron' ? [{ word: 'Gives', text: `${amount} iron to everybody. The market buys what it has room for, at once.` }]
      : def.type === 'brewery' ? [{ word: 'Gives', text: `${amount} beer, for selling${rail ? ' and for two railways at once' : ''}.` }] : []),
    { word: 'Turns over', text: sellable ? `when you sell its ${goods}. That ${def.beerToSell ? `takes ${def.beerToSell}` : 'needs no'} beer.` : `when the last ${goods} is gone.` },
    { word: 'Income', text: from === to ? `stays ${pounds(from)} a round.` : `goes from ${pounds(from)} to ${pounds(to)} a round when it turns over.` },
    {
      word: 'Points',
      text: rail ? `${def.vp} at the end, if it has turned over by then.`
        : def.level === 1 ? `${def.vp} when the canals end, if it has turned over by then. After that it leaves the map.`
        : `${def.vp} when the canals end and ${def.vp} again at the end of the game, if it has turned over by then.`,
    },
    ...(def.linkVp ? [{ word: 'Links', text: `Every ${rail ? 'railway' : 'canal'} to this town counts ${pointsText(def.linkVp)} more once it has turned over.` }] : []),
  ];
}

const GIFTS: Record<MerchantBonusKind, string> = {
  money: '£5', vp3: '3 points', vp4: '4 points', income2: 'a higher income', develop: 'one old tile out of your stock for free',
};
/** What the beer of a merchant town brings. */
export const giftText = (merchantId: string): string => GIFTS[LOCATION_BY_ID[merchantId]?.merchantBonus ?? 'money'];

/** "the merchant’s beer, which brings £5 as a gift, and 1 beer from your brewery in Stone, which turns over". */
export function beerText(state: BrassState, sources: readonly BeerSourceChoice[], youId: string | null): string {
  const parts: string[] = [];
  const breweries = new Map<string, number>();
  for (const source of sources) {
    if (source.kind === 'merchant') parts.push(`the merchant’s beer (gift: ${giftText(source.merchantId)})`);
    else {
      const key = `${source.locationId}:${source.slotIndex}`;
      breweries.set(key, (breweries.get(key) ?? 0) + 1);
    }
  }
  for (const [key, count] of breweries) {
    const [locationId, slot] = key.split(':');
    const tile = state.boardTiles[locationId]?.[Number(slot)];
    if (tile) parts.push(`${count} beer from ${whoseText(state, tile.ownerId, youId)} brewery in ${cityName(locationId)}${tile.resources === count ? ', which turns over' : ''}`);
  }
  return parts.length ? `with ${listNames(parts)}` : 'without any beer';
}

/** "Cotton from Stone to Warrington, with 1 beer from your brewery in Stafford." `brief` leaves the goods out. */
export function saleText(state: BrassState, { locationId, slotIndex, merchantId, beerSources }: SellTileSelection, youId: string | null, brief = false): string {
  const tile = state.boardTiles[locationId]?.[slotIndex];
  const goods = tile ? INDUSTRY_META[tile.type].goods : 'goods';
  const from = brief ? '' : `${goods[0].toUpperCase()}${goods.slice(1)} from `;
  return `${from}${cityName(locationId)} to ${cityName(merchantId)}, ${beerText(state, beerSources, youId)}.`;
}
