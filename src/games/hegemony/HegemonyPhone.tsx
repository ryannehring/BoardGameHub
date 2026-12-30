import React, { useLayoutEffect, useRef, useState } from 'react';
import type { SetupChoreographyResult } from '../../hub/useSetupChoreography';
import type { TabId } from './actions';
import { GoalCard, Hand, Jobs, Laws, Market, MyClass, Purse, QuickActions, Scores, StateDesk } from './components/HegBoard';
import type { Board } from './components/HegParts';
import { ROUNDS, TURNS } from './tell';
import type { RoleId } from './types';

export interface LayoutProps {
  board: Board;
  /** The class that this device may call "you"; null where several people share it. */
  you: RoleId | null;
  points: (role: RoleId) => number;
  menu: React.ReactNode;
  line: React.ReactNode;
  buttons: React.ReactNode;
  tip: React.ReactNode;
  setup: SetupChoreographyResult;
}

const CLASS_TAB: Record<RoleId, string> = { working: 'Working', middle: 'Middle', capitalist: 'Capitalists', state: 'The State' };

/** One part of the table at a time, behind tabs. Also for a tablet that is held upright. */
export const HegemonyPhone: React.FC<LayoutProps> = ({ board, you, points, menu, line, buttons, tip, setup }) => {
  const { state, me, open } = board;
  const tabs: Array<[TabId, string]> = [
    ...(me ? [['class', CLASS_TAB[me]] as [TabId, string]] : []),
    ['jobs', 'Jobs'], ['policies', 'Laws'], ['market', 'Market'],
    ...(state.playerCount === 4 && me !== 'state' ? [['state', 'State'] as [TabId, string]] : []),
  ];
  const [picked, setPicked] = useState<{ by: RoleId | null; tab: TabId }>({ by: me, tab: 'class' });
  const tab = picked.by === me && tabs.some(([id]) => id === picked.tab) ? picked.tab : tabs[0][0];
  const main = useRef<HTMLElement>(null);
  useLayoutEffect(() => { main.current?.scrollTo({ top: 0 }); }, [tab, me]);
  return (
    <div className="heg-shell heg-ph" data-role={me ?? undefined} data-tab={tab}>
      <header className="heg-top">
        <span className="heg-round"><b>Round {state.round} of {ROUNDS}</b><small>Turn {state.actionTurn} of {TURNS}</small></span>
        <Scores state={state} me={you} points={points} onOpen={() => open({ k: 'standings' })} />
        {menu}
      </header>
      {me && <Purse state={state} role={me} onOpen={() => open({ k: 'standings' })} />}
      {line}
      <nav className={`heg-tabs ${setup.waveClass('laws')}`}>
        {tabs.map(([id, label]) => <button key={id} type="button" aria-pressed={id === tab} onClick={() => setPicked({ by: me, tab: id })}>{label}</button>)}
      </nav>
      <main ref={main} className={`heg-main ${setup.waveClass('jobs')}`}>
        {tab === 'class' && <>{tip}<GoalCard board={board} /><QuickActions board={board} tab="class" /></>}
        {tab === 'class' && me === 'state' && <><QuickActions board={board} tab="state" /><StateDesk board={board} /></>}
        {tab === 'class' && <MyClass board={board} />}
        {tab === 'jobs' && <><QuickActions board={board} tab="jobs" /><Jobs board={board} filters /></>}
        {tab === 'policies' && <><QuickActions board={board} tab="policies" /><Laws board={board} /></>}
        {tab === 'market' && <><QuickActions board={board} tab="market" /><Market board={board} /></>}
        {tab === 'state' && <><QuickActions board={board} tab="state" /><StateDesk board={board} /></>}
      </main>
      {(me || buttons) && <footer className={`heg-dock ${setup.waveClass('hand')}`}><Hand key={me} board={board} />{buttons || (state.phase === 'action' && <p className="heg-wait">Tap a card to read it while you wait.</p>)}</footer>}
    </div>
  );
};
