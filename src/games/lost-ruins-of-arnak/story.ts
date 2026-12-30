import { listNames, youFirst } from '../../hub/words';
import { IDOL_REWARD, SITE_TILES, TEMPLE_POINTS } from './data/board';
import { addBags, bagParts, guardianDef, pendingSummary, playerOnSite } from './engine/arnakEngine';
import { hasFreeAction } from './engine/hints';
import { actionsNow } from './engine/targets';
import { describeEffects, theCard } from './engine/words';
import type { ArnakCutsceneEvent, ArnakState, Effect, LogEntry, Pending, ResBag } from './types';

/* What happens at the table, told to somebody who does not know the game. `me` is their seat, or null. */

const nameOf = (state: ArnakState, player: number): string => (player < 0 ? 'The rival' : state.players[player]?.name ?? '');
const whoIs = (state: ArnakState, player: number, me: number | null): string => (player === me ? 'You' : nameOf(state, player));

/** What is told about this player without a turn of their own. */
const TO_YOU = [[' starts.', ' start.'], [' was away', ' were away'], [' came back', ' came back'], [' came in and goes on', ' came in and go on']];

/** Keep each action paired with its own gains so resources are never attributed to a different move. */
function tell(state: ArnakState, entries: LogEntry[], me: number | null, short = false): string {
  const { player, turn } = entries[0];
  // Matches saved before turns were counted tell every step in a sentence of its own.
  if (player === null || turn === undefined) {
    const text = entries.map((e) => e.text).join(' ');
    return me === null ? text : TO_YOU.reduce((t, [they, you]) => t.replace(nameOf(state, me) + they, `You${you}`), text);
  }
  const start = `${nameOf(state, player)} `;
  interface Step { act: string; count: number; bag: ResBag; drew: number; got: string[] }
  const steps: Step[] = [];
  const also: string[] = [];
  const ensure = (): Step => {
    if (!steps.length) steps.push({ act: '', count: 1, bag: {}, drew: 0, got: [] });
    return steps[steps.length - 1];
  };
  for (const e of entries) {
    const what = e.text.startsWith(start) ? e.text.slice(start.length).replace(/\.$/, '') : null;
    const cards = what?.match(/^drew (\d+) cards?$/);
    if (what === null) also.push(e.text);
    else if (e.gain) {
      const cur = ensure();
      cur.bag = addBags(cur.bag, e.gain);
    } else if (cards) {
      ensure().drew += Number(cards[1]);
    } else if (what.startsWith('got ') && !what.endsWith(' as an assistant')) {
      ensure().got.push(what.slice(4));
    } else {
      const act = short ? what.replace(/(up to row \d) for .*/, '$1') : what;
      const prev = steps[steps.length - 1];
      if (prev && prev.act === act) prev.count += 1;
      else steps.push({ act, count: 1, bag: {}, drew: 0, got: [] });
    }
  }
  const clauses = steps.flatMap((s) => {
    const gotItems = [...s.got, ...bagParts(s.bag)];
    const drewText = s.drew ? `drew ${s.drew} card${s.drew === 1 ? '' : 's'}` : '';
    const gotText = gotItems.length ? `got ${listNames(gotItems)}` : '';
    if (!s.act) return [drewText, gotText].filter(Boolean);
    const actText = s.count > 1 ? `${s.act} ${s.count === 2 ? 'twice' : `${s.count} times`}` : s.act;
    const extras = [drewText, gotText].filter(Boolean);
    if (!extras.length) return [actText];
    return steps.length === 1 ? [actText, ...extras] : [`${actText} (${extras.join(', ')})`];
  });
  return [...(clauses.length ? [`${whoIs(state, player, me)} ${listNames(clauses)}.`] : []), ...also].join(' ');
}

export interface Story { key: string; player: number | null; text: string; roundEnd?: true }

/** The latest turns, newest first, one line for each. */
export function turnStories(state: ArnakState, me: number | null, max: number, short = false): Story[] {
  const turns = new Map<string, LogEntry[]>();
  for (const e of state.log) {
    const key = e.turn === undefined ? `n${e.n}` : `${e.turn}:${e.player}`;
    turns.set(key, [...(turns.get(key) ?? []), e]);
  }
  return [...turns].slice(-max).reverse().map(([key, entries]) => ({ key, player: entries[0].player, text: tell(state, entries, me, short), roundEnd: entries[0].roundEnd }));
}

/** Everything since this player's last turn, newest first. Excludes the player's own in-progress turn. */
export function newsFor(state: ArnakState, me: number | null, short = false): string[] {
  const all = turnStories(state, me, 40, short);
  if (me === null) return all.slice(0, 8).map((s) => s.text);
  const from = !state.rivalTurn && state.turn.player === me && all[0]?.player === me ? 1 : 0;
  const mine = all.findIndex((s, i) => i >= from && s.player === me && !s.roundEnd);
  const end = mine < 0 ? all.length : mine;
  return all.slice(from, from ? end : Math.max(1, end)).map((s) => s.text);
}

/** Why nothing can be done while somebody else is at it. */
export function waitText(state: ArnakState, me: number | null): string {
  if (state.gameOver) return 'The five rounds are over.';
  if (state.rivalTurn) return 'The rival takes its turn.';
  if (me !== state.turn.player) return `It is ${nameOf(state, state.turn.player)}’s turn.`;
  return state.players[me].isAi ? 'The computer is playing for you.' : 'The table is being set up.';
}

/** What passing costs, told before it is done. */
export function passText(state: ArnakState, me: number): { title: string; lines: string[] } {
  const last = state.round >= 5;
  const beside = state.board.sites.flatMap((s) => (s.guardian && playerOnSite(s, me) ? guardianDef(s.guardian).name : []));
  return {
    title: last ? 'Pass, and be done?' : 'Pass for this round?',
    lines: [
      last
        ? 'This is the last round, so you get no more turns. The points are counted when everybody has passed.'
        : `You get no more turns in round ${state.round}. ${state.players[me].hand.length
          ? 'The cards in your hand stay there, and for the next round you draw back up to 5.'
          : 'For the next round you draw 5 new cards.'}`,
      ...(beside.length && !state.players[me].noGuardianFear
        ? [`The ${listNames(beside)} still ${beside.length > 1 ? 'stand' : 'stands'} beside you. When the round ends, that brings you ${beside.length > 1 ? `${beside.length} Fear cards` : 'a Fear card'} (minus 1 point${beside.length > 1 ? ' each' : ''}).`]
        : []),
    ],
  };
}

/** What a choice is about. Never names a card, a price or an option: those can come from a hidden hand or deck. */
export function choiceText(p: Pending): string {
  switch (p.type) {
    case 'arch':
    case 'freeDigL0':
      return 'sending an archaeologist to a site';
    case 'relocate':
      return 'moving an archaeologist';
    case 'moveGuardian':
      return 'moving a guardian';
    case 'overcome':
      return 'overcoming a guardian';
    case 'activate':
      return 'choosing a site to use';
    case 'buy':
      return p.free ? 'choosing a free card' : 'buying a cheaper card';
    case 'research':
      return 'moving up the research track';
    case 'selectCard':
      return p.purpose === 'exile'
        ? 'choosing a card to exile'
        : p.purpose === 'useUp'
        ? 'choosing a card to use up'
        : 'looking at new cards';
    case 'artifactEffect':
      return 'using an artifact';
    case 'researchBonusChoice':
    case 'lostTempleBonus':
      return 'choosing a bonus tile';
    case 'pickAssistant':
    case 'pickOwnAssistant':
    case 'rescueAssistant':
      return 'choosing an assistant';
    case 'payTravel':
      return 'paying the way';
    default:
      return 'choosing a reward';
  }
}

export const doing = (state: ArnakState): string =>
  state.pending ? choiceText(state.pending) : state.turn.mainDone ? 'finishing the turn' : 'choosing an action';

/** Who takes the next turn after the running one, if somebody is left in this round. */
function nextUp(state: ArnakState): number | null {
  const n = state.players.length;
  for (let k = 1; k < n; k++) {
    const i = (state.turn.player + k) % n;
    if (!state.players[i].passed) return i;
  }
  return null;
}

/** The line that is always in sight: whose turn it is, and what this player does now. */
export function nowLine(state: ArnakState, me: number | null, canAct: boolean): string {
  if (state.gameOver) return 'The match is over.';
  const last = state.round >= 5;
  if (canAct) {
    if (state.pending) return pendingSummary(state.pending);
    if (state.turn.mainDone) return hasFreeAction(state, state.turn.player)
      ? 'Action done. What still glows is free to use. Then tap End Turn.'
      : 'Action done. Tap End Turn.';
    const can = actionsNow(state);
    const what = can.length ? `${can.join(', ')}${can.length > 1 ? ',' : ''} or pass`
      : hasFreeAction(state, state.turn.player) ? 'use what glows, or pass' : 'nothing is left to do but pass';
    return `${last ? 'Last round, your turn' : 'Your turn'}: ${what}.`;
  }
  if (state.rivalTurn) return `${me !== null && state.players[me]?.passed ? 'You are done for this round. ' : ''}The rival expedition takes its turn.`;
  const now = `${nameOf(state, state.turn.player)} is ${doing(state)}.`;
  if (me === null) return now;
  if (me === state.turn.player) return state.players[me].isAi ? 'The computer is playing for you.' : 'You start. The table is being set up.';
  if (state.players[me].passed) return last
    ? `You are done. ${now} The points are counted when everybody has passed.`
    : `You are done for this round. ${now}`;
  return nextUp(state) === me ? `${now} You are next.` : now;
}

/** A new round, for the line across the table. */
export function roundText(state: ArnakState, me: number | null): { title: string; text: string } {
  const note = state.roundNote;
  const last = state.round >= 5;
  const title = last ? 'Last round!' : `Round ${state.round} of 5`;
  if (!note || note.round !== state.round) return { title, text: '' };
  const scared = youFirst([...new Set(note.fear.map((f) => whoIs(state, f.player, me)))]);
  const starter = state.rival ? 'The rival starts' : note.start === me ? 'You start' : `${nameOf(state, note.start ?? 0)} starts`;
  return {
    title,
    text: [
      scared.length ? `${listNames(scared)} stood beside a guardian and got Fear.` : '',
      note.gone.length ? `${listNames(note.gone.map(theCard)).replace(/^t/, 'T')} left the card row.` : '',
      `All archaeologists are back, and everybody draws up to 5 cards. ${starter}.`,
      last ? 'After this round the points are counted.' : '',
    ].filter(Boolean).join(' '),
  };
}

/** The big pictures: what was found, what it is worth, and what can happen next. */
export function sceneText(state: ArnakState, e: ArnakCutsceneEvent, me: number | null): { title: string; text: string } {
  const who = whoIs(state, e.player, me);
  const you = e.player === me;
  const guardian = e.guardianId ? guardianDef(e.guardianId) : null;
  if (e.kind === 'guardian_defeat') return {
    title: `${who} overcame the ${guardian?.name}`,
    text: `5 points${e.player < 0 ? '' : `, and a bonus to use once: ${guardian?.boonText.toLowerCase()}`}.`,
  };
  if (e.kind === 'temple') return { title: `${who} took a temple tile`, text: `It is worth ${e.templePoints} points.` };
  if (e.kind === 'lost_temple') {
    const place = e.place ?? 0;
    const next = TEMPLE_POINTS[place + 1];
    return {
      title: `${who} reached the Lost Temple`,
      text: `${place === 0 ? 'The first one there gets' : 'That is worth'} ${e.templePoints} points.${next ? ` Whoever comes next gets ${next}.` : ''}`,
    };
  }
  const idols = e.idols ?? [];
  const tile = SITE_TILES.find((t) => t.id === e.tile);
  const brings = (effects: readonly Effect[]) => describeEffects(effects).replace(/^gain /, '');
  const wake = guardian && `The ${guardian.name} woke up. ${e.player < 0
    ? 'It guards this site from now on.'
    : `Overcome it for 5 points. If ${you ? 'you are' : `${who} is`} still beside it when the round ends, ${you ? 'you get' : 'that gives'} a Fear card.`}`;
  return {
    title: `${who} discovered a site`,
    // The rival takes the idols, but never a reward.
    text: [
      !idols.length ? '' : e.player < 0 ? `It takes the idol${idols.length > 1 ? 's' : ''}.`
        : `Idol${idols.length > 1 ? 's' : ''}: 3 points${idols.length > 1 ? ' each' : ''}, and ${brings(IDOL_REWARD[idols[0]].effect)}.`,
      tile && e.player >= 0 ? `Site: ${brings(tile.effect)}.` : '',
      wake,
    ].filter(Boolean).join(' '),
  };
}
