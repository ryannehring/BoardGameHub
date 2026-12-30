import React, { useState } from 'react';
import { useGlide } from '../../hub/useGlide';
import type { SetupChoreographyResult } from '../../hub/useSetupChoreography';
import { BOARD_ISLAND_ART, CLAN_META, tileArt, towerBonusArt } from './assets';
import { TOWER_BONUS_META, isMove } from './engine';
import { mapById } from './maps';
import { tileLabel } from './missions';
import { REBIRTH_DELUXE_ASSETS } from './rebirthCutoutAssets';
import { isRoundTower } from './story';
import type { ClanId, HexDef, MoveRecord, RebirthState, TileKind } from './types';

const SPACES: Partial<Record<HexDef['terrain'], string>> = {
  energy: 'Space with a lightning bolt', food: 'Space with a leaf', blank: 'Green space', settlement: 'Space with a house',
};

/** What a space is, for the mouse and for screen readers. */
function spaceName(game: RebirthState, hex: HexDef): string {
  const tile = game.board[hex.id];
  if (tile?.kind === 'blocked') return 'Covered: out of play with two players';
  if (tile) return `${game.players[tile.owner]!.name}: ${tileLabel(tile.kind as TileKind)}`;
  const bonus = game.towerBonuses[hex.id];
  if (bonus) return `Round tower: ${TOWER_BONUS_META[bonus].name}`;
  return `${hex.name ?? SPACES[hex.terrain]}${hex.port ? `, ${game.mapId === 'ireland' ? 'offshore farm' : 'port'}: 1 extra point` : ''}`;
}

/** Everybody's points for one tile, the player who placed it first. */
function pointsOf(move: MoveRecord): { seat: number; points: number }[] {
  const others = (move.settlement?.shares ?? []).filter((s) => s.seat !== move.seat && s.points > 0);
  const own = (move.farm ?? 0) + (move.port ? 1 : 0)
    + (move.settlement?.shares.find((s) => s.seat === move.seat)?.points ?? 0)
    + [...(move.missions ?? []), ...(move.towers ?? [])].reduce((sum, x) => sum + (x.points ?? 0), 0);
  return [...(own ? [{ seat: move.seat, points: own }] : []), ...others];
}

export interface RebirthMapProps {
  game: RebirthState;
  /** Names the match, for the pieces that travel. */
  matchId: string;
  canvasRef: React.RefObject<HTMLDivElement | null>;
  className?: string;
  style?: React.CSSProperties;
  /** Where the tile in hand may go. */
  legal: ReadonlySet<string>;
  /** It is not this player's turn yet: they only see where it could go. */
  soon?: boolean;
  ghost: { clan: ClanId; kind: TileKind } | null;
  pick: string | null;
  inspected: string | null;
  /** The spaces the pop-up is about, while somebody looks at the map. */
  spots: readonly string[];
  /** Names beside castles and cathedrals. */
  names: boolean;
  /** The seat whose tiles leave from the hand at this device. */
  hand: number | null;
  /** Something covers the map. */
  hold: boolean;
  setup: SetupChoreographyResult;
  onSpace: (hex: HexDef) => void;
}

export const RebirthMap: React.FC<RebirthMapProps> = ({
  game, matchId, canvasRef, className = '', style, legal, soon = false, ghost, pick, inspected, spots, names, hand, hold, setup, onSpace,
}) => {
  const map = mapById(game.mapId);
  const newest = game.log.find(isMove);
  // Tiles that were there when the page was opened have landed long ago.
  const [before] = useState(newest?.n ?? 0);
  const fresh = newest && newest.n > before ? newest : null;
  const colorOf = (seat: number) => CLAN_META[game.players[seat]!.clan].color;
  /** Tiles come out of the hand they were in, or from where the points of their player stand. */
  const from = (seat: number) => (seat === hand ? 'hand' : `supply-${seat}`);
  useGlide(canvasRef, matchId, { hold });

  return (
    <div ref={canvasRef} className={`rb-board-canvas ${className} ${setup.waveClass('board', 'slide')}`} style={style}>
      <img src={BOARD_ISLAND_ART[game.mapId]} alt={map.name} className="rb-board-img" draggable={false} />
      <div className="rb-hex-layer">
        {map.hexes.map((hex, i) => {
          const marks = `${inspected === hex.id ? ' is-inspected' : ''}${spots.includes(hex.id) ? ' is-event-spot' : ''}`;
          const at = { left: `${hex.xPct}%`, top: `${hex.yPct}%`, width: `${map.hexRadiusPct}%` };
          const label = spaceName(game, hex);
          const tile = game.board[hex.id];
          const covered = tile?.kind === 'blocked';

          if (!covered && (hex.terrain === 'castle' || hex.terrain === 'cathedral' || hex.terrain === 'tower')) {
            const owner = game.castleOwners[hex.id];
            const bonus = game.towerBonuses[hex.id];
            const isNew = fresh && [...(fresh.castles ?? []).map((c) => c.hexId), ...(fresh.cathedrals ?? [])].includes(hex.id);
            return (
              <button
                key={hex.id} type="button" title={label} aria-label={label} onClick={() => onSpace(hex)}
                className={`rb-landmark is-${hex.terrain}${owner === undefined ? '' : ' is-owned-castle'}${isNew ? ' is-new' : ''}${marks} ${setup.waveClass('landmarks', 'drop')}`}
                style={{ ...at, ...(owner === undefined ? {} : { '--castle-cc': colorOf(owner) }), ...setup.itemStyle('landmarks', i % 8, 45) } as React.CSSProperties}
              >
                {owner !== undefined && (
                  <img
                    key={owner} src={REBIRTH_DELUXE_ASSETS.castles[game.players[owner]!.clan]} alt="" className="rb-castle-piece"
                    data-glide={`castle-${hex.id}-${owner}`} data-glide-from={`supply-${owner}`}
                  />
                )}
                {(game.cathedralStacks[hex.id] ?? []).length > 0 && (
                  <span className="rb-cath-dots">
                    {game.cathedralStacks[hex.id]!.map((seat) => (
                      <img
                        key={seat} src={REBIRTH_DELUXE_ASSETS.cathedrals[game.players[seat]!.clan]} alt="" className="rb-cath-piece"
                        data-glide={`cathedral-${hex.id}-${seat}`} data-glide-from={`supply-${seat}`}
                      />
                    ))}
                  </span>
                )}
                {bonus && (
                  <span className="rb-tower-wrap">
                    <img src={towerBonusArt(bonus)} alt="" className="rb-tower-tile" />
                    <span className="rb-cath-dots">
                      {game.players.filter((p) => p.visitedTowers.includes(hex.id)).map((p) => <i key={p.id} className="rb-cath-dot" style={{ background: CLAN_META[p.clan].color }} />)}
                    </span>
                  </span>
                )}
              </button>
            );
          }

          const isLast = game.lastPlacedHex === hex.id;
          const fits = legal.has(hex.id);
          const isLegal = fits && !soon;
          return (
            <button
              key={hex.id} type="button" title={label} aria-label={label} aria-pressed={isLegal ? pick === hex.id : undefined} onClick={() => onSpace(hex)} data-hex={hex.id}
              className={`rb-hex-btn${isLegal ? ' is-legal' : fits ? ' is-soon' : ''}${isLast ? ' is-last' : ''}${pick === hex.id ? ' is-picked' : ''}${covered ? ' is-neutral' : ''}${marks}`}
              style={at}
            >
              {isLast && fresh && tile && <span key={fresh.n} className="rb-hex-ripple" style={{ borderColor: CLAN_META[tile.clan].color }} aria-hidden="true" />}
              {tile ? (
                <img
                  src={tileArt(tile.clan, tile.kind === 'blocked' ? 'back' : tile.kind)} alt="" className="rb-placed-tile"
                  {...(tile.owner < 0 ? {} : { 'data-glide': `tile-${hex.id}`, 'data-glide-from': from(tile.owner) })}
                />
              ) : fits && (
                <span className="rb-legal-hex">
                  <svg viewBox="0 0 100 112" className="rb-legal-hex-svg" aria-hidden="true"><polygon points="50,4 95,30 95,82 50,108 5,82 5,30" className="rb-legal-hex-poly" /></svg>
                  {isLegal && ghost && <img src={tileArt(ghost.clan, ghost.kind)} alt="" className="rb-hover-ghost" />}
                </span>
              )}
            </button>
          );
        })}

        {names && map.hexes.filter((h) => h.name && !isRoundTower(h.name) && !game.board[h.id]).map((h) => (
          <span key={h.id} className={`rb-landmark-name is-${h.terrain}`} style={{ left: `${h.xPct}%`, top: `${h.yPct}%` }} aria-hidden="true">
            {h.name!.replace(/ (Castle|Cathedral)$/, '')}
          </span>
        ))}

        {fresh && (() => {
          const hex = map.hexes.find((h) => h.id === fresh.hexId)!;
          const points = pointsOf(fresh);
          return (
            <span key={fresh.n} className="rb-float" data-top={hex.yPct < 8 || undefined} style={{ left: `${hex.xPct}%`, top: `${hex.yPct}%` }} aria-hidden="true">
              {points.map(({ seat, points: n }) => <b key={seat} style={{ borderColor: colorOf(seat) }}>{points.length > 1 && `${game.players[seat]!.name} `}+{n}</b>)}
            </span>
          );
        })()}
      </div>
    </div>
  );
};
