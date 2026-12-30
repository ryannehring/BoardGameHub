import React, { useEffect, useRef, useState } from 'react';
import { Layers, Sprout, Trees, Users } from 'lucide-react';
import { holdTaps } from '../../hub/taps';
import { FS_ASSETS } from './assets';
import { cardOf } from './data';
import { newestUid } from './ForestShuffleForest';
import { PlayBar, handCount } from './ForestShuffleParts';
import { Points } from './pieces';
import type { ForestPlayer, ForestShuffleState } from './types';
import type { Play } from './usePlay';

type Page = 'hand' | 'clearing' | 'forest' | 'players';

const PAGES = [
  ['hand', 'Cards', Layers],
  ['clearing', 'Clearing', Sprout],
  ['forest', 'Forest', Trees],
  ['players', 'Players', Users],
] as const;

/** Whoever has just played a card sees what came of it, before the page changes for the next step. */
const SEE_RESULT_MS = 1800;

interface ForestShufflePhoneProps {
  state: ForestShuffleState;
  /** The player at this device, or null for somebody who only watches. */
  me: ForestPlayer | null;
  play: Play;
  /** A window is open. */
  busy: boolean;
  menu: React.ReactNode;
  line: React.ReactNode;
  tip: React.ReactNode;
  shown?: React.ReactNode;
  winter: React.ReactNode;
  points: number | null;
  hand: React.ReactNode;
  clearing: React.ReactNode;
  forest: React.ReactNode;
  players: (toForest: () => void) => React.ReactNode;
}

export const ForestShufflePhone: React.FC<ForestShufflePhoneProps> = ({ state, me, play, busy, menu, line, tip, shown, winter, points, hand, clearing, forest, players }) => {
  const [page, setPage] = useState<Page>(me ? 'hand' : 'forest');
  const idle = play.mine && !play.play && !play.step;
  /** Where this player's next step is. */
  const call: Page | null = !play.mine ? null
    : play.play ? (play.places ? 'forest' : 'hand')
    : play.marking?.zone === 'clearing' || state.drawsThisTurn > 0 || me!.hand.length === 0 ? 'clearing'
    : 'hand';

  const newest = me && newestUid(me);
  const step = `${state.turn} ${state.again} ${state.nextUid} ${play.step?.kind} ${call === 'forest'}`;
  const opened = useRef({ step: '', newest });
  /** Whoever pays may still think again. They go on to the trees with the button. */
  const waits = play.places !== null && play.price > 0;
  // The page for the next step opens by itself, once for every step.
  useEffect(() => {
    if (!call) opened.current.newest = newest;
    if (busy || !call || waits || opened.current.step === step) return;
    const timer = window.setTimeout(() => {
      opened.current = { step, newest };
      if (call !== page) holdTaps();
      setPage(call);
    }, opened.current.newest !== newest ? SEE_RESULT_MS : 0);
    return () => window.clearTimeout(timer);
  }, [call, step, busy, waits, newest]);
  const goTo = (next: Page) => {
    opened.current.step = step;
    setPage(next);
  };

  // A tree that has been planted from the hand: show it.
  const trees = useRef({ id: me?.id, n: me?.forest.length ?? 0 });
  useEffect(() => {
    const now = { id: me?.id, n: me?.forest.length ?? 0 };
    if (now.id === trees.current.id && now.n > trees.current.n) setPage('forest');
    trees.current = now;
  }, [me?.id, me?.forest.length]);

  // After the end, only the forests are still worth a look.
  const over = state.phase === 'finished';
  useEffect(() => { if (over) setPage('forest'); }, [over]);

  const canTake = idle && play.whyNotTake === null;
  return (
    <div className="fs-phone" data-page={page}>
      <header className="fs-ph-top">
        {winter}
        {points !== null && <Points n={points} className="is-mine" />}
        {menu}
      </header>
      <div className="fs-ph-line">{line}</div>

      <main className="fs-ph-body">
        <div className="fs-ph-page is-forest" data-off={page !== 'forest' || undefined}>{play.places && tip}{forest}</div>
        {page === 'hand' && me && (
          <div className="fs-ph-page">
            {!play.places && tip}
            {canTake && state.drawsThisTurn === 0 && (
              <button type="button" className="fs-take" onClick={() => goTo('clearing')}>
                <img src={FS_ASSETS.cardBack} alt="" />
                <span><b>Take cards</b><small>The deck{state.clearing.length > 0 ? ` and ${state.clearing.length} open ${state.clearing.length === 1 ? 'card' : 'cards'}` : ''}</small></span>
                <span className="fs-take-open">{state.clearing.slice(-3).map((id, i) => <img key={`${id} ${i}`} src={cardOf(id).image} alt="" />)}</span>
              </button>
            )}
            <h2>{canTake && state.drawsThisTurn === 0 ? 'Or play a card' : 'Your hand'} <small>{handCount(me)}</small></h2>
            {hand}
          </div>
        )}
        {page === 'clearing' && <div className="fs-ph-page">{tip}{clearing}</div>}
        {page === 'players' && <div className="fs-ph-page">{players(() => goTo('forest'))}</div>}
      </main>

      <div className="fs-ph-bar">
        {play.play || play.step ? <PlayBar play={play} onTrees={page === 'forest' ? undefined : () => goTo('forest')} /> : shown}
      </div>

      <nav className="fs-ph-tabs" aria-label="Pages">
        {PAGES.filter(([id]) => me || id !== 'hand').map(([id, label, Icon]) => (
          <button key={id} type="button" aria-current={page === id ? 'page' : undefined} data-call={(call === id && page !== id) || undefined} onClick={() => goTo(id)}>
            <Icon size={20} aria-hidden="true" />
            <span>{label}</span>
            {id === 'hand' && me && <i>{me.hand.length}</i>}
            {id === 'clearing' && <i>{state.clearing.length}</i>}
          </button>
        ))}
      </nav>
    </div>
  );
};
