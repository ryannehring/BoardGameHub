import {
  addBlightToLand,
  addFear,
  addLandToken,
  addLog,
  applyDamageOrPrompt,
  canHoldPresence,
  checkVictoryDefeat,
  dealDamageToEachInvader,
  destroyDahan,
  destroyInvaderOfType,
  destroyInvaderUnit,
  getLandsWithinRange,
  getPlayer,
  getPlayerElements,
  hasMovableInAdjacent,
  hasMovableInLand,
  hurtInvader,
  inPlay,
  isSacredSite,
  landsWithPresence,
  meetsElementThreshold,
  moveDahan,
  nextUnitId,
  powerThresholdMet,
  queuePending,
  removeBlightFromLand,
  removeInvaderOfType,
  strikable,
  unitDamage,
} from './coreOps';
import { nextStateRandom } from '../../../hub/random';
import { ALL_POWERS, FEAR_CARDS, shuffleArray } from './powers';
import { answerEffect, hasFearScript, hasPowerScript, queueFearContinue, queueFearScript, queuePowerScript } from './branchAndClawEffects';
import { spiritInnates, SPIRITS } from './spirits';
import {
  GameState,
  LandState,
  MovableTokenType,
  PlayerState,
} from './types';

function maybeQueuePush(
  state: GameState,
  playerId: string,
  sourceLandId: string,
  allowedTypes: MovableTokenType[],
  maxCount: number,
  title: string,
  onCompleteTag?: string
): boolean {
  const land = state.lands[sourceLandId];
  if (!land || maxCount <= 0 || land.adjacentLandIds.length === 0) return false;
  if (!hasMovableInLand(land, allowedTypes)) return false;

  queuePending(state, {
    type: 'push_tokens',
    playerId,
    sourceLandId,
    allowedTypes,
    maxCount,
    movedCount: 0,
    title,
    onCompleteTag,
    pushedIntoInvaderLand: false,
  });
  return true;
}

function maybeQueueGather(
  state: GameState,
  playerId: string,
  targetLandId: string,
  allowedTypes: MovableTokenType[],
  maxCount: number,
  title: string,
  onCompleteTag?: string,
  afterPendingEffects = false
): boolean {
  const land = state.lands[targetLandId];
  if (!land || maxCount <= 0) return false;
  if (!(afterPendingEffects && state.pending) && !hasMovableInAdjacent(state, land, allowedTypes)) return false;

  queuePending(state, {
    type: 'gather_tokens',
    playerId,
    targetLandId,
    allowedTypes,
    maxCount,
    movedCount: 0,
    title,
    onCompleteTag,
  });
  return true;
}

function queueMinorDraftForPlayer(state: GameState, playerId: string): void {
  const drawn: string[] = [];
  for (let i = 0; i < 4; i++) {
    if (state.minorDeck.length === 0 && state.minorDiscard.length > 0) {
      state.minorDeck.push(...shuffleArray(state.minorDiscard.splice(0), () => nextStateRandom(state)));
    }
    if (state.minorDeck.length > 0) {
      drawn.push(state.minorDeck.shift()!);
    }
  }
  if (drawn.length > 0) {
    queuePending(state, {
      type: 'gain_power_draft',
      playerId,
      deck: 'minor',
      options: drawn,
    });
  }
}

export function offerWatchersGather(state: GameState, caster: PlayerState, land: LandState): void {
  if (caster.spiritId !== 'eyes' || state.winner) return;
  maybeQueueGather(state, caster.id, land.id, ['dahan'], 1, 'Dahan Trust the Watchers', undefined, true);
}

function applyWatchfulGuarding(state: GameState, caster: PlayerState, land: LandState, amount: number): void {
  land.defend += amount;
  addLog(state, 'power', `Boon of Watchful Guarding added Defend ${amount} in ${land.id}.`);
  offerWatchersGather(state, caster, land);
}

function chooseWatchfulGuardingStrength(state: GameState, caster: PlayerState, target: PlayerState, land: LandState): void {
  if (target.energy < 1) {
    applyWatchfulGuarding(state, caster, land, 4);
    return;
  }
  queuePending(state, {
    type: 'choose_option',
    playerId: target.id,
    relatedPlayerId: caster.id,
    landId: land.id,
    title: 'Boon of Watchful Guarding',
    description: `${target.name}, choose how strongly to defend ${land.id}.`,
    options: [
      { id: 'free', label: 'Defend 4', detail: 'Keep your Energy.' },
      { id: 'pay', label: 'Defend 8', detail: 'Spend 1 Energy.' },
    ],
    callbackTag: 'watchful_guarding_strength',
  });
}

function addOnePresenceFromTrackOrFree(
  state: GameState,
  player: PlayerState,
  landId: string,
  sourceName: string
): void {
  const land = state.lands[landId];
  if (!land) return;
  const spirit = SPIRITS[player.spiritId];
  if (player.playsTrackRevealed < spirit.playsTrack.length) {
    player.playsTrackRevealed += 1;
  } else if (player.energyTrackRevealed < spirit.energyTrack.length) {
    player.energyTrackRevealed += 1;
  }
  land.presence[player.id] = (land.presence[player.id] ?? 0) + 1;
  addLog(
    state,
    'power',
    `${sourceName}: ${player.name} added 1 Presence to ${landId}.`
  );
}

function downgradeTopInvader(state: GameState, landId: string): void {
  const land = state.lands[landId];
  if (!land) return;
  if (land.invaders.some((u) => u.type === 'city')) {
    replaceUnit(state, landId, 'city', 'town');
  } else if (land.invaders.some((u) => u.type === 'town')) {
    replaceUnit(state, landId, 'town', 'explorer');
  }
}

function chooseBuildingDowngrade(state: GameState, player: PlayerState, land: LandState, title: string): void {
  const hasCity = land.invaders.some(unit => unit.type === 'city');
  const hasTown = land.invaders.some(unit => unit.type === 'town');
  if (!hasCity || !hasTown) {
    downgradeTopInvader(state, land.id);
    return;
  }
  queuePending(state, {
    type: 'choose_option',
    playerId: player.id,
    landId: land.id,
    title,
    description: `Choose a building to downgrade in ${land.id}.`,
    options: [
      { id: 'city_to_town', label: 'Downgrade a City', detail: 'Replace 1 City with 1 Town.' },
      { id: 'town_to_explorer', label: 'Downgrade a Town', detail: 'Replace 1 Town with 1 Explorer.' },
    ],
    callbackTag: 'downgrade_building',
  });
}

export function resolvePowerCardOnLand(
  state: GameState,
  player: PlayerState,
  cardId: string,
  landId: string
): void {
  const card = ALL_POWERS[cardId];
  const land = state.lands[landId];
  if (!card || !land) return;
  const previousDefend = land.defend;

  const thresholdMet = powerThresholdMet(player, cardId);

  addLog(
    state,
    'power',
    `${player.name} resolves ${card.name} on ${landId}${thresholdMet ? ' (Threshold met!)' : ''}.`
  );
  state.stats.powersUsed += 1;

  if (hasPowerScript(cardId)) {
    queuePowerScript(state, player, cardId, { landId });
    return;
  }

  switch (cardId) {
    case 'animated_wrackroot': {
      queuePending(state, {
        type: 'choose_option',
        playerId: player.id,
        landId,
        title: card.name,
        description: `Choose an effect in ${landId}.`,
        options: [
          { id: 'fear', label: 'Generate 1 Fear', detail: 'Also destroy 1 Explorer if present.' },
          { id: 'wilds', label: 'Add 1 Wilds', detail: 'Prevent the next Explore here.' },
        ],
        callbackTag: cardId,
      });
      break;
    }
    case 'fleshrot_fever':
      addFear(state, 1);
      addLandToken(state, land, 'disease');
      break;
    case 'infested_aquifers': {
      const hasDisease = (land.disease ?? 0) > 0;
      const canSpread = land.terrain === 'mountain' || land.terrain === 'wetlands';
      if (hasDisease || canSpread) {
        queuePending(state, {
          type: 'choose_option',
          playerId: player.id,
          landId,
          title: card.name,
          description: `Choose an effect in ${landId}.`,
          options: [
            { id: 'damage', label: 'Damage each Invader', detail: hasDisease ? 'Deal 1 Damage to each Invader.' : 'This land has no Disease. This choice has no effect.' },
            { id: 'disease', label: 'Generate Fear and add Disease', detail: canSpread ? 'Generate 1 Fear and add 1 Disease.' : 'This land is outside Mountain and Wetlands. This choice has no effect.' },
          ],
          callbackTag: cardId,
        });
      }
      break;
    }
    case 'poisoned_dew': {
      const all = land.terrain === 'jungle' || land.terrain === 'wetlands';
      const count = all ? land.invaders.filter(unit => unit.type === 'explorer').length : 1;
      for (let i = 0; i < count; i++) destroyInvaderOfType(state, landId, 'explorer');
      break;
    }
    case 'razor_sharp_undergrowth': {
      destroyInvaderOfType(state, landId, 'explorer');
      if (land.dahan > 1 && land.dahanDamage > 0 && !state.power?.dream) {
        queuePending(state, {
          type: 'choose_option',
          playerId: player.id,
          landId,
          title: card.name,
          description: `Choose a Dahan to destroy in ${landId}.`,
          options: [
            { id: 'wounded', label: 'Wounded Dahan', detail: 'The healthy Dahan survive.' },
            { id: 'healthy', label: 'Healthy Dahan', detail: 'The wounded Dahan survives.' },
          ],
          callbackTag: cardId,
        });
      } else {
        if (destroyDahan(state, land, 1)) land.dahanDamage = 0;
        addLandToken(state, land, 'wilds');
        land.defend += 2;
      }
      break;
    }
    case 'renewing_rain':
      if (land.terrain === 'jungle' || land.terrain === 'sands') removeBlightFromLand(state, landId);
      if (thresholdMet) addLandToken(state, land, 'wilds');
      break;
    // === UNIQUE POWERS ===
    case 'mysterious_abductions':
      addFear(state, 1);
      applyDamageOrPrompt(state, player.id, landId, 1, card.name);
      break;
    case 'eerie_noises_and_moving_trees':
      addFear(state, 2);
      maybeQueuePush(state, player.id, landId, ['explorer', 'town'], 2, card.name);
      break;
    case 'whispered_guidance_through_the_night':
      if (!maybeQueueGather(state, player.id, landId, ['dahan'], 3, card.name, 'whispered_guidance_fear')) {
        runPostCallback(state, 'whispered_guidance_fear', player.id, landId);
      }
      break;
    case 'harbingers_of_the_lightning': {
      maybeQueuePush(
        state,
        player.id,
        landId,
        ['dahan'],
        2,
        'Harbingers of the Lightning: Push up to 2 Dahan',
        'harbingers_fear'
      );
      break;
    }
    case 'raging_storm': {
      const kills = dealDamageToEachInvader(state, landId, 1);
      addLog(
        state,
        'power',
        `Raging Storm dealt 1 Damage to every Invader in ${landId} (${kills} destroyed).`
      );
      break;
    }
    case 'shatter_homesteads': {
      addFear(state, 1);
      const d = destroyInvaderOfType(state, landId, 'town');
      if (d) addLog(state, 'power', `Shatter Homesteads destroyed 1 Town in ${landId}.`);
      break;
    }
    case 'flash_floods': {
      const dmg = land.isCoastal ? 2 : 1;
      applyDamageOrPrompt(state, player.id, landId, dmg, 'Flash Floods');
      break;
    }
    case 'rivers_bounty': {
      const queued = maybeQueueGather(
        state,
        player.id,
        landId,
        ['dahan'],
        2,
        "River's Bounty: Gather up to 2 Dahan",
        'rivers_bounty_check'
      );
      if (!queued) {
        runPostCallback(state, 'rivers_bounty_check', player.id, landId);
      }
      break;
    }
    case 'wash_away': {
      maybeQueuePush(
        state,
        player.id,
        landId,
        ['explorer', 'town'],
        3,
        'Wash Away: Push up to 3 Explorers/Towns'
      );
      break;
    }
    case 'year_of_perfect_stillness': {
      land.skipInvaderActions = true;
      addLog(state, 'power', `Invaders skip all Actions in ${landId} this turn.`);
      break;
    }
    case 'draw_of_the_fruitful_earth': {
      maybeQueueGather(
        state,
        player.id,
        landId,
        ['explorer'],
        2,
        'Draw of the Fruitful Earth: Gather up to 2 Explorers'
      );
      maybeQueueGather(
        state,
        player.id,
        landId,
        ['dahan'],
        2,
        'Draw of the Fruitful Earth: Gather up to 2 Dahan'
      );
      break;
    }
    case 'guard_the_healing_land': {
      removeBlightFromLand(state, landId);
      land.defend += 4;
      addLog(state, 'power', `Defend 4 added to ${landId}.`);
      break;
    }
    case 'rituals_of_destruction': {
      const bonus = land.dahan >= 3;
      if (bonus) addFear(state, 2);
      applyDamageOrPrompt(
        state,
        player.id,
        landId,
        bonus ? 5 : 2,
        'Rituals of Destruction'
      );
      break;
    }
    case 'concealing_shadows': {
      addFear(state, 1);
      land.dahanInvulnerable = true;
      addLog(state, 'power', `Dahan in ${landId} are protected from Ravage damage this turn.`);
      break;
    }
    case 'crops_wither_and_fade': {
      addFear(state, 2);
      chooseBuildingDowngrade(state, player, land, card.name);
      break;
    }
    case 'favors_called_due': {
      const queued = maybeQueueGather(
        state,
        player.id,
        landId,
        ['dahan'],
        4,
        'Favors Called Due: Gather up to 4 Dahan',
        'favors_called_due_check'
      );
      if (!queued) {
        runPostCallback(state, 'favors_called_due_check', player.id, landId);
      }
      break;
    }
    case 'mantle_of_dread': {
      addFear(state, 2);
      maybeQueuePush(
        state,
        player.id,
        landId,
        ['explorer'],
        1,
        'Mantle of Dread: Push 1 Explorer'
      );
      maybeQueuePush(
        state,
        player.id,
        landId,
        ['town'],
        1,
        'Mantle of Dread: Push 1 Town'
      );
      break;
    }
    // Thunderspeaker Uniques
    case 'manifestation_of_power_and_glory': {
      addFear(state, 1);
      const pres = land.presence[player.id] ?? 0;
      const dmg = land.dahan * pres;
      if (dmg > 0) {
        applyDamageOrPrompt(
          state,
          player.id,
          landId,
          dmg,
          `Manifestation of Power and Glory (${land.dahan} Dahan × ${pres} Presence)`
        );
      }
      break;
    }
    case 'words_of_warning': {
      land.defend += 3;
      land.dahanStrikeSimultaneous = true;
      addLog(
        state,
        'power',
        `Words of Warning: Defend 3 in ${landId}; Dahan strike simultaneously with Ravaging Invaders!`
      );
      break;
    }
    case 'sudden_ambush': {
      const queued = maybeQueueGather(
        state,
        player.id,
        landId,
        ['dahan'],
        1,
        'Sudden Ambush: You may Gather 1 Dahan',
        'sudden_ambush_destroy'
      );
      if (!queued) {
        runPostCallback(state, 'sudden_ambush_destroy', player.id, landId);
      }
      break;
    }
    case 'voice_of_thunder': {
      const canFear = land.invaders.length > 0;
      const canPush = land.dahan > 0;
      if (canFear && canPush) {
        queuePending(state, {
          type: 'choose_option',
          playerId: player.id,
          title: 'Voice of Thunder',
          description: `Choose effect in ${landId}:`,
          landId,
          options: [
            { id: 'push_dahan', label: 'Push up to 4 Dahan', detail: 'Move Dahan (and your Presence!) to adjacent lands' },
            { id: 'fear_2', label: '2 Fear', detail: 'Generate 2 Fear (Invaders are present)' },
          ],
          callbackTag: 'voice_of_thunder',
        });
      } else if (canFear) {
        addFear(state, 2);
        addLog(state, 'power', `Voice of Thunder generated 2 Fear in ${landId}.`);
      } else if (canPush) {
        maybeQueuePush(state, player.id, landId, ['dahan'], 4, 'Voice of Thunder: Push up to 4 Dahan');
      }
      break;
    }
    // A Spread of Rampant Green Uniques
    case 'overgrow_in_a_night': {
      const canFear = (land.presence[player.id] ?? 0) > 0 && land.invaders.length > 0;
      if (canFear) {
        queuePending(state, {
          type: 'choose_option',
          playerId: player.id,
          title: 'Overgrow in a Night',
          description: `Choose effect in ${landId}:`,
          landId,
          options: [
            { id: 'add_presence', label: 'Add 1 Presence', detail: `Place 1 Presence in ${landId}` },
            { id: 'fear_3', label: '3 Fear', detail: 'Generate 3 Fear (your Presence & Invaders present)' },
          ],
          callbackTag: 'overgrow_in_a_night',
        });
      } else {
        addOnePresenceFromTrackOrFree(state, player, landId, 'Overgrow in a Night');
      }
      break;
    }
    case 'fields_choked_with_growth': {
      const hasTown = land.invaders.some((u) => u.type === 'town');
      const hasDahan = land.dahan > 0;
      if (hasTown && hasDahan) {
        queuePending(state, {
          type: 'choose_option',
          playerId: player.id,
          title: 'Fields Choked with Growth',
          description: `Choose effect in ${landId}:`,
          landId,
          options: [
            { id: 'push_town', label: 'Push 1 Town', detail: 'Push 1 Town to an adjacent land' },
            { id: 'push_dahan', label: 'Push up to 3 Dahan', detail: 'Push Dahan to adjacent lands' },
          ],
          callbackTag: 'fields_choked_with_growth',
        });
      } else if (hasTown) {
        maybeQueuePush(state, player.id, landId, ['town'], 1, 'Fields Choked with Growth: Push 1 Town');
      } else if (hasDahan) {
        maybeQueuePush(state, player.id, landId, ['dahan'], 3, 'Fields Choked with Growth: Push up to 3 Dahan');
      }
      break;
    }
    case 'stem_the_flow_of_fresh_water': {
      const isDry = land.terrain === 'mountain' || land.terrain === 'sands';
      if (isDry) {
        const kills = dealDamageToEachInvader(state, landId, 1, ['town', 'city']);
        addLog(
          state,
          'power',
          `Stem the Flow of Fresh Water dealt 1 Damage to each Town/City in ${landId} (${kills} destroyed).`
        );
      } else {
        const units = strikable(state, land);
        const targetUnit =
          units.find((u) => u.type === 'town' && unitDamage(state, u) >= 1) ??
          units.find((u) => u.type === 'city' && unitDamage(state, u) >= 2) ??
          units.find((u) => u.type === 'town' || u.type === 'city');
        if (targetUnit) {
          if (hurtInvader(state, landId, targetUnit, 1)) {
            addLog(state, 'power', `Stem the Flow of Fresh Water destroyed 1 ${targetUnit.type} in ${landId}.`);
          } else {
            addLog(state, 'power', `Stem the Flow of Fresh Water dealt 1 Damage to a ${targetUnit.type} in ${landId}.`);
          }
        }
      }
      break;
    }

    // === ALL 30 LAND-TARGETING MINOR POWERS ===
    case 'savage_mawbeasts': {
      let dmg = 0;
      if (land.terrain === 'jungle' || land.terrain === 'wetlands') {
        addFear(state, 1);
        dmg += 1;
      }
      if (thresholdMet) dmg += 1;
      if (dmg > 0) {
        applyDamageOrPrompt(state, player.id, landId, dmg, 'Savage Mawbeasts');
      }
      break;
    }
    case 'voracious_growth': {
      if (land.blight > 0 && land.invaders.length > 0) {
        queuePending(state, {
          type: 'choose_option',
          playerId: player.id,
          title: 'Voracious Growth',
          description: `Choose effect in ${landId}:`,
          landId,
          options: [
            { id: 'damage_2', label: '2 Damage', detail: 'Deal 2 Damage to Invaders' },
            { id: 'remove_blight', label: 'Remove 1 Blight', detail: 'Return 1 Blight to the pool' },
          ],
          callbackTag: 'voracious_growth',
        });
      } else if (land.blight > 0) {
        removeBlightFromLand(state, landId);
      } else {
        applyDamageOrPrompt(state, player.id, landId, 2, 'Voracious Growth');
      }
      break;
    }
    case 'rouse_the_trees_and_stones': {
      applyDamageOrPrompt(state, player.id, landId, 2, 'Rouse the Trees and Stones');
      maybeQueuePush(
        state,
        player.id,
        landId,
        ['explorer'],
        1,
        'Rouse the Trees and Stones: Push 1 Explorer'
      );
      break;
    }
    case 'song_of_sanctity': {
      const expCount = land.invaders.filter((u) => u.type === 'explorer').length;
      if (expCount === 1) {
        maybeQueuePush(
          state,
          player.id,
          landId,
          ['explorer'],
          expCount,
          'Song of Sanctity: Push all Explorers'
        );
      } else {
        removeBlightFromLand(state, landId);
      }
      break;
    }
    case 'uncanny_melting': {
      if (land.invaders.length > 0) addFear(state, 1);
      if (land.terrain === 'sands' || land.terrain === 'wetlands') {
        removeBlightFromLand(state, landId);
      }
      break;
    }
    case 'shadows_of_the_burning_forest': {
      addFear(state, 2);
      if (land.terrain === 'mountain' || land.terrain === 'jungle') {
        maybeQueuePush(
          state,
          player.id,
          landId,
          ['explorer'],
          1,
          'Shadows of the Burning Forest: Push 1 Explorer'
        );
        maybeQueuePush(
          state,
          player.id,
          landId,
          ['town'],
          1,
          'Shadows of the Burning Forest: Push 1 Town'
        );
      }
      break;
    }
    case 'steam_vents': {
      const hasTown = land.invaders.some((u) => u.type === 'town');
      const hasExp = land.invaders.some((u) => u.type === 'explorer');
      if (thresholdMet && hasTown) {
        if (hasExp) {
          queuePending(state, {
            type: 'choose_option',
            playerId: player.id,
            title: 'Steam Vents (3 Earth Threshold!)',
            description: `Choose which Invader to destroy in ${landId}:`,
            landId,
            options: [
              { id: 'destroy_town', label: 'Destroy 1 Town', detail: '3 Earth threshold effect (+1 Fear)' },
              { id: 'destroy_explorer', label: 'Destroy 1 Explorer', detail: 'Base effect' },
            ],
            callbackTag: 'steam_vents',
          });
        } else {
          const d = destroyInvaderOfType(state, landId, 'town');
          if (d) addLog(state, 'power', `Steam Vents destroyed 1 Town in ${landId}!`);
        }
      } else {
        const d = destroyInvaderOfType(state, landId, 'explorer');
        if (d) addLog(state, 'power', `Steam Vents destroyed 1 Explorer in ${landId}.`);
      }
      break;
    }
    case 'veil_the_nights_hunt': {
      if (land.invaders.length > 0 && land.dahan > 0) {
        queuePending(state, {
          type: 'choose_option',
          playerId: player.id,
          title: "Veil the Night's Hunt",
          description: `Choose effect in ${landId}:`,
          landId,
          options: [
            {
              id: 'dahan_strike',
              label: `Each Dahan deals 1 Damage (${land.dahan})`,
              detail: 'Each Dahan deals 1 Damage to a different Invader',
            },
            { id: 'push_dahan', label: 'Push up to 3 Dahan', detail: 'Move Dahan to adjacent lands' },
          ],
          callbackTag: 'veil_the_nights_hunt',
        });
      } else {
        maybeQueuePush(state, player.id, landId, ['dahan'], 3, "Veil the Night's Hunt: Push up to 3 Dahan");
      }
      break;
    }
    case 'devouring_ants': {
      addFear(state, 1);
      if (destroyDahan(state, land, 1)) {
        addLog(state, 'power', `Devouring Ants destroyed 1 Dahan in ${landId}.`);
      }
      const dmg = land.terrain === 'jungle' || land.terrain === 'sands' ? 2 : 1;
      applyDamageOrPrompt(state, player.id, landId, dmg, 'Devouring Ants');
      break;
    }
    case 'dark_and_tangled_woods': {
      addFear(state, 2);
      if (land.terrain === 'mountain' || land.terrain === 'jungle') {
        land.defend += 3;
        addLog(state, 'power', `Dark and Tangled Woods added Defend 3 in ${landId}.`);
      }
      break;
    }
    case 'sap_the_strength': {
      land.defend += 5;
      addLog(state, 'power', `Sap the Strength added Defend 5 in ${landId}.`);
      break;
    }
    case 'drift_down_into_slumber': {
      const def = land.terrain === 'jungle' || land.terrain === 'sands' ? 4 : 1;
      land.defend += def;
      addLog(state, 'power', `Drift Down into Slumber added Defend ${def} in ${landId}.`);
      break;
    }
    case 'land_of_haunts_and_embers': {
      const hadBlight = land.blight > 0;
      addFear(state, hadBlight ? 4 : 2);
      const pushCount = hadBlight ? 4 : 2;
      const queued = maybeQueuePush(
        state,
        player.id,
        landId,
        ['explorer', 'town'],
        pushCount,
        `Land of Haunts and Embers: Push up to ${pushCount} Explorers/Towns`,
        'haunts_add_blight'
      );
      if (!queued) {
        addBlightToLand(state, landId);
      }
      break;
    }
    case 'natures_resilience': {
      if (thresholdMet && land.blight > 0) {
        queuePending(state, {
          type: 'choose_option',
          playerId: player.id,
          title: "Nature's Resilience (2 Water Threshold!)",
          description: `Choose effect in ${landId}:`,
          landId,
          options: [
            { id: 'defend_6', label: 'Defend 6', detail: 'Add Defend 6 in this land' },
            { id: 'remove_blight', label: 'Remove 1 Blight', detail: '2 Water threshold effect' },
          ],
          callbackTag: 'natures_resilience',
        });
      } else {
        land.defend += 6;
        addLog(state, 'power', `Nature's Resilience added Defend 6 in ${landId}.`);
      }
      break;
    }
    case 'visions_of_fiery_doom': {
      addFear(state, thresholdMet ? 2 : 1);
      maybeQueuePush(
        state,
        player.id,
        landId,
        ['explorer', 'town'],
        1,
        'Visions of Fiery Doom: Push 1 Explorer or Town'
      );
      break;
    }
    case 'pull_beneath_the_earth': {
      const hasPresence = (land.presence[player.id] ?? 0) > 0;
      const isSandyWet = land.terrain === 'sands' || land.terrain === 'wetlands';
      let dmg = 0;
      if (hasPresence) {
        addFear(state, 1);
        dmg += 1;
      }
      if (isSandyWet) dmg += 1;
      if (dmg > 0) {
        applyDamageOrPrompt(state, player.id, landId, dmg, 'Pull Beneath the Hungry Earth');
      }
      break;
    }
    case 'call_of_the_dahan_ways': {
      const hasTown = land.invaders.some((u) => u.type === 'town');
      const hasExp = land.invaders.some((u) => u.type === 'explorer');
      if (thresholdMet && hasTown) {
        removeInvaderOfType(state, landId, 'town');
        land.dahan += 1;
        addLog(state, 'power', `Call of the Dahan Ways (2 Moon) replaced 1 Town with 1 Dahan in ${landId}!`);
      } else if (hasExp) {
        removeInvaderOfType(state, landId, 'explorer');
        land.dahan += 1;
        addLog(state, 'power', `Call of the Dahan Ways replaced 1 Explorer with 1 Dahan in ${landId}.`);
      }
      break;
    }
    case 'call_to_bloodshed': {
      const canDmg = land.invaders.length > 0 && land.dahan > 0;
      const canGather = hasMovableInAdjacent(state, land, ['dahan']);
      if (canDmg && canGather) {
        queuePending(state, {
          type: 'choose_option',
          playerId: player.id,
          title: 'Call to Bloodshed',
          description: `Choose effect in ${landId}:`,
          landId,
          options: [
            { id: 'damage', label: `${land.dahan} Damage`, detail: '1 Damage per Dahan in target land' },
            { id: 'gather', label: 'Gather up to 3 Dahan', detail: 'Bring Dahan from adjacent lands' },
          ],
          callbackTag: 'call_to_bloodshed',
        });
      } else if (canDmg) {
        applyDamageOrPrompt(state, player.id, landId, land.dahan, 'Call to Bloodshed');
      } else {
        maybeQueueGather(state, player.id, landId, ['dahan'], 3, 'Call to Bloodshed: Gather up to 3 Dahan');
      }
      break;
    }
    case 'call_to_isolation': {
      const hasInv = land.invaders.some((u) => u.type === 'explorer' || u.type === 'town');
      if (hasInv && land.dahan > 0) {
        queuePending(state, {
          type: 'choose_option',
          playerId: player.id,
          title: 'Call to Isolation',
          description: `Choose effect in ${landId}:`,
          landId,
          options: [
            {
              id: 'push_invaders',
              label: `Push up to ${land.dahan} Explorer/Town`,
              detail: 'Push 1 Explorer/Town per Dahan',
            },
            { id: 'push_dahan', label: 'Push 1 Dahan', detail: 'Move 1 Dahan to an adjacent land' },
          ],
          callbackTag: 'call_to_isolation',
        });
      } else {
        maybeQueuePush(state, player.id, landId, ['dahan'], 1, 'Call to Isolation: Push 1 Dahan');
      }
      break;
    }
    case 'call_to_migrate': {
      const queued = maybeQueueGather(
        state,
        player.id,
        landId,
        ['dahan'],
        3,
        'Call to Migrate: Gather up to 3 Dahan',
        'call_to_migrate_push'
      );
      if (!queued) {
        maybeQueuePush(state, player.id, landId, ['dahan'], 3, 'Call to Migrate: Push up to 3 Dahan');
      }
      break;
    }
    case 'call_to_tend': {
      if (land.blight > 0) {
        queuePending(state, {
          type: 'choose_option',
          playerId: player.id,
          title: 'Call to Tend',
          description: `Choose effect in ${landId}:`,
          landId,
          options: [
            { id: 'remove_blight', label: 'Remove 1 Blight', detail: 'Return 1 Blight to the pool' },
            { id: 'push_dahan', label: 'Push up to 3 Dahan', detail: 'Move Dahan to adjacent lands' },
          ],
          callbackTag: 'call_to_tend',
        });
      } else {
        maybeQueuePush(state, player.id, landId, ['dahan'], 3, 'Call to Tend: Push up to 3 Dahan');
      }
      break;
    }
    case 'quicken_the_earths_struggles': {
      const hasTownCity = land.invaders.some((u) => u.type === 'town' || u.type === 'city');
      if (hasTownCity) {
        queuePending(state, {
          type: 'choose_option',
          playerId: player.id,
          title: "Quicken the Earth's Struggles",
          description: `Choose effect in ${landId}:`,
          landId,
          options: [
            { id: 'defend_10', label: 'Defend 10', detail: 'Add Defend 10 in this land' },
            { id: 'damage_tc', label: '1 Damage to each Town/City', detail: 'Weaken or finish every Town and City' },
          ],
          callbackTag: 'quicken_the_earths_struggles',
        });
      } else {
        land.defend += 10;
        addLog(state, 'power', `Quicken the Earth's Struggles added Defend 10 in ${landId}.`);
      }
      break;
    }
    case 'delusions_of_danger': {
      const hasExp = land.invaders.some((u) => u.type === 'explorer');
      if (hasExp) {
        queuePending(state, {
          type: 'choose_option',
          playerId: player.id,
          title: 'Delusions of Danger',
          description: `Choose effect in ${landId}:`,
          landId,
          options: [
            { id: 'push_explorer', label: 'Push 1 Explorer', detail: 'Move 1 Explorer to an adjacent land' },
            { id: 'fear_2', label: '2 Fear', detail: 'Generate 2 Fear' },
          ],
          callbackTag: 'delusions_of_danger',
        });
      } else {
        addFear(state, 2);
        addLog(state, 'power', 'Delusions of Danger generated 2 Fear.');
      }
      break;
    }
    case 'drought': {
      for (let i = 0; i < 3; i++) {
        destroyInvaderOfType(state, landId, 'town');
      }
      dealDamageToEachInvader(state, landId, 1, ['town', 'city']);
      addBlightToLand(state, landId);
      if (thresholdMet) {
        const c = destroyInvaderOfType(state, landId, 'city');
        if (c) addLog(state, 'power', `Drought (3 Sun) destroyed 1 City in ${landId}!`);
      }
      break;
    }
    case 'enticing_splendor': {
      const canInv = hasMovableInAdjacent(state, land, ['explorer', 'town']);
      const canDahan = hasMovableInAdjacent(state, land, ['dahan']);
      if (canInv && canDahan) {
        queuePending(state, {
          type: 'choose_option',
          playerId: player.id,
          title: 'Enticing Splendor',
          description: `Choose what to Gather into ${landId}:`,
          landId,
          options: [
            { id: 'gather_inv', label: 'Gather 1 Explorer/Town', detail: 'Pull 1 Explorer or Town into this land' },
            { id: 'gather_dahan', label: 'Gather up to 2 Dahan', detail: 'Pull up to 2 Dahan into this land' },
          ],
          callbackTag: 'enticing_splendor',
        });
      } else if (canInv) {
        maybeQueueGather(state, player.id, landId, ['explorer', 'town'], 1, 'Enticing Splendor: Gather 1 Explorer/Town');
      } else if (canDahan) {
        maybeQueueGather(state, player.id, landId, ['dahan'], 2, 'Enticing Splendor: Gather up to 2 Dahan');
      }
      break;
    }
    case 'entrancing_apparitions': {
      land.defend += 2;
      addLog(state, 'power', `Entrancing Apparitions added Defend 2 in ${landId}.`);
      if (land.invaders.length === 0) {
        maybeQueueGather(
          state,
          player.id,
          landId,
          ['explorer'],
          2,
          'Entrancing Apparitions: Gather up to 2 Explorers'
        );
      }
      break;
    }
    case 'gnawing_rootbiters': {
      maybeQueuePush(
        state,
        player.id,
        landId,
        ['town'],
        2,
        'Gnawing Rootbiters: Push up to 2 Towns'
      );
      break;
    }
    case 'lure_of_the_unknown': {
      maybeQueueGather(
        state,
        player.id,
        landId,
        ['explorer', 'town'],
        1,
        'Lure of the Unknown: Gather 1 Explorer or Town'
      );
      break;
    }
    case 'purifying_flame': {
      const isMtnSands = land.terrain === 'mountain' || land.terrain === 'sands';
      if (isMtnSands && land.blight > 0 && land.invaders.length > 0) {
        queuePending(state, {
          type: 'choose_option',
          playerId: player.id,
          title: 'Purifying Flame',
          description: `Choose effect in ${landId}:`,
          landId,
          options: [
            { id: 'remove_blight', label: 'Remove 1 Blight', detail: 'Mountain/Sands bonus: purify the land' },
            { id: 'damage', label: `${land.blight} Damage`, detail: '1 Damage per Blight in target land' },
          ],
          callbackTag: 'purifying_flame',
        });
      } else if (isMtnSands && land.blight > 0) {
        removeBlightFromLand(state, landId);
      } else if (land.blight > 0) {
        applyDamageOrPrompt(state, player.id, landId, land.blight, 'Purifying Flame');
      }
      break;
    }
    case 'rain_of_blood': {
      const tcCount = land.invaders.filter(
        (u) => u.type === 'town' || u.type === 'city'
      ).length;
      const f = tcCount >= 2 ? 3 : 2;
      addFear(state, f);
      addLog(state, 'power', `Rain of Blood generated ${f} Fear.`);
      break;
    }

    // === ALL 20 LAND-TARGETING MAJOR POWERS ===
    case 'accelerated_rot': {
      addFear(state, 2);
      const dmg = thresholdMet ? 9 : 4;
      if (thresholdMet) removeBlightFromLand(state, landId);
      applyDamageOrPrompt(state, player.id, landId, dmg, 'Accelerated Rot');
      break;
    }
    case 'cleansing_floods': {
      const dmg = thresholdMet ? 14 : 4;
      removeBlightFromLand(state, landId);
      applyDamageOrPrompt(state, player.id, landId, dmg, 'Cleansing Floods');
      break;
    }
    case 'pillar_of_living_flame': {
      addFear(state, thresholdMet ? 5 : 3);
      applyDamageOrPrompt(
        state,
        player.id,
        landId,
        thresholdMet ? 10 : 5,
        'Pillar of Living Flame'
      );
      if (land.terrain === 'jungle' || land.terrain === 'wetlands') {
        addBlightToLand(state, landId);
      }
      break;
    }
    case 'poisoned_land': {
      addFear(state, 1);
      destroyDahan(state, land);
      addBlightToLand(state, landId);
      let dmg = 7;
      if (thresholdMet) {
        dmg += 4 * land.blight;
        addFear(state, land.blight);
      }
      applyDamageOrPrompt(state, player.id, landId, dmg, 'Poisoned Land');
      break;
    }
    case 'terrifying_nightmares': {
      addFear(state, thresholdMet ? 6 : 2);
      maybeQueuePush(
        state,
        player.id,
        landId,
        ['explorer', 'town'],
        4,
        'Terrifying Nightmares: Push up to 4 Explorers/Towns'
      );
      break;
    }
    case 'the_trees_and_stones_speak_of_war': {
      const dCount = land.dahan;
      if (dCount > 0) {
        land.defend += dCount * 2;
        addLog(state, 'power', `The Trees and Stones Speak of War added Defend ${dCount * 2} in ${landId}.`);
        applyDamageOrPrompt(state, player.id, landId, dCount, 'The Trees and Stones Speak of War');
      }
      if (thresholdMet) {
        maybeQueuePush(
          state,
          player.id,
          landId,
          ['dahan'],
          2,
          'The Trees and Stones Speak of War: Push up to 2 Dahan'
        );
      }
      break;
    }
    case 'paralyzing_fright': {
      addFear(state, thresholdMet ? 8 : 4);
      land.skipInvaderActions = true;
      addLog(state, 'power', `Invaders skip all Actions in ${landId} this turn.`);
      break;
    }
    case 'talons_of_lightning': {
      addFear(state, 3);
      applyDamageOrPrompt(state, player.id, landId, 5, 'Talons of Lightning');
      if (thresholdMet) {
        for (const adjId of land.adjacentLandIds) {
          const destroyed = destroyInvaderOfType(state, adjId, 'town');
          if (destroyed) {
            addLog(state, 'power', `Talons of Lightning shattered a Town in adjacent ${adjId}!`);
          }
        }
      }
      break;
    }
    case 'the_jungle_hungers': {
      const ids = strikable(state, land)
        .filter((u) => u.type === 'explorer' || u.type === 'town')
        .map((u) => u.id);
      for (const id of ids) destroyInvaderUnit(state, landId, id);
      if (thresholdMet) {
        const city = destroyInvaderOfType(state, landId, 'city');
        if (city) addLog(state, 'power', `The Jungle Hungers (Threshold) spared Dahan and devoured a City in ${landId}!`);
      } else {
        destroyDahan(state, land);
        if (!state.power?.dream) addLog(state, 'power', `The Jungle Hungers devoured all Explorers, Towns, and Dahan in ${landId}.`);
      }
      break;
    }
    case 'the_land_thrashes_in_furious_pain': {
      const adjBlight = land.adjacentLandIds.reduce(
        (sum, id) => sum + (state.lands[id]?.blight ?? 0),
        0
      );
      const dmg = land.blight * 2 + adjBlight;
      applyDamageOrPrompt(state, player.id, landId, dmg, 'The Land Thrashes in Furious Pain');
      if (thresholdMet) {
        for (const adjId of land.adjacentLandIds) {
          if (state.lands[adjId]?.invaders.length > 0) {
            applyDamageOrPrompt(
              state,
              player.id,
              adjId,
              2,
              `The Land Thrashes (Adjacent ${adjId})`
            );
          }
        }
      }
      break;
    }
    case 'tsunami': {
      addFear(state, 2);
      destroyDahan(state, land, 2);
      applyDamageOrPrompt(state, player.id, landId, 8, 'Tsunami');
      if (thresholdMet) {
        const otherCoastal = Object.values(state.lands).filter(
          (l) => l.boardId === land.boardId && l.isCoastal && l.id !== landId && inPlay(l)
        );
        for (const coastalLand of otherCoastal) {
          addFear(state, 1, coastalLand.id);
          destroyDahan(state, coastalLand, 1);
          applyDamageOrPrompt(
            state,
            player.id,
            coastalLand.id,
            4,
            `Tsunami (Coastal ${coastalLand.id})`
          );
        }
      }
      break;
    }
    case 'vigor_of_the_breaking_dawn': {
      const dmg = land.dahan * 2 + (thresholdMet ? 2 : 0);
      if (thresholdMet) land.defend += 4;
      applyDamageOrPrompt(state, player.id, landId, dmg, 'Vigor of the Breaking Dawn');
      if (thresholdMet) {
        maybeQueuePush(
          state,
          player.id,
          landId,
          ['dahan'],
          2,
          'Vigor of the Breaking Dawn: Push up to 2 Dahan'
        );
      }
      break;
    }
    case 'vengeance_of_the_dead': {
      addFear(state, thresholdMet ? 5 : 3);
      const dmg = (land.dahan + land.blight) * 2 + (thresholdMet ? 3 : 0);
      applyDamageOrPrompt(state, player.id, landId, dmg, 'Vengeance of the Dead');
      break;
    }
    case 'wrap_in_wings_of_sunlight': {
      land.defend += 5;
      addLog(state, 'power', `Wrap in Wings of Sunlight added Defend 5 in ${landId}.`);
      if (thresholdMet) {
        const queued = maybeQueueGather(
          state,
          player.id,
          landId,
          ['dahan'],
          3,
          'Wrap in Wings of Sunlight: Gather up to 3 Dahan',
          'wrap_wings_push'
        );
        if (!queued) {
          maybeQueuePush(state, player.id, landId, ['dahan'], 5, 'Wrap in Wings of Sunlight: Push up to 5 Dahan');
        }
      } else {
        maybeQueuePush(state, player.id, landId, ['dahan'], 5, 'Wrap in Wings of Sunlight: Push up to 5 Dahan');
      }
      break;
    }
    case 'blazing_renewal': {
      if (canHoldPresence(player, land, true)) {
        land.presence[player.id] = (land.presence[player.id] ?? 0) + 2;
        addLog(state, 'power', `Blazing Renewal added 2 Presence of ${player.name} to ${landId}!`);
      } else {
        addLog(state, 'power', `${player.name} cannot have Presence in ${landId}.`);
      }
      const kills = dealDamageToEachInvader(state, landId, 2, ['town', 'city']);
      addLog(state, 'power', `Blazing Renewal dealt 2 Damage to each Town/City in ${landId} (${kills} destroyed).`);
      if (thresholdMet) {
        applyDamageOrPrompt(state, player.id, landId, 4, 'Blazing Renewal (Threshold)');
      }
      break;
    }
    case 'winds_of_rust_and_atrophy': {
      addFear(state, 1);
      land.defend += 6;
      chooseBuildingDowngrade(state, player, land, card.name);
      addLog(state, 'power', `Winds of Rust and Atrophy generated 1 Fear and added Defend 6 in ${landId}.`);
      break;
    }
    case 'indomitable_claim': {
      addOnePresenceFromTrackOrFree(state, player, landId, 'Indomitable Claim');
      land.defend += 20;
      addLog(state, 'power', `Indomitable Claim fortified ${landId} with Defend 20!`);
      if (thresholdMet) {
        if (land.invaders.length > 0) addFear(state, 3);
        land.skipInvaderActions = true;
        addLog(state, 'power', `Indomitable Claim (Threshold): Invaders skip all Actions in ${landId}!`);
      }
      break;
    }
    case 'mists_of_oblivion': {
      const beforeTC = land.invaders.filter((u) => u.type === 'town' || u.type === 'city').length;
      dealDamageToEachInvader(state, landId, 1);
      const afterTC = land.invaders.filter((u) => u.type === 'town' || u.type === 'city').length;
      const bonusFear = Math.min(4, Math.max(0, beforeTC - afterTC));
      if (bonusFear > 0) {
        addFear(state, bonusFear);
        addLog(state, 'power', `Mists of Oblivion generated +${bonusFear} extra Fear from destroyed Towns/Cities!`);
      }
      if (thresholdMet) {
        applyDamageOrPrompt(state, player.id, landId, 3, 'Mists of Oblivion (Threshold)');
      }
      break;
    }
    case 'infinite_vitality': {
      land.dahanInvulnerable = true;
      land.preventBlight = true;
      addLog(
        state,
        'power',
        `Infinite Vitality shields ${landId}: Dahan take no damage and all Blight additions are prevented this turn!`
      );
      if (thresholdMet) {
        if (!removeBlightFromLand(state, landId)) {
          const adjBlighted = land.adjacentLandIds.find((id) => state.lands[id]?.blight > 0);
          if (adjBlighted) removeBlightFromLand(state, adjBlighted);
        }
      }
      break;
    }
    case 'dissolve_the_bonds': {
      if (land.invaders.some((u) => u.type === 'city')) {
        const city = removeInvaderOfType(state, landId, 'city');
        land.invaders.push({ id: nextUnitId(state), type: 'explorer', damage: 0, ...(city?.strife ? { strife: city.strife } : {}) });
        land.invaders.push({ id: nextUnitId(state), type: 'explorer', damage: 0 });
      }
      if (land.invaders.some((u) => u.type === 'town')) {
        replaceUnit(state, landId, 'town', 'explorer');
      }
      if (land.dahan > 0) {
        land.dahan -= 1;
        land.invaders.push({ id: nextUnitId(state), type: 'explorer', damage: 0 });
      }
      if (thresholdMet) {
        applyDamageOrPrompt(state, player.id, landId, 2, 'Dissolve the Bonds (Threshold)');
      }
      const expCount = land.invaders.filter((u) => u.type === 'explorer').length;
      if (expCount > 0) {
        maybeQueuePush(
          state,
          player.id,
          landId,
          ['explorer'],
          expCount,
          'Dissolve the Bonds: Push all Explorers'
        );
      }
      break;
    }
  }

  checkVictoryDefeat(state);
  if (land.defend > previousDefend) offerWatchersGather(state, player, land);
}

export function resolvePowerCardOnSpirit(
  state: GameState,
  caster: PlayerState,
  cardId: string,
  targetPlayerId: string
): void {
  const card = ALL_POWERS[cardId];
  const target = getPlayer(state, targetPlayerId);
  if (!card) return;

  const thresholdMet = powerThresholdMet(caster, cardId);

  addLog(
    state,
    'power',
    `${caster.name} resolves ${card.name} on ${target.name}${thresholdMet ? ' (Threshold met!)' : ''}.`
  );
  state.stats.powersUsed += 1;

  if (hasPowerScript(cardId)) {
    queuePowerScript(state, caster, cardId, { targetPlayerId: target.id });
    return;
  }

  switch (cardId) {
    case 'boon_of_watchful_guarding': {
      const lands = landsWithPresence(state, target.id);
      if (lands.length === 1) {
        chooseWatchfulGuardingStrength(state, caster, target, lands[0]);
      } else if (lands.length > 1) {
        queuePending(state, {
          type: 'choose_option',
          playerId: caster.id,
          relatedPlayerId: target.id,
          title: 'Boon of Watchful Guarding',
          description: `Choose a land where ${target.name} has Presence.`,
          options: lands.map(land => ({
            id: land.id,
            label: `${land.id} · ${land.terrain}`,
            detail: `${land.dahan} Dahan · ${land.invaders.length} Invaders`,
          })),
          callbackTag: 'watchful_guarding_land',
        });
      }
      break;
    }
    case 'lightnings_boon': {
      target.slowAsFastAllowed += 2;
      addLog(state, 'power', `${target.name} may use up to 2 Slow Powers as Fast this turn.`);
      break;
    }
    case 'boon_of_vigor': {
      const gain = caster.id === target.id ? 1 : target.played.length;
      target.energy += gain;
      addLog(state, 'power', `${target.name} gained ${gain} Energy from Boon of Vigor.`);
      break;
    }
    case 'gift_of_proliferation': {
      const spirit = SPIRITS[target.spiritId];
      const canEnergy = target.energyTrackRevealed < spirit.energyTrack.length;
      const canPlays = target.playsTrackRevealed < spirit.playsTrack.length;
      if (!canEnergy && !canPlays) {
        addLog(state, 'power', `${target.name} has no Presence remaining on tracks to place.`);
        break;
      }
      const origins = landsWithPresence(state, target.id).map((l) => l.id);
      const validLandIds = getLandsWithinRange(state, origins, 1).filter((id) => canHoldPresence(target, state.lands[id], true));
      if (validLandIds.length > 0) {
        queuePending(state, {
          type: 'place_presence',
          playerId: target.id,
          range: 1,
          selectedTrack: canPlays ? 'plays' : 'energy',
          validLandIds,
        });
      }
      break;
    }
    case 'elemental_boon': {
      queuePending(state, {
        type: 'choose_elements',
        playerId: caster.id,
        targetPlayerId: target.id,
        count: 3,
        chosen: [],
        title: `Elemental Boon: Pick 3 different Elements for ${target.name}${caster.id !== target.id ? ` (and ${caster.name})` : ''}`,
      });
      break;
    }
    case 'encompassing_ward': {
      target.encompassingWardDefend += 2;
      addLog(
        state,
        'power',
        `Defend +2 in every land where ${target.name} has Presence this turn.`
      );
      break;
    }
    case 'gift_of_constancy': {
      target.energy += 2;
      target.giftOfConstancyActive = true;
      if (caster.id !== target.id) {
        caster.giftOfConstancyActive = true;
      }
      addLog(
        state,
        'power',
        `${target.name} gained 2 Energy and will Reclaim 1 played card at end of turn${caster.id !== target.id ? ` (${caster.name} will also Reclaim 1)` : ''}.`
      );
      break;
    }
    case 'gift_of_living_energy': {
      const sacredSites = landsWithPresence(state, caster.id).filter((l) => isSacredSite(caster, l)).length;
      let gain = 1;
      if (caster.id !== target.id) gain += 1;
      if (sacredSites >= 2) gain += 1;
      target.energy += gain;
      addLog(state, 'power', `${target.name} gained +${gain} Energy from Gift of Living Energy.`);
      break;
    }
    case 'gift_of_power': {
      queueMinorDraftForPlayer(state, target.id);
      break;
    }
    case 'reaching_grasp': {
      target.bonusRange += 2;
      addLog(state, 'power', `${target.name} gained +2 Range with all Powers this turn!`);
      break;
    }
    case 'entwined_power': {
      caster.bonusRange += 2;
      if (thresholdMet) {
        caster.energy += 3;
        if (target.id !== caster.id) target.energy += 3;
        addLog(state, 'power', `Entwined Power (Threshold): Spirits gained +3 Energy!`);
      }
      queueMinorDraftForPlayer(state, target.id);
      break;
    }
    case 'powerstorm': {
      const repeats = thresholdMet ? 3 : 1;
      target.energy += 3;
      addLog(
        state,
        'power',
        `Powerstorm granted ${target.name} +3 Energy and up to ${repeats} Power ${repeats === 1 ? 'Repeat' : 'Repeats'}!`
      );
      if (target.played.length > 0) {
        queuePending(state, {
          type: 'repeat_power',
          playerId: caster.id,
          targetPlayerId: target.id,
          maxCost: 99,
          remainingRepeats: repeats,
          title: `Powerstorm: Choose a played Power Card for ${target.name} to Repeat`,
        });
      }
      break;
    }
  }
}

export function resolveInnatePower(
  state: GameState,
  player: PlayerState,
  targetId: string, // landId or targetPlayerId
  innateId = SPIRITS[player.spiritId].innate.id
): void {
  const innate = spiritInnates(player.spiritId).find((power) => power.id === innateId)!;
  const elements = getPlayerElements(player);
  const unlockedTiers = innate.tiers.filter((t) =>
    meetsElementThreshold(elements, t.elements)
  );
  if (unlockedTiers.length === 0) return;

  const maxTier = unlockedTiers[unlockedTiers.length - 1].tierIndex;
  state.stats.powersUsed += 1;

  if (hasPowerScript(innate.id)) {
    const at = state.lands[targetId] ? { landId: targetId } : { targetPlayerId: targetId };
    addLog(state, 'power', `${player.name} uses ${innate.name} on ${state.lands[targetId] ? targetId : getPlayer(state, targetId).name}.`);
    queuePowerScript(state, player, innate.id, at, innate.name, { tiers: unlockedTiers.map((t) => t.tierIndex).join(',') });
    return;
  }

  if (innate.id === 'innate_mischief_and_sabotage') {
    const land = state.lands[targetId];
    if (!land) return;
    const fear = [1, 1, 3, 5][maxTier];
    const defend = [2, 4, 6, 12][maxTier];
    addFear(state, fear);
    land.defend += defend;
    addLog(state, 'power', `Mischief and Sabotage generated ${fear} Fear and added Defend ${defend} in ${targetId}.`);
    offerWatchersGather(state, player, land);
  } else if (innate.id === 'innate_thundering_destruction') {
    const land = state.lands[targetId];
    if (!land) return;
    addLog(
      state,
      'power',
      `${player.name} unleashes Thundering Destruction (Tier ${maxTier + 1}) on ${targetId}!`
    );
    const destroyTownOrCity = () => {
      if (destroyInvaderOfType(state, targetId, 'city')) return;
      destroyInvaderOfType(state, targetId, 'town');
    };
    if (maxTier === 0) {
      destroyInvaderOfType(state, targetId, 'town');
    } else if (maxTier === 1) {
      destroyTownOrCity();
    } else {
      destroyTownOrCity();
      destroyTownOrCity();
    }
  } else if (innate.id === 'innate_massive_flooding') {
    const land = state.lands[targetId];
    if (!land) return;
    addLog(
      state,
      'power',
      `${player.name} unleashes Massive Flooding (Tier ${maxTier + 1}) on ${targetId}!`
    );
    if (maxTier === 0) {
      maybeQueuePush(
        state,
        player.id,
        targetId,
        ['explorer', 'town'],
        1,
        'Massive Flooding: Push 1 Explorer or Town'
      );
    } else if (maxTier === 1) {
      applyDamageOrPrompt(state, player.id, targetId, 2, 'Massive Flooding');
      maybeQueuePush(
        state,
        player.id,
        targetId,
        ['explorer', 'town'],
        3,
        'Massive Flooding: Push up to 3 Explorers/Towns'
      );
    } else {
      const kills = dealDamageToEachInvader(state, targetId, 2);
      addLog(
        state,
        'power',
        `Massive Flooding swept ${targetId} for 2 Damage to every Invader (${kills} destroyed)!`
      );
    }
  } else if (innate.id === 'innate_gift_of_strength') {
    const target = getPlayer(state, targetId);
    const maxCost = maxTier === 0 ? 2 : maxTier === 1 ? 4 : 6;
    addLog(
      state,
      'power',
      `${player.name} uses Gift of Strength (cost <= ${maxCost}) on ${target.name}!`
    );
    queuePending(state, {
      type: 'repeat_power',
      playerId: player.id,
      targetPlayerId: target.id,
      maxCost,
      remainingRepeats: 1,
      title: `Gift of Strength: Choose a Power Card (cost <= ${maxCost}) for ${target.name} to Repeat`,
    });
  } else if (innate.id === 'innate_darkness_swallows') {
    const land = state.lands[targetId];
    if (!land) return;
    addLog(
      state,
      'power',
      `${player.name} unleashes Darkness Swallows the Unwary (Tier ${maxTier + 1}) on ${targetId}!`
    );
    const postTag =
      maxTier === 2
        ? 'darkness_tier2'
        : maxTier === 1
        ? 'darkness_tier1'
        : undefined;
    const queued = maybeQueueGather(
      state,
      player.id,
      targetId,
      ['explorer'],
      1,
      'Darkness Swallows the Unwary: Gather 1 Explorer',
      postTag
    );
    if (!queued && postTag) {
      runPostCallback(state, postTag, player.id, targetId);
    }
  } else if (innate.id === 'innate_lead_furious_assault') {
    const land = state.lands[targetId];
    if (!land) return;
    addLog(
      state,
      'power',
      `${player.name} unleashes Lead the Furious Assault (Tier ${maxTier + 1}) on ${targetId}!`
    );
    const townsToDestroy = Math.floor(land.dahan / 2);
    for (let i = 0; i < townsToDestroy; i++) {
      destroyInvaderOfType(state, targetId, 'town');
    }
    if (maxTier >= 1) {
      const citiesToDestroy = Math.floor(land.dahan / 3);
      for (let i = 0; i < citiesToDestroy; i++) {
        destroyInvaderOfType(state, targetId, 'city');
      }
    }
    if (maxTier >= 2) {
      maybeQueuePush(
        state,
        player.id,
        targetId,
        ['dahan'],
        4,
        'Lead the Furious Assault: Push up to 4 Dahan'
      );
    }
  } else if (innate.id === 'innate_creepers_tear') {
    const land = state.lands[targetId];
    if (!land) return;
    addLog(
      state,
      'power',
      `${player.name} unleashes Creepers Tear into Mortar (Tier ${maxTier + 1}) on ${targetId}!`
    );
    const tcUnits = land.invaders.filter((u) => u.type === 'town' || u.type === 'city');
    if (maxTier === 0) {
      if (tcUnits.length > 0) {
        hurtInvader(state, targetId, tcUnits[0], 1);
      }
    } else if (maxTier === 1) {
      if (tcUnits.length >= 2) {
        dealDamageToEachInvader(state, targetId, 1, ['town', 'city']);
      } else if (tcUnits.length === 1) {
        hurtInvader(state, targetId, tcUnits[0], 2);
      }
    } else {
      addFear(state, 1);
      applyDamageOrPrompt(state, player.id, targetId, 4, 'Creepers Tear into Mortar');
    }
  }

  checkVictoryDefeat(state);
}

export function runPostCallback(
  state: GameState,
  tag: string,
  playerId: string,
  landId: string,
  extra?: { pushedIntoInvaderLand?: boolean }
): void {
  const land = state.lands[landId];
  const player = getPlayer(state, playerId);
  if (!land) return;

  switch (tag) {
    case 'whispered_guidance_fear': {
      if (land.dahan > 0 && land.invaders.length > 0) {
        addFear(state, 1);
        addLog(state, 'power', `Whispered Guidance generated 1 Fear in ${landId}.`);
      }
      break;
    }
    case 'harbingers_fear': {
      if (extra?.pushedIntoInvaderLand) {
        addFear(state, 1);
        addLog(
          state,
          'power',
          'Harbingers of the Lightning: Dahan pushed into Invader land (+1 Fear)!'
        );
      }
      break;
    }
    case 'rivers_bounty_check': {
      if (land.dahan >= 2) {
        land.dahan += 1;
        player.energy += 1;
        addLog(
          state,
          'power',
          `River's Bounty flourished in ${landId}: +1 Dahan and ${player.name} gained +1 Energy!`
        );
      }
      break;
    }
    case 'favors_called_due_check': {
      if (land.invaders.length > 0 && land.dahan > land.invaders.length) {
        addFear(state, 3);
        addLog(
          state,
          'power',
          `Favors Called Due: Dahan outnumber Invaders in ${landId} (+3 Fear)!`
        );
      }
      break;
    }
    case 'sudden_ambush_destroy': {
      let killed = 0;
      for (let i = 0; i < land.dahan; i++) {
        if (destroyInvaderOfType(state, landId, 'explorer')) {
          killed += 1;
        }
      }
      if (killed > 0) {
        addLog(
          state,
          'power',
          `Sudden Ambush: Dahan destroyed ${killed} ${killed === 1 ? 'Explorer' : 'Explorers'} in ${landId}!`
        );
      }
      break;
    }
    case 'call_to_migrate_push': {
      maybeQueuePush(
        state,
        playerId,
        landId,
        ['dahan'],
        3,
        'Call to Migrate: Push up to 3 Dahan'
      );
      break;
    }
    case 'wrap_wings_push': {
      maybeQueuePush(
        state,
        playerId,
        landId,
        ['dahan'],
        5,
        'Wrap in Wings of Sunlight: Push up to 5 Dahan'
      );
      break;
    }
    case 'haunts_add_blight': {
      addBlightToLand(state, landId);
      break;
    }
    case 'darkness_tier1':
    case 'darkness_tier2': {
      let destroyedExp = 0;
      for (let i = 0; i < 2; i++) {
        if (destroyInvaderOfType(state, landId, 'explorer')) {
          destroyedExp += 1;
        }
      }
      if (destroyedExp > 0) {
        addFear(state, destroyedExp);
        addLog(
          state,
          'power',
          `Darkness Swallows the Unwary destroyed ${destroyedExp} ${destroyedExp === 1 ? 'Explorer' : 'Explorers'} (+${destroyedExp} Fear)!`
        );
      }
      if (tag === 'darkness_tier2') {
        applyDamageOrPrompt(
          state,
          playerId,
          landId,
          3,
          'Darkness Swallows the Unwary',
          1
        );
      }
      break;
    }
  }
}

export function resolveChooseOption(
  state: GameState,
  callbackTag: string,
  optionId: string,
  playerId: string,
  landId?: string,
  relatedPlayerId?: string,
  effectKey?: string
): void {
  if (callbackTag === 'effect') {
    answerEffect(state, effectKey, optionId);
    return;
  }
  const player = getPlayer(state, playerId);
  const land = landId ? state.lands[landId] : undefined;

  if (callbackTag === 'animated_wrackroot' && land) {
    if (optionId === 'wilds') {
      addLandToken(state, land, 'wilds');
    } else {
      addFear(state, 1);
      destroyInvaderOfType(state, land.id, 'explorer');
    }
  } else if (callbackTag === 'infested_aquifers' && land) {
    if (optionId === 'damage' && (land.disease ?? 0) > 0) {
      dealDamageToEachInvader(state, land.id, 1);
    } else if (optionId === 'disease' && (land.terrain === 'mountain' || land.terrain === 'wetlands')) {
      addFear(state, 1);
      addLandToken(state, land, 'disease');
    }
  } else if (callbackTag === 'razor_sharp_undergrowth' && land) {
    destroyDahan(state, land, 1);
    if (optionId === 'wounded') land.dahanDamage = 0;
    addLandToken(state, land, 'wilds');
    land.defend += 2;
    offerWatchersGather(state, player, land);
  } else if (callbackTag === 'watchful_guarding_land' && relatedPlayerId) {
    const chosen = state.lands[optionId];
    const target = getPlayer(state, relatedPlayerId);
    if (chosen && (chosen.presence[target.id] ?? 0) > 0) {
      chooseWatchfulGuardingStrength(state, player, target, chosen);
    }
  } else if (callbackTag === 'watchful_guarding_strength' && relatedPlayerId && land) {
    const paid = optionId === 'pay' && player.energy >= 1;
    if (paid) player.energy -= 1;
    applyWatchfulGuarding(state, getPlayer(state, relatedPlayerId), land, paid ? 8 : 4);
  } else if ((callbackTag === 'downgrade_building' || callbackTag === 'crops_wither') && landId) {
    if (optionId === 'city_to_town') replaceUnit(state, landId, 'city', 'town');
    else replaceUnit(state, landId, 'town', 'explorer');
  } else if (callbackTag === 'call_to_tend' && landId) {
    if (optionId === 'remove_blight') {
      removeBlightFromLand(state, landId);
    } else {
      maybeQueuePush(state, playerId, landId, ['dahan'], 3, 'Call to Tend: Push up to 3 Dahan');
    }
  } else if (callbackTag === 'delusions_of_danger' && landId) {
    if (optionId === 'push_explorer') {
      maybeQueuePush(state, playerId, landId, ['explorer'], 1, 'Delusions of Danger: Push 1 Explorer');
    } else {
      addFear(state, 2);
      addLog(state, 'power', 'Delusions of Danger generated 2 Fear.');
    }
  } else if (callbackTag === 'voice_of_thunder' && landId) {
    if (optionId === 'push_dahan') {
      maybeQueuePush(state, playerId, landId, ['dahan'], 4, 'Voice of Thunder: Push up to 4 Dahan');
    } else {
      addFear(state, 2);
      addLog(state, 'power', `Voice of Thunder generated 2 Fear in ${landId}.`);
    }
  } else if (callbackTag === 'overgrow_in_a_night' && landId) {
    if (optionId === 'add_presence') {
      addOnePresenceFromTrackOrFree(state, player, landId, 'Overgrow in a Night');
    } else {
      addFear(state, 3);
      addLog(state, 'power', `Overgrow in a Night generated 3 Fear in ${landId}.`);
    }
  } else if (callbackTag === 'fields_choked_with_growth' && landId) {
    if (optionId === 'push_town') {
      maybeQueuePush(state, playerId, landId, ['town'], 1, 'Fields Choked with Growth: Push 1 Town');
    } else {
      maybeQueuePush(state, playerId, landId, ['dahan'], 3, 'Fields Choked with Growth: Push up to 3 Dahan');
    }
  } else if (callbackTag === 'voracious_growth' && landId) {
    if (optionId === 'remove_blight') {
      removeBlightFromLand(state, landId);
    } else {
      applyDamageOrPrompt(state, playerId, landId, 2, 'Voracious Growth');
    }
  } else if (callbackTag === 'steam_vents' && landId) {
    if (optionId === 'destroy_town') {
      const d = destroyInvaderOfType(state, landId, 'town');
      if (d) addLog(state, 'power', `Steam Vents destroyed 1 Town in ${landId}!`);
    } else {
      const d = destroyInvaderOfType(state, landId, 'explorer');
      if (d) addLog(state, 'power', `Steam Vents destroyed 1 Explorer in ${landId}.`);
    }
  } else if (callbackTag === 'veil_the_nights_hunt' && landId && land) {
    if (optionId === 'dahan_strike') {
      const targets = strikable(state, land).slice(0, land.dahan);
      let kills = 0;
      for (const u of targets) {
        if (hurtInvader(state, landId, u, 1)) kills += 1;
      }
      addLog(
        state,
        'power',
        `Veil the Night's Hunt: ${targets.length} Dahan dealt 1 Damage each (${kills} destroyed).`
      );
    } else {
      maybeQueuePush(state, playerId, landId, ['dahan'], 3, "Veil the Night's Hunt: Push up to 3 Dahan");
    }
  } else if (callbackTag === 'natures_resilience' && landId && land) {
    if (optionId === 'remove_blight') {
      removeBlightFromLand(state, landId);
    } else {
      land.defend += 6;
      addLog(state, 'power', `Nature's Resilience added Defend 6 in ${landId}.`);
      offerWatchersGather(state, player, land);
    }
  } else if (callbackTag === 'call_to_bloodshed' && landId && land) {
    if (optionId === 'damage') {
      applyDamageOrPrompt(state, playerId, landId, land.dahan, 'Call to Bloodshed');
    } else {
      maybeQueueGather(state, playerId, landId, ['dahan'], 3, 'Call to Bloodshed: Gather up to 3 Dahan');
    }
  } else if (callbackTag === 'call_to_isolation' && landId && land) {
    if (optionId === 'push_invaders') {
      maybeQueuePush(
        state,
        playerId,
        landId,
        ['explorer', 'town'],
        land.dahan,
        `Call to Isolation: Push up to ${land.dahan} Explorer/Town`
      );
    } else {
      maybeQueuePush(state, playerId, landId, ['dahan'], 1, 'Call to Isolation: Push 1 Dahan');
    }
  } else if (callbackTag === 'quicken_the_earths_struggles' && landId && land) {
    if (optionId === 'defend_10') {
      land.defend += 10;
      addLog(state, 'power', `Quicken the Earth's Struggles added Defend 10 in ${landId}.`);
      offerWatchersGather(state, player, land);
    } else {
      const kills = dealDamageToEachInvader(state, landId, 1, ['town', 'city']);
      addLog(
        state,
        'power',
        `Quicken the Earth's Struggles dealt 1 Damage to each Town/City in ${landId} (${kills} destroyed).`
      );
    }
  } else if (callbackTag === 'enticing_splendor' && landId) {
    if (optionId === 'gather_inv') {
      maybeQueueGather(state, playerId, landId, ['explorer', 'town'], 1, 'Enticing Splendor: Gather 1 Explorer/Town');
    } else {
      maybeQueueGather(state, playerId, landId, ['dahan'], 2, 'Enticing Splendor: Gather up to 2 Dahan');
    }
  } else if (callbackTag === 'purifying_flame' && landId && land) {
    if (optionId === 'remove_blight') {
      removeBlightFromLand(state, landId);
    } else {
      applyDamageOrPrompt(state, playerId, landId, land.blight, 'Purifying Flame');
    }
  } else if (callbackTag === 'memory_fades_choice') {
    if (optionId === 'forget_card') {
      queuePending(
        state,
        {
          type: 'forget_power',
          playerId,
          reason: `Memory Fades to Dust: ${player.name} must Forget 1 Power Card.`,
        },
        true
      );
    } else {
      const valid = landsWithPresence(state, playerId).map((l) => l.id);
      if (valid.length > 0) {
        queuePending(
          state,
          {
            type: 'destroy_presence',
            playerId,
            validLandIds: valid,
            reason: `Memory Fades to Dust: ${player.name} must destroy 1 Presence.`,
            remainingPlayerIds: [],
          },
          true
        );
      }
    }
  }
}

function replaceUnit(
  state: GameState,
  landId: string,
  fromType: 'city' | 'town',
  toType: 'town' | 'explorer'
): void {
  const land = state.lands[landId];
  if (!land) return;
  const removed = removeInvaderOfType(state, landId, fromType);
  if (removed) {
    // Strife stays with the piece that takes its place.
    land.invaders.push({ id: nextUnitId(state), type: toType, damage: 0, ...(removed.strife ? { strife: removed.strife } : {}) });
    addLog(state, 'power', `Replaced 1 ${fromType} with 1 ${toType} in ${landId}.`);
  }
}

// === ALL 15 OFFICIAL BASEGAME FEAR CARD RESOLVERS ===
export function resolveNextFearCard(
  state: GameState,
  fearIds: string[]
): boolean {
  const queue = [...fearIds];
  while (queue.length > 0) {
    // Dahan Insurrection: what one card stirred up is settled before the next card.
    if (state.raids || state.reprisals) {
      queuePending(state, { type: 'effect_step', playerId: state.players[0].id, script: 'aftermath', step: 0, data: {} });
      queueFearContinue(state, queue);
      return true;
    }
    const fearId = queue.shift()!;
    const card = FEAR_CARDS[fearId];
    if (!card) continue;

    state.discardedFearCards.push(fearId);
    state.stats.fearCardsResolved += 1;
    const tl = state.terrorLevel;
    const text = tl === 1 ? card.terror1 : tl === 2 ? card.terror2 : card.terror3;
    addLog(state, 'fear', `Fear Card "${card.name}" (Terror ${tl}): ${text}`);

    if (hasFearScript(fearId)) {
      queueFearScript(state, fearId, card.name);
      queueFearContinue(state, queue);
      return true;
    }

    // An Ocean is a land for Powers and Blight only.
    const allLands = Object.values(state.lands).filter((l) => !l.isOcean);

    switch (fearId) {
      case 'avoid_the_dahan': {
        if (tl === 1) {
          for (const l of allLands) {
            if (l.dahan >= 2) l.defend += 2;
          }
        } else if (tl === 2) {
          for (const l of allLands) {
            if (l.dahan >= 2) l.defend += 3;
          }
        } else {
          for (const l of allLands) {
            if (l.dahan >= 2) removeInvaderOfType(state, l.id, 'explorer');
          }
        }
        break;
      }
      case 'belief_takes_root': {
        const def = tl === 3 ? 3 : 2;
        for (const l of allLands) {
          if (Object.values(l.presence).some((c) => c > 0)) {
            l.defend += def;
          }
        }
        if (tl === 2) {
          for (const p of state.players) {
            const bonus = allLands.filter((l) => isSacredSite(p, l) && l.invaders.length > 0).length;
            if (bonus > 0) {
              p.energy += bonus;
              addLog(state, 'fear', `${p.name} gained +${bonus} Energy from Belief Takes Root.`);
            }
          }
        } else if (tl === 3) {
          const valid = allLands
            .filter(
              (l) =>
                Object.values(l.presence).some((c) => c > 0) &&
                l.invaders.some((u) => u.type === 'explorer' || u.type === 'town')
            )
            .map((l) => l.id);
          if (valid.length > 0) {
            queuePending(state, {
              type: 'choose_fear_land',
              fearCardId: fearId,
              terrorLevel: tl,
              title: `${card.name} (Terror III)`,
              description: text,
              validLandIds: valid,
              effectKey: 'emigration_2',
              remainingFearIds: queue,
            });
            return true;
          }
        }
        break;
      }
      case 'dahan_enheartened': {
        const valid = allLands
          .filter((l) =>
            tl === 1 ? l.invaders.length > 0 : l.invaders.length > 0 || l.dahan > 0
          )
          .map((l) => l.id);
        if (valid.length > 0) {
          queuePending(state, {
            type: 'choose_fear_land',
            fearCardId: fearId,
            terrorLevel: tl,
            title: `${card.name} (Terror ${tl})`,
            description: text,
            validLandIds: valid,
            effectKey: `dahan_enheartened_${tl}`,
            remainingFearIds: queue,
          });
          return true;
        }
        break;
      }
      case 'dahan_on_their_guard': {
        for (const l of allLands) {
          if (l.dahan > 0) {
            if (tl === 1) l.defend += l.dahan;
            else if (tl === 2) l.defend += 1 + l.dahan;
            else l.defend += l.dahan * 2;
          }
        }
        break;
      }
      case 'dahan_raid': {
        const valid = allLands
          .filter((l) => l.dahan > 0 && l.invaders.length > 0)
          .map((l) => l.id);
        if (valid.length > 0) {
          queuePending(state, {
            type: 'choose_fear_land',
            fearCardId: fearId,
            terrorLevel: tl,
            title: `${card.name} (Terror ${tl})`,
            description: text,
            validLandIds: valid,
            effectKey: `dahan_raid_${tl}`,
            remainingFearIds: queue,
          });
          return true;
        }
        break;
      }
      case 'emigration_accelerates': {
        const valid = allLands
          .filter((l) => (tl < 3 ? l.isCoastal : true) && l.invaders.length > 0)
          .map((l) => l.id);
        if (valid.length > 0) {
          queuePending(state, {
            type: 'choose_fear_land',
            fearCardId: fearId,
            terrorLevel: tl,
            title: `${card.name} (Terror ${tl})`,
            description: text,
            validLandIds: valid,
            effectKey: tl === 1 ? 'emigration_1' : 'emigration_2',
            remainingFearIds: queue,
          });
          return true;
        }
        break;
      }
      case 'fear_of_the_unseen': {
        const valid = allLands
          .filter((l) => {
            if (l.invaders.length === 0) return false;
            if (tl === 1) {
              return (
                state.players.some((p) => isSacredSite(p, l)) &&
                l.invaders.some((u) => u.type === 'explorer' || u.type === 'town')
              );
            }
            return Object.values(l.presence).some((c) => c > 0);
          })
          .map((l) => l.id);
        if (valid.length > 0) {
          queuePending(state, {
            type: 'choose_fear_land',
            fearCardId: fearId,
            terrorLevel: tl,
            title: `${card.name} (Terror ${tl})`,
            description: text,
            validLandIds: valid,
            effectKey: tl < 3 ? 'unseen_2' : 'unseen_3',
            remainingFearIds: queue,
          });
          return true;
        }
        break;
      }
      case 'isolation': {
        const maxInv = tl === 1 ? 1 : 2;
        const valid = allLands
          .filter((l) => l.invaders.length > 0 && l.invaders.length <= maxInv)
          .map((l) => l.id);
        if (valid.length > 0) {
          queuePending(state, {
            type: 'choose_fear_land',
            fearCardId: fearId,
            terrorLevel: tl,
            title: `${card.name} (Terror ${tl})`,
            description: text,
            validLandIds: valid,
            effectKey: tl < 3 ? 'emigration_2' : 'unseen_3',
            remainingFearIds: queue,
          });
          return true;
        }
        break;
      }
      case 'overseas_trade_seems_safer': {
        const def = tl === 1 ? 3 : tl === 2 ? 6 : 9;
        for (const l of allLands) {
          if (l.isCoastal) {
            l.defend += def;
            if (tl === 3) removeInvaderOfType(state, l.id, 'explorer');
          }
        }
        break;
      }
      case 'retreat': {
        const valid = allLands
          .filter((l) => (tl < 3 ? !l.isCoastal : true) && l.invaders.length > 0)
          .map((l) => l.id);
        if (valid.length > 0) {
          queuePending(state, {
            type: 'choose_fear_land',
            fearCardId: fearId,
            terrorLevel: tl,
            title: `${card.name} (Terror ${tl})`,
            description: text,
            validLandIds: valid,
            effectKey: `retreat_${tl}`,
            remainingFearIds: queue,
          });
          return true;
        }
        break;
      }
      case 'scapegoats': {
        for (const l of allLands) {
          const towns = l.invaders.filter((u) => u.type === 'town').length;
          const cities = l.invaders.filter((u) => u.type === 'city').length;
          if (tl === 1) {
            for (let i = 0; i < towns; i++) destroyInvaderOfType(state, l.id, 'explorer');
          } else if (tl === 2) {
            for (let i = 0; i < towns + cities * 2; i++) destroyInvaderOfType(state, l.id, 'explorer');
          } else {
            if (towns + cities > 0) {
              while (destroyInvaderOfType(state, l.id, 'explorer')) {
                // destroy all explorers
              }
            }
            for (let i = 0; i < cities; i++) destroyInvaderOfType(state, l.id, 'town');
          }
        }
        break;
      }
      case 'seek_safety': {
        if (tl < 3) {
          const def = tl === 1 ? 2 : 4;
          for (const l of allLands) {
            if (!l.isCoastal) l.defend += def;
          }
        } else {
          const valid = allLands
            .filter(
              (l) =>
                l.invaders.length > 0 && !l.invaders.some((u) => u.type === 'city')
            )
            .map((l) => l.id);
          if (valid.length > 0) {
            queuePending(state, {
              type: 'choose_fear_land',
              fearCardId: fearId,
              terrorLevel: tl,
              title: `${card.name} (Terror III)`,
              description: text,
              validLandIds: valid,
              effectKey: 'retreat_3',
              remainingFearIds: queue,
            });
            return true;
          }
        }
        break;
      }
      case 'tall_tales_of_savagery': {
        if (tl < 3) {
          const valid = allLands
            .filter((l) => l.dahan > 0 && l.invaders.length > 0)
            .map((l) => l.id);
          if (valid.length > 0) {
            queuePending(state, {
              type: 'choose_fear_land',
              fearCardId: fearId,
              terrorLevel: tl,
              title: `${card.name} (Terror ${tl})`,
              description: text,
              validLandIds: valid,
              effectKey: tl === 1 ? 'remove_explorer' : 'tall_tales_2',
              remainingFearIds: queue,
            });
            return true;
          }
        } else {
          for (const l of allLands) {
            if (l.dahan > 0) {
              if (!removeInvaderOfType(state, l.id, 'town')) {
                removeInvaderOfType(state, l.id, 'explorer');
                removeInvaderOfType(state, l.id, 'explorer');
              }
            }
            if (l.dahan >= 2) {
              removeInvaderOfType(state, l.id, 'city');
            }
          }
        }
        break;
      }
      case 'trade_suffers': {
        if (tl === 1) {
          for (const l of allLands) {
            if (l.invaders.some((u) => u.type === 'city')) {
              l.skipInvaderActions = true;
            }
          }
        } else {
          const valid = allLands
            .filter(
              (l) =>
                l.isCoastal &&
                l.invaders.some((u) =>
                  tl === 2 ? u.type === 'town' : u.type === 'town' || u.type === 'city'
                )
            )
            .map((l) => l.id);
          if (valid.length > 0) {
            queuePending(state, {
              type: 'choose_fear_land',
              fearCardId: fearId,
              terrorLevel: tl,
              title: `${card.name} (Terror ${tl})`,
              description: text,
              validLandIds: valid,
              effectKey: tl === 2 ? 'trade_suffers_2' : 'trade_suffers_3',
              remainingFearIds: queue,
            });
            return true;
          }
        }
        break;
      }
      case 'wary_of_the_interior': {
        const valid = allLands
          .filter((l) => (tl < 3 ? !l.isCoastal : true) && l.invaders.length > 0)
          .map((l) => l.id);
        if (valid.length > 0) {
          queuePending(state, {
            type: 'choose_fear_land',
            fearCardId: fearId,
            terrorLevel: tl,
            title: `${card.name} (Terror ${tl})`,
            description: text,
            validLandIds: valid,
            effectKey: tl === 1 ? 'emigration_1' : 'emigration_2',
            remainingFearIds: queue,
          });
          return true;
        }
        break;
      }
    }
  }
  return false;
}

export function applyFearLandEffect(
  state: GameState,
  effectKey: string,
  landId: string
): void {
  const land = state.lands[landId];
  if (!land) return;

  switch (effectKey) {
    case 'remove_explorer':
      removeInvaderOfType(state, landId, 'explorer');
      break;
    case 'remove_town':
      removeInvaderOfType(state, landId, 'town');
      break;
    case 'tall_tales_2':
      if (!removeInvaderOfType(state, landId, 'town')) {
        removeInvaderOfType(state, landId, 'explorer');
        removeInvaderOfType(state, landId, 'explorer');
      }
      break;
    case 'dahan_raid_1':
      applyDamageOrPrompt(state, state.players[0].id, landId, 1, 'Dahan Raid');
      break;
    case 'dahan_raid_2':
      applyDamageOrPrompt(state, state.players[0].id, landId, land.dahan, 'Dahan Raid');
      break;
    case 'dahan_raid_3':
      applyDamageOrPrompt(state, state.players[0].id, landId, land.dahan * 2, 'Dahan Raid');
      break;
    case 'dahan_enheartened_1': {
      const adj = land.adjacentLandIds.find((id) => state.lands[id]?.dahan > 0);
      if (adj) {
        moveDahan(state, state.lands[adj], land);
      } else if (land.dahan > 0) {
        land.defend += 2;
      }
      break;
    }
    case 'dahan_enheartened_2': {
      let moved = 0;
      for (const adjId of land.adjacentLandIds) {
        while (moved < 2 && state.lands[adjId]?.dahan > 0) {
          moveDahan(state, state.lands[adjId], land);
          moved++;
        }
      }
      if (land.dahan > 0) {
        applyDamageOrPrompt(state, state.players[0].id, landId, 1, 'Dahan Enheartened');
      }
      break;
    }
    case 'dahan_enheartened_3': {
      let moved = 0;
      for (const adjId of land.adjacentLandIds) {
        while (moved < 2 && state.lands[adjId]?.dahan > 0) {
          moveDahan(state, state.lands[adjId], land);
          moved++;
        }
      }
      if (land.dahan > 0) {
        applyDamageOrPrompt(state, state.players[0].id, landId, land.dahan, 'Dahan Enheartened');
      }
      break;
    }
    case 'emigration_1':
      removeInvaderOfType(state, landId, 'explorer');
      break;
    case 'emigration_2':
      if (!removeInvaderOfType(state, landId, 'town')) {
        removeInvaderOfType(state, landId, 'explorer');
      }
      break;
    case 'emigration_3':
      removeInvaderOfType(state, landId, 'town');
      removeInvaderOfType(state, landId, 'explorer');
      break;
    case 'unseen_2':
      if (!removeInvaderOfType(state, landId, 'town')) {
        removeInvaderOfType(state, landId, 'explorer');
      }
      break;
    case 'unseen_3':
      if (!removeInvaderOfType(state, landId, 'city')) {
        if (!removeInvaderOfType(state, landId, 'town')) {
          removeInvaderOfType(state, landId, 'explorer');
        }
      }
      break;
    case 'retreat_1':
      removeInvaderOfType(state, landId, 'explorer');
      break;
    case 'retreat_2':
      if (!removeInvaderOfType(state, landId, 'town')) {
        removeInvaderOfType(state, landId, 'explorer');
      }
      removeInvaderOfType(state, landId, 'explorer');
      break;
    case 'retreat_3':
      removeInvaderOfType(state, landId, 'town');
      removeInvaderOfType(state, landId, 'explorer');
      break;
    case 'trade_suffers_2':
      replaceUnit(state, landId, 'town', 'explorer');
      break;
    case 'trade_suffers_3':
      downgradeTopInvader(state, landId);
      break;
  }

  addLog(state, 'fear', `Fear effect resolved on ${landId}.`);
  checkVictoryDefeat(state);
}
