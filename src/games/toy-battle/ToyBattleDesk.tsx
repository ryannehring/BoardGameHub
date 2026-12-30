import React from 'react';
import { AlertTriangle, ArrowLeft, Bot, Info, Lock, Plus, ScrollText, Shield, SkipForward, UserPlus, X } from 'lucide-react';
import { CardHandFan } from '../../hub/CardHandFan';
import { CoachTip, useFirstTimeTips } from '../../hub/partyCoach';
import type { SetupChoreographyResult } from '../../hub/useSetupChoreography';
import { useIsTouch, useMediaQuery } from '../../hub/useViewport';
import { getTroopBackUrl, getTroopImageUrl, HQ_STAR_BLUE_URL, HQ_STAR_RED_URL, MEDAL_IMAGE_URL } from './assets';
import { ruleCounts, TERRAINS, TROOP_DEFS } from './data';
import { ToyBattleBoard } from './ToyBattleBoard';
import type { ToyBattleTableView } from './ToyBattlePhone';
import { latestTurns } from './story';
import { getValidTargetBaseIds, MAX_RACK_SIZE, rivalOf, troopLabel } from './toyBattleEngine';
import type { TroopTile } from './types';

interface ToyBattleDeskProps extends ToyBattleTableView {
  setup: SetupChoreographyResult;
  onShowLog: () => void;
  onShowBoards: () => void;
  onTakeSeat?: () => void;
}

/** The table on a laptop or a tablet: the board in the middle, the hand in front. */
export const ToyBattleDesk: React.FC<ToyBattleDeskProps> = ({
  state, seat, reader, play, prompt, menu, board, newTiles, result, setup, onInspectTroop, onInspectBase, onShowLost, onShowLog, onShowBoards, onTakeSeat,
}) => {
  const isTouch = useIsTouch();
  const landscape = useMediaQuery('(min-aspect-ratio: 1/1)');
  const tips = useFirstTimeTips('toy-battle');
  const terrain = TERRAINS[state.terrainId];
  const over = state.winnerIndex !== null;
  /** Somebody who only watches sees both hands from behind. */
  const dock = seat ?? 0;
  const rival = rivalOf(dock);
  const me = state.players[dock];
  const them = state.players[rival];
  const side = (i: 0 | 1) => (i === 0 ? 'is-blue' : 'is-red');
  const usable = (tile: TroopTile) => play.placing && me.pinnedTileId !== tile.id && getValidTargetBaseIds(state, dock, tile).length > 0;
  const turns = latestTurns(state, reader, 6);
  /** With a mouse a base answers at once: what happens there is written above the board while the mouse is on it. */
  const mustConfirm = play.ask?.action && (isTouch || !play.baseId);
  const drawWhy = !play.canAct || state.pending ? `${me.reserve.length} in the bag`
    : play.draws ? 'instead of placing one'
    : me.rack.length >= MAX_RACK_SIZE ? 'Your hand is full' : 'Your bag is empty';

  return (
    <div className="tb-desk">
      <header className="tb-top">
        <strong className="tb-brand font-display">Toy Battle</strong>
        <button type="button" className="tb-btn tb-board-name" onClick={onShowBoards}><Shield size={16} aria-hidden="true" /> {terrain.name}</button>
        <div className={`tb-scores ${setup.waveClass('hud', 'slide')}`}>
          {state.players.map((p, i) => (
            <div
              key={p.id} className={`tb-score ${side(i as 0 | 1)}`} data-turn={(state.currentPlayerIndex === i && !over) || undefined}
              role="img" aria-label={`${i === reader ? 'You' : p.name}: ${p.medals} of ${state.medalGoal} medals`}
            >
              <img src={i === 0 ? HQ_STAR_BLUE_URL : HQ_STAR_RED_URL} alt="" />
              <span>{i === reader ? 'You' : p.name}</span>
              {p.isAi && <Bot size={16} aria-hidden="true" />}
              <i>{Array.from({ length: state.medalGoal }, (_, n) => <img key={n} src={MEDAL_IMAGE_URL} alt="" data-open={n >= p.medals || undefined} />)}</i>
              <b>{p.medals}/{state.medalGoal}</b>
              {p.hqBaseIds.some((id) => board.threatenedHqIds.has(id)) && <AlertTriangle className="tb-alarm" size={18} aria-label="The way to these headquarters is open" />}
            </div>
          ))}
        </div>
        {menu}
      </header>

      <div className="tb-now">
        {prompt}
        <div className="tb-now-actions">
          {mustConfirm ? (
            <>
              <button type="button" className="tb-btn" onClick={play.cancel}><ArrowLeft size={18} aria-hidden="true" /> Go back</button>
              <button type="button" className="tb-btn is-main" onClick={play.confirm}>{play.ask!.action}</button>
            </>
          ) : play.tile ? <button type="button" className="tb-btn" onClick={() => play.pickTile(null)}><X size={18} aria-hidden="true" /> Another troop</button>
            : play.canAct && state.pending ? <button type="button" className="tb-btn" onClick={() => play.arm('skip')}><SkipForward size={18} aria-hidden="true" /> Skip</button>
            : null}
          {onTakeSeat && <button type="button" className="tb-btn" onClick={onTakeSeat}><UserPlus size={18} aria-hidden="true" /> Take a seat</button>}
          {result}
        </div>
      </div>

      <aside className={`tb-pod tb-pod-board ${setup.waveClass('hud', 'slide')}`} style={setup.itemStyle('hud', 1, 90)}>
        {ruleCounts(terrain, state.specialBasesEnabled) && (
          <button type="button" className="tb-panel" onClick={onShowBoards}>
            <b><Shield size={16} aria-hidden="true" /> {terrain.specialTitle}</b>
            <span>{terrain.specialRule}</span>
          </button>
        )}
        <button type="button" className="tb-panel" onClick={onShowLog}>
          <b><ScrollText size={16} aria-hidden="true" /> What happened</b>
          <ol>{turns.length ? turns.map((turn) => <li key={turn.move}>{turn.text}</li>) : <li>Nothing yet.</li>}</ol>
          {turns.length > 0 && <span className="tb-panel-hint">See all moves</span>}
        </button>
      </aside>

      <main className={`tb-stage tb-board-fit ${setup.waveClass('bases', 'drop')}`}>
        <ToyBattleBoard
          {...board} landscape={landscape} pickedBaseId={play.baseId} pickedTile={play.tile}
          onBaseClick={(base) => (!play.targets.has(base.id) ? onInspectBase(base) : isTouch ? play.pickBase(base.id) : play.placeOn(base.id))}
          onBaseHover={isTouch ? undefined : (base) => play.pickBase(base && play.targets.has(base.id) ? base.id : null)}
        />
      </main>

      <aside className={`tb-pod tb-pod-rival ${setup.waveClass('hud', 'slide')}`} style={setup.itemStyle('hud', 2, 90)}>
        <div className={`tb-panel ${side(rival)}`}>
          <b>{them.name}{them.isAi && <Bot size={16} aria-hidden="true" />}</b>
          <span>{them.rack.length} in hand · {them.reserve.length} in the bag</span>
          <div className="tb-backs" aria-hidden="true">
            {them.rack.map((tile) => <img key={tile.id} src={getTroopBackUrl(rival)} alt="" className={them.pinnedTileId === tile.id ? 'is-locked' : undefined} />)}
          </div>
          {them.pinnedTileId && <span><Lock size={14} aria-hidden="true" /> 1 is locked this turn</span>}
          <button type="button" className="tb-btn" disabled={them.discard.length === 0} onClick={() => onShowLost(rival)}>Lost troops: {them.discard.length}</button>
        </div>
      </aside>

      {play.reviving && (
        <section className="tb-revive" aria-label="Your lost troops">
          <h2>Which one comes back?</h2>
          <ul className="tb-tiles">
            {me.discard.map((tile) => (
              <li key={tile.id}>
                <button type="button" aria-pressed={play.lost?.id === tile.id} onClick={() => play.pickLost(tile.id)}>
                  <img src={getTroopImageUrl(dock, tile.kind)} alt="" />
                  <b>{troopLabel(tile)}</b>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={`tb-dock ${side(dock)}`} data-turn={(state.currentPlayerIndex === dock && !over) || undefined} aria-label={reader === dock ? 'Your troops' : `${me.name}’s troops`}>
        <button
          type="button" className={`tb-bag ${setup.waveClass('rack', 'slide')}`} style={setup.itemStyle('rack', 0, 75)} disabled={!play.draws}
          onClick={() => (isTouch ? play.arm('draw') : play.draw())}
        >
          <img src={getTroopBackUrl(dock)} alt="" />
          <span><b><Plus size={15} aria-hidden="true" />Draw {play.draws || 2}</b><small>{drawWhy}</small></span>
        </button>

        <div className="tb-hand">
          <p>
            {reader === dock ? 'Your troops' : `${me.name}’s troops`}: {me.rack.length} of {MAX_RACK_SIZE}
            {me.pinnedTileId && <span><Lock size={14} aria-hidden="true" /> 1 is locked until {reader === dock ? 'your' : 'this'} turn ends</span>}
          </p>
          {play.placing && !state.pending && (
            <div className="tc-theme tb-tip" data-theme="arcade">
              <CoachTip tips={tips} id="hand" title="Your troops">The glowing ones fit on a base now. {isTouch ? 'Tap' : 'Click'} one to see where. The small i tells what it does.</CoachTip>
            </div>
          )}
          <CardHandFan<TroopTile>
            items={me.rack}
            getKey={(tile) => tile.id}
            className="tb-hand-fan"
            maxStepDeg={3.2}
            maxHalfSpreadDeg={8}
            arcDepth={1.2}
            maxDropPx={9}
            mobileLayout="scroll"
            ariaLabel="Troops in the hand"
            getSlotClassName={() => setup.waveClass('rack', 'deal')}
            getSlotStyle={(_, idx) => setup.itemStyle('rack', idx, 70)}
            empty={<div className="tb-hand-empty">{play.canAct && play.draws ? 'No troops in your hand. Draw some from your bag.' : `No troops in ${reader === dock ? 'your' : `${me.name}’s`} hand.`}</div>}
            isSelected={(tile) => play.tile?.id === tile.id}
            isPlayable={(tile) => seat !== null && usable(tile)}
            isDim={(tile) => seat !== null && (me.pinnedTileId === tile.id || (play.canAct && !usable(tile)))}
            renderItem={(tile) => {
              const def = TROOP_DEFS[tile.kind];
              if (seat === null || me.pinnedTileId === tile.id) {
                return (
                  <div className="tb-tile">
                    <img src={getTroopBackUrl(dock)} alt={seat === null ? 'A hidden troop' : 'A locked troop'} />
                    {me.pinnedTileId === tile.id && <mark className="is-locked"><Lock size={12} aria-hidden="true" /> Locked</mark>}
                  </div>
                );
              }
              const canPick = usable(tile);
              return (
                <div className="tb-tile">
                  <button
                    type="button" data-usable={canPick || undefined} title={`${troopLabel(tile)}: ${def.shortEffect}`}
                    onClick={() => (canPick ? play.pickTile(play.tile?.id === tile.id ? null : tile.id) : onInspectTroop(tile.kind))}
                  >
                    <img src={getTroopImageUrl(dock, tile.kind)} alt={`${troopLabel(tile)}: ${def.shortEffect}`} />
                  </button>
                  {newTiles.has(tile.id) && <mark>New</mark>}
                  <button type="button" className="tb-tile-info" aria-label={`About ${def.name}`} onClick={() => onInspectTroop(tile.kind)}><Info size={13} aria-hidden="true" /></button>
                </div>
              );
            }}
          />
        </div>

        <button type="button" className={`tb-bag ${setup.waveClass('rack', 'slide')}`} style={setup.itemStyle('rack', 1, 75)} disabled={me.discard.length === 0} onClick={() => onShowLost(dock)}>
          {me.discard.length > 0 ? <img src={getTroopImageUrl(dock, me.discard[me.discard.length - 1].kind)} alt="" /> : <i aria-hidden="true" />}
          <span><b>Lost troops</b><small>{me.discard.length || 'None so far'}</small></span>
        </button>
      </section>
    </div>
  );
};
