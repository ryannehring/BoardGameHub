import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, Info, Layers, Lock, Map as MapIcon, Plus, UserPlus, X } from 'lucide-react';
import { CoachTip, useFirstTimeTips } from '../../hub/partyCoach';
import { holdTaps } from '../../hub/taps';
import { useIsPhoneLandscape } from '../../hub/useViewport';
import { getTroopBackUrl, getTroopImageUrl, MEDAL_IMAGE_URL } from './assets';
import { TROOP_DEFS } from './data';
import type { Reader } from './story';
import { ToyBattleBoard, type ToyBattleBoardProps } from './ToyBattleBoard';
import { counted, getValidTargetBaseIds, MAX_RACK_SIZE, rivalOf } from './toyBattleEngine';
import type { BaseNodeDef, ToyBattleState, TroopKind, TroopTile } from './types';
import { useChoice, type Play } from './usePlay';

/** What a table shows, on a phone as well as on a laptop. */
export interface ToyBattleTableView {
  state: ToyBattleState;
  /** The player whose troops lie in front, or null for somebody who only watches. */
  seat: 0 | 1 | null;
  /** Who is called "you". Nobody, when two people share the device. */
  reader: Reader;
  play: Play;
  /** Whose turn it is, or what the picked troop and base will do. */
  prompt: React.ReactNode;
  menu: React.ReactNode;
  board: ToyBattleBoardProps;
  newTiles: ReadonlySet<string>;
  /** The way back to the result, after a look at the board. */
  result: React.ReactNode;
  onInspectTroop: (kind: TroopKind) => void;
  onInspectBase: (base: BaseNodeDef) => void;
  onShowLost: (seat: 0 | 1) => void;
}

interface ToyBattlePhoneProps extends ToyBattleTableView {
  /** The board is on a big screen in the room, so the phone shows the hand. */
  hasTv: boolean;
  /** The big screen plays a scene, and this player has seen enough of it. */
  onGoOn?: () => void;
  onTakeSeat?: () => void;
}

/** The board stays open this long after the other player’s move, before the hand comes up. */
const LOOK_MS = 3000;
/** After an own move the next step comes as soon as the troop stands. */
const OWN_STEP_MS = 1600;
/** So long the new troops are on the screen after a draw. */
const DRAWN_MS = 3500;
/** The box above the board, see .tb-ph-prompt. */
const PROMPT_HEIGHT = 92;

/** One screen for every phone: the hand, or the board while a base is needed and while the other one plays. */
export const ToyBattlePhone: React.FC<ToyBattlePhoneProps> = ({
  state, seat, reader, play, prompt, menu, board, newTiles, result, hasTv, onInspectTroop, onInspectBase, onShowLost, onGoOn, onTakeSeat,
}) => {
  const landscape = useIsPhoneLandscape();
  const tips = useFirstTimeTips('toy-battle');
  const { events } = state;
  const newest = events?.[events.length - 1];
  const over = state.winnerIndex !== null;
  const me = seat === null ? null : state.players[seat];
  const needsBase = play.targets.size > 0;

  // The turn has come: first a look at what has just happened on the board.
  const turnKey = play.canAct ? `${state.turn}:${newest?.id ?? 0}` : '';
  const [looked, setLooked] = useState('');
  const ownStep = newest?.by === seat;
  useEffect(() => {
    if (!turnKey) return;
    const timer = window.setTimeout(() => setLooked(turnKey), ownStep ? OWN_STEP_MS : LOOK_MS);
    return () => window.clearTimeout(timer);
  }, [turnKey, ownStep]);

  // The turn has ended with a draw: first a look at the new troops.
  const drawId = newest?.kind === 'drew' && ownStep ? newest.id : 0;
  const [drawSeen, setDrawSeen] = useState(drawId);
  useEffect(() => {
    if (drawId === drawSeen) return;
    const timer = window.setTimeout(() => setDrawSeen(drawId), DRAWN_MS);
    return () => window.clearTimeout(timer);
  }, [drawId, drawSeen]);

  const comes = !hasTv && (play.canAct ? looked !== turnKey : !drawId || drawId === drawSeen);
  // The board and the hand change places by themselves, and the buttons below them when the turn comes.
  useLayoutEffect(() => holdTaps(), [comes, play.canAct]);
  const [opened, setOpened] = useChoice<boolean | null>([state.turn, state.currentPlayerIndex, play.canAct, needsBase, over].join(), null);
  const boardOpen = !me || (opened ?? (comes || needsBase || over));

  // Long words are set smaller, so that the board stays where it is while a finger tries one base after the other.
  const promptBox = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = promptBox.current!;
    delete box.dataset.tight;
    for (const tight of ['1', '2']) {
      if (landscape || box.offsetHeight <= PROMPT_HEIGHT + 1) return;
      box.dataset.tight = tight;
    }
  });

  const card = (tile: TroopTile) => {
    const def = TROOP_DEFS[tile.kind];
    if (!play.reviving && me!.pinnedTileId === tile.id) {
      return (
        <div key={tile.id} className="tb-ph-card is-locked">
          <div className="tb-ph-card-main">
            <img src={getTroopBackUrl(seat!)} alt="" />
            <span><b><Lock size={14} aria-hidden="true" /> Locked</b><small>until your turn ends</small></span>
          </div>
        </div>
      );
    }
    const bases = play.placing ? getValidTargetBaseIds(state, seat!, tile).length : 0;
    const usable = play.reviving || bases > 0;
    const on = play.lost?.id === tile.id;
    return (
      <div key={tile.id} className={`tb-ph-card${usable ? ' is-usable' : play.placing ? ' is-dim' : ''}${on ? ' is-on' : ''}`}>
        <button
          type="button" className="tb-ph-card-main" aria-pressed={play.reviving ? on : undefined}
          onClick={() => (play.reviving ? play.pickLost(tile.id) : usable ? play.pickTile(tile.id) : onInspectTroop(tile.kind))}
        >
          <img src={getTroopImageUrl(seat!, tile.kind)} alt="" />
          <span>
            <b>{def.name} {def.badge && <i>{def.badge}</i>}</b>
            <small>{def.shortEffect}</small>
            {play.placing && <em>{bases ? `Fits ${counted(bases, 'base')}` : 'Fits nowhere now'}</em>}
          </span>
        </button>
        {newTiles.has(tile.id) && <mark>New</mark>}
        <button type="button" className="tb-ph-card-info" aria-label={`About ${def.name}`} onClick={() => onInspectTroop(tile.kind)}><Info size={17} aria-hidden="true" /></button>
      </div>
    );
  };

  const hand = play.reviving ? me!.discard : me?.rack ?? [];
  const actions = () => {
    const { ask } = play;
    if (onGoOn) return <button type="button" className="tb-btn is-main" onClick={onGoOn}><Check size={18} aria-hidden="true" /> Seen it, go on</button>;
    if (ask?.action) {
      return (
        <>
          <button type="button" className="tb-btn is-square" aria-label="Go back" onClick={play.cancel}><X size={22} aria-hidden="true" /></button>
          <button type="button" className="tb-btn is-main" onClick={play.confirm}>{ask.action}</button>
        </>
      );
    }
    if (!me) return onTakeSeat ? <button type="button" className="tb-btn" onClick={onTakeSeat}><UserPlus size={18} aria-hidden="true" /> Take a seat</button> : result;
    const skip = play.canAct && state.pending && !play.tile && <button type="button" className="tb-btn" onClick={() => play.arm('skip')}>Skip</button>;
    if (play.tile) return <button type="button" className="tb-btn" onClick={() => play.pickTile(null)}><ArrowLeft size={18} aria-hidden="true" /> Another troop</button>;
    if (boardOpen) {
      return <>{skip}<button type="button" className="tb-btn" onClick={() => setOpened(false)}><Layers size={18} aria-hidden="true" /> {play.reviving ? 'Lost troops' : 'Your troops'}</button>{result}</>;
    }
    return (
      <>
        <button type="button" className={`tb-btn${needsBase ? ' is-main' : ''}`} onClick={() => setOpened(true)}><MapIcon size={18} aria-hidden="true" /> Board</button>
        {skip}
        {play.canAct && !state.pending && (
          <button type="button" className="tb-btn is-main" disabled={!play.draws} onClick={() => play.arm('draw')}>
            {play.draws ? <><Plus size={18} aria-hidden="true" /> Draw {play.draws}</> : me.rack.length >= MAX_RACK_SIZE ? 'Your hand is full' : 'Your bag is empty'}
          </button>
        )}
        {result}
      </>
    );
  };

  const squad = (i: 0 | 1) => {
    const p = state.players[i];
    return (
      <div key={p.id} className={`tb-ph-squad ${i === 0 ? 'is-blue' : 'is-red'}`}>
        <b>{i === reader ? 'You' : p.name}</b>
        <span>{p.rack.length} in hand{p.pinnedTileId ? ', 1 locked' : ''} · {p.reserve.length} in the bag</span>
        <button type="button" className="tb-btn" disabled={p.discard.length === 0} onClick={() => onShowLost(i)}>{p.discard.length} lost</button>
      </div>
    );
  };

  return (
    <div className="tb-ph">
      <header className="tb-ph-top">
        {state.players.map((p, i) => (
          <div
            key={p.id} className={`tb-ph-score ${i === 0 ? 'is-blue' : 'is-red'}`} data-turn={(state.currentPlayerIndex === i && !over) || undefined}
            role="img" aria-label={`${i === reader ? 'You' : p.name}: ${p.medals} of ${state.medalGoal} medals`}
          >
            <span>{i === reader ? 'You' : p.name}</span>
            <b><img src={MEDAL_IMAGE_URL} alt="" />{p.medals}/{state.medalGoal}</b>
          </div>
        ))}
        {menu}
      </header>

      <div ref={promptBox} className="tb-ph-prompt">{prompt}</div>

      {/* It stays there behind the hand, so that it can show what has moved since. */}
      <main className="tb-ph-board tb-board-fit" data-off={!boardOpen || undefined}>
        <ToyBattleBoard
          {...board} landscape={landscape} big pickedBaseId={play.baseId} pickedTile={play.tile}
          onBaseClick={(base) => (play.targets.has(base.id) ? play.pickBase(base.id) : onInspectBase(base))}
        />
      </main>
      {!boardOpen && me && (
        <div className="tb-ph-hold">
          <main className="tb-ph-hand" aria-label={play.reviving ? 'Your lost troops' : 'Your troops'}>
            {play.placing && !play.reviving && hand.length > 0 && (
              <div className="tc-theme" data-theme="arcade">
                <CoachTip tips={tips} id="hand" title="Your troops">Tap one to see where it can go and what it does there. You still decide after that.</CoachTip>
              </div>
            )}
            {hand.length ? hand.map(card) : <p>{play.canAct ? 'You have no troops in your hand.' : 'No troops in your hand.'}</p>}
          </main>
          <section className="tb-ph-squads" aria-label="Both armies">{squad(rivalOf(seat!))}{squad(seat!)}</section>
        </div>
      )}

      <footer className="tb-ph-actions">{actions()}</footer>
    </div>
  );
};
