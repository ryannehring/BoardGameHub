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
  Tv,
  Users,
  X,
} from 'lucide-react';
import { GAME_REGISTRY, getGameById } from '../games/registry';
import {
  type ActiveRoomSummary,
  deleteOfflineRoom,
  fetchActiveRoomsOrThrow,
  fetchRoomState,
  type GameType,
  placeHere,
  sanitizeRoomCode,
} from './lanSync';
import type { JackboxViewMode } from './lanNetwork';
import { getPublicUrl } from './publicUrl';
import { PlayFullScreen } from './PlayFullScreen';
import { savedPlayerName } from './saved';
import { useIsTouch } from './useViewport';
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

/** Rooms with one shared screen, joined from phones. */
const hasSharedBoard = (room: ActiveRoomSummary) =>
  room.gameType === 'blood-on-the-clocktower' ||
  room.gameType === 'feed-the-kraken' ||
  Boolean(room.hostAsDisplay);

/** Long enough for a dinner break, short enough to forget last week's match. */
const HALF_A_DAY = 12 * 60 * 60 * 1000;

/** The way back for whoever closed the tab, or came to this page by accident. */
const BackToGame: React.FC<{ room: ActiveRoomSummary; as: 'tv' | 'player'; onBack: () => void }> = ({ room, as, onBack }) => {
  const game = getGameById(room.gameType);
  const name = savedPlayerName();
  const hi = name ? `Hi ${name}!` : 'Welcome back!';
  return (
    <section className="hub-back" aria-label="Back to your game">
      {game?.coverImage && <img src={game.coverImage} alt="" />}
      <p>
        <strong>
          {as === 'tv' ? 'This was the big screen' : room.phase === 'lobby' ? `${hi} Your game is about to start` : room.over ? `${hi} The others are still at the table` : `${hi} Your game is still going on`}
        </strong>
        <span>
          {game?.name ?? 'Your game'}, room&nbsp;{room.roomId}
        </span>
      </p>
      <button type="button" className="btn btn-success" onClick={onBack}>
        {as === 'tv' ? 'Show it again' : 'Back to your game'}
      </button>
    </section>
  );
};

/** The list is sorted by the latest move. Rooms on show keep their place, so that none slips away under a finger. */
function inPlace(shown: readonly ActiveRoomSummary[], list: readonly ActiveRoomSummary[]): ActiveRoomSummary[] {
  const at = new Map(shown.map((r, i) => [r.instanceId, i]));
  const place = (r: ActiveRoomSummary) => at.get(r.instanceId) ?? shown.length;
  return [...list].sort((a, b) => place(a) - place(b));
}

export const HomeScreen: React.FC<HomeScreenProps> = ({ onSelectGame }) => {
  const publicUrl = getPublicUrl();
  const onTouch = useIsTouch();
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
      setNotice(`There is no room ${code} right now. Please check the code on the big screen.`);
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
    if (list !== null) setRooms((shown) => inPlace(shown, list));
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

  const mine = rooms
    .flatMap((room) => {
      const as = placeHere(room.instanceId);
      // Nobody needs the way back to a match that has ended, unless the others are about to start another one.
      return as && (room.connectedClients > 0 || (!room.over && Date.now() - room.updatedAt < HALF_A_DAY)) ? [{ room, as }] : [];
    })
    .slice(0, 2);

  return (
    <div className="hub-home-shell">
      <div className="hub-home-container">
        {mine.map(({ room, as }) => (
          <BackToGame
            key={room.instanceId}
            room={room}
            as={as}
            onBack={() => onSelectGame(room.gameType, room.roomId, as === 'tv' ? 'screen' : hasSharedBoard(room) ? 'phone' : null)}
          />
        ))}
        {/* DELUXE TABLETOP HERO BANNER */}
        <header className="hub-hero-banner">
          <div className="hub-hero-top">
            <div>
              <div className="hub-hero-eyebrow">
                <Compass size={13} /> {GAME_REGISTRY.length} GAMES READY
              </div>
              <h1 className="font-display hub-hero-title">BOARD GAME HUB</h1>
              <p className="hub-hero-sub">
                {publicUrl ? (
                  <>
                    Share the table passcode separately from this link.<br />
                    <a className="hub-public-url" href={publicUrl}>{publicUrl}</a>
                  </>
                ) : (
                  'Pick a game. Play with friends on their own phones, around a TV, on one device, or against the computer.'
                )}
              </p>
            </div>

            <div className="hub-hero-actions">
              <form
                onSubmit={handleQuickJoinPhone}
                className="hub-join-form"
                aria-label="Join a game with the code from the big screen"
              >
                <input
                  type="text"
                  maxLength={8}
                  value={phoneRoomCode}
                  onChange={(e) => setPhoneRoomCode(e.target.value.toUpperCase())}
                  placeholder="Room Code"
                  aria-label="Room code to join on phone"
                  autoCapitalize="characters"
                  autoCorrect="off"
                  autoComplete="off"
                  spellCheck={false}
                  className="hub-join-input"
                />
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={joiningPhone || !phoneRoomCode.trim()}
                  title="Type the code from the big screen to join from your phone"
                >
                  <Smartphone size={14} /> {joiningPhone ? 'Joining…' : 'Join a game'}
                </button>
              </form>
              <button
                type="button"
                className="btn btn-ghost btn-sm hub-arch-button"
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

        <PlayFullScreen />

        {/* GAMES GOING ON NOW */}
        {rooms.length > 0 && (
          <section aria-labelledby="lan-rooms-title" className="hub-rooms">
            <h2 id="lan-rooms-title" className="hub-rooms-title">
              <Radio size={16} aria-hidden="true" /> Games going on now
            </h2>
            {rooms.map((r) => {
              const mod = getGameById(r.gameType);
              const isDeleting = deleting !== null && sameRoomSnapshot(r, deleting);
              const shared = hasSharedBoard(r);
              const busy = isDeleting && r.connectedClients === 0;
              const join = (
                <button
                  key="join"
                  type="button"
                  className={`btn ${onTouch || !shared ? 'btn-success' : 'btn-ghost'}`}
                  disabled={busy}
                  onClick={() => onSelectGame(r.gameType, r.roomId, shared ? 'phone' : null)}
                >
                  <Smartphone size={15} aria-hidden="true" /> {r.phase === 'lobby' ? 'Join in' : 'Go in'}
                </button>
              );
              const screen = shared && (
                <button
                  key="screen"
                  type="button"
                  className={`btn ${onTouch ? 'btn-ghost' : 'btn-success'}`}
                  disabled={busy}
                  onClick={() => onSelectGame(r.gameType, r.roomId, 'screen')}
                >
                  <Tv size={15} aria-hidden="true" /> Use as the big screen
                </button>
              );
              return (
                <div key={`${r.roomId}/${r.instanceId}`} className="hub-room">
                  <div className="hub-room-text">
                    <strong>{mod?.name ?? r.gameType}</strong>
                    <span>
                      Room <b>{r.roomId}</b> · {r.phase === 'lobby' ? 'not started yet' : r.over ? 'finished' : `${mod?.turnLabel ?? 'Turn'} ${r.turn}`} ·{' '}
                      <b className={r.connectedClients ? 'is-on' : undefined}>
                        {r.connectedClients
                          ? `${r.connectedClients} ${r.connectedClients === 1 ? 'device' : 'devices'} connected`
                          : 'nobody connected'}
                      </b>
                    </span>
                    {r.playersSummary.length > 0 && <span>{r.playersSummary.join(r.playersSummary.length === 2 && mod?.playersSeparator.trim() === 'vs' ? ' vs ' : ', ')}</span>}
                  </div>
                  <div className="lan-room-actions">
                    {onTouch ? [join, screen] : [screen, join]}
                    {r.connectedClients === 0 && (
                      <button
                        type="button"
                        className="btn btn-ghost"
                        aria-label={`Delete room ${r.roomId}`}
                        aria-haspopup="dialog"
                        disabled={!!deleting}
                        onClick={() => {
                          setNotice('');
                          setRoomToDelete(r);
                        }}
                      >
                        <Trash2 size={15} aria-hidden="true" /> {isDeleting ? 'Deleting…' : 'Delete'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </section>
        )}

        <div className="lan-room-notice" role="status" aria-atomic="true" tabIndex={-1} ref={noticeRef}>
          {notice && <p>{notice}</p>}
          {listUnavailable && <p>Could not refresh the list of games. Trying again…</p>}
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
            This removes the room and its saved match for everyone. It cannot be undone.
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
                      <div className="hub-card-pills">
                        <span
                          className="hub-card-pill hub-card-pill-category"
                          style={{ border: `1px solid ${game.cardBorder}`, color: game.badgeColor }}
                        >
                          <Icon size={11} /> {game.category}
                        </span>
                        <span className="hub-card-pill hub-card-pill-players">
                          <Users size={11} /> {game.playersLabel}
                        </span>
                      </div>

                      <h2 className="font-display hub-card-title" style={{ color: game.titleColor }}>
                        {game.name}
                      </h2>
                    </div>
                  </div>

                  {/* Card Body */}
                  <div className="hub-card-body">
                    <p className="hub-card-desc">{game.description}</p>

                    <div className="hub-card-features">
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
                      className={`btn ${game.ctaClass} hub-card-cta`}
                      aria-label={game.ctaLabel}
                      onClick={() => onSelectGame(game.id, null)}
                    >
                      {game.id === 'spirit-island' ? <Play size={15} /> : <Icon size={15} />}{' '}
                      <span className="hub-card-cta-label">{game.ctaLabel}</span>
                      <span className="hub-card-cta-short">Play</span>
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
            style={{ maxWidth: 740, maxHeight: '86dvh', overflowY: 'auto' }}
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
