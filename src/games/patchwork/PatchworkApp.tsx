import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  BookOpen,
  Bot,
  Check,
  Clock,
  Film,
  FlipHorizontal2,
  Footprints,
  Info,
  Keyboard,
  Play,
  RotateCw,
  ScrollText,
  Sparkles,
  Trophy,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import { buildRoomInviteUrl, generateNumericRoomCode } from '../../hub/lanNetwork';
import {
  CombatCutsceneModal,
  HotkeysGuideModal,
  type CombatantPanelData,
  type HotkeySpec,
} from '../../hub/CombatCutsceneShell';
import { GameMenu } from '../../hub/GameMenu';
import { resolveGameSeed } from '../../hub/random';
import { SeedInputRow } from '../../hub/SeedControls';
import type { GameAppProps } from '../../hub/types';
import { useLanRoom } from '../../hub/useLanRoom';
import {
  SetupStageToast,
  useSetupChoreography,
  type SetupWave,
} from '../../hub/useSetupChoreography';
import {
  isTypingInInput,
  useCutscenesPreference,
} from '../../hub/useTabletopPreferences';
import { useIsPhone, useIsTouch } from '../../hub/useViewport';
import { chooseAiAction } from './ai';
import { AUTOMA_LEVELS, ROMAN } from './automa';
import { AutomaPanel } from './AutomaPanel';
import { automaCardFace, PATCHWORK_ASSETS } from './assets';
import {
  BONUS_7X7_POINTS,
  GRID_SIZE,
  PATCH_BY_ID,
  TRACK_LAST_SPACE,
} from './data';
import {
  applyAction,
  canPlaceCells,
  computeScoreBreakdown,
  createInitialState,
  getAdvancePreview,
  getAvailablePatches,
  getOpponentId,
  getScoreBreakdown,
  transformCells,
  type MovePreview,
} from './engine';
import { PatchTileArt } from './PatchTileArt';
import {
  PatchworkHelpCard,
  type HelpInspectTarget,
} from './PatchworkHelpCard';
import { QuiltBoard } from './QuiltBoard';
import { SpiralTimeBoard } from './SpiralTimeBoard';
import type {
  AiDifficulty,
  AutomaDeckKind,
  AutomaLevel,
  PatchworkAction,
  PatchworkEvent,
  PatchworkState,
  PlayerId,
} from './types';
import './patchwork.css';

const SETUP_WAVES: readonly SetupWave[] = [
  { id: 'boards', label: 'Unrolling linen quilt boards…', delayMs: 0 },
  { id: 'time', label: 'Placing 5 leather patches on spiral track…', delayMs: 260 },
  { id: 'market', label: 'Arranging 33 fabric patches around Neutral Spool…', delayMs: 540 },
];

const PATCHWORK_HOTKEYS: HotkeySpec[] = [
  { keys: ['1', '2', '3'], label: 'Select Patch #1, #2, or #3 from market' },
  { keys: ['A'], label: 'Advance ahead of opponent & collect buttons' },
  { keys: ['R'], label: 'Rotate selected patch 90° clockwise (or Right-Click)' },
  { keys: ['F'], label: 'Flip / mirror selected patch horizontally' },
  { keys: ['Arrows'], label: 'Move placement cursor on your 9×9 quilt' },
  { keys: ['Enter'], label: 'Stitch selected patch or 1×1 leather patch' },
  { keys: ['Esc'], label: 'Cancel placement or close dialog / drawer' },
  { keys: ['P'], label: 'Peek Board during a cutscene pop-up' },
  { keys: ['G'], label: 'Open Rules, Track & 33-Patch Catalog' },
  { keys: ['L'], label: 'Toggle Chronicle log drawer' },
  { keys: ['?'], label: 'Show Keyboard Hotkeys guide' },
];

type SetupMode = 'vs-ai' | 'local-2p' | 'lan' | 'ai-vs-ai';

export const PatchworkApp: React.FC<GameAppProps> = ({
  initialRoomCode,
  onBackHome,
}) => {
  // ─── Setup Screen State ────────────────────────────────────────────
  const [setupMode, setSetupMode] = useState<SetupMode>(
    initialRoomCode ? 'lan' : 'vs-ai'
  );
  const [p1Name, setP1Name] = useState('You');
  const [p2Name, setP2Name] = useState('Tailor Bot');
  const [p1Diff, setP1Diff] = useState<AiDifficulty>('master');
  const [p2Diff, setP2Diff] = useState<AiDifficulty>('master');
  // Solo vs AI only: replace the Casual/Master AI with the official Automa card deck.
  const [useAutoma, setUseAutoma] = useState(false);
  const [automaDeck, setAutomaDeck] = useState<AutomaDeckKind>('normal');
  const [automaLevel, setAutomaLevel] = useState<AutomaLevel>(1);
  const [startingPlayerId, setStartingPlayerId] = useState<PlayerId>('p1');
  const [seedInput, setSeedInput] = useState('');
  const [lanRoomCode, setLanRoomCode] = useState(
    initialRoomCode || generateNumericRoomCode('QUILT-', 100, 900)
  );
  const [lanPlayerName, setLanPlayerName] = useState('Tailor');

  // ─── Live Match State ──────────────────────────────────────────────
  const [gameState, setGameState] = useState<PatchworkState | null>(null);
  const [selectedCircleIdx, setSelectedCircleIdx] = useState<0 | 1 | 2 | null>(
    null
  );
  const [rotation, setRotation] = useState<0 | 1 | 2 | 3>(0);
  const [flipped, setFlipped] = useState(false);
  const [hoverCell, setHoverCell] = useState<{ row: number; col: number } | null>(
    null
  );
  const [hoveredMarketIdx, setHoveredMarketIdx] = useState<0 | 1 | 2 | null>(null);
  const [hoverAdvance, setHoverAdvance] = useState(false);
  const [focusedQuiltId, setFocusedQuiltId] = useState<PlayerId | null>(null);

  // ─── Phone & Touch ─────────────────────────────────────────────────
  // Phones show one view at a time above the patch dock: a quilt or the time track.
  const isPhone = useIsPhone();
  const isTouch = useIsTouch();
  const [phoneView, setPhoneView] = useState<'quilt' | 'track'>('quilt');

  // ─── Modals, Drawers, Cutscenes & Toasts ───────────────────────────
  const [helpTarget, setHelpTarget] = useState<HelpInspectTarget | null>(null);
  const [showHotkeys, setShowHotkeys] = useState(false);
  const [showChronicle, setShowChronicle] = useState(false);
  const [activeCutscene, setActiveCutscene] = useState<PatchworkEvent | null>(null);
  const [peekBoard, setPeekBoard] = useState(false);
  const [aiToast, setAiToast] = useState<string | null>(null);

  const lastSeenEventIdRef = useRef<number>(0);
  const aiToastTimerRef = useRef<number | null>(null);

  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } =
    useCutscenesPreference('patchwork');

  // ─── LAN Room Hook ─────────────────────────────────────────────────
  const lan = useLanRoom<PatchworkState>({
    gameType: 'patchwork',
    initialRoomCode,
    maxPlayers: 2,
    setLocalState: setGameState,
    onStateSync: (synced) => {
      if (synced) {
        setGameState(synced);
      } else {
        setGameState(null);
      }
    },
  });

  const isLanHost =
    !lan.roomId || lan.lobby?.hostClientId === lan.clientId;

  // ─── Setup Choreography ────────────────────────────────────────────
  const setupChoreo = useSetupChoreography({
    matchKey: gameState ? `${gameState.seed}-${gameState.playerOrder.join('')}` : null,
    waves: SETUP_WAVES,
    enabled: Boolean(gameState && gameState.turn === 1),
    settleDurationMs: 420,
  });

  // ─── Derived Match Values ──────────────────────────────────────────
  const actingPlayerId: PlayerId = useMemo(() => {
    if (!gameState) return 'p1';
    if (gameState.pendingPrompt) return gameState.pendingPrompt.playerId;
    return gameState.activePlayerId;
  }, [gameState]);

  const actingPlayer = gameState ? gameState.players[actingPlayerId] : null;

  const canActLocally = useMemo(() => {
    if (!gameState || gameState.phase !== 'playing') return false;
    if (!actingPlayer || actingPlayer.ai) return false;
    if (lan.roomId) {
      return lan.controlledPlayerId === actingPlayerId;
    }
    return true;
  }, [gameState, actingPlayer, lan.roomId, lan.controlledPlayerId, actingPlayerId]);

  // Which quilt is shown in the large primary workspace on the left?
  const primaryQuiltId: PlayerId = useMemo(() => {
    if (focusedQuiltId) return focusedQuiltId;
    if (!gameState) return 'p1';
    if (lan.roomId && (lan.controlledPlayerId === 'p1' || lan.controlledPlayerId === 'p2')) {
      return lan.controlledPlayerId;
    }
    // In Solo vs AI, keep the human's quilt pinned on the left so AI turns never hijack focus!
    if (!gameState.players.p1.ai && gameState.players.p2.ai) return 'p1';
    if (gameState.players.p1.ai && !gameState.players.p2.ai) return 'p2';
    return actingPlayerId;
  }, [focusedQuiltId, gameState, lan.roomId, lan.controlledPlayerId, actingPlayerId]);

  const secondaryQuiltId: PlayerId = getOpponentId(primaryQuiltId);

  const isPlacingLeather = Boolean(
    canActLocally &&
      gameState?.pendingPrompt?.kind === 'place-leather' &&
      gameState.pendingPrompt.playerId === actingPlayerId
  );

  const availablePatches = useMemo(() => {
    if (!gameState) return [];
    return getAvailablePatches(gameState, actingPlayerId);
  }, [gameState, actingPlayerId]);

  const advancePreview = useMemo(() => {
    if (!gameState) return null;
    return getAdvancePreview(gameState, actingPlayerId);
  }, [gameState, actingPlayerId]);

  const selectedAvailability = useMemo(() => {
    if (selectedCircleIdx === null) return null;
    return availablePatches.find((a) => a.circleIndex === selectedCircleIdx) ?? null;
  }, [selectedCircleIdx, availablePatches]);

  const selectedPatch = selectedAvailability?.patch ?? null;

  const transformedCells = useMemo(() => {
    if (!selectedPatch) return null;
    return transformCells(selectedPatch.cells, rotation, flipped);
  }, [selectedPatch, rotation, flipped]);

  // Bounding box of the patch as currently rotated / flipped (1×1 for a leather patch).
  const ghostSize = useMemo(() => {
    if (!transformedCells || transformedCells.length === 0) return { rows: 1, cols: 1 };
    return {
      rows: Math.max(...transformedCells.map(([r]) => r)) + 1,
      cols: Math.max(...transformedCells.map(([, c]) => c)) + 1,
    };
  }, [transformedCells]);

  // Top-left quilt square of the ghost. With a mouse or the arrow keys that is `hoverCell` itself.
  // On touch `hoverCell` is the square the player tapped: the patch is centred on it and kept on
  // the quilt, so Rotate / Flip spin it in place instead of swinging it around a corner.
  const placementCell = useMemo(() => {
    if (!hoverCell) return null;
    if (!isTouch) return hoverCell;
    const clampTo = (value: number, max: number) => Math.min(Math.max(0, max), Math.max(0, value));
    return {
      row: clampTo(
        hoverCell.row - Math.floor((ghostSize.rows - 1) / 2),
        GRID_SIZE - ghostSize.rows
      ),
      col: clampTo(
        hoverCell.col - Math.floor((ghostSize.cols - 1) / 2),
        GRID_SIZE - ghostSize.cols
      ),
    };
  }, [hoverCell, isTouch, ghostSize]);

  // Can the ghost be stitched where it currently sits? (Drives the touch Stitch button.)
  const placementValid = useMemo(() => {
    if (!gameState || !canActLocally || !placementCell) return false;
    const grid = gameState.players[actingPlayerId].grid;
    if (isPlacingLeather) {
      return grid[placementCell.row]?.[placementCell.col] === null;
    }
    if (selectedCircleIdx !== null && transformedCells) {
      return canPlaceCells(grid, transformedCells, placementCell.row, placementCell.col);
    }
    return false;
  }, [
    gameState,
    canActLocally,
    placementCell,
    actingPlayerId,
    isPlacingLeather,
    selectedCircleIdx,
    transformedCells,
  ]);

  // Spiral Time Board hovered move preview
  const spiralPreview: MovePreview | null = useMemo(() => {
    if (!gameState || gameState.phase !== 'playing' || !canActLocally) return null;
    if (isPlacingLeather) return null;
    if (hoverAdvance && advancePreview) return advancePreview;
    if (hoveredMarketIdx !== null) {
      const av = availablePatches.find((a) => a.circleIndex === hoveredMarketIdx);
      return av ? av.preview : null;
    }
    if (selectedAvailability) return selectedAvailability.preview;
    return null;
  }, [
    gameState,
    canActLocally,
    isPlacingLeather,
    hoverAdvance,
    advancePreview,
    hoveredMarketIdx,
    availablePatches,
    selectedAvailability,
  ]);

  // ─── Dispatch Helper (Local + LAN) ─────────────────────────────────
  const dispatchAction = useCallback(
    (action: PatchworkAction) => {
      const run = (prev: PatchworkState | null): PatchworkState | null => {
        if (!prev) return prev;
        return applyAction(prev, action);
      };
      if (lan.roomId) {
        lan.mutateShared((prev) => applyAction(prev, action));
      } else {
        setGameState(run);
      }
      setSelectedCircleIdx(null);
      setRotation(0);
      setFlipped(false);
      setHoverCell(null);
      setHoverAdvance(false);
      setHoveredMarketIdx(null);
    },
    [lan]
  );

  // Clear local placement selection when turn or pending prompt changes
  useEffect(() => {
    setSelectedCircleIdx(null);
    setRotation(0);
    setFlipped(false);
    setHoverCell(null);
  }, [gameState?.turn, gameState?.pendingPrompt?.kind, gameState?.activePlayerId]);

  // Phones show one view at a time: when the local player claims a 1×1 leather patch, bring
  // their own quilt forward so the prompt and the squares it refers to are on the same screen.
  useEffect(() => {
    if (!isPhone || !isPlacingLeather) return;
    setFocusedQuiltId(actingPlayerId);
    setPhoneView('quilt');
  }, [isPhone, isPlacingLeather, actingPlayerId]);

  // Hot-seat on one phone: when the turn passes to the other human, their quilt becomes the
  // one behind the quilt tab (a desktop shows both quilts at once, a phone only one).
  const isPhoneHotSeat = Boolean(
    isPhone &&
      gameState &&
      gameState.phase === 'playing' &&
      !lan.roomId &&
      !gameState.players.p1.ai &&
      !gameState.players.p2.ai
  );
  useEffect(() => {
    if (!isPhoneHotSeat) return;
    setFocusedQuiltId(actingPlayerId);
  }, [isPhoneHotSeat, actingPlayerId]);

  // ─── Structured Engine Event Cutscenes + AI Spotlight Toast ────────
  useEffect(() => {
    if (!gameState) {
      lastSeenEventIdRef.current = 0;
      setActiveCutscene(null);
      setAiToast(null);
      return;
    }

    // AI action spotlight toast (non-blocking bottom-right)
    if (
      gameState.lastActorId &&
      gameState.players[gameState.lastActorId].ai &&
      gameState.lastActionSummary
    ) {
      setAiToast(gameState.lastActionSummary);
      if (aiToastTimerRef.current) window.clearTimeout(aiToastTimerRef.current);
      aiToastTimerRef.current = window.setTimeout(() => {
        setAiToast(null);
      }, 3600);
    }

    // Structured event cutscene trigger (never loose regex!)
    const ev = gameState.lastEvent;
    if (ev && ev.id > lastSeenEventIdRef.current) {
      lastSeenEventIdRef.current = ev.id;
      const shouldShow =
        ev.kind === 'seven-by-seven' ||
        ev.kind === 'automa-bonus' ||
        ev.kind === 'game-finished' ||
        (ev.kind === 'income-harvest' && ev.incomeEarned >= 3);
      if (shouldShow && cutscenesEnabled) {
        setPeekBoard(false);
        setActiveCutscene(ev);
      }
    }
  }, [gameState, cutscenesEnabled]);

  useEffect(() => {
    return () => {
      if (aiToastTimerRef.current) window.clearTimeout(aiToastTimerRef.current);
    };
  }, []);

  // ─── Automated AI Turn Timer (Host-Only in LAN) ────────────────────
  useEffect(() => {
    if (!gameState || gameState.phase !== 'playing') return;
    if (setupChoreo.isAnimating) return;
    if (activeCutscene) return;
    if (!actingPlayer || !actingPlayer.ai) return;
    if (!isLanHost) return;

    const bothAi = gameState.players.p1.ai && gameState.players.p2.ai;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const delay = reduced ? 160 : bothAi ? 520 : 880;

    const timer = window.setTimeout(() => {
      try {
        const action = chooseAiAction(gameState);
        if (action) {
          dispatchAction(action);
        }
      } catch (err) {
        console.error('Patchwork AI step error:', err);
      }
    }, delay);

    return () => window.clearTimeout(timer);
  }, [
    gameState,
    setupChoreo.isAnimating,
    activeCutscene,
    actingPlayer,
    isLanHost,
    dispatchAction,
  ]);

  // ─── Global Keyboard-First Hotkeys ─────────────────────────────────
  useEffect(() => {
    if (!gameState) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingInInput(e)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      // Skip setup animation on Space or Esc
      if (setupChoreo.isAnimating && (e.key === ' ' || e.key === 'Escape')) {
        e.preventDefault();
        setupChoreo.skip();
        return;
      }

      // Let open modals handle their own Escape / Enter
      if (activeCutscene || showHotkeys || helpTarget) return;

      const lower = e.key.toLowerCase();

      if (e.key === '?') {
        e.preventDefault();
        setShowHotkeys(true);
        return;
      }
      if (lower === 'g') {
        e.preventDefault();
        setHelpTarget({ kind: 'rules' });
        return;
      }
      if (lower === 'l') {
        e.preventDefault();
        setShowChronicle((prev) => !prev);
        return;
      }
      if (e.key === 'Escape') {
        if (selectedCircleIdx !== null) {
          e.preventDefault();
          setSelectedCircleIdx(null);
          setHoverCell(null);
        } else if (showChronicle) {
          e.preventDefault();
          setShowChronicle(false);
        }
        return;
      }

      if (!canActLocally) return;

      // Selecting patches 1, 2, 3
      if (!isPlacingLeather && (e.key === '1' || e.key === '2' || e.key === '3')) {
        const idx = (Number(e.key) - 1) as 0 | 1 | 2;
        const av = availablePatches.find((a) => a.circleIndex === idx);
        if (av && av.isLegal) {
          e.preventDefault();
          setFocusedQuiltId(actingPlayerId);
          setSelectedCircleIdx((prev) => (prev === idx ? null : idx));
          setRotation(0);
          setFlipped(false);
          setHoverCell((prev) => prev ?? { row: 0, col: 0 });
        }
        return;
      }

      // Advance shortcut
      if (lower === 'a' && !isPlacingLeather && selectedCircleIdx === null) {
        e.preventDefault();
        dispatchAction({ type: 'ADVANCE', playerId: actingPlayerId });
        return;
      }

      // Rotate / Flip selected patch
      if (selectedPatch && lower === 'r') {
        e.preventDefault();
        setRotation((prev) => ((prev + 1) % 4) as 0 | 1 | 2 | 3);
        return;
      }
      if (selectedPatch && lower === 'f') {
        e.preventDefault();
        setFlipped((prev) => !prev);
        return;
      }

      // Arrow keys move placement cursor on 9x9 quilt
      if (
        (selectedPatch || isPlacingLeather) &&
        (e.key === 'ArrowUp' ||
          e.key === 'ArrowDown' ||
          e.key === 'ArrowLeft' ||
          e.key === 'ArrowRight')
      ) {
        e.preventDefault();
        setHoverCell((prev) => {
          const cur = prev ?? { row: 0, col: 0 };
          let nr = cur.row;
          let nc = cur.col;
          if (e.key === 'ArrowUp') nr = Math.max(0, nr - 1);
          if (e.key === 'ArrowDown') nr = Math.min(GRID_SIZE - 1, nr + 1);
          if (e.key === 'ArrowLeft') nc = Math.max(0, nc - 1);
          if (e.key === 'ArrowRight') nc = Math.min(GRID_SIZE - 1, nc + 1);
          return { row: nr, col: nc };
        });
        return;
      }

      // Confirm placement with Enter / Space
      if (
        (selectedPatch || isPlacingLeather) &&
        (e.key === 'Enter' || e.key === ' ') &&
        placementCell
      ) {
        e.preventDefault();
        if (isPlacingLeather) {
          if (
            gameState.players[actingPlayerId].grid[placementCell.row][placementCell.col] === null
          ) {
            dispatchAction({
              type: 'PLACE_LEATHER',
              playerId: actingPlayerId,
              row: placementCell.row,
              col: placementCell.col,
            });
          }
        } else if (selectedCircleIdx !== null && transformedCells) {
          if (
            canPlaceCells(
              gameState.players[actingPlayerId].grid,
              transformedCells,
              placementCell.row,
              placementCell.col
            )
          ) {
            dispatchAction({
              type: 'BUY_PATCH',
              playerId: actingPlayerId,
              circleIndex: selectedCircleIdx,
              rotation,
              flipped,
              row: placementCell.row,
              col: placementCell.col,
            });
          }
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    gameState,
    setupChoreo,
    activeCutscene,
    showHotkeys,
    helpTarget,
    showChronicle,
    canActLocally,
    isPlacingLeather,
    availablePatches,
    actingPlayerId,
    selectedCircleIdx,
    selectedPatch,
    transformedCells,
    placementCell,
    rotation,
    flipped,
    dispatchAction,
  ]);

  // ─── Match Launch Handlers ─────────────────────────────────────────
  const handleStartLocalMatch = () => {
    const resolvedSeed = resolveGameSeed(seedInput);
    const config =
      setupMode === 'vs-ai' && useAutoma
        ? {
            seed: resolvedSeed,
            startingPlayerId: 'p1' as PlayerId,
            players: [
              { name: p1Name.trim() || 'You', ai: false },
              { name: p2Name.trim() || 'Automa', ai: true },
            ] as [
              { name: string; ai: boolean; aiDifficulty?: AiDifficulty },
              { name: string; ai: boolean; aiDifficulty?: AiDifficulty },
            ],
            automa: { deck: automaDeck, level: automaLevel },
          }
        : setupMode === 'vs-ai'
        ? {
            seed: resolvedSeed,
            startingPlayerId,
            players: [
              { name: p1Name.trim() || 'You', ai: false },
              {
                name: p2Name.trim() || 'Tailor Bot',
                ai: true,
                aiDifficulty: p2Diff,
              },
            ] as [
              { name: string; ai: boolean; aiDifficulty?: AiDifficulty },
              { name: string; ai: boolean; aiDifficulty?: AiDifficulty },
            ],
          }
        : setupMode === 'local-2p'
        ? {
            seed: resolvedSeed,
            startingPlayerId,
            players: [
              { name: p1Name.trim() || 'Emerald Tailor', ai: false },
              { name: p2Name.trim() || 'Amber Tailor', ai: false },
            ] as [
              { name: string; ai: boolean; aiDifficulty?: AiDifficulty },
              { name: string; ai: boolean; aiDifficulty?: AiDifficulty },
            ],
          }
        : {
            seed: resolvedSeed,
            startingPlayerId,
            players: [
              {
                name: p1Name.trim() || 'Emerald Bot',
                ai: true,
                aiDifficulty: p1Diff,
              },
              {
                name: p2Name.trim() || 'Amber Bot',
                ai: true,
                aiDifficulty: p2Diff,
              },
            ] as [
              { name: string; ai: boolean; aiDifficulty?: AiDifficulty },
              { name: string; ai: boolean; aiDifficulty?: AiDifficulty },
            ],
          };

    lastSeenEventIdRef.current = 0;
    setFocusedQuiltId(null);
    setGameState(createInitialState(config));
  };

  const handleLanStart = async () => {
    if (!lan.lobby) return;
    const members = lan.lobby.members;
    const m1 = members[0];
    const m2 = members[1];
    const lanStartOrder =
      (lan.lobby.settings?.startingPlayerId as PlayerId | undefined) ?? 'p1';
    const lanSeed = resolveGameSeed(
      (lan.lobby.settings?.seedInput as string | undefined) || seedInput
    );

    const initial = createInitialState({
      seed: lanSeed,
      startingPlayerId: lanStartOrder,
      players: [
        { name: m1?.name || 'Host Tailor', ai: false },
        m2
          ? { name: m2.name || 'Guest Tailor', ai: false }
          : { name: 'Tailor Bot', ai: true, aiDifficulty: 'master' },
      ],
    });

    const owners: Record<string, string> = {};
    if (m1) owners.p1 = m1.clientId;
    if (m2) owners.p2 = m2.clientId;
    await lan.startGame(initial, owners);
  };

  const handleNewGame = async () => {
    if (lan.roomId) {
      await lan.leaveRoom();
    }
    setGameState(null);
    setActiveCutscene(null);
    setSelectedCircleIdx(null);
    setFocusedQuiltId(null);
  };

  // ─── Cutscene Renderer Helper ──────────────────────────────────────
  const renderCutscene = () => {
    if (!activeCutscene || !gameState) return null;

    const closeCutscene = () => {
      setPeekBoard(false);
      setActiveCutscene(null);
    };

    if (activeCutscene.kind === 'seven-by-seven') {
      const claimant = gameState.players[activeCutscene.playerId];
      const opponent = gameState.players[getOpponentId(activeCutscene.playerId)];
      const left: CombatantPanelData = {
        roleLabel: 'MASTER QUILTER',
        name: claimant.name,
        sublabel: `Completed 7×7 square at ${String.fromCharCode(65 + activeCutscene.anchor.col)}${activeCutscene.anchor.row + 1}`,
        accentColor: claimant.color,
        imageUrl:
          claimant.id === 'p1'
            ? PATCHWORK_ASSETS.tokens.tokenP1
            : PATCHWORK_ASSETS.tokens.tokenP2,
        stats: [
          { label: 'Bonus', value: `+${BONUS_7X7_POINTS} pts`, tone: 'gold' },
          { label: 'Buttons', value: String(claimant.buttons), tone: 'good' },
        ],
        stamp: { text: '7×7 CLAIMED', tone: 'gold' },
      };
      const right: CombatantPanelData = {
        roleLabel: 'SPECIAL BONUS TILE',
        name: '7×7 Prize Rosette',
        sublabel: `Worth +${BONUS_7X7_POINTS} buttons at final scoring`,
        accentColor: '#e11d48',
        imageUrl: PATCHWORK_ASSETS.tokens.bonus7x7,
        stats: [
          { label: 'Rival', value: opponent.name, tone: 'neutral' },
          gameState.automa?.playerId === opponent.id
            ? { label: 'Automa marker', value: 'Removed', tone: 'neutral' }
            : {
                label: 'Rival Filled',
                value: `${computeScoreBreakdown(opponent).filledSpaces}/81`,
                tone: 'neutral',
              },
        ],
      };
      return (
        <CombatCutsceneModal
          kicker="SPECIAL BONUS TILE"
          title={`${claimant.name} Claims the 7×7 Bonus!`}
          subtitle="First tailor to fill a contiguous 7×7 quilt square earns +7 end-game buttons."
          accentColor="#f59e0b"
          peekBoard={peekBoard}
          onTogglePeek={() => setPeekBoard((p) => !p)}
          onDisableCutscenes={() => setCutscenesEnabled(false)}
          onClose={closeCutscene}
          leftSide={left}
          rightSide={right}
          centerBadge={{ primary: '+7 PTS', secondary: 'ROSETTE', tone: 'gold' }}
        />
      );
    }

    if (activeCutscene.kind === 'automa-bonus') {
      const bot = gameState.players[activeCutscene.playerId];
      const human = gameState.players[getOpponentId(activeCutscene.playerId)];
      const cardNo = gameState.automa?.lastDecision?.cardNumber ?? null;
      return (
        <CombatCutsceneModal
          kicker="SPECIAL BONUS TILE"
          title={`${bot.name} Takes the 7×7 Tile`}
          subtitle={`${bot.name} reached the marker on Space ${activeCutscene.markerSpace} before ${human.name === 'You' ? 'you' : human.name} covered a 7×7 square.`}
          accentColor="#f59e0b"
          peekBoard={peekBoard}
          onTogglePeek={() => setPeekBoard((p) => !p)}
          onDisableCutscenes={() => setCutscenesEnabled(false)}
          onClose={closeCutscene}
          leftSide={{
            roleLabel: 'AUTOMA',
            name: bot.name,
            sublabel: `Space ${bot.timePos} / ${TRACK_LAST_SPACE}`,
            accentColor: bot.color,
            imageUrl: cardNo ? automaCardFace(cardNo) : PATCHWORK_ASSETS.tokens.tokenP2,
            stats: [
              { label: 'Bonus', value: `+${BONUS_7X7_POINTS} pts`, tone: 'gold' },
              { label: 'Marker', value: `Space ${activeCutscene.markerSpace}`, tone: 'neutral' },
            ],
            stamp: { text: '7×7 TAKEN', tone: 'gold' },
          }}
          rightSide={{
            roleLabel: 'SPECIAL BONUS TILE',
            name: '7×7 Prize Rosette',
            sublabel: `Worth +${BONUS_7X7_POINTS} points to ${bot.name} at the end`,
            accentColor: '#e11d48',
            imageUrl: PATCHWORK_ASSETS.tokens.bonus7x7,
            stats: [
              {
                label: `${human.name === 'You' ? 'Your' : `${human.name}'s`} quilt`,
                value: `${computeScoreBreakdown(human).filledSpaces}/81`,
                tone: 'neutral',
              },
            ],
          }}
          centerBadge={{ primary: '+7 PTS', secondary: 'AUTOMA', tone: 'gold' }}
        />
      );
    }

    if (activeCutscene.kind === 'income-harvest') {
      const earner = gameState.players[activeCutscene.playerId];
      const earnerIsAutoma = gameState.automa?.playerId === earner.id;
      const automaCardNo = earnerIsAutoma ? gameState.automa?.lastDecision?.cardNumber ?? null : null;
      const left: CombatantPanelData = {
        roleLabel: 'TAILOR',
        name: earner.name,
        sublabel: `Space ${earner.timePos} / ${TRACK_LAST_SPACE}`,
        accentColor: earner.color,
        imageUrl:
          earner.id === 'p1'
            ? PATCHWORK_ASSETS.tokens.tokenP1
            : PATCHWORK_ASSETS.tokens.tokenP2,
        stats: [
          earnerIsAutoma
            ? {
                label: 'Card income',
                value: `+${activeCutscene.incomeEarned / Math.max(1, activeCutscene.triggersCrossed)}/marker`,
                tone: 'gold',
              }
            : { label: 'Income Rate', value: `+${earner.buttonIncome}/trigger`, tone: 'gold' },
          { label: 'Purse', value: `${activeCutscene.totalButtons} buttons`, tone: 'good' },
        ],
      };
      if (automaCardNo) left.imageUrl = automaCardFace(automaCardNo);
      const right: CombatantPanelData = {
        roleLabel: 'BUTTON HARVEST',
        name: `+${activeCutscene.incomeEarned} Buttons Collected`,
        sublabel:
          activeCutscene.triggersCrossed > 1
            ? `${activeCutscene.triggersCrossed} button markers crossed`
            : earnerIsAutoma
            ? `Automa card #${automaCardNo ?? '?'} pays out`
            : 'Sewn quilt buttons paid out',
        accentColor: '#3b82f6',
        imageUrl: PATCHWORK_ASSETS.tokens.button5,
        stamp: { text: `+${activeCutscene.incomeEarned} BUTTONS`, tone: 'gold' },
      };
      return (
        <CombatCutsceneModal
          kicker="BUTTON INCOME HARVEST"
          title={`${earner.name} Harvests +${activeCutscene.incomeEarned} Buttons!`}
          subtitle={
            earnerIsAutoma
              ? "Automa's income is the number at the bottom right of its current card."
              : 'Every button sewn onto your quilt pays out when crossing a button marker.'
          }
          accentColor="#60a5fa"
          peekBoard={peekBoard}
          onTogglePeek={() => setPeekBoard((p) => !p)}
          onDisableCutscenes={() => setCutscenesEnabled(false)}
          onClose={closeCutscene}
          leftSide={left}
          rightSide={right}
          centerBadge={{
            primary: `+${activeCutscene.incomeEarned}`,
            secondary: 'BUTTONS',
            tone: 'info',
          }}
        />
      );
    }

    if (activeCutscene.kind === 'game-finished') {
      const p1 = gameState.players.p1;
      const p2 = gameState.players.p2;
      const s1 = activeCutscene.scores.p1;
      const s2 = activeCutscene.scores.p2;
      const winner = gameState.players[activeCutscene.winnerId];

      const makeSide = (pid: PlayerId): CombatantPanelData => {
        const pl = gameState.players[pid];
        const sc = activeCutscene.scores[pid];
        const won = activeCutscene.winnerId === pid;
        if (sc.automa) {
          return {
            roleLabel: won ? 'AUTOMA WINS' : 'AUTOMA',
            name: pl.name,
            sublabel: `Level ${ROMAN[sc.automa.level]} · ${sc.automa.patchesWithButtons} patches with buttons`,
            accentColor: pl.color,
            imageUrl: PATCHWORK_ASSETS.tokens.tokenP2,
            stats: [
              { label: '7×7 Tile', value: `+${sc.sevenBySevenBonus}`, tone: 'gold' },
              { label: 'Buttons', value: `+${sc.automa.buttonPoints}`, tone: 'good' },
              {
                label: 'Patches',
                value: `+${sc.automa.patchPoints + sc.automa.patchButtonPoints}`,
                tone: 'good',
              },
              { label: 'Final Score', value: `${sc.finalScore} pts`, tone: won ? 'gold' : 'neutral' },
            ],
            stamp: won ? { text: 'VICTORY', tone: 'victory' } : undefined,
          };
        }
        return {
          roleLabel: won ? 'GRAND QUILTER' : 'CHALLENGER',
          name: pl.name,
          sublabel: `${sc.filledSpaces}/81 quilt squares stitched`,
          accentColor: pl.color,
          imageUrl:
            pid === 'p1'
              ? PATCHWORK_ASSETS.tokens.tokenP1
              : PATCHWORK_ASSETS.tokens.tokenP2,
          stats: [
            { label: 'Buttons', value: `+${sc.buttons}`, tone: 'good' },
            { label: '7×7 Bonus', value: `+${sc.sevenBySevenBonus}`, tone: 'gold' },
            { label: `Empty (${sc.emptySpaces})`, value: `−${sc.emptyPenalty}`, tone: 'bad' },
            { label: 'Final Score', value: `${sc.finalScore} pts`, tone: won ? 'gold' : 'neutral' },
          ],
          stamp: won ? { text: 'VICTORY', tone: 'victory' } : undefined,
        };
      };

      return (
        <CombatCutsceneModal
          kicker="FINAL QUILT SCORING"
          title={winner.name === 'You' ? 'You Win Patchwork!' : `${winner.name} Wins Patchwork!`}
          subtitle={
            activeCutscene.tiebreakerUsed
              ? `Tied at ${s1.finalScore} pts — ${winner.name} wins the tiebreaker by reaching Space 53 first!`
              : `Final score: ${p1.name} ${s1.finalScore} pts vs ${p2.name} ${s2.finalScore} pts.`
          }
          accentColor="#f59e0b"
          peekBoard={peekBoard}
          onTogglePeek={() => setPeekBoard((p) => !p)}
          onDisableCutscenes={() => setCutscenesEnabled(false)}
          onClose={closeCutscene}
          continueLabel="View Final Quilts"
          leftSide={makeSide('p1')}
          rightSide={makeSide('p2')}
          centerBadge={{
            primary: `${s1.finalScore} : ${s2.finalScore}`,
            secondary: 'FINAL SCORE',
            tone: 'gold',
          }}
        />
      );
    }

    return null;
  };

  // ═══════════════════════════════════════════════════════════════════
  // SETUP / LAN LOBBY VIEW
  // ═══════════════════════════════════════════════════════════════════
  if (!gameState) {
    const lanStartId: PlayerId =
      (lan.lobby?.settings?.startingPlayerId as PlayerId | undefined) ?? 'p1';
    // Automa rules: you always take the first turn.
    const soloAutoma = setupMode === 'vs-ai' && useAutoma;
    const setupStartId: PlayerId = soloAutoma ? 'p1' : startingPlayerId;
    const pickOpponent = (automaOn: boolean, diff?: AiDifficulty) => {
      setUseAutoma(automaOn);
      if (diff) setP2Diff(diff);
      if (automaOn && (p2Name.trim() === '' || p2Name === 'Tailor Bot')) setP2Name('Automa');
      if (!automaOn && p2Name === 'Automa') setP2Name('Tailor Bot');
    };

    return (
      <div
        className="pw-root pw-setup-screen"
        style={{ backgroundImage: `url(${PATCHWORK_ASSETS.tabletopBg})` }}
      >
        <div className="pw-setup-shell">
          <div className="pw-setup-hero">
            <img
              src={PATCHWORK_ASSETS.hubCover}
              alt="Patchwork handcrafted tabletop"
              className="pw-setup-banner"
            />
            <div className="pw-setup-hero-scrim" />
            <div className="pw-setup-hero-content">
              <div className="pw-setup-toprow">
                <span className="pw-kicker-pill">
                  UWE ROSENBERG · 2-PLAYER POLYOMINO DUEL
                </span>
                <button
                  type="button"
                  className="pw-ghost-btn"
                  onClick={onBackHome}
                >
                  ← Back to Hub
                </button>
              </div>
              <h1>Patchwork</h1>
              <p>
                Draft 33 unique fabric polyominoes around the Neutral Spool, manage buttons
                and time on the 54-space spiral track, race for 5 leather patches, and stitch
                the richest 9×9 quilt.
              </p>
            </div>
          </div>

          <div className="pw-setup-body">
            <div className="pw-mode-tabs" role="tablist" aria-label="Game mode">
              <button
                type="button"
                role="tab"
                aria-selected={setupMode === 'vs-ai'}
                className={`pw-mode-tab ${setupMode === 'vs-ai' ? 'is-active' : ''}`}
                onClick={() => {
                  setSetupMode('vs-ai');
                  setP1Name('You');
                  setP2Name(useAutoma ? 'Automa' : 'Tailor Bot');
                }}
              >
                <Bot size={15} /> Solo vs AI
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={setupMode === 'local-2p'}
                className={`pw-mode-tab ${setupMode === 'local-2p' ? 'is-active' : ''}`}
                onClick={() => {
                  setSetupMode('local-2p');
                  setP1Name('Emerald Tailor');
                  setP2Name('Amber Tailor');
                }}
              >
                <Users size={15} /> Local 2P
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={setupMode === 'lan'}
                className={`pw-mode-tab ${setupMode === 'lan' ? 'is-active' : ''}`}
                onClick={() => setSetupMode('lan')}
              >
                <Wifi size={15} /> LAN 2P Room
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={setupMode === 'ai-vs-ai'}
                className={`pw-mode-tab ${setupMode === 'ai-vs-ai' ? 'is-active' : ''}`}
                onClick={() => {
                  setSetupMode('ai-vs-ai');
                  setP1Name('Master Weaver');
                  setP2Name('Stitch Automaton');
                }}
              >
                <Sparkles size={15} /> AI vs AI
              </button>
            </div>

            {setupMode !== 'lan' ? (
              <div className="pw-setup-panel">
                <div className="pw-seats-grid">
                  {/* Seat 1 */}
                  <div className="pw-seat-card is-p1">
                    <div className="pw-seat-head">
                      <img
                        src={PATCHWORK_ASSETS.tokens.tokenP1}
                        alt="Emerald token"
                        className="pw-token-md"
                      />
                      <div>
                        <span className="pw-seat-order">
                          {setupStartId === 'p1' ? '1st · Top Token' : '2nd'}
                        </span>
                        <strong>Emerald Quilter</strong>
                      </div>
                    </div>
                    <input
                      type="text"
                      value={p1Name}
                      onChange={(e) => setP1Name(e.target.value)}
                      placeholder="Player 1 name"
                      aria-label="Player 1 name"
                    />
                    {setupMode === 'ai-vs-ai' && (
                      <div className="pw-diff-row">
                        <button
                          type="button"
                          className={`pw-diff-btn ${p1Diff === 'casual' ? 'is-active' : ''}`}
                          onClick={() => setP1Diff('casual')}
                        >
                          Casual AI
                        </button>
                        <button
                          type="button"
                          className={`pw-diff-btn ${p1Diff === 'master' ? 'is-active' : ''}`}
                          onClick={() => setP1Diff('master')}
                        >
                          Master AI
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Swap 1st/2nd Order */}
                  <div className="pw-swap-col">
                    <button
                      type="button"
                      className="pw-swap-btn"
                      disabled={soloAutoma}
                      onClick={() =>
                        setStartingPlayerId((prev) => (prev === 'p1' ? 'p2' : 'p1'))
                      }
                      title={
                        soloAutoma
                          ? 'Automa rules: you always take the first turn'
                          : 'Swap which tailor starts on top at Space 0'
                      }
                    >
                      <ArrowLeftRight size={15} />
                      <span>{soloAutoma ? 'You go first' : 'Swap 1st / 2nd'}</span>
                    </button>
                  </div>

                  {/* Seat 2 */}
                  <div className="pw-seat-card is-p2">
                    <div className="pw-seat-head">
                      <img
                        src={PATCHWORK_ASSETS.tokens.tokenP2}
                        alt="Amber token"
                        className="pw-token-md"
                      />
                      <div>
                        <span className="pw-seat-order">
                          {setupStartId === 'p2' ? '1st · Top Token' : '2nd'}
                        </span>
                        <strong>{soloAutoma ? 'Automa (solo)' : 'Amber Quilter'}</strong>
                      </div>
                    </div>
                    <input
                      type="text"
                      value={p2Name}
                      onChange={(e) => setP2Name(e.target.value)}
                      placeholder="Player 2 name"
                      aria-label="Player 2 name"
                    />
                    {setupMode === 'ai-vs-ai' && (
                      <div className="pw-diff-row">
                        <button
                          type="button"
                          className={`pw-diff-btn ${p2Diff === 'casual' ? 'is-active' : ''}`}
                          onClick={() => setP2Diff('casual')}
                        >
                          Casual AI
                        </button>
                        <button
                          type="button"
                          className={`pw-diff-btn ${p2Diff === 'master' ? 'is-active' : ''}`}
                          onClick={() => setP2Diff('master')}
                        >
                          Master AI
                        </button>
                      </div>
                    )}
                    {setupMode === 'vs-ai' && (
                      <div className="pw-diff-row is-three" role="group" aria-label="Opponent">
                        <button
                          type="button"
                          className={`pw-diff-btn ${!useAutoma && p2Diff === 'casual' ? 'is-active' : ''}`}
                          aria-pressed={!useAutoma && p2Diff === 'casual'}
                          onClick={() => pickOpponent(false, 'casual')}
                        >
                          Casual AI
                        </button>
                        <button
                          type="button"
                          className={`pw-diff-btn ${!useAutoma && p2Diff === 'master' ? 'is-active' : ''}`}
                          aria-pressed={!useAutoma && p2Diff === 'master'}
                          onClick={() => pickOpponent(false, 'master')}
                        >
                          Master AI
                        </button>
                        <button
                          type="button"
                          className={`pw-diff-btn ${useAutoma ? 'is-active' : ''}`}
                          aria-pressed={useAutoma}
                          onClick={() => pickOpponent(true)}
                          title="Official Patchwork Automa solo deck (Lookout / Automa Factory)"
                        >
                          Automa
                        </button>
                      </div>
                    )}
                    {soloAutoma && (
                      <div className="pw-automa-setup">
                        <div className="pw-diff-row" role="group" aria-label="Automa deck">
                          <button
                            type="button"
                            className={`pw-diff-btn ${automaDeck === 'normal' ? 'is-active' : ''}`}
                            aria-pressed={automaDeck === 'normal'}
                            onClick={() => setAutomaDeck('normal')}
                            title="Cards 1–12, plain backs"
                          >
                            Normal deck
                          </button>
                          <button
                            type="button"
                            className={`pw-diff-btn ${automaDeck === 'tactical' ? 'is-active' : ''}`}
                            aria-pressed={automaDeck === 'tactical'}
                            onClick={() => setAutomaDeck('tactical')}
                            title="Cards 13–24: the next card's buttons show on its back"
                          >
                            Tactical deck
                          </button>
                        </div>
                        <div className="pw-automa-levels" role="group" aria-label="Automa level">
                          {AUTOMA_LEVELS.map((l) => (
                            <button
                              key={l.level}
                              type="button"
                              className={`pw-diff-btn ${automaLevel === l.level ? 'is-active' : ''}`}
                              aria-pressed={automaLevel === l.level}
                              onClick={() => setAutomaLevel(l.level)}
                              title={`${l.name}: 7×7 marker ${l.spacesFromEnd} space${l.spacesFromEnd === 1 ? '' : 's'} from the end`}
                            >
                              {ROMAN[l.level]}
                            </button>
                          ))}
                        </div>
                        <span className="pw-automa-setup-note">
                          {(() => {
                            const l = AUTOMA_LEVELS[automaLevel - 1];
                            const scores = [
                              '7×7 tile',
                              l.scoresButtons ? 'buttons' : null,
                              l.scoresPatchesWithButtons ? 'patches with buttons' : null,
                              l.scoresButtonsOnPatches ? 'buttons on patches' : null,
                            ].filter(Boolean);
                            return `${l.name}: 7×7 marker on Space ${53 - l.spacesFromEnd}. Scores ${scores.join(', ')}.`;
                          })()}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <SeedInputRow value={seedInput} onChange={setSeedInput} />

                <div className="pw-setup-footer">
                  <button
                    type="button"
                    className="pw-secondary-btn"
                    onClick={() => setHelpTarget({ kind: 'rules' })}
                  >
                    <BookOpen size={15} /> Rules & 33 Patches
                  </button>
                  <button
                    type="button"
                    className="pw-primary-btn"
                    onClick={handleStartLocalMatch}
                  >
                    <Play size={16} /> Start Quilting Match
                  </button>
                </div>
              </div>
            ) : (
              <div className="pw-setup-panel">
                {!lan.roomId ? (
                  <div className="pw-lan-entry">
                    <div className="pw-lan-fields">
                      <label>
                        Your Tailor Name
                        <input
                          type="text"
                          value={lanPlayerName}
                          onChange={(e) => setLanPlayerName(e.target.value)}
                          placeholder="Tailor name"
                        />
                      </label>
                      <label>
                        Room Code
                        <input
                          type="text"
                          value={lanRoomCode}
                          onChange={(e) => setLanRoomCode(e.target.value.toUpperCase())}
                          placeholder="QUILT-101"
                        />
                      </label>
                    </div>
                    {lan.error && <div className="pw-error-banner">{lan.error}</div>}
                    <div className="pw-lan-actions">
                      <button
                        type="button"
                        className="pw-primary-btn"
                        onClick={() =>
                          lan.createLobby(lanRoomCode, lanPlayerName, {
                            startingPlayerId,
                            seedInput,
                          })
                        }
                      >
                        Create LAN Room
                      </button>
                      <button
                        type="button"
                        className="pw-secondary-btn"
                        onClick={() => lan.joinRoom(lanRoomCode, lanPlayerName)}
                      >
                        Join Existing Room
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="pw-lan-lobby">
                    <div className="pw-lan-lobby-head">
                      <div>
                        <strong>Room {lan.roomId}</strong>
                        <span>
                          {lan.connected
                            ? `${lan.clientsCount} connected`
                            : 'Reconnecting…'}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="pw-ghost-btn"
                        onClick={() => lan.leaveRoom()}
                      >
                        Leave Lobby
                      </button>
                    </div>
                    <div className="pw-lan-members">
                      {(lan.lobby?.members ?? []).map((m, idx) => {
                        const pid: PlayerId = idx === 0 ? 'p1' : 'p2';
                        return (
                          <div key={m.clientId} className="pw-lan-member-row">
                            <img
                              src={
                                pid === 'p1'
                                  ? PATCHWORK_ASSETS.tokens.tokenP1
                                  : PATCHWORK_ASSETS.tokens.tokenP2
                              }
                              alt={pid}
                              className="pw-token-sm"
                            />
                            <strong>{m.name}</strong>
                            <span className="pw-seat-order">
                              {lanStartId === pid ? '1st · Top Token' : '2nd'}
                            </span>
                            {m.clientId === lan.lobby?.hostClientId && (
                              <span className="pw-host-badge">Host</span>
                            )}
                          </div>
                        );
                      })}
                      {(lan.lobby?.members.length ?? 0) < 2 && (
                        <div className="pw-lan-waiting">
                          Share <code>{buildRoomInviteUrl()}</code> or start now against Master AI!
                        </div>
                      )}
                    </div>
                    {isLanHost && (
                      <div className="pw-setup-footer">
                        <button
                          type="button"
                          className="pw-secondary-btn"
                          onClick={() =>
                            lan.updateSettings({
                              ...(lan.lobby?.settings ?? {}),
                              startingPlayerId: lanStartId === 'p1' ? 'p2' : 'p1',
                            })
                          }
                        >
                          <ArrowLeftRight size={15} /> Swap 1st / 2nd
                        </button>
                        <button
                          type="button"
                          className="pw-primary-btn"
                          onClick={handleLanStart}
                        >
                          <Play size={16} /> Launch LAN Match
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {helpTarget && (
          <PatchworkHelpCard target={helpTarget} onClose={() => setHelpTarget(null)} />
        )}
      </div>
    );
  }

  // ═══════════════════════════════════════════════════════════════════
  // LIVE GAMEPLAY VIEW
  // ═══════════════════════════════════════════════════════════════════
  const primaryPlayer = gameState.players[primaryQuiltId];
  const secondaryPlayer = gameState.players[secondaryQuiltId];
  const primaryScore = getScoreBreakdown(gameState, primaryQuiltId);
  const secondaryScore = getScoreBreakdown(gameState, secondaryQuiltId);
  // Official solo Automa: it has no quilt, so its seat shows its cards and patch piles instead.
  const automa = gameState.automa ?? null;
  const automaId: PlayerId | null = automa ? automa.playerId : null;
  const primaryIsAutoma = automaId === primaryQuiltId;
  const secondaryIsAutoma = automaId === secondaryQuiltId;
  const automaPanel = (variant: 'side' | 'main') => (
    <AutomaPanel
      state={gameState}
      variant={variant}
      onInspectPatch={(patchId) => setHelpTarget({ kind: 'patch', patchId })}
      onShowRules={() => setHelpTarget({ kind: 'automa' })}
    />
  );

  const primaryIsInteractive =
    canActLocally &&
    actingPlayerId === primaryQuiltId &&
    (selectedPatch !== null || isPlacingLeather);

  const handleQuiltCellClick = (row: number, col: number) => {
    if (!canActLocally || actingPlayerId !== primaryQuiltId) return;

    if (isTouch) {
      // Touch: a tap only moves the ghost. Squares are ~36px on a phone and mis-taps are easy,
      // so nothing is stitched until the player presses the Stitch button.
      if (isPlacingLeather || selectedCircleIdx !== null) setHoverCell({ row, col });
      return;
    }

    if (isPlacingLeather) {
      if (primaryPlayer.grid[row][col] === null) {
        dispatchAction({
          type: 'PLACE_LEATHER',
          playerId: actingPlayerId,
          row,
          col,
        });
      }
      return;
    }

    if (selectedCircleIdx !== null && transformedCells) {
      if (canPlaceCells(primaryPlayer.grid, transformedCells, row, col)) {
        dispatchAction({
          type: 'BUY_PATCH',
          playerId: actingPlayerId,
          circleIndex: selectedCircleIdx,
          rotation,
          flipped,
          row,
          col,
        });
      }
    }
  };

  // ─── Touch placement helpers ───────────────────────────────────────
  const canConfirmPlacement = primaryIsInteractive && placementValid;

  const confirmPlacement = () => {
    if (!canConfirmPlacement || !placementCell) return;
    if (isPlacingLeather) {
      dispatchAction({
        type: 'PLACE_LEATHER',
        playerId: actingPlayerId,
        row: placementCell.row,
        col: placementCell.col,
      });
    } else if (selectedCircleIdx !== null) {
      dispatchAction({
        type: 'BUY_PATCH',
        playerId: actingPlayerId,
        circleIndex: selectedCircleIdx,
        rotation,
        flipped,
        row: placementCell.row,
        col: placementCell.col,
      });
    }
  };

  // A finger drag reports the ghost's top-left square; keep the stored square at its centre.
  const handleDragGhost = (row: number, col: number) => {
    setHoverCell({
      row: row + Math.floor((ghostSize.rows - 1) / 2),
      col: col + Math.floor((ghostSize.cols - 1) / 2),
    });
  };

  // Where a freshly picked-up patch first appears on touch: the first spot it fits unrotated
  // (so the ghost starts out legal), else the middle of the quilt for the player to rotate.
  const firstTouchSquare = (cells: ReadonlyArray<readonly [number, number]>) => {
    const grid = gameState.players[actingPlayerId].grid;
    const rows = Math.max(...cells.map(([r]) => r)) + 1;
    const cols = Math.max(...cells.map(([, c]) => c)) + 1;
    for (let r = 0; r <= GRID_SIZE - rows; r++) {
      for (let c = 0; c <= GRID_SIZE - cols; c++) {
        if (canPlaceCells(grid, cells, r, c)) {
          return {
            row: r + Math.floor((rows - 1) / 2),
            col: c + Math.floor((cols - 1) / 2),
          };
        }
      }
    }
    return { row: Math.floor(GRID_SIZE / 2), col: Math.floor(GRID_SIZE / 2) };
  };

  const rotateSelected = () => setRotation((r) => ((r + 1) % 4) as 0 | 1 | 2 | 3);
  const flipSelected = () => setFlipped((f) => !f);
  const cancelSelected = () => {
    setSelectedCircleIdx(null);
    setHoverCell(null);
  };
  const showActingQuilt = () => {
    setFocusedQuiltId(actingPlayerId);
    setPhoneView('quilt');
  };
  const openScoreSummary = () => {
    const ev = [...gameState.events].reverse().find((e) => e.kind === 'game-finished');
    if (ev) {
      setPeekBoard(false);
      setActiveCutscene(ev);
    }
  };

  // Phone: is the quilt the local player is stitching on the one currently on screen?
  const actingQuiltInView = phoneView === 'quilt' && primaryQuiltId === actingPlayerId;
  // Phone tabs put the local seat first (LAN seat, else the only human, else the Emerald seat).
  const homeQuiltId: PlayerId =
    lan.roomId && (lan.controlledPlayerId === 'p1' || lan.controlledPlayerId === 'p2')
      ? lan.controlledPlayerId
      : gameState.players.p1.ai && !gameState.players.p2.ai
      ? 'p2'
      : 'p1';
  const phoneTabOrder: PlayerId[] = [homeQuiltId, getOpponentId(homeQuiltId)];

  const timeBoard = (
    <SpiralTimeBoard
      state={gameState}
      previewMove={spiralPreview}
      previewActorId={canActLocally ? actingPlayerId : null}
      onInspectSpace={(space) => setHelpTarget({ kind: 'space', space })}
      largeLabels={isPhone}
    />
  );

  // Remaining patches around the ring AFTER the 3 buyable ones (index 3..end)
  const upcomingCircleIds = gameState.circle.slice(3);

  return (
    <div
      className="pw-root pw-game-screen"
      data-phone-view={isPhone ? phoneView : undefined}
      style={{ backgroundImage: `url(${PATCHWORK_ASSETS.tabletopBg})` }}
    >
      {/* ─── TIER 1: SLIM SINGLE-ROW STICKY TOP FLOW BAR ──────────── */}
      <header className="pw-topbar">
        <div className="pw-topbar-left">
          <img
            src={PATCHWORK_ASSETS.tokens.scissors}
            alt="Patchwork"
            className="pw-token-sm"
          />
          <strong className="pw-brand">Patchwork</strong>
          <span className="pw-turn-pill">Turn {gameState.turn}</span>
          <span className="pw-ring-pill">
            {gameState.circle.length} patches in ring
          </span>
          <span
            className={`pw-bonus-pill ${gameState.sevenBySevenClaimedBy ? 'is-claimed' : ''}`}
            title="First tailor to fill any 7×7 square claims +7 buttons"
          >
            <img
              src={PATCHWORK_ASSETS.tokens.bonus7x7}
              alt="7x7 Bonus"
              className="pw-token-xs"
            />
            {isPhone ? (
              <span className="pw-bonus-short">
                {gameState.sevenBySevenClaimedBy ? (
                  <>
                    <span className="pw-bonus-extra">7×7: </span>
                    {gameState.players[gameState.sevenBySevenClaimedBy].name}
                  </>
                ) : (
                  <>
                    7×7 open<span className="pw-bonus-extra"> (+7)</span>
                  </>
                )}
              </span>
            ) : gameState.sevenBySevenClaimedBy ? (
              `7×7: ${gameState.players[gameState.sevenBySevenClaimedBy].name}`
            ) : (
              '7×7 Bonus (+7) Open'
            )}
          </span>
        </div>

        <div className="pw-topbar-right">
          <button
            type="button"
            className="pw-top-btn"
            onClick={() => setHelpTarget({ kind: 'rules' })}
            title="Rules, Scoring & 33-Patch Catalog (G)"
          >
            <BookOpen size={14} /> <span>Tips & Rules</span>
          </button>
          <button
            type="button"
            className={`pw-top-btn ${showChronicle ? 'is-active' : ''}`}
            onClick={() => setShowChronicle((prev) => !prev)}
            title="Toggle Chronicle Log (L)"
          >
            <ScrollText size={14} />
            <span>Chronicle</span>
            <em className="pw-log-count">{gameState.log.length}</em>
          </button>
          <GameMenu
            theme="burgundy"
            seed={gameState.seed}
            lan={
              lan.roomId
                ? {
                    roomId: lan.roomId,
                    connected: lan.connected,
                    clientsCount: lan.clientsCount,
                  }
                : null
            }
            infoItems={[
              {
                id: 'turn-info',
                icon: <Clock size={14} />,
                label:
                  gameState.phase === 'game-over'
                    ? 'Match Completed'
                    : actingPlayer?.name === 'You'
                    ? `Your Turn (Space ${actingPlayer.timePos}/53)`
                    : `${actingPlayer?.name}’s Turn (Space ${actingPlayer?.timePos}/53)`,
              },
            ]}
            actions={[
              {
                id: 'cutscenes-toggle',
                label: `Cutscenes: ${cutscenesEnabled ? 'ON' : 'OFF'}`,
                icon: <Film size={15} />,
                badge: cutscenesEnabled ? 'ON' : 'OFF',
                keepOpen: true,
                onClick: toggleCutscenes,
              },
              {
                id: 'hotkeys',
                label: 'Keyboard Hotkeys',
                icon: <Keyboard size={15} />,
                badge: isTouch ? undefined : '?',
                onClick: () => setShowHotkeys(true),
              },
              {
                id: 'rules',
                label: 'Rules & 33-Patch Catalog',
                icon: <BookOpen size={15} />,
                badge: isTouch ? undefined : 'G',
                onClick: () => setHelpTarget({ kind: 'rules' }),
              },
              {
                id: 'chronicle',
                label: showChronicle ? 'Hide Chronicle' : 'Open Chronicle',
                icon: <ScrollText size={15} />,
                badge: isTouch ? undefined : 'L',
                onClick: () => setShowChronicle((prev) => !prev),
              },
            ]}
            onNewGame={handleNewGame}
            onBackHome={onBackHome}
          />
        </div>
      </header>

      {/* ─── PHONE: VIEW TABS THAT DOUBLE AS THE SCOREBOARD ───────── */}
      {isPhone && (
        <nav className="pw-phone-tabs" role="tablist" aria-label="Quilts and time track">
          {phoneTabOrder.map((pid, idx) => {
            const pl = gameState.players[pid];
            const isShown = phoneView === 'quilt' && primaryQuiltId === pid;
            const isActing = gameState.phase === 'playing' && actingPlayerId === pid;
            const tab = (
              <button
                key={pid}
                type="button"
                role="tab"
                aria-selected={isShown}
                className={`pw-phone-tab is-${pid} ${isShown ? 'is-active' : ''} ${
                  isActing ? 'is-acting' : ''
                }`}
                aria-label={`${pl.name}${pid === automaId ? "'s cards and piles" : "'s quilt"}: ${pl.buttons} buttons, income +${
                  pl.buttonIncome
                }, ${getScoreBreakdown(gameState, pid).finalScore} points${
                  isActing ? ', taking a turn' : ''
                }`}
                onClick={() => {
                  setFocusedQuiltId(pid);
                  setPhoneView('quilt');
                }}
              >
                <img
                  src={
                    pid === 'p1'
                      ? PATCHWORK_ASSETS.tokens.tokenP1
                      : PATCHWORK_ASSETS.tokens.tokenP2
                  }
                  alt=""
                  className="pw-token-sm"
                />
                <span className="pw-phone-tab-text">
                  <strong>{pl.name}</strong>
                  <span className="pw-phone-tab-stats">
                    <img
                      src={PATCHWORK_ASSETS.tokens.button1}
                      alt=""
                      className="pw-token-xs"
                    />
                    <b className="is-buttons">{pl.buttons}</b>
                    {pid !== automaId && <b className="is-income">+{pl.buttonIncome}</b>}
                    <b className="is-score">{getScoreBreakdown(gameState, pid).finalScore} pts</b>
                  </span>
                </span>
              </button>
            );
            if (idx !== 0) return tab;
            return (
              <React.Fragment key={pid}>
                {tab}
                <button
                  type="button"
                  role="tab"
                  aria-selected={phoneView === 'track'}
                  className={`pw-phone-tab is-track ${
                    phoneView === 'track' ? 'is-active' : ''
                  }`}
                  aria-label={`Time track: ${gameState.players.p1.name} on space ${gameState.players.p1.timePos}, ${gameState.players.p2.name} on space ${gameState.players.p2.timePos}`}
                  onClick={() => setPhoneView('track')}
                >
                  <Clock size={15} />
                  <span className="pw-phone-tab-text">
                    <strong>Track</strong>
                    <span className="pw-phone-tab-stats">
                      <b className={`is-${phoneTabOrder[0]}`}>
                        {gameState.players[phoneTabOrder[0]].timePos}
                      </b>
                      <i>·</i>
                      <b className={`is-${phoneTabOrder[1]}`}>
                        {gameState.players[phoneTabOrder[1]].timePos}
                      </b>
                    </span>
                  </span>
                </button>
              </React.Fragment>
            );
          })}
        </nav>
      )}

      {/* ─── TIER 2: CONTEXTUAL ACTION RIBBON ─────────────────────── */}
      <section className="pw-ribbon" aria-live="polite">
        {gameState.phase === 'game-over' ? (
          <div className="pw-ribbon-gameover">
            <div className="pw-ribbon-title">
              <Trophy size={16} color="#fbbf24" />
              <strong>
                {gameState.winnerId
                  ? gameState.players[gameState.winnerId].name === 'You'
                    ? 'You win Patchwork!'
                    : `${gameState.players[gameState.winnerId].name} wins Patchwork!`
                  : 'Match complete!'}
              </strong>
              <span>
                {gameState.players.p1.name}: {getScoreBreakdown(gameState, 'p1').finalScore} pts
                {' · '}
                {gameState.players.p2.name}: {getScoreBreakdown(gameState, 'p2').finalScore} pts
                {gameState.tiebreakerUsed ? ' (Space 53 tiebreaker)' : ''}
              </span>
            </div>
            {!isPhone && (
              <div className="pw-ribbon-actions">
                <button
                  type="button"
                  className="pw-secondary-btn is-sm"
                  onClick={openScoreSummary}
                >
                  <Trophy size={14} /> Score Summary
                </button>
                <button
                  type="button"
                  className="pw-primary-btn is-sm"
                  onClick={handleNewGame}
                >
                  New Match
                </button>
              </div>
            )}
          </div>
        ) : actingPlayer?.ai ? (
          /* Respect the human player during AI turns: calm non-intrusive status */
          <div className="pw-ribbon-ai">
            <img
              src={
                actingPlayerId === 'p1'
                  ? PATCHWORK_ASSETS.tokens.tokenP1
                  : PATCHWORK_ASSETS.tokens.tokenP2
              }
              alt={actingPlayer.name}
              className="pw-token-sm"
            />
            <span className="pw-ai-badge">{actingPlayerId === automaId ? 'AUTOMA' : 'AI TURN'}</span>
            <span>
              <strong>{actingPlayer.name}</strong>{' '}
              {actingPlayerId === automaId
                ? 'is revealing its next card…'
                : 'is planning a stitch on the quilt…'}
            </span>
          </div>
        ) : !canActLocally ? (
          <div className="pw-ribbon-ai">
            <span className="pw-ai-badge">OPPONENT TURN</span>
            <span>
              Waiting for <strong>{actingPlayer?.name}</strong> over LAN…
            </span>
          </div>
        ) : isPlacingLeather && gameState.pendingPrompt ? (
          <div className="pw-ribbon-leather">
            <div className="pw-ribbon-title">
              <img
                src={PATCHWORK_ASSETS.tokens.leatherPatch}
                alt="1x1 Leather Patch"
                className="pw-token-sm"
              />
              <div>
                <strong>
                  {isPhone ? (
                    `1×1 Leather Patch claimed (Space ${gameState.pendingPrompt.trackSpace})!`
                  ) : (
                    <>
                      Claimed Special 1×1 Leather Patch (Space{' '}
                      {gameState.pendingPrompt.trackSpace})!
                    </>
                  )}
                </strong>
                <span>
                  {isPhone
                    ? 'Tap a glowing empty square, then Stitch.'
                    : isTouch
                    ? 'Tap a glowing empty square on your quilt, then press Stitch.'
                    : 'Click any glowing empty square on your 9×9 linen quilt to stitch it in place.'}
                  {gameState.pendingPrompt.remainingSpaces.length > 0
                    ? ` (${gameState.pendingPrompt.remainingSpaces.length} more waiting)`
                    : ''}
                </span>
              </div>
            </div>
            {isTouch && !isPhone && primaryQuiltId === actingPlayerId && (
              <button
                type="button"
                className="pw-primary-btn is-sm pw-confirm-btn"
                disabled={!canConfirmPlacement}
                onClick={confirmPlacement}
              >
                <Check size={14} /> {placementCell ? 'Stitch Here' : 'Pick a Square'}
              </button>
            )}
            {!isPhone && primaryQuiltId !== actingPlayerId && (
              <button
                type="button"
                className="pw-primary-btn is-sm"
                onClick={() => setFocusedQuiltId(actingPlayerId)}
              >
                Focus Your Quilt
              </button>
            )}
          </div>
        ) : selectedPatch && selectedAvailability ? (
          <div className="pw-ribbon-placing">
            <div className="pw-ribbon-title">
              <span className="pw-place-pill">STITCHING</span>
              <strong>{selectedPatch.name}</strong>
              <span>
                Cost {selectedPatch.buttonCost} btn · +{selectedPatch.timeCost} time
                {selectedPatch.buttonIncome > 0
                  ? ` · +${selectedPatch.buttonIncome} income`
                  : ''}
                {selectedAvailability.preview.nextTurnIsMine
                  ? ' · Extra Turn!'
                  : ''}
              </span>
              {isTouch && (
                <span
                  className={`pw-touch-hint ${
                    actingQuiltInView && !placementValid ? 'is-bad' : ''
                  }`}
                >
                  {!actingQuiltInView && isPhone
                    ? 'Go back to your quilt to place it.'
                    : placementValid
                    ? 'Tap or drag on your quilt to move it, then Stitch.'
                    : 'It does not fit there — move it, or Rotate / Flip.'}
                </span>
              )}
            </div>
            {!isPhone && (
              <div className="pw-ribbon-actions">
                <button
                  type="button"
                  className="pw-tool-btn"
                  onClick={rotateSelected}
                  title="Rotate 90° clockwise (R or Right-Click)"
                >
                  <RotateCw size={14} /> Rotate <kbd>R</kbd>
                </button>
                <button
                  type="button"
                  className="pw-tool-btn"
                  onClick={flipSelected}
                  title="Mirror horizontally (F)"
                >
                  <FlipHorizontal2 size={14} /> Flip <kbd>F</kbd>
                </button>
                <button
                  type="button"
                  className="pw-ghost-btn is-sm"
                  onClick={cancelSelected}
                >
                  <X size={14} /> Cancel <kbd>Esc</kbd>
                </button>
                {isTouch && (
                  <button
                    type="button"
                    className="pw-primary-btn is-sm pw-confirm-btn"
                    disabled={!canConfirmPlacement}
                    onClick={confirmPlacement}
                  >
                    <Check size={14} /> Stitch
                  </button>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="pw-ribbon-turn">
            <div className="pw-ribbon-title">
              <img
                src={
                  actingPlayerId === 'p1'
                    ? PATCHWORK_ASSETS.tokens.tokenP1
                    : PATCHWORK_ASSETS.tokens.tokenP2
                }
                alt={actingPlayer?.name ?? 'Active tailor'}
                className="pw-token-sm"
              />
              <div>
                <strong>
                  {actingPlayer?.name === 'You'
                    ? 'Your Turn'
                    : `${actingPlayer?.name}’s Turn`}
                </strong>
                <span>
                  {isPhone
                    ? 'Buy one of the 3 patches below, or advance for buttons.'
                    : 'Choose 1 of the next 3 fabric patches clockwise, or advance ahead for buttons.'}
                </span>
              </div>
            </div>
            {advancePreview && !isPhone && (
              <button
                type="button"
                className="pw-advance-btn"
                onMouseEnter={() => setHoverAdvance(true)}
                onMouseLeave={() => setHoverAdvance(false)}
                onFocus={() => setHoverAdvance(true)}
                onBlur={() => setHoverAdvance(false)}
                onClick={() =>
                  dispatchAction({ type: 'ADVANCE', playerId: actingPlayerId })
                }
              >
                <Footprints size={15} />
                <span>
                  Advance to Space {advancePreview.toPos} (+{advancePreview.advanceButtons}{' '}
                  btn
                  {advancePreview.incomeButtons > 0
                    ? ` & +${advancePreview.incomeButtons} inc`
                    : ''}
                  {advancePreview.leatherSpaces.length > 0 ? ' + Leather!' : ''})
                </span>
                <kbd>A</kbd>
              </button>
            )}
          </div>
        )}
      </section>

      {/* ─── TIER 3: 3-COLUMN TACTILE TABLETOP WORKSPACE ──────────── */}
      <main className="pw-workspace">
        {/* LEFT COLUMN: PRIMARY 9x9 LINEN QUILT BOARD */}
        <section
          className={`pw-col-primary ${setupChoreo.waveClass('boards', 'deal')}`}
          aria-label={`${primaryPlayer.name}'s quilt workspace`}
        >
          <div className="pw-quilt-header">
            <div className="pw-player-ident">
              <img
                src={
                  primaryQuiltId === 'p1'
                    ? PATCHWORK_ASSETS.tokens.tokenP1
                    : PATCHWORK_ASSETS.tokens.tokenP2
                }
                alt={primaryPlayer.name}
                className="pw-token-sm"
              />
              <div>
                <div className="pw-player-name-row">
                  <strong>{primaryPlayer.name}</strong>
                  {actingPlayerId === primaryQuiltId && gameState.phase === 'playing' && (
                    <span className="pw-active-dot">ACTIVE</span>
                  )}
                </div>
                <span className="pw-player-sub">
                  Space {primaryPlayer.timePos}/{TRACK_LAST_SPACE} ·{' '}
                  {primaryIsAutoma
                    ? `${primaryPlayer.patchesTaken} patches taken`
                    : `${primaryScore.filledSpaces}/81 stitched`}
                </span>
              </div>
            </div>

            <div className="pw-player-stats-pills">
              <span className="pw-stat-pill is-buttons" title="Current Buttons">
                <img
                  src={PATCHWORK_ASSETS.tokens.button1}
                  alt="Buttons"
                  className="pw-token-xs"
                />
                <strong>{primaryPlayer.buttons}</strong>
              </span>
              {!primaryIsAutoma && (
                <span className="pw-stat-pill is-income" title="Button Income per trigger">
                  <small>INC</small>
                  <strong>+{primaryPlayer.buttonIncome}</strong>
                </span>
              )}
              <span className="pw-stat-pill is-score" title="Current projected score">
                <small>PTS</small>
                <strong>{primaryScore.finalScore}</strong>
              </span>
            </div>
          </div>

          {primaryIsAutoma ? (
            <div className="pw-primary-quilt-stage is-automa">{automaPanel('main')}</div>
          ) : (
          <>
          <div className="pw-primary-quilt-stage">
            <QuiltBoard
              player={primaryPlayer}
              interactive={primaryIsInteractive}
              selectedPatch={primaryIsInteractive ? selectedPatch : null}
              transformedCells={primaryIsInteractive ? transformedCells : null}
              placingLeather={primaryIsInteractive && isPlacingLeather}
              hoverCell={primaryIsInteractive ? placementCell : null}
              onHoverCell={setHoverCell}
              onClickCell={handleQuiltCellClick}
              onRightClickRotate={rotateSelected}
              touchPlacement={isTouch}
              onDragGhost={handleDragGhost}
            />
          </div>

          <div className="pw-score-strip">
            <span>
              Buttons: <strong>+{primaryScore.buttons}</strong>
            </span>
            <span>
              7×7 Bonus: <strong>+{primaryScore.sevenBySevenBonus}</strong>
            </span>
            <span>
              Empty ({primaryScore.emptySpaces}):{' '}
              <strong className="is-neg">−{primaryScore.emptyPenalty}</strong>
            </span>
            <span>
              Net: <strong className="is-gold">{primaryScore.finalScore}</strong>
            </span>
          </div>
          </>
          )}
        </section>

        {/* CENTER COLUMN: 54-SPACE SPIRAL TIME BOARD + NEXT-3 MARKET */}
        <section
          className={`pw-col-center ${setupChoreo.waveClass('time', 'drop')}`}
          aria-label="Time Board and Available Patches"
        >
          {isPhone ? (
            <div className="pw-timeboard-stage">{timeBoard}</div>
          ) : (
            timeBoard
          )}

          <div
            className={`pw-market-box ${setupChoreo.waveClass('market', 'slide')}`}
          >
            <div className="pw-market-head">
              <div className="pw-market-title">
                <img
                  src={PATCHWORK_ASSETS.tokens.neutralSpool}
                  alt="Neutral Spool"
                  className="pw-token-sm"
                />
                <strong>Next 3 Available Patches</strong>
              </div>
              <span className="pw-market-hint">
                {isTouch ? 'Tap a patch to pick it up' : 'Click patch or press 1–3'}
              </span>
            </div>

            <div className="pw-market-grid">
              {availablePatches.length === 0 ? (
                <div className="pw-market-empty">
                  All 33 fabric patches have been stitched! Advance to finish.
                </div>
              ) : (
                availablePatches.map((av) => {
                  const isSelected = selectedCircleIdx === av.circleIndex;
                  const canPick = canActLocally && !isPlacingLeather && av.isLegal;

                  return (
                    /* Non-interactive card wrapper with sibling primary Select & corner Inspect buttons (0 nested buttons!) */
                    <div
                      key={av.patch.id}
                      className={`pw-market-card ${isSelected ? 'is-selected' : ''} ${
                        !av.isLegal ? 'is-disabled' : ''
                      }`}
                      onMouseEnter={
                        // A tap leaves :hover stuck on touch; selecting the patch previews its move.
                        isTouch ? undefined : () => setHoveredMarketIdx(av.circleIndex)
                      }
                      onMouseLeave={isTouch ? undefined : () => setHoveredMarketIdx(null)}
                    >
                      <button
                        type="button"
                        className="pw-market-select-btn"
                        disabled={!canPick}
                        onClick={() => {
                          if (!canPick) return;
                          setFocusedQuiltId(actingPlayerId);
                          setSelectedCircleIdx((prev) =>
                            prev === av.circleIndex ? null : av.circleIndex
                          );
                          setRotation(0);
                          setFlipped(false);
                          setHoverCell(
                            isTouch ? firstTouchSquare(av.patch.cells) : { row: 0, col: 0 }
                          );
                          if (isPhone) setPhoneView('quilt');
                        }}
                      >
                        <div className="pw-card-top">
                          <span className="pw-slot-key">{av.circleIndex + 1}</span>
                          <span className="pw-card-name">{av.patch.name}</span>
                        </div>

                        <div className="pw-card-art">
                          <PatchTileArt
                            cells={av.patch.cells}
                            color={av.patch.color}
                            accent={av.patch.accent}
                            pattern={av.patch.pattern}
                            buttonIncome={av.patch.buttonIncome}
                            cellSize={20}
                            showButtons
                          />
                        </div>

                        <div className="pw-card-costs">
                          <span
                            className={`pw-cost-chip is-btn ${
                              !av.canAfford ? 'is-short' : ''
                            }`}
                            title="Button cost"
                          >
                            <img
                              src={PATCHWORK_ASSETS.tokens.button1}
                              alt=""
                              className="pw-token-xs"
                            />
                            {av.patch.buttonCost}
                          </span>
                          <span className="pw-cost-chip is-time" title="Time spaces">
                            <Clock size={11} /> {av.patch.timeCost}
                          </span>
                          {av.patch.buttonIncome > 0 && (
                            <span
                              className="pw-cost-chip is-inc"
                              title="Button income per trigger"
                            >
                              +{av.patch.buttonIncome}
                            </span>
                          )}
                        </div>

                        {av.disabledReason ? (
                          <div className="pw-card-reason">
                            {isPhone
                              ? !av.canAfford && !av.canFit
                                ? `Need ${av.patch.buttonCost} · no fit`
                                : !av.canAfford
                                ? `Need ${
                                    av.patch.buttonCost -
                                    gameState.players[actingPlayerId].buttons
                                  } more`
                                : 'No space'
                              : av.disabledReason}
                          </div>
                        ) : (
                          <div className="pw-card-footer-tag">
                            {isSelected && !isTouch
                              ? 'Click quilt to stitch'
                              : av.preview.nextTurnIsMine
                              ? isPhone
                                ? `${av.patch.cells.length} sq · Extra turn`
                                : 'Stitch · Extra Turn!'
                              : `${av.patch.cells.length} sq · To #${av.preview.toPos}`}
                          </div>
                        )}
                      </button>

                      {/* Sibling inspect button (positioned cleanly in top-right corner, never nested!) */}
                      <button
                        type="button"
                        className="pw-card-inspect-btn"
                        aria-label={`Inspect ${av.patch.name}`}
                        title={`Inspect ${av.patch.name}`}
                        onClick={() =>
                          setHelpTarget({ kind: 'patch', patchId: av.patch.id })
                        }
                      >
                        <Info size={12} />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </section>

        {/* RIGHT COLUMN: OPPONENT 9x9 QUILT + MATCH DASHBOARD */}
        <section
          className={`pw-col-secondary ${setupChoreo.waveClass('boards', 'deal')}`}
          aria-label={`${secondaryPlayer.name}'s quilt overview`}
        >
          <div className="pw-quilt-header is-compact">
            <div className="pw-player-ident">
              <img
                src={
                  secondaryQuiltId === 'p1'
                    ? PATCHWORK_ASSETS.tokens.tokenP1
                    : PATCHWORK_ASSETS.tokens.tokenP2
                }
                alt={secondaryPlayer.name}
                className="pw-token-sm"
              />
              <div>
                <div className="pw-player-name-row">
                  <strong>{secondaryPlayer.name}</strong>
                  {actingPlayerId === secondaryQuiltId &&
                    gameState.phase === 'playing' && (
                      <span className="pw-active-dot">ACTIVE</span>
                    )}
                </div>
                <span className="pw-player-sub">
                  Space {secondaryPlayer.timePos}/{TRACK_LAST_SPACE} ·{' '}
                  {secondaryIsAutoma
                    ? `${automa?.deck === 'tactical' ? 'Tactical' : 'Normal'} · Level ${automa ? ROMAN[automa.level] : ''}`
                    : `${secondaryScore.filledSpaces}/81`}
                </span>
              </div>
            </div>
            {!automa && (
            <button
              type="button"
              className="pw-swap-view-btn"
              onClick={() =>
                setFocusedQuiltId((prev) =>
                  (prev ?? primaryQuiltId) === 'p1' ? 'p2' : 'p1'
                )
              }
              title="Swap which quilt is enlarged on the left"
            >
              <ArrowLeftRight size={13} /> Focus
            </button>
            )}
          </div>

          <div className="pw-opp-stats-row">
            <div className="pw-mini-stat">
              <small>Buttons</small>
              <strong>{secondaryPlayer.buttons}</strong>
            </div>
            {secondaryIsAutoma && automa ? (
              <>
                <div className="pw-mini-stat" title="Patches with buttons">
                  <small>W/ btns</small>
                  <strong>{automa.patchesWithButtons.length}</strong>
                </div>
                <div className="pw-mini-stat" title="Patches without buttons (incl. leather)">
                  <small>Plain</small>
                  <strong>{automa.patchesWithoutButtons.length + automa.leatherPatches}</strong>
                </div>
              </>
            ) : (
              <>
            <div className="pw-mini-stat">
              <small>Income</small>
              <strong>+{secondaryPlayer.buttonIncome}</strong>
            </div>
            <div className="pw-mini-stat">
              <small>Empty</small>
              <strong>{secondaryScore.emptySpaces}</strong>
            </div>
              </>
            )}
            <div className="pw-mini-stat is-gold">
              <small>Est. Pts</small>
              <strong>{secondaryScore.finalScore}</strong>
            </div>
          </div>

          {secondaryIsAutoma ? (
            automaPanel('side')
          ) : (
            <div className="pw-secondary-quilt-stage">
              <QuiltBoard player={secondaryPlayer} interactive={false} compact />
            </div>
          )}

          {/* Track Milestones Quick Card */}
          <div className="pw-milestones-card">
            <div className="pw-milestones-row">
              <img
                src={PATCHWORK_ASSETS.tokens.bonus7x7}
                alt="7x7 Bonus"
                className="pw-token-md"
              />
              <div>
                <strong>7×7 Master Quilt Bonus</strong>
                <span>
                  {gameState.sevenBySevenClaimedBy
                    ? `Claimed by ${gameState.players[gameState.sevenBySevenClaimedBy].name} (+7 pts)`
                    : automa && automa.bonusMarkerSpace !== null
                    ? `Fill a 7×7 square before ${gameState.players[automa.playerId].name} reaches Space ${automa.bonusMarkerSpace}`
                    : 'First to fill any 7×7 square wins +7 buttons'}
                </span>
              </div>
            </div>
            <div className="pw-milestones-row">
              <img
                src={PATCHWORK_ASSETS.tokens.leatherPatch}
                alt="Leather patches"
                className="pw-token-md"
              />
              <div>
                <strong>
                  Leather Patches ({5 - gameState.claimedLeatherSpaces.length}/5 left)
                </strong>
                <span>
                  Spaces{' '}
                  {[20, 26, 32, 44, 50]
                    .filter((s) => !gameState.claimedLeatherSpaces.includes(s))
                    .join(', ') || 'All claimed'}
                </span>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* ─── BOTTOM STRIP: CLOCKWISE PATCH RING QUEUE ─────────────── */}
      <footer
        className={`pw-ring-bar ${setupChoreo.waveClass('market', 'slide')}`}
        aria-label="Upcoming patches clockwise around the ring"
      >
        <div className="pw-ring-label">
          <img
            src={PATCHWORK_ASSETS.tokens.neutralSpool}
            alt="Ring order"
            className="pw-token-xs"
          />
          <span>
            {isPhone
              ? `Next in the ring (${upcomingCircleIds.length})`
              : `Upcoming Ring (${upcomingCircleIds.length} behind next 3)`}
          </span>
        </div>
        <div className="pw-ring-scroll">
          {upcomingCircleIds.length === 0 ? (
            <span className="pw-ring-empty">No further patches waiting behind the active 3.</span>
          ) : (
            upcomingCircleIds.map((pid, i) => {
              const p = PATCH_BY_ID[pid];
              if (!p) return null;
              return (
                <button
                  key={pid}
                  type="button"
                  className="pw-ring-chip"
                  onClick={() => setHelpTarget({ kind: 'patch', patchId: pid })}
                  title={`+${i + 4} clockwise: ${p.name} — Cost ${p.buttonCost}, Time ${p.timeCost}, Income +${p.buttonIncome}`}
                >
                  <span className="pw-ring-pos">+{i + 4}</span>
                  <div className="pw-ring-mini-art">
                    <PatchTileArt
                      cells={p.cells}
                      color={p.color}
                      accent={p.accent}
                      pattern={p.pattern}
                      buttonIncome={p.buttonIncome}
                      cellSize={10}
                      showButtons={false}
                    />
                  </div>
                  <span className="pw-ring-nums">
                    {p.buttonCost}b · {p.timeCost}t
                    {p.buttonIncome > 0 ? ` · +${p.buttonIncome}` : ''}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </footer>

      {/* ─── PHONE: THUMB-REACH ACTION ROW UNDER THE PATCH DOCK ───── */}
      {isPhone && (
        <div className="pw-phone-actions">
          {gameState.phase === 'game-over' ? (
            <>
              <button type="button" className="pw-secondary-btn" onClick={openScoreSummary}>
                <Trophy size={16} /> Score Summary
              </button>
              <button type="button" className="pw-primary-btn" onClick={handleNewGame}>
                New Match
              </button>
            </>
          ) : !canActLocally ? (
            <div className="pw-phone-wait">
              {actingPlayer?.ai ? <Bot size={15} /> : <Clock size={15} />}
              <span>Waiting for {actingPlayer?.name}…</span>
            </div>
          ) : (isPlacingLeather || selectedPatch) && !actingQuiltInView ? (
            <>
              {selectedPatch && (
                <button type="button" className="pw-ghost-btn" onClick={cancelSelected}>
                  <X size={16} /> Cancel
                </button>
              )}
              <button
                type="button"
                className="pw-primary-btn pw-confirm-btn"
                onClick={showActingQuilt}
              >
                Back to Your Quilt
              </button>
            </>
          ) : isPlacingLeather ? (
            <button
              type="button"
              className="pw-primary-btn pw-confirm-btn"
              disabled={!canConfirmPlacement}
              onClick={confirmPlacement}
            >
              <Check size={17} />
              {placementCell ? 'Stitch Leather Patch Here' : 'Tap an Empty Square First'}
            </button>
          ) : selectedPatch ? (
            <>
              <button type="button" className="pw-ghost-btn" onClick={cancelSelected}>
                <X size={16} /> Cancel
              </button>
              <button type="button" className="pw-tool-btn" onClick={rotateSelected}>
                <RotateCw size={16} /> Rotate
              </button>
              <button type="button" className="pw-tool-btn" onClick={flipSelected}>
                <FlipHorizontal2 size={16} /> Flip
              </button>
              <button
                type="button"
                className="pw-primary-btn pw-confirm-btn"
                disabled={!canConfirmPlacement}
                onClick={confirmPlacement}
              >
                <Check size={17} /> Stitch
              </button>
            </>
          ) : advancePreview ? (
            <button
              type="button"
              className="pw-advance-btn"
              onClick={() => dispatchAction({ type: 'ADVANCE', playerId: actingPlayerId })}
            >
              <Footprints size={16} />
              <span>
                Advance to Space {advancePreview.toPos} (+{advancePreview.advanceButtons} btn
                {advancePreview.incomeButtons > 0
                  ? ` & +${advancePreview.incomeButtons} inc`
                  : ''}
                {advancePreview.leatherSpaces.length > 0 ? ' + Leather!' : ''})
              </span>
            </button>
          ) : null}
        </div>
      )}

      {/* ─── CHRONICLE SLIDE-OVER DRAWER ──────────────────────────── */}
      {showChronicle && (
        <aside
          className="pw-chronicle-drawer"
          role="dialog"
          aria-modal="false"
          aria-label="Patchwork Chronicle Log"
        >
          <div className="pw-chronicle-head">
            <strong>
              <ScrollText size={15} /> Stitch Chronicle
            </strong>
            <button
              type="button"
              className="pw-icon-close"
              onClick={() => setShowChronicle(false)}
              aria-label="Close chronicle log"
            >
              <X size={16} />
            </button>
          </div>
          <div className="pw-chronicle-list">
            {[...gameState.log].reverse().map((entry) => (
              <div
                key={entry.id}
                className={`pw-log-entry tone-${entry.tone ?? 'normal'}`}
              >
                <span className="pw-log-turn">T{entry.turn}</span>
                <p>{entry.text}</p>
              </div>
            ))}
          </div>
        </aside>
      )}

      {/* ─── NON-BLOCKING BOTTOM-RIGHT AI SPOTLIGHT TOAST ─────────── */}
      {aiToast &&
        !showChronicle &&
        !activeCutscene &&
        // On phones the toast sits over the prompt line, so it steps aside while placing.
        !(isPhone && (selectedPatch !== null || isPlacingLeather)) && (
        <div className="pw-ai-toast" role="status" aria-live="polite">
          <Bot size={14} />
          <span>{aiToast}</span>
        </div>
      )}

      {/* ─── SETUP CHOREOGRAPHY TOAST ─────────────────────────────── */}
      <SetupStageToast setup={setupChoreo} />

      {/* ─── CUTSCENES, HOTKEYS & HELP MODALS ─────────────────────── */}
      {renderCutscene()}

      {helpTarget && (
        <PatchworkHelpCard
          target={helpTarget}
          onClose={() => setHelpTarget(null)}
        />
      )}

      {showHotkeys && (
        <HotkeysGuideModal
          title="Patchwork Keyboard Controls"
          subtitle="Stitch, rotate, flip, and advance smoothly without leaving the keyboard."
          accentColor="#d97736"
          shortcuts={PATCHWORK_HOTKEYS}
          onClose={() => setShowHotkeys(false)}
        />
      )}
    </div>
  );
};
