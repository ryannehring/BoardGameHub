import React, { useEffect, useState } from 'react';
import { rematchText, type RematchVote } from '../../hub/PlayAgain';
import { TvTable } from '../../hub/tvRoom';
import { FTK_ASSETS } from './assets';
import { TourCard, useChartTour } from './ChartTour';
import { CardInPlay, Claims, CrewList, LogbookCard, NextStop, RoundCard, Voyage, type Considered, type Said } from './CrewBoard';
import { getPlayer } from './engine';
import { isHush, nowFor, PHASE_NAME } from './now';
import { AtTheMast, FinalBoard, CourseReveal, RitualVeil, SCENE_NAME, StoryCaption, VotingBags } from './StoryScenes';
import type { Story } from './story';
import { whatComputersSay, type Claim } from './talk';
import { VoyageTruth } from './EndStory';
import type { FeedTheKrakenState, MapNode } from './types';
import { VoyageBoard, type Lane } from './VoyageBoard';

/** The lane that lights up while a card is being read, and the time the ship takes along it. */
export function laneOf(story: Story, ms: number): Lane | null {
  const e = story.event;
  if (e?.kind !== 'course' || story.step === 'dealt' || story.step === 'turn') return null;
  return { from: e.from, to: e.to, color: e.card.color, sailMs: story.step === 'read' ? null : ms, landed: story.step === 'arrive' };
}

/** How long the ship is under way. Matches the "sail" step. */
export const SAIL_MS = 2600;

const TURN_PAGE_MS = 11_000;

/** While a captain thinks: what the computer players claim, and what the next card would do, one after the other. */
const Ponder: React.FC<{ state: FeedTheKrakenState; claims: readonly Claim[] }> = ({ state, claims }) => {
  const [next, setNext] = useState(false);
  const talks = claims.length > 0;
  useEffect(() => {
    if (!talks) return;
    const timer = window.setInterval(() => setNext((n) => !n), TURN_PAGE_MS);
    return () => window.clearInterval(timer);
  }, [talks]);
  return talks && !next ? <Claims state={state} claims={claims} /> : <NextStop state={state} />;
};

/** The chart, with whatever everyone is looking at pinned to its corners. */
export const ChartStage: React.FC<{
  state: FeedTheKrakenState; story: Story; meId: string | null; phones: boolean; considered: Considered | null; turning: boolean; zoom?: number;
  /** Small events as a line over the chart. The scenes with a picture have their own pop-up. */
  captions: boolean; onInspect: (node: MapNode) => void;
  /** How many people have had their tap in a ritual. */
  taps: { done: number; of: number };
  /** On a desk the crew and the cards lie under the chart instead of on it. */
  below?: boolean;
}> = ({ state, story, meId, phones, considered, turning, zoom, captions, onInspect, taps, below }) => {
  const { shown, event, busy } = story;
  const live = !busy;
  const tour = useChartTour(state, live && state.phase === 'role_briefing');
  const last = shown.playedNavHistory.at(-1);
  const inPlay = live && last?.round === state.round && /^(map_|nav_mermaid|nav_telescope)/.test(state.phase);
  const corner = event?.kind === 'course' ? null
    : tour ? <TourCard key={tour.spot} stop={tour} />
    : live && state.phase === 'mutiny' ? <VotingBags state={state} meId={meId} />
    : live && ['nav_captain', 'nav_lieutenant', 'nav_navigator'].includes(state.phase) ? <LogbookCard state={state} turning={turning} />
    : inPlay ? <CardInPlay card={last!.card} />
    : state.phase === 'game_over' ? null
    : <Ponder key={shown.round} state={shown} claims={live ? whatComputersSay(state) : []} />;
  const pins = (
    <>
      {!tour && <div className="ftk-pin is-left"><RoundCard state={shown} story={event?.kind ?? null} considered={considered} meId={meId} /></div>}
      {corner && <div className="ftk-pin is-right">{corner}</div>}
    </>
  );
  const chart = (
    <VoyageBoard state={shown} isTvMode zoom={zoom} lane={laneOf(story, SAIL_MS)} tour={tour?.spot} onInspectNode={onInspect}>
      {!below && pins}
      {event?.kind === 'course' && <CourseReveal key={event.id} e={event} step={story.step} state={story.before} meId={meId} />}
      {captions && event && event.kind !== 'course' && event.kind !== 'victory' && !isHush(story, phones) && <StoryCaption story={story} state={state} meId={meId} phones={phones} />}
      {live && (state.phase === 'map_flogging_reveal' || state.phase === 'map_flogging_turn') && <AtTheMast state={state} meId={meId} />}
      {((live && phones && state.phase.startsWith('ritual_')) || isHush(story, phones)) && <RitualVeil taps={taps} />}
    </VoyageBoard>
  );
  return below ? <>{chart}<div className="ftk-under">{pins}</div></> : chart;
};

export type EndPage = 'winners' | 'truth' | 'chart';

export interface KrakenTvProps {
  state: FeedTheKrakenState;
  story: Story;
  roomId: string;
  connected: boolean;
  menu: React.ReactNode;
  considered: Considered | null;
  turning: boolean;
  said: Said;
  away: ReadonlySet<string>;
  taps: { done: number; of: number };
  /** The scene pop-ups are off, so their words go on the chart. */
  captions: boolean;
  /** Said to somebody who has been thinking for a long time. */
  nudge: string | null;
  page: EndPage;
  onPage: (page: EndPage) => void;
  vote: RematchVote;
  showJoin: boolean;
  onShowJoin: (open: boolean) => void;
  onInspect: (node: MapNode) => void;
  /** They have left: the next voyage does not wait for them. */
  absent: readonly string[];
  /** Only on the screen that holds the table. Another one just watches. */
  onRematch?: () => void;
  onReopen?: () => void;
}

/** The shared screen: the sea chart, and everything the whole crew may know. */
export const KrakenTv: React.FC<KrakenTvProps> = ({
  state, story, roomId, connected, menu, considered, turning, said, away, taps, captions, nudge, page, onPage, vote, absent, showJoin, onShowJoin, onInspect, onRematch, onReopen,
}) => {
  const now = nowFor(state, story, null, true);
  const over = state.phase === 'game_over' && (!story.busy || story.event?.kind === 'victory');
  const e = story.event;
  const actor = getPlayer(state, state.phase === 'nav_navigator' ? state.navigatorId : state.captainId);
  const text = over && !story.busy ? rematchText(vote, absent) : nudge ?? now.text;
  const buttons = (
    <>
      {onRematch && <button type="button" className="ftk-go" onClick={onRematch}>Play again with the same crew</button>}
      {onReopen && <button type="button" className="ftk-soft" onClick={onReopen}>Change who plays</button>}
      {page === 'winners' ? <button type="button" className="ftk-soft" onClick={() => onPage('truth')}>What really happened</button> : <button type="button" className="ftk-soft" onClick={() => onPage('winners')}>Who won</button>}
      <button type="button" className="ftk-soft" onClick={() => onPage('chart')}>The chart</button>
    </>
  );
  return (
    <TvTable
      gameType="feed-the-kraken"
      roomId={roomId}
      connected={connected}
      kicker={`Round ${e?.round ?? state.round}`}
      phase={over ? 'The end' : e ? SCENE_NAME[e.kind] : PHASE_NAME[state.phase]}
      prompt={{ title: now.title, text, color: actor ? '#f4d38c' : undefined }}
      menu={menu}
      side={<CrewList state={{ ...story.shown, ...(!story.busy && { phase: state.phase }) }} meId={null} live={!story.busy} away={away} said={said} open={over && page !== 'winners'} />}
      board={(
        <div className="ftk-tvboard">
          {over && page === 'winners' ? <FinalBoard story={story} state={state} meId={null}>{buttons}</FinalBoard> : over && page === 'truth' ? <VoyageTruth state={state} meId={null}>{buttons}</VoyageTruth> : (
            <ChartStage state={state} story={story} meId={null} phones considered={considered} turning={turning} captions={captions} onInspect={onInspect} taps={taps} />
          )}
          {over && page === 'chart' && <button type="button" className="ftk-go ftk-back" onClick={() => onPage('winners')}>Back to the winners</button>}
        </div>
      )}
      seats={[]}
      footer={<Voyage state={story.shown} last={8} />}
      background={FTK_ASSETS.playmat}
      accent="#f4d38c"
      showJoin={showJoin}
      onShowJoin={onShowJoin}
    />
  );
};
