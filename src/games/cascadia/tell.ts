import type { CountRow } from '../../hub/finalCount';
import { personOf } from '../../hub/words';
import { ALL_ANIMALS, ALL_HABITATS, ANIMAL_META, CASCADIA_ASSETS, HABITAT_META } from './assets';
import { getScoringCard, HABITAT_TILES } from './data';
import { getLegalTokenCoords, sumPoints } from './engine';
import type { Animal, CascadiaEvent, CascadiaLogEntry, CascadiaScoringConfig, CascadiaState, Habitat, HabitatTileDef, PlayerScoreBreakdown, PointKind, Points } from './types';

/* The game in plain words. The phone, the laptop and the help all take their sentences from here. */

export const KINDS: readonly PointKind[] = [...ALL_ANIMALS, ...ALL_HABITATS, 'pinecone'];
export const isAnimal = (kind: PointKind): kind is Animal => kind in ANIMAL_META;
export const isLand = (kind: PointKind): kind is Habitat => kind in HABITAT_META;
export const kindLabel = (kind: PointKind): string => (isAnimal(kind) ? ANIMAL_META[kind].label : isLand(kind) ? HABITAT_META[kind].label : 'Pinecones');

const capital = (text: string): string => text[0].toUpperCase() + text.slice(1);
const list = (words: readonly string[], last: string): string => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} ${last} ${words[words.length - 1]}`);
const listOr = (words: readonly string[]): string => list(words, 'or');
const listAnd = (words: readonly string[]): string => list(words, 'and');

export const signed = (n: number): string => (n < 0 ? `−${-n}` : `+${n}`);
export const pointsWord = (n: number): string => (Math.abs(n) === 1 ? 'point' : 'points');

/** The goal cards of a match, and how to choose them. */
export const SCORING_MODES: readonly { id: CascadiaScoringConfig['mode']; label: string; text: string }[] = [
  { id: 'starterA', label: 'The usual goals', text: 'The first goal card of every animal. Right for a first game.' },
  { id: 'family', label: 'Family game', text: 'The easiest: all animals just want to be with their own kind.' },
  { id: 'randomABCD', label: 'Surprise goals', text: 'One of four goal cards for every animal, new in every game.' },
  { id: 'intermediate', label: 'Star goals', text: 'Special cards, for people who know the game well.' },
];

/** "Forest and river. A fox or a bear can live here." */
export function tileText({ edges, animals }: Pick<HabitatTileDef, 'edges' | 'animals'>): string {
  const lands = [...new Set(edges)].map((h) => HABITAT_META[h].label.toLowerCase());
  return `${capital(lands.join(' and '))}. ${capital(listOr(animals.map((a) => ANIMAL_META[a].a)))} can live here.`;
}

/** What a place would bring: "+3 points here: Forest +2, River +1". */
export function previewText(changes: Partial<Points>, animal: Animal | null, wish: string): string {
  const { pinecone, ...rest } = changes;
  const n = sumPoints(rest);
  const kinds = KINDS.filter((k) => k !== 'pinecone' && rest[k as Animal]);
  const cone = pinecone ? ' And you get a pinecone.' : '';
  if (kinds.length === 0) return cone ? 'No points here, but you get a pinecone.' : `No points here.${animal ? ` ${wish}` : ' Let the same lands touch.'}`;
  return `${signed(n)} ${pointsWord(n)} here: ${kinds.map((k) => `${kindLabel(k)} ${signed(rest[k as Animal]!)}`).join(', ')}.${cone}`;
}

/** Why a tap on this tile did nothing. */
export const wrongTileText = (animal: Animal): string => `${capital(ANIMAL_META[animal].a)} needs a free tile with ${ANIMAL_META[animal].a} on it.`;

export interface Table {
  state: CascadiaState;
  /** The seat of this device, or null for somebody who only watches. */
  meId: string | null;
  /** This player has to do something now, on this device. */
  mine: boolean;
  /** Several people play on this device, so nobody is simply "you". */
  shared?: boolean;
  /** Animals are being chosen for a swap. */
  swapping?: boolean;
  /** A place on the map is chosen. With a pinecone: a tile and an animal are. */
  chosen?: boolean;
  /** The final count has been told. */
  counted?: boolean;
}

/** Whose turn it is, and what this player does now. In one row on a small phone, unless a name is long. */
export function nowText({ state, meId, mine, shared, swapping, chosen, counted }: Table): string {
  const { players, activePlayerIndex, turnStep, draftedToken, natureDecoupleActive } = state;
  const active = players[activePlayerIndex];
  const animal = draftedToken ? ANIMAL_META[draftedToken].one : 'animal';
  if (state.phase === 'finished') return counted ? overText(state, shared ? null : meId) : 'Now the points are counted.';
  if (!mine) {
    if (shared && !active.isAi) return `Now it is ${personOf(active.name, false).whose} turn.`;
    const who = active.standIn ? `The computer (for ${active.id === meId ? 'you' : active.name})` : active.name;
    const next = players[activePlayerIndex + 1] ?? (state.round < state.totalRounds ? players[0] : null);
    const now = turnStep === 'draft' ? (next?.id === meId && next !== active ? `${who} is choosing. You are next.` : `${who} is choosing a pair.`)
      : turnStep === 'place-tile' ? `${who} took ${draftedToken ? ANIMAL_META[draftedToken].a : 'an animal'} and lays a tile.`
      : `${who} is placing the ${animal}.`;
    return meId === null ? `You are watching. ${now}` : now;
  }
  if (turnStep === 'draft') {
    if (natureDecoupleActive) return chosen ? 'Now tap “Take both”.' : 'Mix a pair (1 pinecone).';
    if (swapping) return chosen ? 'Now tap “Swap them”.' : 'Tap to swap (1 pinecone).';
    const last = state.round === state.totalRounds;
    return `${shared ? `${active.name}${last ? ', your last turn' : ''}` : last ? 'Your last turn' : 'Your turn'}: take a pair.`;
  }
  if (turnStep === 'place-tile') {
    if (!chosen) return 'Tap a space for the tile.';
    // A tile with a single land is the same from all sides.
    return new Set(handTile(state)?.edges).size === 1 ? 'Tap Place to lay it here.' : 'Turn it as you like, then Place.';
  }
  if (getLegalTokenCoords(active.board, draftedToken!).length === 0) return `No home for the ${animal}.`;
  return chosen ? 'Tap Place to move it in.' : `Tap a home for the ${animal}.`;
}

/** "Hank won with 85 points, you have 72." */
function overText({ players, scores, winners }: CascadiaState, meId: string | null): string {
  const total = (id: string) => scores?.find((s) => s.playerId === id)?.total ?? 0;
  const names = players.filter((p) => winners.includes(p.id)).map((p) => (p.id === meId ? 'you' : p.name)).sort((a, b) => Number(b === 'you') - Number(a === 'you'));
  const mine = meId && !winners.includes(meId) ? `, you have ${total(meId)}` : '';
  return players.length === 1 ? `You have ${total(players[0].id)} points.` : `${capital(listAnd(names))} won with ${total(winners[0])} points${mine}.`;
}

/** Under the result, for somebody who still looks at the lands while others wait for the next game. */
export const againText = (names: string[]): string => (names.length ? `${listAnd(names)} ${names.length > 1 ? 'want' : 'wants'} to play again.` : 'The game is over.');

/** "Hank found a home for a fox: +3 points." Lines without a player tell something that happened by itself. */
export function logText({ playerId, playerName, text, by }: CascadiaLogEntry, meId: string | null): string {
  const who = personOf(playerName, playerId === meId);
  return playerId === 'system' ? text : `${by === 'computer' ? `The computer (for ${who.low})` : who.name} ${text}`;
}

/** More than this nobody reads. */
const MOST_NEWS = 12;

/**
 * What has happened since the last move of `playerId`, the newest first. Right after that move, it is what the
 * move has brought. For somebody who only watches, it is what happened lately.
 */
export function newsFor(log: readonly CascadiaLogEntry[], playerId: string | null, meId: string | null): string[] {
  const news: CascadiaLogEntry[] = [];
  for (let i = log.length - 1; i >= 0 && news.length < MOST_NEWS; i--) {
    const own = log[i].playerId === playerId && !log[i].by;
    if (own && news.length > 0) break;
    news.push(log[i]);
    if (own) break;
  }
  return news.map((entry) => logText(entry, meId));
}

/** The pop-up after something special. In the last round there is no later turn to spend a pinecone in. */
export function sceneText(event: CascadiaEvent, who: string, lastRound: boolean): { kicker: string; title: string; text: string } {
  return event.kind === 'keystone'
    ? { kicker: 'A pinecone', title: `${who} got a pinecone!`, text: lastRound ? 'It is worth 1 point.' : 'It is good for a later turn: mix any tile with any animal, or swap animals. If you keep it, it is 1 point at the end.' }
    : { kicker: 'Four of a kind', title: `Four ${ANIMAL_META[event.animal].many} at once!`, text: 'All four went back into the bag, and four new animals came out.' };
}

/** The pictures for whatever is worth points. A land is a cut-out of one of its tiles. */
export const kindImage = (kind: PointKind): string => (isLand(kind) ? HABITAT_META[kind].image : CASCADIA_ASSETS.tokens[kind === 'pinecone' ? 'nature' : kind]);

/** What the biggest lands bring at the end, beside their tiles. */
export const landBonusText = (players: number): string => (
  players === 1 ? '2 more for every land with 7 tiles or more'
  : players === 2 ? '2 more for the bigger one of each land, 1 each if they are the same'
  : '3 more for the biggest one of each land, 1 for the second'
);

/** How the final count is told: the animals first, then the lands, the pinecones last. */
export function finalRows({ scores, players, scoringConfig: { cards } }: CascadiaState): CountRow[] {
  const each = (of: (score: PlayerScoreBreakdown) => number) => Object.fromEntries((scores ?? []).map((s) => [s.playerId, of(s)]));
  return [
    ...ALL_ANIMALS.map((a) => ({ label: ANIMAL_META[a].label, note: getScoringCard(a, cards[a]).wish, image: CASCADIA_ASSETS.tokens[a], points: each((s) => s.animals[a]) })),
    { label: 'Biggest lands', note: 'Each tile of the biggest forest, river and so on is 1 point.', image: '/assets/cascadia/starters/starter-4.webp', points: each((s) => s.habitatBaseTotal) },
    { label: 'Bonus for big lands', note: `${capital(landBonusText(players.length))}.`, image: HABITAT_META.forest.image, points: each((s) => s.habitatBonusTotal) },
    { label: 'Pinecones', note: 'Each one that is left is 1 point.', image: CASCADIA_ASSETS.tokens.nature, points: each((s) => s.natureTokens) },
  ];
}

/** Why somebody won although another player has as many points. */
export function tieText({ scores, winners }: CascadiaState): string | undefined {
  const best = Math.max(...(scores ?? []).map((s) => s.total));
  return (scores ?? []).filter((s) => s.total === best).length > winners.length ? 'A tie, and more pinecones decide it' : undefined;
}

export const handTile = (state: CascadiaState): HabitatTileDef | null => (state.draftedTileDefId === null ? null : HABITAT_TILES[state.draftedTileDefId]);
