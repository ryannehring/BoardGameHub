import React from 'react';
import { ChevronRight } from 'lucide-react';
import { getGoldTokenAsset, getSilverTokenAsset } from './assets';
import { getRacerDef, getTrackDef, plural } from './data';
import { getBorrowedPower, getPlayer } from './engine';
import { RacerArt } from './RacerArt';
import { OwnerTag } from './RacersPanel';
import { Standings } from './Standings';
import { raceRows } from './tell';
import type { MagicalAthleteState } from './types';

/** Between two races: who has won what, and what comes next. */
export const RaceOver: React.FC<{
  state: MagicalAthleteState;
  meId: string | null;
  /** Leave it out for whoever only watches. */
  onGoOn?: () => void;
}> = ({ state, meId, onGoOn }) => {
  const race = state.lastRaceSummary;
  if (!race) return null;
  const again = race.seasonFinale === 'next';
  const nextTrack = state.trackSchedule[state.raceNumber];
  const starter = getPlayer(state, state.nextStartPlayerId);
  const places = [
    { id: race.firstPlaceRacerId, ownerId: race.firstPlaceOwnerId, points: race.firstPoints, art: getGoldTokenAsset(race.firstPoints), place: '1st' },
    { id: race.secondPlaceRacerId, ownerId: race.secondPlaceOwnerId, points: race.secondPoints, art: getSilverTokenAsset(race.secondPoints), place: '2nd' },
  ];
  return (
    <section className="ma-panel ma-over">
      <h2>{again ? 'Not over yet: the Season Finale!' : `Race ${race.raceNumber} is over`}</h2>
      {(again || !race.firstPlaceRacerId || !race.secondPlaceRacerId) && <p>{race.note}</p>}
      {!again && (
        <ul className="ma-places">
          {places.map(({ id, ownerId, points, art, place }) => {
            const finisher = id && ownerId ? state.activeRacers.find((r) => r.finishedPlace === (place === '1st' ? 1 : 2) && r.racerId === id && r.ownerId === ownerId) : undefined;
            return id && ownerId && (
              <li key={place}>
                <img src={art} alt="" />
                <RacerArt racerId={id} borrowed={finisher ? getBorrowedPower(state, finisher) : null} size="3.4em" width="2.2em" />
                <span><strong>{place}: {getRacerDef(id).name}</strong><OwnerTag state={state} ownerId={ownerId} meId={meId} /></span>
                <b>+{plural(points, 'point')}</b>
              </li>
            );
          })}
        </ul>
      )}
      {state.phase === 'game_over'
        ? <p>That was the last race. Now all points are counted.</p>
        : <Standings state={state} meId={meId} gained={again ? race.bronzeDeltaByPlayer : raceRows(state, meId).at(-1)?.points} />}
      {!again && nextTrack && (
        <p>Next track: {getTrackDef(nextTrack).name}.{starter && ` ${starter.id === meId ? 'You go' : `${starter.name} goes`} first.`}</p>
      )}
      {onGoOn && (
        <button type="button" className="ma-go" onClick={onGoOn}>
          {again ? 'Start the Season Finale' : `On to race ${race.raceNumber + 1}`} <ChevronRight size={22} aria-hidden="true" />
        </button>
      )}
    </section>
  );
};
