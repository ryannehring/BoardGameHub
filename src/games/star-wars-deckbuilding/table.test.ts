import { describe, expect, it } from 'vitest';
import { computerStep, takeAiStep } from './ai';
import { CARDS } from './data';
import {
  attackGalaxyCard, attackNeeded, attackOpponent, chooseNextBase, createStarWarsDeckGame, endTurn, forceOpponentDiscard, getOpponent, getPlayer,
  playCard, purchaseGalaxyCard, purchaseOuterRimPilot, resolveDiscardFromHand, rewardPhrase, setStandIn, takeOver,
} from './engine';
import { roomSettings } from './factions';
import { newsFor, nowLine, tell, whyWon } from './tell';
import type { Faction, StarWarsDeckState } from './types';

const mk = (uid: string, defId: string) => ({ uid, defId, damage: 0, attacked: false, abilityUsed: false, bonusAttack: 0 });
const base = (defId: string, damage = 0) => ({ defId, damage, abilityUsed: false, passiveUsedThisTurn: false });
const NONE = { count: 0, attack: 0 };

describe('cards in the row', () => {
  it('takes as much attack to beat a card as the card costs', () => {
    for (const card of CARDS) {
      if (card.targetValue !== undefined) expect([card.id, card.targetValue]).toEqual([card.id, card.cost]);
    }
  });

  it('puts the new card into the gap, so that no other card moves', () => {
    let state = createStarWarsDeckGame({ seed: 5 });
    state.turnPool.resources = 20;
    state.galaxyRow[2] = mk('bought', 'neu-jabba');
    const before = state.galaxyRow.map((c) => c.uid);
    state = purchaseGalaxyCard(state, 'bought');
    expect(state.galaxyRow.map((c) => c.uid).filter((_, i) => i !== 2)).toEqual(before.filter((_, i) => i !== 2));
    expect(state.galaxyRow).toHaveLength(6);
    expect(state.galaxyRow[2]!.uid).not.toBe('bought');

    state.galaxyRow[4] = mk('beaten', 'reb-x-wing');
    getPlayer(state, 'empire').inPlay = [mk('atat', 'emp-at-at')];
    const row = state.galaxyRow.map((c) => c.uid);
    state = attackGalaxyCard(state, 'beaten');
    expect(state.galaxyRow.map((c) => c.uid).filter((_, i) => i !== 4)).toEqual(row.filter((_, i) => i !== 4));
  });

  it('sells the pilot that was tapped only once', () => {
    let state = createStarWarsDeckGame({ seed: 5 });
    state.turnPool.resources = 6;
    const top = state.outerRimPilots.at(-1)!.uid;
    state = purchaseOuterRimPilot(state, top);
    expect(state.outerRimPilots).toHaveLength(9);
    expect(purchaseOuterRimPilot(state, top)).toBe(state);
  });
});

describe('an attack on the base', () => {
  it('uses only as many cards as it takes, and everything when the base survives', () => {
    let state = createStarWarsDeckGame({ seed: 8 });
    getPlayer(state, 'rebel').activeBase = base('base-dantooine', 6); // 2 of 8 left
    getPlayer(state, 'empire').inPlay = [mk('atat', 'emp-at-at'), mk('storm', 'emp-stormtrooper'), mk('tie', 'emp-tie-fighter')];
    expect(attackNeeded(state)).toBe(2);
    state = attackOpponent(state);
    expect(getPlayer(state, 'rebel').destroyedBaseIds).toEqual(['base-dantooine']);
    expect(getPlayer(state, 'empire').inPlay.map((c) => c.attacked)).toEqual([false, true, false]);

    let tough = createStarWarsDeckGame({ seed: 8 });
    getPlayer(tough, 'rebel').activeBase = base('base-yavin4');
    getPlayer(tough, 'empire').inPlay = [mk('atat', 'emp-at-at'), mk('storm', 'emp-stormtrooper')];
    tough = attackOpponent(tough);
    expect(getPlayer(tough, 'rebel').activeBase?.damage).toBe(8);
    expect(getPlayer(tough, 'empire').inPlay.every((c) => c.attacked)).toBe(true);
  });

  it('counts the shield of Hoth', () => {
    let state = createStarWarsDeckGame({ seed: 8 });
    getPlayer(state, 'rebel').activeBase = base('base-hoth', 12); // 2 of 14 left, and the shield stops 2
    getPlayer(state, 'empire').inPlay = [mk('one', 'emp-stormtrooper'), mk('two', 'emp-stormtrooper'), mk('three', 'emp-stormtrooper')];
    expect(attackNeeded(state)).toBe(4);
    state = attackOpponent(state);
    expect(getPlayer(state, 'rebel').activeBase).toBeNull();
    expect(getPlayer(state, 'empire').inPlay.filter((c) => c.attacked)).toHaveLength(2);
  });

  it('is one event with everything the scene needs, also when a base does it', () => {
    const state = createStarWarsDeckGame({ seed: 8, rebelAI: true });
    state.recentEvents = [];
    state.activeFaction = 'rebel';
    getPlayer(state, 'rebel').isAI = false;
    getPlayer(state, 'empire').isAI = true;
    getPlayer(state, 'rebel').activeBase = base('base-yavin4');
    getPlayer(state, 'empire').activeBase = base('base-lothal', 6);
    forceOpponentDiscard(state, 'rebel', 1, false, 'Snowspeeder');
    const hits = state.recentEvents.filter((e) => e.targetBaseDefId);
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({
      kind: 'base-trigger', attackerBaseDefId: 'base-yavin4', targetBaseDefId: 'base-lothal', targetHpBefore: 2, targetHpAfter: 0, targetDestroyed: true, basesLost: 1,
    });
  });

  it('leaves the ships of the one who was on turn ready to look at', () => {
    let state = createStarWarsDeckGame({ seed: 8 });
    getPlayer(state, 'empire').capitalShips = [{ ...mk('sd', 'emp-star-destroyer'), attacked: true }];
    state = endTurn(state);
    expect(getPlayer(state, 'empire').capitalShips[0]!.attacked).toBe(false);
  });
});

describe('a forced discard', () => {
  const spies = (ownScreens: boolean): StarWarsDeckState => {
    const state = createStarWarsDeckGame({ seed: 11, empireName: 'Ida', rebelName: 'Ben', settings: ownScreens ? { ownScreens } : {} });
    getPlayer(state, 'empire').hand.push(mk('spy', 'emp-bomber'), mk('snow', 'reb-snowspeeder'));
    return state;
  };

  it('is asked at once when both have a device of their own', () => {
    let state = playCard(spies(true), 'snow');
    expect(state.prompt).toMatchObject({ type: 'discard-from-hand', faction: 'rebel', count: 1, sourceName: 'Snowspeeder' });
    expect(nowLine(state, 'empire', NONE)).toBe('Ben is choosing a card to discard (Snowspeeder).');
    expect(endTurn(state)).toBe(state);
    state = resolveDiscardFromHand(state, [getPlayer(state, 'rebel').hand[0]!.uid]);
    expect(state.prompt).toBeNull();
    expect(getPlayer(state, 'rebel').hand).toHaveLength(4);
    expect(state.activeFaction).toBe('empire');
  });

  it('waits for the next turn on a shared device, and then names the card', () => {
    let state = playCard(spies(false), 'snow');
    expect(state.prompt).toBeNull();
    state = endTurn(state);
    expect(state.prompt).toMatchObject({ type: 'discard-from-hand', faction: 'rebel', count: 1, reason: 'Snowspeeder: choose 1 card from your hand to discard.' });
  });

  it('does not carry the damage of Yavin 4 over to a new base', () => {
    let state = createStarWarsDeckGame({ seed: 11 });
    state = endTurn(state);
    getPlayer(state, 'rebel').activeBase = base('base-yavin4');
    getPlayer(state, 'empire').activeBase = base('base-lothal', 6);
    getPlayer(state, 'rebel').hand.push(mk('snow', 'reb-snowspeeder'));
    state = playCard(state, 'snow');
    expect(getPlayer(state, 'empire').pendingYavin4FromDiscard).toBe(1);
    getPlayer(state, 'rebel').inPlay.push(mk('luke', 'reb-luke'));
    state = attackOpponent(state);
    expect(getPlayer(state, 'empire').activeBase).toBeNull();
    state = endTurn(state);
    state = chooseNextBase(state, getPlayer(state, 'empire').availableBaseIds[0]!);
    while (state.prompt && state.prompt.type !== 'discard-from-hand') state = computerStep(state);
    state = resolveDiscardFromHand(state, [getPlayer(state, 'empire').hand[0]!.uid]);
    expect(getPlayer(state, 'empire').activeBase?.damage).toBe(0);
  });

  it('asks for a new base when it costs the player on turn the old one', () => {
    let state = createStarWarsDeckGame({ seed: 11 });
    state = endTurn(state);
    getPlayer(state, 'rebel').activeBase = base('base-yavin4');
    getPlayer(state, 'empire').activeBase = base('base-lothal', 6);
    getPlayer(state, 'rebel').hand.push(mk('snow', 'reb-snowspeeder'));
    state = endTurn(playCard(state, 'snow'));
    state = resolveDiscardFromHand(state, [getPlayer(state, 'empire').hand[0]!.uid]);
    expect(getPlayer(state, 'empire').destroyedBaseIds).toEqual(['base-lothal']);
    expect(state.prompt).toMatchObject({ type: 'choose-base', faction: 'empire' });
  });

  it('never asks for more cards than there are', () => {
    let state = createStarWarsDeckGame({ seed: 11, settings: { ownScreens: true } });
    getPlayer(state, 'rebel').hand = [mk('last', 'reb-trooper')];
    getPlayer(state, 'empire').hand.push(mk('snow', 'reb-snowspeeder'));
    forceOpponentDiscard(state, 'empire', 1, false, 'Snowspeeder');
    forceOpponentDiscard(state, 'empire', 1, false, 'Duros Spy');
    state = resolveDiscardFromHand(state, ['last']);
    expect(state.prompt).toBeNull();
  });
});

describe('somebody goes away', () => {
  it('lets the computer play for them, also in the middle of a question, and gives the seat back', () => {
    let state = createStarWarsDeckGame({ seed: 21, empireName: 'Ida', rebelName: 'Ben', settings: { ownScreens: true } });
    getPlayer(state, 'empire').hand.push(mk('snow', 'reb-snowspeeder'));
    state = playCard(state, 'snow');
    state = setStandIn(state, 'rebel', true);
    expect(getPlayer(state, 'rebel')).toMatchObject({ isAI: true, standIn: true, name: 'Ben' });
    expect(state.prompt?.faction).toBe('rebel');
    state = computerStep(state);
    expect(state.prompt).toBeNull();
    state = setStandIn(state, 'rebel', false);
    expect(getPlayer(state, 'rebel').isAI).toBe(false);
    expect(getPlayer(state, 'rebel').standIn).toBeUndefined();
    expect(setStandIn(state, 'rebel', false)).toBe(state);
  });

  it('gives a seat to somebody else, under a name of their own', () => {
    let state = createStarWarsDeckGame({ seed: 21, empireName: 'Ida', rebelName: 'Nora', rebelAI: true });
    state = takeOver(state, 'rebel', 'Ida');
    expect(getPlayer(state, 'rebel')).toMatchObject({ isAI: false, name: 'Ida 2' });
    expect(tell(state.log[0]!.text, state, 'empire')).toBe('Ida 2 took the seat of Nora.');
  });

  it('does not play for a seat that the computer has already', () => {
    const state = createStarWarsDeckGame({ seed: 21, rebelAI: true });
    expect(setStandIn(state, 'rebel', true)).toBe(state);
  });
});

describe('what the players read', () => {
  it('defaults missing room basePool to starter and phrases rewards naturally', () => {
    expect(roomSettings({}).basePool).toBe('starter');
    expect(roomSettings(undefined).basePool).toBe('starter');
    expect(roomSettings({ basePool: 'full' }).basePool).toBe('full');
    expect(rewardPhrase({ exileUpTo: 1 })).toBe('lets you exile 1 card');
    expect(rewardPhrase({ draw: 1 })).toBe('lets you draw 1 card');
    expect(rewardPhrase({ resources: 3, force: 2 })).toBe('gives 3 resources and 2 Force');
  });

  it('says "you" to one and the name to the other', () => {
    let state = createStarWarsDeckGame({ seed: 31, empireName: 'Ida', rebelName: 'Luke' });
    getPlayer(state, 'rebel').activeBase = base('base-dantooine');
    getPlayer(state, 'empire').inPlay = [mk('storm', 'emp-stormtrooper')];
    state = attackOpponent(state);
    const { text } = state.log[0]!;
    expect(tell(text, state, 'empire')).toBe('You hit Luke’s base Dantooine for 2: 6 left (Stormtrooper).');
    expect(tell(text, state, 'rebel')).toBe('Ida hit your base Dantooine for 2: 6 left (Stormtrooper).');
    expect(tell(text, state, null)).toBe('Ida hit Luke’s base Dantooine for 2: 6 left (Stormtrooper).');
    expect(tell('Ida played Luke Skywalker', state, 'rebel')).toBe('Ida played Luke Skywalker');
  });

  it('starts my turn with what hit me, and goes on with what I do', () => {
    let state = createStarWarsDeckGame({ seed: 31, empireName: 'Ida', rebelName: 'Ben' });
    getPlayer(state, 'empire').inPlay = [mk('storm', 'emp-stormtrooper')];
    state = attackOpponent(state);
    state = playCard(state, getPlayer(state, 'empire').hand.find((c) => c.defId === 'emp-shuttle')!.uid);
    expect(newsFor(state, 'rebel')[0]).toBe('Ida played Imperial Shuttle: 1 resource.');
    state = endTurn(state);
    expect(newsFor(state, 'rebel')[0]).toMatch(/^Ida hit your base/);
    expect(new Set(newsFor(state, 'rebel')).size).toBe(newsFor(state, 'rebel').length);
    state = playCard(state, getPlayer(state, 'rebel').hand.find((c) => c.defId === 'reb-shuttle')!.uid);
    expect(newsFor(state, 'rebel')[0]).toBe('You played Alliance Shuttle: 1 resource.');
  });

  it('knows no codes, arrows or left-over tokens in a whole match, and says who won and how', () => {
    for (const seed of [3, 4]) {
      let state = createStarWarsDeckGame({ seed, empireName: 'Ida', rebelName: 'Ben', empireAI: true, rebelAI: true });
      const seen: string[] = [];
      let steps = 0;
      while (!state.winner && steps++ < 4000) {
        const before = state.nextLogId;
        const last = state.nextEventId;
        state = takeAiStep(state);
        for (const reader of ['empire', 'rebel', null] as (Faction | null)[]) {
          seen.push(nowLine(state, reader, NONE));
          for (const e of state.log) if (e.id >= before) seen.push(tell(e.text, state, reader));
          for (const e of state.recentEvents) if (e.id >= last) seen.push(tell(e.title, state, reader), tell(e.detail, state, reader));
        }
      }
      expect(seen.filter((t) => /[{}→↔+💥⚔🎯🏆🪐·]|\bRes\b|\bAtk\b|\bHP\b|\bEOT\b|undefined|NaN|\bnull\b/u.test(t))).toEqual([]);
      const winner = state.winner!;
      expect(whyWon(state, winner)).toMatch(new RegExp(` destroyed .+, ${getOpponent(state, winner).name}’s third base\\.$`));
      expect(whyWon(state, getOpponent(state, winner).faction)).toMatch(/, your third base\.$/);
    }
  });
});
