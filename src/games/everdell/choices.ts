import { listNames } from '../../hub/words';
import { RESOURCE_LIST } from './assets';
import { EVERDELL_CARD_MAP } from './data';
import {
  anyWord,
  bagWords,
  cardsWord,
  defOf,
  emptyBag,
  freePlayBlocked,
  getPlacedWorkerSpots,
  goodsWord,
  greenOutlook,
  HAND_LIMIT,
  handRoom,
  isAnimal,
  nameOf,
  placeBlocked,
  placesFor,
  pointsWord,
  ruinTargets,
  samePlace,
  takersOfCards,
  takersOfGoods,
  totalResources,
  waysToPlay,
  type PayWay,
} from './rules';
import type { CityCard, EverdellAnswer, EverdellState, PendingChoice, PlaceRef, Resource, ResourceBag } from './types';

/** A card you can point at. */
export interface Pick {
  key: string;
  defId: string;
  /** Whose city it is in, if there are several. */
  ownerId?: string;
  /** Why it cannot be chosen. */
  why?: string;
  /** What it brings, in a few words, and in goods. */
  note?: string;
  goods?: ResourceBag;
  ways?: PayWay[];
}

export interface PlacePick {
  place: PlaceRef;
  why?: string;
}

/** What a question offers. The engine takes exactly what is offered here. */
export type Form =
  | { type: 'bundles'; options: { resource: Resource; count: number }[] }
  | { type: 'goods'; own: boolean; have: ResourceBag; min: number; max: number; takers?: string[]; go: (goods: ResourceBag) => string }
  | { type: 'amount'; resource: Resource; max: number; worth: number; takers?: string[] }
  | { type: 'cards'; picks: Pick[]; min: number; max: number; takers?: string[]; go: (n: number) => string }
  | { type: 'play'; picks: Pick[] }
  | { type: 'places'; places: PlacePick[] }
  | { type: 'move'; from: PlaceRef[]; to: PlacePick[] }
  | { type: 'pile'; deck: number; discard: number };

export interface Question {
  title: string;
  /** The card, place or event that asks. */
  about?: string;
  /** What to do. */
  say: string;
  /** What the others read meanwhile, after the name. */
  wait: string;
  /** The button that takes nothing. Without it something has to be chosen. */
  skip?: string;
  form: Form;
}

const KNOWN_CHOICE_KINDS = new Set<string>([
  'choose-any-resource', 'one-of', 'summer-meadow', 'haven-discard', 'journey-discard',
  'discard-draw', 'discard-for-any', 'discard-for-vp', 'scholars', 'gift-cards', 'refill-hand',
  'teacher', 'scrolls', 'undertaker', 'cemetery-pile', 'free-play-revealed', 'play-offer',
  'ruins-target', 'university', 'thieves', 'croak-wart', 'copy-green', 'copy-place',
  'ranger-move', 'bring-back', 'spend-for-vp', 'swap-goods', 'monastery', 'marketing', 'management',
]);

export const isKnownChoice = (q: { kind?: string } | null | undefined): q is PendingChoice =>
  Boolean(q?.kind && KNOWN_CHOICE_KINDS.has(q.kind));

const FREE: PayWay = { via: 'price', cost: emptyBag(), off: 0, pay: emptyBag(), plan: {} };

export function questionOf(state: EverdellState, q: PendingChoice): Question {
  const me = state.players.find((p) => p.id === q.playerId)!;
  const about = q.by;
  const title = about ? nameOf(about) : '';
  const own = totalResources(me.resources);
  const goodsFor = takersOfGoods(state, me.id).map((p) => p.id);
  const nobody = (what: string) => ` Nobody can take ${what} now, so ${what === 'it' ? 'it goes' : 'they go'} back to the supply.`;
  const names = (ids: readonly string[]) => listNames(ids.map((id) => state.players.find((p) => p.id === id)!.name));
  /** With only one who can take a gift, the question names them instead of asking. */
  const goodsForOne = goodsFor.length === 1 && names(goodsFor);
  const noRoom = (takers: readonly string[]) => {
    const full = goodsFor.filter((id) => !takers.includes(id));
    return full.length ? ` ${names(full)} ${full.length > 1 ? 'have' : 'has'} too many cards already.` : '';
  };

  const hand = (why?: (defId: string) => string | undefined): Pick[] => me.hand.map((defId, i) => ({ key: `h${i}`, defId, why: why?.(defId) }));
  const meadow = (): Pick[] => state.meadow.flatMap((defId, i) => (defId ? [{ key: `m${i}`, defId }] : []));
  const city = (cards: CityCard[], note: (c: CityCard) => string): Pick[] => cards.map((c) => ({ key: c.uid, defId: c.defId, note: note(c) }));
  const back = (cards: CityCard[]): Pick[] => cards.map((c) => {
    const { cost } = defOf(c)!;
    return { key: c.uid, defId: c.defId, ...(totalResources(cost) ? { note: 'You get', goods: cost } : { note: 'You get nothing back' }) };
  });
  const free = (pick: Pick, limit = Infinity): Pick => {
    const def = EVERDELL_CARD_MAP[pick.defId];
    const why = def.baseVp > limit ? `Worth more than ${pointsWord(limit)}.` : freePlayBlocked(state, me, def);
    return why ? { ...pick, why } : { ...pick, ways: [FREE] };
  };
  const cheaper = (pick: Pick, off: number): Pick => {
    const { ways, reason } = waysToPlay(state, me, EVERDELL_CARD_MAP[pick.defId], off);
    return ways.length ? { ...pick, ways } : { ...pick, why: reason };
  };

  switch (q.kind) {
    case 'choose-any-resource':
      return {
        title: title || 'Resources', about,
        say: `Take ${anyWord(q.remaining)}.`,
        wait: `is choosing ${q.remaining === 1 ? 'a resource' : `${q.remaining} resources`}`,
        form: { type: 'goods', own: false, have: { twig: q.remaining, resin: q.remaining, pebble: q.remaining, berry: q.remaining }, min: q.remaining, max: q.remaining, go: () => (q.remaining === 1 ? 'Take it' : 'Take them') },
      };
    case 'one-of':
      return {
        title, about,
        say: q.onUid ? 'What do you put on your Storehouse? A worker can fetch it later.' : 'Take one of these.',
        wait: 'is choosing a resource',
        form: { type: 'bundles', options: q.options },
      };
    case 'summer-meadow': {
      const max = Math.min(q.remaining, handRoom(me), meadow().length);
      return {
        title: title || 'Summer', about,
        say: `${about ? 'Take' : max === 1 ? 'You may take' : 'You may take up to'} ${cardsWord(max)} from the Meadow into your hand.${max < q.remaining ? ' Your hand has no room for more.' : ''}`,
        wait: `is taking ${max === 1 ? 'a card' : 'cards'} from the Meadow`,
        skip: about ? undefined : 'Take none',
        form: { type: 'cards', picks: meadow(), min: about ? max : 1, max, go: (n) => `Take ${cardsWord(n)}` },
      };
    }
    case 'haven-discard':
      return {
        title: 'Haven', about: 'haven',
        say: 'Discard as many cards as you like. Every 2 cards bring you 1 resource of your choice.',
        wait: 'is choosing cards to discard',
        skip: 'Keep my cards',
        form: {
          type: 'cards', picks: hand(), min: 1, max: me.hand.length,
          go: (n) => { const got = Math.floor((q.discarded + n) / 2); return `Discard ${n} for ${got ? `${got} ${got === 1 ? 'resource' : 'resources'}` : 'nothing'}`; },
        },
      };
    case 'journey-discard':
      return {
        title: `Journey for ${pointsWord(q.targetVp)}`,
        say: `Choose the ${cardsWord(q.remaining)} you discard for it.`,
        wait: 'is choosing cards for a Journey',
        form: { type: 'cards', picks: hand(), min: q.remaining, max: q.remaining, go: (n) => `Discard ${cardsWord(n)}` },
      };
    case 'discard-draw':
      return {
        title, about,
        say: `Discard as many cards as you like. Each one brings you ${q.drawPer} new ones, up to ${HAND_LIMIT} cards in your hand.`,
        wait: 'is choosing cards to swap',
        skip: 'Keep my cards',
        form: { type: 'cards', picks: hand(), min: 1, max: Math.min(q.maxDiscard, me.hand.length), go: (n) => `Discard ${n}, draw ${Math.min(n * q.drawPer, handRoom(me) + n)}` },
      };
    case 'discard-for-any':
      return {
        title, about,
        say: `Discard up to ${cardsWord(q.maxDiscard)}. Each one brings you 1 resource of your choice.`,
        wait: 'is choosing cards to discard',
        skip: 'Keep my cards',
        form: { type: 'cards', picks: hand(), min: 1, max: Math.min(q.maxDiscard, me.hand.length), go: (n) => `Discard ${n} for ${n} ${n === 1 ? 'resource' : 'resources'}` },
      };
    case 'discard-for-vp':
      return {
        title: title || 'Bard', about: about ?? 'bard',
        say: `Discard up to ${cardsWord(q.maxAmount)} from your hand: 1 point for each.`,
        wait: 'is choosing cards to discard',
        skip: 'Keep my cards',
        form: { type: 'cards', picks: hand(), min: 1, max: Math.min(q.maxAmount, me.hand.length), go: (n) => `Discard ${n} for ${pointsWord(n)}` },
      };
    case 'scholars':
      return {
        title, about,
        say: 'Lay up to 3 animals from your hand beneath the event: 2 points for each.',
        wait: 'is choosing animals for an event',
        skip: 'Lay down none',
        form: { type: 'cards', picks: hand((id) => (isAnimal(id) ? undefined : 'Not an animal.')), min: 1, max: 3, go: (n) => `Lay down ${n} for ${pointsWord(2 * n)}` },
      };
    case 'gift-cards': {
      const n = Math.min(2, me.hand.length);
      const takers = takersOfCards(state, me.id, n).map((p) => p.id);
      return {
        title, about,
        say: takers.length ? `Choose ${cardsWord(n)} ${takers.length === 1 ? `for ${names(takers)}` : 'and who gets them'}.${noRoom(takers)}` : `Choose ${cardsWord(n)}. Nobody can take them, so they are discarded.`,
        wait: 'is choosing cards to give away',
        form: { type: 'cards', picks: hand(), min: n, max: n, takers, go: () => (takers.length ? `Give ${cardsWord(n)}` : `Discard ${cardsWord(n)}`) },
      };
    }
    case 'refill-hand':
      return {
        title, about,
        say: `Discard as many cards as you like. Then you fill up your hand to ${HAND_LIMIT}.`,
        wait: 'is choosing cards to discard',
        form: { type: 'cards', picks: hand(), min: 0, max: me.hand.length, go: (n) => `Discard ${n || 'none'}, draw ${handRoom(me) + n}` },
      };
    case 'teacher': {
      const takers = takersOfCards(state, me.id, 1).map((p) => p.id);
      return {
        title, about,
        say: !takers.length ? 'Which card do you keep? Nobody can take the other one, so it is discarded.'
          : `${takers.length === 1 ? `Which card do you keep? ${names(takers)} gets the other one.` : 'Which card do you keep, and who gets the other one?'}${noRoom(takers)}`,
        wait: 'is choosing a card to keep',
        form: { type: 'cards', picks: q.cards.map((defId, i) => ({ key: String(i), defId })), min: 1, max: 1, takers, go: () => 'Keep this one' },
      };
    }
    case 'scrolls':
      return {
        title, about,
        say: 'Take any of these cards into your hand. Each one you leave here is worth 1 point.',
        wait: 'is looking at old scrolls',
        form: { type: 'cards', picks: q.cards.map((defId, i) => ({ key: String(i), defId })), min: 0, max: Math.min(handRoom(me), q.cards.length), go: (n) => `Take ${n || 'none'}, ${pointsWord(q.cards.length - n)}` },
      };
    case 'undertaker': {
      const n = Math.min(3, meadow().length);
      return {
        title, about,
        say: `Choose ${cardsWord(n)} in the Meadow to discard. New ones come, and then you take 1 card from the Meadow.`,
        wait: 'is clearing cards from the Meadow',
        form: { type: 'cards', picks: meadow(), min: n, max: n, go: () => `Discard ${cardsWord(n)}` },
      };
    }
    case 'cemetery-pile':
      return {
        title, about,
        say: 'You will see up to 4 cards and may play 1 of them for free. Where do they come from?',
        wait: 'is choosing where to look for cards',
        form: { type: 'pile', deck: state.deck.length, discard: state.discard.length },
      };
    case 'free-play-revealed':
      return {
        title: title || (q.source === 'postal' ? 'Postal Pigeon' : 'Cemetery'), about: about ?? (q.source === 'postal' ? 'postal-pigeon' : 'cemetery'),
        say: `You may play 1 of these cards for free${q.maxCost < 10 ? `, if it is worth up to ${pointsWord(q.maxCost)}` : ''}. The rest is discarded.`,
        wait: 'is choosing a card to play for free',
        skip: 'Play none',
        form: { type: 'play', picks: q.cards.map((defId, i) => free({ key: String(i), defId }, q.maxCost < 10 ? q.maxCost : undefined)) },
      };
    case 'play-offer':
      if (q.source === 'queen') {
        return {
          title, about,
          say: 'Play a card worth up to 3 points for free, from your hand or from the Meadow.',
          wait: 'is choosing a card to play for free',
          skip: 'Play none',
          form: { type: 'play', picks: [...hand(), ...meadow()].map((pick) => free(pick, 3)) },
        };
      }
      return {
        title, about,
        say: q.cards ? `You may play 1 of these cards right away for ${q.off} less.` : `Play a card from the Meadow for ${q.off} less.`,
        wait: 'is choosing a card to play',
        skip: q.cards ? 'Keep them in my hand' : 'Play none',
        form: { type: 'play', picks: (q.cards ? hand().slice(-q.cards.length) : meadow()).map((pick) => cheaper(pick, q.off)) },
      };
    case 'ruins-target':
      return {
        title: 'Ruins', about: 'ruins',
        say: 'Which building do you tear down? You get back what it cost, and 2 cards.',
        wait: 'is choosing a building to tear down',
        form: { type: 'cards', picks: back(ruinTargets(me, q.excludeUid)), min: 1, max: 1, go: () => 'Tear it down' },
      };
    case 'university':
      return {
        title, about,
        say: 'Which card do you discard from your city? You get back what it cost, and 1 resource of your choice and 1 point on top.',
        wait: 'is choosing a card to discard',
        form: { type: 'cards', picks: back(me.city.filter((c) => c.uid !== q.excludeUid && defOf(c))), min: 1, max: 1, go: () => 'Discard it' },
      };
    case 'thieves':
      return {
        title, about,
        say: 'Lay up to 2 animals from your city beneath the event: 3 points for each.',
        wait: 'is choosing animals for an event',
        skip: 'Lay down none',
        form: { type: 'cards', picks: city(me.city.filter((c) => isAnimal(c.defId)), (c) => `now ${pointsWord(defOf(c)!.baseVp)}`), min: 1, max: 2, go: (n) => `Lay down ${n} for ${pointsWord(3 * n)}` },
      };
    case 'croak-wart':
      return {
        title, about,
        say: 'Choose 2 cards from your city to discard.',
        wait: 'is choosing cards to discard',
        form: { type: 'cards', picks: city(me.city.filter(defOf), (c) => `now ${pointsWord(defOf(c)!.baseVp)}`), min: 2, max: 2, go: () => 'Discard these 2' },
      };
    case 'copy-green': {
      const owners = q.ownerId === 'any' ? state.players.filter((p) => p.id !== (q.exceptId ?? me.id)) : state.players.filter((p) => p.id === q.ownerId);
      const picks = owners.flatMap((owner) =>
        owner.city
          .filter((c) => c.uid !== q.excludeUid && c.defId !== q.excludeDefId && defOf(c)?.category === 'green')
          .filter((c) => !q.chained || (c.defId !== 'chip-sweep' && c.defId !== 'miner-mole'))
          // It is about the building itself, and nobody has one for somebody else's goods.
          .filter((c) => c.defId !== 'storehouse' || owner.id === me.id)
          .map((c): Pick => {
            const note = greenOutlook(me, owner, c.defId, c.uid);
            return { key: c.uid, defId: c.defId, ownerId: q.ownerId === 'any' ? owner.id : undefined, ...(note ? { note } : { why: q.ownerId === 'any' ? 'brings nothing now' : 'Brings nothing now' }) };
          })
      );
      return {
        title: title || (q.ownerId === 'any' ? 'Miner Mole' : 'Chip Sweep'), about,
        say: q.ownerId === me.id ? 'Choose a green card. It works once more.'
          : `Choose a green card ${q.exceptId ? '' : `in the city of ${owners.length === 1 ? owners[0].name : 'another player'}`}. It works once for you.`.replace(' .', '.'),
        wait: 'is choosing a green card',
        form: { type: 'cards', picks, min: 1, max: 1, go: () => 'Use this one' },
      };
    }
    case 'copy-place': {
      const discards = (id: string) => (id === 'f-15007' || id === 'f-15008') && me.hand.length === 0;
      const places = q.source === 'clock-tower'
        ? getPlacedWorkerSpots(state, me.id).filter((p) => p.zone === 'forest' || (p.zone === 'basic' && p.id !== 'haven'))
        : placesFor(state, me.id).filter((p) => (p.zone === 'basic' && p.id !== 'haven') || (p.zone === 'forest' && q.source === 'lookout'));
      return {
        title, about,
        say: q.source === 'clock-tower'
          ? 'You may pay 1 point from your Clock Tower to use one of these places once more.'
          : `Choose any place in the valley${q.source === 'lookout' ? ' or in the forest' : ''}, even a taken one.`,
        wait: 'is choosing a place',
        skip: q.source === 'clock-tower' ? 'Keep the point' : undefined,
        form: { type: 'places', places: places.map((place) => ({ place, why: place.zone === 'forest' && discards(place.id) ? 'You have no card to discard.' : undefined })) },
      };
    }
    case 'ranger-move':
      return {
        title: 'Ranger', about: 'ranger',
        say: 'Move one of your workers to another place and use that one.',
        wait: 'is moving a worker',
        skip: 'Move nobody',
        form: { type: 'move', from: getPlacedWorkerSpots(state, me.id), to: placesFor(state, me.id).map((place) => ({ place, why: placeBlocked(state, me, place) ?? undefined })) },
      };
    case 'bring-back':
      return {
        title, about,
        say: 'Which of your workers comes home at once?',
        wait: 'is bringing a worker home',
        form: { type: 'places', places: getPlacedWorkerSpots(state, me.id).map((place) => ({ place })) },
      };
    case 'spend-for-vp': {
      const max = Math.min(q.maxAmount, me.resources[q.resource]);
      const worth = q.vpPerUnit ?? 1;
      const verb = q.giveToOpponent ? `give ${goodsForOne || 'another player'}` : about && !EVERDELL_CARD_MAP[about] ? 'lay down' : 'pay';
      return {
        title: title || 'Resources for points', about,
        say: `You may ${verb} ${max === 1 ? `${goodsWord(q.resource, 1)} for ${pointsWord(worth)}` : `up to ${goodsWord(q.resource, max)}: ${pointsWord(worth)} for each`}.${q.giveToOpponent && !goodsFor.length ? nobody('them') : ''}`,
        wait: `may turn ${goodsWord(q.resource, 2).slice(2)} into points`,
        skip: max === 1 ? 'Keep it' : 'Keep them',
        form: { type: 'amount', resource: q.resource, max, worth, takers: q.giveToOpponent ? goodsFor : undefined },
      };
    }
    case 'swap-goods':
      return {
        title, about,
        say: 'You may give back up to 2 of your resources and take as many others for them.',
        wait: 'may swap resources',
        skip: 'Swap nothing',
        form: { type: 'goods', own: true, have: me.resources, min: 1, max: Math.min(2, own), go: (g) => `Give back ${bagWords(g)}` },
      };
    case 'monastery':
      return {
        title, about,
        say: `Which 2 resources do you give ${goodsForOne ? `to ${goodsForOne}` : `away${goodsFor.length ? ', and who gets them' : ''}`}? You get 4 points.${goodsFor.length ? '' : nobody('them')}`,
        wait: 'is choosing resources to give away',
        form: { type: 'goods', own: true, have: me.resources, min: Math.min(2, own), max: Math.min(2, own), takers: goodsFor, go: (g) => `Give ${bagWords(g)}` },
      };
    case 'marketing':
      return {
        title, about,
        say: `You may give ${q.left < 3 ? `${q.left} more` : 'up to 3'} of your resources to ${goodsForOne || 'other players'}: 2 points for each.${goodsFor.length ? '' : nobody('them')}`,
        wait: 'is choosing resources to give away',
        skip: q.left < 3 ? 'That is all' : 'Give nothing',
        form: { type: 'goods', own: true, have: me.resources, min: 1, max: Math.min(q.left, own), takers: goodsFor, go: (g) => `Give ${bagWords(g)} for ${pointsWord(2 * totalResources(g))}` },
      };
    case 'management':
      return {
        title, about,
        say: 'Lay down up to 3 resources: 1 point for each berry or twig, 2 points for each resin or pebble.',
        wait: 'is choosing resources for an event',
        skip: 'Lay down none',
        form: { type: 'goods', own: true, have: me.resources, min: 1, max: Math.min(3, own), go: (g) => `Lay down for ${pointsWord(managementPoints(g))}` },
      };
    default:
      return {
        title: 'Continue',
        say: 'This step is from an older saved match.',
        wait: 'is continuing',
        skip: 'Continue',
        form: { type: 'cards', picks: [], min: 0, max: 0, go: () => 'Continue' },
      };
  }
}

export const managementPoints = (g: ResourceBag): number => g.berry + g.twig + 2 * (g.resin + g.pebble);

/** Is there anything to choose at all? */
export function canAnswer({ form }: Question): boolean {
  switch (form.type) {
    case 'bundles': return form.options.length > 0;
    case 'goods': return form.max > 0 && totalResources(form.have) >= form.min;
    case 'amount': return form.max > 0;
    case 'cards': return form.min === 0 || (form.max > 0 && form.picks.filter((p) => !p.why).length >= form.min);
    case 'play': return form.picks.some((p) => p.ways);
    case 'places': return form.places.some((p) => !p.why);
    case 'move': return form.from.some((from) => form.to.some((to) => !to.why && !samePlace(from, to.place)));
    case 'pile': return form.deck + form.discard > 0;
  }
}

export const isEmptyAnswer = (a: EverdellAnswer): boolean =>
  !(a.cards?.length || a.resource || a.amount || a.place || a.pile || (a.goods && totalResources(a.goods)));

/** Null, or why this answer cannot be taken. How a card is paid for is looked at when it is played. */
export function whyNotAnswer({ form, skip }: Question, a: EverdellAnswer): string | null {
  if (isEmptyAnswer(a)) return skip || (form.type === 'cards' && form.min === 0) ? null : 'Choose something first.';
  if ('takers' in form && form.takers?.length && !form.takers.includes(a.to ?? '')) return 'Choose who gets it.';
  const wrong = 'That is not possible here.';
  switch (form.type) {
    case 'bundles': return form.options.some((o) => o.resource === a.resource) ? null : wrong;
    case 'goods': {
      const goods = a.goods;
      if (!goods || !RESOURCE_LIST.every((r) => Number.isInteger(goods[r]) && goods[r] >= 0 && goods[r] <= form.have[r])) return wrong;
      const n = totalResources(goods);
      return n < form.min || n > form.max ? `Choose ${form.min === form.max ? form.min : `${form.min} to ${form.max}`}.` : null;
    }
    case 'amount': return Number.isInteger(a.amount) && a.amount! > 0 && a.amount! <= form.max ? null : `Choose 1 to ${form.max}.`;
    case 'cards': {
      const cards = a.cards ?? [];
      if (new Set(cards).size !== cards.length || cards.length < form.min || cards.length > form.max) return `Choose ${form.min === form.max ? form.min : `${form.min} to ${form.max}`}.`;
      for (const key of cards) {
        const pick = form.picks.find((p) => p.key === key);
        if (!pick || pick.why) return pick?.why ?? wrong;
      }
      return null;
    }
    case 'play': {
      const pick = a.cards?.length === 1 ? form.picks.find((p) => p.key === a.cards![0]) : undefined;
      return pick?.ways ? null : (pick?.why ?? wrong);
    }
    case 'places': {
      const pick = a.place && form.places.find((p) => samePlace(p.place, a.place!));
      return pick && !pick.why ? null : (pick?.why ?? wrong);
    }
    case 'move': {
      const { from, place } = a;
      if (!from || !place || !form.from.some((p) => samePlace(p, from))) return 'Choose one of your workers and where to go.';
      if (samePlace(from, place)) return 'That worker is already there.';
      const to = form.to.find((p) => samePlace(p.place, place));
      return to && !to.why ? null : (to?.why ?? wrong);
    }
    case 'pile': return a.pile && form[a.pile] > 0 ? null : 'There are no cards.';
  }
}
