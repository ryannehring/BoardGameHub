import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  Cpu,
  Layers,
  Play,
  Radio,
  Search,
  Smartphone,
  Sparkles,
  Trash2,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import { GAME_REGISTRY, getGameById } from '../games/registry';
import {
  type ActiveRoomSummary,
  deleteOfflineRoom,
  fetchActiveRoomsOrThrow,
  fetchRoomState,
  type GameType,
  sanitizeRoomCode,
} from './lanSync';
import type { JackboxViewMode } from './lanNetwork';
import { getPublicUrl } from './publicUrl';
import type { GameGenreGroup } from './types';
import './HomeScreen.css';

interface HomeScreenProps {
  onSelectGame: (game: GameType, roomId?: string | null, view?: JackboxViewMode | null) => void;
}

const GENRE_FILTERS: { id: 'all' | GameGenreGroup; label: string }[] = [
  { id: 'all', label: 'All Games' },
  { id: 'euro', label: 'Euro Strategy' },
  { id: 'deckbuilder', label: 'Deckbuilders' },
  { id: 'tactical', label: 'Tactical & Skirmish' },
  { id: 'coop', label: 'Co-op' },
  { id: 'party', label: 'Social & Party' },
];

function sameRoomSnapshot(a: ActiveRoomSummary, b: ActiveRoomSummary): boolean {
  return a.roomId === b.roomId && a.instanceId === b.instanceId && a.version === b.version;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({ onSelectGame }) => {
  const publicUrl = getPublicUrl();
  const [rooms, setRooms] = useState<ActiveRoomSummary[]>([]);
  const [listUnavailable, setListUnavailable] = useState(false);
  const [roomToDelete, setRoomToDelete] = useState<ActiveRoomSummary | null>(null);
  const [deleting, setDeleting] = useState<ActiveRoomSummary | null>(null);
  const [notice, setNotice] = useState('');
  const [genreFilter, setGenreFilter] = useState<'all' | GameGenreGroup>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showArchitecture, setShowArchitecture] = useState(false);
  const [phoneRoomCode, setPhoneRoomCode] = useState('');
  const [joiningPhone, setJoiningPhone] = useState(false);

  const handleQuickJoinPhone = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = sanitizeRoomCode(phoneRoomCode);
    if (!phoneRoomCode.trim()) return;
    setJoiningPhone(true);
    const snap = await fetchRoomState(code);
    setJoiningPhone(false);
    if (!snap) {
      setNotice(`Room ${code} was not found on this network.`);
      return;
    }
    onSelectGame(snap.gameType, snap.roomId, 'phone');
  };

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
    roomToDelete &&
      listedRoom &&
      listedRoom.connectedClients === 0 &&
      sameRoomSnapshot(roomToDelete, listedRoom)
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

  const filteredGames = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return GAME_REGISTRY.filter((g) => {
      if (genreFilter !== 'all' && g.genreGroup !== genreFilter) return false;
      if (!q) return true;
      const hay = `${g.name} ${g.category} ${g.description} ${g.features.join(' ')}`.toLowerCase();
      return hay.includes(q);
    });
  }, [genreFilter, searchQuery]);

  return (
    <div className="hub-home-shell">
      <div className="hub-home-container">
        {/* DELUXE TABLETOP HERO BANNER */}
        <header className="hub-hero-banner">
          <div className="hub-hero-top">
            <div>
              <div className="hub-hero-eyebrow">
                <Compass size={13} /> {publicUrl ? 'ONLINE' : 'LAN'} TABLETOP ARCADE • {GAME_REGISTRY.length} GAMES READY
              </div>
              <h1 className="font-display hub-hero-title">BOARD GAME HUB</h1>
              <p className="hub-hero-sub">
                {publicUrl ? (
                  <>
                    Share the table passcode separately from this link.<br />
                    <a className="hub-public-url" href={publicUrl}>{publicUrl}</a>
                  </>
                ) : (
                  'Pick a box from the shelf to play solo against tactical AI, local pass-and-play, or live across devices on your network.'
                )}
              </p>
            </div>

            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <form
                onSubmit={handleQuickJoinPhone}
                style={{ display: 'flex', gap: 6, alignItems: 'center' }}
                aria-label="Join a TV room on your phone"
              >
                <input
                  type="text"
                  maxLength={8}
                  value={phoneRoomCode}
                  onChange={(e) => setPhoneRoomCode(e.target.value.toUpperCase())}
                  placeholder="Room Code"
                  aria-label="Room code to join on phone"
                  style={{
                    width: 108,
                    padding: '6px 10px',
                    borderRadius: 8,
                    border: '1px solid rgba(255,255,255,0.2)',
                    background: 'rgba(10, 14, 24, 0.85)',
                    color: '#fff',
                    fontSize: 12.5,
                    fontWeight: 700,
                    letterSpacing: '0.08em',
                  }}
                />
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={joiningPhone || !phoneRoomCode.trim()}
                  title="Join a projected TV room from your phone"
                >
                  <Smartphone size={14} /> {joiningPhone ? 'Joining…' : 'Join on Phone'}
                </button>
              </form>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setShowArchitecture(true)}
                title="View how each game is built and how shared Hub resources optimize the app"
              >
                <Layers size={14} /> How Games Are Built
              </button>
            </div>
          </div>

          {/* Filter Pills + Search */}
          <div className="hub-hero-stats">
            <div className="hub-filter-bar" role="tablist" aria-label="Filter games by genre">
              {GENRE_FILTERS.map((f) => {
                const count =
                  f.id === 'all'
                    ? GAME_REGISTRY.length
                    : GAME_REGISTRY.filter((g) => g.genreGroup === f.id).length;
                if (f.id !== 'all' && count === 0) return null;
                return (
                  <button
                    key={f.id}
                    type="button"
                    role="tab"
                    aria-selected={genreFilter === f.id}
                    className={`hub-filter-pill${genreFilter === f.id ? ' is-active' : ''}`}
                    onClick={() => setGenreFilter(f.id)}
                  >
                    {f.label} <span style={{ opacity: 0.72, fontSize: 10.5 }}>({count})</span>
                  </button>
                );
              })}
            </div>

            <div className="hub-search-wrap">
              <Search
                size={14}
                style={{
                  position: 'absolute',
                  left: 11,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: '#94a3b8',
                  pointerEvents: 'none',
                }}
              />
              <input
                type="search"
                className="hub-search-input"
                placeholder="Search games or mechanics…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Search games"
              />
            </div>
          </div>
        </header>

        {/* ACTIVE LAN ROOMS BAR */}
        {rooms.length > 0 && (
          <section
            aria-labelledby="lan-rooms-title"
            className="dash-card-panel"
            style={{
              marginBottom: 20,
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
              <Radio size={15} aria-hidden="true" /> {publicUrl ? 'ROOMS ON THIS TABLE' : 'LAN ROOMS ON YOUR NETWORK'}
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
                        {r.phase === 'lobby' ? 'Lobby Open' : `${turnLabel} ${r.turn}`} •{' '}
                        {r.playersSummary.join(sep)}
                      </span>
                      <span
                        style={{
                          fontSize: 11,
                          color: r.connectedClients ? '#6ee7b7' : 'var(--text-secondary)',
                          fontWeight: 700,
                        }}
                      >
                        ({r.connectedClients} online)
                      </span>
                    </div>
                    <div className="lan-room-actions">
                      {r.gameType === 'blood-on-the-clocktower' && (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={isDeleting && r.connectedClients === 0}
                          onClick={() => onSelectGame(r.gameType, r.roomId, 'phone')}
                        >
                          <Smartphone size={13} aria-hidden="true" />
                          Join on Phone
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-success btn-sm"
                        disabled={isDeleting && r.connectedClients === 0}
                        onClick={() =>
                          onSelectGame(
                            r.gameType,
                            r.roomId,
                            r.gameType === 'blood-on-the-clocktower' ? 'screen' : null
                          )
                        }
                      >
                        <Wifi size={13} aria-hidden="true" />
                        {r.gameType === 'blood-on-the-clocktower'
                          ? 'Open TV Board'
                          : r.phase === 'lobby'
                          ? 'Join Lobby'
                          : 'Join Match'}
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
          <h2 id="room-delete-title" className="modal-title">
            Delete room {roomToDelete?.roomId}?
          </h2>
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

        {/* ILLUSTRATED GAME SHELF GRID */}
        {filteredGames.length === 0 ? (
          <div className="dash-card-panel" style={{ padding: 32, textAlign: 'center', color: '#94a3b8' }}>
            No games match “{searchQuery}”.{' '}
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setSearchQuery('');
                setGenreFilter('all');
              }}
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="hub-games-grid">
            {filteredGames.map((game) => {
              const Icon = game.icon;
              return (
                <article
                  key={game.id}
                  className="hub-game-card"
                  style={{
                    borderColor: game.cardBorder,
                    background: game.cardGradient,
                  }}
                >
                  {/* Visual Cover Banner */}
                  <div
                    className="hub-card-media"
                    onClick={() => onSelectGame(game.id, null)}
                    style={{ cursor: 'pointer' }}
                  >
                    {game.coverImage && (
                      <img
                        src={game.coverImage}
                        alt={`${game.name} tabletop preview`}
                        loading="lazy"
                        decoding="async"
                      />
                    )}
                    <div className="hub-card-media-scrim">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                            fontSize: 10.5,
                            fontWeight: 800,
                            padding: '3px 9px',
                            borderRadius: 99,
                            background: 'rgba(9, 17, 26, 0.85)',
                            border: `1px solid ${game.cardBorder}`,
                            color: game.badgeColor,
                          }}
                        >
                          <Icon size={11} /> {game.category}
                        </span>
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 700,
                            padding: '3px 8px',
                            borderRadius: 99,
                            background: 'rgba(9, 17, 26, 0.85)',
                            color: '#e2e8f0',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                          }}
                        >
                          <Users size={11} /> {game.playersLabel}
                        </span>
                      </div>

                      <h2
                        className="font-display"
                        style={{
                          margin: 0,
                          fontSize: 24,
                          color: game.titleColor,
                          textShadow: '0 2px 10px rgba(0, 0, 0, 0.92)',
                        }}
                      >
                        {game.name}
                      </h2>
                    </div>
                  </div>

                  {/* Card Body */}
                  <div className="hub-card-body">
                    <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                      {game.description}
                    </p>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, fontSize: 11 }}>
                      {game.features.map((feat) => (
                        <span key={feat} className="metric-chip">
                          {feat}
                        </span>
                      ))}
                    </div>

                    {game.architectureSummary && (
                      <div className="hub-card-arch">
                        <Cpu size={11} color="#7dd3fc" style={{ flexShrink: 0 }} />
                        <span>{game.architectureSummary}</span>
                      </div>
                    )}

                    <button
                      type="button"
                      className={`btn ${game.ctaClass}`}
                      style={{ marginTop: 'auto', padding: '11px 18px', fontSize: 14 }}
                      onClick={() => onSelectGame(game.id, null)}
                    >
                      {game.id === 'spirit-island' ? <Play size={15} /> : <Icon size={15} />}{' '}
                      {game.ctaLabel}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* HUB ARCHITECTURE & RESOURCE OPTIMIZATION MODAL */}
      {showArchitecture && (
        <div className="modal-backdrop" onClick={() => setShowArchitecture(false)}>
          <div
            className="modal-card"
            style={{ maxWidth: 740, maxHeight: '86vh', overflowY: 'auto' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <h2 className="modal-title" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Sparkles size={18} color="#fde047" /> Board Game Hub — Architecture &amp; Optimization
              </h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowArchitecture(false)}>
                <X size={15} />
              </button>
            </div>
            <p className="modal-subtitle" style={{ marginTop: 0 }}>
              Every game is a lazy-loaded module (`React.lazy`) registered in `src/games/registry.ts` that shares a unified Hub core (`GameMenu`, `lanSync`, `useRoomMoves`, `useLanRoom`, `RollingDie`, `BattleEffects`, and `random`).
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {GAME_REGISTRY.map((g) => (
                <div
                  key={g.id}
                  className="dash-card-panel"
                  style={{
                    padding: '10px 14px',
                    borderColor: g.cardBorder,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 10,
                    flexWrap: 'wrap',
                  }}
                >
                  <div>
                    <strong style={{ color: g.titleColor, fontSize: 14 }}>{g.name}</strong>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                      {g.architectureSummary || g.category}
                    </div>
                  </div>
                  <span className="metric-chip" style={{ fontSize: 10.5 }}>
                    {g.maxPlayers}P Max • {g.turnLabel}s
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
