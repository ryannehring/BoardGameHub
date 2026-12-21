import { describe, expect, it } from 'vitest';
import { createSeededRng } from '../../hub/random';
import { REGIONS } from './mapData';
import type { ActionDie, ActionDieFace, CompanionId, MinionId, Side, WotrState } from './types';
import { takeWotrAiStep } from './wotrAi';
import {
  actionMoveCharacters,
  actionMoveMapCompanionOrNazgul,
  createWotrGame,
  getShortestDistance,
  getUnusedDice,
  nazgulInRegion,
  type CharacterMove,
} from './wotrEngine';
import { getMoverTargets, getMovers, groupOf, planTargets, remainingMovers, validPlan, type Mover } from './wotrMovers';

const engineMoves = (state: WotrState, die: ActionDie, from: string, to: string, id: Parameters<typeof actionMoveMapCompanionOrNazgul>[4]) =>
  actionMoveMapCompanionOrNazgul(state, die.id, from, to, id) !== state;

const newGame = () => createWotrGame({ fpName: 'FP', shadowName: 'Shadow', fpAi: false, shadowAi: false, seed: 424242 });

/** Free Peoples to act with a Character die, Legolas separated in Minas Tirith. */
function legolasInMinasTirith(besieged: boolean): WotrState {
  const s = newGame();
  s.phase = 'action_resolution';
  s.activeSide = 'fp';
  s.dice = [
    { id: 'fp_0', side: 'fp', face: 'character', used: false, inHuntBox: false },
    { id: 'sh_0', side: 'shadow', face: 'event', used: false, inHuntBox: false },
  ];
  s.fellowship.companions = s.fellowship.companions.filter((c) => c !== 'legolas');
  s.companions.legolas.status = 'on_map';
  s.companions.legolas.regionId = 'minas_tirith';
  const mt = s.regions.minas_tirith;
  mt.army!.companions.push('legolas');
  if (besieged) {
    // The garrison withdraws inside the walls and a Shadow army sits outside.
    mt.besiegedArmy = mt.army;
    mt.army = { side: 'shadow', units: [{ nation: 'sauron', regular: 3, elite: 0 }], leaders: {}, nazgul: 0, companions: [], minions: [] };
  }
  return s;
}

/** Free Peoples to act with `face`; Strider (Level 3), Merry (1), Legolas (2) and Gimli (2) stand with the Minas Tirith army. */
function companionsInMinasTirith(face: ActionDieFace = 'character'): WotrState {
  const s = newGame();
  s.phase = 'action_resolution';
  s.activeSide = 'fp';
  s.dice = [
    { id: 'fp_0', side: 'fp', face, used: false, inHuntBox: false },
    { id: 'fp_1', side: 'fp', face: 'army', used: false, inHuntBox: false },
    { id: 'sh_0', side: 'shadow', face: 'event', used: false, inHuntBox: false },
  ];
  for (const c of ['strider', 'meriadoc', 'legolas', 'gimli'] as CompanionId[]) {
    s.fellowship.companions = s.fellowship.companions.filter((x) => x !== c);
    s.companions[c].status = 'on_map';
    s.companions[c].regionId = 'minas_tirith';
    s.regions.minas_tirith.army!.companions.push(c);
  }
  return s;
}

/**
 * Shadow to act with a Character die. One Nazgûl leads each army in Barad-dûr, Dol Guldur, Minas Morgul and the
 * Morannon (the opening set-up); the Witch-king joins Minas Morgul, the Mouth of Sauron Barad-dûr, Saruman Orthanc.
 */
function shadowCharacters(): WotrState {
  const s = newGame();
  s.phase = 'action_resolution';
  s.activeSide = 'shadow';
  s.dice = [
    { id: 'sh_0', side: 'shadow', face: 'character', used: false, inHuntBox: false },
    { id: 'sh_1', side: 'shadow', face: 'army', used: false, inHuntBox: false },
    { id: 'fp_0', side: 'fp', face: 'event', used: false, inHuntBox: false },
  ];
  const place = (m: MinionId, rid: string) => {
    s.minions[m].status = 'on_map';
    s.minions[m].regionId = rid;
    s.regions[rid].army!.minions.push(m);
  };
  place('witch_king', 'minas_morgul');
  place('mouth_of_sauron', 'barad_dur');
  place('saruman', 'orthanc');
  return s;
}

const usedDice = (s: WotrState) => s.dice.filter((d) => d.used).length;
const mv = (who: CharacterMove['who'], from: string, to: string): CharacterMove => ({ who, from, to });

describe('Character die: one die moves one, some or all characters', () => {
  it('moves several companions with one die, each once, and passes the turn once', () => {
    const s = companionsInMinasTirith();
    const plan = [
      mv('strider', 'minas_tirith', 'edoras'), // 3 regions, Strider's Level
      mv('legolas', 'minas_tirith', 'pelargir'), // 2
      mv('gimli', 'minas_tirith', 'osgiliath'), // 1
      mv('meriadoc', 'minas_tirith', 'lossarnach'), // 1
    ];
    const next = actionMoveCharacters(s, 'fp_0', plan);
    expect(next).not.toBe(s);
    for (const p of plan) expect(next.companions[p.who as CompanionId].regionId).toBe(p.to);
    expect(next.regions.minas_tirith.army!.companions).toEqual([]);
    expect(usedDice(next)).toBe(1);
    expect(next.dice.find((d) => d.id === 'fp_0')!.used).toBe(true);
    expect(next.activeSide).toBe('shadow');
  });

  it('lets a Will of the West die move the companions too', () => {
    const s = companionsInMinasTirith('will_of_the_west');
    const next = actionMoveCharacters(s, 'fp_0', [mv('strider', 'minas_tirith', 'edoras'), mv('gimli', 'minas_tirith', 'osgiliath')]);
    expect(next.companions.strider.regionId).toBe('edoras');
    expect(next.companions.gimli.regionId).toBe('osgiliath');
    expect(usedDice(next)).toBe(1);
  });

  it('carries a companion as far as the highest Level in its group, but only to the same destination', () => {
    const s = companionsInMinasTirith();
    expect(getShortestDistance('minas_tirith', 'edoras')).toBe(3);
    // Merry (Level 1) can't walk 3 regions alone...
    expect(actionMoveCharacters(s, 'fp_0', [mv('meriadoc', 'minas_tirith', 'edoras')])).toBe(s);
    // ...or 2 regions on a different road from Strider...
    expect(
      actionMoveCharacters(s, 'fp_0', [mv('strider', 'minas_tirith', 'edoras'), mv('meriadoc', 'minas_tirith', 'eastemnet')])
    ).toBe(s);
    // ...but he travels with Strider to Edoras.
    const next = actionMoveCharacters(s, 'fp_0', [mv('strider', 'minas_tirith', 'edoras'), mv('meriadoc', 'minas_tirith', 'edoras')]);
    expect(next.companions.meriadoc.regionId).toBe('edoras');
    expect(next.companions.strider.regionId).toBe('edoras');
  });

  it('moves nothing when any one move is illegal', () => {
    const s = companionsInMinasTirith();
    // Gimli is Level 2 and Edoras is 3 regions away.
    expect(
      actionMoveCharacters(s, 'fp_0', [mv('strider', 'minas_tirith', 'osgiliath'), mv('gimli', 'minas_tirith', 'edoras')])
    ).toBe(s);
    expect(s.companions.strider.regionId).toBe('minas_tirith');
    // Each character moves once: no second leg for Strider.
    expect(
      actionMoveCharacters(s, 'fp_0', [mv('strider', 'minas_tirith', 'osgiliath'), mv('strider', 'osgiliath', 'north_ithilien')])
    ).toBe(s);
    // The Free Peoples have no Nazgûl to fly, and an empty plan is no action.
    expect(actionMoveCharacters(s, 'fp_0', [mv('nazgul', 'barad_dur', 'dagorlad')])).toBe(s);
    expect(actionMoveCharacters(s, 'fp_0', [])).toBe(s);
    // Only a Character or Will of the West die will do.
    expect(actionMoveCharacters(s, 'fp_1', [mv('strider', 'minas_tirith', 'osgiliath')])).toBe(s);
  });

  it('flies every Nazgûl and the Witch-king with one die', () => {
    const s = shadowCharacters();
    const plan = [
      mv('nazgul', 'barad_dur', 'dagorlad'),
      mv('nazgul', 'dol_guldur', 'dagorlad'),
      mv('nazgul', 'minas_morgul', 'north_ithilien'),
      mv('nazgul', 'morannon', 'the_shire'),
      mv('witch_king', 'minas_morgul', 'dagorlad'),
    ];
    const next = actionMoveCharacters(s, 'sh_0', plan);
    expect(next).not.toBe(s);
    expect(nazgulInRegion(next, 'dagorlad')).toBe(2);
    expect(nazgulInRegion(next, 'north_ithilien')).toBe(1);
    expect(nazgulInRegion(next, 'the_shire')).toBe(1);
    for (const rid of ['barad_dur', 'dol_guldur', 'minas_morgul', 'morannon']) expect(nazgulInRegion(next, rid)).toBe(0);
    expect(next.minions.witch_king.regionId).toBe('dagorlad');
    expect(usedDice(next)).toBe(1);
    expect(next.activeSide).toBe('fp');
  });

  it('never flies more Nazgûl out of a region than stood there, nor a Nazgûl twice', () => {
    const s = shadowCharacters();
    expect(actionMoveCharacters(s, 'sh_0', [mv('nazgul', 'barad_dur', 'dagorlad'), mv('nazgul', 'barad_dur', 'gorgoroth')])).toBe(s);
    // Dagorlad had no Nazgûl when the die was spent, so none can leave it.
    expect(actionMoveCharacters(s, 'sh_0', [mv('nazgul', 'barad_dur', 'dagorlad'), mv('nazgul', 'dagorlad', 'the_shire')])).toBe(s);
    // A region's own Nazgûl can still leave as another one lands there.
    const next = actionMoveCharacters(s, 'sh_0', [mv('nazgul', 'barad_dur', 'morannon'), mv('nazgul', 'morannon', 'dagorlad')]);
    expect(nazgulInRegion(next, 'morannon')).toBe(1);
    expect(nazgulInRegion(next, 'dagorlad')).toBe(1);
    expect(nazgulInRegion(next, 'barad_dur')).toBe(0);
  });

  it('keeps Saruman in Orthanc, the Mouth of Sauron within 3 regions and Nazgûl out of free strongholds', () => {
    const s = shadowCharacters();
    const legal = mv('nazgul', 'dol_guldur', 'dagorlad');
    expect(actionMoveCharacters(s, 'sh_0', [legal])).not.toBe(s);
    expect(actionMoveCharacters(s, 'sh_0', [legal, mv('saruman', 'orthanc', 'fangorn')])).toBe(s);
    expect(actionMoveCharacters(s, 'sh_0', [legal, mv('nazgul', 'barad_dur', 'minas_tirith')])).toBe(s);

    const free = (rid: string) => {
      const def = REGIONS.find((r) => r.id === rid)!;
      return !(def.settlement === 'stronghold' && s.regions[rid].control === 'fp');
    };
    const near = REGIONS.find((r) => getShortestDistance('barad_dur', r.id) === 3 && free(r.id))!;
    const far = REGIONS.find((r) => getShortestDistance('barad_dur', r.id) === 4 && free(r.id))!;
    expect(actionMoveCharacters(s, 'sh_0', [legal, mv('mouth_of_sauron', 'barad_dur', far.id)])).toBe(s);
    const next = actionMoveCharacters(s, 'sh_0', [legal, mv('mouth_of_sauron', 'barad_dur', near.id)]);
    expect(next.minions.mouth_of_sauron.regionId).toBe(near.id);
    // The Shadow can't move a companion.
    expect(actionMoveCharacters(s, 'sh_0', [mv('strider', 'rivendell', 'bree')])).toBe(s);
  });

  it('still moves a single character through the one-move call', () => {
    const s = companionsInMinasTirith();
    const next = actionMoveMapCompanionOrNazgul(s, 'fp_0', 'minas_tirith', 'osgiliath', 'strider');
    expect(next.companions.strider.regionId).toBe('osgiliath');
    expect(next.companions.gimli.regionId).toBe('minas_tirith');
    expect(usedDice(next)).toBe(1);
  });
});

describe('Character-die movers (phone and desktop)', () => {
  it('does not offer a companion shut inside a besieged stronghold, which the engine cannot move', () => {
    const free = legolasInMinasTirith(false);
    const die = free.dice[0];
    expect(getMovers(free, 'fp').map((m) => m.id)).toContain('legolas');
    expect(engineMoves(free, die, 'minas_tirith', 'osgiliath', 'legolas')).toBe(true);

    const besieged = legolasInMinasTirith(true);
    expect(getMovers(besieged, 'fp').map((m) => m.id)).not.toContain('legolas');
    expect(engineMoves(besieged, die, 'minas_tirith', 'osgiliath', 'legolas')).toBe(false);
  });

  it('does not offer a Level-0 companion (Gollum) the engine cannot move', () => {
    const s = legolasInMinasTirith(false);
    s.fellowship.companions = s.fellowship.companions.filter((c) => c !== 'gollum');
    s.companions.gollum.status = 'on_map';
    s.companions.gollum.regionId = 'minas_tirith';
    s.regions.minas_tirith.army!.companions.push('gollum');
    expect(getMovers(s, 'fp').map((m) => m.id)).not.toContain('gollum');
    const gollum: Mover = { id: 'gollum', from: 'minas_tirith', count: 1 };
    expect(getMoverTargets(s, 'fp', gollum)).toEqual([]);
    expect(planTargets(s, 'fp', [{ who: 'legolas', from: 'minas_tirith', to: 'osgiliath' }], gollum)).toEqual([]);
    expect(engineMoves(s, s.dice[0], 'minas_tirith', 'osgiliath', 'gollum')).toBe(false);
  });

  it('takes planned characters off the list and counts down Nazgûl', () => {
    const s = shadowCharacters();
    const ids = (plan: CharacterMove[]) => remainingMovers(s, 'shadow', plan).map((m) => `${m.id}@${m.from}x${m.count}`);
    expect(ids([])).toEqual(expect.arrayContaining(['nazgul@barad_durx1', 'witch_king@minas_morgulx1']));
    const plan = [mv('nazgul', 'barad_dur', 'dagorlad'), mv('witch_king', 'minas_morgul', 'dagorlad')];
    const left = ids(plan);
    expect(left.some((x) => x.startsWith('nazgul@barad_dur'))).toBe(false);
    expect(left.some((x) => x.startsWith('witch_king'))).toBe(false);
    expect(left).toContain('nazgul@minas_morgulx1');
    expect(left).toContain('mouth_of_sauron@barad_durx1');
  });

  it('offers a slower companion the destination of a faster one leaving the same region', () => {
    const s = companionsInMinasTirith();
    const merry = getMovers(s, 'fp').find((m) => m.id === 'meriadoc')!;
    expect(planTargets(s, 'fp', [], merry)).not.toContain('edoras');
    const strider = mv('strider', 'minas_tirith', 'edoras');
    expect(planTargets(s, 'fp', [strider], merry)).toContain('edoras');
    const merryMove = mv('meriadoc', 'minas_tirith', 'edoras');
    expect(groupOf([strider, merryMove], merryMove)).toEqual([strider]);
  });

  it('drops a companion who only reached a destination with a group member whose move was taken back', () => {
    const s = companionsInMinasTirith();
    const plan = [
      mv('strider', 'minas_tirith', 'edoras'),
      mv('meriadoc', 'minas_tirith', 'edoras'),
      mv('legolas', 'minas_tirith', 'pelargir'),
    ];
    expect(validPlan(s, 'fp', plan)).toEqual(plan);
    expect(validPlan(s, 'fp', plan.slice(1))).toEqual([plan[2]]);
  });

  it('lists exactly the moves the engine accepts, through AI-vs-AI games', () => {
    let checked = 0;
    for (const { state, die, where } of dieMoments()) {
      const side: Side = state.activeSide;
      const movers = getMovers(state, side);
      for (const m of movers) {
        const targets = getMoverTargets(state, side, m);
        const listed = new Set(targets);
        // Every listed destination works (nearest and farthest)...
        for (const to of [targets[0], targets[targets.length - 1]]) {
          if (!to) continue;
          expect(engineMoves(state, die, m.from, to, m.id), `${where}: ${m.id} ${m.from}→${to}`).toBe(true);
          checked++;
        }
        // ...and a sample of the unlisted ones doesn't.
        for (const r of REGIONS.filter((r) => r.id !== m.from && !listed.has(r.id)).slice(0, 4)) {
          expect(engineMoves(state, die, m.from, r.id, m.id), `${where}: ${m.id} ${m.from}→${r.id}`).toBe(false);
          checked++;
        }
      }
      // A companion on the map that isn't listed can't move anywhere.
      if (side === 'fp') {
        for (const [cid, rt] of Object.entries(state.companions)) {
          if (rt.status !== 'on_map' || !rt.regionId || movers.some((m) => m.id === cid)) continue;
          for (const r of REGIONS.filter((r) => r.id !== rt.regionId).slice(0, 6)) {
            expect(engineMoves(state, die, rt.regionId, r.id, cid as never), `${where}: ${cid}`).toBe(false);
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(200);
  }, 30_000);

  it('builds plans of several moves that the engine carries out exactly, through AI-vs-AI games', () => {
    const rng = createSeededRng(7);
    const pick = <T,>(list: readonly T[]): T => list[Math.floor(rng.next() * list.length)];
    let plans = 0;
    let multi = 0;
    for (const { state, die, where: at } of dieMoments()) {
      const side: Side = state.activeSide;
      // Plan the way a player would: pick someone still free, then one of the places offered.
      const plan: CharacterMove[] = [];
      for (let i = 0; i < 6; i++) {
        const left = remainingMovers(state, side, plan);
        if (!left.length) break;
        const m: Mover = pick(left);
        const targets = planTargets(state, side, plan, m);
        if (!targets.length) continue;
        plan.push({ who: m.id, from: m.from, to: pick(targets) });
      }
      if (!plan.length) continue;
      const where = `${at}: ${JSON.stringify(plan)}`;
      expect(validPlan(state, side, plan), where).toEqual(plan);
      const next = actionMoveCharacters(state, die.id, plan);
      expect(next, where).not.toBe(state);
      // The die is spent and the turn passes once (the last die of a round ends the round).
      if (next.round === state.round && next.phase === 'action_resolution') {
        expect(usedDice(next), where).toBe(usedDice(state) + 1);
        expect(next.dice.find((d) => d.id === die.id)?.used, where).toBe(true);
      }
      for (const p of plan) {
        if (p.who === 'nazgul') continue;
        const rt = side === 'fp' ? next.companions[p.who as CompanionId] : next.minions[p.who as MinionId];
        expect(rt.regionId, where).toBe(p.to);
      }
      for (const r of REGIONS) {
        const delta =
          plan.filter((p) => p.who === 'nazgul' && p.to === r.id).length -
          plan.filter((p) => p.who === 'nazgul' && p.from === r.id).length;
        expect(nazgulInRegion(next, r.id), `${where} ${r.id}`).toBe(nazgulInRegion(state, r.id) + delta);
      }
      // A place that isn't offered spoils the whole plan.
      const extra = remainingMovers(state, side, plan)[0];
      if (extra) {
        const offered = new Set(planTargets(state, side, plan, extra));
        const bad = REGIONS.find((r) => r.id !== extra.from && !offered.has(r.id));
        if (bad) {
          expect(actionMoveCharacters(state, die.id, [...plan, { who: extra.id, from: extra.from, to: bad.id }]), where).toBe(state);
        }
      }
      plans++;
      if (plan.length > 1) multi++;
    }
    expect(plans).toBeGreaterThan(10);
    expect(multi).toBeGreaterThan(3);
  }, 30_000);
});

/** The active side's unused Character die (or a Will of the West die for the Free Peoples), when it can act now. */
function characterDie(state: WotrState): ActionDie | undefined {
  const side = state.activeSide;
  if (state.phase !== 'action_resolution' || state.pendingHandDiscardSide || state.battle) return undefined;
  return getUnusedDice(state, side).find((d) => d.face === 'character' || (side === 'fp' && d.face === 'will_of_the_west'));
}

interface DieMoment {
  state: WotrState;
  die: ActionDie;
  where: string;
}

let moments: DieMoment[] | null = null;
/**
 * Every moment in a few AI-vs-AI games when the side to act holds a Character die and has someone to move.
 * The games are played once and shared by the tests above.
 */
function dieMoments(): DieMoment[] {
  if (moments) return moments;
  moments = [];
  for (const seed of [11, 2027, 424242]) {
    let state = createWotrGame({ fpName: 'FP', shadowName: 'Shadow', fpAi: true, shadowAi: true, seed });
    for (let step = 0; step < 250 && !state.winner; step++) {
      const die = characterDie(state);
      if (die && getMovers(state, state.activeSide).length) moments.push({ state, die, where: `seed ${seed} step ${step}` });
      state = takeWotrAiStep(state);
    }
  }
  return moments;
}
