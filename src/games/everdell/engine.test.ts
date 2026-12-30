import { describe, expect, it } from 'vitest';
import { chooseEverdellAiAction, playComputer } from './ai';
import { canAnswer, questionOf } from './choices';
import { EVERDELL_CARDS, EVERDELL_CARD_MAP, FOREST_LOCATIONS, SPECIAL_EVENTS } from './data';
import {
  applyEverdellAction,
  canPlayCard,
  citySpacesUsed,
  createEverdellGame,
  emptyBag,
  placeBlocked,
  scoreEverdellGame,
  workersAt,
  workersOn,
} from './engine';
import { newsFor, newsMoves, tell, turnLine, whyNotThere } from './telling';
import type { CityCard, EverdellAction, EverdellPlayer, EverdellSeatConfig, EverdellState, PlaceRef, ResourceBag } from './types';

const SEATS: EverdellSeatConfig[] = ['A', 'B', 'C', 'D'].map((name, i) => ({
  id: `p${i}`, name, color: '#8b5a2b', clan: 'Hedgehogs', isAi: false, aiDifficulty: 'sharp',
}));
const card = (uid: string, defId: string, more: Partial<CityCard> = {}): CityCard => ({
  uid, defId, occupied: false, resources: emptyBag(), vpTokens: 0, tuckedCount: 0, workers: [], ...more,
});
const city = (...ids: string[]): CityCard[] => ids.map((id, i) => card(`${id}-${i}`, id));
const bag = (goods: Partial<ResourceBag>): ResourceBag => ({ ...emptyBag(), ...goods });

/** A new match in which the players have what the test needs. */
function table(count: number, ...players: Partial<EverdellPlayer>[]): EverdellState {
  const state = createEverdellGame(SEATS.slice(0, count), 600 + count);
  state.players.forEach((p, i) => Object.assign(p, { hand: [], ...players[i] }));
  return state;
}
const act = (state: EverdellState, ...actions: EverdellAction[]) => actions.reduce(applyEverdellAction, state);
const place = (zone: 'basic' | 'forest' | 'event' | 'journey', id: string): EverdellAction => ({ type: 'place', place: { zone, id } });
const visit = (ownerId: string, cardUid: string): EverdellAction => ({ type: 'place', place: { zone: 'city', ownerId, cardUid } });
const play = (index: number, more: Partial<Extract<EverdellAction, { type: 'play-card' }>> = {}): EverdellAction => ({ type: 'play-card', source: 'hand', index, ...more });
const lastLog = (s: EverdellState) => s.log[s.log.length - 1].text;

describe('Everdell data & rules', () => {
  it('contains exact 128 base cards (48 unique), 11 forest locations & 16 special events', () => {
    expect(EVERDELL_CARDS).toHaveLength(48);
    expect(EVERDELL_CARDS.reduce((s, c) => s + c.count, 0)).toBe(128);
    expect(FOREST_LOCATIONS).toHaveLength(11);
    expect(SPECIAL_EVENTS).toHaveLength(16);
  });

  it('has the printed prices of the Twig Barge and the Dungeon, and a green Fairgrounds', () => {
    expect(EVERDELL_CARD_MAP['twig-barge'].cost).toEqual(bag({ twig: 1, pebble: 1 }));
    expect(EVERDELL_CARD_MAP.dungeon.cost).toEqual(bag({ resin: 1, pebble: 2 }));
    expect(EVERDELL_CARD_MAP.fairgrounds.category).toBe('green');
  });

  it('replays deterministically and enforces Occupied-Token free Critter play', () => {
    const s1 = createEverdellGame(SEATS.slice(0, 2), 9001);
    const s2 = createEverdellGame(SEATS.slice(0, 2), 9001);
    expect(JSON.stringify(s1)).toBe(JSON.stringify(s2));
    expect(s1.forestIds).toHaveLength(3); // 2P deals 3 forest locations

    // Build a Farm, then play Gatherer for FREE via Occupied Token!
    s1.players[0].city = [card('f1', 'farm')];
    s1.players[0].hand = ['gatherer', 'wanderer', 'harvester'];
    s1.players[0].resources = emptyBag();
    const check = canPlayCard(s1, s1.players[0], 'hand', 0);
    expect(check.ok).toBe(true);
    expect(check.freeVia).toBe('Farm');
    const after = act(s1, play(0, { payOccupied: true }));
    expect(after.players[0].city.find((c) => c.uid === 'f1')?.occupied).toBe(true);
    expect(after.players[0].city.some((c) => c.defId === 'gatherer')).toBe(true);

    // Wanderer takes 0 space; Harvester + Gatherer share 1 space!
    expect(citySpacesUsed([...after.players[0].city, card('h1', 'harvester'), card('w1', 'wanderer')])).toBe(2);
  });

  it('never spends Occupied, Crane, or the Fool target without an explicit choice', () => {
    // Occupied: paying normally leaves the Farm token untouched.
    const paid = act(table(2, { city: [card('f1', 'farm')], hand: ['gatherer'], resources: bag({ berry: 9 }) }), play(0));
    expect(paid.players[0].city.find((c) => c.uid === 'f1')?.occupied).toBe(false);
    expect(paid.players[0].city.some((c) => c.defId === 'gatherer')).toBe(true);

    // Crane: never auto-discarded; unaffordable without it, playable with it.
    const cr = table(2, { city: [card('cr1', 'crane')], hand: ['farm'] });
    expect(canPlayCard(cr, cr.players[0], 'hand', 0).ok).toBe(true); // playable via Crane
    expect(() => act(cr, play(0))).toThrow();
    const built = act(cr, play(0, { sacrificeUid: 'cr1' }));
    expect(built.players[0].city.map((c) => c.defId)).toEqual(['farm']);
    expect(built.discard).toContain('crane');

    // Fool: an explicit opponent is required.
    const fo = table(2, { hand: ['fool'], resources: bag({ berry: 3 }) });
    expect(() => act(fo, play(0))).toThrow();
    const fooled = act(fo, play(0, { targetOpponentId: 'p1' }));
    expect(fooled.players[1].city.some((c) => c.defId === 'fool')).toBe(true);
    expect(fooled.players[0].city.some((c) => c.defId === 'fool')).toBe(false);
  });

  it('completes full 2–4P AI games across all 4 seasons with zero stalls', () => {
    for (const count of [2, 3, 4]) {
      let st = createEverdellGame(SEATS.slice(0, count).map((s, i) => ({ ...s, isAi: true, aiDifficulty: i % 2 ? 'casual' : 'sharp' })), 200 + count);
      let guard = 0;
      while (st.phase === 'playing' && guard++ < 1500) st = applyEverdellAction(st, chooseEverdellAiAction(st));
      expect(st.phase).toBe('finished');
      expect(st.players.every((p) => p.season === 'finished')).toBe(true);
      const scores = scoreEverdellGame(st);
      expect(scores).toHaveLength(count);
      for (const s of scores) expect(s.cardsBase + s.vpTokens + s.prosperity + s.basicEvents + s.specialEvents + s.journey).toBe(s.total);
    }
  }, 90_000);

  it('lets no computer player end the year while a worker still helps', () => {
    const st = table(2, { aiDifficulty: 'casual', season: 'autumn', availableWorkers: 3 });
    for (let seed = 0; seed < 30; seed++) expect(chooseEverdellAiAction({ ...st, seed }).type).toBe('place');
  });

  it('enforces the 15-space city cap while allowing 0-space Wanderer', () => {
    const st = table(2, { city: city(...Array<string>(15).fill('farm')), resources: bag({ twig: 9, resin: 9, pebble: 9, berry: 9 }), hand: ['mine', 'wanderer', 'no-such-card'] });
    expect(citySpacesUsed(st.players[0].city)).toBe(15);
    expect(canPlayCard(st, st.players[0], 'hand', 0)).toMatchObject({ ok: false, reason: 'Your city is full (15 of 15).' });
    expect(canPlayCard(st, st.players[0], 'hand', 1).ok).toBe(true);
    expect(canPlayCard(st, st.players[0], 'hand', 2).ok).toBe(false);
  });

  it('requires explicit sacrificeUid for Innkeeper discount and rejects silent discard', () => {
    const st = table(2, { city: [card('ink1', 'innkeeper')], hand: ['doctor'], resources: bag({ berry: 1 }) });
    expect(canPlayCard(st, st.players[0], 'hand', 0).ok).toBe(true);
    expect(() => act(st, play(0))).toThrow();
    const after = act(st, play(0, { sacrificeUid: 'ink1' }));
    expect(after.players[0].city.map((c) => c.defId)).toEqual(['doctor']);
    expect(after.discard).toContain('innkeeper');
  });

  it('places workers on basic spots and enforces exclusive spot blocking', () => {
    const st = act(table(2), place('basic', '3-twigs'));
    expect(st.players[0].resources.twig).toBe(3);
    expect(st.activePlayerIndex).toBe(1);
    // Exclusive spot cannot be taken again by opponent
    expect(() => act(st, place('basic', '3-twigs'))).toThrow('A is already there');
  });

  it('prompts explicit choices for Woodcarver, Monk, Chip Sweep, and Miner Mole instead of auto-resolving', () => {
    // Woodcarver: spend up to 3 Twigs explicitly
    let wc = act(table(2, { hand: ['woodcarver'], resources: bag({ twig: 5, berry: 2 }) }), play(0));
    expect(wc.pending).toMatchObject({ kind: 'spend-for-vp', resource: 'twig', maxAmount: 3, vpPerUnit: 1 });
    expect(() => act(wc, { type: 'answer', amount: 4 })).toThrow();
    wc = act(wc, { type: 'answer', amount: 3 });
    expect(wc.players[0].vpTokens).toBe(3);
    expect(wc.players[0].resources.twig).toBe(2);

    // Monk: give up to 2 Berries to an opponent for 2 VP each
    let mk = act(table(2, { hand: ['monk'], resources: bag({ berry: 4 }) }), play(0));
    expect(mk.pending).toMatchObject({ kind: 'spend-for-vp', resource: 'berry', maxAmount: 2, vpPerUnit: 2, giveToOpponent: true });
    expect(() => act(mk, { type: 'answer', amount: 2 })).toThrow('Choose who gets it');
    mk = act(mk, { type: 'answer', amount: 2, to: 'p1' });
    expect(mk.players[0].vpTokens).toBe(4);
    expect(mk.players[1].resources.berry).toBe(2);

    // Chip Sweep: explicit own-green selection
    let cs = act(table(2, { city: [card('t1', 'twig-barge'), card('r1', 'resin-refinery')], hand: ['chip-sweep'], resources: bag({ berry: 3 }) }), play(0));
    expect(cs.pending).toMatchObject({ kind: 'copy-green', ownerId: 'p0' });
    cs = act(cs, { type: 'answer', cards: ['r1'] });
    expect(cs.players[0].resources.resin).toBe(1);

    // Miner Mole: explicit opponent-green selection
    let mm = act(table(2, { hand: ['miner-mole'], resources: bag({ berry: 3 }) }, { city: [card('ot1', 'twig-barge'), card('om1', 'mine')] }), play(0));
    expect(mm.pending).toMatchObject({ kind: 'copy-green', ownerId: 'any' });
    mm = act(mm, { type: 'answer', cards: ['om1'] });
    expect(mm.players[0].resources.pebble).toBe(1);
  });

  it('enforces exact Judge 1-for-1 resource swap (no flat -1 discount) and Ranger deployed worker move', () => {
    // Judge: Farm costs 2 Twig + 1 Resin. Having 2 Twig + 1 Pebble works ONLY via explicit swap!
    const jg = table(2, { city: [card('j1', 'judge')], hand: ['farm'], resources: bag({ twig: 2, pebble: 1 }) });
    expect(canPlayCard(jg, jg.players[0], 'hand', 0).ok).toBe(true);
    expect(() => act(jg, play(0))).toThrow();
    const broke = structuredClone(jg);
    broke.players[0].resources = bag({ twig: 2 });
    expect(canPlayCard(broke, broke.players[0], 'hand', 0)).toMatchObject({ ok: false, reason: 'You still need 1 resin.' });
    // Paid 2 Twig + 1 Pebble (Judge swapped Pebble for Resin), then Farm's green production grants +1 Berry!
    expect(act(jg, play(0, { judgeSwap: { give: 'pebble', for: 'resin' } })).players[0].resources).toEqual(bag({ berry: 1 }));

    // Ranger: moves a deployed worker from '3-twigs' to '2-resin' and grants +2 Resin!
    let rg = table(2, { availableWorkers: 1, hand: ['ranger'], resources: bag({ berry: 2 }) });
    rg.basicWorkers['3-twigs'] = ['p0'];
    rg = act(rg, play(0));
    expect(rg.pending?.kind).toBe('ranger-move');
    const from: PlaceRef = { zone: 'basic', id: '3-twigs' };
    expect(() => act(rg, { type: 'answer', from, place: from })).toThrow();
    rg = act(rg, { type: 'answer', from, place: { zone: 'basic', id: '2-resin' } });
    expect(rg.basicWorkers['3-twigs']).toEqual([]);
    expect(rg.basicWorkers['2-resin']).toEqual(['p0']);
    expect(rg.newest).toEqual({ at: 'basic:2-resin', from: 'basic:3-twigs' });
    expect(rg.players[0].resources.resin).toBe(2);
    expect(rg.players[0].availableWorkers).toBe(1);
    expect(rg.pending).toBeNull();
  });
});

describe('paying for cards', () => {
  it('lets you keep 3 resources of your choice with the Crane, and never pays more than the price', () => {
    const st = table(2, { city: [card('cr', 'crane')], hand: ['palace'], resources: bag({ twig: 2, resin: 3, pebble: 3 }) });
    // Palace: 2 twigs, 3 resin, 3 pebbles. The rarest stay unless something else is chosen.
    expect(act(st, play(0, { sacrificeUid: 'cr' })).players[0].resources).toEqual(bag({ pebble: 3 }));
    expect(act(st, play(0, { sacrificeUid: 'cr', pay: bag({ twig: 2, resin: 0, pebble: 3 }) })).players[0].resources).toEqual(bag({ resin: 3 }));
    expect(() => act(st, play(0, { sacrificeUid: 'cr', pay: bag({ twig: 1 }) }))).toThrow();
  });

  it('locks an animal up in the Dungeon for 3 less, a second one only with the Ranger', () => {
    const st = table(2, { city: [card('d', 'dungeon'), card('w', 'woodcarver'), card('m', 'monk')], hand: ['farm', 'farm'], resources: bag({}) });
    let after = act(st, play(0, { prisonerUid: 'w' }));
    expect(after.players[0].city.map((c) => c.defId)).toEqual(['dungeon', 'monk', 'farm']);
    expect(after.players[0].city[0]).toMatchObject({ tuckedCount: 1, tucked: ['woodcarver'] });
    after = act(after, place('basic', '3-twigs'));
    expect(canPlayCard(after, after.players[0], 'hand', 0).ok).toBe(false);
    after.players[0].city.push(card('r', 'ranger'));
    const prisoners = canPlayCard(after, after.players[0], 'hand', 0).ways.map((w) => w.prisoner);
    expect(prisoners).toEqual(['monk']); // the Ranger opens the cell and does not go in
  });

  it('makes room in a full city with the Crane or the Dungeon', () => {
    const full = city(...Array<string>(14).fill('farm'));
    const st = table(2, { city: [...full, card('cr', 'crane')], hand: ['mine'], resources: bag({ twig: 9, resin: 9, pebble: 9 }) });
    expect(canPlayCard(st, st.players[0], 'hand', 0).ways.map((w) => w.via)).toEqual(['crane']);
  });

  it('puts the Fool into Fairgrounds for free, and gives the berries of the Shepherd to another player', () => {
    const fair = table(3, { city: city('fairgrounds'), hand: ['fool'] });
    expect(act(fair, play(0, { payOccupied: true, targetOpponentId: 'p2' })).players[2].city[0].defId).toBe('fool');

    const st = table(3, { city: [card('ch', 'chapel', { vpTokens: 2 })], hand: ['shepherd'], resources: bag({ berry: 3 }) });
    expect(() => act(st, play(0))).toThrow('Choose who gets the berries.');
    const after = act(st, play(0, { targetOpponentId: 'p2' }));
    expect(after.players[2].resources.berry).toBe(3);
    expect(after.players[0]).toMatchObject({ resources: bag({ berry: 3 }), vpTokens: 2 });
  });
});

describe('cards', () => {
  it('tears down a building for the Ruins, also in a full city, and never without one', () => {
    const none = table(2, { hand: ['ruins'], city: city('monk') });
    expect(canPlayCard(none, none.players[0], 'hand', 0).ok).toBe(false);
    let st = table(2, { hand: ['ruins'], city: city(...Array<string>(14).fill('farm'), 'palace') });
    st = act(st, play(0));
    expect(st.pending?.kind).toBe('ruins-target');
    expect(() => act(st, { type: 'answer' })).toThrow();
    st = act(st, { type: 'answer', cards: ['palace-14'] });
    expect(st.players[0].resources).toEqual(EVERDELL_CARD_MAP.palace.cost);
    expect(st.players[0].hand).toHaveLength(2);
    expect(citySpacesUsed(st.players[0].city)).toBe(15);
  });

  it('keeps the goods of a Storehouse on the card until a worker fetches them', () => {
    let st = table(2, { hand: ['storehouse'], resources: bag({ twig: 1, resin: 1, pebble: 1 }) });
    st = act(st, play(0), { type: 'answer', resource: 'resin' });
    const store = st.players[0].city[0];
    expect(store.resources).toEqual(bag({ resin: 2 }));
    expect(st.players[0].resources).toEqual(emptyBag());
    st = act(st, place('basic', '3-twigs'), visit('p0', store.uid));
    expect(st.players[0].resources).toEqual(bag({ resin: 2 }));
    expect(st.players[0].city[0].resources).toEqual(emptyBag());
  });

  it('works off all green cards in spring: gains first, then one question after the other', () => {
    let st = table(2, {
      availableWorkers: 0, hand: [],
      city: city('monk', 'farm', 'general-store', 'teacher', 'harvester', 'gatherer', 'harvester', 'barge-toad'),
    });
    st = act(st, { type: 'prepare-season' });
    expect(st.players[0]).toMatchObject({ season: 'spring', availableWorkers: 3, resources: bag({ berry: 3, twig: 2 }) });
    const asked: string[] = [];
    while (st.pending) {
      asked.push(st.pending.by ?? '');
      const { form } = questionOf(st, st.pending);
      st = act(st, form.type === 'cards' ? { type: 'answer', cards: ['0'], to: 'p1' } : form.type === 'goods' ? { type: 'answer', goods: bag({ pebble: 1 }) } : { type: 'answer', amount: 2, to: 'p1' });
    }
    // Only one of the two Harvesters lives with a Gatherer.
    expect(asked).toEqual(['harvester', 'teacher', 'monk']);
    expect(st.players[0]).toMatchObject({ vpTokens: 4, resources: bag({ berry: 1, twig: 2, pebble: 1 }) });
    expect(st.players[1].hand).toHaveLength(1);
    expect(st.lastEvent).toMatchObject({ kind: 'season', playerId: 'p0', summary: '1 more worker. 2 twigs and 3 berries from the green cards.' });
  });

  it('counts 3 points for each pair of Gatherer and Harvester, not for every Gatherer', () => {
    const st = table(2, { city: city('gatherer', 'gatherer', 'harvester') });
    expect(scoreEverdellGame(st)[0].prosperity).toBe(3);
  });

  it('copies a card as if it stood in the city of the other player, and never a Storehouse there', () => {
    const st = act(table(2, { hand: ['miner-mole'], resources: bag({ berry: 3 }) }, { city: city('farm', 'general-store', 'storehouse') }), play(0));
    const { form } = questionOf(st, st.pending!);
    expect(form.type === 'cards' && form.picks.map((p) => p.defId)).toEqual(['farm', 'general-store']);
    expect(act(st, { type: 'answer', cards: ['general-store-1'] }).players[0].resources.berry).toBe(2);
  });

  it('plays a Meadow card for 3 less at an Inn, and pays its owner 1 point', () => {
    let st = table(2, { resources: bag({ pebble: 1 }) }, { city: [card('inn', 'inn')] });
    st.meadow = ['farm', 'castle', 'mine', 'farm', 'farm', 'farm', 'farm', 'farm'];
    st = act(st, visit('p1', 'inn'));
    expect(st.players[1].vpTokens).toBe(1);
    expect(() => act(st, { type: 'answer', cards: ['m1'] })).toThrow();
    st = act(st, { type: 'answer', cards: ['m2'] });
    expect(st.players[0].city[0].defId).toBe('mine');
    expect(st.players[0].resources).toEqual(bag({ pebble: 2 })); // the price of 3 was left out, and the Mine paid 1
    expect(st.meadow.every(Boolean)).toBe(true);
  });

  it('uses the Queen, the Cemetery, the University and the Lookout as printed', () => {
    let st = table(2, { city: [card('q', 'queen')], hand: ['castle', 'theater'] });
    st = act(st, visit('p0', 'q'));
    expect(() => act(st, { type: 'answer', cards: ['h0'] })).toThrow('Worth more than 3 points');
    expect(act(st, { type: 'answer', cards: ['h1'] }).players[0].city[1].defId).toBe('theater');

    st = table(2, { city: [card('c', 'cemetery')] });
    st.deck.push('castle', 'king', 'mine', 'farm');
    st = act(st, visit('p0', 'c'));
    expect(st.pending).toMatchObject({ kind: 'free-play-revealed', cards: ['farm', 'mine', 'king', 'castle'] });
    st = act(st, { type: 'answer', cards: ['2'] });
    expect(st.players[0].city[1].defId).toBe('king');
    expect(st.discard).toEqual(['farm', 'mine', 'castle']);

    st = table(2, { city: [card('u', 'university'), card('m', 'monastery', { workers: ['p0'] })], totalWorkers: 3, availableWorkers: 2 });
    st = act(st, visit('p0', 'u'), { type: 'answer', cards: ['m'] }, { type: 'answer', goods: bag({ berry: 1 }) });
    expect(st.players[0]).toMatchObject({ vpTokens: 1, resources: bag({ twig: 1, resin: 1, pebble: 1, berry: 1 }) });
    // The worker who lived in the Monastery lives in the University now.
    expect(st.players[0].city[0].stays).toEqual(['p0']);
    st = act(st, place('basic', '3-twigs'), place('basic', '2-resin'), place('basic', '1-berry'), { type: 'prepare-season' });
    expect(st.players[0].availableWorkers).toBe(2);
    expect(placeBlocked(st, st.players[0], { zone: 'city', ownerId: 'p0', cardUid: 'u' })).toContain('already there');

    st = table(2, { city: [card('l', 'lookout')] });
    st.basicWorkers['3-twigs'] = ['p1'];
    st = act(st, visit('p0', 'l'), { type: 'answer', place: { zone: 'basic', id: '3-twigs' } });
    expect(st.players[0].resources.twig).toBe(3);
  });

  it('gives 2 cards away in the Post Office and fills the hand up to 8, but nothing to players who have finished', () => {
    let st = table(3, { city: [card('po', 'post-office')], hand: ['farm', 'mine', 'inn'] }, { hand: Array<string>(7).fill('farm') }, { hand: [] });
    st = act(st, visit('p0', 'po'));
    expect(() => act(st, { type: 'answer', cards: ['h0', 'h1'], to: 'p1' })).toThrow(); // has room for only 1
    expect(questionOf(st, st.pending!).say).toBe('Choose 2 cards for C. B has too many cards already.');
    st = act(st, { type: 'answer', cards: ['h0', 'h1'], to: 'p2' });
    expect(st.players[2].hand).toEqual(['farm', 'mine']);
    st = act(st, { type: 'answer', cards: ['h0'] });
    expect(st.players[0].hand).toHaveLength(8);

    let alone = table(2, { city: [card('m', 'monastery')], resources: bag({ twig: 2 }) }, { season: 'finished' });
    alone = act(alone, visit('p0', 'm'), { type: 'answer', goods: bag({ twig: 2 }) });
    expect(alone.players[1].resources).toEqual(emptyBag());
    expect(alone.players[0].vpTokens).toBe(4);
  });

  it('turns over cards for the Postal Pigeon and only lets you play what fits', () => {
    let st = table(2, { hand: ['postal-pigeon'], city: city('mine'), resources: bag({ berry: 2 }) });
    st.deck.push('castle', 'farm');
    st = act(st, play(0));
    const { form } = questionOf(st, st.pending!);
    expect(form.type === 'play' && form.picks.map((p) => [p.defId, !!p.ways])).toEqual([['farm', true], ['castle', false]]);
    expect(() => act(st, { type: 'answer', cards: ['1'] })).toThrow();
    st = act(st, { type: 'answer' });
    expect(st.discard).toEqual(['farm', 'castle']);
  });
});

describe('places', () => {
  it('takes any number of cards in the Haven, and all of its forest cards at once', () => {
    let st = act(table(2, { hand: Array<string>(7).fill('farm') }), place('basic', 'haven'));
    st = act(st, { type: 'answer', cards: ['h0', 'h1', 'h2', 'h3', 'h4'] });
    expect(st.pending).toMatchObject({ kind: 'choose-any-resource', remaining: 2 });
    st = act(st, { type: 'answer', goods: bag({ pebble: 2 }) });
    expect(st.players[0]).toMatchObject({ hand: ['farm', 'farm'], resources: bag({ pebble: 2 }) });

    st = table(2, { hand: ['farm', 'farm', 'farm'] });
    st.forestIds = ['f-15008'];
    st = act(st, place('forest', 'f-15008'), { type: 'answer', cards: ['h0', 'h1', 'h2'] });
    expect(st.pending).toMatchObject({ kind: 'choose-any-resource', remaining: 3 });
  });

  it('gives points for a Journey only for the cards that were discarded', () => {
    let st = table(2, { season: 'autumn', hand: ['farm', 'farm', 'farm'] });
    expect(() => act(st, place('journey', '4'))).toThrow('You need 4 cards');
    st = act(st, place('journey', '3'));
    expect(() => act(st, { type: 'answer' })).toThrow();
    st = act(st, { type: 'answer', cards: ['h0', 'h1', 'h2'] });
    expect(st.players[0]).toMatchObject({ hand: [], journeySlots: [3] });
  });

  it('takes 2 cards from the Meadow and plays one of them for 1 less', () => {
    let st = table(2, { resources: bag({ twig: 1, resin: 1 }) });
    st.meadow = ['farm', 'king', 'mine', 'mine', 'mine', 'mine', 'mine', 'mine'];
    st.forestIds = ['f-15004'];
    st = act(st, place('forest', 'f-15004'), { type: 'answer', cards: ['m0', 'm1'] });
    expect(st.pending).toMatchObject({ kind: 'play-offer', off: 1, cards: ['farm', 'king'] });
    st = act(st, { type: 'answer', cards: ['h0'] });
    expect(st.players[0].city.map((c) => c.defId)).toEqual(['farm']);
    expect(st.players[0].hand).toEqual(['king']);
  });

  it('says honestly what a full hand could not take', () => {
    const st = act(table(2, { hand: Array<string>(8).fill('farm') }), place('basic', '2-cards-1-vp'));
    expect(st.players[0].hand).toHaveLength(8);
    expect(lastLog(st)).toBe('sent a worker to the valley|got 1 point|drew no card (the hand is full)');
  });
});

describe('seasons, events and the end', () => {
  it('asks before it spends a point of the Clock Tower, and not at all when you finish', () => {
    const tower = card('ct', 'clock-tower', { vpTokens: 3 });
    let st = table(2, { availableWorkers: 0, city: [tower] });
    st.basicWorkers['3-twigs'] = ['p0'];
    st = act(st, { type: 'prepare-season' });
    expect(st.pending).toMatchObject({ kind: 'copy-place', source: 'clock-tower' });
    expect(act(st, { type: 'answer' }).players[0]).toMatchObject({ season: 'spring', resources: emptyBag() });
    st = act(st, { type: 'answer', place: { zone: 'basic', id: '3-twigs' } });
    expect(st.players[0]).toMatchObject({ season: 'spring', resources: bag({ twig: 3 }) });
    expect(st.players[0].city[0].vpTokens).toBe(2);

    const end = table(2, { season: 'autumn', availableWorkers: 0, city: [tower] });
    end.basicWorkers['3-twigs'] = ['p0'];
    const done = act(end, { type: 'prepare-season' });
    expect(done.players[0].season).toBe('finished');
    expect(done.players[0].city[0].vpTokens).toBe(3);
    expect(done.basicWorkers['3-twigs']).toEqual(['p0']); // workers of a finished player stay
  });

  it('counts what was laid on a special event', () => {
    let st = table(2, { city: city('lookout', 'miner-mole'), resources: bag({ twig: 5 }) });
    st.specialEventIds = ['e-14903'];
    expect(placeBlocked(st, st.players[1], { zone: 'event', id: 'e-14903' })).toBe('You still need the Lookout and the Miner Mole.');
    st = act(st, place('event', 'e-14903'), { type: 'answer', amount: 2 });
    expect(st.players[0].resources.twig).toBe(3);
    expect(scoreEverdellGame(st)[0].specialEvents).toBe(4);

    st = table(2, { city: city('historian', 'ruins'), hand: Array<string>(7).fill('farm') });
    st.specialEventIds = ['e-14909'];
    st = act(st, place('event', 'e-14909'), { type: 'answer', cards: ['4'] });
    expect(st.players[0].hand).toHaveLength(8);
    expect(scoreEverdellGame(st)[0].specialEvents).toBe(4);

    st = table(2, { city: [card('d', 'dungeon', { tuckedCount: 2 }), card('m', 'monk')] });
    st.specialEventIds = ['e-14904'];
    expect(scoreEverdellGame(act(st, place('event', 'e-14904')))[0].specialEvents).toBe(6);
  });

  it('brings a worker home at once in A Well Run City', () => {
    let st = table(2, { city: city('chip-sweep', 'clock-tower') });
    st.specialEventIds = ['e-14910'];
    st = act(st, place('basic', '3-twigs'), place('basic', '2-resin'), place('event', 'e-14910'), { type: 'answer', place: { zone: 'basic', id: '3-twigs' } });
    expect(st.basicWorkers['3-twigs']).toEqual([]);
    expect(st.players[0].availableWorkers).toBe(1);
  });

  it('hands a seat to the computer and back, also in the middle of a question', () => {
    let st = act(table(2, { hand: ['woodcarver'], resources: bag({ twig: 5, berry: 2 }) }), play(0));
    const asked = st.pending;
    st = act(st, { type: 'stand-in', playerId: 'p0', on: true });
    expect(st.players[0]).toMatchObject({ isAi: true, standIn: true });
    expect(st.pending).toEqual(asked);
    st = playComputer(st);
    expect(st.pending).toBeNull();
    st = act(st, { type: 'stand-in', playerId: 'p0', on: false });
    expect(st.players[0].isAi).toBe(false);
    expect(st.players[0].standIn).toBeUndefined();
  });

  it('lets somebody who comes late play on for a computer player', () => {
    const st = act(table(3, { hand: ['farm'] }), { type: 'stand-in', playerId: 'p1', on: true });
    const joined = act(st, { type: 'take-over', playerId: 'p1', name: ' ada ' });
    expect(joined.players[1]).toMatchObject({ name: 'ada', isAi: false });
    expect(joined.players[1].standIn).toBeUndefined();
    expect(joined.players[1].hand).toEqual(st.players[1].hand);
    // Nobody can take the seat of a person, and two players never have the same name.
    expect(act(joined, { type: 'take-over', playerId: 'p1', name: 'Eve' }).players[1].name).toBe('ada');
    const twin = act(st, { type: 'take-over', playerId: 'p1', name: st.players[0].name });
    expect(new Set(twin.players.map((p) => p.name)).size).toBe(3);
  });

  it('goes on with a match that was saved by an older version', () => {
    const st = table(2, { city: [card('f', 'farm'), card('r', 'ruins')], hand: ['farm', 'farm', 'farm'] });
    for (const pending of [
      { kind: 'ruins-target', reason: 'Ruins: discard a Construction' },
      { kind: 'haven-discard', discarded: 1, reason: 'Haven' },
      { kind: 'discard-draw', maxDiscard: 3, drawPer: 2, reason: 'Forest' },
      { kind: 'discard-for-vp', maxAmount: 2, reason: 'Bard' },
      { kind: 'choose-any-resource', remaining: 1, reason: 'Queen' },
      { kind: 'free-play-revealed', cards: ['castle', 'king'], maxCost: 3, source: 'postal', reason: 'Postal Pigeon' },
      { kind: 'spend-for-vp', resource: 'twig', maxAmount: 1, vpPerUnit: 1, reason: 'Woodcarver' },
    ]) {
      const old = { ...structuredClone(st), pending: { playerId: 'p0', ...pending } } as unknown as EverdellState;
      old.players[0].resources = bag({ twig: 1 });
      expect(canAnswer(questionOf(old, old.pending!)) || pending.kind === 'free-play-revealed').toBe(true);
      expect(playComputer(old).pending?.kind).not.toBe(pending.kind);
    }
  });

  it('clears legacy fool-target and judge-swap pending choices safely', () => {
    for (const pending of [
      { playerId: 'p0', kind: 'fool-target', cardSource: 'hand', cardIndex: 0, reason: 'Fool' },
      { playerId: 'p0', kind: 'judge-swap', reason: 'Judge' },
    ]) {
      const old = { ...table(2), pending } as unknown as EverdellState;
      expect(questionOf(old, old.pending!).wait).toBe('is continuing');
      expect(turnLine(old, old.players[0])).toContain('Continue');
      const next = act(old, place('basic', '3-twigs'));
      expect(next.pending).toBeNull();
      expect(next.players[0].resources.twig).toBe(3);
    }
  });

  it('moves non-permanent workers onto Ruins, University, and Croak Wart Cure until next season', () => {
    // Ruins discards Inn with p1's worker on it.
    let st = table(2, { hand: ['ruins'], city: [card('inn', 'inn', { workers: ['p1'] })] }, { availableWorkers: 0, totalWorkers: 2 });
    st = act(st, play(0));
    expect(st.pending?.kind).toBe('ruins-target');
    st = act(st, { type: 'answer', cards: ['inn'] });
    const ruins = st.players[0].city.find((c) => c.defId === 'ruins')!;
    expect(ruins.resting).toEqual(['p1']);
    expect(workersOn(ruins)).toEqual(['p1']);
    expect(st.players[1].availableWorkers).toBe(0);
    // p1 gets the worker back when changing season.
    st = act(st, { type: 'prepare-season' });
    expect(st.players[1].availableWorkers).toBe(3);
    expect(st.players[0].city[0].resting).toEqual([]);

    // University discards Inn with p1's worker; slot stays usable by p0 after p0's season change.
    let u = table(2, { city: [card('u', 'university'), card('inn', 'inn', { workers: ['p1'] }), card('f', 'farm')] }, { availableWorkers: 1, totalWorkers: 2 });
    u = act(u, visit('p0', 'u'), { type: 'answer', cards: ['inn'] }, { type: 'answer', goods: bag({ twig: 1 }) });
    expect(u.players[0].city[0].resting).toEqual(['p1']);
    expect(u.players[1].availableWorkers).toBe(1);
    expect(workersOn(u.players[0].city[0])).toEqual(['p0', 'p1']);
    u = act(u, place('basic', '3-twigs'));
    u.activePlayerIndex = 0;
    u.players[0].availableWorkers = 0;
    u = act(u, { type: 'prepare-season' });
    expect(u.players[0].city[0].workers).toEqual([]);
    expect(u.players[0].city[0].resting).toEqual(['p1']);
    expect(placeBlocked(u, u.players[0], { zone: 'city', ownerId: 'p0', cardUid: 'u' })).toBeNull();

    // Croak Wart Cure moves p1's worker onto the event card until p1 changes season.
    let cw = table(2, { city: [card('u', 'undertaker'), card('bt', 'barge-toad'), card('inn', 'inn', { workers: ['p1'] })], resources: bag({ berry: 2 }) }, { availableWorkers: 0, totalWorkers: 2 });
    cw.specialEventIds = ['e-14911'];
    cw = act(cw, place('event', 'e-14911'), { type: 'answer', cards: ['u', 'inn'] });
    expect(cw.eventResting?.['e-14911']).toEqual(['p1']);
    expect(workersAt(cw, { zone: 'event', id: 'e-14911' })).toEqual(['p0', 'p1']);
    cw = act(cw, { type: 'prepare-season' });
    expect(cw.eventResting?.['e-14911']).toBeUndefined();
    expect(cw.players[1].availableWorkers).toBe(3);

    // Ruins tearing down Monastery keeps permanent worker lost.
    let rm = table(2, { hand: ['ruins'], city: [card('m', 'monastery', { workers: ['p0'] })], totalWorkers: 2, availableWorkers: 1 });
    rm = act(rm, play(0), { type: 'answer', cards: ['m'] });
    expect(rm.players[0].lostWorkers).toBe(1);
    expect(rm.players[0].city[0].resting).toBeUndefined();
  });

  it('keeps citySpacesUsed at 15 while playing Ruins into a full city and handles old mid-prompt saves', () => {
    let st = table(2, { hand: ['ruins'], city: city(...Array<string>(14).fill('farm'), 'palace') });
    st = act(st, play(0));
    expect(st.pending?.kind).toBe('ruins-target');
    expect(citySpacesUsed(st.players[0].city)).toBe(15);
    st = act(st, { type: 'answer', cards: ['palace-14'] });
    expect(citySpacesUsed(st.players[0].city)).toBe(15);
    expect(st.players[0].city.some((c) => c.defId === 'ruins')).toBe(true);

    // Old save where Ruins is already inside city during ruins-target does not duplicate it.
    let old = table(2, { city: [...city(...Array<string>(14).fill('farm'), 'palace'), card('r-old', 'ruins')] });
    old.pending = { kind: 'ruins-target', playerId: 'p0', by: 'ruins', excludeUid: 'r-old' };
    old = act(old, { type: 'answer', cards: ['palace-14'] });
    expect(old.players[0].city.filter((c) => c.defId === 'ruins')).toHaveLength(1);
  });

  it('matches TurnLine thumbnail to newsMoves[0] on multi-step turns over 76 chars', () => {
    const st = table(2);
    st.log.push(
      { id: 34, turn: 7, playerId: 'p1', playerName: 'B', text: 'played the Postal Pigeon for 2 berries', about: 'postal-pigeon' },
      { id: 35, turn: 7, playerId: 'p1', playerName: 'B', text: 'played the Miner Mole for free', about: 'miner-mole' },
      { id: 36, turn: 7, playerId: 'p1', playerName: 'B', text: "used {p0's} Farm and got 1 berry", about: 'farm' },
    );
    const recent = newsMoves(st, 'p0');
    expect(recent[0].about).toBe('farm');
    expect(tell(st, recent[0], 'p0')).toBe('B used your Farm and got 1 berry.');
    expect(newsFor(st, 'p0')[0]).toBe('B used your Farm and got 1 berry.');
  });

  it('says finished before place rules for finished players', () => {
    const st = table(2, { season: 'finished' });
    expect(whyNotThere(st, st.players[0], false, { zone: 'journey', id: '2' })).toBe('You are finished for this game.');
    expect(whyNotThere(st, st.players[0], false, { zone: 'event', id: 'harvest' })).toBe('You are finished for this game.');
  });

  it('reads naturally when a copied draw fills the hand before the extra card', () => {
    let st = table(2, { hand: Array<string>(6).fill('farm') });
    st.forestIds = ['f-15005'];
    st = act(st, place('forest', 'f-15005'), { type: 'answer', place: { zone: 'basic', id: '2-cards-1-vp' } });
    expect(st.players[0].hand).toHaveLength(8);
    expect(lastLog(st)).toBe('copied a place in the valley|got 1 point|drew 2 cards|had no room for the extra card');
  });
});
