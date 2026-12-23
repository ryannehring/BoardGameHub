import React from 'react';
import { useIsPhone, useIsTouch } from '../../hub/useViewport';
import { COIN_IMAGE_URL, SHIELD_IMAGE_URLS, WORKER_IMAGE_URL } from './assets';
import { getEstateMap } from './cobEngine';
import {
  DiePipsGroup,
  DIGI_TERRAIN,
  hexPoints,
  HexTileSvg,
  PhoneWrap,
} from './CobIcons';
import { CATEGORY_META, SHIELD_META } from './data';
import { CobPlayerState, HexTile, TileCategory } from './types';

interface EstateBoardProps {
  player: CobPlayerState;
  allPlayers: CobPlayerState[];
  isActiveTurn: boolean;
  /** Map of hexId -> workersNeeded for legal placements of currently selected storage tile */
  validHexCosts: Record<string, number>;
  onHexClick: (hexId: string) => void;
  onInspectTile: (tile: HexTile) => void;
  onInspectResource?: (kind: 'worker' | 'silverling') => void;
  onOpenHelp: () => void;
  /** Phone: the player chips above the board switch whose Estate is shown */
  onSelectPlayer?: (playerId: string) => void;
  /** Touch: tapping an empty space explains it (a mouse reads the hover title instead) */
  onInspectHex?: (category: TileCategory, dieValue: 1 | 2 | 3 | 4 | 5 | 6) => void;
  /** Legal space tapped but not confirmed yet */
  pickedHexId?: string | null;
  /** TV: only the hex field, with no frame, fittings or controls */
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
  allPlayers,
  isActiveTurn,
  validHexCosts,
  onHexClick,
  onInspectTile,
  onInspectResource,
  onOpenHelp,
  onSelectPlayer,
  onInspectHex,
  pickedHexId = null,
  bare = false,
}) => {
  // Phone: the board is drawn tight around the hex field (square frame, fittings moved into the
  // corners) so each of the 37 hexes stays a finger-sized target at 360-390px wide.
  const isPhone = useIsPhone();
  const isTouch = useIsTouch();
  const estate = getEstateMap(player.estateId);
  // Border Posts stand outside the hex field
  const bareRadius = estate.borderPosts ? 216 : 201;
  const placedCount = Object.keys(player.estateTiles).length;

  // Legal-placement badge under the die face; drawn larger on phones so the Worker cost stays readable
  const badge = isPhone
    ? { x: -25, y: 8, w: 50, h: 18, rx: 5, textY: 21.7, placeSize: 13.5, costSize: 14, imgX: -19, imgY: 9.5, imgW: 11.5, imgH: 15, costX: 7, lift: -7 }
    : { x: -21, y: 10, w: 42, h: 14.5, rx: 4, textY: 20.2, placeSize: 8.5, costSize: 9, imgX: -16, imgY: 11.5, imgW: 9, imgH: 11.5, costX: 6, lift: -6 };

  // Shipping turn-order arc: 6 water segments along top-right bezel (deg 22..76)
  const shipArcAngles = [24, 34, 44, 54, 64, 74];
  // Phone: the same 6 segments tucked into the top-right corner of the square frame
  const phoneShipArcAngles = [28.5, 35.1, 41.7, 48.3, 54.9, 61.5];

  // Phone: legal spaces are drawn last so their larger PLACE / Worker-cost badges are never cut off by
  // the neighbouring hexes below them. Desktop keeps the map's own order.
  const hexDrawOrder = isPhone
    ? [
        ...estate.hexes.filter((h) => !Object.prototype.hasOwnProperty.call(validHexCosts, h.id)),
        ...estate.hexes.filter((h) => Object.prototype.hasOwnProperty.call(validHexCosts, h.id)),
      ]
    : estate.hexes;

  const bonusChips = player.claimedBonusTiles.map((b) => (
    <span
      key={`${b.category}_${b.size}`}
      className="cob-fine"
      style={{
        fontSize: 10.5,
        fontWeight: 900,
        padding: '1px 7px',
        borderRadius: 99,
        background: '#f5d57a',
        color: '#361c0b',
      }}
      title={`Completed all ${CATEGORY_META[b.category].name} hexes (+${b.vp} VP)`}
    >
      ★ {CATEGORY_META[b.category].shortName} +{b.vp}
    </span>
  ));

  return (
    <div
      className="cob-estate"
      style={{
        width: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        position: 'relative',
      }}
    >
      {/* Phone: one chip per player — tap to look at that Estate */}
      {isPhone && (
        <div className="cob-estate-bar">
          <div className="cob-estate-chips" role="group" aria-label="Choose whose Estate to view">
            {allPlayers.map((p) => {
              const viewed = p.id === player.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  className={`cob-estate-chip${viewed ? ' is-viewed' : ''}`}
                  aria-pressed={viewed}
                  aria-label={`View ${p.name === 'You' ? 'your' : `${p.name}'s`} Estate (${p.vp} VP)`}
                  onClick={() => onSelectPlayer?.(p.id)}
                >
                  <span className="cob-estate-chip-dot" style={{ background: p.color }} />
                  <span className="cob-estate-chip-name">{p.name}</span>
                  <strong>{p.vp} VP</strong>
                </button>
              );
            })}
          </div>
          <div className="cob-estate-caption">
            <span>
              {placedCount}/{estate.hexes.length} built
            </span>
            {bonusChips}
          </div>
        </div>
      )}

      {/* Compact Estate Nameplate */}
      {!isPhone && !bare && (
      <div
        className="cob-burgundy-ribbon"
        style={{
          padding: '5px 16px',
          marginBottom: 6,
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          flexWrap: 'wrap',
          justifyContent: 'center',
        }}
      >
        <span
          style={{
            width: 11,
            height: 11,
            borderRadius: '50%',
            background: player.color,
            border: '1.5px solid #fef9c3',
            boxShadow: `0 0 8px ${player.color}`,
          }}
        />
        <strong className="font-display" style={{ fontSize: 15, letterSpacing: '0.03em' }}>
          {player.name === 'You' ? 'Your Estate' : `${player.name}'s Estate`}
        </strong>
        <span style={{ fontSize: 11.5, opacity: 0.88 }}>
          {estate.name.split('—')[0].trim()} • {placedCount}/{estate.hexes.length} Built
        </span>
        {bonusChips}
      </div>
      )}

      {/* DIGIDICED CIRCULAR COMPASS-RING ESTATE BOARD */}
      <PhoneWrap on={isPhone} className="cob-estate-fit">
      <svg
        className="cob-estate-svg"
        width={780}
        height={780}
        viewBox={bare ? `${-bareRadius} ${-bareRadius} ${2 * bareRadius} ${2 * bareRadius}` : isPhone ? '-222 -222 444 444' : '-264 -264 528 528'}
        style={{
          height: 'auto',
          display: 'block',
          filter: 'drop-shadow(0 12px 24px rgba(38, 20, 7, 0.45))',
        }}
        role="img"
        aria-label={
          player.name === 'You'
            ? 'Your Castles of Burgundy Estate'
            : `${player.name}'s Castles of Burgundy Estate`
        }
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
            <g>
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

            {/* TOP CENTRE: '?' ICON GUIDE (padded so a finger hits it) */}
            <g
              className="cob-ring-btn"
              transform="translate(0, -196)"
              style={{ cursor: 'pointer' }}
              role="button"
              tabIndex={0}
              aria-label="Open Piece & Icon Guide"
              onClick={onOpenHelp}
            >
              <rect x="-30" y="-22" width="60" height="42" fill="transparent" />
              <rect x="-19" y="-16" width="38" height="32" rx="9" fill="#6d141c" stroke="#f3d68a" strokeWidth="2.2" />
              <text x="0" y="8" textAnchor="middle" fill="#fef08a" fontSize="22" fontWeight="900" fontFamily="serif">
                ?
              </text>
            </g>

            {/* TOP-LEFT CORNER: WORKERS (TAP TO ENLARGE) */}
            <g
              className="cob-ring-btn"
              transform="translate(-170, -174)"
              style={{ cursor: onInspectResource ? 'zoom-in' : 'default' }}
              role="button"
              tabIndex={0}
              aria-label={`Workers: ${player.workers} — show rules`}
              onClick={() => onInspectResource?.('worker')}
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
              className="cob-ring-btn"
              transform="translate(-170, 174)"
              style={{ cursor: onInspectResource ? 'zoom-in' : 'default' }}
              role="button"
              tabIndex={0}
              aria-label={`Silverlings: ${player.silverlings} — show rules`}
              onClick={() => onInspectResource?.('silverling')}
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
              <text x="0" y="2" textAnchor="middle" fill="#2c1606" fontSize="21" fontWeight="900">
                {player.vp}
              </text>
              <text x="0" y="17" textAnchor="middle" fill="#4f2c0d" fontSize="13.5" fontWeight="900">
                VP
              </text>
            </g>

            {/* BOTTOM CENTRE: ACTIVE TURN SEAL */}
            {isActiveTurn && (
              <g transform="translate(0, 196)">
                <rect x="-29" y="-12" width="58" height="24" rx="12" fill="#821722" stroke="#f5d57a" strokeWidth="2.2" />
                <text x="0" y="4.8" textAnchor="middle" fill="#fef08a" fontSize="13.5" fontWeight="900">
                  TURN
                </text>
              </g>
            )}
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
        <g>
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

        {/* LEFT '?' ICON GUIDE MEDALLION ON RING (CLICKABLE!) */}
        <g
          transform="translate(-235, 0)"
          style={{ cursor: 'pointer' }}
          onClick={onOpenHelp}
        >
          <title>Open Piece &amp; Icon Guide</title>
          <rect
            x="-19"
            y="-22"
            width="38"
            height="44"
            rx="10"
            fill="#6d141c"
            stroke="#f3d68a"
            strokeWidth="2.4"
          />
          <text x="0" y="9" textAnchor="middle" fill="#fef08a" fontSize="26" fontWeight="900" fontFamily="serif">
            ?
          </text>
        </g>

        {/* LOWER-LEFT SILVERLINGS MEDALLION (CLICK TO ENLARGE) */}
        <g
          transform="translate(-190, 144)"
          style={{ cursor: onInspectResource ? 'zoom-in' : 'default' }}
          onClick={() => onInspectResource?.('silverling')}
        >
          <title>Silverlings ({player.silverlings}) — Click to enlarge &amp; view rules</title>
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
          <image href={COIN_IMAGE_URL} x="-24" y="-14" width="24" height="24" />
          <text x="12" y="4" textAnchor="middle" fill="#0f172a" fontSize="18" fontWeight="900">
            {player.silverlings}
          </text>
          <text x="0" y="16.5" textAnchor="middle" fill="#334155" fontSize="7.8" fontWeight="800">
            SILVER
          </text>
        </g>

        {/* BOTTOM WORKERS CARVED WOODEN PLAQUE (CLICK TO ENLARGE) */}
        <g
          transform="translate(0, 235)"
          style={{ cursor: onInspectResource ? 'zoom-in' : 'default' }}
          onClick={() => onInspectResource?.('worker')}
        >
          <title>Workers ({player.workers}) — Click to enlarge &amp; view rules</title>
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
          <text x="15" y="2" textAnchor="middle" fill="#fef3c7" fontSize="18" fontWeight="900">
            × {player.workers}
          </text>
          <text x="15" y="14.5" textAnchor="middle" fill="#e6c483" fontSize="8" fontWeight="800">
            WORKERS
          </text>
        </g>

        {/* LOWER-RIGHT GOLDEN VICTORY POINTS MEDALLION */}
        <g transform="translate(190, 144)">
          <title>Victory Points ({player.vp})</title>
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
          <text x="0" y="3" textAnchor="middle" fill="#2c1606" fontSize="19" fontWeight="900">
            {player.vp}
          </text>
          <text x="0" y="16" textAnchor="middle" fill="#4f2c0d" fontSize="8.2" fontWeight="900">
            VP
          </text>
        </g>

        {/* RIGHT ACTIVE TURN SEAL */}
        {isActiveTurn && (
          <g transform="translate(235, 0)">
            <circle cx="0" cy="0" r="20" fill="#821722" stroke="#f5d57a" strokeWidth="2.5" />
            <text x="0" y="4" textAnchor="middle" fill="#fef08a" fontSize="9.5" fontWeight="900">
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
          // Phone: the TURN seal sits bottom centre, so that post moves beside it
          const px = isPhone && post.r === 4 ? x - 50 : x;
          return (
            <g key={i} transform={`translate(${px.toFixed(1)}, ${y.toFixed(1)})`}>
              <title>{`Border Post ${i + 1}: ${linked ? 'connected' : 'not connected'}`}</title>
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
          const inspectable = Boolean(placed) && !bare;
          const isPicked = hex.id === pickedHexId;
          const isLegal = Object.prototype.hasOwnProperty.call(validHexCosts, hex.id);
          const workersNeeded = isLegal ? validHexCosts[hex.id] : 0;
          const pal = DIGI_TERRAIN[hex.category];
          const shield = player.shields?.[hex.id];

          const catName = CATEGORY_META[hex.category].name;
          const hexLabel = placed
            ? `${catName} hex [${hex.dieValue}] — built (${CATEGORY_META[placed.category].name}${shield ? `, ${SHIELD_META[shield.kind].name} Shield` : ''}), click to inspect`
            : isLegal
            ? `Place tile on ${catName} hex [${hex.dieValue}]${
                workersNeeded > 0 ? ` (-${workersNeeded} ${workersNeeded === 1 ? 'Worker' : 'Workers'})` : ''
              }`
            : `Empty ${catName} hex [${hex.dieValue}]`;

          // Touch: an empty space answers a tap with its rules, since no hover title can
          const explainsOnTap = isTouch && Boolean(onInspectHex) && !isLegal && !placed;

          return (
            <g
              key={hex.id}
              className={isLegal ? 'cob-hex is-legal' : 'cob-hex'}
              transform={`translate(${x.toFixed(1)}, ${y.toFixed(1)})`}
              style={{ cursor: isLegal || inspectable ? 'pointer' : 'default' }}
              role={isLegal || inspectable || explainsOnTap ? 'button' : undefined}
              aria-pressed={isPicked || undefined}
              tabIndex={isLegal || inspectable ? 0 : undefined}
              aria-label={hexLabel}
              onClick={() => {
                if (isLegal) onHexClick(hex.id);
                else if (placed) onInspectTile(placed);
                else if (explainsOnTap) onInspectHex?.(hex.category, hex.dieValue);
              }}
              onKeyDown={(e) => {
                if (!(isLegal || placed)) return;
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  if (isLegal) onHexClick(hex.id);
                  else if (placed) onInspectTile(placed);
                }
              }}
            >
              <title>{hexLabel}</title>
              {placed ? (
                <g transform="translate(-31.5, -31.5)">
                  <HexTileSvg tile={placed} size={63} />
                  {shield && (
                    <image href={SHIELD_IMAGE_URLS[shield.kind]} x="16" y="13" width="31" height="35" />
                  )}
                </g>
              ) : (
                <>
                  {/* Recessed bevelled terrain hex */}
                  <polygon
                    points={hexPoints(0, 0, HEX_RADIUS - 1.5)}
                    fill={pal.emptyFill}
                    stroke={isPicked ? '#ffffff' : isLegal ? '#fef08a' : pal.stroke}
                    strokeWidth={isPicked ? 7 : isLegal ? 3.8 : 2}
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
                  <g transform={isLegal ? `translate(0, ${badge.lift})` : 'translate(0, 0)'}>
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
                      <rect
                        x={badge.x}
                        y={badge.y}
                        width={badge.w}
                        height={badge.h}
                        rx={badge.rx}
                        fill={workersNeeded === 0 ? '#15803d' : '#7c2d12'}
                        stroke="#fef08a"
                        strokeWidth="1.1"
                      />
                      {workersNeeded === 0 ? (
                        <text
                          x="0"
                          y={badge.textY}
                          textAnchor="middle"
                          fill="#ffffff"
                          fontSize={badge.placeSize}
                          fontWeight="900"
                        >
                          PLACE
                        </text>
                      ) : (
                        <>
                          <image
                            href={WORKER_IMAGE_URL}
                            x={badge.imgX}
                            y={badge.imgY}
                            width={badge.imgW}
                            height={badge.imgH}
                            preserveAspectRatio="xMidYMid slice"
                          />
                          <text
                            x={badge.costX}
                            y={badge.textY}
                            textAnchor="middle"
                            fill="#fef3c7"
                            fontSize={badge.costSize}
                            fontWeight="900"
                          >
                            -{workersNeeded}
                          </text>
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
      </PhoneWrap>
    </div>
  );
};
