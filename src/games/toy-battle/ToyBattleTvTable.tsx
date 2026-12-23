import React from 'react';
import { Shield } from 'lucide-react';
import { TvTable } from '../../hub/tvRoom';
import { getTroopBackUrl, getTroopImageUrl, MEDAL_IMAGE_URL, TABLE_BG_URL } from './assets';
import { pendingBaseIds } from './baseChoices';
import { TERRAINS, TROOP_DEFS } from './data';
import { ToyBattleBoard, type ToyBattleBoardProps } from './ToyBattleBoard';
import { MAX_RACK_SIZE } from './toyBattleEngine';
import { seatStatus, tvPrompt } from './tvStatus';
import './toyBattleTv.css';
import type { ToyBattleState } from './types';

const NO_TARGETS = new Set<string>();

export interface ToyBattleTvTableProps {
  state: ToyBattleState;
  roomId: string;
  connected: boolean;
  menu: React.ReactNode;
  board: Pick<ToyBattleBoardProps, 'threatenedHqIds' | 'recentDeployBaseId' | 'recentCaptureBaseId' | 'recentClaimedRegionIds'>;
  boardClassName: string;
  showJoin: boolean;
  onShowJoin: (open: boolean) => void;
}

/** The TV during play: the board on its side with Blue on the left, and only public facts. */
export const ToyBattleTvTable: React.FC<ToyBattleTvTableProps> = ({
  state, roomId, connected, menu, board, boardClassName, showJoin, onShowJoin,
}) => {
  const terrain = TERRAINS[state.terrainId];
  const prompt = tvPrompt(state);
  const promptSeat = prompt.playerIndex;
  return (
    <TvTable
      gameType="toy-battle"
      roomId={roomId}
      connected={connected}
      kicker={`Turn ${state.turn}`}
      phase={terrain.name}
      prompt={{
        title: prompt.title,
        text: prompt.text,
        color: promptSeat === null ? undefined : state.players[promptSeat].color,
      }}
      menu={menu}
      board={
        <div className={`tb-tv-board tb-board-fit ${boardClassName}`}>
          <ToyBattleBoard
            {...board}
            state={state}
            deployTargets={NO_TARGETS}
            pendingBaseTargets={new Set(pendingBaseIds(state.pending))}
            landscape
          />
        </div>
      }
      side={
        <>
          <section className="tb-tv-card">
            <h2>How to win</h2>
            <p>Take an enemy HQ, or be first to {state.medalGoal} medals.</p>
          </section>
          {state.specialBasesEnabled && (
            <section className="tb-tv-card">
              <h2><Shield /> {terrain.specialTitle}</h2>
              <p>{terrain.specialRule}</p>
            </section>
          )}
          {state.players.some((p) => p.discard.length > 0) && (
            <section className="tb-tv-card">
              <h2>Discarded</h2>
              <div className="tb-tv-discards">
                {state.players.flatMap((p) => p.discard).map((tile) => (
                  <img key={tile.id} src={getTroopImageUrl(tile.ownerIndex, tile.kind)} alt={TROOP_DEFS[tile.kind].name} />
                ))}
              </div>
            </section>
          )}
        </>
      }
      log={state.log.map(({ id, message }) => ({ id, text: message }))}
      seats={state.players.map((p, i) => {
        const idx = i as 0 | 1;
        return {
          id: p.id,
          name: p.name,
          color: p.color,
          image: getTroopBackUrl(idx),
          detail: idx === 0 ? 'Blue Squad' : 'Red Squad',
          status: p.hqBaseIds.some((id) => board.threatenedHqIds.has(id)) ? 'HQ can be reached!' : seatStatus(state, idx),
          active: state.winnerIndex === null && state.currentPlayerIndex === idx,
          stats: [
            { label: 'Medals', value: `${p.medals}/${state.medalGoal}` },
            { label: 'In bag', value: p.reserve.length },
            { label: 'Discarded', value: p.discard.length },
          ],
          extra: (
            <div className="tb-tv-counts">
              <div role="img" aria-label={`${p.medals} of ${state.medalGoal} medals`}>
                {Array.from({ length: state.medalGoal }, (_, n) => (
                  <img key={n} src={MEDAL_IMAGE_URL} alt="" className={n < p.medals ? undefined : 'is-open'} />
                ))}
              </div>
              <div role="img" aria-label={`${p.rack.length} of ${MAX_RACK_SIZE} troops in the rack`}>
                {p.rack.map((tile) => (
                  <img key={tile.id} src={getTroopBackUrl(idx)} alt="" className={p.pinnedTileId === tile.id ? 'is-pinned' : undefined} />
                ))}
                <b>{p.rack.length}/{MAX_RACK_SIZE}</b>
              </div>
            </div>
          ),
        };
      })}
      background={TABLE_BG_URL}
      accent="#facc15"
      showJoin={showJoin}
      onShowJoin={onShowJoin}
    />
  );
};
