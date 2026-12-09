import React from 'react';
import {
  BLOCKING_URL,
  BOARD_URL,
  BONUS_BACK_URL,
  IDOL_BACK_URL,
  PLAYER_COLOR_HEX,
  bonusUrl,
  cardImageUrl,
  guardianUrl,
  idolUrl,
  researchTokenUrl,
  resourceUrl,
  siteTileUrl,
  templeTileUrl,
} from '../assets';
import {
  DISCOVER_COST,
  RESEARCH_ROWS,
  RESEARCH_SPACES,
  SITE_SLOTS,
  SITE_TILES,
  TEMPLE_POINTS,
  TEMPLE_STACKS,
} from '../data/board';
import { ARNAK_DELUXE_ASSETS } from '../arnakCutoutAssets';
import { TEMPLE_TILES } from '../boardLayout';
import { cardDef } from '../data/cards';
import { guardianDef, siteName } from '../engine/arnakEngine';
import type {
  ArnakState,
  PlayerColor,
  Res,
  ResBag,
  ResearchSpaceId,
  ResearchToken,
  SiteState,
  TravelIcon,
} from '../types';

export interface BoardTargets {
  spaces?: { site: number; space: number }[];
  discover?: number[];
  sites?: number[];
  guardians?: number[];
  rowSlots?: number[];
  research?: { token: ResearchToken; dest: ResearchSpaceId }[];
  temple?: number[];
  archaeologists?: { site: number; space: number }[];
}

export interface BoardHandlers {
  onSpace?: (site: number, space: number) => void;
  onDiscover?: (site: number) => void;
  onSite?: (site: number) => void;
  onGuardian?: (site: number) => void;
  onRowSlot?: (slot: number) => void;
  onResearch?: (dest: ResearchSpaceId, token: ResearchToken) => void;
  onTemple?: (stack: number) => void;
  onArch?: (site: number, space: number) => void;
  onInspectSite?: (site: number) => void;
  onInspectMarket?: (slot: number) => void;
  onInspectPiles?: () => void;
  onHover?: (img: string | null, caption?: string) => void;
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V'];
const RIVAL_COLOR = '#9aa3ad';
const TRAVEL_GLYPH: Record<TravelIcon, string> = {
  boot: '🥾',
  car: '🚙',
  ship: '⛴️',
  plane: '✈️',
};

/** Exact pixel crop rectangles in board.webp (2000 x 2815) for the 5 Level-0 camp sites. */
const L0_CROPS: { x: number; y: number; w: number; h: number }[] = [
  { x: 45, y: 2456, w: 217, h: 270 },
  { x: 303, y: 2408, w: 220, h: 274 },
  { x: 565, y: 2370, w: 218, h: 274 },
  { x: 827, y: 2406, w: 218, h: 276 },
  { x: 1087, y: 2460, w: 218, h: 268 },
];

export const Level0SiteArt: React.FC<{ index: number; artOnly?: boolean }> = ({
  index,
  artOnly = false,
}) => {
  const c = L0_CROPS[index] ?? L0_CROPS[0];
  const h = artOnly ? Math.round(c.h * 0.67) : c.h;
  return (
    <svg viewBox={`${c.x} ${c.y} ${c.w} ${h}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <image href={BOARD_URL} width="2000" height="2815" />
    </svg>
  );
};

const L0_REWARD_ICONS: { res?: Res[]; prefix?: string }[] = [
  { res: ['coin', 'coin'] },
  { res: ['compass', 'compass'] },
  { res: ['tablet', 'tablet'] },
  { res: ['arrowhead'] },
  { prefix: '🃏→', res: ['jewel'] },
];

/** Exact pixel crop box in board.webp (2000 x 2815) for the Bird Temple cliff + 6 outlines + 3 cost plaques. */
const TEMPLE_HEADER_CROP = { x: 1332, y: 865, w: 668, h: 395 };

export const BirdTempleArt: React.FC<{ fit?: 'meet' | 'slice' }> = ({ fit = 'slice' }) => (
  <svg
    viewBox={`${TEMPLE_HEADER_CROP.x} ${TEMPLE_HEADER_CROP.y} ${TEMPLE_HEADER_CROP.w} ${TEMPLE_HEADER_CROP.h}`}
    preserveAspectRatio={`xMidYMid ${fit}`}
    aria-hidden="true"
  >
    <image href={BOARD_URL} width="2000" height="2815" />
  </svg>
);

export const IslandVistaBg: React.FC = () => (
  <svg viewBox="0 960 1330 1400" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <image href={BOARD_URL} width="2000" height="2815" />
  </svg>
);

const HEX_TO_PLAYER_COLOR: Record<string, PlayerColor> = {
  [PLAYER_COLOR_HEX.red]: 'red',
  [PLAYER_COLOR_HEX.blue]: 'blue',
  [PLAYER_COLOR_HEX.yellow]: 'yellow',
  [PLAYER_COLOR_HEX.green]: 'green',
};

export const Meeple: React.FC<{ color: string; size?: number; title?: string; playerColor?: PlayerColor }> = ({
  color,
  size = 26,
  title,
  playerColor,
}) => {
  const matchedColor = playerColor ?? HEX_TO_PLAYER_COLOR[color];
  if (matchedColor) {
    return (
      <img
        src={ARNAK_DELUXE_ASSETS.archaeologists[matchedColor]}
        alt={title ?? `${matchedColor} archaeologist`}
        title={title}
        width={size}
        height={Math.round(size * 1.15)}
        style={{
          width: size,
          height: Math.round(size * 1.15),
          objectFit: 'contain',
          display: 'block',
          filter: 'drop-shadow(0 2px 4px rgba(0, 0, 0, 0.7))',
        }}
        draggable={false}
      />
    );
  }
  return (
    <svg width={size} height={size * 1.15} viewBox="0 0 40 46" aria-label={title}>
      {title && <title>{title}</title>}
      <path
        d="M20 3c-4.6 0-7.4 2.7-7.6 6.2H7.5c-1.4 0-1.9 1.7-.7 2.4l4.4 2.3c.6 3.3 3.8 5.6 8.8 5.6s8.2-2.3 8.8-5.6l4.4-2.3c1.2-.7.7-2.4-.7-2.4h-4.9C27.4 5.7 24.6 3 20 3zM12 22c-4 1.5-6.6 5.3-7.2 10.4L4 42c-.1 1.2.8 2 2 2h9.2l1.4-9.5h6.8l1.4 9.5H34c1.2 0 2.1-.8 2-2l-.8-9.6C34.6 27.3 32 23.5 28 22c-2.3 1.2-5 1.8-8 1.8s-5.7-.6-8-1.8z"
        fill={color}
        stroke="#191008"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
    </svg>
  );
};

const ResIcons: React.FC<{ bag: ResBag }> = ({ bag }) => {
  const entries = (Object.entries(bag) as [Res, number][]).filter(([, n]) => n > 0);
  if (entries.length === 0) return null;
  return (
    <span className="arnak-track-cost">
      {entries.flatMap(([k, n]) =>
        Array.from({ length: n }).map((_, i) => (
          <img key={`${k}-${i}`} src={resourceUrl(k)} alt={k} title={k} />
        ))
      )}
    </span>
  );
};

// ---------------------------------------------------------------- Floating Top-Center Market Row

export const ArnakMarketRow: React.FC<{
  state: ArnakState;
  targets: BoardTargets;
  handlers: BoardHandlers;
  setupClassName?: string;
  cardSetupClassName?: string;
  getCardSetupStyle?: (slotIdx: number) => React.CSSProperties | undefined;
}> = ({ state, targets, handlers, setupClassName, cardSetupClassName, getCardSetupStyle }) => {
  const b = state.board;
  const rowSlotSet = new Set(targets.rowSlots ?? []);
  const staffIndex = Math.min(Math.max(state.round, 1), 5);
  const hover = (img: string | null, caption?: string) => () => handlers.onHover?.(img, caption);

  const renderSlot = (slotIdx: number) => {
    const id = b.cardRow[slotIdx];
    if (!id) return <div key={`empty-${slotIdx}`} className="arnak-market-empty" />;
    const def = cardDef(id);
    const isBuyable = rowSlotSet.has(slotIdx);
    return (
      <div
        key={`mkt-${slotIdx}-${id}`}
        className={`arnak-market-card ab-fresh ${def.kind === 'artifact' ? 'artifact' : 'item'} ${isBuyable ? 'buyable' : ''}${cardSetupClassName ? ` ${cardSetupClassName}` : ''}`}
        style={getCardSetupStyle?.(slotIdx)}
        onMouseEnter={hover(
          cardImageUrl(id),
          `${def.name} (${def.cost} ${def.kind === 'artifact' ? 'Compasses' : 'Coins'}, ${def.points} VP) — ${def.text}`
        )}
        onMouseLeave={hover(null)}
        onClick={() => {
          if (state.pending?.type === 'buy' && isBuyable) {
            handlers.onRowSlot?.(slotIdx);
          } else {
            handlers.onInspectMarket?.(slotIdx);
          }
        }}
        title={`${def.name} — click to inspect${isBuyable ? ' or buy' : ''}`}
      >
        <img src={cardImageUrl(id)} alt={def.name} draggable={false} />
      </div>
    );
  };

  return (
    <div
      className={`arnak-market-row${setupClassName ? ` ${setupClassName}` : ''}`}
      aria-label="Card market and moon staff"
    >
      <button
        type="button"
        className="arnak-deck-pill"
        onClick={() => handlers.onInspectPiles?.()}
        title={`Artifact Deck: ${b.artifactDeck.length} left • Exiled: ${b.artifactExile.length}`}
      >
        <span style={{ fontSize: 15 }}>🏺</span>
        <span>{b.artifactDeck.length}</span>
      </button>

      {[0, 1, 2, 3, 4, 5].map((slotIdx) => (
        <React.Fragment key={`slot-wrap-${slotIdx}`}>
          {slotIdx === staffIndex && (
            <div
              className="arnak-moon-medallion"
              title={`Round ${ROMAN[staffIndex - 1]} of V — Artifacts to the left, Items to the right`}
            >
              <span>{ROMAN[staffIndex - 1]}</span>
              <span className="arnak-moon-sub">RND</span>
            </div>
          )}
          {renderSlot(slotIdx)}
        </React.Fragment>
      ))}

      <button
        type="button"
        className="arnak-deck-pill items"
        onClick={() => handlers.onInspectPiles?.()}
        title={`Item Deck: ${b.itemDeck.length} left • Fear Deck: ${b.fearDeck} left`}
      >
        <span style={{ fontSize: 15 }}>🧭</span>
        <span>{b.itemDeck.length}</span>
      </button>
    </div>
  );
};

// ---------------------------------------------------------------- Panoramic Floating Island Board

export const ArnakBoard: React.FC<{
  state: ArnakState;
  targets: BoardTargets;
  handlers: BoardHandlers;
  freshSite?: number | null;
  setupClassName?: string;
}> = ({ state, targets, handlers, freshSite, setupClassName }) => {
  const b = state.board;
  const discoverSet = new Set(targets.discover ?? []);
  const siteSet = new Set(targets.sites ?? []);
  const guardianSet = new Set(targets.guardians ?? []);
  const isSpaceTarget = (site: number, space: number) =>
    (targets.spaces ?? []).some((s) => s.site === site && s.space === space);
  const isArchTarget = (site: number, space: number) =>
    (targets.archaeologists ?? []).some((s) => s.site === site && s.space === space);
  const hover = (img: string | null, caption?: string) => () => handlers.onHover?.(img, caption);

  const renderSite = (site: SiteState) => {
    const slotDef = SITE_SLOTS[site.index];
    const discovered = site.level === 0 || site.tile !== null;
    const fresh = freshSite === site.index;
    const canDiscover = !discovered && discoverSet.has(site.index);
    const canPickSite = siteSet.has(site.index);
    const canOvercome = Boolean(site.guardian && guardianSet.has(site.index));

    // Undiscovered Level 1 / Level 2 exploration node
    if (!discovered) {
      const level = site.level as 1 | 2;
      const travelIcons = slotDef.spaces[0];
      return (
        <div
          key={`site-${site.index}`}
          className={`arnak-undisc-site ${canDiscover ? 'target' : ''}`}
          onClick={() => {
            if (canDiscover) handlers.onDiscover?.(site.index);
            else handlers.onInspectSite?.(site.index);
          }}
          onMouseEnter={
            site.idols[0]
              ? hover(
                  idolUrl(site.idols[0]),
                  `Undiscovered Level-${level} Site — ${DISCOVER_COST[level]} Compasses + ${travelIcons.map((i) => TRAVEL_GLYPH[i]).join(' ')}`
                )
              : undefined
          }
          onMouseLeave={hover(null)}
          title={`Level-${level} Site — ${DISCOVER_COST[level]} Compasses + travel to discover`}
        >
          <div className="arnak-undisc-pedestal">
            <div className="arnak-undisc-idols">
              {site.idols[0] && <img src={idolUrl(site.idols[0])} alt="Face-up idol" draggable={false} />}
              {site.idols.length > 1 && <img src={IDOL_BACK_URL} alt="Hidden idol" draggable={false} />}
            </div>
            <div className="arnak-undisc-cost">
              <span>{travelIcons.map((ic) => TRAVEL_GLYPH[ic]).join('')}</span>
              <img src={resourceUrl('compass')} alt="Compass" />
              <span>{DISCOVER_COST[level]}</span>
            </div>
          </div>
        </div>
      );
    }

    // Discovered Site (Level 0, 1, or 2)
    const tileDef = site.tile ? SITE_TILES.find((t) => t.id === site.tile) ?? null : null;
    const gDef = site.guardian ? guardianDef(site.guardian) : null;
    const hasTargetSpace = slotDef.spaces.some((_, si) => isSpaceTarget(site.index, si));

    const handleCardClick = () => {
      if (canPickSite) {
        handlers.onSite?.(site.index);
        return;
      }
      if (canOvercome) {
        handlers.onGuardian?.(site.index);
        return;
      }
      const openTargetIdx = slotDef.spaces.findIndex((_, si) => isSpaceTarget(site.index, si));
      if (openTargetIdx >= 0) {
        handlers.onSpace?.(site.index, openTargetIdx);
        return;
      }
      handlers.onInspectSite?.(site.index);
    };

    return (
      <div
        key={`site-${site.index}`}
        className={`arnak-site-card level-${site.level} ${fresh ? 'ab-fresh' : ''} ${
          canPickSite || hasTargetSpace ? 'target' : ''
        }`}
        onClick={handleCardClick}
        onMouseEnter={
          site.tile
            ? hover(siteTileUrl(site.tile), `${siteName(site)} — ${tileDef?.text ?? ''}`)
            : undefined
        }
        onMouseLeave={hover(null)}
        title={siteName(site)}
      >
        <div className="arnak-site-art">
          {site.level === 0 ? (
            <>
              <div className="arnak-l0-art-top">
                <Level0SiteArt index={site.index} artOnly />
              </div>
              <div className="arnak-l0-reward-bar">
                {L0_REWARD_ICONS[site.index]?.prefix && (
                  <span>{L0_REWARD_ICONS[site.index].prefix}</span>
                )}
                {(L0_REWARD_ICONS[site.index]?.res ?? []).map((r, ri) => (
                  <img key={ri} src={resourceUrl(r)} alt={r} />
                ))}
              </div>
            </>
          ) : (
            site.tile && <img src={siteTileUrl(site.tile)} alt={siteName(site)} draggable={false} />
          )}
        </div>

        {/* Guardian Banner */}
        {site.guardian && gDef && (
          <div
            className={`arnak-site-guardian ${fresh ? 'ab-fresh' : ''} ${canOvercome ? 'target' : ''}`}
            onMouseEnter={(e) => {
              e.stopPropagation();
              handlers.onHover?.(
                guardianUrl(site.guardian!),
                `${gDef.name} (5 VP) — Boon: ${gDef.boonText}`
              );
            }}
            onMouseLeave={hover(null)}
            onClick={(e) => {
              e.stopPropagation();
              if (canOvercome) handlers.onGuardian?.(site.index);
              else if (canPickSite) handlers.onSite?.(site.index);
              else handlers.onInspectSite?.(site.index);
            }}
            title={`Guardian: ${gDef.name}`}
          >
            <img src={guardianUrl(site.guardian)} alt={gDef.name} draggable={false} />
          </div>
        )}

        {/* Archaeologist Space Medallions */}
        <div className={`arnak-site-spaces ${slotDef.spaces.length === 1 ? 'single' : ''}`}>
          {slotDef.spaces.map((icons, si) => {
            const occ = site.spaces[si];
            const blocked = site.blocked[si];
            const spaceTarget = isSpaceTarget(site.index, si);
            const archTarget = isArchTarget(site.index, si);
            return (
              <div
                key={`sp-${site.index}-${si}`}
                className={`arnak-space-node ${icons.length > 1 ? 'double' : ''} ${
                  spaceTarget ? 'target' : ''
                }`}
                onClick={(e) => {
                  e.stopPropagation();
                  if (archTarget) handlers.onArch?.(site.index, si);
                  else if (spaceTarget) handlers.onSpace?.(site.index, si);
                  else handlers.onInspectSite?.(site.index);
                }}
                title={
                  blocked
                    ? 'Space blocked for this player count'
                    : occ
                    ? occ.player < 0
                      ? 'Rival archaeologist'
                      : `${state.players[occ.player].name}'s archaeologist`
                    : `Travel cost: ${icons.join(' + ')}`
                }
              >
                {blocked ? (
                  <img
                    src={BLOCKING_URL}
                    alt="Blocked"
                    style={{ width: 20, height: 20, borderRadius: '50%' }}
                  />
                ) : (
                  <span>{icons.map((ic) => TRAVEL_GLYPH[ic]).join('')}</span>
                )}

                {occ && (
                  <div
                    className={`arnak-space-meeple ${archTarget ? 'clickable' : ''}`}
                    onClick={
                      archTarget
                        ? (e) => {
                            e.stopPropagation();
                            handlers.onArch?.(site.index, si);
                          }
                        : undefined
                    }
                  >
                    <Meeple
                      color={
                        occ.player < 0
                          ? RIVAL_COLOR
                          : PLAYER_COLOR_HEX[state.players[occ.player].color]
                      }
                      size={28}
                      title={
                        occ.player < 0
                          ? 'Rival archaeologist'
                          : `${state.players[occ.player].name}'s archaeologist`
                      }
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const tier2 = b.sites.slice(13, 17);
  const tier1Upper = b.sites.slice(9, 13);
  const tier1Lower = b.sites.slice(5, 9);
  const tier0 = b.sites.slice(0, 5);

  return (
    <div
      className={`arnak-board${setupClassName ? ` ${setupClassName}` : ''}`}
      aria-label="Arnak island expedition sites"
    >
      <div className="arnak-site-tier tier-2">{tier2.map(renderSite)}</div>
      <div className="arnak-site-tier tier-1u">{tier1Upper.map(renderSite)}</div>
      <div className="arnak-site-tier tier-1l">{tier1Lower.map(renderSite)}</div>
      <div className="arnak-site-tier tier-0">{tier0.map(renderSite)}</div>
    </div>
  );
};

// ---------------------------------------------------------------- Right Column Vertical Research Track

const TRACK_LAYOUT: { row: number; spaces: ResearchSpaceId[] }[] = [
  { row: 7, spaces: ['r7L', 'r7R'] },
  { row: 6, spaces: ['r6L', 'r6R'] },
  { row: 5, spaces: ['r5'] },
  { row: 4, spaces: ['r4L', 'r4M', 'r4R'] },
  { row: 3, spaces: ['r3'] },
  { row: 2, spaces: ['r2L', 'r2R'] },
  { row: 1, spaces: ['r1L', 'r1R'] },
];

export const ArnakResearchTrack: React.FC<{
  state: ArnakState;
  targets: BoardTargets;
  handlers: BoardHandlers;
  setupClassName?: string;
}> = ({ state, targets, handlers, setupClassName }) => {
  const b = state.board;
  const researchTargets = targets.research ?? [];
  const templeSet = new Set(targets.temple ?? []);
  const hover = (img: string | null, caption?: string) => () => handlers.onHover?.(img, caption);

  // Collect research tokens per space
  const tokensAt = new Map<ResearchSpaceId, { url: string; title: string }[]>();
  const pushTok = (space: ResearchSpaceId, url: string, title: string) => {
    const arr = tokensAt.get(space) ?? [];
    arr.push({ url, title });
    tokensAt.set(space, arr);
  };
  state.players.forEach((p) => {
    pushTok(p.glass, researchTokenUrl(p.color, 'glass'), `${p.name}'s Magnifying Glass`);
    pushTok(p.book, researchTokenUrl(p.color, 'book'), `${p.name}'s Notebook`);
  });
  if (state.rival) {
    pushTok(state.rival.glass, '', 'Rival Magnifying Glass');
  }

  const templeArrivals: { order: number; url: string; title: string }[] = [];
  state.players.forEach((p) => {
    if (p.templeOrder !== null) {
      templeArrivals.push({
        order: p.templeOrder,
        url: researchTokenUrl(p.color, 'glass'),
        title: p.name,
      });
    }
  });
  if (state.rival?.templeOrder != null) {
    templeArrivals.push({ order: state.rival.templeOrder, url: '', title: 'Rival' });
  }

  const templeTarget = researchTargets.find((t) => t.dest === 'temple');

  return (
    <div
      className={`arnak-research-panel${setupClassName ? ` ${setupClassName}` : ''}`}
      aria-label="Bird Temple Research Track"
    >
      {/* Temple Header Artwork + Pixel-Aligned 11 / 6 / 2 Temple Tiles */}
      <div className="arnak-temple-header">
        <BirdTempleArt fit="meet" />
        <div className="arnak-temple-tiles-overlay">
          {TEMPLE_TILES.map((box, idx) => {
            const left = (((box.x / 100) * 2000 - TEMPLE_HEADER_CROP.x) / TEMPLE_HEADER_CROP.w) * 100;
            const top = (((box.y / 100) * 2815 - TEMPLE_HEADER_CROP.y) / TEMPLE_HEADER_CROP.h) * 100;
            const width = (((box.w / 100) * 2000) / TEMPLE_HEADER_CROP.w) * 100;
            const height = (((box.h / 100) * 2815) / TEMPLE_HEADER_CROP.h) * 100;
            return (
              <TempleTileButton
                key={idx}
                idx={idx}
                left={b.templeStacks[idx]}
                isTarget={templeSet.has(idx)}
                style={{ left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%` }}
                onClick={() => templeSet.has(idx) && handlers.onTemple?.(idx)}
                onHover={hover}
              />
            );
          })}
        </div>
      </div>

      {/* Research Rows: Temple Arrival (row 8) -> Rows 7..1 -> Start */}
      <div className="arnak-track-rows">
        {/* Lost Temple Arrival Row */}
        <div className="arnak-track-row">
          <div
            className={`arnak-track-cell temple-row ${templeTarget ? 'target' : ''}`}
            onClick={() => templeTarget && handlers.onResearch?.('temple', templeTarget.token)}
            title="Lost Temple — First 4 researchers score 23 / 21 / 20 / 19 VP"
          >
            {TEMPLE_POINTS.map((pts, slotIdx) => {
              const arrived = templeArrivals.find((a) => a.order === slotIdx);
              return (
                <div
                  key={pts}
                  style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1 }}
                >
                  {arrived ? (
                    arrived.url ? (
                      <img
                        className="arnak-track-tok"
                        src={arrived.url}
                        alt={arrived.title}
                        title={`${arrived.title} (${pts} VP)`}
                      />
                    ) : (
                      <span className="arnak-track-rival-tok" title={`Rival (${pts} VP)`} />
                    )
                  ) : (
                    <span className="arnak-temple-slot-vp">{pts}</span>
                  )}
                </div>
              );
            })}
            <ResIcons bag={RESEARCH_SPACES.temple.cost} />
          </div>
          <div className="arnak-track-margin" title={`Lost Temple Bonus Tiles remaining: ${b.lostTempleBonus.length}`}>
            {b.lostTempleBonus.length > 0 ? (
              <>
                <img
                  src={BONUS_BACK_URL}
                  alt="Temple bonus"
                  style={{ width: 18, height: 18, borderRadius: 3 }}
                />
                <span>×{b.lostTempleBonus.length}</span>
              </>
            ) : (
              <span style={{ opacity: 0.45 }}>—</span>
            )}
          </div>
        </div>

        {/* Rows 7 down to 1 */}
        {TRACK_LAYOUT.map(({ row, spaces }) => {
          const rowDef = RESEARCH_ROWS[row];
          return (
            <div key={row} className="arnak-track-row">
              <div className="arnak-track-cells">
                {spaces.map((spaceId) => {
                  const def = RESEARCH_SPACES[spaceId];
                  const bonus = b.researchBonus[spaceId];
                  const toks = tokensAt.get(spaceId) ?? [];
                  const matchingTargets = researchTargets.filter((t) => t.dest === spaceId);
                  const isTarget = matchingTargets.length > 0;
                  return (
                    <div
                      key={spaceId}
                      className={`arnak-track-cell ${isTarget ? 'target' : ''}`}
                      onClick={() => {
                        if (!isTarget) return;
                        handlers.onResearch?.(spaceId, matchingTargets[0].token);
                      }}
                      title={
                        isTarget
                          ? `Advance ${matchingTargets.map((t) => t.token).join(' / ')} to ${spaceId}`
                          : `Research Row ${row}`
                      }
                    >
                      {isTarget && (
                        <div className="arnak-research-pick-badge">
                          {matchingTargets.map((t) => (
                            <span
                              key={t.token}
                              onClick={(e) => {
                                e.stopPropagation();
                                handlers.onResearch?.(spaceId, t.token);
                              }}
                              style={{ cursor: 'pointer', marginLeft: 1 }}
                            >
                              {t.token === 'glass' ? '🔍' : '📓'}
                            </span>
                          ))}
                        </div>
                      )}
                      <div className="arnak-track-mid">
                        {bonus && (
                          <img
                            className="arnak-track-bonus"
                            src={bonusUrl(bonus)}
                            alt={bonus}
                            onMouseEnter={hover(bonusUrl(bonus), 'Research bonus — first token claims it')}
                            onMouseLeave={hover(null)}
                          />
                        )}
                        <div className="arnak-track-tokens">
                          {toks.map((tok, ti) =>
                            tok.url ? (
                              <img
                                key={ti}
                                className="arnak-track-tok"
                                src={tok.url}
                                alt={tok.title}
                                title={tok.title}
                              />
                            ) : (
                              <span key={ti} className="arnak-track-rival-tok" title={tok.title} />
                            )
                          )}
                        </div>
                      </div>
                      <ResIcons bag={def.cost} />
                    </div>
                  );
                })}
              </div>

              {/* Right Margin: Row Glass & Notebook Rewards + VP */}
              <div
                className="arnak-track-margin"
                title={`Row ${row}: Glass — ${rowDef.glassText} (${rowDef.glassPoints} VP) | Notebook — ${rowDef.bookText} (${rowDef.bookPoints} VP)`}
              >
                <div className="arnak-margin-line">
                  <svg width="11" height="11" viewBox="0 0 16 16" aria-hidden="true">
                    <circle cx="6.5" cy="6.5" r="4.5" fill="none" stroke="#f0d394" strokeWidth="2" />
                    <line x1="10" y1="10" x2="14.5" y2="14.5" stroke="#f0d394" strokeWidth="2.2" strokeLinecap="round" />
                  </svg>
                  <span className="arnak-vp-dot">{rowDef.glassPoints}</span>
                </div>
                <div className="arnak-margin-line">
                  <svg width="11" height="11" viewBox="0 0 16 16" aria-hidden="true">
                    <rect x="3" y="2" width="10" height="12" rx="1.5" fill="none" stroke="#d8b679" strokeWidth="1.8" />
                    <line x1="5.5" y1="6" x2="10.5" y2="6" stroke="#d8b679" strokeWidth="1.4" />
                    <line x1="5.5" y1="9.5" x2="10.5" y2="9.5" stroke="#d8b679" strokeWidth="1.4" />
                  </svg>
                  <span className="arnak-vp-dot">{rowDef.bookPoints}</span>
                </div>
              </div>
            </div>
          );
        })}

        {/* Start Row */}
        <div className="arnak-track-row">
          <div className="arnak-track-cell start-row">
            <span style={{ fontSize: 9, fontWeight: 800, letterSpacing: '0.08em', opacity: 0.7 }}>
              START
            </span>
            {(tokensAt.get('start') ?? []).map((tok, ti) =>
              tok.url ? (
                <img
                  key={ti}
                  className="arnak-track-tok"
                  src={tok.url}
                  alt={tok.title}
                  title={tok.title}
                />
              ) : (
                <span key={ti} className="arnak-track-rival-tok" title={tok.title} />
              )
            )}
          </div>
          <div className="arnak-track-margin">
            <span style={{ opacity: 0.6 }}>VP</span>
          </div>
        </div>
      </div>
    </div>
  );
};

const TempleTileButton: React.FC<{
  idx: number;
  left: number;
  isTarget: boolean;
  style?: React.CSSProperties;
  onClick: () => void;
  onHover: (img: string | null, caption?: string) => () => void;
}> = ({ idx, left, isTarget, style, onClick, onHover }) => {
  const pts = TEMPLE_STACKS[idx].points;
  return (
    <button
      type="button"
      className={`arnak-temple-tile-btn ${isTarget ? 'target' : ''} ${left <= 0 ? 'empty' : ''}`}
      style={style}
      onClick={onClick}
      onMouseEnter={onHover(templeTileUrl(pts), `${pts}-VP Temple Tile (${left} left)`)}
      onMouseLeave={onHover(null)}
      title={`${pts}-point Temple Tile (${left} remaining)`}
    >
      {left > 0 && <img src={templeTileUrl(pts)} alt={`${pts} VP`} draggable={false} />}
      <span className="arnak-temple-tile-count">{left}</span>
    </button>
  );
};
