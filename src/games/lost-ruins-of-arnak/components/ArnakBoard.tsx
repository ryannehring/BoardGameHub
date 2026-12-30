import React, { useRef } from 'react';
import { useGlide } from '../../../hub/useGlide';
import {
  BLOCKING_URL,
  BOARD_URL,
  BONUS_BACK_URL,
  FEAR_TILE_URL,
  IDOL_BACK_URL,
  PLAYER_COLOR_HEX,
  assistantUrl,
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
  SITE_TILES,
  TEMPLE_POINTS,
  TEMPLE_STACKS,
  boardSide,
  researchSpace,
} from '../data/board';
import { ARNAK_DELUXE_ASSETS } from '../arnakCutoutAssets';
import { BOARD_LAYOUTS, type BoardLayout, type Box, type ResearchSpaceLayout } from '../boardLayout';
import { cardDef } from '../data/cards';
import { assistantDef, guardianDef, siteName } from '../engine/arnakEngine';
import type { BoardTargets } from '../engine/targets';
import type {
  ArnakState,
  BoardSide,
  Effect,
  PlayerColor,
  Res,
  ResBag,
  ResearchSpaceId,
  SiteState,
  TravelIcon,
} from '../types';

/** What a tap on the table opens. Nothing happens at once: the windows say what a move costs and brings. */
export interface BoardHandlers {
  onSite?: (site: number) => void;
  onResearch?: (dest: ResearchSpaceId) => void;
  onTemple?: (stack: number) => void;
  onCard?: (slot: number) => void;
  onPiles?: () => void;
  /** With a mouse: a larger picture of what is under it. */
  onHover?: (img: string | null, caption?: string) => void;
}

interface BoardPartProps {
  state: ArnakState;
  targets: BoardTargets;
  handlers: BoardHandlers;
  setupClassName?: string;
  /** Something covers the table: pieces wait with moving until it can be seen. */
  hold?: boolean;
}

/** What can be tapped is a button. On the TV, where nothing can, it is a plain picture. */
const Tap: React.FC<React.ComponentPropsWithoutRef<'button'> & { label: string }> = ({ label, onClick, children, ...rest }) =>
  onClick ? (
    <button type="button" aria-label={label} onClick={onClick} {...rest}>
      {children}
    </button>
  ) : (
    <div {...(rest as React.ComponentPropsWithoutRef<'div'>)}>{children}</div>
  );

const boardKey = (state: ArnakState) => `${state.seed}-${state.boardSide}`;

const RIVAL_COLOR = '#9aa3ad';
export const TRAVEL_GLYPH: Record<TravelIcon, string> = {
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

/** The five sites of the bottom row. */
const L0_REWARD: string[][] = [
  [resourceUrl('coin'), resourceUrl('coin')],
  [resourceUrl('compass'), resourceUrl('compass')],
  [resourceUrl('tablet'), resourceUrl('tablet')],
  [resourceUrl('arrowhead')],
  ['🃏', '→', resourceUrl('jewel')],
];

/** The rewards printed on a site tile are too small to read, so they are drawn again in a strip. */
const tileRewardIcons = (effects: Effect[]): string[] =>
  effects.flatMap((e) => {
    if (e.k === 'fear') return [FEAR_TILE_URL];
    if (e.k === 'draw') return ['🃏'];
    if (e.k === 'choose') return e.options.flatMap((o, i) => (i ? ['/', ...tileRewardIcons(o)] : tileRewardIcons(o)));
    if (e.k === 'gainCard') return ['🧰'];
    if (e.k === 'gain') {
      return (Object.entries(e.r) as [Res, number][]).flatMap(([k, n]) =>
        Array.from({ length: n }, () => resourceUrl(k))
      );
    }
    return [];
  });

/** The temple picture printed at the top of the research track. */
export const TempleArt: React.FC<{ side: BoardSide; fit?: 'meet' | 'slice' }> = ({ side, fit = 'slice' }) => {
  const { image, templeCrop: c } = BOARD_LAYOUTS[side];
  return (
    <svg viewBox={`${c.x} ${c.y} ${c.w} ${c.h}`} preserveAspectRatio={`xMidYMid ${fit}`} aria-hidden="true">
      <image href={image} width="2000" height="2815" />
    </svg>
  );
};

/** Percent box of something printed inside `paper`, for pieces snapped onto the art. */
const inPaper = (box: Box, paper: Box): React.CSSProperties => ({
  left: `${((box.x - paper.x) / paper.w) * 100}%`,
  top: `${((box.y - paper.y) / paper.h) * 100}%`,
  width: `${(box.w / paper.w) * 100}%`,
  height: `${(box.h / paper.h) * 100}%`,
});

/** One research space drawn from the printed board, with its tiles and tokens in their printed places. */
const PrintedSpace: React.FC<{
  state: ArnakState;
  layout: BoardLayout;
  spot: ResearchSpaceLayout;
  bonus: React.ReactNode;
  tokens: React.ReactNode;
  onHover: (img: string | null, caption?: string) => () => void;
}> = ({ state, layout, spot, bonus, tokens, onHover }) => {
  const paper = spot.paper!;
  const survivors = state.board.rescueStack ?? [];
  const top = spot.rescue && survivors[0] ? assistantDef(survivors[0]) : null;
  return (
    <div className="arnak-track-paper">
      <svg
        viewBox={`${paper.x * 20} ${paper.y * 28.15} ${paper.w * 20} ${paper.h * 28.15}`}
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <image href={layout.image} width="2000" height="2815" preserveAspectRatio="none" />
      </svg>
      {spot.bonus && bonus && (
        <div className="arnak-track-snap" style={inPaper(spot.bonus, paper)}>
          {bonus}
        </div>
      )}
      {spot.bonusRow?.map((box, i) => {
        const b = state.board.rowBonus?.[i];
        return (
          b && (
            <div key={i} className="arnak-track-snap" style={inPaper(box, paper)}>
              <img
                className="arnak-track-bonus"
                src={bonusUrl(b)}
                alt={`Bonus tile: ${b}`}
                onMouseEnter={onHover(bonusUrl(b), 'Whoever comes here picks one of these bonus tiles.')}
                onMouseLeave={onHover(null)}
              />
            </div>
          )
        );
      })}
      {spot.rescue && top && (
        <div className="arnak-track-snap is-rescue" style={inPaper(spot.rescue, paper)}>
          <img
            src={assistantUrl(top.id, false)}
            alt={`Assistants to rescue: ${survivors.length}`}
            onMouseEnter={onHover(assistantUrl(top.id, false), `${survivors.length} assistants wait here for a magnifying glass to rescue them.`)}
            onMouseLeave={onHover(null)}
          />
          <span className="arnak-asst-count">{survivors.length}</span>
        </div>
      )}
      <div
        className="arnak-track-tokens is-snapped"
        style={{
          left: `${((spot.token.x - paper.x) / paper.w) * 100}%`,
          top: `${((spot.token.y - paper.y) / paper.h) * 100}%`,
        }}
      >
        {tokens}
      </div>
    </div>
  );
};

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

const ResIcons: React.FC<{ bag: ResBag; idol?: boolean }> = ({ bag, idol }) => {
  const entries = (Object.entries(bag) as [Res, number][]).filter(([, n]) => n > 0);
  if (entries.length === 0 && !idol) return null;
  return (
    <span className="arnak-track-cost">
      {idol && <img src={IDOL_BACK_URL} alt="1 idol" title="1 idol from your supply crates" />}
      {entries.flatMap(([k, n]) =>
        Array.from({ length: n }).map((_, i) => (
          <img key={`${k}-${i}`} src={resourceUrl(k)} alt={k} title={k} />
        ))
      )}
    </span>
  );
};

// ---------------------------------------------------------------- Card row

export const ArnakMarketRow: React.FC<BoardPartProps & {
  /** The row as it was when the running turn began. */
  rowBefore: (string | null)[];
  /** The seat that is called "You" on this screen, if any. */
  you?: number | null;
  cardSetupClassName?: string;
  getCardSetupStyle?: (slotIdx: number) => React.CSSProperties | undefined;
  /** Phones: the price under each card, because the one on it is too small to read. */
  priceLabel?: (id: string) => React.ReactNode;
}> = ({ state, rowBefore, you, targets, handlers, setupClassName = '', cardSetupClassName = '', getCardSetupStyle, priceLabel, hold }) => {
  const b = state.board;
  const ref = useRef<HTMLDivElement>(null);
  useGlide(ref, boardKey(state), { hold });
  const staffIndex = Math.min(Math.max(state.round, 1), 5);

  const renderSlot = (slot: number) => {
    const id = b.cardRow[slot];
    if (!id) {
      // What was taken in this turn stays in sight until the row fills up again.
      const taken = rowBefore[slot];
      const by = state.players[state.turn.player];
      return (
        <div key={`empty-${slot}`} className="arnak-market-empty">
          {taken && (
            <>
              <img src={cardImageUrl(taken)} alt={`${cardDef(taken).name}, taken by`} draggable={false} />
              <b style={{ borderColor: PLAYER_COLOR_HEX[by.color] }}>{you === state.turn.player ? 'You' : by.name}</b>
            </>
          )}
        </div>
      );
    }
    const def = cardDef(id);
    return (
      <Tap
        key={id}
        label={def.name}
        className={`arnak-market-card ${def.kind} ${targets.rowSlots?.includes(slot) ? 'buyable' : ''} ${cardSetupClassName}`}
        style={getCardSetupStyle?.(slot)}
        data-glide={`row-${id}`}
        data-glide-from={`deck-${def.kind}`}
        data-slot={slot}
        onMouseEnter={() => handlers.onHover?.(cardImageUrl(id), def.text)}
        onMouseLeave={() => handlers.onHover?.(null)}
        onClick={handlers.onCard && (() => handlers.onCard?.(slot))}
      >
        <img src={cardImageUrl(id)} alt={def.name} draggable={false} />
        {priceLabel?.(id)}
      </Tap>
    );
  };

  return (
    <div ref={ref} className={`arnak-market-row ${setupClassName}`} aria-label="Card row">
      <Tap label={`Artifacts: ${b.artifactDeck.length} cards left`} className="arnak-deck-pill" data-glide-spot="deck-artifact" onClick={handlers.onPiles}>
        <span aria-hidden="true">🏺</span>
        <span>{b.artifactDeck.length}</span>
      </Tap>
      {[0, 1, 2, 3, 4, 5].flatMap((slot) => [
        ...(slot === staffIndex
          ? [
              <div key="staff" className="arnak-moon-medallion" aria-label={`Round ${staffIndex} of 5`}>
                <span>{staffIndex}<small>/5</small></span>
                <span className="arnak-moon-sub">Round</span>
              </div>,
            ]
          : []),
        renderSlot(slot),
      ])}
      <Tap label={`Items: ${b.itemDeck.length} cards left`} className="arnak-deck-pill items" data-glide-spot="deck-item" onClick={handlers.onPiles}>
        <span aria-hidden="true">🧭</span>
        <span>{b.itemDeck.length}</span>
      </Tap>
    </div>
  );
};

// ---------------------------------------------------------------- The island

/** What overcoming a guardian costs, in small pictures. */
const guardianPriceIcons = (id: string): string[] => {
  const g = guardianDef(id);
  return [
    ...(Object.entries(g.cost) as [Res, number][]).flatMap(([k, n]) => Array.from({ length: n }, () => resourceUrl(k))),
    ...g.travel.map((t) => TRAVEL_GLYPH[t]),
    ...(g.useUp ? ['🃏'] : []),
  ];
};

/** Some pictures are files, others are signs. */
const Icons: React.FC<{ of: string[] }> = ({ of }) => (
  <>{of.map((ic, i) => (ic.length > 3 ? <img key={i} src={ic} alt="" /> : <span key={i}>{ic}</span>))}</>
);

export const ArnakBoard: React.FC<BoardPartProps & {
  /** Where the last thing happened. */
  latestSite?: number | null;
}> = ({ state, targets, handlers, latestSite, setupClassName = '', hold }) => {
  const b = state.board;
  const ref = useRef<HTMLDivElement>(null);
  useGlide(ref, boardKey(state), { hold });
  const at = (list: { site: number; space: number }[] | undefined, site: number, space?: number) =>
    Boolean(list?.some((s) => s.site === site && (space === undefined || s.space === space)));

  const renderSite = (site: SiteState) => {
    const i = site.index;
    const ways = boardSide(state).sites[i].spaces;
    const g = site.guardian ? guardianDef(site.guardian) : null;
    const tile = site.tile ? SITE_TILES.find((t) => t.id === site.tile) : null;
    const tap = {
      'data-site': i,
      onClick: handlers.onSite && (() => handlers.onSite?.(i)),
      onMouseLeave: () => handlers.onHover?.(null),
    };
    const latest = latestSite === i ? 'is-latest' : '';

    if (site.level > 0 && !site.tile) {
      const compasses = DISCOVER_COST[site.level as 1 | 2];
      return (
        <Tap key={i} {...tap} label={`Undiscovered site, level ${site.level}`} className={`arnak-undisc-site ${targets.discover?.includes(i) ? 'target' : ''}`}>
          <div className="arnak-undisc-pedestal">
            <div className="arnak-undisc-idols">
              {site.idols.map((idol, k) => (
                <img key={k} src={k ? IDOL_BACK_URL : idolUrl(idol)} alt={k ? 'Hidden idol' : 'Idol'} draggable={false} />
              ))}
            </div>
            <div className="arnak-undisc-cost">
              <span>{ways[0].map((ic) => TRAVEL_GLYPH[ic]).join('')}</span>
              <img src={resourceUrl('compass')} alt="Compasses" />
              <span>{compasses}</span>
            </div>
          </div>
        </Tap>
      );
    }

    const glows = targets.sites?.includes(i) || targets.guardians?.includes(i) || at(targets.spaces, i) || at(targets.archaeologists, i);
    return (
      <Tap
        key={i}
        {...tap}
        label={`${siteName(site)}${g ? `, guarded by the ${g.name}` : ''}`}
        className={`arnak-site-card level-${site.level} ${glows ? 'target' : ''} ${latest}`}
        onMouseEnter={() => {
          if (g) handlers.onHover?.(guardianUrl(g.id), `${g.name}. Bonus to use once: ${g.boonText}`);
          else if (tile) handlers.onHover?.(siteTileUrl(tile.id), tile.text);
        }}
      >
        <div className="arnak-site-art" data-glide={tile ? `tile-${tile.id}` : undefined}>
          {tile ? (
            <img src={siteTileUrl(tile.id)} alt="" draggable={false} />
          ) : (
            <div className="arnak-l0-art-top">
              <Level0SiteArt index={i} artOnly />
            </div>
          )}
          <div className={`arnak-l0-reward-bar ${tile ? 'is-tile' : ''}`}>
            <Icons of={tile ? tileRewardIcons(tile.effect) : L0_REWARD[i]} />
          </div>
        </div>

        {g && (
          <div className={`arnak-site-guardian ${targets.guardians?.includes(i) ? 'target' : ''}`} data-glide={`guardian-${g.id}`}>
            <img src={guardianUrl(g.id)} alt={g.name} draggable={false} />
            <div className="arnak-guardian-price">
              <Icons of={guardianPriceIcons(g.id)} />
            </div>
          </div>
        )}

        <div className={`arnak-site-spaces ${ways.length === 1 ? 'single' : ''}`}>
          {ways.map((icons, si) => {
            const occ = site.spaces[si];
            const owner = occ && occ.player >= 0 ? state.players[occ.player] : null;
            return (
              <div key={si} className={`arnak-space-node ${icons.length > 1 ? 'double' : ''} ${at(targets.spaces, i, si) ? 'target' : ''}`}>
                {site.blocked[si] ? (
                  <img className="arnak-space-blocked" src={BLOCKING_URL} alt="Closed with this number of players" />
                ) : (
                  <span>{icons.map((ic) => TRAVEL_GLYPH[ic]).join('')}</span>
                )}
                {occ && (
                  <div
                    className={`arnak-space-meeple ${at(targets.archaeologists, i, si) ? 'clickable' : ''}`}
                    data-glide={`arch-${occ.player}-${occ.n ?? `${i}-${si}`}`}
                    data-glide-from={`camp-${occ.player}`}
                  >
                    <Meeple color={owner ? PLAYER_COLOR_HEX[owner.color] : RIVAL_COLOR} size={28} title={owner ? `${owner.name}’s archaeologist` : 'The rival’s archaeologist'} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Tap>
    );
  };

  return (
    <div ref={ref} className={`arnak-board ${setupClassName}`} aria-label="The island">
      <div className="arnak-site-tier tier-2">{b.sites.slice(13, 17).map(renderSite)}</div>
      <div className="arnak-site-tier tier-1u">{b.sites.slice(9, 13).map(renderSite)}</div>
      <div className="arnak-site-tier tier-1l">{b.sites.slice(5, 9).map(renderSite)}</div>
      <div className="arnak-site-tier tier-0">{b.sites.slice(0, 5).map(renderSite)}</div>
    </div>
  );
};

// ---------------------------------------------------------------- Research track

/** A magnifying glass or notebook, wherever it stands. The rival has no picture of its own. */
const TrackMarker: React.FC<{ id: string; url: string | null; title: string }> = ({ id, url, title }) =>
  url ? (
    <img className="arnak-track-tok" src={url} alt={title} data-glide={id} draggable={false} />
  ) : (
    <span className="arnak-track-rival-tok" role="img" aria-label={title} data-glide={id} />
  );

export const ArnakResearchTrack: React.FC<BoardPartProps> = ({ state, targets, handlers, setupClassName = '', hold }) => {
  const b = state.board;
  const side = boardSide(state);
  const layout = BOARD_LAYOUTS[side.side];
  const crop = layout.templeCrop;
  const ref = useRef<HTMLDivElement>(null);
  useGlide(ref, boardKey(state), { hold });
  const hover = (img: string | null, caption?: string) => () => handlers.onHover?.(img, caption);

  const markers = [
    ...state.players.flatMap((p, i) =>
      (['glass', 'book'] as const).map((token) => ({
        at: p[token],
        order: token === 'glass' ? p.templeOrder : null,
        id: `${token}-${i}`,
        url: researchTokenUrl(p.color, token),
        title: `${p.name}’s ${token === 'glass' ? 'magnifying glass' : 'notebook'}`,
      }))
    ),
    ...(state.rival ? [{ at: state.rival.glass, order: state.rival.templeOrder, id: 'glass--1', url: null, title: 'The rival’s magnifying glass' }] : []),
  ];
  const markersAt = (space: ResearchSpaceId) =>
    markers.filter((m) => m.at === space).map((m) => <TrackMarker key={m.id} id={m.id} url={m.url} title={m.title} />);

  /** Which of the player's markers could step here now. */
  const steps = (space: ResearchSpaceId) => (targets.research ?? []).filter((t) => t.dest === space).map((t) => t.token);
  const cell = (space: ResearchSpaceId, label: string) => ({
    label,
    'data-space': space,
    onClick: handlers.onResearch && (() => handlers.onResearch?.(space)),
  });

  return (
    <div ref={ref} className={`arnak-research-panel is-${side.side} ${setupClassName}`} aria-label="Research track">
      {/* The temple with its tiles, printed in the art */}
      <div className="arnak-temple-header">
        <TempleArt side={side.side} fit="meet" />
        <div className="arnak-temple-tiles-overlay">
          {layout.templeTiles.map((box, i) => {
            const left = b.templeStacks[i];
            const { points } = TEMPLE_STACKS[i];
            return (
              <Tap
                key={i}
                label={`Temple tile, ${points} points, ${left} left`}
                className={`arnak-temple-tile-btn ${targets.temple?.includes(i) ? 'target' : ''} ${left <= 0 ? 'empty' : ''}`}
                style={{
                  left: `${(((box.x / 100) * 2000 - crop.x) / crop.w) * 100}%`,
                  top: `${(((box.y / 100) * 2815 - crop.y) / crop.h) * 100}%`,
                  width: `${(((box.w / 100) * 2000) / crop.w) * 100}%`,
                  height: `${(((box.h / 100) * 2815) / crop.h) * 100}%`,
                }}
                onClick={handlers.onTemple && (() => handlers.onTemple?.(i))}
              >
                {left > 0 && <img src={templeTileUrl(points)} alt="" draggable={false} />}
                <span className="arnak-temple-tile-count">{left}</span>
              </Tap>
            );
          })}
        </div>
      </div>

      <div className="arnak-track-rows">
        <div className="arnak-track-row">
          <Tap {...cell('temple', 'The Lost Temple')} className={`arnak-track-cell temple-row ${steps('temple').length ? 'target' : ''}`}>
            {TEMPLE_POINTS.map((points, place) => {
              const arrived = markers.find((m) => m.order === place);
              return arrived ? (
                <TrackMarker key={place} id={arrived.id} url={arrived.url} title={`${arrived.title}, ${points} points`} />
              ) : (
                <span key={place} className="arnak-temple-slot-vp">{points}</span>
              );
            })}
            <ResIcons bag={researchSpace(side, 'temple').cost} />
          </Tap>
          <div className="arnak-track-margin" aria-label={`Bonus tiles in the Lost Temple: ${b.lostTempleBonus.length}`}>
            {b.lostTempleBonus.length > 0 ? (
              <>
                <img className="arnak-track-bonus" src={BONUS_BACK_URL} alt="" />
                <span>×{b.lostTempleBonus.length}</span>
              </>
            ) : (
              <span>—</span>
            )}
          </div>
        </div>

        {layout.trackRows.map(({ row, spaces }) => {
          const rowDef = side.rows[row];
          return (
            <div key={row} className="arnak-track-row">
              <div className="arnak-track-cells">
                {spaces.map((space) => {
                  const def = researchSpace(side, space);
                  const spot = layout.research[space];
                  const bonus = b.researchBonus[space];
                  const movers = steps(space);
                  const bonusTile = bonus && (
                    <img
                      className="arnak-track-bonus"
                      src={bonusUrl(bonus)}
                      alt={`Bonus tile: ${bonus}`}
                      onMouseEnter={hover(bonusUrl(bonus), 'The first one to come here gets this bonus tile.')}
                      onMouseLeave={hover(null)}
                    />
                  );
                  return (
                    <Tap
                      key={space}
                      {...cell(space, `Research, row ${row}`)}
                      className={`arnak-track-cell ${spot?.paper ? 'is-printed' : ''} ${movers.length ? 'target' : ''}`}
                      style={spot?.paper && { flexGrow: spot.paper.w }}
                    >
                      {movers.length > 0 && (
                        <div className="arnak-research-pick-badge">{movers.map((token) => (token === 'glass' ? '🔍' : '📓')).join('')}</div>
                      )}
                      {spot?.paper ? (
                        <PrintedSpace state={state} layout={layout} spot={spot} bonus={bonusTile} tokens={markersAt(space)} onHover={hover} />
                      ) : (
                        <div className="arnak-track-mid">
                          {bonusTile}
                          <div className="arnak-track-tokens">{markersAt(space)}</div>
                        </div>
                      )}
                      <ResIcons bag={def.cost} idol={def.idol} />
                    </Tap>
                  );
                })}
              </div>

              {/* What each marker is worth in this row */}
              <div className="arnak-track-margin" aria-label={`Row ${row}: magnifying glass ${rowDef.glassPoints} points, notebook ${rowDef.bookPoints} points`}>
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

        <div className="arnak-track-row">
          <div className="arnak-track-cell start-row">
            <span>START</span>
            {markersAt('start')}
          </div>
          <div className="arnak-track-margin">
            <span>Points</span>
          </div>
        </div>
      </div>
    </div>
  );
};
