import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useGlide } from '../../../hub/useGlide';
import { COALITION_HEX, COALITION_NAME, COALITIONS, REGION_NAME, REGIONS, SUIT_HEX, SUIT_NAME } from '../data';
import { blocksInPlay, rulerOf } from '../engine';
import type { Ledger, TablePiece } from '../ledger';
import { PAX_PAMIR_CUTOUT_ASSETS as ART } from '../paxPamirCutoutAssets';
import { pieces } from '../tell';
import type { PamirState, PlayerState, RegionId } from '../types';
import { BORDER_SUITS, coalitionInk, mapGeometry, seatCylinderSrc, SUIT_SYMBOL, VP_TRACK_STOPS, vpTrackCoord } from '../viewHelpers';
import { SIDE, roadName } from '../words';

/** A pile shows its newest pieces, and its number tells the rest. */
const MOST_SHOWN = 3;
const NOTHING: ReadonlySet<string> = new Set();

export interface MapMarks {
  regions?: readonly RegionId[];
  borders?: readonly string[];
  /** Chosen already. */
  region?: RegionId | null;
  border?: string | null;
}

interface ClothMapProps {
  game: PamirState;
  ledger: Ledger;
  me: number | null;
  /** Points as far as they have been told. */
  points: readonly number[];
  marks?: MapMarks;
  onRegion: (region: RegionId) => void;
  onBorder?: (border: string) => void;
  onBlocks: () => void;
  /** Something covers the map, or it lies behind another tab: the pieces set off when it is seen again. */
  hold: boolean;
  /** The map is in a pane of its own that can be scrolled, as on a phone. */
  inPane?: boolean;
  className?: string;
  children?: React.ReactNode;
}

/** Wakhan backs all three sides, so her flag has a color of its own. */
const flagOf = ({ wakhan, loyalty }: PlayerState): React.CSSProperties => (wakhan ? { background: '#3a3d46', color: '#fff' } : { background: COALITION_HEX[loyalty], color: coalitionInk(loyalty) });

const Pile: React.FC<{ of: readonly TablePiece[]; src: string; from?: string; newest: number }> = ({ of, src, from, newest }) => (
  <span className="pp-pile">
    {of.slice(-MOST_SHOWN).map((piece) => (
      <img key={piece.id} src={src} alt="" data-glide={piece.id} data-glide-from={from} className={piece.since === newest ? 'is-new' : undefined} />
    ))}
  </span>
);

/** The embroidered cloth: who has what in which region, and the points along its border. */
export const ClothMap: React.FC<ClothMapProps> = ({ game, ledger, me, points, marks = {}, onRegion, onBorder, onBlocks, hold, inPane, className = '', children }) => {
  const [over, setOver] = useState<RegionId | null>(null);
  const cloth = useRef<HTMLDivElement>(null);
  const { geo, seams, borders } = useMemo(() => mapGeometry(game), [game.version]);

  const newest = ledger.changes || -1;

  // It has to see once where everything is, also behind another tab.
  const seen = useRef(false);
  useGlide(cloth, game.seed, { hold: hold && seen.current });
  useLayoutEffect(() => { seen.current = true; }, []);

  // A panel may leave only a strip of the map: what it is about comes into sight.
  useEffect(() => {
    if (!inPane) return;
    const pane = cloth.current!.closest('.pp-pane')!;
    const [chosen, lit] = ['[data-chosen]', '[data-lit]'].map((which) => [...cloth.current!.querySelectorAll(`path${which}`)].map((path) => path.getBoundingClientRect()));
    const spots = chosen!.length ? chosen! : lit!;
    if (!spots.length) {
      pane.scrollTo({ top: 0 });
      return;
    }
    const box = pane.getBoundingClientRect();
    const [top, bottom] = [Math.min(...spots.map((spot) => spot.top)), Math.max(...spots.map((spot) => spot.bottom))];
    if (top < box.top || bottom > box.bottom) pane.scrollBy({ top: Math.min(top - box.top, (top + bottom - box.top - box.bottom) / 2) });
  }, [inPane, JSON.stringify(marks)]);

  const litRegions: ReadonlySet<string> = marks.regions?.length ? new Set(marks.regions) : NOTHING;
  const litBorders: ReadonlySet<string> = marks.borders?.length ? new Set(marks.borders) : NOTHING;
  const nameOf = (seat: number) => (seat === me ? 'You' : game.players[seat]!.name);

  return (
    <div className={`pp-map ${className}`.trim()} data-testid="pp-cloth-map">
      <button type="button" className="pp-blocks" onClick={onBlocks} aria-label="Armies and roads on the map. Who would get points now?">
        {COALITIONS.map((side) => (
          <span key={side} data-glide-spot={`pool-${side}`}>
            <img src={ART.blocks[side]} alt="" /> {COALITION_NAME[side]} <b>{blocksInPlay(game, side)}</b>
          </span>
        ))}
      </button>

      <div ref={cloth} className="pp-cloth" style={{ backgroundImage: `url(${ART.clothMapSilk})` }}>
        <svg viewBox="0 0 1000 562.5" preserveAspectRatio="none">
          {REGIONS.map((region) => {
            const ruler = rulerOf(game, region);
            return (
              <path
                key={region} d={geo[region].path} role="button" tabIndex={0} data-region={region} data-lit={litRegions.has(region) || undefined} data-chosen={marks.region === region || undefined} data-over={over === region || undefined}
                aria-label={`${REGION_NAME[region]}, ${ruler === null ? 'ruled by nobody' : `ruled by ${ruler === me ? 'you' : game.players[ruler]!.name}`}`}
                onMouseEnter={() => setOver(region)} onMouseLeave={() => setOver(null)} onClick={() => onRegion(region)}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter' && e.key !== ' ') return;
                  e.preventDefault();
                  onRegion(region);
                }}
              />
            );
          })}
          {borders.map((border) => <path key={border} d={seams[border]!.d} className="pp-seam" data-lit={litBorders.has(border) || undefined} data-chosen={marks.border === border || undefined} />)}
        </svg>

        <div className="pp-suits" aria-label={`${SUIT_NAME[game.favored]} is the favored suit`}>
          {BORDER_SUITS.map((suit) => (
            <span key={suit} data-on={game.favored === suit || undefined} style={{ '--suit': SUIT_HEX[suit] } as React.CSSProperties} title={`${SUIT_NAME[suit]}${game.favored === suit ? ', the favored suit' : ''}`}>
              {SUIT_SYMBOL[suit]}
              {game.favored === suit && <img src={ART.tokens.favoredSuitMarker} alt="" data-glide="favored" />}
            </span>
          ))}
        </div>

        <div className="pp-track" aria-hidden="true">
          {VP_TRACK_STOPS.map((stop) => {
            const { leftPct, topPct } = vpTrackCoord(stop);
            const here = game.players.filter(({ id }) => Math.min(16, points[id] ?? 0) === stop);
            return (
              <span key={stop} data-on={here.length > 0 || undefined} style={{ left: `${leftPct}%`, top: `${topPct}%` }}>
                {stop === 16 ? '16+' : stop}
                {here.length > 0 && <i data-many={here.length > 1 || undefined}>{here.map(({ id }) => <img key={id} src={seatCylinderSrc(id)} alt="" data-glide={`points-${id}`} />)}</i>}
              </span>
            );
          })}
        </div>

        {REGIONS.map((region) => {
          const { x, labelX, labelY, room } = geo[region];
          const ruler = rulerOf(game, region);
          const flag = ruler === null ? null : flagOf(game.players[ruler]!);
          return (
            <div key={region} className="pp-land" style={{ left: `${(labelX ?? x) / 10}%`, top: `${(labelY - 17) / 5.625}%`, width: `${room}%` }}>
              <strong>{REGION_NAME[region]}</strong>
              {ruler !== null && (
                <span className="pp-ruler" data-glide={`ruler-${region}-${ruler}`}>
                  <img src={ART.tokens.rulerToken} alt="" />
                  <em style={flag!}>{nameOf(ruler)}</em>
                </span>
              )}
              {COALITIONS.map((c) => {
                const armies = ledger.at[`army:${region}:${c}`] ?? [];
                return armies.length > 0 && (
                  <span key={c} className="pp-stack">
                    <Pile of={armies} src={ART.blocks[c]} from={`pool-${c}`} newest={newest} />
                    <b style={{ background: COALITION_HEX[c], color: coalitionInk(c) }}>{armies.length}</b>
                  </span>
                );
              })}
              {game.players.map(({ id }) => {
                const tribes = ledger.at[`tribe:${region}:${id}`] ?? [];
                return tribes.length > 0 && (
                  <span key={id} className="pp-stack is-tribe">
                    <Pile of={tribes} src={seatCylinderSrc(id)} from={`seat-${id}`} newest={newest} />
                    {tribes.length > 1 && <b>{tribes.length}</b>}
                    <em>{nameOf(id)}</em>
                  </span>
                );
              })}
            </div>
          );
        })}

        {borders.map((border) => {
          const { mx, my, angle } = seams[border]!;
          const roads = COALITIONS.filter((c) => (game.roads[border]?.[c] ?? 0) > 0);
          const lit = litBorders.has(border);
          if (!roads.length && !lit) return null;
          const place = { left: `${mx / 10}%`, top: `${my / 5.625}%` };
          const built = roads.map((c) => {
            const here = ledger.at[`road:${border}:${c}`] ?? [];
            return (
              <span key={c} className="pp-stack is-road" style={{ '--turn': `${Math.max(-38, Math.min(38, angle * 0.45))}deg` } as React.CSSProperties}>
                <Pile of={here.slice(-2)} src={ART.blocks[c]} from={`pool-${c}`} newest={newest} />
                {here.length > 1 && <b style={{ background: COALITION_HEX[c], color: coalitionInk(c) }}>{here.length}</b>}
              </span>
            );
          });
          return lit
            ? <button key={border} type="button" className="pp-road" style={place} data-chosen={marks.border === border || undefined} onClick={() => onBorder?.(border)} aria-label={`Road ${roadName(border)}`}>{built}<span>+<em> Road</em></span></button>
            : <span key={border} className="pp-road" style={place} title={`${roadName(border)}: ${roads.map((c) => `${pieces(game.roads[border]![c], 'road')} of ${SIDE[c]}`).join(', ')}`}>{built}</span>;
        })}
      </div>
      {children}
    </div>
  );
};

/** On a phone the cloth is small: the same in words, and easier to hit. */
export const RegionList: React.FC<{ game: PamirState; me: number | null; marks?: MapMarks; onRegion: (region: RegionId) => void }> = ({ game, me, marks, onRegion }) => (
  <div className="pp-regions">
    {REGIONS.map((region) => {
      const ruler = rulerOf(game, region);
      const armies = COALITIONS.filter((c) => game.armies[region][c] > 0);
      const tribes = game.players.filter(({ id }) => game.tribes[region][id]);
      return (
        <button key={region} type="button" data-lit={marks?.regions?.includes(region) || undefined} onClick={() => onRegion(region)}>
          <strong>{REGION_NAME[region]}</strong>
          <small>{ruler === null ? 'Nobody rules' : ruler === me ? 'You rule' : `${game.players[ruler]!.name} rules`}</small>
          <span>
            {armies.map((c) => <i key={c}><img src={ART.blocks[c]} alt={`${COALITION_NAME[c]} armies`} />{game.armies[region][c]}</i>)}
            {tribes.map(({ id, name }) => <i key={id}><img src={seatCylinderSrc(id)} alt={`Tribes of ${name}`} />{game.tribes[region][id]}</i>)}
            {!armies.length && !tribes.length && 'Empty'}
          </span>
        </button>
      );
    })}
  </div>
);
