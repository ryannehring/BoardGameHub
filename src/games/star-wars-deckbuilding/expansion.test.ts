import { describe, expect, it } from 'vitest';
import { takeAiStep } from './ai';
import { BASES, CARDS, getCardDef, getGalaxyDeckTemplateIds } from './data';
import {
  activateBaseAbility,
  activateCardAbility,
  attackGalaxyCard,
  attackOpponent,
  canAttackGalaxyCard,
  canPurchaseGalaxyCard,
  canPurchaseOuterRimPilot,
  chooseNextBase,
  createStarWarsDeckGame,
  endTurn,
  getBaseAbilityAvailability,
  getCardAbilityAvailability,
  getEffectiveCardAttack,
  getEffectivePurchaseCost,
  getOpponent,
  getPlayer,
  getReadyTotalAttack,
  playCard,
  purchaseGalaxyCard,
  purchaseOuterRimPilot,
} from './engine';
import { attackGalaxyShip, canPayOffNeutral, getRowShipAttack, payOffNeutral, resolvePick } from './expansionEngine';
import { createSeededRng } from '../../hub/random';
import { seatFaction } from './factions';
import type { CardInstance, FactionId, MatchSettings, StarWarsDeckState } from './types';

function mk(state: StarWarsDeckState, defId: string): CardInstance {
  return { uid: `t-${state.nextUid++}`, defId, damage: 0, attacked: false, abilityUsed: false, bonusAttack: 0 };
}

/** Every card instance in the game, wherever it is. */
function allCards(state: StarWarsDeckState): CardInstance[] {
  const out: CardInstance[] = [];
  for (const p of state.players) {
    out.push(...p.deck, ...p.hand, ...p.inPlay, ...p.capitalShips, ...p.discard, ...(p.exile ?? []));
    if (p.activeBase?.underCards) out.push(...p.activeBase.underCards);
  }
  out.push(...state.galaxyDeck, ...state.galaxyRow, ...state.galaxyDiscard, ...state.outerRimPilots, ...state.exiled);
  for (const pr of [state.prompt, ...state.pendingStartPrompts]) {
    if (!pr) continue;
    if (pr.type === 'pick' && pr.held) out.push(...pr.held);
    if (pr.type === 'coruscant-scry') out.push(...pr.cards);
    if (pr.type === 'reveal-galaxy-top' || pr.type === 'jerjerrod-scry') out.push(pr.card);
  }
  return out;
}

function settingsFor(edition: 'og' | 'cw', empire: FactionId, rebel: FactionId): Partial<MatchSettings> {
  return { edition, factions: { empire, rebel }, basePool: 'full', basesToWin: 3, allowAttackNeutral: false, payOffNeutral: true };
}

function playAiGame(settings: Partial<MatchSettings>, seed: number) {
  let state = createStarWarsDeckGame({ empireAI: true, rebelAI: true, seed, settings });
  const total = allCards(state).length;
  const playedDefs = new Set<string>();
  let steps = 0;
  while (!state.winner && steps < 6000) {
    const next = takeAiStep(state);
    expect(next).not.toBe(state);
    // Saves and LAN sync go through JSON
    state = JSON.parse(JSON.stringify(next));
    for (const p of state.players) for (const c of p.inPlay) playedDefs.add(c.defId);
    steps++;
  }
  const cards = allCards(state);
  expect(cards.length).toBe(total);
  expect(new Set(cards.map((c) => c.uid)).size).toBe(total);
  return { state, steps, playedDefs };
}

/**
 * A player that makes random legal choices: plays cards, uses abilities, skips optional choices,
 * buys, attacks and ends turns at random. Prompts that are not expansion picks use the AI.
 */
function randomStep(state: StarWarsDeckState, rand: () => number, used: Set<string>): StarWarsDeckState {
  const pickOne = <T,>(xs: T[]): T => xs[Math.floor(rand() * xs.length)];
  if (state.prompt) {
    const pr = state.prompt;
    if (pr.type === 'pick') {
      used.add(`pick:${pr.kind}`);
      const enabled = pr.options.filter((o) => !o.disabled).map((o) => o.id);
      const min = Math.min(pr.min, enabled.length);
      const n = min + Math.floor(rand() * (Math.min(pr.max, enabled.length) - min + 1));
      const shuffled = [...enabled].sort(() => rand() - 0.5);
      return resolvePick(state, shuffled.slice(0, n));
    }
    if (pr.type === 'choose-base') {
      return chooseNextBase(state, pickOne(getPlayer(state, pr.faction).availableBaseIds));
    }
    return takeAiStep(state);
  }
  const seat = state.activeFaction;
  const me = getPlayer(state, seat);
  const opp = getOpponent(state, seat);
  const actions: Array<() => StarWarsDeckState> = [];
  for (const c of me.hand) actions.push(() => playCard(state, c.uid), () => playCard(state, c.uid));
  for (const c of [...me.inPlay, ...me.capitalShips]) {
    const a = getCardAbilityAvailability(state, c);
    if (a.hasAbility && a.canUse) {
      actions.push(() => {
        used.add(getCardDef(c.defId).effect);
        return activateCardAbility(state, c.uid);
      });
    }
  }
  const base = getBaseAbilityAvailability(state);
  if (base.canUse) actions.push(() => activateBaseAbility(state));
  for (const c of state.galaxyRow) {
    if (canPurchaseGalaxyCard(state, c.uid)) actions.push(() => purchaseGalaxyCard(state, c.uid));
    if (canAttackGalaxyCard(state, c.uid)) actions.push(() => attackGalaxyCard(state, c.uid));
    if (getRowShipAttack(state, c.uid)?.canAttack) actions.push(() => attackGalaxyShip(state, c.uid));
    if (canPayOffNeutral(state, c.uid) && rand() < 0.2) actions.push(() => payOffNeutral(state, c.uid));
  }
  if (canPurchaseOuterRimPilot(state) && rand() < 0.3) actions.push(() => purchaseOuterRimPilot(state));
  if (getReadyTotalAttack(state) > 0 && (opp.activeBase || opp.capitalShips.length > 0)) {
    actions.push(() => attackOpponent(state, undefined, opp.capitalShips[0]?.uid));
  }
  if (actions.length === 0 || rand() < 0.08) return endTurn(state);
  const next = pickOne(actions)();
  return next === state ? endTurn(state) : next;
}

function playRandomGame(settings: Partial<MatchSettings>, seed: number, used: Set<string>) {
  let state = createStarWarsDeckGame({ seed, settings });
  const total = allCards(state).length;
  const rand = createSeededRng(seed * 7 + 1).next;
  let steps = 0;
  while (!state.winner && steps < 4000) {
    const next = randomStep(state, rand, used);
    expect(next).not.toBe(state);
    state = JSON.parse(JSON.stringify(next));
    const cards = allCards(state);
    if (cards.length !== total) throw new Error(`card count ${cards.length} != ${total} after step ${steps}`);
    steps++;
  }
  expect(new Set(allCards(state).map((c) => c.uid)).size).toBe(total);
  return { state, steps };
}

describe('Clone Wars Edition & Mandalorian Faction Pack', () => {
  it('has the full printed catalogue: 30 cards per faction deck, 10 bases each, 10-card starters', () => {
    const galaxy = (aff: string, set?: string) =>
      CARDS.filter((c) => c.affiliation === aff && (set ? c.set === set : true)).reduce((s, c) => s + c.copiesInGalaxy, 0);
    expect(galaxy('republic')).toBe(30);
    expect(galaxy('separatist')).toBe(30);
    expect(galaxy('mandalorian')).toBe(30);
    expect(galaxy('neutral', 'cw')).toBe(30);
    for (const f of ['republic', 'separatist', 'mandalorian']) {
      expect(BASES.filter((b) => b.faction === f)).toHaveLength(10);
      expect(BASES.filter((b) => b.faction === f && b.isStarterPool)).toHaveLength(5);
    }
    expect(getGalaxyDeckTemplateIds(['separatist', 'republic'], 'cw')).toHaveLength(90);
    expect(getGalaxyDeckTemplateIds(['mandalorian', 'rebel'], 'og')).toHaveLength(90);
    expect(getGalaxyDeckTemplateIds()).toHaveLength(90);
  });

  it('sets up Clone Wars: Separatists first, Force with the Republic, own starters and bases, personal exile piles', () => {
    const s = createStarWarsDeckGame({ seed: 7, settings: settingsFor('cw', 'separatist', 'republic') });
    expect(s.activeFaction).toBe('empire');
    expect(seatFaction(s, 'empire')).toBe('separatist');
    expect(s.forceTrack).toBe(3);
    expect(s.players[0].activeBase?.defId).toBe('base-sep-xorrn');
    expect(s.players[1].activeBase?.defId).toBe('base-rep-rishi');
    expect(s.players[0].exile).toEqual([]);
    expect(s.outerRimPilots[0].defId).toBe('cwn-outer-rim-pilot');
    const ids = [...s.players[1].deck, ...s.players[1].hand].map((c) => c.defId);
    expect(ids.filter((id) => id === 'rep-shuttle')).toHaveLength(7);
    for (const c of [...s.galaxyDeck, ...s.galaxyRow]) {
      expect(['separatist', 'republic', 'neutral']).toContain(getCardDef(c.defId).affiliation);
      if (getCardDef(c.defId).affiliation === 'neutral') expect(getCardDef(c.defId).set).toBe('cw');
    }
  });

  it('keeps the original game unchanged when no expansion is chosen', () => {
    const s = createStarWarsDeckGame({ seed: 7 });
    expect(s.settings.factions).toBeUndefined();
    expect(s.settings.edition).toBeUndefined();
    expect(s.players[0].exile).toBeUndefined();
    expect(s.activeFaction).toBe('empire');
    expect(s.players[0].activeBase?.defId).toBe('base-lothal');
  });

  it('Mandalorians replace a faction: random first player, the other player starts with the Force', () => {
    const firsts = new Set<string>();
    for (let seed = 1; seed < 12; seed++) {
      const s = createStarWarsDeckGame({ seed, settings: settingsFor('og', 'mandalorian', 'rebel') });
      firsts.add(s.activeFaction);
      expect(s.forceTrack).toBe(s.activeFaction === 'empire' ? 3 : -3);
      expect(s.players[0].activeBase?.defId).toBe('base-man-concord-dawn');
      expect(s.players[0].exile).toBeUndefined();
      expect([...s.galaxyDeck, ...s.galaxyRow].some((c) => getCardDef(c.defId).affiliation === 'empire')).toBe(false);
    }
    expect(firsts.size).toBe(2);
  });

  it('applies passive attack bonuses (BARC, Anakin, Magnaguard, Rex, Felucia, Arquitens, Rodian row bonus)', () => {
    const s = createStarWarsDeckGame({ seed: 3, settings: settingsFor('cw', 'separatist', 'republic') });
    const rep = getPlayer(s, 'rebel');
    s.activeFaction = 'rebel';
    const barc = mk(s, 'rep-barc-trooper');
    const clone = mk(s, 'rep-clone-trooper');
    rep.inPlay = [barc];
    expect(getEffectiveCardAttack(s, barc, false)).toBe(0);
    rep.inPlay = [barc, clone];
    expect(getEffectiveCardAttack(s, barc, false)).toBe(2);
    const anakin = mk(s, 'rep-anakin-skywalker');
    s.forceTrack = 2;
    expect(getEffectiveCardAttack(s, anakin, false)).toBe(7);
    s.forceTrack = -1;
    expect(getEffectiveCardAttack(s, anakin, false)).toBe(4);

    s.activeFaction = 'empire';
    const sep = getPlayer(s, 'empire');
    const magna = mk(s, 'sep-magnaguard');
    const grievous = mk(s, 'sep-general-grievous');
    sep.inPlay = [magna, grievous];
    expect(getEffectiveCardAttack(s, grievous, false)).toBe(7); // 5 + 2 (Force with Separatists)
    sep.activeBase = { defId: 'base-sep-felucia', damage: 0, abilityUsed: false, passiveUsedThisTurn: false };
    expect(getEffectiveCardAttack(s, magna, false)).toBe(4); // Droid +1 on Felucia

    const og = createStarWarsDeckGame({ seed: 4 });
    const rodian = mk(og, 'neu-rodian');
    expect(getEffectiveCardAttack(og, rodian, false)).toBe(2);
    expect(getEffectiveCardAttack(og, rodian, true)).toBe(4);
  });

  it('B2 Battle Droid exiles a Separatist row card into its own exile pile, then Droideka gains 2', () => {
    let s = createStarWarsDeckGame({ seed: 5, settings: settingsFor('cw', 'separatist', 'republic') });
    const sep = getPlayer(s, 'empire');
    const b2 = mk(s, 'sep-b2-battle-droid');
    const deka = mk(s, 'sep-droideka');
    const rowSep = mk(s, 'sep-stap');
    s.galaxyRow[0] = rowSep;
    sep.hand.push(b2, deka);
    s = playCard(s, b2.uid);
    s = playCard(s, deka.uid);
    expect(getEffectiveCardAttack(s, getPlayer(s, 'empire').inPlay[1], false)).toBe(3);
    s = activateCardAbility(s, b2.uid);
    expect(s.prompt?.type).toBe('pick');
    const handBefore = getPlayer(s, 'empire').hand.length;
    s = resolvePick(s, [rowSep.uid]);
    const after = getPlayer(s, 'empire');
    expect(after.exile?.map((c) => c.uid)).toContain(rowSep.uid);
    expect(after.hand.length).toBe(handBefore + 1);
    expect(s.galaxyRow).toHaveLength(6);
    expect(getEffectiveCardAttack(s, after.inPlay[1], false)).toBe(5);
  });

  it('Obi-Wan Kenobi jumps to hand when revealed, and V-19 lets you discard the next card', () => {
    let s = createStarWarsDeckGame({ seed: 6, settings: settingsFor('cw', 'separatist', 'republic') });
    s = endTurn(s);
    while (s.prompt) s = takeAiStep(s);
    const rep = getPlayer(s, 'rebel');
    const v19 = mk(s, 'rep-v19-torrent');
    const obi = mk(s, 'rep-obi-wan-kenobi');
    const shuttle = mk(s, 'rep-shuttle');
    rep.hand.push(v19);
    rep.deck.push(shuttle, obi);
    s = playCard(s, v19.uid);
    s = activateCardAbility(s, v19.uid);
    expect(getPlayer(s, 'rebel').hand.some((c) => c.uid === obi.uid)).toBe(true);
    expect(s.prompt?.type === 'pick' && s.prompt.shownDefIds).toEqual(['rep-shuttle']);
    s = resolvePick(s, ['discard']);
    expect(getPlayer(s, 'rebel').discard.some((c) => c.uid === shuttle.uid)).toBe(true);
  });

  it('Underworld Contact and Glavis Ringworld discount purchases once', () => {
    let s = createStarWarsDeckGame({ seed: 8, settings: settingsFor('cw', 'mandalorian', 'republic') });
    s.activeFaction = 'empire';
    s.forceTrack = -2;
    const p = getPlayer(s, 'empire');
    p.activeBase = { defId: 'base-man-glavis-ringworld', damage: 0, abilityUsed: false, passiveUsedThisTurn: false };
    const contact = mk(s, 'cwn-underworld-contact');
    p.hand.push(contact);
    s = playCard(s, contact.uid);
    s = activateCardAbility(s, contact.uid);
    expect(getEffectivePurchaseCost(s, 'cwn-hutt-fighter')).toBe(1);
    expect(getEffectivePurchaseCost(s, 'man-koska-reeves')).toBe(3);
    const hutt = mk(s, 'cwn-hutt-fighter');
    s.galaxyRow[0] = hutt;
    s.turnPool.resources = 10;
    s = purchaseGalaxyCard(s, hutt.uid);
    expect(s.turnPool.resources).toBe(9);
    expect(getEffectivePurchaseCost(s, 'cwn-hutt-fighter')).toBe(3);
  });

  it('Koska Reeves attacks a neutral unit alone for Resources equal to its cost; Assassin Droid lets others join', () => {
    let s = createStarWarsDeckGame({ seed: 9, settings: settingsFor('cw', 'mandalorian', 'republic') });
    s.activeFaction = 'empire';
    const p = getPlayer(s, 'empire');
    const koska = mk(s, 'man-koska-reeves');
    const soldier = mk(s, 'man-soldier');
    const target = mk(s, 'cwn-zam-wesell');
    s.galaxyRow[0] = target;
    p.inPlay = [koska, soldier];
    s.turnPool.resources = 0;
    expect(canAttackGalaxyCard(s, target.uid, [koska.uid, soldier.uid])).toBe(false);
    expect(canAttackGalaxyCard(s, target.uid, [soldier.uid])).toBe(false);
    expect(canAttackGalaxyCard(s, target.uid, [koska.uid])).toBe(true);
    s = attackGalaxyCard(s, target.uid);
    expect(s.turnPool.resources).toBe(3);
    expect(getPlayer(s, 'empire').inPlay.find((c) => c.uid === soldier.uid)?.attacked).toBe(false);

    const droid = mk(s, 'cwn-assassin-droid');
    const big = mk(s, 'cwn-hondo-ohnaka');
    s.galaxyRow[1] = big;
    getPlayer(s, 'empire').inPlay.push(droid);
    expect(canAttackGalaxyCard(s, big.uid, [droid.uid])).toBe(false);
    expect(canAttackGalaxyCard(s, big.uid, [droid.uid, soldier.uid])).toBe(false);
    getPlayer(s, 'empire').inPlay.push(mk(s, 'man-soldier'));
    const ids = getPlayer(s, 'empire').inPlay.filter((c) => !c.attacked).map((c) => c.uid);
    expect(canAttackGalaxyCard(s, big.uid, ids)).toBe(true);
  });

  it('Mandalorian Hijacker destroys a row capital ship and may take it; Trask lets units attack its target', () => {
    let s = createStarWarsDeckGame({ seed: 10, settings: settingsFor('og', 'mandalorian', 'rebel') });
    s.activeFaction = 'empire';
    const p = getPlayer(s, 'empire');
    const hij = mk(s, 'man-hijacker');
    const ship = mk(s, 'neu-gozanti');
    s.galaxyRow[2] = { ...ship, defId: CARDS.find((c) => c.type === 'capital-ship' && (c.hp ?? 9) <= 4 && !c.set)!.id };
    const shipUid = s.galaxyRow[2].uid;
    p.inPlay = [hij];
    const info = getRowShipAttack(s, shipUid);
    expect(info?.mode).toBe('hijacker');
    expect(info?.canAttack).toBe(true);
    s = attackGalaxyShip(s, shipUid);
    expect(s.prompt?.type === 'pick' && s.prompt.kind).toBe('hijack-buy');
    s = resolvePick(s, ['take']);
    const after = getPlayer(s, 'empire');
    expect(after.hand.some((c) => c.uid === shipUid)).toBe(true);
    expect(after.inPlay.some((c) => c.uid === hij.uid)).toBe(false);
    expect(s.galaxyRow).toHaveLength(6);
  });

  it('pays off a neutral row card under the Clone Wars optional rule', () => {
    let s = createStarWarsDeckGame({ seed: 11, settings: settingsFor('cw', 'separatist', 'republic') });
    const n = mk(s, 'cwn-embo');
    s.galaxyRow[0] = n;
    s.turnPool.resources = 4;
    s = payOffNeutral(s, n.uid);
    expect(s.turnPool.resources).toBe(0);
    expect(s.galaxyDiscard.some((c) => c.uid === n.uid)).toBe(true);
  });

  it('loads an original-edition save made before the expansions and plays it to the end', () => {
    let s = createStarWarsDeckGame({ seed: 12, empireAI: true, rebelAI: true });
    // Old saves have no expansion fields at all
    const old = JSON.parse(JSON.stringify(s)) as StarWarsDeckState;
    delete (old.settings as Partial<MatchSettings>).edition;
    for (const p of old.players) delete p.exile;
    s = old;
    let steps = 0;
    while (!s.winner && steps < 6000) {
      s = JSON.parse(JSON.stringify(takeAiStep(s)));
      steps++;
    }
    expect(s.winner).not.toBeNull();
  });

  const MATCHUPS: Array<[string, 'og' | 'cw', FactionId, FactionId]> = [
    ['Clone Wars', 'cw', 'separatist', 'republic'],
    ['Mandalorians vs Rebels', 'og', 'mandalorian', 'rebel'],
    ['Empire vs Mandalorians', 'og', 'empire', 'mandalorian'],
    ['Separatists vs Mandalorians', 'cw', 'separatist', 'mandalorian'],
    ['Cross-edition Empire vs Republic', 'cw', 'empire', 'republic'],
  ];

  it.each(MATCHUPS)('AI plays %s to the end with JSON round trips and no lost cards', (_label, edition, a, b) => {
    const { state } = playAiGame(settingsFor(edition, a, b), 101);
    expect(state.winner).not.toBeNull();
  });

  it('random legal play reaches the end in every matchup without losing cards', () => {
    const used = new Set<string>();
    for (const [, edition, a, b] of MATCHUPS) {
      const seeds = process.env.SWDB_SEEDS ? Array.from({ length: Number(process.env.SWDB_SEEDS) }, (_, i) => i + 1) : [1];
      for (const seed of seeds) {
        const r = playRandomGame(settingsFor(edition, a, b), seed, used);
        if (process.env.SWDB_DEBUG) console.log(edition, a, b, seed, r.state.winner, r.steps);
      }
    }
    if (process.env.SWDB_DEBUG) console.log([...used].sort().join(' '));
    expect(used.size).toBeGreaterThan(30);
  });
});
