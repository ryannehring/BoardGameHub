import { describe, expect, it } from 'vitest';
import {
  createToyBattleGame,
  deployTroop,
  drawTwoTroops,
  getTopTile,
  getValidTargetBaseIds,
  resolveJumboDiscard,
  takeAiTurn,
} from './toyBattleEngine';

function makeRng(seed = 11): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

describe('Toy Battle Game Engine', () => {
  it('initializes 24-tile armies with 3 starting tiles on rack and 21 in reserve', () => {
    const state = createToyBattleGame(
      {
        terrainId: 'castle',
        players: [{ name: 'Blue' }, { name: 'Red' }],
      },
      makeRng(1)
    );

    expect(state.players[0].rack).toHaveLength(3);
    expect(state.players[0].reserve).toHaveLength(21);
    expect(state.players[1].rack).toHaveLength(3);
    expect(state.players[1].reserve).toHaveLength(21);
    expect(state.medalGoal).toBe(7);
  });

  it('enforces supply lines, Hook bypass (except Enemy HQ), and Kwak wildcard combat', () => {
    const state = createToyBattleGame(
      {
        terrainId: 'castle',
        players: [{ name: 'Blue' }, { name: 'Red' }],
      },
      makeRng(2)
    );

    // Put deterministic tiles on Blue's rack
    const skully = { id: 'b_s1', kind: 'skully' as const, ownerIndex: 0 as const };
    const hook = { id: 'b_h4', kind: 'hook' as const, ownerIndex: 0 as const };
    const kwak = { id: 'b_kw', kind: 'kwak' as const, ownerIndex: 0 as const };
    state.players[0].rack = [skully, hook, kwak];

    // Turn 1: Skully can only reach bases connected to hq1 (b1, b2, b3)
    const skullyTargets = getValidTargetBaseIds(state, 0, skully);
    expect(skullyTargets.sort()).toEqual(['b1', 'b2', 'b3']);

    // Hook ignores supply line and can drop on ANY non-HQ base, but NOT enemy hq2!
    const hookTargets = getValidTargetBaseIds(state, 0, hook);
    expect(hookTargets).toContain('b7');
    expect(hookTargets).not.toContain('hq2');

    // Place enemy Roxy (7) on b1 -> Skully (1) CANNOT cover Roxy (7), but Kwak (★) CAN!
    state.baseStacks['b1'].push({
      id: 'r_roxy',
      kind: 'roxy',
      ownerIndex: 1,
    });
    expect(getValidTargetBaseIds(state, 0, skully)).not.toContain('b1');
    expect(getValidTargetBaseIds(state, 0, kwak)).toContain('b1');

    // Deploy Kwak onto Roxy (7) -> Blue now controls b1, and Red's Skully (1) CAN cover Kwak back!
    const next = deployTroop(state, kwak.id, 'b1', makeRng(3));
    expect(getTopTile(next, 'b1')?.kind).toBe('kwak');
    const redSkully = { id: 'r_s1', kind: 'skully' as const, ownerIndex: 1 as const };
    // Put a red bridge on b4 so Red connects to b1
    next.baseStacks['b7'].push({ id: 'r_7', kind: 'star', ownerIndex: 1 });
    next.baseStacks['b4'].push({ id: 'r_4', kind: 'star', ownerIndex: 1 });
    expect(getValidTargetBaseIds(next, 1, redSkully)).toContain('b1');
  });

  it('claims permanent Region Medals and handles Jumbo stack-popping + HQ Capture victory', () => {
    let state = createToyBattleGame(
      {
        terrainId: 'castle',
        players: [{ name: 'Blue' }, { name: 'Red' }],
      },
      makeRng(4)
    );

    // Region r_nw requires b1, b4, b5 (2 medals)
    state.baseStacks['b1'].push({ id: 'b_1', kind: 'star', ownerIndex: 0 });
    state.baseStacks['b4'].push({ id: 'b_4', kind: 'star', ownerIndex: 0 });
    const roxy = { id: 'b_5', kind: 'roxy' as const, ownerIndex: 0 as const };
    const jumbo = { id: 'b_j', kind: 'jumbo' as const, ownerIndex: 0 as const };
    state.players[0].rack = [roxy, jumbo];

    // Deploy Roxy on b5 -> surrounds r_nw -> claims 2 permanent medals!
    state = deployTroop(state, roxy.id, 'b5', makeRng(5));
    expect(state.claimedRegions['r_nw']).toBe(0);
    expect(state.players[0].medals).toBe(2);

    // Red draws
    state = drawTwoTroops(state);

    // Put Red troop on top of Blue troop at b8, then Blue deploys Jumbo at b5 to pop it!
    state.baseStacks['b8'].push({ id: 'b_under', kind: 'skully', ownerIndex: 0 });
    state.baseStacks['b8'].push({ id: 'r_top', kind: 'roxy', ownerIndex: 1 });
    state = deployTroop(state, jumbo.id, 'b5', makeRng(6));
    expect(state.pending?.type).toBe('jumbo_discard');
    state = resolveJumboDiscard(state, 'b8');
    // Popping Red Roxy exposed Blue's Skully underneath!
    expect(getTopTile(state, 'b8')?.id).toBe('b_under');

    // Now Blue has unbroken path hq1 -> b1 -> b5 -> b8 -> hq2! Let Blue storm hq2!
    state = drawTwoTroops(state); // Red turn
    const cap = { id: 'b_win', kind: 'skully' as const, ownerIndex: 0 as const };
    state.players[0].rack.push(cap);
    state = deployTroop(state, cap.id, 'hq2', makeRng(7));
    expect(state.winnerIndex).toBe(0);
    expect(state.winReason).toContain('HQ CAPTURED');
  });

  it('runs tactical AI turns cleanly without getting stuck', () => {
    let state = createToyBattleGame(
      {
        terrainId: 'volcano',
        players: [
          { name: 'Bot A', isAi: true },
          { name: 'Bot B', isAi: true },
        ],
      },
      makeRng(9)
    );

    for (let i = 0; i < 20 && state.winnerIndex === null; i++) {
      state = takeAiTurn(state, makeRng(100 + i));
    }
    expect(state.log.length).toBeGreaterThan(5);
  });
});
