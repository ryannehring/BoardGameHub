import { createSeededRng, resolveGameSeed, shuffleArray } from '../../hub/random';
import {
  EDITION_META,
  getGoldPointsForRace,
  getRacerDef,
  getRacerPoolForEdition,
  getSilverPointsForRace,
  getTrackDef,
  getTwistDef,
  MAX_PLAYERS,
  MIN_PLAYERS,
  PLAYER_COLORS,
  plural,
  TOTAL_RACES,
  TWIST_CARDS,
} from './data';
import type {
  ActiveRacer,
  CutsceneEvent,
  EditionMode,
  LogEntry,
  MagicalAthleteAction,
  MagicalAthleteState,
  PendingPrompt,
  PlayerState,
  RacerId,
  RaceSummaryRecord,
  TrackId,
  TurnContext,
  TwistId,
} from './types';

const MAX_CHAIN_DEPTH = 24;
const MAX_PARTY_POOPER_REROLLS = 8;

// ============================================================================
// UTILITY & RNG HELPERS (Pure, Deterministic — zero Math.random())
// ============================================================================

function cloneState(s: MagicalAthleteState): MagicalAthleteState {
  return structuredClone(s);
}

function nextFloat(s: MagicalAthleteState): number {
  const rng = createSeededRng(s.rngState);
  const val = rng.next();
  s.rngState = rng.getState();
  return val;
}

function rollDieRaw(s: MagicalAthleteState): number {
  return Math.floor(nextFloat(s) * 6) + 1;
}

function addLog(
  s: MagicalAthleteState,
  kind: LogEntry['kind'],
  text: string
): void {
  s.log.push({
    id: s.nextEventId++,
    race: s.raceNumber,
    kind,
    text,
  });
  if (s.log.length > 260) {
    s.log.splice(0, s.log.length - 260);
  }
}

function emitCutscene(
  s: MagicalAthleteState,
  event: Omit<CutsceneEvent, 'id'>
): void {
  s.lastCutscene = { ...event, id: s.nextCutsceneId++ };
}

function recordDie(
  s: MagicalAthleteState,
  value: number,
  rollerName: string,
  label: string,
  tone: 'normal' | 'good' | 'bad' | 'chaos' = 'normal',
  values?: number[]
): void {
  s.lastDie = {
    seq: (s.lastDie?.seq ?? 0) + 1,
    value,
    values,
    rollerName,
    label,
    tone,
  };
}

export function getPlayer(s: MagicalAthleteState, playerId: string | null | undefined): PlayerState | undefined {
  if (!playerId) return undefined;
  return s.players.find((p) => p.id === playerId);
}

export function getRacer(s: MagicalAthleteState, instanceId: string | null | undefined): ActiveRacer | undefined {
  if (!instanceId) return undefined;
  return s.activeRacers.find((r) => r.instanceId === instanceId);
}

export function getPlayerTotalPoints(p: PlayerState): number {
  return p.bronzePoints + p.trophies.reduce((acc, t) => acc + t.points, 0);
}

export function getTrackProgress(s: MagicalAthleteState, space: number): number {
  return s.raceDirection === 1 ? space : 30 - space;
}

export function getStartSpace(s: MagicalAthleteState): number {
  return s.raceDirection === 1 ? 0 : 30;
}

export function getFinishSpace(s: MagicalAthleteState): number {
  return s.raceDirection === 1 ? 30 : 0;
}

/** During the Season Finale every racer but the two finalists sits out (they are marked eliminated). */
export function isSittingOutFinale(s: MagicalAthleteState, r: ActiveRacer): boolean {
  const sf = s.seasonFinale;
  return sf?.stage === 'running' && r.instanceId !== sf.firstId && r.instanceId !== sf.secondId;
}

export function getActiveUnfinishedRacers(s: MagicalAthleteState): ActiveRacer[] {
  return s.activeRacers.filter((r) => !r.eliminated && r.finishedPlace === null);
}

function getPlayerIndex(s: MagicalAthleteState, playerId: string): number {
  return s.players.findIndex((p) => p.id === playerId);
}

/** Player seated immediately to the right (counter-clockwise / -1 mod N) for Cheatah's guess */
export function getRightSeatPlayerId(s: MagicalAthleteState, playerId: string): string {
  const idx = getPlayerIndex(s, playerId);
  if (idx < 0 || s.players.length <= 1) return playerId;
  return s.players[(idx - 1 + s.players.length) % s.players.length].id;
}

/** Player seated immediately to the left (clockwise / +1 mod N) for Stepdad's bonus */
export function getLeftSeatPlayerId(s: MagicalAthleteState, playerId: string): string {
  const idx = getPlayerIndex(s, playerId);
  if (idx < 0 || s.players.length <= 1) return playerId;
  return s.players[(idx + 1) % s.players.length].id;
}

export function getRacerDisplayName(s: MagicalAthleteState, r: ActiveRacer): string {
  const def = getRacerDef(r.racerId);
  if (r.isWeremouth) return `W.E.R.E.M.O.U.T.H. (${def.name})`;
  return def.name;
}

export function getLeadRacers(s: MagicalAthleteState, excludeId?: string): ActiveRacer[] {
  const pool = getActiveUnfinishedRacers(s).filter((r) => r.instanceId !== excludeId);
  if (pool.length === 0) return [];
  const best = Math.max(...pool.map((r) => getTrackProgress(s, r.space)));
  return pool.filter((r) => getTrackProgress(s, r.space) === best);
}

export function getLastRacers(s: MagicalAthleteState, excludeId?: string): ActiveRacer[] {
  const pool = getActiveUnfinishedRacers(s).filter((r) => r.instanceId !== excludeId);
  if (pool.length === 0) return [];
  const worst = Math.min(...pool.map((r) => getTrackProgress(s, r.space)));
  return pool.filter((r) => getTrackProgress(s, r.space) === worst);
}

/**
 * Computes active effective powers for a racer, respecting:
 * - replacement powers (Egg, Twin, Understudy, Swap Meet)
 * - additive powers (Mush, Doppelgängster)
 * - Copy Cat dynamic copying of the lead racer
 * - ⟨NULL⟩ suppression of all racers strictly ahead of ⟨NULL⟩
 */
export function getEffectivePowers(
  s: MagicalAthleteState,
  racer: ActiveRacer,
  visited: Set<string> = new Set()
): Set<RacerId> {
  if (racer.eliminated || racer.finishedPlace !== null) return new Set();
  if (visited.has(racer.instanceId)) return new Set();
  visited.add(racer.instanceId);

  const myProg = getTrackProgress(s, racer.space);

  // Check if any active ⟨NULL⟩ is strictly behind this racer
  const nullSuppressed = s.activeRacers.some((other) => {
    if (other.instanceId === racer.instanceId || other.eliminated || other.finishedPlace !== null) return false;
    const otherHasNull =
      (!other.replacedOwnPower && other.racerId === 'null_racer') ||
      other.copiedPowerIds.includes('null_racer');
    if (!otherHasNull) return false;
    return getTrackProgress(s, other.space) < myProg;
  });
  if (nullSuppressed) return new Set();

  const powers = new Set<RacerId>();
  if (!racer.replacedOwnPower) powers.add(racer.racerId);
  for (const cp of racer.copiedPowerIds) powers.add(cp);

  if (powers.has('copy_cat')) {
    const leaders = getLeadRacers(s, racer.instanceId);
    if (leaders.length > 0) {
      let chosen = leaders.find((l) => l.instanceId === racer.copyCatTargetId);
      if (!chosen) chosen = leaders[0];
      if (chosen) {
        const leaderPowers = getEffectivePowers(s, chosen, visited);
        for (const lp of leaderPowers) {
          if (lp !== 'copy_cat') powers.add(lp);
        }
      }
    }
  }

  return powers;
}

export function hasPower(s: MagicalAthleteState, racer: ActiveRacer, powerId: RacerId): boolean {
  return getEffectivePowers(s, racer).has(powerId);
}

function findActiveRacersWithPower(
  s: MagicalAthleteState,
  powerId: RacerId,
  excludeInstanceId?: string
): ActiveRacer[] {
  return getActiveUnfinishedRacers(s).filter(
    (r) => r.instanceId !== excludeInstanceId && hasPower(s, r, powerId)
  );
}

function isStunned(s: MagicalAthleteState, racer: ActiveRacer): boolean {
  return getActiveUnfinishedRacers(s).some(
    (other) =>
      other.instanceId !== racer.instanceId &&
      Math.abs(other.space - racer.space) <= 1 &&
      hasPower(s, other, 'stunner')
  );
}

/** The number a racer's player locked in under "Randomness Has Randomly Ceased", if any. */
function lockedDie(racer: ActiveRacer | undefined): number | null {
  return typeof racer?.fixedDieRoll === 'number' ? racer.fixedDieRoll : null;
}

/**
 * Every die a racer rolls. "Randomness Has Randomly Ceased" makes the locked number what the
 * racer rolls for anything; Stunner is a racer power, which resolves after the twist (a track
 * power), so a stunned racer still rolls a 1.
 */
function rollDieForRacer(s: MagicalAthleteState, racer: ActiveRacer): number {
  if (isStunned(s, racer)) return 1;
  return lockedDie(racer) ?? rollDieRaw(s);
}

/**
 * A die the player rolls after their racer's turn (Curse Wands, the escaped monster). Under
 * "Randomness Has Randomly Ceased" that is the number they locked in too.
 */
function rollPlayerDie(s: MagicalAthleteState, racer: ActiveRacer | undefined): number {
  return lockedDie(racer) ?? rollDieRaw(s);
}

function addBronze(s: MagicalAthleteState, playerId: string, amount: number, reason: string): void {
  if (amount === 0) return;
  const p = getPlayer(s, playerId);
  if (!p) return;
  const next = Math.max(0, p.bronzePoints + amount);
  const actual = next - p.bronzePoints;
  p.bronzePoints = next;
  if (actual > 0) {
    addLog(s, 'score', `${p.name} gained ${plural(actual, 'point')} (${reason}).`);
  } else if (actual < 0) {
    addLog(s, 'hazard', `${p.name} lost ${plural(Math.abs(actual), 'point')} (${reason}).`);
  }
}

/**
 * True once the race has been decided (or the turn is gone). Side effects can end a race in the
 * middle of resolving something else: a Scoocher hop from notifyPowerTriggered, a Lackey or Party
 * Pooper step, a Heckler bonus... After any of them, stop before touching `s.turn` again.
 */
function raceEnded(s: MagicalAthleteState): boolean {
  return s.phase !== 'racing' || !s.turn;
}

function notifyPowerTriggered(
  s: MagicalAthleteState,
  source: ActiveRacer,
  powerLabel: string
): void {
  if (s.phase !== 'racing') return;
  if (s.turn && s.turn.chainDepth >= MAX_CHAIN_DEPTH) return;
  if (hasPower(s, source, 'scoocher')) return; // never infinite-loop Scoocher off itself
  if (s.turn) s.turn.chainDepth += 1;

  const scoochers = findActiveRacersWithPower(s, 'scoocher', source.instanceId);
  for (const sc of scoochers) {
    if (s.phase !== 'racing') break;
    addLog(s, 'power', `${getRacerDisplayName(s, sc)} scooches +1 off ${getRacerDisplayName(s, source)}'s ${powerLabel}!`);
    moveRacer(s, sc, 1, { cause: 'power', triggerScooch: false });
  }
}

function applyHugeBabyBump(s: MagicalAthleteState, mover: ActiveRacer, chain: LandingChain): void {
  if (mover.space === 0 || mover.space === 30) return;
  const hugeBabies = findActiveRacersWithPower(s, 'huge_baby');
  if (hugeBabies.length === 0) return;

  const backDir = -s.raceDirection;
  const moverIsBaby = hasPower(s, mover, 'huge_baby');

  if (moverIsBaby) {
    const others = getActiveUnfinishedRacers(s).filter(
      (r) => r.instanceId !== mover.instanceId && r.space === mover.space
    );
    for (const o of others) {
      const target = Math.max(0, Math.min(30, mover.space + backDir));
      o.space = target;
      addLog(s, 'power', `Huge Baby bumped ${getRacerDisplayName(s, o)} back to space ${target}!`);
    }
    // Card: "it's like they just stopped on that space instead."
    landTogether(s, others, chain);
  } else {
    for (const baby of hugeBabies) {
      if (baby.space === mover.space) {
        const target = Math.max(0, Math.min(30, baby.space + backDir));
        mover.space = target;
        addLog(s, 'power', `Huge Baby blocked space ${baby.space} — ${getRacerDisplayName(s, mover)} slid to space ${target}!`);
      }
    }
  }
}

function eliminateRacer(
  s: MagicalAthleteState,
  victim: ActiveRacer,
  reason: string,
  killer?: ActiveRacer,
  useWeremouthToken = false
): void {
  if (victim.eliminated || victim.finishedPlace !== null) return;
  victim.eliminated = true;
  victim.tripped = false;
  victim.eliminatedOrder = 1 + Math.max(0, ...s.activeRacers.map((r) => r.eliminatedOrder ?? 0));
  addLog(s, 'hazard', `${getRacerDisplayName(s, victim)} was ELIMINATED (${reason})!`);

  emitCutscene(s, {
    kind: 'elimination',
    title: useWeremouthToken ? 'W.E.R.E.M.O.U.T.H. CHOMP!' : 'RACER ELIMINATED!',
    subtitle: `${getRacerDisplayName(s, victim)} — ${reason}`,
    accentColor: '#ef4444',
    leftRacerId: killer?.racerId ?? victim.racerId,
    leftName: killer ? getRacerDisplayName(s, killer) : 'Track Hazard',
    leftLabel: killer ? (getPlayer(s, killer.ownerId)?.name ?? 'Hazard') : 'Twist / Hazard',
    leftStat: 'KO!',
    rightRacerId: victim.racerId,
    rightName: getRacerDisplayName(s, victim),
    rightLabel: getPlayer(s, victim.ownerId)?.name ?? 'Player',
    rightStat: 'OUT',
    badgeText: 'ELIMINATED',
    useWeremouthToken,
  });

  if (s.hogHolderInstanceId === victim.instanceId) {
    s.hogHolderInstanceId = null;
  }

  checkSurvivalRaceEnd(s);
}

function checkSurvivalRaceEnd(s: MagicalAthleteState): void {
  if (s.phase !== 'racing') return;
  const remaining = getActiveUnfinishedRacers(s);
  if (s.firstPlaceId && remaining.length === 0) {
    concludeRace(s, null);
    return;
  }
  if (remaining.length <= 1 && s.activeRacers.length >= 2) {
    if (!s.firstPlaceId && remaining.length === 1) {
      awardFinishPlace(s, remaining[0]);
      return;
    }
    if (s.firstPlaceId && remaining.length === 1) {
      awardFinishPlace(s, remaining[0]);
      return;
    }
    concludeRace(s, null);
  }
}

function handleTwistTrigger(s: MagicalAthleteState, triggerRacer: ActiveRacer | null): void {
  if (s.twistTriggered) return;
  const track = getTrackDef(s.trackId);
  if (!track.hasTwistThreshold) return;
  if (s.twistDeck.length === 0) return;

  s.twistTriggered = true;
  resolveNextTwistCard(s, triggerRacer, 2);
}

function resolveNextTwistCard(
  s: MagicalAthleteState,
  triggerRacer: ActiveRacer | null,
  chainBudget: number
): void {
  if (s.twistDeck.length === 0 || s.phase !== 'racing') return;
  const twistId = s.twistDeck.shift()!;
  const def = getTwistDef(twistId);
  s.activeTwists.push(twistId);
  addLog(s, 'twist', `TWIST! ${def.name} — ${def.shortText}`);

  emitCutscene(s, {
    kind: 'twist',
    title: def.name,
    subtitle: def.fullText,
    accentColor: def.accentColor,
    twistId,
    badgeText: 'TWIST CARD!',
  });

  switch (twistId) {
    case 'containment_breach': {
      s.weremouthSpace = getStartSpace(s);
      addLog(s, 'twist', `W.E.R.E.M.O.U.T.H. spawned on space ${s.weremouthSpace}!`);
      break;
    }
    case 'fans_demand_chaos': {
      if (chainBudget > 0) {
        resolveNextTwistCard(s, triggerRacer, chainBudget - 1);
        resolveNextTwistCard(s, triggerRacer, chainBudget - 1);
      }
      break;
    }
    case 'bonkbug_infestation':
    case 'scrying_pool':
    case 'curse_wands':
      break; // passive ongoing effects checked in move/turn hooks
    case 'mirror_world': {
      s.raceDirection = s.raceDirection === 1 ? -1 : 1;
      addLog(s, 'twist', `Race direction REVERSED! Finish is now space ${getFinishSpace(s)}.`);
      finishRacersLeftOnStart(s);
      break;
    }
    case 'conveyor_belt': {
      const target = s.raceDirection === 1 ? 1 : 29;
      const warped = getActiveUnfinishedRacers(s);
      for (const r of warped) r.space = target;
      s.globalMoveBonus += 3;
      addLog(s, 'twist', `All active racers warped to space ${target} and gain +3 main move!`);
      const chain: LandingChain = new Set();
      for (const baby of findActiveRacersWithPower(s, 'huge_baby').slice(0, 1)) applyHugeBabyBump(s, baby, chain);
      landTogether(s, warped, chain);
      break;
    }
    case 'pinata_leaking': {
      const occupied = new Set(getActiveUnfinishedRacers(s).map((r) => r.space));
      const chips: number[] = [];
      // "Past the first corner" in the direction the race runs (Mirror World may have flipped it).
      const corner1 = getTrackDef(s.trackId).corner1;
      for (let sp = 1; sp <= 29; sp++) {
        if (getTrackProgress(s, sp) > corner1 && !occupied.has(sp)) chips.push(sp);
      }
      s.pinataSpaces = Array.from(new Set([...s.pinataSpaces, ...chips]));
      addLog(s, 'twist', `${plural(chips.length, 'Bronze chip')} spilled across the track!`);
      break;
    }
    case 'randomness_ceased': {
      // "All players roll their die: that's what they roll for anything for the rest of the race."
      for (const p of s.players) {
        const mine = getActiveUnfinishedRacers(s).filter((r) => r.ownerId === p.id);
        if (mine.length === 0) continue;
        const locked = rollDieRaw(s);
        for (const r of mine) r.fixedDieRoll = locked;
        const names = mine.map((r) => getRacerDisplayName(s, r)).join(' & ');
        addLog(
          s,
          'twist',
          `${p.name} rolled a ${locked}: ${names} ${mine.length === 1 ? 'rolls' : 'roll'} a ${locked} for everything for the rest of the race.`
        );
      }
      break;
    }
    case 'roast_chicken': {
      const lasts = getLastRacers(s);
      for (const l of lasts) {
        addLog(s, 'twist', `${getRacerDisplayName(s, l)} grabs the Roast Chicken (+7)!`);
        moveRacer(s, l, 7, { cause: 'twist', triggerScooch: false });
      }
      break;
    }
    case 'season_finale': {
      // The race carries on as normal. Whoever finishes 1st and 2nd then race one-on-one for both
      // trophies (concludeRace announces it, START_NEXT_RACE runs it).
      s.seasonFinale = { stage: 'pending', firstId: null, secondId: null };
      addLog(
        s,
        'twist',
        'Season Finale! Once 1st and 2nd are decided, those two race one-on-one from the second corner for Gold & Silver.'
      );
      // A Whirl can carry a racer past the twist gate, so 1st place may already be in. Its Gold
      // waits for the finale like everyone else's.
      const early = getRacer(s, s.firstPlaceId);
      if (early) {
        for (const p of s.players) p.trophies = p.trophies.filter((t) => t.race !== s.raceNumber);
        addLog(s, 'twist', `${getRacerDisplayName(s, early)}'s Gold is on hold until the Season Finale.`);
      }
      break;
    }
    case 'swap_meet': {
      for (const r of getActiveUnfinishedRacers(s)) {
        if (s.racerDeck.length === 0) break;
        const offered = s.racerDeck.shift()!;
        s.promptQueue.push({
          kind: 'swap_meet_pick',
          actorPlayerId: r.ownerId,
          racerInstanceId: r.instanceId,
          offeredRacerId: offered,
        });
      }
      break;
    }
    case 'time_imp': {
      if (triggerRacer && !triggerRacer.eliminated) {
        const p = getPlayer(s, triggerRacer.ownerId);
        if (p && s.raceNumber < s.totalRaces) {
          p.extraNextRaceIds.push(triggerRacer.racerId);
        }
        eliminateRacer(s, triggerRacer, 'tromped on a Time Imp (returns next race!)');
      }
      break;
    }
  }
}

/**
 * Mirror World: racers still on the old Start are standing on the new Finish. They finish in turn
 * order, starting from the player whose turn it is (rulebook: "the player closest in turn order
 * would win").
 */
function finishRacersLeftOnStart(s: MagicalAthleteState): void {
  const len = s.turnOrderIds.length;
  if (len === 0) return;
  const cursor = s.turnCursor % len;
  const turnsAway = (r: ActiveRacer) => {
    const slot = s.turnOrderIds.indexOf(r.instanceId);
    return slot < 0 ? len : (slot - cursor + len) % len;
  };
  const finish = getFinishSpace(s);
  const onFinish = getActiveUnfinishedRacers(s)
    .filter((r) => r.space === finish)
    .sort((a, b) => turnsAway(a) - turnsAway(b));
  for (const r of onFinish) {
    if (s.phase !== 'racing') break;
    addLog(s, 'twist', `${getRacerDisplayName(s, r)} was still on the old Start, which is now the Finish!`);
    awardFinishPlace(s, r);
  }
}

function awardFinishPlace(s: MagicalAthleteState, finisher: ActiveRacer): void {
  if (finisher.eliminated || finisher.finishedPlace !== null) return;
  // With a Season Finale coming, 1st and 2nd only earn their places in it: trophies wait.
  const finaleNext = s.seasonFinale?.stage === 'pending';

  // Check Doppelgängster steal of 1st place!
  if (!s.firstPlaceId) {
    const doppels = findActiveRacersWithPower(s, 'doppelgangster', finisher.instanceId);
    if (doppels.length > 0) {
      const doppel = doppels[0];
      const stolenPower = finisher.racerId;
      doppel.copiedPowerIds = doppel.copiedPowerIds.filter((id) => id !== 'doppelgangster');
      if (!doppel.replacedOwnPower && doppel.racerId === 'doppelgangster') {
        doppel.replacedOwnPower = true;
      }
      doppel.copiedPowerIds.push(stolenPower);
      addLog(
        s,
        'power',
        `Doppelgängster forced ${getRacerDisplayName(s, finisher)} to Take a Dive and stole ${getRacerDef(stolenPower).name}'s power!`
      );
      eliminateRacer(s, finisher, 'sabotaged at the finish by Doppelgängster', doppel);
      return;
    }
  }

  const finishSpace = getFinishSpace(s);
  finisher.space = finishSpace;
  const owner = getPlayer(s, finisher.ownerId);

  if (!s.firstPlaceId) {
    finisher.finishedPlace = 1;
    s.firstPlaceId = finisher.instanceId;
    if (finaleNext) {
      addLog(
        s,
        'podium',
        `🏁 ${getRacerDisplayName(s, finisher)} (${owner?.name ?? 'Player'}) finishes 1st and goes through to the Season Finale!`
      );
    } else {
      const goldPts = getGoldPointsForRace(s.raceNumber);
      owner?.trophies.push({ race: s.raceNumber, place: 1, points: goldPts });
      addLog(
        s,
        'podium',
        `🥇 1ST PLACE! ${getRacerDisplayName(s, finisher)} (${owner?.name ?? 'Player'}) wins Race ${s.raceNumber} for ${plural(goldPts, 'point')}!`
      );
    }

    // Stepdad bonus if left neighbor finished 1st
    const finisherIdx = getPlayerIndex(s, finisher.ownerId);
    for (const r of s.activeRacers) {
      if (r.eliminated) continue;
      if (hasPower(s, r, 'stepdad')) {
        const leftId = getLeftSeatPlayerId(s, r.ownerId);
        if (leftId === finisher.ownerId || (s.players.length === 1 && finisherIdx === 0)) {
          addBronze(s, r.ownerId, 3, 'Stepdad cheering 1st place');
        }
      }
    }

    // Check Mastermind prediction!
    const masterminds = getActiveUnfinishedRacers(s).filter(
      (m) => m.mastermindPickId === finisher.instanceId && !m.eliminated
    );
    if (masterminds.length > 0) {
      const mm = masterminds[0];
      mm.finishedPlace = 2;
      s.secondPlaceId = mm.instanceId;
      const silverPts = getSilverPointsForRace(s.raceNumber);
      const mmOwner = getPlayer(s, mm.ownerId);
      if (finaleNext) {
        addLog(
          s,
          'podium',
          `🧠 MASTERMIND! ${getRacerDisplayName(s, mm)} (${mmOwner?.name ?? 'Player'}) predicted the winner and takes 2nd place, into the Season Finale!`
        );
      } else {
        mmOwner?.trophies.push({ race: s.raceNumber, place: 2, points: silverPts });
        addLog(
          s,
          'podium',
          `🧠 MASTERMIND! ${getRacerDisplayName(s, mm)} (${mmOwner?.name ?? 'Player'}) predicted the winner and claims 2nd place (${plural(silverPts, 'point')})!`
        );
      }
      concludeRace(s, null);
      return;
    }

    checkSurvivalRaceEnd(s);
    return;
  }

  if (!s.secondPlaceId) {
    finisher.finishedPlace = 2;
    s.secondPlaceId = finisher.instanceId;
    if (finaleNext) {
      addLog(
        s,
        'podium',
        `🏁 ${getRacerDisplayName(s, finisher)} (${owner?.name ?? 'Player'}) finishes 2nd and goes through to the Season Finale!`
      );
    } else {
      const silverPts = getSilverPointsForRace(s.raceNumber);
      owner?.trophies.push({ race: s.raceNumber, place: 2, points: silverPts });
      addLog(
        s,
        'podium',
        `🥈 2ND PLACE! ${getRacerDisplayName(s, finisher)} (${owner?.name ?? 'Player'}) claims Silver for ${plural(silverPts, 'point')}!`
      );
    }
    concludeRace(s, null);
  }
}

/** End-of-race powers of racers still running when the race ends. */
function applyEndOfRacePowers(s: MagicalAthleteState): void {
  for (const r of s.activeRacers) {
    if (r.eliminated || r.finishedPlace !== null) continue;
    if (hasPower(s, r, 'gloth')) {
      const prog = getTrackProgress(s, r.space);
      if (prog <= getTrackDef(s.trackId).corner2) {
        addBronze(s, r.ownerId, 3, 'Gloth stayed behind Corner 2');
      }
    }
  }
}

function bronzeDeltaSinceRaceStart(s: MagicalAthleteState): Record<string, number> {
  const delta: Record<string, number> = {};
  for (const p of s.players) {
    delta[p.id] = p.bronzePoints - (s.raceStartBronze[p.id] ?? p.bronzePoints);
  }
  return delta;
}

/**
 * Season Finale: the main race is over and 1st and 2nd are known. Show the results with no
 * trophies yet; START_NEXT_RACE then starts the one-on-one race (startSeasonFinale).
 */
function announceSeasonFinale(s: MagicalAthleteState, first: ActiveRacer, second: ActiveRacer): void {
  s.nextStartPlayerId = pickNextStartPlayer(s);
  applyEndOfRacePowers(s);
  s.seasonFinale = { stage: 'next', firstId: first.instanceId, secondId: second.instanceId };
  const goldPts = getGoldPointsForRace(s.raceNumber);
  const silverPts = getSilverPointsForRace(s.raceNumber);
  const firstName = getRacerDisplayName(s, first);
  const secondName = getRacerDisplayName(s, second);
  s.lastRaceSummary = {
    raceNumber: s.raceNumber,
    trackId: s.trackId,
    cancelledBySpoilsportId: null,
    firstPlaceInstanceId: first.instanceId,
    firstPlaceRacerId: first.racerId,
    firstPlaceOwnerId: first.ownerId,
    firstPoints: goldPts,
    secondPlaceInstanceId: second.instanceId,
    secondPlaceRacerId: second.racerId,
    secondPlaceOwnerId: second.ownerId,
    secondPoints: silverPts,
    bronzeDeltaByPlayer: bronzeDeltaSinceRaceStart(s),
    note: `${firstName} and ${secondName} race one-on-one from the second corner for Gold (+${goldPts}) and Silver (+${silverPts}). ${firstName} goes first.`,
    seasonFinale: 'next',
  };
  addLog(
    s,
    'twist',
    `🏁 The main race is over! ${firstName} and ${secondName} go through to the Season Finale. Everyone else keeps the chips they earned.`
  );
  s.promptQueue = [];
  s.turn = null;
  s.phase = 'race_summary';
  emitCutscene(s, {
    kind: 'podium',
    title: '🏁 Season Finale!',
    subtitle: `${firstName} and ${secondName} finished 1st and 2nd. Now they race one-on-one from the second corner for both trophies!`,
    accentColor: getTwistDef('season_finale').accentColor,
    leftRacerId: first.racerId,
    leftName: firstName,
    leftLabel: `1st • ${getPlayer(s, first.ownerId)?.name ?? ''}`,
    leftStat: 'GOES FIRST',
    rightRacerId: second.racerId,
    rightName: secondName,
    rightLabel: `2nd • ${getPlayer(s, second.ownerId)?.name ?? ''}`,
    rightStat: 'FINALIST',
    badgeText: 'ONE-ON-ONE NEXT',
  });
}

/**
 * Season Finale: "The racers who finish 1st and 2nd race one-on-one to win both trophies. They
 * start on the second corner and 1st place goes first." It counts as a new race, so start-of-race
 * powers trigger again. Everyone else sits it out and keeps their chips.
 */
function startSeasonFinale(s: MagicalAthleteState): boolean {
  const sf = s.seasonFinale;
  const first = getRacer(s, sf?.firstId);
  const second = getRacer(s, sf?.secondId);
  if (!sf || !first || !second) return false;

  const corner2 = getTrackDef(s.trackId).corner2;
  const startSpace = s.raceDirection === 1 ? corner2 : 30 - corner2;
  const sittingOut: string[] = [];
  for (const r of s.activeRacers) {
    if (r === first || r === second) continue;
    if (!r.eliminated) sittingOut.push(getRacerDisplayName(s, r));
    r.eliminated = true;
    r.tripped = false;
  }
  for (const r of [first, second]) {
    r.finishedPlace = null;
    r.space = startSpace;
    r.turnStartSpace = startSpace;
    r.tripped = false;
    r.bonusTurnCount = 0;
    r.duelUsedThisTurn = false;
    r.mastermindPickId = null;
    r.copyCatTargetId = null;
    r.krakenUsed = false;
  }
  s.firstPlaceId = null;
  s.secondPlaceId = null;
  s.hogHolderInstanceId = null;
  s.turnOrderIds = [first.instanceId, second.instanceId];
  s.turnCursor = 0;
  s.turn = null;
  s.promptQueue = [];
  s.preRaceQueue = [];
  s.seasonFinale = { ...sf, stage: 'running' };

  addLog(
    s,
    'twist',
    `🏁 SEASON FINALE! ${getRacerDisplayName(s, first)} and ${getRacerDisplayName(s, second)} line up on the second corner (space ${startSpace}). ${getRacerDisplayName(s, first)} goes first.`
  );
  if (sittingOut.length > 0) {
    addLog(s, 'info', `${listNames(sittingOut)} ${sittingOut.length === 1 ? 'sits' : 'sit'} out the finale.`);
  }

  applyStartOfRacePowers(s, [first, second]);
  s.phase = 'pre_race';
  advancePreRaceQueue(s);
  return true;
}

function listNames(names: string[]): string {
  return names.length <= 2 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

function concludeRace(s: MagicalAthleteState, cancelledBySpoilsportId: string | null, stuckInLoop = false): void {
  if (s.phase === 'race_summary' || s.phase === 'game_over') return;

  if (s.seasonFinale?.stage === 'pending' && !cancelledBySpoilsportId) {
    const first = getRacer(s, s.firstPlaceId);
    const second = getRacer(s, s.secondPlaceId);
    if (first && second) {
      announceSeasonFinale(s, first, second);
      return;
    }
    // Nobody else made it to the line, so there is no one-on-one: the winner takes the Gold.
    s.seasonFinale = null;
    if (first) {
      const goldPts = getGoldPointsForRace(s.raceNumber);
      const owner = getPlayer(s, first.ownerId);
      owner?.trophies.push({ race: s.raceNumber, place: 1, points: goldPts });
      addLog(
        s,
        'podium',
        `🥇 No one else is left for the Season Finale, so ${getRacerDisplayName(s, first)} (${owner?.name ?? 'Player'}) takes Gold for ${plural(goldPts, 'point')}!`
      );
    }
  }
  const wasSeasonFinale = s.seasonFinale?.stage === 'running';

  // End-of-race powers (Gloth) if the race was NOT cancelled
  if (!cancelledBySpoilsportId) applyEndOfRacePowers(s);

  // A Spoilsport cancellation awards no Gold or Silver: revoke any trophies
  // already banked for this race (1st place is pushed at the finish line).
  if (cancelledBySpoilsportId) {
    for (const p of s.players) {
      p.trophies = p.trophies.filter((t) => t.race !== s.raceNumber);
    }
    addLog(s, 'podium', 'Spoilsport cancellation revokes this race’s Gold and Silver trophies.');
  }

  // Record 1st-place winner for Twin (a cancelled race has no winner)
  const firstRacer = getRacer(s, s.firstPlaceId);
  const secondRacer = getRacer(s, s.secondPlaceId);
  if (!cancelledBySpoilsportId && firstRacer && !s.previousWinners.includes(firstRacer.racerId)) {
    s.previousWinners.push(firstRacer.racerId);
  }

  // Queue Re-Runner permanently for remaining races
  for (const r of s.activeRacers) {
    if (r.racerId === 're_runner' && !r.isExtra && s.raceNumber < s.totalRaces) {
      const orig = getPlayer(s, r.originalOwnerId);
      if (orig && !orig.permanentExtraIds.includes('re_runner')) {
        orig.permanentExtraIds.push('re_runner');
        addLog(s, 'power', `Re-Runner will run as a bonus extra racer for ${orig.name} in every remaining race!`);
      }
    }
  }

  const bronzeDeltaByPlayer = bronzeDeltaSinceRaceStart(s);

  const firstPoints = cancelledBySpoilsportId ? 0 : firstRacer ? getGoldPointsForRace(s.raceNumber) : 0;
  const secondPoints = cancelledBySpoilsportId ? 0 : secondRacer ? getSilverPointsForRace(s.raceNumber) : 0;

  const summary: RaceSummaryRecord = {
    raceNumber: s.raceNumber,
    trackId: s.trackId,
    cancelledBySpoilsportId,
    firstPlaceInstanceId: firstRacer?.instanceId ?? null,
    firstPlaceRacerId: firstRacer?.racerId ?? null,
    firstPlaceOwnerId: firstRacer?.ownerId ?? null,
    firstPoints,
    secondPlaceInstanceId: secondRacer?.instanceId ?? null,
    secondPlaceRacerId: secondRacer?.racerId ?? null,
    secondPlaceOwnerId: secondRacer?.ownerId ?? null,
    secondPoints,
    bronzeDeltaByPlayer,
    note: cancelledBySpoilsportId
      ? 'Race cancelled by Spoilsport (Cry Foul) — no Gold or Silver awarded!'
      : `${wasSeasonFinale ? 'Season Finale: ' : ''}${
          firstRacer && secondRacer
            ? `${getRacerDisplayName(s, firstRacer)} took Gold (+${firstPoints}) and ${getRacerDisplayName(s, secondRacer)} took Silver (+${secondPoints}).`
            : stuckInLoop
            ? firstRacer
              ? `${getRacerDisplayName(s, firstRacer)} won Gold (+${firstPoints}). The rest were stuck in a loop, so no one takes Silver.`
              : 'The racers were stuck in a loop, so the race ended with no finishers.'
            : firstRacer
            ? `${getRacerDisplayName(s, firstRacer)} won Gold (+${firstPoints}) as last racer standing!`
            : 'Race ended with no finishers.'
        }`,
    ...(wasSeasonFinale ? { seasonFinale: 'done' as const } : {}),
  };

  s.raceSummaries.push(summary);
  s.lastRaceSummary = summary;
  // The Season Finale is an extra one-on-one: the main race already decided who starts next.
  if (!wasSeasonFinale || s.players.length <= 3) s.nextStartPlayerId = pickNextStartPlayer(s, summary);
  s.promptQueue = [];
  s.turn = null;
  s.phase = 'race_summary';

  if (s.raceNumber >= s.totalRaces) {
    finalizeTournamentWinners(s);
    s.phase = 'game_over';
    const winnerNames = s.winnerIds.map((id) => getPlayer(s, id)?.name ?? id).join(' & ');
    const topPts = Math.max(...s.players.map(getPlayerTotalPoints));
    emitCutscene(s, {
      kind: 'victory',
      title: `🏆 ${winnerNames} Win${s.winnerIds.length === 1 ? 's' : ''}!`,
      subtitle: `Tournament Champion after ${s.totalRaces} chaotic races with ${plural(topPts, 'point')}!`,
      accentColor: '#facc15',
      leftRacerId: firstRacer?.racerId,
      leftName: winnerNames,
      leftLabel: 'CHAMPION',
      leftStat: `${topPts} PTS`,
      rightRacerId: secondRacer?.racerId,
      rightName: getTrackDef(s.trackId).name,
      rightLabel: 'FINAL RACE',
      rightStat: 'DONE',
      badgeText: 'TOURNAMENT COMPLETE',
      winnerPlayerId: s.winnerIds[0],
      winnerName: winnerNames,
    });
  } else {
    emitCutscene(s, {
      kind: 'podium',
      title: cancelledBySpoilsportId
        ? 'Race Cancelled!'
        : wasSeasonFinale
        ? `Race ${s.raceNumber} Season Finale Podium!`
        : `Race ${s.raceNumber} Podium!`,
      subtitle: summary.note,
      accentColor: '#fbbf24',
      leftRacerId: firstRacer?.racerId,
      leftName: firstRacer ? getRacerDisplayName(s, firstRacer) : 'No Winner',
      leftLabel: firstRacer ? `1st • ${getPlayer(s, firstRacer.ownerId)?.name ?? ''}` : 'GOLD',
      leftStat: `+${firstPoints} PTS`,
      rightRacerId: secondRacer?.racerId,
      rightName: secondRacer ? getRacerDisplayName(s, secondRacer) : '—',
      rightLabel: secondRacer ? `2nd • ${getPlayer(s, secondRacer.ownerId)?.name ?? ''}` : 'SILVER',
      rightStat: `+${secondPoints} PTS`,
      badgeText: `RACE ${s.raceNumber} FINISH`,
    });
  }
}

/**
 * Who goes first in the next race. Rulebook: the player with the farthest-behind (or first
 * eliminated) racer. The 2- and 3-player variants use the fewest points last race instead.
 * Ties roll off.
 */
function pickNextStartPlayer(s: MagicalAthleteState, summary?: RaceSummaryRecord): string | null {
  if (s.raceNumber >= s.totalRaces) return null;
  let tied: string[];
  let why: string;
  if (s.players.length <= 3) {
    if (!summary) return null; // Season Finale still to come: points are not final yet.
    const points = (id: string) =>
      (summary.bronzeDeltaByPlayer[id] ?? 0) +
      (summary.firstPlaceOwnerId === id ? summary.firstPoints : 0) +
      (summary.secondPlaceOwnerId === id ? summary.secondPoints : 0);
    const least = Math.min(...s.players.map((p) => points(p.id)));
    tied = s.players.filter((p) => points(p.id) === least).map((p) => p.id);
    why = 'fewest points last race';
  } else {
    const out = s.activeRacers.filter((r) => r.eliminated && r.eliminatedOrder);
    const running = getActiveUnfinishedRacers(s);
    if (out.length > 0) {
      const first = Math.min(...out.map((r) => r.eliminatedOrder!));
      tied = out.filter((r) => r.eliminatedOrder === first).map((r) => r.ownerId);
      why = 'first racer eliminated';
    } else if (running.length > 0) {
      const back = Math.min(...running.map((r) => getTrackProgress(s, r.space)));
      tied = running.filter((r) => getTrackProgress(s, r.space) === back).map((r) => r.ownerId);
      why = 'farthest behind';
    } else {
      return null;
    }
  }
  tied = [...new Set(tied)];
  while (tied.length > 1) {
    const rolls = tied.map((id) => ({ id, roll: rollDieRaw(s) }));
    addLog(s, 'roll', `Roll-off to start the next race: ${rolls.map((r) => `${getPlayer(s, r.id)?.name ?? ''} ${r.roll}`).join(', ')}.`);
    const best = Math.max(...rolls.map((r) => r.roll));
    tied = rolls.filter((r) => r.roll === best).map((r) => r.id);
  }
  const name = getPlayer(s, tied[0])?.name ?? 'Player';
  addLog(s, 'info', `${name} ${name === 'You' ? 'go' : 'goes'} first in the next race (${why}).`);
  return tied[0];
}

function finalizeTournamentWinners(s: MagicalAthleteState): void {
  const ranked = [...s.players].sort((a, b) => {
    const ptDiff = getPlayerTotalPoints(b) - getPlayerTotalPoints(a);
    if (ptDiff !== 0) return ptDiff;
    const goldA = a.trophies.filter((t) => t.place === 1).length;
    const goldB = b.trophies.filter((t) => t.place === 1).length;
    if (goldB !== goldA) return goldB - goldA;
    const maxA = Math.max(0, ...a.trophies.map((t) => t.points));
    const maxB = Math.max(0, ...b.trophies.map((t) => t.points));
    return maxB - maxA;
  });
  const top = ranked[0];
  const topPts = getPlayerTotalPoints(top);
  const topGold = top.trophies.filter((t) => t.place === 1).length;
  const topMax = Math.max(0, ...top.trophies.map((t) => t.points));
  s.winnerIds = ranked
    .filter(
      (p) =>
        getPlayerTotalPoints(p) === topPts &&
        p.trophies.filter((t) => t.place === 1).length === topGold &&
        Math.max(0, ...p.trophies.map((t) => t.points)) === topMax
    )
    .map((p) => p.id);
}

/**
 * Landings already resolved in one chain of effects ("racer@space"). A racer that comes back to a
 * space within the same chain is in a loop: rulebook, "complete the loop once, then end it".
 */
type LandingChain = Set<string>;

/**
 * Lands several racers that arrived at the same moment. Track spaces still affect each of them, but
 * racers arriving together don't set off powers about stopping on a space (publisher ruling).
 */
function landTogether(s: MagicalAthleteState, racers: ActiveRacer[], chain: LandingChain): void {
  const spaceOnly = racers.length > 1;
  for (const r of racers) {
    if (s.phase !== 'racing') return;
    resolveStopEffects(s, r, { triggerScooch: false, chain, spaceOnly });
  }
}

/** Swaps two racers' spaces. Both warp at once, so they never share a space; then both land. */
function swapSpaces(s: MagicalAthleteState, a: ActiveRacer, b: ActiveRacer): void {
  if (a.space === b.space) return;
  [a.space, b.space] = [b.space, a.space];
  const aSpace = a.space;
  const bSpace = b.space;
  const chain: LandingChain = new Set();
  for (const [r, space] of [[a, aSpace], [b, bSpace]] as const) {
    // Skip a racer that the other one's landing has already moved on.
    if (s.phase !== 'racing' || r.eliminated || r.finishedPlace !== null || r.space !== space) continue;
    applyHugeBabyBump(s, r, chain);
    resolveStopEffects(s, r, { triggerScooch: false, chain });
  }
}

/**
 * Warp places a racer instantly onto a space. It is not a move, so it never passes anyone, but
 * arriving by warp counts as stopping: track spaces and stop powers apply.
 */
export function warpRacer(
  s: MagicalAthleteState,
  racer: ActiveRacer,
  targetSpace: number,
  reason: string,
  landing: LandingOptions = {}
): void {
  if (racer.eliminated || racer.finishedPlace !== null) return;
  const clamped = Math.max(0, Math.min(30, targetSpace));
  if (racer.space === clamped) return; // already there: nothing arrives
  const chain = landing.chain ?? new Set<string>();
  racer.space = clamped;
  addLog(s, 'power', `${getRacerDisplayName(s, racer)} warped to space ${clamped} (${reason}).`);
  if (clamped === getFinishSpace(s)) {
    awardFinishPlace(s, racer);
    return;
  }
  applyHugeBabyBump(s, racer, chain);
  resolveStopEffects(s, racer, { ...landing, chain });
}

interface LandingOptions {
  triggerScooch?: boolean;
  chain?: LandingChain;
  /** Arrived together with other racers: track spaces only, no stop powers. */
  spaceOnly?: boolean;
  /** Arrived through a whirl: its other end does not send the racer back. */
  viaWhirl?: boolean;
}

interface MoveOptions {
  cause: 'main' | 'power' | 'track' | 'twist';
  triggerScooch?: boolean;
  tripPassed?: boolean;
  weremouthPassElim?: boolean;
  chain?: LandingChain;
  /** Moving together with other racers: see LandingOptions.spaceOnly. */
  spaceOnly?: boolean;
  offerSuckerfish?: boolean;
}

/**
 * Standard step-by-step movement (triggers Leaptoad skip, Twist threshold 13→14,
 * Passing triggers, Huge Baby, Stop effects, Whirls, Track spaces, and Finish checks).
 */
export function moveRacer(
  s: MagicalAthleteState,
  racer: ActiveRacer,
  signedSteps: number,
  opts: MoveOptions
): void {
  if (racer.eliminated || racer.finishedPlace !== null) return;
  if (signedSteps === 0) return;

  const startSpace = racer.space;
  const startProgress = getTrackProgress(s, startSpace);
  const deltaDir = signedSteps > 0 ? 1 : -1;
  const stepSign = deltaDir * s.raceDirection; // +1 toward higher index, -1 toward lower index
  const absSteps = Math.abs(signedSteps);
  const isLeaptoad = hasPower(s, racer, 'leaptoad');

  // Stickler exact-finish enforcement for other racers moving forward
  if (signedSteps > 0) {
    const sticklers = findActiveRacersWithPower(s, 'stickler', racer.instanceId);
    if (sticklers.length > 0 && startProgress + absSteps > 30) {
      addLog(
        s,
        'power',
        `Stickler blocked ${getRacerDisplayName(s, racer)}! Overshot Finish (needed exact ${30 - startProgress}).`
      );
      notifyPowerTriggered(s, sticklers[0], 'Actually…');
      return;
    }
  }

  // Track Twist threshold crossing (13 → 14)
  let crossedTwist = false;
  let curSpace = startSpace;
  const occupiedOtherSpaces = new Set(
    getActiveUnfinishedRacers(s)
      .filter((o) => o.instanceId !== racer.instanceId)
      .map((o) => o.space)
  );

  let stepsTaken = 0;
  let guard = 0;
  while (stepsTaken < absSteps && guard < 60) {
    guard++;
    const nextSpace = curSpace + stepSign;
    if (nextSpace < 0 || nextSpace > 30) break;
    if (
      (curSpace === 13 && nextSpace === 14) ||
      (curSpace === 14 && nextSpace === 13)
    ) {
      crossedTwist = true;
    }
    curSpace = nextSpace;
    if (isLeaptoad && curSpace !== 0 && curSpace !== 30 && occupiedOtherSpaces.has(curSpace)) {
      continue; // Leaptoad skips occupied spaces for free
    }
    stepsTaken++;
    if (curSpace === getFinishSpace(s)) break;
  }

  racer.space = curSpace;
  const endProgress = getTrackProgress(s, curSpace);

  if (signedSteps > 0) {
    addLog(
      s,
      opts.cause === 'main' ? 'roll' : 'power',
      `${getRacerDisplayName(s, racer)} moved +${plural(absSteps, 'space')} (${startSpace} → ${curSpace}).`
    );
  } else {
    addLog(
      s,
      'hazard',
      `${getRacerDisplayName(s, racer)} moved ${signedSteps} (${startSpace} → ${curSpace}).`
    );
  }

  // Passing checks (only when moving strictly forward in race progress!)
  if (endProgress > startProgress) {
    const passedRacers = getActiveUnfinishedRacers(s).filter((other) => {
      if (other.instanceId === racer.instanceId) return false;
      const op = getTrackProgress(s, other.space);
      return startProgress < op && op < endProgress;
    });

    if (passedRacers.length > 0) {
      // Streaker earns +1 point per main move passing >= 1 racer
      if (opts.cause === 'main' && hasPower(s, racer, 'streaker')) {
        addBronze(s, racer.ownerId, 1, 'Streaker passed racers');
        if (opts.triggerScooch !== false) notifyPowerTriggered(s, racer, 'Exhibit B');
      }

      for (const other of passedRacers) {
        if (other.eliminated) continue;
        // Banana trips passing racer
        if (hasPower(s, other, 'banana')) {
          racer.tripped = true;
          addLog(s, 'power', `${getRacerDisplayName(s, racer)} slipped on Banana and tripped!`);
          if (opts.triggerScooch !== false) notifyPowerTriggered(s, other, 'The Slip');
        }
        // Penguin trips when passed
        if (hasPower(s, other, 'penguin')) {
          other.tripped = true;
          addLog(s, 'power', `Penguin tripped (Tummy Time primed for ×2 next roll!).`);
          if (opts.triggerScooch !== false) notifyPowerTriggered(s, other, 'Tummy Time');
        }
        // Centaur knocks passed racers back -2
        if (hasPower(s, racer, 'centaur')) {
          addLog(s, 'power', `Centaur hoofwhacked ${getRacerDisplayName(s, other)} -2!`);
          moveRacer(s, other, -2, { cause: 'power', triggerScooch: false });
          if (opts.triggerScooch !== false) notifyPowerTriggered(s, racer, 'Hoofwhack');
        }
        // Magical Athlete roll 6 trips passed racers
        if (opts.tripPassed) {
          other.tripped = true;
          addLog(s, 'power', `${getRacerDisplayName(s, racer)} tripped ${getRacerDisplayName(s, other)}!`);
        }
        // Bite Mark / W.E.R.E.M.O.U.T.H. eliminates passed racers!
        if (opts.weremouthPassElim || racer.isWeremouth) {
          eliminateRacer(s, other, `chomped by ${getRacerDisplayName(s, racer)}`, racer, true);
        }
      }
    }
  }

  if (s.phase !== 'racing' || racer.eliminated) return;

  // Finish check
  if (racer.space === getFinishSpace(s)) {
    awardFinishPlace(s, racer);
    return;
  }

  // Twist threshold crossing check
  if (crossedTwist && !s.twistTriggered && getTrackDef(s.trackId).hasTwistThreshold) {
    handleTwistTrigger(s, racer);
    if (s.phase !== 'racing' || racer.eliminated || racer.finishedPlace !== null) return;
    // The twist warped this racer (Conveyor Belt) and it has already landed there.
    if (racer.space !== curSpace) return;
  }

  // Huge Baby space exclusion
  const chain = opts.chain ?? new Set<string>();
  applyHugeBabyBump(s, racer, chain);
  if (s.phase !== 'racing' || racer.eliminated) return;
  resolveStopEffects(s, racer, { triggerScooch: opts.triggerScooch !== false, chain, spaceOnly: opts.spaceOnly });
}

function resolveStopEffects(
  s: MagicalAthleteState,
  mover: ActiveRacer,
  { triggerScooch = false, chain = new Set<string>(), spaceOnly = false, viaWhirl = false }: LandingOptions
): void {
  // Start counts as a space; the finish does not.
  if (mover.eliminated || mover.finishedPlace !== null || mover.space === getFinishSpace(s)) return;
  const key = `${mover.instanceId}@${mover.space}`;
  if (chain.has(key)) return;
  chain.add(key);

  // Rulebook order: the track space first, then racer powers. A space that sends the racer on
  // (arrow, whirl, Bonkbug) means it stops at the new space, so powers happen there instead.

  // 1. Collect Piñata chip if on this space
  const pinIdx = s.pinataSpaces.indexOf(mover.space);
  if (pinIdx >= 0) {
    s.pinataSpaces.splice(pinIdx, 1);
    addBronze(s, mover.ownerId, 1, `Piñata chip on space ${mover.space}`);
  }

  // 2. Bonkbug Infestation twist (last 2 spaces before finish → -5)
  if (s.activeTwists.includes('bonkbug_infestation')) {
    const prog = getTrackProgress(s, mover.space);
    if (prog === 28 || prog === 29) {
      addLog(s, 'twist', `Bonkbug Infestation! ${getRacerDisplayName(s, mover)} gets knocked back -5!`);
      moveRacer(s, mover, -5, { cause: 'twist', triggerScooch, chain, spaceOnly });
      return;
    }
  }

  // 3. Track Space Effects (Star / Trip / Arrow / Whirl)
  const spDef = getTrackDef(s.trackId).spaces[mover.space];
  if (spDef?.kind === 'star') {
    addBronze(s, mover.ownerId, 1, `Star space ${mover.space}`);
  } else if (spDef?.kind === 'trip') {
    mover.tripped = true;
    addLog(s, 'hazard', `${getRacerDisplayName(s, mover)} landed on a Trip rock (space ${mover.space})!`);
  } else if (spDef?.kind === 'arrow' && spDef.arrowDelta) {
    addLog(s, 'info', `Track arrow on space ${mover.space}: ${spDef.arrowDelta > 0 ? '+' : ''}${spDef.arrowDelta}!`);
    moveRacer(s, mover, spDef.arrowDelta, { cause: 'track', triggerScooch, chain, spaceOnly });
    return;
  } else if (spDef?.kind === 'whirl' && spDef.whirlTarget !== undefined && !viaWhirl) {
    warpRacer(s, mover, spDef.whirlTarget, `Whirl portal ${mover.space} → ${spDef.whirlTarget}`, {
      triggerScooch,
      chain,
      spaceOnly,
      viaWhirl: true,
    });
    return;
  }
  if (spaceOnly) return;

  const othersHere = getActiveUnfinishedRacers(s).filter(
    (o) => o.instanceId !== mover.instanceId && o.space === mover.space
  );

  // 4. Hog steal: stopping on the Hog rider's space steals the Hog!
  if (s.hogHolderInstanceId && s.hogHolderInstanceId !== mover.instanceId) {
    const holder = getRacer(s, s.hogHolderInstanceId);
    if (holder && !holder.eliminated && holder.space === mover.space) {
      s.hogHolderInstanceId = mover.instanceId;
      addLog(s, 'power', `${getRacerDisplayName(s, mover)} stole the Hog (+2 main move) from ${getRacerDisplayName(s, holder)}!`);
    }
  }

  // 5. M.O.U.T.H. chomp if exactly 1 other racer on space
  if (othersHere.length === 1 && hasPower(s, mover, 'mouth')) {
    eliminateRacer(s, othersHere[0], 'chomped by M.O.U.T.H.', mover);
    if (triggerScooch) notifyPowerTriggered(s, mover, 'Chomp');
    if (s.phase !== 'racing') return;
  }

  // 6. Romantic reacts when anyone stops on a space with exactly 1 other racer
  if (othersHere.length === 1) {
    const romantics = findActiveRacersWithPower(s, 'romantic');
    for (const rom of romantics) {
      if (s.phase !== 'racing') break;
      addLog(s, 'power', `Romantic sighs "Ah, Love!" and moves +2!`);
      moveRacer(s, rom, 2, { cause: 'power', triggerScooch: false, chain });
    }
  }

  // The mover may be Romantic herself and have just crossed the line.
  if (mover.eliminated || mover.finishedPlace !== null) return;

  // 7. Baba Yaga mutual trip
  if (othersHere.length > 0) {
    if (hasPower(s, mover, 'baba_yaga')) {
      for (const o of othersHere) {
        if (!o.eliminated) {
          o.tripped = true;
          addLog(s, 'power', `Baba Yaga tripped ${getRacerDisplayName(s, o)}!`);
        }
      }
      if (triggerScooch) notifyPowerTriggered(s, mover, 'Leg It');
    } else {
      const baba = othersHere.find((o) => !o.eliminated && hasPower(s, o, 'baba_yaga'));
      if (baba) {
        mover.tripped = true;
        addLog(s, 'power', `${getRacerDisplayName(s, mover)} tripped on Baba Yaga's space!`);
        if (triggerScooch) notifyPowerTriggered(s, baba, 'Leg It');
      }
    }
  }

  // 8. Hotel charges 1 pt or trips stopper
  const hotels = othersHere.filter((o) => !o.eliminated && hasPower(s, o, 'hotel'));
  for (const hotel of hotels) {
    const stopper = getPlayer(s, mover.ownerId);
    if (stopper && stopper.bronzePoints > 0) {
      addBronze(s, stopper.id, -1, 'paid Hotel stay');
      addBronze(s, hotel.ownerId, 1, 'Hotel room fee');
    } else {
      mover.tripped = true;
      addLog(s, 'power', `${getRacerDisplayName(s, mover)} couldn't pay Hotel and tripped!`);
    }
    if (triggerScooch) notifyPowerTriggered(s, hotel, 'Monopolize');
  }

  // 9. Duelist optional duel prompt (once per turn per racer)
  if (!mover.duelUsedThisTurn && !mover.eliminated && mover.finishedPlace === null) {
    // Earlier powers may have moved someone on: a duel needs both racers on the same space.
    const here = othersHere.filter((o) => !o.eliminated && o.finishedPlace === null && o.space === mover.space);
    const duelist = hasPower(s, mover, 'duelist') ? mover : here.find((o) => hasPower(s, o, 'duelist'));
    if (duelist) {
      const opp = duelist.instanceId === mover.instanceId ? here[0] : mover;
      if (opp && !opp.eliminated) {
        mover.duelUsedThisTurn = true;
        s.promptQueue.push({
          kind: 'reaction_choice',
          actorPlayerId: duelist.ownerId,
          reactionKind: 'duelist',
          sourceInstanceId: duelist.instanceId,
          targetInstanceId: opp.instanceId,
          label: `Shout DUEL! against ${getRacerDisplayName(s, opp)} (roll-off for +2, wins ties)?`,
        });
      }
    }
  }
}

// ============================================================================
// MAIN MOVE MODIFIER COMPUTATION
// ============================================================================

export function computeMainMoveModifier(s: MagicalAthleteState, racer: ActiveRacer): number {
  let mod = s.globalMoveBonus;
  const prog = getTrackProgress(s, racer.space);

  // Blimp
  if (hasPower(s, racer, 'blimp')) {
    mod += prog < getTrackDef(s.trackId).corner2 ? 3 : -1;
  }
  // Coach (anyone on Coach's space gets +1, including Coach)
  const hasCoachHere = getActiveUnfinishedRacers(s).some(
    (o) => o.space === racer.space && hasPower(s, o, 'coach')
  );
  if (hasCoachHere) mod += 1;
  // Gunk (others get -1)
  const gunks = findActiveRacersWithPower(s, 'gunk', racer.instanceId);
  if (gunks.length > 0) mod -= gunks.length;
  // Hare (+2)
  if (hasPower(s, racer, 'hare')) mod += 2;
  // Party Animal (+1 per other racer on Party Animal's space)
  if (hasPower(s, racer, 'party_animal')) {
    const guests = getActiveUnfinishedRacers(s).filter(
      (o) => o.instanceId !== racer.instanceId && o.space === racer.space
    ).length;
    mod += guests;
  }
  // Gloth (-1)
  if (hasPower(s, racer, 'gloth')) mod -= 1;
  // Hog (+2)
  if (s.hogHolderInstanceId === racer.instanceId) mod += 2;
  // Icarus (+3)
  if (hasPower(s, racer, 'icarus')) mod += 3;
  // ⟨NULL⟩ behind this racer (-1)
  const nullBehind = getActiveUnfinishedRacers(s).some((other) => {
    if (other.instanceId === racer.instanceId) return false;
    const otherHasNull =
      (!other.replacedOwnPower && other.racerId === 'null_racer') ||
      other.copiedPowerIds.includes('null_racer');
    return otherHasNull && getTrackProgress(s, other.space) < prog;
  });
  if (nullBehind) mod -= 1;
  // Overtaker (+1 per racer strictly ahead)
  if (hasPower(s, racer, 'overtaker')) {
    const ahead = getActiveUnfinishedRacers(s).filter(
      (o) => o.instanceId !== racer.instanceId && getTrackProgress(s, o.space) > prog
    ).length;
    mod += ahead;
  }
  // Speed Demon (+1 per total point owner currently has)
  if (hasPower(s, racer, 'speed_demon')) {
    const p = getPlayer(s, racer.ownerId);
    if (p) mod += getPlayerTotalPoints(p);
  }
  // Stepdad left-neighbor bonus (+2)
  const rightSeatOfOwner = getRightSeatPlayerId(s, racer.ownerId);
  const stepdads = getActiveUnfinishedRacers(s).filter(
    (o) =>
      o.instanceId !== racer.instanceId &&
      hasPower(s, o, 'stepdad') &&
      o.ownerId === rightSeatOfOwner
  );
  if (stepdads.length > 0) mod += 2 * stepdads.length;

  return mod;
}

// ============================================================================
// GAME CREATION & DRAFT SETUP
// ============================================================================

export function createMagicalAthleteGame(options: {
  players: Array<{ id: string; name: string; isAi: boolean; colorId?: string }>;
  edition?: EditionMode;
  seed?: number | string;
}): MagicalAthleteState {
  const count = Math.max(MIN_PLAYERS, Math.min(MAX_PLAYERS, options.players.length));
  const edition: EditionMode = options.edition ?? 'combined';
  const seed = resolveGameSeed(options.seed);
  const rng = createSeededRng(seed);
  const floatFn = () => rng.next();

  const doubleRacerMode = count === 2;
  const fullPool = shuffleArray(getRacerPoolForEdition(edition), floatFn);
  const twistDeck = shuffleArray(
    TWIST_CARDS.map((t) => t.id),
    floatFn
  );
  const schedule = [...EDITION_META[edition].schedule];

  const players: PlayerState[] = options.players.slice(0, count).map((p, idx) => {
    const color =
      PLAYER_COLORS.find((c) => c.id === p.colorId) ??
      PLAYER_COLORS[idx % PLAYER_COLORS.length];
    return {
      id: p.id,
      name: p.name.trim() || `Player ${idx + 1}`,
      isAi: p.isAi,
      color: color.hex,
      colorLight: color.lightHex,
      emblem: color.emblem,
      handRacerIds: [],
      usedRacerIds: [],
      selectedRacerIds: [],
      selectionLocked: false,
      extraNextRaceIds: [],
      permanentExtraIds: [],
      trophies: [],
      bronzePoints: 0,
    };
  });

  // Draft order: wave 1 snake draft (2 picks per player per wave; 4 picks per player in 2P double-racer variant)
  const picksPerPlayerPerWave = doubleRacerMode ? 4 : 2;
  const poolSize = count * picksPerPlayerPerWave;
  const draftPool = fullPool.splice(0, poolSize);
  const draftOrder = buildSnakeOrder(
    players.map((p) => p.id),
    picksPerPlayerPerWave
  );

  const state: MagicalAthleteState = {
    edition,
    phase: 'draft',
    seed,
    rngState: rng.getState(),
    nextEventId: 1,
    nextCutsceneId: 1,
    nextInstanceId: 1,
    raceNumber: 1,
    totalRaces: TOTAL_RACES,
    trackSchedule: schedule,
    trackId: schedule[0],
    raceDirection: 1,
    doubleRacerMode,
    players,
    racerDeck: fullPool,
    previousWinners: [],
    draftWave: 1,
    draftPool,
    draftOrder,
    draftCursor: 0,
    activeRacers: [],
    turnOrderIds: [],
    turnCursor: 0,
    hogHolderInstanceId: null,
    twistDeck,
    twistTriggered: false,
    activeTwists: [],
    weremouthSpace: null,
    pinataSpaces: [],
    globalMoveBonus: 0,
    seasonFinale: null,
    loopGuard: null,
    preRaceQueue: [],
    turn: null,
    promptQueue: [],
    raceStartBronze: {},
    raceSummaries: [],
    lastRaceSummary: null,
    firstPlaceId: null,
    secondPlaceId: null,
    lastDie: null,
    lastCutscene: null,
    log: [],
    winnerIds: [],
  };

  addLog(
    state,
    'info',
    `Welcome to ${EDITION_META[edition].name}! ${count} players begin the Snake Draft (${
      doubleRacerMode ? '2P Double-Racer variant: 8 racers each!' : '4 racers each'
    }).`
  );

  return state;
}

function buildSnakeOrder(playerIds: string[], picksEach: number): string[] {
  const order: string[] = [];
  for (let round = 0; round < picksEach; round++) {
    if (round % 2 === 0) {
      order.push(...playerIds);
    } else {
      order.push(...[...playerIds].reverse());
    }
  }
  return order;
}

// ============================================================================
// PRE-RACE & TURN ENGINE HELPERS
// ============================================================================

function beginRaceLineup(s: MagicalAthleteState): void {
  const trackId = s.trackSchedule[s.raceNumber - 1] ?? 'mild_mile';
  s.trackId = trackId;
  s.raceDirection = 1;
  s.activeRacers = [];
  s.hogHolderInstanceId = null;
  s.twistTriggered = false;
  s.activeTwists = [];
  s.weremouthSpace = null;
  s.pinataSpaces = [];
  s.globalMoveBonus = 0;
  s.seasonFinale = null;
  s.loopGuard = null;
  s.firstPlaceId = null;
  s.secondPlaceId = null;
  s.turn = null;
  s.promptQueue = [];
  s.preRaceQueue = [];
  s.raceStartBronze = Object.fromEntries(s.players.map((p) => [p.id, p.bronzePoints]));

  // Spawn chosen racers + Re-Runner / Time Imp extra racers
  const makeActive = (owner: PlayerState, racerId: RacerId, isExtra: boolean): ActiveRacer => {
    const inst: ActiveRacer = {
      instanceId: `r_${s.nextInstanceId++}`,
      racerId,
      ownerId: owner.id,
      originalOwnerId: owner.id,
      isExtra,
      space: 0,
      tripped: false,
      eliminated: false,
      finishedPlace: null,
      copiedPowerIds: [],
      copyCatTargetId: null,
      mastermindPickId: null,
      soulmateTargetId: null,
      isWeremouth: false,
      krakenUsed: false,
      fixedDieRoll: null,
      replacedOwnPower: false,
      turnStartSpace: 0,
      duelUsedThisTurn: false,
      bonusTurnCount: 0,
    };
    return inst;
  };

  for (const p of s.players) {
    for (const rid of p.selectedRacerIds) {
      const idx = p.handRacerIds.indexOf(rid);
      if (idx >= 0) p.handRacerIds.splice(idx, 1);
      p.usedRacerIds.push(rid);
      s.activeRacers.push(makeActive(p, rid, false));
    }
    for (const extraId of p.permanentExtraIds) {
      s.activeRacers.push(makeActive(p, extraId, true));
    }
    for (const tempId of p.extraNextRaceIds) {
      s.activeRacers.push(makeActive(p, tempId, true));
    }
    p.extraNextRaceIds = [];
    p.selectedRacerIds = [];
    p.selectionLocked = false;
  }

  // Clockwise from the start player. A player with several racers completes one, then the next.
  const starter = s.raceNumber > 1 ? s.players.findIndex((p) => p.id === s.nextStartPlayerId) : 0;
  const startIdx = starter >= 0 ? starter : (s.raceNumber - 1) % s.players.length;
  const seats = s.players.map((_, i) => s.players[(startIdx + i) % s.players.length]);
  const racersOf = (id: string) => s.activeRacers.filter((r) => r.ownerId === id).map((r) => r.instanceId);
  s.turnOrderIds = seats.flatMap((p) => racersOf(p.id));
  s.orderQueue = seats.filter((p) => racersOf(p.id).length > 1).map((p) => p.id);
  s.nextStartPlayerId = null;
  s.turnCursor = 0;

  addLog(
    s,
    'info',
    `Race ${s.raceNumber} on ${getTrackDef(trackId).name}! Gold: ${getGoldPointsForRace(
      s.raceNumber
    )} pts • Silver: ${getSilverPointsForRace(s.raceNumber)} pts.`
  );

  applyStartOfRacePowers(s, s.activeRacers);
  s.phase = 'pre_race';
  advancePreRaceQueue(s);
}

/** Start-of-race powers: at a normal race start, and again for the Season Finale's two racers. */
function applyStartOfRacePowers(s: MagicalAthleteState, racers: ActiveRacer[]): void {
  for (const r of racers) {
    if (r.racerId === 'sisyphus') {
      addBronze(s, r.ownerId, 4, 'Sisyphus starting chips');
    }
    if (r.racerId === 'nepo_baby') {
      const c1 = getTrackDef(s.trackId).corner1;
      r.space = s.raceDirection === 1 ? c1 : 30 - c1;
      r.turnStartSpace = r.space;
      addLog(s, 'power', `Nepo Baby starts on the First Corner (space ${r.space})!`);
    }
    if (r.racerId === 'hog_knight') {
      s.hogHolderInstanceId = r.instanceId;
      addLog(s, 'power', `Hog Knight mounts the Hog (+2 main move)!`);
    }
    if (
      r.racerId === 'egg' ||
      (r.racerId === 'twin' && s.previousWinners.length > 0) ||
      r.racerId === 'soulmate' ||
      r.racerId === 'understudy'
    ) {
      s.preRaceQueue.push(r.instanceId);
    }
  }
}

function advancePreRaceQueue(s: MagicalAthleteState): void {
  const orderPlayer = s.orderQueue?.shift();
  if (orderPlayer) {
    s.promptQueue.push({
      kind: 'racer_order',
      actorPlayerId: orderPlayer,
      chosenInstanceIds: [],
      optionInstanceIds: s.turnOrderIds.filter((id) => getRacer(s, id)?.ownerId === orderPlayer),
    });
    return;
  }
  while (s.preRaceQueue.length > 0) {
    const instId = s.preRaceQueue.shift()!;
    const r = getRacer(s, instId);
    if (!r) continue;
    if (r.racerId === 'egg') {
      const options: RacerId[] = [];
      for (let i = 0; i < 3 && s.racerDeck.length > 0; i++) {
        options.push(s.racerDeck.shift()!);
      }
      if (options.length > 0) {
        s.promptQueue.push({
          kind: 'egg_pick',
          actorPlayerId: r.ownerId,
          racerInstanceId: r.instanceId,
          options,
        });
        return;
      }
    } else if (r.racerId === 'twin' && s.previousWinners.length > 0) {
      s.promptQueue.push({
        kind: 'twin_pick',
        actorPlayerId: r.ownerId,
        racerInstanceId: r.instanceId,
        options: [...s.previousWinners],
      });
      return;
    } else if (r.racerId === 'soulmate') {
      const opps = s.activeRacers
        .filter((o) => o.ownerId !== r.ownerId && !o.eliminated)
        .map((o) => o.instanceId);
      if (opps.length > 0) {
        s.promptQueue.push({
          kind: 'soulmate_pick',
          actorPlayerId: r.ownerId,
          racerInstanceId: r.instanceId,
          targetInstanceIds: opps,
        });
        return;
      }
    } else if (r.racerId === 'understudy') {
      const opps = s.activeRacers
        .filter((o) => o.ownerId !== r.ownerId && !o.eliminated)
        .map((o) => o.instanceId);
      if (opps.length > 0) {
        s.promptQueue.push({
          kind: 'understudy_pick',
          actorPlayerId: r.ownerId,
          racerInstanceId: r.instanceId,
          targetInstanceIds: opps,
        });
        return;
      }
    }
  }

  // All pre-race prompts finished -> begin racing!
  s.phase = 'racing';
  beginCurrentTurn(s);
}

function findCursorRacer(s: MagicalAthleteState): ActiveRacer | undefined {
  // Find next active unfinished racer
  let guard = 0;
  while (guard < s.turnOrderIds.length + 2) {
    guard++;
    const cid = s.turnOrderIds[s.turnCursor % s.turnOrderIds.length];
    const r = getRacer(s, cid);
    if (r && !r.eliminated && r.finishedPlace === null) break;
    s.turnCursor = (s.turnCursor + 1) % s.turnOrderIds.length;
    if (guard > s.turnOrderIds.length) return undefined;
  }
  return getRacer(s, s.turnOrderIds[s.turnCursor % s.turnOrderIds.length]);
}

/** Same position with nothing random in between: warn the 2nd time, end the race the 3rd. */
const LOOP_REPEATS_TO_END = 3;
/** Backstop for loops where dice are still rolled but cannot change anything. */
const LOOP_TOTAL_TO_END = 40;

function hashPosition(s: MagicalAthleteState, racerId: string): string {
  const text = JSON.stringify([
    racerId,
    s.turnCursor,
    s.turnOrderIds,
    // Where the racer's last turn began is bookkeeping, not part of the position.
    s.activeRacers.map((r) => ({ ...r, turnStartSpace: 0 })),
    s.hogHolderInstanceId,
    s.weremouthSpace,
    s.pinataSpaces,
    s.activeTwists,
    s.globalMoveBonus,
    s.raceDirection,
  ]);
  // Two independent 32-bit hashes, so different positions never realistically collide.
  let a = 0x811c9dc5;
  let b = 5381;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = (Math.imul(b, 33) + c) >>> 0;
  }
  return `${a.toString(36)}-${b.toString(36)}`;
}

/**
 * Rulebook: play a loop through once, then stop; if no one can finish, the race ends and no one
 * gets the remaining points. Players may still have a way out (such as Rocket Scientist's double),
 * so the first repeat only warns. Returns true when the race is over.
 */
function endRaceIfLooping(s: MagicalAthleteState, racerId: string): boolean {
  let guard = s.loopGuard;
  if (!guard) guard = s.loopGuard = { rngState: s.rngState, exact: {}, total: {}, repeating: false };
  if (guard.rngState !== s.rngState) {
    guard.rngState = s.rngState;
    guard.exact = {};
  }
  const key = hashPosition(s, racerId);
  const exact = (guard.exact[key] ?? 0) + 1;
  const total = (guard.total[key] ?? 0) + 1;
  guard.exact[key] = exact;
  guard.total[key] = total;
  if (exact >= LOOP_REPEATS_TO_END || total >= LOOP_TOTAL_TO_END) {
    addLog(
      s,
      'podium',
      '🔁 The race is stuck in a loop, so it ends here. Racers who already finished keep their points; no one gets the rest.'
    );
    concludeRace(s, null, true);
    return true;
  }
  if (exact === 2 && !guard.repeating) {
    addLog(s, 'hazard', '🔁 The race is repeating itself. If nothing changes, it ends after one more time round.');
  }
  guard.repeating = exact > 1 || total >= LOOP_TOTAL_TO_END / 4;
  return false;
}

/**
 * Starts the turn of the racer at the turn cursor. `extraTurnRacerId` starts an extra turn
 * for that racer instead, leaving the cursor where it is so clockwise order resumes from
 * the same player afterwards.
 */
function beginCurrentTurn(s: MagicalAthleteState, extraTurnRacerId?: string): void {
  if (s.phase !== 'racing') return;
  if (s.promptQueue.length > 0) return;

  const bonusRacer = getRacer(s, extraTurnRacerId);
  const racer =
    bonusRacer && !bonusRacer.eliminated && bonusRacer.finishedPlace === null ? bonusRacer : findCursorRacer(s);
  if (!racer) {
    concludeRace(s, null);
    return;
  }
  if (endRaceIfLooping(s, racer.instanceId)) return;

  s.turn = {
    activeRacerId: racer.instanceId,
    mainMoveRolled: false,
    mainMoveValue: null,
    lastDieRoll: null,
    rawRollDice: [],
    rerollsUsed: 0,
    usedDicemongerReroll: false,
    usedCriticReroll: false,
    rocketDoubled: false,
    alchemistUsed: false,
    geniusPrediction: null,
    showOffActive: false,
    showOffRunningTotal: 0,
    showOffLastRoll: 0,
    skippedMainMove: false,
    extraTurnGranted: false,
    skipperNextInstanceId: null,
    chainDepth: 0,
    awaitingRollResolution: false,
    startOfTurnDone: false,
    usedCheerleader: false,
    usedHypnotist: false,
    usedThirdWheel: false,
    usedKingtripper: false,
    usedTail: false,
    usedDiva: false,
    usedMastermind: false,
    usedSwapMeet: false,
  };
  racer.turnStartSpace = racer.space;
  racer.duelUsedThisTurn = false;

  // Copy Cat tied-leader choice prompt if needed
  if (hasPower(s, racer, 'copy_cat')) {
    const leaders = getLeadRacers(s, racer.instanceId);
    if (leaders.length > 1 && !leaders.some((l) => l.instanceId === racer.copyCatTargetId)) {
      s.promptQueue.push({
        kind: 'copy_cat_pick',
        actorPlayerId: racer.ownerId,
        racerInstanceId: racer.instanceId,
        tiedLeaderIds: leaders.map((l) => l.instanceId),
      });
      return;
    }
  }

  runStartOfTurnTriggers(s);
}

/** Tripped, so it skips its next main move (Penguin doubles its roll instead). */
function mustStandUp(s: MagicalAthleteState, racer: ActiveRacer): boolean {
  return racer.tripped && !hasPower(s, racer, 'penguin');
}

/** A trip only costs the main move: start-of-turn and before-move powers have already had their say. */
function standUpInsteadOfMoving(s: MagicalAthleteState, racer: ActiveRacer): void {
  if (!s.turn) return;
  racer.tripped = false;
  s.turn.skippedMainMove = true;
  addLog(s, 'hazard', `${getRacerDisplayName(s, racer)} stands up from being Tripped and skips the main move.`);
  endCurrentTurn(s);
}

function runStartOfTurnTriggers(s: MagicalAthleteState): void {
  if (s.phase !== 'racing' || !s.turn) return;
  if (s.turn.startOfTurnDone) {
    offerPreRollOrWait(s);
    return;
  }
  const racer = getRacer(s, s.turn.activeRacerId);
  if (!racer || racer.eliminated || racer.finishedPlace !== null) {
    endCurrentTurn(s);
    return;
  }

  // 1. Speed Demon self-elimination if 4+ spaces ahead of every other active racer
  if (hasPower(s, racer, 'speed_demon')) {
    const others = getActiveUnfinishedRacers(s).filter((o) => o.instanceId !== racer.instanceId);
    if (others.length > 0) {
      const myP = getTrackProgress(s, racer.space);
      const nextBest = Math.max(...others.map((o) => getTrackProgress(s, o.space)));
      if (myP - nextBest >= 4) {
        eliminateRacer(s, racer, 'Terminal Velocity (4+ spaces in the lead!)', racer);
        if (s.phase === 'racing') endCurrentTurn(s);
        return;
      }
    }
  }

  // 2. Spoilsport cancels race if all others are 5+ spaces ahead
  if (hasPower(s, racer, 'spoilsport')) {
    const others = getActiveUnfinishedRacers(s).filter((o) => o.instanceId !== racer.instanceId);
    if (others.length > 0) {
      const myP = getTrackProgress(s, racer.space);
      const worstOther = Math.min(...others.map((o) => getTrackProgress(s, o.space)));
      if (worstOther - myP >= 5) {
        addBronze(s, racer.ownerId, 3, 'Spoilsport cried foul');
        concludeRace(s, racer.instanceId);
        return;
      }
    }
  }

  // 3. Lovable Loser (+1 pt if alone in last)
  if (hasPower(s, racer, 'lovable_loser')) {
    const lasts = getLastRacers(s);
    if (lasts.length === 1 && lasts[0].instanceId === racer.instanceId) {
      addBronze(s, racer.ownerId, 1, "Lovable Loser (alone in last!)");
      notifyPowerTriggered(s, racer, "D'aww");
    }
  }
  if (raceEnded(s)) return;

  // 4. Soulmate auto-warp if within 5 spaces of linked racer
  if (hasPower(s, racer, 'soulmate') && racer.soulmateTargetId) {
    const target = getRacer(s, racer.soulmateTargetId);
    if (target && !target.eliminated && target.finishedPlace === null) {
      const dist = Math.abs(target.space - racer.space);
      if (dist > 0 && dist <= 5) {
        warpRacer(s, racer, target.space, `Soulmate warped to ${getRacerDisplayName(s, target)}`);
        notifyPowerTriggered(s, racer, 'Twin Flame');
        if (s.phase !== 'racing') return;
      }
    }
  }

  // 5. Party Animal pulls all other active racers 1 space toward Party Animal
  if (hasPower(s, racer, 'party_animal')) {
    // Everyone moves at the same time, so work out who is pulled before anyone moves.
    const pulled = getActiveUnfinishedRacers(s).filter(
      (o) => o.instanceId !== racer.instanceId && o.space !== racer.space
    );
    const chain: LandingChain = new Set();
    addLog(s, 'power', `Party Animal pulls all racers 1 space closer!`);
    for (const o of pulled) {
      if (o.space !== racer.space) {
        const dir = o.space < racer.space ? 1 : -1;
        moveRacer(s, o, dir * s.raceDirection, {
          cause: 'power',
          triggerScooch: false,
          chain,
          spaceOnly: pulled.length > 1,
        });
      }
      if (raceEnded(s)) return;
    }
    notifyPowerTriggered(s, racer, 'Animal Magnetism');
    if (raceEnded(s)) return;
  }

  // 6. Diva auto-swap (if unique target; if tied, offer choice in pre_roll!)
  if (hasPower(s, racer, 'diva') && !s.turn.usedDiva) {
    const lasts = getLastRacers(s);
    const isLast = lasts.some((l) => l.instanceId === racer.instanceId);
    const pool = isLast ? getLeadRacers(s, racer.instanceId) : getLastRacers(s, racer.instanceId);
    if (pool.length === 1) {
      const t = pool[0];
      s.turn.usedDiva = true;
      addLog(
        s,
        'power',
        `Diva cried "Quelle Dramatique!" and swapped spaces with ${getRacerDisplayName(s, t)} (${racer.space} ↔ ${t.space})!`
      );
      swapSpaces(s, racer, t);
      notifyPowerTriggered(s, racer, 'Quelle Dramatique!');
      if (raceEnded(s)) return;
    }
  }

  // 7. Mastermind prediction on first turn
  if (hasPower(s, racer, 'mastermind') && !racer.mastermindPickId && !s.turn.usedMastermind) {
    const targets = getActiveUnfinishedRacers(s)
      .filter((o) => o.instanceId !== racer.instanceId)
      .map((o) => o.instanceId);
    if (targets.length > 0) {
      s.turn.startOfTurnDone = true;
      s.promptQueue.push({
        kind: 'mastermind_pick',
        actorPlayerId: racer.ownerId,
        racerInstanceId: racer.instanceId,
        targetInstanceIds: targets,
      });
      return;
    }
  }

  // 8. Hare alone in lead skips main move
  if (hasPower(s, racer, 'hare')) {
    const leads = getLeadRacers(s);
    if (leads.length === 1 && leads[0].instanceId === racer.instanceId) {
      addLog(s, 'power', `Hare naps alone in the lead (Hubris) and skips main move!`);
      notifyPowerTriggered(s, racer, 'Hubris');
      if (raceEnded(s)) return;
      s.turn.startOfTurnDone = true;
      s.turn.skippedMainMove = true;
      racer.tripped = false; // the skipped main move is the one a trip would have cost
      endCurrentTurn(s);
      return;
    }
  }

  s.turn.startOfTurnDone = true;
  offerPreRollOrWait(s);
}

function buildPreRollPrompt(
  s: MagicalAthleteState,
  racer: ActiveRacer
): Extract<PendingPrompt, { kind: 'pre_roll' }> {
  const activeOthers = getActiveUnfinishedRacers(s).filter((o) => o.instanceId !== racer.instanceId);
  const myProg = getTrackProgress(s, racer.space);
  // While tripped there is no main move to replace or predict; before-move powers still work.
  const canMove = !mustStandUp(s, racer);

  // Spaces with exactly 2 active racers (for Third Wheel)
  const counts = new Map<number, number>();
  for (const r of getActiveUnfinishedRacers(s)) {
    if (r.space === 0 || r.space === 30) continue;
    counts.set(r.space, (counts.get(r.space) ?? 0) + 1);
  }
  const thirdWheelSpaces = Array.from(counts.entries())
    .filter(([sp, c]) => c === 2 && sp !== racer.space)
    .map(([sp]) => sp);

  const someoneWithin1 = activeOthers.some((o) => Math.abs(o.space - racer.space) <= 1);
  const leadTargets = getLeadRacers(s, racer.instanceId).map((l) => l.instanceId);
  const hasAhead = activeOthers.some((o) => getTrackProgress(s, o.space) > myProg);

  const divaLasts = getLastRacers(s);
  const divaIsLast = divaLasts.some((l) => l.instanceId === racer.instanceId);
  const divaPool = divaIsLast ? getLeadRacers(s, racer.instanceId) : getLastRacers(s, racer.instanceId);
  const canDivaTie = hasPower(s, racer, 'diva') && !s.turn?.usedDiva && divaPool.length > 1;

  return {
    kind: 'pre_roll',
    actorPlayerId: racer.ownerId,
    racerInstanceId: racer.instanceId,
    ...(canMove ? {} : { standUp: true }),
    canLegs: canMove && hasPower(s, racer, 'legs'),
    canMole: canMove && hasPower(s, racer, 'mole') && !someoneWithin1,
    canFlipFlop: canMove && hasPower(s, racer, 'flip_flop') && activeOthers.length > 0,
    flipFlopTargets: activeOthers.map((o) => o.instanceId),
    canCheerleader: hasPower(s, racer, 'cheerleader') && !s.turn?.usedCheerleader && activeOthers.length > 0,
    canHypnotist: hasPower(s, racer, 'hypnotist') && !s.turn?.usedHypnotist && activeOthers.length > 0,
    hypnotistTargets: activeOthers.map((o) => o.instanceId),
    canThirdWheel: hasPower(s, racer, 'third_wheel') && !s.turn?.usedThirdWheel && thirdWheelSpaces.length > 0,
    thirdWheelSpaces,
    canGenius: canMove && hasPower(s, racer, 'genius') && s.turn?.geniusPrediction === null,
    geniusPrediction: s.turn?.geniusPrediction ?? null,
    canKingtripper: hasPower(s, racer, 'kingtripper') && !s.turn?.usedKingtripper && leadTargets.length > 0,
    kingtripperTargets: leadTargets,
    canKraken: hasPower(s, racer, 'kraken') && !racer.krakenUsed && activeOthers.length > 0,
    canTail: hasPower(s, racer, 'tail') && !s.turn?.usedTail && hasAhead,
    canCheatah: canMove && hasPower(s, racer, 'cheatah'),
    canDivaTie,
    divaTargets: canDivaTie ? divaPool.map((d) => d.instanceId) : [],
  };
}

function offerPreRollOrWait(s: MagicalAthleteState): void {
  if (s.phase !== 'racing' || !s.turn) return;
  // Drop the pre-roll prompt that was just answered first: if the racer is gone (e.g. M.O.U.T.H.
  // chomped the Cheerleader during Rah Rah), a stale prompt would block the next turn forever and
  // keep re-offering a power that was already used.
  s.promptQueue = s.promptQueue.filter((p) => p.kind !== 'pre_roll');
  // A power just set off someone else's decision (such as a duel): settle that first.
  // resumeAfterPrompt comes back here afterwards.
  if (s.promptQueue.length > 0) return;
  const racer = getRacer(s, s.turn.activeRacerId);
  if (!racer || racer.eliminated || racer.finishedPlace !== null) {
    endCurrentTurn(s);
    return;
  }
  const prompt = buildPreRollPrompt(s, racer);
  const hasPowerLeft =
    prompt.canCheerleader ||
    prompt.canHypnotist ||
    prompt.canThirdWheel ||
    prompt.canKingtripper ||
    prompt.canKraken ||
    prompt.canTail ||
    prompt.canDivaTie;
  if (prompt.standUp && !hasPowerLeft) {
    standUpInsteadOfMoving(s, racer);
    return;
  }
  s.promptQueue.push(prompt);
}

function executeMainMoveRoll(s: MagicalAthleteState, isReroll = false): void {
  if (s.phase !== 'racing' || !s.turn) return;
  const racer = getRacer(s, s.turn.activeRacerId);
  if (!racer || racer.eliminated) {
    endCurrentTurn(s);
    return;
  }
  if (!s.turn.mainMoveRolled && mustStandUp(s, racer)) {
    standUpInsteadOfMoving(s, racer);
    return;
  }

  // Handle Mr. Dice Guy (rolls 6 dice, picks duplicate!)
  if (hasPower(s, racer, 'mr_dice_guy') && lockedDie(racer) === null) {
    const dice = Array.from({ length: 6 }, () => rollDieForRacer(s, racer));
    const counts = new Map<number, number>();
    for (const d of dice) counts.set(d, (counts.get(d) ?? 0) + 1);
    const dupes = Array.from(counts.entries())
      .filter(([, c]) => c >= 2)
      .map(([v]) => v)
      .sort((a, b) => b - a);
    recordDie(
      s,
      dupes[0] ?? 0,
      getRacerDisplayName(s, racer),
      `Mr. Dice Guy rolled [${dice.join(', ')}]`,
      dupes.length > 0 ? 'good' : 'bad',
      dice
    );
    addLog(s, 'roll', `Mr. Dice Guy rolled 6 dice: [${dice.join(', ')}].`);
    if (dupes.length === 0) {
      addLog(s, 'hazard', `No duplicates! Mr. Dice Guy moves 0 spaces.`);
      s.turn.mainMoveRolled = true;
      s.turn.mainMoveValue = 0;
      endCurrentTurn(s);
      return;
    }
    s.turn.rawRollDice = dice;
    s.turn.mainMoveRolled = true;
    s.turn.lastDieRoll = dupes[0];
    s.promptQueue.push(buildPostRollPrompt(s, racer, dupes[0], dupes, dice));
    return;
  }

  // Party Pooper forces all rolled 6s to be rerolled (+1 per rerolled 6!)
  let roll = rollDieForRacer(s, racer);
  let partyRerolls = 0;
  const partyPoopers = findActiveRacersWithPower(s, 'party_pooper', racer.instanceId);
  // A locked die (Randomness Has Randomly Ceased) would just roll the same 6 again.
  if (lockedDie(racer) === null && partyPoopers.length > 0) {
    while (roll === 6 && partyRerolls < MAX_PARTY_POOPER_REROLLS && !isStunned(s, racer)) {
      partyRerolls++;
      addLog(s, 'power', `Party Pooper cries "Noise Complaint!" — 6 must be rerolled!`);
      for (const pp of partyPoopers) {
        if (s.phase !== 'racing') break;
        moveRacer(s, pp, 1, { cause: 'power', triggerScooch: false });
      }
      if (raceEnded(s)) return;
      roll = rollDieForRacer(s, racer);
    }
  }

  s.turn.mainMoveRolled = true;
  s.turn.lastDieRoll = roll;
  s.turn.rawRollDice = [roll];
  recordDie(
    s,
    roll,
    getRacerDisplayName(s, racer),
    isReroll ? `Rerolled ${roll}` : `Rolled ${roll}`,
    roll >= 5 ? 'good' : roll === 1 ? 'bad' : 'normal'
  );
  addLog(
    s,
    'roll',
    `${getRacerDisplayName(s, racer)} ${isReroll ? 'rerolled' : 'rolled'} a ${roll}!`
  );

  // Check Critic interrupt (only once per turn, only if Critic is behind this racer!)
  if (!s.turn.usedCriticReroll && !isReroll && lockedDie(racer) === null) {
    const myProg = getTrackProgress(s, racer.space);
    const critic = getActiveUnfinishedRacers(s).find(
      (o) =>
        o.instanceId !== racer.instanceId &&
        hasPower(s, o, 'critic') &&
        getTrackProgress(s, o.space) < myProg
    );
    if (critic) {
      s.promptQueue.unshift({
        kind: 'critic_interrupt',
        actorPlayerId: critic.ownerId,
        criticInstanceId: critic.instanceId,
        targetRacerInstanceId: racer.instanceId,
        roll,
      });
      return;
    }
  }

  // Trigger Show-Off start tracking
  if (hasPower(s, racer, 'show_off')) {
    s.turn.showOffActive = true;
    s.turn.showOffRunningTotal = roll;
    s.turn.showOffLastRoll = roll;
  }

  const prompt = buildPostRollPrompt(s, racer, roll);
  // Auto-resolve only if zero optional post-roll decisions exist — wait: AGENTS.md prefers showing Confirm or fast clean resolution?
  // For Magical Athlete rolling dice, showing post_roll only when choices exist (or offering a clean confirm button) keeps pacing brisk!
  const hasChoices =
    prompt.rerollsLeft > 0 ||
    prompt.dicemongerAvailable ||
    prompt.canAlchemist ||
    prompt.canRocketDouble ||
    prompt.canShowOff;

  if (hasChoices) {
    s.promptQueue.push(prompt);
  } else {
    commitMainMoveWithRoll(s, racer, roll);
  }
}

function buildPostRollPrompt(
  s: MagicalAthleteState,
  racer: ActiveRacer,
  roll: number,
  mrDiceChoices?: number[],
  rawDice?: number[]
): Extract<PendingPrompt, { kind: 'post_roll' }> {
  // A locked die (Randomness Has Randomly Ceased) rerolls to the same number, so no reroll offers.
  const locked = lockedDie(racer) !== null;
  const maxMagician = hasPower(s, racer, 'magician') && !locked ? 2 : 0;
  const rerollsUsed = s.turn?.rerollsUsed ?? 0;
  const rerollsLeft = Math.max(0, maxMagician - rerollsUsed);
  const dicemongers = findActiveRacersWithPower(s, 'dicemonger', racer.instanceId);
  const dicemongerAvailable = dicemongers.length > 0 && !s.turn?.usedDicemongerReroll && !locked;
  const canAlchemist = hasPower(s, racer, 'alchemist') && (roll === 1 || roll === 2) && !s.turn?.alchemistUsed;
  const canRocketDouble = hasPower(s, racer, 'rocket_scientist') && !s.turn?.rocketDoubled;
  const canShowOff = hasPower(s, racer, 'show_off') && Boolean(s.turn?.showOffActive) && !locked;

  return {
    kind: 'post_roll',
    actorPlayerId: racer.ownerId,
    racerInstanceId: racer.instanceId,
    roll,
    rawDice,
    rerollsLeft,
    dicemongerAvailable,
    canAlchemist,
    canRocketDouble,
    canShowOff,
    showOffRunningTotal: s.turn?.showOffRunningTotal ?? roll,
    showOffLastRoll: s.turn?.showOffLastRoll ?? roll,
    criticOptions: [],
    criticUsed: Boolean(s.turn?.usedCriticReroll),
    mrDiceChoices,
    canConfirm: true,
    predictedGenius: s.turn?.geniusPrediction ?? null,
  };
}

function commitMainMoveWithRoll(
  s: MagicalAthleteState,
  racer: ActiveRacer,
  rawRoll: number
): void {
  if (s.phase !== 'racing' || !s.turn) return;
  if (racer.eliminated || racer.finishedPlace !== null) {
    endCurrentTurn(s);
    return;
  }

  // Genius prediction check
  if (s.turn.geniusPrediction !== null && s.turn.geniusPrediction === rawRoll) {
    s.turn.extraTurnGranted = true;
    addLog(s, 'power', `Genius correctly predicted ${rawRoll}! Extra turn granted!`);
    notifyPowerTriggered(s, racer, 'Think Good');
  }

  // Skipper (anyone rolling a 1)
  if (rawRoll === 1) {
    const skipper = findActiveRacersWithPower(s, 'skipper', racer.instanceId)[0];
    if (skipper) {
      s.turn.skipperNextInstanceId = skipper.instanceId;
      addLog(s, 'power', `Skipper (Salty Dog) jumps next in turn order!`);
      notifyPowerTriggered(s, skipper, 'Salty Dog');
    }
  }

  // Lackey (another racer rolling a 6)
  if (rawRoll === 6) {
    const lackeys = findActiveRacersWithPower(s, 'lackey', racer.instanceId);
    for (const lk of lackeys) {
      if (s.phase !== 'racing') break;
      addLog(s, 'power', `Lackey cheers the 6 and moves +2!`);
      moveRacer(s, lk, 2, { cause: 'power', triggerScooch: false });
    }
  }
  if (raceEnded(s)) return;

  // Icarus rolling a 6 is eliminated!
  if (rawRoll === 6 && hasPower(s, racer, 'icarus')) {
    eliminateRacer(s, racer, 'flew too close to the sun (rolled 6!)', racer);
    if (s.phase === 'racing') endCurrentTurn(s);
    return;
  }

  // Sisyphus rolling a 6 warps to Start and loses 1 Bronze chip
  if (rawRoll === 6 && hasPower(s, racer, 'sisyphus')) {
    addBronze(s, racer.ownerId, -1, 'Sisyphus boulder slipped on a 6');
    warpRacer(s, racer, getStartSpace(s), 'Sisyphus rolled a 6');
    notifyPowerTriggered(s, racer, "Keep Rollin'");
    endCurrentTurn(s);
    return;
  }

  // Inchworm cancels another racer's rolled 1!
  if (rawRoll === 1) {
    const inchworms = findActiveRacersWithPower(s, 'inchworm', racer.instanceId);
    if (inchworms.length > 0) {
      addLog(s, 'power', `Inchworm interrupts ${getRacerDisplayName(s, racer)}'s rolled 1 — move skipped!`);
      for (const iw of inchworms) {
        if (s.phase !== 'racing') break;
        moveRacer(s, iw, 1, { cause: 'power', triggerScooch: false });
      }
      endCurrentTurn(s);
      return;
    }
  }

  // Bite Mark transforms into W.E.R.E.M.O.U.T.H. on 1 or 2!
  if ((rawRoll === 1 || rawRoll === 2) && hasPower(s, racer, 'bite_mark') && !racer.isWeremouth) {
    racer.isWeremouth = true;
    addLog(s, 'power', `HUUAARRGGHHH!!!! Bite Mark transformed into W.E.R.E.M.O.U.T.H.!`);
    notifyPowerTriggered(s, racer, 'Huuaarrgghhhh!!!!');
  }

  // Mush gains a random racer power on 1 or 2!
  if ((rawRoll === 1 || rawRoll === 2) && hasPower(s, racer, 'mush') && s.racerDeck.length > 0) {
    const gained = s.racerDeck.shift()!;
    racer.copiedPowerIds.push(gained);
    addLog(s, 'power', `Mush absorbed ${getRacerDef(gained).name}'s power (${getRacerDef(gained).powerName})!`);
    notifyPowerTriggered(s, racer, 'Globster Mash');
  }

  if (raceEnded(s)) return;

  // Nemesis reaction check for other racers (auto-resolved deterministically for speed? No — explicit prompt!)
  const nemeses = findActiveRacersWithPower(s, 'nemesis', racer.instanceId);
  for (const nem of nemeses) {
    s.promptQueue.push({
      kind: 'reaction_choice',
      actorPlayerId: nem.ownerId,
      reactionKind: 'nemesis',
      sourceInstanceId: nem.instanceId,
      matchedRoll: rawRoll,
      label: `Roll Grudge Match die to try matching ${getRacerDisplayName(s, racer)}'s ${rawRoll}?`,
    });
  }

  // Magical Athlete roll table!
  if (hasPower(s, racer, 'magical_athlete')) {
    resolveMagicalAthleteTable(s, racer, rawRoll);
    if (s.phase === 'racing' && s.promptQueue.length === 0) {
      endCurrentTurn(s);
    }
    return;
  }

  // Compute signed main move distance
  let dist = s.turn.showOffActive ? s.turn.showOffRunningTotal : rawRoll;
  if (s.turn.alchemistUsed && (rawRoll === 1 || rawRoll === 2)) {
    dist = 4;
  }
  if (s.turn.rocketDoubled) {
    dist *= 2;
  }
  if (hasPower(s, racer, 'penguin') && racer.tripped) {
    racer.tripped = false;
    dist *= 2;
    addLog(s, 'power', `Penguin slides on Tummy Time! Roll doubled to ${dist}!`);
  }

  const mod = computeMainMoveModifier(s, racer);
  let finalDist = dist + mod;

  // Blunderdog: last place triples roll; otherwise moves backwards!
  if (hasPower(s, racer, 'blunderdog')) {
    const lasts = getLastRacers(s);
    const inLast = lasts.some((l) => l.instanceId === racer.instanceId);
    if (inLast) {
      finalDist = dist * 3 + mod;
      addLog(s, 'power', `Blunderdog is in last place! Blundertrail TRIPLES roll to ${finalDist}!`);
    } else {
      finalDist = -Math.max(1, dist);
      addLog(s, 'power', `Blunderdog isn't in last — moves BACKWARDS ${Math.abs(finalDist)}!`);
    }
  } else {
    finalDist = Math.max(0, finalDist);
  }

  // Le Saboteur reverses other racers rolling a 3!
  const saboteurs = findActiveRacersWithPower(s, 'le_saboteur', racer.instanceId);
  if (rawRoll === 3 && saboteurs.length > 0 && finalDist > 0) {
    finalDist = -finalDist;
    addLog(s, 'power', `Le Saboteur cried "Trois Revoir!" — ${getRacerDisplayName(s, racer)} moves backwards ${Math.abs(finalDist)}!`);
    notifyPowerTriggered(s, saboteurs[0], 'Trois Revoir');
    if (raceEnded(s)) return;
  }

  // Twist #6: No Running by the Scrying Pool (6+ main move eliminates!)
  if (s.activeTwists.includes('scrying_pool') && finalDist >= 6) {
    eliminateRacer(s, racer, `ran ${finalDist} spaces by the Scrying Pool!`);
    if (s.phase === 'racing') endCurrentTurn(s);
    return;
  }

  s.turn.mainMoveValue = finalDist;

  // Check Suckerfish riding along before moving!
  const suckers = getActiveUnfinishedRacers(s).filter(
    (o) => o.instanceId !== racer.instanceId && o.space === racer.space && hasPower(s, o, 'suckerfish')
  );
  if (suckers.length > 0 && finalDist !== 0) {
    for (const sk of suckers) {
      s.promptQueue.push({
        kind: 'reaction_choice',
        actorPlayerId: sk.ownerId,
        reactionKind: 'suckerfish',
        sourceInstanceId: sk.instanceId,
        targetInstanceId: racer.instanceId,
        moveDelta: finalDist,
        label: `Ride along with ${getRacerDisplayName(s, racer)} (${finalDist > 0 ? `+${finalDist}` : finalDist} spaces)?`,
      });
    }
  }

  moveRacer(s, racer, finalDist, {
    cause: 'main',
    weremouthPassElim: racer.isWeremouth,
  });

  if (s.phase === 'racing' && s.turn?.rocketDoubled && !racer.eliminated && racer.finishedPlace === null) {
    racer.tripped = true;
    addLog(s, 'hazard', `Rocket Scientist tripped after Kablooey boost!`);
  }

  if (s.phase === 'racing' && s.promptQueue.length === 0) {
    endCurrentTurn(s);
  }
}

/** Warps racers to one space at the same moment (Magical Athlete's 2, Kraken). */
function warpAllTo(s: MagicalAthleteState, racers: ActiveRacer[], space: number, reason: string): void {
  const arriving = racers.filter((r) => r.space !== space);
  if (arriving.length === 1) {
    warpRacer(s, arriving[0], space, reason);
    return;
  }
  for (const r of arriving) {
    r.space = space;
    addLog(s, 'power', `${getRacerDisplayName(s, r)} warped to space ${space} (${reason}).`);
  }
  const chain: LandingChain = new Set();
  for (const r of arriving) applyHugeBabyBump(s, r, chain);
  landTogether(s, arriving, chain);
}

function resolveMagicalAthleteTable(s: MagicalAthleteState, racer: ActiveRacer, roll: number): void {
  addLog(s, 'power', `Magical Athlete rolls ${roll} on the Wild Table!`);
  const mod = computeMainMoveModifier(s, racer);
  switch (roll) {
    case 1:
      moveRacer(s, racer, Math.max(0, 7 + mod), { cause: 'main' });
      break;
    case 2: {
      const lasts = getLastRacers(s, racer.instanceId);
      warpAllTo(s, lasts, racer.space, 'Magical Athlete rolled 2');
      break;
    }
    case 3: {
      const targets = getActiveUnfinishedRacers(s)
        .filter((o) => o.instanceId !== racer.instanceId)
        .map((o) => o.instanceId);
      if (targets.length === 1) {
        const t = getRacer(s, targets[0])!;
        warpRacer(s, racer, t.space, 'Magical Athlete rolled 3');
        if (raceEnded(s) || t.eliminated) return;
        t.tripped = true;
        addLog(s, 'power', `${getRacerDisplayName(s, t)} was tripped!`);
      } else if (targets.length > 1) {
        s.promptQueue.push({
          kind: 'magical_athlete_target',
          actorPlayerId: racer.ownerId,
          racerInstanceId: racer.instanceId,
          targetInstanceIds: targets,
        });
      }
      break;
    }
    case 4:
      moveRacer(s, racer, Math.max(0, 4 + mod), { cause: 'main' });
      if (s.turn) s.turn.extraTurnGranted = true;
      addLog(s, 'power', `Magical Athlete earns an extra turn!`);
      break;
    case 5: {
      const leads = getLeadRacers(s, racer.instanceId);
      for (const l of leads) {
        moveRacer(s, l, -5, { cause: 'power', triggerScooch: false });
      }
      break;
    }
    case 6:
      moveRacer(s, racer, Math.max(0, 6 + mod), { cause: 'main', tripPassed: true });
      break;
  }
}

/** Powers that happen as a turn ends, once per turn. */
function runEndOfTurnPowers(s: MagicalAthleteState, racer: ActiveRacer | undefined): void {
  // 1. Heckler: any racer ending within 1 space of where they started → Heckler +2
  if (racer && !racer.eliminated && racer.finishedPlace === null) {
    if (Math.abs(racer.space - racer.turnStartSpace) <= 1) {
      const hecklers = findActiveRacersWithPower(s, 'heckler', racer.instanceId);
      for (const hk of hecklers) {
        if (s.phase !== 'racing') break;
        addLog(s, 'power', `Heckler laughs at ${getRacerDisplayName(s, racer)} going nowhere (+2)!`);
        moveRacer(s, hk, 2, { cause: 'power', triggerScooch: false });
      }
    }
  }

  // 2. The Hose: roll 1d6, trip every racer within that many spaces ahead
  if (racer && !racer.eliminated && racer.finishedPlace === null && hasPower(s, racer, 'the_hose')) {
    const spray = rollDieForRacer(s, racer);
    recordDie(s, spray, getRacerDisplayName(s, racer), `Power Wash spray: ${spray}`, 'chaos');
    const myProg = getTrackProgress(s, racer.space);
    const soaked = getActiveUnfinishedRacers(s).filter((o) => {
      if (o.instanceId === racer.instanceId) return false;
      const d = getTrackProgress(s, o.space) - myProg;
      return d > 0 && d <= spray;
    });
    addLog(s, 'power', `The Hose sprays ${plural(spray, 'space')} ahead (${soaked.length} tripped)!`);
    for (const v of soaked) v.tripped = true;
  }

  // 3. Autonomous W.E.R.E.M.O.U.T.H. monster from Twist #1
  if (s.weremouthSpace !== null && s.phase === 'racing') {
    const mRoll = rollPlayerDie(s, racer);
    const startM = s.weremouthSpace;
    const endM = Math.max(0, Math.min(30, startM + mRoll * s.raceDirection));
    s.weremouthSpace = endM;
    addLog(s, 'twist', `W.E.R.E.M.O.U.T.H. prowled ${startM} → ${endM} (rolled ${mRoll})!`);
    const lo = Math.min(startM, endM);
    const hi = Math.max(startM, endM);
    for (const r of [...getActiveUnfinishedRacers(s)]) {
      if (r.space >= lo && r.space <= hi && r.space !== 0) {
        eliminateRacer(s, r, 'devoured by the escaped W.E.R.E.M.O.U.T.H.!', undefined, true);
      }
    }
  }
}

function endCurrentTurn(s: MagicalAthleteState): void {
  if (s.phase !== 'racing' || !s.turn) return;
  // Decisions still open (a duel, a Nemesis roll): resumeAfterPrompt ends the turn afterwards.
  if (s.promptQueue.length > 0) return;
  const racer = getRacer(s, s.turn.activeRacerId);
  const ctx = s.turn;
  if (!ctx.endStepsDone) {
    ctx.endStepsDone = true;
    runEndOfTurnPowers(s, racer);
    // Heckler's move may have started a duel; the turn ends once it is settled.
    if (s.phase !== 'racing' || s.promptQueue.length > 0) return;
  }

  // 4. Hopfrog: ended turn exactly 1 space behind another racer → extra turn! (cap 1 bonus per normal turn)
  if (racer && !racer.eliminated && racer.finishedPlace === null && hasPower(s, racer, 'hopfrog') && racer.bonusTurnCount < 1) {
    const myProg = getTrackProgress(s, racer.space);
    const rightInFront = getActiveUnfinishedRacers(s).some(
      (o) => o.instanceId !== racer.instanceId && getTrackProgress(s, o.space) - myProg === 1
    );
    if (rightInFront) {
      ctx.extraTurnGranted = true;
      addLog(s, 'power', `Hopfrog says "Boioioing!" — extra turn earned!`);
    }
  }

  // 5. Switcharoo: within 1 space of another player's racer → may swap who controls which
  //    racer. With several in range the Switcharoo player picks one (rulebook: "If there are
  //    multiple racers within a space, I pick").
  if (racer && !racer.eliminated && racer.finishedPlace === null && hasPower(s, racer, 'switcharoo')) {
    const near = getActiveUnfinishedRacers(s)
      .filter(
        (o) => o.instanceId !== racer.instanceId && o.ownerId !== racer.ownerId && Math.abs(o.space - racer.space) <= 1
      )
      .sort((a, b) => getTrackProgress(s, b.space) - getTrackProgress(s, a.space));
    if (near.length > 0) {
      const names = near.map((o) => `${getRacerDisplayName(s, o)} (${getPlayer(s, o.ownerId)?.name ?? ''})`);
      const nameList =
        names.length <= 2 ? names.join(' or ') : `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}`;
      s.promptQueue.push({
        kind: 'reaction_choice',
        actorPlayerId: racer.ownerId,
        reactionKind: 'switcharoo',
        sourceInstanceId: racer.instanceId,
        targetInstanceId: near[0].instanceId,
        targetOptions: near.map((o) => o.instanceId),
        label: `Swap control of ${getRacerDisplayName(s, racer)} with ${nameList}?`,
      });
      return;
    }
  }

  finishAdvanceTurnCursor(s, ctx, racer);
}

function finishAdvanceTurnCursor(
  s: MagicalAthleteState,
  ctx: TurnContext,
  racer: ActiveRacer | undefined
): void {
  if (s.phase !== 'racing') return;

  if (ctx.extraTurnGranted && racer && !racer.eliminated && racer.finishedPlace === null && racer.bonusTurnCount < 1) {
    racer.bonusTurnCount += 1;
    // The racer that earned the extra turn takes it, even if a Switcharoo swap has just
    // moved it into another player's place in the turn order.
    beginCurrentTurn(s, racer.instanceId);
    return;
  }

  if (racer) racer.bonusTurnCount = 0;

  if (ctx.skipperNextInstanceId) {
    const skIdx = s.turnOrderIds.indexOf(ctx.skipperNextInstanceId);
    if (skIdx >= 0) {
      s.turnCursor = skIdx;
      beginCurrentTurn(s);
      return;
    }
  }

  let step = 1;
  if (s.activeTwists.includes('curse_wands')) {
    const skip = rollPlayerDie(s, racer);
    step = 1 + skip;
    addLog(s, 'twist', `Curse Wands skipped ${plural(skip, 'racer')} in turn order!`);
  }

  s.turnCursor = (s.turnCursor + step) % s.turnOrderIds.length;
  beginCurrentTurn(s);
}

function resumeAfterPrompt(s: MagicalAthleteState): void {
  if (s.promptQueue.length > 0) return;
  if (s.phase === 'pre_race') {
    advancePreRaceQueue(s);
    return;
  }
  if (s.phase !== 'racing') return;
  if (!s.turn) {
    beginCurrentTurn(s);
    return;
  }
  if (!s.turn.startOfTurnDone) {
    runStartOfTurnTriggers(s);
    return;
  }
  if (!s.turn.mainMoveRolled && !s.turn.skippedMainMove) {
    offerPreRollOrWait(s);
    return;
  }
  endCurrentTurn(s);
}

// ============================================================================
// PUBLIC ACTION REDUCER
// ============================================================================

export function getActiveActors(s: MagicalAthleteState): string[] {
  if (s.phase === 'draft') {
    const pid = s.draftOrder[s.draftCursor];
    return pid ? [pid] : [];
  }
  if (s.phase === 'race_select') {
    return s.players.filter((p) => !p.selectionLocked).map((p) => p.id);
  }
  if (s.phase === 'race_summary') {
    return s.players.length > 0 ? [s.players[0].id] : [];
  }
  if (s.phase === 'game_over') return [];
  const top = s.promptQueue[0];
  if (top) return [top.actorPlayerId];
  return [];
}

export function getRequiredSelectCount(s: MagicalAthleteState): number {
  return s.doubleRacerMode ? 2 : 1;
}

export function applyAction(
  prevState: MagicalAthleteState,
  action: MagicalAthleteAction
): MagicalAthleteState {
  const s = cloneState(prevState);

  switch (action.type) {
    case 'DRAFT_PICK': {
      if (s.phase !== 'draft') return prevState;
      const expectedPid = s.draftOrder[s.draftCursor];
      if (action.playerId !== expectedPid) return prevState;
      const poolIdx = s.draftPool.indexOf(action.racerId);
      if (poolIdx < 0) return prevState;
      const p = getPlayer(s, action.playerId);
      if (!p) return prevState;

      s.draftPool.splice(poolIdx, 1);
      p.handRacerIds.push(action.racerId);
      addLog(s, 'info', `${p.name} drafted ${getRacerDef(action.racerId).name}!`);
      s.draftCursor += 1;

      if (s.draftCursor >= s.draftOrder.length) {
        // Return any leftovers to deck
        s.racerDeck.push(...s.draftPool);
        s.draftPool = [];
        const picksPerPlayerPerWave = s.doubleRacerMode ? 4 : 2;
        const nextWaveSize = s.players.length * picksPerPlayerPerWave;
        if (s.draftWave < 2 && s.racerDeck.length >= nextWaveSize) {
          s.draftWave = 2;
          s.draftPool = s.racerDeck.splice(0, nextWaveSize);
          s.draftOrder = buildSnakeOrder(
            s.players.map((pl) => pl.id),
            picksPerPlayerPerWave
          );
          s.draftCursor = 0;
          addLog(s, 'info', `Snake Draft Wave 2! Draft ${plural(picksPerPlayerPerWave, 'more racer')} each.`);
        } else {
          s.phase = 'race_select';
          addLog(s, 'info', `Draft complete! Everyone secretly picks ${plural(getRequiredSelectCount(s), 'racer')} for Race 1.`);
        }
      }
      return s;
    }

    case 'TOGGLE_SELECT_RACER': {
      if (s.phase !== 'race_select') return prevState;
      const p = getPlayer(s, action.playerId);
      if (!p || p.selectionLocked) return prevState;
      if (!p.handRacerIds.includes(action.racerId)) return prevState;
      const req = getRequiredSelectCount(s);
      if (p.selectedRacerIds.includes(action.racerId)) {
        p.selectedRacerIds = p.selectedRacerIds.filter((id) => id !== action.racerId);
      } else if (p.selectedRacerIds.length < req) {
        p.selectedRacerIds = [...p.selectedRacerIds, action.racerId];
      } else {
        p.selectedRacerIds = [...p.selectedRacerIds.slice(1), action.racerId];
      }
      return s;
    }

    case 'LOCK_RACE_SELECTION': {
      if (s.phase !== 'race_select') return prevState;
      const p = getPlayer(s, action.playerId);
      if (!p || p.selectionLocked) return prevState;
      const req = getRequiredSelectCount(s);
      const validIds = Array.from(new Set(action.racerIds)).filter((id) =>
        p.handRacerIds.includes(id)
      );
      if (validIds.length !== Math.min(req, p.handRacerIds.length)) return prevState;

      p.selectedRacerIds = validIds;
      p.selectionLocked = true;
      addLog(s, 'info', `${p.name} locked in ${plural(validIds.length, 'racer')} for Race ${s.raceNumber}.`);

      if (s.players.every((pl) => pl.selectionLocked)) {
        beginRaceLineup(s);
      }
      return s;
    }

    case 'RACER_ORDER_PICK': {
      const top = s.promptQueue[0];
      if (!top || top.kind !== 'racer_order' || top.actorPlayerId !== action.playerId) return prevState;
      if (!top.optionInstanceIds.includes(action.racerInstanceId)) return prevState;
      top.chosenInstanceIds.push(action.racerInstanceId);
      top.optionInstanceIds = top.optionInstanceIds.filter((id) => id !== action.racerInstanceId);
      if (top.optionInstanceIds.length > 1) return s;
      const order = [...top.chosenInstanceIds, ...top.optionInstanceIds];
      let next = 0;
      s.turnOrderIds = s.turnOrderIds.map((id) => (order.includes(id) ? order[next++] : id));
      const names = order.map((id) => getRacerDisplayName(s, getRacer(s, id)!));
      addLog(s, 'info', `${getPlayer(s, action.playerId)?.name ?? 'Player'} set the racer order: ${names.join(', then ')}.`);
      s.promptQueue.shift();
      resumeAfterPrompt(s);
      return s;
    }

    case 'EGG_PICK': {
      const top = s.promptQueue[0];
      if (!top || top.kind !== 'egg_pick' || top.actorPlayerId !== action.playerId) return prevState;
      if (!top.options.includes(action.racerId)) return prevState;
      const r = getRacer(s, top.racerInstanceId);
      if (r) {
        r.replacedOwnPower = true;
        r.copiedPowerIds = [action.racerId];
        addLog(s, 'power', `Egg hatched into ${getRacerDef(action.racerId).name}!`);
      }
      for (const opt of top.options) {
        if (opt !== action.racerId) s.racerDeck.push(opt);
      }
      s.promptQueue.shift();
      resumeAfterPrompt(s);
      return s;
    }

    case 'TWIN_PICK': {
      const top = s.promptQueue[0];
      if (!top || top.kind !== 'twin_pick' || top.actorPlayerId !== action.playerId) return prevState;
      const r = getRacer(s, top.racerInstanceId);
      if (r && action.racerId && top.options.includes(action.racerId)) {
        r.replacedOwnPower = true;
        r.copiedPowerIds = [action.racerId];
        addLog(s, 'power', `Twin copied former champion ${getRacerDef(action.racerId).name}!`);
      }
      s.promptQueue.shift();
      resumeAfterPrompt(s);
      return s;
    }

    case 'SOULMATE_PICK': {
      const top = s.promptQueue[0];
      if (!top || top.kind !== 'soulmate_pick' || top.actorPlayerId !== action.playerId) return prevState;
      if (!top.targetInstanceIds.includes(action.targetInstanceId)) return prevState;
      const r = getRacer(s, top.racerInstanceId);
      const t = getRacer(s, action.targetInstanceId);
      if (r && t) {
        r.soulmateTargetId = t.instanceId;
        addLog(s, 'power', `Soulmate linked Twin Flame to ${getRacerDisplayName(s, t)}!`);
      }
      s.promptQueue.shift();
      resumeAfterPrompt(s);
      return s;
    }

    case 'UNDERSTUDY_PICK': {
      const top = s.promptQueue[0];
      if (!top || top.kind !== 'understudy_pick' || top.actorPlayerId !== action.playerId) return prevState;
      if (!top.targetInstanceIds.includes(action.targetInstanceId)) return prevState;
      const r = getRacer(s, top.racerInstanceId);
      const t = getRacer(s, action.targetInstanceId);
      if (r && t) {
        r.replacedOwnPower = true;
        r.copiedPowerIds = [t.racerId];
        addLog(s, 'power', `Understudy mastered ${getRacerDisplayName(s, t)}'s power!`);
      }
      s.promptQueue.shift();
      resumeAfterPrompt(s);
      return s;
    }

    case 'COPY_CAT_PICK': {
      const top = s.promptQueue[0];
      if (!top || top.kind !== 'copy_cat_pick' || top.actorPlayerId !== action.playerId) return prevState;
      if (!top.tiedLeaderIds.includes(action.targetInstanceId)) return prevState;
      const r = getRacer(s, top.racerInstanceId);
      const t = getRacer(s, action.targetInstanceId);
      if (r && t) {
        r.copyCatTargetId = t.instanceId;
        addLog(s, 'power', `Copy Cat copies tied leader ${getRacerDisplayName(s, t)}!`);
      }
      s.promptQueue.shift();
      resumeAfterPrompt(s);
      return s;
    }

    case 'MASTERMIND_PICK': {
      const top = s.promptQueue[0];
      if (!top || top.kind !== 'mastermind_pick' || top.actorPlayerId !== action.playerId) return prevState;
      if (!top.targetInstanceIds.includes(action.targetInstanceId)) return prevState;
      const r = getRacer(s, top.racerInstanceId);
      const t = getRacer(s, action.targetInstanceId);
      if (r && t && s.turn) {
        r.mastermindPickId = t.instanceId;
        s.turn.usedMastermind = true;
        addLog(s, 'power', `Mastermind secretly predicted ${getRacerDisplayName(s, t)} to finish 1st!`);
      }
      s.promptQueue.shift();
      resumeAfterPrompt(s);
      return s;
    }

    case 'USE_CHEERLEADER': {
      const top = s.promptQueue[0];
      if (!top || top.kind !== 'pre_roll' || !top.canCheerleader || top.actorPlayerId !== action.playerId) return prevState;
      const r = getRacer(s, top.racerInstanceId);
      if (r && s.turn) {
        s.turn.usedCheerleader = true;
        const lasts = getLastRacers(s);
        for (const l of lasts) {
          moveRacer(s, l, 2, { cause: 'power', triggerScooch: false });
        }
        moveRacer(s, r, 1, { cause: 'power', triggerScooch: false });
        notifyPowerTriggered(s, r, 'Rah Rah');
        if (s.phase === 'racing') offerPreRollOrWait(s);
      }
      return s;
    }

    case 'USE_HYPNOTIST': {
      const top = s.promptQueue[0];
      if (!top || top.kind !== 'pre_roll' || !top.canHypnotist || top.actorPlayerId !== action.playerId) return prevState;
      if (!top.hypnotistTargets.includes(action.targetInstanceId)) return prevState;
      const r = getRacer(s, top.racerInstanceId);
      const t = getRacer(s, action.targetInstanceId);
      if (r && t && s.turn) {
        s.turn.usedHypnotist = true;
        warpRacer(s, t, r.space, 'Hypnotist Hssssst');
        notifyPowerTriggered(s, r, 'Hssssst');
        if (s.phase === 'racing') offerPreRollOrWait(s);
      }
      return s;
    }

    case 'USE_THIRD_WHEEL': {
      const top = s.promptQueue[0];
      if (!top || top.kind !== 'pre_roll' || !top.canThirdWheel || top.actorPlayerId !== action.playerId) return prevState;
      if (!top.thirdWheelSpaces.includes(action.space)) return prevState;
      const r = getRacer(s, top.racerInstanceId);
      if (r && s.turn) {
        s.turn.usedThirdWheel = true;
        warpRacer(s, r, action.space, 'Third Wheel');
        notifyPowerTriggered(s, r, 'Roll Through');
        if (s.phase === 'racing') offerPreRollOrWait(s);
      }
      return s;
    }

    case 'SET_GENIUS_PREDICTION': {
      const top = s.promptQueue[0];
      if (!top || top.kind !== 'pre_roll' || !top.canGenius || top.actorPlayerId !== action.playerId) return prevState;
      const val = Math.max(1, Math.min(6, Math.round(action.value)));
      if (s.turn) {
        s.turn.geniusPrediction = val;
        addLog(s, 'power', `Genius predicts rolling a ${val}!`);
        offerPreRollOrWait(s);
      }
      return s;
    }

    case 'USE_KINGTRIPPER': {
      const top = s.promptQueue[0];
      if (!top || top.kind !== 'pre_roll' || !top.canKingtripper || top.actorPlayerId !== action.playerId) return prevState;
      if (!top.kingtripperTargets.includes(action.targetInstanceId)) return prevState;
      const r = getRacer(s, top.racerInstanceId);
      const t = getRacer(s, action.targetInstanceId);
      if (r && t && s.turn) {
        s.turn.usedKingtripper = true;
        t.tripped = true;
        addLog(s, 'power', `Kingtripper tripped lead racer ${getRacerDisplayName(s, t)}!`);
        notifyPowerTriggered(s, r, 'Regislide');
        offerPreRollOrWait(s);
      }
      return s;
    }

    case 'USE_KRAKEN': {
      const top = s.promptQueue[0];
      if (!top || top.kind !== 'pre_roll' || !top.canKraken || top.actorPlayerId !== action.playerId) return prevState;
      const r = getRacer(s, top.racerInstanceId);
      if (r) {
        r.krakenUsed = true;
        addLog(s, 'power', `KRAKEN: "GET OVER HERE!" All other racers warped to space ${r.space} and tripped!`);
        const others = getActiveUnfinishedRacers(s).filter((o) => o.instanceId !== r.instanceId);
        for (const o of others) o.tripped = true;
        warpAllTo(s, others, r.space, 'Kraken');
        notifyPowerTriggered(s, r, 'Get Over Here');
        offerPreRollOrWait(s);
      }
      return s;
    }

    case 'USE_TAIL': {
      const top = s.promptQueue[0];
      if (!top || top.kind !== 'pre_roll' || !top.canTail || top.actorPlayerId !== action.playerId) return prevState;
      const r = getRacer(s, top.racerInstanceId);
      if (r && s.turn) {
        s.turn.usedTail = true;
        const myP = getTrackProgress(s, r.space);
        const ahead = getActiveUnfinishedRacers(s)
          .filter((o) => o.instanceId !== r.instanceId && getTrackProgress(s, o.space) > myP)
          .sort((a, b) => getTrackProgress(s, a.space) - getTrackProgress(s, b.space))[0];
        if (ahead) {
          const dest = Math.max(0, Math.min(30, ahead.space - s.raceDirection));
          warpRacer(s, r, dest, `Tail warped behind ${getRacerDisplayName(s, ahead)}`);
          notifyPowerTriggered(s, r, 'Rear End');
        }
        if (s.phase === 'racing') offerPreRollOrWait(s);
      }
      return s;
    }

    case 'DIVA_PICK_TARGET': {
      const top = s.promptQueue[0];
      if (!top || top.kind !== 'pre_roll' || !top.canDivaTie || top.actorPlayerId !== action.playerId) return prevState;
      if (!top.divaTargets.includes(action.targetInstanceId)) return prevState;
      const r = getRacer(s, top.racerInstanceId);
      const t = getRacer(s, action.targetInstanceId);
      if (r && t && s.turn) {
        s.turn.usedDiva = true;
        addLog(s, 'power', `Diva swapped spaces with ${getRacerDisplayName(s, t)} (${r.space} ↔ ${t.space})!`);
        swapSpaces(s, r, t);
        notifyPowerTriggered(s, r, 'Quelle Dramatique!');
        offerPreRollOrWait(s);
      }
      return s;
    }

    case 'USE_LEGS': {
      const top = s.promptQueue[0];
      if (!top || top.kind !== 'pre_roll' || !top.canLegs || top.actorPlayerId !== action.playerId) return prevState;
      const r = getRacer(s, top.racerInstanceId);
      s.promptQueue.shift();
      if (r && s.turn) {
        s.turn.mainMoveRolled = true;
        const dist = Math.max(0, 5 + computeMainMoveModifier(s, r));
        addLog(s, 'power', `Legs skipped rolling and jogged ${plural(dist, 'space')}!`);
        notifyPowerTriggered(s, r, 'Jog');
        moveRacer(s, r, dist, { cause: 'main' });
        if (s.phase === 'racing' && s.promptQueue.length === 0) endCurrentTurn(s);
      }
      return s;
    }

    case 'USE_MOLE': {
      const top = s.promptQueue[0];
      if (!top || top.kind !== 'pre_roll' || !top.canMole || top.actorPlayerId !== action.playerId) return prevState;
      const r = getRacer(s, top.racerInstanceId);
      s.promptQueue.shift();
      if (r && s.turn) {
        s.turn.mainMoveRolled = true;
        const dist = Math.max(0, 6 + computeMainMoveModifier(s, r));
        addLog(s, 'power', `Mole tunneled ${plural(dist, 'space')}!`);
        notifyPowerTriggered(s, r, "Tunnelin'");
        moveRacer(s, r, dist, { cause: 'main' });
        if (s.phase === 'racing' && s.promptQueue.length === 0) endCurrentTurn(s);
      }
      return s;
    }

    case 'USE_FLIP_FLOP': {
      const top = s.promptQueue[0];
      if (!top || top.kind !== 'pre_roll' || !top.canFlipFlop || top.actorPlayerId !== action.playerId) return prevState;
      if (!top.flipFlopTargets.includes(action.targetInstanceId)) return prevState;
      const r = getRacer(s, top.racerInstanceId);
      const t = getRacer(s, action.targetInstanceId);
      s.promptQueue.shift();
      if (r && t && s.turn) {
        s.turn.mainMoveRolled = true;
        addLog(s, 'power', `Flip Flop swapped spaces with ${getRacerDisplayName(s, t)} (${r.space} ↔ ${t.space})!`);
        swapSpaces(s, r, t);
        notifyPowerTriggered(s, r, 'Flop Flip');
        if (s.phase === 'racing' && s.promptQueue.length === 0) endCurrentTurn(s);
      }
      return s;
    }

    case 'START_CHEATAH': {
      const top = s.promptQueue[0];
      if (!top || top.kind !== 'pre_roll' || !top.canCheatah || top.actorPlayerId !== action.playerId) return prevState;
      s.promptQueue.shift();
      const guesserId = getRightSeatPlayerId(s, action.playerId);
      s.promptQueue.unshift({
        kind: 'cheatah_secret',
        actorPlayerId: action.playerId,
        racerInstanceId: top.racerInstanceId,
        guesserPlayerId: guesserId,
      });
      return s;
    }

    case 'CHEATAH_SECRET_PICK': {
      const top = s.promptQueue[0];
      if (!top || top.kind !== 'cheatah_secret' || top.actorPlayerId !== action.playerId) return prevState;
      const val = Math.max(1, Math.min(6, Math.round(action.value)));
      s.promptQueue.shift();
      s.promptQueue.unshift({
        kind: 'cheatah_guess',
        actorPlayerId: top.guesserPlayerId,
        racerInstanceId: top.racerInstanceId,
        cheatahOwnerId: top.actorPlayerId,
        secretDiePick: val,
      });
      addLog(s, 'power', `Cheatah secretly set the die! ${getPlayer(s, top.guesserPlayerId)?.name ?? 'Neighbor'} must guess 1–6.`);
      return s;
    }

    case 'CHEATAH_GUESS': {
      const top = s.promptQueue[0];
      if (!top || top.kind !== 'cheatah_guess' || top.actorPlayerId !== action.playerId) return prevState;
      const guess = Math.max(1, Math.min(6, Math.round(action.value)));
      const secret = top.secretDiePick;
      const r = getRacer(s, top.racerInstanceId);
      s.promptQueue.shift();
      if (r && s.turn) {
        s.turn.mainMoveRolled = true;
        if (guess === secret) {
          recordDie(s, secret, getRacerDisplayName(s, r), `Caught! Guessed ${guess}`, 'bad');
          addLog(s, 'power', `${getPlayer(s, action.playerId)?.name ?? 'Guesser'} caught Cheatah's ${secret}! Cheatah moves 0.`);
          endCurrentTurn(s);
        } else {
          recordDie(s, secret, getRacerDisplayName(s, r), `Sleight of Paw! ${secret} vs guess ${guess}`, 'good');
          addLog(s, 'power', `Cheatah fooled the guess (${guess} ≠ ${secret}) and sprints ${secret}!`);
          commitMainMoveWithRoll(s, r, secret);
        }
      }
      return s;
    }

    case 'ROLL_MAIN_MOVE': {
      const top = s.promptQueue[0];
      if (!top || top.kind !== 'pre_roll' || top.actorPlayerId !== action.playerId) return prevState;
      s.promptQueue.shift();
      executeMainMoveRoll(s, false);
      return s;
    }

    case 'CRITIC_DECIDE': {
      const top = s.promptQueue[0];
      if (!top || top.kind !== 'critic_interrupt' || top.actorPlayerId !== action.playerId) return prevState;
      s.promptQueue.shift();
      const target = getRacer(s, top.targetRacerInstanceId);
      const critic = getRacer(s, top.criticInstanceId);
      if (s.turn) s.turn.usedCriticReroll = true;
      if (action.forceReroll && target && critic) {
        addLog(s, 'power', `Critic cried "Bon Mots!" — forced ${getRacerDisplayName(s, target)} to reroll!`);
        notifyPowerTriggered(s, critic, 'Bon Mots');
        executeMainMoveRoll(s, true);
      } else if (target) {
        const prompt = buildPostRollPrompt(s, target, top.roll);
        if (prompt.rerollsLeft > 0 || prompt.dicemongerAvailable || prompt.canAlchemist || prompt.canRocketDouble || prompt.canShowOff) {
          s.promptQueue.unshift(prompt);
        } else {
          commitMainMoveWithRoll(s, target, top.roll);
        }
      }
      return s;
    }

    case 'REROLL_MAIN_MOVE': {
      const top = s.promptQueue[0];
      if (!top || top.kind !== 'post_roll' || top.actorPlayerId !== action.playerId) return prevState;
      const r = getRacer(s, top.racerInstanceId);
      if (!r || !s.turn) return prevState;
      if (action.source === 'magician' && top.rerollsLeft <= 0) return prevState;
      if (action.source === 'dicemonger' && !top.dicemongerAvailable) return prevState;

      s.promptQueue.shift();
      if (action.source === 'magician') {
        s.turn.rerollsUsed += 1;
      } else {
        s.turn.usedDicemongerReroll = true;
        const dm = findActiveRacersWithPower(s, 'dicemonger', r.instanceId);
        for (const d of dm) {
          if (s.phase !== 'racing') break;
          addLog(s, 'power', `Dicemonger moves +1 from a reroll deal!`);
          moveRacer(s, d, 1, { cause: 'power', triggerScooch: false });
        }
      }
      executeMainMoveRoll(s, true);
      return s;
    }

    case 'USE_ALCHEMIST': {
      const top = s.promptQueue[0];
      if (!top || top.kind !== 'post_roll' || !top.canAlchemist || top.actorPlayerId !== action.playerId) return prevState;
      const r = getRacer(s, top.racerInstanceId);
      if (r && s.turn) {
        s.turn.alchemistUsed = true;
        addLog(s, 'power', `Alchemist transmuted roll ${top.roll} → 4!`);
        notifyPowerTriggered(s, r, "Transmute 'N' Scoot");
        s.promptQueue.shift();
        commitMainMoveWithRoll(s, r, top.roll);
      }
      return s;
    }

    case 'USE_ROCKET_DOUBLE': {
      const top = s.promptQueue[0];
      if (!top || top.kind !== 'post_roll' || !top.canRocketDouble || top.actorPlayerId !== action.playerId) return prevState;
      const r = getRacer(s, top.racerInstanceId);
      if (r && s.turn) {
        s.turn.rocketDoubled = true;
        addLog(s, 'power', `Rocket Scientist fires KABLOOEY (×2 move, then trips)!`);
        notifyPowerTriggered(s, r, 'Kablooey');
        s.promptQueue.shift();
        commitMainMoveWithRoll(s, r, top.roll);
      }
      return s;
    }

    case 'SHOW_OFF_ROLL_AGAIN': {
      const top = s.promptQueue[0];
      if (!top || top.kind !== 'post_roll' || !top.canShowOff || top.actorPlayerId !== action.playerId) return prevState;
      const r = getRacer(s, top.racerInstanceId);
      if (!r || !s.turn) return prevState;
      const nextDie = rollDieForRacer(s, r);
      const prevDie = s.turn.showOffLastRoll;
      if (nextDie > prevDie) {
        s.turn.showOffLastRoll = nextDie;
        s.turn.showOffRunningTotal += nextDie;
        recordDie(s, nextDie, getRacerDisplayName(s, r), `Show-Off rolled ${nextDie} (total ${s.turn.showOffRunningTotal}!)`, 'good');
        addLog(s, 'roll', `Show-Off rolled ${nextDie} (higher than ${prevDie}!) — total now ${s.turn.showOffRunningTotal}!`);
        s.promptQueue[0] = buildPostRollPrompt(s, r, nextDie);
      } else {
        s.promptQueue.shift();
        recordDie(s, nextDie, getRacerDisplayName(s, r), `Show-Off BUST! (${nextDie} ≤ ${prevDie})`, 'bad');
        addLog(s, 'hazard', `Show-Off busted (${nextDie} ≤ ${prevDie}) and moves 0 spaces!`);
        endCurrentTurn(s);
      }
      return s;
    }

    case 'PICK_MR_DICE_VALUE': {
      const top = s.promptQueue[0];
      if (!top || top.kind !== 'post_roll' || !top.mrDiceChoices?.includes(action.value) || top.actorPlayerId !== action.playerId) return prevState;
      const r = getRacer(s, top.racerInstanceId);
      s.promptQueue.shift();
      if (r) commitMainMoveWithRoll(s, r, action.value);
      return s;
    }

    case 'CONFIRM_MAIN_MOVE': {
      const top = s.promptQueue[0];
      if (!top || top.kind !== 'post_roll' || top.actorPlayerId !== action.playerId) return prevState;
      const r = getRacer(s, top.racerInstanceId);
      s.promptQueue.shift();
      if (r) commitMainMoveWithRoll(s, r, top.roll);
      return s;
    }

    case 'REACTION_DECIDE': {
      const top = s.promptQueue[0];
      if (!top || top.kind !== 'reaction_choice' || top.actorPlayerId !== action.playerId) return prevState;
      // Switcharoo can offer several racers within 1 space: the player names one of them.
      let targetId = top.targetInstanceId;
      if (top.reactionKind === 'switcharoo' && action.accept) {
        targetId = action.targetInstanceId ?? top.targetInstanceId;
        const allowed = top.targetOptions ?? (top.targetInstanceId ? [top.targetInstanceId] : []);
        if (!targetId || !allowed.includes(targetId)) return prevState;
      }
      s.promptQueue.shift();
      const src = getRacer(s, top.sourceInstanceId);
      const tgt = getRacer(s, targetId);

      if (action.accept && src) {
        if (top.reactionKind === 'suckerfish' && top.moveDelta) {
          addLog(s, 'power', `Suckerfish latched on and moved ${top.moveDelta > 0 ? `+${top.moveDelta}` : top.moveDelta}!`);
          moveRacer(s, src, top.moveDelta, { cause: 'power', triggerScooch: false });
        } else if (top.reactionKind === 'duelist' && tgt) {
          const dRoll = rollDieForRacer(s, src);
          const oRoll = rollDieForRacer(s, tgt);
          const winner = dRoll >= oRoll ? src : tgt;
          addLog(s, 'power', `DUEL! ${getRacerDisplayName(s, src)} rolled ${dRoll} vs ${getRacerDisplayName(s, tgt)}'s ${oRoll} — ${getRacerDisplayName(s, winner)} moves +2!`);
          emitCutscene(s, {
            kind: 'duel',
            title: '⚔️ DUEL!',
            subtitle: `${getRacerDisplayName(s, winner)} won the roll-off and dashes +2 spaces!`,
            accentColor: '#f59e0b',
            leftRacerId: src.racerId,
            leftName: getRacerDisplayName(s, src),
            leftLabel: getPlayer(s, src.ownerId)?.name ?? '',
            leftStat: `🎲 ${dRoll}`,
            rightRacerId: tgt.racerId,
            rightName: getRacerDisplayName(s, tgt),
            rightLabel: getPlayer(s, tgt.ownerId)?.name ?? '',
            rightStat: `🎲 ${oRoll}`,
            badgeText: dRoll === oRoll ? 'DUELIST WINS TIE!' : 'ROLL-OFF',
          });
          moveRacer(s, winner, 2, { cause: 'power', triggerScooch: false });
        } else if (top.reactionKind === 'nemesis' && top.matchedRoll) {
          const nRoll = rollDieForRacer(s, src);
          recordDie(s, nRoll, getRacerDisplayName(s, src), `Nemesis rolled ${nRoll} (target ${top.matchedRoll})`, nRoll === top.matchedRoll ? 'good' : 'normal');
          if (nRoll === top.matchedRoll) {
            addLog(s, 'power', `Nemesis matched ${nRoll}! Moves +${nRoll}!`);
            moveRacer(s, src, nRoll, { cause: 'power', triggerScooch: false });
          } else {
            addLog(s, 'info', `Nemesis rolled ${nRoll} (missed ${top.matchedRoll}).`);
          }
        } else if (top.reactionKind === 'switcharoo' && tgt) {
          const oldSrcOwner = src.ownerId;
          src.ownerId = tgt.ownerId;
          tgt.ownerId = oldSrcOwner;
          // Turn order belongs to the players (clockwise), not to the racers: each racer takes
          // over the other's place in the turn order, so every player keeps their own place.
          const srcSlot = s.turnOrderIds.indexOf(src.instanceId);
          const tgtSlot = s.turnOrderIds.indexOf(tgt.instanceId);
          if (srcSlot >= 0 && tgtSlot >= 0) {
            s.turnOrderIds[srcSlot] = tgt.instanceId;
            s.turnOrderIds[tgtSlot] = src.instanceId;
          }
          addLog(s, 'power', `Switcharoo swapped ownership! ${getPlayer(s, src.ownerId)?.name ?? ''} now controls ${getRacerDisplayName(s, src)}, and ${getPlayer(s, tgt.ownerId)?.name ?? ''} controls ${getRacerDisplayName(s, tgt)}!`);
        }
      }

      // If this was a switcharoo prompt at end of turn, finish advancing turn cursor now
      if (top.reactionKind === 'switcharoo' && s.turn && s.promptQueue.length === 0) {
        finishAdvanceTurnCursor(s, s.turn, getRacer(s, s.turn.activeRacerId));
      } else {
        resumeAfterPrompt(s);
      }
      return s;
    }

    case 'SWAP_MEET_DECIDE': {
      const top = s.promptQueue[0];
      if (!top || top.kind !== 'swap_meet_pick' || top.actorPlayerId !== action.playerId) return prevState;
      const r = getRacer(s, top.racerInstanceId);
      s.promptQueue.shift();
      if (r && action.accept) {
        r.replacedOwnPower = true;
        r.copiedPowerIds = [top.offeredRacerId];
        addLog(s, 'twist', `Swap Meet! ${getRacerDisplayName(s, r)} swapped powers to ${getRacerDef(top.offeredRacerId).name}!`);
      }
      resumeAfterPrompt(s);
      return s;
    }

    case 'MAGICAL_ATHLETE_PICK_TARGET': {
      const top = s.promptQueue[0];
      if (!top || top.kind !== 'magical_athlete_target' || top.actorPlayerId !== action.playerId) return prevState;
      if (!top.targetInstanceIds.includes(action.targetInstanceId)) return prevState;
      const r = getRacer(s, top.racerInstanceId);
      const t = getRacer(s, action.targetInstanceId);
      s.promptQueue.shift();
      if (r && t) {
        warpRacer(s, r, t.space, 'Magical Athlete rolled 3');
        if (s.phase === 'racing' && !t.eliminated) {
          t.tripped = true;
          addLog(s, 'power', `${getRacerDisplayName(s, t)} was tripped!`);
        }
      }
      resumeAfterPrompt(s);
      return s;
    }

    case 'START_NEXT_RACE': {
      if (s.phase !== 'race_summary') return prevState;
      if (s.seasonFinale?.stage === 'next' && startSeasonFinale(s)) return s;
      s.seasonFinale = null;
      if (s.raceNumber >= s.totalRaces) {
        finalizeTournamentWinners(s);
        s.phase = 'game_over';
        return s;
      }
      s.raceNumber += 1;
      s.trackId = s.trackSchedule[s.raceNumber - 1] ?? 'mild_mile';
      s.phase = 'race_select';
      for (const p of s.players) {
        p.selectedRacerIds = [];
        p.selectionLocked = false;
      }
      addLog(s, 'info', `Starting Race ${s.raceNumber} selection on ${getTrackDef(s.trackId).name}!`);
      return s;
    }
  }
}

export function getStandings(s: MagicalAthleteState): Array<PlayerState & { totalPoints: number; goldCount: number }> {
  return [...s.players]
    .map((p) => ({
      ...p,
      totalPoints: getPlayerTotalPoints(p),
      goldCount: p.trophies.filter((t) => t.place === 1).length,
    }))
    .sort((a, b) => {
      const d = b.totalPoints - a.totalPoints;
      if (d !== 0) return d;
      if (b.goldCount !== a.goldCount) return b.goldCount - a.goldCount;
      const maxA = Math.max(0, ...a.trophies.map((t) => t.points));
      const maxB = Math.max(0, ...b.trophies.map((t) => t.points));
      return maxB - maxA;
    });
}
