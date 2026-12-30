import { CHARACTERS, EVENT_CARDS, LOCATIONS, OBJECTIVES, REGIONS, SYMBOL_META } from './data';
import type { CharacterId, FateGameState, LocationId, ObjectiveDef, PlayerCard, RegionId, ShadowCard, StoryNews, SymbolType } from './types';

/*
 * What happened, in one or two plain sentences. The match log, the news of the Shadow and the scenes all
 * take their words from here, so that every screen says the same.
 */

export const heroInText = (id: CharacterId): string => CHARACTERS[id].name.replace(' & ', ' and ');
/** Two of the heroes are two people: "Aragorn has", but "Frodo and Sam have". */
export const verb = (hero: CharacterId, one: string, two: string): string => (CHARACTERS[hero].name.includes('&') ? two : one);

const WITH_THE: readonly LocationId[] = ['the-shire', 'woodland-realm', 'moria', 'fords-of-isen', 'black-gate'];
export const placeInText = (id: LocationId): string =>
  WITH_THE.includes(id) ? `the ${LOCATIONS[id].name.replace(/^The /, '')}` : LOCATIONS[id].name;

export const regionInText = (id: RegionId): string => (id === 'borderlands' ? 'the Misty Mountains' : REGIONS[id].name);

export const troops = (n: number): string => `${n} ${n === 1 ? 'troop' : 'troops'}`;
export const enemies = (n: number): string => `${n} ${n === 1 ? 'enemy' : 'enemies'}`;
const newEnemies = (n: number): string => `${n} new ${n === 1 ? 'enemy' : 'enemies'}`;
export const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
export const dice = (n: number): string => `${n} ${n === 1 ? 'die' : 'dice'}`;
export const actions = (n: number): string => `${n} ${n === 1 ? 'action' : 'actions'}`;

export const andList = (parts: readonly string[]): string =>
  parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;

const SYMBOL_ORDER: readonly SymbolType[] = ['friendship', 'valor', 'cloak', 'ring'];
export const symbolCount = (sym: SymbolType, n: number): string =>
  `${n} ${SYMBOL_META[sym].label}${n > 1 && (sym === 'cloak' || sym === 'ring') ? 's' : ''}`;
export const symbolsInText = (counts: Partial<Record<SymbolType, number>>): string =>
  andList(SYMBOL_ORDER.filter((s) => counts[s]).map((s) => symbolCount(s, counts[s]!)));

export const countOf = (symbols: readonly SymbolType[]): Partial<Record<SymbolType, number>> => {
  const counts: Partial<Record<SymbolType, number>> = {};
  for (const sym of symbols) counts[sym] = (counts[sym] ?? 0) + 1;
  return counts;
};

/** What a card is good for. */
export function cardText(card: PlayerCard): string {
  if (card.eventId) return EVENT_CARDS[card.eventId].description;
  const kinds = [...new Set(card.symbols)];
  const more = `1 ${kinds.length > 1 ? `${SYMBOL_META[card.symbols[0]].label} ` : ''}more in ${regionInText(card.region!)}`;
  return kinds.length > 1
    ? `Pays ${kinds.map((sym) => symbolCount(sym, 1)).join(' or ')} for a quest. Traded in a Haven, it gives both, and ${more}.`
    : `Pays ${symbolsInText(countOf(card.symbols))} for a quest. Traded in a Haven, it gives the same, and ${more}.`;
}

export const questWon = (def: ObjectiveDef): string =>
  andList([`${def.hopeReward} Hope`, ...(def.tokenReward ? [symbolCount(def.tokenReward, 1)] : [])]);

/** Where a quest is done, and what it needs. */
export function questText(def: ObjectiveDef): string {
  const needs = [
    ...(def.requiresMinFriendlyTroops ? [`${def.requiresMinFriendlyTroops} of our troops`] : []),
    ...(def.requiresNoShadowAtLocation ? ['no enemy'] : []),
  ];
  const who = def.isFinal ? 'When all other quests are done, bring Frodo and Sam to Mount Doom' : `At ${placeInText(def.location)}${needs.length ? `, with ${andList(needs)} there` : ''}`;
  return `${who}${def.isFinal ? ' and' : ':'} pay ${symbolsInText(def.requiredSymbols)}.`;
}

/** `{2}` in a text stands for the person in seat 2, who reads "you" on their own device. */
export function forReader(text: string, names: readonly string[], me: number | null): string {
  const read = text.replace(/\{(\d+)\}/g, (_, seat: string) => (Number(seat) === me ? 'you' : names[Number(seat)] ?? 'somebody'));
  return capital(read);
}

/** What one of the next Shadow cards will do, with the map as it is now. */
export function shadowCardText(state: FateGameState, card: ShadowCard, march: boolean): string {
  const { targetLocation: at, region, marchCount, spawnCount } = card;
  const here = state.locations[at].shadowTroops;
  const next = LOCATIONS[at].battleLineNext;
  const more = [
    ...(!march && card.moveNazgul ? ['a Nazgûl flies toward Frodo'] : []),
    ...(card.eyeMovesHere && state.eyeRegion !== region ? [`the Eye turns to ${regionInText(region)}`] : []),
  ];
  const go = Math.min(here, Math.max(1, marchCount));
  const told = march && here > 0 && next ? `${enemies(go)} ${go === 1 ? 'marches' : 'march'} from ${placeInText(at)} to ${placeInText(next)}`
    : `${newEnemies(!march ? spawnCount : here > 0 ? 1 : Math.max(1, marchCount))} at ${placeInText(at)}`;
  return `${andList([told, ...more])}.`;
}

export function newsInText(news: StoryNews): string {
  switch (news.kind) {
    case 'card': {
      const told: string[] = [];
      if (news.to !== news.from) {
        told.push(`${enemies(news.count)} marched from ${placeInText(news.from)} to ${placeInText(news.to)}.`);
        if (news.lost) told.push(`In the fight there, ${enemies(news.lost)} and ${news.lost} of our troops fell.`);
      } else if (news.count) {
        told.push(`${news.march ? 'nobody marched, but ' : ''}${newEnemies(news.count)} came to ${placeInText(news.to)}.`);
      }
      if (news.nazgul) {
        const { from, to } = news.nazgul;
        told.push(from === to ? 'The Nazgûl circle above Frodo and Sam.' : `A Nazgûl flew from ${regionInText(from)} to ${regionInText(to)}.`);
      }
      if (news.eye) told.push(`The Eye turned to ${regionInText(news.eye)}.`);
      if (news.hopeLost) told.push(`No enemy piece was left to place: ${news.hopeLost} Hope lost.`);
      return told.join(' ');
    }
    case 'darken': {
      const told = [`The Eye and a Nazgûl went to ${regionInText(news.region)}.`];
      if (news.count) told.push(`${newEnemies(news.count)} came to ${placeInText(news.place)}.`);
      if (news.found) told.push(news.shielded ? 'Frodo and Sam were there, but they were protected.' : `Frodo and Sam were there: ${news.hopeLost} Hope lost.`);
      else if (news.hopeLost) told.push(`${news.hopeLost} Hope lost.`);
      return told.join(' ');
    }
    case 'fallen':
      return `${placeInText(news.place)} fell: no troops were left there. 2 Hope lost.`;
    case 'freed':
      return `${heroInText(news.hero)} freed ${placeInText(news.place)}. It is a Haven now${news.hope ? `: ${news.hope} Hope won` : ''}.`;
    case 'quest': {
      const won = andList([...(news.hope ? [`${news.hope} Hope`] : []), ...(news.token ? [symbolCount(news.token, 1)] : [])]);
      return `${heroInText(news.hero)} finished the quest ${OBJECTIVES[news.quest].title}${won ? `: ${won} won` : ''}.`;
    }
    case 'battle': {
      const { shadowRemoved, friendlyRemoved, nazgulPushed, locationId } = news.battle;
      const fell = [...(shadowRemoved ? [enemies(shadowRemoved)] : []), ...(friendlyRemoved ? [`${friendlyRemoved} of our troops`] : [])];
      return `Battle at ${placeInText(locationId)}: ${fell.length ? andList(fell) : 'nobody'} fell.${nazgulPushed ? ' Éowyn drove a Nazgûl back to Mordor.' : ''}`;
    }
    case 'search': {
      const { search } = news;
      const place = placeInText(search.locationId);
      const told = search.usedOneRing ? `Frodo wore the Ring at ${place}, and nobody found him.`
        : search.hopeLost ? `The Eye found Frodo and Sam at ${place}: ${search.hopeLost} Hope lost.`
        : `Nobody found Frodo and Sam at ${place}.`;
      return `${told}${search.nazgulRecalled ? ' A Nazgûl flew away toward Mordor.' : ''}`;
    }
  }
}
