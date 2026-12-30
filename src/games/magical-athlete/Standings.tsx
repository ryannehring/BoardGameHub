import React from 'react';
import { Check } from 'lucide-react';
import { fit, listNames } from '../../hub/words';
import { getGoldTokenAsset, getRacerStandeeUrl, getSilverTokenAsset, MA_ASSETS } from './assets';
import { getGoldPointsForRace, getRacerDef, getSilverPointsForRace, getTrackDef, plural } from './data';
import { getStandings } from './engine';
import { raceRows } from './tell';
import type { MagicalAthleteState, PlayerState, RacerId } from './types';

/** The trophies and chips of a player. */
export const Prizes: React.FC<{ player: PlayerState }> = ({ player }) => (
  <span className="ma-prizes">
    {player.trophies.map((t) => (
      <img key={`${t.race}-${t.place}`} src={t.place === 1 ? getGoldTokenAsset(t.points) : getSilverTokenAsset(t.points)} alt={`${t.place === 1 ? 'Gold' : 'Silver'}, ${plural(t.points, 'point')}`} />
    ))}
    {player.bronzePoints > 0 && <span><img src={MA_ASSETS.tokens.bronze1} alt="Bronze chips" />{player.bronzePoints > 1 && `×${player.bronzePoints}`}</span>}
  </span>
);

/** The team as small pictures: who still runs, and who has run already. */
export const Team: React.FC<{ player: PlayerState }> = ({ player }) => {
  const one = (id: RacerId, used: boolean) => (
    <img key={id} src={getRacerStandeeUrl(id)} alt={getRacerDef(id).name} title={getRacerDef(id).name} data-glide={used ? undefined : id} className={used ? 'is-used' : undefined} draggable={false} />
  );
  return <span className="ma-team">{player.handRacerIds.map((id) => one(id, false))}{player.usedRacerIds.map((id) => one(id, true))}</span>;
};

/** Who has how many points, the leader first. `gained`: what the race that is just over has brought. */
export const Standings: React.FC<{ state: MagicalAthleteState; meId: string | null; gained?: Record<string, number>; names?: boolean }> = ({
  state, meId, gained, names = false,
}) => (
  <ol className="ma-standings" aria-label="Points">
    {getStandings(state).map((p) => {
      const plus = gained?.[p.id] ?? 0;
      return (
        <li key={p.id} style={{ '--owner': p.color } as React.CSSProperties} data-me={p.id === meId || undefined}>
          <strong style={fit(p.name)}>{p.id === meId ? 'You' : p.name}</strong>
          <b>{plural(p.totalPoints, 'point')}</b>
          {plus !== 0 && <em>{plus > 0 ? '+' : '−'}{Math.abs(plus)} in this race</em>}
          <Prizes player={p} />
          {state.phase === 'race_select' && (p.selectionLocked ? <em><Check size={15} aria-hidden="true" /> Ready</em> : <em className="is-open">Choosing…</em>)}
          {!gained && <Team player={p} />}
          {names && p.handRacerIds.length > 0 && <small>Still to race: {listNames(p.handRacerIds.map((id) => getRacerDef(id).name))}</small>}
        </li>
      );
    })}
  </ol>
);

/** The four races: what they bring, and who has won them. */
export const Races: React.FC<{ state: MagicalAthleteState; meId: string | null }> = ({ state, meId }) => {
  const over = new Map(raceRows(state, meId).map((row) => [row.label, row.note]));
  return (
    <ol className="ma-races" aria-label="The races">
      {state.trackSchedule.map((id, i) => {
        const race = i + 1;
        const result = over.get(`Race ${race}`);
        return (
          <li key={race} className={race === state.raceNumber && !result ? 'is-now' : undefined}>
            <img src={MA_ASSETS.boards[id]} alt="" />
            <span>
              <strong>Race {race}: {getTrackDef(id).name}</strong>
              <span>{result ?? `${plural(getGoldPointsForRace(race), 'point')} for the 1st, ${getSilverPointsForRace(race)} for the 2nd`}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
};
