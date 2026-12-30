import { personOf, type Person } from '../../hub/words';
import { getBaseDef, getCardDef, otherFaction } from './data';
import {
  canAttackGalaxyCard, canPurchaseGalaxyCard, canPurchaseOuterRimPilot, getBaseAbilityAvailability, getCardAbilityAvailability,
  getOpponent, getPlayer, getReadyUnitAttack, isSimpleAutoPlayCard, nameList, resourcesWord,
} from './engine';
import type { BattleLogEntry, Faction, GameActionEvent, PendingPrompt, StarWarsDeckState } from './types';

/** The seat that is "you" on this screen. Null for whoever watches, and while two people hand one device around. */
export type Reader = Faction | null;

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export const personIn = (state: StarWarsDeckState, seat: Faction, reader: Reader): Person => personOf(getPlayer(state, seat).name, seat === reader);
/** At the start of a heading: "Your", "Ben’s". */
export const ownerIn = (state: StarWarsDeckState, seat: Faction, reader: Reader): string => capital(personIn(state, seat, reader).whose);

/** Puts "you" and the names into a text of the engine. Texts from older matches have no tokens and stay as they are. */
export function tell(text: string, state: StarWarsDeckState, reader: Reader): string {
  return text.replace(/\{(empire|rebel)('s)?\}/g, (_, seat: Faction, own: string | undefined, at: number) => {
    const person = personIn(state, seat, reader);
    const word = own ? person.whose : person.low;
    return at === 0 || /[.!?] $/.test(text.slice(0, at)) ? word.charAt(0).toUpperCase() + word.slice(1) : word;
  });
}

const a = (n: number) => (n === 1 ? 'a card' : `${n} cards`);

// ---------------------------------------------------------------- questions

/** The card or base that asks. */
export function askedBy(prompt: PendingPrompt): string | null {
  switch (prompt.type) {
    case 'free-acquire': return prompt.sourceName.replace(/^reward for (.+)$/, '$1’s reward').replace(/^reward/, 'the reward');
    case 'choose-base': return null;
    case 'choice-inquisitor':
    case 'choice-res-or-repair':
    case 'opponent-choice': return prompt.cardName;
    case 'coruscant-scry': return 'Coruscant';
    case 'jerjerrod-scry': return 'Moff Jerjerrod';
    case 'tatooine-swap': return 'Tatooine';
    case 'exile-cards': return /^([^:]+):/.exec(prompt.reason)?.[1]!.replace(/^Your reward for (.+)$/, '$1’s reward').replace(/^Your reward/, 'the reward').replace(/^The (.+) was destroyed$/, '$1') ?? null;
    case 'jawa-buy-discard': return prompt.sourceName ?? 'Jawa Scavenger';
    case 'pick': return prompt.title;
    default: return prompt.sourceName ?? null;
  }
}

/** What the one who is asked has to decide. */
export function questionFor(state: StarWarsDeckState, prompt: PendingPrompt): string {
  const them = getOpponent(state, prompt.faction).name;
  switch (prompt.type) {
    case 'choice-inquisitor': return `${prompt.cardName}: take ${prompt.amount} attack, ${resourcesWord(prompt.amount)} or ${prompt.amount} Force.`;
    case 'choice-res-or-repair': return `${prompt.cardName}: take ${resourcesWord(prompt.resourcesAmount)}, or repair ${prompt.repairAmount} damage on your base.`;
    case 'opponent-choice': return `${them}’s ${prompt.cardName}: discard a card, or ${prompt.kind === 'b-wing' ? 'it gets 2 more attack' : `${them} gets 1 Force`}.`;
    case 'coruscant-scry': return 'Coruscant: these 2 cards come next in the galaxy deck. Choose the one that stays, the other one is discarded.';
    case 'reveal-galaxy-top': return `${prompt.sourceName}: this is the top card of the galaxy deck. An Empire card stays there and ${prompt.kind === 'scout-trooper' ? 'gives you 1 Force' : 'lets you draw a card'}. An enemy card is discarded.`;
    case 'jerjerrod-scry': return `Moff Jerjerrod: this card comes next in the galaxy deck.${prompt.canSwap ? ' The Force is with you, so you may swap it for a card in the row.' : ''}`;
    case 'peek-opponent-hand': return `${prompt.sourceName}: these are ${them}’s cards.${prompt.canPlaceOnTop ? ' The Force is with you, so you may put one of them back on top of the deck.' : ''}`;
    case 'destroy-capital-ship': return `${prompt.sourceName}: choose the ship to destroy.`;
    case 'choose-damage-target': return `${prompt.sourceName}: ${prompt.damage} damage. Choose the enemy base or a ship.`;
    case 'jawa-buy-discard': return `${prompt.sourceName ?? 'Jawa Scavenger'}: buy a card from the galaxy discard pile${prompt.toHand ? '. It goes into your hand' : ''}.`;
    case 'exile-galaxy-row': return `${prompt.sourceName}: choose a card to discard from the galaxy row. A new one takes its place.`;
    case 'pick': return prompt.reason.startsWith(prompt.title) ? prompt.reason : `${prompt.title}: ${prompt.reason.charAt(0).toLowerCase()}${prompt.reason.slice(1)}`;
    default: return prompt.reason;
  }
}

/** The same question, for everybody who waits for the answer. */
function waitingLine(state: StarWarsDeckState, prompt: PendingPrompt, reader: Reader): string {
  const { name } = getPlayer(state, prompt.faction);
  const card = askedBy(prompt);
  switch (prompt.type) {
    case 'choose-base': return `${name} is choosing a new base.`;
    case 'discard-from-hand': return `${name} is choosing ${a(prompt.count)} to discard${card ? ` (${card})` : ''}.`;
    case 'opponent-choice': {
      const owner = personIn(state, prompt.sourceFaction, reader);
      return `${capital(owner.whose)} ${prompt.cardName}: ${name} discards a card, or ${prompt.kind === 'b-wing' ? 'it gets 2 more attack' : `${owner.low} ${owner.me ? 'get' : 'gets'} 1 Force`}.`;
    }
    default: return `${name} is choosing${card ? ` (${card})` : ''}.`;
  }
}

// ---------------------------------------------------------------- the line that says what to do now

export interface Left {
  toPlay: number;
  /** The cards in hand all give a choice, so "Play all" leaves them. */
  choices: string | null;
  buys: boolean;
  attack: number;
  /** Something can be attacked with it. */
  attacks: boolean;
  /** A card in the row, too. */
  row: boolean;
  /** Who can still do something: units, ships, the base. */
  abilities: { name: string; label: string }[];
}

/** What the one on turn can still do. */
export function leftToDo(state: StarWarsDeckState): Left {
  const player = getPlayer(state, state.activeFaction);
  const opponent = getOpponent(state, state.activeFaction);
  const withChoice = player.hand.filter((c) => !isSimpleAutoPlayCard(getCardDef(c.defId)));
  const attack = getReadyUnitAttack(state, false);
  const row = state.galaxyRow.some((c) => canAttackGalaxyCard(state, c.uid));
  const base = getBaseAbilityAvailability(state);
  return {
    toPlay: player.hand.length,
    choices: withChoice.length > 0 && withChoice.length === player.hand.length ? getCardDef(withChoice[0]!.defId).name : null,
    buys: canPurchaseOuterRimPilot(state) || state.galaxyRow.some((c) => canPurchaseGalaxyCard(state, c.uid)),
    attack,
    attacks: row || (attack > 0 && (opponent.activeBase !== null || opponent.capitalShips.length > 0)),
    row,
    abilities: [
      ...[...player.inPlay, ...player.capitalShips].flatMap((c) => {
        const { canUse, label } = getCardAbilityAvailability(state, c);
        return canUse ? [{ name: getCardDef(c.defId).name, label }] : [];
      }),
      ...(base.canUse && player.activeBase ? [{ name: getBaseDef(player.activeBase.defId).name, label: base.label }] : []),
    ],
  };
}

function myLine(state: StarWarsDeckState, left: Left): string {
  const { resources } = state.turnPool;
  const opponent = getOpponent(state, state.activeFaction);
  if (left.choices) return `Your turn: tap ${left.choices}, it gives you a choice.`;
  if (left.toPlay > 0) return state.turn <= 2 ? 'Your turn: tap a card to play it.' : `Your turn: play your cards, ${left.toPlay} left.`;
  if (left.attacks) {
    const guard = opponent.capitalShips[0] && getCardDef(opponent.capitalShips[0].defId).name;
    const fight = guard ? `attack ${guard} first, it guards the base` : !opponent.activeBase ? 'attack the row' : left.row ? 'attack the base or the row' : 'attack the base';
    return left.buys ? `Your turn: buy with ${resourcesWord(resources)}, and ${fight}.` : `Your turn: ${fight}. You have ${left.attack} attack.`;
  }
  if (left.buys) return `Your turn: you can still buy, with ${resourcesWord(resources)}.`;
  if (left.abilities[0]) return `Your turn: ${left.abilities[0].name} can still do something, or end your turn.`;
  return 'Nothing left to do: end your turn.';
}

/** Whose turn it is, and what this player does now. */
export function nowLine(state: StarWarsDeckState, reader: Reader, picked: { count: number; attack: number }): string {
  const { prompt, winner } = state;
  if (winner) return `${personIn(state, winner, reader).name} won.`;
  if (prompt) return prompt.faction === reader ? questionFor(state, prompt) : waitingLine(state, prompt, reader);
  if (state.activeFaction !== reader) return `It is ${getPlayer(state, state.activeFaction).name}’s turn.`;
  if (picked.count > 0) return `${picked.count === 1 ? '1 card attacks' : `${picked.count} cards attack`} with ${picked.attack}: choose what you attack.`;
  return myLine(state, leftToDo(state));
}

// ---------------------------------------------------------------- what the others did

/** Who was on turn then. The turns take turns. */
export const onTurnIn = (state: StarWarsDeckState, turn: number): Faction => ((state.turn - turn) % 2 === 0 ? state.activeFaction : otherFaction(state.activeFaction));

/** What matters most to this reader comes first: their base, their ships, then what the other one got. */
function weight(entry: BattleLogEntry, reader: Reader): number {
  const mine = reader !== null && entry.text.includes(`{${reader}'s}`);
  if (entry.category === 'base' && /destroyed/.test(entry.text)) return 5;
  if (entry.category === 'combat') return mine ? 4 : 2;
  if (entry.category === 'buy') return 3;
  return mine ? 2 : 1;
}

/**
 * For the turn line, newest first: everything since this player's last turn. The first one stands in the line, and
 * when the turn comes back that is the most important thing, not the last one.
 */
export function newsFor(state: StarWarsDeckState, reader: Reader): string[] {
  const mine = state.activeFaction === reader;
  const entries = state.log.filter((e) => e.turn >= state.turn - (mine || reader === null ? 1 : 0) && e.turn > 0);
  const told = (list: BattleLogEntry[]) => list.map((e) => tell(e.text, state, reader));
  if (!mine || entries.some((e) => e.id >= (state.turnBegan ?? 0) && e.turn === state.turn)) return told(entries);
  const theirs = entries.filter((e) => e.turn < state.turn);
  if (theirs.length === 0) return told(entries);
  const main = theirs.reduce((best, e) => (weight(e, reader) > weight(best, reader) ? e : best));
  return told([main, ...entries.filter((e) => e !== main)]);
}

// ---------------------------------------------------------------- fights

/** An event with two sides, shown as a scene. */
export const isFight = (event: GameActionEvent): boolean => event.targetHpBefore !== undefined;

/** "Boba Fett and AT-AT", or the base that did it. */
export function attackersOf(event: GameActionEvent): string {
  if (event.attackerBaseDefId) return getBaseDef(event.attackerBaseDefId).name;
  const names = (event.attackerCardDefIds ?? []).map((id) => getCardDef(id).name);
  return names.length === 0 ? 'Extra attack' : new Set(names).size > 3 ? `${names[0]} and ${names.length - 1} more` : nameList(names);
}

const NTH = ['', 'first', 'second', 'third', 'fourth'];

/** Why the match is over: "AT-AT destroyed Hoth, your third base." */
export function whyWon(state: StarWarsDeckState, reader: Reader): string {
  const winner = state.winner!;
  const loser = getOpponent(state, winner);
  const nth = NTH[loser.destroyedBaseIds.length] ?? 'last';
  const blow = [...state.recentEvents].reverse().find((e) => e.targetBaseDefId && e.targetDestroyed);
  const base = getBaseDef(loser.destroyedBaseIds[loser.destroyedBaseIds.length - 1]!).name;
  return `${blow ? attackersOf(blow) : personIn(state, winner, reader).name} destroyed ${base}, ${personIn(state, loser.faction, reader).whose} ${nth} base.`;
}
