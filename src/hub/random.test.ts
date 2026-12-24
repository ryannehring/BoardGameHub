import { describe, expect, it } from 'vitest';
import {
  createSeededRng,
  formatSeed,
  generateCryptoSeed,
  nextStateRandom,
  resolveGameSeed,
  shuffleArray,
  stepMulberry32,
} from './random';
import { createArnakGame } from '../games/lost-ruins-of-arnak/engine/arnakEngine';
import { createHothGame, SCENARIOS } from '../games/battle-of-hoth/hothEngine';
import { createGame as createWonderlandsGame } from '../games/wonderlands-war/engine';
import { createCobGame } from '../games/castles-of-burgundy/cobEngine';
import { createPuertoRicoGame } from '../games/puerto-rico/puertoRicoEngine';
import { createDrillersGame } from '../games/drillers/engine';
import { createGame as createSpiritIslandGame } from '../games/spirit-island/engine/gameEngine';
import { createStarWarsDeckGame } from '../games/star-wars-deckbuilding/engine';
import { createTagTeamGame } from '../games/tag-team/tagTeamEngine';
import { createToyBattleGame } from '../games/toy-battle/toyBattleEngine';
import { createWotrGame } from '../games/war-of-the-ring/wotrEngine';
import { createOkcGame } from '../games/old-kings-crown/engine';

describe('Hub cryptographic seed & deterministic PRNG across all 10 games', () => {
  it('generates valid non-zero 32-bit unsigned cryptographic seeds with high entropy', () => {
    const seeds = new Set<number>();
    for (let i = 0; i < 32; i++) {
      const s = generateCryptoSeed();
      expect(Number.isInteger(s)).toBe(true);
      expect(s).toBeGreaterThanOrEqual(1);
      expect(s).toBeLessThanOrEqual(0xffffffff);
      seeds.add(s);
    }
    expect(seeds.size).toBeGreaterThan(28);
  });

  it('resolves numeric, #prefixed, hex, and text seeds deterministically', () => {
    expect(resolveGameSeed(424242)).toBe(424242);
    expect(resolveGameSeed('#424242')).toBe(424242);
    expect(resolveGameSeed('arnak-expedition')).toBe(resolveGameSeed('arnak-expedition'));
    expect(resolveGameSeed('arnak-expedition')).not.toBe(resolveGameSeed('arnak-temple'));
    expect(formatSeed(123456789)).toBe('123456789');
  });

  it('gives long typed numbers seeds of their own', () => {
    const typed = ['1'.repeat(27), '9'.repeat(30), '7'.repeat(300), '12345678901234567890', '12345678901234567891'];
    expect(new Set(typed.map(resolveGameSeed)).size).toBe(typed.length);
    expect(resolveGameSeed('9007199254740991')).toBe(4294967295);
  });

  it('produces identical sequences from createSeededRng, nextStateRandom, and stepMulberry32', () => {
    const seeded = createSeededRng(987654321);
    const holder = { seed: 987654321, rng: 987654321 };
    let stepState = 987654321;
    for (let i = 0; i < 20; i++) {
      const expected = seeded.next();
      expect(nextStateRandom(holder)).toBe(expected);
      const step = stepMulberry32(stepState);
      expect(step.value).toBe(expected);
      stepState = step.state;
    }
    expect(holder.rng).toBe(seeded.getState());
    expect(stepState).toBe(seeded.getState());

    const deck = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const r1 = createSeededRng(777);
    const r2 = createSeededRng(777);
    const r3 = createSeededRng(888);
    expect(shuffleArray(deck, () => r1.next())).toEqual(shuffleArray(deck, () => r2.next()));
    expect(shuffleArray(deck, () => r1.next())).not.toEqual(shuffleArray(deck, () => r3.next()));
  });

  it('proves deterministic replay on same seed & distinct setups on different seeds for all 10 games', () => {
    const SEED_A = 135792468;
    const SEED_B = 975318642;

    // 1. Lost Ruins of Arnak
    const arnakA1 = createArnakGame({
      players: [
        { name: 'Red', color: 'red', isAi: false },
        { name: 'Blue', color: 'blue', isAi: true },
      ],
      seed: SEED_A,
    });
    const arnakA2 = createArnakGame({
      players: [
        { name: 'Red', color: 'red', isAi: false },
        { name: 'Blue', color: 'blue', isAi: true },
      ],
      seed: SEED_A,
    });
    const arnakB = createArnakGame({
      players: [
        { name: 'Red', color: 'red', isAi: false },
        { name: 'Blue', color: 'blue', isAi: true },
      ],
      seed: SEED_B,
    });
    expect(arnakA1.seed).toBe(SEED_A);
    expect(arnakA1.board.itemDeck).toEqual(arnakA2.board.itemDeck);
    expect(arnakA1.board.itemDeck).not.toEqual(arnakB.board.itemDeck);

    // 2. Battle of Hoth
    const hothA1 = createHothGame({
      scenarioId: SCENARIOS[0].id,
      rebelName: 'Rebels',
      empireName: 'Empire',
      aiSide: 'empire',
      seed: SEED_A,
    });
    const hothA2 = createHothGame({
      scenarioId: SCENARIOS[0].id,
      rebelName: 'Rebels',
      empireName: 'Empire',
      aiSide: 'empire',
      seed: SEED_A,
    });
    const hothB = createHothGame({
      scenarioId: SCENARIOS[0].id,
      rebelName: 'Rebels',
      empireName: 'Empire',
      aiSide: 'empire',
      seed: SEED_B,
    });
    expect(hothA1.seed).toBe(SEED_A);
    expect(hothA1.players[0].hand).toEqual(hothA2.players[0].hand);
    expect(hothA1.players[0].deck).not.toEqual(hothB.players[0].deck);

    // 3. Wonderland's War
    const wwA1 = createWonderlandsGame({
      players: [
        { name: 'Alice', faction: 'alice', ai: false },
        { name: 'Hatter', faction: 'hatter', ai: true },
      ],
      seed: SEED_A,
    });
    const wwA2 = createWonderlandsGame({
      players: [
        { name: 'Alice', faction: 'alice', ai: false },
        { name: 'Hatter', faction: 'hatter', ai: true },
      ],
      seed: SEED_A,
    });
    const wwB = createWonderlandsGame({
      players: [
        { name: 'Alice', faction: 'alice', ai: false },
        { name: 'Hatter', faction: 'hatter', ai: true },
      ],
      seed: SEED_B,
    });
    expect(wwA1.seed).toBe(SEED_A);
    expect(wwA1.plates).toEqual(wwA2.plates);
    expect(wwA1.tray).not.toEqual(wwB.tray);

    // 4. Castles of Burgundy
    const cobA1 = createCobGame({
      players: [
        { name: 'P1', estateId: 'estate_1' },
        { name: 'P2', estateId: 'estate_2', isAi: true },
      ],
      seed: SEED_A,
    });
    const cobA2 = createCobGame({
      players: [
        { name: 'P1', estateId: 'estate_1' },
        { name: 'P2', estateId: 'estate_2', isAi: true },
      ],
      seed: SEED_A,
    });
    const cobB = createCobGame({
      players: [
        { name: 'P1', estateId: 'estate_1' },
        { name: 'P2', estateId: 'estate_2', isAi: true },
      ],
      seed: SEED_B,
    });
    expect(cobA1.seed).toBe(SEED_A);
    expect(cobA1.depots).toEqual(cobA2.depots);
    expect(cobA1.goodsBag).not.toEqual(cobB.goodsBag);

    // 5. Puerto Rico
    const prA1 = createPuertoRicoGame({
      players: [{ name: 'P1' }, { name: 'P2', isAi: true }, { name: 'P3', isAi: true }],
      seed: SEED_A,
    });
    const prA2 = createPuertoRicoGame({
      players: [{ name: 'P1' }, { name: 'P2', isAi: true }, { name: 'P3', isAi: true }],
      seed: SEED_A,
    });
    const prB = createPuertoRicoGame({
      players: [{ name: 'P1' }, { name: 'P2', isAi: true }, { name: 'P3', isAi: true }],
      seed: SEED_B,
    });
    expect(prA1.seed).toBe(SEED_A);
    expect(prA1.plantationDeck).toEqual(prA2.plantationDeck);
    expect(prA1.plantationDeck).not.toEqual(prB.plantationDeck);

    // 6. Drillers
    const drA1 = createDrillersGame({
      players: [
        { id: 'p1', name: 'Rig 1', mechId: 'titan' },
        { id: 'p2', name: 'Rig 2', mechId: 'strider', isAI: true },
      ],
      seed: SEED_A,
    });
    const drA2 = createDrillersGame({
      players: [
        { id: 'p1', name: 'Rig 1', mechId: 'titan' },
        { id: 'p2', name: 'Rig 2', mechId: 'strider', isAI: true },
      ],
      seed: SEED_A,
    });
    const drB = createDrillersGame({
      players: [
        { id: 'p1', name: 'Rig 1', mechId: 'titan' },
        { id: 'p2', name: 'Rig 2', mechId: 'strider', isAI: true },
      ],
      seed: SEED_B,
    });
    expect(drA1.seed).toBe(SEED_A);
    expect(drA1.basicDeck).toEqual(drA2.basicDeck);
    expect(drA1.basicDeck).not.toEqual(drB.basicDeck);

    // 7. Spirit Island
    const siA1 = createSpiritIslandGame({
      players: [{ name: 'S1', spiritId: 'lightning', boardId: 'A' }],
      useBlightedIslandCard: true,
      seed: SEED_A,
    });
    const siA2 = createSpiritIslandGame({
      players: [{ name: 'S1', spiritId: 'lightning', boardId: 'A' }],
      useBlightedIslandCard: true,
      seed: SEED_A,
    });
    const siB = createSpiritIslandGame({
      players: [{ name: 'S1', spiritId: 'lightning', boardId: 'A' }],
      useBlightedIslandCard: true,
      seed: SEED_B,
    });
    expect(siA1.seed).toBe(SEED_A);
    expect(siA1.minorDeck).toEqual(siA2.minorDeck);
    expect(siA1.minorDeck).not.toEqual(siB.minorDeck);

    // 8. Star Wars: The Deckbuilding Game
    const swA1 = createStarWarsDeckGame({ seed: SEED_A });
    const swA2 = createStarWarsDeckGame({ seed: SEED_A });
    const swB = createStarWarsDeckGame({ seed: SEED_B });
    expect(swA1.seed).toBe(SEED_A);
    expect(swA1.galaxyRow).toEqual(swA2.galaxyRow);
    expect(swA1.galaxyDeck).not.toEqual(swB.galaxyDeck);

    // 9. Tag Team
    const ttA1 = createTagTeamGame({
      players: [
        { name: 'P1', fighterIds: ['milady', 'mephisto'] },
        { name: 'P2', fighterIds: ['bodvar', 'joan'], isAi: true },
      ],
      seed: SEED_A,
    });
    const ttA2 = createTagTeamGame({
      players: [
        { name: 'P1', fighterIds: ['milady', 'mephisto'] },
        { name: 'P2', fighterIds: ['bodvar', 'joan'], isAi: true },
      ],
      seed: SEED_A,
    });
    const ttB = createTagTeamGame({
      players: [
        { name: 'P1', fighterIds: ['milady', 'mephisto'] },
        { name: 'P2', fighterIds: ['bodvar', 'joan'], isAi: true },
      ],
      seed: SEED_B,
    });
    expect(ttA1.seed).toBe(SEED_A);
    expect(ttA1.players[0].buildDeck).toEqual(ttA2.players[0].buildDeck);
    expect(ttA1.players[0].buildDeck).not.toEqual(ttB.players[0].buildDeck);

    // 10. Toy Battle
    const tbA1 = createToyBattleGame({
      terrainId: 'castle',
      players: [{ name: 'Blue' }, { name: 'Red', isAi: true }],
      seed: SEED_A,
    });
    const tbA2 = createToyBattleGame({
      terrainId: 'castle',
      players: [{ name: 'Blue' }, { name: 'Red', isAi: true }],
      seed: SEED_A,
    });
    const tbB = createToyBattleGame({
      terrainId: 'castle',
      players: [{ name: 'Blue' }, { name: 'Red', isAi: true }],
      seed: SEED_B,
    });
    expect(tbA1.seed).toBe(SEED_A);
    expect(tbA1.players[0].reserve).toEqual(tbA2.players[0].reserve);
    expect(tbA1.players[0].reserve).not.toEqual(tbB.players[0].reserve);

    // 11. War of the Ring 2E
    const wotrA1 = createWotrGame({ fpName: 'FP', shadowName: 'Shadow', seed: SEED_A });
    const wotrA2 = createWotrGame({ fpName: 'FP', shadowName: 'Shadow', seed: SEED_A });
    const wotrB = createWotrGame({ fpName: 'FP', shadowName: 'Shadow', seed: SEED_B });
    expect(wotrA1.seed).toBe(SEED_A);
    expect(wotrA1.players.fp.strategyDeck).toEqual(wotrA2.players.fp.strategyDeck);
    expect(wotrA1.players.fp.strategyDeck).not.toEqual(wotrB.players.fp.strategyDeck);

    // 12. The Old King's Crown
    const okcPlayers = [
      { id: 'p1', name: 'Nobility', faction: 'nobility' as const, isAi: false },
      { id: 'p2', name: 'Uprising', faction: 'uprising' as const, isAi: true },
    ];
    const okcA1 = createOkcGame({ players: okcPlayers, maxRounds: 5, seed: SEED_A });
    const okcA2 = createOkcGame({ players: okcPlayers, maxRounds: 5, seed: SEED_A });
    const okcB = createOkcGame({ players: okcPlayers, maxRounds: 5, seed: SEED_B });
    expect(okcA1.seed).toBe(SEED_A);
    expect(okcA1.kingdomDeck).toEqual(okcA2.kingdomDeck);
    expect(okcA1.kingdomDeck).not.toEqual(okcB.kingdomDeck);
  });
});
