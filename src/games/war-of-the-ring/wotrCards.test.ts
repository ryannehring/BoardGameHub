import { describe, expect, it } from 'vitest';
import { EVENT_CARDS, EVENT_CARD_BY_ID } from './cardsData';
import { STANDARD_HUNT_TILES } from './mapData';
import { army, atWar, board, changes, empty, on, setDice, tileOf } from './testBoard';
import type { StoryEvent, WotrState } from './types';
import {
  FREE, actionMoveFellowship, actionPlayEventCard, actionRemoveTableCard, answerChoice, answersFor, canMoveArmyBetween, cardQuestion, declareFellowship,
  endFreeCard, getArmyUnitCount, getEventCardPlayability, hasRule, removals, storyOf, submitCombatCard, tell,
} from './wotrEngine';

/**
 * Every card is played once in a situation where it can do something. What has changed on the board has to be what the
 * text of the card says. The title of each test is that text.
 */
interface Case {
  given?: (s: WotrState) => void;
  /** Without them: what the computer answers. */
  answers?: string[];
  /** Everything that is different afterwards. */
  then?: string[];
  /** For cards with dice, or that open a battle or a search. */
  check?: (b: WotrState, a: WotrState, card: Extract<StoryEvent, { kind: 'card' }>) => void;
}

const inOrthanc = (s: WotrState) => {
  on(s, 'gandalf_white', 'fangorn');
  army(s, 'orthanc', 'shadow', { isengard: [1, 0] });
  s.minions.saruman.status = 'eliminated';
};
/** The hits of the last roll of a card are what its target has lost. */
const lost = (before: WotrState, after: WotrState, id: string) => {
  const hp = (s: WotrState) => [s.regions[id]!.army, s.regions[id]!.besiegedArmy].reduce((n, x) => n + (x?.units.reduce((m, u) => m + u.regular + 2 * u.elite, 0) ?? 0), 0);
  return hp(before) - hp(after);
};
const entsStrike: Case = {
  given: (s) => {
    inOrthanc(s);
    army(s, 'orthanc', 'shadow', { isengard: [6, 0] });
  },
  check: (b, a, card) => {
    expect(card.dice![0]!.dice).toHaveLength(3);
    expect(card.dice![0]!.target).toBe(4);
    expect(lost(a, b, 'orthanc')).toBe(card.dice![0]!.hits);
  },
};
const inBattle = (b: WotrState, from: string, to: string) => {
  expect(b.phase).toBe('combat');
  expect([b.battle!.fromRegionId, b.battle!.targetRegionId]).toEqual([from, to]);
};
const siege = (s: WotrState, id: string) => {
  const { army: inside } = s.regions[id]!;
  s.regions[id]!.besiegedArmy = inside;
  s.regions[id]!.army = null;
};
const found = (s: WotrState) => Object.assign(s.fellowship, { revealed: true });
const onTheWay = (s: WotrState, regionId = 'hollin') => Object.assign(s.fellowship, { regionId, progress: 2 });
const withGollum = (s: WotrState) => {
  for (const c of s.fellowship.companions) Object.assign(s.companions[c], { status: 'eliminated', regionId: null });
  Object.assign(s.fellowship, { companions: [], guideId: 'gollum' });
};

const CASES: Record<string, Case> = {
  // ---- Free Peoples, Strategy ----
  fp_strategy_01: {
    given: (s) => army(s, 'dagorlad', 'fp', { gondor: [3, 0] }, { companions: ['aragorn'] }), then: ['fp_strategy_01 stays'],
    check: (b) => {
      const s = structuredClone(b);
      s.activeSide = 'fp';
      setDice(s, { fp: ['character'], shadow: ['event'] }, 1);
      const moved = actionMoveFellowship(s, 'fp_0');
      expect(moved.fellowship.progress).toBe(1);
      expect(moved.fellowship.fpDiceInHuntBox).toBe(0);
      Object.assign(s, { phase: 'fellowship_phase' });
      expect(declareFellowship(s, 'rivendell').players.fp.tableCards).toEqual([]);
    },
  },
  fp_strategy_02: {
    then: ['elves 2', 'fp_strategy_02 stays'],
    check: (b) => {
      army(b, 'dimrill_dale', 'shadow', { sauron: [4, 0] });
      atWar(b, 'sauron');
      expect(canMoveArmyBetween(b, 'shadow', 'dimrill_dale', 'lorien')).toMatchObject({ canAttack: false, canMove: false });
      b.players.shadow.hand = ['sh_strategy_01', 'sh_character_01'];
      expect(removals(b, 'shadow')[0]!.cards).toEqual([['sh_strategy_01'], ['sh_character_01']]);
      const gone = actionRemoveTableCard(b, 'shadow_0', 'fp_strategy_02', ['sh_strategy_01', 'sh_character_01']);
      expect(gone.players.shadow.hand).toEqual([]);
      expect(gone.players.fp.tableCards).toEqual([]);
      expect(canMoveArmyBetween(gone, 'shadow', 'dimrill_dale', 'lorien').canAttack).toBe(true);
    },
  },
  fp_strategy_03: {
    then: ['fp_strategy_03 stays', 'north 2'],
    check: (b) => {
      army(b, 'cardolan', 'shadow', { sauron: [4, 0] });
      atWar(b, 'sauron');
      expect(canMoveArmyBetween(b, 'shadow', 'cardolan', 'buckland').canMove).toBe(false);
      expect(canMoveArmyBetween(b, 'shadow', 'cardolan', 'tharbad').canMove).toBe(true);
    },
  },
  fp_strategy_04: { given: (s) => on(s, 'gimli', 'dale'), then: ['dwarves 0', 'dwarves active', 'gimli erebor'] },
  fp_strategy_05: {
    given: (s) => army(s, 'near_harad', 'shadow', { southrons: [5, 0], sauron: [2, 0] }),
    check: (b, a, card) => {
      expect(card.dice).toMatchObject([{ target: 5 }]);
      expect(card.dice![0]!.dice).toHaveLength(5);
      expect(lost(a, b, 'near_harad')).toBe(card.dice![0]!.hits);
    },
  },
  fp_strategy_06: {
    given: (s) => army(s, 'south_ithilien', 'shadow', { sauron: [5, 0] }),
    check: (b, a, card) => {
      expect(card.dice).toMatchObject([{ target: 5 }]);
      expect(card.dice![0]!.dice).toHaveLength(3);
      expect(lost(a, b, 'south_ithilien')).toBe(card.dice![0]!.hits);
      expect(changes(a, b)).toEqual(expect.arrayContaining(['+1 gondor elite osgiliath', '+1 gondor leader osgiliath']));
    },
  },
  fp_strategy_07: { given: (s) => on(s, 'meriadoc', 'buckland'), then: ['meriadoc bree', 'north 0', 'north active'] },
  fp_strategy_08: { answers: ['gondor'], then: ['gondor 1', 'gondor active'] },
  fp_strategy_09: { given: (s) => atWar(s, 'gondor'), then: ['+1 rohan elite edoras', '+1 rohan leader edoras', 'rohan 2'] },
  fp_strategy_10: {
    given: (s) => {
      atWar(s, 'rohan');
      siege(s, 'helms_deep');
      army(s, 'helms_deep', 'shadow', { isengard: [5, 0] });
      army(s, 'westemnet', 'fp', { rohan: [4, 1] });
    },
    check: (b) => {
      inBattle(b, 'westemnet', 'helms_deep');
      expect(b.battle!.fewerShadowDice).toBe(1);
      const over = submitCombatCard(submitCombatCard(b, 'fp', 'none'), 'shadow', 'none');
      const { battle } = storyOf(over, 'battle')!;
      expect(battle.rounds[0]!.defenderDice).toHaveLength(4);
    },
  },
  fp_strategy_11: { given: (s) => atWar(s, 'rohan'), answers: ['edoras'], then: ['+1 rohan elite minas_tirith', '+1 rohan regular minas_tirith', '-1 rohan elite edoras', '-1 rohan regular edoras'] },
  fp_strategy_12: {
    given: (s) => army(s, 'dimrill_dale', 'fp', { elves: [2, 0] }, { companions: ['legolas'] }), answers: ['old_ford'],
    then: ['+2 elves regular old_ford', '-2 elves regular dimrill_dale', 'legolas old_ford'],
  },
  fp_strategy_13: { given: (s) => atWar(s, 'elves'), answers: ['dol_amroth', 'elite', 'regular'], then: ['+1 elves elite dol_amroth', '+1 elves regular dol_amroth'] },
  fp_strategy_14: { answers: ['regular'], then: ['+1 gondor leader minas_tirith', '+1 gondor regular minas_tirith'] },
  fp_strategy_15: { then: ['+1 cards fp', '+1 elves elite lorien'] },
  fp_strategy_16: { then: ['+1 rohan elite edoras', '+1 rohan leader edoras'] },
  fp_strategy_17: { then: ['+1 north elite carrock', '+1 north leader carrock'] },
  fp_strategy_18: { then: ['+1 gondor elite dol_amroth', '+1 gondor leader dol_amroth'] },
  fp_strategy_19: { then: ['+1 cards fp', '+2 north regular dale'] },
  fp_strategy_20: { then: ['+1 cards fp', '+1 dwarves elite ered_luin', '+1 north elite the_shire'] },
  fp_strategy_21: { then: ['+1 cards fp', '+1 elves elite rivendell'] },
  fp_strategy_22: { then: ['+1 dwarves elite erebor', '+1 dwarves leader erebor'] },
  fp_strategy_23: { answers: ['folde', 'elite'], then: ['+1 rohan elite folde', '+1 rohan leader folde'] },
  fp_strategy_24: { then: ['+1 cards fp', '+1 elves elite woodland_realm'] },

  // ---- Free Peoples, Character ----
  fp_character_01: { then: ['tile 0'] },
  fp_character_02: { then: ['tile 0'] },
  fp_character_03: { then: ['tile −2'] },
  fp_character_04: { then: ['tile −1'] },
  fp_character_05: { then: ['fp_character_05 stays'] },
  fp_character_06: { then: ['fp_character_06 stays'] },
  fp_character_07: { then: ['fp_character_07 stays'] },
  fp_character_08: { then: ['fp_character_08 stays'] },
  fp_character_09: {
    given: (s) => Object.assign(s.fellowship, { corruption: 6, guideId: 'strider' }),
    check: (b, a, card) => {
      expect(card.dice![0]).toMatchObject({ target: 3 });
      expect(card.dice![0]!.dice).toHaveLength(3);
      expect(a.fellowship.corruption - b.fellowship.corruption).toBe(card.dice![0]!.hits);
    },
  },
  fp_character_10: {
    given: (s) => {
      withGollum(s);
      Object.assign(s.fellowship, { corruption: 4, revealed: true });
    },
    answers: ['hide'], then: ['-1 corruption', 'hidden'],
  },
  // Rivendell is 5 steps from Edoras on the shortest way: 4 for Strider and the card, and 1 that the Fellowship has walked.
  fp_character_11: {
    given: (s) => Object.assign(s.fellowship, { corruption: 3, progress: 1, regionId: 'parth_celebrant' }), answers: ['strider', 'legolas', 'done', 'minas_tirith'],
    then: ['-1 corruption', 'gondor active', 'guide gandalf_grey', 'legolas minas_tirith', 'strider minas_tirith'],
  },
  fp_character_12: {
    given: (s) => {
      withGollum(s);
      s.fellowship.corruption = 5;
    },
    then: ['-2 corruption'],
  },
  fp_character_13: {
    given: (s) => {
      setDice(s, { fp: ['event', 'character'], shadow: ['event'] });
      Object.assign(s.fellowship, { corruption: 2, regionId: 'lorien' });
    },
    then: ['-1 corruption'], check: (b) => expect(b.dice.find((d) => d.id === 'fp_1')!.face).toBe('will_of_the_west'),
  },
  fp_character_14: {
    given: (s) => {
      army(s, 'edoras', 'fp', { rohan: [2, 0] }, { companions: ['strider'] });
      s.huntPool = [tileOf('eye', { reveal: true }), tileOf(3), tileOf(1), ...STANDARD_HUNT_TILES.slice(0, 4)];
    },
    then: [], check: (b) => {
      expect(b.huntPool).toHaveLength(6);
      expect(b.huntPool.some((t) => t.id === 't_eye_reveal')).toBe(false);
    },
  },
  // 4 regions from Rivendell, for a Hobbit too, and into a stronghold under siege.
  fp_character_15: {
    given: (s) => {
      siege(s, 'lorien');
      army(s, 'lorien', 'shadow', { sauron: [5, 0] });
      s.fellowship.regionId = 'hollin';
    },
    answers: ['meriadoc', 'done', 'lorien'], then: ['meriadoc lorien'], check: (b) => expect(b.regions.lorien!.besiegedArmy!.companions).toEqual(['meriadoc']),
  },
  fp_character_16: { given: (s) => on(s, 'boromir', 'lorien'), answers: ['boromir', 'edoras'], then: ['boromir edoras'] },
  fp_character_17: {
    given: (s) => {
      on(s, 'legolas', 'dale');
      s.politics.elves.step = 2;
    },
    answers: ['none'], then: ['dwarves 2', 'dwarves active', 'elves 1', 'north 2', 'north active'],
  },
  fp_character_18: {
    given: (s) => {
      army(s, 'osgiliath', 'fp', { gondor: [3, 0] }, { companions: ['boromir'] });
      army(s, 'south_ithilien', 'shadow', { sauron: [4, 0] }, { nazgul: 3, minions: ['witch_king'] });
    },
    answers: ['dol_guldur'],
    check: (b, a, card) => {
      const { dice, hits, target } = card.dice![0]!;
      expect([dice.length, target]).toEqual([3, 5]);
      expect(b.regions.south_ithilien!.army!.nazgul).toBe(0);
      expect(b.minions.witch_king.regionId).toBe('south_ithilien');
      expect(b.reserves.sauron.leader - a.reserves.sauron.leader).toBe(hits);
      expect(b.regions.dol_guldur!.army!.nazgul - a.regions.dol_guldur!.army!.nazgul).toBe(3 - hits);
    },
  },
  fp_character_19: entsStrike,
  fp_character_20: entsStrike,
  fp_character_21: entsStrike,
  fp_character_22: {
    given: (s) => {
      on(s, 'strider', 'edoras');
      on(s, 'gimli', 'edoras');
      army(s, 'pelargir', 'shadow', { southrons: [7, 0] });
      s.regions.pelargir!.control = 'shadow';
      empty(s, 'lossarnach', 'osgiliath');
    },
    answers: ['pelargir', 'gimli', 'done'],
    check: (b, a, card) => {
      const { dice, hits } = card.dice![0]!;
      expect(dice).toEqual([hits]);
      expect(changes(a, b)).toEqual(expect.arrayContaining(['+3 gondor regular pelargir', '-7 southrons regular pelargir', 'gimli pelargir', 'pelargir is fp', 'strider pelargir']));
      const left = Object.values(b.regions).reduce((n, r) => n + (r.army?.units.find((u) => u.nation === 'southrons')?.regular ?? 0), 0);
      expect(left).toBe(Object.values(a.regions).reduce((n, r) => n + (r.army?.units.find((u) => u.nation === 'southrons')?.regular ?? 0), 0) - hits);
    },
  },
  fp_character_23: { given: (s) => on(s, 'boromir', 'pelargir'), then: ['+1 gondor elite pelargir', '+2 cards fp'] },
  fp_character_24: { given: (s) => army(s, 'fords_of_isen', 'fp', { rohan: [2, 0] }, { companions: ['strider'] }), then: ['+1 rohan elite fords_of_isen', '+2 cards fp', '-1 rohan regular fords_of_isen'] },

  // ---- Shadow, Strategy ----
  sh_strategy_01: {
    given: (s) => {
      army(s, 'lorien', 'shadow', { sauron: [5, 0] });
      s.regions.lorien!.control = 'shadow';
    },
    check: (b, a, card) => {
      expect(card.dice!.map((d) => [d.dice.length, d.target])).toEqual([[2, 6], [2, 6], [2, 6]]);
      expect(['rivendell', 'woodland_realm', 'grey_havens'].reduce((n, id) => n + lost(a, b, id), 0)).toBe(card.dice!.reduce((n, d) => n + d.hits, 0));
    },
  },
  sh_strategy_02: {
    given: (s) => {
      atWar(s, 'isengard');
      on(s, 'saruman', 'orthanc');
      siege(s, 'helms_deep');
      army(s, 'helms_deep', 'shadow', { isengard: [5, 0] });
      s.players.shadow.hand.push('sh_strategy_13');
    },
    check: (b) => {
      inBattle(b, 'helms_deep', 'helms_deep');
      expect(b.battle).toMatchObject({ isSiege: true, freeRounds: 2, fpCardId: 'none' });
    },
  },
  sh_strategy_03: {
    given: (s) => {
      siege(s, 'minas_tirith');
      army(s, 'minas_tirith', 'shadow', { sauron: [5, 0] });
    },
    then: ['-1 gondor leader minas_tirith', 'sh_strategy_03 stays'],
    check: (b) => {
      expect(removals(b, 'fp')).toEqual([]);
      setDice(b, { fp: ['muster', 'will_of_the_west'], shadow: ['event'] });
      expect(removals(b, 'fp')[0]!.dieIds).toEqual(['fp_1']);
      b.regions.minas_tirith!.besiegedArmy!.companions.push('aragorn');
      expect(removals(b, 'fp')[0]!.dieIds).toEqual(['fp_0', 'fp_1']);
      expect(actionRemoveTableCard(b, 'fp_0', 'sh_strategy_03').players.shadow.tableCards).toEqual([]);
    },
  },
  sh_strategy_04: {
    given: (s) => {
      atWar(s, 'sauron', 'isengard', 'southrons');
      setDice(s, { fp: ['will_of_the_west', 'event', 'will_of_the_west'], shadow: ['event', 'event'] });
    },
    then: [], check: (b) => expect(b.dice.filter((d) => d.side === 'fp').map((d) => d.used)).toEqual([true, false, true]),
  },
  sh_strategy_05: { then: ['sh_strategy_05 stays'] },
  sh_strategy_06: {
    given: (s) => {
      s.fellowship.regionId = 'edoras';
      s.politics.rohan.step = 2;
    },
    then: ['rohan 3'],
    check: (b) => {
      expect(b.pendingChoice).toMatchObject({ side: 'fp' });
      const given = answerChoice(b, 'edoras:regular');
      expect(changes(b, given)).toEqual(['-1 rohan regular edoras']);
      expect(given.activeSide).toBe('fp');
    },
  },
  sh_strategy_07: {
    given: (s) => army(s, 'dagorlad', 'shadow', { sauron: [3, 0] }), answers: ['dagorlad', 'dol_guldur'],
    then: ['+3 sauron regular dol_guldur', '-3 sauron regular dagorlad'],
  },
  sh_strategy_08: {
    given: (s) => {
      army(s, 'dagorlad', 'shadow', { sauron: [3, 0] });
      army(s, 'mount_gram', 'shadow', { sauron: [1, 0] });
    },
    answers: ['dagorlad', 'morannon', 'mount_gram', 'mount_gundabad'],
    then: ['+1 sauron regular mount_gundabad', '+3 sauron regular morannon', '-1 sauron regular mount_gram', '-3 sauron regular dagorlad'],
  },
  sh_strategy_09: {
    given: (s) => atWar(s, 'sauron', 'isengard', 'southrons'), answers: ['nurn', 'gorgoroth', 'moria', 'hollin', 'done'],
    then: ['+2 sauron regular gorgoroth', '+2 sauron regular hollin', '-2 sauron regular moria', '-2 sauron regular nurn'],
  },
  sh_strategy_10: {
    given: (s) => atWar(s, 'southrons'), answers: ['pelargir'],
    check: (b) => {
      inBattle(b, 'umbar', 'pelargir');
      expect(b.battle!.noWayBack).toBe(true);
    },
  },
  sh_strategy_11: {
    given: (s) => {
      atWar(s, 'isengard');
      army(s, 'south_dunland', 'shadow', { isengard: [3, 0] });
    },
    answers: ['gap_of_rohan', 'south_dunland'], then: ['+5 isengard regular gap_of_rohan', '-3 isengard regular south_dunland'],
  },
  sh_strategy_12: { given: (s) => on(s, 'witch_king', 'minas_morgul'), then: ['+1 sauron elite angmar', '+2 sauron regular angmar', 'witch_king angmar'] },
  sh_strategy_13: { given: (s) => atWar(s, 'isengard'), answers: ['umbar', 'elite'], then: ['+1 isengard elite umbar'] },
  sh_strategy_14: { given: (s) => atWar(s, 'sauron'), answers: ['umbar', 'regular'], then: ['+1 sauron regular umbar'] },
  sh_strategy_15: { given: (s) => atWar(s, 'sauron'), answers: ['moria', 'nurn'], then: ['+1 sauron elite moria', '+1 sauron elite nurn', '-1 sauron regular moria', '-1 sauron regular nurn'] },
  sh_strategy_16: {
    given: (s) => {
      on(s, 'saruman', 'orthanc');
      s.reserves.isengard = { regular: 6, elite: 5, leader: 0 };
    },
    then: ['+2 isengard elite orthanc', '+2 isengard regular north_dunland', '+2 isengard regular south_dunland'],
  },
  sh_strategy_17: { answers: ['umbar', 'near_harad', 'far_harad'], then: ['+2 southrons regular far_harad', '+2 southrons regular near_harad', '+2 southrons regular umbar'] },
  sh_strategy_18: { given: (s) => on(s, 'aragorn', 'minas_tirith'), then: ['+1 nazgul minas_morgul', '+5 sauron regular minas_morgul'] },
  sh_strategy_19: { answers: ['moria', 'elite', 'elite'], then: ['+1 nazgul moria', '+2 sauron elite moria'] },
  sh_strategy_20: { then: ['+3 sauron regular dol_guldur', '+3 sauron regular mount_gundabad'] },
  sh_strategy_21: { given: (s) => atWar(s, 'southrons'), answers: ['khand'], then: ['+5 southrons regular khand'] },
  sh_strategy_22: { then: ['+1 sauron elite trollshaws', '+1 sauron regular angmar', '+1 sauron regular ettenmoors', '+1 sauron regular weather_hills'] },
  sh_strategy_23: { given: (s) => atWar(s, 'sauron', 'isengard', 'southrons'), then: ['+5 sauron regular nurn', '+5 southrons regular gorgoroth'] },
  sh_strategy_24: { given: (s) => atWar(s, 'sauron'), answers: ['moria', 'dol_guldur', 'barad_dur'], then: ['+2 sauron regular barad_dur', '+2 sauron regular dol_guldur', '+2 sauron regular moria'] },

  // ---- Shadow, Character ----
  sh_character_01: { then: ['tile A die'] },
  sh_character_02: { then: ['tile Eye'] },
  sh_character_03: { then: ['tile 3'] },
  sh_character_04: { then: ['tile 1'] },
  sh_character_05: {
    given: (s) => {
      onTheWay(s);
      s.huntPool = [tileOf(2)];
    },
    then: [], check: (b) => expect(b.pendingHunt).toMatchObject({ remainingDamage: 2 }),
  },
  sh_character_06: {
    given: (s) => {
      onTheWay(s);
      s.huntPool = [tileOf(3)];
    },
    then: [], check: (b) => expect(b.pendingHunt).toMatchObject({ remainingDamage: 3, ringOnly: true }),
  },
  sh_character_07: {
    given: (s) => {
      onTheWay(s);
      s.huntPool = [tileOf(3)];
    },
    then: [], check: (b) => expect(b.pendingHunt).toMatchObject({ remainingDamage: 3, companionFirst: true }),
  },
  sh_character_08: {
    given: (s) => {
      onTheWay(s);
      setDice(s, { fp: ['event'], shadow: ['event', 'event'] }, 1);
      s.fellowship.fpDiceInHuntBox = 1;
    },
    answers: ['dol_guldur', 'hollin', 'done'], then: ['+1 nazgul hollin', '-1 nazgul dol_guldur'],
    // One die in the box, and it is easier because the Fellowship has moved before in this round.
    check: (b) => expect(storyOf(b, 'hunt')!.hunt).toMatchObject({ why: 'card', target: 5 }),
  },
  sh_character_09: {
    given: (s) => onTheWay(s),
    check: (b, a, card) => {
      expect(card.dice![0]).toMatchObject({ target: 4 });
      expect(card.dice![0]!.dice).toHaveLength(3);
      expect(b.fellowship.corruption - a.fellowship.corruption).toBe(card.dice![0]!.hits);
    },
  },
  sh_character_10: { given: (s) => onTheWay(s), answers: ['dol_guldur', 'hollin', 'done'], then: ['+1 nazgul hollin', '-1 nazgul dol_guldur', 'found'], check: (b) => expect(b.phase).toBe('fellowship_found') },
  sh_character_11: { given: (s) => onTheWay(s), answers: ['tharbad'], then: ['fellowship tharbad'] },
  sh_character_12: { given: found, then: ['+2 corruption'] },
  sh_character_13: {
    given: found, then: [],
    check: (b) => {
      const who = b.pendingChoice!.memo!.who as 'strider';
      expect(changes(b, answerChoice(b, 'die'))).toContain(`${who} eliminated`);
      expect(answerChoice(b, 'bear').fellowship.corruption).toBeGreaterThan(0);
    },
  },
  sh_character_14: {
    given: (s) => {
      found(s);
      s.huntPool = [tileOf(2)];
    },
    then: [],
    check: (b) => {
      const two = answerChoice(answerChoice(b, 'gimli'), 'strider');
      expect(changes(b, two)).toEqual(['gimli rivendell', 'guide gandalf_grey', 'strider rivendell']);
      expect(two.pendingChoice).toBeNull();
      expect(two.activeSide).toBe('fp');
    },
  },
  sh_character_15: { then: ['sh_character_15 stays'] },
  sh_character_16: { then: ['sh_character_16 stays'] },
  sh_character_17: { then: ['sh_character_17 stays'] },
  sh_character_18: {
    given: (s) => setDice(s, { fp: ['event'], shadow: ['character', 'army', 'event', 'muster'] }), answers: ['2'],
    then: [], check: (b) => expect(b.dice.filter((d) => d.side === 'shadow' && d.inHuntBox)).toHaveLength(2),
  },
  sh_character_19: {
    given: (s) => {
      army(s, 'north_ithilien', 'shadow', { sauron: [2, 0] }, { nazgul: 3 });
      army(s, 'osgiliath', 'fp', { gondor: [6, 0] });
    },
    answers: ['north_ithilien>osgiliath'],
    check: (b, a, card) => {
      expect(card.dice![0]).toMatchObject({ target: 5 });
      expect(card.dice![0]!.dice).toHaveLength(3);
      expect(lost(a, b, 'osgiliath')).toBe(card.dice![0]!.hits);
    },
  },
  sh_character_20: {
    given: (s) => {
      atWar(s, 'sauron');
      siege(s, 'minas_tirith');
      army(s, 'minas_tirith', 'shadow', { sauron: [6, 0] }, { minions: ['witch_king'] });
      s.players.shadow.hand.push('sh_strategy_13');
    },
    check: (b) => {
      inBattle(b, 'minas_tirith', 'minas_tirith');
      expect(b.battle).toMatchObject({ isSiege: true, freeRounds: 2, fpCardId: 'none' });
    },
  },
  sh_character_21: { given: (s) => on(s, 'saruman', 'orthanc'), then: ['sh_character_21 stays'] },
  sh_character_22: { given: (s) => on(s, 'saruman', 'orthanc'), then: ['sh_character_22 stays'] },
  sh_character_23: {
    given: (s) => atWar(s, 'sauron'), answers: ['barad_dur', 'moria', 'done', 'march', 'moria', 'hollin', 'done'],
    then: ['+1 nazgul hollin', '+2 sauron regular hollin', '-1 nazgul barad_dur', '-2 sauron regular moria'],
  },
  sh_character_24: {
    given: (s) => {
      atWar(s, 'sauron');
      army(s, 'minas_morgul', 'shadow', { sauron: [3, 0] }, { minions: ['witch_king'] });
    },
    answers: ['recruit', 'march', 'north_ithilien'], then: ['+2 nazgul north_ithilien', '+3 sauron regular north_ithilien', '-3 sauron regular minas_morgul', 'witch_king north_ithilien'],
  },
};

/** The card in the hand of its side, and an Event die to play it. */
function ready(cardId: string, given?: (s: WotrState) => void): WotrState {
  const { side } = EVENT_CARD_BY_ID[cardId]!;
  const s = board(side, ['event', 'event']);
  for (const p of [s.players.fp, s.players.shadow]) {
    p.hand = [];
    for (const deck of ['strategyDeck', 'characterDeck'] as const) p[deck] = p[deck].filter((id) => id !== cardId);
  }
  s.players[side].hand = [cardId];
  // Gandalf the Grey would draw a card as the guide.
  if (s.fellowship.guideId === 'gandalf_grey') s.fellowship.guideId = 'strider';
  given?.(s);
  return s;
}

describe('What a card says is what happens', () => {
  for (const { id, name, text } of EVENT_CARDS) {
    it(`${name}: ${text}`, () => {
      const { given, answers, then, check } = CASES[id]!;
      const before = ready(id, given);
      expect(getEventCardPlayability(before, id)).toEqual({ playable: true });
      const said = answers ?? answersFor(before, before.dice[id.startsWith('fp') ? 0 : before.dice.findIndex((d) => d.side === 'shadow')]!.id, id);
      const die = before.dice.find((d) => d.side === before.activeSide)!;
      expect(cardQuestion(before, die.id, id, said)).toBeNull();
      const after = actionPlayEventCard(before, die.id, id, said);
      expect(after).not.toBe(before);
      expect(after.players[before.activeSide].hand).not.toContain(id);
      const { hand } = before.players[before.activeSide];
      hand.splice(hand.indexOf(id), 1);
      if (then) expect(changes(before, after), name).toEqual([...then].sort());
      const told = storyOf(after, 'card')!;
      expect(told).toMatchObject({ cardId: id });
      check?.(after, before, told);
      for (const line of told.lines) expect(tell(line, { fp: 'Anna', shadow: 'Max' }, null)).not.toMatch(/undefined|NaN|\{|\[/);
    });
  }

  it('has a rule and a picture for every one of the 96 cards', () => {
    expect(EVENT_CARDS).toHaveLength(96);
    expect(EVENT_CARDS.filter((c) => !hasRule(c.id))).toEqual([]);
    for (const deck of ['fp_strategy', 'fp_character', 'sh_strategy', 'sh_character']) {
      expect(new Set(EVENT_CARDS.filter((c) => c.deck === deck).map((c) => c.spriteIndex)).size).toBe(24);
    }
  });
});

describe('Playing a card', () => {
  it('asks before anything happens, and does nothing until every question has an answer', () => {
    const s = ready('fp_strategy_14');
    const question = cardQuestion(s, 'fp_0', 'fp_strategy_14', [])!;
    expect(question.options.map((o) => o.id)).toEqual(['elite', 'regular']);
    expect(actionPlayEventCard(s, 'fp_0', 'fp_strategy_14')).toBe(s);
    expect(actionPlayEventCard(s, 'fp_0', 'fp_strategy_14', ['leader'])).toBe(s);
    expect(actionPlayEventCard(s, 'fp_0', 'fp_strategy_14', ['elite']).activeSide).toBe('shadow');
  });

  it('needs the die on the card, or an Event die, and says why a card cannot be played', () => {
    const s = ready('fp_strategy_09', (x) => setDice(x, { fp: ['muster', 'character'], shadow: ['event'] }));
    expect(getEventCardPlayability(s, 'fp_strategy_09')).toEqual({ playable: false, reason: 'Gondor must be active.' });
    s.politics.gondor.active = true;
    expect(actionPlayEventCard(s, 'fp_1', 'fp_strategy_09', ['elite'])).toBe(s);
    expect(actionPlayEventCard(s, 'fp_0', 'fp_strategy_09', ['elite'])).not.toBe(s);
  });

  it('brings a new card for one played with an Event die, if Gandalf the Grey guides or the Palantír lies there', () => {
    const s = ready('fp_strategy_14', (x) => { x.fellowship.guideId = 'gandalf_grey'; });
    expect(actionPlayEventCard(s, 'fp_0', 'fp_strategy_14', ['elite']).players.fp.hand).toHaveLength(1);
    const stone = ready('sh_strategy_20', (x) => x.players.shadow.tableCards.push('sh_character_21'));
    expect(cardQuestion(stone, 'shadow_0', 'sh_strategy_20', [])!.options.map((o) => o.id)).toEqual(['strategy', 'character']);
    const drawn = actionPlayEventCard(stone, 'shadow_0', 'sh_strategy_20', ['character']);
    expect(drawn.players.shadow.hand.map((id) => EVENT_CARD_BY_ID[id]!.deck)).toEqual(['sh_character']);
  });

  it('lets the Ents call one more Character card without a die', () => {
    const s = ready('fp_character_19', (x) => {
      inOrthanc(x);
      x.fellowship.corruption = 3;
      x.players.fp.hand.push('fp_character_12');
    });
    const more = actionPlayEventCard(s, 'fp_0', 'fp_character_19');
    expect(more.freeCard).toBe(true);
    expect(more.activeSide).toBe('fp');
    const second = actionPlayEventCard(more, FREE, 'fp_character_12');
    expect(second.fellowship.corruption).toBe(2);
    expect(second.activeSide).toBe('shadow');
    expect(endFreeCard(more).activeSide).toBe('shadow');
  });

  it('kills everybody in Orthanc when the Ents break it, and Saruman alone too', () => {
    const s = ready('fp_character_20', (x) => {
      inOrthanc(x);
      army(x, 'orthanc', 'shadow', { isengard: [1, 0] }, { nazgul: 1, minions: ['saruman'] });
      x.players.fp.hand = ['fp_character_20'];
    });
    const alone = structuredClone(s);
    empty(alone, 'orthanc');
    on(alone, 'saruman', 'orthanc');
    expect(actionPlayEventCard(alone, 'fp_0', 'fp_character_20').minions.saruman.status).toBe('eliminated');
    // Whatever the dice show: he falls with the last unit, and only then.
    const after = actionPlayEventCard(s, 'fp_0', 'fp_character_20');
    expect(after.minions.saruman.status === 'eliminated').toBe(getArmyUnitCount(after.regions.orthanc!.army) === 0);
  });
});
