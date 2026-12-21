import { cardDef } from '../data/cards';
import { RIVAL_TILES, SITE_SLOTS, SITE_TILES, boardSide, researchSpace, rivalTile } from '../data/board';
import type { ArnakState, Effect, Res } from '../types';
import { addLog, artifactSlots, emitCutscene, freeSpaces, isDiscovered, itemSlots, shuffle, siteEffect, siteName } from './core';

const ROMAN = ['I', 'II', 'III', 'IV', 'V'];

/** Build (first round) or reshuffle the rival's action stack. */
export function rivalSetupRound(state: ArnakState, first: boolean): void {
  const r = state.rival;
  if (!r) return;
  if (first) {
    const arch = RIVAL_TILES.filter((t) => t.color === 'arch').map((t) => t.id);
    const actions = ['discover', 'item', 'artifact', 'research', 'guardian'] as const;
    const redPicks = new Set(shuffle(state, [...actions]).slice(0, r.difficulty));
    const chosen = actions.map((a) => RIVAL_TILES.find((t) => t.action === a && t.color === (redPicks.has(a) ? 'red' : 'green'))!.id);
    const tiles = [...arch, ...chosen];
    const arrows = shuffle(state, ['left', 'left', 'left', 'left', 'left', 'right', 'right', 'right', 'right', 'right'] as const);
    r.arrows = {};
    tiles.forEach((id, i) => (r.arrows[id] = arrows[i]));
    r.stack = shuffle(state, tiles);
    r.used = [];
  } else {
    r.stack = shuffle(state, [...r.stack, ...r.used]);
    r.used = [];
  }
}

function decisionArrow(state: ArnakState): 'left' | 'right' {
  const r = state.rival!;
  const next = r.stack[0] ?? r.used[0];
  return next ? r.arrows[next] ?? 'left' : 'left';
}

function effectOffers(effects: Effect[], res: Res): boolean {
  for (const e of effects) {
    if (e.k === 'gain' && (e.r[res] ?? 0) > 0) return true;
    if ((e.k === 'useUp' || e.k === 'pay') && effectOffers(e.then, res)) return true;
    if (e.k === 'choose' && e.options.some((o) => effectOffers(o, res))) return true;
  }
  return false;
}

function rivalPlaced(state: ArnakState): number {
  return state.board.sites.reduce((n, s) => n + s.spaces.filter((o) => o?.player === -1).length, 0);
}

function pickByArrow<T>(items: T[], col: (t: T) => number, dir: 'left' | 'right'): T | undefined {
  if (!items.length) return undefined;
  return [...items].sort((a, b) => (dir === 'left' ? col(a) - col(b) : col(b) - col(a)))[0];
}

function rivalResearch(state: ArnakState, takeAssistant: boolean): void {
  const r = state.rival!;
  const dir = decisionArrow(state);
  if (r.glass === 'temple') {
    const stacks = [1, 2].filter((i) => state.board.templeStacks[i] > 0);
    if (stacks.length) {
      const s = stacks.length === 2 ? (dir === 'left' ? 1 : 2) : stacks[0];
      state.board.templeStacks[s] -= 1;
      r.templeTiles.push(6);
      const summary = 'The rival takes a 6-point temple tile.';
      addLog(state, -1, summary);
      emitCutscene(state, { kind: 'temple', player: -1, templePoints: 6, summary });
    }
  } else {
    const side = boardSide(state);
    const next = researchSpace(side, r.glass).next;
    const dest = next.length > 1 ? (dir === 'left' ? next[0] : next[next.length - 1]) : next[0];
    r.glass = dest;
    if (dest === 'temple') {
      r.templeOrder = state.board.templeArrivals++;
      state.board.lostTempleBonus.shift();
      addLog(state, -1, 'The rival reaches the Lost Temple!');
    } else {
      addLog(state, -1, `The rival advances its magnifying glass to row ${researchSpace(side, dest).row}.`);
      if (state.board.researchBonus[dest]) {
        delete state.board.researchBonus[dest];
        addLog(state, -1, 'The rival removes a research bonus tile.');
      }
      // Snake Temple top row: several tiles, so the decision arrow picks the one that goes.
      const rowTiles = state.board.rowBonus ?? [];
      const slot = researchSpace(side, dest).bonusRow
        ? pickByArrow(rowTiles.map((_, i) => i).filter((i) => rowTiles[i]), (i) => i, dir)
        : undefined;
      if (slot !== undefined) {
        rowTiles[slot] = null;
        addLog(state, -1, 'The rival removes a research bonus tile.');
      }
      // Snake Temple rescue space: the top survivor, on top of any assistant from the supply board.
      if (researchSpace(side, dest).idol && state.board.rescueStack?.length) {
        state.board.rescueStack.shift();
        r.assistantsTaken += 1;
        addLog(state, -1, 'The rival rescues the top assistant from the research track.');
      }
    }
  }
  if (takeAssistant) {
    const stacks = state.board.assistantStacks;
    const max = Math.max(...stacks.map((s) => s.length));
    if (max > 0) {
      const candidates = stacks.map((s, i) => ({ s, i })).filter((x) => x.s.length === max);
      const pick = pickByArrow(candidates, (x) => x.i, dir)!;
      pick.s.shift();
      r.assistantsTaken += 1;
      addLog(state, -1, 'The rival removes an assistant from the supply board.');
    }
  }
}

/** Resolve one rival action tile. */
export function rivalTakeTurn(state: ArnakState): void {
  const r = state.rival;
  if (!r) return;
  const id = r.stack.shift();
  if (!id) return;
  r.used.push(id);
  r.lastAction = id;
  state.lastEvent = `rival:${id}`;
  const tile = rivalTile(id);
  const dir = decisionArrow(state);
  const round = state.round;
  const roundV = round >= 5;

  switch (tile.action) {
    case 'dig': {
      if (rivalPlaced(state) >= 6) {
        addLog(state, -1, 'The rival has no archaeologists left.');
        return;
      }
      const res = tile.resource!;
      const candidates = state.board.sites.filter((s) => isDiscovered(s) && freeSpaces(s).length > 0 && effectOffers(siteEffect(s), res));
      if (!candidates.length) {
        addLog(state, -1, `The rival finds no free site offering ${res}s.`);
        return;
      }
      const topRow = Math.max(...candidates.map((s) => SITE_SLOTS[s.index].row));
      const site = pickByArrow(candidates.filter((s) => SITE_SLOTS[s.index].row === topRow), (s) => SITE_SLOTS[s.index].col, dir)!;
      site.spaces[freeSpaces(site)[0]] = { player: -1 };
      addLog(state, -1, `The rival digs at ${siteName(site)} to deny you ${res}s.`);
      return;
    }
    case 'discover': {
      const spec = tile.discover![round - 1];
      if (!spec || spec.level === 0) {
        addLog(state, -1, `The rival does nothing this turn (round ${ROMAN[round - 1]}).`);
        return;
      }
      if (rivalPlaced(state) >= 6 || !state.board.siteStacks[spec.level].length) return;
      const open = state.board.sites.filter((s) => s.level === spec.level && !isDiscovered(s));
      if (!open.length) {
        addLog(state, -1, 'The rival finds no undiscovered site.');
        return;
      }
      const bottomRow = Math.min(...open.map((s) => SITE_SLOTS[s.index].row));
      const site = pickByArrow(open.filter((s) => SITE_SLOTS[s.index].row === bottomRow), (s) => SITE_SLOTS[s.index].col, dir)!;
      site.spaces[0] = { player: -1 };
      const [up, down] = site.idols;
      site.idols = [];
      if (up) {
        if (r.idolsUnique.includes(up)) r.idolsDupes += 1;
        else r.idolsUnique.push(up);
      }
      if (down) r.idolsDupes += 1;
      site.tile = state.board.siteStacks[spec.level].shift()!;
      if (spec.guardian) site.guardian = state.board.guardianStack.shift() ?? null;
      const t = SITE_TILES.find((x) => x.id === site.tile);
      const summary = `The rival discovers a level-${spec.level} site${spec.guardian ? ' and awakens a guardian' : ''}${t ? '' : ''}.`;
      addLog(state, -1, summary);
      emitCutscene(state, {
        kind: site.guardian ? 'guardian_awaken' : 'discover',
        player: -1,
        siteIdx: site.index,
        level: spec.level,
        ...(site.guardian ? { guardianId: site.guardian } : {}),
        summary,
      });
      return;
    }
    case 'item':
    case 'artifact': {
      const slots = (tile.action === 'item' ? itemSlots(state) : artifactSlots(state)).filter((i) => state.board.cardRow[i]);
      if (!slots.length) return;
      const pts = (i: number) => cardDef(state.board.cardRow[i]!).points;
      const target = tile.color === 'red' ? Math.max(...slots.map(pts)) : Math.min(...slots.map(pts));
      const slot = pickByArrow(slots.filter((i) => pts(i) === target), (i) => i, dir)!;
      const cid = state.board.cardRow[slot]!;
      state.board.cardRow[slot] = null;
      r.cards.push(cid);
      addLog(state, -1, `The rival takes the ${cardDef(cid).name}.`);
      return;
    }
    case 'research': {
      if (tile.color === 'green' && roundV) {
        addLog(state, -1, 'The rival rests (round V).');
        return;
      }
      rivalResearch(state, true);
      return;
    }
    case 'guardian': {
      if (tile.color === 'green' && roundV) {
        addLog(state, -1, 'The rival rests (round V).');
        return;
      }
      const sites = state.board.sites.filter((s) => s.guardian && s.spaces.some((o) => o?.player === -1));
      if (sites.length) {
        const topRow = Math.max(...sites.map((s) => SITE_SLOTS[s.index].row));
        const site = pickByArrow(sites.filter((s) => SITE_SLOTS[s.index].row === topRow), (s) => SITE_SLOTS[s.index].col, dir)!;
        const guardianId = site.guardian!;
        r.guardians.push(guardianId);
        site.guardian = null;
        const summary = `The rival overcomes the guardian at ${siteName(site)}.`;
        addLog(state, -1, summary);
        emitCutscene(state, {
          kind: 'guardian_defeat',
          player: -1,
          siteIdx: site.index,
          guardianId,
          summary,
        });
        return;
      }
      rivalResearch(state, false);
      return;
    }
  }
}
