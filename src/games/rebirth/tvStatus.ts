import { mapById } from './maps';
import { tileLabel } from './missions';
import type { PlayerState, RebirthState } from './types';

/** What the table is waiting for. Public facts only: the tile in hand stays on its owner's phone. */
export function tvPrompt(game: RebirthState): { title: string; text: string; player: PlayerState | null } {
  if (game.phase === 'game-over') {
    const names = game.winners.map((seat) => game.players[seat]!.name);
    return { title: `${names.join(' and ')} ${names.length === 1 ? 'wins' : 'win'}`, text: 'All tiles are placed.', player: null };
  }
  const player = game.players[game.activePlayer]!;
  const where = player.ai ? 'The computer is choosing.' : 'Choosing a space on their phone.';
  if (game.phase === 'pick-double-mission') {
    return { title: `${player.name} is doubling a mission`, text: 'Choosing one public mission to pay double.', player };
  }
  if (game.phase === 'place-bonus-tile') {
    return { title: `${player.name} places a second tile`, text: where, player };
  }
  if (player.hand.length > 1) {
    return { title: `${player.name} is placing a tile`, text: `Picking 1 of ${player.hand.length} tiles.`, player };
  }
  return { title: `${player.name} is placing a tile`, text: where, player };
}

/** One short line under each player on the TV. */
export function seatStatus(game: RebirthState, player: PlayerState): string {
  if (game.phase === 'game-over') return game.winners.includes(player.id) ? 'Winner' : 'Done';
  if (player.id !== game.activePlayer) return 'Waiting';
  if (game.phase === 'pick-double-mission') return 'Doubling a mission';
  return game.phase === 'place-bonus-tile' ? 'Placing a second tile' : 'Placing a tile';
}

/** The newest tile on the map and what it touches. */
export function lastMove(game: RebirthState) {
  const tile = game.lastPlacedHex ? game.board[game.lastPlacedHex] : undefined;
  if (!tile || tile.kind === 'blocked') return null;
  const map = mapById(game.mapId);
  const near = (map.neighbors[game.lastPlacedHex!] ?? [])
    .map((id) => map.hexes.find((hex) => hex.id === id)?.name)
    .filter((name): name is string => Boolean(name));
  const settlement = map.settlements.find((s) => s.hexIds.includes(game.lastPlacedHex!));
  return {
    player: game.players[tile.owner]!,
    kind: tile.kind,
    title: tileLabel(tile.kind),
    text: near.length > 0 ? `Next to ${near.join(' and ')}` : settlement ? `In a ${settlement.size} settlement` : 'In open country',
  };
}

/** The log names a bonus tile before it is placed; the TV only says that one was drawn. */
export const publicLogLine = (line: string) =>
  line.replace(/Drew .+ from Clan Board\./, 'They draw a tile from their Clan Board.');
