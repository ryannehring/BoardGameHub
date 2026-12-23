import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpenCheck,
  Castle,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleDot,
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
  Shield,
  Star,
  Swords,
  Timer,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { copyTextToClipboard } from '../../../hub/clipboard';
import { setCutsceneAutoClose, useCutsceneAutoClose } from '../../../hub/autoCloseCutscenes';
import { buildRoomInviteUrl } from '../../../hub/lanNetwork';
import { SeedBadge } from '../../../hub/SeedControls';
import {
  getEffectiveDefend,
  canBuild,
  canRavage,
  dahanLossFrom,
  invaderHealth,
  ravageAttack,
  isSacredSite,
  landMatchesInvaderCard,
} from '../engine/coreOps';
import { getPowerAvailability } from '../engine/gameEngine';
import { landName, ritualBlocker, tableBadges, terrorGoal } from '../tableRules';
import { BLIGHT_CARDS } from '../engine/powers';
import { landEffects } from './LandInspector';
import { spiritInnates } from '../engine/spirits';
import type {
  GameState,
  InvaderCard,
  InvaderCardTerrain,
  InvaderSubPhase,
  LandState,
} from '../engine/types';
import { SPIRIT_ISLAND_DELUXE_ASSETS } from '../spiritIslandCutoutAssets';
import { workshopMediaUrl } from '../workshopArt';
import { TERRAIN_META } from './ElementIcon';
import { WorkshopButton } from './WorkshopButton';

export const ROMAN = { 1: 'I', 2: 'II', 3: 'III' } as const;

export const INVADER_STEPS: Record<InvaderSubPhase, { step: number; title: string; action: string }> = {
  blighted_island: { step: 1, title: 'Blighted Island', action: 'Check Island' },
  fear: { step: 2, title: 'Earned Fear', action: 'Resolve Fear' },
  immigration: { step: 3, title: 'Extra Build', action: 'Resolve extra Build' },
  ravage: { step: 3, title: 'Ravage', action: 'Resolve Ravage' },
  build: { step: 4, title: 'Build', action: 'Resolve Build' },
  explore: { step: 5, title: 'Explore', action: 'Reveal & Explore' },
  advance: { step: 6, title: 'Advance Invaders', action: 'Start Slow Powers' },
};

/** England's extra Build adds a step between Fear and Ravage. */
export function invaderStepOf(state: GameState, sub: InvaderSubPhase) {
  const step = INVADER_STEPS[sub];
  const extra = Boolean(state.immigrationSlot) || sub === 'immigration';
  return { ...step, step: step.step + (extra && step.step > 2 && sub !== 'immigration' ? 1 : 0), total: extra ? 7 : 6 };
}

const FRONT_ART: Record<InvaderCardTerrain, string> = {
  jungle: '7e4d76fa',
  mountain: '629b5a0f',
  sands: 'b8182b66',
  wetlands: 'f8f7fea2',
  coastal: 'e8c6bc47',
  jungle_mountain: '34c1b033',
  jungle_sands: 'e8a6abb2',
  jungle_wetlands: 'ecf83849',
  mountain_sands: 'ebc13f22',
  mountain_wetlands: 'ef86b6a6',
  sands_wetlands: 'ea303f34',
};
const ESCALATION_ART: Partial<Record<InvaderCardTerrain, string>> = {
  jungle: 'e1b819eb',
  mountain: 'd923c722',
  sands: 'ebc99ecc',
  wetlands: '725819d7',
};
const BACK_ART = { 1: 'b154befd', 2: 'c6ff3381', 3: '1ed9753b' } as const;

export function invaderCardArt(card: InvaderCard | null, deckStage?: InvaderCard['stage']): string | null {
  return card
    ? (card.hasEscalation && ESCALATION_ART[card.terrain]) || FRONT_ART[card.terrain]
    : deckStage
    ? BACK_ART[deckStage]
    : null;
}

export function phaseDisplayName(state: GameState): string {
  switch (state.phase) {
    case 'spirit_phase':
      return 'Spirit Phase';
    case 'fast_powers':
      return 'Fast Power Phase';
    case 'invader_phase':
      return state.invaderSubPhase
        ? `Invader · ${INVADER_STEPS[state.invaderSubPhase].title}`
        : 'Invader Phase';
    case 'slow_powers':
      return 'Slow Power Phase';
    case 'game_over':
      return state.winner === 'spirits' ? 'Spirit Victory' : 'Invader Victory';
    default:
      return 'Setup';
  }
}

function getRibbonMessage(
  state: GameState,
  controlledPlayerId: string | null
): { title: string; text: string } {
  if (state.pending) {
    if (
      controlledPlayerId &&
      'playerId' in state.pending &&
      state.pending.playerId !== controlledPlayerId
    ) {
      const owner = state.players.find((p) => p.id === (state.pending as { playerId?: string }).playerId);
      return { title: 'Teammate Acting', text: `Waiting for ${owner?.name ?? 'teammate'}...` };
    }
    return { title: 'Action Required', text: 'Complete the highlighted prompt on the island.' };
  }

  if (state.phase === 'spirit_phase') {
    const active = controlledPlayerId
      ? state.players.find((p) => p.id === controlledPlayerId) ?? state.players[state.activePlayerIndex]
      : state.players[state.activePlayerIndex];
    if (!active) return { title: 'Spirit Phase', text: 'Choose a spirit seat.' };
    if (!active.growthDone) {
      return { title: 'Growth', text: 'Click a growth group beside your spirit to use it.' };
    }
    if (!active.readyForNextPhase) {
      return {
        title: 'Play Powers',
        text: 'Open your hand to play power cards, then finish playing cards.',
      };
    }
    const waiting = state.players.filter((p) => !p.readyForNextPhase).map((p) => p.name);
    return {
      title: 'Spirit Ready',
      text: waiting.length
        ? `Waiting on ${waiting.join(', ')} to finish Spirit Phase.`
        : 'Advancing to Fast Powers...',
    };
  }

  if (state.phase === 'fast_powers' || state.phase === 'slow_powers') {
    const label = state.phase === 'fast_powers' ? 'Fast Powers' : 'Slow Powers';
    const anyReady = state.players.some(
      (p) =>
        p.played.some((id) => getPowerAvailability(state, p, 'card', id).canUse) ||
        spiritInnates(p.spiritId).some((innate) => getPowerAvailability(state, p, 'innate', innate.id).canUse)
    );
    return {
      title: label,
      text: anyReady
        ? 'Click any glowing card or innate power around the island to use it.'
        : `No more ${label.toLowerCase()} ready. Click Finish Using Powers.`,
    };
  }

  if (state.phase === 'invader_phase' && state.invaderSubPhase) {
    const step = invaderStepOf(state, state.invaderSubPhase);
    return {
      title: `Invader Step ${step.step}/${step.total}`,
      text: `Click "${step.action}" or Auto on the right to resolve ${step.title}.`,
    };
  }

  return { title: 'Spirit Island', text: state.winLossReason ?? 'Defend the island!' };
}

// ---------------------------------------------------------------- Left Vine Instruction Ribbon

export const SteamLeftRibbon: React.FC<{
  state: GameState;
  controlledPlayerId: string | null;
  setupClassName?: string;
}> = ({ state, controlledPlayerId, setupClassName }) => {
  const [collapsed, setCollapsed] = useState(false);
  const { title, text } = getRibbonMessage(state, controlledPlayerId);
  return (
    <div className="si-left-ribbon" aria-live="polite">
      <div className={setupClassName} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        {!collapsed && (
          <div className="si-left-ribbon-card">
            <div className="si-left-ribbon-title">{title}</div>
            <div>{text}</div>
          </div>
        )}
        <button
          type="button"
          className="si-ribbon-toggle"
          onClick={() => setCollapsed((v) => !v)}
          title={collapsed ? 'Show turn guidance' : 'Hide turn guidance'}
          aria-label={collapsed ? 'Show turn guidance' : 'Hide turn guidance'}
        >
          {collapsed ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
        </button>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------- Right Edge Phase CTA Dock

export const SteamRightFlowDock: React.FC<{
  state: GameState;
  controlledPlayerId: string | null;
  handOpen: boolean;
  onToggleHand: () => void;
  onToggleReady: (playerId: string) => void;
  onAdvancePowers: () => void;
  onStepInvader: () => void;
  onAutoRunInvader: () => void;
  onRitual: () => void;
  setupClassName?: string;
}> = ({
  state,
  controlledPlayerId,
  handOpen,
  onToggleHand,
  onToggleReady,
  onAdvancePowers,
  onStepInvader,
  onAutoRunInvader,
  onRitual,
  setupClassName,
}) => {
  const activePlayer = controlledPlayerId
    ? state.players.find((p) => p.id === controlledPlayerId) ?? state.players[state.activePlayerIndex]
    : state.players[state.activePlayerIndex];

  const canActSpirit =
    state.phase === 'spirit_phase' &&
    activePlayer &&
    activePlayer.growthDone &&
    (!controlledPlayerId || controlledPlayerId === activePlayer.id);

  const powersPhase = state.phase === 'fast_powers' || state.phase === 'slow_powers';
  const noRitual = powersPhase && state.scenario === 'terror' ? ritualBlocker(state) : null;
  const invaderStep =
    state.phase === 'invader_phase' && state.invaderSubPhase
      ? INVADER_STEPS[state.invaderSubPhase]
      : null;

  return (
    <div className="si-right-flow-dock">
      <div
        className={setupClassName}
        style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8 }}
      >
        {canActSpirit && activePlayer && (
          <button
            type="button"
            className={`si-steam-cta ${activePlayer.readyForNextPhase ? 'secondary' : 'emerald'}`}
            disabled={Boolean(state.pending)}
            onClick={() => onToggleReady(activePlayer.id)}
            title="Shortcut: Space"
          >
            {activePlayer.readyForNextPhase
              ? 'Cancel Ready'
              : state.players.length > 1
              ? `Finish (${activePlayer.name})`
              : 'Finish Playing Cards'}
            <kbd className="si-kbd">Space</kbd>
          </button>
        )}

        {powersPhase && state.scenario === 'terror' && (
          <>
            <button
              type="button"
              className="si-steam-cta emerald"
              disabled={Boolean(state.pending) || noRitual !== null}
              onClick={onRitual}
              title={noRitual ?? 'Choose the land, then pay 3 Energy and destroy 3 Presence'}
            >
              Ritual of Terror ({state.rituals ?? 0}/3)
            </button>
            {noRitual && <span className="si-dock-note">{noRitual}</span>}
          </>
        )}

        {powersPhase && (
          <button
            type="button"
            className="si-steam-cta"
            disabled={Boolean(state.pending)}
            onClick={onAdvancePowers}
            title="Shortcut: Space"
          >
            Finish Using Powers <kbd className="si-kbd">Space</kbd>
          </button>
        )}

        {invaderStep && (
          <>
            <button
              type="button"
              className="si-steam-cta"
              disabled={Boolean(state.pending)}
              onClick={onStepInvader}
              title="Shortcut: Space"
            >
              <Play size={14} /> {invaderStep.action} <kbd className="si-kbd">Space</kbd>
            </button>
            <button
              type="button"
              className="si-steam-cta secondary"
              disabled={Boolean(state.pending)}
              onClick={onAutoRunInvader}
              title="Auto-resolve Invader steps (pauses for choices) — Shortcut: A"
            >
              <FastForward size={13} /> Auto Invader <kbd className="si-kbd">A</kbd>
            </button>
          </>
        )}

        <button
          type="button"
          className="si-steam-cta secondary"
          onClick={onToggleHand}
          title="Show or hide your Power Cards hand — Shortcut: H"
        >
          <Layers size={13} /> {handOpen ? 'Hide Hand' : 'Show Hand'} <kbd className="si-kbd">H</kbd>
        </button>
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
  onInspectBlightCard: () => void;
  onInspectLastFearCard: () => void;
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
              {lanConnected ? <Wifi size={14} /> : <WifiOff size={14} />} Room {lanRoomId} ({lanClientsCount})
            </span>
            <button
              type="button"
              className="si-menu-action"
              style={{ width: 'auto', padding: '3px 7px' }}
              title={roomCopyState === 'failed' ? 'Copy failed' : 'Copy invite link'}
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
            <Save size={15} /> Save game locally
          </button>
        ) : (
          <div className="si-menu-info">
            <Save size={14} /> LAN server autosave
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
          <BookOpenCheck size={15} /> Rules &amp; victory guide
        </button>
        {onToggleCutscenes && (
          <button
            type="button"
            className="si-menu-action"
            onClick={onToggleCutscenes}
            aria-pressed={cutscenesEnabled}
          >
            <Swords size={15} />
            <span style={{ flex: 1 }}>Action Cutscenes</span>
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
          onClick={() => {
            closeMenu();
            onNewGame();
          }}
        >
          <RotateCcw size={15} /> {lanRoomId ? 'Leave room' : 'New game'}
        </button>
        <button
          type="button"
          className="si-menu-action"
          onClick={() => {
            closeMenu();
            onBackHome();
          }}
        >
          <ArrowLeft size={15} /> Back to Board Game Hub
        </button>
      </div>
    </details>
  );
};

function FlowInvaderCard({
  label,
  card,
  deckStage,
  current,
}: {
  label: string;
  card: InvaderCard | null;
  deckStage?: InvaderCard['stage'];
  current: boolean;
}) {
  const art = invaderCardArt(card, deckStage);
  const tooltip = card
    ? `${label}: ${card.label} (Stage ${ROMAN[card.stage]}${card.hasEscalation ? ', Escalation' : ''})`
    : deckStage
    ? `${label}: Stage ${ROMAN[deckStage]} face down`
    : `${label}: Empty`;
  return (
    <div className={`si-flow-inv-slot ${current ? 'current' : ''}`} title={tooltip}>
      <div className="si-flow-inv-card">
        {art ? (
          <img src={workshopMediaUrl('thumbs/' + art)} alt={tooltip} draggable={false} />
        ) : (
          <CircleDot size={14} opacity={0.35} />
        )}
      </div>
      <span>{label}</span>
    </div>
  );
}

export const SteamFlowBar: React.FC<SteamFlowBarProps> = ({
  state,
  lanRoomId,
  lanConnected,
  lanClientsCount,
  savedToast,
  openPopover,
  onTogglePopover,
  onInspectBlightCard,
  onInspectLastFearCard,
  onSaveGame,
  onShowHelp,
  onShowHotkeys,
  cutscenesEnabled = true,
  onToggleCutscenes,
  onNewGame,
  onBackHome,
  flowClassName,
  invadersClassName,
}) => {
  const fearEarnedThisCard = Math.max(0, state.fearPoolMax - state.fearPool);
  const sub = state.phase === 'invader_phase' ? state.invaderSubPhase : null;
  const blightCard =
    state.isBlightedIsland && state.blightCardId ? BLIGHT_CARDS[state.blightCardId] : null;

  return (
    <footer className="si-flow-bar" aria-label="Game flow and island status">
      {/* Left: Menu + Phase & Turn */}
      <div className="si-flow-cluster">
        <SteamGameMenu
          state={state}
          lanRoomId={lanRoomId}
          lanConnected={lanConnected}
          lanClientsCount={lanClientsCount}
          savedToast={savedToast}
          onSaveGame={onSaveGame}
          onShowHelp={onShowHelp}
          onShowHotkeys={onShowHotkeys}
          cutscenesEnabled={cutscenesEnabled}
          onToggleCutscenes={onToggleCutscenes}
          onNewGame={onNewGame}
          onBackHome={onBackHome}
        />

        <div className="si-phase-readout">
          <strong>{phaseDisplayName(state)}</strong>
          <span>
            Turn {state.turn}
            {lanRoomId ? ` · Room ${lanRoomId}` : ''}
          </span>
        </div>
      </div>

      {/* Center-Left: Blight, Fear Pool, Earned Fear Cards, Terror Level */}
      <div className={`si-flow-cluster${flowClassName ? ` ${flowClassName}` : ''}`}>
        <button
          type="button"
          className={`si-flow-tile ${state.isBlightedIsland ? 'blighted' : 'healthy'}`}
          onClick={onInspectBlightCard}
          title={
            blightCard
              ? `${blightCard.name}: ${blightCard.ongoingText}`
              : `${state.blightPool} Blight remaining on the Healthy Island card`
          }
        >
          <strong className="si-flow-tile-val">
            <img src={SPIRIT_ISLAND_DELUXE_ASSETS.tokens.blight} alt="" className="si-flow-tok" />
            {state.blightPool}
          </strong>
          <small>{state.isBlightedIsland ? 'Blighted' : 'Healthy'}</small>
        </button>

        <button
          type="button"
          className="si-flow-tile"
          onClick={onInspectLastFearCard}
          title={`Fear generated: ${fearEarnedThisCard}/${state.fearPoolMax} (${state.fearPool} more to earn a Fear card; ${state.fearDeck.length} left in Fear deck)`}
        >
          <strong className="si-flow-tile-val">
            <img src={SPIRIT_ISLAND_DELUXE_ASSETS.tokens.fear} alt="" className="si-flow-tok" />
            {fearEarnedThisCard}/{state.fearPoolMax}
          </strong>
          <small>Fear</small>
        </button>

        <button
          type="button"
          className="si-flow-tile dark"
          onClick={onInspectLastFearCard}
          title={`${state.earnedFearCards.length} earned Fear cards waiting for Invader Phase`}
        >
          <strong>{state.earnedFearCards.length}</strong>
          <small>Cards</small>
        </button>

        <div
          className="si-flow-tile dark"
          title={
            `Terror Level ${ROMAN[state.terrorLevel]}: ${terrorGoal(state)}`
          }
        >
          <strong>TL {ROMAN[state.terrorLevel]}</strong>
          <small>Terror</small>
        </div>
      </div>

      {/* Center: Invader Action Track (RAVAGE | BUILD | EXPLORE) */}
      <div
        className={`si-flow-invaders${invadersClassName ? ` ${invadersClassName}` : ''}`}
        aria-label="Invader cards"
      >
        {state.immigrationSlot && (
          <FlowInvaderCard label="+Build" card={state.immigrationCard ?? null} current={sub === 'immigration'} />
        )}
        <FlowInvaderCard label="Ravage" card={state.ravageCard} current={sub === 'ravage'} />
        <FlowInvaderCard label="Build" card={state.buildCard} current={sub === 'build'} />
        <FlowInvaderCard
          label={`Explore (${state.invaderDeck.length})`}
          card={state.exploreCard}
          deckStage={state.invaderDeck[0]?.stage}
          current={sub === 'explore'}
        />
      </div>

      {/* Center-Right: Minor & Major Power Decks + Adversary + Chronicle/Land toggles */}
      <div className={`si-flow-cluster${flowClassName ? ` ${flowClassName}` : ''}`}>
        <div className="si-flow-deck" title={`Minor Power Deck: ${state.minorDeck.length} remaining`}>
          <div className="si-flow-deck-img">
            <img src={workshopMediaUrl('thumbs/1714ce4e')} alt="" style={{ opacity: 0.35 }} />
            <span className="si-flow-deck-count">{state.minorDeck.length}</span>
          </div>
          <span>Minor</span>
        </div>

        <div className="si-flow-deck" title={`Major Power Deck: ${state.majorDeck.length} remaining`}>
          <div className="si-flow-deck-img" style={{ background: '#3a2a1a' }}>
            <span className="si-flow-deck-count">{state.majorDeck.length}</span>
          </div>
          <span>Major</span>
        </div>

        {tableBadges(state).map((badge) => (
          <button
            key={badge.name}
            type="button"
            className="si-flow-tile dark"
            onClick={onShowHelp}
            title={`${badge.title}${badge.title.endsWith('.') ? '' : '.'} Click for its rules.`}
          >
            <strong style={{ fontSize: 15 }}>{badge.value}</strong>
            <small>{badge.name}</small>
          </button>
        ))}

        <button
          type="button"
          className={`si-flow-tile ${openPopover === 'land' ? 'healthy' : ''}`}
          onClick={() => onTogglePopover('land')}
          title="Inspect selected land details & Ravage forecast"
        >
          <MapPin size={17} />
          <small>{state.selectedLandId ? landName(state.selectedLandId) : 'Land'}</small>
        </button>

        <button
          type="button"
          className={`si-flow-tile ${openPopover === 'chronicle' ? 'healthy' : ''}`}
          onClick={() => onTogglePopover('chronicle')}
          title="Open Expedition Chronicle log"
        >
          <ScrollText size={17} />
          <small>Log ({state.log.length})</small>
        </button>
      </div>
    </footer>
  );
};

// ---------------------------------------------------------------- Floating Land & Chronicle Drawers

export const FloatingLandDrawer: React.FC<{
  state: GameState;
  onClose: () => void;
}> = ({ state, onClose }) => {
  const land: LandState | null = state.selectedLandId ? state.lands[state.selectedLandId] : null;
  if (!land) {
    return (
      <div className="si-floating-drawer" role="dialog" aria-modal="false" aria-label="Land Inspector">
        <div className="si-floating-drawer-head">
          <h3>Land Inspector</h3>
          <button
            type="button"
            className="si-medallion-expand"
            style={{ position: 'static' }}
            aria-label="Close land inspector"
            onClick={onClose}
          >
            <X size={14} />
          </button>
        </div>
        <p style={{ margin: 0, fontSize: 12.5 }}>
          Click any land on the island to inspect its Invaders, Dahan, Presence, Tokens, and Ravage
          forecast.
        </p>
      </div>
    );
  }

  const defend = getEffectiveDefend(state, land);
  const attack = ravageAttack(state, land);
  const dmg = Math.max(0, attack - defend);
  const survivors = land.dahan - dahanLossFrom(land, dmg).lost;
  const counter = 2 * (land.dahanStrikeSimultaneous ? land.dahan : survivors);
  const ravaging =
    canRavage(land) && landMatchesInvaderCard(land, state.ravageCard);
  const building =
    canBuild(state, land) && (landMatchesInvaderCard(land, state.buildCard) || landMatchesInvaderCard(land, state.immigrationCard ?? null));
  const presences = state.players.filter((p) => (land.presence[p.id] ?? 0) > 0);

  return (
    <div
      className="si-floating-drawer"
      role="dialog"
      aria-modal="false"
      aria-label={`Land ${land.id} Inspector`}
    >
      <div className="si-floating-drawer-head">
        <h3>
          {land.isOcean ? landName(land.id) : <>Land {land.id} · {TERRAIN_META[land.terrain].label}</>}
        </h3>
        <button
          type="button"
          className="si-medallion-expand"
          style={{ position: 'static' }}
          aria-label="Close land inspector"
          onClick={onClose}
        >
          <X size={14} />
        </button>
      </div>

      <div className="si-land-content" style={{ fontSize: 12.5, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div className="si-land-facts" style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
          <span>{land.isOcean ? 'Coastal Wetland for Powers' : land.isCoastal ? 'Coastal' : 'Inland'}</span>
          {state.innerLandIds?.includes(land.id) && <span>Inner land</span>}
          <span className="si-land-fact-tok">
            <img src={SPIRIT_ISLAND_DELUXE_ASSETS.tokens.dahan} alt="" className="si-flow-tok" />
            {land.dahan} Dahan
          </span>
          <span className="si-land-fact-tok">
            <img src={SPIRIT_ISLAND_DELUXE_ASSETS.tokens.blight} alt="" className="si-flow-tok" />
            {land.blight} Blight
          </span>
          {defend > 0 && (
            <span>
              <Shield size={11} /> Defend {defend}
            </span>
          )}
          {(land.wilds ?? 0) > 0 && <span>Wilds ×{land.wilds}</span>}
          {(land.disease ?? 0) > 0 && <span>Disease ×{land.disease}</span>}
          {(land.beasts ?? 0) > 0 && <span>Beasts ×{land.beasts}</span>}
          {landEffects(land).map((effect) => <span key={effect}>{effect}</span>)}
        </div>

        {ravaging && (
          <div style={{ padding: '6px 8px', borderRadius: 5, background: 'rgba(180,45,25,0.12)', border: '1px solid rgba(180,45,25,0.35)' }}>
            <strong>
              <Swords size={12} /> Ravage Forecast:
            </strong>{' '}
            {attack} atk − {defend} def = {dmg} dmg ({dmg >= 2 && !land.preventBlight ? 'Blights' : 'Safe'}).{' '}
            {land.dahan > 0 && `${survivors} Dahan counter for ${counter}.`}
          </div>
        )}

        {building && (
          <div style={{ padding: '5px 8px', borderRadius: 5, background: 'rgba(166,114,32,0.14)' }}>
            <Castle size={12} /> {(land.disease ?? 0) > 0 ? 'Disease blocks Build.' : 'Invaders will Build here.'}
          </div>
        )}

        <div>
          <strong>Invaders ({land.invaders.length}):</strong>{' '}
          {land.invaders.length === 0 ? (
            'None'
          ) : (
            <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: 6, verticalAlign: 'middle' }}>
              {land.invaders.map((u) => (
                <span key={u.id} className="si-land-fact-tok">
                  <img src={SPIRIT_ISLAND_DELUXE_ASSETS.tokens[u.type]} alt={u.type} className="si-flow-tok" />
                  {u.type} ({invaderHealth(state, u) - u.damage}/{invaderHealth(state, u)} HP{u.strife ? `, ${u.strife} Strife` : ''})
                </span>
              ))}
            </span>
          )}
        </div>

        <div>
          <strong>Presence:</strong>{' '}
          {presences.length === 0
            ? 'None'
            : presences.map((p) => (
                <span key={p.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 3, marginRight: 8 }}>
                  <img src={SPIRIT_ISLAND_DELUXE_ASSETS.tokens.presence} alt="" className="si-flow-tok" />
                  <CircleDot size={11} color={p.color} /> {p.name} ({land.presence[p.id]}
                  {isSacredSite(p, land) ? ' ★' : ''})
                </span>
              ))}
        </div>

        <div style={{ fontSize: 11.5, opacity: 0.8 }}>
          <strong>Adjacent:</strong> {land.adjacentLandIds.map(landName).join(', ') || 'None while no Presence is on this board'}
        </div>
      </div>
    </div>
  );
};

export const FloatingChronicleDrawer: React.FC<{
  state: GameState;
  onClose: () => void;
}> = ({ state, onClose }) => (
  <div className="si-floating-drawer" role="dialog" aria-modal="false" aria-label="Chronicle">
    <div className="si-floating-drawer-head">
      <h3>Chronicle ({state.log.length})</h3>
      <button
        type="button"
        className="si-medallion-expand"
        style={{ position: 'static' }}
        aria-label="Close chronicle"
        onClick={onClose}
      >
        <X size={14} />
      </button>
    </div>
    <ol className="si-turn-log">
      {[...state.log].reverse().slice(0, 45).map((entry, i) => (
        <li key={`${entry.id}-${i}`}>
          <strong>T{entry.turn}:</strong> {entry.message}
        </li>
      ))}
    </ol>
  </div>
);
