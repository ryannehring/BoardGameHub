import React from 'react';
import { X } from 'lucide-react';
import { TurnCall } from './partyCoach';
import { TableDialog } from './TableDialog';
import './partyLobby.css';

/** A plain pop-up in the colors of a party game. */
export const PartyDialog: React.FC<{ title: string; onClose: () => void; maxWidth?: number; className?: string; children: React.ReactNode }> = ({
  title, onClose, maxWidth = 560, className = '', children,
}) => (
  <TableDialog label={title} onDismiss={onClose} maxWidth={maxWidth} className={`bgh-dialog pl-dialog ${className}`.trim()}>
    <header className="pl-dialog-top"><h2>{title}</h2><button type="button" className="pl-btn is-quiet" onClick={onClose} aria-label={`Close: ${title}`}><X size={20} /></button></header>
    <TurnCall onBack={onClose} />
    <div className="pl-dialog-body">{children}</div>
  </TableDialog>
);

/** Asks first: one slip of the thumb must not take somebody out of a running game. */
export const LeaveDialog: React.FC<{
  roomId: string | null;
  onLeave: () => void;
  /** For whoever hosts: ends the match and opens the waiting room again. */
  onReopen?: () => void;
  onClose: () => void;
}> = ({ roomId, onLeave, onReopen, onClose }) => (
  <PartyDialog title={roomId && !onReopen ? 'Leave the game?' : 'Stop this game?'} onClose={onClose}>
    <p>{onReopen ? 'Everybody goes back to the waiting room. New players can join there, and others can leave.' : roomId ? `The others play on. You can come back to your seat with the code ${roomId}.` : 'This game will be gone.'}</p>
    <div className="pl-two">
      <button type="button" className="pl-btn" onClick={onClose}>Keep playing</button>
      <button type="button" className="pl-btn is-go" onClick={onReopen ?? onLeave}>{onReopen ? 'Stop the game' : roomId ? 'Leave' : 'Stop'}</button>
    </div>
    {onReopen && <button type="button" className="pl-btn is-quiet" onClick={onLeave}>Leave the room for good</button>}
  </PartyDialog>
);

export interface MissingSeat { id: string; name: string; away: boolean; /** What the button says, if this is no player */ action?: string }

/** Somebody has gone home, and the game waits for them. The computer plays for them until they are back. */
export const MissingDialog: React.FC<{
  /** Players the game is waiting for right now. */
  seats: readonly MissingSeat[];
  /** It is this player's own turn. */
  mine?: boolean;
  /** Even whether anybody is still choosing would give something away. So it always says the same, and only offers to move on. */
  secret?: boolean;
  /** The game has waited for a good while. Before that, only a phone that is gone can be stood in for. */
  waited: boolean;
  /** Why this player may not decide it. */
  blocked?: string | null;
  onStandIn: (ids: readonly string[]) => void;
  onClose: () => void;
}> = ({ seats, mine, secret, waited, blocked, onStandIn, onClose }) => {
  const players = seats.filter((s) => !s.action);
  const open = players.filter((s) => s.away || waited);
  const choose = (gone: readonly MissingSeat[]) => {
    onStandIn(gone.map((s) => s.id));
    // Others may be missing as well: the list stays until nobody holds up the game any more.
    if (secret || players.every((s) => gone.includes(s))) onClose();
  };
  return (
    <PartyDialog title="Is somebody missing?" onClose={onClose}>
      {secret && !waited ? (
        <p>This is a secret moment, so nobody can see who is still choosing. Give them a little more time.</p>
      ) : secret ? (
        <>
          <p>If somebody has left the game, the computer can choose for them this time. Nobody finds out who it was.</p>
          <button type="button" className="pl-btn" onClick={() => choose(seats.slice(0, 1))}>Let the computer choose</button>
        </>
      ) : seats.length === 0 ? <p>{mine ? 'No. It is your turn, and the others are waiting for you.' : 'The game isn’t waiting for anybody right now.'}</p> : blocked ? <p>{blocked}</p> : (
        <>
          <p>{players.length === 0 ? 'If they have gone home, the game can carry on without them.' : `The game is waiting for ${players.length === 1 ? 'one player' : `${players.length} players`}. If somebody has left, the computer can play for them until they are back.`}</p>
          <ul className="pl-missing">
            {seats.map((s) => (
              <li key={s.id}>
                <span><b>{s.name}</b><small>{s.away ? 'Phone is asleep or offline' : waited ? 'Is taking very long' : 'May still be thinking. Ask them!'}</small></span>
                {(s.away || waited) && <button type="button" className="pl-btn" onClick={() => choose([s])}>{s.action ?? `Play on without ${s.name}`}</button>}
              </li>
            ))}
          </ul>
          {open.length > 1 && <button type="button" className="pl-btn is-go" onClick={() => choose(open)}>Play on without {open.length === 2 ? 'both' : `all ${open.length}`}</button>}
        </>
      )}
    </PartyDialog>
  );
};
