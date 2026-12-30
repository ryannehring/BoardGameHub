import type { CountRow } from '../../hub/finalCount';
import { listNames, personOf } from '../../hub/words';
import { DRILLERS_ASSETS } from './assets';
import { CGE_RULES, getDrillerCardDef, MILESTONE_BY_ID, MINERAL_INFO, UPGRADE_COSTS } from './data';
import {
  amount, countOverflow, getActivePlayer, getAvailableBatteryTiles, getCargoCap, getDigTargets, getFloorPenalty, getFreeHoldLimit, getHoldFuelCost, getMineralSellPrice, oreList, wouldFillTrack,
} from './engine';
import type {
  BarrierTile, CardEffect, CorridorTile, DrillerCardDef, DrillerLogEntry, DrillerMoment, DrillerPlayer, DrillerScoreBreakdown, DrillersState, MineralType,
} from './types';

/* The game in plain words. The phone, the laptop and the rules all take their sentences from here. */

const capital = (text: string): string => text[0].toUpperCase() + text.slice(1);
const listOr = (words: readonly string[]): string => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} or ${words[words.length - 1]}`);
export const signed = (n: number): string => (n < 0 ? `−${-n}` : `+${n}`);
export const pieces = (n: number): string => `${amount(n, 'piece')} of ore`;

// ---- Cards ----

/** What a machine does. It stands beside the digger and works all the time. */
const ALWAYS: Record<NonNullable<CardEffect['passiveTag']>, string> = {
  'sell-bonus-1': 'Every piece of ore you sell brings 1 credit more.',
  'cheap-hold': 'At the end of your turn, you keep 1 more card for free.',
  'extra-drill-deep': 'On Floor 3 and deeper, your turn begins with 1 Drill.',
  'free-move-up': 'Once a turn, it takes you up one floor for free.',
  'surface-repair-free': 'Each time you stop on the Surface, you may remove 1 card for free.',
  'drone-fuel-1': 'Every drone you send brings you 1 fuel.',
};

/** What a card brings when it is played: ["2 Drills", "1 Move", "draw 1 card"]. */
function gainsOf({ effect }: DrillerCardDef): string[] {
  const { fuelGain, drills, moves, credits, draw, repair, remoteSell, rechargeDrone } = effect;
  return [
    ...(fuelGain ? [amount(fuelGain, 'fuel')] : []),
    ...(drills ? [amount(drills, 'Drill')] : []),
    ...(moves ? [amount(moves, 'Move')] : []),
    ...(credits ? [amount(credits, 'credit')] : []),
    ...(rechargeDrone ? ['1 drone back'] : []),
    ...(remoteSell ? ['sell 1 ore from the mine'] : []),
    ...(draw ? [`draw ${amount(draw, 'card')}`] : []),
    ...(repair ? [`remove ${amount(repair, 'card')}`] : []),
  ];
}

/** "2 Drills and 1 Move" */
export const playText = (def: DrillerCardDef): string => (def.effect.passiveTag ? ALWAYS[def.effect.passiveTag] : capital(listNames(gainsOf(def))));

/** "2 Drills, 1 Move": in the hand there is little room. A number stays with its word. */
export const shortText = (def: DrillerCardDef): string => (def.effect.passiveTag ? playText(def) : capital(gainsOf(def).join(', ')).replace(/(\d) /g, '$1\u00a0'));

/** What playing it costs: "2 fuel", "1 ore", or nothing. */
export const priceText = (def: DrillerCardDef): string | null => (def.effect.overflowMineralCost ? '1 ore' : def.fuelCost > 0 ? amount(def.fuelCost, 'fuel') : null);

/** A card can be burned as well as played, unless playing it is the same thing, only better. */
export const canBeBurned = (def: DrillerCardDef): boolean => def.burnFuel > 0 && priceText(def) !== null;

export function kindText({ kind, tier }: DrillerCardDef): string {
  if (kind === 'permanent') return 'A machine: it stays beside your digger and works all the time.';
  if (kind === 'damage') return 'Damage comes from Overdrive. It fills your hand and costs points.';
  return tier === 'none' ? 'One of the cards everybody starts with.' : `From the ${tier} shop. It goes on top of your deck.`;
}

// ---- What there is in the mine ----

/** What a tunnel or a barrier brings: ["2 points", "a battery", "1 credit"]. A robot digger only gets the points. */
export function tileGains(tile: CorridorTile | BarrierTile, robot = false): string[] {
  const { vp, hasBattery, bonusCredits, bonusFuel, bonusRepair, bonusDraw }: Partial<CorridorTile> & { vp: number } = tile;
  return [amount(vp, 'point'), ...(robot ? [] : [
    ...(hasBattery ? ['a battery'] : []),
    ...(bonusCredits ? [amount(bonusCredits, 'credit')] : []),
    ...(bonusFuel ? [amount(bonusFuel, 'fuel')] : []),
    ...(bonusRepair ? [`${amount(bonusRepair, 'card')} to remove`] : []),
    ...(bonusDraw ? [`${bonusDraw} new card${bonusDraw === 1 ? '' : 's'}`] : []),
  ])];
}

export type Target = { kind: 'ore'; floor: number; mineral: MineralType } | { kind: 'tunnel'; tile: CorridorTile } | { kind: 'barrier'; tile: BarrierTile };

/** What somebody reads who taps something in the mine that cannot be dug now: why not, and what it is. `digger` has the turn on this device. */
export function targetText(state: DrillersState, digger: DrillerPlayer | null, seller: DrillerPlayer, target: Target): string {
  const floor = target.kind === 'ore' ? target.floor : target.kind === 'tunnel' ? target.tile.floor : target.tile.floor - 1;
  const cost = target.kind === 'ore' ? 1 : target.tile.drillCost;
  const { drills } = state.pool;
  const why = !digger ? ''
    : digger.floor !== floor ? `Drive to Floor ${floor} first. `
    : target.kind === 'ore' && digger.cargo.length >= getCargoCap(digger) ? 'Your storage is full. '
    : drills < cost ? `You need ${amount(cost, 'Drill')}${drills > 0 ? ` and have ${drills}` : ''}. ` : '';
  if (target.kind === 'ore') return `${why}${capital(MINERAL_INFO[target.mineral].one)}: it sells for ${amount(getMineralSellPrice(seller, target.mineral), 'credit')} on the Surface.`;
  const gains = listNames(tileGains(target.tile));
  return target.kind === 'tunnel'
    ? `${why}${target.tile.name}: it brings ${gains}, and frees ${oreList(target.tile.spawnsMinerals)}.`
    : `${why}Behind it lies Floor ${target.tile.floor}. Breaking it brings ${gains}.`;
}

/** Why somebody cannot drive there right now. */
export function driveWhy({ floors }: DrillersState, digger: DrillerPlayer, way: 'up' | 'down'): string {
  const below = floors[digger.floor];
  if (way === 'down' && !below) return 'This is the deepest floor.';
  if (way === 'down' && !below.revealed) return `Floor ${below.level} is closed. You need ${amount(below.barrier!.drillCost, 'Drill')} to break through.`;
  return 'You need a Move. Play a card that brings one, or pay 3 fuel.';
}

// ---- The line on top ----

export interface Table {
  state: DrillersState;
  /** The seat of this device, or null for somebody who only watches. */
  meId: string | null;
  /** This player has to do something now, on this device. */
  mine: boolean;
  /** Several people play on this device, so nobody is simply "you". */
  shared?: boolean;
  /** The final count has been told. */
  counted?: boolean;
}

/** The match ends after this turn, for whoever is having it. */
export const isLastTurn = (state: DrillersState): boolean => state.endgameTriggeredBy !== null;

export const isLastRound = (state: DrillersState): boolean => state.endgameTriggeredBy !== null && !state.finished;

/** Why these Drills are of no use where the digger is, and what helps. */
function nothingToDig({ floors, pool: { drills } }: DrillersState, me: DrillerPlayer): [why: string, help: string] {
  const { minerals, corridors } = floors[me.floor - 1];
  const left = corridors.filter((c) => !c.excavated);
  if (minerals.length > 0 && left.length === 0) return ['Your storage is full.', 'Drive up to sell it, or send a drone.'];
  if (left.length === 0) return ['Nothing is left to dig on this floor.', 'Drive on.'];
  const least = Math.min(...left.map((c) => c.drillCost));
  return [`${minerals.length > 0 ? 'Your storage is full, and a' : 'A'} tunnel here needs ${least} Drills. You have ${drills}.`, 'Get more, or drive on.'];
}

function minePhase(state: DrillersState, me: DrillerPlayer): string {
  const { drills, moves, repairs, remoteSells } = state.pool;
  const { floor, fuel, cargo, hand } = me;
  const { ore, tunnels, barrier } = getDigTargets(state);
  const targets = [...(ore ? ['ore'] : []), ...(tunnels.length ? ['a tunnel'] : []), ...(barrier ? ['the barrier below'] : [])];
  if (targets.length) return `${amount(drills, 'Drill')}: tap ${listOr(targets)}.`;
  if (floor === 0 && cargo.length > 0) return 'You are back up with your ore. Tap “Sell & shop”.';
  const [why, help] = drills > 0 && floor > 0 ? nothingToDig(state, me) : [];
  if (moves > 0) return floor === 0 ? `${amount(moves, 'Move')}: tap Down to drive into the mine.` : why ? `${why} Tap Up or Down.` : `${amount(moves, 'Move')}: tap Up or Down.`;
  if (remoteSells > 0 && cargo.length > 0) return 'You may sell one piece of ore from down here.';
  if (repairs > 0) return 'Tap “Remove a card”. It leaves your deck for good.';
  const more = fuel >= CGE_RULES.defaultMoveFuelCost || hand.length > 0;
  if (!more) return floor === 0 ? 'No fuel and no cards left. Tap “Go shopping”.' : 'Nothing more to do. Tap “End turn”.';
  if (floor === 0) return `Get a Move ${hand.length ? 'from a card or ' : ''}for 3 fuel, and drive down.`;
  if (isLastTurn(state)) return `Get up if you can: Floor ${floor} costs ${amount(getFloorPenalty(state, floor), 'point')}.`;
  return why ? `${why} ${help}` : `Floor ${floor}: ${hand.length ? 'play a card, or ' : ''}pay fuel for a Drill or a Move.`;
}

/** Whether these credits are enough for anything. */
function canBuySomething({ basicShop, advancedShop }: DrillersState, me: DrillerPlayer): boolean {
  const costs = [
    ...basicShop.map((c) => getDrillerCardDef(c.defId).cost),
    ...(getAvailableBatteryTiles(me).length ? advancedShop.map((c) => getDrillerCardDef(c.defId).cost) : []),
    ...[me.fuelCapLevel, me.cargoCapLevel].flatMap((level) => UPGRADE_COSTS[level] ?? []),
  ];
  return costs.some((cost) => cost <= me.credits);
}

function shopPhase(state: DrillersState, me: DrillerPlayer): string {
  if (me.cargo.length > 0) return 'Sell your ore first. Then you can buy something.';
  if (canBuySomething(state, me)) {
    return isLastTurn(state) ? 'Your last chance to buy: cards and upgrades are points, too.' : `${amount(me.credits, 'credit')}: buy a card, or a bigger tank or storage.`;
  }
  return `${amount(me.credits, 'credit')}: too little to buy anything. Tap “Finish”.`;
}

function endPhase(state: DrillersState, me: DrillerPlayer): string {
  if (isLastTurn(state)) return 'That was your last turn. Tap “Finish”.';
  if (me.hand.length === 0) return 'Your hand is empty. Draw 3 new cards.';
  const free = getFreeHoldLimit(me);
  return `Tap the cards you want to keep: ${free} ${free === 1 ? 'is' : 'are'} free, each more costs 1 fuel.`;
}

/** Nothing has been done in this turn yet. */
const isFresh = ({ log, turn }: DrillersState, playerId: string): boolean => !log.some((e) => e.turn === turn && e.playerId === playerId && !e.by);

/** Whose turn it is, and what this player does now. */
export function nowText({ state, meId, mine, shared = false, counted = false }: Table): string {
  const { players, activePlayerIndex, phase } = state;
  const active = getActivePlayer(state);
  if (state.finished) return counted ? overText(state, shared ? null : meId) : 'That was the last turn. Now the points are counted.';
  if (mine) {
    const text = phase === 'operations' ? minePhase(state, active) : phase === 'surfacing' ? shopPhase(state, active) : endPhase(state, active);
    if (phase !== 'operations' || !isFresh(state, active.id)) return text;
    if (isLastTurn(state)) return `${shared ? `${active.name}, your` : 'Your'} last turn! ${active.floor === 0 ? 'Be back up here when it ends.' : `Get up: Floor ${active.floor} costs ${amount(getFloorPenalty(state, active.floor), 'point')} at the end.`}`;
    return `${shared ? `${active.name}, your` : 'Your'} turn! ${text}`;
  }
  if (shared && !active.isAI) return `Now it is ${personOf(active.name, false).whose} turn.`;
  const whose = active.standIn ? `The computer plays for ${active.id === meId ? 'you' : active.name}` : `${personOf(active.name, false).whose} turn`;
  const next = state.finalTurnsRemaining === 0 ? null : players[(activePlayerIndex + 1) % players.length];
  const what = active.isCorpBot ? ', by rules of its own'
    : phase === 'surfacing' ? ': selling and shopping'
    : phase === 'upkeep' ? ': choosing cards to keep'
    : active.floor === 0 ? ', on the Surface' : `, on Floor ${active.floor}`;
  return `${meId === null && !shared ? 'You are watching. ' : ''}${whose}${what}.${players.length > 2 && meId !== null && next?.id === meId ? ' You are next.' : ''}`;
}

/** "Harry won with 85 points, you have 72." */
function overText(state: DrillersState, meId: string | null): string {
  const winners = winnersOf(state);
  const total = (id: string) => state.scores.find((s) => s.playerId === id)?.totalVP ?? 0;
  const names = [...winners].sort((a, b) => Number(b === meId) - Number(a === meId)).map((id) => (id === meId ? 'you' : state.players.find((p) => p.id === id)?.name ?? ''));
  return `${capital(listNames(names))} won with ${total(winners[0])} points${meId !== null && !winners.includes(meId) ? `, you have ${total(meId)}` : ''}.`;
}

/** The golden button ends a part of the turn. Its name says what comes next. */
export function nextLabel(state: DrillersState, me: DrillerPlayer): string {
  if (state.phase === 'operations') return me.floor > 0 ? 'End turn' : me.cargo.length > 0 ? 'Sell & shop' : 'Go shopping';
  if (state.phase === 'surfacing' || isLastTurn(state)) return 'Finish';
  const cost = getHoldFuelCost(me, state.holdUids.length);
  return me.hand.length === 0 ? 'Draw 3 cards' : `Keep ${state.holdUids.length}, draw 3${cost > 0 ? ` (−${cost} fuel)` : ''}`;
}

/** There is nothing better to do than to tap it. */
export function nextIsDue(state: DrillersState, me: DrillerPlayer): boolean {
  if (state.phase === 'upkeep') return state.holdUids.length >= Math.min(getFreeHoldLimit(me), me.hand.length);
  if (state.phase === 'surfacing') return me.cargo.length === 0 && !canBuySomething(state, me);
  const { ore, tunnels, barrier } = getDigTargets(state);
  if (ore || tunnels.length > 0 || barrier) return false;
  return (me.floor === 0 && me.cargo.length > 0) || (state.pool.moves === 0 && me.fuel < CGE_RULES.defaultMoveFuelCost && me.hand.length === 0);
}

// ---- Questions before something that cannot be taken back ----

export interface Question { title: string; text: string; yes: string; no: string }

/** What this player would give away by ending this part of the turn now. */
export function endQuestion(state: DrillersState, me: DrillerPlayer): Question | null {
  const { phase, pool } = state;
  if (phase === 'surfacing' && me.cargo.length > 0) {
    return { title: 'Keep your ore?', text: 'You have not sold it yet. It takes up room in your storage.', yes: 'Keep it and finish', no: 'Go back' };
  }
  if (phase !== 'operations') return null;
  const { ore, tunnels, barrier } = getDigTargets(state);
  const canDig = ore || tunnels.length > 0 || barrier;
  if (me.floor > 0 && isLastTurn(state)) {
    const drillsNote = canDig ? ` You also still have ${amount(pool.drills, 'Drill')} that will not last.` : '';
    return { title: `Stay on Floor ${me.floor}?`, text: `This is your last turn, and staying down here costs ${amount(getFloorPenalty(state, me.floor), 'point')}.${drillsNote}`, yes: 'End my turn', no: 'Go back' };
  }
  if (canDig) {
    return { title: `You still have ${amount(pool.drills, 'Drill')}`, text: 'You can still dig something here. Drills do not last until your next turn.', yes: 'End my turn', no: 'Keep digging' };
  }
  if (me.floor === 0) {
    const canDrive = pool.moves > 0 || me.fuel >= CGE_RULES.defaultMoveFuelCost;
    if (me.cargo.length > 0 || pool.drove || !canDrive) return null;
    return { title: 'Not into the mine?', text: 'Points and ore are down there. After shopping, your turn is over.', yes: 'Go shopping', no: 'Go back' };
  }
  return pool.repairs > 0 ? { title: 'You may still remove a card', text: 'Without its old cards, your deck gets better. This chance ends with your turn.', yes: 'End my turn', no: 'Go back' } : null;
}

const LAST_ROUND = 'That starts the last round: this is your last turn, and everybody else gets one more.';

/** Digging something that fills the track. */
export const digQuestion = (state: DrillersState, me: DrillerPlayer, yes = 'Yes, dig'): Question | null => (wouldFillTrack(state, me, 1)
  ? { title: 'Fill your track?', text: `This takes the last free place on it. ${LAST_ROUND} Be on the Surface when it ends.`, yes, no: 'Not now' } : null);

/** Ore for which the market has no room goes on the track. */
export function sellQuestion(state: DrillersState, me: DrillerPlayer, ore: readonly MineralType[]): Question | null {
  const over = countOverflow(me, ore);
  if (!wouldFillTrack(state, me, over)) return null;
  return { title: 'Fill your track?', text: `The market has no room for ${over === 1 ? 'one piece' : `${over} pieces`}, so ${over === 1 ? 'it goes' : 'they go'} on your track. ${LAST_ROUND}`, yes: 'Yes, sell', no: 'Not now' };
}

// ---- What the others did ----

/** "Harry dug the Silver Seam: +2 points." */
export function logText({ playerId, playerName, text, by }: DrillerLogEntry, meId: string | null): string {
  // Matches from before the players had their ids in here
  if (!playerId) return playerName === 'The mine' ? text : `${playerName}: ${text}`;
  const who = personOf(playerName, playerId === meId);
  return `${by === 'computer' ? `The computer (for ${who.low})` : who.name} ${text}`;
}

/** A whole turn in one sentence: "Harry dug the Silver Seam, took 2 pieces of ore and is on Floor 1 now." `steps` has the newest first. */
function turnText(steps: readonly DrillerLogEntry[], meId: string | null): string {
  const moves = steps.filter((e) => e.playerId && e.by !== 'seat').reverse();
  const last = moves[moves.length - 1];
  if (!last) return '';
  const ore = `took ${pieces(moves.filter((e) => e.ore).length)}`;
  // "dug the Silver Seam and the Supply Cache": the same verb only once; milestones and endgame read separately.
  const did = new Map<string, Set<string>>();
  const milestones: number[] = [];
  let startedLastRound = false;
  for (const e of moves) {
    if (e.moment?.kind === 'milestone') {
      const def = MILESTONE_BY_ID[e.moment.milestoneId];
      if (def) milestones.push(def.progressThreshold);
      continue;
    }
    if (e.moment?.kind === 'last-round') {
      startedLastRound = true;
      continue;
    }
    if (!e.ore && !e.moment && !e.deal) continue;
    const [verb, ...what] = (e.ore ? ore : e.text.split(/[:.]/)[0]).split(' ');
    did.set(verb, (did.get(verb) ?? new Set()).add(what.join(' ')));
  }
  const you = last.playerId === meId && !last.by;
  const all = [...did].map(([verb, what]) => `${verb} ${listNames([...what])}`);
  if (milestones.length > 0) all.push(`${you ? 'were' : 'was'} first to ${listNames(milestones.map(String))} places on the track`);
  const here = `${you ? 'are' : 'is'} ${last.floor ? `on Floor ${last.floor}` : 'on the Surface'} now`;
  return logText({ ...last, text: `${listNames([...all, here])}.${startedLastRound ? ' That started the last round.' : ''}` }, meId);
}

/** More than this nobody reads. */
const MOST_NEWS = 12;

/**
 * What this player has missed, the newest first: the turn that is on step by step, and each one before it in one sentence.
 * As soon as they have done something themselves, it is what that has brought. For somebody who only watches, it is the last round.
 */
export function newsFor(state: DrillersState, playerId: string | null, meId: string | null): string[] {
  const { log, turn, players } = state;
  const now = log.filter((e) => e.turn === turn);
  const newest = now.find((e) => e.playerId);
  if (newest && newest.playerId === playerId && !newest.by) return [logText(newest, meId)];
  const news = now.map((e) => logText(e, meId));
  for (let t = turn - 1; t > turn - players.length && t > 0 && news.length < MOST_NEWS; t--) {
    const steps = log.filter((e) => e.turn === t);
    const own = steps.some((e) => e.playerId === playerId && !e.by);
    if (own && news.length > 0) break;
    news.push(turnText(steps, meId));
    if (own) break;
  }
  return news.filter(Boolean).slice(0, MOST_NEWS);
}

// ---- Big moments ----

export interface MomentWords { kicker: string; title: string; text: string }

/** `who` may be "You". */
export function momentText(moment: DrillerMoment, state: DrillersState, player: DrillerPlayer | undefined, meId: string | null): MomentWords {
  const who = personOf(player?.name ?? '', player !== undefined && player.id === meId);
  if (moment.kind === 'tunnel') {
    const tile = state.floors.flatMap((f) => f.corridors).find((c) => c.id === moment.tileId)!;
    return { kicker: 'A tunnel', title: `${who.name} dug the ${tile.name}!`, text: `${capital(listNames(tileGains(tile, player?.isCorpBot)))} for ${who.low}, and new ore on Floor ${tile.floor}.` };
  }
  if (moment.kind === 'barrier') {
    const floor = state.floors.find((f) => f.barrier?.id === moment.tileId)!;
    const tile = floor.barrier!;
    return {
      kicker: 'A new floor', title: `${who.name} broke through to Floor ${floor.level}!`,
      text: `${capital(listNames(tileGains(tile, player?.isCorpBot)))} for ${who.low}. Everybody can dig in the ${floor.name.replace(/^The /, '')} now.${tile.expandsAdvancedShop ? ' And the advanced shop shows 5 cards.' : ''}`,
    };
  }
  if (moment.kind === 'milestone') {
    const def = MILESTONE_BY_ID[moment.milestoneId];
    const others = state.players.some((p) => p.id !== player?.id && !p.isCorpBot);
    return {
      kicker: 'First!', title: `${who.name} filled ${def.progressThreshold} places first!`,
      text: `${capital(amount(def.vp, 'point'))} for ${who.low}.${others ? ` ${meId !== null && !who.me ? 'You get' : 'Everybody else gets'} ${amount(def.otherPlayersCredits, 'credit')}.` : ''}`,
    };
  }
  const why = moment.allDug ? 'All tunnels are dug.' : `${capital(who.whose)} track is full.`;
  return {
    kicker: 'The mine closes', title: 'The last round!',
    text: who.me ? `${why} This is your last turn: be on the Surface when it ends.` : `${why} Everybody else gets one more turn. Be on the Surface when yours ends, or you lose points.`,
  };
}

// ---- The end ----

/** Everybody who is just as good as the winner. A robot digger does not share. */
export function winnersOf({ scores, winnerId }: DrillersState): string[] {
  const won = scores.find((s) => s.playerId === winnerId);
  if (!won) return [];
  const same = (s: DrillerScoreBreakdown) => s.totalVP === won.totalVP && s.remainingCredits === won.remainingCredits && s.remainingFuel === won.remainingFuel;
  return won.isCorpBot ? [won.playerId] : scores.filter((s) => s === won || (!s.isCorpBot && same(s))).map((s) => s.playerId);
}

/** Why somebody won although another player has as many points. */
export function tieText(state: DrillersState): string | undefined {
  const { scores, winnerId } = state;
  const won = scores.find((s) => s.playerId === winnerId);
  const rival = scores.find((s) => won && s.totalVP === won.totalVP && !winnersOf(state).includes(s.playerId));
  if (!won || !rival) return undefined;
  return won.isCorpBot ? `A tie, and ${won.name} wins ties` : won.remainingCredits > rival.remainingCredits ? 'A tie, and more credits left decide it' : 'A tie, and more fuel left decides it';
}

/** Who has asked for another game, while this player still looks at the result. */
export const againText = (names: readonly string[]): string | null =>
  names.length === 0 ? null : `${listNames(names)} ${names.length === 1 ? 'wants' : 'want'} to play again.`;

/** How the final count is told. All the rows together are the final score. */
export function finalRows({ scores }: DrillersState): CountRow[] {
  const each = (of: (score: DrillerScoreBreakdown) => number) => Object.fromEntries(scores.map((s) => [s.playerId, of(s)]));
  const { cards, minerals, tokens } = DRILLERS_ASSETS;
  return [
    { label: 'Damage and old cards', note: 'Each Damage costs 2 points, most of the starting cards 1.', image: cards['card-damage'], points: each((s) => s.damagePenalty) },
    { label: 'Tunnels and barriers', note: 'Everything you dug. A used battery takes 2 points away.', image: cards['basic-hydraulic-drill'], points: each((s) => s.tilesVP) },
    { label: 'Ore', note: 'Silver and gold 1 point, sapphires 2, emeralds 3, rubies 4.', image: minerals.ruby, points: each((s) => s.cargoVP) },
    { label: 'First on the track', note: 'For filling 3, 5, 7 or 9 places before the others.', image: cards['adv-quantum-excavator'], points: each((s) => s.milestonesVP) },
    { label: 'New cards', note: 'Everything you bought in the shop.', image: cards['basic-cable-hoist'], points: each((s) => s.cardsVP) },
    { label: 'A better digger', note: 'A bigger tank and storage, and 1 point if you never changed the shop.', image: cards['start-torso'], points: each((s) => s.upgradesVP + s.shopRefreshVP) },
    { label: 'Credits', note: '1 point for every 5 that are left.', image: tokens.credit, points: each((s) => s.creditsVP) },
    { label: 'Still in the mine', note: 'Whoever did not make it up to the Surface loses points.', image: cards['basic-perm-cryo'], points: each((s) => s.strandedPenalty) },
  ];
}
