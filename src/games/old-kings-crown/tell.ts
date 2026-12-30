import type { CountRow } from '../../hub/finalCount';
import { listNames, personOf } from '../../hub/words';
import { ASSET_BASE } from './data';
import {
  clashCards,
  clashSide,
  count,
  currentRegion,
  getCardLore,
  getCardTraits,
  getCardVotes,
  hasText,
  inRegion,
  theRegion,
  isCardBlankedInRegion,
  named,
  playerOf,
  supportersIn,
  usualSlots,
  whoMustAct,
} from './rules';
import type { BidReport, CardInstance, InfluenceSource, OkcPlayerState, OkcState, Question, RegionId } from './types';

/* The game in plain words. Every line on the table is made here, and read as "you" by whoever it is about. */

export const capital = (text: string): string => (text ? text[0].toUpperCase() + text.slice(1) : text);

export interface Words {
  /** "You" or a name, for the start of a sentence. */
  name: (id: string) => string;
  /** "you" or a name, for the middle of a sentence. */
  low: (id: string) => string;
  /** "your" or "Rose’s". */
  whose: (id: string) => string;
  /** A line of the chronicle, with the players in it. */
  read: (text: string) => string;
}

/** `youId`: who holds this device; null for somebody who watches, and where several people share it. */
export function wordsFor(players: readonly Pick<OkcPlayerState, 'id' | 'name'>[], youId: string | null): Words {
  const person = (id: string) => personOf(players.find((p) => p.id === id)?.name ?? 'Somebody', id === youId);
  return {
    name: (id) => person(id).name,
    low: (id) => person(id).low,
    whose: (id) => person(id).whose,
    read: (text) =>
      text.replace(/\{(\w+)('s)?(?:\|([^|}]*)\|([^|}]*))?\}/g, (_, id, whose, others, you, at) => {
        if (others !== undefined) return id === youId ? you : others;
        const word = whose ? person(id).whose : person(id).low;
        return id === youId && /(^|[.!?]\s*)$/.test(text.slice(0, at)) ? capital(word) : word;
      }),
  };
}

/** Two letters for each player. Max and Marta are MX and MR, because a phone has no room for the names. */
export function badgeLetters(names: readonly string[]): string[] {
  const all = names.map((n) => [...n.trim().toUpperCase()]);
  return all.map((mine, i) => {
    const alike = all.filter((other, j) => j !== i && other[0] === mine[0] && other[1] === mine[1]);
    const at = alike.length ? mine.findIndex((c, k) => k > 1 && alike.every((other) => other[k] !== c)) : 1;
    return `${mine[0] ?? '?'}${mine[at > 0 ? at : 1] ?? ''}`;
  });
}

const MONTHS: Partial<Record<OkcState['phase'], string>> = {
  spring_bids: 'Spring: the bids',
  spring_resolve_bids: 'Spring: the bids',
  spring_heralds: 'Spring: Heralds',
  spring_region_cards: 'Spring: hidden cards',
  spring_actions: 'Spring: supporters',
  summer_clash_order: 'Summer',
  autumn_actions: 'Autumn',
  game_over: 'The end',
};
/** Where in the year the match is, in a few letters. */
export const stageName = (state: OkcState): string =>
  MONTHS[state.phase] ?? `Summer: battle ${state.currentClashIndex + 1} of 3`;

/** Who takes part in a battle: whoever has cards or supporters there. */
export const fightersIn = (state: OkcState, region: RegionId): string[] =>
  state.orderTrack.filter(
    (id) => state.regionCards[region].some((rc) => rc.ownerId === id) || supportersIn(state, region, id) > 0,
  );

/** "You 5, Rose 8", with the cards that lie open. */
export function strengthWords(state: OkcState, region: RegionId, words: Words): string {
  const tied = (state.tieRound ?? 0) > 0;
  const ids = tied ? [...new Set(clashCards(state, region).map((rc) => rc.ownerId))] : fightersIn(state, region);
  return capital(ids.map((id) => `${words.low(id)} ${clashSide(state, region, id).total}`).join(', '));
}

/** What is different in this region, for everybody to see. */
export function regionNotes(state: OkcState, region: RegionId, words: Words): string[] {
  const notes: string[] = [];
  if (state.martialLawRegions.includes(region) && !state.supportersUsedClashRegions.includes(region)) {
    const by = state.martialLawBy?.[region];
    notes.push(`Martial Law: until the battle nobody${by ? ` but ${words.low(by)}` : ''} can change anything here.`);
  }
  const eye = clashCards(state, region).some(
    (rc) =>
      rc.revealed &&
      hasText(rc.card, 'gathering_adv_ritual_eye') &&
      !isCardBlankedInRegion(state, rc.ownerId, rc.card, region),
  );
  if (eye) notes.push('Ritual of the Eye: the lowest strength wins here!');
  return notes;
}

// ---------------------------------------------------------------------------
// Whose turn it is, and what to do

export interface OnScreen {
  /** Several people share this device, so nobody is simply "you". */
  shared?: boolean;
  /** The hand card that is picked. */
  card?: CardInstance;
  /** Hidden cards that have a region already, and how many are needed. */
  laid?: number;
  /** The place that is picked for the Herald: "the Castle". */
  place?: string;
  /** Regions that are in order already. */
  ordered?: number;
  /** What this player is asked out of turn: "Royal Seal". */
  question?: string;
  /** A power is open below. */
  using?: boolean;
  /** Something can be used right now. */
  powers?: boolean;
  /** There is enough Lore for something. */
  buys?: boolean;
  /** The bid is strong enough for a Kingdom card of somebody else. */
  steals?: boolean;
  counted?: boolean;
}

const waitingFor = (names: string[]) => `Waiting for ${listNames(names)}.`;

function questionOfOthers(state: OkcState, q: Question, name: string): string {
  switch (q.kind) {
    case 'royal_seal':
      return `${name} is thinking about the bids.`;
    case 'raided':
      return `${name} decides which cards to discard.`;
    case 'necropolis':
      return `${name} is in the Necropolis and may discard cards.`;
    case 'powder':
      return `${name} takes Influence or Lore for the Black Powder Ploy.`;
    case 'spy':
    case 'innkeeper':
      return `${name} looks at the hidden cards ${inRegion(q.region)}.`;
    case 'foragers':
      return `${name} looks at five Kingdom cards and takes one.`;
    case 'enchantress':
      return `${name} may take a card from the Great Road.`;
    case 'tourney': {
      const names = state.questions!.filter((x) => x.kind === 'tourney').map((x) => playerOf(state, x.playerId).name);
      return `Grand Tourney: everybody sends a card. ${waitingFor(names)}`;
    }
    case 'reward':
      return `${name} chooses a reward.`;
    case 'queen':
      return `${name} sends cards to the councils.`;
    case 'turn_order':
      return `${name} sets the turn order of this year.`;
  }
}

/** What the others do, for somebody who waits or watches. */
function waitingLine(state: OkcState, meId: string | null, words: Words): string {
  const act = whoMustAct(state);
  const name = (id: string) => {
    const p = playerOf(state, id);
    return p.standIn ? `The computer (for ${words.low(id)})` : words.name(id);
  };
  const names = act.map(name);
  const now = names[0] ?? 'Somebody';
  const me = state.players.find((p) => p.id === meId);
  const order = state.orderTrack.filter((id) => !playerOf(state, id).passedStep);
  const next = order[1] === meId ? ' You are next.' : '';
  if (state.questions?.length) {
    const q = state.questions.find((x) => x.playerId === act[0]) ?? state.questions[0];
    return questionOfOthers(state, q, now);
  }
  const region = currentRegion(state);
  switch (state.phase) {
    case 'spring_bids':
      if (!me) return `The secret bids. ${waitingFor(names)}`;
      return `${me.bidCard ? 'Your bid is in.' : 'You have no card to bid this year.'} ${waitingFor(names)}`;
    case 'spring_resolve_bids': {
      const at = state.bidQueue.findIndex((b) => b.playerId === meId);
      const mine = at > 0 ? ` Your ${state.bidQueue[at].effectiveStrength} ${at === 1 ? 'is next' : 'comes later'}.` : '';
      return `${now} bid ${state.bidQueue[0]?.effectiveStrength ?? 0} and chooses now.${mine}`;
    }
    case 'spring_heralds':
      return `${now} is sending the Herald to a place.${next}`;
    case 'spring_region_cards':
      return `${me ? 'Your cards lie hidden.' : 'Everybody lays hidden cards.'} ${waitingFor(names)}`;
    case 'spring_actions':
      return `${now} is sending supporters to the regions.${next}`;
    case 'summer_clash_order':
      return `${now} decides in which order the regions fight.`;
    case 'summer_clash_day':
      return `${strengthWords(state, region!, words)}. ${now} may still change something.`;
    case 'summer_clash_tiebreak':
      return `A tie at ${state.clashReport?.sides.find((s) => state.tiedPlayerIds.includes(s.playerId))?.total ?? 0}. ${now} may add one more card.`;
    case 'summer_claim_reward':
      return `${now} won ${inRegion(region!)} and takes one of its two places.`;
    default:
      return `${now} is taking an autumn turn.${next || (order.length === 1 ? ' Then winter comes.' : '')}`;
  }
}

/** What a hand card is good for in autumn. */
function autumnCard(state: OkcState, me: OkcPlayerState, card: CardInstance): string {
  const votes = me.governedThisRound ? 0 : getCardVotes(state, me, card);
  const lore = me.journeyedThisRound ? 0 : getCardLore(state, me, card);
  const after = getCardTraits(state, me, card).includes('pathfinder') ? 'it comes back later' : 'then it is lost';
  const ways = [
    ...(votes ? [`to a council (${count(votes, 'vote')}, it stays there)`] : []),
    ...(lore ? [`on a journey (${lore} Lore, ${after})`] : []),
  ];
  return ways.length ? `${named(card)}: ${ways.join(', or ')}?` : `${named(card)} has nothing left to do this autumn.`;
}

/** What this player has to do now. */
function myLine(state: OkcState, me: OkcPlayerState, words: Words, on: OnScreen): string {
  if (state.questions?.length) return `Your decision: ${on.question ?? 'answer below'}.`;
  if (on.using) return 'Decide below, or close it with the cross.';
  const region = currentRegion(state);
  switch (state.phase) {
    case 'spring_bids':
      return on.card
        ? `Bid ${named(on.card)}? The strongest bid chooses first.`
        : 'Bid for the cards on the Great Road: tap one of your cards. The strongest bid chooses first.';
    case 'spring_resolve_bids': {
      const mine = state.bidQueue[0]?.effectiveStrength ?? 0;
      const first = state.bidReport?.bids[0]?.playerId === me.id;
      return `You bid ${mine}${first ? ', the strongest' : ' and choose now'}: take a Kingdom card${on.steals ? ', steal one,' : ''} or take nothing.${usualSlots(me).length >= 2 ? ' You hold two already.' : ''}`;
    }
    case 'spring_heralds':
      return on.place
        ? `Send your Herald to ${on.place}?`
        : 'Tap the place you hope to win. Your Herald brings 1 more Influence there.';
    case 'spring_region_cards': {
      const need = Math.min(3, me.hand.length);
      if ((on.laid ?? 0) >= need) return need === 1 ? 'Your card is placed. Confirm, or change it.' : `All ${need} are placed. Confirm, or tap one to change it.`;
      if (on.card) return `${named(on.card)}: in which region does it fight?`;
      return `${need < 3 ? `You have only ${need === 1 ? 'one card' : 'two cards'}. ` : ''}Lay one hidden card in each region: tap a card. ${on.laid ?? 0} of ${need} so far.`;
    }
    case 'spring_actions':
      return me.supportersReady > 0
        ? `${count(me.supportersReady, 'supporter')} ready: send ${me.supportersReady > 1 ? 'some' : 'it'} with +. Each is 1 strength.`
        : 'No supporters left. Use a spring power, or end your spring turn.';
    case 'summer_clash_order':
      return on.ordered === 3
        ? 'Is that the order you want?'
        : `You decide the order of the battles: tap the region that fights ${['first', 'second', 'third'][on.ordered ?? 0]}.`;
    case 'summer_clash_day':
      return `${strengthWords(state, region!, words)}. ${on.powers ? 'Change something with a power, or pass.' : 'You cannot change anything here: pass.'}`;
    case 'summer_clash_tiebreak':
      return on.card
        ? `Add ${named(on.card)}? Only the new cards count now.`
        : `A tie at ${state.clashReport?.sides.find((s) => s.playerId === me.id)?.total ?? 0}! Add one hand card, or nothing. Then only the new cards count.`;
    case 'summer_claim_reward':
      return `You won ${inRegion(region!)}! Take one of its two places.`;
    default: {
      if (on.card) return autumnCard(state, me, on.card);
      const left = [
        ...(!me.governedThisRound && me.hand.some((c) => getCardVotes(state, me, c) > 0) ? ['one card to a council'] : []),
        ...(!me.journeyedThisRound && me.hand.some((c) => getCardLore(state, me, c) > 0) ? ['one card on a journey'] : []),
      ];
      const lore = on.buys ? `You have ${me.lore} Lore to spend. ` : '';
      return left.length ? `${lore}Send ${listNames(left)}: tap a hand card.` : `${lore}${on.powers ? 'Use a power, or end' : 'End'} your autumn turn.`;
    }
  }
}

/** Always in sight: whose turn it is, and what this player does now. */
export function turnLine(state: OkcState, meId: string | null, words: Words, on: OnScreen = {}): string {
  if (state.phase === 'game_over') {
    if (!on.counted || !state.winnerId) return 'The last winter is over. Now the Influence is counted.';
    const me = !on.shared && meId !== state.winnerId ? state.players.find((p) => p.id === meId) : undefined;
    return `${words.name(state.winnerId)} won the crown with ${playerOf(state, state.winnerId).influence} Influence${me ? `, you have ${me.influence}` : ''}.`;
  }
  const me = state.players.find((p) => p.id === meId);
  if (me && !me.isAi && whoMustAct(state).includes(me.id)) return `${on.shared ? `${me.name}: ` : ''}${myLine(state, me, words, on)}`;
  return `${me || on.shared ? '' : 'You are watching. '}${waitingLine(state, on.shared ? null : meId, words)}`;
}

// ---------------------------------------------------------------------------
// What has happened

/** More than this nobody reads. */
const MOST_NEWS = 14;
/** The map, the big moments and the final count show this. */
const PLAIN_TO_SEE = /^(Battle \d of 3|All hidden cards|Autumn begins)|the Old King’s Crown with/;

/**
 * Everything since the last move of this player, the newest first. What happened to them comes before the rest,
 * except for battles: those are told as a scene.
 */
export function newsFor(state: OkcState, meId: string | null, words: Words): string[] {
  const news = [];
  for (let i = state.log.length - 1; i >= 0 && news.length < MOST_NEWS; i--) {
    const entry = state.log[i];
    if (entry.by === meId && !entry.about?.includes(meId!)) {
      if (news.length === 0 && !PLAIN_TO_SEE.test(entry.text)) news.push(entry);
      break;
    }
    if (!PLAIN_TO_SEE.test(entry.text)) news.push(entry);
  }
  const mine = news.find((e) => e.by && e.by !== meId && meId && e.about?.includes(meId) && !/won the battle/.test(e.text));
  return (mine ? [mine, ...news.filter((e) => e !== mine)] : news).map((e) => words.read(inShort(e.text)));
}

const REWARD = /^\{\w+\} took [^:]+: \d+ Influence/;
/** "Rose took the Castle: 3 Influence." Where it came from is only in the chronicle. */
const inShort = (text: string): string => (REWARD.test(text) ? text.replace(/, \d[^.]*\./, '.') : text);

export interface BigMoment { id: string; title: string; text: string }

const newest = (state: OkcState, starts: RegExp) =>
  [...state.log].reverse().find((e) => e.round >= state.round - 1 && starts.test(e.text))?.text;

/** A new year, a new season, the next battle: told across the table. */
export function momentOf(state: OkcState, words: Words): BigMoment {
  const { round, maxRounds, phase } = state;
  const last = round === maxRounds;
  if (phase === 'autumn_actions') {
    return {
      id: `${round} autumn`,
      title: last ? 'The last autumn' : 'Autumn',
      text: `${lastReward(state, words)}In turn order, everybody may send a card to a council and one on a journey, and spend Lore.${last ? ' Then the Influence is counted.' : ''}`,
    };
  }
  if (phase === 'summer_clash_order') {
    const by = state.activePlayerId;
    return {
      id: `${round} summer`,
      title: 'Summer: three battles',
      text: `One in each region. ${words.name(by)} ${words.name(by) === 'You' ? 'decide' : 'decides'} which comes first.`,
    };
  }
  const region = currentRegion(state);
  if (region) {
    const again = state.tieRound ?? 0;
    const told = newest(state, again ? /^New cards (in|on) / : /^Battle \d of 3/) ?? '';
    const cards = capital(words.read(told.slice(told.indexOf(': ') + 2)));
    return {
      id: `${round} battle ${state.currentClashIndex} ${again}`,
      title: again ? `${capital(theRegion(region))}: new cards only` : `Battle ${state.currentClashIndex + 1} of 3: ${theRegion(region)}`,
      text: `${again ? '' : lastReward(state, words)}${cards}`,
    };
  }
  const winter = round > 1 ? newest(state, /^Winter: /)?.replace('Winter: the cards on the map go', 'In winter the cards on the map went') : undefined;
  return {
    id: `${round} year`,
    title: last ? 'The last year!' : `Year ${round} of ${maxRounds}`,
    text: `${winter ? `${words.read(winter)} ` : ''}Turn order: ${state.orderTrack.map(words.low).join(', ')}.${last ? ' Whoever has the most Influence after this winter wins.' : ''}`,
  };
}

/** What the winner of the battle before took, because the next battle begins at once. */
function lastReward(state: OkcState, words: Words): string {
  const at = state.log.map((e) => REWARD.test(e.text)).lastIndexOf(true);
  const fought = state.log.map((e) => /won the battle|nobody wins there|without a winner/.test(e.text)).lastIndexOf(true);
  return at <= fought || state.log[at].round !== state.round ? '' : `${words.read(inShort(state.log[at].text))} `;
}

/** "You choose first, then Rose." */
export function choosingOrder({ bids }: BidReport, words: Words): string {
  const [first, ...rest] = bids.map((b) => b.playerId);
  if (!first) return 'Nobody made a bid.';
  const you = words.name(first) === 'You';
  return `${words.name(first)} ${you ? 'choose' : 'chooses'} first${rest.length ? `, then ${rest.map(words.low).join(', then ')}` : ''}.`;
}

// ---------------------------------------------------------------------------
// The end

const SOURCES: { id: InfluenceSource; label: string; note: string; image: string }[] = [
  { id: 'places', label: 'Places', note: 'Rewards of the places, mostly for won battles', image: `${ASSET_BASE}/tokens/token-influence.webp` },
  { id: 'heralds', label: 'Heralds', note: '1 more when your Herald stood on the place you took', image: `${ASSET_BASE}/tokens/meeple-herald.webp` },
  { id: 'relics', label: 'Council of Relics', note: 'Votes that were cashed in', image: `${ASSET_BASE}/sliced/kingdom_cards/8.webp` },
  { id: 'kingdom', label: 'Kingdom cards', note: 'What your Kingdom cards brought or cost', image: `${ASSET_BASE}/sliced/kingdom_cards/12.webp` },
  { id: 'people', label: 'Your people', note: 'From their cards, Tactics, headquarters and Favour', image: `${ASSET_BASE}/tokens/token-kingdoms-favour.webp` },
  { id: 'lore', label: 'Lore at the end', note: '1 for every 2 Lore, once your Site of Power is empty', image: `${ASSET_BASE}/tokens/token-lore.webp` },
  { id: 'earlier', label: 'Until now', note: 'What you had before', image: `${ASSET_BASE}/tokens/token-influence.webp` },
];

/** The final count, source by source. The rows add up to exactly the Influence of each player. */
export const finalRows = (state: OkcState): CountRow[] =>
  SOURCES.map(({ id, label, note, image }) => ({
    label,
    note,
    image,
    points: Object.fromEntries(
      state.players.map((p) => [p.id, p.ledger ? (p.ledger[id] ?? 0) : id === 'earlier' ? p.influence : 0]),
    ),
  }));

/** Why somebody won although another player has as much Influence. */
export function tieReason(state: OkcState, words: Words): string | undefined {
  if (!state.tieBrokenBy || !state.winnerId) return undefined;
  const name = words.name(state.winnerId);
  const you = name === 'You';
  const why = {
    crown: `${you ? 'have' : 'has'} The Once Crown`,
    favour: `${you ? 'hold' : 'holds'} the Kingdom’s Favour`,
    order: `${you ? 'stand' : 'stands'} first in the turn order`,
  }[state.tieBrokenBy];
  return `A tie! ${name} ${why}, and that decides it`;
}
