import React from 'react';
import { ChevronDown, ChevronUp, ScrollText } from 'lucide-react';
import { actionLock } from './actions';
import { GoalCard, Hand, Jobs, Laws, Market, MyClass, Purse, Scores, sheetFor, Standing, StateDesk } from './components/HegBoard';
import type { Board } from './components/HegParts';
import type { LayoutProps } from './HegemonyPhone';
import { ROUNDS, TURNS } from './tell';

/** What is possible now, in short. The buttons at the bottom also show the rest, with the reasons. */
const ActionList: React.FC<{ board: Board }> = ({ board: { defs, open } }) => (
  <>
    {[false, true].map((free) => {
      const list = defs.filter((d) => d.free === free && !actionLock(d));
      return list.length > 0 && (
        <div key={String(free)} className="heg-quick" role="group" aria-label={free ? 'Free actions' : 'For a card'}>
          <h4>{free ? 'Free, once a turn' : 'For a card that you give away'}</h4>
          {list.map((d) => <button key={d.key} type="button" className="heg-btn" title={d.sub} onClick={() => open(sheetFor(d))}>{d.label}</button>)}
        </div>
      );
    })}
  </>
);

/** Everything side by side: the laws, the companies and the market, and on the right you and the others. */
export const HegemonyDesk: React.FC<LayoutProps & { handUp: boolean; onHand: () => void }> = ({ board, you, points, menu, line, buttons, tip, setup, handUp, onHand }) => {
  const { state, me, mine, open } = board;
  return (
    <div className="heg-shell heg-desk" data-role={me ?? undefined}>
      <header className="heg-top">
        <span className="heg-round"><b>Hegemony</b><small>Round {state.round} of {ROUNDS} · turn {state.actionTurn} of {TURNS}</small></span>
        <Scores names state={state} me={you} points={points} onOpen={() => open({ k: 'standings' })} />
        <button type="button" className="heg-btn" onClick={() => open({ k: 'log' })}><ScrollText size={16} aria-hidden="true" /> What happened</button>
        {menu}
      </header>
      {line}
      <div className="heg-table">
        <section className={setup.waveClass('laws')} aria-label="Laws"><h3>The laws</h3><Laws board={board} /></section>
        <section className={setup.waveClass('jobs')} aria-label="Companies and market">
          <h3>Companies and workers</h3><Jobs board={board} filters />
          <h3>The market</h3><Market board={board} />
        </section>
        <section className={setup.waveClass('jobs')} aria-label="The classes">
          <GoalCard board={board} />
          {tip}
          {mine && <ActionList board={board} />}
          {me === 'state' && <StateDesk board={board} />}
          {me && <><h3>{you ? 'Your class' : state.players[me].name}</h3><MyClass board={board} /></>}
          <h3>{me ? 'The others' : 'The classes'}</h3>
          {state.turnOrder.filter((r) => r !== me).map((r) => <Standing key={r} state={state} role={r} me={you} points={points(r)} />)}
          {state.playerCount === 4 && me !== 'state' && <StateDesk board={board} />}
        </section>
      </div>
      {(me || buttons) && (
        <footer className={`heg-dock ${setup.waveClass('hand')}`} data-up={handUp || undefined}>
          <div className="heg-dock-bar">
            {me && <Purse state={state} role={me} onOpen={() => open({ k: 'standings' })} />}
            {buttons}
            {me && <button type="button" className="heg-btn" aria-expanded={handUp} onClick={onHand}>{handUp ? <ChevronDown size={18} aria-hidden="true" /> : <ChevronUp size={18} aria-hidden="true" />} Your cards ({state.players[me].hand.length})</button>}
          </div>
          {me && handUp && <Hand board={board} />}
        </footer>
      )}
    </div>
  );
};
