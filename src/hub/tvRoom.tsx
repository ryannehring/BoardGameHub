import React, { useEffect, useRef, useState } from 'react';
import { Check, LogOut, Maximize, Play, Smartphone, UserMinus, WifiOff, X } from 'lucide-react';
import { JackboxJoinCard } from './JackboxJoinCard';
import {
  buildJackboxJoinUrl,
  generateShortRoomCode,
  getViewModeFromUrl,
  setViewModeParam,
  type JackboxViewMode,
} from './lanNetwork';
import type { GameType, LobbyMember, LobbyState } from './lanSync';
import { TableDialog } from './TableDialog';
import { isTypingInInput } from './useTabletopPreferences';
import './tvRoom.css';

/*
 * TV + phones: one screen shows the table and owns no seat, and every player holds their own
 * pieces on a phone. A game calls useTvView, passes `openedAsScreen` to useLanRoom as
 * spectatorAutoJoin, then asks `roleIn(lan)` what this device is.
 */

interface RoomInfo {
  roomId: string | null;
  lobby: LobbyState | null;
  clientId: string;
}

export interface TvRole {
  /** The room has a TV holding the table. */
  sharedBoard: boolean;
  /** This device is that screen. It never takes a seat, moves, or shows a private hand. */
  isTv: boolean;
  /** This device is a phone in a room with a TV: show the hand first, the board on demand. */
  isHandheld: boolean;
  /** Pass to GameMenu so a link copied from the TV opens the phone view. */
  inviteUrl: string | undefined;
}

export function useTvView(gameType: GameType, isPhone: boolean) {
  const [view, setViewState] = useState<JackboxViewMode | null>(getViewModeFromUrl);
  const [openedAsScreen] = useState(view === 'screen');

  const setView = (next: JackboxViewMode | null) => {
    setViewState(next);
    setViewModeParam(next);
  };

  const roleIn = ({ roomId, lobby, clientId }: RoomInfo): TvRole => {
    const sharedBoard = Boolean(roomId && lobby?.hostAsDisplay);
    const isDisplayHost = sharedBoard && lobby?.hostClientId === clientId;
    const isTv = Boolean(roomId) && view !== 'phone' && (view === 'screen' || isDisplayHost);
    return {
      sharedBoard,
      isTv,
      isHandheld: isPhone && sharedBoard && !isTv,
      inviteUrl: sharedBoard && roomId ? buildJackboxJoinUrl({ gameType, roomId }) : undefined,
    };
  };

  /** Opens a room with this device as the TV. `create` is the hook's createLobby with the game's settings. */
  const openTvRoom = async (create: (code: string) => Promise<unknown>) => {
    setView('screen');
    if (!(await create(generateShortRoomCode()))) setView(null);
  };

  return {
    openedAsScreen,
    roleIn,
    openTvRoom,
    /** Call when creating or joining an ordinary room, starting a local game, or leaving. */
    clearView: () => setView(null),
  };
}

export function toggleFullScreen() {
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  else void document.documentElement.requestFullscreen?.().catch(() => {});
}

/** Keys on the TV. Q (join code) and F (full screen) are built in; pass the rest by lower-case key. */
export function useTvHotkeys(enabled: boolean, onJoin: () => void, extra: Record<string, () => void> = {}) {
  const latest = useRef({ onJoin, extra });
  latest.current = { onJoin, extra };
  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingInInput(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector('dialog[open], [aria-modal="true"]')) return;
      const keys: Record<string, () => void> = {
        ...latest.current.extra, q: latest.current.onJoin, f: toggleFullScreen,
      };
      const run = keys[e.key.toLowerCase()];
      if (run) {
        e.preventDefault();
        run();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled]);
}

/** Setup-screen button that opens a TV room. */
export const TvStartButton: React.FC<{ onClick: () => void; disabled?: boolean; className?: string }> = ({
  onClick, disabled, className = '',
}) => (
  <div className={`bgh-tv-start ${className}`}>
    <button type="button" className="btn btn-primary" onClick={onClick} disabled={disabled}>
      <Smartphone size={16} /> Play on TV + Phones
    </button>
    <p>Open this page on the TV. Players scan a code and keep their own pieces on their phones.</p>
  </div>
);

export interface TvLobbyProps {
  gameType: GameType;
  roomId: string;
  lobby: LobbyState;
  /** False on a second screen that only watches. */
  isHost: boolean;
  seats: number;
  minPlayers: number;
  error?: string | null;
  background?: string;
  accent?: string;
  /** What a joined player has picked, such as a clan or a color. */
  describe?: (member: LobbyMember, index: number) => { image?: string; color?: string; detail?: string };
  /** A reason the game cannot start yet, beyond the player count. */
  blockedBy?: string | null;
  /** Match options. Render them read-only when isHost is false. */
  options?: React.ReactNode;
  onKick: (clientId: string) => void;
  onStart: () => void;
  onLeave: () => void;
}

/** The TV before the game: join code, who is in, and the match options. */
export const TvLobby: React.FC<TvLobbyProps> = ({
  gameType, roomId, lobby, isHost, seats, minPlayers, error, background, accent, describe, blockedBy,
  options, onKick, onStart, onLeave,
}) => {
  const members = lobby.members;
  const missing = minPlayers - members.length;
  const wait = missing > 0
    ? `Waiting for ${missing} more ${missing === 1 ? 'player' : 'players'}`
    : blockedBy ?? null;
  return (
    <div
      className="bgh-tv-lobby"
      style={{
        ...(background ? { '--tv-bg': `url("${background}")` } : {}),
        ...(accent ? { '--tv-accent': accent } : {}),
      } as React.CSSProperties}
    >
      <header>
        <h1>Join with your phone</h1>
        <button type="button" className="bgh-tv-btn" onClick={onLeave}>
          <LogOut size={18} /> {isHost ? 'Close room' : 'Leave'}
        </button>
      </header>
      {error && <p role="alert" className="bgh-tv-error">{error}</p>}
      <div className="bgh-tv-lobby-grid">
        <JackboxJoinCard
          gameType={gameType}
          roomId={roomId}
          qrSize={240}
          title="Scan to take a seat"
          subtitle="Your own pieces and choices stay on your phone. The table stays up here."
        />
        <ul className="bgh-tv-lobby-seats" aria-label="Players">
          {Array.from({ length: seats }, (_, index) => {
            const m = members[index];
            if (!m) return <li key={index} className="is-open">Open seat</li>;
            const look = describe?.(m, index) ?? {};
            return (
              <li key={m.clientId} style={{ borderColor: look.color }}>
                {look.image ? <img src={look.image} alt="" /> : <i style={{ background: look.color }} />}
                <div>
                  <strong>{m.name}</strong>
                  {look.detail && <span>{look.detail}</span>}
                </div>
                {m.ready && <Check size={24} aria-label="Ready" />}
                {isHost && (
                  <button type="button" className="bgh-tv-btn" aria-label={`Remove ${m.name}`} onClick={() => onKick(m.clientId)}>
                    <UserMinus size={17} />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      {options && <div className="bgh-tv-lobby-options">{options}</div>}
      {isHost && (
        <button type="button" className="bgh-tv-go" disabled={Boolean(wait)} onClick={onStart}>
          <Play size={22} /> {wait ?? `Start with ${members.length} ${members.length === 1 ? 'player' : 'players'}`}
        </button>
      )}
    </div>
  );
};

export interface TvSeatInfo {
  id: string | number;
  name: string;
  color: string;
  image?: string;
  /** Faction, clan or role. */
  detail?: string;
  /** Short line on what this player is doing. Public facts only. */
  status?: string;
  active?: boolean;
  /** Public counts: score, cards in hand, supplies. Never what is in a hidden hand. */
  stats?: { label: string; value: React.ReactNode; icon?: React.ReactNode }[];
  extra?: React.ReactNode;
}

export interface TvTableProps {
  gameType: GameType;
  roomId: string;
  connected: boolean;
  /** Small line over the phase, such as "Round 2 of 5". */
  kicker?: string;
  phase: string;
  /** What the room is waiting for, in words that read from the couch. */
  prompt: { title: string; text?: string; color?: string; image?: string };
  menu: React.ReactNode;
  /** The full table. It gets all the space that is left and has to fit without scrolling. */
  board: React.ReactNode;
  /** Shared markets, tracks or decks beside the board. */
  side?: React.ReactNode;
  /** Newest first. Only a few are shown. */
  log?: { id: string | number; text: string }[];
  seats: TvSeatInfo[];
  background?: string;
  accent?: string;
  showJoin: boolean;
  onShowJoin: (open: boolean) => void;
}

/** The shared screen during play. Nothing here changes the game; the phones do. */
export const TvTable: React.FC<TvTableProps> = ({
  gameType, roomId, connected, kicker, phase, prompt, menu, board, side, log = [], seats, background, accent,
  showJoin, onShowJoin,
}) => {
  const [canFill] = useState(() => typeof document !== 'undefined' && Boolean(document.fullscreenEnabled));
  const hasSide = Boolean(side) || log.length > 0;
  // Pop-ups render outside this element, so the page carries the mark that sizes them for a TV.
  useEffect(() => {
    document.documentElement.dataset.bghTv = '';
    return () => { delete document.documentElement.dataset.bghTv; };
  }, []);
  return (
    <div
      className="bgh-tv"
      data-side={hasSide}
      style={{
        ...(background ? { '--tv-bg': `url("${background}")` } : {}),
        ...(accent ? { '--tv-accent': accent } : {}),
      } as React.CSSProperties}
    >
      <header className="bgh-tv-top">
        {menu}
        <div className="bgh-tv-phase">
          {kicker && <small>{kicker}</small>}
          <b>{phase}</b>
        </div>
        <div className="bgh-tv-prompt" role="status" aria-live="polite" style={{ '--seat': prompt.color } as React.CSSProperties}>
          {prompt.image && <img src={prompt.image} alt="" />}
          <div>
            <strong>{prompt.title}</strong>
            {prompt.text && <span>{prompt.text}</span>}
          </div>
        </div>
        {!connected && <span className="bgh-tv-offline"><WifiOff size={20} /> Reconnecting</span>}
        <button type="button" className="bgh-tv-btn" onClick={() => onShowJoin(true)} aria-label={`Room ${roomId}. Show the join code.`}>
          <Smartphone size={20} /> <b>{roomId}</b>
        </button>
        {canFill && (
          <button type="button" className="bgh-tv-btn" onClick={toggleFullScreen} aria-label="Full screen">
            <Maximize size={20} />
          </button>
        )}
      </header>

      {hasSide && (
        <aside className="bgh-tv-side">
          {side}
          {log.length > 0 && (
            <ol className="bgh-tv-log" aria-label="Latest events">
              {log.slice(0, 6).map((entry) => <li key={entry.id}>{entry.text}</li>)}
            </ol>
          )}
        </aside>
      )}

      <main className="bgh-tv-board">{board}</main>

      <footer className="bgh-tv-seats" aria-label="Players">
        {seats.map((seat) => (
          <section key={seat.id} className="bgh-tv-seat" data-active={Boolean(seat.active)}
            style={{ '--seat': seat.color } as React.CSSProperties} aria-label={seat.name}>
            {seat.image ? <img src={seat.image} alt="" /> : <i />}
            <div>
              <div className="bgh-tv-seat-name">
                <strong>{seat.name}</strong>
                {seat.detail && <small>{seat.detail}</small>}
              </div>
              {seat.status && <em>{seat.status}</em>}
              {seat.stats && seat.stats.length > 0 && (
                <dl>
                  {seat.stats.map((stat) => (
                    <div key={stat.label}>
                      <dt>{stat.icon}{stat.label}</dt>
                      <dd>{stat.value}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {seat.extra}
            </div>
          </section>
        ))}
      </footer>

      {showJoin && (
        <TableDialog label="Join from a phone" onDismiss={() => onShowJoin(false)} maxWidth={720} className="bgh-dialog bgh-tv-join">
          <div>
            <header>
              <h2>Join from a phone</h2>
              <button type="button" className="bgh-tv-btn" aria-label="Close join code" onClick={() => onShowJoin(false)}>
                <X size={18} />
              </button>
            </header>
            <JackboxJoinCard gameType={gameType} roomId={roomId} title="Pick up your seat"
              subtitle="Scan to return to your seat from any phone." />
          </div>
        </TableDialog>
      )}
    </div>
  );
};
