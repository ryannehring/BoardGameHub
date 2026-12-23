import React from 'react';
import { TvTable } from '../../../hub/tvRoom';
import type { SetupChoreographyResult } from '../../../hub/useSetupChoreography';
import { GOODS_IMAGE_URLS, SHIELD_IMAGE_URLS } from '../assets';
import { COB_CUTOUT_ASSETS } from '../cobCutoutAssets';
import { getPhaseLetter, getPlayer } from '../cobEngine';
import { DieFaceSvg, HexTileSvg, SilverlingTokenIcon, WorkerTokenIcon } from '../CobIcons';
import {
  CATEGORY_META,
  getColorBonusVp,
  GOODS_META,
  PHASE_COMPLETION_BONUS,
  PHASE_LETTERS,
  SHIELD_META,
} from '../data';
import { EstateBoard } from '../EstateBoard';
import { seatStatus, tvPrompt } from '../tvStatus';
import type { CobGameState, CobPlayerState, DepotState, TileCategory } from '../types';
import { GAME_ID, type RoundAnimState } from '../viewHelpers';
import '../cobTv.css';

const NO_HEXES: Record<string, number> = {};
const noop = () => {};

interface CobTvTableProps {
  state: CobGameState;
  roomId: string;
  connected: boolean;
  menu: React.ReactNode;
  setup: SetupChoreographyResult;
  roundAnim: RoundAnimState | null;
  rollKey: string | null;
  showJoin: boolean;
  onShowJoin: (open: boolean) => void;
}

/** The shared screen: the central board and every Estate. The phones make all the moves. */
export const CobTvTable: React.FC<CobTvTableProps> = ({
  state, roomId, connected, menu, setup, roundAnim, rollKey, showJoin, onShowJoin,
}) => {
  const prompt = tvPrompt(state);
  const inOrder = state.turnOrder.map((id) => getPlayer(state, id));
  const depot = (n: 1 | 2 | 3 | 4 | 5 | 6) => (
    <TvDepot key={n} depot={state.depots[n]} setup={setup} roundAnim={roundAnim} />
  );
  const inns = state.innStack ?? [];

  return (
    <TvTable
      gameType={GAME_ID}
      roomId={roomId}
      connected={connected}
      kicker={`Round ${state.roundInPhase} of 5`}
      phase={`Phase ${getPhaseLetter(state)}`}
      prompt={{ title: prompt.title, text: prompt.text, color: prompt.player?.color }}
      menu={menu}
      background={COB_CUTOUT_ASSETS.tabletopBg}
      accent="#e2b45c"
      showJoin={showJoin}
      onShowJoin={onShowJoin}
      board={
        <div className="cob-tv-board" data-players={state.players.length}>
          <section className="cob-tv-central" aria-label="Central board">
            {([1, 2, 3] as const).map(depot)}
            <div className={`cob-tv-market ${setup.waveClass('depots', 'drop')}`} aria-label="Black Market">
              <h3>
                Black Market
                <span><SilverlingTokenIcon size={20} /> 2 each</span>
              </h3>
              <div className="cob-tv-tiles">
                {state.blackDepot.map((t) => <HexTileSvg key={t.id} tile={t} />)}
                {state.blackDepot.length === 0 && <em>Sold out until next phase</em>}
              </div>
              {inns.length > 0 && (
                <div className="cob-tv-inn">
                  <HexTileSvg tile={inns[inns.length - 1]} />
                  <span>{inns.length} {inns.length === 1 ? 'Inn' : 'Inns'}</span>
                </div>
              )}
            </div>
            {([6, 5, 4] as const).map(depot)}
          </section>
          <section className="cob-tv-estates" aria-label="Estates">
            {inOrder.map((p) => (
              <TvEstate key={p.id} player={p} all={state.players} active={!state.gameOver && prompt.player?.id === p.id} />
            ))}
          </section>
        </div>
      }
      side={
        <>
          <div className="cob-tv-white">
            <DieFaceSvg value={state.whiteDie} color="#fbf3dc" size={48} rollKey={rollKey} durationMs={820} />
            <span>White die: Goods went to Depot {state.whiteDie}</span>
          </div>
          <ol className="cob-tv-phases" aria-label="Phases and the bonus for finishing a region">
            {PHASE_LETTERS.slice(0, state.totalPhases).map((l, i) => (
              <li key={l} aria-current={i === state.phaseIndex ? 'step' : undefined} data-past={i < state.phaseIndex}>
                <b>{l}</b>+{PHASE_COMPLETION_BONUS[l]}
              </li>
            ))}
          </ol>
          <div>
            <h3>Goods still to come</h3>
            <div className="cob-tv-goods">
              {state.roundGoodsQueue.map((g) => (
                <img key={g.id} src={GOODS_IMAGE_URLS[g.colorIndex]} alt={GOODS_META[g.colorIndex].name} />
              ))}
              {state.roundGoodsQueue.length === 0 && <em>Last round of the phase</em>}
            </div>
          </div>
          <div>
            <h3>Bonus for filling a color</h3>
            <ul className="cob-tv-bonus">
              {(Object.keys(state.bonusTilesAvailable) as TileCategory[]).map((c) => {
                const left = state.bonusTilesAvailable[c];
                const vp = left.large ? 'large' : left.small ? 'small' : null;
                return (
                  <li key={c} data-gone={!vp}>
                    <HexTileSvg tile={{ id: `bonus_${c}`, category: c }} />
                    <span>{CATEGORY_META[c].shortName}</span>
                    <b>{vp ? `+${getColorBonusVp(state.players.length, vp)}` : 'Gone'}</b>
                  </li>
                );
              })}
            </ul>
          </div>
        </>
      }
      log={state.log.slice(0, 6).map((e) => ({ id: e.id, text: e.message }))}
      seats={inOrder.map((p) => ({
        id: p.id,
        name: p.name,
        color: p.color,
        status: seatStatus(state, p),
        active: !state.gameOver && prompt.player?.id === p.id,
        stats: [
          { label: 'VP', value: p.vp },
          { label: 'Workers', value: p.workers, icon: <WorkerTokenIcon size={20} /> },
          { label: 'Silver', value: p.silverlings, icon: <SilverlingTokenIcon size={20} /> },
        ],
        extra: (
          <div className="cob-tv-dice">
            {p.dice.map((d, i) => (
              <DieFaceSvg key={d.id} value={d.value} color={p.color} used={d.used} rollKey={rollKey} durationMs={760} delayMs={i * 90} />
            ))}
          </div>
        ),
      }))}
    />
  );
};

const TvDepot: React.FC<{
  depot: DepotState;
  setup: SetupChoreographyResult;
  roundAnim: RoundAnimState | null;
}> = ({ depot, setup, roundAnim }) => {
  const arriving = roundAnim?.whiteDie === depot.number && roundAnim.stage !== 'rolling';
  return (
    <div
      className={`cob-tv-depot ${setup.waveClass('depots', 'drop')}`}
      data-arriving={arriving}
      style={setup.itemStyle('depots', depot.number - 1, 70)}
      aria-label={`Depot ${depot.number}`}
    >
      <div className="cob-tv-rail">
        <DieFaceSvg value={depot.number} color="#fbf3dc" />
        <div className="cob-tv-goods" data-many={depot.goods.length > 4} data-cob-depot-goods={depot.number}>
          {depot.goods.map((g) => (
            <img
              key={g.id}
              src={GOODS_IMAGE_URLS[g.colorIndex]}
              alt={GOODS_META[g.colorIndex].name}
              style={{ opacity: roundAnim?.good?.id === g.id && roundAnim.stage !== 'landed' ? 0 : 1 }}
            />
          ))}
        </div>
      </div>
      <div className="cob-tv-tiles">
        {depot.tiles.map((t) => <HexTileSvg key={t.id} tile={t} />)}
        {depot.tiles.length === 0 && <em>Empty</em>}
      </div>
      {depot.shields && depot.shields.length > 0 && (
        <div className="cob-tv-shields">
          {depot.shields.map((s) => (
            <img key={s.id} src={SHIELD_IMAGE_URLS[s.kind]} alt={`${SHIELD_META[s.kind].name} Shield`} />
          ))}
        </div>
      )}
    </div>
  );
};

const TvEstate: React.FC<{ player: CobPlayerState; all: CobPlayerState[]; active: boolean }> = ({ player, all, active }) => (
  <article className="cob-tv-estate" data-active={active} style={{ '--seat': player.color } as React.CSSProperties}>
    <h3><i />{player.name}<b>{player.vp} VP</b></h3>
    <EstateBoard
      bare
      player={player}
      allPlayers={all}
      isActiveTurn={active}
      validHexCosts={NO_HEXES}
      onHexClick={noop}
      onInspectTile={noop}
      onOpenHelp={noop}
    />
    <div className="cob-tv-store" aria-label={`${player.name}: stored tiles and Goods`}>
      <div className="cob-tv-tiles">
        {player.storage.map((t, i) =>
          t ? <HexTileSvg key={t.id} tile={t} /> : <img key={i} src={COB_CUTOUT_ASSETS.tokens.hexBackStandard} alt="Empty storage space" />
        )}
      </div>
      <div className="cob-tv-goods">
        {player.goodsStorage.map((g) => (
          <span key={g.colorIndex}>
            <img src={GOODS_IMAGE_URLS[g.colorIndex]} alt={GOODS_META[g.colorIndex].name} />
            {g.count}
          </span>
        ))}
      </div>
    </div>
  </article>
);
