import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft, BookOpenCheck, Check, ChevronDown, Flag, Footprints, Leaf, Link2,
  Menu, RotateCcw, Save, Ship, TreePalm, Wifi, WifiOff, Zap,
} from 'lucide-react';
import { buildRoomInviteUrl } from '../../../hub/lanNetwork';
import type { GamePhase, GameState } from '../engine/types';
import { SeedBadge } from '../../../hub/SeedControls';
import { WorkshopButton } from './WorkshopButton';
import './turnHud.css';

interface TopBarProps {
  state: GameState;
  lanRoomId: string | null;
  lanConnected: boolean;
  lanClientsCount: number;
  onBackHome: () => void;
  onNewGame: () => void;
  onSaveGame?: () => void;
  onShowHelp: () => void;
  savedToast: boolean;
}

const phases = [
  { id: 'spirit_phase', name: 'Spirit', icon: Leaf },
  { id: 'fast_powers', name: 'Fast', icon: Zap },
  { id: 'invader_phase', name: 'Invader', icon: Ship },
  { id: 'slow_powers', name: 'Slow', icon: Footprints },
] as const;

function PhaseTrack({ phase }: { phase: GamePhase }) {
  if (phase === 'setup' || phase === 'game_over') {
    return <span className="si-turn-result">{phase === 'setup' ? 'Setup' : 'Game over'}</span>;
  }
  return (
    <ol className="si-phase-track" aria-label="Turn phases">
      {phases.map(({ id, name, icon: Icon }) => (
        <li key={id} aria-current={phase === id ? 'step' : undefined}>
          <Icon size={15} aria-hidden="true" /> {name}
        </li>
      ))}
    </ol>
  );
}

function RoomLink({ room, connected, clients }: { room: string; connected: boolean; clients: number }) {
  const input = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<'copied' | 'selected' | null>(null);
  const url = buildRoomInviteUrl();

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setStatus('copied');
    } catch {
      // Network rooms may use plain HTTP, where the Clipboard API is unavailable.
      input.current?.focus();
      input.current?.select();
      try {
        setStatus(document.execCommand('copy') ? 'copied' : 'selected');
      } catch {
        setStatus('selected');
      }
    }
  }

  return (
    <div className="si-menu-room">
      <strong>{connected ? <Wifi size={15} /> : <WifiOff size={15} />} Room {room}</strong>
      <span>{connected ? `${clients} connected` : 'Reconnecting…'}</span>
      <div className="si-room-link">
        <input ref={input} aria-label="Room link" readOnly value={url} onFocus={event => event.target.select()} />
        <button type="button" className="si-menu-action" onClick={copyLink} title="Copy room link" aria-label="Copy room link">
          {status === 'copied' ? <Check size={17} /> : <Link2 size={17} />}
        </button>
      </div>
      <small role="status">{status === 'copied' ? 'Room link copied.' : status === 'selected' ? 'Room link selected for copying.' : ''}</small>
    </div>
  );
}

export function TopBar({ state, lanRoomId, lanConnected, lanClientsCount, onBackHome, onNewGame, onSaveGame, onShowHelp, savedToast }: TopBarProps) {
  const menu = useRef<HTMLDetailsElement>(null);
  const trigger = useRef<HTMLElement>(null);

  useEffect(() => {
    function closeOutside(event: PointerEvent) {
      if (menu.current?.open && event.target instanceof Node && !menu.current.contains(event.target)) {
        menu.current.open = false;
      }
    }
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, []);

  function closeMenu() {
    if (menu.current) menu.current.open = false;
    trigger.current?.focus({ preventScroll: true });
  }

  function choose(action: () => void) {
    closeMenu();
    action();
  }

  return (
    <header className="si-turn-bar">
      <div className="si-turn-brand">
        <span className="si-game-emblem" aria-hidden="true"><TreePalm size={22} strokeWidth={1.65} /></span>
        <h1>Spirit Island</h1>
      </div>

      <div className="si-turn-progress">
        <span className="si-turn-number">Turn <b>{state.turn}</b></span>
        <PhaseTrack phase={state.phase} />
      </div>

      <div className="si-turn-tools">
        <SeedBadge seed={state.seed} />
        {state.prussiaLevel != null && (
          <span className="si-turn-adversary" title={`Brandenburg-Prussia, level ${state.prussiaLevel}`}>
            <Flag size={14} aria-hidden="true" /> Prussia {state.prussiaLevel}
          </span>
        )}
        {lanRoomId && (
          <span className={`si-room-badge${lanConnected ? '' : ' disconnected'}`} title={`Room ${lanRoomId}, ${lanConnected ? `${lanClientsCount} connected` : 'reconnecting'}`}>
            {lanConnected ? <Wifi size={15} /> : <WifiOff size={15} />} {lanRoomId}
          </span>
        )}
        <details ref={menu} className="si-turn-menu" onKeyDown={event => {
          if (event.key === 'Escape' && menu.current?.open && !(event.target instanceof Element && event.target.closest('dialog'))) {
            event.preventDefault();
            closeMenu();
          }
        }}>
          <summary ref={trigger} aria-label="Game menu" title="Game menu">
            {savedToast ? <Check size={17} /> : <Menu size={17} />}
            <span className="si-menu-name">{savedToast ? 'Saved' : 'Menu'}</span>
            <ChevronDown className="si-menu-chevron" size={13} aria-hidden="true" />
          </summary>
          <div className="si-menu-sheet">
            {lanRoomId && <RoomLink room={lanRoomId} connected={lanConnected} clients={lanClientsCount} />}
            {state.prussiaLevel != null && (
              <div className="si-menu-info"><Flag size={15} /> Brandenburg-Prussia, level {state.prussiaLevel}</div>
            )}
            {onSaveGame
              ? <button type="button" className="si-menu-action" onClick={() => choose(onSaveGame)}><Save size={16} /> Save game</button>
              : <div className="si-menu-info"><Save size={15} /> Server autosave</div>}
            <button type="button" className="si-menu-action" onClick={() => choose(onShowHelp)}><BookOpenCheck size={16} /> Rules &amp; victory guide</button>
            <WorkshopButton />
            <div className="si-menu-divider" />
            <button type="button" className="si-menu-action" onClick={() => choose(onNewGame)}><RotateCcw size={16} /> {lanRoomId ? 'Leave room' : 'New game'}</button>
            <button type="button" className="si-menu-action" onClick={() => choose(onBackHome)}><ArrowLeft size={16} /> Back to Board Game Hub</button>
          </div>
        </details>
        <span className="si-hud-sr" role="status">{savedToast ? 'Game saved to this browser.' : ''}</span>
      </div>
    </header>
  );
}
