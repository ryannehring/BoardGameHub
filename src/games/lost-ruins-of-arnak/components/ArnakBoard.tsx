import React from 'react';
import {
  ARTIFACT_DECK,
  ARTIFACT_EXILE,
  CARD_ROW,
  FEAR_DECK,
  ITEM_DECK,
  ITEM_EXILE,
  LOST_TEMPLE_BONUS,
  RESEARCH,
  RESEARCH_START,
  SITES,
  STAFF,
  TEMPLE_SLOTS,
  TEMPLE_TILES,
  type Box,
  type Pt,
} from '../boardLayout';
import {
  BLOCKING_URL,
  BOARD_URL,
  BONUS_BACK_URL,
  CARD_BACK_URL,
  IDOL_BACK_URL,
  PLAYER_COLOR_HEX,
  STAFF_URL,
  bonusUrl,
  cardImageUrl,
  guardianUrl,
  idolUrl,
  researchTokenUrl,
  siteTileUrl,
  templeTileUrl,
} from '../assets';
import { TEMPLE_STACKS } from '../data/board';
import type { ArnakState, ResearchSpaceId, ResearchToken } from '../types';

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
  onHover?: (img: string | null, caption?: string) => void;
}

const boxStyle = (b: Box): React.CSSProperties => ({ left: `${b.x}%`, top: `${b.y}%`, width: `${b.w}%`, height: `${b.h}%` });
const ptStyle = (p: Pt, dx = 0, dy = 0): React.CSSProperties => ({ left: `${p.x + dx}%`, top: `${p.y + dy}%` });

export const Meeple: React.FC<{ color: string; size?: number; title?: string }> = ({ color, size = 26, title }) => (
  <svg width={size} height={size * 1.15} viewBox="0 0 40 46" aria-label={title}>
    <title>{title}</title>
    <path
      d="M20 3c-4.6 0-7.4 2.7-7.6 6.2H7.5c-1.4 0-1.9 1.7-.7 2.4l4.4 2.3c.6 3.3 3.8 5.6 8.8 5.6s8.2-2.3 8.8-5.6l4.4-2.3c1.2-.7.7-2.4-.7-2.4h-4.9C27.4 5.7 24.6 3 20 3zM12 22c-4 1.5-6.6 5.3-7.2 10.4L4 42c-.1 1.2.8 2 2 2h9.2l1.4-9.5h6.8l1.4 9.5H34c1.2 0 2.1-.8 2-2l-.8-9.6C34.6 27.3 32 23.5 28 22c-2.3 1.2-5 1.8-8 1.8s-5.7-.6-8-1.8z"
      fill={color}
      stroke="#1b1208"
      strokeWidth="2"
      strokeLinejoin="round"
    />
  </svg>
);

const RIVAL_COLOR = '#9aa3ad';

export const ArnakBoard: React.FC<{
  state: ArnakState;
  targets: BoardTargets;
  handlers: BoardHandlers;
  freshSite?: number | null;
}> = ({ state, targets, handlers, freshSite }) => {
  const b = state.board;
  const hover = (img: string | null, caption?: string) => () => handlers.onHover?.(img, caption);
  const rowSlotSet = new Set(targets.rowSlots ?? []);
  const discoverSet = new Set(targets.discover ?? []);
  const siteSet = new Set(targets.sites ?? []);
  const guardianSet = new Set(targets.guardians ?? []);
  const templeSet = new Set(targets.temple ?? []);
  const isSpaceTarget = (site: number, space: number) => (targets.spaces ?? []).some((s) => s.site === site && s.space === space);
  const isArchTarget = (site: number, space: number) => (targets.archaeologists ?? []).some((s) => s.site === site && s.space === space);
  const researchTargets = targets.research ?? [];
  const staffPt = STAFF[Math.min(state.round, 5) - 1];

  // Research tokens grouped per space
  const tokenGroups = new Map<string, { url: string; title: string }[]>();
  const pushToken = (space: ResearchSpaceId, url: string, title: string) => {
    if (space === 'temple') return;
    const list = tokenGroups.get(space) ?? [];
    list.push({ url, title });
    tokenGroups.set(space, list);
  };
  state.players.forEach((p) => {
    pushToken(p.glass, researchTokenUrl(p.color, 'glass'), `${p.name}'s magnifying glass`);
    pushToken(p.book, researchTokenUrl(p.color, 'book'), `${p.name}'s notebook`);
  });
  if (state.rival) pushToken(state.rival.glass, '', 'Rival magnifying glass');

  const templeArrivals: { order: number; url: string; title: string }[] = [];
  state.players.forEach((p) => {
    if (p.templeOrder !== null) templeArrivals.push({ order: p.templeOrder, url: researchTokenUrl(p.color, 'glass'), title: p.name });
  });
  if (state.rival?.templeOrder != null) templeArrivals.push({ order: state.rival.templeOrder, url: '', title: 'Rival' });

  return (
    <div className="arnak-board">
      <img className="board-bg" src={BOARD_URL} alt="Lost Ruins of Arnak main board" draggable={false} />

      {/* Decks & exile */}
      {b.artifactDeck.length > 0 && (
        <img className="ab-card" style={boxStyle(ARTIFACT_DECK)} src={CARD_BACK_URL} alt="Artifact deck" draggable={false} />
      )}
      <span className="ab-count" style={ptStyle({ x: ARTIFACT_DECK.x + ARTIFACT_DECK.w / 2, y: ARTIFACT_DECK.y + ARTIFACT_DECK.h - 1.2 })}>{b.artifactDeck.length}</span>
      {b.itemDeck.length > 0 && <img className="ab-card" style={boxStyle(ITEM_DECK)} src={CARD_BACK_URL} alt="Item deck" draggable={false} />}
      <span className="ab-count" style={ptStyle({ x: ITEM_DECK.x + ITEM_DECK.w / 2, y: ITEM_DECK.y + ITEM_DECK.h - 1.2 })}>{b.itemDeck.length}</span>
      <span className="ab-count" style={ptStyle({ x: FEAR_DECK.x + FEAR_DECK.w / 2, y: FEAR_DECK.y + FEAR_DECK.h - 1.6 })} title="Fear cards left">
        Fear {b.fearDeck}
      </span>
      {b.artifactExile.length > 0 && (
        <img
          className="ab-card"
          style={{ ...boxStyle({ x: ARTIFACT_EXILE.x + ARTIFACT_EXILE.w / 2 - 3.2, y: ARTIFACT_EXILE.y + 0.2, w: 6.4, h: 8.6 }), opacity: 0.85 }}
          src={cardImageUrl(b.artifactExile[b.artifactExile.length - 1])}
          alt="Exiled artifact"
          onMouseEnter={hover(cardImageUrl(b.artifactExile[b.artifactExile.length - 1]), `Exiled artifacts (${b.artifactExile.length})`)}
          onMouseLeave={hover(null)}
        />
      )}
      {b.itemExile.length > 0 && (
        <img
          className="ab-card"
          style={{ ...boxStyle({ x: ITEM_EXILE.x + ITEM_EXILE.w / 2 - 3.2, y: ITEM_EXILE.y + 0.2, w: 6.4, h: 8.6 }), opacity: 0.85 }}
          src={cardImageUrl(b.itemExile[b.itemExile.length - 1])}
          alt="Exiled item"
          onMouseEnter={hover(cardImageUrl(b.itemExile[b.itemExile.length - 1]), `Exiled items (${b.itemExile.length})`)}
          onMouseLeave={hover(null)}
        />
      )}

      {/* Card row */}
      {b.cardRow.map((id, i) =>
        id ? (
          <img
            key={`row-${i}-${id}`}
            className={`ab-card ab-fresh ${rowSlotSet.has(i) ? 'ab-target' : ''}`}
            style={boxStyle(CARD_ROW[i])}
            src={cardImageUrl(id)}
            alt={id}
            draggable={false}
            onMouseEnter={hover(cardImageUrl(id))}
            onMouseLeave={hover(null)}
            onClick={rowSlotSet.has(i) ? () => handlers.onRowSlot?.(i) : undefined}
          />
        ) : null
      )}
      {/* Moon staff */}
      <img
        className="ab-token"
        src={STAFF_URL}
        alt="Moon staff"
        style={{ left: `${staffPt.x}%`, top: `${CARD_ROW[0].y + CARD_ROW[0].h / 2}%`, height: `${CARD_ROW[0].h * 1.05}%`, transform: 'translate(-50%, -50%)' }}
      />

      {/* Sites */}
      {b.sites.map((site) => {
        const L = SITES[site.index];
        const discovered = site.level === 0 || site.tile !== null;
        const fresh = freshSite === site.index;
        return (
          <React.Fragment key={`site-${site.index}`}>
            {site.level > 0 && site.tile && (
              <img
                className={`ab-card ${fresh ? 'ab-fresh' : ''} ${siteSet.has(site.index) ? 'ab-target' : ''}`}
                style={boxStyle(L.tile)}
                src={siteTileUrl(site.tile)}
                alt="Site tile"
                draggable={false}
                onMouseEnter={hover(siteTileUrl(site.tile))}
                onMouseLeave={hover(null)}
                onClick={siteSet.has(site.index) ? () => handlers.onSite?.(site.index) : undefined}
              />
            )}
            {site.level === 0 && siteSet.has(site.index) && (
              <div className="ab-abs ab-target" style={{ ...boxStyle(L.tile), borderRadius: 8 }} onClick={() => handlers.onSite?.(site.index)} />
            )}
            {!discovered && site.idols.length > 0 && (
              <>
                <img
                  className="ab-token"
                  src={idolUrl(site.idols[0])}
                  alt="Idol"
                  style={{ ...ptStyle(L.idol, site.idols.length > 1 ? -1.6 : 0), width: '4.2%' }}
                  onMouseEnter={hover(idolUrl(site.idols[0]), 'Idol found when this site is discovered')}
                  onMouseLeave={hover(null)}
                />
                {site.idols.length > 1 && <img className="ab-token" src={IDOL_BACK_URL} alt="Hidden idol" style={{ ...ptStyle(L.idol, 1.8, 0.3), width: '4.2%' }} />}
              </>
            )}
            {!discovered && discoverSet.has(site.index) && (
              <div
                className="ab-abs ab-target"
                style={{ ...boxStyle(L.tile), borderRadius: 10, background: 'rgba(255,224,102,0.12)' }}
                onClick={() => handlers.onDiscover?.(site.index)}
                title="Discover this site"
              >
                <span className="ab-label" style={{ left: '50%', top: '50%' }}>Discover</span>
              </div>
            )}
            {site.guardian && (
              <img
                className={`ab-card ${fresh ? 'ab-fresh' : ''} ${guardianSet.has(site.index) ? 'ab-target' : ''}`}
                style={{ ...boxStyle(L.guardian), borderRadius: '10%' }}
                src={guardianUrl(site.guardian)}
                alt="Guardian"
                draggable={false}
                onMouseEnter={hover(guardianUrl(site.guardian))}
                onMouseLeave={hover(null)}
                onClick={guardianSet.has(site.index) ? () => handlers.onGuardian?.(site.index) : siteSet.has(site.index) ? () => handlers.onSite?.(site.index) : undefined}
              />
            )}
            {L.spaces.map((pt, si) => {
              const occ = site.spaces[si];
              const blocked = site.blocked[si];
              return (
                <React.Fragment key={`sp-${site.index}-${si}`}>
                  {blocked && <img className="ab-token" src={BLOCKING_URL} alt="Blocked" style={{ ...ptStyle(pt), width: '4.6%', opacity: 0.9 }} />}
                  {occ && (
                    <div className="ab-meeple" style={ptStyle(pt)}>
                      <Meeple
                        color={occ.player < 0 ? RIVAL_COLOR : PLAYER_COLOR_HEX[state.players[occ.player].color]}
                        size={24}
                        title={occ.player < 0 ? 'Rival archaeologist' : `${state.players[occ.player].name}'s archaeologist`}
                      />
                    </div>
                  )}
                  {isSpaceTarget(site.index, si) && (
                    <div
                      className="ab-spot target"
                      style={{ ...ptStyle(pt), width: '4.8%', aspectRatio: '1' }}
                      onClick={() => handlers.onSpace?.(site.index, si)}
                      title="Send an archaeologist here"
                    />
                  )}
                  {isArchTarget(site.index, si) && (
                    <div className="ab-spot target" style={{ ...ptStyle(pt, 0, -1.2), width: '5.2%', aspectRatio: '1' }} onClick={() => handlers.onArch?.(site.index, si)} />
                  )}
                </React.Fragment>
              );
            })}
          </React.Fragment>
        );
      })}

      {/* Research track bonus tiles */}
      {(Object.keys(RESEARCH) as (keyof typeof RESEARCH)[]).map((id) => {
        const bonus = b.researchBonus[id];
        if (!bonus) return null;
        return (
          <img
            key={`bonus-${id}`}
            className="ab-card"
            style={{ ...boxStyle(RESEARCH[id].bonus), borderRadius: '12%' }}
            src={bonusUrl(bonus)}
            alt="Research bonus"
            onMouseEnter={hover(bonusUrl(bonus), 'Research bonus — the first token to arrive takes it')}
            onMouseLeave={hover(null)}
          />
        );
      })}
      {b.lostTempleBonus.length > 0 && (
        <>
          <img className="ab-card" style={{ ...boxStyle(LOST_TEMPLE_BONUS), borderRadius: '12%' }} src={BONUS_BACK_URL} alt="Lost Temple bonus" />
          <span className="ab-count" style={ptStyle({ x: LOST_TEMPLE_BONUS.x + LOST_TEMPLE_BONUS.w / 2, y: LOST_TEMPLE_BONUS.y + LOST_TEMPLE_BONUS.h })}>{b.lostTempleBonus.length}</span>
        </>
      )}
      {TEMPLE_TILES.map((box, i) => {
        const left = b.templeStacks[i];
        return (
          <React.Fragment key={`temple-${i}`}>
            {left > 0 && (
              <img
                className={`ab-card ${templeSet.has(i) ? 'ab-target' : ''}`}
                style={{ ...boxStyle(box), objectFit: 'contain', boxShadow: 'none' }}
                src={templeTileUrl(TEMPLE_STACKS[i].points)}
                alt={`${TEMPLE_STACKS[i].points}-point temple tile`}
                onClick={templeSet.has(i) ? () => handlers.onTemple?.(i) : undefined}
                onMouseEnter={hover(templeTileUrl(TEMPLE_STACKS[i].points), `${left} left in this stack`)}
                onMouseLeave={hover(null)}
              />
            )}
            <span className="ab-count" style={ptStyle({ x: box.x + box.w - 1, y: box.y + box.h - 0.6 })}>{left}</span>
          </React.Fragment>
        );
      })}

      {/* Research targets */}
      {researchTargets.map((t) => {
        if (t.dest === 'temple') {
          const slot = TEMPLE_SLOTS[Math.min(b.templeArrivals, 3)];
          return (
            <div
              key={`rt-${t.token}-temple`}
              className="ab-spot target"
              style={{ ...ptStyle(slot), width: '6%', aspectRatio: '1' }}
              onClick={() => handlers.onResearch?.(t.dest, t.token)}
              title="Reach the Lost Temple"
            />
          );
        }
        const r = RESEARCH[t.dest as keyof typeof RESEARCH];
        const offset = t.token === 'glass' ? -2.4 : 2.4;
        return (
          <div
            key={`rt-${t.token}-${t.dest}`}
            className="ab-spot target"
            style={{ ...ptStyle(r.token, researchTargets.filter((x) => x.dest === t.dest).length > 1 ? offset : 0), width: '5.4%', aspectRatio: '1' }}
            onClick={() => handlers.onResearch?.(t.dest, t.token)}
            title={`Research with your ${t.token === 'glass' ? 'magnifying glass' : 'notebook'}`}
          >
            <span className="ab-label" style={{ left: '50%', top: '120%' }}>{t.token === 'glass' ? '🔍' : '📓'}</span>
          </div>
        );
      })}

      {/* Research tokens */}
      {[...tokenGroups.entries()].map(([space, list]) => {
        const base = space === 'start' ? RESEARCH_START : RESEARCH[space as keyof typeof RESEARCH].token;
        return list.map((tok, k) => {
          const dx = (k - (list.length - 1) / 2) * 2.3;
          return tok.url ? (
            <img key={`tok-${space}-${k}`} className="ab-token" src={tok.url} alt={tok.title} title={tok.title} style={{ ...ptStyle(base, dx, space === 'start' ? -1.2 : 0), width: '3.1%' }} />
          ) : (
            <div key={`tok-${space}-${k}`} className="ab-token" title={tok.title} style={{ ...ptStyle(base, dx), width: '2.6%', aspectRatio: '1', borderRadius: '50%', background: 'radial-gradient(circle at 35% 35%, #fff, #8b939b)', border: '2px solid #333' }} />
          );
        });
      })}
      {templeArrivals.map((t) => {
        const slot = TEMPLE_SLOTS[Math.min(t.order, 3)];
        return t.url ? (
          <img key={`ta-${t.order}`} className="ab-token" src={t.url} alt={t.title} title={`${t.title} reached the Lost Temple`} style={{ ...ptStyle(slot, 0, -0.8), width: '3.2%' }} />
        ) : (
          <div key={`ta-${t.order}`} className="ab-token" title="Rival reached the Lost Temple" style={{ ...ptStyle(slot), width: '2.6%', aspectRatio: '1', borderRadius: '50%', background: 'radial-gradient(circle at 35% 35%, #fff, #8b939b)', border: '2px solid #333' }} />
        );
      })}
    </div>
  );
};
