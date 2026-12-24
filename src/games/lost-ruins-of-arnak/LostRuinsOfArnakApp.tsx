import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { TableDialog } from '../../hub/TableDialog';
import {
  ArrowLeft,
  BookOpen,
  Bot,
  Check,
  Compass,
  Crown,
  HelpCircle,
  Keyboard,
  Layers,
  Link2,
  LogOut,
  MessageSquareText,
  Play,
  RotateCcw,
  Swords,
  Users,
  Wifi,
} from 'lucide-react';
import { copyTextToClipboard } from '../../hub/clipboard';
import { buildRoomInviteUrl } from '../../hub/lanNetwork';
import {
  ActiveRoomSummary,
  fetchActiveRooms,
  type LobbyMember,
  sanitizeRoomCode,
  setUrlParams,
} from '../../hub/lanSync';
import { SeedInputRow } from '../../hub/SeedControls';
import {
  CombatCutsceneModal,
  HotkeysGuideModal,
  type HotkeySpec,
} from '../../hub/CombatCutsceneShell';
import { GameMenu } from '../../hub/GameMenu';
import { CardHandFan } from '../../hub/CardHandFan';
import { isTypingInInput, useCutscenesPreference } from '../../hub/useTabletopPreferences';
import { resolveGameSeed } from '../../hub/random';
import type { GameAppProps } from '../../hub/types';
import { useLanRoom } from '../../hub/useLanRoom';
import { useSeedForOneGame } from '../../hub/useSeedForOneGame';
import { useIsPhone, useIsTouch } from '../../hub/useViewport';
import { TvLobby, TvStartButton, useTvHotkeys, useTvView } from '../../hub/tvRoom';
import {
  SetupStageToast,
  useSetupChoreography,
  type SetupWave,
} from '../../hub/useSetupChoreography';
import './arnak.css';
import { ARNAK_DELUXE_ASSETS } from './arnakCutoutAssets';
import {
  CARD_BACK_URL,
  PLAYER_COLOR_HEX,
  RULEBOOK_URL,
  cardImageUrl,
  guardianUrl,
} from './assets';
import { GUARDIANS } from './data/board';
import {
  ArnakBoard,
  ArnakMarketRow,
  ArnakResearchTrack,
  TempleArt,
  type BoardHandlers,
  type BoardTargets,
} from './components/ArnakBoard';
import {
  JournalDrawer,
  PendingDecisionPanel,
  PilesDrawer,
  RulesModal,
  ScoreModal,
  SupplyAssistantsBox,
} from './components/ArnakModals';
import { ArnakPhoneTable, siteRewardText } from './components/ArnakPhone';
import { ArnakTvTable } from './components/ArnakTvTable';
import {
  ExpeditionTent,
  FocusActionOverlay,
  PaymentModal,
  PlayerHudCard,
  RivalHudCard,
  TravelChip,
  type FocusTarget,
  type PayRequest,
} from './components/ArnakPieces';
import { BOARD_SIDES, DISCOVER_COST, TEMPLE_STACKS, boardSide } from './data/board';
import { cardDef } from './data/cards';
import { chooseAiAction } from './engine/ai';
import {
  applyArnakAction,
  availableArchaeologists,
  canAfford,
  canPayResearch,
  canPlayCard,
  cardPrice,
  createArnakGame,
  describeBag,
  digTargets,
  discoverTargets,
  eligibleActivate,
  eligibleOvercome,
  findPayment,
  freeSpaces,
  guardianDef,
  isDiscovered,
  pendingSummary,
  placedArchaeologists,
  playerOnSite,
  researchOptions,
  runRivalTurn,
  siteName,
  siteOccupied,
  templeTileCost,
} from './engine/arnakEngine';
import type {
  AnswerValue,
  ArnakAction,
  ArnakState,
  BoardSide,
  PaymentSpec,
  PlayerColor,
  ResearchSpaceId,
  ResearchToken,
  TravelIcon,
} from './types';

export const ARNAK_GAME_ID = 'lost-ruins-of-arnak';
const ALL_COLORS: PlayerColor[] = ['red', 'blue', 'yellow', 'green'];
const ROMAN = ['I', 'II', 'III', 'IV', 'V'];

const ARNAK_HOTKEYS: HotkeySpec[] = [
  { keys: ['1', '–', '9'], label: 'Inspect / play card from your Hand' },
  { keys: ['E'], label: 'End Turn (when Main Action is done)' },
  { keys: ['P'], label: 'Peek Board during a cutscene or choice' },
  { keys: ['L'], label: 'Toggle Expedition Journal drawer' },
  { keys: ['G'], label: 'Open Quick Guide & Rules' },
  { keys: ['C'], label: 'Toggle Action Cutscenes ON / OFF' },
  { keys: ['?'], label: 'Open or close Keyboard Hotkeys' },
  { keys: ['Esc'], label: 'Close modals, drawers, or clear focus' },
];

const ARNAK_TV_HOTKEYS: HotkeySpec[] = [
  { keys: ['Q'], label: 'Show the join code' },
  { keys: ['F'], label: 'Full screen' },
  { keys: ['V'], label: 'Toggle Action Cutscenes ON / OFF' },
  { keys: ['P'], label: 'Peek at the board during a cutscene' },
  { keys: ['G'], label: 'Open Quick Guide & Rules' },
  { keys: ['?'], label: 'Open or close Keyboard Hotkeys' },
  { keys: ['Esc'], label: 'Close popups' },
];

interface ArnakClashEvent {
  id: number;
  kind: 'guardian_awaken' | 'guardian_defeat' | 'discover' | 'temple';
  title: string;
  subtitle: string;
  playerName: string;
  playerColor: string;
  badge: string;
  targetName: string;
  imgUrl: string;
}

const ARNAK_SETUP_WAVES: readonly SetupWave[] = [
  { id: 'board', label: 'Charting the Temple & Island Vista…', delayMs: 0 },
  { id: 'tracks', label: 'Preparing Research Track, Temple & Supply…', delayMs: 360 },
  { id: 'market', label: 'Dealing Card Row & Expedition Assistants…', delayMs: 900 },
  { id: 'player', label: 'Pitching Player Camp, HUD & Opening Hand…', delayMs: 1520 },
];

const lobbySide = (settings?: Record<string, unknown>): BoardSide =>
  settings?.boardSide === 'snake' ? 'snake' : 'bird';

/** The color each lobby member plays: their pick, or the first one nobody picked. */
function lobbyColors(members: LobbyMember[]): PlayerColor[] {
  const picks = members.map((m) => ALL_COLORS.find((c) => c === m.meta?.color));
  const free = ALL_COLORS.filter((c) => !picks.includes(c));
  return picks.map((c) => c ?? free.shift()!);
}

/** Bird Temple or Snake Temple, with a picture of each temple. */
const BoardSidePicker: React.FC<{ value: BoardSide; onPick?: (side: BoardSide) => void }> = ({ value, onPick }) => (
  <div>
    <span className="arnak-field-label">Main Board Side</span>
    <div className="arnak-side-picker" role="group" aria-label="Main board side">
      {(['bird', 'snake'] as const).map((s) => (
        <button
          key={s}
          type="button"
          className={`arnak-side-btn ${value === s ? 'on' : ''}`}
          aria-pressed={value === s}
          disabled={!onPick}
          onClick={() => onPick?.(s)}
        >
          <TempleArt side={s} />
          <span>
            <strong>{BOARD_SIDES[s].name}</strong>
            <small>{s === 'bird' ? 'Best for a first game' : 'New track, travel costs and survivors to rescue'}</small>
          </span>
        </button>
      ))}
    </div>
  </div>
);

/** Keeps what is typed here: the room answers later, and would undo fast typing. */
const LobbyNameInput: React.FC<{ name: string; onRename: (name: string) => void }> = ({ name, onRename }) => {
  const [draft, setDraft] = useState(name);
  return (
    <input
      className="arnak-input"
      style={{ padding: '5px 8px', fontSize: 13 }}
      aria-label="Your name"
      value={draft}
      onChange={(e) => {
        setDraft(e.target.value);
        onRename(e.target.value);
      }}
    />
  );
};

type PayCallback = (pay: PaymentSpec) => void;

export const LostRuinsOfArnakApp: React.FC<GameAppProps> = ({
  initialRoomCode,
  onBackHome,
}) => {
  // === TOP-LEVEL HOOKS ===
  const [gameState, setGameState] = useState<ArnakState | null>(null);
  const [setupRunSeq, setSetupRunSeq] = useState<number>(0);
  const [setupMode, setSetupMode] = useState<'solo' | 'ai' | 'local' | 'lan'>(
    initialRoomCode ? 'lan' : 'ai'
  );

  // Seed input (optional — blank generates a fresh cryptographic seed)
  const [seedInput, setSeedInput] = useState('');

  // Side of the main board (the lobby's setting decides in LAN rooms)
  const [boardChoice, setBoardChoice] = useState<BoardSide>('bird');

  // Solo Rival setup
  const [soloName, setSoloName] = useState('Professor Kutil');
  const [soloColor, setSoloColor] = useState<PlayerColor>('red');
  const [soloDiff, setSoloDiff] = useState<number>(2);

  // vs AI setup
  const [aiOpponents, setAiOpponents] = useState<number>(1);
  const [aiHumanName, setAiHumanName] = useState('Explorer');
  const [aiHumanColor, setAiHumanColor] = useState<PlayerColor>('red');

  // Local Pass-and-Play setup
  const [localCount, setLocalCount] = useState<number>(2);
  const [localPlayers, setLocalPlayers] = useState<
    { name: string; color: PlayerColor }[]
  >([
    { name: 'Explorer 1', color: 'red' },
    { name: 'Explorer 2', color: 'blue' },
    { name: 'Explorer 3', color: 'yellow' },
    { name: 'Explorer 4', color: 'green' },
  ]);

  // LAN setup
  const [lanName, setLanName] = useState('Explorer');
  const [roomCodeInput, setRoomCodeInput] = useState(
    initialRoomCode || 'ARNAK'
  );
  const [activeRooms, setActiveRooms] = useState<ActiveRoomSummary[]>([]);
  const [linkCopyState, setLinkCopyState] = useState<'copied' | 'failed' | null>(null);

  // In-game UI state
  const [viewedPlayerIdx, setViewedPlayerIdx] = useState<number>(0);
  const [focusTarget, setFocusTarget] = useState<FocusTarget | null>(null);
  const [payModal, setPayModal] = useState<{
    req: PayRequest;
    onConfirm: PayCallback;
  } | null>(null);
  const [relocateFrom, setRelocateFrom] = useState<{
    site: number;
    space: number;
  } | null>(null);
  const [moveGuardFrom, setMoveGuardFrom] = useState<number | null>(null);
  const [hovered, setHovered] = useState<{
    img: string;
    caption?: string;
  } | null>(null);
  // Phones get a fixed shell with tabs, a pinch / drag map and tap-to-confirm sheets.
  const isPhone = useIsPhone();
  const isTouch = useIsTouch();
  const tv = useTvView(ARNAK_GAME_ID, isPhone);
  const [showJoin, setShowJoin] = useState(false);
  const [phoneCardId, setPhoneCardId] = useState<string | null>(null);
  const [scoresHidden, setScoresHidden] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [showRules, setShowRules] = useState(false);
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } =
    useCutscenesPreference('lost-ruins-of-arnak');
  const [showHotkeys, setShowHotkeys] = useState(false);
  const [clashEvent, setClashEvent] = useState<ArnakClashEvent | null>(null);
  const [clashPeek, setClashPeek] = useState(false);
  const lastCutsceneSeqRef = useRef<number | null>(null);
  const arnakHotkeyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  const [openDrawer, setOpenDrawer] = useState<'journal' | 'piles' | null>(null);

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // A tap fires mouseenter too, and iOS swallows the tap itself if that changes the page.
  const handleHover = useCallback(
    (img: string | null, caption?: string) => {
      if (!isTouch) setHovered(img ? { img, caption } : null);
    },
    [isTouch]
  );
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 3200);
  }, []);

  const lan = useLanRoom<ArnakState>({
    gameType: ARNAK_GAME_ID,
    initialRoomCode,
    maxPlayers: 4,
    spectatorAutoJoin: tv.openedAsScreen,
    setLocalState: setGameState,
    onStateSync: (synced, payload, isInitial) => {
      if (synced) {
        setGameState(synced);
        if (isInitial) {
          const myPid = Object.entries(payload.seatOwners || {}).find(
            ([, cid]) => cid === lan.clientId
          )?.[0];
          if (myPid) {
            const idx = synced.players.findIndex((p) => p.id === myPid);
            if (idx >= 0) setViewedPlayerIdx(idx);
          }
        }
      } else {
        setGameState(null);
      }
    },
  });
  useSeedForOneGame(gameState, lan.roomId, setSeedInput);

  const { sharedBoard, isTv, isHandheld, inviteUrl } = tv.roleIn(lan);

  // Poll active LAN rooms while in setup
  useEffect(() => {
    if (gameState || lan.phase === 'lobby') return;
    let alive = true;
    const load = async () => {
      const list = await fetchActiveRooms(ARNAK_GAME_ID);
      if (alive) setActiveRooms(list);
    };
    load();
    const t = setInterval(load, 3500);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [gameState, lan.phase]);

  // Staged tabletop setup waves: Temple & Island Vista -> Research Track & Supply -> Card Row & Assistants -> Player Tent, HUD & Opening Hand
  const setupAnim = useSetupChoreography({
    matchKey:
      gameState && lan.phase !== 'lobby'
        ? `${gameState.seed}-${setupRunSeq}`
        : null,
    waves: ARNAK_SETUP_WAVES,
    enabled: Boolean(
      gameState && lan.phase !== 'lobby' && gameState.round === 1 && !gameState.gameOver && !isHandheld
    ),
    settleDurationMs: 560,
  });

  // Escape/Space skips setup animation; Escape closes modals / overlays / drawers
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable = Boolean(
        target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable)
      );
      if (!isEditable && setupAnim.isAnimating && (e.key === 'Escape' || e.key === ' ')) {
        e.preventDefault();
        setupAnim.skip();
        return;
      }
      if (e.key === 'Escape') {
        setPayModal(null);
        setFocusTarget(null);
        setShowRules(false);
        setOpenDrawer(null);
        setRelocateFrom(null);
        setMoveGuardFrom(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setupAnim.isAnimating, setupAnim.skip]);

  // Reset multi-step sub-selections when pending or turn changes
  useEffect(() => {
    setRelocateFrom(null);
    setMoveGuardFrom(null);
    setFocusTarget(null);
  }, [gameState?.pending?.type, gameState?.turn.player, gameState?.round]);

  // Sync viewed player in local hot-seat / AI modes
  useEffect(() => {
    if (!gameState || lan.roomId) return;
    const active = gameState.players[gameState.turn.player];
    if (active && !active.isAi) {
      setViewedPlayerIdx(gameState.turn.player);
    }
  }, [gameState?.turn.player, gameState?.round, lan.roomId]);

  useEffect(() => {
    if (!gameState?.gameOver) setScoresHidden(false);
  }, [gameState?.gameOver]);

  // Clear hover tooltip whenever a pending decision opens/closes so tooltips never stick
  useEffect(() => {
    setHovered(null);
  }, [gameState?.pending]);

  // Surface structured Guardian Awakening / Guardian Overcome / Site Discovery / Temple Tile cutscenes
  useEffect(() => {
    if (!gameState) {
      lastCutsceneSeqRef.current = null;
      setClashEvent(null);
      setClashPeek(false);
      return;
    }
    const ev = gameState.lastCutscene ?? null;
    const prevSeq = lastCutsceneSeqRef.current;
    const curSeq = ev?.seq ?? 0;
    lastCutsceneSeqRef.current = curSeq;
    if (prevSeq === null || !ev || curSeq <= prevSeq || !cutscenesEnabled || isHandheld) return;

    const p =
      (ev.player >= 0 ? gameState.players[ev.player] : null) ??
      (ev.player === -1 ? null : gameState.players[gameState.turn.player] ?? gameState.players[0]);
    const matchedGuardian = ev.guardianId ? GUARDIANS.find((g) => g.id === ev.guardianId) : undefined;
    const actorName = ev.player === -1 ? 'Rival Expedition' : (p?.name ?? 'Explorer');
    const isGuardianAwaken = ev.kind === 'guardian_awaken';
    const isGuardianDefeat = ev.kind === 'guardian_defeat';
    const isTemple = ev.kind === 'temple';

    setClashEvent({
      id: ev.seq,
      kind: ev.kind,
      title: isGuardianAwaken
        ? `${actorName} Awakens ${matchedGuardian?.name ?? 'a Guardian'}!`
        : isGuardianDefeat
        ? `${actorName} Overcomes ${matchedGuardian?.name ?? 'Guardian'}!`
        : isTemple
        ? `${actorName} Claims Temple Tile!`
        : `${actorName} Discovers New Site!`,
      subtitle: ev.summary,
      playerName: actorName,
      playerColor: (p ? PLAYER_COLOR_HEX[p.color] : null) ?? '#f59e0b',
      badge: isGuardianAwaken
        ? 'GUARDIAN AWAKENS'
        : isGuardianDefeat
        ? 'GUARDIAN DEFEATED'
        : isTemple
        ? 'TEMPLE REWARD'
        : 'NEW SITE',
      targetName: matchedGuardian?.name ?? (isTemple ? `${ev.templePoints ?? ''} VP Temple Tile`.trim() : ev.level ? `Level ${ev.level} Site` : 'Uncharted Site'),
      imgUrl: matchedGuardian
        ? guardianUrl(matchedGuardian.id)
        : isGuardianDefeat
        ? ARNAK_DELUXE_ASSETS.resources3d.arrowhead
        : isTemple
        ? ARNAK_DELUXE_ASSETS.resources3d.jewel
        : ARNAK_DELUXE_ASSETS.resources3d.compass,
    });
    setClashPeek(false);
  }, [gameState, cutscenesEnabled, isHandheld]);

  useEffect(() => {
    if (!cutscenesEnabled) {
      setClashEvent(null);
      setClashPeek(false);
    }
  }, [cutscenesEnabled]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => arnakHotkeyRef.current(e);
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  useTvHotkeys(isTv && Boolean(gameState), () => setShowJoin(true), {
    v: toggleCutscenes,
    g: () => setShowRules(true),
    '?': () => setShowHotkeys(true),
    '/': () => setShowHotkeys(true),
  });

  // Auto-step AI or Solo Rival (paused while setup choreography or cutscene is active)
  useEffect(() => {
    if (!gameState || gameState.gameOver || lan.roomId || setupAnim.isAnimating || clashEvent) return;
    if (gameState.rivalTurn) {
      const timer = setTimeout(() => {
        setGameState((prev) => (prev ? runRivalTurn(prev) : prev));
      }, 650);
      return () => clearTimeout(timer);
    }
    const active = gameState.players[gameState.turn.player];
    if (!active?.isAi) return;
    const timer = setTimeout(() => {
      setGameState((prev) => {
        if (!prev || prev.gameOver || prev.rivalTurn) return prev;
        const p = prev.players[prev.turn.player];
        if (!p?.isAi) return prev;
        const act = chooseAiAction(prev);
        const res = applyArnakAction(prev, prev.turn.player, act);
        if (res.error) {
          const fb = applyArnakAction(
            prev,
            prev.turn.player,
            prev.pending
              ? { t: 'answer', value: { kind: 'skip' } }
              : prev.turn.mainDone
              ? { t: 'endTurn' }
              : { t: 'pass' }
          );
          return fb.state;
        }
        return res.state;
      });
    }, 520);
    return () => clearTimeout(timer);
  }, [gameState, lan.roomId, setupAnim.isAnimating, clashEvent]);

  // Dispatch player move (works seamlessly for both local & LAN)
  const dispatchAction = useCallback(
    (action: ArnakAction) => {
      if (!gameState) return;
      const actingIdx = gameState.turn.player;
      const check = applyArnakAction(gameState, actingIdx, action);
      if (check.error) {
        showToast(check.error);
        return;
      }
      setFocusTarget(null);
      lan.mutateShared((s) => {
        const r = applyArnakAction(s, s.turn.player, action);
        return r.error ? s : r.state;
      });
    },
    [gameState, lan, showToast]
  );

  const handleAnswer = useCallback(
    (value: AnswerValue) => dispatchAction({ t: 'answer', value }),
    [dispatchAction]
  );

  // === SETUP HANDLERS ===
  const handleStartSolo = () => {
    tv.clearView();
    const fresh = createArnakGame({
      players: [{ name: soloName.trim() || 'Explorer', color: soloColor, isAi: false }],
      soloDifficulty: soloDiff,
      side: boardChoice,
      seed: resolveGameSeed(seedInput),
    });
    setSetupRunSeq((n) => n + 1);
    setGameState(fresh);
    setViewedPlayerIdx(0);
    setUrlParams(ARNAK_GAME_ID, null);
  };

  const handleStartVsAi = () => {
    tv.clearView();
    const aiNames = ['Dr. Helena Vance', 'Lord Montague', 'Captain Renata'];
    const availColors = ALL_COLORS.filter((c) => c !== aiHumanColor);
    const fresh = createArnakGame({
      players: [
        { name: aiHumanName.trim() || 'Explorer', color: aiHumanColor, isAi: false },
        ...Array.from({ length: aiOpponents }, (_, i) => ({
          name: aiNames[i],
          color: availColors[i],
          isAi: true,
        })),
      ],
      side: boardChoice,
      seed: resolveGameSeed(seedInput),
    });
    setSetupRunSeq((n) => n + 1);
    setGameState(fresh);
    setViewedPlayerIdx(0);
    setUrlParams(ARNAK_GAME_ID, null);
  };

  const handleStartLocal = () => {
    tv.clearView();
    const fresh = createArnakGame({
      players: localPlayers.slice(0, localCount).map((p, i) => ({
        name: p.name.trim() || `Explorer ${i + 1}`,
        color: p.color,
        isAi: false,
      })),
      side: boardChoice,
      seed: resolveGameSeed(seedInput),
    });
    setSetupRunSeq((n) => n + 1);
    setGameState(fresh);
    setViewedPlayerIdx(0);
    setUrlParams(ARNAK_GAME_ID, null);
  };

  const handleStartLanGame = async () => {
    if (!lan.lobby || lan.lobby.members.length < 2) {
      lan.setError('Need at least 2 explorers in the lobby to start.');
      return;
    }
    const colors = lobbyColors(lan.lobby.members);
    const players = lan.lobby.members.map((m, i) => ({
      name: m.name.trim() || `Explorer ${i + 1}`,
      color: colors[i],
      isAi: false,
    }));
    const lobbySeed = lan.lobby.settings?.seed;
    const fresh = createArnakGame({
      players,
      side: lobbySide(lan.lobby.settings),
      seed:
        typeof lobbySeed === 'string' || typeof lobbySeed === 'number'
          ? resolveGameSeed(lobbySeed)
          : resolveGameSeed(seedInput),
    });
    const owners: Record<string, string> = {};
    fresh.players.forEach((p, idx) => {
      owners[p.id] = lan.lobby!.members[idx].clientId;
    });
    setSetupRunSeq((n) => n + 1);
    await lan.startGame(fresh, owners);
  };

  const handleExitToSetup = async () => {
    if (lan.roomId) await lan.leaveRoom();
    tv.clearView();
    setShowJoin(false);
    setGameState(null);
    setPayModal(null);
    setFocusTarget(null);
    setOpenDrawer(null);
    setPhoneCardId(null);
  };

  const handleJoinRoom = (code: string) => {
    tv.clearView();
    void lan.joinRoom(code, lanName);
  };

  const handleCopyLink = async () => {
    const ok = await copyTextToClipboard(buildRoomInviteUrl(inviteUrl));
    setLinkCopyState(ok ? 'copied' : 'failed');
    setTimeout(() => setLinkCopyState(null), 2200);
  };

  // === COMPUTE BOARD INTERACTION TARGETS ===
  const activeIdx = gameState?.turn.player ?? 0;
  const activePlayer = gameState?.players[activeIdx] ?? null;

  const freshSite = useMemo(() => {
    const ev = gameState?.lastEvent;
    if (!ev) return null;
    const m = /^(?:discover|dig|overcome):(\d+)$/.exec(ev);
    return m ? Number(m[1]) : null;
  }, [gameState?.lastEvent]);

  const myPlayerIdx = useMemo(() => {
    if (!gameState || !lan.roomId || !lan.controlledPlayerId) return null;
    const idx = gameState.players.findIndex((p) => p.id === lan.controlledPlayerId);
    return idx >= 0 ? idx : null;
  }, [gameState, lan.roomId, lan.controlledPlayerId]);

  const needsSeatClaim = Boolean(
    lan.roomId && lan.phase === 'playing' && !lan.controlledPlayerId && !isTv
  );

  const canAct = Boolean(
    gameState &&
      !gameState.gameOver &&
      !gameState.rivalTurn &&
      !setupAnim.isAnimating &&
      activePlayer &&
      !activePlayer.isAi &&
      !needsSeatClaim &&
      (!lan.roomId || myPlayerIdx === activeIdx)
  );

  const boardTargets: BoardTargets = useMemo(() => {
    if (!gameState || !activePlayer || !canAct) return {};
    const pend = gameState.pending;
    if (pend) {
      switch (pend.type) {
        case 'arch': {
          const spaces = digTargets(gameState)
            .filter((d) => findPayment(gameState, activePlayer, d.cost, pend.travelDiscount))
            .map((d) => ({ site: d.site, space: d.space }));
          const discover = discoverTargets(gameState)
            .filter(
              (d) =>
                activePlayer.res.compass >= Math.max(0, d.compasses - pend.compassDiscount) &&
                findPayment(gameState, activePlayer, d.cost, pend.travelDiscount)
            )
            .map((d) => d.site);
          return { spaces, discover };
        }
        case 'freeDigL0': {
          const spaces = gameState.board.sites
            .filter((s) => s.level === 0)
            .flatMap((s) => freeSpaces(s).map((sp) => ({ site: s.index, space: sp })));
          return { spaces };
        }
        case 'buy': {
          const rowSlots: number[] = [];
          gameState.board.cardRow.forEach((id, slot) => {
            if (!id) return;
            const d = cardDef(id);
            if (pend.kind !== 'either' && d.kind !== pend.kind) return;
            if (!pend.free && !canAfford(activePlayer, cardPrice(id, pend.discount))) return;
            rowSlots.push(slot);
          });
          return { rowSlots };
        }
        case 'research': {
          const research = researchOptions(gameState, activePlayer, pend.token).map((o) => ({
            token: o.token,
            dest: o.dest,
          }));
          const temple =
            pend.token !== 'book' && activePlayer.glass === 'temple'
              ? TEMPLE_STACKS.map((_, i) => i).filter((i) => gameState.board.templeStacks[i] > 0)
              : [];
          return { research, temple };
        }
        case 'overcome':
          return { guardians: eligibleOvercome(gameState, activeIdx, pend.notOccupiedByOthers) };
        case 'activate': {
          const sites = eligibleActivate(
            gameState,
            activeIdx,
            pend.levels,
            pend.unoccupied,
            pend.mine
          ).filter((s) => {
            if (pend.used.includes(s)) return false;
            if (
              gameState.board.sites[s].level === 2 &&
              pend.l2Surcharge &&
              !canAfford(activePlayer, pend.l2Surcharge)
            ) {
              return false;
            }
            return true;
          });
          return { sites };
        }
        case 'moveGuardian': {
          if (moveGuardFrom === null) {
            const guardians = gameState.board.sites
              .filter((s) => s.guardian && playerOnSite(s, activeIdx))
              .map((s) => s.index);
            return { guardians };
          }
          const sites = gameState.board.sites
            .filter((s) => s.level < 2 && isDiscovered(s) && !s.guardian && !siteOccupied(s))
            .map((s) => s.index);
          return { sites };
        }
        case 'relocate': {
          if (!relocateFrom) {
            return { archaeologists: placedArchaeologists(gameState, activeIdx) };
          }
          const spaces = gameState.board.sites
            .filter(
              (s) =>
                s.index !== relocateFrom.site &&
                pend.levels.includes(s.level) &&
                isDiscovered(s)
            )
            .flatMap((s) => freeSpaces(s).map((sp) => ({ site: s.index, space: sp })));
          return { spaces };
        }
        default:
          return {};
      }
    }

    if (gameState.turn.mainDone) return {};

    const spaces =
      availableArchaeologists(gameState, activeIdx) > 0
        ? digTargets(gameState)
            .filter((d) => findPayment(gameState, activePlayer, d.cost))
            .map((d) => ({ site: d.site, space: d.space }))
        : [];
    const discover =
      availableArchaeologists(gameState, activeIdx) > 0
        ? discoverTargets(gameState)
            .filter(
              (d) =>
                activePlayer.res.compass >= d.compasses &&
                findPayment(gameState, activePlayer, d.cost)
            )
            .map((d) => d.site)
        : [];
    const guardians = gameState.board.sites
      .filter((s) => {
        if (!s.guardian || !playerOnSite(s, activeIdx)) return false;
        const g = guardianDef(s.guardian);
        if (!canAfford(activePlayer, g.cost)) return false;
        const pay = findPayment(gameState, activePlayer, g.travel, [], g.cost.coin ?? 0);
        if (!pay) return false;
        if (g.useUp && activePlayer.hand.length <= pay.cards.length) return false;
        return true;
      })
      .map((s) => s.index);
    const rowSlots: number[] = [];
    gameState.board.cardRow.forEach((id, i) => {
      if (id && canAfford(activePlayer, cardPrice(id, 0))) rowSlots.push(i);
    });
    const research = researchOptions(gameState, activePlayer)
      .filter((o) => canPayResearch(activePlayer, o))
      .map((o) => ({ token: o.token, dest: o.dest }));
    const temple =
      activePlayer.glass === 'temple'
        ? TEMPLE_STACKS.map((_, i) => i).filter(
            (i) =>
              gameState.board.templeStacks[i] > 0 &&
              canAfford(activePlayer, templeTileCost(i, gameState))
          )
        : [];

    return { spaces, discover, guardians, rowSlots, research, temple };
  }, [gameState, activePlayer, activeIdx, canAct, moveGuardFrom, relocateFrom]);

  // === BOARD CLICK HANDLERS ===
  const openTravelModal = (
    req: PayRequest,
    onConfirm: (pay: PaymentSpec) => void
  ) => {
    if (req.cost.length === 0 && !req.needsUseUp) {
      onConfirm({ cards: [], coinPlanes: 0, pool: [] });
      return;
    }
    setPayModal({
      req,
      onConfirm: (pay) => {
        setPayModal(null);
        onConfirm(pay);
      },
    });
  };

  const triggerDigSpace = (site: number, space: number) => {
    if (!gameState || !activePlayer) return;
    const pend = gameState.pending;
    if (pend?.type === 'freeDigL0') {
      handleAnswer({ kind: 'site', site, space });
      return;
    }
    if (pend?.type === 'relocate' && relocateFrom) {
      handleAnswer({
        kind: 'relocate',
        fromSite: relocateFrom.site,
        fromSpace: relocateFrom.space,
        toSite: site,
        toSpace: space,
      });
      setRelocateFrom(null);
      return;
    }
    const cost = boardSide(gameState).sites[site].spaces[space];
    const discount = pend?.type === 'arch' ? pend.travelDiscount : [];
    openTravelModal(
      {
        title: `Dig at ${siteName(gameState.board.sites[site])}`,
        siteIndex: site,
        reward: siteRewardText(gameState.board.sites[site]),
        ctaLabel: 'Dig at This Site',
        cost,
        discount,
      },
      (pay) => {
        if (pend?.type === 'arch') {
          handleAnswer({ kind: 'site', site, space, pay });
        } else {
          dispatchAction({ t: 'dig', site, space, pay });
        }
      }
    );
  };

  const triggerDiscoverSite = (site: number) => {
    if (!gameState || !activePlayer) return;
    const pend = gameState.pending;
    const slot = boardSide(gameState).sites[site];
    const level = slot.level as 1 | 2;
    const compassDiscount = pend?.type === 'arch' ? pend.compassDiscount : 0;
    const travelDiscount = pend?.type === 'arch' ? pend.travelDiscount : [];
    const compasses = Math.max(0, DISCOVER_COST[level] - compassDiscount);
    openTravelModal(
      {
        title: `Discover Level-${level} Site`,
        subtitle: 'Claim its idol(s), reveal a new site tile, and awaken a guardian.',
        siteIndex: site,
        reward: siteRewardText(gameState.board.sites[site]),
        ctaLabel: 'Discover This Site',
        cost: slot.spaces[0],
        discount: travelDiscount,
        extraNote: `+ ${compasses} compass${compasses === 1 ? '' : 'es'}`,
      },
      (pay) => {
        if (pend?.type === 'arch') {
          handleAnswer({ kind: 'site', site, pay });
        } else {
          dispatchAction({ t: 'discover', site, pay });
        }
      }
    );
  };

  const triggerOvercomeGuardian = (site: number) => {
    if (!gameState || !activePlayer) return;
    const pend = gameState.pending;
    if (pend?.type === 'overcome') {
      handleAnswer({ kind: 'site', site });
      return;
    }
    if (pend?.type === 'moveGuardian') {
      setMoveGuardFrom(site);
      return;
    }
    const gId = gameState.board.sites[site].guardian;
    if (!gId) return;
    const g = guardianDef(gId);
    openTravelModal(
      {
        title: `Overcome ${g.name}`,
        subtitle: `Worth 5 VP + Boon: ${g.boonText}`,
        guardianId: gId,
        ctaLabel: `Overcome ${g.name}`,
        cost: g.travel,
        discount: [],
        coinsReserved: g.cost.coin ?? 0,
        needsUseUp: g.useUp,
        extraNote: Object.keys(g.cost).length ? `+ ${describeBag(g.cost)}` : undefined,
      },
      (pay) => dispatchAction({ t: 'overcome', site, pay })
    );
  };

  const openAssistantTravel = (icons: TravelIcon[]) =>
    openTravelModal(
      { title: 'Pay Assistant Travel Cost', ctaLabel: 'Pay Travel', cost: icons, discount: [] },
      (pay) => handleAnswer({ kind: 'pay', pay })
    );

  const boardHandlers: BoardHandlers = {
    onHover: handleHover,
    onSpace: triggerDigSpace,
    onDiscover: triggerDiscoverSite,
    onGuardian: triggerOvercomeGuardian,
    onSite: (site) => {
      if (!gameState) return;
      const pend = gameState.pending;
      if (pend?.type === 'activate') {
        handleAnswer({ kind: 'site', site });
      } else if (pend?.type === 'moveGuardian' && moveGuardFrom !== null) {
        handleAnswer({ kind: 'moveGuardian', fromSite: moveGuardFrom, toSite: site });
        setMoveGuardFrom(null);
      }
    },
    onArch: (site, space) => {
      if (gameState?.pending?.type === 'relocate') {
        setRelocateFrom({ site, space });
      }
    },
    onRowSlot: (slot) => {
      if (!gameState) return;
      if (gameState.pending?.type === 'buy') {
        handleAnswer({ kind: 'buy', slot });
      } else {
        dispatchAction({ t: 'buy', slot });
      }
    },
    onResearch: (dest: ResearchSpaceId, token: ResearchToken) => {
      if (!gameState) return;
      if (gameState.pending?.type === 'research') {
        handleAnswer({ kind: 'research', token, dest, discount: 0 });
      } else {
        dispatchAction({ t: 'research', token, dest });
      }
    },
    onTemple: (stack) => {
      if (!gameState) return;
      if (gameState.pending?.type === 'research') {
        handleAnswer({ kind: 'temple', stack, discount: 0 });
      } else {
        dispatchAction({ t: 'templeTile', stack });
      }
    },
    onInspectSite: (site) => setFocusTarget({ kind: 'site', site }),
    onInspectMarket: (slot) => setFocusTarget({ kind: 'marketCard', slot }),
    onInspectPiles: () => setOpenDrawer((d) => (d === 'piles' ? null : 'piles')),
  };

  // === LAN LOBBY SCREEN (Steam ss_2 Expedition Folio Style) ===
  if (lan.roomId && lan.phase === 'lobby' && lan.lobby) {
    const me = lan.lobby.members.find((m) => m.clientId === lan.clientId) ?? null;
    const isHost = lan.lobby.hostClientId === lan.clientId;
    const colors = lobbyColors(lan.lobby.members);

    if (isTv) {
      return (
        <div className="arnak-shell">
          <TvLobby
            gameType={ARNAK_GAME_ID}
            roomId={lan.roomId}
            lobby={lan.lobby}
            isHost={isHost}
            seats={4}
            minPlayers={2}
            error={lan.error}
            background={ARNAK_DELUXE_ASSETS.tabletopBg}
            accent="#e7c273"
            describe={(_, i) => ({
              image: ARNAK_DELUXE_ASSETS.archaeologists[colors[i]],
              color: PLAYER_COLOR_HEX[colors[i]],
              detail: `${colors[i][0].toUpperCase()}${colors[i].slice(1)} camp`,
            })}
            options={
              <BoardSidePicker
                value={lobbySide(lan.lobby.settings)}
                onPick={isHost ? (s) => void lan.updateSettings({ boardSide: s }) : undefined}
              />
            }
            onKick={(target) => void lan.kickMember(target)}
            onStart={handleStartLanGame}
            onLeave={handleExitToSetup}
          />
        </div>
      );
    }

    const myColor = me && colors[lan.lobby.members.indexOf(me)];
    const takenColors = new Set(
      lan.lobby.members
        .filter((m) => m.clientId !== lan.clientId)
        .map((m) => m.meta?.color as PlayerColor | undefined)
        .filter(Boolean)
    );

    return (
      <div
        className="arnak-shell arnak-setup-backdrop"
        style={{ backgroundImage: `url(${ARNAK_DELUXE_ASSETS.tabletopBg})` }}
      >
        <div className="arnak-setup-topbar">
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="arnak-btn small ghost" onClick={handleExitToSetup}>
              <LogOut size={14} /> Leave Lobby
            </button>
          </div>
          <div className="arnak-setup-heading">
            <span className="arnak-heading-rule" />
            <span>EXPEDITION LOBBY</span>
            <span className="arnak-heading-rule" />
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="arnak-btn small ghost" onClick={handleCopyLink}>
              {linkCopyState === 'copied' ? <Check size={14} /> : <Link2 size={14} />}
              {linkCopyState === 'copied' ? 'Copied!' : linkCopyState === 'failed' ? 'Copy failed' : 'Invite Link'}
            </button>
          </div>
        </div>

        <div className="arnak-setup-stage arnak-folio">
          <div className="arnak-polaroid-col">
            <div className="arnak-polaroid">
              <div className="arnak-polaroid-pin" />
              <div className="arnak-polaroid-img">
                <TempleArt side={lobbySide(lan.lobby.settings)} />
              </div>
              <div className="arnak-polaroid-caption">
                <small>RESEARCH TRACK</small>
                <strong>{BOARD_SIDES[lobbySide(lan.lobby.settings)].name}</strong>
              </div>
            </div>
            <div className="arnak-polaroid-note">
              <h4>
                <Wifi size={14} style={{ verticalAlign: '-2px' }} /> Room {lan.roomId}
              </h4>
              <div>
                <strong>{lan.lobby.members.length}/4 Explorers</strong> ({lan.clientsCount} online).
              </div>
              <div style={{ marginTop: 6 }}>
                Each player controls their own camp, hand, and assistants in real time.
              </div>
            </div>
          </div>

          <div className="arnak-setup-body">
            {lan.error && (
              <div
                style={{
                  padding: '8px 12px',
                  borderRadius: 5,
                  background: 'rgba(180, 42, 30, 0.35)',
                  border: '1px solid #f08a7a',
                  color: '#ffe4df',
                  fontSize: 13,
                }}
              >
                {lan.error}
              </div>
            )}

            <div>
              <span className="arnak-field-label">Expedition Party</span>
              <div className="arnak-party-grid">
                {lan.lobby.members.map((m, idx) => {
                  const isMe = m.clientId === lan.clientId;
                  const c = colors[idx];
                  return (
                    <div key={m.clientId} className={`arnak-party-card ${isMe ? 'parch' : ''}`}>
                      <div
                        className="arnak-party-stripe"
                        style={{ background: PLAYER_COLOR_HEX[c] }}
                      />
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <ExpeditionTent color={c} active={m.ready} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          {isMe ? (
                            <LobbyNameInput name={m.name} onRename={(name) => void lan.updateMember({ name })} />
                          ) : (
                            <strong style={{ fontSize: 14 }}>{m.name}</strong>
                          )}
                          <div style={{ fontSize: 11, opacity: 0.8, marginTop: 3 }}>
                            {m.clientId === lan.lobby!.hostClientId && (
                              <Crown size={12} style={{ verticalAlign: '-2px', marginRight: 4 }} />
                            )}
                            {m.ready ? 'Ready' : 'Preparing'}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <BoardSidePicker
              value={lobbySide(lan.lobby.settings)}
              onPick={isHost ? (s) => void lan.updateSettings({ boardSide: s }) : undefined}
            />

            <div>
              <span className="arnak-field-label">Your Camp Color</span>
              <div style={{ display: 'flex', gap: 10 }}>
                {ALL_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`arnak-color-swatch ${myColor === c ? 'on' : ''}`}
                    style={{ background: PLAYER_COLOR_HEX[c] }}
                    disabled={takenColors.has(c)}
                    onClick={() => lan.updateMember({ meta: { color: c }, uniqueMetaKey: 'color' })}
                    title={c}
                  />
                ))}
              </div>
            </div>

            <div style={{ marginTop: 'auto', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              {me && (
                <button
                  type="button"
                  className={`arnak-btn ${me.ready ? 'ghost' : 'teal'}`}
                  onClick={() => lan.updateMember({ ready: !me.ready })}
                >
                  <Check size={14} /> {me.ready ? 'Unready' : 'Ready Up'}
                </button>
              )}
              {sharedBoard && <p style={{ margin: 0, flex: 1 }}>When everyone is in, start the game on the TV.</p>}
              {isHost && !sharedBoard && (
                <button
                  type="button"
                  className="arnak-btn emerald"
                  disabled={lan.lobby.members.length < 2}
                  onClick={handleStartLanGame}
                >
                  <Play size={14} /> Launch Expedition ({lan.lobby.members.length}P)
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="arnak-setup-footer">
          <span className="arnak-title" style={{ color: '#e7c273', fontSize: 13 }}>
            Lost Ruins of Arnak — LAN Expedition
          </span>
          <button type="button" className="arnak-btn small ghost" onClick={onBackHome}>
            <ArrowLeft size={14} /> Back to Hub
          </button>
        </div>
      </div>
    );
  }

  // === SETUP SCREEN ("CREATE AN EXPEDITION" — Steam ss_2 Style) ===
  if (!gameState) {
    const aiNames = ['Dr. Helena Vance', 'Lord Montague', 'Captain Renata'];
    const aiColors = ALL_COLORS.filter((c) => c !== aiHumanColor);

    return (
      <div
        className="arnak-shell arnak-setup-backdrop"
        style={{ backgroundImage: `url(${ARNAK_DELUXE_ASSETS.tabletopBg})` }}
      >
        {/* Top Header */}
        <header className="arnak-setup-topbar">
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="arnak-btn small ghost" onClick={() => setShowRules(true)}>
              <HelpCircle size={14} /> Guide
            </button>
            <a
              href={RULEBOOK_URL}
              target="_blank"
              rel="noreferrer"
              className="arnak-btn small ghost"
              style={{ textDecoration: 'none' }}
            >
              <BookOpen size={14} /> Rulebook
            </a>
          </div>

          <div className="arnak-setup-heading">
            <span className="arnak-heading-rule" />
            <span>CREATE AN EXPEDITION</span>
            <span className="arnak-heading-rule" />
          </div>

          <div style={{ textAlign: 'right' }}>
            <span
              className="arnak-title"
              style={{ fontSize: 13, color: '#e7c273', letterSpacing: '0.08em' }}
            >
              Lost Ruins of Arnak
            </span>
          </div>
        </header>

        {/* Main Expedition Folio */}
        <main className="arnak-setup-stage arnak-folio">
          {/* Left Pinned Polaroid + Expedition Notes */}
          <div className="arnak-polaroid-col">
            <div className="arnak-polaroid">
              <div className="arnak-polaroid-pin" />
              <div className="arnak-polaroid-img">
                <TempleArt side={boardChoice} />
              </div>
              <div className="arnak-polaroid-caption">
                <small>RESEARCH TRACK</small>
                <strong>{BOARD_SIDES[boardChoice].name}</strong>
              </div>
            </div>

            <div className="arnak-polaroid-note">
              <h4>Uncharted Island Expedition</h4>
              <div>
                Equip items &amp; ancient artifacts, explore hidden ruins, overcome legendary
                Guardians, and race up the {BOARD_SIDES[boardChoice].name} track across 5 rounds.
              </div>
              <div style={{ marginTop: 8, fontSize: 11.5, opacity: 0.85 }}>
                <strong>Base Set:</strong> 40 Items • 35 Artifacts • 16 Sites • 15 Guardians • 12
                Assistants
              </div>
            </div>
          </div>

          {/* Right Configuration Panel */}
          <div className="arnak-setup-body">
            {/* Segmented Mode Bar (ss_2 style) */}
            <div className="arnak-seg-tabs">
              <button
                type="button"
                className={`arnak-seg-tab ${setupMode === 'ai' ? 'active' : ''}`}
                onClick={() => setSetupMode('ai')}
              >
                <strong>
                  <Bot size={14} /> Play vs AI
                </strong>
                <span>1–3 AI Rivals</span>
              </button>
              <button
                type="button"
                className={`arnak-seg-tab ${setupMode === 'solo' ? 'active' : ''}`}
                onClick={() => setSetupMode('solo')}
              >
                <strong>
                  <Compass size={14} /> Solo Rival
                </strong>
                <span>Official Stack</span>
              </button>
              <button
                type="button"
                className={`arnak-seg-tab ${setupMode === 'local' ? 'active' : ''}`}
                onClick={() => setSetupMode('local')}
              >
                <strong>
                  <Users size={14} /> Pass &amp; Play
                </strong>
                <span>2–4 Local</span>
              </button>
              <button
                type="button"
                className={`arnak-seg-tab ${setupMode === 'lan' ? 'active' : ''}`}
                onClick={() => setSetupMode('lan')}
              >
                <strong>
                  <Wifi size={14} /> LAN Online
                </strong>
                <span>2–4 Network</span>
              </button>
            </div>

            <BoardSidePicker value={boardChoice} onPick={setBoardChoice} />

            {/* VS AI MODE */}
            {setupMode === 'ai' && (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                  <span className="arnak-field-label" style={{ margin: 0 }}>
                    Expedition Party
                  </span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {[1, 2, 3].map((n) => (
                      <button
                        key={n}
                        type="button"
                        className={`arnak-btn small ${aiOpponents === n ? 'primary' : 'ghost'}`}
                        onClick={() => setAiOpponents(n)}
                      >
                        {n} AI ({n + 1}P)
                      </button>
                    ))}
                  </div>
                </div>

                <div className="arnak-party-grid">
                  {/* Human card (parchment accent like ss_2!) */}
                  <div className="arnak-party-card parch">
                    <div
                      className="arnak-party-stripe"
                      style={{ background: PLAYER_COLOR_HEX[aiHumanColor] }}
                    />
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <ExpeditionTent color={aiHumanColor} active />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <span className="arnak-field-label" style={{ margin: '0 0 4px' }}>
                          Expedition Leader (You)
                        </span>
                        <input
                          className="arnak-input"
                          style={{ padding: '6px 9px' }}
                          value={aiHumanName}
                          onChange={(e) => setAiHumanName(e.target.value)}
                        />
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      {ALL_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          className={`arnak-color-swatch ${aiHumanColor === c ? 'on' : ''}`}
                          style={{ background: PLAYER_COLOR_HEX[c] }}
                          onClick={() => setAiHumanColor(c)}
                          title={c}
                        />
                      ))}
                    </div>
                  </div>

                  {/* AI Rival Cards */}
                  {Array.from({ length: aiOpponents }, (_, i) => (
                    <div key={i} className="arnak-party-card">
                      <div
                        className="arnak-party-stripe"
                        style={{ background: PLAYER_COLOR_HEX[aiColors[i]] }}
                      />
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <ExpeditionTent color={aiColors[i]} />
                        <div>
                          <div style={{ fontSize: 13.5, fontWeight: 700, color: '#fff3d6' }}>
                            {aiNames[i]}
                          </div>
                          <div style={{ fontSize: 11, color: '#d4b57e' }}>AI Archaeologist</div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="arnak-setup-action-bar">
                  <div style={{ flex: '1 1 320px' }}>
                    <SeedInputRow value={seedInput} onChange={setSeedInput} style={{ marginTop: 0 }} />
                  </div>
                  <button
                    type="button"
                    className="arnak-btn emerald"
                    style={{ minWidth: 230, padding: '13px 28px', fontSize: 15 }}
                    onClick={handleStartVsAi}
                  >
                    <Play size={16} /> Start Expedition
                  </button>
                </div>
              </>
            )}

            {/* SOLO RIVAL MODE */}
            {setupMode === 'solo' && (
              <>
                <p style={{ margin: 0, fontSize: 13, color: '#e6d3b1', lineHeight: 1.45 }}>
                  Face CGE's official 10-tile Rival Expedition! Choose how many aggressive Red
                  action tiles (0–5) are shuffled into the Rival's action stack.
                </p>

                <div className="arnak-party-grid">
                  <div className="arnak-party-card parch">
                    <div
                      className="arnak-party-stripe"
                      style={{ background: PLAYER_COLOR_HEX[soloColor] }}
                    />
                    <span className="arnak-field-label" style={{ margin: 0 }}>
                      Your Explorer
                    </span>
                    <input
                      className="arnak-input"
                      value={soloName}
                      onChange={(e) => setSoloName(e.target.value)}
                    />
                    <div style={{ display: 'flex', gap: 7 }}>
                      {ALL_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          className={`arnak-color-swatch ${soloColor === c ? 'on' : ''}`}
                          style={{ background: PLAYER_COLOR_HEX[c] }}
                          onClick={() => setSoloColor(c)}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="arnak-party-card">
                    <div className="arnak-party-stripe" style={{ background: '#8a94a0' }} />
                    <span className="arnak-field-label" style={{ margin: 0 }}>
                      Rival Difficulty ({soloDiff} Red Tiles)
                    </span>
                    <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 4 }}>
                      {[0, 1, 2, 3, 4, 5].map((d) => (
                        <button
                          key={d}
                          type="button"
                          className={`arnak-btn small ${soloDiff === d ? 'primary' : 'ghost'}`}
                          onClick={() => setSoloDiff(d)}
                        >
                          {d}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="arnak-setup-action-bar">
                  <div style={{ flex: '1 1 320px' }}>
                    <SeedInputRow value={seedInput} onChange={setSeedInput} style={{ marginTop: 0 }} />
                  </div>
                  <button
                    type="button"
                    className="arnak-btn emerald"
                    style={{ minWidth: 230, padding: '13px 28px', fontSize: 15 }}
                    onClick={handleStartSolo}
                  >
                    <Play size={16} /> Start Solo Expedition
                  </button>
                </div>
              </>
            )}

            {/* LOCAL PASS-AND-PLAY MODE */}
            {setupMode === 'local' && (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="arnak-field-label" style={{ margin: 0 }}>
                    Local Explorers
                  </span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {[2, 3, 4].map((n) => (
                      <button
                        key={n}
                        type="button"
                        className={`arnak-btn small ${localCount === n ? 'primary' : 'ghost'}`}
                        onClick={() => setLocalCount(n)}
                      >
                        {n} Players
                      </button>
                    ))}
                  </div>
                </div>

                <div className="arnak-party-grid">
                  {localPlayers.slice(0, localCount).map((lp, idx) => (
                    <div key={idx} className="arnak-party-card parch">
                      <div
                        className="arnak-party-stripe"
                        style={{ background: PLAYER_COLOR_HEX[lp.color] }}
                      />
                      <span className="arnak-field-label" style={{ margin: 0 }}>
                        Explorer {idx + 1}
                      </span>
                      <input
                        className="arnak-input"
                        value={lp.name}
                        onChange={(e) =>
                          setLocalPlayers((arr) =>
                            arr.map((x, j) => (j === idx ? { ...x, name: e.target.value } : x))
                          )
                        }
                      />
                      <div style={{ display: 'flex', gap: 6 }}>
                        {ALL_COLORS.map((c) => (
                          <button
                            key={c}
                            type="button"
                            className={`arnak-color-swatch ${lp.color === c ? 'on' : ''}`}
                            style={{ background: PLAYER_COLOR_HEX[c], width: 20, height: 20 }}
                            onClick={() =>
                              setLocalPlayers((arr) =>
                                arr.map((x, j) => (j === idx ? { ...x, color: c } : x))
                              )
                            }
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="arnak-setup-action-bar">
                  <div style={{ flex: '1 1 320px' }}>
                    <SeedInputRow value={seedInput} onChange={setSeedInput} style={{ marginTop: 0 }} />
                  </div>
                  <button
                    type="button"
                    className="arnak-btn emerald"
                    style={{ minWidth: 230, padding: '13px 28px', fontSize: 15 }}
                    onClick={handleStartLocal}
                  >
                    <Play size={16} /> Start Expedition
                  </button>
                </div>
              </>
            )}

            {/* LAN MULTIPLAYER MODE */}
            {setupMode === 'lan' && (
              <div
                className="arnak-lan-grid"
                style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, flex: 1 }}
              >
                <TvStartButton
                  className="arnak-tv-start"
                  onClick={() =>
                    void tv.openTvRoom((code) =>
                      lan.createLobby(code, 'Arnak Table', { boardSide: boardChoice }, { hostAsDisplay: true })
                    )
                  }
                />
                <div className="arnak-party-card">
                  <span className="arnak-field-label">Active LAN Rooms</span>
                  {activeRooms.length === 0 ? (
                    <p style={{ margin: 0, fontSize: 12.5, opacity: 0.78 }}>
                      No active Arnak rooms yet. Create one {isPhone ? 'above' : 'on the right'}!
                    </p>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {activeRooms.map((r) => (
                        <div
                          key={r.roomId}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            padding: '7px 9px',
                            background: 'rgba(255,255,255,0.06)',
                            borderRadius: 5,
                          }}
                        >
                          <div style={{ fontSize: 12 }}>
                            <strong>{r.roomId}</strong> •{' '}
                            {r.phase === 'lobby' ? 'Lobby' : `Round ${r.turn}`}
                          </div>
                          <button
                            type="button"
                            className="arnak-btn small teal"
                            onClick={() => handleJoinRoom(r.roomId)}
                          >
                            Join
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="arnak-party-card parch">
                  <span className="arnak-field-label">Host or Join Room</span>
                  <div>
                    <span className="arnak-field-label" style={{ marginBottom: 3 }}>
                      Your Name
                    </span>
                    <input
                      className="arnak-input"
                      value={lanName}
                      onChange={(e) => setLanName(e.target.value)}
                    />
                  </div>
                  <div>
                    <span className="arnak-field-label" style={{ marginBottom: 3 }}>
                      Room Code
                    </span>
                    <input
                      className="arnak-input"
                      style={{ textTransform: 'uppercase' }}
                      value={roomCodeInput}
                      onChange={(e) => setRoomCodeInput(e.target.value)}
                    />
                  </div>
                  {lan.error && (
                    <div style={{ color: '#8f1b14', fontSize: 12, fontWeight: 700 }}>{lan.error}</div>
                  )}
                  <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                    <button
                      type="button"
                      className="arnak-btn emerald small"
                      style={{ flex: 1 }}
                      onClick={() => {
                        tv.clearView();
                        void lan.createLobby(roomCodeInput, lanName, { boardSide: boardChoice });
                      }}
                    >
                      <Play size={13} /> Host ({sanitizeRoomCode(roomCodeInput)})
                    </button>
                    <button
                      type="button"
                      className="arnak-btn teal small"
                      onClick={() => handleJoinRoom(roomCodeInput)}
                    >
                      Join
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </main>

        {/* Bottom Footer */}
        <footer className="arnak-setup-footer">
          <div style={{ fontSize: 12, color: 'rgba(240, 224, 192, 0.72)' }}>
            Board Game Hub • Lost Ruins of Arnak Digital Tabletop
          </div>
          <button type="button" className="arnak-btn small ghost" onClick={onBackHome}>
            <ArrowLeft size={14} /> Back to Hub
          </button>
        </footer>

        {showRules && <RulesModal side={boardChoice} onClose={() => setShowRules(false)} />}
      </div>
    );
  }

  // === ACTIVE GAMEPLAY VIEW (Steam ss_0 & ss_1 Full-Viewport Table) ===
  const viewedPlayer = gameState.players[viewedPlayerIdx] ?? gameState.players[0];

  const canSeeHand = lan.roomId
    ? myPlayerIdx === viewedPlayerIdx
    : !viewedPlayer.isAi && viewedPlayerIdx === activeIdx;

  // Separate opponent HUD cards (top-left stack) from expanded viewed player card (bottom-left)
  const opponentIndices = gameState.players
    .map((_, idx) => idx)
    .filter((idx) => idx !== viewedPlayerIdx);

  // Build centered Steam status banner text
  const statusBannerText = gameState.gameOver
    ? 'EXPEDITION COMPLETE'
    : gameState.rivalTurn
    ? 'RIVAL EXPEDITION IS TAKING A TURN...'
    : gameState.pending && canAct
    ? pendingSummary(gameState.pending)
    : !canAct
    ? `${activePlayer!.name} IS PLANNING THEIR MOVE...`
    : gameState.turn.mainDone
    ? 'PLAY ANY FREE ACTIONS OR END YOUR TURN.'
    : 'TAKE 1 MAIN ACTION, FREE ACTIONS, OR PASS.';

  // Focus overlay helper props
  const focusHandUid = focusTarget?.kind === 'handCard' ? focusTarget.uid : null;
  const focusHandPlayErr =
    focusHandUid && canAct ? canPlayCard(gameState, activeIdx, focusHandUid, false) : 'Not your turn';
  const focusHandAltErr =
    focusHandUid && canAct ? canPlayCard(gameState, activeIdx, focusHandUid, true) : 'Unavailable';

  const focusSiteIdx = focusTarget?.kind === 'site' ? focusTarget.site : null;
  const focusSiteDigSpaces =
    focusSiteIdx !== null
      ? (boardTargets.spaces ?? []).filter((s) => s.site === focusSiteIdx).map((s) => s.space)
      : [];
  const focusSiteCanDiscover =
    focusSiteIdx !== null && (boardTargets.discover ?? []).includes(focusSiteIdx);
  const focusSiteCanOvercome =
    focusSiteIdx !== null && (boardTargets.guardians ?? []).includes(focusSiteIdx);

  const gameMenu = (
    <GameMenu
      theme="temple"
      lan={
        lan.roomId
          ? {
              roomId: lan.roomId,
              connected: lan.connected,
              clientsCount: lan.clientsCount,
              url: inviteUrl,
            }
          : null
      }
      seed={gameState.seed}
      actions={[
        ...(isHandheld
          ? []
          : [
              {
                id: 'cutscenes',
                label: 'Action Cutscenes',
                icon: <Swords size={15} />,
                badge: cutscenesEnabled ? 'ON' : 'OFF',
                keepOpen: true,
                onClick: toggleCutscenes,
              },
            ]),
        ...(isTv && gameState.gameOver
          ? [{ id: 'scores', label: 'Final Scores', icon: <Crown size={15} />, onClick: () => setScoresHidden(false) }]
          : []),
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
        {
          id: 'guide',
          label: 'Quick Guide & Rules',
          icon: <HelpCircle size={15} />,
          onClick: () => setShowRules(true),
        },
        {
          id: 'rulebook',
          label: 'Official Rulebook PDF',
          icon: <BookOpen size={15} />,
          href: RULEBOOK_URL,
        },
      ]}
      onNewGame={handleExitToSetup}
      newGameLabel={lan.roomId ? 'Leave room' : 'New game'}
      onBackHome={onBackHome}
    />
  );

  const phoneLayout = isPhone && !isTv;
  // Phones always show the player's own camp and hand; opponents open in a sheet from the top bar.
  const phoneMeIdx = myPlayerIdx ?? viewedPlayerIdx;
  const soleLocalHuman = gameState.players.filter((p) => !p.isAi).length === 1;
  const phoneCanSeeHand = lan.roomId
    ? myPlayerIdx !== null
    : !gameState.players[phoneMeIdx].isAi && (soleLocalHuman || phoneMeIdx === activeIdx);

  return (
    <div
      className={`arnak-shell ${isTv ? 'arnak-tv' : isPhone ? `arnak-phone${isHandheld ? ' is-handheld' : ''}` : 'arnak-game'}`}
    >
      <SetupStageToast setup={setupAnim} />

      {/* Lush Atmospheric Arnak Tabletop Backdrop */}
      <div className={`arnak-world-bg ${setupAnim.waveClass('board', 'slide')}`}>
        <img src={ARNAK_DELUXE_ASSETS.tabletopBg} alt="" aria-hidden="true" />
      </div>

      {toast && <div className="arnak-toast">{toast}</div>}

      {isTv && lan.roomId && (
        <ArnakTvTable
          gameType={ARNAK_GAME_ID}
          roomId={lan.roomId}
          connected={lan.connected}
          menu={gameMenu}
          showJoin={showJoin}
          onShowJoin={setShowJoin}
          state={gameState}
          freshSite={freshSite}
          waveClass={setupAnim.waveClass}
        />
      )}

      {phoneLayout && (
        <ArnakPhoneTable
          handheld={isHandheld}
          state={gameState}
          meIdx={phoneMeIdx}
          canAct={canAct}
          canSeeHand={phoneCanSeeHand}
          targets={boardTargets}
          freshSite={freshSite}
          relocateFrom={relocateFrom}
          moveGuardFrom={moveGuardFrom}
          board={boardHandlers}
          dispatch={dispatchAction}
          answer={handleAnswer}
          onStepBack={() => {
            setRelocateFrom(null);
            setMoveGuardFrom(null);
          }}
          onPayTravel={openAssistantTravel}
          covered={Boolean(payModal || openDrawer || showRules || needsSeatClaim)}
          menu={gameMenu}
          logOpen={openDrawer === 'journal'}
          onToggleLog={() => setOpenDrawer((d) => (d === 'journal' ? null : 'journal'))}
          onInspectPiles={() => setOpenDrawer('piles')}
          inspectCardId={phoneCardId}
          onInspectCard={setPhoneCardId}
          onShowScores={() => setScoresHidden(false)}
          waveClass={setupAnim.waveClass}
        />
      )}

      {!isPhone && !isTv && (
        <>
      {/* Slim Obsidian Top Status Bar (ss_0 & ss_1) */}
      <header className="arnak-topbar">
        <div className="arnak-topbar-left">
          <button
            type="button"
            className={`arnak-icon-btn ${openDrawer === 'journal' ? 'active' : ''}`}
            onClick={() => setOpenDrawer((d) => (d === 'journal' ? null : 'journal'))}
            title="Expedition Journal"
          >
            <MessageSquareText size={16} />
            <span className="arnak-icon-badge">{gameState.log.length}</span>
          </button>
          <button
            type="button"
            className={`arnak-icon-btn ${openDrawer === 'piles' ? 'active' : ''}`}
            onClick={() => setOpenDrawer((d) => (d === 'piles' ? null : 'piles'))}
            title="Decks, Play Area & Exiled Cards"
          >
            <Layers size={16} />
          </button>
          {gameState.turn.pool.length > 0 && (
            <div className="arnak-turn-pool" title="Available travel tokens for this turn">
              <span>Travel:</span>
              {gameState.turn.pool.map((ic, i) => (
                <TravelChip key={i} icon={ic} />
              ))}
            </div>
          )}
        </div>

        <div className={`arnak-status-banner ${gameState.pending && canAct ? 'urgent' : ''}`}>
          <span className="arnak-banner-glyph">⬦───</span>
          <span>{statusBannerText}</span>
          <span className="arnak-banner-glyph">───⬦</span>
        </div>

        <div className="arnak-topbar-right">
          <button
            type="button"
            className="arnak-icon-btn"
            onClick={() => setShowRules(true)}
            title="Quick Guide & Rules"
          >
            <BookOpen size={16} />
          </button>

          {gameMenu}
        </div>
      </header>

      {/* Main 3-Column Steam Tabletop Workspace */}
      <div className="arnak-table">
        {/* LEFT COLUMN: Opponents Stack (Top) + Expanded Active/Viewed Player Camp (Bottom) */}
        <aside className={`arnak-left-hud ${setupAnim.waveClass('player', 'slide')}`}>
          <div className="arnak-opponents-stack">
            {opponentIndices.map((idx) => (
              <PlayerHudCard
                key={gameState.players[idx].id}
                state={gameState}
                player={gameState.players[idx]}
                playerIdx={idx}
                isActive={idx === activeIdx && !gameState.rivalTurn}
                isViewing={false}
                expanded={false}
                interactive={false}
                onSelect={() => setViewedPlayerIdx(idx)}
                onAction={dispatchAction}
                onHover={handleHover}
              />
            ))}
            {gameState.rival && (
              <RivalHudCard
                state={gameState}
                onHover={handleHover}
              />
            )}
          </div>

          <PlayerHudCard
            state={gameState}
            player={viewedPlayer}
            playerIdx={viewedPlayerIdx}
            isActive={viewedPlayerIdx === activeIdx && !gameState.rivalTurn}
            isViewing={true}
            expanded={true}
            interactive={canAct && viewedPlayerIdx === activeIdx}
            onSelect={() => setViewedPlayerIdx(viewedPlayerIdx)}
            onAction={dispatchAction}
            onHover={handleHover}
          />
        </aside>

        {/* CENTER COLUMN: Market Row + Floating Island Sites + Bottom Fanned Hand */}
        <main className="arnak-center-col">
          <ArnakMarketRow
            state={gameState}
            targets={boardTargets}
            handlers={boardHandlers}
            setupClassName={setupAnim.waveClass('market', 'slide')}
            cardSetupClassName={setupAnim.waveClass('market', 'deal')}
            getCardSetupStyle={(slotIdx) => setupAnim.itemStyle('market', slotIdx, 65)}
          />

          <ArnakBoard
            state={gameState}
            targets={boardTargets}
            handlers={boardHandlers}
            freshSite={freshSite}
            setupClassName={setupAnim.waveClass('board', 'slide')}
          />

          {/* Bottom Fanned Hand Dock (ss_1!) */}
          <div className="arnak-hand-dock">
            {/* Draw Deck Stack */}
            <div
              className={`arnak-pile-stack ${setupAnim.waveClass('player', 'slide')}`}
              onClick={() => setOpenDrawer((d) => (d === 'piles' ? null : 'piles'))}
              title={`${viewedPlayer.name}'s Draw Deck (${viewedPlayer.deck.length} ${viewedPlayer.deck.length === 1 ? 'card' : 'cards'})`}
            >
              {viewedPlayer.deck.length > 0 && (
                <img src={CARD_BACK_URL} alt="Draw deck" draggable={false} />
              )}
              <span className="arnak-pile-label">Deck {viewedPlayer.deck.length}</span>
            </div>

            {/* Fanned Hand Cards (shared hub CardHandFan) */}
            {canSeeHand ? (
              <CardHandFan
                className="arnak-hand-fan"
                items={viewedPlayer.hand}
                getKey={(c) => c.uid}
                maxStepDeg={3.6}
                arcDepth={2.2}
                overlapPx={viewedPlayer.hand.length > 6 ? -14 : -10}
                isSelected={(c) => focusTarget?.kind === 'handCard' && focusTarget.uid === c.uid}
                isPlayable={(c) => {
                  const def = cardDef(c.id);
                  const playErr = canAct
                    ? canPlayCard(gameState, activeIdx, c.uid, false)
                    : 'Not your turn';
                  return !playErr || Boolean(def.passAlt);
                }}
                isDim={(c) => {
                  const def = cardDef(c.id);
                  const playErr = canAct
                    ? canPlayCard(gameState, activeIdx, c.uid, false)
                    : 'Not your turn';
                  return Boolean(playErr && !def.passAlt);
                }}
                getSlotClassName={() => setupAnim.waveClass('player', 'deal')}
                getSlotStyle={(_, idx) => setupAnim.itemStyle('player', idx, 70)}
                getCardClassName={(c) => {
                  const def = cardDef(c.id);
                  const playErr = canAct
                    ? canPlayCard(gameState, activeIdx, c.uid, false)
                    : 'Not your turn';
                  const isPlayable = !playErr || Boolean(def.passAlt);
                  return `arnak-fan-card ${isPlayable ? 'playable' : ''}`;
                }}
                empty={<div className="arnak-hand-hidden">No cards remaining in hand.</div>}
                renderItem={(c) => {
                  const def = cardDef(c.id);
                  return (
                    <button
                      type="button"
                      className="arnak-fan-card-btn"
                      onMouseEnter={() =>
                        setHovered({
                          img: cardImageUrl(c.id, viewedPlayer.color),
                          caption: `${def.name} — ${def.text}`,
                        })
                      }
                      onMouseLeave={() => setHovered(null)}
                      onClick={() => {
                        if (gameState.pending) return;
                        setFocusTarget({ kind: 'handCard', uid: c.uid });
                      }}
                    >
                      <img
                        src={cardImageUrl(c.id, viewedPlayer.color)}
                        alt={def.name}
                        draggable={false}
                      />
                    </button>
                  );
                }}
              />
            ) : (
              <div className="arnak-hand-fan">
                <div className="arnak-hand-hidden">
                  {viewedPlayer.name}'s hand ({viewedPlayer.hand.length}{' '}
                  {viewedPlayer.hand.length === 1 ? 'card' : 'cards'} hidden)
                </div>
              </div>
            )}

            {/* Played Cards Stack */}
            <div
              className={`arnak-pile-stack ${setupAnim.waveClass('player', 'slide')}`}
              onClick={() => setOpenDrawer((d) => (d === 'piles' ? null : 'piles'))}
              title={`Played this round (${viewedPlayer.play.length} ${viewedPlayer.play.length === 1 ? 'card' : 'cards'}) — click to inspect`}
            >
              {viewedPlayer.play.length > 0 ? (
                <img
                  src={cardImageUrl(
                    viewedPlayer.play[viewedPlayer.play.length - 1].id,
                    viewedPlayer.color
                  )}
                  alt="Played cards"
                  draggable={false}
                />
              ) : (
                <div
                  style={{
                    width: '100%',
                    height: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 10,
                    opacity: 0.45,
                  }}
                >
                  Played
                </div>
              )}
              <span className="arnak-pile-label">Play {viewedPlayer.play.length}</span>
            </div>
          </div>
        </main>

        {/* RIGHT COLUMN: Research Track + Assistants Dock + END TURN */}
        <aside className="arnak-right-col">
          <ArnakResearchTrack
            state={gameState}
            targets={boardTargets}
            handlers={boardHandlers}
            setupClassName={setupAnim.waveClass('tracks', 'drop')}
          />

          <SupplyAssistantsBox
            state={gameState}
            canPick={canAct && gameState.pending?.type === 'pickAssistant'}
            onPick={(idx) => handleAnswer({ kind: 'assistant', index: idx })}
            onHover={handleHover}
            setupClassName={setupAnim.waveClass('market', 'slide')}
            setupStyle={setupAnim.itemStyle('market', 6, 65)}
          />

          <div className={`arnak-controls-bar ${setupAnim.waveClass('player', 'slide')}`}>
            <button
              type="button"
              className="arnak-round-btn"
              onClick={() => setShowRules(true)}
              title="Quick Rules Reference"
            >
              <HelpCircle size={17} />
            </button>

            {gameState.gameOver ? (
              <button
                type="button"
                className="arnak-btn emerald arnak-endturn-btn"
                onClick={handleExitToSetup}
              >
                <RotateCcw size={15} /> New Match
              </button>
            ) : canAct && !gameState.pending ? (
              gameState.turn.mainDone ? (
                <button
                  type="button"
                  className="arnak-btn emerald arnak-endturn-btn"
                  onClick={() => dispatchAction({ t: 'endTurn' })}
                >
                  End Turn
                </button>
              ) : (
                <button
                  type="button"
                  className="arnak-btn primary arnak-endturn-btn"
                  onClick={() => dispatchAction({ t: 'pass' })}
                >
                  Pass Round {ROMAN[gameState.round - 1]}
                </button>
              )
            ) : (
              <button type="button" className="arnak-btn emerald arnak-endturn-btn" disabled>
                {gameState.pending ? 'Resolve Action' : 'Waiting...'}
              </button>
            )}
          </div>
        </aside>
      </div>

        </>
      )}

      {/* Seat Claim Modal (LAN mid-match join) */}
      {needsSeatClaim && (
        <TableDialog className="bgh-dialog-frame" maxWidth={480} label="Pass Device">
          <div className="arnak-modal arnak-folio" style={{ maxWidth: 480 }}>
            <h2 className="arnak-title" style={{ color: '#ffe6a8', margin: '0 0 8px' }}>
              Claim Your Expedition Seat
            </h2>
            <p style={{ margin: '0 0 14px', fontSize: 13.5, color: '#e6d3b1' }}>
              Select which explorer you control in room <strong>{lan.roomId}</strong>:
            </p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {gameState.players.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="arnak-btn primary"
                  onClick={() => lan.claimSeat(p.id, true)}
                >
                  <span className="arnak-dot" style={{ background: PLAYER_COLOR_HEX[p.color] }} />{' '}
                  {p.name}
                </button>
              ))}
            </div>
          </div>
        </TableDialog>
      )}

      {/* Pending Decision Banner / Folio Dialog */}
      {!phoneLayout && canAct && gameState.pending && activePlayer && (
        <PendingDecisionPanel
          state={gameState}
          player={activePlayer}
          onAnswer={handleAnswer}
          onOpenPayModal={openAssistantTravel}
          onHover={handleHover}
        />
      )}

      {/* Slide-out Drawers */}
      {openDrawer === 'journal' && (
        <JournalDrawer state={gameState} onClose={() => setOpenDrawer(null)} />
      )}
      {openDrawer === 'piles' && (
        <PilesDrawer
          state={gameState}
          player={isPhone ? gameState.players[phoneMeIdx] : viewedPlayer}
          onHover={handleHover}
          onClose={() => setOpenDrawer(null)}
          onInspectCard={isPhone ? setPhoneCardId : undefined}
        />
      )}

      {/* Floating Card / Tile Hover Inspector */}
      {hovered && !focusTarget && !payModal && (
        <div className="arnak-hover-preview">
          <img src={hovered.img} alt={hovered.caption || 'Preview'} />
          {hovered.caption && <p>{hovered.caption}</p>}
        </div>
      )}

      {/* Steam Celestial Focus Action Overlay (ss_3 & ss_4) */}
      {!phoneLayout && focusTarget && activePlayer && !payModal && (
        <FocusActionOverlay
          state={gameState}
          player={viewedPlayer}
          playerIdx={viewedPlayerIdx}
          canAct={canAct && viewedPlayerIdx === activeIdx}
          target={focusTarget}
          canPlayErr={focusHandPlayErr}
          canPassAltErr={focusHandAltErr}
          canBuySlot={
            focusTarget.kind === 'marketCard' &&
            (boardTargets.rowSlots ?? []).includes(focusTarget.slot)
          }
          onPlayCard={(uid, alt) => dispatchAction({ t: 'playCard', uid, alt })}
          onBuySlot={(slot) => boardHandlers.onRowSlot?.(slot)}
          onDigSite={triggerDigSpace}
          onDiscoverSite={triggerDiscoverSite}
          onOvercomeGuardian={triggerOvercomeGuardian}
          canDigSpaces={focusSiteDigSpaces}
          canDiscover={focusSiteCanDiscover}
          canOvercome={focusSiteCanOvercome}
          onClose={() => setFocusTarget(null)}
        />
      )}

      {/* Travel Payment Celestial Focus Overlay (ss_4) */}
      {payModal && activePlayer && (
        <PaymentModal
          state={gameState}
          player={activePlayer}
          req={payModal.req}
          onConfirm={payModal.onConfirm}
          onCancel={() => setPayModal(null)}
          onAction={dispatchAction}
          phone={phoneLayout}
        />
      )}

      {gameState.gameOver && !scoresHidden && (
        <ScoreModal
          state={gameState}
          onNewGame={handleExitToSetup}
          onBackHome={onBackHome}
          phone={phoneLayout}
          onViewBoard={isPhone || isTv ? () => setScoresHidden(true) : undefined}
        />
      )}

      {(() => {
        arnakHotkeyRef.current = (e: KeyboardEvent) => {
          if (isTv || isTypingInInput(e)) return;
          if (e.ctrlKey || e.metaKey || e.altKey) return;
          if (setupAnim.isAnimating || clashEvent || showHotkeys) return;
          const k = e.key.toLowerCase();
          if (e.key === '?' || k === '/') {
            e.preventDefault();
            setShowHotkeys(true);
            return;
          }
          if (k === 'c') {
            e.preventDefault();
            toggleCutscenes();
            return;
          }
          if (k === 'l') {
            e.preventDefault();
            setOpenDrawer((cur) => (cur === 'journal' ? null : 'journal'));
            return;
          }
          if (k === 'g') {
            e.preventDefault();
            setShowRules((v) => !v);
            return;
          }
          if (showRules || payModal || focusTarget) return;
          if (k === 'e' && canAct && gameState.turn.mainDone && !gameState.pending) {
            e.preventDefault();
            dispatchAction({ t: 'endTurn' });
            return;
          }
          if (/^[1-9]$/.test(k) && canSeeHand) {
            const card = viewedPlayer.hand[Number(k) - 1];
            if (card) {
              e.preventDefault();
              setFocusTarget({ kind: 'handCard', uid: card.uid });
            }
          }
        };
        return null;
      })()}

      {clashEvent && cutscenesEnabled && !gameState.gameOver && (
        <CombatCutsceneModal
          kicker={`LOST RUINS OF ARNAK · ${clashEvent.badge}`}
          title={clashEvent.title}
          subtitle={clashEvent.subtitle}
          accentColor={clashEvent.playerColor}
          peekBoard={clashPeek}
          onTogglePeek={() => setClashPeek((v) => !v)}
          onDisableCutscenes={() => setCutscenesEnabled(false)}
          onClose={() => {
            setClashEvent(null);
            setClashPeek(false);
          }}
          leftSide={{
            roleLabel: 'EXPEDITION LEADER',
            name: clashEvent.playerName,
            accentColor: clashEvent.playerColor,
            imageUrl: ARNAK_DELUXE_ASSETS.resources3d.compass,
            imageFit: 'contain',
            badgeText: `Round ${gameState.round}/5`,
          }}
          rightSide={{
            roleLabel:
              clashEvent.kind === 'guardian_awaken'
                ? 'SITE GUARDIAN'
                : clashEvent.kind === 'guardian_defeat'
                ? 'GUARDIAN ENCOUNTER'
                : 'ARNAK DISCOVERY',
            name: clashEvent.targetName,
            accentColor: clashEvent.kind === 'guardian_awaken' ? '#ef4444' : '#f59e0b',
            imageUrl: clashEvent.imgUrl,
            imageFit: 'contain',
            stamp: {
              text:
                clashEvent.kind === 'guardian_awaken'
                  ? 'AWAKENED!'
                  : clashEvent.kind === 'guardian_defeat'
                  ? 'OVERCOME!'
                  : 'CLAIMED',
              tone:
                clashEvent.kind === 'guardian_awaken'
                  ? 'destroyed'
                  : clashEvent.kind === 'guardian_defeat'
                  ? 'victory'
                  : 'gold',
            },
          }}
          centerBadge={{
            primary:
              clashEvent.kind === 'guardian_awaken'
                ? 'AWAKENS'
                : clashEvent.kind === 'guardian_defeat'
                ? 'DEFEATED'
                : 'DISCOVERED',
            secondary: `Round ${gameState.round}`,
            tone: clashEvent.kind === 'guardian_awaken' ? 'danger' : 'gold',
          }}
        />
      )}

      {showHotkeys && (
        <HotkeysGuideModal
          title="Lost Ruins of Arnak — Keyboard Hotkeys"
          subtitle={
            isTv
              ? 'Moves are made on the phones.'
              : 'Play cards, end turns, inspect the Journal, and toggle Discovery Cutscenes.'
          }
          accentColor="#f59e0b"
          shortcuts={isTv ? ARNAK_TV_HOTKEYS : ARNAK_HOTKEYS}
          onClose={() => setShowHotkeys(false)}
        />
      )}

      {showRules && <RulesModal side={gameState.boardSide ?? 'bird'} onClose={() => setShowRules(false)} />}
    </div>
  );
};
