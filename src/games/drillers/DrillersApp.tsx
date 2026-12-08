import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BookOpen,
  Bot,
  CheckCircle2,
  Coins,
  Cpu,
  Eye,
  Flame,
  Fuel,
  Layers,
  Package,
  Pickaxe,
  Play,
  Radio,
  RotateCcw,
  ScrollText,
  ShieldAlert,
  ShoppingBag,
  Sparkles,
  Trophy,
  Users,
  Wifi,
  WifiOff,
  Wrench,
  X,
} from 'lucide-react';
import type { GameAppProps } from '../../hub/types';
import { CardHandFan } from '../../hub/CardHandFan';
import { SeedInputRow } from '../../hub/SeedControls';
import { GameMenu } from '../../hub/GameMenu';
import { resolveGameSeed } from '../../hub/random';
import { useLanRoom } from '../../hub/useLanRoom';
import {
  SetupStageToast,
  useSetupChoreography,
  type SetupWave,
} from '../../hub/useSetupChoreography';
import { takeAiDrillerStep } from './ai';
import {
  getDrillerCardDef,
  MECH_BY_ID,
  MECHS,
  MILESTONES,
  MINERAL_INFO,
  UPGRADE_COSTS,
} from './data';
import {
  CardArtworkSvg,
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
  createDrillersGame,
  drillCorridor,
  finishOperations,
  finishSurfacing,
  getActivePlayer,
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
} from './engine';
import { MineBoardView } from './MineBoardSvg';
import type { DrillerCardDef, DrillerCardInstance, DrillersState, MechId } from './types';
import './drillers.css';

type SetupMode = 'solo' | 'local' | 'lan';
type RailTab = 'shop' | 'crew' | 'log';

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
  const [showRepairModal, setShowRepairModal] = useState<false | 'free' | 'paid-or-drone'>(false);
  const [showPilesModal, setShowPilesModal] = useState(false);
  const [showRulesModal, setShowRulesModal] = useState(false);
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

  // AI / MAYDAY step timer (paused while setup choreography is running)
  const aiTimerRef = useRef<number | null>(null);
  useEffect(() => {
    if (aiTimerRef.current) {
      window.clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
    if (!gameState || gameState.finished || isLan || setupAnim.isAnimating) return;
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
  }, [gameState, isLan, setupAnim.isAnimating]);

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
      <div className="setup-screen dr-setup-bg">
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
      <div className="setup-screen dr-setup-bg">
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
  const nextFuelUpgradeCost =
    viewerPlayer.fuelCapLevel < 3 ? UPGRADE_COSTS[viewerPlayer.fuelCapLevel] : null;
  const nextCargoUpgradeCost =
    viewerPlayer.cargoCapLevel < 3 ? UPGRADE_COSTS[viewerPlayer.cargoCapLevel] : null;

  const canUseTorso =
    isOps &&
    !viewerPlayer.torsoUsedThisTurn &&
    ((viewerPlayer.mechId === 'titan' && viewerPlayer.fuel >= 1) ||
      viewerPlayer.mechId === 'strider' ||
      (viewerPlayer.mechId === 'hauler' && viewerPlayer.floor >= 2) ||
      (viewerPlayer.mechId === 'vector' && viewerPlayer.fuel >= 1));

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

  const canDroneOrRemoteSell =
    isOps && (gameState.pool.remoteSells > 0 || viewerPlayer.dronesReady > 0);
  const canDroneBuy = isOps && viewerPlayer.dronesReady > 0;
  const canPaidOrDroneRepair =
    (isSurfacing && !gameState.pool.surfaceRepairedPaid && viewerPlayer.credits >= 2) ||
    (isOps && viewerPlayer.dronesReady > 0);

  // Contextual guidance prompt (Spirit Island / CoB style)
  const guidanceText = setupAnim.isAnimating
    ? `${setupAnim.currentLabel} (Press Space or Skip to start immediately)`
    : !isMyTurn
    ? `Waiting for ${activePlayer.name} (${activePlayer.isCorpBot ? 'MAYDAY Corp Bot running automated descent…' : 'taking turn…'})`
    : isOps
    ? viewerPlayer.floor === 0
      ? 'Operations on Surface: Play cards for Moves & Drills to descend into the shaft, or end Operations here to Surface & buy upgrades.'
      : `Operations on Floor ${viewerPlayer.floor}: Play cards for Fuel or Actions, click glowing Corridors / Gems / Barriers to drill, or click the shaft to move.`
    : isSurfacing
    ? 'Surfacing Phase: Fuel Tank refilled & Drones recharged! Sell your Cargo, upgrade Fuel/Cargo, repair junk cards, or buy cards from the Shop on the right.'
    : `Upkeep Phase: Click cards in your Hand to HOLD for next turn (${freeHolds} free, +1 Fuel per extra), then Confirm Upkeep to draw 3 cards.`;

  return (
    <div className="app-shell dr-table-shell">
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
              <AlertTriangle size={13} /> COLLAPSE · {gameState.finalTurnsRemaining ?? 0} turns left
            </span>
          )}
          <span className="dr-supply-chip" title="Remaining Hull Damage cards in supply">
            <ShieldAlert size={13} color="#fb7185" />
            Dmg Supply: <strong>{gameState.damageSupply}</strong>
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
          <span>{guidanceText}</span>
        </div>
        {isMyTurn && (
          <div className="dr-guidance-cta">
            {isOps && (
              <button
                type="button"
                className="dr-btn-amber"
                onClick={() => commitMove((s) => finishOperations(s))}
              >
                {viewerPlayer.floor === 0 ? 'Enter Surfacing →' : 'End Ops → Upkeep'}
              </button>
            )}
            {isSurfacing && (
              <button
                type="button"
                className="dr-btn-amber"
                onClick={() => commitMove((s) => finishSurfacing(s))}
              >
                Finish Surfacing → Upkeep
              </button>
            )}
            {isUpkeep && (
              <button
                type="button"
                className="dr-btn-amber"
                onClick={() => commitMove((s) => completeUpkeep(s))}
              >
                Confirm Upkeep (Hold {gameState.holdUids.length}{holdCost > 0 ? `, -${holdCost}F` : ''}) &amp; Draw 3 →
              </button>
            )}
          </div>
        )}
      </div>

      {/* === 3. HERO MINE BOARD + TABBED RIGHT COMMAND RAIL === */}
      <div className="dr-main-stage">
        <main className="dr-mine-viewport">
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
            {railTab === 'shop' && (
              <div className="dr-shop-drawer">
                {isSurfacing ? (
                  <div className="dr-shop-status is-open">
                    Surfacing Open · You have <strong>{viewerPlayer.credits} Cr</strong>. Action cards go straight to the <strong>top of your deck</strong>!
                  </div>
                ) : canDroneBuy ? (
                  <div className="dr-shop-status is-drone">
                    <Radio size={13} /> Underground Drone Ready ({viewerPlayer.dronesReady}): Buy 1 card remotely with <strong>{viewerPlayer.credits} Cr</strong>.
                  </div>
                ) : (
                  <div className="dr-shop-status">
                    Surface (or exhaust a Drone) to purchase upgrades. Balance: <strong>{viewerPlayer.credits} Cr</strong>.
                  </div>
                )}

                <div className="dr-shop-group-head">
                  <span>BASIC SHOP ({gameState.basicShop.length})</span>
                  <small>Deck: {gameState.basicDeck.length}</small>
                </div>
                <div className="dr-shop-cards-grid">
                  {gameState.basicShop.map((c) => {
                    const def = getDrillerCardDef(c.defId);
                    const canBuy = (isSurfacing || canDroneBuy) && viewerPlayer.credits >= def.cost;
                    return (
                      <DrillerCardView
                        key={c.uid}
                        instance={c}
                        mode="shop"
                        canBuy={canBuy}
                        buyLabel={isSurfacing ? `Buy (${def.cost} Cr)` : `Drone Buy (${def.cost} Cr)`}
                        onBuy={() =>
                          commitMove((s) => buyShopCard(s, 'basic', c.uid, !isSurfacing))
                        }
                        onInspect={(d) => setZoomedCard(d)}
                      />
                    );
                  })}
                </div>

                <div className="dr-shop-group-head" style={{ marginTop: 12 }}>
                  <span>
                    ADVANCED SHOP ({gameState.advancedShop.length}/{gameState.advancedShopExpanded ? 5 : 3})
                  </span>
                  <small>
                    {gameState.advancedShopExpanded ? 'Expanded!' : 'Floor 4 unlocks +2'}
                  </small>
                </div>
                <div className="dr-shop-cards-grid">
                  {gameState.advancedShop.map((c) => {
                    const def = getDrillerCardDef(c.defId);
                    const canBuy = (isSurfacing || canDroneBuy) && viewerPlayer.credits >= def.cost;
                    return (
                      <DrillerCardView
                        key={c.uid}
                        instance={c}
                        mode="shop"
                        canBuy={canBuy}
                        buyLabel={isSurfacing ? `Buy (${def.cost} Cr)` : `Drone Buy (${def.cost} Cr)`}
                        onBuy={() =>
                          commitMove((s) => buyShopCard(s, 'advanced', c.uid, !isSurfacing))
                        }
                        onInspect={(d) => setZoomedCard(d)}
                      />
                    );
                  })}
                </div>
              </div>
            )}

            {railTab === 'crew' && (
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
                  <small>+5 VP each</small>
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

            {railTab === 'log' && (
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
              <Coins size={13} /> <strong>{viewerPlayer.credits}</strong> Cr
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

          {/* Segmented Progress Track (Tiles left -> right, Overflow right -> left) */}
          <div className="dr-track-block">
            <div className="dr-track-head">
              <span>PROGRESS TRACK</span>
              <span>
                {viewerPlayer.progressTiles.length} Tiles
                {viewerPlayer.overflow.length > 0 && ` + ${viewerPlayer.overflow.length} Overflow`} /{' '}
                {gameState.settings.progressTrackLength}
              </span>
            </div>
            <div className="dr-track-bar">
              {Array.from({ length: gameState.settings.progressTrackLength }).map((_, i) => {
                const tile = viewerPlayer.progressTiles[i];
                const ovIdx = i - (gameState.settings.progressTrackLength - viewerPlayer.overflow.length);
                const ovMin = ovIdx >= 0 ? viewerPlayer.overflow[ovIdx] : null;
                return (
                  <div
                    key={i}
                    className={`dr-track-cell ${tile ? 'has-tile' : ovMin ? 'has-overflow' : ''}`}
                    title={
                      tile
                        ? `${tile.name} (+${tile.vp} VP)`
                        : ovMin
                        ? `Overflow ${MINERAL_INFO[ovMin].name} (shortens Progress Track!)`
                        : 'Open slot'
                    }
                  >
                    {tile ? `+${tile.vp}` : ovMin ? <MineralGemSvg mineral={ovMin} size={14} /> : ''}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Cargo Hold + Quick Context Actions */}
          <div className="dr-cargo-strip">
            <span className="dr-cargo-title">
              <Package size={12} /> Cargo ({viewerPlayer.cargo.length}/{cargoCap})
            </span>
            <div className="dr-cargo-slots">
              {viewerPlayer.cargo.length === 0 && viewerPlayer.overflow.length === 0 ? (
                <span className="dr-cargo-empty">Empty hold</span>
              ) : (
                <>
                  {viewerPlayer.cargo.map((m, idx) => {
                    const canSell = isSurfacing || canDroneOrRemoteSell;
                    return (
                      <button
                        key={`c-${m}-${idx}`}
                        type="button"
                        disabled={!canSell}
                        className={`dr-cargo-chip ${canSell ? 'is-sellable' : ''}`}
                        title={
                          canSell
                            ? `Click to sell ${MINERAL_INFO[m].name} for +${getMineralSellPrice(viewerPlayer, m)} Cr${!isSurfacing ? ' (via Drone/Chute)' : ''}`
                            : MINERAL_INFO[m].name
                        }
                        onClick={() => commitMove((s) => sellMineral(s, idx, false, !isSurfacing))}
                      >
                        <MineralGemSvg mineral={m} size={15} />
                        <span>{MINERAL_INFO[m].short}</span>
                      </button>
                    );
                  })}
                  {viewerPlayer.overflow.map((m, idx) => {
                    const canSell = isSurfacing || canDroneOrRemoteSell;
                    return (
                      <button
                        key={`o-${m}-${idx}`}
                        type="button"
                        disabled={!canSell}
                        className={`dr-cargo-chip is-overflow ${canSell ? 'is-sellable' : ''}`}
                        title={`Overflow ${MINERAL_INFO[m].name} — sell to clear Progress Track!`}
                        onClick={() => commitMove((s) => sellMineral(s, idx, true, !isSurfacing))}
                      >
                        <MineralGemSvg mineral={m} size={15} />
                        <span>⚠</span>
                      </button>
                    );
                  })}
                </>
              )}
            </div>
          </div>

          {/* Console Action Buttons */}
          <div className="dr-console-btns">
            {isOps && (
              <>
                <button
                  type="button"
                  className="dr-btn-steel"
                  disabled={!canUseTorso}
                  title={mechDef.torsoDescription}
                  onClick={() => commitMove((s) => activateMechTorso(s))}
                >
                  <Cpu size={12} /> {mechDef.torsoTitle.split(' (')[0]}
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
                  disabled={viewerPlayer.fuel >= fuelCap}
                  title="Emergency Overdrive: Take 1 Hull Damage (-2 VP) to immediately gain +2 Fuel"
                  onClick={() => commitMove((s) => takeEmergencyDamage(s))}
                >
                  <Flame size={12} /> Overdrive (+2F)
                </button>
                {(gameState.pool.repairs > 0 || canPaidOrDroneRepair) && (
                  <button
                    type="button"
                    className="dr-btn-steel"
                    onClick={() =>
                      setShowRepairModal(gameState.pool.repairs > 0 ? 'free' : 'paid-or-drone')
                    }
                  >
                    <Wrench size={12} />{' '}
                    {gameState.pool.repairs > 0 ? `Repair (${gameState.pool.repairs})` : 'Drone Repair'}
                  </button>
                )}
              </>
            )}

            {isSurfacing && (
              <>
                <button
                  type="button"
                  className="dr-btn-amber"
                  disabled={viewerPlayer.cargo.length + viewerPlayer.overflow.length === 0}
                  onClick={() => commitMove((s) => sellAllMineralsOnSurface(s))}
                >
                  <Coins size={12} /> Sell All Ore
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
                  <Package size={12} /> {nextCargoUpgradeCost ? `Cargo+ (${nextCargoUpgradeCost}Cr)` : 'Cargo MAX'}
                </button>
                {(gameState.pool.repairs > 0 || canPaidOrDroneRepair) && (
                  <button
                    type="button"
                    className="dr-btn-steel"
                    onClick={() =>
                      setShowRepairModal(gameState.pool.repairs > 0 ? 'free' : 'paid-or-drone')
                    }
                  >
                    <Wrench size={12} />{' '}
                    {gameState.pool.repairs > 0 ? `Free Repair (${gameState.pool.repairs})` : 'Repair (2Cr)'}
                  </button>
                )}
              </>
            )}

            {viewerPlayer.permanents.length > 0 && (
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
                  <em> · Click cards to HOLD ({freeHolds} free, +1 Fuel per extra)</em>
                ) : isOps && viewerPlayer.hand.length > 0 ? (
                  <span className="dr-shelf-hint"> · Hover to raise · Burn for Fuel or Play Action</span>
                ) : null}
              </span>
              <span className="dr-shelf-piles">
                <Layers size={12} /> Deck {viewerPlayer.deck.length} · Play {viewerPlayer.played.length} · Disc {viewerPlayer.discard.length}
              </span>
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
                if (isUpkeep) return true;
                if (!isOps) return false;
                const def = getDrillerCardDef(card.defId);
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
                      <div className="dr-pile-hazard-bar" aria-hidden="true" />
                      <Layers size={18} className="dr-pile-icon" />
                      <span className="dr-pile-big-num">{viewerPlayer.deck.length}</span>
                    </div>
                    <span className="dr-pile-label">DECK</span>
                  </button>

                  {/* Center Symmetrical Fanned Hand (shared hub CardHandFan) */}
                  <CardHandFan
                    className={`dr-hand-fan ${total === 0 ? 'is-empty' : ''}`}
                    ariaLabel="Hand"
                    items={viewerPlayer.hand}
                    getKey={(card) => card.uid}
                    maxStepDeg={3.6}
                    arcDepth={2.2}
                    overlapPx={total > 5 ? -24 : total > 3 ? -12 : undefined}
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
                        All cards played — finish actions above or advance to the next phase.
                      </div>
                    }
                    renderItem={(card) => {
                      const def = getDrillerCardDef(card.defId);
                      const isHeld = isUpkeep && gameState.holdUids.includes(card.uid);
                      const canPlayEff = isOps && viewerPlayer.fuel >= def.fuelCost;
                      const canBurn = isOps && def.burnFuel > 0 && def.fuelCost > 0;

                      return (
                        <DrillerCardView
                          instance={card}
                          mode="hand"
                          canBurn={canBurn}
                          canPlay={canPlayEff}
                          isHeld={isHeld}
                          isUpkeepHoldable={isUpkeep}
                          onBurn={() => commitMove((s) => playCardForFuel(s, card.uid))}
                          onPlay={() => commitMove((s) => playCardForEffect(s, card.uid))}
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
        <div className="modal-backdrop" onClick={() => setZoomedCard(null)}>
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
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setZoomedCard(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="dr-zoom-art">
              <CardArtworkSvg def={zoomedCard} />
            </div>
            <div className="dr-zoom-stats">
              {zoomedCard.cost > 0 && <span>Shop Cost: <strong>{zoomedCard.cost} Cr</strong></span>}
              {zoomedCard.burnFuel > 0 && <span>Burn Value: <strong>+{zoomedCard.burnFuel} Fuel</strong></span>}
              {zoomedCard.fuelCost > 0 && <span>Activation Cost: <strong>{zoomedCard.fuelCost} Fuel</strong></span>}
              <span>End-Game VP: <strong>{zoomedCard.vp > 0 ? `+${zoomedCard.vp}` : zoomedCard.vp}</strong></span>
            </div>
            <p className="dr-zoom-desc">{zoomedCard.description}</p>
          </div>
        </div>
      )}

      {/* === DISCARD & PLAYED PILES MODAL === */}
      {showPilesModal && (
        <div className="modal-backdrop" onClick={() => setShowPilesModal(false)}>
          <div className="modal-card" style={{ maxWidth: 780 }} onClick={(e) => e.stopPropagation()}>
            <div className="dr-modal-head">
              <div>
                <h2 className="modal-title">{viewerPlayer.name}&apos;s Deck &amp; Discard Piles</h2>
                <p className="modal-subtitle">
                  Draw Deck: {viewerPlayer.deck.length} cards (top card visible on Future Sight stand) · Played:{' '}
                  {viewerPlayer.played.length} · Discard: {viewerPlayer.discard.length}
                </p>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowPilesModal(false)}>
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
              : isSurfacing
              ? 'Surface Repair Bay (2 Credits)'
              : 'Logistics Drone Repair'
          }
          onPick={(zone, uid) => {
            commitMove((s) => repairCard(s, zone, uid, showRepairModal === 'paid-or-drone'));
            setShowRepairModal(false);
          }}
          onClose={() => setShowRepairModal(false)}
        />
      )}

      {/* === RULES MODAL === */}
      {showRulesModal && <DrillersRulesModal onClose={() => setShowRulesModal(false)} />}

      {/* === FINAL SCOREBOARD === */}
      {gameState.finished && (
        <div className="modal-backdrop">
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
                    <th>Cargo</th>
                    <th>Milestones</th>
                    <th>Upgrades</th>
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
  const top = getTopDeckCard(player);
  const sections: Array<{ zone: RepairZone; label: string; cards: DrillerCardInstance[] }> = [
    { zone: 'hand', label: 'Hand', cards: player.hand },
    { zone: 'played', label: 'Played This Turn', cards: player.played },
    { zone: 'discard', label: 'Discard Pile', cards: player.discard },
    { zone: 'top-deck', label: 'Top of Draw Deck (Future Sight)', cards: top ? [top] : [] },
  ];

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="dr-modal-head">
          <div>
            <h2 className="modal-title">Repair &amp; Remove Card</h2>
            <p className="modal-subtitle">
              {modeLabel}: Click any card (e.g., Hull Damage -2 VP or Worn Actuator -1 VP) to permanently remove it from your deck.
            </p>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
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
  <div className="modal-backdrop" onClick={onClose}>
    <div className="modal-card" style={{ maxWidth: 880 }} onClick={(e) => e.stopPropagation()}>
      <div className="dr-modal-head">
        <h2 className="modal-title">Drillers — Rules &amp; Mechanics Guide</h2>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
          <X size={16} />
        </button>
      </div>
      <div className="dr-rules-grid">
        <div className="dr-rule-card">
          <h4>1. Future Sight &amp; Multi-Use Cards</h4>
          <p>
            You start with an 8-card deck (7 starter cards + 1 Hull Damage) and a 3-card hand. The top card of your draw
            deck is <strong>always visible</strong> on your Future Sight card stand! During Operations, either{' '}
            <strong>Burn</strong> a card for Fuel (free) or <strong>Pay Fuel</strong> to execute its Moves, Drills, or Effects.
          </p>
        </div>
        <div className="dr-rule-card">
          <h4>2. Mine Shaft, Corridors &amp; Barriers</h4>
          <p>
            Click glowing Elevator Shaft cells (or the Up/Down buttons) to spend Moves between adjacent open floors.
            Spend Drills to mine loose Ore cubes (1 Drill each), excavate <strong>Corridors</strong> (claim VP + spawn gems),
            or smash <strong>Barriers</strong> from the floor directly above. Breaching <strong>Floor 4</strong> permanently
            expands the Advanced Shop to 5 slots!
          </p>
        </div>
        <div className="dr-rule-card">
          <h4>3. Surfacing, Drones &amp; Overflow</h4>
          <p>
            Ending Operations on the Surface triggers <strong>Surfacing</strong>: Fuel refills to max, all 3 Drones recharge,
            and you can Sell ore, Upgrade Fuel/Cargo, Repair junk cards, and Buy cards (Action cards go directly to the{' '}
            <strong>top of your deck</strong>!). Underground, exhaust Drones to Sell/Buy/Repair remotely. Mining past Cargo
            capacity pushes gems into <strong>Overflow</strong>, shortening your Progress Track!
          </p>
        </div>
        <div className="dr-rule-card">
          <h4>4. Upkeep, Collapse &amp; Scoring</h4>
          <p>
            During Upkeep, hold 1 card for free (+1 Fuel per extra held card) and draw 3 new cards. Filling your Progress
            Track triggers the Final Round! Score VP from Mine Tiles, Credits (1 per 2 Cr), Cargo, Milestones (+5 each),
            Upgrades, and Cards — minus penalties for Hull Damage (-2), Worn Actuators (-1), and ending stranded underground (-3).
          </p>
        </div>
      </div>
    </div>
  </div>
);
