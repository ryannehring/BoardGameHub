import React from 'react';
import { ChevronRight, History, Info, Map as MapIcon, Maximize2, X, ZoomIn } from 'lucide-react';
import { tileArt } from './assets';
import { irelandMissionById, tileInfluence, tileLabel } from './missions';
import { tileHint, type Preview } from './story';
import type { ClanId, TileKind } from './types';

const SHORT = (kind: TileKind): string => (kind === 'food' ? 'Food' : kind === 'energy' ? 'Energy' : `${tileInfluence(kind)} house${kind === 's1' ? '' : 's'}`);

export interface DockProps {
  clan: ClanId;
  /** What this player holds, or the second tile from a tower. */
  tiles: readonly TileKind[];
  selected: number;
  onSelect: (index: number) => void;
  canAct: boolean;
  /** Nothing is left to place, or the match is over. */
  done: string | null;
  preview: Preview | null;
  /** Why the tile cannot go where somebody has tapped. */
  note: string | null;
  onPlace: () => void;
  onCancel: () => void;
  onInfo: () => void;
  /** Two round towers with ×2 have been reached: which mission pays double? */
  doubling: { picked: string | null; onDouble: () => void; onSkip: () => void } | null;
  /** Another page covers the map. */
  onMap?: () => void;
  /** Closer to the map, or back to all of it. */
  zoom?: { zoomed: boolean; onToggle: () => void };
  /** To glowing spaces that are out of sight. */
  onMore?: () => void;
  /** To the newest tile of somebody else. */
  onLast?: () => void;
}

/** The tile in hand, what it would bring, and the one big button. */
export const RebirthDock: React.FC<DockProps> = ({
  clan, tiles, selected, onSelect, canAct, done, preview, note, onPlace, onCancel, onInfo, doubling, onMap, zoom, onMore, onLast,
}) => {
  const kind = tiles[selected] ?? tiles[0];
  const placing = canAct && !doubling;
  return (
    <section className="rb-dock" data-picked={Boolean(preview) || undefined} data-mine={canAct || undefined} data-many={tiles.length > 1 || undefined} data-doubling={Boolean(doubling) || undefined} aria-label="Your tile">
      <div className="rb-hand" data-glide-spot="hand">
        {tiles.map((tile, i) => (
          <button key={`${tile}-${i}`} type="button" aria-pressed={tiles.length > 1 ? i === selected : undefined} aria-label={tileLabel(tile)} onClick={() => { onSelect(i); onMap?.(); }}>
            <img src={tileArt(clan, tile)} alt="" />
            <span>{SHORT(tile)}</span>
          </button>
        ))}
      </div>
      <div className="rb-dock-text" aria-live="polite">
        {doubling ? <p>{doubling.picked ? `You get double the points when you complete “${irelandMissionById(doubling.picked).title}”.` : 'Choose a mission that you can still complete.'}</p>
          : preview ? (
            <>
              <b aria-label={`${preview.points} points now`}>+{preview.points}<small>now</small></b>
              <ul>{preview.lines.map((line) => <li key={line}>{line}</li>)}</ul>
            </>
          )
          : note ? <p className="is-note">{note}</p>
          : done ? <p>{done}</p>
          : kind && <p>{!canAct && <strong>Your next tile. </strong>}{tileHint(kind)}{tiles.length > 1 && ` The other${tiles.length > 2 ? 's go' : ' one goes'} back into your pile.`}</p>}
      </div>
      <div className="rb-dock-go">
        {doubling ? (
          <>
            <button type="button" className="rb-btn" onClick={doubling.onSkip}>Skip</button>
            <button type="button" className="rb-btn is-go" disabled={!doubling.picked} onClick={doubling.onDouble}>Double this mission</button>
          </>
        ) : preview && kind ? (
          <>
            <button type="button" className="rb-btn is-square" aria-label="Choose another space" onClick={onCancel}><X size={20} /></button>
            <button type="button" className="rb-btn is-square" aria-label="About this space" onClick={onInfo}><Info size={20} /></button>
            <button type="button" className="rb-btn is-go" onClick={onPlace}>Place {SHORT(kind)}</button>
          </>
        ) : (
          <>
            {onLast && <button type="button" className="rb-btn" onClick={onLast}><History size={17} aria-hidden="true" /> Last tile</button>}
            {zoom && (
              <button type="button" className={`rb-btn${onMore && placing ? ' is-square' : ''}`} aria-label={zoom.zoomed ? 'Show the whole map' : 'Look closer'} onClick={zoom.onToggle}>
                {zoom.zoomed ? <Maximize2 size={18} aria-hidden="true" /> : <ZoomIn size={18} aria-hidden="true" />}{!(onMore && placing) && (zoom.zoomed ? 'Whole map' : 'Look closer')}
              </button>
            )}
            {onMap ? <button type="button" className={`rb-btn${placing ? ' is-go' : ''}`} onClick={onMap}><MapIcon size={18} aria-hidden="true" /> {placing ? 'Choose a space' : 'To the map'}</button>
              : placing && onMore && <button type="button" className="rb-btn" onClick={onMore}>More spaces <ChevronRight size={18} aria-hidden="true" /></button>}
          </>
        )}
      </div>
    </section>
  );
};
