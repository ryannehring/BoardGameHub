import { describe, expect, it } from 'vitest';
import { diceClock, readDice } from './dice';
import { attackUnit, createHothGame, type DieFace, type HothState, type RollRecord } from './hothEngine';

const roll = (patch: Partial<RollRecord>): RollRecord => ({
  rollId: 1, attackerId: 'u1', targetId: 'u2', attackerName: 'Echo Troopers', targetName: 'Snowtroopers', targetKind: 'snowtrooper',
  faces: [], hits: 0, retreats: 0, eliminated: false, before: 4, after: 4, lostToRetreat: 0, ...patch,
});
const words = (patch: Partial<RollRecord>) => readDice(roll(patch)).map((die) => die.text);

describe('what the dice say', () => {
  it('hits infantry with its own symbol and with a blast', () => {
    expect(words({ faces: ['infantry', 'blast', 'vehicle', 'miss'], hits: 2, after: 2 })).toEqual(['HIT', 'HIT', 'NO EFFECT', 'MISS']);
  });

  it('hits Probe Droids and shield generators only with a blast', () => {
    const faces: DieFace[] = ['infantry', 'vehicle', 'blast'];
    expect(words({ targetKind: 'probe', targetName: 'Probe Droids', faces })).toEqual(['NO EFFECT', 'NO EFFECT', 'HIT']);
    expect(words({ targetKind: 'shield', targetName: 'the shield generator', faces: [...faces, 'retreat'] })).toEqual(['NO EFFECT', 'NO EFFECT', 'HIT', 'NO EFFECT']);
  });

  it('knows a unit by its name in a match from before', () => {
    expect(words({ targetKind: undefined, targetName: 'Probe Droids', faces: ['infantry'] })).toEqual(['NO EFFECT']);
  });

  it('says where each arrow went: a trench, a hex, or a figure', () => {
    expect(words({ faces: ['retreat', 'retreat', 'retreat'], retreats: 1, lostToRetreat: 1, after: 3 })).toEqual(['TRENCH HOLDS', '1 HEX BACK', 'NO WAY BACK']);
    expect(words({ faces: ['retreat', 'blast'], hits: 4, after: 0, eliminated: true })).toEqual(['NO EFFECT', 'HIT']);
    expect(words({ faces: ['retreat', 'retreat'], lostToRetreat: 1, before: 1, after: 0, eliminated: true })).toEqual(['NO WAY BACK', 'NO EFFECT']);
    expect(words({ faces: ['retreat'], arrowsOff: true })).toEqual(['NO EFFECT']);
  });

  it('tells the second roll against an AT-AT apart from the first', () => {
    const walker = { targetKind: 'atat', targetName: 'AT-AT', confirmFrom: 2 } as const;
    expect(words({ ...walker, faces: ['vehicle', 'retreat', 'infantry'] })).toEqual(['HIT', 'NO EFFECT', 'ARMOR HOLDS']);
    expect(words({ ...walker, faces: ['vehicle', 'miss', 'blast'], hits: 1, eliminated: true })).toEqual(['HIT', 'MISS', 'IT FALLS']);
  });

  it('agrees with the rules engine about every single face', () => {
    const base = createHothGame({ scenarioId: 'scout-mission', rebelName: 'Ana', empireName: 'Ben', aiSide: 'none', seed: 2, campaignEnabled: false });
    for (const face of ['infantry', 'vehicle', 'blast', 'retreat', 'miss'] as const) {
      const me = { ...base.units.find((u) => u.kind === 'echo')!, col: 4, row: 4 };
      const foe = { ...base.units.find((u) => u.kind === 'snowtrooper')!, col: 4, row: 3 };
      const state: HothState = {
        ...base, terrain: {}, phase: 'battle', orderedIds: [me.id], units: [me, foe], diceQueue: [face, 'miss', 'miss', 'miss'],
      };
      const shot = attackUnit(state, me.id, foe.id);
      if (!shot.ok) throw new Error(shot.error);
      const said = readDice(shot.state.lastRoll!)[0]!;
      expect([face, said.outcome === 'hit']).toEqual([face, shot.state.lastRoll!.hits > 0]);
      expect([face, said.text === '1 HEX BACK']).toEqual([face, shot.state.lastRoll!.retreats > 0]);
    }
  });
});

describe('when the dice are told', () => {
  it('throws all dice, then tells one after the other', () => {
    const { falls, told, end } = diceClock(roll({ faces: ['miss', 'blast', 'miss'] }));
    expect(falls).toEqual([0, 85, 170]);
    expect(told).toEqual([970, 1550, 2130]);
    expect(end).toBe(2710);
  });

  it('throws the second roll against an AT-AT only after the first has been read', () => {
    const { falls, told } = diceClock(roll({ targetKind: 'atat', confirmFrom: 1, faces: ['vehicle', 'blast'] }));
    expect(falls[1]).toBeGreaterThanOrEqual(told[0]! + 580 + 1000);
  });

  it('throws only the picked dice again', () => {
    expect(diceClock(roll({ faces: ['blast', 'miss'], again: [1] })).falls).toEqual([null, 0]);
    expect(diceClock(roll({ faces: ['blast', 'miss'], again: [] }))).toEqual({ falls: [null, null], told: [0, 0], end: 700 });
  });
});
