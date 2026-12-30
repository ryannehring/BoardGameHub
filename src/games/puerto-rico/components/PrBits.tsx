import React, { createContext, useContext, useEffect, useState, type RefObject } from 'react';
import { useGlide } from '../../../hub/useGlide';
import { BUILDINGS, GOOD_INFO, GOODS_ORDER, PR_ASSETS, ROLES } from '../data';
import { PR_CUTOUT_ASSETS } from '../prCutoutAssets';
import { coins, points } from '../tell';
import type { BuildingId, GoodType, IslandTileKind, RoleId } from '../types';

/* The small pieces that several parts of the table show. */

/** A pop-up covers the table: whatever moves waits until everybody can see it. */
export const CoveredContext = createContext(false);
export const usePieces = (root: RefObject<HTMLElement | null>, board: string) => useGlide(root, board, { hold: useContext(CoveredContext) });

/** Long enough for whoever looks up from another part of the table. */
const CHANGE_MS = 3600;

/** A number that says for a moment how much has come or gone. */
const Amount: React.FC<{ value: number }> = ({ value }) => {
  const [now, setNow] = useState({ value, by: 0, change: 0 });
  if (now.value !== value) setNow({ value, by: value - now.value, change: now.change + 1 });
  useEffect(() => {
    if (now.change === 0) return;
    const timer = window.setTimeout(() => setNow((then) => ({ ...then, by: 0 })), CHANGE_MS);
    return () => window.clearTimeout(timer);
  }, [now.change]);
  return (
    <b>
      {value}
      {now.by !== 0 && <em key={now.change} data-less={now.by < 0 || undefined}>{now.by > 0 ? `+${now.by}` : `−${-now.by}`}</em>}
    </b>
  );
};

export const CoinIcon: React.FC = () => (
  <svg className="pr-icon" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8.8" fill="#f4c542" stroke="#7a4b08" strokeWidth="1.4" /><circle cx="10" cy="10" r="5.4" fill="#ffdf7e" stroke="#a86d12" strokeWidth="1.2" /></svg>
);
export const PointIcon: React.FC = () => (
  <svg className="pr-icon" viewBox="0 0 20 20" aria-hidden="true"><path d="M2.6 2.2h14.8v8.2c0 4.2-3.4 6.8-7.4 8.4-4-1.6-7.4-4.2-7.4-8.4z" fill="#c93a2c" stroke="#ffd9a8" strokeWidth="1.3" strokeLinejoin="round" /><path d="m10 4.6 1.5 3.1 3.4.5-2.5 2.4.6 3.4-3-1.6-3 1.6.6-3.4-2.5-2.4 3.4-.5z" fill="#fff" /></svg>
);

interface NumberProps { n: number; /** For a number that belongs to a player: says what has changed. */ live?: boolean }
export const Coins: React.FC<NumberProps> = ({ n, live }) => <span className="pr-num" role="img" aria-label={coins(n)} title="Coins"><CoinIcon />{live ? <Amount value={n} /> : <b>{n}</b>}</span>;
export const Points: React.FC<NumberProps> = ({ n, live }) => <span className="pr-num" role="img" aria-label={points(n)} title="Points"><PointIcon />{live ? <Amount value={n} /> : <b>{n}</b>}</span>;
export const Workers: React.FC<NumberProps & { text?: string }> = ({ n, live, text }) => (
  <span className="pr-num" title="Workers"><img src={PR_CUTOUT_ASSETS.colonist} alt="Workers" />{live ? <Amount value={n} /> : <b>{n}</b>}{text}</span>
);

export const Barrel: React.FC<{ good: GoodType }> = ({ good }) => <img className="pr-barrel" src={PR_CUTOUT_ASSETS.barrels[good]} alt={GOOD_INFO[good].name} title={GOOD_INFO[good].name} />;

/** What somebody has in barrels, one number for each kind. */
export const Barrels: React.FC<{ goods: Partial<Record<GoodType, number>>; live?: boolean; none?: string }> = ({ goods, live, none = 'no barrels' }) => {
  const kinds = GOODS_ORDER.filter((g) => goods[g]);
  return (
    <span className="pr-barrels">
      {kinds.length === 0 && <span className="pr-none">{none}</span>}
      {kinds.map((g) => <span key={g} className="pr-num"><Barrel good={g} />{live ? <Amount value={goods[g]!} /> : <b>{goods[g]}</b>}</span>)}
    </span>
  );
};

/** The color of the printed tile: one for each kind of harvest building, and one for all the others. */
export const paperOf = (id: BuildingId): string => BUILDINGS[id].produces ?? (BUILDINGS[id].citySpaces === 2 ? 'large' : 'other');

/** The places for workers in a building. */
export const Spots: React.FC<{ room: number; workers?: number; piece?: string; from?: string; onRemove?: () => void }> = ({ room, workers = 0, piece, from, onRemove }) => (
  <span className="pr-spots" data-interactive={onRemove ? '' : undefined} role={onRemove ? 'group' : 'img'} aria-label={piece ? `${workers} of ${room} workers` : `Room for ${room}`}>
    {Array.from({ length: room }, (_, i) => (
      onRemove && i < workers
        ? (
          <button key={i} type="button" className="pr-spot-btn" onClick={onRemove} aria-label="Take 1 worker back" title="Take 1 worker back">
            <img src={PR_CUTOUT_ASSETS.colonist} alt="" data-glide={piece && `${piece}-${i}`} data-glide-from={from} />
          </button>
        )
        : <i key={i}>{i < workers && <img src={PR_CUTOUT_ASSETS.colonist} alt="" data-glide={piece && `${piece}-${i}`} data-glide-from={from} />}</i>
    ))}
  </span>
);

/** The drawing on a role card, without the words that are printed there. */
export const RoleArt: React.FC<{ id: RoleId }> = ({ id }) => <i className="pr-role-art" style={{ backgroundImage: `url(${ROLES[id].imageUrl})` }} aria-hidden="true" />;

/** The drawing on a field, without the word that is printed there. */
export const FieldArt: React.FC<{ tile: IslandTileKind }> = ({ tile }) => <i className="pr-field-art" style={{ backgroundImage: `url(${PR_ASSETS.tiles[tile]})` }} aria-hidden="true" />;

export const tileName = (tile: IslandTileKind): string => (tile === 'quarry' ? 'Quarry' : GOOD_INFO[tile].name);
