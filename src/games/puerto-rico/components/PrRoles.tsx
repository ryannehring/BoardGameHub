import React, { useRef } from 'react';
import { ROLES } from '../data';
import { coins, pickText } from '../tell';
import type { PuertoRicoState, RoleId } from '../types';
import { CoinIcon, RoleArt, usePieces } from './PrBits';

/** Who picked which role in this round. */
export const pickedBy = ({ events, round }: PuertoRicoState): Partial<Record<RoleId, number>> => (
  Object.fromEntries((events ?? []).flatMap((e) => (e.kind === 'role' && e.round === round ? [[e.role, e.player]] : [])))
);

interface PrRolesProps {
  state: PuertoRicoState;
  /** This player picks one now. */
  picking: boolean;
  nameOf: (seat: number) => string;
  onOpen: (role: RoleId) => void;
  /** While the table is laid out. */
  dealt: (index: number) => { className: string; style?: React.CSSProperties };
}

/** The role cards. Each one says first what everybody does, and then what the person who picks it gets. */
export const PrRoles: React.FC<PrRolesProps> = ({ state, picking, nameOf, onOpen, dealt }) => {
  const root = useRef<HTMLOListElement>(null);
  usePieces(root, `${state.seed}`);
  const by = pickedBy(state);
  return (
    <ol className="pr-roles" ref={root} data-pick={picking || undefined}>
      {state.rolesInGame.map((id, i) => {
        const { name, actionSummary } = ROLES[id];
        const free = state.availableRoles.includes(id);
        const now = state.activeRole === id;
        const picker = by[id];
        const { className, style } = dealt(i);
        return (
          <li key={id} className={className} style={style}>
            <button type="button" className="pr-role" data-free={free || undefined} data-now={now || undefined} onClick={() => onOpen(id)}>
              <RoleArt id={id} />
              <span>
                <strong>{name}</strong>
                {(now || !free) && <small className="pr-role-by">{picker === undefined ? 'Used in this round' : `${nameOf(picker)} picked it`}</small>}
                {(now || free) && <small>{actionSummary}</small>}
                {free && <small className="is-you">{pickText(id)}</small>}
              </span>
            </button>
            {state.roleDoubloons[id] > 0 && (
              <span className="pr-role-coins" role="img" aria-label={`${coins(state.roleDoubloons[id])} for whoever picks it`}>
                {Array.from({ length: state.roleDoubloons[id] }, (_, n) => <span key={n} data-glide={`${id}-${n}`}><CoinIcon /></span>)}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
};
