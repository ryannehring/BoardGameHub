import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { describe, expect, it } from 'vitest';
import { createSeededRng } from '../../hub/random';
import { chooseAiAction, takeAiStep } from './ai';
import { SCENARIOS, ZONES, isLegacyState, scenarioById, scenarioFor, zoneById, zoneFor } from './data';
import {
  applyAction,
  availableImpactHexes,
  canReachSite,
  computeAllScores,
  coopGoalProgress,
  createGame,
  goalValueForPlayer,
  grantRewards,
  impactClusters,
  impactHexVp,
  legalColsForDepth,
  legalDiscoverDepths,
  legalImpactMoves,
  openDiveSites,
  reachableZonesForVessel,
} from './engine';
import type { ActionChoice, EndeavorState, GameAction, GameMode, ScenarioDef } from './types';

const FACTIONS = ['sharks', 'rangers', 'clearwater', 'octopus'] as const;
type MissionId = ScenarioDef['id'];
const NEW_MISSIONS = SCENARIOS.filter((s) => s.printed).map((s) => s.id);

function game(scenarioId: MissionId, players = 2, seed = 7, mode: GameMode = 'competitive'): EndeavorState {
  return createGame({
    players: FACTIONS.slice(0, players).map((f, i) => ({ name: `P${i}`, faction: f, ai: true })),
    scenarioId,
    mode,
    seed,
  });
}

/** A game past setup, in the activation phase, with no prompt open */
function ready(scenarioId: MissionId, players = 2, seed = 7, mode: GameMode = 'competitive'): EndeavorState {
  let s = game(scenarioId, players, seed, mode);
  while (s.phase !== 'activation' || s.pending.length > 0) s = takeAiStep(s);
  for (const p of s.players) {
    p.research = 12;
    p.stagingDiscs = 5;
    p.attributes.ingenuity = 6;
  }
  s.zones.forEach((z) => (z.discs = {}));
  s.impactOccupancy = {};
  return s;
}

function act(s: EndeavorState, choice: ActionChoice, action: GameAction): EndeavorState {
  const next = structuredClone(s);
  next.pending = [{ kind: 'action-step', seat: next.activePlayer, remaining: [choice], sourceLabel: 'Test' }];
  return applyAction(next, action);
}

function putZone(s: EndeavorState, zoneId: string, col: number, tokens: string[] = []): void {
  const def = zoneById(zoneId);
  s.zones = s.zones.filter((z) => z.zoneId !== zoneId && !(z.col === col && z.depth === def.depth));
  s.zones.push({
    zoneId,
    col,
    depth: def.depth,
    diveTokens: tokens,
    ...(def.diveSites
      ? { diveTokenSites: def.diveSites.flatMap((d) => Array.from({ length: d.count }, () => d.id)) }
      : {}),
    discs: {},
    completedLinks: [],
  });
}

function impact(s: EndeavorState, seat: number, source?: { zoneId: string; depth: number; direct?: 'conserve' | 'zone' }) {
  const next = structuredClone(s);
  next.pending = [{ kind: 'impact', seat, ...(source ? { source } : {}) }];
  return next;
}

interface LegacySave {
  state: EndeavorState;
  expected: { totals: number[]; zones: string[]; coop: boolean | null };
}
const LEGACY_SAVES = (
  JSON.parse(readFileSync(new URL('./legacySaves.fixture.json', import.meta.url), 'utf8')) as {
    saves: Record<string, LegacySave>;
  }
).saves;

describe('games saved before the printed-data fix', () => {
  it.each(Object.keys(LEGACY_SAVES))('%s finishes exactly as it would have before', (key) => {
    const save = LEGACY_SAVES[key]!;
    let s = structuredClone(save.state);
    expect(s.dataVersion).toBeUndefined();
    for (const p of s.players) p.ai = true;
    let steps = 0;
    while (s.phase !== 'game-over') {
      s = JSON.parse(JSON.stringify(takeAiStep(s))) as EndeavorState;
      if (++steps > 3000) throw new Error('Game does not end');
    }
    expect(s.scores.map((r) => r.total)).toEqual(save.expected.totals);
    expect(s.zones.map((z) => z.zoneId)).toEqual(save.expected.zones);
    expect(s.coopResult?.won ?? null).toBe(save.expected.coop);
  });

  it('keeps the old zone and mission data for old Missions 1-3 games only', () => {
    const old = LEGACY_SAVES['m3-competitive-4p']!.state;
    expect(isLegacyState(old)).toBe(true);
    expect(zoneFor(old, 'atoll').discoveryBonus).toEqual([{ kind: 'attr', attr: 'inspiration', n: 1 }, { kind: 'disc', n: 2 }]);
    expect(zoneFor(old, 'research-rover').name).toBe('Deep Sea Research Rover');
    expect(scenarioFor(old).printed).toBeUndefined();
    const fresh = game('mission-3');
    expect(fresh.dataVersion).toBe(2);
    expect(isLegacyState(fresh)).toBe(false);
    expect(zoneFor(fresh, 'atoll').discoveryBonus).toEqual([{ kind: 'attr', attr: 'inspiration', n: 1 }, { kind: 'disc', n: 1 }]);
    expect(scenarioFor(fresh).printed?.chooseInitialLaunch).toBe(true);
  });

  it('reads the "-printed" zone ids of old Missions 4-10 games as the printed zones', () => {
    const old = LEGACY_SAVES['m5-competitive-2p']!.state;
    expect(isLegacyState(old)).toBe(false);
    expect(old.zones.some((z) => z.zoneId === 'atoll-printed')).toBe(true);
    const alias = zoneFor(old, 'ledge-elevator-printed');
    expect(alias.id).toBe('ledge-elevator-printed');
    expect(alias.links).toEqual(zoneById('ledge-elevator').links);
  });
});

describe('mission data', () => {
  it('has ten missions with well-formed Impact boards', () => {
    expect(SCENARIOS.map((s) => s.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    for (const id of NEW_MISSIONS) {
      const sc = scenarioById(id);
      const ids = new Set(sc.impactHexes.map((h) => h.id));
      expect(ids.size).toBe(sc.impactHexes.length);
      expect(sc.impactHexes.some((h) => h.entry)).toBe(true);
      for (const h of sc.impactHexes) {
        for (const n of h.neighbors) {
          expect(ids.has(n)).toBe(true);
          const other = sc.impactHexes.find((o) => o.id === n)!;
          // Only the arrows into infinite hexes are one-way
          if (!h.infinite && !other.infinite) expect(other.neighbors).toContain(h.id);
        }
      }
      expect(sc.goals).toHaveLength(3);
    }
  });

  it('uses the 37 printed zones of the base box', () => {
    const perDepth = [1, 2, 3, 4, 5].map((d) => ZONES.filter((z) => z.depth === d).length);
    expect(perDepth).toEqual([8, 9, 7, 6, 7]);
    for (const z of ZONES) {
      const sites = new Set([
        ...z.sonarTracks.flatMap((t) => t.spaces.map((x) => x.id)),
        ...z.conserveSites.map((c) => c.id),
        ...z.journalSites.map((j) => j.id),
      ]);
      for (const l of z.links) expect(sites.has(l.a) && sites.has(l.b)).toBe(true);
      if (z.diveSites) expect(z.diveSites.reduce((n, d) => n + d.count, 0)).toBe(z.diveCount);
    }
  });

  it.each(NEW_MISSIONS)('%s sets up its printed starting zones', (id) => {
    const sc = scenarioById(id);
    const s = game(id);
    expect(s.zones).toHaveLength(sc.startingZones.length);
    for (const d of sc.printed!.removeDepths ?? []) expect(s.zoneDecks[d as 1]).toEqual([]);
    const all = [...s.zones.map((z) => z.zoneId), ...Object.values(s.zoneDecks).flat()];
    expect(new Set(all).size).toBe(all.length);
  });
});

describe('full games', () => {
  function randomAction(s: EndeavorState, rng: () => number): GameAction {
    const pick = <T,>(list: T[]): T => list[Math.floor(rng() * list.length)]!;
    const top = s.pending[0];
    if (top?.kind === 'impact') {
      const moves = legalImpactMoves(s, top.seat, top.source);
      if (!scenarioById(s.scenarioId).printed?.mustPlaceImpact && rng() < 0.05) return { type: 'choose-impact', hexId: null };
      return { type: 'choose-impact', ...pick(moves) };
    }
    if (top?.kind === 'goal-option') {
      const goal = scenarioById(s.scenarioId).goals.find((g) => g.id === top.goalId)!;
      return { type: 'choose-goal-option', optionId: pick(goal.options!).id };
    }
    if (top?.kind === 'dive-keep') return { type: 'keep-dive', index: Math.floor(rng() * top.tokenIds.length) };
    if (top?.kind === 'discover-draw') {
      const d = legalDiscoverDepths(s, top.minDepth, top.maxDepth, top.ignoreAbove);
      return { type: 'discover-draw', depths: [pick(d), pick(d)] };
    }
    if (top?.kind === 'move-zone') {
      return { type: 'move-zone', col: pick(legalColsForDepth(s, s.zones.find((z) => z.zoneId === top.zoneId)!.depth)) };
    }
    return chooseAiAction(s);
  }

  it.each(NEW_MISSIONS)('%s plays to the end in every mode', (id) => {
    // Two, three and one players with random choices, four with the AI's own
    const games = [[1, 'solo'], [2, 'competitive'], [3, 'coop'], [4, 'competitive']] as const;
    for (const [n, mode] of games) {
      const rng = createSeededRng(31 + n);
      let s = game(id, n, 2, mode);
      let steps = 0;
      while (s.phase !== 'game-over') {
        const next = applyAction(s, n === 4 ? chooseAiAction(s) : randomAction(s, () => rng.next()));
        s = JSON.parse(JSON.stringify(next)) as EndeavorState;
        if (!isDeepStrictEqual(s, next)) throw new Error('State does not survive JSON');
        if (++steps > 3000) throw new Error('Game does not end');
      }
      for (const z of s.zones) {
        expect(z.diveTokenSites?.length ?? z.diveTokens.length).toBe(z.diveTokens.length);
        expect(scenarioById(id).printed!.removeDepths ?? []).not.toContain(z.depth);
      }
      expect(new Set(s.zones.map((z) => `${z.col}-${z.depth}`)).size).toBe(s.zones.length);
      for (const h of scenarioById(id).impactHexes) {
        if (!h.infinite) expect((s.impactOccupancy[h.id] ?? []).length).toBeLessThanOrEqual(1);
      }
      for (const row of s.scores) expect(Number.isInteger(row.total)).toBe(true);
      if (mode !== 'competitive') expect(s.coopResult!.details).toHaveLength(7);
    }
  });
});

describe('missions 1-3 as printed', () => {
  it('fixes the printed zone data of the base box', () => {
    const z = zoneById;
    expect(z('atoll').discoveryBonus).toEqual([{ kind: 'attr', attr: 'inspiration', n: 1 }, { kind: 'disc', n: 1 }]);
    expect(z('dolphin-pods').conserveSites.map((c) => c.rewards.map((r) => (r.kind === 'attr' ? r.attr : r.kind)))).toEqual([
      ['coordination', 'impact'],
      ['inspiration'],
      ['impact', 'inspiration'],
      ['inspiration'],
    ]);
    expect(z('resupply-modules').discoveryBonus.map((r) => r.kind === 'attr' && r.attr)).toEqual(['coordination', 'ingenuity']);
    expect(z('shipwreck')).toMatchObject({ diveCount: 8, diveKeepOneOfTwo: true });
    expect(z('whale-calving').links.map((l) => `${l.a}-${l.b}`)).toEqual(['c1-c2', 'c3-c4', 'c5-c6']);
    expect(z('whale-calving').conserveAgainWithDiscIn).toBe('j1');
    expect(z('ledge-elevator').links.map((l) => `${l.a}-${l.b}`)).toEqual(['s2-s3']);
    expect(z('jellyfish-bloom').discoveryBonus).toEqual([{ kind: 'attr', attr: 'coordination', n: 2 }]);
    expect(z('rift-valley').links.map((l) => `${l.a}-${l.b}`)).toEqual(['s2-s4', 's5-j1']);
    expect(z('black-smoker').discoveryBonus).toEqual([{ kind: 'attr', attr: 'reputation', n: 1 }, { kind: 'attr', attr: 'ingenuity', n: 2 }]);
    expect(ZONES.some((x) => x.id === 'research-rover')).toBe(false);
  });

  it('uses the printed Impact boards', () => {
    const counts = ['mission-1', 'mission-2', 'mission-3'].map((id) => {
      const hexes = scenarioById(id as MissionId).impactHexes;
      return [hexes.length, hexes.filter((h) => h.entry).length, hexes.filter((h) => h.infinite).length];
    });
    expect(counts).toEqual([[32, 4, 1], [34, 3, 1], [39, 3, 1]]);
    // The two hexes the first Mission 1 board missed: Inspiration up top, Coordination below
    const m1 = scenarioById('mission-1').impactHexes;
    expect(m1.filter((h) => h.rewards[0]?.kind === 'attr' && h.rewards[0].attr === 'inspiration')).toHaveLength(3);
    expect(m1.filter((h) => h.rewards[0]?.kind === 'attr' && h.rewards[0].attr === 'coordination')).toHaveLength(3);
  });

  it('Mission 1: an Impact must be placed and scores the printed frame', () => {
    let s = impact(ready('mission-1'), 0);
    expect(availableImpactHexes(s)).toEqual(['m1-0', 'm1-10', 'm1-18', 'm1-25']);
    expect(() => applyAction(s, { type: 'choose-impact', hexId: null })).toThrow();
    const rep = s.players[0]!.attributes.reputation;
    s = applyAction(s, { type: 'choose-impact', hexId: 'm1-0' });
    expect(s.players[0]!.attributes.reputation).toBe(rep + 1);
    expect(availableImpactHexes(impact(s, 1))).toEqual(['m1-1', 'm1-7', 'm1-10', 'm1-18', 'm1-25']);
  });

  it('Mission 2: co-op Goal 3 counts each zone once', () => {
    const s = ready('mission-2', 2, 7, 'coop');
    const goal = scenarioById('mission-2').goals[2]!;
    putZone(s, 'kelp-forest', 3);
    const lg = s.zones.find((z) => z.zoneId === 'looking-glass')!;
    lg.discs = { j1: 0, j2: 1 };
    expect(goalValueForPlayer(s, 0, goal) + goalValueForPlayer(s, 1, goal)).toBe(2);
    expect(coopGoalProgress(s, goal)).toMatchObject({ current: 1, target: 10 });
  });

  it('Mission 3: Carbonate Spires at C3 and every player picks a Launch zone', () => {
    let s = game('mission-3', 3);
    expect(s.zones.find((z) => z.depth === 3)).toMatchObject({ zoneId: 'carbonate-spires', col: 2 });
    expect(s.players.every((p) => p.vessels.length === 0)).toBe(true);
    expect(s.pending.map((p) => [p.kind, p.seat])).toEqual([['pick-launch', 0], ['pick-launch', 1], ['pick-launch', 2]]);
    const d1 = s.zones.filter((z) => z.depth === 1).map((z) => z.zoneId);
    s = applyAction(s, { type: 'choose-launch', zoneId: d1[1]! });
    expect(s.players[0]!.vessels[0]!.zoneId).toBe(d1[1]);
    expect(() => applyAction(s, { type: 'choose-launch', zoneId: 'looking-glass' })).toThrow();
  });

  it('Mission 3: Goal 3 gives 2 VP for the most of each Field, co-op needs every player', () => {
    const s = ready('mission-3', 2);
    const goal = scenarioById('mission-3').goals[2]!;
    s.players[0]!.bonusFields = ['blue', 'blue', 'blue', 'green'];
    s.players[1]!.bonusFields = ['blue', 'yellow', 'yellow'];
    for (const p of s.players) p.journals = [];
    // P0: 3 most-owned + most blue + most green; P1: 2 + most yellow
    expect(computeAllScores(s).map((r) => r.goals[2])).toEqual([3 + 2 + 2, 2 + 2]);
    s.mode = 'coop';
    expect(coopGoalProgress(s, goal)).toMatchObject({ current: 2, target: 6, met: false });
  });
});

describe('mission 4: pink hex', () => {
  const fromConserve = { zoneId: 'dying-reef', depth: 1, direct: 'conserve' as const };

  it('takes one Impact per zone, only from a Conserve', () => {
    let s = impact(ready('mission-4'), 0, fromConserve);
    expect(availableImpactHexes(s, 0, fromConserve)).toContain('m4-36');
    expect(availableImpactHexes(s, 0, { ...fromConserve, direct: 'zone' })).not.toContain('m4-36');
    expect(availableImpactHexes(s, 0)).not.toContain('m4-36');
    s = applyAction(s, { type: 'choose-impact', hexId: 'm4-36' });
    expect(s.mission!.usedZones).toEqual(['dying-reef']);
    expect(availableImpactHexes(s, 1, fromConserve)).not.toContain('m4-36');
    expect(availableImpactHexes(s, 1, { ...fromConserve, zoneId: 'oil-rig' })).toContain('m4-36');
    expect(computeAllScores(s)[0]!.impact).toBe(3);
  });

  it('marks Impact of a Conserve site with its zone', () => {
    const s = ready('mission-4');
    const seat = s.activePlayer;
    s.players[seat]!.vessels[0]!.zoneId = 'dying-reef';
    const next = act(s, { options: ['conserve'] }, { type: 'do-conserve', zoneId: 'dying-reef', siteId: 'c5', stepIndex: 0 });
    expect(next.pending[0]).toEqual({ kind: 'impact', seat, source: fromConserve });
  });
});

describe('mission 5: two dolphins', () => {
  it('lets players pick a Launch zone and keeps each player on one dolphin', () => {
    let s = game('mission-5');
    expect(s.players.every((p) => p.vessels.length === 0)).toBe(true);
    expect(s.pending.map((p) => p.kind)).toEqual(['pick-launch', 'pick-launch']);
    expect(() => applyAction(s, { type: 'choose-launch', zoneId: s.zones.find((z) => z.depth === 2)!.zoneId })).toThrow();
    s = applyAction(s, { type: 'choose-launch', zoneId: 'calm-seas' });
    expect(s.players[0]!.vessels[0]!.zoneId).toBe('calm-seas');
    expect(s.players[0]!.research).toBe(1);

    s = impact(ready('mission-5'), 0);
    expect(new Set(availableImpactHexes(s, 0))).toEqual(new Set(['m5-13', 'm5-15', 'm5-18', 'm5-24']));
    s.impactOccupancy = { 'm5-13': [0] };
    const groups = (seat: number) =>
      new Set(availableImpactHexes(s, seat).map((id) => scenarioById('mission-5').impactHexes.find((h) => h.id === id)!.group));
    expect(groups(0)).toEqual(new Set(['upper']));
    expect(groups(1)).toEqual(new Set(['upper', 'lower']));
  });
});

describe('mission 6: moving markers', () => {
  it('hides the Fallen Star in the right part of the stack', () => {
    for (let seed = 1; seed <= 8; seed++) {
      expect(game('mission-6', 2, seed).zoneDecks[5].indexOf('fallen-star')).toBeLessThan(5);
      expect(game('mission-6', 2, seed).zoneDecks[5].indexOf('fallen-star')).toBeGreaterThanOrEqual(0);
      expect(game('mission-6', 3, seed).zoneDecks[5].indexOf('fallen-star')).toBeGreaterThanOrEqual(2);
    }
  });

  it('moves a marker, keeps scoring hexes closed, and limits new markers', () => {
    let s = impact(ready('mission-6'), 0);
    s = applyAction(s, { type: 'choose-impact', hexId: 'm6-0' });
    s = impact(s, 0);
    expect(legalImpactMoves(s, 0)).toEqual([
      { hexId: 'm6-5', fromHexId: 'm6-0' },
      { hexId: 'm6-9', fromHexId: 'm6-0' },
    ]);
    s = applyAction(s, { type: 'choose-impact', hexId: 'm6-9' });
    expect(s.impactOccupancy['m6-0']).toEqual([]);
    expect(s.impactOccupancy['m6-9']).toEqual([0]);

    s.impactOccupancy = { 'm6-17': [0] };
    expect(availableImpactHexes(s, 0).every((id) => Number(id.slice(3)) < 25)).toBe(true);
    putZone(s, 'fallen-star', 0);
    expect(availableImpactHexes(s, 0)).toContain('m6-26');

    // Deepest empty scoring hex of the column: may start a new marker
    s.impactOccupancy = { 'm6-27': [0] };
    expect(availableImpactHexes(s, 0)).toContain('m6-2');
    s.impactOccupancy = { 'm6-26': [0] };
    expect(availableImpactHexes(s, 0)).not.toContain('m6-2');
    s.impactOccupancy = { 'm6-26': [0], 'm6-27': [1] };
    expect(availableImpactHexes(s, 0)).toContain('m6-2');

    const hexes = scenarioById('mission-6').impactHexes;
    expect(impactHexVp(s, hexes.find((h) => h.id === 'm6-26')!, 0)).toBe(6);
    expect(impactHexVp(s, hexes.find((h) => h.id === 'm6-30')!, 0)).toBe(6);
  });

  it('asks which marker moves when two can reach the hex', () => {
    const s = impact(ready('mission-6'), 0);
    s.impactOccupancy = { 'm6-0': [0], 'm6-1': [0] };
    expect(() => applyAction(s, { type: 'choose-impact', hexId: 'm6-5' })).toThrow(/which/);
    const next = applyAction(s, { type: 'choose-impact', hexId: 'm6-5', fromHexId: 'm6-1' });
    expect(next.impactOccupancy['m6-0']).toEqual([0]);
    expect(next.impactOccupancy['m6-1']).toEqual([]);
  });

  it('scores discoveries with majorities and lets the Fallen Star discoverer choose goal 3', () => {
    let s = ready('mission-6');
    s.zones = s.zones.filter((z) => z.depth < 3);
    s.mission!.discoveredBy = {};
    for (const id of ['vortex', 'brine-pool']) putZone(s, id, 1);
    s.mission!.discoveredBy = { 'vortex': 0, 'brine-pool': 1 };
    s.mission!.goalChoices = {};
    // depth 3 to P0, depth 4 to P1, column B shared
    expect(computeAllScores(s).map((r) => r.goals[1])).toEqual([1 + 2 + 2, 1 + 2 + 2]);

    s.pending = [{ kind: 'discover-place', seat: 1, drawnIds: ['fallen-star'] }];
    s = applyAction(s, { type: 'discover-place', zoneId: 'fallen-star', col: 1 });
    expect(s.pending[0]).toEqual({ kind: 'goal-option', seat: 1, goalId: 'm6-g3' });
    s = applyAction(s, { type: 'choose-goal-option', optionId: 'journal' });
    s.zones.find((z) => z.zoneId === 'fallen-star')!.discs = { j1: 0, j2: 0, c1: 1 };
    expect(computeAllScores(s).map((r) => r.goals[2])).toEqual([2, 3]);
    const goal = scenarioById('mission-6').goals[2]!;
    s.mode = 'coop';
    expect(coopGoalProgress(s, goal).met).toBe(true);
    s.mission!.milestones['discover-zone:fallen-star'] = [{ seat: 1, round: 6 }];
    expect(coopGoalProgress(s, goal).met).toBe(false);
  });
});

describe('mission 7: rescue grid', () => {
  it('opens only for Impact gained directly from the Fallen Star zone', () => {
    const s = impact(ready('mission-7'), 0);
    const direct = { zoneId: 'fallen-star', depth: 5, direct: 'zone' as const };
    expect(availableImpactHexes(s, 0)).toEqual(['m7-16']);
    expect(availableImpactHexes(s, 0, { zoneId: 'fallen-star', depth: 5 })).toEqual(['m7-16']);
    expect(availableImpactHexes(s, 0, direct)).toEqual(['m7-16', 'm7-29']);
    s.impactOccupancy = { 'm7-29': [1], 'm7-28': [1], 'm7-27': [0] };
    expect(computeAllScores(s).map((r) => r.goals[2])).toEqual([2, 4]);
  });

  it('scores the chain and needs every player in all five zones in co-op', () => {
    const s = ready('mission-7');
    s.zones = s.zones.filter((z) => z.col === 2);
    s.players.forEach((p) => (p.vessels = []));
    s.zones.forEach((z) => (z.discs = {}));
    s.zones.slice(0, 3).forEach((z) => {
      const def = zoneById(z.zoneId);
      const site = def.sonarTracks[0]?.spaces[0]?.id ?? def.journalSites[0]?.id ?? def.conserveSites[0]!.id;
      z.discs = { [site]: 0 };
    });
    expect(computeAllScores(s)[0]!.goals[0]).toBe(3 * 2 + 2);
    s.mode = 'coop';
    expect(coopGoalProgress(s, scenarioById('mission-7').goals[0]!)).toEqual({ met: false, current: 0, target: 5 });
  });
});

describe('mission 8: goal hexes and clusters', () => {
  it('scores a goal only with the option picked at its hex', () => {
    let s = ready('mission-8');
    const goal = scenarioById('mission-8').goals[0]!;
    const star = s.zones.find((z) => z.zoneId === 'sea-star')!;
    star.col = 2;
    star.discs = { j1: 0 };
    expect(goalValueForPlayer(s, 0, goal)).toBe(0);
    expect(coopGoalProgress(s, goal).met).toBe(false);
    s.impactOccupancy = { 'm8-49': [1] };
    s = applyAction(impact(s, 0), { type: 'choose-impact', hexId: 'm8-48' });
    expect(s.pending[0]).toEqual({ kind: 'goal-option', seat: 0, goalId: 'm8-g1' });
    s = applyAction(s, { type: 'choose-goal-option', optionId: 'near' });
    expect(computeAllScores(s)[0]!.goals[0]).toBe(1 + 2);
  });

  it('counts clusters and field hexes, and keeps the infinite hex for a full grid', () => {
    const s = ready('mission-8');
    s.impactOccupancy = { 'm8-24': [0], 'm8-25': [0], 'm8-38': [0], 'm8-0': [0], 'm8-56': [0, 0] };
    expect(impactClusters(s, 0)).toEqual([2, 1, 1]);
    expect(computeAllScores(s)[0]!.impact).toBe(6 + 1);
    expect(availableImpactHexes(s, 0)).not.toContain('m8-56');
    for (const h of scenarioById('mission-8').impactHexes) if (!h.infinite) s.impactOccupancy[h.id] = [1];
    expect(availableImpactHexes(s, 0)).toEqual(['m8-56']);
  });

  it('puts the Looking Glass under the Sea Star and moves the zone in the way', () => {
    let s = ready('mission-8');
    s.zones = s.zones.filter((z) => z.depth === 1);
    s.zones.forEach((z, i) => (z.col = i));
    const col = s.zones.find((z) => z.zoneId === 'sea-star')!.col;
    putZone(s, 'ledge-elevator', col, ['dive-4res']);
    s.zones.at(-1)!.discs = { j1: 1 };
    s.pending = [{ kind: 'discover-place', seat: 0, drawnIds: ['looking-glass'] }];
    expect(() => applyAction(s, { type: 'discover-place', zoneId: 'looking-glass', col: (col + 1) % 5 })).toThrow();
    s = applyAction(s, { type: 'discover-place', zoneId: 'looking-glass', col });
    expect(s.pending[0]!.kind).toBe('move-zone');
    expect(() => applyAction(s, { type: 'move-zone', col })).toThrow();
    s = applyAction(s, { type: 'move-zone', col: (col + 1) % 5 });
    expect(s.zones.find((z) => z.zoneId === 'looking-glass')!.col).toBe(col);
    const moved = s.zones.find((z) => z.zoneId === 'ledge-elevator')!;
    expect([moved.col, moved.discs.j1, moved.diveTokens.length]).toEqual([(col + 1) % 5, 1, 1]);
  });
});

describe('mission 9: cleanup', () => {
  it('uses no disc for the first Conserve in a zone and advances Cleanup', () => {
    let s = ready('mission-9');
    const seat = s.activePlayer;
    const p = () => s.players[seat]!;
    p().vessels[0]!.zoneId = 'oil-rig';
    p().stagingDiscs = 0;
    p().cleanup = 1;
    const conserve: ActionChoice = { options: ['conserve'] };
    s = act(s, conserve, { type: 'do-conserve', zoneId: 'oil-rig', siteId: 'c1', stepIndex: 0 });
    expect(p().cleanup).toBe(2);
    p().stagingDiscs = 0;
    expect(() => act(s, conserve, { type: 'do-conserve', zoneId: 'oil-rig', siteId: 'c4', stepIndex: 0 })).toThrow(/disc/);
    p().stagingDiscs = 1;
    s = act(s, conserve, { type: 'do-conserve', zoneId: 'oil-rig', siteId: 'c4', stepIndex: 0 });
    expect([p().cleanup, p().stagingDiscs]).toEqual([2, 0]);
  });

  it('locks depths 3 and 4 and cleans polluted hexes per player', () => {
    const s = ready('mission-9');
    s.zones = s.zones.filter((z) => z.depth <= 2);
    s.players.forEach((p) => (p.cleanup = 1));
    expect(legalDiscoverDepths(s, 3, 5)).not.toContain(3);
    s.players[1]!.cleanup = 2;
    expect(legalDiscoverDepths(s, 3, 5)).toEqual([3]);

    s.impactOccupancy = { 'm9-22': [0], 'm9-5': [0, 1] };
    s.players[0]!.cleanup = 1;
    expect(computeAllScores(s).map((r) => r.impact)).toEqual([-4, 0]);
    expect(availableImpactHexes(s, 0)).not.toContain('m9-24');
    expect(availableImpactHexes(s, 0, { zoneId: 'oil-rig', depth: 1, direct: 'conserve' })).toContain('m9-24');
  });
});

describe('mission 10: rows per depth', () => {
  it('puts Impact in the row of its depth, or at a depth with your Vessel', () => {
    const s = ready('mission-10');
    s.players[0]!.vessels = [{ id: 'v', zoneId: 'looking-glass' }];
    expect(availableImpactHexes(s, 0, { zoneId: 'sea-star', depth: 1 })).toEqual(['m10-0']);
    expect(availableImpactHexes(s, 0)).toEqual(['m10-6']);
    s.impactOccupancy = { 'm10-5': [1] };
    expect(availableImpactHexes(s, 0, { zoneId: 'sea-star', depth: 1 })).toContain('m10-28');
  });

  it('rewards the first and second player to reach the bottom', () => {
    const s = ready('mission-10', 3);
    s.mission!.milestones = {
      'discover-depth:5': [{ seat: 2, round: 4 }, { seat: 0, round: 5 }],
      'travel-depth:5': [{ seat: 1, round: 5 }],
    };
    const rows = computeAllScores(s);
    expect(rows.map((r) => r.goals[0])).toEqual([2, 0, 4]);
    expect(rows.map((r) => r.goals[1])).toEqual([0, 4, 0]);
  });
});

describe('skipping Impact', () => {
  it('is allowed in missions 4-10 and not in 1-3', () => {
    const s = applyAction(impact(ready('mission-4'), 0), { type: 'choose-impact', hexId: null });
    expect(s.pending).toEqual([]);
    expect(() => applyAction(impact(game('mission-1'), 0), { type: 'choose-impact', hexId: null })).toThrow();
  });

  it('drops an Impact without a legal hex', () => {
    const s = ready('mission-10');
    for (const h of scenarioById('mission-10').impactHexes) if (h.depths?.[0] === 1 && !h.infinite) s.impactOccupancy[h.id] = [1];
    s.players[0]!.vessels = [];
    s.pending = [{ kind: 'any-attr', seat: 0 }, { kind: 'impact', seat: 0 }];
    expect(applyAction(s, { type: 'choose-attr', attr: 'reputation' }).pending).toEqual([]);
  });
});

describe('printed zone rules', () => {
  function at(zoneId: string, col = 4, tokens: string[] = []): { s: EndeavorState; seat: number } {
    const s = ready('mission-4');
    const seat = s.activePlayer;
    putZone(s, zoneId, col, tokens);
    s.players[seat]!.vessels = [{ id: 'v', zoneId }];
    return { s, seat };
  }
  const four = ['dive-4res', 'dive-disc', 'dive-impact', 'dive-dive'];

  it('Shipwreck: reveal two, keep one', () => {
    const { s } = at('shipwreck', 4, four);
    let next = act(s, { options: ['dive'] }, { type: 'do-dive', zoneId: 'shipwreck', stepIndex: 0 });
    expect(next.pending[0]).toMatchObject({ kind: 'dive-keep', tokenIds: ['dive-4res', 'dive-disc'] });
    next = applyAction(next, { type: 'keep-dive', index: 1 });
    expect(next.pending[0]).toMatchObject({ kind: 'dive-resolve', tokenId: 'dive-disc' });
    expect(next.diveDiscard).toContain('dive-4res');
  });

  it('Cave System: no Vessels, sites used from the side next to them', () => {
    const { s, seat } = at('sea-star', 2);
    const p = s.players[seat]!;
    s.zones = s.zones.filter((z) => z.depth === 1);
    putZone(s, 'cave-system', 2, four);
    putZone(s, 'ledge-elevator', 1);
    const cave = s.zones.find((z) => z.zoneId === 'cave-system')!;
    const choice: ActionChoice = { options: ['dive'] };
    expect(reachableZonesForVessel(s, p, 'v')).not.toContain('cave-system');
    expect(openDiveSites(s, cave).map((d) => [d.id, d.tokens])).toEqual([['d1', 2], ['d2', 1], ['d3', 1]]);
    expect(canReachSite(s, p, cave, 'd1', choice, 'dive')).toBe(true);
    expect(canReachSite(s, p, cave, 'd2', choice, 'dive')).toBe(false);
    p.vessels[0]!.zoneId = 'ledge-elevator';
    expect(canReachSite(s, p, cave, 'd2', choice, 'dive')).toBe(true);
    expect(canReachSite(s, p, cave, 'c1', { options: ['conserve'] }, 'conserve')).toBe(true);
    expect(canReachSite(s, p, cave, 'j2', { options: ['journal'] }, 'journal')).toBe(false);
    const next = act(s, choice, { type: 'do-dive', zoneId: 'cave-system', siteId: 'd2', stepIndex: 0 });
    expect(next.pending[0]).toMatchObject({ kind: 'dive-resolve', tokenId: 'dive-impact' });
  });

  it('Whale Calving Grounds: Conserve once more with your Journal disc', () => {
    const { s, seat } = at('whale-calving');
    const go = (siteId: string): GameAction => ({
      type: 'do-conserve',
      zoneId: 'whale-calving',
      siteId,
      stepIndex: 0,
    });
    expect(act(s, { options: ['conserve'] }, go('c4')).pending).toEqual([]);
    s.zones.at(-1)!.discs = { j1: seat };
    const again = act(s, { options: ['conserve'] }, go('c4'));
    expect(again.pending[0]).toMatchObject({ kind: 'action-step', remaining: [{ options: ['conserve'], onlyZone: 'whale-calving' }] });
    expect(applyAction(again, go('c2')).pending).toEqual([]);
  });

  it('Jellyfish Bloom: 1 Impact when you leave with a disc there', () => {
    const { s, seat } = at('jellyfish-bloom', 4);
    putZone(s, 'brine-pool', 4);
    s.players[seat]!.attributes.ingenuity = 12;
    const leave: GameAction = { type: 'do-travel', vesselId: 'v', targetZoneId: 'brine-pool', stepIndex: 0 };
    expect(act(s, { options: ['travel'] }, leave).pending).toEqual([]);
    s.zones.find((z) => z.zoneId === 'jellyfish-bloom')!.discs = { j1: seat };
    expect(act(s, { options: ['travel'] }, leave).pending).toMatchObject([{ kind: 'impact', seat }]);
  });

  it('Abyssal Trench: only one Vessel per player', () => {
    const { s, seat } = at('whale-fall', 3);
    putZone(s, 'abyssal-trench', 4);
    const p = s.players[seat]!;
    p.attributes.ingenuity = 12;
    expect(reachableZonesForVessel(s, p, 'v')).toContain('abyssal-trench');
    p.vessels.push({ id: 'w', zoneId: 'abyssal-trench' });
    expect(reachableZonesForVessel(s, p, 'v')).not.toContain('abyssal-trench');
  });

  it('Vortex and Abyssal Plain: discover without a zone above', () => {
    const { s } = at('abyssal-plain', 4);
    s.zoneDecks[5] = ['whale-fall', 'scaly-foot-snails'];
    let next = act(s, { options: ['sonar'] }, { type: 'do-sonar', zoneId: 'abyssal-plain', trackId: 'st1', stepIndex: 0 });
    expect(next.pending[0]).toMatchObject({ kind: 'discover-place', ignoreAbove: true });
    next = applyAction(next, { type: 'discover-place', zoneId: 'whale-fall', col: 0 });
    expect(next.zones.at(-1)).toMatchObject({ zoneId: 'whale-fall', col: 0, depth: 5 });
  });

  it('Seamount, Thermal Vents and Bioluminescent Fauna: printed Dive bonuses', () => {
    const dive = (zoneId: string, discs: Record<string, number>, siteId?: string) => {
      const { s, seat } = at(zoneId, 4, [...four, ...four].slice(0, zoneById(zoneId).diveCount));
      const p = s.players[seat]!;
      p.research = 0;
      p.attributes = { reputation: 5, inspiration: 5, coordination: 1, ingenuity: 8 };
      s.zones.at(-1)!.discs = Object.fromEntries(Object.keys(discs).map((k) => [k, seat]));
      const next = act(s, { options: ['dive'] }, { type: 'do-dive', zoneId, stepIndex: 0, ...(siteId ? { siteId } : {}) });
      return next.players[seat]!;
    };
    expect(dive('seamount', {}).attributes.coordination).toBe(1);
    expect(dive('seamount', { c1: 0 }).attributes.coordination).toBe(2);
    expect(dive('thermal-vents', { j1: 0, j2: 0 }).research).toBe(2);
    expect(dive('bioluminescent-fauna', {}, 'd1').research).toBe(1);
    expect(dive('bioluminescent-fauna', {}, 'd2').stagingDiscs).toBe(6);
  });

  it('Scaly-Foot Snails: the free Journal is limited to this zone', () => {
    const { s } = at('scaly-foot-snails', 4, four.slice(0, 3));
    const next = act(s, { options: ['dive'] }, { type: 'do-dive', zoneId: 'scaly-foot-snails', stepIndex: 0 });
    expect(next.pending.find((p) => p.kind === 'action-step')).toMatchObject({
      remaining: [{ options: ['journal'], onlyZone: 'scaly-foot-snails' }],
    });
  });

  it('Sunken Ruins: an empty dive site lets every Vessel there travel', () => {
    const { s, seat } = at('sunken-ruins', 4, ['dive-4res']);
    const other = 1 - seat;
    s.players[other]!.vessels = [{ id: 'w', zoneId: 'sunken-ruins' }];
    const next = act(s, { options: ['dive'] }, { type: 'do-dive', zoneId: 'sunken-ruins', stepIndex: 0 });
    expect(next.pending.slice(1).map((p) => [p.kind, p.seat])).toEqual([['action-step', seat], ['action-step', other]]);
  });

  it('gives rewards with the zone as source', () => {
    const s = ready('mission-7');
    grantRewards(s, 0, [{ kind: 'impact' }], { zoneId: 'fallen-star', depth: 5, direct: 'zone' });
    expect(s.pending[0]).toMatchObject({ kind: 'impact', source: { zoneId: 'fallen-star' } });
  });
});

describe('a Specialist tray with nothing to recruit', () => {
  it('moves the round on instead of stopping the game', () => {
    let s = game('mission-1');
    for (const id of Object.keys(s.specialistSupply)) s.specialistSupply[id] = 0;
    s.specialistSupply['pilot'] = 1;
    s = applyAction(s, { type: 'recruit', defId: 'pilot' });
    while (s.pending.length > 0) s = takeAiStep(s);
    expect(s.phase).toBe('activation');
  });
});
