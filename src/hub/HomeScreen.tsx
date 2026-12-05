import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Compass, Play, Radio, Trash2, Users, Wifi } from 'lucide-react';
import { GAME_REGISTRY, getGameById } from '../games/registry';
import {
  type ActiveRoomSummary,
  deleteOfflineRoom,
  fetchActiveRoomsOrThrow,
  type GameType,
} from './lanSync';
import './HomeScreen.css';

interface HomeScreenProps {
  onSelectGame: (game: GameType, roomId?: string | null) => void;
}

function sameRoomSnapshot(a: ActiveRoomSummary, b: ActiveRoomSummary): boolean {
  return a.roomId === b.roomId && a.instanceId === b.instanceId && a.version === b.version;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({ onSelectGame }) => {
  const [rooms, setRooms] = useState<ActiveRoomSummary[]>([]);
  const [listUnavailable, setListUnavailable] = useState(false);
  const [roomToDelete, setRoomToDelete] = useState<ActiveRoomSummary | null>(null);
  const [deleting, setDeleting] = useState<ActiveRoomSummary | null>(null);
  const [notice, setNotice] = useState('');
  const dialogRef = useRef<HTMLDialogElement>(null);
  const noticeRef = useRef<HTMLDivElement>(null);
  const deleteRequest = useRef<ActiveRoomSummary | null>(null);
  const listRequest = useRef(0);
  const pollTimer = useRef<number | undefined>(undefined);

  const refreshRooms = useCallback(async function refresh() {
    window.clearTimeout(pollTimer.current);
    const request = ++listRequest.current;
    const list = await fetchActiveRoomsOrThrow().catch(() => null);
    if (request !== listRequest.current) return;
    if (list !== null) setRooms(list);
    setListUnavailable(list === null);
    pollTimer.current = window.setTimeout(refresh, 3500);
  }, []);

  useEffect(() => {
    void refreshRooms();
    return () => {
      listRequest.current++;
      window.clearTimeout(pollTimer.current);
      deleteRequest.current = null;
    };
  }, [refreshRooms]);

  const listedRoom = roomToDelete && rooms.find((r) => r.roomId === roomToDelete.roomId);
  const canConfirm = Boolean(
    roomToDelete && listedRoom &&
    listedRoom.connectedClients === 0 && sameRoomSnapshot(roomToDelete, listedRoom)
  );

  useEffect(() => {
    if (!roomToDelete || canConfirm) return;
    const code = roomToDelete.roomId;
    if (!listedRoom) {
      setNotice(`Room ${code} is no longer listed.`);
    } else if (listedRoom.connectedClients > 0) {
      setNotice(`A device is now online in room ${code}. Deletion canceled.`);
    } else {
      setNotice(`Room ${code} changed. Review the room before deleting it.`);
    }
    setRoomToDelete(null);
  }, [roomToDelete, listedRoom, canConfirm]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!roomToDelete || !dialog) return;
    const opener = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (opener instanceof HTMLButtonElement && (!opener.isConnected || opener.disabled)) {
        noticeRef.current?.focus();
      }
    };
  }, [roomToDelete]);

  const confirmDelete = async () => {
    if (!roomToDelete || !canConfirm || deleteRequest.current) return;
    const room = roomToDelete;
    deleteRequest.current = room;
    setDeleting(room);
    setRoomToDelete(null);
    setNotice(`Deleting room ${room.roomId}…`);
    const { error } = await deleteOfflineRoom(room);
    if (deleteRequest.current !== room) return;
    deleteRequest.current = null;
    setDeleting(null);
    if (error) {
      setNotice(`Room ${room.roomId} — ${error}`);
    } else {
      setRooms((current) => current.filter((r) => !sameRoomSnapshot(r, room)));
      setNotice(`Deleted room ${room.roomId} and its saved match.`);
    }
    void refreshRooms();
  };

  return (
    <div className="setup-screen">
      <div className="setup-container" style={{ maxWidth: 1020 }}>
        <div className="setup-hero" style={{ marginBottom: 26 }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              padding: '4px 12px',
              borderRadius: 99,
              background: 'rgba(232, 193, 112, 0.14)',
              border: '1px solid rgba(232, 193, 112, 0.4)',
              color: 'var(--gold-bright)',
              fontSize: 11.5,
              fontWeight: 700,
              letterSpacing: '0.1em',
              marginBottom: 10,
            }}
          >
            <Compass size={13} /> LAN TABLETOP ARCADE
          </div>
          <h1 style={{ fontSize: 42 }}>BOARD GAME HUB</h1>
          <p style={{ fontSize: 15 }}>
            Choose a board game to play solo, local pass-and-play, or live across devices on your network.
          </p>
        </div>

        {rooms.length > 0 && (
          <section
            aria-labelledby="lan-rooms-title"
            className="dash-card-panel"
            style={{
              marginBottom: 22,
              padding: '14px 18px',
              borderColor: 'rgba(52, 211, 153, 0.55)',
              background: 'rgba(6, 78, 59, 0.24)',
            }}
          >
            <h2
              id="lan-rooms-title"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                fontSize: 12,
                fontWeight: 700,
                color: '#6ee7b7',
                letterSpacing: '0.07em',
                margin: '0 0 10px',
                fontFamily: 'inherit',
              }}
            >
              <Radio size={15} aria-hidden="true" /> LAN ROOMS ON YOUR NETWORK
            </h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {rooms.map((r) => {
                const mod = getGameById(r.gameType);
                const gameBadge = mod?.shortBadge ?? r.gameType.toUpperCase();
                const badgeBg = mod?.badgeBg ?? 'rgba(148, 163, 184, 0.22)';
                const badgeColor = mod?.badgeColor ?? '#cbd5e1';
                const turnLabel = mod?.turnLabel ?? 'Turn';
                const sep = mod?.playersSeparator ?? ', ';
                const isDeleting = deleting !== null && sameRoomSnapshot(r, deleting);

                return (
                  <div
                    key={`${r.roomId}/${r.instanceId}`}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      flexWrap: 'wrap',
                      padding: '10px 14px',
                      borderRadius: 9,
                      background: 'rgba(9, 17, 26, 0.72)',
                      border: '1px solid rgba(52, 211, 153, 0.3)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 800,
                          padding: '2px 8px',
                          borderRadius: 5,
                          background: badgeBg,
                          color: badgeColor,
                        }}
                      >
                        {gameBadge}
                      </span>
                      <strong style={{ color: 'var(--gold-bright)', letterSpacing: '0.05em' }}>
                        ROOM: {r.roomId}
                      </strong>
                      <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                        {r.phase === 'lobby'
                          ? 'Lobby Open'
                          : `${turnLabel} ${r.turn}`}{' '}
                        • {r.playersSummary.join(sep)}
                      </span>
                      <span style={{
                        fontSize: 11,
                        color: r.connectedClients ? '#6ee7b7' : 'var(--text-secondary)',
                        fontWeight: 700,
                      }}>
                        ({r.connectedClients} online)
                      </span>
                    </div>
                    <div className="lan-room-actions">
                      <button
                        type="button"
                        className="btn btn-success btn-sm"
                        disabled={isDeleting && r.connectedClients === 0}
                        onClick={() => onSelectGame(r.gameType, r.roomId)}
                      >
                        <Wifi size={13} aria-hidden="true" />
                        {r.phase === 'lobby' ? 'Join Lobby' : 'Join Match'}
                      </button>
                      {r.connectedClients === 0 && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          aria-label={`Delete room ${r.roomId}`}
                          aria-haspopup="dialog"
                          disabled={!!deleting}
                          onClick={() => {
                            setNotice('');
                            setRoomToDelete(r);
                          }}
                        >
                          <Trash2 size={13} aria-hidden="true" />
                          {isDeleting ? 'Deleting…' : 'Delete room'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        <div className="lan-room-notice" role="status" aria-atomic="true" tabIndex={-1} ref={noticeRef}>
          {notice && <p>{notice}</p>}
          {listUnavailable && <p>Could not refresh LAN rooms. Retrying…</p>}
        </div>

        <dialog
          ref={dialogRef}
          className="modal-card room-delete-dialog"
          aria-labelledby="room-delete-title"
          aria-describedby="room-delete-description"
          onCancel={(event) => {
            event.preventDefault();
            setRoomToDelete(null);
          }}
        >
          <h2 id="room-delete-title" className="modal-title">Delete room {roomToDelete?.roomId}?</h2>
          <p id="room-delete-description" className="modal-subtitle">
            This permanently removes the LAN room and its saved match for everyone.
          </p>
          <div className="lan-room-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setRoomToDelete(null)}>
              Cancel
            </button>
            <button type="button" className="btn btn-danger" disabled={!canConfirm} onClick={confirmDelete}>
              Delete room
            </button>
          </div>
        </dialog>

        {/* Registry-Driven Game Cards Grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
            gap: 18,
          }}
        >
          {GAME_REGISTRY.map((game) => {
            const Icon = game.icon;
            return (
              <div
                key={game.id}
                className="setup-player-card"
                style={{
                  padding: 22,
                  borderColor: game.cardBorder,
                  background: game.cardGradient,
                  gap: 14,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      fontSize: 11,
                      fontWeight: 800,
                      padding: '3px 9px',
                      borderRadius: 99,
                      background: game.badgeBg,
                      color: game.badgeColor,
                    }}
                  >
                    <Icon size={12} /> {game.category}
                  </span>
                  <span
                    style={{
                      fontSize: 12,
                      color: 'var(--text-muted)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                    }}
                  >
                    <Users size={13} /> {game.playersLabel}
                  </span>
                </div>

                <div>
                  <h2
                    className="font-display"
                    style={{ margin: '0 0 6px', fontSize: 26, color: game.titleColor }}
                  >
                    {game.name}
                  </h2>
                  <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    {game.description}
                  </p>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, fontSize: 11.5, color: 'var(--text-muted)' }}>
                  {game.features.map((feat) => (
                    <span key={feat} className="metric-chip">
                      {feat}
                    </span>
                  ))}
                </div>

                <button
                  type="button"
                  className={`btn ${game.ctaClass}`}
                  style={{ marginTop: 'auto', padding: '11px 18px', fontSize: 14.5 }}
                  onClick={() => onSelectGame(game.id, null)}
                >
                  {game.id === 'spirit-island' ? <Play size={15} /> : <Icon size={15} />}{' '}
                  {game.ctaLabel}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
