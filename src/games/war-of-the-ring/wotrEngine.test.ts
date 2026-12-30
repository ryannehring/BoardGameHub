import { describe, expect, it } from 'vitest';
import { createSeededRng } from '../../hub/random';
import { EVENT_CARDS, EVENT_CARD_BY_ID } from './cardsData';
import { REGIONS, REGION_BY_ID } from './mapData';
import { army, atWar, board, changes, empty, on, setDice, tileOf } from './testBoard';
import type { ActionDieFace, CombatKey, Side, WotrState } from './types';
import { getAiActingSide, takeWotrAiStep } from './wotrAi';
import { MAP_HEIGHT, MAP_WIDTH, MORDOR_TRACK, REGIONS_ON_MAP } from './wotrCartography';
import {
  COMBAT, TABLE, actionAdvancePolitics, actionAttack, actionDrawEventCard, actionHideFellowship, actionMoveArmy, actionMoveFellowship, actionMusterUnits, actionPlayEventCard, actionSeparateCompanion,
  actionSummonCharacter, actionVoiceOfSaruman, answerChoice, answersFor, applyHitsToArmy, attackTargets, canPassActionTurn, canRestAgain, canSummonCharacter, chooseDefence, combatHand, combatChoice, confirmHuntAllocation,
  continueOrEndBattle, createWotrGame, declareFellowship, defenceOptions, discardExcessCard, endFellowshipPhase, endMarch, enterMordor, foundPlaces, getArmyLeadership,
  getArmyUnitCount, getHuntAllocationBounds, getMusterTargetsForNation, getUnusedDice, huntChoices, layDieAside, passActionTurn, placeFoundFellowship, pressCosts, resolveHuntDamageChoice, searchOdds, setStandIn,
  sideToAct, storyOf, submitCombatCard, takeOver, tell, useElvenRing, useStaff,
} from './wotrEngine';

const NAMES = { fp: 'Anna', shadow: 'Max' };
const FOUL_THING = EVENT_CARDS.find((c) => c.name.startsWith('Foul Thing'))!.id;

/** The next search finds the Fellowship for sure: many Eyes, and a seed that hits. */
function searched(tile: ReturnType<typeof tileOf>, given?: (s: WotrState) => void): WotrState {
  for (let seed = 1; ; seed++) {
    const s = board('fp', ['character', 'character', 'army'], ['event', 'event'], seed);
    setDice(s, { fp: ['character', 'character', 'army'], shadow: ['event', 'event'] }, 5);
    s.huntPool = [tile, tileOf(1), tileOf(2)];
    Object.assign(s.fellowship, { regionId: 'hollin', progress: 0 });
    given?.(s);
    const next = actionMoveFellowship(s, 'fp_0');
    if (storyOf(next, 'hunt')?.hunt.hits) return next;
  }
}

/** Two sides fight with these cards, and the round is over. */
function round(s: WotrState, fp: string = 'none', shadow: string = 'none', choice?: string): WotrState {
  const one = submitCombatCard(s, 'fp', fp, choice);
  return submitCombatCard(one, 'shadow', shadow, choice);
}

describe('The map and the cards', () => {
  it('has 105 regions with borders that count from both sides, and 96 cards', () => {
    expect(REGIONS).toHaveLength(105);
    expect(EVENT_CARDS).toHaveLength(96);
    for (const r of REGIONS) {
      expect(r.neighbors.length).toBeGreaterThan(0);
      for (const n of r.neighbors) expect(REGION_BY_ID[n]!.neighbors).toContain(r.id);
    }
  });

  it('draws an outline for every region', () => {
    expect(REGIONS_ON_MAP).toHaveLength(105);
    expect(MORDOR_TRACK).toHaveLength(5);
    for (const { path, center: { x, y }, label } of REGIONS_ON_MAP) {
      expect(path.startsWith('M ')).toBe(true);
      expect(x > 0 && x < MAP_WIDTH && y > 0 && y < MAP_HEIGHT).toBe(true);
      expect(Math.hypot(label.x - x, label.y - y)).toBeLessThan(95);
    }
  });

  it('deals the same match for the same seed', () => {
    const a = createWotrGame({ fpName: 'Anna', shadowName: 'Max', seed: 1831369203 });
    const b = createWotrGame({ fpName: 'Anna', shadowName: 'Max', seed: 1831369203 });
    const c = createWotrGame({ fpName: 'Anna', shadowName: 'Max', seed: 99999999 });
    expect(a).toEqual(b);
    expect(a.players.fp.strategyDeck).not.toEqual(c.players.fp.strategyDeck);
    expect([a.fpMilitaryVp, a.shadowMilitaryVp]).toEqual([0, 0]);
    expect(a.players.fp.drawn).toEqual(a.players.fp.hand);
  });

  it('says "you" to the reader and the name to everybody else', () => {
    const text = '{shadow} [march|marches] to {fp’s} city. {shadow} [lose|loses] nothing.';
    expect(tell(text, NAMES, 'shadow')).toBe('You march to Anna’s city. You lose nothing.');
    expect(tell(text, NAMES, 'fp')).toBe('Max marches to your city. Max loses nothing.');
  });
});

describe('The Fellowship', () => {
  it('moves in secret, and shows itself once in a round to heal and wake up a nation', () => {
    const s = board('fp', ['character']);
    s.dice = s.dice.filter((d) => !d.inHuntBox);
    const moved = actionMoveFellowship(s, 'fp_0');
    expect(moved.fellowship).toMatchObject({ progress: 1, regionId: 'rivendell', fpDiceInHuntBox: 1 });

    Object.assign(s, { phase: 'fellowship_phase' });
    Object.assign(s.fellowship, { progress: 8, corruption: 3 });
    const seen = declareFellowship(s, 'edoras');
    expect(seen.fellowship).toMatchObject({ regionId: 'edoras', progress: 0, corruption: 2, revealed: false });
    expect(seen.politics.rohan.active).toBe(true);
    // It healed again and again before.
    expect(declareFellowship(seen, 'edoras')).toBe(seen);
    expect(declareFellowship({ ...s, fellowship: { ...s.fellowship, revealed: true } }, 'edoras').fellowship.corruption).toBe(3);

    // Whoever stays there rests in the next round, too.
    expect(canRestAgain(seen)).toBe(false);
    const later = { ...seen, round: seen.round + 1 };
    expect(canRestAgain(later)).toBe(true);
    expect(declareFellowship(later, 'edoras').fellowship).toMatchObject({ regionId: 'edoras', progress: 0, corruption: 1 });
  });

  it('is found where it could have walked, but not in an own city, and starts to count again', () => {
    const s = searched(tileOf(0, { reveal: true }), (x) => Object.assign(x.fellowship, { regionId: 'rivendell', progress: 1 }));
    expect(s.phase).toBe('fellowship_found');
    expect(sideToAct(s)).toBe('fp');
    const places = foundPlaces(s);
    expect(places.rivendell).toBeUndefined();
    expect(places.hollin!.steps).toBe(2);
    expect(placeFoundFellowship(s, 'rivendell')).toBe(s);
    const there = placeFoundFellowship(s, 'hollin');
    expect(there.fellowship).toMatchObject({ regionId: 'hollin', progress: 0, revealed: true });
    expect(storyOf(there, 'hunt')!.hunt).toMatchObject({ revealed: true, foundIn: 'hollin', over: true });
    expect(there.activeSide).toBe('shadow');
  });

  it('draws one more tile for each stronghold of the Shadow on its way when it is found', () => {
    const s = searched(tileOf(1, { reveal: true }), (x) => {
      Object.assign(x.fellowship, { regionId: 'hollin', progress: 1 });
      // Moria is the only way: 2 steps to Dimrill Dale.
      x.huntPool = [tileOf(1, { reveal: true }), tileOf('eye', { reveal: true }), tileOf(2)];
    });
    const found = resolveHuntDamageChoice(s, 'ring');
    expect(found.phase).toBe('fellowship_found');
    const there = placeFoundFellowship(found, 'dimrill_dale');
    // An Eye that no search has drawn does nothing.
    expect(storyOf(there, 'hunt')!.hunt).toMatchObject({ why: 'stronghold', damage: 0, over: true });
    expect(there.phase).toBe('action_resolution');
  });

  it('loses only one companion for each tile: the Ring takes the rest', () => {
    const s = searched(tileOf(3), (x) => {
      Object.assign(x.fellowship, { guideId: 'boromir', companions: ['boromir', 'legolas'] });
    });
    expect(huntChoices(s).map((c) => c.id)).toEqual(['guide', 'random_companion', 'ring']);
    const one = resolveHuntDamageChoice(s, 'guide');
    expect(one.companions.boromir.status).toBe('eliminated');
    expect(one.pendingHunt!.remainingDamage).toBe(1);
    expect(huntChoices(one).map((c) => c.id)).toEqual(['ring']);
    const done = resolveHuntDamageChoice(one, 'ring');
    expect(done.fellowship.corruption).toBe(1);
    expect(storyOf(done, 'hunt')!.hunt.borne).toEqual([{ by: 'guide', companionId: 'boromir', survives: false, takes: 2 }, { by: 'ring', takes: 1 }]);
  });

  it('lets Merry and Pippin get away alive, and a Hobbit guide take 1 damage besides', () => {
    const s = searched(tileOf(3), (x) => Object.assign(x.fellowship, { guideId: 'peregrin', companions: ['peregrin', 'meriadoc'] }));
    const first = resolveHuntDamageChoice(s, 'hobbit');
    expect(first.companions.peregrin).toMatchObject({ status: 'on_map', regionId: 'hollin' });
    const second = resolveHuntDamageChoice(first, 'guide');
    expect(second.companions.meriadoc.status).toBe('on_map');
    expect(second.fellowship.guideId).toBe('gollum');
    expect(second.pendingHunt!.remainingDamage).toBe(1);
    expect(resolveHuntDamageChoice(second, 'gollum_reveal').fellowship.revealed).toBe(true);
  });

  it('uses the cards on the table: the staff stops a tile, the coat draws another one, the axe takes 1 away', () => {
    const staff = searched(tileOf(3), (x) => { x.players.fp.tableCards = ['fp_character_08']; });
    expect(staff.pendingTile).toBeTruthy();
    expect(useStaff(staff, true)).toMatchObject({ pendingHunt: null, activeSide: 'shadow', players: { fp: { tableCards: [] } } });
    expect(useStaff(staff, false).pendingHunt!.remainingDamage).toBe(3);

    const coat = searched(tileOf(3), (x) => {
      x.players.fp.tableCards = ['fp_character_05', 'fp_character_06'];
    });
    const second = resolveHuntDamageChoice(coat, 'card:fp_character_05');
    expect(second.pendingHunt!.remainingDamage).toBe(1);
    expect(second.huntPool.some((t) => t.damage === 3)).toBe(true);
    // One card for each tile.
    expect(huntChoices(second).some((c) => c.id.startsWith('card'))).toBe(false);
    expect(resolveHuntDamageChoice(coat, 'card:fp_character_06').pendingHunt!.remainingDamage).toBe(2);
  });

  it('lets the coat rest on a tile without damage, also when a companion would have to go first', () => {
    const s = board('shadow', ['character']);
    s.players.fp.tableCards = [TABLE.mithrilCoat];
    s.players.shadow.hand = [FOUL_THING];
    s.fellowship.regionId = 'hollin';
    s.huntPool = [tileOf(0, { reveal: true })];
    const drawn = actionPlayEventCard(s, 'shadow_0', FOUL_THING);
    expect(drawn.phase).toBe('hunt_damage');
    expect(huntChoices(drawn).map((c) => c.id)).toEqual([`card:${TABLE.mithrilCoat}`, 'ring']);
    const found = resolveHuntDamageChoice(drawn, 'ring');
    expect(found.fellowship).toMatchObject({ revealed: true, corruption: 0 });
    expect(found.players.fp.tableCards).toEqual([TABLE.mithrilCoat]);
  });

  it('hides with a Character die, and with every die if Strider guides', () => {
    const s = board('fp', ['army', 'character']);
    s.fellowship.revealed = true;
    expect(actionHideFellowship(s, 'fp_0')).toBe(s);
    expect(actionHideFellowship(s, 'fp_1').fellowship.revealed).toBe(false);
    s.fellowship.guideId = 'strider';
    expect(actionHideFellowship(s, 'fp_0').fellowship.revealed).toBe(false);
    expect(actionMoveFellowship(s, 'fp_1')).toBe(s);
  });

  it('enters Mordor: the Eyes come back, tiles from cards join, and each step draws a tile', () => {
    const s = board('fp', ['character', 'character']);
    s.phase = 'fellowship_phase';
    Object.assign(s.fellowship, { regionId: 'dagorlad', progress: 1, revealed: false });
    s.huntPool = [tileOf(1)];
    s.huntRemoved = [tileOf('eye', { reveal: true }), tileOf(3)];
    s.huntAside = [tileOf(0, { side: 'fp_special' })];
    const inside = enterMordor(s);
    expect(inside.fellowship).toMatchObject({ mordorStep: 0, regionId: 'morannon' });
    expect(inside.huntPool.map((t) => String(t.damage)).sort()).toEqual(['0', '1', 'eye']);
    expect(searchOdds(inside).chance).toBe(1);

    const walks = (tile: ReturnType<typeof tileOf>, eyes = 2) => {
      const at = structuredClone(inside);
      at.phase = 'action_resolution';
      setDice(at, { fp: ['character', 'character'], shadow: ['event', 'event'] }, eyes);
      at.huntPool = [tile, tileOf(1)];
      return actionMoveFellowship(at, 'fp_0');
    };
    expect(walks(tileOf(0)).fellowship.mordorStep).toBe(1);
    expect(walks(tileOf(0, { stop: true })).fellowship.mordorStep).toBe(0);
    // An Eye does as much damage as there are dice in the box, without the one that moves the Fellowship now.
    expect(walks(tileOf('eye', { reveal: true }), 3).pendingHunt!.totalDamage).toBe(3);
  });

  it('wins at Mount Doom, and loses with 12 Corruption', () => {
    const s = board('fp', ['character']);
    Object.assign(s.fellowship, { mordorStep: 4, regionId: 'morannon', corruption: 10 });
    s.huntPool = [tileOf(0)];
    expect(actionMoveFellowship(s, 'fp_0')).toMatchObject({ winner: 'fp', victoryKind: 'ring_destroyed' });
    s.huntPool = [tileOf(3)];
    expect(resolveHuntDamageChoice(actionMoveFellowship(s, 'fp_0'), 'ring')).toMatchObject({ winner: 'shadow', victoryKind: 'ring_corrupted' });
  });

  it('takes 1 Corruption for a round of waiting in Mordor', () => {
    const wait = (face: ActionDieFace) => {
      const s = board('fp', [face], []);
      Object.assign(s.fellowship, { mordorStep: 1, regionId: 'morannon' });
      s.huntPool = [tileOf(0, { stop: true })];
      return face === 'character' ? actionMoveFellowship(s, 'fp_0') : layDieAside(s, 'fp_0');
    };
    expect(wait('army').fellowship.corruption).toBe(1);
    expect(wait('army').round).toBe(2);
    expect(wait('character').fellowship.corruption).toBe(0);
  });

  it('lets one or more companions leave together, as far as the best of them walks', () => {
    const s = board('fp', ['character']);
    Object.assign(s.fellowship, { regionId: 'lorien', progress: 1 });
    expect(actionSeparateCompanion(s, 'fp_0', 'meriadoc', 'edoras')).toBe(s);
    const gone = actionSeparateCompanion(s, 'fp_0', ['meriadoc', 'strider'], 'edoras');
    expect(changes(s, gone)).toEqual(['meriadoc edoras', 'rohan active', 'strider edoras']);
    // Gimli wakes up only the Dwarves.
    expect(actionSeparateCompanion(s, 'fp_0', 'gimli', 'westemnet').politics.rohan.active).toBe(false);
  });
});

describe('Dice and turns', () => {
  it('puts dice into the Hunt Box and tells both rolls', () => {
    const s = endFellowshipPhase(createWotrGame({ fpName: 'Anna', shadowName: 'Max', seed: 5 }));
    expect(getHuntAllocationBounds(s)).toEqual({ min: 0, max: 7 });
    const rolled = confirmHuntAllocation(s, 2);
    const told = storyOf(rolled, 'dice')!;
    expect(told).toMatchObject({ round: 1, placed: 2 });
    expect([told.fp.length, told.shadow.length]).toEqual([4, 5]);
    expect(rolled.dice.filter((d) => d.inHuntBox)).toHaveLength(2 + told.shadow.filter((f) => f === 'eye').length);
    expect(rolled.activeSide).toBe('fp');
    s.fellowship.movedThisRound = true;
    expect(getHuntAllocationBounds(s).min).toBe(1);
  });

  it('lets whoever has fewer dice wait, and everybody lay a die aside', () => {
    const s = board('fp', ['army'], ['event', 'event']);
    expect(canPassActionTurn(s)).toBe(true);
    const waits = passActionTurn(s);
    expect(waits.activeSide).toBe('shadow');
    expect(canPassActionTurn(waits)).toBe(false);
    const aside = layDieAside(waits, 'shadow_0');
    expect(aside.activeSide).toBe('fp');
    expect(tell(aside.log[0]!.text, NAMES, 'fp')).toBe('Max lays a die aside: Event.');
  });

  it('changes a die with an Elven Ring, and passes the turn when the last die becomes an Eye', () => {
    const ring = (fp: ActionDieFace[], shadow: ActionDieFace[]) => {
      const s = board('shadow', shadow, fp);
      s.rings[0]!.owner = 'shadow';
      return useElvenRing(s, s.rings[0]!.id, 'shadow_0', 'eye');
    };
    expect(ring(['event'], ['army', 'army'])).toMatchObject({ activeSide: 'shadow', ringUsedThisTurn: true });
    expect(ring(['event'], ['army']).activeSide).toBe('fp');
    expect(ring([], ['army']).round).toBe(2);
    const s = board('fp', ['army', 'army']);
    expect(useElvenRing(s, 'vilya', 'fp_0', 'will_of_the_west')).toBe(s);
    const used = useElvenRing(s, 'vilya', 'fp_0', 'character');
    expect(used.rings[0]!.owner).toBe('shadow');
    expect(useElvenRing(used, 'nenya', 'fp_1', 'character')).toBe(used);
  });

  it('asks for cards above 6 before the turn goes on', () => {
    for (const side of ['fp', 'shadow'] as const) {
      const s = board(side, ['event', 'event']);
      const p = s.players[side];
      while (p.hand.length < 7) p.hand.push(p.strategyDeck.shift()!);
      const drawn = actionDrawEventCard(s, `${side}_0`, 'character');
      expect(drawn).toMatchObject({ pendingHandDiscardSide: side, activeSide: side });
      expect(actionDrawEventCard(drawn, `${side}_1`, 'character')).toBe(drawn);
      const one = discardExcessCard(drawn, side, drawn.players[side].hand[0]!);
      expect(one.pendingHandDiscardSide).toBe(side);
      const two = discardExcessCard(one, side, one.players[side].hand[0]!);
      expect(two).toMatchObject({ pendingHandDiscardSide: null, activeSide: side === 'fp' ? 'shadow' : 'fp' });
    }
  });

  it('keeps the turn after that if the other side is out of dice, and starts the next round after the last die', () => {
    const s = board('fp', ['event', 'event'], []);
    while (s.players.fp.hand.length < 6) s.players.fp.hand.push(s.players.fp.strategyDeck.shift()!);
    const one = actionDrawEventCard(s, 'fp_0', 'strategy');
    expect(discardExcessCard(one, 'fp', one.players.fp.hand[0]!).activeSide).toBe('fp');

    const last = board('shadow', ['event'], []);
    while (last.players.shadow.hand.length < 6) last.players.shadow.hand.push(last.players.shadow.strategyDeck.shift()!);
    let next = actionDrawEventCard(last, 'shadow_0', 'strategy');
    next = discardExcessCard(next, 'shadow', next.players.shadow.hand[0]!);
    expect(next).toMatchObject({ round: 2, phase: 'recover_and_draw', pendingHandDiscardSide: 'shadow' });
    expect(storyOf(next, 'round')!.round).toBe(2);
    expect(next.players.shadow.drawn).toHaveLength(2);
    while (next.pendingHandDiscardSide) next = discardExcessCard(next, 'shadow', next.players.shadow.hand[0]!);
    expect(next).toMatchObject({ round: 2, phase: 'fellowship_phase', activeSide: 'fp' });
  });

  it('hands a seat to the computer and back at any time', () => {
    const s = board('fp', ['army']);
    const away = setStandIn(s, 'fp', true);
    expect(away.players.fp).toMatchObject({ isAi: true, standIn: true, name: 'Anna' });
    expect(getAiActingSide(away)).toBe('fp');
    expect(setStandIn(away, 'fp', false).players.fp).toMatchObject({ isAi: false, standIn: false });
    expect(setStandIn(s, 'shadow', false)).toBe(s);
    expect(takeOver(away, 'fp', 'Ida').players.fp).toMatchObject({ isAi: false, standIn: false, name: 'Ida' });
    expect(takeOver(away, 'fp', 'Ida').log[0]!.text).toBe('Ida plays for Anna now.');
    const battle = setStandIn(actionAttack(fieldBattle(), 'shadow_0', 'north_ithilien', 'osgiliath'), 'fp', true);
    expect(getAiActingSide(battle)).toBe('fp');
  });
});

/** The Shadow stands in North Ithilien with 5 Regulars and an Army die, 3 Regulars of Gondor in Osgiliath. */
function fieldBattle(seed = 707): WotrState {
  const s = board('shadow', ['army', 'character', 'army'], ['event', 'event'], seed);
  atWar(s, 'sauron');
  army(s, 'north_ithilien', 'shadow', { sauron: [5, 0] });
  army(s, 'osgiliath', 'fp', { gondor: [3, 0] });
  return s;
}

/** The same before Minas Tirith, or already around it. */
function siegeOf(inside: [number, number], before: [number, number], seed = 707): WotrState {
  const s = board('shadow', ['army', 'army', 'character'], ['event', 'event'], seed);
  atWar(s, 'sauron', 'gondor');
  army(s, 'minas_tirith', 'fp', { gondor: inside }, {}, true);
  army(s, 'minas_tirith', 'shadow', { sauron: before });
  return s;
}

describe('Nations and new troops', () => {
  it('needs a Muster die to move a nation closer to war, and an active nation for the last step', () => {
    const s = board('fp', ['army', 'muster']);
    expect(actionAdvancePolitics(s, 'fp_0', 'gondor')).toBe(s);
    const one = actionAdvancePolitics(s, 'fp_1', 'gondor');
    expect(one.politics.gondor).toMatchObject({ step: 1, active: false });
    s.politics.gondor.step = 1;
    expect(actionAdvancePolitics(s, 'fp_1', 'gondor')).toBe(s);
    // Boromir at home can use any die.
    on(s, 'boromir', 'minas_tirith');
    s.politics.gondor.active = true;
    expect(actionAdvancePolitics(s, 'fp_0', 'gondor').politics.gondor.step).toBe(0);
    // Threats and Promises holds back whoever is not active.
    s.players.shadow.tableCards = ['sh_strategy_05'];
    expect(actionAdvancePolitics(s, 'fp_1', 'rohan')).toBe(s);
    expect(actionAdvancePolitics(s, 'fp_1', 'elves').politics.elves.step).toBe(2);
  });

  it('recruits 1 Elite in any own place, or 2 Regulars and Leaders in different places, also of 2 nations', () => {
    const s = board('fp', ['muster', 'muster']);
    expect(getMusterTargetsForNation(s, 'gondor')).toEqual([]);
    atWar(s, 'gondor', 'rohan');
    expect(changes(s, actionMusterUnits(s, 'fp_0', [{ nation: 'gondor', kind: 'elite', regionId: 'lossarnach' }]))).toEqual(['+1 gondor elite lossarnach']);
    const two = actionMusterUnits(s, 'fp_0', [{ nation: 'gondor', kind: 'regular', regionId: 'pelargir' }, { nation: 'rohan', kind: 'leader', regionId: 'edoras' }]);
    expect(changes(s, two)).toEqual(['+1 gondor regular pelargir', '+1 rohan leader edoras']);
    expect(actionMusterUnits(s, 'fp_0', [{ nation: 'gondor', kind: 'regular', regionId: 'pelargir' }, { nation: 'gondor', kind: 'regular', regionId: 'pelargir' }])).toBe(s);
    // A Leader needs somebody to lead, and nobody is recruited in a ford.
    expect(getMusterTargetsForNation(s, 'gondor', 'leader')).not.toContain('lossarnach');
    expect(getMusterTargetsForNation(s, 'rohan')).not.toContain('fords_of_isen');
  });

  it('brings Nazgûl only to strongholds of Sauron', () => {
    const s = board('shadow', ['muster']);
    atWar(s, 'sauron');
    expect(getMusterTargetsForNation(s, 'sauron', 'leader')).toEqual(expect.arrayContaining(['moria', 'barad_dur']));
    expect(getMusterTargetsForNation(s, 'sauron', 'leader')).not.toContain('nurn');
    expect(getMusterTargetsForNation(s, 'sauron', 'regular')).toContain('nurn');
  });

  it('gives Saruman his Voice, and lets his Elites lead', () => {
    const s = board('shadow', ['muster', 'character']);
    atWar(s, 'isengard');
    army(s, 'orthanc', 'shadow', { isengard: [3, 1] });
    expect(actionVoiceOfSaruman(s, 'shadow_0', 'recruit')).toBe(s);
    const elites = s.regions.orthanc!.army!;
    expect(getArmyLeadership(elites, false)).toBe(0);
    expect(actionMoveArmy(s, 'shadow_1', 'orthanc', 'gap_of_rohan')).toBe(s);
    on(s, 'saruman', 'orthanc');
    expect(changes(s, actionVoiceOfSaruman(s, 'shadow_0', 'recruit'))).toEqual(['+1 isengard regular north_dunland', '+1 isengard regular orthanc', '+1 isengard regular south_dunland']);
    expect(changes(s, actionVoiceOfSaruman(s, 'shadow_0', 'upgrade'))).toEqual(['+2 isengard elite orthanc', '-2 isengard regular orthanc']);
    expect(getArmyLeadership(elites, true)).toBe(2);
    const marched = actionMoveArmy(s, 'shadow_1', 'orthanc', 'gap_of_rohan');
    expect(marched.minions.saruman.regionId).toBe('orthanc');
    expect(marched.regions.orthanc!.loneMinions).toEqual(['saruman']);
  });

  it('brings characters into play as their cards say', () => {
    const s = board('fp', ['will_of_the_west']);
    expect(canSummonCharacter(s, 'aragorn').ok).toBe(false);
    on(s, 'strider', 'pelargir');
    const king = actionSummonCharacter(s, 'fp_0', 'aragorn', 'pelargir');
    expect(changes(s, king)).toEqual(['aragorn pelargir', 'gondor active', 'strider eliminated']);
    on(s, 'gandalf_grey', 'edoras');
    expect(canSummonCharacter(s, 'gandalf_white').ok).toBe(false);
    s.minions.saruman.status = 'eliminated';
    expect(canSummonCharacter(s, 'gandalf_white').validRegionIds).toEqual(['edoras']);
    s.companions.gandalf_grey.status = 'eliminated';
    expect(canSummonCharacter(s, 'gandalf_white').validRegionIds).toEqual(['fangorn', 'rivendell', 'lorien', 'woodland_realm', 'grey_havens']);
  });
});

describe('Armies on the march', () => {
  it('moves two armies with an Army die, but not the same one twice', () => {
    const s = board('shadow', ['army', 'army']);
    const first = actionMoveArmy(s, 'shadow_0', 'moria', 'hollin');
    expect(first).toMatchObject({ activeSide: 'shadow', secondMarch: { to: 'hollin' } });
    expect(actionMoveArmy(first, 'shadow_0', 'hollin', 'tharbad')).toBe(first);
    expect(actionMoveArmy(first, 'shadow_1', 'nurn', 'gorgoroth')).toBe(first);
    const second = actionMoveArmy(first, 'shadow_0', 'nurn', 'gorgoroth');
    expect(changes(s, second)).toEqual(['+2 sauron regular gorgoroth', '+2 sauron regular hollin', '-2 sauron regular moria', '-2 sauron regular nurn']);
    expect(second.activeSide).toBe('fp');
    expect(endMarch(first).activeSide).toBe('fp');
    expect(second.dice.filter((d) => d.used)).toHaveLength(1);
  });

  it('moves one army with a Character die, if somebody leads it', () => {
    const s = board('shadow', ['character']);
    expect(actionMoveArmy(s, 'shadow_0', 'moria', 'hollin')).toBe(s);
    const led = actionMoveArmy(s, 'shadow_0', 'minas_morgul', 'south_ithilien');
    expect(led.regions.south_ithilien!.army).toMatchObject({ nazgul: 1 });
    expect(led.activeSide).toBe('fp');
  });

  it('leaves 1 unit behind when asked to, and takes a city that nobody defends', () => {
    const s = board('shadow', ['army']);
    atWar(s, 'southrons');
    empty(s, 'pelargir');
    army(s, 'west_harondor', 'shadow', { southrons: [3, 0] });
    const s2 = actionMoveArmy(s, 'shadow_0', 'west_harondor', 'pelargir', true);
    expect(changes(s, s2)).toEqual(['+2 southrons regular pelargir', '-2 southrons regular west_harondor', 'gondor 1', 'gondor active', 'pelargir is shadow']);
    expect(s2.shadowMilitaryVp).toBe(1);
    expect(tell(storyOf(s2, 'act')!.text, NAMES, 'fp')).toBe('Max marches with 2 units from West Harondor to Pelargir, and leaves 1 unit behind, and takes the place: 1 point.');
  });

  it('keeps nations that are not at war out of other lands, and lets the Mouth of Sauron march with one Muster die', () => {
    const s = board('shadow', ['army', 'muster', 'muster']);
    army(s, 'south_ithilien', 'shadow', { sauron: [3, 0] });
    empty(s, 'pelargir');
    expect(actionMoveArmy(s, 'shadow_0', 'near_harad', 'nurn')).toBe(s);
    expect(actionMoveArmy(s, 'shadow_1', 'moria', 'hollin')).toBe(s);
    on(s, 'mouth_of_sauron', 'barad_dur');
    const once = endMarch(actionMoveArmy(s, 'shadow_1', 'moria', 'hollin'));
    expect(once.messengerIn).toBe(1);
    once.activeSide = 'shadow';
    expect(actionMoveArmy(once, 'shadow_2', 'nurn', 'gorgoroth')).toBe(once);
  });

  it('wins with 10 points for the Shadow, or 4 for the Free Peoples, at the end of a round', () => {
    const s = board('shadow', ['army'], []);
    for (const id of ['minas_tirith', 'dol_amroth', 'helms_deep', 'lorien', 'rivendell']) s.regions[id]!.control = 'shadow';
    expect(layDieAside(s, 'shadow_0')).toMatchObject({ winner: 'shadow', victoryKind: 'shadow_military' });
    const t = board('shadow', ['army'], []);
    for (const id of ['moria', 'dol_guldur']) t.regions[id]!.control = 'fp';
    expect(layDieAside(t, 'shadow_0')).toMatchObject({ winner: 'fp', victoryKind: 'fp_military' });
  });
});

describe('Battles', () => {
  it('moves an attacked nation one step, not three, and tells the whole battle', () => {
    const s = fieldBattle();
    const b = actionAttack(s, 'shadow_0', 'north_ithilien', 'osgiliath');
    expect(b.politics.gondor).toMatchObject({ step: 1, active: true });
    expect(b.battle).toMatchObject({ step: 'choose_cards', fortifiedFirstRound: true });
    const one = round(b);
    const told = storyOf(one, 'battle')!.battle;
    expect(told.rounds[0]).toMatchObject({ attackerTarget: 6, defenderTarget: 5, round: 1 });
    expect(told.rounds[0]!.attackerDice).toHaveLength(5);
    expect(getArmyUnitCount(told.attacker)).toBe(5);
    expect(getArmyUnitCount(told.rounds[0]!.defenderBefore)).toBe(3);
  });

  it('lets the defenders retreat only after a round that the attackers want to go on with', () => {
    const s = round(actionAttack(fieldBattle(), 'shadow_0', 'north_ithilien', 'osgiliath'));
    expect(s.battle!.step).toBe('await_continue_or_retreat');
    expect(sideToAct(s)).toBe('shadow');
    const pressed = continueOrEndBattle(s, 'press');
    expect(pressed.battle).toMatchObject({ step: 'retreat_choice', round: 2 });
    expect(sideToAct(pressed)).toBe('fp');
    expect(defenceOptions(pressed).map((o) => o.id)).toEqual(expect.arrayContaining(['field', 'pelargir', 'lossarnach']));
    const gone = chooseDefence(pressed, 'pelargir');
    expect(storyOf(gone, 'battle')!.battle.outcome).toBe('retreated');
    expect(gone.regions.osgiliath!.army!.side).toBe('shadow');
    expect(getArmyUnitCount(gone.regions.pelargir!.army)).toBe(getArmyUnitCount(pressed.regions.osgiliath!.army) + 1);
    // In the second round the ford does not help any more.
    expect(round(chooseDefence(pressed, 'field')).story!.some((e) => e.kind === 'battle' && e.battle.rounds[1]?.attackerTarget === 5)).toBe(true);
    expect(continueOrEndBattle(s, 'cease')).toMatchObject({ battle: null, activeSide: 'fp' });
  });

  it('asks the defenders of a stronghold first: open field or walls, where 5 units find room', () => {
    const s = fieldBattle();
    army(s, 'osgiliath', 'shadow', { sauron: [6, 0] });
    army(s, 'minas_tirith', 'fp', { gondor: [6, 1] });
    const b = actionAttack(s, 'shadow_0', 'osgiliath', 'minas_tirith');
    expect(b.battle!.step).toBe('defender_choice');
    expect(sideToAct(b)).toBe('fp');
    expect(defenceOptions(b).map((o) => o.id)).toEqual(['field', 'walls']);
    const inside = chooseDefence(b, 'walls');
    expect(inside.battle).toBeNull();
    expect(getArmyUnitCount(inside.regions.minas_tirith!.besiegedArmy)).toBe(5);
    expect(inside.regions.minas_tirith).toMatchObject({ control: 'fp', army: { side: 'shadow' } });
    expect(inside.shadowMilitaryVp).toBe(0);
    expect(chooseDefence(b, 'field').battle!.step).toBe('choose_cards');
  });

  it('hits only with a 6 in every round of a siege, and takes an Elite for each further one', () => {
    let s = actionAttack(siegeOf([5, 0], [4, 3]), 'shadow_0', 'minas_tirith', 'minas_tirith');
    expect(s.battle).toMatchObject({ isSiege: true, step: 'choose_cards' });
    s = round(s);
    expect(pressCosts(s)).toBe('elite');
    const elites = s.regions.minas_tirith!.army!.units[0]!.elite;
    s = continueOrEndBattle(s, 'press');
    // Nobody can leave a stronghold under siege.
    expect(s.battle!.step).toBe('choose_cards');
    expect(s.regions.minas_tirith!.army!.units[0]!.elite).toBe(elites - 1);
    s = round(s);
    expect(storyOf(s, 'battle')!.battle.rounds.map((r) => r.attackerTarget)).toEqual([6, 6]);
    // Without an Elite the storm ends by itself.
    const plain = round(actionAttack(siegeOf([5, 0], [6, 0]), 'shadow_0', 'minas_tirith', 'minas_tirith'));
    expect(storyOf(plain, 'battle')!.battle.outcome).toBe('ceased');
    expect(plain.activeSide).toBe('fp');
  });

  it('lets the besieged break out into the open', () => {
    const s = siegeOf([5, 0], [2, 0]);
    s.activeSide = 'fp';
    setDice(s, { fp: ['army'], shadow: ['event'] });
    expect(attackTargets(s, 'fp', 'minas_tirith')).toEqual(['minas_tirith']);
    let b = actionAttack(s, 'fp_0', 'minas_tirith', 'minas_tirith');
    expect(b.battle).toMatchObject({ sortie: true, isSiege: false });
    for (let i = 0; i < 9 && b.battle; i++) b = b.battle.step === 'choose_cards' ? round(b) : b.battle.step === 'retreat_choice' ? chooseDefence(b, 'field') : continueOrEndBattle(b, 'press');
    const { outcome } = storyOf(b, 'battle')!.battle;
    if (outcome === 'attacker_won') expect(b.regions.minas_tirith).toMatchObject({ besiegedArmy: null, army: { side: 'fp' } });
    expect(['attacker_won', 'defender_won', 'mutual']).toContain(outcome);
  });

  it('loses the leaders with the last unit: companions die, Nazgûl can come back', () => {
    let hit = 0;
    for (let seed = 1; seed < 40 && hit < 2; seed++) {
      const s = board('shadow', ['army'], ['event'], seed);
      atWar(s, 'sauron');
      army(s, 'north_ithilien', 'shadow', { sauron: [8, 2] }, { nazgul: 2 });
      army(s, 'osgiliath', 'fp', { gondor: [1, 0] }, { leaders: { gondor: 1 }, companions: ['boromir'] });
      const b = round(actionAttack(s, 'shadow_0', 'north_ithilien', 'osgiliath'));
      const { outcome, rounds, end } = storyOf(b, 'battle')!.battle;
      if (outcome !== 'attacker_won') continue;
      hit += 1;
      expect(rounds[0]!.defenderAfter).toBeNull();
      expect(b.companions.boromir.status).toBe('eliminated');
      expect(b.regions.osgiliath!.army!.side).toBe('shadow');
      expect(tell(end!, NAMES, 'shadow')).toBe('You win in Osgiliath.');
    }
    expect(hit).toBe(2);
  });

  it('takes Free Peoples losses out of the game, and those of the Shadow back into the reserve', () => {
    const s = board('fp', ['army']);
    const stack = { side: 'fp' as const, units: [{ nation: 'gondor' as const, regular: 1, elite: 2 }], leaders: {}, nazgul: 0, companions: [], minions: [] };
    s.reserves.gondor = { regular: 4, elite: 2, leader: 3 };
    empty(s, 'minas_tirith', 'dol_amroth', 'pelargir', 'osgiliath');
    // Units that are lost already stand in for the Elite.
    applyHitsToArmy(s, stack, 1);
    expect(stack.units[0]).toEqual({ nation: 'gondor', regular: 2, elite: 1 });
    applyHitsToArmy(s, stack, 2);
    expect(stack.units[0]).toEqual({ nation: 'gondor', regular: 2, elite: 0 });
    expect(s.reserves.gondor.elite).toBe(2);
    const orcs = { ...stack, side: 'shadow' as const, units: [{ nation: 'sauron' as const, regular: 7, elite: 1 }] };
    const { regular } = s.reserves.sauron;
    expect(applyHitsToArmy(s, orcs, 3)).toBe(3);
    expect(s.reserves.sauron.regular).toBe(regular + 3);
  });

  it('sends only units of nations at war into an attack', () => {
    const s = fieldBattle();
    s.politics.isengard.step = 1;
    army(s, 'north_ithilien', 'shadow', { sauron: [3, 0], isengard: [2, 0] });
    const b = actionAttack(s, 'shadow_0', 'north_ithilien', 'osgiliath');
    expect(getArmyUnitCount(storyOf(b, 'battle')!.battle.attacker)).toBe(3);
    const over = continueOrEndBattle(round(b), 'cease');
    expect(over.regions.north_ithilien!.army!.units.find((u) => u.nation === 'isengard')!.regular).toBe(2);
  });

  it('lets the Balrog help from the table near Moria', () => {
    const s = board('shadow', ['army']);
    atWar(s, 'sauron');
    s.players.shadow.tableCards = ['sh_character_17'];
    s.players.shadow.hand = [];
    army(s, 'dimrill_dale', 'shadow', { sauron: [5, 0] });
    const b = chooseDefence(actionAttack(s, 'shadow_0', 'dimrill_dale', 'lorien'), 'field');
    expect(combatHand(b, 'shadow')).toEqual(['sh_character_17']);
    const over = round(b, 'none', 'sh_character_17');
    expect(over.players.shadow.tableCards).toEqual([]);
    expect(storyOf(over, 'battle')!.battle.rounds[0]!.extra![0]).toMatchObject({ target: 4 });
  });
});

/** What a card does in a battle, checked against the round it was used in. */
interface Effect {
  side: Side;
  given?: (s: WotrState) => void;
  choice?: string;
  siege?: boolean;
  /** The Shadow attacks from North Ithilien; 'fp' lets the Free Peoples attack. */
  at?: { from: string; to: string };
  check: (r: NonNullable<ReturnType<typeof storyOf<'battle'>>>['battle']['rounds'][number], s: WotrState) => void;
}

const fpArmy = (regular: number, elite: number, people: Parameters<typeof army>[4] = {}) => (s: WotrState) => army(s, 'osgiliath', 'fp', { gondor: [regular, elite] }, people);
const shadowArmy = (regular: number, elite: number, people: Parameters<typeof army>[4] = {}) => (s: WotrState) => army(s, 'north_ithilien', 'shadow', { sauron: [regular, elite] }, people);
const inFangorn = (s: WotrState) => {
  army(s, 'orthanc', 'shadow', { isengard: [5, 0] });
  army(s, 'fangorn', 'fp', { rohan: [5, 0] });
  atWar(s, 'isengard');
};
const fangorn = { from: 'orthanc', to: 'fangorn' };

const EFFECTS: Record<CombatKey, Effect> = {
  daylight: { side: 'fp', check: (r) => expect(r.attackerDice).toHaveLength(3) },
  no_quarter: { side: 'fp', check: (r) => expect(r.defenderHits).toBe(hitsIn(r, 'defender') + (hitsIn(r, 'defender') > 0 ? 1 : 0)) },
  advantageous_position: { side: 'fp', at: { from: 'minas_morgul', to: 'pelargir' }, given: (s) => { s.battle!.fortifiedFirstRound = false; }, check: (r) => expect(r.attackerTarget).toBe(6) },
  scouts: { side: 'fp', choice: 'pelargir', check: () => undefined },
  shield_wall: { side: 'fp', check: (r) => expect(r.attackerHits).toBe(hitsIn(r, 'attacker') - (hitsIn(r, 'attacker') >= 2 ? 1 : 0)) },
  confusion: { side: 'fp', check: (r) => expect(r.defenderHits).toBe(hitsIn(r, 'defender') + r.attackerDice.filter((d) => d === 1).length) },
  sudden_strike: { side: 'fp', given: fpArmy(5, 0, { leaders: { gondor: 2 } }), check: (r) => expect(r.extra![0]!.dice).toHaveLength(2) },
  charge: { side: 'fp', given: fpArmy(1, 3), check: (r) => expect(r.extra![0]!.dice).toHaveLength(3) },
  valour: { side: 'fp', given: fpArmy(1, 3), check: (r) => expect([r.defenderTarget, r.defenderRerollTarget]).toEqual([4, 5]) },
  gift: { side: 'fp', given: (s) => { s.fellowship.regionId = 'osgiliath'; }, check: (r) => expect([r.defenderTarget, r.defenderRerollTarget]).toEqual([4, 4]) },
  blade_of_westernesse: {
    side: 'fp', given: (s) => { fpArmy(5, 0, { companions: ['meriadoc'] })(s); shadowArmy(5, 0, { minions: ['witch_king'] })(s); },
    check: (r, s) => expect(s.minions.witch_king.status).toBe(r.defenderRerolls.some((d) => d >= 5) ? 'eliminated' : 'on_map'),
  },
  mighty_attack: { side: 'fp', given: fpArmy(5, 0, { companions: ['boromir'] }), check: (r) => { expect(r.defenderHits).toBe(hitsIn(r, 'defender') + (missedIn(r, 'defender') > 0 ? 1 : 0)); expect(r.defenderRerolls).toHaveLength(0); } },
  secret_fire: { side: 'fp', given: fpArmy(5, 0, { companions: ['gandalf_grey'] }), check: (r) => expect([r.defenderTarget, r.defenderRerollTarget]).toEqual([4, 5]) },
  anduril: { side: 'fp', given: fpArmy(5, 0, { companions: ['aragorn'] }), check: (r) => { expect(r.defenderHits).toBe(hitsIn(r, 'defender') + Math.min(2, missedIn(r, 'defender'))); expect(r.defenderRerolls).toHaveLength(0); } },
  heroic_death: { side: 'fp', choice: 'boromir', given: fpArmy(5, 0, { companions: ['boromir'] }), check: (r, s) => { const n = hitsIn(r, 'attacker'); expect(r.attackerHits).toBe(Math.max(0, n - 2)); expect(s.companions.boromir.status).toBe(n > 0 ? 'eliminated' : 'on_map'); } },
  daring_defiance: { side: 'fp', given: fpArmy(5, 0, { companions: ['boromir'] }), check: (r) => expect(r.defenderRerolls).toHaveLength(0) },
  fateful_strike: {
    side: 'fp', given: (s) => { fpArmy(5, 0, { leaders: { gondor: 3 } })(s); shadowArmy(5, 0, { nazgul: 2 })(s); },
    check: (r, s) => { if (r.attackerAfter) expect(s.regions[r.attackerAfter && s.battle ? 'north_ithilien' : 'north_ithilien']!.army?.nazgul ?? 1).toBe(r.defenderRerolls.some((d) => d >= 5) ? 1 : 2); },
  },
  brave_stand: { side: 'fp', given: fpArmy(4, 0, { companions: ['boromir', 'gimli'] }), check: (r) => expect(r.attackerDice).toHaveLength(3) },
  ents_rage: { side: 'fp', at: fangorn, given: inFangorn, check: (r) => expect([r.defenderTarget, r.defenderRerollTarget]).toEqual([3, 5]) },
  huorn_dark: { side: 'fp', at: fangorn, given: inFangorn, check: (r) => expect(r.attackerDice).toHaveLength(2) },
  nameless_wood: { side: 'fp', at: fangorn, given: inFangorn, check: (r) => expect(r.defenderHits).toBe(hitsIn(r, 'defender') + (hitsIn(r, 'defender') > 0 ? 2 : 0)) },

  deadly_strife: { side: 'shadow', check: (r) => expect([r.attackerTarget, r.defenderTarget, r.attackerRerollTarget]).toEqual([4, 3, 4]) },
  desperate_battle: { side: 'shadow', check: (r) => expect([r.attackerTarget, r.defenderTarget]).toEqual([5, 4]) },
  onslaught: { side: 'shadow', choice: '2', check: (r) => { if (r.defenderAfter || r.extra) expect(r.extra?.[0]?.dice ?? [0, 0]).toHaveLength(2); } },
  relentless_assault: { side: 'shadow', choice: '2', check: (r) => { expect(r.attackerDice).toHaveLength(3); expect(r.attackerTarget).toBe(4); } },
  devilry_of_orthanc: { side: 'shadow', siege: true, given: (s) => army(s, 'minas_tirith', 'shadow', { isengard: [5, 0] }), check: (r) => expect(r.attackerTarget).toBe(5) },
  great_host: { side: 'shadow', given: shadowArmy(10, 0), check: (r) => {
    const [own, enemy] = [getArmyUnitCount(r.attackerAfter), getArmyUnitCount(r.defenderAfter)];
    if (r.extra) expect(own).toBeGreaterThanOrEqual(2 * (enemy + 1));
    else if (enemy > 0) expect(own).toBeLessThan(2 * enemy);
  } },
  mumakil: { side: 'shadow', given: (s) => army(s, 'north_ithilien', 'shadow', { southrons: [4, 1] }), check: (r) => { expect(r.attackerTarget).toBe(5); expect(r.attackerHits).toBe(hitsIn(r, 'attacker') + (hitsIn(r, 'attacker') > r.defenderHits ? 1 : 0)); } },
  swarm_of_bats: { side: 'shadow', check: (r) => expect(r.attackerRerollTarget).toBe(5) },
  we_come_to_kill: { side: 'shadow', given: shadowArmy(5, 2), check: (r) => { if (r.extra) expect(r.extra[0]!.dice.length).toBeLessThanOrEqual(2); } },
  dark_lord: { side: 'shadow', given: (s) => { s.fellowship.regionId = 'osgiliath'; }, check: (r) => expect([r.attackerTarget, r.attackerRerollTarget]).toEqual([5, 5]) },
  cruel_as_death: { side: 'shadow', given: shadowArmy(5, 0, { nazgul: 2 }), check: (r) => { expect(r.attackerTarget).toBe(5); expect(r.attackerRerolls).toHaveLength(0); } },
  they_are_terrible: { side: 'shadow', given: shadowArmy(5, 0, { nazgul: 2 }), check: (r) => { expect(r.attackerRerollTarget).toBe(5); expect(r.attackerRerolls.length).toBeLessThanOrEqual(1); } },
  black_breath: {
    side: 'shadow', given: (s) => { shadowArmy(5, 0, { nazgul: 5 })(s); fpArmy(5, 0, { leaders: { gondor: 1 } })(s); },
    check: (r, s) => { if (r.defenderAfter) expect(s.regions.osgiliath!.army!.leaders.gondor).toBe(r.attackerRerolls.some((d) => d >= 6) ? 0 : 1); },
  },
  dread_and_despair: { side: 'shadow', choice: '2', given: shadowArmy(5, 0, { nazgul: 2 }), check: (r) => { expect(r.defenderDice).toHaveLength(3); expect(r.attackerRerolls).toHaveLength(0); } },
  foul_stench: { side: 'shadow', given: (s) => { shadowArmy(5, 0, { nazgul: 2 })(s); fpArmy(5, 0, { leaders: { gondor: 2 } })(s); }, check: (r) => expect(r.defenderRerolls).toHaveLength(0) },
  words_of_power: { side: 'shadow', choice: 'boromir', given: (s) => { shadowArmy(5, 0, { nazgul: 1 })(s); fpArmy(3, 0, { companions: ['boromir'] })(s); }, check: (r) => { expect(r.defenderDice).toHaveLength(3); expect(r.defenderRerolls).toHaveLength(0); } },
  durins_bane: {
    side: 'shadow', at: { from: 'moria', to: 'dimrill_dale' }, given: (s) => { army(s, 'moria', 'shadow', { sauron: [5, 0] }); army(s, 'dimrill_dale', 'fp', { elves: [5, 0] }); atWar(s, 'elves'); },
    check: (r) => { expect(r.extra![0]!.dice).toHaveLength(3); expect(r.extra![0]!.target).toBe(4); },
  },
};

type Round = Parameters<Effect['check']>[0];
function hitsIn(r: Round, who: 'attacker' | 'defender'): number {
  return r[`${who}Dice`].filter((d) => d >= r[`${who}Target`]).length + r[`${who}Rerolls`].filter((d) => d >= r[`${who}RerollTarget`]!).length;
}
const missedIn = (r: Round, who: 'attacker' | 'defender'): number => r[`${who}Dice`].length - hitsIn(r, who);

describe('Cards in a battle', () => {
  for (const [key, { side, given, choice, siege, at, check }] of Object.entries(EFFECTS) as [CombatKey, Effect][]) {
    it(`${COMBAT[key].name}: ${COMBAT[key].text}`, () => {
      const card = EVENT_CARDS.find((c) => c.combat === key)!;
      expect(card.side).toBe(side);
      for (let seed = 1; seed <= 12; seed++) {
        const s = siege ? siegeOf([5, 0], [5, 0], seed) : fieldBattle(seed);
        if (at?.from === 'minas_morgul') army(s, 'south_ithilien', 'shadow', { sauron: [5, 0] });
        atWar(s, 'sauron', 'southrons', 'isengard');
        if (!siege && !at) army(s, 'osgiliath', 'fp', { gondor: [5, 0] });
        if (at?.to === 'pelargir') {
          army(s, 'osgiliath', 'shadow', { sauron: [5, 0] });
          army(s, 'pelargir', 'fp', { gondor: [5, 0] });
        } else given?.(s);
        s.players.fp.hand = side === 'fp' ? [card.id] : ['fp_strategy_12'];
        s.players.shadow.hand = side === 'shadow' ? [card.id] : ['sh_strategy_15'];
        const [from, to] = siege ? ['minas_tirith', 'minas_tirith'] : at?.to === 'pelargir' ? ['osgiliath', 'pelargir'] : [at?.from ?? 'north_ithilien', at?.to ?? 'osgiliath'];
        const b = actionAttack(s, 'shadow_0', from, to);
        if (at?.to === 'pelargir') given?.(b);
        const asked = combatChoice(b, side, key);
        if (asked) expect(submitCombatCard(b, side, card.id, 'nonsense')).toBe(b);
        const over = side === 'fp' ? submitCombatCard(submitCombatCard(b, 'fp', card.id, choice), 'shadow', 'none') : submitCombatCard(submitCombatCard(b, 'fp', 'none'), 'shadow', card.id, choice);
        expect(over.players[side].hand, key).not.toContain(card.id);
        const { rounds, outcome } = storyOf(over, 'battle')!.battle;
        if (key === 'scouts') {
          expect(outcome).toBe('retreated');
          expect(rounds).toHaveLength(0);
          expect(over.regions.osgiliath!.army!.side).toBe('shadow');
        } else check(rounds[0]!, over);
      }
    });
  }

  it('stops the card of the other side with Swarm of Bats and with Daring Defiance', () => {
    const s = fieldBattle();
    army(s, 'osgiliath', 'fp', { gondor: [5, 0] }, { companions: ['boromir'] });
    s.players.fp.hand = ['fp_strategy_01', 'fp_character_11'];
    s.players.shadow.hand = ['sh_strategy_09', 'sh_strategy_01'];
    const b = actionAttack(s, 'shadow_0', 'north_ithilien', 'osgiliath');
    expect(storyOf(round(b, 'fp_strategy_01', 'sh_strategy_09'), 'battle')!.battle.rounds[0]!.attackerDice).toHaveLength(5);
    expect(storyOf(round(b, 'fp_character_11', 'sh_strategy_01'), 'battle')!.battle.rounds[0]!.defenderTarget).toBe(5);
  });

  it('gives every card of the two decks a use in battle', () => {
    for (const { combat } of EVENT_CARDS) expect(COMBAT[combat].text.length).toBeGreaterThan(10);
    expect(EVENT_CARD_BY_ID.fp_strategy_09!.combat).toBe('scouts');
  });
});

describe('A match from before the last changes', () => {
  it('goes on in the middle of a battle or of a search', () => {
    const older = (s: WotrState): WotrState => {
      const old = structuredClone(s);
      delete old.story;
      delete old.nextStoryId;
      if (old.battle) delete old.battle.storyId;
      return old;
    };
    const battle = round(older(actionAttack(fieldBattle(), 'shadow_0', 'north_ithilien', 'osgiliath')));
    expect(storyOf(battle, 'battle')!.battle.rounds).toHaveLength(1);
    const hunt = resolveHuntDamageChoice(older(searched(tileOf(2))), 'ring');
    expect(storyOf(hunt, 'hunt')!.hunt).toMatchObject({ over: true, damage: 2, borne: [{ by: 'ring', takes: 2 }] });
  });

  it('has room for only 5 units behind the walls of a siege, also for those of a card', () => {
    const s = siegeOf([5, 0], [6, 0]);
    s.activeSide = 'fp';
    setDice(s, { fp: ['event'], shadow: ['event'] });
    s.players.fp.hand = ['fp_strategy_14'];
    const next = actionPlayEventCard(s, 'fp_0', 'fp_strategy_14', answersFor(s, 'fp_0', 'fp_strategy_14'));
    const inside = next.regions.minas_tirith!.besiegedArmy!;
    expect([getArmyUnitCount(inside), inside.leaders.gondor]).toEqual([5, 1]);
  });
});

describe('The computer', () => {
  it('plays whole matches on both sides, and never gets stuck', () => {
    for (const seed of [11, 12]) {
      let s = createWotrGame({ fpName: 'Anna', shadowName: 'Max', fpAi: true, shadowAi: true, seed });
      for (let step = 0; step < 900 && !s.winner; step++) {
        const next = takeWotrAiStep(s);
        expect(next, `seed ${seed}, step ${step}, ${s.phase}`).not.toBe(s);
        s = next;
      }
      expect(s.winner).not.toBeNull();
      expect(s.winReason).toBeTruthy();
    }
  }, 60_000);

  it('answers what cards of the other side ask it', () => {
    const s = board('shadow', ['event'], ['event'], 3);
    Object.assign(s.fellowship, { revealed: true });
    s.players.fp.isAi = true;
    s.pendingChoice = { side: 'fp', cardId: 'sh_character_13', memo: { who: 'legolas' }, text: '', options: [{ id: 'bear', label: '' }, { id: 'die', label: '' }] };
    expect(takeWotrAiStep(s).pendingChoice).toBeNull();
    expect(answerChoice(s, 'nobody')).toBe(s);
  });

  it('never leaves the turn with a side that has no dice, however many cards and rings are used', () => {
    let discards = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const rng = createSeededRng(seed);
      const pick = <T,>(list: readonly T[]): T => list[Math.floor(rng.next() * list.length)]!;
      let s = createWotrGame({ fpName: 'Anna', shadowName: 'Max', fpAi: true, shadowAi: true, seed });
      for (let step = 0; step < 200 && !s.winner; step++) {
        const before = s;
        const free = s.phase === 'action_resolution' && !s.pendingHandDiscardSide && !s.pendingChoice && !s.secondMarch && !s.freeCard;
        if (free && rng.next() < 0.5) {
          const die = pick(getUnusedDice(s, s.activeSide));
          const ring = s.rings.find((r) => r.owner === s.activeSide);
          s = ring && rng.next() < 0.5 ? useElvenRing(s, ring.id, die.id, s.activeSide === 'shadow' ? 'eye' : 'event') : actionDrawEventCard(s, die.id, pick(['strategy', 'character'] as const));
        }
        if (s === before) s = takeWotrAiStep(s);
        if (before.pendingHandDiscardSide && before.phase === 'action_resolution') discards += 1;
        expect(s, `seed ${seed}, step ${step}`).not.toBe(before);
        if (s.phase === 'action_resolution' && !s.pendingHandDiscardSide && !s.secondMarch && !s.pendingChoice && !s.freeCard) expect(getUnusedDice(s, s.activeSide).length).toBeGreaterThan(0);
      }
    }
    expect(discards).toBeGreaterThan(5);
  }, 60_000);
});
