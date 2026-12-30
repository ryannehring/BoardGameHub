import { describe, expect, it } from 'vitest';
import { createSeededRng } from '../../hub/random';
import { chooseAiAction, computerToMove, playComputerStep } from './ai';
import {
  ALL_KINGDOM_CARDS,
  BASE_KINGDOM_CARDS,
  COUNCIL_IDS,
  FACTION_CARDS,
  FACTION_LIST,
  HQ_CARDS,
  LOCATION_ORDER,
  REGION_IDS,
  TACTICS,
  WILD_KINGDOM_CARDS,
} from './data';
import { applyOkcAction, createOkcGame } from './engine';
import { nextStep, powerFor, usablePowers, whyNot } from './powers';
import {
  canStealKingdomSlot,
  computeClashStrength,
  everyCard,
  getCardLore,
  getCardVotes,
  getEffectiveCardDef,
  playerOf,
  whoMustAct,
} from './rules';
import { badgeLetters, choosingOrder, finalRows, momentOf, newsFor, tieReason, turnLine, wordsFor } from './tell';
import type { CardInstance, FactionId, OkcAction, OkcConfig, OkcState, PlacedRegionCard, RegionId } from './types';

const PEOPLES: FactionId[] = ['nobility', 'uprising', 'clans', 'gathering'];

const match = (peoples: FactionId[], more: Partial<OkcConfig> & { computers?: boolean } = {}): OkcState =>
  createOkcGame({
    players: peoples.map((faction, i) => ({ id: `p${i + 1}`, name: `N${i + 1}`, faction, isAi: Boolean(more.computers) })),
    maxRounds: 5,
    seed: 42,
    ...more,
  });

let uids = 0;
const card = (defId: string, ownerId = 'p1', more: Partial<CardInstance> = {}): CardInstance => ({
  uid: `t${++uids}`,
  defId,
  ownerId,
  originalFaction: FACTION_CARDS[defId].faction,
  deployInfluence: 0,
  tempCommands: [],
  tempTraits: [],
  ...more,
});
const placed = (defId: string, ownerId = 'p1', more: Partial<PlacedRegionCard> = {}): PlacedRegionCard => ({
  card: card(defId, ownerId),
  ownerId,
  revealed: true,
  ...more,
});

/** Goes on, and fails when the engine says no. */
function does(state: OkcState, action: OkcAction): OkcState {
  const next = applyOkcAction(state, action);
  expect(next, JSON.stringify(action)).not.toBe(state);
  return next;
}
const pass = (state: OkcState) => does(state, { type: 'PASS_STEP', playerId: state.activePlayerId });
const use = (state: OkcState, playerId: string, power: string, ...picks: string[][]) =>
  does(state, { type: 'USE_POWER', playerId, power, picks });

/** Answers every step with the first choices that are allowed. */
function anyPicks(state: OkcState, playerId: string, power: string): string[][] {
  const rule = powerFor(state, playerOf(state, playerId), power)!;
  let picks: string[][] = [];
  for (;;) {
    const next = nextStep(rule, picks);
    picks = next.picks;
    if (!next.step) return picks;
    picks = [...picks, next.step.choices.slice(0, Math.max(1, next.step.min)).map((c) => c.id)];
  }
}
function answerQuestions(state: OkcState): OkcState {
  let now = state;
  while (now.questions?.length) {
    const { id, playerId } = now.questions[0];
    now = use(now, playerId, `q:${id}`, ...anyPicks(now, playerId, `q:${id}`));
  }
  return now;
}

/** The highlands fight first, with these cards; `p1` is first in the turn order. */
function battle(peoples: FactionId[], cards: PlacedRegionCard[], prepare: (state: OkcState) => void = () => {}): OkcState {
  const state = match(peoples);
  state.orderTrack = state.players.map((p) => p.id);
  state.phase = 'summer_clash_order';
  state.activePlayerId = state.orderTrack[state.orderTrack.length - 1];
  state.regionCards.highlands = cards;
  prepare(state);
  return does(state, { type: 'SET_CLASH_ORDER', playerId: state.activePlayerId, order: ['highlands', 'plateau', 'lowlands'] });
}
function everybodyPasses(state: OkcState): OkcState {
  let now = state;
  const region = now.currentClashIndex;
  while (now.phase === 'summer_clash_day' && now.currentClashIndex === region) now = pass(now);
  return now;
}

describe('The Old King’s Crown: the cards', () => {
  it('has 14 basic and 5 Site of Power cards for each people, 16 Tactics, 51 and 15 Kingdom cards', () => {
    expect(BASE_KINGDOM_CARDS).toHaveLength(51);
    expect(WILD_KINGDOM_CARDS).toHaveLength(15);
    expect(Object.keys(TACTICS)).toHaveLength(16);
    for (const people of FACTION_LIST) {
      const cards = Object.values(FACTION_CARDS).filter((c) => c.faction === people);
      const basic = cards.filter((c) => !c.loreCost);
      expect(basic).toHaveLength(14);
      expect(basic.filter((c) => c.startsInHand)).toHaveLength(1);
      expect(cards.length - basic.length + Object.values(HQ_CARDS).filter((h) => h.faction === people).length).toBe(5);
    }
  });

  it('is dealt from a seed, always the same way, with the Heir in every hand', () => {
    const a = match(PEOPLES, { seed: 20261206 });
    expect(a).toEqual(match(PEOPLES, { seed: 20261206 }));
    expect(a.kingdomDeck).not.toEqual(match(PEOPLES, { seed: 99887766 }).kingdomDeck);
    for (const p of a.players) {
      expect([p.hand.length, p.deck.length, p.supportersReady]).toEqual([6, 8, 5]);
      expect(p.hand.some((c) => getEffectiveCardDef(c).archetype === 'heir')).toBe(true);
    }
    const wild = match(PEOPLES, { wildKingdomCount: 10 });
    expect(wild.kingdomDeck.length + wild.greatRoad.filter(Boolean).length).toBe(30);
  });
});

describe('The Old King’s Crown: whole matches', () => {
  const start = (seed: number, computers: boolean) =>
    match([...PEOPLES.slice(seed % 4), ...PEOPLES.slice(0, seed % 4)].slice(0, 2 + (seed % 3)), {
      seed: seed * 7919 + 1,
      computers,
      maxRounds: ([4, 5, 6] as const)[seed % 3],
      wildKingdomCount: ([0, 5, 10, 15] as const)[seed % 4],
    });

  /** Somebody who taps on anything that can be tapped. */
  function anyMove(state: OkcState, dice: () => number): OkcAction {
    const pick = <T>(items: readonly T[]) => items[Math.floor(dice() * items.length)];
    const playerId = pick(whoMustAct(state));
    const me = playerOf(state, playerId);
    const mixed = <T>(items: readonly T[]) => [...items].sort(() => dice() - 0.5);
    const useAny = (power: string): OkcAction => {
      let picks: string[][] = [];
      for (;;) {
        const next = nextStep(powerFor(state, me, power)!, picks);
        picks = next.picks;
        if (!next.step) return { type: 'USE_POWER', playerId, power, picks };
        const { min, max, choices } = next.step;
        picks = [...picks, mixed(choices).slice(0, min + Math.floor(dice() * (max - min + 1))).map((c) => c.id)];
      }
    };
    if (state.questions?.length) return useAny(`q:${state.questions.find((q) => q.playerId === playerId)!.id}`);
    const powers = usablePowers(state, me);
    if (powers.length && (state.phase === 'summer_claim_reward' || dice() < 0.7)) return useAny(pick(powers));
    const hand = mixed(me.hand.map((c) => c.uid));
    switch (state.phase) {
      case 'spring_bids':
        return { type: 'SUBMIT_BID', playerId, cardUid: hand[0] };
      case 'spring_resolve_bids':
        return { type: 'KEEP_BID', playerId };
      case 'spring_heralds':
        return { type: 'PLACE_HERALD', playerId, location: pick(LOCATION_ORDER) };
      case 'spring_region_cards':
        return {
          type: 'SUBMIT_REGION_CARDS',
          playerId,
          assignments: Object.fromEntries(mixed(REGION_IDS).slice(0, hand.length).map((r, i) => [r, hand[i]])),
        };
      case 'spring_actions':
        if (me.supportersReady && dice() < 0.5) return { type: 'PLACE_SUPPORTERS', playerId, region: pick(REGION_IDS), count: 1 };
        break;
      case 'summer_clash_order':
        return { type: 'SET_CLASH_ORDER', playerId, order: mixed(REGION_IDS) as [RegionId, RegionId, RegionId] };
      case 'summer_clash_tiebreak':
        return { type: 'SUBMIT_TIEBREAK', playerId, cardUid: dice() < 0.7 ? hand[0] : null };
      case 'autumn_actions': {
        const sent = me.governedThisRound ? undefined : me.hand.find((c) => getCardVotes(state, me, c) > 0);
        if (sent) return { type: 'AUTUMN_GOVERN', playerId, cardUid: sent.uid, council: pick(COUNCIL_IDS) };
        const gone = me.journeyedThisRound ? undefined : me.hand.find((c) => getCardLore(state, me, c) > 0);
        if (gone && dice() < 0.7) return { type: 'AUTUMN_JOURNEY', playerId, cardUid: gone.uid };
      }
    }
    return { type: 'PASS_STEP', playerId };
  }

  it.each(Array.from({ length: 36 }, (_, i) => i))('never loses a card, and every Influence has a source (match %i)', (seed) => {
    const { next: dice } = createSeededRng(seed + 1);
    const cardsIn = (s: OkcState) => everyCard(s).length + s.players.reduce((n, p) => n + p.siteOfPowerCards.length, 0);
    const kingdomIn = (s: OkcState) =>
      [
        ...s.kingdomDeck,
        ...s.greatRoad.filter(Boolean),
        ...s.kingdomDiscard,
        ...s.kingdomBurned,
        ...s.players.flatMap((p) => [...p.occupiedKingdom.map((k) => k.kingdomDefId), ...p.supplyKingdom.map((k) => k.defId)]),
        ...[...Object.values(s.regionAttachments), ...Object.values(s.locationAttachments)].flat().map((a) => a.defId),
      ].sort();
    let state = start(seed, false);
    const [cards, kingdom] = [cardsIn(state), kingdomIn(state).join()];
    for (let i = 0; state.phase !== 'game_over'; i++) {
      if (i > 3000) throw new Error('This match never ends.');
      const move = anyMove(state, dice);
      const next = applyOkcAction(state, move);
      const what = JSON.stringify(move);
      if (next === state) throw new Error(`Refused in ${state.phase}: ${what}`);
      state = next;
      const all = everyCard(state);
      if (cardsIn(state) !== cards || new Set(all.map((c) => c.uid)).size !== all.length) throw new Error(`A card is missing or there twice: ${what}`);
      if (kingdomIn(state).join() !== kingdom) throw new Error(`A Kingdom card is missing or there twice: ${what}`);
      for (const p of state.players) {
        const sum = Object.values(p.ledger!).reduce((n, x) => n + x, 0);
        if (sum !== p.influence) throw new Error(`The Influence of ${p.id} has no source: ${what}`);
        if (p.hand.length > p.handSize) throw new Error(`The hand of ${p.id} is too full: ${what}`);
        if (Math.min(p.influence, p.lore, p.supportersReady, p.supportersLost) < 0) throw new Error(`Below 0: ${what}`);
      }
    }
    expect(state.winnerId).toBeTruthy();
  }, 60_000);

  const playOn = (from: OkcState) => {
    let state = from;
    for (let i = 0; computerToMove(state); i++) {
      if (i > 3000) throw new Error('This match never ends.');
      const next = playComputerStep(state);
      if (next === state) throw new Error(`The computer stands still in ${state.phase}.`);
      state = next;
    }
    return state;
  };

  it('is played to the end by computers, twice the same way', () => {
    const end = playOn(start(3, true));
    expect(end).toMatchObject({ phase: 'game_over', round: end.maxRounds });
    expect(Math.max(...end.players.map((p) => p.influence))).toBeGreaterThan(0);
    expect(playOn(start(3, true))).toEqual(end);
  }, 120_000);

  it('goes on from a match that was saved before the ledger and the reports existed', () => {
    let state = start(4, true);
    for (let i = 0; i < 60; i++) state = playComputerStep(state);
    const old = JSON.parse(JSON.stringify(state)) as OkcState;
    for (const p of old.players) {
      delete p.ledger;
      delete p.placedThisTurn;
    }
    for (const key of ['clashReport', 'bidReport', 'lastId', 'tieRound', 'clashBonuses', 'questions'] as const) delete old[key];
    const end = playOn({ ...old, lastClashSummary: null, pendingClashWinnerId: null } as OkcState);
    expect(end.phase).toBe('game_over');
    for (const p of end.players) expect(Object.values(p.ledger ?? {}).reduce((n, x) => n + x, 0)).toBe(p.influence);
  }, 60_000);
});

describe('The Old King’s Crown: spring', () => {
  it('opens all bids at once, the highest chooses first, and the road moves on', () => {
    let state = match(['nobility', 'gathering']);
    playerOf(state, 'p1').tactics = [];
    const [heir, low] = [playerOf(state, 'p1').hand[0], playerOf(state, 'p2').hand[1]];
    state = does(state, { type: 'SUBMIT_BID', playerId: 'p1', cardUid: heir.uid });
    // a second bid is not possible
    expect(applyOkcAction(state, { type: 'SUBMIT_BID', playerId: 'p1', cardUid: playerOf(state, 'p1').hand[0].uid })).toBe(state);
    expect(whoMustAct(state)).toEqual(['p2']);
    state = does(state, { type: 'SUBMIT_BID', playerId: 'p2', cardUid: low.uid });
    expect(state.phase).toBe('spring_resolve_bids');
    expect(state.bidReport!.bids.map((b) => [b.playerId, b.strength])).toEqual([
      ['p1', 10],
      ['p2', getEffectiveCardDef(low).strength],
    ]);
    expect(state.activePlayerId).toBe('p1');
    const wanted = state.greatRoad[2]!;
    state = answerQuestions(use(state, 'p1', `road:${wanted}`, ...anyPicks(state, 'p1', `road:${wanted}`)));
    expect(state.greatRoad[2]).toBeNull();
    state = does(state, { type: 'KEEP_BID', playerId: 'p2' });
    expect(state.phase).toBe('spring_heralds');
    expect(playerOf(state, 'p2').hand.some((c) => c.uid === low.uid)).toBe(true);
    expect(state.greatRoad.every(Boolean)).toBe(true);
  });

  it('asks the owner of the Royal Seal before anybody chooses', () => {
    let state = match(['nobility', 'gathering']);
    const bid = (id: string, defId: string) => {
      const c = card(defId, id);
      playerOf(state, id).hand.push(c);
      state = does(state, { type: 'SUBMIT_BID', playerId: id, cardUid: c.uid });
    };
    bid('p1', 'nobility_f1');
    bid('p2', 'gathering_cap9');
    expect(state.questions).toMatchObject([{ kind: 'royal_seal', playerId: 'p1' }]);
    // nobody goes on before the answer
    expect(applyOkcAction(state, { type: 'KEEP_BID', playerId: 'p2' })).toBe(state);
    const kept = use(state, 'p1', `q:${state.questions![0].id}`, ['keep']);
    expect(kept.activePlayerId).toBe('p2');
    const used = use(state, 'p1', `q:${state.questions![0].id}`, ['use']);
    expect(used.activePlayerId).toBe('p1');
    expect(used.bidReport!.bids.map((b) => b.strength)).toEqual([1, 0]);
    expect(used.bidReport!.sealedBy).toBe('p1');
  });

  it('steals only past the guard, and a Champion past every guard', () => {
    const state = match(['nobility', 'gathering']);
    const [me, thief] = state.players;
    me.occupiedKingdom = [{ kingdomDefId: 'kg_endless_library', occupyingCard: card('nobility_heir') }];
    expect(canStealKingdomSlot(state, thief, card('gathering_heir', 'p2'), me, 0)).toBe(false);
    expect(canStealKingdomSlot(state, thief, card('gathering_adv_mask_maker', 'p2'), me, 0)).toBe(true);
  });

  it('lays three different hand cards, and says no to anything else', () => {
    const state = match(['nobility', 'gathering']);
    state.phase = 'spring_region_cards';
    const [a, b, c] = playerOf(state, 'p1').hand.map((x) => x.uid);
    const lay = (assignments: Partial<Record<RegionId, string>>) =>
      applyOkcAction(state, { type: 'SUBMIT_REGION_CARDS', playerId: 'p1', assignments });
    expect(lay({ highlands: a, plateau: b })).toBe(state);
    expect(lay({ highlands: a, plateau: b, lowlands: b })).toBe(state);
    expect(REGION_IDS.map((r) => lay({ highlands: a, plateau: b, lowlands: c }).regionCards[r].length)).toEqual([1, 1, 1]);
  });

  it('takes back a supporter in the same turn, and none from before', () => {
    let state = match(['nobility', 'gathering']);
    state.phase = 'spring_actions';
    const id = state.activePlayerId;
    state.regionSupporters.plateau[id] = 1;
    const back: OkcAction = { type: 'TAKE_BACK_SUPPORTER', playerId: id, region: 'plateau' };
    expect(applyOkcAction(state, back)).toBe(state);
    state = does(state, { type: 'PLACE_SUPPORTERS', playerId: id, region: 'plateau', count: 1 });
    expect([state.regionSupporters.plateau[id], playerOf(state, id).supportersReady]).toEqual([2, 4]);
    state = does(state, back);
    expect([state.regionSupporters.plateau[id], playerOf(state, id).supportersReady]).toEqual([1, 5]);
    expect(applyOkcAction(state, back)).toBe(state);
  });
});

describe('The Old King’s Crown: battles', () => {
  it('kills at night, spares the Invulnerable, and tells it all in one report', () => {
    let state = battle(
      ['nobility', 'gathering'],
      [placed('nobility_f2'), placed('nobility_heir'), placed('nobility_cap6'), placed('gathering_adv_ritual_eye', 'p2'), placed('gathering_agent', 'p2')],
    );
    state = everybodyPasses(state);
    const report = state.clashReport!;
    const mine = report.sides.find((s) => s.playerId === 'p1')!;
    // the Agent kills the Follower and the Captain; the Follower kills the Agent; the Heir stays
    expect(mine.cards.map((c) => [c.defId, c.wentTo])).toEqual([
      ['nobility_heir', undefined],
      ['nobility_f2', 'discard'],
      ['nobility_cap6', 'lost'],
    ]);
    expect(mine.total).toBe(10);
    expect(report.sides.find((s) => s.playerId === 'p2')).toMatchObject({ total: 3 });
    // Ritual of the Eye: the lowest strength above 0 wins
    expect(report).toMatchObject({ outcome: 'won', winnerId: 'p2', lowestWins: true, battle: 1, region: 'highlands' });
    expect(report.night.join(' ')).toContain('Cult of Dreams is Deadly');
    expect(state.phase).toBe('summer_claim_reward');
    expect(state.activePlayerId).toBe('p2');
  });

  it('counts only the new cards after a tie, with a Day and a Night again', () => {
    let state = battle(
      ['nobility', 'gathering'],
      [placed('nobility_cap8'), placed('gathering_cap6', 'p2')],
      (s) => {
        s.regionSupporters.highlands.p2 = 2;
        playerOf(s, 'p1').hand = [card('nobility_f1')];
        playerOf(s, 'p2').hand = [card('gathering_ruse', 'p2'), card('gathering_cap7', 'p2')];
      },
    );
    state = everybodyPasses(state);
    expect(state.clashReport).toMatchObject({ outcome: 'tie', tieRound: 0 });
    expect(state.phase).toBe('summer_clash_tiebreak');
    // a card that is not in the hand is not a pass
    expect(applyOkcAction(state, { type: 'SUBMIT_TIEBREAK', playerId: 'p1', cardUid: 'nothing' })).toBe(state);
    state = does(state, { type: 'SUBMIT_TIEBREAK', playerId: 'p1', cardUid: playerOf(state, 'p1').hand[0].uid });
    state = does(state, { type: 'SUBMIT_TIEBREAK', playerId: 'p2', cardUid: playerOf(state, 'p2').hand[0].uid });
    expect(state.phase).toBe('summer_clash_day');
    // the new Ruse can call the Captain into this battle
    state = pass(state);
    const ruse = state.regionCards.highlands.find((rc) => rc.card.defId === 'gathering_ruse')!;
    state = use(state, 'p2', `cmd:ambush:${ruse.card.uid}`, [playerOf(state, 'p2').hand[0].uid]);
    state = everybodyPasses(state);
    expect(state.clashReport).toMatchObject({ outcome: 'won', winnerId: 'p2', tieRound: 1 });
    expect(state.clashReport!.sides.map((s) => [s.playerId, s.total])).toEqual([
      ['p1', 1],
      ['p2', 7],
    ]);
  });

  it('ends without a winner when nobody adds a card, and goes on to the next region', () => {
    let state = battle(['nobility', 'gathering'], [placed('nobility_cap8'), placed('gathering_cap8', 'p2')]);
    state = everybodyPasses(state);
    state = does(state, { type: 'SUBMIT_TIEBREAK', playerId: 'p1', cardUid: null });
    state = does(state, { type: 'SUBMIT_TIEBREAK', playerId: 'p2', cardUid: null });
    expect(state.currentClashIndex).toBe(1);
    expect(state.clashReport!.outcome).toBe('tie');
  });

  it('allows each command once in a battle', () => {
    const ruse = placed('uprising_ruse');
    let state = battle(['uprising', 'nobility'], [ruse]);
    const [first, second] = playerOf(state, 'p1').hand;
    state = use(state, 'p1', `cmd:ambush:${ruse.card.uid}`, [first.uid]);
    expect(state.regionCards.highlands[1]).toMatchObject({ revealed: false, isAmbush: true });
    for (const [command, picks] of [['ambush', [[second.uid]]], ['retreat', [[ruse.card.uid]]]] as const) {
      const action: OkcAction = { type: 'USE_POWER', playerId: 'p1', power: `cmd:${command}:${ruse.card.uid}`, picks: picks.map((p) => [...p]) };
      expect(applyOkcAction(state, action)).toBe(state);
    }
  });

  it('gives 5 strength for The Sword That Slept, without a card of its own', () => {
    let state = battle(['nobility', 'gathering'], [placed('nobility_f1'), placed('gathering_cap6', 'p2')], (s) => {
      playerOf(s, 'p1').occupiedKingdom = [{ kingdomDefId: 'kg_sword_that_slept', occupyingCard: card('nobility_cap7') }];
    });
    state = use(state, 'p1', 'kingdom:kg_sword_that_slept');
    expect(computeClashStrength(state, 'highlands', 'p1')).toBe(6);
    expect(state.regionCards.highlands).toHaveLength(2);
    expect(playerOf(state, 'p1').discard.map((c) => c.defId)).toContain('nobility_cap7');
    expect(state.kingdomDiscard).toContain('kg_sword_that_slept');
  });

  it('fights with strength alone where the Cracked Sundial lies', () => {
    const state = battle(['nobility', 'gathering'], [placed('nobility_cap6'), placed('gathering_agent', 'p2')], (s) => {
      s.regionAttachments.highlands.push({ defId: 'kg_cracked_sundial', ownerId: 'p1' });
    });
    expect(state.clashReport).toMatchObject({ onlyStrength: true, winnerId: 'p1', night: [] });
  });

  it('asks before the Castle and the Wilderness take a card, and loses none', () => {
    let state = battle(['nobility', 'gathering'], [placed('nobility_heir')], (s) => {
      playerOf(s, 'p1').hand = [card('nobility_cap6'), card('nobility_cap7')];
    });
    state = everybodyPasses(state);
    const before = everyCard(state).length;
    const [governor] = playerOf(state, 'p1').hand;
    // a card without a council is refused, and stays where it was
    expect(applyOkcAction(state, { type: 'USE_POWER', playerId: 'p1', power: 'place:castle', picks: [[], [governor.uid]] })).toBe(state);
    const onlyInfluence = use(state, 'p1', 'place:castle', [], [], []);
    expect(playerOf(onlyInfluence, 'p1').hand).toHaveLength(2);
    const sent = use(state, 'p1', 'place:castle', [], [governor.uid], ['oaths']);
    expect(sent.councils.oaths.map((e) => e.card!.uid)).toEqual([governor.uid]);
    expect(everyCard(sent)).toHaveLength(before);
  });

  it('draws from the discard pile at the Necropolis, never past the hand size', () => {
    let state = battle(['nobility', 'gathering'], [placed('nobility_heir')], (s) => {
      s.regionCards.lowlands = s.regionCards.highlands;
      s.regionCards.highlands = [];
      const me = playerOf(s, 'p1');
      me.hand = me.hand.slice(0, 4);
      me.discard = [card('nobility_f1'), card('nobility_f2'), card('nobility_f3')];
    });
    while (state.phase === 'summer_clash_day') state = pass(state);
    const deck = playerOf(state, 'p1').deck.length;
    state = use(state, 'p1', 'place:necropolis', [], ['draw']);
    expect(state.questions).toMatchObject([{ kind: 'necropolis', playerId: 'p1' }]);
    expect([playerOf(state, 'p1').hand.length, playerOf(state, 'p1').discard.length, playerOf(state, 'p1').deck.length]).toEqual([6, 1, deck]);
    const [, thrown] = playerOf(state, 'p1').hand;
    state = use(state, 'p1', `q:${state.questions![0].id}`, [thrown.uid]);
    expect(playerOf(state, 'p1').hand).toHaveLength(5);
    expect(state.phase).toBe('autumn_actions');
  });
});

describe('The Old King’s Crown: autumn and winter', () => {
  const autumn = (peoples: FactionId[], prepare: (state: OkcState) => void = () => {}) => {
    const state = match(peoples);
    state.orderTrack = state.players.map((p) => p.id);
    state.phase = 'autumn_actions';
    state.activePlayerId = 'p1';
    prepare(state);
    return state;
  };

  it('sells cards of the Site of Power in autumn only', () => {
    const state = autumn(['nobility', 'gathering'], (s) => void (playerOf(s, 'p1').lore = 5));
    const id = playerOf(state, 'p1').siteOfPowerCards[0];
    const buy: OkcAction = { type: 'USE_POWER', playerId: 'p1', power: `buy:${id}`, picks: [] };
    expect(everyCard(does(state, buy))).toHaveLength(everyCard(state).length + 1);
    for (const phase of ['spring_actions', 'summer_clash_day'] as const) {
      state.phase = phase;
      expect(applyOkcAction(state, buy)).toBe(state);
    }
  });

  it('allows Rally again in the next year', () => {
    const heir = card('nobility_heir', 'p1');
    let state = autumn(['nobility', 'gathering'], (s) => {
      playerOf(s, 'p1').hand = [];
      s.regionCards.plateau = [{ card: heir, ownerId: 'p1', revealed: true }];
    });
    state = use(state, 'p1', `cmd:rally_self:${heir.uid}`);
    state = pass(pass(state));
    expect(state.round).toBe(2);
    const me = playerOf(state, 'p1');
    state.phase = 'autumn_actions';
    state.activePlayerId = 'p1';
    state.regionCards.plateau = [{ card: me.hand.splice(me.hand.findIndex((c) => c.uid === heir.uid), 1)[0], ownerId: 'p1', revealed: true }];
    expect(whyNot(state, me, `cmd:rally_self:${heir.uid}`)).toBeNull();
  });

  it('lays a card with Deploy from the hand for the next year', () => {
    const woe = card('nobility_warmachine');
    let state = autumn(['nobility', 'gathering'], (s) => void (playerOf(s, 'p1').hand = [woe]));
    state = use(state, 'p1', `cmd:deploy_1:${woe.uid}`, ['lowlands']);
    state = pass(pass(state));
    expect(state.regionCards.lowlands).toMatchObject([{ revealed: true, card: { uid: woe.uid, deployInfluence: 0 } }]);
  });

  it('orders the players by Influence, equal ones the other way round', () => {
    let state = autumn(['nobility', 'gathering', 'clans'], (s) => {
      playerOf(s, 'p3').influence = 4;
    });
    for (let i = 0; i < 3; i++) state = pass(state);
    expect(state.orderTrack).toEqual(['p3', 'p2', 'p1']);
  });

  it('says why somebody wins with equal Influence', () => {
    const end = (prepare: (state: OkcState) => void) => {
      let state = autumn(['nobility', 'gathering'], (s) => {
        s.round = s.maxRounds;
        for (const p of s.players) p.influence = 7;
        prepare(s);
      });
      state = pass(pass(state));
      expect(state.phase).toBe('game_over');
      return [state.winnerId, state.tieBrokenBy];
    };
    expect(end(() => {})).toEqual(['p1', 'order']);
    expect(end((s) => void (s.favourHolderId = 'p2'))).toEqual(['p2', 'favour']);
    expect(
      end((s) => {
        s.favourHolderId = 'p2';
        playerOf(s, 'p1').influence = 4;
        playerOf(s, 'p1').occupiedKingdom = [{ kingdomDefId: 'wkg_once_crown_found', occupyingCard: card('nobility_f1') }];
      }),
    ).toEqual(['p1', 'crown']);
  });

  it('moves all four markers away for a reward of the Council of Secrets', () => {
    let state = autumn(['nobility', 'gathering'], (s) => {
      s.councils.secrets = [{ card: card('nobility_agent'), ownerId: 'p1' }];
      playerOf(s, 'p1').secretMarkersByLocation.harvest_field = 2;
    });
    state = use(state, 'p1', 'council:secrets', ['harvest_field'], ['harvest_field']);
    expect(state.questions).toMatchObject([{ kind: 'reward', places: ['harvest_field'], withInfluence: false }]);
    state = answerQuestions(state);
    expect([state.favourHolderId, playerOf(state, 'p1').influence, playerOf(state, 'p1').secretMarkersByLocation.harvest_field]).toEqual(['p1', 0, 0]);
  });
});

describe('The Old King’s Crown: every card does what it says', () => {
  /** A table on which nearly everything is possible for p1. */
  const richTable = (phase: OkcState['phase']): OkcState => {
    const state = match(['nobility', 'uprising', 'clans']);
    const [me, rival, third] = state.players;
    state.phase = phase;
    state.orderTrack = ['p2', 'p1', 'p3'];
    state.activePlayerId = 'p1';
    state.clashOrder = ['highlands', 'plateau', 'lowlands'];
    state.kingdomDiscard = state.kingdomDeck.splice(-6);
    me.influence = 3;
    me.lore = 4;
    me.supportersReady = 1;
    me.supportersLost = 2;
    me.hand = [card('nobility_cap6'), card('nobility_agent'), card('nobility_cap9'), card('nobility_warmachine')];
    me.discard = [card('nobility_f1'), card('nobility_cap7')];
    me.lost = [card('nobility_heir'), card('nobility_f2')];
    me.heraldLocation = 'castle';
    rival.heraldLocation = 'shrine';
    rival.lost = [card('uprising_agent', 'p2')];
    rival.occupiedKingdom = [{ kingdomDefId: 'kg_tin_crowns', occupyingCard: card('uprising_f1', 'p2') }];
    for (const t of [...me.tactics, ...rival.tactics]) t.exhausted = true;
    const day = phase === 'summer_clash_day';
    state.regionCards.highlands = [placed('nobility_heir'), placed('nobility_cavalry'), placed('uprising_cap6', 'p2'), placed('uprising_f3', 'p2')];
    state.regionCards.plateau = [
      placed(day ? 'nobility_trader' : 'nobility_warmachine', 'p1', { revealed: !day }),
      placed('uprising_cap7', 'p2', { revealed: false }),
      placed('nobility_f4', 'p1', { revealed: false }),
    ];
    state.regionCards.lowlands = [placed('nobility_cap8'), placed('uprising_f2', 'p2', { revealed: false }), placed('nobility_f3', 'p1', { revealed: false })];
    state.regionSupporters.highlands.p1 = 2;
    state.councils = {
      relics: [{ card: card('nobility_cavalry'), ownerId: 'p1' }],
      secrets: [{ card: card('uprising_cavalry', 'p2'), ownerId: 'p2' }],
      oaths: [{ card: card('clans_agent', 'p3'), ownerId: 'p3' }],
    };
    third.hand = third.hand.slice(0, 3);
    return state;
  };
  const PHASE = { spring: 'spring_actions', day: 'summer_clash_day', autumn: 'autumn_actions' } as const;
  /** Everything apart from the marks and the chronicle. */
  const table = (s: OkcState) =>
    JSON.stringify({ ...s, log: 0, lastId: 0, rng: 0, players: s.players.map((p) => ({ ...p, tactics: p.tactics.map((t) => ({ ...t, exhausted: 0 })), hqs: 0, occupiedKingdom: p.occupiedKingdom.map((k) => ({ ...k, usedThisRound: 0 })) })), regionAttachments: 0 });

  const kingdom = Object.values(ALL_KINGDOM_CARDS).filter((c) => ['spring', 'day', 'autumn'].includes(c.season));
  it.each(kingdom.map((c) => [c.title, c.id] as const))('%s changes something in its season, once a year', (_, id) => {
    const def = ALL_KINGDOM_CARDS[id];
    const state = richTable(PHASE[def.season as 'spring' | 'day' | 'autumn']);
    const me = playerOf(state, 'p1');
    if (def.acquireMode === 'region') state.regionAttachments.highlands.push({ defId: id, ownerId: 'p1' });
    else me.occupiedKingdom.push({ kingdomDefId: id, occupyingCard: card('nobility_cap8') });
    const power = `kingdom:${id}`;
    if (id === 'kg_prototype_simulacrum') {
      const favours = usablePowers(state, me).filter((p) => p.startsWith('favour:'));
      expect(favours).toEqual(['favour:uprising']);
      const next = answerQuestions(use(state, 'p1', favours[0], ...anyPicks(state, 'p1', favours[0])));
      expect(usablePowers(next, playerOf(next, 'p1')).some((p) => p.startsWith('favour:'))).toBe(false);
      return;
    }
    expect(whyNot(state, me, power)).toBeNull();
    const next = answerQuestions(use(state, 'p1', power, ...anyPicks(state, 'p1', power)));
    expect(table(next)).not.toBe(table(state));
    expect(whyNot(next, playerOf(next, 'p1'), power)).not.toBeNull();
    // and not in another season
    state.phase = def.season === 'autumn' ? 'spring_actions' : 'autumn_actions';
    if (id !== 'kg_clockwork_messengers') expect(whyNot(state, me, power)).not.toBeNull();
  });

  it.each(Object.values(TACTICS).filter((t) => t.id !== 'tac_royal_seal').map((t) => [t.title, t.id] as const))('%s changes something', (_, id) => {
    const state = richTable(PHASE[TACTICS[id].season as 'spring' | 'day' | 'autumn']);
    const me = playerOf(state, 'p1');
    me.occupiedKingdom.push({ kingdomDefId: 'kg_tin_crowns', occupyingCard: card('nobility_cap8') });
    if (id === 'tac_river_runners') me.occupiedKingdom = [];
    me.tactics = [{ defId: id, exhausted: false, burned: false, markers: TACTICS[id].setupMarkers ?? 0 }];
    if (id === 'tac_out_beyond_lights') state.regionCards.lowlands[0].revealed = true;
    const power = `tactic:${id}`;
    expect(whyNot(state, me, power)).toBeNull();
    const next = answerQuestions(use(state, 'p1', power, ...anyPicks(state, 'p1', power)));
    expect(table(next)).not.toBe(table(state));
    const mine = playerOf(next, 'p1').tactics[0];
    expect(mine.exhausted || mine.markers === TACTICS[id].setupMarkers! - 1).toBe(true);
  });

  it.each(Object.values(HQ_CARDS).filter((h) => h.id !== 'hq_the_syndicate').map((h) => [h.title, h.id] as const))('%s changes something, once a year', (_, id) => {
    const state = richTable(PHASE[HQ_CARDS[id].season as 'spring' | 'day' | 'autumn']);
    const me = playerOf(state, 'p1');
    me.hqs = [{ defId: id, markers: HQ_CARDS[id].setupMarkers ?? 0 }];
    const power = `hq:${id}`;
    expect(whyNot(state, me, power)).toBeNull();
    const next = answerQuestions(use(state, 'p1', power, ...anyPicks(state, 'p1', power)));
    expect(table(next)).not.toBe(table(state));
    expect(whyNot(next, playerOf(next, 'p1'), power)).not.toBeNull();
  });

  it('asks everybody at the Grand Tourney, and the winner takes any reward', () => {
    let state = richTable('spring_actions');
    playerOf(state, 'p1').occupiedKingdom.push({ kingdomDefId: 'kg_grand_tourney', occupyingCard: card('nobility_cap8') });
    state = use(state, 'p1', 'kingdom:kg_grand_tourney');
    expect(whoMustAct(state).sort()).toEqual(['p1', 'p2', 'p3']);
    const send = (id: string, defId: string) => {
      const c = card(defId, id);
      playerOf(state, id).hand.push(c);
      state = use(state, id, `q:${state.questions!.find((q) => q.playerId === id)!.id}`, [c.uid]);
      return c.uid;
    };
    const equal = [send('p2', 'uprising_heir'), send('p1', 'nobility_heir')];
    send('p3', 'clans_cap9');
    // two Heirs are equal: both are discarded, and the Captain wins
    expect([playerOf(state, 'p2'), playerOf(state, 'p1')].map((p) => p.discard.some((c) => equal.includes(c.uid)))).toEqual([true, true]);
    expect(state.questions).toMatchObject([{ kind: 'reward', playerId: 'p3' }]);
    state = use(state, 'p3', `q:${state.questions![0].id}`, ['battlefield']);
    expect(playerOf(state, 'p3').influence).toBe(2);
  });

  it('lets the raided rivals choose what they discard', () => {
    let state = richTable('spring_actions');
    playerOf(state, 'p1').occupiedKingdom.push({ kingdomDefId: 'kg_tin_crowns', occupyingCard: card('nobility_cap8') });
    playerOf(state, 'p1').tactics = [{ defId: 'tac_night_raids', exhausted: false, burned: false, markers: 0 }];
    state = use(state, 'p1', 'tactic:tac_night_raids');
    const rival = playerOf(state, 'p2');
    const chosen = rival.hand[2];
    expect(whoMustAct(state)).toEqual(['p2', 'p3']);
    state = use(state, 'p2', `q:${state.questions!.find((q) => q.playerId === 'p2')!.id}`, [chosen.uid]);
    expect(playerOf(state, 'p2').discard.map((c) => c.uid)).toEqual([chosen.uid]);
  });
});

describe('The Old King’s Crown: somebody is gone', () => {
  it('lets the computer play for somebody in the middle of a question, until they are back', () => {
    let state = match(['nobility', 'uprising']);
    state.players.forEach((p) => (p.tactics = p.tactics.filter((t) => t.defId === 'tac_royal_seal')));
    for (const p of [...state.players]) state = does(state, { type: 'SUBMIT_BID', playerId: p.id, cardUid: playerOf(state, p.id).hand[0].uid });
    expect(state.questions).toMatchObject([{ kind: 'royal_seal', playerId: 'p1' }]);
    expect(chooseAiAction(state)).toBeNull();
    state = does(state, { type: 'STAND_IN', playerId: 'p1', on: true });
    expect(applyOkcAction(state, { type: 'STAND_IN', playerId: 'p1', on: true })).toBe(state);
    for (let i = 0; i < 40 && computerToMove(state); i++) state = playComputerStep(state);
    expect(state.questions).toBeUndefined();
    expect(whoMustAct(state)).toEqual(['p2']);
    state = does(state, { type: 'STAND_IN', playerId: 'p1', on: false });
    expect(playerOf(state, 'p1')).toMatchObject({ isAi: false, name: 'N1' });
  });

  it('gives a computer seat to somebody who comes late, under a name of their own', () => {
    let state = match(['nobility', 'uprising'], { computers: true });
    state.players[1].isAi = false;
    expect(applyOkcAction(state, { type: 'TAKE_OVER', playerId: 'p2', name: 'Ida' })).toBe(state);
    state = does(state, { type: 'TAKE_OVER', playerId: 'p1', name: ' N2 ' });
    expect(playerOf(state, 'p1')).toMatchObject({ isAi: false, name: 'N2 2' });
  });
});

describe('The Old King’s Crown: plain words (tell.ts)', () => {
  it('writes you/your only for this device, and distinguishes names starting the same way', () => {
    const players = [{ id: 'p1', name: 'Max' }, { id: 'p2', name: 'Marta' }, { id: 'p3', name: 'Rose' }];
    expect(badgeLetters(players.map((p) => p.name))).toEqual(['MX', 'MR', 'RO']);
    const w = wordsFor(players, 'p1');
    expect(w.name('p1')).toBe('You');
    expect(w.whose('p1')).toBe('your');
    expect(w.read('{p1} took it. {p2} lost {p1\'s} card, and {p1} {p1|gives|give} up.')).toBe('You took it. Marta lost your card, and you give up.');
    const watch = wordsFor(players, null);
    expect(watch.name('p1')).toBe('Max');
    expect(watch.whose('p1')).toBe('Max’s');
  });

  it('tells what to do or who we wait for, puts news about me first, and hides the winner until counted', () => {
    let state = createOkcGame({
      players: [
        { id: 'p1', name: 'Max', faction: 'nobility', isAi: false },
        { id: 'p2', name: 'Rose', faction: 'uprising', isAi: false },
      ],
      maxRounds: 5,
      seed: 7,
    });
    const w = wordsFor(state.players, 'p1');
    expect(turnLine(state, 'p1', w)).toContain('Bid for the cards on the Great Road');
    expect(turnLine(state, null, wordsFor(state.players, null))).toContain('You are watching.');
    state = does(state, { type: 'SUBMIT_BID', playerId: 'p1', cardUid: playerOf(state, 'p1').hand[0].uid });
    expect(turnLine(state, 'p1', w)).toContain('Your bid is in. Waiting for Rose.');
    expect(choosingOrder({ id: 1, round: 1, bids: [{ playerId: 'p1', cardDefId: 'nobility_heir', strength: 8 }, { playerId: 'p2', cardDefId: 'uprising_heir', strength: 5 }] }, w)).toBe('You choose first, then Rose.');

    state.log.push(
      { id: 89, round: 1, season: 'Spring', by: 'p1', text: '{p1} passed.' },
      { id: 90, round: 1, season: 'Spring', by: 'p2', about: ['p1'], text: '{p2} stole {p1\'s} card.' },
      { id: 91, round: 1, season: 'Spring', by: 'p2', text: '{p2} passed.' },
      { id: 92, round: 5, season: 'Winter', by: 'p1', text: '{p1} win the Old King’s Crown with 19 Influence.' },
    );
    expect(newsFor(state, 'p1', w).join(' ')).not.toContain('Old King’s Crown with');
    state.log.pop();
    expect(newsFor(state, 'p1', w)[0]).toBe('Rose stole your card.');

    state.round = state.maxRounds;
    expect(momentOf(state, w).title).toBe('The last year!');
    state.phase = 'autumn_actions';
    expect(momentOf(state, w).text).toContain('Then the Influence is counted.');

    state.phase = 'game_over';
    state.winnerId = 'p2';
    state.tieBrokenBy = 'favour';
    expect(turnLine(state, 'p1', w, { counted: false })).toBe('The last winter is over. Now the Influence is counted.');
    expect(turnLine(state, 'p1', w, { counted: true })).toContain('Rose won the crown');
    expect(tieReason(state, w)).toBe('A tie! Rose holds the Kingdom’s Favour, and that decides it');
  });

  it('adds final rows up to each player’s Influence, including old matches without a ledger', () => {
    const state = match(['nobility', 'uprising']);
    playerOf(state, 'p1').influence = 9;
    playerOf(state, 'p1').ledger = { places: 5, heralds: 2, kingdom: 3, people: -1 };
    playerOf(state, 'p2').influence = 7;
    delete playerOf(state, 'p2').ledger;
    const rows = finalRows(state);
    expect(rows.reduce((sum, r) => sum + (r.points.p1 ?? 0), 0)).toBe(9);
    expect(rows.reduce((sum, r) => sum + (r.points.p2 ?? 0), 0)).toBe(7);
  });

  it('uses possessive "your" and names River Runners in chronicle entries', () => {
    const state = match(['nobility', 'uprising']);
    const [p1, p2] = state.players;
    state.phase = 'autumn_actions';
    state.orderTrack = ['p1', 'p2'];
    state.activePlayerId = 'p1';
    p1.tactics = [{ defId: 'tac_river_runners', exhausted: false, burned: false, markers: 0 }];
    p1.hand = [card('nobility_f1', 'p1')];
    p2.occupiedKingdom = [{ kingdomDefId: 'kg_courtiers_diary', occupyingCard: card('uprising_f1', 'p2') }];
    const afterSteal = use(state, 'p1', 'tactic:tac_river_runners', ['kg_courtiers_diary'], [p1.hand[0].uid]);
    const stealLine = wordsFor(afterSteal.players, 'p2').read(afterSteal.log[afterSteal.log.length - 1].text);
    expect(stealLine).toContain('River Runners');
    expect(stealLine).toContain('your Courtier’s Diary');
    expect(stealLine).not.toMatch(/\bof you\b|\bfrom you\b/);

    const winterState = match(['nobility', 'uprising']);
    winterState.phase = 'autumn_actions';
    winterState.orderTrack = ['p1', 'p2'];
    winterState.activePlayerId = 'p1';
    winterState.players[0].occupiedKingdom = [{ kingdomDefId: 'wkg_a_dread_deal', occupyingCard: card('nobility_f1', 'p1') }];
    winterState.players[0].lost = [card('nobility_f2', 'p1')];
    winterState.players[0].supplyKingdom = [{ defId: 'wkg_the_wyrm' }];
    winterState.regionSupporters.highlands.p1 = 1;
    const afterWinter = pass(pass(winterState));
    const p1Words = wordsFor(afterWinter.players, 'p1');
    const recent = afterWinter.log.slice(-6).map((e) => p1Words.read(e.text)).join(' ');
    expect(recent).toContain('your lost cards');
    expect(recent).toContain('your supporters');
    expect(recent).not.toMatch(/\bof you\b/);
  });

  it('uses distinct names in Courtier’s Diary option notes and keeps multi-select bounds', () => {
    const state = match(['nobility', 'uprising', 'clans']);
    const [p1, p2, p3] = state.players;
    p1.name = 'Max';
    p2.name = 'Rose';
    p3.name = 'Marta';
    state.phase = 'autumn_actions';
    state.orderTrack = ['p1', 'p2', 'p3'];
    state.activePlayerId = 'p1';
    p1.occupiedKingdom = [{ kingdomDefId: 'kg_courtiers_diary', occupyingCard: card('nobility_f1', 'p1') }];
    const countCard = card('nobility_cap7', 'p1');
    state.regionCards.highlands = [{ card: countCard, ownerId: 'p1', revealed: true }];
    state.councils.secrets = [
      { card: card('uprising_f2', 'p2'), ownerId: 'p2' },
      { card: card('clans_f2', 'p3'), ownerId: 'p3' },
    ];
    const power = powerFor(state, p1, 'kingdom:kg_courtiers_diary')!;
    const step3 = nextStep(power, [[countCard.uid], ['secrets']]).step!;
    expect(step3.kind).toBe('option');
    expect(step3.min).toBe(0);
    expect(step3.max).toBe(2);
    expect(step3.choices.map((c) => c.note)).toEqual(['Rose’s', 'Marta’s']);
  });
});
