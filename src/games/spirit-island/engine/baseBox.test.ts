import { describe, expect, it } from 'vitest';
import { ADVERSARIES, adversaryInPlay, fearDeckSizes, readAdversary } from './adversaries';
import { BRANCH_AND_CLAW_FEARS } from './branchAndClaw';
import { addFear, applyDamageOrPrompt, buildingCount, getMaxEnergyPerTurn, getPlayerElements, invaderHealth, ravageAttack, syncOceans } from './coreOps';
import {
  advanceFromPowersPhase, assignDamageToUnit, beginAnyElement, beginRitual, beginUsePower, chooseEffectLand, chooseGrowthOption,
  choosePowerDeck, confirmChooseElements, confirmPowerTarget, createGame, draftPowerCard, finishPushTokens, forgetPowerCard,
  gatherOneToken, getPowerAvailability, placePresenceOnLand, pushOneToken, selectChooseOption, selectReclaimOneCard,
  stepInvaderPhase, toggleChooseElement, togglePlayCard,
} from './gameEngine';
import { ALL_POWERS, BASE_FEAR_CARDS } from './powers';
import { SCENARIO_LIST } from './scenarios';
import { SPIRITS } from './spirits';
import { answerAll, castCard, castInnate, checkTable, everyElement, playOut, testGame, testRng, testUnit as unit } from './testPlay';
import type { AdversaryChoice, GameConfig, GameState, InvaderCard, PrussiaLevel, ScenarioId, SpiritId } from './types';

const foe = (id: AdversaryChoice['id'], level: number): Partial<GameConfig> => ({ adversary: { id, level: level as PrussiaLevel } });
const card = (terrain: InvaderCard['terrain'], stage: 1 | 2 | 3 = 1, hasEscalation = false): InvaderCard => ({ id: terrain + stage, stage, terrain, label: terrain, hasEscalation });
const count = (state: GameState, type: 'explorer' | 'town' | 'city') =>
  Object.values(state.lands).reduce((sum, land) => sum + land.invaders.filter(u => u.type === type).length, 0);
const dahan = (state: GameState) => Object.values(state.lands).reduce((sum, land) => sum + land.dahan, 0);

/** An Ocean game after its setup choice, with the Ocean's second Presence in A-1. */
const oceanGame = (spirits: SpiritId[] = ['ocean'], options: Partial<GameConfig> = {}) => chooseEffectLand(testGame(spirits, options), 'A-1');

/** Empties a land so a test can set its own pieces. */
function clear(state: GameState, id: string) {
  const land = state.lands[id];
  Object.assign(land, { invaders: [], dahan: 0, dahanDamage: 0, blight: 0, beasts: 0, disease: 0, wilds: 0, defend: 0 });
  return land;
}
const invade = (state: GameState, sub: GameState['invaderSubPhase']) => Object.assign(state, { phase: 'invader_phase', invaderSubPhase: sub }) as GameState;

describe("Ocean's Hungry Grasp", () => {
  it('sets up in its Ocean and a chosen Coastal land before the first Explore', () => {
    const asked = testGame(['ocean']);
    expect(asked.pending).toMatchObject({ type: 'choose_effect_land', validLandIds: ['A-1', 'A-2', 'A-3'] });
    expect(asked.buildCard).toBeNull();
    const state = chooseEffectLand(asked, 'A-3');
    expect(state.lands['A-0'].presence).toEqual({ p_1: 1 });
    expect(state.lands['A-3'].presence).toEqual({ p_1: 1 });
    expect(state.buildCard).not.toBeNull();
    expect(state.pending).toBeNull();
  });

  it('leaves games without it free of Oceans', () => {
    expect(Object.values(testGame(['river', 'bringer']).lands).some(land => land.isOcean)).toBe(false);
  });

  it('joins an Ocean to its coast only while it has Presence on that board', () => {
    const state = oceanGame(['ocean', 'river']);
    expect(state.lands['A-1'].adjacentLandIds).toContain('A-0');
    expect(state.lands['B-1'].adjacentLandIds).not.toContain('B-0');
    expect(state.lands['B-0'].adjacentLandIds).toEqual([]);
    state.lands['B-0'].presence.p_1 = 1;
    syncOceans(state);
    expect(state.lands['B-0'].adjacentLandIds).toEqual(['B-1', 'B-2', 'B-3']);
    delete state.lands['B-0'].presence.p_1;
    syncOceans(state);
    expect(state.lands['B-0'].adjacentLandIds).toHaveLength(3);
    syncOceans(state, true);
    expect(state.lands['B-0'].adjacentLandIds).toEqual([]);
    expect(state.lands['B-2'].adjacentLandIds).not.toContain('B-0');
  });

  it('grows: gathers into each Ocean, adds to any Ocean, and pushes back to the coast', () => {
    const start = oceanGame(['ocean', 'river']);
    let state = chooseGrowthOption(start, 'p_1', 'ocean_g2');
    expect(state.pending).toMatchObject({ type: 'place_presence', validLandIds: ['A-0', 'B-0'] });
    state = placePresenceOnLand(state, 'B-0');
    state = placePresenceOnLand(state, 'A-0');
    expect(state.players[0]).toMatchObject({ growthDone: true, energy: 1 + getMaxEnergyPerTurn(state.players[0]) });
    expect(state.lands['B-1'].adjacentLandIds).toContain('B-0');

    const back = structuredClone(state);
    Object.assign(back.players[0], { growthDone: false, chosenGrowthId: null });
    let rise = answerAll(chooseGrowthOption(back, 'p_1', 'ocean_g3'), testRng(4));
    expect(rise.players[0].growthDone).toBe(true);
    expect(rise.lands['B-0'].presence.p_1).toBeUndefined();

    rise = structuredClone(state);
    Object.assign(rise.players[0], { growthDone: false, chosenGrowthId: null });
    rise = draftPowerCard(choosePowerDeck(chooseGrowthOption(rise, 'p_1', 'ocean_g1'), 'minor'), '');
    expect(rise.pending?.type).toBe('gain_power_draft');
    rise = answerAll(rise, testRng(4));
    expect(rise.lands['A-1'].presence.p_1).toBeUndefined();
    expect(rise.lands['A-0'].presence.p_1).toBe(3);
  });

  it('cannot enter Inland lands, except through Indomitable Claim', () => {
    const state = chooseEffectLand(testGame(['river', 'ocean']), 'B-1');
    const gift = castCard(state, 'unrelenting_growth', 'p_2', {});
    const lands = gift.pending?.type === 'choose_effect_land' ? gift.pending.validLandIds : [];
    expect(lands.length).toBeGreaterThan(0);
    expect(lands.every(id => state.lands[id].isCoastal)).toBe(true);
  });

  it('drowns moved Invaders and Dahan, and trades their Health for Energy', () => {
    const state = oceanGame(['ocean', 'river']);
    const land = clear(state, 'A-2');
    land.invaders = [unit('t', 'town'), unit('e', 'explorer')];
    land.dahan = 1;
    state.lands['A-2'].presence.p_1 = 1;
    state.phase = 'fast_powers';
    state.pending = { type: 'push_tokens', playerId: 'p_1', sourceLandId: 'A-2', allowedTypes: ['town', 'explorer', 'dahan'], maxCount: 3, movedCount: 0, title: 'Push' };
    let next = pushOneToken(state, 'town', 'A-0');
    expect(next.totalFearGenerated).toBe(1);
    expect(next.players[0].energy).toBe(1);
    next = pushOneToken(next, 'explorer', 'A-0');
    expect(next.players[0]).toMatchObject({ energy: 1, drowned: 1 });
    next = pushOneToken(next, 'dahan', 'A-0');
    expect(next.lands['A-0']).toMatchObject({ invaders: [], dahan: 0 });
    checkTable(next);
  });

  it('Call of the Deeps gathers a second Explorer only into the Ocean', () => {
    const state = oceanGame();
    for (const id of ['A-1', 'A-2', 'A-3']) clear(state, id).invaders = [unit('x' + id, 'explorer')];
    let next = gatherOneToken(castCard(state, 'call_of_the_deeps', 'A-0'), 'A-1', 'explorer');
    expect(next.pending).toMatchObject({ type: 'gather_tokens', targetLandId: 'A-0' });
    next = gatherOneToken(next, 'A-2', 'explorer');
    expect(next.pending).toBeNull();
    expect(next.players[0].energy).toBe(2);
    expect(gatherOneToken(castCard(state, 'call_of_the_deeps', 'A-1'), 'A-2', 'explorer').pending).toBeNull();
  });

  it('Swallow the Land-Dwellers and Ocean Breaks the Shore drown from the coast', () => {
    const state = oceanGame();
    Object.assign(clear(state, 'A-1'), { invaders: [unit('e', 'explorer'), unit('t', 'town'), unit('c', 'city')], dahan: 2 });
    const eaten = castCard(state, 'swallow_the_land_dwellers', 'A-1');
    expect(eaten.lands['A-1']).toMatchObject({ dahan: 1, invaders: [{ id: 'c' }] });
    expect(eaten.players[0].energy).toBe(3);

    const low = castInnate(state, 'innate_breaks_the_shore', 'A-1', { water: 2, earth: 1 });
    expect(low.lands['A-1'].invaders.map(u => u.id)).toEqual(['e', 'c']);
    const high = castInnate(state, 'innate_breaks_the_shore', 'A-1', { water: 4, earth: 3 });
    expect(high.pending?.type).toBe('choose_option');
    const both = selectChooseOption(high, 'c');
    expect(both.lands['A-1'].invaders.map(u => u.id)).toEqual(['e']);
    expect(both.totalFearGenerated).toBe(3);
  });

  it('Pound Ships to Splinters adds up its tiers', () => {
    const state = oceanGame();
    expect(castInnate(state, 'innate_pound_ships', 'A-0', { moon: 1, air: 1, water: 2 }).totalFearGenerated).toBe(1);
    expect(castInnate(state, 'innate_pound_ships', 'A-0', { moon: 3, air: 2, water: 4 }).totalFearGenerated).toBe(4);
    expect(getPowerAvailability({ ...state, phase: 'slow_powers' }, state.players[0], 'innate', 'innate_pound_ships').canUse).toBe(false);
  });

  it('Tidal Boon can carry Dahan to a far coast instead of drowning them', () => {
    const state = oceanGame(['ocean', 'river']);
    Object.assign(clear(state, 'A-2'), { dahan: 2 });
    state.lands['A-2'].presence.p_2 = 1;
    let next = castCard(state, 'tidal_boon', 'p_2');
    expect(next.players[1].energy).toBe(2);
    next = chooseEffectLand(next, 'A-2');
    next = chooseEffectLand(next, 'A-0');
    expect(next.pending).toMatchObject({ type: 'choose_effect_land', skipLabel: 'Let it drown' });
    const before = next.lands['B-2'].dahan;
    next = chooseEffectLand(next, 'B-2');
    expect(next.lands['B-2'].dahan).toBe(before + 1);
    next = chooseEffectLand(chooseEffectLand(next, 'A-0'), '');
    expect(next.lands['A-2'].dahan).toBe(0);
    expect(next.lands['A-0'].dahan).toBe(0);
    expect(next.pending).toBeNull();
  });

  it('keeps Oceans out of Fear Cards, Explores and Builds, but lets Blight cascade into them', () => {
    const state = oceanGame();
    state.earnedFearCards = ['overseas_trade_seems_safer'];
    const feared = stepInvaderPhase(invade(structuredClone(state), 'fear'));
    expect(feared.lands['A-0'].defend).toBe(0);
    expect(feared.lands['A-1'].defend).toBe(3);
    const explored = invade(structuredClone(state), 'explore');
    explored.invaderDeck = [card('coastal', 2)];
    expect(stepInvaderPhase(explored).lands['A-0'].invaders).toEqual([]);
    const ravaged = invade(structuredClone(state), 'ravage');
    Object.assign(clear(ravaged, 'A-1'), { blight: 1, invaders: [unit('c', 'city')] });
    ravaged.ravageCard = card('mountain');
    for (const land of Object.values(ravaged.lands)) if (land.id !== 'A-1') land.invaders = land.invaders.filter(u => u.type === 'city');
    const cascade = stepInvaderPhase(ravaged);
    expect(cascade.pending).toMatchObject({ type: 'blight_cascade', validLandIds: expect.arrayContaining(['A-0']) });
  });
});

describe('Bringer of Dreams and Nightmares', () => {
  const dreamGame = (spirits: SpiritId[] = ['bringer'], options: Partial<GameConfig> = {}) => testGame(spirits, options);

  it('starts with 2 Presence in the highest Sands and grows as printed', () => {
    const state = dreamGame();
    expect(state.lands['A-7'].presence).toEqual({ p_1: 2 });
    state.players[0].discard = ['dread_apparitions', 'dreams_of_the_dahan'];
    let next = chooseGrowthOption(state, 'p_1', 'bringer_g2');
    expect(next.pending).toMatchObject({ type: 'reclaim_one', source: 'growth' });
    next = selectReclaimOneCard(next, 'dread_apparitions');
    expect(next.players[0].reclaimOneUsedThisTurn).toBe(false);
    expect(next.pending).toMatchObject({ type: 'place_presence', validLandIds: ['A-7'] });
    expect(placePresenceOnLand(next, 'A-7').players[0].growthDone).toBe(true);
    const far = chooseGrowthOption(state, 'p_1', 'bringer_g4');
    const lands = far.pending?.type === 'place_presence' ? far.pending.validLandIds : [];
    expect(lands.length).toBeGreaterThan(0);
    expect(lands.every(id => state.lands[id].dahan || state.lands[id].invaders.length)).toBe(true);
  });

  it('turns destruction into Fear and a Push, once per Invader', () => {
    const state = dreamGame();
    Object.assign(clear(state, 'A-8'), { invaders: [unit('t', 'town', { damage: 1 }), unit('e', 'explorer')], dahan: 2 });
    let next = castCard(state, 'predatory_nightmares', 'A-8');
    expect(next.totalFearGenerated).toBe(2);
    expect(next.pending).toMatchObject({ type: 'push_tokens', required: true, unitIds: ['t', 'e'], maxCount: 2 });
    expect(finishPushTokens(next)).toBe(next);
    next = pushOneToken(pushOneToken(next, 'town', 'A-7'), 'explorer', 'A-6');
    expect(next.lands['A-7'].invaders.find(u => u.id === 't')).toMatchObject({ damage: 1 });
    expect(next.pending).toMatchObject({ type: 'push_tokens', allowedTypes: ['dahan'] });
    expect(finishPushTokens(next).power).toBeUndefined();
  });

  it('lets the player waste excess Damage to spare an Invader instead of wiping the land', () => {
    const state = testGame(['river']);
    clear(state, 'A-8').invaders = [unit('e1', 'explorer'), unit('e2', 'explorer')];
    applyDamageOrPrompt(state, 'p_1', 'A-8', 3, 'Test Power');
    expect(state.pending).toMatchObject({ type: 'assign_damage', remainingDamage: 3 });
    expect(state.lands['A-8'].invaders).toHaveLength(2);
    const next = assignDamageToUnit(state, 'e1', 3);
    expect(next.lands['A-8'].invaders.map(u => u.id)).toEqual(['e2']);
    expect(next.pending?.type).not.toBe('assign_damage');
  });

  it('keeps dreamed Damage inside one Power', () => {
    const state = dreamGame();
    clear(state, 'A-8').invaders = [unit('c', 'city'), unit('d', 'city')];
    let next = castCard(state, 'predatory_nightmares', 'A-8');
    expect(next.pending).toMatchObject({ type: 'assign_damage', remainingDamage: 2 });
    next = assignDamageToUnit(next, 'c', 2);
    expect(next.lands['A-8'].invaders).toEqual([unit('c', 'city'), unit('d', 'city')]);
    expect(next.totalFearGenerated).toBe(0);
    state.lands['A-8'].invaders[0].damage = 1;
    next = assignDamageToUnit(castCard(state, 'predatory_nightmares', 'A-8'), 'c', 2);
    expect(next.totalFearGenerated).toBe(5);
    expect(next.lands['A-8'].invaders[0]).toMatchObject({ id: 'c', damage: 1 });
  });

  it.each(Object.values(ALL_POWERS).filter(p => p.deck !== 'unique').map(p => p.id))('%s never really destroys pieces for Bringer', id => {
    const def = ALL_POWERS[id];
    for (const spirits of [['bringer', 'river'], ['bringer', 'ocean']] as SpiritId[][]) {
      let state = dreamGame(spirits, { useBranchAndClawPowers: true });
      state = answerAll(state, testRng(1));
      state.players[0].energy = 12;
      for (const land of Object.values(state.lands)) {
        if (land.isOcean) continue;
        Object.assign(land, { dahan: 2, beasts: 1, disease: 0, blight: land.landNumber === 5 ? 1 : 0 });
        land.invaders = [unit(`c${land.id}`, 'city'), unit(`t${land.id}`, 'town', { damage: 1 }), unit(`e${land.id}`, 'explorer', { strife: 1 })];
        land.presence.p_1 = 2;
      }
      const destroyed = state.stats.invadersDestroyed;
      const threshold = ALL_POWERS[id].threshold?.elements ?? {};
      for (const elements of [{}, threshold, everyElement(4)]) {
        const ready = structuredClone(state);
        ready.players[0].played = [id];
        ready.players[0].bonusElements = elements;
        ready.phase = def.speed === 'fast' ? 'fast_powers' : 'slow_powers';
        const begun = beginUsePower(ready, 'p_1', 'card', id);
        const p = begun.pending;
        if (p?.type !== 'target_power') throw new Error(id);
        const target = p.targetDef.targetType === 'land' ? p.validLandIds.find(x => x !== 'A-5' && !ready.lands[x].isOcean) ?? p.validLandIds[0] : p.validPlayerIds[0];
        if (!target) continue;
        const done = answerAll(confirmPowerTarget(begun, target), testRng(5));
        // Drowning and the Ravage of Manifest Incarnation are real.
        const real = done.log.some(entry => entry.message.includes('drowned')) || id === 'manifest_incarnation' || done.winner;
        if (!real) {
          expect(done.stats.invadersDestroyed, id).toBe(destroyed);
          const spent = ['dissolve_the_bonds'].includes(id) ? 1 : 0;
          expect(dahan(done), id).toBeGreaterThanOrEqual(dahan(state) - spent);
        }
      }
    }
  });

  it('Cast Down into the Briny Deep leaves the board in place', () => {
    const state = dreamGame(['bringer', 'river'], { useBranchAndClawPowers: true });
    state.lands['A-1'].presence.p_1 = 2;
    state.lands['B-1'].presence.p_1 = 1;
    const done = answerAll(castCard(state, 'cast_down_into_the_briny_deep', 'A-1', everyElement(4)), testRng(2));
    expect(done.boards).toEqual(['A', 'B']);
    expect(done.lands['A-7'].presence.p_1).toBeUndefined();
    expect(done.stats.invadersDestroyed).toBe(0);
  });

  it('Dread Apparitions turns Fear from Powers into Defend', () => {
    const state = dreamGame(['bringer', 'lightning']);
    clear(state, 'A-8').invaders = [unit('t', 'town'), unit('c', 'city')];
    let next = castCard(state, 'dread_apparitions', 'A-8');
    expect(next.lands['A-8']).toMatchObject({ dread: true, defend: 1 });
    next.lands['A-8'].presence.p_2 = 2;
    // Destroying a Town gives Fear, but not Fear generated by the Power.
    const struck = castCard(next, 'shatter_homesteads', 'A-8', {}, 'p_2');
    expect(struck.totalFearGenerated).toBe(3);
    expect(struck.lands['A-8'].defend).toBe(2);
    next.lands['A-8'].invaders = [unit('t', 'town')];
    const dreamed = castCard(next, 'predatory_nightmares', 'A-8');
    expect(dreamed.lands['A-8'].defend).toBe(3);
    addFear(next, 4);
    expect(next.lands['A-8'].defend).toBe(1);
  });

  it("Call on Midnight's Dream pays out when it is the card forgotten", () => {
    const state = dreamGame();
    Object.assign(clear(state, 'A-7'), { dahan: 3 });
    let next = castCard(state, 'call_on_midnights_dream', 'A-7');
    expect(next.pending).toMatchObject({ type: 'choose_option', options: [{ id: 'major', disabled: false }, { id: 'fear', disabled: true }] });
    next = selectChooseOption(next, 'major');
    const options = next.pending?.type === 'gain_power_draft' ? next.pending.options : [];
    expect(options).toHaveLength(4);
    const cheap = options.find(id => ALL_POWERS[id].cost <= 9)!;
    next.players[0].energy = 6;
    next = draftPowerCard(next, cheap);
    const kept = forgetPowerCard(next, 'dread_apparitions');
    expect(kept.pending).toBeNull();
    expect(kept.players[0].energy).toBe(6);
    next = forgetPowerCard(next, 'call_on_midnights_dream');
    expect(next.players[0].energy).toBe(9);
    next = selectChooseOption(next, 'play');
    expect(next.players[0].played).toEqual([cheap]);
    expect(next.players[0].energy).toBe(9 - ALL_POWERS[cheap].cost);
  });

  it('Spirits May Yet Dream reveals a Fear Card and doubles up an Element', () => {
    const state = dreamGame();
    let next = castInnate(state, 'innate_spirits_may_yet_dream', 'p_1', { moon: 3, air: 2 });
    next = selectChooseOption(next, 'deck:2');
    expect(next.shownFearIds).toEqual([state.fearDeck[2]]);
    next = selectChooseOption(next, 'air');
    expect(next.players[0].bonusElements.air).toBe(3);
    expect(castInnate(state, 'innate_spirits_may_yet_dream', 'p_1', { moon: 3 }).pending).toMatchObject({ options: [{ id: 'moon' }] });
    state.lands['A-7'].invaders = [unit('e', 'explorer')];
    expect(castInnate(state, 'innate_night_terrors', 'A-7', { moon: 3, air: 2, animal: 1 }).totalFearGenerated).toBe(3);
  });

  it('lets the player set an any-Element space once each turn', () => {
    const state = dreamGame();
    const player = state.players[0];
    expect(beginAnyElement(state, 'p_1')).toBe(state);
    player.energyTrackRevealed = 6;
    const asked = beginAnyElement(state, 'p_1');
    const set = confirmChooseElements(toggleChooseElement(asked, 'animal'));
    expect(getPlayerElements(set.players[0])).toMatchObject({ animal: 1, air: 1, moon: 1 });
    expect(beginAnyElement(set, 'p_1')).toBe(set);
    set.phase = 'slow_powers';
    expect(advanceFromPowersPhase(set).players[0].anyElements).toBeUndefined();
  });
});

describe('Adversaries', () => {
  it('uses the printed Fear Deck sizes and difficulty for every level', () => {
    const decks = { england: [9, 10, 11, 13, 14, 14, 13], sweden: [9, 9, 10, 10, 11, 12, 13] };
    const difficulty = { england: [1, 3, 4, 6, 7, 9, 11], sweden: [1, 2, 3, 5, 6, 7, 8] };
    for (const id of ['england', 'sweden'] as const) {
      for (let level = 0; level <= 6; level++) {
        const state = testGame(['river'], foe(id, level));
        expect(state.fearDeck).toHaveLength(decks[id][level]);
        expect(ADVERSARIES[id].levels[level].difficulty).toBe(difficulty[id][level]);
        expect(fearDeckSizes(state)).toEqual(ADVERSARIES[id].levels[level].fear);
      }
    }
  });

  it('keeps Prussia games in their old shape', () => {
    const state = testGame(['river'], { prussiaLevel: 3, ...foe('england', 2) });
    expect(state.adversary).toBeUndefined();
    expect(adversaryInPlay(state)?.def.id).toBe('prussia');
    expect(readAdversary({ id: 'france', level: 1 })).toBeNull();
    expect(readAdversary({ id: 'sweden', level: 9 })).toBeNull();
  });

  it('places the extra setup pieces', () => {
    const plain = testGame(['river', 'earth']);
    const england = testGame(['river', 'earth'], foe('england', 2));
    for (const board of ['A', 'B']) {
      expect(buildingCount(england.lands[`${board}-1`])).toBe(buildingCount(plain.lands[`${board}-1`]) + 1);
      expect(england.lands[`${board}-2`].invaders.filter(u => u.type === 'town')).toHaveLength(1);
    }
    const sweden = testGame(['river'], foe('sweden', 6));
    expect(sweden.lands['A-4'].invaders.some(u => u.type === 'city')).toBe(true);
    expect([sweden.lands['A-4'].blight, sweden.lands['A-5'].blight, sweden.lands['A-8'].blight]).toEqual([0, 1, 1]);
    expect(sweden.blightPool).toBe(3);
  });

  it('England Builds in empty lands beside 2 Towns or Cities, counted before the Build', () => {
    const state = invade(testGame(['river'], foe('england', 1)), 'build');
    for (const id of Object.keys(state.lands)) clear(state, id);
    state.lands['A-5'].invaders = [unit('a', 'city'), unit('b', 'town')];
    state.buildCard = card('sands');
    const next = stepInvaderPhase(state);
    expect(next.lands['A-4'].invaders).toMatchObject([{ type: 'town' }]);
    expect(next.lands['A-7'].invaders).toMatchObject([{ type: 'town' }]);
    const plain = { ...structuredClone(state), adversary: null };
    expect(stepInvaderPhase(plain).lands['A-4'].invaders).toEqual([]);
  });

  it('England escalation Builds in the most settled land, and asks on a tie', () => {
    const state = invade(testGame(['river'], foe('england', 0)), 'explore');
    for (const id of Object.keys(state.lands)) clear(state, id);
    state.lands['A-5'].invaders = [unit('a', 'town')];
    state.lands['A-8'].invaders = [unit('b', 'city')];
    state.invaderDeck = [card('mountain', 2, true)];
    let next = stepInvaderPhase(state);
    expect(next.pending).toMatchObject({ type: 'choose_effect_land', validLandIds: ['A-5', 'A-8'] });
    next = chooseEffectLand(next, 'A-5');
    expect(next.lands['A-5'].invaders.map(u => u.type)).toEqual(['town', 'city']);
    expect(next.lands['A-6'].invaders).toMatchObject([{ type: 'explorer' }]);
    expect(next.invaderSubPhase).toBe('advance');
  });

  it('High Immigration Builds before the Ravage and ends with Stage II at level 3 only', () => {
    for (const level of [3, 4]) {
      const state = invade(testGame(['river'], foe('england', level)), 'advance');
      Object.assign(state, { ravageCard: card('sands'), buildCard: card('jungle'), exploreCard: card('mountain', 2) });
      let next = stepInvaderPhase(state);
      expect(next.immigrationCard?.terrain).toBe('sands');
      next = invade(next, 'fear');
      next = stepInvaderPhase(next);
      expect(next.invaderSubPhase).toBe('immigration');
      for (const id of Object.keys(next.lands)) clear(next, id);
      next.lands['A-7'].invaders = [unit('x', 'explorer')];
      next = stepInvaderPhase(next);
      expect(next.lands['A-7'].invaders).toHaveLength(2);
      expect(next.invaderSubPhase).toBe('ravage');
      next = invade(next, 'advance');
      next.ravageCard = card('mountain', 2);
      next = stepInvaderPhase(next);
      expect(next.immigrationSlot).toBe(level === 4);
      expect(next.immigrationCard?.stage ?? null).toBe(level === 4 ? 2 : null);
    }
  });

  it('England levels 5 and 6 add Health, dearer Fear and a second extra Build', () => {
    const state = testGame(['river', 'earth'], foe('england', 6));
    expect(state.fearPoolMax).toBe(10);
    expect(invaderHealth(state, unit('c', 'city'))).toBe(4);
    expect(invaderHealth(state, unit('e', 'explorer'))).toBe(1);
    for (const earned of [[], ['demoralized']]) {
      const ready = invade(structuredClone(state), 'fear');
      ready.earnedFearCards = earned;
      ready.immigrationCard = card('jungle');
      for (const id of Object.keys(ready.lands)) clear(ready, id);
      ready.lands['A-8'].invaders = [unit('x', 'city')];
      const next = stepInvaderPhase(stepInvaderPhase(ready));
      expect(next.lands['A-8'].invaders.map(u => u.type)).toEqual(earned.length ? ['city', 'town'] : ['city', 'town', 'town']);
    }
  });

  it('England wins with 7 Towns and Cities in one land', () => {
    const state = invade(testGame(['river'], foe('england', 0)), 'build');
    clear(state, 'A-5').invaders = [1, 2, 3, 4, 5, 6].map(n => unit('t' + n, n > 3 ? 'city' : 'town'));
    state.buildCard = card('wetlands');
    const next = stepInvaderPhase(state);
    expect(next.winner).toBe('invaders');
    expect(next.winLossReason).toContain('A-5');
  });

  it('Sweden hits harder, adds Blight at 6 Damage and settles next door', () => {
    const state = invade(testGame(['river'], foe('sweden', 5)), 'ravage');
    for (const id of Object.keys(state.lands)) clear(state, id);
    state.lands['A-8'].invaders = [unit('c', 'city'), unit('t', 'town')];
    state.lands['A-8'].presence.p_1 = 2;
    state.ravageCard = card('jungle');
    expect(ravageAttack(state, state.lands['A-8'])).toBe(8);
    const next = stepInvaderPhase(state);
    expect(next.lands['A-8'].blight).toBe(2);
    expect(next.lands['A-8'].presence.p_1).toBe(1);
    expect(next.pending).toMatchObject({ type: 'choose_effect_land', validLandIds: expect.arrayContaining(['A-5', 'A-6', 'A-7']) });
    expect(chooseEffectLand(next, 'A-7').lands['A-7'].invaders).toMatchObject([{ type: 'town' }]);
    const weak = { ...structuredClone(state), adversary: { id: 'sweden' as const, level: 0 as const } };
    expect(ravageAttack(weak, weak.lands['A-8'])).toBe(5);
    expect(stepInvaderPhase(weak).lands['A-8'].blight).toBe(1);
  });

  it('Sweden sways Dahan where Invaders match them after an Escalation Explore', () => {
    const state = invade(testGame(['river'], foe('sweden', 0)), 'explore');
    for (const id of Object.keys(state.lands)) clear(state, id);
    Object.assign(state.lands['A-5'], { dahan: 2, invaders: [unit('t', 'town')] });
    Object.assign(state.lands['A-2'], { dahan: 3 });
    state.invaderDeck = [card('wetlands', 2, true)];
    const next = stepInvaderPhase(state);
    expect(next.lands['A-5'].dahan).toBe(1);
    expect(next.lands['A-5'].invaders.map(u => u.type)).toEqual(['town', 'explorer', 'town']);
    expect(next.lands['A-2'].dahan).toBe(3);
  });

  it('Sweden level 4 discards a card and adds a Town in the emptiest matching land', () => {
    const state = answerAll(testGame(['river', 'earth'], foe('sweden', 4)), testRng(1));
    expect(state.invaderDiscard).toHaveLength(1);
    expect(state.invaderDeck).toHaveLength(10);
    expect(state.buildCard).not.toBeNull();
  });
});

describe('Scenarios', () => {
  it('Blitz makes every Power Fast, and Fast ones cheaper', () => {
    const state = answerAll(testGame(['lightning'], { scenario: 'blitz' }), testRng(3));
    expect(state.ravageCard).not.toBeNull();
    expect(state.buildCard).not.toBeNull();
    expect(state.invaderDeck).toHaveLength(10);
    expect(state.blightPool).toBe(4);
    const player = state.players[0];
    Object.assign(player, { growthDone: true, energy: 0 });
    const free = Object.values(ALL_POWERS).find(p => p.speed === 'fast' && p.cost === 0)!;
    player.hand = [free.id];
    const played = togglePlayCard(state, 'p_1', free.id);
    expect(played.players[0].energy).toBe(1);
    expect(togglePlayCard(played, 'p_1', free.id).players[0].energy).toBe(0);
    played.players[0].energy = 0;
    expect(togglePlayCard(played, 'p_1', free.id)).toBe(played);

    const home = Object.values(state.lands).find(l => l.presence.p_1)!.id;
    // Raging Storm's own Air lets Lightning use 1 Slow Power as Fast.
    expect(castCard(state, 'raging_storm', home).players[0].energy).toBe(1);
    player.slowAsFastUsed = 9;
    expect(castCard(state, 'raging_storm', home).players[0].energy).toBe(0);
    expect(getPowerAvailability({ ...state, phase: 'slow_powers', players: [{ ...player, played: ['raging_storm'] }] }, { ...player, played: ['raging_storm'] }, 'card', 'raging_storm').canUse).toBe(false);
  });

  it('Blitz adds one more Explorer per board to an Explored land', () => {
    const state = invade(answerAll(testGame(['river', 'earth'], { scenario: 'blitz' }), testRng(3)), 'explore');
    state.invaderDeck = [card('coastal', 2)];
    const before = count(state, 'explorer');
    const next = stepInvaderPhase(state);
    expect(next.pending).toMatchObject({ type: 'choose_effect_land', validLandIds: ['A-1', 'A-2', 'A-3'] });
    expect(count(answerAll(next, testRng(1)), 'explorer')).toBe(before + 8);
  });

  it("Guard the Isle's Heart opens the Inner lands and watches them after turn 1", () => {
    const lands: Record<number, string[]> = { 1: ['A-7'], 2: ['A-7', 'B-7'], 3: ['A-7', 'B-7', 'C-4'], 4: ['A-7', 'B-8', 'C-4', 'D-8'] };
    const spirits: SpiritId[] = ['ocean', 'river', 'earth', 'bringer'];
    for (let n = 1; n <= 4; n++) {
      const state = answerAll(testGame(spirits.slice(0, n), { scenario: 'heart' }), testRng(n));
      expect(state.innerLandIds).toEqual(lands[n]);
      expect(count(state, 'town')).toBe(0);
      expect(state.phase).toBe('spirit_phase');
      expect(state.turn).toBe(1);
      for (const player of state.players) {
        expect(player.hand).toHaveLength(6);
        expect(player.energyTrackRevealed + player.playsTrackRevealed).toBe(3);
        expect(player).toMatchObject({ growthDone: false, energy: 0 });
      }
      expect(state.lands['A-7'].presence.p_1).toBeUndefined();
      const settled = structuredClone(state);
      settled.lands[lands[n][0]].invaders.push(unit('t', 'town'));
      settled.phase = 'slow_powers';
      expect(advanceFromPowersPhase(settled).winner).toBe('invaders');
      expect(chooseGrowthOption(settled, 'p_1', 'x').winner).toBeNull();
    }
  });

  it('Rituals of Terror only advances by the Ritual', () => {
    let state = testGame(['river', 'earth'], { scenario: 'terror', useBranchAndClawPowers: true });
    expect(state.fearDeck).toHaveLength(Object.keys(BASE_FEAR_CARDS).length + Object.keys(BRANCH_AND_CLAW_FEARS).length);
    addFear(state, 8 * 12);
    expect(state).toMatchObject({ terrorLevel: 1, winner: null });
    expect(stepInvaderPhase(invade(structuredClone(state), 'fear')).earnedFearCards).toHaveLength(12);
    state.phase = 'fast_powers';
    const land = state.lands['A-4'];
    Object.assign(land, { dahan: 6, presence: { p_1: 2, p_2: 2 } });
    expect(beginRitual(state)).toBe(state);
    state.players[0].energy = 1;
    state.players[1].energy = 2;
    for (const l of Object.values(state.lands)) if (l.id !== 'A-4') l.presence = {};
    state.lands['B-5'].presence = { p_1: 2, p_2: 2 };
    expect(chooseEffectLand(beginRitual(state), '')).toMatchObject({ pending: null, terrorLevel: 1 });
    state.earnedFearCards = [];
    state = answerAll(chooseEffectLand(beginRitual(state), 'A-4'), testRng(2));
    expect(state.rituals).toBe(1);
    expect(state.terrorLevel).toBe(2);
    expect(state.players.map(p => p.energy)).toEqual([0, 0]);
    expect(Object.values(state.lands['A-4'].presence).reduce((a, b) => a + b, 0)).toBe(1);
    expect(state.lands['A-4'].dahan).toBe(0);
  });

  it('the third Ritual wins even if it costs the last Presence', () => {
    let state = testGame(['river'], { scenario: 'terror' });
    state.rituals = 2;
    state.terrorLevel = 3;
    state.phase = 'slow_powers';
    for (const l of Object.values(state.lands)) l.presence = {};
    Object.assign(state.lands['A-4'], { dahan: 3, presence: { p_1: 3 } });
    state.players[0].energy = 3;
    state = chooseEffectLand(beginRitual(state), 'A-4');
    expect(state.winner).toBe('spirits');
  });

  it('spreads the Ritual’s Dahan evenly and resolves earned Fear at the new level', () => {
    let state = testGame(['river'], { scenario: 'terror' });
    state.phase = 'slow_powers';
    Object.assign(state.lands['A-4'], { dahan: 6, presence: { p_1: 3 } });
    state.players[0].energy = 3;
    state.earnedFearCards = ['demoralized'];
    const before = Object.fromEntries(state.lands['A-4'].adjacentLandIds.map(id => [id, state.lands[id].dahan]));
    state = chooseEffectLand(beginRitual(state), 'A-4');
    expect(state.lands['A-8'].defend).toBe(2);
    expect(state.pending).toMatchObject({ type: 'choose_effect_land' });
    state = answerAll(state, testRng(1));
    const gained = Object.entries(before).map(([id, n]) => state.lands[id].dahan - n).sort();
    expect(gained).toEqual([1, 1, 2, 2]);
  });

  it('Dahan Insurrection: moved Dahan raid, and destroyed buildings bring reprisals', () => {
    const state = testGame(['lightning'], { scenario: 'insurrection' });
    for (const id of Object.keys(state.lands)) clear(state, id);
    Object.assign(state.lands['A-7'], { dahan: 3 });
    state.lands['A-7'].presence.p_1 = 2;
    state.lands['A-8'].invaders = [unit('t', 'town', { damage: 1 })];
    state.lands['A-1'].dahan = 2;
    state.lands['A-2'].invaders = [unit('c', 'city')];
    let next = castCard(state, 'harbingers_of_the_lightning', 'A-7');
    next = pushOneToken(next, 'dahan', 'A-8');
    expect(next.lands['A-8'].invaders).toHaveLength(1);
    next = finishPushTokens(next);
    // The raid destroys the Town, and 1 Explorer answers in the nearest land with Dahan.
    expect(next.lands['A-8'].invaders).toMatchObject([{ type: 'explorer' }]);
    expect(next.raids).toBeUndefined();
    checkTable(next);
  });

  it('Dahan Insurrection: wins, uprisings and losses', () => {
    const base = testGame(['river'], { scenario: 'insurrection' });
    for (const id of Object.keys(base.lands)) clear(base, id);
    base.lands['A-4'].dahan = 3;
    base.lands['A-4'].invaders = [unit('c', 'city'), unit('d', 'city')];
    invade(base, 'blighted_island');
    expect(stepInvaderPhase(base).winner).toBeNull();
    expect(stepInvaderPhase({ ...structuredClone(base), terrorLevel: 2 }).winner).toBe('spirits');
    const crowded = structuredClone(base);
    crowded.lands['A-8'].invaders = [unit('x', 'city')];
    expect(stepInvaderPhase({ ...structuredClone(crowded), terrorLevel: 3 }).winner).toBeNull();
    const rising = structuredClone(crowded);
    rising.terrorLevel = 3;
    addFear(rising, 4 * rising.fearDeck.length);
    expect(rising.winner).toBeNull();
    expect(answerAll(stepInvaderPhase(rising), testRng(1)).winner).toBe('invaders');
    const won = structuredClone(rising);
    won.lands['A-8'].dahan = 1;
    expect(answerAll(stepInvaderPhase(won), testRng(1)).winner).toBe('spirits');
    const few = structuredClone(base);
    few.lands['A-4'].dahan = 1;
    expect(stepInvaderPhase(few).winner).toBe('invaders');
  });
});

describe('whole games with the full base box', () => {
  const foes: (Partial<GameConfig>)[] = [{}, foe('england', 1), foe('england', 3), foe('england', 6), foe('sweden', 4), foe('sweden', 6), { prussiaLevel: 6 }];
  const teams: SpiritId[][] = [['ocean'], ['bringer'], ['ocean', 'bringer'], ['bringer', 'thunderspeaker', 'ocean']];
  const scenarios: (ScenarioId | null)[] = [null, ...SCENARIO_LIST.map(s => s.id)];

  it.each(scenarios)('scenario %s plays to an end with every Adversary', scenario => {
    for (const [i, adversary] of foes.entries()) {
      for (const [j, team] of teams.entries()) {
        if ((i + j) % 4) continue;
        const seed = 100 + i * 10 + j;
        const state = playOut(testGame(team, { ...adversary, scenario, seed, useBranchAndClawPowers: (i + j) % 3 > 0 }), testRng(seed));
        expect(state.winLossReason).toBeTruthy();
      }
    }
  });

  it('replays the same seed the same way', () => {
    const run = () => playOut(testGame(['ocean', 'bringer'], { ...foe('sweden', 5), scenario: 'insurrection', seed: 5 }), testRng(5));
    expect(run()).toEqual(run());
  });

  it('leaves plain games untouched', () => {
    const plain = createGame({ players: [{ name: 'P', spiritId: 'river', boardId: 'A' }], useBlightedIslandCard: true, seed: 7 });
    for (const key of ['adversary', 'scenario', 'immigrationSlot', 'power', 'innerLandIds']) expect(plain).not.toHaveProperty(key);
    expect(plain.pending).toBeNull();
    expect(SPIRITS.river.innate2).toBeUndefined();
  });
});
