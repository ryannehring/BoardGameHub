import { listNames } from '../../hub/words';
import { SPECIAL_BASE_NAMES, TERRAINS, TROOP_DEFS } from './data';
import { untilTold, type ToyScene } from './scenes';
import { canPlayerDraw, counted, getTopTile, getValidTargetBaseIds, hasNoTroops, isHqInReach, MAX_RACK_SIZE, rivalOf, SKIPPED } from './toyBattleEngine';
import type { BaseNodeDef, ToyBattleEvent, ToyBattleState, TroopTile } from './types';

/** Who reads a text: one of the two players ("you"), or null for the shared screen and for somebody who only watches. */
export type Reader = 0 | 1 | null;

const nameOf = (tile: TroopTile) => TROOP_DEFS[tile.kind].name;
/** "your", "Ben’s" */
const whose = (state: ToyBattleState, seat: 0 | 1, reader: Reader) => (seat === reader ? 'your' : `${state.players[seat].name}’s`);

/** What one event adds to a sentence that starts with the name of the player whose turn it was. */
function phrase(state: ToyBattleState, e: ToyBattleEvent, reader: Reader): string | null {
  const mine = e.by === reader;
  const rival = rivalOf(e.by);
  const theirs = (tile: TroopTile) => `${whose(state, tile.ownerIndex, reader)} ${nameOf(tile)}`;
  switch (e.kind) {
    case 'placed': {
      const also = e.extra ? 'also ' : '';
      if (state.players[rival].hqBaseIds.includes(e.baseId)) return `${also}walked into ${whose(state, rival, reader)} headquarters with ${nameOf(e.tile)}`;
      if (!e.covered) return `${also}placed ${nameOf(e.tile)}`;
      return e.covered.ownerIndex === e.by
        ? `${also}placed ${nameOf(e.tile)} on top of ${mine ? 'your' : 'their'} own ${nameOf(e.covered)}`
        : `${also}covered ${theirs(e.covered)} with ${nameOf(e.tile)}`;
    }
    case 'drew':
      return `drew ${counted(e.count, 'troop')}`;
    case 'shot':
      return `shot ${theirs(e.tile)} out of ${whose(state, e.tile.ownerIndex, reader)} hand`;
    case 'pinned':
      return `locked one of ${whose(state, rival, reader)} troops`;
    case 'knocked':
      return `knocked out ${theirs(e.tile)}`;
    case 'called':
      return `took ${nameOf(e.tile)} back into ${mine ? 'your' : 'their'} hand`;
    case 'revived':
      return `took ${nameOf(e.tile)} back from the lost troops`;
    case 'pushed':
      return `pushed ${theirs(e.tile)} ${e.covered ? `on top of ${theirs(e.covered)}` : 'one base further'}`;
    case 'medals':
      return e.owner === e.by ? `won ${counted(e.count, 'medal')}` : null;
    case 'skipped':
      return SKIPPED[e.what];
    case 'won':
      return null;
  }
}

/** Draws, medals of one player and locked troops come up once in a sentence, with their sum. */
function merged(events: readonly ToyBattleEvent[]): ToyBattleEvent[] {
  const out: ToyBattleEvent[] = [];
  for (const e of events) {
    const at = out.findIndex((o) =>
      (o.kind === 'pinned' && e.kind === 'pinned') ||
      (o.kind === 'drew' && e.kind === 'drew') ||
      (o.kind === 'medals' && e.kind === 'medals' && o.owner === e.owner));
    const same = out[at];
    if (!same) out.push(e);
    else if ((same.kind === 'drew' || same.kind === 'medals') && 'count' in e) out[at] = { ...same, count: same.count + e.count };
  }
  return out;
}

/** "Ben covered your Hook with XB-42 and shot your Kwak out of your hand." */
export function tell(state: ToyBattleState, happened: readonly ToyBattleEvent[], reader: Reader): string {
  const events = merged(happened);
  if (events.length === 0) return '';
  const phrases = events.flatMap((e) => phrase(state, e, reader) ?? []);
  const sentences = phrases.length ? [`${events[0].by === reader ? 'You' : state.players[events[0].by].name} ${listNames(phrases)}.`] : [];
  for (const e of events) {
    if (e.kind === 'medals' && e.owner !== e.by) sentences.push(`That gives ${e.owner === reader ? 'you' : state.players[e.owner].name} ${counted(e.count, 'medal')}.`);
  }
  return sentences.join(' ');
}

/** Everything in the latest turn, newest first: one sentence for each troop that was placed. */
export function latestTurn(state: ToyBattleState, reader: Reader): string[] {
  const told = (state.events ?? []).filter((e) => e.kind !== 'won');
  const steps: ToyBattleEvent[][] = [];
  for (const e of told.filter((x) => x.move === told[told.length - 1].move)) {
    if (e.kind === 'placed' || steps.length === 0) steps.push([e]);
    else steps[steps.length - 1].push(e);
  }
  return steps.map((step) => tell(state, step, reader)).reverse();
}

/** The latest turns, newest first, one text for each. */
export function latestTurns(state: ToyBattleState, reader: Reader, n: number): { move: number; text: string }[] {
  const events = (state.events ?? []).filter((e) => e.kind !== 'won');
  const moves = [...new Set(events.map((e) => e.move))].reverse().slice(0, n);
  return moves.map((move) => ({ move, text: tell(state, events.filter((e) => e.move === move), reader) }));
}

/** "3 of 7", or only "8" for somebody who has won more than it takes. */
export const medalsOf = (state: ToyBattleState, medals: number): string => (medals > state.medalGoal ? `${medals}` : `${medals} of ${state.medalGoal}`);

/** What a scene says. Each one is told to somebody who may see this kind of thing for the first time. */
export function sceneText(state: ToyBattleState, scene: ToyScene, reader: Reader): { kicker: string; title: string; text: string } {
  const name = (seat: 0 | 1) => (seat === reader ? 'You' : state.players[seat].name);
  const verb = (seat: 0 | 1, you: string, they: string) => (seat === reader ? you : they);
  const { by } = scene;
  const rival = rivalOf(by);
  const medals = (seat: 0 | 1) => `${name(seat)} ${verb(seat, 'have', 'has')} ${medalsOf(state, untilTold(state, scene.id).players[seat].medals)} medals now.`;
  switch (scene.kind) {
    case 'clash': {
      const [a, d] = [TROOP_DEFS[scene.tile.kind], TROOP_DEFS[scene.covered.kind]];
      const why = !a.badge ? 'Kwak covers everyone' : !d.badge ? 'Everyone covers Kwak' : `${a.badge} beats ${d.badge}`;
      return {
        kicker: 'Troop against troop',
        title: `${name(by)} ${verb(by, 'cover', 'covers')} ${whose(state, rival, reader)} ${d.name}`,
        text: `${why}, so the base is ${verb(by, 'yours', `${state.players[by].name}’s`)} now.${
          scene.medals ? ` With it ${verb(by, 'you hold', `${name(by)} holds`)} every base around ${counted(scene.medals, 'medal')}, and ${verb(by, 'win', 'wins')} ${scene.medals === 1 ? 'it' : 'them'}. ${medals(by)}` : ''
        }`,
      };
    }
    case 'shot':
      return {
        kicker: 'XB-42’s trick',
        title: `${capital(whose(state, by, reader))} XB-42 shoots ${whose(state, rival, reader)} ${nameOf(scene.tile)}`,
        text: `It was picked at random out of ${whose(state, rival, reader)} hand, and lies with the lost troops now.`,
      };
    case 'medals':
      return {
        kicker: 'Medals',
        title: `${name(scene.owner)} ${verb(scene.owner, 'win', 'wins')} ${counted(scene.medals, 'medal')}`,
        text: `${name(scene.owner)} ${verb(scene.owner, 'hold', 'holds')} every base around ${scene.medals === 1 ? 'it' : 'them'}. ${medals(scene.owner)}`,
      };
    case 'hq':
      return {
        kicker: 'Headquarters',
        title: `${capital(whose(state, by, reader))} ${scene.tile ? nameOf(scene.tile) : 'troop'} walks into ${whose(state, rival, reader)} headquarters`,
        text: 'The line reached it, and nobody closed the way.',
      };
    case 'stuck':
      return {
        kicker: 'The end',
        title: `${name(state.currentPlayerIndex)} can neither draw nor place a troop`,
        text: 'So the match ends here, and the medals decide.',
      };
  }
}

/** How many troops a draw brings now. */
export const drawCount = (state: ToyBattleState, seat: 0 | 1): number =>
  Math.min(2, state.players[seat].reserve.length, MAX_RACK_SIZE - state.players[seat].rack.length);

/**
 * Whose turn it is, and what this reader does now. `shared`: two people play on this device, so the one who has
 * to move is called by name.
 */
export function turnNow(state: ToyBattleState, reader: Reader, shared = false): string {
  const seat = state.currentPlayerIndex;
  const p = state.players[seat];
  const { pending } = state;
  const pushed = pending?.type === 'volcano_erupt_pick_dest' ? getTopTile(state, pending.enemyBaseId) : null;
  const first = state.turn === 1 && seat === state.startingPlayerIndex && !state.events?.length;
  if (seat !== reader) {
    const theirs = whose(state, rivalOf(seat), reader);
    const wait = reader === null ? '' : ' You wait.';
    switch (pending?.type) {
      case 'jumbo_discard':
        return `${p.name}’s Jumbo may knock out one of ${theirs} troops.${wait}`;
      case 'capn_extra_deploy':
        return `Cap’n brings a friend: ${p.name} may place 1 more troop.${wait}`;
      case 'castle_retreat':
        return `${p.name} may take one troop from the board back into their hand.${wait}`;
      case 'cemetery_revive':
        return `${p.name} may take back a lost troop.${wait}`;
      case 'volcano_erupt_pick_enemy':
        return `Volcano: ${p.name} may push one of ${theirs} troops.${wait}`;
      case 'volcano_erupt_pick_dest':
        return `Volcano: ${p.name} is pushing ${theirs} ${pushed ? nameOf(pushed) : 'troop'} to another base.${wait}`;
      default:
        return `${p.name} ${first ? 'goes first:' : 'is'} placing a troop${canPlayerDraw(state, seat) ? ` or drawing ${drawCount(state, seat)}` : ''}.${wait}`;
    }
  }
  switch (pending?.type) {
    case 'jumbo_discard':
      return 'Jumbo: pick a marked enemy beside him to knock it out, or skip.';
    case 'capn_extra_deploy':
      return 'Cap’n brings a friend: place 1 more troop, or skip.';
    case 'castle_retreat':
      return 'Watchtower: pick a marked troop to take it back into your hand, or skip.';
    case 'cemetery_revive':
      return 'Pumpkin: pick a lost troop to take it back into your hand, or skip.';
    case 'volcano_erupt_pick_enemy':
      return 'Volcano: pick a marked enemy to push it away, or skip.';
    case 'volcano_erupt_pick_dest':
      return `Volcano: pick the base that ${pushed ? nameOf(pushed) : 'it'} is pushed to.`;
  }
  const start = `${shared ? `${p.name}, ` : ''}${first ? 'you go first' : 'your turn'}: `;
  const draw = canPlayerDraw(state, seat) ? `draw ${drawCount(state, seat)} from your bag` : null;
  const canPlace = p.rack.some((tile) => getValidTargetBaseIds(state, seat, tile).length > 0);
  const what =
    p.rack.length === 0 ? `you have no troops. ${capital(draw ?? 'nothing is left')}`
    : !canPlace ? `none of your troops fits right now. ${capital(draw ?? 'nothing is left')}`
    : p.pinnedTileId ? `one troop is locked. Place another one${draw ? `, or draw ${drawCount(state, seat)}` : ''}`
    : `place one troop${draw ? `, or ${draw}` : ''}`;
  return `${capital(start)}${what}.`;
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** For somebody who taps a base: what it is, what is special about it, and who holds it. */
export function aboutBase(state: ToyBattleState, base: BaseNodeDef, reader: Reader): { title: string; rules: string[]; who: string | null } {
  const { hqOwner, special, allowedStrengths } = base;
  const title = hqOwner !== undefined ? `${capital(whose(state, hqOwner, reader))} headquarters`
    : base.specialTitle ?? (special ? SPECIAL_BASE_NAMES[special] : 'Base');
  const rules: string[] = [];
  if (hqOwner !== undefined) {
    rules.push(reader === null ? 'Whoever walks a troop in here wins the match.'
      : hqOwner === reader ? `If ${state.players[rivalOf(reader)].name} walks a troop in here, you lose the match.`
      : 'Walk a troop in here, and you win the match.');
  }
  if (special) {
    rules.push(!state.specialBasesEnabled ? 'Special bases do nothing in this match.'
      : base.specialRule ?? (allowedStrengths ? `Only troops with a ${allowedStrengths.join(', ').replace(/, (\d)$/, ' or $1')} get in here. Kwak has no number, so he stays out.` : TERRAINS[state.terrainId].specialRule));
  }
  const stack = state.baseStacks[base.id] ?? [];
  const top = getTopTile(state, base.id);
  const hook = !state.specialBasesEnabled || !allowedStrengths || allowedStrengths.includes(4);
  const who = top ? `${capital(whose(state, top.ownerIndex, reader))} ${nameOf(top)} holds this base.${stack.length > 1 ? ` ${stack.length} troops lie on top of each other here.` : ''}`
    : hqOwner !== undefined ? null
    : `Nobody is here. You can place a troop as soon as your line reaches this base.${hook ? ' Hook needs no line.' : ''}`;
  return { title, rules, who };
}

/** What this reader should not miss, or null. */
export function warning(state: ToyBattleState, reader: Reader): string | null {
  if (reader === null || state.winnerIndex !== null) return null;
  const rival = rivalOf(reader);
  const { name } = state.players[rival];
  if (state.currentPlayerIndex === reader) {
    const open = (!state.pending || state.pending.type === 'capn_extra_deploy') &&
      state.players[reader].rack.some((tile) => getValidTargetBaseIds(state, reader, tile).some((id) => state.players[rival].hqBaseIds.includes(id)));
    if (open) return `Your line reaches ${name}’s headquarters. Walk in and win!`;
    if (hasNoTroops(state, rival)) return `${name} has no troops left. The match ends after your turn: most medals win, and you win a tie.`;
    return isHqInReach(state, reader) ? `Careful: ${name} can walk into your headquarters next turn.` : null;
  }
  if (isHqInReach(state, reader)) return `${name} can walk into your headquarters now!`;
  return hasNoTroops(state, reader) ? `You have no troops left. The match ends after ${name}’s turn: most medals win, and ${name} wins a tie.` : null;
}

/** Whose bag is empty with only a troop or two left: the match may end soon because nobody can go on. */
export const almostOut = (state: ToyBattleState, seat: 0 | 1): boolean =>
  state.winnerIndex === null && state.players[seat].reserve.length === 0 && state.players[seat].rack.length <= 2;

export interface Outcome {
  title: string;
  reason: string;
}

/** Who won and why, for whoever reads it. */
export function outcome(state: ToyBattleState, reader: Reader): Outcome | null {
  const { winnerIndex: winner } = state;
  if (winner === null) return null;
  if (winner === 'draw') return { title: 'Nobody wins', reason: state.winReason ?? '' };
  const loser = rivalOf(winner);
  const won = state.players[winner];
  const lost = state.players[loser];
  const title = winner === reader ? 'You win!' : `${won.name} wins!`;
  const end = state.events?.[state.events.length - 1];
  if (end?.kind !== 'won') return { title, reason: state.winReason ?? '' };
  const stuck = state.currentPlayerIndex;
  const isStuck = `${stuck === reader ? 'You' : state.players[stuck].name} can neither draw nor place a troop, so the match ends.`;
  switch (end.how) {
    case 'hq':
      return { title, reason: `${winner === reader ? 'Your' : `${won.name}’s`} ${end.tile ? nameOf(end.tile) : 'troop'} took ${whose(state, loser, reader)} headquarters.` };
    case 'medals':
      return { title, reason: `${winner === reader ? 'You are' : `${won.name} is`} first to ${state.medalGoal} medals.` };
    case 'stuck':
      return { title, reason: `${isStuck} ${winner === reader ? 'You have' : `${won.name} has`} more medals: ${won.medals} to ${lost.medals}.` };
    case 'tie':
      return { title, reason: `${isStuck} ${reader === null ? 'Both' : 'You both'} have ${counted(won.medals, 'medal')}, and then whoever is stuck loses.` };
  }
}
