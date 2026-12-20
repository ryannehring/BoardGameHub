import { expect } from 'vitest';
import { nextStateRandom } from '../../../hub/random';
import { countMovable, pushableUnits, strikable, unsetAnyElements } from './coreOps';
import {
  advanceFromPowersPhase, assignDamageToUnit, autoOptimizeRemainingDamage, beginAnyElement, beginRitual, beginUsePower,
  chooseBlightCascadeLand, chooseDestroyPresenceLand, chooseEffectLand, chooseFearLand, chooseGrowthOption, chooseLandRushLand,
  choosePowerDeck, chooseRepeatPowerCard, confirmChooseElements, confirmPowerTarget, createGame, draftPowerCard, finishGatherTokens,
  finishPushTokens, forgetPowerCard, gatherOneToken, getPowerAvailability, placePresenceOnLand, pushOneToken, selectChooseOption,
  selectPresenceTrack, selectReclaimOneCard, skipRepeatPower, stepInvaderPhase, toggleChooseElement, togglePlayCard, togglePlayerReady,
} from './gameEngine';
import { ALL_POWERS } from './powers';
import { spiritInnates, SPIRITS } from './spirits';
import { ALL_ELEMENTS, type GameConfig, type GameState, type InvaderUnit, type SpiritId } from './types';

// Random legal play for tests. Every step works on a reloaded JSON copy, as saves and LAN rooms do.

export function testRng(seed: number): () => number {
  const holder = { seed, rng: seed >>> 0 };
  return () => nextStateRandom(holder);
}

export function testGame(spirits: SpiritId[], options: Partial<GameConfig> = {}): GameState {
  return createGame({
    players: spirits.map((spiritId, i) => ({ name: `P${i + 1}`, spiritId, boardId: (['A', 'B', 'C', 'D'] as const)[i] })),
    useBlightedIslandCard: true, seed: 7, ...options,
  });
}

export const testUnit = (id: string, type: InvaderUnit['type'], extra: Partial<InvaderUnit> = {}): InvaderUnit => ({ id, type, damage: 0, ...extra });
export const everyElement = (n: number) => Object.fromEntries(ALL_ELEMENTS.map(el => [el, n]));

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
    case 'place_presence': return placePresenceOnLand(rng() < 0.5 ? selectPresenceTrack(state, 'plays') : state, pick(p.validLandIds));
    case 'assign_damage': return rng() < 0.5 ? autoOptimizeRemainingDamage(state) : assignDamageToUnit(state, pick(strikable(state, state.lands[p.landId])).id);
    case 'push_tokens': {
      const land = state.lands[p.sourceLandId];
      const types = p.allowedTypes.filter(t => p.unitIds ? pushableUnits(land, p).some(u => u.type === t) : countMovable(land, t) > 0);
      if (!types.length || (!p.required && rng() < 0.2)) return finishPushTokens(state);
      return pushOneToken(state, pick(types), pick(p.destLandIds ?? land.adjacentLandIds));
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
      const first = Math.floor(rng() * 5);
      for (const el of ALL_ELEMENTS.slice(first, first + p.count)) next = toggleChooseElement(next, el);
      return confirmChooseElements(next);
    }
    case 'repeat_power': {
      const played = state.players.find(x => x.id === p.targetPlayerId)!.played;
      const id = pick(played);
      const next = id && rng() < 0.7 ? chooseRepeatPowerCard(state, id) : state;
      return next === state ? skipRepeatPower(state) : next;
    }
    case 'effect_step': throw new Error('An effect step reached a player.');
  }
}

export function checkTable(state: GameState) {
  const problems: string[] = [];
  if (state.pending?.type === 'effect_step') problems.push('an effect step is showing');
  for (const land of Object.values(state.lands)) {
    const counts = [land.dahan, land.blight, land.beasts ?? 0, land.disease ?? 0, land.wilds ?? 0, land.dahanDamage, ...land.invaders.map(u => u.strife ?? 0)];
    if (counts.some(n => !(n >= 0))) problems.push(`${land.id} has impossible pieces: ${counts}`);
    if (land.adjacentLandIds.some(id => !state.lands[id]?.adjacentLandIds.includes(land.id))) problems.push(`${land.id} has a one-sided border`);
    if (land.isOcean && !state.winner && (land.invaders.length || land.dahan)) problems.push(`pieces float in ${land.id}`);
    if (Object.values(land.presence).some(n => n <= 0)) problems.push(`${land.id} keeps empty Presence`);
  }
  if (state.players.some(player => !(player.energy >= 0))) problems.push('negative Energy');
  if (!state.winner && !state.pending && (state.power || state.raids || state.reprisals || state.ritualing)) problems.push('an effect did not clean up');
  expect(problems).toEqual([]);
}

export function answerAll(state: GameState, rng: () => number): GameState {
  for (let i = 0; state.pending && !state.winner; i++) {
    if (i > 400) throw new Error(`stuck on ${JSON.stringify(state.pending).slice(0, 300)}`);
    state = JSON.parse(JSON.stringify(state)) as GameState;
    const next = answer(state, rng);
    if (next === state) throw new Error(`ignored answer to ${JSON.stringify(state.pending).slice(0, 300)}`);
    state = next;
    checkTable(state);
  }
  if (!state.winner) expect(state.pendingQueue).toEqual([]);
  return state;
}

/** Uses a card on a chosen land or Spirit and returns the state at its first choice. */
export function castCard(state: GameState, cardId: string, target: string, elements: GameState['players'][0]['bonusElements'] = {}, playerId = 'p_1'): GameState {
  const next = structuredClone(state);
  const player = next.players.find(p => p.id === playerId)!;
  player.played = [cardId];
  player.hand = player.hand.filter(id => id !== cardId);
  player.bonusElements = elements;
  next.phase = ALL_POWERS[cardId].speed === 'fast' || next.scenario === 'blitz' ? 'fast_powers' : 'slow_powers';
  return useOn(next, playerId, 'card', cardId, target);
}

export function castInnate(state: GameState, innateId: string, target: string, elements: GameState['players'][0]['bonusElements'], playerId = 'p_1'): GameState {
  const next = structuredClone(state);
  const player = next.players.find(p => p.id === playerId)!;
  player.bonusElements = elements;
  next.phase = spiritInnates(player.spiritId).find(innate => innate.id === innateId)!.speed === 'fast' ? 'fast_powers' : 'slow_powers';
  return useOn(next, playerId, 'innate', innateId, target);
}

function useOn(state: GameState, playerId: string, kind: 'card' | 'innate', id: string, target: string): GameState {
  const begun = beginUsePower(state, playerId, kind, id);
  const done = confirmPowerTarget(begun, target);
  expect(done, `${id} cannot target ${target}`).not.toBe(begun);
  return done;
}

/** Plays a whole game by random legal choices. */
export function playOut(state: GameState, rng: () => number): GameState {
  for (let i = 0; !state.winner; i++) {
    expect(i, `${state.phase} ${state.invaderSubPhase}`).toBeLessThan(4000);
    if (state.pending) { state = answerAll(state, rng); continue; }
    if (state.phase === 'spirit_phase') {
      const player = state.players.find(p => !p.readyForNextPhase)!;
      if (!player.growthDone) {
        const growth = SPIRITS[player.spiritId].growthOptions;
        state = chooseGrowthOption(state, player.id, growth[Math.floor(rng() * growth.length)].id);
        continue;
      }
      for (const id of [...player.hand]) state = togglePlayCard(state, player.id, id);
      if (unsetAnyElements(player) > 0) { state = beginAnyElement(state, player.id); continue; }
      state = togglePlayerReady(state, player.id);
    } else if (state.phase === 'invader_phase') {
      const next = stepInvaderPhase(state);
      expect(next).not.toBe(state);
      state = next;
    } else {
      const ritual = rng() < 0.8 ? beginRitual(state) : state;
      if (ritual !== state) { state = ritual; continue; }
      let acted = false;
      for (const player of state.players) {
        const powers = [...spiritInnates(player.spiritId).map(p => ['innate', p.id] as const), ...player.played.map(id => ['card', id] as const)];
        for (const [kind, id] of powers) {
          if (!getPowerAvailability(state, player, kind, id).canUse) continue;
          const begun = beginUsePower(state, player.id, kind, id);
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
    checkTable(state);
  }
  checkTable(state);
  return state;
}
