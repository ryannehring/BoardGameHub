import { describe, expect, it } from 'vitest';
import { beginUsePower, chooseLandRushLand, confirmPowerTarget, createGame, selectChooseOption, stepInvaderPhase } from './gameEngine';
import { ALL_POWERS } from './powers';
import type { GameState, LandState } from './types';

const cards = ['animated_wrackroot', 'fleshrot_fever', 'infested_aquifers', 'poisoned_dew', 'razor_sharp_undergrowth', 'renewing_rain'];

function setup(enabled?: boolean) {
  return createGame({
    players: [{name:'Eyes', spiritId:'eyes', boardId:'A'}],
    useBlightedIslandCard: true,
    useBranchAndClawPowers: enabled,
  }, () => 0.35);
}

function useCard(state: GameState, id: string, land: string) {
  state.players[0].played = [id];
  state.phase = ALL_POWERS[id].speed === 'fast' ? 'fast_powers' : 'slow_powers';
  const begun = beginUsePower(state, 'p_1', 'card', id);
  return confirmPowerTarget(begun, land);
}

function explorers(land: LandState) {
  return land.invaders.filter(unit => unit.type === 'explorer').length;
}

describe('optional Branch & Claw powers', () => {
  it('adds its Minor Powers only to games that choose the pack', () => {
    expect(setup().minorDeck).toHaveLength(36);
    expect(setup(false).minorDeck).toEqual(setup().minorDeck);
    const game = setup(true);
    expect(game.useBranchAndClawPowers).toBe(true);
    expect(game.minorDeck).toHaveLength(67);
    expect(setup().majorDeck).toHaveLength(22);
    expect(game.majorDeck).toHaveLength(43);
    for (const id of cards) {
      expect(setup().minorDeck).not.toContain(id);
      expect(game.minorDeck.filter(card => card === id)).toHaveLength(1);
      expect(ALL_POWERS[id].deck).toBe('minor');
    }
  });

  it('Fleshrot Fever adds one Fear and one Disease in a Jungle or Sands', () => {
    let state = setup(true);
    state = useCard(state, 'fleshrot_fever', 'A-8');
    expect(state.totalFearGenerated).toBe(1);
    expect(state.lands['A-8'].disease).toBe(1);
    const outOfTerrain = useCard(setup(true), 'fleshrot_fever', 'A-6');
    expect(outOfTerrain.lands['A-6'].disease).toBeUndefined();
  });

  it('Razor-Sharp Undergrowth destroys one Explorer and one Dahan, adds Wilds and Defend, and triggers Eyes', () => {
    let state = setup(true);
    const land = state.lands['A-8'];
    land.dahan = 2;
    land.invaders.push({id:'extra1',type:'explorer',damage:0}, {id:'extra2',type:'explorer',damage:0});
    const before = explorers(land);
    state = useCard(state,'razor_sharp_undergrowth',land.id);
    expect(explorers(state.lands[land.id])).toBe(before - 1);
    expect(state.lands[land.id]).toMatchObject({dahan:1, wilds:1, defend:2});
    expect(state.pending?.type).toBe('gather_tokens');
    const blighted = setup(true);
    blighted.lands['A-8'].blight = 1;
    expect(useCard(blighted, 'razor_sharp_undergrowth', 'A-8').lands['A-8'].wilds).toBeUndefined();
  });

  it('Renewing Rain returns Blight in Jungle or Sands; three Plant add Wilds even outside those terrains', () => {
    let state = setup(true);
    state.lands['A-8'].blight = 1;
    const pool = state.blightPool;
    state = useCard(state,'renewing_rain','A-8');
    expect(state.lands['A-8'].blight).toBe(0);
    expect(state.blightPool).toBe(pool+1);
    expect(state.lands['A-8'].wilds).toBeUndefined();
    const mountain = setup(true);
    mountain.players[0].bonusElements.plant = 2;
    mountain.lands['A-6'].blight = 1;
    expect(useCard(mountain,'renewing_rain','A-6').lands['A-6']).toMatchObject({blight:1,wilds:1});
  });

  it('Poisoned Dew destroys every Explorer in Jungle/Wetlands and only one elsewhere', () => {
    for (const [id, remaining] of [['A-8',0], ['A-6',2]] as const) {
      const state = setup(true);
      state.lands[id].invaders = [1,2,3].map(n => ({id: 'ex'+n,type:'explorer',damage:0}));
      expect(explorers(useCard(state, 'poisoned_dew', id).lands[id])).toBe(remaining);
    }
  });

  it('Animated Wrackroot offers its Fear/destruction and Wilds as separate choices', () => {
    const state = setup(true);
    state.lands['A-8'].invaders = [{id:'e',type:'explorer',damage:0}];
    const chosen = useCard(state,'animated_wrackroot','A-8');
    expect(chosen.pending?.type).toBe('choose_option');
    const wilds = selectChooseOption(chosen,'wilds');
    expect(wilds.lands['A-8'].wilds).toBe(1);
    expect(wilds.totalFearGenerated).toBe(0);
    expect(explorers(wilds.lands['A-8'])).toBe(1);
    const fear = selectChooseOption(chosen,'fear');
    expect(fear.totalFearGenerated).toBe(1);
    expect(explorers(fear.lands['A-8'])).toBe(0);
    expect(fear.lands['A-8'].wilds).toBeUndefined();
  });

  it('Infested Aquifers checks Disease for damage and terrain for the Fear/Disease option', () => {
    let state = setup(true);
    const land = state.lands['A-6'];
    land.presence.p_1 = 1;
    land.invaders = [{id:'town',type:'town',damage:0},{id:'explorer',type:'explorer',damage:0}];
    land.disease = 1;
    state = useCard(state, 'infested_aquifers', land.id);
    const spread = selectChooseOption(state,'disease');
    expect(spread.lands[land.id].disease).toBe(2);
    expect(spread.totalFearGenerated).toBe(1);
    const damage = selectChooseOption(state,'damage');
    expect(damage.lands[land.id].invaders).toEqual([{id:'town',type:'town',damage:1}]);
    expect(damage.lands[land.id].disease).toBe(1);
    const jungle = useCard(setup(true),'infested_aquifers','A-8');
    expect(selectChooseOption(jungle,'disease').lands['A-8'].disease).toBeUndefined();
  });

  it('spends one Disease only for an otherwise legal Build, preserves other tokens, and allows a later Build', () => {
    let state = setup(true);
    state.phase='invader_phase';
    state.buildCard = {id:'j',stage:1,terrain:'jungle',label:'Jungle'};
    state.lands['A-8'].disease = 2;
    state.lands['A-3'].disease = 1;
    state.lands['A-3'].invaders = [];
    state.lands['A-7'].disease = 1;
    const count = state.lands['A-8'].invaders.length;
    for (const left of [1,0]) {
      state.invaderSubPhase='build';
      state = stepInvaderPhase(state);
      expect(state.lands['A-8'].disease).toBe(left);
      expect(state.lands['A-8'].invaders).toHaveLength(count);
    }
    expect(state.lands['A-3'].disease).toBe(1);
    expect(state.lands['A-7'].disease).toBe(1);
    state.invaderSubPhase='build';
    expect(stepInvaderPhase(state).lands['A-8'].invaders).toHaveLength(count+1);
    state.lands['A-8'].skipInvaderActions=true;
    state.lands['A-8'].disease=1;
    expect(stepInvaderPhase(state).lands['A-8'].disease).toBe(1);
  });

  it('spends Wilds only when an Explorer could arrive and only on the matching terrain', () => {
    let state = setup(true);
    state.phase='invader_phase';
    state.invaderSubPhase='explore';
    for (const land of Object.values(state.lands)) land.invaders = [];
    for (const id of ['A-3','A-8','A-6']) state.lands[id].wilds=2;
    state.invaderDeck=[{id:'j',stage:1,terrain:'jungle',label:'Jungle'}];
    state = stepInvaderPhase(state);
    expect(state.lands['A-3'].wilds).toBe(1); // Coastal.
    expect(explorers(state.lands['A-3'])).toBe(0);
    expect(state.lands['A-8'].wilds).toBe(2); // Inland, no source.
    expect(state.lands['A-6'].wilds).toBe(2); // Mountain.
  });

  it('resolves a saved board with no new token or setting fields as before', () => {
    const state = setup();
    delete state.useBranchAndClawPowers;
    state.phase='invader_phase';
    state.invaderSubPhase='explore';
    state.invaderDeck=[{id:'j',stage:1,terrain:'jungle',label:'Jungle'}];
    const before = explorers(state.lands['A-3']);
    expect(explorers(stepInvaderPhase(JSON.parse(JSON.stringify(state))).lands['A-3'])).toBe(before+1);
  });

  it('respects the choice of wounded or healthy Dahan before the special Gather', () => {
    let state = setup(true);
    state.lands['A-8'].dahan = 2;
    state.lands['A-8'].dahanDamage = 1;
    state = useCard(state, 'razor_sharp_undergrowth', 'A-8');
    expect(state.pending).toMatchObject({type:'choose_option'});
    // Option ids count the wounded Dahan destroyed.
    for (const [choice, wound] of [['0', 1], ['1', 0]] as const) {
      const next = selectChooseOption(state, choice);
      expect(next.lands['A-8']).toMatchObject({dahan: 1, dahanDamage: wound, defend: 2, wilds: 1});
      expect(next.pending).toMatchObject({type:'gather_tokens', maxCount: 1});
    }
  });

  it('lets Land Rush add a Town before Wilds checks the Explore and preserves Disease for a Build', () => {
    let state = setup(true);
    state.prussiaLevel = 0;
    state.phase = 'invader_phase';
    state.invaderSubPhase = 'explore';
    for (const land of Object.values(state.lands)) land.invaders = [];
    state.lands['A-2'].invaders = [{id:'town', type:'town', damage:0}];
    state.lands['A-8'].wilds = 1;
    state.lands['A-8'].disease = 1;
    state.invaderDeck = [{id:'j2',stage:2,terrain:'jungle',label:'Jungle',hasEscalation:true}];
    state = stepInvaderPhase(state);
    expect(state.pending?.type).toBe('prussia_land_rush');
    state = chooseLandRushLand(state, 'A-8');
    expect(state.lands['A-8']).toMatchObject({wilds:0, disease:1});
    expect(state.lands['A-8'].invaders.map(unit => unit.type)).toEqual(['town']);
    expect(state.invaderSubPhase).toBe('advance');
  });
});

