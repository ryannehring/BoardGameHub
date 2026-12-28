import { createSeededRng } from '../../hub/random';
import { getRacerDef, getTrackDef } from './data';
import {
  applyAction,
  computeMainMoveModifier,
  getActiveActors,
  getLastRacers,
  getPlayer,
  getRacer,
  getRacerCards,
  getRequiredSelectCount,
  getTrackProgress,
  hasPower,
} from './engine';
import type { MagicalAthleteAction, MagicalAthleteState, RacerId } from './types';

function scoreRacerForDraft(racerId: RacerId, alreadyHave: RacerId[], raceCountLeft: number): number {
  const def = getRacerDef(racerId);
  let score = def.speedRating * 1.15 + def.pointRating * 1.0 + def.chaosRating * 0.28;
  // Diversify: prefer at least one high-point farmer and several high-speed closers
  const hasFarmer = alreadyHave.some((id) => getRacerDef(id).pointRating >= 8);
  if (!hasFarmer && def.pointRating >= 8) score += 2.2;
  if (raceCountLeft <= 2 && def.speedRating >= 8) score += 1.5;
  return score;
}

function chooseRaceLineup(state: MagicalAthleteState, playerId: string): RacerId[] {
  const p = getPlayer(state, playerId);
  if (!p) return [];
  const req = Math.min(getRequiredSelectCount(state), p.handRacerIds.length);
  const track = getTrackDef(state.trackId);
  const isLateRace = state.raceNumber >= state.totalRaces - 1;

  const ranked = [...p.handRacerIds].sort((a, b) => {
    const da = getRacerDef(a);
    const db = getRacerDef(b);
    const valA = isLateRace
      ? da.speedRating * 1.6 + da.chaosRating * 0.4 + da.pointRating * 0.3
      : da.pointRating * 1.35 + (a === 're_runner' ? 8 : 0) + (a === 'egg' ? 3 : 0) - da.speedRating * 0.35 + (track.id === 'wild_wilds' ? da.chaosRating * 0.3 : 0);
    const valB = isLateRace
      ? db.speedRating * 1.6 + db.chaosRating * 0.4 + db.pointRating * 0.3
      : db.pointRating * 1.35 + (b === 're_runner' ? 8 : 0) + (b === 'egg' ? 3 : 0) - db.speedRating * 0.35 + (track.id === 'wild_wilds' ? db.chaosRating * 0.3 : 0);
    return valB - valA;
  });

  return ranked.slice(0, req);
}

function pickBestRacerTarget(state: MagicalAthleteState, targetIds: string[], preferLead = true): string {
  const scored = targetIds
    .map((id) => ({ id, r: getRacer(state, id) }))
    .filter((x) => Boolean(x.r))
    .sort((a, b) => {
      const pa = getTrackProgress(state, a.r!.space);
      const pb = getTrackProgress(state, b.r!.space);
      return preferLead ? pb - pa : pa - pb;
    });
  return scored[0]?.id ?? targetIds[0];
}

function aiPseudoInt(state: MagicalAthleteState, salt: number, mod: number): number {
  const rng = createSeededRng((state.rngState ^ (state.nextEventId * 2654435761) ^ salt) >>> 0);
  return Math.floor(rng.next() * mod);
}

/**
 * Exhaustive tactical AI decision selector covering every GamePhase and
 * every PendingPrompt['kind'] with strict progress guarantees.
 */
export function chooseAiAction(
  state: MagicalAthleteState,
  explicitPlayerId?: string
): MagicalAthleteAction | null {
  if (state.phase === 'game_over') return null;

  if (state.phase === 'race_summary') {
    return { type: 'START_NEXT_RACE' };
  }

  if (state.phase === 'draft') {
    const pid = explicitPlayerId ?? state.draftOrder[state.draftCursor];
    const p = getPlayer(state, pid);
    if (!p || state.draftPool.length === 0) return null;
    const best = [...state.draftPool].sort(
      (a, b) =>
        scoreRacerForDraft(b, p.handRacerIds, 4 - p.handRacerIds.length) -
        scoreRacerForDraft(a, p.handRacerIds, 4 - p.handRacerIds.length)
    )[0];
    return { type: 'DRAFT_PICK', playerId: pid, racerId: best };
  }

  if (state.phase === 'race_select') {
    const actors = getActiveActors(state);
    const pid = explicitPlayerId && actors.includes(explicitPlayerId) ? explicitPlayerId : actors[0];
    if (!pid) return null;
    const picks = chooseRaceLineup(state, pid);
    return { type: 'LOCK_RACE_SELECTION', playerId: pid, racerIds: picks };
  }

  const top = state.promptQueue[0];
  if (!top) return null;
  const pid = top.actorPlayerId;
  if (explicitPlayerId && pid !== explicitPlayerId) return null;

  switch (top.kind) {
    case 'racer_order': {
      // Faster racer first.
      const best = [...top.optionInstanceIds].sort((a, b) => {
        const ra = getRacer(state, a);
        const rb = getRacer(state, b);
        return (rb ? getRacerDef(rb.racerId).speedRating : 0) - (ra ? getRacerDef(ra.racerId).speedRating : 0);
      })[0];
      return { type: 'RACER_ORDER_PICK', playerId: pid, racerInstanceId: best };
    }

    case 'egg_pick': {
      const best = [...top.options].sort(
        (a, b) => scoreRacerForDraft(b, [], 1) - scoreRacerForDraft(a, [], 1)
      )[0];
      return { type: 'EGG_PICK', playerId: pid, racerId: best };
    }

    case 'twin_pick': {
      const best =
        [...top.options].sort(
          (a, b) => getRacerDef(b).speedRating - getRacerDef(a).speedRating
        )[0] ?? null;
      return { type: 'TWIN_PICK', playerId: pid, racerId: best };
    }

    case 'soulmate_pick': {
      const bestId = pickBestRacerTarget(state, top.targetInstanceIds, true);
      return { type: 'SOULMATE_PICK', playerId: pid, targetInstanceId: bestId };
    }

    case 'understudy_pick': {
      const best = [...top.targetInstanceIds].sort((a, b) => {
        const ra = getRacer(state, a);
        const rb = getRacer(state, b);
        return (rb ? getRacerDef(rb.racerId).speedRating : 0) - (ra ? getRacerDef(ra.racerId).speedRating : 0);
      })[0];
      return { type: 'UNDERSTUDY_PICK', playerId: pid, targetInstanceId: best };
    }

    case 'copy_cat_pick': {
      const best = [...top.tiedLeaderIds].sort((a, b) => {
        const ra = getRacer(state, a);
        const rb = getRacer(state, b);
        return (rb ? getRacerDef(rb.racerId).speedRating : 0) - (ra ? getRacerDef(ra.racerId).speedRating : 0);
      })[0];
      return { type: 'COPY_CAT_PICK', playerId: pid, targetInstanceId: best };
    }

    case 'mastermind_pick': {
      const best = [...top.targetInstanceIds].sort((a, b) => {
        const ra = getRacer(state, a);
        const rb = getRacer(state, b);
        return (rb ? getRacerDef(rb.racerId).speedRating : 0) - (ra ? getRacerDef(ra.racerId).speedRating : 0);
      })[0];
      return { type: 'MASTERMIND_PICK', playerId: pid, targetInstanceId: best };
    }

    case 'pre_roll': {
      const r = getRacer(state, top.racerInstanceId);
      if (!r) return { type: 'ROLL_MAIN_MOVE', playerId: pid };
      const myProg = getTrackProgress(state, r.space);

      if (top.canKraken) {
        const behindLeader = state.activeRacers.some(
          (o) => !o.eliminated && o.finishedPlace === null && o.instanceId !== r.instanceId && getTrackProgress(state, o.space) >= myProg + 4
        );
        if (behindLeader || myProg >= 12) {
          return { type: 'USE_KRAKEN', playerId: pid };
        }
      }
      if (top.canDivaTie && top.divaTargets.length > 0) {
        const isLast = getLastRacers(state).some((l) => l.instanceId === r.instanceId);
        return {
          type: 'DIVA_PICK_TARGET',
          playerId: pid,
          targetInstanceId: pickBestRacerTarget(state, top.divaTargets, isLast),
        };
      }
      // Tripping the same racer forever can leave nobody able to move: ease off when that happens.
      if (top.canKingtripper && top.kingtripperTargets.length > 0 && !state.loopGuard?.repeating) {
        return {
          type: 'USE_KINGTRIPPER',
          playerId: pid,
          targetInstanceId: pickBestRacerTarget(state, top.kingtripperTargets, true),
        };
      }
      if (top.canTail) {
        const ahead = state.activeRacers
          .filter((o) => !o.eliminated && o.finishedPlace === null && o.instanceId !== r.instanceId && getTrackProgress(state, o.space) > myProg)
          .sort((a, b) => getTrackProgress(state, a.space) - getTrackProgress(state, b.space))[0];
        if (ahead && getTrackProgress(state, ahead.space) - myProg >= 3) {
          return { type: 'USE_TAIL', playerId: pid };
        }
      }
      if (top.canThirdWheel && top.thirdWheelSpaces.length > 0) {
        const bestSp = [...top.thirdWheelSpaces].sort(
          (a, b) => getTrackProgress(state, b) - getTrackProgress(state, a)
        )[0];
        if (getTrackProgress(state, bestSp) > myProg + 2) {
          return { type: 'USE_THIRD_WHEEL', playerId: pid, space: bestSp };
        }
      }
      if (top.canCheerleader) {
        return { type: 'USE_CHEERLEADER', playerId: pid };
      }
      if (top.canHypnotist && top.hypnotistTargets.length > 0) {
        const leaderId = pickBestRacerTarget(state, top.hypnotistTargets, true);
        const leader = getRacer(state, leaderId);
        if (leader && getTrackProgress(state, leader.space) >= myProg + 4) {
          return { type: 'USE_HYPNOTIST', playerId: pid, targetInstanceId: leaderId };
        }
      }
      if (top.canGenius) {
        return { type: 'SET_GENIUS_PREDICTION', playerId: pid, value: 4 + (aiPseudoInt(state, 11, 3)) };
      }
      if (top.canFlipFlop && top.flipFlopTargets.length > 0) {
        const leaderId = pickBestRacerTarget(state, top.flipFlopTargets, true);
        const leader = getRacer(state, leaderId);
        // Never swap with a racer that can swap straight back (another Flip Flop, or a Copy Cat that
        // copies whoever leads): two such racers would trade places forever and the race never ends.
        const canSwapBack = Boolean(leader && (leader.racerId === 'copy_cat' || hasPower(state, leader, 'flip_flop')));
        if (leader && !canSwapBack && getTrackProgress(state, leader.space) - myProg >= 6) {
          return { type: 'USE_FLIP_FLOP', playerId: pid, targetInstanceId: leaderId };
        }
      }
      if (top.canMole) {
        return { type: 'USE_MOLE', playerId: pid };
      }
      if (top.canLegs) {
        return { type: 'USE_LEGS', playerId: pid };
      }
      if (top.canCheatah) {
        return { type: 'START_CHEATAH', playerId: pid };
      }
      return { type: 'ROLL_MAIN_MOVE', playerId: pid };
    }

    case 'cheatah_secret': {
      // Favor 4–6 unpredictably
      const val = 3 + aiPseudoInt(state, 29, 4);
      return { type: 'CHEATAH_SECRET_PICK', playerId: pid, value: Math.min(6, val) };
    }

    case 'cheatah_guess': {
      const guess = 3 + aiPseudoInt(state, 43, 4);
      return { type: 'CHEATAH_GUESS', playerId: pid, value: Math.min(6, guess) };
    }

    case 'post_roll': {
      const r = getRacer(state, top.racerInstanceId);
      if (top.mrDiceChoices && top.mrDiceChoices.length > 0) {
        const bestVal = Math.max(...top.mrDiceChoices);
        return { type: 'PICK_MR_DICE_VALUE', playerId: pid, value: bestVal };
      }
      if (r && top.canAlchemist && (top.roll === 1 || top.roll === 2)) {
        return { type: 'USE_ALCHEMIST', playerId: pid };
      }
      // Reroll low rolls with Magician or Dicemonger (avoid rerolling if predicted Genius hit!)
      const geniusHit = top.predictedGenius !== null && top.predictedGenius === top.roll;
      const avoidSix = r && (hasPower(state, r, 'icarus') || hasPower(state, r, 'sisyphus'));
      if (!geniusHit && !avoidSix && top.roll <= 2) {
        if (top.rerollsLeft > 0) {
          return { type: 'REROLL_MAIN_MOVE', playerId: pid, source: 'magician' };
        }
        if (top.dicemongerAvailable && (top.roll === 1 || (r && hasPower(state, r, 'dicemonger')))) {
          return { type: 'REROLL_MAIN_MOVE', playerId: pid, source: 'dicemonger' };
        }
      }
      if (r && top.canRocketDouble) {
        const mod = computeMainMoveModifier(state, r);
        const prog = getTrackProgress(state, r.space);
        // Going round in circles: the bigger move may break out of the loop.
        if (state.loopGuard?.repeating || top.roll >= 5 || prog + top.roll * 2 + mod >= 30) {
          return { type: 'USE_ROCKET_DOUBLE', playerId: pid };
        }
      }
      if (top.canShowOff && top.showOffLastRoll <= 2 && top.showOffRunningTotal < 5) {
        return { type: 'SHOW_OFF_ROLL_AGAIN', playerId: pid };
      }
      return { type: 'CONFIRM_MAIN_MOVE', playerId: pid };
    }

    case 'critic_interrupt': {
      return { type: 'CRITIC_DECIDE', playerId: pid, forceReroll: top.roll >= 5 };
    }

    case 'reaction_choice': {
      if (top.reactionKind === 'duelist' || top.reactionKind === 'nemesis') {
        return { type: 'REACTION_DECIDE', playerId: pid, accept: true };
      }
      if (top.reactionKind === 'suckerfish') {
        return { type: 'REACTION_DECIDE', playerId: pid, accept: (top.moveDelta ?? 0) > 0 };
      }
      // Switcharoo: take over the furthest-ahead racer in range if it is ahead of mine.
      // Every option is within 1 space, so "ahead" means exactly 1 space ahead.
      // Only take a racer that has already moved this round: it then moves again on my next
      // turn, and nobody loses a turn. (Swapping with a racer that hasn't moved yet pushes
      // its turn back, and bots doing that every turn can keep a racer from ever moving.)
      const src = getRacer(state, top.sourceInstanceId);
      const mySlot = state.turnOrderIds.indexOf(top.sourceInstanceId);
      const options = top.targetOptions ?? (top.targetInstanceId ? [top.targetInstanceId] : []);
      let best: { id: string; progress: number } | null = null;
      for (const id of options) {
        const r = getRacer(state, id);
        const slot = state.turnOrderIds.indexOf(id);
        if (!r || slot < 0 || slot > mySlot) continue;
        const progress = getTrackProgress(state, r.space);
        if (!best || progress > best.progress) best = { id, progress };
      }
      if (src && best && best.progress > getTrackProgress(state, src.space)) {
        return { type: 'REACTION_DECIDE', playerId: pid, accept: true, targetInstanceId: best.id };
      }
      return { type: 'REACTION_DECIDE', playerId: pid, accept: false };
    }

    case 'swap_meet_pick': {
      const r = getRacer(state, top.racerInstanceId);
      const curDef = r ? getRacerDef(getRacerCards(state, r)[0]) : null;
      const offDef = getRacerDef(top.offeredRacerId);
      const accept = Boolean(!curDef || offDef.speedRating > curDef.speedRating + 1);
      return { type: 'SWAP_MEET_DECIDE', playerId: pid, accept };
    }

    case 'magical_athlete_target': {
      const best = pickBestRacerTarget(state, top.targetInstanceIds, true);
      return { type: 'MAGICAL_ATHLETE_PICK_TARGET', playerId: pid, targetInstanceId: best };
    }

    case 'the_hose_spray': {
      return { type: 'ROLL_THE_HOSE', playerId: pid };
    }
  }
}

function describeAction(state: MagicalAthleteState, action: MagicalAthleteAction): string {
  const pid = 'playerId' in action ? action.playerId : undefined;
  const pName = getPlayer(state, pid)?.name ?? 'AI';
  switch (action.type) {
    case 'DRAFT_PICK':
      return `${pName} drafted ${getRacerDef(action.racerId).name}`;
    case 'LOCK_RACE_SELECTION':
      return `${pName} locked in Race ${state.raceNumber} lineup`;
    case 'ROLL_MAIN_MOVE':
      return `${pName} rolled main move`;
    case 'ROLL_THE_HOSE':
      return `${pName} sprayed Power Wash!`;
    case 'USE_LEGS':
      return `${pName} jogged 5 with Legs`;
    case 'USE_MOLE':
      return `${pName} tunneled 6 with Mole`;
    case 'USE_KRAKEN':
      return `${pName} unleashed Kraken!`;
    case 'USE_KINGTRIPPER':
      return `${pName} tripped the leader!`;
    case 'USE_CHEERLEADER':
      return `${pName} cheered last place forward!`;
    case 'USE_ALCHEMIST':
      return `${pName} transmuted roll to 4!`;
    case 'USE_ROCKET_DOUBLE':
      return `${pName} fired Kablooey ×2!`;
    case 'REROLL_MAIN_MOVE':
      return `${pName} rerolled their main move`;
    case 'CONFIRM_MAIN_MOVE':
      return `${pName} moved forward`;
    case 'CRITIC_DECIDE':
      return action.forceReroll ? `${pName}'s Critic forced a reroll!` : `${pName}'s Critic let the roll stand`;
    case 'START_NEXT_RACE':
      return `Starting Race ${state.raceNumber + 1}!`;
    case 'RACER_ORDER_PICK':
      return `${pName} set their racer order`;
    default:
      return `${pName} acted`;
  }
}

/**
 * Executes a single AI step if an AI seat currently owns a required decision.
 * Returns null if only human seats can act or game is over.
 */
export function runSingleAiStep(
  state: MagicalAthleteState
): { nextState: MagicalAthleteState; summary: string } | null {
  if (state.phase === 'game_over' || state.phase === 'race_summary') return null;

  const actors = getActiveActors(state);
  const aiActorId = actors.find((id) => getPlayer(state, id)?.isAi);
  if (!aiActorId) return null;

  const action = chooseAiAction(state, aiActorId);
  if (!action) return null;

  const nextState = applyAction(state, action);
  if (nextState === state) return null;

  return { nextState, summary: describeAction(state, action) };
}
