import { describe, expect, it } from 'vitest';
import { runSingleAiStep } from './ai';
import { applyAction, createMagicalAthleteGame, getPlayerTotalPoints, getRacer } from './engine';
import { careful, hitsFor, latestNews, momentOf, monsterLine, movingLine, newsFor, nextUp, powersNow, raceRows, sayTo, statusOf, tieText, toGo, toYou, turnLine, walkFor } from './tell';
import { makeRacingSandbox, plain, preRoll, racer, rig } from './testRace';
import type { SpotlightRoll } from './RollSpotlight';
import type { MagicalAthleteState } from './types';

const NAMES = ['Rose', 'Ben', 'Moxie'];
const newGame = (seed: number, isAi = true) =>
  createMagicalAthleteGame({ players: NAMES.map((name, i) => ({ id: `p_${i + 1}`, name, isAi })), seed, preserveOrder: true });

/** Every position of a tournament that computer players play against each other. */
function* tournament(seed: number): Generator<MagicalAthleteState> {
  let s = newGame(seed);
  while (s.phase !== 'game_over') {
    yield s;
    s = s.phase === 'race_summary' ? applyAction(s, { type: 'START_NEXT_RACE' }) : runSingleAiStep(s)!;
  }
  yield s;
}

describe('speaking to the player a text is about', () => {
  it('says "your" and "you" instead of the name, with the right verb', () => {
    expect(toYou('Rose’s Blimp slipped on Ben’s Banana and tripped.', 'Rose')).toBe('Your Blimp slipped on Ben’s Banana and tripped.');
    expect(toYou('Ben’s Blimp runs past Rose’s Coach and trips it.', 'Rose')).toBe('Ben’s Blimp runs past your Coach and trips it.');
    expect(toYou('Rose goes first in the next race: the racer that was last.', 'Rose')).toBe('You go first in the next race: the racer that was last.');
    expect(toYou('🥇 Rose’s Blimp wins race 1: 3 points!', 'Rose')).toBe('🥇 Your Blimp wins race 1: 3 points!');
    expect(toYou('Ben took Gunk from Rose. Rose runs Switcharoo now.', 'Rose')).toBe('Ben took Gunk from you. You run Switcharoo now.');
    expect(toYou('Race 1 on Mild Mile: Rose’s Penguin and Ben’s Gunk.', 'Rose')).toBe('Race 1 on Mild Mile: your Penguin and Ben’s Gunk.');
  });

  it('leaves other players, racers and words alone', () => {
    expect(toYou('Rose 2 goes first.', 'Rose')).toBe('Rose 2 goes first.');
    expect(toYou('Roseanne’s Blimp moved.', 'Rose')).toBe('Roseanne’s Blimp moved.');
    expect(toYou('Ben’s Coach is last.', 'Coach')).toBe('Ben’s Coach is last.');
    expect(toYou('It has the power of Alchemist: May turn a 1 or a 2 into a 4.', 'May')).toBe('It has the power of Alchemist: May turn a 1 or a 2 into a 4.');
    expect(toYou('Draft order: Max → Fizzwick → Rose (snakes back).', 'Max')).toBe('Draft order: You → Fizzwick → Rose (snakes back).');
    expect(toYou('Draft order: May → Rose (snakes back).', 'May')).toBe('Draft order: You → Rose (snakes back).');
    expect(toYou('New racers! Order: Rose → Fizzwick (snakes back).', 'Rose')).toBe('New racers! Order: You → Fizzwick (snakes back).');
    expect(toYou('A (b) goes first.', 'A (b)')).toBe('You go first.');
    expect(toYou('Rose goes first.', undefined)).toBe('Rose goes first.');
  });
});

describe('the line that says what happens now', () => {
  it('has a true sentence for every question of the game, for whoever decides and for everybody who waits', () => {
    const seen = new Set<string>();
    // Together, these matches have every kind of question.
    for (const seed of [35, 46, 68, 41, 40, 1, 5]) {
      for (const s of tournament(seed)) {
        const top = s.promptQueue[0];
        const kind = !top ? s.phase : top.kind === 'reaction_choice' ? top.reactionKind : top.kind;
        if (seen.has(kind)) continue;
        seen.add(kind);
        // The same position with people instead of computer players.
        const people = { ...s, players: s.players.map((p) => ({ ...p, isAi: false })) };
        for (const viewer of ['p_1', 'p_2', 'p_3', null]) {
          const { mine, text } = turnLine(people, viewer);
          expect(text, kind).toMatch(/^[\p{Lu}“⟨].*[.?…]$/u);
          expect(text, kind).not.toMatch(/undefined|null|NaN|_|\(AI\)|Somebody|their racer/);
          if (top) expect(mine, `${kind} ${viewer}`).toBe(viewer === top.actorPlayerId);
          if (viewer === null && s.phase !== 'game_over') expect(text).toMatch(/^You are watching\. /);
          if (viewer) expect(text, kind).not.toMatch(new RegExp(`\\b${people.players.find((p) => p.id === viewer)!.name}(?! \\d)\\b`));
        }
      }
    }
    expect([...seen].sort()).toEqual([
      'cheatah_guess', 'cheatah_secret', 'copy_cat_pick', 'critic_interrupt', 'draft', 'duelist', 'egg_pick', 'game_over', 'hose_spray',
      'magical_athlete_target', 'mastermind_pick', 'nemesis', 'post_roll', 'pre_roll', 'race_select', 'race_summary', 'racer_order',
      'soulmate_pick', 'suckerfish', 'swap_meet_pick', 'switcharoo', 'twin_pick', 'understudy_pick',
    ]);
  }, 60000);

  it('tells who drafts, who is next, and what the marked racer needs', () => {
    const s = newGame(7, false);
    expect(turnLine(s, 'p_1')).toEqual({ mine: true, text: 'Your turn: choose a racer.' });
    expect(turnLine(s, 'p_1', { picked: 'gunk' }).text).toBe('Take Gunk, or tap another one.');
    expect(turnLine(s, 'p_2')).toEqual({ mine: false, text: 'Rose is choosing. You are next.' });
    expect(turnLine(s, 'p_3').text).toBe('Rose is choosing.');
    const bots = { ...s, players: s.players.map((p) => ({ ...p, isAi: p.id === 'p_1' })) };
    expect(turnLine(bots, 'p_3').text).toBe('Rose (computer) is choosing.');
  });

  it('names the racer to send, and then who is still choosing', () => {
    let s: MagicalAthleteState = { ...newGame(7, false), phase: 'race_select' };
    s = { ...s, players: s.players.map((p, i) => ({ ...p, handRacerIds: i === 0 ? ['gunk', 'legs'] : ['coach', 'hare'] })) };
    expect(turnLine(s, 'p_1').text).toBe('Choose one of your racers for race 1, in secret.');
    s = applyAction(s, { type: 'TOGGLE_SELECT_RACER', playerId: 'p_1', racerId: 'legs' });
    expect(turnLine(s, 'p_1').text).toBe('Tap “Race with Legs”, or choose another one.');
    s = applyAction(s, { type: 'LOCK_RACE_SELECTION', playerId: 'p_1', racerIds: ['legs'] });
    expect(turnLine(s, 'p_1')).toEqual({ mine: false, text: 'You race with Legs. Still choosing: Ben and Moxie.' });
    expect(turnLine(s, null, { tv: true }).text).toBe('Everybody chooses a racer in secret on their phone. Still choosing: Ben and Moxie.');
    // The last racer left needs no choice.
    s = { ...s, raceNumber: 4, players: s.players.map((p) => ({ ...p, selectionLocked: false, selectedRacerIds: [], handRacerIds: ['hare'] })) };
    expect(turnLine(s, 'p_2').text).toBe('Tap “Race with Hare”.');
  });

  it('says why a power is gone, and who comes next', () => {
    const s = makeRacingSandbox([racer('a', 'legs', 'p_1', 9), racer('n', 'null_racer', 'p_2', 2), racer('c', 'coach', 'p_3', 0)]);
    s.promptQueue = [preRoll('p_1', 'a')];
    expect(turnLine(s, 'p_1').text).toBe('Your turn: roll the die for Legs. ⟨NULL⟩ is behind you, so its power is off.');
    expect(turnLine(s, 'p_2').text).toBe('P1 rolls for Legs. You are next.');
    expect(powersNow(s, getRacer(s, 'a')!).off).toBe(true);
    s.turn!.skipperNextInstanceId = 'c';
    expect(nextUp(s)?.instanceId).toBe('c');
    // Nobody knows who is next while the Curse Wands skip racers.
    s.activeTwists = ['curse_wands'];
    expect(nextUp(s)).toBeUndefined();
  });
});

describe('the line while something moves', () => {
  const card: SpotlightRoll = {
    key: '1', value: 5, rollerName: 'Blimp', label: 'Rolled 5', sum: null, tone: 'normal', racerId: 'blimp', isWeremouth: false, ownerId: 'p_1', ownerName: 'P1', ownerColor: null,
  };
  /** P1's Legs has walked past P2's Banana, and has slipped. */
  const table = () => {
    const s = makeRacingSandbox([racer('a', 'legs', 'p_1', 2), racer('b', 'banana', 'p_2', 4), plain('c', 'p_3', 0)]);
    s.promptQueue = [preRoll('p_1', 'a')];
    s.activeRacers[0].fixedDieRoll = 6;
    const since = s.log[s.log.length - 1].id;
    return { since, after: applyAction(s, { type: 'ROLL_MAIN_MOVE', playerId: 'p_1' }) };
  };

  it('does not give the number away while the die rolls, and then says what it means', () => {
    const { since, after } = table();
    const line = (over: Partial<SpotlightRoll>, tumbling: boolean, viewer: string | null = 'p_1') =>
      movingLine(after, { roll: { ...card, ...over }, tumbling, since, movers: [] }, viewer);
    expect(line({}, true)).toBe('You roll for Blimp…');
    expect(line({}, true, 'p_2')).toBe('P1 rolls for Blimp…');
    expect(line({}, false)).toBe('Your Blimp rolled a 5.');
    expect(line({ label: 'Rerolled 2' }, false, 'p_2')).toBe('P1’s Blimp rolled a 2 this time.');
    expect(line({ sum: '5 + 3 (Blimp) = 8 spaces' }, false)).toBe('Your Blimp: 5 + 3 (Blimp) = 8 spaces');
  });

  it('says why a racer walks when nobody has rolled', () => {
    const { since, after } = table();
    expect(movingLine(after, { roll: null, tumbling: false, since, movers: ['a'] }, 'p_2')).toContain('P1’s Legs');
    expect(movingLine(after, { roll: null, tumbling: false, since: 999, movers: ['a'] }, 'p_2')).toBe('The racers are moving…');
  });

  it('tells the news since the last tap, newest first, without your own rolls', () => {
    const { since, after } = table();
    const news = newsFor(after, 'p_1', since);
    expect(news.join(' ')).toContain('slipped');
    expect(news.join(' ')).not.toContain('Your Legs rolled');
    expect(newsFor(after, 'p_2', since).join(' ')).toContain('P1’s Legs rolled');
    expect(latestNews(after, 'p_1')).toBe(news[0]);
    // Own draft picks and secret selections are also skipped, while race-start info stays.
    const d0 = newGame(7, false);
    const beforePick = d0.log[d0.log.length - 1].id;
    const d1 = applyAction(d0, { type: 'DRAFT_PICK', playerId: d0.draftOrder[0], racerId: d0.draftPool[0] });
    expect(newsFor(d1, d0.draftOrder[0], beforePick)).toEqual([]);
    expect(newsFor(d1, d0.players.find((p) => p.id !== d0.draftOrder[0])!.id, beforePick)).toHaveLength(1);
  });

  it('follows the monster that has escaped', () => {
    const s = makeRacingSandbox([plain('a', 'p_1', 9), plain('b', 'p_2', 9)], 'twisty_twirl');
    s.weremouthSpace = 0;
    s.promptQueue = [preRoll('p_1', 'a')];
    expect(monsterLine(s)).toBe('The racers are moving…');
    expect(monsterLine(applyAction(s, { type: 'ROLL_MAIN_MOVE', playerId: 'p_1' }))).toMatch(/^The escaped W\.E\.R\.E\.M\.O\.U\.T\.H\. rolls a \d and moves to space \d\.$/);
  });

  it('counts the way that is left, in both directions', () => {
    const s = makeRacingSandbox([plain('a', 'p_1', 24), plain('b', 'p_2', 30, { finishedPlace: 1 })]);
    expect(toGo(s, getRacer(s, 'a')!)).toBe('6 to go');
    expect(toGo(s, getRacer(s, 'b')!)).toBeNull();
    expect(toGo({ ...s, raceDirection: -1 }, getRacer(s, 'a')!)).toBe('24 to go');
  });
});

describe('what a choice leads to', () => {
  it('works out the walk before it is chosen, with everything that changes the roll', () => {
    const s = makeRacingSandbox([racer('a', 'legs', 'p_1', 3), racer('g', 'gunk', 'p_2', 8)]);
    s.promptQueue = [{ ...preRoll('p_1', 'a'), canLegs: true } as typeof s.promptQueue[0]];
    expect(walkFor(s, { type: 'USE_LEGS', playerId: 'p_1' })).toMatchObject({ total: 4, text: '5 − 1 (Gunk) = 4 spaces' });
    expect(getRacer(s, 'a')!.space).toBe(3);
  });

  it('warns before a 6 that hurts', () => {
    const rolledSix = (racerId: 'icarus' | 'sisyphus' | 'coach') => {
      const s = makeRacingSandbox([racer('a', racerId, 'p_1', 3), racer('d', 'dicemonger', 'p_2', 9)]);
      rig(s, 6);
      s.promptQueue = [preRoll('p_1', 'a')];
      return applyAction(s, { type: 'ROLL_MAIN_MOVE', playerId: 'p_1' });
    };
    const keep = { type: 'CONFIRM_MAIN_MOVE', playerId: 'p_1' } as const;
    const said = (s: MagicalAthleteState) => [turnLine(s, 'p_1').text, careful(s, keep, walkFor(s, keep))];
    expect(said(rolledSix('icarus'))).toEqual(['You rolled a 6: keep it, or roll again.', 'Careful: with a 6 it is out of the race!']);
    expect(said(rolledSix('sisyphus'))).toEqual(['You rolled a 6: keep it, or roll again.', 'Careful: a 6 sends it back to the start!']);
    expect(said(rolledSix('coach'))).toEqual(['You rolled a 6: walk, or roll again.', undefined]);
    expect(said({ ...rolledSix('coach'), activeTwists: ['scrying_pool'] })[1]).toBe('Careful: by the Scrying Pool, 6 or more is out!');
  });

  it('keeps the card a secret that a Mush would turn over', () => {
    const s = makeRacingSandbox([racer('a', 'mush', 'p_1', 3), plain('b', 'p_2', 8)]);
    s.turn!.rawRollDice = [2];
    s.promptQueue = [{
      kind: 'post_roll', actorPlayerId: 'p_1', racerInstanceId: 'a', roll: 2, rerollsLeft: 0, dicemongerAvailable: true, canAlchemist: false,
      canRocketDouble: false, canShowOff: false, showOffRunningTotal: 0, showOffLastRoll: 0, criticOptions: [], criticUsed: false, canConfirm: true, predictedGenius: null,
    }];
    expect(walkFor(s, { type: 'CONFIRM_MAIN_MOVE', playerId: 'p_1' })).toBeNull();
  });
});

describe('what a racer can do right now', () => {
  it('shows the power it has instead of its own, and where it is', () => {
    const s = makeRacingSandbox([
      racer('e', 'egg', 'p_1', 0, { replacedOwnPower: true, copiedPowerIds: ['legs'] }),
      racer('c', 'copy_cat', 'p_2', 4, { tripped: true }),
      racer('l', 'lackey', 'p_3', 9),
    ]);
    expect(powersNow(s, getRacer(s, 'e')!).powers.map((p) => p.from)).toEqual(['Legs']);
    expect(powersNow(s, getRacer(s, 'c')!).powers.map((p) => p.from)).toEqual([null, 'Lackey']);
    expect(['e', 'c', 'l'].map((id) => statusOf(s, getRacer(s, id)!))).toEqual(['Start', 'Space 4, tripped', 'Space 9']);
  });
});

describe('the result', () => {
  it('adds up to the points of the game, race by race', () => {
    for (const seed of [4, 9]) {
      let s = newGame(seed);
      for (const next of tournament(seed)) s = next;
      const rows = raceRows(s, 'p_1');
      expect(rows.map((r) => r.label)).toEqual(['Race 1', 'Race 2', 'Race 3', 'Race 4']);
      for (const p of s.players) expect(rows.reduce((n, r) => n + r.points[p.id], 0), `${p.name}, seed ${seed}`).toBe(getPlayerTotalPoints(p));
    }
    // Bonus chips appear in the race note; missing bronzeDeltaByPlayer does not throw.
    const s = newGame(1, false);
    s.players[0].trophies = [{ race: 1, place: 1, points: 3 }];
    s.raceSummaries = [
      {
        raceNumber: 1, trackId: 'mild_mile', firstPlaceInstanceId: 'r1', firstPlaceRacerId: 'legs', firstPlaceOwnerId: 'p_1', firstPoints: 3,
        secondPlaceInstanceId: null, secondPlaceRacerId: null, secondPlaceOwnerId: null, secondPoints: 0,
        bronzeDeltaByPlayer: { p_1: 2, p_2: 1 }, cancelledBySpoilsportId: null, note: '',
      },
      {
        raceNumber: 2, trackId: 'wild_wilds', firstPlaceInstanceId: null, firstPlaceRacerId: null, firstPlaceOwnerId: null, firstPoints: 0,
        secondPlaceInstanceId: null, secondPlaceRacerId: null, secondPlaceOwnerId: null, secondPoints: 0,
        bronzeDeltaByPlayer: undefined as unknown as Record<string, number>, cancelledBySpoilsportId: null, note: '',
      },
    ];
    const r = raceRows(s, 'p_1');
    expect(r[0].note).toBe('Your Legs won (bonus: you +2, Ben +1)');
    expect(r[1].points.p_1).toBe(0);
  });

  it('says why somebody won with as many points as another player', () => {
    const s = newGame(1, false);
    const trophies = (...points: [1 | 2, number][]) => points.map(([place, n], i) => ({ race: i + 1, place, points: n }));
    s.players[0].trophies = trophies([1, 4], [1, 4]);
    s.players[1].trophies = trophies([1, 5], [2, 3]);
    s.winnerIds = ['p_1'];
    expect(tieText(s, 'p_1')).toBe('Ben has 8 as well, but you have more gold trophies: 2 to 1');
    expect(tieText(s, 'p_2')).toBe('You have 8 as well, but Rose has more gold trophies: 2 to 1');
    s.players[0].trophies = trophies([1, 5], [2, 3]);
    s.players[1].trophies = trophies([1, 4], [2, 2], [2, 2]);
    expect(tieText(s, null)).toBe('Ben has 8 as well, but Rose has the bigger trophy: 5 points to 4');
    s.players[1].trophies = [];
    expect(tieText(s, null)).toBeUndefined();
  });

  it('announces new cards, every race and the first racer at home', () => {
    const s = newGame(1, false);
    expect(momentOf(s, 'p_1')).toBeNull();
    expect(momentOf({ ...s, draftWave: 2 }, 'p_1')).toMatchObject({ title: 'New racers!', text: 'Everybody takes two more.' });
    expect(momentOf({ ...s, phase: 'race_select', raceNumber: 4 }, 'p_1')).toMatchObject({ id: 'race-4', title: 'The last race!' });
    const race = makeRacingSandbox([racer('a', 'legs', 'p_1', 30, { finishedPlace: 1 }), plain('b', 'p_2', 4), plain('c', 'p_3', 4)]);
    race.firstPlaceId = 'a';
    expect(momentOf(race, 'p_1')).toMatchObject({ title: 'Your Legs is home!' });
    expect(momentOf(race, 'p_2')).toMatchObject({ title: 'P1’s Legs is home!' });
  });
});

describe('what hit me', () => {
  it('is told to the player it happened to, in this race, since the last tap', () => {
    const s = makeRacingSandbox([plain('a', 'p_1', 2), racer('b', 'banana', 'p_2', 4), plain('c', 'p_3', 0)]);
    s.promptQueue = [preRoll('p_1', 'a')];
    s.activeRacers[0].fixedDieRoll = 6;
    const before = s.log[s.log.length - 1].id;
    const after = applyAction(s, { type: 'ROLL_MAIN_MOVE', playerId: 'p_1' });
    expect(hitsFor(after, 'p_1', before)).toEqual([expect.stringMatching(/^Your Gunk slipped on P2’s Banana.*only stands up/)]);
    expect(hitsFor(after, 'p_2', before)).toEqual([]);
    expect(hitsFor(after, 'p_1', after.log[after.log.length - 1].id)).toEqual([]);
    expect(hitsFor({ ...after, raceNumber: 2 }, 'p_1', before)).toEqual([]);
    const roll = after.log.find((e) => e.id > before)!;
    expect([sayTo(after, roll, 'p_1'), sayTo(after, roll, 'p_2')]).toEqual(['Your Gunk rolled a 6!', 'P1’s Gunk rolled a 6!']);
  });
});
