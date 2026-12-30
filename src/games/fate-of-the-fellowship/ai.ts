import {
  LOCATIONS,
  OBJECTIVES,
} from './data';
import {
  applyAction,
  canPaySymbols,
  getCharacterRemainingActions,
  getFrodoSearchDiceCount,
  getLocationDistance,
  getObjectiveReadiness,
  getShortestNextStep,
  getTotalActionsLeftThisTurn,
  isSearchHarmless,
} from './engine';
import type {
  CharacterId,
  FateAction,
  FateGameState,
  LocationId,
  SymbolType,
} from './types';

function pickMissingSymbolForObjectives(state: FateGameState, playerIndex: number): SymbolType {
  const seat = state.players[playerIndex];
  const needs: Record<SymbolType, number> = {
    friendship: 0,
    valor: 0,
    cloak: 0,
    ring: 0,
  };
  for (const obj of state.objectives) {
    if (obj.completed) continue;
    const def = OBJECTIVES[obj.id];
    for (const [sym, req] of Object.entries(def.requiredSymbols) as Array<[SymbolType, number]>) {
      needs[sym] += req;
    }
  }
  let best: SymbolType = 'cloak';
  let bestGap = -Infinity;
  for (const sym of ['ring', 'cloak', 'valor', 'friendship'] as SymbolType[]) {
    const gap = needs[sym] - seat.tokens[sym];
    if (gap > bestGap) {
      bestGap = gap;
      best = sym;
    }
  }
  return best;
}

function findUrgentDefenseLocation(state: FateGameState): LocationId | null {
  let worst: LocationId | null = null;
  let worstScore = 0;
  for (const loc of Object.values(state.locations)) {
    let score = 0;
    if (loc.hasHaven && loc.shadowTroops > 0) {
      score += 40 + loc.shadowTroops * 10 - loc.friendlyTroops * 6;
    } else if (loc.hasShadowStronghold && loc.shadowTroops >= 3) {
      score += 12 + loc.shadowTroops * 3;
    }
    if (score > worstScore) {
      worstScore = score;
      worst = loc.id;
    }
  }
  return worst;
}

function pickNextObjectiveForCharacter(
  state: FateGameState,
  charId: CharacterId
): LocationId | null {
  const unfinishedStory = state.objectives.filter(
    (o) => !o.completed && !OBJECTIVES[o.id].isFinal
  );

  if (charId === 'frodo-sam') {
    if (unfinishedStory.length === 0) return 'mount-doom';
    // Move steadily eastward toward Lothlórien / Rivendell / Mount Doom while avoiding heavy Shadow
    const charLoc = state.characters[charId].location;
    if (getLocationDistance(charLoc, 'mount-doom') > 2) {
      return 'mount-doom';
    }
    return null;
  }

  let bestLoc: LocationId | null = null;
  let bestDist = Infinity;
  const from = state.characters[charId].location;
  for (const obj of unfinishedStory) {
    const target = OBJECTIVES[obj.id].location;
    const d = getLocationDistance(from, target);
    if (d < bestDist) {
      bestDist = d;
      bestLoc = target;
    }
  }
  return bestLoc;
}

/** The computer's next step. */
export function playComputerStep(state: FateGameState): FateGameState {
  const next = applyAction(state, chooseAiAction(state));
  // Should its choice ever change nothing, it does the simplest thing instead. The match must not stand still.
  return next === state ? applyAction(state, simplestAction(state)) : next;
}

function simplestAction(state: FateGameState): FateAction {
  const prompt = state.pendingPrompt;
  switch (prompt?.kind) {
    case 'battle-mitigate': return { type: 'BATTLE_CONFIRM' };
    case 'search-mitigate': return { type: 'SEARCH_CONFIRM' };
    case 'discard-to-limit': return { type: 'DISCARD_HAND_CARD', playerIndex: prompt.playerIndex, cardUid: state.players[prompt.playerIndex].hand[0].uid };
    case 'mirror-reorder': return { type: 'REORDER_SHADOW_TOP', orderedUids: prompt.cardUids };
  }
  return state.phase === 'actions' ? { type: 'END_ACTIONS' } : state.phase === 'draw' ? { type: 'DRAW_PLAYER_CARDS' } : { type: 'DRAW_NEXT_SHADOW_CARD' };
}

export function chooseAiAction(state: FateGameState): FateAction {
  // 1. An open question
  if (state.pendingPrompt) {
    const prompt = state.pendingPrompt;
    switch (prompt.kind) {
      case 'battle-mitigate': {
        const b = prompt.battle;
        const seat = state.players[b.actorPlayerIndex];
        const loc = state.locations[b.locationId];
        if (seat.tokens.ring > 0 && b.rerollsSpent < 2) {
          const badIdx = b.diceFaces.findIndex(
            (f) => f === 'overrun' || (f === 'nazgul' && b.nazgulPresent)
          );
          if (badIdx !== -1) {
            return { type: 'BATTLE_REROLL', dieIndex: badIdx };
          }
        }
        if (seat.tokens.valor > 0 && b.shadowRemoved < loc.shadowTroops) {
          return { type: 'BATTLE_SPEND_VALOR' };
        }
        return { type: 'BATTLE_CONFIRM' };
      }

      case 'search-mitigate': {
        const s = prompt.search;
        if (isSearchHarmless(state, s)) return { type: 'SEARCH_CONFIRM' };
        const seat = state.players[s.actorPlayerIndex];
        const frodoChar = state.characters['frodo-sam'];
        const badIdx = s.diceFaces.findIndex(
          (f) => f === 'weary' || (f === 'exposed' && !state.locations[s.locationId].hasHaven)
        );
        if (badIdx !== -1 && !frodoChar.abilityUsedThisTurn && !s.samAidUsed) {
          return { type: 'SEARCH_REROLL', dieIndex: badIdx, useSamAid: true };
        }
        if (badIdx !== -1 && seat.tokens.ring > 0 && s.rerollsSpent < 2) {
          return { type: 'SEARCH_REROLL', dieIndex: badIdx };
        }
        if (s.hopeLost >= 2 && !s.usedOneRing && state.hope > 1) {
          return { type: 'SEARCH_USE_RING' };
        }
        return { type: 'SEARCH_CONFIRM' };
      }

      case 'discard-to-limit': {
        const seat = state.players[prompt.playerIndex];
        // Discard least-useful single-symbol region card first
        const singleRegion = seat.hand.find(
          (c) => c.kind === 'region' && c.symbols.length === 1
        );
        const fallback = seat.hand[0];
        return {
          type: 'DISCARD_HAND_CARD',
          playerIndex: prompt.playerIndex,
          cardUid: (singleRegion ?? fallback).uid,
        };
      }

      case 'mirror-reorder': {
        const topSlice = state.shadowDeck.slice(0, prompt.cardUids.length);
        // Put safest / lowest marchCount card first
        const sorted = [...topSlice].sort((a, b) => a.marchCount - b.marchCount);
        return {
          type: 'REORDER_SHADOW_TOP',
          orderedUids: sorted.map((c) => c.uid),
        };
      }
    }
  }

  // 2. Non-action phases
  if (state.phase === 'draw') {
    return { type: 'DRAW_PLAYER_CARDS' };
  }
  if (state.phase === 'shadow') {
    return { type: 'DRAW_NEXT_SHADOW_CARD' };
  }

  // 3. Action Phase
  const seat = state.players[state.activePlayerIndex];
  if (getTotalActionsLeftThisTurn(state) <= 0) {
    return { type: 'END_ACTIONS' };
  }

  // Opportunistic free Events
  for (const card of seat.hand) {
    if (card.kind !== 'event' || !card.eventId) continue;
    if (card.eventId === 'lembas-bread' && state.hope <= state.maxHope - 2) {
      return { type: 'PLAY_EVENT', playerIndex: seat.index, cardUid: card.uid };
    }
    if (card.eventId === 'mithril-coat' && !state.ignoreNextSearchDamage) {
      return { type: 'PLAY_EVENT', playerIndex: seat.index, cardUid: card.uid };
    }
    if (card.eventId === 'shadowfax-ride') {
      return { type: 'PLAY_EVENT', playerIndex: seat.index, cardUid: card.uid };
    }
    if (card.eventId === 'phial-of-galadriel' && !state.ignoreNextSearchDamage) {
      return { type: 'PLAY_EVENT', playerIndex: seat.index, cardUid: card.uid };
    }
    if (card.eventId === 'anduril-reforged') {
      const threatened = findUrgentDefenseLocation(state);
      if (threatened && state.locations[threatened].shadowTroops > 0) {
        return {
          type: 'PLAY_EVENT',
          playerIndex: seat.index,
          cardUid: card.uid,
          targetLocation: threatened,
        };
      }
    }
  }

  // Choose candidate characters with remaining actions
  const playableChars = seat.characterIds.filter(
    (cid) => getCharacterRemainingActions(state, cid) > 0
  );
  if (playableChars.length === 0) {
    return { type: 'END_ACTIONS' };
  }

  // Prefer keeping primary character until finished, or pick character with immediate high-value action
  const orderedChars = state.primaryCharacterId && playableChars.includes(state.primaryCharacterId)
    ? [state.primaryCharacterId, ...playableChars.filter((c) => c !== state.primaryCharacterId)]
    : playableChars;

  // Priority A: Complete any ready objective immediately!
  for (const cid of orderedChars) {
    for (const obj of state.objectives) {
      if (getObjectiveReadiness(state, cid, obj.id).canComplete) {
        return { type: 'COMPLETE_OBJECTIVE', characterId: cid, objectiveId: obj.id };
      }
    }
  }

  // Priority B: Free useful character abilities (0 actions!)
  for (const cid of orderedChars) {
    const cState = state.characters[cid];
    if (cState.abilityUsedThisTurn) continue;
    const loc = state.locations[cState.location];
    if (cid === 'aragorn' && loc.shadowTroops > 0) {
      return { type: 'USE_CHARACTER_ABILITY', characterId: cid };
    }
    if (cid === 'faramir' && loc.shadowTroops > 0) {
      return { type: 'USE_CHARACTER_ABILITY', characterId: cid };
    }
    if (cid === 'boromir' && state.friendlySupply >= 2 && loc.friendlyTroops < 4) {
      return { type: 'USE_CHARACTER_ABILITY', characterId: cid };
    }
    if (cid === 'gimli' && state.friendlySupply >= 2 && loc.friendlyTroops < 4) {
      return { type: 'USE_CHARACTER_ABILITY', characterId: cid };
    }
    if (cid === 'arwen' && state.hope < state.maxHope) {
      return { type: 'USE_CHARACTER_ABILITY', characterId: cid };
    }
    if (cid === 'eowyn') {
      return { type: 'USE_CHARACTER_ABILITY', characterId: cid };
    }
    if (cid === 'frodo-sam' && loc.hasHaven && seat.tokens.cloak < 3) {
      return { type: 'USE_CHARACTER_ABILITY', characterId: cid };
    }
    if (cid === 'legolas') {
      if (loc.shadowTroops > 0) {
        return { type: 'USE_CHARACTER_ABILITY', characterId: cid, targetLocation: cState.location };
      }
      const adjEnemy = LOCATIONS[cState.location].connections.find(
        (n) => state.locations[n].shadowTroops > 0
      );
      if (adjEnemy) {
        return { type: 'USE_CHARACTER_ABILITY', characterId: cid, targetLocation: adjEnemy };
      }
    }
  }

  // One hero after the other (avoid bouncing!): if the first has nothing to do, the second one acts.
  for (const charId of orderedChars) {
    const charState = state.characters[charId];
    const loc = state.locations[charState.location];

    // Priority C: Capture cleared Shadow Stronghold!
    if (loc.hasShadowStronghold && loc.shadowTroops === 0 && (loc.friendlyTroops > 0 || seat.tokens.valor > 0)) {
      return { type: 'CAPTURE', characterId: charId };
    }

    // Priority D: Attack if both sides present and warrior has decent odds
    if (charId !== 'frodo-sam' && loc.shadowTroops > 0 && loc.friendlyTroops >= 1) {
      const dice = Math.min(3, loc.friendlyTroops);
      return { type: 'ATTACK', characterId: charId, diceCount: dice };
    }

    // Priority E: Muster at a Haven if low on defenders
    if (loc.hasHaven && loc.friendlyTroops < 3 && state.friendlySupply >= 2 && charId !== 'frodo-sam') {
      return { type: 'MUSTER', characterId: charId };
    }

    // Priority F: Prepare tokens at a Haven if missing tokens for objectives or Frodo needs Cloak
    const totalTokens = seat.tokens.friendship + seat.tokens.valor + seat.tokens.cloak + seat.tokens.ring;
    if (loc.hasHaven && (totalTokens < 5 || (charId === 'frodo-sam' && seat.tokens.cloak < 2))) {
      const matchingRegionCard = seat.hand.find(
        (c) => c.kind === 'region' && c.region === LOCATIONS[charState.location].region
      );
      if (matchingRegionCard) {
        return { type: 'PREPARE', characterId: charId, cardUid: matchingRegionCard.uid };
      }
      return {
        type: 'PREPARE',
        characterId: charId,
        chosenSymbol: pickMissingSymbolForObjectives(state, seat.index),
      };
    }

    // Priority G: Travel toward urgent objective or threatened Haven
    const urgentDefense = charId !== 'frodo-sam' ? findUrgentDefenseLocation(state) : null;
    const objGoal = pickNextObjectiveForCharacter(state, charId);
    const goal = urgentDefense ?? objGoal;

    if (goal && goal !== charState.location) {
      const step = getShortestNextStep(charState.location, goal);
      if (step) {
        if (charId === 'frodo-sam') {
          const rawDanger = getFrodoSearchDiceCount(state, step, 0);
          const cloaksToSpend = Math.min(seat.tokens.cloak, rawDanger);
          const netDanger = rawDanger - cloaksToSpend;
          // Avoid suicidal jumps when Hope is critical
          if (netDanger >= 3 && state.hope <= 3) {
            if (loc.hasHaven) {
              return { type: 'PREPARE', characterId: charId, chosenSymbol: 'cloak' };
            }
            continue;
          }
          return {
            type: 'TRAVEL',
            characterId: charId,
            destination: step,
            bringTroops: 0,
            cloaksToSpend,
          };
        }

        // Warriors carry surplus troops (leave 1 behind if defending a Haven)
        const keepBehind = loc.hasHaven ? 1 : 0;
        const availableToBring = Math.max(0, loc.friendlyTroops - keepBehind);
        const maxCarry = charId === 'aragorn' || charId === 'eomer' ? 3 : 2;
        const bring = Math.min(maxCarry, availableToBring);
        return {
          type: 'TRAVEL',
          characterId: charId,
          destination: step,
          bringTroops: bring,
        };
      }
    }

    // Priority H: If at an objective location needing symbols, check if we can prepare or pass
    const hereObj = state.objectives.find(
      (o) => !o.completed && OBJECTIVES[o.id].location === charState.location
    );
    if (hereObj && !canPaySymbols(seat, OBJECTIVES[hereObj.id].requiredSymbols) && loc.hasHaven) {
      return {
        type: 'PREPARE',
        characterId: charId,
        chosenSymbol: pickMissingSymbolForObjectives(state, seat.index),
      };
    }
  }

  return { type: 'END_ACTIONS' };
}
