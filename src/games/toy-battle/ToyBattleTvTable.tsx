import React from 'react';
import { Shield } from 'lucide-react';
import { TvTable } from '../../hub/tvRoom';
import { getTroopBackUrl, getTroopImageUrl, MEDAL_IMAGE_URL, TABLE_BG_URL } from './assets';
import { pendingBaseIds } from './baseChoices';
import { ruleCounts, TERRAINS, TROOP_DEFS } from './data';
import { ToyBattleBoard, type ToyBattleBoardProps } from './ToyBattleBoard';
import { MAX_RACK_SIZE } from './toyBattleEngine';
import { seatStatus, tvPrompt } from './tvStatus';
import type { ToyBattleState } from './types';

export interface ToyBattleTvTableProps {
  state: ToyBattleState;
  roomId: string;
  connected: boolean;
  menu: React.ReactNode;
  board: ToyBattleBoardProps;
  boardClassName: string;
  /** What has just happened, while a troop is still on its way. */
  story: { title: string; text: string } | null;
  showJoin: boolean;
  onShowJoin: (open: boolean) => void;
}

/** The TV during play: the board on its side with Blue on the left, and only public facts. */
export const ToyBattleTvTable: React.FC<ToyBattleTvTableProps> = ({
  state, roomId, connected, menu, board, boardClassName, story, showJoin, onShowJoin,
}) => {
  const terrain = TERRAINS[state.terrainId];
  const prompt = tvPrompt(state);
  const lost = state.players.flatMap((p) => p.discard);
  return (
    <TvTable
      gameType="toy-battle"
      roomId={roomId}
      connected={connected}
      kicker={`Round ${state.turn}`}
      phase={terrain.name}
      prompt={{ title: story?.title ?? prompt.title, text: story ? story.text : prompt.text, color: prompt.playerIndex === null ? undefined : state.players[prompt.playerIndex].color }}
      menu={menu}
      board={
        <div className={`tb-tv-board tb-board-fit ${boardClassName}`}>
          <ToyBattleBoard {...board} targets={new Set(pendingBaseIds(state.pending))} landscape />
        </div>
      }
      side={
        <>
          <section className="tb-tv-card">
            <h2>How to win</h2>
            <p>Walk a troop into the other headquarters. Or be first to {state.medalGoal} medals: hold every base around them.</p>
            <p>When somebody can neither draw nor place a troop, most medals win.</p>
          </section>
          {ruleCounts(terrain, state.specialBasesEnabled) && (
            <section className="tb-tv-card">
              <h2><Shield aria-hidden="true" /> {terrain.specialTitle}</h2>
              <p>{terrain.specialRule}</p>
            </section>
          )}
          {lost.length > 0 && (
            <section className="tb-tv-card">
              <h2>Lost troops</h2>
              <div className="tb-tv-lost">
                {lost.map((tile) => <img key={tile.id} src={getTroopImageUrl(tile.ownerIndex, tile.kind)} alt={TROOP_DEFS[tile.kind].name} />)}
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
          detail: `${idx === 0 ? 'Blue' : 'Red'}${p.isAi && !p.standIn ? ', computer player' : ''}`,
          status: p.hqBaseIds.some((id) => board.threatenedHqIds.has(id)) ? 'The way to the headquarters is open!' : seatStatus(state, idx),
          active: state.winnerIndex === null && state.currentPlayerIndex === idx,
          stats: [
            { label: 'Medals', value: `${p.medals}/${state.medalGoal}` },
            { label: 'In the bag', value: p.reserve.length },
            { label: 'Lost', value: p.discard.length },
          ],
          extra: (
            <div className="tb-tv-counts">
              <div role="img" aria-label={`${p.medals} of ${state.medalGoal} medals`}>
                {Array.from({ length: state.medalGoal }, (_, n) => (
                  <img key={n} src={MEDAL_IMAGE_URL} alt="" className={n < p.medals ? undefined : 'is-open'} />
                ))}
              </div>
              <div role="img" aria-label={`${p.rack.length} of ${MAX_RACK_SIZE} troops in their hand`}>
                {p.rack.map((tile) => (
                  <img key={tile.id} src={getTroopBackUrl(idx)} alt="" className={p.pinnedTileId === tile.id ? 'is-locked' : undefined} />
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
