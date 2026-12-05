import { describe, expect, it } from 'vitest';
import { addFear } from './coreOps';
import { chooseLandRushLand, createGame, stepInvaderPhase } from './gameEngine';
import type { PrussiaLevel } from './types';

function setup(prussiaLevel?: PrussiaLevel, twoBoards = false) {
  return createGame({
    players: [
      { name: 'River', spiritId: 'river', boardId: 'A' },
      ...(twoBoards ? [{ name: 'Earth', spiritId: 'earth' as const, boardId: 'B' as const }] : []),
    ],
    useBlightedIslandCard: true,
    prussiaLevel,
  }, () => 0.42);
}

describe('Brandenburg-Prussia', () => {
  it.each([
    [0, '111222233333', 9], [1, '111222233333', 9],
    [2, '111322223333', 9], [3, '11322223333', 10],
    [4, '1132223333', 11], [5, '132223333', 11],
    [6, '32223333', 12],
  ] as const)('sets up level %i with its Invader, Fear and Town setup', (level, stages, fearCount) => {
    const state = setup(level, true);
    expect(state.prussiaLevel).toBe(level);
    expect([state.buildCard, ...state.invaderDeck].map(card => card!.stage).join('')).toBe(stages);
    expect(state.fearDeck).toHaveLength(fearCount);
    for (const id of ['A-3', 'B-3']) {
      expect(state.lands[id].invaders.filter(unit => unit.type === 'town')).toHaveLength(level > 0 ? 1 : 0);
    }
  });

  it('uses the level-specific Fear dividers even when fear cards await resolution', () => {
    const state = setup(6);
    addFear(state, 3 * state.fearPoolMax);
    expect(state.terrorLevel).toBe(1);
    addFear(state, state.fearPoolMax);
    expect(state.terrorLevel).toBe(2);
    addFear(state, 4 * state.fearPoolMax);
    expect(state.terrorLevel).toBe(3);
  });

  it('resolves one chosen Town per eligible board before the revealed terrain explores', () => {
    const state = setup(0,true);
    state.phase='invader_phase';
    state.invaderSubPhase='explore';
    for (const land of Object.values(state.lands)) land.invaders=[];
    for (const id of ['A-1','B-1']) state.lands[id].invaders.push({id:'town'+id,type:'town',damage:0});
    state.invaderDeck.unshift({id:'test-jungle',stage:2,terrain:'jungle',label:'Jungle',hasEscalation:true});
    const deckSize=state.invaderDeck.length;
    let next = stepInvaderPhase(state);
    expect(next.pending).toMatchObject({type:'prussia_land_rush', boardId:'A'});
    expect(chooseLandRushLand(next,'A-1')).toBe(next);
    expect(chooseLandRushLand(next,'B-4')).toBe(next);
    next=chooseLandRushLand(next,'A-8');
    expect(next.pending).toMatchObject({type:'prussia_land_rush',boardId:'B'});
    next=chooseLandRushLand(next,'B-4');
    expect(next.pending).toBeNull();
    expect(next.lands['A-8'].invaders.map(unit=>unit.type)).toEqual(['town','explorer']);
    expect(next.lands['B-4'].invaders.some(unit=>unit.type==='town')).toBe(true);
    expect(next.invaderDeck).toHaveLength(deckSize-1);
    expect(next.invaderSubPhase).toBe('advance');
  });

  it('skips Land Rush for a cleared board, the coastal card and a game without an adversary', () => {
    for (const mode of ['empty','coastal','standard']) {
      const state=setup(mode==='standard'?undefined:0);
      state.phase='invader_phase';
      state.invaderSubPhase='explore';
      if (mode==='empty') for (const land of Object.values(state.lands)) land.invaders=[];
      state.invaderDeck.unshift({id:'terrain',stage:2,label:'Explore',terrain:mode==='coastal'?'coastal':'jungle',hasEscalation:mode!=='coastal'});
      const next=stepInvaderPhase(state);
      expect(next.pending).toBeNull();
      expect(next.invaderSubPhase).toBe('advance');
    }
  });
});

