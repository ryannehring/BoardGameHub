import { describe, expect, it } from 'vitest';
import { runHegemonyAiStep } from './ai';
import {
  continueFromProduction,
  continueFromScoring,
  createHegemonyGame,
  getActiveRole,
  performBasicAction,
  performFreeAction,
} from './engine';
import { actionsFor, movableWorkers, openCompaniesFor, validPicks, withPicks, type Pick } from './actions';
import type { BasicActionPayload, FreeActionPayload, HegemonyState } from './types';

function checkLocks(s: HegemonyState, seen: Set<string>) {
  const role = getActiveRole(s);
  const cardId = s.players[role].hand[0].id;
  for (const def of actionsFor(s, role)) {
    if (def.key === 'assign_workers') {
      const picks: Pick[] = [];
      for (let n = 0; n < 3; n++) {
        const sim = withPicks(s, picks);
        const next = movableWorkers(sim, role)
          .map((m) => ({ m, to: openCompaniesFor(sim, m)[0] }))
          .find((x) => x.to);
        if (!next) break;
        picks.push({ workerId: next.m.worker.id, companyUid: next.to.uid });
      }
      expect(picks.length > 0).toBe(def.options[0].lock === null);
      if (picks.length) {
        const after = performBasicAction(s, role, cardId, { kind: 'assign_workers', assignments: picks });
        expect(after).not.toBe(s);
        for (const p of picks) {
          const co = after.companies.find((c) => c.uid === p.companyUid)!;
          expect([...co.workers, co.bonusWorker].some((w) => w?.id === p.workerId)).toBe(true);
        }
        seen.add(`${role}:assign${picks.length}`);
      }
      continue;
    }
    for (const o of def.options) {
      // The engine would accept what changes nothing, such as the price a good has already; nobody is offered that.
      if (o.current) continue;
      const after = def.free
        ? performFreeAction(s, role, o.payload as FreeActionPayload)
        : performBasicAction(s, role, cardId, o.payload as BasicActionPayload);
      expect({ key: def.key, id: o.id, lock: o.lock, legal: after !== s }).toEqual({
        key: def.key,
        id: o.id,
        lock: o.lock,
        legal: o.lock === null,
      });
      if (!o.lock) seen.add(`${role}:${def.key}`);
    }
  }
}

describe('action lists', () => {
  it('lock exactly what the engine refuses, through whole games at every table size', () => {
    const seen = new Set<string>();
    for (const playerCount of [2, 3, 4] as const) {
      for (const seed of [7, 2026]) {
        let s = createHegemonyGame({
          playerCount,
          seats: {
            working: { name: 'W', isAi: true },
            middle: { name: 'M', isAi: true },
            capitalist: { name: 'C', isAi: true },
            state: { name: 'S', isAi: true },
          },
          seed,
        });
        for (let i = 0; i < 400 && s.phase !== 'game_over'; i++) {
          if (s.phase === 'production') s = continueFromProduction(s);
          else if (s.phase === 'scoring') s = continueFromScoring(s);
          else {
            const helping = getActiveRole(s) === 'state' && s.players.state.goods.influence >= 2;
            // A short story, because every try copies the whole match
            if (i % 7 === 0 || helping) checkLocks({ ...s, log: [], cutscenes: [] }, seen);
            s = runHegemonyAiStep(s);
          }
        }
        expect(s.phase).toBe('game_over');
      }
    }
    for (const key of [
      'working:assign3',
      'working:buy_goods',
      'working:strike',
      'working:propose_bill',
      'middle:build_company',
      'middle:extra_shift',
      'middle:adjust_price',
      'capitalist:business_deal',
      'capitalist:adjust_wage',
      'capitalist:buy_storage',
      'state:state_event',
      'state:meet_mps',
      'state:campaign',
      'state:export_goods',
    ]) {
      expect(seen).toContain(key);
    }
  }, 60_000);
});

describe('give_bonus lock', () => {
  it('locks the bonus once every worker is already committed (and not on strike)', () => {
    const s = createHegemonyGame({
      playerCount: 4,
      seats: {
        working: { name: 'W', isAi: true },
        middle: { name: 'M', isAi: true },
        capitalist: { name: 'C', isAi: true },
        state: { name: 'S', isAi: true },
      },
      seed: 3,
    });
    const co = s.companies.find((c) => c.owner === 'capitalist' && !c.automated);
    if (!co) throw new Error('expected a capitalist company');
    co.strike = false;
    co.workers = [{ id: 'w-test', owner: 'working', skill: 'unskilled', committed: true }];
    co.bonusWorker = null;
    s.players.capitalist.money = 50;
    s.players.capitalist.revenue = 0;
    const locked = actionsFor(s, 'capitalist').find((d) => d.key === 'give_bonus')?.options.find((o) => o.id === co.uid);
    expect(locked?.lock).toBe('The workers stay there already');
    co.workers = [{ id: 'w-test', owner: 'working', skill: 'unskilled', committed: false }];
    const open = actionsFor(s, 'capitalist').find((d) => d.key === 'give_bonus')?.options.find((o) => o.id === co.uid);
    expect(open?.lock).toBeNull();
  });
});

describe('validPicks (workers sent one after the other)', () => {
  it('keeps the picks that still fit, in order, and drops the rest', () => {
    let checked = 0;
    for (const playerCount of [3, 4] as const) {
      let s = createHegemonyGame({
        playerCount,
        seats: {
          working: { name: 'W', isAi: true },
          middle: { name: 'M', isAi: true },
          capitalist: { name: 'C', isAi: true },
          state: { name: 'S', isAi: true },
        },
        seed: 11,
      });
      for (let i = 0; i < 400 && s.phase !== 'game_over'; i++) {
        if (s.phase === 'production') s = continueFromProduction(s);
        else if (s.phase === 'scoring') s = continueFromScoring(s);
        else {
          const role = getActiveRole(s);
          if (role === 'working' || role === 'middle') {
            const picks: Pick[] = [];
            for (let n = 0; n < 3; n++) {
              const sim = withPicks(s, picks);
              const next = movableWorkers(sim, role)
                .map((m) => ({ m, to: openCompaniesFor(sim, m)[0] }))
                .find((x) => x.to);
              if (!next) break;
              picks.push({ workerId: next.m.worker.id, companyUid: next.to.uid });
            }
            if (picks.length) {
              const cardId = s.players[role].hand[0].id;
              expect(validPicks(s, role, picks)).toEqual(picks);
              // The same worker twice (or a 4th move) never gets through.
              expect(validPicks(s, role, [...picks, picks[0]])).toEqual(picks);
              // A job that is not on the table.
              expect(validPicks(s, role, [{ workerId: picks[0].workerId, companyUid: 'gone' }])).toEqual([]);
              // Taking the first move back keeps only what still fits, and the engine accepts it.
              const rest = validPicks(s, role, picks.slice(1));
              expect(rest.every((p) => picks.includes(p))).toBe(true);
              if (rest.length) {
                const after = performBasicAction(s, role, cardId, { kind: 'assign_workers', assignments: rest });
                expect(after).not.toBe(s);
              }
              checked++;
            }
          }
          s = runHegemonyAiStep(s);
        }
      }
    }
    expect(checked).toBeGreaterThan(5);
  }, 60_000);
});
