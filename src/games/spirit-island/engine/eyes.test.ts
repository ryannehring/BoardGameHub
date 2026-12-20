import { describe, expect, it } from 'vitest';
import { getMaxCardPlays, getMaxEnergyPerTurn, getPlayerElements } from './coreOps';
import {
  beginUsePower, chooseGrowthOption, confirmPowerTarget, createGame, finishGatherTokens,
  finishPushTokens, gatherOneToken, placePresenceOnLand, pushOneToken, selectChooseOption,
  selectPresenceTrack,
} from './gameEngine';
import { SPIRITS } from './spirits';
import { GameState } from './types';

function setup() {
  return createGame({
    players: [
      { name: 'Eyes', spiritId: 'eyes', boardId: 'A' },
      { name: 'River', spiritId: 'river', boardId: 'B' },
    ],
    useBlightedIslandCard: true,
  }, () => 0.4);
}

function useCard(state: GameState, id: string, target: string) {
  state.players[0].played = [id];
  const begun = beginUsePower(state, 'p_1', 'card', id);
  expect(begun.pending?.type).toBe('target_power');
  return confirmPowerTarget(begun, target);
}

describe('Eyes Watch from the Trees', () => {
  it('sets up its four cards and sacred site and pays track income after the second Presence placement', () => {
    expect(SPIRITS.eyes?.name).toBe('Eyes Watch from the Trees');
    let state = setup();
    expect(state.players[0].energy).toBe(0);
    expect(state.players[0].hand).toEqual(['boon_of_watchful_guarding', 'eerie_noises_and_moving_trees', 'mysterious_abductions', 'whispered_guidance_through_the_night']);
    expect(Object.values(state.lands).filter(l => l.presence.p_1).map(l => [l.id, l.presence.p_1])).toEqual([['A-8', 2]]);
    state = chooseGrowthOption(state, 'p_1', 'eyes_g2');
    expect(state.pending).toMatchObject({type: 'place_presence', range: 2});
    state = selectPresenceTrack(state, 'energy');
    state = placePresenceOnLand(state, 'A-5');
    expect(state.pending).toMatchObject({type: 'place_presence', range: 0});
    expect(state.players[0].energy).toBe(0);
    state = selectPresenceTrack(state, 'energy');
    state = placePresenceOnLand(state, 'A-5');
    expect(state.players[0].energy).toBe(2);
    state.players[0].energyTrackRevealed = 6;
    state.players[0].playsTrackRevealed = 5;
    expect(getMaxEnergyPerTurn(state.players[0])).toBe(3);
    expect(getMaxCardPlays(state.players[0])).toBe(3);
    expect(getPlayerElements(state.players[0])).toMatchObject({moon:1, air:1, plant:2});
  });

  it.each([[1,0,2,1,2],[2,0,3,1,4],[2,2,4,3,6],[3,3,5,5,12]])(
    'resolves the highest innate tier for %i Moon, %i Air and %i Plant', (moon,air,plant,fear,defend) => {
      let state = setup();
      state.phase = 'fast_powers';
      state.players[0].bonusElements = {moon,air,plant};
      state.lands['A-7'].dahan = 1;
      state = beginUsePower(state, 'p_1', 'innate', 'innate_mischief_and_sabotage');
      expect(state.pending).toMatchObject({type:'target_power'});
      expect(state.pending?.type === 'target_power' && state.pending.validLandIds).toContain('A-8');
      expect(state.pending?.type === 'target_power' && state.pending.validLandIds).not.toContain('A-1');
      state = confirmPowerTarget(state, 'A-8');
      expect(state.lands['A-8'].defend).toBe(defend);
      expect(state.totalFearGenerated).toBe(fear);
      expect(state.pending).toMatchObject({type:'gather_tokens',playerId:'p_1',maxCount:1,targetLandId:'A-8'});
      state = gatherOneToken(state, 'A-7', 'dahan');
      expect(state.lands['A-8'].dahan).toBe(1);
      expect(state.pending).toBeNull();
    });

  it('lets the caster pick a land with the target spirit’s Presence and the target decide whether to pay', () => {
    let state = setup();
    state.phase = 'fast_powers';
    state.players[1].energy = 1;
    state.lands['B-1'].presence.p_2 = 1;
    state.lands['B-2'].dahan = 1;
    state = useCard(state, 'boon_of_watchful_guarding', 'p_2');
    expect(state.pending).toMatchObject({type:'choose_option',playerId:'p_1'});
    expect(selectChooseOption(state, 'A-8')).toBe(state);
    state = selectChooseOption(state, 'B-1');
    expect(state.pending).toMatchObject({type:'choose_option',playerId:'p_2'});
    const paid = selectChooseOption(state, 'pay');
    expect(paid.lands['B-1'].defend).toBe(8);
    expect(paid.players[1].energy).toBe(0);
    expect(paid.pending).toMatchObject({type:'gather_tokens',playerId:'p_1'});
    const free = selectChooseOption(state, 'free');
    expect(free.lands['B-1'].defend).toBe(4);
    expect(free.players[1].energy).toBe(1);
    expect(finishGatherTokens(free).pending).toBeNull();
  });

  it('applies the Boon without a payment prompt when the target has no energy', () => {
    let state = setup();
    state.phase = 'fast_powers';
    state = useCard(state, 'boon_of_watchful_guarding', 'p_1');
    expect(state.lands['A-8'].defend).toBe(4);
    expect(state.pending).toMatchObject({type:'gather_tokens',playerId:'p_1'});
  });

  it('creates fear and deals one damage with Mysterious Abductions', () => {
    let state = setup();
    state.phase = 'fast_powers';
    state.lands['A-8'].invaders = [{id:'lone',type:'explorer',damage:0}];
    state = useCard(state, 'mysterious_abductions', 'A-8');
    expect(state.lands['A-8'].invaders).toEqual([]);
    expect(state.totalFearGenerated).toBe(1);
  });

  it('gives two fear and lets the player push explorers and towns but never a city', () => {
    let state = setup();
    state.phase = 'slow_powers';
    state.lands['A-8'].invaders.push({id:'city',type:'city',damage:0});
    state = useCard(state, 'eerie_noises_and_moving_trees', 'A-8');
    expect(state.totalFearGenerated).toBe(2);
    expect(state.pending).toMatchObject({type:'push_tokens',allowedTypes:['explorer','town'],maxCount:2});
    expect(pushOneToken(state, 'city', 'A-7')).toBe(state);
    state = pushOneToken(state, 'town', 'A-7');
    state = finishPushTokens(state);
    expect(state.lands['A-7'].invaders.some(u => u.type === 'town')).toBe(true);
  });

  it('targets from Jungle, then checks fear after Whispered Guidance finishes gathering', () => {
    let state = setup();
    state.phase = 'slow_powers';
    state.lands['B-1'].presence.p_1 = 1;
    state.players[0].played = ['whispered_guidance_through_the_night'];
    state = beginUsePower(state, 'p_1', 'card', 'whispered_guidance_through_the_night');
    expect(state.pending?.type === 'target_power' && state.pending.validLandIds).not.toContain('B-1');
    state = confirmPowerTarget(state, 'A-8');
    expect(state.pending).toMatchObject({type:'gather_tokens',maxCount:3});
    expect(finishGatherTokens(state).totalFearGenerated).toBe(0);
    state = gatherOneToken(state, 'A-7', 'dahan');
    expect(finishGatherTokens(state).totalFearGenerated).toBe(1);
  });

  it('gathers for a single-land drafted Defend power, including a chosen Defend option, once per use', () => {
    let state = setup();
    state.phase = 'fast_powers';
    state = useCard(state, 'sap_the_strength', 'A-8');
    expect(state.pending).toMatchObject({type:'gather_tokens', targetLandId:'A-8'});
    state = finishGatherTokens(state);
    state.players[0].bonusElements.water = 2;
    state.lands['A-8'].blight = 1;
    state = useCard(state, 'natures_resilience', 'A-8');
    expect(state.pending?.type).toBe('choose_option');
    expect(selectChooseOption(state, 'blight').pending).toBeNull();
    expect(selectChooseOption(state, 'defend').pending?.type).toBe('gather_tokens');
  });

  it('waits for the whole power, including pushing a Dahan, before offering the special Gather', () => {
    let state = setup();
    state.phase = 'fast_powers';
    for (const land of Object.values(state.lands)) land.dahan = 0;
    state.lands['A-8'].dahan = 1;
    state.lands['A-8'].invaders = [];
    state.players[0].bonusElements = {sun:3, plant:3, earth:3, animal:3};
    state = useCard(state, 'the_trees_and_stones_speak_of_war', 'A-8');
    expect(state.pending?.type).toBe('push_tokens');
    expect(finishPushTokens(state).pending).toBeNull();
    state = pushOneToken(state, 'dahan', 'A-7');
    if (state.pending?.type === 'push_tokens') state = finishPushTokens(state);
    expect(state.pending).toMatchObject({type:'gather_tokens',maxCount:1});
    state = gatherOneToken(state, 'A-7', 'dahan');
    expect(state.lands['A-8'].dahan).toBe(1);
  });

  it('does not gather for Encompassing Ward or a different spirit’s Defend', () => {
    let state = setup();
    state.phase = 'fast_powers';
    state = useCard(state, 'encompassing_ward', 'p_1');
    expect(state.pending).toBeNull();
    state.players[1].played = ['sap_the_strength'];
    state = beginUsePower(state, 'p_2', 'card', 'sap_the_strength');
    const target = state.pending?.type === 'target_power' ? state.pending.validLandIds[0] : '';
    state = confirmPowerTarget(state, target);
    expect(state.pending).toBeNull();
  });

  it('retargets a threshold repeat after the first Gather and offers one Gather for each Defend', () => {
    let state = setup();
    state.phase = 'fast_powers';
    state.players[0].bonusElements = {air: 3, water: 3, animal: 2};
    const id = 'winds_of_rust_and_atrophy';
    state.players[0].repeatableCards = [{cardId: id}];
    state = useCard(state, id, 'A-8');
    expect(state.lands['A-8'].defend).toBe(6);
    expect(state.pending?.type).toBe('gather_tokens');
    state = finishGatherTokens(state);
    // Replace 1 Town or City: the player chooses, even when only one kind is here.
    if (state.pending?.type === 'choose_option') state = selectChooseOption(state, 'town');
    expect(state.pending).toMatchObject({type: 'target_power', powerId: id});
    state = confirmPowerTarget(state, 'A-5');
    expect(state.lands['A-8'].defend).toBe(6);
    expect(state.lands['A-5'].defend).toBe(6);
    expect(state.pending).toMatchObject({type:'gather_tokens', targetLandId: 'A-5'});
    state = finishGatherTokens(state);
    while (state.pending?.type === 'choose_option') state = selectChooseOption(state, state.pending.options.find(o => !o.disabled)!.id);
    expect(state.pending).toBeNull();
    expect(state.players[0].repeatableCards).toEqual([{cardId: id}]);
  });
});

