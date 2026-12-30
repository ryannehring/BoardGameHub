import React from 'react';
import { FinalCount, type CountRow } from '../../hub/finalCount';
import { CLAN_META, IRELAND_MISSION_BACK, SCOTLAND_MISSION_BACK, tileArt } from './assets';
import { REBIRTH_DELUXE_ASSETS } from './rebirthCutoutAssets';
import { tieReason } from './story';
import type { FinalScoreBreakdown, RebirthState } from './types';

/** The points of the end, one kind after the other. */
export const RebirthFinal: React.FC<{ game: RebirthState; matchId: string; you: number | null; tv: boolean; next: React.ReactNode }> = ({ game, matchId, you, tv, next }) => {
  const row = (label: string, of: (s: FinalScoreBreakdown) => number, note?: string, image?: string): CountRow => ({
    label, note, image, points: Object.fromEntries(game.finalScores.map((s) => [String(s.seat), of(s)])),
  });
  const best = Math.max(...game.finalScores.map((s) => s.total));
  // The second tie-break may go to somebody with fewer points. "You came first" would be wrong for the others then.
  const surprise = game.winners.some((s) => game.finalScores.find((x) => x.seat === s)!.total < best);
  return (
    <FinalCount
      match={matchId} theme="forest" tv={tv} next={next} meId={you === null || surprise ? null : String(you)} reason={tieReason(game, surprise ? null : you)}
      players={game.players.map((p) => ({ id: String(p.id), name: p.name, color: CLAN_META[p.clan].color, image: tileArt(p.clan, 'back') }))}
      winners={game.winners.map(String)}
      rows={[
        row('Points during the game', (s) => s.duringGame),
        row('Unfinished settlements', (s) => s.incompleteSettlements, 'Every tile there pays its houses now', tileArt('beige', 's2')),
        row('Castles', (s) => s.castles, '5 points for each', REBIRTH_DELUXE_ASSETS.castles.orange),
        row('Secret missions', (s) => s.missions, 'Who has done what was on their cards?', game.mapId === 'ireland' ? IRELAND_MISSION_BACK : SCOTLAND_MISSION_BACK),
      ]}
    />
  );
};
