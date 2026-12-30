import { listNames } from '../../hub/words';
import {
  aCard,
  cardName,
  COLOR_NAME,
  curseEnds,
  curseShort,
  ETERNAL_BY_ID,
  FIELD_NAME,
  ROW_IDS,
  SPECIAL_TEXT,
  stageById,
  STAR_DONE,
  STAR_GOAL,
  suitColors,
} from './data';
import {
  activeCurses,
  bonusLeft,
  canSoloDraw,
  legalFaces,
  legalActions,
  revivedSlots,
  riverProblem,
  stageOf,
  starsInPlay,
  twoCardProblem,
  whiteSkullSpots,
} from './engine';
import type { Card, End, EternalId, EternalState, LogLine, PlayerState, RowId, StarId } from './types';

/* Everything the table says, in plain words. */

const lower = (text: string) => text[0]!.toLowerCase() + text.slice(1);
const upper = (text: string) => text[0]!.toUpperCase() + text.slice(1);
/** What passing a card costs. It stays on one line. */
const HEART = '1\u00a0Heart';
const cards = (n: number) => `${n} ${n === 1 ? 'card' : 'cards'}`;
export const laneName = (state: EternalState, row: RowId): string => FIELD_NAME[state.rows[row].rule];

/** "Nora (computer)", so that everybody knows who thinks by itself. */
export const nameOf = (player: PlayerState): string => (player.ai ? `${player.name} (computer)` : player.name);

/* ---------------------------------------------------------------- cards in the hand */

/** What this card does when it is used. In most stages the Star cards bring something else than a Star. */
export function powerText(state: EternalState, card: Card): string {
  if (card.kind === 'special') return SPECIAL_TEXT[card.power].text;
  if (card.kind !== 'ability') return '';
  const et = ETERNAL_BY_ID[card.eternal];
  if (et.ability !== 'stage') return et.abilityDesc;
  switch (stageOf(state)) {
    case 'A':
      return `A Star card (${state.stageCards} of 3 played). The third one lights a Star.`;
    case 'D':
      return 'Gives you a White Skull.';
    case 'E':
      return state.mode === 'advanced' ? 'Brings one used Heart back.' : 'Shows everybody’s hand. Look and plan together.';
    case 'F':
      return 'Gives you one of the Gate Keeper’s cards.';
    default:
      return 'Gives you a purple card of your choice.';
  }
}

export interface WaysToUse {
  lanes: RowId[];
  river: boolean;
  /** Somebody else can get it for a Heart. */
  pass: boolean;
}

/** Where a card may go right now. */
export function waysFor(state: EternalState, card: Card): WaysToUse {
  const blocked = Boolean(twoCardProblem(state));
  const second = state.pending?.kind === 'second';
  const lanes = blocked || card.kind === 'ability' || card.kind === 'special' ? []
    : card.kind === 'skull' && card.suit === 'white' ? ROW_IDS.filter((row) => whiteSkullSpots(state).some((spot) => spot.row === row))
    : ROW_IDS.filter((row) => legalFaces(state, card, row).length > 0);
  return {
    lanes,
    river: !blocked && riverProblem(state, card) === null,
    pass: !second && state.hearts > 0 && state.players.length > 1,
  };
}

export const isTwoColors = (card: Card): boolean => card.kind === 'number' && suitColors(card.suit)[0] !== suitColors(card.suit)[1];

function pickedText(state: EternalState, card: Card): string {
  const name = cardName(card);
  if (card.kind === 'ability' || card.kind === 'special') return `${name}: ${powerText(state, card)} Using it is your whole turn.`;
  const { lanes, river, pass } = waysFor(state, card);
  const rest = listOr([...(river ? ['put it in the River'] : []), ...(pass ? [`pass it (${HEART})`] : [])]);
  if (!lanes.length) return `${name} fits no lane now.${rest ? ` You can ${rest}.` : ' Choose another card.'}`;
  if (card.kind === 'skull') {
    return card.suit === 'white'
      ? 'White Skull: tap a colored Skull on a lane. After that, any color may cover it.'
      : `${name}: tap a glowing lane. Later a ${COLOR_NAME[card.suit].toLowerCase()} card must cover it.`;
  }
  if (isTwoColors(card)) return `${name}: choose a lane, and which color touches the card on its left.`;
  if (card.kind === 'rare') return `${name}: it fits any lane. Tap one.`;
  return `${name}: tap a glowing lane${rest ? `, or ${rest}` : ''}.`;
}

function listOr(items: string[]): string {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} or ${items[items.length - 1]}`;
}

function ownTurn(state: EternalState, who: string): string {
  if (twoCardProblem(state)) return `${who}: the Festival asks for two cards, and there is only one here. Pass it (${HEART}), or make a Jewel.`;
  const hand = state.players[state.active]!.hand;
  const ways = hand.map((card) => ({ card, ...waysFor(state, card) }));
  const jewel = legalActions(state).some((action) => action.type === 'jewel');
  const pass = ways.some((way) => way.pass);
  if (ways.some((way) => way.lanes.length)) return `${who}: play ${pass ? 'or pass ' : ''}a card${jewel ? ', or make a Jewel' : ''}.`;
  const more = [...(jewel ? ['make a Jewel'] : []), ...(pass ? ['pass one on'] : [])];
  const power = hand.some((card) => card.kind === 'ability' || card.kind === 'special');
  const options = [...(power ? ['use a power card'] : []), ...(ways.some((way) => way.river) ? ['put one in the River'] : []), ...more];
  if (!hand.length) return `${who}: no card is left. Let a Golem draw one with a disc.`;
  return `${who}: no card fits a lane.${options.length ? ` You can ${listOr(options)}.` : ''}`;
}

/* ---------------------------------------------------------------- the line at the top */

export interface Table {
  state: EternalState;
  /** This device may act now. */
  mine: boolean;
  /** Nobody at this device plays. */
  watching?: boolean;
  /** Several people share this device, so "you" needs a name. */
  shared?: boolean;
  /** The pieces are still being laid out. */
  setup?: boolean;
  picked?: Card | null;
  /** The card goes to somebody, and the question is to whom. */
  passing?: boolean;
  /** Somebody makes a Jewel: how many cards are chosen, and how many sets they make. */
  jewel?: { cards: number; sets: number; chosen: boolean } | null;
}

export function nowText({ state, mine, watching, shared, setup, picked, passing, jewel }: Table): string {
  if (setup) return 'Setting up: three lanes, the sleeping Eternals, and your first cards.';
  if (state.outcome) return 'That was the last move of this match.';
  const player = state.players[state.active]!;
  if (!mine) return `${watching ? 'You are watching. ' : ''}${othersText(state, player)}`;
  if (picked) return passing ? `Who gets ${aCard(picked)}? It costs ${HEART}, and it is your whole turn.` : pickedText(state, picked);
  if (state.pending) return choiceText(state);
  if (jewel?.chosen) return 'Which Eternal gets the Jewel? Its curse ends for everybody.';
  if (jewel?.cards) return jewel.sets ? 'These cards make more than one set. Which one?' : 'These cards are no open set yet. Tap more of them, or others.';
  if (jewel) return 'What do you pay with? Choose a set, or tap cards.';
  return ownTurn(state, state.solo ? `Now ${player.name}` : shared ? `${player.name}, your turn` : 'Your turn');
}

/** What the open choice is about, said to whoever has it. */
function choiceText(state: EternalState): string {
  const pending = state.pending!;
  switch (pending.kind) {
    case 'revive': {
      const helps = pending.options.every((id) => ETERNAL_BY_ID[id].family === 'D');
      const strikes = pending.options.every((id) => ETERNAL_BY_ID[id].family === 'E');
      const but = helps ? 'and it helps everybody' : strikes ? 'and it strikes once, right away' : 'and everybody its curse';
      return `${laneName(state, pending.row)} is full! Who wakes? You get its 8 cards, ${but}.`;
    }
    case 'place':
      return `Where does ${ETERNAL_BY_ID[pending.eternal].name} go? In your own area it also puts your disc on the disc Key.`;
    case 'camp':
      return 'The Camp card goes on another lane now. It fills one space, and from then on any number fits there.';
    case 'swap':
      return 'Minotaur: tap a card on a lane. It comes to your hand, and the Minotaur stays there as a wild card.';
    case 'witch':
      return 'The Witch makes a Jewel without cards. Choose a set, then the curse that ends.';
    case 'second':
      return pending.forced ? 'Festival: you must play a second card this turn.' : 'You may play a second card, or end your turn.';
    case 'purple-star':
      return 'Your bonus: take one purple card into your hand.';
    case 'river-bonus':
      return 'The River is full and washes away. Take one card as a bonus.';
    case 'kappa':
      return 'One of the River’s bonus cards goes away. Choose which.';
    case 'medusa':
      return 'Medusa: choose the used-up card that goes back beside the River.';
    case 'kraken':
      return `Kraken: take ${cards(pending.count)} out of the River into your hand.`;
    case 'mummy':
      return `Mummy: draw ${pending.left === 3 ? '3 cards, one after the other, from any decks' : `${cards(pending.left)} more`}. Choose a deck.`;
    case 'river-recipe':
      return 'The River is full. Use one set of its cards, or let it wash away.';
    case 'key-bonus':
      return 'A Key is home! Choose your bonus.';
    case 'gk-card':
      return pending.dragon ? 'The Dragon wakes. Choose a card of the Gate Keeper for its deck, which becomes yours.' : 'Your bonus: take one of the Gate Keeper’s cards into your hand.';
    case 'gk-disc':
      return 'The Gate Keeper’s disc stands in for one color of the disc Key. Choose the color.';
    case 'gk-jewel':
      return 'Choose the Eternal that gets the Jewel: its curse ends.';
    default:
      return `Choose the next task for ${state.players[pending!.seat]!.name}.`;
  }
}

/** What somebody else is doing right now. */
function othersText(state: EternalState, player: PlayerState): string {
  const pending = state.pending;
  if (!pending) return player.standIn ? `${player.name} is away. The computer is choosing a card.` : `${nameOf(player)} is choosing a card.`;
  const name = nameOf(player);
  switch (pending.kind) {
    case 'revive':
      return `${name} filled ${laneName(state, pending.row)} and chooses who wakes.`;
    case 'place':
      return `${name} chooses a place for ${ETERNAL_BY_ID[pending.eternal].name}.`;
    case 'camp':
      return `${name} chooses a lane for the Camp card.`;
    case 'swap':
      return `${name} uses the Minotaur and chooses a card on a lane.`;
    case 'witch':
      return `${name} uses the Witch and chooses a Jewel.`;
    case 'second':
      return `${name} may play a second card.`;
    case 'river-bonus':
      return `The River is full. ${name} chooses a bonus card.`;
    case 'river-recipe':
      return `The River is full. ${name} looks for a set in it.`;
    case 'kraken':
      return `${name} takes ${cards(pending.count)} out of the River.`;
    case 'mummy':
      return `${name} draws cards with the Mummy.`;
    case 'gk-jewel':
      return `${name} chooses which Eternal is sealed.`;
    case 'task':
      return `${name} chooses the next task for ${state.players[pending.seat]!.name}.`;
    default:
      return `${name} chooses a bonus.`;
  }
}

/* ---------------------------------------------------------------- what happened */

export function logText(line: string | LogLine, me: number | null): string {
  if (typeof line === 'string') return line;
  if (me !== null && line.to?.seat === me) return line.to.text;
  return (me !== null && line.seat === me && line.you) || line.text;
}

/** Everything that others did since this player's last turn, newest first. With nothing new, what this player did. */
export function newsFor(state: EternalState, me: number | null, viewerSeat: number | null = me): string[] {
  const { players, active, turn } = state;
  // How the match ends is told by the result, and not before it.
  const log = state.outcome ? state.log.filter((line) => (typeof line === 'string' ? line : line.text) !== state.reason) : state.log;
  const lines = log.filter((line): line is LogLine => typeof line !== 'string' && !(line.id === 1 && line.turn === 0 && line.seat === null));
  if (!lines.length) {
    const first = log[0];
    return typeof first === 'string' ? [first] : [];
  }
  if (turn === undefined || viewerSeat === null) return [logText(lines[0]!, me)];
  const seats = players.length;
  const seat = viewerSeat;
  const mineIn = (when: number) => (line: LogLine) => line.turn === when && line.seat === seat && !line.standIn;
  let rest = lines;
  // What a player's own move has set off is no news to them while they are still in it.
  const own = active === seat ? lines.filter(mineIn(turn)) : [];
  if (own.length) rest = lines.slice(lines.indexOf(own[own.length - 1]!) + 1);
  const lastOwn = turn - ((active - seat + seats) % seats || seats);
  const news = rest.filter((line) => line.turn > lastOwn);
  if (news.length) return news.map((line) => logText(line, me));
  if (active === seat) return [];
  const lastOwnLine = lines.find((line) => line.turn === lastOwn);
  return lastOwnLine ? [logText(lastOwnLine, me)] : [];
}

/* ---------------------------------------------------------------- empty hands */

export interface Warning {
  tone: 'danger' | 'quiet';
  text: string;
}

export const cardsOf = (player: PlayerState): number => player.hand.length + player.deck.length;

/** Would this seat start its turn with nothing in the hand? A Golem can still draw with a disc. */
const startsEmpty = (state: EternalState, seat: number): boolean => state.players[seat]!.hand.length === 0 && !canSoloDraw(state, seat);

/** Seats that lose the match for everybody unless they get a card in time, in the order in which they play. */
export function emptySeats(state: EternalState): number[] {
  if (state.outcome) return [];
  const seats = state.players.length;
  return Array.from({ length: seats - 1 }, (_, i) => (state.active + 1 + i) % seats).filter((seat) => startsEmpty(state, seat));
}

function emptyText({ players, active, hearts, solo }: EternalState, empty: number[], me: number | null, mine: boolean): string {
  const own = !solo && me !== null && empty.includes(me);
  const names = empty.filter((seat) => !own || seat !== me).map((seat) => players[seat]!.name);
  const out = `${listNames(own ? ['You', ...names] : names)} ${own || names.length > 1 ? 'have' : 'has'} no card left`;
  if (!hearts) return `${out}, and without a Heart nobody can pass one. The next turn without a card ends the match for everybody.`;
  const first = players[empty[0]!]!.name;
  if (mine && empty[0] === (active + 1) % players.length) return `${out}${names.length > 1 ? `. ${first} plays next` : ' and plays next'}. Pass ${first} a card now (${HEART}), or everybody loses.`;
  if (empty.length > 1) return `${out}. Each of ${own ? 'you' : 'them'} needs one in time (${HEART} each), or everybody loses.`;
  return `${out}. Somebody must pass ${own ? 'you one before your turn' : `${first} one in time`} (${HEART}), or everybody loses.`;
}

export function warningsFor(state: EternalState, me: number | null, mine: boolean): Warning[] {
  if (state.outcome) return [];
  const { players } = state;
  const empty = emptySeats(state);
  if (empty.length) return [{ tone: 'danger', text: emptyText(state, empty, me, mine) }];
  if (state.solo) return [];
  const own = me === null ? null : players[me]!;
  if (own && cardsOf(own) <= 2) {
    const sleepers = ROW_IDS.some((row) => !state.rows[row].closed && state.sleeping[row].length > 0);
    return [{ tone: 'quiet', text: `${cardsOf(own) < 2 ? 'Your last card!' : 'Only 2 cards left!'}${sleepers ? ' A full lane brings 8.' : ''}` }];
  }
  const low = players.filter((player, seat) => seat !== me && cardsOf(player) <= 1);
  if (!low.length) return [];
  return [{ tone: 'quiet', text: `${listNames(low.map((player) => player.name))} ${low.length === 1 ? 'has' : 'have'} 1 card left. Nobody may run out!` }];
}

/** Why a move loses the match, before it is made. */
export function lossAheadText(state: EternalState, end: End): string {
  const name = end.seat === undefined ? 'Somebody' : state.players[end.seat]!.name;
  switch (end.kind) {
    case 'empty':
      return `${name} has no card left and plays next. Whoever starts a turn without a card loses the match for everybody.${state.hearts ? ` Pass ${name} a card instead (${HEART}).` : ''}`;
    case 'river':
      return 'The River fills up, and no Rare is left to save you. That loses the match for everybody.';
    case 'festival':
      return 'The Festival asks for a second card, and none of the others fits. That loses the match for everybody.';
    case 'star-too-early':
      return 'The 4th Star lights before all Keys are home. That loses the match for everybody.';
    default:
      return 'After this turn the Gate Keeper has only the Game Over card left. That loses the match for everybody.';
  }
}

/* ---------------------------------------------------------------- the River */

const bonusWord = (state: EternalState) => (state.purplePile ? 'bonus card' : 'Rare');

export function riverText(state: EternalState): string {
  const left = bonusLeft(state);
  if (left) return `When it is full, it washes away and uses up ${left === 1 ? `the last ${bonusWord(state)}` : `1 of the ${left} ${bonusWord(state)}s left`}, which goes to your hand.`;
  if (state.dragon) return 'When it is full, it washes away. The Dragon keeps you in the match.';
  return 'No Rare is left. If it fills up once more, everybody loses.';
}

/** Is a River that fills up the end of the match? */
export const riverLoses = (state: EternalState): boolean => bonusLeft(state) === 0 && !state.dragon;

/** What happens in the River when these cards go into it. */
export function payText(state: EternalState, count: number): Warning {
  const sum = state.river.length + count;
  const start = `${count === 1 ? 'This card goes' : `These ${count} cards go`} into the River: ${state.river.length} + ${count} = ${sum}.`;
  if (sum < 5) return { tone: 'quiet', text: `${start} It is full at 5.` };
  if (riverLoses(state)) return { tone: 'danger', text: `${start} That is a full River, and no Rare is left: everybody loses.` };
  const left = bonusLeft(state);
  return { tone: 'quiet', text: `${start} It washes away${left ? `, using up ${left === 1 ? 'the last' : `1 of ${left}`} ${bonusWord(state)}${left === 1 ? '' : 's'} left` : ''}.` };
}

/* ---------------------------------------------------------------- curses */

/** "No 6s", "No green": the curses that stop this seat right now. */
export const cursesNow = (state: EternalState, seat = state.active): string[] =>
  activeCurses(state, seat).map(({ eternal }) => ETERNAL_BY_ID[eternal]).filter((et) => !et.power).map(curseShort);

export function curseLine(state: EternalState, seat = state.active): string {
  const now = cursesNow(state, seat);
  if (now.length) return `Curses now: ${now.map(lower).join(', ')}`;
  return revivedSlots(state).length ? 'No curse is working now.' : 'No curses yet. A full lane wakes an Eternal.';
}

/** What a Jewel changes, below its button: "Green is free again" */
export const sealText = (id: EternalId): string => upper(curseEnds(ETERNAL_BY_ID[id]));

/* ---------------------------------------------------------------- the goal */

export interface GoalRow {
  id: StarId;
  text: string;
  progress: string;
  done: boolean;
}

const sealedOf = (state: EternalState, from: number) => state.revival.slice(from, from + 3).filter((slot) => slot.jewel).length;

export function goalRows(state: EternalState): GoalRow[] {
  const progress: Record<StarId, string> = {
    'jewels-3': `${sealedOf(state, 0)} of 3 sealed`,
    'jewels-6': `${sealedOf(state, 3)} of 3 sealed`,
    nine: `${Math.min(9, state.revival.length)} of 9 awake`,
    'one-five-nine': 'not made yet',
    'bottom-lap': `${Math.min(4, state.rows.bot.lap)} of 4 times`,
    abilities: `${state.stageCards} of 3 played`,
    river: 'not used yet',
  };
  return starsInPlay(state).map((id) => {
    const done = state.stars.includes(id);
    return { id, done, text: done ? STAR_DONE[id] : STAR_GOAL[id], progress: done ? 'lit' : progress[id] };
  });
}

/** How far the team is, for the top of the page: Stars in the first stage, Keys in all the others. `untold` of them still wait for their scene. */
export function goalCount(state: EternalState, untold = 0): { what: 'Stars' | 'Keys'; now: number; text: string } {
  const keys = stageOf(state) !== 'A';
  const now = (keys ? state.keys ?? 0 : state.stars.length) - untold;
  return { what: keys ? 'Keys' : 'Stars', now, text: `${now} of 4 ${keys ? 'Keys' : 'Stars'}` };
}

/* ---------------------------------------------------------------- the end */

export function endText(state: EternalState, me: number | null): { title: string; why: string; tip: string | null } {
  const { kind, seat } = state.end ?? {};
  const who = seat === undefined ? 'Somebody' : seat === me && !state.solo ? 'You' : state.players[seat]!.name;
  if (state.outcome === 'win') {
    return {
      title: 'You did it together!',
      why: kind === 'keys' ? 'All four Keys are home.' : kind === 'colors' ? 'All Keys are home, and everybody shows their own color.' : kind === 'stars' ? 'Four Stars are lit.' : state.reason,
      tip: null,
    };
  }
  const tips: Partial<Record<End['kind'], string>> = {
    empty: 'Next time: fill lanes to get new cards, and pass a card to whoever runs out.',
    stuck: 'Next time: keep a Heart, so that a card that does not fit can go to somebody else.',
    river: 'Next time: every Jewel puts its cards into the River, too. Look how full it is before you make one.',
    'game-over-card': 'Next time: the Gate Keeper’s deck is your clock. Look how many cards are left in it.',
    festival: 'Next time: hold two cards that fit before you play the first one.',
  };
  return {
    title: 'This time you lost together',
    why: kind === 'empty' ? `${who} had no card left at the start of ${who === 'You' ? 'your' : 'their'} turn.`
      : kind === 'stuck' ? `${who} could do nothing with the cards in hand.`
      : state.reason,
    tip: (kind && tips[kind]) ?? null,
  };
}

/** What is still missing when the match is lost. */
export function reachedText(state: EternalState): string {
  const { now, what } = goalCount(state);
  return `You had ${now} of 4 ${what}.`;
}

/** The goal of this match in one sentence. */
export const goalText = (state: EternalState): string => (state.stage ? stageById(state.stage).goal : stageById('A').goal);

/* ---------------------------------------------------------------- discs */

/** Everybody who points at this place, with one entry for each disc. */
export const pointersAt = (state: EternalState, at: RowId | 'river'): PlayerState[] =>
  at !== 'river' && state.rows[at].closed ? [] : state.players.flatMap((player) => player.discs.filter((disc) => disc === at).map(() => player));

export const discText = (state: EternalState, at: RowId | 'river', name: string): string =>
  `${name}: ${at === 'river' ? 'something for the River' : `something good for ${laneName(state, at)}`}`;

export { aCard, cardName };
