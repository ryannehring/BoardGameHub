import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Dices,
  ExternalLink,
  Link2,
  Menu,
  RotateCcw,
  Timer,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { copyTextToClipboard } from './clipboard';
import { setCutsceneAutoClose, useCutsceneAutoClose } from './autoCloseCutscenes';
import { buildRoomInviteUrl } from './lanNetwork';
import { formatSeed } from './random';
import { matchIsKept } from './keptMatch';
import { AskFirst, ConnectionNote, GuideButton, type GameGuide } from './tableCoach';
import './gameMenu.css';

export type GameMenuTheme =
  | 'forest'
  | 'burgundy'
  | 'maritime'
  | 'ice'
  | 'arena'
  | 'arcade'
  | 'temple'
  | 'galactic'
  | 'industrial'
  | 'wonderland';

export interface GameMenuLanInfo {
  roomId: string | null;
  connected: boolean;
  clientsCount: number;
  /** A tap of this player still waits on this device for a connection. */
  unsent?: boolean;
  url?: string;
  extraContent?: React.ReactNode;
}

export interface GameMenuInfoItem {
  id?: string;
  icon?: React.ReactNode;
  label: React.ReactNode;
}

export interface GameMenuAction {
  id: string;
  label: string;
  icon?: React.ReactNode;
  onClick?: () => void;
  href?: string;
  disabled?: boolean;
  badge?: string;
  keepOpen?: boolean;
  tone?: 'default' | 'danger';
}

export interface GameMenuProps {
  /** Visual palette matching the game's top bar */
  theme?: GameMenuTheme;
  /** Optional LAN room status & shareable invite link inside the Menu */
  lan?: GameMenuLanInfo | null;
  /** Optional verified RNG seed — adds a 1-click Copy Seed option inside the Menu */
  seed?: number | null;
  /** Optional read-only context rows at the top of the sheet (scenario, mode, autosave, etc.) */
  infoItems?: GameMenuInfoItem[];
  /** Game-specific menu actions (Rules, Undo, Rematch, Save, Guide, etc.) */
  actions?: GameMenuAction[];
  /** Optional reset / new game / leave room handler */
  onNewGame?: () => void;
  /** Label for the reset / leave action (defaults to "Leave room" in LAN or "New game") */
  newGameLabel?: string;
  /** Always-present return to the Board Game Hub */
  onBackHome: () => void;
  /** A few cards in plain words for whoever plays for the first time: puts a “?” next to the menu, and in a room a note when the connection is gone. */
  guide?: GameGuide;
  /** Opens the game's own full rules from there. */
  onRules?: () => void;
  /** A match is on that would be lost or left: both ways out ask first. Pass false when it is over. */
  playing?: boolean;
  /** Optional transient toast shown on the trigger button (e.g. "Saved") */
  toastLabel?: string | null;
}

function MenuRoomBlock({
  room,
  connected,
  clients,
  urlOverride,
  extraContent,
}: {
  room: string;
  connected: boolean;
  clients: number;
  urlOverride?: string;
  extraContent?: React.ReactNode;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<'copied' | 'selected' | null>(null);
  const url = buildRoomInviteUrl(urlOverride);

  async function copyLink() {
    if (await copyTextToClipboard(url)) {
      setStatus('copied');
    } else {
      // No copy path worked: select the link so the player can copy it manually.
      inputRef.current?.focus();
      inputRef.current?.select();
      setStatus('selected');
    }
    window.setTimeout(() => setStatus(null), 2200);
  }

  return (
    <div className="hm-room">
      <div className="hm-room-head">
        <strong>
          {connected ? <Wifi size={14} /> : <WifiOff size={14} />} Room {room}
        </strong>
        <span>{connected ? `${clients} connected` : 'Reconnecting…'}</span>
      </div>
      <div className="hm-room-link">
        <input
          ref={inputRef}
          aria-label="Room invite link"
          readOnly
          value={url}
          onFocus={(e) => e.target.select()}
        />
        <button
          type="button"
          className="hm-action"
          onClick={copyLink}
          title="Copy room link"
          aria-label="Copy room link"
        >
          {status === 'copied' ? <Check size={15} /> : <Link2 size={15} />}
        </button>
      </div>
      <small role="status">
        {status === 'copied'
          ? 'Room link copied.'
          : status === 'selected'
          ? 'Room link selected for copying.'
          : ''}
      </small>
      {extraContent && <div className="hm-room-extra">{extraContent}</div>}
    </div>
  );
}

/**
 * Shared Spirit-Island-style in-game Menu dropdown for every game in Board Game Hub.
 * Consolidates Rules, Undo, Rematch, LAN invite sharing, Seed copy, New Game, and
 * Back to Hub into one clean `<details>` trigger on the right side of the top bar.
 */
export const GameMenu: React.FC<GameMenuProps> = ({
  theme,
  lan,
  seed,
  infoItems,
  actions,
  onNewGame,
  newGameLabel,
  onBackHome,
  guide,
  onRules,
  playing = Boolean(guide),
  toastLabel,
}) => {
  const menuRef = useRef<HTMLDetailsElement>(null);
  const triggerRef = useRef<HTMLElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const [seedCopyState, setSeedCopyState] = useState<'copied' | 'failed' | null>(null);

  // Keep the sheet inside the viewport wherever the trigger sits. On phones a wrapped
  // top bar can leave the trigger at the left edge, where a right-anchored sheet would clip.
  const positionSheet = useCallback(() => {
    const sheet = sheetRef.current;
    const trigger = triggerRef.current;
    if (!sheet || !trigger || !menuRef.current?.open) return;
    const margin = 8;
    sheet.style.setProperty('--hm-shift', '0px');
    const rect = sheet.getBoundingClientRect();
    let shift = 0;
    if (rect.left < margin) shift = margin - rect.left;
    else if (rect.right > window.innerWidth - margin) shift = window.innerWidth - margin - rect.right;
    sheet.style.setProperty('--hm-shift', `${Math.round(shift)}px`);
    const below = window.innerHeight - trigger.getBoundingClientRect().bottom - 7 - margin;
    sheet.style.setProperty('--hm-max-h', `${Math.max(160, Math.round(below))}px`);
  }, []);

  useEffect(() => {
    window.addEventListener('resize', positionSheet);
    return () => window.removeEventListener('resize', positionSheet);
  }, [positionSheet]);

  useEffect(() => {
    function handleOutside(event: PointerEvent) {
      if (
        menuRef.current?.open &&
        event.target instanceof Node &&
        !menuRef.current.contains(event.target)
      ) {
        menuRef.current.open = false;
      }
    }
    document.addEventListener('pointerdown', handleOutside);
    return () => document.removeEventListener('pointerdown', handleOutside);
  }, []);

  function closeMenu(restoreFocus = false) {
    if (menuRef.current) menuRef.current.open = false;
    if (restoreFocus) triggerRef.current?.focus({ preventScroll: true });
  }

  function choose(fn?: () => void, keepOpen = false) {
    if (!keepOpen) closeMenu();
    fn?.();
  }

  const formattedSeed =
    seed != null && Number.isFinite(seed) ? formatSeed(seed) : null;

  async function copySeed() {
    if (!formattedSeed) return;
    const ok = await copyTextToClipboard(formattedSeed);
    setSeedCopyState(ok ? 'copied' : 'failed');
    window.setTimeout(() => setSeedCopyState(null), 2200);
  }

  // One slip of the thumb must not end somebody's evening.
  const [leaving, setLeaving] = useState<{ go: () => void; kept: boolean } | null>(null);
  const leave = (go: () => void, kept = false) => choose(playing ? () => setLeaving({ go, kept }) : go);

  const autoClose = useCutsceneAutoClose();
  const hasCutscenes = actions?.some((action) => action.id.startsWith('cutscenes'));
  const activeLanRoom = lan?.roomId ? lan : null;

  return (
    <div className="hm-tools" data-theme={theme}>
      {activeLanRoom && (
        <span
          className={`hm-room-badge${activeLanRoom.connected ? '' : ' disconnected'}`}
          title={`Room ${activeLanRoom.roomId}, ${
            activeLanRoom.connected
              ? `${activeLanRoom.clientsCount} connected`
              : 'reconnecting'
          }`}
        >
          {activeLanRoom.connected ? <Wifi size={14} /> : <WifiOff size={14} />}
          <span>{activeLanRoom.roomId}</span>
        </span>
      )}

      {guide && activeLanRoom && <ConnectionNote connected={activeLanRoom.connected} unsent={activeLanRoom.unsent} />}
      {guide && <GuideButton guide={guide} onRules={onRules} />}
      {leaving && (
        <AskFirst
          title={activeLanRoom || leaving.kept ? 'Leave the game?' : 'Stop this game?'} yes={activeLanRoom || leaving.kept ? 'Leave' : 'Stop'} no="Keep playing" theme={theme}
          onNo={() => setLeaving(null)} onYes={() => { setLeaving(null); leaving.go(); }}
        >
          {activeLanRoom ? `The others play on. You can come back to your seat with the code ${activeLanRoom.roomId}.` : leaving.kept ? 'It stays on this device, and you can go on later.' : 'This game will be gone.'}
        </AskFirst>
      )}

      <details
        ref={menuRef}
        className="hm-menu"
        onToggle={positionSheet}
        onKeyDown={(event) => {
          if (
            event.key === 'Escape' &&
            menuRef.current?.open &&
            !(event.target instanceof Element && event.target.closest('dialog'))
          ) {
            event.preventDefault();
            closeMenu(true);
          }
        }}
      >
        <summary ref={triggerRef} aria-label="Game menu" title="Game menu">
          {toastLabel ? <Check size={16} /> : <Menu size={16} />}
          <span className="hm-menu-name">{toastLabel || 'Menu'}</span>
          <ChevronDown className="hm-chevron" size={13} aria-hidden="true" />
        </summary>

        <div className="hm-sheet" ref={sheetRef}>
          {activeLanRoom && activeLanRoom.roomId && (
            <MenuRoomBlock
              room={activeLanRoom.roomId}
              connected={activeLanRoom.connected}
              clients={activeLanRoom.clientsCount}
              urlOverride={activeLanRoom.url}
              extraContent={activeLanRoom.extraContent}
            />
          )}

          {infoItems &&
            infoItems.map((item, idx) => (
              <div key={item.id ?? idx} className="hm-info">
                {item.icon}
                <span>{item.label}</span>
              </div>
            ))}

          {actions &&
            actions.map((action) =>
              action.href ? (
                <a
                  key={action.id}
                  href={action.href}
                  target="_blank"
                  rel="noreferrer"
                  className="hm-action"
                  onClick={() => closeMenu()}
                >
                  {action.icon}
                  <span className="hm-action-label">{action.label}</span>
                  <ExternalLink size={12} style={{ opacity: 0.7 }} />
                </a>
              ) : (
                <button
                  key={action.id}
                  type="button"
                  className={`hm-action${action.tone === 'danger' ? ' is-danger' : ''}`}
                  disabled={action.disabled}
                  onClick={() => choose(action.onClick, action.keepOpen)}
                >
                  {action.icon}
                  <span className="hm-action-label">{action.label}</span>
                  {action.badge && <span className="hm-action-badge">{action.badge}</span>}
                </button>
              )
            )}

          {hasCutscenes && (
            <button
              type="button"
              className="hm-action"
              aria-pressed={autoClose}
              onClick={() => setCutsceneAutoClose(!autoClose)}
            >
              <Timer size={15} />
              <span className="hm-action-label">Auto-close cutscenes</span>
              <span className="hm-action-badge">{autoClose ? 'ON' : 'OFF'}</span>
            </button>
          )}

          {formattedSeed && (
            <button
              type="button"
              className="hm-action"
              onClick={copySeed}
              title={`Verified RNG Seed: ${formattedSeed} — click to copy`}
            >
              {seedCopyState === 'copied' ? <Check size={15} /> : <Dices size={15} />}
              <span className="hm-action-label">
                {seedCopyState === 'copied'
                  ? 'Seed copied!'
                  : seedCopyState === 'failed'
                    ? `Copy failed — Seed #${formattedSeed}`
                    : `Seed #${formattedSeed}`}
              </span>
              {!seedCopyState && <span className="hm-action-badge">Copy</span>}
            </button>
          )}

          <div className="hm-divider" />

          {onNewGame && (
            <button
              type="button"
              className="hm-action"
              onClick={() => leave(onNewGame)}
            >
              <RotateCcw size={15} />
              <span className="hm-action-label">
                {newGameLabel ?? (activeLanRoom ? 'Leave room' : 'New game')}
              </span>
            </button>
          )}

          <button
            type="button"
            className="hm-action"
            onClick={() => leave(onBackHome, matchIsKept())}
          >
            <ArrowLeft size={15} />
            <span className="hm-action-label">Back to Board Game Hub</span>
          </button>
        </div>
      </details>

      <span className="hm-sr" role="status">
        {toastLabel || ''}
      </span>
    </div>
  );
};
