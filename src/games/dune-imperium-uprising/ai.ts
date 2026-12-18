import {
  BOARD_SPACES,
  BOARD_SPACE_ORDER,
  CARDS,
  CONFLICTS,
  CONTRACTS,
  INTRIGUES,
  OBSERVATION_POSTS,
} from './data';
import {
  canPlayIntrigue,
  getActivePrompt,
  getCurrentActorId,
  getPlayer,
  getPlayerConflictStrength,
  getSpaceEligibility,
  isSandwormBlockedThisRound,
} from './engine';
import type {
  BoardSpaceId,
  DuneAction,
  DuneUprisingState,
  FactionId,
  ObservationPostId,
  PendingPrompt,
  PlayerState,
} from './types';

function chooseBestFactionForInfluence(state: DuneUprisingState, player: PlayerState): FactionId {
  const factions: FactionId[] = ['fremen', 'emperor', 'guild', 'bene-gesserit'];
  let best: FactionId = 'fremen';
  let bestScore = -999;

  for (const f of factions) {
    const cur = player.influence[f];
    if (cur >= 6) continue;
    let score = 10;
    if (cur === 1) score += 45; // Immediate +1 VP milestone!
    if (cur === 3 && !state.alliances[f]) score += 55; // Immediate Alliance +1 VP!
    if (cur >= 3 && state.alliances[f] && state.alliances[f] !== player.id) {
      const holder = getPlayer(state, state.alliances[f]!);
      if (cur + 1 > holder.influence[f]) score += 70; // 2-VP swing steal!
    }
    if (f === 'fremen' && cur < 2) score += 18; // Unlocks Sietch Tabr / Maker Hooks
    if (f === 'emperor' && player.leaderId === 'princess-irulan') score += 14;
    if (score > bestScore) {
      bestScore = score;
      best = f;
    }
  }
  return best;
}

function chooseBestObservationPost(
  state: DuneUprisingState,
  posts: ObservationPostId[]
): ObservationPostId {
  // Prioritize posts linked to contested high-value spaces (Desert, Sietch Tabr, Landsraad, Fremen)
  const preferred: BoardSpaceId[] = [
    'hagga-basin',
    'deep-desert',
    'sietch-tabr',
    'high-council',
    'swordmaster',
    'arrakeen',
    'heighliner',
    'imperial-basin',
  ];
  let best = posts[0]!;
  let bestScore = -1;
  for (const postId of posts) {
    const def = OBSERVATION_POSTS[postId];
    let score = def.linkedSpaces.length * 4;
    for (const sp of def.linkedSpaces) {
      const idx = preferred.indexOf(sp);
      if (idx >= 0) score += 20 - idx * 2;
      if ((state.occupiedSpaces[sp]?.length ?? 0) > 0) score += 8;
    }
    if (score > bestScore) {
      bestScore = score;
      best = postId;
    }
  }
  return best;
}

function choosePromptAction(state: DuneUprisingState, prompt: PendingPrompt): DuneAction {
  const player = getPlayer(state, prompt.playerId);

  switch (prompt.kind) {
    case 'spy-recall': {
      if (prompt.mode === 'infiltrate') {
        return { type: 'RESOLVE_PROMPT', playerId: player.id, choiceId: 'infiltrate' };
      }
      // Gather Intelligence (+1 Card) is almost always great unless we want to keep Staban's passive
      const keepForStaban = player.leaderId === 'staban-tuek' && state.round <= 5;
      return {
        type: 'RESOLVE_PROMPT',
        playerId: player.id,
        choiceId: keepForStaban ? 'keep' : 'recall-draw',
      };
    }

    case 'choose-space-option': {
      const legal = prompt.options.filter((o) => !o.disabled);
      const preferredOrder: Record<BoardSpaceId, string[]> = {
        'hagga-basin':
          state.round >= 3 && !isSandwormBlockedThisRound(state)
            ? ['summon-worm', 'harvest']
            : ['harvest', 'summon-worm'],
        'deep-desert':
          state.round >= 3 && !isSandwormBlockedThisRound(state)
            ? ['summon-worms', 'harvest']
            : ['harvest', 'summon-worms'],
        'sietch-tabr': state.shieldWallIntact
          ? ['breach-wall', 'water-troop']
          : ['water-troop', 'breach-wall'],
        'spice-refinery': ['refine-spice', 'free-solari'],
        'gather-support': player.water <= 1 ? ['paid-water', 'free-troops'] : ['free-troops', 'paid-water'],
        'dutiful-service': state.round <= 7 ? ['claim-contract', 'take-solari'] : ['take-solari', 'claim-contract'],
      } as Record<BoardSpaceId, string[]>;

      const order = preferredOrder[prompt.spaceId];
      if (order) {
        for (const id of order) {
          if (legal.some((o) => o.id === id)) {
            return { type: 'RESOLVE_PROMPT', playerId: player.id, choiceId: id };
          }
        }
      }
      return { type: 'RESOLVE_PROMPT', playerId: player.id, choiceId: legal[0]!.id };
    }

    case 'place-spy': {
      const livePosts = prompt.eligiblePosts.filter((id) => !state.observationPosts[id]);
      if (livePosts.length === 0 || player.spiesAvailable <= 0) {
        return { type: 'RESOLVE_PROMPT', playerId: player.id, choiceId: 'skip' };
      }
      const bestPost = chooseBestObservationPost(state, livePosts);
      return { type: 'RESOLVE_PROMPT', playerId: player.id, choiceId: bestPost };
    }

    case 'deploy-troops': {
      const conflict = state.activeConflictId ? CONFLICTS[state.activeConflictId] : null;
      const maxOpp = Math.max(
        0,
        ...state.players
          .filter((p) => p.id !== player.id)
          .map((p) => getPlayerConflictStrength(p))
      );
      const myStr = getPlayerConflictStrength(player);
      const wantsWin =
        (conflict?.stage ?? 1) >= 2 ||
        player.conflictSandworms > 0 ||
        state.round >= 6 ||
        Boolean(conflict?.first.vp);

      let deploy = 0;
      if (wantsWin) {
        // Deploy enough to overtake leader + 2 buffer, capped by maxFromGarrison
        const neededStr = Math.max(2, maxOpp - myStr + 2);
        deploy = Math.min(prompt.maxFromGarrison, Math.ceil(neededStr / 2));
        if (player.conflictSandworms > 0) {
          deploy = prompt.maxFromGarrison; // Commit hard when riding Sandworms!
        }
      } else {
        deploy = Math.min(prompt.maxFromGarrison, 1);
      }
      return {
        type: 'RESOLVE_PROMPT',
        playerId: player.id,
        choiceId: String(deploy),
        extraValue: deploy,
      };
    }

    case 'trash-card': {
      // Trash weakest starter cards (Seek Allies -> Dagger -> Dune -> Reconnaissance -> Convincing Argument)
      const trashPriority = [
        'seek-allies',
        'dagger',
        'dune-desert-planet',
        'reconnaissance',
        'diplomacy',
      ];
      for (const zone of ['discard', 'hand'] as const) {
        const pile = zone === 'discard' ? player.discard : player.hand;
        for (const defId of trashPriority) {
          const found = pile.find((c) => c.defId === defId);
          if (found) {
            return {
              type: 'RESOLVE_PROMPT',
              playerId: player.id,
              choiceId: 'trash',
              cardUid: found.uid,
              zone,
            };
          }
        }
      }
      if (!prompt.optional) {
        const fallback = player.discard[0] ?? player.hand[0];
        if (fallback) {
          return {
            type: 'RESOLVE_PROMPT',
            playerId: player.id,
            choiceId: 'trash',
            cardUid: fallback.uid,
            zone: player.discard[0] ? 'discard' : 'hand',
          };
        }
      }
      return { type: 'RESOLVE_PROMPT', playerId: player.id, choiceId: 'skip' };
    }

    case 'choose-faction-influence': {
      const faction = chooseBestFactionForInfluence(state, player);
      return { type: 'RESOLVE_PROMPT', playerId: player.id, choiceId: faction };
    }

    case 'claim-contract': {
      // Prefer VP contracts or easily matched contracts
      let bestId = prompt.contractIds[0]!;
      let bestScore = -1;
      for (const cId of prompt.contractIds) {
        const c = CONTRACTS[cId];
        if (!c) continue;
        let score = 10;
        if (c.reward.vp) score += 40;
        if (c.reward.anyInfluence) score += 25;
        if (c.triggerKind === 'harvest-spice') score += 18;
        if (c.triggerKind === 'summon-worm' && player.hasMakerHooks) score += 25;
        if (score > bestScore) {
          bestScore = score;
          bestId = cId;
        }
      }
      return { type: 'RESOLVE_PROMPT', playerId: player.id, choiceId: bestId };
    }

    case 'signet-choice': {
      const legal = prompt.options.filter((o) => !o.disabled);
      if (prompt.leaderId === 'shaddam-iv' && legal.some((o) => o.id === 'influence') && state.round >= 3) {
        return { type: 'RESOLVE_PROMPT', playerId: player.id, choiceId: 'influence' };
      }
      if (prompt.leaderId === 'princess-irulan' && legal.some((o) => o.id === 'trash-spice') && state.round <= 6) {
        return { type: 'RESOLVE_PROMPT', playerId: player.id, choiceId: 'trash-spice' };
      }
      return { type: 'RESOLVE_PROMPT', playerId: player.id, choiceId: legal[0]!.id };
    }

    case 'jessica-repeat': {
      return {
        type: 'RESOLVE_PROMPT',
        playerId: player.id,
        choiceId: player.water >= 1 ? 'repeat' : 'skip',
      };
    }
  }
}

function scoreSpaceVisit(
  state: DuneUprisingState,
  player: PlayerState,
  cardDefId: string,
  spaceId: BoardSpaceId
): number {
  const space = BOARD_SPACES[spaceId];
  const card = CARDS[cardDefId]!;
  let score = 15;

  // Card conservation: prefer spending low-persuasion / Signet / Seek Allies cards on Agent turns
  score -= card.revealPersuasion * 6;
  if (card.id === 'signet-ring') score += 16;
  if (card.trashOnAgentPlay) score += 12;
  if (card.agentBonus?.draw) score += 14;
  if (card.agentBonus?.spy) score += 10;
  if (card.agentBonus?.troops) score += card.agentBonus.troops * 5;
  if (card.agentBonus?.water) score += card.agentBonus.water * 10;
  if (card.agentBonus?.sandworms && player.hasMakerHooks && player.influence.fremen >= 2 && !isSandwormBlockedThisRound(state)) {
    score += 45;
  }

  // Round-phase priorities
  if (spaceId === 'swordmaster' && !player.hasSwordmaster) {
    score += state.round <= 6 ? 75 : 30;
  }
  if (spaceId === 'high-council' && !player.hasHighCouncil) {
    score += state.round <= 7 ? 65 : 22;
  }
  if (spaceId === 'sietch-tabr') {
    if (!player.hasMakerHooks) score += 62;
    else if (state.shieldWallIntact) score += 38;
    else score += 24;
  }
  if (spaceId === 'hagga-basin') {
    if (player.hasMakerHooks && !isSandwormBlockedThisRound(state)) score += 58;
    else score += 24 + state.makerSpice['hagga-basin'] * 8;
  }
  if (spaceId === 'deep-desert') {
    if (player.hasMakerHooks && !isSandwormBlockedThisRound(state)) score += 74;
    else score += 32 + state.makerSpice['deep-desert'] * 8;
  }
  if (spaceId === 'imperial-basin') {
    score += 18 + state.makerSpice['imperial-basin'] * 9;
  }
  if (spaceId === 'heighliner') score += 48;
  if (spaceId === 'sardaukar') score += 44;
  if (spaceId === 'research-station') score += 42;
  if (spaceId === 'arrakeen') score += 28;
  if (spaceId === 'spice-refinery') score += player.solari < 6 ? 30 : 16;
  if (spaceId === 'deliver-supplies') score += player.water <= 1 ? 30 : 18;
  if (spaceId === 'windswept-dunes') score += player.water <= 1 ? 26 : 16;
  if (spaceId === 'espionage') score += 26;
  if (spaceId === 'accept-contract' && state.contractMarket.length > 0) score += 26;

  // Faction influence milestone bonus
  if (space.faction) {
    const inf = player.influence[space.faction];
    if (inf === 1) score += 35; // +1 VP!
    if (inf === 3 && !state.alliances[space.faction]) score += 45; // Alliance +1 VP!
    if (inf >= 3 && state.alliances[space.faction] && state.alliances[space.faction] !== player.id) {
      const holder = getPlayer(state, state.alliances[space.faction]!);
      if (inf + 1 > holder.influence[space.faction]) score += 55;
    }
    if (space.faction === 'fremen' && inf < 2) score += 16;
  }

  // Contract fulfillment bonus!
  for (const cId of player.contracts) {
    const c = CONTRACTS[cId];
    if (!c) continue;
    if (c.triggerKind === 'visit-space' && c.triggerSpaceId === spaceId) {
      score += 42;
    } else if (c.triggerKind === 'harvest-spice' && space.isMaker) {
      score += 30;
    }
  }

  // Combat space late-round emphasis
  if (space.isCombat && state.round >= 5) {
    score += 12;
  }

  return score;
}

export function chooseAiAction(state: DuneUprisingState): DuneAction | null {
  if (state.phase === 'game-over') return null;

  const prompt = getActivePrompt(state);
  if (prompt) {
    return choosePromptAction(state, prompt);
  }

  const actorId = getCurrentActorId(state);
  if (!actorId) return null;
  const player = getPlayer(state, actorId);

  // 1. Combat Showdown Phase
  if (state.phase === 'combat-intrigues') {
    const combatIntrigues = player.intrigues.filter(
      (i) => canPlayIntrigue(state, player.id, i.uid).legal
    );
    if (combatIntrigues.length > 0) {
      const myStr = getPlayerConflictStrength(player);
      const maxOpp = Math.max(
        0,
        ...state.players
          .filter((p) => p.id !== player.id)
          .map((p) => getPlayerConflictStrength(p))
      );
      const conflict = state.activeConflictId ? CONFLICTS[state.activeConflictId] : null;
      const highStakes = (conflict?.stage ?? 1) >= 2 || player.conflictSandworms > 0 || state.round >= 6;
      if (highStakes && myStr <= maxOpp + 1) {
        return { type: 'PLAY_INTRIGUE', playerId: player.id, intrigueUid: combatIntrigues[0]!.uid };
      }
    }
    return { type: 'PASS_COMBAT', playerId: player.id };
  }

  // 2. Agent Turns Phase
  if (!player.hasRevealed) {
    // Play a helpful Plot Intrigue first if legal
    for (const inst of player.intrigues) {
      if (canPlayIntrigue(state, player.id, inst.uid).legal) {
        const def = INTRIGUES[inst.defId];
        if (def?.timing === 'plot') {
          if (def.plotBreachWall && !state.shieldWallIntact) continue;
          return { type: 'PLAY_INTRIGUE', playerId: player.id, intrigueUid: inst.uid };
        }
      }
    }

    // Try sending an Agent if any legal (card, space) exists
    if (player.agentsAvailable > 0 && player.hand.length > 0) {
      let bestMove: { cardUid: string; spaceId: BoardSpaceId; score: number } | null = null;
      for (const card of player.hand) {
        for (const spaceId of BOARD_SPACE_ORDER) {
          const elig = getSpaceEligibility(state, player.id, card.uid, spaceId);
          if (!elig.legal) continue;
          const s = scoreSpaceVisit(state, player, card.defId, spaceId);
          if (!bestMove || s > bestMove.score) {
            bestMove = { cardUid: card.uid, spaceId, score: s };
          }
        }
      }
      if (bestMove) {
        return {
          type: 'SEND_AGENT',
          playerId: player.id,
          cardUid: bestMove.cardUid,
          spaceId: bestMove.spaceId,
        };
      }
    }

    // Otherwise take Reveal Turn
    return { type: 'REVEAL_TURN', playerId: player.id };
  }

  // 3. Post-Reveal Market Acquisition
  if (player.revealPersuasion >= 9 && state.spiceMustFlowStock > 0) {
    return { type: 'ACQUIRE_CARD', playerId: player.id, source: 'spice-must-flow' };
  }

  // Pick best affordable Imperium Row card
  const affordable = state.imperiumRow
    .map((inst) => ({ inst, def: CARDS[inst.defId]! }))
    .filter((x) => x.def && x.def.cost <= player.revealPersuasion)
    .sort((a, b) => {
      const aScore = a.def.cost * 10 + (a.def.acquireVp ? 50 : 0) + (a.def.factions.includes('fremen') ? 6 : 0);
      const bScore = b.def.cost * 10 + (b.def.acquireVp ? 50 : 0) + (b.def.factions.includes('fremen') ? 6 : 0);
      return bScore - aScore;
    });

  if (affordable.length > 0) {
    return {
      type: 'ACQUIRE_CARD',
      playerId: player.id,
      source: 'imperium-row',
      cardUid: affordable[0]!.inst.uid,
    };
  }

  if (player.revealPersuasion >= 2 && state.prepareTheWayStock > 0 && state.round <= 6) {
    return { type: 'ACQUIRE_CARD', playerId: player.id, source: 'prepare-the-way' };
  }

  return { type: 'END_REVEAL', playerId: player.id };
}
