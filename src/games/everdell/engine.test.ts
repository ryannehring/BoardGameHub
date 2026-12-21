import { describe, expect, it } from 'vitest';
import { chooseEverdellAiAction } from './ai';
import { EVERDELL_CARDS, FOREST_LOCATIONS, SPECIAL_EVENTS } from './data';
import {
  applyEverdellAction,
  canPlayCard,
  citySpacesUsed,
  createEverdellGame,
  emptyBag,
  scoreEverdellGame,
} from './engine';
import type { EverdellSeatConfig } from './types';

describe('Everdell data & rules', () => {
  it('contains exact 128 base cards (48 unique), 11 forest locations & 16 special events', () => {
    expect(EVERDELL_CARDS).toHaveLength(48);
    expect(EVERDELL_CARDS.reduce((s, c) => s + c.count, 0)).toBe(128);
    expect(FOREST_LOCATIONS).toHaveLength(11);
    expect(SPECIAL_EVENTS).toHaveLength(16);
  });

  it('replays deterministically and enforces Occupied-Token free Critter play', () => {
    const seats: EverdellSeatConfig[] = [
      { id: 'p0', name: 'A', color: '#8b5a2b', clan: 'Hedgehogs', isAi: false, aiDifficulty: 'sharp' },
      { id: 'p1', name: 'B', color: '#ea580c', clan: 'Squirrels', isAi: false, aiDifficulty: 'casual' },
    ];
    const s1 = createEverdellGame(seats, 9001);
    const s2 = createEverdellGame(seats, 9001);
    expect(JSON.stringify(s1)).toBe(JSON.stringify(s2));
    expect(s1.forestIds).toHaveLength(3); // 2P deals 3 forest locations

    // Build a Farm, then play Gatherer for FREE via Occupied Token!
    s1.players[0].city.push({ uid: 'f1', defId: 'farm', occupied: false, resources: emptyBag(), vpTokens: 0, tuckedCount: 0, workers: [] });
    s1.players[0].hand = ['gatherer', 'wanderer', 'harvester'];
    s1.players[0].resources = emptyBag();
    const check = canPlayCard(s1, s1.players[0], 'hand', 0);
    expect(check.ok).toBe(true);
    expect(check.freeVia).toBe('Farm');
    const after = applyEverdellAction(s1, { type: 'play-card', source: 'hand', index: 0, payOccupied: true });
    expect(after.players[0].city.find((c) => c.uid === 'f1')?.occupied).toBe(true);
    expect(after.players[0].city.some((c) => c.defId === 'gatherer')).toBe(true);

    // Wanderer takes 0 space; Harvester + Gatherer share 1 space!
    const city = after.players[0].city;
    city.push({ uid: 'h1', defId: 'harvester', occupied: false, resources: emptyBag(), vpTokens: 0, tuckedCount: 0, workers: [] });
    city.push({ uid: 'w1', defId: 'wanderer', occupied: false, resources: emptyBag(), vpTokens: 0, tuckedCount: 0, workers: [] });
    expect(citySpacesUsed(city)).toBe(2); // 1 (Farm) + 1 (Gatherer/Harvester shared) + 0 (Wanderer)
  });

  it('never spends Occupied, Crane, or the Fool target without an explicit choice', () => {
    const seats: EverdellSeatConfig[] = [
      { id: 'p0', name: 'A', color: '#8b5a2b', clan: 'Hedgehogs', isAi: false, aiDifficulty: 'sharp' },
      { id: 'p1', name: 'B', color: '#ea580c', clan: 'Squirrels', isAi: false, aiDifficulty: 'casual' },
    ];
    const cityCard = (uid: string, defId: string) => ({
      uid, defId, occupied: false, resources: emptyBag(), vpTokens: 0, tuckedCount: 0, workers: [] as string[],
    });

    // Occupied: paying normally leaves the Farm token untouched.
    const occ = createEverdellGame(seats, 42);
    occ.players[0].city.push(cityCard('f1', 'farm'));
    occ.players[0].hand = ['gatherer'];
    occ.players[0].resources = { twig: 9, resin: 9, pebble: 9, berry: 9 };
    const paid = applyEverdellAction(occ, { type: 'play-card', source: 'hand', index: 0 });
    expect(paid.players[0].city.find((c) => c.uid === 'f1')?.occupied).toBe(false);
    expect(paid.players[0].city.some((c) => c.defId === 'gatherer')).toBe(true);

    // Crane: never auto-discarded; unaffordable without it, playable with it.
    const target = EVERDELL_CARDS.find(
      (c) => c.kind === 'construction' && c.id !== 'crane' && !c.unique &&
        c.cost.twig + c.cost.resin + c.cost.pebble + c.cost.berry >= 2 &&
        c.cost.twig + c.cost.resin + c.cost.pebble + c.cost.berry <= 3
    )!;
    const cr = createEverdellGame(seats, 43);
    cr.players[0].city.push(cityCard('cr1', 'crane'));
    cr.players[0].hand = [target.id];
    cr.players[0].resources = emptyBag();
    expect(canPlayCard(cr, cr.players[0], 'hand', 0).ok).toBe(true); // playable via Crane
    expect(() => applyEverdellAction(cr, { type: 'play-card', source: 'hand', index: 0 })).toThrow();
    const built = applyEverdellAction(cr, { type: 'play-card', source: 'hand', index: 0, sacrificeUid: 'cr1' });
    expect(built.players[0].city.some((c) => c.defId === target.id)).toBe(true);
    expect(built.players[0].city.some((c) => c.defId === 'crane')).toBe(false);
    expect(built.discard).toContain('crane');

    // Fool: an explicit opponent is required.
    const fo = createEverdellGame(seats, 44);
    fo.players[0].hand = ['fool'];
    fo.players[0].resources = { twig: 0, resin: 0, pebble: 0, berry: 3 };
    expect(() => applyEverdellAction(fo, { type: 'play-card', source: 'hand', index: 0 })).toThrow();
    const fooled = applyEverdellAction(fo, { type: 'play-card', source: 'hand', index: 0, targetOpponentId: 'p1' });
    expect(fooled.players[1].city.some((c) => c.defId === 'fool')).toBe(true);
    expect(fooled.players[0].city.some((c) => c.defId === 'fool')).toBe(false);
  });

  it('completes full 2–4P AI games across all 4 seasons with zero stalls', () => {
    for (const count of [2, 3, 4]) {
      const seats: EverdellSeatConfig[] = Array.from({ length: count }, (_, i) => ({
        id: `p${i}`,
        name: `Clan ${i}`,
        color: '#fff',
        clan: 'Hedgehogs',
        isAi: true,
        aiDifficulty: i % 2 === 0 ? 'sharp' : 'casual',
      }));
      let st = createEverdellGame(seats, 200 + count);
      let guard = 0;
      while (st.phase === 'playing' && guard++ < 1500) {
        st = applyEverdellAction(st, chooseEverdellAiAction(st));
      }
      expect(st.phase).toBe('finished');
      expect(st.players.every((p) => p.season === 'finished')).toBe(true);
      const scores = scoreEverdellGame(st);
      expect(scores).toHaveLength(count);
      expect(scores.every((s) => s.total >= 0 && Number.isFinite(s.total))).toBe(true);
    }
  });

  it('enforces the 15-space city cap while allowing 0-space Wanderer', () => {
    const seats: EverdellSeatConfig[] = [
      { id: 'p0', name: 'A', color: '#8b5a2b', clan: 'Hedgehogs', isAi: false, aiDifficulty: 'sharp' },
      { id: 'p1', name: 'B', color: '#ea580c', clan: 'Squirrels', isAi: false, aiDifficulty: 'casual' },
    ];
    const st = createEverdellGame(seats, 515);
    st.players[0].city = Array.from({ length: 15 }, (_, i) => ({
      uid: `c${i}`,
      defId: 'farm',
      occupied: false,
      resources: emptyBag(),
      vpTokens: 0,
      tuckedCount: 0,
      workers: [],
    }));
    st.players[0].resources = { twig: 9, resin: 9, pebble: 9, berry: 9 };
    st.players[0].hand = ['resorts', 'wanderer'];
    const farmIdx = st.players[0].hand.indexOf('wanderer');
    expect(citySpacesUsed(st.players[0].city)).toBe(15);
    // Replace index 0 with a real non-unique construction to verify cap
    st.players[0].hand[0] = 'twig_barge';
    expect(canPlayCard(st, st.players[0], 'hand', 0).ok).toBe(false);
    expect(canPlayCard(st, st.players[0], 'hand', farmIdx).ok).toBe(true);
  });

  it('requires explicit sacrificeUid for Innkeeper discount and rejects silent discard', () => {
    const seats: EverdellSeatConfig[] = [
      { id: 'p0', name: 'A', color: '#8b5a2b', clan: 'Hedgehogs', isAi: false, aiDifficulty: 'sharp' },
      { id: 'p1', name: 'B', color: '#ea580c', clan: 'Squirrels', isAi: false, aiDifficulty: 'casual' },
    ];
    const st = createEverdellGame(seats, 516);
    st.players[0].city.push({
      uid: 'ink1',
      defId: 'innkeeper',
      occupied: false,
      resources: emptyBag(),
      vpTokens: 0,
      tuckedCount: 0,
      workers: [],
    });
    const priceyCritter = EVERDELL_CARDS.find((c) => c.kind === 'critter' && c.id !== 'innkeeper' && c.cost.berry >= 3)!;
    st.players[0].hand = [priceyCritter.id];
    st.players[0].resources = { twig: 0, resin: 0, pebble: 0, berry: Math.max(0, priceyCritter.cost.berry - 3) };
    expect(canPlayCard(st, st.players[0], 'hand', 0).ok).toBe(true);
    expect(() => applyEverdellAction(st, { type: 'play-card', source: 'hand', index: 0 })).toThrow();
    const after = applyEverdellAction(st, { type: 'play-card', source: 'hand', index: 0, sacrificeUid: 'ink1' });
    expect(after.players[0].city.some((c) => c.defId === priceyCritter.id)).toBe(true);
    expect(after.players[0].city.some((c) => c.defId === 'innkeeper')).toBe(false);
    expect(after.discard).toContain('innkeeper');
  });

  it('places workers on basic spots and enforces exclusive spot blocking', () => {
    const seats: EverdellSeatConfig[] = [
      { id: 'p0', name: 'A', color: '#8b5a2b', clan: 'Hedgehogs', isAi: false, aiDifficulty: 'sharp' },
      { id: 'p1', name: 'B', color: '#ea580c', clan: 'Squirrels', isAi: false, aiDifficulty: 'casual' },
    ];
    let st = createEverdellGame(seats, 517);
    const twigsBefore = st.players[0].resources.twig;
    st = applyEverdellAction(st, { type: 'place-basic', locationId: '3-twigs' });
    expect(st.players[0].resources.twig).toBe(twigsBefore + 3);
    expect(st.activePlayerIndex).toBe(1);
    // Exclusive spot cannot be taken again by opponent
    expect(() => applyEverdellAction(st, { type: 'place-basic', locationId: '3-twigs' })).toThrow();
  });

  it('prompts explicit choices for Woodcarver, Monk, Chip Sweep, and Miner Mole instead of auto-resolving', () => {
    const seats: EverdellSeatConfig[] = [
      { id: 'p0', name: 'A', color: '#8b5a2b', clan: 'Hedgehogs', isAi: false, aiDifficulty: 'sharp' },
      { id: 'p1', name: 'B', color: '#ea580c', clan: 'Squirrels', isAi: false, aiDifficulty: 'casual' },
    ];
    const cityCard = (uid: string, defId: string) => ({
      uid, defId, occupied: false, resources: emptyBag(), vpTokens: 0, tuckedCount: 0, workers: [] as string[],
    });

    // Woodcarver: spend up to 3 Twigs explicitly
    let wc = createEverdellGame(seats, 601);
    wc.players[0].hand = ['woodcarver'];
    wc.players[0].resources = { twig: 5, resin: 0, pebble: 0, berry: 2 };
    wc = applyEverdellAction(wc, { type: 'play-card', source: 'hand', index: 0 });
    expect(wc.pending).toMatchObject({ kind: 'spend-for-vp', resource: 'twig', maxAmount: 3, vpPerUnit: 1 });
    wc = applyEverdellAction(wc, { type: 'resolve-amount', amount: 3 });
    expect(wc.players[0].vpTokens).toBe(3);
    expect(wc.players[0].resources.twig).toBe(2);

    // Monk: give up to 2 Berries to an opponent for 2 VP each
    let mk = createEverdellGame(seats, 602);
    mk.players[0].hand = ['monk'];
    mk.players[0].resources = { twig: 0, resin: 0, pebble: 0, berry: 4 }; // 1 paid + 3 left
    mk = applyEverdellAction(mk, { type: 'play-card', source: 'hand', index: 0 });
    expect(mk.pending).toMatchObject({ kind: 'spend-for-vp', resource: 'berry', maxAmount: 2, vpPerUnit: 2, giveToOpponent: true });
    const oppBerriesBefore = mk.players[1].resources.berry;
    mk = applyEverdellAction(mk, { type: 'resolve-amount', amount: 2, targetOpponentId: 'p1' });
    expect(mk.players[0].vpTokens).toBe(4);
    expect(mk.players[1].resources.berry).toBe(oppBerriesBefore + 2);

    // Chip Sweep: explicit own-green selection
    let cs = createEverdellGame(seats, 603);
    cs.players[0].city.push(cityCard('t1', 'twig-barge'), cityCard('r1', 'resin-refinery'));
    cs.players[0].hand = ['chip-sweep'];
    cs.players[0].resources = { twig: 0, resin: 0, pebble: 0, berry: 3 };
    cs = applyEverdellAction(cs, { type: 'play-card', source: 'hand', index: 0 });
    expect(cs.pending).toMatchObject({ kind: 'copy-green', ownerId: 'p0' });
    const resinBefore = cs.players[0].resources.resin;
    cs = applyEverdellAction(cs, { type: 'resolve-select-city-card', cardUid: 'r1' });
    expect(cs.players[0].resources.resin).toBe(resinBefore + 1);

    // Miner Mole: explicit opponent-green selection
    let mm = createEverdellGame(seats, 604);
    mm.players[1].city.push(cityCard('ot1', 'twig-barge'), cityCard('om1', 'mine'));
    mm.players[0].hand = ['miner-mole'];
    mm.players[0].resources = { twig: 0, resin: 0, pebble: 0, berry: 3 };
    mm = applyEverdellAction(mm, { type: 'play-card', source: 'hand', index: 0 });
    expect(mm.pending).toMatchObject({ kind: 'copy-green', ownerId: 'any' });
    const pebbleBefore = mm.players[0].resources.pebble;
    mm = applyEverdellAction(mm, { type: 'resolve-select-city-card', cardUid: 'om1' });
    expect(mm.players[0].resources.pebble).toBe(pebbleBefore + 1);
  });

  it('enforces exact Judge 1-for-1 resource swap (no flat -1 discount) and Ranger deployed worker move', () => {
    const seats: EverdellSeatConfig[] = [
      { id: 'p0', name: 'A', color: '#8b5a2b', clan: 'Hedgehogs', isAi: false, aiDifficulty: 'sharp' },
      { id: 'p1', name: 'B', color: '#ea580c', clan: 'Squirrels', isAi: false, aiDifficulty: 'casual' },
    ];
    const cityCard = (uid: string, defId: string) => ({
      uid, defId, occupied: false, resources: emptyBag(), vpTokens: 0, tuckedCount: 0, workers: [] as string[],
    });

    // Judge: Farm costs 2 Twig + 1 Resin. Having 2 Twig + 1 Pebble works ONLY via explicit swap!
    let jg = createEverdellGame(seats, 605);
    jg.players[0].city.push(cityCard('j1', 'judge'));
    jg.players[0].hand = ['farm'];
    jg.players[0].resources = { twig: 2, resin: 0, pebble: 1, berry: 0 };
    expect(canPlayCard(jg, jg.players[0], 'hand', 0).ok).toBe(true);
    // Without explicit swap -> rejected (no silent -1 discount!)
    expect(() => applyEverdellAction(jg, { type: 'play-card', source: 'hand', index: 0 })).toThrow();
    // With only 2 Twig and NO other resource -> NOT affordable!
    const broke = JSON.parse(JSON.stringify(jg));
    broke.players[0].resources = { twig: 2, resin: 0, pebble: 0, berry: 0 };
    expect(canPlayCard(broke, broke.players[0], 'hand', 0).ok).toBe(false);
    // Valid swap: pay 1 Pebble instead of 1 Resin
    jg = applyEverdellAction(jg, {
      type: 'play-card',
      source: 'hand',
      index: 0,
      judgeSwap: { give: 'pebble', for: 'resin' },
    });
    expect(jg.players[0].city.some((c) => c.defId === 'farm')).toBe(true);
    // Paid 2 Twig + 1 Pebble (Judge swapped Pebble for Resin), then Farm's green production grants +1 Berry!
    expect(jg.players[0].resources).toEqual({ twig: 0, resin: 0, pebble: 0, berry: 1 });

    // Ranger: moves a deployed worker from '3-twigs' to '2-resin' and grants +2 Resin!
    let rg = createEverdellGame(seats, 606);
    rg.basicWorkers['3-twigs'] = ['p0'];
    rg.players[0].availableWorkers = 1;
    rg.players[0].hand = ['ranger'];
    rg.players[0].resources = { twig: 0, resin: 0, pebble: 0, berry: 2 };
    rg = applyEverdellAction(rg, { type: 'play-card', source: 'hand', index: 0 });
    expect(rg.pending?.kind).toBe('ranger-move');
    // Moving to the same spot is rejected
    expect(() =>
      applyEverdellAction(rg, {
        type: 'resolve-ranger-move',
        from: { zone: 'basic', id: '3-twigs' },
        to: { zone: 'basic', id: '3-twigs' },
      })
    ).toThrow();
    rg = applyEverdellAction(rg, {
      type: 'resolve-ranger-move',
      from: { zone: 'basic', id: '3-twigs' },
      to: { zone: 'basic', id: '2-resin' },
    });
    expect(rg.basicWorkers['3-twigs']).toEqual([]);
    expect(rg.basicWorkers['2-resin']).toEqual(['p0']);
    expect(rg.players[0].resources.resin).toBe(2);
    expect(rg.players[0].availableWorkers).toBe(1);
    expect(rg.pending).toBeNull();
  });
});
