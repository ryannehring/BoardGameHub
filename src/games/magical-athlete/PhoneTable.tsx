import React, { useEffect, useRef } from 'react';
import { ArrowRight } from 'lucide-react';
import { getTrackDef, plural } from './data';
import { getPlayer, getPlayerTotalPoints, getRacerCards } from './engine';
import { Hits } from './Hits';
import type { TableView } from './MagicalAthleteTable';
import { RacerChoice, RacersPanel } from './RacersPanel';
import { RaceBar, SPACE_COORDS_PCT, StadiumTrackBoard, TwistNotes } from './StadiumTrackBoard';
import { Races, Standings } from './Standings';

export type PhoneTab = 'race' | 'track' | 'players';
const TABS: readonly [PhoneTab, string][] = [['race', 'Race'], ['track', 'Track'], ['players', 'Players']];

/** The track, large enough to tap a space. It goes along with whoever moves. */
const TrackPage: React.FC<Pick<TableView, 'state' | 'meId' | 'hops' | 'onCards' | 'onSpace'>> = ({ state, meId, hops, onCards, onSpace }) => {
  const rail = useRef<HTMLDivElement>(null);
  const runner = state.turn?.activeRacerId;
  const moving = hops && (runner && runner in hops.at ? hops.at[runner] : Object.values(hops.at)[0]);
  const own = state.activeRacers.find((r) => r.ownerId === meId) ?? state.activeRacers.find((r) => r.instanceId === runner);
  const look = (space: number, behavior: ScrollBehavior) => {
    const el = rail.current;
    if (el) el.scrollTo({ left: (SPACE_COORDS_PCT[space].x / 100) * el.scrollWidth - el.clientWidth / 2, behavior });
  };
  useEffect(() => look(own?.space ?? 0, 'auto'), []);
  useEffect(() => {
    if (moving !== null && moving !== undefined) look(moving, 'smooth');
  }, [moving]);
  return (
    <>
      <div ref={rail} className="ma-rail">
        <div><StadiumTrackBoard state={state} hops={hops} onInspectSpace={onSpace} onInspectRacer={(r) => onCards(getRacerCards(state, r))} /></div>
      </div>
      <p className="ma-small">Swipe the track sideways. Tap a space or a racer to read what it does.</p>
      <RaceBar state={state} />
      <TwistNotes state={state} />
    </>
  );
};

/** The table on a phone: what you decide comes first, and the line on top says it on every page. */
export const PhoneTable: React.FC<TableView & { away?: React.ReactNode; tab: PhoneTab; onTab: (tab: PhoneTab) => void; mine: boolean; /** The track is on the TV. */ withTv: boolean }> = ({
  state, meId, hops, menu, line, away, decide, asked, hits, tip, onCards, onSpace, tab, onTab, mine, withTv,
}) => {
  const me = getPlayer(state, meId);
  const { phase } = state;
  const racing = phase === 'racing' || phase === 'pre_race';
  const showBoard = racing || phase === 'race_summary' || phase === 'game_over';
  return (
    <>
      <div className="ma-ph-top">
        <header>
          <p><strong>{phase === 'draft' ? 'Building the teams' : `Race ${state.raceNumber} of ${state.totalRaces}`}</strong><span>{phase === 'draft' ? `Round ${state.draftWave} of 2` : getTrackDef(state.trackId).name}</span></p>
          {me && phase !== 'draft' && phase !== 'game_over' && <b>{plural(getPlayerTotalPoints(me), 'point')}</b>}
          {menu}
        </header>
        {line}
        <div className="ma-tabs" role="tablist" aria-label="Pages">
          {TABS.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => onTab(id)}>{id === 'race' && phase === 'draft' ? 'Racers' : label}</button>)}
        </div>
      </div>
      {away}

      <main className="ma-ph-page" data-page={tab} key={tab}>
        {tab === 'race' && (
          <>
            {showBoard && (!withTv || (racing && hits.length > 0)) && (
              <div>
                {!withTv && (
                  <div className="ma-mini">
                    <div inert><StadiumTrackBoard state={state} hops={hops} /></div>
                    <button type="button" onClick={() => onTab('track')} aria-label="Show the track larger" />
                  </div>
                )}
                {racing && <Hits hits={hits} />}
              </div>
            )}
            <div>
              {decide}
              {tip}
              {phase === 'race_select' && !me && <Races state={state} meId={meId} />}
              {phase === 'draft' && me && me.handRacerIds.length > 0 && (
                <section className="ma-panel">
                  <h2>Your team so far</h2>
                  <ul className="ma-choices">{me.handRacerIds.map((id) => <RacerChoice key={id} id={id} on={false} onPick={null} onCards={onCards} />)}</ul>
                </section>
              )}
              {racing && <TwistNotes state={state} />}
              {racing && <RacersPanel state={state} meId={meId} skip={asked} onCards={onCards} />}
            </div>
          </>
        )}
        {tab === 'track' && <TrackPage state={state} meId={meId} hops={hops} onCards={onCards} onSpace={onSpace} />}
        {tab === 'players' && (
          <>
            <Standings state={state} meId={meId} names />
            <h2>The four races</h2>
            <Races state={state} meId={meId} />
          </>
        )}
      </main>

      {mine && tab !== 'race' && (
        <button type="button" className="ma-go ma-back" onClick={() => onTab('race')}>{phase === 'race_summary' ? 'See the result' : 'Your turn'} <ArrowRight size={22} aria-hidden="true" /></button>
      )}
    </>
  );
};
