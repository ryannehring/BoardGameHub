import React, { useRef, useState } from 'react';
import { Check, PlayCircle } from 'lucide-react';
import { buzz, useFreshScreen, type FirstTimeTips } from '../../hub/partyCoach';
import { colX, mascotArt } from './assets';
import { MASCOTS, MASCOT_IDS, SIDE_BETS } from './data';
import { isFinal, needsDoublePick } from './engine';
import { FlipPad } from './FlipPad';
import { SideBetCard, TicketBadge } from './pieces';
import type { Board, LineupBeat, RaceView } from './playback';
import { MyPayout } from './PayoutShow';
import type { PayoutView } from './payout';
import { placeWord, sideBetProgress, statusOf } from './tally';
import type { DerbyAction, DerbyPlayer, DerbyState, MascotId, Runners } from './types';

/** Compact live race strip on phones connected to a TV. */
const WatchRow: React.FC<{
  runners: Runners;
  mine: ReadonlySet<MascotId>;
  onInspect: (id: MascotId) => void;
}> = ({ runners, mine, onInspect }) => (
  <div className="fd-watch" aria-label="The race so far">
    {MASCOT_IDS.map((id) => {
      const r = runners[id];
      const pct = Math.max(0, Math.min(100, 100 - colX(r.col)));
      return (
        <button
          key={id}
          type="button"
          data-mine={mine.has(id) || undefined}
          data-dq={r.status === 'dq' || undefined}
          onClick={() => onInspect(id)}
          style={{ '--slip': MASCOTS[id].color, '--at': `${pct}%` } as React.CSSProperties}
          aria-label={`${MASCOTS[id].name}. ${statusOf(runners, id)}.`}
        >
          <span className="fd-watch-bar">
            <i />
            <span>
              <img src={mascotArt(id)} alt="" data-back={(r.backward && r.status === 'racing') || undefined} data-down={r.down || undefined} />
            </span>
          </span>
          <b>{r.status === 'dq' ? 'DQ' : r.podiumPlace ? placeWord(r.podiumPlace) : '–'}</b>
        </button>
      );
    })}
  </div>
);

const CheerRow: React.FC<{
  mine: ReadonlySet<MascotId>;
  disabled: boolean;
  onCheer: (id: MascotId) => void;
}> = ({ mine, disabled, onCheer }) => {
  const [burst, setBurst] = useState<{ mascot: MascotId; count: number } | null>(null);
  const calm = useRef(0);
  return (
    <section className="fd-cheerrow" aria-label="Cheer">
      {MASCOT_IDS.map((id) => (
        <button
          key={id}
          type="button"
          disabled={disabled}
          data-mine={mine.has(id) || undefined}
          style={{ '--slip': MASCOTS[id].color } as React.CSSProperties}
          aria-label={`Cheer for ${MASCOTS[id].name}`}
          onClick={() => {
            buzz(9);
            onCheer(id);
            setBurst((b) => ({ mascot: id, count: b?.mascot === id ? b.count + 1 : 1 }));
            window.clearTimeout(calm.current);
            calm.current = window.setTimeout(() => setBurst(null), 1400);
          }}
        >
          <img src={mascotArt(id)} alt="" />
          <span>Go {MASCOTS[id].name}!</span>
          {burst?.mascot === id && <i key={burst.count} aria-hidden="true">{burst.count > 1 ? `×${burst.count}` : '♪'}</i>}
        </button>
      ))}
    </section>
  );
};

const DrumPad: React.FC<{ disabled: boolean; onDrum: () => void }> = ({ disabled, onDrum }) => {
  const [hits, setHits] = useState(0);
  const hit = () => {
    buzz(12);
    onDrum();
    setHits((n) => n + 1);
  };
  return (
    <button
      type="button"
      className="fd-drum"
      disabled={disabled}
      data-hit={hits ? hits % 2 : undefined}
      onPointerDown={(e) => { if (e.button === 0) hit(); }}
      onClick={(e) => { if (e.detail === 0) hit(); }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span><b>Drumroll!</b><small>{hits ? 'Listen to the TV…' : 'Tap, tap, tap'}</small></span>
    </button>
  );
};

export interface PlayerPanelProps {
  state: DerbyState;
  view: RaceView;
  me: DerbyPlayer;
  payout: PayoutView | null;
  board: Board;
  lineup: LineupBeat | null;
  closing: boolean;
  phone: boolean;
  tv: boolean;
  offline: boolean;
  tips: FirstTimeTips;
  onAction: (action: DerbyAction) => void;
  onHold: (holding: boolean) => void;
  onCheer: (id: MascotId) => void;
  onDrum: () => void;
  onInspect: (id: MascotId) => void;
}

import { Betting, Doubling, Fixing, PartyBetting } from './BeforeRace';

export const PlayerPanel: React.FC<PlayerPanelProps> = ({
  state,
  view,
  me,
  payout,
  lineup,
  closing,
  phone,
  tv,
  offline,
  tips,
  onAction,
  onHold,
  onCheer,
  onDrum,
  onInspect,
}) => {
  const mine = new Set(
    me.tickets.flatMap((t) => (t.stack !== 'yes' && t.stack !== 'no' ? [t.stack] : []))
  );
  const sb = sideBetProgress(state.activeSideBet, view.runners, { ...state.facts, sideBetYes: view.sideBetYes });

  const racing = view.busy || state.phase === 'racing';
  const myFlip = !state.autoFlip && state.phase === 'racing' && !view.busy && lineup === null && state.flipper === me.id;
  const flipping = view.busy && view.flip?.by === me.id;
  const turned = flipping && tv && view.stage !== 'rise' && view.stage !== 'hold';
  const doublingNow = needsDoublePick(state, me.id);
  const fresh = useFreshScreen(`${racing ? 'racing' : closing ? 'betting' : state.phase}-${state.race}-${me.sneaked === null}-${doublingNow}`);

  if (racing) {
    return (
      <div className="fd-panel" data-phase="racing" {...fresh}>
        <div className="fd-zone">
          {state.autoFlip ? (
            <div className="fd-auto-banner">
              <PlayCircle size={20} aria-hidden="true" />
              <span><b>Auto Dealer</b> is flipping cards — cheer your mascot!</span>
            </div>
          ) : null}
          {!state.autoFlip && (myFlip || flipping) ? (
            <FlipPad
              onFlip={() => onAction({ type: 'FLIP', playerId: me.id })}
              onHold={onHold}
              disabled={offline}
              shown={turned ? view.flip!.card : null}
              spent={flipping ? (tv ? 'Look at the TV!' : 'Flipping…') : offline ? 'No connection…' : null}
            />
          ) : (
            <CheerRow mine={mine} disabled={offline} onCheer={onCheer} />
          )}
        </div>

        <SideBetCard id={state.activeSideBet} yes={view.sideBetYes} compact />
        <p className="fd-sb-status" data-state={sb.state}>
          {SIDE_BETS[state.activeSideBet].short}: <b>{sb.text}</b>
        </p>

        {tv && <WatchRow runners={view.runners} mine={mine} onInspect={onInspect} />}

        <section className="fd-myslips" aria-label="Your tickets">
          <h3>Your tickets</h3>
          {me.tickets.map((t) => (
            <TicketBadge key={t.id} ticket={t} partyMode={state.partyMode} />
          ))}
        </section>
      </div>
    );
  }

  const step = { state, me, tips, offline, fresh, onAction };
  if (state.phase === 'betting' && state.partyMode) {
    return <PartyBetting key={state.race} {...step} onInspect={onInspect} />;
  }
  if (state.phase === 'betting' && doublingNow) {
    return <Doubling key={`double-${state.race}-${me.id}`} {...step} />;
  }
  if (state.phase === 'betting' || closing) {
    return <Betting key={state.race} {...step} phone={phone} tv={tv} onInspect={onInspect} />;
  }
  if (state.phase === 'doubling') {
    return <Doubling key={`double-${state.race}`} {...step} />;
  }
  if (state.phase === 'fixing') {
    return <Fixing key={`${state.race}-${me.sneaked === null}`} {...step} />;
  }
  if (state.phase === 'payout' && payout) {
    return (
      <div className="fd-panel" data-phase="payout" {...fresh}>
        <MyPayout state={state} meId={me.id} payout={payout} />
        {payout.paid.has(me.id) && (
          <div className="fd-confirm">
            <button
              type="button"
              className="fd-btn is-go is-big"
              disabled={me.ready || offline}
              onClick={() => onAction({ type: 'READY', playerId: me.id })}
            >
              {me.ready ? (
                <><Check size={20} /> Waiting for the others</>
              ) : isFinal(state) ? (
                'Crown the champion!'
              ) : (
                `Ready for Race ${state.race + 1}`
              )}
            </button>
          </div>
        )}
      </div>
    );
  }
  if (state.phase === 'game_over' && tv) {
    return (
      <div className="fd-panel">
        <DrumPad disabled={offline} onDrum={onDrum} />
      </div>
    );
  }
  return null;
};
