import { describe, expect, it } from 'vitest';
import type { LobbyMember } from '../../hub/lanSync';
import { EVENT_CARD_BY_ID, EVENT_CARDS } from './cardsData';
import { COMBAT } from './combatCards';
import { army, atWar, board, on, setDice, tileOf } from './testBoard';
import { battleTitle, battleWords, doing, huntWords, lastPlaces, lineOf, newsSince, nextWish, outcome, roundWords, say, sidesOf, tension, travels } from './story';
import { faceWords } from './usePlay';
import { actionAttack, actionMoveArmy, actionMoveFellowship, actionPlayEventCard, chooseDefence, getArmyUnitCount, setStandIn, storyOf, submitCombatCard } from './wotrEngine';

const member = (clientId: string, side?: 'fp' | 'shadow', sideAt?: string): LobbyMember => ({
  clientId, name: clientId, spiritId: null, boardId: null, fighterIds: [], ready: true,
  meta: side ? { side, ...(sideAt ? { sideAt } : {}) } : {},
});

describe('Waiting room sides', () => {
  it('assigns join order without wishes and honors the newest wish when both pick the same side', () => {
    const a = { member: member('a') };
    const b = { member: member('b') };
    expect(sidesOf([a, b])).toEqual([a, b]);

    const aShadow = { member: member('a', 'shadow', '1') };
    const bNone = { member: member('b') };
    expect(sidesOf([aShadow, bNone])).toEqual([bNone, aShadow]);

    const aFp = { member: member('a', 'fp', '2') };
    const bFpLater = { member: member('b', 'fp', '3') };
    expect(sidesOf([aFp, bFpLater])).toEqual([bFpLater, aFp]);
    expect(nextWish([aFp.member, bFpLater.member])).toBe('4');
  });
});

describe('Plain-language story lines', () => {
  it('uses "you" for the reader and names for everyone else across battles and hunts', () => {
    const s = board('shadow', ['army'], ['event'], 7);
    s.players.fp.name = 'Max';
    s.players.shadow.name = 'Rose';
    atWar(s, 'sauron', 'gondor');
    army(s, 'south_ithilien', 'shadow', { sauron: [4, 0] });
    army(s, 'osgiliath', 'fp', { gondor: [1, 0] });

    const opened = actionAttack(s, 'shadow_0', 'south_ithilien', 'osgiliath');
    const battle = storyOf(opened, 'battle')!.battle;
    expect(battleTitle(opened, battle, 'shadow')).toBe('You attack Osgiliath');
    expect(battleTitle(opened, battle, 'fp')).toBe('Rose attacks Osgiliath');
    expect(doing(opened)).toBe('Rose can use a card in this battle.');

    const half = submitCombatCard(opened, 'shadow', 'none');
    const done = submitCombatCard(half, 'fp', 'none');
    const finished = storyOf(done, 'battle')!.battle;
    const round = finished.rounds[0]!;
    expect(roundWords(done, finished, round, 'shadow')[0]).toMatch(/^You score /);
    expect(roundWords(done, finished, round, 'fp')[0]).toMatch(/^Rose score/);
    expect(battleWords(done, finished, 'fp').text).toMatch(/Rose lost .* You lost /);
    expect(lineOf(done, storyOf(done, 'battle')!, 'shadow')).toContain('You');
  });

  it('describes siege defense, hunts, tensions, outcomes, and news since last turn', () => {
    const s = board('shadow', ['army'], ['event'], 11);
    s.players.fp.name = 'Max';
    s.players.shadow.name = 'Rose';
    atWar(s, 'sauron', 'gondor');
    army(s, 'osgiliath', 'shadow', { sauron: [5, 0] });
    army(s, 'minas_tirith', 'fp', { gondor: [3, 0] });
    const siegeBattle = actionAttack(s, 'shadow_0', 'osgiliath', 'minas_tirith');
    expect(doing(siegeBattle)).toBe('Max decides: fight in the open, or behind the walls.');
    const behindWalls = chooseDefence(siegeBattle, 'walls');
    expect(storyOf(behindWalls, 'battle')!.battle.outcome).toBe('walls');

    expect(huntWords({
      tile: tileOf(2), dice: [6], rerolls: [], target: 6, hits: 1, damage: 2, why: 'move', over: true, revealed: true, foundIn: 'hollin',
      borne: [{ by: 'ring', takes: 2 }],
    })).toMatchObject({ title: 'The Hunt does 2 damage' });

    const close = board('fp', ['character']);
    close.players.fp.name = 'Max';
    close.players.shadow.name = 'Rose';
    close.fellowship.mordorStep = 4;
    expect(tension(close, 'fp')).toBe('One more step, and you win!');
    close.fellowship.mordorStep = null;
    close.fellowship.corruption = 11;
    expect(tension(close, 'fp')).toBe('1 more Corruption, and Rose wins!');
    close.winner = 'shadow';
    close.winReason = '12 Corruption.';
    expect(outcome(close, 'shadow')).toEqual({ title: 'You win!', reason: '12 Corruption.' });
    expect(newsSince(close, 'fp').length).toBeGreaterThan(0);

    const card = EVENT_CARDS[0]!;
    expect(faceWords(card.side, card.eventIcon)).toContain('or ');
  });

  it('tracks who moved where for gliding pieces and highlights the newest place touched by the other side', () => {
    const before = board('shadow', ['army'], ['event'], 13);
    atWar(before, 'sauron');
    army(before, 'south_ithilien', 'shadow', { sauron: [4, 0] });
    on(before, 'strider', 'rivendell');
    const after = actionMoveArmy(before, 'shadow_0', 'south_ithilien', 'north_ithilien', true);
    const moved = travels(before, after);
    expect(moved.some((t) => t.from === 'south_ithilien' && t.to === 'north_ithilien' && t.side === 'shadow' && t.units === 3)).toBe(true);
    expect(lastPlaces(after, 'fp')).toEqual({ at: ['south_ithilien', 'north_ithilien'], side: 'shadow' });
    expect(lastPlaces(after, 'shadow')).toBeNull();
  });

  it('keeps hunt record details intact when a search hits', () => {
    for (let seed = 1; seed < 50; seed++) {
      const s = board('fp', ['character'], ['event'], seed);
      setDice(s, { fp: ['character'], shadow: ['event'] }, 5);
      s.huntPool = [tileOf(1), tileOf(2)];
      const next = actionMoveFellowship(s, 'fp_0');
      const h = storyOf(next, 'hunt')?.hunt;
      if (h?.hits) {
        expect(lineOf(next, storyOf(next, 'hunt')!, 'fp')).toContain('The Hunt does 1 damage.');
        return;
      }
    }
    throw new Error('no hit seed found');
  });

  it('uses 2nd-person wording for stand-in return logs and distinguishes combat card texts', () => {
    const s = board('shadow', ['army'], ['event'], 19);
    s.players.fp.name = 'Max';
    s.players.shadow.name = 'Rose';
    const away = setStandIn(s, 'shadow', true);
    expect(say(away, away.log[0]!.text, 'shadow')).toBe('The computer plays for you now.');
    const back = setStandIn(away, 'shadow', false);
    expect(say(back, back.log[0]!.text, 'shadow')).toBe('You are back.');
    expect(say(back, back.log[0]!.text, 'fp')).toBe('Rose is back.');

    expect(EVENT_CARD_BY_ID.fp_character_18!.text).toContain('in or next to');
    expect(EVENT_CARD_BY_ID.fp_character_06!.text).not.toContain('use the card up to');
    expect(EVENT_CARD_BY_ID.fp_character_07!.text).not.toContain('use the card up to');
    expect(COMBAT.devilry_of_orthanc.text).toContain('Isengard');
    expect(COMBAT.devilry_of_orthanc.text).toContain('stronghold');
    expect(COMBAT.cruel_as_death.text).toContain('leadership of 2');
    expect(COMBAT.nameless_wood.text).toContain('Rohan, Fangorn or Orthanc');
  });

  it('does not double-count Words of Power with Anduril, Mighty Attack, or White Rider', () => {
    const s = board('shadow', ['army', 'event'], ['event'], 1);
    atWar(s, 'sauron', 'gondor');
    army(s, 'south_ithilien', 'shadow', { sauron: [5, 0] }, { nazgul: 2 });
    army(s, 'osgiliath', 'fp', { gondor: [3, 0] }, { leaders: { gondor: 2 }, companions: ['aragorn'] });
    s.players.shadow.hand = ['sh_character_23']; // words_of_power
    s.players.fp.hand = ['fp_character_09']; // anduril

    const opened = actionAttack(s, 'shadow_0', 'south_ithilien', 'osgiliath');
    const wopOnly = submitCombatCard(submitCombatCard(opened, 'shadow', 'sh_character_23', 'aragorn'), 'fp', 'none');
    const wopAnduril = submitCombatCard(submitCombatCard(opened, 'shadow', 'sh_character_23', 'aragorn'), 'fp', 'fp_character_09');
    const rOnly = storyOf(wopOnly, 'battle')!.battle.rounds[0]!;
    const rBoth = storyOf(wopAnduril, 'battle')!.battle.rounds[0]!;
    expect(rBoth.defenderRerolls.length).toBe(rOnly.defenderRerolls.length);
    expect(rBoth.notes.some((n) => n.includes('Andúril'))).toBe(false);

    const wopMighty = submitCombatCard(submitCombatCard(
      (() => { const m = structuredClone(opened); m.players.fp.hand = ['fp_character_06']; return m; })(),
      'shadow', 'sh_character_23', 'aragorn',
    ), 'fp', 'fp_character_06');
    const rMighty = storyOf(wopMighty, 'battle')!.battle.rounds[0]!;
    expect(rMighty.defenderRerolls.length).toBe(rOnly.defenderRerolls.length);
    expect(rMighty.notes.some((n) => n.includes('Mighty Attack'))).toBe(false);

    const w = board('shadow', ['army'], ['event'], 3);
    atWar(w, 'sauron', 'gondor');
    army(w, 'south_ithilien', 'shadow', { sauron: [5, 0] }, { nazgul: 2 });
    army(w, 'osgiliath', 'fp', { gondor: [3, 0] }, { leaders: { gondor: 2 }, companions: ['gandalf_white'] });
    w.players.shadow.hand = ['sh_character_23'];
    const wOpened = actionAttack(w, 'shadow_0', 'south_ithilien', 'osgiliath');
    expect(wOpened.battle!.whiteRider).toBe(true);
    // White Rider already cancels Nazgûl leadership, so Words of Power is blocked by combatProblem.
    expect(submitCombatCard(wOpened, 'shadow', 'sh_character_23', 'gandalf_white').battle!.shadowCardId).toBeNull();
    const wDone = submitCombatCard(submitCombatCard(wOpened, 'shadow', 'none'), 'fp', 'none');
    const rWhite = storyOf(wDone, 'battle')!.battle.rounds[0]!;
    expect(rWhite.defenderRerolls.length).toBe(Math.min(2, rWhite.defenderDice.filter((d) => d < rWhite.defenderTarget).length));
  });

  it('caps Rage of the Dunlendings to stacking room of 10 and logs singular/plural accurately', () => {
    const s = board('shadow', ['muster'], ['event'], 5);
    atWar(s, 'isengard');
    s.reserves.isengard = { regular: 6, elite: 0, leader: 0 };
    army(s, 'gap_of_rohan', 'shadow', { isengard: [6, 0] });
    army(s, 'north_dunland', 'shadow', { isengard: [3, 0] });
    army(s, 'south_dunland', 'shadow', { isengard: [3, 0] });
    s.players.shadow.hand = ['sh_strategy_11'];

    const after = actionPlayEventCard(s, 'shadow_0', 'sh_strategy_11', ['gap_of_rohan', 'both']);
    expect(getArmyUnitCount(after.regions.gap_of_rohan!.army)).toBe(10);
    expect(getArmyUnitCount(after.regions.north_dunland!.army)).toBe(1);
    expect(getArmyUnitCount(after.regions.south_dunland!.army)).toBe(3);
    expect(after.reserves.isengard.regular).toBe(4);
    expect(after.log[0]!.text).toContain('2 units from North Dunland join them.');
    expect(after.log[0]!.text).not.toContain('South Dunland');

    // Singular "1 unit ... joins them."
    const s2 = board('shadow', ['muster'], ['event'], 6);
    atWar(s2, 'isengard');
    s2.reserves.isengard = { regular: 6, elite: 0, leader: 0 };
    army(s2, 'gap_of_rohan', 'shadow', { isengard: [7, 0] });
    army(s2, 'north_dunland', 'shadow', { isengard: [2, 0] });
    s2.players.shadow.hand = ['sh_strategy_11'];
    const after2 = actionPlayEventCard(s2, 'shadow_0', 'sh_strategy_11', ['gap_of_rohan', 'north_dunland']);
    expect(getArmyUnitCount(after2.regions.gap_of_rohan!.army)).toBe(10);
    expect(after2.log[0]!.text).toContain('1 unit from North Dunland joins them.');
  });
});
