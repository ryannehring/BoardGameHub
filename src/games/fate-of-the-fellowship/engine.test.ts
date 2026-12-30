import { describe, expect, it } from 'vitest';
import { createSeededRng } from '../../hub/random';
import { chooseAiAction, playComputerStep } from './ai';
import { HERO_PAIRS, LOCATION_IDS, OBJECTIVES, REGION_CARD_TEMPLATES } from './data';
import {
  applyAction,
  canPaySymbols,
  createInitialGame,
  findPayment,
  getActingSeat,
  getCharacterRemainingActions,
  getObjectiveReadiness,
  getThreatRate,
} from './engine';
import { withBoard } from './story';
import type { CharacterId, DifficultyId, FateGameState, ObjectiveId, PlayerCard, ShadowCard, StoryEvent, SymbolType } from './types';

/** A match of computers with the first pairs of heroes. Alone, one player leads two pairs. */
function newGame(players: number, seed = 7777, difficulty: DifficultyId = 'standard'): FateGameState {
  const pairs = players === 1 ? [HERO_PAIRS.slice(0, 2).flatMap((p) => p.heroes)] : HERO_PAIRS.slice(0, players).map((p) => [...p.heroes]);
  return createInitialGame({
    seed, mode: players === 1 ? 'solo' : 'coop', difficulty, playerCount: players,
    seats: pairs.map((characterIds, i) => ({ name: ['Ida', 'Otto', 'Rose', 'Max'][i], isAi: true, characterIds })),
  });
}

const card = (title: string): PlayerCard => {
  const { region, symbols } = REGION_CARD_TEMPLATES.find((c) => c.title === title)!;
  return { uid: title, kind: 'region', region, symbols: [...symbols], title };
};
const event = (eventId: PlayerCard['eventId'], uid = 'event'): PlayerCard => ({ uid, kind: 'event', eventId, symbols: [], title: uid });
const NO_TOKENS = { friendship: 0, valor: 0, cloak: 0, ring: 0 };
const newest = (state: FateGameState): StoryEvent => state.story!.at(-1)!;

/** At the last quest: everything else is done, and Frodo and Sam stand at Mount Doom. */
function atMountDoom(hand: PlayerCard[], tokens: Record<SymbolType, number> = NO_TOKENS): FateGameState {
  const state = newGame(2);
  for (const o of state.objectives) o.completed = !OBJECTIVES[o.id].isFinal;
  state.characters['frodo-sam'].location = 'mount-doom';
  Object.assign(state.players[0], { hand, tokens: { ...tokens } });
  return state;
}

/** The next Shadow cards, with the back that decides what the first one does. */
function shadowTurn(cards: Partial<ShadowCard>[]): FateGameState {
  const state = newGame(2);
  state.phase = 'shadow';
  state.shadowCardsRemainingToDraw = 2;
  const base: ShadowCard = {
    uid: 'x', id: 'x', title: 'Test', region: 'rohan', targetLocation: 'isengard', backBanner: 'march',
    marchCount: 2, spawnCount: 2, moveNazgul: false, eyeMovesHere: false,
  };
  state.shadowDeck = cards.map((c, i) => ({ ...base, uid: `s${i}`, ...c }));
  return state;
}

describe('Setup and turns', () => {
  it('is the same for the same seed', () => {
    const [a, b] = [newGame(2, 1234), newGame(2, 1234)];
    expect(a).toEqual(b);
    expect(a.hope).toBe(11);
    expect(a.objectives).toHaveLength(4);
    expect(a.objectives.at(-1)!.id).toBe('destroy-the-ring');
  });

  it('gives one hero 4 actions and then the other one 1', () => {
    let state = newGame(2);
    const left = () => (['aragorn', 'frodo-sam'] as const).map((id) => getCharacterRemainingActions(state, id));
    expect(left()).toEqual([4, 4]);
    state = applyAction(state, { type: 'MUSTER', characterId: 'aragorn' });
    expect(left()).toEqual([3, 1]);
    state = applyAction(state, { type: 'PREPARE', characterId: 'frodo-sam', chosenSymbol: 'cloak' });
    expect(left()).toEqual([0, 0]);
  });

  it('refuses what is not possible', () => {
    const state = newGame(2);
    expect(applyAction(state, { type: 'ATTACK', characterId: 'aragorn', diceCount: 1 })).toBe(state);
    expect(applyAction(state, { type: 'DRAW_PLAYER_CARDS' })).toBe(state);
    expect(applyAction(state, { type: 'DRAW_NEXT_SHADOW_CARD' })).toBe(state);
  });

  it('refuses event cards played out of turn', () => {
    const state = newGame(2);
    state.players[1].hand.unshift(event('horn-of-the-mark', 'other-horn'));
    expect(applyAction(state, { type: 'PLAY_EVENT', playerIndex: 1, cardUid: 'other-horn' })).toBe(state);
  });

  it('loses when a card must be drawn and none is left', () => {
    const state = newGame(2);
    state.playerDeck = [card('Shire Provisions')];
    const end = applyAction(applyAction(state, { type: 'END_ACTIONS' }), { type: 'DRAW_PLAYER_CARDS' });
    expect(end.status).toBe('lost');
    expect(end.endReason).toBe('Time ran out: there was no card left to draw.');
  });
});

describe('Horn of the Mark', () => {
  const blow = (state: FateGameState) => {
    state.players[0].hand.unshift(event('horn-of-the-mark'));
    return applyAction(state, { type: 'PLAY_EVENT', playerIndex: 0, cardUid: 'event' });
  };

  it('gives 2 more actions before the first one', () => {
    let state = blow(newGame(2));
    expect(getCharacterRemainingActions(state, 'aragorn')).toBe(6);
    state = applyAction(state, { type: 'MUSTER', characterId: 'aragorn' });
    expect(getCharacterRemainingActions(state, 'aragorn')).toBe(5);
    expect(getCharacterRemainingActions(state, 'frodo-sam')).toBe(1);
  });

  it('gives 2 more actions to whoever is acting', () => {
    let state = blow(applyAction(newGame(2), { type: 'MUSTER', characterId: 'aragorn' }));
    expect(getCharacterRemainingActions(state, 'aragorn')).toBe(5);
    state = applyAction(newGame(2), { type: 'MUSTER', characterId: 'aragorn' });
    state = blow(applyAction(state, { type: 'PREPARE', characterId: 'frodo-sam', chosenSymbol: 'ring' }));
    expect(getCharacterRemainingActions(state, 'frodo-sam')).toBe(2);
  });
});

describe('Paying for quests', () => {
  const orders = <T,>(list: T[]): T[][] => (list.length < 2 ? [list] : list.flatMap((x, i) => orders([...list.slice(0, i), ...list.slice(i + 1)]).map((rest) => [x, ...rest])));

  it('finishes the last quest in whatever order the cards lie in the hand', () => {
    const cards = ['Elven Starlight', 'Entmoot Awakening', 'Last Stand of the West'].map(card);
    expect(orders(cards)).toHaveLength(6);
    for (const hand of orders(cards)) {
      const state = atMountDoom(hand);
      expect(getObjectiveReadiness(state, 'frodo-sam', 'destroy-the-ring').canComplete).toBe(true);
      const end = applyAction(state, { type: 'COMPLETE_OBJECTIVE', characterId: 'frodo-sam', objectiveId: 'destroy-the-ring' });
      expect(end.status).toBe('won');
      expect(end.players[0].hand).toEqual([]);
      expect(end.objectives.at(-1)!.doneBy).toEqual({ hero: 'frodo-sam', seat: 0 });
      expect(withBoard(state, newest(end).after).objectives.at(-1)).toMatchObject({ completed: true, doneBy: { hero: 'frodo-sam', seat: 0 } });
    }
  });

  it('takes tokens first and as few cards as possible', () => {
    const state = atMountDoom([card('Elven Starlight'), card('Will of the Ring-bearer'), card('Secret Stair')], { ...NO_TOKENS, cloak: 1 });
    const end = applyAction(state, { type: 'COMPLETE_OBJECTIVE', characterId: 'frodo-sam', objectiveId: 'destroy-the-ring' });
    expect(end.players[0].tokens.cloak).toBe(0);
    expect(end.players[0].hand.map((c) => c.title)).toEqual(['Elven Starlight', 'Secret Stair']);
  });

  it('pays whatever it calls payable, with exactly those cards', () => {
    const rng = createSeededRng(99);
    const int = (n: number) => Math.floor(rng.next() * n);
    const costs = Object.values(OBJECTIVES).map((o) => o.requiredSymbols);
    /** Every way to use every card, without any cleverness. */
    const payable = (hand: PlayerCard[], open: Record<SymbolType, number>): boolean => {
      if (Object.values(open).every((n) => n <= 0)) return true;
      const [first, ...rest] = hand;
      if (!first) return false;
      return payable(rest, open) || [...new Set(first.symbols)].some((sym) => payable(rest, { ...open, [sym]: open[sym] - first.symbols.filter((s) => s === sym).length }));
    };
    let yes = 0;
    const wrong: unknown[] = [];
    for (let i = 0; i < 4000; i += 1) {
      const hand = Array.from({ length: int(8) }, () => card(REGION_CARD_TEMPLATES[int(REGION_CARD_TEMPLATES.length)].title));
      const tokens = { friendship: int(2), valor: int(2), cloak: int(2), ring: int(2) };
      const cost = costs[int(costs.length)];
      const seat = { ...someSeat, hand, tokens };
      const open = Object.fromEntries(Object.entries(tokens).map(([sym, n]) => [sym, Math.max(0, (cost[sym as SymbolType] ?? 0) - n)])) as Record<SymbolType, number>;
      const cards = findPayment(seat, cost);
      const enough = (at: number[]) => payable(at.map((c) => hand[c]), open);
      const right = cards === null
        ? !payable(hand, open)
        // They are enough, and none of them is given away for nothing.
        : new Set(cards).size === cards.length && enough(cards) && !cards.some((at) => enough(cards.filter((c) => c !== at)));
      if (!right || canPaySymbols(seat, cost) !== (cards !== null)) wrong.push({ hand: hand.map((c) => c.symbols), tokens, cost, cards });
      if (cards) yes += 1;
    }
    expect(wrong).toEqual([]);
    expect(yes).toBeGreaterThan(1000);
  });

  const someSeat = newGame(2).players[0];
});

describe('Sharing and coming along', () => {
  it('lets the second hero hand over a card too', () => {
    let state = newGame(2);
    state.characters.eowyn.location = 'the-shire';
    state.characters.gandalf.location = 'edoras';
    state = applyAction(state, { type: 'MUSTER', characterId: 'aragorn' });
    const [gift] = state.players[0].hand;
    const share = { type: 'SHARE_CARD', fromPlayerIndex: 0, toPlayerIndex: 1, cardUid: gift.uid } as const;
    // Aragorn is alone in Bree.
    expect(applyAction(state, { ...share, characterId: 'aragorn' })).toBe(state);
    state = applyAction(state, { ...share, characterId: 'frodo-sam' });
    expect(state.players[1].hand.at(-1)!.uid).toBe(gift.uid);
    expect(getCharacterRemainingActions(state, 'frodo-sam')).toBe(0);
  });

  it('takes Merry and Pippin along only when asked', () => {
    const state = createInitialGame({
      seed: 5, mode: 'coop', difficulty: 'standard', playerCount: 2,
      seats: [{ name: 'Ida', isAi: false, characterIds: ['frodo-sam', 'merry-pippin'] }, { name: 'Otto', isAi: false, characterIds: ['gandalf', 'eowyn'] }],
    });
    const go = { type: 'TRAVEL', characterId: 'frodo-sam', destination: 'bree', bringTroops: 0 } as const;
    expect(applyAction(state, go).characters['merry-pippin'].location).toBe('the-shire');
    expect(applyAction(state, { ...go, bringCompanionId: 'merry-pippin' }).characters['merry-pippin'].location).toBe('bree');
  });
});

describe('Dice', () => {
  const search = (state = newGame(2)): FateGameState => {
    state.characters['frodo-sam'].location = 'bree';
    state.locations.weathertop.shadowTroops = 2;
    state.players[0].tokens.ring = 2;
    return applyAction(state, { type: 'TRAVEL', characterId: 'frodo-sam', destination: 'weathertop', bringTroops: 0 });
  };

  it('asks about a battle and tells how it ended', () => {
    let state = newGame(2);
    state.characters.aragorn.location = 'osgiliath';
    Object.assign(state.locations.osgiliath, { friendlyTroops: 3, shadowTroops: 2 });
    state.players[0].tokens.ring = 1;
    state = applyAction(state, { type: 'ATTACK', characterId: 'aragorn', diceCount: 2 });
    expect(state.pendingPrompt).toMatchObject({ kind: 'battle-mitigate', battle: { diceCount: 2 } });
    state = applyAction(state, { type: 'BATTLE_REROLL', dieIndex: 1 });
    expect(state.pendingPrompt).toMatchObject({ battle: { rolls: [0, 1] } });
    state = applyAction(state, { type: 'BATTLE_CONFIRM' });
    expect(state.pendingPrompt).toBeNull();
    expect(newest(state)).toMatchObject({ kind: 'battle', battle: { locationId: 'osgiliath' } });
  });

  it('searches for Frodo and Sam where there is danger', () => {
    let state = search();
    expect(state.pendingPrompt).toMatchObject({ kind: 'search-mitigate' });
    state = applyAction(state, { type: 'SEARCH_CONFIRM' });
    expect(state.pendingPrompt).toBeNull();
    expect(newest(state)).toMatchObject({ kind: 'search', after: { hope: state.hope } });
  });

  it('refuses a new roll that could change nothing', () => {
    const hidden = applyAction(search(), { type: 'SEARCH_USE_RING' });
    expect(applyAction(hidden, { type: 'SEARCH_REROLL', dieIndex: 0 })).toBe(hidden);
    const start = newGame(2);
    start.ignoreNextSearchDamage = true;
    const coat = search(start);
    expect(applyAction(coat, { type: 'SEARCH_REROLL', dieIndex: 0, useSamAid: true })).toBe(coat);
    expect(newest(applyAction(coat, { type: 'SEARCH_CONFIRM' }))).toMatchObject({ search: { shielded: true, hopeLost: 0 } });
  });
});

describe('What every device is told', () => {
  it('writes down where each Shadow card began and ended, and what it cost', () => {
    // The back of the next card decides: these two march.
    let state = shadowTurn([{ targetLocation: 'isengard' }, { targetLocation: 'weathertop' }, { backBanner: 'march' }]);
    state.locations.isengard.shadowTroops = 2;
    state.locations['fords-of-isen'].shadowTroops = 0;
    state.locations['fords-of-isen'].friendlyTroops = 1;
    state = applyAction(state, { type: 'DRAW_NEXT_SHADOW_CARD' });
    expect(newest(state)).toMatchObject({ kind: 'card', march: true, from: 'isengard', to: 'fords-of-isen', count: 2, lost: 1, after: { shadowLeft: 1 } });
    // The last card also passes the turn, and is told all the same.
    const { id } = newest(state);
    state.locations.weathertop.shadowTroops = 1;
    state.locations.bree.friendlyTroops = 2;
    state = applyAction(state, { type: 'DRAW_NEXT_SHADOW_CARD' });
    expect(state.activePlayerIndex).toBe(1);
    expect(newest(state)).toMatchObject({ id: id + 1, kind: 'card', from: 'weathertop', to: 'bree' });
  });

  it('tells about new enemies, a Nazgûl and the Eye', () => {
    let state = shadowTurn([{ targetLocation: 'moria', region: 'borderlands', moveNazgul: true, eyeMovesHere: true }, { backBanner: 'hunt' }]);
    state = applyAction(state, { type: 'DRAW_NEXT_SHADOW_CARD' });
    expect(newest(state)).toMatchObject({ kind: 'card', march: false, from: 'moria', to: 'moria', count: 2, eye: 'borderlands', nazgul: { from: 'wilderland', to: 'eriador' } });
    expect(state.log[0].text).toContain('The Eye turned to the Misty Mountains.');
  });

  it('tells about a Haven that falls after the card that took it, once', () => {
    let state = shadowTurn([{ targetLocation: 'weathertop' }, {}, {}]);
    state.locations.weathertop.shadowTroops = 1;
    state.locations.bree.friendlyTroops = 0;
    state = applyAction(state, { type: 'DRAW_NEXT_SHADOW_CARD' });
    expect(state.story!.map((e) => e.kind)).toEqual(['card', 'fallen']);
    expect(state.story![0].after.hope).toBe(11);
    expect(newest(state)).toMatchObject({ place: 'bree', after: { hope: 9 } });
    expect(state.fallen).toEqual(['bree']);
    state = applyAction(state, { type: 'DRAW_NEXT_SHADOW_CARD' });
    expect(newest(state).kind).toBe('card');
  });

  it('ends with the reason when Hope is gone', () => {
    let state = shadowTurn([{ targetLocation: 'weathertop' }, {}, {}]);
    state.hope = 2;
    state.locations.weathertop.shadowTroops = 1;
    state.locations.bree.friendlyTroops = 0;
    state = applyAction(state, { type: 'DRAW_NEXT_SHADOW_CARD' });
    expect(state).toMatchObject({ status: 'lost', phase: 'game-over', endReason: 'Hope is gone: Bree fell to the enemy.' });
    expect(newest(state)).toMatchObject({ kind: 'fallen', after: { hope: 0 } });
  });

  it('says what The Skies Darken cost and what is different from now on', () => {
    let state = newGame(2);
    state.threatStep = 1;
    state.playerDeck.unshift({ uid: 'skies', kind: 'skies-darken', symbols: [], title: 'The Skies Darken' }, card('Shire Provisions'));
    state.shadowDeck.push({ ...state.shadowDeck[0], uid: 'last', region: 'eriador', targetLocation: 'bree' });
    state.locations.bree.friendlyTroops = 0;
    state = applyAction(applyAction(state, { type: 'END_ACTIONS' }), { type: 'DRAW_PLAYER_CARDS' });
    expect(state.story).toMatchObject([
      { kind: 'darken', region: 'eriador', place: 'bree', count: 2, found: true, hopeLost: 1, cards: 3, more: true, after: { hope: 10, eye: 'eriador' } },
      { kind: 'fallen', place: 'bree', after: { hope: 8 } },
    ]);
    expect(state.players[0].hand.at(-1)?.uid).toBe('Shire Provisions');
    expect(state.shadowCardsRemainingToDraw).toBe(getThreatRate(state));
  });

  it('shuffles the used Shadow cards first when The Skies Darken finds none left', () => {
    let state = newGame(2);
    state.playerDeck.unshift({ uid: 'skies', kind: 'skies-darken', symbols: [], title: 'The Skies Darken' });
    [state.shadowDeck, state.shadowDiscard] = [[], state.shadowDeck];
    state = applyAction(applyAction(state, { type: 'END_ACTIONS' }), { type: 'DRAW_PLAYER_CARDS' });
    expect(state.shadowDeck).toHaveLength(16);
    expect(state.story![0].kind).toBe('darken');
  });

  it('keeps the map of every moment', () => {
    const board = (s: FateGameState) => ({
      places: LOCATION_IDS.map((id) => ({ ...s.locations[id], friendlyFaction: null })),
      heroes: s.activeCharacterOrder.map((id) => s.characters[id].location),
      nazgul: s.nazgulRegions, eye: s.eyeRegion, hope: s.hope, threat: s.threatStep,
    });
    const start = newGame(3, 31);
    let state = start;
    let told = 0;
    while (state.status === 'playing' && told < 25) {
      const before = state.story?.at(-1)?.id;
      state = playComputerStep(state);
      const last = state.story?.at(-1);
      if (!last || last.id === before) continue;
      told += 1;
      expect(board(withBoard(start, last.after))).toEqual(board(state));
      expect(state.story!.length).toBeLessThanOrEqual(8);
    }
    expect(told).toBe(25);
  });
});

describe('Somebody is away', () => {
  it('lets the computer play until the person is back, also while a question is open', () => {
    let state = newGame(2);
    state.players[0].isAi = false;
    state.characters['frodo-sam'].location = 'bree';
    state.locations.weathertop.shadowTroops = 2;
    state = applyAction(state, { type: 'TRAVEL', characterId: 'frodo-sam', destination: 'weathertop', bringTroops: 0 });
    expect(state.pendingPrompt).not.toBeNull();
    state = applyAction(state, { type: 'STAND_IN', seat: 0, on: true });
    expect(state.players[0]).toMatchObject({ isAi: true, standIn: true });
    expect(getActingSeat(state)).toBe(0);
    expect(applyAction(state, { type: 'STAND_IN', seat: 0, on: true })).toBe(state);
    expect(applyAction(state, { type: 'TAKE_OVER', seat: 0, name: 'Bo' })).toBe(state);
    state = playComputerStep(state);
    state = applyAction(state, { type: 'STAND_IN', seat: 0, on: false });
    expect(state.players[0].isAi).toBe(false);
    expect(state.players[0].standIn).toBeUndefined();
  });

  it('gives a computer seat to a person, with a name of its own', () => {
    const state = newGame(3);
    state.players[0].isAi = false;
    expect(applyAction(state, { type: 'TAKE_OVER', seat: 0, name: 'Bo' })).toBe(state);
    const taken = applyAction(state, { type: 'TAKE_OVER', seat: 1, name: ' Ida ' });
    expect(taken.players[1]).toMatchObject({ name: 'Ida 2', isAi: false });
  });
});

describe('The computer', () => {
  it('uses its other hero when the first one has nothing to do', () => {
    const state = newGame(3);
    // Frodo waits in Fangorn Forest while quests are open, and Aragorn has work in Bree.
    state.characters['frodo-sam'].location = 'fangorn';
    state.primaryCharacterId = 'frodo-sam';
    state.primaryActionsLeft = 3;
    state.players[0].hand = [];
    expect(chooseAiAction(state)).toMatchObject({ characterId: 'aragorn' });
  });

  it('does not waste a roll that cannot hurt', () => {
    const state = newGame(2);
    state.ignoreNextSearchDamage = true;
    state.characters['frodo-sam'].location = 'bree';
    state.locations.weathertop.shadowTroops = 4;
    const rolled = applyAction(state, { type: 'TRAVEL', characterId: 'frodo-sam', destination: 'weathertop', bringTroops: 0 });
    expect(chooseAiAction(rolled)).toEqual({ type: 'SEARCH_CONFIRM' });
  });

  it.each([1, 2, 3, 4])('plays a match with %i seats to its end without standing still', (players) => {
    let state = newGame(players, 2025);
    for (let steps = 0; state.status === 'playing'; steps += 1) {
      const next = playComputerStep(state);
      if (next === state || steps > 1500) throw new Error(`Stands still in phase ${state.phase} after ${steps} steps`);
      state = next;
    }
    expect(state.endReason).toBeTruthy();
  });
});

describe('The pairs of heroes', () => {
  it('has every hero, and Frodo and Sam twice', () => {
    const all = HERO_PAIRS.flatMap((p) => p.heroes as readonly CharacterId[]);
    expect(all.filter((id) => id === 'frodo-sam')).toHaveLength(2);
    expect(new Set(all).size).toBe(13);
    expect((Object.keys(OBJECTIVES) as ObjectiveId[]).length).toBe(9);
  });
});
