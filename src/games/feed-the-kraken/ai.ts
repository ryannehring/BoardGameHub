import { createSeededRng } from '../../hub/random';
import { buildNavigationDeck, crewOf, getMapNode, getMutinyThreshold } from './data';
import {
  appointEmergencyNavigator,
  appointNavigationTeam,
  captainPickNavCard,
  confirmRoleBriefing,
  decideTelescopeCard,
  eliminateMutinyTieContender,
  endsFrom,
  getActiveActors,
  getAlivePlayers,
  getCultLeader,
  getEligibleConversionTargets,
  getEligibleOfficers,
  getPlayer,
  lieutenantPickNavCard,
  navigatorJumpOverboard,
  navigatorPlayNavCard,
  putTeamCardAway,
  resolveCabinSearch,
  resolveFeedTheKraken,
  resolveMermaidTarget,
  resolveOffWithTongue,
  resolveRitualConversion,
  resolveRitualCultSearch,
  resolveRitualGunsStash,
  ritualRound,
  selectFloggingTarget,
  selectTelescopeTarget,
  submitMutinyBid,
  turnFloggingCard,
} from './engine';
import type { Faction, FeedTheKrakenState, JourneyType, NavColor, NavigationCard, PlayerState } from './types';

/*
 * How the computer players think. They only use what somebody in their seat would know: the cards on the
 * table, what came out at the mast, and their own secrets.
 */

type PerTeam = Record<Faction, number>;

const TEAMS = ['sailor', 'pirate', 'cult'] as const;
const COLORS = ['red', 'yellow', 'blue'] as const;
const FAVORITE: Record<Faction, NavColor> = { sailor: 'blue', pirate: 'red', cult: 'yellow' };

// ---- The chart ----

const known = new Map<string, PerTeam>();

/** How likely each team gets home from a space if only the deck decides. It has far more red cards than blue ones. */
function chances(journey: JourneyType, nodeId: string): PerTeam {
  const seen = known.get(nodeId);
  if (seen) return seen;
  const { harborWinner, edges } = getMapNode(journey, nodeId);
  const out: PerTeam = { sailor: 0, pirate: 0, cult: 0 };
  if (harborWinner) out[harborWinner] = 1;
  else {
    const deck = buildNavigationDeck(journey);
    for (const color of COLORS) {
      const next = chances(journey, edges[color]!);
      const share = deck.filter((c) => c.color === color).length / deck.length;
      for (const t of TEAMS) out[t] += share * next[t];
    }
  }
  known.set(nodeId, out);
  return out;
}

/** What a color does for this player's team, in percent. */
function worth(state: FeedTheKrakenState, me: PlayerState, color: NavColor): number {
  const to = getMapNode(state.journey, getMapNode(state.journey, state.shipNodeId).edges[color] ?? state.shipNodeId);
  const next = chances(state.journey, to.id);
  const cult = me.faction === 'cult';
  let score = next[me.faction] * 100 + (color === FAVORITE[me.faction] ? 3 : 0);
  // A lost sailor would still rather land with the pirates than with the Kraken.
  if (!cult) score += (1 - next.cult) * 8;
  // Yellow cards wake the cult.
  if (color === 'yellow') score += cult ? 6 : -4;
  if (to.action === 'feed_the_kraken' && !state.consumedActionNodes.includes(to.id)) {
    const [captain, leader] = [getPlayer(state, state.captainId), getCultLeader(state)];
    if (!cult) score -= me.id === state.captainId ? 0 : 6;
    else if (leader && !leader.overboard && leader.id !== state.captainId) score += captain?.faction === 'cult' && (me === captain || me === leader) ? 100 : 10;
  }
  return score;
}

/** Every one of these cards loses the game now or for good, and there still is something to lose. */
function onlyBadCards(state: FeedTheKrakenState, me: PlayerState, cards: readonly NavigationCard[]): boolean {
  const { edges } = getMapNode(state.journey, state.shipNodeId);
  return chances(state.journey, state.shipNodeId)[me.faction] > 0 && cards.every((c) => edges[c.color] && chances(state.journey, edges[c.color]!)[me.faction] === 0);
}

function bestCard(state: FeedTheKrakenState, me: PlayerState, cards: readonly NavigationCard[]): NavigationCard {
  const steers = me.id === state.navigatorId;
  const score = (c: NavigationCard) => worth(state, me, c.color) + (steers && c.effect === 'armed' ? 2 : steers && c.effect === 'disarmed' ? -2 : 0);
  return cards.reduce((best, c) => (score(c) > score(best) ? c : best));
}

// ---- The others ----

/** How often each team plays a color, and so what a color says about whoever steered. */
const HABITS: Record<Faction, Record<NavColor, number>> = {
  sailor: { red: 0.24, yellow: 0.19, blue: 0.57 },
  pirate: { red: 0.84, yellow: 0.1, blue: 0.06 },
  cult: { red: 0.25, yellow: 0.42, blue: 0.33 },
};

const sure = (team: Faction): PerTeam => ({ sailor: 0, pirate: 0, cult: 0, [team]: 1 });

/** Which team somebody started in, as far as this player can tell. */
function firstTeam(state: FeedTheKrakenState, me: PlayerState, other: PlayerState): PerTeam {
  if (other.id === me.id) return sure(me.faction);
  if (me.faction === 'cult' && other.initialRole === 'cult_leader') return sure('cult');
  if (me.initialRole === 'cult_leader' && other.faction === 'cult') return sure('cult');
  const seen = state.privateIntel[me.id]?.find((x) => x.kind === 'cabin_search' && x.targetPlayerId === other.id)?.revealedFaction;
  if (seen) return sure(seen);
  if (me.initialRole === 'pirate' && other.initialRole === 'pirate') return sure('pirate');
  const odds: PerTeam = crewOf(state.players.length);
  if (me.initialRole === 'pirate') odds.pirate = 0; // They know all of theirs.
  else if (me.faction === 'cult') odds.cult = 0;
  else odds.sailor -= 1;
  for (const { card, captainId, lieutenantId, navigatorId } of state.playedNavHistory) {
    const say = navigatorId === other.id ? 1 : captainId === other.id || lieutenantId === other.id ? 0.8 : 0;
    if (say) for (const t of TEAMS) odds[t] *= HABITS[t][card.color] ** say;
  }
  if (other.floggedNotFaction) odds[other.floggedNotFaction] = 0;
  const all = odds.sailor + odds.pirate + odds.cult;
  return all > 0 ? { sailor: odds.sailor / all, pirate: odds.pirate / all, cult: odds.cult / all } : { sailor: 1 / 3, pirate: 1 / 3, cult: 1 / 3 };
}

/** The same for now: the cult may have recruited them in the meantime. */
function teamNow(state: FeedTheKrakenState, me: PlayerState, other: PlayerState): PerTeam {
  const first = firstTeam(state, me, other);
  if (other.id === me.id || other.immuneToConversion || me.initialRole === 'cult_leader') return first;
  const recruits = state.players.filter((p) => p.role !== p.initialRole).length;
  const turned = Math.min(0.5, recruits / Math.max(1, state.players.filter((p) => !p.immuneToConversion).length));
  return { sailor: first.sailor * (1 - turned), pirate: first.pirate * (1 - turned), cult: first.cult + (1 - first.cult) * turned };
}

/** How good it is for this player's team if somebody else has the say over the next card: 0 is the worst, 1 the best. */
function goodHands(state: FeedTheKrakenState, me: PlayerState, other: PlayerState): number {
  const teams = teamNow(state, me, other);
  const by = TEAMS.map((t) => worth(state, me, FAVORITE[t]));
  const low = Math.min(...by);
  return TEAMS.reduce((sum, t, i) => sum + teams[t] * (by[i] - low), 0) / Math.max(1, Math.max(...by) - low);
}

/** How little this player knows about somebody. Whoever is safe from the cult already is less interesting. */
const doubt = (state: FeedTheKrakenState, me: PlayerState, other: PlayerState): number =>
  1 - Math.max(...Object.values(teamNow(state, me, other))) - (other.immuneToConversion === (me.faction !== 'cult') ? 0.3 : 0);

/** How much this player would like to be rid of them, without giving the cult what it wants. */
function goodRiddance(state: FeedTheKrakenState, me: PlayerState, other: PlayerState): number {
  if (me.faction === 'cult') return other.faction === 'cult' && me.initialRole === 'cult_leader' ? -10 : other.guns;
  return -2.5 * firstTeam(state, me, other).cult - teamNow(state, me, other)[me.faction];
}

const change = (state: FeedTheKrakenState, id: string, patch: Partial<PlayerState>): FeedTheKrakenState => ({
  ...state, players: state.players.map((p) => (p.id === id ? { ...p, ...patch } : p)),
});

/** Somebody has left, and the others wait for them. The computer plays for them until they are back. */
export function standIn(state: FeedTheKrakenState, id: string): FeedTheKrakenState {
  const p = getPlayer(state, id);
  return p && !p.isAi && state.phase !== 'game_over' ? change(state, id, { isAi: true, sub: true }) : state;
}

/** They are back, and play for themselves again. */
export const takeBack = (state: FeedTheKrakenState, id: string): FeedTheKrakenState =>
  getPlayer(state, id)?.sub ? change(state, id, { isAi: false, sub: undefined }) : state;

/** How many guns this player risks to get another captain. */
function gunsAgainst(state: FeedTheKrakenState, me: PlayerState, luck: number, temper: number): number {
  if (me.guns === 0) return 0;
  const hands = (id: string | null) => goodHands(state, me, getPlayer(state, id) ?? me);
  const crew = 0.35 * hands(state.captainId) + 0.25 * hands(state.lieutenantId) + 0.4 * hands(state.navigatorId);
  const others = getAlivePlayers(state).filter((p) => p.id !== me.id);
  const usual = others.reduce((sum, p) => sum + goodHands(state, me, p), 0) / others.length;
  // One new captain per round is enough, unless this crew is really dangerous.
  const again = state.votes?.some((v) => v.round === state.round && v.won) ? 0.3 : 0;
  const danger = usual - crew - again + luck * 0.06;
  // The longer somebody has been captain, the less it takes.
  const captains = [...state.playedNavHistory].reverse().map((h) => h.captainId);
  const inARow = captains.findIndex((id) => id !== state.captainId);
  const terms = inARow < 0 ? captains.length : inARow;
  // Pirates and the cult know more than they should. Too many guns would give them away, above all in a big crew.
  const big = getMutinyThreshold(state.players.length) - 3;
  const calm = (me.faction === 'sailor' ? 0.04 - big * 0.02 : 0.2 + big * 0.05) - terms * 0.05;
  const lastCall = Object.values(endsFrom(state)).some((f) => f !== me.faction);
  if (danger <= calm - (lastCall ? 0.05 : 0)) return 0;
  // Some go all in, others only join. If everybody did the same, half the crew would tie for captain.
  const bold = temper + (danger > calm + 0.14 ? 0.5 : 0) + (lastCall ? 0.5 : 0);
  return Math.min(me.guns, bold > 1.2 ? 3 : bold > 0.55 ? 2 : 1);
}

/** Somebody has left in the middle of a ritual. The computer chooses if that was the leader, and nobody can tell: it goes on either way. */
export function hurryRitual(state: FeedTheKrakenState): FeedTheKrakenState {
  const round = ritualRound(state);
  if (round === null) return state;
  const leader = state.phase.startsWith('ritual_') ? getActiveActors(state)[0] : undefined;
  return { ...((leader && runSingleAiStep(state, leader)?.nextState) || state), hurried: round };
}

/**
 * One decision for the first computer player who has to act, or for `standInFor`: a secret choice that
 * nobody may know who was asked for. Null if nobody it plays for has to act.
 */
export function runSingleAiStep(state: FeedTheKrakenState, standInFor?: string): { nextState: FeedTheKrakenState } | null {
  if (state.phase === 'game_over') return null;
  const me = getActiveActors(state)
    .map((id) => getPlayer(state, id))
    .find((p) => Boolean(p && (standInFor ? p.id === standInFor : p.isAi)));
  if (!me) return null;
  const rng = createSeededRng((state.seed ^ Math.imul(state.round * 31 + state.nextId * 17 + me.seatIndex, 0x9e3779b1)) >>> 0);
  /** Between -1 and 1. Nobody weighs things up exactly the same way twice. */
  const luck = () => rng.next() * 2 - 1;
  const best = (people: readonly PlayerState[], score: (p: PlayerState) => number): PlayerState | undefined => {
    const scored = people.map((p) => ({ p, at: score(p) }));
    return scored.sort((a, b) => b.at - a.at)[0]?.p;
  };
  const others = getAlivePlayers(state).filter((p) => p.id !== me.id);
  const trusted = (p: PlayerState) => goodHands(state, me, p) + luck() * 0.06;
  const then = (nextState: FeedTheKrakenState) => ({ nextState });

  switch (state.phase) {
    case 'role_briefing':
      return then(confirmRoleBriefing(state, me.id));

    case 'appoint_team': {
      const ranked = getEligibleOfficers(state, false).map((p) => ({ p, at: trusted(p) })).sort((a, b) => b.at - a.at);
      if (ranked.length < 2) return then(appointNavigationTeam(state, null, ranked[0]?.p.id ?? me.id));
      const navigator = ranked[0].p;
      let lieutenant = ranked[1].p;
      // Whoever sits at the table wants something to do. So one of the three is a person, unless none can be trusted at all.
      if (navigator.isAi && lieutenant.isAi) {
        const jobs = (p: PlayerState) => state.playedNavHistory.filter((h) => [h.captainId, h.lieutenantId, h.navigatorId].includes(p.id)).length;
        const usual = ranked.reduce((sum, r) => sum + r.at, 0) / ranked.length;
        lieutenant = best(ranked.filter((r) => !r.p.isAi && r.at > usual - 0.35).map((r) => r.p), (p) => -jobs(p)) ?? lieutenant;
      }
      return then(appointNavigationTeam(state, lieutenant.id, navigator.id));
    }

    case 'mutiny':
      return then(submitMutinyBid(state, me.id, gunsAgainst(state, me, luck(), rng.next())));

    case 'mutiny_tiebreak':
      // The least trusted name is crossed out.
      return then(eliminateMutinyTieContender(state, best(others.concat(me).filter((p) => state.mutinyTiedIds.includes(p.id)), (p) => -trusted(p))!.id));

    case 'nav_captain':
    case 'nav_lieutenant': {
      const captain = state.phase === 'nav_captain';
      const cards = (captain ? state.pendingNav?.captainDraw : state.pendingNav?.lieutenantDraw) ?? [];
      if (!cards.length) return null;
      const { id } = bestCard(state, me, cards);
      return then(captain ? captainPickNavCard(state, id) : lieutenantPickNavCard(state, id));
    }

    case 'nav_navigator': {
      const cards = state.pendingNav?.navigatorOptions ?? [];
      if (!cards.length) return null;
      // Better overboard than steering the ship to somebody else's harbor. But one hero per round is enough.
      const jumped = state.truths?.some((t) => t.round === state.round && !t.played);
      if (!jumped && getAlivePlayers(state).length > 3 && onlyBadCards(state, me, cards)) return then(navigatorJumpOverboard(state));
      return then(navigatorPlayNavCard(state, bestCard(state, me, cards).id));
    }

    case 'emergency_navigator': {
      const pick = best(others.filter((p) => p.id !== state.lieutenantId), trusted);
      return pick ? then(appointEmergencyNavigator(state, pick.id)) : null;
    }

    case 'map_cabin_search': {
      const pick = best(others, (p) => doubt(state, me, p) + luck() * 0.05);
      return pick ? then(resolveCabinSearch(state, pick.id)) : null;
    }

    case 'map_flogging_target': {
      const pick = best(others, (p) => doubt(state, me, p) + luck() * 0.05);
      return pick ? then(selectFloggingTarget(state, pick.id)) : null;
    }

    case 'map_flogging_reveal':
      return then(putTeamCardAway(state, me.faction));

    case 'map_flogging_turn':
      return then(turnFloggingCard(state, luck() < 0 ? 0 : 1));

    case 'map_tongue': {
      const pick = best(others.filter((p) => !p.silenced), (p) => -trusted(p));
      return pick ? then(resolveOffWithTongue(state, pick.id)) : null;
    }

    case 'map_feed_kraken': {
      // For a cultist who is captain, this is how the cult wins.
      const leader = me.faction === 'cult' ? others.find((p) => p.initialRole === 'cult_leader') : undefined;
      const pick = leader ?? best(others, (p) => goodRiddance(state, me, p) + luck() * 0.05);
      return pick ? then(resolveFeedTheKraken(state, pick.id)) : null;
    }

    case 'nav_mermaid_target': {
      const pick = best(others, trusted);
      return pick ? then(resolveMermaidTarget(state, pick.id)) : null;
    }

    case 'nav_telescope_target': {
      const pick = best(others, trusted);
      return pick ? then(selectTelescopeTarget(state, pick.id)) : null;
    }

    case 'nav_telescope_decide': {
      // The next card is worth keeping if most others would be worse.
      const color = state.telescopeCard?.color;
      const usual = COLORS.reduce((sum, c) => sum + worth(state, me, c), 0) / COLORS.length;
      return then(decideTelescopeCard(state, !color || worth(state, me, color) >= usual));
    }

    case 'ritual_conversion': {
      // Somebody who can still become captain, and who has guns.
      const pick = best(getEligibleConversionTargets(state), (p) => p.guns - (p.silenced ? 2 : 0) + luck() * 0.4);
      return pick ? then(resolveRitualConversion(state, pick.id)) : null;
    }

    case 'ritual_guns_stash': {
      const cult = getAlivePlayers(state).filter((p) => p.faction === 'cult');
      const gifts: Record<string, number> = {};
      for (let i = 0; i < 3; i++) gifts[cult[i % cult.length].id] = (gifts[cult[i % cult.length].id] ?? 0) + 1;
      return then(resolveRitualGunsStash(state, gifts));
    }

    case 'ritual_cult_search':
      return then(resolveRitualCultSearch(state));

    default:
      return null;
  }
}
