import React from 'react';
import { rematchText, type RematchVote } from '../../hub/PlayAgain';
import { TvTable, type TvSeatInfo } from '../../hub/tvRoom';
import { DERBY_ART } from './assets';
import { GAME_ID, SLIP_LOSS } from './data';
import { getPlayer, isFinal, stakes, waitingFor } from './engine';
import { OddsBoard } from './OddsBoard';
import { PayoutShow, ChampionBoard } from './PayoutShow';
import { PlayerDot, SlipPic, initials, money, slipTitle } from './pieces';
import { cashText, nowFor, type Crowning, type PayoutView } from './payout';
import type { Cheer } from './cheers';
import type { LineupBeat, OpeningBeat, RaceView } from './playback';
import { RaceStage } from './RaceStage';
import { SlipStand } from './SlipStand';
import { SecretBoard } from './Suspects';
import type { DerbyPhase, DerbyState, MascotId, RaceCard } from './types';

/** Everyone's envelope, sealed or still open. */
export const EnvelopeBoard: React.FC<{ state: DerbyState; meId?: string | null }> = ({ state, meId }) => (
  <div className="fd-envelopes" data-many={state.players.length > 5 || undefined}>
    <h2>Everybody is cheating</h2>
    <p>Each player sneaks {state.players.length <= 3 ? 'two secret cards' : 'a secret card'} into the deck. The race starts when every envelope is sealed.</p>
    <ul>
      {state.players.map((p, i) => (
        <li key={p.id} data-sealed={p.sneaked !== null || undefined} style={{ '--tilt': `${((i * 37) % 11) - 5}deg` } as React.CSSProperties}>
          <img src={DERBY_ART.envelope} alt="" />
          <strong><PlayerDot player={p} /> {p.id === meId ? 'You' : p.name}</strong>
          <span>{p.sneaked !== null ? 'Sealed' : 'Choosing…'}</span>
        </li>
      ))}
    </ul>
  </div>
);

const PHASE_NAME: Record<DerbyPhase, string> = {
  betting: 'Place your bets', fixing: 'The fix is in', racing: 'The race', accusing: 'Whodunit?', payout: 'Payday', game_over: 'Full time',
};

export interface DerbyTvProps {
  state: DerbyState;
  view: RaceView;
  payout: PayoutView | null;
  lineup: LineupBeat | null;
  opening: OpeningBeat | null;
  /** The last bet stays on the screen for a moment. */
  closing: boolean;
  crowning: Crowning;
  used: readonly RaceCard[];
  roomId: string;
  connected: boolean;
  menu: React.ReactNode;
  holder: string | null;
  cheers: readonly Cheer[];
  cheered: Partial<Record<MascotId, number>>;
  drums: number;
  /** Players whose phone is asleep or out of reach. */
  away: ReadonlySet<string>;
  showJoin: boolean;
  onShowJoin: (open: boolean) => void;
  onInspect: (id: MascotId) => void;
  onSkipPayout: () => void;
  /** This and the next one: only on the screen that holds the table. Another one just watches. */
  onNextRace?: () => void;
  /** Whose phone everybody waits for, although nobody is looking at it. */
  gone: string | null;
  vote: RematchVote;
  /** They have left: the next match does not wait for them. */
  absent: readonly string[];
  onRematch?: () => void;
  onReopen?: () => void;
}

/** So many of the next picks are listed by name. */
const PICKS_NAMED = 8;

/** The shared screen: the stadium, and everything the whole room may know. */
export const DerbyTv: React.FC<DerbyTvProps> = ({
  state, view, payout, lineup, opening, closing, crowning, used, roomId, connected, menu, holder, cheers, cheered, drums, away, showJoin, onShowJoin, onInspect,
  onSkipPayout, onNextRace, gone, vote, absent, onRematch, onReopen,
}) => {
  const racing = view.busy || state.phase === 'racing';
  const betting = state.phase === 'betting' || closing;
  const now = nowFor({ state, view, meId: null, payout, lineup, opening, closing, crowning, beside: false });
  const waiting = closing || (racing && state.phase !== 'racing') ? [] : waitingFor(state);
  const active = view.busy ? view.flip?.by : waiting.length === 1 ? waiting[0] : null;
  const who = getPlayer(state, active);
  const status = (id: string): string | undefined => {
    if (waiting.includes(id) && away.has(id)) return 'Phone asleep';
    if (racing) return view.busy ? (view.flip?.by === id ? 'Flipping' : undefined) : lineup === null && state.flipper === id ? (holder ? 'Drumroll…' : state.peeking ? 'Peeking…' : 'Flips next') : undefined;
    if (betting) return state.draft[0] === id ? 'Picking…' : undefined;
    if (state.phase === 'fixing') return waiting.includes(id) ? 'Choosing…' : 'Sealed';
    if (state.phase === 'accusing') return waiting.includes(id) ? 'Thinking…' : 'Done';
    if (state.phase === 'payout' && payout?.done) return waiting.includes(id) ? undefined : 'Ready';
    return undefined;
  };
  const seats: TvSeatInfo[] = state.players.map((p) => ({
    id: p.id,
    name: p.sub ? `${p.name} 🤖` : p.name,
    color: p.color,
    badge: initials(p.name),
    // Always a line, so the board doesn't change size when somebody's status does.
    status: status(p.id) ?? '\u00a0',
    active: view.busy ? view.flip?.by === p.id : lineup === null && waiting.includes(p.id),
    stats: [{ label: '', value: cashText(state, p, view, payout, crowning.crowned), icon: <img src={DERBY_ART.coin} alt="Money" /> }],
    extra: (
      <div className="fd-tvslips">
        {p.slips.map((s) => <SlipPic key={s.id} slip={s} alt={slipTitle(s)} />)}
      </div>
    ),
  }));

  let board: React.ReactNode;
  if (racing) board = <RaceStage state={state} view={view} size="tv" lineup={lineup} holder={holder} cheers={cheers} cheered={cheered} onInspect={onInspect} />;
  else if (betting) board = <div className="fd-tvpad"><SlipStand state={state} onTake={null} onInspect={onInspect} cheers={cheers} cheered={cheered} /></div>;
  else if (state.phase === 'fixing') board = <div className="fd-tvpad"><EnvelopeBoard state={state} /></div>;
  else if (state.phase === 'accusing') board = <div className="fd-tvpad"><SecretBoard state={state} phones /></div>;
  else if (state.phase === 'payout' && payout) {
    board = (
      <div className="fd-tvpad">
        <PayoutShow state={state} payout={payout} onSkip={onSkipPayout} />
        {payout.done && onNextRace && <button type="button" className="fd-btn is-quiet fd-tvnext" onClick={onNextRace}>{isFinal(state) ? 'Crown the champion now' : `Start race ${state.race + 1} without waiting`}</button>}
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

  const side = racing ? <OddsBoard state={state} view={view} used={used} />
    : betting ? (
      <div className="fd-tvside">
        <h3>How bets pay</h3>
        <p>First place pays the big number, second place the small one. Everything else costs {money(SLIP_LOSS * stakes(state))}.</p>
        <h3>{state.draft.length ? 'Next to pick' : 'All bets are in!'}</h3>
        <ol className="fd-draft is-tall">
          {state.draft.slice(0, PICKS_NAMED).map((id, i) => {
            const p = getPlayer(state, id)!;
            return <li key={`${id}-${state.draft.length - i}`} data-now={i === 0 || undefined}><PlayerDot player={p} /><b>{p.name}</b></li>;
          })}
        </ol>
        {state.draft.length > PICKS_NAMED && <p className="fd-later">then {state.draft.slice(PICKS_NAMED).map((id, i) => <PlayerDot key={i} player={getPlayer(state, id)!} />)}</p>}
      </div>
    ) : undefined;

  return (
    <TvTable
      gameType={GAME_ID}
      roomId={roomId}
      connected={connected}
      kicker={isFinal(state) && state.totalRaces > 1 ? 'The Final, everything double' : `Race ${state.race} of ${state.totalRaces}`}
      phase={PHASE_NAME[racing ? 'racing' : betting ? 'betting' : state.phase]}
      prompt={{ title: now.title, text: state.phase === 'game_over' && crowning.crowned ? rematchText(vote, absent) : gone ?? now.text, color: who?.color }}
      menu={menu}
      board={board}
      side={side}
      seats={seats}
      background={DERBY_ART.playmat}
      accent="#f7c531"
      showJoin={showJoin}
      onShowJoin={onShowJoin}
    />
  );
};
