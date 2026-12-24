import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { TableDialog } from '../../hub/TableDialog';
import {
  ArrowLeftRight,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Crown,
  Eye,
  Flame,
  Info,
  Keyboard,
  Layers,
  Maximize2,
  Play,
  ScrollText,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  Users,
  Wifi,
  X,
  ZoomIn,
  ZoomOut,
  Zap,
} from 'lucide-react';
import { CardHandFan } from '../../hub/CardHandFan';
import {
  CombatCutsceneModal,
  HotkeysGuideModal,
  type HotkeySpec,
} from '../../hub/CombatCutsceneShell';
import { GameMenu } from '../../hub/GameMenu';
import { generateNumericRoomCode } from '../../hub/lanNetwork';
import { SeedInputRow } from '../../hub/SeedControls';
import { SetupStageToast, useSetupChoreography, type SetupWave } from '../../hub/useSetupChoreography';
import { useIsPhone, useIsTouch } from '../../hub/useViewport';
import { useLanRoom } from '../../hub/useLanRoom';
import { useSeedForOneGame } from '../../hub/useSeedForOneGame';
import { isTypingInInput, useCutscenesPreference } from '../../hub/useTabletopPreferences';
import type { GameAppProps } from '../../hub/types';
import { chooseAiAction } from './ai';
import { DIU_ASSETS, DIU_CARD_ASSETS, DIU_LEADER_ASSETS, DIU_TOKEN_ASSETS } from './assets';
import {
  BOARD_SPACES,
  CARDS,
  CONFLICTS,
  CONTRACTS,
  FACTION_META,
  INTRIGUES,
  LEADERS,
  LEADER_ORDER,
  SPACE_ICON_META,
} from './data';
import { DuneBoard } from './DuneBoard';
import { DuneHelpCard, type DuneInspectTarget } from './DuneHelpCard';
import { DunePhoneTable } from './DunePhoneTable';
import { DunePileViewerModal, DunePromptModal, RivalInspectorModal } from './DuneModals';
import {
  applyAction,
  canPlayIntrigue,
  createInitialState,
  getActivePrompt,
  getCurrentActorId,
  getLegalCardsForSpace,
  getLegalSpacesForCard,
  getPlayer,
  getPlayerConflictStrength,
  previewRevealTotals,
} from './engine';
import type {
  BoardSpaceId,
  DuneAction,
  DuneUprisingState,
  LeaderId,
  ObservationPostId,
  SetupPlayerConfig,
} from './types';
import './dune.css';

const DUNE_SETUP_WAVES: readonly SetupWave[] = [
  { id: 'board', label: 'Unfolding Arrakis Cartographic Board…', delayMs: 0 },
  { id: 'landmarks', label: 'Raising the Shield Wall & Conflict I…', delayMs: 280 },
  { id: 'tracks', label: 'Aligning Faction Influence Tracks…', delayMs: 560 },
  { id: 'pieces', label: 'Deploying Imperium Row & Spy Posts…', delayMs: 880 },
  { id: 'hand', label: 'Dealing Opening 5-Card Hand…', delayMs: 1220 },
];

const DUNE_HOTKEYS: HotkeySpec[] = [
  { keys: ['1–9'], label: 'Select hand card (or choose prompt option)' },
  { keys: ['←', '→', 'Tab'], label: 'Cycle legal glowing board spaces' },
  { keys: ['Enter'], label: 'Send Agent to focused space / Confirm Reveal' },
  { keys: ['P'], label: 'Toggle Peek Board during Combat Cutscene or Choice' },
  { keys: ['H'], label: 'Tuck / Expand Player Hand tray' },
  { keys: ['M'], label: 'Expand / Close Full-Art Imperium Market gallery' },
  { keys: ['L'], label: 'Toggle Chronicle Action Log drawer' },
  { keys: ['G'], label: 'Toggle Dune: Imperium – Uprising Field Guide' },
  { keys: ['+', '-', '0'], label: 'Zoom Arrakis board in / out / reset 100%' },
  { keys: ['Esc'], label: 'Cancel card selection, close modal, or return from Peek' },
  { keys: ['?'], label: 'Toggle this Keyboard Hotkeys guide' },
];

const DEFAULT_SEATS: SetupPlayerConfig[] = [
  { name: 'You', isAi: false, leaderId: 'muad-dib' },
  { name: 'Feyd-Rautha AI', isAi: true, leaderId: 'feyd-rautha' },
  { name: 'Lady Jessica AI', isAi: true, leaderId: 'lady-jessica' },
  { name: 'Shaddam IV AI', isAi: true, leaderId: 'shaddam-iv' },
];

export const DuneApp: React.FC<
  GameAppProps & { /** Opens the six-player team game, optionally in a room. */ onOpenTeams?: (room?: string | null) => void }
> = ({ initialRoomCode, onBackHome, onOpenTeams }) => {
  const isPhone = useIsPhone();
  const isTouch = useIsTouch();

  // ── Setup & Mode State ──
  const [setupMode, setSetupMode] = useState<'ai' | 'local' | 'lan'>(
    initialRoomCode ? 'lan' : 'ai'
  );
  const [playerCount, setPlayerCount] = useState<number>(3);
  const [seatConfigs, setSeatConfigs] = useState<SetupPlayerConfig[]>(DEFAULT_SEATS);
  const [seedInput, setSeedInput] = useState<string>('');
  const [lanPlayerName, setLanPlayerName] = useState<string>('Atreides Envoy');
  const [lanJoinCode, setLanJoinCode] = useState<string>(initialRoomCode ?? '');

  // ── Active Match State ──
  const [gameState, setGameState] = useState<DuneUprisingState | null>(null);
  const [selectedCardUid, setSelectedCardUid] = useState<string | null>(null);
  const [selectedSpaceId, setSelectedSpaceId] = useState<BoardSpaceId | null>(null);
  const [hoveredCardDefId, setHoveredCardDefId] = useState<string | null>(null);
  const [marketExpanded, setMarketExpanded] = useState<boolean>(false);
  const [dockTab, setDockTab] = useState<'market' | 'contracts'>('market');
  const [aiSpeed, setAiSpeed] = useState<'normal' | 'fast' | 'turbo'>(() => {
    try {
      const saved = window.localStorage.getItem('bgh-diu-ai-speed');
      if (saved === 'normal' || saved === 'fast' || saved === 'turbo') return saved;
    } catch {
      // ignore storage errors
    }
    return 'fast';
  });
  const [pileViewer, setPileViewer] = useState<'deck' | 'playArea' | 'discard' | null>(null);
  const [focusedSpaceIdx, setFocusedSpaceIdx] = useState<number>(0);
  const [handTucked, setHandTucked] = useState<boolean>(false);
  const [logOpen, setLogOpen] = useState<boolean>(false);
  const [inspectTarget, setInspectTarget] = useState<DuneInspectTarget | null>(null);
  const [inspectNote, setInspectNote] = useState<string | undefined>(undefined);
  const [rivalInspectId, setRivalInspectId] = useState<string | null>(null);
  const [hotkeysOpen, setHotkeysOpen] = useState<boolean>(false);
  const [boardZoom, setBoardZoom] = useState<number>(1);
  const [peekBoard, setPeekBoard] = useState<boolean>(false);
  const [seenCombatReportId, setSeenCombatReportId] = useState<number>(0);
  const [activeCutsceneId, setActiveCutsceneId] = useState<number | null>(null);
  const [aiToast, setAiToast] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const { cutscenesEnabled, setCutscenesEnabled } = useCutscenesPreference('dune-imperium-uprising');
  const aiToastTimerRef = useRef<number | null>(null);

  // ── LAN Room Integration ──
  const lan = useLanRoom<DuneUprisingState>({
    gameType: 'dune-imperium-uprising',
    initialRoomCode,
    maxPlayers: 4,
    setLocalState: setGameState,
    onStateSync: (synced, payload) => {
      // A room code can belong to the six-player game or the printed 1–4 player game, which have their own tables.
      if (payload.lobby?.settings?.mode === 'six' || payload.lobby?.settings?.mode === 'std') {
        onOpenTeams?.(payload.roomId);
        return;
      }
      if (synced) {
        setGameState(synced);
        setSelectedCardUid(null);
      }
    },
  });
  useSeedForOneGame(gameState, lan.roomId, setSeedInput);

  const isLanActive = Boolean(lan.roomId);
  const isLanHost = !isLanActive || lan.lobby?.hostClientId === lan.clientId;

  // ── Staged Setup Choreography ──
  const setupAnim = useSetupChoreography({
    matchKey: gameState ? `${gameState.seed}-${gameState.players.length}` : null,
    waves: DUNE_SETUP_WAVES,
    enabled: Boolean(gameState && gameState.round === 1 && gameState.log.length <= 2),
  });

  // ── Derived Turn / Perspective State ──
  const currentActorId = gameState ? getCurrentActorId(gameState) : null;
  const activePrompt = gameState ? getActivePrompt(gameState) : null;
  const currentActor =
    gameState && currentActorId ? getPlayer(gameState, currentActorId) : null;

  const canActLocally = useMemo(() => {
    if (!gameState || !currentActor || gameState.phase === 'game-over') return false;
    if (currentActor.isAi) return false;
    if (isLanActive) {
      return lan.controlledPlayerId === currentActor.id;
    }
    return true;
  }, [gameState, currentActor, isLanActive, lan.controlledPlayerId]);

  // Which player's hand/tableau to display at the bottom
  const perspectivePlayer = useMemo(() => {
    if (!gameState) return null;
    if (isLanActive && lan.controlledPlayerId) {
      return gameState.players.find((p) => p.id === lan.controlledPlayerId) ?? gameState.players[0]!;
    }
    // In local hotseat, show active human player; in vs-AI, keep human player pinned so tabs/hand never jump during AI turns!
    const humanPlayers = gameState.players.filter((p) => !p.isAi);
    if (humanPlayers.length === 1) {
      return humanPlayers[0]!;
    }
    if (currentActor && !currentActor.isAi) {
      return currentActor;
    }
    return humanPlayers[0] ?? gameState.players[0]!;
  }, [gameState, isLanActive, lan.controlledPlayerId, currentActor]);

  const legalSpacesForSelected = useMemo<BoardSpaceId[]>(() => {
    if (!gameState || !canActLocally || !perspectivePlayer || !selectedCardUid) return [];
    if (perspectivePlayer.id !== currentActorId) return [];
    return getLegalSpacesForCard(gameState, perspectivePlayer.id, selectedCardUid);
  }, [gameState, canActLocally, perspectivePlayer, selectedCardUid, currentActorId]);

  const focusedSpaceId =
    legalSpacesForSelected.length > 0
      ? legalSpacesForSelected[focusedSpaceIdx % legalSpacesForSelected.length] ?? null
      : null;

  const activeSpyPromptPosts = useMemo<ObservationPostId[] | null>(() => {
    if (!activePrompt || activePrompt.kind !== 'place-spy') return null;
    if (!canActLocally) return null;
    return activePrompt.eligiblePosts;
  }, [activePrompt, canActLocally]);

  // ── Pure Action Dispatcher (Local + LAN Safe) ──
  const dispatchAction = useCallback(
    (action: DuneAction) => {
      setActionError(null);
      const run = (prev: DuneUprisingState): DuneUprisingState => {
        try {
          return applyAction(prev, action);
        } catch (err) {
          setActionError(err instanceof Error ? err.message : 'Illegal action');
          return prev;
        }
      };

      if (isLanActive) {
        lan.mutateShared((cur) => run(cur));
      } else {
        setGameState((prev) => (prev ? run(prev) : prev));
      }

      if (action.type === 'SEND_AGENT' || action.type === 'REVEAL_TURN' || action.type === 'END_REVEAL') {
        setSelectedCardUid(null);
        setSelectedSpaceId(null);
        setFocusedSpaceIdx(0);
      }
      if (action.type === 'RESOLVE_PROMPT') {
        setPeekBoard(false);
      }
    },
    [isLanActive, lan]
  );

  // ── Trigger Combat Cutscene when a new CombatReport arrives ──
  useEffect(() => {
    const report = gameState?.lastCombatReport;
    if (!report) return;
    if (report.id > seenCombatReportId) {
      setSeenCombatReportId(report.id);
      if (cutscenesEnabled) {
        setActiveCutsceneId(report.id);
        setPeekBoard(false);
      }
    }
  }, [gameState?.lastCombatReport, seenCombatReportId, cutscenesEnabled]);

  // ── AI Turn Loop (Host-only in LAN, paused during setup waves & combat cutscene) ──
  useEffect(() => {
    if (!gameState || gameState.phase === 'game-over') return;
    if (setupAnim.isAnimating) return;
    if (activeCutsceneId !== null) return;
    if (!isLanHost) return;
    if (!currentActor || !currentActor.isAi) return;

    let alive = true;
    const reduced =
      typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const baseMs = reduced ? 80 : aiSpeed === 'turbo' ? 45 : aiSpeed === 'fast' ? 220 : 480;
    const delayMs = activePrompt ? Math.max(30, Math.round(baseMs * 0.45)) : baseMs;

    const timer = window.setTimeout(() => {
      if (!alive) return;
      try {
        const aiAction = chooseAiAction(gameState);
        if (!aiAction) return;
        const next = applyAction(gameState, aiAction);
        const topLog = next.log[0];
        const prevTopId = gameState.log[0]?.id ?? 0;

        if (isLanActive) {
          lan.pushState(next);
        } else {
          setGameState(next);
        }

        if (topLog && topLog.id !== prevTopId && topLog.playerId === currentActor.id) {
          setAiToast(topLog.text);
          if (aiToastTimerRef.current !== null) window.clearTimeout(aiToastTimerRef.current);
          aiToastTimerRef.current = window.setTimeout(() => setAiToast(null), 2400);
        }
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'AI error');
      }
    }, delayMs);

    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [gameState, setupAnim.isAnimating, activeCutsceneId, isLanHost, currentActor, isLanActive, lan, aiSpeed, activePrompt]);

  // Cleanup AI toast timer on unmount
  useEffect(() => {
    return () => {
      if (aiToastTimerRef.current !== null) window.clearTimeout(aiToastTimerRef.current);
    };
  }, []);

  // ── Global Capture-Phase Keyboard Hotkeys ──
  useEffect(() => {
    if (!gameState) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingInInput(e)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const key = e.key;
      const lower = key.toLowerCase();

      if (key === '?') {
        e.preventDefault();
        setHotkeysOpen((v) => !v);
        return;
      }

      if (key === 'Escape') {
        e.preventDefault();
        if (peekBoard) {
          setPeekBoard(false);
        } else if (hotkeysOpen) {
          setHotkeysOpen(false);
        } else if (inspectTarget) {
          setInspectTarget(null);
        } else if (rivalInspectId) {
          setRivalInspectId(null);
        } else if (pileViewer) {
          setPileViewer(null);
        } else if (marketExpanded) {
          setMarketExpanded(false);
        } else if (logOpen) {
          setLogOpen(false);
        } else if (selectedSpaceId) {
          setSelectedSpaceId(null);
        } else if (selectedCardUid) {
          setSelectedCardUid(null);
        }
        return;
      }

      if (lower === 'm') {
        e.preventDefault();
        setMarketExpanded((v) => !v);
        return;
      }

      if (lower === 'p' && activePrompt && canActLocally && activeCutsceneId === null) {
        e.preventDefault();
        setPeekBoard((v) => !v);
        return;
      }

      if (lower === 'l') {
        e.preventDefault();
        setLogOpen((v) => !v);
        return;
      }

      if (lower === 'g') {
        e.preventDefault();
        setInspectTarget((cur) => (cur?.kind === 'guide' ? null : { kind: 'guide', tab: 'rules' }));
        return;
      }

      if (lower === 'h') {
        e.preventDefault();
        setHandTucked((v) => !v);
        return;
      }

      if (key === '+' || key === '=') {
        e.preventDefault();
        setBoardZoom((z) => Math.min(1.5, Number((z + 0.1).toFixed(2))));
        return;
      }
      if (key === '-') {
        e.preventDefault();
        setBoardZoom((z) => Math.max(0.75, Number((z - 0.1).toFixed(2))));
        return;
      }
      if (key === '0') {
        e.preventDefault();
        setBoardZoom(1);
        return;
      }

      // Gameplay action shortcuts only when local human can act and no overlay blocks
      if (!canActLocally || !perspectivePlayer || activeCutsceneId !== null || inspectTarget || hotkeysOpen) {
        return;
      }

      // Prompt option 1-9 shortcut
      if (activePrompt && !peekBoard) {
        if (
          (activePrompt.kind === 'choose-space-option' || activePrompt.kind === 'signet-choice') &&
          /^[1-9]$/.test(key)
        ) {
          const opt = activePrompt.options[Number(key) - 1];
          if (opt && !opt.disabled) {
            e.preventDefault();
            dispatchAction({
              type: 'RESOLVE_PROMPT',
              playerId: perspectivePlayer.id,
              choiceId: opt.id,
            });
          }
        }
        return;
      }

      // Number keys 1-9 select hand cards
      if (/^[1-9]$/.test(key) && gameState.phase === 'agent-turns' && !perspectivePlayer.hasRevealed) {
        const idx = Number(key) - 1;
        const card = perspectivePlayer.hand[idx];
        if (card) {
          e.preventDefault();
          setSelectedCardUid((cur) => (cur === card.uid ? null : card.uid));
          setFocusedSpaceIdx(0);
        }
        return;
      }

      // Arrow / Tab cycle legal spaces
      if (legalSpacesForSelected.length > 0 && (key === 'ArrowRight' || key === 'ArrowDown' || key === 'Tab')) {
        e.preventDefault();
        setFocusedSpaceIdx((i) => (i + (e.shiftKey ? legalSpacesForSelected.length - 1 : 1)) % legalSpacesForSelected.length);
        return;
      }
      if (legalSpacesForSelected.length > 0 && (key === 'ArrowLeft' || key === 'ArrowUp')) {
        e.preventDefault();
        setFocusedSpaceIdx((i) => (i + legalSpacesForSelected.length - 1) % legalSpacesForSelected.length);
        return;
      }

      // Enter confirms focused space or Reveal/End Reveal
      if (key === 'Enter') {
        if (selectedCardUid && focusedSpaceId) {
          e.preventDefault();
          dispatchAction({
            type: 'SEND_AGENT',
            playerId: perspectivePlayer.id,
            cardUid: selectedCardUid,
            spaceId: focusedSpaceId,
          });
        } else if (gameState.phase === 'agent-turns' && perspectivePlayer.hasRevealed) {
          e.preventDefault();
          dispatchAction({ type: 'END_REVEAL', playerId: perspectivePlayer.id });
        }
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [
    gameState,
    peekBoard,
    hotkeysOpen,
    inspectTarget,
    rivalInspectId,
    pileViewer,
    marketExpanded,
    logOpen,
    selectedSpaceId,
    selectedCardUid,
    activePrompt,
    canActLocally,
    activeCutsceneId,
    perspectivePlayer,
    legalSpacesForSelected,
    focusedSpaceId,
    dispatchAction,
  ]);

  // ── Setup Handlers ──
  const activeSeats = useMemo(
    () =>
      seatConfigs.slice(0, playerCount).map((s, idx) => ({
        ...s,
        isAi: setupMode === 'local' ? false : idx === 0 ? false : s.isAi,
      })),
    [seatConfigs, playerCount, setupMode]
  );

  const handleSwapSeat = (idx: number) => {
    const nextIdx = (idx + 1) % playerCount;
    setSeatConfigs((prev) => {
      const copy = [...prev];
      const tmp = copy[idx]!;
      copy[idx] = copy[nextIdx]!;
      copy[nextIdx] = tmp;
      return copy;
    });
  };

  const handleChangeLeader = (idx: number, leaderId: LeaderId) => {
    setSeatConfigs((prev) => {
      const copy = [...prev];
      const oldLeaderId = copy[idx]!.leaderId;
      const isDefaultAiName = (name: string, lid: LeaderId) =>
        name.trim() === `${LEADERS[lid].name} AI` ||
        name.trim() === `${LEADERS[lid].name.split(' ')[0]} AI` ||
        name.endsWith(' AI');

      const existingOwner = copy.findIndex((c, i) => i !== idx && c.leaderId === leaderId);
      if (existingOwner >= 0) {
        const swappedSeat = copy[existingOwner]!;
        copy[existingOwner] = {
          ...swappedSeat,
          leaderId: oldLeaderId,
          name:
            swappedSeat.isAi && isDefaultAiName(swappedSeat.name, swappedSeat.leaderId)
              ? `${LEADERS[oldLeaderId].name} AI`
              : swappedSeat.name,
        };
      }
      const targetSeat = copy[idx]!;
      copy[idx] = {
        ...targetSeat,
        leaderId,
        name:
          targetSeat.isAi && isDefaultAiName(targetSeat.name, oldLeaderId)
            ? `${LEADERS[leaderId].name} AI`
            : targetSeat.name,
      };
      return copy;
    });
  };

  const handleStartLocalGame = () => {
    const fresh = createInitialState(activeSeats, seedInput.trim() || undefined);
    setGameState(fresh);
    setSelectedCardUid(null);
    setSeenCombatReportId(0);
    setActiveCutsceneId(null);
    setInspectTarget(null);
    setRivalInspectId(null);
    setActionError(null);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const handleStartLanGame = async () => {
    if (!lan.lobby) return;
    const members = lan.lobby.members;
    const total = Math.max(2, Math.min(4, Math.max(members.length, playerCount)));
    const usedLeaders = new Set<LeaderId>();
    const configs: SetupPlayerConfig[] = [];
    const owners: Record<string, string> = {};

    members.forEach((m, idx) => {
      const chosen = (m.meta?.leaderId as LeaderId) || LEADER_ORDER[idx]!;
      const leaderId = usedLeaders.has(chosen)
        ? LEADER_ORDER.find((l) => !usedLeaders.has(l))!
        : chosen;
      usedLeaders.add(leaderId);
      const pid = `p${idx + 1}`;
      configs.push({ id: pid, name: m.name || `Player ${idx + 1}`, isAi: false, leaderId });
      owners[pid] = m.clientId;
    });

    while (configs.length < total) {
      const idx = configs.length;
      const leaderId = LEADER_ORDER.find((l) => !usedLeaders.has(l))!;
      usedLeaders.add(leaderId);
      configs.push({
        id: `p${idx + 1}`,
        name: `${LEADERS[leaderId].name} AI`,
        isAi: true,
        leaderId,
      });
    }

    const fresh = createInitialState(configs, seedInput.trim() || undefined);
    await lan.startGame(fresh, owners);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const handleResetGame = () => {
    if (isLanActive) {
      void lan.leaveRoom();
    }
    setGameState(null);
    setSelectedCardUid(null);
    setActiveCutsceneId(null);
    setInspectTarget(null);
    setRivalInspectId(null);
  };

  // ============================================================================
  // RENDER 1: SETUP & LAN LOBBY SCREEN
  // ============================================================================
  if (!gameState) {
    return (
      <div
        className="diu-shell diu-setup-shell"
        style={{ backgroundImage: `url(${DIU_ASSETS.tabletopBg})` }}
      >
        <div className="diu-setup-container">
          <div className="diu-setup-hero">
            <img
              src={DIU_ASSETS.hubCover}
              alt="Dune: Imperium – Uprising"
              className="diu-setup-hero-img"
            />
            <div className="diu-setup-hero-scrim" />
            <div className="diu-setup-hero-content">
              <div className="diu-hero-top-row">
                <span className="diu-hero-badge">DECKBUILDING · WORKER PLACEMENT · ARRAKIS</span>
                <div className="diu-hero-nav-btns">
                  <button
                    type="button"
                    className="diu-btn is-ghost"
                    onClick={() => setInspectTarget({ kind: 'guide', tab: 'rules' })}
                  >
                    <BookOpen size={14} /> Rules &amp; Leaders
                  </button>
                  <button type="button" className="diu-btn is-ghost" onClick={onBackHome}>
                    ← Back to Hub
                  </button>
                </div>
              </div>
              <h1>Dune: Imperium – Uprising</h1>
              <p>
                Deploy Spies onto Observation Posts, claim CHOAM Contracts, shatter the Shield Wall,
                and ride colossal Sandworms into decisive Arrakis Conflicts.
              </p>
            </div>
          </div>

          <div className="diu-setup-body">
            <div className="diu-mode-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={setupMode === 'ai'}
                className={setupMode === 'ai' ? 'is-active' : ''}
                onClick={() => setSetupMode('ai')}
              >
                <Sparkles size={15} /> Solo vs AI
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={setupMode === 'local'}
                className={setupMode === 'local' ? 'is-active' : ''}
                onClick={() => setSetupMode('local')}
              >
                <Users size={15} /> Local Hotseat
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={setupMode === 'lan'}
                className={setupMode === 'lan' ? 'is-active' : ''}
                onClick={() => setSetupMode('lan')}
              >
                <Wifi size={15} /> LAN Multiplayer
              </button>
              {onOpenTeams && !lan.roomId && (
                <button type="button" onClick={() => onOpenTeams()}>
                  <Users size={15} /> Six Players (Teams)
                </button>
              )}
            </div>

            {setupMode !== 'lan' ? (
              <>
                <div className="diu-setup-controls-row">
                  <div className="diu-control-group">
                    <label>Houses Competing</label>
                    <div className="diu-count-pills">
                      {[2, 3, 4].map((n) => (
                        <button
                          key={n}
                          type="button"
                          className={`diu-pill-btn ${playerCount === n ? 'is-active' : ''}`}
                          onClick={() => setPlayerCount(n)}
                        >
                          {n} Players
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="diu-control-group">
                    <label>Deterministic Match Seed</label>
                    <SeedInputRow value={seedInput} onChange={setSeedInput} />
                  </div>
                </div>

                <div className="diu-seats-grid">
                  {activeSeats.map((seat, idx) => {
                    const leader = LEADERS[seat.leaderId];
                    return (
                      <div key={idx} className="diu-seat-card">
                        <div className="diu-seat-head">
                          <span className="diu-order-badge">
                            {idx === 0 ? '1st' : idx === 1 ? '2nd' : idx === 2 ? '3rd' : '4th'}
                          </span>
                          <input
                            type="text"
                            className="diu-seat-name-input"
                            value={seat.name}
                            onChange={(e) => {
                              const v = e.target.value;
                              setSeatConfigs((prev) =>
                                prev.map((c, i) => (i === idx ? { ...c, name: v } : c))
                              );
                            }}
                          />
                          {setupMode === 'ai' && idx > 0 && (
                            <button
                              type="button"
                              className="diu-mini-toggle"
                              onClick={() =>
                                setSeatConfigs((prev) =>
                                  prev.map((c, i) => (i === idx ? { ...c, isAi: !c.isAi } : c))
                                )
                              }
                            >
                              {seat.isAi ? 'AI' : 'Human'}
                            </button>
                          )}
                          <button
                            type="button"
                            className="diu-mini-toggle"
                            title="Swap Turn Order"
                            onClick={() => handleSwapSeat(idx)}
                          >
                            <ArrowLeftRight size={12} /> Swap
                          </button>
                        </div>

                        <div className="diu-seat-leader-preview">
                          <img src={DIU_LEADER_ASSETS[leader.id]} alt={leader.name} />
                          <div>
                            <strong style={{ color: leader.accentColor }}>{leader.name}</strong>
                            <small>{leader.house}</small>
                            <p>{leader.passiveText}</p>
                          </div>
                        </div>

                        <div className="diu-leader-picker-row">
                          {LEADER_ORDER.map((lid) => {
                            const l = LEADERS[lid];
                            const selected = seat.leaderId === lid;
                            return (
                              <button
                                key={lid}
                                type="button"
                                className={`diu-leader-chip ${selected ? 'is-selected' : ''}`}
                                title={`${l.name} (${l.house})`}
                                onClick={() => handleChangeLeader(idx, lid)}
                              >
                                <img src={DIU_LEADER_ASSETS[lid]} alt={l.name} />
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="diu-setup-cta-row">
                  <button
                    type="button"
                    className="diu-btn is-primary is-xl"
                    onClick={handleStartLocalGame}
                  >
                    <Play size={18} /> Launch Uprising on Arrakis
                  </button>
                </div>
              </>
            ) : (
              <div className="diu-lan-panel">
                {!lan.roomId ? (
                  <div className="diu-lan-join-grid">
                    <div className="diu-lan-box">
                      <h3>Create LAN Room</h3>
                      <p>Host a synchronized Arrakis match over your local network (AI fills empty seats).</p>
                      <input
                        type="text"
                        className="diu-input"
                        placeholder="Your Leader Name"
                        value={lanPlayerName}
                        onChange={(e) => setLanPlayerName(e.target.value)}
                      />
                      <button
                        type="button"
                        className="diu-btn is-primary"
                        onClick={() => {
                          const code = generateNumericRoomCode('DUNE', 10, 89);
                          void lan.createLobby(code, lanPlayerName || 'Host');
                        }}
                      >
                        <Wifi size={15} /> Create Room
                      </button>
                    </div>
                    <div className="diu-lan-box">
                      <h3>Join Existing Room</h3>
                      <p>Enter the 4–6 character room code from your host&apos;s screen.</p>
                      <input
                        type="text"
                        className="diu-input"
                        placeholder="Room Code (e.g. DUNE42)"
                        value={lanJoinCode}
                        onChange={(e) => setLanJoinCode(e.target.value.toUpperCase())}
                      />
                      <button
                        type="button"
                        className="diu-btn is-accent"
                        onClick={() =>
                          void lan.joinRoom(lanJoinCode, lanPlayerName || 'Guest')
                        }
                      >
                        Join LAN Lobby
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="diu-lan-lobby-active">
                    <div className="diu-lan-lobby-head">
                      <h3>
                        LAN Room <code>{lan.roomId}</code> ({lan.clientsCount} connected)
                      </h3>
                      <button type="button" className="diu-btn" onClick={() => void lan.leaveRoom()}>
                        Leave Room
                      </button>
                    </div>
                    <div className="diu-lan-members">
                      {(lan.lobby?.members ?? []).map((m, idx) => {
                        const isMe = m.clientId === lan.clientId;
                        const lid = (m.meta?.leaderId as LeaderId) || LEADER_ORDER[idx % LEADER_ORDER.length]!;
                        return (
                          <div key={m.clientId} className="diu-lan-member-row">
                            <span className="diu-order-badge">{idx === 0 ? '1st' : `${idx + 1}th`}</span>
                            <img src={DIU_LEADER_ASSETS[lid]} alt={LEADERS[lid].name} className="diu-rival-avatar" />
                            <strong>
                              {m.name} {isMe ? '(You)' : ''}
                            </strong>
                            {isMe && (
                              <select
                                className="diu-select"
                                value={lid}
                                onChange={(e) =>
                                  void lan.updateMember({
                                    meta: { ...(m.meta ?? {}), leaderId: e.target.value },
                                  })
                                }
                              >
                                {LEADER_ORDER.map((id) => (
                                  <option key={id} value={id}>
                                    {LEADERS[id].name} ({LEADERS[id].house})
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    {isLanHost && (
                      <div className="diu-setup-cta-row">
                        <SeedInputRow value={seedInput} onChange={setSeedInput} />
                        <button
                          type="button"
                          className="diu-btn is-primary is-xl"
                          onClick={() => void handleStartLanGame()}
                        >
                          <Play size={18} /> Start LAN Match
                        </button>
                      </div>
                    )}
                  </div>
                )}
                {lan.error && <p className="diu-error-banner">{lan.error}</p>}
              </div>
            )}
          </div>
        </div>

        {inspectTarget && (
          <DuneHelpCard target={inspectTarget} state={null} onClose={() => setInspectTarget(null)} />
        )}
      </div>
    );
  }

  // ============================================================================
  // RENDER 2: ACTIVE ARRAKIS TABLETOP
  // ============================================================================
  const me = perspectivePlayer!;
  const myLeader = LEADERS[me.leaderId];
  const isMyTurn = canActLocally && currentActorId === me.id;
  const activeConflict = gameState.activeConflictId ? CONFLICTS[gameState.activeConflictId] : null;
  const combatReport =
    activeCutsceneId !== null && gameState.lastCombatReport?.id === activeCutsceneId
      ? gameState.lastCombatReport
      : null;

  const myPlotIntrigues = me.intrigues.filter((i) => INTRIGUES[i.defId]?.timing === 'plot');
  const myCombatIntrigues = me.intrigues.filter((i) => INTRIGUES[i.defId]?.timing === 'combat');
  const revealPreview = previewRevealTotals(gameState, me.id);
  const spaceFirstCards =
    selectedSpaceId && isMyTurn && !me.hasRevealed && !activePrompt
      ? getLegalCardsForSpace(gameState, me.id, selectedSpaceId)
      : [];

  // Top Action Ribbon Directive (Never leak RESOLVE banners during AI turns!)
  const tapWord = isTouch ? 'Tap' : 'Click';
  let ribbonDirective = '';
  if (gameState.phase === 'game-over') {
    const winnerPlayers = gameState.winnerIds.map((id) => getPlayer(gameState, id));
    const winners = winnerPlayers.map((p) => p.name).join(' & ');
    const winVerb =
      winnerPlayers.length > 1
        ? 'share'
        : winnerPlayers[0]?.name === 'You'
          ? 'claim'
          : 'claims';
    ribbonDirective = `Match Complete — ${winners} ${winVerb} the Golden Lion Throne!`;
  } else if (currentActor?.isAi) {
    ribbonDirective = `AI TURN — ${currentActor.name} (${LEADERS[currentActor.leaderId].name}) is executing strategy…`;
  } else if (!isMyTurn) {
    ribbonDirective = `Waiting for ${currentActor?.name ?? 'opponent'}…`;
  } else if (activePrompt) {
    ribbonDirective =
      activePrompt.kind === 'place-spy' && peekBoard
        ? `You: ${tapWord} any glowing Observation Post on Arrakis to place your Spy`
        : `You: Resolve ${activePrompt.kind.replace(/-/g, ' ')}`;
  } else if (gameState.phase === 'combat-intrigues') {
    ribbonDirective = `Combat Showdown — Play a Combat Intrigue or Pass to resolve "${activeConflict?.name ?? 'Conflict'}"`;
  } else if (me.hasRevealed) {
    ribbonDirective = `Reveal Turn — Spend ${me.revealPersuasion} Persuasion in the Imperium Market, then ${tapWord.toLowerCase()} End Reveal`;
  } else if (selectedCardUid) {
    const cName = CARDS[me.hand.find((c) => c.uid === selectedCardUid)?.defId ?? '']?.name ?? 'Card';
    ribbonDirective =
      legalSpacesForSelected.length > 0
        ? `You selected ${cName} — ${tapWord} any glowing space (${legalSpacesForSelected.length} legal)${isTouch ? '' : ' or press Enter'}`
        : `${cName} has no legal Agent spaces right now — Select another card or ${tapWord.toLowerCase()} Reveal Turn`;
  } else if (me.agentsAvailable > 0) {
    ribbonDirective = `You: Select a card (1–${me.hand.length}) to send an Agent (${me.agentsAvailable} left), or ${tapWord.toLowerCase()} Reveal Turn`;
  } else {
    ribbonDirective = `You: All Agents deployed — ${tapWord} Reveal Turn to score Persuasion & Swords`;
  }

  const gameMenu = (
    <GameMenu
      theme="temple"
      seed={gameState.seed}
      lan={
        isLanActive
          ? {
              roomId: lan.roomId,
              connected: lan.connected,
              clientsCount: lan.clientsCount,
            }
          : null
      }
      infoItems={[
        {
          id: 'leader',
          icon: <Crown size={14} />,
          label: `Leader: ${myLeader.name}`,
        },
        {
          id: 'wall',
          icon: <Shield size={14} />,
          label: gameState.shieldWallIntact ? 'Shield Wall: Intact' : 'Shield Wall: Breached',
        },
      ]}
      actions={[
        {
          id: 'cutscenes',
          label: `Combat Cutscenes: ${cutscenesEnabled ? 'ON' : 'OFF'}`,
          icon: <Flame size={14} />,
          badge: cutscenesEnabled ? 'ON' : 'OFF',
          keepOpen: true,
          onClick: () => setCutscenesEnabled(!cutscenesEnabled),
        },
        {
          id: 'ai-speed',
          label: `AI Speed: ${aiSpeed === 'turbo' ? 'Turbo' : aiSpeed === 'fast' ? 'Fast' : 'Normal'}`,
          icon: <Zap size={14} />,
          badge: aiSpeed.toUpperCase(),
          keepOpen: true,
          onClick: () => {
            const next = aiSpeed === 'normal' ? 'fast' : aiSpeed === 'fast' ? 'turbo' : 'normal';
            setAiSpeed(next);
            try {
              window.localStorage.setItem('bgh-diu-ai-speed', next);
            } catch {
              // ignore
            }
          },
        },
        {
          id: 'guide',
          label: isTouch ? 'Rules & Field Guide' : 'Rules & Field Guide (G)',
          icon: <BookOpen size={14} />,
          onClick: () => setInspectTarget({ kind: 'guide', tab: 'rules' }),
        },
        ...(isTouch
          ? []
          : [
              {
                id: 'hotkeys',
                label: 'Keyboard Hotkeys (?)',
                icon: <Keyboard size={14} />,
                onClick: () => setHotkeysOpen(true),
              },
            ]),
      ]}
      onNewGame={handleResetGame}
      newGameLabel={isLanActive ? 'Leave LAN Room' : 'New Match'}
      onBackHome={onBackHome}
    />
  );

  return (
    <div
      className="diu-shell diu-game-shell"
      style={{ backgroundImage: `url(${DIU_ASSETS.tabletopBg})` }}
    >
      {isPhone ? (
        <DunePhoneTable
          state={gameState}
          me={me}
          isMyTurn={isMyTurn}
          currentActor={currentActor}
          activePrompt={activePrompt}
          directive={ribbonDirective}
          actionError={actionError}
          menu={gameMenu}
          onDispatch={dispatchAction}
          onInspect={(target, note) => {
            setInspectNote(note);
            setInspectTarget(target);
          }}
          onInspectPlayer={setRivalInspectId}
          onOpenPile={setPileViewer}
          onOpenLog={() => setLogOpen(true)}
        />
      ) : (
      <>
      {/* TIER 1: SLIM SINGLE-ROW STICKY FLOW BAR */}
      <header className="diu-flow-bar">
        <div className="diu-flow-left">
          <span className="diu-brand-chip">DUNE: UPRISING</span>
          <span className="diu-round-pill">
            Round <strong>{gameState.round}</strong>/{gameState.maxRounds}
          </span>
          <span className={`diu-phase-pill ${gameState.phase === 'combat-intrigues' ? 'is-combat' : ''}`}>
            {gameState.phase === 'agent-turns'
              ? 'Agent & Reveal'
              : gameState.phase === 'combat-intrigues'
                ? 'Combat Showdown'
                : gameState.phase === 'game-over'
                  ? 'Game Over'
                  : 'Round Cleanup'}
          </span>
          <span className={`diu-wall-pill ${gameState.shieldWallIntact ? '' : 'is-breached'}`}>
            <Shield size={13} />
            {gameState.shieldWallIntact ? 'Shield Wall Intact' : 'Wall Breached!'}
          </span>
        </div>

        {/* Live Perspective Player Resources (Sculpted 3D WebP Tokens!) */}
        <div className="diu-flow-resources">
          <span className="diu-res-pill is-vp" title="Victory Points (10 to trigger endgame)">
            <Trophy size={14} color="#fbbf24" />
            <strong>{me.vp}</strong> VP
          </span>
          <span className="diu-res-pill" title="Spice Melange">
            <img src={DIU_TOKEN_ASSETS.spice} alt="Spice" className="diu-hud-tok" />
            <strong>{me.spice}</strong>
          </span>
          <span className="diu-res-pill" title="Solari">
            <img src={DIU_TOKEN_ASSETS.solari} alt="Solari" className="diu-hud-tok" />
            <strong>{me.solari}</strong>
          </span>
          <span className="diu-res-pill" title="Water">
            <img src={DIU_TOKEN_ASSETS.water} alt="Water" className="diu-hud-tok" />
            <strong>{me.water}</strong>
          </span>
          <span className="diu-res-pill" title="Garrison Troops">
            <img src={DIU_TOKEN_ASSETS.troop} alt="Troops" className="diu-hud-tok" />
            <strong>{me.garrison}</strong>
          </span>
          <span className="diu-res-pill" title="Available Spies">
            <img src={DIU_TOKEN_ASSETS.spy} alt="Spies" className="diu-hud-tok" />
            <strong>{me.spiesAvailable}</strong>
          </span>
          {me.hasMakerHooks && (
            <span className="diu-res-pill is-hooks" title="Maker Hooks — You can summon Sandworms!">
              <img src={DIU_TOKEN_ASSETS.makerHooks} alt="Maker Hooks" className="diu-hud-tok" />
              Hooks
            </span>
          )}
        </div>

        <div className="diu-flow-right">
          <button
            type="button"
            className="diu-btn is-compact"
            onClick={() => setLogOpen((v) => !v)}
            title="Toggle Chronicle Action Log (L)"
          >
            <ScrollText size={14} /> Log <span className="diu-count-badge">{gameState.log.length}</span>
          </button>

          {gameMenu}
        </div>
      </header>

      {/* TIER 2: CONTEXTUAL ACTION RIBBON + RIVAL STRIP */}
      <section className="diu-action-ribbon">
        <div className="diu-ribbon-left">
          <span
            className="diu-actor-dot"
            style={{ background: currentActor?.color ?? '#f5b942' }}
          />
          <span className="diu-ribbon-text">{ribbonDirective}</span>
          {actionError && <span className="diu-inline-err">{actionError}</span>}
        </div>

        <div className="diu-ribbon-actions">
          {isMyTurn && !activePrompt && gameState.phase === 'agent-turns' && !me.hasRevealed && (
            <button
              type="button"
              className="diu-btn is-primary"
              title={`Reveal remaining hand for ${revealPreview.persuasion} Persuasion and +${revealPreview.swords} Swords (Total Conflict Strength: ${revealPreview.projectedStrength})`}
              onClick={() => dispatchAction({ type: 'REVEAL_TURN', playerId: me.id })}
            >
              <Sparkles size={14} /> Reveal · ✦{revealPreview.persuasion}P
              {revealPreview.swords > 0 ? ` · ⚔+${revealPreview.swords}` : ''}
              {revealPreview.fremenBondActive ? ' (Bond!)' : ''}
            </button>
          )}
          {isMyTurn && !activePrompt && gameState.phase === 'agent-turns' && me.hasRevealed && (
            <button
              type="button"
              className="diu-btn is-primary"
              onClick={() => dispatchAction({ type: 'END_REVEAL', playerId: me.id })}
            >
              End Reveal ({me.revealPersuasion} Pers left) <kbd className="diu-kbd">Enter</kbd>
            </button>
          )}
          {isMyTurn && !activePrompt && gameState.phase === 'combat-intrigues' && (
            <button
              type="button"
              className="diu-btn is-combat"
              onClick={() => dispatchAction({ type: 'PASS_COMBAT', playerId: me.id })}
            >
              <Swords size={14} /> Pass Combat Intrigues
            </button>
          )}

          {/* Compact Zoom Controls */}
          <div className="diu-zoom-group">
            <button
              type="button"
              className="diu-icon-btn"
              aria-label="Zoom Out Board"
              onClick={() => setBoardZoom((z) => Math.max(0.75, Number((z - 0.1).toFixed(2))))}
            >
              <ZoomOut size={13} />
            </button>
            <button
              type="button"
              className="diu-icon-btn"
              aria-label="Reset Board Zoom"
              onClick={() => setBoardZoom(1)}
            >
              {Math.round(boardZoom * 100)}%
            </button>
            <button
              type="button"
              className="diu-icon-btn"
              aria-label="Zoom In Board"
              onClick={() => setBoardZoom((z) => Math.min(1.5, Number((z + 0.1).toFixed(2))))}
            >
              <ZoomIn size={13} />
            </button>
          </div>
        </div>
      </section>

      {/* RIVAL SUMMARY STRIP (Digital VP Progress Bars + Alliance Crests + Public Counts) */}
      <section className="diu-rivals-strip" aria-label="Houses Overview">
        {gameState.players.map((p) => {
          const isActive = p.id === currentActorId && gameState.phase !== 'game-over';
          const str = getPlayerConflictStrength(p);
          const vpPct = Math.min(100, (p.vp / 10) * 100);
          const myAlliances = (['emperor', 'guild', 'bene-gesserit', 'fremen'] as const).filter(
            (f) => gameState.alliances[f] === p.id
          );
          return (
            <div
              key={p.id}
              className={`diu-rival-card ${isActive ? 'is-active' : ''} ${p.id === me.id ? 'is-self' : ''}`}
              style={{ borderColor: isActive ? p.color : undefined }}
            >
              <button
                type="button"
                className="diu-rival-main-btn"
                onClick={() => setRivalInspectId(p.id)}
              >
                <img
                  src={DIU_LEADER_ASSETS[p.leaderId]}
                  alt={LEADERS[p.leaderId].name}
                  className="diu-rival-avatar"
                />
                <div className="diu-rival-info">
                  <div className="diu-rival-top">
                    <span className="diu-color-pip" style={{ background: p.color }} />
                    <strong>{p.name}</strong>
                    {p.hasMakerHooks && <span className="diu-mini-badge is-hooks" title="Maker Hooks">🪝</span>}
                    {p.hasHighCouncil && <span className="diu-mini-badge is-council" title="High Council">♛</span>}
                    {myAlliances.map((f) => (
                      <span
                        key={f}
                        className="diu-mini-badge"
                        style={{ color: FACTION_META[f].color }}
                        title={`${FACTION_META[f].name} Alliance`}
                      >
                        {FACTION_META[f].short}
                      </span>
                    ))}
                    <span className="diu-vp-mini">{p.vp}/10 VP</span>
                  </div>
                  <div className="diu-vp-bar">
                    <div
                      className="diu-vp-bar-fill"
                      style={{ width: `${vpPct}%`, background: p.color }}
                    />
                  </div>
                  <div className="diu-rival-stats">
                    <span>⚔ {str}</span>
                    {p.conflictSandworms > 0 && (
                      <span className="diu-worm-alert" title="Sandworm doubles all Conflict rewards!">
                        🪱×{p.conflictSandworms} (2×!)
                      </span>
                    )}
                    <span>Ag {p.agentsAvailable}/{p.agentsTotal}</span>
                    <span>H:{p.hand.length} D:{p.deck.length} Disc:{p.discard.length}</span>
                  </div>
                </div>
              </button>
              <button
                type="button"
                className="diu-info-pip"
                aria-label={`Inspect ${LEADERS[p.leaderId].name}`}
                onClick={() => setInspectTarget({ kind: 'leader', leaderId: p.leaderId, playerId: p.id })}
              >
                <Info size={12} />
              </button>
            </div>
          );
        })}
      </section>

      {/* TIER 3: FULL-BLEED ARRAKIS BOARD + IMPERIUM MARKET DOCK */}
      <main className="diu-tabletop-main">
        <div className="diu-board-col">
          <DuneBoard
            state={gameState}
            humanActorId={isMyTurn ? me.id : null}
            selectedCardUid={selectedCardUid}
            selectedSpaceId={selectedSpaceId}
            focusedSpaceId={focusedSpaceId}
            activeSpyPromptPosts={activeSpyPromptPosts}
            zoom={boardZoom}
            waveClass={setupAnim.waveClass}
            onSelectSpace={(spaceId) => {
              if (!isMyTurn || me.hasRevealed || activePrompt) return;
              if (selectedCardUid) {
                dispatchAction({
                  type: 'SEND_AGENT',
                  playerId: me.id,
                  cardUid: selectedCardUid,
                  spaceId,
                });
                return;
              }
              // Bidirectional Space-First Flow (Dire Wolf digital UX!)
              const matching = getLegalCardsForSpace(gameState, me.id, spaceId);
              if (matching.length === 1) {
                dispatchAction({
                  type: 'SEND_AGENT',
                  playerId: me.id,
                  cardUid: matching[0]!.uid,
                  spaceId,
                });
              } else if (matching.length > 1) {
                setSelectedSpaceId((cur) => (cur === spaceId ? null : spaceId));
              }
            }}
            onInspectSpace={(spaceId) => setInspectTarget({ kind: 'space', spaceId })}
            onSelectObservationPost={(postId) => {
              if (!activePrompt || activePrompt.kind !== 'place-spy' || !isMyTurn) return;
              dispatchAction({
                type: 'RESOLVE_PROMPT',
                playerId: me.id,
                choiceId: postId,
              });
            }}
            onInspectConflict={(conflictId) => setInspectTarget({ kind: 'conflict', conflictId })}
          />
        </div>

        {/* RIGHT MARKET & CHOAM CONTRACTS DOCK */}
        <aside className={`diu-market-dock ${setupAnim.waveClass('pieces', 'slide')}`}>
          <div className="diu-dock-head">
            <div className="diu-dock-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={dockTab === 'market'}
                className={dockTab === 'market' ? 'is-active' : ''}
                onClick={() => setDockTab('market')}
              >
                Imperium Row
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={dockTab === 'contracts'}
                className={dockTab === 'contracts' ? 'is-active' : ''}
                onClick={() => setDockTab('contracts')}
              >
                Contracts ({gameState.contractMarket.length})
              </button>
            </div>
            <div className="diu-dock-head-right">
              {me.hasRevealed && isMyTurn && (
                <span className="diu-pers-badge">{me.revealPersuasion}P</span>
              )}
              <button
                type="button"
                className="diu-icon-btn"
                title="Expand Full-Art Imperium Market Gallery (M)"
                onClick={() => setMarketExpanded(true)}
              >
                <Maximize2 size={12} /> <kbd className="diu-kbd">M</kbd>
              </button>
            </div>
          </div>

          {dockTab === 'contracts' ? (
            <div className="diu-contracts-tab-body">
              <p className="diu-muted">
                Visit <strong>Accept Contract</strong> or <strong>Dutiful Service</strong> to claim open
                CHOAM Contracts. Fulfilling a contract immediately pays its reward!
              </p>
              {gameState.contractMarket.length === 0 ? (
                <span className="diu-muted">All public contracts have been claimed.</span>
              ) : (
                gameState.contractMarket.map((cId) => {
                  const c = CONTRACTS[cId]!;
                  return (
                    <div key={cId} className="diu-contract-pill">
                      <div>
                        <strong>{c.name}</strong>
                        <span>
                          {c.conditionText} → <em>{c.rewardText}</em>
                        </span>
                      </div>
                      <button
                        type="button"
                        className="diu-info-pip"
                        aria-label={`Inspect Contract ${c.name}`}
                        onClick={() => setInspectTarget({ kind: 'contract', contractId: cId })}
                      >
                        <Info size={12} />
                      </button>
                    </div>
                  );
                })
              )}
              {me.contracts.length > 0 && (
                <div className="diu-contracts-box">
                  <h5>Your Active Contracts ({me.contracts.length})</h5>
                  {me.contracts.map((cId) => {
                    const c = CONTRACTS[cId]!;
                    return (
                      <div key={cId} className="diu-contract-pill is-owned">
                        <div>
                          <strong>{c.name}</strong>
                          <span>
                            {c.conditionText} → <em>{c.rewardText}</em>
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Always-Available Reserve Row: Prepare the Way (2) & The Spice Must Flow (9, +1 VP) */}
              <div className="diu-reserve-row">
                <div className="diu-market-card is-reserve">
                  <div className="diu-market-art">
                    <img src={DIU_CARD_ASSETS.ornithopter} alt="Prepare the Way" />
                  </div>
                  <div className="diu-market-meta">
                    <strong>Prepare the Way</strong>
                    <span>2P · +2 Pers / +1 Sol</span>
                  </div>
                  <div className="diu-market-actions">
                    <button
                      type="button"
                      className="diu-buy-btn"
                      disabled={
                        !(isMyTurn && me.hasRevealed && !activePrompt && me.revealPersuasion >= 2 && gameState.prepareTheWayStock > 0)
                      }
                      onClick={() =>
                        dispatchAction({ type: 'ACQUIRE_CARD', playerId: me.id, source: 'prepare-the-way' })
                      }
                    >
                      Buy (2)
                    </button>
                    <button
                      type="button"
                      className="diu-info-pip"
                      aria-label="Inspect Prepare the Way"
                      onClick={() => setInspectTarget({ kind: 'card', defId: 'prepare-the-way' })}
                    >
                      <Info size={12} />
                    </button>
                  </div>
                </div>

                <div className="diu-market-card is-reserve is-vp-card">
                  <div className="diu-market-art">
                    <img src={DIU_CARD_ASSETS.harvester} alt="The Spice Must Flow" />
                  </div>
                  <div className="diu-market-meta">
                    <strong>Spice Must Flow</strong>
                    <span>9P · ★ +1 VP!</span>
                  </div>
                  <div className="diu-market-actions">
                    <button
                      type="button"
                      className="diu-buy-btn is-gold"
                      disabled={
                        !(isMyTurn && me.hasRevealed && !activePrompt && me.revealPersuasion >= 9 && gameState.spiceMustFlowStock > 0)
                      }
                      onClick={() =>
                        dispatchAction({ type: 'ACQUIRE_CARD', playerId: me.id, source: 'spice-must-flow' })
                      }
                    >
                      Buy (9)
                    </button>
                    <button
                      type="button"
                      className="diu-info-pip"
                      aria-label="Inspect The Spice Must Flow"
                      onClick={() => setInspectTarget({ kind: 'card', defId: 'spice-must-flow' })}
                    >
                      <Info size={12} />
                    </button>
                  </div>
                </div>
              </div>

              {/* 5 Upright Imperium Row Cards (Non-interactive wrapper + sibling buttons!) */}
              <div className="diu-imperium-list">
                {gameState.imperiumRow.map((inst) => {
                  const def = CARDS[inst.defId]!;
                  const canBuy =
                    isMyTurn &&
                    me.hasRevealed &&
                    !activePrompt &&
                    me.revealPersuasion >= def.cost;
                  return (
                    <div
                      key={inst.uid}
                      className={`diu-market-card ${canBuy ? 'is-affordable' : ''}`}
                      onMouseEnter={() => setHoveredCardDefId(def.id)}
                      onMouseLeave={() => setHoveredCardDefId((cur) => (cur === def.id ? null : cur))}
                    >
                      <div className="diu-market-art">
                        <img src={DIU_CARD_ASSETS[def.artKey]} alt={def.name} />
                      </div>
                      <div className="diu-market-meta">
                        <div className="diu-market-title-row">
                          <strong>{def.name}</strong>
                          <span className="diu-cost-chip">{def.cost}</span>
                        </div>
                        <div className="diu-card-icon-strip">
                          {def.agentIcons.slice(0, 4).map((ic) => (
                            <span
                              key={ic}
                              className="diu-icon-dot"
                              style={{ background: SPACE_ICON_META[ic].color }}
                              title={SPACE_ICON_META[ic].label}
                            >
                              {SPACE_ICON_META[ic].symbol}
                            </span>
                          ))}
                          {def.factions.map((f) => (
                            <span
                              key={f}
                              className="diu-fac-mini"
                              style={{ color: FACTION_META[f].color }}
                            >
                              {FACTION_META[f].short}
                            </span>
                          ))}
                        </div>
                        <span className="diu-market-text">
                          {def.revealText ?? `+${def.revealPersuasion}P / +${def.revealSwords}Sw`}
                        </span>
                      </div>
                      <div className="diu-market-actions">
                        <button
                          type="button"
                          className="diu-buy-btn"
                          disabled={!canBuy}
                          onClick={() =>
                            dispatchAction({
                              type: 'ACQUIRE_CARD',
                              playerId: me.id,
                              source: 'imperium-row',
                              cardUid: inst.uid,
                            })
                          }
                        >
                          Buy
                        </button>
                        <button
                          type="button"
                          className="diu-info-pip"
                          aria-label={`Inspect ${def.name}`}
                          onClick={() => setInspectTarget({ kind: 'card', defId: def.id })}
                        >
                          <Info size={12} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </aside>
      </main>

      {/* BOTTOM PLAYER COMMAND TRAY + ROCK-STEADY CARD HAND */}
      <footer className={`diu-hand-dock ${handTucked ? 'is-tucked' : ''} ${setupAnim.waveClass('hand', 'slide')}`}>
        <div className="diu-hand-dock-head">
          <div className="diu-my-leader-strip">
            <button
              type="button"
              className="diu-leader-badge-btn"
              onClick={() => setInspectTarget({ kind: 'leader', leaderId: me.leaderId, playerId: me.id })}
            >
              <img src={DIU_LEADER_ASSETS[me.leaderId]} alt={myLeader.name} className="diu-leader-thumb" />
              <div>
                <strong>{myLeader.name}</strong>
                <span>
                  {me.agentsAvailable}/{me.agentsTotal} Agents
                  {me.hasHighCouncil ? ' · High Council (+2P)' : ''}
                </span>
              </div>
            </button>

            {/* Dire Wolf Digital Clickable Deck / Play Area / Discard Pile Viewers */}
            <div className="diu-pile-pills">
              <button
                type="button"
                className="diu-pile-pill"
                onClick={() => setPileViewer('deck')}
                title="View cards remaining in your Draw Deck (sorted alphabetically)"
              >
                <Layers size={12} /> Deck <strong>{me.deck.length}</strong>
              </button>
              <button
                type="button"
                className="diu-pile-pill"
                onClick={() => setPileViewer('playArea')}
                title="View cards played this round"
              >
                Play <strong>{me.playArea.length}</strong>
              </button>
              <button
                type="button"
                className="diu-pile-pill"
                onClick={() => setPileViewer('discard')}
                title="Inspect your Discard Pile"
              >
                Disc <strong>{me.discard.length}</strong>
              </button>
            </div>

            {/* My Active Contracts */}
            {me.contracts.map((cId) => {
              const c = CONTRACTS[cId];
              if (!c) return null;
              return (
                <button
                  key={cId}
                  type="button"
                  className="diu-my-contract-chip"
                  onClick={() => setInspectTarget({ kind: 'contract', contractId: cId })}
                >
                  📜 {c.name} ({c.conditionText})
                </button>
              );
            })}

            {/* My Intrigues */}
            {me.intrigues.map((inst) => {
              const def = INTRIGUES[inst.defId]!;
              const playCheck = isMyTurn ? canPlayIntrigue(gameState, me.id, inst.uid) : { legal: false };
              return (
                <div key={inst.uid} className={`diu-intrigue-chip is-${def.timing}`}>
                  <button
                    type="button"
                    className="diu-intrigue-play-btn"
                    disabled={!playCheck.legal}
                    title={playCheck.legal ? `Play ${def.name}` : def.text}
                    onClick={() =>
                      dispatchAction({ type: 'PLAY_INTRIGUE', playerId: me.id, intrigueUid: inst.uid })
                    }
                  >
                    ✦ {def.name} ({def.timing})
                  </button>
                  <button
                    type="button"
                    className="diu-info-pip"
                    aria-label={`Inspect Intrigue ${def.name}`}
                    onClick={() => setInspectTarget({ kind: 'intrigue', defId: def.id })}
                  >
                    <Info size={11} />
                  </button>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            className="diu-btn is-compact"
            onClick={() => setHandTucked((v) => !v)}
          >
            {handTucked ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            {handTucked ? `Expand Hand (${me.hand.length})` : 'Tuck'} <kbd className="diu-kbd">H</kbd>
          </button>
        </div>

        {!handTucked && (
          <div className="diu-hand-tray-body">
            <CardHandFan
              items={me.hand}
              getKey={(c) => c.uid}
              flat={true}
              maxStepDeg={0}
              maxHalfSpreadDeg={0}
              arcDepth={0}
              maxDropPx={0}
              overlapPx={6}
              ariaLabel="Your Hand of Cards"
              empty={
                <div className="diu-empty-hand">
                  {me.hasRevealed
                    ? `All cards revealed! Spend ${me.revealPersuasion} Persuasion or click End Reveal.`
                    : myCombatIntrigues.length > 0 && gameState.phase === 'combat-intrigues'
                      ? 'Combat Showdown: Play a Combat Intrigue above or Pass!'
                      : myPlotIntrigues.length > 0
                        ? 'Hand empty — Play a Plot Intrigue or click Reveal Turn.'
                        : 'Hand empty — Click Reveal Turn to proceed.'}
                </div>
              }
              isSelected={(c) => selectedCardUid === c.uid}
              renderItem={(inst, idx) => {
                const def = CARDS[inst.defId]!;
                const legalCount =
                  isMyTurn && !me.hasRevealed && !activePrompt
                    ? getLegalSpacesForCard(gameState, me.id, inst.uid).length
                    : 0;
                const isSelected = selectedCardUid === inst.uid;
                const canSelect = isMyTurn && !me.hasRevealed && !activePrompt && legalCount > 0;

                return (
                  <div
                    className={`diu-hand-card ${isSelected ? 'is-selected' : ''} ${
                      canSelect ? 'is-playable' : ''
                    } ${selectedSpaceId && spaceFirstCards.some((x) => x.uid === inst.uid) ? 'is-space-match' : ''}`}
                    onMouseEnter={() => setHoveredCardDefId(def.id)}
                    onMouseLeave={() => setHoveredCardDefId((cur) => (cur === def.id ? null : cur))}
                  >
                    <div className="diu-hand-card-art">
                      <img src={DIU_CARD_ASSETS[def.artKey]} alt={def.name} />
                      <kbd className="diu-card-keycap">{idx + 1}</kbd>
                      {/* Dire Wolf Left-Edge Vertical Agent Icon Strip */}
                      {def.agentIcons.length > 0 && (
                        <div className="diu-card-left-icons">
                          {def.agentIcons.slice(0, 4).map((ic) => (
                            <span
                              key={ic}
                              className="diu-icon-dot"
                              style={{ background: SPACE_ICON_META[ic].color }}
                              title={SPACE_ICON_META[ic].label}
                            >
                              {SPACE_ICON_META[ic].symbol}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      className="diu-card-inspect-btn"
                      aria-label={`Inspect ${def.name}`}
                      onClick={() => setInspectTarget({ kind: 'card', defId: def.id })}
                    >
                      <Info size={12} />
                    </button>

                    <button
                      type="button"
                      className="diu-hand-card-select-btn"
                      disabled={!isMyTurn || me.hasRevealed || Boolean(activePrompt)}
                      onClick={() => {
                        if (selectedSpaceId && spaceFirstCards.some((x) => x.uid === inst.uid)) {
                          dispatchAction({
                            type: 'SEND_AGENT',
                            playerId: me.id,
                            cardUid: inst.uid,
                            spaceId: selectedSpaceId,
                          });
                          return;
                        }
                        setSelectedSpaceId(null);
                        setSelectedCardUid((cur) => (cur === inst.uid ? null : inst.uid));
                        setFocusedSpaceIdx(0);
                      }}
                    >
                      <div className="diu-hand-card-name">{def.name}</div>
                      {def.agentText ? (
                        <div className="diu-card-agent-band">{def.agentText}</div>
                      ) : def.agentIcons.length === 0 ? (
                        <div className="diu-card-agent-band is-muted">Reveal Turn Only</div>
                      ) : (
                        <div className="diu-card-agent-band is-muted">
                          {def.agentIcons.map((ic) => SPACE_ICON_META[ic].label).slice(0, 2).join(' · ')}
                        </div>
                      )}
                      <div className="diu-hand-card-foot">
                        <span className="diu-reveal-pills">
                          {def.revealPersuasion > 0 && (
                            <span className="diu-pers-orb">✦{def.revealPersuasion}</span>
                          )}
                          {def.revealSwords > 0 && (
                            <span className="diu-sword-orb">⚔{def.revealSwords}</span>
                          )}
                          {def.revealPersuasion === 0 && def.revealSwords === 0 && (
                            <span className="diu-muted">Agent</span>
                          )}
                        </span>
                        {legalCount > 0 && (
                          <span className="diu-legal-count-pill">
                            {isSelected ? 'Selected' : `${legalCount} sp`}
                          </span>
                        )}
                      </div>
                    </button>
                  </div>
                );
              }}
            />
          </div>
        )}
      </footer>
      </>
      )}

      {/* CHRONICLE SLIDE-OVER DRAWER (Closed by Default) */}
      {logOpen && (
        <aside
          className="diu-chronicle-drawer"
          role="dialog"
          aria-modal="false"
          aria-label="Arrakis Chronicle Log"
        >
          <div className="diu-chronicle-head">
            <h4>
              <ScrollText size={15} /> Arrakis Chronicle
            </h4>
            <button
              type="button"
              className="diu-icon-close-btn"
              aria-label="Close Arrakis Chronicle"
              onClick={() => setLogOpen(false)}
            >
              <X size={15} />
            </button>
          </div>
          <div className="diu-chronicle-list">
            {gameState.log.map((entry) => (
              <div key={entry.id} className="diu-log-row">
                <span className="diu-log-round">R{entry.round}</span>
                <span>{entry.text}</span>
              </div>
            ))}
          </div>
        </aside>
      )}

      {/* NON-BLOCKING BOTTOM-RIGHT AI SPOTLIGHT TOAST (Suppressed when Chronicle is open) */}
      {aiToast && !logOpen && !isPhone && (
        <div className="diu-ai-toast" role="status" aria-live="polite">
          <Sparkles size={14} color="#f5b942" />
          <span>{aiToast}</span>
        </div>
      )}

      {/* STAGED SETUP CHOREOGRAPHY TOAST */}
      <SetupStageToast setup={setupAnim} />

      {/* EXPLICIT PLAYER AGENCY CHOICE MODAL (Only for active human player!) */}
      {activePrompt && canActLocally && activeCutsceneId === null && !(isPhone && activePrompt.kind === 'place-spy') && (
        <DunePromptModal
          state={gameState}
          prompt={activePrompt}
          peekBoard={peekBoard}
          onTogglePeek={() => setPeekBoard((v) => !v)}
          onDispatch={dispatchAction}
        />
      )}

      {/* COMBAT RESOLUTION CUTSCENE MODAL (Shared Hub Primitive + Peek Board + Cutscenes Toggle) */}
      {combatReport && (() => {
        const sorted = [...combatReport.participants].sort((a, b) => b.totalStrength - a.totalStrength);
        const top = sorted[0];
        const runner = sorted[1];
        return (
          <CombatCutsceneModal
            kicker={`ROUND ${combatReport.round} · CONFLICT STAGE ${combatReport.conflictStage}`}
            title={combatReport.conflictName}
            subtitle={combatReport.summaryLine}
            accentColor="#f97316"
            peekBoard={peekBoard}
            onTogglePeek={() => setPeekBoard((v) => !v)}
            onDisableCutscenes={() => {
              setCutscenesEnabled(false);
              setActiveCutsceneId(null);
            }}
            onClose={() => {
              setActiveCutsceneId(null);
              setPeekBoard(false);
            }}
            leftSide={
              top
                ? {
                    roleLabel: top.rank === 1 ? 'CONFLICT VICTOR' : 'TOP FORCE',
                    name: top.playerName,
                    sublabel: LEADERS[top.leaderId].name,
                    accentColor: top.color,
                    imageUrl: DIU_LEADER_ASSETS[top.leaderId],
                    imageAlt: LEADERS[top.leaderId].name,
                    imageFit: 'cover',
                    badgeText: `⚔ ${top.totalStrength} Strength`,
                    stats: [
                      { label: 'Troops', value: `${top.troops} (×2)` },
                      { label: 'Sandworms', value: `${top.sandworms} (×3)`, tone: top.sandworms > 0 ? 'gold' : 'neutral' },
                      { label: 'Swords', value: `+${top.swords}` },
                      { label: 'Spoils', value: top.rewardText, tone: 'good' },
                    ],
                    sprites: [
                      ...Array.from({ length: Math.min(top.sandworms, 3) }, (_, i) => ({
                        src: DIU_TOKEN_ASSETS.sandworm,
                        alt: `Sandworm ${i + 1}`,
                      })),
                      ...Array.from({ length: Math.min(top.troops, 5) }, (_, i) => ({
                        src: DIU_TOKEN_ASSETS.troop,
                        alt: `Troop ${i + 1}`,
                      })),
                    ],
                    stamp: top.doubledByWorm
                      ? { text: '2× SANDWORM REWARDS!', tone: 'gold' }
                      : top.rank === 1
                        ? { text: 'VICTORIOUS', tone: 'victory' }
                        : undefined,
                  }
                : undefined
            }
            rightSide={
              runner
                ? {
                    roleLabel: runner.rank ? `#${runner.rank} CONTENDER` : 'OPPOSING HOUSE',
                    name: runner.playerName,
                    sublabel: LEADERS[runner.leaderId].name,
                    accentColor: runner.color,
                    imageUrl: DIU_LEADER_ASSETS[runner.leaderId],
                    imageAlt: LEADERS[runner.leaderId].name,
                    imageFit: 'cover',
                    badgeText: `⚔ ${runner.totalStrength} Strength`,
                    stats: [
                      { label: 'Troops', value: `${runner.troops} (×2)` },
                      { label: 'Sandworms', value: `${runner.sandworms} (×3)`, tone: runner.sandworms > 0 ? 'gold' : 'neutral' },
                      { label: 'Swords', value: `+${runner.swords}` },
                      { label: 'Spoils', value: runner.rewardText },
                    ],
                    sprites: [
                      ...Array.from({ length: Math.min(runner.sandworms, 3) }, (_, i) => ({
                        src: DIU_TOKEN_ASSETS.sandworm,
                        alt: `Sandworm ${i + 1}`,
                      })),
                      ...Array.from({ length: Math.min(runner.troops, 5) }, (_, i) => ({
                        src: DIU_TOKEN_ASSETS.troop,
                        alt: `Troop ${i + 1}`,
                      })),
                    ],
                    stamp: runner.doubledByWorm
                      ? { text: '2× SANDWORM REWARDS!', tone: 'gold' }
                      : undefined,
                  }
                : undefined
            }
            centerBadge={{
              primary: 'VS',
              secondary: combatReport.shieldWallBlockedWorms ? 'Shield Wall Intact' : 'Open Desert',
              tone: combatReport.shieldWallBlockedWorms ? 'info' : 'gold',
            }}
          >
            {sorted.length > 2 && (
              <div className="diu-cs-extra-standings">
                {sorted.slice(2).map((p) => (
                  <div key={p.playerId} className="diu-cs-extra-row">
                    <strong>{p.playerName}</strong>
                    <span>⚔ {p.totalStrength}</span>
                    <span>{p.rewardText}</span>
                  </div>
                ))}
              </div>
            )}
          </CombatCutsceneModal>
        );
      })()}

      {/* GAME OVER VICTORY MODAL */}
      {gameState.phase === 'game-over' && activeCutsceneId === null && (
        <TableDialog className="bgh-dialog-frame" maxWidth={640} label="Match Victory Summary">
          <div className="diu-victory-modal">
            <Trophy size={42} color="#fbbf24" />
            <h2>
              {gameState.winnerIds.map((id) => getPlayer(gameState, id).name).join(' & ')}{' '}
              {gameState.winnerIds.length > 1
                ? 'Share Victory!'
                : getPlayer(gameState, gameState.winnerIds[0]!).name === 'You'
                  ? 'Rule Arrakis!'
                  : 'Rules Arrakis!'}
            </h2>
            <p className="diu-muted">
              Final Standings after Round {gameState.round} (Tiebreakers: Spice → Solari → Water → Garrison)
            </p>
            <div className="diu-standings-list">
              {[...gameState.players]
                .sort((a, b) => b.vp - a.vp || b.spice - a.spice || b.solari - a.solari || b.water - a.water)
                .map((p, idx) => (
                  <div
                    key={p.id}
                    className={`diu-standing-row ${gameState.winnerIds.includes(p.id) ? 'is-winner' : ''}`}
                  >
                    <span className="diu-order-badge">#{idx + 1}</span>
                    <img src={DIU_LEADER_ASSETS[p.leaderId]} alt={LEADERS[p.leaderId].name} className="diu-rival-avatar" />
                    <div className="diu-standing-name">
                      <strong>{p.name}</strong>
                      <small>{LEADERS[p.leaderId].name}</small>
                    </div>
                    <div className="diu-standing-scores">
                      <strong>{p.vp} VP</strong>
                      <span>
                        Spice {p.spice} · Sol {p.solari} · Wtr {p.water}
                      </span>
                    </div>
                  </div>
                ))}
            </div>
            <div className="diu-victory-actions">
              <button type="button" className="diu-btn is-primary" onClick={handleResetGame}>
                Play Again
              </button>
              <button type="button" className="diu-btn" onClick={onBackHome}>
                Back to Hub
              </button>
            </div>
          </div>
        </TableDialog>
      )}

      {/* CONTEXTUAL INSPECTOR & GUIDE MODAL */}
      {inspectTarget && (
        <DuneHelpCard
          target={inspectTarget}
          state={gameState}
          note={isPhone ? inspectNote : undefined}
          onClose={() => {
            setInspectTarget(null);
            setInspectNote(undefined);
          }}
        />
      )}

      {/* RIVAL INSPECTOR MODAL */}
      {rivalInspectId && (
        <RivalInspectorModal
          player={getPlayer(gameState, rivalInspectId)}
          state={gameState}
          onInspectLeader={
            isPhone
              ? () => {
                  const p = getPlayer(gameState, rivalInspectId);
                  setRivalInspectId(null);
                  setInspectTarget({ kind: 'leader', leaderId: p.leaderId, playerId: p.id });
                }
              : undefined
          }
          onClose={() => setRivalInspectId(null)}
        />
      )}

      {/* KEYBOARD HOTKEYS CHEAT SHEET */}
      {hotkeysOpen && (
        <HotkeysGuideModal
          title="Dune: Imperium – Uprising"
          subtitle="Keyboard Controls & Tabletop Shortcuts"
          accentColor="#f5b942"
          shortcuts={DUNE_HOTKEYS}
          onClose={() => setHotkeysOpen(false)}
        />
      )}

      {/* SPACE-FIRST QUICK CARD PICKER BAR (Dire Wolf Digital UX) */}
      {selectedSpaceId && spaceFirstCards.length > 0 && !activePrompt && !isPhone && (
        <div className="diu-space-picker-bar" role="status" aria-live="polite">
          <span>
            Send Agent to <strong>{BOARD_SPACES[selectedSpaceId].name}</strong> with:
          </span>
          <div className="diu-space-picker-btns">
            {spaceFirstCards.map((inst) => (
              <button
                key={inst.uid}
                type="button"
                className="diu-btn is-primary is-compact"
                onClick={() =>
                  dispatchAction({
                    type: 'SEND_AGENT',
                    playerId: me.id,
                    cardUid: inst.uid,
                    spaceId: selectedSpaceId,
                  })
                }
              >
                {CARDS[inst.defId]?.name}
              </button>
            ))}
            <button
              type="button"
              className="diu-btn is-compact"
              onClick={() => setSelectedSpaceId(null)}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* NON-BLOCKING DIGITAL CARD HOVER PREVIEW (Pointer-Events None!) */}
      {hoveredCardDefId && !isTouch && !isPhone && !activePrompt && !inspectTarget && !marketExpanded && (() => {
        const def = CARDS[hoveredCardDefId];
        if (!def) return null;
        return (
          <div className="diu-hover-card-preview" aria-hidden="true">
            <div className="diu-hover-art">
              <img src={DIU_CARD_ASSETS[def.artKey]} alt={def.name} />
              {def.cost > 0 && <span className="diu-hover-cost">✦ {def.cost}</span>}
            </div>
            <div className="diu-hover-body">
              <strong>{def.name}</strong>
              {def.factions.length > 0 && (
                <div className="diu-hover-facs">
                  {def.factions.map((f) => (
                    <span key={f} style={{ color: FACTION_META[f].color }}>
                      {FACTION_META[f].name}
                    </span>
                  ))}
                </div>
              )}
              {def.agentText && (
                <p className="diu-hover-agent">
                  <em>Agent:</em> {def.agentText}
                </p>
              )}
              <p className="diu-hover-reveal">
                <em>Reveal:</em> {def.revealText ?? `+${def.revealPersuasion} Persuasion, +${def.revealSwords} Swords`}
              </p>
            </div>
          </div>
        );
      })()}

      {/* FULL-ART IMPERIUM MARKET GALLERY MODAL (M Hotkey) */}
      {marketExpanded && (
        <TableDialog
          className="bgh-dialog-frame"
          maxWidth={980}
          label="Imperium Market Gallery"
          onDismiss={() => setMarketExpanded(false)}
        >
          <div className="diu-market-gallery-modal">
            <div className="diu-help-head">
              <div>
                <span className="diu-kicker">IMPERIUM ROW · {gameState.imperiumDeck.length} IN DECK</span>
                <h3>
                  Imperium Market{' '}
                  {me.hasRevealed && isMyTurn ? `— ${me.revealPersuasion} Persuasion Available` : ''}
                </h3>
              </div>
              <button
                type="button"
                className="diu-icon-close-btn"
                aria-label="Close Imperium Market Gallery"
                onClick={() => setMarketExpanded(false)}
              >
                <X size={16} />
              </button>
            </div>
            <div className="diu-gallery-grid">
              {gameState.imperiumRow.map((inst) => {
                const def = CARDS[inst.defId]!;
                const canBuy =
                  isMyTurn && me.hasRevealed && !activePrompt && me.revealPersuasion >= def.cost;
                return (
                  <div key={inst.uid} className={`diu-gallery-card ${canBuy ? 'is-affordable' : ''}`}>
                    <div className="diu-gallery-art">
                      <img src={DIU_CARD_ASSETS[def.artKey]} alt={def.name} />
                      <span className="diu-hover-cost">✦ {def.cost}</span>
                      <div className="diu-card-left-icons">
                        {def.agentIcons.slice(0, 4).map((ic) => (
                          <span
                            key={ic}
                            className="diu-icon-dot"
                            style={{ background: SPACE_ICON_META[ic].color }}
                          >
                            {SPACE_ICON_META[ic].symbol}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="diu-gallery-body">
                      <strong>{def.name}</strong>
                      {def.agentText && <p className="diu-hover-agent">Agent: {def.agentText}</p>}
                      <p className="diu-hover-reveal">
                        Reveal: {def.revealText ?? `+${def.revealPersuasion}P / +${def.revealSwords}Sw`}
                      </p>
                      <button
                        type="button"
                        className="diu-btn is-primary is-compact"
                        disabled={!canBuy}
                        onClick={() => {
                          dispatchAction({
                            type: 'ACQUIRE_CARD',
                            playerId: me.id,
                            source: 'imperium-row',
                            cardUid: inst.uid,
                          });
                        }}
                      >
                        {canBuy ? `Acquire (${def.cost} Pers)` : `Cost: ${def.cost} Pers`}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </TableDialog>
      )}

      {/* DECK / PLAY AREA / DISCARD PILE VIEWER MODAL */}
      {pileViewer && (
        <DunePileViewerModal
          title={
            pileViewer === 'deck'
              ? 'Your Draw Deck'
              : pileViewer === 'playArea'
                ? 'Cards Played This Round'
                : 'Your Discard Pile'
          }
          subtitle={
            pileViewer === 'deck'
              ? 'Shown in alphabetical order so upcoming draw order remains hidden.'
              : pileViewer === 'playArea'
                ? 'Cards played on Agent & Reveal turns this round (discarded at round end).'
                : 'Cards currently in your discard pile (reshuffled when Draw Deck empties).'
          }
          cards={
            pileViewer === 'deck'
              ? me.deck
              : pileViewer === 'playArea'
                ? me.playArea
                : me.discard
          }
          sortAlphabetical={pileViewer === 'deck'}
          onInspectCard={(defId) => {
            setPileViewer(null);
            setInspectTarget({ kind: 'card', defId });
          }}
          onClose={() => setPileViewer(null)}
        />
      )}
    </div>
  );
};
