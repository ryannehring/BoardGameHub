import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Crown,
  Eye,
  EyeOff,
  Film,
  Keyboard,
  ScrollText,
  Sparkles,
  Users,
  Wifi,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { copyTextToClipboard } from '../../hub/clipboard';
import { buildJackboxJoinUrl, buildRoomInviteUrl, generateRoomCode } from '../../hub/lanNetwork';
import { GameMenu } from '../../hub/GameMenu';
import { SeedInputRow } from '../../hub/SeedControls';
import { resolveGameSeed } from '../../hub/random';
import { TvLobby, TvStartButton, useTvHotkeys, useTvView } from '../../hub/tvRoom';
import { useLanRoom } from '../../hub/useLanRoom';
import { useSeedForOneGame } from '../../hub/useSeedForOneGame';
import { useIsPhone, useIsTouch } from '../../hub/useViewport';
import {
  SetupStageToast,
  useSetupChoreography,
  type SetupWave,
} from '../../hub/useSetupChoreography';
import { isTypingInInput, useCutscenesPreference } from '../../hub/useTabletopPreferences';
import {
  RebirthCutsceneModal,
  RebirthGuideModal,
  RebirthHotkeysModal,
  RebirthSpaceInspector,
  detectRebirthSpotlight,
  type RebirthCutsceneEvent,
} from './RebirthOverlays';
import { RebirthPhoneScores, RebirthPhoneTable, type RebirthSheet } from './RebirthPhone';
import { RebirthSeatClaim } from './RebirthSeatClaim';
import { RebirthTvTable } from './RebirthTv';
import { takeAiTurn } from './ai';
import {
  AID_TIES_ART,
  AID_TOWERS_ART,
  BOARD_ART,
  BOARD_ISLAND_ART,
  CLAN_META,
  CLANS,
  IRELAND_MISSION_BACK,
  SCOTLAND_MISSION_BACK,
  airshipArt,
  clanBoardArt,
  missionArt,
  tileArt,
  towerBonusArt,
} from './assets';
import { TOWER_BONUS_META, applyAction, createGame, legalHexesForTile, promptLine } from './engine';
import { MAPS, mapById } from './maps';
import {
  evaluateIrelandMission,
  evaluateScotlandMission,
  irelandMissionById,
  scotlandMissionById,
  tileLabel,
} from './missions';
import { REBIRTH_DELUXE_ASSETS } from './rebirthCutoutAssets';
import { publicLogLine } from './tvStatus';
import type { ClanId, MapId, RebirthAction, RebirthState, TileKind } from './types';
import './rebirth.css';

interface SeatConfig {
  name: string;
  clan: ClanId;
  ai: boolean;
}

interface ZoomModalData {
  title: string;
  subtitle?: string;
  image: string;
  gallery?: { id: string; label: string; image: string }[];
}

function defaultSeats(count: number): SeatConfig[] {
  return Array.from({ length: count }, (_, idx) => ({
    name: idx === 0 ? 'Clan Leader 1' : `Clan AI ${idx}`,
    clan: CLANS[idx] ?? 'orange',
    ai: idx > 0,
  }));
}

function randomRoomCode(): string {
  return generateRoomCode('RB');
}

const REBIRTH_SETUP_WAVES: readonly SetupWave[] = [
  {
    id: 'board',
    label: 'Unfurling the Scotland / Ireland Hex Map…',
    delayMs: 0,
  },
  {
    id: 'landmarks',
    label: 'Placing Cathedrals, Castles & Public Missions…',
    delayMs: 420,
  },
  {
    id: 'clans',
    label: 'Preparing Clan Scoreboard & Tile Supply…',
    delayMs: 960,
  },
  {
    id: 'tile',
    label: 'Drawing Opening Clan Tile…',
    delayMs: 1520,
  },
];

export const RebirthApp: React.FC<{
  initialRoomCode: string | null;
  onBackHome: () => void;
}> = ({ initialRoomCode, onBackHome }) => {
  const [setupMode, setSetupMode] = useState<'local' | 'lan'>(initialRoomCode ? 'lan' : 'local');
  const [mapId, setMapId] = useState<MapId>('scotland');
  const [playerCount, setPlayerCount] = useState(2);
  const [seats, setSeats] = useState<SeatConfig[]>(() => defaultSeats(2));
  const [seedInput, setSeedInput] = useState('');

  // Active game state
  const [game, setGame] = useState<RebirthState | null>(null);
  const [setupRunSeq, setSetupRunSeq] = useState<number>(0);
  const [selectedHandIdx, setSelectedHandIdx] = useState(0);
  const [showReserve, setShowReserve] = useState(false);
  const [seenSeat, setSeenSeat] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [zoom, setZoom] = useState<ZoomModalData | null>(null);
  const [zoomTab, setZoomTab] = useState<string | null>(null);

  // HD Zoom/Pan, Space Inspector, Cutscene Pop-up + Settings Toggle, and Keyboard Hotkeys
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } =
    useCutscenesPreference('rebirth');
  const [cutsceneEvent, setCutsceneEvent] = useState<RebirthCutsceneEvent | null>(null);
  const [cutscenePeekBoard, setCutscenePeekBoard] = useState<boolean>(false);
  const [actionToast, setActionToast] = useState<{ text: string; color: string } | null>(null);
  const [inspectedHexId, setInspectedHexId] = useState<string | null>(null);
  const [focusedHexId, setFocusedHexId] = useState<string | null>(null);
  const [showHotkeysModal, setShowHotkeysModal] = useState<boolean>(false);
  const [showGuideModal, setShowGuideModal] = useState<boolean>(false);
  const [menuToast, setMenuToast] = useState<string | null>(null);
  const [handTucked, setHandTucked] = useState<boolean>(false);
  const [scoresCollapsed, setScoresCollapsed] = useState<boolean>(false);
  const [activeEdgeDrawer, setActiveEdgeDrawer] = useState<RebirthSheet | null>(null);
  // Phones place in two steps: tap a space to preview it, then confirm.
  const isPhone = useIsPhone();
  const isTouch = useIsTouch();
  const tv = useTvView('rebirth', isPhone);
  const [showJoin, setShowJoin] = useState(false);
  const [phonePick, setPhonePick] = useState<string | null>(null);
  const [placementSeq, setPlacementSeq] = useState<number>(0);
  const [floatingPops, setFloatingPops] = useState<
    { id: number; hexId: string; text: string; color: string }[]
  >([]);
  const [boardZoom, setBoardZoom] = useState<number>(1);
  const [boardPan, setBoardPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState<boolean>(false);
  const boardFrameRef = useRef<HTMLDivElement | null>(null);
  const boardCanvasRef = useRef<HTMLDivElement | null>(null);
  const cameraRef = useRef({ zoom: 1, panX: 0, panY: 0 });
  cameraRef.current = { zoom: boardZoom, panX: boardPan.x, panY: boardPan.y };
  const panDragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
  } | null>(null);
  const prevGameRef = useRef<RebirthState | null>(null);
  const eventSeqRef = useRef<number>(1);

  const clampPan = useCallback((panX: number, panY: number, z: number) => {
    const vp = boardFrameRef.current;
    const canvas = boardCanvasRef.current;
    if (!vp || !canvas || z <= 1.001) return { x: 0, y: 0 };
    const maxX = Math.max(120, (canvas.offsetWidth * z - vp.clientWidth) / 2 + 160);
    const maxY = Math.max(120, (canvas.offsetHeight * z - vp.clientHeight) / 2 + 140);
    return {
      x: Math.max(-maxX, Math.min(maxX, panX)),
      y: Math.max(-maxY, Math.min(maxY, panY)),
    };
  }, []);

  const applyBoardZoom = useCallback(
    (rawZoom: number, clientX?: number, clientY?: number) => {
      const nextZ = Math.max(1, Math.min(2.8, Number(rawZoom.toFixed(2))));
      const { zoom: oldZ, panX, panY } = cameraRef.current;
      if (nextZ <= 1.001) {
        setBoardZoom(1);
        setBoardPan({ x: 0, y: 0 });
        return;
      }
      const el = boardFrameRef.current;
      if (el && clientX !== undefined && clientY !== undefined) {
        const rect = el.getBoundingClientRect();
        const mx = clientX - (rect.left + rect.width / 2);
        const my = clientY - (rect.top + rect.height / 2);
        const ratio = nextZ / oldZ;
        setBoardZoom(nextZ);
        setBoardPan(clampPan(mx - (mx - panX) * ratio, my - (my - panY) * ratio, nextZ));
      } else {
        const ratio = nextZ / oldZ;
        setBoardZoom(nextZ);
        setBoardPan(clampPan(panX * ratio, panY * ratio, nextZ));
      }
    },
    [clampPan]
  );

  // Ctrl+Wheel / trackpad pinch zoom on the Rebirth hex board
  const hasGame = Boolean(game);
  useEffect(() => {
    const el = boardFrameRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
      applyBoardZoom(cameraRef.current.zoom * factor, e.clientX, e.clientY);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [applyBoardZoom, hasGame]);

  // Right-click / middle-click drag pan when zoomed in
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      const drag = panDragRef.current;
      if (!drag?.active) return;
      setBoardPan(
        clampPan(
          drag.origPanX + (e.clientX - drag.startX),
          drag.origPanY + (e.clientY - drag.startY),
          cameraRef.current.zoom
        )
      );
    };
    const onUp = () => {
      if (!panDragRef.current?.active) return;
      panDragRef.current = null;
      setIsPanning(false);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [clampPan]);

  // LAN setup controls
  const [lanName, setLanName] = useState('Highlander');
  const [lanRoomInput, setLanRoomInput] = useState(initialRoomCode || '');
  const [lanAiBots, setLanAiBots] = useState(0);
  const [linkCopyState, setLinkCopyState] = useState<'copied' | 'failed' | null>(null);

  const onLanSync = useCallback((synced: RebirthState | null) => {
    setGame(synced);
  }, []);

  const lan = useLanRoom<RebirthState>({
    gameType: 'rebirth',
    initialRoomCode,
    maxPlayers: 4,
    spectatorAutoJoin: tv.openedAsScreen,
    setLocalState: setGame,
    onStateSync: onLanSync,
  });
  useSeedForOneGame(game, lan.roomId, setSeedInput);

  const isLan = Boolean(lan.roomId);
  const role = tv.roleIn(lan);

  // Staged tabletop setup waves: Hex Map -> Landmarks & Missions -> Clans & Supply -> Opening Tile
  const setupAnim = useSetupChoreography({
    matchKey: game ? `${game.seed ?? game.rngSeed}-${setupRunSeq}` : null,
    waves: REBIRTH_SETUP_WAVES,
    enabled: Boolean(
      game && !role.isHandheld && game.phase !== 'game-over' && game.lastPlacedHex === null && game.log.length <= 1
    ),
    settleDurationMs: 560,
  });

  // Escape / Space skips setup choreography (unless typing in a form field)
  useEffect(() => {
    if (!setupAnim.isAnimating || role.isTv) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' && e.key !== ' ') return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      setupAnim.skip();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setupAnim.isAnimating, setupAnim.skip, role.isTv]);

  const isLanHost = Boolean(isLan && lan.lobby && lan.lobby.hostClientId === lan.clientId);
  const myLanSeat = useMemo<number | null>(() => {
    if (!isLan || role.isTv || lan.controlledPlayerId == null) return null;
    const n = Number(lan.controlledPlayerId);
    return Number.isFinite(n) ? n : null;
  }, [isLan, role.isTv, lan.controlledPlayerId]);

  const activeSeat = game ? game.activePlayer : 0;
  const activePlayer = game ? game.players[activeSeat] : undefined;

  const canActLocally = useMemo(() => {
    if (!game || game.phase === 'game-over' || !activePlayer || setupAnim.isAnimating) return false;
    if (activePlayer.ai) return false;
    if (!isLan) return true;
    return myLanSeat === activeSeat;
  }, [game, activePlayer, isLan, myLanSeat, activeSeat, setupAnim.isAnimating]);

  const humanCount = useMemo(
    () => (game ? game.players.filter((p) => !p.ai).length : 0),
    [game]
  );

  // Privacy pass curtain ONLY in local multi-human hotseat
  const showCurtain = Boolean(
    game &&
      !isLan &&
      humanCount > 1 &&
      activePlayer &&
      !activePlayer.ai &&
      seenSeat !== activeSeat &&
      game.phase !== 'game-over'
  );

  const viewerSeat = useMemo<number>(() => {
    if (!game) return 0;
    if (isLan) return myLanSeat ?? -1;
    if (humanCount === 1) {
      const h = game.players.find((p) => !p.ai);
      return h ? h.id : 0;
    }
    return seenSeat ?? activeSeat;
  }, [game, isLan, myLanSeat, humanCount, seenSeat, activeSeat]);

  // Reset selected hand index when active player or hand changes
  useEffect(() => {
    setSelectedHandIdx(0);
    setShowReserve(false);
  }, [game?.activePlayer, game?.phase, game?.players[activeSeat]?.hand.length]);

  // Close zoom modal on Escape
  useEffect(() => {
    if (!zoom) return;
    setZoomTab(zoom.gallery?.[0]?.id ?? null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoom(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zoom]);

  // Detect major turn events (Castle seized/claimed, Settlement completed, Cathedral, Tower, Mission)
  useEffect(() => {
    const prev = prevGameRef.current;
    prevGameRef.current = game;
    if (!prev || !game) return;
    if (prev.mapId !== game.mapId || prev.players.length !== game.players.length) return;
    if (game.phase === 'game-over') {
      setCutsceneEvent(null);
      setCutscenePeekBoard(false);
      return;
    }

    if (prev.lastPlacedHex !== game.lastPlacedHex && game.lastPlacedHex) {
      setPlacementSeq((n) => n + 1);
      // Spawn floating on-board +VP callout right out of the placed hex!
      const actorIdx = prev.activePlayer;
      const actor = game.players[actorIdx];
      const delta = Math.max(0, (actor?.score ?? 0) - (prev.players[actorIdx]?.score ?? 0));
      if (delta > 0 && actor) {
        const popId = eventSeqRef.current++;
        const popHex = game.lastPlacedHex;
        setFloatingPops((cur) => [
          ...cur.slice(-4),
          {
            id: popId,
            hexId: popHex,
            text: `+${delta} VP`,
            color: CLAN_META[actor.clan].color,
          },
        ]);
        window.setTimeout(() => {
          setFloatingPops((cur) => cur.filter((p) => p.id !== popId));
        }, 1450);
      }
    }

    const spotlight = detectRebirthSpotlight(prev, game, eventSeqRef.current++);
    if (spotlight) {
      if (cutscenesEnabled && !role.isHandheld) {
        setCutsceneEvent(spotlight);
        setCutscenePeekBoard(false);
      } else {
        const actor = game.players[spotlight.actorSeat];
        setActionToast({
          text: `${spotlight.title}${spotlight.vpDelta > 0 ? ` (+${spotlight.vpDelta} VP)` : ''}`,
          color: actor ? CLAN_META[actor.clan].color : '#76c87a',
        });
      }
      return;
    }

    // For normal farm placements by AI or human, surface a crisp non-blocking corner toast
    if (prev.lastPlacedHex !== game.lastPlacedHex && game.log[0]) {
      const actor = game.players[prev.activePlayer];
      setActionToast({
        text: game.log[0],
        color: actor ? CLAN_META[actor.clan].color : '#76c87a',
      });
    }
  }, [game, cutscenesEnabled, role.isHandheld]);

  useEffect(() => {
    if (!actionToast) return;
    const t = window.setTimeout(() => setActionToast(null), 2600);
    return () => window.clearTimeout(t);
  }, [actionToast]);

  // AI turn driver (host-only in LAN; pauses during setup waves and active cutscene modals)
  useEffect(() => {
    if (!game || game.phase === 'game-over' || setupAnim.isAnimating || cutsceneEvent) return;
    if (isLan && !isLanHost) return;
    const p = game.players[game.activePlayer];
    if (!p?.ai) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const delay = reduced || game.players.every((x) => x.ai) ? 45 : 360;
    const timer = window.setTimeout(() => {
      const step = (cur: RebirthState): RebirthState => {
        const who = cur.players[cur.activePlayer];
        if (!who?.ai || cur.phase === 'game-over') return cur;
        try {
          return takeAiTurn(cur);
        } catch (err) {
          const next = structuredClone(cur);
          next.log = [err instanceof Error ? err.message : 'AI move failed.', ...next.log].slice(0, 60);
          return next;
        }
      };
      if (isLan) void lan.mutateShared(step);
      else setGame((cur) => (cur ? step(cur) : cur));
    }, delay);
    return () => window.clearTimeout(timer);
  }, [game, isLan, isLanHost, lan, setupAnim.isAnimating, cutsceneEvent]);

  const dispatch = useCallback(
    (action: RebirthAction) => {
      if (!game) return;
      if (isLan && !canActLocally) {
        setNote('Wait for your turn.');
        return;
      }
      try {
        const next = applyAction(game, action);
        setNote('');
        if (isLan) void lan.mutateShared((cur) => applyAction(cur, action));
        else setGame(next);
      } catch (err) {
        setNote(err instanceof Error ? err.message : 'Invalid placement.');
      }
    },
    [game, isLan, canActLocally, lan]
  );

  // Active tile being placed & its legal hexes
  const activeTileKind: TileKind | null = useMemo(() => {
    if (!game || !activePlayer || game.phase === 'game-over' || game.phase === 'pick-double-mission') {
      return null;
    }
    if (game.phase === 'place-bonus-tile') return game.bonusTileInHand;
    return activePlayer.hand[selectedHandIdx] ?? activePlayer.hand[0] ?? null;
  }, [game, activePlayer, selectedHandIdx]);

  const legalHexList = useMemo<string[]>(() => {
    if (!game || !canActLocally || !activeTileKind) return [];
    return legalHexesForTile(game, activeTileKind);
  }, [game, canActLocally, activeTileKind]);

  const legalHexSet = useMemo<Set<string>>(() => new Set(legalHexList), [legalHexList]);

  // Keep keyboard-focused hex synced to a legal hex when the player's turn / tile changes
  useEffect(() => {
    if (legalHexList.length === 0) {
      setFocusedHexId(null);
      return;
    }
    setFocusedHexId((curr) => (curr && legalHexSet.has(curr) ? curr : legalHexList[0] ?? null));
  }, [legalHexList, legalHexSet]);

  useEffect(() => {
    setPhonePick(null);
    setNote('');
  }, [game, activeTileKind, selectedHandIdx, isPhone]);

  const handleToggleCutscenes = useCallback(() => {
    const nextVal = !cutscenesEnabled;
    toggleCutscenes();
    if (!nextVal) {
      setCutsceneEvent(null);
      setCutscenePeekBoard(false);
    }
    setMenuToast(nextVal ? 'Cutscenes ON' : 'Cutscenes OFF');
    window.setTimeout(() => setMenuToast(null), 1600);
  }, [cutscenesEnabled, toggleCutscenes]);

  useTvHotkeys(role.isTv && hasGame, () => setShowJoin(true), {
    v: handleToggleCutscenes,
    g: () => setShowGuideModal(true),
    '?': () => setShowHotkeysModal(true),
  });

  // Comprehensive Keyboard-First Hotkeys (Arrows/Tab hex nav, Enter place, 1-8 pick, I inspect, P peek, C cutscenes, R reserve, +/-/0 zoom, ? guide, Esc cancel)
  useEffect(() => {
    if (!game || setupAnim.isAnimating) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingInInput(e)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const key = e.key;

      // Toggle Hotkeys Guide with '?' and Scoring & Tips Guide with 'G'
      if (key === '?' && !role.isTv) {
        e.preventDefault();
        setShowGuideModal(false);
        setShowHotkeysModal((v) => !v);
        return;
      }
      if ((key === 'g' || key === 'G') && !role.isTv) {
        e.preventDefault();
        setShowHotkeysModal(false);
        setShowGuideModal((v) => !v);
        return;
      }

      // Layered Escape dismissal
      if (key === 'Escape') {
        if (showGuideModal) {
          e.preventDefault();
          setShowGuideModal(false);
          return;
        }
        if (showHotkeysModal) {
          e.preventDefault();
          setShowHotkeysModal(false);
          return;
        }
        if (zoom) {
          e.preventDefault();
          setZoom(null);
          return;
        }
        if (cutsceneEvent) {
          e.preventDefault();
          if (cutscenePeekBoard) {
            setCutscenePeekBoard(false);
          } else {
            setCutsceneEvent(null);
          }
          return;
        }
        if (inspectedHexId) {
          e.preventDefault();
          setInspectedHexId(null);
          if (document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
          }
          return;
        }
        if (activeEdgeDrawer) {
          e.preventDefault();
          setActiveEdgeDrawer(null);
          return;
        }
        return;
      }

      // Cutscene modal shortcuts (P = Peek Board, Enter/Space = Continue)
      if (cutsceneEvent) {
        if (key === 'p' || key === 'P') {
          e.preventDefault();
          setCutscenePeekBoard((v) => !v);
          return;
        }
        if (key === 'Enter' || key === ' ') {
          e.preventDefault();
          setCutsceneEvent(null);
          setCutscenePeekBoard(false);
          return;
        }
        if (!cutscenePeekBoard) return;
      }

      if (role.isTv) return;

      // Privacy curtain quick confirm
      if (showCurtain && (key === 'Enter' || key === ' ')) {
        e.preventDefault();
        setSeenSeat(activeSeat);
        return;
      }

      if (showHotkeysModal || showGuideModal || zoom) return;

      // Camera Zoom shortcuts (+ / - / 0)
      if (key === '+' || key === '=') {
        e.preventDefault();
        applyBoardZoom(cameraRef.current.zoom * 1.25);
        return;
      }
      if (key === '-' || key === '_') {
        e.preventDefault();
        applyBoardZoom(cameraRef.current.zoom / 1.25);
        return;
      }
      if (key === '0') {
        e.preventDefault();
        applyBoardZoom(1);
        return;
      }

      // Toggle Cutscenes (C), Hand Tuck (H), Missions (M), Chronicle (L), Reserve Peek (R)
      if (key === 'c' || key === 'C') {
        e.preventDefault();
        handleToggleCutscenes();
        return;
      }
      if (key === 'h' || key === 'H') {
        e.preventDefault();
        setHandTucked((v) => !v);
        return;
      }
      if (key === 'm' || key === 'M') {
        e.preventDefault();
        setActiveEdgeDrawer((d) => (d === 'missions' ? null : 'missions'));
        return;
      }
      if (key === 'l' || key === 'L') {
        e.preventDefault();
        setActiveEdgeDrawer((d) => (d === 'log' ? null : 'log'));
        return;
      }
      if (key === 'r' || key === 'R') {
        e.preventDefault();
        setShowReserve((v) => !v);
        return;
      }

      // Inspect focused hex (I)
      if (key === 'i' || key === 'I') {
        if (focusedHexId) {
          e.preventDefault();
          setInspectedHexId((curr) => (curr === focusedHexId ? null : focusedHexId));
        }
        return;
      }

      if (!canActLocally) return;

      // Pick Ireland Double Mission via 1..8
      if (game.phase === 'pick-double-mission') {
        if (/^[1-8]$/.test(key)) {
          const pm = game.publicMissions[Number(key) - 1];
          if (
            pm &&
            pm.firstWinner !== activeSeat &&
            !pm.laterWinners.includes(activeSeat)
          ) {
            e.preventDefault();
            dispatch({ type: 'pick-double-mission', missionId: pm.missionId });
          }
        }
        return;
      }

      // Select Hand Tile (1..3 when Draw-3 Tower active)
      if (key === '1' || key === '2' || key === '3') {
        const idx = Number(key) - 1;
        if (activePlayer && idx < activePlayer.hand.length) {
          e.preventDefault();
          setSelectedHandIdx(idx);
        }
        return;
      }

      if (legalHexList.length === 0) return;

      // Tab / Shift+Tab cycles legal hexes cleanly
      if (key === 'Tab') {
        e.preventDefault();
        if (document.activeElement instanceof HTMLElement) {
          document.activeElement.blur();
        }
        const curIdx = focusedHexId ? legalHexList.indexOf(focusedHexId) : -1;
        const delta = e.shiftKey ? -1 : 1;
        const nextIdx = (curIdx + delta + legalHexList.length) % legalHexList.length;
        setFocusedHexId(legalHexList[nextIdx] ?? null);
        return;
      }

      // Spatial Arrow Key navigation across legal hexes using exact board xPct / yPct!
      if (
        key === 'ArrowUp' ||
        key === 'ArrowDown' ||
        key === 'ArrowLeft' ||
        key === 'ArrowRight'
      ) {
        e.preventDefault();
        if (document.activeElement instanceof HTMLElement) {
          document.activeElement.blur();
        }
        const curMap = mapById(game.mapId);
        const hexLookup = new Map(curMap.hexes.map((h) => [h.id, h]));
        const curHex = focusedHexId ? hexLookup.get(focusedHexId) : hexLookup.get(legalHexList[0]!);
        if (!curHex) return;

        const dirX = key === 'ArrowRight' ? 1 : key === 'ArrowLeft' ? -1 : 0;
        const dirY = key === 'ArrowDown' ? 1 : key === 'ArrowUp' ? -1 : 0;

        let bestId: string | null = null;
        let bestScore = Infinity;
        for (const candId of legalHexList) {
          if (candId === curHex.id) continue;
          const ch = hexLookup.get(candId);
          if (!ch) continue;
          const dx = ch.xPct - curHex.xPct;
          const dy = ch.yPct - curHex.yPct;
          const proj = dx * dirX + dy * dirY;
          if (proj <= 0.4) continue;
          const perp = Math.abs(dx * dirY - dy * dirX);
          const score = proj + perp * 2.1;
          if (score < bestScore) {
            bestScore = score;
            bestId = candId;
          }
        }
        if (bestId) {
          setFocusedHexId(bestId);
        } else {
          // Wrap cleanly if already at edge
          const curIdx = legalHexList.indexOf(curHex.id);
          const step = dirX > 0 || dirY > 0 ? 1 : -1;
          setFocusedHexId(
            legalHexList[(curIdx + step + legalHexList.length) % legalHexList.length] ?? null
          );
        }
        return;
      }

      // Enter / Space places the active tile on the focused legal hex!
      if ((key === 'Enter' || key === ' ') && focusedHexId && legalHexSet.has(focusedHexId)) {
        const activeEl = document.activeElement as HTMLElement | null;
        // Let focused sidebar/menu buttons handle their own Enter/Space, but never block map hex placement from a landmark button!
        if (
          activeEl &&
          activeEl.tagName === 'BUTTON' &&
          !activeEl.classList.contains('rb-hex-btn') &&
          !activeEl.classList.contains('rb-landmark')
        ) {
          return;
        }
        e.preventDefault();
        setInspectedHexId(null);
        dispatch({
          type: 'place-tile',
          hexId: focusedHexId,
          handIndex: selectedHandIdx,
        });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    game,
    setupAnim.isAnimating,
    role.isTv,
    showHotkeysModal,
    showGuideModal,
    zoom,
    cutsceneEvent,
    cutscenePeekBoard,
    inspectedHexId,
    activeEdgeDrawer,
    showCurtain,
    activeSeat,
    canActLocally,
    activePlayer,
    legalHexList,
    legalHexSet,
    focusedHexId,
    selectedHandIdx,
    applyBoardZoom,
    handleToggleCutscenes,
    dispatch,
  ]);

  function openAidGallery(curMap: MapId) {
    setZoom({
      title: 'Rebirth Reference & Boards',
      image: AID_TIES_ART,
      gallery: [
        { id: 'ties', label: 'Resolving Ties Aid', image: AID_TIES_ART },
        { id: 'towers', label: 'Ireland Tower Tiles Aid', image: AID_TOWERS_ART },
        { id: 'board', label: `${curMap === 'scotland' ? 'Scotland' : 'Ireland'} Full Board`, image: BOARD_ART[curMap] },
      ],
    });
  }

  function leaveLan() {
    tv.clearView();
    if (isLan) void lan.leaveRoom();
  }

  function startLocal() {
    tv.clearView();
    setSetupRunSeq((n) => n + 1);
    setSeenSeat(null);
    setNote('');
    setCutsceneEvent(null);
    setCutscenePeekBoard(false);
    setInspectedHexId(null);
    setActiveEdgeDrawer(null);
    setHandTucked(false);
    setFloatingPops([]);
    setBoardZoom(1);
    setBoardPan({ x: 0, y: 0 });
    prevGameRef.current = null;
    setGame(
      createGame({
        players: seats.slice(0, playerCount),
        mapId,
        seed: resolveGameSeed(seedInput),
      })
    );
  }

  async function handleCreateLan() {
    tv.clearView();
    const code = lanRoomInput.trim() || randomRoomCode();
    await lan.createLobby(code, lanName.trim() || 'Highlander', { mapId });
  }

  async function handleJoinLan() {
    if (!lanRoomInput.trim()) return;
    tv.clearView();
    await lan.joinRoom(lanRoomInput.trim(), lanName.trim() || 'Clan Leader');
  }

  async function handleStartLan() {
    if (!lan.lobby) return;
    const members = lan.lobby.members;
    const taken = new Set<ClanId>();
    const players: SeatConfig[] = [];
    const owners: Record<string, string> = {};

    members.forEach((m, idx) => {
      const chosen = m.meta?.clan as ClanId | undefined;
      const clan = chosen && !taken.has(chosen) ? chosen : CLANS.find((c) => !taken.has(c)) ?? 'orange';
      taken.add(clan);
      players.push({ name: m.name || `Clan ${idx + 1}`, clan, ai: false });
      owners[String(idx)] = m.clientId;
    });

    const bots = Math.min(lanAiBots, Math.max(0, 4 - players.length));
    for (let i = 0; i < bots; i++) {
      const clan = CLANS.find((c) => !taken.has(c));
      if (!clan) break;
      taken.add(clan);
      players.push({ name: `${CLAN_META[clan].name} AI`, clan, ai: true });
    }
    if (players.length < 2) {
      setNote('Rebirth requires 2–4 players (add a friend or an AI clan).');
      return;
    }

    const chosenMap = (lan.lobby.settings?.mapId as MapId | undefined) ?? mapId;
    const initial = createGame({ players, mapId: chosenMap, seed: resolveGameSeed(seedInput) });
    setSetupRunSeq((n) => n + 1);
    await lan.startGame(initial, owners);
  }

  async function copyInviteLink() {
    if (!lan.roomId) return;
    const ok = await copyTextToClipboard(buildRoomInviteUrl());
    setLinkCopyState(ok ? 'copied' : 'failed');
    window.setTimeout(() => setLinkCopyState(null), 2200);
  }

  // ==================== LAN LOBBY VIEW ====================
  if (isLan && lan.phase === 'lobby' && lan.lobby && !game) {
    const members = lan.lobby.members;
    const me = members.find((m) => m.clientId === lan.clientId);
    const myClan = (me?.meta?.clan as ClanId | undefined) ?? null;
    const takenByOthers = new Set<ClanId>(
      members
        .filter((m) => m.clientId !== lan.clientId)
        .map((m) => m.meta?.clan as ClanId | undefined)
        .filter((c): c is ClanId => Boolean(c))
    );
    const maxBots = Math.max(0, 4 - members.length);
    const effBots = Math.min(lanAiBots, maxBots);
    const totalSeats = members.length + effBots;
    const lobbyMap = (lan.lobby.settings?.mapId as MapId | undefined) ?? mapId;
    const allReady = members.every((m) => m.ready);

    if (role.isTv && lan.roomId) {
      const waiting = members.filter((m) => !m.ready).map((m) => m.name);
      return (
        <div className="rb rb-tv">
          <TvLobby
            gameType="rebirth"
            roomId={lan.roomId}
            lobby={lan.lobby}
            isHost={isLanHost}
            seats={4}
            minPlayers={Math.max(1, 2 - effBots)}
            error={note || lan.error}
            background={REBIRTH_DELUXE_ASSETS.celticSeaBg}
            describe={(m) => {
              const clan = m.meta?.clan as ClanId | undefined;
              return clan
                ? { image: tileArt(clan, 'back'), color: CLAN_META[clan].color, detail: CLAN_META[clan].name }
                : { detail: 'Choosing a clan' };
            }}
            blockedBy={waiting.length > 0 ? `Waiting for ${waiting.join(', ')} to be ready` : null}
            options={
              <div className="rb-tv-options">
                <div role="group" aria-label="Map">
                  <strong>Map</strong>
                  {(['scotland', 'ireland'] as const).filter((id) => isLanHost || id === lobbyMap).map((id) => (
                    <button
                      key={id}
                      type="button"
                      className={`bgh-tv-btn ${lobbyMap === id ? 'is-on' : ''}`}
                      aria-pressed={lobbyMap === id}
                      disabled={!isLanHost}
                      onClick={() => void lan.updateSettings({ ...lan.lobby?.settings, mapId: id })}
                    >
                      {MAPS[id].name}
                    </button>
                  ))}
                </div>
                {isLanHost ? (
                  <div role="group" aria-label="AI clans">
                    <strong>AI clans</strong>
                    {Array.from({ length: maxBots + 1 }, (_, n) => (
                      <button
                        key={n}
                        type="button"
                        className={`bgh-tv-btn ${effBots === n ? 'is-on' : ''}`}
                        aria-pressed={effBots === n}
                        onClick={() => setLanAiBots(n)}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            }
            onKick={(clientId) => void lan.kickMember(clientId)}
            onStart={() => void handleStartLan()}
            onLeave={leaveLan}
          />
        </div>
      );
    }

    return (
      <div
        className="rb"
        style={{ '--rb-tabletop-bg': `url(${REBIRTH_DELUXE_ASSETS.tabletopBg})` } as React.CSSProperties}
      >
        <header className="rb-top">
          <button
            type="button"
            className="rb-back"
            onClick={() => {
              leaveLan();
              onBackHome();
            }}
          >
            <ArrowLeft size={16} /> Hub
          </button>
          <div className="rb-top-title">
            <span className="rb-kicker">Rebirth · LAN Clan Hall</span>
            <h1>Room {lan.roomId}</h1>
          </div>
          <div className="rb-top-right">
            <button type="button" className="rb-btn rb-btn-sm" onClick={copyInviteLink}>
              {linkCopyState === 'copied' ? <Check size={14} /> : <Copy size={14} />}
              {linkCopyState === 'copied' ? 'Copied Link' : linkCopyState === 'failed' ? 'Copy failed' : 'Copy Invite Link'}
            </button>
            <span className={`rb-conn ${lan.connected ? 'is-ok' : ''}`}>
              <Wifi size={13} /> {lan.clientsCount} online
            </span>
          </div>
        </header>

        <div className={`rb-lobby-grid ${role.sharedBoard ? 'is-tv-room' : ''}`}>
          <section className="rb-card">
            {role.sharedBoard && me ? (
              <label className="rb-field">
                <span>Your Name</span>
                <input defaultValue={me.name} maxLength={18} onChange={(e) => void lan.updateMember({ name: e.target.value })} />
              </label>
            ) : null}
            <h2>Choose Your Clan</h2>
            <div className="rb-clan-grid">
              {CLANS.map((cid) => {
                const taken = takenByOthers.has(cid);
                const selected = myClan === cid;
                return (
                  <div
                    key={cid}
                    className={`rb-ccard ${selected ? 'is-selected' : ''} ${taken ? 'is-taken' : ''}`}
                    style={{ '--cc': CLAN_META[cid].color } as React.CSSProperties}
                    onClick={() => !taken && void lan.updateMember({ meta: { clan: cid } })}
                    role="button"
                    tabIndex={taken ? -1 : 0}
                  >
                    <img src={clanBoardArt(cid)} alt={CLAN_META[cid].name} className="rb-ccard-castle" />
                    <div className="rb-ccard-foot">
                      <img src={tileArt(cid, 'back')} alt="" className="rb-ccard-tok" />
                      <div>
                        <strong>{CLAN_META[cid].name}</strong>
                        <small>{CLAN_META[cid].shape} wooden tiles</small>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <aside className="rb-card rb-lobby-side">
            <h3>Clans Gathered ({totalSeats}/4)</h3>
            <div className="rb-member-list">
              {members.map((m) => {
                const c = m.meta?.clan as ClanId | undefined;
                return (
                  <div key={m.clientId} className="rb-member-row">
                    <div>
                      <strong>
                        {m.name} {m.clientId === lan.lobby?.hostClientId ? '👑' : ''}
                      </strong>
                      <small>{c ? CLAN_META[c].name : 'Choosing clan…'}</small>
                    </div>
                    <span className={`rb-pill ${m.ready ? 'is-ok' : ''}`}>
                      {m.ready ? 'Ready' : 'Waiting'}
                    </span>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              className={me?.ready ? 'rb-btn is-on' : 'rb-btn'}
              onClick={() => void lan.updateMember({ ready: !me?.ready })}
            >
              {me?.ready ? '✓ Ready — Cancel' : 'Mark Ready'}
            </button>

            {isLanHost && !role.sharedBoard ? (
              <div className="rb-host-box">
                <label className="rb-field">
                  <span>Map Side</span>
                  <select
                    value={lobbyMap}
                    onChange={(e) =>
                      void lan.updateSettings({ ...(lan.lobby?.settings ?? {}), mapId: e.target.value })
                    }
                  >
                    <option value="scotland">Scotland (Classic)</option>
                    <option value="ireland">Ireland (Advanced — Towers &amp; Public Missions)</option>
                  </select>
                </label>
                <label className="rb-field">
                  <span>AI Clans to Add</span>
                  <select value={effBots} onChange={(e) => setLanAiBots(Number(e.target.value))}>
                    {Array.from({ length: maxBots + 1 }, (_, n) => (
                      <option key={n} value={n}>
                        {n} AI {n === 1 ? 'clan' : 'clans'}
                      </option>
                    ))}
                  </select>
                </label>
                <SeedInputRow value={seedInput} onChange={setSeedInput} />
                <button
                  type="button"
                  className="rb-go"
                  disabled={totalSeats < 2 || (!allReady && members.length > 1)}
                  onClick={() => void handleStartLan()}
                >
                  Rebuild {lobbyMap === 'scotland' ? 'Scotland' : 'Ireland'} ({totalSeats}P)
                </button>
              </div>
            ) : (
              <p className="rb-muted">
                {role.sharedBoard ? 'Pick a clan and mark ready. The game starts from the TV.' : 'Waiting for host to begin…'}
              </p>
            )}
            {note || lan.error ? <p className="rb-err">{note || lan.error}</p> : null}
            <button type="button" className="rb-link" onClick={leaveLan}>
              Leave Room
            </button>
          </aside>
        </div>

        <ZoomModal data={zoom} activeTab={zoomTab} setActiveTab={setZoomTab} onClose={() => setZoom(null)} />
      </div>
    );
  }

  // ==================== SETUP / TITLE VIEW ====================
  if (!game) {
    const activeSeats = seats.slice(0, playerCount);
    const taken = new Set(activeSeats.map((s) => s.clan));
    const duplicate = taken.size !== activeSeats.length;

    return (
      <div
        className="rb"
        style={{ '--rb-tabletop-bg': `url(${REBIRTH_DELUXE_ASSETS.tabletopBg})` } as React.CSSProperties}
      >
        <header className="rb-top">
          <button type="button" className="rb-back" onClick={onBackHome}>
            <ArrowLeft size={16} /> Hub
          </button>
          <div className="rb-top-right">
            <button type="button" className="rb-btn rb-btn-sm" onClick={() => openAidGallery(mapId)}>
              <BookOpen size={14} /> Player Aids &amp; Boards
            </button>
          </div>
        </header>

        <div className="rb-setup-grid">
          <div className="rb-hero-col">
            <span className="rb-kicker">Reiner Knizia · Mighty Boards · 2–4 Players</span>
            <h1 className="rb-hero-title">Rebirth</h1>
            <p className="rb-hero-lede">
              Restore the ancient lands of Scotland and Ireland in harmony with nature. Draw one wooden tile each turn, chain lush Food and Energy Farms, compete for Castle majorities, and race for Cathedrals, Round Towers, and Missions.
            </p>

            <div className="rb-map-picker">
              {(['scotland', 'ireland'] as const).map((mid) => {
                const m = MAPS[mid];
                return (
                  <div
                    key={mid}
                    className={`rb-map-card ${mapId === mid ? 'is-on' : ''}`}
                  >
                    <button
                      type="button"
                      className="rb-map-card-trigger"
                      onClick={() => setMapId(mid)}
                    >
                      <div className="rb-map-thumb">
                        <img src={BOARD_ART[mid]} alt={m.name} />
                      </div>
                      <div className="rb-map-card-info">
                        <strong>{m.name}</strong>
                        <small>{m.subtitle}</small>
                      </div>
                    </button>
                    <button
                      type="button"
                      className="rb-zoom-fab"
                      aria-label={`Inspect ${m.name} board`}
                      onClick={() =>
                        setZoom({ title: `${m.name} Board`, subtitle: m.subtitle, image: BOARD_ART[mid] })
                      }
                    >
                      <ZoomIn size={13} />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rb-card rb-setup-panel">
            <div className="rb-mode-tabs">
              <button
                type="button"
                className={setupMode === 'local' ? 'rb-tab-btn is-on' : 'rb-tab-btn'}
                onClick={() => setSetupMode('local')}
              >
                <Users size={15} /> Local / vs AI
              </button>
              <button
                type="button"
                className={setupMode === 'lan' ? 'rb-tab-btn is-on' : 'rb-tab-btn'}
                onClick={() => setSetupMode('lan')}
              >
                <Wifi size={15} /> LAN Multiplayer (2–4P)
              </button>
            </div>

            {setupMode === 'local' ? (
              <>
                <div className="rb-chip-row rb-mb">
                  {[2, 3, 4].map((n) => (
                    <button
                      key={n}
                      type="button"
                      className={`rb-btn rb-btn-sm ${playerCount === n ? 'is-on' : ''}`}
                      onClick={() => {
                        setPlayerCount(n);
                        setSeats((cur) => {
                          const next = cur.slice(0, n);
                          while (next.length < n) next.push(defaultSeats(n)[next.length]!);
                          return next;
                        });
                      }}
                    >
                      {n} Players
                    </button>
                  ))}
                </div>

                <div className="rb-seats">
                  {activeSeats.map((row, idx) => (
                    <div
                      key={idx}
                      className="rb-seat-row"
                      style={{ '--cc': CLAN_META[row.clan].color } as React.CSSProperties}
                    >
                      <img src={tileArt(row.clan, 'back')} alt="" className="rb-seat-tok" />
                      <input
                        value={row.name}
                        aria-label={`Clan ${idx + 1} name`}
                        onChange={(e) =>
                          setSeats((cur) => cur.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)))
                        }
                      />
                      <select
                        value={row.clan}
                        aria-label={`Clan ${idx + 1} color`}
                        onChange={(e) =>
                          setSeats((cur) =>
                            cur.map((x, i) => (i === idx ? { ...x, clan: e.target.value as ClanId } : x))
                          )
                        }
                      >
                        {CLANS.map((c) => (
                          <option key={c} value={c} disabled={c !== row.clan && taken.has(c)}>
                            {CLAN_META[c].name} ({CLAN_META[c].shape})
                          </option>
                        ))}
                      </select>
                      <label className="rb-check">
                        <input
                          type="checkbox"
                          checked={row.ai}
                          onChange={(e) =>
                            setSeats((cur) => cur.map((x, i) => (i === idx ? { ...x, ai: e.target.checked } : x)))
                          }
                        />
                        AI
                      </label>
                    </div>
                  ))}
                </div>

                <SeedInputRow value={seedInput} onChange={setSeedInput} />
                <button type="button" className="rb-go" disabled={duplicate} onClick={startLocal}>
                  Begin Rebirth ({MAPS[mapId].name})
                </button>
                {duplicate ? <p className="rb-err">Each player must choose a distinct Clan.</p> : null}
              </>
            ) : (
              <div className="rb-lan-form">
                <p className="rb-muted">
                  Play Scotland or Ireland live over your local network with private tiles and private Cathedral missions on each player&apos;s own screen.
                </p>
                <label className="rb-field">
                  <span>Your Name</span>
                  <input value={lanName} onChange={(e) => setLanName(e.target.value)} />
                </label>
                <label className="rb-field">
                  <span>Room Code (optional when hosting)</span>
                  <input
                    value={lanRoomInput}
                    onChange={(e) => setLanRoomInput(e.target.value.toUpperCase())}
                    placeholder="e.g. RB42"
                  />
                </label>
                <div className="rb-chip-row">
                  <button type="button" className="rb-go" onClick={() => void handleCreateLan()}>
                    Create LAN Room
                  </button>
                  <button
                    type="button"
                    className="rb-btn"
                    disabled={!lanRoomInput.trim()}
                    onClick={() => void handleJoinLan()}
                  >
                    Join Room
                  </button>
                </div>
                <TvStartButton
                  onClick={() => void tv.openTvRoom((code) =>
                    lan.createLobby(code, 'Rebirth Table', { mapId }, { hostAsDisplay: true }))}
                />
                {lan.error ? <p className="rb-err">{lan.error}</p> : null}
              </div>
            )}
          </div>
        </div>

        <ZoomModal data={zoom} activeTab={zoomTab} setActiveTab={setZoomTab} onClose={() => setZoom(null)} />
      </div>
    );
  }

  // ==================== ACTIVE GAME VIEW ====================
  const map = mapById(game.mapId);
  const viewerPlayer = game.players[viewerSeat] ?? game.players[0]!;
  const needsSeat = isLan && myLanSeat == null && game.phase !== 'game-over';
  const inspectedHex = inspectedHexId
    ? map.hexes.find((h) => h.id === inspectedHexId) ?? null
    : null;
  const eventHighlightSet = new Set(
    cutsceneEvent && cutscenePeekBoard ? cutsceneEvent.highlightHexIds : []
  );

  const isLiveTable = game.phase !== 'game-over' && !showCurtain && !needsSeat;
  const hexById = new Map(map.hexes.map((h) => [h.id, h]));

  // In a room, only the player whose turn it is may read which tile they hold.
  const headline = isLan && game.phase !== 'game-over' && activeSeat !== myLanSeat
    ? `Waiting for ${activePlayer?.name}`
    : promptLine(game);

  // The shared prompt leads with the player's name; on a phone "your turn" needs no name.
  const phonePrompt = canActLocally
    ? promptLine(game).replace(`${activePlayer?.name}: `, humanCount > 1 && !isLan ? `${activePlayer?.name}: ` : '')
    : `Waiting for ${activePlayer?.name}`;

  const boardCanvas = (
    <div
      ref={boardCanvasRef}
      className={`rb-board-canvas is-organic-island ${isPanning ? 'is-panning' : ''} ${setupAnim.waveClass('board', 'slide')}`}
      style={{
        transform: isPhone || role.isTv
          ? undefined
          : `translate(${boardPan.x}px, ${boardPan.y}px) scale(${boardZoom})`,
      }}
    >
      <img
        src={BOARD_ISLAND_ART[game.mapId]}
        alt={map.name}
        className="rb-board-img is-island"
        draggable={false}
      />

      {/* Hex Interactive & Living Piece Layer */}
      <div className="rb-hex-layer">
        {map.hexes.map((hex, hexIdx) => {
          const placed = game.board[hex.id];
          const isLegal = legalHexSet.has(hex.id);
          const isLast = game.lastPlacedHex === hex.id;
          const isPicked = isPhone && phonePick === hex.id && isLegal;
          const isKbdFocus = focusedHexId === hex.id && isLegal && !(isPhone && isTouch);
          const isEventSpot = eventHighlightSet.has(hex.id);
          const isInspected = inspectedHexId === hex.id;
          const castleOwner = hex.terrain === 'castle' ? game.castleOwners[hex.id] : undefined;
          const cathStack = hex.terrain === 'cathedral' ? game.cathedralStacks[hex.id] : undefined;
          const towerBonus = hex.terrain === 'tower' ? game.towerBonuses[hex.id] : undefined;

          // Landmark Hexes (Castles, Cathedrals, Round Towers)
          if (hex.terrain === 'castle' || hex.terrain === 'cathedral' || hex.terrain === 'tower') {
            const castleColor =
              castleOwner != null ? CLAN_META[game.players[castleOwner]!.clan].color : undefined;
            return (
              <button
                key={hex.id}
                type="button"
                className={[
                  'rb-landmark',
                  `is-${hex.terrain}`,
                  castleOwner != null ? 'is-owned-castle' : '',
                  isInspected ? 'is-inspected' : '',
                  isEventSpot ? 'is-event-spot' : '',
                  setupAnim.waveClass('landmarks', 'drop'),
                ].join(' ')}
                style={{
                  left: `${hex.xPct}%`,
                  top: `${hex.yPct}%`,
                  width: `${map.hexRadiusPct}%`,
                  ...(castleColor ? ({ '--castle-cc': castleColor } as React.CSSProperties) : {}),
                  ...setupAnim.itemStyle('landmarks', hexIdx % 8, 45),
                }}
                onClick={() =>
                  setInspectedHexId((curr) => (curr === hex.id ? null : hex.id))
                }
                aria-label={`Inspect ${hex.name ?? hex.terrain}`}
                title={
                  hex.terrain === 'tower' && towerBonus
                    ? `${hex.name} — ${TOWER_BONUS_META[towerBonus].name}: ${TOWER_BONUS_META[towerBonus].detail} (Click to inspect)`
                    : `${hex.name ?? hex.terrain} (Click to inspect pieces & majority)`
                }
              >
                {castleOwner != null ? (
                  <img
                    key={`castle-${hex.id}-${castleOwner}`}
                    src={REBIRTH_DELUXE_ASSETS.castles[game.players[castleOwner]!.clan]}
                    alt={`${CLAN_META[game.players[castleOwner]!.clan].name} Castle`}
                    className="rb-castle-piece is-alive"
                  />
                ) : null}

                {cathStack && cathStack.length > 0 ? (
                  <div className="rb-cath-dots">
                    {cathStack.map((s) => (
                      <img
                        key={s}
                        src={REBIRTH_DELUXE_ASSETS.cathedrals[game.players[s]!.clan]}
                        alt={`${CLAN_META[game.players[s]!.clan].name} Cathedral`}
                        className="rb-cath-piece"
                      />
                    ))}
                  </div>
                ) : null}

                {towerBonus ? (
                  <div className="rb-tower-wrap">
                    <img
                      src={towerBonusArt(towerBonus)}
                      alt={TOWER_BONUS_META[towerBonus].name}
                      className="rb-tower-tile"
                    />
                    <div className="rb-cath-dots">
                      {game.players
                        .filter((p) => p.visitedTowers.includes(hex.id))
                        .map((p) => (
                          <span
                            key={p.id}
                            className="rb-cath-dot"
                            style={{ background: CLAN_META[p.clan].color }}
                          />
                        ))}
                    </div>
                  </div>
                ) : null}
              </button>
            );
          }

          // Playable & Occupied Terrain Hexes
          return (
            <button
              key={hex.id}
              type="button"
              className={[
                'rb-hex-btn',
                isLegal ? 'is-legal' : '',
                placed ? 'is-occupied' : '',
                isLast ? 'is-last' : '',
                isKbdFocus ? 'is-kbd-focus' : '',
                isPicked ? 'is-picked' : '',
                isEventSpot ? 'is-event-spot' : '',
                isInspected ? 'is-inspected' : '',
              ].join(' ')}
              style={{
                left: `${hex.xPct}%`,
                top: `${hex.yPct}%`,
                width: `${map.hexRadiusPct * 0.94}%`,
              }}
              disabled={!isLegal && !placed && !isPhone}
              onMouseEnter={() => {
                if (isLegal) setFocusedHexId(hex.id);
              }}
              onClick={() => {
                if (isLegal && isPhone) {
                  setInspectedHexId(null);
                  setNote('');
                  setActiveEdgeDrawer(null);
                  setFocusedHexId(hex.id);
                  setPhonePick(hex.id);
                } else if (isLegal) {
                  setInspectedHexId(null);
                  dispatch({
                    type: 'place-tile',
                    hexId: hex.id,
                    handIndex: selectedHandIdx,
                  });
                } else if (placed) {
                  setInspectedHexId((curr) => (curr === hex.id ? null : hex.id));
                } else if (canActLocally && activeTileKind) {
                  setPhonePick(null);
                  setNote(`${tileLabel(activeTileKind)} can’t go on that space. Tap a glowing one.`);
                } else {
                  setInspectedHexId((curr) => (curr === hex.id ? null : hex.id));
                }
              }}
              title={
                placed
                  ? placed.kind === 'blocked'
                    ? 'Blocked space (2P) — Click to inspect'
                    : `${game.players[placed.owner]?.name}: ${tileLabel(placed.kind)} — Click to inspect`
                  : `${hex.terrain.toUpperCase()}${hex.port ? ' (+1 Port/Offshore)' : ''}${hex.englishBorder ? ' (English Border)' : ''}`
              }
            >
              {placed ? (
                <>
                  {isLast ? (
                    <span
                      key={`rip-${hex.id}-${placementSeq}`}
                      className="rb-hex-ripple"
                      style={{ borderColor: CLAN_META[placed.clan].color }}
                      aria-hidden="true"
                    />
                  ) : null}
                  <img
                    key={isLast ? `drop-${hex.id}-${placementSeq}` : `tile-${hex.id}`}
                    src={tileArt(placed.clan, placed.kind === 'blocked' ? 'back' : placed.kind)}
                    alt={placed.kind}
                    className={`rb-placed-tile ${isLast ? 'is-dropping' : ''}`}
                  />
                </>
              ) : isLegal && activePlayer && activeTileKind ? (
                <span className="rb-legal-hex">
                  <svg
                    viewBox="0 0 100 112"
                    className="rb-legal-hex-svg"
                    aria-hidden="true"
                  >
                    <polygon
                      points="50,4 95,30 95,82 50,108 5,82 5,30"
                      className="rb-legal-hex-poly"
                    />
                  </svg>
                  <img
                    src={tileArt(activePlayer.clan, activeTileKind)}
                    alt=""
                    className="rb-hover-ghost"
                  />
                </span>
              ) : null}
            </button>
          );
        })}

        {/* Landmark names, big enough to read on a phone */}
        {isPhone
          ? map.hexes
              .filter((h) => h.name)
              .map((h) => (
                <span
                  key={`name-${h.id}`}
                  className={`rb-ph-landmark-name is-${h.terrain}`}
                  style={{ left: `${h.xPct}%`, top: `${h.yPct}%` }}
                  aria-hidden="true"
                >
                  {h.name!.replace(/ (Castle|Cathedral)$/, '').replace(/^Round Tower \((.+)\)$/, '$1')}
                </span>
              ))
          : null}

        {/* Floating On-Board +VP Score Callouts */}
        {floatingPops.map((pop) => {
          const h = hexById.get(pop.hexId);
          if (!h) return null;
          return (
            <div
              key={pop.id}
              className="rb-float-vp"
              style={{
                left: `${h.xPct}%`,
                top: `${h.yPct}%`,
                borderColor: pop.color,
                color: '#fefce8',
              }}
            >
              {pop.text}
            </div>
          );
        })}
      </div>
    </div>
  );

  const menu = (
    <GameMenu
      theme="forest"
      seed={game.seed ?? null}
      toastLabel={menuToast}
      lan={
        isLan
          ? {
              roomId: lan.roomId,
              connected: lan.connected,
              clientsCount: lan.clientsCount,
              url: role.inviteUrl,
            }
          : null
      }
      infoItems={[
        {
          id: 'map',
          label: `Map: ${map.name} (${game.players.length}P)`,
        },
      ]}
      actions={[
        ...(role.isHandheld ? [] : [{
          id: 'cutscenes',
          label: 'Event Cutscenes',
          icon: <Film size={15} />,
          badge: cutscenesEnabled ? 'ON' : 'OFF',
          keepOpen: true,
          onClick: handleToggleCutscenes,
        }]),
        {
          id: 'guide',
          label: 'Tips, Scoring & Aids',
          icon: <BookOpen size={15} />,
          badge: isTouch ? undefined : 'G',
          onClick: () => setShowGuideModal(true),
        },
        ...(isTouch
          ? []
          : [
              {
                id: 'hotkeys',
                label: 'Keyboard Hotkeys',
                icon: <Keyboard size={15} />,
                badge: '?',
                onClick: () => setShowHotkeysModal(true),
              },
            ]),
      ]}
      onNewGame={() => {
        leaveLan();
        setCutsceneEvent(null);
        setInspectedHexId(null);
        setGame(null);
      }}
      onBackHome={() => {
        leaveLan();
        onBackHome();
      }}
    />
  );

  const popups = (
    <>
      {/* Major Event Cutscene Pop-up (with Peek Board toggle & Settings OFF shortcut) */}
      {cutsceneEvent && (
        <RebirthCutsceneModal
          event={role.isTv ? { ...cutsceneEvent, details: cutsceneEvent.details.map(publicLogLine) } : cutsceneEvent}
          game={game}
          viewerSeat={viewerSeat}
          peekBoard={cutscenePeekBoard}
          onTogglePeek={() => setCutscenePeekBoard((v) => !v)}
          onDisableCutscenes={() => {
            setCutscenesEnabled(false);
            setMenuToast('Cutscenes OFF');
            window.setTimeout(() => setMenuToast(null), 1600);
          }}
          onClose={() => {
            setCutsceneEvent(null);
            setCutscenePeekBoard(false);
          }}
        />
      )}

      {showGuideModal && (
        <RebirthGuideModal
          mapId={game.mapId}
          onClose={() => setShowGuideModal(false)}
        />
      )}

      {showHotkeysModal && (
        <RebirthHotkeysModal tv={role.isTv} onClose={() => setShowHotkeysModal(false)} />
      )}

      <ZoomModal data={zoom} activeTab={zoomTab} setActiveTab={setZoomTab} onClose={() => setZoom(null)} />
    </>
  );

  const results = game.phase === 'game-over' ? (
    <FinalScorePanel
      game={game}
      onZoomMission={(id, title) => setZoom({ title, image: missionArt(id) })}
      onAgain={role.sharedBoard ? undefined : () => {
        leaveLan();
        setGame(null);
      }}
    />
  ) : null;

  if (role.isTv && lan.roomId) {
    return (
      <div className="rb rb-tv">
        <RebirthTvTable
          game={game}
          roomId={lan.roomId}
          connected={lan.connected}
          menu={menu}
          map={boardCanvas}
          results={results}
          showJoin={showJoin}
          onShowJoin={setShowJoin}
        />
        <SetupStageToast setup={setupAnim} />
        {popups}
      </div>
    );
  }

  return (
    <div
      className={`rb ${isLiveTable ? 'is-live-table' : ''}`}
      style={
        {
          '--rb-tabletop-bg': `url(${REBIRTH_DELUXE_ASSETS.tabletopBg})`,
          '--rb-sea-bg': `url(${REBIRTH_DELUXE_ASSETS.celticSeaBg})`,
        } as React.CSSProperties
      }
    >
      <SetupStageToast setup={setupAnim} />

      <header className="rb-top">
        {isPhone && game.phase !== 'game-over' && !needsSeat ? (
          <RebirthPhoneScores
            game={game}
            viewerSeat={viewerSeat}
            onOpen={() => {
              if (isLiveTable) setActiveEdgeDrawer((d) => (d === 'scores' ? null : 'scores'));
            }}
          />
        ) : (
          <div className="rb-top-title">
            <div className="rb-kicker-row">
              <span className="rb-kicker">Rebirth · {map.name}</span>
            </div>
            <h1>{headline}</h1>
          </div>
        )}

        <div className="rb-top-right">
          {!isPhone && (
            <button
              type="button"
              className={`rb-btn rb-btn-sm ${showGuideModal ? 'is-on' : ''}`}
              onClick={() => setShowGuideModal((v) => !v)}
              title="Toggle Scoring, Tips & Official Aids (G)"
            >
              <BookOpen size={14} /> <span className="rb-hide-sm">Tips &amp; Scoring</span>
            </button>
          )}
          {!isPhone && !isTouch && (
            <button
              type="button"
              className={`rb-btn rb-btn-sm ${showHotkeysModal ? 'is-on' : ''}`}
              onClick={() => setShowHotkeysModal((v) => !v)}
              title="Keyboard Hotkeys (?)"
            >
              <Keyboard size={14} /> <span className="rb-hide-sm">Hotkeys</span>
            </button>
          )}
          {menu}
        </div>
      </header>

      <div className="rb-play">
        {results ? results : needsSeat && lan.roomId ? (
          <RebirthSeatClaim
            game={game}
            seatOwners={lan.seatOwners}
            watchHref={isPhone ? undefined : buildJackboxJoinUrl({ gameType: 'rebirth', roomId: lan.roomId, view: 'screen' })}
            onClaim={(playerId) => void lan.claimSeat(playerId, true)}
          />
        ) : showCurtain && activePlayer ? (
          <div className="rb-curtain rb-card">
            <img src={clanBoardArt(activePlayer.clan)} alt={CLAN_META[activePlayer.clan].name} className="rb-curtain-img" />
            <span className="rb-kicker">Pass the table to</span>
            <h2 style={{ color: CLAN_META[activePlayer.clan].color }}>{activePlayer.name}</h2>
            <p className="rb-muted">{CLAN_META[activePlayer.clan].name}</p>
            <button type="button" className="rb-go" onClick={() => setSeenSeat(activeSeat)}>
              I&apos;m {activePlayer.name}
            </button>
          </div>
        ) : isPhone ? (
          <RebirthPhoneTable
            handheld={role.isHandheld}
            game={game}
            viewerSeat={viewerPlayer.id}
            canAct={canActLocally}
            prompt={phonePrompt}
            note={note}
            board={boardCanvas}
            legalHexList={legalHexList}
            tileKind={canActLocally ? activeTileKind : null}
            selectedHandIdx={selectedHandIdx}
            onSelectHand={setSelectedHandIdx}
            pick={phonePick && legalHexSet.has(phonePick) ? phonePick : null}
            onPick={setPhonePick}
            onPlace={(hexId) => dispatch({ type: 'place-tile', hexId, handIndex: selectedHandIdx })}
            onDouble={(missionId) => dispatch({ type: 'pick-double-mission', missionId })}
            onInspect={setInspectedHexId}
            onZoomArt={setZoom}
            onGuide={() => setShowGuideModal(true)}
            sheet={activeEdgeDrawer}
            setSheet={setActiveEdgeDrawer}
            peekHexIds={cutsceneEvent && cutscenePeekBoard ? cutsceneEvent.highlightHexIds : []}
          />
        ) : (
          <div className="rb-stage">
            {/* ===== FULL-BLEED INTERACTIVE TABLETOP VIEWPORT (100% SCREEN) ===== */}
            <div
              ref={boardFrameRef}
              className={`rb-map-viewport ${isPanning ? 'is-panning' : ''}`}
              onContextMenu={(e) => e.preventDefault()}
              onMouseDown={(e) => {
                const isBackdropLeftDrag =
                  e.button === 0 &&
                  boardZoom > 1.01 &&
                  !(e.target instanceof Element && e.target.closest('button'));
                if (e.button === 2 || e.button === 1 || isBackdropLeftDrag) {
                  e.preventDefault();
                  panDragRef.current = {
                    active: true,
                    startX: e.clientX,
                    startY: e.clientY,
                    origPanX: boardPan.x,
                    origPanY: boardPan.y,
                  };
                  setIsPanning(true);
                }
              }}
            >
              {boardCanvas}
            </div>

            {/* ===== TOP-CENTER FLOATING IRELAND DOUBLING BAR (ONLY WHEN PICKING x2 MISSION) ===== */}
            {game.mapId === 'ireland' && game.phase === 'pick-double-mission' && canActLocally ? (
              <section className="rb-floating-pm-picker">
                <div className="rb-floating-pm-head">
                  <span className="rb-kicker">
                    <Sparkles size={12} /> Choose a Public Mission for your ×2 Doubling Marker{isTouch ? '' : ' (Keys 1–8)'}
                  </span>
                  <button
                    type="button"
                    className="rb-btn rb-btn-xs"
                    onClick={() => dispatch({ type: 'pick-double-mission', missionId: null })}
                  >
                    Skip Doubling
                  </button>
                </div>
                <div className="rb-pm-row">
                  {game.publicMissions.map((pm, pmIdx) => {
                    const def = irelandMissionById(pm.missionId);
                    const canDouble =
                      pm.firstWinner !== activeSeat && !pm.laterWinners.includes(activeSeat);
                    return (
                      <div key={pm.missionId} className={`rb-pm-card ${canDouble ? 'is-pickable' : ''}`}>
                        <div className="rb-pm-img-wrap">
                          {canDouble ? (
                            <button
                              type="button"
                              className="rb-pm-pick-btn"
                              onClick={() =>
                                dispatch({ type: 'pick-double-mission', missionId: pm.missionId })
                              }
                              title={`Double ${def.title} (Key ${pmIdx + 1})`}
                            >
                              <img src={missionArt(pm.missionId)} alt={def.title} loading="lazy" />
                              <span className="rb-pm-keycap">{pmIdx + 1}</span>
                            </button>
                          ) : (
                            <img src={missionArt(pm.missionId)} alt={def.title} loading="lazy" />
                          )}
                          <button
                            type="button"
                            className="rb-zoom-fab"
                            aria-label={`Inspect ${def.title}`}
                            onClick={() =>
                              setZoom({
                                title: def.title,
                                subtitle: `First: ${def.firstPoints} VP · Later: ${def.laterPoints} VP — ${def.description}`,
                                image: missionArt(pm.missionId),
                              })
                            }
                          >
                            <ZoomIn size={11} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ) : null}

            {/* ===== TOP-LEFT FLOATING CAMERA CONTROLS & SPIRIT-ISLAND EDGE DRAWERS ===== */}
            <div className="rb-left-edge">
              <div className="rb-camera-pill">
                <button
                  type="button"
                  className="rb-cam-btn"
                  onClick={() => applyBoardZoom(boardZoom / 1.25)}
                  title="Zoom out (- or Ctrl+Scroll)"
                  aria-label="Zoom out"
                >
                  <ZoomOut size={13} />
                </button>
                <button
                  type="button"
                  className="rb-cam-pct"
                  onClick={() => applyBoardZoom(1)}
                  title="Reset zoom & pan to fit full board (0)"
                >
                  {Math.round(boardZoom * 100)}%
                </button>
                <button
                  type="button"
                  className="rb-cam-btn"
                  onClick={() => applyBoardZoom(boardZoom * 1.25)}
                  title="Zoom in (+ or Ctrl+Scroll)"
                  aria-label="Zoom in"
                >
                  <ZoomIn size={13} />
                </button>
                <button
                  type="button"
                  className="rb-cam-btn"
                  onClick={() => setShowGuideModal(true)}
                  title="Tips, Scoring & Official Board (G)"
                  aria-label="Tips, Scoring & Official Board"
                >
                  <BookOpen size={13} />
                </button>
              </div>

              <div className="rb-edge-rail-row">
                <div className="rb-edge-tabs">
                  <button
                    type="button"
                    className={`rb-edge-tab ${activeEdgeDrawer === 'missions' ? 'is-active' : ''}`}
                    onClick={() =>
                      setActiveEdgeDrawer((d) => (d === 'missions' ? null : 'missions'))
                    }
                    title="Missions Drawer (M)"
                  >
                    <Sparkles size={13} />
                    <span>
                      Missions (
                      {game.mapId === 'ireland'
                        ? `${game.publicMissions.length}+${viewerPlayer.privateMissions.length}`
                        : viewerPlayer.privateMissions.length}
                      )
                    </span>
                  </button>
                  <button
                    type="button"
                    className={`rb-edge-tab ${activeEdgeDrawer === 'clan' ? 'is-active' : ''}`}
                    onClick={() => setActiveEdgeDrawer((d) => (d === 'clan' ? null : 'clan'))}
                    title="Clan Board & Set-Aside Tiles"
                  >
                    <Crown size={13} />
                    <span>Clan Board ({viewerPlayer.clanBoardTiles.length})</span>
                  </button>
                  <button
                    type="button"
                    className={`rb-edge-tab ${activeEdgeDrawer === 'log' ? 'is-active' : ''}`}
                    onClick={() => setActiveEdgeDrawer((d) => (d === 'log' ? null : 'log'))}
                    title="Chronicle Log (L)"
                  >
                    <ScrollText size={13} />
                    <span>Chronicle ({game.log.length})</span>
                  </button>
                </div>

                {activeEdgeDrawer ? (
                  <div className="rb-edge-drawer">
                    <div className="rb-edge-drawer-head">
                      <span>
                        {activeEdgeDrawer === 'missions' &&
                          (game.mapId === 'ireland'
                            ? 'IRELAND PUBLIC & PRIVATE MISSIONS'
                            : 'YOUR PRIVATE MISSIONS')}
                        {activeEdgeDrawer === 'clan' && `${CLAN_META[viewerPlayer.clan].name.toUpperCase()} BOARD`}
                        {activeEdgeDrawer === 'log' && 'CHRONICLE OF REBIRTH'}
                      </span>
                      <button
                        type="button"
                        className="rb-cam-btn"
                        onClick={() => setActiveEdgeDrawer(null)}
                        aria-label="Close drawer"
                      >
                        <X size={13} />
                      </button>
                    </div>

                    {activeEdgeDrawer === 'missions' && (
                      <div className="rb-drawer-missions">
                        {game.mapId === 'ireland' && (
                          <div className="rb-drawer-section">
                            <span className="rb-kicker">
                              Public Missions ({game.publicMissions.length})
                            </span>
                            <div className="rb-drawer-pm-grid">
                              {game.publicMissions.map((pm, pmIdx) => {
                                const def = irelandMissionById(pm.missionId);
                                const canDouble =
                                  game.phase === 'pick-double-mission' &&
                                  canActLocally &&
                                  pm.firstWinner !== activeSeat &&
                                  !pm.laterWinners.includes(activeSeat);
                                return (
                                  <div
                                    key={pm.missionId}
                                    className={`rb-pm-card ${canDouble ? 'is-pickable' : ''}`}
                                  >
                                    <div className="rb-pm-img-wrap">
                                      {canDouble ? (
                                        <button
                                          type="button"
                                          className="rb-pm-pick-btn"
                                          onClick={() =>
                                            dispatch({ type: 'pick-double-mission', missionId: pm.missionId })
                                          }
                                        >
                                          <img src={missionArt(pm.missionId)} alt={def.title} loading="lazy" />
                                          <span className="rb-pm-keycap">{pmIdx + 1}</span>
                                        </button>
                                      ) : (
                                        <img src={missionArt(pm.missionId)} alt={def.title} loading="lazy" />
                                      )}
                                      <button
                                        type="button"
                                        className="rb-zoom-fab"
                                        aria-label={`Inspect ${def.title}`}
                                        onClick={() =>
                                          setZoom({
                                            title: def.title,
                                            subtitle: `First: ${def.firstPoints} VP · Later: ${def.laterPoints} VP — ${def.description}`,
                                            image: missionArt(pm.missionId),
                                          })
                                        }
                                      >
                                        <ZoomIn size={11} />
                                      </button>
                                    </div>
                                    <div className="rb-pm-markers">
                                      {pm.firstWinner != null ? (
                                        <span
                                          className="rb-pm-dot is-first"
                                          style={{ background: CLAN_META[game.players[pm.firstWinner]!.clan].color }}
                                        >
                                          {def.firstPoints}
                                        </span>
                                      ) : (
                                        <span className="rb-pm-dot is-open">{def.firstPoints}</span>
                                      )}
                                      {pm.laterWinners.map((s) => (
                                        <span
                                          key={s}
                                          className="rb-pm-dot"
                                          style={{ background: CLAN_META[game.players[s]!.clan].color }}
                                        >
                                          {def.laterPoints}
                                        </span>
                                      ))}
                                      {pm.doubledBy.map((s) => (
                                        <img
                                          key={`x2-${s}`}
                                          src={tileArt(game.players[s]!.clan, 'x2')}
                                          alt="x2"
                                          className="rb-pm-x2"
                                        />
                                      ))}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        <div className="rb-drawer-section">
                          <span className="rb-kicker">
                            Your Private Missions ({viewerPlayer.privateMissions.length})
                          </span>
                          {viewerPlayer.privateMissions.length === 0 ? (
                            <p className="rb-muted">
                              {game.mapId === 'scotland'
                                ? 'Place a tile adjacent to any Cathedral to draw a secret Mission Card.'
                                : 'Visit the Private Mission Round Tower to draw a secret bonus Mission.'}
                            </p>
                          ) : (
                            <div className="rb-priv-grid">
                              {viewerPlayer.privateMissions.map((mid, i) => {
                                const isScot = game.mapId === 'scotland';
                                const def = isScot ? scotlandMissionById(mid) : irelandMissionById(mid);
                                const met = isScot
                                  ? evaluateScotlandMission(game, viewerPlayer.id, mid)
                                  : evaluateIrelandMission(game, viewerPlayer.id, mid);
                                const pts = isScot
                                  ? scotlandMissionById(mid).points
                                  : irelandMissionById(mid).firstPoints;
                                return (
                                  <div key={`${mid}-${i}`} className={`rb-priv-card ${met ? 'is-met' : ''}`}>
                                    <div className="rb-priv-img-wrap">
                                      <img src={missionArt(mid)} alt={def.title} loading="lazy" />
                                      <button
                                        type="button"
                                        className="rb-zoom-fab"
                                        aria-label={`Inspect ${def.title}`}
                                        onClick={() =>
                                          setZoom({
                                            title: def.title,
                                            subtitle: `${pts} VP — ${def.description}`,
                                            image: missionArt(mid),
                                          })
                                        }
                                      >
                                        <ZoomIn size={11} />
                                      </button>
                                    </div>
                                    <span className="rb-priv-status">
                                      {met ? `✓ Met (+${pts})` : `Pending (${pts})`}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {activeEdgeDrawer === 'clan' && (
                      <div className="rb-drawer-clan">
                        <img
                          src={clanBoardArt(viewerPlayer.clan)}
                          alt={CLAN_META[viewerPlayer.clan].name}
                          className="rb-drawer-clan-img"
                          onClick={() =>
                            setZoom({
                              title: CLAN_META[viewerPlayer.clan].name,
                              image: clanBoardArt(viewerPlayer.clan),
                            })
                          }
                        />
                        <div className="rb-kicker">
                          Set-Aside Reserve Tiles ({viewerPlayer.clanBoardTiles.length})
                        </div>
                        {viewerPlayer.clanBoardTiles.length === 0 ? (
                          <p className="rb-muted">All Clan Board bonus tiles have been used.</p>
                        ) : (
                          <div className="rb-reserve-row">
                            {viewerPlayer.clanBoardTiles.map((k, i) => (
                              <img
                                key={i}
                                src={tileArt(viewerPlayer.clan, k)}
                                alt={tileLabel(k)}
                                title={tileLabel(k)}
                                className="rb-reserve-tok"
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {activeEdgeDrawer === 'log' && (
                      <div className="rb-log-lines">
                        {game.log.slice(0, 32).map((line, i) => (
                          <span key={`${i}-${line}`}>{line}</span>
                        ))}
                      </div>
                    )}
                  </div>
                ) : null}
              </div>
            </div>

            {/* ===== TOP-RIGHT CASTLES OF BURGUNDY / ARNAK VISUAL VP RACE & METRICS TRACK ===== */}
            <aside className={`rb-score-dock ${scoresCollapsed ? 'is-collapsed' : ''}`}>
              <div className="rb-score-dock-head">
                <span className="rb-kicker">
                  <Crown size={12} /> VP Race &amp; Clans
                </span>
                <button
                  type="button"
                  className="rb-cam-btn"
                  onClick={() => setScoresCollapsed((v) => !v)}
                  title={scoresCollapsed ? 'Expand VP Track' : 'Collapse VP Track'}
                  aria-label={scoresCollapsed ? 'Expand VP Track' : 'Collapse VP Track'}
                >
                  {scoresCollapsed ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
                </button>
              </div>
              {!scoresCollapsed && (() => {
                const maxScore = Math.max(0, ...game.players.map((p) => p.score));
                const trackScale =
                  maxScore < 45 ? 50 : maxScore < 95 ? 100 : maxScore < 145 ? 150 : Math.ceil((maxScore + 25) / 50) * 50;
                const ticks = [0, Math.round(trackScale * 0.25), Math.round(trackScale * 0.5), Math.round(trackScale * 0.75), trackScale];
                const startingSupply = game.players.length === 2 ? 33 : game.players.length === 3 ? 28 : 22;

                return (
                  <>
                    {/* Visual VP Race Track (Castles of Burgundy / Lost Ruins of Arnak style) */}
                    <div className="rb-vp-track" aria-label="Victory Point Race Track">
                      <div className="rb-vp-track-rail">
                        {ticks.map((tk) => (
                          <span
                            key={tk}
                            className={`rb-vp-tick ${tk === 100 || tk === 200 ? 'is-milestone' : ''}`}
                            style={{ left: `${(tk / trackScale) * 100}%` }}
                          >
                            <i>{tk}</i>
                          </span>
                        ))}
                        {game.players.map((p, idx) => {
                          const pct = Math.min(100, Math.max(0, (p.score / trackScale) * 100));
                          return (
                            <div
                              key={p.id}
                              className={`rb-vp-runner ${p.id === activeSeat ? 'is-active' : ''}`}
                              style={{
                                left: `${pct}%`,
                                zIndex: p.id === activeSeat ? 8 : 4 + idx,
                                borderColor: CLAN_META[p.clan].color,
                              }}
                              title={`${p.name}: ${p.score} VP`}
                            >
                              <img src={tileArt(p.clan, 'back')} alt={p.name} />
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Visual Clan Metric Cards (Sculpted Castle/Cathedral icons + Tile Supply Meter + Projected VP) */}
                    <div className="rb-clan-scores">
                      {game.players.map((p, pIdx) => {
                        const castles = Object.values(game.castleOwners).filter((o) => o === p.id).length;
                        const milestone = p.score >= 300 ? 300 : p.score >= 200 ? 200 : p.score >= 100 ? 100 : null;
                        const tilesLeft = p.supply.length + p.hand.length;
                        const supplyPct = Math.min(100, Math.max(0, (tilesLeft / startingSupply) * 100));
                        const metPrivateVp =
                          p.id === viewerPlayer.id
                            ? p.privateMissions.reduce((acc, mid) => {
                                const ok =
                                  game.mapId === 'scotland'
                                    ? evaluateScotlandMission(game, p.id, mid)
                                    : evaluateIrelandMission(game, p.id, mid);
                                if (!ok) return acc;
                                return (
                                  acc +
                                  (game.mapId === 'scotland'
                                    ? scotlandMissionById(mid).points
                                    : irelandMissionById(mid).firstPoints)
                                );
                              }, 0)
                            : 0;
                        const projectedVp = p.score + castles * 5 + metPrivateVp;

                        return (
                          <div
                            key={p.id}
                            className={`rb-srow rb-metric-card ${p.id === activeSeat ? 'is-turn' : ''} ${setupAnim.waveClass('clans', 'drop')}`}
                            style={{
                              ...({ '--cc': CLAN_META[p.clan].color } as React.CSSProperties),
                              ...setupAnim.itemStyle('clans', pIdx, 75),
                            }}
                          >
                            <div className="rb-metric-top">
                              <img src={tileArt(p.clan, 'back')} alt="" className="rb-srow-tok" />
                              <div className="rb-srow-info">
                                <strong>
                                  {p.name}
                                  {p.ai ? <span className="rb-tag">AI</span> : null}
                                </strong>
                                <div className="rb-metric-pieces">
                                  <span
                                    className="rb-piece-stat"
                                    title={`${castles} Castle${castles === 1 ? '' : 's'} controlled (+${castles * 5} VP at end)`}
                                  >
                                    <img
                                      src={REBIRTH_DELUXE_ASSETS.castles[p.clan]}
                                      alt="Castles"
                                      className="rb-mini-stat-icon"
                                    />
                                    <b>{castles}</b>
                                    {castles > 0 ? <em className="rb-bonus-tag">+{castles * 5}</em> : null}
                                  </span>
                                  <span
                                    className="rb-piece-stat"
                                    title={
                                      game.mapId === 'scotland'
                                        ? `${p.privateMissions.length} Cathedral Mission(s)`
                                        : `${p.visitedTowers.length} Round Tower(s) visited`
                                    }
                                  >
                                    <img
                                      src={
                                        game.mapId === 'scotland'
                                          ? REBIRTH_DELUXE_ASSETS.cathedrals[p.clan]
                                          : towerBonusArt('pts3')
                                      }
                                      alt={game.mapId === 'scotland' ? 'Cathedrals' : 'Towers'}
                                      className="rb-mini-stat-icon"
                                    />
                                    <b>
                                      {game.mapId === 'scotland'
                                        ? p.privateMissions.length
                                        : p.visitedTowers.length}
                                    </b>
                                  </span>
                                  {milestone ? (
                                    <img
                                      src={airshipArt(p.clan, milestone)}
                                      alt={`${milestone}+`}
                                      className="rb-airship-badge"
                                    />
                                  ) : null}
                                </div>
                              </div>
                              <div className="rb-srow-pts">
                                <b>{p.score}</b>
                                <span>
                                  {projectedVp > p.score ? `~${projectedVp}` : 'VP'}
                                </span>
                              </div>
                            </div>
                            {/* Visual Tile Supply Meter (Game Clock) */}
                            <div
                              className="rb-supply-meter"
                              title={`${tilesLeft} wooden tiles left in supply`}
                            >
                              <div className="rb-supply-bar">
                                <span
                                  className="rb-supply-fill"
                                  style={{
                                    width: `${supplyPct}%`,
                                    background: CLAN_META[p.clan].color,
                                  }}
                                />
                              </div>
                              <small>{tilesLeft}</small>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                );
              })()}
            </aside>

            {/* ===== BOTTOM-CENTER FLOATING ACTIVE TILE HAND TRAY (BATTLE-OF-HOTH / WOTR STYLE) ===== */}
            <div className={`rb-hand-dock ${handTucked ? 'is-tucked' : ''}`}>
              <div className="rb-hand-dock-bar">
                <button
                  type="button"
                  className="rb-tuck-btn"
                  onClick={() => setHandTucked((v) => !v)}
                  title="Tuck / Expand Tile Tray (H)"
                >
                  {handTucked ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                  {handTucked ? 'Hand' : 'Tuck'}
                </button>
                <span className="rb-hand-dock-title" style={{ color: CLAN_META[viewerPlayer.clan].color }}>
                  {canActLocally
                    ? `${viewerPlayer.name}'s Turn`
                    : activePlayer?.ai
                    ? `${activePlayer.name} Thinking…`
                    : `Waiting for ${activePlayer?.name}`}
                </span>
                <span className="rb-hand-dock-meta">
                  {viewerPlayer.supply.length} in supply
                </span>
                <button
                  type="button"
                  className="rb-btn rb-btn-xs"
                  onClick={() => setShowReserve((v) => !v)}
                  title="Peek private Clan Board reserve tiles (R)"
                >
                  {showReserve ? <EyeOff size={11} /> : <Eye size={11} />}
                  Reserve ({viewerPlayer.clanBoardTiles.length})
                </button>
              </div>

              {!handTucked && (
                <div className="rb-hand-dock-body">
                  {note ? <p className="rb-err" style={{ marginBottom: 4 }}>{note}</p> : null}

                  {game.phase === 'place-bonus-tile' && game.bonusTileInHand && activeSeat === viewerSeat ? (
                    <div className="rb-dock-tiles-row">
                      <div className="rb-hand-tile is-selected">
                        <img src={tileArt(viewerPlayer.clan, game.bonusTileInHand)} alt="" />
                        <span>Bonus: {tileLabel(game.bonusTileInHand)}</span>
                      </div>
                    </div>
                  ) : game.phase === 'pick-double-mission' && activeSeat === viewerSeat ? (
                    <div className="rb-dock-tiles-row">
                      <span className="rb-hint">Pick a Public Mission above{isTouch ? '' : ' (Keys 1–8)'} to place your ×2 marker!</span>
                      <button
                        type="button"
                        className="rb-btn rb-btn-sm"
                        onClick={() => dispatch({ type: 'pick-double-mission', missionId: null })}
                      >
                        Skip Doubling
                      </button>
                    </div>
                  ) : (
                    <div className={`rb-dock-tiles-row ${setupAnim.waveClass('tile', 'slide')}`}>
                      {viewerPlayer.hand.map((kind, idx) => (
                        <button
                          key={`${kind}-${idx}`}
                          type="button"
                          className={`rb-hand-tile ${selectedHandIdx === idx ? 'is-selected' : ''} ${setupAnim.waveClass('tile', 'deal')}`}
                          style={setupAnim.itemStyle('tile', idx, 80)}
                          onClick={() => setSelectedHandIdx(idx)}
                        >
                          {viewerPlayer.hand.length > 1 ? (
                            <span className="rb-tile-keycap">{idx + 1}</span>
                          ) : null}
                          <img src={tileArt(viewerPlayer.clan, kind)} alt={tileLabel(kind)} />
                          <span>{tileLabel(kind)}</span>
                        </button>
                      ))}
                      {showReserve && viewerPlayer.clanBoardTiles.length > 0 ? (
                        <div className="rb-dock-reserve-tray">
                          <span className="rb-kicker">Set Aside</span>
                          <div className="rb-reserve-row">
                            {viewerPlayer.clanBoardTiles.map((k, i) => (
                              <img
                                key={i}
                                src={tileArt(viewerPlayer.clan, k)}
                                alt={tileLabel(k)}
                                title={tileLabel(k)}
                                className="rb-reserve-tok"
                              />
                            ))}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Viewport-anchored Click-to-Inspect Hex / Landmark Pop-up (always visible above the fold!) */}
      {inspectedHex && (
        <RebirthSpaceInspector
          game={game}
          hex={inspectedHex}
          isLegal={legalHexSet.has(inspectedHex.id)}
          activeTileKind={canActLocally ? activeTileKind : null}
          onPlaceHere={() => {
            if (!legalHexSet.has(inspectedHex.id)) return;
            const targetId = inspectedHex.id;
            setInspectedHexId(null);
            dispatch({
              type: 'place-tile',
              hexId: targetId,
              handIndex: selectedHandIdx,
            });
          }}
          onClose={() => {
            setInspectedHexId(null);
            if (document.activeElement instanceof HTMLElement) {
              document.activeElement.blur();
            }
          }}
        />
      )}

      {/* Non-blocking streamlined toast (for normal placements or when Cutscenes = OFF) */}
      {actionToast && !cutsceneEvent && !role.isHandheld && (
        <div
          className="rb-event-toast"
          style={{ borderColor: actionToast.color }}
          role="status"
          aria-live="polite"
        >
          <span className="rb-event-toast-dot" style={{ background: actionToast.color }} />
          <span>{actionToast.text}</span>
        </div>
      )}

      {popups}
    </div>
  );
};

const FinalScorePanel: React.FC<{
  game: RebirthState;
  onZoomMission: (id: string, title: string) => void;
  onAgain?: () => void;
}> = ({ game, onZoomMission, onAgain }) => {
  const winnersNames = game.winners.map((s) => game.players[s]!.name).join(' & ');
  return (
    <div className="rb-card rb-final">
      <span className="rb-kicker">Rebirth · {MAPS[game.mapId].name} Complete</span>
      <h2>{winnersNames} Triumphs!</h2>

      <div className="rb-final-table">
        <div className="rb-final-row is-head">
          <span>Clan</span>
          <span>In-Game</span>
          <span>Inc. Sett.</span>
          <span>Castles</span>
          <span>Missions</span>
          <span>Total</span>
        </div>
        {game.finalScores.map((row, idx) => {
          const p = game.players[row.seat]!;
          const isWin = game.winners.includes(row.seat);
          return (
            <div key={row.seat} className={`rb-final-row ${isWin ? 'is-winner' : ''}`}>
              <span className="rb-final-who">
                <img src={tileArt(p.clan, 'back')} alt="" className="rb-srow-tok" />
                <b>
                  #{idx + 1} {p.name}
                </b>
              </span>
              <span>{row.duringGame}</span>
              <span>+{row.incompleteSettlements}</span>
              <span>+{row.castles}</span>
              <span>+{row.missions}</span>
              <b className="rb-final-tot">{row.total} VP</b>
            </div>
          );
        })}
      </div>

      {/* Reveal all players' Private Missions */}
      <div className="rb-final-missions">
        {game.finalScores.map((row) => {
          const p = game.players[row.seat]!;
          if (row.missionDetails.length === 0) return null;
          return (
            <div key={row.seat} className="rb-final-mgroup">
              <strong style={{ color: CLAN_META[p.clan].color }}>{p.name}&apos;s Revealed Missions</strong>
              <div className="rb-chip-row">
                {row.missionDetails.map((m, i) => (
                  <button
                    key={`${m.id}-${i}`}
                    type="button"
                    className={`rb-btn rb-btn-xs ${m.completed ? 'is-on' : ''}`}
                    onClick={() => onZoomMission(m.id, m.title)}
                  >
                    {m.completed ? '✓ ' : '✗ '}
                    {m.title} ({m.completed ? `+${m.points}` : '0'})
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {onAgain ? (
        <button type="button" className="rb-go" onClick={onAgain}>
          Play Again
        </button>
      ) : null}
    </div>
  );
};

const ZoomModal: React.FC<{
  data: ZoomModalData | null;
  activeTab: string | null;
  setActiveTab: (id: string) => void;
  onClose: () => void;
}> = ({ data, activeTab, setActiveTab, onClose }) => {
  if (!data) return null;
  const gItem = data.gallery?.find((g) => g.id === activeTab);
  const img = gItem ? gItem.image : data.image;
  const title = gItem ? gItem.label : data.title;
  return (
    <div className="rb-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label={title}>
      <div className="rb-modal-card" onClick={(e) => e.stopPropagation()}>
        <header className="rb-modal-head">
          <div>
            <h3>{title}</h3>
            {data.subtitle && !gItem ? <p>{data.subtitle}</p> : null}
          </div>
          <button type="button" className="rb-modal-close" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </header>
        {data.gallery ? (
          <div className="rb-modal-tabs">
            {data.gallery.map((g) => (
              <button
                key={g.id}
                type="button"
                className={activeTab === g.id ? 'rb-btn rb-btn-sm is-on' : 'rb-btn rb-btn-sm'}
                onClick={() => setActiveTab(g.id)}
              >
                {g.label}
              </button>
            ))}
          </div>
        ) : null}
        <div className="rb-modal-body">
          <img src={img} alt={title} className="rb-modal-img" />
        </div>
      </div>
    </div>
  );
};

export const _unusedBacks = { SCOTLAND_MISSION_BACK, IRELAND_MISSION_BACK };
