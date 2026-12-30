import React, { useRef } from 'react';
import { useGlide } from '../../hub/useGlide';
import { useIsTouch } from '../../hub/useViewport';
import { getTroopImageUrl, HQ_STAR_BLUE_URL, HQ_STAR_RED_URL, MEDAL_IMAGE_URL, TERRAIN_BOARD_URLS } from './assets';
import { TERRAINS, TROOP_DEFS } from './data';
import { getTopTile, troopLabel } from './toyBattleEngine';
import type { BaseNodeDef, SpecialBaseKind, ToyBattleEvent, ToyBattleState, TroopTile } from './types';

export interface ToyBattleBoardProps {
  /** What this screen may show already, see `untilTold`. */
  state: ToyBattleState;
  /** The bases that can be chosen now. */
  targets: ReadonlySet<string>;
  threatenedHqIds: ReadonlySet<string>;
  /** Events this screen still tells: the pieces they take away are seen leaving. */
  untold?: readonly ToyBattleEvent[];
  /** Whose headquarters is whose. */
  names: readonly [string, string];
  /** Who has their headquarters in front: at the bottom, or on the left of a board that lies on its side. */
  side?: 0 | 1;
  /** Turns the board on its side, for wide spaces. */
  landscape?: boolean;
  /** Numbers and words that can still be read on a phone. */
  big?: boolean;
  /** The base that is picked, or under the mouse. */
  pickedBaseId?: string | null;
  /** The troop that would come to it. */
  pickedTile?: TroopTile | null;
  /** A scene covers the board. */
  hold?: boolean;
  /** Leave out on a screen that only shows the board. */
  onBaseClick?: (base: BaseNodeDef) => void;
  /** Only for a mouse. Null when it has left the base. */
  onBaseHover?: (base: BaseNodeDef | null) => void;
}

const WIDTH = 600;
const LENGTH = 1000;
const OWNER_COLOR = ['#0284c7', '#e11d48'] as const;

/** Medal coin offsets inside a region center so 1, 2, or 3 real gold coins sit cleanly */
function getMedalOffsets(count: number): [number, number][] {
  if (count === 1) return [[0, 0]];
  if (count === 2) return [[0, -14], [0, 14]];
  return [[0, -22], [0, 0], [0, 22]];
}

function getSpecialBadgeMeta(
  special: SpecialBaseKind,
  allowedStrengths?: number[]
): { label: string; bg: string; stroke: string; text: string } {
  switch (special) {
    case 'castle_retreat':
      return { label: '↩', bg: '#0c4a6e', stroke: '#38bdf8', text: '#e0f2fe' };
    case 'clouds_draw':
      return { label: '+1', bg: '#701a75', stroke: '#f472b6', text: '#fdf2f8' };
    case 'volcano_erupt':
      return { label: '▲', bg: '#7c2d12', stroke: '#fb923c', text: '#ffedd5' };
    case 'cemetery_revive':
      return { label: '↻', bg: '#4c1d95', stroke: '#c084fc', text: '#f3e8ff' };
    case 'battlefield_pin':
      return { label: '⌖', bg: '#7f1d1d', stroke: '#f87171', text: '#fee2e2' };
    case 'pool_limit': {
      const n = allowedStrengths ?? [];
      return { label: n.length > 2 ? `${n[0]}-${n[n.length - 1]}` : n.join('/') || '!', bg: '#0e7490', stroke: '#67e8f9', text: '#ecfeff' };
    }
    case 'metalx_shield':
      return { label: '⊘', bg: '#1e3a8a', stroke: '#38bdf8', text: '#e0f2fe' };
  }
}

/** What choosing a base would do there. The word is only for bases where a troop stands. */
interface Mark { color: string; word: string }
const PLACE: Mark = { color: '#4ade80', word: 'ON TOP' };
const COVER: Mark = { color: '#f43f5e', word: 'COVER' };
const PENDING_MARK: Partial<Record<NonNullable<ToyBattleState['pending']>['type'], Mark>> = {
  jumbo_discard: { color: '#f43f5e', word: 'KNOCK OUT' },
  castle_retreat: { color: '#38bdf8', word: 'TAKE BACK' },
  volcano_erupt_pick_enemy: { color: '#fb923c', word: 'PUSH' },
  volcano_erupt_pick_dest: { color: '#facc15', word: 'HERE' },
};

/** A word on a colored pill, in the middle of (0, y). */
const Tag: React.FC<{ y: number; size: number; bg: string; ink?: string; edge?: string; children: string }> = ({ y, size, bg, ink = '#ffffff', edge = '#0f172a', children }) => {
  const width = children.length * size * 0.68 + size;
  return (
    <g transform={`translate(0, ${y})`}>
      <rect x={-width / 2} y={-size * 0.72} width={width} height={size * 1.44} rx={size * 0.72} fill={bg} stroke={edge} strokeWidth="2" />
      <text y={size * 0.36} textAnchor="middle" fill={ink} fontSize={size} fontWeight="900" letterSpacing="0.02em">{children}</text>
    </g>
  );
};

export const ToyBattleBoard: React.FC<ToyBattleBoardProps> = ({
  state,
  targets,
  threatenedHqIds,
  untold = [],
  names,
  side = 0,
  landscape = false,
  big = false,
  pickedBaseId = null,
  pickedTile = null,
  hold = false,
  onBaseClick,
  onBaseHover,
}) => {
  const ref = useRef<SVGSVGElement>(null);
  useGlide(ref, `${state.seed}:${state.terrainId}:${side}:${landscape}`, { hold });
  // Bases sit at least 122 board units apart on every terrain, so a 58-unit touch radius
  // gives fingers a ~40px target on a phone-sized board without neighbours overlapping.
  const hitRadius = useIsTouch() ? 58 : 42;
  const terrain = TERRAINS[state.terrainId];
  const bases = new Map(terrain.bases.map((b) => [b.id, b]));

  const place = (x: number, y: number): string => {
    const [u, v] = side === 1 ? [WIDTH - x, LENGTH - y] : [x, y];
    return (landscape ? [LENGTH - v, u] : [u, v]).join();
  };
  const turned = landscape
    ? side === 1 ? `translate(0 ${WIDTH}) rotate(-90)` : `translate(${LENGTH} 0) rotate(90)`
    : side === 1 ? `translate(${WIDTH} ${LENGTH}) rotate(180)` : undefined;
  /** The hand of a player lies just outside the board, behind the headquarters. */
  const handY = (owner: 0 | 1) => (owner === 0 ? LENGTH + 80 : -80);

  const events = [...(state.events ?? []), ...untold];
  const newestMove = events[events.length - 1]?.move;
  const newest = events.filter((e) => e.move === newestMove);
  const newTiles = new Set(newest.flatMap((e) => (e.kind === 'placed' || e.kind === 'pushed' ? e.tile.id : [])));
  const newRegions = new Set(newest.flatMap((e) => (e.kind === 'medals' ? e.regionId : [])));

  const markOf = (base: BaseNodeDef): Mark | null => {
    if (!targets.has(base.id)) return null;
    if (state.pending && PENDING_MARK[state.pending.type]) return PENDING_MARK[state.pending.type]!;
    const top = getTopTile(state, base.id);
    if (base.hqOwner !== undefined) return { ...COVER, word: 'WIN!' };
    return top && top.ownerIndex !== state.currentPlayerIndex ? COVER : PLACE;
  };

  // Covered troops first and the newest one last, so that it travels above all others.
  const pieces: { tile: TroopTile; at: string; depth: number; isNew: boolean }[] = terrain.bases.flatMap((base) => {
    const stack = state.baseStacks[base.id] ?? [];
    return stack.map((tile, i) => ({
      tile, at: place(base.x, base.y), depth: stack.length - 1 - i, isNew: newTiles.has(tile.id) && !targets.has(base.id),
    }));
  });
  const onBoard = new Set(pieces.map((p) => p.tile.id));
  for (const e of untold) {
    if ((e.kind !== 'knocked' && e.kind !== 'called') || onBoard.has(e.tile.id)) continue;
    const base = bases.get(e.baseId)!;
    const at = e.kind === 'called' ? place(base.x, handY(e.tile.ownerIndex)) : place(base.x < WIDTH / 2 ? -70 : WIDTH + 70, base.y);
    pieces.push({ tile: e.tile, at, depth: -1, isNew: false });
  }
  const height = (p: (typeof pieces)[number]) => (p.depth > 0 ? 0 : p.depth < 0 || p.isNew ? 2 : 1);
  pieces.sort((a, b) => height(a) - height(b));

  const word = big ? 25 : 16;

  return (
    <div className={`tb-board-frame${landscape ? ' is-landscape' : ''}`}>
      <svg ref={ref} viewBox={landscape ? `0 0 ${LENGTH} ${WIDTH}` : `0 0 ${WIDTH} ${LENGTH}`} className="tb-board-svg" role="group" aria-label={`Board: ${terrain.name}`}>
        <defs>
          <filter id="tbTileShadow" x="-25%" y="-25%" width="150%" height="150%">
            <feDropShadow dx="0" dy="5" stdDeviation="4" floodColor="#000000" floodOpacity="0.65" />
          </filter>
        </defs>

        <image href={TERRAIN_BOARD_URLS[terrain.id]} width={WIDTH} height={LENGTH} preserveAspectRatio="none" transform={turned} />
        {([0, 1] as const).map((owner) => (
          <circle key={owner} data-glide-spot={`hand-${owner}`} transform={`translate(${place(WIDTH / 2, handY(owner))})`} r="4" fill="transparent" />
        ))}

        <g pointerEvents="none">
          {terrain.regions.map((reg) => {
            const owner = state.claimedRegions[reg.id];
            const isNew = newRegions.has(reg.id);
            return (
              <g key={reg.id} transform={`translate(${place(reg.centerX, reg.centerY)})`}>
                {owner === undefined ? (
                  getMedalOffsets(reg.medals).map(([dx, dy]) => (
                    <image key={dy} href={MEDAL_IMAGE_URL} x={(landscape ? dy : dx) - 17} y={(landscape ? dx : dy) - 17} width={34} height={34} style={{ filter: 'drop-shadow(0 3px 5px rgba(0,0,0,0.68))' }} />
                  ))
                ) : (
                  <>
                    {isNew && <circle r="34" fill="none" stroke="#fde047" strokeWidth="5" className="tb-region-burst" />}
                    <g className={isNew ? 'tb-region-badge-pop' : undefined}>
                      <rect x="-30" y="-16" width="60" height="32" rx="16" fill={OWNER_COLOR[owner]} fillOpacity="0.94" stroke="#fef08a" strokeWidth="2.4" />
                      <text y="6.5" textAnchor="middle" fill="#ffffff" fontSize="18" fontWeight="900">★{reg.medals} ✓</text>
                    </g>
                  </>
                )}
              </g>
            );
          })}

          {/* Below the troops: headquarters, and rings on empty bases. */}
          {terrain.bases.filter((base) => !getTopTile(state, base.id)).map((base) => {
            const mark = markOf(base);
            return (
              <g key={base.id} transform={`translate(${place(base.x, base.y)})`}>
                {threatenedHqIds.has(base.id) && !mark && (
                  <circle r="42" fill="rgba(239, 68, 68, 0.14)" stroke="#ef4444" strokeWidth="4" strokeDasharray="7 5" className="tb-hq-threat-ring" />
                )}
                {base.hqOwner !== undefined && (
                  <>
                    <image href={base.hqOwner === 0 ? HQ_STAR_BLUE_URL : HQ_STAR_RED_URL} x="-26" y="-26" width="52" height="52" style={{ filter: 'drop-shadow(0 2px 6px rgba(0, 0, 0, 0.65))' }} />
                    <Tag y={big ? 44 : 42} size={big ? 22 : 16} bg={OWNER_COLOR[base.hqOwner]} edge="#f8fafc">{names[base.hqOwner]}</Tag>
                  </>
                )}
                {mark && (
                  <g>
                    <circle r="38" fill="none" stroke="#0f172a" strokeOpacity="0.6" strokeWidth="10" />
                    <circle r="38" fill={mark.color} fillOpacity="0.3" stroke={mark.color} strokeWidth="6" className="tb-target-ring" />
                    {base.hqOwner === undefined && <circle r="9" fill="#fef08a" stroke="#0f172a" strokeWidth="2" />}
                  </g>
                )}
              </g>
            );
          })}

          {pieces.map(({ tile, at, depth, isNew }) => (
            <g key={tile.id} data-glide={tile.id} data-glide-from={`hand-${tile.ownerIndex}`} transform={`translate(${at})`}>
              <g transform={depth > 0 ? 'translate(-5, 6)' : undefined}>
                <image href={getTroopImageUrl(tile.ownerIndex, tile.kind)} x="-38" y="-51" width="76" height="102" filter={depth > 0 ? undefined : 'url(#tbTileShadow)'} />
                {big && depth <= 0 && TROOP_DEFS[tile.kind].badge && (
                  <g>
                    <rect x="-20" y="-57" width="40" height="36" rx="9" fill={OWNER_COLOR[tile.ownerIndex]} stroke="#f8fafc" strokeWidth="2.5" />
                    <text y="-27.5" textAnchor="middle" fill="#ffffff" fontSize="33" fontWeight="900">{TROOP_DEFS[tile.kind].badge}</text>
                  </g>
                )}
              </g>
              {isNew && (
                <>
                  <rect x="-43" y={big ? -60 : -56} width="86" height={big ? 116 : 112} rx="13" fill="none" stroke="#fde047" strokeWidth="6" />
                  <Tag y={56} size={word} bg="#fde047" ink="#14181d">NEW</Tag>
                </>
              )}
            </g>
          ))}

          {/* Above the troops: everything that must be seen on a base where somebody stands. */}
          {terrain.bases.map((base) => {
            const stack = state.baseStacks[base.id] ?? [];
            const top = stack.length > 0;
            const picked = pickedBaseId === base.id;
            const mark = picked ? null : markOf(base);
            const special = base.special && state.specialBasesEnabled ? getSpecialBadgeMeta(base.special, base.allowedStrengths) : null;
            const wide = special ? special.label.length > 2 : false;
            return (
              <g key={base.id} transform={`translate(${place(base.x, base.y)})`}>
                {mark && top && (
                  <>
                    <rect x="-44" y={big ? -61 : -57} width="88" height={big ? 118 : 114} rx="14" fill="none" stroke="#0f172a" strokeOpacity="0.6" strokeWidth="11" />
                    <rect x="-44" y={big ? -61 : -57} width="88" height={big ? 118 : 114} rx="14" fill={mark.color} fillOpacity="0.16" stroke={mark.color} strokeWidth="7" className="tb-target-ring" />
                  </>
                )}
                {special && (
                  <g transform={`translate(${top ? (big ? '-30, 24' : '-27, -36') : '28, -28'})${big ? ' scale(1.55)' : ''}`}>
                    <rect x={wide ? -17 : -13} y="-11" width={wide ? 34 : 26} height="22" rx="11" fill={special.bg} stroke={special.stroke} strokeWidth="1.8" />
                    <text y="4.5" textAnchor="middle" fill={special.text} fontSize="12.5" fontWeight="900">{special.label}</text>
                  </g>
                )}
                {stack.length > 1 && (
                  <g transform={`translate(${big ? '30, 24' : '27, -36'})${big ? ' scale(1.55)' : ''}`}>
                    <rect x="-14" y="-11" width="28" height="22" rx="11" fill="#0f172a" stroke="#facc15" strokeWidth="2" />
                    <text y="4.5" textAnchor="middle" fill="#fde047" fontSize="12.5" fontWeight="900">×{stack.length}</text>
                  </g>
                )}
                {mark && top && (
                  <Tag y={56} size={mark.word.length > 6 ? word * 0.86 : word} bg={mark.color} ink={mark === COVER || mark.word === 'KNOCK OUT' ? '#ffffff' : '#14181d'}>{mark.word}</Tag>
                )}
                {mark && !top && base.hqOwner !== undefined && <Tag y={0} size={word * 1.15} bg={mark.color}>{mark.word}</Tag>}
                {picked && pickedTile && <image href={getTroopImageUrl(pickedTile.ownerIndex, pickedTile.kind)} x="-38" y="-51" width="76" height="102" opacity="0.82" />}
                {picked && <rect x="-49" y="-64" width="98" height="126" rx="18" fill="none" stroke="#ffffff" strokeWidth="9" className="tb-target-ring" />}
              </g>
            );
          })}
        </g>

        {/* What a finger or the mouse touches lies on top of all pictures. */}
        {terrain.bases.map((base) => {
          const stack = state.baseStacks[base.id] ?? [];
          const top = getTopTile(state, base.id);
          const special = base.special && state.specialBasesEnabled ? base.specialTitle ?? terrain.specialTitle : null;
          const canChoose = targets.has(base.id);
          const clickable = onBaseClick !== undefined && (canChoose || top !== null || special !== null || base.hqOwner !== undefined);
          const label = [
            base.label,
            top ? `${state.players[top.ownerIndex].name}’s ${troopLabel(top)}` : 'empty',
            stack.length > 1 && `${stack.length} troops on top of each other`,
            special,
            canChoose && 'can be chosen',
            pickedBaseId === base.id && 'picked',
          ].filter(Boolean).join(', ');
          return (
            <g
              key={base.id}
              transform={`translate(${place(base.x, base.y)})`}
              className={`tb-base-node${clickable ? ' is-clickable' : ''}`}
              role={clickable ? 'button' : undefined}
              tabIndex={clickable ? 0 : undefined}
              aria-label={label}
              onClick={() => onBaseClick?.(base)}
              onPointerEnter={(e) => { if (e.pointerType === 'mouse') onBaseHover?.(base); }}
              onPointerLeave={(e) => { if (e.pointerType === 'mouse') onBaseHover?.(null); }}
              onKeyDown={(e) => {
                if (clickable && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  onBaseClick?.(base);
                }
              }}
            >
              <circle r={hitRadius} fill="transparent" />
              {top && <rect x="-40" y="-54" width="80" height="108" fill="transparent" />}
            </g>
          );
        })}
      </svg>
    </div>
  );
};
