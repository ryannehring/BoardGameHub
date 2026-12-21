import React, { useState } from 'react';
import { MapPin } from 'lucide-react';
import type { SetupChoreographyResult } from '../../../hub/useSetupChoreography';
import {
  borderEnds,
  COALITION_HEX,
  COALITION_NAME,
  COALITIONS,
  PAMIR_ASSETS,
  REGION_NAME,
  REGIONS,
  SUIT_HEX,
  SUIT_NAME,
} from '../data';
import { bordersFor, isPrinted, rulerOf, tribesIn } from '../engine';
import { PAX_PAMIR_CUTOUT_ASSETS } from '../paxPamirCutoutAssets';
import type { Coalition, PamirState, RegionId, Suit } from '../types';
import {
  borderLabel,
  BORDER_SUITS,
  coalitionInk,
  mapGeometry,
  seatCylinderSrc,
  SUIT_SYMBOL,
  VP_TRACK_STOPS,
  vpTrackCoord,
} from '../viewHelpers';

export function AfghanistanClothMap({
  game,
  highlightRegions,
  selectedRegion,
  onSelectRegion,
  highlightBorders,
  selectedBorder,
  onSelectBorder,
  className,
  children,
}: {
  game: PamirState;
  highlightRegions: Set<RegionId>;
  selectedRegion: RegionId | null;
  onSelectRegion?: (region: RegionId) => void;
  highlightBorders: Set<string>;
  selectedBorder: string;
  onSelectBorder?: (border: string) => void;
  className?: string;
  children?: React.ReactNode;
}) {
  const [hoveredRegion, setHoveredRegion] = useState<RegionId | null>(null);
  const mapGeo = mapGeometry(game);

  return (
    <div className={`pp-cloth-shell${className ? ` ${className}` : ''}`} data-testid="pp-cloth-map">
      <div className="pp-cloth-header">
        <span className="pp-cloth-title">
          <MapPin size={14} /> Woven Silk Map of 19th-Century Afghanistan
          <span className="pp-cloth-subhint">Click any region to inspect pieces &amp; roads</span>
        </span>
        <div className="pp-coalition-legend">
          {COALITIONS.map((c) => {
            const totalBlocks =
              REGIONS.reduce((s, r) => s + game.armies[r][c], 0) +
              mapGeo.borders.reduce((s, b) => s + (game.roads[b]?.[c] ?? 0), 0);
            return (
              <span key={c} className="pp-legend-chip" title={`${totalBlocks} ${COALITION_NAME[c]} blocks in play (pool: ${game.pool[c]})`}>
                <img src={PAX_PAMIR_CUTOUT_ASSETS.blocks[c]} alt="" className="pp-block-sprite" />
                <span>{COALITION_NAME[c]}</span>
                <strong>{totalBlocks}</strong>
              </span>
            );
          })}
        </div>
      </div>

      {/* Tactile Embroidered Cream Silk-Linen Cloth floating over the tabletop */}
      <div
        className="pp-silk-cloth"
        style={{ backgroundImage: `url(${PAX_PAMIR_CUTOUT_ASSETS.clothMapSilk})` }}
      >
        {/* Interactive SVG Region Polygons & Stitched Charcoal Dotted Seams */}
        <svg className="pp-map-svg" viewBox="0 0 1000 562.5" preserveAspectRatio="none">
          {/* Interactive Organic Region Hit-Areas */}
          {REGIONS.map((region) => {
            const geo = mapGeo.geo[region];
            const isTarget = highlightRegions.has(region);
            const isSelected = selectedRegion === region;
            const isHovered = hoveredRegion === region;
            const ruler = rulerOf(game, region);
            const rulerPerson = ruler != null ? game.players[ruler] : undefined;
            return (
              <path
                key={region}
                d={geo.path}
                className={`pp-silk-region-path${isTarget ? ' is-target' : ''}${isSelected ? ' is-selected' : ''}${isHovered ? ' is-hovered' : ''}`}
                style={
                  rulerPerson
                    ? { ['--ruler-tint' as string]: COALITION_HEX[rulerPerson.loyalty] }
                    : undefined
                }
                role="button"
                tabIndex={0}
                aria-label={`${REGION_NAME[region]}${rulerPerson ? ` — ruled by ${rulerPerson.name}` : ' — open'}`}
                onMouseEnter={() => setHoveredRegion(region)}
                onMouseLeave={() => setHoveredRegion((cur) => (cur === region ? null : cur))}
                onClick={() => onSelectRegion?.(region)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectRegion?.(region);
                  }
                }}
              />
            );
          })}

          {/* Subtle Ink Stitched Dotted Border Seams between all 9 adjacent region pairs */}
          {mapGeo.borders.map((border) => {
            const seam = mapGeo.seams[border];
            if (!seam) return null;
            const isHighlighted = highlightBorders.has(border);
            const isChosen = selectedBorder === border;
            const totalRoads = COALITIONS.reduce((sum, c) => sum + (game.roads[border]?.[c] ?? 0), 0);
            return (
              <g key={border} pointerEvents="none">
                {(isHighlighted || isChosen) && (
                  <path
                    d={seam.d}
                    fill="none"
                    stroke={isChosen ? 'rgba(186, 120, 18, 0.78)' : 'rgba(186, 120, 18, 0.42)'}
                    strokeWidth={isChosen ? 9 : 7}
                    strokeLinecap="round"
                  />
                )}
                <path
                  d={seam.d}
                  fill="none"
                  stroke={
                    isChosen
                      ? '#5b3405'
                      : totalRoads > 0
                        ? 'rgba(34, 38, 56, 0.82)'
                        : 'rgba(46, 52, 72, 0.64)'
                  }
                  strokeWidth={isChosen ? 2.8 : totalRoads > 0 ? 2.2 : 1.75}
                  strokeDasharray={totalRoads > 0 ? '6 4' : '3.5 5.5'}
                  strokeLinecap="round"
                />
              </g>
            );
          })}

          {/* Subtle Cartographic 8-Point Star Ink Marks & Italic Region Calligraphy */}
          {REGIONS.map((region) => {
            const geo = mapGeo.geo[region];
            return (
              <g key={`label-${region}`} pointerEvents="none">
                <text
                  x={geo.labelX ?? geo.x}
                  y={geo.labelY}
                  textAnchor="middle"
                  className="pp-silk-region-name"
                >
                  {REGION_NAME[region]}
                </text>
              </g>
            );
          })}
        </svg>

        {/* Left Embroidered Border: 4 Favored Suit Medallions + Sculpted Ivory Favored Suit Tower */}
        <div className="pp-border-suits" aria-label={`Favored Suit: ${SUIT_NAME[game.favored]}`}>
          {BORDER_SUITS.map((suit) => {
            const isFavored = game.favored === suit;
            return (
              <div
                key={suit}
                className={`pp-border-suit-ring${isFavored ? ' is-favored' : ''}`}
                style={{ ['--suit-hex' as string]: SUIT_HEX[suit] }}
                title={`${SUIT_NAME[suit]} suit${isFavored ? ' (Currently Favored!)' : ''}`}
              >
                <span className="pp-border-suit-glyph">{SUIT_SYMBOL[suit]}</span>
                {isFavored ? (
                  <img
                    src={PAX_PAMIR_CUTOUT_ASSETS.tokens.favoredSuitMarker}
                    alt={`${SUIT_NAME[suit]} favored`}
                    className="pp-favored-tower-piece"
                  />
                ) : null}
              </div>
            );
          })}
        </div>

        {/* Top & Bottom Embroidered Border: Woven VP Score Track (0..16) with Live Player Cylinders */}
        <div className="pp-vp-track-layer" aria-hidden="true">
          {VP_TRACK_STOPS.map((stop) => {
            const pos = vpTrackCoord(stop);
            const seatedHere = game.players
              .map((p, seat) => ({ p, seat }))
              .filter(({ p }) => Math.min(16, Math.max(0, p.vp)) === stop);
            return (
              <span
                key={stop}
                className={`pp-vp-stop${seatedHere.length > 0 ? ' has-players' : ''}`}
                style={{ left: `${pos.leftPct}%`, top: `${pos.topPct}%` }}
                title={
                  seatedHere.length > 0
                    ? `${stop} VP: ${seatedHere.map((s) => `${s.p.name} (${s.p.vp} VP)`).join(', ')}`
                    : `${stop} VP`
                }
              >
                <span className="pp-vp-num">{stop === 16 ? '16+' : stop}</span>
                {seatedHere.length > 0 ? (
                  <span className="pp-vp-cyls">
                    {seatedHere.map(({ p, seat }) => (
                      <img
                        key={p.id}
                        src={seatCylinderSrc(seat)}
                        alt={p.name}
                        className="pp-vp-cyl-img"
                      />
                    ))}
                  </span>
                ) : null}
              </span>
            );
          })}
        </div>

        {/* Tactile 3D Pieces (Porcelain Ruler Medallion, Standing Army Blocks, Wooden Tribe Cylinders) Resting Directly on the Silk */}
        {REGIONS.map((region) => {
          const geo = mapGeo.geo[region];
          const ruler = rulerOf(game, region);
          const rulerPerson = ruler != null ? game.players[ruler] : undefined;
          const armiesList = COALITIONS.filter((c) => game.armies[region][c] > 0).map((c) => ({
            coalition: c,
            count: game.armies[region][c],
          }));
          const tribesList = game.players
            .map((person, seat) => ({ person, seat, count: game.tribes[region][seat] ?? 0 }))
            .filter((entry) => entry.count > 0);
          const hasAnyPiece = Boolean(rulerPerson || armiesList.length > 0 || tribesList.length > 0);

          return (
            <div
              key={`pieces-${region}`}
              className="pp-silk-pieces-cluster"
              style={{
                left: `${(geo.labelX ?? geo.x) / 10}%`,
                top: `${(geo.labelY + 12) / 5.625}%`,
              }}
            >
              {rulerPerson ? (
                <div
                  className="pp-porcelain-ruler"
                  title={`${rulerPerson.name} (${COALITION_NAME[rulerPerson.loyalty]}) rules ${REGION_NAME[region]}`}
                >
                  <img
                    src={PAX_PAMIR_CUTOUT_ASSETS.tokens.rulerToken}
                    alt=""
                    className="pp-porcelain-disc"
                  />
                  <span
                    className="pp-porcelain-banner"
                    style={{
                      background: COALITION_HEX[rulerPerson.loyalty],
                      color: coalitionInk(rulerPerson.loyalty),
                    }}
                  >
                    {rulerPerson.name}
                  </span>
                </div>
              ) : null}

              {armiesList.length > 0 ? (
                <div className="pp-silk-armies-row">
                  {armiesList.map(({ coalition, count }) => {
                    const shown = Math.min(count, 3);
                    return (
                      <span
                        key={coalition}
                        className="pp-silk-army-group"
                        title={`${count} ${COALITION_NAME[coalition]} Arm${count === 1 ? 'y' : 'ies'} in ${REGION_NAME[region]}`}
                      >
                        <span className="pp-silk-block-stack">
                          {Array.from({ length: shown }, (_, i) => (
                            <img
                              key={i}
                              src={PAX_PAMIR_CUTOUT_ASSETS.blocks[coalition]}
                              alt=""
                              className="pp-silk-army-block"
                            />
                          ))}
                        </span>
                        <span
                          className="pp-piece-count-pip"
                          style={{
                            background: COALITION_HEX[coalition],
                            color: coalitionInk(coalition),
                          }}
                        >
                          {count}
                        </span>
                      </span>
                    );
                  })}
                </div>
              ) : null}

              {tribesList.length > 0 ? (
                <div className="pp-silk-tribes-row">
                  {tribesList.map(({ person, seat, count }) => {
                    const shown = Math.min(count, 3);
                    return (
                      <span
                        key={person.id}
                        className="pp-silk-tribe-group"
                        title={`${count} ${person.name} Tribe${count === 1 ? '' : 's'} in ${REGION_NAME[region]}`}
                      >
                        <span className="pp-silk-cyl-stack">
                          {Array.from({ length: shown }, (_, i) => (
                            <img
                              key={i}
                              src={seatCylinderSrc(seat)}
                              alt=""
                              className="pp-silk-tribe-cyl"
                            />
                          ))}
                        </span>
                        <span className="pp-silk-tribe-label">
                          {person.name.length > 8 ? `${person.name.slice(0, 7)}…` : person.name}
                          {count > 1 ? ` ×${count}` : ''}
                        </span>
                      </span>
                    );
                  })}
                </div>
              ) : null}

              {!hasAnyPiece ? (
                <span className="pp-silk-empty-star" aria-hidden="true">
                  ✦
                </span>
              ) : null}
            </div>
          );
        })}

        {/* Laying-Flat Coalition Road Blocks Positioned Directly Across the 9 Dotted Border Seams */}
        {mapGeo.borders.map((border) => {
          const seam = mapGeo.seams[border];
          if (!seam) return null;
          const activeRoads = COALITIONS.filter((c) => (game.roads[border]?.[c] ?? 0) > 0);
          const isHighlighted = highlightBorders.has(border);
          const isChosen = selectedBorder === border;
          if (!activeRoads.length && !isHighlighted && !isChosen) return null;
          return (
            <button
              key={border}
              type="button"
              className={`pp-road-node${activeRoads.length > 0 ? ' has-roads' : ''}${isHighlighted ? ' is-target' : ''}${isChosen ? ' is-chosen' : ''}`}
              style={{
                left: `${seam.mx / 10}%`,
                top: `${seam.my / 5.625}%`,
              }}
              title={
                activeRoads.length > 0
                  ? `${borderLabel(border)}: ${activeRoads.map((c) => `${game.roads[border]![c]} ${COALITION_NAME[c]} road(s)`).join(', ')}`
                  : `Place road on ${borderLabel(border)}`
              }
              onClick={() => onSelectBorder?.(border)}
            >
              {activeRoads.length > 0 ? (
                <span className="pp-silk-road-cluster">
                  {activeRoads.map((c) => {
                    const count = game.roads[border]![c] ?? 0;
                    return (
                      <span
                        key={c}
                        className="pp-silk-road-piece"
                        style={{
                          ['--road-rot' as string]: `${Math.max(-38, Math.min(38, seam.angle * 0.45))}deg`,
                        }}
                      >
                        <img
                          src={PAX_PAMIR_CUTOUT_ASSETS.blocks[c]}
                          alt={`${COALITION_NAME[c]} road`}
                          className="pp-silk-road-block-img"
                        />
                        <span
                          className="pp-silk-road-badge"
                          style={{ background: COALITION_HEX[c], color: coalitionInk(c) }}
                        >
                          ×{count}
                        </span>
                      </span>
                    );
                  })}
                </span>
              ) : (
                <span className="pp-road-empty">+ Road</span>
              )}
            </button>
          );
        })}
      </div>
      {children}
    </div>
  );
}

