import { describe, expect, it } from 'vitest';
import { createSeededRng } from '../../../hub/random';
import { CONTRACT_DECK, IMPERIUM_DECK, INTRIGUE_DECK } from '../six/data';
import { byComputer } from '../table/seats';
import { chooseAction } from './ai';
import { CARDS, CONFLICTS, INTRIGUES, SPACES, contractDeck, imperiumDeck, intrigueDeck } from './data';
import { applyAction, checkSend, combatPlaces, createStdGame, legalActions, revealPreview, standings, strengthOf, waitingSeat } from './engine';
import type { LeaderId, Seat, StdPlayer, StdSetup, StdSpaceId, StdState } from './types';

const sum = (p: StdPlayer) => Object.values(p.points!).reduce((a, b) => a + b, 0);

const LEADS: LeaderId[] = ['muaddib', 'gurney', 'feyd', 'margot'];
const setup = (seed: number, n = 4, choam = false, leaders: LeaderId[] = LEADS): StdSetup => ({
  seed, choam, seats: leaders.slice(0, n).map((leader) => ({ name: '', leader, human: true })),
});
const roundTrip = (s: StdState) => JSON.parse(JSON.stringify(s)) as StdState;
/** A game with `seat` about to take an Agent turn holding the given cards. */
function turnFor(seat: Seat, hand: string[], change: (s: StdState) => void = () => undefined, st: StdSetup = setup(11)): StdState {
  const s = roundTrip(createStdGame(st));
  s.active = seat;
  s.turn!.seat = seat;
  s.players[seat]!.hand = hand.map((id, i) => ({ uid: `h${i}`, id }));
  s.players[seat]!.intrigues = [];
  s.conflict = 'choamSecurity';
  change(s);
  return s;
}
const pick = (s: StdState, id: string): StdState => applyAction(s, { type: 'choose', seat: s.prompt!.seat, id });
const option = (s: StdState, text: string) => {
  const o = s.prompt?.options.find((x) => x.label.includes(text) || x.detail?.includes(text));
  if (!o) throw new Error(`No "${text}" in ${s.prompt?.title}: ${s.prompt?.options.map((x) => x.label).join(' | ')}`);
  return o;
};
const press = (s: StdState, text: string) => pick(s, option(s, text).id);
const send = (s: StdState, space: StdSpaceId, uid = 'h0', recall?: string) => applyAction(s, { type: 'send', seat: s.active, uid, space, ...(recall ? { recall: recall as never } : {}) });
function finish(s: StdState): StdState {
  for (let i = 0; i < 30 && s.prompt; i++) {
    const open = s.prompt.options.filter((o) => !o.disabled);
    const no = open.find((o) => ['end', 'no', 'skip', 'none', 'pass', '0'].includes(o.id)) ?? open[0]!;
    s = pick(s, no.id);
  }
  return s;
}

describe('printed components and setup', () => {
  it('builds the decks with and without the CHOAM Module', () => {
    expect(IMPERIUM_DECK).toHaveLength(69);
    expect(imperiumDeck(false)).toHaveLength(65);
    expect(INTRIGUE_DECK).toHaveLength(44);
    expect(intrigueDeck(false)).toHaveLength(40);
    expect(CONTRACT_DECK).toHaveLength(18);
    expect(contractDeck(false)).toHaveLength(20);
    const s = createStdGame(setup(3, 4, false));
    expect(s.deck.length + s.row.length).toBe(65);
    expect(s.contracts).toHaveLength(0);
    const c = createStdGame(setup(3, 4, true, ['shaddam', 'gurney', 'feyd', 'margot']));
    expect(c.contracts).toHaveLength(2);
    expect(c.contractDeck).toHaveLength(16);
    expect(c.sardaukarContracts.map((x) => x.id)).toEqual(['sardaukarRecall', 'sardaukarCard']);
  });
  it('builds a ten-card Conflict deck: one I, five II, four III', () => {
    const s = createStdGame(setup(9));
    const levels = [CONFLICTS[s.conflict!]!.level, ...s.conflictDeck.map((c) => CONFLICTS[c]!.level)];
    expect(levels).toEqual([1, 2, 2, 2, 2, 2, 3, 3, 3, 3]);
  });
  it('gives each player 1 water, three garrisoned troops and the starting points', () => {
    const four = createStdGame(setup(1, 4));
    expect(four.players.map((p) => [p.vp, p.water, p.garrison, p.supply, p.spies, p.agents])).toEqual(Array(4).fill([1, 1, 3, 9, 3, 2]));
    const three = createStdGame(setup(1, 3));
    expect(three.players.map((p) => p.vp)).toEqual([0, 0, 0]);
    expect(three.players.every((p) => p.hand.length === 5 && p.deck.length === 5)).toBe(true);
  });
  it('deals Objectives for the player count and gives the First Player marker to the Desert Mouse', () => {
    for (let seed = 1; seed < 20; seed++) {
      const s3 = createStdGame(setup(seed, 3));
      expect(s3.players.map((p) => p.won[0]!.id).sort()).toEqual(['crysknife', 'desertMouse', 'ornithopter1to3p']);
      expect(s3.players[s3.first]!.won[0]!.id).toBe('desertMouse');
      const s4 = createStdGame(setup(seed, 4));
      expect(s4.players.map((p) => p.won[0]!.id).sort()).toEqual(['crysknife', 'crysknife4to6p', 'desertMouse', 'desertMouse4to6p']);
    }
  });
  it('keeps Shaddam for the CHOAM Module and starts Staban without Diplomacy', () => {
    expect(() => createStdGame(setup(1, 3, false, ['shaddam', 'gurney', 'feyd']))).toThrow();
    const s = createStdGame(setup(1, 3, false, ['staban', 'gurney', 'feyd']));
    expect([...s.players[0]!.deck, ...s.players[0]!.hand].some((c) => c.id === 'diplomacy')).toBe(false);
    expect([...s.players[0]!.deck, ...s.players[0]!.hand]).toHaveLength(9);
  });
});

describe('board spaces', () => {
  it('checks icons, Influence requirements, costs and occupancy', () => {
    const s = turnFor(0, ['diplomacy', 'dagger', 'reconnaissance']);
    expect(checkSend(s, 0, 'h0', 'sardaukar').reason).toBe('Needs 4 spice');
    expect(checkSend(s, 0, 'h0', 'dutifulService').ok).toBe(true);
    expect(checkSend(s, 0, 'h1', 'highCouncil').reason).toBe('Needs 5 Solari');
    expect(checkSend(s, 0, 'h1', 'imperialPrivilege').reason).toBe('Needs 2 Influence with the Emperor');
    expect(checkSend(s, 0, 'h2', 'sietchTabr').reason).toBe('Needs 2 Influence with the Fremen');
    expect(checkSend(s, 0, 'h1', 'arrakeen').reason).toMatch(/City symbol/);
    const t = turnFor(0, ['diplomacy'], (x) => { x.agents.dutifulService = [1]; });
    expect(checkSend(t, 0, 'h0', 'dutifulService').reason).toMatch(/^Gurney Halleck is there already/);
  });
  it('gives Influence for a Faction space and 2 Solari for a contract icon without CHOAM', () => {
    let s = turnFor(0, ['diplomacy']);
    s = send(s, 'dutifulService');
    s = finish(s);
    expect(s.players[0]!.influence.E).toBe(1);
    expect(s.players[0]!.solari).toBe(2);
  });
  it('gives the bonus on the 4 space and the Alliance', () => {
    let s = turnFor(0, ['diplomacy'], (x) => { x.players[0]!.influence.G = 3; x.players[0]!.vp = 2; });
    s = send(s, 'deliverSupplies');
    s = finish(s);
    const p = s.players[0]!;
    expect(p.influence.G).toBe(4);
    expect(p.water).toBe(2);
    expect(p.solari).toBe(3);
    expect(s.alliances.G).toBe(0);
    expect(p.vp).toBe(3);
  });
  it('passes an Alliance to an opponent who rises above the holder', () => {
    let s = turnFor(1, ['diplomacy'], (x) => {
      x.players[0]!.influence.G = 4;
      x.alliances.G = 0;
      x.players[1]!.influence.G = 4;
    });
    const before = [s.players[0]!.vp, s.players[1]!.vp];
    s = finish(send(s, 'deliverSupplies'));
    expect(s.alliances.G).toBe(1);
    expect(s.players[0]!.vp).toBe(before[0]! - 1);
    expect(s.players[1]!.vp).toBe(before[1]! + 1);
  });
  it('takes a High Council seat, then gives its later reward', () => {
    let s = turnFor(0, ['dagger'], (x) => { x.players[0]!.solari = 5; });
    s = finish(send(s, 'highCouncil'));
    expect(s.players[0]!.council).toBe(true);
    let t = turnFor(0, ['dagger'], (x) => { x.players[0]!.solari = 5; x.players[0]!.council = true; });
    t = finish(send(t, 'highCouncil'));
    expect(t.players[0]!.spice).toBe(2);
    expect(t.players[0]!.intrigues).toHaveLength(1);
    expect(t.players[0]!.garrison).toBe(6);
  });
  it('gives the Swordmaster as a third Agent this round, at 8 then 6 Solari', () => {
    let s = turnFor(0, ['dagger'], (x) => { x.players[0]!.solari = 8; });
    expect(checkSend(s, 0, 'h0', 'swordmaster').ok).toBe(true);
    s = finish(send(s, 'swordmaster'));
    expect(s.players[0]!.agents).toBe(2);
    expect(s.players[0]!.agentsTotal).toBe(3);
    expect(s.swordmasterTaken).toBe(true);
    const t = turnFor(1, ['dagger'], (x) => { x.swordmasterTaken = true; x.players[1]!.solari = 6; });
    expect(checkSend(t, 1, 'h0', 'swordmaster').ok).toBe(true);
  });
  it('harvests bonus spice, pays the controller and lets Maker Hooks summon sandworms', () => {
    let s = turnFor(0, ['duneTheDesertPlanet'], (x) => {
      x.bonusSpice.deepDesert = 2;
      x.players[0]!.water = 3;
      x.players[0]!.hooks = true;
      x.shieldWall = false;
    });
    s = send(s, 'deepDesert');
    // Harvest 4 spice or summon two sandworms.
    if (s.prompt!.kind === 'menu') s = press(s, 'Harvest 4 spice');
    expect(option(s, 'Summon 2 sandworms').disabled).toBeUndefined();
    s = press(s, 'Summon 2 sandworms');
    s = finish(s);
    expect(s.players[0]!.spice).toBe(2);
    expect(s.players[0]!.worms).toBe(2);
    let t = turnFor(0, ['duneTheDesertPlanet'], (x) => { x.control.imperialBasin = 2; x.bonusSpice.imperialBasin = 1; });
    t = finish(send(t, 'imperialBasin'));
    expect(t.players[0]!.spice).toBe(2);
    expect(t.players[2]!.spice).toBe(1);
  });
  it('keeps sandworms out of a Conflict protected by the Shield Wall', () => {
    let s = send(turnFor(0, ['duneTheDesertPlanet'], (x) => {
      x.players[0]!.water = 3;
      x.players[0]!.hooks = true;
      x.conflict = 'siegeOfArrakeen';
    }), 'deepDesert');
    if (s.prompt!.kind === 'menu') s = press(s, 'Harvest 4 spice');
    expect(option(s, 'Summon 2 sandworms').disabled).toMatch(/Shield Wall/);
  });
  it('lets a Spy infiltrate an occupied space, asking which Spy when there are two', () => {
    let s = turnFor(0, ['signetRing'], (x) => {
      x.agents.spiceRefinery = [1];
      x.posts.researchRefinery = [0];
      x.posts.refineryArrakeen = [0];
      x.players[0]!.spies = 1;
    });
    expect(checkSend(s, 0, 'h0', 'spiceRefinery').infiltrate).toEqual(['researchRefinery', 'refineryArrakeen']);
    s = send(s, 'spiceRefinery');
    expect(s.prompt!.title).toBe('Infiltrate');
    s = pick(s, 'refineryArrakeen');
    expect(s.agents.spiceRefinery).toEqual([1, 0]);
    expect(s.posts.refineryArrakeen).toEqual([]);
  });
});

describe('Intrigue cards and leaders', () => {
  it('makes a played Intrigue card pay its cost', () => {
    let s = turnFor(0, [], (x) => {
      x.players[0]!.intrigues = [{ uid: 'i1', id: 'mercenaries' }];
      x.players[0]!.solari = 3;
    });
    s = applyAction(s, { type: 'intrigue', seat: 0, uid: 'i1' });
    expect(s.prompt!.options.map((o) => o.id)).toEqual(['yes']);
  });
  it("uses Gurney's threshold of 6 strength and Irulan's 2 Emperor Influence", () => {
    let s = turnFor(1, ['convincingArgument'], (x) => { x.players[1]!.troops = 3; });
    expect(s.players[1]!.leader).toBe('gurney');
    s = applyAction(s, { type: 'reveal', seat: 1 });
    expect(s.turn!.persuasion).toBe(3);
    let t = turnFor(0, ['diplomacy'], (x) => { x.players[0]!.leader = 'irulan'; x.players[0]!.influence.E = 1; });
    t = finish(send(t, 'dutifulService'));
    expect(t.players[0]!.intrigues).toHaveLength(1);
  });
  it('lets Shaddam take the Sardaukar contracts only himself', () => {
    let s = turnFor(0, ['diplomacy'], () => undefined, setup(4, 3, true, ['shaddam', 'gurney', 'feyd']));
    s = send(s, 'dutifulService');
    const ids = s.prompt!.options.map((o) => o.contract).filter(Boolean);
    expect(ids).toEqual(expect.arrayContaining(['sardaukarRecall', 'sardaukarCard']));
    let t = turnFor(1, ['diplomacy'], () => undefined, setup(4, 3, true, ['shaddam', 'gurney', 'feyd']));
    t = send(t, 'dutifulService');
    expect(t.prompt!.options.some((o) => o.contract?.startsWith('sardaukar'))).toBe(false);
  });
  it('every Intrigue card with a plot effect can be played or names its reason', () => {
    const s = turnFor(0, ['dagger']);
    for (const id of Object.keys(INTRIGUES)) {
      const c = roundTrip(s);
      c.players[0]!.intrigues = [{ uid: 'x', id }];
      expect(() => legalActions(c)).not.toThrow();
    }
  });
});

describe('what a reveal gives', () => {
  it('is said beforehand, with the persuasion that Gurney adds', () => {
    for (const troops of [0, 2, 3]) {
      const s = turnFor(1, ['dagger', 'convincingArgument'], (x) => { x.players[1]!.troops = troops; });
      const after = applyAction(s, { type: 'reveal', seat: 1 });
      expect(revealPreview(s, 1)).toEqual({ persuasion: troops === 3 ? 3 : 2, swords: 1 });
      expect(after.turn!.persuasion).toBe(troops === 3 ? 3 : 2);
      expect(after.players[1]!.swords).toBe(1);
    }
  });
});

describe('the count of the moves', () => {
  it('goes up with every move and stands in the log, but not when somebody leaves', () => {
    const s = turnFor(0, ['diplomacy']);
    const sent = send(s, 'secrets');
    expect(sent.step).toBe((s.step ?? 0) + 1);
    expect(sent.log[sent.log.length - 1]!.step).toBe(sent.step);
    expect(applyAction(sent, { type: 'stand-in', seat: 2, on: true }).step).toBe(sent.step);
  });
});

describe('combat and the end of the game', () => {
  it('gives the third reward only to four players, or for a tie for second', () => {
    const list = [{ seat: 0, strength: 9 }, { seat: 1, strength: 5 }, { seat: 2, strength: 3 }];
    expect(combatPlaces(list, 3)).toEqual({ 0: 1, 1: 2, 2: 0 });
    expect(combatPlaces([...list, { seat: 3, strength: 1 }], 4)).toEqual({ 0: 1, 1: 2, 2: 3, 3: 0 });
    expect(combatPlaces([{ seat: 0, strength: 9 }, { seat: 1, strength: 5 }, { seat: 2, strength: 5 }], 3)).toEqual({ 0: 1, 1: 3, 2: 3 });
    expect(combatPlaces([{ seat: 0, strength: 9 }, { seat: 1, strength: 9 }, { seat: 2, strength: 5 }], 3)).toEqual({ 0: 2, 1: 2, 2: 0 });
    expect(combatPlaces([{ seat: 0, strength: 9 }, { seat: 1, strength: 9 }, { seat: 2, strength: 5 }, { seat: 3, strength: 0 }], 4)).toEqual({ 0: 2, 1: 2, 2: 3, 3: 0 });
  });
  it('breaks ties by spice, Solari, water, garrison, then the latest Reveal turn', () => {
    const s = roundTrip(createStdGame(setup(2, 3)));
    s.players.forEach((p) => { p.vp = 10; p.spice = 1; p.solari = 1; p.water = 1; p.garrison = 1; });
    s.revealOrder = [2, 0, 1];
    expect(standings(s)).toEqual({ order: [1, 0, 2], decidedBy: 'the most recent Reveal turn' });
    s.players[2]!.water = 2;
    expect(standings(s).order[0]).toBe(2);
    expect(standings(s).decidedBy).toBe('water');
  });
  /** Everybody has revealed, and nobody can play a card: the next answer ends the round. */
  const lastReveal = (change: (s: StdState) => void) => {
    const s = turnFor(0, [], (x) => {
      x.players.forEach((p) => { p.intrigues = []; p.revealed = p.seat !== 0; });
      change(x);
    });
    return finish(applyAction(s, { type: 'reveal', seat: 0 }));
  };
  it('keeps the fight in the state when the next round has begun, with the pair of the winner', () => {
    const s = lastReveal((x) => {
      x.conflict = 'tradeDispute';
      x.conflictDeck = ['propaganda', 'battleForArrakeen'];
      x.players[2]!.won = [{ id: 'desertMouse', icon: 'mouse', faceUp: true, objective: true }];
      x.players[2]!.troops = 2;
      x.players[3]!.troops = 1;
    });
    expect(s.round).toBe(2);
    expect(s.conflict).toBe('propaganda');
    expect(s.combat).toMatchObject({ round: 1, conflict: 'tradeDispute', pair: true });
    expect(s.combat!.ranks.map((r) => [r.seat, r.strength, r.place])).toEqual([[2, 4, 1], [3, 2, 2]]);
    expect(s.players[2]!.points).toEqual({ start: 1, pair: 1 });
    const alone = lastReveal((x) => { x.conflict = 'propaganda'; x.players[2]!.troops = 1; });
    expect(alone.combat).toMatchObject({ conflict: 'propaganda', pair: false });
  });
  it('writes down where the points come from, also in a match that began without the list', () => {
    let s = turnFor(0, ['diplomacy'], (x) => {
      x.players[0]!.influence.G = 3;
      x.players[0]!.vp = 5;
      delete x.players[0]!.points;
    });
    s = finish(send(s, 'deliverSupplies'));
    expect(s.players[0]!.points).toEqual({ before: 5, alliance: 1 });
    expect(s.players[0]!.vp).toBe(6);
  });
  it('says what a step with a Faction is worth', () => {
    const s = send(turnFor(0, ['signetRing'], (x) => {
      x.players[0]!.spice = 3;
      x.players[0]!.influence = { E: 1, G: 3, B: 3, F: 0 };
      x.alliances.B = 1;
      x.players[1]!.influence.B = 4;
    }, setup(11, 4, false, ['gurney', 'muaddib', 'feyd', 'margot'])), 'shipping');
    const [e, g, b, f] = s.prompt!.options.map((o) => o.detail);
    expect(e).toBe('1 → 2: 1 point');
    expect(g).toBe('3 → 4: gain 3 Solari, the Alliance, 1 point');
    expect(b).toBe('3 → 4: draw an Intrigue card');
    expect(f).toBe('0 → 1');
  });
  it('plays seeded games to the end with every action legal and the state JSON-safe', () => {
    for (const [seed, n, choam] of [[21, 4, true], [22, 3, false], [23, 2, true]] as const) {
      const leaders: LeaderId[] = choam ? ['shaddam', 'jessica', 'staban', 'irulan'] : ['muaddib', 'amber', 'feyd', 'margot'];
      let s = createStdGame(setup(seed, n, choam, leaders));
      const rng = createSeededRng(seed);
      let steps = 0;
      while (s.phase !== 'over') {
        if (++steps > 6000) throw new Error('Game did not finish');
        const seat = waitingSeat(s)!;
        const legal = legalActions(s);
        expect(legal.length).toBeGreaterThan(0);
        // Seats alternate between the AI and random legal choices.
        const a = seat % 2 === 0 ? chooseAction(s, 'fast') : legal[Math.floor(rng.next() * legal.length)]!;
        const round = s.round;
        s = roundTrip(applyAction(s, a));
        for (const p of s.players) if (sum(p) !== p.vp) throw new Error(`The list says ${sum(p)} points, not ${p.vp}`);
        // Everybody can still look at the fight when the next round has begun.
        if (s.round > round) expect(s.combat).toMatchObject({ round });
      }
      expect(s.final!.winners).toHaveLength(1);
      expect(s.round).toBeGreaterThan(2);
      for (const p of s.players) expect(p.troops + p.garrison + p.supply + p.memories).toBe(12);
    }
  });
});

describe('who plays a seat', () => {
  it('lets the computer play for somebody who is away, and hands the seat back in the middle of a turn', () => {
    const asked = send(turnFor(0, ['diplomacy'], (s) => { s.players[0]!.water = 1; }), 'desertTactics');
    expect(asked.prompt).not.toBeNull();
    const away = applyAction(asked, { type: 'stand-in', seat: 0, on: true });
    expect(byComputer(away.players[0]!)).toBe(true);
    expect(away.prompt).toEqual(asked.prompt);
    expect(away.log[away.log.length - 1]).toMatchObject({ seat: null, text: "Muad'Dib is away. The computer plays for them" });
    const played = applyAction(away, chooseAction(away, 'fast'));
    const back = applyAction(played, { type: 'stand-in', seat: 0, on: false });
    expect(byComputer(back.players[0]!)).toBe(false);
    expect('standIn' in roundTrip(back).players[0]!).toBe(false);
    // Saying it twice changes nothing.
    expect(applyAction(back, { type: 'stand-in', seat: 0, on: false })).toEqual(back);
  });
  it('lets a friend who comes late go on for a computer player, under a name of their own', () => {
    const start = createStdGame({ seed: 4, choam: false, seats: [{ name: 'Ida', leader: 'muaddib', human: true }, { name: '', leader: 'gurney', human: false }, { name: '', leader: 'feyd', human: false }] });
    const s = applyAction(start, { type: 'take-over', seat: 1, name: ' ida ' });
    expect(s.players[1]).toEqual({ ...start.players[1], name: 'ida 2', human: true });
    expect(s.log[s.log.length - 1]!.text).toBe('ida 2 plays for Gurney Halleck now');
    // Nobody takes a seat from a person, and nobody stands in for a computer.
    expect(applyAction(s, { type: 'take-over', seat: 0, name: 'Eve' })).toEqual(s);
    expect(applyAction(s, { type: 'stand-in', seat: 2, on: true })).toEqual(s);
  });
});

void CARDS; void SPACES; void strengthOf;
