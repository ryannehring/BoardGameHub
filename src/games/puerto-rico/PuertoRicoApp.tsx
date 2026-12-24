import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Anchor,
  ArrowLeft,
  Award,
  BookOpen,
  Bot,
  Building2,
  Check,
  CheckCircle2,
  Compass,
  Crown,
  Eye,
  Keyboard,
  Link2,
  Package,
  Play,
  Radio,
  RotateCcw,
  ScrollText,
  Ship,
  Sparkles,
  Store,
  Swords,
  User,
  Users,
  Wand2,
  Wifi,
  X,
  ZoomIn,
} from 'lucide-react';
import { copyTextToClipboard } from '../../hub/clipboard';
import { buildRoomInviteUrl } from '../../hub/lanNetwork';
import {
  ActiveRoomSummary,
  fetchActiveRooms,
  sanitizeRoomCode,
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
import { useLanRoom } from '../../hub/useLanRoom';
import { useSeedForOneGame } from '../../hub/useSeedForOneGame';
import {
  SetupStageToast,
  useSetupChoreography,
  type SetupWave,
} from '../../hub/useSetupChoreography';
import { AnimatedActionCard, AnimatedBattleTarget } from '../../hub/animations';
import type { GameAppProps } from '../../hub/types';
import { useIsPhone, useIsTouch } from '../../hub/useViewport';
import {
  BUILDING_COLUMNS,
  BUILDINGS,
  GOOD_INFO,
  GOODS_ORDER,
  PR_ASSETS,
  ROLES,
  SETUP_BY_PLAYERS,
} from './data';
import {
  autoStaffPlayerInMayor,
  buildCityBuilding,
  canBuildBuilding,
  canPassOptionalWharf,
  confirmMayorPlacement,
  createPuertoRicoGame,
  getActiveQuarriesCount,
  getBuildingCost,
  getLegalShipments,
  getSellableGoods,
  getTotalColonists,
  getTotalGoods,
  getTradePrice,
  getUsedCitySpaces,
  getWarehouseCapacity,
  hasActiveBuilding,
  hasBuilding,
  pickCraftsmanBonusGood,
  resolveCaptainStorage,
  runAiStep,
  selectRole,
  sellGoodInTrader,
  shipGoodsInCaptain,
  takeSettlerTile,
  toggleBuildingColonist,
  toggleIslandColonist,
  useHaciendaAction,
} from './puertoRicoEngine';
import {
  GoodType,
  PuertoRicoConfig,
  PuertoRicoPlayer,
  PuertoRicoState,
} from './types';
import {
  GoodBarrelIcon,
  PRCardAction,
  PRHelpTarget,
  PuertoRicoHelpCard,
} from './PuertoRicoHelpCard';
import { PR_CUTOUT_ASSETS } from './prCutoutAssets';
import './puertoRico.css';

import {
  PR_HOTKEYS,
  PR_PHONE_TABS,
  PR_SETUP_WAVES,
  type PrClashEvent,
  type PrPhoneTab,
} from './viewHelpers';
import { PrEstateBoard } from './components/PrEstateBoard';
import { PrLanLobby, PrSetup } from './components/PrSetup';
import { PrChronicleDrawer, PrGameOverModal, PrSeatClaimModal } from './components/PrModals';
import { PrRoleStrip } from './components/PrRoleStrip';

export const PuertoRicoApp: React.FC<GameAppProps> = ({
  initialRoomCode,
  onBackHome,
}) => {
  const [state, setState] = useState<PuertoRicoState | null>(null);
  const [setupRunSeq, setSetupRunSeq] = useState<number>(0);
  const lan = useLanRoom<PuertoRicoState>({
    gameType: 'puerto-rico',
    initialRoomCode,
    maxPlayers: 5,
    setLocalState: setState,
    onStateSync: (nextState, payload) => {
      if (payload.phase === 'playing' && nextState) {
        setState(nextState);
      } else if (payload.phase === 'lobby') {
        setState(null);
      }
    },
  });
  const {
    clientId,
    roomId: lanRoomId,
    phase: lanPhase,
    lobby: lobbyState,
    seatOwners,
    connected: lanConnected,
    clientsCount: lanClientsCount,
    error: errorMsg,
    setError: setErrorMsg,
    mutateShared,
  } = lan;
  const [linkCopyState, setLinkCopyState] = useState<'copied' | 'failed' | null>(null);

  // Modals & Collapsible Drawers
  const [helpTarget, setHelpTarget] = useState<PRHelpTarget | null>(null);
  const [showChronicle, setShowChronicle] = useState(false);
  const [inspectedPlayerIdx, setInspectedPlayerIdx] = useState<number | null>(null);

  // Setup configuration
  const [setupMode, setSetupMode] = useState<'ai' | 'local' | 'lan'>('ai');
  const [playerCount, setPlayerCount] = useState<2 | 3 | 4 | 5>(3);
  const [playerNames, setPlayerNames] = useState<string[]>([
    'Governor 1',
    'Governor 2',
    'Governor 3',
    'Governor 4',
    'Governor 5',
  ]);
  const [seatAiFlags, setSeatAiFlags] = useState<boolean[]>([
    false,
    true,
    true,
    true,
    true,
  ]);
  const [myName, setMyName] = useState('Governor 1');
  const [roomCodeInput, setRoomCodeInput] = useState(initialRoomCode || 'SANJUAN');
  const [activeRooms, setActiveRooms] = useState<ActiveRoomSummary[]>([]);
  const [seedInput, setSeedInput] = useState<string>('');
  useSeedForOneGame(state, lan.roomId, setSeedInput);

  // Live UI view state
  const [viewedPlayerIdx, setViewedPlayerIdx] = useState<number>(0);
  const [storageWarehousePicks, setStorageWarehousePicks] = useState<GoodType[]>([]);
  const [storageWindrosePick, setStorageWindrosePick] = useState<GoodType | null>(null);
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } =
    useCutscenesPreference('puerto-rico');
  const [showHotkeys, setShowHotkeys] = useState(false);
  const [clashEvent, setClashEvent] = useState<PrClashEvent | null>(null);
  const [clashPeek, setClashPeek] = useState(false);
  // Phone-only view state (tabs only ever change when the player taps)
  const isPhone = useIsPhone();
  const isTouch = useIsTouch();
  const tapWord = isTouch ? 'Tap' : 'Click';
  const [phoneTab, setPhoneTab] = useState<PrPhoneTab>('roles');
  const [settlerPickIdx, setSettlerPickIdx] = useState<number | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const openPhoneTab = (tab: PrPhoneTab) => {
    setPhoneTab(tab);
    mainRef.current?.scrollTo({ top: 0 });
  };
  const prevPrLogIdRef = useRef<string | null>(null);
  const clashSeqRef = useRef(0);
  const prHotkeyRef = useRef<(e: KeyboardEvent) => void>(() => {});

  // Staged tabletop setup waves: Caribbean Harbor & Supplies -> Role Cards -> Cargo Ships/Trading House/Plantations -> Building Market & Estates
  const setupAnim = useSetupChoreography({
    matchKey:
      state && lanPhase !== 'lobby'
        ? `${state.seed}-${setupRunSeq}`
        : null,
    waves: PR_SETUP_WAVES,
    enabled: Boolean(
      state && lanPhase !== 'lobby' && state.round === 1 && state.phase !== 'game_over'
    ),
    settleDurationMs: 560,
  });

  // Escape/Space skips setup animation; Escape closes modals & drawers
  useEffect(() => {
    if (!setupAnim.isAnimating && !helpTarget && !showChronicle && inspectedPlayerIdx === null) {
      return;
    }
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
        if (helpTarget) {
          setHelpTarget(null);
        } else if (inspectedPlayerIdx !== null) {
          setInspectedPlayerIdx(null);
        } else if (showChronicle) {
          setShowChronicle(false);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setupAnim.isAnimating, setupAnim.skip, helpTarget, showChronicle, inspectedPlayerIdx]);

  const controlledPlayerIndex = useMemo<number | null>(() => {
    if (!lanRoomId || !state) return null;
    for (const [pid, ownerCid] of Object.entries(seatOwners)) {
      if (ownerCid === clientId) {
        const idx = state.players.findIndex((p) => p.id === pid);
        if (idx >= 0) return idx;
      }
    }
    return null;
  }, [lanRoomId, state, seatOwners, clientId]);

  // Poll active LAN rooms while on setup screen
  useEffect(() => {
    if (state || lanRoomId) return;
    let alive = true;
    const load = async () => {
      const list = await fetchActiveRooms('puerto-rico');
      if (alive) setActiveRooms(list);
    };
    load();
    const t = setInterval(load, 3500);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [state, lanRoomId]);

  const currentActorIndex = state
    ? state.phase === 'select_role'
      ? state.roleSelectorIndex
      : state.activePlayerIndex
    : 0;

  // Auto-focus viewed player board on active human player (or your LAN seat)
  useEffect(() => {
    if (!state) return;
    if (lanRoomId && controlledPlayerIndex !== null) {
      setViewedPlayerIdx(controlledPlayerIndex);
      return;
    }
    const actor = state.players[currentActorIndex];
    if (actor && !actor.isAi) {
      setViewedPlayerIdx(currentActorIndex);
    }
  }, [state?.phase, currentActorIndex, lanRoomId, controlledPlayerIndex, state?.players]);

  // Reset storage draft choices whenever Captain storage player changes
  useEffect(() => {
    setStorageWarehousePicks([]);
    setStorageWindrosePick(null);
  }, [state?.captainMeta?.inStorageSubphase, state?.activePlayerIndex]);

  // Detect Shipping / Trading / Construction cutscenes (unshift order: state.log[0] is newest)
  useEffect(() => {
    if (!state) {
      prevPrLogIdRef.current = null;
      setClashEvent(null);
      setClashPeek(false);
      return;
    }
    const latest = state.log[0];
    if (!latest || latest.id === prevPrLogIdRef.current) return;
    const isInitial = prevPrLogIdRef.current === null;
    prevPrLogIdRef.current = latest.id;
    if (isInitial || !cutscenesEnabled) return;

    const msg = latest.message;
    // Skip role-selection announcements ("chose Captain") and generic ship departures ("sailed with")
    if (/\bchose\b/i.test(msg) || /sailed with/i.test(msg)) return;
    const isShip = /\bshipped\b/i.test(msg);
    const isTrade = /\bsold\b/i.test(msg);
    const isBuild = /\bbuilt\b|\bconstructed\b/i.test(msg);
    if (!isShip && !isTrade && !isBuild) return;

    const p =
      state.players.find((pl) => msg.startsWith(pl.name)) ??
      state.players[state.activePlayerIndex] ??
      state.players[0];
    const matchedGood = GOODS_ORDER.find((g) =>
      msg.toLowerCase().includes(GOOD_INFO[g].name.toLowerCase())
    );
    const matchedBuilding = isBuild
      ? Object.values(BUILDINGS).find((b) => msg.includes(b.name))
      : undefined;

    clashSeqRef.current += 1;
    setClashEvent({
      id: clashSeqRef.current,
      title: isShip
        ? `${p.name} Ships ${matchedGood ? GOOD_INFO[matchedGood].name : 'Cargo'} for VP!`
        : isTrade
        ? `${p.name} Trades ${matchedGood ? GOOD_INFO[matchedGood].name : 'Goods'} at the Market!`
        : `${p.name} Constructs ${matchedBuilding?.name ?? 'a City Building'}!`,
      subtitle: msg,
      playerName: p.name,
      vp: p.vpChips,
      doubloons: p.doubloons,
      badge: isShip ? 'CARGO SHIPPED' : isTrade ? 'TRADED GOODS' : 'SAN JUAN CONSTRUCTION',
      targetName: isBuild
        ? matchedBuilding?.name ?? 'City Building'
        : matchedGood
        ? GOOD_INFO[matchedGood].name
        : 'San Juan Cargo',
      centerSecondary: isShip ? 'CAPTAIN' : isTrade ? 'TRADER' : 'BUILDER',
      imgUrl: isBuild
        ? matchedBuilding?.imageUrl ?? PR_CUTOUT_ASSETS.colonist
        : matchedGood
        ? PR_CUTOUT_ASSETS.barrels[matchedGood]
        : PR_CUTOUT_ASSETS.barrels.coffee,
    });
    setClashPeek(false);
  }, [state, cutscenesEnabled]);

  useEffect(() => {
    if (!cutscenesEnabled) {
      setClashEvent(null);
      setClashPeek(false);
    }
  }, [cutscenesEnabled]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => prHotkeyRef.current(e);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Automated AI Governor turns (paused while setup choreography or cutscene is animating)
  useEffect(() => {
    if (!state || state.phase === 'game_over' || setupAnim.isAnimating || clashEvent) return;
    const actor = state.players[currentActorIndex];
    if (!actor?.isAi) return;
    // In LAN mode, only seat 0 (host) drives AI turns
    if (lanRoomId && controlledPlayerIndex !== 0) return;

    const t = setTimeout(() => {
      mutateShared((s) => runAiStep(s));
    }, 640);
    return () => clearTimeout(t);
  }, [state, currentActorIndex, lanRoomId, controlledPlayerIndex, mutateShared, setupAnim.isAnimating, clashEvent]);

  // === LOBBY & SETUP HANDLERS ===
  const handleSelectSetupMode = (mode: 'ai' | 'local' | 'lan') => {
    setSetupMode(mode);
    if (mode === 'ai') {
      setSeatAiFlags([false, true, true, true, true]);
    } else if (mode === 'local') {
      setSeatAiFlags([false, false, false, false, false]);
    }
  };

  const handleToggleSeatAi = (idx: number) => {
    if (idx === 0) return;
    setSeatAiFlags((prev) => {
      const next = [...prev];
      next[idx] = !next[idx];
      return next;
    });
  };

  const handleStartLocalOrAi = () => {
    const playersCfg: PuertoRicoConfig['players'] = Array.from({ length: playerCount }).map(
      (_, idx) => {
        const isBot = idx > 0 && seatAiFlags[idx];
        return {
          name: isBot
            ? `Governor Bot ${idx}`
            : playerNames[idx]?.trim() || `Governor ${idx + 1}`,
          isAi: isBot,
        };
      }
    );
    const created = createPuertoRicoGame({
      players: playersCfg,
      seed: resolveGameSeed(seedInput),
    });
    setSetupRunSeq((n) => n + 1);
    setState(created);
    setViewedPlayerIdx(0);
    setInspectedPlayerIdx(null);
    setShowChronicle(false);
    setPhoneTab('roles');
  };

  const handleCreateLobby = async () => {
    const code = sanitizeRoomCode(roomCodeInput);
    await lan.createLobby(code, myName.trim() || 'Governor 1', undefined, {
      useBlightedIslandCard: false,
    });
  };

  const handleJoinRoom = async (roomId: string) => {
    await lan.joinRoom(roomId, myName.trim() || '');
  };

  const handleStartLobbyMatch = async () => {
    if (!lanRoomId || !lobbyState) return;
    if (lobbyState.members.length < 2 || lobbyState.members.length > 5) {
      setErrorMsg('Puerto Rico requires 2 to 5 Governors in the lobby!');
      return;
    }
    const cfg: PuertoRicoConfig = {
      players: lobbyState.members.map((m, i) => ({
        name: m.name.trim() || `Governor ${i + 1}`,
        isAi: false,
      })),
      seed: resolveGameSeed(seedInput),
    };
    const initialState = createPuertoRicoGame(cfg);
    const seatMap: Record<string, string> = {};
    lobbyState.members.forEach((m, i) => {
      seatMap[initialState.players[i].id] = m.clientId;
    });
    const ok = await lan.startGame(initialState, seatMap);
    if (ok) setSetupRunSeq((n) => n + 1);
  };

  const handleCopyLink = async () => {
    if (!lanRoomId) return;
    const ok = await copyTextToClipboard(buildRoomInviteUrl());
    setLinkCopyState(ok ? 'copied' : 'failed');
    setTimeout(() => setLinkCopyState(null), 2200);
  };

  const handleLeaveOrReset = async () => {
    await lan.leaveRoom();
    setState(null);
    setInspectedPlayerIdx(null);
    setShowChronicle(false);
    setHelpTarget(null);
  };

  const handleRematch = () => {
    if (!state) return;
    const cfg: PuertoRicoConfig = {
      players: state.players.map((p) => ({ name: p.name, isAi: p.isAi })),
    };
    setSetupRunSeq((n) => n + 1);
    mutateShared(() => createPuertoRicoGame(cfg));
  };

  // === VIEW 1: LAN LOBBY ===
  if (lanRoomId && lanPhase === 'lobby' && lobbyState && !state) {
    return (
      <PrLanLobby
        lanRoomId={lanRoomId}
        lobbyState={lobbyState}
        clientId={clientId}
        lanConnected={lanConnected}
        lanClientsCount={lanClientsCount}
        linkCopyState={linkCopyState}
        errorMsg={errorMsg}
        onLeave={handleLeaveOrReset}
        onCopyLink={handleCopyLink}
        onStartLobbyMatch={handleStartLobbyMatch}
        onToggleReady={(ready) => void lan.updateMember({ ready })}
      />
    );
  }

  // === VIEW 2: VISUAL SETUP SCREEN ===
  if (!state) {
    return (
      <PrSetup
        setupMode={setupMode}
        playerCount={playerCount}
        playerNames={playerNames}
        seatAiFlags={seatAiFlags}
        myName={myName}
        roomCodeInput={roomCodeInput}
        activeRooms={activeRooms}
        seedInput={seedInput}
        errorMsg={errorMsg}
        helpTarget={helpTarget}
        onBackHome={onBackHome}
        onSelectSetupMode={handleSelectSetupMode}
        onSetPlayerCount={setPlayerCount}
        onSetPlayerNames={setPlayerNames}
        onToggleSeatAi={handleToggleSeatAi}
        onSetMyName={setMyName}
        onSetRoomCodeInput={setRoomCodeInput}
        onSetSeedInput={setSeedInput}
        onStartLocalOrAi={handleStartLocalOrAi}
        onCreateLobby={handleCreateLobby}
        onJoinRoom={handleJoinRoom}
        onSelectHelpTarget={setHelpTarget}
      />
    );
  }

  // === VIEW 3: LIVE PUERTO RICO SPECIAL EDITION TABLETOP ===
  const needsSeatClaim = Boolean(
    lanRoomId && lanPhase === 'playing' && controlledPlayerIndex === null
  );
  const activePlayer = state.players[currentActorIndex];
  const governorPlayer = state.players[state.governorIndex];
  const canControlCurrent =
    !needsSeatClaim &&
    !setupAnim.isAnimating &&
    !activePlayer.isAi &&
    (lanRoomId === null || controlledPlayerIndex === currentActorIndex);

  const viewedPlayer: PuertoRicoPlayer =
    state.players[viewedPlayerIdx] ?? state.players[0];
  const isViewingActive = viewedPlayerIdx === currentActorIndex;
  const isMayorEditable =
    state.phase === 'mayor' && canControlCurrent && isViewingActive;

  const legalShipments =
    state.phase === 'captain' && !state.captainMeta?.inStorageSubphase && canControlCurrent
      ? getLegalShipments(state, currentActorIndex)
      : [];
  const sellableGoods =
    state.phase === 'trader' && canControlCurrent
      ? getSellableGoods(state, currentActorIndex)
      : [];
  const canTakeQuarry =
    state.phase === 'settler' &&
    canControlCurrent &&
    state.quarriesRemaining > 0 &&
    activePlayer.island.length < 12 &&
    (state.roleChooserIndex === currentActorIndex ||
      hasActiveBuilding(activePlayer, 'construction_hut'));
  const canUseHacienda =
    state.phase === 'settler' &&
    canControlCurrent &&
    activePlayer.island.length < 12 &&
    hasActiveBuilding(activePlayer, 'hacienda') &&
    !state.settlerMeta?.haciendaUsedBy.includes(currentActorIndex);

  const activeRoleDef = state.activeRole ? ROLES[state.activeRole] : null;

  const phaseLabel = (() => {
    if (state.phase === 'game_over') return 'Final Scoring';
    if (state.phase === 'select_role') return 'Choose Role';
    if (state.phase === 'captain' && state.captainMeta?.inStorageSubphase) {
      return 'Captain • Storage';
    }
    return activeRoleDef ? activeRoleDef.name : state.phase;
  })();

  const phasePrompt = (() => {
    if (state.phase === 'game_over') return 'Voyage Complete — Final Scoring!';
    if (activePlayer.isAi) {
      return `${activePlayer.name} (AI) is resolving ${
        state.phase === 'select_role'
          ? 'Role Selection'
          : activeRoleDef
          ? activeRoleDef.name
          : state.phase
      }…`;
    }
    switch (state.phase) {
      case 'select_role':
        return `${activePlayer.name}: Choose a glowing Role Card from the strip below.`;
      case 'settler':
        return `${activePlayer.name}: Pick a glowing Plantation${
          canTakeQuarry ? ' or Stone Quarry' : ''
        } in the Harbor Market (or Pass).`;
      case 'mayor':
        return `${activePlayer.name}: Click City Buildings or Island Tiles to staff your ${activePlayer.sanJuanColonists} San Juan ${activePlayer.sanJuanColonists === 1 ? 'Colonist' : 'Colonists'}, then Confirm Mayor.`;
      case 'builder':
        return `${activePlayer.name}: Buy any glowing Building in the San Juan Market (or Pass).`;
      case 'craftsman':
        return `${activePlayer.name}: Craftsman Privilege — Pick 1 bonus barrel of a good you produced!`;
      case 'trader':
        return `${activePlayer.name}: Sell 1 good at the Trading House (or Pass).`;
      case 'captain':
        if (state.captainMeta?.inStorageSubphase) {
          const whCap = getWarehouseCapacity(activePlayer);
          return `${activePlayer.name}: Store Surplus Goods — Keep 1 free barrel${
            whCap > 0 ? ` + ${whCap} Warehouse type(s)` : ''
          }; remaining barrels spoil!`;
        }
        if (canPassOptionalWharf(state, currentActorIndex)) {
          return `${activePlayer.name}: No public Cargo Ships available — ship via your Private Wharf or skip optional Wharf!`;
        }
        return `${activePlayer.name}: Load a glowing Cargo Ship in the Harbor${
          hasActiveBuilding(activePlayer, 'wharf') &&
          !state.captainMeta?.wharfUsedBy.includes(currentActorIndex)
            ? ' or use your Private Wharf'
            : ''
        }!`;
      default:
        return '';
    }
  })();

  // === PHONE LAYOUT HELPERS ===
  const decisionTab: PrPhoneTab | null = !canControlCurrent
    ? null
    : state.phase === 'select_role'
    ? 'roles'
    : state.phase === 'builder'
    ? 'market'
    : state.phase === 'mayor'
    ? 'island'
    : state.phase === 'settler' ||
      state.phase === 'trader' ||
      (state.phase === 'captain' && !state.captainMeta?.inStorageSubphase)
    ? 'port'
    : null;

  const phonePrompt = (() => {
    const who = activePlayer.name;
    if (state.phase === 'game_over' || activePlayer.isAi) return phasePrompt;
    if (!canControlCurrent) return `Waiting for ${who} — ${phaseLabel}…`;
    switch (state.phase) {
      case 'select_role':
        return `${who}: Draft a role`;
      case 'settler':
        return `${who}: Take a plantation${canTakeQuarry ? ' or quarry' : ''}`;
      case 'mayor':
        return activePlayer.sanJuanColonists > 0
          ? `${who}: Place ${activePlayer.sanJuanColonists} ${
              activePlayer.sanJuanColonists === 1 ? 'colonist' : 'colonists'
            }, then confirm`
          : `${who}: All colonists placed — confirm`;
      case 'builder':
        return `${who}: Buy one building, or pass`;
      case 'craftsman':
        return `${who}: Pick 1 bonus barrel`;
      case 'trader':
        return sellableGoods.length > 0
          ? `${who}: Sell 1 good, or pass`
          : `${who}: Nothing you can sell — pass`;
      case 'captain':
        if (state.captainMeta?.inStorageSubphase) {
          const whCap = getWarehouseCapacity(activePlayer);
          return `${who}: Keep 1 barrel${
            whCap > 0 ? ` + ${whCap} warehouse ${whCap === 1 ? 'good' : 'goods'}` : ''
          } — the rest spoils`;
        }
        return canPassOptionalWharf(state, currentActorIndex)
          ? `${who}: Ship from your Wharf, or skip`
          : `${who}: Load a cargo ship (required)`;
      default:
        return phasePrompt;
    }
  })();

  // On phones a tap enlarges the card first; this is the confirm button (or lock reason) it shows.
  const phoneCardAction: PRCardAction | null = (() => {
    if (!isPhone || !helpTarget || state.phase === 'game_over') return null;
    const run = (fn: (s: PuertoRicoState) => PuertoRicoState) => () => {
      setHelpTarget(null);
      setSettlerPickIdx(null);
      mutateShared(fn);
    };
    if (helpTarget.kind === 'role') {
      const rid = helpTarget.def.id;
      if (state.phase !== 'select_role' || !canControlCurrent) return null;
      if (!state.availableRoles.includes(rid)) return { reason: 'Already drafted this round' };
      const coins = state.roleDoubloons[rid] ?? 0;
      return {
        label: `Draft ${helpTarget.def.name}${coins > 0 ? ` (+${coins}💰)` : ''}`,
        onConfirm: run((s) => selectRole(s, currentActorIndex, rid)),
      };
    }
    if (helpTarget.kind === 'building') {
      const { def } = helpTarget;
      if (state.phase !== 'builder' || !canControlCurrent) return null;
      const cost = getBuildingCost(state, currentActorIndex, def.id);
      if (canBuildBuilding(state, currentActorIndex, def.id)) {
        return {
          label: `Build ${def.name} for ${cost}💰`,
          onConfirm: run((s) => buildCityBuilding(s, currentActorIndex, def.id)),
        };
      }
      return {
        reason: hasBuilding(activePlayer, def.id)
          ? 'You already own this building'
          : (state.buildingSupply[def.id] ?? 0) <= 0
          ? 'Sold out'
          : getUsedCitySpaces(activePlayer) + def.citySpaces > 12
          ? 'Not enough city spaces left'
          : `Costs ${cost}💰 — you have ${activePlayer.doubloons}`,
      };
    }
    if (helpTarget.kind === 'quarry') {
      if (state.phase !== 'settler' || !canControlCurrent) return null;
      if (canTakeQuarry) {
        return {
          label: 'Take this Quarry',
          onConfirm: run((s) => takeSettlerTile(s, currentActorIndex, { kind: 'quarry' })),
        };
      }
      return {
        reason:
          activePlayer.island.length >= 12
            ? 'Your island is full'
            : state.quarriesRemaining <= 0
            ? 'No quarries left'
            : 'Only the role chooser or a staffed Construction Hut may take a Quarry',
      };
    }
    if (helpTarget.kind === 'good' && settlerPickIdx !== null) {
      if (state.phase !== 'settler' || !canControlCurrent) return null;
      if (state.faceUpPlantations[settlerPickIdx] !== helpTarget.good) return null;
      if (activePlayer.island.length >= 12) return { reason: 'Your island is full' };
      return {
        label: `Take this ${GOOD_INFO[helpTarget.good].name} Plantation`,
        onConfirm: run((s) =>
          takeSettlerTile(s, currentActorIndex, {
            kind: 'plantation',
            displayIndex: settlerPickIdx,
          })
        ),
      };
    }
    return null;
  })();

  const inspectedPlayer =
    inspectedPlayerIdx !== null ? state.players[inspectedPlayerIdx] ?? null : null;

  return (
    <div className="pr-shell pr-match" data-tab={phoneTab} data-phase={state.phase}>
      <SetupStageToast setup={setupAnim} />

      {/* === 1. SLIM TOP FLOW BAR === */}
      <header className="pr-flowbar">
        <div className="pr-flow-left">
          <span className="pr-brand-title font-display">PUERTO RICO</span>
          <span className="pr-round-pill">Round {state.round}</span>
          {state.endGameTriggered && (
            <span className="pr-final-pill">FINAL ROUND!</span>
          )}

          {/* Governor Crest */}
          <div className="pr-gov-crest" title="Current Governor (drafts first this round)">
            <img src={PR_ASSETS.governorCard} alt="Governor" />
            <span>Gov: {governorPlayer.name}</span>
          </div>

          {/* Active Phase / Role Pill */}
          <button
            type="button"
            className="pr-phase-pill"
            onClick={() => {
              if (activeRoleDef) setHelpTarget({ kind: 'role', def: activeRoleDef });
            }}
            style={
              activeRoleDef
                ? {
                    borderColor: activeRoleDef.accentColor,
                    color: '#fffbeb',
                    cursor: 'pointer',
                  }
                : undefined
            }
            title={activeRoleDef ? `Inspect ${activeRoleDef.name} role` : phaseLabel}
          >
            <Compass size={13} />
            <span>{phaseLabel}</span>
            {state.phase !== 'game_over' && (
              <span style={{ opacity: 0.75, fontWeight: 600 }}>• {activePlayer.name}</span>
            )}
          </button>
        </div>

        {/* Supply Tracks */}
        <div className={`pr-flow-tracks ${setupAnim.waveClass('board', 'slide')}`}>
          <div
            className={`pr-track-chip${state.vpPool <= 12 ? ' is-low' : ''}`}
            title="Remaining Victory Point Chips (Game ends at 0!)"
          >
            <img src={PR_ASSETS.vp5} alt="VP" className="pr-mini-token" />
            <strong>{state.vpPool}</strong>
            <span>VP</span>
          </div>

          <div
            className={`pr-track-chip${state.colonistSupply <= state.players.length * 2 ? ' is-low' : ''}`}
            title="Colonists aboard the Colonist Ship / Remaining in Supply"
          >
            <img
              src={PR_CUTOUT_ASSETS.colonist}
              alt="Colonists"
              className="pr-mini-token"
            />
            <strong style={{ color: '#fdba74' }}>{state.colonistShip}</strong>
            <span>{isPhone ? `ship · ${state.colonistSupply}` : <>Ship • {state.colonistSupply} Sup</>}</span>
          </div>

          <button
            type="button"
            className="pr-track-chip is-clickable"
            onClick={() => setHelpTarget({ kind: 'quarry' })}
            title="Stone Quarries remaining — click to inspect Quarry rules"
          >
            <strong>{state.quarriesRemaining}</strong>
            <span>{isPhone ? 'Quarry' : 'Quarries'}</span>
          </button>
        </div>

        {/* Right: Unified Spirit-Island-style GameMenu */}
        <div className="pr-flow-right">
          <GameMenu
            theme="maritime"
            lan={
              lanRoomId
                ? {
                    roomId: lanRoomId,
                    connected: lanConnected,
                    clientsCount: lanClientsCount,
                  }
                : null
            }
            seed={state.seed}
            actions={[
              {
                id: 'cutscenes',
                label: 'Action Cutscenes',
                icon: <Swords size={15} />,
                badge: cutscenesEnabled ? 'ON' : 'OFF',
                keepOpen: true,
                onClick: toggleCutscenes,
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
              {
                id: 'guide',
                label: 'Building & Role Guide',
                icon: <BookOpen size={15} />,
                onClick: () => setHelpTarget({ kind: 'guide', initialTab: 'rules' }),
              },
              {
                id: 'chronicle',
                label: showChronicle ? 'Hide Action Chronicle' : 'Action Chronicle',
                icon: <ScrollText size={15} />,
                badge: `${state.log.length}`,
                onClick: () => setShowChronicle((prev) => !prev),
              },
            ]}
            onNewGame={handleLeaveOrReset}
            newGameLabel={lanRoomId ? 'Leave room' : 'New game'}
            onBackHome={onBackHome}
          />
        </div>
      </header>

      {lanRoomId && errorMsg && (
        <p role="alert" className="room-action-error">
          {errorMsg}
        </p>
      )}

      {/* === 2. CONTEXTUAL ACTION RIBBON === */}
      <div className={`pr-ribbon-wrap ${setupAnim.waveClass('board', 'slide')}`}>
        <div className={`pr-action-ribbon${activePlayer.isAi ? ' is-ai' : ''}`}>
          <div className="pr-ribbon-lead">
            <div className="pr-ribbon-icon">
              {activePlayer.isAi ? <Bot size={17} /> : <Crown size={17} />}
            </div>
            <div>
              <div className="pr-ribbon-title">{isPhone ? phonePrompt : phasePrompt}</div>
              <div className="pr-ribbon-sub">
                {activeRoleDef && (
                  <span className="pr-ribbon-priv">
                    Privilege (
                    {state.roleChooserIndex !== null
                      ? state.players[state.roleChooserIndex].name
                      : ''}
                    ): {activeRoleDef.privilegeSummary}
                  </span>
                )}
                {isPhone && !activeRoleDef && !state.lastActionEvent && (
                  <span>Tap any card to enlarge it</span>
                )}
                {state.lastActionEvent && (
                  <span className="pr-ribbon-event">
                    <Sparkles size={11} /> {state.lastActionEvent.label}
                  </span>
                )}
              </div>
            </div>
          </div>

          {isPhone && (
            <div className="pr-phone-status" aria-label={`${viewedPlayer.name}'s resources`}>
              <span className="pr-ps-item">
                <img src={PR_ASSETS.coin1} alt="Doubloons" className="pr-mini-token" />
                {viewedPlayer.doubloons}
              </span>
              <span className="pr-ps-item">
                <img src={PR_ASSETS.vp1} alt="VP chips" className="pr-mini-token" />
                {viewedPlayer.vpChips}
              </span>
              <span className={`pr-ps-item${viewedPlayer.sanJuanColonists > 0 ? ' is-alert' : ''}`}>
                <img
                  src={PR_CUTOUT_ASSETS.colonist}
                  alt="Colonists waiting in San Juan"
                  className="pr-mini-token"
                />
                {viewedPlayer.sanJuanColonists}
              </span>
              <span className="pr-ps-sep" />
              {GOODS_ORDER.map((g) => (
                <span key={g} className={`pr-ps-item${viewedPlayer.goods[g] > 0 ? '' : ' is-zero'}`}>
                  <GoodBarrelIcon good={g} size={14} />
                  {viewedPlayer.goods[g]}
                </span>
              ))}
            </div>
          )}

          <div className="pr-ribbon-actions">
            {isPhone && decisionTab && decisionTab !== phoneTab && (
              <button
                type="button"
                className="btn btn-primary btn-sm pr-go-tab"
                onClick={() => openPhoneTab(decisionTab)}
              >
                Go to {PR_PHONE_TABS.find((t) => t.id === decisionTab)?.label}
              </button>
            )}
            {state.phase === 'settler' && canControlCurrent && (
              <>
                {canUseHacienda && (
                  <button
                    type="button"
                    className="btn btn-accent btn-sm"
                    onClick={() => mutateShared((s) => useHaciendaAction(s, currentActorIndex))}
                  >
                    <Sparkles size={13} /> Hacienda: Draw Blind
                  </button>
                )}
                {canTakeQuarry && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() =>
                      mutateShared((s) =>
                        takeSettlerTile(s, currentActorIndex, { kind: 'quarry' })
                      )
                    }
                  >
                    Take Quarry ({state.quarriesRemaining})
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() =>
                    mutateShared((s) =>
                      takeSettlerTile(s, currentActorIndex, { kind: 'pass' })
                    )
                  }
                >
                  Pass Settler
                </button>
              </>
            )}

            {state.phase === 'mayor' && canControlCurrent && (
              <>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() =>
                    mutateShared((s) =>
                      confirmMayorPlacement(
                        autoStaffPlayerInMayor(s, currentActorIndex),
                        currentActorIndex
                      )
                    )
                  }
                >
                  <Wand2 size={13} /> {isPhone ? 'Auto & Confirm' : <>Auto-Staff &amp; Confirm Mayor</>}
                </button>
                <button
                  type="button"
                  className="btn btn-accent btn-sm"
                  onClick={() =>
                    mutateShared((s) => autoStaffPlayerInMayor(s, currentActorIndex))
                  }
                >
                  {isPhone ? 'Auto-Staff' : 'Auto-Staff Only'}
                </button>
                <button
                  type="button"
                  className="btn btn-success btn-sm"
                  onClick={() =>
                    mutateShared((s) => confirmMayorPlacement(s, currentActorIndex))
                  }
                >
                  <CheckCircle2 size={14} /> {isPhone ? 'Confirm' : 'Confirm Staffing'}
                </button>
              </>
            )}

            {state.phase === 'builder' && canControlCurrent && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() =>
                  mutateShared((s) => buildCityBuilding(s, currentActorIndex, null))
                }
              >
                Pass Building
              </button>
            )}

            {state.phase === 'craftsman' &&
              state.craftsmanMeta?.awaitingChooserBonus &&
              canControlCurrent && (
                <>
                  {(state.craftsmanMeta.producedByPlayer[currentActorIndex] ?? [])
                    .filter((g) => state.goodsSupply[g] > 0)
                    .map((g) => (
                      <button
                        key={g}
                        type="button"
                        className="btn btn-primary btn-sm"
                        style={{
                          background: GOOD_INFO[g].bg,
                          borderColor: GOOD_INFO[g].border,
                          color: GOOD_INFO[g].text,
                        }}
                        onClick={() =>
                          mutateShared((s) =>
                            pickCraftsmanBonusGood(s, currentActorIndex, g)
                          )
                        }
                      >
                        <GoodBarrelIcon good={g} size={13} /> +1 Bonus {GOOD_INFO[g].name}
                      </button>
                    ))}
                </>
              )}

            {state.phase === 'trader' && canControlCurrent && (
              <>
                {sellableGoods.map((g) => {
                  const price = getTradePrice(state, currentActorIndex, g);
                  return (
                    <button
                      key={g}
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() =>
                        mutateShared((s) => sellGoodInTrader(s, currentActorIndex, g))
                      }
                    >
                      <GoodBarrelIcon good={g} size={13} /> Sell {GOOD_INFO[g].name} (+{price}💰)
                    </button>
                  );
                })}
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() =>
                    mutateShared((s) => sellGoodInTrader(s, currentActorIndex, null))
                  }
                >
                  Pass Trader
                </button>
              </>
            )}

            {state.phase === 'captain' &&
              state.captainMeta?.inStorageSubphase &&
              canControlCurrent && (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  {getWarehouseCapacity(activePlayer) > 0 && (
                    <span style={{ fontSize: 11, color: '#fde68a', fontWeight: 800 }}>
                      Warehouse ({storageWarehousePicks.length}/{getWarehouseCapacity(activePlayer)}):
                    </span>
                  )}
                  {GOODS_ORDER.filter((g) => activePlayer.goods[g] > 0).map((g) => {
                    const whCap = getWarehouseCapacity(activePlayer);
                    const inWh = storageWarehousePicks.includes(g);
                    const isWind = storageWindrosePick === g;
                    return (
                      <button
                        key={g}
                        type="button"
                        className={`btn btn-sm ${
                          inWh ? 'btn-accent' : isWind ? 'btn-success' : 'btn-ghost'
                        }`}
                        onClick={() => {
                          if (whCap > 0) {
                            if (inWh) {
                              setStorageWarehousePicks((prev) => prev.filter((x) => x !== g));
                            } else if (storageWarehousePicks.length < whCap) {
                              setStorageWarehousePicks((prev) => [...prev, g]);
                              if (storageWindrosePick === g) setStorageWindrosePick(null);
                            } else {
                              setStorageWindrosePick(g);
                            }
                          } else {
                            setStorageWindrosePick(g);
                          }
                        }}
                      >
                        <GoodBarrelIcon good={g} size={13} /> {GOOD_INFO[g].name} ×
                        {activePlayer.goods[g]}{' '}
                        {inWh ? '[WAREHOUSE]' : isWind ? '[KEEP 1]' : ''}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() =>
                      mutateShared((s) =>
                        resolveCaptainStorage(
                          s,
                          currentActorIndex,
                          storageWarehousePicks,
                          storageWindrosePick
                        )
                      )
                    }
                  >
                    <Check size={13} /> Confirm Storage
                  </button>
                </div>
              )}
          </div>
        </div>
      </div>

      {isPhone && (
        <nav className="pr-phone-tabs" role="tablist" aria-label="Table areas">
          {PR_PHONE_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={phoneTab === t.id}
              className={`pr-phone-tab${phoneTab === t.id ? ' is-active' : ''}${
                decisionTab === t.id ? ' has-decision' : ''
              }`}
              onClick={() => openPhoneTab(t.id)}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </nav>
      )}

      {/* === 3. MAIN MARITIME TABLETOP === */}
      <main className="pr-main" ref={mainRef}>
        {/* A. ROLE CARDS STRIP */}
        <PrRoleStrip
          state={state}
          canControlCurrent={canControlCurrent}
          currentActorIndex={currentActorIndex}
          isPhone={isPhone}
          setupAnim={setupAnim}
          onMutate={mutateShared}
          onSelectHelpTarget={setHelpTarget}
        />

        {/* B. TWO-COLUMN BOARD-FIRST TABLETOP */}
        <div className="pr-tabletop-grid">
          {/* LEFT PRIMARY COLUMN: OPPONENT ROSTER + YOUR ESTATE + BUILDING MARKET */}
          <div className="pr-primary-col">
            {/* Compact Opponent & Governor Summary Strip */}
            <section
              className={`pr-roster-strip ${setupAnim.waveClass('estate', 'slide')}`}
              style={setupAnim.itemStyle('estate', 0, 90)}
              aria-label="Governors Overview"
            >
              {state.players.map((p, idx) => {
                const isTurn = idx === currentActorIndex && state.phase !== 'game_over';
                const isGov = idx === state.governorIndex;
                const isViewed = idx === viewedPlayerIdx;
                const cityCount = getUsedCitySpaces(p);
                const barrels = getTotalGoods(p);
                const quarries = getActiveQuarriesCount(p);
                const cols = getTotalColonists(p);

                return (
                  <button
                    key={p.id}
                    type="button"
                    className={`pr-gov-card${isViewed ? ' is-yours' : ''}${
                      isTurn ? ' is-active-turn' : ''
                    }`}
                    onClick={() => {
                      if (idx === viewedPlayerIdx) {
                        setInspectedPlayerIdx(null);
                        if (isPhone) openPhoneTab('island');
                      } else {
                        setInspectedPlayerIdx(idx);
                      }
                    }}
                    title={
                      isViewed
                        ? 'Currently shown on your main Estate Board'
                        : `Click to inspect ${p.name}'s City & Island Estate`
                    }
                  >
                    <div className="pr-gov-card-top">
                      <span className="pr-gov-name-row">
                        <span className="pr-gov-dot" style={{ background: p.color }} />
                        {isGov && <Crown size={12} color="#fde047" />}
                        <span className="pr-gov-name-text">{p.name}</span>
                      </span>
                      <span className={`pr-gov-badge${isTurn ? ' is-turn' : ''}`}>
                        {isTurn ? 'TURN' : isViewed ? 'YOUR BOARD' : p.isAi ? 'AI' : 'RIVAL'}
                      </span>
                    </div>

                    <div className="pr-gov-metrics">
                      <span className="pr-gov-metric" style={{ color: '#fde68a' }}>
                        <img src={PR_ASSETS.vp1} alt="" className="pr-mini-token" />
                        {p.vpChips}
                      </span>
                      <span className="pr-gov-metric" style={{ color: '#facc15' }}>
                        <img src={PR_ASSETS.coin1} alt="" className="pr-mini-token" />
                        {p.doubloons}
                      </span>
                      <span className="pr-gov-metric" style={{ color: '#fdba74' }}>
                        <Users size={11} />
                        {cols}
                        {p.sanJuanColonists > 0 ? ` (+${p.sanJuanColonists})` : ''}
                      </span>
                      <span className="pr-gov-metric" style={{ color: '#7dd3fc' }}>
                        <Package size={11} />
                        {barrels}
                      </span>
                      {quarries > 0 && (
                        <span className="pr-gov-metric" style={{ color: '#cbd5e1' }}>
                          ⛏{quarries}
                        </span>
                      )}
                    </div>

                    <div className="pr-gov-foot">
                      <span>
                        City {cityCount}/12 • Isle {p.island.length}/12
                      </span>
                      {!isViewed && (
                        <span
                          style={{
                            color: '#fde68a',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 3,
                            fontWeight: 700,
                          }}
                        >
                          <Eye size={10} /> Inspect
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </section>

            {/* HERO YOUR SAN JUAN ESTATE BOARD */}
            <AnimatedBattleTarget
              effect={
                state.lastActionEvent &&
                state.lastActionEvent.playerIndex === viewedPlayerIdx
                  ? state.lastActionEvent.kind === 'ship'
                    ? 'power'
                    : state.lastActionEvent.kind === 'trade'
                    ? 'heal'
                    : 'special'
                  : 'idle'
              }
              effectKey={state.lastActionEvent?.id}
              floatingText={
                state.lastActionEvent &&
                state.lastActionEvent.playerIndex === viewedPlayerIdx
                  ? state.lastActionEvent.badge
                  : null
              }
              className={`pr-board-hero ${setupAnim.waveClass('estate', 'drop')}`}
            >
              <PrEstateBoard
                state={state}
                player={viewedPlayer}
                playerIdx={viewedPlayerIdx}
                editable={isMayorEditable}
                isModal={false}
                isPhone={isPhone}
                tapWord={tapWord}
                onMutate={mutateShared}
                onSelectHelpTarget={setHelpTarget}
              />
            </AnimatedBattleTarget>

            {/* 4-COLUMN ROYAL BUILDING MARKET */}
            <section
              className={`pr-panel pr-market-panel ${setupAnim.waveClass('estate', 'slide')}`}
              style={setupAnim.itemStyle('estate', 1, 90)}
              aria-label="San Juan Building Market"
            >
              <div className="pr-section-head">
                <span className="pr-section-title">
                  <Building2 size={13} /> San Juan Building Market (Columns 1–4)
                </span>
                <span className="pr-section-meta">
                  {state.phase === 'builder' && canControlCurrent
                    ? 'Glowing green buildings are affordable & legal to construct now!'
                    : 'Live Quarry discounts shown • Click any zoom icon to inspect'}
                </span>
              </div>

              <div className="pr-market-grid">
                {BUILDING_COLUMNS.map((colIds, colIdx) => (
                  <div key={colIdx} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div className="pr-market-col-head">
                      {isPhone ? (
                        `COL ${colIdx + 1} • QUARRY −${colIdx + 1}`
                      ) : (
                        <>COL {colIdx + 1} • MAX -{colIdx + 1} QUARRY</>
                      )}
                    </div>

                    {colIds.map((bid) => {
                      const def = BUILDINGS[bid];
                      const stock = state.buildingSupply[bid] ?? 0;
                      const maxStock =
                        state.players.length === 2 ? def.supplyTwoPlayer : def.supplyStandard;
                      const buyable =
                        state.phase === 'builder' &&
                        canControlCurrent &&
                        canBuildBuilding(state, currentActorIndex, bid);
                      const liveCost = getBuildingCost(state, viewedPlayerIdx, bid);
                      const isDiscounted = liveCost < def.cost;
                      const ownedByViewed = hasBuilding(viewedPlayer, bid);

                      return (
                        <div
                          key={bid}
                          className={`pr-market-card${
                            buyable ? ' is-buyable' : stock <= 0 ? ' is-soldout' : ''
                          }`}
                          title={`${def.name} (Cost ${def.cost}, ${def.vp} VP): ${def.effect}`}
                        >
                          <button
                            type="button"
                            className="pr-card-hit-btn"
                            disabled={!buyable && !isPhone}
                            onClick={() => {
                              if (isPhone) {
                                setHelpTarget({ kind: 'building', def });
                                return;
                              }
                              if (!buyable) return;
                              mutateShared((s) =>
                                buildCityBuilding(s, currentActorIndex, bid)
                              );
                            }}
                          >
                            <div className="pr-market-art">
                              <img src={def.imageUrl} alt={def.name} loading="lazy" decoding="async" />
                              <div className="pr-market-art-scrim">
                                <div
                                  style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    gap: 4,
                                    paddingRight: 23,
                                  }}
                                >
                                  <span
                                    className={`pr-price-pill${
                                      isDiscounted ? ' is-discounted' : ''
                                    }`}
                                  >
                                    <img src={PR_ASSETS.coin1} alt="" className="pr-mini-token" />
                                    {isDiscounted ? (
                                      <>
                                        <s className="pr-strike">{def.cost}</s>
                                        {liveCost}
                                      </>
                                    ) : (
                                      def.cost
                                    )}
                                  </span>
                                  <span className="pr-vp-pill">{def.vp} VP</span>
                                </div>

                                <div
                                  style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    gap: 4,
                                  }}
                                >
                                  <strong
                                    style={{
                                      fontSize: 11,
                                      color: ownedByViewed ? '#86efac' : '#fff',
                                      textShadow: '0 1px 4px #000',
                                      overflow: 'hidden',
                                      textOverflow: 'ellipsis',
                                      whiteSpace: 'nowrap',
                                    }}
                                  >
                                    {def.name}
                                    {ownedByViewed ? ' ✓' : ''}
                                  </strong>
                                  <span
                                    className="pr-stock-pips"
                                    title={`${stock} of ${maxStock} remaining`}
                                  >
                                    {Array.from({ length: maxStock }).map((_, pi) => (
                                      <span
                                        key={pi}
                                        className={`pr-stock-pip${
                                          pi < stock ? ' is-present' : ''
                                        }`}
                                      />
                                    ))}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="pr-market-body">
                              <div style={{ fontSize: 9.8, color: '#cbd5e1', lineHeight: 1.28 }}>
                                {def.effect}
                              </div>
                            </div>
                          </button>

                          <button
                            type="button"
                            className="pr-inspect-dot"
                            style={{ top: 4, bottom: 'auto', right: 4, width: 19, height: 19 }}
                            onClick={(e) => {
                              e.stopPropagation();
                              setHelpTarget({ kind: 'building', def });
                            }}
                            aria-label={`Inspect ${def.name}`}
                            title={`Inspect ${def.name}`}
                          >
                            <ZoomIn size={10} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* RIGHT HARBOR COLUMN: CARGO SHIPS, TRADING HOUSE, COLONIST SHIP, PLANTATIONS, SUPPLY */}
          <aside className="pr-harbor-col" aria-label="San Juan Harbor & Markets">
            {/* 1. CARGO SHIPS HARBOR */}
            <div
              className={`pr-panel pr-port-ships ${setupAnim.waveClass('harbor', 'drop')}`}
              style={{ padding: '10px 12px', ...setupAnim.itemStyle('harbor', 0, 95) }}
            >
              <div className="pr-section-head">
                <span className="pr-section-title" style={{ color: '#7dd3fc' }}>
                  <Anchor size={12} /> Cargo Ships (Captain Harbor)
                </span>
                <span className="pr-section-meta">1 VP / barrel</span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {state.cargoShips.map((ship) => {
                  const shipOpts = legalShipments.filter((o) => o.target === ship.id);
                  const goodInfo = ship.good ? GOOD_INFO[ship.good] : null;
                  return (
                    <div
                      key={ship.id}
                      className={`pr-ship-card${shipOpts.length > 0 ? ' is-shippable' : ''}`}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <img
                          src={ship.imageUrl}
                          alt={`${ship.capacity}-Cargo Ship`}
                          className="pr-ship-thumb"
                        />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              fontSize: 12,
                              fontWeight: 800,
                              gap: 6,
                            }}
                          >
                            <span style={{ color: '#e0f2fe' }}>
                              Ship ({ship.capacity} Hold)
                            </span>
                            <span style={{ color: goodInfo ? goodInfo.text : '#94a3b8' }}>
                              {goodInfo
                                ? `${goodInfo.name} ${ship.count}/${ship.capacity}`
                                : 'Empty'}
                            </span>
                          </div>
                          <div
                            style={{
                              display: 'flex',
                              gap: 4,
                              marginTop: 6,
                              flexWrap: 'wrap',
                            }}
                          >
                            {Array.from({ length: ship.capacity }).map((_, si) => {
                              const filled = si < ship.count && ship.good;
                              return (
                                <span
                                  key={si}
                                  className={`pr-barrel-slot${filled ? ' is-filled' : ''}`}
                                  style={
                                    filled && goodInfo
                                      ? { borderColor: goodInfo.border }
                                      : undefined
                                  }
                                >
                                  {filled && ship.good && (
                                    <GoodBarrelIcon good={ship.good} size={15} />
                                  )}
                                </span>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      {shipOpts.length > 0 && (
                        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                          {shipOpts.map((opt) => (
                            <button
                              key={`${opt.good}_${opt.target}`}
                              type="button"
                              className="btn btn-primary btn-sm"
                              style={{ padding: '4px 9px', fontSize: 11 }}
                              onClick={(e) => {
                                e.stopPropagation();
                                mutateShared((s) =>
                                  shipGoodsInCaptain(
                                    s,
                                    currentActorIndex,
                                    opt.good,
                                    opt.target
                                  )
                                );
                              }}
                            >
                              <GoodBarrelIcon good={opt.good} size={12} /> Load {opt.quantity}{' '}
                              {GOOD_INFO[opt.good].name} (+{opt.vpEarned} VP)
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Private Wharf Option during Captain */}
                {legalShipments.some((o) => o.target === 'wharf') && (
                  <div
                    className="pr-ship-card is-shippable"
                    style={{ borderColor: '#d946ef' }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <img
                        src={BUILDINGS.wharf.imageUrl}
                        alt="Private Wharf"
                        className="pr-trading-art"
                        style={{ borderColor: '#e879f9' }}
                      />
                      <div>
                        <div style={{ fontSize: 11.5, fontWeight: 900, color: '#f0abfc' }}>
                          ⚓ YOUR PRIVATE WHARF
                        </div>
                        <div style={{ fontSize: 10.5, color: '#e2e8f0' }}>
                          Unlimited hold — ship all barrels of 1 good type!
                        </div>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                      {legalShipments
                        .filter((o) => o.target === 'wharf')
                        .map((opt) => (
                          <button
                            key={`wharf_${opt.good}`}
                            type="button"
                            className="btn btn-accent btn-sm"
                            style={{ padding: '4px 9px', fontSize: 11 }}
                            onClick={() =>
                              mutateShared((s) =>
                                shipGoodsInCaptain(s, currentActorIndex, opt.good, 'wharf')
                              )
                            }
                          >
                            <GoodBarrelIcon good={opt.good} size={12} /> Wharf {opt.quantity}{' '}
                            {GOOD_INFO[opt.good].name} (+{opt.vpEarned} VP)
                          </button>
                        ))}
                      {canPassOptionalWharf(state, currentActorIndex) && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ padding: '4px 9px', fontSize: 11, borderColor: 'rgba(240, 171, 252, 0.5)' }}
                          onClick={() =>
                            mutateShared((s) =>
                              shipGoodsInCaptain(s, currentActorIndex, null, 'pass_wharf')
                            )
                          }
                        >
                          Skip Optional Wharf
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* 2. TRADING HOUSE (WITH OFFICIAL ART + DIRECT CLICK-TO-SELL) */}
            <div
              className={`pr-panel pr-port-trade ${setupAnim.waveClass('harbor', 'drop')}`}
              style={{ padding: '10px 12px', ...setupAnim.itemStyle('harbor', 1, 95) }}
            >
              <div className="pr-trading-house-head">
                <img
                  src={PR_ASSETS.tradingHouseCard}
                  alt="Trading House"
                  className="pr-trading-art"
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="pr-section-title" style={{ color: '#facc15' }}>
                    <Store size={12} /> Trading House ({state.tradingHouse.length}/4)
                  </div>
                  <div style={{ fontSize: 10.5, color: '#94a3b8', marginTop: 2 }}>
                    Corn 0 • Indigo 1 • Sugar 2 • Tobacco 3 • Coffee 4
                  </div>
                </div>
              </div>

              <div className="pr-trade-slots">
                {[0, 1, 2, 3].map((slotIdx) => {
                  const g = state.tradingHouse[slotIdx];
                  const info = g ? GOOD_INFO[g] : null;
                  const isSellOpen =
                    !info &&
                    state.phase === 'trader' &&
                    canControlCurrent &&
                    sellableGoods.length > 0;
                  return (
                    <div
                      key={slotIdx}
                      className={`pr-trade-slot${isSellOpen ? ' is-sell-open' : ''}`}
                      style={
                        info
                          ? {
                              borderColor: info.border,
                              background: info.bg,
                              color: info.text,
                            }
                          : undefined
                      }
                    >
                      {info && g ? (
                        <>
                          <GoodBarrelIcon good={g} size={18} />
                          <span>{info.name}</span>
                        </>
                      ) : (
                        <span>{isSellOpen ? 'Open' : `Slot ${slotIdx + 1}`}</span>
                      )}
                    </div>
                  );
                })}
              </div>

              {state.phase === 'trader' && canControlCurrent && sellableGoods.length > 0 && (
                <div className="pr-trade-sell-row">
                  {sellableGoods.map((g) => {
                    const price = getTradePrice(state, currentActorIndex, g);
                    return (
                      <button
                        key={g}
                        type="button"
                        className="btn btn-primary btn-sm"
                        style={{ fontSize: 11, padding: '4px 8px' }}
                        onClick={() =>
                          mutateShared((s) => sellGoodInTrader(s, currentActorIndex, g))
                        }
                      >
                        <GoodBarrelIcon good={g} size={12} /> Sell {GOOD_INFO[g].name} (+
                        {price}💰)
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 3. COLONIST SHIP BERTH */}
            <div
              className={`pr-panel pr-port-berth ${setupAnim.waveClass('harbor', 'slide')}`}
              style={{ padding: '10px 12px', ...setupAnim.itemStyle('harbor', 2, 95) }}
            >
              <div className="pr-colonist-berth">
                <img src={PR_ASSETS.colonistShipCard} alt="Colonist Ship" />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: 11.5,
                      fontWeight: 900,
                      color: '#fdba74',
                      letterSpacing: '0.05em',
                    }}
                  >
                    COLONIST SHIP BERTH
                  </div>
                  <div style={{ fontSize: 12, color: '#f8fafc', marginTop: 2, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <img
                      src={PR_CUTOUT_ASSETS.colonist}
                      alt="Colonist"
                      className="pr-mini-token"
                    />
                    <strong>{state.colonistShip}</strong> aboard ship •{' '}
                    <strong>{state.colonistSupply}</strong> in supply
                  </div>
                  <div style={{ fontSize: 10, color: '#94a3b8' }}>
                    Dealt clockwise when Mayor is drafted
                  </div>
                </div>
                <button
                  type="button"
                  className="pr-inspect-dot"
                  style={{ position: 'static' }}
                  onClick={() => setHelpTarget({ kind: 'role', def: ROLES.mayor })}
                  aria-label="Inspect Mayor & Colonist Ship rules"
                  title="Inspect Mayor & Colonist Ship rules"
                >
                  <ZoomIn size={11} />
                </button>
              </div>
            </div>

            {/* 4. FACE-UP PLANTATION & QUARRY MARKET */}
            <div
              className={`pr-panel pr-port-land ${setupAnim.waveClass('harbor', 'deal')}`}
              style={{ padding: '10px 12px', ...setupAnim.itemStyle('harbor', 3, 95) }}
            >
              <div className="pr-section-head">
                <span className="pr-section-title" style={{ color: '#86efac' }}>
                  Plantation &amp; Quarry Market
                </span>
                <span className="pr-section-meta">
                  {state.plantationDeck.length} in deck
                </span>
              </div>

              <div className="pr-settler-grid">
                {state.faceUpPlantations.map((crop, idx) => {
                  const canPick =
                    state.phase === 'settler' &&
                    canControlCurrent &&
                    activePlayer.island.length < 12;
                  return (
                    <div
                      key={`${crop}_${idx}`}
                      className={`pr-island-tile${canPick ? ' is-clickable' : ''}`}
                      style={{ minHeight: 64 }}
                      title={
                        canPick
                          ? `Claim ${GOOD_INFO[crop].name} Plantation`
                          : `${GOOD_INFO[crop].name} Plantation`
                      }
                    >
                      <button
                        type="button"
                        className="pr-card-hit-btn"
                        disabled={!canPick && !isPhone}
                        onClick={() => {
                          if (isPhone) {
                            setSettlerPickIdx(idx);
                            setHelpTarget({ kind: 'good', good: crop });
                            return;
                          }
                          if (!canPick) return;
                          mutateShared((s) =>
                            takeSettlerTile(s, currentActorIndex, {
                              kind: 'plantation',
                              displayIndex: idx,
                            })
                          );
                        }}
                      >
                        <img
                          src={PR_ASSETS.tiles[crop]}
                          alt={GOOD_INFO[crop].name}
                          style={{ width: '100%', height: 64, objectFit: 'cover', display: 'block' }}
                        />
                        <div className="pr-market-tile-scrim" />
                        <span
                          style={{
                            position: 'absolute',
                            bottom: 4,
                            left: 6,
                            fontSize: 10.5,
                            fontWeight: 800,
                            color: '#fff',
                            textShadow: '0 1px 4px #000',
                          }}
                        >
                          {GOOD_INFO[crop].name}
                        </span>
                      </button>
                      <button
                        type="button"
                        className="pr-inspect-dot"
                        style={{ width: 18, height: 18 }}
                        onClick={(e) => {
                          e.stopPropagation();
                          setHelpTarget({ kind: 'good', good: crop });
                        }}
                        aria-label={`Inspect ${GOOD_INFO[crop].name}`}
                      >
                        <ZoomIn size={9} />
                      </button>
                    </div>
                  );
                })}

                {/* Quarry Pile Tile right in the Settler Market */}
                <div
                  className={`pr-quarry-card${canTakeQuarry ? ' is-clickable' : ''}`}
                  title={
                    canTakeQuarry
                      ? 'Click to claim a Stone Quarry!'
                      : `Stone Quarry Pile (${state.quarriesRemaining} left)`
                  }
                >
                  <button
                    type="button"
                    className="pr-card-hit-btn"
                    disabled={!canTakeQuarry && !isPhone}
                    onClick={() => {
                      if (isPhone) {
                        setHelpTarget({ kind: 'quarry' });
                        return;
                      }
                      if (!canTakeQuarry) return;
                      mutateShared((s) =>
                        takeSettlerTile(s, currentActorIndex, { kind: 'quarry' })
                      );
                    }}
                  >
                    <img
                      src={PR_ASSETS.tiles.quarry}
                      alt="Stone Quarry"
                      style={{
                        width: '100%',
                        height: 64,
                        objectFit: 'cover',
                        display: 'block',
                        opacity: state.quarriesRemaining > 0 ? 1 : 0.35,
                      }}
                    />
                    <div className="pr-market-tile-scrim" />
                    <span
                      style={{
                        position: 'absolute',
                        bottom: 4,
                        left: 6,
                        fontSize: 10.5,
                        fontWeight: 800,
                        color: '#fef08a',
                        textShadow: '0 1px 4px #000',
                      }}
                    >
                      Quarry ×{state.quarriesRemaining}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="pr-inspect-dot"
                    style={{ width: 18, height: 18 }}
                    onClick={(e) => {
                      e.stopPropagation();
                      setHelpTarget({ kind: 'quarry' });
                    }}
                    aria-label="Inspect Stone Quarry"
                  >
                    <ZoomIn size={9} />
                  </button>
                </div>
              </div>
            </div>

            {/* 5. GOODS SUPPLY BARRELS (CLICKABLE TO INSPECT) */}
            <div className="pr-panel" style={{ padding: '9px 12px' }}>
              <div className="pr-section-head" style={{ marginBottom: 6 }}>
                <span className="pr-section-title" style={{ fontSize: 10.5 }}>
                  <Package size={12} /> Trade Goods Supply
                </span>
                <span className="pr-section-meta">{tapWord} any good to inspect</span>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {GOODS_ORDER.map((g) => (
                  <button
                    key={g}
                    type="button"
                    className="pr-good-pill"
                    onClick={() => setHelpTarget({ kind: 'good', good: g })}
                    style={{
                      background: GOOD_INFO[g].bg,
                      border: `1px solid ${GOOD_INFO[g].border}`,
                      color: GOOD_INFO[g].text,
                    }}
                  >
                    <GoodBarrelIcon good={g} size={13} />
                    {GOOD_INFO[g].name}: {state.goodsSupply[g]}
                  </button>
                ))}
              </div>
            </div>
          </aside>
        </div>
      </main>

      {/* === COLLAPSIBLE ACTION CHRONICLE DRAWER === */}
      {showChronicle && (
        <PrChronicleDrawer log={state.log} onClose={() => setShowChronicle(false)} />
      )}

      {/* === RIVAL ESTATE INSPECTOR MODAL === */}
      {inspectedPlayer && inspectedPlayerIdx !== null && (
        <div
          className="pr-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`${inspectedPlayer.name}'s Estate`}
          onClick={() => setInspectedPlayerIdx(null)}
        >
          <div
            className="pr-board-hero pr-rival-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <PrEstateBoard
              state={state}
              player={inspectedPlayer}
              playerIdx={inspectedPlayerIdx}
              editable={false}
              isModal
              isPhone={isPhone}
              tapWord={tapWord}
              onMutate={mutateShared}
              onSelectHelpTarget={setHelpTarget}
              onCloseModal={() => setInspectedPlayerIdx(null)}
            />
          </div>
        </div>
      )}

      {/* === SEAT CLAIM MODAL FOR LAN === */}
      {needsSeatClaim && (
        <PrSeatClaimModal
          players={state.players}
          seatOwners={seatOwners}
          clientId={clientId}
          onClaimSeat={(playerId, force) => void lan.claimSeat(playerId, force)}
        />
      )}

      {/* === FINAL SCOREBOARD MODAL === */}
      {state.phase === 'game_over' && state.finalScores && (
        <PrGameOverModal
          state={state}
          onRematch={handleRematch}
          onLeaveOrReset={handleLeaveOrReset}
          onBackHome={onBackHome}
        />
      )}

      {(() => {
        prHotkeyRef.current = (e: KeyboardEvent) => {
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
          if (k === 'l') {
            e.preventDefault();
            setShowChronicle((v) => !v);
            return;
          }
          if (k === 'g') {
            e.preventDefault();
            setHelpTarget((cur) => (cur ? null : { kind: 'guide', initialTab: 'rules' }));
            return;
          }
          if (helpTarget || showChronicle) return;
          if (/^[1-7]$/.test(k) && state.phase === 'select_role' && canControlCurrent) {
            const role = state.availableRoles[Number(k) - 1];
            if (role) {
              e.preventDefault();
              mutateShared((s) => selectRole(s, currentActorIndex, role));
            }
          }
        };
        return null;
      })()}

      {clashEvent && cutscenesEnabled && state.phase !== 'game_over' && (
        <CombatCutsceneModal
          kicker={`PUERTO RICO · ${clashEvent.badge}`}
          title={clashEvent.title}
          subtitle={clashEvent.subtitle}
          accentColor="#f59e0b"
          peekBoard={clashPeek}
          onTogglePeek={() => setClashPeek((v) => !v)}
          onDisableCutscenes={() => setCutscenesEnabled(false)}
          onClose={() => {
            setClashEvent(null);
            setClashPeek(false);
          }}
          leftSide={{
            roleLabel: 'COLONIAL GOVERNOR',
            name: clashEvent.playerName,
            accentColor: '#38bdf8',
            imageUrl: PR_CUTOUT_ASSETS.colonist,
            imageFit: 'contain',
            badgeText: `${clashEvent.vp} VP · ${clashEvent.doubloons} Db`,
          }}
          rightSide={{
            roleLabel: 'SAN JUAN HARBOR',
            name: clashEvent.targetName,
            accentColor: '#f59e0b',
            imageUrl: clashEvent.imgUrl,
            imageFit: 'contain',
          }}
          centerBadge={{
            primary: `ROUND ${state.round}`,
            secondary: clashEvent.centerSecondary,
            tone: 'gold',
          }}
        />
      )}

      {showHotkeys && (
        <HotkeysGuideModal
          title="Puerto Rico — Keyboard Hotkeys"
          subtitle="Pick roles, inspect the Chronicle & Building Guide, and toggle Harbor Cutscenes."
          accentColor="#f59e0b"
          shortcuts={PR_HOTKEYS}
          onClose={() => setShowHotkeys(false)}
        />
      )}

      {/* === CLICK-ANYWHERE BUILDING, ROLE, GOOD & GUIDE INSPECTOR === */}
      <PuertoRicoHelpCard
        target={helpTarget}
        state={state}
        playerIndex={viewedPlayerIdx}
        action={phoneCardAction}
        onSelectTarget={setHelpTarget}
        onClose={() => {
          setHelpTarget(null);
          setSettlerPickIdx(null);
        }}
      />
    </div>
  );
};
