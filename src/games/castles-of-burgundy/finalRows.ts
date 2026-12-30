import type { CountRow } from '../../hub/finalCount';
import { count, getPlayer } from './cobEngine';
import { COIN_IMAGE_URL, GOODS_IMAGE_URLS, SHIELD_IMAGE_URLS, getHexTileImageUrl } from './assets';
import type { CobGameState, FinalScoreBreakdown, HexTile, PointKind } from './types';

const picture = (tile: Omit<HexTile, 'id'>) => getHexTileImageUrl({ id: '', ...tile }) ?? undefined;

/** The final score in the order in which it is told. For each player the rows add up to the engine's total. */
export function finalRows(state: CobGameState): CountRow[] {
  const scores = state.finalScores ?? [];
  const row = (label: string, note: string, image: string | undefined, points: (s: FinalScoreBreakdown) => number): CountRow => ({
    label, note, image, points: Object.fromEntries(scores.map((s) => [s.playerId, points(s)])),
  });
  const from = (kind: PointKind) => (s: FinalScoreBreakdown) => getPlayer(state, s.playerId).pointsFrom?.[kind] ?? 0;
  const kinds: PointKind[] = ['animals', 'goods', 'watchtowers', 'areas', 'colors'];
  // Matches from before the reasons were kept only know the sum.
  const unknown = (s: FinalScoreBreakdown) => s.inGameVp - kinds.reduce((sum, kind) => sum + from(kind)(s), 0);
  return [
    row('Points during the game', 'Everything until now', undefined, unknown),
    row('Animals', '1 point for each animal, again and again in the same pasture', picture({ category: 'animal', animalType: 'sheep', animalCount: 3 }), from('animals')),
    row('Goods sold', `${state.players.length} points for each piece`, GOODS_IMAGE_URLS[4], from('goods')),
    row('Watchtowers', '4 points each', picture({ category: 'building', buildingType: 'watchtower' }), from('watchtowers')),
    row('Full areas', 'The bigger and the earlier, the better', picture({ category: 'castle' }), from('areas')),
    row('Full colors', 'First or second to fill all spaces of a color', undefined, from('colors')),
    row('Left over', '1 point for each silver, each piece of goods and every 2 workers', COIN_IMAGE_URL, (s) => s.silverVp + s.workerVp + s.unsoldGoodsVp),
    row('Shields', 'For each shield still in the estate', SHIELD_IMAGE_URLS[1], (s) => s.shieldVp ?? 0),
    row('Yellow tiles', 'The ones that count at the end', picture({ category: 'knowledge', knowledgeId: 24 }), (s) => s.knowledgeVp),
  ];
}

/** Why the winner is ahead of somebody with just as many points. */
export function tieReason(state: CobGameState): string | undefined {
  const [first, second] = state.finalScores ?? [];
  if (!first || !second || first.totalVp !== second.totalVp) return undefined;
  if (first.emptyEstateHexes !== second.emptyEstateHexes) {
    return `${second.name} has just as many, but only ${count(second.emptyEstateHexes, 'empty space')} instead of ${first.emptyEstateHexes}`;
  }
  return `${second.name} has just as many points and empty spaces, but was earlier in the turn order`;
}
