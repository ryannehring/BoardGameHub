import {
  addScripts, asPlayer, describeUnit, distinctUnits, drawCards, Effect, has, ids, opt, perPlayer, splitDamage, type Option, type Step,
} from './branchAndClawEffects';
import {
  addBlightToLand,
  addFear,
  addLog,
  canHoldPresence,
  checkVictoryDefeat,
  dealDamageToEachInvader,
  destroyDahan,
  destroyInvaderUnit,
  destroyPresence,
  getLandsWithinRange,
  getPlayer,
  getPlayerElements,
  getValidTargetLands,
  hasMovableInAdjacent,
  hurtInvader,
  invaderAttack,
  invaderHealth,
  isSacredSite,
  landsWithPresence,
  moveDahan,
  movePresence,
  nextUnitId,
  queuePending,
  removeBlightFromLand,
  strikable,
} from './coreOps';
import { offerWatchersGather } from './effects';
import { ALL_POWERS } from './powers';
import { SPIRITS, spiritInnates } from './spirits';
import type { GameState, InvaderUnit, LandState, MovableTokenType, PlayerState } from './types';

// Scripts for the base game's Power Cards, Innate Powers and Fear Cards, the Branch & Claw
// Minor Powers that were still resolved by hand, and the base Spirits' special rules.
// Every "choose", "may" and "up to" is asked of the player; nothing is picked for them.

type UnitType = InvaderUnit['type'];
const ET: UnitType[] = ['explorer', 'town'];
const TC: UnitType[] = ['town', 'city'];
const ANY: UnitType[] = ['explorer', 'town', 'city'];
const unitName: Record<UnitType, string> = { explorer: 'Explorer', town: 'Town', city: 'City' };

const tiers = (c: Effect) => c.str('tiers').split(',').filter(Boolean).map(Number);
const tier = (c: Effect, n: number) => tiers(c).includes(n);
const list = (c: Effect, key: string) => c.str(key).split(',').filter(Boolean);
const terrain = (land: LandState, ...kinds: LandState['terrain'][]) => kinds.includes(land.terrain);
const count = (land: LandState | undefined, types: UnitType[]) => land?.invaders.filter(u => types.includes(u.type)).length ?? 0;
const adjacent = (c: Effect, land: LandState) => land.adjacentLandIds.map(id => c.state.lands[id]).filter(l => l && (c.isPower || !l.isOcean));
const hasPresence = (land: LandState) => Object.values(land.presence).some(n => n > 0);
const tl = (c: Effect) => c.num('terror');
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** A Repeat is a new use of the Power, so Bringer's dreams start over. */
const repeatPower = (c: Effect) => {
  if (c.state.power?.dream) c.state.power.dream = { hurt: {}, done: [] };
};

const trackLeft = (player: PlayerState) => {
  const spirit = SPIRITS[player.spiritId];
  return player.energyTrackRevealed < spirit.energyTrack.length || player.playsTrackRevealed < spirit.playsTrack.length;
};

/** The Spirit takes 1 Presence from a track of their choice and adds it to the land. */
function addPresenceFromTrack(c: Effect, player: PlayerState, landId: string): void {
  const spirit = SPIRITS[player.spiritId];
  const canEnergy = player.energyTrackRevealed < spirit.energyTrack.length;
  if (!trackLeft(player)) { c.log(`${player.name} has no Presence left on their tracks.`); return; }
  queuePending(c.state, { type: 'place_presence', playerId: player.id, range: 0, selectedTrack: canEnergy ? 'energy' : 'plays', validLandIds: [landId] });
}

/** Like `c.push`, but for another player than the caster. */
function pushFor(c: Effect, playerId: string, landId: string, types: MovableTokenType[], max: number, title: string, required = false) {
  const land = c.state.lands[landId];
  if (!land || max <= 0 || !land.adjacentLandIds.length) return;
  if (!land.invaders.some(u => types.includes(u.type)) && !(types.includes('dahan') && land.dahan)) return;
  queuePending(c.state, {
    type: 'push_tokens', playerId, sourceLandId: landId, allowedTypes: types, maxCount: max,
    movedCount: 0, title: `${c.name}: ${title}`, pushedIntoInvaderLand: false, required,
  });
}

function replaceUnit(c: Effect, land: LandState, unit: InvaderUnit, into: UnitType[]): void {
  const at = land.invaders.indexOf(unit);
  if (at < 0) return;
  land.invaders.splice(at, 1);
  into.forEach((type, i) => land.invaders.push({
    id: nextUnitId(c.state), type, damage: 0, ...(i === 0 && unit.strife ? { strife: unit.strife } : {}),
  }));
  c.log(`replaced 1 ${unitName[unit.type]} with ${into.length} ${into.length === 1 ? unitName[into[0]] : `${unitName[into[0]]}s`} in ${land.id}.`);
  checkVictoryDefeat(c.state);
}

/** Dahan counts in the neighbours of `land`, to see later where Dahan arrived. */
const dahanAround = (c: Effect, land: LandState) => land.adjacentLandIds.map(id => `${id}:${c.state.lands[id]?.dahan ?? 0}`).join(',');
const dahanArrived = (c: Effect, key: string) => list(c, key).map(entry => {
  const [id, before] = entry.split(':');
  return { land: c.state.lands[id], n: (c.state.lands[id]?.dahan ?? 0) - Number(before) };
}).filter(x => x.land && x.n > 0);

/** Destroys `howMany` Invaders of `types` one at a time, the player choosing each. */
const destroySome = (
  key: string, types: (c: Effect) => UnitType[], howMany: (c: Effect) => number, title: string,
  optional = false, landOf: (c: Effect) => LandState | undefined = c => c.land, onEach?: (c: Effect) => void,
): Step[] => [
  c => {
    const land = landOf(c);
    const done = c.num(`${key}N`);
    const total = howMany(c);
    if (!land || done >= total) { c.jump(2); return; }
    c.pickUnit(key, land.id, types(c), `${title}${total > 1 ? ` (${done + 1} of ${total})` : ''}`, optional ? 'Destroy no more' : undefined);
  },
  c => {
    const land = landOf(c);
    const unit = land && c.unit(key, land);
    if (!land || !unit) return;
    destroyInvaderUnit(c.state, land.id, unit.id);
    onEach?.(c);
    c.data[`${key}N`] = c.num(`${key}N`) + 1;
    c.jump(-1);
  },
  c => { c.data[`${key}N`] = 0; },
];

/** Removes or replaces Dahan, letting the player choose between wounded and healthy ones. */
const loseDahan = (key: string, howMany: (c: Effect) => number, how: 'destroy' | 'replace', landOf: (c: Effect) => LandState | undefined = c => c.land): Step[] => [
  c => {
    const land = landOf(c);
    const n = Math.min(howMany(c), land?.dahan ?? 0);
    c.data[key] = '';
    if (!land || n <= 0 || (how === 'destroy' && (c.state.power?.dream || land.dahanWarded))) return;
    const wounded = land.dahanHealthBonus ? 0 : Math.min(land.dahanDamage, land.dahan);
    const healthy = land.dahan - wounded;
    const lo = Math.max(0, n - healthy);
    const hi = Math.min(n, wounded);
    c.data[key] = String(hi);
    if (hi <= lo) return;
    const verb = how === 'destroy' ? 'destroyed' : 'replaced';
    c.choose(key, `Which Dahan are ${verb} in ${land.id}?`, Array.from({ length: hi - lo + 1 }, (_, i) => hi - i).map(w => opt(String(w),
      [w ? `${w} wounded` : '', n - w ? `${n - w} healthy` : ''].filter(Boolean).join(' and '),
      w ? 'Wounded Dahan would heal at the end of the turn.' : 'The wounded Dahan stay.')), c.p.playerId, land.id);
  },
  c => {
    const land = landOf(c);
    if (!land || c.str(key) === '') return;
    const n = Math.min(howMany(c), land.dahan);
    const wounded = c.num(key);
    const lost = how === 'destroy' ? destroyDahan(c.state, land, n) : n;
    if (!lost) return;
    if (how === 'replace') {
      land.dahan -= lost;
      for (let i = 0; i < lost; i++) land.invaders.push({ id: nextUnitId(c.state), type: 'explorer', damage: 0 });
    }
    if (!land.dahanHealthBonus) land.dahanDamage = Math.max(0, Math.min(land.dahanDamage - wounded, land.dahan));
    c.log(how === 'destroy' ? `destroyed ${plural(lost, 'Dahan', 'Dahan')} in ${land.id}.` : `replaced ${plural(lost, 'Dahan', 'Dahan')} with ${plural(lost, 'Explorer')} in ${land.id}.`);
  },
];

/** Runs `body` once for each land `collect` returns. The land's id is in `c.data[key]`. */
const eachLand = (key: string, collect: (c: Effect) => LandState[], body: Step[]): Step[] => [
  c => { c.data[`${key}s`] = ids(collect(c)).join(','); c.data[`${key}i`] = 0; },
  c => {
    const lands = list(c, `${key}s`);
    const i = c.num(`${key}i`);
    if (i >= lands.length) { c.jump(body.length + 2); return; }
    c.data[key] = lands[i];
  },
  ...body,
  c => { c.data[`${key}i`] = c.num(`${key}i`) + 1; c.jump(-(body.length + 1)); },
];

/** Picks one Invader from `units` (several kinds may look alike). */
function pickFrom(c: Effect, key: string, land: LandState, units: InvaderUnit[], title: string, skipLabel?: string) {
  const groups = distinctUnits(units);
  if (!groups.length) { c.data[key] = ''; return; }
  if (groups.length === 1 && !skipLabel) { c.data[key] = groups[0].unit.id; return; }
  const options: Option[] = groups.map(({ unit, count: n }) => opt(unit.id, describeUnit(c.state, unit), n > 1 ? `${n} like this in ${land.id}.` : `In ${land.id}.`));
  if (skipLabel) options.push(opt('skip', skipLabel, 'Leave the rest as they are.'));
  c.choose(key, title, options, c.p.playerId, land.id);
}

/** Crops Wither and Fade and Winds of Rust: replace 1 Town with 1 Explorer or 1 City with 1 Town. */
const downgrade = (landOf: (c: Effect) => LandState | undefined = c => c.land, mayDecline = false): Step[] => [
  c => {
    const land = landOf(c);
    if (!land) { c.data.down = ''; return; }
    c.choose('down', `Choose a replacement in ${land.id}.`, [
      opt('town', 'Replace 1 Town with 1 Explorer', has(land, ['town']) ? 'Choose the Town.' : 'No Town here.', !has(land, ['town'])),
      opt('city', 'Replace 1 City with 1 Town', has(land, ['city']) ? 'Choose the City.' : 'No City here.', !has(land, ['city'])),
      ...(mayDecline ? [opt('none', 'Replace nothing', 'This is optional.')] : []),
    ], c.p.playerId, land.id);
  },
  c => {
    const land = landOf(c);
    const type = c.str('down');
    if (!land || (type !== 'town' && type !== 'city')) { c.data.downUnit = ''; return; }
    c.pickUnit('downUnit', land.id, [type], `Choose a ${unitName[type]} to replace.`);
  },
  c => {
    const land = landOf(c);
    const unit = land && c.unit('downUnit', land);
    if (land && unit) replaceUnit(c, land, unit, [unit.type === 'city' ? 'town' : 'explorer']);
  },
];

// === Power Cards ===

const POWERS: Record<string, Step[]> = {
  // --- Lightning's Swift Strike ---
  harbingers_of_the_lightning: [
    c => { c.data.before = dahanAround(c, c.land); c.push(c.land.id, ['dahan'], 2, 'Push up to 2 Dahan'); },
    c => { if (dahanArrived(c, 'before').some(x => has(x.land, TC))) c.fear(1); },
  ],
  raging_storm: [c => { dealDamageToEachInvader(c.state, c.land.id, 1); c.log(`1 Damage to each Invader in ${c.land.id}.`); }],
  shatter_homesteads: [c => c.fear(1), ...destroySome('town', () => ['town'], () => 1, 'Choose a Town to destroy.')],

  // --- River Surges in Sunlight ---
  flash_floods: [c => c.damage(c.land.id, c.land.isCoastal ? 2 : 1)],
  rivers_bounty: [
    c => c.gather(c.land.id, ['dahan'], 2, 'Gather up to 2 Dahan'),
    c => {
      if (c.land.dahan < 2) return;
      c.land.dahan += 1;
      c.player.energy += 1;
      c.log(`added 1 Dahan in ${c.land.id}; ${c.player.name} gained 1 Energy.`);
    },
  ],
  wash_away: [c => c.push(c.land.id, ET, 3, 'Push up to 3 Explorers/Towns')],

  // --- Vital Strength of the Earth ---
  year_of_perfect_stillness: [c => { c.land.skipInvaderActions = true; c.log(`Invaders skip all Actions in ${c.land.id} this turn.`); }],
  draw_of_the_fruitful_earth: [
    c => c.gather(c.land.id, ['explorer'], 2, 'Gather up to 2 Explorers'),
    c => c.gather(c.land.id, ['dahan'], 2, 'Gather up to 2 Dahan'),
  ],
  guard_the_healing_land: [c => { removeBlightFromLand(c.state, c.land.id); c.defend(c.land, 4); }],
  rituals_of_destruction: [c => {
    const big = c.land.dahan >= 3;
    if (big) c.fear(2);
    c.damage(c.land.id, big ? 5 : 2);
  }],

  // --- Shadows Flicker Like Flame ---
  concealing_shadows: [c => { c.fear(1); c.land.dahanInvulnerable = true; c.log(`Dahan in ${c.land.id} take no damage from Ravaging Invaders this turn.`); }],
  crops_wither_and_fade: [c => c.fear(2), ...downgrade()],
  favors_called_due: [
    c => c.gather(c.land.id, ['dahan'], 4, 'Gather up to 4 Dahan'),
    c => { const n = c.land.invaders.length; if (n && c.land.dahan > n) c.fear(3); },
  ],
  mantle_of_dread: [
    c => {
      c.fear(2);
      const open = landsWithPresence(c.state, c.target.id).filter(land => has(land, ET) && land.adjacentLandIds.length);
      c.pickLand('where', ids(open), `${c.target.name}: you may Push 1 Explorer and 1 Town from one of your lands.`, 'Push nothing', c.target.id);
    },
    c => { const land = c.landOf('where'); if (!land) { c.end(); return; } pushFor(c, c.target.id, land.id, ['explorer'], 1, 'You may Push 1 Explorer'); },
    c => { const land = c.landOf('where'); if (land) pushFor(c, c.target.id, land.id, ['town'], 1, 'You may Push 1 Town'); },
  ],

  // --- Thunderspeaker ---
  manifestation_of_power_and_glory: [c => {
    c.fear(1);
    c.damage(c.land.id, c.land.dahan * (c.land.presence[c.p.playerId] ?? 0));
  }],
  words_of_warning: [c => {
    c.defend(c.land, 3);
    c.land.dahanStrikeSimultaneous = true;
    c.log(`Dahan in ${c.land.id} deal Damage at the same time as Ravaging Invaders.`);
  }],
  sudden_ambush: [
    c => c.gather(c.land.id, ['dahan'], 1, 'You may Gather 1 Dahan'),
    ...destroySome('ambush', () => ['explorer'], c => c.land.dahan, 'Each Dahan destroys 1 Explorer. Choose an Explorer.'),
  ],
  voice_of_thunder: [
    c => c.choose('mode', `Choose an effect in ${c.land.id}.`, [
      opt('push', 'Push up to 4 Dahan', c.land.dahan ? 'To adjacent lands.' : 'No Dahan here.', !c.land.dahan),
      opt('fear', '2 Fear', c.land.invaders.length ? 'Invaders are present.' : 'Needs Invaders here.', !c.land.invaders.length),
    ]),
    c => {
      if (c.data.mode === 'push') c.push(c.land.id, ['dahan'], 4, 'Push up to 4 Dahan');
      else if (c.data.mode === 'fear') c.fear(2);
    },
  ],

  // --- A Spread of Rampant Green ---
  overgrow_in_a_night: [
    c => {
      const canAdd = canHoldPresence(c.player, c.land, true) && trackLeft(c.player);
      const canFear = (c.land.presence[c.p.playerId] ?? 0) > 0 && c.land.invaders.length > 0;
      c.choose('mode', `Choose an effect in ${c.land.id}.`, [
        opt('presence', 'Add 1 Presence', canAdd ? 'From one of your tracks.' : 'No Presence left on your tracks.', !canAdd),
        opt('fear', '3 Fear', canFear ? 'Your Presence and Invaders are here.' : 'Needs your Presence and Invaders here.', !canFear),
      ]);
    },
    c => {
      if (c.data.mode === 'presence') addPresenceFromTrack(c, c.player, c.land.id);
      else if (c.data.mode === 'fear') c.fear(3);
    },
  ],
  fields_choked_with_growth: [
    c => c.choose('mode', `Choose an effect in ${c.land.id}.`, [
      opt('town', 'Push 1 Town', has(c.land, ['town']) ? 'To an adjacent land.' : 'No Town here.', !has(c.land, ['town'])),
      opt('dahan', 'Push 3 Dahan', c.land.dahan ? 'As many as are here, up to 3.' : 'No Dahan here.', !c.land.dahan),
    ]),
    c => {
      if (c.data.mode === 'town') c.push(c.land.id, ['town'], 1, 'Push 1 Town', true);
      else if (c.data.mode === 'dahan') c.push(c.land.id, ['dahan'], 3, 'Push 3 Dahan', true);
    },
  ],
  stem_the_flow_of_fresh_water: [
    c => {
      if (terrain(c.land, 'mountain', 'sands')) {
        dealDamageToEachInvader(c.state, c.land.id, 1, TC);
        c.log(`1 Damage to each Town and City in ${c.land.id}.`);
        c.end();
        return;
      }
      c.pickUnit('unit', c.land.id, TC, 'Choose a Town or City for 1 Damage.');
    },
    c => { const unit = c.unit('unit'); if (unit) hurtInvader(c.state, c.land.id, unit, 1); },
  ],

  // --- Minor Powers ---
  savage_mawbeasts: [c => {
    let damage = c.met ? 1 : 0;
    if (terrain(c.land, 'jungle', 'wetlands')) { c.fear(1); damage += 1; }
    c.damage(c.land.id, damage);
  }],
  voracious_growth: [
    c => c.choose('mode', `Choose an effect in ${c.land.id}.`, [
      opt('damage', '2 Damage', c.land.invaders.length ? 'To Invaders here.' : 'No Invaders here.', !c.land.invaders.length),
      opt('blight', 'Remove 1 Blight', c.land.blight ? 'From this land.' : 'No Blight here.', !c.land.blight),
    ]),
    c => {
      if (c.data.mode === 'damage') c.damage(c.land.id, 2);
      else if (c.data.mode === 'blight') removeBlightFromLand(c.state, c.land.id);
    },
  ],
  rouse_the_trees_and_stones: [c => c.damage(c.land.id, 2), c => c.push(c.land.id, ['explorer'], 1, 'Push 1 Explorer', true)],
  song_of_sanctity: [c => {
    const explorers = count(c.land, ['explorer']);
    if (explorers === 1) c.push(c.land.id, ['explorer'], explorers, 'Push all Explorers', true);
    else removeBlightFromLand(c.state, c.land.id);
  }],
  uncanny_melting: [c => {
    if (c.land.invaders.length) c.fear(1);
    if (terrain(c.land, 'sands', 'wetlands')) removeBlightFromLand(c.state, c.land.id);
  }],
  shadows_of_the_burning_forest: [
    c => { c.fear(2); if (!terrain(c.land, 'mountain', 'jungle')) c.end(); },
    c => c.push(c.land.id, ['explorer'], 1, 'Push 1 Explorer', true),
    c => c.push(c.land.id, ['town'], 1, 'Push 1 Town', true),
  ],
  steam_vents: [
    c => {
      if (!c.met || !has(c.land, ['town'])) { c.data.mode = 'explorer'; return; }
      c.choose('mode', `Choose what to destroy in ${c.land.id}.`, [
        opt('explorer', 'Destroy 1 Explorer', has(c.land, ['explorer']) ? 'The printed effect.' : 'No Explorer here.', !has(c.land, ['explorer'])),
        opt('town', 'Destroy 1 Town instead', '3 Earth: you may instead destroy 1 Town.'),
      ]);
    },
    ...destroySome('vent', c => [c.str('mode') === 'town' ? 'town' : 'explorer'], () => 1, 'Choose an Invader to destroy.'),
  ],
  veil_the_nights_hunt: [
    c => c.choose('mode', `Choose an effect in ${c.land.id}.`, [
      opt('strike', 'Each Dahan deals 1 Damage', c.land.dahan && c.land.invaders.length ? 'Each to a different Invader you choose.' : 'Needs Dahan and Invaders here.', !c.land.dahan || !c.land.invaders.length),
      opt('push', 'Push up to 3 Dahan', c.land.dahan ? 'To adjacent lands.' : 'No Dahan here.', !c.land.dahan),
    ]),
    c => {
      if (c.data.mode === 'push') { c.push(c.land.id, ['dahan'], 3, 'Push up to 3 Dahan'); c.end(); return; }
      if (c.data.mode !== 'strike') { c.end(); return; }
      c.data.hit = '';
    },
    c => {
      const hit = list(c, 'hit');
      const open = strikable(c.state, c.land).filter(u => !hit.includes(u.id));
      if (hit.length >= c.land.dahan || !open.length) { c.jump(2); return; }
      pickFrom(c, 'next', c.land, open, `Dahan ${hit.length + 1} of ${c.land.dahan}: choose a different Invader for 1 Damage.`);
    },
    c => { if (c.str('next')) c.data.hit = [...list(c, 'hit'), c.str('next')].join(','); c.jump(-1); },
    c => {
      for (const id of list(c, 'hit')) {
        const unit = c.land.invaders.find(u => u.id === id);
        if (unit) hurtInvader(c.state, c.land.id, unit, 1);
      }
      c.log(`the Dahan dealt 1 Damage to ${plural(list(c, 'hit').length, 'Invader')} in ${c.land.id}.`);
    },
  ],
  devouring_ants: [
    c => c.fear(1),
    ...loseDahan('ants', () => 1, 'destroy'),
    c => c.damage(c.land.id, terrain(c.land, 'jungle', 'sands') ? 2 : 1),
  ],
  dark_and_tangled_woods: [c => { c.fear(2); if (terrain(c.land, 'mountain', 'jungle')) c.defend(c.land, 3); }],
  sap_the_strength: [c => c.defend(c.land, 5)],
  drift_down_into_slumber: [c => c.defend(c.land, terrain(c.land, 'jungle', 'sands') ? 4 : 1)],
  land_of_haunts_and_embers: [
    c => {
      const blighted = c.land.blight > 0;
      c.fear(blighted ? 4 : 2);
      c.push(c.land.id, ET, blighted ? 4 : 2, `Push up to ${blighted ? 4 : 2} Explorers/Towns`);
    },
    c => addBlightToLand(c.state, c.land.id),
  ],
  natures_resilience: [
    c => {
      if (!c.met) { c.data.mode = 'defend'; return; }
      c.choose('mode', `Choose an effect in ${c.land.id}.`, [
        opt('defend', 'Defend 6', 'In this land.'),
        opt('blight', 'Remove 1 Blight instead', c.land.blight ? '2 Water: you may instead remove 1 Blight.' : 'No Blight here.', !c.land.blight),
      ]);
    },
    c => c.data.mode === 'blight' ? void removeBlightFromLand(c.state, c.land.id) : c.defend(c.land, 6),
  ],
  visions_of_fiery_doom: [c => { c.fear(c.met ? 2 : 1); c.push(c.land.id, ET, 1, 'Push 1 Explorer/Town', true); }],
  pull_beneath_the_earth: [c => {
    let damage = terrain(c.land, 'sands', 'wetlands') ? 1 : 0;
    if ((c.land.presence[c.p.playerId] ?? 0) > 0) { c.fear(1); damage += 1; }
    c.damage(c.land.id, damage);
  }],
  call_of_the_dahan_ways: [
    c => {
      if (!c.met || !has(c.land, ['town'])) { c.data.mode = 'explorer'; return; }
      c.choose('mode', `Choose what to replace with 1 Dahan in ${c.land.id}.`, [
        opt('explorer', 'Replace 1 Explorer', has(c.land, ['explorer']) ? 'The printed effect.' : 'No Explorer here.', !has(c.land, ['explorer'])),
        opt('town', 'Replace 1 Town instead', '2 Moon: you may instead replace 1 Town.'),
      ]);
    },
    c => c.pickUnit('unit', c.land.id, [c.str('mode') === 'town' ? 'town' : 'explorer'], 'Choose an Invader to replace with 1 Dahan.'),
    c => {
      const unit = c.unit('unit');
      if (!unit) return;
      c.land.invaders.splice(c.land.invaders.indexOf(unit), 1);
      c.land.dahan += 1;
      c.log(`replaced 1 ${unitName[unit.type]} with 1 Dahan in ${c.land.id}.`);
      checkVictoryDefeat(c.state);
    },
  ],
  call_to_bloodshed: [
    c => c.choose('mode', `Choose an effect in ${c.land.id}.`, [
      opt('damage', `${c.land.dahan} Damage`, c.land.invaders.length ? '1 Damage per Dahan here.' : 'No Invaders here.', !c.land.invaders.length || !c.land.dahan),
      opt('gather', 'Gather up to 3 Dahan', hasMovableInAdjacent(c.state, c.land, ['dahan']) ? 'From adjacent lands.' : 'No Dahan next to this land.', !hasMovableInAdjacent(c.state, c.land, ['dahan'])),
    ]),
    c => {
      if (c.data.mode === 'damage') c.damage(c.land.id, c.land.dahan);
      else if (c.data.mode === 'gather') c.gather(c.land.id, ['dahan'], 3, 'Gather up to 3 Dahan');
    },
  ],
  call_to_isolation: [
    c => {
      const n = Math.min(c.land.dahan, count(c.land, ET));
      c.choose('mode', `Choose an effect in ${c.land.id}.`, [
        opt('invaders', `Push ${plural(n, 'Explorer/Town', 'Explorers/Towns')}`, n ? '1 Explorer/Town per Dahan.' : 'No Explorers or Towns here.', !n),
        opt('dahan', 'Push 1 Dahan', c.land.dahan ? 'To an adjacent land.' : 'No Dahan here.', !c.land.dahan),
      ]);
    },
    c => {
      if (c.data.mode === 'invaders') c.push(c.land.id, ET, Math.min(c.land.dahan, count(c.land, ET)), 'Push 1 Explorer/Town per Dahan', true);
      else if (c.data.mode === 'dahan') c.push(c.land.id, ['dahan'], 1, 'Push 1 Dahan', true);
    },
  ],
  call_to_migrate: [
    c => c.gather(c.land.id, ['dahan'], 3, 'Gather up to 3 Dahan'),
    c => c.push(c.land.id, ['dahan'], 3, 'Push up to 3 Dahan'),
  ],
  call_to_tend: [
    c => c.choose('mode', `Choose an effect in ${c.land.id}.`, [
      opt('blight', 'Remove 1 Blight', c.land.blight ? 'From this land.' : 'No Blight here.', !c.land.blight),
      opt('push', 'Push up to 3 Dahan', c.land.dahan ? 'To adjacent lands.' : 'No Dahan here.', !c.land.dahan),
    ]),
    c => {
      if (c.data.mode === 'blight') removeBlightFromLand(c.state, c.land.id);
      else if (c.data.mode === 'push') c.push(c.land.id, ['dahan'], 3, 'Push up to 3 Dahan');
    },
  ],
  quicken_the_earths_struggles: [
    c => c.choose('mode', `Choose an effect in ${c.land.id}.`, [
      opt('damage', '1 Damage to each Town/City', has(c.land, TC) ? 'Every Town and City here.' : 'No Town or City here.', !has(c.land, TC)),
      opt('defend', 'Defend 10', 'In this land.'),
    ]),
    c => {
      if (c.data.mode === 'damage') { dealDamageToEachInvader(c.state, c.land.id, 1, TC); c.log(`1 Damage to each Town and City in ${c.land.id}.`); }
      else if (c.data.mode === 'defend') c.defend(c.land, 10);
    },
  ],
  delusions_of_danger: [
    c => c.choose('mode', `Choose an effect in ${c.land.id}.`, [
      opt('push', 'Push 1 Explorer', has(c.land, ['explorer']) ? 'To an adjacent land.' : 'No Explorer here.', !has(c.land, ['explorer'])),
      opt('fear', '2 Fear', 'Generate 2 Fear.'),
    ]),
    c => {
      if (c.data.mode === 'push') c.push(c.land.id, ['explorer'], 1, 'Push 1 Explorer', true);
      else if (c.data.mode === 'fear') c.fear(2);
    },
  ],
  drought: [
    ...destroySome('drought', () => ['town'], () => 3, 'Choose a Town to destroy.'),
    c => {
      dealDamageToEachInvader(c.state, c.land.id, 1, TC);
      c.log(`1 Damage to each Town and City in ${c.land.id}.`);
      addBlightToLand(c.state, c.land.id);
      if (!c.met) c.end();
    },
    ...destroySome('droughtCity', () => ['city'], () => 1, 'Choose a City to destroy.'),
  ],
  enticing_splendor: [
    c => c.choose('mode', `Choose what to Gather into ${c.land.id}.`, [
      opt('invader', 'Gather 1 Explorer/Town', hasMovableInAdjacent(c.state, c.land, ET) ? 'From an adjacent land.' : 'None next to this land.', !hasMovableInAdjacent(c.state, c.land, ET)),
      opt('dahan', 'Gather up to 2 Dahan', hasMovableInAdjacent(c.state, c.land, ['dahan']) ? 'From adjacent lands.' : 'No Dahan next to this land.', !hasMovableInAdjacent(c.state, c.land, ['dahan'])),
    ]),
    c => {
      if (c.data.mode === 'invader') c.gather(c.land.id, ET, 1, 'Gather 1 Explorer/Town', true);
      else if (c.data.mode === 'dahan') c.gather(c.land.id, ['dahan'], 2, 'Gather up to 2 Dahan');
    },
  ],
  entrancing_apparitions: [c => {
    c.defend(c.land, 2);
    if (!c.land.invaders.length) c.gather(c.land.id, ['explorer'], 2, 'Gather up to 2 Explorers');
  }],
  gnawing_rootbiters: [c => c.push(c.land.id, ['town'], 2, 'Push up to 2 Towns')],
  lure_of_the_unknown: [c => c.gather(c.land.id, ET, 1, 'Gather 1 Explorer/Town', true)],
  purifying_flame: [
    c => {
      if (!terrain(c.land, 'mountain', 'sands')) { c.data.mode = 'damage'; return; }
      c.choose('mode', `Choose an effect in ${c.land.id}.`, [
        opt('damage', `${c.land.blight} Damage`, c.land.invaders.length ? '1 Damage per Blight.' : 'No Invaders here.', !c.land.blight || !c.land.invaders.length),
        opt('blight', 'Remove 1 Blight instead', c.land.blight ? 'Mountain or Sands: you may instead remove 1 Blight.' : 'No Blight here.', !c.land.blight),
      ]);
    },
    c => c.data.mode === 'blight' ? void removeBlightFromLand(c.state, c.land.id) : c.damage(c.land.id, c.land.blight),
  ],
  rain_of_blood: [c => c.fear(count(c.land, TC) >= 2 ? 3 : 2)],

  // --- Major Powers ---
  accelerated_rot: [
    c => { c.fear(2); c.damage(c.land.id, c.met ? 9 : 4); },
    c => { if (c.met) removeBlightFromLand(c.state, c.land.id); },
  ],
  cleansing_floods: [c => c.damage(c.land.id, c.met ? 14 : 4), c => removeBlightFromLand(c.state, c.land.id)],
  pillar_of_living_flame: [
    c => { c.fear(c.met ? 5 : 3); c.damage(c.land.id, c.met ? 10 : 5); },
    c => { if (terrain(c.land, 'jungle', 'wetlands')) addBlightToLand(c.state, c.land.id); },
  ],
  poisoned_land: [
    c => { c.fear(1); addBlightToLand(c.state, c.land.id); },
    c => {
      const lost = destroyDahan(c.state, c.land);
      if (lost) { c.land.dahanDamage = 0; c.log(`destroyed ${plural(lost, 'Dahan', 'Dahan')} in ${c.land.id}.`); }
      const blight = c.met ? c.land.blight : 0;
      c.fear(blight);
      c.damage(c.land.id, 7 + 4 * blight);
    },
  ],
  terrifying_nightmares: [c => { c.fear(c.met ? 6 : 2); c.push(c.land.id, ET, 4, 'Push up to 4 Explorers/Towns'); }],
  the_trees_and_stones_speak_of_war: [
    c => {
      const n = c.land.dahan;
      c.data.n = n;
      c.damage(c.land.id, n);
      c.land.defend += 2 * n;
      if (n) c.log(`added Defend ${2 * n} in ${c.land.id}.`);
    },
    c => {
      if (!c.met || !c.land.dahan) { c.jump(2); return; }
      c.data.before = dahanAround(c, c.land);
      c.push(c.land.id, ['dahan'], 2, 'You may Push up to 2 Dahan (each takes its Defend 2 along)');
    },
    c => {
      for (const { land, n } of dahanArrived(c, 'before')) {
        const moved = Math.min(c.land.defend, 2 * n);
        c.land.defend -= moved;
        land.defend += moved;
        if (moved) c.log(`Defend ${moved} moved with the Dahan to ${land.id}.`);
      }
    },
    // Eyes Watch from the Trees gathers once the whole Power is done.
    c => { if (c.num('n')) offerWatchersGather(c.state, c.player, c.land); },
  ],
  paralyzing_fright: [c => { c.fear(c.met ? 8 : 4); c.land.skipInvaderActions = true; c.log(`Invaders skip all Actions in ${c.land.id} this turn.`); }],
  talons_of_lightning: [
    c => { c.fear(3); c.damage(c.land.id, 5); },
    ...eachLand('talon', c => (c.met ? adjacent(c, c.land).filter(l => has(l, ['town'])) : []),
      destroySome('talonTown', () => ['town'], () => 1, 'Destroy 1 Town in this adjacent land.', false, c => c.landOf('talon'))),
  ],
  the_jungle_hungers: [
    c => { c.destroyAll(c.land, ET); if (c.met) c.pickUnit('city', c.land.id, ['city'], 'Choose a City to destroy.'); },
    c => {
      if (c.met) { const city = c.unit('city'); if (city) destroyInvaderUnit(c.state, c.land.id, city.id); return; }
      const lost = destroyDahan(c.state, c.land);
      if (lost) { c.land.dahanDamage = 0; c.log(`destroyed ${plural(lost, 'Dahan', 'Dahan')} in ${c.land.id}.`); }
    },
  ],
  the_land_thrashes_in_furious_pain: [
    c => c.damage(c.land.id, 2 * c.land.blight + c.land.adjacentLandIds.reduce((sum, id) => sum + (c.state.lands[id]?.blight ?? 0), 0)),
    c => {
      if (!c.met || c.data.repeated) { c.end(); return; }
      c.data.repeated = true;
      repeatPower(c);
      c.pickLand('again', c.land.adjacentLandIds, 'Repeat this Power on an adjacent land.');
    },
    c => { if (c.landOf('again')) { c.p.landId = c.str('again'); c.jump(-2); } },
  ],
  tsunami: [
    c => { c.fear(2); c.damage(c.land.id, 8); },
    ...loseDahan('wave', () => 2, 'destroy'),
    ...eachLand('coast', c => (c.met ? c.lands.filter(l => l.boardId === c.land.boardId && l.isCoastal && !l.isOcean && l.id !== c.land.id) : []), [
      c => {
        const land = c.landOf('coast')!;
        addFear(c.state, 1, land.id);
        c.log(`generated 1 Fear in ${land.id}.`);
        c.damage(land.id, 4);
      },
      ...loseDahan('wave2', () => 1, 'destroy', c => c.landOf('coast')),
    ]),
  ],
  vigor_of_the_breaking_dawn: [
    c => c.damage(c.land.id, 2 * c.land.dahan),
    c => {
      if (!c.met) { c.end(); return; }
      c.data.before = dahanAround(c, c.land);
      c.push(c.land.id, ['dahan'], 2, 'You may Push up to 2 Dahan');
    },
    ...eachLand('dawn', c => dahanArrived(c, 'before').map(x => x.land), [
      c => { const land = c.landOf('dawn')!; c.damage(land.id, 2 * land.dahan); },
    ]),
  ],
  vengeance_of_the_dead: [c => {
    c.fear(3);
    (c.land.vengeance ??= []).push({ by: c.p.playerId, reach: c.met });
    c.log(`Towns, Cities and Dahan destroyed in ${c.land.id} this turn are avenged${c.met ? ', here or in adjacent lands' : ''}.`);
  }],
  wrap_in_wings_of_sunlight: [
    c => { if (c.met) c.gather(c.land.id, ['dahan'], 3, 'First, Gather up to 3 Dahan'); },
    c => c.pickLand('to', ids(c.lands), `Choose the land the Dahan of ${c.land.id} fly to. Defend 5 there.`),
    c => {
      const max = Math.min(5, c.land.dahan);
      const to = c.str('to');
      if (!max) { c.data.count = '0'; return; }
      c.choose('count', `How many Dahan move from ${c.land.id} to ${to}?`,
        Array.from({ length: max + 1 }, (_, i) => max - i).map(n => opt(String(n), n ? `Move ${plural(n, 'Dahan', 'Dahan')}` : 'Move no Dahan', n === max ? 'As many as can go.' : `Leave ${c.land.dahan - n} behind.`)));
    },
    c => {
      const to = c.landOf('to');
      if (!to) return;
      const n = Math.min(c.num('count'), c.land.dahan);
      if (to.id !== c.land.id) for (let i = 0; i < n; i++) moveDahan(c.state, c.land, to, c.p.playerId);
      if (n) c.log(`moved ${plural(n, 'Dahan', 'Dahan')} to ${to.id}.`);
      c.defend(to, 5);
    },
  ],
  blazing_renewal: [
    c => {
      const { target } = c;
      const n = Math.min(2, target.destroyedPresence ?? 0);
      if (!n) { c.log(`${target.name} has no destroyed Presence to add.`); c.end(); return; }
      const near = getLandsWithinRange(c.state, ids(landsWithPresence(c.state, c.p.playerId)), 2)
        .filter(id => canHoldPresence(target, c.state.lands[id], true));
      c.pickLand('where', near, `${target.name}: choose one land, up to 2 Range from ${c.player.name}'s Presence, for ${plural(n, 'destroyed Presence', 'destroyed Presence')}.`, undefined, target.id);
    },
    c => {
      const land = c.landOf('where');
      const { target } = c;
      if (!land) { c.end(); return; }
      const n = Math.min(2, target.destroyedPresence ?? 0);
      land.presence[target.id] = (land.presence[target.id] ?? 0) + n;
      target.destroyedPresence = (target.destroyedPresence ?? 0) - n;
      c.log(`${target.name} added ${plural(n, 'destroyed Presence', 'destroyed Presence')} to ${land.id}.`);
      dealDamageToEachInvader(c.state, land.id, 2, TC);
      if (c.met) c.damage(land.id, 4);
    },
  ],
  winds_of_rust_and_atrophy: [c => { c.fear(1); c.defend(c.land, 6); }, ...downgrade()],
  indomitable_claim: [
    c => { addPresenceFromTrack(c, c.player, c.land.id); c.defend(c.land, 20); },
    c => {
      if (!c.met) return;
      if (c.land.invaders.length) c.fear(3);
      c.land.skipInvaderActions = true;
      c.log(`Invaders skip all Actions in ${c.land.id} this turn.`);
    },
  ],
  mists_of_oblivion: [
    c => {
      c.data.tc = count(c.land, TC);
      dealDamageToEachInvader(c.state, c.land.id, 1);
      if (c.met) c.damage(c.land.id, 3);
    },
    // Bringer's Powers destroy nothing, so they earn no Fear here.
    c => { if (!c.state.power?.dream) c.fear(Math.min(4, Math.max(0, c.num('tc') - count(c.land, TC)))); },
  ],
  infinite_vitality: [
    c => {
      c.land.dahanHealthBonus = (c.land.dahanHealthBonus ?? 0) + 4;
      c.land.preventBlight = true;
      c.log(`Dahan have +4 Health in ${c.land.id}, and Blight added there stays on the card this turn.`);
      if (!c.met) { c.end(); return; }
      c.land.dahanWarded = true;
      c.log(`Dahan in ${c.land.id} ignore Damage and Destruction this turn.`);
      c.pickLand('where', ids([c.land, ...adjacent(c, c.land)].filter(l => l.blight)), 'Remove 1 Blight from target or an adjacent land.');
    },
    c => { if (c.landOf('where')) removeBlightFromLand(c.state, c.str('where')); },
  ],
  dissolve_the_bonds: [
    c => c.pickUnit('city', c.land.id, ['city'], 'Choose a City to replace with 2 Explorers.'),
    c => {
      const city = c.unit('city');
      if (city) replaceUnit(c, c.land, city, ['explorer', 'explorer']);
      c.pickUnit('town', c.land.id, ['town'], 'Choose a Town to replace with 1 Explorer.');
    },
    c => { const town = c.unit('town'); if (town) replaceUnit(c, c.land, town, ['explorer']); },
    ...loseDahan('bond', () => 1, 'replace'),
    c => {
      if (!c.met) return;
      // Both sides deal their Damage at once.
      c.data.e2tc = count(c.land, ['explorer']);
      c.data.tc2e = c.land.invaders.reduce((sum, u) => sum + (u.type === 'explorer' ? 0 : invaderAttack(u.type, c.state)), 0);
      c.data.dissolveN = 0;
    },
    c => {
      if (c.num('e2tc') <= 0 || !has(c.land, TC)) { c.jump(2); return; }
      c.pickUnit('victim', c.land.id, TC, `Explorers deal ${c.num('e2tc')} Damage. Choose a Town or City for the next 1.`);
    },
    c => {
      const unit = c.unit('victim');
      if (unit) hurtInvader(c.state, c.land.id, unit, 1);
      c.data.e2tc = unit ? c.num('e2tc') - 1 : 0;
      c.jump(-1);
    },
    ...destroySome('dissolve', () => ['explorer'], c => c.num('tc2e'), 'Towns and Cities deal Damage. Choose an Explorer to destroy.'),
    c => { c.data.used = ''; },
    c => {
      if (!has(c.land, ['explorer']) || !c.land.adjacentLandIds.length) { c.end(); return; }
      const used = list(c, 'used');
      let open = c.land.adjacentLandIds.filter(id => !used.includes(id));
      if (!open.length) { c.data.used = ''; open = c.land.adjacentLandIds; }
      c.data.before = open.map(id => `${id}:${count(c.state.lands[id], ['explorer'])}`).join(',');
      c.push(c.land.id, ['explorer'], 1, `Push all Explorers, each to a different land (${count(c.land, ['explorer'])} left)`, true, open);
    },
    c => {
      const to = list(c, 'before').map(e => e.split(':')).find(([id, n]) => count(c.state.lands[id], ['explorer']) > Number(n) || c.state.lands[id]?.isOcean);
      if (to) c.data.used = [...list(c, 'used'), to[0]].join(',');
      c.jump(-1);
    },
  ],

  // --- Powers that target a Spirit ---
  entwined_power: [
    c => {
      const { target, player } = c;
      if (target.id !== player.id) {
        player.entwinedWith = [...new Set([...(player.entwinedWith ?? []), target.id])];
        target.entwinedWith = [...new Set([...(target.entwinedWith ?? []), player.id])];
        c.log(`${player.name} and ${target.name} may target Powers from each other's Presence this turn.`);
      }
      c.choose('deck', `${target.name}: gain a Minor or a Major Power.`, [
        opt('minor', 'Minor Power', 'Draw 4, keep 1.', !c.state.minorDeck.length && !c.state.minorDiscard.length),
        opt('major', 'Major Power', 'Draw 4, keep 1, then Forget a Power Card.', !c.state.majorDeck.length && !c.state.majorDiscard.length),
      ], target.id);
    },
    c => {
      const deck = c.str('deck') === 'major' ? 'major' : 'minor';
      const drawn = c.str('deck') ? drawCards(c, deck, 4) : [];
      c.data.drawn = drawn.join(',');
      if (drawn.length) queuePending(c.state, { type: 'gain_power_draft', playerId: c.target.id, deck, options: drawn, effectKey: 'kept' });
    },
    c => {
      const deck = c.str('deck') === 'major' ? 'major' : 'minor';
      const rest = list(c, 'drawn').filter(id => id !== c.str('kept'));
      const discard = deck === 'major' ? c.state.majorDiscard : c.state.minorDiscard;
      const offered = rest.filter(id => discard.includes(id));
      for (const id of offered) discard.splice(discard.indexOf(id), 1);
      if (offered.length) queuePending(c.state, { type: 'gain_power_draft', playerId: c.p.playerId, deck, options: offered });
    },
    c => {
      const { target, player } = c;
      if (!c.met) { c.end(); return; }
      player.energy += 3;
      if (target.id !== player.id) target.energy += 3;
      c.log(target.id === player.id ? `${player.name} gained 3 Energy.` : `${player.name} and ${target.name} each gained 3 Energy.`);
      if (target.id === player.id) { c.end(); return; }
      c.data.giver = player.id;
    },
    c => {
      const giver = getPlayer(c.state, c.str('giver'));
      const other = c.str('giver') === c.p.playerId ? c.target : c.player;
      c.choose('gift', `${giver.name}: you may gift ${other.name} 1 Power Card from your hand.`, [
        ...giver.hand.map(id => opt(id, ALL_POWERS[id]?.name ?? id, `Cost ${ALL_POWERS[id]?.cost ?? 0}.`)),
        opt('none', 'Keep your cards', 'Gift nothing.'),
      ], giver.id);
    },
    c => {
      const giver = getPlayer(c.state, c.str('giver'));
      const other = c.str('giver') === c.p.playerId ? c.target : c.player;
      const at = giver.hand.indexOf(c.str('gift'));
      if (at >= 0) {
        giver.hand.splice(at, 1);
        other.hand.push(c.str('gift'));
        c.log(`${giver.name} gifted ${ALL_POWERS[c.str('gift')]?.name} to ${other.name}.`);
      }
      if (c.str('giver') === c.p.playerId) { c.data.giver = c.target.id; c.jump(-1); }
    },
  ],
  powerstorm: [c => {
    const { target } = c;
    target.energy += 3;
    const repeats = c.met ? 3 : 1;
    const group = `powerstorm-${c.state.turn}-${target.repeatableCards.length}-${c.state.stats.powersUsed}`;
    for (let i = 0; i < repeats; i++) target.repeatableCards.push({ cardId: '*', pay: true, group });
    c.log(`${target.name} gained 3 Energy and may Repeat ${repeats === 1 ? 'a Power Card' : `up to ${repeats} different Power Cards`} this turn by paying the cost again.`);
  }],
};

// === Branch & Claw Minor Powers that were resolved without a script ===

Object.assign(POWERS, {
  animated_wrackroot: [
    c => c.choose('mode', `Choose an effect in ${c.land.id}.`, [
      opt('fear', '1 Fear, destroy 1 Explorer', has(c.land, ['explorer']) ? 'Choose the Explorer.' : 'No Explorer here, only the Fear.'),
      opt('wilds', 'Add 1 Wilds', 'Prevents the next Explore here.'),
    ]),
    c => {
      if (c.data.mode === 'wilds') { c.token(c.land, 'wilds'); c.end(); return; }
      if (c.data.mode === 'fear') c.fear(1); else c.end();
    },
    ...destroySome('wrack', () => ['explorer'], () => 1, 'Choose an Explorer to destroy.'),
  ],
  fleshrot_fever: [c => { c.fear(1); c.token(c.land, 'disease'); }],
  infested_aquifers: [
    c => c.choose('mode', `Choose an effect in ${c.land.id}.`, [
      opt('damage', '1 Damage to each Invader', c.land.disease ? 'This land has Disease.' : 'Needs Disease in this land.', !c.land.disease || !c.land.invaders.length),
      opt('disease', '1 Fear and 1 Disease', terrain(c.land, 'mountain', 'wetlands') ? 'Mountain or Wetland.' : 'Only in a Mountain or Wetland.', !terrain(c.land, 'mountain', 'wetlands')),
    ]),
    c => {
      if (c.data.mode === 'damage') { dealDamageToEachInvader(c.state, c.land.id, 1); c.log(`1 Damage to each Invader in ${c.land.id}.`); }
      else if (c.data.mode === 'disease') { c.fear(1); c.token(c.land, 'disease'); }
    },
  ],
  poisoned_dew: [
    c => { if (terrain(c.land, 'jungle', 'wetlands')) { c.destroyAll(c.land, ['explorer']); c.end(); } },
    ...destroySome('dew', () => ['explorer'], () => 1, 'Choose an Explorer to destroy.'),
  ],
  razor_sharp_undergrowth: [
    ...destroySome('razor', () => ['explorer'], () => 1, 'Choose an Explorer to destroy.'),
    ...loseDahan('razorDahan', () => 1, 'destroy'),
    c => { c.token(c.land, 'wilds'); c.defend(c.land, 2); },
  ],
  renewing_rain: [c => {
    if (terrain(c.land, 'jungle', 'sands')) removeBlightFromLand(c.state, c.land.id);
    if (c.met) c.token(c.land, 'wilds');
  }],
} satisfies Record<string, Step[]>);

// === Innate Powers ===

const INNATES: Record<string, Step[]> = {
  innate_thundering_destruction: [
    c => c.pickUnit('first', c.land.id, tier(c, 1) ? TC : ['town'], tier(c, 1) ? 'Destroy 1 Town, or instead 1 City.' : 'Choose a Town to destroy.'),
    c => { const unit = c.unit('first'); if (unit) destroyInvaderUnit(c.state, c.land.id, unit.id); },
    ...destroySome('thunder', () => TC, c => (tier(c, 2) ? 1 : 0) + (tier(c, 3) ? 1 : 0), 'Also destroy 1 Town or City.'),
  ],
  innate_massive_flooding: [
    c => {
      const top = Math.max(...tiers(c));
      if (top >= 2) { dealDamageToEachInvader(c.state, c.land.id, 2); c.log(`2 Damage to each Invader in ${c.land.id}.`); c.end(); }
      else if (top === 1) c.damage(c.land.id, 2);
      else { c.push(c.land.id, ET, 1, 'Push 1 Explorer/Town', true); c.end(); }
    },
    c => c.push(c.land.id, ET, 3, 'Push up to 3 Explorers/Towns'),
  ],
  innate_gift_of_strength: [c => {
    const maxCost = tier(c, 2) ? 6 : tier(c, 1) ? 3 : 1;
    c.target.repeatableCards.push({ cardId: '*', maxCost });
    c.log(`once this turn, ${c.target.name} may Repeat a Power Card with Energy cost ${maxCost} or less.`);
  }],
  innate_darkness_swallows: [
    c => { c.gather(c.land.id, ['explorer'], 1, 'Gather 1 Explorer', true); if (!tier(c, 1)) c.end(); },
    ...destroySome('dusk', () => ['explorer'], () => 2, 'Destroy up to 2 Explorers (1 Fear each).', true, c => c.land, c => c.fear(1)),
    c => { if (!tier(c, 2)) { c.end(); return; } c.data.before = c.state.stats.invadersDestroyed; c.damage(c.land.id, 3); },
    c => c.fear(c.state.stats.invadersDestroyed - c.num('before')),
  ],
  innate_lead_furious_assault: [
    ...destroySome('assault', () => ['town'], c => Math.floor(c.land.dahan / 2), 'Destroy 1 Town per 2 Dahan.'),
    c => { if (!tier(c, 1)) c.end(); },
    ...destroySome('assaultCity', () => ['city'], c => Math.floor(c.land.dahan / 3), 'Destroy 1 City per 3 Dahan.'),
  ],
  innate_gather_the_warriors: [
    c => { const air = getPlayerElements(c.player).air; c.gather(c.land.id, ['dahan'], air, `Gather up to ${air} Dahan (1 per Air)`); },
    c => { const sun = getPlayerElements(c.player).sun; c.push(c.land.id, ['dahan'], sun, `Push up to ${sun} Dahan (1 per Sun)`); },
  ],
  innate_creepers_tear: [
    c => c.pickUnit('unit', c.land.id, TC, 'Choose a Town or City for 1 Damage.'),
    c => { const unit = c.unit('unit'); if (unit) hurtInvader(c.state, c.land.id, unit, 1); },
    c => {
      const repeats = (tier(c, 1) ? 1 : 0) + (tier(c, 2) ? 1 : 0);
      if (c.num('done') >= repeats) { c.end(); return; }
      c.data.done = c.num('done') + 1;
      repeatPower(c);
      const innate = spiritInnates(c.player.spiritId).find(p => p.id === 'innate_creepers_tear') ?? SPIRITS.green.innate;
      c.pickLand('again', getValidTargetLands(c.state, c.player, innate.target, false), `Repeat this Power (${c.num('done')} of ${repeats}): choose a land.`);
    },
    c => { if (c.landOf('again')) { c.p.landId = c.str('again'); c.jump(-3); } },
  ],
  innate_all_enveloping_green: [c => {
    c.defend(c.land, tier(c, 1) ? 4 : 2);
    if (tier(c, 2)) removeBlightFromLand(c.state, c.land.id);
  }],
};

// === Fear Cards ===

/** Each player removes 1 Invader of `types(land)` from a land where that list is not empty. */
const eachRemoves = (types: (c: Effect, land: LandState) => UnitType[], what: string): Step[] => perPlayer([
  c => {
    const open = c.lands.filter(land => has(land, types(c, land)));
    c.pickLand('where', ids(open), `${asPlayer(c).name}: choose a land to remove ${what} from.`);
  },
  c => {
    const land = c.landOf('where');
    if (!land) { c.data.gone = ''; return; }
    c.pickUnit('gone', land.id, types(c, land), `Choose ${what} to remove from ${land.id}.`);
  },
  c => { const land = c.landOf('where'); if (land) c.remove(c.unit('gone', land), land); },
]);

/** Removes up to `budget` Health of Invaders (printed Health, not what is left) from the land in `key`. */
const removeHealth = (key: string): Step[] => [
  c => {
    const land = c.landOf(key);
    const open = land?.invaders.filter(u => invaderHealth(c.state, u) <= c.num('budget')) ?? [];
    if (!land || !open.length) { c.jump(2); return; }
    const choices = distinctUnits(open).map(({ unit }) => opt(unit.id, `Remove ${describeUnit(c.state, unit)}`, `${invaderHealth(c.state, unit)} Health.`));
    c.choose('gone', `Remove up to ${c.num('budget')} Health worth of Invaders from ${land.id}.`, [...choices, opt('done', 'Remove nothing more', 'Finish.')], c.p.playerId, land.id);
  },
  c => {
    const land = c.landOf(key)!;
    const unit = c.unit('gone', land);
    if (!unit) return;
    c.data.budget = c.num('budget') - invaderHealth(c.state, unit);
    c.remove(unit, land);
    c.jump(-1);
  },
];

/** Tall Tales of Savagery: 2 Explorers or 1 Town from the land in `key`. */
const twoExplorersOrTown = (key: string): Step[] => [
  c => {
    const land = c.landOf(key)!;
    const e = count(land, ['explorer']);
    c.data.talesN = 0;
    c.choose('tales', `In ${land.id}: remove 2 Explorers or 1 Town.`, [
      opt('explorer', e >= 2 ? 'Remove 2 Explorers' : 'Remove 1 Explorer', e ? (e >= 2 ? 'Two Explorers leave.' : 'Only 1 Explorer is here.') : 'No Explorer here.', !e),
      opt('town', 'Remove 1 Town', has(land, ['town']) ? 'One Town leaves.' : 'No Town here.', !has(land, ['town'])),
    ], c.p.playerId, land.id);
  },
  c => {
    const land = c.landOf(key)!;
    const type = c.str('tales');
    if (type !== 'explorer' && type !== 'town') { c.jump(2); return; }
    if (c.num('talesN') >= (type === 'town' ? 1 : 2)) { c.jump(2); return; }
    c.pickUnit('talesUnit', land.id, [type], `Choose ${type === 'town' ? 'a Town' : 'an Explorer'} to remove.`);
  },
  c => {
    const land = c.landOf(key)!;
    const unit = c.unit('talesUnit', land);
    if (!unit) return;
    c.remove(unit, land);
    c.data.talesN = c.num('talesN') + 1;
    c.jump(-1);
  },
];

const usedLand = (c: Effect, key = 'used') => list(c, key);
const markUsed = (c: Effect, landId: string, key = 'used') => { c.data[key] = [...list(c, key), landId].join(','); };
const anySacredSite = (c: Effect, land: LandState) => c.state.players.some(p => isSacredSite(p, land));
const ban = (c: Effect, rule: NonNullable<GameState['buildBans']>[number], text: string) => {
  c.state.buildBans = [...new Set([...(c.state.buildBans ?? []), rule])];
  c.log(text);
};

const FEARS: Record<string, Step[]> = {
  fear_of_the_unseen: eachRemoves((c, land) => {
    if (tl(c) === 1) return anySacredSite(c, land) ? ET : [];
    if (!hasPresence(land)) return [];
    return tl(c) === 3 && anySacredSite(c, land) ? ANY : ET;
  }, '1 Invader'),
  scapegoats: eachLand('goat', c => c.lands.filter(land => has(land, TC) && (has(land, ['explorer']) || (tl(c) === 3 && has(land, ['city']) && has(land, ['town'])))), [
    c => {
      const land = c.landOf('goat')!;
      if (tl(c) === 3) { c.destroyAll(land, ['explorer']); c.data.kill = 0; return; }
      c.data.kill = count(land, ['town']) + (tl(c) === 2 ? 2 * count(land, ['city']) : 0);
    },
    ...destroySome('goatE', () => ['explorer'], c => c.num('kill'), 'Choose an Explorer to destroy.', false, c => c.landOf('goat')),
    c => { c.data.kill2 = tl(c) === 3 ? count(c.landOf('goat'), ['city']) : 0; },
    ...destroySome('goatT', () => ['town'], c => c.num('kill2'), 'Each City destroys 1 Town. Choose a Town.', false, c => c.landOf('goat')),
  ]),
  emigration_accelerates: eachRemoves((c, land) => (tl(c) === 3 || land.isCoastal ? (tl(c) === 1 ? ['explorer'] : ET) : []), '1 Invader'),
  wary_of_the_interior: eachRemoves((c, land) => (tl(c) === 3 || !land.isCoastal ? (tl(c) === 1 ? ['explorer'] : ET) : []), '1 Invader'),
  isolation: eachRemoves((c, land) => {
    if (tl(c) === 1) return land.invaders.length === 1 ? ET : [];
    return land.invaders.length <= 2 ? (tl(c) === 3 ? ANY : ET) : [];
  }, '1 Invader'),
  dahan_on_their_guard: [c => {
    c.state.dahanGuard = Math.max(c.state.dahanGuard ?? 0, tl(c));
    c.log(['', 'Defend 1 per Dahan in each land this turn.', 'Defend 1, plus 1 per Dahan, in each land with Dahan this turn.', 'Defend 2 per Dahan in each land this turn.'][tl(c)]);
  }],
  retreat: perPlayer([
    c => {
      const types: UnitType[] = tl(c) === 1 ? ['explorer'] : ET;
      const open = c.lands.filter(land => (tl(c) === 3 || !land.isCoastal) && has(land, types) && land.adjacentLandIds.some(id => !c.state.lands[id].isOcean));
      c.pickLand('where', ids(open), `${asPlayer(c).name}: you may Push from ${tl(c) === 3 ? 'one land' : 'an Inland land'}.`, 'Push nothing');
    },
    c => {
      const land = c.landOf('where');
      if (!land) return;
      if (tl(c) === 1) c.push(land.id, ['explorer'], 2, 'You may Push up to 2 Explorers');
      else if (tl(c) === 2) c.push(land.id, ET, 3, 'You may Push up to 3 Explorers/Towns');
      else c.push(land.id, ET, count(land, ET), 'You may Push any number of Explorers/Towns');
    },
  ]),
  dahan_raid: perPlayer([
    c => {
      const open = c.lands.filter(land => land.dahan > 0 && !usedLand(c).includes(land.id));
      c.pickLand('where', ids(open), `${asPlayer(c).name}: choose a different land with Dahan for the raid.`);
    },
    c => {
      const land = c.landOf('where');
      if (!land) return;
      markUsed(c, land.id);
      c.damage(land.id, tl(c) === 1 ? 1 : tl(c) === 2 ? land.dahan : 2 * land.dahan);
    },
  ]),
  dahan_enheartened: perPlayer([
    c => {
      if (tl(c) > 1) {
        const open = c.lands.filter(land => !usedLand(c).includes(land.id));
        c.pickLand('where', ids(open), `${asPlayer(c).name}: choose a different land. Gather up to 2 Dahan there, then Damage.`);
        c.jump(2);
        return;
      }
      const canPush = c.lands.some(land => land.invaders.length && land.dahan && land.adjacentLandIds.some(id => !c.state.lands[id].isOcean));
      const canGather = c.lands.some(land => land.invaders.length && hasMovableInAdjacent(c.state, land, ['dahan']));
      c.choose('mode', `${asPlayer(c).name}: you may move 1 Dahan.`, [
        opt('push', 'Push 1 Dahan', canPush ? 'From a land with Invaders.' : 'No land with Invaders has Dahan.', !canPush),
        opt('gather', 'Gather 1 Dahan', canGather ? 'Into a land with Invaders.' : 'No Dahan next to a land with Invaders.', !canGather),
        opt('none', 'Do nothing', 'Leave the Dahan where they are.'),
      ]);
    },
    c => {
      const mode = c.str('mode');
      const open = c.lands.filter(land => land.invaders.length && (mode === 'push' ? land.dahan > 0 : mode === 'gather' && hasMovableInAdjacent(c.state, land, ['dahan'])));
      c.pickLand('enheart', mode === 'push' || mode === 'gather' ? ids(open) : [], mode === 'push' ? 'Choose a land with Invaders to Push 1 Dahan from.' : 'Choose a land with Invaders to Gather 1 Dahan into.');
    },
    c => {
      if (tl(c) === 1) {
        const land = c.landOf('enheart');
        if (land && c.str('mode') === 'push') c.push(land.id, ['dahan'], 1, 'Push 1 Dahan', true);
        else if (land) c.gather(land.id, ['dahan'], 1, 'Gather 1 Dahan', true);
        c.data.enheart = '';
        c.jump(2);
        return;
      }
      const land = c.landOf('where');
      if (!land) { c.jump(2); return; }
      markUsed(c, land.id);
      c.gather(land.id, ['dahan'], 2, 'Gather up to 2 Dahan');
    },
    c => {
      const land = c.landOf('where');
      if (land) c.damage(land.id, tl(c) === 2 ? (land.dahan ? 1 : 0) : land.dahan);
    },
  ]),
  avoid_the_dahan: [c => {
    if (tl(c) === 1) { c.state.exploreAvoidsDahan = true; c.log('Invaders do not Explore into lands with at least 2 Dahan this turn.'); }
    else if (tl(c) === 2) ban(c, 'dahan_outnumber', 'Invaders do not Build in lands where Dahan outnumber Towns/Cities this turn.');
    else ban(c, 'dahan', 'Invaders do not Build in lands with Dahan this turn.');
  }],
  seek_safety: perPlayer([
    c => {
      const tcAt = (id: string) => count(c.state.lands[id], TC);
      if (tl(c) === 1) {
        const open = c.lands.filter(land => has(land, ['explorer']) && land.adjacentLandIds.some(id => !c.state.lands[id].isOcean && tcAt(id) > count(land, TC)));
        c.pickLand('where', ids(open), `${asPlayer(c).name}: you may Push 1 Explorer into a land with more Towns/Cities.`, 'Push nothing');
        c.data.mode = 'push';
      } else if (tl(c) === 2) {
        const intoTC = c.lands.some(land => has(land, TC) && hasMovableInAdjacent(c.state, land, ['explorer']));
        const intoCity = c.lands.some(land => has(land, ['city']) && hasMovableInAdjacent(c.state, land, ['town']));
        c.choose('mode', `${asPlayer(c).name}: you may Gather 1 Invader.`, [
          opt('explorer', 'Gather 1 Explorer', intoTC ? 'Into a land with Town/City.' : 'No Explorer next to a Town or City.', !intoTC),
          opt('town', 'Gather 1 Town', intoCity ? 'Into a land with City.' : 'No Town next to a City.', !intoCity),
          opt('none', 'Do nothing', 'Gather nothing.'),
        ]);
      } else {
        const open = c.lands.filter(land => land.invaders.length && !has(land, ['city']));
        c.pickLand('where', ids(open), `${asPlayer(c).name}: you may remove up to 3 Health of Invaders from a land without City.`, 'Remove nothing');
        c.data.budget = 3;
        c.jump(2);
      }
    },
    c => {
      const mode = c.str('mode');
      if (tl(c) === 1) {
        const land = c.landOf('where');
        if (land) c.push(land.id, ['explorer'], 1, 'Push 1 Explorer into a land with more Towns/Cities', true,
          land.adjacentLandIds.filter(id => !c.state.lands[id].isOcean && count(c.state.lands[id], TC) > count(land, TC)));
        c.jump(4); // this player is done
        return;
      }
      const open = mode === 'explorer' ? c.lands.filter(land => has(land, TC) && hasMovableInAdjacent(c.state, land, ['explorer']))
        : mode === 'town' ? c.lands.filter(land => has(land, ['city']) && hasMovableInAdjacent(c.state, land, ['town'])) : [];
      c.pickLand('into', ids(open), `Choose the land to Gather 1 ${mode === 'town' ? 'Town' : 'Explorer'} into.`);
    },
    c => {
      if (tl(c) === 2) {
        const land = c.landOf('into');
        if (land) c.gather(land.id, [c.str('mode') === 'town' ? 'town' : 'explorer'], 1, `Gather 1 ${c.str('mode') === 'town' ? 'Town' : 'Explorer'}`, true);
        c.jump(3); // this player is done
      }
    },
    ...removeHealth('where'),
  ]),
  belief_takes_root: [
    c => {
      if (tl(c) === 3) return;
      c.state.beliefDefend = true;
      c.log('Defend 2 in all lands with Presence this turn.');
      if (tl(c) === 2) {
        for (const p of c.state.players) {
          const gain = c.lands.filter(land => land.invaders.length && isSacredSite(p, land)).length;
          if (gain) { p.energy += gain; c.log(`${p.name} gained ${gain} Energy.`); }
        }
      }
      c.end();
    },
    ...perPlayer([
      c => {
        const open = c.lands.filter(land => hasPresence(land) && !usedLand(c).includes(land.id));
        c.pickLand('where', ids(open), `${asPlayer(c).name}: choose a different land with Presence. Remove up to 2 Health of Invaders per Presence there.`);
      },
      c => {
        const land = c.landOf('where');
        if (land) markUsed(c, land.id);
        c.data.budget = land ? 2 * Object.values(land.presence).reduce((sum, n) => sum + n, 0) : 0;
      },
      ...removeHealth('where'),
    ]),
  ],
  overseas_trade_seems_safer: [c => {
    const amount = 3 * tl(c);
    for (const land of c.lands) if (land.isCoastal) land.defend += amount;
    c.log(`Defend ${amount} in all Coastal lands.`);
    if (tl(c) === 2) ban(c, 'coastal_city', 'Invaders do not Build Cities in Coastal lands this turn.');
    if (tl(c) === 3) ban(c, 'coastal', 'Invaders do not Build in Coastal lands this turn.');
  }],
  trade_suffers: [
    c => { if (tl(c) === 1) { ban(c, 'city_lands', 'Invaders do not Build in lands with a City this turn.'); c.end(); } },
    ...perPlayer([
      c => {
        const types: UnitType[] = tl(c) === 2 ? ['town'] : TC;
        c.pickLand('where', ids(c.lands.filter(land => land.isCoastal && has(land, types))),
          `${asPlayer(c).name}: you may replace ${tl(c) === 2 ? '1 Town with 1 Explorer' : '1 City with 1 Town or 1 Town with 1 Explorer'} in a Coastal land.`, 'Replace nothing');
      },
      c => {
        const land = c.landOf('where');
        if (!land) { c.data.unit = ''; return; }
        c.pickUnit('unit', land.id, tl(c) === 2 ? ['town'] : TC, 'Choose the Invader to replace.');
      },
      c => {
        const land = c.landOf('where');
        const unit = land && c.unit('unit', land);
        if (land && unit) replaceUnit(c, land, unit, [unit.type === 'city' ? 'town' : 'explorer']);
      },
    ]),
  ],
};

// Tall Tales differs a lot by Terror Level, so its three versions follow one another.
const TALES_ONE: Step[] = [...eachRemoves((c, land) => (land.dahan > 0 ? ['explorer'] : []), '1 Explorer'), c => c.end()];
const TALES_TWO: Step[] = [
  ...perPlayer([
    c => c.pickLand('where', ids(c.lands.filter(land => land.dahan > 0 && has(land, ET))), `${asPlayer(c).name}: choose a land with Dahan.`),
    c => { if (!c.landOf('where')) c.jump(twoExplorersOrTown('where').length + 1); },
    ...twoExplorersOrTown('where'),
  ]),
  c => c.end(),
];
const TALES_THREE: Step[] = [
  ...eachLand('tale', c => c.lands.filter(land => land.dahan > 0 && has(land, ET)), twoExplorersOrTown('tale')),
  ...eachLand('taleCity', c => c.lands.filter(land => land.dahan >= 2 && has(land, ['city'])), [
    c => c.pickUnit('talesCity', c.str('taleCity'), ['city'], 'Choose a City to remove.'),
    c => { const land = c.landOf('taleCity')!; c.remove(c.unit('talesCity', land), land); },
  ]),
];
FEARS.tall_tales_of_savagery = [
  c => c.jump(tl(c) === 1 ? 1 : tl(c) === 2 ? 1 + TALES_ONE.length : 1 + TALES_ONE.length + TALES_TWO.length),
  ...TALES_ONE,
  ...TALES_TWO,
  ...TALES_THREE,
];

// === Spirit special rules ===

const SPECIAL: Record<string, Step[]> = {
  // Thunderspeaker: Ally of the Dahan. Asked once for each Dahan that left one of its lands.
  ally_of_the_dahan: [
    c => {
      const from = c.landOf('from');
      const to = c.landOf('to');
      if (!from || !to || !(from.presence[c.p.playerId] ?? 0) || !canHoldPresence(c.player, to, false)) { c.end(); return; }
      c.choose('go', `A Dahan moved from ${from.id} to ${to.id}. Move 1 of your Presence along with it?`, [
        opt('yes', 'Move 1 Presence', `From ${from.id} to ${to.id}.`),
        opt('no', 'Stay', `Keep your Presence in ${from.id}.`),
      ], c.p.playerId, to.id);
    },
    c => {
      const from = c.landOf('from');
      const to = c.landOf('to');
      if (c.str('go') !== 'yes' || !from || !to || !(from.presence[c.p.playerId] ?? 0)) return;
      movePresence(from, to, c.p.playerId);
      addLog(c.state, 'spirit', `Ally of the Dahan: ${c.player.name} moved 1 Presence from ${from.id} to ${to.id}.`);
    },
  ],
  // Thunderspeaker: Sworn to Victory.
  sworn_to_victory: [c => {
    const left = c.num('left');
    const land = c.landOf('land');
    if (left <= 0 || !land) return;
    const near = getLandsWithinRange(c.state, [land.id], 1).filter(id => (c.state.lands[id].presence[c.p.playerId] ?? 0) > 0);
    if (!near.length) return;
    queuePending(c.state, {
      type: 'destroy_presence', playerId: c.p.playerId, validLandIds: near, remainingPlayerIds: [],
      reason: `Sworn to Victory: a Dahan fell in ${land.id}. ${c.player.name} destroys 1 Presence within 1 of it.`,
    });
    c.data.left = left - 1;
    c.jump(0);
  }],
  // A Spread of Rampant Green: Choke the Land with Green.
  choke_the_land: eachLand('choke', c => list(c, 'lands').map(id => c.state.lands[id]).filter(Boolean), [
    c => {
      const land = c.landOf('choke')!;
      const action = c.str('kind') === 'build' ? 'Build' : 'Ravage';
      if (!(land.presence[c.p.playerId] ?? 0)) { c.data.go = ''; return; }
      c.choose('go', `Invaders will ${action} in ${land.id}, where you have a Sacred Site.`, [
        opt('choke', `Stop the ${action}`, `Destroy 1 of your Presence in ${land.id}.`),
        opt('allow', `Let them ${action}`, 'Keep your Presence.'),
      ], c.p.playerId, land.id);
    },
    c => {
      const land = c.landOf('choke')!;
      if (c.str('go') !== 'choke' || !(land.presence[c.p.playerId] ?? 0)) return;
      destroyPresence(c.state, land, c.p.playerId);
      if (c.str('kind') === 'build') land.skipBuild = true; else land.skipRavage = true;
      addLog(c.state, 'spirit', `Choke the Land with Green: ${c.player.name} destroyed 1 Presence and stopped the ${c.str('kind') === 'build' ? 'Build' : 'Ravage'} in ${land.id}.`);
      checkVictoryDefeat(c.state);
    },
  ]),
  // A Spread of Rampant Green: Steady Regeneration, before a Growth adds Presence.
  'growth:steady': [
    c => {
      const { player } = c;
      const blighted = c.state.isBlightedIsland;
      const canPay = !blighted || player.energy >= 1;
      c.choose('source', 'Steady Regeneration: where does this Presence come from?', [
        opt('track', 'From a track', trackLeft(player) ? 'Uncover a space on your Energy or Card Play track.' : 'Your tracks are empty.', !trackLeft(player)),
        opt('destroyed', 'A destroyed Presence', `${player.destroyedPresence ?? 0} destroyed. ${blighted ? (canPay ? 'Costs 1 Energy (the island is Blighted).' : 'Needs 1 Energy (the island is Blighted).') : 'Free while the island is Healthy.'}`, !canPay || !(player.destroyedPresence ?? 0)),
      ]);
    },
    c => {
      const { player } = c;
      const spirit = SPIRITS[player.spiritId];
      const fromDestroyed = c.str('source') === 'destroyed';
      if (!fromDestroyed && c.str('source') !== 'track') return;
      if (fromDestroyed && c.state.isBlightedIsland) { player.energy -= 1; addLog(c.state, 'spirit', `${player.name} paid 1 Energy for Steady Regeneration.`); }
      queuePending(c.state, {
        type: 'place_presence', playerId: player.id, range: c.num('range'),
        selectedTrack: player.energyTrackRevealed < spirit.energyTrack.length ? 'energy' : 'plays',
        validLandIds: list(c, 'lands'), ...(fromDestroyed ? { fromDestroyed: true } : {}),
      });
    },
  ],
  // Vengeance of the Dead strikes back after the action that destroyed pieces in its land.
  vengeance: [
    c => {
      const bringer = c.player.spiritId === 'bringer';
      c.state.power = { playerId: c.p.playerId, landId: c.p.landId, vengeance: true, ...(bringer ? { dream: { hurt: {}, done: [] } } : {}) };
      c.log(`${plural(c.num('left'), 'Damage')} for what was destroyed in ${c.p.landId}.`);
    },
    ...splitDamage,
  ],
};

/** After an action ends, Vengeance of the Dead answers what it destroyed. Returns true if it queued anything. */
export function queueVengeance(state: GameState): boolean {
  for (const land of Object.values(state.lands)) {
    const avenged = land.avenged ?? 0;
    if (!avenged) continue;
    delete land.avenged;
    if (!land.vengeance?.length) continue;
    for (const { by, reach } of land.vengeance) {
      queuePending(state, {
        type: 'effect_step', playerId: by, script: 'vengeance', step: 0, landId: land.id,
        data: { name: 'Vengeance of the Dead', left: avenged, splitLands: [land.id, ...(reach ? land.adjacentLandIds : [])].join(','), v: 2 },
      });
    }
    state.power = { playerId: land.vengeance[0].by, landId: land.id, vengeance: true };
    return true;
  }
  return false;
}

/** Choke the Land with Green: asks each Green Spirit before a Ravage or Build in lands with its Sacred Site. */
export function queueChokeTheLand(state: GameState, kind: 'ravage' | 'build', lands: LandState[]): boolean {
  let asked = false;
  for (const p of state.players) {
    if (p.spiritId !== 'green') continue;
    const mine = lands.filter(land => isSacredSite(p, land) && (land.presence[p.id] ?? 0) > 0);
    if (!mine.length) continue;
    asked = true;
    queuePending(state, {
      type: 'effect_step', playerId: p.id, script: 'choke_the_land', step: 0,
      data: { name: 'Choke the Land with Green', kind, lands: ids(mine).join(','), v: 2 },
    });
  }
  return asked;
}

/** Steady Regeneration: Green may add a destroyed Presence during Growth. */
export function queueSteadyRegeneration(state: GameState, player: PlayerState, range: number, landIds: string[]): void {
  queuePending(state, {
    type: 'effect_step', playerId: player.id, script: 'growth:steady', step: 0,
    data: { name: 'Steady Regeneration', range, lands: landIds.join(','), v: 2 },
  });
}

const scripts: Record<string, Step[]> = {};
for (const [id, steps] of Object.entries(POWERS)) scripts[`power:${id}`] = steps;
for (const [id, steps] of Object.entries(INNATES)) scripts[`power:${id}`] = steps;
for (const [id, steps] of Object.entries(FEARS)) scripts[`fear:${id}`] = steps;
addScripts({ ...scripts, ...SPECIAL });
