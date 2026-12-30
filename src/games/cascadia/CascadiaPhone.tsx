import React, { useEffect, useRef, useState } from 'react';
import { Award, LayoutGrid, Map as MapIcon, Users } from 'lucide-react';
import { holdTaps } from '../../hub/taps';
import { CASCADIA_ASSETS } from './assets';
import { CascadiaBoard } from './CascadiaBoard';
import { CascadiaPlayers } from './CascadiaPlayers';
import { sumPoints } from './engine';
import { pointsWord } from './tell';
import type { CascadiaPlayer, CascadiaState, Points } from './types';

type PhoneTab = 'land' | 'pairs' | 'goals' | 'players';

const TABS = [
  ['land', 'Land', MapIcon],
  ['pairs', 'Pairs', LayoutGrid],
  ['goals', 'Goals', Award],
  ['players', 'Players', Users],
] as const;

/** Whoever has just moved sees what came of it, before the next turn comes up on the same device. */
export const SEE_RESULT_MS = 2600;

interface CascadiaPhoneProps {
  state: CascadiaState;
  /** The player at this device, or null for somebody who only watches. */
  me: CascadiaPlayer | null;
  isMyTurn: boolean;
  /** A pop-up is open. */
  busy: boolean;
  menu: React.ReactNode;
  line: React.ReactNode;
  /** The map stays there on every tab, so that it can show what has come since. */
  map: (toPairs: (() => void) | undefined) => React.ReactNode;
  pairs: React.ReactNode;
  goals: React.ReactNode;
  nameOf: (player: CascadiaPlayer) => string;
  worth: (player: CascadiaPlayer) => Points;
  onView: (playerId: string) => void;
}

export const CascadiaPhone: React.FC<CascadiaPhoneProps> = ({ state, me, isMyTurn, busy, menu, line, map, pairs, goals, nameOf, worth, onView }) => {
  const [tab, setTab] = useState<PhoneTab>('land');
  const total = me && sumPoints(worth(me));
  const call: PhoneTab | null = !isMyTurn ? null : state.turnStep === 'draft' ? 'pairs' : 'land';

  // The page where something has to be done opens by itself, once for every step.
  const turn = `${state.round}-${state.activePlayerIndex}`;
  const opened = useRef<{ turn: string; tab: PhoneTab } | null>(null);
  const alone = state.players.length === 1;
  useEffect(() => {
    const last = opened.current;
    if (busy || !call || (last?.turn === turn && last.tab === call)) return;
    const timer = window.setTimeout(() => {
      opened.current = { turn, tab: call };
      setTab(call);
      holdTaps();
    }, alone && last && last.turn !== turn ? SEE_RESULT_MS : 0);
    return () => window.clearTimeout(timer);
  }, [call, turn, busy, alone]);

  const see = (playerId: string) => {
    onView(playerId);
    setTab('land');
  };

  return (
    <div className="cas-phone">
      <header className="cas-ph-top">
        <span className="cas-ph-turn">Turn <b>{state.round} of {state.totalRounds}</b></span>
        {me && total !== null && (
          <>
            <span className="cas-ph-pill" aria-label={`Pinecones: ${me.natureTokens}`}><img src={CASCADIA_ASSETS.tokens.nature} alt="" />{me.natureTokens}</span>
            <span className="cas-ph-pill is-gold">{total} {pointsWord(total)}</span>
          </>
        )}
        {menu}
      </header>
      {line}

      <main className="cas-ph-body">
        <div className="cas-ph-land" data-off={tab !== 'land' || undefined}>{map(call === 'pairs' ? () => setTab('pairs') : undefined)}</div>
        {tab === 'pairs' && (
          <div className="cas-ph-page">
            {pairs}
            {me && (
              <button type="button" className="cas-mini" onClick={() => see(me.id)}>
                <span>Your land</span>
                <CascadiaBoard player={me} small />
              </button>
            )}
          </div>
        )}
        {tab === 'goals' && <div className="cas-ph-page">{goals}</div>}
        {tab === 'players' && <div className="cas-ph-page"><CascadiaPlayers state={state} nameOf={nameOf} worth={worth} onView={see} /></div>}
      </main>

      <nav className="cas-ph-tabs" aria-label="Pages">
        {TABS.map(([id, label, Icon]) => (
          <button key={id} type="button" aria-current={tab === id ? 'page' : undefined} data-call={call === id && tab !== id || undefined} onClick={() => setTab(id)}>
            <Icon size={20} aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
};
