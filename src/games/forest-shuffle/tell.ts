import type { CountRow } from '../../hub/finalCount';
import { listNames, personOf, youFirst } from '../../hub/words';
import { cardOf, faceOf } from './data';
import { ANOTHER_TURN, HAND_LIMIT, WITH_BONUS, activePlayer, choiceNow, freeWord, nCards, withArticle } from './engine';
import { scoreForest, type ScoreKind } from './scoring';
import type { CardFace, CardSlot, ChoiceStep, DrawsOn, FaceKey, ForestLogEntry, ForestShuffleState, ForestStep, TreeSymbol } from './types';

/* The game in plain words. The phone, the laptop and the help all take their sentences from here. */

export const capital = (text: string): string => text[0].toUpperCase() + text.slice(1);
export const pointsWord = (n: number): string => (Math.abs(n) === 1 ? 'point' : 'points');
export const signed = (n: number): string => (n < 0 ? `−${-n}` : `+${n}`);

// What a card does -------------------------------------------------------------

/** Told to whoever plays the card: "draw 1 card". */
export function stepText(step: ForestStep): string {
  switch (step.kind) {
    case 'flip': return 'turn over a card for the clearing';
    case 'draw': return `draw ${nCards(step.n)}`;
    case 'draw-per': return `draw 1 card for each of your ${step.per === 'Hare' ? 'hares' : 'deer'}`;
    case 'another-turn': return `take another turn${step.withBat ? ' if you have a bat' : ''}`;
    case 'bats-to-hand': return 'take all the bats from the clearing into your hand';
    case 'clearing-to-cave': return `put all the ${step.tags ? 'plants, shrubs and trees' : 'cards'} from the clearing into your cave`;
    case 'empty-clearing': return 'empty the clearing: its cards leave the game';
    case 'tuck-hand-to-cave': return 'put as many cards as you like from your hand into your cave, and draw a new one for each';
    case 'take-clearing-to-hand': return 'take a card from the clearing into your hand';
    case 'take-clearing-to-cave': return `put ${nCards(step.remaining)} from the clearing into your cave`;
    case 'free-play': return step.remaining > 9 ? `play as many ${freeWord(step)}s from your hand as you like, for free` : `play ${withArticle(freeWord(step))} from your hand for free`;
    case 'play-saplings': return 'plant as many cards from your hand as you like, as saplings';
    case 'mole-play': return 'play more cards right away, as many as you can pay for';
  }
}

export const stepsText = (steps: readonly ForestStep[]): string => steps.map(stepText).join(', and ');

const WHENEVER: Readonly<Record<DrawsOn, string>> = {
  Tree: 'plant a tree or a sapling', Paw: 'play a pawed animal', Alps: 'play a card from the Alps', Plant: 'play a plant',
  Bat: 'play a bat', Butterfly: 'play a butterfly', top: 'play a card on top of a tree', bottom: 'play a card under a tree',
};

/** What happens when somebody plays it, or from then on. */
export function effectText({ name, tags, effect, drawsOn }: CardFace): string | null {
  if (effect) return `${capital(stepsText(effect))}.`;
  if (!drawsOn) return null;
  return `${tags.includes('Mushroom') && name !== 'Black Trumpet' ? 'From your next turn on' : 'From now on'}, you draw 1 card whenever you ${WHENEVER[drawsOn]}.`;
}

export const leavesText = (n: number, leaf: TreeSymbol): string => `${n} ${leaf} ${n === 1 ? 'leaf' : 'leaves'}`;

/** Where a half lives. */
export const PLACES: Readonly<Record<CardSlot, string>> = { top: 'on top of a tree', bottom: 'under a tree', left: 'to the left of a tree', right: 'to the right of a tree' };

/** What is special about its place. */
export const homeText = ({ tags, note }: CardFace): string | null =>
  tags.includes('Shrub') ? 'It is no tree, but cards can live around it in the same way.' : tags.includes('Tree') ? 'Other cards can live around it, one on each side.' : note ?? null;

// What is happening -------------------------------------------------------------

/** What this player is about to do, before anybody else can see it. */
export interface Draft {
  play: { id: string; face: FaceKey; free: boolean } | null;
  /** How many cards are marked, mostly to pay with. */
  marked: number;
}

export interface TableView {
  state: ForestShuffleState;
  /** The seat of this device, or null for somebody who only watches. */
  meId: string | null;
  /** This player has to do something now, on this device. */
  mine: boolean;
  /** Several people play on this device, so nobody is simply "you". */
  shared?: boolean;
  /** The final count has been told. */
  counted?: boolean;
  draft?: Draft;
}

function stepNow(step: ChoiceStep, state: ForestShuffleState): string {
  switch (step.kind) {
    case 'free-play': return step.remaining > 9 ? (step.used ? 'another bat for free, or stop here.' : 'play as many bats as you like, for free.') : `play ${withArticle(freeWord(step))} for free.`;
    case 'take-clearing-to-hand': return 'take a card from the clearing.';
    case 'take-clearing-to-cave': return `put ${nCards(Math.min(step.remaining, state.clearing.length))} from the clearing into your cave.`;
    case 'tuck-hand-to-cave': return 'which cards go into your cave? You draw as many.';
    case 'play-saplings': return 'which cards do you plant as saplings?';
    case 'mole-play': return step.used ? 'play one more card, or stop here.' : 'play more cards, as many as you can pay for.';
  }
}

function myNow({ state, shared, draft }: TableView): string {
  const me = activePlayer(state);
  if (draft?.play) {
    const { name, cost } = faceOf(draft.play.id, draft.play.face)!;
    const left = draft.play.free ? 0 : cost - draft.marked;
    if (left > 0) return draft.marked === 0 ? `Pay ${nCards(left)} for the ${name}.` : `Pay ${left} more for the ${name}.`;
    return draft.play.face === 'whole' ? `Paid. Now plant the ${name}.` : `Now choose a tree for the ${name}.`;
  }
  const step = choiceNow(state);
  if (step) return `${step.from ?? 'Your card'}: ${stepNow(step, state)}`;
  if (state.drawsThisTurn > 0) return 'Now take your second card.';
  const room = HAND_LIMIT - me.hand.length;
  const who = shared ? `${me.name}${state.again ? ', another turn' : ''}` : state.again ? 'Another turn' : 'Your turn';
  if (room === 0) return `${who}: your hand is full, so play a card.`;
  const taking = room === 1 ? 'take a card' : 'take two cards';
  return `${who}: ${taking}${me.hand.length > 0 ? ', or play one' : ''}.`;
}

/** Whose turn it is, and what this player does now. */
export function nowText(view: TableView): string {
  const { state, meId, mine, shared, counted } = view;
  if (state.phase === 'finished') return counted ? overText(state, shared ? null : meId) : 'The third winter card came up. Now the points are counted.';
  if (mine) return myNow(view);
  const active = activePlayer(state);
  if (shared && !active.isAi) return `Now it is ${personOf(active.name, false).whose} turn.`;
  const step = choiceNow(state);
  const who = active.standIn ? 'The computer' : active.name;
  const owner = !active.standIn ? '' : active.id === meId ? ' for you' : ` for ${active.name}`;
  const next = state.players[(state.activePlayerIndex + 1) % state.players.length];
  const now = step?.from ? `${who} uses the ${step.from}${owner}.`
    : state.drawsThisTurn > 0 ? `${who} takes a second card${owner}.`
    : state.again ? `${who} has another turn${owner}.`
    : `${who} is playing${owner}.${state.players.length > 2 && next.id === meId ? ' You are next.' : ''}`;
  return meId === null ? `You are watching. ${now}` : now;
}

const totalsOf = (state: ForestShuffleState) => new Map(scoreForest(state).map((s) => [s.playerId, s.total]));

/** "Hank won with 85 points, you have 72." */
function overText(state: ForestShuffleState, meId: string | null): string {
  const { players, winners } = state;
  const totals = totalsOf(state);
  const names = youFirst(players.filter((p) => winners.includes(p.id)).map((p) => (p.id === meId ? 'You' : p.name)));
  const mine = meId && !winners.includes(meId) ? `, you have ${totals.get(meId)}` : '';
  return `${listNames(names)} won with ${totals.get(winners[0])} points${mine}.`;
}

/** What the button for the marked cards says. */
export function markedText(step: ChoiceStep, n: number): string {
  if (n === 0) return step.kind === 'take-clearing-to-hand' ? 'Mark a card first' : 'Mark cards first';
  if (step.kind === 'take-clearing-to-hand') return 'Take it';
  if (step.kind === 'play-saplings') return `Plant ${n === 1 ? '1 sapling' : `${n} saplings`}`;
  return step.kind === 'tuck-hand-to-cave' ? `Put ${n} away, draw ${n}` : `Put ${n} into the cave`;
}

// What has happened -------------------------------------------------------------

/** "Hank planted an Oak." Lines without a player tell something that happened by itself. */
export const logText = ({ playerId, playerName, text }: ForestLogEntry, meId: string | null): string => {
  const line = playerId === 'system' ? text : `${personOf(playerName, playerId === meId).name} ${text}`;
  return /[.!?]$/.test(line) ? line : `${line}.`;
};

/** A new card in the clearing is seen there. In a list of moves it would only be in the way. */
export const isFlip = (entry: ForestLogEntry): boolean => entry.playerId === 'system' && entry.cards !== undefined;

/** The log in moves: a card that somebody played, or the cards they took, together with what came of it. System entries are excluded so counts match player moves. */
function movesOf(log: readonly ForestLogEntry[]): ForestLogEntry[][] {
  const moves: ForestLogEntry[][] = [];
  for (const entry of log) {
    if (entry.playerId === 'system') continue;
    const move = moves[moves.length - 1];
    const goesOn = move && !entry.face && entry.playerId === move[0].playerId && entry.turn === move[0].turn && move[move.length - 1].text !== ANOTHER_TURN;
    if (goesOn) move.push(entry);
    else moves.push([entry]);
  }
  return moves;
}

/** "an Oak", "a Wolf", "2 Beech cards". */
const countEach = (cards: readonly string[]): string[] => [...new Set(cards)].map((card) => {
  const n = cards.filter((other) => other === card).length;
  return n === 1 ? card : `${n} ${card.replace(/^an? | card$/g, '')} cards`;
});

const WITH_CARDS = /^(took|put) (.+) (from the clearing|into the cave)$/;

/** Cards that were taken or put away one after the other are told together: "took an Oak and a Wolf from the clearing". */
function inOneSentence(texts: readonly string[]): string {
  const deeds: { did: string; cards: string[]; where: string }[] = [];
  for (const text of texts) {
    const [, did, card, where] = WITH_CARDS.exec(text) ?? ['', text, '', ''];
    const last = deeds[deeds.length - 1];
    if (card && last?.did === did && last.where === where) last.cards.push(card);
    else deeds.push({ did, cards: card ? [card] : [], where });
  }
  return listNames(deeds.map(({ did, cards, where }) => [did, listNames(countEach(cards)), where].filter(Boolean).join(' '))).replace(/^drew a card and drew a second card$/, 'drew two cards');
}

/** "Hank planted a Beech and drew 1 card." */
function moveText(move: readonly ForestLogEntry[], meId: string | null): string {
  const [first] = move;
  // The card has just been named, so what comes of it does not name it again.
  const card = first.face && `the ${faceOf(first.cards![0], first.face)!.name}`;
  const texts = move.flatMap(({ text }) => {
    const clean = text.replace(/\.$/, '');
    return clean.endsWith(WITH_BONUS) ? [clean.slice(0, -WITH_BONUS.length), 'got its bonus']
      : [card ? clean.replace(` thanks to ${card}`, '').replace(`could not use ${card}`, 'could not use it') : clean];
  });
  return logText({ ...first, text: inOneSentence(texts) }, meId);
}

/** More than this nobody reads. */
const MOST_NEWS = 24;

/**
 * What the others have done since the last move of `meId`, the newest first. Right after a move of their own,
 * it is what came of that.
 */
export function newsFor(log: readonly ForestLogEntry[], meId: string | null, youId: string | null = meId): string[] {
  const moves = movesOf(log);
  const news: string[] = [];
  for (let i = moves.length - 1; i >= 0 && news.length < MOST_NEWS; i--) {
    const own = moves[i][0].playerId === meId;
    if (!own || news.length === 0) news.push(moveText(moves[i], youId));
    if (own) break;
  }
  return news;
}

/** Another turn, or a clearing that was emptied: the last one of these, for everybody to see. */
export function bigNews(log: readonly ForestLogEntry[], meId: string | null): { id: number; title: string; text: string } | null {
  for (let i = log.length - 1; i >= 0; i--) {
    const { id, text, event, playerId, playerName } = log[i];
    if (event === 'clearing') return { id, title: 'The clearing was too full', text: `${text}.` };
    if (text !== ANOTHER_TURN) continue;
    const before = log[i - 1]?.event === 'clearing' ? `${log[i - 1].text}.` : '';
    return playerId === meId ? { id, title: 'You get another turn!', text: before || 'Take two cards, or play one.' } : { id, title: `${playerName} gets another turn`, text: before };
  }
  return null;
}

/** The winter cards, for the scene that shows them. */
export const winterText = (n: number): { title: string; text: string } => (
  n >= 3 ? { title: 'The third winter card!', text: 'Winter is here, and the game is over. Now the points are counted.' }
  : n === 2 ? { title: 'The second winter card', text: 'One is left. When it comes up, the game is over at once.' }
  : { title: 'The first winter card', text: 'There are three of them in the deck. When the third one comes up, the game is over at once.' }
);

// Points ------------------------------------------------------------------------

/** In the order in which they are counted at the end. */
export const POINT_KINDS: readonly { id: ScoreKind; label: string; note: string; image: string }[] = [
  { id: 'trees', label: 'Trees', note: 'Each kind has its own points', image: cardOf('base-3-31').image },
  { id: 'roots', label: 'Under the trees', note: 'Plants, frogs and beetles at the roots', image: cardOf('base-2661-51').image },
  { id: 'small', label: 'Bats and insects', note: 'Everything small beside the trees', image: cardOf('base-2661-27').image },
  { id: 'butterflies', label: 'Butterflies', note: 'Different ones make a set', image: cardOf('base-2-5').image },
  { id: 'birds', label: 'Birds', note: 'Up in the trees', image: cardOf('base-2-9').image },
  { id: 'cave', label: 'The cave', note: 'Cards that were put away', image: '/assets/forest-shuffle/cards/caves/dk16-03-cave.webp' },
  { id: 'hoofed', label: 'Hoofed animals', note: 'Deer, wild boars and others', image: cardOf('base-2661-11').image },
  { id: 'pawed', label: 'Pawed animals', note: 'From the hare to the wolf', image: cardOf('base-2661-14').image },
];

export function finalRows(state: ForestShuffleState): CountRow[] {
  const scores = scoreForest(state);
  return POINT_KINDS.map(({ id, ...row }) => ({ ...row, points: Object.fromEntries(scores.map((s) => [s.playerId, s.kinds[id]])) }));
}
