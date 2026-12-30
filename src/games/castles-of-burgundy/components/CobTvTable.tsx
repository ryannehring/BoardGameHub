import React, { useMemo, useRef } from 'react';
import { TvTable } from '../../../hub/tvRoom';
import { useGlide } from '../../../hub/useGlide';
import type { useLanRoom } from '../../../hub/useLanRoom';
import type { SetupChoreographyResult } from '../../../hub/useSetupChoreography';
import { GOODS_IMAGE_URLS, SHIELD_IMAGE_URLS } from '../assets';
import { COB_CUTOUT_ASSETS } from '../cobCutoutAssets';
import { count, getPhaseLetter, getPlayer, isLastRound } from '../cobEngine';
import { DieFaceSvg, HexTileSvg, SilverlingTokenIcon, WorkerTokenIcon } from '../CobIcons';
import { AREA_WORDS, getColorBonusVp, GOODS_META, PHASE_COMPLETION_BONUS, PHASE_LETTERS, SHIELD_META } from '../data';
import { EstateBoard } from '../EstateBoard';
import { newsOf } from '../turnWords';
import { pointsOf, seatStatus, tvPrompt } from '../tvStatus';
import type { CobGameState, CobPlayerState, DepotState, HexTile, TileCategory } from '../types';
import type { CobShow, RoundAnimState } from '../useCobShow';
import { GAME_ID, initials } from '../viewHelpers';
import { tileLabel } from './CobDepots';
import { ScoreCard } from './CobPopups';
import '../cobTv.css';

const NO_HEXES: Record<string, number> = {};
const noop = () => {};

/** A tile with its name, to be read from the sofa. */
const Tile: React.FC<{ tile: HexTile }> = ({ tile }) => (
  <span className="cob-tv-tile"><span data-glide={tile.id}><HexTileSvg tile={tile} label={false} /></span><small>{tileLabel(tile)}</small></span>
);

interface CobTvTableProps {
  state: CobGameState;
  lan: ReturnType<typeof useLanRoom<CobGameState>>;
  show: CobShow;
  counted: boolean;
  acting: CobPlayerState;
  menu: React.ReactNode;
  showJoin: boolean;
  onShowJoin: (open: boolean) => void;
}

/** The shared screen: the depots and every estate, always in the same places. The phones make all the moves. */
export const CobTvTable: React.FC<CobTvTableProps> = ({ state, lan, show, counted, acting, menu, showJoin, onShowJoin }) => {
  const { setup, roundAnim, diceKey, rolling } = show;
  const prompt = tvPrompt(state, counted);
  const doing = rolling && !state.pending && !state.gameOver ? 'Everybody rolls the dice.' : prompt.text;
  const activeId = state.gameOver ? null : acting.id;
  const newestTileId = useMemo(() => state.log.find((e) => e.did === 'place')?.tile?.id ?? null, [state.log]);
  const board = useRef<HTMLDivElement>(null);
  useGlide(board, state.seed ?? 0, { hold: setup.isAnimating || Boolean(show.story?.scene && !show.peek) });
  const depot = (n: 1 | 2 | 3 | 4 | 5 | 6) => <TvDepot key={n} depot={state.depots[n]} setup={setup} roundAnim={roundAnim} />;
  const inns = state.innStack ?? [];

  return (
    <div className="cob-tv">
      <TvTable
        gameType={GAME_ID} roomId={lan.roomId ?? ''} connected={lan.connected}
        kicker={`Round ${state.roundInPhase} of 5`} phase={`Phase ${getPhaseLetter(state)}`}
        prompt={{ title: prompt.title, text: doing, color: prompt.player?.color }}
        menu={menu} background={COB_CUTOUT_ASSETS.tabletopBg} accent="#e2b45c" showJoin={showJoin} onShowJoin={onShowJoin}
        board={
          <div className="cob-tv-board" data-players={state.players.length} ref={board}>
            <section className="cob-tv-central" aria-label="Depots and Black Market">
              {([1, 2, 3] as const).map(depot)}
              <div className={`cob-tv-market ${setup.waveClass('depots', 'drop')}`} aria-label="Black Market">
                <h3>Black Market<span><SilverlingTokenIcon size={20} /> 2 each</span></h3>
                <div className="cob-tv-tiles">
                  {state.blackDepot.map((t) => <Tile key={t.id} tile={t} />)}
                  {state.blackDepot.length === 0 && <em>Sold out until the next phase</em>}
                </div>
                {inns.length > 0 && (
                  <div className="cob-tv-inn">
                    <HexTileSvg tile={inns[inns.length - 1]} />
                    <span>{count(inns.length, 'inn')}</span>
                  </div>
                )}
              </div>
              {([6, 5, 4] as const).map(depot)}
            </section>
            <section className="cob-tv-estates" aria-label="Estates">
              {state.players.map((p) => (
                <TvEstate
                  key={p.id} state={state} player={p} points={pointsOf(state, p, counted)} active={activeId === p.id} newestTileId={newestTileId}
                />
              ))}
            </section>
            <ScoreCard tv show={show} name={show.story ? getPlayer(state, show.story.by).name : ''} />
          </div>
        }
        side={
          <>
            <div className="cob-tv-white">
              <DieFaceSvg value={setup.isAnimating ? 1 : state.whiteDie} color="#fbf3dc" size={48} rollKey={diceKey} durationMs={820} />
              <span>New goods in depot {rolling ? '…' : state.whiteDie}</span>
            </div>
            <div>
              <h3>Extra points for a full area</h3>
              <ol className="cob-tv-phases" aria-label="Phases">
                {PHASE_LETTERS.slice(0, state.totalPhases).map((l, i) => (
                  <li key={l} aria-current={i === state.phaseIndex ? 'step' : undefined} data-past={i < state.phaseIndex}>
                    <b>{l}</b>+{PHASE_COMPLETION_BONUS[l]}
                  </li>
                ))}
              </ol>
            </div>
            <div>
              <h3>Goods still to come</h3>
              <div className="cob-tv-goods">
                {state.roundGoodsQueue.map((g) => <img key={g.id} src={GOODS_IMAGE_URLS[g.colorIndex]} alt={GOODS_META[g.colorIndex].name} />)}
                {state.roundGoodsQueue.length === 0 && <em>{isLastRound(state) ? 'Last round of the game' : 'Last round of the phase'}</em>}
              </div>
            </div>
            <div>
              <h3>First to fill all of a color</h3>
              <ul className="cob-tv-bonus">
                {(Object.keys(state.bonusTilesAvailable) as TileCategory[]).map((c) => {
                  const left = state.bonusTilesAvailable[c];
                  const next = left.large ? 'large' : left.small ? 'small' : null;
                  return (
                    <li key={c} data-gone={!next}>
                      <HexTileSvg tile={{ id: `bonus_${c}`, category: c }} />
                      <span>{AREA_WORDS[c].color}</span>
                      <b>{next ? `+${getColorBonusVp(state.players.length, next)}` : 'Gone'}</b>
                    </li>
                  );
                })}
              </ul>
            </div>
          </>
        }
        log={newsOf(state, counted, rolling).slice(0, 5).map((e) => ({ id: e.id, text: e.message }))}
        seats={state.players.map((p) => ({
          id: p.id, name: p.name, color: p.color, badge: initials(p.name), status: seatStatus(state, p, counted), active: activeId === p.id,
          stats: [
            { label: 'Points', value: pointsOf(state, p, counted) },
            { label: 'Workers', value: p.workers, icon: <WorkerTokenIcon size={20} /> },
            { label: 'Silver', value: p.silverlings, icon: <SilverlingTokenIcon size={20} /> },
          ],
          extra: (
            <div className="cob-tv-dice">
              {p.dice.map((d, i) => <DieFaceSvg key={d.id} value={setup.isAnimating ? 1 : d.value} color={p.color} used={d.used} rollKey={diceKey} durationMs={760} delayMs={i * 90} />)}
            </div>
          ),
        }))}
      />
    </div>
  );
};

const TvDepot: React.FC<{ depot: DepotState; setup: SetupChoreographyResult; roundAnim: RoundAnimState | null }> = ({ depot, setup, roundAnim }) => {
  const arriving = roundAnim?.whiteDie === depot.number && roundAnim.stage !== 'rolling';
  return (
    <div
      className={`cob-tv-depot ${setup.waveClass('depots', 'drop')}`} data-arriving={arriving} style={setup.itemStyle('depots', depot.number - 1, 70)} aria-label={`Depot ${depot.number}`}
    >
      <div className="cob-tv-rail">
        <DieFaceSvg value={depot.number} color="#fbf3dc" />
        <div className="cob-tv-goods" data-many={depot.goods.length > 4} data-cob-depot-goods={depot.number} data-glide-spot={`depot_${depot.number}`}>
          {depot.goods.map((g) => (
            <img
              key={g.id} src={GOODS_IMAGE_URLS[g.colorIndex]} alt={GOODS_META[g.colorIndex].name}
              style={{ opacity: roundAnim?.good?.id === g.id && roundAnim.stage !== 'landed' ? 0 : 1 }}
            />
          ))}
        </div>
      </div>
      <div className="cob-tv-tiles">
        {depot.tiles.map((t) => <Tile key={t.id} tile={t} />)}
        {depot.tiles.length === 0 && <em>Empty</em>}
      </div>
      {depot.shields && depot.shields.length > 0 && (
        <div className="cob-tv-shields">
          {depot.shields.map((s) => <img key={s.id} data-glide={s.id} src={SHIELD_IMAGE_URLS[s.kind]} alt={`Shield: ${SHIELD_META[s.kind].name}`} />)}
        </div>
      )}
    </div>
  );
};

const TvEstate: React.FC<{ state: CobGameState; player: CobPlayerState; points: number; active: boolean; newestTileId: string | null }> = ({
  state, player, points, active, newestTileId,
}) => {
  const load = state.log.find((e) => e.by === player.id && e.depot);
  return (
    <article className="cob-tv-estate" data-active={active} style={{ '--seat': player.color } as React.CSSProperties}>
      <h3><i />{player.name}{active && <em>plays now</em>}<b>{count(points, 'point')}</b></h3>
      <EstateBoard
        bare player={player} title={`${player.name}’s estate`} allPlayers={state.players} isActiveTurn={active} validHexCosts={NO_HEXES} onHexClick={noop} onInspectTile={noop} newestTileId={newestTileId}
      />
      <div className="cob-tv-store" aria-label={`${player.name}: stored tiles and goods`}>
        <div className="cob-tv-tiles">
          {player.storage.map((t, i) => (t
            ? <span key={t.id} className="cob-tv-tile"><span data-glide={t.id}><HexTileSvg tile={t} label={false} /></span></span>
            : <img key={i} src={COB_CUTOUT_ASSETS.tokens.hexBackStandard} alt="Free place for a tile" />))}
        </div>
        <div className="cob-tv-goods">
          {player.goodsStorage.map((g) => (
            <span key={g.colorIndex} data-glide={`${player.id}-${g.colorIndex}-${g.count}`} data-glide-from={load ? `depot_${load.depot}` : undefined}>
              <img src={GOODS_IMAGE_URLS[g.colorIndex]} alt={GOODS_META[g.colorIndex].name} />
              {g.count}
            </span>
          ))}
        </div>
      </div>
    </article>
  );
};
