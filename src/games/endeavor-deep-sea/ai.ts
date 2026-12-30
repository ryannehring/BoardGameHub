import { chooseTeamAction } from './aiTeam';
import {
  ATTRIBUTES,
  attributeVp,
  diveTokenById,
  journalById,
  scenarioFor,
  specialistById,
  zoneFor,
} from './data';
import {
  activeActor,
  applyAction,
  activeGoalScoring,
  availableSpecialistsForPlayer,
  canReachSite,
  conserveDiscCost,
  fundingOptions,
  goalValueForPlayer,
  impactHexVp,
  legalColsForDepth,
  legalColsForZone,
  legalDiscoverDepths,
  legalImpactMoves,
  openDiveSites,
  reachableZonesForVessel,
  returnableDiscs,
} from './engine';
import type { ActionChoice, EndeavorState, GameAction } from './types';

export function chooseAiAction(state: EndeavorState): GameAction {
  const seat = activeActor(state);
  if (seat == null) return { type: 'pass' };
  if (state.mode !== 'competitive') return chooseTeamAction(state);
  const player = state.players[seat]!;
  const top = state.pending[0];

  if (top) {
    switch (top.kind) {
      case 'any-attr': {
        // Favor Ingenuity early (to unlock vessels & deep zones), then Inspiration/Reputation/Coordination
        const scored = ATTRIBUTES.map((attr) => {
          let score = 12 - player.attributes[attr];
          if (attr === 'ingenuity' && player.attributes.ingenuity < 2) score += 8;
          if (attr === 'ingenuity' && player.attributes.ingenuity < 7 && state.round >= 3) score += 5;
          if (attr === 'reputation' && state.round <= 4) score += 4;
          if (attr === 'inspiration' && state.round <= 4) score += 4;
          if (player.attributes[attr] === 9 || player.attributes[attr] === 12) score += 10; // hits Impact!
          return { attr, score };
        }).sort((a, b) => b.score - a.score);
        return { type: 'choose-attr', attr: scored[0]!.attr };
      }
      case 'lowest-attr': {
        const pref = ['ingenuity', 'inspiration', 'reputation', 'coordination'] as const;
        const pick = pref.find((a) => top.options.includes(a)) ?? top.options[0]!;
        return { type: 'choose-attr', attr: pick };
      }
      case 'promote': {
        const juniors = player.specialists.filter((s) => !s.senior);
        if (juniors.length === 0) return { type: 'choose-promote', uid: null };
        // Prefer promoting Tier 5s in late game, or highest tier specialist
        juniors.sort((a, b) => {
          const da = specialistById(a.defId);
          const db = specialistById(b.defId);
          const sa = da.tier * 3 + (da.tier === 5 && state.round >= 5 ? 10 : 0) + (a.occupied ? 1 : 0);
          const sb = db.tier * 3 + (db.tier === 5 && state.round >= 5 ? 10 : 0) + (b.occupied ? 1 : 0);
          return sb - sa;
        });
        return { type: 'choose-promote', uid: juniors[0]!.uid };
      }
      case 'impact': {
        const scenario = scenarioFor(state);
        const moves = legalImpactMoves(state, seat, top.source);
        const ranked = moves
          .map((move) => {
            const h = scenario.impactHexes.find((x) => x.id === move.hexId)!;
            const from = scenario.impactHexes.find((x) => x.id === move.fromHexId);
            let vp = impactHexVp(state, h, seat) - (from ? impactHexVp(state, from, seat) : 0);
            // Polluted hexes can still be cleaned up later in the game
            if (h.cleanAt != null && vp < 0 && state.round <= 4) vp = -0.5;
            let score = vp * 6 + h.rewards.length * 3 + (h.choosesGoal ? 5 : 0);
            if (state.round <= 2 && h.rewards.some((r) => r.kind === 'attr')) score += 5;
            if (state.round >= 4) score += vp * 4;
            return { move, score };
          })
          .sort((a, b) => b.score - a.score);
        const best = ranked[0];
        // Where an Impact may be skipped, never walk into a loss
        if (scenario.printed && !scenario.printed.mustPlaceImpact && (!best || best.score < 0)) {
          return { type: 'choose-impact', hexId: null };
        }
        return { type: 'choose-impact', ...best!.move };
      }
      case 'pick-launch': {
        const d1 = state.zones.filter((z) => z.depth === 1);
        return { type: 'choose-launch', zoneId: d1[0]!.zoneId };
      }
      case 'goal-option': {
        const goal = scenarioFor(state).goals.find((g) => g.id === top.goalId)!;
        const ranked = (goal.options ?? [])
          .map((option) => {
            const picked = structuredClone(state);
            picked.mission!.goalChoices[goal.id] = { optionId: option.id, seat };
            const per = activeGoalScoring(picked, goal)?.vpPer ?? 1;
            const vals = state.players.map((_, s) => goalValueForPlayer(picked, s, goal) * per);
            const others = vals.filter((_, s) => s !== seat);
            const team = vals.reduce((n, v) => n + v, 0);
            return {
              id: option.id,
              score: state.mode === 'competitive' ? vals[seat]! - Math.max(0, ...others) : team,
            };
          })
          .sort((x, y) => y.score - x.score);
        return { type: 'choose-goal-option', optionId: ranked[0]!.id };
      }
      case 'dive-keep': {
        const value = (id: string) => {
          const tok = diveTokenById(id);
          return tok.effect.kind === 'impact' || tok.effect.kind === 'anyAttr' || tok.effect.kind === 'lowestAttr'
            ? 10
            : tok.research;
        };
        const best = top.tokenIds.reduce((b, id, i) => (value(id) > value(top.tokenIds[b]!) ? i : b), 0);
        return { type: 'keep-dive', index: best };
      }
      case 'move-zone': {
        const depth = state.zones.find((z) => z.zoneId === top.zoneId)!.depth;
        return { type: 'move-zone', col: legalColsForDepth(state, depth)[0]! };
      }
      case 'discover-draw': {
        const depths = legalDiscoverDepths(state, top.minDepth, top.maxDepth, top.ignoreAbove);
        const best = depths[depths.length - 1] ?? depths[0]!;
        const second = depths.length > 1 ? depths[depths.length - 2]! : best;
        return { type: 'discover-draw', depths: [best, second] };
      }
      case 'discover-place': {
        // Pick zone with richest discovery bonus & valid column
        const ranked = top.drawnIds
          .map((zid) => {
            const d = zoneFor(state, zid);
            const cols = legalColsForZone(state, zid, top.ignoreAbove);
            return { zid, cols, score: d.discoveryBonus.length * 3 + d.depth * 2 + (d.diveCount ?? 0) };
          })
          .filter((x) => x.cols.length > 0)
          .sort((a, b) => b.score - a.score);
        const pick = ranked[0]!;
        return { type: 'discover-place', zoneId: pick.zid, col: pick.cols[0]! };
      }
      case 'reassign': {
        const occ = player.specialists.filter((s) => s.occupied);
        if (occ.length === 0) return { type: 'reassign-done' };
        occ.sort((a, b) => {
          const da = specialistById(a.defId);
          const db = specialistById(b.defId);
          const va = (a.defId === 'team-leader' ? 10 : da.tier * 2) + (a.senior ? 2 : 0);
          const vb = (b.defId === 'team-leader' ? 10 : db.tier * 2) + (b.senior ? 2 : 0);
          return vb - va;
        });
        return { type: 'reassign-pick', uid: occ[0]!.uid };
      }
      case 'dive-resolve': {
        const tok = diveTokenById(top.tokenId);
        if (tok.id === 'dive-impact' || tok.id === 'dive-any-attr' || tok.id === 'dive-lowest-attr') {
          return { type: 'resolve-dive', mode: 'effect' };
        }
        if (tok.id === 'dive-promote' && player.specialists.some((s) => !s.senior)) {
          return { type: 'resolve-dive', mode: 'effect' };
        }
        if (player.research <= 8) {
          return { type: 'resolve-dive', mode: 'research' };
        }
        if (!player.storedDiveToken) {
          return { type: 'resolve-dive', mode: 'store' };
        }
        return { type: 'resolve-dive', mode: 'research' };
      }
      case 'copy-specialist': {
        const others = player.specialists.filter((s) => {
          const d = specialistById(s.defId);
          const acts = s.senior ? d.seniorActions : d.juniorActions;
          return acts.length > 0 && !acts.some((a) => a.copySpecialist);
        });
        return { type: 'choose-copy', uid: (others[0] ?? player.specialists[0]!).uid };
      }
      case 'return-disc': {
        // The shallowest zone, and there the one where the most of its own discs stay
        const own = returnableDiscs(state, seat, top.from).map((d) => {
          const zone = state.zones.find((z) => z.zoneId === d.zoneId)!;
          return { ...d, score: Object.values(zone.discs).filter((o) => o === seat).length * 2 - zone.depth };
        });
        own.sort((a, b) => b.score - a.score);
        return { type: 'return-disc', zoneId: own[0]!.zoneId, siteId: own[0]!.siteId };
      }
      case 'funding': {
        const { attrs, crew } = fundingOptions(state, seat);
        const loss = (attr: (typeof attrs)[number]) => {
          const now = player.attributes[attr];
          return attributeVp(now) - attributeVp(Math.max(0, now - 2));
        };
        const track = [...attrs].sort((a, b) => loss(a) - loss(b))[0]!;
        // Turning somebody back costs nothing at the end, unless this card brings points
        const cheap = crew.filter((sp) => !specialistById(sp.defId).seniorScoreKey && !sp.occupied);
        if (cheap[0] && loss(track) >= 2) return { type: 'demote', uid: cheap[0].uid };
        return { type: 'cut-track', attr: track };
      }
      case 'close-zone':
        return { type: 'close-zone', zoneId: top.options[0]! };
      case 'action-step': {
        const move = pickBestActionStep(state, seat, top.remaining);
        return move ?? { type: 'skip-action-step' };
      }
    }
  }

  // Recruitment Phase
  if (state.phase === 'recruit') {
    const legal = availableSpecialistsForPlayer(state, seat);
    const ranked = legal
      .map((defId) => {
        const d = specialistById(defId);
        let score = d.tier * 5 + d.juniorActions.length * 3 + d.juniorRewards.length * 2;
        if (d.juniorRewards.some((r) => r.kind === 'attr' && r.attr === 'ingenuity') && state.round <= 3) score += 5;
        if (d.juniorRewards.some((r) => r.kind === 'impact')) score += 4;
        return { defId, score };
      })
      .sort((a, b) => b.score - a.score);
    return { type: 'recruit', defId: ranked[0]!.defId };
  }

  // Activation Phase
  if (state.phase === 'activation') {
    if (state.turnActivated) return { type: 'end-turn' };
    if (player.storedDiveToken) {
      const tok = diveTokenById(player.storedDiveToken);
      const wantsEffect =
        tok.id === 'dive-impact' ||
        tok.id === 'dive-any-attr' ||
        tok.id === 'dive-lowest-attr' ||
        (tok.id === 'dive-promote' && player.specialists.some((s) => !s.senior));
      if (wantsEffect) {
        return { type: 'use-stored-dive', mode: 'effect' };
      }
      if (player.research < 4) {
        return { type: 'use-stored-dive', mode: 'research' };
      }
    }
    if (player.stagingDiscs >= 1) {
      // Evaluate both ready Specialists and unused Published Journal action slots
      const activationCandidates: { action: GameAction; score: number }[] = [];

      const ready = player.specialists.filter((s) => !s.occupied);
      for (const sp of ready) {
        const def = specialistById(sp.defId);
        const acts = sp.senior ? def.seniorActions : def.juniorActions;
        if (acts.length === 0) continue;
        const hasMove =
          acts.some((a) => a.copySpecialist) || pickBestActionStep(state, seat, acts) !== null;
        if (!hasMove) continue;
        // Save flexible Team Leader until later when a specialized card can act
        const score = (sp.defId === 'team-leader' ? 2 : 6 + def.tier) + acts.length * 2;
        activationCandidates.push({
          action: { type: 'activate-specialist', uid: sp.uid },
          score,
        });
      }

      for (const owned of player.journals) {
        const jDef = journalById(owned.defId);
        const slots = jDef.actionSlots ?? [];
        slots.forEach((slot, slotIndex) => {
          if (owned.usedSlots[slotIndex]) return;
          const canUse =
            (slot.promoteOnly && player.specialists.some((s) => !s.senior)) ||
            Boolean(slot.sonarDiscover) ||
            pickBestActionStep(state, seat, [slot]) !== null;
          if (!canUse) return;
          activationCandidates.push({
            action: { type: 'activate-journal', journalId: owned.defId, slotIndex },
            score: 8 + (slot.promoteOnly || slot.sonarDiscover ? 4 : 0),
          });
        });
      }

      activationCandidates.sort((a, b) => b.score - a.score);
      if (activationCandidates.length > 0) {
        return activationCandidates[0]!.action;
      }
    }
    return { type: state.tokenUsed ? 'end-turn' : 'pass' };
  }

  return { type: 'pass' };
}

function pickBestActionStep(
  state: EndeavorState,
  seat: number,
  remaining: ActionChoice[]
): GameAction | null {
  const player = state.players[seat]!;
  const readyAfterThis = player.specialists.filter((s) => !s.occupied).length;
  const candidates: { action: GameAction; score: number }[] = [];

  remaining.forEach((choice, stepIndex) => {
    if (choice.orPromote && player.specialists.some((s) => !s.senior)) {
      candidates.push({ action: { type: 'do-promote', stepIndex }, score: 16 });
    }

    // 1. Conserve
    if (choice.options.includes('conserve')) {
      for (const z of state.zones) {
        if (player.stagingDiscs < conserveDiscCost(state, seat, z)) continue;
        const def = zoneFor(state, z.zoneId);
        for (const site of def.conserveSites) {
          if (z.discs[site.id] !== undefined) continue;
          if (!canReachSite(state, player, z, site.id, choice, 'conserve')) continue;
          const cost = Math.max(0, site.cost - (choice.discount ?? 0));
          if (player.research < cost) continue;
          const impactBonus = site.rewards.filter((r) => r.kind === 'impact').length * 6;
          candidates.push({
            action: { type: 'do-conserve', zoneId: z.zoneId, siteId: site.id, stepIndex },
            score: 17 + impactBonus + site.rewards.length * 3 + z.depth,
          });
        }
      }
    }

    // 2. Journal
    if (choice.options.includes('journal') && player.stagingDiscs >= 1) {
      for (const z of state.zones) {
        const def = zoneFor(state, z.zoneId);
        for (const site of def.journalSites) {
          if (z.discs[site.id] !== undefined) continue;
          if (!canReachSite(state, player, z, site.id, choice, 'journal')) continue;
          for (const jId of state.journalDisplay) {
            const jDef = journalById(jId);
            if (!jDef.fields.includes(site.field) || player.research < jDef.cost) continue;
            candidates.push({
              action: { type: 'do-journal', zoneId: z.zoneId, siteId: site.id, journalId: jId, stepIndex },
              score: 18 + jDef.vp * 3 + jDef.youRewards.length * 3,
            });
          }
        }
      }
    }

    // 3. Sonar
    if (choice.options.includes('sonar') && player.stagingDiscs >= 1) {
      for (const z of state.zones) {
        if (!canReachSite(state, player, z, undefined, choice, 'sonar')) continue;
        const def = zoneFor(state, z.zoneId);
        for (const tr of def.sonarTracks) {
          const sp = tr.spaces.find((s) => z.discs[s.id] === undefined);
          if (!sp) continue;
          candidates.push({
            action: { type: 'do-sonar', zoneId: z.zoneId, trackId: tr.id, stepIndex },
            score: 15 + (sp.discover ? 5 : 2) + z.depth,
          });
        }
      }
    }

    // 4. Dive
    if (choice.options.includes('dive')) {
      for (const z of state.zones) {
        for (const site of openDiveSites(state, z)) {
          if (!canReachSite(state, player, z, site.id, choice, 'dive')) continue;
          candidates.push({
            action: { type: 'do-dive', zoneId: z.zoneId, stepIndex, ...(site.id ? { siteId: site.id } : {}) },
            score: 14 + (player.research < 4 ? 6 : 0) + site.bonus.length * 4,
          });
        }
      }
    }

    // 5. Travel — value arrival impact/attr & deeper unexplored sites, but avoid bouncing
    // back to shallow zones when no remaining follow-up activations exist this round
    if (choice.options.includes('travel')) {
      for (const v of player.vessels) {
        const curZone = state.zones.find((x) => x.zoneId === v.zoneId);
        const curDepth = curZone?.depth ?? 1;
        const targets = reachableZonesForVessel(state, player, v.id, choice.techBonus ?? 0, choice);
        for (const tid of targets) {
          const z = state.zones.find((x) => x.zoneId === tid)!;
          const def = zoneFor(state, tid);
          const alreadyFriendly = player.vessels.some((ov) => ov.id !== v.id && ov.zoneId === tid);
          const openSites =
            def.sonarTracks.filter((t) => t.spaces.some((s) => z.discs[s.id] === undefined)).length +
            def.conserveSites.filter((c) => z.discs[c.id] === undefined).length +
            def.journalSites.filter((j) => z.discs[j.id] === undefined).length +
            (z.diveTokens.length > 0 ? 1 : 0);
          const arrivalValue = def.arrivalBonus.reduce((acc, r) => {
            if (r.kind === 'impact') return acc + 7;
            if (r.kind === 'attr' || r.kind === 'anyAttr') return acc + 4;
            if (r.kind === 'promote') return acc + 6;
            if (r.kind === 'disc') return acc + (player.stagingDiscs <= 1 ? 3 : 1);
            return acc + 2;
          }, 0);
          const followUpWeight = readyAfterThis > 0 || remaining.length > 1 ? 1.5 : 0.4;
          const depthBonus = z.depth > curDepth ? (z.depth - curDepth) * 3 : z.depth === 1 && curDepth === 1 ? -1 : 0;
          const score =
            4 +
            openSites * followUpWeight +
            arrivalValue +
            depthBonus -
            (alreadyFriendly ? 5 : 0);
          candidates.push({
            action: { type: 'do-travel', vesselId: v.id, targetZoneId: tid, stepIndex },
            score,
          });
        }
      }
    }
  });

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0]!.action;
}

export function takeAiStep(state: EndeavorState): EndeavorState {
  const action = chooseAiAction(state);
  return applyAction(state, action);
}
