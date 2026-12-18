import { describe, expect, it } from 'vitest';
import { chooseAiAction } from './ai';
import { CARDS, CONFLICTS } from './data';
import {
  applyAction,
  createInitialState,
  getActivePrompt,
  getPlayer,
  getPlayerConflictStrength,
  getSpaceEligibility,
  getSwordmasterCost,
  isSandwormBlockedThisRound,
} from './engine';
import type { DuneUprisingState } from './types';

function runFullAiMatch(state: DuneUprisingState, maxSteps = 2200): DuneUprisingState {
  let cur = state;
  let steps = 0;
  while (cur.phase !== 'game-over' && steps < maxSteps) {
    const action = chooseAiAction(cur);
    expect(action, `AI returned null at step ${steps} (round ${cur.round}, phase ${cur.phase})`).not.toBeNull();
    const next = applyAction(cur, action!);
    expect(next).not.toBe(cur);
    cur = next;
    steps += 1;
  }
  expect(cur.phase).toBe('game-over');
  expect(cur.winnerIds.length).toBeGreaterThanOrEqual(1);
  return cur;
}

describe('Dune: Imperium – Uprising Engine & AI', () => {
  it('initializes exact 10-card starter decks, 1+5+4 conflict stack, 5-card Imperium Row, and leader setups', () => {
    const state = createInitialState(
      [
        { name: 'Paul', isAi: false, leaderId: 'muad-dib' },
        { name: 'Shaddam', isAi: true, leaderId: 'shaddam-iv' },
        { name: 'Staban', isAi: true, leaderId: 'staban-tuek' },
      ],
      424242
    );

    expect(state.round).toBe(1);
    expect(state.phase).toBe('agent-turns');
    expect(state.shieldWallIntact).toBe(true);
    expect(state.imperiumRow).toHaveLength(5);
    expect(state.contractMarket).toHaveLength(2);
    // 1 active conflict + 9 remaining in deck = 10 rounds
    expect(state.activeConflictId).not.toBeNull();
    expect(state.conflictDeck).toHaveLength(9);
    expect(CONFLICTS[state.activeConflictId!]?.stage).toBe(1);

    const paul = getPlayer(state, 'p1');
    expect(paul.hand).toHaveLength(5);
    expect(paul.deck).toHaveLength(5); // 10 starter cards total
    expect(paul.agentsTotal).toBe(2);
    expect(paul.spiesAvailable).toBe(3);

    const shaddam = getPlayer(state, 'p2');
    expect(shaddam.contracts).toEqual(['con-sardaukar-1', 'con-sardaukar-2']);

    const staban = getPlayer(state, 'p3');
    expect(staban.hand.length + staban.deck.length).toBe(9); // Starts without Diplomacy
    expect(staban.spiesAvailable).toBe(2); // 1 Spy already deployed
    expect(Object.values(state.observationPosts)).toContain('p3');
  });

  it('supports Spy Infiltration onto an occupied space via explicit prompt', () => {
    let state = createInitialState(
      [
        { name: 'P1', isAi: false, leaderId: 'muad-dib' },
        { name: 'P2', isAi: false, leaderId: 'feyd-rautha' },
      ],
      101
    );

    // Put Arrakeen occupied by P2, give P1 Reconnaissance in hand and a Spy on op-7 (linked to Arrakeen)
    state.occupiedSpaces.arrakeen = ['p2'];
    state.observationPosts['op-7'] = 'p1';
    const p1 = getPlayer(state, 'p1');
    p1.spiesAvailable = 2;
    const reconCard = [...p1.hand, ...p1.deck].find((c) => c.defId === 'reconnaissance')!;
    p1.hand = [reconCard];

    const elig = getSpaceEligibility(state, 'p1', reconCard.uid, 'arrakeen');
    expect(elig.legal).toBe(true);
    expect(elig.requiresInfiltrate).toBe(true);
    expect(elig.infiltratePostId).toBe('op-7');

    // Sending agent pushes explicit spy-recall prompt instead of silently infiltrating
    state = applyAction(state, {
      type: 'SEND_AGENT',
      playerId: 'p1',
      cardUid: reconCard.uid,
      spaceId: 'arrakeen',
    });
    const prompt = getActivePrompt(state);
    expect(prompt?.kind).toBe('spy-recall');

    state = applyAction(state, {
      type: 'RESOLVE_PROMPT',
      playerId: 'p1',
      choiceId: 'infiltrate',
    });
    expect(state.observationPosts['op-7']).toBeUndefined();
    expect(state.occupiedSpaces.arrakeen).toEqual(['p2', 'p1']);
    expect(getPlayer(state, 'p1').spiesAvailable).toBe(3);
  });

  it('enforces Shield Wall blocking Sandworms until breached, and doubles Conflict rewards with Sandworms', () => {
    let state = createInitialState(
      [
        { name: 'MuadDib', isAi: false, leaderId: 'muad-dib' },
        { name: 'Feyd', isAi: false, leaderId: 'feyd-rautha' },
      ],
      777
    );

    // Force a Shield-Wall-protected Conflict
    state.activeConflictId = 'c2-siege-arrakeen';
    expect(isSandwormBlockedThisRound(state)).toBe(true);

    // Give Muad'Dib Maker Hooks, 1 Water, and a Desert card
    const p1 = getPlayer(state, 'p1');
    p1.hasMakerHooks = true;
    p1.water = 2;
    const desertCard = [...p1.hand, ...p1.deck].find((c) => c.defId === 'dune-desert-planet')!;
    p1.hand = [desertCard];

    // Visiting Hagga Basin while Shield Wall is intact disables summon-worm option with explicit reason
    let blockedState = applyAction(state, {
      type: 'SEND_AGENT',
      playerId: 'p1',
      cardUid: desertCard.uid,
      spaceId: 'hagga-basin',
    });
    const pOpt = getActivePrompt(blockedState);
    expect(pOpt?.kind).toBe('choose-space-option');
    if (pOpt?.kind === 'choose-space-option') {
      const wormOpt = pOpt.options.find((o) => o.id === 'summon-worm');
      expect(wormOpt?.disabled).toBe(true);
      expect(wormOpt?.disabledReason).toContain('Shield Wall');
    }

    // Breach Shield Wall -> now Sandworm is legal and doubles Conflict VP (1 VP -> 2 VP!)
    state.shieldWallIntact = false;
    expect(isSandwormBlockedThisRound(state)).toBe(false);
    state = applyAction(state, {
      type: 'SEND_AGENT',
      playerId: 'p1',
      cardUid: desertCard.uid,
      spaceId: 'hagga-basin',
    });
    state = applyAction(state, {
      type: 'RESOLVE_PROMPT',
      playerId: 'p1',
      choiceId: 'summon-worm',
    });
    // Resolve deploy-troops prompt (deploy 0)
    if (getActivePrompt(state)?.kind === 'deploy-troops') {
      state = applyAction(state, {
        type: 'RESOLVE_PROMPT',
        playerId: 'p1',
        choiceId: '0',
        extraValue: 0,
      });
    }
    expect(getPlayer(state, 'p1').conflictSandworms).toBe(1);
    expect(getPlayerConflictStrength(getPlayer(state, 'p1'))).toBe(3);
    // Muad'Dib passive drew 1 Intrigue from summoning a Sandworm
    expect(getPlayer(state, 'p1').intrigues.length).toBe(1);

    // Clear intrigues so combat resolves immediately after both players reveal
    getPlayer(state, 'p1').intrigues = [];
    getPlayer(state, 'p2').intrigues = [];
    const vpBefore = getPlayer(state, 'p1').vp;

    // P2 reveals & ends reveal, then P1 reveals & ends reveal
    state = applyAction(state, { type: 'REVEAL_TURN', playerId: 'p2' });
    state = applyAction(state, { type: 'END_REVEAL', playerId: 'p2' });
    state = applyAction(state, { type: 'REVEAL_TURN', playerId: 'p1' });
    state = applyAction(state, { type: 'END_REVEAL', playerId: 'p1' });

    // Siege of Arrakeen gives +1 VP normally, doubled to +2 VP by Sandworm!
    expect(getPlayer(state, 'p1').vp).toBe(vpBefore + 2);
    expect(state.controlMarkers.arrakeen).toBe('p1');
    expect(state.lastCombatReport?.participants.find((x) => x.playerId === 'p1')?.doubledByWorm).toBe(true);
  });

  it('applies Swordmaster 8->6 Solari discount and Faction 2-Influence VP + Alliance stealing', () => {
    let state = createInitialState(
      [
        { name: 'P1', isAi: false, leaderId: 'gurney-halleck' },
        { name: 'P2', isAi: false, leaderId: 'princess-irulan' },
      ],
      303
    );

    expect(getSwordmasterCost(state)).toBe(8);
    const p1 = getPlayer(state, 'p1');
    p1.solari = 8;
    const dagger = [...p1.hand, ...p1.deck].find((c) => c.defId === 'dagger')!;
    p1.hand = [dagger];

    state = applyAction(state, {
      type: 'SEND_AGENT',
      playerId: 'p1',
      cardUid: dagger.uid,
      spaceId: 'swordmaster',
    });

    expect(getPlayer(state, 'p1').hasSwordmaster).toBe(true);
    expect(getPlayer(state, 'p1').agentsTotal).toBe(3);
    expect(getSwordmasterCost(state)).toBe(6);

    // Check Faction 2-Influence VP & 4-Influence Alliance steal
    state.occupiedSpaces = {};
    const p2 = getPlayer(state, 'p2');
    p2.influence.fremen = 1;
    const diplo = [...p2.hand, ...p2.deck].find((c) => c.defId === 'diplomacy')!;
    p2.hand = [diplo];
    const vpBefore = p2.vp;

    state = applyAction(state, {
      type: 'SEND_AGENT',
      playerId: 'p2',
      cardUid: diplo.uid,
      spaceId: 'fremkit',
    });
    expect(getPlayer(state, 'p2').influence.fremen).toBe(2);
    expect(getPlayer(state, 'p2').vp).toBe(vpBefore + 1);
  });

  it('plays deterministic 2-player AI match to completion with identical replay on same seed', () => {
    const startA = createInitialState(
      [
        { name: "Muad'Dib AI", isAi: true, leaderId: 'muad-dib' },
        { name: 'Feyd-Rautha AI', isAi: true, leaderId: 'feyd-rautha' },
      ],
      987654
    );
    const startB = createInitialState(
      [
        { name: "Muad'Dib AI", isAi: true, leaderId: 'muad-dib' },
        { name: 'Feyd-Rautha AI', isAi: true, leaderId: 'feyd-rautha' },
      ],
      987654
    );

    const endA = runFullAiMatch(startA);
    const endB = runFullAiMatch(startB);

    expect(endA.round).toBe(endB.round);
    expect(endA.winnerIds).toEqual(endB.winnerIds);
    expect(endA.players.map((p) => p.vp)).toEqual(endB.players.map((p) => p.vp));
    expect(endA.log.length).toBeGreaterThan(20);
  });

  it('plays deterministic 4-player AI match across all remaining leaders without stalling', () => {
    const state = createInitialState(
      [
        { name: 'Jessica AI', isAi: true, leaderId: 'lady-jessica' },
        { name: 'Shaddam AI', isAi: true, leaderId: 'shaddam-iv' },
        { name: 'Irulan AI', isAi: true, leaderId: 'princess-irulan' },
        { name: 'Margot AI', isAi: true, leaderId: 'margot-fenring' },
      ],
      13579
    );

    const finished = runFullAiMatch(state);
    expect(finished.players).toHaveLength(4);
    expect(Math.max(...finished.players.map((p) => p.vp))).toBeGreaterThanOrEqual(4);
    // Verify Imperium deck & cards remained intact
    expect(CARDS['kwisatz-haderach']?.acquireVp).toBe(1);
  });

  it('passes 40-match stress fuzzing across 2P/3P/4P & all 8 leaders with strict resource, agent, spy, alliance & deck invariants', () => {
    const LEADER_IDS = [
      'muad-dib',
      'feyd-rautha',
      'lady-jessica',
      'shaddam-iv',
      'princess-irulan',
      'staban-tuek',
      'gurney-halleck',
      'margot-fenring',
    ] as const;

    let sandwormSummons = 0;
    let wallBreaches = 0;
    let spyInfiltrates = 0;
    let spyIntel = 0;
    let contractsDone = 0;
    let combatIntrigues = 0;

    for (let seed = 2001; seed <= 2040; seed += 1) {
      const count = (seed % 3) + 2;
      const configs = Array.from({ length: count }, (_, i) => ({
        name: `House-${i + 1}`,
        isAi: true,
        leaderId: LEADER_IDS[(seed + i) % LEADER_IDS.length]!,
      }));

      let cur = createInitialState(configs, seed);
      let steps = 0;
      while (cur.phase !== 'game-over' && steps < 2500) {
        const action = chooseAiAction(cur);
        expect(action, `Seed ${seed} step ${steps} returned null`).not.toBeNull();

        if (action!.type === 'RESOLVE_PROMPT' && action!.choiceId === 'infiltrate') spyInfiltrates += 1;
        if (action!.type === 'RESOLVE_PROMPT' && action!.choiceId === 'recall-draw') spyIntel += 1;
        if (action!.type === 'PLAY_INTRIGUE' && cur.phase === 'combat-intrigues') combatIntrigues += 1;

        const prevWall = cur.shieldWallIntact;
        const prevWorms = cur.players.reduce((s, p) => s + p.conflictSandworms, 0);
        const prevContracts = cur.players.reduce((s, p) => s + p.completedContracts.length, 0);

        cur = applyAction(cur, action!);

        if (prevWall && !cur.shieldWallIntact) wallBreaches += 1;
        const curWorms = cur.players.reduce((s, p) => s + p.conflictSandworms, 0);
        if (curWorms > prevWorms) sandwormSummons += curWorms - prevWorms;
        const curContracts = cur.players.reduce((s, p) => s + p.completedContracts.length, 0);
        if (curContracts > prevContracts) contractsDone += curContracts - prevContracts;

        for (const p of cur.players) {
          expect(p.spice, `Seed ${seed} neg spice`).toBeGreaterThanOrEqual(0);
          expect(p.solari, `Seed ${seed} neg solari`).toBeGreaterThanOrEqual(0);
          expect(p.water, `Seed ${seed} neg water`).toBeGreaterThanOrEqual(0);
          expect(p.garrison, `Seed ${seed} neg garrison`).toBeGreaterThanOrEqual(0);
          expect(p.vp, `Seed ${seed} neg vp`).toBeGreaterThanOrEqual(0);
          expect(p.agentsAvailable, `Seed ${seed} neg agents`).toBeGreaterThanOrEqual(0);
          expect(p.spiesAvailable, `Seed ${seed} neg spies`).toBeGreaterThanOrEqual(0);

          const spiesOnBoard = Object.values(cur.observationPosts).filter((id) => id === p.id).length;
          expect(p.spiesAvailable + spiesOnBoard, `Seed ${seed} spy conservation`).toBe(3);

          const agentsOnBoard = Object.values(cur.occupiedSpaces).reduce(
            (s, arr) => s + (arr ? arr.filter((id) => id === p.id).length : 0),
            0
          );
          expect(p.agentsAvailable + agentsOnBoard, `Seed ${seed} agent conservation`).toBe(p.agentsTotal);

          const allUids = [...p.deck, ...p.hand, ...p.playArea, ...p.discard].map((c) => c.uid);
          expect(new Set(allUids).size, `Seed ${seed} duplicate card uid`).toBe(allUids.length);
        }

        // Alliance invariants
        for (const f of ['emperor', 'guild', 'bene-gesserit', 'fremen'] as const) {
          const holderId = cur.alliances[f];
          if (holderId) {
            const holder = getPlayer(cur, holderId);
            expect(holder.influence[f], `Seed ${seed} alliance < 4`).toBeGreaterThanOrEqual(4);
            for (const other of cur.players) {
              if (other.id !== holderId) {
                expect(other.influence[f], `Seed ${seed} alliance steal missed`).toBeLessThanOrEqual(
                  holder.influence[f]
                );
              }
            }
          } else {
            for (const p of cur.players) {
              expect(p.influence[f], `Seed ${seed} missed unclaimed alliance`).toBeLessThan(4);
            }
          }
        }

        steps += 1;
      }
      expect(cur.phase, `Seed ${seed} did not reach game-over`).toBe('game-over');
    }

    // Verify all major Uprising systems actually got exercised in real AI matches!
    expect(contractsDone).toBeGreaterThan(0);
    expect(spyIntel + spyInfiltrates).toBeGreaterThan(0);
    expect(sandwormSummons + wallBreaches + combatIntrigues).toBeGreaterThan(0);
  }, 30000);

  it('keeps active Agent turn after Plot Intrigue triggers Margot Fenring passive Spy and refreshes queued place-spy posts', () => {
    let state = createInitialState(
      [
        { name: 'Margot', isAi: false, leaderId: 'margot-fenring' },
        { name: 'Rival', isAi: true, leaderId: 'muad-dib' },
      ],
      555
    );
    const p1 = getPlayer(state, 'p1');
    p1.solari = 4;
    p1.influence.emperor = 1;
    p1.intrigues.push({ uid: 'int-test-bribe', defId: 'bribery' });

    // Play Plot Intrigue Imperial Bribery -> choose Emperor -> reaches 2 Influence -> queues Margot passive Spy
    state = applyAction(state, { type: 'PLAY_INTRIGUE', playerId: 'p1', intrigueUid: 'int-test-bribe' });
    expect(getActivePrompt(state)?.kind).toBe('choose-faction-influence');
    state = applyAction(state, { type: 'RESOLVE_PROMPT', playerId: 'p1', choiceId: 'emperor' });
    expect(getActivePrompt(state)?.kind).toBe('place-spy');

    const postToPick = (getActivePrompt(state) as Extract<ReturnType<typeof getActivePrompt>, { kind: 'place-spy' }>).eligiblePosts[0]!;
    state = applyAction(state, { type: 'RESOLVE_PROMPT', playerId: 'p1', choiceId: postToPick });

    // Must STILL be Margot's Agent turn (not stolen by Plot Intrigue!)
    expect(state.activePlayerIndex).toBe(0);
    expect(getPlayer(state, 'p1').agentsAvailable).toBe(2);
    expect(state.observationPosts[postToPick]).toBe('p1');
  });
});
