import { listNames, youFirst } from '../../hub/words';
import { BASIC_EVENTS, BASIC_LOCATIONS, EVERDELL_CARD_MAP, FOREST_LOC_MAP, SPECIAL_EVENT_MAP } from './data';
import { questionOf } from './choices';
import { canPlayCard, cardsWord, cityCardAt, handRoom, nameOf, placeBlocked, placesFor, pointsWord, workersAt } from './rules';
import type { EverdellLogEntry, EverdellPlayer, EverdellState, PlaceRef, Season } from './types';

/*
 * What the table says, in the words of whoever reads it: "you" for their own things, names for the others.
 */

const sentence = (text: string): string => `${text.charAt(0).toUpperCase()}${text.slice(1)}${/[.!?]$/.test(text) ? '' : '.'}`;

/** Puts the players into a log text, and its parts together. */
export const withNames = (state: EverdellState, text: string, meId: string | null): string =>
  listNames(text.split('|')).replace(/\{([^}']+)('s)?\}/g, (_, id: string, own?: string) =>
    id === meId ? (own ? 'your' : 'you') : `${state.players.find((p) => p.id === id)?.name ?? 'somebody'}${own ? '’s' : ''}`);

export function tell(state: EverdellState, entry: EverdellLogEntry, meId: string | null): string {
  const now = state.players.find((p) => p.id === entry.playerId);
  // Before somebody took the seat over, another name stood here.
  const who = !now ? '' : entry.playerId === meId && entry.playerName === now.name ? 'you ' : `${entry.playerName} `;
  return sentence(`${who}${withNames(state, entry.text, meId)}`);
}

/** All moves, the newest first. What somebody did step by step in one turn is one move, unless it gets too long. */
export function movesOf(state: EverdellState, longest: number): EverdellLogEntry[] {
  const moves: EverdellLogEntry[] = [];
  for (const entry of state.log) {
    const before = moves[moves.length - 1];
    const text = `${before?.text}|${entry.text}`;
    if (before && before.playerId === entry.playerId && before.playerName === entry.playerName && before.turn === entry.turn && entry.playerId !== 'system' && text.length <= longest) {
      moves[moves.length - 1] = { ...before, text, about: before.about ?? entry.about };
    } else moves.push(entry);
  }
  return moves.reverse();
}

/** Everything the others did since this player's last move, the newest first. Right after their own move: what came of it. */
export function newsMoves(state: EverdellState, meId: string | null): EverdellLogEntry[] {
  // Who has won is for the final count to tell.
  const moves = movesOf(state, 76).filter((e) => state.phase === 'playing' || e.playerId !== 'system');
  const own = moves.findIndex((e) => e.playerId === meId);
  return moves.slice(0, own < 0 ? 12 : Math.max(own, 1));
}

export function newsFor(state: EverdellState, meId: string | null): string[] {
  return newsMoves(state, meId).map((e) => tell(state, e, meId));
}

// --- Seasons -----------------------------------------------------------------

export const NEXT: Record<Season, { name: string; brings: string } | null> = {
  winter: { name: 'spring', brings: '1 more worker, and your green cards work again' },
  spring: { name: 'summer', brings: '1 more worker, and up to 2 cards from the Meadow' },
  summer: { name: 'autumn', brings: '2 more workers, your green cards work again, and the Journey opens' },
  autumn: null,
  finished: null,
};

// --- What is possible --------------------------------------------------------

/** The cards this player could play now, each one once. */
export function playableCards(state: EverdellState, me: EverdellPlayer): string[] {
  const cards = [
    ...me.hand.filter((_, i) => canPlayCard(state, me, 'hand', i).ok),
    ...state.meadow.flatMap((id, i) => (id && canPlayCard(state, me, 'meadow', i).ok ? [id] : [])),
  ];
  return [...new Set(cards)];
}

/** What somebody who finishes the year now would leave out. Null: nothing. */
export function stillPossible(state: EverdellState, me: EverdellPlayer): string | null {
  const cards = playableCards(state, me).map((id) => `the ${nameOf(id)}`);
  const more = [
    ...(me.availableWorkers ? [`send ${me.availableWorkers === 1 ? 'your last worker' : `${me.availableWorkers} workers`}`] : []),
    ...(cards.length ? [`play ${cards.length > 3 ? `${cards.slice(0, 2).join(', ')} or one of ${cards.length - 2} other cards` : cards.join(' or ')}`] : []),
  ];
  return more.length ? listNames(more) : null;
}

export const reachableEvents = (state: EverdellState, me: EverdellPlayer): PlaceRef[] =>
  placesFor(state, me.id).filter((p) => p.zone === 'event' && !placeBlocked(state, me, p));

// --- The line that is always in sight ----------------------------------------

/** Who has to act now, also in the middle of somebody's turn. */
export const actorOf = (state: EverdellState): EverdellPlayer | null =>
  state.phase !== 'playing' ? null
    : state.players.find((p) => p.id === state.pending?.playerId) ?? state.players[state.activePlayerIndex];

export function turnLine(state: EverdellState, me: EverdellPlayer | null): string {
  const actor = actorOf(state);
  if (!actor) return 'The game is over. Look at any city.';
  const question = state.pending && questionOf(state, state.pending);
  if (actor !== me) {
    const now = question
      ? `${actor.name} ${question.wait}${question.about && question.title ? ` (${question.title})` : ''}`
      : `${actor.name}’s turn: ${actor.availableWorkers ? 'a worker or a card' : `a card or ${actor.season === 'autumn' ? 'the end of the year' : 'a new season'}`}`;
    return me?.season === 'finished' ? `You are finished. ${now}` : now;
  }
  if (question) return `${question.title}: ${question.say}`;
  const cards = playableCards(state, me).length;
  if (me.availableWorkers > 0) return `Your turn: send a worker ${cards ? 'or play a card' : 'to a glowing place'}`;
  const next = NEXT[me.season];
  if (cards) return `Your turn: play a card, or ${next ? `start ${next.name}` : 'finish your year'}`;
  return next ? `All your workers are out: start ${next.name}` : 'You can do nothing more: finish your year';
}

/** The hand holds 8 cards. Null: all of them fit. */
export const tooManyCards = (me: EverdellPlayer, coming: number): string | null => {
  const room = handRoom(me);
  return coming <= room ? null
    : room ? `You would get ${cardsWord(coming)}, and your hand has room for only ${room}.` : `You would get ${cardsWord(coming)}, but your hand is full.`;
};

/** How many cards this one draws when it comes into play. */
export const drawsOf = (defId: string): number => ({ wanderer: 3, fairgrounds: 2, ruins: 2, teacher: 1 }[defId] ?? 0);

/** Which animals may move into this building for free, or which building lets this animal in. */
export function pairingOf(defId: string): string | null {
  const def = EVERDELL_CARD_MAP[defId];
  if (!def?.pairedWith?.length) return null;
  if (def.pairedWith[0] === '*') return 'Any one animal can move in here for free.';
  const names = def.pairedWith.map(nameOf);
  return def.kind === 'critter'
    ? `Free if you have ${/^[AEIO]/.test(names[0]) ? 'an' : 'a'} ${names[0]} where nobody has moved in yet.`
    : `The ${names.join(' or the ')} can move in here for free.`;
}

// --- Places ------------------------------------------------------------------

/** What a worker finds there, and for how many there is room. */
export function placeText(state: EverdellState, place: PlaceRef): string {
  const one = 'There is room for only one worker.';
  const all = 'There is room for everybody.';
  switch (place.zone) {
    case 'basic': {
      if (place.id === 'haven') return `Discard cards from your hand: every 2 cards bring you 1 resource of your choice. ${all}`;
      const loc = BASIC_LOCATIONS.find((l) => l.id === place.id)!;
      return `Brings you ${loc.label}. ${loc.shared ? all : one}`;
    }
    case 'forest': {
      const { name, text } = FOREST_LOC_MAP[place.id];
      return `${text ?? `Brings you ${name}.`} ${state.players.length === 4 ? 'There is room for 2 workers of different players.' : one}`;
    }
    case 'event': {
      const basic = BASIC_EVENTS.find((e) => e.id === place.id);
      if (basic) return `Needs ${basic.requires} in one city. Brings 3 points. Only one player can reach it.`;
      const event = SPECIAL_EVENT_MAP[place.id];
      return `Needs ${/^\d/.test(event.requires) ? event.requires : `the cards ${event.requires}`}. ${event.text} Only one player can reach it.`;
    }
    case 'journey': return `Discard ${cardsWord(Number(place.id))} from your hand, and get ${pointsWord(Number(place.id))} at the end. ${place.id === '2' ? all : one}`;
    case 'city': return EVERDELL_CARD_MAP[cityCardAt(state, place)?.card.defId ?? '']?.text ?? '';
  }
}

/** Who stands there, in words. */
export function whoIsThere(state: EverdellState, place: PlaceRef, meId: string | null): string | null {
  const all = workersAt(state, place);
  const ids = [...new Set(all)];
  if (!ids.length) return null;
  const names = youFirst(ids.map((id) => (id === meId ? 'You' : state.players.find((p) => p.id === id)?.name ?? 'Somebody')));
  const workers = all.length === 1 ? 'a worker' : ids.length === 1 ? `${all.length} workers` : 'workers';
  return `${listNames(names)} ${ids.length > 1 || names[0] === 'You' ? 'have' : 'has'} ${workers} here.`;
}

/** Why this player cannot send a worker there now. Null: they can. */
export function whyNotThere(state: EverdellState, me: EverdellPlayer | null, mine: boolean, place: PlaceRef): string | null {
  if (!me) return 'You are watching.';
  if (me.season === 'finished') return 'You are finished for this game.';
  const blocked = placeBlocked(state, me, place);
  if (blocked) return blocked;
  if (!mine) return actorOf(state) === me ? 'First answer the question that is open.' : `It is the turn of ${actorOf(state)?.name ?? 'somebody else'}.`;
  if (me.availableWorkers) return null;
  const next = NEXT[me.season];
  return `All your workers are out.${next ? ` They come home when you start ${next.name}.` : ''}`;
}
