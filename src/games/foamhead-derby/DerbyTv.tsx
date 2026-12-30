import React from 'react';
import { rematchText, type RematchVote } from '../../hub/PlayAgain';
import { TvTable, type TvSeatInfo } from '../../hub/tvRoom';
import { DERBY_ART } from './assets';
import { GAME_ID, PARTY_POTS, SIDE_BETS } from './data';
import { getPlayer, isFinal, needsDoublePick, waitingFor } from './engine';
import { OddsBoard } from './OddsBoard';
import { ChampionBoard, PayoutShow } from './PayoutShow';
import { PlayerDot, SideBetCard, StackPic, initials } from './pieces';
import { cashText, nowFor, type Crowning, type PayoutView } from './payout';
import type { Cheer } from './cheers';
import type { LineupBeat, OpeningBeat, RaceView } from './playback';
import { RaceStage } from './RaceStage';
import { PublicDeckDisplay, SlipStand } from './SlipStand';
import type { DerbyPhase, DerbyState, MascotId } from './types';

export const EnvelopeBoard: React.FC<{ state: DerbyState; meId?: string | null }> = ({ state, meId }) => (
  <div className="fd-envelopes" data-many={state.players.length > 5 || undefined}>
    <h2>Sneak your secret card!</h2>
    <p>
      Each player adds {state.players.length === 2 ? '2 secret cards' : '1 secret card'} into the 18-card racing deck.
    </p>
    <ul>
      {state.players.map((p, i) => (
        <li
          key={p.id}
          data-sealed={p.sneaked !== null || undefined}
          style={{ '--tilt': `${((i * 37) % 11) - 5}deg` } as React.CSSProperties}
        >
          <img src={DERBY_ART.envelope} alt="" />
          <strong><PlayerDot player={p} /> {p.id === meId ? 'You' : p.name}</strong>
          <span>{p.sneaked !== null ? 'In deck!' : 'Choosing…'}</span>
        </li>
      ))}
    </ul>
  </div>
);

const PHASE_NAME: Record<DerbyPhase, string> = {
  betting: 'Place your bets',
  doubling: 'Double 1 ticket',
  fixing: 'Sneak a card',
  racing: 'The race',
  payout: 'Payday',
  game_over: 'Life outcomes',
};

export interface DerbyTvProps {
  state: DerbyState;
  view: RaceView;
  payout: PayoutView | null;
  lineup: LineupBeat | null;
  opening: OpeningBeat | null;
  closing: boolean;
  crowning: Crowning;
  roomId: string;
  connected: boolean;
  menu: React.ReactNode;
  holder: string | null;
  cheers: readonly Cheer[];
  cheered: Partial<Record<MascotId, number>>;
  drums: number;
  away: ReadonlySet<string>;
  showJoin: boolean;
  onShowJoin: (open: boolean) => void;
  tutorialOpen: boolean;
  onToggleTutorial: () => void;
  onInspect: (id: MascotId) => void;
  onSkipPayout: () => void;
  onNextRace?: () => void;
  gone: string | null;
  vote: RematchVote;
  absent: readonly string[];
  onRematch?: () => void;
  onReopen?: () => void;
}

const PICKS_NAMED = 8;

export const DerbyTv: React.FC<DerbyTvProps> = ({
  state,
  view,
  payout,
  lineup,
  opening,
  closing,
  crowning,
  roomId,
  connected,
  menu,
  holder,
  cheers,
  cheered,
  drums,
  away,
  showJoin,
  onShowJoin,
  tutorialOpen,
  onToggleTutorial,
  onInspect,
  onSkipPayout,
  onNextRace,
  gone,
  vote,
  absent,
  onRematch,
  onReopen,
}) => {
  const racing = view.busy || state.phase === 'racing';
  const betting = state.phase === 'betting' || closing;
  const now = nowFor({ state, view, meId: null, payout, lineup, opening, closing, crowning, beside: false });
  const waiting = closing || (racing && state.phase !== 'racing') ? [] : waitingFor(state);
  const active = view.busy && view.flip?.by !== 'dealer' ? view.flip?.by : waiting.length === 1 ? waiting[0] : null;
  const who = getPlayer(state, active);

  const status = (id: string): string | undefined => {
    if (waiting.includes(id) && away.has(id)) return 'Phone asleep';
    if (racing) {
      if (state.autoFlip) return undefined;
      return view.busy
        ? view.flip?.by === id ? 'Flipping' : undefined
        : lineup === null && state.flipper === id ? (holder ? 'Drumroll…' : 'Flips next') : undefined;
    }
    if (betting) {
      if (state.partyMode) return waiting.includes(id) ? 'Betting…' : 'Locked ✓';
      return needsDoublePick(state, id) ? 'Doubling…' : state.draft[0] === id ? 'Picking…' : undefined;
    }
    if (state.phase === 'doubling') return waiting.includes(id) ? 'Doubling…' : 'Locked';
    if (state.phase === 'fixing') return waiting.includes(id) ? 'Choosing…' : 'Ready';
    if (state.phase === 'payout' && payout?.done) return waiting.includes(id) ? undefined : 'Ready';
    return undefined;
  };

  const seats: TvSeatInfo[] = state.players.map((p) => ({
    id: p.id,
    name: p.sub ? `${p.name} 🤖` : p.name,
    color: p.color,
    badge: initials(p.name),
    status: status(p.id) ?? '\u00a0',
    active: view.busy ? view.flip?.by === p.id : lineup === null && waiting.includes(p.id),
    stats: [{ label: '', value: cashText(state, p, view, payout, crowning.crowned), icon: <img src={DERBY_ART.coin} alt="Cash" /> }],
    extra: state.partyMode && betting ? undefined : (
      <div className="fd-tvslips">
        {p.tickets.map((t) => (
          <span key={t.id} className="fd-tvtick" data-risk={state.partyMode ? 'party' : t.risk} data-doubled={t.doubled || undefined}>
            <StackPic stack={t.stack} />
            {t.doubled && <b>×2</b>}
          </span>
        ))}
      </div>
    ),
  }));

  let board: React.ReactNode;
  if (racing) {
    board = (
      <RaceStage
        state={state}
        view={view}
        size="tv"
        lineup={lineup}
        holder={holder}
        cheers={cheers}
        cheered={cheered}
        onInspect={onInspect}
      />
    );
  } else if (betting) {
    board = state.partyMode ? (
      <div className="fd-tvpad fd-tvparty">
        <div className="fd-party-pots" aria-label="Split pots">
          <span><b>1st</b> ${PARTY_POTS[1]}</span>
          <span><b>2nd</b> ${PARTY_POTS[2]}</span>
          <span><b>3rd</b> ${PARTY_POTS[3]}</span>
          <span><b>Side Bet</b> ${PARTY_POTS.side}</span>
        </div>
        <SideBetCard id={state.activeSideBet} yes={false} />
        <p className="fd-tvparty-count">
          <b>{state.players.length - waiting.length}</b> of {state.players.length} locked in
        </p>
        <PublicDeckDisplay cards={state.publicDeck} />
      </div>
    ) : (
      <div className="fd-tvpad">
        <SlipStand state={state} onSelectStack={null} onInspect={onInspect} />
      </div>
    );
  } else if (state.phase === 'doubling') {
    board = (
      <div className="fd-tvpad fd-tvdouble">
        <h2>Final Race Twist!</h2>
        <p>Every player is choosing <b>ONE</b> ticket on their phone to double (negative penalties double too).</p>
        <SideBetCard id={state.activeSideBet} yes={false} />
      </div>
    );
  } else if (state.phase === 'fixing') {
    board = (
      <div className="fd-tvpad">
        <EnvelopeBoard state={state} />
      </div>
    );
  } else if (state.phase === 'payout' && payout) {
    board = (
      <div className="fd-tvpad">
        <PayoutShow state={state} payout={payout} onSkip={onSkipPayout} />
        {payout.done && onNextRace && (
          <button type="button" className="fd-btn is-quiet fd-tvnext" onClick={onNextRace}>
            {isFinal(state) ? 'Crown the champion now' : `Start Race ${state.race + 1} without waiting`}
          </button>
        )}
      </div>
    );
  } else {
    board = (
      <div className="fd-tvpad">
        <ChampionBoard state={state} crowning={crowning} drums={drums} show>
          <div className="fd-again">
            {onRematch && <button type="button" className="fd-btn is-go" onClick={onRematch}>Play again</button>}
            {onReopen && <button type="button" className="fd-btn" onClick={onReopen}>Change who plays</button>}
          </div>
        </ChampionBoard>
      </div>
    );
  }

  const side = racing ? (
    <OddsBoard state={state} view={view} />
  ) : betting ? (
    state.partyMode ? (
      <div className="fd-tvside">
        <h3>9+ Player Party Mode</h3>
        <p>Simultaneous bets! Everyone picks <b>1 Mascot</b> + <b>YES/NO</b> on their phone.</p>
        <h3>Active Side Bet</h3>
        <p>{SIDE_BETS[state.activeSideBet].question}</p>
        <h3>Locked In</h3>
        <p className="fd-tvparty-count">
          <b>{state.players.length - waiting.length}</b> / {state.players.length}
        </p>
      </div>
    ) : (
      <div className="fd-tvside">
      <h3>Active Side Bet</h3>
      <p>{SIDE_BETS[state.activeSideBet].question}</p>
      <h3>{state.draft.length ? 'Snake draft order' : 'All bets are in!'}</h3>
      <ol className="fd-draft is-tall">
        {state.draft.slice(0, PICKS_NAMED).map((id, i) => {
          const p = getPlayer(state, id)!;
          return (
            <li key={`${id}-${state.draft.length - i}`} data-now={i === 0 || undefined}>
              <PlayerDot player={p} />
              <b>{p.name}</b>
            </li>
          );
        })}
      </ol>
      {state.draft.length > PICKS_NAMED && (
        <p className="fd-later">
          then {state.draft.slice(PICKS_NAMED).map((id, i) => <PlayerDot key={i} player={getPlayer(state, id)!} />)}
        </p>
      )}
    </div>
    )
  ) : undefined;

  return (
    <TvTable
      gameType={GAME_ID}
      roomId={roomId}
      connected={connected}
      kicker={isFinal(state) ? 'The Final (double 1 ticket)' : `Race ${state.race} of ${state.totalRaces}`}
      phase={PHASE_NAME[racing ? 'racing' : betting ? 'betting' : state.phase]}
      prompt={{
        title: now.title,
        text: state.phase === 'game_over' && crowning.crowned ? rematchText(vote, absent) : gone ?? now.text,
        color: who?.color,
      }}
      menu={menu}
      board={board}
      side={side}
      seats={seats}
      background={DERBY_ART.playmat}
      accent="#f7c531"
      showJoin={showJoin}
      onShowJoin={onShowJoin}
      tutorialOpen={tutorialOpen}
      onToggleTutorial={onToggleTutorial}
    />
  );
};
