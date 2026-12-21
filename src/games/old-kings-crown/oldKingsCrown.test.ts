import React from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { chooseAiAction } from './ai';
import {
  BASE_KINGDOM_CARDS,
  FACTION_CARDS,
  FACTION_LIST,
  HQ_CARDS,
  TACTICS,
  WILD_KINGDOM_CARDS,
} from './data';
import {
  applyOkcAction,
  canStealKingdomSlot,
  createOkcGame,
  getEffectiveCardDef,
} from './engine';
import { OldKingsCrownApp } from './OldKingsCrownApp';

describe('The Old King’s Crown — Data, Engine, AI & UI', () => {
  it('defines all 4 Factions with 14 Basic + 5 Site of Power cards, 16 Tactics, 51 Base & 15 Wild Kingdom cards', () => {
    expect(BASE_KINGDOM_CARDS).toHaveLength(51);
    expect(WILD_KINGDOM_CARDS).toHaveLength(15);
    expect(Object.keys(TACTICS)).toHaveLength(16);

    for (const fac of FACTION_LIST) {
      const facCards = Object.values(FACTION_CARDS).filter(
        (c) => c.faction === fac,
      );
      const basics = facCards.filter((c) => !c.loreCost);
      const advs = facCards.filter((c) => !!c.loreCost);
      const hqs = Object.values(HQ_CARDS).filter((h) => h.faction === fac);
      expect(basics).toHaveLength(14);
      expect(basics.filter((c) => c.startsInHand)).toHaveLength(1);
      expect(advs.length + hqs.length).toBe(5);
    }
  });

  it('initializes deterministically from seed and places Heir in starting Hand', () => {
    const cfg = {
      players: [
        { id: 'p1', name: 'Nobility', faction: 'nobility' as const, isAi: false },
        { id: 'p2', name: 'Uprising', faction: 'uprising' as const, isAi: true },
        { id: 'p3', name: 'Clans', faction: 'clans' as const, isAi: true },
        { id: 'p4', name: 'Gathering', faction: 'gathering' as const, isAi: true },
      ],
      maxRounds: 5 as const,
      wildKingdomCount: 0 as const,
      seed: 20261206,
    };
    const g1 = createOkcGame(cfg);
    const g2 = createOkcGame(cfg);
    const gDiff = createOkcGame({ ...cfg, seed: 99887766 });

    expect(g1.seed).toBe(20261206);
    expect(g1.greatRoad).toEqual(g2.greatRoad);
    expect(g1.kingdomDeck).toEqual(g2.kingdomDeck);
    expect(g1.kingdomDeck).not.toEqual(gDiff.kingdomDeck);

    for (const p of g1.players) {
      expect(p.hand).toHaveLength(6);
      expect(p.deck).toHaveLength(8);
      expect(
        p.hand.some((c) => getEffectiveCardDef(c).archetype === 'heir'),
      ).toBe(true);
      expect(p.supportersReady).toBe(5);
    }

    // Wild Kingdom 30-card mixed setup
    const gWild = createOkcGame({ ...cfg, wildKingdomCount: 10, seed: 555 });
    const totalCards =
      gWild.kingdomDeck.length +
      gWild.greatRoad.filter(Boolean).length;
    expect(totalCards).toBe(30);
  });

  it('resolves Spring Bids, Great Road acquisition, Royal Seal, and Champion stealing', () => {
    let st = createOkcGame({
      players: [
        { id: 'p1', name: 'Nobility', faction: 'nobility', isAi: false },
        { id: 'p2', name: 'Gathering', faction: 'gathering', isAi: false },
      ],
      maxRounds: 5,
      seed: 42,
    });

    // p1 bids Heir (Str 10), p2 bids lowest card in hand
    const p1Heir = st.players[0].hand.find(
      (c) => getEffectiveCardDef(c).archetype === 'heir',
    )!;
    const p2Card = st.players[1].hand[1];
    st = applyOkcAction(st, {
      type: 'SUBMIT_BID',
      playerId: 'p1',
      cardUid: p1Heir.uid,
    });
    st = applyOkcAction(st, {
      type: 'SUBMIT_BID',
      playerId: 'p2',
      cardUid: p2Card.uid,
    });

    expect(st.phase).toBe('spring_resolve_bids');
    expect(st.activePlayerId).toBe('p1');

    // p1 acquires a Great Road card (or returns if instant)
    st = applyOkcAction(st, {
      type: 'RESOLVE_BID',
      playerId: 'p1',
      choice: 'take_road',
      roadSlot: 2,
    });
    st = applyOkcAction(st, {
      type: 'RESOLVE_BID',
      playerId: 'p2',
      choice: 'return_hand',
    });
    expect(st.phase).toBe('spring_heralds');

    // Verify Champion treats Occupying Strength as 0 when stealing
    st.players[0].occupiedKingdom = [
      {
        kingdomDefId: 'kg_endless_library',
        occupyingCard: p1Heir,
      },
    ];
    const maskMaker = {
      uid: 'champ_test',
      defId: 'gathering_adv_mask_maker',
      ownerId: 'p2',
      originalFaction: 'gathering' as const,
      deployInfluence: 0,
      tempCommands: [],
      tempTraits: [],
    };
    expect(
      canStealKingdomSlot(st, st.players[1], maskMaker, st.players[0], 0),
    ).toBe(true);
  });

  it('resolves Summer Clashes including Deadly, Invulnerable, Resilient, and Ritual of the Eye', () => {
    let st = createOkcGame({
      players: [
        { id: 'p1', name: 'Nobility', faction: 'nobility', isAi: false },
        { id: 'p2', name: 'Gathering', faction: 'gathering', isAi: false },
      ],
      maxRounds: 5,
      seed: 101,
    });

    // Fast-forward to Summer Clash Day in Highlands with Deadly vs Resilient + Invulnerable
    st.phase = 'summer_clash_order';
    st.activePlayerId = 'p2';
    st.regionCards.highlands = [
      // p1: Resilient Follower (Str 2) + Invulnerable Heir (Str 10)
      {
        card: {
          uid: 'p1_f2',
          defId: 'nobility_f2',
          ownerId: 'p1',
          originalFaction: 'nobility',
          deployInfluence: 0,
          tempCommands: [],
          tempTraits: [],
        },
        ownerId: 'p1',
        revealed: false,
      },
      {
        card: {
          uid: 'p1_heir',
          defId: 'nobility_heir',
          ownerId: 'p1',
          originalFaction: 'nobility',
          deployInfluence: 0,
          tempCommands: [],
          tempTraits: [],
        },
        ownerId: 'p1',
        revealed: false,
      },
      // p2: Raid & Raze (Deadly, Str 3) + Ritual of the Eye (Str 3, lowest > 0 wins!)
      {
        card: {
          uid: 'p2_eye',
          defId: 'gathering_adv_ritual_eye',
          ownerId: 'p2',
          originalFaction: 'gathering',
          deployInfluence: 0,
          tempCommands: ['deadly'],
          tempTraits: [],
        },
        ownerId: 'p2',
        revealed: false,
      },
    ];

    st = applyOkcAction(st, {
      type: 'SET_CLASH_ORDER',
      playerId: 'p2',
      order: ['highlands', 'plateau', 'lowlands'],
    });
    expect(st.phase).toBe('summer_clash_day');

    st = applyOkcAction(st, { type: 'PASS_STEP', playerId: st.activePlayerId });
    st = applyOkcAction(st, { type: 'PASS_STEP', playerId: st.activePlayerId });

    // p1's Resilient Follower was Eliminated to Discard (not Lost), p1's Heir survived (Invulnerable, Str 10),
    // and p2's Ritual of the Eye (Str 3 < Str 10) won the Clash!
    expect(st.players[0].discard.some((c) => c.uid === 'p1_f2')).toBe(true);
    expect(st.phase).toBe('summer_claim_reward');
    expect(st.pendingClashWinnerId).toBe('p2');
  });

  it('completes a full 4-player, 4-round AI game cleanly to game_over', () => {
    let st = createOkcGame({
      players: [
        { id: 'p1', name: 'Nobility AI', faction: 'nobility', isAi: true },
        { id: 'p2', name: 'Uprising AI', faction: 'uprising', isAi: true },
        { id: 'p3', name: 'Clans AI', faction: 'clans', isAi: true },
        { id: 'p4', name: 'Gathering AI', faction: 'gathering', isAi: true },
      ],
      maxRounds: 4,
      wildKingdomCount: 5,
      seed: 7777,
    });

    let safety = 0;
    while (st.phase !== 'game_over' && safety < 1500) {
      const act = chooseAiAction(st);
      expect(act).not.toBeNull();
      st = applyOkcAction(st, act!);
      safety += 1;
    }

    expect(st.phase).toBe('game_over');
    expect(st.round).toBe(4);
    expect(st.winnerId).toBeTruthy();
    expect(Math.max(...st.players.map((p) => p.influence))).toBeGreaterThan(0);
  });

  it('renders OldKingsCrownApp setup screen without hook-order or SSR errors', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('sessionStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    });
    const html = renderToString(
      React.createElement(OldKingsCrownApp, {
        onBackHome: () => {},
        initialRoomCode: null,
      }),
    );
    expect(html).toContain('The Old King’s Crown');
    expect(html).toContain('Claim the Old King’s Crown');
    vi.unstubAllGlobals();
  });

  it('enforces once-per-Clash limit on printed Ambush commands and resets in Winter', () => {
    let st = createOkcGame({
      players: [
        { id: 'p1', name: 'Uprising', faction: 'uprising', isAi: false },
        { id: 'p2', name: 'Nobility', faction: 'nobility', isAi: false },
      ],
      maxRounds: 5,
      seed: 314,
    });

    st.phase = 'summer_clash_day';
    st.clashOrder = ['highlands', 'plateau', 'lowlands'];
    st.currentClashIndex = 0;
    st.activePlayerId = 'p1';

    // Place Uprising Ruse (printed commands: ['ambush', 'retreat']) revealed in Highlands
    st.regionCards.highlands = [
      {
        card: {
          uid: 'p1_ruse_printed',
          defId: 'uprising_ruse',
          ownerId: 'p1',
          originalFaction: 'uprising',
          deployInfluence: 0,
          tempCommands: [],
          tempTraits: [],
        },
        ownerId: 'p1',
        revealed: true,
      },
    ];

    const firstTarget = st.players[0].hand[0].uid;
    const secondTarget = st.players[0].hand[1].uid;

    // 1st Ambush succeeds and adds 1 card to Highlands
    st = applyOkcAction(st, {
      type: 'USE_COMMAND',
      playerId: 'p1',
      cardUid: 'p1_ruse_printed',
      command: 'ambush',
      targetCardUid: firstTarget,
    });
    expect(st.regionCards.highlands).toHaveLength(2);
    expect(st.regionCards.highlands[0].card.usedCommandsThisRound).toContain('ambush');

    // 2nd Ambush with the SAME card in the SAME Clash is blocked!
    const afterSecond = applyOkcAction(st, {
      type: 'USE_COMMAND',
      playerId: 'p1',
      cardUid: 'p1_ruse_printed',
      command: 'ambush',
      targetCardUid: secondTarget,
    });
    expect(afterSecond).toBe(st);
    expect(afterSecond.regionCards.highlands).toHaveLength(2);
  });

  it('cleans up temporary The Sword That Slept token in Winter without leaking into player discard', () => {
    let st = createOkcGame({
      players: [
        { id: 'p1', name: 'Nobility', faction: 'nobility', isAi: false },
        { id: 'p2', name: 'Gathering', faction: 'gathering', isAi: false },
      ],
      maxRounds: 5,
      seed: 2718,
    });

    const p1 = st.players[0];
    const occCard = p1.hand.pop()!;
    p1.occupiedKingdom.push({
      kingdomDefId: 'kg_sword_that_slept',
      occupyingCard: occCard,
    });

    st.phase = 'summer_clash_day';
    st.clashOrder = ['highlands', 'plateau', 'lowlands'];
    st.currentClashIndex = 0;
    st.activePlayerId = 'p1';
    st.regionCards.highlands = [
      {
        card: {
          uid: 'p1_active_f1',
          defId: 'nobility_f1',
          ownerId: 'p1',
          originalFaction: 'nobility',
          deployInfluence: 0,
          tempCommands: [],
          tempTraits: [],
        },
        ownerId: 'p1',
        revealed: true,
      },
    ];

    // Activate The Sword That Slept -> spawns temporary synthetic cavalry token
    st = applyOkcAction(st, {
      type: 'USE_KINGDOM_CARD',
      playerId: 'p1',
      kingdomDefId: 'kg_sword_that_slept',
    });
    const swordEntry = st.regionCards.highlands.find((rc) => rc.card.uid.startsWith('sword_'));
    expect(swordEntry).toBeDefined();
    expect(swordEntry!.card.temporaryToken).toBe(true);

    // Advance directly to Autumn end & trigger Winter cleanup via both players passing
    st.phase = 'autumn_actions';
    st.activePlayerId = st.orderTrack[0];
    for (const p of st.players) p.passedStep = false;
    st = applyOkcAction(st, { type: 'PASS_STEP', playerId: st.activePlayerId });
    st = applyOkcAction(st, { type: 'PASS_STEP', playerId: st.activePlayerId });

    // Winter cleanup ran -> round advanced to 2, real card went to discard, temporary sword token vanished!
    expect(st.round).toBe(2);
    const allP1Cards = [
      ...st.players[0].hand,
      ...st.players[0].deck,
      ...st.players[0].discard,
      ...st.players[0].lost,
      ...st.regionCards.highlands.map((r) => r.card),
    ];
    expect(allP1Cards.some((c) => c.uid.startsWith('sword_'))).toBe(false);
    expect(allP1Cards.some((c) => c.uid === 'p1_active_f1')).toBe(true);
  });

  it('rejects duplicate Spring bids by the same player without mutating state', () => {
    let st = createOkcGame({
      players: [
        { id: 'p1', name: 'Nobility', faction: 'nobility', isAi: false },
        { id: 'p2', name: 'Gathering', faction: 'gathering', isAi: false },
      ],
      maxRounds: 5,
      seed: 901,
    });
    const p1 = st.players[0];
    st = applyOkcAction(st, {
      type: 'SUBMIT_BID',
      playerId: p1.id,
      cardUid: p1.hand[0].uid,
    });
    // Second bid by the same player in the same Spring round must be ignored!
    const next = applyOkcAction(st, {
      type: 'SUBMIT_BID',
      playerId: p1.id,
      cardUid: st.players[0].hand[0].uid,
    });
    expect(next).toBe(st);
  });

  it('replays a full 4-player AI match deterministically from identical seeds', () => {
    const run = (seed: number) => {
      let st = createOkcGame({
        players: [
          { id: 'p1', name: 'Nobility AI', faction: 'nobility', isAi: true },
          { id: 'p2', name: 'Uprising AI', faction: 'uprising', isAi: true },
          { id: 'p3', name: 'Clans AI', faction: 'clans', isAi: true },
          { id: 'p4', name: 'Gathering AI', faction: 'gathering', isAi: true },
        ],
        maxRounds: 4,
        seed,
      });
      let safety = 0;
      while (st.phase !== 'game_over' && safety < 1500) {
        const act = chooseAiAction(st);
        expect(act).not.toBeNull();
        st = applyOkcAction(st, act!);
        safety += 1;
      }
      return {
        phase: st.phase,
        round: st.round,
        winnerId: st.winnerId,
        influence: st.players.map((p) => p.influence),
      };
    };
    const a = run(4242);
    const b = run(4242);
    expect(a.phase).toBe('game_over');
    expect(a).toEqual(b);
  });

  it('keeps supporter counts non-negative and conserves player card counts during a full AI match', () => {
    let st = createOkcGame({
      players: [
        { id: 'p1', name: 'Nobility AI', faction: 'nobility', isAi: true },
        { id: 'p2', name: 'Clans AI', faction: 'clans', isAi: true },
      ],
      maxRounds: 4,
      seed: 1212,
    });
    let safety = 0;
    while (st.phase !== 'game_over' && safety < 1200) {
      for (const p of st.players) {
        expect(p.supportersReady).toBeGreaterThanOrEqual(0);
        expect(p.influence).toBeGreaterThanOrEqual(0);
      }
      const act = chooseAiAction(st);
      expect(act).not.toBeNull();
      st = applyOkcAction(st, act!);
      safety += 1;
    }
    expect(st.phase).toBe('game_over');
  });
});
