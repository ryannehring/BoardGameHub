import { describe, expect, it } from 'vitest';
import { TERRAIN_LIST, TERRAINS } from './data';
import {
  createToyBattleGame,
  deployTroop,
  drawTwoTroops,
  getTopTile,
  getValidTargetBaseIds,
  resolveCastleRetreat,
  resolveCemeteryRevive,
  resolveJumboDiscard,
  resolveVolcanoPickDest,
  resolveVolcanoPickEnemy,
  takeAiTurn,
} from './toyBattleEngine';

function makeRng(seed = 11): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

describe('Toy Battle Official 8-Terrain Engine', () => {
  it('follows official Workshop setup: 4 removed face-down, starter draws 3, opponent draws 4', () => {
    const state = createToyBattleGame(
      {
        terrainId: 'castle',
        players: [{ name: 'Blue' }, { name: 'Red' }],
        startingPlayerIndex: 0,
      },
      makeRng(1)
    );

    expect(state.players[0].removedCount).toBe(4);
    expect(state.players[0].rack).toHaveLength(3);
    expect(state.players[0].reserve).toHaveLength(17);
    expect(state.players[1].removedCount).toBe(4);
    expect(state.players[1].rack).toHaveLength(4);
    expect(state.players[1].reserve).toHaveLength(16);
    expect(state.medalGoal).toBe(7);
  });

  it('defines all 9 official terrains with valid HQs, symmetric paths, and medal regions', () => {
    expect(TERRAIN_LIST).toHaveLength(9);
    for (const t of TERRAIN_LIST) {
      const ids = new Set(t.bases.map((b) => b.id));
      const blueHqs = t.bases.filter((b) => b.hqOwner === 0);
      const redHqs = t.bases.filter((b) => b.hqOwner === 1);
      expect(blueHqs.length).toBeGreaterThanOrEqual(1);
      expect(redHqs.length).toBeGreaterThanOrEqual(1);
      for (const b of t.bases) {
        for (const nb of b.neighbors) {
          expect(ids.has(nb)).toBe(true);
          const nbNode = t.bases.find((x) => x.id === nb)!;
          expect(nbNode.neighbors).toContain(b.id);
        }
      }
      for (const r of t.regions) {
        for (const bid of r.borderBaseIds) {
          expect(ids.has(bid)).toBe(true);
        }
      }
    }
    // Caribbean Sea: 2 Blue HQs vs 1 Red HQ; Tropical Pool: 2 Blue HQs vs 2 Red HQs
    expect(TERRAINS.caribbean.bases.filter((b) => b.hqOwner === 0)).toHaveLength(2);
    expect(TERRAINS.caribbean.bases.filter((b) => b.hqOwner === 1)).toHaveLength(1);
    expect(TERRAINS.pool.bases.filter((b) => b.hqOwner === 0)).toHaveLength(2);
    expect(TERRAINS.pool.bases.filter((b) => b.hqOwner === 1)).toHaveLength(2);
  });

  it('enforces supply lines, Hook bypass (except Enemy HQ), Kwak combat, and Jumbo stack-popping', () => {
    let state = createToyBattleGame(
      {
        terrainId: 'castle',
        players: [{ name: 'Blue' }, { name: 'Red' }],
        startingPlayerIndex: 0,
        specialBasesEnabled: false,
      },
      makeRng(2)
    );

    const skully = { id: 'b_s1', kind: 'skully' as const, ownerIndex: 0 as const };
    const hook = { id: 'b_h4', kind: 'hook' as const, ownerIndex: 0 as const };
    const kwak = { id: 'b_kw', kind: 'kwak' as const, ownerIndex: 0 as const };
    const jumbo = { id: 'b_jb', kind: 'jumbo' as const, ownerIndex: 0 as const };
    state.players[0].rack = [skully, hook, kwak, jumbo];

    // Turn 1 on Castle Field: Blue HQ (hq_b) connects only to b14 and b15
    expect(getValidTargetBaseIds(state, 0, skully).sort()).toEqual(['b14', 'b15']);

    // Hook ignores supply line on bases, but NOT enemy HQ (hq_r)
    const hookTargets = getValidTargetBaseIds(state, 0, hook);
    expect(hookTargets).toContain('b1');
    expect(hookTargets).not.toContain('hq_r');

    // Place enemy Roxy (7) on b14 -> Skully (1) cannot cover, Kwak CAN
    state.baseStacks['b14'].push({ id: 'r_roxy', kind: 'roxy', ownerIndex: 1 });
    expect(getValidTargetBaseIds(state, 0, skully)).not.toContain('b14');
    expect(getValidTargetBaseIds(state, 0, kwak)).toContain('b14');

    // Deploy Kwak onto b14
    state = deployTroop(state, kwak.id, 'b14', makeRng(3));
    expect(getTopTile(state, 'b14')?.kind).toBe('kwak');

    // Red draws, then test Jumbo discarding adjacent enemy on b12
    state = drawTwoTroops(state);
    state.baseStacks['b12'].push({ id: 'b_under', kind: 'star', ownerIndex: 0 });
    state.baseStacks['b12'].push({ id: 'r_top', kind: 'roxy', ownerIndex: 1 });
    state = deployTroop(state, jumbo.id, 'b14', makeRng(4));
    expect(state.pending?.type).toBe('jumbo_discard');
    state = resolveJumboDiscard(state, 'b12');
    expect(getTopTile(state, 'b12')?.id).toBe('b_under');
  });

  it('La Croisette mixes piers, kiosks, police stations and an ability-free pier', () => {
    const game = () =>
      createToyBattleGame(
        { terrainId: 'croisette', players: [{ name: 'Blue' }, { name: 'Red' }], startingPlayerIndex: 0 },
        makeRng(21)
      );
    const t = (kind: 'skully' | 'star' | 'hook' | 'kwak') => ({ id: `c_${kind}`, kind, ownerIndex: 0 as const });
    expect(TERRAINS.croisette.regions.reduce((n, r) => n + r.medals, 0)).toBe(11);
    expect(game().medalGoal).toBe(5);

    // Outer piers refuse strengths 1-3 but admit 4-7 and Kwak.
    const piers = game();
    expect(getValidTargetBaseIds(piers, 0, t('skully'))).not.toContain('lc_p3');
    expect(getValidTargetBaseIds(piers, 0, t('hook'))).toContain('lc_p3');
    expect(getValidTargetBaseIds(piers, 0, t('kwak'))).toContain('lc_p3');

    // Middle pier: Skully does not draw. Ice cream kiosk: any Troop draws 1.
    for (const [via, target, kind, rackAfter] of [
      ['lc_p3', 'lc_p2', 'skully', 0],
      ['lc_r4', 'lc_ie', 'hook', 1],
    ] as const) {
      let s = game();
      s.baseStacks[via].push({ id: 'own', kind: 'roxy', ownerIndex: 0 });
      s.players[0].rack = [t(kind)];
      s = deployTroop(s, `c_${kind}`, target, makeRng(5));
      expect(s.players[0].rack).toHaveLength(rackAfter);
    }

    // Police station locks one opposing Troop.
    let police = game();
    police.baseStacks['lc_r4'].push({ id: 'own', kind: 'roxy', ownerIndex: 0 });
    police.players[0].rack = [t('hook')];
    police = deployTroop(police, 'c_hook', 'lc_pe', makeRng(6));
    expect(police.players[1].rack.map((x) => x.id)).toContain(police.players[1].pinnedTileId);
  });

  it('automates Special Base rules across Castle, Clouds, Battlefield, Cemetery, Volcano, Pool, and Metal-X', () => {
    // 1. Tropical Pool buoy restrictions (p5 allows only 1/2; p8 allows only 6/7)
    const pool = createToyBattleGame(
      { terrainId: 'pool', players: [{ name: 'Blue' }, { name: 'Red' }], startingPlayerIndex: 0 },
      makeRng(10)
    );
    const hookPool = { id: 'h4', kind: 'hook' as const, ownerIndex: 0 as const };
    const skullyPool = { id: 's1', kind: 'skully' as const, ownerIndex: 0 as const };
    const roxyPool = { id: 'r7', kind: 'roxy' as const, ownerIndex: 0 as const };
    pool.players[0].rack = [hookPool, skullyPool, roxyPool];
    // Hook (strength 4) can drop on 3/4/5 buoy p6, NOT on 1/2 buoy p5 or 6/7 buoy p8
    const ht = getValidTargetBaseIds(pool, 0, hookPool);
    expect(ht).toContain('p6');
    expect(ht).not.toContain('p5');
    expect(ht).not.toContain('p8');

    // 2. Station Metal-X Anti-Effect Shield suppresses Skully draw on x7
    let mx = createToyBattleGame(
      { terrainId: 'metalx', players: [{ name: 'Blue' }, { name: 'Red' }], startingPlayerIndex: 0 },
      makeRng(11)
    );
    mx.baseStacks['x12'].push({ id: 'b_b1', kind: 'roxy', ownerIndex: 0 });
    mx.baseStacks['x9'].push({ id: 'b_b2', kind: 'roxy', ownerIndex: 0 });
    const skullyMx = { id: 'mx_s', kind: 'skully' as const, ownerIndex: 0 as const };
    mx.players[0].rack = [skullyMx];
    mx = deployTroop(mx, skullyMx.id, 'x7', makeRng(12));
    expect(mx.players[0].rack).toHaveLength(0); // Skully draw was blocked by shield!

    // 3. Battlefield Sniper Pin locks 1 opponent tile, then auto-unpins at end of opponent's turn
    let bf = createToyBattleGame(
      { terrainId: 'battlefield', players: [{ name: 'Blue' }, { name: 'Red' }], startingPlayerIndex: 0 },
      makeRng(13)
    );
    bf.baseStacks['bf13'].push({ id: 'b13', kind: 'roxy', ownerIndex: 0 });
    bf.baseStacks['bf10'].push({ id: 'b10', kind: 'roxy', ownerIndex: 0 });
    const roxyBf = { id: 'bf_r', kind: 'roxy' as const, ownerIndex: 0 as const };
    bf.players[0].rack = [roxyBf];
    bf = deployTroop(bf, roxyBf.id, 'bf11', makeRng(14));
    expect(bf.players[1].pinnedTileId).not.toBeNull();
    const pinnedTile = bf.players[1].rack.find((t) => t.id === bf.players[1].pinnedTileId)!;
    expect(getValidTargetBaseIds(bf, 1, pinnedTile)).toEqual([]);
    bf = drawTwoTroops(bf); // Red finishes turn -> unpinned automatically!
    expect(bf.players[1].pinnedTileId).toBeNull();

    // 4. Castle Field Retreat + Cursed Cemetery Revive + Volcanic Jungle Eruption
    let cf = createToyBattleGame(
      { terrainId: 'castle', players: [{ name: 'Blue' }, { name: 'Red' }], startingPlayerIndex: 0 },
      makeRng(15)
    );
    cf.baseStacks['b14'].push({ id: 'b_14', kind: 'roxy', ownerIndex: 0 });
    cf.baseStacks['b12'].push({ id: 'b_12', kind: 'roxy', ownerIndex: 0 });
    const starCf = { id: 'cf_st', kind: 'roxy' as const, ownerIndex: 0 as const };
    cf.players[0].rack = [starCf];
    cf = deployTroop(cf, starCf.id, 'b10', makeRng(16));
    expect(cf.pending?.type).toBe('castle_retreat');
    cf = resolveCastleRetreat(cf, 'b14', makeRng(17));
    expect(cf.players[0].rack.some((t) => t.id === 'b_14')).toBe(true);

    let cem = createToyBattleGame(
      { terrainId: 'cemetery', players: [{ name: 'Blue' }, { name: 'Red' }], startingPlayerIndex: 0 },
      makeRng(18)
    );
    cem.players[0].discard = [{ id: 'dead_roxy', kind: 'roxy', ownerIndex: 0 }];
    const cemTile = { id: 'cem_t', kind: 'roxy' as const, ownerIndex: 0 as const };
    cem.players[0].rack = [cemTile];
    cem = deployTroop(cem, cemTile.id, 'm12', makeRng(19));
    expect(cem.pending?.type).toBe('cemetery_revive');
    cem = resolveCemeteryRevive(cem, 'dead_roxy', makeRng(20));
    expect(cem.players[0].rack.some((t) => t.id === 'dead_roxy')).toBe(true);

    let vol = createToyBattleGame(
      { terrainId: 'volcano', players: [{ name: 'Blue' }, { name: 'Red' }], startingPlayerIndex: 0 },
      makeRng(21)
    );
    vol.baseStacks['v13'].push({ id: 'bv13', kind: 'roxy', ownerIndex: 0 });
    vol.baseStacks['v14'].push({ id: 'bv14', kind: 'roxy', ownerIndex: 0 });
    vol.baseStacks['v10'].push({ id: 'rv10', kind: 'roxy', ownerIndex: 1 });
    const volTile = { id: 'vol_t', kind: 'roxy' as const, ownerIndex: 0 as const };
    vol.players[0].rack = [volTile];
    vol = deployTroop(vol, volTile.id, 'v11', makeRng(22));
    expect(vol.pending?.type).toBe('volcano_erupt_pick_enemy');
    vol = resolveVolcanoPickEnemy(vol, 'v10');
    expect(vol.pending?.type).toBe('volcano_erupt_pick_dest');
    vol = resolveVolcanoPickDest(vol, 'v7', makeRng(23));
    expect(getTopTile(vol, 'v7')?.id).toBe('rv10');
  });

  it('runs tactical AI smoothly across all 9 official terrains', () => {
    for (const t of TERRAIN_LIST) {
      let state = createToyBattleGame(
        {
          terrainId: t.id,
          players: [
            { name: 'Bot A', isAi: true },
            { name: 'Bot B', isAi: true },
          ],
        },
        makeRng(50 + t.medalGoal)
      );

      for (let i = 0; i < 16 && state.winnerIndex === null; i++) {
        state = takeAiTurn(state, makeRng(200 + i));
      }
      expect(state.log.length).toBeGreaterThan(3);
    }
  });

  it('claims a Medal Region bordering a player’s own uncaptured HQ base without placing a troop on the HQ', () => {
    let state = createToyBattleGame(
      {
        terrainId: 'castle',
        players: [{ name: 'Blue' }, { name: 'Red' }],
        startingPlayerIndex: 0,
        specialBasesEnabled: false,
      },
      makeRng(88)
    );

    // Temporarily include Blue's uncaptured HQ ('hq_b') on the South Courtyard region border
    const southCourtyard = TERRAINS.castle.regions.find((r) => r.id === 'cf_s')!;
    const originalBorder = [...southCourtyard.borderBaseIds];
    southCourtyard.borderBaseIds = ['hq_b', 'b14', 'b15'];

    try {
      // Blue HQ is uncaptured (empty stack) and cannot have a Blue troop placed on it
      expect(getTopTile(state, 'hq_b')).toBeNull();

      // Place Blue troop on b14, then deploy final border troop onto b15
      state.baseStacks['b14'].push({ id: 'b_14', kind: 'star', ownerIndex: 0 });
      const b15Troop = { id: 'b_15', kind: 'star' as const, ownerIndex: 0 as const };
      state.players[0].rack = [b15Troop];

      state = deployTroop(state, b15Troop.id, 'b15', makeRng(89));

      expect(getTopTile(state, 'hq_b')).toBeNull();
      expect(state.claimedRegions['cf_s']).toBe(0);
      expect(state.players[0].medals).toBe(southCourtyard.medals);
    } finally {
      southCourtyard.borderBaseIds = originalBorder;
    }
  });

  it('ends the match immediately when a player captures the opponent HQ', () => {
    let state = createToyBattleGame(
      {
        terrainId: 'castle',
        players: [{ name: 'Blue' }, { name: 'Red' }],
        startingPlayerIndex: 0,
        specialBasesEnabled: false,
      },
      makeRng(120)
    );
    // Build a connected Blue line up to b1 (adjacent to Red HQ 'hq_r'):
    // hq_b -> b14 -> b12 -> b7 -> b3 -> b1 -> hq_r
    for (const id of ['b14', 'b12', 'b7', 'b3', 'b1']) {
      state.baseStacks[id].push({ id: `b_${id}`, kind: 'star', ownerIndex: 0 });
    }
    const hqTroop = { id: 'b_hq_win', kind: 'star' as const, ownerIndex: 0 as const };
    state.players[0].rack = [hqTroop];
    expect(getValidTargetBaseIds(state, 0, hqTroop)).toContain('hq_r');

    state = deployTroop(state, hqTroop.id, 'hq_r', makeRng(121));
    expect(state.winnerIndex).toBe(0);
    expect(getTopTile(state, 'hq_r')?.id).toBe('b_hq_win');
  });

  it('ends the match immediately upon reaching the terrain medal goal', () => {
    let state = createToyBattleGame(
      {
        terrainId: 'castle',
        players: [{ name: 'Blue' }, { name: 'Red' }],
        startingPlayerIndex: 0,
        specialBasesEnabled: false,
      },
      makeRng(130)
    );
    // Set medals 1 below goal, then claim South Courtyard (or any border region)
    const reg = TERRAINS.castle.regions[0];
    state.players[0].medals = state.medalGoal - reg.medals;
    const border = reg.borderBaseIds;
    for (let i = 0; i < border.length - 1; i++) {
      state.baseStacks[border[i]].push({ id: `b_m_${i}`, kind: 'roxy', ownerIndex: 0 });
    }
    // Ensure final border base is connected via own HQ path using Hook (ignores supply line!)
    const hook = { id: 'b_hook_win', kind: 'hook' as const, ownerIndex: 0 as const };
    state.players[0].rack = [hook];
    state = deployTroop(state, hook.id, border[border.length - 1], makeRng(131));
    expect(state.players[0].medals).toBeGreaterThanOrEqual(state.medalGoal);
    expect(state.winnerIndex).toBe(0);
  });

  it('replays deterministic AI games identically from the same seed and ignores illegal deploys', () => {
    const play = (seed: number) => {
      let s = createToyBattleGame(
        { terrainId: 'castle', players: [{ name: 'A', isAi: true }, { name: 'B', isAi: true }] },
        makeRng(seed)
      );
      for (let i = 0; i < 12 && s.winnerIndex === null; i++) {
        s = takeAiTurn(s, makeRng(seed + 100 + i));
      }
      return { medals: s.players.map((p) => p.medals), winner: s.winnerIndex, logLen: s.log.length };
    };
    expect(play(444)).toEqual(play(444));

    const st = createToyBattleGame(
      { terrainId: 'castle', players: [{ name: 'Blue' }, { name: 'Red' }], startingPlayerIndex: 0 },
      makeRng(445)
    );
    const skully = { id: 's_illegal', kind: 'skully' as const, ownerIndex: 0 as const };
    st.players[0].rack = [skully];
    // b1 is disconnected from Blue HQ on turn 1 -> deploy must be rejected (returns same state or throws)
    try {
      const next = deployTroop(st, skully.id, 'b1', makeRng(446));
      expect(next).toBe(st);
    } catch (err) {
      expect(err).toBeInstanceOf(Error);
    }
  });
});
