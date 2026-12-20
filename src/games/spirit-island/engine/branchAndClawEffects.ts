import {
  addBlightToLand,
  addFear,
  addLandToken,
  addLog,
  applyDamageOrPrompt,
  canHoldPresence,
  cardCost,
  cardValue,
  checkVictoryDefeat,
  damageDahan,
  dealDamageToEachInvader,
  destroyDahan,
  destroyInvaderUnit,
  getLandsWithinRange,
  getPlayer,
  getPlayerElements,
  getPresenceCountForPlayer,
  hasMovableInAdjacent,
  hasMovableInLand,
  healthLeft,
  hurtInvader,
  inPlay,
  invaderAttack,
  invaderHealth,
  isSacredSite,
  landsWithPresence,
  moveDahan,
  movePresence,
  powerThresholdMet,
  queuePending,
  removeBlightFromLand,
  removePresence,
  strikable,
  unitDamage,
} from './coreOps';
import { nextStateRandom } from '../../../hub/random';
import { offerWatchersGather, resolveNextFearCard } from './effects';
import { addInvader, ravageLand } from './invaderActions';
import { ALL_POWERS, BLIGHT_CARDS, shuffleArray } from './powers';
import { SPIRITS } from './spirits';
import type {
  ElementType,
  GameState,
  InvaderUnit,
  LandState,
  MovableTokenType,
  PendingInteraction,
  PlayerState,
} from './types';

// Every Branch & Claw card is a list of steps. A step that asks the player something
// queues the prompt, and the answer is stored in `data` before the next step runs.
// The waiting step is plain JSON in the pending queue, so saves and LAN rooms keep it.

type EffectStep = Extract<PendingInteraction, { type: 'effect_step' }>;
type UnitType = InvaderUnit['type'];
export type Step = (c: Effect) => void;
export interface Option {
  id: string;
  label: string;
  detail: string;
  disabled?: boolean;
}

const unitName: Record<UnitType, string> = { explorer: 'Explorer', town: 'Town', city: 'City' };
const ET: UnitType[] = ['explorer', 'town'];
const TC: UnitType[] = ['town', 'city'];
const ANY: UnitType[] = ['explorer', 'town', 'city'];

export function describeUnit(state: GameState, unit: InvaderUnit): string {
  const marks = [
    unitDamage(state, unit) ? `${healthLeft(state, unit)} Health left` : '',
    unit.strife ? `${unit.strife} Strife` : '',
  ].filter(Boolean);
  return unitName[unit.type] + (marks.length ? ` (${marks.join(', ')})` : '');
}

/** One representative of each kind of Invader a player could tell apart. */
export function distinctUnits(units: InvaderUnit[]): { unit: InvaderUnit; count: number }[] {
  const groups = new Map<string, { unit: InvaderUnit; count: number }>();
  for (const unit of units) {
    const key = [unit.type, unit.damage, unit.strife ?? 0].join('/');
    const group = groups.get(key);
    if (group) group.count += 1;
    else groups.set(key, { unit, count: 1 });
  }
  return [...groups.values()];
}

export class Effect {
  next: number;

  constructor(readonly state: GameState, readonly p: EffectStep) {
    this.next = p.step + 1;
  }

  get data() { return this.p.data; }
  get player(): PlayerState { return getPlayer(this.state, this.p.playerId); }
  get target(): PlayerState { return getPlayer(this.state, this.p.targetPlayerId ?? this.p.playerId); }
  get land(): LandState { return this.state.lands[this.p.landId!]; }
  get met(): boolean { return this.data.met === true; }
  get name(): string { return String(this.data.name ?? 'Effect'); }
  /** An Ocean in play is a land for Powers, but not for Fear Cards, Blight Cards, Adversaries or Scenarios. */
  get lands(): LandState[] {
    return Object.values(this.state.lands).filter(land => this.isPower ? inPlay(land) : !land.isOcean);
  }
  get isPower(): boolean { return this.p.script.startsWith('power:'); }
  num(key: string): number { return Number(this.data[key] ?? 0); }
  str(key: string): string { return String(this.data[key] ?? ''); }
  landOf(key: string): LandState | undefined { return this.state.lands[this.str(key)]; }
  jump(offset: number) { this.next = this.p.step + offset; }
  end() { this.next = Infinity; }
  log(message: string) { addLog(this.state, 'power', `${this.name}: ${message}`); }
  fear(amount: number) {
    if (amount <= 0) return;
    addFear(this.state, amount, this.isPower ? this.p.landId : null);
    this.log(`generated ${amount} Fear.`);
  }

  choose(key: string, title: string, options: Option[], playerId = this.p.playerId, landId = this.p.landId) {
    const open = options.filter(option => !option.disabled);
    if (!open.length) { this.data[key] = ''; return; }
    queuePending(this.state, {
      type: 'choose_option', playerId, title: this.name, description: title, landId, options,
      callbackTag: 'effect', effectKey: key,
    });
  }

  /** Asks only when there is a real choice. `skipLabel` lets the player decline. */
  pickLand(key: string, ids: string[], description: string, skipLabel?: string, playerId = this.p.playerId) {
    if (ids.length === 0) { this.data[key] = ''; return; }
    if (ids.length === 1 && !skipLabel) { this.data[key] = ids[0]; return; }
    queuePending(this.state, {
      type: 'choose_effect_land', playerId, title: this.name, description, validLandIds: ids, effectKey: key, skipLabel,
    });
  }

  pickUnit(key: string, landId: string, types: UnitType[], title: string, skipLabel?: string, playerId = this.p.playerId, excludeId = '') {
    const land = this.state.lands[landId];
    const groups = distinctUnits(strikable(this.state, land).filter(u => types.includes(u.type) && u.id !== excludeId));
    if (groups.length === 0) { this.data[key] = ''; return; }
    if (groups.length === 1 && !skipLabel) { this.data[key] = groups[0].unit.id; return; }
    const options: Option[] = groups.map(({ unit, count }) => ({
      id: unit.id, label: describeUnit(this.state, unit), detail: count > 1 ? `${count} like this in ${landId}.` : `In ${landId}.`,
    }));
    if (skipLabel) options.push({ id: 'skip', label: skipLabel, detail: 'Leave the rest as they are.' });
    this.choose(key, title, options, playerId, landId);
  }

  unit(key: string, land?: LandState): InvaderUnit | undefined {
    return (land ?? this.land)?.invaders.find(u => u.id === this.str(key));
  }

  push(landId: string, types: MovableTokenType[], max: number, title: string, required = false, destLandIds?: string[]) {
    const land = this.state.lands[landId];
    if (!land || max <= 0 || !hasMovableInLand(land, types)) return;
    const to = destLandIds ?? (this.isPower ? undefined : land.adjacentLandIds.filter(id => !this.state.lands[id].isOcean));
    if (!(to ?? land.adjacentLandIds).length) return;
    queuePending(this.state, {
      type: 'push_tokens', playerId: this.p.playerId, sourceLandId: landId, allowedTypes: types, maxCount: max,
      movedCount: 0, title: `${this.name}: ${title}`, pushedIntoInvaderLand: false, required, destLandIds: to,
    });
  }

  gather(landId: string, types: MovableTokenType[], max: number, title: string, required = false, playerId = this.p.playerId) {
    const land = this.state.lands[landId];
    if (!land || max <= 0 || !hasMovableInAdjacent(this.state, land, types)) return;
    queuePending(this.state, {
      type: 'gather_tokens', playerId, targetLandId: landId, allowedTypes: types, maxCount: max,
      movedCount: 0, title: `${this.name}: ${title}`, required,
    });
  }

  damage(landId: string, amount: number, playerId = this.p.playerId) {
    applyDamageOrPrompt(this.state, playerId, landId, amount, this.name);
  }

  strife(unit: InvaderUnit | undefined, landId: string) {
    if (!unit) return;
    unit.strife = (unit.strife ?? 0) + 1;
    this.log(`added 1 Strife to ${unit.type === 'explorer' ? 'an Explorer' : 'a ' + unitName[unit.type]} in ${landId}.`);
    if (unit.damage >= invaderHealth(this.state, unit)) destroyInvaderUnit(this.state, landId, unit.id, true);
  }

  remove(unit: InvaderUnit | undefined, land: LandState) {
    if (!unit) return;
    land.invaders.splice(land.invaders.indexOf(unit), 1);
    this.log(`removed 1 ${unitName[unit.type]} from ${land.id}.`);
    checkVictoryDefeat(this.state);
  }

  destroyAll(land: LandState, types: UnitType[]) {
    const ids = strikable(this.state, land).filter(u => types.includes(u.type)).map(u => u.id);
    for (const id of ids) destroyInvaderUnit(this.state, land.id, id);
    if (ids.length && !this.state.power?.dream) this.log(`destroyed ${ids.length} ${ids.length === 1 ? 'Invader' : 'Invaders'} in ${land.id}.`);
  }

  token(land: LandState, token: 'wilds' | 'disease' | 'beasts') { addLandToken(this.state, land, token); }

  defend(land: LandState, amount: number, isTarget = true) {
    land.defend += amount;
    this.log(`added Defend ${amount} in ${land.id}.`);
    if (isTarget) offerWatchersGather(this.state, this.player, land);
  }
}

/** A Repeat is a new use of the Power, so Bringer's dreams start over. */
const repeatPower = (c: Effect) => {
  if (c.state.power?.dream) c.state.power.dream = { hurt: {}, done: [] };
};

export const opt = (id: string, label: string, detail: string, disabled = false): Option => ({ id, label, detail, disabled });
export const has = (land: LandState | undefined, types: UnitType[]) => Boolean(land?.invaders.some(u => types.includes(u.type)));
const beasts = (land: LandState) => land.beasts ?? 0;
export const ids = (lands: LandState[]) => lands.map(land => land.id);
const adjacent = (c: Effect, land: LandState) => land.adjacentLandIds.map(id => c.state.lands[id]).filter(l => l && (c.isPower || !l.isOcean));
const presenceLands = (c: Effect, player: PlayerState) => landsWithPresence(c.state, player.id);

// === Reusable groups of steps ===

const addStrife = (landId?: (c: Effect) => string): Step[] => [
  c => c.pickUnit('strifeUnit', landId ? landId(c) : c.land.id, ANY, 'Choose an Invader to receive 1 Strife.'),
  c => {
    const id = landId ? landId(c) : c.land.id;
    c.strife(c.unit('strifeUnit', c.state.lands[id]), id);
  },
];

const removeUnit = (types: UnitType[], title: string, when: (c: Effect) => boolean = () => true): Step[] => [
  c => { if (when(c)) c.pickUnit('removeUnit', c.land.id, types, title); else c.jump(2); },
  c => c.remove(c.unit('removeUnit'), c.land),
];

/** Deals `left` Damage across the lands in `splitLands`, as the player divides it. */
export const splitDamage: Step[] = [
  c => {
    const open = c.str('splitLands').split(',').filter(id => c.state.lands[id]?.invaders.length);
    if (c.num('left') <= 0 || !open.length) { c.jump(3); return; }
    c.pickLand('splitLand', open, `Choose a land for Damage. ${c.num('left')} left to assign.`);
  },
  c => {
    const others = c.str('splitLands').split(',').filter(id => c.state.lands[id]?.invaders.length);
    const left = c.num('left');
    if (left === 1 || others.length === 1) { c.data.splitAmount = String(left); return; }
    c.choose('splitAmount', `How much Damage goes to ${c.str('splitLand')}?`,
      Array.from({ length: left }, (_, i) => opt(String(left - i), `${left - i} Damage`, i ? `${i} left for another land.` : 'All remaining Damage.')));
  },
  c => {
    const amount = c.num('splitAmount');
    c.data.left = c.num('left') - amount;
    c.damage(c.str('splitLand'), amount);
    c.jump(-2);
  },
];

/** Invaders with Strife in `fightLands` hurt the others. Everyone deals Damage, even if destroyed meanwhile. */
const infight = (landIds: (c: Effect) => string[]): Step[] => [
  c => {
    c.data.fighters = landIds(c).flatMap(id => c.state.lands[id].invaders.filter(u => u.strife)
      .map(u => `${id}:${u.id}:${invaderAttack(u.type, c.state)}`)).join(',');
  },
  c => {
    const [first, ...rest] = c.str('fighters').split(',').filter(Boolean);
    if (!first) { c.jump(2); return; }
    const [landId, unitId, points] = first.split(':');
    const land = c.state.lands[landId];
    const targets = strikable(c.state, land).filter(u => u.id !== unitId);
    if (!targets.length || Number(points) <= 0) {
      c.data.fighters = rest.join(',');
      c.jump(0);
      return;
    }
    const attacker = land.invaders.find(u => u.id === unitId);
    c.pickUnit('victim', landId, ANY,
      `${attacker ? describeUnit(c.state, attacker) : 'An Invader with Strife'} in ${landId} deals ${points} Damage. Choose who takes the next 1.`,
      undefined, c.p.playerId, unitId);
  },
  c => {
    const [first, ...rest] = c.str('fighters').split(',');
    const [landId, unitId, points] = first.split(':');
    const victim = c.unit('victim', c.state.lands[landId]);
    if (victim) hurtInvader(c.state, landId, victim, 1);
    c.data.fighters = [`${landId}:${unitId}:${Number(points) - 1}`, ...rest].join(',');
    c.jump(-1);
  },
];

/** Runs `body` once per Spirit. `c.data.who` is the player index and `asPlayer` the player. */
export const asPlayer = (c: Effect) => c.state.players[c.num('who')];
export const perPlayer = (body: Step[]): Step[] => [
  c => { c.data.who = c.num('turnOf'); if (!asPlayer(c)) { c.data.turnOf = 0; c.jump(body.length + 2); } else c.p.playerId = asPlayer(c).id; },
  ...body,
  c => { c.data.turnOf = c.num('turnOf') + 1; c.jump(-(body.length + 1)); },
];
export const perBoard = (body: Step[]): Step[] => [
  c => {
    const board = c.state.boards[c.num('boardOf')];
    if (!board) { c.jump(body.length + 2); return; }
    c.data.board = board;
    c.p.playerId = (c.state.players.find(p => p.startingBoardId === board) ?? c.state.players[0]).id;
  },
  ...body,
  c => { c.data.boardOf = c.num('boardOf') + 1; c.jump(-(body.length + 1)); },
];

export const drawCards = (c: Effect, deck: 'minor' | 'major', count: number): string[] => {
  const pile = deck === 'minor' ? c.state.minorDeck : c.state.majorDeck;
  const discard = deck === 'minor' ? c.state.minorDiscard : c.state.majorDiscard;
  const drawn: string[] = [];
  while (drawn.length < count) {
    if (!pile.length) {
      if (!discard.length) break;
      pile.push(...shuffleArray(discard.splice(0), () => nextStateRandom(c.state)));
    }
    drawn.push(pile.shift()!);
  }
  return drawn;
};

const destroyOnePresence = (player: (c: Effect) => PlayerState): Step => c => {
  const p = player(c);
  const valid = ids(presenceLands(c, p));
  if (!valid.length) return;
  queuePending(c.state, {
    type: 'destroy_presence', playerId: p.id, validLandIds: valid,
    reason: `${c.name}: ${p.name} must destroy 1 Presence.`, remainingPlayerIds: [],
  });
};

const placePresence = (landKey: string): Step => c => {
  const { target } = c;
  const spirit = SPIRITS[target.spiritId];
  const canEnergy = target.energyTrackRevealed < spirit.energyTrack.length;
  const canPlays = target.playsTrackRevealed < spirit.playsTrack.length;
  if (!c.landOf(landKey) || (!canEnergy && !canPlays)) return;
  queuePending(c.state, {
    type: 'place_presence', playerId: target.id, range: 0, selectedTrack: canEnergy ? 'energy' : 'plays',
    validLandIds: [c.str(landKey)],
  });
};

function nearerTheOcean(c: Effect, land: LandState): string[] {
  if (land.isCoastal) return land.adjacentLandIds.filter(id => c.state.lands[id].isOcean);
  const coast = ids(c.lands.filter(l => l.isCoastal && !l.isOcean));
  const distance = (id: string) => {
    for (let range = 0; range < 12; range++) if (getLandsWithinRange(c.state, [id], range).some(x => coast.includes(x))) return range;
    return 99;
  };
  const here = distance(land.id);
  return land.adjacentLandIds.filter(id => distance(id) < here);
}

function destroyBoard(c: Effect, boardId: LandState['boardId']) {
  const { state } = c;
  const doomed = Object.values(state.lands).filter(land => land.boardId === boardId);
  if (state.power?.dream) {
    // Bringer only dreams of it. Of everything on the board, just its own Presence is lost.
    for (const land of doomed) c.destroyAll(land, ANY);
    for (const land of doomed) delete land.presence[c.p.playerId];
    c.log(`Board ${boardId} sinks only in dreams.`);
    checkVictoryDefeat(state);
    return;
  }
  c.log(`Board ${boardId} sinks beneath the waves with everything on it.`);
  // Everything goes at once: winning and losing together is still a victory.
  for (const land of doomed) {
    const buildings = land.invaders.reduce((fear, u) => fear + (u.type === 'city' ? 2 : u.type === 'town' ? 1 : 0), 0);
    state.stats.invadersDestroyed += land.invaders.length;
    if (state.scenario === 'insurrection') {
      for (const u of land.invaders) if (u.type !== 'explorer') (state.reprisals ??= []).push({ from: land.id, type: u.type === 'city' ? 'town' : 'explorer' });
    }
    land.invaders = [];
    if (buildings) addFear(state, buildings, null);
  }
  if (!state.winner) checkVictoryDefeat(state);
  if (state.winner || state.boards.length === 1) return;
  for (const land of doomed) delete state.lands[land.id];
  for (const land of c.lands) land.adjacentLandIds = land.adjacentLandIds.filter(id => state.lands[id]);
  state.boards = state.boards.filter(id => id !== boardId);
  if (state.selectedLandId && !state.lands[state.selectedLandId]) state.selectedLandId = null;
  checkVictoryDefeat(state);
}

const elementsMet = (c: Effect, element: ElementType, count: number) =>
  Boolean(c.player.thresholdCards?.includes(c.str('card'))) || getPlayerElements(c.player)[element] >= count;

const wildsNear = (c: Effect) => [c.land, ...adjacent(c, c.land)].reduce((sum, land) => sum + (land.wilds ?? 0), 0);

const replaceExplorerWithBeasts = (landOf: (c: Effect) => LandState | undefined): Step[] => [
  c => c.pickUnit('changed', landOf(c)?.id ?? '', ['explorer'], 'Choose an Explorer to replace with Beasts.'),
  c => {
    const land = landOf(c);
    const unit = land && c.unit('changed', land);
    if (!land || !unit) return;
    c.token(land, 'beasts');
    c.remove(unit, land);
  },
];

const SWARM: Step[] = [
  c => addBlightToLand(c.state, c.land.id),
  c => { c.token(c.land, 'beasts'); c.token(c.land, 'beasts'); c.gather(c.land.id, ['beasts'], 2, 'Gather up to 2 Beasts'); },
  c => {
    const n = beasts(c.land);
    c.fear(n);
    const lost = c.state.power?.dream ? 0 : damageDahan(c.land, 2 * n);
    if (lost) c.log(`destroyed ${lost} Dahan in ${c.land.id}.`);
    c.damage(c.land.id, 2 * n);
  },
  c => {
    if (beasts(c.land) && !c.state.power?.dream) { c.land.beasts = beasts(c.land) - 1; c.log(`destroyed 1 Beasts in ${c.land.id}.`); }
    if (!c.met || c.data.repeated) { c.end(); return; }
    c.data.repeated = true;
    repeatPower(c);
    c.pickLand('again', c.land.adjacentLandIds, 'Repeat this Power: choose an adjacent land.');
  },
  c => { if (c.landOf('again')) { c.p.landId = c.str('again'); c.jump(-4); } },
];

const SWEEP: Step[] = [
  c => {
    const any = has(c.land, ET);
    c.choose('mode', `Choose an effect in ${c.land.id}.`, [
      opt('push', 'Push towards the Ocean', nearerTheOcean(c, c.land).length ? 'Push all Explorers and Towns one land closer.' : 'This land already touches the Ocean.', !nearerTheOcean(c, c.land).length || !any),
      opt('destroy', 'Destroy Explorers and Towns', c.land.isCoastal ? 'Destroy all Explorers and Towns here.' : 'Only in a Coastal land.', !c.land.isCoastal || !any),
    ]);
  },
  c => {
    if (c.data.mode === 'destroy') c.destroyAll(c.land, ET);
    else if (c.data.mode === 'push') {
      const count = c.land.invaders.filter(u => ET.includes(u.type)).length;
      c.push(c.land.id, ET, count, 'Push all Explorers and Towns towards the Ocean', true, nearerTheOcean(c, c.land));
    }
  },
  c => {
    if (!c.met || c.data.repeated) { c.end(); return; }
    c.data.repeated = true;
    repeatPower(c);
    c.pickLand('again', c.land.adjacentLandIds, 'Repeat this Power: choose an adjacent land.');
  },
  c => { if (c.landOf('again')) { c.p.landId = c.str('again'); c.jump(-3); } },
];

const TOKENS = ['beasts', 'disease', 'wilds'] as const;
const tokenLabel = { beasts: 'Beasts', disease: 'Disease', wilds: 'Wilds', strife: 'Strife' } as const;

const POWERS: Record<string, Step[]> = {
  // === Minor Powers ===
  inflame_the_fires_of_life: [
    c => c.choose('mode', `Choose an effect in ${c.land.id}.`, [
      opt('disease', 'Add 1 Disease', 'Prevents the next Build here.'),
      opt('strife', '1 Fear and 1 Strife', has(c.land, ANY) ? 'Choose an Invader for the Strife.' : 'No Invader here can take the Strife.'),
      ...(c.met ? [opt('both', 'Do both', '3 Animal threshold met.')] : []),
    ]),
    c => {
      if (c.data.mode !== 'strife') c.token(c.land, 'disease');
      if (c.data.mode === 'disease') c.end(); else c.fear(1);
    },
    ...addStrife(),
  ],
  fire_in_the_sky: [c => c.fear(2), ...addStrife()],
  golds_allure: [
    c => c.gather(c.land.id, ['explorer'], 1, 'Gather 1 Explorer', true),
    c => c.gather(c.land.id, ['town'], 1, 'Gather 1 Town', true),
    ...addStrife(),
  ],
  guardian_serpents: [
    c => c.pickLand('where', ids(presenceLands(c, c.target)), `Choose one of ${c.target.name}'s lands for the Beasts.`),
    c => {
      const land = c.landOf('where');
      if (!land) return;
      c.token(land, 'beasts');
      if (isSacredSite(c.target, land)) c.defend(land, 4);
    },
  ],
  here_there_be_monsters: [
    c => c.push(c.land.id, ['explorer', 'town', 'dahan'], 1, 'You may Push 1 Explorer, Town or Dahan'),
    c => c.fear(2 + (beasts(c.land) ? 1 : 0)),
  ],
  portents_of_disaster: [c => { c.fear(2); c.land.portents = (c.land.portents ?? 0) + 1; }],
  prowling_panthers: [
    c => c.choose('mode', `Choose an effect in ${c.land.id}.`, [
      opt('add', '1 Fear and 1 Beasts', 'Add 1 Beasts to this land.'),
      opt('destroy', 'Destroy 1 Explorer or Town', !beasts(c.land) ? 'Needs Beasts in this land.' : 'The Beasts stay.', !beasts(c.land) || !has(c.land, ET)),
    ]),
    c => {
      if (c.data.mode === 'destroy') { c.pickUnit('prey', c.land.id, ET, 'Choose an Explorer or Town to destroy.'); return; }
      c.fear(1);
      c.token(c.land, 'beasts');
      c.end();
    },
    c => { const unit = c.unit('prey'); if (unit) destroyInvaderUnit(c.state, c.land.id, unit.id); },
  ],
  rites_of_the_lands_rejection: [
    c => c.choose('mode', `Choose an effect in ${c.land.id}.`, [
      opt('reject', 'No Build this turn', `Also ${Math.min(c.land.dahan, c.land.invaders.filter(u => TC.includes(u.type)).length)} Fear.`),
      opt('push', 'Push up to 3 Dahan', 'Move Dahan to adjacent lands.', !c.land.dahan),
    ]),
    c => {
      if (c.data.mode === 'push') { c.push(c.land.id, ['dahan'], 3, 'Push up to 3 Dahan'); return; }
      c.land.skipBuild = true;
      c.log(`Invaders do not Build in ${c.land.id} this turn.`);
      c.fear(Math.min(c.land.dahan, c.land.invaders.filter(u => TC.includes(u.type)).length));
    },
  ],
  pact_of_the_joined_hunt: [
    c => c.pickLand('where', ids(presenceLands(c, c.target)), `${c.target.name}: choose one of your lands for the hunt.`, undefined, c.target.id),
    c => c.gather(c.str('where'), ['dahan'], 1, 'Gather 1 Dahan', true, c.target.id),
    c => { const land = c.landOf('where'); if (land) c.damage(land.id, land.dahan, c.target.id); },
  ],
  growth_through_sacrifice: [
    destroyOnePresence(c => c.player),
    c => {
      const mine = presenceLands(c, c.target);
      const spirit = SPIRITS[c.target.spiritId];
      const spare = c.target.energyTrackRevealed < spirit.energyTrack.length || c.target.playsTrackRevealed < spirit.playsTrack.length;
      const blighted = mine.some(land => land.blight);
      c.choose('mode', `${c.target.name}: choose a gift.`, [
        opt('blight', 'Remove 1 Blight', blighted ? 'From one of your lands.' : 'None of your lands have Blight.', !blighted),
        opt('presence', 'Add 1 Presence', spare ? 'To one of your lands.' : 'No Presence left to add.', !spare || !mine.length),
        ...(c.met ? [opt('both', 'Do both', 'In the same land.', !spare || !blighted)] : []),
      ], c.target.id);
    },
    c => {
      if (!c.data.mode) { c.end(); return; }
      const mine = presenceLands(c, c.target).filter(land => c.data.mode === 'presence' || land.blight);
      c.pickLand('where', ids(mine), `${c.target.name}: choose one of your lands.`, undefined, c.target.id);
    },
    c => { if (c.data.mode !== 'presence' && c.landOf('where')) removeBlightFromLand(c.state, c.str('where')); if (c.data.mode === 'blight') c.end(); },
    placePresence('where'),
  ],
  scour_the_land: [
    c => { if (c.num('towns') >= 3) c.jump(2); else c.pickUnit('town', c.land.id, ['town'], `Choose a Town to destroy (${c.num('towns') + 1} of 3).`); },
    c => {
      const unit = c.unit('town');
      if (!unit) return;
      destroyInvaderUnit(c.state, c.land.id, unit.id);
      c.data.towns = c.num('towns') + 1;
      c.jump(-1);
    },
    c => { c.destroyAll(c.land, ['explorer']); addBlightToLand(c.state, c.land.id); },
  ],
  sky_stretches_to_shore: [c => {
    c.target.flexSpeedAllowed = (c.target.flexSpeedAllowed ?? 0) + 1;
    c.target.coastalRange = (c.target.coastalRange ?? 0) + 3;
    c.log(`${c.target.name} may use 1 Power at the other speed and gains +3 Range to Coastal lands.`);
  }],
  swarming_wasps: [
    c => c.choose('mode', `Choose an effect in ${c.land.id}.`, [
      opt('add', 'Add 1 Beasts', 'Place Beasts in this land.'),
      opt('push', 'Push up to 2 Explorers', beasts(c.land) ? 'Move Explorers to adjacent lands.' : 'Needs Beasts in this land.', !beasts(c.land) || !has(c.land, ['explorer'])),
    ]),
    c => c.data.mode === 'push' ? c.push(c.land.id, ['explorer'], 2, 'Push up to 2 Explorers') : c.token(c.land, 'beasts'),
  ],
  absorb_corruption: [
    c => {
      const near = adjacent(c, c.land).some(land => land.blight);
      const canPay = c.player.energy >= 1;
      c.choose('mode', `Choose an effect in ${c.land.id}.`, [
        opt('gather', 'Gather 1 Blight', near ? 'From an adjacent land.' : 'No adjacent land has Blight.', !near),
        opt('remove', 'Remove 1 Blight', !c.land.blight ? 'This land has no Blight.' : canPay ? 'Pay 1 Energy.' : 'You need 1 Energy.', !c.land.blight || !canPay),
        ...(c.met ? [opt('both', 'Do both', 'Gather 1 Blight, then pay 1 Energy to remove 1.', !near || !canPay)] : []),
      ]);
    },
    c => { if (c.data.mode === 'gather' || c.data.mode === 'both') c.gather(c.land.id, ['blight'], 1, 'Gather 1 Blight', true); },
    c => {
      if ((c.data.mode !== 'remove' && c.data.mode !== 'both') || !c.land.blight || c.player.energy < 1) return;
      c.player.energy -= 1;
      removeBlightFromLand(c.state, c.land.id);
    },
  ],
  promises_of_protection: [
    c => c.gather(c.land.id, ['dahan'], 2, 'Gather up to 2 Dahan'),
    c => { c.land.dahanHealthBonus = (c.land.dahanHealthBonus ?? 0) + 2; c.log(`Dahan have +2 Health in ${c.land.id} this turn.`); },
  ],
  call_to_ferocity: [
    c => c.choose('mode', `Choose an effect in ${c.land.id}.`, [
      opt('gather', 'Gather up to 3 Dahan', 'From adjacent lands.', !hasMovableInAdjacent(c.state, c.land, ['dahan'])),
      opt('rout', '1 Fear, then Push', c.land.dahan ? 'Push 1 Explorer and 1 Town.' : 'Needs Dahan in this land.', !c.land.dahan),
    ]),
    c => {
      if (c.data.mode === 'gather') { c.gather(c.land.id, ['dahan'], 3, 'Gather up to 3 Dahan'); c.end(); return; }
      if (!c.data.mode) { c.end(); return; }
      c.fear(1);
      c.push(c.land.id, ['explorer'], 1, 'Push 1 Explorer', true);
    },
    c => c.push(c.land.id, ['town'], 1, 'Push 1 Town', true),
  ],
  call_to_trade: [
    c => c.gather(c.land.id, ['dahan'], 1, 'You may Gather 1 Dahan'),
    c => {
      if (c.state.terrorLevel > 2) { c.end(); return; }
      c.land.ravageBecomesBuild = true;
      c.log(`the first Ravage in ${c.land.id} this turn becomes a Build.`);
      c.gather(c.land.id, ['town'], 1, 'Gather 1 Town', true);
    },
  ],
  confounding_mists: [
    c => c.choose('mode', `Choose an effect in ${c.land.id}.`, [
      opt('defend', 'Defend 4', 'Add Defend 4 in this land.'),
      opt('mists', 'Mislead new arrivals', 'You may Push each Invader added here this turn.'),
    ]),
    c => {
      if (c.data.mode === 'defend') c.defend(c.land, 4);
      else { c.land.mistsBy = c.p.playerId; c.log(`new Invaders in ${c.land.id} may be Pushed this turn.`); }
    },
  ],
  cycles_of_time_and_tide: [c => {
    if (c.land.dahan) { c.land.dahan += 1; c.log(`added 1 Dahan to ${c.land.id}.`); }
    else removeBlightFromLand(c.state, c.land.id);
  }],
  disorienting_landscape: [
    c => c.push(c.land.id, ['explorer'], 1, 'Push 1 Explorer', true),
    c => { if (c.land.terrain === 'mountain' || c.land.terrain === 'jungle') c.token(c.land, 'wilds'); },
  ],
  elusive_ambushes: [
    c => c.choose('mode', `Choose an effect in ${c.land.id}.`, [
      opt('damage', '1 Damage', has(c.land, ANY) ? 'To an Invader here.' : 'No Invaders here.', !has(c.land, ANY)),
      opt('defend', 'Defend 4', 'Add Defend 4 in this land.'),
    ]),
    c => c.data.mode === 'damage' ? c.damage(c.land.id, 1) : c.defend(c.land, 4),
  ],
  tormenting_rotflies: [
    c => {
      const fear = 2 + (c.land.disease ? 1 : 0) + (c.land.blight ? 1 : 0);
      c.choose('mode', `Choose an effect in ${c.land.id}.`, [
        opt('disease', 'Add 1 Disease', 'Prevents the next Build here.'),
        opt('fear', has(c.land, ANY) ? `${fear} Fear` : 'Generate Fear', has(c.land, ANY) ? '2 Fear, +1 with Disease, +1 with Blight.' : 'Needs Invaders in this land.', !has(c.land, ANY)),
      ]);
    },
    c => c.data.mode === 'fear' ? c.fear(2 + (c.land.disease ? 1 : 0) + (c.land.blight ? 1 : 0)) : c.token(c.land, 'disease'),
  ],
  twilight_fog_brings_madness: [
    ...addStrife(),
    c => c.push(c.land.id, ['dahan'], 1, 'Push 1 Dahan', true),
    c => {
      const { land } = c;
      if (!land.dahan || land.dahanInvulnerable || c.state.power?.dream) return;
      if (land.dahanHealthBonus) { land.dahanDamage += land.dahan; return; }
      const lost = Math.min(land.dahan, land.dahanDamage);
      land.dahan -= lost;
      land.dahanDamage = land.dahan;
      c.log(`each Dahan in ${land.id} took 1 Damage${lost ? ` (${lost} destroyed)` : ''}.`);
    },
  ],
  teeming_rivers: [c => {
    if (c.land.blight === 0) c.token(c.land, 'beasts');
    else if (c.land.blight === 1) removeBlightFromLand(c.state, c.land.id);
  }],
  spur_on_with_words_of_fire: [
    c => {
      const { target } = c;
      if (target.id !== c.player.id) { target.energy += 1; c.log(`${target.name} gained 1 Energy.`); }
      const cards = target.hand.map(id => ALL_POWERS[id]).filter(Boolean);
      const cost = (card: { id: string }) => cardCost(c.state, card.id);
      if (!cards.some(card => cost(card) <= target.energy)) { c.end(); return; }
      c.choose('play', `${target.name}: you may play another Power Card now (${target.energy} Energy).`, [
        ...cards.map(card => opt(card.id, card.name, `${cost(card) < 0 ? 'Gain 1 Energy' : `Cost ${cost(card)}`} · ${card.speed === 'fast' ? 'Fast' : 'Slow'}${cost(card) > target.energy ? ' · Not enough Energy' : ''}`, cost(card) > target.energy)),
        opt('none', 'Play nothing', 'Keep your cards and Energy.'),
      ], target.id);
    },
    c => {
      const card = ALL_POWERS[c.str('play')];
      const at = c.target.hand.indexOf(c.str('play'));
      if (!card || at < 0) return;
      c.target.hand.splice(at, 1);
      c.target.played.push(card.id);
      c.target.energy -= cardCost(c.state, card.id);
      c.log(`${c.target.name} played ${card.name}.`);
    },
  ],

  // === Major Powers ===
  strangling_firevine: [
    c => {
      c.destroyAll(c.land, ['explorer']);
      c.token(c.land, 'wilds');
      const range = 1 + (c.player.bonusRange ?? 0) + (c.land.isCoastal ? c.player.coastalRange ?? 0 : 0);
      const near = getLandsWithinRange(c.state, [c.land.id], range);
      let origins = presenceLands(c, c.player).filter(land => land.terrain === 'sands');
      if (origins.some(land => near.includes(land.id))) origins = origins.filter(land => near.includes(land.id));
      c.pickLand('origin', ids(origins), 'Choose the originating Sands for 1 more Wilds.');
    },
    c => {
      const origin = c.landOf('origin');
      if (origin) c.token(origin, 'wilds');
      c.damage(c.land.id, wildsNear(c) * (c.met ? 2 : 1));
    },
  ],
  bloodwrack_plague: [
    c => {
      c.token(c.land, 'disease');
      c.token(c.land, 'disease');
      const n = c.land.disease!;
      for (const land of adjacent(c, c.land)) c.defend(land, n, false);
      c.defend(c.land, n);
    },
    c => {
      if (!c.met) { c.end(); return; }
      c.fear(2);
      c.data.left = c.land.disease ?? 0;
      c.data.splitLands = [c.land.id, ...c.land.adjacentLandIds].join(',');
    },
    ...splitDamage,
  ],
  cast_down_into_the_briny_deep: [
    c => { c.fear(6); if (!c.state.winner) c.destroyAll(c.land, ANY); },
    c => { if (c.met) destroyBoard(c, c.land.boardId); },
  ],
  death_falls_gently_from_open_blossoms: [
    c => c.damage(c.land.id, 4),
    c => {
      if (has(c.land, ANY)) c.token(c.land, 'disease');
      if (!c.met) { c.end(); return; }
      c.fear(3);
      c.pickLand('first', ids(adjacent(c, c.land).filter(l => has(l, ANY))), 'Choose the first adjacent land with Invaders for 1 Disease.');
    },
    c => {
      const first = c.landOf('first');
      if (!first) { c.end(); return; }
      c.token(first, 'disease');
      c.pickLand('second', ids(adjacent(c, c.land).filter(l => l.id !== first.id && has(l, ANY))), 'Choose the second adjacent land with Invaders for 1 Disease.');
    },
    c => { const second = c.landOf('second'); if (second) c.token(second, 'disease'); },
  ],
  fire_and_flood: [
    c => {
      const bonus = (c.player.bonusRange ?? 0);
      const shore = c.player.coastalRange ?? 0;
      const reach = (from: string, to: LandState, range: number) =>
        getLandsWithinRange(c.state, [from], range + bonus + (to.isCoastal ? shore : 0)).includes(to.id);
      const sites = presenceLands(c, c.player).filter(land => isSacredSite(c.player, land));
      const origins = sites.filter(site => reach(site.id, c.land, 1));
      // Shadows of the Dahan can reach a land no Sacred Site covers.
      const from = origins.length ? origins : sites;
      c.pickLand('other', ids(c.lands.filter(land => land.id !== c.land.id && from.some(site => reach(site.id, land, 2)))),
        `Choose the second target land. ${c.land.id} is the first.`);
    },
    c => {
      c.data.first = 4;
      c.data.second = 4;
      if (!elementsMet(c, 'fire', 3)) { c.jump(2); return; }
      c.pickLand('bonus', [c.land.id, c.str('other')].filter(Boolean), '3 Fire: choose the target land that takes +4 Damage.');
    },
    c => { const key = c.data.bonus === c.land.id ? 'first' : 'second'; c.data[key] = c.num(key) + 4; },
    c => {
      if (!elementsMet(c, 'water', 3)) { c.jump(2); return; }
      c.pickLand('bonus', [c.land.id, c.str('other')].filter(Boolean), '3 Water: choose the target land that takes +4 Damage.');
    },
    c => { const key = c.data.bonus === c.land.id ? 'first' : 'second'; c.data[key] = c.num(key) + 4; },
    c => c.damage(c.land.id, c.num('first')),
    c => c.damage(c.str('other'), c.num('second')),
  ],
  grant_hatred_a_ravenous_form: [
    c => {
      const n = c.land.blight + c.land.invaders.reduce((sum, u) => sum + (u.strife ?? 0), 0);
      c.data.occupied = has(c.land, ANY);
      c.fear(n);
      if (!c.state.winner) c.damage(c.land.id, 2 * n);
    },
    c => { if (c.data.occupied && !has(c.land, ANY) && !c.state.power?.dream) c.token(c.land, 'beasts'); if (!c.met) c.end(); },
    c => {
      const used = c.str('used').split(',');
      const open = adjacent(c, c.land).filter(l => has(l, ANY) && !used.includes(l.id));
      if (used.filter(Boolean).length >= 3 || !open.length) { c.end(); return; }
      c.pickLand('where', ids(open), 'Choose an adjacent land for 1 Strife.', 'Add no more Strife');
    },
    c => { if (!c.landOf('where')) c.end(); },
    ...addStrife(c => c.str('where')),
    c => { c.data.used = [c.str('used'), c.str('where')].filter(Boolean).join(','); c.jump(-4); },
  ],
  insatiable_hunger_of_the_swarm: SWARM,
  instruments_of_their_own_ruin: [
    ...addStrife(),
    c => {
      if (!c.met) return;
      c.land.ravageTurnedBy = c.p.playerId;
      c.log(`if Invaders Ravage in ${c.land.id}, they fight their neighbors instead.`);
      c.end();
    },
    ...infight(c => [c.land.id]),
  ],
  flow_like_water_reach_like_air: [
    c => {
      c.target.bonusRange += 2;
      c.log(`${c.target.name} gained +2 Range with all Powers.`);
      c.pickLand('from', ids(presenceLands(c, c.target)), `${c.target.name}: you may move 1 Presence. Choose where it starts.`, 'Move no Presence', c.target.id);
    },
    c => {
      const from = c.landOf('from');
      if (!from) { c.end(); return; }
      c.pickLand('to', from.adjacentLandIds.filter(id => canHoldPresence(c.target, c.state.lands[id], true)), `Choose where the Presence from ${from.id} goes.`, undefined, c.target.id);
    },
    c => {
      const from = c.landOf('from')!;
      const to = c.landOf('to');
      if (!to) { c.end(); return; }
      movePresence(from, to, c.target.id);
      c.log(`${c.target.name} moved 1 Presence from ${from.id} to ${to.id}.`);
    },
    c => {
      const from = c.landOf('from')!;
      const left = (kind: string) => 2 - c.num('moved_' + kind);
      const options: Option[] = distinctUnits(from.invaders)
        .filter(({ unit }) => left(unit.type) > 0 && (unit.type !== 'city' || c.met))
        .map(({ unit }) => opt(unit.id, describeUnit(c.state, unit), `Up to ${left(unit.type)} more.`));
      if (from.dahan && left('dahan') > 0) options.push(opt('dahan', 'Dahan', `Up to ${left('dahan')} more.`));
      if (c.met && from.blight && left('blight') > 0) options.push(opt('blight', 'Blight', `Up to ${left('blight')} more.`));
      if (!options.length) { c.end(); return; }
      c.choose('bring', `${c.target.name}: bring a piece along to ${c.str('to')}?`, [...options, opt('done', 'Bring nothing more', 'Finish the move.')], c.target.id, from.id);
    },
    c => {
      const from = c.landOf('from')!;
      const to = c.landOf('to')!;
      const what = c.str('bring');
      let kind = what;
      if (what === 'done') { c.end(); return; }
      if (what === 'dahan') { moveDahan(c.state, from, to); from.dahanDamage = Math.min(from.dahanDamage, from.dahan); }
      else if (what === 'blight') { from.blight -= 1; to.blight += 1; }
      else {
        const at = from.invaders.findIndex(u => u.id === what);
        if (at < 0) { c.end(); return; }
        const [unit] = from.invaders.splice(at, 1);
        to.invaders.push(unit);
        kind = unit.type;
      }
      c.data['moved_' + kind] = c.num('moved_' + kind) + 1;
      c.jump(-1);
    },
  ],
  pent_up_calamity: [
    c => {
      const any = TOKENS.some(t => c.land[t]) || c.land.invaders.some(u => u.strife);
      c.choose('mode', `Choose an effect in ${c.land.id}.`, [
        opt('add', 'Add 1 Disease and 1 Strife', has(c.land, ANY) ? 'Choose an Invader for the Strife.' : 'No Invader here can take the Strife.'),
        opt('remove', 'Remove tokens', any ? '1 Fear and 3 Damage for each token removed.' : 'There are no tokens here.', !any),
      ]);
    },
    c => { if (c.data.mode === 'remove') c.jump(3); else c.token(c.land, 'disease'); },
    ...addStrife(),
    // Remove any number, one at a time.
    c => {
      if (c.data.mode !== 'remove') { c.jump(2); return; }
      const options: Option[] = TOKENS.filter(t => c.land[t]).map(t => opt(t, `Remove 1 ${tokenLabel[t]}`, `${c.land[t]} in ${c.land.id}.`));
      for (const { unit } of distinctUnits(c.land.invaders.filter(u => u.strife))) {
        options.push(opt(unit.id, 'Remove 1 Strife', `From ${describeUnit(c.state, unit)}.`));
      }
      if (!options.length) { c.jump(2); return; }
      const count = c.str('removed').split(',').filter(Boolean).length;
      c.choose('token', `Remove a token? ${count} removed so far.`, [...options, opt('done', 'Done', `Deal ${count * 3} Damage.`)]);
    },
    c => {
      const what = c.str('token');
      if (what === 'done') return;
      let kind = what;
      if (what === 'beasts' || what === 'disease' || what === 'wilds') c.land[what] = (c.land[what] ?? 1) - 1;
      else {
        const unit = c.unit('token');
        if (unit) unit.strife = (unit.strife ?? 1) - 1;
        kind = 'strife';
      }
      c.data.removed = [c.str('removed'), kind].filter(Boolean).join(',');
      c.jump(-1);
    },
    c => {
      const n = c.str('removed').split(',').filter(Boolean).length;
      c.fear(n);
      if (n && !c.state.winner) c.damage(c.land.id, 3 * n);
      if (!c.met) c.end();
    },
    c => {
      if (c.num('returned') >= 2) { c.end(); return; }
      const removed = c.str('removed').split(',').filter(Boolean);
      if (c.data.gaveBack || removed.length) {
        c.data.gaveBack = true;
        const kinds = [...new Set(removed)] as (keyof typeof tokenLabel)[];
        if (!kinds.length) { c.end(); return; }
        c.choose('back', 'Return a token to the land?', [
          ...kinds.map(kind => opt(kind, `Return 1 ${tokenLabel[kind]}`, kind === 'strife' && !has(c.land, ANY) ? 'No Invader can take it.' : `To ${c.land.id}.`, kind === 'strife' && !has(c.land, ANY))),
          opt('done', 'Return nothing more', 'Finish this Power.'),
        ]);
      } else c.data.back = 'strife';
    },
    c => {
      const kind = c.str('back');
      if (kind === 'done' || !kind) { c.end(); return; }
      c.data.returned = c.num('returned') + 1;
      const removed = c.str('removed').split(',');
      if (removed.includes(kind)) removed.splice(removed.indexOf(kind), 1);
      c.data.removed = removed.join(',');
      if (kind === 'beasts' || kind === 'disease' || kind === 'wilds') { c.token(c.land, kind); c.jump(-1); }
    },
    ...addStrife(),
    c => c.jump(-4),
  ],
  pyroclastic_flow: [
    c => c.damage(c.land.id, c.met ? 6 : 2),
    c => {
      c.destroyAll(c.land, ['explorer']);
      if (c.state.winner) return;
      if (c.land.terrain === 'jungle' || c.land.terrain === 'wetlands') addBlightToLand(c.state, c.land.id);
      if (c.met) c.token(c.land, 'wilds');
    },
  ],
  savage_transformation: [
    c => c.fear(2),
    ...replaceExplorerWithBeasts(c => c.land),
    c => {
      if (!c.met) { c.end(); return; }
      c.pickLand('where', ids([c.land, ...adjacent(c, c.land)].filter(l => has(l, ['explorer']))), 'Choose a land where 1 more Explorer becomes Beasts.');
    },
    ...replaceExplorerWithBeasts(c => c.landOf('where')),
  ],
  sea_monsters: [c => {
    c.token(c.land, 'beasts');
    const n = beasts(c.land);
    if (!has(c.land, ANY)) return;
    c.fear(Math.min(8, 2 * n));
    if (!c.state.winner) c.damage(c.land.id, 3 * n + c.land.blight);
  }],
  tigers_hunting: [
    c => { c.fear(2); c.token(c.land, 'beasts'); c.gather(c.land.id, ['beasts'], 1, 'Gather up to 1 Beasts'); },
    c => c.damage(c.land.id, beasts(c.land)),
    c => c.push(c.land.id, ['beasts'], 2, 'Push up to 2 Beasts'),
    c => {
      if (!c.met) { c.end(); return; }
      c.pickLand('where', ids(adjacent(c, c.land).filter(l => !l.blight && has(l, ANY))), 'Choose an adjacent land without Blight for 1 Damage, +1 per Beasts there.');
    },
    c => { const land = c.landOf('where'); if (land) c.damage(land.id, 1 + beasts(land)); },
  ],
  unrelenting_growth: [
    c => c.pickLand('where', getLandsWithinRange(c.state, ids(presenceLands(c, c.target)), 1).filter(id => canHoldPresence(c.target, c.state.lands[id], true)), `${c.target.name}: choose a land within Range 1 of your Presence.`, undefined, c.target.id),
    placePresence('where'),
    placePresence('where'),
    c => {
      const land = c.landOf('where');
      if (!land) { c.end(); return; }
      c.token(land, 'wilds');
      if (!c.met) return;
      c.token(land, 'wilds');
      removeBlightFromLand(c.state, land.id);
      queuePending(c.state, { type: 'gain_power_deck', playerId: c.target.id });
    },
  ],
  volcanic_eruption: [
    c => {
      c.fear(6);
      if (c.state.winner) return;
      if (c.met) c.destroyAll(c.land, ANY); else c.damage(c.land.id, 20);
    },
    c => {
      if (!c.state.power?.dream) {
        destroyDahan(c.state, c.land);
        c.land.dahanDamage = 0;
        c.land.beasts = 0;
        c.log(`destroyed all Dahan and Beasts in ${c.land.id}.`);
      }
      addBlightToLand(c.state, c.land.id);
      if (!c.met) c.end(); else if (!c.state.winner) c.token(c.land, 'wilds');
    },
    c => {
      const land = adjacent(c, c.land)[c.num('at')];
      if (!land) { c.end(); return; }
      c.damage(land.id, 10);
    },
    c => {
      const land = adjacent(c, c.land)[c.num('at')];
      if (!c.state.power?.dream) {
        destroyDahan(c.state, land);
        land.dahanDamage = 0;
        land.beasts = 0;
      }
      if (!land.blight) addBlightToLand(c.state, land.id);
      c.data.at = c.num('at') + 1;
      c.jump(-1);
    },
  ],
  sweep_into_the_sea: SWEEP,
  manifest_incarnation: [
    c => c.fear(6 + c.land.invaders.filter(u => TC.includes(u.type)).length + (c.land.presence[c.p.playerId] ?? 0) + (c.met ? 3 : 0)),
    ...removeUnit(['city'], 'Choose a City to remove.'),
    ...removeUnit(['town'], 'Choose a Town to remove.'),
    ...removeUnit(['explorer'], 'Choose an Explorer to remove.'),
    c => ravageLand(c.state, c.land, c.met ? 6 : 0),
  ],
  smothering_infestation: [
    c => {
      c.token(c.land, 'disease');
      if (c.land.terrain !== 'jungle' && c.land.terrain !== 'wetlands') return;
      c.fear(2);
      if (!c.state.winner) c.damage(c.land.id, 3);
    },
    c => { if (c.met) dealDamageToEachInvader(c.state, c.land.id, 1); },
  ],
  twisted_flowers_murmur_ultimatums: [
    c => c.fear(4),
    ...addStrife(),
    c => { if (c.met) c.fear(3); },
    c => { if (c.state.terrorLevel < 2) c.jump(5); },
    ...removeUnit(ANY, 'Choose the first Invader to remove.'),
    ...removeUnit(ANY, 'Choose the second Invader to remove.'),
    c => { if (c.met) c.damage(c.land.id, 3); },
  ],
  unlock_the_gates_of_deepest_power: [
    c => {
      const options = drawCards(c, 'major', 2);
      if (!options.length) { c.end(); return; }
      queuePending(c.state, { type: 'gain_power_draft', playerId: c.target.id, deck: 'major', options, keepAll: true, effectKey: 'kept' });
    },
    c => {
      const card = ALL_POWERS[c.str('kept')];
      if (!c.met || !card) { c.end(); return; }
      const price = Math.ceil(cardValue(c.state, c.target, card.id) / 2);
      c.choose('play', `${c.target.name}: play ${card.name} now? It gains all its elemental thresholds.`, [
        opt('pay', `Pay ${price} Energy`, c.target.energy < price ? `You have ${c.target.energy} Energy.` : 'Half its cost, rounded up.', c.target.energy < price),
        opt('forget', 'Forget it at the end of the turn', 'Play it for free now.'),
        opt('none', 'Keep it in hand', 'Play it on a later turn.'),
      ], c.target.id);
    },
    c => {
      const id = c.str('kept');
      const { target } = c;
      const at = target.hand.indexOf(id);
      if (at < 0 || c.data.play === 'none') return;
      if (c.data.play === 'pay') target.energy -= Math.ceil(cardValue(c.state, target, id) / 2);
      else target.forgetAtEnd = [...(target.forgetAtEnd ?? []), id];
      target.hand.splice(at, 1);
      target.played.push(id);
      target.thresholdCards = [...(target.thresholdCards ?? []), id];
      c.log(`${target.name} played ${ALL_POWERS[id].name} with its thresholds met.`);
    },
  ],
};

// === Fear Cards ===

const tl = (c: Effect) => c.num('terror');

/** Removes the listed Invaders one by one from the land in `where`. */
const removeList = (lists: (c: Effect) => UnitType[][]): Step[] => [
  c => { c.data.nth = 0; if (!c.landOf('where')) c.jump(3); },
  c => {
    const types = lists(c)[c.num('nth')];
    if (!types) { c.jump(2); return; }
    c.pickUnit('gone', c.str('where'), types, `Choose an Invader to remove from ${c.str('where')}.`);
  },
  c => { const land = c.landOf('where')!; c.remove(c.unit('gone', land), land); c.data.nth = c.num('nth') + 1; c.jump(-1); },
];

/** Removes up to `budget` Health of Invaders from the land in `where`. */
const removeHealth: Step[] = [
  c => {
    const land = c.landOf('where');
    const open = land?.invaders.filter(u => invaderHealth(c.state, u) - u.damage <= c.num('budget')) ?? [];
    if (!land || !open.length) { c.jump(2); return; }
    const choices = distinctUnits(open).map(({ unit }) => opt(unit.id, `Remove ${describeUnit(c.state, unit)}`, `${invaderHealth(c.state, unit) - unit.damage} Health.`));
    c.choose('gone', `Remove up to ${c.num('budget')} Health of Invaders from ${land.id}.`, [...choices, opt('done', 'Remove nothing more', 'Finish.')], c.p.playerId, land.id);
  },
  c => {
    const land = c.landOf('where')!;
    const unit = c.unit('gone', land);
    if (!unit) return;
    c.data.budget = c.num('budget') - (invaderHealth(c.state, unit) - unit.damage);
    c.remove(unit, land);
    c.jump(-1);
  },
];

/** Each player adds 1 Strife in a land that fits. */
const strifePerPlayer = (fits: (c: Effect, land: LandState) => boolean, types: (c: Effect) => UnitType[] = () => ANY, different = false): Step[] => perPlayer([
  c => {
    const used = c.str('used').split(',');
    c.pickLand('where', ids(c.lands.filter(l => has(l, types(c)) && fits(c, l) && !(different && used.includes(l.id)))),
      `${asPlayer(c).name}: choose a land for 1 Strife.`);
  },
  c => {
    if (!c.landOf('where')) { c.data.strifeUnit = ''; return; }
    c.data.used = [c.str('used'), c.str('where')].filter(Boolean).join(',');
    c.pickUnit('strifeUnit', c.str('where'), types(c), 'Choose an Invader to receive 1 Strife.');
  },
  c => { const land = c.landOf('where'); if (land) c.strife(c.unit('strifeUnit', land), land.id); },
]);

const sapHealth: Step = c => {
  if (tl(c) < 2) return;
  c.state.strifeSapsHealth = true;
  c.log('Invaders have -1 Health per Strife this turn (minimum 1).');
  for (const land of c.lands) {
    for (const unit of [...land.invaders]) {
      if (unit.damage >= invaderHealth(c.state, unit)) destroyInvaderUnit(c.state, land.id, unit.id);
    }
  }
};

const nearBeasts = (c: Effect, land: LandState) => Boolean(beasts(land)) || adjacent(c, land).some(l => beasts(l));
const dangerous = (land: LandState) => Boolean(beasts(land) || land.disease || land.dahan >= 2);

const FEARS: Record<string, Step[]> = {
  demoralized: [c => { for (const land of c.lands) land.defend += tl(c); c.log(`Defend ${tl(c)} in all lands.`); }],
  plan_for_departure: [
    c => { const n = [0, 0, 2, 4][tl(c)]; if (n) for (const land of c.lands) if (land.isCoastal) land.defend += n; },
    ...perPlayer([
      c => {
        const types: MovableTokenType[] = tl(c) === 1 ? ['town'] : ['explorer', 'town'];
        c.pickLand('where', ids(c.lands.filter(l => l.isCoastal && hasMovableInAdjacent(c.state, l, types))),
          `${asPlayer(c).name}: you may Gather into a Coastal land. Choose the land.`, 'Gather nothing');
      },
      c => c.gather(c.str('where'), tl(c) === 1 ? ['town'] : ['explorer', 'town'], tl(c) === 3 ? 2 : 1, 'Gather into the Coastal land'),
    ]),
  ],
  tread_carefully: perPlayer([
    c => {
      const need = [0, 5, 3, 1][tl(c)];
      c.pickLand('where', ids(c.lands.filter(l => !l.skipRavage && (l.dahan > 0 || adjacent(c, l).reduce((sum, a) => sum + a.dahan, 0) >= need))),
        `${asPlayer(c).name}: you may choose a land where Invaders do not Ravage this turn.`, 'Choose no land');
    },
    c => { const land = c.landOf('where'); if (land) { land.skipRavage = true; c.log(`Invaders do not Ravage in ${land.id} this turn.`); } },
  ]),
  dahan_attack: perPlayer([
    c => {
      const used = c.str('used').split(',');
      const fits = (l: LandState) => tl(c) === 1 ? l.dahan > 0 && has(l, ['explorer'])
        : !used.includes(l.id) && (tl(c) === 2 ? l.dahan > 0 && has(l, ANY) : has(l, TC));
      c.pickLand('where', ids(c.lands.filter(fits)), `${asPlayer(c).name}: ${tl(c) === 1 ? 'remove 1 Explorer from a land with Dahan.' : tl(c) === 2 ? 'choose a land where each Dahan deals 1 Damage.' : 'choose a land with a Town or City. Gather 1 Dahan there, then each Dahan deals 2 Damage.'}`);
    },
    c => {
      c.data.used = [c.str('used'), c.str('where')].filter(Boolean).join(',');
      if (tl(c) === 3) c.gather(c.str('where'), ['dahan'], 1, 'Gather 1 Dahan', true);
      if (tl(c) === 1) c.pickUnit('gone', c.str('where'), ['explorer'], 'Choose an Explorer to remove.');
    },
    c => {
      const land = c.landOf('where');
      if (!land) return;
      if (tl(c) === 1) c.remove(c.unit('gone', land), land);
      else c.damage(land.id, land.dahan * (tl(c) - 1));
    },
  ]),
  flee_the_pestilent_land: perPlayer([
    c => {
      const inland: UnitType[] = tl(c) === 2 ? ['explorer'] : ET;
      const fits = (l: LandState) => (l.disease && has(l, tl(c) === 1 ? ET : ANY)) || (tl(c) > 1 && !l.isCoastal && has(l, inland));
      c.pickLand('where', ids(c.lands.filter(fits)), `${asPlayer(c).name}: choose a land to remove Invaders from.`);
    },
    c => { c.data.budget = tl(c) > 1 && c.landOf('where')?.disease ? (tl(c) === 2 ? 3 : 5) : 0; },
    ...removeList(c => tl(c) > 1 && c.landOf('where')?.disease ? [] : [tl(c) === 2 ? ['explorer'] : ET]),
    ...removeHealth,
  ]),
  quarantine: [c => {
    c.state.exploreSkipsCoastal = true;
    if (tl(c) === 2) c.state.diseaseHidesSource = true;
    if (tl(c) === 3) for (const land of c.lands) if (land.disease) land.skipInvaderActions = true;
  }],
  too_many_monsters: perPlayer([
    c => {
      const there: UnitType[] = ET;
      const near: UnitType[] = tl(c) === 2 ? ['explorer'] : ET;
      c.pickLand('where', ids(c.lands.filter(l => (beasts(l) && has(l, there)) || (tl(c) > 1 && nearBeasts(c, l) && has(l, near)))),
        `${asPlayer(c).name}: choose a land to remove Invaders from.`);
    },
    ...removeList(c => {
      const land = c.landOf('where')!;
      if (!beasts(land)) return [tl(c) === 2 ? ['explorer'] : ET];
      if (tl(c) === 1) return [ET];
      const pair: UnitType[][] = [['explorer'], ['town']];
      return tl(c) === 2 ? pair : [['explorer'], ['explorer'], ['town'], ['town']];
    }),
  ]),
  panicked_by_wild_beasts: [
    ...strifePerPlayer(nearBeasts),
    c => {
      for (const land of c.lands.filter(l => beasts(l))) {
        if (tl(c) === 2) { land.skipExplore = true; land.skipBuild = true; }
        if (tl(c) === 3) land.skipInvaderActions = true;
      }
    },
  ],
  depart_the_dangerous_land: perPlayer([
    c => c.pickLand('where', ids(c.lands.filter(l => dangerous(l) && has(l, tl(c) === 1 ? ['explorer'] : tl(c) === 2 ? ET : ANY))),
      `${asPlayer(c).name}: choose a land with Beasts, Disease or at least 2 Dahan.`),
    c => { c.data.budget = tl(c) === 3 ? 4 : 0; },
    ...removeList(c => tl(c) === 1 ? [['explorer']] : tl(c) === 2 ? [ET] : []),
    ...removeHealth,
  ]),
  unrest: [...strifePerPlayer(() => true, c => tl(c) < 3 ? ['town'] : ANY), sapHealth],
  panic: [...strifePerPlayer((c, l) => tl(c) === 3 || Boolean(beasts(l) || l.disease || l.dahan)), sapHealth],
  discord: [
    ...strifePerPlayer((_c, l) => l.invaders.length >= 2, () => ANY, true),
    c => {
      if (tl(c) !== 2) return;
      for (const land of c.lands) {
        for (const unit of [...land.invaders]) {
          if (!unit.strife) continue;
          hurtInvader(c.state, land.id, unit, unit.strife);
        }
      }
    },
    ...infight(c => tl(c) === 3 ? ids(c.lands) : []),
  ],
  dahan_threaten: [
    ...strifePerPlayer((_c, l) => l.dahan > 0),
    c => {
      if (tl(c) === 2) sapHealth(c);
      if (tl(c) !== 3) { c.end(); return; }
      c.data.fights = c.lands.filter(l => l.dahan > 0 && l.invaders.some(u => u.strife)).map(l => l.id).join(',');
    },
    c => {
      const [first, ...rest] = c.str('fights').split(',').filter(Boolean);
      if (!first) { c.end(); return; }
      c.data.fights = rest.join(',');
      c.damage(first, c.state.lands[first].dahan);
      c.jump(0);
    },
  ],
};

// === Blighted Island cards ===

const onBoard = (c: Effect) => c.lands.filter(land => land.boardId === c.data.board);

const BLIGHTS: Record<string, Step[]> = {
  back_against_the_wall: [c => { for (const player of c.state.players) player.extraPlays = (player.extraPlays ?? 0) + 1; }],
  promising_farmlands: perBoard([
    c => c.pickLand('where', ids(onBoard(c).filter(l => !l.isCoastal && !has(l, TC))), `Board ${c.str('board')}: choose an Inland land without a Town or City. It gains 1 of each.`),
    c => { const land = c.landOf('where'); if (land) { addInvader(c.state, land, 'town'); addInvader(c.state, land, 'city'); c.log(`added 1 Town and 1 City to ${land.id}.`); } },
  ]),
  disintegrating_ecosystem: perBoard([
    c => c.pickLand('where', ids(onBoard(c).filter(l => beasts(l))), `Board ${c.str('board')}: choose a land where 1 Beasts is destroyed.`),
    c => {
      const land = c.landOf('where');
      if (land) { land.beasts = beasts(land) - 1; c.log(`destroyed 1 Beasts in ${land.id}.`); }
      c.pickLand('where', ids(onBoard(c).filter(l => has(l, TC))), `Board ${c.str('board')}: choose a land with a Town or City for 1 Blight.`);
    },
    c => { if (c.landOf('where')) addBlightToLand(c.state, c.str('where')); },
  ]),
  aid_from_lesser_spirits: [
    c => { c.data.aid = drawCards(c, 'minor', c.state.players.length + 1).join(','); },
    ...perPlayer([
      c => c.choose('gift', `${asPlayer(c).name}: choose a Minor Power. You may use it every turn.`, c.str('aid').split(',').filter(Boolean).map(id => {
        const card = ALL_POWERS[id];
        return opt(id, card.name, `${card.speed === 'fast' ? 'Fast' : 'Slow'} · ${card.target.targetDescription} · ${card.description}`);
      })),
      c => {
        const player = asPlayer(c);
        const id = c.str('gift');
        if (!id) return;
        player.aidCard = id;
        player.played.push(id);
        c.data.aid = c.str('aid').split(',').filter(x => x !== id).join(',');
        c.log(`${player.name} received ${ALL_POWERS[id].name}.`);
      },
    ]),
    c => { c.state.minorDiscard.push(...c.str('aid').split(',').filter(Boolean)); },
  ],
  tipping_point: perPlayer([1, 2, 3].map(() => destroyOnePresence(asPlayer))),
  erosion_of_will: [
    c => c.fear(2 * c.state.players.length),
    ...perPlayer([
      c => { const player = asPlayer(c); player.energy = Math.max(0, player.energy - 1); },
      destroyOnePresence(asPlayer),
    ]),
  ],
  a_pall_upon_the_land: perBoard([
    c => c.pickLand('where', ids(onBoard(c).filter(l => Object.values(l.presence).some(n => n > 0))), `Board ${c.str('board')}: choose a land where 1 Presence is destroyed.`),
    c => {
      const land = c.landOf('where');
      const owners = land ? c.state.players.filter(p => (land.presence[p.id] ?? 0) > 0) : [];
      if (owners.length <= 1) c.data.owner = owners[0]?.id ?? '';
      else c.choose('owner', `Whose Presence in ${land!.id} is destroyed?`, owners.map(p => opt(p.id, p.name, SPIRITS[p.spiritId].name)));
    },
    c => {
      const land = c.landOf('where');
      const owner = c.str('owner');
      if (land && owner) {
        removePresence(land, owner);
        c.log(`destroyed 1 Presence in ${land.id}.`);
        checkVictoryDefeat(c.state);
        if (getPresenceCountForPlayer(c.state, owner) <= 0) return;
      }
      c.pickLand('where', ids(onBoard(c).filter(l => has(l, ['town']))), `Board ${c.str('board')}: choose a land where 1 Town is removed.`);
    },
    c => c.pickUnit('gone', c.landOf('where') ? c.str('where') : '', ['town'], 'Choose a Town to remove.'),
    c => { const land = c.landOf('where'); if (land) c.remove(c.unit('gone', land), land); },
  ]),
};

const SCRIPTS: Record<string, Step[]> = {
  turned_ravage: splitDamage,
  // The rest of the earned Fear Cards, once the current one is done.
  fear_continue: [c => { resolveNextFearCard(c.state, c.str('ids').split(',').filter(Boolean)); }],
};
for (const [id, steps] of Object.entries(POWERS)) SCRIPTS[`power:${id}`] = steps;
for (const [id, steps] of Object.entries(FEARS)) SCRIPTS[`fear:${id}`] = steps;
for (const [id, steps] of Object.entries(BLIGHTS)) SCRIPTS[`blight:${id}`] = steps;

/** Adds scripts written elsewhere. Keys are full script names, such as `power:tidal_boon`. */
export function addScripts(scripts: Record<string, Step[]>): void {
  Object.assign(SCRIPTS, scripts);
}

// A waiting step is saved as a script name and a step number. When a script's steps
// change, its old steps stay here, so games saved partway through still finish the old way.
// Steps queued from now on carry `v: 2` and always run the current script.
const LEGACY: Record<string, Step[]> = {};

/** Keeps the steps a script had before it changed, for games saved in the middle of it. */
export function keepLegacyScript(name: string, steps: Step[]): void {
  LEGACY[name] = steps;
}

export function scriptSteps(head: EffectStep): Step[] | undefined {
  return (head.data.v ? undefined : LEGACY[head.script]) ?? SCRIPTS[head.script];
}

export function hasPowerScript(powerId: string): boolean {
  return `power:${powerId}` in SCRIPTS;
}

export function hasFearScript(cardId: string): boolean {
  return `fear:${cardId}` in SCRIPTS;
}

export function queuePowerScript(state: GameState, caster: PlayerState, cardId: string, at: { landId?: string; targetPlayerId?: string }, name = ALL_POWERS[cardId].name, extra: EffectStep['data'] = {}): void {
  queuePending(state, {
    type: 'effect_step', playerId: caster.id, script: `power:${cardId}`, step: 0, ...at,
    data: { card: cardId, name, met: powerThresholdMet(caster, cardId), v: 2, ...extra },
  });
}

export function queueFearScript(state: GameState, cardId: string, name: string): void {
  queuePending(state, {
    type: 'effect_step', playerId: state.players[0].id, script: `fear:${cardId}`, step: 0,
    data: { name, terror: state.terrorLevel, v: 2 },
  });
}

export function queueFearContinue(state: GameState, fearIds: string[]): void {
  if (!fearIds.length) return;
  queuePending(state, {
    type: 'effect_step', playerId: state.players[0].id, script: 'fear_continue', step: 0, data: { ids: fearIds.join(',') },
  });
}

/** Stores a player's answer for the effect step that is waiting for it. */
export function answerEffect(state: GameState, key: string | undefined, value: string): void {
  if (!key) return;
  const waiting = state.pendingQueue.find(p => p.type === 'effect_step');
  if (waiting?.type === 'effect_step') waiting.data[key] = value;
}

/** Runs waiting effect steps until a player has to answer something. */
export function settleEffects(state: GameState, onFinishExplore?: (state: GameState) => void): GameState {
  for (let guard = 0; guard < 2000; guard++) {
    if (state.winner) {
      state.pendingQueue = state.pendingQueue.filter(p => p.type !== 'effect_step');
      return state;
    }
    if (state.pending || !state.pendingQueue.length) return state;
    const head = state.pendingQueue.shift()!;
    if (head.type !== 'effect_step') {
      state.pending = head;
      return state;
    }
    if (head.script === 'finish_explore') {
      onFinishExplore?.(state);
      continue;
    }
    const steps = scriptSteps(head);
    if (!steps) continue;
    if (head.script.startsWith('blight:')) head.data.name ??= BLIGHT_CARDS[head.script.slice(7)]?.name ?? 'Blighted Island';
    const rest = state.pendingQueue.splice(0);
    const effect = new Effect(state, head);
    steps[head.step](effect);
    if (effect.next < steps.length) state.pendingQueue.push({ ...head, step: effect.next });
    state.pendingQueue.push(...rest);
  }
  throw new Error('An effect did not finish.');
}
