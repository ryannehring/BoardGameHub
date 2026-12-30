import React from 'react';
import { useIsPhone } from '../../hub/useViewport';
import { COIN_IMAGE_URL, SHIELD_IMAGE_URLS, WORKER_IMAGE_URL } from './assets';
import { count, describeTile, getEstateMap } from './cobEngine';
import {
  DiePipsGroup,
  DIGI_TERRAIN,
  hexPoints,
  HexTileSvg,
} from './CobIcons';
import { AREA_WORDS, SHIELD_META } from './data';
import { CobPlayerState, HexTile, TileCategory } from './types';

interface EstateBoardProps {
  player: CobPlayerState;
  /** "Your estate" */
  title: string;
  allPlayers: CobPlayerState[];
  isActiveTurn: boolean;
  /** Where the picked stored tile can go now, with the workers it costs there */
  validHexCosts: Record<string, number>;
  /** With the time of the tap. */
  onHexClick: (hexId: string, at: number) => void;
  onInspectTile: (tile: HexTile) => void;
  onInspectResource?: (kind: 'worker' | 'silverling' | 'order') => void;
  /** An empty space explains itself */
  onInspectHex?: (category: TileCategory, dieValue: 1 | 2 | 3 | 4 | 5 | 6) => void;
  /** The space that is marked for the picked tile, which is shown there */
  pickedHexId?: string | null;
  pickedTile?: HexTile | null;
  /** The tile that was placed last: it stands out, so that nobody has to look for it */
  newestTileId?: string | null;
  /** TV: only the spaces, with no frame, fittings or controls */
  bare?: boolean;
}

const HEX_RADIUS = 31.5;
const SQRT3 = Math.sqrt(3);

function axialToPixel(q: number, r: number): { x: number; y: number } {
  return {
    x: HEX_RADIUS * SQRT3 * (q + r / 2),
    y: HEX_RADIUS * 1.5 * r,
  };
}

/** Polar point on the circular compass ring */
function polar(r: number, deg: number): { x: number; y: number } {
  const rad = ((deg - 90) * Math.PI) / 180;
  return { x: r * Math.cos(rad), y: r * Math.sin(rad) };
}

export const EstateBoard: React.FC<EstateBoardProps> = ({
  player,
  title,
  allPlayers,
  isActiveTurn,
  validHexCosts,
  onHexClick,
  onInspectTile,
  onInspectResource,
  onInspectHex,
  pickedHexId = null,
  pickedTile = null,
  newestTileId = null,
  bare = false,
}) => {
  // Phone: the board is drawn tight around the hex field (square frame, fittings moved into the
  // corners) so each of the 37 hexes stays a finger-sized target at 360-390px wide.
  const isPhone = useIsPhone();
  const estate = getEstateMap(player.estateId);
  // Border Posts stand outside the hex field
  const bareRadius = estate.borderPosts ? 216 : 201;
  const placedCount = Object.keys(player.estateTiles).length;

  // The price under the die face of a space that is possible now
  const badge = { x: -25, y: 8, w: 50, h: 18, textY: 21.7 };

  // Shipping turn-order arc: 6 water segments along top-right bezel (deg 22..76)
  const shipArcAngles = [24, 34, 44, 54, 64, 74];
  // Phone: the same 6 segments tucked into the top-right corner of the square frame
  const phoneShipArcAngles = [28.5, 35.1, 41.7, 48.3, 54.9, 61.5];

  // What stands out is drawn last, so that the spaces around it do not cut anything off
  const layer = (id: string) => (id === pickedHexId ? 3 : player.estateTiles[id]?.id === newestTileId ? 2 : id in validHexCosts ? 1 : 0);
  const hexDrawOrder = [...estate.hexes].sort((a, b) => layer(a.id) - layer(b.id));

  const bonusChips = player.claimedBonusTiles.map((b) => (
    <span key={`${b.category}_${b.size}`} className="cob-bonus-chip">All {AREA_WORDS[b.category].all}: +{b.vp}</span>
  ));

  const pointsWord = player.vp === 1 ? 'point' : 'points';
  const orderLabel = 'Who goes first? The ships decide.';
  /** A fitting of the frame that explains itself */
  const fitting = (kind: 'worker' | 'silverling' | 'order', label: string) => onInspectResource && {
    role: 'button',
    tabIndex: 0,
    'aria-label': label,
    style: { cursor: 'zoom-in' },
    onClick: () => onInspectResource(kind),
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      onInspectResource(kind);
    },
  };

  return (
    <div className="cob-estate">
      {!isPhone && !bare && (
        <div className="cob-burgundy-ribbon cob-nameplate">
          <i style={{ background: player.color }} />
          <strong className="font-display">{title}</strong>
          <span>{estate.name} · {placedCount} of {estate.hexes.length} spaces filled</span>
          {bonusChips}
        </div>
      )}

      {/* DIGIDICED CIRCULAR COMPASS-RING ESTATE BOARD */}
      <div className="cob-estate-fit">
      <svg
        className="cob-estate-svg"
        width={780}
        height={780}
        viewBox={bare ? `${-bareRadius} ${-bareRadius} ${2 * bareRadius} ${2 * bareRadius}` : isPhone ? '-222 -222 444 444' : '-264 -264 528 528'}
        style={{
          height: 'auto',
          display: 'block',
          overflow: 'visible',
          filter: 'drop-shadow(0 12px 24px rgba(38, 20, 7, 0.45))',
        }}
        role="group"
        aria-label={title}
      >
        <defs>
          <radialGradient id="cobRingWood" cx="45%" cy="35%" r="65%">
            <stop offset="0%" stopColor="#e5c894" />
            <stop offset="68%" stopColor="#c9a265" />
            <stop offset="100%" stopColor="#8d6230" />
          </radialGradient>
          <radialGradient id="cobWellDark" cx="50%" cy="50%" r="55%">
            <stop offset="0%" stopColor="#26180c" />
            <stop offset="85%" stopColor="#120b05" />
            <stop offset="100%" stopColor="#080502" />
          </radialGradient>
          <linearGradient id="cobGoldShield" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#fae29c" />
            <stop offset="50%" stopColor="#d49e3a" />
            <stop offset="100%" stopColor="#875914" />
          </linearGradient>
          <linearGradient id="cobSilverShield" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#f8fafc" />
            <stop offset="55%" stopColor="#cbd5e1" />
            <stop offset="100%" stopColor="#64748b" />
          </linearGradient>
          <clipPath id="cobRingWorkerClip">
            <rect x="-46" y="-16" width="25" height="32" rx="4" />
          </clipPath>
        </defs>

        {bare ? (
          <circle r={bareRadius - 4} fill="url(#cobWellDark)" stroke="#c9a265" strokeWidth="6" />
        ) : isPhone ? (
          <>
            {/* PHONE: SQUARE CARVED FRAME — THE COMPASS RING CROPPED TO ITS FOUR CORNERS */}
            <rect x="-220.5" y="-220.5" width="441" height="441" rx="58" fill="#5e3a19" stroke="#2d1808" strokeWidth="3" />
            <rect x="-215.5" y="-215.5" width="431" height="431" rx="53" fill="url(#cobRingWood)" stroke="#f3d999" strokeWidth="2" />
            {[0, 90, 180, 270].flatMap((quarter) =>
              [30, 40, 50, 60].map((offset) => {
                const deg = quarter + offset;
                const p1 = polar(220, deg);
                const p2 = polar(244, deg);
                return (
                  <line
                    key={deg}
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke="#6c451d"
                    strokeWidth={deg % 30 === 0 ? 1.8 : 0.9}
                    strokeOpacity="0.45"
                  />
                );
              })
            )}

            {/* Recessed Dark Estate Well */}
            <circle cx="0" cy="0" r="214" fill="url(#cobWellDark)" stroke="#633c18" strokeWidth="4.5" />
            <circle cx="0" cy="0" r="210" fill="none" stroke="#d8ab5b" strokeWidth="1.2" strokeOpacity="0.55" />

            {/* TOP-RIGHT CORNER: BLUE SHIPPING TURN-ORDER TRACK */}
            <g {...fitting('order', orderLabel)}>
              {phoneShipArcAngles.map((deg, idx) => {
                const pt = polar(228, deg);
                const playersHere = allPlayers.filter(
                  (p) => Math.min(5, p.shipTrackPos) === idx
                );
                return (
                  <g key={idx} transform={`translate(${pt.x.toFixed(1)}, ${pt.y.toFixed(1)})`}>
                    <circle cx="0" cy="0" r="12" fill="#2b82c9" stroke="#fef3c7" strokeWidth="1.6" />
                    <path d="M-6,3 Q0,-1 6,3" fill="none" stroke="#bae6fd" strokeWidth="1.4" />
                    {playersHere.map((pl, stackIdx) => (
                      <circle
                        key={pl.id}
                        cx="0"
                        cy={-stackIdx * 3.8}
                        r="5.8"
                        fill={pl.color}
                        stroke="#1c1108"
                        strokeWidth="1.5"
                      />
                    ))}
                  </g>
                );
              })}
            </g>

            {/* TOP-LEFT CORNER: WORKERS (TAP TO ENLARGE) */}
            <g
              transform="translate(-170, -174)"
              {...fitting('worker', `${count(player.workers, 'worker')}: what are they for?`)}
            >
              <rect x="-32" y="-23" width="64" height="46" rx="11" fill="#4b2a16" stroke="#f3d68a" strokeWidth="2.4" />
              <image
                href={WORKER_IMAGE_URL}
                x="-27"
                y="-15"
                width="23"
                height="30"
                preserveAspectRatio="xMidYMid slice"
              />
              <text x="13" y="7" textAnchor="middle" fill="#fef3c7" fontSize="20" fontWeight="900">
                ×{player.workers}
              </text>
            </g>

            {/* BOTTOM-LEFT CORNER: SILVERLINGS (TAP TO ENLARGE) */}
            <g
              transform="translate(-170, 174)"
              {...fitting('silverling', `${player.silverlings} silver: what is it for?`)}
            >
              <rect x="-32" y="-23" width="64" height="46" rx="11" fill="url(#cobSilverShield)" stroke="#2c1b0e" strokeWidth="2.4" />
              <image href={COIN_IMAGE_URL} x="-28" y="-13" width="26" height="26" />
              <text x="14" y="7" textAnchor="middle" fill="#0f172a" fontSize="20" fontWeight="900">
                {player.silverlings}
              </text>
            </g>

            {/* BOTTOM-RIGHT CORNER: VICTORY POINTS */}
            <g transform="translate(170, 174)">
              <rect x="-32" y="-23" width="64" height="46" rx="11" fill="url(#cobGoldShield)" stroke="#361f09" strokeWidth="2.4" />
              <text x="0" y="0" textAnchor="middle" fill="#2c1606" fontSize="21" fontWeight="900">
                {player.vp}
              </text>
              <text x="0" y="16" textAnchor="middle" fill="#4f2c0d" fontSize="16" fontWeight="800">
                {pointsWord}
              </text>
            </g>

          </>
        ) : (
          <>
        {/* Outer Brass Rim */}
        <circle cx="0" cy="0" r="258" fill="#5e3a19" stroke="#2d1808" strokeWidth="3.5" />
        {/* Main Carved Parchment-Wood Compass Ring */}
        <circle cx="0" cy="0" r="252" fill="url(#cobRingWood)" stroke="#f3d999" strokeWidth="2" />
        {/* Engraved Compass Ticks around Ring */}
        {Array.from({ length: 36 }, (_, i) => {
          const deg = i * 10;
          const p1 = polar(218, deg);
          const p2 = polar(248, deg);
          return (
            <line
              key={deg}
              x1={p1.x}
              y1={p1.y}
              x2={p2.x}
              y2={p2.y}
              stroke="#6c451d"
              strokeWidth={i % 3 === 0 ? 1.8 : 0.9}
              strokeOpacity="0.45"
            />
          );
        })}

        {/* Recessed Dark Estate Well */}
        <circle cx="0" cy="0" r="214" fill="url(#cobWellDark)" stroke="#633c18" strokeWidth="4.5" />
        <circle cx="0" cy="0" r="210" fill="none" stroke="#d8ab5b" strokeWidth="1.2" strokeOpacity="0.55" />

        {/* TOP 'N' COMPASS FINIAL */}
        <g transform="translate(0, -238)">
          <ellipse cx="0" cy="0" rx="26" ry="15" fill="#4f2c13" stroke="#f3d68a" strokeWidth="2.4" />
          <text x="0" y="5.5" textAnchor="middle" fill="#fde9b2" fontSize="16" fontWeight="900" fontFamily="serif">
            N
          </text>
        </g>

        {/* UPPER-RIGHT BLUE SHIPPING TURN-ORDER TRACK ON RING */}
        <g {...fitting('order', orderLabel)}>
          <title>{orderLabel}</title>
          {shipArcAngles.map((deg, idx) => {
            const pt = polar(234, deg);
            const playersHere = allPlayers.filter(
              (p) => Math.min(5, p.shipTrackPos) === idx
            );
            return (
              <g key={idx} transform={`translate(${pt.x.toFixed(1)}, ${pt.y.toFixed(1)})`}>
                <circle
                  cx="0"
                  cy="0"
                  r="13.5"
                  fill="#2b82c9"
                  stroke="#fef3c7"
                  strokeWidth="1.6"
                />
                <path d="M-7,3 Q0,-1 7,3" fill="none" stroke="#bae6fd" strokeWidth="1.4" />
                {playersHere.map((pl, stackIdx) => (
                  <circle
                    key={pl.id}
                    cx="0"
                    cy={-stackIdx * 4.2}
                    r="6.2"
                    fill={pl.color}
                    stroke="#1c1108"
                    strokeWidth="1.5"
                  />
                ))}
              </g>
            );
          })}
        </g>

        {/* LOWER-LEFT SILVERLINGS MEDALLION (CLICK TO ENLARGE) */}
        <g
          transform="translate(-190, 144)"
          {...fitting('silverling', `${player.silverlings} silver: what is it for?`)}
        >
          <title>{player.silverlings} silver: what is it for?</title>
          <rect
            x="-28"
            y="-22"
            width="56"
            height="44"
            rx="11"
            fill="url(#cobSilverShield)"
            stroke="#2c1b0e"
            strokeWidth="2.4"
          />
          <image href={COIN_IMAGE_URL} x="-23" y="-19" width="23" height="23" />
          <text x="12" y="0" textAnchor="middle" fill="#0f172a" fontSize="18" fontWeight="900">
            {player.silverlings}
          </text>
          <text x="0" y="16.5" textAnchor="middle" fill="#334155" fontSize="13" fontWeight="800">
            silver
          </text>
        </g>

        {/* BOTTOM WORKERS CARVED WOODEN PLAQUE (CLICK TO ENLARGE) */}
        <g
          transform="translate(0, 235)"
          {...fitting('worker', `${count(player.workers, 'worker')}: what are they for?`)}
        >
          <title>{count(player.workers, 'worker')}: what are they for?</title>
          <rect
            x="-55"
            y="-21"
            width="110"
            height="42"
            rx="10"
            fill="#4b2a16"
            stroke="#f3d68a"
            strokeWidth="2.4"
          />
          <image
            href={WORKER_IMAGE_URL}
            x="-46"
            y="-16"
            width="25"
            height="32"
            preserveAspectRatio="xMidYMid slice"
            clipPath="url(#cobRingWorkerClip)"
          />
          <rect
            x="-46"
            y="-16"
            width="25"
            height="32"
            rx="4"
            fill="none"
            stroke="#f3d68a"
            strokeWidth="1.4"
          />
          <text x="15" y="1" textAnchor="middle" fill="#fef3c7" fontSize="18" fontWeight="900">
            × {player.workers}
          </text>
          <text x="15" y="15" textAnchor="middle" fill="#e6c483" fontSize="13" fontWeight="800">
            {player.workers === 1 ? 'worker' : 'workers'}
          </text>
        </g>

        {/* LOWER-RIGHT GOLDEN VICTORY POINTS MEDALLION */}
        <g transform="translate(190, 144)">
          <rect
            x="-28"
            y="-22"
            width="56"
            height="44"
            rx="11"
            fill="url(#cobGoldShield)"
            stroke="#361f09"
            strokeWidth="2.4"
          />
          <text x="0" y="1.5" textAnchor="middle" fill="#2c1606" fontSize="19" fontWeight="900">
            {player.vp}
          </text>
          <text x="0" y="16" textAnchor="middle" fill="#4f2c0d" fontSize="13.5" fontWeight="800">
            {pointsWord}
          </text>
        </g>

        {/* RIGHT ACTIVE TURN SEAL */}
        {isActiveTurn && (
          <g transform="translate(235, 0)">
            <circle cx="0" cy="0" r="20" fill="#821722" stroke="#f5d57a" strokeWidth="2.5" />
            <text x="0" y="4.2" textAnchor="middle" fill="#fef08a" fontSize="11.5" fontWeight="800">
              TURN
            </text>
          </g>
        )}
          </>
        )}

        {/* BORDER POSTS (Estate #11) */}
        {estate.borderPosts?.map((post, i) => {
          const { x, y } = axialToPixel(post.q, post.r);
          const linked = post.hexIds.some((id) => player.estateTiles[id]);
          return (
            <g key={i} transform={`translate(${x.toFixed(1)}, ${y.toFixed(1)})`}>
              <title>{`Border post ${i + 1}: ${linked ? 'connected' : 'not connected yet'}`}</title>
              <circle r="15" fill={linked ? '#15803d' : '#4b2a16'} stroke="#f3d68a" strokeWidth="2" />
              <path d="M-6,9 V-3 H-8 V-9 H-4.5 V-6.5 H-1.8 V-9 H1.8 V-6.5 H4.5 V-9 H8 V-3 H6 V9 Z" fill="#f3ebd8" stroke="#2d1808" strokeWidth="1.2" />
              <path d="M-2.2,9 V4 Q0,1.5 2.2,4 V9 Z" fill="#2d1808" />
            </g>
          );
        })}

        {/* THE 37 ESTATE HEXES */}
        {hexDrawOrder.map((hex) => {
          const { x, y } = axialToPixel(hex.q, hex.r);
          const placed = player.estateTiles[hex.id];
          const isPicked = hex.id === pickedHexId;
          const isLegal = !placed && hex.id in validHexCosts;
          const workersNeeded = isLegal ? validHexCosts[hex.id] : 0;
          const pal = DIGI_TERRAIN[hex.category];
          const shield = player.shields?.[hex.id];
          const isNewest = Boolean(placed) && placed.id === newestTileId;

          const space = `${AREA_WORDS[hex.category].color} space with a ${hex.dieValue}`;
          const hexLabel = placed
            ? `${describeTile(placed)}${shield ? ` with the shield ${SHIELD_META[shield.kind].name}` : ''} on the ${space}`
            : isLegal
            ? `Place it on the ${space}${workersNeeded > 0 ? `, for ${count(workersNeeded, 'worker')}` : ''}`
            : `Empty ${space}`;
          const onTap = bare ? undefined : isLegal ? (e: React.SyntheticEvent) => onHexClick(hex.id, e.timeStamp)
            : placed ? () => onInspectTile(placed)
            : onInspectHex && (() => onInspectHex(hex.category, hex.dieValue));

          return (
            <g
              key={hex.id}
              className={isLegal ? 'cob-hex is-legal' : 'cob-hex'}
              transform={`translate(${x.toFixed(1)}, ${y.toFixed(1)})`}
              style={{ cursor: onTap ? 'pointer' : 'default' }}
              role={onTap ? 'button' : undefined}
              aria-pressed={isPicked || undefined}
              tabIndex={onTap ? (isLegal || placed ? 0 : -1) : undefined}
              aria-label={hexLabel}
              onClick={onTap}
              onKeyDown={(e) => {
                if (!onTap || (e.key !== 'Enter' && e.key !== ' ')) return;
                e.preventDefault();
                e.stopPropagation();
                onTap(e);
              }}
            >
              <title>{hexLabel}</title>
              {placed ? (
                <g data-glide={placed.id}>
                  <g transform="translate(-31.5, -31.5)">
                    <HexTileSvg tile={placed} size={63} label={!bare} />
                    {shield && (
                      <image data-glide={shield.id} href={SHIELD_IMAGE_URLS[shield.kind]} x="16" y="13" width="31" height="35" />
                    )}
                  </g>
                  {isNewest && <polygon key={placed.id} className="cob-newest" points={hexPoints(0, 0, HEX_RADIUS - 1)} />}
                </g>
              ) : isPicked && pickedTile ? (
                <>
                  <g transform="translate(-31.5, -31.5)" opacity="0.82"><HexTileSvg tile={pickedTile} size={63} /></g>
                  <polygon points={hexPoints(0, 0, HEX_RADIUS - 1)} fill="none" stroke="#ffffff" strokeWidth="5" />
                </>
              ) : (
                <>
                  {/* Recessed bevelled terrain hex */}
                  <polygon
                    points={hexPoints(0, 0, HEX_RADIUS - 1.5)}
                    fill={pal.emptyFill}
                    stroke={isPicked ? '#ffffff' : isLegal ? '#fef08a' : pal.stroke}
                    strokeWidth={isPicked ? 7 : isLegal ? 4 : 2}
                  />
                  {/* Inner lighter bevel highlight */}
                  <polygon
                    points={hexPoints(0, 0, HEX_RADIUS - 4.8)}
                    fill="none"
                    stroke={pal.bevel}
                    strokeWidth="1.2"
                    strokeOpacity="0.65"
                  />

                  {/* Crisp Cream Die-Face Square with Pips (Exact DIGIDICED Signature!) */}
                  <g transform={isLegal ? 'translate(0, -7)' : undefined}>
                    <rect
                      x="-13.5"
                      y="-13.5"
                      width="27"
                      height="27"
                      rx="5.5"
                      fill={isLegal ? '#fef9c3' : 'rgba(252, 245, 228, 0.86)'}
                      stroke={isLegal ? '#8c1b27' : 'rgba(48, 28, 12, 0.55)'}
                      strokeWidth={isLegal ? 1.8 : 1.2}
                    />
                    <DiePipsGroup
                      value={hex.dieValue}
                      scale={0.96}
                      color={isLegal ? '#6d141c' : '#24170c'}
                    />
                  </g>

                  {isLegal && (
                    <>
                      <rect x={badge.x} y={badge.y} width={badge.w} height={badge.h} rx="5" fill={workersNeeded === 0 ? '#15803d' : '#7c2d12'} stroke="#fef08a" strokeWidth="1.1" />
                      {workersNeeded === 0 ? (
                        <text x="0" y={badge.textY} textAnchor="middle" fill="#ffffff" fontSize="13.5" fontWeight="900">HERE</text>
                      ) : (
                        <>
                          <image href={WORKER_IMAGE_URL} x="-19" y="9.5" width="11.5" height="15" preserveAspectRatio="xMidYMid slice" />
                          <text x="7" y={badge.textY} textAnchor="middle" fill="#fef3c7" fontSize="14" fontWeight="900">−{workersNeeded}</text>
                        </>
                      )}
                    </>
                  )}
                </>
              )}
            </g>
          );
        })}
      </svg>
      </div>
    </div>
  );
};
