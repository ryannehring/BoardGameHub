import React from 'react';
import type { SetupChoreographyResult } from '../../../hub/useSetupChoreography';
import { count, describeTile } from '../cobEngine';
import { DieFaceSvg, GoodsCrateBadge, HexTileSvg, MiniEstateSvg, SilverlingTokenIcon, WorkerTokenIcon } from '../CobIcons';
import { GOODS_META, goodsWord, KNOWLEDGE_TILES, PHASE_COMPLETION_BONUS, PHASE_LETTERS } from '../data';
import { pointsOf, seatStatus } from '../tvStatus';
import type { CobGameState, CobPlayerState, GoodsColor, HexTile } from '../types';

const ORDER = ['1st', '2nd', '3rd', '4th'];

/** Everybody, always in the same order. One tap shows an estate large. */
export const CobPlayers: React.FC<{
  state: CobGameState;
  nameOf: (p: CobPlayerState) => string;
  /** The player who has to act now. */
  actingId: string | null;
  viewedId: string | null;
  /** Whose stored tiles are in the dock, so that they are not shown twice. */
  dockId: string | null;
  newestTileId: string | null;
  counted: boolean;
  diceKey: string | null;
  setup: SetupChoreographyResult;
  onView: (id: string) => void;
}> = ({ state, nameOf, actingId, viewedId, dockId, newestTileId, counted, diceKey, setup, onView }) => (
  <section className={`cob-players ${setup.waveClass('dice', 'slide')}`} style={setup.itemStyle('dice', 0, 90)} aria-label="Players">
    {state.players.map((p) => {
      const points = pointsOf(state, p, counted);
      const status = seatStatus(state, p, counted);
      const place = ORDER[state.turnOrder.indexOf(p.id)];
      const load = state.log.find((e) => e.by === p.id && e.depot);
      return (
        <button
          key={p.id} type="button" className="cob-player" data-turn={p.id === actingId || undefined} aria-pressed={p.id === viewedId}
          aria-label={`${nameOf(p)}: ${points} points. Show the estate.`} onClick={() => onView(p.id)} style={{ '--seat': p.color } as React.CSSProperties}
        >
          <MiniEstateSvg estateId={p.estateId} tiles={p.estateTiles} shields={p.shields} size={62} newestTileId={newestTileId} glide={p.id !== viewedId} />
          <span className="cob-player-facts">
            <b className="cob-player-name">{nameOf(p)}</b>
            {status && <span className="cob-player-status">{status}{!state.gameOver && <i>, {place} this round</i>}</span>}
            <strong className="cob-player-points">{points} <small>{points === 1 ? 'point' : 'points'}</small></strong>
            <span className="cob-player-supplies">
              <span title={count(p.workers, 'worker')}><WorkerTokenIcon size={20} title="Workers" />{p.workers}</span>
              <span title={`${p.silverlings} silver`}><SilverlingTokenIcon size={18} title="Silver" />{p.silverlings}</span>
              <span className="cob-player-dice">{p.dice.map((d, i) => <DieFaceSvg key={d.id} value={setup.isAnimating ? 1 : d.value} color={p.color} size={20} used={d.used} rollKey={diceKey} durationMs={760} delayMs={i * 90} />)}</span>
            </span>
            {(p.goodsStorage.length > 0 || (p.id !== dockId && p.storage.some(Boolean))) && (
              <span className="cob-player-store">
                {p.id !== dockId && p.storage.map((t) => t && <span key={t.id} data-glide={t.id} title={describeTile(t)}><HexTileSvg tile={t} size={30} label={false} /></span>)}
                {p.goodsStorage.map((g) => (
                  <span
                    key={g.colorIndex} title={goodsWord(g.colorIndex, g.count)}
                    data-glide={p.id === dockId ? undefined : `${p.id}-${g.colorIndex}-${g.count}`} data-glide-from={load ? `depot_${load.depot}` : undefined}
                  >
                    <GoodsCrateBadge colorIndex={g.colorIndex} count={g.count > 1 ? g.count : undefined} size={24} />
                  </span>
                ))}
              </span>
            )}
          </span>
        </button>
      );
    })}
  </section>
);

/** The phases with what a full area is worth in each of them, and the goods that still come. */
export const PhaseTrack: React.FC<{ state: CobGameState; setup: SetupChoreographyResult; onGoods: (color: GoodsColor) => void }> = ({ state, setup, onGoods }) => (
  <section className={`cob-parchment-panel cob-phases ${setup.waveClass('dice', 'slide')}`} style={setup.itemStyle('dice', 1, 90)}>
    <h3>Extra points for a full area</h3>
    <ol>
      {PHASE_LETTERS.slice(0, state.totalPhases).map((l, i) => (
        <li key={l} aria-current={i === state.phaseIndex ? 'step' : undefined} data-past={i < state.phaseIndex || undefined}>{l}<b>+{PHASE_COMPLETION_BONUS[l]}</b></li>
      ))}
    </ol>
    <h3>Goods still to come in this phase</h3>
    <div className="cob-phases-goods">
      {state.roundGoodsQueue.map((g) => (
        <button key={g.id} type="button" className="cob-crate" aria-label={GOODS_META[g.colorIndex].name} onClick={() => onGoods(g.colorIndex)}><GoodsCrateBadge colorIndex={g.colorIndex} size={28} /></button>
      ))}
      {state.roundGoodsQueue.length === 0 && <span className="cob-none">None. This is its last round.</span>}
    </div>
  </section>
);

/** The yellow tiles of a player, which go on helping after they were placed. */
export const YellowTiles: React.FC<{ player: CobPlayerState; mine: boolean; name: string; onTile: (tile: HexTile) => void }> = ({ player, mine, name, onTile }) => {
  const own = Object.values(player.estateTiles).filter((t) => t.knowledgeId);
  const shared = (player.copiedKnowledge ?? []).filter((id) => !own.some((t) => t.knowledgeId === id)).map((id): HexTile => ({ id: `shared_${id}`, category: 'knowledge', knowledgeId: id }));
  const tiles = [...own, ...shared];
  if (tiles.length === 0) return null;
  return (
    <section className="cob-parchment-panel cob-yellow">
      <h3>{mine ? 'Your yellow tiles' : `${name}’s yellow tiles`}</h3>
      {tiles.map((tile) => {
        const km = KNOWLEDGE_TILES[tile.knowledgeId!];
        return (
          <button key={tile.id} type="button" className="cob-parchment-inset" onClick={() => onTile(tile)}>
            <HexTileSvg tile={tile} size={36} label={false} />
            <span><b>{km.name}</b>{km.description}</span>
          </button>
        );
      })}
    </section>
  );
};
