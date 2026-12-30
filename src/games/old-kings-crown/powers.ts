/**
 * Everything a card, a Tactic, a headquarters, a council or a place lets a player do.
 *
 * A power never picks for the player: it asks step by step (`steps`), and only then does something
 * (`apply`). The table shows the steps, the computer answers them by `worth`, and the engine checks
 * every pick against them. The same goes for questions the match asks by itself (`q:<id>`).
 */
import { nextStateRandom, shuffleArray } from '../../hub/random';
import {
  ALL_KINGDOM_CARDS,
  COUNCIL_IDS,
  COUNCIL_INFO,
  FACTION_CARDS,
  FACTIONS,
  HQ_CARDS,
  LOCATION_ORDER,
  LOCATIONS,
  REGION_IDS,
  REGIONS,
  REWARD_SHORT,
  TACTICS,
  COMMAND_WORDS,
} from './data';
import {
  activeCards,
  afterAcquiring,
  ask,
  atPlace,
  changeHandSize,
  clashCards,
  clean,
  clearCouncil,
  councilName,
  count,
  currentRegion,
  drawCards,
  emptySlot,
  ensureKingdomDeck,
  fillSlot,
  gainInfluence,
  getCardCommands,
  getCardLore,
  getCardTraits,
  getCardVotes,
  getCouncilVotes,
  getEffectiveCardDef,
  goOnJourney,
  hasText,
  inRegion,
  theRegion,
  kindOf,
  laterRegions,
  leaveCouncil,
  list,
  markersCount,
  lockedFor,
  moveSupporters,
  named,
  needsRoom,
  newCard,
  placedCards,
  playerHasHq,
  playerHasKingdom,
  playerOf,
  priceOf,
  reportBids,
  rivalsOf,
  roadCard,
  roadSpaces,
  startChoosing,
  supportersIn,
  takeFrom,
  takeFromMap,
  takeFromRoad,
  tell,
  titleOf,
  toHand,
  TOOTH,
  usualSlots,
  verb,
  who,
  whose,
  whyNotSteal,
} from './rules';
import {
  CardInstance,
  Choice,
  CommandKind,
  CouncilId,
  FactionId,
  LocationId,
  OccupiedKingdomSlot,
  OkcPlayerState,
  OkcState,
  Question,
  RegionId,
  RoadSpace,
  Step,
} from './types';

export type When = 'spring' | 'day' | 'autumn' | 'bids' | 'reward' | 'question';

export interface Power {
  name: string;
  /** What it does, in plain words. */
  text: string;
  when: When;
  used?: boolean;
  /** Why it would do nothing now. */
  blocked?: string | null;
  steps: ((picks: string[][]) => Step)[] | ((picks: string[][]) => Step | null);
  apply: (picks: string[][]) => void;
}
/** What the tables below write down; name and text come from the card. */
type Rule = Omit<Power, 'name' | 'text'>;

// ---------------------------------------------------------------------------
// Steps and choices

/** The picks of a step that was not asked. */
const NONE: string[] = [];
/** A step that has nothing to ask this time answers itself. */
const SKIP: Step = { ask: '', kind: 'option', min: 0, max: 0, choices: [] };

const one = (question: string, kind: Step['kind'], choices: Choice[]): Step => ({
  ask: question,
  kind,
  min: 1,
  max: 1,
  choices,
});
const upTo = (
  max: number,
  question: string,
  kind: Step['kind'],
  choices: Choice[],
  nothing: string,
  min = 0,
): Step =>
  choices.length === 0 || max < 1
    ? SKIP
    : { ask: question, kind, min, max: Math.min(max, choices.length), choices, nothing };

const cardChoice = (card: CardInstance, more: Partial<Choice> = {}): Choice => ({
  id: card.uid,
  label: titleOf(card),
  card: { defId: card.defId, ...(card.copiedDefId ? { copiedDefId: card.copiedDefId } : {}) },
  worth: 1 + getEffectiveCardDef(card).strength,
  ...more,
});
const regionChoice = (id: RegionId, more: Partial<Choice> = {}): Choice => ({
  id,
  label: REGIONS.find((r) => r.id === id)!.name,
  region: id,
  ...more,
});
const placeChoice = (id: LocationId, more: Partial<Choice> = {}): Choice => ({
  id,
  label: LOCATIONS[id].name,
  place: id,
  ...more,
});
const councilChoice = (state: OkcState, me: OkcPlayerState, id: CouncilId, more: Partial<Choice> = {}): Choice => ({
  id,
  label: councilName(id),
  council: id,
  note: `You have ${count(getCouncilVotes(state, id, me.id), 'vote')} there`,
  ...more,
});
const kingdomChoice = (id: string, more: Partial<Choice> = {}): Choice => ({
  id,
  label: ALL_KINGDOM_CARDS[id].title,
  kingdom: id,
  ...more,
});

const lost = (player: OkcPlayerState) => player.lost.map((c) => ({ owner: player, card: c }));
/** On the cards the Lost Pile is one common pile. */
const allLost = (state: OkcState) => state.players.flatMap(lost);

/** My cards in a council or on a Kingdom card. */
function mineElsewhere(state: OkcState, me: OkcPlayerState) {
  return [
    ...COUNCIL_IDS.flatMap((council) =>
      state.councils[council].flatMap((entry) =>
        entry.ownerId === me.id && entry.card
          ? [{ card: entry.card, note: councilName(council), council, put: (card: CardInstance) => void (entry.card = card) }]
          : [],
      ),
    ),
    ...me.occupiedKingdom.flatMap((slot) =>
      slot.occupyingCard
        ? [
            {
              card: slot.occupyingCard,
              note: `on ${ALL_KINGDOM_CARDS[slot.kingdomDefId].title}`,
              council: undefined,
              put: (card: CardInstance) => void (slot.occupyingCard = card),
            },
          ]
        : [],
    ),
  ];
}

/** A card can only sit in a council when it has a vote. */
const fits = (state: OkcState, me: OkcPlayerState, card: CardInstance, council?: CouncilId) =>
  !council || getCardVotes(state, me, card) > 0;

const supporterChoices = (state: OkcState, me: OkcPlayerState, from: (RegionId | 'lost')[]): Choice[] =>
  from.flatMap((place) =>
    Array.from({ length: place === 'lost' ? me.supportersLost : supportersIn(state, place, me.id) }, (_, i) => ({
      id: `${place}:${i}`,
      label: place === 'lost' ? 'From the lost pile' : `From ${theRegion(place)}`,
      worth: place === 'lost' ? 2 : 1,
      ...(place === 'lost' ? {} : { region: place }),
    })),
  );
const takeSupporters = (state: OkcState, me: OkcPlayerState, picks: string[], to: RegionId | 'ready') => {
  for (const pick of picks) moveSupporters(state, me.id, pick.split(':')[0] as RegionId | 'lost', to);
};

const numberOf = (question: string, most: number, thing: string, none: string, least = 0): Step => ({
  ...one(
    question,
    'option',
    Array.from({ length: most + 1 - least }, (_, i) => most - i).map((n) => ({
      id: String(n),
      label: n === 0 ? none : n === most && most > 1 ? `All ${n} ${thing}s` : count(n, thing),
      worth: n,
    })),
  ),
});

// ---------------------------------------------------------------------------
// Getting a Kingdom card: the same questions wherever it comes from

const siteItems = (player: OkcPlayerState) => [...player.siteOfPowerCards, ...player.siteOfPowerHqs];
const siteTitle = (id: string) => FACTION_CARDS[id]?.title ?? HQ_CARDS[id].title;
const cheapest = (player: OkcPlayerState) => {
  const least = Math.min(...siteItems(player).map(priceOf));
  return siteItems(player).filter((id) => priceOf(id) === least);
};

function acquireStep(state: OkcState, me: OkcPlayerState, kingdomId: string, moonshine = false): Step {
  const def = ALL_KINGDOM_CARDS[kingdomId];
  if (!def) return SKIP;
  if (def.acquireMode === 'occupy' && !moonshine && needsRoom(me)) {
    return one(
      'You can hold two Kingdom cards. Which one goes?',
      'kingdom',
      usualSlots(me).map((s) =>
        kingdomChoice(s.kingdomDefId, { note: `${titleOf(s.occupyingCard!)} comes back to your hand`, worth: 1 }),
      ),
    );
  }
  if (def.acquireMode === 'region') {
    return one(`In which region does ${def.title} lie?`, 'region', REGION_IDS.map((r) => regionChoice(r)));
  }
  if (def.acquireMode === 'location') {
    return one(`On which place does ${def.title} stand?`, 'place', LOCATION_ORDER.map((l) => placeChoice(l)));
  }
  if (kingdomId === 'kg_the_beacon' && cheapest(me).length > 1) {
    return one(
      'These are the cheapest cards of your Site of Power. Which one do you take?',
      'option',
      cheapest(me).map((id) => ({
        id,
        label: siteTitle(id),
        note: FACTION_CARDS[id]?.rulesText ?? HQ_CARDS[id]?.rulesText,
        ...(FACTION_CARDS[id] ? { card: { defId: id } } : {}),
      })),
    );
  }
  return SKIP;
}

function takeSiteItem(state: OkcState, me: OkcPlayerState, seller: OkcPlayerState, id: string) {
  if (HQ_CARDS[id]) {
    seller.siteOfPowerHqs = seller.siteOfPowerHqs.filter((x) => x !== id);
    me.hqs.push({ defId: id, markers: HQ_CARDS[id].setupMarkers ?? 0 });
    return;
  }
  seller.siteOfPowerCards = seller.siteOfPowerCards.filter((x) => x !== id);
  toHand(state, me, newCard(state, id, me.id));
  if (id === 'nobility_adv_queen_long_ago' && queenCards(state, me).length > 0) {
    ask(state, { kind: 'queen', playerId: me.id });
  }
}
const queenCards = (state: OkcState, me: OkcPlayerState) =>
  [...me.lost, ...me.discard].filter((c) => getCardVotes(state, me, c) > 0);

/** `card` pays for the Kingdom card: it stands on it, or goes to the discard pile. */
function acquire(
  state: OkcState,
  me: OkcPlayerState,
  kingdomId: string,
  card: CardInstance,
  pick: string | undefined,
  { moonshine = false, how, about }: { moonshine?: boolean; how: string; about?: string[] },
) {
  const def = ALL_KINGDOM_CARDS[kingdomId];
  const say = (more = '') => tell(state, `${who(me)} ${how} ${def.title}${more}.`, { by: me, about });
  if (def.acquireMode === 'occupy') {
    say(pick ? ` and gave up ${ALL_KINGDOM_CARDS[pick].title}` : '');
    fillSlot(state, me, kingdomId, card, { giveBack: pick, moonshine });
    return;
  }
  if (def.acquireMode === 'instant') {
    state.kingdomDiscard.push(kingdomId);
    if (kingdomId === 'kg_the_beacon') {
      me.discard.push(clean(card));
      const id = pick ?? cheapest(me)[0];
      say(id ? `: ${siteTitle(id)} is ${verb(me, 'theirs', 'yours')} for free` : ', but the Site of Power is empty');
      if (id) takeSiteItem(state, me, me, id);
    } else {
      me.burned.push(clean(card));
      if (kingdomId === 'wkg_a_last_gift') {
        changeHandSize(me, 2);
        say(`: the hand size is ${me.handSize} now`);
      } else {
        const gained = gainInfluence(state, me, Math.max(1, 7 - state.round), 'kingdom');
        say(`: ${gained} Influence`);
      }
    }
  } else {
    me.discard.push(clean(card));
    if (def.acquireMode === 'supply') {
      me.supplyKingdom.push({ defId: kingdomId });
      say();
    } else if (def.acquireMode === 'region') {
      state.regionAttachments[pick as RegionId].push({ defId: kingdomId, ownerId: me.id });
      say(` and laid it ${inRegion(pick as RegionId)}`);
    } else {
      state.locationAttachments[pick as LocationId].push({ defId: kingdomId, ownerId: me.id });
      say(` and set it on ${atPlace(pick as LocationId)}`);
    }
  }
  afterAcquiring(state, me, kingdomId);
}

/** How much the computer wants a Kingdom card. */
export function wants(state: OkcState, me: OkcPlayerState, id: string): number {
  const left = state.maxRounds - state.round;
  const def = ALL_KINGDOM_CARDS[id];
  const fixed: Record<string, number> = {
    kg_the_beacon: siteItems(me).length > 0 ? 13 : 0,
    wkg_the_sun_vault: 3 * (7 - state.round),
    wkg_a_last_gift: 3 * left,
    wkg_once_crown_found: 14,
    kg_old_kings_signet: 6 + 2 * left,
    kg_white_watchtowers: 8 + left,
    kg_merchants_guild: 6 + 2 * left,
    wkg_golden_caravan: 8 + left,
    kg_ruined_citadel: 11,
    kg_poisoners_ball: 7,
    wkg_sudden_eclipse: 8,
    kg_grand_tourney: 9,
    wkg_the_wyrm: 10,
    wkg_blood_seeking_box: 9 + left,
    kg_remote_bothies: 6 + left,
    kg_monument_builders: 6 + left,
    kg_sword_that_slept: 10,
    kg_mustering_banner: 7 + left,
    wkg_the_laboratory: 6 + left,
    kg_mysterious_benefactor: 2 + left,
    kg_old_kings_eye: 2 + left,
    wkg_islands_in_sky: 3 + left,
  };
  return fixed[id] ?? (def.acquireMode === 'occupy' ? 6 + left / 2 : 5);
}

// ---------------------------------------------------------------------------
// Rewards of places

/** What a place offers besides its Influence. `apply` gets the picks of these steps only. */
function extras(
  state: OkcState,
  me: OkcPlayerState,
  place: LocationId,
  nothing = 'No, nothing more',
): { steps: ((picks: string[][]) => Step)[]; apply: (picks: string[][]) => void; /** Why there is only the Influence. */ none?: string } {
  const fromHandOrMap = (allowed: (c: CardInstance) => number) => [
    ...me.hand.filter((c) => allowed(c) > 0).map((c) => ({ card: c, note: 'in your hand' })),
    ...activeCards(state, me.id)
      .filter(({ rc }) => allowed(rc.card) > 0)
      .map(({ rc, region }) => ({ card: rc.card, note: inRegion(region) })),
  ];
  const take = (uid: string) => takeFrom(me.hand, uid) ?? takeFromMap(state, uid)!.card;
  switch (place) {
    case 'castle': {
      const cards = fromHandOrMap((c) => getCardVotes(state, me, c));
      return {
        none: cards.length ? undefined : 'You have no card with votes right now.',
        steps: [
          () =>
            upTo(
              1,
              'Send one card to a council too?',
              'card',
              cards.map(({ card, note }) => {
                const votes = getCardVotes(state, me, card);
                return cardChoice(card, { note: `${count(votes, 'vote')}, ${note}`, worth: votes - 1 });
              }),
              nothing,
            ),
          ([card]: string[][]) =>
            card?.length
              ? one(
                  'To which council? All other cards there are thrown out.',
                  'council',
                  COUNCIL_IDS.map((id) => {
                    const cardsOf = (mine: boolean) =>
                      state.councils[id].filter((e) => (e.ownerId === me.id) === mine).length;
                    return councilChoice(state, me, id, {
                      note: `${count(cardsOf(false), 'rival card')} and ${cardsOf(true)} of yours would go`,
                      worth: 2 + 2 * cardsOf(false) - 2 * cardsOf(true),
                    });
                  }),
                )
              : SKIP,
        ],
        apply: ([[uid] = NONE, [council] = NONE]: string[][]) => {
          if (!uid) return;
          const hit = [...new Set(state.councils[council as CouncilId].map((e) => e.ownerId))].filter((id) => id !== me.id);
          const card = clean(take(uid));
          clearCouncil(state, council as CouncilId);
          state.councils[council as CouncilId].push({ card, ownerId: me.id });
          tell(
            state,
            `From the Castle ${who(me)} sent ${titleOf(card)} to the ${councilName(council as CouncilId)}. All other cards there were thrown out.`,
            { by: me, about: hit },
          );
        },
      };
    }
    case 'wilderness': {
      const cards = fromHandOrMap((c) => getCardLore(state, me, c));
      return {
        none: cards.length ? undefined : 'You have no card with Lore right now.',
        steps: [
          () =>
            upTo(
              1,
              'Send one card on a journey too?',
              'card',
              cards.map(({ card, note }) => {
                const lore = getCardLore(state, me, card);
                return cardChoice(card, {
                  note: `${lore} Lore, ${note}`,
                  worth: 1 + 2 * lore + (getCardTraits(state, me, card).includes('pathfinder') ? 2 : -0.4 * getEffectiveCardDef(card).strength),
                });
              }),
              nothing,
            ),
        ],
        apply: ([[uid] = NONE]: string[][]) => {
          if (uid) goOnJourney(state, me, take(uid));
        },
      };
    }
    case 'shrine':
      return {
        steps: [
          () =>
            upTo(
              3,
              'Put up to three cards under your deck? The first one you pick lies on top of the others.',
              'card',
              fromHandOrMap(() => 1).map(({ card, note }) =>
                cardChoice(card, { note, worth: note === 'in your hand' ? -1 : getEffectiveCardDef(card).strength }),
              ),
              nothing,
            ),
        ],
        apply: ([uids = []]: string[][]) => {
          if (uids.length === 0) return;
          me.deck.push(...uids.map((uid) => clean(take(uid))));
          tell(state, `At the Shrine ${who(me)} put ${count(uids.length, 'card')} under the deck.`, { by: me });
        },
      };
    case 'necropolis': {
      const most = Math.min(3, me.discard.length, me.handSize - me.hand.length);
      return {
        none: most > 0 ? undefined : me.discard.length ? 'Your hand is full right now.' : 'Your discard pile is empty right now.',
        steps: [
          () =>
            most < 1
              ? SKIP
              : one('Shuffle your discard pile and draw from it?', 'option', [
                  { id: 'draw', label: `Draw ${count(most, 'card')}`, note: 'Then you may throw any hand cards away.', worth: 2 },
                  { id: 'no', label: 'Leave the pile as it is', worth: 0 },
                ]),
        ],
        apply: ([[choice] = NONE]: string[][]) => {
          if (choice !== 'draw') return;
          const n = Math.min(most, me.handSize - me.hand.length);
          me.discard = shuffleArray(me.discard, () => nextStateRandom(state));
          me.hand.push(...me.discard.splice(0, n));
          tell(state, `At the Necropolis ${who(me)} drew ${count(n, 'card')} from the discard pile.`, { by: me });
          ask(state, { kind: 'necropolis', playerId: me.id });
        },
      };
    }
    default:
      return { steps: [], apply: () => {} };
  }
}

/** The Influence and the Favour of a place, by a battle or by a power. `after` is told after the reward itself. */
function gainPlace(state: OkcState, me: OkcPlayerState, place: LocationId, withInfluence: boolean) {
  let influence = withInfluence ? gainInfluence(state, me, LOCATIONS[place].baseInfluence, 'places') : 0;
  if (place === 'harvest_field') {
    state.favourHolderId = me.id;
    state.favourUses = 3;
  }
  const after: (() => void)[] = [];
  const stay: OkcState['locationAttachments'][LocationId] = [];
  for (const attached of state.locationAttachments[place]) {
    const owner = playerOf(state, attached.ownerId);
    const mine = owner.id === me.id;
    if (attached.defId === 'wkg_golden_caravan') {
      influence += gainInfluence(state, me, mine ? 2 : 1, 'kingdom');
      if (mine) {
        const next = LOCATION_ORDER[(LOCATION_ORDER.indexOf(place) + 1) % LOCATION_ORDER.length];
        state.locationAttachments[next].push(attached);
        after.push(() => tell(state, `${whose(me)} Golden Caravan moved on to ${atPlace(next)}.`, { by: me }));
        continue;
      }
    } else if (attached.defId === 'kg_merchants_guild') {
      const gained = gainInfluence(state, owner, 1, 'kingdom');
      if (mine) influence += gained;
      else after.push(() => tell(state, `The Merchants’ Guild there brought ${who(owner)} ${gained} Influence.`, { about: [owner.id] }));
    }
    stay.push(attached);
  }
  state.locationAttachments[place] = stay;
  return { influence, after: () => after.forEach((say) => say()) };
}

const rewardNote = (place: LocationId, withInfluence = true) =>
  [withInfluence ? `${LOCATIONS[place].baseInfluence} Influence` : '', REWARD_SHORT[place]].filter(Boolean).join(' and ') ||
  'nothing';

/** How much a place is worth to the computer. */
export function placeWorth(state: OkcState, me: OkcPlayerState, place: LocationId, withInfluence = true): number {
  const extra: Record<LocationId, number> = {
    castle: 0.8,
    wilderness: 1.2,
    harvest_field: state.favourHolderId === me.id ? 0.3 : 1.6,
    battlefield: 0,
    shrine: 0.3,
    necropolis: Math.min(3, me.discard.length, Math.max(0, me.handSize - me.hand.length)) * 0.5,
  };
  return (withInfluence ? LOCATIONS[place].baseInfluence * 1.5 : 0) + extra[place];
}

function placePower(state: OkcState, me: OkcPlayerState, place: LocationId): Power {
  const region = currentRegion(state);
  const eclipse = Boolean(region && state.regionAttachments[region].some((a) => a.defId === 'wkg_sudden_eclipse'));
  const herald = me.heraldLocation === place && !state.unnaturalAbundanceThisRound;
  const relics = herald
    ? state.councils.relics.flatMap((entry, index) => (entry.ownerId === me.id ? [{ entry, index }] : []))
    : [];
  const robbed = herald ? rivalsOf(state, me.id).filter((rival) => rival.heraldLocation === place && rival.influence > 0) : [];
  const votes = (entry: (typeof relics)[number]['entry']) =>
    entry.card ? getCardVotes(state, me, entry.card) : markersCount(state, me) ? 1 : 0;
  const plan: ReturnType<typeof extras> = eclipse ? { steps: [], apply: () => {} } : extras(state, me, place, 'Only the Influence');
  return {
    name: LOCATIONS[place].name,
    text: [
      eclipse ? 'The Sudden Eclipse takes the reward of this place this year.' : LOCATIONS[place].rewardText,
      herald && `Your Herald brings 1 more Influence${robbed.length ? `, and 1 from ${list(robbed.map((rival) => rival.name))}, whose Herald stands here too` : ''}.`,
      plan.none,
    ].filter(Boolean).join(' '),
    when: 'reward',
    blocked: region && LOCATIONS[place].region === region ? null : 'This place belongs to another region.',
    steps: [
      () =>
        upTo(
          relics.length,
          'Your Herald won here: give up cards in the Council of Relics for 1 Influence per vote?',
          'option',
          relics.map(({ entry, index }) => ({
            id: String(index),
            label: entry.card ? titleOf(entry.card) : 'A marker',
            note: `${count(votes(entry), 'vote')}: ${votes(entry)} Influence`,
            worth: votes(entry),
            ...(entry.card ? { card: { defId: entry.card.defId } } : {}),
          })),
          'Keep them',
        ),
      ...plan.steps.map((step) => (picks: string[][]) => step(picks.slice(1))),
    ],
    apply: ([given = [], ...rest]) => {
      const parts: string[] = [];
      let total = 0;
      if (herald) {
        for (const rival of robbed) gainInfluence(state, rival, -1, 'heralds', false);
        const gained = gainInfluence(state, me, 1 + robbed.length, 'heralds', false);
        total += gained;
        parts.push(`${gained} from the Herald`);
        const cashed = given
          .map(Number)
          .sort((a, b) => b - a)
          .reduce((sum, index) => {
            const worth = votes(state.councils.relics[index]);
            leaveCouncil(state, 'relics', index);
            return sum + gainInfluence(state, me, worth, 'relics');
          }, 0);
        if (cashed) {
          total += cashed;
          parts.push(`${cashed} for votes in the Council of Relics`);
        }
      }
      const reward = eclipse ? null : gainPlace(state, me, place, true);
      if (reward) {
        total += reward.influence;
        parts.unshift(`${reward.influence} for the place`);
      }
      const favour = place === 'harvest_field' && !eclipse ? ` and the Kingdom’s Favour (${FACTIONS[me.faction].favourTitle})` : '';
      tell(
        state,
        `${who(me)} took ${atPlace(place)}: ${total} Influence${favour}${parts.length > 1 ? `, ${list(parts)}` : ''}.${
          robbed.length ? ` ${list(robbed.map(who))} lost 1 to that Herald.` : ''
        }`,
        { by: me, about: robbed.map((rival) => rival.id) },
      );
      reward?.after();
      plan.apply(rest);
      state.clashDone = true;
    },
  };
}

/** What a place brings this player now, with the Herald and everything that stands there, but without its extras. */
export function influenceOf(state: OkcState, me: OkcPlayerState, place: LocationId): number {
  const then = structuredClone(state);
  const mine = playerOf(then, me.id);
  const power = placePower(then, mine, place);
  let picks: string[][] = [];
  for (;;) {
    const next = nextStep(power, picks);
    picks = next.picks;
    if (!next.step) break;
    picks = [...picks, []];
  }
  power.apply(picks);
  return mine.influence - me.influence;
}

// ---------------------------------------------------------------------------
// Commands on the cards

const mark = (card: CardInstance, command: CommandKind) => {
  card.usedCommandsThisRound = [...(card.usedCommandsThisRound ?? []), command];
};

function commandPower(state: OkcState, me: OkcPlayerState, command: CommandKind, uid: string): Power | null {
  const placed = placedCards(state, me.id).find(({ rc }) => rc.card.uid === uid);
  const inHand = me.hand.find((c) => c.uid === uid);
  const card = placed?.rc.card ?? inHand;
  if (!card || !getCardCommands(state, me, card, placed?.region).includes(command)) return null;
  const words = COMMAND_WORDS[command];
  const title = titleOf(card);
  const used = card.usedCommandsThisRound ?? [];
  const base = { name: `${words.word}: ${title}`, text: words.text, used: used.includes(command) };
  const region = placed?.region;
  const fights = Boolean(placed?.rc.revealed && region === currentRegion(state) && clashCards(state, region).includes(placed.rc));

  if (command === 'ambush' || command === 'retreat' || command === 'flank') {
    if (!placed || !region || !fights) return null;
    const printed = getEffectiveCardDef(card);
    if (printed.archetype === 'ruse' && used.some((c) => c === 'ambush' || c === 'retreat')) base.used = true;
    if (command === 'ambush') {
      const pile = card.ambushFromDiscard ? me.discard : [];
      return {
        ...base,
        when: 'day',
        blocked: lockedFor(state, region, me.id)
          ? 'Martial Law: nobody else can add a card here now.'
          : me.hand.length + pile.length === 0
            ? 'You have no hand card to add.'
            : null,
        steps: [
          () =>
            one('Which card joins the battle? It stays hidden until the night.', 'card', [
              ...me.hand.map((c) => cardChoice(c)),
              ...pile.map((c) => cardChoice(c, { note: 'from your discard pile' })),
            ]),
        ],
        apply: ([[pick]]) => {
          mark(card, 'ambush');
          const added = takeFrom(me.hand, pick) ?? takeFrom(me.discard, pick)!;
          state.regionCards[region].push({
            card: added,
            ownerId: me.id,
            revealed: false,
            isAmbush: true,
            via: 'ambush',
            ...(state.tieRound ? { tieRound: state.tieRound } : {}),
          });
          tell(state, `Ambush by ${title}: ${who(me)} added a hidden card ${inRegion(region)}.`, { by: me });
        },
      };
    }
    if (command === 'flank') {
      const open = laterRegions(state).filter((r) => !lockedFor(state, r, me.id));
      const mine = supportersIn(state, region, me.id);
      const takesSupporters = hasText(card, 'clans_adv_raid_and_raze') && mine > 0;
      return {
        ...base,
        when: 'day',
        blocked: laterRegions(state).length === 0 ? 'All other regions have fought already.' : open.length === 0 ? 'Martial Law keeps you out of the other regions.' : null,
        steps: [
          () => one(`Where does ${title} go?`, 'region', open.map((r) => regionChoice(r))),
          () =>
            takesSupporters
              ? numberOf('How many of your supporters go with it?', mine, 'supporter', 'None')
              : SKIP,
        ],
        apply: ([[to], [n = '0'] = []]) => {
          mark(card, 'flank');
          const moved = takeFromMap(state, uid)!;
          delete moved.tieRound;
          moved.via = 'flank';
          state.regionCards[to as RegionId].push(moved);
          if (Number(n) > 0) moveSupporters(state, me.id, region, to as RegionId, Number(n));
          tell(
            state,
            `Flank: ${who(me)} moved ${named(card)} from ${theRegion(region)} to ${theRegion(to as RegionId)}${Number(n) > 0 ? ` with ${count(Number(n), 'supporter')}` : ''}.`,
            { by: me },
          );
        },
      };
    }
    // Retreat: any of the own cards here, the Herald and any supporters
    const here = activeCards(state, me.id).filter((c) => c.region === region);
    const heraldHere = Boolean(me.heraldLocation && LOCATIONS[me.heraldLocation].region === region);
    const supporters = supportersIn(state, region, me.id);
    return {
      ...base,
      when: 'day',
      steps: [
        () =>
          upTo(
            here.length,
            'Which of your cards go back to your hand?',
            'card',
            here.map(({ rc }) => cardChoice(rc.card)),
            'None of them',
            heraldHere || supporters ? 0 : 1,
          ),
        ([cards]) =>
          heraldHere
            ? one('Take your Herald back too?', 'option', [
                { id: 'yes', label: 'Take the Herald back', worth: 1 },
                ...(cards.length || supporters ? [{ id: 'no', label: 'The Herald stays', worth: 0 }] : []),
              ])
            : SKIP,
        ([cards, [herald] = NONE]) =>
          supporters
            ? numberOf('How many supporters go back to you?', supporters, 'supporter', 'None, they stay', cards.length || herald === 'yes' ? 0 : 1)
            : SKIP,
        ([cards]) => {
          const smuggled = here.find(({ rc }) => cards.includes(rc.card.uid) && rc.card.journeyAfterRetreat)?.rc.card;
          const lore = smuggled ? getCardLore(state, me, smuggled) : 0;
          return lore
            ? one(`Smuggler’s Pass: send ${titleOf(smuggled!)} on a journey at once?`, 'option', [
                { id: 'yes', label: `Yes, for ${lore} Lore`, worth: 1 },
                { id: 'no', label: 'No, keep it in your hand', worth: 0 },
              ])
            : SKIP;
        },
      ],
      apply: ([cards, [herald] = NONE, [n = '0'] = [], [journey] = NONE]) => {
        mark(card, 'retreat');
        const names = here.filter(({ rc }) => cards.includes(rc.card.uid)).map(({ rc }) => titleOf(rc.card));
        const parts = [...names];
        const smuggled = here.find(({ rc }) => cards.includes(rc.card.uid) && rc.card.journeyAfterRetreat)?.rc.card;
        if (herald === 'yes') {
          me.heraldLocation = null;
          parts.push('the Herald');
        }
        if (Number(n) > 0) {
          moveSupporters(state, me.id, region, 'ready', Number(n));
          parts.push(count(Number(n), 'supporter'));
        }
        tell(state, `Retreat from ${theRegion(region)}: ${who(me)} took back ${list(parts)}.`, { by: me });
        for (const cardUid of cards) {
          const back = takeFromMap(state, cardUid)!.card;
          if (back === smuggled && journey === 'yes') goOnJourney(state, me, back);
          else toHand(state, me, back);
        }
      },
    };
  }

  if (command === 'rally_self' || command === 'rally_two') {
    if (!placed?.rc.revealed) return null;
    const active = activeCards(state, me.id);
    return {
      ...base,
      when: 'autumn',
      steps:
        command === 'rally_self'
          ? []
          : [
              () =>
                upTo(
                  2,
                  'Which cards come back to your hand? Up to two.',
                  'card',
                  active.map((a) => cardChoice(a.rc.card, { note: inRegion(a.region) })),
                  '',
                  1,
                ),
            ],
      apply: ([uids = [uid]]) => {
        mark(card, command);
        tell(
          state,
          `Rally: ${who(me)} took ${list(active.filter((a) => uids.includes(a.rc.card.uid)).map((a) => titleOf(a.rc.card)))} back into the hand.`,
          { by: me },
        );
        for (const id of uids) toHand(state, me, takeFromMap(state, id)!.card);
      },
    };
  }

  if (command === 'deploy_1') {
    if (!inHand) return null;
    const autumn = state.phase === 'autumn_actions';
    if (!autumn && !playerHasKingdom(me, 'kg_engineers_workshop')) return { ...base, when: 'autumn', steps: [], apply: () => {} };
    return {
      ...base,
      when: autumn ? 'autumn' : 'spring',
      blocked: autumn && state.round >= state.maxRounds ? 'This is the last year: there is no next battle for it.' : null,
      steps: [
        () =>
          one(
            `Where does ${title} stand? It stays there, face up, for ${autumn ? 'next year' : 'this year and the next'}.`,
            'region',
            REGION_IDS.map((r) => regionChoice(r)),
          ),
      ],
      apply: ([[to]]) => {
        takeFrom(me.hand, uid);
        card.deployInfluence = 1;
        state.regionCards[to as RegionId].push({ card, ownerId: me.id, revealed: true, via: 'deploy' });
        tell(state, `Deploy: ${who(me)} laid ${named(card)} face up ${inRegion(to as RegionId)}. It stays for ${autumn ? 'next year' : 'another year'}.`, {
          by: me,
        });
      },
    };
  }
  return null; // Deadly works by itself at night
}

/** Autumn and battle actions that are printed on single cards. */
function ownCardPower(state: OkcState, me: OkcPlayerState, uid: string): Power | null {
  const inCouncil = COUNCIL_IDS.flatMap((council) =>
    state.councils[council].flatMap((e, index) => (e.ownerId === me.id && e.card?.uid === uid ? [{ card: e.card, council, index }] : [])),
  )[0];
  const placed = placedCards(state, me.id).find(({ rc }) => rc.card.uid === uid);
  const card = inCouncil?.card ?? placed?.rc.card;
  if (!card) return null;
  const base = { name: titleOf(card), text: FACTION_CARDS[card.defId].rulesText ?? '', used: card.usedThisRound };

  if (inCouncil && card.defId === 'nobility_adv_high_court') {
    return {
      ...base,
      when: 'autumn',
      steps: [
        () =>
          one(
            'To which council does The High Court move?',
            'council',
            COUNCIL_IDS.filter((c) => c !== inCouncil.council).map((c) => councilChoice(state, me, c)),
          ),
      ],
      apply: ([[to]]) => {
        card.usedThisRound = true;
        const [entry] = state.councils[inCouncil.council].splice(inCouncil.index, 1);
        state.councils[to as CouncilId].push(entry);
        tell(state, `${who(me)} moved The High Court to the ${councilName(to as CouncilId)}.`, { by: me });
      },
    };
  }
  if (inCouncil && card.defId === 'gathering_adv_bringer_word') {
    return {
      ...base,
      when: 'autumn',
      steps: [() => one('Which council gets the marker?', 'council', COUNCIL_IDS.map((c) => councilChoice(state, me, c)))],
      apply: ([[to]]) => {
        card.usedThisRound = true;
        state.councils[to as CouncilId].push({ ownerId: me.id, isMarker: true });
        tell(state, `Bringer of the Word: ${who(me)} put a marker on the ${councilName(to as CouncilId)}, 1 more vote there.`, { by: me });
      },
    };
  }
  if (placed?.rc.revealed && hasText(card, 'nobility_adv_gilded_wall')) {
    return {
      ...base,
      name: 'Gilded Wall',
      when: 'autumn',
      blocked:
        state.round >= state.maxRounds
          ? 'This is the last year: there is no next battle for it.'
          : supportersIn(state, placed.region, me.id) < 2
            ? 'It needs two of your supporters in its region.'
            : null,
      steps: [],
      apply: () => {
        card.usedThisRound = true;
        card.deployInfluence += 1;
        tell(state, `${whose(me)} ${named(card)} stays ${inRegion(placed.region)} for another year.`, { by: me });
      },
    };
  }
  if (placed?.rc.revealed && card.defId === TOOTH) {
    if (placed.region !== currentRegion(state) || !clashCards(state, placed.region).includes(placed.rc)) return null;
    return {
      ...base,
      when: 'day',
      used: Boolean(card.copiedDefId),
      blocked: me.lost.length ? null : 'You have no lost card to burn.',
      steps: [
        () =>
          one(
            'Which lost card do you burn? It never comes back, and its strength and signs are added to the Ritual of the Tooth.',
            'card',
            me.lost.map((c) => cardChoice(c)),
          ),
      ],
      apply: ([[pick]]) => {
        const burned = takeFrom(me.lost, pick)!;
        me.burned.push(burned);
        card.copiedDefId = burned.defId;
        tell(state, `Ritual of the Tooth: ${who(me)} burned ${named(burned)}. The Ritual has ${getEffectiveCardDef(card).strength} strength now.`, { by: me });
      },
    };
  }
  return null;
}

// ---------------------------------------------------------------------------
// The Kingdom's Favour

function favourRule(state: OkcState, me: OkcPlayerState, people: FactionId): Rule {
  const title = FACTIONS[people].favourTitle;
  switch (people) {
    case 'nobility':
      return {
        when: 'spring',
        steps: [
          () =>
            one('What does the Regal Guard bring you?', 'option', [
              { id: 'influence', label: '1 Influence', worth: 2 },
              {
                id: 'resilient',
                label: 'Your Heirs are Resilient this year',
                note: 'Killed Heirs go to your discard pile instead of being lost.',
                worth: 1,
              },
            ]),
        ],
        apply: ([[pick]]) => {
          if (pick === 'resilient') {
            me.heirsResilientThisRound = true;
            tell(state, `${title}: ${whose(me)} Heirs are Resilient this year.`, { by: me });
          } else {
            tell(state, `${title}: ${gainInfluence(state, me, 1, 'people')} Influence for ${who(me)}.`, { by: me });
          }
        },
      };
    case 'uprising': {
      const hidden = REGION_IDS.filter((r) => state.regionCards[r].some((rc) => !rc.revealed));
      return {
        when: 'spring',
        blocked: hidden.length ? null : 'No hidden card lies on the map.',
        steps: [
          () =>
            one(
              'In which region do you look at the hidden cards? Only you see them.',
              'region',
              hidden.map((r) =>
                regionChoice(r, { note: count(state.regionCards[r].filter((rc) => !rc.revealed).length, 'hidden card') }),
              ),
            ),
        ],
        apply: ([[region]]) => {
          tell(state, `${title}: ${who(me)} looked at the hidden cards ${inRegion(region as RegionId)}.`, {
            by: me,
            about: hiddenOwners(state, me, region as RegionId),
          });
          ask(state, { kind: 'spy', playerId: me.id, region: region as RegionId });
        },
      };
    }
    case 'clans': {
      const region = currentRegion(state);
      const others = REGION_IDS.filter((r) => r !== region);
      return {
        when: 'day',
        steps: [
          () =>
            one(
              'To which place does your Herald go?',
              'place',
              region
                ? REGIONS.find((r) => r.id === region)!.locations.map((l) =>
                    placeChoice(l, { note: me.heraldLocation === l ? 'Your Herald is there now' : rewardNote(l), worth: placeWorth(state, me, l) }),
                  )
                : [],
            ),
          () => upTo(2, 'Which supporters come to this battle? Up to two.', 'supporter', supporterChoices(state, me, others), 'None'),
        ],
        apply: ([[place], supporters = []]) => {
          me.heraldLocation = place as LocationId;
          takeSupporters(state, me, supporters, region!);
          tell(
            state,
            `${title}: ${whose(me)} Herald moved to ${atPlace(place as LocationId)}${supporters.length ? `, and ${count(supporters.length, 'supporter')} came to the battle` : ''}.`,
            { by: me },
          );
        },
      };
    }
    default: {
      const region = me.heraldLocation ? LOCATIONS[me.heraldLocation].region : null;
      const cards = activeCards(state, me.id).filter((c) => c.region === region);
      return {
        when: 'autumn',
        blocked: !region ? 'Your Herald is not on the map.' : cards.length ? null : `You have no card ${inRegion(region)}, where your Herald stands.`,
        steps: [() => one('Which card comes back to your hand?', 'card', cards.map(({ rc }) => cardChoice(rc.card)))],
        apply: ([[uid]]) => {
          const card = takeFromMap(state, uid)!.card;
          tell(state, `${title}: ${who(me)} took ${titleOf(card)} back into the hand.`, { by: me });
          toHand(state, me, card);
        },
      };
    }
  }
}

const hiddenOwners = (state: OkcState, me: OkcPlayerState, region: RegionId) => [
  ...new Set(state.regionCards[region].filter((rc) => !rc.revealed && rc.ownerId !== me.id).map((rc) => rc.ownerId)),
];

function favourPower(state: OkcState, me: OkcPlayerState): Power {
  const holds = state.favourHolderId === me.id;
  const splendid = playerHasKingdom(me, 'kg_splendid_guard');
  const most = (holds ? 1 : 0) + (splendid ? 1 : 0);
  const info = FACTIONS[me.faction];
  const rule = favourRule(state, me, me.faction);
  return {
    name: info.favourTitle,
    text: info.favourText,
    ...rule,
    used: most > 0 && me.usedFavourThisRound >= most,
    blocked: most === 0 ? 'You do not hold the Kingdom’s Favour. Win the Harvest Field to get it.' : rule.blocked,
    apply: (picks) => {
      me.usedFavourThisRound += 1;
      if (holds) {
        state.favourUses -= 1;
        if (state.favourUses <= 0) {
          state.favourHolderId = null;
          state.favourUses = 3;
        }
      }
      rule.apply(picks);
      if (holds && !state.favourHolderId) {
        tell(state, 'The Kingdom’s Favour is used up. It lies on the Harvest Field again.');
      }
    },
  };
}

// ---------------------------------------------------------------------------
// Tactics

function tacticRule(state: OkcState, me: OkcPlayerState, id: string): Rule | null {
  const region = currentRegion(state);
  const fighting = region ? clashCards(state, region).filter((rc) => rc.ownerId === me.id && rc.revealed) : [];
  const gives = (command: CommandKind, question: string, cards = fighting): Rule => ({
    when: 'day',
    blocked: cards.length ? null : fighting.length ? 'None of your cards in this battle can use it.' : 'You have no card in this battle.',
    steps: [() => one(question, 'card', cards.map((rc) => cardChoice(rc.card)))],
    apply: ([[uid]]) => {
      const { card } = cards.find((rc) => rc.card.uid === uid)!;
      card.tempCommands.push(command);
      card.usedCommandsThisRound = card.usedCommandsThisRound?.filter((c) => c !== command);
      tell(state, `${TACTICS[id].title}: ${whose(me)} ${titleOf(card)} can ${COMMAND_WORDS[command].word} now.`, { by: me });
    },
  });
  switch (id) {
    case 'tac_martial_law': {
      const regions = REGION_IDS.filter(
        (r) =>
          !state.martialLawRegions.includes(r) &&
          activeCards(state, me.id).some((c) => c.region === r && kindOf(state, me.id, c.rc.card, r) === 'war_machine'),
      );
      return {
        when: 'spring',
        blocked: regions.length ? null : 'None of your War Machines stands face up on the map.',
        steps: [() => one('Which region do you close to your rivals?', 'region', regions.map((r) => regionChoice(r)))],
        apply: ([[to]]) => {
          state.martialLawRegions.push(to as RegionId);
          state.martialLawBy = { ...state.martialLawBy, [to]: me.id };
          tell(state, `Martial Law ${inRegion(to as RegionId)}: ${whose(me)} rivals cannot add, swap or move cards into it until the first battle there is over.`, {
            by: me,
            about: rivalsOf(state, me.id).map((p) => p.id),
          });
        },
      };
    }
    case 'tac_witch_trial': {
      const own = COUNCIL_IDS.flatMap((council) =>
        state.councils[council].flatMap((e) => (e.ownerId === me.id && e.card ? [{ council, card: e.card }] : [])),
      );
      const anything = COUNCIL_IDS.some((c) => state.councils[c].length > 0);
      return {
        when: 'autumn',
        blocked: anything ? null : 'All councils are empty.',
        steps: [
          () =>
            one(
              'Which council is cleared of all rival cards?',
              'council',
              COUNCIL_IDS.map((c) => {
                const rivals = state.councils[c].filter((e) => e.ownerId !== me.id).length;
                return councilChoice(state, me, c, { note: count(rivals, 'rival card'), worth: rivals });
              }),
            ),
          () =>
            upTo(
              own.length,
              'Which of your own council cards go on top of your deck? 1 Lore for each.',
              'card',
              own.map(({ card, council }) => cardChoice(card, { note: councilName(council), worth: -1 })),
              'None of them',
            ),
        ],
        apply: ([[council], uids = []]) => {
          const hit = [...new Set(state.councils[council as CouncilId].map((e) => e.ownerId))].filter((p) => p !== me.id);
          clearCouncil(state, council as CouncilId, me.id);
          for (const uid of uids) {
            const from = own.find((o) => o.card.uid === uid)!.council;
            leaveCouncil(state, from, state.councils[from].findIndex((e) => e.card?.uid === uid), 'deck');
          }
          me.lore += uids.length;
          tell(
            state,
            `Witch Trial: ${who(me)} threw all rival cards out of the ${councilName(council as CouncilId)}${uids.length ? ` and took back ${count(uids.length, 'card')} for ${uids.length} Lore` : ''}.`,
            { by: me, about: hit },
          );
        },
      };
    }
    case 'tac_school_of_stones':
      return {
        when: 'spring',
        steps: [],
        apply: () => {
          me.stonesBonusThisRound = true;
          tell(state, `School of the Stones: each of ${whose(me)} supporters counts 1 more this year.`, { by: me });
        },
      };
    case 'tac_school_of_streets':
      return {
        when: 'spring',
        steps: [],
        apply: () => {
          me.heirsDeadlyThisRound = true;
          me.eliminateBonusThisRound = true;
          tell(state, `School of the Streets: ${whose(me)} Heirs are Deadly this year.`, { by: me });
        },
      };
    case 'tac_night_raids': {
      const cards = me.occupiedKingdom.length;
      const victims = rivalsOf(state, me.id).filter((p) => p.hand.length > 0);
      return {
        when: 'spring',
        blocked: !cards ? 'You hold no Kingdom card.' : victims.length ? null : 'No rival has a hand card.',
        steps: [],
        apply: () => {
          tell(state, `Night Raids: ${who(me)} ${verb(me, 'makes', 'make')} every rival discard ${count(cards, 'hand card')}.`, {
            by: me,
            about: victims.map((p) => p.id),
          });
          for (const victim of victims) {
            ask(state, { kind: 'raided', playerId: victim.id, by: me.id, count: Math.min(cards, victim.hand.length) });
          }
        },
      };
    }
    case 'tac_safehouses':
      return gives('retreat', 'Which card may retreat?');
    case 'tac_sea_lanes':
      return gives(
        'flank',
        'Which card gets Flank?',
        fighting.filter((rc) => ['heir', 'captain', 'war_machine'].includes(kindOf(state, me.id, rc.card, region!) ?? '')),
      );
    case 'tac_false_orders': {
      const hidden = (id: string) => placedCards(state, id).filter(({ rc }) => !rc.revealed);
      const victims = rivalsOf(state, me.id).filter((p) => new Set(hidden(p.id).map((c) => c.region)).size >= 2);
      const cards = (id: string, not?: string): Choice[] => {
        const apart = hidden(id).find(({ rc }) => rc.card.uid === not)?.region;
        return hidden(id)
          .filter(({ region: r }) => r !== apart)
          .map(({ rc, region: r }) => ({ id: rc.card.uid, label: `The hidden card ${inRegion(r)}`, region: r, worth: 1 }));
      };
      return {
        when: 'spring',
        blocked: victims.length ? null : 'No rival has hidden cards in two regions.',
        // rival, first card, second card; then the next rival, as long as one is left
        steps: (picks) => {
          const done = picks.filter((_, i) => i % 3 === 0).map(([id]) => id);
          const left = victims.filter((p) => !done.includes(p.id));
          const choices = left.map((p): Choice => ({ id: p.id, label: p.name, playerId: p.id, worth: 1 }));
          if (picks.length % 3 === 0) {
            if (picks.length > 0 && (left.length === 0 || picks[picks.length - 3].length === 0)) return null;
            return picks.length === 0
              ? one('Whose hidden cards do you swap?', 'player', choices)
              : upTo(1, 'Swap the cards of another rival too?', 'player', choices, 'No, that is all');
          }
          const [rival] = picks[picks.length - (picks.length % 3)];
          if (!rival) return null;
          return picks.length % 3 === 1
            ? one('Which card do you move?', 'card', cards(rival))
            : one('With which card do you swap it?', 'card', cards(rival, picks[picks.length - 1][0]));
        },
        apply: (picks) => {
          const names: string[] = [];
          for (let i = 0; i + 2 < picks.length; i += 3) {
            const [a, b] = [picks[i + 1][0], picks[i + 2][0]].map((uid) => hidden(picks[i][0]).find(({ rc }) => rc.card.uid === uid)!.rc);
            [a.card, b.card] = [b.card, a.card];
            names.push(picks[i][0]);
          }
          const swapText = names.map((id) => `two of ${whose({ id })} hidden cards`);
          tell(state, `False Orders: ${who(me)} swapped ${list(swapText)}.`, { by: me, about: names });
        },
      };
    }
    case 'tac_school_of_storms':
      return {
        when: 'spring',
        steps: [],
        apply: () => {
          me.stormsBonusThisRound = true;
          tell(state, `School of the Storms: ${who(me)} ${verb(me, 'decides', 'decide')} the order of the battles this year.`, { by: me });
        },
      };
    case 'tac_river_runners': {
      const targets = rivalsOf(state, me.id).flatMap((rival) =>
        rival.occupiedKingdom.filter((s) => !s.isMoonshineSlot).map((slot) => ({ rival, slot })),
      );
      return {
        when: 'autumn',
        blocked: !targets.length ? 'No rival holds a Kingdom card you can take.' : me.hand.length ? null : 'You need a hand card to put on it.',
        steps: [
          () =>
            one(
              'Which Kingdom card do you take?',
              'kingdom',
              targets.map(({ rival, slot }) =>
                kingdomChoice(slot.kingdomDefId, { note: `from ${rival.name}`, worth: wants(state, me, slot.kingdomDefId) }),
              ),
            ),
          () => one('Which hand card do you put on it?', 'card', me.hand.map((c) => cardChoice(c, { worth: 20 - getEffectiveCardDef(c).strength }))),
          ([[kingdomId]]) => acquireStep(state, me, kingdomId),
        ],
        apply: ([[kingdomId], [uid], [pick] = NONE]) => {
          const { rival, slot } = targets.find((t) => t.slot.kingdomDefId === kingdomId)!;
          emptySlot(state, rival, slot);
          acquire(state, me, kingdomId, takeFrom(me.hand, uid)!, pick, { how: `used River Runners to take ${whose(rival)}`, about: [rival.id] });
        },
      };
    }
    case 'tac_salt_toughness': {
      const room = me.handSize - me.hand.length;
      const cards = [
        ...activeCards(state, me.id).map(({ rc, region: r }) => cardChoice(rc.card, { note: inRegion(r) })),
        ...me.discard.map((c) => cardChoice(c, { note: 'in your discard pile' })),
      ];
      return {
        when: 'autumn',
        blocked: room < 1 ? 'Your hand is full.' : cards.length ? null : 'You have no card on the map or in your discard pile.',
        steps: [() => upTo(room, `Which cards do you take? Up to ${room}.`, 'card', cards, '', 1)],
        apply: ([uids]) => {
          for (const uid of uids) me.hand.push(clean(takeFrom(me.discard, uid) ?? takeFromMap(state, uid)!.card));
          tell(state, `Salt Toughness: ${who(me)} took ${count(uids.length, 'card')} back into the hand.`, { by: me });
        },
      };
    }
    case 'tac_ritual_sacrifice': {
      const cards = [
        ...activeCards(state, me.id).map(({ rc, region: r }) => cardChoice(rc.card, { note: inRegion(r) })),
        ...me.discard.map((c) => cardChoice(c, { note: 'in your discard pile' })),
      ].map((c) => ({ ...c, worth: 7 - c.worth! }));
      return {
        when: 'autumn',
        blocked: cards.length ? null : 'You have no card on the map or in your discard pile.',
        steps: [
          () => upTo(3, 'Which cards are lost, for 1 Lore each? Up to three.', 'card', cards, '', 1),
          ([given]) =>
            upTo(
              1,
              'Take one card from your discard pile into your hand?',
              'card',
              me.discard.filter((c) => !given.includes(c.uid)).map((c) => cardChoice(c)),
              'No card',
            ),
        ],
        apply: ([uids, [back] = NONE]) => {
          for (const uid of uids) me.lost.push(clean(takeFrom(me.discard, uid) ?? takeFromMap(state, uid)!.card));
          me.lore += uids.length;
          tell(state, `Ritual Sacrifice: ${who(me)} gave up ${count(uids.length, 'card')} for ${uids.length} Lore${back ? ' and took one back from the discard pile' : ''}.`, { by: me });
          if (back) toHand(state, me, takeFrom(me.discard, back)!);
        },
      };
    }
    case 'tac_moonlit_foragers':
      return {
        when: 'spring',
        blocked: !state.kingdomDiscard.length ? 'No Kingdom card is in the discard pile yet.' : me.hand.length ? null : 'You need a hand card to put on it.',
        steps: [],
        apply: () => {
          state.kingdomDiscard = shuffleArray(state.kingdomDiscard, () => nextStateRandom(state));
          tell(state, `Moonlit Foragers: ${who(me)} ${verb(me, 'looks', 'look')} through the discarded Kingdom cards.`, { by: me });
          ask(state, { kind: 'foragers', playerId: me.id, found: state.kingdomDiscard.slice(0, 5) });
        },
      };
    case 'tac_out_beyond_lights': {
      const cards = activeCards(state, me.id).filter(({ region: r }) => !lockedFor(state, r, me.id));
      const choices = (not?: string) => {
        const apart = cards.find(({ rc }) => rc.card.uid === not)?.region;
        return cards.filter(({ region: r }) => r !== apart).map(({ rc, region: r }) => cardChoice(rc.card, { note: inRegion(r) }));
      };
      return {
        when: 'day',
        blocked: new Set(cards.map((c) => c.region)).size >= 2 ? null : 'You need face-up cards in two regions.',
        steps: [
          () => one('Which card do you move?', 'card', choices()),
          ([[first]]) => one('With which card do you swap it?', 'card', choices(first)),
        ],
        apply: (picks) => {
          const [a, b] = picks.map(([uid]) => cards.find(({ rc }) => rc.card.uid === uid)!.rc);
          [a.card, b.card] = [b.card, a.card];
          a.via = 'swap';
          b.via = 'swap';
          tell(state, `Out Beyond the Lights: ${who(me)} swapped ${named(a.card)} and ${named(b.card)}.`, { by: me });
        },
      };
    }
    case 'tac_school_of_stars':
      return {
        when: 'day',
        blocked: !me.lost.length ? 'You have no lost card.' : region && supportersIn(state, region, me.id) >= 2 ? null : 'You need two supporters in this battle.',
        steps: [() => one('Which lost card joins the battle?', 'card', me.lost.map((c) => cardChoice(c)))],
        apply: ([[uid]]) => {
          state.regionSupporters[region!][me.id] -= 2;
          me.supportersLost += 2;
          const card = takeFrom(me.lost, uid)!;
          state.regionCards[region!].push({
            card,
            ownerId: me.id,
            revealed: true,
            via: 'lost',
            ...(state.tieRound ? { tieRound: state.tieRound } : {}),
          });
          tell(state, `School of the Stars: ${who(me)} brought ${named(card)} back from the lost pile into the battle.`, { by: me });
        },
      };
    case 'tac_royal_seal':
      return { when: 'bids', blocked: 'You are asked when the bids are turned over', steps: [], apply: () => {} };
  }
  return null;
}

function tacticPower(state: OkcState, me: OkcPlayerState, id: string): Power | null {
  const tactic = me.tactics.find((t) => t.defId === id);
  const rule = tactic && tacticRule(state, me, id);
  if (!tactic || !rule) return null;
  return {
    name: TACTICS[id].title,
    text: TACTICS[id].rulesText,
    ...rule,
    used: tactic.exhausted || tactic.burned,
    apply: (picks) => {
      if (tactic.markers > 0) tactic.markers -= 1;
      if (tactic.markers <= 0) tactic.exhausted = true;
      rule.apply(picks);
    },
  };
}

// ---------------------------------------------------------------------------
// Headquarters

function hqRule(state: OkcState, me: OkcPlayerState, id: string): Rule | null {
  const region = currentRegion(state);
  const hq = me.hqs.find((h) => h.defId === id)!;
  switch (id) {
    case 'hq_royal_bank': {
      const captains = me.discard.filter((c) => getEffectiveCardDef(c).archetype === 'captain');
      const both = state.orderTrack[0] !== me.id;
      return {
        when: 'autumn',
        steps: [
          () =>
            one(both ? 'You are not first in the turn order, so you may do both.' : 'What does the Royal Bank bring you?', 'option', [
              ...(both && captains.length ? [{ id: 'both', label: '1 Influence and a Captain', worth: 3 }] : []),
              { id: 'influence', label: '1 Influence', worth: 2 },
              ...(captains.length ? [{ id: 'captain', label: 'A Captain from your discard pile', worth: 1 }] : []),
            ]),
          ([[what]]) =>
            what === 'influence' ? SKIP : one('Which Captain comes back to your hand?', 'card', captains.map((c) => cardChoice(c))),
        ],
        apply: ([[what], [uid] = NONE]) => {
          const parts: string[] = [];
          if (what !== 'captain') parts.push(`${gainInfluence(state, me, 1, 'people')} Influence`);
          if (uid) parts.push(titleOf(captains.find((c) => c.uid === uid)!));
          tell(state, `Royal Bank: ${list(parts)} for ${who(me)}.`, { by: me });
          if (uid) toHand(state, me, takeFrom(me.discard, uid)!);
        },
      };
    }
    case 'hq_moonshine_cove': {
      const guards = me.hand.filter((c) => ['captain', 'champion'].includes(getEffectiveCardDef(c).archetype));
      const old = me.occupiedKingdom.find((s) => s.isMoonshineSlot);
      return {
        when: 'autumn',
        blocked: !guards.length ? 'You need a Captain or a Champion in your hand.' : roadSpaces(state, me).length ? null : 'The Great Road is empty.',
        steps: [
          () =>
            one(
              old ? `Which card comes to Moonshine Cove? ${ALL_KINGDOM_CARDS[old.kingdomDefId].title} goes.` : 'Which card comes to Moonshine Cove?',
              'kingdom',
              roadSpaces(state, me).map((space) => {
                const kingdomId = roadCard(state, space)!;
                return kingdomChoice(kingdomId, { worth: wants(state, me, kingdomId) - (old ? wants(state, me, old.kingdomDefId) : 0) });
              }),
            ),
          () => one('Which card do you put on it?', 'card', guards.map((c) => cardChoice(c, { worth: 20 - getEffectiveCardDef(c).strength }))),
          ([[kingdomId]]) => acquireStep(state, me, kingdomId, true),
        ],
        apply: ([[kingdomId], [uid], [pick] = NONE]) => {
          const space = roadSpaces(state, me).find((s) => roadCard(state, s) === kingdomId)!;
          takeFromRoad(state, space);
          if (typeof space === 'number') {
            state.greatRoad[space] = state.kingdomDeck.shift() ?? null;
            ensureKingdomDeck(state);
          }
          acquire(state, me, kingdomId, takeFrom(me.hand, uid)!, pick, { moonshine: true, how: 'smuggled in' });
        },
      };
    }
    case 'hq_wandering_embassy': {
      const cards = activeCards(state, me.id).filter(
        ({ rc, region: r }) => getCardCommands(state, me, rc.card, r).includes('flank') && getCardVotes(state, me, rc.card) > 0,
      );
      return {
        when: 'day',
        blocked: cards.length ? null : 'You have no face-up card with Flank and votes.',
        steps: [
          () =>
            upTo(
              cards.length,
              'Which cards leave for a council?',
              'card',
              cards.map(({ rc, region: r }) => cardChoice(rc.card, { note: `${count(getCardVotes(state, me, rc.card), 'vote')}, ${inRegion(r)}`, worth: r === region ? 0 : 1 })),
              '',
              1,
            ),
          () => one('To which council?', 'council', COUNCIL_IDS.map((c) => councilChoice(state, me, c))),
        ],
        apply: ([uids, [council]]) => {
          const names = cards.filter(({ rc }) => uids.includes(rc.card.uid)).map(({ rc }) => titleOf(rc.card));
          for (const uid of uids) state.councils[council as CouncilId].push({ card: clean(takeFromMap(state, uid)!.card), ownerId: me.id });
          tell(state, `Wandering Embassy: ${who(me)} sent ${list(names)} to the ${councilName(council as CouncilId)}.`, { by: me });
        },
      };
    }
    case 'hq_new_havens_harbour': {
      const most = Math.min(2, me.supportersLost);
      return {
        when: 'spring',
        blocked: most ? null : 'You have no lost supporter.',
        steps: [
          () => one('To which region do they go?', 'region', REGION_IDS.map((r) => regionChoice(r))),
          () => (most > 1 ? numberOf('How many?', most, 'supporter', '', 1) : SKIP),
        ],
        apply: ([[to], [n = '1'] = []]) => {
          moveSupporters(state, me.id, 'lost', to as RegionId, Number(n));
          tell(state, `New Havens Harbour: ${Number(n)} of ${whose(me)} lost supporters came back ${inRegion(to as RegionId)}.`, { by: me });
        },
      };
    }
    case 'hq_door_in_the_night': {
      const fighting = region ? clashCards(state, region).filter((rc) => rc.ownerId === me.id && rc.revealed) : [];
      return {
        when: 'day',
        blocked: hq.markers < 1 ? 'All three markers are used.' : fighting.length ? null : 'You have no card in this battle.',
        steps: [
          () => one('Which card can Ambush?', 'card', fighting.map((rc) => cardChoice(rc.card))),
          () =>
            hq.markers > 1 && me.discard.length
              ? one(`You have ${hq.markers} markers. Where may the extra card come from?`, 'option', [
                  { id: '1', label: 'From your hand', note: '1 marker', worth: me.hand.length },
                  { id: '2', label: 'From your hand or your discard pile', note: '2 markers', worth: 1 },
                ])
              : SKIP,
        ],
        apply: ([[uid], [markers = '1'] = []]) => {
          hq.markers -= Number(markers);
          const { card } = fighting.find((rc) => rc.card.uid === uid)!;
          card.tempCommands.push('ambush');
          card.usedCommandsThisRound = card.usedCommandsThisRound?.filter((c) => c !== 'ambush');
          if (markers === '2') card.ambushFromDiscard = true;
          tell(state, `The Door in the Night: ${whose(me)} ${titleOf(card)} can Ambush now.`, { by: me });
        },
      };
    }
  }
  return null;
}

function hqPower(state: OkcState, me: OkcPlayerState, id: string): Power | null {
  const hq = me.hqs.find((h) => h.defId === id);
  const rule = hq && hqRule(state, me, id);
  if (!hq || !rule) return null;
  return {
    name: HQ_CARDS[id].title,
    text: HQ_CARDS[id].rulesText,
    ...rule,
    used: hq.usedThisRound,
    apply: (picks) => {
      hq.usedThisRound = true;
      rule.apply(picks);
    },
  };
}

// ---------------------------------------------------------------------------
// Kingdom cards

interface KingdomContext {
  state: OkcState;
  me: OkcPlayerState;
  title: string;
  /** The Region it lies on, for cards that lie on a Region. */
  lies: RegionId | null;
  /** The region that fights now, and my face-up cards that count there. */
  region: RegionId | null;
  fighting: { card: CardInstance }[];
  /** The Kingdom card goes to its discard pile, the card on it to the hand or the discard pile. */
  gone: (cardOnItTo?: 'hand' | 'discard') => void;
  say: (text: string, about?: string[]) => void;
}

const inBattle = ({ fighting }: KingdomContext) => (fighting.length ? null : 'You have no card in this battle.');

const KINGDOM: Record<string, (c: KingdomContext) => Rule> = {
  kg_monument_builders: ({ state, me, gone, say }) => {
    const councils = COUNCIL_IDS.filter((c) => state.councils[c].some((e) => e.ownerId === me.id && e.card)).length;
    return {
      when: 'spring',
      blocked: councils ? null : 'You have no card in a council.',
      steps: [
        () =>
          councils === 3
            ? one('You have a card in every council.', 'option', [
                { id: 'all', label: '3 Influence', note: 'and the Monument Builders are gone', worth: state.round >= state.maxRounds - 1 ? 3 : 1 },
                { id: 'one', label: '1 Influence', note: 'and you keep them', worth: 2 },
              ])
            : SKIP,
      ],
      apply: ([[pick] = NONE]) => {
        const all = pick === 'all';
        say(`${gainInfluence(state, me, all ? 3 : 1, 'kingdom')} Influence for ${who(me)}.`);
        if (all) gone();
      },
    };
  },
  kg_forgotten_palace: ({ state, me, say }) => {
    const tactics = me.tactics.filter((t) => !t.burned);
    return {
      when: 'spring',
      blocked: tactics.length ? null : 'You have no Tactic left to burn.',
      steps: [
        () =>
          one(
            'Which Tactic do you burn? You can never use it again.',
            'tactic',
            tactics.map((t) => ({
              id: t.defId,
              label: TACTICS[t.defId].title,
              tactic: t.defId,
              note: t.exhausted ? '1 Lore: it is used up' : '3 Lore: it is still fresh',
              worth: t.exhausted ? 3 : 1,
            })),
          ),
      ],
      apply: ([[id]]) => {
        const tactic = tactics.find((t) => t.defId === id)!;
        const lore = tactic.exhausted ? 1 : 3;
        tactic.burned = true;
        me.lore += lore;
        say(`${who(me)} burned ${TACTICS[id].title} for ${lore} Lore.`);
      },
    };
  },
  kg_remote_bothies: ({ state, me, say }) => ({
    when: 'spring',
    steps: [],
    apply: () => {
      if (me.lore === 0) say(`${gainInfluence(state, me, 1, 'kingdom')} Influence for ${who(me)}.`);
      else {
        me.lore += 1;
        say(`1 Lore for ${who(me)}.`);
      }
    },
  }),
  kg_forged_royal_pardons: ({ state, me, say }) => ({
    when: 'spring',
    blocked: me.discard.length ? null : 'Your discard pile is empty.',
    steps: [() => one('Which card do you take back?', 'card', me.discard.map((c) => cardChoice(c)))],
    apply: ([[uid]]) => {
      const card = takeFrom(me.discard, uid)!;
      say(`${who(me)} took ${titleOf(card)} from the discard pile.`);
      toHand(state, me, card);
    },
  }),
  kg_rumours_in_dark: ({ state, me, say }) => {
    const players = state.players.filter((p) => p.hand.length > 0);
    return {
      when: 'spring',
      blocked: players.length ? null : 'Nobody has a hand card.',
      steps: [
        () =>
          upTo(
            players.length,
            'Who puts the whole hand under the deck and draws as many new cards?',
            'player',
            players.map((p) => ({ id: p.id, label: p.id === me.id ? 'You' : p.name, note: count(p.hand.length, 'hand card'), playerId: p.id, worth: p.id === me.id ? 1 : -1 })),
            '',
            1,
          ),
      ],
      apply: ([ids]) => {
        for (const id of ids) {
          const p = playerOf(state, id);
          const n = p.hand.length;
          p.deck.push(...p.hand.splice(0));
          drawCards(state, p, n);
        }
        say(`new hand cards for ${list(ids.map((id) => who({ id })))}.`, ids.filter((id) => id !== me.id));
      },
    };
  },
  kg_clockwork_messengers: ({ state, me, say }) => {
    const placed = mineElsewhere(state, me).filter((p) => me.hand.some((c) => fits(state, me, c, p.council)));
    return {
      when: state.phase === 'autumn_actions' ? 'autumn' : 'spring',
      blocked: !me.hand.length ? 'You have no hand card.' : placed.length ? null : 'You have no card in a council or on a Kingdom card to swap.',
      steps: [
        () => one('Which card comes back to your hand?', 'card', placed.map((p) => cardChoice(p.card, { note: p.note }))),
        ([[uid]]) => {
          const target = placed.find((p) => p.card.uid === uid)!;
          return one(
            'Which hand card takes its place?',
            'card',
            me.hand.filter((c) => fits(state, me, c, target.council)).map((c) => cardChoice(c, { worth: 20 - getEffectiveCardDef(c).strength })),
          );
        },
      ],
      apply: ([[out], [uid]]) => {
        const target = placed.find((p) => p.card.uid === out)!;
        const card = takeFrom(me.hand, uid)!;
        target.put(clean(card));
        say(`${who(me)} swapped ${titleOf(target.card)} for a hand card.`);
        toHand(state, me, target.card);
      },
    };
  },
  kg_the_innkeeper: ({ state, me, say }) => {
    const rule = favourRule(state, me, 'uprising');
    return {
      ...rule,
      apply: ([[region]]) => {
        say(`${who(me)} looked at the hidden cards ${inRegion(region as RegionId)}.`, hiddenOwners(state, me, region as RegionId));
        ask(state, { kind: 'innkeeper', playerId: me.id, region: region as RegionId });
      },
    };
  },
  kg_the_boatman: ({ state, me, say }) => ({
    when: 'spring',
    blocked: !me.lost.length ? 'You have no lost card.' : me.hand.length ? null : 'You have no hand card.',
    steps: [
      () => one('Which lost card comes back?', 'card', me.lost.map((c) => cardChoice(c))),
      () => one('Which hand card is lost for it?', 'card', me.hand.map((c) => cardChoice(c, { worth: 20 - getEffectiveCardDef(c).strength }))),
    ],
    apply: ([[back], [uid]]) => {
      const card = takeFrom(me.lost, back)!;
      me.lost.push(clean(takeFrom(me.hand, uid)!));
      say(`${titleOf(card)} came back to ${who(me)} from the lost pile.`);
      toHand(state, me, card);
    },
  }),
  kg_old_enchantress: ({ state, me, say }) => ({
    when: 'spring',
    blocked: !me.hand.length ? 'You need a hand card to put on a Kingdom card.' : roadSpaces(state, me).length ? null : 'The Great Road is empty.',
    steps: [],
    apply: () => {
      const slot = me.occupiedKingdom.find((s) => s.kingdomDefId === 'kg_old_enchantress')!;
      say(`${who(me)} burned her and ${verb(me, 'goes', 'go')} to the Great Road.`);
      state.kingdomBurned.push(emptySlot(state, me, slot));
      ask(state, { kind: 'enchantress', playerId: me.id, left: 2 });
    },
  }),
  kg_sirens_pool: ({ state, me, gone, say }) => {
    const heralds = state.players.filter((p) => p.heraldLocation);
    const elsewhere = (place?: string) => heralds.filter((p) => p.heraldLocation !== place);
    return {
      when: 'spring',
      blocked: heralds.length ? null : 'No Herald is on the map.',
      steps: [
        () =>
          one(
            'To which place do the Heralds go?',
            'place',
            LOCATION_ORDER.filter((l) => elsewhere(l).length).map((l) => placeChoice(l, { note: count(heralds.length - elsewhere(l).length, 'Herald') + ' there now' })),
          ),
        ([[place]]) =>
          upTo(
            4,
            `Which Heralds go to ${atPlace(place as LocationId)}?`,
            'player',
            elsewhere(place).map((p) => ({
              id: p.id,
              label: p.id === me.id ? 'Your Herald' : `The Herald of ${p.name}`,
              note: `now at ${atPlace(p.heraldLocation!)}`,
              playerId: p.id,
              worth: 1,
            })),
            '',
            1,
          ),
      ],
      apply: ([[place], ids]) => {
        for (const id of ids) playerOf(state, id).heraldLocation = place as LocationId;
        say(`${who(me)} moved ${ids.length === 1 ? 'the Herald' : 'the Heralds'} of ${list(ids.map((id) => who({ id })))} to ${atPlace(place as LocationId)}.`, ids.filter((id) => id !== me.id));
        gone();
      },
    };
  },
  kg_grand_tourney: ({ state, me, gone, say }) => {
    const players = state.players.filter((p) => p.hand.length > 0);
    return {
      when: 'spring',
      blocked: players.length ? null : 'Nobody has a hand card.',
      steps: [],
      apply: () => {
        say(`${who(me)} ${verb(me, 'calls', 'call')} everybody. Each of you chooses a hand card secretly.`, players.map((p) => p.id).filter((id) => id !== me.id));
        gone();
        state.tourney = {};
        for (const p of state.players.filter((x) => x.hand.length > 0)) ask(state, { kind: 'tourney', playerId: p.id });
      },
    };
  },
  kg_cracked_sundial: ({ state, me, say }) => ({
    when: 'spring',
    steps: [() => one('In which region do Day and Night fall out this year?', 'region', REGION_IDS.map((r) => regionChoice(r)))],
    apply: ([[region]]) => {
      const slot = me.occupiedKingdom.find((s) => s.kingdomDefId === 'kg_cracked_sundial')!;
      state.regionAttachments[region as RegionId].push({ defId: emptySlot(state, me, slot, 'discard'), ownerId: me.id });
      say(`${who(me)} put it ${inRegion(region as RegionId)}. This year only the strength counts there.`, rivalsOf(state, me.id).map((p) => p.id));
    },
  }),
  wkg_unnatural_abundance: ({ state, me, gone, say }) => ({
    when: 'spring',
    steps: [],
    apply: () => {
      state.unnaturalAbundanceThisRound = true;
      say(`this year no Herald brings Influence, but all other Influence is doubled.`, rivalsOf(state, me.id).map((p) => p.id));
      gone();
    },
  }),
  wkg_arrows_bright_true: ({ state, me, say }) => ({
    when: 'spring',
    steps: [],
    apply: () => {
      state.arrowsBlankResilientThisRound = true;
      say('this year no card is Resilient. Killed cards are lost.', rivalsOf(state, me.id).map((p) => p.id));
    },
  }),
  wkg_odd_arrivals: ({ state, me, say }) => {
    const entries = COUNCIL_IDS.flatMap((council) => state.councils[council].map((entry, i) => ({ id: `${council}:${i}`, council, entry })));
    const label = (e: (typeof entries)[number]) => (e.entry.card ? titleOf(e.entry.card) : 'A marker');
    return {
      when: 'spring',
      blocked: entries.length ? null : 'All councils are empty.',
      // a card, its new council; then the next card, as long as the player goes on
      steps: (picks) => {
        if (picks.length % 2 === 1) {
          const [id] = picks[picks.length - 1];
          const moving = entries.find((e) => e.id === id);
          return moving
            ? one(`To which council does ${label(moving)} go?`, 'council', COUNCIL_IDS.filter((c) => c !== moving.council).map((c) => councilChoice(state, me, c)))
            : null;
        }
        const moved = picks.filter((_, i) => i % 2 === 0).map(([id]) => id);
        const left = entries.filter((e) => !moved.includes(e.id));
        if (picks.length > 0 && left.length === 0) return null;
        return upTo(
          1,
          picks.length ? 'Move another one?' : 'Which card or marker moves?',
          'option',
          left.map((e) => ({
            id: e.id,
            label: label(e),
            note: `${e.entry.ownerId === me.id ? 'yours' : `of ${playerOf(state, e.entry.ownerId).name}`}, ${councilName(e.council)}`,
            worth: picks.length ? -1 : 1,
            ...(e.entry.card ? { card: { defId: e.entry.card.defId } } : {}),
          })),
          'No, that is all',
          picks.length ? 0 : 1,
        );
      },
      apply: (picks) => {
        const parts: string[] = [];
        const hit = new Set<string>();
        for (let i = 0; i + 1 < picks.length; i += 2) {
          const moving = entries.find((e) => e.id === picks[i][0])!;
          const to = picks[i + 1][0] as CouncilId;
          state.councils[moving.council].splice(state.councils[moving.council].indexOf(moving.entry), 1);
          state.councils[to].push(moving.entry);
          parts.push(`${label(moving)} to the ${councilName(to)}`);
          if (moving.entry.ownerId !== me.id) hit.add(moving.entry.ownerId);
        }
        say(`${who(me)} moved ${list(parts)}.`, [...hit]);
      },
    };
  },

  // ---- in a battle
  kg_book_true_names: (c) => {
    const { state, me, region, gone, say } = c;
    const defs = me.hand.map((card) => FACTION_CARDS[card.defId]);
    const matching = region
      ? clashCards(state, region).filter((rc) => {
          if (rc.ownerId === me.id || !rc.revealed) return false;
          const def = FACTION_CARDS[rc.card.defId];
          return defs.some((d) => d.strength === def.strength || d.archetype === def.archetype);
        })
      : [];
    return {
      when: 'day',
      blocked: matching.length ? null : 'No rival card in this battle matches one of your hand cards.',
      steps: [
        () =>
          one(`Everybody sees your hand, and ${list(matching.map((rc) => titleOf(rc.card)))} would go back.`, 'option', [
            { id: 'yes', label: 'Show my hand', worth: 1 },
          ]),
      ],
      apply: () => {
        say(
          `${who(me)} showed ${list(me.hand.map((card) => titleOf(card)))}. ${list(matching.map((rc) => `${whose({ id: rc.ownerId })} ${titleOf(rc.card)}`))} went back to the hand.`,
          matching.map((rc) => rc.ownerId),
        );
        for (const rc of matching) toHand(state, playerOf(state, rc.ownerId), takeFromMap(state, rc.card.uid)!.card);
        gone();
      },
    };
  },
  kg_old_kings_lantern: ({ state, me, region, say }) => {
    const here = region ? supportersIn(state, region, me.id) : 0;
    return {
      when: 'day',
      blocked: here ? null : 'You have no supporter in this battle.',
      steps: [
        () =>
          one('Where do your supporters go?', 'region', [
            ...laterRegions(state).map((r) => regionChoice(r)),
            { id: 'ready', label: 'Back to you', worth: 0 },
          ]),
        () => numberOf('How many?', here, 'supporter', '', 1),
      ],
      apply: ([[to], [n]]) => {
        moveSupporters(state, me.id, region!, to as RegionId | 'ready', Number(n));
        say(`${Number(n)} of ${whose(me)} supporters went ${to === 'ready' ? 'back' : `to ${theRegion(to as RegionId)}`}.`);
      },
    };
  },
  kg_shapeshifters_mirror: (c) => ({
    when: 'day',
    blocked: inBattle(c) ?? (allLost(c.state).length ? null : 'No card is lost yet.'),
    steps: [
      () => one('Which of your cards changes?', 'card', c.fighting.map((rc) => cardChoice(rc.card))),
      () =>
        one(
          'Which lost card does it become? It keeps its own strength.',
          'card',
          allLost(c.state).map(({ owner, card }) => {
            const def = FACTION_CARDS[card.defId];
            return cardChoice(card, {
              note: `lost by ${owner.id === c.me.id ? 'you' : owner.name}`,
              worth: (def.commands.includes('deadly') ? 5 : 0) + (def.traits.includes('invulnerable') ? 3 : 0) + def.commands.length,
            });
          }),
        ),
    ],
    apply: ([[uid], [model]]) => {
      const { card } = c.fighting.find((rc) => rc.card.uid === uid)!;
      const copied = allLost(c.state).find((l) => l.card.uid === model)!.card;
      card.copiedDefId = copied.defId;
      delete card.usedCommandsThisRound;
      c.say(`${whose(c.me)} ${titleOf(card)} is a copy of ${titleOf(copied)} until the end of the year, with ${getEffectiveCardDef(card).strength} strength.`);
    },
  }),
  kg_hidden_lanes: (c) => {
    const { state, me, region } = c;
    const locked = region ? lockedFor(state, region, me.id) : false;
    const elsewhere = mineElsewhere(state, me).filter((p) => c.fighting.some((rc) => fits(state, me, rc.card, p.council)));
    return {
      when: 'day',
      blocked: inBattle(c) ?? (locked ? 'Martial Law: nobody else can swap cards here now.' : elsewhere.length ? null : 'You have no card in a council or on a Kingdom card to swap.'),
      steps: [
        () => one('Which card joins the battle?', 'card', elsewhere.map((p) => cardChoice(p.card, { note: p.note }))),
        ([[uid]]) => {
          const target = elsewhere.find((p) => p.card.uid === uid)!;
          return one(
            'Which card in the battle takes its place?',
            'card',
            c.fighting.filter((rc) => fits(state, me, rc.card, target.council)).map((rc) => cardChoice(rc.card, { worth: 20 - getEffectiveCardDef(rc.card).strength })),
          );
        },
      ],
      apply: ([[uid], [out]]) => {
        const target = elsewhere.find((p) => p.card.uid === uid)!;
        const rc = state.regionCards[region!].find((x) => x.card.uid === out)!;
        const leaving = rc.card;
        rc.card = target.card;
        rc.via = 'swap';
        target.put(clean(leaving));
        c.say(`${who(me)} swapped ${named(leaving)} for ${named(target.card)}.`);
      },
    };
  },
  kg_sword_that_slept: ({ state, me, region, gone, say }) => ({
    when: 'day',
    steps: [],
    apply: () => {
      state.clashBonuses = [...(state.clashBonuses ?? []), { playerId: me.id, label: 'The Sword That Slept', amount: 5 }];
      say(`5 more strength for ${who(me)} ${inRegion(region!)}.`);
      gone('discard');
    },
  }),
  kg_old_kings_spear: (c) => ({
    when: 'day',
    blocked: inBattle(c),
    steps: [() => one('Which card is Deadly in this battle?', 'card', c.fighting.map((rc) => cardChoice(rc.card)))],
    apply: ([[uid]]) => {
      const { card } = c.fighting.find((rc) => rc.card.uid === uid)!;
      card.tempCommands.push('deadly');
      c.say(`${whose(c.me)} ${titleOf(card)} is Deadly now.`, rivalsOf(c.state, c.me.id).map((p) => p.id));
      c.gone('discard');
    },
  }),
  kg_old_kings_shield: (c) => ({
    when: 'day',
    blocked: inBattle(c),
    steps: [() => one('Which card is Resilient in this battle?', 'card', c.fighting.map((rc) => cardChoice(rc.card)))],
    apply: ([[uid]]) => {
      const { card } = c.fighting.find((rc) => rc.card.uid === uid)!;
      card.tempTraits.push('resilient');
      c.say(`${whose(c.me)} ${titleOf(card)} is Resilient now.`);
      c.gone();
    },
  }),
  kg_swansong_horn: (c) => ({
    when: 'day',
    blocked: inBattle(c),
    steps: [() => one('Which card can Ambush?', 'card', c.fighting.map((rc) => cardChoice(rc.card)))],
    apply: ([[uid]]) => {
      const { card } = c.fighting.find((rc) => rc.card.uid === uid)!;
      card.tempCommands.push('ambush');
      card.usedCommandsThisRound = card.usedCommandsThisRound?.filter((x) => x !== 'ambush');
      c.say(`${whose(c.me)} ${titleOf(card)} can Ambush now.`);
    },
  }),
  kg_smugglers_pass: (c) => ({
    when: 'day',
    blocked: inBattle(c),
    steps: [() => one('Which card can Retreat?', 'card', c.fighting.map((rc) => cardChoice(rc.card)))],
    apply: ([[uid]]) => {
      const { card } = c.fighting.find((rc) => rc.card.uid === uid)!;
      card.tempCommands.push('retreat');
      card.journeyAfterRetreat = true;
      card.usedCommandsThisRound = card.usedCommandsThisRound?.filter((x) => x !== 'retreat');
      c.say(`${whose(c.me)} ${titleOf(card)} can Retreat now.`);
    },
  }),

  // ---- autumn
  kg_mustering_banner: ({ state, me, say }) => {
    const all = supporterChoices(state, me, ['lost', ...REGION_IDS]);
    return {
      when: 'autumn',
      blocked: all.length ? null : 'All your supporters are with you.',
      steps: [() => upTo(2, 'Which supporters come back to you? Up to two.', 'supporter', all, '', 1)],
      apply: ([picks]) => {
        takeSupporters(state, me, picks, 'ready');
        say(`${count(picks.length, 'supporter')} came back to ${who(me)}.`);
      },
    };
  },
  kg_unearthed_iron_gear: ({ state, me, say }) => {
    const cards = activeCards(state, me.id);
    return {
      when: 'autumn',
      blocked: cards.length ? null : 'You have no card on the map.',
      steps: [() => one('Which card comes back to your hand?', 'card', cards.map(({ rc, region }) => cardChoice(rc.card, { note: inRegion(region) })))],
      apply: ([[uid]]) => {
        const { card } = takeFromMap(state, uid)!;
        say(`${who(me)} took ${titleOf(card)} back into the hand.`);
        toHand(state, me, card);
      },
    };
  },
  kg_blue_hour_bell: ({ me, gone, say }) => ({
    when: 'autumn',
    blocked: me.lost.length ? null : 'You have no lost card.',
    steps: [
      () =>
        one(`Where do your ${count(me.lost.length, 'lost card')} go?`, 'option', [
          { id: 'top', label: 'On top of your deck', note: 'You draw them first.', worth: 2 },
          { id: 'bottom', label: 'Under your deck', note: 'They come later.', worth: 1 },
        ]),
    ],
    apply: ([[where]]) => {
      const cards = me.lost.splice(0);
      say(`${cards.length} of ${whose(me)} lost cards went ${where === 'top' ? 'on top of' : 'under'} the deck.`);
      if (where === 'top') me.deck.unshift(...cards);
      else me.deck.push(...cards);
      gone();
    },
  }),
  kg_abandoned_estate: ({ state, me, gone, say }) => {
    const cards = COUNCIL_IDS.flatMap((council) => state.councils[council].flatMap((e) => (e.ownerId === me.id && e.card ? [{ council, card: e.card }] : [])));
    return {
      when: 'autumn',
      blocked: cards.length ? null : 'You have no card in a council.',
      steps: [() => one('Which card leaves its council?', 'card', cards.map((c) => cardChoice(c.card, { note: councilName(c.council), worth: 5 - getCardVotes(state, me, c.card) })))],
      apply: ([[uid]]) => {
        const { council } = cards.find((c) => c.card.uid === uid)!;
        changeHandSize(me, 1);
        leaveCouncil(state, council, state.councils[council].findIndex((e) => e.card?.uid === uid));
        say(`${whose(me)} hand size is ${me.handSize} now.`);
        gone();
      },
    };
  },
  kg_courtiers_diary: ({ state, me, gone, say }) => {
    const cards = activeCards(state, me.id).filter(({ rc }) => getCardVotes(state, me, rc.card) > 0);
    return {
      when: 'autumn',
      blocked: cards.length ? null : 'You have no card with votes on the map.',
      steps: [
        () =>
          one(
            'Which card goes to a council?',
            'card',
            cards.map(({ rc, region }) => cardChoice(rc.card, { note: `${count(getCardVotes(state, me, rc.card), 'vote')}, ${inRegion(region)}`, worth: getCardVotes(state, me, rc.card) })),
          ),
        () => one('To which council?', 'council', COUNCIL_IDS.map((c) => councilChoice(state, me, c, { worth: 1 + state.councils[c].filter((e) => e.ownerId !== me.id).length }))),
        ([, [council]]) =>
          upTo(
            99,
            'Which cards there are thrown out? As many as you like.',
            'option',
            state.councils[council as CouncilId].map((e, i) => ({
              id: String(i),
              label: e.card ? titleOf(e.card) : 'A marker',
              note: e.ownerId === me.id ? 'yours' : `${playerOf(state, e.ownerId).name}’s`,
              worth: e.ownerId === me.id ? -1 : 1,
              ...(e.card ? { card: { defId: e.card.defId } } : {}),
            })),
            'None of them',
          ),
      ],
      apply: ([[uid], [to], out = []]) => {
        const council = to as CouncilId;
        const hit = [...new Set(out.map((i) => state.councils[council][Number(i)].ownerId))].filter((id) => id !== me.id);
        for (const i of out.map(Number).sort((a, b) => b - a)) leaveCouncil(state, council, i);
        const card = clean(takeFromMap(state, uid)!.card);
        state.councils[council].push({ card, ownerId: me.id });
        say(`${who(me)} sent ${titleOf(card)} to the ${councilName(council)}${out.length ? ` and threw out ${count(out.length, 'card')}` : ''}.`, hit);
        gone();
      },
    };
  },
  kg_countryside_reservists: ({ state, me, say }) => {
    const followers = me.discard.filter((c) => getEffectiveCardDef(c).archetype === 'follower');
    return {
      when: 'autumn',
      blocked: followers.length ? null : 'No Follower is in your discard pile.',
      steps: [() => one('Which Follower comes back to your hand?', 'card', followers.map((c) => cardChoice(c)))],
      apply: ([[uid]]) => {
        const card = takeFrom(me.discard, uid)!;
        say(`${who(me)} took ${titleOf(card)} from the discard pile.`);
        toHand(state, me, card);
      },
    };
  },
  kg_engineers_workshop: ({ state, me, say }) => {
    const cards = activeCards(state, me.id).filter(({ rc, region }) => getCardCommands(state, me, rc.card, region).includes('deploy_1'));
    return {
      when: 'autumn',
      blocked:
        state.round >= state.maxRounds
          ? 'This is the last year: there is no next battle for it.'
          : cards.length
            ? null
            : 'You have no card with Deploy on the map.',
      steps: [() => one('Which card stays for another year?', 'card', cards.map(({ rc, region }) => cardChoice(rc.card, { note: inRegion(region) })))],
      apply: ([[uid]]) => {
        const { rc, region } = cards.find((c) => c.rc.card.uid === uid)!;
        rc.card.deployInfluence += 1;
        say(`${whose(me)} ${titleOf(rc.card)} stays ${inRegion(region)} for another year.`);
      },
    };
  },
  kg_curious_ring: ({ me, gone, say }) => {
    const tactics = me.tactics.filter((t) => t.exhausted && !t.burned);
    return {
      when: 'autumn',
      blocked: tactics.length ? null : 'None of your Tactics is used up.',
      steps: [() => one('Which Tactic is fresh again?', 'tactic', tactics.map((t) => ({ id: t.defId, label: TACTICS[t.defId].title, tactic: t.defId, worth: 1 })))],
      apply: ([[id]]) => {
        freshen(tactics.find((t) => t.defId === id)!);
        say(`${who(me)} can use ${TACTICS[id].title} again.`);
        gone('discard');
      },
    };
  },
  kg_midnight_court: ({ state, me, lies, say }) => {
    const cards = activeCards(state, me.id).filter(({ rc, region }) => region === lies && getCardVotes(state, me, rc.card) > 0);
    return {
      when: 'autumn',
      blocked: cards.length ? null : `You have no card with votes ${inRegion(lies!)}.`,
      steps: [
        () => one('Which card goes to a council?', 'card', cards.map(({ rc }) => cardChoice(rc.card, { note: count(getCardVotes(state, me, rc.card), 'vote'), worth: getCardVotes(state, me, rc.card) }))),
        () => one('To which council?', 'council', COUNCIL_IDS.map((c) => councilChoice(state, me, c))),
      ],
      apply: ([[uid], [council]]) => {
        const card = clean(takeFromMap(state, uid)!.card);
        state.councils[council as CouncilId].push({ card, ownerId: me.id });
        say(`${who(me)} sent ${titleOf(card)} to the ${councilName(council as CouncilId)}.`);
      },
    };
  },
  wkg_the_laboratory: ({ state, me, say }) => ({
    when: 'autumn',
    blocked: allLost(state).length ? null : 'No card is lost yet.',
    steps: [
      () =>
        one(
          'Which lost card is yours from now on?',
          'card',
          allLost(state).map(({ owner, card }) => cardChoice(card, { note: `lost by ${owner.id === me.id ? 'you' : owner.name}` })),
        ),
    ],
    apply: ([[uid]]) => {
      const { owner } = allLost(state).find((l) => l.card.uid === uid)!;
      const card = takeFrom(owner.lost, uid)!;
      card.ownerId = me.id;
      say(`${who(me)} took ${owner.id === me.id ? '' : `${whose(owner)} `}${named(card)} from the lost pile.`, owner.id === me.id ? [] : [owner.id]);
      toHand(state, me, card);
    },
  }),
  wkg_sudden_eclipse: ({ state, me, lies, say }) => ({
    when: 'autumn',
    steps: [],
    apply: () => {
      say(`${who(me)} ${verb(me, 'takes', 'take')} the reward of a place ${inRegion(lies!)} now.`);
      ask(state, { kind: 'reward', playerId: me.id, places: [...REGIONS.find((r) => r.id === lies)!.locations], why: 'Sudden Eclipse', withInfluence: true });
    },
  }),
  wkg_velvet_auction_room: ({ state, me, say }) => {
    const offers = rivalsOf(state, me.id).flatMap((rival) => rival.tactics.filter((t) => t.exhausted && !t.burned).map((tactic) => ({ rival, tactic })));
    return {
      when: 'autumn',
      blocked: me.influence < 1 || me.lore < 1 ? 'You need 1 Influence and 1 Lore to pay for it.' : offers.length ? null : 'No Tactic of a rival is used up.',
      steps: [
        () =>
          one(
            'Which Tactic do you buy for 1 Influence and 1 Lore?',
            'tactic',
            offers.map(({ rival, tactic }) => ({ id: tactic.defId, label: TACTICS[tactic.defId].title, tactic: tactic.defId, note: `from ${rival.name}`, worth: 1 })),
          ),
      ],
      apply: ([[id]]) => {
        const { rival, tactic } = offers.find((o) => o.tactic.defId === id)!;
        gainInfluence(state, me, -1, 'kingdom', false);
        gainInfluence(state, rival, 1, 'kingdom', false);
        me.lore -= 1;
        rival.lore += 1;
        rival.tactics.splice(rival.tactics.indexOf(tactic), 1);
        me.tactics.push(freshen(tactic));
        say(`${who(me)} bought ${TACTICS[id].title} from ${who(rival)} for 1 Influence and 1 Lore.`, [rival.id]);
      },
    };
  },
};

function freshen(tactic: OkcPlayerState['tactics'][number]) {
  tactic.exhausted = false;
  tactic.markers = TACTICS[tactic.defId].setupMarkers ?? 0;
  return tactic;
}

function kingdomPower(state: OkcState, me: OkcPlayerState, id: string): Power | null {
  const slot: OccupiedKingdomSlot | undefined = me.occupiedKingdom.find((s) => s.kingdomDefId === id);
  const lies = REGION_IDS.find((r) => state.regionAttachments[r].some((a) => a.defId === id && a.ownerId === me.id)) ?? null;
  const { title, rulesText, acquireMode } = ALL_KINGDOM_CARDS[id];
  // the Cracked Sundial is used up once it lies on its region
  const holder =
    slot ??
    (acquireMode === 'region' && lies
      ? state.regionAttachments[lies].find((a) => a.defId === id && a.ownerId === me.id)
      : undefined);
  const make = KINGDOM[id];
  if (!make || !holder) return null;
  const region = currentRegion(state);
  const rule = make({
    state,
    me,
    title,
    lies,
    region,
    fighting: region ? clashCards(state, region).filter((rc) => rc.ownerId === me.id && rc.revealed) : [],
    gone: (to = 'hand') => {
      if (slot && me.occupiedKingdom.includes(slot)) state.kingdomDiscard.push(emptySlot(state, me, slot, to));
    },
    say: (text, about) => tell(state, `${title}: ${text}`, { by: me, about }),
  });
  return {
    name: title,
    text: rulesText,
    ...rule,
    used: holder.usedThisRound,
    apply: (picks) => {
      holder.usedThisRound = true;
      rule.apply(picks);
    },
  };
}

/** Prototype Simulacrum: the Favour of a rival people, once a year. */
function simulacrumPower(state: OkcState, me: OkcPlayerState, people: FactionId): Power | null {
  if (!playerHasKingdom(me, 'kg_prototype_simulacrum') || !rivalsOf(state, me.id).some((p) => p.faction === people)) return null;
  const rule = favourRule(state, me, people);
  return {
    name: `Prototype Simulacrum: ${FACTIONS[people].favourTitle}`,
    text: FACTIONS[people].favourText,
    ...rule,
    used: me.usedSimulacrumThisRound,
    apply: (picks) => {
      me.usedSimulacrumThisRound = true;
      rule.apply(picks);
    },
  };
}

// ---------------------------------------------------------------------------
// Councils, buying, the Great Road

function councilPower(state: OkcState, me: OkcPlayerState, id: CouncilId): Power | null {
  const votes = getCouncilVotes(state, id, me.id);
  const base = { name: councilName(id), text: COUNCIL_INFO[id].text, when: 'autumn' as const };
  if (id === 'secrets') {
    const put = (picks: string[][], place: LocationId) => picks.filter(([p]) => p === place).length;
    return {
      ...base,
      used: me.usedCouncilSecrets,
      blocked: votes ? null : 'You have no vote there.',
      steps: Array.from({ length: votes }, (_, i) => (picks: string[][]) =>
        one(
          votes > 1 ? `Marker ${i + 1} of ${votes}: on which place?` : 'On which place do you put your marker?',
          'place',
          LOCATION_ORDER.filter((l) => l !== 'battlefield').map((l) => {
            const there = (me.secretMarkersByLocation[l] ?? 0) + put(picks, l);
            return placeChoice(l, { note: `${there} of 4 markers. Four bring you ${REWARD_SHORT[l]}`, worth: there * 2 + placeWorth(state, me, l, false) });
          }),
        ),
      ),
      apply: (picks) => {
        me.usedCouncilSecrets = true;
        const places = LOCATION_ORDER.filter((l) => put(picks, l) > 0);
        for (const l of places) me.secretMarkersByLocation[l] = (me.secretMarkersByLocation[l] ?? 0) + put(picks, l);
        tell(state, `Council of Secrets: ${who(me)} put ${list(places.map((l) => `${count(put(picks, l), 'marker')} on ${atPlace(l)}`))}.`, { by: me });
        for (const l of places) {
          if (me.secretMarkersByLocation[l] < 4) continue;
          me.secretMarkersByLocation[l] = 0;
          tell(state, `Four markers on ${atPlace(l)}: ${who(me)} ${verb(me, 'gets', 'get')} its reward without a battle.`, { by: me });
          ask(state, { kind: 'reward', playerId: me.id, places: [l], why: 'Council of Secrets', withInfluence: false });
        }
      },
    };
  }
  if (id === 'oaths') {
    const most = Math.max(0, ...rivalsOf(state, me.id).map((p) => getCouncilVotes(state, 'oaths', p.id)));
    const n = votes > most ? votes + 1 : votes;
    const all = supporterChoices(state, me, ['lost', ...REGION_IDS]);
    return {
      ...base,
      used: me.usedCouncilOaths,
      blocked: !votes ? 'You have no vote there.' : all.length ? null : 'All your supporters are with you.',
      steps: [() => (all.length > n ? upTo(n, `Which supporters come back to you? Up to ${n}.`, 'supporter', all, '', 1) : SKIP)],
      apply: ([picks]) => {
        me.usedCouncilOaths = true;
        const back = picks?.length ? picks : all.map((c) => c.id);
        takeSupporters(state, me, back, 'ready');
        tell(state, `Council of Oaths: ${count(back.length, 'supporter')} came back to ${who(me)}.`, { by: me });
      },
    };
  }
  return null; // Relics are asked for when the Herald wins
}

function buyPower(state: OkcState, me: OkcPlayerState, id: string): Power | null {
  const seller = state.players.find((p) => siteItems(p).includes(id));
  if (!seller) return null;
  if (seller.id !== me.id && (!playerHasKingdom(me, 'wkg_binding_stone') || HQ_CARDS[id])) return null;
  const price = priceOf(id);
  return {
    name: siteTitle(id),
    text: FACTION_CARDS[id]?.rulesText ?? HQ_CARDS[id].rulesText,
    when: 'autumn',
    blocked: me.lore < price ? `It costs ${price} Lore. You have ${me.lore}.` : null,
    steps: [],
    apply: () => {
      me.lore -= price;
      tell(state, `${who(me)} bought ${siteTitle(id)} for ${price} Lore${seller.id === me.id ? '' : ` from ${whose(seller)} Site of Power`}.`, {
        by: me,
        about: seller.id === me.id ? [] : [seller.id],
      });
      takeSiteItem(state, me, seller, id);
    },
  };
}

/** What becomes of the bid card that pays for this Kingdom card. */
function fateOfBid(me: OkcPlayerState, kingdomId: string): string {
  if (!me.bidCard) return '';
  const { acquireMode } = ALL_KINGDOM_CARDS[kingdomId];
  return ` ${named(me.bidCard)} ${
    acquireMode === 'occupy' ? 'stays on it as its guard' : acquireMode === 'instant' && kingdomId !== 'kg_the_beacon' ? 'is gone for good' : 'goes to your discard pile'
  }.`;
}

function bidPower(state: OkcState, me: OkcPlayerState, kingdomId: string): Power | null {
  const space = roadSpaces(state, me).find((s) => roadCard(state, s) === kingdomId);
  if (space === undefined) return null;
  const { title, rulesText } = ALL_KINGDOM_CARDS[kingdomId];
  return {
    name: title,
    text: rulesText + fateOfBid(me, kingdomId),
    when: 'bids',
    steps: [() => acquireStep(state, me, kingdomId)],
    apply: ([[pick] = NONE]) => {
      const card = me.bidCard!;
      me.bidCard = null;
      me.bidResolved = true;
      takeFromRoad(state, space as RoadSpace);
      state.greatRoadTakenCountThisRound += 1;
      acquire(state, me, kingdomId, card, pick, { how: 'took' });
    },
  };
}

function stealPower(state: OkcState, me: OkcPlayerState, kingdomId: string): Power | null {
  const victim = rivalsOf(state, me.id).find((p) => p.occupiedKingdom.some((s) => s.kingdomDefId === kingdomId));
  if (!victim || !me.bidCard) return null;
  const index = victim.occupiedKingdom.findIndex((s) => s.kingdomDefId === kingdomId);
  const { title, rulesText } = ALL_KINGDOM_CARDS[kingdomId];
  return {
    name: `Steal ${title}`,
    text: rulesText + fateOfBid(me, kingdomId),
    when: 'bids',
    blocked: whyNotSteal(state, me, me.bidCard, victim, index),
    steps: [() => acquireStep(state, me, kingdomId)],
    apply: ([[pick] = NONE]) => {
      const card = me.bidCard!;
      me.bidCard = null;
      me.bidResolved = true;
      const slot = victim.occupiedKingdom[index];
      const guard = slot.occupyingCard;
      emptySlot(state, victim, slot);
      tell(
        state,
        `${who(me)} stole ${title} from ${who(victim)}${pick ? ` and gave up ${ALL_KINGDOM_CARDS[pick].title}` : ''}.${guard ? ` ${titleOf(guard)} went back to ${whose(victim)} hand.` : ''}`,
        { by: me, about: [victim.id] },
      );
      fillSlot(state, me, kingdomId, card, { giveBack: pick });
      const brigands = state.players.find((p) => playerHasKingdom(p, 'kg_emboldened_brigands'));
      if (brigands) {
        tell(state, `Emboldened Brigands: ${gainInfluence(state, brigands, 1, 'kingdom')} Influence for ${who(brigands)}, because a card was stolen.`, { by: brigands });
      }
    },
  };
}

// ---------------------------------------------------------------------------
// Questions the match asks by itself

function questionPower(state: OkcState, me: OkcPlayerState, id: number): Power | null {
  const q = state.questions?.find((x) => x.id === id && x.playerId === me.id);
  if (!q) return null;
  const rule = questionRule(state, me, q);
  return {
    ...rule,
    when: 'question',
    apply: (picks) => {
      state.questions = state.questions!.filter((x) => x.id !== id);
      rule.apply(picks);
    },
  };
}

function questionRule(state: OkcState, me: OkcPlayerState, q: Question): Omit<Power, 'when'> {
  switch (q.kind) {
    case 'royal_seal': {
      const ahead = state.bidQueue[0]?.playerId !== me.id;
      const zeroBid = state.bidQueue.some((b) => b.playerId === me.id && b.effectiveStrength === 0);
      const best = Math.max(0, ...roadSpaces(state, me).map((s) => wants(state, me, roadCard(state, s)!)));
      return {
        name: 'Royal Seal',
        text: '',
        steps: [
          () =>
            one(
              ahead
                ? zeroBid
                  ? 'Use your Royal Seal? All other bids count 0, but ties at 0 still follow turn order.'
                  : 'Use your Royal Seal? All other bids count 0, and you choose first.'
                : 'Your bid is the highest already. Use your Royal Seal all the same?',
              'option',
              [
                { id: 'use', label: 'Use the Royal Seal', note: 'You can use it only once.', worth: ahead && !zeroBid && best >= 11 ? 2 : -1 },
                { id: 'keep', label: 'Keep it', worth: 0 },
              ],
            ),
        ],
        apply: ([[pick]]) => {
          if (pick === 'use') {
            me.tactics.find((t) => t.defId === 'tac_royal_seal')!.exhausted = true;
            state.royalSealTriggeredBy = me.id;
            tell(state, `${who(me)} used the Royal Seal: all other bids count 0.`, { by: me, about: rivalsOf(state, me.id).map((p) => p.id) });
            reportBids(state);
          }
          startChoosing(state);
        },
      };
    }
    case 'raided':
      return {
        name: 'Night Raids',
        text: 'Discarded cards come back when your deck runs out.',
        steps: [
          () => ({
            ...upTo(
              q.count,
              `${playerOf(state, q.by).name} raids you: discard ${count(q.count, 'hand card')}.`,
              'card',
              me.hand.map((c) => cardChoice(c, { worth: 20 - getEffectiveCardDef(c).strength })),
              '',
            ),
            min: Math.min(q.count, me.hand.length),
          }),
        ],
        apply: ([uids]) => {
          const cards = uids.map((uid) => clean(takeFrom(me.hand, uid)!));
          me.discard.push(...cards);
          tell(state, `${who(me)} discarded ${list(cards.map(titleOf))} to the Night Raids.`, { by: me });
        },
      };
    case 'necropolis':
      return {
        name: 'Necropolis',
        text: 'Discarded cards come back when your deck runs out.',
        steps: [
          () =>
            upTo(99, 'Discard any of your hand cards?', 'card', me.hand.map((c) => cardChoice(c, { worth: -1 })), 'Keep them all'),
        ],
        apply: ([uids = []]) => {
          if (!uids.length) return;
          me.discard.push(...uids.map((uid) => clean(takeFrom(me.hand, uid)!)));
          tell(state, `${who(me)} discarded ${count(uids.length, 'hand card')}.`, { by: me });
        },
      };
    case 'powder':
      return {
        name: 'Black Powder Ploy',
        text: FACTION_CARDS.uprising_adv_black_powder.rulesText!,
        steps: [
          () =>
            one('It killed a card. What do you take for it?', 'option', [
              { id: 'influence', label: '1 Influence', worth: 2 },
              { id: 'lore', label: '1 Lore', worth: 1 },
            ]),
        ],
        apply: ([[pick]]) => {
          if (pick === 'lore') me.lore += 1;
          const what = pick === 'lore' ? '1 Lore' : `${gainInfluence(state, me, 1, 'people')} Influence`;
          tell(state, `Black Powder Ploy: ${what} for ${who(me)}.`, { by: me });
        },
      };
    case 'spy':
    case 'innkeeper': {
      const show = state.regionCards[q.region]
        .filter((rc) => !rc.revealed)
        .map((rc) => cardChoice(rc.card, { note: rc.ownerId === me.id ? 'yours' : `of ${playerOf(state, rc.ownerId).name}` }));
      const mine = placedCards(state, me.id).filter(({ rc }) => !rc.revealed);
      const elsewhere = [
        ...me.hand.map((card) => ({ card, note: 'in your hand', put: (c: CardInstance) => void (me.hand[me.hand.indexOf(card)] = c) })),
        ...mineElsewhere(state, me).filter((p) => !p.council),
      ];
      const spy = q.kind === 'spy';
      const canSwap = spy ? mine.length > 0 && elsewhere.length > 0 : new Set(mine.map((m) => m.region)).size > 1;
      return {
        name: spy ? 'Spy Network' : 'The Innkeeper',
        text: `These are the hidden cards ${inRegion(q.region)}. Only you see them.`,
        steps: [
          () => ({
            ask: !canSwap ? 'Have a good look.' : spy ? 'Swap one of your own hidden cards?' : 'Swap two of your own hidden cards?',
            kind: 'card',
            min: 0,
            max: canSwap ? 1 : 0,
            choices: canSwap ? mine.map(({ rc, region }) => cardChoice(rc.card, { note: inRegion(region), worth: -1 })) : [],
            show,
            nothing: canSwap ? 'No, leave them' : 'I have seen them',
          }),
          ([[first] = NONE]) => {
            if (!first) return SKIP;
            if (spy) return one('Which card goes there instead?', 'card', elsewhere.map((e) => cardChoice(e.card, { note: e.note })));
            const from = mine.find(({ rc }) => rc.card.uid === first)!.region;
            return one('With which one?', 'card', mine.filter((m) => m.region !== from).map(({ rc, region }) => cardChoice(rc.card, { note: inRegion(region) })));
          },
        ],
        apply: ([[first] = NONE, [second] = NONE]) => {
          if (!first || !second) {
            tell(state, `${who(me)} left all cards where they are.`, { by: me });
            return;
          }
          const a = mine.find(({ rc }) => rc.card.uid === first)!.rc;
          if (spy) {
            const other = elsewhere.find((e) => e.card.uid === second)!;
            const out = a.card;
            a.card = other.card;
            other.put(out);
          } else {
            const b = mine.find(({ rc }) => rc.card.uid === second)!.rc;
            [a.card, b.card] = [b.card, a.card];
          }
          tell(state, `${who(me)} swapped a hidden card.`, { by: me });
        },
      };
    }
    case 'foragers':
      return {
        name: 'Moonlit Foragers',
        text: 'The other cards go back to the Kingdom discard pile.',
        steps: [
          () => one('Which of these cards do you take?', 'kingdom', q.found.map((k) => kingdomChoice(k, { worth: wants(state, me, k) }))),
          () => one('Which hand card do you put on it?', 'card', me.hand.map((c) => cardChoice(c, { worth: 20 - getEffectiveCardDef(c).strength }))),
          ([[kingdomId]]) => acquireStep(state, me, kingdomId),
        ],
        apply: ([[kingdomId], [uid], [pick] = NONE]) => {
          state.kingdomDiscard.splice(state.kingdomDiscard.indexOf(kingdomId), 1);
          acquire(state, me, kingdomId, takeFrom(me.hand, uid)!, pick, { how: 'found' });
        },
      };
    case 'enchantress': {
      const open = me.hand.length > 0 ? roadSpaces(state, me) : [];
      return {
        name: 'Old Enchantress',
        text: 'Each Kingdom card you take needs a hand card on it.',
        steps: [
          () =>
            upTo(
              1,
              q.left > 1 ? 'Which card do you take? You may take two, one after the other.' : 'Take one more card?',
              'kingdom',
              open.map((s) => kingdomChoice(roadCard(state, s)!, { worth: wants(state, me, roadCard(state, s)!) - 5 })),
              q.left > 1 ? 'Take none' : 'No, that is all',
            ),
          ([[kingdomId] = NONE]) =>
            kingdomId
              ? one('Which hand card do you put on it?', 'card', me.hand.map((c) => cardChoice(c, { worth: 20 - getEffectiveCardDef(c).strength })))
              : SKIP,
          ([[kingdomId] = NONE]) => (kingdomId ? acquireStep(state, me, kingdomId) : SKIP),
        ],
        apply: ([[kingdomId] = NONE, [uid] = NONE, [pick] = NONE]) => {
          if (!kingdomId) return;
          takeFromRoad(state, open.find((s) => roadCard(state, s) === kingdomId)!);
          acquire(state, me, kingdomId, takeFrom(me.hand, uid)!, pick, { how: 'took' });
          if (q.left > 1) ask(state, { kind: 'enchantress', playerId: me.id, left: q.left - 1 });
        },
      };
    }
    case 'tourney':
      return {
        name: 'Grand Tourney',
        text: 'Equal strengths are discarded. Of the others the strongest wins the reward of any place.',
        steps: [() => one('Which hand card do you send? The others do not see it yet.', 'card', me.hand.map((c) => cardChoice(c)))],
        apply: ([[uid]]) => {
          state.tourney = { ...state.tourney, [me.id]: uid };
          if (!state.questions?.some((x) => x.kind === 'tourney')) judgeTourney(state);
        },
      };
    case 'reward': {
      const plan = (picks: string[][]) => extras(state, me, (q.places.length > 1 ? (picks[0]?.[0] as LocationId) : undefined) ?? q.places[0]);
      return {
        name: q.why,
        text: q.withInfluence ? 'You take the reward of a place without a battle.' : 'You take the reward of the place, but not its Influence.',
        steps: (picks) => {
          if (picks.length === 0) {
            return q.places.length > 1
              ? one('Which reward do you take?', 'place', q.places.map((l) => placeChoice(l, { note: rewardNote(l, q.withInfluence), worth: placeWorth(state, me, l, q.withInfluence) })))
              : SKIP;
          }
          return plan(picks).steps[picks.length - 1]?.(picks.slice(1)) ?? null;
        },
        apply: ([[picked] = NONE, ...rest]) => {
          const place = (picked as LocationId) ?? q.places[0];
          const { apply } = extras(state, me, place);
          const { influence, after } = gainPlace(state, me, place, q.withInfluence);
          tell(
            state,
            `${q.why}: ${who(me)} took the reward of ${atPlace(place)}${influence ? `, ${influence} Influence` : ''}${place === 'harvest_field' ? ' and the Kingdom’s Favour' : ''}.`,
            { by: me },
          );
          after();
          apply(rest);
        },
      };
    }
    case 'queen': {
      const cards = queenCards(state, me);
      return {
        name: 'The Queen, Long Ago',
        text: FACTION_CARDS.nobility_adv_queen_long_ago.rulesText!,
        steps: COUNCIL_IDS.map((council) => (picks: string[][]) =>
          upTo(
            1,
            `Send a card to the ${councilName(council)}?`,
            'card',
            cards
              .filter((c) => !picks.some(([uid]) => uid === c.uid))
              .map((c) =>
                cardChoice(c, {
                  note: `${count(getCardVotes(state, me, c), 'vote')}, ${me.lost.includes(c) ? 'lost' : 'discarded'}`,
                  worth: getCardVotes(state, me, c),
                }),
              ),
            'No card there',
          ),
        ),
        apply: (picks) => {
          const parts = COUNCIL_IDS.flatMap((council, i) => {
            const uid = picks[i]?.[0];
            if (!uid) return [];
            const card = clean(takeFrom(me.lost, uid) ?? takeFrom(me.discard, uid)!);
            state.councils[council].push({ card, ownerId: me.id });
            return [`${titleOf(card)} to the ${councilName(council)}`];
          });
          if (parts.length) tell(state, `The Queen, Long Ago: ${who(me)} sent ${list(parts)}.`, { by: me });
        },
      };
    }
    case 'turn_order': {
      const PLACES = ['first', 'second', 'third', 'fourth'];
      return {
        name: 'Propaganda Advisor',
        text: ALL_KINGDOM_CARDS.kg_propaganda_advisor.rulesText,
        steps: Array.from({ length: state.players.length - 1 }, (_, i) => (picks: string[][]) =>
          one(
            `Who is ${PLACES[i]} in the turn order this year?`,
            'player',
            state.orderTrack
              .filter((id) => !picks.some(([p]) => p === id))
              .map((id) => ({ id, label: id === me.id ? 'You' : playerOf(state, id).name, playerId: id, worth: id === me.id ? 9 : 5 - state.orderTrack.indexOf(id) })),
          ),
        ),
        apply: (picks) => {
          const first = picks.map(([id]) => id);
          state.orderTrack = [...first, ...state.orderTrack.filter((id) => !first.includes(id))];
          state.activePlayerId = state.orderTrack[0];
          tell(state, `Propaganda Advisor: ${who(me)} set the turn order: ${state.orderTrack.map((id) => who({ id })).join(', ')}.`, {
            by: me,
            about: rivalsOf(state, me.id).map((p) => p.id),
          });
        },
      };
    }
  }
}

function judgeTourney(state: OkcState) {
  const entries = Object.entries(state.tourney ?? {}).map(([id, uid]) => {
    const player = playerOf(state, id);
    const card = player.hand.find((c) => c.uid === uid)!;
    return { player, card, strength: getEffectiveCardDef(card).strength };
  });
  delete state.tourney;
  const equal = entries.filter((e) => entries.some((o) => o !== e && o.strength === e.strength));
  const winner = entries.filter((e) => !equal.includes(e)).sort((a, b) => b.strength - a.strength)[0];
  for (const e of equal) e.player.discard.push(clean(takeFrom(e.player.hand, e.card.uid)!));
  tell(
    state,
    `Grand Tourney: ${list(entries.map((e) => `${who(e.player)} sent ${named(e.card)}`))}. ${equal.length ? 'Equal strengths are discarded. ' : ''}${
      winner ? `${who(winner.player)} ${verb(winner.player, 'wins', 'win')} and ${verb(winner.player, 'takes', 'take')} the reward of any place.` : 'Nobody wins.'
    }`,
    { about: entries.map((e) => e.player.id) },
  );
  if (winner) {
    ask(state, { kind: 'reward', playerId: winner.player.id, places: [...LOCATION_ORDER], why: 'Grand Tourney', withInfluence: true });
  }
}

// ---------------------------------------------------------------------------
// The whole list, and using one of them

/** Looks up a power by its name: `kingdom:kg_the_boatman`, `cmd:flank:<card>`, `place:castle`, `q:12`... */
export function powerFor(state: OkcState, me: OkcPlayerState, id: string): Power | null {
  const [kind, a = '', ...rest] = id.split(':');
  const b = rest.join(':');
  switch (kind) {
    case 'cmd':
      return commandPower(state, me, a as CommandKind, b);
    case 'card':
      return ownCardPower(state, me, a);
    case 'favour':
      return a ? simulacrumPower(state, me, a as FactionId) : favourPower(state, me);
    case 'tactic':
      return tacticPower(state, me, a);
    case 'hq':
      return hqPower(state, me, a);
    case 'kingdom':
      return kingdomPower(state, me, a);
    case 'council':
      return councilPower(state, me, a as CouncilId);
    case 'buy':
      return buyPower(state, me, a);
    case 'road':
      return bidPower(state, me, a);
    case 'steal':
      return stealPower(state, me, a);
    case 'place':
      return LOCATIONS[a as LocationId] ? placePower(state, me, a as LocationId) : null;
    case 'q':
      return questionPower(state, me, Number(a));
  }
  return null;
}

/** Everything this player owns that can be used at some time of the year. */
export function powersOf(state: OkcState, me: OkcPlayerState): string[] {
  const commands = (card: CardInstance, region?: RegionId) => getCardCommands(state, me, card, region).map((c) => `cmd:${c}:${card.uid}`);
  const ids = [
    ...(state.questions ?? []).filter((q) => q.playerId === me.id).map((q) => `q:${q.id}`),
    ...placedCards(state, me.id).flatMap(({ rc, region }) => [...commands(rc.card, region), `card:${rc.card.uid}`]),
    ...me.hand.flatMap((card) => commands(card).filter((c) => c.startsWith('cmd:deploy'))),
    ...COUNCIL_IDS.flatMap((c) => state.councils[c].flatMap((e) => (e.card && e.ownerId === me.id ? [`card:${e.card.uid}`] : []))),
    'favour',
    ...rivalsOf(state, me.id).map((p) => `favour:${p.faction}`),
    ...[...me.occupiedKingdom.map((s) => s.kingdomDefId), ...REGION_IDS.flatMap((r) => state.regionAttachments[r].filter((a) => a.ownerId === me.id).map((a) => a.defId))].map((k) => `kingdom:${k}`),
    ...me.tactics.map((t) => `tactic:${t.defId}`),
    ...me.hqs.map((h) => `hq:${h.defId}`),
    'council:secrets',
    'council:oaths',
    ...state.players.flatMap((p) => siteItems(p).map((s) => `buy:${s}`)),
    ...(state.phase === 'spring_resolve_bids'
      ? [
          ...roadSpaces(state, me).map((s) => `road:${roadCard(state, s)}`),
          ...rivalsOf(state, me.id).flatMap((p) => p.occupiedKingdom.map((s) => `steal:${s.kingdomDefId}`)),
        ]
      : []),
    ...(state.phase === 'summer_claim_reward' ? LOCATION_ORDER.map((l) => `place:${l}`) : []),
  ];
  return ids.filter((id) => powerFor(state, me, id));
}

const NOW: Partial<Record<OkcState['phase'], When>> = {
  spring_resolve_bids: 'bids',
  spring_actions: 'spring',
  summer_clash_day: 'day',
  summer_claim_reward: 'reward',
  autumn_actions: 'autumn',
};
export const WHEN_WORDS: Record<When, string> = {
  spring: 'In spring, after the cards are laid',
  day: 'In a battle',
  autumn: 'In autumn',
  bids: 'When the bids are open',
  reward: 'After you won a battle',
  question: 'Now',
};

/** Why this power cannot be used at this moment; null when it can. */
export function whyNot(state: OkcState, me: OkcPlayerState, id: string): string | null {
  const power = powerFor(state, me, id);
  if (!power) return 'You do not have it.';
  if (power.when === 'question') return null;
  if (power.used) {
    return id.startsWith('tactic:') ? (me.tactics.find((t) => t.defId === id.slice(7))?.burned ? 'Burned' : 'Used up') : id.startsWith('cmd:') && power.when === 'day' ? 'Used in this battle' : 'Used this year';
  }
  if (power.when !== NOW[state.phase]) return WHEN_WORDS[power.when];
  if (state.questions?.length || state.activePlayerId !== me.id) return 'Wait for your turn';
  return power.blocked ?? null;
}

export const usablePowers = (state: OkcState, me: OkcPlayerState) => powersOf(state, me).filter((id) => whyNot(state, me, id) === null);

/** The next question of a power after these picks; steps with nothing to ask are answered on the way. */
export function nextStep(power: Power, picks: string[][]): { step: Step | null; picks: string[][] } {
  let all = picks;
  for (;;) {
    const step = typeof power.steps === 'function' ? power.steps(all) : (power.steps[all.length]?.(all) ?? null);
    // hidden cards to look at are a step even when nothing can be picked
    if (!step || step.max > 0 || step.show?.length) return { step, picks: all };
    all = [...all, []];
  }
}

/** Uses a power with these picks, or changes nothing and says no. */
export function usePower(state: OkcState, me: OkcPlayerState, id: string, picks: string[][]): boolean {
  if (whyNot(state, me, id) !== null) return false;
  const power = powerFor(state, me, id)!;
  let given: string[][] = [];
  for (;;) {
    const { step, picks: all } = nextStep(power, given);
    given = all;
    if (!step) break;
    const pick = picks[given.length];
    if (!pick || pick.length < step.min || pick.length > step.max) return false;
    if (new Set(pick).size !== pick.length || pick.some((p) => !step.choices.some((c) => c.id === p))) return false;
    given = [...given, pick];
  }
  if (picks.length > given.length) return false;
  power.apply(given);
  return true;
}
