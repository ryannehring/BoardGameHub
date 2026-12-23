import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Anchor,
  BookOpen,
  Bot,
  Check,
  Compass,
  ExternalLink,
  Film,
  Keyboard,
  Maximize2,
  Minimize2,
  Plus,
  QrCode as QrCodeIcon,
  ScrollText,
  Ship,
  Smartphone,
  Tv,
  UserMinus,
  Users,
  Wifi,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { CombatCutsceneModal, HotkeysGuideModal, type HotkeySpec } from '../../hub/CombatCutsceneShell';
import { GameMenu } from '../../hub/GameMenu';
import { JackboxJoinCard } from '../../hub/JackboxJoinCard';
import {
  buildJackboxJoinUrl,
  generateShortRoomCode,
  getViewModeFromUrl,
  setViewModeParam,
} from '../../hub/lanNetwork';
import { resolveGameSeed } from '../../hub/random';
import { SeedInputRow } from '../../hub/SeedControls';
import type { GameAppProps } from '../../hub/types';
import { useLanRoom } from '../../hub/useLanRoom';
import { isTypingInInput, useCutscenesPreference } from '../../hub/useTabletopPreferences';
import { useIsTouch } from '../../hub/useViewport';
import { runSingleAiStep } from './ai';
import { FTK_ASSETS } from './assets';
import {
  CREW_AVATARS,
  DEFAULT_AI_NAMES,
  FACTION_META,
  getMapNode,
  getMutinyThreshold,
  MAX_PLAYERS,
  MIN_PLAYERS,
} from './data';
import {
  appointEmergencyNavigator,
  appointNavigationTeam,
  beginVoyageNow,
  captainPickNavCard,
  confirmRoleBriefing,
  createFeedTheKrakenGame,
  decideTelescopeCard,
  eliminateMutinyTieContender,
  getActiveActors,
  getPlayer,
  lieutenantPickNavCard,
  navigatorJumpOverboard,
  navigatorPlayNavCard,
  resolveCabinSearch,
  resolveFeedTheKraken,
  resolveFloggingReveal,
  resolveMermaidTarget,
  resolveOffWithTongue,
  resolveRitualConversion,
  resolveRitualCultSearch,
  resolveRitualGunsStash,
  selectFloggingTarget,
  selectTelescopeTarget,
  submitMutinyBid,
} from './engine';
import './FeedTheKraken.css';
import { FeedTheKrakenHelpCard } from './FeedTheKrakenHelpCard';
import { PhoneControllerView } from './PhoneControllerView';
import { PlayerActionDeck, type PlayerActionHandlers } from './PlayerActionDeck';
import type { CutsceneEvent, Faction, FeedTheKrakenState, JourneyType, MapNode } from './types';
import { VoyageBoard } from './VoyageBoard';

type PresentationMode = 'tabletop' | 'screen' | 'phone';

const HOTKEYS: HotkeySpec[] = [
  { keys: ['1', '2'], label: 'Choose navigation card option (when drafting/steering)' },
  { keys: ['P'], label: 'Toggle Peek Board during active reveal cutscene' },
  { keys: ['G'], label: 'Open / close Rules, Map Actions & Space Inspector' },
  { keys: ['L'], label: 'Toggle Voyage Chronicle log drawer' },
  { keys: ['+', '-', '0'], label: 'Zoom Voyage Chart in, out, or reset to 100%' },
  { keys: ['F'], label: 'Toggle Fullscreen Projector mode (TV Screen)' },
  { keys: ['?'], label: 'Open / close this Keyboard Controls guide' },
  { keys: ['Esc'], label: 'Close open modal, drawer, or un-peek cutscene' },
];

function phaseHeadline(state: FeedTheKrakenState): { tag: string; text: string } {
  const cap = getPlayer(state, state.captainId)?.name ?? 'Captain';
  const lt = getPlayer(state, state.lieutenantId)?.name ?? 'Lieutenant';
  const nav = getPlayer(state, state.navigatorId)?.name ?? 'Navigator';
  switch (state.phase) {
    case 'role_briefing':
      return { tag: 'SEA BAGS', text: 'Check your secret faction on your phone and tap Ready!' };
    case 'appoint_team':
      return { tag: 'APPOINT CREW', text: `Captain ${cap} is choosing a Lieutenant and Navigator.` };
    case 'mutiny': {
      const th = getMutinyThreshold(state.players.length);
      const pending = getActiveActors(state).length;
      return {
        tag: `MUTINY (${th}+ GUNS)`,
        text: `Secret fists out! Waiting for ${pending} crewmate${pending === 1 ? '' : 's'} to lock in.`,
      };
    }
    case 'mutiny_tiebreak':
      return { tag: 'TIE-BREAK', text: `Outgoing Captain ${cap} must eliminate a tied mutineer.` };
    case 'nav_captain':
      return { tag: 'NAVIGATION', text: `Captain ${cap} is secretly sealing 1 of 2 navigation cards.` };
    case 'nav_lieutenant':
      return { tag: 'NAVIGATION', text: `Lieutenant ${lt} is secretly sealing 1 of 2 navigation cards.` };
    case 'nav_navigator':
      return { tag: 'AT THE HELM', text: `Navigator ${nav} is steering The Instabil — or jumping overboard!` };
    case 'emergency_navigator':
      return { tag: 'EMERGENCY', text: `Captain ${cap} must appoint an Emergency Navigator (no Mutiny!).` };
    case 'map_cabin_search':
      return { tag: 'CABIN SEARCH', text: `Captain ${cap} is choosing a crewmate to secretly search.` };
    case 'map_flogging_target':
      return { tag: 'FLOGGING', text: `Captain ${cap} is choosing a crewmate to flog at the mast.` };
    case 'map_flogging_reveal':
      return {
        tag: 'FLOGGING',
        text: `${getPlayer(state, state.pendingActorId)?.name ?? 'Target'} is publicly disproving one faction.`,
      };
    case 'map_tongue':
      return { tag: 'OFF WITH TONGUE', text: `Captain ${cap} is silencing one crewmate for the rest of the voyage!` };
    case 'map_feed_kraken':
      return { tag: 'FEED THE KRAKEN', text: `Captain ${cap} must choose who to cast to the Kraken!` };
    case 'nav_mermaid_target':
      return { tag: 'MERMAID', text: `Captain ${cap} is choosing who peeks at the Deep Sea discard pile.` };
    case 'nav_telescope_target':
      return { tag: 'TELESCOPE', text: `Captain ${cap} is handing the spyglass to a crewmate.` };
    case 'nav_telescope_decide':
      return {
        tag: 'TELESCOPE',
        text: `${getPlayer(state, state.pendingActorId)?.name ?? 'Lookout'} is inspecting the top navigation card.`,
      };
    case 'ritual_conversion':
    case 'ritual_guns_stash':
    case 'ritual_cult_search':
      return {
        tag: 'CULT RITUAL',
        text: `Close your eyes! The Cult Leader is secretly performing ${state.activeRitual?.title ?? 'a ritual'}…`,
      };
    case 'game_over':
      return {
        tag: 'VOYAGE ENDED',
        text: state.winnerFaction
          ? `${FACTION_META[state.winnerFaction].plural} win!`
          : 'Voyage concluded.',
      };
  }
}

export const FeedTheKrakenApp: React.FC<GameAppProps> = ({ initialRoomCode, onBackHome }) => {
  // Presentation mode: 'screen' (TV Board), 'phone' (Jackbox Controller), 'tabletop' (Solo / Desktop)
  const [viewMode, setViewMode] = useState<PresentationMode>(() => {
    const urlView = getViewModeFromUrl();
    if (urlView === 'screen') return 'screen';
    if (urlView === 'phone') return 'phone';
    return 'tabletop';
  });

  // Local / synced game state
  const [localState, setLocalState] = useState<FeedTheKrakenState | null>(null);
  const [soloPlayerCount, setSoloPlayerCount] = useState<number>(6);
  const [soloJourney, setSoloJourney] = useState<JourneyType>('quick');
  const [soloName, setSoloName] = useState<string>('Captain You');
  const [seedInput, setSeedInput] = useState<string>('');

  // Join-by-code form state (for Phone mode)
  const [joinCodeInput, setJoinCodeInput] = useState<string>(initialRoomCode ?? '');
  const [phoneName, setPhoneName] = useState<string>('');
  const [phoneAvatar, setPhoneAvatar] = useState<string>(CREW_AVATARS[0].id);

  // TV Lobby settings
  const [tvJourney, setTvJourney] = useState<JourneyType>('quick');
  const [tvAiBots, setTvAiBots] = useState<number>(0);

  // UI overlays & preferences
  const {
    cutscenesEnabled: cutscenesOn,
    setCutscenesEnabled: setCutscenesOn,
    toggleCutscenes,
  } = useCutscenesPreference('feed-the-kraken');
  const [dismissedCutsceneId, setDismissedCutsceneId] = useState<number>(0);
  const [peekBoard, setPeekBoard] = useState<boolean>(false);
  const [showHelp, setShowHelp] = useState<boolean>(false);
  const [inspectedNode, setInspectedNode] = useState<MapNode | null>(null);
  const [showHotkeys, setShowHotkeys] = useState<boolean>(false);
  const [showChronicle, setShowChronicle] = useState<boolean>(false);
  const [showQrModal, setShowQrModal] = useState<boolean>(false);
  const [zoom, setZoom] = useState<number>(1);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [aiToast, setAiToast] = useState<string | null>(null);
  // Finger-only devices have no keyboard: the hotkey sheet and key badges are left out of the menu there.
  const isTouch = useIsTouch();

  const aiToastTimerRef = useRef<number | null>(null);

  const lan = useLanRoom<FeedTheKrakenState>({
    gameType: 'feed-the-kraken',
    initialRoomCode,
    maxPlayers: MAX_PLAYERS,
    spectatorAutoJoin: viewMode === 'screen',
    setLocalState,
    onStateSync: (syncedState, payload, isInitial) => {
      if (syncedState) {
        setLocalState(syncedState);
        if (isInitial) {
          window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
        }
      } else if (payload.phase === 'lobby') {
        setLocalState(null);
      }
    },
  });

  const state = localState;
  const inLan = Boolean(lan.roomId);
  const isDisplayHost = Boolean(lan.lobby?.hostAsDisplay && lan.lobby.hostClientId === lan.clientId);
  const isLanHost = Boolean(lan.lobby && lan.lobby.hostClientId === lan.clientId);

  // Determine which player seat this browser controls (null on TV Screen!)
  const controlledPlayerId = useMemo<string | null>(() => {
    if (!state) return null;
    if (viewMode === 'screen') return null;
    if (inLan) return lan.controlledPlayerId;
    return state.players.find((p) => !p.isAi)?.id ?? state.players[0]?.id ?? null;
  }, [state, viewMode, inLan, lan.controlledPlayerId]);

  const showAiToast = useCallback((msg: string) => {
    setAiToast(msg);
    if (aiToastTimerRef.current) window.clearTimeout(aiToastTimerRef.current);
    aiToastTimerRef.current = window.setTimeout(() => setAiToast(null), 2600);
  }, []);

  useEffect(() => {
    return () => {
      if (aiToastTimerRef.current) window.clearTimeout(aiToastTimerRef.current);
    };
  }, []);

  // Track browser fullscreen state
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  // Active cutscene computation (respects Cutscenes ON/OFF + pauses while QR modal is open)
  const activeCutscene: CutsceneEvent | null = useMemo(() => {
    if (!state?.lastCutscene) return null;
    if (viewMode === 'phone') return null; // Phones stay focused on controls; TV / Tabletop displays cutscenes
    if (showQrModal) return null; // Never cover the reconnect QR modal with an auto-advancing cutscene
    if (state.lastCutscene.id <= dismissedCutsceneId) return null;
    if (!cutscenesOn && state.lastCutscene.kind !== 'victory') return null;
    return state.lastCutscene;
  }, [state?.lastCutscene, viewMode, showQrModal, dismissedCutsceneId, cutscenesOn]);

  const closeCutscene = useCallback(() => {
    if (state?.lastCutscene) {
      setDismissedCutsceneId(state.lastCutscene.id);
    }
    setPeekBoard(false);
  }, [state?.lastCutscene]);

  // Unified mutation helper (supports both Local & LAN with optimistic replay for concurrent phone votes!)
  const applyMove = useCallback(
    (
      updater: (cur: FeedTheKrakenState) => FeedTheKrakenState,
      canReplay?: (before: FeedTheKrakenState, current: FeedTheKrakenState) => boolean
    ) => {
      if (inLan) {
        lan.mutateShared(updater, canReplay);
      } else {
        setLocalState((prev) => (prev ? updater(prev) : prev));
      }
    },
    [inLan, lan]
  );

  const handlers: PlayerActionHandlers = useMemo(
    () => ({
      onConfirmBriefing: (playerId) =>
        applyMove(
          (s) => confirmRoleBriefing(s, playerId),
          (before, cur) => before.phase === 'role_briefing' && cur.phase === 'role_briefing'
        ),
      onAppointTeam: (ltId, navId) => applyMove((s) => appointNavigationTeam(s, ltId, navId)),
      onSubmitMutiny: (playerId, guns) =>
        applyMove(
          (s) => submitMutinyBid(s, playerId, guns),
          (before, cur) =>
            cur.phase === 'mutiny' &&
            cur.round === before.round &&
            !(playerId in cur.mutinyBids)
        ),
      onEliminateTie: (targetId) => applyMove((s) => eliminateMutinyTieContender(s, targetId)),
      onCaptainPickNav: (cardId) => applyMove((s) => captainPickNavCard(s, cardId)),
      onLieutenantPickNav: (cardId) => applyMove((s) => lieutenantPickNavCard(s, cardId)),
      onNavigatorPlayNav: (cardId) => applyMove((s) => navigatorPlayNavCard(s, cardId)),
      onNavigatorJump: () => applyMove((s) => navigatorJumpOverboard(s)),
      onEmergencyNavigator: (navId) => applyMove((s) => appointEmergencyNavigator(s, navId)),
      onCabinSearch: (targetId) => applyMove((s) => resolveCabinSearch(s, targetId)),
      onFloggingTarget: (targetId) => applyMove((s) => selectFloggingTarget(s, targetId)),
      onFloggingReveal: (notFaction: Faction) => applyMove((s) => resolveFloggingReveal(s, notFaction)),
      onOffWithTongue: (targetId) => applyMove((s) => resolveOffWithTongue(s, targetId)),
      onFeedKraken: (targetId) => applyMove((s) => resolveFeedTheKraken(s, targetId)),
      onMermaidTarget: (targetId) => applyMove((s) => resolveMermaidTarget(s, targetId)),
      onTelescopeTarget: (targetId) => applyMove((s) => selectTelescopeTarget(s, targetId)),
      onTelescopeDecide: (keep) => applyMove((s) => decideTelescopeCard(s, keep)),
      onRitualConvert: (targetId) => applyMove((s) => resolveRitualConversion(s, targetId)),
      onRitualGunsStash: (dist) => applyMove((s) => resolveRitualGunsStash(s, dist)),
      onRitualCultSearchDone: () => applyMove((s) => resolveRitualCultSearch(s)),
    }),
    [applyMove]
  );

  // Host / Solo AI Turn Runner (only runs on Solo OR on the LAN Host browser — paused during active cutscenes!)
  useEffect(() => {
    if (!state || state.phase === 'game_over') return;
    if (activeCutscene) return;
    if (inLan && !isLanHost) return;

    const actors = getActiveActors(state);
    const hasAiActor = actors.some((id) => getPlayer(state, id)?.isAi);
    if (!hasAiActor) return;

    const timer = window.setTimeout(() => {
      const res = runSingleAiStep(state);
      if (!res) return;
      showAiToast(res.summary);
      applyMove(
        (cur) => {
          const step = runSingleAiStep(cur);
          return step ? step.nextState : cur;
        },
        (before, cur) => cur.phase === before.phase && cur.round === before.round
      );
    }, 680);

    return () => window.clearTimeout(timer);
  }, [state, activeCutscene, inLan, isLanHost, applyMove, showAiToast]);

  // An unattended TV must not freeze phone players: while an AI crew member is
  // waiting to act, dismiss the cutscene for them after a readable pause.
  // (Victory stays manual — the game is over and nobody is waiting.)
  useEffect(() => {
    if (!activeCutscene || activeCutscene.kind === 'victory') return;
    if (!state || state.phase === 'game_over') return;
    if (inLan && !isLanHost) return;
    const hasAiActor = getActiveActors(state).some((id) => getPlayer(state, id)?.isAi);
    if (!hasAiActor) return;
    const timer = window.setTimeout(closeCutscene, 3500);
    return () => window.clearTimeout(timer);
  }, [activeCutscene, state, inLan, isLanHost, closeCutscene]);

  // Keyboard-First Hotkeys (guarded with isTypingInInput)
  useEffect(() => {
    if (!state || viewMode === 'phone') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingInInput(e)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();

      if (e.key === '?' || (e.shiftKey && e.key === '/')) {
        e.preventDefault();
        setShowHelp(false);
        setInspectedNode(null);
        setShowHotkeys((v) => !v);
        return;
      }
      if (e.key === 'Escape') {
        if (showHotkeys) {
          e.preventDefault();
          setShowHotkeys(false);
        } else if (showHelp) {
          e.preventDefault();
          setShowHelp(false);
          setInspectedNode(null);
        } else if (showQrModal) {
          e.preventDefault();
          setShowQrModal(false);
        } else if (showChronicle) {
          e.preventDefault();
          setShowChronicle(false);
        }
        return;
      }
      if (activeCutscene) return; // CombatCutsceneModal handles P / Esc / Enter

      if (k === 'g') {
        e.preventDefault();
        setShowHelp((v) => !v);
      } else if (k === 'l') {
        e.preventDefault();
        setShowChronicle((v) => !v);
      } else if (k === 'f' && viewMode === 'screen') {
        e.preventDefault();
        toggleFullscreen();
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        setZoom((z) => Math.min(1.5, Number((z + 0.15).toFixed(2))));
      } else if (e.key === '-') {
        e.preventDefault();
        setZoom((z) => Math.max(0.85, Number((z - 0.15).toFixed(2))));
      } else if (e.key === '0') {
        e.preventDefault();
        setZoom(1);
      } else if ((e.key === '1' || e.key === '2') && controlledPlayerId && state.pendingNav) {
        const idx = Number(e.key) - 1;
        if (state.phase === 'nav_captain' && state.captainId === controlledPlayerId) {
          const card = state.pendingNav.captainDraw[idx];
          if (card) {
            e.preventDefault();
            handlers.onCaptainPickNav(card.id);
          }
        } else if (state.phase === 'nav_lieutenant' && state.lieutenantId === controlledPlayerId) {
          const card = state.pendingNav.lieutenantDraw[idx];
          if (card) {
            e.preventDefault();
            handlers.onLieutenantPickNav(card.id);
          }
        } else if (state.phase === 'nav_navigator' && state.navigatorId === controlledPlayerId) {
          const card = state.pendingNav.navigatorOptions[idx];
          if (card) {
            e.preventDefault();
            handlers.onNavigatorPlayNav(card.id);
          }
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    state,
    viewMode,
    activeCutscene,
    showHotkeys,
    showHelp,
    showQrModal,
    showChronicle,
    controlledPlayerId,
    handlers,
    toggleFullscreen,
  ]);

  // ---- LOBBY & LAUNCH ACTIONS ----
  const handleLaunchTvRoom = async () => {
    const code = generateShortRoomCode();
    setViewMode('screen');
    setViewModeParam('screen');
    await lan.createLobby(
      code,
      'Main TV Board',
      { journey: tvJourney, aiBots: tvAiBots },
      { hostAsDisplay: true }
    );
  };

  const handleJoinAsPhone = async () => {
    const code = joinCodeInput.trim().toUpperCase();
    if (!code) {
      lan.setError('Enter the 4-letter Room Code shown on the main TV screen.');
      return;
    }
    setViewMode('phone');
    setViewModeParam('phone');
    await lan.joinRoom(code, phoneName.trim() || 'Deckhand');
  };

  const handleStartSoloGame = () => {
    const seed = resolveGameSeed(seedInput);
    const players = [
      { id: 'p_1', name: soloName.trim() || 'Captain You', isAi: false, avatarId: CREW_AVATARS[0].id },
      ...Array.from({ length: soloPlayerCount - 1 }, (_, i) => ({
        id: `p_${i + 2}`,
        name: DEFAULT_AI_NAMES[i % DEFAULT_AI_NAMES.length],
        isAi: true,
        avatarId: CREW_AVATARS[(i + 1) % CREW_AVATARS.length].id,
      })),
    ];
    const fresh = createFeedTheKrakenGame({
      players,
      journey: soloJourney,
      seed,
    });
    setViewMode('tabletop');
    setViewModeParam(null);
    setDismissedCutsceneId(0);
    setLocalState(fresh);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const handleStartTvMatch = async () => {
    if (!lan.lobby) return;
    const humanMembers = lan.lobby.members;
    const botCount = Math.max(0, Math.min(MAX_PLAYERS - humanMembers.length, tvAiBots));
    const total = humanMembers.length + botCount;
    if (total < MIN_PLAYERS) {
      lan.setError(
        `Feed the Kraken needs at least ${MIN_PLAYERS} crew (${total} right now). Have more phones scan the QR or add AI Crew Bots!`
      );
      return;
    }
    const seed = resolveGameSeed(seedInput);
    const seatOwners: Record<string, string> = {};
    const players: Array<{ id: string; name: string; isAi: boolean; avatarId?: string }> = [];

    humanMembers.forEach((m, idx) => {
      const pid = `p_${idx + 1}`;
      seatOwners[pid] = m.clientId;
      players.push({
        id: pid,
        name: m.name || `Crew ${idx + 1}`,
        isAi: false,
        avatarId:
          typeof m.meta?.avatarId === 'string'
            ? m.meta.avatarId
            : CREW_AVATARS[idx % CREW_AVATARS.length].id,
      });
    });

    for (let b = 0; b < botCount; b++) {
      const idx = players.length;
      players.push({
        id: `p_${idx + 1}`,
        name: `${DEFAULT_AI_NAMES[b % DEFAULT_AI_NAMES.length]} (AI)`,
        isAi: true,
        avatarId: CREW_AVATARS[idx % CREW_AVATARS.length].id,
      });
    }

    const initial = createFeedTheKrakenGame({
      players,
      journey: tvJourney,
      seed,
    });
    setDismissedCutsceneId(0);
    await lan.startGame(initial, seatOwners);
  };

  const handleLeaveOrReset = async () => {
    if (inLan) {
      await lan.leaveRoom();
    }
    setLocalState(null);
    setViewMode('tabletop');
    setViewModeParam(null);
    setDismissedCutsceneId(0);
    setPeekBoard(false);
  };

  const openInspector = (node: MapNode) => {
    setInspectedNode(node);
    setShowHelp(true);
  };

  // ============================================================================
  // RENDER 1: JACKBOX LOBBY (TV MAIN SCREEN OR PHONE WAITING ROOM)
  // ============================================================================
  if (inLan && lan.phase === 'lobby' && lan.lobby && !state) {
    const members = lan.lobby.members;
    const meInLobby = members.find((m) => m.clientId === lan.clientId);
    const showTvLobby = viewMode === 'screen' || isDisplayHost;

    if (showTvLobby) {
      const totalCrew = members.length + tvAiBots;
      const needed = Math.max(0, MIN_PLAYERS - totalCrew);
      const phoneTestUrl = buildJackboxJoinUrl({
        gameType: 'feed-the-kraken',
        roomId: lan.roomId!,
        view: 'phone',
      });

      return (
        <div className="ftk-root ftk-mode-lobby-tv">
          <header className="ftk-topbar">
            <div className="ftk-brand">
              <Ship size={19} color="#f4d38c" />
              <span className="ftk-brand-title">FEED THE KRAKEN</span>
              <span className="ftk-pill is-tv">
                <Tv size={12} /> TV PROJECTOR LOBBY
              </span>
              <span className="ftk-pill">ROOM {lan.roomId}</span>
            </div>
            <div className="ftk-topbar-right">
              <button type="button" className="ftk-btn is-sm" onClick={toggleFullscreen}>
                {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                {isFullscreen ? 'Exit Fullscreen' : 'Fullscreen TV'}
              </button>
              <a
                href={phoneTestUrl}
                target="_blank"
                rel="noreferrer"
                className="ftk-btn is-sm"
                title="Open a Phone Controller tab on this device to test"
              >
                <Smartphone size={14} /> Test Phone Tab <ExternalLink size={12} />
              </a>
              <GameMenu
                theme="maritime"
                lan={{
                  roomId: lan.roomId,
                  connected: lan.connected,
                  clientsCount: lan.clientsCount,
                  url: phoneTestUrl,
                }}
                onNewGame={handleLeaveOrReset}
                newGameLabel="Close TV Room"
                onBackHome={onBackHome}
              />
            </div>
          </header>

          <div className="ftk-setup-wrap">
            {lan.error && (
              <div className="ftk-panel" style={{ borderColor: '#f87171', color: '#fecaca' }} role="alert">
                {lan.error}
              </div>
            )}

            <div className="ftk-tv-lobby-grid">
              {/* Left: Scannable Jackbox QR Join Card */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <JackboxJoinCard
                  gameType="feed-the-kraken"
                  roomId={lan.roomId!}
                  view="phone"
                  qrSize={220}
                  title="Scan With Your Phone to Board The Instabil!"
                  subtitle="Keep this big screen projected on the TV — every player gets their secret Sea Bag, hidden Mutiny pistols, and Navigation cards right on their phone."
                />

                <div className="ftk-panel" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <strong style={{ color: '#f4d38c', fontSize: 13 }}>VOYAGE SETTINGS</strong>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className={`ftk-btn is-sm${tvJourney === 'quick' ? ' is-gold' : ''}`}
                      onClick={() => setTvJourney('quick')}
                    >
                      Quick Journey (5–7P • 19 Cards)
                    </button>
                    <button
                      type="button"
                      className={`ftk-btn is-sm${tvJourney === 'long' ? ' is-gold' : ''}`}
                      onClick={() => setTvJourney('long')}
                    >
                      Long Journey (7–11P • 23 Cards)
                    </button>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      paddingTop: 6,
                      borderTop: '1px solid rgba(255,255,255,0.1)',
                    }}
                  >
                    <div>
                      <strong style={{ fontSize: 13 }}>
                        <Bot size={14} style={{ verticalAlign: 'middle', marginRight: 5 }} />
                        AI Crew Bots: {tvAiBots}
                      </strong>
                      <div style={{ fontSize: 11.5, color: '#94a3b8' }}>
                        Fill remaining seats up to 5–11 players if fewer than 5 phones are present.
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className="ftk-btn is-sm"
                        disabled={tvAiBots <= 0}
                        onClick={() => setTvAiBots((n) => Math.max(0, n - 1))}
                      >
                        −
                      </button>
                      <button
                        type="button"
                        className="ftk-btn is-sm"
                        disabled={members.length + tvAiBots >= MAX_PLAYERS}
                        onClick={() => setTvAiBots((n) => Math.min(MAX_PLAYERS - members.length, n + 1))}
                      >
                        <Plus size={13} /> Add Bot
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right: Live Crew Manifest */}
              <div className="ftk-panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 800, color: '#38bdf8', letterSpacing: '0.07em' }}>
                      LIVE CREW MANIFEST
                    </div>
                    <h2 style={{ margin: '2px 0 0', fontSize: 20, color: '#f8f3e8' }}>
                      {members.length} Phone{members.length === 1 ? '' : 's'} Boarded
                      {tvAiBots > 0 ? ` + ${tvAiBots} AI` : ''} ({totalCrew}/{MAX_PLAYERS})
                    </h2>
                  </div>
                  <span className="ftk-pill">
                    <Wifi size={12} color={lan.connected ? '#4ade80' : '#f87171'} /> {lan.clientsCount} online
                  </span>
                </div>

                {members.length === 0 && tvAiBots === 0 ? (
                  <div
                    style={{
                      padding: 26,
                      textAlign: 'center',
                      borderRadius: 12,
                      border: '1px dashed rgba(212, 169, 98, 0.35)',
                      color: '#94a3b8',
                      fontSize: 13.5,
                    }}
                  >
                    Waiting for crewmates to scan the QR code on their phones…
                    <br />
                    <span style={{ fontSize: 12 }}>
                      (Or click <strong>+ Add Bot</strong> to practice with AI crewmates!)
                    </span>
                  </div>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))', gap: 8 }}>
                    {members.map((m, idx) => {
                      const av =
                        CREW_AVATARS.find((a) => a.id === m.meta?.avatarId) ??
                        CREW_AVATARS[idx % CREW_AVATARS.length];
                      return (
                        <div
                          key={m.clientId}
                          className="ftk-seat-card"
                          style={{ borderColor: m.ready ? 'rgba(34,197,94,0.65)' : undefined }}
                        >
                          <div className="ftk-seat-head">
                            <span className="ftk-seat-name">
                              {av.emoji} {m.name}
                            </span>
                            <button
                              type="button"
                              className="ftk-btn is-sm"
                              style={{ padding: '2px 5px' }}
                              title={`Remove ${m.name}`}
                              aria-label={`Remove ${m.name}`}
                              onClick={() => lan.kickMember(m.clientId)}
                            >
                              <UserMinus size={12} />
                            </button>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ fontSize: 11, color: '#94a3b8' }}>Phone Player</span>
                            {m.ready && (
                              <span className="ftk-status-tag is-ready">
                                <Check size={10} /> Ready
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}

                    {Array.from({ length: tvAiBots }, (_, b) => (
                      <div key={`bot_${b}`} className="ftk-seat-card" style={{ opacity: 0.85 }}>
                        <div className="ftk-seat-head">
                          <span className="ftk-seat-name">
                            🤖 {DEFAULT_AI_NAMES[b % DEFAULT_AI_NAMES.length]}
                          </span>
                        </div>
                        <span style={{ fontSize: 11, color: '#94a3b8' }}>Tactical AI Crew</span>
                      </div>
                    ))}
                  </div>
                )}

                <div style={{ marginTop: 6, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {needed > 0 && (
                    <div style={{ fontSize: 12.5, color: '#fde68a' }}>
                      Need <strong>{needed}</strong> more crewmate{needed === 1 ? '' : 's'} (minimum {MIN_PLAYERS}) —
                      have friends scan the QR code or tap <strong>+ Add Bot</strong>!
                    </div>
                  )}
                  <button
                    type="button"
                    className="ftk-btn is-gold"
                    style={{ padding: '12px 18px', fontSize: 15 }}
                    disabled={totalCrew < MIN_PLAYERS}
                    onClick={handleStartTvMatch}
                  >
                    <Anchor size={16} /> Raise Anchor &amp; Start Voyage ({totalCrew} Players)
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      );
    }

    // PHONE LOBBY WAITING ROOM
    const myAv = (typeof meInLobby?.meta?.avatarId === 'string' ? meInLobby.meta.avatarId : phoneAvatar) || CREW_AVATARS[0].id;
    return (
      <div className="ftk-root ftk-mode-phone">
        <div className="ftk-phone-shell">
          <div className="ftk-panel" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <span className="ftk-pill is-phone">
                <Smartphone size={11} /> PHONE CONTROLLER
              </span>
              <h2 style={{ margin: '6px 0 0', fontSize: 18, color: '#f4d38c' }}>Room {lan.roomId}</h2>
            </div>
            <button type="button" className="ftk-btn is-sm" onClick={handleLeaveOrReset}>
              Leave
            </button>
          </div>

          <div className="ftk-panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <strong style={{ color: '#f4d38c', fontSize: 14 }}>Your Pirate Name</strong>
            <input
              type="text"
              className="ftk-input"
              maxLength={20}
              value={meInLobby?.name ?? phoneName}
              placeholder="Enter your name…"
              onChange={(e) => {
                setPhoneName(e.target.value);
                void lan.updateMember({ name: e.target.value });
              }}
            />

            <strong style={{ color: '#f4d38c', fontSize: 14 }}>Choose Your Avatar</strong>
            <div className="ftk-avatar-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
              {CREW_AVATARS.slice(0, 8).map((av) => (
                <button
                  key={av.id}
                  type="button"
                  className={`ftk-btn is-sm${myAv === av.id ? ' is-gold' : ''}`}
                  style={{ flexDirection: 'column', padding: '7px 4px', gap: 2 }}
                  onClick={() => {
                    setPhoneAvatar(av.id);
                    void lan.updateMember({ meta: { avatarId: av.id } });
                  }}
                >
                  <span style={{ fontSize: 18 }}>{av.emoji}</span>
                  <span style={{ fontSize: 10 }}>{av.label}</span>
                </button>
              ))}
            </div>

            <button
              type="button"
              className={`ftk-btn ${meInLobby?.ready ? 'is-sailor' : 'is-gold'}`}
              style={{ padding: '11px 16px', fontSize: 14 }}
              onClick={() => lan.updateMember({ ready: !meInLobby?.ready })}
            >
              <Check size={15} /> {meInLobby?.ready ? 'Ready! (Tap to Unready)' : 'I’m Ready to Sail!'}
            </button>
          </div>

          <div className="ftk-panel" style={{ fontSize: 12.5, color: '#cbd5e1' }}>
            <strong style={{ color: '#f4d38c' }}>Crew Boarded ({members.length}):</strong>{' '}
            {members.map((m) => m.name).join(', ')}
            <div style={{ marginTop: 6, color: '#94a3b8' }}>
              Keep your phone awake — as soon as the TV Host raises anchor, your secret Sea Bag will appear here!
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // RENDER 2: LAUNCH / SETUP SCREEN (Choose TV Projector, Phone Join, or Solo AI)
  // ============================================================================
  if (!state) {
    return (
      <div className="ftk-root ftk-mode-setup">
        <header className="ftk-topbar">
          <div className="ftk-brand">
            <Ship size={19} color="#f4d38c" />
            <span className="ftk-brand-title">FEED THE KRAKEN</span>
            <span className="ftk-pill">5–11 PLAYERS • SOCIAL DEDUCTION</span>
          </div>
          <div className="ftk-topbar-right">
            <button type="button" className="ftk-btn is-sm" onClick={() => setShowHelp(true)}>
              <BookOpen size={14} /> Rules Guide
            </button>
            <GameMenu theme="maritime" onBackHome={onBackHome} />
          </div>
        </header>

        <div className="ftk-setup-wrap">
          <div className="ftk-setup-hero">
            <img src={FTK_ASSETS.cover} alt="Feed the Kraken galleon and Kraken banner" draggable={false} />
            <div className="ftk-setup-hero-scrim">
              <div>
                <div style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '0.09em', color: '#fde68a' }}>
                  HIDDEN-ROLE MARITIME DEDUCTION • JACKBOX TV + PHONES &amp; SOLO AI
                </div>
                <h1 style={{ margin: '4px 0 6px', fontSize: 32, color: '#fff8e7', letterSpacing: '0.04em' }}>
                  FEED THE KRAKEN
                </h1>
                <p style={{ margin: 0, maxWidth: 660, fontSize: 13.5, color: '#e2e8f0', lineHeight: 1.5 }}>
                  One ship. Three secret factions. Loyal Sailors steer East to Bluewater Bay, Pirates steer West to
                  Crimson Cove, and the Cult Leader plots to drag everyone North into the Kraken’s Maw — or be fed to it!
                </p>
              </div>
            </div>
          </div>

          {lan.error && (
            <div className="ftk-panel" style={{ borderColor: '#f87171', color: '#fecaca' }} role="alert">
              {lan.error}
            </div>
          )}

          <div className="ftk-mode-grid">
            {/* MODE 1: JACKBOX TV / MAIN SCREEN HOST */}
            <div className="ftk-mode-card is-featured">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#38bdf8', fontWeight: 800 }}>
                <Tv size={19} /> PROJECT ON TV / MAIN SCREEN
              </div>
              <p style={{ margin: 0, fontSize: 13, color: '#cbd5e1', lineHeight: 1.5 }}>
                <strong>Jackbox Party Experience!</strong> Put this screen on your TV or projector as the public ocean
                board. Friends scan the QR code on their phones for private roles, secret mutiny pistols, and navigation
                cards — zero spoilers on the main screen!
              </p>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', fontSize: 11 }}>
                <span className="ftk-pill is-tv">Scan to join</span>
                <span className="ftk-pill">5–11 Phones + Optional AI</span>
                <span className="ftk-pill">100% Spoiler-Free TV</span>
              </div>
              <button
                type="button"
                className="ftk-btn is-gold"
                style={{ marginTop: 'auto', padding: '11px 16px', fontSize: 14 }}
                onClick={handleLaunchTvRoom}
              >
                <Tv size={16} /> Host Big-Screen Board Room
              </button>
            </div>

            {/* MODE 2: JOIN ON PHONE */}
            <div className="ftk-mode-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#fb923c', fontWeight: 800 }}>
                <Smartphone size={19} /> PLAY FROM YOUR PHONE
              </div>
              <p style={{ margin: 0, fontSize: 13, color: '#cbd5e1', lineHeight: 1.5 }}>
                Already have a TV room open? Enter the 4-letter Room Code shown on the main screen (or scan the TV’s QR
                code with your camera).
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <input
                  type="text"
                  className="ftk-input"
                  placeholder="Room Code (e.g. KRAK)"
                  maxLength={12}
                  value={joinCodeInput}
                  onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                  aria-label="Room Code"
                />
                <input
                  type="text"
                  className="ftk-input"
                  placeholder="Your Crew Name"
                  maxLength={20}
                  value={phoneName}
                  onChange={(e) => setPhoneName(e.target.value)}
                  aria-label="Your Crew Name"
                />
              </div>
              <button
                type="button"
                className="ftk-btn is-sailor"
                style={{ marginTop: 'auto', padding: '11px 16px', fontSize: 14 }}
                onClick={handleJoinAsPhone}
              >
                <Smartphone size={16} /> Join as Phone Controller
              </button>
            </div>

            {/* MODE 3: SOLO VS TACTICAL AI */}
            <div className="ftk-mode-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#f4d38c', fontWeight: 800 }}>
                <Users size={19} /> SOLO VS TACTICAL AI CREW
              </div>
              <p style={{ margin: 0, fontSize: 13, color: '#cbd5e1', lineHeight: 1.45 }}>
                Play immediately on one screen against 4–10 faction-aware AI sailors, pirates, and cultists.
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <input
                  type="text"
                  className="ftk-input"
                  value={soloName}
                  maxLength={20}
                  onChange={(e) => setSoloName(e.target.value)}
                  aria-label="Your Name"
                />
                <div
                  className="ftk-crew-size-row"
                  style={{ display: 'flex', gap: 6, alignItems: 'center', justifyContent: 'space-between' }}
                >
                  <span style={{ fontSize: 12, color: '#cbd5e1', fontWeight: 700 }}>
                    Crew Size: {soloPlayerCount}P
                  </span>
                  <div className="ftk-crew-size-btns" style={{ display: 'flex', gap: 4 }}>
                    {[5, 6, 7, 8, 9, 10, 11].map((n) => (
                      <button
                        key={n}
                        type="button"
                        className={`ftk-btn is-sm${soloPlayerCount === n ? ' is-gold' : ''}`}
                        style={{ padding: '4px 7px', minWidth: 28 }}
                        onClick={() => {
                          setSoloPlayerCount(n);
                          setSoloJourney(n <= 6 ? 'quick' : 'long');
                        }}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className={`ftk-btn is-sm${soloJourney === 'quick' ? ' is-gold' : ''}`}
                    style={{ flex: 1 }}
                    onClick={() => setSoloJourney('quick')}
                  >
                    Quick (19 Cards)
                  </button>
                  <button
                    type="button"
                    className={`ftk-btn is-sm${soloJourney === 'long' ? ' is-gold' : ''}`}
                    style={{ flex: 1 }}
                    onClick={() => setSoloJourney('long')}
                  >
                    Long (23 Cards)
                  </button>
                </div>
                <SeedInputRow value={seedInput} onChange={setSeedInput} />
              </div>
              <button
                type="button"
                className="ftk-btn is-gold"
                style={{ marginTop: 'auto', padding: '11px 16px', fontSize: 14 }}
                onClick={handleStartSoloGame}
              >
                <Compass size={16} /> Set Sail Solo ({soloPlayerCount} Players)
              </button>
            </div>
          </div>
        </div>

        {showHelp && (
          <FeedTheKrakenHelpCard
            state={null}
            inspectedNode={inspectedNode}
            onClose={() => {
              setShowHelp(false);
              setInspectedNode(null);
            }}
          />
        )}
      </div>
    );
  }

  // ============================================================================
  // RENDER 3: PHONE CONTROLLER ACTIVE MATCH VIEW
  // ============================================================================
  if (viewMode === 'phone') {
    return (
      <div className="ftk-root ftk-mode-phone">
        <PhoneControllerView
          state={state}
          roomId={lan.roomId}
          connected={lan.connected}
          viewerId={controlledPlayerId}
          seatOwners={lan.seatOwners}
          onClaimSeat={(pid, force) => lan.claimSeat(pid, force)}
          onSwitchToTv={() => {
            setViewMode('screen');
            setViewModeParam('screen');
          }}
          onLeave={handleLeaveOrReset}
          onInspectNode={openInspector}
          onOpenRules={() => setShowHelp(true)}
          handlers={handlers}
        />

        {showHelp && (
          <FeedTheKrakenHelpCard
            state={state}
            inspectedNode={inspectedNode}
            onClose={() => {
              setShowHelp(false);
              setInspectedNode(null);
            }}
          />
        )}
      </div>
    );
  }

  // ============================================================================
  // RENDER 4: MAIN TV PROJECTOR SCREEN OR DESKTOP TABLETOP VIEW
  // ============================================================================
  const isTvMode = viewMode === 'screen';
  const headline = phaseHeadline(state);
  const activeActorIds = new Set(getActiveActors(state));
  const currentNode = getMapNode(state.journey, state.shipNodeId);
  const phoneJoinUrl = lan.roomId
    ? buildJackboxJoinUrl({ gameType: 'feed-the-kraken', roomId: lan.roomId, view: 'phone' })
    : undefined;

  // Check if human player currently needs to act (only show human action emphasis when human is active!)
  const humanActive = Boolean(controlledPlayerId && activeActorIds.has(controlledPlayerId));

  return (
    <div className={`ftk-root ${isTvMode ? 'ftk-mode-tv' : 'ftk-mode-tabletop'}`} data-phase={state.phase}>
      {/* Slim Single-Row Sticky Topbar */}
      <header className="ftk-topbar">
        <div className="ftk-brand">
          <Ship size={18} color="#f4d38c" />
          <span className="ftk-brand-title">FEED THE KRAKEN</span>
          <span className="ftk-pill">Round {state.round}</span>
          <span className="ftk-pill">
            Deck {state.navDeck.length} • Deep Sea {state.navDiscard.length}
          </span>
          {isTvMode && (
            <span className="ftk-pill is-tv">
              <Tv size={12} /> TV BOARD • SPOILER-FREE
            </span>
          )}
        </div>

        <div className="ftk-topbar-right">
          {inLan && lan.roomId && (
            <button
              type="button"
              className="ftk-btn is-sm"
              onClick={() => setShowQrModal(true)}
              title="Show QR code so phones can join or reconnect"
            >
              <QrCodeIcon size={14} /> Phone QR ({lan.roomId})
            </button>
          )}
          {isTvMode && (
            <button
              type="button"
              className="ftk-btn is-sm"
              onClick={toggleFullscreen}
              title="Toggle Fullscreen TV Projector (F)"
            >
              {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
              {isFullscreen ? 'Exit FS' : 'Fullscreen'}
            </button>
          )}
          <button
            type="button"
            className="ftk-btn is-sm ftk-zoom-btn"
            onClick={() => setZoom((z) => Math.max(0.85, Number((z - 0.15).toFixed(2))))}
            aria-label="Zoom out chart"
            title="Zoom out (-)"
          >
            <ZoomOut size={14} />
          </button>
          <button
            type="button"
            className="ftk-btn is-sm ftk-zoom-btn"
            onClick={() => setZoom((z) => Math.min(1.5, Number((z + 0.15).toFixed(2))))}
            aria-label="Zoom in chart"
            title="Zoom in (+)"
          >
            <ZoomIn size={14} />
          </button>
          <button
            type="button"
            className="ftk-btn is-sm"
            onClick={() => setShowChronicle((v) => !v)}
            title="Voyage Chronicle Log (L)"
          >
            <ScrollText size={14} />
            <span>
              <span className="ftk-log-word">Log </span>({state.log.length})
            </span>
          </button>

          <GameMenu
            theme="maritime"
            lan={
              lan.roomId
                ? {
                    roomId: lan.roomId,
                    connected: lan.connected,
                    clientsCount: lan.clientsCount,
                    url: phoneJoinUrl,
                  }
                : null
            }
            seed={state.seed}
            infoItems={[
              {
                id: 'journey',
                icon: <Compass size={14} />,
                label: `${state.journey === 'quick' ? 'Quick' : 'Long'} Journey • ${state.players.length} Crew`,
              },
            ]}
            actions={[
              ...(inLan
                ? [
                    {
                      id: 'switch-view',
                      label: isTvMode ? 'Switch to Phone Controller' : 'Switch to TV Board Screen',
                      icon: isTvMode ? <Smartphone size={15} /> : <Tv size={15} />,
                      onClick: () => {
                        const nextMode: PresentationMode = isTvMode ? 'phone' : 'screen';
                        setViewMode(nextMode);
                        setViewModeParam(nextMode);
                      },
                    },
                  ]
                : []),
              {
                id: 'cutscenes',
                label: `Cutscenes: ${cutscenesOn ? 'ON' : 'OFF'}`,
                icon: <Film size={15} />,
                badge: cutscenesOn ? 'ON' : 'OFF',
                keepOpen: true,
                onClick: () => toggleCutscenes(),
              },
              {
                id: 'help',
                label: 'Rules & Chart Guide',
                icon: <BookOpen size={15} />,
                badge: isTouch ? undefined : 'G',
                onClick: () => setShowHelp(true),
              },
              ...(isTouch
                ? []
                : [
                    {
                      id: 'hotkeys',
                      label: 'Keyboard Hotkeys',
                      icon: <Keyboard size={15} />,
                      badge: '?',
                      onClick: () => setShowHotkeys(true),
                    },
                  ]),
            ]}
            onNewGame={handleLeaveOrReset}
            newGameLabel={inLan ? 'Leave Room' : 'New Voyage'}
            onBackHome={onBackHome}
          />
        </div>
      </header>

      {/* Contextual Prompt / Status Ribbon */}
      <div className="ftk-ribbon">
        <div className="ftk-ribbon-main">
          <span className="ftk-ribbon-tag">{headline.tag}</span>
          <span>
            <strong>{headline.text}</strong>
          </span>
          <span className="ftk-ribbon-where" style={{ fontSize: 12, color: '#94a3b8' }}>
            • Ship at <strong>{currentNode.name}</strong>
          </span>
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {state.phase === 'role_briefing' && (isTvMode || !inLan) && (
            <button
              type="button"
              className="ftk-btn is-sm is-gold"
              onClick={() => applyMove((s) => beginVoyageNow(s))}
            >
              Start Round 1 Now
            </button>
          )}
          {humanActive && !isTvMode && (
            <span className="ftk-status-tag is-ready">Your Turn to Act</span>
          )}
        </div>
      </div>

      {/* Main Stage: Tactile Painted Voyage Chart + Crew Ring + (Side Command Deck in Tabletop) */}
      <main className="ftk-stage">
        <div className={!isTvMode && controlledPlayerId ? 'ftk-desktop-grid' : 'ftk-board-col'}>
          <div className="ftk-board-col">
            <VoyageBoard
              state={state}
              zoom={zoom}
              isTvMode={isTvMode}
              onInspectNode={openInspector}
            />

            {/* Crew Ring (100% Public Info — Safe for TV Screen!) */}
            <section className="ftk-crew-strip" aria-label="Ship crew status">
              {state.players.map((p) => {
                const isCap = p.id === state.captainId;
                const isLt = p.id === state.lieutenantId;
                const isNav = p.id === state.navigatorId;
                const isWaiting = activeActorIds.has(p.id);
                const hasLockedMutiny = state.phase === 'mutiny' && p.id in state.mutinyBids;
                const hasConfirmedBriefing = state.phase === 'role_briefing' && p.briefingConfirmed;
                const av = CREW_AVATARS.find((a) => a.id === p.avatarId) ?? CREW_AVATARS[0];
                const revealEndRole = state.phase === 'game_over';

                return (
                  <div
                    key={p.id}
                    className={`ftk-seat-card${isCap ? ' is-captain' : ''}${
                      isWaiting ? ' is-active-actor' : ''
                    }${p.overboard ? ' is-overboard' : ''}`}
                  >
                    <div className="ftk-seat-head">
                      <span className="ftk-seat-name" title={p.name}>
                        {av.emoji} {p.name}
                      </span>
                      <span className="ftk-pill" style={{ padding: '1px 6px', fontSize: 10.5 }}>
                        <img src={FTK_ASSETS.pieces.gun} alt="Guns" className="ftk-piece-ico is-sm" />
                        {p.guns}
                      </span>
                    </div>

                    <div className="ftk-seat-badges">
                      {isCap && (
                        <span className="ftk-status-tag role-cap">
                          <img src={FTK_ASSETS.pieces.captain} alt="" className="ftk-piece-ico is-sm" /> Captain
                        </span>
                      )}
                      {isLt && (
                        <span className="ftk-status-tag role-lt">
                          <img src={FTK_ASSETS.pieces.lieutenant} alt="" className="ftk-piece-ico is-sm" /> Lt
                        </span>
                      )}
                      {isNav && (
                        <span className="ftk-status-tag role-nav">
                          <img src={FTK_ASSETS.pieces.navigator} alt="" className="ftk-piece-ico is-sm" /> Nav
                        </span>
                      )}
                      {p.offDuty && (
                        <span className="ftk-status-tag is-offduty">
                          <img src={FTK_ASSETS.pieces.offDuty} alt="" className="ftk-piece-ico is-sm" /> Off-Duty
                        </span>
                      )}
                      {p.silenced && <span className="ftk-status-tag is-silenced">Silenced</span>}
                      {p.overboard && <span className="ftk-status-tag is-silenced">Overboard</span>}
                      {p.floggedNotFaction && (
                        <span className="ftk-status-tag is-flogged">
                          Not {FACTION_META[p.floggedNotFaction].name}
                        </span>
                      )}
                      {(hasLockedMutiny || hasConfirmedBriefing) && (
                        <span className="ftk-status-tag is-ready">
                          <Check size={10} /> Locked
                        </span>
                      )}
                      {isTvMode && isWaiting && !p.isAi && (
                        <span className="ftk-status-tag role-nav">
                          <Smartphone size={10} /> Phone…
                        </span>
                      )}
                      {revealEndRole && (
                        <span
                          className="ftk-status-tag"
                          style={{
                            background: FACTION_META[p.faction].bg,
                            color: FACTION_META[p.faction].color,
                            border: `1px solid ${FACTION_META[p.faction].color}`,
                          }}
                        >
                          {p.role.replace('_', ' ')}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </section>
          </div>

          {/* Desktop Tabletop Private Action Dock (Hidden in TV Projector Mode so ZERO secrets ever leak!) */}
          {!isTvMode && controlledPlayerId && (
            <PlayerActionDeck
              state={state}
              viewerId={controlledPlayerId}
              handlers={handlers}
              defaultRoleHidden={false}
            />
          )}
        </div>

        {/* TV Projector Game-Over Rematch Banner */}
        {isTvMode && state.phase === 'game_over' && (
          <div
            className="ftk-panel"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 14,
              flexWrap: 'wrap',
              borderColor: state.winnerFaction ? FACTION_META[state.winnerFaction].color : '#f4d38c',
            }}
          >
            <div>
              <strong style={{ fontSize: 18, color: '#fde68a' }}>
                {state.winnerFaction ? `${FACTION_META[state.winnerFaction].plural} Triumph!` : 'Voyage Over'}
              </strong>
              <div style={{ fontSize: 13, color: '#cbd5e1', marginTop: 2 }}>{state.winReason}</div>
            </div>
            <button type="button" className="ftk-btn is-gold" onClick={handleLeaveOrReset}>
              Return to Setup for New Voyage
            </button>
          </div>
        )}
      </main>

      {/* Non-Blocking Bottom-Right AI Turn Toast (suppressed behind open Chronicle drawer) */}
      {aiToast && !showChronicle && (
        <div className="ftk-ai-toast" role="status" aria-live="polite">
          <Bot size={13} color="#f4d38c" style={{ verticalAlign: 'middle', marginRight: 6 }} />
          {aiToast}
        </div>
      )}

      {/* Dramatic Jackbox / Tabletop Cutscene Reveal Modal with Peek Board (P) */}
      {activeCutscene && (
        <CombatCutsceneModal
          stay={activeCutscene.kind === 'victory'}
          kicker={activeCutscene.kicker}
          title={activeCutscene.title}
          subtitle={activeCutscene.subtitle}
          accentColor={activeCutscene.accentColor}
          peekBoard={peekBoard}
          onTogglePeek={() => setPeekBoard((v) => !v)}
          onDisableCutscenes={() => setCutscenesOn(false)}
          onClose={closeCutscene}
          continueLabel={activeCutscene.kind === 'victory' ? 'Inspect Final Board' : 'Continue Voyage'}
          leftSide={
            activeCutscene.actorName
              ? {
                  roleLabel: 'ACTION',
                  name: activeCutscene.actorName,
                  imageUrl: activeCutscene.actorArt,
                  imageFit: 'contain',
                  accentColor: activeCutscene.accentColor,
                }
              : undefined
          }
          rightSide={
            activeCutscene.targetName
              ? {
                  roleLabel: 'OUTCOME',
                  name: activeCutscene.targetName,
                  imageUrl: activeCutscene.targetArt,
                  imageFit: 'contain',
                  accentColor: activeCutscene.accentColor,
                }
              : undefined
          }
          centerBadge={
            activeCutscene.mutinyTotal !== undefined && activeCutscene.mutinyThreshold !== undefined
              ? {
                  primary: `${activeCutscene.mutinyTotal} / ${activeCutscene.mutinyThreshold}`,
                  secondary: 'GUNS',
                  tone: activeCutscene.mutinyTotal >= activeCutscene.mutinyThreshold ? 'danger' : 'info',
                }
              : undefined
          }
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
            {activeCutscene.detailLines.map((line, i) => (
              <div
                key={i}
                style={{
                  padding: '6px 10px',
                  borderRadius: 8,
                  background: 'rgba(15, 23, 36, 0.8)',
                  color: '#e2e8f0',
                }}
              >
                {line}
              </div>
            ))}
          </div>
        </CombatCutsceneModal>
      )}

      {/* Rules & Space Inspector Modal (G) */}
      {showHelp && (
        <FeedTheKrakenHelpCard
          state={state}
          inspectedNode={inspectedNode}
          onClose={() => {
            setShowHelp(false);
            setInspectedNode(null);
          }}
        />
      )}

      {/* Keyboard Hotkeys Cheat Sheet (?) */}
      {showHotkeys && (
        <HotkeysGuideModal
          title="Feed the Kraken — Keyboard Controls"
          subtitle="Navigate the sea chart, cutscenes, and logbook from the keyboard."
          accentColor="#f4d38c"
          shortcuts={HOTKEYS}
          onClose={() => setShowHotkeys(false)}
        />
      )}

      {/* Re-Scan Phone QR Modal (for mid-game reconnects!) */}
      {showQrModal && lan.roomId && (
        <div
          className="ftk-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Phone Controller QR Code"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowQrModal(false);
          }}
        >
          <div className="ftk-modal" style={{ maxWidth: 640 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <strong style={{ color: '#f4d38c', fontSize: 16 }}>Phone Controller QR &amp; Reconnect Link</strong>
              <button
                type="button"
                className="ftk-btn is-sm"
                onClick={() => setShowQrModal(false)}
                aria-label="Close QR dialog"
              >
                <X size={15} /> Close
              </button>
            </div>
            <JackboxJoinCard
              gameType="feed-the-kraken"
              roomId={lan.roomId}
              view="phone"
              qrSize={200}
              title="Scan to Open Your Phone Controller"
              subtitle="If a player’s phone closed or refreshed, scanning this QR lets them reclaim their seat immediately."
            />
          </div>
        </div>
      )}

      {/* Voyage Chronicle Slide-Over Drawer (L) */}
      {showChronicle && (
        <div
          className="ftk-drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Voyage Chronicle Log"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowChronicle(false);
          }}
        >
          <div className="ftk-drawer">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ color: '#f4d38c', fontSize: 15 }}>
                <ScrollText size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                VOYAGE CHRONICLE
              </strong>
              <button
                type="button"
                className="ftk-btn is-sm"
                onClick={() => setShowChronicle(false)}
                aria-label="Close chronicle log"
              >
                <X size={14} /> Close
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {state.log.map((entry) => (
                <div key={entry.id} className={`ftk-log-item tone-${entry.tone}`}>
                  <span style={{ fontSize: 10.5, color: '#94a3b8', fontWeight: 800, marginRight: 6 }}>
                    R{entry.round}
                  </span>
                  {entry.text}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
