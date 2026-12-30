import { getEffectiveDefend, canRavage, getPresenceCountForPlayer, landMatchesInvaderCard, ravageAttack } from './engine/coreOps';
import { ALL_POWERS, FEAR_CARDS } from './engine/powers';
import { spiritInnates } from './engine/spirits';
import type { GameState, LandState } from './engine/types';
import { listNames } from '../../hub/words';
import { shortLandName, terrorGoal } from './tableRules';
import { blightText, count, fearText, openFearCard, ownerOf, plainLands, powerText, type Line } from './tableTalk';

// What everybody should see together: fights, the Blight card, Fear cards and the end.
// Scenes are read from the table before and after a change, never from the log.

export interface Pieces { city: number; town: number; explorer: number }
/** Only Invaders that are destroyed scare the others. A power can also take them away or turn them into something smaller. */
type Fate = 'destroyed' | 'removed' | 'gone';

/** One land of a fight. */
export interface FightLand {
  id: string;
  /** The Invaders attacked here, against this much Defend. */
  attack: { power: number; defend: number } | null;
  blight: number;
  dahan: { left: number; lost: number };
  invaders: { left: Pieces; lost: Pieces; fate: Fate; became: string };
  /** Damage on Invaders that still stand. */
  hurt: number;
  presence: { playerId: string; name: string; lost: number }[];
}

export interface Fight extends Line {
  kind: 'fight';
  cause: 'ravage' | 'blight' | 'power' | 'fear';
  /** Who used which power. */
  playerId: string | null;
  power?: string;
  fear: number;
  lands: FightLand[];
}
export interface BlightTurned { kind: 'blight'; cardId: string; pool: number }
export interface FearTurned { kind: 'fear'; cardId: string; level: 1 | 2 | 3 }
export type Scene = Fight | BlightTurned | FearTurned;

const pieces = (land: LandState): Pieces => {
  const all: Pieces = { city: 0, town: 0, explorer: 0 };
  for (const unit of land.invaders) all[unit.type] += 1;
  return all;
};
export const total = (all: Pieces): number => all.city + all.town + all.explorer;
const dahanOn = (state: GameState): number => Object.values(state.lands).reduce((sum, land) => sum + land.dahan, 0);

/** The lands that still wait for their attack while somebody has to choose something in the middle of it. */
const stillToAttack = (state: GameState): string[] => state.pendingQueue.flatMap(p =>
  p.type === 'effect_step' && p.script === 'ravage_lands' ? String(p.data.lands).split(',') : []);

/** The lands that the Invaders have attacked between these two tables. */
function attackedLands(before: GameState, after: GameState): Set<string> {
  const begins = before.phase === 'invader_phase' && before.invaderSubPhase === 'ravage' && after.invaderSubPhase !== 'ravage';
  const due = begins ? Object.values(before.lands).filter(land => landMatchesInvaderCard(land, before.ravageCard)).map(land => land.id) : stillToAttack(before);
  const waiting = stillToAttack(after);
  return new Set(due.filter(id => !waiting.includes(id)));
}

function fightLands(before: GameState, after: GameState, ravaged: Set<string>): FightLand[] {
  const standing = new Map(Object.values(after.lands).flatMap(land => land.invaders.map(unit => [unit.id, { land: land.id, damage: unit.damage }] as const)));
  const known = new Set(Object.values(before.lands).flatMap(land => land.invaders.map(unit => unit.id)));
  const destroyed = after.stats.invadersDestroyed - before.stats.invadersDestroyed;
  const vanished = Object.values(before.lands).reduce((sum, land) => sum + land.invaders.filter(unit => !standing.has(unit.id)).length, 0);
  const fate = destroyed >= vanished ? 'destroyed' : destroyed ? 'gone' : 'removed';
  const dahanFell = dahanOn(after) < dahanOn(before);
  const lostPresence = new Map(before.players.map(player => [player.id, getPresenceCountForPlayer(before, player.id) - getPresenceCountForPlayer(after, player.id)]));
  return Object.values(after.lands).flatMap((land): FightLand[] => {
    const old = before.lands[land.id];
    if (!old) return [];
    const power = ravageAttack(before, old);
    const attacked = ravaged.has(land.id) && canRavage(old) && !old.ravageBecomesBuild && power > 0;
    // Pieces that only moved to a neighbor are not lost.
    const lost: Pieces = { city: 0, town: 0, explorer: 0 };
    let hurt = 0;
    for (const unit of old.invaders) {
      const now = standing.get(unit.id);
      if (!now) lost[unit.type] += 1;
      else if (now.land === land.id) hurt += Math.max(0, now.damage - unit.damage);
    }
    const blight = Math.max(0, land.blight - old.blight);
    const dahanLost = dahanFell ? Math.max(0, old.dahan - land.dahan) : 0;
    const happened = blight > 0 || dahanLost > 0 || total(lost) > 0 || hurt > 0;
    // A match can end in the middle of the attack: the lands after that are never reached.
    if (!happened && (!attacked || after.winner)) return [];
    return [{
      id: land.id, blight, hurt,
      attack: attacked ? { power, defend: getEffectiveDefend(before, old) } : null,
      dahan: { left: land.dahan, lost: dahanLost },
      invaders: {
        left: pieces(land), lost, fate,
        became: listPieces(pieces({ ...land, invaders: land.invaders.filter(unit => !known.has(unit.id)) }), Math.max(0, land.dahan - old.dahan)),
      },
      presence: before.players.map(player => ({
        playerId: player.id, name: player.name,
        lost: Math.min((old.presence[player.id] ?? 0) - (land.presence[player.id] ?? 0), lostPresence.get(player.id) ?? 0),
      })).filter(seat => seat.lost > 0),
    }];
  });
}

/** Who did this, with which power. */
function powerBehind(before: GameState, after: GameState): { playerId: string; name: string; text: string } | null {
  const used = (playerId: string, name: string) => {
    const player = after.players.find(seat => seat.id === playerId);
    const card = Object.values(ALL_POWERS).find(power => power.name === name);
    return player ? { playerId, name, text: card?.description ?? '' } : null;
  };
  for (const player of after.players) {
    const old = before.players.find(seat => seat.id === player.id)?.resolvedPowers ?? [];
    const id = player.resolvedPowers.find(power => !old.includes(power));
    const name = id && (ALL_POWERS[id]?.name ?? spiritInnates(player.spiritId).find(innate => innate.id === id)?.name);
    if (name) return used(player.id, name);
  }
  const p = before.pending;
  if (!p || !('playerId' in p)) return null;
  if (p.type === 'target_power') return used(p.playerId, p.powerName.replace(/^Repeat /, ''));
  // Titles start with the name of the power: "Flash Floods", "Raging Storm: 1 Damage to each Invader".
  return 'title' in p ? used(p.playerId, p.title.split(/:| \(/)[0]) : null;
}

const fearCount = (state: GameState): number =>
  (state.earnedFearCards.length + state.discardedFearCards.length) * state.fearPoolMax + state.fearPoolMax - state.fearPool;

function fightBetween(before: GameState, after: GameState): Fight | null {
  const ravaged = attackedLands(before, after);
  const lands = fightLands(before, after, ravaged);
  if (!lands.length) return null;
  const where = listNames(lands.map(land => shortLandName(land.id)));
  const fight = { kind: 'fight' as const, playerId: null, fear: Math.max(0, fearCount(after) - fearCount(before)), lands };
  if (ravaged.size) return { ...fight, cause: 'ravage', title: 'The Invaders attack', text: `In ${where}.` };
  if (before.pending?.type === 'blight_cascade') return {
    ...fight, cause: 'blight', title: `Blight spreads to ${where}`, text: `${shortLandName(before.pending.sourceLandId)} was already blighted, so its neighbor gets some too.`,
  };
  const fearCard = openFearCard(before) ?? (after.discardedFearCards.length > before.discardedFearCards.length ? after.discardedFearCards.at(-1)! : null);
  if (fearCard) return { ...fight, cause: 'fear', title: `Fear card: ${FEAR_CARDS[fearCard]?.name ?? ''}`, text: fearText(fearCard, before.terrorLevel) };
  const power = powerBehind(before, after);
  if (power) return {
    ...fight, cause: 'power', playerId: power.playerId, power: power.name, text: power.text,
    title: `${after.players.find(player => player.id === power.playerId)!.name} uses ${power.name}`,
  };
  return { ...fight, cause: lands.some(land => land.blight) ? 'blight' : 'power', title: `This happens in ${where}`, text: '' };
}

/** Everything worth a look of its own between two tables, in the order it happened. */
export function scenesBetween(before: GameState | null, after: GameState): Scene[] {
  if (!before || before === after || before.turn > after.turn || before.boards.join() !== after.boards.join()) return [];
  // Pieces that setup adds or takes away are not a fight.
  if (after.turn === 1 && after.phase === 'spirit_phase') return [];
  const cards = after.discardedFearCards.slice(before.discardedFearCards.length)
    .map((cardId): FearTurned => ({ kind: 'fear', cardId, level: before.terrorLevel }));
  const fight = fightBetween(before, after);
  const blighted = after.isBlightedIsland && !before.isBlightedIsland && after.blightCardId;
  return [
    ...cards,
    ...(fight ? [fight] : []),
    ...(blighted ? [{ kind: 'blight' as const, cardId: blighted, pool: after.blightPool }] : []),
  ];
}

// ---- Showing them one after the other ----

/** A table that this screen still has to show, after the scenes that lead to it. */
export interface Frame { id: number; state: GameState; scenes: Scene[] }
export interface Reel {
  /** The newest table. */
  last: GameState | null;
  /** The table before a fight that is still going on, one Invader at a time. */
  from: GameState | null;
  /** The table on this screen. */
  board: GameState | null;
  /** It has only just come, and the next one is waiting already: leave it in sight for a moment. */
  resting: boolean;
  waiting: Frame[];
  nextId: number;
}

export const startReel = (state: GameState | null): Reel => ({ last: state, from: state, board: state, resting: false, waiting: [], nextId: 1 });

const sameIsland = (a: GameState, b: GameState): boolean => JSON.stringify(a.lands) === JSON.stringify(b.lands);

/** A new table has arrived. As long as there is something to see before it, it waits in line. */
export function addTable(reel: Reel, state: GameState | null, withScenes: boolean): Reel {
  if (!state || !reel.last) return { ...startReel(state), nextId: reel.nextId };
  const p = state.pending;
  // Damage is dealt one Invader at a time: that is one fight, told when it is over.
  const midFight = p?.type === 'assign_damage' && p.remainingDamage < p.totalDamage;
  const scenes = withScenes && !midFight ? scenesBetween(reel.from, state) : [];
  const next = { ...reel, last: state, from: midFight ? reel.from : state };
  const tail = reel.waiting.at(-1);
  if (!scenes.length && !tail) return { ...next, board: state };
  // Only what happens on the island needs a moment of its own.
  if (!scenes.length && tail && sameIsland(tail.state, state)) return { ...next, waiting: [...reel.waiting.slice(0, -1), { ...tail, state }] };
  return { ...next, nextId: reel.nextId + 1, waiting: [...reel.waiting, { id: reel.nextId, state, scenes }] };
}

/** What was in front has been seen. */
export function goOn(reel: Reel): Reel {
  const [first, ...rest] = reel.waiting;
  if (!first) return reel;
  return first.scenes.length > 1 ? { ...reel, waiting: [{ ...first, scenes: first.scenes.slice(1) }, ...rest] }
    : { ...reel, board: first.state, waiting: rest, resting: rest.length > 0 };
}

export interface ScenePage { lands: FightLand[]; ms: number }

/** What fits on one page, and how long that takes to read. A fight in many lands may take a while. */
export function scenePages(scene: Scene, landsPerPage: number): ScenePage[] {
  const page = (words: string, lands: FightLand[] = []): ScenePage => ({ lands, ms: Math.max(3500, 1800 + 150 * words.split(/\s+/).length) });
  if (scene.kind === 'blight') return [page(`The island is blighted. ${blightText(scene.cardId)} There are new Blight. When they are gone, the island is lost.`)];
  if (scene.kind === 'fear') return [page(`Fear card. ${FEAR_CARDS[scene.cardId]?.name} ${fearText(scene.cardId, scene.level)}`)];
  return Array.from({ length: Math.ceil(scene.lands.length / landsPerPage) }, (_, i) => {
    const lands = scene.lands.slice(i * landsPerPage, (i + 1) * landsPerPage);
    return page([i ? '' : `${scene.title} ${scene.text}`, ...lands.flatMap(land => landStory(land))].join(' '), lands);
  });
}

/** A friend has used a power on this player's spirit. Whom it was for stands only in the log. */
function gift(before: GameState, after: GameState, seat: string | null): Line | null {
  const p = before.pending;
  const me = after.players.find(player => player.id === seat);
  if (!me || p?.type !== 'target_power' || p.targetDef.targetType === 'land' || p.playerId === seat || ownerOf(after)?.id === seat) return null;
  const caster = after.players.find(player => player.id === p.playerId)?.name;
  const old = new Set(before.log.map(entry => entry.id));
  return after.log.some(({ id, message }) => !old.has(id) && message.startsWith(`${caster} `) && message.includes(` on ${me.name}`))
    ? { title: `${caster} uses ${p.powerName} on you`, text: powerText(before, p) } : null;
}

/** What a phone tells in one line: news for this seat that is easy to miss. */
export function newsBetween(before: GameState | null, after: GameState, { seat, cards, phases }: {
  seat: string | null;
  /** This screen shows no scenes: say here what the cards do. */
  cards: boolean;
  phases: boolean;
}): Line[] {
  if (!before || after.winner || before.turn > after.turn || before.boards.join() !== after.boards.join()) return [];
  const news: Line[] = [];
  if (cards) for (const scene of scenesBetween(before, after)) {
    if (scene.kind === 'fear') news.push({ title: `Fear card: ${FEAR_CARDS[scene.cardId]?.name ?? ''}`, text: fearText(scene.cardId, scene.level) });
    else if (scene.kind === 'blight') news.push({ title: 'The island is blighted', text: `When the next ${scene.pool} Blight are gone, you lose. ${blightText(scene.cardId)}` });
    else for (const land of scene.lands) for (const lost of land.presence) {
      if (lost.playerId === seat) news.push({ title: `You lose ${lost.lost} Presence in ${shortLandName(land.id)}`, text: 'Blight destroys Presence.' });
    }
  }
  const help = gift(before, after, seat);
  if (help) news.push(help);
  if (after.terrorLevel > before.terrorLevel) news.push({
    title: `Terror Level ${'I'.repeat(after.terrorLevel)}`,
    text: after.scenario === 'insurrection' ? terrorGoal(after) : after.terrorLevel === 2 ? 'Now you win as soon as no Town and no City is left.' : 'Now you win as soon as no City is left.',
  });
  if (after.turn > before.turn) news.push(after.invaderDeck.length
    ? { title: `Turn ${after.turn}`, text: 'Grow, then play cards.' }
    : { title: 'The last turn', text: 'There is no Invader card left. Win before they explore again, or the island is lost.' });
  else if (phases && after.phase !== before.phase) {
    if (after.phase === 'fast_powers') news.push({ title: 'Fast powers', text: 'Use them now, before the Invaders act.' });
    if (after.phase === 'invader_phase') news.push({ title: 'The Invaders’ turn', text: 'They attack, build and explore, one step at a time.' });
    if (after.phase === 'slow_powers') news.push({ title: 'Slow powers', text: 'Use them now. Then the turn ends.' });
  }
  return news;
}

function listPieces(all: Pieces, dahan = 0): string {
  return listNames([
    all.city && count(all.city, 'City', 'Cities'), all.town && count(all.town, 'Town'), all.explorer && count(all.explorer, 'Explorer'), dahan && `${dahan} Dahan`,
  ].filter(text => typeof text === 'string'));
}

function lostInvaders({ attack, invaders: { lost, fate, became } }: FightLand): string {
  const names = listPieces(lost);
  const one = total(lost) === 1;
  if (fate === 'destroyed') {
    const fear = lost.town + 2 * lost.city;
    return `${attack ? 'The Dahan hit back: ' : ''}${names} destroyed${fear ? ` (+${fear} Fear)` : ''}.`;
  }
  if (fate === 'removed' && became) return `${names} ${one ? 'becomes' : 'become'} ${became}.`;
  return `${names} ${one ? 'leaves' : 'leave'} the island.`;
}

/** One land of a fight in plain sentences, in the order it happens. `me`: the seat of whoever reads it. */
export function landStory(land: FightLand, me: string | null = null): string[] {
  const { attack } = land;
  const through = attack ? Math.max(0, attack.power - attack.defend) : 0;
  const lost = total(land.invaders.lost);
  return [
    attack && (!attack.defend ? `They do ${attack.power} damage.` : through ? `They do ${attack.power} damage. Defend stops ${attack.defend} of it.` : `They do ${attack.power} damage. Defend stops all of it.`),
    land.blight > 0 && `${land.blight} Blight ${land.blight === 1 ? 'is' : 'are'} added.`,
    attack && !land.blight && through > 1 && 'A power keeps the Blight away.',
    ...land.presence.map(seat => `${seat.playerId === me ? 'You lose' : `${seat.name} loses`} ${seat.lost} Presence.`),
    land.dahan.lost > 0 && `${land.dahan.lost} Dahan ${land.dahan.lost === 1 ? 'falls' : 'fall'}.`,
    attack && !land.blight && !land.dahan.lost && through === 1 && 'That is too little to hurt the land.',
    lost > 0 && lostInvaders(land),
    land.hurt > 0 && `${attack && !lost ? 'The Dahan hit back: ' : ''}${land.hurt} damage on ${total(land.invaders.left) === 1 ? 'the Invader that is' : 'Invaders that are'} left.`,
  ].filter(line => typeof line === 'string');
}

/** Why the game is over, for people who play it for the first time. */
export function endStory(state: GameState): Line | null {
  if (!state.winner) return null;
  const reason = state.winLossReason ?? '';
  const won = state.winner === 'spirits';
  const title = won ? 'You saved the island' : 'The island is lost';
  const starts = (text: string) => reason.startsWith(text);
  if (starts('Blight Defeat')) {
    const last = state.log.map(entry => /^1 Blight added to ([A-D]-\d)/.exec(entry.message)?.[1]).find(Boolean);
    return { title, text: `${last ? `The last Blight fell in ${shortLandName(last)}. ` : ''}There is no more Blight on the card: the land is ruined.` };
  }
  if (starts('Spirit Defeat')) {
    const gone = state.players.find(player => getPresenceCountForPlayer(state, player.id) <= 0);
    return { title, text: `${gone?.name ?? 'A spirit'} has no Presence left on the island. When one spirit is gone, everybody loses.` };
  }
  if (starts('Time Defeat')) return { title, text: 'The Invader cards ran out before you could stop them. They have settled for good.' };
  if (starts('Fear Victory')) return { title, text: 'You turned over the last Fear card. The Invaders are so frightened that they all leave.' };
  if (starts('Terror Level I Victory')) return { title, text: 'Not a single Invader is left on the island.' };
  if (starts('Terror Level II Victory')) return { title, text: 'No Town and no City is left. At Terror Level II that is enough: the last Explorers run.' };
  if (starts('Terror Level III Victory')) return { title, text: 'No City is left. At Terror Level III that is enough: all the others run.' };
  return { title, text: plainLands(reason.replace(/^[\w ]+(Victory|Defeat)! /, '')) };
}
