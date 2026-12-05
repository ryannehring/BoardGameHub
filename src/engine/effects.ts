import {
  addBlightToLand,
  addFear,
  addLog,
  applyDamageOrPrompt,
  checkVictoryDefeat,
  dealDamageToEachInvader,
  destroyInvaderOfType,
  getPlayer,
  getPlayerElements,
  isSacredSite,
  meetsElementThreshold,
  nextUnitId,
  queuePending,
  removeBlightFromLand,
  removeInvaderOfType,
} from './coreOps';
import { ALL_POWERS, FEAR_CARDS } from './powers';
import { SPIRITS } from './spirits';
import {
  GameState,
  LandState,
  MovableTokenType,
  PlayerState,
} from './types';

function hasMovableInLand(land: LandState, types: MovableTokenType[]): boolean {
  if (types.includes('dahan') && land.dahan > 0) return true;
  return land.invaders.some((u) => types.includes(u.type));
}

function hasMovableInAdjacent(
  state: GameState,
  land: LandState,
  types: MovableTokenType[]
): boolean {
  return land.adjacentLandIds.some((adjId) => {
    const adj = state.lands[adjId];
    return adj && hasMovableInLand(adj, types);
  });
}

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
  onCompleteTag?: string
): boolean {
  const land = state.lands[targetLandId];
  if (!land || maxCount <= 0) return false;
  if (!hasMovableInAdjacent(state, land, allowedTypes)) return false;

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

export function resolvePowerCardOnLand(
  state: GameState,
  player: PlayerState,
  cardId: string,
  landId: string
): void {
  const card = ALL_POWERS[cardId];
  const land = state.lands[landId];
  if (!card || !land) return;

  const elements = getPlayerElements(player);
  const thresholdMet = card.threshold
    ? meetsElementThreshold(elements, card.threshold.elements)
    : false;

  addLog(
    state,
    'power',
    `${player.name} resolves ${card.name} on ${landId}${thresholdMet ? ' (Threshold met!)' : ''}.`
  );
  state.stats.powersUsed += 1;

  switch (cardId) {
    // === UNIQUE POWERS ===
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
      const hasCity = land.invaders.some((u) => u.type === 'city');
      const hasTown = land.invaders.some((u) => u.type === 'town');
      if (hasCity && hasTown) {
        queuePending(state, {
          type: 'choose_option',
          playerId: player.id,
          title: 'Crops Wither and Fade',
          description: `Choose which downgrade to perform in ${landId}:`,
          landId,
          options: [
            { id: 'city_to_town', label: 'City -> Town', detail: 'Replace 1 City with 1 Town' },
            { id: 'town_to_explorer', label: 'Town -> Explorer', detail: 'Replace 1 Town with 1 Explorer' },
          ],
          callbackTag: 'crops_wither',
        });
      } else if (hasCity) {
        replaceUnit(state, landId, 'city', 'town');
      } else if (hasTown) {
        replaceUnit(state, landId, 'town', 'explorer');
      }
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

    // === MINOR POWERS ===
    case 'call_to_migrate': {
      maybeQueueGather(
        state,
        player.id,
        landId,
        ['dahan'],
        3,
        'Call to Migrate: Gather up to 3 Dahan',
        'call_to_migrate_push'
      );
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
    case 'devouring_ants': {
      addFear(state, 1);
      const dmg = land.terrain === 'jungle' || land.terrain === 'sands' ? 2 : 1;
      applyDamageOrPrompt(state, player.id, landId, dmg, 'Devouring Ants');
      break;
    }
    case 'drift_down_into_slumber': {
      const def = land.terrain === 'jungle' || land.terrain === 'sands' ? 4 : 1;
      land.defend += def;
      addLog(state, 'power', `Drift Down into Slumber added Defend ${def} in ${landId}.`);
      break;
    }
    case 'drought': {
      addFear(state, 3);
      for (let i = 0; i < 3; i++) {
        destroyInvaderOfType(state, landId, 'town');
      }
      dealDamageToEachInvader(state, landId, 1, ['town', 'city']);
      addBlightToLand(state, landId);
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
    case 'natures_resilience': {
      land.defend += 6;
      addLog(state, 'power', `Nature's Resilience added Defend 6 in ${landId}.`);
      if (thresholdMet) {
        removeBlightFromLand(state, landId);
      }
      break;
    }
    case 'pull_beneath_the_earth': {
      const bonus = land.terrain === 'sands' || land.terrain === 'wetlands';
      addFear(state, bonus ? 2 : 1);
      applyDamageOrPrompt(
        state,
        player.id,
        landId,
        bonus ? 2 : 1,
        'Pull Beneath the Hungry Earth'
      );
      break;
    }
    case 'purifying_flame': {
      addFear(state, 1);
      const hadBlight = land.blight > 0;
      if (hadBlight) removeBlightFromLand(state, landId);
      applyDamageOrPrompt(
        state,
        player.id,
        landId,
        hadBlight ? 2 : 1,
        'Purifying Flame'
      );
      break;
    }
    case 'quicken_the_earths_struggles': {
      dealDamageToEachInvader(state, landId, 1);
      if (land.dahan > 0) {
        land.defend += 2;
        addLog(state, 'power', `Defend 2 added to ${landId}.`);
      }
      break;
    }
    case 'rain_of_blood': {
      const hasTownOrCity = land.invaders.some(
        (u) => u.type === 'town' || u.type === 'city'
      );
      const f = hasTownOrCity ? 3 : 2;
      addFear(state, f);
      addLog(state, 'power', `Rain of Blood generated ${f} Fear.`);
      break;
    }
    case 'sap_the_strength': {
      land.defend += 5;
      addLog(state, 'power', `Sap the Strength added Defend 5 in ${landId}.`);
      break;
    }
    case 'shadows_of_the_burning_forest': {
      addFear(state, 2);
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
      break;
    }
    case 'steam_vents': {
      addFear(state, 1);
      const d = destroyInvaderOfType(state, landId, 'explorer');
      if (d) addLog(state, 'power', `Steam Vents destroyed 1 Explorer in ${landId}.`);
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

    // === MAJOR POWERS ===
    case 'cleansing_floods': {
      const dmg = thresholdMet ? 14 : 4;
      removeBlightFromLand(state, landId);
      applyDamageOrPrompt(state, player.id, landId, dmg, 'Cleansing Floods');
      break;
    }
    case 'dissolve_the_bonds': {
      if (land.invaders.some((u) => u.type === 'city')) {
        removeInvaderOfType(state, landId, 'city');
        land.invaders.push({ id: nextUnitId(state), type: 'explorer', damage: 0 });
        land.invaders.push({ id: nextUnitId(state), type: 'explorer', damage: 0 });
      }
      if (land.invaders.some((u) => u.type === 'town')) {
        replaceUnit(state, landId, 'town', 'explorer');
      }
      if (land.invaders.some((u) => u.type === 'town')) {
        removeInvaderOfType(state, landId, 'town');
        land.dahan += 1;
      }
      if (thresholdMet) {
        maybeQueuePush(
          state,
          player.id,
          landId,
          ['explorer', 'town'],
          3,
          'Dissolve the Bonds: Push up to 3 Explorers/Towns'
        );
      }
      break;
    }
    case 'manifest_incarnation': {
      addFear(state, thresholdMet ? 10 : 6);
      destroyInvaderOfType(state, landId, 'city');
      destroyInvaderOfType(state, landId, 'town');
      dealDamageToEachInvader(state, landId, thresholdMet ? 3 : 1);
      break;
    }
    case 'paralyzing_fright': {
      addFear(state, thresholdMet ? 8 : 4);
      land.skipInvaderActions = true;
      addLog(state, 'power', `Invaders skip all Actions in ${landId} this turn.`);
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
      land.dahan = 0;
      addBlightToLand(state, landId);
      let dmg = 7;
      if (thresholdMet) {
        dmg += 4 * land.blight;
        addFear(state, land.blight);
      }
      applyDamageOrPrompt(state, player.id, landId, dmg, 'Poisoned Land');
      break;
    }
    case 'talons_of_lightning': {
      addFear(state, thresholdMet ? 5 : 3);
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
    case 'tsunami': {
      addFear(state, 2);
      land.dahan = Math.max(0, land.dahan - 2);
      applyDamageOrPrompt(state, player.id, landId, 8, 'Tsunami');
      if (thresholdMet) {
        const otherCoastal = Object.values(state.lands).filter(
          (l) => l.boardId === land.boardId && l.isCoastal && l.id !== landId
        );
        for (const coastalLand of otherCoastal) {
          addFear(state, 1);
          coastalLand.dahan = Math.max(0, coastalLand.dahan - 1);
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
    case 'vengeance_of_the_dead': {
      addFear(state, thresholdMet ? 5 : 3);
      const dmg = (land.dahan + land.blight) * 2 + (thresholdMet ? 3 : 0);
      applyDamageOrPrompt(state, player.id, landId, dmg, 'Vengeance of the Dead');
      break;
    }
    case 'vigor_of_the_breaking_dawn': {
      const dmg = land.dahan * 2 + (thresholdMet ? 2 : 0);
      if (thresholdMet) land.defend += 4;
      applyDamageOrPrompt(state, player.id, landId, dmg, 'Vigor of the Breaking Dawn');
      maybeQueuePush(
        state,
        player.id,
        landId,
        ['dahan'],
        2,
        'Vigor of the Breaking Dawn: Push up to 2 Dahan'
      );
      break;
    }
  }

  checkVictoryDefeat(state);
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

  const elements = getPlayerElements(caster);
  const thresholdMet = card.threshold
    ? meetsElementThreshold(elements, card.threshold.elements)
    : false;

  addLog(
    state,
    'power',
    `${caster.name} resolves ${card.name} on ${target.name}${thresholdMet ? ' (Threshold met!)' : ''}.`
  );
  state.stats.powersUsed += 1;

  switch (cardId) {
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
    case 'elemental_boon': {
      queuePending(state, {
        type: 'choose_elements',
        playerId: caster.id,
        targetPlayerId: target.id,
        count: 3,
        chosen: [],
        title: `Elemental Boon: Pick 3 different Elements for ${target.name}`,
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
      addLog(
        state,
        'power',
        `${target.name} gained 2 Energy and will Reclaim 1 played card at end of turn.`
      );
      break;
    }
    case 'powerstorm': {
      const energyGain = thresholdMet ? 6 : 3;
      const repeats = thresholdMet ? 3 : 2;
      target.energy += energyGain;
      addLog(
        state,
        'power',
        `Powerstorm granted ${target.name} +${energyGain} Energy and up to ${repeats} Power Repeats!`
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
  targetId: string // landId or targetPlayerId
): void {
  const spirit = SPIRITS[player.spiritId];
  const elements = getPlayerElements(player);
  const unlockedTiers = spirit.innate.tiers.filter((t) =>
    meetsElementThreshold(elements, t.elements)
  );
  if (unlockedTiers.length === 0) return;

  const maxTier = unlockedTiers[unlockedTiers.length - 1].tierIndex;
  state.stats.powersUsed += 1;

  if (spirit.innate.id === 'innate_thundering_destruction') {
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
  } else if (spirit.innate.id === 'innate_massive_flooding') {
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
  } else if (spirit.innate.id === 'innate_gift_of_strength') {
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
  } else if (spirit.innate.id === 'innate_darkness_swallows') {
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
          `Darkness Swallows the Unwary destroyed ${destroyedExp} Explorer(s) (+${destroyedExp} Fear)!`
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
  landId?: string
): void {
  if (callbackTag === 'crops_wither' && landId) {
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
    land.invaders.push({ id: nextUnitId(state), type: toType, damage: 0 });
    addLog(state, 'power', `Replaced 1 ${fromType} with 1 ${toType} in ${landId}.`);
  }
}

// === FEAR CARD RESOLUTION ===
export function resolveNextFearCard(
  state: GameState,
  fearIds: string[]
): boolean {
  // Returns true if an interactive choice was queued (pause Invader Phase until resolved)
  const queue = [...fearIds];
  while (queue.length > 0) {
    const fearId = queue.shift()!;
    const card = FEAR_CARDS[fearId];
    if (!card) continue;

    state.discardedFearCards.push(fearId);
    state.stats.fearCardsResolved += 1;
    const tl = state.terrorLevel;
    const text = tl === 1 ? card.terror1 : tl === 2 ? card.terror2 : card.terror3;
    addLog(state, 'fear', `Fear Card "${card.name}" (Terror ${tl}): ${text}`);

    const allLands = Object.values(state.lands);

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
        const def = tl === 1 ? 2 : tl === 2 ? 3 : 4;
        for (const l of allLands) {
          if (Object.values(l.presence).some((c) => c > 0)) {
            l.defend += def;
          }
        }
        if (tl === 3) {
          const valid = allLands
            .filter(
              (l) =>
                Object.values(l.presence).some((c) => c > 0) &&
                l.invaders.some((u) => u.type === 'explorer')
            )
            .map((l) => l.id);
          if (valid.length > 0) {
            queuePending(state, {
              type: 'choose_fear_land',
              fearCardId: fearId,
              terrorLevel: tl,
              title: `${card.name} (Terror III)`,
              description: 'Choose a land with Presence to Remove 1 Explorer.',
              validLandIds: valid,
              effectKey: 'remove_explorer',
              remainingFearIds: queue,
            });
            return true;
          }
        }
        break;
      }
      case 'dahan_on_their_guard': {
        const mult = tl === 1 ? 1 : 2;
        for (const l of allLands) {
          if (l.dahan > 0) {
            l.defend += l.dahan * mult;
            if (tl === 3 && l.invaders.length > 0) {
              dealDamageToEachInvader(state, l.id, 1);
            }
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
          .filter((l) => l.isCoastal && l.invaders.length > 0)
          .map((l) => l.id);
        if (valid.length > 0) {
          queuePending(state, {
            type: 'choose_fear_land',
            fearCardId: fearId,
            terrorLevel: tl,
            title: `${card.name} (Terror ${tl})`,
            description: text,
            validLandIds: valid,
            effectKey: `emigration_${tl}`,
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
                l.invaders.some((u) => u.type === 'explorer')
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
            effectKey: `unseen_${tl}`,
            remainingFearIds: queue,
          });
          return true;
        }
        break;
      }
      case 'isolation': {
        const valid = allLands.map((l) => l.id);
        queuePending(state, {
          type: 'choose_fear_land',
          fearCardId: fearId,
          terrorLevel: tl,
          title: `${card.name} (Terror ${tl})`,
          description: text,
          validLandIds: valid,
          effectKey: `isolation_${tl}`,
          remainingFearIds: queue,
        });
        return true;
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
        const valid = allLands.filter((l) => l.invaders.length > 0).map((l) => l.id);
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
        const valid = allLands
          .filter((l) => {
            if (tl === 1) {
              return (
                l.invaders.some((u) => u.type === 'town') &&
                l.invaders.some((u) => u.type === 'explorer')
              );
            }
            if (tl === 2) {
              return l.invaders.some((u) => u.type === 'town' || u.type === 'city');
            }
            return l.invaders.some((u) => u.type === 'city');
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
            effectKey: `scapegoats_${tl}`,
            remainingFearIds: queue,
          });
          return true;
        }
        break;
      }
      case 'seek_safety': {
        const def = tl === 1 ? 2 : 4;
        for (const l of allLands) {
          if (!l.isCoastal) l.defend += def;
        }
        if (tl === 3) {
          const valid = allLands
            .filter((l) => !l.isCoastal && l.invaders.some((u) => u.type === 'explorer'))
            .map((l) => l.id);
          if (valid.length > 0) {
            queuePending(state, {
              type: 'choose_fear_land',
              fearCardId: fearId,
              terrorLevel: tl,
              title: `${card.name} (Terror III)`,
              description: 'Choose an Inland land to Remove 1 Explorer.',
              validLandIds: valid,
              effectKey: 'remove_explorer',
              remainingFearIds: queue,
            });
            return true;
          }
        }
        break;
      }
      case 'tall_tales_of_savagery': {
        const gain = tl === 1 ? 1 : 2;
        for (const p of state.players) p.energy += gain;
        if (tl === 1) {
          for (const l of allLands) {
            if (l.dahan >= 2) l.defend += 2;
          }
        } else {
          const targetType = tl === 2 ? 'explorer' : 'town';
          const valid = allLands
            .filter(
              (l) => l.dahan > 0 && l.invaders.some((u) => u.type === targetType)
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
              effectKey: tl === 2 ? 'remove_explorer' : 'remove_town',
              remainingFearIds: queue,
            });
            return true;
          }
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
    case 'dahan_raid_1':
      applyDamageOrPrompt(state, state.players[0].id, landId, 1, 'Dahan Raid');
      break;
    case 'dahan_raid_2':
      applyDamageOrPrompt(state, state.players[0].id, landId, land.dahan, 'Dahan Raid');
      break;
    case 'dahan_raid_3':
      applyDamageOrPrompt(state, state.players[0].id, landId, land.dahan * 2, 'Dahan Raid');
      break;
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
    case 'unseen_1':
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
    case 'isolation_1':
      land.defend += 2;
      break;
    case 'isolation_2':
      land.skipInvaderActions = true;
      break;
    case 'isolation_3':
      land.skipInvaderActions = true;
      removeInvaderOfType(state, landId, 'explorer');
      break;
    case 'retreat_1':
      removeInvaderOfType(state, landId, 'explorer');
      break;
    case 'retreat_2':
      removeInvaderOfType(state, landId, 'explorer');
      removeInvaderOfType(state, landId, 'explorer');
      break;
    case 'retreat_3':
      removeInvaderOfType(state, landId, 'town');
      removeInvaderOfType(state, landId, 'explorer');
      break;
    case 'scapegoats_1':
      destroyInvaderOfType(state, landId, 'explorer');
      break;
    case 'scapegoats_2':
      destroyInvaderOfType(state, landId, 'town');
      break;
    case 'scapegoats_3':
      if (!destroyInvaderOfType(state, landId, 'city')) {
        destroyInvaderOfType(state, landId, 'town');
        destroyInvaderOfType(state, landId, 'town');
      }
      break;
  }

  addLog(state, 'fear', `Fear effect resolved on ${landId}.`);
  checkVictoryDefeat(state);
}
