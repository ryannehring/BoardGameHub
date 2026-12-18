import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Check,
  CheckCircle2,
  Crown,
  HelpCircle,
  Info,
  Keyboard,
  Link2,
  LogOut,
  Play,
  Radio,
  RotateCcw,
  Sparkles,
  Swords,
  Trophy,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { buildRoomInviteUrl } from '../../hub/lanNetwork';
import {
  ActiveRoomSummary,
  fetchActiveRooms,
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
import { isTypingInInput, useCutscenesPreference } from '../../hub/useTabletopPreferences';
import { resolveGameSeed } from '../../hub/random';
import { GameAppProps } from '../../hub/types';
import { useLanRoom } from '../../hub/useLanRoom';
import {
  SetupStageToast,
  useSetupChoreography,
  type SetupWave,
} from '../../hub/useSetupChoreography';
import {
  buyBlackMarketTile,
  canEndPlayerTurn,
  circularDieDistance,
  createCobGame,
  describeTile,
  endPlayerTurn,
  getActivePlayer,
  getLegalPlacementHexes,
  getPhaseLetter,
  getPlayer,
  getWorkersNeededForDie,
  hasKnowledge,
  resolveBuildingTakeTile,
  resolveCityHallPlace,
  resolveShipChooseDepot,
  resolveStorageReplace,
  resolveWarehouseSell,
  runCobAiStep,
  skipCastleFreeAction,
  useDiePlaceTile,
  useDieSellGoods,
  useDieTakeTile,
  useDieTakeWorkers,
} from './cobEngine';
import { COB_CUTOUT_ASSETS } from './cobCutoutAssets';
import {
  DieFaceSvg,
  GoodsCrateBadge,
  HexTileSvg,
  IconHelpModal,
  InspectorTarget,
  MiniEstateSvg,
  ResourceInspectorModal,
  SilverlingTokenIcon,
  WorkerTokenIcon,
} from './CobIcons';
import './cobTheme.css';
import {
  BUILDING_META,
  CATEGORY_META,
  ESTATE_LIST,
  ESTATE_MAPS,
  GOODS_META,
  KNOWLEDGE_TILES,
  PHASE_COMPLETION_BONUS,
  PHASE_LETTERS,
} from './data';
import { EstateBoard } from './EstateBoard';
import { CobGameState, CobPlayerState, GoodsTile, HexTile } from './types';

interface RoundAnimState {
  key: string;
  phaseLetter: string;
  roundInPhase: number;
  whiteDie: 1 | 2 | 3 | 4 | 5 | 6;
  good: GoodsTile | null;
  stage: 'rolling' | 'flying' | 'landed';
  flight?: {
    startX: number;
    startY: number;
    endX: number;
    endY: number;
    started: boolean;
  };
}

interface PendingStorageWarn {
  tile: HexTile;
  actionSummary: string;
  confirm: () => void;
}

const GAME_ID = 'castles-of-burgundy';

const COB_HOTKEYS: HotkeySpec[] = [
  { keys: ['1', '2'], label: 'Select your first or second Action Die' },
  { keys: ['E'], label: 'End Turn (when both dice are spent)' },
  { keys: ['P'], label: 'Peek Board during Region / Sale cutscene' },
  { keys: ['G'], label: 'Open Icon & Rules Guide' },
  { keys: ['C'], label: 'Toggle Action Cutscenes ON / OFF' },
  { keys: ['?'], label: 'Open or close Keyboard Hotkeys' },
  { keys: ['Esc'], label: 'Close modals or inspectors' },
];

interface CobClashEvent {
  id: number;
  title: string;
  subtitle: string;
  playerName: string;
  vpDelta: number;
  vpAfter: number;
  imgUrl: string;
  badge: string;
}

const COB_SETUP_WAVES: readonly SetupWave[] = [
  { id: 'board', label: 'Unfolding Central Board & Estate Hex Grid…', delayMs: 0 },
  { id: 'depots', label: 'Stocking Numbered Depots & Black Market…', delayMs: 360 },
  { id: 'estates', label: 'Preparing Player Estates & Storage…', delayMs: 920 },
  { id: 'dice', label: 'Setting Turn Order, Dice & Round Controls…', delayMs: 1500 },
];

export const CastlesOfBurgundyApp: React.FC<GameAppProps> = ({
  initialRoomCode,
  onBackHome,
}) => {
  // === ALL HOOKS AT TOP (NEVER AFTER EARLY RETURNS) ===
  const [gameState, setGameState] = useState<CobGameState | null>(null);
  const [setupRunSeq, setSetupRunSeq] = useState<number>(0);
  const [setupMode, setSetupMode] = useState<'ai' | 'local' | 'lan'>(
    initialRoomCode ? 'lan' : 'ai'
  );
  const [totalPhases, setTotalPhases] = useState<3 | 5>(5);
  const [seedInput, setSeedInput] = useState<string>('');

  // Solo vs AI setup
  const [aiOpponents, setAiOpponents] = useState<number>(1);
  const [soloName, setSoloName] = useState<string>('Duke');
  const [soloEstate, setSoloEstate] = useState<string>('estate_1');

  // Local hot-seat setup
  const [localCount, setLocalCount] = useState<number>(2);
  const [localPlayers, setLocalPlayers] = useState<
    { name: string; estateId: string }[]
  >([
    { name: 'Player 1', estateId: 'estate_1' },
    { name: 'Player 2', estateId: 'estate_1' },
    { name: 'Player 3', estateId: 'estate_2' },
    { name: 'Player 4', estateId: 'estate_3' },
  ]);

  // LAN setup
  const [lanName, setLanName] = useState<string>('Duke');
  const [roomCodeInput, setRoomCodeInput] = useState<string>(
    initialRoomCode || 'BURGUNDY'
  );
  const [activeRooms, setActiveRooms] = useState<ActiveRoomSummary[]>([]);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);

  // In-game UI selection state
  const [selectedDieId, setSelectedDieId] = useState<string | null>(null);
  const [selectedStorageIdx, setSelectedStorageIdx] = useState<number | null>(null);
  const [buyWithSilverMode, setBuyWithSilverMode] = useState<boolean>(false);
  const [viewedPlayerId, setViewedPlayerId] = useState<string | null>(null);
  const [showHelp, setShowHelp] = useState<boolean>(false);
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } =
    useCutscenesPreference('castles-of-burgundy');
  const [showHotkeys, setShowHotkeys] = useState(false);
  const [clashEvent, setClashEvent] = useState<CobClashEvent | null>(null);
  const [clashPeek, setClashPeek] = useState(false);
  const prevCobRef = useRef<CobGameState | null>(null);
  const clashSeqRef = useRef(0);
  const cobHotkeyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  const [inspectorTarget, setInspectorTarget] = useState<InspectorTarget | null>(null);
  const [storageFullWarn, setStorageFullWarn] = useState<PendingStorageWarn | null>(null);
  const setInspectedTile = useCallback((tile: HexTile | null) => {
    setInspectorTarget(tile ? { kind: 'tile', tile } : null);
  }, []);

  // Round-transition animation state (White Die roll -> Goods flying to Depot -> Player Dice roll)
  const [roundAnim, setRoundAnim] = useState<RoundAnimState | null>(null);
  const lastAnimatedRoundKeyRef = useRef<string | null>(null);
  const flightOriginRef = useRef<HTMLDivElement | null>(null);

  const lan = useLanRoom<CobGameState>({
    gameType: GAME_ID,
    initialRoomCode,
    setLocalState: setGameState,
    maxPlayers: 4,
    onStateSync: (syncedState, payload, isInitial) => {
      if (syncedState) {
        setGameState(syncedState);
        if (isInitial) {
          const myPid = Object.entries(payload.seatOwners || {}).find(
            ([, cid]) => cid === lan.clientId
          )?.[0];
          if (myPid) setViewedPlayerId(myPid);
        }
      } else {
        setGameState(null);
      }
    },
  });

  // Poll active LAN rooms while on setup screen
  useEffect(() => {
    if (gameState || lan.phase === 'lobby') return;
    let alive = true;
    const load = async () => {
      const list = await fetchActiveRooms(GAME_ID);
      if (alive) setActiveRooms(list);
    };
    load();
    const t = setInterval(load, 3500);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [gameState, lan.phase]);

  // Staged tabletop setup waves: Central Board & Estate Hex Grid -> Depots & Black Market -> Estates & Storage -> Turn Order, Dice & Controls
  const setupAnim = useSetupChoreography({
    matchKey:
      gameState && lan.phase !== 'lobby'
        ? `${gameState.seed}-${setupRunSeq}`
        : null,
    waves: COB_SETUP_WAVES,
    enabled: Boolean(
      gameState &&
        lan.phase !== 'lobby' &&
        gameState.phaseIndex === 0 &&
        gameState.roundInPhase === 1 &&
        !gameState.gameOver
    ),
    settleDurationMs: 560,
  });

  // Escape/Space skips setup animation; Escape closes modals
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
        setStorageFullWarn(null);
        setInspectorTarget(null);
        setShowHelp(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setupAnim.isAnimating, setupAnim.skip]);

  // Clear pre-grab warning if active player/turn changes
  useEffect(() => {
    setStorageFullWarn(null);
  }, [gameState?.currentTurnIndex, gameState?.phaseIndex, gameState?.roundInPhase, gameState?.pending?.type]);

  const { mutateShared } = lan;

  // Trigger White Die roll + Goods flight animation whenever a new round starts
  const currentRoundKey = gameState
    ? `${gameState.phaseIndex}-${gameState.roundInPhase}`
    : null;

  useEffect(() => {
    if (!gameState || gameState.gameOver || !currentRoundKey) {
      lastAnimatedRoundKeyRef.current = null;
      setRoundAnim(null);
      return;
    }
    // Wait for staged tabletop setup waves to finish before rolling the opening White Die
    if (setupAnim.isAnimating) return;
    if (lastAnimatedRoundKeyRef.current === currentRoundKey) return;
    lastAnimatedRoundKeyRef.current = currentRoundKey;
    if (!cutscenesEnabled) {
      setRoundAnim(null);
      return;
    }

    const targetDepot = gameState.whiteDie;
    const deliveredGood =
      gameState.lastRoundGood ??
      gameState.depots[targetDepot].goods[gameState.depots[targetDepot].goods.length - 1] ??
      null;
    const pLetter = getPhaseLetter(gameState);

    setRoundAnim({
      key: currentRoundKey,
      phaseLetter: pLetter,
      roundInPhase: gameState.roundInPhase,
      whiteDie: targetDepot,
      good: deliveredGood,
      stage: 'rolling',
    });

    let finished = false;
    let rafId1: number | null = null;
    let rafId2: number | null = null;
    let landTimer: ReturnType<typeof setTimeout> | null = null;
    let clearTimer: ReturnType<typeof setTimeout> | null = null;

    const flyTimer = setTimeout(() => {
      if (!deliveredGood) {
        setRoundAnim((prev) => (prev && prev.key === currentRoundKey ? { ...prev, stage: 'landed' } : prev));
        clearTimer = setTimeout(() => {
          finished = true;
          setRoundAnim((prev) => (prev && prev.key === currentRoundKey ? null : prev));
        }, 550);
        return;
      }

      const originEl = flightOriginRef.current;
      const destEl = document.querySelector(`[data-cob-depot-goods="${targetDepot}"]`) as HTMLElement | null;
      const originRect = originEl?.getBoundingClientRect();
      const destRect = destEl?.getBoundingClientRect();

      const startX = originRect ? originRect.left + originRect.width / 2 : window.innerWidth / 2;
      const startY = originRect ? originRect.top + originRect.height / 2 : 195;
      const endX = destRect ? destRect.left + Math.min(destRect.width - 14, 28) : window.innerWidth / 2;
      const endY = destRect ? destRect.top + destRect.height / 2 : 120;

      setRoundAnim((prev) =>
        prev && prev.key === currentRoundKey
          ? {
              ...prev,
              stage: 'flying',
              flight: { startX, startY, endX, endY, started: false },
            }
          : prev
      );

      rafId1 = requestAnimationFrame(() => {
        rafId2 = requestAnimationFrame(() => {
          setRoundAnim((prev) =>
            prev && prev.key === currentRoundKey && prev.flight
              ? { ...prev, flight: { ...prev.flight, started: true } }
              : prev
          );
        });
      });

      landTimer = setTimeout(() => {
        setRoundAnim((prev) =>
          prev && prev.key === currentRoundKey ? { ...prev, stage: 'landed' } : prev
        );
        clearTimer = setTimeout(() => {
          finished = true;
          setRoundAnim((prev) => (prev && prev.key === currentRoundKey ? null : prev));
        }, 560);
      }, 660);
    }, 860);

    return () => {
      if (!finished) {
        lastAnimatedRoundKeyRef.current = null;
      }
      clearTimeout(flyTimer);
      if (landTimer) clearTimeout(landTimer);
      if (clearTimer) clearTimeout(clearTimer);
      if (rafId1 !== null) cancelAnimationFrame(rafId1);
      if (rafId2 !== null) cancelAnimationFrame(rafId2);
    };
  }, [currentRoundKey, gameState?.gameOver, setupAnim.isAnimating, cutscenesEnabled]);

  // Detect major Estate Region Completion / Goods Sale bursts (unshift order: log[0] is newest)
  useEffect(() => {
    const prev = prevCobRef.current;
    prevCobRef.current = gameState;
    if (!gameState) {
      setClashEvent(null);
      setClashPeek(false);
      return;
    }
    if (!cutscenesEnabled || !prev) return;
    const latest = gameState.log[0];
    if (!latest || latest.id === prev.log[0]?.id) return;

    const scorer = gameState.players.find((p) => {
      const oldP = prev.players.find((op) => op.id === p.id);
      return oldP && p.vp - oldP.vp >= 4;
    });
    const isSaleOrRegion = /completed|sold|bonus|shipped/i.test(latest.message);
    if (!scorer && !isSaleOrRegion) return;

    const targetPlayer = scorer ?? getActivePlayer(gameState);
    const oldVp = prev.players.find((op) => op.id === targetPlayer.id)?.vp ?? targetPlayer.vp;
    const delta = Math.max(0, targetPlayer.vp - oldVp);
    if (delta === 0 && !/completed/i.test(latest.message)) return;

    const isSold = /sold/i.test(latest.message);
    const isYou = targetPlayer.name === 'You';
    clashSeqRef.current += 1;
    setClashEvent({
      id: clashSeqRef.current,
      title: isSold
        ? `${targetPlayer.name} ${isYou ? 'Sell' : 'Sells'} Goods (+${delta} VP)!`
        : `${targetPlayer.name} ${isYou ? 'Score' : 'Scores'} Estate Bonus (+${delta} VP)!`,
      subtitle: latest.message,
      playerName: targetPlayer.name,
      vpDelta: delta,
      vpAfter: targetPlayer.vp,
      imgUrl: isSold
        ? COB_CUTOUT_ASSETS.tokens.silverling
        : COB_CUTOUT_ASSETS.tokens.hexBackStandard,
      badge: isSold ? 'GOODS SOLD' : 'ESTATE BONUS',
    });
    setClashPeek(false);
  }, [gameState, cutscenesEnabled]);

  useEffect(() => {
    if (!cutscenesEnabled) {
      setClashEvent(null);
      setClashPeek(false);
    }
  }, [cutscenesEnabled]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => cobHotkeyRef.current(e);
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  // Auto-run AI steps smoothly (wait while setup waves, clash cutscene, or round-start die roll & goods flight plays)
  useEffect(() => {
    if (!gameState || gameState.gameOver || lan.roomId || setupAnim.isAnimating || clashEvent) return;
    if (roundAnim && roundAnim.stage !== 'landed') return;
    const pendingAi =
      gameState.pending && getPlayer(gameState, gameState.pending.playerId).isAi;
    const activeAi = !gameState.pending && getActivePlayer(gameState).isAi;
    if (!pendingAi && !activeAi) return;

    const timer = setTimeout(() => {
      setGameState((prev) => (prev ? runCobAiStep(prev) : prev));
    }, 520);
    return () => clearTimeout(timer);
  }, [gameState, lan.roomId, roundAnim, setupAnim.isAnimating, clashEvent]);

  // Auto-select first unused die and sync viewed estate on turn change (local/AI mode)
  useEffect(() => {
    if (!gameState) return;
    const active = getActivePlayer(gameState);
    if (!lan.roomId && !active.isAi) {
      setViewedPlayerId(active.id);
    }
    const stillValid = active.dice.some((d) => d.id === selectedDieId && !d.used);
    if (!stillValid) {
      const firstUnused = active.dice.find((d) => !d.used);
      setSelectedDieId(firstUnused?.id ?? null);
    }
    if (selectedStorageIdx !== null && !active.storage[selectedStorageIdx]) {
      setSelectedStorageIdx(null);
    }
  }, [gameState, lan.roomId, selectedDieId, selectedStorageIdx]);

  const handleCopyLink = () => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(buildRoomInviteUrl()).catch(() => {});
    }
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  const handleStartSoloAi = () => {
    const aiNames = ['Baroness Claire', 'Count Henri', 'Marquis Luc'];
    const aiEstates = ['estate_1', 'estate_2', 'estate_3'];
    const players = [
      { name: soloName.trim() || 'Duke', estateId: soloEstate, isAi: false },
      ...Array.from({ length: aiOpponents }, (_, i) => ({
        name: aiNames[i],
        estateId: aiEstates[i],
        isAi: true,
      })),
    ];
    const fresh = createCobGame({ players, totalPhases, seed: resolveGameSeed(seedInput) });
    setSetupRunSeq((n) => n + 1);
    setGameState(fresh);
    setViewedPlayerId(fresh.players[0].id);
    setUrlParams(GAME_ID, null);
  };

  const handleStartLocal = () => {
    const fresh = createCobGame({
      players: localPlayers.slice(0, localCount).map((p, i) => ({
        name: p.name.trim() || `Player ${i + 1}`,
        estateId: p.estateId,
        isAi: false,
      })),
      totalPhases,
      seed: resolveGameSeed(seedInput),
    });
    setSetupRunSeq((n) => n + 1);
    setGameState(fresh);
    setViewedPlayerId(fresh.players[0].id);
    setUrlParams(GAME_ID, null);
  };

  const handleStartLanGame = async () => {
    if (!lan.lobby || lan.lobby.members.length < 2) {
      lan.setError('Need at least 2 players in the lobby to start.');
      return;
    }
    const phasesVal = lan.lobby.settings?.totalPhases === 3 ? 3 : 5;
    const fresh = createCobGame({
      players: lan.lobby.members.map((m, idx) => ({
        name: m.name.trim() || `Player ${idx + 1}`,
        estateId:
          typeof m.meta?.estateId === 'string' ? m.meta.estateId : 'estate_1',
        isAi: false,
      })),
      totalPhases: phasesVal,
      seed: resolveGameSeed(seedInput),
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
    setGameState(null);
    setSelectedDieId(null);
    setSelectedStorageIdx(null);
    setBuyWithSilverMode(false);
  };

  // === LAN LOBBY SCREEN (DIGIDICED PARCHMENT STYLE) ===
  if (lan.roomId && lan.phase === 'lobby' && lan.lobby) {
    const me = lan.lobby.members.find((m) => m.clientId === lan.clientId) ?? null;
    const isHost = lan.lobby.hostClientId === lan.clientId;
    const myEstate =
      typeof me?.meta?.estateId === 'string' ? me.meta.estateId : 'estate_1';
    const lobbyPhases = lan.lobby.settings?.totalPhases === 3 ? 3 : 5;
    const canStart = lan.lobby.members.length >= 2;

    return (
      <div className="cob-shell" style={{ padding: '24px 16px' }}>
        <div style={{ maxWidth: 880, width: '100%', margin: '0 auto' }}>
          <div className="cob-burgundy-ribbon" style={{ padding: '16px 24px', textAlign: 'center', marginBottom: 16 }}>
            <h1 className="font-display" style={{ margin: '0 0 4px', fontSize: 30, color: '#fde9b2' }}>
              The Castles of Burgundy — LAN Lobby
            </h1>
            <p style={{ margin: 0, fontSize: 13.5, opacity: 0.9 }}>
              Choose your Estate map below. Each player controls only their own Estate.
            </p>
          </div>

          <div
            className="cob-parchment-panel"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
              padding: '12px 16px',
              marginBottom: 14,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span style={{ color: '#166534', fontWeight: 900, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Wifi size={15} /> ROOM: {lan.roomId}
              </span>
              <span style={{ fontSize: 12.5, fontWeight: 700, color: '#5c3d1e' }}>
                {lan.lobby.members.length}/4 Players ({lan.clientsCount} online)
              </span>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="cob-btn-brass" onClick={handleCopyLink}>
                {copiedLink ? <Check size={13} /> : <Link2 size={13} />}
                {copiedLink ? 'Copied!' : 'Copy Invite Link'}
              </button>
              <button type="button" className="cob-btn-parchment" onClick={handleExitToSetup}>
                <LogOut size={13} /> Leave
              </button>
            </div>
          </div>

          {lan.error && (
            <div
              style={{
                padding: '8px 12px',
                marginBottom: 12,
                borderRadius: 8,
                background: '#7f1d1d',
                color: '#fef2f2',
                fontSize: 12.5,
                fontWeight: 700,
              }}
            >
              {lan.error}
            </div>
          )}

          <div className="cob-parchment-panel" style={{ padding: 16, marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
              <span style={{ fontSize: 12, fontWeight: 900, color: '#5c1018', letterSpacing: '0.06em' }}>
                PLAYERS IN LOBBY
              </span>
              {isHost ? (
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className={lobbyPhases === 5 ? 'cob-btn-burgundy' : 'cob-btn-parchment'}
                    onClick={() => lan.updateSettings({ totalPhases: 5 })}
                  >
                    Full Game (5 Phases A–E)
                  </button>
                  <button
                    type="button"
                    className={lobbyPhases === 3 ? 'cob-btn-burgundy' : 'cob-btn-parchment'}
                    onClick={() => lan.updateSettings({ totalPhases: 3 })}
                  >
                    Quick Game (3 Phases A–C)
                  </button>
                </div>
              ) : (
                <span style={{ fontSize: 12, color: '#5c3d1e', fontWeight: 700 }}>
                  Length: {lobbyPhases} Phases
                </span>
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
              {lan.lobby.members.map((m) => {
                const isMe = m.clientId === lan.clientId;
                const estId =
                  typeof m.meta?.estateId === 'string' ? m.meta.estateId : 'estate_1';
                return (
                  <div
                    key={m.clientId}
                    className="cob-parchment-inset"
                    style={{
                      padding: 10,
                      borderColor: isMe ? '#8c1b27' : '#ad844f',
                      borderWidth: isMe ? 2 : 1.5,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginBottom: 6 }}>
                      {isMe ? (
                        <input
                          className="cob-input"
                          style={{ padding: '4px 8px', fontSize: 13 }}
                          value={m.name}
                          onChange={(e) => lan.updateMember({ name: e.target.value })}
                        />
                      ) : (
                        <strong>{m.name}</strong>
                      )}
                      {m.clientId === lan.lobby!.hostClientId && <Crown size={15} color="#b45309" />}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5 }}>
                      <span style={{ color: '#5c1018', fontWeight: 700 }}>
                        {ESTATE_MAPS[estId]?.name.split('—')[0].trim()}
                      </span>
                      <span style={{ color: m.ready ? '#15803d' : '#785a3a', fontWeight: 800 }}>
                        {m.ready ? 'Ready ✓' : 'Choosing...'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {me && (
            <div className="cob-parchment-panel" style={{ padding: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <span style={{ fontSize: 12.5, fontWeight: 900, color: '#5c1018' }}>
                  CHOOSE A MAP
                </span>
                <button
                  type="button"
                  className={me.ready ? 'cob-btn-parchment' : 'cob-btn-brass'}
                  onClick={() => lan.updateMember({ ready: !me.ready })}
                >
                  <CheckCircle2 size={14} /> {me.ready ? 'Cancel Ready' : 'Lock In Ready'}
                </button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
                {ESTATE_LIST.map((est) => {
                  const picked = myEstate === est.id;
                  return (
                    <button
                      key={est.id}
                      type="button"
                      className={picked ? 'cob-burgundy-ribbon' : 'cob-parchment-inset'}
                      style={{ textAlign: 'left', cursor: 'pointer', padding: 12 }}
                      onClick={() =>
                        lan.updateMember({ meta: { estateId: est.id }, ready: false })
                      }
                    >
                      <div style={{ fontWeight: 800, fontSize: 14, marginBottom: 4 }}>
                        {est.name}
                      </div>
                      <div style={{ fontSize: 12, opacity: 0.88, lineHeight: 1.4 }}>
                        {est.subtitle}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div style={{ marginTop: 18, textAlign: 'center' }}>
            {isHost ? (
              <button
                type="button"
                className="cob-btn-burgundy"
                style={{ padding: '12px 32px', fontSize: 15 }}
                disabled={!canStart}
                onClick={handleStartLanGame}
              >
                <Play size={16} />{' '}
                {canStart
                  ? `Start Match (${lan.lobby.members.length} Players)`
                  : 'Waiting for at least 2 players...'}
              </button>
            ) : (
              <div className="cob-parchment-panel" style={{ display: 'inline-block', padding: '10px 20px', fontSize: 13, fontWeight: 700 }}>
                Waiting for the Host to start the match...
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // === SETUP SCREEN (DIGIDICED SCROLL & PARCHMENT STYLE) ===
  if (!gameState) {
    return (
      <div className="cob-shell" style={{ padding: '22px 16px' }}>
        <div style={{ maxWidth: 900, width: '100%', margin: '0 auto' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <button type="button" className="cob-btn-parchment" onClick={onBackHome}>
              <ArrowLeft size={14} /> Back to Game Hub
            </button>
            <button type="button" className="cob-btn-brass" onClick={() => setShowHelp(true)}>
              <HelpCircle size={14} /> Piece &amp; Icon Guide
            </button>
          </div>

          {/* DIGIDICED Burgundy Banner Hero */}
          <div
            className="cob-burgundy-ribbon"
            style={{
              padding: '24px 28px',
              textAlign: 'center',
              marginBottom: 18,
              position: 'relative',
            }}
          >
            <div style={{ fontSize: 12, letterSpacing: '0.16em', textTransform: 'uppercase', color: '#f3d68a', fontWeight: 800, marginBottom: 4 }}>
              Stefan Feld Classic • Loire Valley Edition
            </div>
            <h1
              className="font-display"
              style={{
                margin: '0 0 8px',
                fontSize: 40,
                color: '#fde9b2',
                textShadow: '0 3px 10px rgba(20, 4, 6, 0.7)',
              }}
            >
              The Castles of Burgundy
            </h1>
            <p style={{ margin: 0, fontSize: 14, color: '#f6e7c8', maxWidth: 680, marginInline: 'auto' }}>
              Compass-ring 37-hex estates, pipped die tiles, all 8 Buildings &amp; 26 Knowledge tiles, interactive Icon Guide, AI Bots &amp; LAN Multiplayer.
            </p>
          </div>

          {/* Mode Tabs */}
          <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 18 }}>
            <button
              type="button"
              className={setupMode === 'ai' ? 'cob-btn-burgundy' : 'cob-btn-parchment'}
              onClick={() => setSetupMode('ai')}
            >
              <Bot size={15} /> Solo vs AI Bot
            </button>
            <button
              type="button"
              className={setupMode === 'local' ? 'cob-btn-burgundy' : 'cob-btn-parchment'}
              onClick={() => setSetupMode('local')}
            >
              <Users size={15} /> Local Pass &amp; Play (2–4P)
            </button>
            <button
              type="button"
              className={setupMode === 'lan' ? 'cob-btn-burgundy' : 'cob-btn-parchment'}
              onClick={() => setSetupMode('lan')}
            >
              <Wifi size={15} /> LAN Multiplayer
            </button>
          </div>

          {setupMode === 'ai' && (
            <div className="cob-parchment-panel" style={{ maxWidth: 680, margin: '0 auto', padding: 20 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 11.5, fontWeight: 800, color: '#5c1018', marginBottom: 4 }}>
                    YOUR NAME
                  </label>
                  <input
                    className="cob-input"
                    value={soloName}
                    onChange={(e) => setSoloName(e.target.value)}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 11.5, fontWeight: 800, color: '#5c1018', marginBottom: 4 }}>
                    CHOOSE YOUR ESTATE MAP
                  </label>
                  <select
                    className="cob-input"
                    value={soloEstate}
                    onChange={(e) => setSoloEstate(e.target.value)}
                  >
                    {ESTATE_LIST.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 18 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: 12.5, fontWeight: 700, color: '#452b15' }}>AI Opponents:</span>
                  {[1, 2, 3].map((n) => (
                    <button
                      key={n}
                      type="button"
                      className={aiOpponents === n ? 'cob-btn-burgundy' : 'cob-btn-parchment'}
                      style={{ padding: '5px 10px', fontSize: 12.5 }}
                      onClick={() => setAiOpponents(n)}
                    >
                      {n} AI
                    </button>
                  ))}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <button
                    type="button"
                    className={totalPhases === 5 ? 'cob-btn-brass' : 'cob-btn-parchment'}
                    style={{ padding: '5px 10px', fontSize: 12.5 }}
                    onClick={() => setTotalPhases(5)}
                  >
                    Full (5 Phases A–E)
                  </button>
                  <button
                    type="button"
                    className={totalPhases === 3 ? 'cob-btn-brass' : 'cob-btn-parchment'}
                    style={{ padding: '5px 10px', fontSize: 12.5 }}
                    onClick={() => setTotalPhases(3)}
                  >
                    Quick (3 Phases A–C)
                  </button>
                </div>
              </div>

              <div style={{ marginBottom: 14 }}>
                <SeedInputRow value={seedInput} onChange={setSeedInput} lightTheme />
              </div>

              <button
                type="button"
                className="cob-btn-burgundy"
                style={{ width: '100%', padding: '12px 24px', fontSize: 15.5 }}
                onClick={handleStartSoloAi}
              >
                <Play size={16} /> Begin Castles of Burgundy
              </button>
            </div>
          )}

          {setupMode === 'local' && (
            <div style={{ maxWidth: 780, margin: '0 auto' }}>
              <div
                className="cob-parchment-panel"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 10,
                  padding: '12px 16px',
                  marginBottom: 14,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: 13, fontWeight: 800, color: '#5c1018' }}>Players:</span>
                  {[2, 3, 4].map((n) => (
                    <button
                      key={n}
                      type="button"
                      className={localCount === n ? 'cob-btn-burgundy' : 'cob-btn-parchment'}
                      style={{ padding: '5px 10px', fontSize: 12.5 }}
                      onClick={() => setLocalCount(n)}
                    >
                      {n} Players
                    </button>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className={totalPhases === 5 ? 'cob-btn-brass' : 'cob-btn-parchment'}
                    style={{ padding: '5px 10px', fontSize: 12.5 }}
                    onClick={() => setTotalPhases(5)}
                  >
                    5 Phases (Official)
                  </button>
                  <button
                    type="button"
                    className={totalPhases === 3 ? 'cob-btn-brass' : 'cob-btn-parchment'}
                    style={{ padding: '5px 10px', fontSize: 12.5 }}
                    onClick={() => setTotalPhases(3)}
                  >
                    3 Phases (Quick)
                  </button>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12, marginBottom: 18 }}>
                {localPlayers.slice(0, localCount).map((lp, idx) => (
                  <div key={idx} className="cob-parchment-panel" style={{ padding: 14 }}>
                    <input
                      className="cob-input"
                      style={{ marginBottom: 8 }}
                      value={lp.name}
                      onChange={(e) => {
                        const copy = [...localPlayers];
                        copy[idx] = { ...copy[idx], name: e.target.value };
                        setLocalPlayers(copy);
                      }}
                    />
                    <select
                      className="cob-input"
                      value={lp.estateId}
                      onChange={(e) => {
                        const copy = [...localPlayers];
                        copy[idx] = { ...copy[idx], estateId: e.target.value };
                        setLocalPlayers(copy);
                      }}
                    >
                      {ESTATE_LIST.map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>

              <div style={{ maxWidth: 420, margin: '0 auto 14px', textAlign: 'left' }}>
                <SeedInputRow value={seedInput} onChange={setSeedInput} lightTheme />
              </div>
              <div style={{ textAlign: 'center' }}>
                <button
                  type="button"
                  className="cob-btn-burgundy"
                  style={{ padding: '12px 32px', fontSize: 15.5 }}
                  onClick={handleStartLocal}
                >
                  <Play size={16} /> Start Local Match
                </button>
              </div>
            </div>
          )}

          {setupMode === 'lan' && (
            <div style={{ maxWidth: 720, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="cob-parchment-panel" style={{ padding: 16 }}>
                <div style={{ fontSize: 12, fontWeight: 900, color: '#166534', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Radio size={14} /> ACTIVE CASTLES OF BURGUNDY ROOMS
                </div>
                {activeRooms.length === 0 ? (
                  <p style={{ margin: 0, fontSize: 13, color: '#6b4a2b' }}>
                    No active LAN rooms yet. Create one below!
                  </p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {activeRooms.map((r) => (
                      <div
                        key={r.roomId}
                        className="cob-parchment-inset"
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '10px 14px',
                        }}
                      >
                        <div>
                          <strong style={{ color: '#5c1018', marginRight: 8 }}>{r.roomId}</strong>
                          <span style={{ fontSize: 12, color: '#452b15' }}>
                            {r.phase === 'lobby' ? 'Lobby Open' : 'In Progress'} • {r.playersSummary.join(', ')}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="cob-btn-brass"
                          onClick={() => lan.joinRoom(r.roomId, lanName)}
                        >
                          <Wifi size={13} /> Join
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="cob-parchment-panel" style={{ padding: 18 }}>
                <h2 className="font-display" style={{ margin: '0 0 10px', fontSize: 19, color: '#5c1018' }}>
                  Create LAN Lobby
                </h2>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
                  <div>
                    <label style={{ display: 'block', fontSize: 11.5, fontWeight: 800, color: '#5c1018', marginBottom: 4 }}>
                      YOUR DISPLAY NAME
                    </label>
                    <input
                      className="cob-input"
                      value={lanName}
                      onChange={(e) => setLanName(e.target.value)}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 11.5, fontWeight: 800, color: '#5c1018', marginBottom: 4 }}>
                      ROOM CODE
                    </label>
                    <input
                      className="cob-input"
                      style={{ textTransform: 'uppercase' }}
                      value={roomCodeInput}
                      onChange={(e) => setRoomCodeInput(e.target.value)}
                    />
                  </div>
                </div>
                {lan.error && (
                  <p style={{ color: '#991b1b', fontSize: 12.5, fontWeight: 700, margin: '0 0 10px' }}>
                    {lan.error}
                  </p>
                )}
                <button
                  type="button"
                  className="cob-btn-burgundy"
                  onClick={() =>
                    lan.createLobby(roomCodeInput, lanName, { totalPhases })
                  }
                >
                  <Play size={15} /> Create Lobby ({sanitizeRoomCode(roomCodeInput)})
                </button>
              </div>
            </div>
          )}

          <IconHelpModal open={showHelp} playerCount={2} onClose={() => setShowHelp(false)} />
        </div>
      </div>
    );
  }

  // === ACTIVE GAMEPLAY VIEW (DIGIDICED TABLETOP) ===
  const activePlayer = getActivePlayer(gameState);
  const phaseLetter = getPhaseLetter(gameState);
  const needsSeatClaim = Boolean(
    lan.roomId && lan.phase === 'playing' && !lan.controlledPlayerId
  );

  const actingPlayerId = gameState.pending ? gameState.pending.playerId : activePlayer.id;
  const actingPlayer = getPlayer(gameState, actingPlayerId);
  const canControlNow =
    !gameState.gameOver &&
    !setupAnim.isAnimating &&
    !actingPlayer.isAi &&
    !needsSeatClaim &&
    (!lan.roomId || lan.controlledPlayerId === actingPlayerId);

  const isCastleFree =
    canControlNow && gameState.pending?.type === 'castle_free_action';
  const isCityHallPlace =
    canControlNow && gameState.pending?.type === 'building_city_hall_place';
  const isBuildingTake =
    canControlNow && gameState.pending?.type === 'building_take_tile';
  const isWarehouseSell =
    canControlNow && gameState.pending?.type === 'building_warehouse_sell';
  const isShipDepot =
    canControlNow && gameState.pending?.type === 'ship_choose_depot';
  const isStorageReplace =
    canControlNow && gameState.pending?.type === 'storage_replace';

  const activeDie =
    !isCastleFree && !gameState.pending
      ? activePlayer.dice.find((d) => d.id === selectedDieId && !d.used) ??
        activePlayer.dice.find((d) => !d.used) ??
        null
      : null;

  const displayedPlayer: CobPlayerState =
    gameState.players.find((p) => p.id === viewedPlayerId) ?? activePlayer;

  const validHexCosts: Record<string, number> = {};
  if (
    canControlNow &&
    displayedPlayer.id === actingPlayer.id &&
    selectedStorageIdx !== null &&
    actingPlayer.storage[selectedStorageIdx] &&
    (isCastleFree || isCityHallPlace || (!gameState.pending && activeDie && !buyWithSilverMode))
  ) {
    const tile = actingPlayer.storage[selectedStorageIdx]!;
    const dieVal = isCastleFree || isCityHallPlace ? undefined : activeDie?.value;
    const legal = getLegalPlacementHexes(actingPlayer, tile, dieVal);
    for (const m of legal) {
      validHexCosts[m.hex.id] = m.workersNeeded;
    }
  }

  const canBuyBlackMarket =
    canControlNow &&
    !gameState.pending &&
    !activePlayer.boughtBlackMarketThisTurn &&
    activePlayer.silverlings >= 2;
  const hasOpenMarkets = hasKnowledge(activePlayer, 6);

  const attemptGrabTile = (
    player: CobPlayerState,
    tile: HexTile,
    actionSummary: string,
    execute: () => void
  ) => {
    const storageIsFull = player.storage.every((slot) => slot !== null);
    if (storageIsFull) {
      setStorageFullWarn({ tile, actionSummary, confirm: execute });
      return;
    }
    execute();
  };

  const handleDepotTileClick = (depotNum: 1 | 2 | 3 | 4 | 5 | 6, tile: HexTile) => {
    if (!canControlNow) {
      setInspectedTile(tile);
      return;
    }
    if (isBuildingTake && gameState.pending?.type === 'building_take_tile') {
      if (gameState.pending.allowedCategories.includes(tile.category)) {
        attemptGrabTile(actingPlayer, tile, 'Building Free Take', () =>
          mutateShared((s) => resolveBuildingTakeTile(s, actingPlayer.id, depotNum, tile.id))
        );
        return;
      }
      setInspectedTile(tile);
      return;
    }
    if (canBuyBlackMarket && hasOpenMarkets && buyWithSilverMode) {
      attemptGrabTile(activePlayer, tile, '2 Silverlings (Open Markets)', () => {
        mutateShared((s) => buyBlackMarketTile(s, activePlayer.id, depotNum, tile.id));
        setBuyWithSilverMode(false);
      });
      return;
    }
    if (isCastleFree) {
      attemptGrabTile(actingPlayer, tile, 'Castle Free Action', () =>
        mutateShared((s) => useDieTakeTile(s, actingPlayer.id, 'castle_free', depotNum, tile.id))
      );
      return;
    }
    if (!gameState.pending && activeDie) {
      const wNeeded = getWorkersNeededForDie(activePlayer, activeDie.value, depotNum, 'depot');
      if (activePlayer.workers >= wNeeded) {
        const costLabel =
          wNeeded > 0
            ? `Die ${activeDie.value} + ${wNeeded} Worker${wNeeded === 1 ? '' : 's'}`
            : `Die ${activeDie.value}`;
        attemptGrabTile(activePlayer, tile, costLabel, () =>
          mutateShared((s) => useDieTakeTile(s, activePlayer.id, activeDie.id, depotNum, tile.id))
        );
        return;
      }
    }
    setInspectedTile(tile);
  };

  const handleEstateHexClick = (hexId: string) => {
    if (!canControlNow || selectedStorageIdx === null) return;
    if (isCityHallPlace) {
      mutateShared((s) => resolveCityHallPlace(s, actingPlayer.id, selectedStorageIdx, hexId));
      setSelectedStorageIdx(null);
      return;
    }
    if (isCastleFree) {
      mutateShared((s) => useDiePlaceTile(s, actingPlayer.id, 'castle_free', selectedStorageIdx, hexId));
      setSelectedStorageIdx(null);
      return;
    }
    if (!gameState.pending && activeDie) {
      mutateShared((s) => useDiePlaceTile(s, activePlayer.id, activeDie.id, selectedStorageIdx, hexId));
      setSelectedStorageIdx(null);
    }
  };

  const activePassives = Object.values(displayedPlayer.estateTiles)
    .filter((t) => t.category === 'knowledge' && t.knowledgeId)
    .map((t) => KNOWLEDGE_TILES[t.knowledgeId!])
    .filter(Boolean);

  return (
    <div className="cob-shell">
      <SetupStageToast setup={setupAnim} />

      {/* 1. CARVED WOOD TOP UTILITY BAR */}
      <header className="cob-wood-topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span className="font-display" style={{ fontSize: 17, fontWeight: 800, color: '#fde9b2', letterSpacing: '0.04em' }}>
            THE CASTLES OF BURGUNDY
          </span>
          <span
            style={{
              padding: '3px 9px',
              borderRadius: 99,
              background: '#7a1520',
              border: '1px solid #d4a657',
              fontSize: 11.5,
              fontWeight: 800,
              color: '#fde9b2',
            }}
          >
            Phase {phaseLetter} ({gameState.phaseIndex + 1}/{gameState.totalPhases}) • Round {gameState.roundInPhase}/5
          </span>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              fontSize: 11.5,
              padding: '2px 8px',
              borderRadius: 7,
              background: 'rgba(255,255,255,0.08)',
              border: '1px solid rgba(212,166,87,0.35)',
            }}
            title={`White Die rolled ${gameState.whiteDie} this round`}
          >
            <DieFaceSvg
              value={gameState.whiteDie}
              color="#fbf3dc"
              size={20}
              rollKey={currentRoundKey}
              durationMs={820}
            />
            <span>Goods → Depot {gameState.whiteDie}</span>
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {canBuyBlackMarket && hasOpenMarkets && (
            <button
              type="button"
              className={buyWithSilverMode ? 'cob-btn-burgundy' : 'cob-btn-wood'}
              style={{ fontSize: 11.5, padding: '4px 10px' }}
              onClick={() => setBuyWithSilverMode((v) => !v)}
            >
              <SilverlingTokenIcon size={15} />{' '}
              {buyWithSilverMode ? 'Open Markets ON (2)' : 'Knowledge #6: Buy 1–6'}
            </button>
          )}
          <GameMenu
            theme="burgundy"
            lan={
              lan.roomId
                ? {
                    roomId: lan.roomId,
                    connected: lan.connected,
                    clientsCount: lan.clientsCount,
                  }
                : null
            }
            seed={gameState.seed}
            actions={[
              {
                id: 'cutscenes',
                label: 'Action Cutscenes',
                icon: <Swords size={15} />,
                badge: cutscenesEnabled ? 'ON' : 'OFF',
                keepOpen: true,
                onClick: toggleCutscenes,
              },
              {
                id: 'hotkeys',
                label: 'Keyboard Hotkeys',
                icon: <Keyboard size={15} />,
                badge: '?',
                onClick: () => setShowHotkeys(true),
              },
              {
                id: 'guide',
                label: 'Icon & Rules Guide',
                icon: <HelpCircle size={15} />,
                onClick: () => setShowHelp(true),
              },
            ]}
            onNewGame={handleExitToSetup}
            newGameLabel={lan.roomId ? 'Leave room' : 'New game'}
            onBackHome={onBackHome}
          />
        </div>
      </header>
      {lan.roomId && lan.error && <p role="alert" className="room-action-error">{lan.error}</p>}

      {/* 2. DIGIDICED TOP HORIZONTAL 6-DEPOT RIBBON BAR */}
      <section className="cob-depot-strip" aria-label="Numbered Depots 1 through 6">
        {([1, 2, 3, 4, 5, 6] as const).map((num) => {
          const depot = gameState.depots[num];
          const workersForDepot =
            canControlNow && !gameState.pending && activeDie
              ? getWorkersNeededForDie(activePlayer, activeDie.value, num, 'depot')
              : null;
          const canReachDepot =
            isCastleFree ||
            (canBuyBlackMarket && hasOpenMarkets && buyWithSilverMode) ||
            (workersForDepot !== null && activePlayer.workers >= workersForDepot);

          const shipCanPickThis =
            isShipDepot &&
            depot.goods.length > 0 &&
            gameState.pending?.type === 'ship_choose_depot' &&
            (gameState.pending.firstDepotChosen === undefined ||
              circularDieDistance(gameState.pending.firstDepotChosen, num) === 1);

          const isGoodsArrivingHere =
            Boolean(
              roundAnim &&
                roundAnim.whiteDie === num &&
                (roundAnim.stage === 'flying' || roundAnim.stage === 'landed')
            );

          return (
            <div
              key={num}
              className={`cob-depot-cell ${
                isGoodsArrivingHere
                  ? 'goods-arriving'
                  : shipCanPickThis
                  ? 'ship-pick'
                  : canReachDepot
                  ? 'reachable'
                  : ''
              } ${setupAnim.waveClass('depots', 'drop')}`}
              style={setupAnim.itemStyle('depots', num - 1, 70)}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 5 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                  <DieFaceSvg value={num} color="#fbf3dc" size={22} />
                  <span style={{ fontSize: 11, fontWeight: 800, color: '#f6e7c8' }}>Depot {num}</span>
                </div>
                {isCastleFree ? (
                  <span style={{ fontSize: 10, fontWeight: 900, color: '#86efac' }}>FREE</span>
                ) : canBuyBlackMarket && hasOpenMarkets && buyWithSilverMode ? (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 10, fontWeight: 900, color: '#fde047' }}>
                    <SilverlingTokenIcon
                      size={14}
                      onClick={(e) => {
                        e.stopPropagation();
                        setInspectorTarget({ kind: 'silverling' });
                      }}
                    />{' '}
                    2 BUY
                  </span>
                ) : workersForDepot !== null ? (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 3,
                      fontSize: 10.5,
                      fontWeight: 900,
                      color:
                        workersForDepot === 0
                          ? '#86efac'
                          : activePlayer.workers >= workersForDepot
                          ? '#fdba74'
                          : '#94a3b8',
                    }}
                  >
                    {workersForDepot === 0 ? (
                      '✓ Exact'
                    ) : (
                      <>
                        <WorkerTokenIcon
                          size={16}
                          onClick={(e) => {
                            e.stopPropagation();
                            setInspectorTarget({ kind: 'worker' });
                          }}
                        />{' '}
                        -{workersForDepot}
                      </>
                    )}
                  </span>
                ) : null}
              </div>

              {/* Depot Hex Tiles */}
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', minHeight: 58, marginBottom: 5 }}>
                {depot.tiles.length === 0 ? (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 10.5, color: 'rgba(246,231,200,0.55)', alignSelf: 'center' }}>
                    <img
                      src={COB_CUTOUT_ASSETS.tokens.hexBackStandard}
                      alt=""
                      aria-hidden="true"
                      style={{ width: 32, height: 32, objectFit: 'contain', opacity: 0.45 }}
                    />
                    Empty
                  </span>
                ) : (
                  depot.tiles.map((tile) => {
                    const bldgMatch =
                      isBuildingTake &&
                      gameState.pending?.type === 'building_take_tile' &&
                      gameState.pending.allowedCategories.includes(tile.category);
                    const clickable = bldgMatch || canReachDepot;
                    return (
                      <div key={tile.id} style={{ position: 'relative' }}>
                        <button
                          type="button"
                          onClick={() => handleDepotTileClick(num, tile)}
                          title={`${describeTile(tile)} — Click to ${clickable ? 'Take' : 'Inspect'}`}
                          style={{
                            background: 'transparent',
                            border: 'none',
                            padding: 0,
                            cursor: 'pointer',
                            opacity: isBuildingTake && !bldgMatch ? 0.32 : 1,
                          }}
                        >
                          <HexTileSvg tile={tile} size={58} highlight={bldgMatch} />
                        </button>
                        <button
                          type="button"
                          title={`Enlarge ${describeTile(tile)}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setInspectedTile(tile);
                          }}
                          style={{
                            position: 'absolute',
                            top: -2,
                            right: -2,
                            width: 17,
                            height: 17,
                            borderRadius: '50%',
                            border: '1px solid #f5d57a',
                            background: '#3d1c0c',
                            color: '#fde047',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            padding: 0,
                            cursor: 'zoom-in',
                          }}
                        >
                          <Info size={10} />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Depot Goods Row */}
              <div
                data-cob-depot-goods={num}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 4,
                  paddingTop: 4,
                  borderTop: '1px solid rgba(212, 166, 87, 0.25)',
                }}
              >
                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center' }}>
                  {depot.goods.length === 0 ? (
                    <span style={{ fontSize: 10, color: 'rgba(246,231,200,0.4)' }}>No goods</span>
                  ) : (
                    depot.goods.map((g) => {
                      const isInFlight = Boolean(
                        roundAnim &&
                          roundAnim.good?.id === g.id &&
                          roundAnim.stage !== 'landed'
                      );
                      const justLanded = Boolean(
                        roundAnim &&
                          roundAnim.good?.id === g.id &&
                          roundAnim.stage === 'landed'
                      );
                      return (
                        <span
                          key={g.id}
                          className={justLanded ? 'cob-good-landed' : undefined}
                          style={{
                            display: 'inline-flex',
                            opacity: isInFlight ? 0 : 1,
                            transition: 'opacity 120ms ease',
                          }}
                        >
                          <GoodsCrateBadge
                            colorIndex={g.colorIndex}
                            size={24}
                            onClick={(e) => {
                              e.stopPropagation();
                              setInspectorTarget({ kind: 'goods', colorIndex: g.colorIndex });
                            }}
                          />
                        </span>
                      );
                    })
                  )}
                </div>
                {shipCanPickThis && (
                  <button
                    type="button"
                    className="cob-btn-brass"
                    style={{ padding: '2px 7px', fontSize: 10 }}
                    onClick={() =>
                      mutateShared((s) => resolveShipChooseDepot(s, actingPlayer.id, num))
                    }
                  >
                    Load
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </section>

      {/* 3. PENDING BONUS ACTION RIBBON */}
      {gameState.pending && (
        <div
          className="cob-burgundy-ribbon"
          style={{
            margin: '10px 12px 0',
            padding: '10px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Sparkles size={18} color="#fde047" />
            <div>
              <div style={{ fontWeight: 800, color: '#fef08a', fontSize: 13.5 }}>
                {!canControlNow
                  ? `Waiting for ${actingPlayer.name} to resolve bonus action...`
                  : gameState.pending.type === 'castle_free_action'
                  ? `Castle Bonus (${actingPlayer.name}): Take 1 FREE action using ANY die value (1–6)!`
                  : gameState.pending.type === 'ship_choose_depot'
                  ? gameState.pending.firstDepotChosen !== undefined
                    ? `Twin Sails Bonus: Pick an adjacent Depot to Depot ${gameState.pending.firstDepotChosen} for extra Goods (or Done).`
                    : `Ship Bonus (${actingPlayer.name}): Click 'Load' on a numbered Depot above to collect its Goods!`
                  : gameState.pending.type === 'building_take_tile'
                  ? `${BUILDING_META[gameState.pending.buildingType].name} Bonus: Click any glowing ${gameState.pending.allowedCategories
                      .map((c) => CATEGORY_META[c].shortName)
                      .join('/')} tile in Depots 1–6 above!`
                  : gameState.pending.type === 'building_city_hall_place'
                  ? `City Hall Bonus: Select a tile in your Tile Storage on the right, then click a glowing hex (any die pip)!`
                  : gameState.pending.type === 'building_warehouse_sell'
                  ? `Warehouse Bonus: Click any Goods stack in your Goods Storage to sell it immediately!`
                  : `Storage Full (3/3): Choose which stored tile to replace.`}
              </div>
            </div>
          </div>

          {canControlNow && (
            <div style={{ display: 'flex', gap: 6 }}>
              {gameState.pending.type === 'castle_free_action' && (
                <>
                  <button
                    type="button"
                    className="cob-btn-brass"
                    style={{ fontSize: 12, padding: '5px 10px' }}
                    onClick={() =>
                      mutateShared((s) => useDieTakeWorkers(s, actingPlayer.id, 'castle_free'))
                    }
                  >
                    <WorkerTokenIcon size={18} /> Free +{hasKnowledge(actingPlayer, 14) ? 4 : 2} Workers
                  </button>
                  <button
                    type="button"
                    className="cob-btn-wood"
                    onClick={() =>
                      mutateShared((s) => skipCastleFreeAction(s, actingPlayer.id))
                    }
                  >
                    Skip
                  </button>
                </>
              )}
              {gameState.pending.type === 'ship_choose_depot' && (
                <button
                  type="button"
                  className="cob-btn-wood"
                  onClick={() =>
                    mutateShared((s) => resolveShipChooseDepot(s, actingPlayer.id, 'done'))
                  }
                >
                  Done
                </button>
              )}
              {gameState.pending.type === 'building_take_tile' && (
                <button
                  type="button"
                  className="cob-btn-wood"
                  onClick={() =>
                    mutateShared((s) => resolveBuildingTakeTile(s, actingPlayer.id, 'skip'))
                  }
                >
                  Skip
                </button>
              )}
              {gameState.pending.type === 'building_city_hall_place' && (
                <button
                  type="button"
                  className="cob-btn-wood"
                  onClick={() =>
                    mutateShared((s) => resolveCityHallPlace(s, actingPlayer.id, 'skip'))
                  }
                >
                  Skip
                </button>
              )}
              {gameState.pending.type === 'building_warehouse_sell' && (
                <button
                  type="button"
                  className="cob-btn-wood"
                  onClick={() =>
                    mutateShared((s) => resolveWarehouseSell(s, actingPlayer.id, 'skip'))
                  }
                >
                  Skip
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* 4. BALANCED BOARD-FIRST 3-COLUMN TABLETOP */}
      <div className="cob-workspace">
        {/* LEFT COLUMN: DUCHIES & TURN ORDER + BLACK MARKET */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
          {/* Player Cards with DIGIDICED Mini 37-Hex Estate Previews */}
          <div
            className={`cob-parchment-panel ${setupAnim.waveClass('dice', 'slide')}`}
            style={{ padding: 7, ...setupAnim.itemStyle('dice', 0, 90) }}
          >
            <div style={{ fontSize: 10, fontWeight: 900, color: '#5c1018', letterSpacing: '0.07em', marginBottom: 5 }}>
              DUCHIES &amp; TURN ORDER (Click to Inspect)
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              {gameState.turnOrder.map((pid, idx) => {
                const p = getPlayer(gameState, pid);
                const isTurn = pid === activePlayer.id && !gameState.gameOver;
                const isViewed = pid === displayedPlayer.id;
                return (
                  <div
                    key={pid}
                    className="cob-parchment-inset"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 7,
                      padding: '4px 6px',
                      borderColor: isTurn ? '#8c1b27' : isViewed ? '#b45309' : '#ad844f',
                      borderWidth: isTurn || isViewed ? 2 : 1.5,
                      background: isTurn
                        ? 'linear-gradient(180deg, #fdf3d7 0%, #efd29c 100%)'
                        : undefined,
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setViewedPlayerId(pid)}
                      aria-label={`Inspect ${p.name === 'You' ? 'your' : `${p.name}'s`} Duchy (${p.vp} VP)`}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        padding: 0,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <MiniEstateSvg player={p} size={44} />
                    </button>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <button
                        type="button"
                        onClick={() => setViewedPlayerId(pid)}
                        style={{
                          width: '100%',
                          background: 'transparent',
                          border: 'none',
                          padding: 0,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 4,
                          textAlign: 'left',
                        }}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 800, fontSize: 12, color: '#2c1b0e', minWidth: 0 }}>
                          <span style={{ fontSize: 10, color: '#785a3a' }}>#{idx + 1}</span>
                          <span style={{ width: 8, height: 8, borderRadius: '50%', background: p.color, flexShrink: 0 }} />
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</span>
                        </span>
                        <strong style={{ fontSize: 13, color: '#6d141c', flexShrink: 0 }}>{p.vp} VP</strong>
                      </button>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11.5, color: '#452b15', fontWeight: 800, marginTop: 3 }}>
                        <button
                          type="button"
                          onClick={() => setInspectorTarget({ kind: 'silverling' })}
                          style={{
                            background: 'transparent',
                            border: 'none',
                            padding: 0,
                            color: 'inherit',
                            font: 'inherit',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 3,
                            cursor: 'zoom-in',
                          }}
                          aria-label={`${p.name} Silverlings: ${p.silverlings} — click to enlarge`}
                          title="Silverlings — Click to enlarge"
                        >
                          <SilverlingTokenIcon size={16} />
                          <span>{p.silverlings}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setInspectorTarget({ kind: 'worker' })}
                          style={{
                            background: 'transparent',
                            border: 'none',
                            padding: 0,
                            color: 'inherit',
                            font: 'inherit',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 3,
                            cursor: 'zoom-in',
                          }}
                          aria-label={`${p.name} Workers: ${p.workers} — click to enlarge`}
                          title="Workers — Click to enlarge"
                        >
                          <WorkerTokenIcon size={17} />
                          <span>{p.workers}</span>
                        </button>
                        <span style={{ display: 'inline-flex', gap: 2, marginLeft: 'auto' }}>
                          {p.dice.map((d, dIdx) => (
                            <DieFaceSvg
                              key={d.id}
                              value={d.value}
                              color={p.color}
                              size={16}
                              used={d.used}
                              rollKey={currentRoundKey}
                              durationMs={760}
                              delayMs={dIdx * 90}
                            />
                          ))}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* TORN-PARCHMENT BLACK MARKET MAT */}
          <div
            className={`cob-parchment-panel ${setupAnim.waveClass('depots', 'drop')}`}
            style={{
              padding: 7,
              borderColor: canBuyBlackMarket ? '#8c1b27' : '#9c7444',
              ...setupAnim.itemStyle('depots', 6, 70),
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 5 }}>
              <button
                type="button"
                onClick={() => setInspectorTarget({ kind: 'black_market' })}
                title="Click to enlarge Black Market rules & tokens"
                style={{
                  background: 'transparent',
                  border: 'none',
                  padding: 0,
                  cursor: 'zoom-in',
                  fontSize: 10.5,
                  fontWeight: 900,
                  color: '#5c1018',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                }}
              >
                <img
                  src={COB_CUTOUT_ASSETS.tokens.hexBackBlack}
                  alt=""
                  aria-hidden="true"
                  style={{ width: 17, height: 17, objectFit: 'contain', flexShrink: 0 }}
                />
                <SilverlingTokenIcon size={16} />
                <span>BLACK MARKET (2)</span>
                <Info size={12} color="#8c1b27" />
              </button>
              <span style={{ fontSize: 10, fontWeight: 800, color: canBuyBlackMarket ? '#15803d' : '#785a3a' }}>
                {activePlayer.boughtBlackMarketThisTurn
                  ? 'Bought ✓'
                  : canBuyBlackMarket
                  ? '1/Turn Ready'
                  : 'Need 2'}
              </span>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
              {gameState.blackDepot.length === 0 ? (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: '#785a3a' }}>
                  <img
                    src={COB_CUTOUT_ASSETS.tokens.hexBackBlack}
                    alt=""
                    aria-hidden="true"
                    style={{ width: 28, height: 28, objectFit: 'contain', opacity: 0.5 }}
                  />
                  Sold out for Phase {phaseLetter}
                </span>
              ) : (
                gameState.blackDepot.map((tile) => (
                  <div key={tile.id} style={{ position: 'relative' }}>
                    <button
                      type="button"
                      onClick={() => {
                        if (canBuyBlackMarket) {
                          attemptGrabTile(activePlayer, tile, '2 Silverlings (Black Market)', () =>
                            mutateShared((s) => buyBlackMarketTile(s, activePlayer.id, 'black', tile.id))
                          );
                        } else {
                          setInspectedTile(tile);
                        }
                      }}
                      title={`${describeTile(tile)} — ${canBuyBlackMarket ? 'Click to Buy for 2 Silverlings' : 'Click to Enlarge'}`}
                      style={{ background: 'transparent', border: 'none', padding: 0, cursor: 'pointer' }}
                    >
                      <HexTileSvg tile={tile} size={58} highlight={canBuyBlackMarket} />
                    </button>
                    <button
                      type="button"
                      title={`Enlarge ${describeTile(tile)}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setInspectedTile(tile);
                      }}
                      style={{
                        position: 'absolute',
                        top: -2,
                        right: -2,
                        width: 17,
                        height: 17,
                        borderRadius: '50%',
                        border: '1px solid #f5d57a',
                        background: '#3d1c0c',
                        color: '#fde047',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: 0,
                        cursor: 'zoom-in',
                      }}
                    >
                      <Info size={10} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* VERTICAL PHASE A-E RIBBON + UPCOMING PHASE GOODS */}
          <div
            className={`cob-parchment-panel ${setupAnim.waveClass('dice', 'slide')}`}
            style={{ padding: 9, ...setupAnim.itemStyle('dice', 1, 90) }}
          >
            <div style={{ fontSize: 10, fontWeight: 900, color: '#5c1018', letterSpacing: '0.06em', marginBottom: 6 }}>
              PHASE TRACK &amp; UPCOMING GOODS
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '94px 1fr', gap: 7, alignItems: 'start' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                {PHASE_LETTERS.slice(0, gameState.totalPhases).map((l, i) => (
                  <div
                    key={l}
                    className={`cob-phase-pill ${
                      i === gameState.phaseIndex
                        ? 'current'
                        : i < gameState.phaseIndex
                        ? 'past'
                        : 'future'
                    }`}
                  >
                    <span>Phase {l}</span>
                    <span>+{PHASE_COMPLETION_BONUS[l]}</span>
                  </div>
                ))}
              </div>
              <div className="cob-parchment-inset" style={{ padding: 7 }}>
                <div style={{ fontSize: 9.5, fontWeight: 900, color: '#5c1018', marginBottom: 5 }}>
                  NEXT IN PHASE {phaseLetter}
                </div>
                <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                  {gameState.roundGoodsQueue.length === 0 ? (
                    <span style={{ fontSize: 10.5, color: '#785a3a' }}>Final round of Phase {phaseLetter}</span>
                  ) : (
                    gameState.roundGoodsQueue.map((g) => (
                      <GoodsCrateBadge
                        key={g.id}
                        colorIndex={g.colorIndex}
                        size={26}
                        onClick={() =>
                          setInspectorTarget({ kind: 'goods', colorIndex: g.colorIndex })
                        }
                      />
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* CENTER STAGE: GRAND FULL-HEIGHT CIRCULAR ESTATE BOARD */}
        <div
          className={setupAnim.waveClass('board', 'slide')}
          style={{
            width: '100%',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <EstateBoard
            player={displayedPlayer}
            allPlayers={gameState.players}
            isActiveTurn={displayedPlayer.id === activePlayer.id && !gameState.gameOver}
            validHexCosts={validHexCosts}
            onHexClick={handleEstateHexClick}
            onInspectTile={(t) => setInspectedTile(t)}
            onInspectResource={(kind) => setInspectorTarget({ kind })}
            onOpenHelp={() => setShowHelp(true)}
          />
        </div>

        {/* RIGHT COLUMN: TOP-RIGHT ACTIVE DICE + TILE STORAGE + GOODS + KNOWLEDGE + CHRONICLE LOG */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
          {/* TOP RIGHT: ACTIVE PLAYER'S DICE TRAY + WORKER / END TURN CONTROLS */}
          <div
            className={`cob-parchment-panel ${setupAnim.waveClass('dice', 'drop')}`}
            style={{
              padding: '9px 11px',
              borderColor: canControlNow ? '#8c1b27' : '#9c7444',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              ...setupAnim.itemStyle('dice', 2, 90),
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <span style={{ fontSize: 10.5, fontWeight: 900, color: '#5c1018', letterSpacing: '0.06em' }}>
                {activePlayer.name === 'You' ? 'YOUR DICE' : `${activePlayer.name.toUpperCase()}'S DICE`}
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {activePlayer.dice.map((die, dIdx) => {
                  const isSel = activeDie?.id === die.id;
                  return (
                    <button
                      key={die.id}
                      type="button"
                      disabled={die.used || !canControlNow || Boolean(gameState.pending)}
                      onClick={() => {
                        setSelectedDieId(die.id);
                        setBuyWithSilverMode(false);
                      }}
                      title={die.used ? 'Already spent this round' : `Select Die [${die.value}]`}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        outline: 'none',
                        padding: 0,
                        cursor: die.used || !canControlNow ? 'default' : 'pointer',
                      }}
                    >
                      <DieFaceSvg
                        value={die.value}
                        color={activePlayer.color}
                        size={46}
                        used={die.used}
                        selected={isSel}
                        rollKey={currentRoundKey}
                        durationMs={820}
                        delayMs={dIdx * 110}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {canControlNow && !gameState.pending && activeDie && (
                <button
                  type="button"
                  className="cob-btn-brass"
                  style={{ width: '100%', fontSize: 12, padding: '6px 10px' }}
                  onClick={() =>
                    mutateShared((s) => useDieTakeWorkers(s, activePlayer.id, activeDie.id))
                  }
                >
                  <WorkerTokenIcon size={22} />
                  <span>
                    Die [{activeDie.value}] → +{hasKnowledge(activePlayer, 14) ? 4 : 2} Workers
                  </span>
                  {hasKnowledge(activePlayer, 13) && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                      &amp; +1{' '}
                      <SilverlingTokenIcon size={15} />
                    </span>
                  )}
                </button>
              )}

              {canControlNow && canEndPlayerTurn(gameState, activePlayer.id) && (
                <button
                  type="button"
                  className="cob-btn-burgundy"
                  style={{ width: '100%', padding: '8px 12px', fontSize: 13 }}
                  onClick={() => mutateShared((s) => endPlayerTurn(s, activePlayer.id))}
                >
                  <CheckCircle2 size={15} /> End Turn
                </button>
              )}

              {!canControlNow && !gameState.gameOver && (
                <div
                  className="cob-parchment-inset"
                  style={{ padding: 7, textAlign: 'center', fontSize: 12, fontWeight: 700, color: '#5c1018' }}
                >
                  {actingPlayer.isAi
                    ? `${actingPlayer.name} is thinking...`
                    : `Waiting for ${actingPlayer.name}'s turn`}
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: 3 HEX TILE STORAGE COASTERS */}
          <div
            className={`cob-parchment-panel ${setupAnim.waveClass('estates', 'slide')}`}
            style={{
              padding: '8px 10px',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
              ...setupAnim.itemStyle('estates', 0, 85),
            }}
          >
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 6 }}>
              <span style={{ fontSize: 10.5, fontWeight: 900, color: '#5c1018', letterSpacing: '0.05em' }}>
                TILE STORAGE ({displayedPlayer.storage.filter(Boolean).length}/3)
              </span>
              <span style={{ fontSize: 9.5, fontWeight: 600, color: '#6b4a2b' }}>
                Click hex → Estate
              </span>
            </div>

            <div style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'center' }}>
              {displayedPlayer.storage.map((st, idx) => {
                const isSel =
                  displayedPlayer.id === actingPlayer.id && selectedStorageIdx === idx;
                return (
                  <div
                    key={idx}
                    style={{
                      position: 'relative',
                      width: 72,
                      height: 72,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {!st ? (
                      <div
                        style={{
                          position: 'relative',
                          width: 66,
                          height: 66,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <img
                          src={COB_CUTOUT_ASSETS.tokens.hexBackStandard}
                          alt="Empty storage slot"
                          style={{
                            width: 60,
                            height: 60,
                            objectFit: 'contain',
                            opacity: 0.36,
                            filter: 'grayscale(0.35)',
                          }}
                        />
                        <span
                          style={{
                            position: 'absolute',
                            fontSize: 10,
                            fontWeight: 800,
                            color: '#5c3c1c',
                            textShadow: '0 1px 2px rgba(255,248,230,0.85)',
                          }}
                        >
                          Empty
                        </span>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            if (displayedPlayer.id === actingPlayer.id && canControlNow) {
                              setSelectedStorageIdx(isSel ? null : idx);
                              setBuyWithSilverMode(false);
                            } else {
                              setInspectedTile(st);
                            }
                          }}
                          title={`${describeTile(st)} — Click to select for placement`}
                          style={{ background: 'transparent', border: 'none', padding: 0, cursor: 'pointer' }}
                        >
                          <HexTileSvg tile={st} size={68} selected={isSel} />
                        </button>
                        <button
                          type="button"
                          title={`Enlarge ${describeTile(st)}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setInspectedTile(st);
                          }}
                          style={{
                            position: 'absolute',
                            top: 0,
                            right: 0,
                            width: 18,
                            height: 18,
                            borderRadius: '50%',
                            border: '1px solid #f5d57a',
                            background: '#3d1c0c',
                            color: '#fde047',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            padding: 0,
                            cursor: 'zoom-in',
                          }}
                        >
                          <Info size={10} />
                        </button>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* GOODS STORAGE (3 SLOTS) */}
          <div
            className={`cob-parchment-panel ${setupAnim.waveClass('estates', 'slide')}`}
            style={{ padding: 9, ...setupAnim.itemStyle('estates', 1, 85) }}
          >
            <div style={{ fontSize: 10, fontWeight: 900, color: '#5c1018', marginBottom: 6 }}>
              {displayedPlayer.name === 'You'
                ? 'YOUR GOODS'
                : `${displayedPlayer.name.toUpperCase()}'S GOODS`}{' '}
              ({displayedPlayer.goodsStorage.length}/3) — Click to Sell
            </div>
            <div
              className="cob-parchment-inset"
              style={{
                padding: 8,
                display: 'flex',
                gap: 8,
                flexWrap: 'wrap',
                minHeight: 56,
                alignItems: 'center',
                borderColor: isWarehouseSell ? '#8c1b27' : '#ad844f',
              }}
            >
              {displayedPlayer.goodsStorage.length === 0 ? (
                <span style={{ fontSize: 11.5, color: '#785a3a' }}>No Goods stored yet</span>
              ) : (
                displayedPlayer.goodsStorage.map((slot) => {
                  const isOwner = displayedPlayer.id === actingPlayer.id && canControlNow;
                  const wCost =
                    isOwner && !gameState.pending && activeDie
                      ? getWorkersNeededForDie(activePlayer, activeDie.value, slot.colorIndex, 'sell')
                      : null;
                  const canSell =
                    isOwner &&
                    (isWarehouseSell ||
                      isCastleFree ||
                      (wCost !== null && activePlayer.workers >= wCost));
                  const vpGain = slot.count * gameState.players.length;

                  return (
                    <div key={slot.colorIndex} style={{ position: 'relative' }}>
                      <button
                        type="button"
                        disabled={!canSell}
                        onClick={() => {
                          if (isWarehouseSell) {
                            mutateShared((s) =>
                              resolveWarehouseSell(s, actingPlayer.id, slot.colorIndex)
                            );
                          } else if (isCastleFree) {
                            mutateShared((s) =>
                              useDieSellGoods(s, actingPlayer.id, 'castle_free', slot.colorIndex)
                            );
                          } else if (activeDie) {
                            mutateShared((s) =>
                              useDieSellGoods(s, activePlayer.id, activeDie.id, slot.colorIndex)
                            );
                          }
                        }}
                        className="cob-btn-parchment"
                        style={{
                          flexDirection: 'column',
                          gap: 4,
                          padding: '7px 10px',
                          borderColor: canSell ? '#8c1b27' : '#b89464',
                          opacity: canSell ? 1 : 0.72,
                        }}
                        title={`Sell ${slot.count}× ${GOODS_META[slot.colorIndex].name} for +${vpGain} VP & +${
                          hasKnowledge(displayedPlayer, 3) ? 2 : 1
                        } Silverling`}
                        aria-label={`Sell ${slot.count} ${GOODS_META[slot.colorIndex].name} for +${vpGain} VP${
                          wCost !== null && wCost > 0 && !isWarehouseSell && !isCastleFree
                            ? `, costs ${wCost} ${wCost === 1 ? 'Worker' : 'Workers'}`
                            : ''
                        }`}
                      >
                        <GoodsCrateBadge colorIndex={slot.colorIndex} count={slot.count} size={32} />
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 9.5, fontWeight: 900, color: '#5c1018' }}>
                          <span>+{vpGain}VP</span>
                          {wCost !== null && wCost > 0 && !isWarehouseSell && !isCastleFree && (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2, color: '#9a3412' }}>
                              (
                              <WorkerTokenIcon size={13} />
                              -{wCost})
                            </span>
                          )}
                        </span>
                      </button>
                      <button
                        type="button"
                        title={`Enlarge ${GOODS_META[slot.colorIndex].name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setInspectorTarget({
                            kind: 'goods',
                            colorIndex: slot.colorIndex,
                            count: slot.count,
                          });
                        }}
                        style={{
                          position: 'absolute',
                          top: -4,
                          left: -4,
                          width: 17,
                          height: 17,
                          borderRadius: '50%',
                          border: '1px solid #f5d57a',
                          background: '#3d1c0c',
                          color: '#fde047',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          padding: 0,
                          cursor: 'zoom-in',
                        }}
                      >
                        <Info size={10} />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Unlocked Knowledge Passives */}
          <div
            className={`cob-parchment-panel ${setupAnim.waveClass('estates', 'slide')}`}
            style={{ padding: 9, ...setupAnim.itemStyle('estates', 2, 85) }}
          >
            <div style={{ fontSize: 10, fontWeight: 900, color: '#5c1018', marginBottom: 6 }}>
              {displayedPlayer.name === 'You'
                ? 'YOUR KNOWLEDGE'
                : `${displayedPlayer.name.toUpperCase()}'S KNOWLEDGE`}{' '}
              ({activePassives.length})
            </div>
            {activePassives.length === 0 ? (
              <div style={{ fontSize: 11.5, color: '#785a3a' }}>
                Place yellow Knowledge tiles on your Estate to unlock powers &amp; endgame bonuses.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                {activePassives.map((km) => (
                  <button
                    key={km.id}
                    type="button"
                    className="cob-parchment-inset"
                    style={{
                      padding: '4px 7px',
                      textAlign: 'left',
                      cursor: 'pointer',
                      fontSize: 11,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 7,
                    }}
                    onClick={() =>
                      setInspectedTile({
                        id: `inspect_k_${km.id}`,
                        category: 'knowledge',
                        knowledgeId: km.id,
                      })
                    }
                  >
                    <HexTileSvg
                      tile={{ id: `mini_k_${km.id}`, category: 'knowledge', knowledgeId: km.id }}
                      size={30}
                    />
                    <div style={{ minWidth: 0 }}>
                      <strong style={{ color: km.kind === 'endgame' ? '#6d141c' : '#3b2412' }}>
                        #{km.id} {km.name}
                      </strong>
                      <div style={{ color: '#5c3d1e', fontSize: 10.5 }}>{km.shortIconText}</div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Parchment Chronicle Log */}
          <div className="cob-parchment-panel" style={{ padding: 7 }}>
            <div style={{ fontSize: 10, fontWeight: 900, color: '#5c1018', marginBottom: 4 }}>
              CHRONICLE LOG
            </div>
            <div
              className="cob-parchment-inset"
              style={{
                padding: 7,
                maxHeight: 148,
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
              }}
            >
              {gameState.log.slice(0, 30).map((entry) => (
                <div
                  key={entry.id}
                  style={{
                    fontSize: 11.5,
                    color:
                      entry.category === 'score'
                        ? '#7a1520'
                        : entry.category === 'bonus'
                        ? '#1d4ed8'
                        : entry.category === 'system'
                        ? '#14532d'
                        : '#3b2412',
                    fontWeight: entry.category === 'score' || entry.category === 'system' ? 700 : 500,
                    lineHeight: 1.35,
                  }}
                >
                  <span style={{ color: '#8b6230', marginRight: 5, fontWeight: 800 }}>
                    [{entry.phase}{entry.round}]
                  </span>
                  {entry.message}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* PRE-GRAB STORAGE FULL WARNING POPUP */}
      {storageFullWarn && !isStorageReplace && (
        <div
          className="modal-backdrop"
          style={{ zIndex: 112 }}
          onClick={() => setStorageFullWarn(null)}
        >
          <div
            className="cob-parchment-panel"
            style={{ width: '92%', maxWidth: 520, padding: 20 }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="cob-storage-warn-title"
          >
            <div className="cob-burgundy-ribbon" style={{ padding: '8px 14px', marginBottom: 12 }}>
              <h2 id="cob-storage-warn-title" className="font-display" style={{ margin: 0, fontSize: 19 }}>
                Storage Full (3/3) — Discard Warning
              </h2>
            </div>
            <p style={{ margin: '0 0 12px', fontSize: 13.5, color: '#3b2412', lineHeight: 1.45 }}>
              All 3 of your estate storage slots are already full. Grabbing{' '}
              <strong style={{ color: '#6d141c' }}>{describeTile(storageFullWarn.tile)}</strong>{' '}
              ({storageFullWarn.actionSummary}) will force you to <strong>discard 1 stored tile</strong>.
              Are you sure you want to grab it?
            </p>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 18,
                flexWrap: 'wrap',
                marginBottom: 16,
              }}
            >
              <div
                className="cob-parchment-inset"
                style={{
                  padding: '10px 14px',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 5,
                }}
              >
                <span style={{ fontSize: 10.5, fontWeight: 800, color: '#7a1520', textTransform: 'uppercase' }}>
                  Incoming 4th Tile
                </span>
                <HexTileSvg tile={storageFullWarn.tile} size={68} selected />
                <span style={{ fontSize: 11, fontWeight: 700, color: '#3b2412', maxWidth: 130, textAlign: 'center' }}>
                  {describeTile(storageFullWarn.tile)}
                </span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'center' }}>
                <span style={{ fontSize: 10.5, fontWeight: 800, color: '#6b4c2e', textTransform: 'uppercase' }}>
                  Current Storage (3/3)
                </span>
                <div style={{ display: 'flex', gap: 8 }}>
                  {actingPlayer.storage.map((st, idx) => (
                    <div
                      key={idx}
                      className="cob-parchment-inset"
                      style={{
                        padding: 6,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: 3,
                      }}
                    >
                      {st && <HexTileSvg tile={st} size={50} />}
                      <span style={{ fontSize: 10, fontWeight: 700, color: '#6b4c2e' }}>
                        Slot {idx + 1}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="cob-btn-parchment"
                onClick={() => setStorageFullWarn(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="cob-btn-burgundy"
                onClick={() => {
                  const run = storageFullWarn.confirm;
                  setStorageFullWarn(null);
                  run();
                }}
              >
                Yes, Grab &amp; Choose Discard
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STORAGE FULL REPLACEMENT MODAL */}
      {isStorageReplace && gameState.pending?.type === 'storage_replace' && (
        <div className="modal-backdrop" style={{ zIndex: 110 }}>
          <div className="cob-parchment-panel" style={{ width: '92%', maxWidth: 500, padding: 20 }}>
            <div className="cob-burgundy-ribbon" style={{ padding: '8px 14px', marginBottom: 12 }}>
              <h2 className="font-display" style={{ margin: 0, fontSize: 19 }}>Storage Full (3/3)</h2>
            </div>
            <p style={{ margin: '0 0 12px', fontSize: 13.5, color: '#3b2412' }}>
              Choose which stored tile to discard so you can keep{' '}
              <strong style={{ color: '#6d141c' }}>
                {describeTile(gameState.pending.incomingTile)}
              </strong>
              :
            </p>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 14 }}>
              <HexTileSvg tile={gameState.pending.incomingTile} size={76} selected />
            </div>
            <div style={{ display: 'flex', gap: 12, justifyContent: 'center', marginBottom: 14 }}>
              {actingPlayer.storage.map((st, idx) => (
                <button
                  key={idx}
                  type="button"
                  className="cob-parchment-inset"
                  style={{ padding: 10, cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}
                  onClick={() =>
                    mutateShared((s) => resolveStorageReplace(s, actingPlayer.id, idx))
                  }
                >
                  {st && <HexTileSvg tile={st} size={58} />}
                  <span style={{ fontSize: 11, color: '#7a1520', fontWeight: 800 }}>
                    Replace Slot {idx + 1}
                  </span>
                </button>
              ))}
            </div>
            <div style={{ textAlign: 'right' }}>
              <button
                type="button"
                className="cob-btn-parchment"
                onClick={() =>
                  mutateShared((s) => resolveStorageReplace(s, actingPlayer.id, 'discard_new'))
                }
              >
                Discard Incoming Tile Instead
              </button>
            </div>
          </div>
        </div>
      )}

      {/* LAN SEAT CLAIM MODAL */}
      {needsSeatClaim && (
        <div className="modal-backdrop" style={{ zIndex: 115 }}>
          <div className="cob-parchment-panel" style={{ width: '92%', maxWidth: 460, padding: 20 }}>
            <div className="cob-burgundy-ribbon" style={{ padding: '8px 14px', marginBottom: 12 }}>
              <h2 className="font-display" style={{ margin: 0, fontSize: 19 }}>Claim Your Estate Seat</h2>
            </div>
            <p style={{ margin: '0 0 12px', fontSize: 13 }}>
              Select which player you control in room <strong>{lan.roomId}</strong>:
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {gameState.players.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="cob-btn-burgundy"
                  onClick={() => lan.claimSeat(p.id, true)}
                >
                  Play as {p.name} ({p.vp} VP)
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ENDGAME SCORE BREAKDOWN MODAL */}
      {gameState.gameOver && gameState.finalScores && (
        <div className="modal-backdrop" style={{ zIndex: 118 }}>
          <div className="cob-parchment-panel" style={{ width: '94%', maxWidth: 740, padding: 22 }}>
            <div className="cob-burgundy-ribbon" style={{ padding: '14px 18px', textAlign: 'center', marginBottom: 16 }}>
              <Trophy size={32} color="#fde047" style={{ marginBottom: 4 }} />
              <h2 className="font-display" style={{ margin: '0 0 4px', fontSize: 26 }}>
                Final Estate Scoring
              </h2>
              <p style={{ margin: 0, fontSize: 14, color: '#fef08a', fontWeight: 700 }}>
                Winner:{' '}
                {gameState.winnerIds
                  .map((id) => getPlayer(gameState, id).name)
                  .join(' & ')}
                !
              </p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 18 }}>
              {gameState.finalScores.map((sc, idx) => (
                <div
                  key={sc.playerId}
                  className="cob-parchment-inset"
                  style={{
                    padding: 12,
                    borderColor: idx === 0 ? '#8c1b27' : '#ad844f',
                    borderWidth: idx === 0 ? 2 : 1.5,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, fontSize: 16 }}>
                      <span>#{idx + 1}</span>
                      <span style={{ width: 10, height: 10, borderRadius: '50%', background: sc.color }} />
                      {sc.name}
                    </span>
                    <strong style={{ fontSize: 22, color: '#6d141c' }}>{sc.totalVp} VP</strong>
                  </div>
                  <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center', fontSize: 12, color: '#452b15' }}>
                    <span>In-Game: <strong>{sc.inGameVp}</strong></span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <SilverlingTokenIcon size={15} /> Silverlings: <strong>+{sc.silverVp}</strong>
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <WorkerTokenIcon size={16} /> Workers/2: <strong>+{sc.workerVp}</strong>
                    </span>
                    <span>Unsold Goods: <strong>+{sc.unsoldGoodsVp}</strong></span>
                    <span>Knowledge: <strong>+{sc.knowledgeVp}</strong></span>
                    <span style={{ color: '#785a3a' }}>({sc.emptyEstateHexes} empty hexes)</span>
                  </div>
                  {sc.knowledgeDetails.length > 0 && (
                    <div style={{ marginTop: 4, fontSize: 11.5, color: '#6d141c', fontWeight: 700 }}>
                      {sc.knowledgeDetails.join(' • ')}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', justifyContent: 'center', gap: 10 }}>
              <button type="button" className="cob-btn-burgundy" onClick={handleExitToSetup}>
                Play Again
              </button>
              <button type="button" className="cob-btn-parchment" onClick={onBackHome}>
                Back to Hub
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ROUND-START WHITE DIE ROLL & FLYING GOODS TO DEPOT ANIMATION */}
      {roundAnim && (
        <>
          <div className="cob-round-stage">
            <div
              className="cob-parchment-panel"
              style={{
                padding: '10px 18px',
                borderColor: '#8c1b27',
                borderWidth: 2.5,
                boxShadow: '0 14px 34px rgba(24, 10, 4, 0.55)',
                display: 'flex',
                alignItems: 'center',
                gap: 14,
              }}
            >
              <DieFaceSvg
                value={roundAnim.whiteDie}
                color="#fbf3dc"
                size={54}
                rollKey={roundAnim.key}
                durationMs={800}
              />
              <div>
                <div
                  className="font-display"
                  style={{ fontSize: 15, fontWeight: 900, color: '#5c1018', lineHeight: 1.2 }}
                >
                  Phase {roundAnim.phaseLetter} • Round {roundAnim.roundInPhase}/5
                </div>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: '#3b2412', marginTop: 2 }}>
                  {roundAnim.stage === 'rolling'
                    ? 'Rolling White Die & Player Dice...'
                    : roundAnim.good
                    ? `Rolled [${roundAnim.whiteDie}] → Moving ${GOODS_META[roundAnim.good.colorIndex].name} to Depot ${roundAnim.whiteDie}!`
                    : `White Die rolled [${roundAnim.whiteDie}]!`}
                </div>
              </div>
              {roundAnim.good && (
                <div
                  ref={flightOriginRef}
                  style={{
                    width: 44,
                    height: 44,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    opacity: roundAnim.stage === 'rolling' ? 1 : 0,
                    transition: 'opacity 100ms ease',
                  }}
                >
                  <GoodsCrateBadge colorIndex={roundAnim.good.colorIndex} size={42} />
                </div>
              )}
            </div>
          </div>

          {roundAnim.stage === 'flying' && roundAnim.good && roundAnim.flight && (
            <div
              style={{
                position: 'fixed',
                left: 0,
                top: 0,
                zIndex: 140,
                pointerEvents: 'none',
                transform: roundAnim.flight.started
                  ? `translate3d(${roundAnim.flight.endX - 21}px, ${roundAnim.flight.endY - 21}px, 0) scale(0.62) rotate(360deg)`
                  : `translate3d(${roundAnim.flight.startX - 21}px, ${roundAnim.flight.startY - 21}px, 0) scale(1.18) rotate(0deg)`,
                transition: 'transform 640ms cubic-bezier(0.22, 0.85, 0.36, 1)',
                filter: 'drop-shadow(0 10px 18px rgba(24, 12, 4, 0.65)) drop-shadow(0 0 12px rgba(250, 204, 21, 0.85))',
              }}
            >
              <GoodsCrateBadge colorIndex={roundAnim.good.colorIndex} size={42} />
            </div>
          )}
        </>
      )}

      {(() => {
        cobHotkeyRef.current = (e: KeyboardEvent) => {
          if (isTypingInInput(e)) return;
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
          if (k === 'g') {
            e.preventDefault();
            setShowHelp((v) => !v);
            return;
          }
          if (showHelp || inspectorTarget || !canControlNow) return;
          if (k === '1' || k === '2') {
            const die = activePlayer.dice[Number(k) - 1];
            if (die && !die.used) {
              e.preventDefault();
              setSelectedDieId(die.id);
            }
            return;
          }
          if (k === 'e' && canEndPlayerTurn(gameState, activePlayer.id) && !gameState.pending) {
            e.preventDefault();
            mutateShared((s) => endPlayerTurn(s, activePlayer.id));
          }
        };
        return null;
      })()}

      {clashEvent && cutscenesEnabled && !gameState.gameOver && (
        <CombatCutsceneModal
          kicker={`CASTLES OF BURGUNDY · ${clashEvent.badge}`}
          title={clashEvent.title}
          subtitle={clashEvent.subtitle}
          accentColor="#d97706"
          peekBoard={clashPeek}
          onTogglePeek={() => setClashPeek((v) => !v)}
          onDisableCutscenes={() => setCutscenesEnabled(false)}
          onClose={() => {
            setClashEvent(null);
            setClashPeek(false);
          }}
          leftSide={{
            roleLabel: 'DUCHY OF BURGUNDY',
            name: clashEvent.playerName,
            accentColor: '#f59e0b',
            imageUrl: COB_CUTOUT_ASSETS.tokens.hexBackStandard,
            imageFit: 'contain',
            badgeText: `${clashEvent.vpAfter} VP Total`,
          }}
          rightSide={{
            roleLabel: clashEvent.badge,
            name: `+${clashEvent.vpDelta} Victory Points`,
            accentColor: '#22c55e',
            imageUrl: clashEvent.imgUrl,
            imageFit: 'contain',
            stamp: { text: `+${clashEvent.vpDelta} VP`, tone: 'gold' },
          }}
          centerBadge={{
            primary: `+${clashEvent.vpDelta} VP`,
            secondary: `Phase ${getPhaseLetter(gameState)}`,
            tone: 'gold',
          }}
        />
      )}

      {showHotkeys && (
        <HotkeysGuideModal
          title="Castles of Burgundy — Keyboard Hotkeys"
          subtitle="Select action dice, finish turns, open the Icon Guide, and toggle Cutscenes."
          accentColor="#d97706"
          shortcuts={COB_HOTKEYS}
          onClose={() => setShowHotkeys(false)}
        />
      )}

      {/* ICON GUIDE & ENLARGED RESOURCE/TILE INSPECTOR MODALS */}
      <IconHelpModal
        open={showHelp}
        playerCount={gameState.players.length}
        onClose={() => setShowHelp(false)}
      />
      <ResourceInspectorModal
        target={inspectorTarget}
        playerCount={gameState.players.length}
        onClose={() => setInspectorTarget(null)}
      />
    </div>
  );
};
