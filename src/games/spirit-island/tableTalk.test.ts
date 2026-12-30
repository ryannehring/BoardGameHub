import { describe, expect, it } from 'vitest';
import { beginUsePower, chooseGrowthOption, placePresenceOnLand } from './engine/gameEngine';
import { ALL_POWERS } from './engine/powers';
import { SPIRITS } from './engine/spirits';
import { testGame, testUnit } from './engine/testPlay';
import type { GameState } from './engine/types';
import { blightCosts, finishWarning, firstTimeTip, guideLine, hasToAct, heldUpBy, innateText, isWasted, stepDone, stepNow } from './tableTalk';

/** Ana and Ben in the Fast phase, each with this many Fast cards in play. */
function fastPhase(ana: number, ben: number): GameState {
  const game = testGame(['lightning', 'river']);
  const fast = Object.values(ALL_POWERS).filter(power => power.speed === 'fast' && power.deck === 'minor').map(power => power.id);
  [ana, ben].forEach((n, i) => Object.assign(game.players[i], { name: ['Ana', 'Ben'][i], played: fast.slice(i * 5, i * 5 + n) }));
  return { ...game, phase: 'fast_powers', pending: null };
}
const seat = (game: GameState, i: number) => ({ seat: game.players[i].id, shared: false });

describe('table talk', () => {
  it('warns before somebody ends the phase for a friend who still has powers', () => {
    const game = fastPhase(0, 2);
    const [ana, ben] = game.players;
    expect(finishWarning(game, ana.id)).toBe('Ben still has 2 powers to use. This ends the phase for everybody.');
    expect(finishWarning(game, ben.id)).toBe('You still have 2 powers to use. This ends the phase for everybody.');
    expect(finishWarning(fastPhase(0, 0), ana.id)).toBeNull();
    expect(guideLine(game, seat(game, 0))).toEqual({ title: 'You are done', text: 'Ben still has 2 powers to use.' });
    expect(hasToAct(game, ana.id)).toBe(false);
    expect(hasToAct(game, ben.id)).toBe(true);
  });

  it('names the player on a device that several people share', () => {
    const game: GameState = { ...fastPhase(0, 0), phase: 'spirit_phase' };
    expect(guideLine(game, { ...seat(game, 0), shared: true }).title).toBe('Ana: choose how to grow');
    expect(guideLine(game, seat(game, 0)).title).toBe('Choose how to grow');
  });

  it('counts the Presence of one growth, so that the second question does not look like the first', () => {
    const game = testGame(['river']);
    const [ida] = game.players;
    const asked = chooseGrowthOption(game, ida.id, 'river_g2');
    if (asked.pending?.type !== 'place_presence') throw new Error('Branching Tributaries adds Presence');
    expect(guideLine(asked, seat(asked, 0)).title).toBe('Add 1 Presence (1 of 2)');
    expect(guideLine(placePresenceOnLand(asked, asked.pending.validLandIds[0]), seat(asked, 0)).title).toBe('Add 1 Presence (2 of 2)');
    expect(guideLine(chooseGrowthOption(game, ida.id, 'river_g3'), seat(asked, 0)).title).not.toContain(' of ');
  });

  it('knows whose phone holds everybody up', () => {
    const game = fastPhase(1, 1);
    const [ana, ben] = game.players;
    expect(heldUpBy(game, new Set([ben.id]))).toBeNull();
    expect(heldUpBy(game, new Set([ana.id, ben.id]))).toBe(ana.id);
    game.pending = { type: 'place_presence', playerId: ben.id, range: 1, selectedTrack: 'energy', validLandIds: ['A-1'] };
    expect(heldUpBy(game, new Set([ben.id]))).toBe(ben.id);
    expect(guideLine(game, seat(game, 0)).title).toBe('Ben is adding Presence');
    expect(guideLine(game, { seat: null, shared: false })).toEqual({ title: 'Ben is adding Presence', text: '' });
    // A choice of the whole table never waits for one person.
    game.pending = { type: 'blight_cascade', sourceLandId: 'A-1', validLandIds: ['A-2'], remainingQueue: [] };
    expect(heldUpBy(game, new Set([ana.id, ben.id]))).toBeNull();
  });

  it('says what an innate power does with the elements at hand', () => {
    const [river, earth] = testGame(['river', 'earth']).players;
    const says = (player: typeof river, elements: typeof river.bonusElements) => innateText({ ...player, bonusElements: elements }, SPIRITS[player.spiritId].innate);
    expect(says(river, {})).toBe('');
    expect(says(river, { sun: 1, water: 2 })).toBe('Push 1 Explorer or Town.');
    expect(says(river, { sun: 2, water: 3 })).toBe('2 Damage. Push up to 3 Explorers/Towns.');
    // This "Instead" makes no sense without the line it changes.
    expect(says(earth, { sun: 9, earth: 9, plant: 9 })).toMatch(/^Once this turn.* Instead, the Energy cost limit is 6\.$/);
  });

  it('warns about a land that costs more than the Blight itself', () => {
    const game = testGame(['lightning', 'river']);
    const [ana, ben] = game.players;
    Object.assign(ana, { name: 'Ana' });
    Object.assign(ben, { name: 'Ben' });
    const land = game.lands['A-3'];
    Object.assign(land, { blight: 0, presence: {} });
    expect(blightCosts(game, land.id, ana.id)).toBeNull();
    land.presence = { [ana.id]: 1, [ben.id]: 2 };
    expect(blightCosts(game, land.id, ana.id)).toBe('You and Ben lose 1 Presence there.');
    Object.assign(land, { blight: 1, presence: { [ben.id]: 1 } });
    expect(blightCosts(game, land.id, ana.id)).toBe('Ben loses 1 Presence there. It was blighted already, so the Blight spreads once more.');
    land.preventBlight = true;
    expect(blightCosts(game, land.id, ana.id)).toBeNull();
  });

  it('notices when a power would do nothing in a land', () => {
    const game: GameState = { ...testGame(['river']), phase: 'fast_powers' };
    const [ida] = game.players;
    ida.played = ['flash_floods'];
    const asked = beginUsePower(game, ida.id, 'card', 'flash_floods');
    if (asked.pending?.type !== 'target_power') throw new Error('Flash Floods asks for a land');
    const [id] = asked.pending.validLandIds;
    asked.lands[id].invaders = [];
    expect(isWasted(asked, id)).toBe(true);
    asked.lands[id].invaders = [testUnit('e', 'explorer')];
    expect(isWasted(asked, id)).toBe(false);
    expect(isWasted(game, id)).toBe(false);
  });

  it('helps a beginner with the next thing only', () => {
    const game = testGame(['river']);
    const [ida] = game.players;
    expect(firstTimeTip(game, ida.id)?.id).toBe('grow');
    expect(firstTimeTip(game, null)).toBeNull();
    ida.growthDone = true;
    expect(firstTimeTip(game, ida.id)?.id).toBe('cards');
    ida.readyForNextPhase = true;
    expect(firstTimeTip(game, ida.id)).toBeNull();
    expect(firstTimeTip({ ...game, phase: 'fast_powers' }, ida.id)).toBeNull();
    expect(firstTimeTip(fastPhase(1, 0), 'p_1')).toMatchObject({ id: 'powers', text: expect.stringContaining('There is no fixed order') });
  });

  it('keeps the lit Invader step on Fear or Ravage while its choices are open', () => {
    const game: GameState = { ...testGame(['river']), phase: 'invader_phase', invaderSubPhase: 'build', pending: null };
    expect(stepNow(game)).toBe('build');
    expect(stepDone(game, 'ravage')).toBe(true);
    expect(stepDone(game, 'build')).toBe(false);
    // Blight cascade after a Ravage holds the step on Ravage even though the engine stands on Build.
    const ravageWait: GameState = {
      ...game,
      pending: { type: 'blight_cascade', sourceLandId: 'A-1', validLandIds: ['A-2'], remainingQueue: [] },
    };
    expect(stepNow(ravageWait)).toBe('ravage');
    expect(stepDone(ravageWait, 'ravage')).toBe(false);
    expect(stepDone(ravageWait, 'fear')).toBe(true);
    // A pending Fear card choice keeps the step on Fear.
    const fearWait: GameState = {
      ...game,
      invaderSubPhase: 'ravage',
      discardedFearCards: ['retreat'],
      pending: { type: 'choose_effect_land', playerId: game.players[0].id, title: 'Retreat!', description: 'Push Explorers', validLandIds: ['A-2'], effectKey: 'fear_retreat' },
    };
    expect(stepNow(fearWait)).toBe('fear');
    expect(stepDone(fearWait, 'fear')).toBe(false);
    expect(stepDone(fearWait, 'blighted_island')).toBe(true);
    // Outside the Invader phase nothing is lit or done.
    expect(stepNow({ ...game, phase: 'slow_powers' })).toBeNull();
    expect(stepDone({ ...game, phase: 'slow_powers' }, 'ravage')).toBe(false);
  });
});
