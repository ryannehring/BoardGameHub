import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpenCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  FastForward,
  Keyboard,
  Layers,
  Link2,
  MapPin,
  Menu,
  Play,
  RotateCcw,
  Save,
  ScrollText,
  Swords,
  Timer,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { copyTextToClipboard } from '../../../hub/clipboard';
import { setCutsceneAutoClose, useCutsceneAutoClose } from '../../../hub/autoCloseCutscenes';
import { buildRoomInviteUrl } from '../../../hub/lanNetwork';
import { useFreshScreen } from '../../../hub/partyCoach';
import { SeedBadge } from '../../../hub/SeedControls';
import { AskFirst, GuideButton } from '../../../hub/tableCoach';
import { ritualBlocker, ROMAN, shortLandName, tableBadges, terrorGoal } from '../tableRules';
import { ownerOf, stepAction, stepNow, type Line } from '../tableTalk';
import type { GameState, InvaderSubPhase, PlayerState } from '../engine/types';
import { SPIRIT_ISLAND_GUIDE } from '../guide';
import { SPIRIT_ISLAND_DELUXE_ASSETS } from '../spiritIslandCutoutAssets';
import { InvaderTrack } from './IslandSheet';
import { WorkshopButton } from './WorkshopButton';

const INVADER_STEPS: Record<InvaderSubPhase, { step: number; title: string }> = {
  blighted_island: { step: 1, title: 'Blighted Island' },
  fear: { step: 2, title: 'Fear cards' },
  immigration: { step: 3, title: 'Extra Build' },
  ravage: { step: 3, title: 'Ravage' },
  build: { step: 4, title: 'Build' },
  explore: { step: 5, title: 'Explore' },
  advance: { step: 6, title: 'Cards move on' },
};

/** England's extra Build adds a step between Fear and Ravage. */
export function invaderStepOf(state: GameState, sub: InvaderSubPhase) {
  const step = INVADER_STEPS[sub];
  const extra = Boolean(state.immigrationSlot) || sub === 'immigration';
  return { ...step, step: step.step + (extra && step.step > 2 && sub !== 'immigration' ? 1 : 0), total: extra ? 7 : 6 };
}

export function phaseDisplayName(state: GameState): string {
  switch (state.phase) {
    case 'spirit_phase':
      return 'Grow and play cards';
    case 'fast_powers':
      return 'Fast powers';
    case 'invader_phase': {
      const step = stepNow(state);
      return step ? `Invaders: ${INVADER_STEPS[step].title}` : 'Invaders';
    }
    case 'slow_powers':
      return 'Slow powers';
    case 'game_over':
      return state.winner === 'spirits' ? 'You have won' : 'You have lost';
    default:
      return 'Setup';
  }
}

// ---------------------------------------------------------------- Left Vine Instruction Ribbon

export const SteamLeftRibbon: React.FC<{
  line: Line;
  /** The buttons of the choice that is open on the island. */
  choice?: React.ReactNode;
  /** The island waits for a choice of this player. */
  calling?: boolean;
  /** This device chooses for somebody whose phone is gone. */
  onStopHelping?: () => void;
  /** A first-time tip that belongs to this moment. */
  tip?: React.ReactNode;
  setupClassName?: string;
}> = ({ line, choice, calling = false, onStopHelping, tip, setupClassName }) => {
  const [hidden, setHidden] = useState(false);
  const collapsed = hidden && !calling;
  return (
    <div className="si-left-ribbon">
      <div className={setupClassName} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        {!collapsed && (
          <div className="si-left-ribbon-card" data-calling={calling} aria-live="polite">
            <div className="si-left-ribbon-title">{line.title}</div>
            <div>{line.text}</div>
            {choice}
            {onStopHelping && <button type="button" className="si-ribbon-stop" onClick={onStopHelping}>Stop choosing for them</button>}
          </div>
        )}
        {!calling && <button
          type="button"
          className="si-ribbon-toggle"
          onClick={() => setHidden((v) => !v)}
          title={collapsed ? 'Show what to do' : 'Hide what to do'}
          aria-label={collapsed ? 'Show what to do' : 'Hide what to do'}
        >
          {collapsed ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
        </button>}
      </div>
      {tip && <div className="si-ribbon-tip tc-theme" data-theme="forest">{tip}</div>}
    </div>
  );
};

// ---------------------------------------------------------------- Right Edge Phase CTA Dock

/** What a second tap on the same button must not run into. */
export const stepKey = (state: GameState): string => `${state.turn}.${state.phase}.${state.invaderSubPhase ?? ''}`;
/** Long enough for a double tap, and to see that something new has begun. */
export const STEP_GUARD_MS = 1000;

export const SteamRightFlowDock: React.FC<{
  state: GameState;
  /** The spirit this device acts for, or null for somebody who only looks on. */
  player: PlayerState | null;
  /** Several players share this device. */
  shared: boolean;
  /** Something is still being shown, so the big button waits. */
  wait: boolean;
  handOpen: boolean;
  onToggleHand: () => void;
  onToggleReady: (playerId: string) => void;
  onFinishPowers: () => void;
  onStepInvader: () => void;
  /** Lets the Invaders' steps run by themselves, one after the other. Only without a room. */
  auto?: { on: boolean; toggle: () => void };
  onRitual: () => void;
  onTakeSeat: () => void;
  setupClassName?: string;
}> = ({ state, player, shared, wait, handOpen, onToggleHand, onToggleReady, onFinishPowers, onStepInvader, auto, onRitual, onTakeSeat, setupClassName }) => {
  const fresh = useFreshScreen(stepKey(state), STEP_GUARD_MS);
  const powersPhase = state.phase === 'fast_powers' || state.phase === 'slow_powers';
  const noRitual = powersPhase && state.scenario === 'terror' ? ritualBlocker(state) : null;
  const busy = Boolean(state.pending);
  const main = (label: React.ReactNode, onClick: () => void, className = '') => (
    <button type="button" className={`si-steam-cta ${className}`} disabled={busy || wait} onClick={onClick} title="Shortcut: Space">
      {label} <kbd className="si-kbd">Space</kbd>
    </button>
  );

  return (
    <div className="si-right-flow-dock">
      {!player && <button type="button" className={`si-steam-cta emerald${setupClassName ? ` ${setupClassName}` : ''}`} onClick={onTakeSeat}>Take a seat</button>}
      <div className={setupClassName} style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8 }} {...fresh}>
        {player && state.phase === 'spirit_phase' && player.growthDone && main(
          player.readyForNextPhase ? 'Cancel Ready' : shared ? `Finish playing cards: ${player.name}` : 'Finish playing cards',
          () => onToggleReady(player.id), player.readyForNextPhase ? 'secondary' : 'emerald')}

        {player && powersPhase && state.scenario === 'terror' && (
          <>
            <button
              type="button"
              className="si-steam-cta emerald"
              disabled={busy || noRitual !== null}
              onClick={onRitual}
              title={noRitual ?? 'Choose the land, then pay 3 Energy and destroy 3 Presence'}
            >
              Ritual of Terror ({state.rituals ?? 0}/3)
            </button>
            {noRitual && <span className="si-dock-note">{noRitual}</span>}
          </>
        )}

        {player && powersPhase && main(state.phase === 'fast_powers' ? 'Finish fast powers' : 'Finish slow powers', onFinishPowers)}
        {player && state.phase === 'invader_phase' && state.invaderSubPhase && (
          <>
            {main(<><Play size={14} /> {stepAction(state)}</>, onStepInvader)}
            {auto && (
              <button type="button" className="si-steam-cta secondary" aria-pressed={auto.on} onClick={auto.toggle} title="Every step by itself, with time to look. Shortcut: A">
                <FastForward size={13} /> {auto.on ? 'Stop, I go on myself' : 'Let it run by itself'} <kbd className="si-kbd">A</kbd>
              </button>
            )}
          </>
        )}
        {player && busy && (() => {
          const owner = ownerOf(state);
          return <span className="si-dock-note">{owner && owner.id !== player.id ? `Waiting for ${owner.name}.` : 'Finish the open choice first.'}</span>;
        })()}

        {!handOpen && (
          <button
            type="button"
            className="si-steam-cta secondary"
            onClick={onToggleHand}
            title="Show the cards in your hand. Shortcut: H"
          >
            <Layers size={13} /> Show cards <kbd className="si-kbd">H</kbd>
          </button>
        )}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------- Slim Top Parchment Game-Flow Bar

interface SteamFlowBarProps {
  state: GameState;
  lanRoomId: string | null;
  lanConnected: boolean;
  lanClientsCount: number;
  savedToast: boolean;
  openPopover: 'land' | 'chronicle' | null;
  onTogglePopover: (pop: 'land' | 'chronicle') => void;
  onOpenIsland: () => void;
  /** Overrides the copied link when this page's own address would open the TV view. */
  inviteUrl?: string;
  onSaveGame?: () => void;
  onShowHelp: () => void;
  onShowHotkeys?: () => void;
  cutscenesEnabled?: boolean;
  onToggleCutscenes?: () => void;
  onNewGame: () => void;
  onBackHome: () => void;
  flowClassName?: string;
  invadersClassName?: string;
}

export type SteamGameMenuProps = Pick<
  SteamFlowBarProps,
  | 'state'
  | 'lanRoomId'
  | 'lanConnected'
  | 'lanClientsCount'
  | 'savedToast'
  | 'inviteUrl'
  | 'onSaveGame'
  | 'onShowHelp'
  | 'onShowHotkeys'
  | 'cutscenesEnabled'
  | 'onToggleCutscenes'
  | 'onNewGame'
  | 'onBackHome'
>;

export const SteamGameMenu: React.FC<SteamGameMenuProps> = ({
  state,
  lanRoomId,
  lanConnected,
  lanClientsCount,
  savedToast,
  inviteUrl,
  onSaveGame,
  onShowHelp,
  onShowHotkeys,
  cutscenesEnabled = true,
  onToggleCutscenes,
  onNewGame,
  onBackHome,
}) => {
  const menuRef = useRef<HTMLDetailsElement>(null);
  const autoClose = useCutsceneAutoClose();
  const [leaving, setLeaving] = useState<(() => void) | null>(null);
  // Leaving ends a running match for this device, so it asks first.
  const leave = (how: () => void) => {
    closeMenu();
    if (state.winner) how();
    else setLeaving(() => how);
  };
  const [roomCopyState, setRoomCopyState] = useState<'copied' | 'failed' | null>(null);

  useEffect(() => {
    const closeOutside = (e: PointerEvent) => {
      if (menuRef.current?.open && e.target instanceof Node && !menuRef.current.contains(e.target)) {
        menuRef.current.open = false;
      }
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, []);

  const closeMenu = () => {
    if (menuRef.current) menuRef.current.open = false;
  };

  return (
    <>
    {leaving && (
      <AskFirst title="Leave the game?" yes="Leave" no="Keep playing" theme="forest" onYes={leaving} onNo={() => setLeaving(null)}>
        {lanRoomId ? `The others play on. You can come back to your seat with the code ${lanRoomId}.` : 'It stays on this device, and you can go on later.'}
      </AskFirst>
    )}
    <details ref={menuRef} className="si-flow-menu">
      <summary className="si-menu-parch-btn" aria-label="Game menu">
        {savedToast ? <Check size={15} /> : <Menu size={15} />}
        <span>{savedToast ? 'Saved' : 'Menu'}</span>
      </summary>
      <div className="si-flow-menu-sheet">
        <div style={{ padding: '4px 8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <strong style={{ fontFamily: 'var(--si-display)', color: '#f5dba5' }}>Spirit Island</strong>
          <SeedBadge seed={state.seed} />
        </div>
        {lanRoomId && (
          <div className="si-menu-info" style={{ justifyContent: 'space-between' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              {lanConnected ? <Wifi size={14} /> : <WifiOff size={14} />} Room {lanRoomId}, {lanClientsCount} here
            </span>
            <button
              type="button"
              className="si-menu-action"
              style={{ width: 'auto', padding: '3px 7px' }}
              title={roomCopyState === 'failed' ? 'Copy failed' : 'Copy the link for friends'}
              aria-label={roomCopyState === 'copied' ? 'Link copied' : 'Copy the link for friends'}
              onClick={async () => {
                const ok = await copyTextToClipboard(inviteUrl ?? buildRoomInviteUrl());
                setRoomCopyState(ok ? 'copied' : 'failed');
                setTimeout(() => setRoomCopyState(null), 2200);
              }}
            >
              {roomCopyState === 'copied' ? <Check size={13} /> : <Link2 size={13} />}
            </button>
          </div>
        )}
        {onSaveGame ? (
          <button
            type="button"
            className="si-menu-action"
            onClick={() => {
              closeMenu();
              onSaveGame();
            }}
          >
            <Save size={15} /> Save this game
          </button>
        ) : (
          <div className="si-menu-info">
            <Save size={14} /> Saved by itself
          </div>
        )}
        <button
          type="button"
          className="si-menu-action"
          onClick={() => {
            closeMenu();
            onShowHelp();
          }}
        >
          <BookOpenCheck size={15} /> All the rules
        </button>
        {onToggleCutscenes && (
          <button
            type="button"
            className="si-menu-action"
            onClick={onToggleCutscenes}
            aria-pressed={cutscenesEnabled}
          >
            <Swords size={15} />
            <span style={{ flex: 1 }}>Cutscenes</span>
            <span className={`si-menu-badge ${cutscenesEnabled ? 'is-on' : 'is-off'}`}>
              {cutscenesEnabled ? 'ON' : 'OFF'}
            </span>
          </button>
        )}
        {onToggleCutscenes && (
          <button
            type="button"
            className="si-menu-action"
            onClick={() => setCutsceneAutoClose(!autoClose)}
            aria-pressed={autoClose}
          >
            <Timer size={15} />
            <span style={{ flex: 1 }}>Auto-close cutscenes</span>
            <span className={`si-menu-badge ${autoClose ? 'is-on' : 'is-off'}`}>{autoClose ? 'ON' : 'OFF'}</span>
          </button>
        )}
        {onShowHotkeys && (
          <button
            type="button"
            className="si-menu-action"
            onClick={() => {
              closeMenu();
              onShowHotkeys();
            }}
          >
            <Keyboard size={15} /> Keyboard shortcuts <kbd className="si-kbd">?</kbd>
          </button>
        )}
        <WorkshopButton />
        <div className="si-menu-divider" />
        <button
          type="button"
          className="si-menu-action"
          onClick={() => leave(onNewGame)}
        >
          <RotateCcw size={15} /> {lanRoomId ? 'Leave room' : 'New game'}
        </button>
        <button
          type="button"
          className="si-menu-action"
          onClick={() => leave(onBackHome)}
        >
          <ArrowLeft size={15} /> All games
        </button>
      </div>
    </details>
    </>
  );
};

export const SteamFlowBar: React.FC<SteamFlowBarProps> = ({
  state,
  lanRoomId,
  lanConnected,
  lanClientsCount,
  savedToast,
  openPopover,
  onTogglePopover,
  onOpenIsland,
  onSaveGame,
  onShowHelp,
  onShowHotkeys,
  cutscenesEnabled = true,
  onToggleCutscenes,
  onNewGame,
  onBackHome,
  inviteUrl,
  flowClassName,
  invadersClassName,
}) => {
  const tokens = SPIRIT_ISLAND_DELUXE_ASSETS.tokens;

  return (
    <footer className="si-flow-bar" aria-label="What is going on">
      <div className="si-flow-cluster">
        <SteamGameMenu
          state={state}
          lanRoomId={lanRoomId}
          lanConnected={lanConnected}
          lanClientsCount={lanClientsCount}
          savedToast={savedToast}
          inviteUrl={inviteUrl}
          onSaveGame={onSaveGame}
          onShowHelp={onShowHelp}
          onShowHotkeys={onShowHotkeys}
          cutscenesEnabled={cutscenesEnabled}
          onToggleCutscenes={onToggleCutscenes}
          onNewGame={onNewGame}
          onBackHome={onBackHome}
        />
        <span className="tc-theme" data-theme="forest"><GuideButton guide={SPIRIT_ISLAND_GUIDE} onRules={onShowHelp} /></span>

        <div className="si-phase-readout">
          <strong>{phaseDisplayName(state)}</strong>
          <span>
            Turn {state.turn}
            {lanRoomId ? ` · Room ${lanRoomId}` : ''}
          </span>
        </div>
      </div>

      <button type="button" className={`si-flow-status${flowClassName ? ` ${flowClassName}` : ''}`} onClick={onOpenIsland}
        title="About the island: how you win, how you lose, and what each of these means">
        <span className="si-flow-tile" data-tone={state.isBlightedIsland || state.blightPool <= 2 ? 'bad' : 'good'}>
          <strong><img src={tokens.blight} alt="" />{state.blightPool}</strong>
          <small>Blight left</small>
        </span>
        <span className="si-flow-tile">
          <strong><img src={tokens.fear} alt="" />{Math.max(0, state.fearPoolMax - state.fearPool)}/{state.fearPoolMax}</strong>
          <small>Fear</small>
        </span>
        <span className="si-flow-tile" data-tone={state.earnedFearCards.length ? 'new' : undefined}>
          <strong>{state.earnedFearCards.length}</strong>
          <small>Fear cards</small>
        </span>
        <span className="si-flow-tile">
          <strong>{ROMAN[state.terrorLevel]}</strong>
          <small>Terror Level</small>
        </span>
        <span className="si-flow-goal">{terrorGoal(state)}</span>
      </button>

      <InvaderTrack state={state} className={`si-flow-invaders${invadersClassName ? ` ${invadersClassName}` : ''}`} onOpen={onOpenIsland} />

      <div className={`si-flow-cluster${flowClassName ? ` ${flowClassName}` : ''}`}>
        {tableBadges(state).map((badge) => (
          <button
            key={badge.name}
            type="button"
            className="si-flow-tile is-badge"
            onClick={onShowHelp}
            title={`${badge.title}${badge.title.endsWith('.') ? '' : '.'} Click for its rules.`}
          >
            <strong>{badge.value}</strong>
            <small>{badge.name}</small>
          </button>
        ))}

        <button type="button" className="si-flow-tile" aria-pressed={openPopover === 'land'} onClick={() => onTogglePopover('land')} title="About the land you clicked. Shortcut: L">
          <MapPin size={18} />
          <small>{state.selectedLandId ? shortLandName(state.selectedLandId) : 'Land'}</small>
        </button>

        <button type="button" className="si-flow-tile" aria-pressed={openPopover === 'chronicle'} onClick={() => onTogglePopover('chronicle')} title="What has happened so far. Shortcut: C">
          <ScrollText size={18} />
          <small>Log</small>
        </button>
      </div>
    </footer>
  );
};
