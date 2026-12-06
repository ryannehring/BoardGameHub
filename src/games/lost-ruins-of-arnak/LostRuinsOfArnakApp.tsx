import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Bot,
  Check,
  Compass,
  Crown,
  HelpCircle,
  Link2,
  LogOut,
  Play,
  RotateCcw,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  ActiveRoomSummary,
  fetchActiveRooms,
  sanitizeRoomCode,
  setUrlParams,
} from '../../hub/lanSync';
import { SeedInputRow } from '../../hub/SeedControls';
import { GameMenu } from '../../hub/GameMenu';
import { resolveGameSeed } from '../../hub/random';
import type { GameAppProps } from '../../hub/types';
import { useLanRoom } from '../../hub/useLanRoom';
import './arnak.css';
import {
  BOARD_URL,
  FIRST_PLAYER_URL,
  PLAYER_COLOR_HEX,
  RULEBOOK_URL,
  cardImageUrl,
} from './assets';
import { ArnakBoard, type BoardHandlers, type BoardTargets } from './components/ArnakBoard';
import {
  PendingDecisionPanel,
  RivalPanel,
  RulesModal,
  ScoreModal,
  SupplyAssistantsBox,
} from './components/ArnakModals';
import {
  PaymentModal,
  PlayerBoard,
  ResourceRow,
  TravelChip,
  type PayRequest,
} from './components/ArnakPieces';
import { DISCOVER_COST, SITE_SLOTS, TEMPLE_STACKS } from './data/board';
import { cardDef } from './data/cards';
import { chooseAiAction } from './engine/ai';
import {
  applyArnakAction,
  availableArchaeologists,
  canAfford,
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
  placedArchaeologists,
  playerOnSite,
  researchOptions,
  runRivalTurn,
  scorePlayer,
  siteName,
  siteOccupied,
  templeTileCost,
} from './engine/arnakEngine';
import type {
  AnswerValue,
  ArnakAction,
  ArnakState,
  PaymentSpec,
  PlayerColor,
  ResearchSpaceId,
  ResearchToken,
  TravelIcon,
} from './types';

export const ARNAK_GAME_ID = 'lost-ruins-of-arnak';
const ALL_COLORS: PlayerColor[] = ['red', 'blue', 'yellow', 'green'];
const ROMAN = ['I', 'II', 'III', 'IV', 'V'];

type PayCallback = (pay: PaymentSpec) => void;

export const LostRuinsOfArnakApp: React.FC<GameAppProps> = ({
  initialRoomCode,
  onBackHome,
}) => {
  // === TOP-LEVEL HOOKS ===
  const [gameState, setGameState] = useState<ArnakState | null>(null);
  const [setupMode, setSetupMode] = useState<'solo' | 'ai' | 'local' | 'lan'>(
    initialRoomCode ? 'lan' : 'ai'
  );

  // Seed input (optional — blank generates a fresh cryptographic seed)
  const [seedInput, setSeedInput] = useState('');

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
  const [copiedLink, setCopiedLink] = useState(false);

  // In-game UI state
  const [viewedPlayerIdx, setViewedPlayerIdx] = useState<number>(0);
  const [selectedCardUid, setSelectedCardUid] = useState<string | null>(null);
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
  const [toast, setToast] = useState<string | null>(null);
  const [showRules, setShowRules] = useState(false);

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 3200);
  }, []);

  const lan = useLanRoom<ArnakState>({
    gameType: ARNAK_GAME_ID,
    initialRoomCode,
    maxPlayers: 4,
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

  // Escape closes modals / menus
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPayModal(null);
        setSelectedCardUid(null);
        setShowRules(false);
        setRelocateFrom(null);
        setMoveGuardFrom(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Reset multi-step sub-selections when pending changes
  useEffect(() => {
    setRelocateFrom(null);
    setMoveGuardFrom(null);
    setSelectedCardUid(null);
  }, [gameState?.pending?.type, gameState?.turn.player, gameState?.round]);

  // Sync viewed player in local hot-seat / AI modes
  useEffect(() => {
    if (!gameState || lan.roomId) return;
    const active = gameState.players[gameState.turn.player];
    if (active && !active.isAi) {
      setViewedPlayerIdx(gameState.turn.player);
    }
  }, [gameState?.turn.player, gameState?.round, lan.roomId]);

  // Auto-step AI or Solo Rival
  useEffect(() => {
    if (!gameState || gameState.gameOver || lan.roomId) return;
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
  }, [gameState, lan.roomId]);

  // Dispatch player move (works seamlessly for both local & LAN)
  const dispatchAction = useCallback(
    (action: ArnakAction) => {
      if (!gameState) return;
      const actingIdx = gameState.turn.player;
      // Pre-validate locally for immediate toast feedback
      const check = applyArnakAction(gameState, actingIdx, action);
      if (check.error) {
        showToast(check.error);
        return;
      }
      setSelectedCardUid(null);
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
    const fresh = createArnakGame({
      players: [{ name: soloName.trim() || 'Explorer', color: soloColor, isAi: false }],
      soloDifficulty: soloDiff,
      seed: resolveGameSeed(seedInput),
    });
    setGameState(fresh);
    setViewedPlayerIdx(0);
    setUrlParams(ARNAK_GAME_ID, null);
  };

  const handleStartVsAi = () => {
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
      seed: resolveGameSeed(seedInput),
    });
    setGameState(fresh);
    setViewedPlayerIdx(0);
    setUrlParams(ARNAK_GAME_ID, null);
  };

  const handleStartLocal = () => {
    const fresh = createArnakGame({
      players: localPlayers.slice(0, localCount).map((p, i) => ({
        name: p.name.trim() || `Explorer ${i + 1}`,
        color: p.color,
        isAi: false,
      })),
      seed: resolveGameSeed(seedInput),
    });
    setGameState(fresh);
    setViewedPlayerIdx(0);
    setUrlParams(ARNAK_GAME_ID, null);
  };

  const handleStartLanGame = async () => {
    if (!lan.lobby || lan.lobby.members.length < 2) {
      lan.setError('Need at least 2 explorers in the lobby to start.');
      return;
    }
    const used = new Set<PlayerColor>();
    const players = lan.lobby.members.map((m, i) => {
      const wanted = m.meta?.color as PlayerColor | undefined;
      const color =
        wanted && ALL_COLORS.includes(wanted) && !used.has(wanted)
          ? wanted
          : ALL_COLORS.find((c) => !used.has(c)) ?? 'red';
      used.add(color);
      return {
        name: m.name.trim() || `Explorer ${i + 1}`,
        color,
        isAi: false,
      };
    });
    const lobbySeed = lan.lobby.settings?.seed;
    const fresh = createArnakGame({
      players,
      seed: typeof lobbySeed === 'string' || typeof lobbySeed === 'number' ? resolveGameSeed(lobbySeed) : resolveGameSeed(seedInput),
    });
    const owners: Record<string, string> = {};
    fresh.players.forEach((p, idx) => {
      owners[p.id] = lan.lobby!.members[idx].clientId;
    });
    await lan.startGame(fresh, owners);
  };

  const handleExitToSetup = async () => {
    if (lan.roomId) await lan.leaveRoom();
    setGameState(null);
    setPayModal(null);
    setSelectedCardUid(null);
  };

  const handleCopyLink = () => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(window.location.href).catch(() => {});
    }
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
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
    lan.roomId && lan.phase === 'playing' && !lan.controlledPlayerId
  );

  const canAct = Boolean(
    gameState &&
      !gameState.gameOver &&
      !gameState.rivalTurn &&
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
      .filter((o) => canAfford(activePlayer, o.cost))
      .map((o) => ({ token: o.token, dest: o.dest }));
    const temple =
      activePlayer.glass === 'temple'
        ? TEMPLE_STACKS.map((_, i) => i).filter(
            (i) =>
              gameState.board.templeStacks[i] > 0 &&
              canAfford(activePlayer, templeTileCost(i))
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

  const boardHandlers: BoardHandlers = {
    onHover: (img, caption) => setHovered(img ? { img, caption } : null),
    onSpace: (site, space) => {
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
      const cost = SITE_SLOTS[site].spaces[space];
      const discount = pend?.type === 'arch' ? pend.travelDiscount : [];
      openTravelModal(
        {
          title: `Dig at ${siteName(gameState.board.sites[site])}`,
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
    },
    onDiscover: (site) => {
      if (!gameState || !activePlayer) return;
      const pend = gameState.pending;
      const slot = SITE_SLOTS[site];
      const level = slot.level as 1 | 2;
      const compassDiscount = pend?.type === 'arch' ? pend.compassDiscount : 0;
      const travelDiscount = pend?.type === 'arch' ? pend.travelDiscount : [];
      const compasses = Math.max(0, DISCOVER_COST[level] - compassDiscount);
      openTravelModal(
        {
          title: `Discover Level-${level} Site`,
          subtitle: 'Claim its idol(s), reveal a new site tile, and awaken a guardian.',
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
    },
    onGuardian: (site) => {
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
          cost: g.travel,
          discount: [],
          coinsReserved: g.cost.coin ?? 0,
          needsUseUp: g.useUp,
          extraNote: Object.keys(g.cost).length ? `+ ${describeBag(g.cost)}` : undefined,
        },
        (pay) => dispatchAction({ t: 'overcome', site, pay })
      );
    },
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
  };

  // === LAN LOBBY SCREEN ===
  if (lan.roomId && lan.phase === 'lobby' && lan.lobby) {
    const me = lan.lobby.members.find((m) => m.clientId === lan.clientId) ?? null;
    const isHost = lan.lobby.hostClientId === lan.clientId;
    const myColor = (me?.meta?.color as PlayerColor | undefined) ?? 'red';
    const takenColors = new Set(
      lan.lobby.members
        .filter((m) => m.clientId !== lan.clientId)
        .map((m) => m.meta?.color as PlayerColor | undefined)
        .filter(Boolean)
    );

    return (
      <div className="arnak-shell">
        <div className="arnak-setup">
          <div className="arnak-hero" style={{ backgroundImage: `url(${BOARD_URL})`, minHeight: 160 }}>
            <div>
              <h1 className="arnak-title" style={{ margin: '0 0 4px', fontSize: 30, color: '#ffe8b0' }}>
                Lost Ruins of Arnak — Expedition Lobby
              </h1>
              <p style={{ margin: 0, fontSize: 13.5, opacity: 0.9 }}>
                Gather 2–4 explorers on your LAN. Each explorer controls their own camp and hand.
              </p>
            </div>
          </div>

          <div
            className="arnak-panel"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
              padding: '12px 16px',
              marginTop: 14,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span style={{ fontWeight: 900, color: '#1b5e3a', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Wifi size={16} /> ROOM: {lan.roomId}
              </span>
              <span style={{ fontSize: 13, fontWeight: 700 }}>
                {lan.lobby.members.length}/4 Explorers ({lan.clientsCount} online)
              </span>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="arnak-btn" onClick={handleCopyLink}>
                {copiedLink ? <Check size={14} /> : <Link2 size={14} />}
                {copiedLink ? 'Copied!' : 'Copy Invite Link'}
              </button>
              <button type="button" className="arnak-btn primary" onClick={handleExitToSetup}>
                <LogOut size={14} /> Leave Lobby
              </button>
            </div>
          </div>

          {lan.error && (
            <div className="room-action-error" style={{ marginTop: 10 }}>
              {lan.error}
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginTop: 14 }}>
            <div className="arnak-panel" style={{ padding: 16 }}>
              <div className="arnak-section-title">Expedition Roster</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {lan.lobby.members.map((m, idx) => {
                  const isMe = m.clientId === lan.clientId;
                  const c = (m.meta?.color as PlayerColor | undefined) ?? ALL_COLORS[idx] ?? 'red';
                  return (
                    <div
                      key={m.clientId}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        padding: '8px 10px',
                        borderRadius: 8,
                        background: 'rgba(255,255,255,0.45)',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1 }}>
                        <span className="arnak-dot" style={{ background: PLAYER_COLOR_HEX[c] }} />
                        {isMe ? (
                          <input
                            className="arnak-input"
                            style={{ maxWidth: 180, padding: '4px 8px' }}
                            value={m.name}
                            onChange={(e) => lan.updateMember({ name: e.target.value })}
                          />
                        ) : (
                          <strong>{m.name}</strong>
                        )}
                        {m.clientId === lan.lobby!.hostClientId && <Crown size={15} color="#b45309" />}
                      </div>
                      <span style={{ fontSize: 12, fontWeight: 800, color: m.ready ? '#166534' : '#7c2d12' }}>
                        {m.ready ? 'Ready' : 'Preparing'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="arnak-panel" style={{ padding: 16, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 12 }}>
              <div>
                <div className="arnak-section-title">Your Camp Color</div>
                <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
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

              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                {me && (
                  <button
                    type="button"
                    className={`arnak-btn ${me.ready ? '' : 'teal'}`}
                    onClick={() => lan.updateMember({ ready: !me.ready })}
                  >
                    <Check size={14} /> {me.ready ? 'Unready' : 'Ready Up'}
                  </button>
                )}
                {isHost && (
                  <button
                    type="button"
                    className="arnak-btn primary"
                    disabled={lan.lobby.members.length < 2}
                    onClick={handleStartLanGame}
                  >
                    <Play size={14} /> Launch Expedition ({lan.lobby.members.length}P)
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // === SETUP SCREEN ===
  if (!gameState) {
    return (
      <div className="arnak-shell">
        <div className="arnak-setup">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <button type="button" className="arnak-btn ghost" onClick={onBackHome}>
              <ArrowLeft size={15} /> Back to Board Game Hub
            </button>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="arnak-btn ghost" onClick={() => setShowRules(true)}>
                <HelpCircle size={15} /> Quick Guide
              </button>
              <a
                href={RULEBOOK_URL}
                target="_blank"
                rel="noreferrer"
                className="arnak-btn ghost"
                style={{ textDecoration: 'none' }}
              >
                <BookOpen size={15} /> Rulebook PDF
              </a>
            </div>
          </div>

          <div className="arnak-hero" style={{ backgroundImage: `url(${BOARD_URL})` }}>
            <div>
              <div style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '0.12em', color: '#e8c170', textTransform: 'uppercase' }}>
                Deck-Building • Worker Placement • Exploration
              </div>
              <h1 className="arnak-title" style={{ margin: '4px 0 6px', fontSize: 36, color: '#fff3d1' }}>
                Lost Ruins of Arnak
              </h1>
              <p style={{ margin: 0, maxWidth: 680, fontSize: 14, color: '#e8dcc4', lineHeight: 1.45 }}>
                Lead an expedition onto an uncharted island, equip items &amp; ancient artifacts, awaken and overcome
                legendary Guardians, and race your rivals up the Bird Temple Research Track!
              </p>
            </div>
          </div>

          <div className="arnak-mode-tabs">
            <button
              type="button"
              className={`arnak-mode-tab ${setupMode === 'ai' ? 'active' : ''}`}
              onClick={() => setSetupMode('ai')}
            >
              <strong><Bot size={15} style={{ verticalAlign: '-2px' }} /> Play vs AI Expeditions</strong>
              <span>1 Human vs 1–3 AI Rivals</span>
            </button>
            <button
              type="button"
              className={`arnak-mode-tab ${setupMode === 'solo' ? 'active' : ''}`}
              onClick={() => setSetupMode('solo')}
            >
              <strong><Compass size={15} style={{ verticalAlign: '-2px' }} /> Official Solo Variant</strong>
              <span>1P vs Rival Action Tile Stack</span>
            </button>
            <button
              type="button"
              className={`arnak-mode-tab ${setupMode === 'local' ? 'active' : ''}`}
              onClick={() => setSetupMode('local')}
            >
              <strong><Users size={15} style={{ verticalAlign: '-2px' }} /> Local Pass-and-Play</strong>
              <span>2–4 Explorers on One Screen</span>
            </button>
            <button
              type="button"
              className={`arnak-mode-tab ${setupMode === 'lan' ? 'active' : ''}`}
              onClick={() => setSetupMode('lan')}
            >
              <strong><Wifi size={15} style={{ verticalAlign: '-2px' }} /> LAN Multiplayer</strong>
              <span>2–4 Explorers Across Devices</span>
            </button>
          </div>

          {setupMode === 'ai' && (
            <div className="arnak-panel" style={{ padding: 20 }}>
              <div className="arnak-section-title">Expedition vs AI Rivals</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 16, marginTop: 10 }}>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 800, display: 'block', marginBottom: 4 }}>YOUR NAME</label>
                  <input className="arnak-input" value={aiHumanName} onChange={(e) => setAiHumanName(e.target.value)} />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 800, display: 'block', marginBottom: 6 }}>YOUR CAMP COLOR</label>
                  <div style={{ display: 'flex', gap: 10 }}>
                    {ALL_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        className={`arnak-color-swatch ${aiHumanColor === c ? 'on' : ''}`}
                        style={{ background: PLAYER_COLOR_HEX[c] }}
                        onClick={() => setAiHumanColor(c)}
                      />
                    ))}
                  </div>
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 800, display: 'block', marginBottom: 6 }}>AI OPPONENTS</label>
                  <div style={{ display: 'flex', gap: 8 }}>
                    {[1, 2, 3].map((n) => (
                      <button
                        key={n}
                        type="button"
                        className={`arnak-btn ${aiOpponents === n ? 'teal' : ''}`}
                        onClick={() => setAiOpponents(n)}
                      >
                        {n} AI ({n + 1}P)
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <SeedInputRow value={seedInput} onChange={setSeedInput} lightTheme />
              <div style={{ marginTop: 18 }}>
                <button type="button" className="arnak-btn primary" onClick={handleStartVsAi}>
                  <Play size={15} /> Start Expedition
                </button>
              </div>
            </div>
          )}

          {setupMode === 'solo' && (
            <div className="arnak-panel" style={{ padding: 20 }}>
              <div className="arnak-section-title">Official Solo Variant — Rival Expedition</div>
              <p style={{ margin: '0 0 12px', fontSize: 13 }}>
                Face CGE's official 10-tile Rival Expedition! Choose how many aggressive Red action tiles (0–5) are mixed into the Rival's stack.
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 16 }}>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 800, display: 'block', marginBottom: 4 }}>YOUR NAME</label>
                  <input className="arnak-input" value={soloName} onChange={(e) => setSoloName(e.target.value)} />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 800, display: 'block', marginBottom: 6 }}>YOUR CAMP COLOR</label>
                  <div style={{ display: 'flex', gap: 10 }}>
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
                <div>
                  <label style={{ fontSize: 12, fontWeight: 800, display: 'block', marginBottom: 6 }}>
                    RIVAL DIFFICULTY ({soloDiff} RED TILES)
                  </label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {[0, 1, 2, 3, 4, 5].map((d) => (
                      <button
                        key={d}
                        type="button"
                        className={`arnak-btn small ${soloDiff === d ? 'primary' : ''}`}
                        onClick={() => setSoloDiff(d)}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <SeedInputRow value={seedInput} onChange={setSeedInput} lightTheme />
              <div style={{ marginTop: 18 }}>
                <button type="button" className="arnak-btn primary" onClick={handleStartSolo}>
                  <Play size={15} /> Start Solo Expedition
                </button>
              </div>
            </div>
          )}

          {setupMode === 'local' && (
            <div className="arnak-panel" style={{ padding: 20 }}>
              <div className="arnak-section-title">Local Pass-and-Play</div>
              <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
                {[2, 3, 4].map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={`arnak-btn ${localCount === n ? 'teal' : ''}`}
                    onClick={() => setLocalCount(n)}
                  >
                    {n} Explorers
                  </button>
                ))}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
                {localPlayers.slice(0, localCount).map((lp, idx) => (
                  <div key={idx} style={{ background: 'rgba(255,255,255,0.45)', padding: 10, borderRadius: 8 }}>
                    <label style={{ fontSize: 11.5, fontWeight: 800, display: 'block', marginBottom: 4 }}>
                      EXPLORER {idx + 1}
                    </label>
                    <input
                      className="arnak-input"
                      value={lp.name}
                      onChange={(e) =>
                        setLocalPlayers((arr) =>
                          arr.map((x, j) => (j === idx ? { ...x, name: e.target.value } : x))
                        )
                      }
                    />
                    <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                      {ALL_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          className={`arnak-color-swatch ${lp.color === c ? 'on' : ''}`}
                          style={{ background: PLAYER_COLOR_HEX[c], width: 22, height: 22 }}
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
              <SeedInputRow value={seedInput} onChange={setSeedInput} lightTheme />
              <div style={{ marginTop: 18 }}>
                <button type="button" className="arnak-btn primary" onClick={handleStartLocal}>
                  <Play size={15} /> Start Local Match
                </button>
              </div>
            </div>
          )}

          {setupMode === 'lan' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
              <div className="arnak-panel" style={{ padding: 18 }}>
                <div className="arnak-section-title">Active LAN Rooms</div>
                {activeRooms.length === 0 ? (
                  <p style={{ margin: 0, fontSize: 13 }}>No active Arnak rooms yet. Host one on the right!</p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {activeRooms.map((r) => (
                      <div
                        key={r.roomId}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          padding: '8px 10px',
                          background: 'rgba(255,255,255,0.5)',
                          borderRadius: 8,
                        }}
                      >
                        <div>
                          <strong>{r.roomId}</strong>{' '}
                          <span style={{ fontSize: 12 }}>
                            • {r.phase === 'lobby' ? 'Lobby' : `Round ${r.turn}`} • {r.playersSummary.join(', ')}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="arnak-btn small teal"
                          onClick={() => lan.joinRoom(r.roomId, lanName)}
                        >
                          Join
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="arnak-panel" style={{ padding: 18 }}>
                <div className="arnak-section-title">Host or Join by Code</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
                  <div>
                    <label style={{ fontSize: 11.5, fontWeight: 800, display: 'block', marginBottom: 4 }}>YOUR NAME</label>
                    <input className="arnak-input" value={lanName} onChange={(e) => setLanName(e.target.value)} />
                  </div>
                  <div>
                    <label style={{ fontSize: 11.5, fontWeight: 800, display: 'block', marginBottom: 4 }}>ROOM CODE</label>
                    <input
                      className="arnak-input"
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
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="arnak-btn primary"
                    onClick={() => lan.createLobby(roomCodeInput, lanName)}
                  >
                    <Play size={14} /> Create Lobby ({sanitizeRoomCode(roomCodeInput)})
                  </button>
                  <button
                    type="button"
                    className="arnak-btn teal"
                    onClick={() => lan.joinRoom(roomCodeInput, lanName)}
                  >
                    Join Room
                  </button>
                </div>
              </div>
            </div>
          )}

          {showRules && <RulesModal onClose={() => setShowRules(false)} />}
        </div>
      </div>
    );
  }

  // === ACTIVE GAMEPLAY VIEW ===
  const viewedPlayer =
    gameState.players[viewedPlayerIdx] ?? gameState.players[0];
  const isViewingSelf =
    !lan.roomId
      ? !viewedPlayer.isAi && viewedPlayerIdx === activeIdx
      : myPlayerIdx === viewedPlayerIdx;

  // Hide other players' private hands in LAN or AI games; in local hot-seat show active human's hand
  const canSeeHand = lan.roomId
    ? myPlayerIdx === viewedPlayerIdx
    : !viewedPlayer.isAi && viewedPlayerIdx === activeIdx;

  return (
    <div className="arnak-shell arnak-game">
      {toast && <div className="arnak-toast">{toast}</div>}

      {/* Top Bar */}
      <header className="arnak-topbar">
        <strong className="arnak-title" style={{ fontSize: 17, color: '#ffe8b0' }}>
          Lost Ruins of Arnak
        </strong>

        <div style={{ display: 'flex', gap: 5, alignItems: 'center' }} title="5 Rounds">
          {ROMAN.map((lbl, idx) => {
            const rNum = idx + 1;
            const cls = rNum === gameState.round ? 'current' : rNum < gameState.round ? 'done' : '';
            return (
              <span key={lbl} className={`arnak-round-pill ${cls}`}>
                {lbl}
              </span>
            );
          })}
        </div>

        <div style={{ flex: 1, fontSize: 13.5, fontWeight: 700, color: '#f6dc9c' }}>
          {gameState.gameOver ? (
            'Expedition Complete!'
          ) : gameState.rivalTurn ? (
            'Rival Expedition is taking a turn...'
          ) : (
            <>
              <span
                className="arnak-dot"
                style={{
                  background: PLAYER_COLOR_HEX[activePlayer!.color],
                  display: 'inline-block',
                  verticalAlign: '-2px',
                  marginRight: 6,
                }}
              />
              {activePlayer!.name}'s Turn{' '}
              <span style={{ opacity: 0.8, fontWeight: 500 }}>
                ({gameState.turn.mainDone ? 'Main action done — play ⚡ free actions or End Turn' : '1 Main Action + ⚡ Free Actions'})
              </span>
            </>
          )}
        </div>

        {gameState.turn.pool.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <span style={{ fontSize: 11.5, opacity: 0.8 }}>Turn Travel:</span>
            {gameState.turn.pool.map((ic, i) => (
              <TravelChip key={i} icon={ic} />
            ))}
          </div>
        )}

        <GameMenu
          theme="temple"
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
      </header>

      {/* Main Table Workspace */}
      <main className="arnak-main">
        <div className="arnak-board-col">
          <ArnakBoard
            state={gameState}
            targets={boardTargets}
            handlers={boardHandlers}
            freshSite={freshSite}
          />
        </div>

        <aside className="arnak-side">
          {lan.roomId && lan.error && (
            <div className="room-action-error">{lan.error}</div>
          )}

          {needsSeatClaim && (
            <div className="arnak-panel arnak-decision">
              <h3>Claim Your Expedition Seat</h3>
              <p style={{ margin: '0 0 8px', fontSize: 12.5 }}>
                Select which explorer you control in room <strong>{lan.roomId}</strong>:
              </p>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {gameState.players.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="arnak-btn primary"
                    onClick={() => lan.claimSeat(p.id, true)}
                  >
                    <span className="arnak-dot" style={{ background: PLAYER_COLOR_HEX[p.color] }} /> {p.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {canAct && gameState.pending && activePlayer && (
            <PendingDecisionPanel
              state={gameState}
              player={activePlayer}
              onAnswer={handleAnswer}
              onOpenPayModal={(icons: TravelIcon[]) =>
                openTravelModal(
                  { title: 'Pay Assistant Travel Cost', cost: icons, discount: [] },
                  (pay) => handleAnswer({ kind: 'pay', pay })
                )
              }
              onHover={(img, caption) => setHovered(img ? { img, caption } : null)}
            />
          )}

          {/* Players Overview */}
          <div className="arnak-dark-panel" style={{ padding: '8px 10px', display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div className="arnak-section-title">Expeditions</div>
            {gameState.players.map((p, idx) => {
              const sc = scorePlayer(p);
              const archAvail = availableArchaeologists(gameState, idx);
              return (
                <div
                  key={p.id}
                  className={`arnak-player-chip ${idx === activeIdx && !gameState.rivalTurn ? 'active' : ''} ${idx === viewedPlayerIdx ? 'viewing' : ''}`}
                  onClick={() => setViewedPlayerIdx(idx)}
                >
                  <span className="arnak-dot" style={{ background: PLAYER_COLOR_HEX[p.color] }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 13, fontWeight: 800 }}>
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</span>
                      {idx === gameState.startPlayer && !gameState.rival && (
                        <img src={FIRST_PLAYER_URL} alt="Start player" title="Starting player" style={{ width: 15, height: 15 }} />
                      )}
                      {p.passed && (
                        <span style={{ fontSize: 10.5, padding: '1px 5px', borderRadius: 5, background: 'rgba(255,255,255,0.14)' }}>
                          PASSED
                        </span>
                      )}
                    </div>
                    <ResourceRow p={p} />
                  </div>
                  <div style={{ textAlign: 'right', fontSize: 11.5, lineHeight: 1.35 }}>
                    <div style={{ fontWeight: 800, color: '#ffe8b0' }}>{sc.total} VP</div>
                    <div style={{ opacity: 0.8 }}>🤠 {archAvail}/2 • 🃏 {p.hand.length}</div>
                  </div>
                </div>
              );
            })}
          </div>

          {gameState.rival && (
            <RivalPanel
              state={gameState}
              onHover={(img, caption) => setHovered(img ? { img, caption } : null)}
            />
          )}

          <SupplyAssistantsBox
            state={gameState}
            onHover={(img, caption) => setHovered(img ? { img, caption } : null)}
          />

          {/* Card / Tile Inspector */}
          {hovered && (
            <div className="arnak-dark-panel arnak-inspector" style={{ padding: 10 }}>
              <img src={hovered.img} alt={hovered.caption || 'Preview'} style={{ maxHeight: 270, width: 'auto', margin: '0 auto', display: 'block' }} />
              {hovered.caption && (
                <div style={{ fontSize: 12, marginTop: 6, textAlign: 'center', color: '#f3ead7' }}>
                  {hovered.caption}
                </div>
              )}
            </div>
          )}

          {/* Expedition Log */}
          <div className="arnak-dark-panel" style={{ padding: '8px 10px' }}>
            <div className="arnak-section-title">Expedition Journal</div>
            <div className="arnak-log">
              {[...gameState.log].reverse().slice(0, 30).map((entry) => (
                <div key={entry.n}>
                  {entry.player !== null && entry.player >= 0 && (
                    <span
                      className="arnak-dot"
                      style={{
                        background: PLAYER_COLOR_HEX[gameState.players[entry.player].color],
                        width: 8,
                        height: 8,
                        display: 'inline-block',
                        marginRight: 5,
                      }}
                    />
                  )}
                  {entry.text}
                </div>
              ))}
            </div>
          </div>
        </aside>
      </main>

      {/* Bottom Player Camp, Hand & Controls Tray */}
      <footer className="arnak-tray">
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
            <span style={{ fontSize: 12, fontWeight: 800, color: '#e8c170' }}>
              {viewedPlayer.name}'s Camp {isViewingSelf ? '(You)' : ''}
            </span>
            <ResourceRow p={viewedPlayer} />
          </div>
          <PlayerBoard
            state={gameState}
            p={viewedPlayer}
            interactive={canAct && viewedPlayerIdx === activeIdx}
            onAction={dispatchAction}
            onHover={(img, caption) => setHovered(img ? { img, caption } : null)}
          />
        </div>

        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
            <span style={{ fontWeight: 800, color: '#e8c170' }}>
              {canSeeHand ? `Hand (${viewedPlayer.hand.length})` : `${viewedPlayer.name}'s Hand (${viewedPlayer.hand.length} cards hidden)`}
            </span>
            {viewedPlayer.play.length > 0 && (
              <span style={{ opacity: 0.8 }}>Play Area ({viewedPlayer.play.length})</span>
            )}
          </div>
          <div style={{ display: 'flex', gap: 14, alignItems: 'flex-end', overflowX: 'auto' }}>
            <div className="arnak-hand">
              {canSeeHand ? (
                viewedPlayer.hand.map((c) => {
                  const def = cardDef(c.id);
                  const isSel = selectedCardUid === c.uid;
                  const playErr = canAct ? canPlayCard(gameState, activeIdx, c.uid, false) : 'Not your turn';
                  const altErr = def.passAlt && canAct ? canPlayCard(gameState, activeIdx, c.uid, true) : 'Unavailable';
                  return (
                    <div
                      key={c.uid}
                      className={`arnak-hand-card ${isSel ? 'selected' : ''} ${playErr && !def.passAlt ? 'dim' : ''}`}
                      onMouseEnter={() => setHovered({ img: cardImageUrl(c.id, viewedPlayer.color), caption: `${def.name} — ${def.text}` })}
                      onMouseLeave={() => setHovered(null)}
                      onClick={() => {
                        if (!canAct || gameState.pending) return;
                        if (def.kind === 'fear') {
                          showToast('Fear has no effect — click a site space on the board to spend it for 🥾 Boot travel.');
                          return;
                        }
                        if (!def.passAlt && !playErr) {
                          dispatchAction({ t: 'playCard', uid: c.uid });
                        } else {
                          setSelectedCardUid(isSel ? null : c.uid);
                        }
                      }}
                    >
                      <img src={cardImageUrl(c.id, viewedPlayer.color)} alt={def.name} draggable={false} />
                      {isSel && canAct && !gameState.pending && (
                        <div className="arnak-card-menu arnak-panel" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            className="arnak-btn small primary"
                            disabled={Boolean(playErr)}
                            onClick={() => dispatchAction({ t: 'playCard', uid: c.uid })}
                          >
                            Play {def.free ? '(⚡ Free)' : def.kind === 'artifact' ? '(1 Tablet)' : '(Main)'}
                          </button>
                          {def.passAlt && (
                            <button
                              type="button"
                              className="arnak-btn small teal"
                              disabled={Boolean(altErr)}
                              onClick={() => dispatchAction({ t: 'playCard', uid: c.uid, alt: true })}
                            >
                              Pass &amp; Gain Bonus
                            </button>
                          )}
                          {playErr && <span style={{ fontSize: 10.5, color: '#991b1b' }}>{playErr}</span>}
                        </div>
                      )}
                    </div>
                  );
                })
              ) : (
                <div style={{ fontSize: 12.5, opacity: 0.7, padding: '24px 8px' }}>
                  Cards in {viewedPlayer.name}'s hand are private.
                </div>
              )}
              {canSeeHand && viewedPlayer.hand.length === 0 && (
                <div style={{ fontSize: 12.5, opacity: 0.65, padding: '24px 8px' }}>
                  No cards remaining in hand.
                </div>
              )}
            </div>

            {viewedPlayer.play.length > 0 && (
              <div className="arnak-play-area" title="Played this round">
                {viewedPlayer.play.map((c) => (
                  <div
                    key={c.uid}
                    className="arnak-hand-card"
                    onMouseEnter={() => setHovered({ img: cardImageUrl(c.id, viewedPlayer.color), caption: `In play: ${cardDef(c.id).name}` })}
                    onMouseLeave={() => setHovered(null)}
                  >
                    <img src={cardImageUrl(c.id, viewedPlayer.color)} alt={cardDef(c.id).name} draggable={false} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Turn Action Controls */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 150 }}>
          {canAct && !gameState.pending && (
            <>
              {gameState.turn.mainDone ? (
                <button
                  type="button"
                  className="arnak-btn primary"
                  onClick={() => dispatchAction({ t: 'endTurn' })}
                >
                  End Turn →
                </button>
              ) : (
                <button
                  type="button"
                  className="arnak-btn"
                  onClick={() => dispatchAction({ t: 'pass' })}
                >
                  Pass for Round {ROMAN[gameState.round - 1]}
                </button>
              )}
            </>
          )}
          {gameState.gameOver && (
            <button
              type="button"
              className="arnak-btn primary"
              onClick={handleExitToSetup}
            >
              <RotateCcw size={14} /> New Match
            </button>
          )}
        </div>
      </footer>

      {payModal && activePlayer && (
        <PaymentModal
          state={gameState}
          player={activePlayer}
          req={payModal.req}
          onConfirm={payModal.onConfirm}
          onCancel={() => setPayModal(null)}
          onAction={dispatchAction}
        />
      )}

      {gameState.gameOver && (
        <ScoreModal
          state={gameState}
          onNewGame={handleExitToSetup}
          onBackHome={onBackHome}
        />
      )}

      {showRules && <RulesModal onClose={() => setShowRules(false)} />}
    </div>
  );
};
