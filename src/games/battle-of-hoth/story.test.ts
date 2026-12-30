import { describe, expect, it } from 'vitest';
import type { LobbyMember } from '../../hub/lanSync';
import { attackUnit, cardLabel, chooseReconCard, createHothGame, logText, playCommand, type HothState, type RollRecord } from './hothEngine';
import { almostThere, newsSince, newsStory, outcome, rollStory, seatStatus, sidesOf, tableNow, turnStep, tvPhase } from './story';

const game = (scenarioId: 'scout-mission' | 'shield-generators' = 'scout-mission'): HothState =>
  createHothGame({ scenarioId, rebelName: 'Ana', empireName: 'Ben', aiSide: 'none', seed: 2 });

const member = (name: string, side?: string, sideAt?: string) => ({
  name,
  member: { clientId: name, name, spiritId: null, boardId: null, fighterIds: [], ready: false, ...(side && { meta: { side, sideAt } }) } as LobbyMember,
});

describe('what the table waits for', () => {
  it('names the player whose turn it is', () => {
    const state = game();
    expect(tableNow(state).title).toBe('Ana chooses a card');
    expect(state.players.map((p) => seatStatus(state, p))).toEqual(['Chooses a card', 'Waits']);
  });

  it('waits for the side that lost the ridge, even on the other side’s turn', () => {
    const state: HothState = { ...game(), phase: 'ridge-discard', ridgeDiscardSide: 'empire' };
    expect(tableNow(state).title).toBe('Ben lost the ridge');
    expect(seatStatus(state, state.players[0])).toBe('Waits');
  });

  it('knows which step of the turn it is, also between two steps', () => {
    const base = game();
    const deploy = { side: 'empire' as const, remaining: 1, then: 'end' as const, unitKind: 'snowtrooper' as const, figures: 4, medalValue: 1 };
    expect(turnStep(base)).toBe(0);
    expect(turnStep({ ...base, phase: 'ridge-discard', resumePhase: 'battle' })).toBe(3);
    expect(turnStep({ ...base, phase: 'deploy', deploy: { ...deploy, kind: 'air' } })).toBe(0);
    expect(turnStep({ ...base, phase: 'deploy', deploy: { ...deploy, kind: 'atat' } })).toBe(4);
  });

  it('waits for the owner of a unit that falls back', () => {
    const base = game();
    const foe = base.units.find((u) => u.side === 'empire')!;
    const state: HothState = {
      ...base, phase: 'retreat', shot: { targetId: foe.id, attackerId: 'x', start: foe, from: null, steps: 2, resume: 'battle' },
    };
    expect(tableNow(state).title).toBe('Ben has to fall back');
    expect(tableNow(state).text).toContain('2 hexes back');
  });

  it('never names a card that is in a hand or waiting to be picked', () => {
    const base = game();
    const phases: HothState['phase'][] = ['play', 'fleet', 'draw', 'pick-discard', 'pick-recon', 'ridge-discard', 'order'];
    const hidden = base.players.flatMap((p) => [...p.hand, ...p.deck, ...p.campaign]).map((uid) => cardLabel(uid).name);
    for (const phase of phases) {
      const state = { ...base, phase, reconChoices: base.players[0].deck.slice(0, 2) };
      const words = [tvPhase(state), ...Object.values(tableNow(state)), ...state.players.map((p) => seatStatus(state, p))].join(' | ');
      for (const name of hidden) expect(words).not.toContain(name);
    }
  });
});

describe('what has happened', () => {
  it('tells only the player which card a Recon draw kept', () => {
    const base = game();
    const [keep, drop] = base.players[0].deck.filter(
      (uid, i, all) => all.findIndex((o) => cardLabel(o).name === cardLabel(uid).name) === i
    ) as [string, string];
    const picked = chooseReconCard({ ...base, phase: 'pick-recon', reconChoices: [keep, drop] }, keep);
    if (!picked.ok) throw new Error(picked.error);
    const { state } = picked;
    const line = state.log.find((l) => l.text.includes('keeps'))!;
    expect(logText(state, line, 'empire')).toBe(`Ana keeps 1 card and discards ${cardLabel(drop).name}.`);
    expect(logText(state, line, 'rebel')).toBe(`You keep ${cardLabel(keep).name} and discard ${cardLabel(drop).name}.`);
    expect(newsSince(state, 1)).toContain(`Ana keeps 1 card and discards ${cardLabel(drop).name}.`);
    expect(newsSince(state, 1).join()).not.toContain('’s turn.');
  });

  it('shows a card with the name of the player who plays it', () => {
    const base = game();
    const played = playCommand(base, base.players[0].hand.find((uid) => playCommand(base, uid).ok)!);
    if (!played.ok) throw new Error(played.error);
    const { news } = played.state;
    expect(newsStory(played.state, news!, 1).kicker).toBe('Ana plays');
    expect(newsStory(played.state, news!, 0).kicker).toBe('You play');
    expect(newsStory(played.state, news!, 1).title).toBe(cardLabel(news!.card!).name);
    expect(newsStory(played.state, news!, 1).line).toBe(`Ana plays ${cardLabel(news!.card!).name}`);
  });
});

describe('an attack in words', () => {
  const fight = (faces: HothState['diceQueue'], figures = 4): { state: HothState; roll: RollRecord } => {
    const base = createHothGame({ scenarioId: 'scout-mission', rebelName: 'Ana', empireName: 'Ben', aiSide: 'none', seed: 2, campaignEnabled: false });
    const me = { ...base.units.find((u) => u.kind === 'echo')!, col: 4, row: 4 };
    const foe = { ...base.units.find((u) => u.kind === 'snowtrooper')!, col: 4, row: 3, figures };
    const rest = { ...foe, id: 'other', col: 9, row: 0 };
    const shot = attackUnit(
      { ...base, terrain: {}, phase: 'battle', orderedIds: [me.id], units: [me, foe, rest], diceQueue: [...faces, 'miss', 'miss', 'miss'] }, me.id, foe.id
    );
    if (!shot.ok) throw new Error(shot.error);
    return { state: shot.state, roll: shot.state.lastRoll! };
  };

  it('says who fires on whom, to each reader', () => {
    const { state, roll } = fight(['miss']);
    expect(rollStory(state, roll, 0).title).toBe('Your Echo Troopers fire on Ben’s Snowtroopers');
    expect(rollStory(state, roll, 1).title).toBe('Ana’s Echo Troopers fire on your Snowtroopers');
    expect(rollStory(state, roll, null).title).toBe('Ana’s Echo Troopers fire on Ben’s Snowtroopers');
    expect(rollStory(state, roll, null).text).toBe('No hit.');
  });

  it('counts figures, hexes and medals', () => {
    const hit = fight(['blast', 'infantry', 'retreat']);
    expect(rollStory(hit.state, hit.roll, 0).text).toContain('2 hits. 2 figures left. It goes back 1 hex.');
    const kill = fight(['blast', 'infantry'], 2);
    expect(rollStory(kill.state, kill.roll, 0).text).toBe('2 hits: the unit is destroyed. You take a medal: 1 of 4.');
    expect(rollStory(kill.state, kill.roll, 1).text).toBe('2 hits: the unit is destroyed. Ana takes a medal: 1 of 4.');
    expect(rollStory(kill.state, kill.roll, 1).stamp?.text).toBe('DESTROYED');
  });

  it('says nothing about hits while the dice may still be rolled again', () => {
    const { state, roll } = fight(['miss']);
    expect(rollStory(state, { ...roll, open: true }, 0).text).toBe('');
  });

  it('pluralizes figures lost to blocked retreats and omits missing roll.after counts', () => {
    const { state, roll } = fight(['retreat', 'retreat'], 2);
    const doubleKill = rollStory(state, { ...roll, hits: 0, retreats: 0, lostToRetreat: 2, eliminated: true, after: 0 }, 1);
    expect(doubleKill.text).toContain('its last 2 figures.');
    const singleKill = rollStory(state, { ...roll, hits: 0, retreats: 0, lostToRetreat: 1, eliminated: true, after: 0 }, 1);
    expect(singleKill.text).toContain('its last figure.');
    const oldSave = rollStory(state, { ...roll, hits: 1, retreats: 1, lostToRetreat: 0, eliminated: false, after: undefined }, 1);
    expect(oldSave.text).toBe('1 hit. It goes back 1 hex. You choose where.');
  });
});

describe('the end', () => {
  it('says who won, why, and what the medals were for', () => {
    const state: HothState = {
      ...game(), phase: 'over', winner: 1, winReason: 'Ben has 4 medals.', winTold: '{e} {e:has|have} 4 medals.',
      medalLog: [
        { side: 'empire', amount: 1, why: 'Echo Troopers destroyed' }, { side: 'empire', amount: 1, why: 'Echo Troopers destroyed' },
        { side: 'rebel', amount: 1, why: 'marked hex held' }, { side: 'rebel', amount: -1, why: 'marked hex held' },
      ],
    };
    state.players[1].medals = 4;
    expect(outcome(state, 1)).toEqual({
      title: 'You win!', score: '4 medals to 0', reason: 'You have 4 medals.', medals: [[], [{ why: 'Echo Troopers destroyed', amount: 2 }]],
    });
    expect(outcome(state, 0)!.title).toBe('Ben wins!');
    expect(outcome(state, 0)!.reason).toBe('Ben has 4 medals.');
    expect(tableNow(state).title).toBe('Ben wins');
  });

  it('warns before the last medal, and never where the mission goal decides', () => {
    const state = game();
    state.players[0].medals = 3;
    expect(almostThere(state)).toEqual([0]);
    expect(almostThere(game('shield-generators'))).toEqual([]);
  });
});

describe('sides in a room', () => {
  const [a, b, c] = [member('a'), member('b', 'rebel', '1'), member('c')];
  it('gives people the side they picked, and the rest to the other one', () => {
    expect(sidesOf([a, b])).toEqual([b, a]);
    expect(sidesOf([a, c])).toEqual([a, c]);
    expect(sidesOf([member('d', 'empire', '1'), { member: null }]).map((p) => Boolean(p?.member))).toEqual([false, true]);
  });

  it('lets the later tap win when both want the same side', () => {
    const [first, second] = [member('first', 'empire', '3'), member('second', 'empire', '4')];
    expect(sidesOf([first, second])).toEqual([first, second]);
    expect(sidesOf([member('late', 'empire', '5'), second])[1]?.name).toBe('late');
  });
});
