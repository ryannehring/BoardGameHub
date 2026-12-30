import { describe, expect, it } from 'vitest';
import {
  airReady,
  attackUnit,
  callAirSupport,
  canEvacuate,
  canUndoCommand,
  CARD_DEFS,
  chooseReconCard,
  createHothGame,
  deployUnit,
  discardRidgeCard,
  endTurn,
  evacuateOfficer,
  hasLineOfSight,
  hexNeighbors,
  leaveOfficer,
  legalDeployHexes,
  legalTargets,
  lockMovement,
  lockOrders,
  moveUnit,
  passForAttrition,
  playCampaign,
  playCommand,
  reachableHexes,
  rematch,
  retreatUnit,
  SCENARIOS,
  sectionsOf,
  skipDeploy,
  takeAiTurn,
  toggleOrder,
  undoCommand,
  type DieFace,
  type FieldUnit,
  type HothState,
} from './hothEngine';

function fresh(scenarioId: HothState['setup']['scenarioId'], seed = 2): HothState {
  return createHothGame({
    scenarioId,
    rebelName: 'Rebels',
    empireName: 'Empire',
    aiSide: 'none',
    seed,
  });
}

function finishBattle(state: HothState): HothState {
  state.phase = 'battle';
  state.breakthrough = null;
  const ended = endTurn(state);
  if (!ended.ok) throw new Error(ended.error);
  return ended.state;
}

function battleReady(opts: {
  units: FieldUnit[];
  terrain?: HothState['terrain'];
  dice: DieFace[];
  attackerId: string;
  medals?: [number, number];
  rushed?: boolean;
}): HothState {
  const state = createHothGame({
    scenarioId: 'scout-mission',
    rebelName: 'Rebels',
    empireName: 'Empire',
    aiSide: 'none',
    seed: 3,
  });
  state.units = opts.units;
  state.terrain = opts.terrain ?? {};
  state.phase = 'battle';
  state.orderedIds = [opts.attackerId];
  state.attacked = [];
  state.moved = opts.rushed ? { [opts.attackerId]: { steps: 2, rushed: true } } : {};
  state.diceQueue = [...opts.dice];
  state.players[0].medals = opts.medals?.[0] ?? 0;
  state.players[1].medals = opts.medals?.[1] ?? 0;
  // Without support cards nobody is asked to roll again.
  state.players[0].campaign = [];
  state.players[1].campaign = [];
  state.winner = null;
  state.phase = 'battle';
  return state;
}

describe('Battle of Hoth', () => {
  it('deals the scout mission with the Rebellion moving first', () => {
    const state = createHothGame({
      scenarioId: 'scout-mission',
      rebelName: 'Leia',
      empireName: 'Veers',
      aiSide: 'empire',
      seed: 4,
    });
    expect(state.players[0].hand).toHaveLength(4);
    expect(state.players[1].hand).toHaveLength(3);
    expect(state.players[0].deck).toHaveLength(15);
    expect(state.players[1].deck).toHaveLength(16);
    expect(state.players[0].leader).toBe('leia');
    expect(state.players[1].leader).toBe('veers');
    expect(state.players[0].campaign).toHaveLength(5);
    expect(state.players[1].campaign).toHaveLength(5);
    const rebelIds = [...state.players[0].hand, ...state.players[0].deck].map((uid) => uid.split(':')[1]);
    const empireIds = [...state.players[1].hand, ...state.players[1].deck].map((uid) => uid.split(':')[1]);
    expect(rebelIds).toHaveLength(19);
    expect(empireIds).toHaveLength(19);
    expect(rebelIds).toContain('recon-in-force');
    expect(rebelIds).toContain('orders-from-princess');
    expect(rebelIds).not.toContain('pincer-move');
    expect(rebelIds).not.toContain('deploy-the-fleet');
    expect(empireIds).toContain('pincer-move');
    expect(empireIds).toContain('walker-attack');
    expect(empireIds).not.toContain('recon-in-force');
    expect(CARD_DEFS.filter((card) => card.group === 'campaign')).toHaveLength(10);
    expect(state.players[0].isAi).toBe(false);
    expect(state.players[1].isAi).toBe(true);
    expect(state.active).toBe(0);
    expect(state.units.filter((unit) => unit.kind === 'probe').every((unit) => unit.medalValue === 2)).toBe(
      true
    );
    expect(hexNeighbors(4, 4)).toHaveLength(6);
  });

  it('hits infantry, then retreats the survivor toward the Imperial baseline', () => {
    const state = battleReady({
      attackerId: 'echo',
      dice: ['infantry', 'miss', 'retreat'],
      units: [
        {
          id: 'echo',
          side: 'rebel',
          kind: 'echo',
          col: 4,
          row: 5,
          figures: 3,
          medalValue: 1,
        },
        {
          id: 'snow',
          side: 'empire',
          kind: 'snowtrooper',
          col: 4,
          row: 4,
          figures: 4,
          medalValue: 1,
        },
      ],
    });
    const result = attackUnit(state, 'echo', 'snow');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    // The loss counts at once, but the owner of the unit picks the hex.
    expect(result.state.units.find((unit) => unit.id === 'snow')).toMatchObject({ figures: 3, col: 4, row: 4 });
    expect(result.state.phase).toBe('retreat');
    const back = retreatUnit(result.state, 4, 3);
    expect(back.ok).toBe(true);
    if (!back.ok) return;
    expect(back.state.units.find((unit) => unit.id === 'snow')).toMatchObject({ figures: 3, col: 4, row: 3 });
    expect(back.state.phase).toBe('battle');
  });

  it('scores two medals when blasts eliminate a probe droid unit', () => {
    const state = battleReady({
      attackerId: 'echo',
      dice: ['blast', 'blast', 'infantry'],
      units: [
        {
          id: 'echo',
          side: 'rebel',
          kind: 'echo',
          col: 4,
          row: 5,
          figures: 3,
          medalValue: 1,
        },
        {
          id: 'probe',
          side: 'empire',
          kind: 'probe',
          col: 4,
          row: 4,
          figures: 2,
          medalValue: 2,
        },
      ],
    });
    const result = attackUnit(state, 'echo', 'probe');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.state.units.some((unit) => unit.id === 'probe')).toBe(false);
    expect(result.state.players[0].medals).toBe(2);
  });

  it('does not hit a probe with infantry symbols alone', () => {
    const state = battleReady({
      attackerId: 'echo',
      dice: ['infantry', 'infantry', 'miss'],
      units: [
        {
          id: 'echo',
          side: 'rebel',
          kind: 'echo',
          col: 4,
          row: 4,
          figures: 3,
          medalValue: 1,
        },
        {
          id: 'probe',
          side: 'empire',
          kind: 'probe',
          col: 4,
          row: 3,
          figures: 2,
          medalValue: 2,
        },
      ],
    });
    const result = attackUnit(state, 'echo', 'probe');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.state.units.find((unit) => unit.id === 'probe')?.figures).toBe(2);
    expect(result.state.players[0].medals).toBe(0);
  });

  it('lets an AT-AT ignore retreat flags', () => {
    const state = battleReady({
      attackerId: 'echo',
      dice: ['retreat', 'retreat', 'miss'],
      units: [
        {
          id: 'echo',
          side: 'rebel',
          kind: 'echo',
          col: 4,
          row: 2,
          figures: 3,
          medalValue: 1,
        },
        {
          id: 'walker',
          side: 'empire',
          kind: 'atat',
          col: 4,
          row: 1,
          figures: 1,
          medalValue: 1,
        },
      ],
    });
    const result = attackUnit(state, 'echo', 'walker');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const walker = result.state.units.find((unit) => unit.id === 'walker');
    expect(walker).toMatchObject({ figures: 1, col: 4, row: 1 });
  });

  it('turns a retreat off the baseline into a casualty', () => {
    const state = battleReady({
      attackerId: 'echo',
      dice: ['retreat', 'miss', 'miss'],
      units: [
        {
          id: 'echo',
          side: 'rebel',
          kind: 'echo',
          col: 4,
          row: 1,
          figures: 3,
          medalValue: 1,
        },
        {
          id: 'snow',
          side: 'empire',
          kind: 'snowtrooper',
          col: 4,
          row: 0,
          figures: 4,
          medalValue: 1,
        },
      ],
    });
    const result = attackUnit(state, 'echo', 'snow');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const snow = result.state.units.find((unit) => unit.id === 'snow');
    expect(snow).toMatchObject({ figures: 3, row: 0 });
  });

  it('refuses an order outside the chosen flank and ends the battle at 4 medals', () => {
    const state = createHothGame({
      scenarioId: 'scout-mission',
      rebelName: 'Rebels',
      empireName: 'Empire',
      aiSide: 'none',
      seed: 8,
    });
    const left = [...state.players[0].hand, ...state.players[0].deck].find((uid) =>
      uid.includes(':recon-left:')
    );
    expect(left).toBeTruthy();
    state.players[0].hand = [left as string];
    const played = playCommand(state, left as string);
    expect(played.ok).toBe(true);
    if (!played.ok) return;
    const center = played.state.units.find((unit) => unit.side === 'rebel' && unit.col === 3);
    const flank = played.state.units.find((unit) => unit.side === 'rebel' && unit.col === 0);
    expect(center && flank).toBeTruthy();
    expect(toggleOrder(played.state, center?.id ?? '').ok).toBe(false);
    const ordered = toggleOrder(played.state, flank?.id ?? '');
    expect(ordered.ok).toBe(true);

    const finishing = battleReady({
      attackerId: 'echo',
      dice: ['infantry', 'infantry', 'infantry'],
      medals: [3, 0],
      units: [
        {
          id: 'echo',
          side: 'rebel',
          kind: 'echo',
          col: 4,
          row: 5,
          figures: 3,
          medalValue: 1,
        },
        {
          id: 'snow',
          side: 'empire',
          kind: 'snowtrooper',
          col: 4,
          row: 4,
          figures: 3,
          medalValue: 1,
        },
      ],
    });
    const won = attackUnit(finishing, 'echo', 'snow');
    expect(won.ok).toBe(true);
    if (!won.ok) return;
    expect(won.state.players[0].medals).toBe(4);
    expect(won.state.phase).toBe('over');
    expect(won.state.winner).toBe(0);
  });

  it('blocks a rushed attack, blocks sight with rocks, and lets speeders cross a crevasse', () => {
    const rushed = battleReady({
      attackerId: 'echo',
      dice: ['infantry'],
      rushed: true,
      units: [
        {
          id: 'echo',
          side: 'rebel',
          kind: 'echo',
          col: 4,
          row: 5,
          figures: 3,
          medalValue: 1,
        },
        {
          id: 'snow',
          side: 'empire',
          kind: 'snowtrooper',
          col: 4,
          row: 4,
          figures: 4,
          medalValue: 1,
        },
      ],
    });
    expect(attackUnit(rushed, 'echo', 'snow').ok).toBe(false);

    const sightUnits = [
      {
        id: 'echo',
        side: 'rebel' as const,
        kind: 'echo' as const,
        col: 4,
        row: 5,
        figures: 3,
        medalValue: 1,
      },
      {
        id: 'snow',
        side: 'empire' as const,
        kind: 'snowtrooper' as const,
        col: 4,
        row: 3,
        figures: 4,
        medalValue: 1,
      },
    ];
    const open = battleReady({
      attackerId: 'echo',
      dice: ['infantry', 'infantry'],
      units: sightUnits,
    });
    expect(legalTargets(open, 'echo')).toContain('snow');
    const blocked = battleReady({
      attackerId: 'echo',
      dice: ['infantry', 'infantry'],
      terrain: { '4,4': 'rocks', '5,4': 'rocks' },
      units: sightUnits.map((unit) => ({ ...unit })),
    });
    expect(legalTargets(blocked, 'echo')).toEqual([]);
    const gap = battleReady({
      attackerId: 'echo',
      dice: ['infantry', 'infantry'],
      terrain: { '5,4': 'crevasse' },
      units: sightUnits.map((unit) => ({ ...unit })),
    });
    expect(legalTargets(gap, 'echo')).toContain('snow');

    const moving = createHothGame({
      scenarioId: 'speeder-counter',
      rebelName: 'Rebels',
      empireName: 'Empire',
      aiSide: 'none',
      seed: 2,
    });
    moving.phase = 'move';
    moving.pendingCardId = null;
    const echo = moving.units.find((unit) => unit.kind === 'echo');
    const speeder = moving.units.find((unit) => unit.kind === 'speeder');
    expect(echo && speeder).toBeTruthy();
    if (!echo || !speeder) return;
    echo.col = 3;
    echo.row = 5;
    speeder.col = 3;
    speeder.row = 5;
    moving.terrain = { ...moving.terrain, '3,4': 'crevasse' };
    moving.orderedIds = [echo.id];
    expect(reachableHexes(moving, echo.id).some((hex) => hex.col === 3 && hex.row === 4)).toBe(false);
    moving.orderedIds = [speeder.id];
    expect(reachableHexes(moving, speeder.id).some((hex) => hex.col === 3 && hex.row === 4)).toBe(true);
    const crossed = moveUnit(moving, speeder.id, 3, 4);
    expect(crossed.ok).toBe(true);
  });

  it('orders the whole left section from Assault Left', () => {
    const state = createHothGame({
      scenarioId: 'scout-mission',
      rebelName: 'Rebels',
      empireName: 'Empire',
      aiSide: 'none',
      seed: 8,
    });
    const assault = [...state.players[0].hand, ...state.players[0].deck].find((uid) =>
      uid.includes(':assault-left:')
    );
    expect(assault).toBeTruthy();
    state.players[0].hand = [assault as string];
    const played = playCommand(state, assault as string);
    expect(played.ok).toBe(true);
    if (!played.ok) return;
    const leftIds = played.state.units
      .filter((unit) => unit.side === 'rebel' && sectionsOf(unit.col, unit.row).includes('left'))
      .map((unit) => unit.id)
      .sort();
    expect(leftIds).toHaveLength(3);
    expect([...played.state.orderedIds].sort()).toEqual(leftIds);
    expect(played.state.phase).toBe('move');
    expect(played.state.orderedIds).not.toContain(
      played.state.units.find((unit) => unit.side === 'rebel' && unit.col === 3)?.id
    );
  });

  it('adds a die for Our Last Hope and turns Force Powers retreats into hits', () => {
    const boosted = battleReady({
      attackerId: 'echo',
      dice: ['miss', 'miss', 'miss', 'infantry'],
      units: [
        { id: 'echo', side: 'rebel', kind: 'echo', col: 4, row: 5, figures: 3, medalValue: 1 },
        { id: 'snow', side: 'empire', kind: 'snowtrooper', col: 4, row: 4, figures: 4, medalValue: 1 },
      ],
    });
    boosted.pendingCardId = 'rebel:our-last-hope:0';
    const shot = attackUnit(boosted, 'echo', 'snow');
    expect(shot.ok).toBe(true);
    if (!shot.ok) return;
    expect(shot.state.units.find((unit) => unit.id === 'snow')?.figures).toBe(3);
    expect(shot.state.diceQueue).toHaveLength(0);

    const plain = battleReady({
      attackerId: 'echo',
      dice: ['miss', 'miss', 'miss', 'infantry'],
      units: [
        { id: 'echo', side: 'rebel', kind: 'echo', col: 4, row: 5, figures: 3, medalValue: 1 },
        { id: 'snow', side: 'empire', kind: 'snowtrooper', col: 4, row: 4, figures: 4, medalValue: 1 },
      ],
    });
    const unbuffed = attackUnit(plain, 'echo', 'snow');
    expect(unbuffed.ok).toBe(true);
    if (!unbuffed.ok) return;
    expect(unbuffed.state.units.find((unit) => unit.id === 'snow')?.figures).toBe(4);
    expect(unbuffed.state.diceQueue).toEqual(['infantry']);

    const forced = battleReady({
      attackerId: 'echo',
      dice: ['retreat', 'miss', 'miss'],
      units: [
        { id: 'echo', side: 'rebel', kind: 'echo', col: 4, row: 4, figures: 3, medalValue: 1 },
        { id: 'probe', side: 'empire', kind: 'probe', col: 4, row: 3, figures: 2, medalValue: 2 },
      ],
    });
    forced.pendingCardId = 'empire:force-powers:0';
    const blast = attackUnit(forced, 'echo', 'probe');
    expect(blast.ok).toBe(true);
    if (!blast.ok) return;
    expect(blast.state.units.find((unit) => unit.id === 'probe')).toMatchObject({ figures: 1, row: 3 });
  });

  it('orders one unit with no bonus when Artillery Barrage has no gun', () => {
    const state = createHothGame({
      scenarioId: 'scout-mission',
      rebelName: 'Rebels',
      empireName: 'Empire',
      aiSide: 'none',
      campaignEnabled: false,
      seed: 6,
    });
    const barrage = [...state.players[0].hand, ...state.players[0].deck].find((uid) =>
      uid.includes(':artillery-barrage:')
    );
    expect(barrage).toBeTruthy();
    state.players[0].hand = [barrage as string];
    const played = playCommand(state, barrage as string);
    expect(played.ok).toBe(true);
    if (!played.ok) return;
    expect(played.state.phase).toBe('order');
    expect(played.state.fallbackOrder).toBe(true);
    const echo = played.state.units.find((unit) => unit.side === 'rebel' && unit.kind === 'echo');
    expect(echo).toBeTruthy();
    const ordered = toggleOrder(played.state, echo?.id ?? '');
    expect(ordered.ok).toBe(true);
    if (!ordered.ok) return;
    const locked = lockOrders(ordered.state);
    expect(locked.ok).toBe(true);
    if (!locked.ok) return;
    const battle = lockMovement(locked.state);
    expect(battle.ok).toBe(true);
    if (!battle.ok) return;
    battle.state.units = [
      { id: echo?.id ?? 'echo', side: 'rebel', kind: 'echo', col: 4, row: 5, figures: 3, medalValue: 1 },
      { id: 'snow', side: 'empire', kind: 'snowtrooper', col: 4, row: 4, figures: 4, medalValue: 1 },
    ];
    battle.state.orderedIds = [echo?.id ?? 'echo'];
    battle.state.diceQueue = ['miss', 'miss', 'infantry', 'blast'];
    const shot = attackUnit(battle.state, echo?.id ?? 'echo', 'snow');
    expect(shot.ok).toBe(true);
    if (!shot.ok) return;
    expect(shot.state.units.find((unit) => unit.id === 'snow')?.figures).toBe(3);
    expect(shot.state.diceQueue).toEqual(['blast']);
  });

  it('removes an AT-AT only when a blast confirms the hits', () => {
    const walker = {
      id: 'walker',
      side: 'empire' as const,
      kind: 'atat' as const,
      col: 4,
      row: 1,
      figures: 1,
      medalValue: 1,
    };
    const echo = {
      id: 'echo',
      side: 'rebel' as const,
      kind: 'echo' as const,
      col: 4,
      row: 2,
      figures: 3,
      medalValue: 1,
    };
    const kept = attackUnit(
      battleReady({ attackerId: 'echo', dice: ['vehicle', 'miss', 'miss', 'infantry'], units: [echo, walker] }),
      'echo',
      'walker'
    );
    expect(kept.ok).toBe(true);
    if (!kept.ok) return;
    expect(kept.state.units.find((unit) => unit.id === 'walker')).toMatchObject({ figures: 1, row: 1 });
    expect(kept.state.diceQueue).toEqual([]);

    const removed = attackUnit(
      battleReady({
        attackerId: 'echo',
        dice: ['vehicle', 'miss', 'miss', 'blast'],
        units: [
          { ...echo },
          { ...walker },
        ],
      }),
      'echo',
      'walker'
    );
    expect(removed.ok).toBe(true);
    if (!removed.ok) return;
    expect(removed.state.units.some((unit) => unit.id === 'walker')).toBe(false);
    expect(removed.state.players[0].medals).toBe(1);
    expect(removed.state.diceQueue).toEqual([]);
  });

  it('places every workshop mission on its own board', () => {
    for (const scenario of SCENARIOS) {
      const state = createHothGame({
        scenarioId: scenario.id,
        rebelName: 'Rebels',
        empireName: 'Empire',
        aiSide: 'none',
        seed: 1,
      });
      expect(state.units).toHaveLength(scenario.units.length);
      expect(state.minCol).toBe(scenario.minCol);
      expect(state.maxCol).toBe(scenario.maxCol);
      expect(new Set(state.units.map((unit) => `${unit.col},${unit.row}`)).size).toBe(state.units.length);
    }
    const landings = createHothGame({
      scenarioId: 'successful-landings',
      rebelName: 'Rebels',
      empireName: 'Empire',
      aiSide: 'none',
      seed: 1,
    });
    expect(landings.players[0].medals).toBe(1);
    const hill = createHothGame({
      scenarioId: 'hill-alpha',
      rebelName: 'Rebels',
      empireName: 'Empire',
      aiSide: 'none',
      seed: 1,
    });
    expect(hill.players[0].medals).toBe(2);
  });

  it('plays a full Imperial AI turn without stalling', () => {
    const state = createHothGame({
      scenarioId: 'scout-mission',
      rebelName: 'Rebels',
      empireName: 'Empire',
      aiSide: 'rebel',
      seed: 11,
    });
    const next = takeAiTurn(state);
    expect(next.active === 1 || next.phase === 'over').toBe(true);
    expect(next.log.length).toBeGreaterThan(state.log.length);
  });

  it('finishes AI turns for both sides across several seeds, or stops where a person has to decide', () => {
    const finished = (state: HothState, next: 0 | 1) =>
      state.active === next || state.phase === 'over' || state.phase === 'retreat';
    for (const seed of [1, 4, 11, 19, 42]) {
      for (const scenarioId of ['scout-mission', 'speeder-counter'] as const) {
        const rebelAi = createHothGame({
          scenarioId,
          rebelName: 'Rebels',
          empireName: 'Empire',
          aiSide: 'rebel',
          seed,
        });
        expect(finished(takeAiTurn(rebelAi), 1)).toBe(true);

        const empireAi = createHothGame({
          scenarioId,
          rebelName: 'Rebels',
          empireName: 'Empire',
          aiSide: 'empire',
          seed,
        });
        empireAi.active = 1;
        expect(finished(takeAiTurn(empireAi), 0)).toBe(true);
      }
    }
  });

  it('scores the shuttle wreck on each Rebel turn and replaces infantry one Empire turn later', () => {
    const opened = fresh('retrieve-data');
    expect(opened.players[0].medals).toBe(0);
    expect(opened.units.find((unit) => unit.col === 2 && unit.row === 3)?.kind).toBe('probe');

    const held = fresh('retrieve-data');
    const probe = held.units.find((unit) => unit.col === 2 && unit.row === 3);
    const echo = held.units.find((unit) => unit.side === 'rebel' && unit.kind === 'echo');
    expect(probe && echo).toBeTruthy();
    if (!probe || !echo) return;
    probe.col = 9;
    probe.row = 1;
    echo.col = 2;
    echo.row = 3;
    let next = finishBattle(held);
    expect(next.players[0].medals).toBe(0);
    next = finishBattle(next);
    expect(next.active).toBe(0);
    expect(next.players[0].medals).toBe(1);
    const carrier = next.units.find((unit) => unit.id === echo.id);
    expect(carrier).toBeTruthy();
    if (!carrier) return;
    carrier.col = 2;
    carrier.row = 5;
    next = finishBattle(finishBattle(next));
    expect(next.players[0].medals).toBe(1);

    const fight = fresh('retrieve-data');
    const shooter = fight.units.find((unit) => unit.side === 'rebel' && unit.kind === 'echo');
    const troop = fight.units.find((unit) => unit.side === 'empire' && unit.kind === 'snowtrooper');
    expect(shooter && troop).toBeTruthy();
    if (!shooter || !troop) return;
    shooter.col = 4;
    shooter.row = 4;
    troop.col = 4;
    troop.row = 3;
    troop.figures = 1;
    fight.phase = 'battle';
    fight.orderedIds = [shooter.id];
    fight.diceQueue = ['blast', 'miss', 'miss'];
    const shot = attackUnit(fight, shooter.id, troop.id);
    expect(shot.ok).toBe(true);
    if (!shot.ok) return;
    expect(shot.state.respawnNow).toBe(1);
    expect(shot.state.respawnNext).toBe(0);
    expect(shot.state.phase).not.toBe('deploy');
    const before = shot.state.units.filter((unit) => unit.kind === 'snowtrooper').length;
    let queued = finishBattle(shot.state);
    expect(queued.phase).toBe('play');
    expect(queued.active).toBe(1);
    expect(queued.units.filter((unit) => unit.kind === 'snowtrooper')).toHaveLength(before);
    queued = finishBattle(queued);
    expect(queued.phase).toBe('deploy');
    expect(queued.deploy?.kind).toBe('respawn');
    const spot = legalDeployHexes(queued)[0];
    expect(spot?.row).toBe(0);
    const placed = deployUnit(queued, spot?.col ?? 0, spot?.row ?? 0);
    expect(placed.ok).toBe(true);
    if (!placed.ok) return;
    expect(placed.state.phase).toBe('play');
    expect(placed.state.active).toBe(0);
    expect(placed.state.respawnNow).toBe(0);
    expect(
      placed.state.units.some(
        (unit) => unit.kind === 'snowtrooper' && unit.side === 'empire' && unit.col === spot?.col && unit.figures === 4
      )
    ).toBe(true);

    const delayed = fresh('retrieve-data');
    delayed.active = 1;
    delayed.respawnNext = 1;
    delayed.phase = 'battle';
    let later = finishBattle(delayed);
    expect(later.phase).toBe('play');
    expect(later.respawnNow).toBe(1);
    expect(later.respawnNext).toBe(0);
    later = finishBattle(later);
    expect(later.phase).toBe('play');
    later = finishBattle(later);
    expect(later.phase).toBe('deploy');
  });

  it('spends the air reserve across Rebel turns, then orders two baseline speeders once', () => {
    let state = fresh('outpost-attack');
    expect(state.airTokens).toBe(5);
    expect(state.active).toBe(1);
    for (let token = 5; token > 0; token -= 1) {
      state = finishBattle(state);
      expect(state.airTokens).toBe(token);
      state = finishBattle(state);
      expect(state.airTokens).toBe(token - 1);
    }
    expect(airReady(state)).toBe(false);
    state = finishBattle(state);
    expect(state.active).toBe(0);
    expect(airReady(state)).toBe(true);
    const called = callAirSupport(state);
    expect(called.ok).toBe(true);
    if (!called.ok) return;
    let deploying = called.state;
    expect(deploying.phase).toBe('deploy');
    const room = legalDeployHexes(deploying).length;
    expect(room).toBeGreaterThanOrEqual(2);
    while (deploying.phase === 'deploy') {
      const spot = legalDeployHexes(deploying)[0];
      expect(spot).toBeTruthy();
      const step = deployUnit(deploying, spot?.col ?? 0, spot?.row ?? 0);
      expect(step.ok).toBe(true);
      if (!step.ok) return;
      deploying = step.state;
    }
    expect(deploying.phase).toBe('move');
    expect(deploying.airUsed).toBe(true);
    expect(deploying.orderedIds).toHaveLength(2);
    expect(
      deploying.orderedIds.every((id) => {
        const unit = deploying.units.find((item) => item.id === id);
        return unit?.kind === 'speeder' && unit.figures === 3 && unit.row === deploying.maxRow && unit.medalValue === 1;
      })
    ).toBe(true);
    const hand = state.players[0].hand.length;
    const battle = lockMovement(deploying);
    expect(battle.ok).toBe(true);
    if (!battle.ok) return;
    const ended = endTurn(battle.state);
    expect(ended.ok).toBe(true);
    if (!ended.ok) return;
    expect(ended.state.players[0].hand).toHaveLength(hand + 1);
    expect(callAirSupport(ended.state).ok).toBe(false);

    const ai = fresh('outpost-attack');
    ai.airTokens = 0;
    ai.active = 0;
    ai.players[0].isAi = true;
    ai.players[1].isAi = true;
    const played = takeAiTurn(ai);
    expect(played.airUsed).toBe(true);
    expect(played.active === 1 || played.phase === 'over').toBe(true);
  });

  it('lets the officer follow a move, stay behind on retreat, and decide the battle', () => {
    const state = fresh('medevac');
    expect(state.officer).toEqual({ col: 6, row: 3 });
    expect(state.officerCarrier).toBeNull();
    const echo = state.units.find((unit) => unit.side === 'rebel' && unit.col === 5 && unit.row === 3);
    expect(echo).toBeTruthy();
    if (!echo) return;
    state.phase = 'move';
    state.active = 0;
    state.orderedIds = [echo.id];
    const onto = moveUnit(state, echo.id, 6, 3);
    expect(onto.ok).toBe(true);
    if (!onto.ok) return;
    expect(onto.state.officer).toEqual({ col: 6, row: 3 });
    expect(onto.state.officerCarrier).toBe(echo.id);

    const stayed = cloneMove(onto.state);
    stayed.moved = {};
    const left = leaveOfficer(stayed);
    expect(left.ok).toBe(true);
    if (!left.ok) return;
    left.state.moved = {};
    const dropped = moveUnit(left.state, echo.id, 5, 3);
    expect(dropped.ok).toBe(true);
    if (!dropped.ok) return;
    expect(dropped.state.officer).toEqual({ col: 6, row: 3 });
    expect(dropped.state.officerCarrier).toBeNull();

    const followed = cloneMove(onto.state);
    followed.moved = {};
    const withOfficer = moveUnit(followed, echo.id, 5, 3);
    expect(withOfficer.ok).toBe(true);
    if (!withOfficer.ok) return;
    expect(withOfficer.state.officer).toEqual({ col: 5, row: 3 });
    expect(withOfficer.state.officerCarrier).toBe(echo.id);

    const capture = fresh('medevac');
    const medic = capture.units.find((unit) => unit.side === 'rebel' && unit.col === 5 && unit.row === 3);
    const hunter = capture.units.find((unit) => unit.side === 'empire' && unit.col === 3 && unit.row === 3);
    expect(medic && hunter).toBeTruthy();
    if (!medic || !hunter) return;
    medic.col = 5;
    medic.row = 2;
    hunter.col = 7;
    hunter.row = 2;
    capture.officerCarrier = null;
    capture.phase = 'move';
    capture.orderedIds = [hunter.id];
    const taken = moveUnit(capture, hunter.id, 6, 3);
    expect(taken.ok).toBe(true);
    if (!taken.ok) return;
    expect(taken.state.winner).toBe(1);
    expect(taken.state.phase).toBe('over');
    expect(taken.state.players[1].medals).toBe(0);

    const retreat = fresh('medevac');
    const patient = retreat.units.find((unit) => unit.side === 'rebel' && unit.col === 5 && unit.row === 3);
    const gunner = retreat.units.find((unit) => unit.side === 'empire' && unit.col === 3 && unit.row === 3);
    expect(patient && gunner).toBeTruthy();
    if (!patient || !gunner) return;
    patient.col = 6;
    patient.row = 3;
    gunner.col = 5;
    gunner.row = 3;
    retreat.officerCarrier = patient.id;
    retreat.active = 1;
    retreat.phase = 'battle';
    retreat.orderedIds = [gunner.id];
    retreat.diceQueue = ['retreat', 'miss', 'miss'];
    // Away from the attacker only one hex is free, so nobody has to choose.
    const pushed = attackUnit(retreat, gunner.id, patient.id);
    expect(pushed.ok).toBe(true);
    if (!pushed.ok) return;
    expect(pushed.state.phase).toBe('battle');
    const moved = pushed.state.units.find((unit) => unit.id === patient.id);
    expect(pushed.state.officer).toEqual({ col: 6, row: 3 });
    expect(pushed.state.officerCarrier).toBeNull();
    expect(moved).toMatchObject({ col: 7, row: 2, figures: 3 });

    const exit = fresh('medevac');
    const escort = exit.units.find((unit) => unit.side === 'rebel' && unit.kind === 'echo');
    const blocker = exit.units.find((unit) => unit.col === 0 && unit.row === 2);
    expect(escort && blocker).toBeTruthy();
    if (!escort || !blocker) return;
    blocker.col = 1;
    blocker.row = 2;
    escort.col = 0;
    escort.row = 2;
    exit.officer = { col: 0, row: 2 };
    exit.officerCarrier = escort.id;
    exit.active = 0;
    exit.phase = 'move';
    exit.orderedIds = [escort.id];
    expect(canEvacuate(exit, escort.id)).toBe(true);
    const won = evacuateOfficer(exit, escort.id);
    expect(won.ok).toBe(true);
    if (!won.ok) return;
    expect(won.state.winner).toBe(0);
    expect(won.state.players[0].medals).toBe(0);
    expect(won.state.officer).toBeNull();

    const other = fresh('medevac');
    const walkerOff = other.units.find((unit) => unit.side === 'rebel' && unit.kind === 'speeder' && unit.col === 0);
    const second = other.units.find((unit) => unit.side === 'rebel' && unit.kind === 'echo' && unit.col === 5);
    expect(walkerOff && second).toBeTruthy();
    if (!walkerOff || !second) return;
    walkerOff.col = 1;
    walkerOff.row = 5;
    second.col = 0;
    second.row = 6;
    other.officer = { col: 0, row: 6 };
    other.officerCarrier = second.id;
    other.active = 0;
    other.phase = 'move';
    other.orderedIds = [second.id];
    expect(canEvacuate(other, second.id)).toBe(true);
  });

  it('discards the hand and draws one fewer order when a side passes for attrition', () => {
    const siege = fresh('under-siege');
    expect(siege.active).toBe(1);
    const hand = [...siege.players[1].hand];
    expect(hand).toHaveLength(5);
    const passed = passForAttrition(siege);
    expect(passed.ok).toBe(true);
    if (!passed.ok) return;
    expect(passed.state.players[1].hand).toHaveLength(4);
    expect(passed.state.players[1].discard).toEqual(hand);
    expect(passed.state.players[1].deck).toHaveLength(10);
    expect(passed.state.active).toBe(0);
    expect(passed.state.phase).toBe('play');

    const one = fresh('under-siege');
    one.players[1].hand = one.players[1].hand.slice(0, 1);
    const deck = one.players[1].deck.length;
    const thin = passForAttrition(one);
    expect(thin.ok).toBe(true);
    if (!thin.ok) return;
    expect(thin.state.players[1].hand).toHaveLength(0);
    expect(thin.state.players[1].deck).toHaveLength(deck);

    const empty = fresh('under-siege');
    empty.players[1].hand = [];
    expect(passForAttrition(empty).ok).toBe(false);
    expect(passForAttrition(fresh('scout-mission')).ok).toBe(false);

    const stand = fresh('last-stand');
    expect(stand.active).toBe(0);
    const rebelPass = passForAttrition(stand);
    expect(rebelPass.ok).toBe(true);
    if (!rebelPass.ok) return;
    expect(rebelPass.state.players[0].hand).toHaveLength(4);
    expect(rebelPass.state.active).toBe(1);

    const stuck = fresh('under-siege');
    stuck.players[1].isAi = true;
    stuck.units = stuck.units.filter((unit) => unit.side !== 'empire');
    const thinned = takeAiTurn(stuck);
    expect(thinned.players[1].discard).toHaveLength(5);
    expect(thinned.winReason ?? '').not.toContain('cannot issue');
  });

  it('offers one infantry beside an AT-AT at the end of each Empire turn', () => {
    const state = fresh('enter-echo-base');
    expect(state.active).toBe(1);
    const ended = finishBattle(state);
    expect(ended.phase).toBe('deploy');
    expect(ended.deploy?.kind).toBe('atat');
    const skipped = skipDeploy(ended);
    expect(skipped.ok).toBe(true);
    if (!skipped.ok) return;
    expect(skipped.state.phase).toBe('play');
    expect(skipped.state.active).toBe(0);
    expect(skipped.state.units).toHaveLength(state.units.length);

    let again = finishBattle(finishBattle(skipped.state));
    expect(again.phase).toBe('deploy');
    const spot = legalDeployHexes(again)[0];
    expect(spot).toBeTruthy();
    const placed = deployUnit(again, spot?.col ?? 0, spot?.row ?? 0);
    expect(placed.ok).toBe(true);
    if (!placed.ok) return;
    expect(placed.state.phase).toBe('play');
    expect(placed.state.active).toBe(0);
    expect(
      placed.state.units.some(
        (unit) => unit.kind === 'snowtrooper' && unit.col === spot?.col && unit.row === spot?.row && unit.figures === 4
      )
    ).toBe(true);

    const ai = fresh('enter-echo-base');
    ai.players[1].isAi = true;
    const offered = finishBattle(ai);
    expect(offered.phase).toBe('deploy');
    const done = takeAiTurn(offered);
    expect(done.active === 0 || done.phase === 'over').toBe(true);
    expect(done.units.length).toBe(ai.units.length + 1);
  });

  it('draws an extra order for the ridge and discards when that side loses it', () => {
    const state = fresh('echo-evacuation');
    expect(state.ridgeSide).toBe('empire');
    expect(state.players[0].hand).toHaveLength(4);
    expect(state.players[1].hand).toHaveLength(4);
    let next = finishBattle(state);
    expect(next.players[0].hand).toHaveLength(5);
    const empireHand = next.players[1].hand.length;
    next = finishBattle(next);
    expect(next.players[1].hand).toHaveLength(empireHand + 2);

    const loss = fresh('echo-evacuation');
    const trooper = loss.units.find((unit) => unit.side === 'empire' && unit.col === 1 && unit.row === 3);
    expect(trooper).toBeTruthy();
    if (!trooper) return;
    loss.active = 1;
    loss.phase = 'move';
    loss.orderedIds = [trooper.id];
    const stepped = moveUnit(loss, trooper.id, 2, 3);
    expect(stepped.ok).toBe(true);
    if (!stepped.ok) return;
    expect(stepped.state.phase).toBe('ridge-discard');
    expect(stepped.state.ridgeSide).toBeNull();
    expect(stepped.state.ridgeDiscardSide).toBe('empire');
    const card = stepped.state.players[1].hand[0];
    expect(card).toBeTruthy();
    const dropped = discardRidgeCard(stepped.state, card ?? '');
    expect(dropped.ok).toBe(true);
    if (!dropped.ok) return;
    expect(dropped.state.phase).toBe('move');
    expect(dropped.state.players[1].hand).toHaveLength(3);
    expect(dropped.state.players[1].discard).toContain(card);

    const aiLoss = fresh('echo-evacuation');
    const guard = aiLoss.units.find((unit) => unit.side === 'empire' && unit.col === 1 && unit.row === 3);
    expect(guard).toBeTruthy();
    if (!guard) return;
    aiLoss.players[1].isAi = true;
    aiLoss.active = 1;
    aiLoss.phase = 'move';
    aiLoss.orderedIds = [guard.id];
    const auto = moveUnit(aiLoss, guard.id, 2, 3);
    expect(auto.ok).toBe(true);
    if (!auto.ok) return;
    expect(auto.state.phase).toBe('move');
    expect(auto.state.ridgeSide).toBeNull();
    expect(auto.state.players[1].hand).toHaveLength(3);

    const claim = dropped.state;
    const rebel = claim.units.find((unit) => unit.side === 'rebel' && unit.kind === 'echo');
    expect(rebel).toBeTruthy();
    if (!rebel) return;
    rebel.col = 2;
    rebel.row = 4;
    claim.phase = 'move';
    claim.active = 0;
    claim.orderedIds = [rebel.id];
    claim.moved = {};
    const took = moveUnit(claim, rebel.id, 1, 3);
    expect(took.ok).toBe(true);
    if (!took.ok) return;
    expect(took.state.phase).toBe('move');
    expect(took.state.ridgeSide).toBe('rebel');
    const before = took.state.players[0].hand.length;
    const battle = lockMovement(took.state);
    expect(battle.ok).toBe(true);
    if (!battle.ok) return;
    const closed = finishBattle(battle.state);
    expect(closed.players[0].hand.length).toBe(before + 2);
  });

  it('supports disabling campaign support cards and selecting custom subsets per side', () => {
    const disabled = createHothGame({
      scenarioId: 'scout-mission',
      rebelName: 'Rebels',
      empireName: 'Empire',
      aiSide: 'none',
      campaignEnabled: false,
      seed: 101,
    });
    expect(disabled.players[0].campaign).toEqual([]);
    expect(disabled.players[1].campaign).toEqual([]);
    const disabledRematch = rematch(disabled);
    expect(disabledRematch.players[0].campaign).toEqual([]);
    expect(disabledRematch.players[1].campaign).toEqual([]);

    const custom = createHothGame({
      scenarioId: 'scout-mission',
      rebelName: 'Rebels',
      empireName: 'Empire',
      aiSide: 'none',
      campaignEnabled: true,
      rebelCampaignIds: ['air-support', 'reserve-forces', 'invalid-id'],
      empireCampaignIds: ['rout'],
      seed: 102,
    });
    expect(custom.players[0].campaign).toEqual(['rebel:air-support:0', 'rebel:reserve-forces:0']);
    expect(custom.players[1].campaign).toEqual(['empire:rout:0']);
    const customRematch = rematch(custom);
    expect(customRematch.players[0].campaign).toEqual(['rebel:air-support:0', 'rebel:reserve-forces:0']);
    expect(customRematch.players[1].campaign).toEqual(['empire:rout:0']);
  });

  it('allows undoing a played card until orders are locked in', () => {
    const state = fresh('scout-mission', 2);
    state.players[0].hand = ['rebel:raid-right:0', 'rebel:assault-left:0'];

    // 1. Standard order card: undoable before Lock Orders, blocked after Lock Orders
    const played = playCommand(state, 'rebel:raid-right:0');
    expect(played.ok).toBe(true);
    if (!played.ok) return;
    expect(played.state.phase).toBe('order');
    expect(canUndoCommand(played.state)).toBe(true);

    const rightUnit = played.state.units.find((u) => u.side === 'rebel' && u.col >= 6);
    expect(rightUnit).toBeTruthy();
    if (!rightUnit) return;
    const toggled = toggleOrder(played.state, rightUnit.id);
    expect(toggled.ok).toBe(true);
    if (!toggled.ok) return;
    expect(toggled.state.orderedIds).toEqual([rightUnit.id]);
    expect(canUndoCommand(toggled.state)).toBe(true);

    const undone = undoCommand(toggled.state);
    expect(undone.ok).toBe(true);
    if (!undone.ok) return;
    expect(undone.state.phase).toBe('play');
    expect(undone.state.pendingCardId).toBeNull();
    expect(undone.state.orderedIds).toEqual([]);
    expect(undone.state.players[0].hand).toContain('rebel:raid-right:0');

    // Once locked in, undo is rejected
    const locked = lockOrders(toggled.state);
    expect(locked.ok).toBe(true);
    if (!locked.ok) return;
    expect(canUndoCommand(locked.state)).toBe(false);
    expect(undoCommand(locked.state).ok).toBe(false);

    // 2. Auto-filled all-slot card (Assault Left): undoable before moving, blocked after moving
    const assault = playCommand(undone.state, 'rebel:assault-left:0');
    expect(assault.ok).toBe(true);
    if (!assault.ok) return;
    expect(assault.state.phase).toBe('move');
    expect(canUndoCommand(assault.state)).toBe(true);

    const assaultUndone = undoCommand(assault.state);
    expect(assaultUndone.ok).toBe(true);
    if (!assaultUndone.ok) return;
    expect(assaultUndone.state.phase).toBe('play');
    expect(assaultUndone.state.players[0].hand).toContain('rebel:assault-left:0');

    // Once a unit moves, undo is locked out
    const moverId = assault.state.orderedIds[0];
    const dest = reachableHexes(assault.state, moverId)[0];
    expect(dest).toBeTruthy();
    const moved = moveUnit(assault.state, moverId, dest.col, dest.row);
    expect(moved.ok).toBe(true);
    if (!moved.ok) return;
    expect(canUndoCommand(moved.state)).toBe(false);
    expect(undoCommand(moved.state).ok).toBe(false);
  });

  it('heals every damaged infantry unit with Assistance, orders one of them, and reverts on undo', () => {
    const state = fresh('scout-mission', 12);
    state.players[0].hand = ['rebel:assistance:0'];
    state.units = [
      { id: 'inf1', side: 'rebel', kind: 'echo', col: 1, row: 5, figures: 1, medalValue: 1 },
      { id: 'inf2', side: 'rebel', kind: 'echo', col: 4, row: 5, figures: 2, medalValue: 1 },
      { id: 'infFull', side: 'rebel', kind: 'echo', col: 6, row: 5, figures: 3, medalValue: 1 },
      { id: 'vehDamaged', side: 'rebel', kind: 'speeder', col: 2, row: 5, figures: 1, medalValue: 1 },
      { id: 'emp1', side: 'empire', kind: 'snowtrooper', col: 4, row: 2, figures: 4, medalValue: 1 },
    ];

    const played = playCommand(state, 'rebel:assistance:0');
    expect(played.ok).toBe(true);
    if (!played.ok) return;

    // Both damaged infantry units gained +1 miniature; full-strength infantry & damaged vehicle untouched
    expect(played.state.units.find((u) => u.id === 'inf1')?.figures).toBe(2);
    expect(played.state.units.find((u) => u.id === 'inf2')?.figures).toBe(3);
    expect(played.state.units.find((u) => u.id === 'infFull')?.figures).toBe(3);
    expect(played.state.units.find((u) => u.id === 'vehDamaged')?.figures).toBe(1);
    expect(played.state.assistedUnitIds.sort()).toEqual(['inf1', 'inf2']);

    // Only one of the reinforced infantry units may be ordered
    expect(toggleOrder(played.state, 'infFull').ok).toBe(false);
    expect(toggleOrder(played.state, 'vehDamaged').ok).toBe(false);
    const ordered = toggleOrder(played.state, 'inf1');
    expect(ordered.ok).toBe(true);
    if (!ordered.ok) return;
    expect(toggleOrder(ordered.state, 'inf2').ok).toBe(false);

    // Undo cleanly reverts all reinforced miniatures back to pre-play strength
    const undone = undoCommand(ordered.state);
    expect(undone.ok).toBe(true);
    if (!undone.ok) return;
    expect(undone.state.units.find((u) => u.id === 'inf1')?.figures).toBe(1);
    expect(undone.state.units.find((u) => u.id === 'inf2')?.figures).toBe(2);
    expect(undone.state.assistedUnitIds).toEqual([]);
  });

  it('ignores close combat terrain protections with Search and Destroy and Rout', () => {
    // Search and Destroy: snowtrooper (3 base dice at range 1) vs echo in rocks (-1 normally -> 2 dice, ignored -> 3 dice)
    const sdState = battleReady({
      attackerId: 'snow',
      terrain: { '4,5': 'rocks' },
      dice: ['infantry', 'infantry', 'infantry'],
      units: [
        { id: 'snow', side: 'empire', kind: 'snowtrooper', col: 4, row: 4, figures: 4, medalValue: 1 },
        { id: 'echo', side: 'rebel', kind: 'echo', col: 4, row: 5, figures: 3, medalValue: 1 },
      ],
    });
    sdState.active = 1;
    sdState.pendingCardId = 'empire:search-and-destroy:0';
    const sdHit = attackUnit(sdState, 'snow', 'echo');
    expect(sdHit.ok).toBe(true);
    if (!sdHit.ok) return;
    expect(sdHit.state.lastRoll?.faces).toHaveLength(3);
    expect(sdHit.state.lastRoll?.hits).toBe(3);

    // Rout: ignores target rocks terrain protection (-1 die) at range 2 (snowtrooper 2 base dice -> stays 2 instead of 1)
    const routState = battleReady({
      attackerId: 'snow',
      terrain: { '4,5': 'rocks' },
      dice: ['infantry', 'infantry'],
      units: [
        { id: 'snow', side: 'empire', kind: 'snowtrooper', col: 4, row: 3, figures: 4, medalValue: 1 },
        { id: 'echo', side: 'rebel', kind: 'echo', col: 4, row: 5, figures: 3, medalValue: 1 },
      ],
    });
    routState.active = 1;
    routState.players[1].campaign = ['empire:rout:0'];
    const armed = playCampaign(routState, 'empire:rout:0');
    expect(armed.ok).toBe(true);
    if (!armed.ok) return;
    const routHit = attackUnit(armed.state, 'snow', 'echo');
    expect(routHit.ok).toBe(true);
    if (!routHit.ok) return;
    expect(routHit.state.lastRoll?.faces).toHaveLength(2);
    expect(routHit.state.routArmed).toBe(false);
  });

  it('lets Speeder Assault move before attacking and relocate 1 hex after attacking', () => {
    const state = fresh('scout-mission', 15);
    state.players[0].campaign = [];
    state.players[0].hand = ['rebel:speeder-assault:0'];
    state.terrain = {};
    state.units = [
      { id: 'spd', side: 'rebel', kind: 'speeder', col: 4, row: 6, figures: 3, medalValue: 1 },
      { id: 'emp', side: 'empire', kind: 'snowtrooper', col: 4, row: 3, figures: 4, medalValue: 1 },
    ];
    state.diceQueue = ['infantry', 'miss', 'miss', 'miss'];

    const played = playCommand(state, 'rebel:speeder-assault:0');
    expect(played.ok).toBe(true);
    if (!played.ok) return;
    const picked = toggleOrder(played.state, 'spd');
    expect(picked.ok).toBe(true);
    if (!picked.ok) return;
    const locked = lockOrders(picked.state);
    expect(locked.ok).toBe(true);
    if (!locked.ok) return;
    // Speeder Assault must enter move phase (not skip movement!)
    expect(locked.state.phase).toBe('move');
    const moved = moveUnit(locked.state, 'spd', 4, 4);
    expect(moved.ok).toBe(true);
    if (!moved.ok) return;
    const toBattle = lockMovement(moved.state);
    expect(toBattle.ok).toBe(true);
    if (!toBattle.ok) return;
    const fired = attackUnit(toBattle.state, 'spd', 'emp');
    expect(fired.ok).toBe(true);
    if (!fired.ok) return;
    const toRelocate = endTurn(fired.state);
    expect(toRelocate.ok).toBe(true);
    if (!toRelocate.ok) return;
    expect(toRelocate.state.phase).toBe('relocate');
    const shifted = moveUnit(toRelocate.state, 'spd', 4, 5);
    expect(shifted.ok).toBe(true);
  });

  it('draws 2 and keeps 1 card at the end of a Recon turn', () => {
    const state = fresh('scout-mission', 21);
    state.players[0].hand = ['rebel:recon-left:0'];
    state.players[0].deck = ['rebel:direct-hq:0', 'rebel:assault-center:0'];
    state.players[0].discard = [];
    const flankUnit = state.units.find((u) => u.side === 'rebel' && sectionsOf(u.col, u.row).includes('left'))!;
    const played = playCommand(state, 'rebel:recon-left:0');
    expect(played.ok).toBe(true);
    if (!played.ok) return;
    const ordered = toggleOrder(played.state, flankUnit.id);
    expect(ordered.ok).toBe(true);
    if (!ordered.ok) return;
    const locked = lockOrders(ordered.state);
    expect(locked.ok).toBe(true);
    if (!locked.ok) return;
    const toBattle = lockMovement(locked.state);
    expect(toBattle.ok).toBe(true);
    if (!toBattle.ok) return;
    const ended = endTurn(toBattle.state);
    expect(ended.ok).toBe(true);
    if (!ended.ok) return;
    expect(ended.state.phase).toBe('pick-recon');
    expect(ended.state.reconChoices).toHaveLength(2);

    const keepUid = ended.state.reconChoices[0]!;
    const dropUid = ended.state.reconChoices[1]!;
    const kept = chooseReconCard(ended.state, keepUid);
    expect(kept.ok).toBe(true);
    if (!kept.ok) return;
    expect(kept.state.players[0].hand).toContain(keepUid);
    expect(kept.state.players[0].discard).toContain(dropUid);
    expect(kept.state.active).toBe(1);
    expect(kept.state.phase).toBe('play');
  });

  it('adds +1 close combat die for Combat Expertise and hits without extra retreats on Final Assault', () => {
    const ceState = battleReady({
      attackerId: 'echo',
      dice: ['infantry', 'infantry', 'infantry', 'infantry'],
      units: [
        { id: 'echo', side: 'rebel', kind: 'echo', col: 4, row: 5, figures: 3, medalValue: 1 },
        { id: 'snow', side: 'empire', kind: 'snowtrooper', col: 4, row: 4, figures: 4, medalValue: 1 },
      ],
    });
    ceState.players[0].campaign = ['rebel:combat-experience:0'];
    const armed = playCampaign(ceState, 'rebel:combat-experience:0');
    expect(armed.ok).toBe(true);
    if (!armed.ok) return;
    const attacked = attackUnit(armed.state, 'echo', 'snow');
    expect(attacked.ok).toBe(true);
    if (!attacked.ok) return;
    expect(attacked.state.lastRoll?.faces).toHaveLength(4);

    // Final Assault scores hits on matching symbol or blast only (retreat faces do not retreat again)
    const faState = battleReady({
      attackerId: 'snow',
      dice: ['retreat', 'infantry'],
      units: [
        { id: 'snow', side: 'empire', kind: 'snowtrooper', col: 4, row: 3, figures: 4, medalValue: 1 },
        { id: 'echo', side: 'rebel', kind: 'echo', col: 4, row: 5, figures: 3, medalValue: 1 },
      ],
    });
    faState.active = 1;
    faState.players[1].campaign = ['empire:final-assault:0'];
    faState.lastRoll = {
      rollId: 1,
      attackerId: 'snow',
      targetId: 'echo',
      attackerName: 'Snowtroopers',
      targetName: 'Echo Troopers',
      faces: ['retreat'],
      hits: 0,
      retreats: 1,
      eliminated: false,
      side: 'empire',
      turn: faState.turn,
    };
    const fa = playCampaign(faState, 'empire:final-assault:0');
    expect(fa.ok).toBe(true);
    if (!fa.ok) return;
    expect(fa.state.lastRoll?.hits).toBe(1);
    expect(fa.state.lastRoll?.retreats).toBe(0);
    expect(fa.state.units.find((u) => u.id === 'echo')?.row).toBe(5);
  });

  it('resolves spine-straddling line of sight symmetrically and only blocks when both sides of the spine are blocked', () => {
    const a = { col: 4, row: 5 };
    const b = { col: 4, row: 3 };
    const baseUnits: FieldUnit[] = [
      { id: 'echo', side: 'rebel', kind: 'echo', col: a.col, row: a.row, figures: 3, medalValue: 1 },
      { id: 'snow', side: 'empire', kind: 'snowtrooper', col: b.col, row: b.row, figures: 4, medalValue: 1 },
    ];

    // Only right hex of spine (5,4) has rocks -> LOS remains clear symmetrically in both directions
    const rightBlocked = battleReady({
      attackerId: 'echo',
      dice: ['infantry', 'infantry'],
      terrain: { '5,4': 'rocks' },
      units: baseUnits.map((u) => ({ ...u })),
    });
    expect(hasLineOfSight(rightBlocked, a, b)).toBe(true);
    expect(hasLineOfSight(rightBlocked, b, a)).toBe(true);
    expect(legalTargets(rightBlocked, 'echo')).toContain('snow');

    // Only left hex of spine (4,4) has rocks -> LOS remains clear symmetrically in both directions
    const leftBlocked = battleReady({
      attackerId: 'echo',
      dice: ['infantry', 'infantry'],
      terrain: { '4,4': 'rocks' },
      units: baseUnits.map((u) => ({ ...u })),
    });
    expect(hasLineOfSight(leftBlocked, a, b)).toBe(true);
    expect(hasLineOfSight(leftBlocked, b, a)).toBe(true);
    expect(legalTargets(leftBlocked, 'echo')).toContain('snow');

    // Both hexes straddling the spine (4,4 and 5,4) have rocks -> LOS blocked symmetrically
    const bothBlocked = battleReady({
      attackerId: 'echo',
      dice: ['infantry', 'infantry'],
      terrain: { '4,4': 'rocks', '5,4': 'rocks' },
      units: baseUnits.map((u) => ({ ...u })),
    });
    expect(hasLineOfSight(bothBlocked, a, b)).toBe(false);
    expect(hasLineOfSight(bothBlocked, b, a)).toBe(false);
    expect(legalTargets(bothBlocked, 'echo')).toEqual([]);
  });
});

function cloneMove(state: HothState): HothState {
  return {
    ...state,
    officer: state.officer ? { ...state.officer } : null,
    moved: { ...state.moved },
    orderedIds: [...state.orderedIds],
    units: state.units.map((unit) => ({ ...unit })),
    players: state.players.map((player) => ({
      ...player,
      hand: [...player.hand],
      deck: [...player.deck],
      discard: [...player.discard],
      campaign: [...player.campaign],
    })) as HothState['players'],
  };
}
