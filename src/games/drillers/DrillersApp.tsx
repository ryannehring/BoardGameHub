import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Battery,
  BatteryCharging,
  BookOpen,
  Bot,
  CheckCircle2,
  Coins,
  Cpu,
  Eye,
  Flame,
  Fuel,
  Keyboard,
  Layers,
  Package,
  Pickaxe,
  Play,
  Radio,
  RefreshCw,
  RotateCcw,
  ScrollText,
  ShieldAlert,
  ShoppingBag,
  Sparkles,
  Swords,
  Trophy,
  Users,
  Wifi,
  WifiOff,
  Wrench,
  X,
} from 'lucide-react';
import type { GameAppProps } from '../../hub/types';
import { CardHandFan } from '../../hub/CardHandFan';
import {
  CombatCutsceneModal,
  HotkeysGuideModal,
  type HotkeySpec,
} from '../../hub/CombatCutsceneShell';
import { SeedInputRow } from '../../hub/SeedControls';
import { GameMenu } from '../../hub/GameMenu';
import { isTypingInInput, useCutscenesPreference } from '../../hub/useTabletopPreferences';
import { resolveGameSeed } from '../../hub/random';
import { useLanRoom } from '../../hub/useLanRoom';
import { useIsPhone, useIsTouch } from '../../hub/useViewport';
import {
  SetupStageToast,
  useSetupChoreography,
  type SetupWave,
} from '../../hub/useSetupChoreography';
import { takeAiDrillerStep } from './ai';
import { DRILLERS_ASSETS } from './assets';
import {
  CGE_RULES,
  getDrillerCardDef,
  MECH_BY_ID,
  MECHS,
  MILESTONES,
  MINERAL_INFO,
  MINERAL_ORDER,
  UPGRADE_COSTS,
} from './data';
import {
  CardArtworkSvg,
  CardBackImg,
  CreditTokenImg,
  DrillerCardView,
  DroneTokenSvg,
  MechIllustrationSvg,
  MineralGemSvg,
} from './DrillerArt';
import {
  activateFreeMoveUp,
  activateMechTorso,
  breakBarrier,
  buyShopCard,
  completeUpkeep,
  convertFuelToDrill,
  convertFuelToMove,
  createDrillersGame,
  discardHandCardForCredits,
  drillCorridor,
  finishOperations,
  finishSurfacing,
  getActivePlayer,
  getAvailableBatteryTiles,
  getCargoCap,
  getFreeHoldLimit,
  getFuelCap,
  getHoldFuelCost,
  getMineralSellPrice,
  getProgressUsage,
  getTopDeckCard,
  hasPermanent,
  mineMineral,
  moveMech,
  playCardForEffect,
  playCardForFuel,
  repairCard,
  type RepairZone,
  sellAllMineralsOnSurface,
  sellMineral,
  takeEmergencyDamage,
  toggleHoldCard,
  upgradeMechGauge,
  useShopRefreshTile,
} from './engine';
import { MineBoardView } from './MineBoardSvg';
import type { DrillerCardDef, DrillerCardInstance, DrillersState, MechId } from './types';
import './drillers.css';

type SetupMode = 'solo' | 'local' | 'lan';
type RailTab = 'shop' | 'crew' | 'log';
/** Phones show one zone at a time above the docked hand. */
type PhoneTab = 'mine' | 'rig' | RailTab;

interface LocalSeatDraft {
  name: string;
  mechId: MechId;
  isAI: boolean;
}

const DEFAULT_SEATS: LocalSeatDraft[] = [
  { name: 'Driller 1', mechId: 'titan', isAI: false },
  { name: 'Driller 2', mechId: 'strider', isAI: true },
  { name: 'Driller 3', mechId: 'hauler', isAI: true },
  { name: 'Driller 4', mechId: 'vector', isAI: true },
];

const DRILLERS_HOTKEYS: HotkeySpec[] = [
  { keys: ['E'], label: 'Finish Operations · Finish Surfacing · Complete Upkeep' },
  { keys: ['P'], label: 'Peek Board during Drill Strike / Milestone cutscene' },
  { keys: ['G'], label: 'Open Operations Guide & Rules' },
  { keys: ['C'], label: 'Toggle Action Cutscenes ON / OFF' },
  { keys: ['?'], label: 'Open or close Keyboard Hotkeys' },
  { keys: ['Esc'], label: 'Close modals or card zoom' },
];

interface DrillClashEvent {
  id: number;
  title: string;
  subtitle: string;
  playerName: string;
  mechId: MechId;
  floor: number;
  badge: string;
}

const DRILLERS_SETUP_WAVES: readonly SetupWave[] = [
  { id: 'board', label: 'Excavating 6-Floor Subterranean Mine…', delayMs: 0 },
  { id: 'mine', label: 'Sealing Barriers, Seeding Crystals & Deploying Drillers…', delayMs: 420 },
  { id: 'stands', label: 'Setting Future Sight Card Stands & Shop Upgrades…', delayMs: 960 },
  { id: 'hand', label: 'Dealing Opening Fuel & Action Hand…', delayMs: 1520 },
];

export const DrillersApp: React.FC<GameAppProps> = ({ initialRoomCode, onBackHome }) => {
  const [gameState, setGameState] = useState<DrillersState | null>(null);
  const [setupRunSeq, setSetupRunSeq] = useState<number>(0);

  // Setup state
  const [setupMode, setSetupMode] = useState<SetupMode>(initialRoomCode ? 'lan' : 'solo');
  const [soloName, setSoloName] = useState('Chief Driller');
  const [soloMech, setSoloMech] = useState<MechId>('titan');
  const [soloDifficulty, setSoloDifficulty] = useState<1 | 2 | 3 | 4>(2);
  const [localCount, setLocalCount] = useState<2 | 3 | 4>(2);
  const [localSeats, setLocalSeats] = useState<LocalSeatDraft[]>(DEFAULT_SEATS);

  // LAN setup inputs
  const [lanPlayerName, setLanPlayerName] = useState('Driller');
  const [lanRoomInput, setLanRoomInput] = useState(initialRoomCode ?? 'SHAFT4');

  // Table UI state
  const [railTab, setRailTab] = useState<RailTab>('shop');
  const isPhone = useIsPhone();
  const isTouch = useIsTouch();
  const [phoneTab, setPhoneTab] = useState<PhoneTab>('mine');
  const mineViewportRef = useRef<HTMLElement | null>(null);
  const [showRepairModal, setShowRepairModal] = useState<false | 'free' | 'paid'>(false);
  const [pendingBatteryBuy, setPendingBatteryBuy] = useState<{
    tier: 'basic' | 'advanced';
    cardUid: string;
    cardName: string;
    cost: number;
    viaDrone: boolean;
  } | null>(null);
  const [pendingOverflowCard, setPendingOverflowCard] = useState<{
    cardUid: string;
    cardName: string;
  } | null>(null);
  const [showPilesModal, setShowPilesModal] = useState(false);
  const [showRulesModal, setShowRulesModal] = useState(false);
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } =
    useCutscenesPreference('drillers');
  const [showHotkeys, setShowHotkeys] = useState(false);
  const [clashEvent, setClashEvent] = useState<DrillClashEvent | null>(null);
  const [clashPeek, setClashPeek] = useState(false);
  const prevLogIdRef = useRef<number | null>(null);
  const clashSeqRef = useRef(0);
  const drHotkeyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  const [zoomedCard, setZoomedCard] = useState<DrillerCardDef | null>(null);
  const [seedInput, setSeedInput] = useState<string>('');

  const lan = useLanRoom<DrillersState>({
    gameType: 'drillers',
    initialRoomCode,
    maxPlayers: 4,
    setLocalState: setGameState,
    onStateSync: (synced) => {
      if (synced) {
        setGameState(synced);
        setShowRepairModal(false);
        setPendingBatteryBuy(null);
        setPendingOverflowCard(null);
      }
    },
  });

  const isLan = Boolean(lan.roomId);

  // Staged tabletop setup animation
  const setupAnim = useSetupChoreography({
    matchKey: gameState ? `${gameState.seed}-${setupRunSeq}` : null,
    waves: DRILLERS_SETUP_WAVES,
    enabled: Boolean(gameState && gameState.round === 1 && !gameState.finished),
    settleDurationMs: 560,
  });

  // Automatically open Shop tab when entering Surfacing
  useEffect(() => {
    if (gameState?.phase === 'surfacing') {
      setRailTab('shop');
    }
  }, [gameState?.phase]);

  // Escape/Space skips setup animation; Escape closes modals
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (setupAnim.isAnimating && (e.key === 'Escape' || e.key === ' ')) {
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
        return;
      }
      if (e.key === 'Escape') {
        setZoomedCard(null);
        setShowRepairModal(false);
        setPendingBatteryBuy(null);
        setPendingOverflowCard(null);
        setShowPilesModal(false);
        setShowRulesModal(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setupAnim.isAnimating, setupAnim.skip]);

  const commitMove = useCallback(
    (updater: (prev: DrillersState) => DrillersState) => {
      if (isLan) {
        lan.mutateShared((prev) => updater(prev));
        return;
      }
      setGameState((prev) => (prev ? updater(prev) : prev));
    },
    [isLan, lan]
  );

  // Detect Barrier Smash / Corridor Excavation / Milestone / Collapse cutscenes (unshift order: log[0] is newest)
  useEffect(() => {
    if (!gameState) {
      prevLogIdRef.current = null;
      setClashEvent(null);
      setClashPeek(false);
      return;
    }
    const latest = gameState.log[0];
    if (!latest || latest.id === prevLogIdRef.current) return;
    const isInitial = prevLogIdRef.current === null;
    prevLogIdRef.current = latest.id;
    if (isInitial || !cutscenesEnabled) return;

    const text = latest.text;
    const isBarrier = /barrier|breach/i.test(text);
    const isMilestone = /milestone|collapse/i.test(text);
    const isCorridor = /excavated|drilled corridor/i.test(text);
    if (!isBarrier && !isMilestone && !isCorridor) return;

    const actorP = getActivePlayer(gameState);
    const isYou = actorP.name === 'You';
    clashSeqRef.current += 1;
    setClashEvent({
      id: clashSeqRef.current,
      title: isBarrier
        ? `${actorP.name} ${isYou ? 'Smash' : 'Smashes'} Deep Barrier!`
        : isMilestone
        ? `${actorP.name} ${isYou ? 'Claim' : 'Claims'} Expedition Milestone!`
        : `${actorP.name} ${isYou ? 'Excavate' : 'Excavates'} New Corridor!`,
      subtitle: text,
      playerName: actorP.name,
      mechId: actorP.mechId,
      floor: actorP.floor,
      badge: isBarrier ? 'BARRIER BREACHED' : isMilestone ? 'MILESTONE' : 'EXCAVATED',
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
    const onKey = (e: KeyboardEvent) => drHotkeyRef.current(e);
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  // AI / MAYDAY step timer (paused while setup choreography or drill cutscene is running)
  const aiTimerRef = useRef<number | null>(null);
  useEffect(() => {
    if (aiTimerRef.current) {
      window.clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
    if (!gameState || gameState.finished || isLan || setupAnim.isAnimating || clashEvent) return;
    const active = getActivePlayer(gameState);
    if (!active.isAI) return;

    aiTimerRef.current = window.setTimeout(() => {
      setGameState((curr) => {
        if (!curr || curr.finished) return curr;
        return takeAiDrillerStep(curr);
      });
    }, active.isCorpBot ? 650 : 420);

    return () => {
      if (aiTimerRef.current) window.clearTimeout(aiTimerRef.current);
    };
  }, [gameState, isLan, setupAnim.isAnimating, clashEvent]);

  const startOfflineGame = () => {
    setSetupRunSeq((n) => n + 1);
    if (setupMode === 'solo') {
      const state = createDrillersGame({
        players: [{ id: 'p1', name: soloName, mechId: soloMech, isAI: false }],
        settings: { soloDifficulty },
        seed: resolveGameSeed(seedInput),
      });
      setGameState(state);
      return;
    }

    const picked = localSeats.slice(0, localCount);
    const state = createDrillersGame({
      players: picked.map((s, idx) => ({
        id: `p${idx + 1}`,
        name: s.name || `Driller ${idx + 1}`,
        mechId: s.mechId,
        isAI: s.isAI,
      })),
      seed: resolveGameSeed(seedInput),
    });
    setGameState(state);
  };

  const handleStartLanGame = async () => {
    if (!lan.lobby || lan.lobby.members.length < 2) return;
    const used = new Set<MechId>();
    const allMechs: MechId[] = ['titan', 'strider', 'hauler', 'vector'];
    const seatOwners: Record<string, string> = {};
    const players = lan.lobby.members.map((m, idx) => {
      let mech = m.meta?.mechId as MechId | undefined;
      if (!mech || used.has(mech)) {
        mech = allMechs.find((x) => !used.has(x)) ?? 'titan';
      }
      used.add(mech);
      const pid = `p${idx + 1}`;
      seatOwners[pid] = m.clientId;
      return {
        id: pid,
        name: m.name || `Driller ${idx + 1}`,
        mechId: mech,
        isAI: false,
      };
    });
    const initial = createDrillersGame({ players, seed: resolveGameSeed(seedInput) });
    setSetupRunSeq((n) => n + 1);
    await lan.startGame(initial, seatOwners);
  };

  const handleExit = async () => {
    if (isLan) await lan.leaveRoom();
    setGameState(null);
    setShowRepairModal(false);
    setPendingBatteryBuy(null);
    setPendingOverflowCard(null);
    setShowPilesModal(false);
    setZoomedCard(null);
  };

  const viewerPlayerIndex = useMemo(() => {
    if (!gameState) return 0;
    if (isLan && lan.controlledPlayerId) {
      const idx = gameState.players.findIndex((p) => p.id === lan.controlledPlayerId);
      if (idx !== -1) return idx;
    }
    const humanIdx = gameState.players.findIndex((p) => !p.isAI);
    const allHumans = gameState.players.every((p) => !p.isAI);
    if (allHumans) return gameState.activePlayerIndex;
    return humanIdx !== -1 ? humanIdx : gameState.activePlayerIndex;
  }, [gameState, isLan, lan.controlledPlayerId]);

  // Phones: keep the viewer's own floor (and the one below it) in view in the mine scroller
  const viewerFloor = gameState?.players[viewerPlayerIndex]?.floor ?? null;
  useEffect(() => {
    if (!isPhone || phoneTab !== 'mine' || viewerFloor === null) return;
    const viewport = mineViewportRef.current;
    const row = viewport?.querySelector('.dr-strata-row.is-active-floor');
    if (!viewport || !row) return;
    viewport.scrollTop += row.getBoundingClientRect().top - viewport.getBoundingClientRect().top - 6;
  }, [isPhone, phoneTab, viewerFloor]);

  const canActNow = useMemo(() => {
    if (!gameState || gameState.finished || setupAnim.isAnimating) return false;
    const active = getActivePlayer(gameState);
    if (active.isAI) return false;
    if (isLan) return lan.controlledPlayerId === active.id;
    return true;
  }, [gameState, isLan, lan.controlledPlayerId, setupAnim.isAnimating]);

  // === LAN LOBBY ===
  if (isLan && lan.phase === 'lobby' && lan.lobby) {
    const isHost = lan.lobby.hostClientId === lan.clientId;
    const me = lan.lobby.members.find((m) => m.clientId === lan.clientId);
    const myMech = (me?.meta?.mechId as MechId | undefined) ?? null;
    const takenMechs = new Set(
      lan.lobby.members
        .filter((m) => m.clientId !== lan.clientId)
        .map((m) => m.meta?.mechId)
        .filter(Boolean)
    );
    const allReady = lan.lobby.members.length >= 2 && lan.lobby.members.every((m) => m.ready);

    return (
      <div
        className="setup-screen dr-setup-bg"
        style={{ '--dr-tabletop-bg': `url(${DRILLERS_ASSETS.tabletopBg})` } as React.CSSProperties}
      >
        <div className="setup-container" style={{ maxWidth: 880 }}>
          <div className="dr-setup-topbar">
            <button type="button" className="btn btn-ghost btn-sm" onClick={handleExit}>
              <ArrowLeft size={14} /> Leave Lobby
            </button>
            <div className="dr-lan-pill">
              {lan.connected ? <Wifi size={14} /> : <WifiOff size={14} />}
              <span>Room {lan.roomId} · {lan.clientsCount} online</span>
            </div>
          </div>

          <div className="dr-hero">
            <div className="dr-kicker">CZECH GAMES EDITION · LAN EXPEDITION LOBBY</div>
            <h1>DRILLERS</h1>
            <p>Share room code <strong>{lan.roomId}</strong> on your LAN. Pick your industrial mech and ready up (2–4 players).</p>
          </div>

          {lan.error && <div className="room-action-error">{lan.error}</div>}

          <div className="dr-brass-panel">
            <h3 className="dr-heading">Crew Roster ({lan.lobby.members.length} / 4)</h3>
            <div className="dr-lobby-list">
              {lan.lobby.members.map((m) => {
                const mech = m.meta?.mechId ? MECH_BY_ID[m.meta.mechId as MechId] : null;
                return (
                  <div key={m.clientId} className="dr-lobby-row">
                    <div className="dr-lobby-left">
                      {mech && <MechIllustrationSvg mechId={mech.id} size={32} />}
                      <div>
                        <strong>{m.name}</strong>
                        {m.clientId === lan.lobby?.hostClientId && <span className="dr-badge-host">HOST</span>}
                        {m.clientId === lan.clientId && <span className="dr-badge-you">YOU</span>}
                      </div>
                    </div>
                    <div className="dr-lobby-right">
                      <span className="dr-mech-tag" style={{ borderColor: mech?.color }}>
                        {mech ? mech.name : 'Unassigned'}
                      </span>
                      <span className={`dr-ready-tag ${m.ready ? 'ready' : ''}`}>
                        {m.ready ? 'Ready' : 'Waiting'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <h3 className="dr-heading" style={{ marginTop: 16 }}>Select Your Mining Mech</h3>
            <div className="dr-mech-grid">
              {MECHS.map((mech) => (
                <button
                  key={mech.id}
                  type="button"
                  disabled={takenMechs.has(mech.id)}
                  className={`dr-mech-card ${myMech === mech.id ? 'active' : ''}`}
                  style={{ '--mech-color': mech.color } as React.CSSProperties}
                  onClick={() =>
                    lan.updateMember({ meta: { mechId: mech.id }, uniqueMetaKey: 'mechId' })
                  }
                >
                  <div className="dr-mech-card-hero">
                    <MechIllustrationSvg mechId={mech.id} size={52} />
                    <div>
                      <strong style={{ color: mech.color }}>{mech.name}</strong>
                      <span className="dr-mech-sub">{mech.subtitle}</span>
                      <div className="dr-mech-card-stats">
                        <span>Fuel {mech.startFuelCap}</span>
                        <span>Cargo {mech.startCargoCap}</span>
                      </div>
                    </div>
                  </div>
                  <p>{mech.torsoDescription}</p>
                </button>
              ))}
            </div>

            <div className="dr-setup-footer">
              <button
                type="button"
                className={`btn ${me?.ready ? 'btn-ghost' : 'btn-success'}`}
                onClick={() => lan.updateMember({ ready: !me?.ready })}
              >
                <CheckCircle2 size={15} /> {me?.ready ? 'Cancel Ready' : 'Ready Up'}
              </button>
              {isHost && (
                <button
                  type="button"
                  className="dr-btn-amber"
                  disabled={!allReady}
                  onClick={handleStartLanGame}
                >
                  <Play size={15} /> Launch Descent
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // === SETUP SCREEN ===
  if (!gameState) {
    return (
      <div
        className="setup-screen dr-setup-bg"
        style={{ '--dr-tabletop-bg': `url(${DRILLERS_ASSETS.tabletopBg})` } as React.CSSProperties}
      >
        <div className="setup-container" style={{ maxWidth: 960 }}>
          <div className="dr-setup-topbar">
            <button type="button" className="btn btn-ghost btn-sm" onClick={onBackHome}>
              <ArrowLeft size={14} /> Back to Board Game Hub
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setShowRulesModal(true)}
            >
              <BookOpen size={14} /> Rules &amp; Icon Guide
            </button>
          </div>

          <div className="dr-hero">
            <div className="dr-hero-mechs" aria-hidden="true">
              {MECHS.map((m) => (
                <MechIllustrationSvg key={m.id} mechId={m.id} size={54} />
              ))}
            </div>
            <div className="dr-kicker">SUBTERRANEAN MECH DECKBUILDER · 1–4 PLAYERS · FUTURE SIGHT STANDS</div>
            <h1>DRILLERS</h1>
            <p>
              Pilot heavy industrial mechs deep into a 6-floor abandoned mine. Plan ahead with your{' '}
              <strong>Future Sight</strong> card stand, balance Fuel vs Actions, smash blast-door Barriers,
              deploy Drones, and haul rare minerals back to the Surface before the collapse!
            </p>
          </div>

          <div className="dr-mode-tabs">
            <button
              type="button"
              className={`dr-mode-tab ${setupMode === 'solo' ? 'active' : ''}`}
              onClick={() => setSetupMode('solo')}
            >
              <Bot size={16} /> Solo vs MAYDAY Corp Bot
            </button>
            <button
              type="button"
              className={`dr-mode-tab ${setupMode === 'local' ? 'active' : ''}`}
              onClick={() => setSetupMode('local')}
            >
              <Users size={16} /> Local / vs AI (2–4P)
            </button>
            <button
              type="button"
              className={`dr-mode-tab ${setupMode === 'lan' ? 'active' : ''}`}
              onClick={() => setSetupMode('lan')}
            >
              <Wifi size={16} /> LAN Multiplayer (2–4P)
            </button>
          </div>

          {lan.error && <div className="room-action-error">{lan.error}</div>}

          <div className="dr-brass-panel">
            {setupMode === 'solo' && (
              <>
                <h3 className="dr-heading">Solo Expedition vs MAYDAY Corporate Bot</h3>
                <div className="dr-input-row">
                  <label className="dr-field">
                    <span>Pilot Name</span>
                    <input value={soloName} onChange={(e) => setSoloName(e.target.value)} />
                  </label>
                  <label className="dr-field">
                    <span>MAYDAY Bot Difficulty</span>
                    <select
                      value={soloDifficulty}
                      onChange={(e) => setSoloDifficulty(Number(e.target.value) as 1 | 2 | 3 | 4)}
                    >
                      <option value={1}>★☆☆☆ Level 1 — Prospecting Drone</option>
                      <option value={2}>★★☆☆ Level 2 — Standard Corporate Rig</option>
                      <option value={3}>★★★☆ Level 3 — Aggressive Deep-Core Bot</option>
                      <option value={4}>★★★★ Level 4 — MAYDAY Overdrive</option>
                    </select>
                  </label>
                </div>

                <h3 className="dr-heading" style={{ marginTop: 16 }}>Choose Your Mining Mech</h3>
                <div className="dr-mech-grid">
                  {MECHS.map((mech) => (
                    <button
                      key={mech.id}
                      type="button"
                      className={`dr-mech-card ${soloMech === mech.id ? 'active' : ''}`}
                      style={{ '--mech-color': mech.color } as React.CSSProperties}
                      onClick={() => setSoloMech(mech.id)}
                    >
                      <div className="dr-mech-card-hero">
                        <MechIllustrationSvg mechId={mech.id} size={52} />
                        <div>
                          <strong style={{ color: mech.color }}>{mech.name}</strong>
                          <span className="dr-mech-sub">{mech.subtitle}</span>
                          <div className="dr-mech-card-stats">
                            <span>Fuel {mech.startFuelCap}</span>
                            <span>Cargo {mech.startCargoCap}</span>
                          </div>
                        </div>
                      </div>
                      <p>{mech.torsoDescription}</p>
                    </button>
                  ))}
                </div>
              </>
            )}

            {setupMode === 'local' && (
              <>
                <div className="dr-heading-row">
                  <h3 className="dr-heading" style={{ margin: 0 }}>Expedition Crew</h3>
                  <div className="dr-count-pills">
                    {([2, 3, 4] as const).map((n) => (
                      <button
                        key={n}
                        type="button"
                        className={`btn btn-sm ${localCount === n ? 'btn-primary' : 'btn-ghost'}`}
                        onClick={() => setLocalCount(n)}
                      >
                        {n} Players
                      </button>
                    ))}
                  </div>
                </div>

                <div className="dr-seats-grid">
                  {localSeats.slice(0, localCount).map((seat, i) => (
                    <div key={i} className="dr-seat-box">
                      <MechIllustrationSvg mechId={seat.mechId} size={44} />
                      <div className="dr-seat-fields">
                        <div className="dr-seat-row">
                          <input
                            value={seat.name}
                            onChange={(e) =>
                              setLocalSeats((prev) =>
                                prev.map((s, idx) => (idx === i ? { ...s, name: e.target.value } : s))
                              )
                            }
                          />
                          <select
                            value={seat.mechId}
                            onChange={(e) =>
                              setLocalSeats((prev) =>
                                prev.map((s, idx) =>
                                  idx === i ? { ...s, mechId: e.target.value as MechId } : s
                                )
                              )
                            }
                          >
                            {MECHS.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.name} ({m.subtitle})
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            className={`btn btn-sm ${seat.isAI ? 'btn-accent' : 'btn-ghost'}`}
                            onClick={() =>
                              setLocalSeats((prev) =>
                                prev.map((s, idx) => (idx === i ? { ...s, isAI: !s.isAI } : s))
                              )
                            }
                          >
                            {seat.isAI ? <Bot size={13} /> : <Users size={13} />}
                            {seat.isAI ? 'AI' : 'Human'}
                          </button>
                        </div>
                        <small className="dr-seat-desc">{MECH_BY_ID[seat.mechId].torsoDescription}</small>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}

            {setupMode === 'lan' && (
              <>
                <h3 className="dr-heading">Host or Join a LAN Expedition</h3>
                <div className="dr-input-row">
                  <label className="dr-field">
                    <span>Your Name</span>
                    <input value={lanPlayerName} onChange={(e) => setLanPlayerName(e.target.value)} />
                  </label>
                  <label className="dr-field">
                    <span>Room Code</span>
                    <input
                      value={lanRoomInput}
                      onChange={(e) => setLanRoomInput(e.target.value.toUpperCase())}
                      placeholder="SHAFT4"
                    />
                  </label>
                </div>
                <div className="dr-setup-footer">
                  <button
                    type="button"
                    className="dr-btn-amber"
                    onClick={() => lan.createLobby(lanRoomInput, lanPlayerName)}
                  >
                    <Wifi size={15} /> Create LAN Lobby
                  </button>
                  <button
                    type="button"
                    className="btn btn-accent"
                    onClick={() => lan.joinRoom(lanRoomInput, lanPlayerName)}
                  >
                    <Users size={15} /> Join Room
                  </button>
                </div>
              </>
            )}

            {setupMode !== 'lan' && (
              <>
                <SeedInputRow value={seedInput} onChange={setSeedInput} />
                <div className="dr-setup-footer">
                  <button type="button" className="dr-btn-amber dr-launch-btn" onClick={startOfflineGame}>
                    <Pickaxe size={16} /> Begin Descent
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        {showRulesModal && <DrillersRulesModal onClose={() => setShowRulesModal(false)} />}
      </div>
    );
  }

  // === ACTIVE GAME TABLE ===
  const activePlayer = getActivePlayer(gameState);
  const viewerPlayer = gameState.players[viewerPlayerIndex] ?? activePlayer;
  const isMyTurn = canActNow && activePlayer.id === viewerPlayer.id;
  const isOps = isMyTurn && gameState.phase === 'operations';
  const isSurfacing = isMyTurn && gameState.phase === 'surfacing';
  const isUpkeep = isMyTurn && gameState.phase === 'upkeep';

  const fuelCap = getFuelCap(viewerPlayer);
  const cargoCap = getCargoCap(viewerPlayer);
  const topCard = getTopDeckCard(viewerPlayer);
  const mechDef = MECH_BY_ID[viewerPlayer.mechId];
  const holdCost = getHoldFuelCost(viewerPlayer, gameState.holdUids.length);
  const freeHolds = getFreeHoldLimit(viewerPlayer);
  const availableBatteries = getAvailableBatteryTiles(viewerPlayer);
  const nextFuelUpgradeCost =
    viewerPlayer.fuelCapLevel < 3 ? UPGRADE_COSTS[viewerPlayer.fuelCapLevel] : null;
  const nextCargoUpgradeCost =
    viewerPlayer.cargoCapLevel < 3 ? UPGRADE_COSTS[viewerPlayer.cargoCapLevel] : null;

  const canUseTorso =
    isOps &&
    !viewerPlayer.torsoUsedThisTurn &&
    ((viewerPlayer.mechId === 'titan' && viewerPlayer.fuel >= 1) ||
      (viewerPlayer.mechId === 'strider' && viewerPlayer.fuel >= 1) ||
      (viewerPlayer.mechId === 'hauler' && viewerPlayer.floor >= 2) ||
      (viewerPlayer.mechId === 'vector' && viewerPlayer.fuel >= 2));

  const canUseWinch =
    isOps &&
    viewerPlayer.floor > 0 &&
    !viewerPlayer.freeMoveUpUsedThisTurn &&
    hasPermanent(viewerPlayer, 'free-move-up');

  const canMoveUp = isOps && gameState.pool.moves >= 1 && viewerPlayer.floor > 0;
  const canMoveDown =
    isOps &&
    gameState.pool.moves >= 1 &&
    viewerPlayer.floor < gameState.floors.length &&
    gameState.floors[viewerPlayer.floor].revealed;

  const canConvertFuelMove = isOps && viewerPlayer.fuel >= CGE_RULES.defaultMoveFuelCost;
  const canConvertFuelDrill = isOps && viewerPlayer.fuel >= CGE_RULES.defaultDrillFuelCost;
  const canOverdrive =
    isOps && !viewerPlayer.overdriveUsedThisTurn && viewerPlayer.fuel < fuelCap;

  const canDroneOrRemoteSell =
    isOps && (gameState.pool.remoteSells > 0 || viewerPlayer.dronesReady > 0);
  const canDroneBuy = isOps && viewerPlayer.dronesReady > 0;
  const canPaidSurfaceRepair =
    isSurfacing &&
    !gameState.pool.surfaceRepairedPaid &&
    viewerPlayer.credits >= CGE_RULES.surfacePaidRepairCost;
  const canUseShopRefresh = (isSurfacing || isOps) && viewerPlayer.shopRefreshReady;

  const handleShopBuyClick = (
    tier: 'basic' | 'advanced',
    card: DrillerCardInstance,
    viaDrone: boolean
  ) => {
    const def = getDrillerCardDef(card.defId);
    const needsBattery = tier === 'advanced' || Boolean(def.requiresBattery);
    if (needsBattery) {
      if (availableBatteries.length === 0) return;
      if (availableBatteries.length > 1) {
        setPendingBatteryBuy({
          tier,
          cardUid: card.uid,
          cardName: def.name,
          cost: def.cost,
          viaDrone,
        });
        return;
      }
      commitMove((s) => buyShopCard(s, tier, card.uid, viaDrone, availableBatteries[0].id));
      return;
    }
    commitMove((s) => buyShopCard(s, tier, card.uid, viaDrone));
  };

  // Contextual guidance prompt (Spirit Island / CoB style)
  const guidanceText = setupAnim.isAnimating
    ? `${setupAnim.currentLabel} (Press Space or Skip to start immediately)`
    : !isMyTurn
    ? `Waiting for ${activePlayer.name} (${activePlayer.isCorpBot ? 'MAYDAY Corp Bot running automated descent…' : 'taking turn…'})`
    : isOps
    ? viewerPlayer.floor === 0
      ? 'Operations on Surface: Play cards or convert Fuel (-3F Move / -4F Drill) to descend, or end Operations here to Surface & buy upgrades.'
      : `Operations on Floor ${viewerPlayer.floor}: Play cards for Fuel or Actions, convert Fuel (-3F Move / -4F Drill), click glowing Corridors / Ore / Barriers, or click the shaft to move.`
    : isSurfacing
    ? `Surfacing Phase: Fuel refilled & Drones recharged! Sell Storage Ore into escalating Market columns, discard hand cards for +${CGE_RULES.surfaceDiscardCardCredits} Cr, upgrade, Repair (${CGE_RULES.surfacePaidRepairCost} Cr), or buy Shop cards (Advanced requires 🔋).`
    : `Upkeep Phase: Click cards in your Hand to HOLD for next turn (${freeHolds} free, +1 Fuel per extra), then Confirm Upkeep to draw 3 cards.`;

  const drillsLeft = gameState.pool.drills;
  const movesLeft = gameState.pool.moves;
  const storageFull = viewerPlayer.cargo.length >= cargoCap;
  const phoneGuidanceText = setupAnim.isAnimating
    ? setupAnim.currentLabel
    : !isMyTurn
    ? `Waiting for ${activePlayer.name}…`
    : isOps
    ? viewerPlayer.floor === 0
      ? movesLeft > 0
        ? 'Surface: tap Down to descend into the mine.'
        : 'Surface: play a card or spend fuel for Moves, then go Down.'
      : drillsLeft > 0
      ? storageFull
        ? `Floor ${viewerPlayer.floor}: Storage full. Drill tunnels or barriers, or head Up to sell.`
        : `Floor ${viewerPlayer.floor}: tap glowing ore, tunnels or a barrier to drill.`
      : movesLeft > 0
      ? `Floor ${viewerPlayer.floor}: go Up or Down, or get Drills to dig.`
      : `Floor ${viewerPlayer.floor}: play cards or spend fuel for Moves and Drills.`
    : isSurfacing
    ? `Surfaced! Sell in Rig, buy in Shop, or discard cards for +${CGE_RULES.surfaceDiscardCardCredits} Cr.`
    : `Tap cards to hold (${freeHolds} free, then 1F each), then draw 3.`;

  const shownRailTab: RailTab =
    isPhone && phoneTab !== 'mine' && phoneTab !== 'rig' ? phoneTab : railTab;
  const phoneTabs: Array<{ id: PhoneTab; label: string; icon: React.ReactNode; count?: string }> = [
    { id: 'mine', label: 'Mine', icon: <Pickaxe size={14} /> },
    {
      id: 'rig',
      label: 'Rig',
      icon: <Package size={14} />,
      count: `${viewerPlayer.cargo.length}/${cargoCap}`,
    },
    { id: 'shop', label: 'Shop', icon: <ShoppingBag size={14} /> },
    { id: 'crew', label: 'Crew', icon: <Trophy size={14} /> },
    { id: 'log', label: 'Log', icon: <ScrollText size={14} /> },
  ];

  return (
    <div
      className={`app-shell dr-table-shell${isPhone ? ` dr-ptab-${phoneTab}` : ''}`}
      style={{ '--dr-tabletop-bg': `url(${DRILLERS_ASSETS.tabletopBg})` } as React.CSSProperties}
    >
      <SetupStageToast setup={setupAnim} />
      {/* === 1. RIVETED INDUSTRIAL TOP BAR === */}
      <header className="dr-industrial-topbar">
        <div className="dr-topbar-left">
          <div className="dr-brand-block">
            <Pickaxe size={16} color="#fbbf24" />
            <strong>DRILLERS</strong>
          </div>
          <span className="dr-round-pill">Round {gameState.round}</span>
          <span
            className="dr-active-pilot-pill"
            style={{ '--mech-color': activePlayer.color } as React.CSSProperties}
          >
            <MechIllustrationSvg
              mechId={activePlayer.mechId}
              isCorpBot={activePlayer.isCorpBot}
              size={20}
            />
            <span>{activePlayer.name}</span>
          </span>
        </div>

        <div className="dr-phase-track">
          <span className={`dr-phase-step ${gameState.phase === 'operations' ? 'active' : ''}`}>
            1. Operations
          </span>
          <span className={`dr-phase-step step-surf ${gameState.phase === 'surfacing' ? 'active' : ''}`}>
            2. Surfacing
          </span>
          <span className={`dr-phase-step step-upkeep ${gameState.phase === 'upkeep' ? 'active' : ''}`}>
            3. Upkeep
          </span>
        </div>

        <div className="dr-topbar-right">
          {gameState.endgameTriggeredBy && (
            <span className="dr-collapse-alert">
              <AlertTriangle size={13} /> {isPhone ? '' : 'COLLAPSE · '}
              {gameState.finalTurnsRemaining ?? 0} turns left
            </span>
          )}
          <span className="dr-supply-chip" title="Remaining Hull Damage cards in supply">
            <ShieldAlert size={13} color="#fb7185" />
            {isPhone ? '' : 'Dmg Supply: '}<strong>{gameState.damageSupply}</strong>
          </span>
          <GameMenu
            theme="industrial"
            lan={
              isLan && lan.roomId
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
                label: 'Operations Guide & Rules',
                icon: <BookOpen size={15} />,
                onClick: () => setShowRulesModal(true),
              },
            ]}
            onNewGame={handleExit}
            newGameLabel={isLan ? 'Leave room' : 'New game'}
            onBackHome={onBackHome}
          />
        </div>
      </header>

      {/* === 2. CONTEXTUAL ACTION GUIDANCE RIBBON === */}
      <div className={`dr-guidance-ribbon phase-${gameState.phase}`}>
        <div className="dr-guidance-text">
          <Sparkles size={15} className="dr-guidance-icon" />
          <span>{isPhone ? phoneGuidanceText : isTouch ? guidanceText.replace(/Click/g, 'Tap').replace(/click/g, 'tap') : guidanceText}</span>
        </div>
        {isMyTurn && (
          <div className="dr-guidance-cta">
            {isOps && (
              <button
                type="button"
                className="dr-btn-amber"
                onClick={() => commitMove((s) => finishOperations(s))}
              >
                {viewerPlayer.floor === 0
                  ? 'Enter Surfacing →'
                  : isPhone
                  ? 'End Ops →'
                  : 'End Ops → Upkeep'}
              </button>
            )}
            {isSurfacing && (
              <button
                type="button"
                className="dr-btn-amber"
                onClick={() => commitMove((s) => finishSurfacing(s))}
              >
                {isPhone ? 'Finish →' : 'Finish Surfacing → Upkeep'}
              </button>
            )}
            {isUpkeep && (
              <button
                type="button"
                className="dr-btn-amber"
                onClick={() => commitMove((s) => completeUpkeep(s))}
              >
                {isPhone ? (
                  <>
                    Hold {gameState.holdUids.length}{holdCost > 0 ? ` (-${holdCost}F)` : ''} &amp; Draw 3 →
                  </>
                ) : (
                  <>
                    Confirm Upkeep (Hold {gameState.holdUids.length}{holdCost > 0 ? `, -${holdCost}F` : ''}) &amp; Draw 3 →
                  </>
                )}
              </button>
            )}
          </div>
        )}
      </div>

      {isPhone && (
        <div className="dr-phone-tabs" role="tablist" aria-label="Table zones">
          {phoneTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={phoneTab === t.id}
              className={`dr-rail-tab ${phoneTab === t.id ? 'active' : ''}`}
              onClick={() => setPhoneTab(t.id)}
            >
              {t.icon} {t.label}
              {t.count && <span className="dr-tab-count">{t.count}</span>}
            </button>
          ))}
        </div>
      )}

      {/* === 3. HERO MINE BOARD + TABBED RIGHT COMMAND RAIL === */}
      <div className="dr-main-stage">
        <main className="dr-mine-viewport" ref={mineViewportRef}>
          <MineBoardView
            state={gameState}
            viewerPlayer={viewerPlayer}
            isOps={isOps}
            canMoveUp={canMoveUp}
            canMoveDown={canMoveDown}
            onMove={(dir) => commitMove((s) => moveMech(s, dir))}
            onDrillCorridor={(floorLevel, corridorId) =>
              commitMove((s) => drillCorridor(s, floorLevel, corridorId))
            }
            onBreakBarrier={(floorLevel) => commitMove((s) => breakBarrier(s, floorLevel))}
            onMineMineral={(floorLevel, idx) => commitMove((s) => mineMineral(s, floorLevel, idx))}
            setupAnim={setupAnim}
          />
        </main>

        {/* RIGHT TABBED RAIL (Spirit Island style focused side column) */}
        <aside
          className={`dr-right-rail ${setupAnim.waveClass('stands', 'slide')}`}
          style={setupAnim.itemStyle('stands', 1, 90)}
        >
          <div className="dr-rail-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={railTab === 'shop'}
              className={`dr-rail-tab ${railTab === 'shop' ? 'active' : ''}`}
              onClick={() => setRailTab('shop')}
            >
              <ShoppingBag size={13} /> Shop
              <span className="dr-tab-count">
                {gameState.basicShop.length + gameState.advancedShop.length}
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={railTab === 'crew'}
              className={`dr-rail-tab ${railTab === 'crew' ? 'active' : ''}`}
              onClick={() => setRailTab('crew')}
            >
              <Trophy size={13} /> Crew
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={railTab === 'log'}
              className={`dr-rail-tab ${railTab === 'log' ? 'active' : ''}`}
              onClick={() => setRailTab('log')}
            >
              <ScrollText size={13} /> Log
            </button>
          </div>

          <div className="dr-rail-body">
            {shownRailTab === 'shop' && (
              <div className="dr-shop-drawer">
                {isSurfacing ? (
                  <div className="dr-shop-status is-open">
                    Surfacing Open · <strong>{viewerPlayer.credits} Cr</strong> ·{' '}
                    <span className="dr-inline-bat">
                      <BatteryCharging size={12} /> {availableBatteries.length} Ready
                    </span>{' '}
                    · Action cards go to <strong>top of your deck</strong>!
                  </div>
                ) : canDroneBuy ? (
                  <div className="dr-shop-status is-drone">
                    <Radio size={13} /> Drone Ready ({viewerPlayer.dronesReady}): Buy remotely ·{' '}
                    <strong>{viewerPlayer.credits} Cr</strong> ·{' '}
                    <span className="dr-inline-bat">
                      <BatteryCharging size={12} /> {availableBatteries.length}
                    </span>
                  </div>
                ) : (
                  <div className="dr-shop-status">
                    Surface (or flip a Drone) to buy. Balance: <strong>{viewerPlayer.credits} Cr</strong> ·{' '}
                    <span className="dr-inline-bat">
                      <BatteryCharging size={12} /> {availableBatteries.length}
                    </span>
                  </div>
                )}

                {/* 1/Game Shop Refresh Tile */}
                <div className={`dr-refresh-tile-bar ${viewerPlayer.shopRefreshReady ? 'is-ready' : 'is-used'}`}>
                  <div className="dr-refresh-tile-info">
                    <RefreshCw size={12} />
                    <span>
                      {viewerPlayer.shopRefreshReady
                        ? `Shop Refresh Tile Ready (+${CGE_RULES.unusedShopRefreshVP} VP if unused)`
                        : 'Shop Refresh Tile Used'}
                    </span>
                  </div>
                  {viewerPlayer.shopRefreshReady && (
                    <div className="dr-refresh-tile-btns">
                      <button
                        type="button"
                        className="dr-btn-mini"
                        disabled={!canUseShopRefresh}
                        title="Flip your 1/game Shop Refresh Tile to replace all Basic Shop cards"
                        onClick={() => commitMove((s) => useShopRefreshTile(s, 'basic'))}
                      >
                        Refresh Basic
                      </button>
                      <button
                        type="button"
                        className="dr-btn-mini"
                        disabled={!canUseShopRefresh}
                        title="Flip your 1/game Shop Refresh Tile to replace all Advanced Shop cards"
                        onClick={() => commitMove((s) => useShopRefreshTile(s, 'advanced'))}
                      >
                        Refresh Adv
                      </button>
                    </div>
                  )}
                </div>

                <div className="dr-shop-group-head">
                  <span className="dr-shop-head-with-back">
                    <CardBackImg tier="basic" className="dr-shop-back-thumb" />
                    BASIC SHOP ({gameState.basicShop.length})
                  </span>
                  <small>Deck: {gameState.basicDeck.length}</small>
                </div>
                <div className="dr-shop-cards-grid">
                  {gameState.basicShop.map((c) => {
                    const def = getDrillerCardDef(c.defId);
                    const needsBat = Boolean(def.requiresBattery);
                    const canBuy =
                      (isSurfacing || canDroneBuy) &&
                      viewerPlayer.credits >= def.cost &&
                      (!needsBat || availableBatteries.length > 0);
                    const label =
                      needsBat && availableBatteries.length === 0
                        ? `Need 🔋 (${def.cost} Cr)`
                        : isSurfacing
                        ? `Buy (${def.cost} Cr${needsBat ? ' + 🔋' : ''})`
                        : `Drone (${def.cost} Cr${needsBat ? ' + 🔋' : ''})`;
                    return (
                      <DrillerCardView
                        key={c.uid}
                        instance={c}
                        mode="shop"
                        canBuy={canBuy}
                        buyLabel={label}
                        onBuy={() => handleShopBuyClick('basic', c, !isSurfacing)}
                        onInspect={(d) => setZoomedCard(d)}
                      />
                    );
                  })}
                </div>

                <div className="dr-shop-group-head" style={{ marginTop: 12 }}>
                  <span className="dr-shop-head-with-back">
                    <CardBackImg tier="advanced" className="dr-shop-back-thumb" />
                    ADVANCED SHOP ({gameState.advancedShop.length}/{gameState.advancedShopExpanded ? 5 : 3})
                  </span>
                  <small>
                    🔋 Req · {gameState.advancedShopExpanded ? `Deck ${gameState.advancedDeck.length}` : 'F4 unlocks +2'}
                  </small>
                </div>
                <div className="dr-shop-cards-grid">
                  {gameState.advancedShop.map((c) => {
                    const def = getDrillerCardDef(c.defId);
                    const hasBat = availableBatteries.length > 0;
                    const canBuy =
                      (isSurfacing || canDroneBuy) && viewerPlayer.credits >= def.cost && hasBat;
                    const label = !hasBat
                      ? `Need 🔋 (${def.cost} Cr)`
                      : isSurfacing
                      ? `Buy (${def.cost} Cr + 🔋)`
                      : `Drone (${def.cost} Cr + 🔋)`;
                    return (
                      <DrillerCardView
                        key={c.uid}
                        instance={c}
                        mode="shop"
                        canBuy={canBuy}
                        buyLabel={label}
                        onBuy={() => handleShopBuyClick('advanced', c, !isSurfacing)}
                        onInspect={(d) => setZoomedCard(d)}
                      />
                    );
                  })}
                </div>
              </div>
            )}

            {shownRailTab === 'crew' && (
              <div className="dr-crew-drawer">
                <div className="dr-shop-group-head">
                  <span>ACTIVE RIGS &amp; PROGRESS</span>
                  <small>Goal: {gameState.settings.progressTrackLength} tiles</small>
                </div>
                <div className="dr-crew-cards-list">
                  {gameState.players.map((p) => {
                    const usage = getProgressUsage(p);
                    const pct = Math.min(100, (usage / gameState.settings.progressTrackLength) * 100);
                    return (
                      <div
                        key={p.id}
                        className={`dr-crew-panel ${p.id === activePlayer.id ? 'is-turn' : ''}`}
                        style={{ '--mech-color': p.color } as React.CSSProperties}
                      >
                        <div className="dr-crew-panel-top">
                          <MechIllustrationSvg
                            mechId={p.mechId}
                            isCorpBot={p.isCorpBot}
                            size={38}
                          />
                          <div className="dr-crew-panel-meta">
                            <strong>{p.name}</strong>
                            <span>
                              {p.floor === 0 ? 'Surface' : `Floor ${p.floor}`} ·{' '}
                              {p.isCorpBot ? `${p.botMineralsVP} mineral VP` : `${p.credits} Cr`}
                            </span>
                          </div>
                          <span className="dr-crew-track-num">
                            {usage}/{gameState.settings.progressTrackLength}
                          </span>
                        </div>
                        <div className="dr-mini-progress-bar">
                          <div style={{ width: `${pct}%`, background: p.color }} />
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="dr-shop-group-head" style={{ marginTop: 14 }}>
                  <span>EXPEDITION MILESTONES</span>
                  <small>+3 to +6 VP</small>
                </div>
                <div className="dr-milestones-drawer-list">
                  {MILESTONES.map((def) => {
                    const ms = gameState.milestones.find((m) => m.id === def.id);
                    const claimer = ms?.claimedByPlayerId
                      ? gameState.players.find((p) => p.id === ms.claimedByPlayerId)
                      : null;
                    return (
                      <div key={def.id} className={`dr-ms-plaque ${claimer ? 'is-claimed' : ''}`}>
                        <div className="dr-ms-plaque-head">
                          <Trophy size={14} color={claimer ? claimer.color : '#fbbf24'} />
                          <strong>{def.name}</strong>
                          <span className="dr-vp-medallion">+{def.vp} VP</span>
                        </div>
                        <p>{def.description}</p>
                        {claimer && (
                          <div className="dr-ms-claimer" style={{ color: claimer.color }}>
                            Claimed by {claimer.name}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {shownRailTab === 'log' && (
              <div className="dr-log-drawer">
                {gameState.log.map((entry) => (
                  <div key={entry.id} className={`log-item dr-log-${entry.category}`}>
                    <span className="dr-log-turn">T{entry.turn}</span>{' '}
                    <strong>{entry.playerName}:</strong> {entry.text}
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* === 4. TACTILE BOTTOM MECH TABLEAU DOCK (Spirit Island inspired) === */}
      <footer className="dr-tableau-dock">
        {/* LEFT COLUMN: MECH IDENTITY, FUEL GAUGE, CARGO, PROGRESS TRACK, DRONES */}
        <section
          className={`dr-tableau-console ${setupAnim.waveClass('stands', 'slide')}`}
          style={setupAnim.itemStyle('stands', 2, 90)}
        >
          <div className="dr-console-identity">
            <div className="dr-portrait-frame" style={{ borderColor: mechDef.color }}>
              <MechIllustrationSvg mechId={viewerPlayer.mechId} size={46} />
            </div>
            <div className="dr-identity-info">
              <div className="dr-identity-title">
                <strong style={{ color: mechDef.color }}>{mechDef.name}</strong>
                <span>{viewerPlayer.name}</span>
              </div>
              {/* Analog LED Fuel Bar */}
              <div className="dr-fuel-meter" title={`Fuel Tank: ${viewerPlayer.fuel} / ${fuelCap}`}>
                <Fuel size={13} color="#fb923c" />
                <div className="dr-fuel-bar-track">
                  {Array.from({ length: fuelCap }).map((_, i) => (
                    <span
                      key={i}
                      className={`dr-fuel-cell ${i < viewerPlayer.fuel ? 'lit' : ''}`}
                    />
                  ))}
                </div>
                <strong>{viewerPlayer.fuel}/{fuelCap}</strong>
              </div>
            </div>
          </div>

          {/* Crisp Resource & Pool Counter Strip */}
          <div className="dr-pool-counters">
            <span className="dr-counter c-cr">
              <CreditTokenImg size={16} /> <strong>{viewerPlayer.credits}</strong> Cr
            </span>
            <span className="dr-counter c-mv">
              <ArrowDown size={13} /> <strong>{isMyTurn ? gameState.pool.moves : 0}</strong> Move
            </span>
            <span className="dr-counter c-dr">
              <Pickaxe size={13} /> <strong>{isMyTurn ? gameState.pool.drills : 0}</strong> Drill
            </span>
            <div className="dr-drone-bay" title="Ready Logistics Drones (recharge on Surface)">
              {Array.from({ length: viewerPlayer.dronesMax }).map((_, i) => (
                <DroneTokenSvg key={i} ready={i < viewerPlayer.dronesReady} size={22} />
              ))}
            </div>
          </div>

          {/* Segmented Progress Track (Tiles + Batteries left -> right, Overflow right -> left) */}
          <div className="dr-track-block">
            <div className="dr-track-head">
              <span>PROGRESS TRACK</span>
              <span className="dr-track-meta">
                {viewerPlayer.progressTiles.length} {viewerPlayer.progressTiles.length === 1 ? 'Tile' : 'Tiles'}
                {viewerPlayer.overflow.length > 0 && ` + ${viewerPlayer.overflow.length} Ov`} /{' '}
                {gameState.settings.progressTrackLength}
                <em className="dr-bat-count-pill" title="Charged Battery Progress Tiles ready to flip for Advanced Shop">
                  <BatteryCharging size={10} /> {availableBatteries.length}
                </em>
              </span>
            </div>
            <div className="dr-track-bar">
              {Array.from({ length: gameState.settings.progressTrackLength }).map((_, i) => {
                const tile = viewerPlayer.progressTiles[i];
                const ovIdx =
                  i - (gameState.settings.progressTrackLength - viewerPlayer.overflow.length);
                const ovMin = ovIdx >= 0 ? viewerPlayer.overflow[ovIdx] : null;
                const effectiveVp = tile
                  ? Math.max(0, tile.vp - (tile.exhausted ? CGE_RULES.batteryExhaustVpPenalty : 0))
                  : 0;
                return (
                  <div
                    key={i}
                    className={`dr-track-cell ${
                      tile
                        ? `has-tile ${tile.hasBattery ? (tile.exhausted ? 'is-bat-spent' : 'is-bat-ready') : ''}`
                        : ovMin
                        ? 'has-overflow'
                        : ''
                    }`}
                    title={
                      tile
                        ? `${tile.name} (+${effectiveVp} VP${
                            tile.hasBattery
                              ? tile.exhausted
                                ? `, Battery flipped: -${CGE_RULES.batteryExhaustVpPenalty} VP`
                                : ', Charged Battery ready for Advanced Shop'
                              : ''
                          })`
                        : ovMin
                        ? `Overflow ${MINERAL_INFO[ovMin].name} (+${MINERAL_INFO[ovMin].vp} VP, shortens Progress Track!)`
                        : 'Open slot'
                    }
                  >
                    {tile ? (
                      <span className="dr-track-tile-inner">
                        <span>+{effectiveVp}</span>
                        {tile.hasBattery &&
                          (tile.exhausted ? (
                            <Battery size={9} className="dr-bat-icon spent" />
                          ) : (
                            <BatteryCharging size={9} className="dr-bat-icon ready" />
                          ))}
                      </span>
                    ) : ovMin ? (
                      <MineralGemSvg mineral={ovMin} size={14} />
                    ) : (
                      ''
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Storage (Cargo), Overflow & Escalating Mineral Market Columns */}
          <div className="dr-storage-market-panel">
            <div className="dr-cargo-strip">
              <span className="dr-cargo-title">
                <Package size={12} /> Storage ({viewerPlayer.cargo.length}/{cargoCap})
              </span>
              <div className="dr-cargo-slots">
                {viewerPlayer.cargo.length === 0 ? (
                  <span className="dr-cargo-empty">Empty</span>
                ) : (
                  viewerPlayer.cargo.map((m, idx) => {
                    const canSell = isSurfacing || canDroneOrRemoteSell;
                    const sellPrice = getMineralSellPrice(viewerPlayer, m);
                    const colFull =
                      (viewerPlayer.market?.[m] ?? 0) >= MINERAL_INFO[m].marketSlots.length;
                    return (
                      <button
                        key={`c-${m}-${idx}`}
                        type="button"
                        disabled={!canSell}
                        className={`dr-cargo-chip ${canSell ? 'is-sellable' : ''}`}
                        title={
                          canSell
                            ? `Sell ${MINERAL_INFO[m].name} for +${sellPrice} Cr${colFull ? ' (column full → Overflow!)' : ''}${!isSurfacing ? ' (via Drone/Chute)' : ''}`
                            : `${MINERAL_INFO[m].name} (next price: ${sellPrice} Cr)`
                        }
                        onClick={() => commitMove((s) => sellMineral(s, idx, false, !isSurfacing))}
                      >
                        <MineralGemSvg mineral={m} size={isPhone ? 20 : 15} />
                        <span>
                          {isPhone
                            ? `${canSell ? 'Sell ' : ''}${MINERAL_INFO[m].name} +${sellPrice} Cr${colFull ? ' → Overflow' : ''}`
                            : MINERAL_INFO[m].short}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>

              {viewerPlayer.overflow.length > 0 && (
                <div className="dr-overflow-inline" title="Overflow minerals sit on the right of your Progress Track and score VP at endgame">
                  <span className="dr-ov-label">Ov ({viewerPlayer.overflow.length}):</span>
                  {viewerPlayer.overflow.map((m, idx) => (
                    <span key={`o-${m}-${idx}`} className="dr-cargo-chip is-overflow">
                      <MineralGemSvg mineral={m} size={13} />
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Escalating Mineral Market Columns */}
            <div className="dr-market-strip" title="Your personal Escalating Mineral Market (filling a column pushes further sales into Overflow)">
              {MINERAL_ORDER.map((m) => {
                const info = MINERAL_INFO[m];
                const filled = viewerPlayer.market?.[m] ?? 0;
                const bonus = hasPermanent(viewerPlayer, 'sell-bonus-1') ? 1 : 0;
                const full = filled >= info.marketSlots.length;
                return (
                  <div
                    key={m}
                    className={`dr-market-col ${full ? 'is-full' : ''}`}
                    style={{ '--gem-color': info.color } as React.CSSProperties}
                    title={`${info.name} Market (${filled}/${info.marketSlots.length} filled) · Next: ${getMineralSellPrice(viewerPlayer, m)} Cr · Overflow: ${info.overflowCredits + bonus} Cr`}
                  >
                    <MineralGemSvg mineral={m} size={13} />
                    {isPhone && <span className="dr-mcol-name">{info.name}</span>}
                    <div className="dr-market-col-pips">
                      {info.marketSlots.map((val, sIdx) => (
                        <span
                          key={sIdx}
                          className={`dr-mcol-slot ${
                            sIdx < filled ? 'filled' : sIdx === filled ? 'next' : ''
                          }`}
                        >
                          {val + bonus}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {isPhone && phoneTab === 'rig' && (
            <div className="dr-phone-rig-notes">
              {viewerPlayer.permanents.map((p) => {
                const d = getDrillerCardDef(p.defId);
                return (
                  <button
                    key={p.uid}
                    type="button"
                    className="dr-rig-pill"
                    onClick={() => setZoomedCard(d)}
                  >
                    <Sparkles size={12} /> {d.name}
                  </button>
                );
              })}
              <p>
                <strong>{mechDef.torsoTitle}:</strong> {mechDef.torsoDescription}
              </p>
              <p>
                <strong>Overdrive (1/turn):</strong> draw 1 Damage (-2 VP, {gameState.damageSupply} left) for +
                {CGE_RULES.overdriveFuelGain} Fuel.
              </p>
              <p>
                <strong>Drones ({viewerPlayer.dronesReady} ready):</strong> sell ore or buy one shop card from
                underground. Recharged on the Surface.
              </p>
              <p>
                <strong>Market:</strong> each sale fills a slot. Once a column is full, extra ore goes to
                Overflow on your Progress Track.
              </p>
            </div>
          )}

          {/* Console Action Buttons */}
          <div className="dr-console-btns">
            {isOps && (
              <>
                {isPhone && movesLeft > 0 && (
                  <>
                    <button
                      type="button"
                      className="dr-elev-btn"
                      disabled={!canMoveUp}
                      onClick={() => commitMove((s) => moveMech(s, 'up'))}
                    >
                      <ArrowUp size={14} /> Up
                    </button>
                    <button
                      type="button"
                      className="dr-elev-btn"
                      disabled={!canMoveDown}
                      onClick={() => commitMove((s) => moveMech(s, 'down'))}
                    >
                      <ArrowDown size={14} /> Down
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className="dr-btn-steel"
                  disabled={!canUseTorso}
                  title={mechDef.torsoDescription}
                  onClick={() => commitMove((s) => activateMechTorso(s))}
                >
                  <Cpu size={12} /> {mechDef.torsoTitle.split(' (')[0]}
                </button>
                <button
                  type="button"
                  className="dr-btn-steel"
                  disabled={!canConvertFuelMove}
                  title={`Default Mech Function: Spend ${CGE_RULES.defaultMoveFuelCost} Fuel for +1 Move`}
                  onClick={() => commitMove((s) => convertFuelToMove(s))}
                >
                  <Fuel size={11} />{' '}
                  {isPhone
                    ? `+1 Move (-${CGE_RULES.defaultMoveFuelCost}F)`
                    : `-${CGE_RULES.defaultMoveFuelCost}F → +1M`}
                </button>
                <button
                  type="button"
                  className="dr-btn-steel"
                  disabled={!canConvertFuelDrill}
                  title={`Default Mech Function: Spend ${CGE_RULES.defaultDrillFuelCost} Fuel for +1 Drill`}
                  onClick={() => commitMove((s) => convertFuelToDrill(s))}
                >
                  <Pickaxe size={11} />{' '}
                  {isPhone
                    ? `+1 Drill (-${CGE_RULES.defaultDrillFuelCost}F)`
                    : `-${CGE_RULES.defaultDrillFuelCost}F → +1D`}
                </button>
                {hasPermanent(viewerPlayer, 'free-move-up') && (
                  <button
                    type="button"
                    className="dr-btn-steel"
                    disabled={!canUseWinch}
                    onClick={() => commitMove((s) => activateFreeMoveUp(s))}
                  >
                    <ArrowUp size={12} /> Winch Up
                  </button>
                )}
                <button
                  type="button"
                  className="dr-btn-hazard"
                  disabled={!canOverdrive}
                  title={
                    viewerPlayer.overdriveUsedThisTurn
                      ? 'Reactor Overdrive already used this turn (1/turn)'
                      : `Reactor Overdrive (1/turn): Draw 1 Damage (-2 VP) from Damage Supply (${gameState.damageSupply} left) to gain +${CGE_RULES.overdriveFuelGain} Fuel`
                  }
                  onClick={() => commitMove((s) => takeEmergencyDamage(s))}
                >
                  <Flame size={12} />{' '}
                  {viewerPlayer.overdriveUsedThisTurn
                    ? 'Overdrive Used'
                    : `Overdrive (+${CGE_RULES.overdriveFuelGain}F)`}
                </button>
                {gameState.pool.repairs > 0 && (
                  <button
                    type="button"
                    className="dr-btn-steel"
                    onClick={() => setShowRepairModal('free')}
                  >
                    <Wrench size={12} /> Repair ({gameState.pool.repairs})
                  </button>
                )}
              </>
            )}

            {isSurfacing && (
              <>
                <button
                  type="button"
                  className="dr-btn-amber"
                  disabled={viewerPlayer.cargo.length === 0}
                  onClick={() => commitMove((s) => sellAllMineralsOnSurface(s))}
                >
                  <Coins size={12} /> Sell All Storage
                </button>
                <button
                  type="button"
                  className="dr-btn-steel"
                  disabled={nextFuelUpgradeCost === null || viewerPlayer.credits < nextFuelUpgradeCost}
                  onClick={() => commitMove((s) => upgradeMechGauge(s, 'fuel'))}
                >
                  <Fuel size={12} /> {nextFuelUpgradeCost ? `Fuel+ (${nextFuelUpgradeCost}Cr)` : 'Fuel MAX'}
                </button>
                <button
                  type="button"
                  className="dr-btn-steel"
                  disabled={nextCargoUpgradeCost === null || viewerPlayer.credits < nextCargoUpgradeCost}
                  onClick={() => commitMove((s) => upgradeMechGauge(s, 'cargo'))}
                >
                  <Package size={12} /> {nextCargoUpgradeCost ? `Storage+ (${nextCargoUpgradeCost}Cr)` : 'Storage MAX'}
                </button>
                {(gameState.pool.repairs > 0 || !gameState.pool.surfaceRepairedPaid) && (
                  <button
                    type="button"
                    className="dr-btn-steel"
                    disabled={gameState.pool.repairs === 0 && !canPaidSurfaceRepair}
                    title={
                      gameState.pool.repairs > 0
                        ? 'Use free Repair charge (repairing from Hand draws 1 replacement!)'
                        : `Surface Paid Repair (${CGE_RULES.surfacePaidRepairCost} Cr, 1/Surfacing; repairing from Hand draws 1 replacement!)`
                    }
                    onClick={() =>
                      setShowRepairModal(gameState.pool.repairs > 0 ? 'free' : 'paid')
                    }
                  >
                    <Wrench size={12} />{' '}
                    {gameState.pool.repairs > 0
                      ? `Free Repair (${gameState.pool.repairs})`
                      : `Repair (${CGE_RULES.surfacePaidRepairCost}Cr)`}
                  </button>
                )}
              </>
            )}

            {!isPhone && viewerPlayer.permanents.length > 0 && (
              <div className="dr-installed-rigs">
                {viewerPlayer.permanents.map((p) => {
                  const d = getDrillerCardDef(p.defId);
                  return (
                    <button
                      key={p.uid}
                      type="button"
                      className="dr-rig-pill"
                      onClick={() => setZoomedCard(d)}
                      title={d.description}
                    >
                      <Sparkles size={10} /> {d.name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* RIGHT COLUMN: FANNED HAND DOCK + PHYSICAL FUTURE SIGHT CARD STAND */}
        <section className="dr-tableau-cards">
          <div className="dr-hand-shelf">
            <div className="dr-shelf-header">
              <span className="dr-shelf-title">
                HAND ({viewerPlayer.hand.length})
                {isUpkeep ? (
                  <em> · {isTouch ? 'Tap' : 'Click'} cards to HOLD ({freeHolds} free, +1 Fuel per extra)</em>
                ) : isSurfacing && viewerPlayer.hand.length > 0 ? (
                  <span className="dr-shelf-hint">
                    {' '}· Discard cards for +{CGE_RULES.surfaceDiscardCardCredits} Cr each
                  </span>
                ) : isOps && viewerPlayer.hand.length > 0 ? (
                  <span className="dr-shelf-hint"> · Burn for Fuel or Play Action</span>
                ) : null}
              </span>
              {isPhone ? (
                <span className="dr-shelf-piles">
                  <button
                    type="button"
                    className="dr-phone-pile-btn is-next"
                    disabled={!topCard}
                    aria-label={topCard ? `Inspect top of deck: ${getDrillerCardDef(topCard.defId).name}` : 'Deck empty'}
                    onClick={() => topCard && setZoomedCard(getDrillerCardDef(topCard.defId))}
                  >
                    <Eye size={13} />
                    <span>
                      {topCard
                        ? `Next: ${getDrillerCardDef(topCard.defId).name} (${viewerPlayer.deck.length})`
                        : 'Deck empty'}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="dr-phone-pile-btn"
                    aria-label="View played and discarded cards"
                    onClick={() => setShowPilesModal(true)}
                  >
                    <Layers size={13} />
                    <span>Used {viewerPlayer.played.length + viewerPlayer.discard.length}</span>
                  </button>
                </span>
              ) : (
              <span className="dr-shelf-piles">
                <Layers size={12} /> Deck {viewerPlayer.deck.length} · Play {viewerPlayer.played.length} · Disc {viewerPlayer.discard.length}
              </span>
              )}
            </div>

            {(() => {
              const total = viewerPlayer.hand.length;
              const topDiscardOrPlayed =
                viewerPlayer.played[viewerPlayer.played.length - 1] ??
                viewerPlayer.discard[viewerPlayer.discard.length - 1] ??
                null;
              const topDiscardDef = topDiscardOrPlayed
                ? getDrillerCardDef(topDiscardOrPlayed.defId)
                : null;
              const topDeckDef = topCard ? getDrillerCardDef(topCard.defId) : null;

              const isCardPlayable = (card: DrillerCardInstance) => {
                if (isUpkeep || isSurfacing) return true;
                if (!isOps) return false;
                const def = getDrillerCardDef(card.defId);
                if (def.effect.overflowMineralCost) {
                  return viewerPlayer.cargo.length > 0 || def.burnFuel > 0;
                }
                return viewerPlayer.fuel >= def.fuelCost || (def.burnFuel > 0 && def.fuelCost > 0);
              };

              return (
                <div className="dr-hand-dock">
                  {/* Left Flanking Draw Deck Stack Badge */}
                  <button
                    type="button"
                    className={`dr-pile-stack pile-deck ${viewerPlayer.deck.length === 0 ? 'is-empty' : ''} ${setupAnim.waveClass('stands', 'slide')}`}
                    style={setupAnim.itemStyle('stands', 3, 80)}
                    onClick={() => {
                      if (topDeckDef) setZoomedCard(topDeckDef);
                    }}
                    title={
                      topDeckDef
                        ? `Draw Deck (${viewerPlayer.deck.length} cards) · Top visible: ${topDeckDef.name} — click to inspect`
                        : `Draw Deck empty — reshuffles ${viewerPlayer.discard.length} discard cards on next draw`
                    }
                  >
                    <div className="dr-pile-plate">
                      {viewerPlayer.deck.length > 0 ? (
                        <div className="dr-pile-art-thumb">
                          <CardBackImg tier="basic" className="dr-pile-cardback-img" />
                          <span className="dr-pile-thumb-count">{viewerPlayer.deck.length}</span>
                        </div>
                      ) : (
                        <>
                          <div className="dr-pile-hazard-bar" aria-hidden="true" />
                          <Layers size={18} className="dr-pile-icon" />
                          <span className="dr-pile-big-num">0</span>
                        </>
                      )}
                    </div>
                    <span className="dr-pile-label">DECK</span>
                  </button>

                  {/* Center Symmetrical Fanned Hand (shared hub CardHandFan) */}
                  <CardHandFan
                    className={`dr-hand-fan ${total === 0 ? 'is-empty' : ''}`}
                    ariaLabel="Hand"
                    items={viewerPlayer.hand}
                    getKey={(card) => card.uid}
                    maxStepDeg={2.4}
                    arcDepth={1.4}
                    overlapPx={total > 4 ? -28 : total === 4 ? -22 : total === 3 ? -16 : undefined}
                    isSelected={(card) => isUpkeep && gameState.holdUids.includes(card.uid)}
                    isPlayable={isCardPlayable}
                    isDim={(card) => !isCardPlayable(card)}
                    getSlotClassName={() => setupAnim.waveClass('hand', 'deal')}
                    getSlotStyle={(_, idx) => setupAnim.itemStyle('hand', idx, 75)}
                    getCardClassName={(card) => {
                      const def = getDrillerCardDef(card.defId);
                      const isHeld = isUpkeep && gameState.holdUids.includes(card.uid);
                      return `dr-fan-card kind-${def.kind}${isHeld ? ' is-held' : ''}`;
                    }}
                    empty={
                      <div className="dr-empty-shelf">
                        {isUpkeep
                          ? `No cards left in Hand — ${isTouch ? 'tap' : 'click'} Confirm Upkeep above to draw 3 cards.`
                          : 'All cards played — finish actions above or advance to the next phase.'}
                      </div>
                    }
                    renderItem={(card) => {
                      const def = getDrillerCardDef(card.defId);
                      const isHeld = isUpkeep && gameState.holdUids.includes(card.uid);
                      const canPlayEff =
                        isOps &&
                        (def.effect.overflowMineralCost
                          ? viewerPlayer.cargo.length > 0
                          : viewerPlayer.fuel >= def.fuelCost);
                      const canBurn =
                        isOps &&
                        def.burnFuel > 0 &&
                        (def.fuelCost > 0 || Boolean(def.effect.overflowMineralCost));

                      return (
                        <DrillerCardView
                          instance={card}
                          mode="hand"
                          canBurn={canBurn}
                          canPlay={canPlayEff}
                          canSurfaceDiscard={isSurfacing}
                          isHeld={isHeld}
                          isUpkeepHoldable={isUpkeep}
                          onBurn={() => commitMove((s) => playCardForFuel(s, card.uid))}
                          onPlay={() => {
                            if (def.effect.overflowMineralCost) {
                              if (viewerPlayer.cargo.length > 1) {
                                setPendingOverflowCard({ cardUid: card.uid, cardName: def.name });
                              } else {
                                commitMove((s) => playCardForEffect(s, card.uid, 0));
                              }
                            } else {
                              commitMove((s) => playCardForEffect(s, card.uid));
                            }
                          }}
                          onSurfaceDiscard={() =>
                            commitMove((s) => discardHandCardForCredits(s, card.uid))
                          }
                          onToggleHold={() => commitMove((s) => toggleHoldCard(s, card.uid))}
                          onInspect={(d) => setZoomedCard(d)}
                        />
                      );
                    }}
                  />

                  {/* Right Flanking Discard & Played Stack Badge */}
                  <button
                    type="button"
                    className={`dr-pile-stack pile-discard ${
                      viewerPlayer.discard.length + viewerPlayer.played.length === 0 ? 'is-empty' : ''
                    } ${setupAnim.waveClass('stands', 'slide')}`}
                    style={setupAnim.itemStyle('stands', 4, 80)}
                    onClick={() => setShowPilesModal(true)}
                    title={`Discard (${viewerPlayer.discard.length}) & Played This Turn (${viewerPlayer.played.length}) — click to inspect`}
                  >
                    {viewerPlayer.played.length > 0 && (
                      <span className="dr-pile-played-chip" title="Cards played this turn">
                        +{viewerPlayer.played.length}
                      </span>
                    )}
                    <div className="dr-pile-plate">
                      {topDiscardDef ? (
                        <div className="dr-pile-art-thumb">
                          <CardArtworkSvg def={topDiscardDef} />
                          <span className="dr-pile-thumb-count">{viewerPlayer.discard.length}</span>
                        </div>
                      ) : (
                        <>
                          <RotateCcw size={16} className="dr-pile-icon" />
                          <span className="dr-pile-big-num">0</span>
                        </>
                      )}
                    </div>
                    <span className="dr-pile-label">DISCARD</span>
                  </button>
                </div>
              );
            })()}
          </div>

          {/* PHYSICAL FUTURE SIGHT CARD STAND */}
          <div
            className={`dr-future-stand ${setupAnim.waveClass('stands', 'drop')}`}
            style={setupAnim.itemStyle('stands', 0, 90)}
          >
            <div className="dr-stand-plaque">
              <Eye size={12} /> FUTURE SIGHT · TOP OF DECK
            </div>
            {topCard ? (
              <DrillerCardView
                instance={topCard}
                mode="future"
                onInspect={(d) => setZoomedCard(d)}
              />
            ) : (
              <div className="dr-stand-empty">
                <Layers size={22} opacity={0.5} />
                <span>Deck empty</span>
                <small>Reshuffles {viewerPlayer.discard.length} discard on next draw</small>
              </div>
            )}
          </div>
        </section>
      </footer>

      {/* === CARD ZOOM INSPECTOR MODAL (Spirit Island CardReader style) === */}
      {zoomedCard && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Inspect ${zoomedCard.name}`}
          onClick={() => setZoomedCard(null)}
        >
          <div className="modal-card dr-zoom-modal" onClick={(e) => e.stopPropagation()}>
            <div className="dr-modal-head">
              <div>
                <h2 className="modal-title">{zoomedCard.name}</h2>
                <p className="modal-subtitle">
                  {zoomedCard.kind === 'permanent'
                    ? 'Permanent Mech Rig Upgrade'
                    : zoomedCard.kind === 'damage'
                    ? 'Hull Damage Hazard Card'
                    : zoomedCard.tier === 'advanced'
                    ? 'Advanced Action Card (→ Top of Deck)'
                    : zoomedCard.tier === 'basic'
                    ? 'Basic Action Card (→ Top of Deck)'
                    : 'Starter Mech Card'}
                </p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                aria-label="Close card inspector"
                onClick={() => setZoomedCard(null)}
              >
                <X size={16} />
              </button>
            </div>
            <div className="dr-zoom-art">
              <CardArtworkSvg def={zoomedCard} />
            </div>
            <div className="dr-zoom-stats">
              {zoomedCard.tier !== 'none' && (
                <span>
                  Shop Cost: <strong>{zoomedCard.cost} Cr{zoomedCard.requiresBattery ? ' + 1 🔋' : ''}</strong>
                </span>
              )}
              {zoomedCard.burnFuel > 0 && <span>Burn Value: <strong>+{zoomedCard.burnFuel} Fuel</strong></span>}
              {zoomedCard.fuelCost > 0 && <span>Activation Cost: <strong>{zoomedCard.fuelCost} Fuel</strong></span>}
              {zoomedCard.effect.overflowMineralCost && (
                <span>Activation Cost: <strong>1 Storage Mineral → Overflow</strong></span>
              )}
              <span>End-Game VP: <strong>{zoomedCard.vp > 0 ? `+${zoomedCard.vp}` : zoomedCard.vp}</strong></span>
            </div>
            <p className="dr-zoom-desc">{zoomedCard.description}</p>
          </div>
        </div>
      )}

      {/* === DISCARD & PLAYED PILES MODAL === */}
      {showPilesModal && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Deck and Discard Piles"
          onClick={() => setShowPilesModal(false)}
        >
          <div className="modal-card" style={{ maxWidth: 780 }} onClick={(e) => e.stopPropagation()}>
            <div className="dr-modal-head">
              <div>
                <h2 className="modal-title">
                  {viewerPlayer.name === 'You' ? 'Your' : `${viewerPlayer.name}'s`} Deck &amp; Discard Piles
                </h2>
                <p className="modal-subtitle">
                  Draw Deck: {viewerPlayer.deck.length} cards (top card visible on Future Sight stand) · Played:{' '}
                  {viewerPlayer.played.length} · Discard: {viewerPlayer.discard.length}
                </p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                aria-label="Close deck and discard piles"
                onClick={() => setShowPilesModal(false)}
              >
                <X size={16} />
              </button>
            </div>

            {viewerPlayer.played.length > 0 && (
              <div style={{ marginTop: 12 }}>
                <h4 className="dr-heading">Played This Turn ({viewerPlayer.played.length})</h4>
                <div className="dr-repair-grid">
                  {viewerPlayer.played.map((c) => (
                    <DrillerCardView
                      key={c.uid}
                      instance={c}
                      mode="repair"
                      onPickRepair={() => setZoomedCard(getDrillerCardDef(c.defId))}
                    />
                  ))}
                </div>
              </div>
            )}

            <div style={{ marginTop: 14 }}>
              <h4 className="dr-heading">Discard Pile ({viewerPlayer.discard.length})</h4>
              {viewerPlayer.discard.length === 0 ? (
                <p className="modal-subtitle" style={{ marginTop: 6 }}>
                  Discard pile is currently empty.
                </p>
              ) : (
                <div className="dr-repair-grid">
                  {[...viewerPlayer.discard].reverse().map((c) => (
                    <DrillerCardView
                      key={c.uid}
                      instance={c}
                      mode="repair"
                      onPickRepair={() => setZoomedCard(getDrillerCardDef(c.defId))}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* === REPAIR MODAL === */}
      {showRepairModal && (
        <RepairPickerModal
          player={viewerPlayer}
          modeLabel={
            showRepairModal === 'free'
              ? 'Free Repair'
              : `Surface Paid Repair (${CGE_RULES.surfacePaidRepairCost} Credits)`
          }
          onPick={(zone, uid) => {
            commitMove((s) => repairCard(s, zone, uid, showRepairModal === 'paid'));
            setShowRepairModal(false);
          }}
          onClose={() => setShowRepairModal(false)}
        />
      )}

      {/* === BATTERY TILE PICKER MODAL (Advanced Shop) === */}
      {pendingBatteryBuy && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Flip Battery Progress Tile"
          onClick={() => setPendingBatteryBuy(null)}
        >
          <div className="modal-card dr-picker-modal" onClick={(e) => e.stopPropagation()}>
            <div className="dr-modal-head">
              <div>
                <h2 className="modal-title">Flip 1 Battery Progress Tile</h2>
                <p className="modal-subtitle">
                  Buying <strong>{pendingBatteryBuy.cardName}</strong> ({pendingBatteryBuy.cost} Cr) requires flipping 1 charged Battery tile (-{CGE_RULES.batteryExhaustVpPenalty} VP on that tile).
                </p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                aria-label="Close battery picker"
                onClick={() => setPendingBatteryBuy(null)}
              >
                <X size={16} />
              </button>
            </div>
            <div className="dr-picker-list">
              {availableBatteries.map((tile) => {
                const afterVp = Math.max(0, tile.vp - CGE_RULES.batteryExhaustVpPenalty);
                return (
                  <button
                    key={tile.id}
                    type="button"
                    className="dr-picker-option"
                    onClick={() => {
                      const req = pendingBatteryBuy;
                      setPendingBatteryBuy(null);
                      commitMove((s) =>
                        buyShopCard(s, req.tier, req.cardUid, req.viaDrone, tile.id)
                      );
                    }}
                  >
                    <BatteryCharging size={16} color="#34d399" />
                    <div className="dr-picker-option-meta">
                      <strong>{tile.name}</strong>
                      <span>
                        Floor {tile.floor} · {tile.kind === 'barrier' ? 'Barrier' : 'Corridor'}
                      </span>
                    </div>
                    <span className="dr-picker-vp-shift">
                      +{tile.vp} VP → +{afterVp} VP
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* === SLAG REACTOR OVERFLOW MINERAL PICKER MODAL === */}
      {pendingOverflowCard && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`${pendingOverflowCard.cardName} — Select Storage Mineral`}
          onClick={() => setPendingOverflowCard(null)}
        >
          <div className="modal-card dr-picker-modal" onClick={(e) => e.stopPropagation()}>
            <div className="dr-modal-head">
              <div>
                <h2 className="modal-title">{pendingOverflowCard.cardName} — Select Storage Mineral</h2>
                <p className="modal-subtitle">
                  Choose 1 mineral from your Storage to shunt into your Overflow Zone to activate this card.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                aria-label="Close mineral picker"
                onClick={() => setPendingOverflowCard(null)}
              >
                <X size={16} />
              </button>
            </div>
            <div className="dr-picker-list">
              {viewerPlayer.cargo.map((m, idx) => (
                <button
                  key={`${m}-${idx}`}
                  type="button"
                  className="dr-picker-option"
                  onClick={() => {
                    const req = pendingOverflowCard;
                    setPendingOverflowCard(null);
                    commitMove((s) => playCardForEffect(s, req.cardUid, idx));
                  }}
                >
                  <MineralGemSvg mineral={m} size={22} />
                  <div className="dr-picker-option-meta">
                    <strong>{MINERAL_INFO[m].name}</strong>
                    <span>
                      Current Market value: {getMineralSellPrice(viewerPlayer, m)} Cr · Endgame +{MINERAL_INFO[m].vp} VP
                    </span>
                  </div>
                  <span className="dr-picker-vp-shift">→ Overflow</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {(() => {
        drHotkeyRef.current = (e: KeyboardEvent) => {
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
            setShowRulesModal((v) => !v);
            return;
          }
          if (k === 'l') {
            e.preventDefault();
            setRailTab((t) => (t === 'log' ? 'shop' : 'log'));
            return;
          }
          if (showRulesModal || zoomedCard || showRepairModal || !isMyTurn) return;
          if (k === 'e') {
            if (isOps) {
              e.preventDefault();
              commitMove((s) => finishOperations(s));
            } else if (isSurfacing) {
              e.preventDefault();
              commitMove((s) => finishSurfacing(s));
            } else if (isUpkeep) {
              e.preventDefault();
              commitMove((s) => completeUpkeep(s));
            }
          }
        };
        return null;
      })()}

      {clashEvent && cutscenesEnabled && !gameState.finished && (
        <CombatCutsceneModal
          kicker={`DRILLERS · ${clashEvent.badge}`}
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
            roleLabel: 'MINING MECH',
            name: clashEvent.playerName,
            sublabel: MECH_BY_ID[clashEvent.mechId]?.name ?? clashEvent.mechId,
            accentColor: '#f59e0b',
            imageUrl:
              DRILLERS_ASSETS.mechs[MECH_BY_ID[clashEvent.mechId]?.mechColor ?? 'yellow'],
            imageFit: 'contain',
            badgeText: `Floor ${clashEvent.floor}`,
          }}
          rightSide={{
            roleLabel: 'SUBTERRANEAN SHAFT',
            name: clashEvent.badge,
            accentColor: '#38bdf8',
            imageUrl: DRILLERS_ASSETS.minerals.ruby,
            imageFit: 'contain',
            stamp: { text: clashEvent.badge, tone: 'gold' },
          }}
          centerBadge={{
            primary: `FLOOR ${clashEvent.floor}`,
            secondary: clashEvent.badge,
            tone: 'gold',
          }}
        />
      )}

      {showHotkeys && (
        <HotkeysGuideModal
          title="Drillers — Keyboard Hotkeys"
          subtitle="Advance mining phases, open the Operations Guide, and toggle Drill Cutscenes."
          accentColor="#f59e0b"
          shortcuts={DRILLERS_HOTKEYS}
          onClose={() => setShowHotkeys(false)}
        />
      )}

      {/* === RULES MODAL === */}
      {showRulesModal && <DrillersRulesModal onClose={() => setShowRulesModal(false)} />}

      {/* === FINAL SCOREBOARD === */}
      {gameState.finished && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Expedition Final Scoreboard">
          <div className="modal-card" style={{ maxWidth: 860 }}>
            <div style={{ textAlign: 'center', marginBottom: 14 }}>
              <Trophy size={44} color="#fbbf24" />
              <h2 className="modal-title">EXPEDITION COMPLETE — DRILLER OF LEGEND</h2>
              <p className="modal-subtitle">
                Winner:{' '}
                <strong>
                  {gameState.scores.find((s) => s.playerId === gameState.winnerId)?.name ?? 'Unknown'}
                </strong>
              </p>
            </div>

            <div className="dr-score-table-wrap">
              <table className="dr-score-table">
                <thead>
                  <tr>
                    <th>Driller</th>
                    <th>Tiles</th>
                    <th>Credits</th>
                    <th>Minerals</th>
                    <th>Milestones</th>
                    <th>Upgrades</th>
                    <th>Refresh</th>
                    <th>Cards</th>
                    <th>Penalties</th>
                    <th>Total VP</th>
                  </tr>
                </thead>
                <tbody>
                  {gameState.scores.map((row) => (
                    <tr key={row.playerId} className={row.playerId === gameState.winnerId ? 'is-winner' : ''}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <MechIllustrationSvg
                            mechId={row.mechId}
                            isCorpBot={row.isCorpBot}
                            size={28}
                          />
                          <strong>{row.name}</strong>
                          {row.isCorpBot && <span className="dr-bot-pill">BOT</span>}
                        </div>
                      </td>
                      <td>{row.tilesVP}</td>
                      <td>{row.creditsVP}</td>
                      <td>{row.cargoVP}</td>
                      <td>{row.milestonesVP}</td>
                      <td>{row.upgradesVP}</td>
                      <td>{row.shopRefreshVP}</td>
                      <td>{row.cardsVP}</td>
                      <td className="dr-neg-cell">{row.damagePenalty + row.strandedPenalty}</td>
                      <td className="dr-total-cell">{row.totalVP}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="dr-setup-footer" style={{ justifyContent: 'center' }}>
              {!isLan && (
                <button type="button" className="dr-btn-amber" onClick={startOfflineGame}>
                  <RotateCcw size={15} /> New Expedition
                </button>
              )}
              <button type="button" className="btn btn-ghost" onClick={handleExit}>
                Back to Setup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* === REPAIR MODAL === */
const RepairPickerModal: React.FC<{
  player: DrillersState['players'][number];
  modeLabel: string;
  onPick: (zone: RepairZone, uid: string) => void;
  onClose: () => void;
}> = ({ player, modeLabel, onPick, onClose }) => {
  const isTouch = useIsTouch();
  const top = getTopDeckCard(player);
  const sections: Array<{ zone: RepairZone; label: string; cards: DrillerCardInstance[] }> = [
    { zone: 'hand', label: 'Hand (Draws 1 Replacement Card!)', cards: player.hand },
    { zone: 'played', label: 'Played This Turn', cards: player.played },
    { zone: 'discard', label: 'Discard Pile', cards: player.discard },
    { zone: 'top-deck', label: 'Top of Draw Deck (Card Stand)', cards: top ? [top] : [] },
  ];

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Repair and Remove Card"
      onClick={onClose}
    >
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="dr-modal-head">
          <div>
            <h2 className="modal-title">Repair &amp; Remove Card</h2>
            <p className="modal-subtitle">
              {modeLabel}: {isTouch ? 'Tap' : 'Click'} any card from Hand, Played, Discard, or Top of Deck to permanently remove it (Damage returns to the 14-card Damage Supply; repairing from Hand draws 1 replacement!)
            </p>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            aria-label="Close repair modal"
            onClick={onClose}
          >
            <X size={16} />
          </button>
        </div>

        {sections.map(
          (sec) =>
            sec.cards.length > 0 && (
              <div key={sec.zone} style={{ marginBottom: 12 }}>
                <h4 className="dr-heading">{sec.label}</h4>
                <div className="dr-repair-grid">
                  {sec.cards.map((c) => (
                    <DrillerCardView
                      key={c.uid}
                      instance={c}
                      mode="repair"
                      onPickRepair={() => onPick(sec.zone, c.uid)}
                    />
                  ))}
                </div>
              </div>
            )
        )}
      </div>
    </div>
  );
};

/* === RULES MODAL === */
const DrillersRulesModal: React.FC<{ onClose: () => void }> = ({ onClose }) => (
  <div
    className="modal-backdrop"
    role="dialog"
    aria-modal="true"
    aria-label="Drillers Rules and Mechanics Guide"
    onClick={onClose}
  >
    <div className="modal-card" style={{ maxWidth: 880 }} onClick={(e) => e.stopPropagation()}>
      <div className="dr-modal-head">
        <h2 className="modal-title">Drillers — Rules &amp; Mechanics Guide</h2>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          aria-label="Close rules guide"
          onClick={onClose}
        >
          <X size={16} />
        </button>
      </div>
      <div className="dr-rules-grid">
        <div className="dr-rule-card">
          <h4>1. Card Stand, Fuel &amp; Default Functions</h4>
          <p>
            You start on the Surface with <strong>10/10 Fuel</strong> and a 9-card deck (Mech Torso on top + 1 Damage), drawing 3 cards.
            The top card of your deck is <strong>always visible</strong> on your Card Stand. During Operations, burn cards for Fuel,
            play Effects, use Default Functions (<strong>-3 Fuel → +1 Move</strong>, <strong>-4 Fuel → +1 Drill</strong>),
            or trigger 1/turn <strong>Reactor Overdrive</strong> (+3 Fuel, draw 1 Damage from the 14-card supply).
          </p>
        </div>
        <div className="dr-rule-card">
          <h4>2. Mine Shaft, Batteries &amp; Advanced Shop</h4>
          <p>
            Spend Moves to travel between open floors and Drills to extract Ore into Storage, excavate <strong>Corridors</strong>,
            or smash <strong>Barriers</strong>. Many excavated tiles grant a <strong>Battery (🔋)</strong>. Buying any{' '}
            <strong>Advanced Shop</strong> card requires flipping 1 charged Battery tile (-2 VP on that tile). Breaching Floor 4 expands the Advanced Shop to 5 slots!
          </p>
        </div>
        <div className="dr-rule-card">
          <h4>3. Escalating Mineral Market &amp; Surfacing</h4>
          <p>
            Selling Ore fills your personal <strong>Escalating Market</strong> columns for rising Credits; once a column is full,
            extra sales move into <strong>Overflow</strong> on your Progress Track! Ending Operations on the Surface refills Fuel &amp; Drones,
            lets you sell Storage, discard hand cards for <strong>+2 Cr</strong> each, upgrade, pay <strong>5 Cr to Repair</strong> (repairing from Hand draws 1 replacement),
            or flip your 1/game <strong>Shop Refresh Tile</strong> (+1 VP if unused).
          </p>
        </div>
        <div className="dr-rule-card">
          <h4>4. Upkeep, Collapse &amp; Official Scoring</h4>
          <p>
            During Upkeep, hold 1 card free (+1 Fuel per extra held card) and draw 3 cards. When your Progress Tiles + Overflow fill your track,
            the Final Round begins! Score VP from Progress Tiles (-2 per flipped Battery), Credits (1 per 5 Cr), all Minerals (Storage, Market &amp; Overflow),
            Milestones (+3 to +6 VP), Upgrades, unused Shop Refresh (+1 VP), and Cards — minus Damage (-2), starters (-1), and Floor stranded penalties (-1 to -5).
          </p>
        </div>
      </div>
    </div>
  </div>
);
