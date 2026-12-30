import { describe, expect, it } from 'vitest';
import { createSeededRng } from '../../../hub/random';
import { chooseAction } from './ai';
import { CARDS, CONFLICTS, CONTRACT_DECK, IMPERIUM_DECK, INTRIGUE_DECK } from './data';
import {
  SEATS, applyAction, checkSend, combatPlaces, createSixGame, influenceWith, legalActions, marketFor, startPlots, strengthOf, waitingSeat,
} from './engine';
import type { AgentToken, LeaderId, Seat, SixSetup, SixState, SpaceId } from './types';

const setup = (seed: number, leaders: Partial<Record<Seat, LeaderId>> = {}): SixSetup => ({ seed, seats: SEATS.map((i) => ({ name: '', human: true, leader: leaders[i] })) });
/** A game past the Throne Row choice, with `seat` about to take a turn holding the given cards. */
function turnFor(seat: Seat, hand: string[], change: (s: SixState) => void = () => undefined, leaders: Partial<Record<Seat, LeaderId>> = {}): SixState {
  let s = createSixGame(setup(11, leaders));
  s = applyAction(s, { type: 'choose', seat: 3, id: s.prompt!.options.find((o) => !o.disabled)!.id });
  s = JSON.parse(JSON.stringify(s)) as SixState;
  s.active = seat;
  s.turn!.seat = seat;
  s.players[seat]!.hand = hand.map((id, i) => ({ uid: `h${i}`, id }));
  s.players[seat]!.intrigues = [];
  s.conflict = 'choamSecurity';
  change(s);
  return s;
}
const pick = (s: SixState, id: string): SixState => applyAction(s, { type: 'choose', seat: s.prompt!.seat, id });
const option = (s: SixState, text: string) => {
  const o = s.prompt?.options.find((x) => x.label.includes(text) || x.detail?.includes(text));
  if (!o) throw new Error(`No "${text}" in ${s.prompt?.title}: ${s.prompt?.options.map((x) => x.label).join(' | ')}`);
  return o;
};
const press = (s: SixState, text: string) => pick(s, option(s, text).id);
const send = (s: SixState, space: SpaceId, token: AgentToken = 'a1', more: object = {}, uid = 'h0') => applyAction(s, { type: 'send', seat: s.active, uid, space, token, ...more });
/** Opens the first effect waiting in the turn menu. */
const open = (s: SixState) => (s.prompt?.kind === 'menu' ? pick(s, s.prompt.options[0]!.id) : s);
/** Ends the turn of whoever is acting, declining everything optional. */
function finish(s: SixState): SixState {
  for (let i = 0; i < 30 && s.prompt; i++) {
    const open = s.prompt.options.filter((o) => !o.disabled);
    const no = open.find((o) => ['end', 'no', 'skip', 'none', 'pass', '0'].includes(o.id)) ?? open[0]!;
    s = pick(s, no.id);
  }
  return s;
}

describe('six-player setup', () => {
  it('uses the printed components', () => {
    const s = createSixGame(setup(5));
    expect(IMPERIUM_DECK).toHaveLength(69);
    expect(INTRIGUE_DECK).toHaveLength(44);
    expect(CONTRACT_DECK).toHaveLength(18);
    expect(s.players.map((p) => p.vp)).toEqual([4, 1, 1, 4, 1, 1]);
    expect(s.players.map((p) => p.garrison)).toEqual([0, 3, 3, 0, 3, 3]);
    expect(s.players.map((p) => p.deck.length)).toEqual([10, 10, 10, 10, 10, 10]);
    expect(s.conflictDeck.map((c) => CONFLICTS[c]!.level)).toEqual([2, 2, 2, 2, 2, 3, 3, 3, 3]);
  });
  it('gives each team one Desert Mouse and one Crysknife, and starts with the first mouse', () => {
    for (let seed = 1; seed < 30; seed++) {
      const s = createSixGame(setup(seed));
      for (const team of [[2, 4], [1, 5]]) expect(team.map((x) => s.players[x]!.won[0]!.icon).sort()).toEqual(['crysknife', 'mouse']);
      expect(s.players[s.first]!.won[0]!.id).toBe('desertMouse');
    }
  });
  it('lets Shaddam move a non-Fremen card to the Throne Row, for his team only', () => {
    const s = createSixGame(setup(5));
    expect(s.prompt!.seat).toBe(3);
    for (const o of s.prompt!.options) expect(!!o.disabled).toBe(CARDS[o.card!]!.factions.includes('F'));
    const o = s.prompt!.options.find((x) => !x.disabled)!;
    const n = pick(s, o.id);
    expect(n.throne.map((c) => c.uid)).toEqual([o.id]);
    expect(n.row).toHaveLength(5);
    expect(marketFor(n, 1).some((x) => x.id === o.id)).toBe(true);
    expect(marketFor(n, 2).some((x) => x.id === o.id)).toBe(false);
  });
  it('starts Staban without Diplomacy', () => {
    const s = createSixGame(setup(5, { 2: 'staban' }));
    expect(s.players[2]!.deck.some((c) => c.id === 'diplomacy')).toBe(false);
  });
});

describe('Commanders and their Allies', () => {
  it('lets the Agent token decide the Ally, who recruits and decides on deployment', () => {
    let s = turnFor(0, ['muadDibUsul']);
    const chk = checkSend(s, 0, 'h0', 'carthag');
    expect(chk.tokens).toEqual([{ token: 'left', ally: 2 }, { token: 'right', ally: 4 }]);
    s = send(s, 'carthag', 'right');
    expect(s.players[4]!.garrison).toBe(4);
    s = press(press(s, 'Water or 1 spice'), 'You gain 1 water');
    expect(s.players[0]!.water).toBe(2);
    expect(s.players[4]!.spice).toBe(1);
    if (s.prompt!.seat === 0) s = press(s, 'Ask Lady Jessica');
    expect(s.prompt!.seat).toBe(4);
    expect(s.prompt!.options.map((o) => o.id)).toEqual(['3', '2', '1', '0']);
    s = pick(s, '3');
    expect(s.players[4]!.troops).toBe(3);
    expect(s.players[0]!.troops).toBe(0);
  });
  it('gives a Commander the higher Influence of the two Allies', () => {
    const s = turnFor(0, ['muadDibSignetRing'], (x) => { x.players[2]!.influence.guild = 2; x.players[0]!.spice = 3; x.players[0]!.influence.fremen = 3; });
    expect(influenceWith(s, 0, 'G')).toBe(2);
    expect(influenceWith(s, 0, 'F')).toBe(3);
    expect(influenceWith(s, 4, 'G')).toBe(0);
    // Open even when the other Ally is activated.
    expect(checkSend(s, 0, 'h0', 'shipping').ok).toBe(true);
    expect(checkSend(turnFor(0, ['muadDibSignetRing'], (x) => { x.players[0]!.spice = 3; }), 0, 'h0', 'shipping').reason).toContain('Influence');
  });
  it('moves the activated Ally’s cube on board spaces and the Commander’s on personal ones', () => {
    let s = turnFor(3, ['emperorImperialTent'], (x) => { x.players[3]!.influence.emperor = 2; });
    s = send(s, 'vastWealth', 'left');
    expect(s.players[3]!.influence.emperor).toBe(3);
    expect(s.players[3]!.solari).toBe(3);
    // At 3 everyone on the team may place a Spy.
    const askers: Seat[] = [];
    while (s.prompt?.title === 'Place a Spy') { askers.push(s.prompt.seat); s = press(s, 'Place no Spy'); }
    expect(askers.sort()).toEqual([1, 3, 5]);

    let t = turnFor(3, ['emperorSeekAllies']);
    t = send(t, 'deliverSupplies', 'left');
    expect(t.players[5]!.influence.guild).toBe(1);
    expect(t.players[3]!.water).toBe(2);
  });
  it('keeps personal boards to their Commander', () => {
    const s = turnFor(2, ['diplomacy'], (x) => { x.players[2]!.water = 5; });
    expect(checkSend(s, 2, 'h0', 'hardyWarriors').reason).toContain("Muad'Dib");
    expect(checkSend(turnFor(0, ['muadDibSeekAllies']), 0, 'h0', 'vastWealth').ok).toBe(false);
  });
  it('gives the team the rewards on the Fremen track', () => {
    let s = turnFor(0, ['muadDibSeekAllies']);
    s = send(s, 'desertMastery', 'left');
    expect([0, 2, 4].map((x) => s.players[x]!.spice)).toEqual([2, 1, 1]);
  });
  it('locks the Ally once a Plot card used them', () => {
    let s = turnFor(0, ['muadDibUsul'], (x) => { x.players[0]!.solari = 3; x.players[0]!.intrigues = [{ uid: 'i0', id: 'mercenaries' }]; });
    expect(startPlots(s, 0)[0]!.allies).toEqual([2, 4]);
    s = applyAction(s, { type: 'intrigue', seat: 0, uid: 'i0', ally: 4 });
    s = pick(s, 'yes');
    expect(s.players[4]!.garrison).toBe(5);
    expect(checkSend(s, 0, 'h0', 'carthag').tokens).toEqual([{ token: 'right', ally: 4 }]);
    expect(legalActions(s).filter((a) => a.type === 'reveal')).toEqual([{ type: 'reveal', seat: 0, ally: 4 }]);
  });
});

describe('board spaces', () => {
  it('Reinforce divides three troops and lets each Ally deploy at once', () => {
    let s = turnFor(2, ['diplomacy'], (x) => { x.players[2]!.spice = 2; });
    s = send(s, 'militarySupport');
    s = press(s, 'Gurney Halleck 1, Lady Jessica 2');
    expect(s.prompt!.seat).toBe(4);
    s = pick(s, '2');
    expect(s.prompt!.seat).toBe(2);
    s = pick(s, '0');
    expect(s.players[4]!.troops).toBe(2);
    expect(s.players[2]!.garrison).toBe(4);
    expect(s.players[2]!.influence.greatHouses).toBe(1);
  });
  it('Trade swaps one type each way', () => {
    let s = turnFor(1, ['diplomacy'], (x) => { x.players[3]!.solari = 4; x.players[1]!.intrigues = [{ uid: 'i0', id: 'devour' }, { uid: 'i1', id: 'impress' }]; });
    s = send(s, 'economicSupport');
    s = press(s, 'Shaddam');
    s = press(s, 'Give Intrigue cards');
    s = pick(s, 'i0');
    s = press(s, 'Give 1 card');
    expect(s.prompt!.seat).toBe(3);
    s = press(s, 'Give Solari');
    s = pick(s, '4');
    expect(s.players[1]!.solari).toBe(4);
    expect(s.players[3]!.intrigues.some((c) => c.id === 'devour')).toBe(true);
    expect(s.players[1]!.intrigues.map((c) => c.id)).toEqual(['impress']);
  });
  it('Maker Hooks go to both of Muad’Dib’s Allies and never to Shaddam’s team', () => {
    let s = turnFor(2, ['reconnaissance'], (x) => { x.players[2]!.influence.fringe = 2; });
    s = open(send(s, 'sietchTabr'));
    s = press(s, 'Gain Maker Hooks');
    expect(s.hooks).toBe(true);
    let t = turnFor(1, ['reconnaissance'], (x) => { x.players[1]!.influence.fringe = 2; });
    t = press(open(send(t, 'sietchTabr')), 'Gain Maker Hooks');
    expect(t.hooks).toBe(false);
    expect(t.players[1]!.water).toBe(2);
  });
  it('a Swordmaster costs 8 then 6, is sent once, and leaves its bonus', () => {
    let s = turnFor(2, ['dagger'], (x) => { x.players[2]!.solari = 8; });
    s = finish(send(s, 'swordmaster'));
    expect(s.players[2]!.agents).toEqual(['a2', 'sm']);
    s = { ...s, active: 5, turn: { ...s.turn!, seat: 5 } };
    s.players[5]!.hand = [{ uid: 'h0', id: 'dagger' }];
    s.players[5]!.solari = 6;
    expect(checkSend(s, 5, 'h0', 'swordmaster').reason).toContain('is there already');
    s.agents = {};
    expect(checkSend(s, 5, 'h0', 'swordmaster').ok).toBe(true);
  });
  it('lets a Spy infiltrate an occupied space and another gather intelligence', () => {
    let s = turnFor(2, ['reconnaissance'], (x) => {
      x.players[2]!.water = 2;
      x.agents.researchStation = [{ seat: 4, token: 'a1' }];
      x.players[4]!.agents = ['a2'];
    });
    expect(checkSend(s, 2, 'h0', 'researchStation').ok).toBe(false);
    s.posts = { researchRefinery: [2], sietchResearch: [2] };
    s.players[2]!.spies = 1;
    s = send(s, 'researchStation', 'a1', { recall: 'researchRefinery' });
    expect(s.prompt!.title).toBe('Take back your Spy?');
    s = pick(s, 'sietchResearch');
    expect(s.players[2]!.hand).toHaveLength(3);
    expect(s.players[2]!.spies).toBe(3);
  });
  it('completes a contract only when it was held before sending', () => {
    let s = turnFor(2, ['reconnaissance'], (x) => { x.players[2]!.contracts = [{ uid: 'k', id: 'arrakeenWater' }]; });
    s = send(s, 'arrakeen');
    expect(s.players[2]!.water).toBe(2);
    expect(s.players[2]!.completed).toHaveLength(1);
  });
  it('pays the controller, and Staban when he spies on a Maker space', () => {
    let s = turnFor(1, ['duneTheDesertPlanet'], (x) => { x.control.imperialBasin = 5; x.posts.imperialBasin = [2]; x.players[2]!.spies = 2; x.bonusSpice.imperialBasin = 2; }, { 2: 'staban' });
    s = send(s, 'imperialBasin');
    expect(s.players[1]!.spice).toBe(3);
    expect(s.players[5]!.spice).toBe(1);
    expect(s.players[2]!.spice).toBe(1);
  });
  it('only summons sandworms with hooks and an unprotected Conflict', () => {
    const go = (hooks: boolean, conflict: string, wall: boolean) => {
      const s = open(send(turnFor(2, ['duneTheDesertPlanet'], (x) => { x.hooks = hooks; x.conflict = conflict; x.shieldWall = wall; }), 'haggaBasin'));
      return !s.prompt?.options.find((o) => o.label.includes('sandworm'))!.disabled;
    };
    expect(go(false, 'choamSecurity', true)).toBe(false);
    expect(go(true, 'siegeOfArrakeen', true)).toBe(false);
    expect(go(true, 'siegeOfArrakeen', false)).toBe(true);
    expect(go(true, 'choamSecurity', true)).toBe(true);
  });
});

describe('cards', () => {
  it('Shaddam’s ring stops deployment, including units recruited with it', () => {
    let s = turnFor(3, ['emperorSignetRing']);
    s = open(send(s, 'arrakeen', 'left'));
    s = press(s, 'Gain 1 Solari and recruit 1 troop');
    expect(s.players[5]!.garrison).toBe(5);
    expect(s.players[5]!.troops).toBe(0);
    expect(s.active).toBe(4);
  });
  it('Demand Attention doubles the Influence for the space', () => {
    let s = turnFor(0, ['muadDibDemandAttention'], (x) => { x.players[0]!.spice = 4; });
    s = send(s, 'deliverSupplies', 'left');
    s = press(s, 'Pay 4 spice');
    expect(s.players[2]!.influence.guild).toBe(2);
    expect(s.players[2]!.vp).toBe(2);
    expect(s.players[0]!.play).toHaveLength(0);
  });
  it('Threaten Spice Production takes spice from willing Allies', () => {
    let s = turnFor(0, ['muadDibThreatenSpiceProduction'], (x) => { x.players[0]!.spice = 3; x.players[2]!.spice = 2; x.players[4]!.spice = 5; });
    s = press(send(s, 'acceptContract', 'left'), 'Take a contract');
    s = pick(s, s.prompt!.options[0]!.id);
    s = press(s, 'Ask your Allies');
    s = press(s, 'Give 2 spice');
    s = press(s, 'Give 2 spice');
    expect(s.players[0]!.vp).toBe(5);
    expect([0, 2, 4].map((x) => s.players[x]!.spice)).toEqual([0, 0, 3]);
  });
  it('a Guild Spy scores every Faction it spies on when The Spice Must Flow is acquired', () => {
    let s = turnFor(2, ['guildSpy'], (x) => { x.posts = { guild: [2], bg: [2] }; x.players[2]!.spies = 1; });
    s = applyAction(s, { type: 'reveal', seat: 2 });
    s.turn!.persuasion = 9;
    s.prompt!.options.find((o) => o.id === 'buy:theSpiceMustFlow')!.disabled = undefined;
    s = pick(s, 'buy:theSpiceMustFlow');
    expect(s.players[2]!.influence).toMatchObject({ guild: 1, bg: 1, greatHouses: 0 });
    expect(s.players[2]!.vp).toBe(2);
  });
  it('Jessica flips into Reverend Mother, who can repeat a space', () => {
    let s = turnFor(4, ['diplomacy'], (x) => { x.players[4]!.memories = 2; x.players[4]!.supply = 7; });
    s = press(send(s, 'secrets'), 'turn over');
    expect(s.players[4]!.reverendMother).toBe(true);
    expect(s.players[4]!.hand).toHaveLength(2);
    let t = turnFor(4, ['diplomacy'], (x) => { x.players[4]!.reverendMother = true; });
    t = press(send(t, 'secrets'), 'Pay 1 water');
    expect(t.players[4]!.intrigues).toHaveLength(2);
    expect(t.players[4]!.influence.bg).toBe(1);
  });
});

describe('Influence and Alliances', () => {
  it('passes the Alliance only to a player who goes higher, with its point', () => {
    let s = turnFor(2, ['diplomacy'], (x) => { x.players[1]!.influence.guild = 4; x.alliances.guild = 1; x.players[2]!.influence.guild = 3; });
    s = send(s, 'deliverSupplies');
    expect(s.alliances.guild).toBe(1);
    expect(s.players[2]!.solari).toBe(3);
    s = { ...s, active: 2, turn: { ...s.turn!, seat: 2 }, agents: {} };
    s.players[2]!.hand = [{ uid: 'h0', id: 'diplomacy' }];
    s = send(s, 'deliverSupplies', 'a2');
    expect(s.alliances.guild).toBe(2);
    expect([s.players[1]!.vp, s.players[2]!.vp]).toEqual([0, 2]);
  });
});

describe('reveal and combat', () => {
  it('keeps a Commander’s swords until the Ally reveals, then drops them without units', () => {
    let s = turnFor(0, ['muadDibLimitedLandsraadAccess']);
    s = finish(applyAction(s, { type: 'reveal', seat: 0, ally: 2 }));
    expect(s.players[2]!.swords).toBe(1);
    expect(strengthOf(s, 2)).toBe(0);
    s.active = 2; s.turn!.seat = 2;
    s = finish(applyAction(s, { type: 'reveal', seat: 2 }));
    expect(s.players[2]!.swords).toBe(0);
  });
  it('spends persuasion and puts acquired cards in the discard pile', () => {
    let s = turnFor(1, ['convincingArgument', 'convincingArgument']);
    s = applyAction(s, { type: 'reveal', seat: 1 });
    expect(s.turn!.persuasion).toBe(4);
    s = pick(s, 'buy:prepareTheWay');
    expect(s.turn!.persuasion).toBe(2);
    expect(s.players[1]!.discard.map((c) => c.id)).toEqual(['prepareTheWay']);
    expect(s.prepareTheWay).toBe(7);
  });
  it('ranks ties as printed', () => {
    const places = (...n: number[]) => Object.values(combatPlaces(n.map((strength, seat) => ({ seat, strength }))));
    expect(places(9, 7, 5, 2)).toEqual([1, 2, 3, 0]);
    expect(places(9, 9, 5, 2)).toEqual([2, 2, 3, 0]);
    expect(places(9, 9, 5, 5)).toEqual([2, 2, 0, 0]);
    expect(places(9, 9, 9, 5)).toEqual([2, 2, 2, 0]);
    expect(places(9, 7, 7, 5)).toEqual([1, 3, 3, 0]);
    expect(places(9, 7, 5, 5)).toEqual([1, 2, 0, 0]);
    expect(places(0, 0, 4, 0)).toEqual([0, 0, 1, 0]);
  });
  /** Everyone has revealed except `last`, whose empty Reveal turn starts combat. */
  const toCombat = (change: (s: SixState) => void) => {
    let s = turnFor(5, [], (x) => {
      for (const p of x.players) { p.revealed = p.seat !== 5; p.intrigues = []; p.won = []; }
      change(x);
    });
    s = applyAction(s, { type: 'reveal', seat: 5 });
    return pick(s, 'end');
  };
  it('doubles the reward for a sandworm but not the battle icon', () => {
    let s = toCombat((x) => { x.conflict = 'shadowContest'; x.players[2]!.worms = 1; x.players[2]!.garrison = 0; x.players[2]!.supply = 12; });
    expect(s.players[2]!.influence.bg).toBe(2);
    expect(s.players[2]!.intrigues).toHaveLength(2);
    expect(s.players[2]!.won).toHaveLength(1);
    expect(s.round).toBe(2);
    s = toCombat((x) => { x.conflict = 'shadowContest'; x.players[2]!.worms = 1; x.players[2]!.won = [{ id: 'testOfLoyalty', icon: 'ornithopter', faceUp: true }]; });
    expect(s.players[2]!.won.every((w) => !w.faceUp)).toBe(true);
    expect(s.players[2]!.vp).toBe(3);
  });
  it('lets a tied teammate concede the greater reward', () => {
    let s = toCombat((x) => { x.conflict = 'shadowContest'; for (const a of [2, 4]) { x.players[a]!.troops = 3; x.players[a]!.garrison = 0; } });
    expect([s.prompt!.seat, s.prompt!.title]).toEqual([2, 'You and your teammate are tied']);
    s = pick(s, 'yes');
    expect(s.combat!.ranks.map((r) => [r.seat, r.place])).toEqual([[4, 1], [2, 2]]);
    expect(s.players[4]!.influence.bg).toBe(1);
  });
  it('lets a Commander play Combat cards for an Ally who has units', () => {
    let s = toCombat((x) => {
      x.players[1]!.troops = 2; x.players[2]!.troops = 1;
      x.players[0]!.intrigues = [{ uid: 'i0', id: 'contingencyPlan' }, { uid: 'i1', id: 'questionableMethods' }];
      x.players[0]!.influence.fremen = 1;
    });
    expect(s.prompt!.kind).toBe('combat');
    expect(s.prompt!.options.map((o) => o.id)).toEqual(['i0:2', 'i1:2', 'pass']);
    s = pick(s, 'i0:2');
    expect(strengthOf(s, 2)).toBe(5);
    s = pick(s, 'i1:2');
    s = pick(s, 'yes');
    s = pick(s, 'fremen:0');
    expect(s.players[0]!.influence.fremen).toBe(0);
  });
  it('scores the teams together and breaks ties on combined spice', () => {
    const s = toCombat((x) => {
      x.conflictDeck = [];
      for (const p of x.players) { p.vp = 5; p.spice = p.team === 'shaddam' ? 2 : 1; p.troops = 0; }
    });
    expect(s.phase).toBe('over');
    expect(s.final).toMatchObject({ winners: ['shaddam'], decidedBy: 'spice' });
  });
});

describe('who plays a seat', () => {
  it('changes at any time, also while somebody else is asked', () => {
    const start = createSixGame({ seed: 5, seats: SEATS.map((i) => ({ name: i === 0 ? 'Ida' : '', human: i === 0 })) });
    expect(start.prompt!.seat).toBe(3);
    const away = applyAction(start, { type: 'stand-in', seat: 0, on: true });
    expect(away.players[0]).toMatchObject({ human: true, standIn: true });
    const joined = applyAction(away, { type: 'take-over', seat: 3, name: 'Ida' });
    expect(joined.players[3]).toMatchObject({ human: true, name: 'Ida 2' });
    expect(joined.prompt).toEqual(start.prompt);
  });
});

describe('full games', () => {
  const play = (seed: number, leaders: Partial<Record<Seat, LeaderId>>, next: (s: SixState) => ReturnType<typeof chooseAction>) => {
    let s = createSixGame(setup(seed, leaders));
    for (let n = 0; s.phase !== 'over'; n++) {
      if (n > 5000) throw new Error('The game did not end');
      const a = next(s);
      expect(a.seat).toBe(waitingSeat(s));
      const after = applyAction(s, a);
      const again = applyAction(JSON.parse(JSON.stringify(s)) as SixState, a);
      if (JSON.stringify(after) !== JSON.stringify(again)) throw new Error('Not deterministic after a JSON round trip');
      for (const p of after.players) {
        if (!p.commander && p.supply + p.garrison + p.troops + p.memories !== 12) throw new Error('Troops went missing');
        if (Math.min(p.solari, p.spice, p.water, p.swords, p.vp, p.spies) < 0) throw new Error('Something went below zero');
        if (Object.values(p.points!).reduce((x, y) => x + y, 0) !== p.vp) throw new Error('The list of points is wrong');
      }
      if (after.round > s.round && after.round > 1 && after.combat?.round !== s.round) throw new Error('The last fight is gone');
      s = after;
    }
    expect(s.final!.winners.length).toBeGreaterThan(0);
    return s;
  };
  const casts: Partial<Record<Seat, LeaderId>>[] = [{}, { 2: 'staban', 4: 'amber', 1: 'irulan', 5: 'feyd' }];
  casts.forEach((cast, i) => {
    it(`random legal choices reach the end (${i + 1})`, () => {
      const r = createSeededRng(91 + i);
      play(20 + i, cast, (s) => { const l = legalActions(s); return l[Math.floor(r.next() * l.length)]!; });
    });
  });
  it('the AI plays all six seats to the end', () => {
    const s = play(3, casts[1]!, (x) => chooseAction(x, 'fast'));
    expect(s.round).toBeGreaterThan(4);
  });
  it('the full AI picks legal actions', () => {
    let s = createSixGame(setup(8));
    for (let i = 0; i < 60; i++) s = applyAction(s, chooseAction(s));
    expect(s.log.length).toBeGreaterThan(20);
  });
  it('the fast AI finishes seeds 203 and 213 without stalling on disabled menu groups', () => {
    for (const seed of [203, 213]) {
      let s = createSixGame(setup(seed, { 0: 'muaddib', 1: 'feyd', 2: 'gurney', 3: 'shaddam', 4: 'amber', 5: 'margot' }));
      for (let i = 0; s.phase !== 'over'; i++) {
        expect(i).toBeLessThan(2000);
        s = applyAction(s, chooseAction(s, 'fast'));
      }
      expect(s.final!.winners.length).toBeGreaterThan(0);
    }
  });
});
