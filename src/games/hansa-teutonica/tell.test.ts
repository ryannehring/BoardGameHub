import { describe, expect, it } from 'vitest';
import { playComputerStep } from './ai';
import { PLAYER_COLOR_ORDER, ROUTES, ROUTE_BY_ID } from './data';
import { applyAction, createInitialState, getActingPlayerId } from './engine';
import { mapShape, pushFrame } from './map';
import { actionButtons, askText, claimPreview, claimWarning, endNear, finalRows, markerReason, newsFor, nowText, sceneText, tieText } from './tell';
import type { HansaAction, HansaState } from './types';

const table = (n: 3 | 4 | 5, ai = false): HansaState => createInitialState({
  playerCount: n, seed: 5, seats: ['Ann', 'Ben', 'Cleo', 'Dan', 'Eve'].slice(0, n).map((name, i) => ({ name, ai, colorId: PLAYER_COLOR_ORDER[i] })),
});
const played = (state: HansaState): HansaState => {
  let st = state;
  for (let moves = 0; st.phase === 'playing' && moves < 2500; moves++) st = playComputerStep(st);
  return st;
};
const all = (state: HansaState, ...actions: HansaAction[]): HansaState => actions.reduce(applyAction, state);
const says = (state: HansaState, meId: string | null, more = {}) => {
  const me = state.players.find((p) => p.id === meId);
  return nowText({ state, meId, mine: me !== undefined && !me.ai && state.phase === 'playing' && getActingPlayerId(state) === meId, ...more });
};
const fill = (st: HansaState, routeId: string, playerId = 'p1') => {
  st.routeSpaces[routeId] = Array.from({ length: ROUTE_BY_ID[routeId].spaces }, () => ({ ownerId: playerId, pieceType: 'trader' }));
};
const place = (playerId: string, routeId: string, slotIndex: number): HansaAction => ({ type: 'place-tradesman', playerId, routeId, slotIndex, pieceType: 'trader' });
const push = (playerId: string, routeId: string, slotIndex: number): HansaAction => ({ type: 'displace-tradesman', playerId, routeId, slotIndex, myPieceType: 'trader', paymentTraders: 1, paymentMerchants: 0 });

describe('The words of Hansa Teutonica', () => {
  it.each([3, 4, 5] as const)('counts the final score thing by thing for %i players', (n) => {
    const st = played(table(n, true));
    expect(st.phase).toBe('game-over');
    const rows = finalRows(st);
    for (const { playerId, totalVp } of st.finalScores!) expect(rows.reduce((sum, row) => sum + row.points[playerId], 0)).toBe(totalVp);
    if (new Set(st.finalScores!.map((s) => s.totalVp)).size === n) expect(tieText(st)).toBeUndefined();
  });

  it('tells who won, and only after the count', () => {
    const end = played(table(3, true));
    const st = { ...end, finalScores: end.finalScores!.map((s) => ({ ...s, totalVp: { p1: 40, p2: 45, p3: 45 }[s.playerId]! })), winnerIds: ['p2', 'p3'] };
    expect(says(st, 'p2')).toBe(`${end.endReason} Now the points are counted.`);
    expect(says(st, 'p2', { counted: true })).toBe('You and Cleo won with 45 points.');
    expect(says(st, 'p1', { counted: true })).toBe('Ben and Cleo won with 45 points, you have 40.');
    expect(says(st, null, { counted: true })).toBe('Ben and Cleo won with 45 points.');
    expect(tieText(st)).toBeUndefined();
    const players = st.players.map((p) => ({ ...p, desk: { ...p.desk, actions: p.id === 'p2' ? 1 : 3 } }));
    expect(tieText({ ...st, players, winnerIds: ['p2'] })).toMatch(/fewer steps in “Actions”/);
  });

  it('says what a player can do now', () => {
    let st = table(3);
    expect(says(st, 'p1')).toBe('Your turn: 2 actions left. Tap a house to put a cube there.');
    expect(says(st, 'p3')).toBe('Ann’s turn: 2 actions left.');
    expect(says(st, null)).toBe('You are watching. Ann’s turn: 2 actions left.');
    expect(says(st, 'p1', { shared: true })).toBe('Ann: 2 actions left. Tap a house to put a cube there.');
    st = all(st, place('p1', 'kampen-osnabruck', 0), place('p1', 'kampen-osnabruck', 1));
    expect(says(st, 'p1')).toBe('Your turn: no actions left. End your turn.');
    expect(says(st, 'p2')).toBe('Ann’s turn: no actions left. You are next.');
    st = { ...st, actionsRemaining: 1 };
    expect(says(st, 'p1')).toBe('Your turn: 1 action left. Claim Kampen–Osnabrück!');
    const empty = { ...table(3), players: table(3).players.map((p) => ({ ...p, supplyTraders: 0, supplyMerchants: 0 })) };
    expect(says(empty, 'p1')).toBe('Your turn: 2 actions left. Tap Income to get 3 pieces.');
    expect(actionButtons(empty, empty.players[0]).map((b) => [b.id, Boolean(b.off)])).toEqual([['place', true], ['push', true], ['move', true], ['income', false], ['claim', true], ['end', false]]);
  });

  it('leads through being pushed out, on both sides', () => {
    let st = all(table(3), place('p1', 'kampen-osnabruck', 0), { type: 'end-turn', playerId: 'p1' });
    expect(askText(st, { kind: 'house', routeId: 'kampen-osnabruck', slotIndex: 0 }, 'trader', 'p2')).toMatchObject({ title: 'Push Ann’s cube off?', yes: 'Push out' });
    st = applyAction(st, push('p2', 'kampen-osnabruck', 0));
    expect(says(st, 'p1')).toBe('Put your cube on a glowing road, then one more for free.');
    expect(says(st, 'p2')).toBe('Ann is placing the pushed cube. Then you go on.');
    st = applyAction(st, { type: 'resolve-displace-relocate', playerId: 'p1', routeId: 'emden-osnabruck', slotIndex: 0 });
    expect(says(st, 'p1')).toBe('Put your free cube on a glowing road.');
    expect(says(st, 'p2')).toBe('Ann is placing a free cube. Then you go on.');
    st = applyAction(st, { type: 'decline-free-pieces', playerId: 'p1' });
    expect(says(st, 'p2')).toBe('Your turn: 1 action left. Tap a house to put a cube there.');
    const pushed = { kind: 'displaced', actorPlayerId: 'p2', targetPlayerId: 'p1', routeId: 'kampen-osnabruck', pushed: 'trader', free: 1, id: 1, logId: 1 } as const;
    expect(sceneText(pushed, st, 'p1')).toMatchObject({ title: 'Ben pushed your cube off Kampen–Osnabrück', lines: ['You put it on a road nearby, and one more piece for free.'] });
    expect(sceneText(pushed, st, 'p2')).toMatchObject({ title: 'You pushed Ann’s cube off Kampen–Osnabrück', lines: ['Ann puts it on a road nearby, and one more piece for free.'] });
  });

  it('tells before a claim what it brings, and why it brings nothing', () => {
    let st = table(3);
    fill(st, 'warburg-gottingen');
    expect(claimPreview(st, 'p1', 'warburg-gottingen', 'p1')).toMatchObject({ choices: ['an office in Göttingen', 'a step in the skill “Actions”'], points: null });
    st.cityOffices.gottingen[0] = { ownerId: 'p2', pieceType: 'trader' };
    const later = claimPreview(st, 'p1', 'warburg-gottingen', 'p1');
    expect(later.points).toBe('Ben gets 1 point.');
    expect(later.reasons.map((r) => r.city)).toEqual(['Warburg', 'Göttingen']);
    st = applyAction(st, { type: 'claim-route', playerId: 'p1', routeId: 'warburg-gottingen' });
    expect(says(st, 'p1')).toBe('Warburg–Göttingen is yours. Choose what it brings.');
    expect(says(st, 'p2')).toBe('Ann is choosing what Warburg–Göttingen brings.');
    st = applyAction(st, { type: 'resolve-claim-route', playerId: 'p1', choice: { kind: 'upgrade', track: 'actions', cityId: 'gottingen' } });
    expect(sceneText(st.lastCutscene!, st, 'p1')).toMatchObject({ title: 'You claimed Warburg–Göttingen', lines: ['“Actions” is better: now 3 every turn.', 'Ben got 1 point for ruling Göttingen.'] });
  });

  it('asks before a claim that brings little, or that ends the game', () => {
    const st = table(3);
    const warning = (youId: string | null = 'p1') => claimWarning(st, 'p1', 'warburg-gottingen', youId);
    fill(st, 'warburg-gottingen');
    expect(warning()).toBeNull();
    st.players[0].desk.actions = 5;
    st.cityOffices.gottingen[0] = { ownerId: 'p2', pieceType: 'trader' };
    expect(warning()).toMatchObject({ title: 'This road brings you nothing yet', yes: 'Claim anyway', text: 'Ben gets 1 point. All your pieces on Warburg–Göttingen go back to your stock.' });
    st.cityOffices.gottingen[0] = { ownerId: 'p1', pieceType: 'trader' };
    expect(warning()?.title).toBe('Only 1 point for you');
    st.players[0].vp = 19;
    expect(warning()).toMatchObject({ title: 'This claim ends the game', yes: 'Claim', text: 'You get 1 point. You have 20 points then, and the game ends. It brings no office and no skill.' });
    expect(warning(null)?.text).toMatch(/^Ann gets 1 point\. Ann has 20 points then/);
    st.players[0].desk.actions = 0;
    expect(warning()?.text).toMatch(/First you choose what the road brings\.$/);
    st.players[0].vp = 0;
    expect(warning()).toBeNull();
    st.routeBonusMarkers['warburg-gottingen'] = { id: 'm', kind: 'develop', gold: false, used: false };
    st.bonusStack = [];
    expect(warning()?.text).toMatch(/^You take the marker “.+”\. You get 1 point\. No new marker is left after this one, so the game ends\./);
  });

  it('says why a new marker has to be placed', () => {
    let st = table(3);
    const road = ROUTES.find((r) => st.routeBonusMarkers[r.id])!;
    fill(st, road.id);
    st = all(st, { type: 'claim-route', playerId: 'p1', routeId: road.id }, { type: 'resolve-claim-route', playerId: 'p1', choice: { kind: 'none' } });
    expect(markerReason(st)).toBeNull();
    st = applyAction(st, { type: 'end-turn', playerId: 'p1' });
    expect(says(st, 'p1')).toMatch(/^Put the new marker “.+” on a glowing road\.$/);
    expect(markerReason(st)).toBe('You took a marker, so a new one comes. Then your turn ends.');
    expect(says(st, 'p2')).toBe('Ann is placing a new marker. You are next.');
  });

  it('warns when the end is near, once for each sign', () => {
    const st = table(3);
    expect(endNear(st, 'p1')).toBeNull();
    st.players[0].vp = 17;
    expect(endNear(st, 'p1')).toEqual({ id: 'p1', text: 'You have 17 points. With 20, the game ends.' });
    st.players[0].vp = 18;
    expect(endNear(st, 'p2')).toEqual({ id: 'p1', text: 'Ann has 18 points. With 20, the game ends.' });
    expect(endNear({ ...st, completedCitiesCount: 9 }, 'p2')?.id).toBe('cities,p1');
  });

  it('normalizes trailing punctuation on older endReason strings', () => {
    const end = played(table(3, true));
    expect(says({ ...end, endReason: 'Bonus Marker stack exhausted' }, 'p2')).toBe('Bonus Marker stack exhausted. Now the points are counted.');
    expect(says({ ...end, endReason: 'Ended!' }, 'p2')).toBe('Ended! Now the points are counted.');
    expect(says({ ...end, endReason: null }, 'p2')).toBe('The game is over. Now the points are counted.');
  });

  it('includes Coellen failure reasons when Coellen–Warburg offers no legal reward', () => {
    const st = table(3);
    fill(st, 'coellen-warburg');
    st.cityOffices.warburg = st.cityOffices.warburg.map(() => ({ ownerId: 'p2', pieceType: 'trader' }));
    st.cityOffices.coellen = st.cityOffices.coellen.map(() => ({ ownerId: 'p2', pieceType: 'trader' }));
    const noDisc = claimPreview(st, 'p1', 'coellen-warburg', 'p1');
    expect(noDisc.reasons).toContainEqual({ city: 'Coellen', label: 'Coellen disc', text: 'You need a disc on this road.' });
    st.routeSpaces['coellen-warburg'][0] = { ownerId: 'p1', pieceType: 'merchant' };
    st.coellenSlots[0].occupantPlayerId = 'p2';
    const noColor = claimPreview(st, 'p1', 'coellen-warburg', 'p1');
    expect(noColor.reasons).toContainEqual({ city: 'Coellen', label: 'Coellen disc', text: 'You need the color orange, pink or black. Improve “Office colors” in Stade.' });
    for (const slot of st.coellenSlots) slot.occupantPlayerId = 'p2';
    expect(claimPreview(st, 'p1', 'coellen-warburg', 'p1').reasons).toContainEqual({ city: 'Coellen', label: 'Coellen disc', text: 'All Coellen disc spaces are taken.' });
  });

  it('tells what has happened since the last turn, excluding own current-turn moves', () => {
    let st = all(table(3), place('p1', 'kampen-osnabruck', 0));
    expect(newsFor(st, 'p1', 'p1')).toEqual([expect.stringMatching(/^The game begins/)]);
    st = all(st, { type: 'end-turn', playerId: 'p1' }, push('p2', 'kampen-osnabruck', 0));
    expect(newsFor(st, 'p1', 'p1')).toEqual(['Ben pushed your cube off Kampen–Osnabrück.']);
    st = all(st, { type: 'resolve-displace-relocate', playerId: 'p1', routeId: 'emden-osnabruck', slotIndex: 0 });
    expect(newsFor(st, 'p1', 'p1')).toEqual(['You put the pushed cube on Emden–Osnabrück.', 'Ben pushed your cube off Kampen–Osnabrück.']);
  });

  it('tells somebody who was away what the computer has done for them', () => {
    let st = all(table(3), place('p1', 'kampen-osnabruck', 0), { type: 'stand-in', playerId: 'p1', on: true });
    expect(says(st, 'p1')).toBe('The computer plays for you: 1 action left.');
    while (st.activePlayerIndex === 0) st = playComputerStep(st);
    const seenByBen = newsFor(st, 'p2', 'p2');
    expect(seenByBen[0]).toMatch(/^The computer \(for Ann\) /);
    // Ben claims a road at a city that Ann rules: the computer has not done anything for that.
    st.cityOffices.gottingen[0] = { ownerId: 'p1', pieceType: 'trader' };
    fill(st, 'warburg-gottingen', 'p2');
    st = all(st, { type: 'claim-route', playerId: 'p2', routeId: 'warburg-gottingen' }, { type: 'stand-in', playerId: 'p1', on: false });
    const news = newsFor(st, 'p1', 'p1');
    expect(news[0]).toBe('You came back to the table.');
    expect(news).toContain('You got 1 point for ruling Göttingen.');
    expect(news).toContain('You went away. The computer took over.');
    expect(news.some((line) => line.startsWith('The computer (for you) '))).toBe(true);
    expect(news).not.toContain('You put a cube on Kampen–Osnabrück.');
  });
});

describe('The map of a phone', () => {
  it('shows the road that a piece was pushed off, and most of the roads where it can go', () => {
    const shape = mapShape('tight-3');
    const near = pushFrame(shape, 'kampen-osnabruck', ['emden-osnabruck', 'osnabruck-bremen']);
    expect(near.width).toBeLessThan(800);
    const far = pushFrame(shape, 'kampen-osnabruck', ['magdeburg-stendal', 'quedlinburg-halle']);
    for (const id of ['magdeburg-stendal', 'quedlinburg-halle']) for (const { x, y } of shape.roads[id].houses) expect(x > far.x && x < far.x + far.width && y > far.y && y < far.y + far.height).toBe(true);
  });
});
