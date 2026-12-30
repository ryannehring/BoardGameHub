import type { LobbyMember } from '../../hub/lanSync';
import { targetUnit } from './dice';
import {
  cardDef,
  leaderName,
  legalTargets,
  logText,
  orderLimit,
  SCENARIO_BY_ID,
  seatToAct,
  tell,
  unitById,
  UNIT_STATS,
  type HothPlayer,
  type HothState,
  type RollRecord,
  type Side,
  type TableNews,
} from './hothEngine';

/** Who reads a text: one of the two players ("you"), or null for the shared screen and for somebody who only watches. */
export type Reader = 0 | 1 | null;

export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const sideName = (side: Side) => (side === 'rebel' ? 'Rebellion' : 'Empire');
export const seatDetail = (player: HothPlayer) => `${sideName(player.side)}, ${leaderName(player.leader)}`;
export const sideOf = (reader: Reader): Side | null => (reader === null ? null : reader === 0 ? 'rebel' : 'empire');

/** The Empire of some missions has no number of medals to reach. */
export const winsByGoal = (player: HothPlayer) => player.medalGoal >= 99;
export const medalText = (player: HothPlayer) => (winsByGoal(player) ? `${player.medals}` : `${player.medals}/${player.medalGoal}`);

const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const nameOf = (state: HothState, seat: 0 | 1, reader: Reader) => (seat === reader ? 'You' : state.players[seat].name);
const whose = (state: HothState, seat: 0 | 1, reader: Reader) => (seat === reader ? 'your' : `${state.players[seat].name}’s`);
const other = (seat: 0 | 1): 0 | 1 => (seat === 0 ? 1 : 0);

/** The five steps of a turn, as the table shows them. */
export const TURN_STEPS = ['Card', 'Orders', 'Move', 'Fire', 'Draw'] as const;

export function turnStep(state: HothState): number {
  switch (state.phase) {
    case 'choose-section':
    case 'order':
      return 1;
    case 'move':
    case 'relocate':
      return 2;
    case 'battle':
    case 'strike':
    case 'reroll':
    case 'retreat':
      return 3;
    case 'draw':
    case 'pick-discard':
    case 'pick-recon':
      return 4;
    case 'deploy':
      // Snowspeeders come instead of a card, Snowtroopers at the end of the turn.
      return state.deploy?.kind === 'air' ? 0 : 4;
    case 'ridge-discard':
      return state.resumePhase ? turnStep({ ...state, phase: state.resumePhase, resumePhase: null }) : 0;
    default:
      return 0;
  }
}

export function tvPhase(state: HothState): string {
  switch (state.phase) {
    case 'over':
      return 'The battle is over';
    case 'order':
    case 'choose-section':
      return 'Gives orders';
    case 'move':
    case 'relocate':
      return 'Moves';
    case 'deploy':
      return 'Brings in units';
    case 'battle':
    case 'strike':
    case 'reroll':
      return 'Attacks';
    case 'retreat':
      return 'Falls back';
    case 'fleet':
      return 'Swaps cards';
    case 'draw':
    case 'pick-discard':
    case 'pick-recon':
      return 'Draws';
    case 'ridge-discard':
      return 'Gives a card away';
    default:
      return 'Chooses a card';
  }
}

export function seatStatus(state: HothState, player: HothPlayer): string {
  if (state.winner !== null) return state.players[state.winner].id === player.id ? 'Winner' : '';
  return state.players[seatToAct(state)].id === player.id ? tvPhase(state) : 'Waits';
}

/** What the table waits for. The TV and everybody who waits read it, so it never names a card that is still hidden. */
export function tableNow(state: HothState): { title: string; text: string } {
  const who = state.players[seatToAct(state)].name;
  const card = state.pendingCardId ? cardDef(state.pendingCardId) : null;
  if (state.winner !== null) {
    const end = outcome(state, null)!;
    return { title: end.title.replace(/!$/, ''), text: end.reason };
  }
  if (state.phase === 'over') return { title: 'The battle is over', text: state.winReason ?? '' };
  if (state.aim) return { title: `${who} uses a support card`, text: 'It needs one unit.' };
  if (state.breakthrough) return { title: `${who} cleared a hex`, text: 'The unit may move into it and fire once more.' };
  switch (state.phase) {
    case 'choose-section':
      return { title: `${who} plays ${card?.name ?? 'a card'}`, text: 'For which part of the map: left, center or right?' };
    case 'order':
      return {
        title: `${who} plays ${card?.name ?? 'a card'} and picks units`,
        text: `${state.orderedIds.length > 0 ? `${state.orderedIds.length} of up to` : 'Up to'} ${count(orderLimit(state), 'unit')} may act in this turn.`,
      };
    case 'move': {
      const left = state.units.filter((u) => state.orderedIds.includes(u.id) && !state.moved[u.id]).length;
      return { title: `${who} moves`, text: left > 0 ? `${count(left, 'unit')} can still move.` : 'Everybody has moved.' };
    }
    case 'relocate':
      return { title: `${who} may move again`, text: 'Units that fired may move 1 hex.' };
    case 'battle': {
      const armed = state.orderedIds.filter((id) => legalTargets(state, id).length > 0).length;
      return { title: `${who} attacks`, text: armed > 0 ? `${count(armed, 'unit')} can still fire.` : 'Nobody has a target any more.' };
    }
    case 'reroll':
      return { title: `${who} fires on ${state.lastRoll?.targetName ?? 'a unit'}`, text: `A support card lets ${who} roll dice again, once.` };
    case 'retreat': {
      const unit = unitById(state, state.shot?.targetId ?? '');
      return {
        title: `${who} has to fall back`,
        text: `${unit ? UNIT_STATS[unit.kind].name : 'The unit'}: ${count(state.shot?.steps ?? 1, 'hex', 'hexes')} back. ${who} chooses where.`,
      };
    }
    case 'strike': {
      const struck = state.strike?.card ?? state.pendingCardId;
      return {
        title: `${who} chooses a target`,
        text: `${struck ? cardDef(struck).name : 'The card'} can still strike ${count(state.strike?.targetsLeft ?? 1, 'enemy unit')}.`,
      };
    }
    case 'fleet':
      return { title: `${who} swaps cards`, text: 'Up to 3 cards go, and 1 more comes back.' };
    case 'draw':
      return { title: `${who} is about to draw`, text: 'Then the turn is over.' };
    case 'pick-discard':
      return { title: `${who} takes a card back`, text: 'Any 1 card from the discard pile.' };
    case 'pick-recon':
      return { title: `${who} drew 2 cards`, text: 'One of them stays, the other one goes.' };
    case 'deploy':
      return {
        title: `${who} brings in units`,
        text: state.deploy ? `${UNIT_STATS[state.deploy.unitKind].name}: ${state.deploy.remaining} still to come.` : '',
      };
    case 'ridge-discard':
      return { title: `${who} lost the ridge`, text: `${who} gives 1 card away.` };
    default:
      return { title: `${who} chooses a card`, text: 'It says which units may act in this turn.' };
  }
}

/** What the mission counts besides medals: the ion cannon, the reserve, units that come back. */
export function countdowns(state: HothState): string[] {
  const { ion } = SCENARIO_BY_ID[state.setup.scenarioId];
  const back = state.respawnNow + state.respawnNext;
  return [
    ion && state.structures.some((s) => s.kind === 'ion' && s.alive)
      && `The ion cannon is loaded ${state.ionCharge} of ${ion.need}. It loads by 1 in every Rebel turn. When it is full, the Rebellion can fire it instead of playing a card, for ${count(ion.medals, 'medal')}.`,
    state.airTokens > 0 && `The Snowspeeders of the reserve come in ${count(state.airTokens, 'Rebel turn')}.`,
    back > 0 && `${back === 1 ? 'A lost Snowtrooper unit comes' : `${back} lost Snowtrooper units come`} back at the end of ${state.respawnNow > 0 ? 'the next Empire turn' : 'a later Empire turn'}.`,
  ].filter((line): line is string => Boolean(line));
}

/** What has happened since this player’s last turn, newest first. The others see the latest steps. */
export function newsSince(state: HothState, reader: Reader): string[] {
  const steps = state.log.filter((line) => !line.text.endsWith('’s turn.'));
  const recent = reader === null ? steps.slice(-8) : steps.filter((line) => line.turn === undefined || line.turn >= state.turn - 1);
  return recent.map((line) => logText(state, line, sideOf(reader))).reverse();
}

/** "Max takes a medal: 2 of 4." */
function medalLine(state: HothState, seat: 0 | 1, medals: number, reader: Reader): string {
  const player = state.players[seat];
  const name = nameOf(state, seat, reader);
  return `${name} ${name === 'You' ? 'take' : 'takes'} ${medals === 1 ? 'a medal' : `${medals} medals`}${winsByGoal(player) ? '' : `: ${player.medals} of ${player.medalGoal}`}.`;
}

export interface NewsStory {
  kicker: string;
  title: string;
  text: string;
  /** All of it in one line, for whoever does not see the big card. */
  line: string;
}

/** The words on the big card that shows a card, the ion cannon or a pass. */
export function newsStory(state: HothState, news: TableNews, reader: Reader): NewsStory {
  const card = news.card ? cardDef(news.card) : null;
  const seat = news.side === 'rebel' ? 0 : 1;
  const who = nameOf(state, seat, reader);
  const said = tell(news.told, state.players, sideOf(reader));
  const plays = `${who} ${who === 'You' ? 'play' : 'plays'}`;
  const support = `${cap(whose(state, seat, reader))} support card`;
  switch (news.kind) {
    case 'card':
      return { kicker: plays, title: card?.name ?? '', text: card?.text ?? '', line: `${plays} ${card?.name ?? 'a card'}` };
    case 'support':
      return { kicker: support, title: card?.name ?? '', text: card?.text ?? '', line: `${support}: ${card?.name ?? ''}` };
    case 'swap':
      return { kicker: 'A new card', title: said, text: 'No unit stands where the old card says. So it goes, and the turn is over.', line: said };
    case 'pass':
      return { kicker: 'No card this time', title: said, text: '', line: said };
    case 'ion':
      return { kicker: 'The ion cannon', title: said, text: `${medalLine(state, seat, 1, reader)}${state.winner === seat ? ' That wins the battle!' : ''}`, line: said };
    case 'air':
      return { kicker: 'From the reserve', title: said, text: '', line: said };
  }
}

const seatOfRoll = (state: HothState, roll: RollRecord): 0 | 1 =>
  roll.side ? (roll.side === 'rebel' ? 0 : 1) : state.active;

export type StampTone = 'destroyed' | 'victory' | 'shield' | 'gold';

export interface RollStory {
  kicker: string;
  /** Known before the dice fall. */
  title: string;
  /** Only for after the dice. */
  text: string;
  stamp: { text: string; tone: StampTone } | null;
}

/** An attack in words. `state` is the table after the dice. */
export function rollStory(state: HothState, roll: RollRecord, reader: Reader): RollStory {
  const by = seatOfRoll(state, roll);
  const against = other(by);
  const kind = targetUnit(roll);
  const card = roll.card ? cardDef(roll.card) : null;
  const target = kind ? `${whose(state, against, reader)} ${roll.targetName}` : roll.targetName;
  const one = !roll.attackerName.endsWith('s');
  const title = card
    ? `${cap(whose(state, by, reader))} ${card.name} ${card.name.endsWith('s') ? 'strike' : 'strikes'} ${target}`
    : `${cap(whose(state, by, reader))} ${roll.attackerName} ${one ? 'fires' : 'fire'} on ${target}`;
  const kicker = card ? card.name : 'Attack';
  if (roll.open) return { kicker, title, text: '', stamp: null };

  const lines: string[] = [];
  let stamp: RollStory['stamp'];
  const lost = roll.lostToRetreat ?? 0;
  const thing = cap(kind === 'atat' ? 'the AT-AT' : kind ? 'the unit' : roll.targetName);
  if (!kind) {
    lines.push(roll.eliminated ? `${thing} is destroyed.` : `${thing} still stands.`);
    stamp = roll.eliminated ? { text: 'DESTROYED', tone: 'destroyed' } : { text: 'STILL STANDS', tone: 'shield' };
  } else if (roll.eliminated) {
    lines.push(
      kind === 'atat' ? 'A blast in the second roll: the AT-AT falls.'
        : roll.hits > 0 && lost === 0 ? `${count(roll.hits, 'hit')}: the unit is destroyed.`
        : roll.hits > 0 && lost > 0 ? `${count(roll.hits, 'hit')}, and there is no way back, so the unit loses its last ${lost > 1 ? `${lost} figures` : 'figure'}.`
        : `There is no way back, so the unit loses its last ${lost > 1 ? `${lost} figures` : 'figure'}.`
    );
    stamp = { text: kind === 'atat' ? 'IT FALLS' : 'DESTROYED', tone: 'destroyed' };
  } else {
    const gone = roll.hits + lost;
    if (roll.confirmFrom !== undefined) lines.push('No blast in the second roll: the armor holds.');
    else if (roll.hits > 0) lines.push(`${count(roll.hits, 'hit')}.`);
    if (lost > 0) lines.push(`There is no way back, so it loses ${count(lost, 'figure')}${roll.hits > 0 ? ' more' : ''}.`);
    if (gone > 0 && roll.after !== undefined) lines.push(`${count(roll.after, 'figure')} left.`);
    if (roll.retreats > 0) {
      const choosing = state.phase === 'retreat' && state.shot?.targetId === roll.targetId;
      const chooser = nameOf(state, against, reader);
      lines.push(`It goes back ${count(roll.retreats, 'hex', 'hexes')}.${choosing ? ` ${chooser} ${chooser === 'You' ? 'choose' : 'chooses'} where.` : ''}`);
    }
    if (lines.length === 0) lines.push(roll.faces.length > 0 ? 'No hit.' : 'Nothing happens.');
    stamp = gone > 0 ? { text: `−${count(gone, 'FIGURE')}`, tone: 'destroyed' }
      : roll.retreats > 0 ? { text: 'PUSHED BACK', tone: 'gold' }
      : { text: kind === 'atat' && roll.confirmFrom !== undefined ? 'ARMOR HOLDS' : 'NO HIT', tone: 'shield' };
  }
  if (roll.eliminated) {
    if (roll.medals) lines.push(medalLine(state, by, roll.medals, reader));
    else if (state.winner === null) lines.push('It brings no medal.');
    if (state.winner === by) lines.push('That wins the battle!');
  }
  return { kicker, title, text: lines.join(' '), stamp };
}

export interface MedalGroup {
  why: string;
  amount: number;
}

export interface Outcome {
  title: string;
  score: string;
  reason: string;
  /** What the medals of the two sides were for. */
  medals: [MedalGroup[], MedalGroup[]];
}

export function outcome(state: HothState, reader: Reader): Outcome | null {
  const { winner, players } = state;
  if (winner === null) return null;
  const loser = other(winner);
  const groups: Outcome['medals'] = [[], []];
  for (const line of state.medalLog ?? []) {
    const list = groups[line.side === 'rebel' ? 0 : 1];
    const same = list.find((group) => group.why === line.why);
    if (same) same.amount += line.amount;
    else list.push({ why: line.why, amount: line.amount });
  }
  return {
    title: winner === reader ? 'You win!' : `${players[winner].name} wins!`,
    score: `${count(players[winner].medals, 'medal')} to ${players[loser].medals}`,
    reason: state.winTold ? tell(state.winTold, players, sideOf(reader)) : state.winReason ?? '',
    medals: [groups[0].filter((g) => g.amount > 0), groups[1].filter((g) => g.amount > 0)],
  };
}

/** The players who need only one more medal. */
export const almostThere = (state: HothState): (0 | 1)[] =>
  ([0, 1] as const).filter((i) => !winsByGoal(state.players[i]) && state.players[i].medalGoal - state.players[i].medals === 1);

/**
 * Two people of a waiting room, the Rebellion first. Whoever tapped a side last has it, and the other one takes
 * what is left. Without any wish they sit down in the order they came. Works with a computer player in the list.
 */
export function sidesOf<T extends { member?: LobbyMember | null }>(people: readonly T[]): [T | undefined, T | undefined] {
  const wish = (person: T | undefined) => {
    const side = person?.member?.meta?.side;
    return side === 'rebel' || side === 'empire' ? { side, at: Number(person?.member?.meta?.sideAt) || 0 } : null;
  };
  const [a, b] = people;
  const [mine, theirs] = [wish(a), wish(b)];
  const first = mine && (!theirs || theirs.side !== mine.side || mine.at >= theirs.at) ? mine.side
    : theirs ? (theirs.side === 'rebel' ? 'empire' : 'rebel')
    : 'rebel';
  return first === 'rebel' ? [a, b] : [b, a];
}

/** Goes with a tap on a side, so that everybody knows which tap was the last one. */
export const nextWish = (members: readonly LobbyMember[]): string =>
  String(1 + Math.max(0, ...members.map((m) => Number(m.meta?.sideAt) || 0)));
