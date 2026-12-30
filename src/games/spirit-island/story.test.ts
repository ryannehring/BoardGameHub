import { describe, expect, it } from 'vitest';
import { addBlightToLand } from './engine/coreOps';
import { assignDamageToUnit, autoOptimizeRemainingDamage, beginUsePower, chooseBlightCascadeLand, chooseEffectLand, confirmPowerTarget, pushOneToken, selectChooseOption, stepInvaderPhase } from './engine/gameEngine';
import { castCard, testGame, testUnit } from './engine/testPlay';
import type { GameState, InvaderCard } from './engine/types';
import { addTable, endStory, goOn, landStory, newsBetween, scenePages, scenesBetween, startReel, type Fight } from './story';

/** An island without Invaders, Dahan and Blight, in the middle of the Invaders' turn. */
function quietIsland(players = 2): GameState {
  const game = testGame((['lightning', 'river', 'earth', 'shadows'] as const).slice(0, players));
  game.players[0].name = 'Rose';
  for (const land of Object.values(game.lands)) Object.assign(land, { invaders: [], dahan: 0, blight: 0 });
  return { ...game, turn: 3, phase: 'invader_phase', invaderSubPhase: 'ravage', pending: null, pendingQueue: [] };
}
const card = (terrain: InvaderCard['terrain']): InvaderCard => ({ id: terrain, stage: 1, terrain, label: terrain });
const fightOf = (before: GameState, after: GameState) => scenesBetween(before, after).find((scene): scene is Fight => scene.kind === 'fight')!;

describe('scenes', () => {
  it('tells every land of a Ravage, however many there are', () => {
    const before = quietIsland();
    before.ravageCard = card('coastal');
    const coast = Object.values(before.lands).filter(land => land.isCoastal);
    for (const land of coast) land.invaders = [testUnit(`t${land.id}`, 'town'), testUnit(`e${land.id}`, 'explorer')];
    expect(coast.length).toBe(6);
    const fight = fightOf(before, stepInvaderPhase(before));
    expect(fight.cause).toBe('ravage');
    expect(fight.lands.map(land => land.id)).toEqual(coast.map(land => land.id));
    expect(fight.lands[0]).toMatchObject({ attack: { power: 3, defend: 0 }, blight: 1 });
  });

  it('says what the Blight, the Dahan and Defend did in a land', () => {
    const before = quietIsland();
    before.ravageCard = card('jungle');
    const [land] = Object.values(before.lands).filter(each => each.terrain === 'jungle');
    Object.assign(land, { dahan: 2, defend: 1, invaders: [testUnit('t', 'town'), testUnit('e', 'explorer'), testUnit('x', 'explorer')] });
    land.presence = { [before.players[0].id]: 1 };
    const [only] = fightOf(before, stepInvaderPhase(before)).lands;
    expect(landStory(only)).toEqual([
      'They do 4 damage. Defend stops 1 of it.', '1 Blight is added.', 'Rose loses 1 Presence.', '1 Dahan falls.', 'The Dahan hit back: 1 Town destroyed (+1 Fear).',
    ]);
    expect(landStory(only, before.players[0].id)).toContain('You lose 1 Presence.');
  });

  it('shows a land that was held', () => {
    const before = quietIsland();
    before.ravageCard = card('jungle');
    const [land] = Object.values(before.lands).filter(each => each.terrain === 'jungle');
    Object.assign(land, { defend: 5, invaders: [testUnit('t', 'town')] });
    expect(landStory(fightOf(before, stepInvaderPhase(before)).lands[0])).toEqual(['They do 2 damage. Defend stops all of it.']);
  });

  it('says why a hard attack leaves no Blight', () => {
    const before = quietIsland();
    before.ravageCard = card('jungle');
    const [land] = Object.values(before.lands).filter(each => each.terrain === 'jungle');
    Object.assign(land, { preventBlight: true, invaders: [testUnit('t', 'town')] });
    expect(landStory(fightOf(before, stepInvaderPhase(before)).lands[0])).toEqual(['They do 2 damage.', 'A power keeps the Blight away.']);
  });

  it('leaves out the lands that a lost match never reaches', () => {
    const before = quietIsland();
    Object.assign(before, { ravageCard: card('coastal'), isBlightedIsland: true, blightPool: 1 });
    const coast = Object.values(before.lands).filter(land => land.isCoastal);
    for (const land of coast) land.invaders = [testUnit(`t${land.id}`, 'town')];
    const after = stepInvaderPhase(before);
    expect(after.winner).toBe('invaders');
    expect(fightOf(before, after).lands.map(land => land.id)).toEqual([coast[0].id]);
  });

  it('tells an attack in parts when a choice comes in between', () => {
    const before: GameState = { ...quietIsland(), adversary: { id: 'sweden', level: 5 }, ravageCard: card('coastal') };
    const coast = Object.values(before.lands).filter(land => land.isCoastal);
    for (const land of coast.slice(0, 2)) land.invaders = [testUnit(`e${land.id}`, 'explorer'), testUnit(`x${land.id}`, 'explorer')];
    const first = stepInvaderPhase(before);
    expect(first.pending?.type).toBe('choose_effect_land');
    expect(fightOf(before, first)).toMatchObject({ cause: 'ravage', lands: [{ id: coast[0].id, blight: 1 }] });
    if (first.pending?.type !== 'choose_effect_land') return;
    const second = chooseEffectLand(first, first.pending.validLandIds[0]);
    expect(fightOf(first, second)).toMatchObject({ cause: 'ravage', lands: [{ id: coast[1].id, blight: 1 }] });
  });

  it('does not call pieces lost that only moved', () => {
    const before = quietIsland();
    const land = before.lands['A-4'];
    land.invaders = [testUnit('e', 'explorer')];
    before.pending = { type: 'push_tokens', playerId: before.players[0].id, sourceLandId: land.id, allowedTypes: ['explorer'], maxCount: 1, movedCount: 0, title: 'Wash Away' };
    const after = pushOneToken(before, 'explorer', land.adjacentLandIds[0]);
    expect(after).not.toBe(before);
    expect(scenesBetween(before, after)).toEqual([]);
  });

  it('names who used which power', () => {
    const before = quietIsland();
    before.lands['A-4'].invaders = [testUnit('t', 'town')];
    before.lands['A-4'].presence = { [before.players[0].id]: 2 };
    const damage = castCard(before, 'shatter_homesteads', 'A-4');
    const fight = scenesBetween({ ...before, phase: damage.phase }, damage.pending ? autoOptimizeRemainingDamage(damage) : damage)[0] as Fight;
    expect(fight).toMatchObject({ cause: 'power', title: 'Rose uses Shatter Homesteads' });
  });

  it('tells pieces that turn into something else from pieces that are destroyed', () => {
    const before = quietIsland();
    const land = before.lands['A-4'];
    Object.assign(land, { invaders: [testUnit('t', 'town')], presence: { [before.players[0].id]: 2 } });
    const asked = castCard(before, 'crops_wither_and_fade', land.id);
    const after = asked.pending?.type === 'choose_option' ? selectChooseOption(asked, 'town') : asked;
    expect(after.lands[land.id].invaders.map(unit => unit.type)).toEqual(['explorer']);
    expect(landStory(fightOf({ ...before, phase: after.phase }, after).lands[0])).toEqual(['1 Town becomes 1 Explorer.']);

    const dahan = castCard(before, 'shatter_homesteads', land.id);
    const broken = dahan.pending ? autoOptimizeRemainingDamage(dahan) : dahan;
    expect(landStory(fightOf({ ...before, phase: broken.phase }, broken).lands[0])).toEqual(['1 Town destroyed (+1 Fear).']);
  });

  it('turns the Blight card over after the fight that caused it', () => {
    const before = quietIsland();
    before.ravageCard = card('jungle');
    before.blightPool = 1;
    const [land] = Object.values(before.lands).filter(each => each.terrain === 'jungle');
    land.invaders = [testUnit('t', 'town')];
    expect(scenesBetween(before, stepInvaderPhase(before)).map(scene => scene.kind)).toEqual(['fight', 'blight']);
  });

  it('shows where Blight spreads', () => {
    const start = quietIsland();
    start.lands['A-4'].blight = 1;
    start.lands['A-8'].invaders = [testUnit('e', 'explorer')];
    const before = structuredClone(start);
    addBlightToLand(before, 'A-4');
    const to = before.lands['A-4'].adjacentLandIds[0];
    expect(fightOf(before, chooseBlightCascadeLand(before, to))).toMatchObject({ cause: 'blight', title: `Blight spreads to ${to.replace('-', '')}` });
  });

  it('turns over every Fear card, also when several resolve at once', () => {
    const before = { ...quietIsland(), invaderSubPhase: 'fear' as const, earnedFearCards: ['avoid_the_dahan', 'avoid_the_dahan'] };
    const scenes = scenesBetween(before, stepInvaderPhase(before));
    expect(scenes.filter(scene => scene.kind === 'fear')).toEqual([{ kind: 'fear', cardId: 'avoid_the_dahan', level: 1 }, { kind: 'fear', cardId: 'avoid_the_dahan', level: 1 }]);
  });
});

describe('the line of scenes', () => {
  it('waits until all damage of one power is dealt, and remembers the table before it', () => {
    const before = quietIsland();
    before.pending = { type: 'assign_damage', playerId: before.players[0].id, landId: 'A-4', remainingDamage: 2, totalDamage: 2, title: 'Shatter Homesteads' };
    before.lands['A-4'].invaders = [testUnit('a', 'explorer'), testUnit('b', 'explorer'), testUnit('c', 'town')];
    const one = assignDamageToUnit(before, 'a');
    const two = assignDamageToUnit(one, 'b');
    let reel = addTable(startReel(before), one, true);
    expect(reel).toMatchObject({ waiting: [], board: one });
    reel = addTable(reel, two, true);
    expect(reel.board).toBe(one);
    expect((reel.waiting[0].scenes[0] as Fight).lands[0].invaders.lost.explorer).toBe(2);
    expect(goOn(reel)).toMatchObject({ waiting: [], board: two });
  });

  it('starts empty after a reload', () => {
    expect(addTable(startReel(null), quietIsland(), true).waiting).toEqual([]);
  });

  it('keeps every step of the Invaders apart, also when the phones are faster than the TV', () => {
    const before = quietIsland();
    before.ravageCard = card('jungle');
    before.buildCard = card('sands');
    for (const land of Object.values(before.lands)) if (land.terrain === 'jungle' || land.terrain === 'sands') land.invaders = [testUnit(land.id, 'town')];
    const ravaged = stepInvaderPhase(before);
    const built = stepInvaderPhase(ravaged);
    const talked = { ...built, players: built.players.map(player => ({ ...player, energy: 9 })) };
    const reel = [ravaged, built, talked].reduce((line, state) => addTable(line, state, true), startReel(before));
    expect(reel.board).toBe(before);
    expect(reel.waiting.map(frame => frame.state)).toEqual([ravaged, talked]);
    expect(goOn(reel)).toMatchObject({ board: ravaged, resting: true });
    expect(goOn(goOn(reel))).toMatchObject({ board: talked, resting: false, waiting: [] });
  });

  it('gives a fight in many lands more pages and more time', () => {
    const before = quietIsland();
    before.ravageCard = card('coastal');
    for (const land of Object.values(before.lands)) if (land.isCoastal) land.invaders = [testUnit(land.id, 'town')];
    const fight = fightOf(before, stepInvaderPhase(before));
    expect(scenePages(fight, 4).map(page => page.lands.length)).toEqual([4, 2]);
    expect(scenePages(fight, 4)[0].ms).toBeGreaterThan(scenePages(fight, 1)[0].ms);
    expect(scenePages(fight, 1).every(page => page.ms >= 3500)).toBe(true);
  });

  it('tells a phone what happened to its own Presence, and that the last turn has come', () => {
    const before = quietIsland();
    before.ravageCard = card('jungle');
    const [land] = Object.values(before.lands).filter(each => each.terrain === 'jungle');
    land.invaders = [testUnit('t', 'town')];
    land.presence = { [before.players[0].id]: 1 };
    const after = stepInvaderPhase(before);
    const read = (i: number) => newsBetween(before, after, { seat: before.players[i].id, cards: true, phases: false }).map(line => line.title);
    expect(read(0)).toEqual([`You lose 1 Presence in ${land.id.replace('-', '')}`]);
    expect(read(1)).toEqual([]);
    expect(newsBetween(after, { ...after, turn: 4, invaderDeck: [] }, { seat: null, cards: false, phases: false })[0].title).toBe('The last turn');
  });
});

describe('help from a friend', () => {
  it('tells the player whose spirit is helped, and nobody else', () => {
    const game: GameState = { ...testGame(['lightning', 'river']), phase: 'fast_powers', pending: null };
    const [rose, max] = game.players;
    Object.assign(rose, { name: 'Rose', played: ['lightnings_boon'] });
    max.name = 'Max';
    const before = beginUsePower(game, rose.id, 'card', 'lightnings_boon');
    const read = (seat: string, target: string) => newsBetween(before, confirmPowerTarget(before, target), { seat, cards: false, phases: false });
    expect(read(max.id, max.id)).toEqual([{ title: 'Rose uses Lightning\'s Boon on you', text: expect.stringContaining('2 Slow Powers') }]);
    expect(read(rose.id, max.id)).toEqual([]);
    expect(read(max.id, rose.id)).toEqual([]);
  });
});

describe('the end in plain words', () => {
  it('names the land where the last Blight fell', () => {
    const game = { ...quietIsland(), isBlightedIsland: true, blightPool: 1 };
    addBlightToLand(game, 'A-4');
    expect(game.winner).toBe('invaders');
    expect(endStory(game)?.text).toMatch(/^The last Blight fell in A4\./);
  });

  it('names the player whose spirit is gone', () => {
    const game = quietIsland();
    for (const land of Object.values(game.lands)) delete land.presence[game.players[0].id];
    game.lands['A-4'].presence = { [game.players[0].id]: 1 };
    addBlightToLand(game, 'A-4');
    expect(endStory(game)?.text).toMatch(/^Rose has no Presence left/);
  });
});
