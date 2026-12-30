import { diveTokenById, journalById, specialistById, zoneFor } from './data';
import { canReachSite, conserveDiscCost, legalImpactMoves, openDiveSites, reachableZonesForVessel } from './engine';
import type { ActionChoice, ActionType, EndeavorState, FieldSymbol, GameAction, OwnedSpecialist, PlacedZone, Reward } from './types';

/*
 * What a player can do with the actions of a card right now, and why the rest does not work. The table, the
 * map and the words all ask here, so that they never disagree.
 */

export interface SiteOption {
  id: string;
  kind: Exclude<ActionType, 'travel'>;
  zoneId: string;
  /** What it brings, with a link that it completes */
  rewards: Reward[];
  research: number;
  discs: number;
  /** Dive: how many tokens come up, and how many lie there */
  tokens?: number;
  left?: number;
  /** Conserve in the mission with the oil: one step on the Cleanup track */
  cleanup?: boolean;
  journalId?: string;
  field?: FieldSymbol;
  action: GameAction;
}

type Steps = readonly ActionChoice[];

/** The steps that have this action, the best one to use up first */
const stepsWith = (steps: Steps, kind: ActionType) =>
  steps
    .map((choice, index) => ({ choice, index }))
    .filter(({ choice }) => choice.options.includes(kind))
    .sort((a, b) => (b.choice.discount ?? 0) - (a.choice.discount ?? 0) || a.choice.options.length - b.choice.options.length);

function linkRewards(state: EndeavorState, placed: PlacedZone, siteId: string): Reward[] {
  return zoneFor(state, placed.zoneId).links.flatMap((link, i) => {
    const other = link.a === siteId ? link.b : link.b === siteId ? link.a : null;
    return other !== null && placed.discs[other] !== undefined && !placed.completedLinks.includes(i) ? link.rewards : [];
  });
}

const discoverReward = (range?: [number, number]): Reward[] => (range ? [{ kind: 'discover', minDepth: range[0], maxDepth: range[1] }] : []);

/** Everything that can be done with these steps where the player's submarines are */
export function siteOptions(state: EndeavorState, seat: number, steps: Steps): SiteOption[] {
  const player = state.players[seat];
  const { stagingDiscs, research } = player;
  const all = new Map<string, SiteOption>();
  const add = (o: SiteOption) => {
    if (!all.has(o.id)) all.set(o.id, o);
  };
  for (const placed of state.zones) {
    const { zoneId } = placed;
    const def = zoneFor(state, zoneId);
    const free = (siteId: string) => placed.discs[siteId] === undefined;

    for (const { choice, index } of stepsWith(steps, 'dive')) {
      for (const site of openDiveSites(state, placed)) {
        if (!canReachSite(state, player, placed, site.id, choice, 'dive')) continue;
        const paid = def.diveBonusNeedsDiscIn?.some((id) => placed.discs[id] === seat) ?? true;
        const own = (def.diveResearchPerDiscIn ?? []).filter((id) => placed.discs[id] === seat).length;
        add({
          id: `dive ${zoneId} ${site.id ?? ''}`, kind: 'dive', zoneId, research: 0, discs: 0,
          rewards: [...(paid ? site.bonus : []), ...(own > 0 ? [{ kind: 'research' as const, n: own }] : [])],
          tokens: choice.extraDive || def.diveKeepOneOfTwo ? Math.min(2, site.tokens) : 1, left: site.tokens,
          action: { type: 'do-dive', zoneId, stepIndex: index, ...(site.id ? { siteId: site.id } : {}) },
        });
      }
    }
    for (const { choice, index } of stepsWith(steps, 'sonar')) {
      if (stagingDiscs < 1 || !canReachSite(state, player, placed, undefined, choice, 'sonar')) continue;
      for (const track of def.sonarTracks) {
        const next = track.spaces.find((space) => free(space.id));
        if (!next) continue;
        add({
          id: `sonar ${zoneId} ${track.id}`, kind: 'sonar', zoneId, research: 0, discs: 1,
          rewards: [...discoverReward(next.discover), ...(next.rewards ?? []), ...linkRewards(state, placed, next.id)],
          action: { type: 'do-sonar', zoneId, trackId: track.id, stepIndex: index },
        });
      }
    }
    for (const { choice, index } of stepsWith(steps, 'conserve')) {
      const discs = conserveDiscCost(state, seat, placed);
      for (const site of def.conserveSites) {
        const cost = Math.max(0, site.cost - (choice.discount ?? 0));
        if (!free(site.id) || stagingDiscs < discs || research < cost || !canReachSite(state, player, placed, site.id, choice, 'conserve')) continue;
        add({
          id: `conserve ${zoneId} ${site.id}`, kind: 'conserve', zoneId, research: cost, discs, ...(discs === 0 ? { cleanup: true } : {}),
          rewards: [...site.rewards, ...discoverReward(site.discover), ...linkRewards(state, placed, site.id)],
          action: { type: 'do-conserve', zoneId, siteId: site.id, stepIndex: index },
        });
      }
    }
    for (const { choice, index } of stepsWith(steps, 'journal')) {
      for (const site of def.journalSites) {
        if (stagingDiscs < 1 || !free(site.id) || !canReachSite(state, player, placed, site.id, choice, 'journal')) continue;
        for (const journalId of state.journalDisplay) {
          const card = journalById(journalId);
          if (!card.fields.includes(site.field) || research < card.cost) continue;
          add({
            id: `journal ${zoneId} ${site.id} ${journalId}`, kind: 'journal', zoneId, research: card.cost, discs: 1, journalId, field: site.field,
            rewards: [...(site.rewards ?? []), ...linkRewards(state, placed, site.id)],
            action: { type: 'do-journal', zoneId, siteId: site.id, journalId, stepIndex: index },
          });
        }
      }
    }
  }
  return [...all.values()];
}

export interface TravelPlan {
  stepIndex: number;
  /** Every submarine that can go somewhere. Of two in the same place it is always the first one that sails. */
  boats: { vesselId: string; zoneId: string; to: string[] }[];
}

export function travelPlan(state: EndeavorState, seat: number, steps: Steps): TravelPlan | null {
  const player = state.players[seat];
  for (const { choice, index } of stepsWith(steps, 'travel')) {
    const boats = player.vessels
      .filter((v, i, all) => all.findIndex((other) => other.zoneId === v.zoneId) === i)
      .map((v) => ({ vesselId: v.id, zoneId: v.zoneId, to: reachableZonesForVessel(state, player, v.id, choice.techBonus ?? 0, choice) }))
      .filter((boat) => boat.to.length > 0);
    if (boats.length > 0) return { stepIndex: index, boats };
  }
  return null;
}

/** The step in which somebody can be promoted instead, or -1 */
export const promoteStep = (state: EndeavorState, seat: number, steps: Steps): number =>
  state.players[seat].specialists.some((sp) => !sp.senior) ? steps.findIndex((c) => c.orPromote) : -1;

export const anyActionLeft = (state: EndeavorState, seat: number, steps: Steps): boolean =>
  travelPlan(state, seat, steps) !== null || siteOptions(state, seat, steps).length > 0 || promoteStep(state, seat, steps) >= 0;

export interface Blocked {
  kind: ActionType;
  /** far: no zone in reach. none: no free space. fit: no open journal matches. */
  why: 'far' | 'none' | 'disc' | 'fit' | 'research';
  research?: number;
}

/** The actions of these steps that do not work now */
export function blockedActions(state: EndeavorState, seat: number, steps: Steps): Blocked[] {
  const player = state.players[seat];
  const options = siteOptions(state, seat, steps);
  const kinds = [...new Set(steps.flatMap((c) => c.options))];
  return kinds.flatMap((kind): Blocked[] => {
    if (kind === 'travel') return travelPlan(state, seat, steps) ? [] : [{ kind, why: 'far' }];
    if (options.some((o) => o.kind === kind)) return [];
    /** What it would cost, for every free space in reach */
    const costs: number[] = [];
    let spaces = 0;
    let needsDisc = false;
    for (const { choice } of stepsWith(steps, kind)) {
      for (const placed of state.zones) {
        const def = zoneFor(state, placed.zoneId);
        const reach = (siteId?: string) => canReachSite(state, player, placed, siteId, choice, kind);
        if (kind === 'sonar' && reach() && def.sonarTracks.some((t) => t.spaces.some((s) => placed.discs[s.id] === undefined))) {
          spaces += 1;
          needsDisc = true;
        }
        if (kind === 'conserve') {
          for (const site of def.conserveSites) {
            if (placed.discs[site.id] !== undefined || !reach(site.id)) continue;
            spaces += 1;
            if (player.stagingDiscs < conserveDiscCost(state, seat, placed)) needsDisc = true;
            costs.push(Math.max(0, site.cost - (choice.discount ?? 0)));
          }
        }
        if (kind === 'journal') {
          for (const site of def.journalSites) {
            if (placed.discs[site.id] !== undefined || !reach(site.id)) continue;
            spaces += 1;
            if (player.stagingDiscs < 1) needsDisc = true;
            costs.push(...state.journalDisplay.map(journalById).filter((j) => j.fields.includes(site.field)).map((j) => j.cost));
          }
        }
      }
    }
    if (spaces === 0) return [{ kind, why: 'none' }];
    if (needsDisc) return [{ kind, why: 'disc' }];
    if (costs.length === 0) return [{ kind, why: 'fit' }];
    return [{ kind, why: 'research', research: Math.min(...costs) }];
  });
}

export const actionsOf = (sp: OwnedSpecialist): ActionChoice[] => {
  const def = specialistById(sp.defId);
  return sp.senior ? def.seniorActions : def.juniorActions;
};

/** Everybody who is free and has something to do, and the journals with a free circle */
export function readyCrew(state: EndeavorState, seat: number): { people: OwnedSpecialist[]; journals: { journalId: string; slotIndex: number }[] } {
  const player = state.players[seat];
  return {
    people: player.specialists.filter((sp) => !sp.occupied && actionsOf(sp).length > 0),
    journals: player.journals.flatMap((j) =>
      (journalById(j.defId).actionSlots ?? []).flatMap((_, slotIndex) => (j.usedSlots[slotIndex] ? [] : [{ journalId: j.defId, slotIndex }]))
    ),
  };
}

/** Is there a disc left, and somebody to put it on? */
export function canUseCrew(state: EndeavorState, seat: number): boolean {
  const { people, journals } = readyCrew(state, seat);
  return state.players[seat].stagingDiscs > 0 && people.length + journals.length > 0;
}

/** Is there anything this player can still do before passing? */
export const canGoOn = (state: EndeavorState, seat: number): boolean => state.players[seat].storedDiveToken !== null || canUseCrew(state, seat);

/** The table right after this player has put a disc on somebody */
export const afterDisc = (state: EndeavorState, seat: number): EndeavorState => ({
  ...state,
  players: state.players.map((p) => (p.id === seat ? { ...p, stagingDiscs: p.stagingDiscs - 1 } : p)),
});

/** Would these actions do anything now, after the disc for them is paid? */
export function isUsefulNow(state: EndeavorState, seat: number, actions: Steps): boolean {
  if (actions.some((a) => a.sonarDiscover)) return true;
  if (actions.some((a) => a.copySpecialist)) return copyTargets(state, seat).length > 0;
  const juniors = state.players[seat].specialists.some((sp) => !sp.senior);
  if (juniors && actions.some((a) => a.promoteOnly)) return true;
  const rest = actions.filter((a) => !a.promoteOnly);
  return rest.length > 0 && anyActionLeft(afterDisc(state, seat), seat, rest);
}

export const isCrewUseful = (state: EndeavorState, seat: number, sp: OwnedSpecialist): boolean => isUsefulNow(state, seat, actionsOf(sp));

/** Would this Dive token do anything if it were used now? */
export function isTokenUseful(state: EndeavorState, seat: number, tokenId: string): boolean {
  const { effect } = diveTokenById(tokenId);
  switch (effect.kind) {
    case 'promote':
      return state.players[seat].specialists.some((sp) => !sp.senior);
    case 'impact':
      return legalImpactMoves(state, seat).length > 0;
    case 'freeAction':
      return anyActionLeft(state, seat, [{ options: [effect.action], discount: effect.discount }]);
    default:
      return true;
  }
}

/** Whose actions the Robotics Engineer can copy */
export const copyTargets = (state: EndeavorState, seat: number): OwnedSpecialist[] =>
  state.players[seat].specialists.filter((sp) => actionsOf(sp).length > 0 && !actionsOf(sp).some((a) => a.copySpecialist));
