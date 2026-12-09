import {
  ALL_KINGDOM_CARDS,
  FACTIONS,
  FACTION_CARDS,
  HQ_CARDS,
  LOCATIONS,
  REGION_IDS,
  REGIONS,
} from './data';
import {
  canStealKingdomSlot,
  computeClashStrength,
  getCardCommands,
  getCardLore,
  getCardTraits,
  getCardVotes,
  getCouncilVotes,
  getEffectiveCardDef,
  playerHasKingdom,
} from './engine';
import {
  CouncilId,
  LocationId,
  OkcAction,
  OkcPlayerState,
  OkcState,
  RegionId,
} from './types';

function scoreKingdomCard(defId: string, round: number): number {
  const def = ALL_KINGDOM_CARDS[defId];
  if (!def) return 0;
  if (defId === 'kg_the_beacon') return 14;
  if (defId === 'wkg_the_sun_vault') return 15 - round;
  if (defId === 'wkg_a_last_gift') return 13;
  if (defId === 'wkg_once_crown_found') return 14;
  if (defId === 'kg_old_kings_signet') return 13;
  if (defId === 'kg_white_watchtowers') return 12;
  if (defId === 'kg_adventuring_party') return 11;
  if (defId === 'kg_glittering_caves') return 11;
  if (defId === 'kg_endless_library') return 10;
  if (defId === 'wkg_the_wyrm') return 11;
  if (defId === 'wkg_blood_seeking_box') return 10;
  if (defId === 'kg_mustering_banner') return 9;
  if (defId === 'kg_remote_bothies') return 9;
  if (defId === 'kg_monument_builders') return 9;
  if (def.acquireMode === 'location' || def.acquireMode === 'supply') return 8;
  return 7;
}

export function chooseAiAction(state: OkcState): OkcAction | null {
  if (state.phase === 'game_over') return null;

  // 1. Simultaneous Spring Bids
  if (state.phase === 'spring_bids') {
    const ai = state.players.find(
      (p) => p.isAi && !p.bidCard && !p.bidResolved && p.hand.length > 0,
    );
    if (!ai) return null;
    // Prefer a Champion (for stealing) if opponents have Occupied Kingdom cards, else a mid-strength card (4..7)
    const oppHasOccupied = state.players.some(
      (o) => o.id !== ai.id && o.occupiedKingdom.some((s) => !s.isMoonshineSlot),
    );
    const champ = ai.hand.find(
      (c) => getEffectiveCardDef(c).archetype === 'champion',
    );
    if (oppHasOccupied && champ && ai.hand.length >= 4) {
      return { type: 'SUBMIT_BID', playerId: ai.id, cardUid: champ.uid };
    }
    const sorted = [...ai.hand].sort(
      (a, b) => getEffectiveCardDef(b).strength - getEffectiveCardDef(a).strength,
    );
    // Keep top 1-2 cards for Summer Clashes; bid 2nd or 3rd strongest
    const pick =
      ai.occupiedKingdom.length < 2
        ? sorted[Math.min(1, sorted.length - 1)]
        : sorted[Math.min(sorted.length - 1, 3)];
    return { type: 'SUBMIT_BID', playerId: ai.id, cardUid: pick.uid };
  }

  // 2. Simultaneous Spring Region Card Placement
  if (state.phase === 'spring_region_cards') {
    const ai = state.players.find(
      (p) =>
        p.isAi &&
        !p.passedStep &&
        p.hand.length > 0 &&
        !REGION_IDS.some((r) =>
          state.regionCards[r].some((rc) => rc.ownerId === p.id && !rc.revealed),
        ),
    );
    if (!ai) return null;

    const sorted = [...ai.hand].sort(
      (a, b) => getEffectiveCardDef(b).strength - getEffectiveCardDef(a).strength,
    );
    const heraldRegion: RegionId = ai.heraldLocation
      ? LOCATIONS[ai.heraldLocation].region
      : 'plateau';
    const otherRegions = REGION_IDS.filter((r) => r !== heraldRegion);
    const orderedRegions: RegionId[] = [heraldRegion, ...otherRegions];
    const assignments: Record<RegionId, string> = {
      highlands: '',
      plateau: '',
      lowlands: '',
    };
    for (let i = 0; i < orderedRegions.length && i < sorted.length; i++) {
      assignments[orderedRegions[i]] = sorted[i].uid;
    }
    return {
      type: 'SUBMIT_REGION_CARDS',
      playerId: ai.id,
      assignments,
    };
  }

  // All remaining phases use state.activePlayerId
  const active = state.players.find((p) => p.id === state.activePlayerId);
  if (!active || !active.isAi) return null;

  switch (state.phase) {
    case 'spring_resolve_bids': {
      const bidCard = active.bidCard;
      if (!bidCard) return null;

      // Try stealing high-value Kingdom Card if legal
      for (const opp of state.players) {
        if (opp.id === active.id) continue;
        for (let sIdx = 0; sIdx < opp.occupiedKingdom.length; sIdx++) {
          if (canStealKingdomSlot(state, active, bidCard, opp, sIdx)) {
            return {
              type: 'RESOLVE_BID',
              playerId: active.id,
              choice: 'steal',
              stealTargetPlayerId: opp.id,
              stealSlotIndex: sIdx,
            };
          }
        }
      }

      // Otherwise evaluate the 4 Great Road options
      const roadOptions: { slot: 'deck_top' | 0 | 1 | 2; id: string; score: number }[] = [];
      if (state.kingdomDeck[0]) {
        roadOptions.push({
          slot: 'deck_top',
          id: state.kingdomDeck[0],
          score: scoreKingdomCard(state.kingdomDeck[0], state.round),
        });
      }
      ([0, 1, 2] as const).forEach((idx) => {
        const kid = state.greatRoad[idx];
        if (kid) {
          roadOptions.push({
            slot: idx,
            id: kid,
            score: scoreKingdomCard(kid, state.round),
          });
        }
      });
      roadOptions.sort((a, b) => b.score - a.score);

      if (
        roadOptions.length > 0 &&
        (active.occupiedKingdom.length < 2 || roadOptions[0].score >= 11)
      ) {
        return {
          type: 'RESOLVE_BID',
          playerId: active.id,
          choice: 'take_road',
          roadSlot: roadOptions[0].slot,
          targetRegion: 'plateau',
          targetLocation: 'battlefield',
        };
      }

      return {
        type: 'RESOLVE_BID',
        playerId: active.id,
        choice: 'return_hand',
      };
    }

    case 'spring_heralds': {
      // Pick Harvest Field if Favour is unclaimed, Battlefield for +2i, or contest leader's Herald!
      let target: LocationId = 'battlefield';
      if (!state.favourHolderId) {
        target = 'harvest_field';
      } else {
        const leader = [...state.players]
          .filter((p) => p.id !== active.id && p.heraldLocation && p.influence > 0)
          .sort((a, b) => b.influence - a.influence)[0];
        if (leader?.heraldLocation && active.aiDifficulty === 'veteran') {
          target = leader.heraldLocation;
        } else if (active.lore < 2 && active.siteOfPowerCards.length > 0) {
          target = 'wilderness';
        }
      }
      return { type: 'PLACE_HERALD', playerId: active.id, location: target };
    }

    case 'spring_actions': {
      return chooseSpringAction(state, active);
    }

    case 'summer_clash_order': {
      const scored = [...REGION_IDS].sort((a, b) => {
        const myA =
          state.regionCards[a]
            .filter((rc) => rc.ownerId === active.id)
            .reduce((s, rc) => s + getEffectiveCardDef(rc.card).strength, 0) +
          (state.regionSupporters[a][active.id] ?? 0);
        const myB =
          state.regionCards[b]
            .filter((rc) => rc.ownerId === active.id)
            .reduce((s, rc) => s + getEffectiveCardDef(rc.card).strength, 0) +
          (state.regionSupporters[b][active.id] ?? 0);
        return myB - myA;
      }) as [RegionId, RegionId, RegionId];
      return {
        type: 'SET_CLASH_ORDER',
        playerId: active.id,
        order: scored,
      };
    }

    case 'summer_clash_day': {
      return chooseDayAction(state, active);
    }

    case 'summer_clash_tiebreak': {
      if (active.hand.length === 0) {
        return { type: 'SUBMIT_TIEBREAK', playerId: active.id, cardUid: null };
      }
      const best = [...active.hand].sort(
        (a, b) => getEffectiveCardDef(b).strength - getEffectiveCardDef(a).strength,
      )[0];
      if (getEffectiveCardDef(best).strength >= 3) {
        return {
          type: 'SUBMIT_TIEBREAK',
          playerId: active.id,
          cardUid: best.uid,
        };
      }
      return { type: 'SUBMIT_TIEBREAK', playerId: active.id, cardUid: null };
    }

    case 'summer_claim_reward': {
      if (!state.clashOrder) return null;
      const curRegion = state.clashOrder[state.currentClashIndex];
      const locs = REGIONS.find((r) => r.id === curRegion)!.locations;
      // Prefer Location where AI has its Herald!
      let chosenLoc: LocationId = locs.includes(active.heraldLocation as LocationId)
        ? (active.heraldLocation as LocationId)
        : locs[1]; // battlefield / wilderness / necropolis

      if (
        locs.includes('harvest_field') &&
        state.favourHolderId !== active.id &&
        active.heraldLocation !== 'battlefield'
      ) {
        chosenLoc = 'harvest_field';
      }

      const relicCards = state.councils.relics.filter(
        (e) => e.ownerId === active.id,
      ).length;

      // Optional secondary choices for Castle / Wilderness
      let castleCardUid: string | undefined;
      let castleCouncil: CouncilId | undefined;
      if (chosenLoc === 'castle') {
        const govCard = active.hand.find((c) => getCardVotes(state, active, c) > 0);
        const bestOppCouncil = (['relics', 'secrets', 'oaths'] as CouncilId[]).find(
          (cid) => state.councils[cid].some((e) => e.ownerId !== active.id),
        );
        if (govCard && bestOppCouncil) {
          castleCardUid = govCard.uid;
          castleCouncil = bestOppCouncil;
        }
      }

      let wildernessCardUid: string | undefined;
      if (chosenLoc === 'wilderness') {
        const jCard = [...active.hand]
          .filter((c) => getCardLore(state, active, c) > 0)
          .sort(
            (a, b) => getCardLore(state, active, b) - getCardLore(state, active, a),
          )[0];
        if (jCard) wildernessCardUid = jCard.uid;
      }

      return {
        type: 'CLAIM_CLASH_REWARD',
        playerId: active.id,
        location: chosenLoc,
        spendRelicVotes: relicCards,
        castleCardUid,
        castleCouncil,
        wildernessCardUid,
        claimFavour: true,
      };
    }

    case 'autumn_actions': {
      return chooseAutumnAction(state, active);
    }
  }
  return null;
}

function chooseSpringAction(
  state: OkcState,
  ai: OkcPlayerState,
): OkcAction {
  // 1. Place Supporters on Herald's Region + strongest Region (keep 1-2 in reserve early)
  if (ai.supportersReady >= 2) {
    const hReg: RegionId = ai.heraldLocation
      ? LOCATIONS[ai.heraldLocation].region
      : 'plateau';
    const curThere = state.regionSupporters[hReg][ai.id] ?? 0;
    if (curThere < 2) {
      return {
        type: 'PLACE_SUPPORTERS',
        playerId: ai.id,
        region: hReg,
        count: Math.min(2 - curThere, ai.supportersReady),
      };
    }
  }
  if (state.round === state.maxRounds && ai.supportersReady > 0) {
    return {
      type: 'PLACE_SUPPORTERS',
      playerId: ai.id,
      region: 'plateau',
      count: ai.supportersReady,
    };
  }

  // 2. Kingdom's Favour (Spring: Nobility / Uprising)
  const holdsFavour = state.favourHolderId === ai.id;
  const hasSplendid = playerHasKingdom(ai, 'kg_splendid_guard');
  const maxFav = holdsFavour ? (hasSplendid ? 2 : 1) : hasSplendid ? 1 : 0;
  if (
    ai.usedFavourThisRound < maxFav &&
    FACTIONS[ai.faction].favourSeason === 'spring'
  ) {
    return {
      type: 'USE_FAVOUR',
      playerId: ai.id,
      option: 'influence',
    };
  }

  // 3. Spring Kingdom Cards
  for (const slot of ai.occupiedKingdom) {
    if (slot.usedThisRound) continue;
    if (
      slot.kingdomDefId === 'kg_monument_builders' ||
      slot.kingdomDefId === 'kg_remote_bothies' ||
      slot.kingdomDefId === 'kg_forged_royal_pardons' ||
      slot.kingdomDefId === 'kg_grand_tourney'
    ) {
      return {
        type: 'USE_KINGDOM_CARD',
        playerId: ai.id,
        kingdomDefId: slot.kingdomDefId,
      };
    }
  }

  // 4. Spring HQ (New Havens Harbour)
  const harbour = ai.hqs.find(
    (h) => h.defId === 'hq_new_havens_harbour' && !h.usedThisRound,
  );
  if (harbour && ai.supportersLost > 0) {
    return {
      type: 'USE_HQ',
      playerId: ai.id,
      hqDefId: 'hq_new_havens_harbour',
      targetRegion: 'plateau',
    };
  }

  // 5. High-impact Spring Tactic in Round >= 2
  if (state.round >= 2) {
    for (const tid of [
      'tac_school_of_stones',
      'tac_school_of_streets',
      'tac_school_of_storms',
      'tac_night_raids',
    ]) {
      const tac = ai.tactics.find(
        (t) => t.defId === tid && !t.exhausted && !t.burned,
      );
      if (tac && (tid !== 'tac_night_raids' || ai.occupiedKingdom.length > 0)) {
        return { type: 'USE_TACTIC', playerId: ai.id, tacticDefId: tid };
      }
    }
  }

  return { type: 'PASS_STEP', playerId: ai.id };
}

function chooseDayAction(
  state: OkcState,
  ai: OkcPlayerState,
): OkcAction {
  if (!state.clashOrder) return { type: 'PASS_STEP', playerId: ai.id };
  const curRegion = state.clashOrder[state.currentClashIndex];

  // Clans Kingdom's Favour (Prophet of the Waves)
  const holdsFavour = state.favourHolderId === ai.id;
  const hasSplendid = playerHasKingdom(ai, 'kg_splendid_guard');
  const maxFav = holdsFavour ? (hasSplendid ? 2 : 1) : hasSplendid ? 1 : 0;
  if (ai.faction === 'clans' && ai.usedFavourThisRound < maxFav) {
    const loc = REGIONS.find((r) => r.id === curRegion)!.locations[0];
    return {
      type: 'USE_FAVOUR',
      playerId: ai.id,
      targetLocation: loc,
    };
  }

  const myStr = computeClashStrength(state, curRegion, ai.id);
  const maxOppStr = Math.max(
    0,
    ...state.players
      .filter((o) => o.id !== ai.id)
      .map((o) => computeClashStrength(state, curRegion, o.id)),
  );
  const oppHasDeadly = state.regionCards[curRegion].some((rc) => {
    if (rc.ownerId === ai.id || !rc.revealed) return false;
    const opp = state.players.find((p) => p.id === rc.ownerId)!;
    return getCardCommands(state, opp, rc.card, curRegion).includes('deadly');
  });

  const myActive = state.regionCards[curRegion].filter(
    (rc) => rc.ownerId === ai.id && rc.revealed,
  );

  for (const rc of myActive) {
    const used = rc.card.usedCommandsThisRound ?? [];
    const cmds = getCardCommands(state, ai, rc.card, curRegion).filter(
      (c) => !used.includes(c),
    );
    const traits = getCardTraits(state, ai, rc.card, curRegion);

    // Retreat if facing Deadly without Invulnerable, or losing badly
    if (
      cmds.includes('retreat') &&
      ((oppHasDeadly && !traits.includes('invulnerable')) ||
        maxOppStr >= myStr + 5)
    ) {
      return {
        type: 'USE_COMMAND',
        playerId: ai.id,
        cardUid: rc.card.uid,
        command: 'retreat',
      };
    }

    // Flank to unresolved Region if losing here
    if (
      cmds.includes('flank') &&
      myStr < maxOppStr &&
      state.currentClashIndex < 2
    ) {
      const nextReg = state.clashOrder[state.currentClashIndex + 1];
      if (!state.martialLawRegions.includes(nextReg) || ai.faction === 'nobility') {
        return {
          type: 'USE_COMMAND',
          playerId: ai.id,
          cardUid: rc.card.uid,
          command: 'flank',
          targetRegion: nextReg,
          moveSupportersCount: 2,
        };
      }
    }

    // Ambush if we can overtake maxOppStr!
    if (
      cmds.includes('ambush') &&
      ai.hand.length > 0 &&
      myStr <= maxOppStr &&
      (!state.martialLawRegions.includes(curRegion) || ai.faction === 'nobility')
    ) {
      const bestHand = [...ai.hand].sort(
        (a, b) => getEffectiveCardDef(b).strength - getEffectiveCardDef(a).strength,
      )[0];
      if (myStr + getEffectiveCardDef(bestHand).strength > maxOppStr) {
        return {
          type: 'USE_COMMAND',
          playerId: ai.id,
          cardUid: rc.card.uid,
          command: 'ambush',
          targetCardUid: bestHand.uid,
        };
      }
    }
  }

  return { type: 'PASS_STEP', playerId: ai.id };
}

function chooseAutumnAction(
  state: OkcState,
  ai: OkcPlayerState,
): OkcAction {
  // 1. Activate Deploy(1) or Rally Commands on Active cards
  for (const rid of REGION_IDS) {
    for (const rc of state.regionCards[rid]) {
      if (rc.ownerId !== ai.id) continue;
      const used = rc.card.usedCommandsThisRound ?? [];
      const cmds = getCardCommands(state, ai, rc.card, rid).filter(
        (c) => !used.includes(c),
      );
      if (cmds.includes('deploy_1') && rc.card.deployInfluence === 0) {
        return {
          type: 'USE_COMMAND',
          playerId: ai.id,
          cardUid: rc.card.uid,
          command: 'deploy_1',
        };
      }
      if (cmds.includes('rally_two')) {
        const another = REGION_IDS.flatMap((r) => state.regionCards[r]).find(
          (x) => x.ownerId === ai.id && x.card.uid !== rc.card.uid,
        );
        return {
          type: 'USE_COMMAND',
          playerId: ai.id,
          cardUid: rc.card.uid,
          command: 'rally_two',
          targetCardUid: another?.card.uid,
        };
      }
      if (cmds.includes('rally_self')) {
        return {
          type: 'USE_COMMAND',
          playerId: ai.id,
          cardUid: rc.card.uid,
          command: 'rally_self',
        };
      }
    }
  }

  // 2. Journey once per Autumn to build Lore!
  if (!ai.journeyedThisRound) {
    const candidates = [...ai.hand]
      .filter(
        (c) =>
          getCardLore(state, ai, c) > 0 &&
          getEffectiveCardDef(c).archetype !== 'heir',
      )
      .sort((a, b) => {
        const scoreA =
          getCardLore(state, ai, a) * 2 +
          (getCardTraits(state, ai, a).includes('pathfinder') ? 1 : 0);
        const scoreB =
          getCardLore(state, ai, b) * 2 +
          (getCardTraits(state, ai, b).includes('pathfinder') ? 1 : 0);
        return scoreB - scoreA;
      });
    if (candidates.length > 0) {
      return {
        type: 'AUTUMN_JOURNEY',
        playerId: ai.id,
        cardUid: candidates[0].uid,
      };
    }
  }

  // 3. Spend Lore on Site of Power!
  const affordableHqs = ai.siteOfPowerHqs.filter(
    (hid) => HQ_CARDS[hid].loreCost <= ai.lore,
  );
  if (affordableHqs.length > 0) {
    return {
      type: 'BUY_SITE_OF_POWER',
      playerId: ai.id,
      targetId: affordableHqs[0],
    };
  }
  const affordableCards = ai.siteOfPowerCards
    .filter((cid) => (FACTION_CARDS[cid].loreCost ?? 99) <= ai.lore)
    .sort(
      (a, b) => (FACTION_CARDS[b].loreCost ?? 0) - (FACTION_CARDS[a].loreCost ?? 0),
    );
  if (affordableCards.length > 0) {
    return {
      type: 'BUY_SITE_OF_POWER',
      playerId: ai.id,
      targetId: affordableCards[0],
    };
  }

  // 4. Govern once per Autumn!
  if (!ai.governedThisRound) {
    const govCandidates = [...ai.hand]
      .filter(
        (c) =>
          getCardVotes(state, ai, c) > 0 &&
          getEffectiveCardDef(c).strength <= 6,
      )
      .sort(
        (a, b) => getCardVotes(state, ai, b) - getCardVotes(state, ai, a),
      );
    if (govCandidates.length > 0) {
      const targetCouncil: CouncilId =
        ai.supportersLost >= 2
          ? 'oaths'
          : getCouncilVotes(state, 'relics', ai.id) < 2
            ? 'relics'
            : 'secrets';
      return {
        type: 'AUTUMN_GOVERN',
        playerId: ai.id,
        cardUid: govCandidates[0].uid,
        council: targetCouncil,
      };
    }
  }

  // 5. Council of Oaths & Council of Secrets
  if (
    !ai.usedCouncilOaths &&
    getCouncilVotes(state, 'oaths', ai.id) > 0 &&
    ai.supportersLost > 0
  ) {
    return { type: 'USE_COUNCIL_OATHS', playerId: ai.id };
  }
  if (!ai.usedCouncilSecrets && getCouncilVotes(state, 'secrets', ai.id) > 0) {
    const v = getCouncilVotes(state, 'secrets', ai.id);
    return {
      type: 'USE_COUNCIL_SECRETS',
      playerId: ai.id,
      locations: Array(v).fill('harvest_field'),
    };
  }

  // 6. Autumn HQs & Kingdom Cards
  const bank = ai.hqs.find((h) => h.defId === 'hq_royal_bank' && !h.usedThisRound);
  if (bank) {
    return {
      type: 'USE_HQ',
      playerId: ai.id,
      hqDefId: 'hq_royal_bank',
      option: 'influence',
    };
  }

  for (const slot of ai.occupiedKingdom) {
    if (slot.usedThisRound) continue;
    if (
      slot.kingdomDefId === 'kg_mustering_banner' ||
      slot.kingdomDefId === 'kg_unearthed_iron_gear' ||
      slot.kingdomDefId === 'wkg_the_laboratory'
    ) {
      return {
        type: 'USE_KINGDOM_CARD',
        playerId: ai.id,
        kingdomDefId: slot.kingdomDefId,
      };
    }
  }

  return { type: 'PASS_STEP', playerId: ai.id };
}
