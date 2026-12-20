import { describe, expect, it } from 'vitest';
import { nextStateRandom } from '../../../hub/random';
import { BRANCH_AND_CLAW_BLIGHT, BRANCH_AND_CLAW_FEARS, BRANCH_AND_CLAW_MAJORS, BRANCH_AND_CLAW_POWERS } from './branchAndClaw';
import { addBlightToLand, countMovable, getMaxCardPlays } from './coreOps';
import { queuePowerScript, settleEffects } from './branchAndClawEffects';
import {
  advanceFromPowersPhase, assignDamageToUnit, autoOptimizeRemainingDamage, beginUsePower, chooseBlightCascadeLand,
  chooseDestroyPresenceLand, chooseEffectLand, chooseFearLand, chooseGrowthOption, chooseLandRushLand, choosePowerDeck,
  chooseRepeatPowerCard, confirmChooseElements, confirmPowerTarget, createGame, draftPowerCard, finishGatherTokens,
  finishPushTokens, forgetPowerCard, gatherOneToken, getPowerAvailability, placePresenceOnLand, pushOneToken, selectChooseOption,
  selectReclaimOneCard, skipRepeatPower, stepInvaderPhase, toggleChooseElement, togglePlayCard, togglePlayerReady,
} from './gameEngine';
import { ALL_POWERS } from './powers';
import { SPIRITS } from './spirits';
import { ALL_ELEMENTS, type GameState, type InvaderUnit, type SpiritId } from './types';

function createRng(seed: number): () => number {
  const holder = { seed, rng: seed >>> 0 };
  return () => nextStateRandom(holder);
}

const NEW_POWERS = { ...BRANCH_AND_CLAW_POWERS, ...BRANCH_AND_CLAW_MAJORS };

function game(seed = 7, spirits: SpiritId[] = ['river'], prussiaLevel: 0 | null = null): GameState {
  return createGame({
    players: spirits.map((spiritId, i) => ({ name: `P${i + 1}`, spiritId, boardId: (['A', 'B', 'C', 'D'] as const)[i] })),
    useBlightedIslandCard: true, useBranchAndClawPowers: true, prussiaLevel, seed,
  });
}

const unit = (id: string, type: InvaderUnit['type'], extra: Partial<InvaderUnit> = {}): InvaderUnit => ({ id, type, damage: 0, ...extra });

/** One random legal answer to whatever the table is asking. */
function answer(state: GameState, rng: () => number): GameState {
  const pick = <T,>(items: T[]): T => items[Math.floor(rng() * items.length)];
  const p = state.pending!;
  switch (p.type) {
    case 'choose_option': return selectChooseOption(state, pick(p.options.filter(o => !o.disabled)).id);
    case 'choose_effect_land': return chooseEffectLand(state, p.skipLabel && rng() < 0.2 ? '' : pick(p.validLandIds));
    case 'choose_fear_land': return chooseFearLand(state, pick(p.validLandIds));
    case 'blight_cascade': return chooseBlightCascadeLand(state, pick(p.validLandIds.filter(id => state.lands[id])));
    case 'destroy_presence': return chooseDestroyPresenceLand(state, pick(p.validLandIds.filter(id => state.lands[id].presence[p.playerId])));
    case 'place_presence': return placePresenceOnLand(state, pick(p.validLandIds));
    case 'assign_damage': return rng() < 0.5 ? autoOptimizeRemainingDamage(state) : assignDamageToUnit(state, pick(state.lands[p.landId].invaders).id);
    case 'push_tokens': {
      const types = p.allowedTypes.filter(t => countMovable(state.lands[p.sourceLandId], t) > 0);
      if (!types.length || (!p.required && rng() < 0.2)) return finishPushTokens(state);
      return pushOneToken(state, pick(types), pick(p.destLandIds ?? state.lands[p.sourceLandId].adjacentLandIds));
    }
    case 'gather_tokens': {
      const moves = state.lands[p.targetLandId].adjacentLandIds.flatMap(id => p.allowedTypes.filter(t => countMovable(state.lands[id], t) > 0).map(t => ({ id, t })));
      if (!moves.length || (!p.required && rng() < 0.2)) return finishGatherTokens(state);
      const move = pick(moves);
      return gatherOneToken(state, move.id, move.t);
    }
    case 'gain_power_deck': return choosePowerDeck(state, rng() < 0.5 ? 'minor' : 'major');
    case 'gain_power_draft': return draftPowerCard(state, pick(p.options));
    case 'forget_power': {
      const player = state.players.find(x => x.id === p.playerId)!;
      return forgetPowerCard(state, pick([...player.hand, ...player.discard, ...player.played]));
    }
    case 'reclaim_one': return selectReclaimOneCard(state, pick(state.players.find(x => x.id === p.playerId)!.discard));
    case 'target_power': return confirmPowerTarget(state, pick(p.targetDef.targetType === 'land' ? p.validLandIds : p.validPlayerIds));
    case 'prussia_land_rush': return chooseLandRushLand(state, pick(p.validLandIds));
    case 'choose_elements': {
      let next = state;
      for (const el of ALL_ELEMENTS.slice(0, p.count)) next = toggleChooseElement(next, el);
      return confirmChooseElements(next);
    }
    case 'repeat_power': {
      const played = state.players.find(x => x.id === p.targetPlayerId)!.played.filter(id => ALL_POWERS[id].cost <= p.maxCost);
      return played.length && rng() < 0.7 ? chooseRepeatPowerCard(state, pick(played)) : skipRepeatPower(state);
    }
    case 'effect_step': throw new Error('An effect step reached a player.');
  }
}

function check(state: GameState) {
  const problems: string[] = [];
  if (state.pending?.type === 'effect_step') problems.push('an effect step is showing');
  for (const land of Object.values(state.lands)) {
    const counts = [land.dahan, land.blight, land.beasts ?? 0, land.disease ?? 0, land.wilds ?? 0, land.dahanDamage, ...land.invaders.map(u => u.strife ?? 0)];
    if (counts.some(n => !(n >= 0))) problems.push(`${land.id} has impossible pieces: ${counts}`);
    if (land.adjacentLandIds.some(id => !state.lands[id])) problems.push(`${land.id} borders a missing land`);
  }
  if (state.players.some(player => !(player.energy >= 0))) problems.push('negative Energy');
  expect(problems).toEqual([]);
}

function settle(state: GameState, rng: () => number): GameState {
  for (let i = 0; state.pending && !state.winner; i++) {
    if (i > 400) throw new Error(`stuck on ${JSON.stringify(state.pending).slice(0, 300)}`);
    // Saves and LAN rooms send plain JSON, so every step starts from a reloaded copy.
    state = JSON.parse(JSON.stringify(state)) as GameState;
    const next = answer(state, rng);
    if (next === state) throw new Error(`ignored answer to ${JSON.stringify(state.pending).slice(0, 300)}`);
    state = next;
    check(state);
  }
  if (!state.winner) expect(state.pendingQueue).toEqual([]);
  return state;
}

/** Casts a card on a chosen land (or Spirit) and returns the state at its first choice. */
function cast(state: GameState, cardId: string, target: string, elements: GameState['players'][0]['bonusElements'] = {}): GameState {
  const next = structuredClone(state);
  next.players[0].played = [cardId];
  next.players[0].bonusElements = elements;
  next.phase = ALL_POWERS[cardId].speed === 'fast' ? 'fast_powers' : 'slow_powers';
  const begun = beginUsePower(next, 'p_1', 'card', cardId);
  const done = confirmPowerTarget(begun, target);
  expect(done, `${cardId} cannot target ${target}`).not.toBe(begun);
  return done;
}

const allElements = (n: number) => Object.fromEntries(ALL_ELEMENTS.map(el => [el, n]));

describe('Branch & Claw setup', () => {
  it('starts each board with Disease in land 2 and Beasts in its first land without printed pieces', () => {
    const plain = createGame({ players: [{ name: 'P', spiritId: 'river', boardId: 'A' }], useBlightedIslandCard: true, seed: 7 });
    expect(Object.values(plain.lands).some(land => land.beasts || land.disease)).toBe(false);
    const state = game(7, ['river', 'lightning']);
    for (const board of state.boards) {
      const lands = Object.values(state.lands).filter(land => land.boardId === board);
      expect(lands.filter(land => land.disease).map(land => land.landNumber)).toEqual([2]);
      expect(lands.filter(land => land.beasts)).toHaveLength(1);
    }
  });

  it('keeps its Fear and Blight cards out of games without it', () => {
    for (let seed = 1; seed < 30; seed++) {
      const plain = createGame({ players: [{ name: 'P', spiritId: 'river', boardId: 'A' }], useBlightedIslandCard: true, seed });
      expect(plain.fearDeck.some(id => id in BRANCH_AND_CLAW_FEARS)).toBe(false);
      expect(plain.blightCardId! in BRANCH_AND_CLAW_BLIGHT).toBe(false);
    }
  });
});

describe('every Branch & Claw card resolves from any position', () => {
  const crowded = (seed: number, spirits: SpiritId[]) => {
    const rng = createRng(seed * 977 + 5);
    const state = game(seed, spirits);
    for (const land of Object.values(state.lands)) {
      for (const type of ['explorer', 'town', 'city'] as const) {
        for (let n = Math.floor(rng() * 3); n > 0; n--) land.invaders.push(unit(`x${state.nextUnitSeq++}`, type, rng() < 0.3 ? { strife: 1 + Math.floor(rng() * 2) } : {}));
      }
      land.dahan = Math.floor(rng() * 4);
      land.beasts = Math.floor(rng() * 3);
      land.disease = Math.floor(rng() * 2);
      land.wilds = Math.floor(rng() * 2);
      land.blight = Math.floor(rng() * 2);
      if (rng() < 0.5) land.presence.p_1 = 1 + Math.floor(rng() * 2);
    }
    state.blightPool = 40;
    state.terrorLevel = (1 + (seed % 3)) as 1 | 2 | 3;
    return { state, rng };
  };

  it.each(Object.keys(NEW_POWERS))('%s', id => {
    for (let seed = 1; seed <= 24; seed++) {
      const { state, rng } = crowded(seed, seed % 2 ? ['eyes', 'thunderspeaker'] : ['river']);
      const player = state.players[0];
      player.played = [id];
      player.energy = seed % 6;
      player.bonusElements = seed % 3 ? allElements(4) : {};
      state.phase = ALL_POWERS[id].speed === 'fast' ? 'fast_powers' : 'slow_powers';
      const begun = beginUsePower(state, 'p_1', 'card', id);
      const p = begun.pending;
      if (p?.type !== 'target_power' || (p.targetDef.targetType === 'land' && !p.validLandIds.length)) continue;
      const done = settle(begun, rng);
      expect(done.stats.powersUsed).toBeGreaterThan(0);
    }
  });

  it.each(Object.keys(BRANCH_AND_CLAW_FEARS))('Fear card %s at every Terror Level', id => {
    for (let seed = 1; seed <= 24; seed++) {
      const { state, rng } = crowded(seed, ['river', 'earth']);
      state.phase = 'invader_phase';
      state.invaderSubPhase = 'fear';
      state.earnedFearCards = [id, 'demoralized'];
      const done = settle(stepInvaderPhase(state), rng);
      if (!done.winner) expect(done.discardedFearCards).toEqual([id, 'demoralized']);
    }
  });

  it.each(Object.keys(BRANCH_AND_CLAW_BLIGHT))('Blight card %s', id => {
    for (let seed = 1; seed <= 12; seed++) {
      const { state, rng } = crowded(seed, ['river', 'earth', 'green']);
      state.blightPool = 1;
      state.blightCardId = id;
      addBlightToLand(state, 'A-4');
      const done = settle(settleEffects(state), rng);
      expect(done.isBlightedIsland).toBe(true);
    }
  });
});

describe('whole games with Branch & Claw', () => {
  it.each([[['river']], [['lightning', 'green']], [['eyes', 'shadows', 'earth']]] as [SpiritId[]][])('%s play to an end', spirits => {
    for (let seed = 1; seed <= 12; seed++) {
      const rng = createRng(seed * 31);
      let state = game(seed, spirits, seed % 2 ? 0 : null);
      for (let i = 0; !state.winner; i++) {
        expect(i, `${state.phase} ${state.invaderSubPhase}`).toBeLessThan(3000);
        if (state.pending) { state = settle(state, rng); continue; }
        if (state.phase === 'spirit_phase') {
          const player = state.players.find(p => !p.readyForNextPhase)!;
          if (!player.growthDone) {
            const growth = SPIRITS[player.spiritId].growthOptions;
            state = chooseGrowthOption(state, player.id, growth[Math.floor(rng() * growth.length)].id);
            continue;
          }
          for (const id of [...player.hand]) state = togglePlayCard(state, player.id, id);
          state = togglePlayerReady(state, player.id);
        } else if (state.phase === 'invader_phase') {
          const next = stepInvaderPhase(state);
          expect(next).not.toBe(state);
          state = next;
        } else {
          let acted = false;
          for (const player of state.players) {
            for (const id of player.played) {
              if (!getPowerAvailability(state, player, 'card', id).canUse) continue;
              const begun = beginUsePower(state, player.id, 'card', id);
              const p = begun.pending;
              if (p?.type !== 'target_power' || (p.targetDef.targetType === 'land' && !p.validLandIds.length)) continue;
              state = begun;
              acted = true;
              break;
            }
            if (acted) break;
          }
          if (!acted) state = advanceFromPowersPhase(state);
        }
      }
      check(state);
    }
  });
});

describe('Strife, Beasts and the Invader Phase', () => {
  const ravaging = () => {
    const state = game();
    state.phase = 'invader_phase';
    state.invaderSubPhase = 'ravage';
    state.ravageCard = { id: 'w', stage: 1, terrain: 'wetlands', label: 'Wetlands' };
    const land = state.lands['A-5'];
    for (const other of Object.values(state.lands)) if (other.id !== land.id) other.invaders = [];
    state.lands['A-1'].invaders = [unit('keep', 'city')];
    land.dahan = 0;
    land.blight = 0;
    state.lands['A-1'].presence.p_1 = 1;
    return { state, land };
  };

  it('an Invader with Strife loses one Strife instead of dealing Damage', () => {
    const { state, land } = ravaging();
    land.invaders = [unit('c', 'city', { strife: 2 }), unit('e', 'explorer')];
    const next = stepInvaderPhase(state).lands[land.id];
    expect(next.blight).toBe(0);
    expect(next.invaders.find(u => u.id === 'c')?.strife).toBe(1);
  });

  it('Dahan survive longer under Promises of Protection', () => {
    const { state, land } = ravaging();
    land.invaders = [unit('c', 'city'), unit('c2', 'city')];
    land.dahan = 3;
    const plain = structuredClone(state);
    expect(stepInvaderPhase(plain).lands[land.id].dahan).toBe(0);
    land.dahanHealthBonus = 2;
    expect(stepInvaderPhase(state).lands[land.id].dahan).toBe(2);
  });

  it('Instruments of their own Ruin turns the Ravage on adjacent Invaders', () => {
    const { state, land } = ravaging();
    land.invaders = [unit('t', 'town')];
    land.dahan = 2;
    land.ravageTurnedBy = 'p_1';
    const near = state.lands[land.adjacentLandIds[0]];
    near.invaders = [unit('victim', 'town')];
    const next = stepInvaderPhase(state);
    expect(next.lands[near.id].invaders).toEqual([]);
    expect(next.lands[land.id]).toMatchObject({ dahan: 2, blight: 0 });
    expect(next.lands[land.id].invaders).toHaveLength(1);
  });

  it('Call to Trade turns the first Ravage into a Build', () => {
    const { state, land } = ravaging();
    land.invaders = [unit('e', 'explorer'), unit('e2', 'explorer')];
    land.ravageBecomesBuild = true;
    const next = stepInvaderPhase(state);
    expect(next.lands[land.id].blight).toBe(0);
    expect(next.lands[land.id].invaders.map(u => u.type)).toEqual(['explorer', 'explorer', 'town']);
  });

  it('Confounding Mists lets its caster Push a Town as it is built', () => {
    const { state, land } = ravaging();
    state.invaderSubPhase = 'build';
    state.buildCard = state.ravageCard;
    land.invaders = [unit('e', 'explorer')];
    land.mistsBy = 'p_1';
    const next = stepInvaderPhase(state);
    expect(next.pending).toMatchObject({ type: 'push_tokens', sourceLandId: land.id, allowedTypes: ['town'] });
    expect(finishPushTokens(next).invaderSubPhase).toBe('explore');
  });

  it('asks which Explorer moves when one carries Strife', () => {
    const state = game();
    const land = state.lands['A-5'];
    land.invaders = [unit('calm', 'explorer'), unit('angry', 'explorer', { strife: 1 })];
    state.pending = { type: 'push_tokens', playerId: 'p_1', sourceLandId: 'A-5', allowedTypes: ['explorer'], maxCount: 1, movedCount: 0, title: 'Push' };
    const to = land.adjacentLandIds[0];
    const asked = pushOneToken(state, 'explorer', to);
    expect(asked.pending?.type).toBe('choose_option');
    const moved = selectChooseOption(asked, 'angry');
    expect(moved.lands[to].invaders.map(u => u.id)).toContain('angry');
    expect(moved.lands['A-5'].invaders.map(u => u.id)).toEqual(['calm']);
    expect(moved.pending).toBeNull();
  });

  it('Quarantine keeps Explorers off the coast', () => {
    const state = game();
    state.phase = 'invader_phase';
    state.invaderSubPhase = 'explore';
    state.exploreSkipsCoastal = true;
    state.invaderDeck = [{ id: 'c', stage: 2, terrain: 'coastal', label: 'Coastal' }];
    const before = Object.values(state.lands).reduce((n, land) => n + land.invaders.length, 0);
    const after = stepInvaderPhase(state);
    expect(Object.values(after.lands).reduce((n, land) => n + land.invaders.length, 0)).toBe(before);
  });
});

describe('printed effects of individual cards', () => {
  const at = (setup: (land: GameState['lands'][string], state: GameState) => void, landId = 'A-5') => {
    const state = game();
    const land = state.lands[landId];
    land.presence.p_1 = 2;
    land.invaders = [];
    land.blight = 0;
    land.dahan = 0;
    land.beasts = 0;
    land.disease = 0;
    setup(land, state);
    return state;
  };

  it('Sea Monsters: 2 Fear and 3 Damage per Beasts, 1 Damage per Blight, then repeats at 3 Water 3 Animal', () => {
    const state = at(land => { land.beasts = 1; land.blight = 1; land.invaders = [unit('a', 'city'), unit('b', 'city'), unit('c', 'city')]; }, 'A-2');
    const next = cast(state, 'sea_monsters', 'A-2');
    expect(next.totalFearGenerated).toBe(4);
    expect(next.pending).toMatchObject({ type: 'assign_damage', totalDamage: 7 });
    const repeat = settle(cast(state, 'sea_monsters', 'A-2', { water: 3, animal: 3 }), createRng(3));
    expect(Object.values(repeat.lands).reduce((n, land) => n + (land.beasts ?? 0), 0)).toBe(Object.values(state.lands).reduce((n, land) => n + (land.beasts ?? 0), 0) + 2);
  });

  it('Smothering Infestation adds Disease, then 2 Fear and 3 Damage in Wetlands', () => {
    const next = cast(at(land => { land.invaders = [unit('a', 'city')]; }), 'smothering_infestation', 'A-5');
    expect(next.lands['A-5'].terrain).toBe('wetlands');
    expect(next.lands['A-5']).toMatchObject({ disease: 1, invaders: [] });
    expect(next.totalFearGenerated).toBe(4);
  });

  it('Manifest Incarnation counts Fear before removing pieces, then Ravages', () => {
    const next = cast(at(land => { land.invaders = [unit('a', 'city'), unit('b', 'city'), unit('t', 'town'), unit('e', 'explorer')]; }), 'manifest_incarnation', 'A-5');
    expect(next.totalFearGenerated).toBe(6 + 3 + 2);
    expect(next.lands['A-5'].invaders).toHaveLength(1);
    expect(next.lands['A-5'].blight).toBe(1);
  });

  it('Twisted Flowers only removes Invaders from Terror Level 2', () => {
    const state = at(land => { land.invaders = [unit('a', 'town'), unit('b', 'town')]; });
    const low = settle(cast(state, 'twisted_flowers_murmur_ultimatums', 'A-5'), createRng(1));
    expect(low.lands['A-5'].invaders).toHaveLength(2);
    state.terrorLevel = 2;
    expect(settle(cast(state, 'twisted_flowers_murmur_ultimatums', 'A-5'), createRng(1)).lands['A-5'].invaders).toHaveLength(0);
  });

  it('Fire and Flood hits two lands and places each bonus where the player chooses', () => {
    const state = at((land, s) => {
      land.invaders = [unit('a', 'city')];
      for (const id of land.adjacentLandIds) s.lands[id].invaders = [unit('n' + id, 'city')];
    });
    const asked = cast(state, 'fire_and_flood', 'A-5', { fire: 3, water: 3 });
    expect(asked.pending?.type).toBe('choose_effect_land');
    const second = state.lands['A-5'].adjacentLandIds[0];
    const bonus = chooseEffectLand(asked, second);
    expect(bonus.pending).toMatchObject({ type: 'choose_effect_land', validLandIds: ['A-5', second] });
    const done = chooseEffectLand(chooseEffectLand(bonus, second), 'A-5');
    expect(done.pending).toBeNull();
    expect(done.lands['A-5'].invaders).toEqual([]);
    expect(done.lands[second].invaders).toEqual([]);
  });

  it('Pent-Up Calamity trades tokens for Fear and Damage', () => {
    const state = at(land => { land.beasts = 1; land.wilds = 1; land.invaders = [unit('a', 'city'), unit('b', 'city'), unit('c', 'city')]; });
    let next = selectChooseOption(cast(state, 'pent_up_calamity', 'A-5'), 'remove');
    next = selectChooseOption(next, 'beasts');
    next = selectChooseOption(next, 'wilds');
    expect(next.lands['A-5']).toMatchObject({ beasts: 0, wilds: 0 });
    expect(next.totalFearGenerated).toBe(2);
    expect(next.pending).toMatchObject({ type: 'assign_damage', totalDamage: 6 });
  });

  it('Cast Down into the Briny Deep sinks a board and everything on it', () => {
    const state = game(7, ['river', 'lightning']);
    state.lands['B-1'].presence.p_1 = 2;
    state.lands['B-2'].blight = 1;
    const pool = state.blightPool;
    state.lands['A-4'].presence.p_2 = 1;
    for (const land of Object.values(state.lands)) if (land.boardId === 'A') land.invaders.push(unit('k' + land.id, 'city'));
    const next = cast(state, 'cast_down_into_the_briny_deep', 'B-1', allElements(4));
    expect(next.winner).toBeNull();
    expect(next.boards).toEqual(['A']);
    expect(Object.values(next.lands).every(land => land.boardId === 'A')).toBe(true);
    expect(next.blightPool).toBe(pool);
    check(next);
  });

  it('Unlock the Gates lets the Spirit play the kept Major for half its cost with every threshold met', () => {
    const state = at((_land, s) => { s.players[0].energy = 10; s.players[0].growthDone = true; s.majorDeck = ['volcanic_eruption', 'sea_monsters', ...s.majorDeck.filter(id => id !== 'volcanic_eruption' && id !== 'sea_monsters')]; });
    let next = cast(state, 'unlock_the_gates_of_deepest_power', 'p_1', allElements(2));
    expect(next.pending).toMatchObject({ type: 'gain_power_draft', options: ['volcanic_eruption', 'sea_monsters'], keepAll: true });
    next = draftPowerCard(next, 'sea_monsters');
    expect(next.pending?.type).toBe('choose_option');
    next = selectChooseOption(next, 'pay');
    expect(next.players[0].energy).toBe(7);
    expect(next.players[0].played).toContain('sea_monsters');
    expect(next.players[0].thresholdCards).toEqual(['sea_monsters']);
  });

  it('Scour the Land may be Fast with 3 Air', () => {
    const state = game();
    state.phase = 'fast_powers';
    const player = state.players[0];
    player.played = ['scour_the_land'];
    expect(getPowerAvailability(state, player, 'card', 'scour_the_land').canUse).toBe(false);
    player.bonusElements = { air: 2 };
    expect(getPowerAvailability(state, player, 'card', 'scour_the_land').canUse).toBe(true);
  });

  it('Sky Stretches to Shore lets one Fast Power resolve in the Slow phase', () => {
    const state = cast(game(), 'sky_stretches_to_shore', 'p_1');
    state.phase = 'slow_powers';
    const player = state.players[0];
    player.played.push('cycles_of_time_and_tide');
    expect(getPowerAvailability(state, player, 'card', 'cycles_of_time_and_tide').canUse).toBe(true);
    player.flexSpeedUsed = 1;
    expect(getPowerAvailability(state, player, 'card', 'cycles_of_time_and_tide').canUse).toBe(false);
  });

  it('Back Against the Wall adds a card play; Aid from Lesser Spirits stays in play without using one', () => {
    const wall = game();
    const before = getMaxCardPlays(wall.players[0]);
    wall.blightPool = 1;
    wall.blightCardId = 'back_against_the_wall';
    wall.lands['A-4'].blight = 0;
    addBlightToLand(wall, 'A-4');
    expect(getMaxCardPlays(settleEffects(wall).players[0])).toBe(before + 1);

    const aid = game();
    aid.blightPool = 1;
    aid.blightCardId = 'aid_from_lesser_spirits';
    aid.lands['A-4'].blight = 0;
    addBlightToLand(aid, 'A-4');
    let state = settle(settleEffects(aid), createRng(2));
    const card = state.players[0].aidCard!;
    expect(ALL_POWERS[card].deck).toBe('minor');
    state.phase = 'slow_powers';
    state = advanceFromPowersPhase(state);
    expect(state.players[0].played).toEqual([card]);
    expect(togglePlayCard({ ...state, players: [{ ...state.players[0], growthDone: true }] }, 'p_1', card).players[0].played).toEqual([card]);
  });

  it('keeps a half-finished power through a save', () => {
    const state = at(land => { land.invaders = [unit('a', 'explorer'), unit('b', 'town')]; });
    const asked = cast(state, 'fire_in_the_sky', 'A-5');
    const reloaded = JSON.parse(JSON.stringify(asked)) as GameState;
    expect(selectChooseOption(reloaded, 'b').lands['A-5'].invaders[1].strife).toBe(1);
    const script = structuredClone(state);
    queuePowerScript(script, script.players[0], 'fire_in_the_sky', { landId: 'A-5' });
    expect(script.pending).toBeNull();
  });
});
