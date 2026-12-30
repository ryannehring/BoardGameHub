import React from 'react';
import { ArrowLeft, Layers, Undo2, UserPlus } from 'lucide-react';
import { useFreshScreen } from '../../hub/partyCoach';
import type { SetupChoreographyResult } from '../../hub/useSetupChoreography';
import { HothBoard } from './HothBoard';
import { ActButton, CardRow, SeatChip, Situation, Steps, SupportKey, type HothTableView } from './HothPanel';

/** The table on a laptop or a tablet: the map is never covered, everything else lies beside it. */
export const HothDesk: React.FC<{ view: HothTableView; setup: SetupChoreographyResult }> = ({ view, setup }) => {
  const { state, seat, reader, play, line, menu, board, result, onSheet, onTakeSeat } = view;
  const { back, main, more, cards } = play;
  const fresh = useFreshScreen([state.turn, state.phase, main?.label, back?.label].join());
  const me = seat === null ? null : state.players[seat];
  return (
    <div className="hoth-desk">
      <header className={`hoth-top ${setup.waveClass('hud', 'slide')}`}>
        <SeatChip view={view} seat={0} />
        <SeatChip view={view} seat={1} />
        <button type="button" className="hoth-mission-name" onClick={() => onSheet('overview')}><b>{state.scenarioName}</b><span>Turn {state.turn}</span></button>
        {menu}
      </header>

      <div className="hoth-now">
        {line}
        <div className="hoth-now-acts" {...fresh}>
          {back && <ActButton key={back.label} act={back} kind="back">{back.undo ? <Undo2 size={18} aria-hidden="true" /> : <ArrowLeft size={18} aria-hidden="true" />}</ActButton>}
          {more.map((act) => <ActButton key={act.label} act={act} />)}
          {main && <ActButton key={main.label} act={main} kind="main" />}
          {onTakeSeat && <button type="button" className="hoth-btn" onClick={onTakeSeat}><UserPlus size={18} aria-hidden="true" /> Take a seat</button>}
          {result}
        </div>
      </div>

      <main className={`hoth-stage ${setup.waveClass('board', 'drop')}`}><HothBoard {...board} minText={13} parts /></main>

      <aside className="hoth-side" aria-label="What matters now">
        <Steps state={state} />
        <Situation view={view} lines={6} />
      </aside>

      <section className={`hoth-hand ${setup.waveClass('hand', 'slide')}`} aria-label="Cards">
        {me ? (
          <>
            <header>
              <h2>{reader === seat ? 'Your cards' : `${me.name}’s cards`}</h2>
              <SupportKey view={view} />
              <button type="button" className="hoth-btn" onClick={() => onSheet('cards')}><Layers size={17} aria-hidden="true" /> Read them all</button>
            </header>
            <CardRow view={view} uids={me.hand} side={me.side} choosing={cards.from === 'hand'} />
          </>
        ) : <p>Both players keep their cards to themselves.</p>}
      </section>
    </div>
  );
};
