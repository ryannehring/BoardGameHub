import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  BookOpen,
  Bot,
  Check,
  Dices,
  ExternalLink,
  Film,
  Flag,
  Keyboard,
  Maximize2,
  Minimize2,
  Plus,
  QrCode as QrCodeIcon,
  ScrollText,
  Smartphone,
  Sparkles,
  Trophy,
  Tv,
  UserMinus,
  Users,
  Wifi,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  CombatCutsceneModal,
  HotkeysGuideModal,
  type HotkeySpec,
} from '../../hub/CombatCutsceneShell';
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
import { SetupStageToast, useSetupChoreography, type SetupWave } from '../../hub/useSetupChoreography';
import type { GameAppProps } from '../../hub/types';
import { useLanRoom } from '../../hub/useLanRoom';
import { fetchRoomState } from '../../hub/lanSync';
import { isTypingInInput, useCutscenesPreference } from '../../hub/useTabletopPreferences';
import { useIsPhone, useIsTouch, useMediaQuery } from '../../hub/useViewport';
import { ActionPromptPanel } from './ActionPromptPanel';
import { runSingleAiStep } from './ai';
import {
  getGoldTokenAsset,
  getSilverTokenAsset,
  getTwistCardUrl,
  MA_ASSETS,
} from './assets';
import { BoardlessLobby } from './BoardlessLobby';
import {
  DEFAULT_AI_NAMES,
  EDITION_META,
  getRacerDef,
  getTrackDef,
  MAX_PLAYERS,
  MIN_PLAYERS,
  PLAYER_COLORS,
} from './data';
import {
  applyAction,
  createMagicalAthleteGame,
  getActiveActors,
  getPlayer,
  getStandings,
  isSittingOutFinale,
} from './engine';
import { aiRunnerDelay, buildLobbySeats } from './lobbySeats';
import { MagicalAthleteHelpCard } from './MagicalAthleteHelpCard';
import { PhoneMoveCam } from './PhoneMoveCam';
import { type PhoneTab, PhoneControllerView } from './PhoneControllerView';
import { RacerArt } from './RacerArt';
import { RacerCard } from './RacerCard';
import { ROLL_HOLD_MS, useRacerHops } from './racerHops';
import { RollSpotlight, useRollFxPreference, useRollSpotlight } from './RollSpotlight';
import { SeatClaimPanel } from './SeatClaimPanel';
import { StadiumTrackBoard } from './StadiumTrackBoard';
import type {
  ActiveRacer,
  EditionMode,
  MagicalAthleteAction,
  MagicalAthleteState,
  PresentationMode,
  RacerId,
  TrackSpace,
} from './types';
import './MagicalAthlete.css';

const HOTKEYS: HotkeySpec[] = [
  { keys: ['1–9'], label: 'Draft or pick card option by position' },
  { keys: ['Enter', 'Space'], label: 'Roll main move / confirm ready action' },
  { keys: ['P'], label: 'Peek Board during active cutscene' },
  { keys: ['G'], label: 'Open Rules & 72-Racer Almanac' },
  { keys: ['L'], label: 'Toggle Race Chronicle log drawer' },
  { keys: ['H'], label: 'Tuck / expand player action dock' },
  { keys: ['Q'], label: 'Show / hide the room QR code' },
  { keys: ['F'], label: 'Toggle Fullscreen iPad / TV mode' },
  { keys: ['+', '-', '0'], label: 'Zoom Stadium Board in, out, or reset' },
  { keys: ['?'], label: 'Show / close Keyboard Shortcuts guide' },
  { keys: ['Esc'], label: 'Close open modal, drawer, or un-peek cutscene' },
];

// Race-start setup toast. Keep this a module constant: the setup hook used to restart on every new
// array, so an inline literal looped forever and froze the AI until Skip was pressed.
const MA_SETUP_WAVES: readonly SetupWave[] = [
  { id: 'track', label: 'Preparing Stadium Track & Tokens…', delayMs: 0 },
  { id: 'racers', label: 'Lining Up Racers at the Starting Gate…', delayMs: 360 },
  { id: 'go', label: 'On Your Marks — RACE!', delayMs: 740 },
];

/** Phones get the controller layout; anything wider gets the whole table. */
const isPhoneWidth = () => typeof window !== 'undefined' && window.innerWidth <= 768;

export const MagicalAthleteApp: React.FC<GameAppProps> = ({ initialRoomCode, onBackHome }) => {
  const [viewMode, setViewMode] = useState<PresentationMode>(() => {
    const uv = getViewModeFromUrl();
    if (uv === 'screen') return 'screen';
    if (uv === 'phone') return 'phone';
    if (initialRoomCode && isPhoneWidth()) return 'phone';
    return 'tabletop';
  });

  const [localState, setLocalState] = useState<MagicalAthleteState | null>(null);
  const [soloPlayerCount, setSoloPlayerCount] = useState<number>(4);
  const [soloEdition, setSoloEdition] = useState<EditionMode>('combined');
  const [soloName, setSoloName] = useState<string>('You');
  const [humanFirst, setHumanFirst] = useState<boolean>(true);
  const [seedInput, setSeedInput] = useState<string>('');

  // Phone join inputs
  const [joinCodeInput, setJoinCodeInput] = useState<string>(initialRoomCode ?? '');
  const [phoneName, setPhoneName] = useState<string>('');
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [phoneColorId, setPhoneColorId] = useState<string>(PLAYER_COLORS[0].id);

  // Shared TV / iPad lobby settings
  const [tvEdition, setTvEdition] = useState<EditionMode>('combined');
  const [tvAiBots, setTvAiBots] = useState<number>(2);

  // Overlays & UI preferences
  const { cutscenesEnabled, toggleCutscenes, setCutscenesEnabled } = useCutscenesPreference('magical-athlete');
  const [dismissedCutsceneId, setDismissedCutsceneId] = useState<number>(0);
  const [peekBoard, setPeekBoard] = useState<boolean>(false);
  const [showHelp, setShowHelp] = useState<boolean>(false);
  const [inspectedRacerId, setInspectedRacerId] = useState<RacerId | null>(null);
  const [inspectedSpace, setInspectedSpace] = useState<{
    space: TrackSpace;
    racers: ActiveRacer[];
    trackId: MagicalAthleteState['trackId'];
  } | null>(null);
  const [showHotkeys, setShowHotkeys] = useState<boolean>(false);
  const [showChronicle, setShowChronicle] = useState<boolean>(false);
  const [showQrModal, setShowQrModal] = useState<boolean>(false);
  const [handTucked, setHandTucked] = useState<boolean>(false);
  const [zoom, setZoom] = useState<number>(1);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [aiToast, setAiToast] = useState<string | null>(null);
  const aiToastTimerRef = useRef<number | null>(null);
  const isTouch = useIsTouch();

  const lan = useLanRoom<MagicalAthleteState>({
    gameType: 'magical-athlete',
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
  // Everyone plays from their own phone or computer, the host included. No TV or iPad.
  const boardless = Boolean(inLan && lan.lobby && !lan.lobby.hostAsDisplay);
  const aiDelay = inLan
    ? aiRunnerDelay({
        clientId: lan.clientId,
        hostClientId: lan.lobby?.hostClientId ?? '',
        hostAsDisplay: Boolean(lan.lobby?.hostAsDisplay),
        seatOwners: lan.seatOwners,
      })
    : 0;

  const setupChoreo = useSetupChoreography({
    matchKey: state ? `${state.seed}-${state.raceNumber}-${state.phase === 'racing' ? 'go' : 'wait'}` : null,
    enabled: Boolean(state && state.phase === 'racing' && viewMode !== 'phone'),
    waves: MA_SETUP_WAVES,
  });

  // Roll pop-ups & hops: every roll pops up big, then the racer hops space by space. A device's
  // reduced-motion setting (battery savers set it too) only calms the pop-up and the phone camera:
  // without the tumble and hops, players can't follow the race. The menu setting turns them off.
  const { rollFx, toggleRollFx } = useRollFxPreference();
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const isPhone = useIsPhone();
  const [phoneTab, setPhoneTab] = useState<PhoneTab>('play');
  const hops = useRacerHops(state, rollFx, ROLL_HOLD_MS);
  // Phones show the move in a close-up under the roll, except on the Track tab (board already there).
  const phoneCam = viewMode === 'phone' && phoneTab !== 'track' ? hops.frame : null;
  const rollSpot = useRollSpotlight(state, rollFx, phoneCam !== null);
  // The die is landing, pausing on its result, or racers are still hopping: nothing moves on yet.
  const settling = rollSpot.holding || hops.busy;
  // The log names the roll and the move, so new entries wait until both have been seen. The short
  // delay lets a fresh roll switch `settling` on first.
  const fullLog = state?.log;
  const [seenLog, setSeenLog] = useState(fullLog);
  useEffect(() => {
    if (settling) return;
    const timer = window.setTimeout(() => setSeenLog(fullLog), 60);
    return () => window.clearTimeout(timer);
  }, [fullLog, settling]);
  const spotSize = isPhone ? 'phone' : viewMode === 'screen' ? 'tv' : 'desk';
  const boardScrollRef = useRef<HTMLDivElement>(null);

  const controlledPlayerId = useMemo<string | null>(() => {
    if (!state) return null;
    if (viewMode === 'screen') return null;
    if (inLan) return lan.controlledPlayerId;
    return state.players.find((p) => !p.isAi)?.id ?? state.players[0]?.id ?? null;
  }, [state, viewMode, inLan, lan.controlledPlayerId]);

  const showAiToast = useCallback((msg: string) => {
    setAiToast(msg);
    if (aiToastTimerRef.current) window.clearTimeout(aiToastTimerRef.current);
    aiToastTimerRef.current = window.setTimeout(() => setAiToast(null), 2400);
  }, []);

  useEffect(() => {
    return () => {
      if (aiToastTimerRef.current) window.clearTimeout(aiToastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  const activeCutscene = useMemo(() => {
    if (!state?.lastCutscene) return null;
    if (viewMode === 'phone') return null;
    if (showQrModal) return null;
    if (settling) return null;
    if (state.lastCutscene.id <= dismissedCutsceneId) return null;
    if (!cutscenesEnabled && state.lastCutscene.kind !== 'victory') return null;
    return state.lastCutscene;
  }, [state?.lastCutscene, viewMode, showQrModal, settling, dismissedCutsceneId, cutscenesEnabled]);

  const closeCutscene = useCallback(() => {
    if (state?.lastCutscene) setDismissedCutsceneId(state.lastCutscene.id);
    setPeekBoard(false);
  }, [state?.lastCutscene]);

  // Unified mutation helper with optimistic concurrent replay for secret race_select!
  const dispatchAction = useCallback(
    (action: MagicalAthleteAction) => {
      const canReplay =
        action.type === 'TOGGLE_SELECT_RACER' || action.type === 'LOCK_RACE_SELECTION'
          ? (before: MagicalAthleteState, cur: MagicalAthleteState) =>
              cur.phase === 'race_select' && cur.raceNumber === before.raceNumber
          : undefined;

      if (inLan) {
        lan.mutateShared((cur) => applyAction(cur, action), canReplay);
      } else {
        setLocalState((prev) => (prev ? applyAction(prev, action) : prev));
      }
    },
    [inLan, lan]
  );

  // `lan` is a new object on every render. Read it through a ref so the AI timer below only
  // restarts when the game state changes, not on every unrelated re-render.
  const lanRef = useRef(lan);
  lanRef.current = lan;

  // While this device stands in for a quiet host: the last bot turn it saw, the last one it ran,
  // and whether it is currently the one moving the bots.
  const aiBackupRef = useRef<{
    due: MagicalAthleteState | null;
    ran: MagicalAthleteState | null;
    leading: boolean;
  }>({ due: null, ran: null, leading: false });

  // AI Turn Runner: solo, or the LAN host. Without a shared board the other players' devices stand
  // by in case the host's phone locks. Paused while a cutscene is active.
  useEffect(() => {
    if (!state || state.phase === 'game_over' || state.phase === 'race_summary') return;
    if (activeCutscene) return;
    if (aiDelay === null) return;
    // Let everyone see the die land and the racer hop before the next AI move.
    if (settling) return;

    const actors = getActiveActors(state);
    const hasAi = actors.some((id) => getPlayer(state, id)?.isAi);
    if (!hasAi) return;

    const backup = aiBackupRef.current;
    if (backup.due !== state) {
      // Someone else moved the last bot, so the host is back: stand by again.
      if (backup.due && backup.ran !== backup.due) backup.leading = false;
      backup.due = state;
    }
    // Once standing in, keep a normal pace, but stay slower than a returning host.
    const standby = aiDelay === 0 ? 0 : backup.leading ? 900 : aiDelay;

    // With roll pop-ups on, the animations already give each move its moment, so the gaps shrink.
    const paced = rollFx && state.phase === 'racing';
    const delay =
      state.phase === 'draft'
        ? 420
        : state.phase === 'race_select'
        ? 480
        : paced && state.promptQueue[0]?.kind === 'post_roll'
        ? 200
        : paced
        ? 480
        : 620;
    const timer = window.setTimeout(() => {
      try {
        const res = runSingleAiStep(state);
        if (!res) return;
        showAiToast(res.summary);
        if (aiDelay > 0) {
          backup.ran = state;
          backup.leading = true;
          // Never replay on a newer board: if the host moved the bot first, drop this move.
          lanRef.current.mutateShared((cur) => runSingleAiStep(cur)?.nextState ?? cur);
        } else if (inLan) {
          lanRef.current.mutateShared(
            (cur) => {
              const step = runSingleAiStep(cur);
              return step ? step.nextState : cur;
            },
            (before, cur) => cur.phase === before.phase && cur.raceNumber === before.raceNumber
          );
        } else {
          setLocalState(res.nextState);
        }
      } catch (err) {
        // Engine invariants are covered by Vitest self-play; report anything new instead of hiding it.
        console.error('Magical Athlete AI step failed', err);
      }
    }, delay + standby);

    return () => window.clearTimeout(timer);
  }, [state, activeCutscene, inLan, aiDelay, showAiToast, settling, rollFx]);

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
          setInspectedRacerId(null);
          setInspectedSpace(null);
        } else if (showQrModal) {
          e.preventDefault();
          setShowQrModal(false);
        } else if (showChronicle) {
          e.preventDefault();
          setShowChronicle(false);
        }
        return;
      }
      if (activeCutscene) return;

      if (k === 'g') {
        e.preventDefault();
        setShowHelp((v) => !v);
      } else if (k === 'l') {
        e.preventDefault();
        setShowChronicle((v) => !v);
      } else if (k === 'h') {
        e.preventDefault();
        setHandTucked((v) => !v);
      } else if (k === 'q' && inLan) {
        e.preventDefault();
        setShowQrModal((v) => !v);
      } else if (k === 'f' && viewMode === 'screen') {
        e.preventDefault();
        toggleFullscreen();
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        setZoom((z) => Math.min(1.5, Number((z + 0.15).toFixed(2))));
      } else if (e.key === '-') {
        e.preventDefault();
        setZoom((z) => Math.max(0.8, Number((z - 0.15).toFixed(2))));
      } else if (e.key === '0') {
        e.preventDefault();
        setZoom(1);
      } else if (e.key === 'Enter' && controlledPlayerId) {
        if (settling) return;
        const top = state.promptQueue[0];
        if (top && top.actorPlayerId === controlledPlayerId) {
          if (top.kind === 'pre_roll') {
            e.preventDefault();
            if (top.rollBlocked === 'cheatah') dispatchAction({ type: 'START_CHEATAH', playerId: controlledPlayerId });
            else if (!top.rollBlocked) dispatchAction({ type: 'ROLL_MAIN_MOVE', playerId: controlledPlayerId });
          } else if (top.kind === 'post_roll' && !top.mrDiceChoices) {
            e.preventDefault();
            dispatchAction({ type: 'CONFIRM_MAIN_MOVE', playerId: controlledPlayerId });
          }
        } else if (state.phase === 'race_summary') {
          e.preventDefault();
          dispatchAction({ type: 'START_NEXT_RACE' });
        }
      } else if (/^[1-9]$/.test(e.key) && controlledPlayerId) {
        const idx = Number(e.key) - 1;
        if (state.phase === 'draft' && state.draftOrder[state.draftCursor] === controlledPlayerId) {
          const rid = state.draftPool[idx];
          if (rid) {
            e.preventDefault();
            dispatchAction({ type: 'DRAFT_PICK', playerId: controlledPlayerId, racerId: rid });
          }
        } else if (state.phase === 'race_select') {
          const me = getPlayer(state, controlledPlayerId);
          const rid = me?.handRacerIds[idx];
          if (me && !me.selectionLocked && rid) {
            e.preventDefault();
            dispatchAction({ type: 'TOGGLE_SELECT_RACER', playerId: controlledPlayerId, racerId: rid });
          }
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    state,
    viewMode,
    inLan,
    activeCutscene,
    settling,
    showHotkeys,
    showHelp,
    showQrModal,
    showChronicle,
    controlledPlayerId,
    dispatchAction,
    toggleFullscreen,
  ]);

  // ---- LOBBY & LAUNCH HANDLERS ----
  const handleLaunchSharedBoard = async () => {
    const code = generateShortRoomCode();
    setViewMode('screen');
    setViewModeParam('screen');
    await lan.createLobby(
      code,
      'Shared Stadium Board',
      { edition: tvEdition, aiBots: tvAiBots },
      { hostAsDisplay: true }
    );
  };

  const handleHostBoardless = async () => {
    const view = isPhoneWidth() ? 'phone' : null;
    setViewMode(view ?? 'tabletop');
    setViewModeParam(view);
    await lan.createLobby(
      generateShortRoomCode(),
      phoneName.trim() || 'Host',
      { edition: tvEdition, aiBots: 0 }
    );
  };

  const handleJoinRoom = async () => {
    const code = joinCodeInput.trim().toUpperCase();
    if (!code) {
      lan.setError('Enter the 4-letter Room Code from the host.');
      return;
    }
    // With a shared board every player holds a controller. Without one, a computer gets the full table.
    const room = await fetchRoomState(code);
    const view = isPhoneWidth() || !room || room.lobby?.hostAsDisplay ? 'phone' : null;
    setViewMode(view ?? 'tabletop');
    setViewModeParam(view);
    await lan.joinRoom(code, phoneName.trim() || 'Sprinter');
  };

  const handleStartSolo = () => {
    const seed = resolveGameSeed(seedInput);
    const human = {
      id: 'p_1',
      name: soloName.trim() || 'You',
      isAi: false,
      colorId: PLAYER_COLORS[0].id,
    };
    const aiList = Array.from({ length: soloPlayerCount - 1 }, (_, i) => ({
      id: `p_${i + 2}`,
      name: DEFAULT_AI_NAMES[i % DEFAULT_AI_NAMES.length],
      isAi: true,
      colorId: PLAYER_COLORS[(i + 1) % PLAYER_COLORS.length].id,
    }));
    const ordered = humanFirst ? [human, ...aiList] : [...aiList, human];
    const fresh = createMagicalAthleteGame({
      players: ordered,
      edition: soloEdition,
      seed,
    });
    setViewMode('tabletop');
    setViewModeParam(null);
    setDismissedCutsceneId(0);
    setLocalState(fresh);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const handleStartRoom = async (edition: EditionMode, bots: number) => {
    if (!lan.lobby) return;
    const seats = buildLobbySeats(lan.lobby.members, bots);
    if (seats.length < MIN_PLAYERS) {
      lan.setError(`Magical Athlete needs at least ${MIN_PLAYERS} racers (${seats.length} right now). Add a bot or invite a friend!`);
      return;
    }
    const seatOwners: Record<string, string> = {};
    for (const seat of seats) {
      if (seat.clientId) seatOwners[seat.id] = seat.clientId;
    }
    const initial = createMagicalAthleteGame({
      players: seats.map(({ id, name, isAi, colorId }) => ({ id, name, isAi, colorId })),
      edition,
      seed: resolveGameSeed(seedInput),
    });
    setDismissedCutsceneId(0);
    await lan.startGame(initial, seatOwners);
  };

  const handleLeaveOrReset = async () => {
    if (inLan) await lan.leaveRoom();
    setLocalState(null);
    setViewMode('tabletop');
    setViewModeParam(null);
    setDismissedCutsceneId(0);
    setPeekBoard(false);
    setNameDraft(null);
    setShowQrModal(false);
    setShowChronicle(false);
  };

  const inspectRacer = (rid: RacerId) => {
    setInspectedSpace(null);
    setInspectedRacerId(rid);
    setShowHelp(true);
  };

  const inspectSpace = (space: TrackSpace, racers: ActiveRacer[]) => {
    if (!state) return;
    setInspectedRacerId(null);
    setInspectedSpace({ space, racers, trackId: state.trackId });
    setShowHelp(true);
  };

  // ========================================================================
  // RENDER 1: JACKBOX SHARED BOARD / PHONE LOBBY
  // ========================================================================
  if (inLan && lan.phase === 'lobby' && lan.lobby && !state) {
    const members = lan.lobby.members;
    const meInLobby = members.find((m) => m.clientId === lan.clientId);

    if (boardless) {
      const settings = lan.lobby.settings ?? {};
      const edition: EditionMode =
        settings.edition === 'original' || settings.edition === 'second_wind' ? settings.edition : 'combined';
      const bots = typeof settings.aiBots === 'number' ? settings.aiBots : 0;
      return (
        <BoardlessLobby
          roomId={lan.roomId!}
          lobby={lan.lobby}
          clientId={lan.clientId}
          connected={lan.connected}
          error={lan.error}
          edition={edition}
          bots={bots}
          name={nameDraft ?? meInLobby?.name ?? ''}
          onName={(name) => {
            setNameDraft(name);
            void lan.updateMember({ name });
          }}
          onColor={(colorId) => void lan.updateMember({ meta: { colorId } })}
          onReady={(ready) => void lan.updateMember({ ready })}
          onSettings={(next) => void lan.updateSettings(next)}
          onKick={(id) => void lan.kickMember(id)}
          onStart={() => void handleStartRoom(edition, bots)}
          onLeave={handleLeaveOrReset}
        />
      );
    }

    const showTvLobby = viewMode === 'screen' || isDisplayHost;

    if (showTvLobby) {
      const total = members.length + tvAiBots;
      const phoneUrl = buildJackboxJoinUrl({
        gameType: 'magical-athlete',
        roomId: lan.roomId!,
        view: 'phone',
      });

      return (
        <div className="ma-root">
          <header className="ma-topbar">
            <div className="ma-brand">
              <Flag size={18} color="#fde047" />
              <span className="ma-brand-title">MAGICAL ATHLETE</span>
              <span className="ma-pill is-gold">
                <Tv size={12} /> SHARED BOARD LOBBY
              </span>
              <span className="ma-pill">ROOM {lan.roomId}</span>
            </div>
            <div className="ma-topbar-right">
              <button type="button" className="ma-btn is-sm" onClick={toggleFullscreen}>
                {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                {isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
              </button>
              <a href={phoneUrl} target="_blank" rel="noreferrer" className="ma-btn is-sm">
                <Smartphone size={14} /> Test Phone Tab <ExternalLink size={12} />
              </a>
              <GameMenu
                theme="arcade"
                lan={{ roomId: lan.roomId, connected: lan.connected, clientsCount: lan.clientsCount, url: phoneUrl }}
                onNewGame={handleLeaveOrReset}
                newGameLabel="Close Room"
                onBackHome={onBackHome}
              />
            </div>
          </header>

          <div className="ma-setup-wrap">
            {lan.error && (
              <div className="ma-panel" style={{ borderColor: '#ef4444', color: '#fecaca' }} role="alert">
                {lan.error}
              </div>
            )}

            <div className="ma-tv-lobby-grid">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <JackboxJoinCard
                  gameType="magical-athlete"
                  roomId={lan.roomId!}
                  view="phone"
                  qrSize={210}
                  title="Scan With Your Phone to Join the Race!"
                  subtitle="Keep this screen flat on the iPad or TV — every player drafts, secretly picks racers, and rolls from their phone."
                />

                <div className="ma-panel" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <strong style={{ color: '#fde047', fontSize: 13 }}>EDITION &amp; TRACKS</strong>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {(['combined', 'original', 'second_wind'] as EditionMode[]).map((ed) => (
                      <button
                        key={ed}
                        type="button"
                        className={`ma-btn is-sm${tvEdition === ed ? ' is-gold' : ''}`}
                        onClick={() => setTvEdition(ed)}
                      >
                        {ed === 'combined' ? 'All-Stars (72)' : ed === 'original' ? 'Original (36)' : 'Second Wind (36)'}
                      </button>
                    ))}
                  </div>
                  <div style={{ fontSize: 12, color: '#cbd5e1' }}>{EDITION_META[tvEdition].description}</div>

                  <div className="ma-bot-row">
                    <div>
                      <strong style={{ fontSize: 13 }}>
                        <Bot size={14} style={{ verticalAlign: 'middle', marginRight: 5 }} />
                        AI Opponents: {tvAiBots}
                      </strong>
                      <div style={{ fontSize: 11.5, color: '#94a3b8' }}>Fill open lanes up to 6 total racers.</div>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className="ma-btn is-sm"
                        disabled={tvAiBots <= 0}
                        onClick={() => setTvAiBots((n) => Math.max(0, n - 1))}
                      >
                        −
                      </button>
                      <button
                        type="button"
                        className="ma-btn is-sm"
                        disabled={members.length + tvAiBots >= MAX_PLAYERS}
                        onClick={() => setTvAiBots((n) => Math.min(MAX_PLAYERS - members.length, n + 1))}
                      >
                        <Plus size={13} /> Bot
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="ma-panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 800, color: '#38bdf8', letterSpacing: '0.07em' }}>
                      STARTING GRID
                    </div>
                    <h2 style={{ margin: '2px 0 0', fontSize: 20 }}>
                      {members.length} Phone{members.length === 1 ? '' : 's'}
                      {tvAiBots > 0 ? ` + ${tvAiBots} AI` : ''} ({total}/{MAX_PLAYERS})
                    </h2>
                  </div>
                  <span className="ma-pill">
                    <Wifi size={12} color={lan.connected ? '#4ade80' : '#f87171'} /> {lan.clientsCount} online
                  </span>
                </div>

                <div className="ma-seat-grid">
                  {members.map((m, idx) => {
                    const col =
                      PLAYER_COLORS.find((c) => c.id === m.meta?.colorId) ??
                      PLAYER_COLORS[idx % PLAYER_COLORS.length];
                    return (
                      <div key={m.clientId} className="ma-lobby-seat" style={{ borderColor: col.hex }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <strong>{col.emblem} {m.name}</strong>
                          <button
                            type="button"
                            className="ma-btn is-sm"
                            style={{ padding: '2px 5px' }}
                            aria-label={`Remove ${m.name}`}
                            onClick={() => lan.kickMember(m.clientId)}
                          >
                            <UserMinus size={12} />
                          </button>
                        </div>
                        <span style={{ fontSize: 11, color: m.ready ? '#86efac' : '#94a3b8' }}>
                          {m.ready ? 'Ready!' : 'Joined on Phone'}
                        </span>
                      </div>
                    );
                  })}
                  {Array.from({ length: tvAiBots }, (_, b) => (
                    <div key={`bot-${b}`} className="ma-lobby-seat" style={{ opacity: 0.85 }}>
                      <strong>🤖 {DEFAULT_AI_NAMES[b % DEFAULT_AI_NAMES.length]}</strong>
                      <span style={{ fontSize: 11, color: '#94a3b8' }}>AI Bot</span>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  className="ma-btn is-gold"
                  style={{ padding: '12px 18px', fontSize: 15, marginTop: 'auto' }}
                  disabled={total < MIN_PLAYERS}
                  onClick={() => handleStartRoom(tvEdition, tvAiBots)}
                >
                  <Flag size={16} /> Start Tournament ({total} Players)
                </button>
              </div>
            </div>
          </div>
        </div>
      );
    }

    // Phone Lobby Waiting Room
    const myColor =
      (typeof meInLobby?.meta?.colorId === 'string' ? meInLobby.meta.colorId : phoneColorId) ||
      PLAYER_COLORS[0].id;
    return (
      <div className="ma-root">
        <div className="ma-phone-shell">
          <div className="ma-phone-head">
            <div>
              <span className="ma-pill is-phone">
                <Smartphone size={11} /> PHONE CONTROLLER
              </span>
              <h2 style={{ margin: '4px 0 0', fontSize: 18, color: '#fde047' }}>Room {lan.roomId}</h2>
            </div>
            <button type="button" className="ma-btn is-sm" onClick={handleLeaveOrReset}>
              Leave
            </button>
          </div>

          <div className="ma-panel" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <strong style={{ color: '#fde047', fontSize: 13 }}>Your Name</strong>
            <input
              type="text"
              className="ma-input"
              maxLength={20}
              value={meInLobby?.name ?? phoneName}
              placeholder="Enter your name…"
              onChange={(e) => {
                setPhoneName(e.target.value);
                void lan.updateMember({ name: e.target.value });
              }}
            />
            <strong style={{ color: '#fde047', fontSize: 13 }}>Team Color</strong>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
              {PLAYER_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`ma-btn is-sm${myColor === c.id ? ' is-gold' : ''}`}
                  style={{ borderColor: c.hex }}
                  onClick={() => {
                    setPhoneColorId(c.id);
                    void lan.updateMember({ meta: { colorId: c.id } });
                  }}
                >
                  {c.emblem} {c.name.split(' ')[0]}
                </button>
              ))}
            </div>
            <button
              type="button"
              className={`ma-btn ${meInLobby?.ready ? 'is-success' : 'is-gold'}`}
              onClick={() => lan.updateMember({ ready: !meInLobby?.ready })}
            >
              <Check size={15} /> {meInLobby?.ready ? 'Ready! (Tap to Unready)' : 'I’m Ready!'}
            </button>
          </div>

          <div className="ma-panel" style={{ fontSize: 12.5, color: '#cbd5e1' }}>
            <strong style={{ color: '#fde047' }}>Racers in Lobby ({members.length}):</strong>{' '}
            {members.map((m) => m.name).join(', ')}
          </div>
        </div>
      </div>
    );
  }

  // ========================================================================
  // RENDER 2: LAUNCH / SETUP SCREEN (4 Modes)
  // ========================================================================
  if (!state) {
    return (
      <div className="ma-root">
        <header className="ma-topbar">
          <div className="ma-brand">
            <Flag size={18} color="#fde047" />
            <span className="ma-brand-title">MAGICAL ATHLETE</span>
            <span className="ma-pill is-gold">ORIGINAL + SECOND WIND • 2–6P</span>
          </div>
          <div className="ma-topbar-right">
            <button type="button" className="ma-btn is-sm" onClick={() => setShowHelp(true)}>
              <BookOpen size={14} /> Rules &amp; 72 Racers
            </button>
            <GameMenu theme="arcade" onBackHome={onBackHome} />
          </div>
        </header>

        <div className="ma-setup-wrap">
          <div className="ma-setup-hero">
            <img src={MA_ASSETS.cover} alt="Magical Athlete" className="ma-hero-banner" />
            <div className="ma-hero-scrim">
              <div className="ma-pill is-gold">CMYK 2025 + SECOND WIND EXPANSION</div>
              <h1 style={{ margin: '6px 0 4px', fontSize: 34, color: '#fef08a' }}>Magical Athlete</h1>
              <p style={{ margin: 0, maxWidth: 620, color: '#f1f5f9', fontSize: 14.5 }}>
                All <strong>72 rule-breaking racers</strong>, <strong>4 chaotic tracks</strong>, and{' '}
                <strong>13 Twist cards</strong>! Play together from your own phones and computers, put the stadium board on an iPad or TV, or race the AI solo.
              </p>
            </div>
          </div>

          {lan.error && (
            <div className="ma-panel" style={{ borderColor: '#ef4444', color: '#fecaca' }} role="alert">
              {lan.error}
            </div>
          )}

          <div className="ma-mode-grid">
            {/* Mode 1: everyone on their own device, no shared board */}
            <section className="ma-panel ma-mode-card" style={{ borderColor: 'rgba(74,222,128,0.65)' }}>
              <div className="ma-pill is-gold">
                <Users size={13} /> NO TV NEEDED
              </div>
              <h2 style={{ margin: '6px 0 4px' }}>Everyone on Their Own Screen</h2>
              <p style={{ margin: '0 0 10px', fontSize: 13, color: '#cbd5e1' }}>
                Play from this phone or computer and send friends a link. Everyone sees the track, their cards and
                their dice on their own device.
              </p>
              <input
                type="text"
                className="ma-input"
                maxLength={20}
                placeholder="Your Name"
                aria-label="Your name as host"
                value={phoneName}
                onChange={(e) => setPhoneName(e.target.value)}
              />
              <button
                type="button"
                className="ma-btn is-gold"
                style={{ marginTop: 'auto', padding: '11px 16px' }}
                onClick={handleHostBoardless}
              >
                <Smartphone size={16} /> Host From This Device
              </button>
            </section>

            {/* Mode 2: Shared iPad / TV Board + Phone Controllers */}
            <section className="ma-panel ma-mode-card" style={{ borderColor: 'rgba(250,204,21,0.65)' }}>
              <div className="ma-pill is-gold">
                <Tv size={13} /> TV NIGHT
              </div>
              <h2 style={{ margin: '6px 0 4px' }}>iPad / TV Shared Board + Phones</h2>
              <p style={{ margin: '0 0 10px', fontSize: 13, color: '#cbd5e1' }}>
                This screen becomes the shared stadium racetrack with QR join code. Players scan on their phones for secret picks &amp; dice rolls!
              </p>
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginBottom: 10 }}>
                {(['combined', 'original', 'second_wind'] as EditionMode[]).map((ed) => (
                  <button
                    key={ed}
                    type="button"
                    className={`ma-btn is-sm${tvEdition === ed ? ' is-gold' : ''}`}
                    onClick={() => setTvEdition(ed)}
                  >
                    {ed === 'combined' ? 'All-Stars (72)' : ed === 'original' ? 'Original (36)' : '2nd Wind (36)'}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="ma-btn is-gold"
                style={{ marginTop: 'auto', padding: '11px 16px' }}
                onClick={handleLaunchSharedBoard}
              >
                <Tv size={16} /> Host Shared iPad / TV Board
              </button>
            </section>

            {/* Mode 3: Join a Room */}
            <section className="ma-panel ma-mode-card" style={{ borderColor: 'rgba(56,189,248,0.65)' }}>
              <div className="ma-pill is-phone">
                <Smartphone size={13} /> HAVE A ROOM CODE?
              </div>
              <h2 style={{ margin: '6px 0 4px' }}>Join a Room</h2>
              <p style={{ margin: '0 0 10px', fontSize: 13, color: '#cbd5e1' }}>
                Enter the 4-letter Room Code from the host, on a phone or a computer.
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <input
                  type="text"
                  className="ma-input"
                  maxLength={8}
                  placeholder="Room Code (e.g. ABCD)"
                  value={joinCodeInput}
                  onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                />
                <input
                  type="text"
                  className="ma-input"
                  maxLength={20}
                  placeholder="Your Racer Name"
                  value={phoneName}
                  onChange={(e) => setPhoneName(e.target.value)}
                />
              </div>
              <button
                type="button"
                className="ma-btn is-power"
                style={{ marginTop: 'auto', padding: '11px 16px' }}
                onClick={handleJoinRoom}
              >
                <Smartphone size={16} /> Join Room
              </button>
            </section>

            {/* Mode 4: Solo / Tabletop vs AI */}
            <section className="ma-panel ma-mode-card">
              <div className="ma-pill">
                <Users size={13} /> SOLO VS AI
              </div>
              <h2 style={{ margin: '6px 0 4px' }}>Single-Screen Match</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 10 }}>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {(['combined', 'original', 'second_wind'] as EditionMode[]).map((ed) => (
                    <button
                      key={ed}
                      type="button"
                      className={`ma-btn is-sm${soloEdition === ed ? ' is-gold' : ''}`}
                      onClick={() => setSoloEdition(ed)}
                    >
                      {ed === 'combined' ? 'All-Stars (72)' : ed === 'original' ? 'Original' : '2nd Wind'}
                    </button>
                  ))}
                </div>

                <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 12, color: '#cbd5e1' }}>Players:</span>
                  {[2, 3, 4, 5, 6].map((n) => (
                    <button
                      key={n}
                      type="button"
                      className={`ma-btn is-sm${soloPlayerCount === n ? ' is-gold' : ''}`}
                      onClick={() => setSoloPlayerCount(n)}
                    >
                      {n}P
                    </button>
                  ))}
                </div>

                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <input
                    type="text"
                    className="ma-input"
                    style={{ flex: 1 }}
                    value={soloName}
                    onChange={(e) => setSoloName(e.target.value)}
                    placeholder="Your Name"
                  />
                  <button
                    type="button"
                    className="ma-btn is-sm"
                    onClick={() => setHumanFirst((v) => !v)}
                    title="Swap draft starting order"
                  >
                    <ArrowLeftRight size={13} /> {humanFirst ? 'You 1st' : 'AI 1st'}
                  </button>
                </div>

                <SeedInputRow value={seedInput} onChange={setSeedInput} />
              </div>

              <button
                type="button"
                className="ma-btn is-gold"
                style={{ marginTop: 'auto', padding: '11px 16px' }}
                onClick={handleStartSolo}
              >
                <Sparkles size={16} /> Start Tournament
              </button>
            </section>
          </div>
        </div>

        {showHelp && (
          <MagicalAthleteHelpCard
            inspectedRacerId={inspectedRacerId}
            inspectedSpace={inspectedSpace}
            onClose={() => {
              setShowHelp(false);
              setInspectedRacerId(null);
              setInspectedSpace(null);
            }}
          />
        )}
      </div>
    );
  }

  // Chronicle Slide-over Drawer
  const chronicleDrawer = showChronicle && (
    <div className="ma-drawer-backdrop" onClick={() => setShowChronicle(false)}>
      <aside
        className="ma-chronicle-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Race Chronicle Log"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ma-modal-head">
          <h2 style={{ margin: 0, fontSize: 17 }}>
            <ScrollText size={16} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            Race Chronicle
          </h2>
          <button
            type="button"
            className="ma-btn is-sm"
            aria-label="Close Chronicle log"
            onClick={() => setShowChronicle(false)}
          >
            <X size={14} />
          </button>
        </div>
        <div className="ma-log-list">
          {[...(seenLog ?? state.log)].reverse().map((entry) => (
            <div key={entry.id} className={`ma-log-item is-${entry.kind}`}>
              <span className="ma-log-race">R{entry.race}</span>
              <span>{entry.text}</span>
            </div>
          ))}
        </div>
      </aside>
    </div>
  );

  // ========================================================================
  // RENDER 3: PHONE CONTROLLER IN-GAME
  // ========================================================================
  if (viewMode === 'phone') {
    return (
      <div className={`ma-root${boardless && phoneTab === 'play' ? ' ma-phone-boardless' : ''}`}>
        <PhoneControllerView
          state={state}
          roomId={lan.roomId}
          connected={lan.connected}
          viewerId={controlledPlayerId}
          seatOwners={lan.seatOwners}
          onClaimSeat={(pid, force) => lan.claimSeat(pid, force)}
          onSwitchToScreen={() => {
            // Without a shared board the full table still plays your seat; `screen` only watches.
            setViewMode(boardless ? 'tabletop' : 'screen');
            setViewModeParam(boardless ? null : 'screen');
          }}
          onLeave={handleLeaveOrReset}
          onAction={dispatchAction}
          onInspectRacer={inspectRacer}
          onInspectSpace={inspectSpace}
          onOpenRules={() => setShowHelp(true)}
          hops={hops.frame}
          tab={phoneTab}
          onTab={setPhoneTab}
          settling={settling}
          tumbling={rollSpot.tumbling}
          log={seenLog ?? state.log}
          boardless={boardless}
          onOpenLog={() => setShowChronicle(true)}
        />
        {chronicleDrawer}
        {rollSpot.roll ? (
          <RollSpotlight roll={rollSpot.roll} leaving={rollSpot.leaving} tumbling={rollSpot.tumbling} size="phone" reducedMotion={reducedMotion}>
            {phoneCam && <PhoneMoveCam state={state} hops={phoneCam} />}
          </RollSpotlight>
        ) : (
          phoneCam && (
            <div className="ma-roll-spot is-phone">
              <PhoneMoveCam state={state} hops={phoneCam} />
            </div>
          )
        )}
        {showHelp && (
          <MagicalAthleteHelpCard
            inspectedRacerId={inspectedRacerId}
            inspectedSpace={inspectedSpace}
            onClose={() => {
              setShowHelp(false);
              setInspectedRacerId(null);
              setInspectedSpace(null);
            }}
          />
        )}
      </div>
    );
  }

  // ========================================================================
  // RENDER 4: SHARED iPAD / TV BOARD OR DESKTOP TABLETOP
  // ========================================================================
  const track = getTrackDef(state.trackId);
  const standings = getStandings(state);
  const topPrompt = state.promptQueue[0];
  const promptOwner = topPrompt ? getPlayer(state, topPrompt.actorPlayerId) : null;
  const phoneUrl = inLan && lan.roomId
    ? buildJackboxJoinUrl({ gameType: 'magical-athlete', roomId: lan.roomId, view: boardless ? null : 'phone' })
    : undefined;

  return (
    <div className={`ma-root ma-mode-${viewMode}${rollSpot.tumbling ? ' is-tumbling' : ''}`}>
      <header className="ma-topbar">
        <div className="ma-brand">
          <Flag size={18} color="#fde047" />
          <span className="ma-brand-title">MAGICAL ATHLETE</span>
          <span className="ma-pill is-gold">
            RACE {state.raceNumber}/{state.totalRaces} • {track.name.toUpperCase()}
          </span>
          {(viewMode === 'screen' || boardless) && lan.roomId && (
            <button
              type="button"
              className="ma-btn is-sm is-gold"
              onClick={() => setShowQrModal(true)}
            >
              <QrCodeIcon size={13} /> Join: {lan.roomId}
            </button>
          )}
          {topPrompt && promptOwner?.isAi && (
            <span className="ma-pill is-ai">
              <Bot size={12} /> AI TURN: {promptOwner.name}
            </span>
          )}
        </div>

        <div className="ma-topbar-right">
          <button
            type="button"
            className="ma-btn is-sm"
            aria-label="Zoom out"
            onClick={() => setZoom((z) => Math.max(0.8, Number((z - 0.15).toFixed(2))))}
          >
            <ZoomOut size={13} />
          </button>
          <button
            type="button"
            className="ma-btn is-sm"
            aria-label="Zoom in"
            onClick={() => setZoom((z) => Math.min(1.5, Number((z + 0.15).toFixed(2))))}
          >
            <ZoomIn size={13} />
          </button>
          <button type="button" className="ma-btn is-sm" onClick={() => setShowHelp(true)}>
            <BookOpen size={13} /> Rules
          </button>
          <button type="button" className="ma-btn is-sm" onClick={() => setShowChronicle((v) => !v)}>
            <ScrollText size={13} /> Log ({(seenLog ?? state.log).length})
          </button>
          {viewMode === 'screen' && (
            <button type="button" className="ma-btn is-sm" onClick={toggleFullscreen}>
              {isFullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            </button>
          )}
          <GameMenu
            theme="arcade"
            seed={state.seed}
            lan={
              inLan
                ? { roomId: lan.roomId, connected: lan.connected, clientsCount: lan.clientsCount, url: phoneUrl }
                : null
            }
            actions={[
              ...(boardless
                ? [
                    {
                      id: 'phone-view',
                      label: 'Switch to Phone Layout',
                      icon: <Smartphone size={14} />,
                      onClick: () => {
                        setViewMode('phone');
                        setViewModeParam('phone');
                      },
                    },
                  ]
                : []),
              {
                id: 'cutscenes',
                label: `Cutscenes: ${cutscenesEnabled ? 'ON' : 'OFF'}`,
                icon: <Film size={14} />,
                keepOpen: true,
                onClick: toggleCutscenes,
              },
              {
                id: 'roll-fx',
                label: `Roll Pop-ups & Hops: ${rollFx ? 'ON' : 'OFF'}`,
                icon: <Dices size={14} />,
                keepOpen: true,
                onClick: toggleRollFx,
              },
              {
                id: 'rules',
                label: 'Rules & 72-Racer Almanac (G)',
                icon: <BookOpen size={14} />,
                onClick: () => setShowHelp(true),
              },
              ...(!isTouch
                ? [
                    {
                      id: 'hotkeys',
                      label: 'Keyboard Shortcuts (?)',
                      icon: <Keyboard size={14} />,
                      onClick: () => setShowHotkeys(true),
                    },
                  ]
                : []),
            ]}
            onNewGame={handleLeaveOrReset}
            newGameLabel={boardless ? 'Leave Room' : inLan ? 'Close Room' : 'New Match'}
            onBackHome={onBackHome}
          />
        </div>
      </header>

      <SetupStageToast setup={setupChoreo} />

      <main className="ma-play-layout">
        {/* Standings Ribbon (Top strip of scores across all 2–6 players!) */}
        <div className="ma-standings-strip">
          {standings.map((p, idx) => {
            const isLocked = state.phase === 'race_select' && p.selectionLocked;
            const myActive = state.activeRacers.filter((r) => r.ownerId === p.id && !r.eliminated);
            return (
              <div
                key={p.id}
                className={`ma-score-pill${idx === 0 && p.totalPoints > 0 ? ' is-leader' : ''}`}
                style={{ borderColor: p.color }}
              >
                <span className="ma-score-name">
                  {p.emblem} {p.name}
                </span>
                <span className="ma-score-pts">{p.totalPoints} pts</span>
                {p.trophies.length > 0 && (
                  <span className="ma-score-medals">
                    {p.trophies.map((t) => (
                      <img
                        key={`m-${t.race}-${t.place}`}
                        src={t.place === 1 ? getGoldTokenAsset(t.points) : getSilverTokenAsset(t.points)}
                        alt={t.place === 1 ? 'Gold' : 'Silver'}
                        className="ma-tok-mini"
                      />
                    ))}
                  </span>
                )}
                {state.phase === 'race_select' && (
                  <span className={`ma-status-dot${isLocked ? ' is-ready' : ''}`}>
                    {isLocked ? 'READY' : 'PICKING'}
                  </span>
                )}
                {state.phase === 'racing' && myActive.length > 0 && (
                  <span className="ma-score-racers">
                    {myActive.map((r) => getRacerDef(r.racerId).name).join(', ')}
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {/* Zoomable Full-Bleed Tactile Stadium Track */}
        <div className="ma-board-scroll" ref={boardScrollRef}>
          <div style={{ transform: `scale(${zoom})`, transformOrigin: 'top center', transition: 'transform 160ms ease' }}>
            <StadiumTrackBoard
              state={state}
              hops={hops.frame}
              onInspectSpace={inspectSpace}
              onInspectRacer={(r) => inspectRacer(r.racerId)}
            />
          </div>
        </div>

        {/* Bottom Interactive Player Action Dock (tuckable with H) */}
        <section className={`ma-dock${handTucked ? ' is-tucked' : ''}`}>
          {viewMode === 'screen' && state.phase !== 'race_summary' && state.phase !== 'game_over' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="ma-panel ma-screen-banner">
                <Trophy size={16} color="#fde047" />
                <span>
                  {state.phase === 'draft'
                    ? `${getPlayer(state, state.draftOrder[state.draftCursor])?.name ?? 'Player'} is drafting on their phone…`
                    : state.phase === 'race_select'
                    ? `Players are secretly picking racers on their phones! (${state.players.filter((p) => p.selectionLocked).length}/${state.players.length} locked in)`
                    : topPrompt
                    ? `${promptOwner?.name ?? 'Player'} is choosing on their phone…`
                    : `${track.name} is live!`}
                </span>
                {lan.roomId && (
                  <button type="button" className="ma-btn is-sm is-gold" onClick={() => setShowQrModal(true)}>
                    <QrCodeIcon size={13} /> Show QR
                  </button>
                )}
                <button type="button" className="ma-btn is-sm" onClick={() => setHandTucked((v) => !v)}>
                  {handTucked ? 'Show Cards (H)' : 'Hide Cards (H)'}
                </button>
              </div>

              {!handTucked && state.phase === 'draft' && state.draftPool.length > 0 && (
                <div className="ma-panel">
                  <div className="ma-card-grid">
                    {state.draftPool.map((rid, idx) => (
                      <RacerCard
                        key={`screen-draft-${rid}-${idx}`}
                        racerId={rid}
                        compact
                        onInspect={inspectRacer}
                      />
                    ))}
                  </div>
                </div>
              )}

              {!handTucked && state.phase === 'race_select' && (
                <div className="ma-panel" style={{ display: 'flex', gap: 12, flexWrap: 'wrap', justifyContent: 'center' }}>
                  {state.players.map((p) => (
                    <div
                      key={`screen-pick-${p.id}`}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: 6,
                        padding: '10px 12px',
                        borderRadius: 12,
                        border: `2px solid ${p.selectionLocked ? '#4ade80' : p.color}`,
                        background: 'rgba(15, 23, 42, 0.85)',
                        minWidth: 108,
                      }}
                    >
                      <img
                        src={MA_ASSETS.cards.backRacer}
                        alt="Face-down secret racer pick"
                        style={{
                          width: 72,
                          height: 100,
                          objectFit: 'cover',
                          borderRadius: 8,
                          opacity: p.selectionLocked ? 1 : 0.45,
                          filter: p.selectionLocked ? 'none' : 'grayscale(0.5)',
                        }}
                        draggable={false}
                      />
                      <strong style={{ fontSize: 12.5 }}>{p.emblem} {p.name}</strong>
                      <span style={{ fontSize: 10.5, fontWeight: 800, color: p.selectionLocked ? '#86efac' : '#cbd5e1' }}>
                        {p.selectionLocked ? 'LOCKED IN ✓' : 'PICKING…'}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {!handTucked && (state.phase === 'pre_race' || state.phase === 'racing') && state.activeRacers.length > 0 && (
                <div className="ma-panel">
                  <div className="ma-card-grid">
                    {state.activeRacers.map((r) => {
                      const statusText = r.eliminated
                        ? isSittingOutFinale(state, r)
                          ? 'SITS OUT'
                          : 'OUT'
                        : r.finishedPlace === 1
                        ? '1ST 🥇'
                        : r.finishedPlace === 2
                        ? '2ND 🥈'
                        : r.tripped
                        ? `SP ${r.space} • TRIP`
                        : `SP ${r.space}`;
                      return (
                        <RacerCard
                          key={`screen-active-${r.instanceId}`}
                          racerId={r.racerId}
                          compact
                          selected={r.instanceId === state.turn?.activeRacerId}
                          disabled={r.eliminated}
                          isWeremouth={r.isWeremouth}
                          badge={`${getPlayer(state, r.ownerId)?.name ?? ''} • ${statusText}`}
                          onInspect={inspectRacer}
                        />
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="ma-dock-bar">
                <button type="button" className="ma-btn is-sm" onClick={() => setHandTucked((v) => !v)}>
                  {handTucked ? 'Show Controls (H)' : 'Hide Controls (H)'}
                </button>
              </div>
              {!handTucked && inLan && !controlledPlayerId && (
                <SeatClaimPanel
                  state={state}
                  seatOwners={lan.seatOwners}
                  onClaimSeat={(pid, force) => void lan.claimSeat(pid, force)}
                />
              )}
              {!handTucked && !(inLan && !controlledPlayerId) && (
                <fieldset className="ma-settle" disabled={settling}>
                  <ActionPromptPanel
                    state={state}
                    viewerId={controlledPlayerId}
                    onAction={dispatchAction}
                    onInspectRacer={inspectRacer}
                  />
                </fieldset>
              )}
            </>
          )}
        </section>
      </main>

      {/* Non-blocking Bottom-Right AI Spotlight Toast (suppressed behind open Chronicle drawer) */}
      {aiToast && !showChronicle && !rollSpot.tumbling && (
        <div className="ma-ai-toast" role="status" aria-live="polite">
          <Bot size={14} color="#fde047" /> {aiToast}
        </div>
      )}

      {/* Big roll pop-up (non-blocking: clicks pass through) */}
      {rollSpot.roll && !activeCutscene && (
        <RollSpotlight
          roll={rollSpot.roll}
          leaving={rollSpot.leaving}
          tumbling={rollSpot.tumbling}
          size={spotSize}
          reducedMotion={reducedMotion}
          boardRef={boardScrollRef}
        />
      )}

      {/* Active Cutscene Pop-up (with mandatory Peek Board P toggle!) */}
      {activeCutscene && (
        <CombatCutsceneModal
          stay={activeCutscene.kind === 'victory'}
          kicker={activeCutscene.badgeText ?? 'RACE EVENT'}
          title={activeCutscene.title}
          subtitle={activeCutscene.subtitle}
          accentColor={activeCutscene.accentColor}
          peekBoard={peekBoard}
          onTogglePeek={() => setPeekBoard((v) => !v)}
          onDisableCutscenes={() => setCutscenesEnabled(false)}
          onClose={closeCutscene}
          continueLabel={activeCutscene.kind === 'victory' ? 'View Final Board' : 'Continue'}
        >
          {activeCutscene.kind === 'twist' && activeCutscene.twistId ? (
            <div style={{ textAlign: 'center', padding: '12px 0' }}>
              <img
                src={getTwistCardUrl(activeCutscene.twistId)}
                alt={activeCutscene.title}
                style={{
                  width: 'min(440px, 100%)',
                  aspectRatio: '560 / 308',
                  objectFit: 'contain',
                  borderRadius: 12,
                  boxShadow: '0 10px 26px rgba(0, 0, 0, 0.5)',
                }}
                draggable={false}
              />
            </div>
          ) : (
            <div className="ma-cutscene-vs">
              {activeCutscene.leftRacerId && (
                <div className="ma-cs-card">
                  <RacerArt racerId={activeCutscene.leftRacerId} size={86} />
                  <strong>{activeCutscene.leftName}</strong>
                  <span>{activeCutscene.leftLabel}</span>
                  <div className="ma-cs-stat">{activeCutscene.leftStat}</div>
                </div>
              )}
              {activeCutscene.rightRacerId && (
                <div className="ma-cs-card">
                  <RacerArt
                    racerId={activeCutscene.rightRacerId}
                    isWeremouth={activeCutscene.useWeremouthToken}
                    size={86}
                  />
                  <strong>{activeCutscene.rightName}</strong>
                  <span>{activeCutscene.rightLabel}</span>
                  <div className="ma-cs-stat">{activeCutscene.rightStat}</div>
                </div>
              )}
            </div>
          )}
        </CombatCutsceneModal>
      )}

      {/* QR Reconnect Modal (Shared Board) */}
      {showQrModal && inLan && lan.roomId && (
        <div className="ma-modal-backdrop" onClick={() => setShowQrModal(false)}>
          <div
            className="ma-modal-card"
            role="dialog"
            aria-modal="true"
            aria-label="Join Room QR Code"
            style={{ maxWidth: 560 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ma-modal-head">
              <h2 style={{ margin: 0, fontSize: 18 }}>{boardless ? 'Invite or Reconnect a Player' : 'Reconnect or Add Phone'}</h2>
              <button
                type="button"
                className="ma-btn is-sm"
                aria-label="Close QR modal"
                onClick={() => setShowQrModal(false)}
              >
                <X size={15} />
              </button>
            </div>
            <JackboxJoinCard
              gameType="magical-athlete"
              roomId={lan.roomId}
              view={boardless ? null : 'phone'}
              qrSize={200}
              compact
            />
          </div>
        </div>
      )}

      {chronicleDrawer}

      {/* Rules & 72-Racer Almanac */}
      {showHelp && (
        <MagicalAthleteHelpCard
          inspectedRacerId={inspectedRacerId}
          inspectedSpace={inspectedSpace}
          onClose={() => {
            setShowHelp(false);
            setInspectedRacerId(null);
            setInspectedSpace(null);
          }}
        />
      )}

      {/* Keyboard Hotkeys Cheat Sheet */}
      {showHotkeys && (
        <HotkeysGuideModal
          title="Magical Athlete — Controls"
          shortcuts={HOTKEYS}
          onClose={() => setShowHotkeys(false)}
        />
      )}
    </div>
  );
};
