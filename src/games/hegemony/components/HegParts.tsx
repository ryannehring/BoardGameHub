import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Minus, Plus, X } from 'lucide-react';
import { useModalFocusTrap } from '../../../hub/useModalFocusTrap';
import type { ActionDef, ActionKey } from '../actions';
import { HEGEMONY_CUTOUT_ASSETS } from '../cutoutAssets';
import type { BuySource, HegemonyState, MarketGoodType, PolicyId, RoleId, WorkerToken } from '../types';

export const RES = HEGEMONY_CUTOUT_ASSETS.resources;
const PEOPLE = HEGEMONY_CUTOUT_ASSETS.workers;

export const ROLE_PICTURE: Record<RoleId, string> = {
  working: PEOPLE.workingSkilled,
  middle: PEOPLE.middleSkilled,
  capitalist: RES.money,
  state: PEOPLE.stateServant,
};

/** What is open on top of the table. `back` leads to the list it was opened from. */
export type Sheet =
  | { k: 'list'; free: boolean }
  | { k: 'choose'; key: ActionKey; prefix?: string; pick?: string; back?: Sheet }
  | { k: 'assign'; workerId?: string; companyUid?: string; back?: Sheet }
  | { k: 'buy'; good?: MarketGoodType; source?: BuySource; back?: Sheet }
  | { k: 'law'; pid: PolicyId; back?: Sheet }
  | { k: 'company'; uid: string }
  | { k: 'card'; id: string }
  | { k: 'standings' }
  | { k: 'pile' }
  | { k: 'log' }
  | { k: 'rules' };

/** What every part of the table needs to know. */
export interface Board {
  state: HegemonyState;
  /** The class led from this screen; null for somebody who only watches. */
  me: RoleId | null;
  /** This player may act now. */
  mine: boolean;
  /** What this player can do now; empty while others play. */
  defs: ActionDef[];
  open: (sheet: Sheet) => void;
  /** Something covers the table: pieces set off when it is gone. */
  hold: boolean;
}

export const colorVar = (color: string) => ({ '--c': color }) as React.CSSProperties;

export function workerSprite(w: Pick<WorkerToken, 'owner' | 'skill'>): string {
  if (w.owner === 'working') return w.skill === 'unskilled' ? PEOPLE.workingUnskilled : PEOPLE.workingSkilled;
  return w.skill === 'unskilled' ? PEOPLE.middleUnskilled : PEOPLE.middleSkilled;
}

export const Icon: React.FC<{ src: string; alt: string }> = ({ src, alt }) => <img src={src} alt={alt} className="heg-icon" draggable={false} />;

/** The company pictures carry a printed price that is not the one of this game, so its corner is cut off. */
export const Picture: React.FC<{ src: string; children?: React.ReactNode }> = ({ src, children }) => (
  <span className="heg-pic"><img src={src} alt="" draggable={false} />{children}</span>
);

const GLOW_MS = 2600;

/** True for a moment after `value` has changed, so that the eye finds what is new. */
export function useGlow(value: string): boolean {
  const [seen, setSeen] = useState(value);
  const fresh = value !== seen;
  useEffect(() => {
    if (!fresh) return;
    const timer = window.setTimeout(() => setSeen(value), GLOW_MS);
    return () => window.clearTimeout(timer);
  }, [fresh, value]);
  return fresh;
}

/** A number that lights up when it changes. */
export const Num: React.FC<{ children: number | string }> = ({ children }) => (
  <b className={useGlow(String(children)) ? 'heg-glow' : undefined}>{children}</b>
);

export interface SheetFrameProps {
  title: string;
  kicker?: string;
  onClose?: () => void;
  closeLabel?: string;
  onBack?: () => void;
  /** Beside the title, such as "Peek Board". */
  aside?: React.ReactNode;
  foot?: React.ReactNode;
  /** In the middle of a laptop instead of at its side. */
  wide?: boolean;
  children: React.ReactNode;
}

export const SheetFrame: React.FC<SheetFrameProps> = ({ title, kicker, onClose, closeLabel = `Close: ${title}`, onBack, aside, foot, wide, children }) => {
  const ref = useRef<HTMLDivElement>(null);
  useModalFocusTrap(true, ref);
  return (
    <div className="heg-backdrop" data-wide={wide || undefined} onClick={onClose}>
      <div ref={ref} className={`heg-sheet${foot ? ' has-foot' : ''}`} role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="heg-sheet-head">
          {onBack && <button type="button" className="heg-x" onClick={onBack} aria-label="Back"><ArrowLeft size={20} /></button>}
          <div>
            {kicker && <small>{kicker}</small>}
            <h2>{title}</h2>
          </div>
          {aside}
          {onClose && <button type="button" className="heg-x" onClick={onClose} aria-label={closeLabel}><X size={20} /></button>}
        </div>
        <div className="heg-sheet-body">{children}</div>
        {foot && <div className="heg-sheet-foot">{foot}</div>}
      </div>
    </div>
  );
};

export const Row: React.FC<{
  title: React.ReactNode;
  detail?: React.ReactNode;
  img?: string;
  /** Why it cannot be chosen now. */
  lock?: string | null;
  on?: boolean;
  disabled?: boolean;
  onClick: () => void;
}> = ({ title, detail, img, lock, on, disabled, onClick }) => (
  <button type="button" className={`heg-row${on ? ' on' : ''}${lock ? ' locked' : ''}`} aria-pressed={on} disabled={disabled} onClick={onClick}>
    {img && (img.includes('/companies/') ? <Picture src={img} /> : <img src={img} alt="" draggable={false} />)}
    <span>
      <strong>{title}</strong>
      {detail && <small>{detail}</small>}
      {lock && <em>{lock}</em>}
    </span>
  </button>
);

export const Stepper: React.FC<{ label: string; note?: string; value: number; min: number; max: number; onChange: (v: number) => void }> = ({ label, note, value, min, max, onChange }) => (
  <div className="heg-stepper" role="group" aria-label={label}>
    <span>{label}{note && <small>{note}</small>}</span>
    <button type="button" className="heg-btn" aria-label={`Less: ${label}`} disabled={value <= min} onClick={() => onChange(value - 1)}><Minus size={18} /></button>
    <strong>{value}</strong>
    <button type="button" className="heg-btn" aria-label={`More: ${label}`} disabled={value >= max} onClick={() => onChange(value + 1)}><Plus size={18} /></button>
  </div>
);
