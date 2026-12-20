import { CHARACTERS } from './data';
import {
  advanceToDawn,
  canPlayerVote,
  castVote,
  createLegacyGame,
  declareSlayerShot,
  endDayToNight,
  getPlayerById,
  getRequiredNightChoice,
  openNomination,
  postPublicSpeech,
  resolveNightActions,
  submitNightAction,
  tallyNominationVote,
} from './engine';
import {
  playScriptGame,
  runScriptChatter,
  runScriptDayTurn,
  runScriptNight,
  runScriptVotes,
} from './scriptAi';
import type { BotcGameState, CharacterId, PlayerState } from './types';

function hashPick<T>(seed: number, salt: number, items: readonly T[]): T {
  let h = (seed ^ Math.imul(salt + 1, 2654435761)) >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 2246822507) >>> 0;
  h = (h ^ (h >>> 13)) >>> 0;
  return items[h % items.length];
}

function getAiBluffRole(state: BotcGameState, player: PlayerState): CharacterId {
  if (player.alignment === 'good') return player.perceivedRoleId;
  if (state.demonBluffs.length > 0) {
    return state.demonBluffs[player.seatIndex % state.demonBluffs.length];
  }
  return 'soldier';
}

/**
 * Computes suspicion scores (higher = more suspicious to this AI) using only
 * information that AI player legitimately knows (alignment, inbox messages, public claims).
 */
function buildSuspicionMap(state: BotcGameState, ai: PlayerState): Record<string, number> {
  const scores: Record<string, number> = {};
  for (const p of state.players) {
    if (p.id === ai.id) continue;
    scores[p.id] = 10;
    if (!p.alive) scores[p.id] -= 8;
    // Evil AIs protect their own team!
    if (ai.alignment === 'evil' && p.alignment === 'evil') {
      scores[p.id] = -100;
    }
    // Never vote for an obviously confirmed Saint if Good!
    if (ai.alignment === 'good' && p.publicClaim === 'saint') {
      scores[p.id] -= 5;
    }
  }

  // Use private night inbox clues for Good AIs
  if (ai.alignment === 'good') {
    for (const msg of ai.nightInbox) {
      const ids = msg.highlightPlayerIds ?? [];
      if (msg.title.includes('Investigator') && ids.length === 2) {
        for (const id of ids) if (scores[id] !== undefined) scores[id] += 22;
      } else if (msg.title.includes('Fortune Teller')) {
        if (msg.body.includes('YES')) {
          for (const id of ids) if (scores[id] !== undefined) scores[id] += 25;
        } else if (msg.body.includes('NO')) {
          for (const id of ids) if (scores[id] !== undefined) scores[id] -= 15;
        }
      } else if (msg.title.includes('Empath')) {
        if (msg.body.startsWith('0 ')) {
          for (const id of ids) if (scores[id] !== undefined) scores[id] -= 18;
        } else if (msg.body.startsWith('1 ')) {
          for (const id of ids) if (scores[id] !== undefined) scores[id] += 14;
        } else if (msg.body.startsWith('2 ')) {
          for (const id of ids) if (scores[id] !== undefined) scores[id] += 30;
        }
      } else if (msg.title.includes('Washerwoman') || msg.title.includes('Librarian')) {
        for (const id of ids) if (scores[id] !== undefined) scores[id] -= 6;
      } else if (msg.title.includes('Ravenkeeper') && ids.length === 1 && msg.revealCharacterIds?.[0]) {
        const rev = CHARACTERS[msg.revealCharacterIds[0]];
        if (scores[ids[0]] !== undefined) {
          scores[ids[0]] += rev.alignment === 'evil' ? 60 : -35;
        }
      }
    }
  }

  return scores;
}

/** Automatically completes all pending AI actions for the current Night phase. */
export function runAiNightStep(prev: BotcGameState): BotcGameState {
  if (prev.v2) return runScriptNight(prev);
  let state = prev;

  if (state.phase === 'night_actions') {
    for (const p of state.players) {
      if (!p.isAI || p.nightReady) continue;
      const req = getRequiredNightChoice(state, p);
      if (req === 'none') {
        state = submitNightAction(state, p.id, []);
        continue;
      }
      const aliveOthers = state.players.filter((o) => o.alive && o.id !== p.id);
      const allOthers = state.players.filter((o) => o.id !== p.id);

      if (req === 'single') {
        if (p.roleId === 'imp') {
          // Someone who already survived an attack is probably protected: try somebody else, or
          // the Monk and the Imp can repeat the same night forever.
          const missed = state.impMissedIds ?? [];
          const goodAlive = aliveOthers.filter((o) => o.alignment === 'good');
          const fresh = goodAlive.filter((o) => !missed.includes(o.id));
          const goodTargets = fresh.length > 0 ? fresh : goodAlive;
          const prioritized = goodTargets.filter(
            (o) =>
              o.publicClaim === 'empath' ||
              o.publicClaim === 'fortune_teller' ||
              o.publicClaim === 'undertaker' ||
              o.publicClaim === 'monk'
          );
          const pool = prioritized.length > 0 ? prioritized : goodTargets.length > 0 ? goodTargets : aliveOthers;
          const target = pool.length > 0 ? hashPick(state.seed, state.day * 31 + p.seatIndex, pool) : p;
          state = submitNightAction(state, p.id, [target.id]);
        } else if (p.roleId === 'poisoner') {
          const goodTargets = aliveOthers.filter((o) => o.alignment === 'good');
          const pool = goodTargets.length > 0 ? goodTargets : aliveOthers;
          const target = pool.length > 0 ? hashPick(state.seed, state.day * 19 + p.seatIndex, pool) : p;
          state = submitNightAction(state, p.id, [target.id]);
        } else {
          const pool = aliveOthers.length > 0 ? aliveOthers : [p];
          const target = hashPick(state.seed, state.day * 17 + p.seatIndex, pool);
          state = submitNightAction(state, p.id, [target.id]);
        }
      } else if (req === 'single_other') {
        const susp = buildSuspicionMap(state, p);
        const sorted = [...aliveOthers].sort((a, b) => (susp[a.id] ?? 0) - (susp[b.id] ?? 0));
        const target = sorted[0] ?? allOthers[0];
        if (target) state = submitNightAction(state, p.id, [target.id]);
      } else if (req === 'pair') {
        const susp = buildSuspicionMap(state, p);
        const candidates = aliveOthers.length >= 2 ? aliveOthers : allOthers;
        const sorted = [...candidates].sort((a, b) => (susp[b.id] ?? 0) - (susp[a.id] ?? 0));
        if (sorted.length >= 2) {
          state = submitNightAction(state, p.id, [sorted[0].id, sorted[1].id]);
        }
      }
      if (state.phase !== 'night_actions') break;
    }

    // If all players (including humans) are ready, ensure night resolves
    if (
      state.phase === 'night_actions' &&
      state.storytellerMode === 'auto' &&
      state.players.every((p) => p.nightReady)
    ) {
      state = resolveNightActions(state);
    }
  }

  if (state.phase === 'night_ravenkeeper') {
    const rk = state.players.find(
      (p) => p.isAI && state.tonightDeaths.includes(p.id) && p.perceivedRoleId === 'ravenkeeper'
    );
    if (rk) {
      const aliveOthers = state.players.filter((o) => o.alive && o.id !== rk.id);
      const target =
        aliveOthers.length > 0
          ? hashPick(state.seed, state.day * 41 + rk.seatIndex, aliveOthers)
          : state.players[0];
      state = submitNightAction(state, rk.id, [target.id]);
    }
  }

  if (
    state.phase === 'night_info' &&
    state.storytellerMode === 'auto' &&
    state.players.every((p) => p.isAI || p.nightReady)
  ) {
    state = advanceToDawn(state);
  }

  return state;
}

/** Generates realistic AI villager claims & deduction messages once per Day. */
export function runAiDayChatter(prev: BotcGameState): BotcGameState {
  if (prev.v2) return runScriptChatter(prev);
  if (prev.phase !== 'day_discussion' || prev.aiSpokeOnDay >= prev.day) return prev;
  let state = prev;
  const aiPlayers = state.players.filter((p) => p.isAI && p.alive);
  if (aiPlayers.length === 0) {
    return { ...state, aiSpokeOnDay: state.day };
  }

  // Let up to 4 alive AI players share clues or claims each day
  const speakers = aiPlayers.slice(0, Math.min(4, aiPlayers.length));
  const deadTodayNames = state.tonightDeaths
    .map((id) => getPlayerById(state, id)?.name)
    .filter((n): n is string => Boolean(n));

  for (const ai of speakers) {
    const claim = getAiBluffRole(state, ai);
    const claimName = CHARACTERS[claim].name;
    let text =
      state.day === 1
        ? `I’m claiming ${claimName}. Let’s compare notes before we nominate.`
        : deadTodayNames.length > 0
        ? `Losing ${deadTodayNames.join(' & ')} hurts—who wasn’t adding up yesterday?`
        : `Nobody died last night! Could the Monk or Soldier have blocked the Imp?`;

    if (ai.alignment === 'good') {
      const freshTonight = [...ai.nightInbox]
        .reverse()
        .find((m) => m.night === state.day && !m.title.includes('Passes'));
      const latest =
        freshTonight ?? [...ai.nightInbox].reverse().find((m) => !m.title.includes('Passes'));

      if (
        freshTonight &&
        (claim === 'washerwoman' ||
          claim === 'librarian' ||
          claim === 'investigator' ||
          claim === 'chef' ||
          claim === 'empath' ||
          claim === 'undertaker')
      ) {
        text = `I’m the ${claimName}: ${freshTonight.body}`;
      } else if (claim === 'fortune_teller' && freshTonight) {
        text = `Fortune Teller (Night ${state.day}): ${freshTonight.body}`;
      } else if (claim === 'saint') {
        text =
          state.day === 1
            ? 'Please don’t execute me—I am the Saint!'
            : `Still the Saint on Day ${state.day}—let’s focus our votes on real suspects.`;
      } else if (claim === 'virgin') {
        text =
          state.day === 1
            ? 'I am the Virgin. A Townsfolk can nominate me today to confirm us both!'
            : ai.virginAbilityUsed
            ? 'My Virgin power is spent—let’s cross-check everyone’s Day 2 info.'
            : `Day ${state.day} and my Virgin ability is still untested if a Townsfolk wants to prove themselves.`;
      } else if (claim === 'mayor') {
        text =
          state.day === 1
            ? 'I’m the Mayor—keep me alive for Final Three!'
            : `Still standing as Mayor—if we reach Final Three, we can win without executing.`;
      } else if (state.day === 1 && latest) {
        text = `I’m the ${claimName}: ${latest.body}`;
      }
    } else {
      const bluffLines =
        state.day === 1
          ? [
              `I’m the ${claimName}. Everything looks quiet on my end so far.`,
              `Claiming ${claimName}—I think we should pressure whoever is staying quiet.`,
              `As the ${claimName}, I’m happy to share my read after we hear more claims.`,
            ]
          : [
              `Still claiming ${claimName} on Day ${state.day}—someone’s earlier claim doesn’t line up.`,
              deadTodayNames.length > 0
                ? `${deadTodayNames[0]} dying last night makes me suspect the folks pushing votes yesterday.`
                : `A quiet night! Let’s check who could have been poisoned or protected.`,
              `I’m sticking with ${claimName}. Who should we put on the block today?`,
            ];
      text = hashPick(state.seed, state.day * 53 + ai.seatIndex, bluffLines);
    }

    state = postPublicSpeech(state, ai.id, text, claim);
  }

  return { ...state, aiSpokeOnDay: state.day };
}

/** Casts votes for all eligible AI players during an active Clocktower nomination. */
export function runAiVotingStep(prev: BotcGameState): BotcGameState {
  if (prev.v2) return runScriptVotes(prev);
  if (prev.phase !== 'day_voting' || !prev.nomination) return prev;
  const nom = prev.nomination;
  let state = prev;
  const nominee = getPlayerById(state, nom.nomineeId);
  if (!nominee) return state;

  for (const ai of state.players) {
    if (!ai.isAI) continue;
    if (state.nomination!.votes[ai.id] !== undefined) continue;

    const check = canPlayerVote(state, ai);
    if (!check.allowed) {
      state = castVote(state, ai.id, 'no');
      continue;
    }

    // Dead AIs save their Ghost Vote until Final 4 or when highly confident
    const aliveCount = state.players.filter((p) => p.alive).length;
    if (check.isGhostVote && aliveCount > 4) {
      state = castVote(state, ai.id, 'no');
      continue;
    }

    let wantYes = false;
    if (ai.alignment === 'evil') {
      // Evil votes YES on Good nominees (especially info roles), NO on fellow Evil unless bussing
      wantYes = nominee.alignment === 'good';
    } else {
      const susp = buildSuspicionMap(state, ai);
      const score = susp[nominee.id] ?? 10;
      // A day without an execution helps the Demon, so with nobody about to die yet the town backs
      // anyone in the more suspicious half of the living.
      const ranked = state.players
        .filter((o) => o.alive && o.id !== ai.id)
        .sort((a, b) => (susp[b.id] ?? 0) - (susp[a.id] ?? 0) || a.seatIndex - b.seatIndex);
      const rank = ranked.findIndex((o) => o.id === nominee.id);
      const likely = !state.onTheBlock && rank >= 0 && rank < Math.ceil(ranked.length / 2);
      wantYes =
        score >= 12 ||
        likely ||
        (aliveCount <= 4 && nominee.id !== ai.id && hashPick(state.seed, state.day * 71 + ai.seatIndex, [true, false]));
      if (nominee.id === ai.id) wantYes = false;
    }

    state = castVote(state, ai.id, wantYes ? 'yes' : 'no');
  }

  // If no human voters remain undecided in pure-AI mode, auto-tally
  const hasUndecidedHuman = state.players.some((p) => {
    if (p.isAI) return false;
    if (state.nomination!.votes[p.id] !== undefined) return false;
    return canPlayerVote(state, p).allowed;
  });
  if (!hasUndecidedHuman && state.players.every((p) => p.isAI)) {
    state = tallyNominationVote(state);
  }

  return state;
}

/**
 * Advances one AI Day decision (used in Solo vs AI when the player clicks
 * "Let Town Nominate / Pass" or in deterministic AI self-play suites).
 */
export function runAiDayTurn(prev: BotcGameState): BotcGameState {
  if (prev.v2) return runScriptDayTurn(prev);
  if (prev.phase !== 'day_discussion') return prev;
  let state = runAiDayChatter(prev);

  // Check if an alive AI Slayer wants to fire a shot on Day 2+
  const aiSlayer = state.players.find(
    (p) => p.isAI && p.alive && p.roleId === 'slayer' && !p.slayerAbilityUsed
  );
  if (aiSlayer && state.day >= 2) {
    const susp = buildSuspicionMap(state, aiSlayer);
    const aliveOthers = state.players.filter((o) => o.alive && o.id !== aiSlayer.id);
    aliveOthers.sort((a, b) => (susp[b.id] ?? 0) - (susp[a.id] ?? 0));
    if (aliveOthers[0]) {
      state = declareSlayerShot(state, aiSlayer.id, aliveOthers[0].id);
      if (state.phase === 'game_over') return state;
    }
  }

  // Pick an alive AI who hasn't nominated today to nominate a suspect (max 2 AI nominations per day)
  if (!state.executionOccurredToday && state.aiNominationsToday < 2) {
    const nominators = state.players.filter((p) => p.isAI && p.alive && !p.nominatedToday);
    if (nominators.length > 0) {
      const nominator = hashPick(state.seed, state.day * 97 + state.aiNominationsToday, nominators);
      const susp = buildSuspicionMap(state, nominator);
      const nominees = state.players.filter(
        (p) => p.alive && !p.wasNominatedToday && p.id !== nominator.id
      );
      if (nominees.length > 0) {
        nominees.sort((a, b) => (susp[b.id] ?? 0) - (susp[a.id] ?? 0));
        state = {
          ...openNomination(state, nominator.id, nominees[0].id),
          aiNominationsToday: state.aiNominationsToday + 1,
        };
        if (state.phase === 'day_voting') {
          state = runAiVotingStep(state);
        }
        return state;
      }
    }
  }

  return endDayToNight(state);
}

/**
 * Runs a full deterministic multi-AI self-play match to completion (used in tests). `legacy` plays
 * it on the old Trouble Brewing engine, which still runs games saved before the script engine.
 */
export function runSelfPlayMatch(
  seed: number,
  playerCount = 7,
  maxSteps = 2000,
  legacy = false
): BotcGameState {
  const names = [
    'Clara', 'Marcus', 'Evelyn', 'Arthur', 'Beatrice',
    'Julian', 'Helena', 'Victor', 'Nadia', 'Edmund',
    'Rosalind', 'Gideon', 'Sylvia', 'Lucian', 'Margot',
  ].slice(0, playerCount);
  const config = { seed, storytellerMode: 'auto' as const, seats: names.map((name) => ({ name, isAI: true })) };
  if (!legacy) return playScriptGame(config, undefined, maxSteps);

  let state = createLegacyGame(config);
  let steps = 0;
  while (state.phase !== 'game_over' && steps < maxSteps) {
    steps++;
    if (
      state.phase === 'night_actions' ||
      state.phase === 'night_ravenkeeper' ||
      state.phase === 'night_info'
    ) {
      state = runAiNightStep(state);
    } else if (state.phase === 'day_voting') {
      state = runAiVotingStep(state);
      if (state.phase === 'day_voting') {
        state = tallyNominationVote(state);
      }
    } else if (state.phase === 'day_discussion') {
      state = runAiDayTurn(state);
    }
  }
  return state;
}
