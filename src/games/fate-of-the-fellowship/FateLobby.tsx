import React, { useState } from 'react';
import { Check, Eye, Flame, Link2, LogOut, UserPlus, X } from 'lucide-react';
import { copyTextToClipboard } from '../../hub/clipboard';
import { buildRoomInviteUrl } from '../../hub/lanNetwork';
import type { LobbyMember, LobbyState } from '../../hub/lanSync';
import { QrCode } from '../../hub/QrCode';
import { FOTF_ASSETS } from './assets';
import { CHARACTERS } from './data';
import type { CharacterId, FateGameState } from './types';

export interface LanSeatPlan {
  name: string;
  isAi: boolean;
  characterIds: CharacterId[];
}

/** Reads the seat plan the host published to the lobby, if it looks right. */
export function readLobbyPlan(lobby: LobbyState | null): LanSeatPlan[] | null {
  const seats = lobby?.settings?.seats;
  if (!Array.isArray(seats) || seats.length === 0) return null;
  const ok = seats.every(
    (s) => s && typeof s.name === 'string' && Array.isArray(s.characterIds) && s.characterIds.every((c: unknown) => typeof c === 'string' && c in CHARACTERS)
  );
  return ok ? (seats as LanSeatPlan[]) : null;
}

/**
 * Who takes each seat when the host begins: the people in the room in the order they joined
 * (the host first), then AI companions for the seats nobody took. Extra people watch.
 */
export function assignLanSeats(plan: LanSeatPlan[], members: LobbyMember[]) {
  const seats = plan.map((seat, i) => {
    const member = members[i];
    return member ? { ...seat, name: member.name.trim() || seat.name, isAi: false } : { ...seat, isAi: true };
  });
  const owners: Record<string, string> = {};
  members.slice(0, plan.length).forEach((m, i) => {
    owners[String(i)] = m.clientId;
  });
  return { seats, owners, watchers: members.slice(plan.length) };
}

const HeroFaces: React.FC<{ ids: CharacterId[] }> = ({ ids }) => (
  <span className="fotf-lobby-heroes">
    {ids.map((cid) => (
      <img key={cid} src={FOTF_ASSETS.portraits[cid]} alt={CHARACTERS[cid].name} title={CHARACTERS[cid].name} />
    ))}
  </span>
);

const heroNames = (ids: CharacterId[]) => ids.map((cid) => CHARACTERS[cid].name).join(', ');

/** The room card: invite link and QR code, your name, and who takes which seat. */
export const FateLobbyCard: React.FC<{
  roomId: string;
  lobby: LobbyState;
  clientId: string;
  isHost: boolean;
  connected: boolean;
  plan: LanSeatPlan[] | null;
  difficultyLabel: string | null;
  error: string | null;
  onRename: (name: string) => void;
  /** Host only: remove someone who left without leaving the room, so their seat frees up. */
  onKick?: (clientId: string) => void;
  onStart: () => void;
  onLeave: () => void;
}> = ({ roomId, lobby, clientId, isHost, connected, plan, difficultyLabel, error, onRename, onKick, onStart, onLeave }) => {
  const me = lobby.members.find((m) => m.clientId === clientId) ?? null;
  const host = lobby.members.find((m) => m.clientId === lobby.hostClientId) ?? null;
  const [draft, setDraft] = useState<string | null>(null);
  const [linkCopyState, setLinkCopyState] = useState<'copied' | 'failed' | null>(null);
  const url = buildRoomInviteUrl();
  const assigned = plan ? assignLanSeats(plan, lobby.members) : null;

  const commitName = () => {
    const next = (draft ?? '').trim().slice(0, 24);
    setDraft(null);
    if (next && next !== me?.name) onRename(next);
  };

  const copyLink = async () => {
    const ok = await copyTextToClipboard(url);
    setLinkCopyState(ok ? 'copied' : 'failed');
    window.setTimeout(() => setLinkCopyState(null), 2200);
  };

  return (
    <section className="fotf-setup-card fotf-lobby" aria-label={`Online room ${roomId}`}>
      <div className="fotf-lobby-head">
        <h3>Online Room {roomId}</h3>
        <span className={`fotf-lobby-status${connected ? ' is-on' : ''}`}>
          {connected ? `${lobby.members.length} in the room` : 'Connecting…'}
        </span>
      </div>

      <div className="fotf-lobby-invite">
        <QrCode value={url} size={128} label="Scan to join this room" className="fotf-lobby-qr" />
        <div className="fotf-lobby-invite-text">
          <p>Friends open this link, or scan the code, to join. Everyone plays on their own screen.</p>
          <div className="fotf-lobby-link">
            <input readOnly value={url} aria-label="Room invite link" onFocus={(e) => e.target.select()} />
            <button type="button" className="fotf-btn-secondary" onClick={copyLink} aria-label="Copy room link">
              {linkCopyState === 'copied' ? <Check size={15} /> : <Link2 size={15} />} {linkCopyState === 'copied' ? 'Copied' : linkCopyState === 'failed' ? 'Copy failed' : 'Copy'}
            </button>
          </div>
        </div>
      </div>

      {me && (
        <label className="fotf-lobby-name">
          <span>Your name</span>
          <input
            type="text"
            maxLength={24}
            value={draft ?? me.name}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commitName}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
            }}
          />
        </label>
      )}

      {assigned ? (
        <ol className="fotf-lobby-seats" aria-label="Seats">
          {assigned.seats.map((seat, i) => {
            const member = lobby.members[i];
            const tags = member
              ? [member.clientId === lobby.hostClientId ? 'host' : null, member.clientId === clientId ? 'you' : null].filter(Boolean).join(' · ')
              : '';
            return (
              <li key={i} className={member ? 'is-human' : 'is-ai'}>
                <span className="fotf-lobby-seat-no">Seat {i + 1}</span>
                <HeroFaces ids={seat.characterIds} />
                <span className="fotf-lobby-who">
                  <strong>{member ? member.name : 'AI companion'}</strong>
                  <small>{member ? (tags ? `${tags} · ` : '') + heroNames(seat.characterIds) : `Until someone joins · ${heroNames(seat.characterIds)}`}</small>
                </span>
                {member && onKick && member.clientId !== clientId && (
                  <button
                    type="button"
                    className="fotf-btn-ghost fotf-lobby-kick"
                    aria-label={`Remove ${member.name} from the room`}
                    title={`Remove ${member.name} from the room`}
                    onClick={() => onKick(member.clientId)}
                  >
                    <X size={15} />
                  </button>
                )}
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="fotf-lobby-note">The host is still choosing the fellowship.</p>
      )}

      {assigned && assigned.watchers.length > 0 && (
        <p className="fotf-lobby-note">
          {assigned.watchers.map((w) => w.name).join(', ')} will watch: this fellowship has{' '}
          {plan!.length === 1 ? 'one seat' : `${plan!.length} seats`}.{' '}
          {isHost ? 'Pick a bigger fellowship above to give everyone a seat.' : 'The host can pick a bigger fellowship.'}
        </p>
      )}
      {difficultyLabel && <p className="fotf-lobby-note">Difficulty: {difficultyLabel}</p>}

      <div className="fotf-lobby-actions">
        {isHost ? (
          <button type="button" className="fotf-btn-primary fotf-start-btn" onClick={onStart} disabled={!assigned}>
            <Flame size={17} /> Begin the Quest Online
          </button>
        ) : (
          <p className="fotf-lobby-wait" role="status">
            Waiting for {host?.name ?? 'the host'} to begin the quest…
          </p>
        )}
        <button type="button" className="fotf-btn-ghost" onClick={onLeave}>
          <LogOut size={15} /> Leave room
        </button>
      </div>
      {error && <span className="fotf-text-danger">{error}</span>}
    </section>
  );
};

/** Shown to someone in a running room who has no seat: take one, rejoin your own, or just watch. */
export const FateSeatDialog: React.FC<{
  state: FateGameState;
  roomId: string;
  lobby: LobbyState | null;
  seatOwners: Record<string, string>;
  onClaim: (seatIdx: number) => void;
  onWatch: () => void;
}> = ({ state, roomId, lobby, seatOwners, onClaim, onWatch }) => (
  <div className="fotf-seat-backdrop">
    <div className="fotf-seat-dialog" role="dialog" aria-modal="true" aria-labelledby="fotf-seat-title">
      <h2 id="fotf-seat-title">Take a Seat in Room {roomId}</h2>
      <p>This quest has already begun. Pick the seat you play, or just watch.</p>
      <ul className="fotf-lobby-seats">
        {state.players.map((seat, i) => {
          const owner = seatOwners[String(i)];
          const ownerName = owner ? lobby?.members.find((m) => m.clientId === owner)?.name : null;
          const label = seat.isAi ? 'Take over from the AI' : owner ? `I'm ${ownerName ?? seat.name}: rejoin` : 'Take this seat';
          return (
            <li key={i} className={seat.isAi ? 'is-ai' : 'is-human'}>
              <span className="fotf-lobby-seat-no">Seat {i + 1}</span>
              <HeroFaces ids={seat.characterIds} />
              <span className="fotf-lobby-who">
                <strong>{seat.isAi ? `${seat.name} (AI)` : seat.name}</strong>
                <small>{heroNames(seat.characterIds)}</small>
              </span>
              <button type="button" className="fotf-btn-secondary" onClick={() => onClaim(i)}>
                <UserPlus size={15} /> {label}
              </button>
            </li>
          );
        })}
      </ul>
      <button type="button" className="fotf-btn-ghost" onClick={onWatch} aria-label="Close and just watch">
        <Eye size={15} /> Just watch
      </button>
    </div>
  </div>
);
