import React, { useRef } from 'react';
import { PATCHWORK_ASSETS } from './assets';
import { BUTTON_INCOME_SPACES, LEATHER_PATCH_SPACES, TRACK_LAST_SPACE } from './data';
import type { TrackProps } from './track';
import type { PlayerId } from './types';

/** So many spaces show both tokens and every move that one of them can make. */
const SHOWN = 12;
const ALL = TRACK_LAST_SPACE + 1;
const { tokens } = PATCHWORK_ASSETS;

/** The part of the time track where the tokens are, for a phone. It moves along with them. */
export const TrackStrip: React.FC<TrackProps & { onOpen: () => void }> = ({ at, walker, top, claimed, marker, bubble, path, onOpen }) => {
  const first = useRef(0);
  // While a token walks, the track lies still under it.
  if (!walker || at[walker] >= first.current + SHOWN - 1 || at[walker] < first.current) {
    first.current = Math.max(0, Math.min(ALL - SHOWN, Math.min(at.p1, at.p2) - 1));
  }
  const spaces = Array.from({ length: ALL }, (_, i) => i);
  const middle = (space: number, of: number) => `${((space + 0.5) / of) * 100}%`;
  // Moved by the same share of its own width, it never sticks out at the end of the track.
  const beside = walker ? middle(at[walker] - first.current, SHOWN) : '';
  return (
    <div className="pw-strip">
      <button type="button" onClick={onOpen} aria-label="Show the whole track">
        <span className="pw-strip-band" style={{ width: `${(ALL / SHOWN) * 100}%`, transform: `translateX(${(-first.current / ALL) * 100}%)` }}>
          {spaces.map((space) => (
            <span
              key={space} className="pw-strip-space"
              data-path={path && space > path.move.fromPos && space <= path.move.toPos ? path.by : undefined}
              data-target={path?.move.toPos === space || undefined}
            >
              {space === 0 && <small>Start</small>}
              {space === TRACK_LAST_SPACE && <small>End</small>}
              {LEATHER_PATCH_SPACES.includes(space) && <i data-glide-spot={`space-${space}`} data-gone={claimed.includes(space) || undefined}><img src={tokens.leatherPatch} alt="" /></i>}
              {BUTTON_INCOME_SPACES.includes(space) && <img className="pw-strip-blue" src={tokens.button1} alt="" />}
              {space === marker && <img className="pw-strip-seven" src={tokens.bonus7x7} alt="" />}
            </span>
          ))}
          {(['p1', 'p2'] as const).map((id: PlayerId) => (
            <img
              key={id} className="pw-strip-token" src={id === 'p1' ? tokens.tokenP1 : tokens.tokenP2} alt=""
              data-top={(walker ?? top) === id || undefined} data-both={at.p1 === at.p2 || undefined} style={{ left: middle(at[id], ALL) }}
            />
          ))}
        </span>
      </button>
      {bubble && walker && <strong className="pw-bubble" key={`${at[walker]} ${bubble}`} style={{ left: beside, translate: `-${beside} 0` }}>{bubble}</strong>}
    </div>
  );
};
