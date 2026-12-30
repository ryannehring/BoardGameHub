import { describe, expect, it } from 'vitest';
import { TERRAIN_LIST } from './data';
import { toyBattleGuide } from './guide';
import { scenesFrom } from './scenes';
import { latestTurn, latestTurns, outcome, sceneText, turnNow, warning } from './story';
import {
  createToyBattleGame,
  deployTroop,
  drawTwoTroops,
  resolveCastleRetreat,
  resolveJumboDiscard,
  skipPendingToyAction,
  takeAiTurn,
} from './toyBattleEngine';
import type { ToyBattleState, TroopKind } from './types';

/** Castle Field: Ana (Blue) to move against Ben (Red). */
const match = (hand: TroopKind[], board: [0 | 1, TroopKind, string][] = []): ToyBattleState => {
  const state = createToyBattleGame({ terrainId: 'castle', players: [{ name: 'Ana' }, { name: 'Ben' }], startingPlayerIndex: 0, seed: 9 });
  state.players[0].rack = hand.map((kind, i) => ({ id: `a${i}`, kind, ownerIndex: 0 }));
  for (const [ownerIndex, kind, base] of board) state.baseStacks[base].push({ id: `${kind}-${base}`, kind, ownerIndex });
  return state;
};

describe('what the others did', () => {
  it('tells a turn with names, from where the reader sits', () => {
    const start = match(['xb42'], [[1, 'hook', 'b14']]);
    start.players[1].rack = [{ id: 'k', kind: 'kwak', ownerIndex: 1 }];
    const state = deployTroop(start, 'a0', 'b14');
    expect(latestTurn(state, 1)).toEqual(['Ana covered your Hook with XB-42 and shot your Kwak out of your hand.']);
    expect(latestTurn(state, 0)).toEqual(['You covered Ben’s Hook with XB-42 and shot Ben’s Kwak out of Ben’s hand.']);
    expect(latestTurn(state, null)).toEqual(['Ana covered Ben’s Hook with XB-42 and shot Ben’s Kwak out of Ben’s hand.']);
  });

  it('tells every troop that Cap’n brings along, newest first', () => {
    const state = deployTroop(deployTroop(match(['capn', 'skully']), 'a0', 'b14'), 'a1', 'b15');
    expect(latestTurn(state, 1)).toEqual(['Ana also placed Skully and drew 2 troops.', 'Ana placed Cap’n.']);
  });

  it('says who got medals out of somebody else’s move', () => {
    const start = match(['roxy'], [[1, 'hook', 'b3'], [1, 'hook', 'b5'], [1, 'hook', 'b7'], [0, 'star', 'b7'], [0, 'star', 'b14'], [0, 'star', 'b12']]);
    const state = resolveCastleRetreat(deployTroop(start, 'a0', 'b10'), 'b7');
    expect(latestTurn(state, 1)).toEqual(['Ana placed Roxy, won 1 medal and took Star back into their hand. That gives you 1 medal.']);
  });

  it('tells the latest turns, newest first', () => {
    const state = drawTwoTroops(deployTroop(match(['roxy']), 'a0', 'b14'));
    expect(latestTurns(state, 1, 5).map((turn) => turn.text)).toEqual(['You drew 2 troops.', 'Ana placed Roxy.']);
    expect(latestTurns(state, 0, 1).map((turn) => turn.text)).toEqual(['Ben drew 2 troops.']);
  });

  it('never names a troop that was drawn', () => {
    const state = drawTwoTroops(match(['roxy']));
    expect(latestTurn(state, 1)).toEqual(['Ana drew 2 troops.']);
  });

  it('is empty for a match from before there were events', () => {
    const { events: _none, ...old } = drawTwoTroops(match(['roxy']));
    expect(latestTurn(old, 1)).toEqual([]);
  });
});

describe('what a scene says', () => {
  const titles = (state: ToyBattleState, reader: 0 | 1 | null) => scenesFrom(state.events!).map((scene) => sceneText(state, scene, reader));

  it('explains why a troop was covered, and what it brought', () => {
    const start = match(['xb42'], [[0, 'star', 'b14'], [0, 'star', 'b12'], [0, 'star', 'b7'], [1, 'hook', 'b10']]);
    start.players[1].rack = [{ id: 'k', kind: 'kwak', ownerIndex: 1 }];
    const state = deployTroop(start, 'a0', 'b10');
    expect(titles(state, 0)).toMatchObject([
      { title: 'You cover Ben’s Hook', text: '5 beats 4, so the base is yours now. With it you hold every base around 1 medal, and win it. You have 1 of 7 medals now.' },
      { title: 'Your XB-42 shoots Ben’s Kwak', text: 'It was picked at random out of Ben’s hand, and lies with the lost troops now.' },
    ]);
    expect(titles(state, 1)).toMatchObject([
      { title: 'Ana covers your Hook', text: '5 beats 4, so the base is Ana’s now. With it Ana holds every base around 1 medal, and wins it. Ana has 1 of 7 medals now.' },
      { title: 'Ana’s XB-42 shoots your Kwak', text: 'It was picked at random out of your hand, and lies with the lost troops now.' },
    ]);
  });

  it('tells how the match ends', () => {
    const line = ['b14', 'b12', 'b7', 'b3', 'b1'].map((id): [0, TroopKind, string] => [0, 'star', id]);
    const hq = deployTroop(match(['roxy'], line), 'a0', 'hq_r');
    expect(titles(hq, 1)).toMatchObject([{ title: 'Ana’s Roxy walks into your headquarters' }]);
    const empty = match(['roxy']);
    empty.players[1].rack = [];
    empty.players[1].reserve = [];
    expect(titles(drawTwoTroops(empty), 1)).toMatchObject([{ title: 'You can neither draw nor place a troop' }]);
  });
});

describe('what happens now', () => {
  it('says what to do, or what the other one is doing', () => {
    const state = match(['roxy']);
    expect(turnNow(state, 0)).toBe('You go first: place one troop, or draw 2 from your bag.');
    expect(turnNow(state, 0, true)).toBe('Ana, you go first: place one troop, or draw 2 from your bag.');
    expect(turnNow(state, 1)).toBe('Ana goes first: placing a troop or drawing 2. You wait.');
    expect(turnNow(drawTwoTroops(state), 0)).toBe('Ben is placing a troop or drawing 2. You wait.');
    expect(turnNow(drawTwoTroops(state), null)).toBe('Ben is placing a troop or drawing 2.');
  });

  it('fits an empty hand, an empty bag and a locked troop', () => {
    const empty = drawTwoTroops(drawTwoTroops(match([])));
    empty.players[0].rack = [];
    expect(turnNow(empty, 0)).toBe('Your turn: you have no troops. Draw 2 from your bag.');
    const last = drawTwoTroops(drawTwoTroops(match(['roxy'])));
    last.players[0].reserve = [];
    expect(turnNow(last, 0)).toBe('Your turn: place one troop.');
    last.players[0].reserve = last.players[0].rack.splice(1);
    last.players[0].pinnedTileId = last.players[0].rack[0].id;
    expect(turnNow(last, 0)).toBe('Your turn: none of your troops fits right now. Draw 2 from your bag.');
  });

  it('says what an open trick asks for', () => {
    const state = deployTroop(match(['jumbo'], [[1, 'star', 'b12']]), 'a0', 'b14');
    expect(turnNow(state, 0)).toBe('Jumbo: pick a marked enemy beside him to knock it out, or skip.');
    expect(turnNow(state, 1)).toBe('Ana’s Jumbo may knock out one of your troops. You wait.');
    expect(latestTurn(skipPendingToyAction(state), 1)).toEqual(['Ana placed Jumbo and knocked nobody out.']);
    expect(latestTurn(resolveJumboDiscard(state, 'b12'), 1)).toEqual(['Ana placed Jumbo and knocked out your Star.']);
  });

  it('warns about an open way to a headquarters', () => {
    const line = (['b1', 'b3', 'b7', 'b12', 'b14'] as const).map((id): [1, TroopKind, string] => [1, 'skully', id]);
    const state = match(['roxy'], line);
    expect(warning(state, 0)).toBe('Careful: Ben can walk into your headquarters next turn.');
    expect(warning(state, 1)).toBeNull();
    expect(warning(state, null)).toBeNull();
  });

  it('warns that the match ends after this turn', () => {
    const state = match(['roxy']);
    state.players[1] = { ...state.players[1], rack: [], reserve: [] };
    expect(warning(state, 0)).toBe('Ben has no troops left. The match ends after your turn: most medals win, and you win a tie.');
    expect(warning(state, 1)).toBe('You have no troops left. The match ends after Ana’s turn: most medals win, and Ana wins a tie.');
  });
});

describe('the end', () => {
  it('names the winner and the reason for every reader', () => {
    const line = ['b14', 'b12', 'b7', 'b3', 'b1'].map((id): [0, TroopKind, string] => [0, 'star', id]);
    const state = deployTroop(match(['skully'], line), 'a0', 'hq_r');
    expect(outcome(state, 0)).toEqual({ title: 'You win!', reason: 'Your Skully took Ben’s headquarters.' });
    expect(outcome(state, 1)).toEqual({ title: 'Ana wins!', reason: 'Ana’s Skully took your headquarters.' });
    expect(outcome(state, null)).toEqual({ title: 'Ana wins!', reason: 'Ana’s Skully took Ben’s headquarters.' });
    expect(latestTurn(state, 1)).toEqual(['Ana walked into your headquarters with Skully.']);
  });

  it('explains the ending where somebody can neither draw nor place', () => {
    const start = match(['roxy']);
    start.players[1].rack = [];
    start.players[1].reserve = [];
    start.players[0].medals = 2;
    start.players[1].medals = 2;
    const tied = drawTwoTroops(start);
    expect(outcome(tied, 1)).toEqual({
      title: 'Ana wins!',
      reason: 'You can neither draw nor place a troop, so the match ends. You both have 2 medals, and then whoever is stuck loses.',
    });
    start.players[1].medals = 3;
    expect(outcome(drawTwoTroops(start), 1)!.reason).toBe('You can neither draw nor place a troop, so the match ends. You have more medals: 3 to 2.');
    expect(outcome(drawTwoTroops(start), 0)!.reason).toBe('Ben can neither draw nor place a troop, so the match ends. Ben has more medals: 3 to 2.');
  });

  it('falls back to the saved reason of an older match', () => {
    const old = { ...match(['roxy']), winnerIndex: 0 as const, winReason: 'HQ CAPTURED!', events: undefined };
    expect(outcome(old, 0)).toEqual({ title: 'You win!', reason: 'HQ CAPTURED!' });
  });
});

it('tells every step of a computer match in full sentences, on every board', () => {
  const lines = new Set<string>();
  for (const { id } of TERRAIN_LIST) {
    let state = createToyBattleGame({ terrainId: id, players: [{ name: 'Ana', isAi: true }, { name: 'Ben', isAi: true }], seed: 77 });
    while (state.winnerIndex === null) {
      for (const reader of [0, 1, null] as const) for (const line of [turnNow(state, reader), ...latestTurn(state, reader)]) lines.add(line);
      state = takeAiTurn(state);
    }
    lines.add(outcome(state, 0)!.reason);
  }
  const odd = [...lines].filter((line) => !/^\p{Lu}.*\.$/u.test(line) || /undefined|null|enemy (Skully|Cap|Jumbo|Hook|XB|Star|Roxy|Kwak)/.test(line));
  expect(odd).toEqual([]);
});

it('shows the goal of the chosen board on the first card', () => {
  for (const { id, medalGoal, name } of TERRAIN_LIST) {
    const { cards } = toyBattleGuide(id);
    expect(cards.length).toBeLessThanOrEqual(6);
    expect(cards[0].text).toContain(`${medalGoal} medals`);
    expect(cards[0].text).toContain(name);
  }
});
