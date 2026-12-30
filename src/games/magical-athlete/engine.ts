import { createSeededRng, resolveGameSeed, shuffleArray } from '../../hub/random';
import { distinctNames, listNames, youFirst } from '../../hub/words';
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
  TurnContext,
  TwistId,
  TwistOutcome,
} from './types';

const MAX_CHAIN_DEPTH = 60;
/** Safety stop for duels that keep sending racers back to the same space. */
const MAX_DUELS_PER_TURN = 12;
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

/** "Rose’s Hose", not "Rose’s The Hose". */
export const ownName = (text: string): string => text.replace(/(’s|\byour) The /gi, '$1 ');

function addLog(
  s: MagicalAthleteState,
  kind: LogEntry['kind'],
  text: string
): void {
  s.log.push({
    id: s.nextEventId++,
    race: s.raceNumber,
    kind,
    // "your Blimp rolled a 5" starts a sentence here.
    text: ownName(text).replace(/^\W*[a-z]/, (start) => start.toUpperCase()),
  });
  if (s.log.length > 260) {
    s.log.splice(0, s.log.length - 260);
  }
}

/** Says the latest log entry to a player it happened to: "Banana tripped your Blimp." */
function tell(s: MagicalAthleteState, playerId: string, text: string): void {
  const entry = s.log[s.log.length - 1];
  if (!entry) return;
  const before = entry.you?.[playerId];
  entry.you = { ...entry.you, [playerId]: ownName(before ? `${before} ${text}` : text) };
}

/** What a trip costs, told to the racer's player. */
function afterTrip(s: MagicalAthleteState, racer: ActiveRacer): string {
  return hasPower(s, racer, 'penguin') ? 'its next roll counts double' : 'next turn it only stands up';
}

function emitCutscene(
  s: MagicalAthleteState,
  event: Omit<CutsceneEvent, 'id'>
): void {
  s.lastCutscene = { ...event, id: s.nextCutsceneId++ };
  s.recentCutscenes = [...(s.recentCutscenes ?? []), s.lastCutscene].slice(-8);
}

/** The table as it is now, for the pop-up that tells what happens next. */
const placesNow = (s: MagicalAthleteState): NonNullable<CutsceneEvent['before']> => ({
  leg: s.moveTrail?.[s.moveTrail.length - 1]?.id ?? 0,
  event: s.nextEventId - 1,
  monster: s.weremouthSpace,
  racers: Object.fromEntries(s.activeRacers.map(({ instanceId, space, tripped, eliminated, finishedPlace }) => [instanceId, { space, tripped, eliminated, finishedPlace }])),
});

function recordLeg(s: MagicalAthleteState, racer: ActiveRacer, from: number, tube = false): void {
  if (from === racer.space) return;
  const trail = s.moveTrail ?? [];
  const id = (trail[trail.length - 1]?.id ?? 0) + 1;
  const leg = { id, instanceId: racer.instanceId, from, to: racer.space, ...(tube ? { tube } : {}) };
  s.moveTrail = [...trail, leg].slice(-40);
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

const spaceName = (s: MagicalAthleteState, space: number): string | number =>
  space === getStartSpace(s) ? 'start' : space === getFinishSpace(s) ? 'finish' : space;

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

export function getRacerDisplayName(s: MagicalAthleteState, r: ActiveRacer): string {
  const def = getRacerDef(r.racerId);
  if (r.isWeremouth) return `W.E.R.E.M.O.U.T.H. (${def.name})`;
  return def.name;
}

/** A racer with its player, because nobody remembers whose Blimp it is: "Rose’s Blimp". */
export function racerWithOwner(s: MagicalAthleteState, r: ActiveRacer): string {
  const owner = getPlayer(s, r.ownerId)?.name;
  const name = getRacerDisplayName(s, r);
  return !owner ? name : ownName(owner === 'You' ? `your ${name}` : `${owner}’s ${name}`);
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

/** The racers a Copy Cat may copy: everyone in the lead but itself. */
function copyCatLeaders(s: MagicalAthleteState, copyCat: ActiveRacer): ActiveRacer[] {
  return getLeadRacers(s).filter((l) => l.instanceId !== copyCat.instanceId);
}

/** The ⟨NULL⟩ strictly behind this racer, which switches its powers off and slows it down. */
export function nullBehind(s: MagicalAthleteState, racer: ActiveRacer): ActiveRacer | undefined {
  const progress = getTrackProgress(s, racer.space);
  return getActiveUnfinishedRacers(s).find(
    (o) =>
      o.instanceId !== racer.instanceId &&
      ((!o.replacedOwnPower && o.racerId === 'null_racer') || o.copiedPowerIds.includes('null_racer')) &&
      getTrackProgress(s, o.space) < progress
  );
}

/**
 * Computes active effective powers for a racer, respecting:
 * - replacement powers (Egg, Twin, Understudy)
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
  if (nullBehind(s, racer)) return new Set();

  const powers = new Set<RacerId>();
  if (!racer.replacedOwnPower) powers.add(racer.racerId);
  for (const cp of racer.copiedPowerIds) powers.add(cp);

  if (powers.has('copy_cat')) {
    // Only a racer in the lead: a Copy Cat that leads alone has nobody to copy.
    const leaders = copyCatLeaders(s, racer);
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

/**
 * The cards a racer is racing with right now, its newest power first. Egg, Twin, Understudy, Mush,
 * Doppelgängster and Copy Cat keep their own token (rulebook: "You should still use my racer
 * token!"), so the screens use this to show whose power they have.
 */
export function getRacerCards(s: MagicalAthleteState, racer: ActiveRacer): RacerId[] {
  const own = [...racer.copiedPowerIds].reverse();
  if (!racer.replacedOwnPower || own.length === 0) own.push(racer.racerId);
  const fromLeader = own.includes('copy_cat')
    ? [...getEffectivePowers(s, racer)].filter((id) => !own.includes(id))
    : [];
  return Array.from(new Set([...fromLeader, ...own]));
}

/** The racer whose power this one has borrowed, or null when it races with its own card. */
export function getBorrowedPower(s: MagicalAthleteState, racer: ActiveRacer): RacerId | null {
  const [current] = getRacerCards(s, racer);
  return current === racer.racerId ? null : current;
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

export function isStunned(s: MagicalAthleteState, racer: ActiveRacer): boolean {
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

/**
 * Rolls a die for a racer. Party Pooper: every six is rerolled, its own included, and it moves 1
 * each time. Returns null when one of those moves ends the race.
 */
function rollForRacer(s: MagicalAthleteState, racer: ActiveRacer): number | null {
  let roll = rollDieForRacer(s, racer);
  // Under "Randomness Has Randomly Ceased", a locked 6 would reroll to 6 forever: per the
  // infinite-loop rule, complete the loop once (Party Pooper moves +1) and keep the 6.
  const maxRerolls = lockedDie(racer) !== null ? 1 : MAX_PARTY_POOPER_REROLLS;
  for (let n = 0; roll === 6 && n < maxRerolls; n++) {
    const poopers = findActiveRacersWithPower(s, 'party_pooper');
    if (poopers.length === 0) break;
    addLog(s, 'power', `Party Pooper cries "Noise Complaint!" ${racerWithOwner(s, racer)} rolled a 6 and has to roll again.`);
    tell(s, racer.ownerId, 'You rolled a 6, but Party Pooper is in the race: every 6 must be rolled again.');
    for (const pp of poopers) {
      moveRacer(s, pp, 1, { cause: 'power' });
      if (raceEnded(s)) return null;
      notifyPowerTriggered(s, pp, 'Noise Complaint');
      if (raceEnded(s)) return null;
    }
    roll = rollDieForRacer(s, racer);
  }
  return roll;
}

function addBronze(s: MagicalAthleteState, playerId: string, amount: number, reason: string): void {
  if (amount === 0) return;
  const p = getPlayer(s, playerId);
  if (!p) return;
  const next = Math.max(0, p.bronzePoints + amount);
  const actual = next - p.bronzePoints;
  p.bronzePoints = next;
  if (actual === 0) return;
  const what = `${actual > 0 ? 'gained' : 'lost'} ${plural(Math.abs(actual), 'point')} (${reason}).`;
  addLog(s, actual > 0 ? 'score' : 'hazard', `${p.name} ${what}`);
  tell(s, playerId, `You ${what}`);
}

/**
 * True once the race has been decided (or the turn is gone). Side effects can end a race in the
 * middle of resolving something else: a Scoocher hop from notifyPowerTriggered, a Lackey or Party
 * Pooper step, a Heckler bonus... After any of them, stop before touching `s.turn` again.
 */
function raceEnded(s: MagicalAthleteState): boolean {
  return s.phase !== 'racing' || !s.turn;
}

/** Another racer's power just happened: Scoocher moves 1. */
function notifyPowerTriggered(
  s: MagicalAthleteState,
  source: ActiveRacer,
  powerLabel: string
): void {
  if (s.phase !== 'racing') return;
  if (hasPower(s, source, 'scoocher')) return; // never infinite-loop Scoocher off itself

  for (const sc of findActiveRacersWithPower(s, 'scoocher', source.instanceId)) {
    if (raceEnded(s)) return;
    const turn = s.turn;
    if (!turn) return;
    // The same power setting off Scoocher on the same space again is a loop (Scoocher bouncing off
    // Huge Baby): rulebook, "complete the loop once, then end it".
    const key = `${sc.instanceId}@${sc.space}<${source.instanceId}:${powerLabel}@${source.space}`;
    const seen = (turn.scoochSeen ??= []);
    if (seen.includes(key) || turn.chainDepth >= MAX_CHAIN_DEPTH) continue;
    seen.push(key);
    turn.chainDepth += 1;
    addLog(s, 'power', `${racerWithOwner(s, sc)} moves 1, because the power of ${racerWithOwner(s, source)} happened.`);
    moveRacer(s, sc, 1, { cause: 'power' });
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
      const from = o.space;
      const target = Math.max(0, Math.min(30, mover.space + backDir));
      o.space = target;
      recordLeg(s, o, from);
      addLog(s, 'power', `Nobody may share a space with Huge Baby: ${racerWithOwner(s, o)} goes back to space ${target}.`);
      tell(s, o.ownerId, `Nobody may share a space with Huge Baby: your ${getRacerDisplayName(s, o)} goes back to space ${target}.`);
    }
    // Card: "it's like they just stopped on that space instead."
    landTogether(s, others, chain);
    if (others.length > 0) notifyPowerTriggered(s, mover, 'Really Huge');
  } else {
    for (const baby of hugeBabies) {
      if (baby.space === mover.space) {
        const from = mover.space;
        const target = Math.max(0, Math.min(30, baby.space + backDir));
        mover.space = target;
        recordLeg(s, mover, from);
        addLog(s, 'power', `Nobody may share a space with Huge Baby: ${racerWithOwner(s, mover)} stops on space ${target}.`);
        tell(s, mover.ownerId, `Nobody may share a space with Huge Baby: your ${getRacerDisplayName(s, mover)} stops on space ${target}.`);
        notifyPowerTriggered(s, baby, 'Really Huge');
        break;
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
  const before = placesNow(s);
  victim.eliminated = true;
  victim.tripped = false;
  victim.eliminatedOrder = 1 + Math.max(0, ...s.activeRacers.map((r) => r.eliminatedOrder ?? 0));
  addLog(s, 'hazard', `${racerWithOwner(s, victim)} is out of this race: ${reason}`);
  tell(s, victim.ownerId, `Your ${getRacerDisplayName(s, victim)} is out of this race: ${reason}`);

  emitCutscene(s, {
    kind: 'elimination',
    title: `${getRacerDisplayName(s, victim)} is out!`,
    subtitle: reason.replace(/^[a-z]/, (start) => start.toUpperCase()),
    accentColor: '#ef4444',
    playerIds: [victim.ownerId],
    // A racer that has only itself to blame stands there alone.
    ...(killer && killer !== victim
      ? { leftRacerId: killer.racerId, leftName: getRacerDisplayName(s, killer), leftLabel: getPlayer(s, killer.ownerId)?.name ?? '', leftStat: 'Did it' }
      : useWeremouthToken ? { leftName: 'W.E.R.E.M.O.U.T.H.', leftStat: 'Did it' } : {}),
    rightRacerId: victim.racerId,
    rightName: getRacerDisplayName(s, victim),
    rightLabel: getPlayer(s, victim.ownerId)?.name ?? '',
    rightStat: 'Out',
    badgeText: 'OUT OF THIS RACE',
    useWeremouthToken,
    before,
  });

  if (s.hogHolderInstanceId === victim.instanceId) {
    s.hogHolderInstanceId = null;
  }
  if (s.secondHogHolderId === victim.instanceId) s.secondHogHolderId = null;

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
    if (remaining.length === 1) {
      addLog(s, 'info', `Nobody else is left on the track: ${racerWithOwner(s, remaining[0])} runs home.`);
      awardFinishPlace(s, remaining[0], true);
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
  const table = placesNow(s);
  addLog(s, 'twist', `TWIST! ${def.name} ${def.shortText}`);

  emitCutscene(s, {
    kind: 'twist',
    title: def.name,
    subtitle: def.fullText,
    accentColor: def.accentColor,
    twistId,
    badgeText: 'TWIST CARD!',
    before: table,
  });

  // Its own two cards each report what they did.
  if (twistId === 'fans_demand_chaos') {
    applyTwist(s, twistId, triggerRacer, chainBudget);
    return;
  }
  const cardId = s.lastCutscene!.id;
  const resultId = s.nextCutsceneId++;
  const before = new Map(s.activeRacers.map((r) => [r.instanceId, { ...r }]));
  const logFrom = s.nextEventId;
  applyTwist(s, twistId, triggerRacer, chainBudget);
  const notes = s.log.filter((l) => l.id >= logFrom && l.kind === 'twist').map((l) => l.text);
  const outcomes = s.activeRacers.flatMap((r) => describeTwistOutcome(before.get(r.instanceId), r));
  if (outcomes.length === 0 && notes.length === 0) return;
  for (const o of outcomes) {
    const r = getRacer(s, o.instanceId)!;
    if (!o.out) tell(s, r.ownerId, `${def.name} Your ${getRacerDisplayName(s, r)}: ${o.text}.`);
  }
  // Whoever it has thrown out stays on the board until the pop-up says so.
  const after = placesNow(s);
  for (const o of outcomes) if (o.out) after.racers[o.instanceId].eliminated = false;
  const result: CutsceneEvent = {
    id: resultId,
    kind: 'twist_result',
    title: 'What happened',
    subtitle: def.name,
    accentColor: def.accentColor,
    badgeText: 'TWIST RESULT',
    outcomes,
    ...(notes.length > 0 ? { notes } : {}),
    before: after,
  };
  // The result names everyone the card knocked out, so it stands in for their own pop-ups.
  const scenes = (s.recentCutscenes ?? []).filter((c) => c.id <= cardId || c.kind !== 'elimination');
  s.recentCutscenes = [...scenes, result].sort((a, b) => a.id - b.id);
  s.lastCutscene = s.recentCutscenes[s.recentCutscenes.length - 1];
}

function describeTwistOutcome(was: ActiveRacer | undefined, now: ActiveRacer): TwistOutcome[] {
  if (!was) return [];
  const out = now.eliminated && !was.eliminated;
  const notes: string[] = [];
  if (now.space !== was.space) notes.push(`Space ${was.space} → ${now.space}`);
  if (now.finishedPlace !== was.finishedPlace && now.finishedPlace) {
    notes.push(`Finished ${now.finishedPlace === 1 ? '1st' : '2nd'}`);
  }
  if (now.tripped && !was.tripped) notes.push('Tripped');
  if (now.fixedDieRoll !== was.fixedDieRoll && now.fixedDieRoll) notes.push(`Always rolls a ${now.fixedDieRoll}`);
  if (out) notes.push('Out of this race');
  return notes.length > 0 ? [{ instanceId: now.instanceId, text: notes.join(' • '), out }] : [];
}

function applyTwist(
  s: MagicalAthleteState,
  twistId: TwistId,
  triggerRacer: ActiveRacer | null,
  chainBudget: number
): void {
  switch (twistId) {
    case 'containment_breach': {
      s.weremouthSpace = getStartSpace(s);
      addLog(s, 'twist', 'The W.E.R.E.M.O.U.T.H. waits at the start. After every turn it rolls the die and walks.');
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
      addLog(s, 'twist', 'Everybody turns around: the race runs the other way, and the start is the finish now.');
      finishRacersLeftOnStart(s);
      break;
    }
    case 'conveyor_belt': {
      const target = s.raceDirection === 1 ? 1 : 29;
      const warped = getActiveUnfinishedRacers(s);
      for (const r of warped) {
        const from = r.space;
        r.space = target;
        recordLeg(s, r, from);
      }
      s.globalMoveBonus += 3;
      addLog(s, 'twist', `Every racer jumps to space ${target} and moves 3 more after each roll.`);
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
      addLog(s, 'twist', `${plural(chips.length, 'chip')} ${chips.length === 1 ? 'lies' : 'lie'} on the track: stop on one for 1 point.`);
      break;
    }
    case 'randomness_ceased': {
      // "All players roll their die: that's what they roll for anything for the rest of the race."
      for (const p of s.players) {
        const mine = getActiveUnfinishedRacers(s).filter((r) => r.ownerId === p.id);
        if (mine.length === 0) continue;
        const locked = rollDieRaw(s);
        for (const r of mine) r.fixedDieRoll = locked;
        const names = listNames(mine.map((r) => getRacerDisplayName(s, r)));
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
        addLog(s, 'twist', `${racerWithOwner(s, l)} is last, gets the Roast Chicken and moves 7.`);
        moveRacer(s, l, 7, { cause: 'twist' });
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
        'Season Finale! Once 1st and 2nd are decided, those two race once more, one against one, for gold and silver.'
      );
      // A Whirl can carry a racer past the twist gate, so 1st place may already be in. Its Gold
      // waits for the finale like everyone else's.
      const early = getRacer(s, s.firstPlaceId);
      if (early) {
        for (const p of s.players) p.trophies = p.trophies.filter((t) => t.race !== s.raceNumber);
        addLog(s, 'twist', `${racerWithOwner(s, early)} gets no gold yet: the Season Finale decides.`);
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
        const comesBack = p !== undefined && s.raceNumber < s.totalRaces;
        if (comesBack) p.extraNextRaceIds.push(triggerRacer.racerId);
        eliminateRacer(s, triggerRacer, `it stepped on a Time Imp${comesBack ? ', and runs as an extra racer in the next race' : ''}.`);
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
    addLog(s, 'twist', `${racerWithOwner(s, r)} was still on the old start, which is the finish now!`);
    awardFinishPlace(s, r);
  }
}

/** `lastStanding`: placed because nobody else is left, not by crossing the line. */
function awardFinishPlace(s: MagicalAthleteState, finisher: ActiveRacer, lastStanding = false): void {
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
        `${racerWithOwner(s, doppel)} throws out ${racerWithOwner(s, finisher)} and takes over its power.`
      );
      eliminateRacer(s, finisher, 'Doppelgängster threw it out at the finish and has its power now.', doppel);
      return;
    }
    // Rulebook: "If I finish first, I am indeed eliminated."
    if (!lastStanding && hasPower(s, finisher, 'doppelgangster')) {
      eliminateRacer(s, finisher, 'it fell for its own trick at the finish.', finisher);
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
      addLog(s, 'podium', `🏁 ${racerWithOwner(s, finisher)} is 1st and goes on to the Season Finale!`);
      tell(s, finisher.ownerId, `Your ${getRacerDisplayName(s, finisher)} is home in 1st place and races once more for the gold.`);
    } else {
      const goldPts = getGoldPointsForRace(s.raceNumber);
      owner?.trophies.push({ race: s.raceNumber, place: 1, points: goldPts });
      addLog(s, 'podium', `🥇 ${racerWithOwner(s, finisher)} wins race ${s.raceNumber}: ${plural(goldPts, 'point')}!`);
      tell(s, finisher.ownerId, `Your ${getRacerDisplayName(s, finisher)} is home in 1st place: ${plural(goldPts, 'point')} for you!`);
    }

    // Stepdad: 3 points if the stepkid finishes 1st
    for (const r of findActiveRacersWithPower(s, 'stepdad')) {
      if (getStepkid(s, r)?.instanceId !== finisher.instanceId) continue;
      addBronze(s, r.ownerId, 3, 'Stepdad: the racer he helps came in 1st');
      notifyPowerTriggered(s, r, 'Step Up');
      if (raceEnded(s)) return;
    }

    // Check Mastermind prediction!
    // A Mastermind that predicted itself wins both 1st and 2nd.
    const masterminds = s.activeRacers.filter(
      (m) => !m.eliminated && m.mastermindPickId === finisher.instanceId && (m === finisher || m.finishedPlace === null)
    );
    if (masterminds.length > 0) {
      const mm = masterminds[0];
      if (mm !== finisher) mm.finishedPlace = 2;
      s.secondPlaceId = mm.instanceId;
      const silverPts = getSilverPointsForRace(s.raceNumber);
      const mmOwner = getPlayer(s, mm.ownerId);
      if (finaleNext) {
        addLog(s, 'podium', `🧠 ${racerWithOwner(s, mm)} guessed the winner, is 2nd and goes on to the Season Finale!`);
        tell(s, mm.ownerId, `Your ${getRacerDisplayName(s, mm)} guessed the winner: it is 2nd and races once more for the gold.`);
      } else {
        mmOwner?.trophies.push({ race: s.raceNumber, place: 2, points: silverPts });
        addLog(s, 'podium', `🧠 ${racerWithOwner(s, mm)} guessed the winner and is 2nd: ${plural(silverPts, 'point')}!`);
        tell(s, mm.ownerId, `Your ${getRacerDisplayName(s, mm)} guessed the winner and is 2nd: ${plural(silverPts, 'point')} for you!`);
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
      addLog(s, 'podium', `🏁 ${racerWithOwner(s, finisher)} is 2nd and goes on to the Season Finale!`);
      tell(s, finisher.ownerId, `Your ${getRacerDisplayName(s, finisher)} is home in 2nd place and races once more for the gold.`);
    } else {
      const silverPts = getSilverPointsForRace(s.raceNumber);
      owner?.trophies.push({ race: s.raceNumber, place: 2, points: silverPts });
      addLog(s, 'podium', `🥈 ${racerWithOwner(s, finisher)} is 2nd: ${plural(silverPts, 'point')}!`);
      tell(s, finisher.ownerId, `Your ${getRacerDisplayName(s, finisher)} is home in 2nd place: ${plural(silverPts, 'point')} for you!`);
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
        addBronze(s, r.ownerId, 3, 'Gloth is not past the second corner');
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
    note: `${firstName} and ${secondName} race once more, one against one, from the second corner: ${goldPts} points for the winner, ${silverPts} for the other. ${firstName} goes first.`,
    seasonFinale: 'next',
  };
  addLog(
    s,
    'twist',
    `🏁 ${firstName} and ${secondName} go on to the Season Finale. Everybody else keeps the points they have.`
  );
  s.promptQueue = [];
  s.turn = null;
  s.phase = 'race_summary';
  emitCutscene(s, {
    kind: 'podium',
    title: 'Season Finale!',
    subtitle: `${firstName} and ${secondName} came in 1st and 2nd. Now they race once more, one against one, for gold and silver.`,
    accentColor: getTwistDef('season_finale').accentColor,
    leftRacerId: first.racerId,
    leftName: firstName,
    leftLabel: `1st • ${getPlayer(s, first.ownerId)?.name ?? ''}`,
    leftStat: 'Goes first',
    rightRacerId: second.racerId,
    rightName: secondName,
    rightLabel: `2nd • ${getPlayer(s, second.ownerId)?.name ?? ''}`,
    rightStat: '',
    badgeText: 'TWIST CARD',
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
    if (!r.eliminated) sittingOut.push(racerWithOwner(s, r));
    r.eliminated = true;
    r.tripped = false;
  }
  for (const r of [first, second]) {
    r.finishedPlace = null;
    r.space = startSpace;
    r.turnStartSpace = startSpace;
    r.tripped = false;
    r.mastermindPickId = null;
    r.copyCatTargetId = null;
    r.krakenUsed = false;
  }
  s.firstPlaceId = null;
  s.secondPlaceId = null;
  s.hogHolderInstanceId = null;
  s.secondHogHolderId = null;
  s.turnOrderIds = [first.instanceId, second.instanceId];
  s.turnCursor = 0;
  s.turn = null;
  s.promptQueue = [];
  s.preRaceQueue = [];
  s.seasonFinale = { ...sf, stage: 'running' };

  addLog(
    s,
    'twist',
    `🏁 SEASON FINALE! ${racerWithOwner(s, first)} and ${racerWithOwner(s, second)} start on the second corner (space ${startSpace}). ${getRacerDisplayName(s, first)} goes first.`
  );
  if (sittingOut.length > 0) {
    addLog(s, 'info', `${listNames(sittingOut)} ${sittingOut.length === 1 ? 'watches' : 'watch'} the finale.`);
  }

  applyStartOfRacePowers(s, [first, second]);
  s.phase = 'pre_race';
  advancePreRaceQueue(s);
  return true;
}

function concludeRace(s: MagicalAthleteState, cancelledBySpoilsportId: string | null, stuckInLoop = false): void {
  if (s.phase === 'race_summary' || s.phase === 'game_over') return;

  if (s.seasonFinale?.stage === 'pending') {
    const first = getRacer(s, s.firstPlaceId);
    const second = getRacer(s, s.secondPlaceId);
    if (!cancelledBySpoilsportId && first && second && first !== second) {
      announceSeasonFinale(s, first, second);
      return;
    }
    // No one-on-one (nobody else made it to the line, or Spoilsport cancelled the race): a racer
    // that already finished 1st takes the Gold.
    s.seasonFinale = null;
    if (first) {
      const goldPts = getGoldPointsForRace(s.raceNumber);
      const owner = getPlayer(s, first.ownerId);
      owner?.trophies.push({ race: s.raceNumber, place: 1, points: goldPts });
      addLog(
        s,
        'podium',
        `🥇 ${cancelledBySpoilsportId ? 'There is no Season Finale any more' : 'Nobody else is left for the Season Finale'}, so ${racerWithOwner(s, first)} wins the gold: ${plural(goldPts, 'point')}!`
      );
      if (second === first) {
        const silverPts = getSilverPointsForRace(s.raceNumber);
        owner?.trophies.push({ race: s.raceNumber, place: 2, points: silverPts });
        addLog(s, 'podium', `🥈 ${racerWithOwner(s, first)} gets the silver as well: ${plural(silverPts, 'point')}!`);
      }
    }
  }
  const wasSeasonFinale = s.seasonFinale?.stage === 'running';

  // End-of-race powers (Gloth): a cancelled race still ended
  applyEndOfRacePowers(s);

  // Rulebook, Spoilsport: "No one gets any points for 1st or 2nd, unless they've finished when this
  // happens. If so, they get their points." So the places already taken stand.
  // Record 1st-place winner for Twin
  const firstRacer = getRacer(s, s.firstPlaceId);
  const secondRacer = getRacer(s, s.secondPlaceId);
  if (firstRacer && !s.previousWinners.includes(firstRacer.racerId)) {
    s.previousWinners.push(firstRacer.racerId);
  }

  // Queue Re-Runner permanently for remaining races
  for (const r of s.activeRacers) {
    if (r.racerId === 're_runner' && !r.isExtra && s.raceNumber < s.totalRaces) {
      const orig = getPlayer(s, r.originalOwnerId);
      if (orig && !orig.permanentExtraIds.includes('re_runner')) {
        orig.permanentExtraIds.push('re_runner');
        addLog(s, 'power', `Re-Runner runs for ${orig.name === 'You' ? 'you' : orig.name} as an extra racer in every race from now on.`);
      }
    }
  }

  const bronzeDeltaByPlayer = bronzeDeltaSinceRaceStart(s);

  const firstPoints = firstRacer ? getGoldPointsForRace(s.raceNumber) : 0;
  const secondPoints = secondRacer ? getSilverPointsForRace(s.raceNumber) : 0;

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
      ? firstRacer
        ? 'Spoilsport was too far behind and called off the race. The first place stands, but nobody gets silver.'
        : 'Spoilsport was too far behind and called off the race: nobody gets gold or silver.'
      : firstRacer && secondRacer
      ? `${getRacerDisplayName(s, firstRacer)} is 1st and ${getRacerDisplayName(s, secondRacer)} is 2nd.`
      : stuckInLoop
      ? firstRacer
        ? 'The others were stuck in a loop, so nobody gets silver.'
        : 'The racers were stuck in a loop, so the race ended without a winner.'
      : firstRacer
      ? 'Nobody else was left in the race, so nobody gets silver.'
      : 'Nobody reached the finish.',
    ...(wasSeasonFinale ? { seasonFinale: 'done' as const } : {}),
  };

  s.raceSummaries.push(summary);
  s.lastRaceSummary = summary;
  // The Season Finale is an extra one-on-one: the main race already decided who starts next.
  if (!wasSeasonFinale || s.players.length <= 3) s.nextStartPlayerId = pickNextStartPlayer(s, summary);
  s.promptQueue = [];
  s.turn = null;
  s.phase = 'race_summary';

  const lastRace = s.raceNumber >= s.totalRaces;
  const place = (n: 1 | 2, r: ActiveRacer) => `${n === 1 ? '1st' : '2nd'} • ${getPlayer(s, r.ownerId)?.name ?? ''}`;
  emitCutscene(s, {
    kind: 'podium',
    title: cancelledBySpoilsportId ? 'The race is called off!' : wasSeasonFinale ? 'The Season Finale is over!' : `Race ${s.raceNumber} is over!`,
    subtitle: [
      firstRacer && secondRacer ? '' : summary.note,
      // Who is ahead before the points are counted would give the winner away.
      lastRace ? 'That was the last race. Now the points are counted.' : leadText(s),
    ].filter(Boolean).join(' '),
    accentColor: '#fbbf24',
    leftRacerId: firstRacer?.racerId,
    leftName: firstRacer ? getRacerDisplayName(s, firstRacer) : 'Nobody is 1st',
    leftLabel: firstRacer ? place(1, firstRacer) : '',
    leftStat: firstRacer ? `+${plural(firstPoints, 'point')}` : '',
    rightRacerId: secondRacer?.racerId,
    rightName: secondRacer ? getRacerDisplayName(s, secondRacer) : 'Nobody is 2nd',
    rightLabel: secondRacer ? place(2, secondRacer) : '',
    rightStat: secondRacer ? `+${plural(secondPoints, 'point')}` : '',
    badgeText: `RACE ${s.raceNumber} OF ${s.totalRaces}`,
  });
  if (lastRace) {
    finalizeTournamentWinners(s);
    s.phase = 'game_over';
  }
}

/** "Rose leads with 5 points." */
function leadText(s: MagicalAthleteState): string {
  const best = Math.max(...s.players.map(getPlayerTotalPoints));
  const ahead = s.players.filter((p) => getPlayerTotalPoints(p) === best).map((p) => p.name);
  if (best === 0) return 'Nobody has a point yet.';
  if (ahead.length === s.players.length) return `Everybody has ${plural(best, 'point')}.`;
  const names = listNames(youFirst(ahead));
  return ahead.length > 1
    ? `${names} lead with ${plural(best, 'point')} each.`
    : `${names} ${names === 'You' ? 'lead' : 'leads'} with ${plural(best, 'point')}.`;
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
    why = 'the fewest points in this race';
  } else {
    const out = s.activeRacers.filter((r) => r.eliminated && r.eliminatedOrder);
    const running = getActiveUnfinishedRacers(s);
    if (out.length > 0) {
      const first = Math.min(...out.map((r) => r.eliminatedOrder!));
      tied = out.filter((r) => r.eliminatedOrder === first).map((r) => r.ownerId);
      why = 'the first racer that was out';
    } else if (running.length > 0) {
      const back = Math.min(...running.map((r) => getTrackProgress(s, r.space)));
      tied = running.filter((r) => getTrackProgress(s, r.space) === back).map((r) => r.ownerId);
      why = 'the racer that was last';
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
  addLog(s, 'info', `${name} ${name === 'You' ? 'go' : 'goes'} first in the next race: ${why}.`);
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
    resolveStopEffects(s, r, { chain, spaceOnly });
  }
}

function logPlaceSwap(s: MagicalAthleteState, a: ActiveRacer, b: ActiveRacer): void {
  addLog(s, 'power', `${racerWithOwner(s, a)} changes places with ${racerWithOwner(s, b)} (${spaceName(s, a.space)} ↔ ${spaceName(s, b.space)}).`);
  tell(s, b.ownerId, `${racerWithOwner(s, a)} changed places with your ${getRacerDisplayName(s, b)}: it is on space ${a.space} now.`);
}

/** Swaps two racers' spaces. Both warp at once, so they never share a space; then both land. */
function swapSpaces(s: MagicalAthleteState, a: ActiveRacer, b: ActiveRacer): void {
  if (a.space === b.space) return;
  const oldA = a.space;
  const oldB = b.space;
  [a.space, b.space] = [oldB, oldA];
  recordLeg(s, a, oldA);
  recordLeg(s, b, oldB);
  const aSpace = a.space;
  const bSpace = b.space;
  const chain: LandingChain = new Set();
  for (const [r, space] of [[a, aSpace], [b, bSpace]] as const) {
    // Skip a racer that the other one's landing has already moved on.
    if (s.phase !== 'racing' || r.eliminated || r.finishedPlace !== null || r.space !== space) continue;
    applyHugeBabyBump(s, r, chain);
    resolveStopEffects(s, r, { chain });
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
  const from = racer.space;
  racer.space = clamped;
  recordLeg(s, racer, from, landing.viaWhirl);
  addLog(s, 'power', `${racerWithOwner(s, racer)} jumps to space ${clamped}: ${reason}.`);
  if (landing.told) tell(s, racer.ownerId, `${landing.told} your ${getRacerDisplayName(s, racer)} to space ${clamped}.`);
  if (clamped === getFinishSpace(s)) {
    awardFinishPlace(s, racer);
    return;
  }
  applyHugeBabyBump(s, racer, chain);
  resolveStopEffects(s, racer, { ...landing, chain });
}

interface LandingOptions {
  chain?: LandingChain;
  /** Arrived together with other racers: track spaces only, no stop powers. */
  spaceOnly?: boolean;
  /** Arrived through a whirl: its other end does not send the racer back. */
  viaWhirl?: boolean;
  /** For the racer's player, when somebody else did it: "Hypnotist pulls". */
  told?: string;
}

interface MoveOptions {
  cause: 'main' | 'power' | 'track' | 'twist';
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
  if (s.phase !== 'racing' || racer.eliminated || racer.finishedPlace !== null) return;
  if (signedSteps === 0) return;

  const startSpace = racer.space;
  const startProgress = getTrackProgress(s, startSpace);
  const deltaDir = signedSteps > 0 ? 1 : -1;
  const stepSign = deltaDir * s.raceDirection; // +1 toward higher index, -1 toward lower index
  const absSteps = Math.abs(signedSteps);
  const isLeaptoad = hasPower(s, racer, 'leaptoad');

  // Track Twist threshold crossing (13 → 14)
  let crossedTwist = false;
  let curSpace = startSpace;
  const occupiedOtherSpaces = new Set(
    getActiveUnfinishedRacers(s)
      .filter((o) => o.instanceId !== racer.instanceId)
      .map((o) => o.space)
  );

  let stepsTaken = 0;
  let jumpedSpaces = 0;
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
      jumpedSpaces++;
      continue; // Leaptoad skips occupied spaces for free
    }
    stepsTaken++;
    if (curSpace === getFinishSpace(s)) break;
  }

  // Stickler: other racers may only cross with an exact move. Checked on the path actually taken,
  // so spaces Leaptoad jumps over count too.
  if (signedSteps > 0 && curSpace === getFinishSpace(s) && stepsTaken < absSteps) {
    const stickler = findActiveRacersWithPower(s, 'stickler', racer.instanceId)[0];
    if (stickler) {
      const exactly = `with Stickler in the race only an exact ${30 - startProgress} brings it home`;
      addLog(s, 'power', `${racerWithOwner(s, racer)} stays where it is: ${exactly}.`);
      tell(s, racer.ownerId, `Your ${getRacerDisplayName(s, racer)} stays where it is: ${exactly}.`);
      notifyPowerTriggered(s, stickler, 'Actually…');
      return;
    }
  }

  // Suckerfish on this space can come along to wherever the racer stops.
  const riders = opts.spaceOnly
    ? []
    : findActiveRacersWithPower(s, 'suckerfish', racer.instanceId).filter((o) => o.space === startSpace);

  racer.space = curSpace;
  recordLeg(s, racer, startSpace);
  // Huge Baby puts a racer that would stop on her space one space behind: passing counts from there.
  const pushedBack =
    curSpace !== 0 &&
    curSpace !== 30 &&
    !hasPower(s, racer, 'huge_baby') &&
    findActiveRacersWithPower(s, 'huge_baby', racer.instanceId).some((b) => b.space === curSpace);
  const endProgress = getTrackProgress(s, curSpace) - (pushedBack ? 1 : 0);

  addLog(
    s,
    signedSteps < 0 ? 'hazard' : opts.cause === 'main' ? 'roll' : 'power',
    `${racerWithOwner(s, racer)} moved ${plural(absSteps, 'space')}${signedSteps < 0 ? ' back' : ''} (${spaceName(s, startSpace)} → ${spaceName(s, curSpace)}).`
  );

  if (s.turn && curSpace !== startSpace) {
    const delta = getTrackProgress(s, curSpace) - startProgress;
    for (const sk of riders) {
      // The same ride twice in a turn is a loop (Romantic and Suckerfish around a −4 arrow).
      const ride = `${sk.instanceId}<${racer.instanceId}:${startSpace}>${curSpace}`;
      const seen = (s.turn.ridesOffered ??= []);
      if (seen.includes(ride)) continue;
      seen.push(ride);
      s.promptQueue.push({
        kind: 'reaction_choice',
        actorPlayerId: sk.ownerId,
        reactionKind: 'suckerfish',
        sourceInstanceId: sk.instanceId,
        targetInstanceId: racer.instanceId,
        moveDelta: delta,
        fromSpace: startSpace,
      });
    }
  }
  for (let n = 0; n < jumpedSpaces; n++) notifyPowerTriggered(s, racer, `Jumpfrog ${n + 1}`);

  // Passing. Rulebook: start a move behind a racer and end it ahead of them, "or if they're moving
  // backwards, they start ahead and end behind".
  if (endProgress !== startProgress) {
    const low = Math.min(startProgress, endProgress);
    const high = Math.max(startProgress, endProgress);
    const passedRacers = getActiveUnfinishedRacers(s).filter((other) => {
      if (other.instanceId === racer.instanceId) return false;
      const op = getTrackProgress(s, other.space);
      return low < op && op < high;
    });

    if (passedRacers.length > 0) {
      // Streaker earns +1 point per main move passing >= 1 racer
      if (opts.cause === 'main' && hasPower(s, racer, 'streaker')) {
        addBronze(s, racer.ownerId, 1, 'Streaker ran past somebody');
        notifyPowerTriggered(s, racer, 'Exhibit B');
      }

      for (const other of passedRacers) {
        if (raceEnded(s) || racer.eliminated) return;
        if (other.eliminated || other.finishedPlace !== null) continue;
        // Banana trips passing racer
        if (hasPower(s, other, 'banana')) {
          racer.tripped = true;
          addLog(s, 'power', `${racerWithOwner(s, racer)} slipped on ${racerWithOwner(s, other)} and tripped.`);
          tell(s, racer.ownerId, `Your ${getRacerDisplayName(s, racer)} slipped on ${racerWithOwner(s, other)} and tripped: ${afterTrip(s, racer)}.`);
          notifyPowerTriggered(s, other, 'The Slip');
        }
        // Penguin trips when passed
        if (hasPower(s, other, 'penguin')) {
          other.tripped = true;
          addLog(s, 'power', `${racerWithOwner(s, other)} was passed and lies on its tummy: its next roll counts double.`);
          tell(s, other.ownerId, `Your ${getRacerDisplayName(s, other)} was passed and lies on its tummy: its next roll counts double.`);
          notifyPowerTriggered(s, other, 'Tummy Time');
        }
        // Centaur knocks passed racers back -2
        if (hasPower(s, racer, 'centaur')) {
          addLog(s, 'power', `${racerWithOwner(s, racer)} runs past ${racerWithOwner(s, other)} and kicks it 2 spaces back.`);
          tell(s, other.ownerId, `${racerWithOwner(s, racer)} ran past your ${getRacerDisplayName(s, other)} and kicked it 2 spaces back.`);
          moveRacer(s, other, -2, { cause: 'power' });
          notifyPowerTriggered(s, racer, `Hoofwhack of ${getRacerDisplayName(s, other)}`);
        }
        // Magical Athlete roll 6 trips passed racers
        if (opts.tripPassed) {
          other.tripped = true;
          addLog(s, 'power', `${racerWithOwner(s, racer)} runs past ${racerWithOwner(s, other)} and trips it.`);
          tell(s, other.ownerId, `${racerWithOwner(s, racer)} ran past and tripped your ${getRacerDisplayName(s, other)}: ${afterTrip(s, other)}.`);
          notifyPowerTriggered(s, racer, `Roll Table trip of ${getRacerDisplayName(s, other)}`);
        }
        // Bite Mark / W.E.R.E.M.O.U.T.H. eliminates passed racers!
        if (opts.weremouthPassElim || racer.isWeremouth) {
          eliminateRacer(s, other, `${racerWithOwner(s, racer)} ran past and ate it.`, racer, true);
          notifyPowerTriggered(s, racer, `Huuaarrgghhhh of ${getRacerDisplayName(s, other)}`);
        }
      }
    }
  }

  if (s.phase !== 'racing' || racer.eliminated) return;
  // A power set off on the way has already moved this racer on, and it landed there.
  if (racer.space !== curSpace) return;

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
  resolveStopEffects(s, racer, { chain, spaceOnly: opts.spaceOnly });
}

function resolveStopEffects(
  s: MagicalAthleteState,
  mover: ActiveRacer,
  { chain = new Set<string>(), spaceOnly = false, viaWhirl = false }: LandingOptions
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
    addBronze(s, mover.ownerId, 1, `a chip on space ${mover.space}`);
  }

  // 2. Bonkbug Infestation twist (last 2 spaces before finish → -5)
  if (s.activeTwists.includes('bonkbug_infestation')) {
    const prog = getTrackProgress(s, mover.space);
    if (prog === 28 || prog === 29) {
      addLog(s, 'twist', `The Bonkbugs send ${racerWithOwner(s, mover)} 5 spaces back.`);
      tell(s, mover.ownerId, `The Bonkbugs before the finish send your ${getRacerDisplayName(s, mover)} 5 spaces back.`);
      moveRacer(s, mover, -5, { cause: 'twist', chain, spaceOnly });
      return;
    }
  }

  // 3. Track Space Effects (Star / Trip / Arrow / Whirl)
  const spDef = getTrackDef(s.trackId).spaces[mover.space];
  if (spDef?.kind === 'star') {
    addBronze(s, mover.ownerId, 1, `the star on space ${mover.space}`);
  } else if (spDef?.kind === 'trip') {
    mover.tripped = true;
    addLog(s, 'hazard', `${racerWithOwner(s, mover)} fell over a Trip rock (space ${mover.space}).`);
    tell(s, mover.ownerId, `Your ${getRacerDisplayName(s, mover)} fell over a Trip rock: ${afterTrip(s, mover)}.`);
  } else if (spDef?.kind === 'arrow' && spDef.arrowDelta) {
    const push = `${plural(Math.abs(spDef.arrowDelta), 'space')} ${spDef.arrowDelta > 0 ? 'ahead' : 'back'}`;
    addLog(s, 'info', `The arrow on space ${mover.space} pushes ${racerWithOwner(s, mover)} ${push}.`);
    tell(s, mover.ownerId, `The arrow on space ${mover.space} pushes your ${getRacerDisplayName(s, mover)} ${push}.`);
    moveRacer(s, mover, spDef.arrowDelta, { cause: 'track', chain, spaceOnly });
    return;
  } else if (spDef?.kind === 'whirl' && spDef.whirlTarget !== undefined && !viaWhirl) {
    warpRacer(s, mover, spDef.whirlTarget, 'through the whirl tube', {
      chain,
      spaceOnly,
      viaWhirl: true,
      told: `The whirl tube on space ${mover.space} takes`,
    });
    return;
  }
  if (spaceOnly) return;

  const othersHere = getActiveUnfinishedRacers(s).filter(
    (o) => o.instanceId !== mover.instanceId && o.space === mover.space
  );

  // 4. Hog steal: stopping on the Hog rider's space steals the Hog!
  for (const key of ['hogHolderInstanceId', 'secondHogHolderId'] as const) {
    const holder = getRacer(s, s[key]);
    if (holder && holder !== mover && !holder.eliminated && holder.space === mover.space) {
      s[key] = mover.instanceId;
      addLog(s, 'power', `${racerWithOwner(s, mover)} takes the Hog from ${racerWithOwner(s, holder)}: 2 more spaces on every main move.`);
      tell(s, holder.ownerId, `${racerWithOwner(s, mover)} takes the Hog from your ${getRacerDisplayName(s, holder)}, and with it the 2 extra spaces.`);
      tell(s, mover.ownerId, `Your ${getRacerDisplayName(s, mover)} takes the Hog: 2 more spaces on every main move.`);
    }
  }

  // 5. M.O.U.T.H. chomp if exactly 1 other racer on space
  if (othersHere.length === 1 && hasPower(s, mover, 'mouth')) {
    eliminateRacer(s, othersHere[0], `${racerWithOwner(s, mover)} stopped on its space and ate it.`, mover);
    notifyPowerTriggered(s, mover, 'Chomp');
    if (s.phase !== 'racing') return;
  }

  // 6. Romantic reacts when anyone stops on a space with exactly 1 other racer
  if (othersHere.length === 1) {
    const romantics = findActiveRacersWithPower(s, 'romantic');
    for (const rom of romantics) {
      if (s.phase !== 'racing') break;
      addLog(s, 'power', `${racerWithOwner(s, rom)} sees two racers together and moves 2.`);
      moveRacer(s, rom, 2, { cause: 'power', chain });
      notifyPowerTriggered(s, rom, 'Ah, Love!');
    }
  }

  if (s.phase !== 'racing') return;
  // The mover may be Romantic herself and have just crossed the line.
  if (mover.eliminated || mover.finishedPlace !== null) return;

  // 7. Baba Yaga mutual trip
  if (othersHere.length > 0) {
    if (hasPower(s, mover, 'baba_yaga')) {
      for (const o of othersHere) {
        if (!o.eliminated) {
          o.tripped = true;
          addLog(s, 'power', `${racerWithOwner(s, mover)} stops on the space of ${racerWithOwner(s, o)} and trips it.`);
          tell(s, o.ownerId, `${racerWithOwner(s, mover)} stopped on the space of your ${getRacerDisplayName(s, o)} and tripped it: ${afterTrip(s, o)}.`);
        }
      }
      notifyPowerTriggered(s, mover, 'Leg It');
    } else {
      const baba = othersHere.find((o) => !o.eliminated && hasPower(s, o, 'baba_yaga'));
      if (baba) {
        mover.tripped = true;
        addLog(s, 'power', `${racerWithOwner(s, mover)} stops on the space of ${racerWithOwner(s, baba)} and trips.`);
        tell(s, mover.ownerId, `Your ${getRacerDisplayName(s, mover)} stopped on the space of ${racerWithOwner(s, baba)} and tripped: ${afterTrip(s, mover)}.`);
        notifyPowerTriggered(s, baba, 'Leg It');
      }
    }
  }

  // 8. Hotel charges 1 pt or trips stopper
  const hotels = othersHere.filter((o) => !o.eliminated && hasPower(s, o, 'hotel'));
  for (const hotel of hotels) {
    if (s.phase !== 'racing') return;
    const stopper = getPlayer(s, mover.ownerId);
    if (stopper && stopper.bronzePoints > 0) {
      addBronze(s, stopper.id, -1, 'a night at the Hotel');
      addBronze(s, hotel.ownerId, 1, 'a guest at the Hotel');
    } else {
      mover.tripped = true;
      addLog(s, 'power', `${racerWithOwner(s, mover)} cannot pay the Hotel and trips.`);
      tell(s, mover.ownerId, `Your ${getRacerDisplayName(s, mover)} stopped at the Hotel, and you have no loose point to pay: it tripped, so ${afterTrip(s, mover)}.`);
    }
    notifyPowerTriggered(s, hotel, 'Monopolize');
  }

  // 9. Duelist: may duel whenever a racer shares its space, any number of times in a turn
  if (!s.turn || raceEnded(s) || mover.eliminated || mover.finishedPlace !== null) return;
  // Earlier powers may have moved someone on: a duel needs both racers on the same space.
  const here = othersHere.filter((o) => !o.eliminated && o.finishedPlace === null && o.space === mover.space);
  const duelist = hasPower(s, mover, 'duelist') ? mover : here.find((o) => hasPower(s, o, 'duelist'));
  const opponents = duelist === mover ? here : [mover];
  const duels = s.turn.duelsOffered ?? 0;
  if (duelist && opponents.length > 0 && duels < MAX_DUELS_PER_TURN) {
    s.turn.duelsOffered = duels + 1;
    s.promptQueue.push({
      kind: 'reaction_choice',
      actorPlayerId: duelist.ownerId,
      reactionKind: 'duelist',
      sourceInstanceId: duelist.instanceId,
      targetInstanceId: opponents[0].instanceId,
      targetOptions: opponents.map((o) => o.instanceId),
    });
  }
}

// ============================================================================
// MAIN MOVE MODIFIER COMPUTATION
// ============================================================================

/** Stepdad's stepkid: the next racer clockwise that is not its own player's. Eliminated ones are replaced. */
function getStepkid(s: MagicalAthleteState, stepdad: ActiveRacer): ActiveRacer | undefined {
  const len = s.turnOrderIds.length;
  const slot = s.turnOrderIds.indexOf(stepdad.instanceId);
  if (slot < 0) return undefined;
  for (let i = 1; i < len; i++) {
    const r = getRacer(s, s.turnOrderIds[(slot + i) % len]);
    if (r && !r.eliminated && r.ownerId !== stepdad.ownerId) return r;
  }
  return undefined;
}

interface MoveModifier {
  delta: number;
  /** The racer whose power this is; or a name for twists and the Hog, which are not racers. */
  source: ActiveRacer | string;
  label?: string;
}

function listMainMoveModifiers(s: MagicalAthleteState, racer: ActiveRacer): MoveModifier[] {
  const mods: MoveModifier[] = [];
  const add = (delta: number, source: ActiveRacer | string, label?: string) => {
    if (delta !== 0) mods.push({ delta, source, label });
  };
  const powers = getEffectivePowers(s, racer);
  const prog = getTrackProgress(s, racer.space);
  const others = getActiveUnfinishedRacers(s).filter((o) => o.instanceId !== racer.instanceId);

  add(s.globalMoveBonus, 'Conveyor Belt');
  if (powers.has('blimp')) add(prog < getTrackDef(s.trackId).corner2 ? 3 : -1, racer, 'float');
  // Coach: anyone on Coach's space gets +1, including Coach
  const coach = getActiveUnfinishedRacers(s).find((o) => o.space === racer.space && hasPower(s, o, 'coach'));
  if (coach) add(1, coach, 'coaching');
  for (const gunk of findActiveRacersWithPower(s, 'gunk', racer.instanceId)) add(-1, gunk, "Goop 'Em");
  if (powers.has('hare')) add(2, racer, 'speed');
  if (powers.has('party_animal')) add(others.filter((o) => o.space === racer.space).length, racer, 'party bonus');
  if (powers.has('gloth')) add(-1, racer, 'Glorpor');
  add(2 * countHogs(s, racer), 'Hog');
  if (powers.has('icarus')) add(3, racer, 'wings');
  const nullRacer = nullBehind(s, racer);
  if (nullRacer) add(-1, nullRacer, 'void');
  if (powers.has('overtaker')) add(others.filter((o) => getTrackProgress(s, o.space) > prog).length, racer, 'chase');
  if (powers.has('speed_demon')) {
    const p = getPlayer(s, racer.ownerId);
    if (p) add(getPlayerTotalPoints(p), racer, 'speed');
  }
  for (const dad of findActiveRacersWithPower(s, 'stepdad', racer.instanceId)) {
    if (getStepkid(s, dad)?.instanceId === racer.instanceId) add(2, dad, 'Step Up');
  }
  return mods;
}

export function computeMainMoveModifier(s: MagicalAthleteState, racer: ActiveRacer): number {
  return listMainMoveModifiers(s, racer).reduce((sum, m) => sum + m.delta, 0);
}

/** The main move's modifiers, letting Scoocher react to each racer power that changed it. */
function applyMainMoveModifiers(s: MagicalAthleteState, racer: ActiveRacer): { mod: number; parts: string[] } {
  const mods = listMainMoveModifiers(s, racer);
  const parts = mods.map(
    ({ delta, source }) =>
      `${delta > 0 ? '+' : '−'} ${Math.abs(delta)} (${typeof source === 'string' ? source : getRacerDisplayName(s, source)})`
  );
  for (const m of mods) if (typeof m.source !== 'string') notifyPowerTriggered(s, m.source, m.label ?? 'power');
  return { mod: mods.reduce((sum, m) => sum + m.delta, 0), parts };
}

/** No Running by the Scrying Pool: "Any racer that moves 6+ spaces for their main move is eliminated instead." */
function runsByThePool(s: MagicalAthleteState, racer: ActiveRacer, spaces: number): boolean {
  if (!s.activeTwists.includes('scrying_pool') || spaces < 6) return false;
  eliminateRacer(s, racer, `its move was ${spaces} spaces, and by the Scrying Pool 6 are already too many.`);
  if (s.phase === 'racing') endCurrentTurn(s);
  return true;
}

/** Works out a main move in words, for the dice card and the log: "5 + 3 (Blimp) = 8 spaces". */
function recordWalk(
  s: MagicalAthleteState,
  racer: ActiveRacer,
  /** The roll or the fixed number, then everything that changed it. */
  sum: string[],
  total: number,
  { rolled = true, changed = sum.length > 1, back = '' } = {}
): void {
  const spaces = plural(Math.abs(total), 'space');
  const text = total === 0 ? `${sum.join(' ')}: no move` : `${changed ? `${sum.join(' ')} = ` : ''}${spaces}${back}`;
  s.lastWalk = {
    id: (s.lastWalk?.id ?? 0) + 1,
    instanceId: racer.instanceId,
    dieSeq: rolled ? (s.lastDie?.seq ?? null) : null,
    text,
    total,
    changed: changed || back !== '',
  };
  if (s.lastWalk.changed) addLog(s, 'roll', `${racerWithOwner(s, racer)}: ${text}.`);
}

/** Hogs a racer is riding: usually 0 or 1, but an Understudy can bring a second one. */
export function countHogs(s: MagicalAthleteState, racer: ActiveRacer): number {
  return Number(s.hogHolderInstanceId === racer.instanceId) + Number(s.secondHogHolderId === racer.instanceId);
}

// ============================================================================
// GAME CREATION & DRAFT SETUP
// ============================================================================

export function createMagicalAthleteGame(options: {
  players: Array<{ id: string; name: string; isAi: boolean; colorId?: string }>;
  edition?: EditionMode;
  seed?: number | string;
  /** Keep the given seating/draft order instead of shuffling it (e.g. Solo "You" / "The computer" or tests). */
  preserveOrder?: boolean;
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

  const basePlayers: PlayerState[] = options.players.slice(0, count).map((p, idx) => {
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
  const players = options.preserveOrder ? basePlayers : shuffleArray(basePlayers, floatFn);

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
    `The game begins. Everybody chooses ${doubleRacerMode ? 8 : 4} racers, one after the other.`
  );
  if (players.length > 0) {
    addLog(
      state,
      'info',
      `Draft order: ${players.map((p) => p.name).join(' → ')} (snakes back).`
    );
  }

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
  s.secondHogHolderId = null;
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

  const lineup = s.turnOrderIds.map((id) => getRacer(s, id)!);
  addLog(s, 'info', `Race ${s.raceNumber} on ${getTrackDef(trackId).name}: ${listNames(lineup.map((r) => racerWithOwner(s, r)))}.`);
  emitCutscene(s, {
    kind: 'lineup',
    title: `Race ${s.raceNumber}: here they come!`,
    subtitle: `${getTrackDef(trackId).name}. 1st place: ${plural(getGoldPointsForRace(s.raceNumber), 'point')}, 2nd place: ${plural(getSilverPointsForRace(s.raceNumber), 'point')}.`,
    accentColor: getTrackDef(trackId).accentColor,
    badgeText: `RACE ${s.raceNumber} OF ${s.totalRaces}`,
    lineup: lineup.map(({ instanceId, racerId, ownerId }) => ({ instanceId, racerId, ownerId })),
  });

  applyStartOfRacePowers(s, s.activeRacers);
  s.phase = 'pre_race';
  advancePreRaceQueue(s);
}

/** Start-of-race powers: at a normal race start, and again for the Season Finale's two racers. */
function applyStartOfRacePowers(s: MagicalAthleteState, racers: ActiveRacer[]): void {
  for (const r of racers) applyStartOfRacePower(s, r, r.racerId, false);
}

/**
 * One racer's before-the-race power. `copied`: it was just gained by an Understudy or an Egg, so
 * its own choice (if it has one) comes up next.
 */
function applyStartOfRacePower(s: MagicalAthleteState, r: ActiveRacer, power: RacerId, copied: boolean): void {
  if (power === 'sisyphus') {
    addBronze(s, r.ownerId, 4, 'Sisyphus begins with them');
  }
  if (power === 'nepo_baby') {
    const c1 = getTrackDef(s.trackId).corner1;
    r.space = s.raceDirection === 1 ? c1 : 30 - c1;
    r.turnStartSpace = r.space;
    addLog(s, 'power', `${racerWithOwner(s, r)} starts on the first corner (space ${r.space}).`);
  }
  if (power === 'hog_knight') {
    if (s.hogHolderInstanceId) s.secondHogHolderId = r.instanceId;
    else s.hogHolderInstanceId = r.instanceId;
    addLog(s, 'power', `${racerWithOwner(s, r)} rides the Hog: 2 more spaces on every main move.`);
  }
  if (
    power === 'egg' ||
    (power === 'twin' && s.previousWinners.length > 0) ||
    power === 'soulmate' ||
    power === 'understudy'
  ) {
    if (copied) s.preRaceQueue.unshift(`${r.instanceId}|${power}`);
    else s.preRaceQueue.push(r.instanceId);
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
    const [instId, copiedPower] = s.preRaceQueue.shift()!.split('|');
    const r = getRacer(s, instId);
    if (!r) continue;
    const power = copiedPower ?? r.racerId;
    if (power === 'egg') {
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
    } else if (power === 'twin' && s.previousWinners.length > 0) {
      s.promptQueue.push({
        kind: 'twin_pick',
        actorPlayerId: r.ownerId,
        racerInstanceId: r.instanceId,
        options: [...s.previousWinners],
      });
      return;
    } else if (power === 'soulmate') {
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
    } else if (power === 'understudy') {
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
    s.secondHogHolderId ?? null,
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
      '🔁 The race is stuck in a loop, so it ends here. Whoever is home keeps the points; nobody gets the rest.'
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

  // Copy Cat has its power on everyone's turn, so its player settles a tie for the lead on any turn.
  for (const cat of findActiveRacersWithPower(s, 'copy_cat')) {
    const leaders = copyCatLeaders(s, cat);
    if (leaders.length > 1 && !leaders.some((l) => l.instanceId === cat.copyCatTargetId)) {
      s.promptQueue.push({
        kind: 'copy_cat_pick',
        actorPlayerId: cat.ownerId,
        racerInstanceId: cat.instanceId,
        tiedLeaderIds: leaders.map((l) => l.instanceId),
      });
    }
  }
  if (s.promptQueue.length > 0) return;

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
  s.turn.stoodUp = true;
  addLog(s, 'hazard', `${racerWithOwner(s, racer)} had tripped: it stands up and does not move this turn.`);
  tell(s, racer.ownerId, `Your ${getRacerDisplayName(s, racer)} stood up and did not move this turn. Next time it runs as usual.`);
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
        eliminateRacer(s, racer, 'it began its turn 4 or more spaces in the lead.', racer);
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
        addBronze(s, racer.ownerId, 3, 'Spoilsport called off the race');
        concludeRace(s, racer.instanceId);
        return;
      }
    }
  }

  // 3. Lovable Loser (+1 pt if alone in last)
  if (hasPower(s, racer, 'lovable_loser')) {
    const lasts = getLastRacers(s);
    if (lasts.length === 1 && lasts[0].instanceId === racer.instanceId) {
      addBronze(s, racer.ownerId, 1, 'Lovable Loser is alone in last place');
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
        warpRacer(s, racer, target.space, `to its partner ${getRacerDisplayName(s, target)}`);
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
    addLog(s, 'power', `${racerWithOwner(s, racer)} pulls everybody 1 space closer.`);
    for (const o of pulled) tell(s, o.ownerId, `${racerWithOwner(s, racer)} pulls your ${getRacerDisplayName(s, o)} 1 space closer.`);
    for (const o of pulled) {
      if (o.space !== racer.space) {
        const dir = o.space < racer.space ? 1 : -1;
        moveRacer(s, o, dir * s.raceDirection, {
          cause: 'power',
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
      logPlaceSwap(s, racer, t);
      swapSpaces(s, racer, t);
      notifyPowerTriggered(s, racer, 'Quelle Dramatique!');
      if (raceEnded(s)) return;
    }
  }

  // 7. Mastermind prediction on first turn
  if (hasPower(s, racer, 'mastermind') && !racer.mastermindPickId && !s.turn.usedMastermind) {
    // Any racer, itself included: a Mastermind that predicts itself can win both places.
    const targets = getActiveUnfinishedRacers(s).map((o) => o.instanceId);
    if (targets.length > 1) {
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
      addLog(s, 'power', `${racerWithOwner(s, racer)} leads alone and takes a nap: no move this turn.`);
      tell(s, racer.ownerId, `Your ${getRacerDisplayName(s, racer)} leads alone and takes a nap: no move this turn.`);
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
  // "The lead racer" can be Kingtripper itself. Leading alone, it has nobody to trip.
  const leadTargets = getLeadRacers(s).filter((l) => l !== racer).map((l) => l.instanceId);
  const hasAhead = activeOthers.some((o) => getTrackProgress(s, o.space) > myProg);

  const divaLasts = getLastRacers(s);
  const divaIsLast = divaLasts.some((l) => l.instanceId === racer.instanceId);
  const divaPool = divaIsLast ? getLeadRacers(s, racer.instanceId) : getLastRacers(s, racer.instanceId);
  const canDivaTie = hasPower(s, racer, 'diva') && !s.turn?.usedDiva && divaPool.length > 1;

  if (canDivaTie) {
    // Diva's swap comes first and is not optional: only the choice of target is offered.
    return {
      kind: 'pre_roll',
      actorPlayerId: racer.ownerId,
      racerInstanceId: racer.instanceId,
      ...(canMove ? {} : { standUp: true }),
      rollBlocked: 'diva',
      canLegs: false,
      canMole: false,
      canFlipFlop: false,
      flipFlopTargets: [],
      canCheerleader: false,
      canHypnotist: false,
      hypnotistTargets: [],
      canThirdWheel: false,
      thirdWheelSpaces: [],
      canGenius: false,
      geniusPrediction: null,
      canKingtripper: false,
      kingtripperTargets: [],
      canKraken: false,
      canTail: false,
      canCheatah: false,
      canDivaTie,
      divaTargets: divaPool.map((d) => d.instanceId),
    };
  }
  // Cheatah sets its die instead of rolling. With Mr. Dice Guy's power as well, its player picks.
  const cheatahOnly = canMove && hasPower(s, racer, 'cheatah') && !hasPower(s, racer, 'mr_dice_guy');

  return {
    kind: 'pre_roll',
    actorPlayerId: racer.ownerId,
    racerInstanceId: racer.instanceId,
    ...(canMove ? {} : { standUp: true }),
    ...(cheatahOnly ? { rollBlocked: 'cheatah' as const } : {}),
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
    canDivaTie: false,
    divaTargets: [],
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

  s.turn.mainMoveRolled = true;
  // Rulebook: "treat the previous number you rolled as if it never happened."
  s.turn.showOffActive = false;
  const diceCount = hasPower(s, racer, 'mr_dice_guy') && lockedDie(racer) === null ? 6 : 1;
  const dice: number[] = [];
  for (let n = 0; n < diceCount; n++) {
    const die = rollForRacer(s, racer);
    if (die === null || raceEnded(s)) return;
    dice.push(die);
  }
  s.turn.rawRollDice = dice;
  if (racer.eliminated || racer.finishedPlace !== null) {
    endCurrentTurn(s); // a Party Pooper step carried it over the line
    return;
  }
  const name = getRacerDisplayName(s, racer);
  let roll = dice[0];
  if (diceCount > 1) {
    const dupes = duplicateValues(dice);
    roll = dupes[0] ?? 0;
    recordDie(
      s,
      roll,
      name,
      dupes.length > 0 ? `Came up twice: ${listNames(dupes.map(String))}` : 'No number twice: no move',
      dupes.length > 0 ? 'good' : 'bad',
      dice
    );
    addLog(s, 'roll', `${racerWithOwner(s, racer)} rolled six dice: ${dice.join(', ')}.`);
  } else {
    recordDie(
      s,
      roll,
      name,
      isReroll ? `Rerolled ${roll}` : `Rolled ${roll}`,
      roll >= 5 ? 'good' : roll === 1 ? 'bad' : 'normal'
    );
    addLog(s, 'roll', `${racerWithOwner(s, racer)} rolled a ${roll}${isReroll ? ' this time' : ''}!`);
    const stunners = findActiveRacersWithPower(s, 'stunner', racer.instanceId).filter(
      (st) => Math.abs(st.space - racer.space) <= 1
    );
    if (stunners.length > 0) {
      addLog(s, 'power', `${racerWithOwner(s, stunners[0])} is within 1 space, so ${racerWithOwner(s, racer)} can only roll a 1.`);
      tell(s, racer.ownerId, `${racerWithOwner(s, stunners[0])} is within 1 space, so your ${getRacerDisplayName(s, racer)} can only roll a 1.`);
    }
    for (const st of stunners) {
      notifyPowerTriggered(s, st, 'stun');
      if (raceEnded(s)) return;
    }
  }
  s.turn.lastDieRoll = roll;
  if (diceCount === 1 && hasPower(s, racer, 'show_off')) {
    s.turn.showOffActive = true;
    s.turn.showOffRunningTotal = roll;
    s.turn.showOffLastRoll = roll;
  }

  // Check Critic interrupt (only once per turn, only if Critic is behind this racer!)
  if (!s.turn.usedCriticReroll && !isReroll && roll > 0 && lockedDie(racer) === null) {
    const myProg = getTrackProgress(s, racer.space);
    const critic = findActiveRacersWithPower(s, 'critic', racer.instanceId).find(
      (o) => getTrackProgress(s, o.space) < myProg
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
  decideAfterRoll(s, racer);
}

/** Numbers rolled more than once, highest first (Mr. Dice Guy's choices). */
function duplicateValues(dice: number[]): number[] {
  return [6, 5, 4, 3, 2, 1].filter((v) => dice.filter((d) => d === v).length > 1);
}

/** The roll stands: offer the racer's own options (rerolls, doubling, …), or move straight away. */
function decideAfterRoll(s: MagicalAthleteState, racer: ActiveRacer): void {
  if (!s.turn) return;
  const dice = s.turn.rawRollDice;
  if (dice.length > 1 && !s.turn.showOffActive) {
    const dupes = duplicateValues(dice);
    if (dupes.length > 0) {
      s.promptQueue.push(buildPostRollPrompt(s, racer, dupes[0], dupes, dice));
      return;
    }
    addLog(s, 'hazard', `No number came up twice: ${racerWithOwner(s, racer)} does not move.`);
    endMoveWithoutMoving(s, racer);
    return;
  }
  const roll = dice[dice.length - 1];
  const prompt = buildPostRollPrompt(s, racer, roll);
  const hasChoices =
    prompt.rerollsLeft > 0 ||
    prompt.dicemongerAvailable ||
    prompt.canAlchemist ||
    prompt.canRocketDouble ||
    prompt.canShowOff;
  if (hasChoices) s.promptQueue.push(prompt);
  else commitMainMoveWithRoll(s, racer, roll);
}

/** The roll came to nothing (no duplicates, a Show-Off bust), but its dice still count as rolled. */
function endMoveWithoutMoving(s: MagicalAthleteState, racer: ActiveRacer): void {
  if (!s.turn) return;
  s.turn.mainMoveValue = 0;
  resolveRollTriggers(s, racer, s.turn.rawRollDice);
  if (s.phase === 'racing') endCurrentTurn(s);
}

/**
 * Powers that react to a number rolled for a main move. Every die counts, used or not.
 * Returns true when Inchworm makes the racer skip the move.
 */
function resolveRollTriggers(s: MagicalAthleteState, racer: ActiveRacer, dice: number[]): boolean {
  if (dice.includes(1) && s.turn) {
    // Its own 1 counts: "Unless I roll a 1 and go again!" With several (a Copy Cat), powers resolve
    // clockwise from the active player and the last one takes the turn.
    const len = s.turnOrderIds.length;
    const from = s.turnOrderIds.indexOf(racer.instanceId);
    const seat = (r: ActiveRacer) => (s.turnOrderIds.indexOf(r.instanceId) - from + len) % len;
    const skippers = findActiveRacersWithPower(s, 'skipper').sort((a, b) => seat(a) - seat(b));
    const skipper = skippers[skippers.length - 1];
    if (skipper) {
      s.turn.skipperNextInstanceId = skipper.instanceId;
      addLog(
        s,
        'power',
        `A 1 was rolled, so ${racerWithOwner(s, skipper)} ${skipper === racer ? 'goes again' : 'goes next'}.`
      );
      notifyPowerTriggered(s, skipper, 'Salty Dog');
    }
  }
  if (raceEnded(s)) return false;
  if (dice.includes(6)) {
    for (const lk of findActiveRacersWithPower(s, 'lackey', racer.instanceId)) {
      addLog(s, 'power', `${racerWithOwner(s, lk)} cheers for the 6 and moves 2.`);
      moveRacer(s, lk, 2, { cause: 'power' });
      notifyPowerTriggered(s, lk, 'Very Good Sire');
      if (raceEnded(s)) return false;
    }
  }
  if (!dice.includes(1)) return false;
  const inchworms = findActiveRacersWithPower(s, 'inchworm', racer.instanceId);
  if (inchworms.length === 0) return false;
  addLog(s, 'power', `${racerWithOwner(s, racer)} rolled a 1 and does not move: ${racerWithOwner(s, inchworms[0])} moves instead.`);
  tell(s, racer.ownerId, `You rolled a 1, so your ${getRacerDisplayName(s, racer)} does not move: ${racerWithOwner(s, inchworms[0])} moves instead.`);
  for (const iw of inchworms) {
    moveRacer(s, iw, 1, { cause: 'power' });
    notifyPowerTriggered(s, iw, 'Wriggle');
    if (raceEnded(s)) return true;
  }
  return true;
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
  // Anyone may use it, Dicemonger included (it just gets no +1 for its own reroll).
  const dicemongers = findActiveRacersWithPower(s, 'dicemonger');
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
  rawRoll: number,
  /** False for Cheatah's secret number: it is not a roll, so nothing reacts to it as one. */
  rolled = true
): void {
  if (s.phase !== 'racing' || !s.turn) return;
  if (racer.eliminated || racer.finishedPlace !== null) {
    endCurrentTurn(s);
    return;
  }

  // Genius prediction check
  if (rolled && s.turn.geniusPrediction !== null && s.turn.geniusPrediction === rawRoll) {
    s.turn.extraTurnGranted = true;
    addLog(s, 'power', `${racerWithOwner(s, racer)} guessed the ${rawRoll} and gets another turn.`);
    tell(s, racer.ownerId, `Your ${getRacerDisplayName(s, racer)} guessed the ${rawRoll}: you get another turn.`);
    notifyPowerTriggered(s, racer, 'Think Good');
  }

  if (raceEnded(s)) return;
  const dice = rolled ? s.turn.rawRollDice : [];
  const skipsMove = resolveRollTriggers(s, racer, dice);
  if (raceEnded(s)) return;
  if (skipsMove || racer.eliminated || racer.finishedPlace !== null) {
    endCurrentTurn(s);
    return;
  }

  // Icarus rolling a 6 is eliminated!
  if (rolled && rawRoll === 6 && hasPower(s, racer, 'icarus')) {
    eliminateRacer(s, racer, 'it rolled a 6 and flew too close to the sun.', racer);
    if (s.phase === 'racing') endCurrentTurn(s);
    return;
  }

  // Sisyphus rolling a 6 warps to Start and loses 1 Bronze chip
  if (rolled && rawRoll === 6 && hasPower(s, racer, 'sisyphus')) {
    addBronze(s, racer.ownerId, -1, 'Sisyphus rolled a 6');
    warpRacer(s, racer, getStartSpace(s), 'back to the start with a 6', { told: 'The 6 sends' });
    notifyPowerTriggered(s, racer, "Keep Rollin'");
    endCurrentTurn(s);
    return;
  }

  // Bite Mark transforms into W.E.R.E.M.O.U.T.H. on 1 or 2!
  if (rolled && (rawRoll === 1 || rawRoll === 2) && hasPower(s, racer, 'bite_mark') && !racer.isWeremouth) {
    racer.isWeremouth = true;
    addLog(s, 'power', `HUUAARRGGHHH! ${racerWithOwner(s, racer)} eats every racer it runs past from now on.`);
    notifyPowerTriggered(s, racer, 'Huuaarrgghhhh!!!!');
  }

  // Mush gains a random racer power on 1 or 2!
  if (rolled && (rawRoll === 1 || rawRoll === 2) && hasPower(s, racer, 'mush') && s.racerDeck.length > 0) {
    const gained = s.racerDeck.shift()!;
    racer.copiedPowerIds.push(gained);
    addLog(s, 'power', `${racerWithOwner(s, racer)} gets one more power, that of ${getRacerDef(gained).name}: ${getRacerDef(gained).shortText}`);
    tell(s, racer.ownerId, `Your ${getRacerDisplayName(s, racer)} gets one more power, that of ${getRacerDef(gained).name}: ${getRacerDef(gained).shortText}`);
    notifyPowerTriggered(s, racer, 'Globster Mash');
  }

  if (raceEnded(s)) return;

  // Nemesis reaction check for other racers (auto-resolved deterministically for speed? No — explicit prompt!)
  const nemeses = rolled ? findActiveRacersWithPower(s, 'nemesis', racer.instanceId) : [];
  for (const nem of nemeses) {
    s.promptQueue.push({
      kind: 'reaction_choice',
      actorPlayerId: nem.ownerId,
      reactionKind: 'nemesis',
      sourceInstanceId: nem.instanceId,
      matchedRoll: rawRoll,
    });
  }

  // Magical Athlete roll table!
  if (rolled && hasPower(s, racer, 'magical_athlete')) {
    resolveMagicalAthleteTable(s, racer, rawRoll);
    if (s.phase === 'racing' && s.promptQueue.length === 0) {
      endCurrentTurn(s);
    }
    return;
  }

  // Compute signed main move distance
  let dist = s.turn.showOffActive ? s.turn.showOffRunningTotal : rawRoll;
  const sum = s.turn.showOffActive ? s.turn.rawRollDice.map((d, i) => (i ? `+ ${d}` : `${d}`)) : [`${rawRoll}`];
  if (s.turn.alchemistUsed && (rawRoll === 1 || rawRoll === 2)) {
    dist = 4;
    sum.push('→ 4 (Alchemist)');
  }
  if (s.turn.rocketDoubled) {
    dist *= 2;
    sum.push('× 2 (Rocket Scientist)');
  }
  if (hasPower(s, racer, 'penguin') && racer.tripped) {
    racer.tripped = false;
    dist *= 2;
    sum.push('× 2 (Penguin slides on its tummy)');
    notifyPowerTriggered(s, racer, 'Tummy Time slide');
    if (raceEnded(s)) return;
  }

  // Where everyone stands decides these, so read them before any power moves someone.
  const isBlunderdog = hasPower(s, racer, 'blunderdog');
  const inLast = getLastRacers(s).some((l) => l.instanceId === racer.instanceId);
  const { mod, parts } = applyMainMoveModifiers(s, racer);
  if (raceEnded(s)) return;

  // Blunderdog moves backwards unless it is last. Le Saboteur reverses anyone who rolled a 3, on
  // any die. Two reversals make a forward move, and a backwards move is never tripled.
  const saboteur = dice.includes(3) ? findActiveRacersWithPower(s, 'le_saboteur', racer.instanceId)[0] : undefined;
  const backwards = (isBlunderdog && !inLast) !== Boolean(saboteur);
  const tripled = isBlunderdog && inLast && !backwards;
  const amount = Math.max(0, dist * (tripled ? 3 : 1) + mod);
  const finalDist = backwards ? -amount : amount;
  if (tripled) sum.push('× 3 (Blunderdog is last)');
  sum.push(...parts);
  const back = !backwards ? '' : saboteur ? ' back (Le Saboteur)' : ' back (Blunderdog is not last)';
  recordWalk(s, racer, sum, finalDist, { back });
  if (saboteur) {
    tell(
      s,
      racer.ownerId,
      `You rolled a 3, and ${racerWithOwner(s, saboteur)} turns every 3 around: your ${getRacerDisplayName(s, racer)} moves ${backwards ? 'backward' : 'forward'}.`
    );
    notifyPowerTriggered(s, saboteur, 'Trois Revoir');
    if (raceEnded(s)) return;
  }
  if (isBlunderdog) {
    if (tripled || !inLast) notifyPowerTriggered(s, racer, 'Blundertrail');
    if (raceEnded(s)) return;
  }
  if (racer.eliminated || racer.finishedPlace !== null) {
    endCurrentTurn(s);
    return;
  }

  if (runsByThePool(s, racer, finalDist)) return;

  s.turn.mainMoveValue = finalDist;

  moveRacer(s, racer, finalDist, {
    cause: 'main',
    weremouthPassElim: racer.isWeremouth,
  });

  if (s.phase === 'racing' && s.turn?.rocketDoubled && !racer.eliminated && racer.finishedPlace === null) {
    racer.tripped = true;
    addLog(s, 'hazard', `${racerWithOwner(s, racer)} falls over after the double move.`);
    tell(s, racer.ownerId, `Your ${getRacerDisplayName(s, racer)} fell over after the double move: ${afterTrip(s, racer)}.`);
  }

  if (s.phase === 'racing' && s.promptQueue.length === 0) {
    endCurrentTurn(s);
  }
}

/** Warps racers to one space at the same moment (Magical Athlete's 2, Kraken). */
function warpAllTo(s: MagicalAthleteState, racers: ActiveRacer[], space: number, reason: string, told?: string): void {
  const arriving = racers.filter((r) => r.space !== space);
  if (arriving.length === 1) {
    warpRacer(s, arriving[0], space, reason, { told });
    return;
  }
  for (const r of arriving) {
    const from = r.space;
    r.space = space;
    recordLeg(s, r, from);
    addLog(s, 'power', `${racerWithOwner(s, r)} jumps to space ${space}: ${reason}.`);
    if (told) tell(s, r.ownerId, `${told} your ${getRacerDisplayName(s, r)} to space ${space}.`);
  }
  const chain: LandingChain = new Set();
  for (const r of arriving) applyHugeBabyBump(s, r, chain);
  landTogether(s, arriving, chain);
}

/** Magical Athlete's 3: warp to a racer's space and trip everyone already on it. */
function warpAndTrip(s: MagicalAthleteState, racer: ActiveRacer, target: ActiveRacer): void {
  const there = getActiveUnfinishedRacers(s).filter((o) => o !== racer && o.space === target.space);
  warpRacer(s, racer, target.space, `to ${racerWithOwner(s, target)}`);
  if (s.phase !== 'racing') return;
  for (const o of there) {
    if (o.eliminated || o.finishedPlace !== null) continue;
    o.tripped = true;
    addLog(s, 'power', `${racerWithOwner(s, o)} was tripped!`);
    tell(s, o.ownerId, `${racerWithOwner(s, racer)} jumped to your ${getRacerDisplayName(s, o)} and tripped it: ${afterTrip(s, o)}.`);
  }
}

/** Magical Athlete's card: what each number does. The 1, 4 and 6 are walks. */
export const ROLL_TABLE: Record<number, string> = {
  1: 'it walks 7',
  2: 'whoever is last comes to its space',
  3: 'it jumps to another racer and trips everybody there',
  4: 'it walks 4 and gets another turn',
  5: 'whoever leads goes 5 back',
  6: 'it walks 6 and trips everybody it passes',
};

function resolveMagicalAthleteTable(s: MagicalAthleteState, racer: ActiveRacer, roll: number): void {
  addLog(s, 'power', `A ${roll} for ${racerWithOwner(s, racer)} means: ${ROLL_TABLE[roll]}.`);
  notifyPowerTriggered(s, racer, 'Roll Table');
  if (raceEnded(s)) return;
  const walk = roll === 1 ? 7 : roll === 4 || roll === 6 ? roll : 0;
  let dist = 0;
  if (walk > 0) {
    const { mod, parts } = applyMainMoveModifiers(s, racer);
    if (raceEnded(s)) return;
    dist = Math.max(0, walk + mod);
    recordWalk(s, racer, [`${roll}`, ...(walk === roll ? [] : [`→ ${walk} (Magical Athlete)`]), ...parts], dist);
    if (runsByThePool(s, racer, dist)) return;
  }
  switch (roll) {
    case 1:
      moveRacer(s, racer, dist, { cause: 'main' });
      break;
    case 2: {
      // If it is last itself, it is already there: only racers tied with it come.
      const lasts = getLastRacers(s).filter((l) => l !== racer);
      if (lasts.length > 0) warpAllTo(s, lasts, racer.space, `${racerWithOwner(s, racer)} rolled a 2`, `${racerWithOwner(s, racer)} rolled a 2 and pulls`);
      break;
    }
    case 3: {
      const targets = getActiveUnfinishedRacers(s)
        .filter((o) => o.instanceId !== racer.instanceId)
        .map((o) => o.instanceId);
      if (targets.length === 1) {
        warpAndTrip(s, racer, getRacer(s, targets[0])!);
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
      moveRacer(s, racer, dist, { cause: 'main' });
      if (s.turn) s.turn.extraTurnGranted = true;
      addLog(s, 'power', `${racerWithOwner(s, racer)} gets another turn.`);
      break;
    case 5: {
      // Card: "The lead racer moves backwards 5." That can be Magical Athlete; tied leaders all do.
      for (const l of getLeadRacers(s)) {
        if (s.phase !== 'racing') break;
        tell(s, l.ownerId, `${racerWithOwner(s, racer)} rolled a 5: your ${getRacerDisplayName(s, l)} leads and goes 5 spaces back.`);
        moveRacer(s, l, -5, { cause: 'power' });
      }
      break;
    }
    case 6:
      moveRacer(s, racer, dist, { cause: 'main', tripPassed: true });
      break;
  }
}

/** The Hose's roll at the end of its turn. */
function sprayHose(s: MagicalAthleteState, racer: ActiveRacer): void {
  if (racer.eliminated || racer.finishedPlace !== null || !hasPower(s, racer, 'the_hose')) return;
  const spray = rollForRacer(s, racer);
  if (spray === null || raceEnded(s)) return;
  recordDie(s, spray, getRacerDisplayName(s, racer), `Trips everybody up to ${plural(spray, 'space')} ahead`, 'chaos');
  for (const st of isStunned(s, racer) ? findActiveRacersWithPower(s, 'stunner', racer.instanceId) : []) {
    if (Math.abs(st.space - racer.space) <= 1) notifyPowerTriggered(s, st, 'stun');
    if (raceEnded(s)) return;
  }
  // Party Pooper or Stunner/Scoocher side effects during the roll may have eliminated it,
  // finished it, or stripped its copied The Hose power (e.g. Copy Cat / <NULL>).
  if (racer.eliminated || racer.finishedPlace !== null || !hasPower(s, racer, 'the_hose')) return;
  const myProg = getTrackProgress(s, racer.space);
  const soaked = getActiveUnfinishedRacers(s).filter((o) => {
    if (o.instanceId === racer.instanceId) return false;
    const d = getTrackProgress(s, o.space) - myProg;
    return d > 0 && d <= spray;
  });
  addLog(
    s,
    'power',
    `${racerWithOwner(s, racer)} sprays ${plural(spray, 'space')} ahead: ${soaked.length > 0 ? `${listNames(soaked.map((v) => racerWithOwner(s, v)))} ${soaked.length === 1 ? 'trips' : 'trip'}` : 'nobody is there'}.`
  );
  for (const v of soaked) {
    v.tripped = true;
    tell(s, v.ownerId, `${racerWithOwner(s, racer)} sprayed your ${getRacerDisplayName(s, v)}: it tripped, so ${afterTrip(s, v)}.`);
  }
  notifyPowerTriggered(s, racer, 'Power Wash');
}

/** The W.E.R.E.M.O.U.T.H. of the Containment Breach moves after every turn. */
function moveEscapedMonster(s: MagicalAthleteState, racer: ActiveRacer | undefined): void {
  if (s.weremouthSpace !== null && s.phase === 'racing') {
    const mRoll = rollPlayerDie(s, racer);
    const startM = s.weremouthSpace;
    const endM = Math.max(0, Math.min(30, startM + mRoll * s.raceDirection));
    s.weremouthSpace = endM;
    addLog(s, 'twist', `The escaped W.E.R.E.M.O.U.T.H. rolls a ${mRoll} and moves to space ${endM}.`);
    const lo = Math.min(startM, endM);
    const hi = Math.max(startM, endM);
    for (const r of [...getActiveUnfinishedRacers(s)]) {
      if (r.space >= lo && r.space <= hi && r.space !== 0) {
        eliminateRacer(s, r, 'the escaped W.E.R.E.M.O.U.T.H. ate it.', undefined, true);
      }
    }
  }
}

function endCurrentTurn(s: MagicalAthleteState): void {
  if (s.phase !== 'racing' || !s.turn) return;
  // Decisions still open (a duel, a Nemesis roll, The Hose spray, Copy Cat tie): resumeAfterPrompt ends the turn afterwards.
  if (s.promptQueue.length > 0) return;
  const racer = getRacer(s, s.turn.activeRacerId);
  const ctx = s.turn;

  // If a mid-turn move created a new lead tie for an active Copy Cat, let its player pick before
  // checking end-of-turn powers like The Hose / Hopfrog / Switcharoo.
  if (
    !ctx.endStepsDone &&
    racer &&
    !racer.eliminated &&
    racer.finishedPlace === null &&
    hasPower(s, racer, 'copy_cat')
  ) {
    const leaders = copyCatLeaders(s, racer);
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

  // Simultaneous end-of-turn powers resolve active player first, then opponents clockwise,
  // followed by "after every turn" twists (W.E.R.E.M.O.U.T.H. monster).
  if (!ctx.endStepsDone) {
    // 1. Active racer's own Heckler (if it ended within 1 space of where it started)
    if (!ctx.selfHecklerDone && !ctx.hecklerDone) {
      ctx.selfHecklerDone = true;
      if (
        racer &&
        !racer.eliminated &&
        racer.finishedPlace === null &&
        Math.abs(racer.space - racer.turnStartSpace) <= 1 &&
        hasPower(s, racer, 'heckler')
      ) {
        addLog(s, 'power', `${racerWithOwner(s, racer)} laughs, because it got nowhere, and moves 2.`);
        moveRacer(s, racer, 2, { cause: 'power' });
        notifyPowerTriggered(s, racer, 'Schadenfreude');
        if (s.phase !== 'racing' || s.promptQueue.length > 0) return;
      }
    }

    // 2. Active racer's The Hose: waits for its player to roll so the main-move roll plays out first.
    if (!ctx.hoseDone) {
      ctx.hoseDone = true;
      if (racer && !racer.eliminated && racer.finishedPlace === null && hasPower(s, racer, 'the_hose')) {
        s.promptQueue.push({ kind: 'hose_spray', actorPlayerId: racer.ownerId, racerInstanceId: racer.instanceId });
        return;
      }
    }

    // 3. Active racer's Hopfrog: ended turn exactly 1 space behind another racer → extra turn!
    if (!ctx.hopfrogDone) {
      ctx.hopfrogDone = true;
      if (racer && !racer.eliminated && racer.finishedPlace === null && hasPower(s, racer, 'hopfrog')) {
        const myProg = getTrackProgress(s, racer.space);
        const rightInFront = getActiveUnfinishedRacers(s).some(
          (o) => o.instanceId !== racer.instanceId && getTrackProgress(s, o.space) - myProg === 1
        );
        // A trip has to cost something: no bonus turn while down, or for the turn spent standing up.
        if (rightInFront && (racer.tripped || ctx.stoodUp)) {
          addLog(s, 'hazard', `${racerWithOwner(s, racer)} gets no extra turn: it ${racer.tripped ? 'tripped' : 'only stood up'}.`);
        } else if (rightInFront) {
          ctx.extraTurnGranted = true;
          addLog(s, 'power', `${racerWithOwner(s, racer)} stops right behind another racer and gets another turn.`);
          notifyPowerTriggered(s, racer, 'Boioioing');
          if (s.phase !== 'racing' || s.promptQueue.length > 0) return;
        }
      }
    }

    // 4. Active racer's Switcharoo: within 1 space of another player's racer → may swap control.
    if (!ctx.switcharooDone) {
      ctx.switcharooDone = true;
      if (racer && !racer.eliminated && racer.finishedPlace === null && hasPower(s, racer, 'switcharoo')) {
        const near = getActiveUnfinishedRacers(s)
          .filter(
            (o) => o.instanceId !== racer.instanceId && o.ownerId !== racer.ownerId && Math.abs(o.space - racer.space) <= 1
          )
          .sort((a, b) => getTrackProgress(s, b.space) - getTrackProgress(s, a.space));
        if (near.length > 0) {
          s.promptQueue.push({
            kind: 'reaction_choice',
            actorPlayerId: racer.ownerId,
            reactionKind: 'switcharoo',
            sourceInstanceId: racer.instanceId,
            targetInstanceId: near[0].instanceId,
            targetOptions: near.map((o) => o.instanceId),
          });
          return;
        }
      }
    }

    // 5. Opposing Hecklers (clockwise from active racer): racer ended within 1 space of start → +2
    if (!ctx.hecklerDone) {
      ctx.hecklerDone = true;
      if (racer && !racer.eliminated && racer.finishedPlace === null) {
        if (Math.abs(racer.space - racer.turnStartSpace) <= 1) {
          const len = s.turnOrderIds.length || 1;
          const from = s.turnOrderIds.indexOf(racer.instanceId);
          const seat = (r: ActiveRacer) => (s.turnOrderIds.indexOf(r.instanceId) - from + len) % len;
          const hecklers = findActiveRacersWithPower(s, 'heckler', racer.instanceId).sort((a, b) => seat(a) - seat(b));
          for (const hk of hecklers) {
            if (s.phase !== 'racing') break;
            addLog(s, 'power', `${racerWithOwner(s, hk)} laughs, because ${racerWithOwner(s, racer)} got nowhere, and moves 2.`);
            moveRacer(s, hk, 2, { cause: 'power' });
            notifyPowerTriggered(s, hk, 'Schadenfreude');
          }
        }
      }
      // Heckler's move may have ended the race or started a duel; resume once settled.
      if (s.phase !== 'racing' || s.promptQueue.length > 0) return;
    }

    // 6. Autonomous W.E.R.E.M.O.U.T.H. monster ("after every turn", Twist #1)
    if (!ctx.weremouthDone) {
      ctx.weremouthDone = true;
      moveEscapedMonster(s, racer);
      if (s.phase !== 'racing' || s.promptQueue.length > 0) return;
    }

    ctx.endStepsDone = true;
  }

  finishAdvanceTurnCursor(s, ctx, racer);
}

function finishAdvanceTurnCursor(
  s: MagicalAthleteState,
  ctx: TurnContext,
  racer: ActiveRacer | undefined
): void {
  if (s.phase !== 'racing') return;

  if (ctx.extraTurnGranted && racer && !racer.eliminated && racer.finishedPlace === null) {
    // The racer that earned the extra turn takes it, even if a Switcharoo swap has just
    // moved it into another player's place in the turn order.
    beginCurrentTurn(s, racer.instanceId);
    return;
  }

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
    addLog(s, 'twist', `The Curse Wands roll a ${skip}: ${plural(skip, 'racer')} in the turn order ${skip === 1 ? 'is' : 'are'} skipped.`);
    const order = s.turnOrderIds.map((_, i) => s.turnOrderIds[(s.turnCursor + 1 + i) % s.turnOrderIds.length]);
    for (const id of order.slice(0, skip)) {
      const r = getRacer(s, id);
      if (r && !r.eliminated && r.finishedPlace === null) {
        tell(s, r.ownerId, `The Curse Wands roll a ${skip}: the turn of your ${getRacerDisplayName(s, r)} is skipped.`);
      }
    }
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
  const s = reduceAction(prevState, action);
  if (s !== prevState) dropStaleReactions(s);
  return s;
}

/**
 * A reaction waits its turn in the queue, and by then the racers may have moved apart or gone.
 * Drops the ones that can no longer happen and carries on.
 */
function dropStaleReactions(s: MagicalAthleteState): void {
  for (let guard = 0; guard < 50 && s.phase === 'racing'; guard++) {
    const top = s.promptQueue[0];
    if (!top || top.kind !== 'reaction_choice') return;
    const inRace = (r: ActiveRacer | undefined) => Boolean(r && !r.eliminated && r.finishedPlace === null);
    const src = getRacer(s, top.sourceInstanceId);
    let live = inRace(src);
    if (live && top.reactionKind === 'suckerfish') live = top.fromSpace === undefined || src!.space === top.fromSpace;
    if (live && top.reactionKind === 'duelist') {
      const options = (top.targetOptions ?? [top.targetInstanceId!]).filter((id) => {
        const t = getRacer(s, id);
        return inRace(t) && t!.space === src!.space;
      });
      live = options.length > 0;
      if (live) {
        top.targetOptions = options;
        if (!options.includes(top.targetInstanceId!)) top.targetInstanceId = options[0];
      }
    }
    if (live) return;
    s.promptQueue.shift();
    resumeAfterPrompt(s);
  }
}

function reduceAction(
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
      addLog(s, 'info', `${p.name} took ${getRacerDef(action.racerId).name}.`);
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
          const ids = s.players.map((pl) => pl.id);
          const wave2Seats = ids.length > 1 ? [...ids.slice(1), ids[0]] : ids;
          s.draftOrder = buildSnakeOrder(wave2Seats, picksPerPlayerPerWave);
          s.draftCursor = 0;
          const wave2Names = wave2Seats.map((id) => getPlayer(s, id)?.name ?? id).join(' → ');
          addLog(s, 'info', `New racers! Order: ${wave2Names} (snakes back). Everybody takes ${picksPerPlayerPerWave} more.`);
        } else {
          s.phase = 'race_select';
          addLog(s, 'info', `The teams are complete. Everybody chooses ${plural(getRequiredSelectCount(s), 'racer')} for race 1 in secret.`);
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
      addLog(s, 'info', `${p.name} chose ${validIds.length === 1 ? 'a racer' : `${validIds.length} racers`} for race ${s.raceNumber}.`);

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
      addLog(s, 'info', `${getPlayer(s, action.playerId)?.name ?? 'Player'} chose the order: ${names.join(', then ')}.`);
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
        addLog(s, 'power', `${racerWithOwner(s, r)} hatches: it has the power of ${getRacerDef(action.racerId).name} in this race.`);
        applyStartOfRacePower(s, r, action.racerId, true);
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
        addLog(s, 'power', `${racerWithOwner(s, r)} has the power of ${getRacerDef(action.racerId).name} in this race.`);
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
        addLog(s, 'power', `${racerWithOwner(s, r)} has a partner now: ${racerWithOwner(s, t)}.`);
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
        addLog(s, 'power', `${racerWithOwner(s, r)} has the power of ${getRacerDisplayName(s, t)} in this race.`);
        // Copying another Understudy gives nothing to copy in turn.
        if (t.racerId !== 'understudy') applyStartOfRacePower(s, r, t.racerId, true);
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
        addLog(s, 'power', `${racerWithOwner(s, r)} copies ${racerWithOwner(s, t)}.`);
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
        addLog(s, 'power', `${racerWithOwner(s, r)} says that ${racerWithOwner(s, t)} will win.`);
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
        addLog(s, 'power', `${racerWithOwner(s, r)} cheers for ${listNames(lasts.map((l) => racerWithOwner(s, l)))}, who ${lasts.length === 1 ? 'is' : 'are'} last.`);
        for (const l of lasts) {
          if (l !== r) tell(s, l.ownerId, `${racerWithOwner(s, r)} cheers, and your ${getRacerDisplayName(s, l)} moves 2 ahead.`);
        }
        for (const l of lasts) {
          moveRacer(s, l, 2, { cause: 'power' });
        }
        moveRacer(s, r, 1, { cause: 'power' });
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
        warpRacer(s, t, r.space, `${racerWithOwner(s, r)} pulls it there`, { told: `${racerWithOwner(s, r)} pulls` });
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
        warpRacer(s, r, action.space, 'two racers are there');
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
        addLog(s, 'power', `${racerWithOwner(s, getRacer(s, top.racerInstanceId)!)} guesses a ${val}. If it comes, it gets another turn.`);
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
        addLog(s, 'power', `${racerWithOwner(s, r)} trips ${racerWithOwner(s, t)}, who leads.`);
        tell(s, t.ownerId, `${racerWithOwner(s, r)} tripped your ${getRacerDisplayName(s, t)}, because it leads: ${afterTrip(s, t)}.`);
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
        addLog(s, 'power', `"GET OVER HERE!" ${racerWithOwner(s, r)} pulls everybody to space ${r.space} and trips them.`);
        const others = getActiveUnfinishedRacers(s).filter((o) => o.instanceId !== r.instanceId);
        for (const o of others) {
          o.tripped = true;
          tell(s, o.ownerId, `${racerWithOwner(s, r)} pulled your ${getRacerDisplayName(s, o)} to space ${r.space} and tripped it: ${afterTrip(s, o)}.`);
        }
        warpAllTo(s, others, r.space, `${racerWithOwner(s, r)} pulls it there`);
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
          warpRacer(s, r, dest, `right behind ${racerWithOwner(s, ahead)}`);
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
        logPlaceSwap(s, r, t);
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
        const { mod, parts } = applyMainMoveModifiers(s, r);
        if (raceEnded(s)) return s;
        const dist = Math.max(0, 5 + mod);
        addLog(s, 'power', `${racerWithOwner(s, r)} does not roll, but walks 5.`);
        recordWalk(s, r, ['5', ...parts], dist, { rolled: false });
        notifyPowerTriggered(s, r, 'Jog');
        if (runsByThePool(s, r, dist)) return s;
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
        const { mod, parts } = applyMainMoveModifiers(s, r);
        if (raceEnded(s)) return s;
        const dist = Math.max(0, 6 + mod);
        addLog(s, 'power', `${racerWithOwner(s, r)} does not roll, but digs 6 spaces ahead.`);
        recordWalk(s, r, ['6', ...parts], dist, { rolled: false });
        notifyPowerTriggered(s, r, "Tunnelin'");
        if (runsByThePool(s, r, dist)) return s;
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
        logPlaceSwap(s, r, t);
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
      const guesser = getPlayer(s, top.guesserPlayerId)?.name ?? '';
      addLog(s, 'power', `${racerWithOwner(s, getRacer(s, top.racerInstanceId)!)} set its die in secret. ${guesser} ${guesser === 'You' ? 'guess' : 'guesses'} the number.`);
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
          const guesser = getPlayer(s, action.playerId)?.name ?? '';
          recordDie(s, secret, getRacerDisplayName(s, r), `${guesser} guessed the ${guess}: no move`, 'bad');
          addLog(s, 'power', `${guesser} guessed the ${secret}, so ${racerWithOwner(s, r)} does not move.`);
          tell(s, r.ownerId, `${guesser} guessed your ${secret}, so your ${getRacerDisplayName(s, r)} does not move.`);
          endCurrentTurn(s);
        } else {
          const guesser = getPlayer(s, action.playerId)?.name ?? '';
          recordDie(s, secret, getRacerDisplayName(s, r), `${guesser} guessed ${guess}`, 'good');
          addLog(s, 'power', `${guesser} guessed ${guess}, but ${racerWithOwner(s, r)} had set a ${secret}.`);
          notifyPowerTriggered(s, r, 'Sleight of Paw');
          commitMainMoveWithRoll(s, r, secret, false);
        }
      }
      return s;
    }

    case 'ROLL_MAIN_MOVE': {
      const top = s.promptQueue[0];
      if (!top || top.kind !== 'pre_roll' || top.actorPlayerId !== action.playerId) return prevState;
      if (top.rollBlocked) return prevState; // Cheatah sets its die, Diva swaps first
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
        addLog(s, 'power', `${racerWithOwner(s, critic)} does not like the ${top.roll}: ${racerWithOwner(s, target)} has to roll again.`);
        tell(s, target.ownerId, `${racerWithOwner(s, critic)} does not like your ${top.roll}: your ${getRacerDisplayName(s, target)} has to roll again.`);
        notifyPowerTriggered(s, critic, 'Bon Mots');
        executeMainMoveRoll(s, true);
      } else if (target) {
        decideAfterRoll(s, target);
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
        notifyPowerTriggered(s, r, 'Abracadabra');
      } else {
        s.turn.usedDicemongerReroll = true;
        const dm = findActiveRacersWithPower(s, 'dicemonger', r.instanceId);
        for (const d of dm) {
          if (s.phase !== 'racing') break;
          addLog(s, 'power', `${racerWithOwner(s, d)} moves 1, because ${racerWithOwner(s, r)} rolls again.`);
          moveRacer(s, d, 1, { cause: 'power' });
        }
        const dealer = dm[0] ?? r;
        notifyPowerTriggered(s, dealer, 'Dicey Deals');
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
      const nextDie = rollForRacer(s, r);
      if (nextDie === null || raceEnded(s)) return s;
      const prevDie = s.turn.showOffLastRoll;
      s.turn.rawRollDice.push(nextDie);
      if (nextDie > prevDie) {
        s.turn.showOffLastRoll = nextDie;
        s.turn.showOffRunningTotal += nextDie;
        recordDie(s, nextDie, getRacerDisplayName(s, r), `Higher than ${prevDie}: ${s.turn.showOffRunningTotal} so far`, 'good');
        addLog(s, 'roll', `${racerWithOwner(s, r)} rolled a ${nextDie}, higher than ${prevDie}: ${s.turn.showOffRunningTotal} so far.`);
        const at = s.promptQueue.indexOf(top);
        s.promptQueue[at < 0 ? 0 : at] = buildPostRollPrompt(s, r, nextDie);
      } else {
        s.promptQueue.shift();
        recordDie(s, nextDie, getRacerDisplayName(s, r), `Not higher than ${prevDie}: no move`, 'bad');
        addLog(s, 'hazard', `${racerWithOwner(s, r)} rolled a ${nextDie}, not higher than ${prevDie}: no move at all.`);
        endMoveWithoutMoving(s, r);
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
      // Switcharoo and Duelist can offer several racers: the player names one of them.
      let targetId = top.targetInstanceId;
      if ((top.reactionKind === 'switcharoo' || top.reactionKind === 'duelist') && action.accept) {
        targetId = action.targetInstanceId ?? top.targetInstanceId;
        const allowed = top.targetOptions ?? (top.targetInstanceId ? [top.targetInstanceId] : []);
        if (!targetId || !allowed.includes(targetId)) return prevState;
      }
      s.promptQueue.shift();
      const src = getRacer(s, top.sourceInstanceId);
      const tgt = getRacer(s, targetId);

      if (action.accept && src) {
        if (top.reactionKind === 'suckerfish' && top.moveDelta) {
          addLog(s, 'power', `${racerWithOwner(s, src)} goes along.`);
          moveRacer(s, src, top.moveDelta, { cause: 'power' });
          notifyPowerTriggered(s, src, 'Sucker!');
        } else if (top.reactionKind === 'duelist' && tgt) {
          const dRoll = rollForRacer(s, src);
          const oRoll = dRoll === null ? null : rollForRacer(s, tgt);
          if (dRoll === null || oRoll === null) return s;
          const winner = dRoll >= oRoll ? src : tgt;
          const before = placesNow(s);
          addLog(s, 'power', `DUEL! ${racerWithOwner(s, src)} rolled ${dRoll}, ${racerWithOwner(s, tgt)} rolled ${oRoll}: ${getRacerDisplayName(s, winner)} moves 2.`);
          tell(s, tgt.ownerId, `${racerWithOwner(s, src)} called a duel and rolled ${dRoll}. Your ${getRacerDisplayName(s, tgt)} rolled ${oRoll} and ${winner === tgt ? 'moves 2' : 'does not move'}.`);
          emitCutscene(s, {
            kind: 'duel',
            title: 'Duel!',
            subtitle: `${racerWithOwner(s, winner)} wins${dRoll === oRoll ? ' the tie, because Duelist wins ties,' : ''} and moves 2 spaces.`.replace(/^your/, 'Your'),
            accentColor: '#f59e0b',
            playerIds: [src.ownerId, tgt.ownerId],
            leftRacerId: src.racerId,
            leftName: getRacerDisplayName(s, src),
            leftLabel: getPlayer(s, src.ownerId)?.name ?? '',
            dice: [dRoll, oRoll],
            rightRacerId: tgt.racerId,
            rightName: getRacerDisplayName(s, tgt),
            rightLabel: getPlayer(s, tgt.ownerId)?.name ?? '',
            badgeText: 'DUEL',
            before,
          });
          moveRacer(s, winner, 2, { cause: 'power' });
          notifyPowerTriggered(s, src, 'Duel!');
        } else if (top.reactionKind === 'nemesis' && top.matchedRoll) {
          const nRoll = rollForRacer(s, src);
          if (nRoll === null) return s;
          recordDie(
            s,
            nRoll,
            getRacerDisplayName(s, src),
            nRoll === top.matchedRoll ? `The same number: it moves ${nRoll}` : `Not a ${top.matchedRoll}: no move`,
            nRoll === top.matchedRoll ? 'good' : 'normal'
          );
          if (nRoll === top.matchedRoll) {
            addLog(s, 'power', `${racerWithOwner(s, src)} rolled a ${nRoll} as well and moves ${nRoll}.`);
            moveRacer(s, src, nRoll, { cause: 'power' });
            notifyPowerTriggered(s, src, 'Grudge Match');
          } else {
            addLog(s, 'info', `${racerWithOwner(s, src)} rolled a ${nRoll}, not a ${top.matchedRoll}, and stays.`);
          }
        } else if (top.reactionKind === 'switcharoo' && tgt) {
          const before = placesNow(s);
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
          const [taker, loser] = [getPlayer(s, tgt.ownerId)?.name ?? '', getPlayer(s, src.ownerId)?.name ?? ''];
          const [mine, theirs] = [getRacerDisplayName(s, src), getRacerDisplayName(s, tgt)];
          const from = (name: string) => (name === 'You' ? 'you' : name);
          addLog(
            s,
            'power',
            `${taker} took ${theirs} from ${from(loser)}. ${loser} ${loser === 'You' ? 'run' : 'runs'} ${mine} for the rest of the race.`
          );
          tell(s, src.ownerId, `${taker} took ${theirs} from you. You run ${mine} for the rest of the race.`);
          tell(s, tgt.ownerId, `You took ${theirs} from ${from(loser)}, who runs ${mine} for the rest of the race.`);
          emitCutscene(s, {
            kind: 'swap',
            title: 'They changed racers!',
            subtitle: `${taker} took ${theirs} from ${from(loser)}, for the rest of this race.`,
            accentColor: '#22c55e',
            playerIds: [src.ownerId, tgt.ownerId],
            leftRacerId: tgt.racerId,
            leftName: theirs,
            leftLabel: taker,
            leftStat: `${taker} ${taker === 'You' ? 'run' : 'runs'} it now`,
            rightRacerId: src.racerId,
            rightName: mine,
            rightLabel: loser,
            rightStat: `${loser} ${loser === 'You' ? 'run' : 'runs'} it now`,
            badgeText: 'SWITCHAROO',
            before,
          });
        }
      }

      resumeAfterPrompt(s);
      return s;
    }

    case 'SWAP_MEET_DECIDE': {
      const top = s.promptQueue[0];
      if (!top || top.kind !== 'swap_meet_pick' || top.actorPlayerId !== action.playerId) return prevState;
      const r = getRacer(s, top.racerInstanceId);
      s.promptQueue.shift();
      if (r && action.accept) {
        // Card: "draw a new racer and can swap it with their current one". The racer itself changes
        // (token, card and name); its space, trip, Hog and place in turn order stay.
        const before = racerWithOwner(s, r);
        r.racerId = top.offeredRacerId;
        r.replacedOwnPower = false;
        r.copiedPowerIds = [];
        r.copyCatTargetId = null;
        r.mastermindPickId = null;
        r.soulmateTargetId = null;
        r.isWeremouth = false;
        r.krakenUsed = false;
        addLog(s, 'twist', `Swap Meet! ${before} was swapped for ${getRacerDisplayName(s, r)}!`);
      }
      resumeAfterPrompt(s);
      return s;
    }

    case 'HOSE_SPRAY': {
      const top = s.promptQueue[0];
      if (!top || top.kind !== 'hose_spray' || top.actorPlayerId !== action.playerId) return prevState;
      const r = getRacer(s, top.racerInstanceId);
      s.promptQueue.shift();
      if (r) sprayHose(s, r);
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
        warpAndTrip(s, r, t);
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
      // The Twist card and what it did to the track were for the last race only.
      s.activeTwists = [];
      s.raceDirection = 1;
      s.weremouthSpace = null;
      s.pinataSpaces = [];
      s.phase = 'race_select';
      for (const p of s.players) {
        p.selectedRacerIds = [];
        p.selectionLocked = false;
      }
      addLog(s, 'info', `Race ${s.raceNumber} is on ${getTrackDef(s.trackId).name}. Everybody chooses in secret.`);
      return s;
    }

    case 'STAND_IN': {
      const p = getPlayer(s, action.playerId);
      if (!p || s.phase === 'game_over' || (action.on ? p.isAi : !p.standIn)) return prevState;
      p.isAi = action.on;
      p.standIn = action.on || undefined;
      addLog(s, 'info', action.on ? `${p.name} is away: the computer plays for this seat.` : `${p.name} is back.`);
      return s;
    }

    case 'TAKE_OVER': {
      const p = getPlayer(s, action.playerId);
      const name = action.name.trim();
      if (!p || !name || !p.isAi || p.standIn || s.phase === 'game_over') return prevState;
      const before = p.name;
      const others = s.players.filter((o) => o !== p).map((o) => o.name);
      p.isAi = false;
      p.name = distinctNames([...others, name])[others.length];
      addLog(s, 'info', `${p.name} plays for ${before} from now on.`);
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
