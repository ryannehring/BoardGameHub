import { ATTRIBUTES, BONUS_GOALS, TRACK_LEVEL, journalById, scenarioFor, zoneFor } from './data';
import {
  activeActor, activeGoalScoring, applyInPlace, availableSpecialistsForPlayer, evaluateCoopGoals, fundingOptions, goalValueForPlayer, legalColsForDepth, legalColsForZone,
  legalDiscoverDepths, legalImpactMoves, openDiveSites, playerFieldCounts, returnableDiscs,
} from './engine';
import { actionsOf, copyTargets, isTokenUseful, isUsefulNow, promoteStep, readyCrew, siteOptions, travelPlan } from './options';
import type { ActionChoice, ActionType, EndeavorState, GameAction, GoalRule, PendingPrompt, PlacedZone, PlayerState, Reward, SiteKind } from './types';

/*
 * The computer player for people who play together, and for somebody alone. It tries out its turn on a copy of
 * the table, step by step, and takes the way after which the team stands best. Tokens and zones that nobody has
 * seen yet stay unknown to it: there it reckons with an average.
 */

export const V: Record<Exclude<Term, 'goals'>, number> = {
  output: .5, insp: .3, coord: .2, rep: .08, ing: .14, boats: .4, crew: .15, now: .1, stuck: -.5, hand: .2, spare: .1, research: .2, much: .06, token: .9, slots: .5, place: .3, reach: .05,
};
export const W = {
  better: .5,
  done: 1.25, bend: 1, focus: .5,
  insp: .5, coord: .55, rep: .12, ing: .14, sub: .4, qlin: 1, qrep: 1.6, step: .75,
  crew: .3, idle: .25, now: .22, stuck: 1, promo: .1,
  disc: .5, spare: .12, last: .12,
  research: .2, enough: 5, token: .9, luck: .35, others: .5,
  place: .3, reach: .05, attr: .5, impact: .5, find: 1, slot: .5,
  travel: .5, dive: .6, sonar: .35, conserve: .4, journal: .5, goal: .6, short: .5,
  wide: 9, narrow: 4,
};

const MET = 10;
const KINDS: readonly SiteKind[] = ['sonar', 'conserve', 'journal'];

function copyTable(s: EndeavorState): EndeavorState {
  return {
    ...s,
    prepDone: [...s.prepDone],
    players: s.players.map((p) => ({
      ...p, attributes: { ...p.attributes }, vessels: p.vessels.map((v) => ({ ...v })), specialists: p.specialists.map((sp) => ({ ...sp })),
      journals: p.journals.map((j) => ({ ...j, usedSlots: [...j.usedSlots] })), bonusFields: [...p.bonusFields],
    })),
    zones: s.zones.map((z) => ({ ...z, diveTokens: [...z.diveTokens], ...(z.diveTokenSites && { diveTokenSites: [...z.diveTokenSites] }), discs: { ...z.discs }, completedLinks: [...z.completedLinks] })),
    zoneDecks: { 1: [...s.zoneDecks[1]], 2: [...s.zoneDecks[2]], 3: [...s.zoneDecks[3]], 4: [...s.zoneDecks[4]], 5: [...s.zoneDecks[5]] },
    diveDeck: [...s.diveDeck], diveDiscard: [...s.diveDiscard],
    specialistSupply: { ...s.specialistSupply }, tier5Pockets: s.tier5Pockets.map((p) => [...p]),
    journalDisplay: [...s.journalDisplay], journalDeck: [...s.journalDeck],
    impactOccupancy: Object.fromEntries(Object.entries(s.impactOccupancy).map(([id, seats]) => [id, [...seats]])),
    coopDeck: [...s.coopDeck], activeBonusGoals: [...s.activeBonusGoals], triggeredSetbacks: [...s.triggeredSetbacks],
    pending: s.pending.map((p) => (p.kind === 'action-step' ? { ...p, remaining: [...p.remaining] } : { ...p })),
    sharedLinksCount: { ...s.sharedLinksCount },
    ...(s.mission && {
      mission: {
        goalChoices: { ...s.mission.goalChoices }, discoveredBy: { ...s.mission.discoveredBy }, usedZones: [...s.mission.usedZones],
        milestones: Object.fromEntries(Object.entries(s.mission.milestones).map(([key, list]) => [key, [...list]])),
      },
    }),
    events: [], log: [],
  };
}

/* ==================== What can be done ==================== */

function choices(state: EndeavorState, seat: number): GameAction[] {
  const player = state.players[seat]!;
  const prompt = state.pending[0];
  if (!prompt) {
    if (state.phase === 'recruit') return availableSpecialistsForPlayer(state, seat).map((defId) => ({ type: 'recruit', defId }));
    const token: GameAction[] = !player.storedDiveToken ? [] : [
      { type: 'use-stored-dive', mode: 'research' },
      ...(isTokenUseful(state, seat, player.storedDiveToken) ? [{ type: 'use-stored-dive', mode: 'effect' } as const] : []),
    ];
    if (state.turnActivated) return [...token, { type: 'end-turn' }];
    const ready = player.stagingDiscs > 0 ? readyCrew(state, seat) : { people: [], journals: [] };
    const kinds = new Set<string>();
    return [
      ...ready.people
        .filter((sp) => {
          const same = `${sp.defId} ${sp.senior}`;
          return !kinds.has(same) && kinds.add(same) && isUsefulNow(state, seat, actionsOf(sp));
        })
        .map((sp): GameAction => ({ type: 'activate-specialist', uid: sp.uid })),
      ...ready.journals
        .filter((j) => isUsefulNow(state, seat, [journalById(j.journalId).actionSlots![j.slotIndex]!]))
        .map((j): GameAction => ({ type: 'activate-journal', ...j })),
      ...token,
      { type: state.tokenUsed ? 'end-turn' : 'pass' },
    ];
  }
  switch (prompt.kind) {
    case 'any-attr':
      return ATTRIBUTES.map((attr) => ({ type: 'choose-attr', attr }));
    case 'lowest-attr':
      return prompt.options.map((attr) => ({ type: 'choose-attr', attr }));
    case 'promote':
      return [...player.specialists.filter((sp) => !sp.senior).map((sp): GameAction => ({ type: 'choose-promote', uid: sp.uid })), { type: 'choose-promote', uid: null }];
    case 'impact': {
      const printed = scenarioFor(state).printed;
      return [
        ...legalImpactMoves(state, seat, prompt.source).map((move): GameAction => ({ type: 'choose-impact', ...move })),
        ...(printed && !printed.mustPlaceImpact ? [{ type: 'choose-impact', hexId: null } as const] : []),
      ];
    }
    case 'pick-launch':
      return state.zones.filter((z) => z.depth === 1).map((z) => ({ type: 'choose-launch', zoneId: z.zoneId }));
    case 'goal-option':
      return (scenarioFor(state).goals.find((g) => g.id === prompt.goalId)?.options ?? []).map((o) => ({ type: 'choose-goal-option', optionId: o.id }));
    case 'dive-keep':
      return prompt.tokenIds.map((_, index) => ({ type: 'keep-dive', index }));
    case 'move-zone':
      return legalColsForDepth(state, state.zones.find((z) => z.zoneId === prompt.zoneId)!.depth).map((col) => ({ type: 'move-zone', col }));
    case 'discover-draw':
      return legalDiscoverDepths(state, prompt.minDepth, prompt.maxDepth, prompt.ignoreAbove).map((d) => ({ type: 'discover-draw', depths: [d, d] }));
    case 'discover-place':
      return prompt.drawnIds.flatMap((zoneId) => legalColsForZone(state, zoneId, prompt.ignoreAbove).map((col): GameAction => ({ type: 'discover-place', zoneId, col })));
    case 'reassign':
      return player.specialists.filter((sp) => sp.occupied).map((sp) => ({ type: 'reassign-pick', uid: sp.uid }));
    case 'dive-resolve':
      return [
        { type: 'resolve-dive', mode: 'research' },
        ...(isTokenUseful(state, seat, prompt.tokenId) ? [{ type: 'resolve-dive', mode: 'effect' } as const] : []),
        ...(prompt.spend ? [] : [{ type: 'resolve-dive', mode: 'store' } as const]),
      ];
    case 'copy-specialist':
      return copyTargets(state, seat).map((sp) => ({ type: 'choose-copy', uid: sp.uid }));
    case 'return-disc':
      return returnableDiscs(state, seat, prompt.from).map((d) => ({ type: 'return-disc', ...d }));
    case 'funding': {
      const { attrs, crew } = fundingOptions(state, seat);
      return [...attrs.map((attr): GameAction => ({ type: 'cut-track', attr })), ...crew.map((sp): GameAction => ({ type: 'demote', uid: sp.uid }))];
    }
    case 'close-zone':
      return prompt.options.map((zoneId) => ({ type: 'close-zone', zoneId }));
    case 'action-step': {
      const plan = travelPlan(state, seat, prompt.remaining);
      const stepIndex = promoteStep(state, seat, prompt.remaining);
      return [
        ...siteOptions(state, seat, prompt.remaining).map((o) => o.action),
        ...(plan?.boats ?? []).flatMap((boat) => boat.to.map((targetZoneId): GameAction => ({ type: 'do-travel', vesselId: boat.vesselId, targetZoneId, stepIndex: plan!.stepIndex }))),
        ...(stepIndex >= 0 ? [{ type: 'do-promote', stepIndex } as const] : []),
        { type: 'skip-action-step' },
      ];
    }
  }
}

/* ==================== How well the team stands ==================== */

type Count = Extract<GoalRule, { kind: 'count' }>;

interface Aim {
  /** How much each goal is worth the effort */
  goals: number[];
  /** What a disc on a space of this kind brings to the goals, in this place */
  disc: (kind: SiteKind, zone: PlacedZone) => number;
  /** What an action is worth, on the average */
  kind: Record<ActionType, number>;
  /** So many discs of each kind do the goals still need from each player, and what one of them brings */
  need: Record<SiteKind, { discs: number; worth: number }>;
}

const countRule = (state: EndeavorState, i: number): { rule: Count; target: number; each: boolean } | null => {
  const goal = scenarioFor(state).goals[i];
  const scoring = goal && activeGoalScoring(state, goal);
  if (scoring?.rule.kind !== 'count') return null;
  const n = Math.min(4, state.players.length) as 1 | 2 | 3 | 4;
  return { rule: scoring.rule, target: scoring.coopThresholds[n], each: scoring.coopCheck === 'distinct-zones' || scoring.coopCheck === 'shared-zones' };
};

function counts(state: EndeavorState, rule: Count, zone: PlacedZone, kind: SiteKind): boolean {
  if (rule.sites && !rule.sites.includes(kind)) return false;
  if (rule.cols && !rule.cols.includes(zone.col)) return false;
  if (rule.depths && !rule.depths.includes(zone.depth)) return false;
  if (!rule.fromZone) return true;
  const from = state.zones.find((z) => z.zoneId === rule.fromZone!.zoneId);
  return from !== undefined && (rule.fromZone.side === 'left' ? zone.col <= from.col : zone.col >= from.col);
}

const present = (state: EndeavorState, zone: PlacedZone): number =>
  state.players.filter((p) => Object.values(zone.discs).includes(p.id) || p.vessels.some((v) => v.zoneId === zone.zoneId)).length;

const best = (values: number[], n: number): number => values.sort((a, b) => b - a).slice(0, n).reduce((sum, v) => sum + v, 0);

/** How near a goal is, from 0 to 1, also where the count itself does not move yet */
function nearness(state: EndeavorState, i: number, current: number, target: number): number {
  const n = state.players.length;
  const goal = i > 0 ? scenarioFor(state).goals[i - 1] : undefined;
  if (goal) {
    const scoring = activeGoalScoring(state, goal) ?? (goal.scoring?.coopCheck === 'by-round' ? goal.scoring : null);
    if (!scoring) return 0;
    if (scoring.coopCheck === 'by-round') {
      if (state.round > target) return 0;
      const [what, which] = (scoring.coopMilestone ?? '').split(':');
      const deepest = Math.max(...state.zones.map((z) => z.depth));
      if (what === 'group-full') {
        const group = scenarioFor(state).impactHexes.filter((h) => h.group === which);
        return .9 * group.filter((h) => (state.impactOccupancy[h.id] ?? []).length > 0).length / group.length;
      }
      if (what === 'travel-depth') return .15 * Math.max(...state.players.flatMap((p) => p.vessels.map((v) => state.zones.find((z) => z.zoneId === v.zoneId)?.depth ?? 1))) + .05 * deepest;
      return .16 * deepest + (what === 'discover-zone' ? .02 * (8 - state.zoneDecks[5].length) : 0);
    }
    if (scoring.coopCheck === 'each-player') return state.players.reduce((sum, p) => sum + Math.min(1, goalValueForPlayer(state, p.id, goal) / target), 0) / n;
    if (scoring.coopCheck === 'shared-zones' && scoring.rule.kind === 'count') {
      const { cols } = scoring.rule;
      return best(state.zones.filter((z) => cols?.includes(z.col)).map((z) => .2 + .8 * present(state, z) / n), target) / target;
    }
  }
  const metric = i > 3 ? BONUS_GOALS.find((b) => b.id === state.activeBonusGoals[i - 4])?.metric : undefined;
  if (metric === 'all-players-zones') return best(state.zones.map((z) => (present(state, z) / n) ** 1.5), target) / target;
  if (metric === 'full-zones') {
    return best(state.zones.map((z) => {
      const def = zoneFor(state, z.zoneId);
      const spaces = def.sonarTracks.reduce((sum, t) => sum + t.spaces.length, 0) + def.conserveSites.length + def.journalSites.length + (def.diveCount ?? 0);
      return ((Object.keys(z.discs).length + (def.diveCount ?? 0) - z.diveTokens.length) / Math.max(1, spaces)) ** 2;
    }), target) / target;
  }
  return Math.min(1, current / target);
}

export function goalsWorth(state: EndeavorState, weights: readonly number[]): number {
  return evaluateCoopGoals(state).details.reduce((sum, d, i) => sum + (weights[i] ?? 1) * MET * (d.met ? W.done : Math.min(.97, nearness(state, i, d.current, d.target)) ** W.bend), 0);
}

/** The level of a track, with a part of the way to the next one */
function levelOf(steps: number): number {
  const level = TRACK_LEVEL[steps]!;
  const from = TRACK_LEVEL.indexOf(level as never);
  const to = TRACK_LEVEL.indexOf((level + 1) as never);
  return to < 0 ? level : level + W.step * (steps - from) / (to - from);
}

const rewardWorth = (r: Reward): number => {
  switch (r.kind) {
    case 'attr':
      return W.attr * (r.n ?? 1);
    case 'impact':
      return W.impact * (r.n ?? 1);
    case 'research':
      return W.research * r.n;
    case 'disc':
      return W.disc * (r.n ?? 1);
    case 'field':
      return .1;
    default:
      return W.attr;
  }
};
const allWorth = (rewards: readonly Reward[] = []): number => rewards.reduce((sum, r) => sum + rewardWorth(r), 0);

export function aimOf(state: EndeavorState, seat: number): Aim {
  const { details } = evaluateCoopGoals(state);
  const left = state.maxRounds - state.round;
  // What is nearest gets the effort, because only a goal that is reached counts.
  const near = details.map((d, i) => (d.met ? 1 : nearness(state, i, d.current, d.target)));
  const order = near.map((_, i) => i).sort((a, b) => near[b]! - near[a]!);
  const time = (state.round - 1) / (state.maxRounds - 1);
  const goals = near.map((_, i) => (order.indexOf(i) < state.coopDifficulty ? 1 : 1 - W.focus * time));
  const open = [0, 1, 2].flatMap((i) => {
    const found = countRule(state, i);
    return found && !details[i + 1]!.met ? [{ ...found, worth: goals[i + 1]! * MET / found.target }] : [];
  });
  const full = state.activeBonusGoals.findIndex((id) => BONUS_GOALS.find((b) => b.id === id)?.metric === 'full-zones');
  const extra = full >= 0 && !details[4 + full]!.met ? goals[4 + full]! * MET / details[4 + full]!.target / 5 : 0;
  const disc = (kind: SiteKind, zone: PlacedZone) => open.reduce((sum, { rule, each, worth }) => {
    if (!counts(state, rule, zone, kind)) return sum;
    return sum + (each && Object.keys(zone.discs).length > 0 ? 0 : worth);
  }, extra);
  const need: Aim['need'] = { sonar: { discs: 0, worth: 0 }, conserve: { discs: 0, worth: 0 }, journal: { discs: 0, worth: 0 } };
  const wants = (kinds: readonly SiteKind[], discs: number, worth: number) => {
    for (const kind of kinds) {
      need[kind].discs = Math.max(need[kind].discs, discs);
      need[kind].worth = Math.max(need[kind].worth, worth) + .3 * Math.min(need[kind].worth, worth);
    }
  };
  scenarioFor(state).goals.forEach((goal, i) => {
    const d = details[i + 1]!;
    const scoring = activeGoalScoring(state, goal);
    if (d.met || !scoring) return;
    const each = scoring.coopCheck === 'each-player' ? 1 : state.players.length;
    const rest = (d.target - d.current) / each;
    const worth = goals[i + 1]! * MET / d.target;
    const { rule } = scoring;
    if (rule.kind === 'count') wants(rule.sites ?? KINDS, rest / (rule.sites ? 1 : 2), scoring.coopCheck ? worth * .6 : worth);
    else if (rule.kind === 'best-field' || rule.kind === 'field-sets') wants(['journal'], rest, worth * .6);
    else if (rule.kind === 'cleanup') wants(['conserve'], rest, worth);
    else if (scoring.coopCheck === 'ocean-zones') wants(['sonar'], rest, worth);
  });
  // Somebody who does what the goals still lack is worth more than one more of what the crew has already.
  const lack = (kind: SiteKind) => {
    const hands = state.players[seat]!.specialists.filter((sp) => actionsOf(sp).some((a) => a.options.includes(kind))).length;
    return Math.min(1, W.short + need[kind].discs / (1 + hands * (left + 1) * .6)) * need[kind].worth;
  };
  return {
    goals, disc, need,
    kind: { travel: W.travel, dive: W.dive, sonar: W.sonar + W.goal * lack('sonar'), conserve: W.conserve + W.goal * lack('conserve'), journal: W.journal + W.goal * lack('journal') },
  };
}

const powerOf = (actions: readonly ActionChoice[], aim: Aim): number =>
  actions.reduce((sum, a) => sum + (a.copySpecialist ? 1 : a.promoteOnly ? .9 : Math.max(0, ...a.options.map((kind) => aim.kind[kind]))), 0);

/** The free spaces of a zone, as far as this crew can use them */
function zoneWorth(state: EndeavorState, zone: PlacedZone, aim: Aim, hands: Record<ActionType, number>): number {
  const def = zoneFor(state, zone.zoneId);
  const free = (id: string) => zone.discs[id] === undefined;
  let sum = 0;
  for (const kind of KINDS) {
    if (hands[kind] === 0) continue;
    const worth = aim.disc(kind, zone);
    const spaces =
      kind === 'sonar' ? def.sonarTracks.flatMap((t) => t.spaces.filter((s) => free(s.id)).slice(0, 2).map((s) => worth + allWorth(s.rewards) + (s.discover ? .4 : 0)))
      : kind === 'conserve' ? def.conserveSites.filter((s) => free(s.id)).map((s) => worth + allWorth(s.rewards) - s.cost * W.research * .5)
      : def.journalSites.filter((s) => free(s.id)).map((s) => worth + .5 + allWorth(s.rewards));
    sum += best(spaces.map((v) => Math.max(0, v)), 2) * Math.min(1, hands[kind]);
  }
  if (hands.dive > 0) sum += openDiveSites(state, zone).reduce((n, site) => n + .4 + allWorth(site.bonus), 0) * Math.min(1, hands.dive);
  return sum;
}

const sites = (actions: readonly ActionChoice[]): number => actions.filter((a) => !a.promoteOnly && !a.options.includes('travel') && !a.options.includes('dive')).length;

/** How much the crew gets done until the end: what the discs, the people and the tracks allow, round by round */
function output(player: PlayerState, left: number, aim: Aim, now: boolean): number {
  const worker = (actions: readonly ActionChoice[]) => ({ power: powerOf(actions, aim), cost: 1 + sites(actions) });
  const free = player.specialists.filter((sp) => !sp.occupied).map((sp) => worker(actionsOf(sp)));
  const busy = player.specialists.filter((sp) => sp.occupied).map((sp) => worker(actionsOf(sp)));
  const income = levelOf(player.attributes.inspiration);
  const back = levelOf(player.attributes.coordination);
  const hire = levelOf(player.attributes.reputation);
  const typical = (aim.kind.sonar + aim.kind.conserve + aim.kind.journal + aim.kind.dive) / 4;
  let discs = player.stagingDiscs, sum = 0;
  for (let round = now ? 0 : 1; round <= left; round++) {
    if (round > 0) {
      const returned = Math.min(busy.length, Math.floor(back * round) - Math.floor(back * (round - 1)));
      discs += income + returned;
      busy.sort((a, b) => b.power - a.power);
      free.push(...busy.splice(0, returned), { power: typical * (1 + (hire - 1) * W.better), cost: 1.7 + (hire - 1) * .4 });
    }
    free.sort((a, b) => b.power - a.power);
    while (free.length > 0 && discs >= 1) {
      const next = free.shift()!;
      sum += next.power * Math.min(1, discs / next.cost);
      discs = Math.max(0, discs - next.cost);
      busy.push(next);
    }
  }
  return sum;
}

export type Term = 'goals' | 'output' | 'insp' | 'coord' | 'rep' | 'ing' | 'boats' | 'crew' | 'now' | 'stuck' | 'hand' | 'spare' | 'research' | 'much' | 'token' | 'slots' | 'place' | 'reach';

export function terms(state: EndeavorState, seat: number, aim: Aim, over: boolean): Record<Term, number> {
  const left = state.maxRounds - state.round;
  const player = state.players[seat]!;
  const { attributes: a } = player;
  const t: Record<Term, number> = { goals: 0, output: 0, insp: 0, coord: 0, rep: 0, ing: 0, boats: 0, crew: 0, now: 0, stuck: 0, hand: 0, spare: 0, research: 0, much: 0, token: 0, slots: 0, place: 0, reach: 0 };
  // Something comes up while others play, or before the round begins: then the own turns are still to come.
  const rounds = left + (state.phase !== 'activation' || state.activePlayer !== seat ? .7 : 0);
  t.output = output(player, left, aim, !over);
  t.insp = rounds * levelOf(a.inspiration);
  t.coord = rounds * Math.min(levelOf(a.coordination), player.specialists.length + rounds / 2);
  t.rep = rounds ** 1.6 * levelOf(a.reputation);
  t.ing = rounds * levelOf(a.ingenuity);
  t.boats = rounds * ((a.ingenuity >= 2 ? 1 : a.ingenuity * .4) + (a.ingenuity >= 7 ? .8 : Math.max(0, a.ingenuity - 2) * .1));

  const back = levelOf(a.coordination);
  const crew = player.specialists.map((sp) => ({ sp, power: powerOf(actionsOf(sp), aim) + (sp.senior ? 0 : W.promo) })).sort((x, y) => y.power - x.power);
  let away = 0;
  for (const { sp, power } of crew) {
    t.crew += power * rounds;
    if (!sp.occupied) {
      if (!over && player.stagingDiscs > 0) t.now += power;
    } else if (++away > back && left > 0) t.stuck += power;
  }
  for (const j of player.journals) {
    (journalById(j.defId).actionSlots ?? []).forEach((slot, i) => {
      if (!j.usedSlots[i] && (left > 0 || !over)) t.slots += slot.sonarDiscover ? 1 : powerOf([slot], aim);
    });
  }
  const free = crew.filter(({ sp }) => !sp.occupied).length;
  const useful = left > 0 || (!over && free > 0 && player.stagingDiscs > 0);
  if (useful) {
    t.hand = Math.min(4, player.stagingDiscs);
    t.spare = Math.max(0, player.stagingDiscs - 4);
    t.research = Math.min(5, player.research);
    t.much = Math.max(0, player.research - 5);
    if (player.storedDiveToken) t.token = 1;
  }

  // Where the submarines are
  if (left > 0 || (!over && player.stagingDiscs > 1)) {
    const hands: Record<ActionType, number> = { travel: 0, sonar: 0, dive: 0, conserve: 0, journal: 0 };
    for (const { sp } of crew) if (left > 0 || !sp.occupied) for (const kind of new Set(actionsOf(sp).flatMap((x) => x.options))) hands[kind] += .7;
    const at = new Set(player.vessels.map((v) => v.zoneId));
    const depth = levelOf(a.ingenuity) + 1;
    for (const zone of state.zones) {
      if (at.has(zone.zoneId)) t.place += zoneWorth(state, zone, aim, hands);
      else if (left > 0 && zone.depth <= depth) t.reach += zoneWorth(state, zone, aim, hands);
    }
  }
  return t;
}

/** The weights are for two people: when there are more, each one's part of the goals is smaller. */
const sizeOf = (state: EndeavorState): number => (state.players.length + 1.2) / 3.2;

function worth(state: EndeavorState, seat: number, aim: Aim, over: boolean): number {
  const t = terms(state, seat, aim, over);
  let sum = 0;
  for (const term in t) if (term !== 'goals') sum += (V as Record<string, number>)[term]! * t[term as Term];
  sum = sum / sizeOf(state) + goalsWorth(state, aim.goals);
  for (const p of state.players) if (p.id !== seat) sum += W.others * (levelOf(p.attributes.inspiration) + levelOf(p.attributes.coordination) + levelOf(p.attributes.reputation) + .3 * levelOf(p.attributes.ingenuity)) + .2 * Math.min(5, p.research);
  const prompt = state.pending[0];
  if (prompt?.kind === 'action-step' && prompt.seat === seat) sum += .5 * powerOf(prompt.remaining, aim);
  return sum;
}

/* ==================== Trying it out ==================== */

const isHidden = (p: PendingPrompt): boolean => (p.kind === 'dive-resolve' && !p.spend) || p.kind === 'dive-keep' || p.kind === 'discover-draw' || p.kind === 'discover-place';

interface Way {
  state: EndeavorState;
  path: GameAction[];
  /** How many steps it took until something hidden came up */
  sure?: number;
  luck: number;
  value: number;
}

/** The table after an action. What comes up only then is replaced by what it brings on the average. */
function after(before: EndeavorState, action: GameAction, seat: number): { state: EndeavorState; luck: number } {
  const state = applyInPlace(copyTable(before), action);
  let luck = 0;
  if (action.type === 'do-journal') state.journalDisplay = state.journalDisplay.filter((id) => before.journalDisplay.includes(id));
  if (action.type !== 'keep-dive') {
    let fresh = state.pending.filter(isHidden).length - before.pending.slice(1).filter(isHidden).length;
    state.pending = state.pending.filter((p) => {
      if (fresh <= 0 || !isHidden(p)) return true;
      fresh -= 1;
      if (p.kind === 'dive-resolve' || p.kind === 'dive-keep') {
        const player = state.players[p.seat]!;
        player.research = Math.min(12, player.research + 3);
        luck += W.luck;
      } else luck += W.find;
      return false;
    });
  }
  return { state, luck };
}

/** Which depth to look for a zone at: where the goals want discs, and where somebody can go. */
function depthToDraw(state: EndeavorState, seat: number, prompt: Extract<PendingPrompt, { kind: 'discover-draw' }>, aim: Aim): GameAction {
  const depths = legalDiscoverDepths(state, prompt.minDepth, prompt.maxDepth, prompt.ignoreAbove);
  const goals = scenarioFor(state).goals.map((g) => g.scoring?.coopMilestone ?? '');
  const reach = Math.max(...state.players.map((p) => levelOf(p.attributes.ingenuity)));
  const all: Record<ActionType, number> = { travel: 1, sonar: 1, dive: 1, conserve: 1, journal: 1 };
  const scored = depths.map((depth) => {
    const deck = state.zoneDecks[depth];
    const cols = legalColsForDepth(state, depth, prompt.ignoreAbove);
    const mean = deck.reduce((sum, zoneId) => {
      const def = zoneFor(state, zoneId);
      const there = Math.max(...cols.map((col) => zoneWorth(state, { zoneId, col, depth, discs: {}, diveTokens: [], completedLinks: [] }, aim, all)));
      return sum + there + allWorth(def.discoveryBonus) * 2;
    }, 0) / deck.length;
    const late = depth > reach + 1 ? .4 : depth > reach ? .8 : 1;
    const goal = goals.some((key) => key.startsWith('discover-') || key.startsWith('travel-depth')) && state.round <= 5 ? depth * 1.5 : 0;
    return { depth, value: mean * late + goal };
  }).sort((a, b) => b.value - a.value);
  const first = scored[0]!.depth;
  return { type: 'discover-draw', depths: [first, state.zoneDecks[first].length > 1 ? first : scored[1]?.depth ?? first] };
}

export const chooseTeamAction = (state: EndeavorState): GameAction => planTurn(state)[0]!;

/** The rest of this turn, as far as nothing hidden comes up. */
export function planTurn(root: EndeavorState): GameAction[] {
  const seat = activeActor(root)!;
  const aim = aimOf(root, seat);
  const asked = root.pending[0];
  if (asked?.kind === 'discover-draw') return [depthToDraw(root, seat, asked, aim)];
  let found: Way | null = null;
  const keep = (way: Way) => { if (!found || way.value > found.value) found = way; };

  /** Every good way to the end of one turn */
  const turnsFrom = (start: Way): Way[] => {
    const whole: Way[] = [];
    let open: Way[] = [start];
    for (let step = 0; step < 14 && open.length > 0; step++) {
      const next: Way[] = [];
      for (const way of open) {
        for (const action of choices(way.state, seat)) {
          const path = [...way.path, action];
          if (action.type === 'pass' || action.type === 'end-turn') {
            keep({ ...way, path, value: worth(way.state, seat, aim, action.type === 'pass') + way.luck });
            continue;
          }
          const { state, luck } = after(way.state, action, seat);
          const total = way.luck + luck;
          const reached: Way = { state, path, sure: way.sure ?? (luck > 0 ? path.length : undefined), luck: total, value: worth(state, seat, aim, false) + total };
          const over = activeActor(state) !== seat || (state.pending.length === 0 && (state.turnActivated || state.phase !== root.phase));
          (over ? whole : next).push(reached);
        }
      }
      open = next.sort((a, b) => b.value - a.value).slice(0, step === 0 ? W.wide : W.narrow);
    }
    return whole;
  };

  turnsFrom({ state: root, path: [], luck: 0, value: 0 }).forEach(keep);
  if (!found) return [choices(root, seat)[0]!];
  const { path, sure }: Way = found;
  return path.slice(0, sure);
}
