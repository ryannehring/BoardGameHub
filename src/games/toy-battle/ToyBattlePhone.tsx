import React, { useState } from 'react';
import { AlertTriangle, Info, Layers, Lock, Map as MapIcon, Plus, ScrollText, Trophy, X } from 'lucide-react';
import { useIsPhoneLandscape } from '../../hub/useViewport';
import { getTroopBackUrl, getTroopImageUrl, HQ_STAR_BLUE_URL, HQ_STAR_RED_URL, MEDAL_IMAGE_URL } from './assets';
import { describeBaseChoice, pendingBaseIds } from './baseChoices';
import { TROOP_DEFS } from './data';
import { ToyBattleBoard, type ToyBattleBoardProps } from './ToyBattleBoard';
import { canPlayerDraw, getValidTargetBaseIds, MAX_RACK_SIZE } from './toyBattleEngine';
import { tvPrompt } from './tvStatus';
import './toyBattleTv.css';
import type { BaseNodeDef, ToyBattleState, ToyPendingAction, TroopKind, TroopTile } from './types';

const PENDING_PROMPT: Record<ToyPendingAction['type'], string> = {
  jumbo_discard: 'Jumbo: tap a glowing enemy to knock it out.',
  capn_extra_deploy: 'Cap’n: pick 1 more troop to place.',
  castle_retreat: 'Watchtower: tap a glowing troop to call it back.',
  cemetery_revive: 'Pumpkin: pick a discarded troop to revive.',
  volcano_erupt_pick_enemy: 'Volcano: tap a glowing enemy to push.',
  volcano_erupt_pick_dest: 'Volcano: tap the base to push it to.',
};

export interface ToyBattlePhoneProps {
  state: ToyBattleState;
  /** The squad held on this phone. */
  seat: 0 | 1;
  /** Say "you" for this squad. Off when two people share the phone. */
  isYou: boolean;
  rackVisible: boolean;
  canAct: boolean;
  menu: React.ReactNode;
  logDrawer: React.ReactNode;
  board: Omit<ToyBattleBoardProps, 'state' | 'onBaseClick' | 'landscape' | 'pickedBaseId'>;
  selectedTile: TroopTile | null;
  onSelect: (tileId: string | null) => void;
  onDraw: () => void;
  onChooseBase: (base: BaseNodeDef) => void;
  onRevive: (tileId: string) => void;
  onSkip: () => void;
  onInspectTroop: (kind: TroopKind) => void;
  onInspectBase: (base: BaseNodeDef) => void;
  onShowDiscard: (playerIndex: 0 | 1) => void;
  onShowLog: () => void;
  onShowResult: () => void;
}

/** One screen for every phone: the rack, or the board when a move needs a base. */
export const ToyBattlePhone: React.FC<ToyBattlePhoneProps> = ({
  state, seat, isYou, rackVisible, canAct, menu, logDrawer, board, selectedTile, onSelect, onDraw, onChooseBase,
  onRevive, onSkip, onInspectTroop, onInspectBase, onShowDiscard, onShowLog, onShowResult,
}) => {
  const landscape = useIsPhoneLandscape();
  const rival: 0 | 1 = seat === 0 ? 1 : 0;
  const me = state.players[seat];
  const pending = canAct ? state.pending : null;
  const over = state.winnerIndex !== null;
  const targets = pendingBaseIds(pending).length > 0 ? board.pendingBaseTargets : board.deployTargets;
  // Names the open choice, so taps and toggles made for an earlier one do not carry over.
  const choice = `${state.log.length}:${state.turn}:${seat}:${canAct}:${pending?.type ?? ''}:${selectedTile?.id ?? ''}`;
  const needsBase = targets.size > 0;

  const [boardToggle, setBoardToggle] = useState<{ needsBase: boolean; choice: string; open: boolean } | null>(null);
  const [picked, setPicked] = useState<{ choice: string; base: BaseNodeDef } | null>(null);
  const [revive, setRevive] = useState<{ choice: string; tile: TroopTile } | null>(null);
  const [armed, setArmed] = useState<{ choice: string; action: 'draw' | 'skip' } | null>(null);

  // A board opened just to look stays open; one opened or closed for a choice follows that choice.
  const toggled = boardToggle && (needsBase ? boardToggle.choice === choice : !boardToggle.needsBase);
  const boardOpen = toggled ? boardToggle.open : needsBase;
  const openBoard = (open: boolean) => setBoardToggle({ needsBase, choice, open });

  const pickedBase = picked?.choice === choice && targets.has(picked.base.id) ? picked.base : null;
  const reviving = pending?.type === 'cemetery_revive';
  const reviveTile = reviving && revive?.choice === choice ? revive.tile : null;
  const armedAction = armed?.choice === choice ? armed.action : null;
  const placing = canAct && (!pending || pending.type === 'capn_extra_deploy');
  const drawCount = Math.min(2, me.reserve.length, MAX_RACK_SIZE - me.rack.length);
  const canDraw = placing && !pending && canPlayerDraw(state, seat);
  const info = pickedBase ? describeBaseChoice(state, selectedTile?.id ?? null, pickedBase.id) : null;
  const hqAtRisk = !over && me.hqBaseIds.some((id) => board.threatenedHqIds.has(id));

  const status = tvPrompt(state);
  const prompt = over
    ? isYou && state.winnerIndex === seat ? 'You win!' : status.title
    : !canAct
    ? state.pending ? status.title : `Waiting for ${state.players[state.currentPlayerIndex].name}`
    : selectedTile
    ? `Tap a glowing base for ${TROOP_DEFS[selectedTile.kind].name}.`
    : pending
    ? PENDING_PROMPT[pending.type]
    : `${isYou ? 'Your' : `${me.name}’s`} turn: pick a troop${canDraw ? ` or draw ${drawCount}` : ''}.`;

  const card = (tile: TroopTile) => {
    const def = TROOP_DEFS[tile.kind];
    const pinned = !reviving && me.pinnedTileId === tile.id;
    if (!rackVisible || pinned) {
      return (
        <div key={tile.id} className="tb-ph-card is-hidden">
          <div className="tb-ph-card-main">
            <img src={getTroopBackUrl(seat)} alt="Hidden troop" />
            {pinned && (
              <span>
                <b><Lock size={14} /> Pinned</b>
                <small>Cannot move until {isYou ? 'your' : 'this'} turn ends</small>
              </span>
            )}
          </div>
        </div>
      );
    }
    const bases = reviving || !placing ? 0 : getValidTargetBaseIds(state, seat, tile).length;
    const usable = reviving || bases > 0;
    const on = reviving && reviveTile?.id === tile.id;
    return (
      <div key={tile.id} className={`tb-ph-card${usable ? ' is-usable' : placing ? ' is-dim' : ''}${on ? ' is-on' : ''}`}>
        <button
          type="button"
          className="tb-ph-card-main"
          aria-pressed={reviving ? on : undefined}
          onClick={() => {
            if (reviving) setRevive({ choice, tile });
            else if (usable) onSelect(tile.id);
            else onInspectTroop(tile.kind);
          }}
        >
          <img src={getTroopImageUrl(seat, tile.kind)} alt="" />
          <span>
            <b>{def.name} <i>{def.badge}</i></b>
            <small>{def.shortEffect}</small>
            {placing && <em>{bases ? `${bases} ${bases === 1 ? 'base' : 'bases'}` : 'No base in reach'}</em>}
          </span>
        </button>
        <button type="button" className="tb-ph-card-info" aria-label={`About ${def.name}`} onClick={() => onInspectTroop(tile.kind)}>
          <Info size={16} />
        </button>
      </div>
    );
  };

  const boardButton = (
    <button type="button" className="tb-ph-btn" onClick={() => openBoard(true)}>
      <MapIcon size={18} /> Board
    </button>
  );
  const skipButton = pending && (
    <button type="button" className="tb-ph-btn" onClick={() => setArmed({ choice, action: 'skip' })}>
      Skip
    </button>
  );

  const actions = () => {
    if (armedAction) {
      return (
        <>
          <button type="button" className="tb-ph-btn is-square" aria-label="Cancel" onClick={() => setArmed(null)}>
            <X size={20} />
          </button>
          <button type="button" className="tb-ph-btn is-main" onClick={armedAction === 'draw' ? onDraw : onSkip}>
            {armedAction === 'draw' ? `Draw ${drawCount} and end turn` : 'Skip this effect'}
          </button>
        </>
      );
    }
    if (pickedBase && info) {
      return (
        <>
          <button type="button" className="tb-ph-btn is-square" aria-label="Pick another base" onClick={() => setPicked(null)}>
            <X size={20} />
          </button>
          <button type="button" className="tb-ph-btn is-main" onClick={() => onChooseBase(pickedBase)}>
            {info.action}
          </button>
        </>
      );
    }
    if (boardOpen) {
      return (
        <>
          {!selectedTile && skipButton}
          <button
            type="button"
            className="tb-ph-btn"
            onClick={() => {
              if (selectedTile) onSelect(null);
              openBoard(false);
            }}
          >
            <Layers size={18} /> {selectedTile ? 'Pick another troop' : 'Back to troops'}
          </button>
        </>
      );
    }
    if (over) {
      return (
        <>
          {boardButton}
          <button type="button" className="tb-ph-btn is-main" onClick={onShowResult}><Trophy size={18} /> Result</button>
        </>
      );
    }
    if (reviving) {
      return (
        <>
          {boardButton}
          {skipButton}
          <button type="button" className="tb-ph-btn is-main" disabled={!reviveTile} onClick={() => reviveTile && onRevive(reviveTile.id)}>
            {reviveTile ? `Revive ${TROOP_DEFS[reviveTile.kind].name}` : 'Revive'}
          </button>
        </>
      );
    }
    if (needsBase) {
      return (
        <>
          {skipButton}
          <button type="button" className="tb-ph-btn is-main" onClick={() => openBoard(true)}><MapIcon size={18} /> Show board</button>
        </>
      );
    }
    return (
      <>
        {boardButton}
        {skipButton}
        {!pending && (
          <button type="button" className="tb-ph-btn is-main" disabled={!canDraw} onClick={() => setArmed({ choice, action: 'draw' })}>
            <Plus size={18} />
            {me.reserve.length === 0 ? 'Bag is empty' : me.rack.length >= MAX_RACK_SIZE ? 'Rack is full' : `Draw ${drawCount}`}
          </button>
        )}
      </>
    );
  };

  const squad = (idx: 0 | 1) => {
    const p = state.players[idx];
    return (
      <div className={`tb-ph-squad is-${idx === 0 ? 'blue' : 'red'}`}>
        <div className="tb-ph-squad-name">
          <b>{idx === seat && isYou ? 'You' : p.name}</b>
          <small>{p.rack.length} in rack · {p.reserve.length} in bag</small>
        </div>
        {idx === rival && (
          <span className="tb-ph-backs" aria-hidden="true">
            {p.rack.map((tile) => (
              <img key={tile.id} src={getTroopBackUrl(idx)} alt="" className={p.pinnedTileId === tile.id ? 'is-pinned' : undefined} />
            ))}
          </span>
        )}
        <button type="button" className="tb-ph-btn" disabled={p.discard.length === 0} onClick={() => onShowDiscard(idx)}>
          Discard {p.discard.length}
        </button>
      </div>
    );
  };

  const rack = reviving ? me.discard : me.rack;
  return (
    <div className="tb-ph" data-board={boardOpen}>
      <header className="tb-ph-top">
        {([0, 1] as const).map((idx) => {
          const p = state.players[idx];
          return (
            <div
              key={p.id}
              className={`tb-ph-score is-${idx === 0 ? 'blue' : 'red'}${state.currentPlayerIndex === idx && !over ? ' is-turn' : ''}`}
              role="img"
              aria-label={`${p.name}: ${p.medals} of ${state.medalGoal} medals`}
            >
              <img src={idx === 0 ? HQ_STAR_BLUE_URL : HQ_STAR_RED_URL} alt="" />
              <span>{idx === seat && isYou ? 'You' : p.name}</span>
              <b><img src={MEDAL_IMAGE_URL} alt="" />{p.medals}/{state.medalGoal}</b>
            </div>
          );
        })}
        {menu}
      </header>

      <div className="tb-ph-prompt" data-active={canAct}>
        {selectedTile && <img src={getTroopImageUrl(seat, selectedTile.kind)} alt="" />}
        <div>
          <p role="status">{pickedBase ? 'Use this base?' : prompt}</p>
          {info
            ? info.lines.map((line) => <small key={line}>{line}</small>)
            : selectedTile && <small>{TROOP_DEFS[selectedTile.kind].shortEffect}</small>}
          {hqAtRisk && !info && (
            <small className="tb-ph-warn"><AlertTriangle size={13} /> {isYou ? 'Your' : `${me.name}’s`} HQ can be reached</small>
          )}
        </div>
      </div>

      {boardOpen ? (
        <main className="tb-ph-board tb-board-fit">
          <ToyBattleBoard
            {...board}
            state={state}
            landscape={landscape}
            pickedBaseId={pickedBase?.id}
            onBaseClick={(base) => (targets.has(base.id) ? setPicked({ choice, base }) : onInspectBase(base))}
          />
        </main>
      ) : (
        <main className="tb-ph-rack" aria-label={reviving ? 'Discarded troops' : `${me.name} troops`}>
          {rack.length ? rack.map(card) : <p>No troops left. {me.reserve.length ? 'Draw from the bag.' : ''}</p>}
        </main>
      )}

      {!boardOpen && (
        <section className="tb-ph-squads" aria-label="Squads">
          {squad(rival)}
          {squad(seat)}
          <button type="button" className="tb-ph-log" onClick={onShowLog} aria-label="Open the battle log">
            <ScrollText size={16} /> <span>{state.log[0]?.message}</span>
          </button>
        </section>
      )}

      <footer className="tb-ph-actions">{actions()}</footer>
      {logDrawer}
    </div>
  );
};
