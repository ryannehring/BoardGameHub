import { describe, expect, it } from 'vitest';
import { canBuild, getEffectiveDefend } from './coreOps';
import {
  beginUsePower, chooseDestroyPresenceLand, chooseEffectLand, chooseGrowthOption, chooseRepeatPowerCard, confirmPowerTarget,
  finishPushTokens, getPowerAvailability, placePresenceOnLand, pushOneToken, selectChooseOption, stepInvaderPhase,
} from './gameEngine';
import { BASE_FEAR_CARDS, MAJOR_POWERS, MINOR_POWERS } from './powers';
import { spiritInnates } from './spirits';
import { answerAll, castCard, castInnate, checkTable, everyElement, playOut, testGame, testRng, testUnit as unit } from './testPlay';
import type { GameState, LandState, SpiritId } from './types';

/** Empties a land so a test can set its own pieces. */
function clear(state: GameState, id: string): LandState {
  const land = state.lands[id];
  Object.assign(land, { invaders: [], dahan: 0, dahanDamage: 0, blight: 0, beasts: 0, disease: 0, wilds: 0, defend: 0 });
  return land;
}
const landOf = (state: GameState, terrain: LandState['terrain'], board = 'A') =>
  Object.values(state.lands).find(land => land.boardId === board && land.terrain === terrain && !land.isOcean)!;
const options = (state: GameState) => (state.pending?.type === 'choose_option' ? state.pending.options : []);
const presenceLand = (state: GameState, playerId = 'p_1') => Object.values(state.lands).find(land => (land.presence[playerId] ?? 0) > 0)!;

describe('powers that used to choose for the player', () => {
  it('Stem the Flow lets the player pick the Town or City, but hits all of them in Mountains and Sands', () => {
    const state = testGame(['river']);
    const wet = clear(state, landOf(state, 'wetlands').id);
    wet.invaders = [unit('t', 'town'), unit('c', 'city')];
    wet.presence.p_1 = 2;
    const asked = castCard(state, 'stem_the_flow_of_fresh_water', wet.id);
    expect(options(asked).map(o => o.id).sort()).toEqual(['c', 't']);
    const done = selectChooseOption(asked, 'c');
    expect(done.lands[wet.id].invaders.find(u => u.id === 'c')!.damage).toBe(1);
    expect(done.lands[wet.id].invaders.find(u => u.id === 't')!.damage).toBe(0);

    const hill = clear(state, landOf(state, 'mountain').id);
    hill.invaders = [unit('t', 'town'), unit('c', 'city')];
    hill.presence.p_1 = 2;
    const all = castCard(state, 'stem_the_flow_of_fresh_water', hill.id);
    expect(all.pending).toBeNull();
    expect(all.lands[hill.id].invaders.map(u => u.damage)).toEqual([1, 1]);
  });

  it('Veil the Night\'s Hunt offers both effects and each Dahan picks a different Invader', () => {
    const state = testGame(['shadows']);
    const land = clear(state, presenceLand(state).id);
    land.dahan = 2;
    land.invaders = [unit('e', 'explorer'), unit('t', 'town'), unit('c', 'city')];
    const asked = castCard(state, 'veil_the_nights_hunt', land.id);
    expect(options(asked).map(o => o.id)).toEqual(['strike', 'push']);
    const first = selectChooseOption(asked, 'strike');
    expect(options(first).map(o => o.id).sort()).toEqual(['c', 'e', 't']);
    const second = selectChooseOption(first, 'c');
    expect(options(second).map(o => o.id).sort()).toEqual(['e', 't']);
    const done = selectChooseOption(second, 'e');
    expect(done.pending).toBeNull();
    expect(done.lands[land.id].invaders.map(u => [u.id, u.damage])).toEqual([['t', 0], ['c', 1]]);
  });

  it('Creepers Tear into Mortar asks for a land each time it repeats', () => {
    const state = testGame(['green']);
    const land = clear(state, presenceLand(state).id);
    land.invaders = [unit('t', 'town'), unit('c', 'city')];
    const asked = castInnate(state, 'innate_creepers_tear', land.id, { moon: 2, plant: 3 });
    expect(options(asked).map(o => o.id).sort()).toEqual(['c', 't']);
    const repeat = selectChooseOption(asked, 't');
    expect(repeat.pending).toMatchObject({ type: 'choose_effect_land' });
    const again = chooseEffectLand(repeat, land.id);
    expect(options(again).map(o => o.id).sort()).toEqual(['c', 't']);
    const done = selectChooseOption(again, 't');
    expect(done.pending).toBeNull();
    expect(done.lands[land.id].invaders.map(u => u.id)).toEqual(['c']);
  });

  it('Infinite Vitality lets the player choose which Blight to remove', () => {
    const state = testGame(['earth']);
    const land = clear(state, landOf(state, 'mountain').id);
    land.blight = 1;
    const next = clear(state, land.adjacentLandIds.find(id => !state.lands[id].isOcean)!);
    next.blight = 1;
    state.blightPool = 10;
    const asked = castCard(state, 'infinite_vitality', land.id, { earth: 4 });
    expect(asked.pending).toMatchObject({ type: 'choose_effect_land' });
    expect(asked.pending!.type === 'choose_effect_land' && asked.pending.validLandIds).toEqual(expect.arrayContaining([land.id, next.id]));
    const done = chooseEffectLand(asked, next.id);
    expect(done.lands[next.id].blight).toBe(0);
    expect(done.lands[land.id].blight).toBe(1);
    expect(done.lands[land.id].dahanWarded).toBe(true);
  });

  it('Thundering Destruction lets the player take a City instead of a Town', () => {
    const state = testGame(['lightning']);
    const land = clear(state, presenceLand(state).id);
    land.invaders = [unit('t', 'town'), unit('c', 'city')];
    const asked = castInnate(state, 'innate_thundering_destruction', land.id, { fire: 4, air: 3 });
    expect(options(asked).map(o => o.id).sort()).toEqual(['c', 't']);
    expect(selectChooseOption(asked, 'c').lands[land.id].invaders.map(u => u.id)).toEqual(['t']);
    const low = castInnate(state, 'innate_thundering_destruction', land.id, { fire: 3, air: 2 });
    expect(low.lands[land.id].invaders.map(u => u.id)).toEqual(['c']);
  });

  it('Vengeance of the Dead answers destroyed Dahan with Damage the player splits', () => {
    const state = testGame(['shadows']);
    const land = clear(state, presenceLand(state).id);
    land.dahan = 1;
    land.invaders = [unit('t', 'town'), unit('c', 'city')];
    const cast = castCard(state, 'vengeance_of_the_dead', land.id);
    expect(cast.lands[land.id].vengeance).toEqual([{ by: 'p_1', reach: false }]);
    // The Invaders Ravage: 5 Damage kills the Dahan, which comes back as Damage.
    const invaded = { ...cast, pending: null, phase: 'invader_phase', invaderSubPhase: 'ravage', ravageCard: { id: 'x', stage: 1, terrain: land.terrain, label: land.terrain } } as GameState;
    const after = answerAll(stepInvaderPhase(invaded), testRng(4));
    checkTable(after);
    expect(after.lands[land.id].dahan).toBe(0);
    expect(after.log.some(entry => entry.message.includes('for what was destroyed'))).toBe(true);
  });
});

describe('Push and Gather prompts', () => {
  it('close once nothing is left to move', () => {
    const state = testGame(['river']);
    const land = clear(state, presenceLand(state).id);
    land.presence.p_1 = 2;
    land.invaders = [unit('e', 'explorer')];
    const asked = castCard(state, 'wash_away', land.id);
    expect(asked.pending).toMatchObject({ type: 'push_tokens', maxCount: 3 });
    const to = land.adjacentLandIds.find(id => !state.lands[id].isOcean)!;
    expect(pushOneToken(asked, 'explorer', to).pending).toBeNull();
  });

  it('are skipped when an earlier effect already emptied the land', () => {
    const state = testGame(['river']);
    const land = clear(state, presenceLand(state).id);
    land.dahan = 1;
    land.invaders = [unit('e', 'explorer')];
    const asked = castCard(state, 'veil_the_nights_hunt', land.id);
    asked.pendingQueue.push({
      type: 'push_tokens', playerId: 'p_1', sourceLandId: land.id, allowedTypes: ['explorer'], maxCount: 1, movedCount: 0,
      title: 'Push', pushedIntoInvaderLand: false, required: true,
    });
    const done = selectChooseOption(asked, 'strike');
    expect(done.lands[land.id].invaders).toEqual([]);
    expect(done.pending).toBeNull();
    expect(done.pendingQueue).toEqual([]);
  });
});

describe('base Fear Cards follow the printed text', () => {
  const fear = (id: string, level: 1 | 2 | 3, setup: (state: GameState) => void = () => {}) => {
    const state = testGame(['river', 'earth']);
    setup(state);
    Object.assign(state, { phase: 'invader_phase', invaderSubPhase: 'fear', terrorLevel: level, earnedFearCards: [id] });
    return stepInvaderPhase(state);
  };

  it('Dahan Enheartened asks before moving a Dahan, and may do nothing', () => {
    const asked = fear('dahan_enheartened', 1);
    expect(options(asked).map(o => o.id)).toContain('none');
    const done = answerAll(selectChooseOption(asked, 'none'), testRng(1));
    expect(done.discardedFearCards).toContain('dahan_enheartened');
  });

  it('Avoid the Dahan, Overseas Trade and Trade Suffers ban Builds as printed', () => {
    const avoid = fear('avoid_the_dahan', 3);
    const withDahan = Object.values(avoid.lands).find(land => land.dahan > 0 && !land.isOcean)!;
    expect(canBuild(avoid, withDahan)).toBe(false);
    expect(fear('avoid_the_dahan', 1).exploreAvoidsDahan).toBe(true);
    const trade = fear('overseas_trade_seems_safer', 3);
    const coast = Object.values(trade.lands).find(land => land.isCoastal && !land.isOcean)!;
    expect(coast.defend).toBe(9);
    expect(canBuild(trade, coast)).toBe(false);
    const suffers = fear('trade_suffers', 1, state => { clear(state, 'A-1').invaders = [unit('c', 'city')]; });
    expect(canBuild(suffers, suffers.lands['A-1'])).toBe(false);
  });

  it('Dahan on their Guard defends by the Dahan present when Damage comes', () => {
    const state = fear('dahan_on_their_guard', 3);
    const land = Object.values(state.lands).find(l => l.dahan > 0)!;
    expect(getEffectiveDefend(state, land)).toBe(2 * land.dahan);
    land.dahan = 0;
    expect(getEffectiveDefend(state, land)).toBe(0);
  });

  it.each(Object.keys(BASE_FEAR_CARDS))('%s finishes at every Terror Level', id => {
    for (const level of [1, 2, 3] as const) {
      for (let seed = 1; seed <= 4; seed++) {
        const state = testGame(['river', 'earth'], { seed });
        const rng = testRng(seed * 13 + level);
        for (const land of Object.values(state.lands)) {
          if (rng() < 0.4) land.invaders.push(unit(`x${state.nextUnitSeq++}`, rng() < 0.5 ? 'city' : 'town'));
          if (rng() < 0.3) land.presence.p_2 = 1 + Math.floor(rng() * 2);
        }
        Object.assign(state, { phase: 'invader_phase', invaderSubPhase: 'fear', terrorLevel: level, earnedFearCards: [id] });
        const done = answerAll(stepInvaderPhase(state), rng);
        if (!done.winner) expect(done.discardedFearCards).toEqual([id]);
      }
    }
  });
});

describe('Thunderspeaker and Green special rules', () => {
  it('Ally of the Dahan asks before Presence follows a Dahan', () => {
    const state = testGame(['thunderspeaker']);
    const land = presenceLand(state);
    const pushed = castCard(state, 'voice_of_thunder', land.id);
    const push = selectChooseOption(pushed, 'push');
    const to = push.pending!.type === 'push_tokens' ? (push.pending.destLandIds ?? land.adjacentLandIds).find(id => !state.lands[id].isOcean)! : '';
    const moved = pushOneToken(push, 'dahan', to);
    const asked = finishPushTokens(moved);
    expect(options(asked).map(o => o.id)).toEqual(['yes', 'no']);
    const stayed = answerAll(selectChooseOption(asked, 'no'), testRng(2));
    expect(stayed.lands[land.id].presence.p_1).toBe(1);
  });

  it('Sworn to Victory destroys Presence near a fallen Dahan', () => {
    const state = testGame(['thunderspeaker']);
    const land = clear(state, presenceLand(state).id);
    land.dahan = 1;
    land.presence.p_1 = 3;
    land.invaders = [unit('c', 'city')];
    const invaded = { ...state, phase: 'invader_phase', invaderSubPhase: 'ravage', ravageCard: { id: 'x', stage: 1, terrain: land.terrain, label: land.terrain } } as GameState;
    const asked = stepInvaderPhase(invaded);
    // The Blight already destroyed 1 Presence here.
    expect(asked.lands[land.id].presence.p_1).toBe(2);
    expect(asked.pending).toMatchObject({ type: 'destroy_presence', playerId: 'p_1' });
    const done = answerAll(chooseDestroyPresenceLand(asked, land.id), testRng(3));
    expect(done.lands[land.id].presence.p_1).toBe(1);
  });

  it('Choke the Land asks before a Ravage in a Sacred Site, and stopping it costs a Presence', () => {
    const state = testGame(['green']);
    const land = clear(state, presenceLand(state).id);
    land.presence.p_1 = 2;
    land.invaders = [unit('c', 'city')];
    land.dahan = 2;
    const invaded = { ...state, phase: 'invader_phase', invaderSubPhase: 'ravage', ravageCard: { id: 'x', stage: 1, terrain: land.terrain, label: land.terrain } } as GameState;
    const asked = stepInvaderPhase(invaded);
    expect(options(asked).map(o => o.id)).toEqual(['choke', 'allow']);
    const choked = selectChooseOption(asked, 'choke');
    expect(choked.lands[land.id].presence.p_1).toBe(1);
    expect(choked.players[0].destroyedPresence).toBe(1);
    const after = stepInvaderPhase(choked);
    expect(after.lands[land.id].dahan).toBe(2);
    expect(after.lands[land.id].blight).toBe(0);
  });

  it('Steady Regeneration lets Growth bring back a destroyed Presence', () => {
    const state = testGame(['green']);
    state.players[0].destroyedPresence = 1;
    const asked = chooseGrowthOption(state, 'p_1', 'green_g2');
    expect(options(asked).map(o => [o.id, o.disabled ?? false])).toEqual([['track', false], ['destroyed', false]]);
    const place = selectChooseOption(asked, 'destroyed');
    expect(place.pending).toMatchObject({ type: 'place_presence', fromDestroyed: true });
    const placed = placePresenceOnLand(place, place.pending!.type === 'place_presence' ? place.pending.validLandIds[0] : '');
    expect(placed.players[0].destroyedPresence).toBe(0);
    expect(placed.players[0].energyTrackRevealed).toBe(state.players[0].energyTrackRevealed);
  });
});

describe('Repeats', () => {
  it('Powerstorm repeats any played card by paying its cost again', () => {
    const state = testGame(['lightning']);
    const land = clear(state, presenceLand(state).id);
    land.invaders = [unit('t', 'town')];
    const stormed = answerAll(castCard(state, 'powerstorm', 'p_1'), testRng(1));
    const player = stormed.players[0];
    expect(player.repeatableCards).toEqual([expect.objectContaining({ cardId: '*', pay: true })]);
    player.played = [...player.played, 'shatter_homesteads'];
    player.energy = 0;
    expect(getPowerAvailability(stormed, player, 'card', 'shatter_homesteads').canUse).toBe(true);
    player.resolvedPowers = [...player.resolvedPowers, 'shatter_homesteads'];
    expect(getPowerAvailability(stormed, player, 'card', 'shatter_homesteads').canUse).toBe(false);
    player.energy = 2;
    expect(getPowerAvailability(stormed, player, 'card', 'shatter_homesteads').canUse).toBe(true);
  });

  it('Gift of Strength allows one Repeat up to the printed cost', () => {
    const state = testGame(['earth']);
    const done = answerAll(castInnate(state, 'innate_gift_of_strength', 'p_1', { sun: 2, earth: 3, plant: 2 }), testRng(1));
    expect(done.players[0].repeatableCards).toEqual([expect.objectContaining({ cardId: '*', maxCost: 3 })]);
  });
});

describe('Innate speed and shared Powers', () => {
  it('Lead the Furious Assault may be Fast with 4 Air', () => {
    const state = testGame(['thunderspeaker']);
    state.phase = 'fast_powers';
    const player = state.players[0];
    player.bonusElements = { sun: 2, fire: 1 };
    expect(getPowerAvailability(state, player, 'innate', 'innate_lead_furious_assault').canUse).toBe(false);
    player.bonusElements = { sun: 2, fire: 1, air: 4 };
    expect(getPowerAvailability(state, player, 'innate', 'innate_lead_furious_assault').canUse).toBe(true);
  });

  it('Entwined Power lets the target choose its deck and draft first', () => {
    const state = testGame(['river', 'earth']);
    const asked = castCard(state, 'entwined_power', 'p_2');
    expect(asked.pending).toMatchObject({ type: 'choose_option', playerId: 'p_2' });
    const draft = selectChooseOption(asked, 'minor');
    expect(draft.pending).toMatchObject({ type: 'gain_power_draft', playerId: 'p_2' });
    expect(draft.players[0].entwinedWith).toEqual(['p_2']);
    const done = answerAll(draft, testRng(5));
    expect(done.players[1].hand.length + done.players[1].discard.length).toBeGreaterThan(state.players[1].hand.length);
  });
});

describe('every base Power and Innate finishes', () => {
  const basePowers = [...Object.keys(MINOR_POWERS), ...Object.keys(MAJOR_POWERS)];
  const spirits: SpiritId[] = ['lightning', 'river', 'earth', 'shadows', 'thunderspeaker', 'green'];

  it.each(spirits)('%s Powers and Innates', spiritId => {
    for (let seed = 1; seed <= 3; seed++) {
      const base = testGame([spiritId, 'river'], { seed });
      const rng = testRng(seed * 7);
      for (const land of Object.values(base.lands)) {
        for (const type of ['explorer', 'town', 'city'] as const) if (rng() < 0.4) land.invaders.push(unit(`x${base.nextUnitSeq++}`, type));
        land.dahan += Math.floor(rng() * 2);
        if (rng() < 0.3) land.blight = 1;
        if (rng() < 0.4) land.presence.p_1 = 1 + Math.floor(rng() * 2);
      }
      base.blightPool = 30;
      const ids = [...base.players[0].hand, ...spiritInnates(spiritId).map(p => p.id), ...basePowers.filter((_, i) => i % 6 === spirits.indexOf(spiritId))];
      for (const id of ids) {
        const state = structuredClone(base);
        const player = state.players[0];
        player.bonusElements = seed === 1 ? {} : everyElement(seed === 2 ? 3 : 6);
        player.energy = 20;
        const innate = id.startsWith('innate_');
        if (!innate) player.played = [id];
        state.phase = 'slow_powers';
        if (!getPowerAvailability(state, player, innate ? 'innate' : 'card', id).canUse) {
          state.phase = 'fast_powers';
          if (!getPowerAvailability(state, player, innate ? 'innate' : 'card', id).canUse) continue;
        }
        const begun = beginUsePower(state, 'p_1', innate ? 'innate' : 'card', id);
        const p = begun.pending;
        if (p?.type !== 'target_power') continue;
        const targets = p.targetDef.targetType === 'land' ? p.validLandIds : p.validPlayerIds;
        if (!targets.length) continue;
        const done = answerAll(confirmPowerTarget(begun, targets[Math.floor(rng() * targets.length)]), rng);
        expect(done.stats.powersUsed, id).toBeGreaterThan(0);
        // A self-repeat on Repeat cards is a choice, and skipping it must work too.
        if (done.pending?.type === 'repeat_power') expect(chooseRepeatPowerCard(done, id)).toBeTruthy();
      }
    }
  });
});

describe('whole games with the base Spirits', () => {
  it.each([[['thunderspeaker', 'green']], [['lightning', 'shadows', 'earth']]] as [SpiritId[]][])('%s play to an end', spirits => {
    for (let seed = 1; seed <= 3; seed++) {
      const done = playOut(testGame(spirits, { seed }), testRng(seed * 101));
      expect(done.winner).toBeTruthy();
    }
  });
});
