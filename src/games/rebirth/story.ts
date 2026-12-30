import { listNames, personOf, youFirst } from '../../hub/words';
import { applyAction, isMove, legalHexesForTile } from './engine';
import { mapById } from './maps';
import {
  evaluateIrelandMission, evaluateScotlandMission, irelandMissionById, irelandProgress, isSettlementTile, missionStanding, scotlandMissionById, tileInfluence, tileLabel,
} from './missions';
import type { HexDef, LogEntry, MoveRecord, RebirthState, TileKind, TowerBonusId } from './types';

/* What happens at the table, told to somebody who has never played. `me` is their seat, or null. */

export const pointsText = (n: number): string => `${n} point${n === 1 ? '' : 's'}`;

export const housesText = (n: number): string => `${n} house${n === 1 ? '' : 's'}`;

/** "an Energy tile", "2 houses" */
const aTile = (kind: TileKind): string => (isSettlementTile(kind) ? housesText(tileInfluence(kind)) : `${kind === 'energy' ? 'an' : 'a'} ${tileLabel(kind)}`);

const who = (game: RebirthState, seat: number, me: number | null) => personOf(game.players[seat]?.name ?? '', seat === me);

const hexOf = (game: RebirthState, id: string) => mapById(game.mapId).hexes.find((h) => h.id === id);

/** They have names only so that the code can tell them apart. The board shows none. */
export const isRoundTower = (name: string): boolean => name.startsWith('Round Tower');
export const placeName = (name: string): string => (isRoundTower(name) ? 'a round tower' : name === 'Hill of Tara' ? 'the Hill of Tara' : name);

export const settlementOf = (game: RebirthState, move: MoveRecord) =>
  move.settlement && mapById(game.mapId).settlements.find((s) => s.id === move.settlement!.id);

/** What the player got at once for the tile itself: farms, a small settlement, a port. */
function ownPoints(game: RebirthState, move: MoveRecord): number {
  const small = settlementOf(game, move)?.size === 'small' ? move.settlement!.shares[0]!.points : 0;
  return (move.farm ?? 0) + small + (move.port ? 1 : 0);
}

const portWord = (game: RebirthState): string => (game.mapId === 'ireland' ? 'offshore farm' : 'port');

function towerDeed(bonus: TowerBonusId | undefined, tower: NonNullable<MoveRecord['towers']>[number]): string | null {
  switch (bonus) {
    case 'pts3':
      return 'got 3 points at a round tower';
    case 'draw3':
      return 'may choose from three tiles next turn';
    case 'private-mission':
      return 'drew a secret mission at a round tower';
    case 'extra-tile':
      return tower.idle ? null : 'may place a second tile';
    case 'set13':
      return tower.points ? 'reached the last of the three 13-point towers' : `reached ${tower.count} of the 3 towers that pay 13 points`;
    case 'double':
      return (tower.count ?? 2) < 2 ? 'reached 1 of the 2 towers with ×2' : 'reached both ×2 towers';
    default:
      return null;
  }
}

/** One tile in one or two sentences: "Max placed a Food tile, got 3 points and took Blair Castle from you." */
export function tellMove(game: RebirthState, move: MoveRecord, me: number | null): string {
  const name = (id: string) => placeName(hexOf(game, id)?.name ?? '');
  const settlement = settlementOf(game, move);
  const told = [...(move.castles ?? []), ...(move.towers ?? [])].map((x) => x.hexId).concat(move.cathedrals ?? []);
  const near = (mapById(game.mapId).neighbors[move.hexId] ?? []).find((id) => hexOf(game, id)?.name && !told.includes(id));
  const did = [`placed ${aTile(move.kind)}${near ? ` next to ${name(near)}` : ''}`];

  const own = ownPoints(game, move);
  if (own) {
    const reason = move.port ? (own > 1 ? ` (1 for the ${portWord(game)})` : ` for the ${portWord(game)}`) : settlement?.size === 'small' ? ' for a small settlement' : '';
    did.push(`got ${pointsText(own)}${reason}`);
  }
  for (const castle of move.castles ?? []) {
    did.push(castle.from === null ? `claimed ${name(castle.hexId)}` : `took ${name(castle.hexId)} from ${who(game, castle.from, me).low}`);
  }
  if (move.cathedrals) {
    did.push(`drew ${move.cathedrals.length > 1 ? `${move.cathedrals.length} secret missions` : 'a secret mission'} at ${listNames(move.cathedrals.map(name))}`);
  }
  for (const m of move.missions ?? []) {
    did.push(`completed “${irelandMissionById(m.id).title}” ${m.first ? 'first ' : ''}for ${pointsText(m.points)}${m.doubled ? ', doubled' : ''}`);
  }
  for (const tower of move.towers ?? []) {
    const deed = towerDeed(game.towerBonuses[tower.hexId], tower);
    if (deed) did.push(tower.points && tower.points > 3 ? `${deed}: ${pointsText(tower.points)}` : deed);
  }
  if (move.doubled) did.push(`put the ×2 marker on “${irelandMissionById(move.doubled).title}”`);

  const shares = settlement && settlement.size !== 'small' ? move.settlement!.shares : [];
  const paid = shares.map((s, i) => `${s.points === 0 ? 'nothing' : i === 0 ? pointsText(s.points) : s.points} for ${who(game, s.seat, me).low}`);
  if (paid.length) did.push(`filled a settlement: ${paid.length === 1 ? `all ${paid[0]}` : listNames(paid)}`);
  return `${who(game, move.seat, me).name} ${listNames(did)}.`;
}

/** Matches from before the log kept whole moves tell which set-aside tile somebody drew. */
export const publicLogLine = (line: string): string =>
  line.replace(/Drew .+ from Clan Board\./, 'They draw a set-aside tile.');

export const tellEntry = (game: RebirthState, entry: LogEntry, me: number | null): string =>
  isMove(entry) ? tellMove(game, entry, me) : publicLogLine(entry);

/**
 * Everything the others did since this player's last tile, newest first. Before anybody moved: what that tile brought.
 * `you`: null on a device for several people, where "you" could be anybody.
 */
export function newsFor(game: RebirthState, seat: number | null, you = seat): string[] {
  const moves = game.log.filter(isMove);
  const mine = seat === null ? 1 : moves.findIndex((m) => m.seat === seat);
  return moves.slice(0, mine < 0 ? moves.length : Math.max(1, mine)).map((m) => tellMove(game, m, you));
}

/* ==================== THE POP-UP ABOUT A TILE ==================== */

export type SceneKind = 'castle-taken' | 'settlement' | 'mission' | 'castle' | 'cathedral' | 'tower';

/** What the pop-up is about. Most tiles have none. */
export function sceneKind(game: RebirthState, move: MoveRecord): SceneKind | null {
  if (move.castles?.some((c) => c.from !== null)) return 'castle-taken';
  const settlement = settlementOf(game, move);
  if (settlement && settlement.size !== 'small') return 'settlement';
  if (move.missions) return 'mission';
  if (move.castles) return 'castle';
  if (move.cathedrals) return 'cathedral';
  return move.towers ? 'tower' : null;
}

/** How many secret missions a tile brought. */
export const missionsDrawn = (game: RebirthState, move: MoveRecord): number =>
  (move.cathedrals?.length ?? 0) + (move.towers ?? []).filter((t) => game.towerBonuses[t.hexId] === 'private-mission').length;

/** The headline. Everything the tile brought stands below it, as in the log. */
export function sceneTitle(game: RebirthState, move: MoveRecord, kind: SceneKind, me: number | null): { kicker: string; title: string } {
  const person = who(game, move.seat, me);
  const s = (verb: string) => `${person.name} ${verb}${person.s}`;
  const at = (id: string) => placeName(hexOf(game, id)?.name ?? '');
  switch (kind) {
    case 'castle-taken': {
      const { hexId, from } = move.castles!.find((c) => c.from !== null)!;
      return { kicker: 'A castle changes hands', title: `${s('take')} ${at(hexId)} from ${who(game, from!, me).low}` };
    }
    case 'settlement': {
      const [first, second] = move.settlement!.shares;
      const winner = who(game, first!.seat, me);
      return { kicker: 'A settlement is full', title: second ? `${winner.name} ${winner.has} the most houses there` : `Only ${winner.low} ${winner.has} houses there` };
    }
    case 'mission':
      return { kicker: 'Public mission', title: `${s('complete')} “${irelandMissionById(move.missions![0]!.id).title}”` };
    case 'castle':
      return { kicker: 'A new holder', title: `${s('claim')} ${listNames(move.castles!.map((c) => at(c.hexId)))}` };
    case 'cathedral':
      return { kicker: listNames(move.cathedrals!.map(at)), title: `${s('draw')} ${move.cathedrals!.length > 1 ? `${move.cathedrals!.length} secret missions` : 'a secret mission'}` };
    default:
      return { kicker: 'Round tower', title: `${person.name} reach${person.me ? '' : 'es'} a round tower` };
  }
}

/* ==================== BEFORE A TILE IS PLACED ==================== */

export interface Preview { points: number; /** Why, and what else it brings: short, so that a phone shows all of it. */ lines: string[] }

/** What placing here does right now. Never names a card the player has not drawn. */
export function previewPlacement(game: RebirthState, hexId: string, handIndex: number): Preview | null {
  const seat = game.activePlayer;
  let next: RebirthState;
  try {
    next = applyAction(game, { type: 'place-tile', hexId, handIndex });
  } catch {
    return null;
  }
  const move = next.log.find(isMove)!;
  const map = mapById(game.mapId);
  const name = (id: string) => hexOf(game, id)?.name ?? '';
  const points = next.players[seat]!.score - game.players[seat]!.score;
  const lines: string[] = [];

  if (move.farm) lines.push(move.farm > 1 ? `${move.farm} connected ${tileLabel(move.kind)}s, 1 point each` : `${move.kind === 'food' ? 'A' : 'An'} ${tileLabel(move.kind)} on its own: 1 point`);
  const settlement = map.settlements.find((s) => s.hexIds.includes(hexId));
  if (move.settlement) {
    const { shares } = move.settlement;
    if (settlement!.size === 'small') lines.push('A single house space pays at once');
    else if (shares.length === 1) lines.push(`Fills the settlement, all ${pointsText(shares[0]!.points)} for you`);
    else lines.push(`Fills the settlement: ${listNames(shares.map((s) => `${s.points} for ${s.seat === seat ? 'you' : game.players[s.seat]!.name}`))}`);
  }
  if (move.port) lines.push(`${game.mapId === 'ireland' ? 'Offshore farm' : 'Port'}: 1 extra point`);
  for (const castle of move.castles ?? []) {
    lines.push(castle.from === null ? `${name(castle.hexId)} is yours: 5 at the end` : `Takes ${name(castle.hexId)} from ${game.players[castle.from]!.name}: 5 at the end`);
  }
  for (const id of move.cathedrals ?? []) lines.push(`Secret mission from ${name(id)}`);
  for (const m of move.missions ?? []) lines.push(`Completes “${irelandMissionById(m.id).title}”: ${pointsText(m.points)}`);
  for (const tower of move.towers ?? []) lines.push(towerLine(game.towerBonuses[tower.hexId], tower));
  if (settlement && !move.settlement) {
    const { hexIds } = settlement;
    lines.push(`Settlement: ${hexIds.filter((id) => next.board[id]).length} of ${hexIds.length} full, no points yet`);
  }
  for (const id of map.neighbors[hexId] ?? []) {
    const holder = next.castleOwners[id];
    if (holder === undefined || holder === seat) continue;
    const [theirs, yours] = [holder, seat].map((s) => map.neighbors[id]!.filter((n) => next.board[n]?.owner === s).length);
    lines.push(`${game.players[holder]!.name} keeps ${name(id)}: ${theirs === yours ? `${theirs} each` : `${theirs} to your ${yours}`}`);
  }
  return { points, lines };
}

function towerLine(bonus: TowerBonusId | undefined, tower: NonNullable<MoveRecord['towers']>[number]): string {
  switch (bonus) {
    case 'pts3':
      return 'Round tower: 3 points';
    case 'draw3':
      return 'Tower: choose from 3 tiles next turn';
    case 'private-mission':
      return 'Round tower: a secret mission';
    case 'set13':
      return `13-point tower: ${tower.count} of 3${tower.points ? ', 13 points' : ''}`;
    case 'double':
      return `×2 tower: ${Math.min(2, tower.count ?? 1)} of 2${tower.count === 2 ? ', double a mission' : ''}`;
    default:
      return tower.idle ? 'Tower: only one second tile in a turn' : 'Round tower: a second tile right away';
  }
}

/** What a tile is good for. */
export function tileHint(kind: TileKind): string {
  if (kind === 'food' || kind === 'energy') return `It scores 1 point for each of your ${tileLabel(kind)}s it is connected to, itself included.`;
  const houses = tileInfluence(kind);
  return `The most houses win a settlement as soon as it is full. A single house space pays ${pointsText(houses)} at once.`;
}

/** Somebody has tapped a space where the tile may not go. */
export function wrongSpace(hex: HexDef, kind: TileKind): string {
  const why = hex.terrain === 'settlement' ? 'Only tiles with houses go on a space with a house.'
    : isSettlementTile(kind) ? 'Tiles with houses only go on spaces with a house.'
    : hex.terrain === 'food' ? 'That space has a leaf: it takes Food tiles.'
    : 'That space has a lightning bolt: it takes Energy tiles.';
  return `${why} Tap a glowing one.`;
}

/* ==================== THE LINE THAT IS ALWAYS THERE ==================== */

const hasPlace = (game: RebirthState, seat: number): boolean =>
  game.players[seat]!.hand.some((kind) => legalHexesForTile(game, kind).length > 0);

/** Every player has at most one tile left: the last round. */
export const isLastRound = (game: RebirthState): boolean =>
  game.phase !== 'game-over' && game.players.every((p) => p.hand.length + p.supply.length <= 1);

/** Whose turn it is, and what this player does now. Short, for the tile and what it does stand below. `picked`: a space is chosen. */
export function nowLine(game: RebirthState, me: number | null, { canAct, picked = false }: { canAct: boolean; picked?: boolean }): string {
  if (game.phase === 'game-over') return 'All tiles are placed. Now the points are counted.';
  const active = game.players[game.activePlayer]!;
  if (canAct) {
    if (game.phase === 'pick-double-mission') return 'You reached both ×2 towers. Choose one public mission that will pay you double.';
    if (picked) return 'Tap Place, or try another space.';
    if (game.phase === 'place-bonus-tile') return 'The tower gives you a second tile. Place this one as well.';
    if (active.hand.length > 1) return `Your turn: place one of your ${active.hand.length === 3 ? 'three' : 'two'} tiles.`;
    if (active.supply.length === 0) return 'Your last tile! After it, castles and secret missions are counted.';
    return 'Your turn: tap a glowing space.';
  }
  const name = active.ai ? `${active.name} (computer)` : active.name;
  const doing =
    game.phase === 'pick-double-mission' ? 'is choosing a mission that will pay double'
    : game.phase === 'place-bonus-tile' ? 'is placing a second tile'
    : active.hand.length > 1 ? `is choosing one of ${active.hand.length} tiles`
    : 'is placing a tile';
  const mine = me === null ? null : game.players[me];
  const mineNext = !mine ? ''
    : mine.hand.length === 0 ? ' You have placed all your tiles.'
    : !hasPlace(game, me!) ? ' No space is left for your tile, so you sit out the rest.' : '';
  return `${name} ${doing}.${mineNext}`;
}

/* ==================== THE END ==================== */

/** For the line above the table, once the count has named the winner. */
export function wonLine(game: RebirthState, me: number | null): string {
  const names = youFirst(game.winners.map((s) => who(game, s, me).name));
  const best = game.finalScores.find((s) => s.seat === game.winners[0])!.total;
  return `${listNames(names)} ${names.length > 1 || names[0] === 'You' ? 'win' : 'wins'} with ${pointsText(best)}.`;
}

/** What decided the match when several have the most points. Null without such a tie. */
export function tieReason(game: RebirthState, me: number | null): string | undefined {
  const best = Math.max(...game.finalScores.map((s) => s.total));
  const tied = game.finalScores.filter((s) => s.total === best).map((s) => s.seat);
  if (tied.length < 2) return undefined;
  const names = listNames(youFirst(tied.map((s) => who(game, s, me).name)));
  const map = mapById(game.mapId);
  const [first, second] = ([1, 2] as const).map((rank) => map.hexes.find((h) => h.tiebreaker === rank)!);
  const holder = game.castleOwners[first!.id];
  if (holder !== undefined && tied.includes(holder)) return `${names} are tied, and ${first!.name} decides`;
  const decides = game.mapId === 'ireland'
    ? map.neighbors[second!.id]!.some((id) => (game.board[id]?.owner ?? -1) >= 0) && 'whoever has the most tiles at the Hill of Tara wins'
    : game.castleOwners[second!.id] !== undefined && `whoever holds ${second!.name} wins`;
  if (!decides) return `${names} are tied, and nothing decides between them`;
  const fewer = game.winners.some((s) => !tied.includes(s)) ? ', even with fewer points' : '';
  return `${names} are tied, and none of them holds ${first!.name}. Then ${decides}${fewer}`;
}

export interface MissionStatus { title: string; description: string; points: number; met: boolean; /** How far everybody is: "You 2, Max 3". */ progress: string }

/** A secret mission, for the eyes of its owner. */
export function missionStatus(game: RebirthState, seat: number, id: string, you: number | null = seat): MissionStatus {
  if (game.mapId === 'ireland') {
    const { title, description, firstPoints } = irelandMissionById(id);
    const { have, need } = irelandProgress(game, seat, id);
    return { title, description, points: firstPoints, met: evaluateIrelandMission(game, seat, id), progress: `${Math.min(have, need)} of ${need} so far` };
  }
  const { title, description, points } = scotlandMissionById(id);
  const standing = missionStanding(game, id);
  return {
    title, description, points,
    met: evaluateScotlandMission(game, seat, id),
    progress: standing ? standing.map((n, s) => ({ s, text: `${who(game, s, you).name} ${n}` })).sort((a, b) => Number(b.s === seat) - Number(a.s === seat)).map((x) => x.text).join(', ') : '',
  };
}
