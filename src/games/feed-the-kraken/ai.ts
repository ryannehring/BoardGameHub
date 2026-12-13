import { createSeededRng } from '../../hub/random';
import { getMapNode, getMutinyThreshold } from './data';
import {
  appointEmergencyNavigator,
  appointNavigationTeam,
  captainPickNavCard,
  confirmRoleBriefing,
  decideTelescopeCard,
  eliminateMutinyTieContender,
  getActiveActors,
  getAlivePlayers,
  getCultLeader,
  getEligibleConversionTargets,
  getEligibleOfficers,
  getLegalFloggingChoices,
  getPlayer,
  lieutenantPickNavCard,
  navigatorJumpOverboard,
  navigatorPlayNavCard,
  resolveCabinSearch,
  resolveFeedTheKraken,
  resolveFloggingReveal,
  resolveMermaidTarget,
  resolveOffWithTongue,
  resolveRitualConversion,
  resolveRitualCultSearch,
  resolveRitualGunsStash,
  selectFloggingTarget,
  selectTelescopeTarget,
  submitMutinyBid,
} from './engine';
import type { Faction, FeedTheKrakenState, NavColor, NavigationCard, PlayerState } from './types';

function desiredColorFor(faction: Faction): NavColor {
  if (faction === 'sailor') return 'blue';
  if (faction === 'pirate') return 'red';
  return 'yellow';
}

function colorAlignmentScore(faction: Faction, color: NavColor, state: FeedTheKrakenState): number {
  const node = getMapNode(state.journey, state.shipNodeId);
  const destId = node.edges[color];
  if (destId) {
    const dest = getMapNode(state.journey, destId);
    if (dest.harborWinner === faction) return 100;
    if (dest.harborWinner && dest.harborWinner !== faction) return -100;
    // Cult Leader LOVES Feed the Kraken spaces!
    if (faction === 'cult' && dest.action === 'feed_the_kraken' && !state.consumedActionNodes.includes(dest.id)) {
      return 35;
    }
  }
  const desired = desiredColorFor(faction);
  if (color === desired) return 20;
  // Sailors prefer avoiding red slightly more than yellow early, Pirates prefer avoiding blue
  if (faction === 'sailor') return color === 'yellow' ? -4 : -14;
  if (faction === 'pirate') return color === 'yellow' ? -6 : -14;
  return color === 'blue' ? -8 : -8;
}

/** Estimate how much `observer` trusts `target` (higher = more aligned with observer's faction). */
function trustScore(state: FeedTheKrakenState, observer: PlayerState, target: PlayerState): number {
  if (observer.id === target.id) return 50;
  let score = 0;

  // Pirates know fellow Pirates!
  if (observer.role === 'pirate' && target.role === 'pirate') return 45;
  if (observer.role === 'pirate' && target.role !== 'pirate') score -= 10;

  // Cult Leader knows converted Cultists; Cultists know Cult Leader!
  if (observer.role === 'cult_leader' && target.faction === 'cult') return 45;
  if (observer.role === 'cultist' && target.initialRole === 'cult_leader') return 45;

  // Check private intel (Cabin Search / Cult Search)
  const intel = state.privateIntel[observer.id] ?? [];
  for (const entry of intel) {
    if (entry.targetPlayerId === target.id && entry.revealedFaction) {
      return entry.revealedFaction === observer.faction ? 40 : -40;
    }
  }

  // Public Flogging clue
  if (target.floggedNotFaction) {
    if (target.floggedNotFaction === observer.faction) score -= 28;
    else score += 8;
  }

  // History of played navigation cards when target was Captain or Navigator
  const wanted = desiredColorFor(observer.faction);
  for (const h of state.playedNavHistory) {
    if (h.navigatorId === target.id) {
      score += h.card.color === wanted ? 10 : -11;
    }
    if (h.captainId === target.id) {
      score += h.card.color === wanted ? 5 : -6;
    }
  }

  return score;
}

function chooseBestNavCard(
  state: FeedTheKrakenState,
  actor: PlayerState,
  cards: NavigationCard[]
): NavigationCard {
  let best = cards[0];
  let bestScore = -Infinity;
  for (const card of cards) {
    let sc = colorAlignmentScore(actor.faction, card.color, state);
    // Bonus for helpful card effects
    if (card.effect === 'cult_uprising' && actor.faction === 'cult') sc += 12;
    if (card.effect === 'armed' && actor.id === state.navigatorId) sc += 3;
    if (card.effect === 'disarmed' && actor.id === state.navigatorId) sc -= 3;
    if (sc > bestScore) {
      bestScore = sc;
      best = card;
    }
  }
  return best;
}

/**
 * Execute ONE AI decision step for the first eligible AI actor in the current phase.
 * Returns null if no AI currently needs to act.
 */
export function runSingleAiStep(
  state: FeedTheKrakenState
): { nextState: FeedTheKrakenState; summary: string; actorName: string } | null {
  if (state.phase === 'game_over') return null;

  const actors = getActiveActors(state);
  const aiActor = actors
    .map((id) => getPlayer(state, id))
    .find((p): p is PlayerState => Boolean(p && p.isAi));
  if (!aiActor) return null;

  const rng = createSeededRng((state.seed ^ Math.imul(state.round * 31 + state.nextId * 17 + aiActor.seatIndex, 0x9e3779b1)) >>> 0);

  switch (state.phase) {
    case 'role_briefing': {
      return {
        nextState: confirmRoleBriefing(state, aiActor.id),
        actorName: aiActor.name,
        summary: `${aiActor.name} checked their Sea Bag.`,
      };
    }

    case 'appoint_team': {
      const eligible = getEligibleOfficers(state, false);
      if (eligible.length < 2) {
        const next = appointNavigationTeam(state, null, eligible[0]?.id ?? aiActor.id);
        return { nextState: next, actorName: aiActor.name, summary: `${aiActor.name} sets course.` };
      }
      const ranked = eligible
        .slice()
        .sort(
          (a, b) =>
            trustScore(state, aiActor, b) -
            trustScore(state, aiActor, a) +
            (rng.next() - 0.5) * 6
        );
      const navigator = ranked[0];
      const lieutenant = ranked[1];
      const next = appointNavigationTeam(state, lieutenant.id, navigator.id);
      return {
        nextState: next,
        actorName: aiActor.name,
        summary: `Captain ${aiActor.name} appointed ${lieutenant.name} (Lt) & ${navigator.name} (Nav).`,
      };
    }

    case 'mutiny': {
      const cap = getPlayer(state, state.captainId);
      const nav = getPlayer(state, state.navigatorId);
      const lt = getPlayer(state, state.lieutenantId);
      const teamTrust =
        (cap ? trustScore(state, aiActor, cap) : 0) * 0.4 +
        (lt ? trustScore(state, aiActor, lt) : 0) * 0.25 +
        (nav ? trustScore(state, aiActor, nav) : 0) * 0.35;

      // Check danger of ship being 1 step away from an enemy harbor
      const node = getMapNode(state.journey, state.shipNodeId);
      const nearEnemyWin = (['red', 'yellow', 'blue'] as NavColor[]).some((c) => {
        const d = node.edges[c];
        if (!d) return false;
        const w = getMapNode(state.journey, d).harborWinner;
        return Boolean(w && w !== aiActor.faction);
      });

      const threshold = getMutinyThreshold(state.players.length);
      let bid = 0;
      if (aiActor.guns > 0) {
        if (nearEnemyWin && teamTrust < 15) {
          bid = Math.min(aiActor.guns, Math.max(1, Math.ceil(threshold / 2)));
        } else if (teamTrust < -12) {
          bid = Math.min(aiActor.guns, rng.next() < 0.65 ? 1 : 2);
        } else if (teamTrust < 0 && state.round >= 2 && rng.next() < 0.28) {
          bid = 1;
        }
      }
      // If AI is silenced, still help mutiny against enemies if urgent, otherwise conserve
      if (aiActor.silenced && !nearEnemyWin && bid > 1) bid = 1;

      const next = submitMutinyBid(state, aiActor.id, bid);
      return {
        nextState: next,
        actorName: aiActor.name,
        summary: `${aiActor.name} locked in their secret Mutiny fist.`,
      };
    }

    case 'mutiny_tiebreak': {
      const contenders = state.mutinyTiedIds
        .map((id) => getPlayer(state, id))
        .filter((p): p is PlayerState => Boolean(p));
      // Eliminate the contender the outgoing Captain trusts LEAST
      contenders.sort((a, b) => trustScore(state, aiActor, a) - trustScore(state, aiActor, b));
      const drop = contenders[0];
      const next = eliminateMutinyTieContender(state, drop.id);
      return {
        nextState: next,
        actorName: aiActor.name,
        summary: `${aiActor.name} eliminated ${drop.name} from the Mutiny tie-break.`,
      };
    }

    case 'nav_captain': {
      const cards = state.pendingNav?.captainDraw ?? [];
      if (cards.length === 0) return null;
      const pick = chooseBestNavCard(state, aiActor, cards);
      const next = captainPickNavCard(state, pick.id);
      return {
        nextState: next,
        actorName: aiActor.name,
        summary: `Captain ${aiActor.name} sealed a secret course in the Logbook.`,
      };
    }

    case 'nav_lieutenant': {
      const cards = state.pendingNav?.lieutenantDraw ?? [];
      if (cards.length === 0) return null;
      const pick = chooseBestNavCard(state, aiActor, cards);
      const next = lieutenantPickNavCard(state, pick.id);
      return {
        nextState: next,
        actorName: aiActor.name,
        summary: `Lieutenant ${aiActor.name} sealed a secret course in the Logbook.`,
      };
    }

    case 'nav_navigator': {
      const options = state.pendingNav?.navigatorOptions ?? [];
      if (options.length === 0) return null;
      const node = getMapNode(state.journey, state.shipNodeId);
      const allCauseEnemyWin = options.every((c) => {
        const d = node.edges[c.color];
        if (!d) return false;
        const w = getMapNode(state.journey, d).harborWinner;
        return Boolean(w && w !== aiActor.faction);
      });
      // Jump overboard if every available card hands immediate victory to an enemy faction (and > 3 alive)
      if (allCauseEnemyWin && getAlivePlayers(state).length > 3) {
        const next = navigatorJumpOverboard(state);
        return {
          nextState: next,
          actorName: aiActor.name,
          summary: `${aiActor.name} jumped overboard to stop an enemy victory!`,
        };
      }
      const pick = chooseBestNavCard(state, aiActor, options);
      const next = navigatorPlayNavCard(state, pick.id);
      return {
        nextState: next,
        actorName: aiActor.name,
        summary: `Navigator ${aiActor.name} played ${pick.title}.`,
      };
    }

    case 'emergency_navigator': {
      const candidates = getAlivePlayers(state).filter(
        (p) => p.id !== state.captainId && p.id !== state.lieutenantId
      );
      candidates.sort((a, b) => trustScore(state, aiActor, b) - trustScore(state, aiActor, a));
      const pick = candidates[0];
      if (!pick) return null;
      const next = appointEmergencyNavigator(state, pick.id);
      return {
        nextState: next,
        actorName: aiActor.name,
        summary: `Captain ${aiActor.name} appointed ${pick.name} as Emergency Navigator.`,
      };
    }

    case 'map_cabin_search': {
      const others = getAlivePlayers(state).filter((p) => p.id !== aiActor.id);
      // Prefer searching someone we don't know yet
      others.sort((a, b) => {
        const aKnown = Math.abs(trustScore(state, aiActor, a));
        const bKnown = Math.abs(trustScore(state, aiActor, b));
        return aKnown - bKnown;
      });
      const pick = others[0];
      if (!pick) return null;
      const next = resolveCabinSearch(state, pick.id);
      return {
        nextState: next,
        actorName: aiActor.name,
        summary: `Captain ${aiActor.name} searched ${pick.name}’s cabin.`,
      };
    }

    case 'map_flogging_target': {
      const others = getAlivePlayers(state).filter((p) => p.id !== aiActor.id);
      // Flog the most suspicious/unverified player
      others.sort((a, b) => {
        const aScore = (a.floggedNotFaction ? 15 : 0) + trustScore(state, aiActor, a);
        const bScore = (b.floggedNotFaction ? 15 : 0) + trustScore(state, aiActor, b);
        return aScore - bScore;
      });
      const pick = others[0];
      if (!pick) return null;
      const next = selectFloggingTarget(state, pick.id);
      return {
        nextState: next,
        actorName: aiActor.name,
        summary: `Captain ${aiActor.name} ordered ${pick.name} to be flogged.`,
      };
    }

    case 'map_flogging_reveal': {
      const choices = getLegalFloggingChoices(aiActor);
      // Prefer revealing "Not Cult" if Pirate/Sailor, or "Not Pirate" if Cultist to blend in
      let pick = choices[0];
      if (aiActor.faction === 'cult' && choices.includes('pirate')) pick = 'pirate';
      else if (aiActor.faction === 'pirate' && choices.includes('cult')) pick = 'cult';
      else if (aiActor.faction === 'sailor' && choices.includes('pirate')) pick = 'pirate';
      const next = resolveFloggingReveal(state, pick);
      return {
        nextState: next,
        actorName: aiActor.name,
        summary: `${aiActor.name} publicly proved they are not a ${pick}.`,
      };
    }

    case 'map_tongue': {
      const unsilenced = getAlivePlayers(state).filter((p) => p.id !== aiActor.id && !p.silenced);
      unsilenced.sort((a, b) => trustScore(state, aiActor, a) - trustScore(state, aiActor, b));
      const pick = unsilenced[0];
      if (!pick) return null;
      const next = resolveOffWithTongue(state, pick.id);
      return {
        nextState: next,
        actorName: aiActor.name,
        summary: `Captain ${aiActor.name} silenced ${pick.name}!`,
      };
    }

    case 'map_feed_kraken': {
      const alive = getAlivePlayers(state);
      // If Captain IS the Cult Leader, sacrifice SELF for instant Cult Victory!!
      if (aiActor.initialRole === 'cult_leader') {
        const next = resolveFeedTheKraken(state, aiActor.id);
        return {
          nextState: next,
          actorName: aiActor.name,
          summary: `${aiActor.name} leaped into the Kraken’s Maw as Cult Leader!`,
        };
      }
      // If Captain is a converted Cultist, sacrifice the Cult Leader for instant Cult Victory!!
      const leader = getCultLeader(state);
      if (aiActor.faction === 'cult' && leader && !leader.overboard) {
        const next = resolveFeedTheKraken(state, leader.id);
        return {
          nextState: next,
          actorName: aiActor.name,
          summary: `${aiActor.name} sacrificed ${leader.name} to the Kraken!`,
        };
      }
      // Otherwise sacrifice someone suspected of being an enemy (avoid suspected Cult Leader if possible — prefer known Pirate/Sailor enemy or high-gun threat)
      const others = alive.filter((p) => p.id !== aiActor.id);
      others.sort((a, b) => {
        const aSafeNotCult = a.floggedNotFaction === 'cult' ? -18 : 0;
        const bSafeNotCult = b.floggedNotFaction === 'cult' ? -18 : 0;
        return (
          trustScore(state, aiActor, a) + aSafeNotCult - (trustScore(state, aiActor, b) + bSafeNotCult)
        );
      });
      const pick = others[0] ?? alive[0];
      const next = resolveFeedTheKraken(state, pick.id);
      return {
        nextState: next,
        actorName: aiActor.name,
        summary: `Captain ${aiActor.name} fed ${pick.name} to the Kraken!`,
      };
    }

    case 'nav_mermaid_target': {
      const others = getAlivePlayers(state).filter((p) => p.id !== aiActor.id);
      others.sort((a, b) => trustScore(state, aiActor, b) - trustScore(state, aiActor, a));
      const pick = others[0];
      if (!pick) return null;
      const next = resolveMermaidTarget(state, pick.id);
      return {
        nextState: next,
        actorName: aiActor.name,
        summary: `Captain ${aiActor.name} granted Mermaid sight to ${pick.name}.`,
      };
    }

    case 'nav_telescope_target': {
      const others = getAlivePlayers(state).filter((p) => p.id !== aiActor.id);
      others.sort((a, b) => trustScore(state, aiActor, b) - trustScore(state, aiActor, a));
      const pick = others[0];
      if (!pick) return null;
      const next = selectTelescopeTarget(state, pick.id);
      return {
        nextState: next,
        actorName: aiActor.name,
        summary: `Captain ${aiActor.name} handed the Telescope to ${pick.name}.`,
      };
    }

    case 'nav_telescope_decide': {
      const card = state.telescopeCard;
      const keep = card ? colorAlignmentScore(aiActor.faction, card.color, state) >= 0 : true;
      const next = decideTelescopeCard(state, keep);
      return {
        nextState: next,
        actorName: aiActor.name,
        summary: `${aiActor.name} used the Telescope and ${keep ? 'kept' : 'discarded'} the top card.`,
      };
    }

    case 'ritual_conversion': {
      const targets = getEligibleConversionTargets(state);
      // Prefer converting an active, non-silenced, high-gun crewmate!
      targets.sort((a, b) => (b.guns - (b.silenced ? 2 : 0)) - (a.guns - (a.silenced ? 2 : 0)));
      const pick = targets[0];
      if (!pick) return null;
      const next = resolveRitualConversion(state, pick.id);
      return {
        nextState: next,
        actorName: 'Cult Leader',
        summary: 'The Cult Leader completed a dark Conversion Ritual.',
      };
    }

    case 'ritual_guns_stash': {
      const alive = getAlivePlayers(state);
      const cultists = alive.filter((p) => p.faction === 'cult');
      const dist: Record<string, number> = {};
      for (let i = 0; i < 3; i++) {
        const recipient = cultists[i % cultists.length] ?? alive[0];
        dist[recipient.id] = (dist[recipient.id] ?? 0) + 1;
      }
      const next = resolveRitualGunsStash(state, dist);
      return {
        nextState: next,
        actorName: 'Cult Leader',
        summary: 'The Cult Leader secretly distributed 3 hidden Guns.',
      };
    }

    case 'ritual_cult_search': {
      const next = resolveRitualCultSearch(state);
      return {
        nextState: next,
        actorName: 'Cult Leader',
        summary: 'The Cult Leader completed a Cult Cabin Search.',
      };
    }

    default:
      return null;
  }
}
