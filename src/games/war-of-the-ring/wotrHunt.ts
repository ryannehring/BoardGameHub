import { nextStateRandom, shuffleArray } from '../../hub/random';
import { COMPANIONS, REGION_BY_ID } from './mapData';
import {
  TABLE, activateNation, addLog, advanceActionTurn, checkRingVictoryOrDefeat, cloneWotr, count, did, discardFromTable, fall, onTable, placeName,
  randInt, readyDie, rollD6, rollDice, setDown, storyOf, tellStory,
} from './wotrCore';
import type { CompanionId, HuntRecord, HuntShare, PendingHuntDamage, WotrState } from './types';

/* The Fellowship on its way, and the Eye that searches for it. */

const shuffle = <T>(state: WotrState, list: readonly T[]): T[] => shuffleArray(list, () => nextStateRandom(state));

// ---- Where they can be ----

export interface Way {
  steps: number;
  /** Strongholds of the Shadow on the way. Each one costs a tile if the Fellowship was found. */
  strongholds: string[];
  path: string[];
}

const isShadowStronghold = (state: WotrState, id: string) => REGION_BY_ID[id]?.settlement === 'stronghold' && state.regions[id]?.control === 'shadow';
/** A city or stronghold of the Free Peoples that is still theirs. */
export const isHaven = (state: WotrState, id: string): boolean => {
  const def = REGION_BY_ID[id]!;
  return (def.settlement === 'city' || def.settlement === 'stronghold') && def.nativeSide === 'fp' && state.regions[id]!.control === 'fp';
};
export const isGate = (id: string): boolean => id === 'morannon' || id === 'minas_morgul';

/** Every place within so many steps, on the way that passes the fewest strongholds of the Shadow. */
export function fellowshipWays(state: WotrState, steps: number): Record<string, Way> {
  const start = state.fellowship.regionId;
  const ways: Record<string, Way> = {};
  const seen = new Set<string>();
  let layer: { at: string; path: string[]; strongholds: string[] }[] = [{ at: start, path: [start], strongholds: isShadowStronghold(state, start) ? [start] : [] }];
  for (let step = 0; step <= steps; step++) {
    const next: typeof layer = [];
    for (const { at, path, strongholds } of layer) {
      const key = `${at} ${strongholds.length}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (!ways[at] || strongholds.length < ways[at].strongholds.length) ways[at] = { steps: step, strongholds, path };
      if (strongholds.length > 3) continue;
      for (const to of REGION_BY_ID[at]!.neighbors) {
        if (!path.includes(to)) next.push({ at: to, path: [...path, to], strongholds: isShadowStronghold(state, to) ? [...strongholds, to] : strongholds });
      }
    }
    layer = next;
  }
  return ways;
}

/** The same without the ways: how many steps each place is away. */
export const getReachableRegionsForFellowship = (state: WotrState, maxSteps: number): Record<string, number> =>
  Object.fromEntries(Object.entries(fellowshipWays(state, maxSteps)).map(([id, way]) => [id, way.steps]));

/** Where the Fellowship may have been when it was found: not in a city or stronghold of its own. */
export function foundPlaces(state: WotrState): Record<string, Way> {
  return Object.fromEntries(Object.entries(fellowshipWays(state, state.fellowship.progress)).filter(([id]) => !isHaven(state, id)));
}

function putFellowship(state: WotrState, regionId: string): void {
  state.fellowship.regionId = regionId;
  state.fellowship.progress = 0;
  for (const c of state.fellowship.companions) state.companions[c].regionId = regionId;
}

// ---- The Fellowship phase ----

export function getEligibleGuides(state: WotrState): CompanionId[] {
  const { companions } = state.fellowship;
  if (companions.length === 0) return ['gollum'];
  const best = Math.max(...companions.map((c) => COMPANIONS[c].level));
  return companions.filter((c) => COMPANIONS[c].level === best);
}

export function changeFellowshipGuide(state: WotrState, guideId: CompanionId): WotrState {
  if (state.phase !== 'fellowship_phase' || state.fellowship.guideId === guideId || !getEligibleGuides(state).includes(guideId)) return state;
  const next = cloneWotr(state);
  next.fellowship.guideId = guideId;
  did(next, 'fp', 'fellowship', `${COMPANIONS[guideId].name} guides the Fellowship now.`, { who: guideId });
  return next;
}

/** Whether the Fellowship may show where it is: hidden, not in Mordor, once in a round. */
export const canDeclare = (state: WotrState): boolean =>
  state.phase === 'fellowship_phase' && state.fellowship.mordorStep === null && !state.fellowship.revealed && state.fellowship.declaredIn !== state.round;

/** Whoever stays in a shelter can rest there in every round. */
export const canRestAgain = (state: WotrState): boolean =>
  canDeclare(state) && state.fellowship.progress === 0 && state.fellowship.corruption > 0 && isHaven(state, state.fellowship.regionId);

/** The Fellowship shows where it is. In a city or stronghold of the Free Peoples that heals and wakes up the nation. */
export function declareFellowship(state: WotrState, targetRegionId: string): WotrState {
  if (!canDeclare(state)) return state;
  const way = fellowshipWays(state, state.fellowship.progress)[targetRegionId];
  if (!way) return state;
  const next = cloneWotr(state);
  const f = next.fellowship;
  putFellowship(next, targetRegionId);
  f.declaredIn = next.round;
  const heals = isHaven(next, targetRegionId) && f.corruption > 0;
  if (heals) f.corruption -= 1;
  did(next, 'fp', 'fellowship', `The Fellowship shows itself in ${placeName(targetRegionId)}.${heals ? ` It rests there: 1 Corruption less, now ${f.corruption}.` : ''}`, { at: [targetRegionId] });
  if (isHaven(next, targetRegionId)) {
    activateNation(next, REGION_BY_ID[targetRegionId]!.nation!, 'declared', targetRegionId);
    discardFromTable(next, 'shadow', TABLE.sorrow, 'Worn with Sorrow and Toil leaves the table: the Fellowship has found shelter.');
    discardFromTable(next, 'shadow', TABLE.crebain, 'Flocks of Crebain leaves the table: the Fellowship has found shelter.');
  }
  discardFromTable(next, 'fp', TABLE.lastBattle, 'The Last Battle leaves the table: the Fellowship has shown itself.');
  if (way.path.includes('moria') && onTable(next, 'shadow', TABLE.balrog)) askBalrog(next);
  return next;
}

/** At the gates of Mordor, now or after showing itself there. */
export function gateInReach(state: WotrState): 'minas_morgul' | 'morannon' | null {
  const { fellowship: f } = state;
  if (f.mordorStep !== null) return null;
  if (isGate(f.regionId)) return f.regionId as 'morannon';
  if (!canDeclare(state)) return null;
  const ways = fellowshipWays(state, f.progress);
  return ways.minas_morgul ? 'minas_morgul' : ways.morannon ? 'morannon' : null;
}

export function enterMordor(state: WotrState): WotrState {
  const gate = state.phase === 'fellowship_phase' ? gateInReach(state) : null;
  if (!gate) return state;
  const next = cloneWotr(state);
  const f = next.fellowship;
  putFellowship(next, gate);
  f.declaredIn = next.round;
  f.mordorStep = 0;
  const comesBack = (t: { damage: unknown; side: string }) => t.damage === 'eye' && t.side === 'standard';
  const special = next.huntAside ?? [];
  next.huntPool = shuffle(next, [...next.huntPool, ...next.huntRemoved.filter(comesBack), ...special]);
  next.huntRemoved = next.huntRemoved.filter((t) => !comesBack(t));
  next.huntAside = [];
  did(next, 'fp', 'fellowship', `The Fellowship enters Mordor through ${placeName(gate)}. Five steps to Mount Doom.${special.length ? ` ${count(special.length, 'special tile')} from cards ${special.length === 1 ? 'joins' : 'join'} the hunt.` : ''}`, { at: [gate] });
  discardFromTable(next, 'fp', TABLE.lastBattle, 'The Last Battle leaves the table: the Fellowship has shown itself.');
  return next;
}

export function endFellowshipPhase(state: WotrState): WotrState {
  if (state.phase !== 'fellowship_phase') return state;
  const next = cloneWotr(state);
  next.phase = 'hunt_allocation';
  next.activeSide = 'shadow';
  return next;
}

// ---- A step of the Fellowship, and the search ----

export const getShadowEyesInHuntBox = (state: WotrState): number => state.dice.filter((d) => d.side === 'shadow' && d.inHuntBox).length;

/** What the next step of the Fellowship risks. In Mordor a tile is always drawn. */
export function searchOdds(state: WotrState): { dice: number; target: number; retries: number; chance: number } {
  const f = state.fellowship;
  if (f.mordorStep !== null) return { dice: 0, target: 0, retries: 0, chance: 1 };
  const dice = Math.min(5, getShadowEyesInHuntBox(state));
  const target = Math.max(2, 6 - f.fpDiceInHuntBox);
  const retries = Math.min(dice, searchRetries(state));
  return { dice, target, retries, chance: 1 - Math.pow((target - 1) / 6, dice + retries) };
}

/** One more try for each: a stronghold of the Shadow, a Shadow army, a Nazgûl where the Fellowship was last seen. */
function searchRetries(state: WotrState): number {
  const id = state.fellowship.regionId;
  const reg = state.regions[id]!;
  const shadow = [reg.army, reg.besiegedArmy].filter((a) => a?.side === 'shadow');
  const nazgul = reg.loneNazgul > 0 || reg.loneMinions.includes('witch_king') || shadow.some((a) => a!.nazgul > 0 || a!.minions.includes('witch_king'));
  return Number(isShadowStronghold(state, id)) + Number(shadow.length > 0) + Number(nazgul);
}

export function actionMoveFellowship(state: WotrState, dieId: string): WotrState {
  if (state.activeSide !== 'fp' || state.fellowship.revealed || !readyDie(state, dieId, (face) => face === 'character' || face === 'will_of_the_west')) return state;
  const next = cloneWotr(state);
  const { fellowship: f } = next;
  const die = next.dice.find((d) => d.id === dieId)!;
  const earlier = f.fpDiceInHuntBox;
  die.used = true;
  // The Last Battle keeps the Eye busy: this die does not make the next search easier.
  if (!onTable(next, 'fp', TABLE.lastBattle)) {
    die.inHuntBox = true;
    f.fpDiceInHuntBox += 1;
    f.movedThisRound = true;
  }
  stepFellowship(next, earlier);
  return next;
}

/** One step of the Fellowship and the search for it. `earlier`: dice that moved it before in this round. */
export function stepFellowship(state: WotrState, earlier: number): void {
  const f = state.fellowship;
  f.triedIn = state.round;
  const eyes = getShadowEyesInHuntBox(state);
  if (f.mordorStep !== null) {
    addLog(state, 'fp', 'fellowship', '{fp} [move|moves] the Fellowship in Mordor. A Hunt tile is drawn.');
    // In Mordor an Eye is worth as much as there were dice in the box.
    return drawTile(state, { why: 'mordor', hits: eyes + earlier });
  }
  f.progress += 1;
  if (eyes === 0) {
    did(state, 'fp', 'fellowship', '{fp} [move|moves] the Fellowship one step. Nobody searches for it.');
    return advanceActionTurn(state);
  }
  addLog(state, 'fp', 'fellowship', `{fp} [move|moves] the Fellowship one step: ${count(f.progress, 'step')} since it was last seen.`);
  if (onTable(state, 'shadow', TABLE.crebain)) {
    state.pendingChoice = {
      side: 'shadow', cardId: TABLE.crebain, memo: { earlier }, text: 'The Fellowship moves. Send the Flocks of Crebain? Then each die of this search counts 1 more.',
      options: [{ id: 'use', label: 'Send them', note: 'The card is used up.' }, { id: 'keep', label: 'Keep them for later' }],
    };
    return;
  }
  rollSearch(state, { earlier, why: 'move' });
}

/** The dice in the Hunt Box search. A 6 finds the Fellowship, and it gets easier with each step in the same round. */
export function rollSearch(state: WotrState, { earlier, why, cardId, help = 0 }: { earlier: number; why: 'move' | 'card'; cardId?: string; help?: number }): void {
  const n = Math.min(5, getShadowEyesInHuntBox(state));
  const target = Math.max(2, 6 - earlier - help);
  const dice = rollDice(state, n);
  const missed = dice.filter((d) => d < target).length;
  const rerolls = rollDice(state, Math.min(missed, searchRetries(state)));
  const hits = [...dice, ...rerolls].filter((d) => d >= target).length;
  if (hits > 0) return drawTile(state, { why, cardId, hits, dice, rerolls, target });
  tellStory(state, { kind: 'hunt', hunt: { why, cardId, dice, rerolls, target, hits, tile: null, damage: 0, borne: [], over: true } });
  addLog(state, 'shadow', 'hunt', `${count(n, 'die searches', 'dice search')} for the Fellowship and ${n === 1 ? 'finds' : 'find'} nothing.`);
  endHunt(state);
}

interface Draw {
  why: HuntRecord['why'];
  cardId?: string;
  /** What an Eye is worth. A card or a stronghold draws a tile without a search: then it is worth nothing. */
  hits: number;
  dice?: number[];
  rerolls?: number[];
  target?: number;
  /** What the card says about the damage. */
  rule?: Pick<PendingHuntDamage, 'ringOnly' | 'companionFirst'>;
}

/** One tile is drawn, unless the Wizard’s Staff stops it. */
export function drawTile(state: WotrState, draw: Draw): void {
  const { why, cardId, hits, dice = [], rerolls = [], target = 6, rule } = draw;
  tellStory(state, { kind: 'hunt', hunt: { why, cardId, dice, rerolls, target, hits, tile: null, damage: 0, borne: [], over: false } });
  if (dice.length > 0) addLog(state, 'shadow', 'hunt', `${count(dice.length, 'die searches', 'dice search')} for the Fellowship: ${count(hits, 'hit')}.`);
  if (onTable(state, 'fp', TABLE.staff)) {
    state.pendingTile = { hits, fromMordor: why === 'mordor', why, cardId, ...rule };
    state.phase = 'hunt_damage';
    return;
  }
  turnTile(state, { why, cardId, hits, rule });
}

/** What every screen tells about this search. A match from before there were records gets one here. */
function huntNow(state: WotrState): HuntRecord {
  const told = storyOf(state, 'hunt')?.hunt;
  if (told && !told.over) return told;
  const pending = state.pendingHunt;
  const hunt: HuntRecord = {
    why: pending?.fromMordor ? 'mordor' : 'move', dice: [], rerolls: [], target: 6, hits: 0, tile: pending?.tile ?? null, damage: pending?.totalDamage ?? 0, borne: [], over: false,
  };
  tellStory(state, { kind: 'hunt', hunt });
  return hunt;
}

/** The Free Peoples say whether Gandalf raises his staff before the tile is drawn. */
export function useStaff(state: WotrState, use: boolean): WotrState {
  if (state.phase !== 'hunt_damage' || !state.pendingTile) return state;
  const next = cloneWotr(state);
  const { hits, why, cardId, ringOnly, companionFirst } = next.pendingTile!;
  next.pendingTile = null;
  if (!use) {
    turnTile(next, { why, cardId, hits, rule: { ringOnly, companionFirst } });
    return next;
  }
  discardFromTable(next, 'fp', TABLE.staff);
  addLog(next, 'fp', 'hunt', 'Gandalf raises his staff: no Hunt tile is drawn.');
  const hunt = huntNow(next);
  hunt.borne.push({ by: 'card', cardId: TABLE.staff, takes: 0 });
  hunt.over = true;
  if (why === 'mordor') next.fellowship.mordorStep! += 1;
  endHunt(next);
  return next;
}

function turnTile(state: WotrState, { why, cardId, hits, rule }: Pick<Draw, 'why' | 'cardId' | 'hits' | 'rule'>): void {
  const f = state.fellowship;
  if (state.huntPool.length === 0) {
    state.huntPool = shuffle(state, state.huntRemoved.filter((t) => t.side === 'standard'));
    state.huntRemoved = state.huntRemoved.filter((t) => t.side !== 'standard');
  }
  const tile = state.huntPool.shift();
  if (!tile) return endHunt(state);
  state.huntRemoved.push(tile);
  const hunt = huntNow(state);
  hunt.tile = tile;
  if (tile.damage === 'shelob') hunt.tileRoll = rollD6(state);
  const worth = tile.damage === 'eye' ? hits : tile.damage === 'shelob' ? hunt.tileRoll! : tile.damage;
  const nothing = why === 'card' && hits === 0 && (tile.damage === 'eye' || tile.side === 'fp_special');
  hunt.damage = nothing ? 0 : Math.max(0, worth);
  if (!nothing && worth < 0) {
    hunt.healed = Math.min(f.corruption, -worth);
    f.corruption -= hunt.healed;
  }
  const gollum = f.guideId === 'gollum' && tile.side === 'standard' && typeof tile.damage === 'number';
  const sheltered = state.dice.length === 0 && isHaven(state, f.regionId);
  const pending: PendingHuntDamage = {
    tile, totalDamage: hunt.damage, remainingDamage: hunt.damage, willReveal: tile.reveal && !gollum && !nothing && !f.revealed && !sheltered,
    willStop: tile.stop, fromMordor: why === 'mordor', hits, ...rule,
  };
  addLog(state, 'shadow', 'hunt', nothing ? 'The Hunt tile does nothing.'
    : hunt.healed ? `A Hunt tile helps the Fellowship: ${hunt.healed} Corruption less.`
    : `A Hunt tile is drawn: ${count(hunt.damage, 'damage', 'damage')}${pending.willReveal ? ', and the Fellowship is found' : ''}.`);
  state.pendingHunt = pending;
  const mail = onTable(state, 'fp', TABLE.mithrilCoat) && !rule?.ringOnly;
  if (hunt.damage > 0 || (mail && !nothing && (pending.willReveal || pending.willStop))) state.phase = 'hunt_damage';
  else closeHunt(state);
}

// ---- Who bears it ----

export type HuntChoiceId = 'ring' | 'guide' | 'random_companion' | 'hobbit' | 'gollum_reveal' | `card:${string}`;

export interface HuntChoice {
  id: HuntChoiceId;
  companionId?: CompanionId;
  cardId?: string;
  /** How much of the damage this takes away. Null: it depends on who is drawn. */
  takes: number | null;
}

/** What the Free Peoples can do about the tile that lies there. */
export function huntChoices(state: WotrState): HuntChoice[] {
  const hunt = state.pendingHunt;
  if (state.phase !== 'hunt_damage' || !hunt) return [];
  const { fellowship: f } = state;
  const left = hunt.remainingDamage;
  const choices: HuntChoice[] = [];
  const guide = COMPANIONS[f.guideId];
  const forced = left > 0 && Boolean(hunt.companionFirst && !hunt.companionTaken && f.companions.length > 0);
  if (left > 0 && !hunt.ringOnly) {
    if (!forced) {
      if (f.guideId === 'meriadoc' || f.guideId === 'peregrin') choices.push({ id: 'hobbit', companionId: f.guideId, takes: 1 });
      if (f.guideId === 'gollum' && !hunt.willReveal && !f.revealed) choices.push({ id: 'gollum_reveal', companionId: 'gollum', takes: 1 });
      if (!hunt.cardUsed) {
        for (const cardId of [TABLE.axeAndBow, TABLE.hornOfGondor]) {
          if (onTable(state, 'fp', cardId)) choices.push({ id: `card:${cardId}`, cardId, takes: 1 });
        }
      }
    }
    if (!hunt.companionTaken && f.companions.length > 0) {
      if (!forced) choices.push({ id: 'guide', companionId: f.guideId, takes: guide.level });
      if (f.companions.length > 1 || forced) choices.push({ id: 'random_companion', takes: null });
    }
  }
  if (!hunt.cardUsed && !hunt.ringOnly && !hunt.companionTaken && onTable(state, 'fp', TABLE.mithrilCoat)) {
    choices.push({ id: `card:${TABLE.mithrilCoat}`, cardId: TABLE.mithrilCoat, takes: 0 });
  }
  if (!forced) choices.push({ id: 'ring', takes: left });
  return choices;
}

/** A companion gives himself up. Merry and Pippin are only separated, as long as it is not in Mordor. */
function loseCompanion(state: WotrState, who: CompanionId): boolean {
  const f = state.fellowship;
  f.companions = f.companions.filter((c) => c !== who);
  const survives = (who === 'meriadoc' || who === 'peregrin') && f.mordorStep === null;
  if (survives) setDown(state, who, f.regionId);
  else fall(state, who);
  chooseGuide(state);
  return survives;
}

/** After somebody has left the Fellowship: the strongest one guides it, and Gollum if nobody is left. */
export function chooseGuide(state: WotrState): void {
  const f = state.fellowship;
  if (f.companions.includes(f.guideId)) return;
  f.guideId = getEligibleGuides(state)[0]!;
  if (f.guideId === 'gollum') {
    state.companions.gollum.status = 'in_fellowship';
    addLog(state, 'fp', 'fellowship', 'Frodo and Sam are alone. Gollum guides them now.');
  }
}

export function resolveHuntDamageChoice(state: WotrState, id: HuntChoiceId): WotrState {
  const choice = huntChoices(state).find((c) => c.id === id);
  if (!choice || state.pendingChoice) return state;
  const next = cloneWotr(state);
  const f = next.fellowship;
  const pending = next.pendingHunt!;
  const hunt = huntNow(next);
  const bear = (share: HuntShare) => {
    pending.remainingDamage -= share.takes;
    hunt.borne.push(share);
  };

  if (choice.id === 'ring') {
    const takes = pending.remainingDamage;
    f.corruption += takes;
    bear({ by: 'ring', takes });
    if (takes > 0) addLog(next, 'shadow', 'hunt', `The Ring-bearers take ${takes} Corruption: ${f.corruption} of 12.`);
    closeHunt(next);
    return next;
  }
  if (choice.id === `card:${TABLE.mithrilCoat}`) {
    discardFromTable(next, 'fp', TABLE.mithrilCoat);
    addLog(next, 'fp', 'hunt', 'The Mithril Coat turns the blow: another Hunt tile is drawn instead.');
    const old = pending.tile;
    const { why, cardId } = hunt;
    hunt.borne.push({ by: 'card', cardId: TABLE.mithrilCoat, takes: 0 });
    // The new tile is drawn before the first one goes back.
    next.huntRemoved = next.huntRemoved.filter((t) => t.id !== old.id);
    turnTile(next, { why, cardId, hits: pending.hits ?? 0, rule: { companionFirst: pending.companionFirst } });
    if (next.pendingHunt) next.pendingHunt.cardUsed = true;
    next.huntPool = shuffle(next, [...next.huntPool, old]);
    return next;
  }
  if (choice.cardId) {
    discardFromTable(next, 'fp', choice.cardId);
    pending.cardUsed = true;
    bear({ by: 'card', cardId: choice.cardId, takes: 1 });
    addLog(next, 'fp', 'hunt', `${choice.cardId === TABLE.axeAndBow ? 'Axe and Bow' : 'The Horn of Gondor'} takes 1 damage away.`);
  } else if (choice.id === 'gollum_reveal') {
    pending.willReveal = true;
    bear({ by: 'gollum', companionId: 'gollum', takes: 1 });
    addLog(next, 'fp', 'hunt', 'Gollum shows the way to the Eye: 1 damage less, but the Fellowship is found.');
  } else {
    const who = choice.companionId ?? f.companions[randInt(next, 0, f.companions.length - 1)]!;
    const { name, level } = COMPANIONS[who];
    const takes = Math.min(pending.remainingDamage, choice.id === 'hobbit' ? 1 : level);
    const survives = loseCompanion(next, who);
    if (choice.id !== 'hobbit') pending.companionTaken = true;
    bear({ by: choice.id === 'hobbit' ? 'hobbit' : choice.id === 'guide' ? 'guide' : 'random', companionId: who, survives, takes });
    addLog(next, 'fp', 'hunt', survives
      ? `${name} leads the hunters away and leaves the Fellowship: ${takes} damage less.`
      : `${name} gives himself up for the Ring-bearers: ${takes} damage less.`);
    if (choice.id !== 'hobbit' && askSorrow(next)) return next;
  }
  if (pending.remainingDamage <= 0) closeHunt(next);
  return next;
}

/** The tile is dealt with. */
function closeHunt(state: WotrState): void {
  const pending = state.pendingHunt!;
  const f = state.fellowship;
  const hunt = huntNow(state);
  state.pendingHunt = null;
  hunt.over = true;
  if (pending.fromMordor && !pending.willStop) f.mordorStep! += 1;
  if (checkRingVictoryOrDefeat(state)) return;
  if (pending.willReveal && !f.revealed) {
    hunt.revealed = true;
    reveal(state);
  } else endHunt(state);
}

/** The Shadow has found the Fellowship. Outside of Mordor it has to say at once where it was. */
export function reveal(state: WotrState): void {
  const f = state.fellowship;
  f.revealed = true;
  addLog(state, 'shadow', 'hunt', 'The Fellowship is found. It has to hide before it can move on.');
  discardFromTable(state, 'fp', TABLE.lastBattle, 'The Last Battle leaves the table: the Fellowship was found.');
  if (f.mordorStep !== null) return endHunt(state);
  const places = Object.keys(foundPlaces(state));
  if (f.progress > 0 && places.length > 1) {
    state.phase = 'fellowship_found';
    return;
  }
  standFound(state, f.progress > 0 && places[0] ? places[0] : f.regionId);
}

export function placeFoundFellowship(state: WotrState, regionId: string): WotrState {
  if (state.phase !== 'fellowship_found' || !foundPlaces(state)[regionId]) return state;
  const next = cloneWotr(state);
  standFound(next, regionId);
  return next;
}

function standFound(state: WotrState, regionId: string): void {
  const way = fellowshipWays(state, state.fellowship.progress)[regionId] ?? { path: [regionId], strongholds: [] };
  putFellowship(state, regionId);
  const last = storyOf(state, 'hunt')?.hunt;
  if (last?.revealed && !last.foundIn) last.foundIn = regionId;
  did(state, 'fp', 'fellowship', `The Fellowship was found in ${placeName(regionId)}.`, { at: [regionId] });
  state.phase = 'action_resolution';
  // The garrison of every stronghold on the way has seen something.
  state.huntQueue = [...(state.huntQueue ?? []), ...way.strongholds.map(() => ({ why: 'stronghold' as const }))];
  if (way.path.includes('moria') && onTable(state, 'shadow', TABLE.balrog)) askBalrog(state);
  else endHunt(state);
}

function askBalrog(state: WotrState): void {
  state.pendingChoice = {
    side: 'shadow', cardId: TABLE.balrog, text: 'The way of the Fellowship leads through Moria. Wake the Balrog? Then one more Hunt tile is drawn.',
    options: [{ id: 'use', label: 'Wake the Balrog', note: 'The card is used up.' }, { id: 'keep', label: 'Let it sleep' }],
  };
}

/** Worn with Sorrow and Toil: whoever loses a companion may lose a card as well. */
function askSorrow(state: WotrState): boolean {
  if (!onTable(state, 'shadow', TABLE.sorrow)) return false;
  const { hand, tableCards } = state.players.fp;
  const inHand = hand.some((id) => id.startsWith('fp_character'));
  const table = tableCards.filter((id) => id.startsWith('fp_character'));
  if (!inHand && table.length === 0) return false;
  state.pendingChoice = {
    side: 'shadow', cardId: TABLE.sorrow, text: 'A companion is lost. Which Character card do the Free Peoples lose with him?',
    options: [
      ...(inHand ? [{ id: 'hand', label: 'One out of the hand', note: 'It is drawn by chance.' }] : []),
      ...table.map((id) => ({ id, label: 'This one from the table' })),
      { id: 'none', label: 'No card' },
    ],
  };
  return true;
}

/** Answers of the Shadow in the middle of a search. */
export function answerHuntChoice(state: WotrState, cardId: string, answer: string, memo: Record<string, string | number>): void {
  if (cardId === TABLE.crebain) {
    if (answer === 'use') discardFromTable(state, 'shadow', TABLE.crebain, 'The Flocks of Crebain help to search: each die counts 1 more.');
    rollSearch(state, { earlier: Number(memo.earlier), why: 'move', help: answer === 'use' ? 1 : 0 });
  } else if (cardId === TABLE.balrog) {
    if (answer === 'use') {
      discardFromTable(state, 'shadow', TABLE.balrog, 'The Balrog of Moria wakes up: one more Hunt tile.');
      state.huntQueue = [{ why: 'card', cardId: TABLE.balrog }, ...(state.huntQueue ?? [])];
    }
    endHunt(state);
  } else if (cardId === TABLE.sorrow) {
    const p = state.players.fp;
    const cards = p.hand.filter((id) => id.startsWith('fp_character'));
    const lost = answer === 'hand' ? cards[randInt(state, 0, cards.length - 1)] : answer === 'none' ? undefined : answer;
    if (lost) {
      p.hand = p.hand.filter((id) => id !== lost);
      p.tableCards = p.tableCards.filter((id) => id !== lost);
      p.discard.push(lost);
      addLog(state, 'shadow', 'event', 'Worn with Sorrow and Toil: {fp} [lose|loses] a Character card.');
    }
    if (state.pendingHunt && state.pendingHunt.remainingDamage <= 0) closeHunt(state);
  }
}

/** The next tile of the queue, or the end of the action. */
export function endHunt(state: WotrState): void {
  const [next, ...later] = state.huntQueue ?? [];
  state.huntQueue = later;
  if (next && !state.winner) return drawTile(state, { ...next, hits: 0 });
  if (state.dice.length > 0) return advanceActionTurn(state);
  // No dice yet: the Fellowship has shown itself in Moria, and its phase goes on.
  if (!checkRingVictoryOrDefeat(state)) state.phase = 'fellowship_phase';
}

export const canHideWith = (state: WotrState, face: string): boolean =>
  state.fellowship.guideId === 'strider' || face === 'character' || face === 'will_of_the_west';

export function actionHideFellowship(state: WotrState, dieId: string): WotrState {
  if (state.activeSide !== 'fp' || !state.fellowship.revealed) return state;
  const die = readyDie(state, dieId, (face) => canHideWith(state, face));
  if (!die) return state;
  const next = cloneWotr(state);
  next.dice.find((d) => d.id === dieId)!.used = true;
  next.fellowship.revealed = false;
  next.fellowship.triedIn = next.round;
  did(next, 'fp', 'fellowship', `{fp} [hide|hides] the Fellowship${next.fellowship.guideId === 'strider' && die.face !== 'character' ? ' with the help of Strider' : ''}. It can move on.`, { face: die.face });
  advanceActionTurn(next);
  return next;
}
