import React from 'react';
import { ArrowRightLeft, Check, Flag, Hand, House, PackagePlus, ScrollText } from 'lucide-react';
import { fit } from '../../hub/words';
import { pieceImage } from './HansaBoard';
import type { Mode } from './map';
import { actionButtons, plural, points, standing, usableMarkers, type ActionButton } from './tell';
import type { HansaPlayer, HansaState, PieceType } from './types';

/** Everybody at the table. Pieces come out of here when they go on the map. `counted`: with the points of the final count. */
export const HansaPlayers: React.FC<{ state: HansaState; youId: string | null; actingId: string | null; counted: boolean; onOpen: (id: string) => void }> = ({ state, youId, actingId, counted, onOpen }) => (
  <ul className="ht-players" aria-label="Players">
    {state.players.map((p) => {
      const { rules, offices } = standing(state, p.id);
      const has = (counted && state.finalScores?.find((s) => s.playerId === p.id)?.totalVp) || p.vp;
      const name = p.id === youId ? 'You' : p.name;
      const whose = p.id === youId ? 'your' : `${p.name}’s`;
      return (
        <li key={p.id}>
          <button type="button" data-acting={p.id === actingId || undefined} style={{ ...fit(name), '--c': p.colorHex } as React.CSSProperties} onClick={() => onOpen(p.id)} aria-label={`${name}${p.standIn ? ' (computer standing in)' : p.ai ? ' (computer)' : ''}: ${points(has)}. See ${whose} desk`} title={`See ${whose} desk`}>
            <img src={pieceImage('trader', p.colorId)} alt="" data-glide-spot={`supply-${p.id}`} />
            <b>{name}</b>
            <strong>{has}</strong>
            <small>{p.standIn ? 'computer standing in · ' : p.ai ? 'computer · ' : ''}rules {rules === 1 ? '1 city' : `${rules} cities`} · {offices} connected</small>
          </button>
        </li>
      );
    })}
  </ul>
);

const ICONS: Record<ActionButton['id'], React.FC<{ size?: number; 'aria-hidden'?: boolean | 'true' }>> = {
  place: House, push: Hand, move: ArrowRightLeft, income: PackagePlus, claim: Flag, end: Check, swap: ArrowRightLeft, rivals: ArrowRightLeft,
};

/** A cube or a disc: which one goes on the map? */
export const PieceChoice: React.FC<{ me: HansaPlayer; piece: PieceType | null; onPiece: (piece: PieceType) => void }> = ({ me, piece, onPiece }) => (
  <div className="ht-piece" role="group" aria-label="The piece that you place">
    {([['trader', me.supplyTraders], ['merchant', me.supplyMerchants]] as const).map(([type, have]) => (
      <button key={type} type="button" aria-pressed={piece === type} disabled={piece === null || have === 0} onClick={() => onPiece(type)}>
        <img src={pieceImage(type, me.colorId)} alt="" /> {plural(have, type === 'trader' ? 'cube' : 'disc')}
      </button>
    ))}
  </div>
);

interface HansaDockProps {
  state: HansaState;
  me: HansaPlayer;
  /** An ordinary action is possible now. */
  open: boolean;
  mode: Mode;
  piece: PieceType;
  onPiece: (piece: PieceType) => void;
  onAction: (id: ActionButton['id']) => void;
  onDesk?: () => void;
  numbered: boolean;
}

/** Your pieces, and what you can do with them. */
export const HansaDock: React.FC<HansaDockProps> = ({ state, me, open, mode, piece, onPiece, onAction, onDesk, numbered }) => {
  const usable = usableMarkers(me).length;
  const buttons = actionButtons(state, me);
  const can = (id: ActionButton['id']) => buttons.some((b) => b.id === id && !b.off);
  /** What makes the most sense now. */
  const next = mode !== 'place' ? null : state.actionsRemaining < 1 ? 'end' : can('claim') ? 'claim' : !can('place') && can('income') ? 'income' : null;
  return (
    <section className="ht-dock" data-open={open || undefined} aria-label="What you can do">
      <div className="ht-supply">
        <PieceChoice me={me} piece={open ? piece : null} onPiece={onPiece} />
        {onDesk && (
          <button type="button" className="ht-desk-btn" data-new={(open && usable > 0) || undefined} onClick={onDesk}>
            <ScrollText size={18} aria-hidden="true" /> My desk{open && usable > 0 && <b>{usable} to use</b>}
          </button>
        )}
      </div>
      <div className="ht-actions">
        {buttons.map(({ id, label, sub, off }, i) => {
          const Icon = ICONS[id];
          return (
            <button key={id} type="button" data-id={id} data-next={(open && id === next) || undefined} aria-pressed={id === 'income' || id === 'end' ? undefined : open && mode === id} disabled={!open || off} onClick={() => onAction(id)}>
              <span><Icon size={18} aria-hidden="true" /> {label}{numbered && <kbd>{id === 'end' ? 'E' : i + 1}</kbd>}</span>
              <small>{open ? sub : ' '}</small>
            </button>
          );
        })}
      </div>
    </section>
  );
};
