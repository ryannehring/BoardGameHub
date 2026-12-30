import React from 'react';
import { Check } from 'lucide-react';
import { TvTable } from '../../hub/tvRoom';
import { MA_ASSETS } from './assets';
import { ChooseRacers, DraftOrder } from './ChooseRacers';
import { getTrackDef } from './data';
import { getActiveActors, getPlayerTotalPoints, getRacerCards, getRacerDisplayName, getRequiredSelectCount } from './engine';
import type { TableView } from './MagicalAthleteTable';
import { RaceOver } from './RaceOver';
import { RacersPanel } from './RacersPanel';
import { StadiumTrackBoard, TwistNotes } from './StadiumTrackBoard';
import { Prizes, Team } from './Standings';
import { statusOf, type Line } from './tell';

interface TvViewProps extends Pick<TableView, 'state' | 'hops' | 'menu' | 'onCards' | 'onSpace'> {
  line: Line;
  /** What has happened last. */
  news: string | undefined;
  roomId: string;
  connected: boolean;
  boardRef: React.RefObject<HTMLDivElement | null>;
  joining: boolean;
  onJoining: (open: boolean) => void;
  tutorialOpen: boolean;
  onToggleTutorial: () => void;
}

/** The shared screen: the track and every racer’s power in letters that read from the sofa. Nobody taps here. */
export const TvView: React.FC<TvViewProps> = ({ state, hops, menu, onCards, onSpace, line, news, roomId, connected, boardRef, joining, onJoining, tutorialOpen, onToggleTutorial }) => {
  const { phase } = state;
  const between = phase === 'race_summary' || phase === 'game_over';
  const choosing = phase === 'race_select';
  const acting = phase === 'game_over' || phase === 'race_summary' ? [] : getActiveActors(state);
  return (
    <TvTable
      gameType="magical-athlete" roomId={roomId} connected={connected} menu={menu} background={MA_ASSETS.playmat} accent="#fde047"
      kicker={phase === 'draft' ? `Round ${state.draftWave} of 2` : `Race ${state.raceNumber} of ${state.totalRaces}`}
      phase={phase === 'draft' ? 'Building the teams' : getTrackDef(state.trackId).name}
      prompt={{ title: line.text, text: news, color: state.players.find((p) => p.id === acting[0])?.color }}
      showJoin={joining} onShowJoin={onJoining}
      tutorialOpen={tutorialOpen} onToggleTutorial={onToggleTutorial}
      board={(
        <div className={`ma-tv-page is-${phase}`}>
          {phase === 'draft' ? (
            <div className="ma-choose">
              <DraftOrder state={state} meId={null} />
              <ChooseRacers ids={state.draftPool} marked={[]} onMark={null} go={null} rows={false} onCards={onCards} />
            </div>
          ) : between ? (
            <RaceOver state={state} meId={null} />
          ) : (
            <>
              <div ref={boardRef} className="ma-stage"><StadiumTrackBoard state={state} hops={hops} onInspectSpace={onSpace} onInspectRacer={(r) => onCards(getRacerCards(state, r))} /></div>
              {choosing ? (
                <ul className="ma-tv-picks">
                  {state.players.map((p) => (
                    <li key={p.id} style={{ '--owner': p.color } as React.CSSProperties} className={p.selectionLocked ? 'is-ready' : undefined}>
                      <span>
                        {Array.from({ length: Math.min(getRequiredSelectCount(state), p.handRacerIds.length) }, (_, i) => (
                          <img key={i} src={MA_ASSETS.cards.backRacer} alt="" />
                        ))}
                      </span>
                      <strong>{p.name}</strong>
                      {p.selectionLocked ? <em><Check size="1.1em" aria-hidden="true" /> Ready</em> : <em>Choosing…</em>}
                    </li>
                  ))}
                </ul>
              ) : (
                <>
                  <TwistNotes state={state} />
                  <RacersPanel state={state} meId={null} full onCards={onCards} />
                </>
              )}
            </>
          )}
        </div>
      )}
      seats={state.players.map((p) => {
        const racers = phase === 'racing' || phase === 'pre_race' ? state.activeRacers.filter((r) => r.ownerId === p.id) : [];
        return {
          id: p.id, name: p.name, color: p.color, badge: p.emblem, detail: p.isAi ? 'Computer' : undefined, active: acting.includes(p.id),
          status: racers.length > 0 ? racers.map((r) => `${getRacerDisplayName(state, r)}: ${statusOf(state, r)}`).join(' · ') : choosing ? (p.selectionLocked ? 'Ready' : 'Choosing…') : undefined,
          // The final count tells who has won.
          stats: phase === 'game_over' ? [] : [{ label: 'Points', value: getPlayerTotalPoints(p) }],
          extra: phase === 'game_over' ? undefined : <div className="ma-tv-team"><Prizes player={p} /><Team player={p} /></div>,
        };
      })}
    />
  );
};
