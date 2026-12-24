import React from 'react';
import { rematchText, type RematchVote } from '../../hub/PlayAgain';
import { TvTable } from '../../hub/tvRoom';
import { BOTC_ASSETS } from './assets';
import { boardOf } from './board';
import { dayEnds, dayName, nightEnds, nowFor, SCENE_NAME, stageName } from './now';
import { DayGuide, TownClues, VotesToday } from './People';
import { animalOf } from './pieces';
import { tired } from './run';
import { TeamCounts } from './Secrets';
import { isNightPhase } from './scriptCore';
import { isOpening, type Story } from './story';
import { WhoWasWho } from './StoryScenes';
import { TownBoard } from './TownBoard';
import { TownTruth } from './EndStory';
import type { BotcGameState, PublicSpeechEntry, Whisper } from './types';
import { WhispersToday } from './Whispers';

export type EndPage = 'winners' | 'truth' | 'town';

export interface TownTvProps {
  state: BotcGameState;
  story: Story;
  roomId: string;
  connected: boolean;
  menu: React.ReactNode;
  away: ReadonlySet<string>;
  speech: PublicSpeechEntry | null;
  /** The secret message that is on its way right now */
  whisper: Whisper | null;
  /** Seconds until night falls, while everybody is done talking */
  lastCall: number | null;
  /** Seconds the last voters have left, once somebody wants to go on */
  hurry: number | null;
  /** Seconds until the sun rises, once most people have read their message */
  sunrise: number | null;
  /** Said to somebody who has been thinking for a long time */
  nudge: string | null;
  page: EndPage;
  onPage: (page: EndPage) => void;
  vote: RematchVote;
  /** People who have left, for whom the computer plays the next match */
  absent: readonly string[];
  showJoin: boolean;
  onShowJoin: (open: boolean) => void;
  onInspect: (id: string) => void;
  /** Only on the screen that holds the table. Another one just watches. */
  onRematch?: () => void;
  onReopen?: () => void;
}

/** Who has talked enough today. Everybody can see it, so somebody can say “wait!”. */
const Sleepy: React.FC<{ state: BotcGameState; away: ReadonlySet<string> }> = ({ state, away }) => {
  const { yes, of } = tired(state, away);
  if (!of) return null;
  const again = yes === 0 && Boolean(state.roused?.length);
  return <p className="ct-ready"><span>{again ? 'Something has happened. Ready for the night after all?' : 'Ready for the night'}</span><b>{yes} of {of}</b><i aria-hidden="true">{state.players.filter((p) => !p.isAI && state.sleepy?.includes(p.id)).map(animalOf).join(' ')}</i></p>;
};

/** The shared screen: the town square, and everything the whole town may know. */
export const TownTv: React.FC<TownTvProps> = ({
  state, story, roomId, connected, menu, away, speech, whisper, lastCall, hurry, sunrise, nudge, page, onPage, vote, absent, showJoin, onShowJoin, onInspect, onRematch, onReopen,
}) => {
  const { shown, busy, event } = story;
  const now = nowFor(state, story, null, true);
  const over = state.phase === 'game_over' && (!busy || event?.kind === 'victory');
  const night = isNightPhase(shown) && !over;
  const ending = busy || over ? null : nightEnds(state, null, sunrise) ?? dayEnds(state, away, lastCall);
  const opening = isOpening(story);
  const title = ending?.title ?? (!hurry || busy ? now.title : `${now.title} ${hurry}`);
  const text = over && !busy ? rematchText(vote, absent) : ending?.text ?? (hurry === null ? nudge : null) ?? now.text;
  const known = shown.speeches.some((x) => !x.small);
  const side = over ? <WhoWasWho story={story} state={state} meId={null} tv />
    : <><VotesToday state={shown} meId={null} /><WhispersToday state={shown} meId={null} />{known ? <TownClues state={shown} /> : <DayGuide />}</>;
  const footer = over ? (
    <div className="ct-endbar" data-soon={busy || undefined}>
      {onRematch && <button type="button" className="ct-go" onClick={onRematch}>Play again with the same people</button>}
      {onReopen && <button type="button" className="ct-soft" onClick={onReopen}>Change who plays</button>}
      {page === 'truth' ? <button type="button" className="ct-soft" onClick={() => onPage('town')}>The town</button> : <button type="button" className="ct-soft" onClick={() => onPage('truth')}>What really happened</button>}
    </div>
  ) : (
    <div className="ct-foot"><TeamCounts state={state} usual />{!night && !busy && state.phase === 'day_discussion' && <Sleepy state={state} away={away} />}</div>
  );
  return (
    <TvTable
      gameType="blood-on-the-clocktower"
      roomId={roomId}
      connected={connected}
      kicker={over || opening ? undefined : dayName(shown.day, night)}
      phase={over ? 'The end' : opening ? 'The game begins' : busy && event ? SCENE_NAME[event.kind] : stageName(shown)}
      prompt={{ title, text }}
      menu={menu}
      side={side}
      board={(
        <div className="ct-tvboard">
          {over && page === 'truth' ? <TownTruth state={state} tv /> : <TownBoard board={boardOf(state, story, null, speech?.playerId)} meId={null} away={away} speech={busy ? null : speech} whisper={busy ? null : whisper} onInspect={onInspect} />}
        </div>
      )}
      seats={[]}
      footer={footer}
      background={BOTC_ASSETS.bgTabletop}
      accent="#f0c56a"
      showJoin={showJoin}
      onShowJoin={onShowJoin}
    />
  );
};
