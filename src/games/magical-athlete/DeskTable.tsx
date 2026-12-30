import React from 'react';
import { ScrollText } from 'lucide-react';
import { getTrackDef } from './data';
import { getRacer, getRacerCards } from './engine';
import { Hits } from './Hits';
import type { TableView } from './MagicalAthleteTable';
import { OnTheMove } from './Question';
import { RacersPanel } from './RacersPanel';
import { RaceBar, StadiumTrackBoard, TwistNotes } from './StadiumTrackBoard';
import { Standings } from './Standings';

/** The table on a laptop or a tablet: the track, and below it what you decide and what every racer can do. */
export const DeskTable: React.FC<TableView & { away?: React.ReactNode; boardRef: React.RefObject<HTMLDivElement | null>; onLog: () => void }> = ({
  state, meId, hops, menu, line, away, decide, asked, hits, tip, onCards, onSpace, boardRef, onLog,
}) => {
  const { phase } = state;
  const choosing = phase === 'draft' || (phase === 'race_select' && decide);
  const between = phase === 'race_summary' || phase === 'game_over';
  const running = !decide && getRacer(state, state.turn?.activeRacerId);
  return (
    <>
      <header className="ma-top">
        <strong>Magical Athlete</strong>
        <span className="ma-pill">{phase === 'draft' ? `Building the teams, round ${state.draftWave} of 2` : `Race ${state.raceNumber} of ${state.totalRaces}: ${getTrackDef(state.trackId).name}`}</span>
        {phase !== 'draft' && !between && <RaceBar state={state} />}
        <button type="button" className="ma-btn" onClick={onLog}><ScrollText size={17} aria-hidden="true" /> What happened</button>
        {menu}
      </header>
      {line}
      {away}
      <main className={`ma-page${choosing ? ' is-choosing' : ''}`}>
        {!between && <Standings state={state} meId={meId} />}
        {choosing ? (
          <>
            <Hits hits={hits} />
            {decide}
          </>
        ) : (
          <>
            <div ref={boardRef} className="ma-stage">
              <StadiumTrackBoard state={state} hops={hops} onInspectSpace={onSpace} onInspectRacer={(r) => onCards(getRacerCards(state, r))} />
            </div>
            {between ? decide : (
              <div className="ma-below">
                <div>
                  {decide}
                  {tip}
                  {running && <section className="ma-panel ma-question"><OnTheMove state={state} racer={running} meId={meId} onCards={onCards} /></section>}
                </div>
                <div>
                  <Hits hits={hits} />
                  <TwistNotes state={state} />
                  <RacersPanel state={state} meId={meId} skip={asked ?? (running ? running.instanceId : null)} onCards={onCards} />
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </>
  );
};
