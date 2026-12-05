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
  Gem,
  Hammer,
  Layers,
  Lock,
  Package,
  Pickaxe,
  Play,
  Radio,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Trophy,
  Users,
  Wifi,
  WifiOff,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import type { GameAppProps } from '../../hub/types';
import { useLanRoom } from '../../hub/useLanRoom';
import { takeAiDrillerStep } from './ai';
import {
  getDrillerCardDef,
  MECH_BY_ID,
  MECHS,
  MILESTONES,
  MINERAL_INFO,
  MINERAL_ORDER,
  UPGRADE_COSTS,
} from './data';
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
import type { DrillerCardInstance, DrillersState, MechId } from './types';
import './drillers.css';

type SetupMode = 'solo' | 'local' | 'lan';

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

export const DrillersApp: React.FC<GameAppProps> = ({ initialRoomCode, onBackHome }) => {
  const [gameState, setGameState] = useState<DrillersState | null>(null);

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

  // UI modals
  const [showRepairModal, setShowRepairModal] = useState<false | 'free' | 'paid-or-drone'>(false);
  const [showRulesModal, setShowRulesModal] = useState(false);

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

  // AI / MAYDAY step timer
  const aiTimerRef = useRef<number | null>(null);
  useEffect(() => {
    if (aiTimerRef.current) {
      window.clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
    if (!gameState || gameState.finished || isLan) return;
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
  }, [gameState, isLan]);

  const startOfflineGame = () => {
    if (setupMode === 'solo') {
      const state = createDrillersGame({
        players: [{ id: 'p1', name: soloName, mechId: soloMech, isAI: false }],
        settings: { soloDifficulty },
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
    const initial = createDrillersGame({ players });
    await lan.startGame(initial, seatOwners);
  };

  const handleExit = async () => {
    if (isLan) await lan.leaveRoom();
    setGameState(null);
    setShowRepairModal(false);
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
    if (!gameState || gameState.finished) return false;
    const active = getActivePlayer(gameState);
    if (active.isAI) return false;
    if (isLan) return lan.controlledPlayerId === active.id;
    return true;
  }, [gameState, isLan, lan.controlledPlayerId]);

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
        <div className="setup-container" style={{ maxWidth: 840 }}>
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
            <p>Share room code <strong>{lan.roomId}</strong> on your LAN. Choose your mining mech and ready up (2–4 players).</p>
          </div>

          {lan.error && <div className="room-action-error">{lan.error}</div>}

          <div className="dash-card-panel dr-setup-panel">
            <h3 className="dr-heading">Crew Roster ({lan.lobby.members.length} / 4)</h3>
            <div className="dr-lobby-list">
              {lan.lobby.members.map((m) => {
                const mech = m.meta?.mechId ? MECH_BY_ID[m.meta.mechId as MechId] : null;
                return (
                  <div key={m.clientId} className="dr-lobby-row">
                    <div>
                      <strong>{m.name}</strong>
                      {m.clientId === lan.lobby?.hostClientId && <span className="dr-badge-host">HOST</span>}
                      {m.clientId === lan.clientId && <span className="dr-badge-you">YOU</span>}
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

            <h3 className="dr-heading" style={{ marginTop: 14 }}>Select Your Mining Mech</h3>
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
                  <div className="dr-mech-card-top">
                    <strong style={{ color: mech.color }}>{mech.name}</strong>
                    <span>{mech.subtitle}</span>
                  </div>
                  <div className="dr-mech-card-stats">
                    <span>Fuel {mech.startFuelCap}</span>
                    <span>Cargo {mech.startCargoCap}</span>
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
                  className="btn btn-primary"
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
        <div className="setup-container" style={{ maxWidth: 940 }}>
          <div className="dr-setup-topbar">
            <button type="button" className="btn btn-ghost btn-sm" onClick={onBackHome}>
              <ArrowLeft size={14} /> Back to Board Game Hub
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setShowRulesModal(true)}
            >
              <BookOpen size={14} /> Rules &amp; Mechanics Guide
            </button>
          </div>

          <div className="dr-hero">
            <div className="dr-kicker">SUBTERRANEAN MECH DECKBUILDER · 1–4 PLAYERS · FUTURE SIGHT STANDS</div>
            <h1>DRILLERS</h1>
            <p>
              Pilot heavy industrial mechs deep into an abandoned 6-level corporate mine.
              Use multi-use cards for Fuel or Actions, see your next deck card with <strong>Future Sight</strong>,
              smash Barriers, deploy Drones, and haul rare minerals back to the Surface before the collapse!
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

          <div className="dash-card-panel dr-setup-panel">
            {setupMode === 'solo' && (
              <>
                <h3 className="dr-heading">Solo Expedition Configuration</h3>
                <div className="dr-input-row">
                  <label className="dr-field">
                    <span>Pilot Name</span>
                    <input value={soloName} onChange={(e) => setSoloName(e.target.value)} />
                  </label>
                  <label className="dr-field">
                    <span>MAYDAY Corp Bot Difficulty</span>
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

                <h3 className="dr-heading" style={{ marginTop: 14 }}>Choose Your Mining Mech</h3>
                <div className="dr-mech-grid">
                  {MECHS.map((mech) => (
                    <button
                      key={mech.id}
                      type="button"
                      className={`dr-mech-card ${soloMech === mech.id ? 'active' : ''}`}
                      style={{ '--mech-color': mech.color } as React.CSSProperties}
                      onClick={() => setSoloMech(mech.id)}
                    >
                      <div className="dr-mech-card-top">
                        <strong style={{ color: mech.color }}>{mech.name}</strong>
                        <span>{mech.subtitle}</span>
                      </div>
                      <div className="dr-mech-card-stats">
                        <span>Fuel {mech.startFuelCap}</span>
                        <span>Cargo {mech.startCargoCap}</span>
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
                  <h3 className="dr-heading" style={{ margin: 0 }}>Crew Setup</h3>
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
                    className="btn btn-primary"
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
              <div className="dr-setup-footer">
                <button type="button" className="btn btn-primary dr-launch-btn" onClick={startOfflineGame}>
                  <Pickaxe size={16} /> Begin Descent
                </button>
              </div>
            )}
          </div>
        </div>

        {showRulesModal && <DrillersRulesModal onClose={() => setShowRulesModal(false)} />}
      </div>
    );
  }

  // === ACTIVE GAME ===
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

  return (
    <div className="app-shell dr-table-shell">
      {/* === TOP COMMAND BAR === */}
      <header className="top-bar dr-topbar">
        <div className="top-bar-brand">
          <button type="button" className="btn btn-ghost btn-sm" onClick={handleExit}>
            <ArrowLeft size={14} /> Exit
          </button>
          <h1 className="top-bar-title">DRILLERS</h1>
          <span className="turn-badge">Round {gameState.round} · Turn {gameState.turn}</span>
          <span
            className="dr-active-pilot"
            style={{ borderColor: activePlayer.color, color: activePlayer.color }}
          >
            {activePlayer.isAI ? <Bot size={13} /> : <Pickaxe size={13} />}
            {activePlayer.name} {activePlayer.isAI ? '(AI…)' : ''}
          </span>
        </div>

        <div className="phase-stepper">
          <span className={`phase-pill ${gameState.phase === 'operations' ? 'active' : ''}`}>
            1. Operations
          </span>
          <span className={`phase-pill ${gameState.phase === 'surfacing' ? 'active phase-fast' : ''}`}>
            2. Surfacing
          </span>
          <span className={`phase-pill ${gameState.phase === 'upkeep' ? 'active phase-slow' : ''}`}>
            3. Upkeep
          </span>
        </div>

        <div className="hud-metrics">
          {gameState.endgameTriggeredBy && (
            <span className="dr-collapse-badge">
              <AlertTriangle size={13} /> FINAL ROUND ({gameState.finalTurnsRemaining ?? 0} turns left)
            </span>
          )}
          <span className="metric-chip" title="Remaining Hull Damage cards in supply">
            <ShieldAlert size={13} color="#fb7185" />
            Damage Supply: <strong>{gameState.damageSupply}</strong>
          </span>
          {isLan && (
            <span className="dr-lan-pill">
              {lan.connected ? <Wifi size={13} /> : <WifiOff size={13} />}
              {lan.roomId} ({lan.clientsCount})
            </span>
          )}
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setShowRulesModal(true)}
          >
            <BookOpen size={14} /> Rules
          </button>
        </div>
      </header>

      {/* === MILESTONES & CREW STATUS STRIP === */}
      <div className="dr-subbar">
        <div className="dr-crew-pills">
          {gameState.players.map((p) => {
            const usage = getProgressUsage(p);
            const active = p.id === activePlayer.id;
            return (
              <div
                key={p.id}
                className={`dr-crew-chip ${active ? 'is-active' : ''}`}
                style={{ '--mech-color': p.color } as React.CSSProperties}
              >
                <span className="dr-crew-dot" style={{ background: p.color }} />
                <strong>{p.name}</strong>
                <span>{p.floor === 0 ? 'Surface' : `F${p.floor}`}</span>
                <span>{p.isCorpBot ? `${p.botMineralsVP}mVP` : `${p.credits}Cr`}</span>
                <span title="Progress Track + Overflow">
                  Track {usage}/{gameState.settings.progressTrackLength}
                </span>
              </div>
            );
          })}
        </div>

        <div className="dr-milestones-row">
          {MILESTONES.map((def) => {
            const ms = gameState.milestones.find((m) => m.id === def.id);
            const claimer = ms?.claimedByPlayerId
              ? gameState.players.find((p) => p.id === ms.claimedByPlayerId)
              : null;
            return (
              <div
                key={def.id}
                className={`dr-ms-chip ${claimer ? 'claimed' : ''}`}
                title={`${def.name} (+${def.vp} VP): ${def.description}`}
              >
                <Trophy size={11} />
                <span>{def.name}</span>
                {claimer ? (
                  <strong style={{ color: claimer.color }}>{claimer.name.split(' ')[0]}</strong>
                ) : (
                  <span className="dr-ms-vp">+{def.vp}</span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* === MAIN WORKSPACE: MINE SHAFT (LEFT) + SHOP & LOG (RIGHT) === */}
      <div className="dr-workspace">
        <main className="dr-mine-column">
          {/* SURFACE PAD (FLOOR 0) */}
          <div className={`dr-floor-band dr-surface-band ${viewerPlayer.floor === 0 ? 'is-here' : ''}`}>
            <div className="dr-floor-label">
              <div className="dr-floor-num">F0</div>
              <div>
                <strong>THE SURFACE</strong>
                <small>End Operations here to Refuel, Sell, Buy &amp; Upgrade</small>
              </div>
            </div>

            <div className="dr-surface-mid">
              <div className="dr-market-strip">
                {MINERAL_ORDER.map((m) => (
                  <span key={m} className="dr-market-gem" style={{ '--gem-color': MINERAL_INFO[m].color } as React.CSSProperties}>
                    <Gem size={11} /> {MINERAL_INFO[m].name}: <strong>{getMineralSellPrice(viewerPlayer, m)} Cr</strong>
                  </span>
                ))}
              </div>
              <div className="dr-mechs-on-floor">
                {gameState.players
                  .filter((p) => p.floor === 0)
                  .map((p) => (
                    <span key={p.id} className="dr-mech-token" style={{ background: p.color }}>
                      {p.isCorpBot ? '🤖' : '⚙️'} {p.name}
                    </span>
                  ))}
              </div>
            </div>

            <div className="dr-move-controls">
              <button
                type="button"
                className="btn btn-sm btn-accent"
                disabled={!canMoveUp}
                onClick={() => commitMove((s) => moveMech(s, 'up'))}
              >
                <ArrowUp size={13} /> Ascend
              </button>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                disabled={!canMoveDown}
                onClick={() => commitMove((s) => moveMech(s, 'down'))}
              >
                <ArrowDown size={13} /> Descend
              </button>
            </div>
          </div>

          {/* UNDERGROUND FLOORS 1..6 */}
          <div className="dr-shaft-list">
            {gameState.floors.map((floor) => {
              const here = viewerPlayer.floor === floor.level;
              const mechsHere = gameState.players.filter((p) => p.floor === floor.level);
              const canBreakThisBarrier =
                isOps &&
                !floor.revealed &&
                floor.barrier !== null &&
                !floor.barrier.broken &&
                viewerPlayer.floor === floor.level - 1 &&
                gameState.pool.drills >= floor.barrier.drillCost;

              return (
                <div
                  key={floor.level}
                  className={`dr-floor-band ${here ? 'is-here' : ''} ${!floor.revealed ? 'is-locked' : ''}`}
                  style={{ '--strata-bg': floor.strataColor } as React.CSSProperties}
                >
                  <div className="dr-floor-label">
                    <div className="dr-floor-num">F{floor.level}</div>
                    <div>
                      <strong>{floor.name}</strong>
                      <small>{floor.revealed ? `${floor.minerals.length} ore cubes` : 'Sealed by Barrier'}</small>
                    </div>
                  </div>

                  {!floor.revealed && floor.barrier ? (
                    <div className="dr-barrier-gate">
                      <div className="dr-barrier-info">
                        <Lock size={15} color="#fbbf24" />
                        <div>
                          <strong>{floor.barrier.name}</strong>
                          <span className="dr-vp-pill">+{floor.barrier.vp} VP</span>
                          {floor.barrier.expandsAdvancedShop && (
                            <span className="dr-expand-pill">Expands Advanced Shop!</span>
                          )}
                          <div className="dr-barrier-sub">{floor.barrier.revealText}</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        disabled={!canBreakThisBarrier}
                        title={
                          viewerPlayer.floor !== floor.level - 1
                            ? `Move to Floor ${floor.level - 1} to drill this Barrier`
                            : `Requires ${floor.barrier.drillCost} Drills`
                        }
                        onClick={() => commitMove((s) => breakBarrier(s, floor.level))}
                      >
                        <Hammer size={13} /> Break Barrier ({floor.barrier.drillCost} Drill)
                      </button>
                    </div>
                  ) : (
                    <div className="dr-floor-content">
                      <div className="dr-corridors-row">
                        {floor.corridors.map((c) => {
                          const canDrill =
                            isOps && here && !c.excavated && gameState.pool.drills >= c.drillCost;
                          return (
                            <button
                              key={c.id}
                              type="button"
                              disabled={!canDrill}
                              className={`dr-corridor-tile ${c.excavated ? 'excavated' : ''} ${
                                canDrill ? 'drillable' : ''
                              }`}
                              onClick={() => commitMove((s) => drillCorridor(s, floor.level, c.id))}
                            >
                              <div className="dr-corridor-top">
                                <span>{c.name}</span>
                                <span className="dr-vp-pill">+{c.vp} VP</span>
                              </div>
                              {c.excavated ? (
                                <div className="dr-corridor-done">Excavated</div>
                              ) : (
                                <div className="dr-corridor-meta">
                                  <span className="dr-drill-cost">
                                    <Pickaxe size={10} /> {c.drillCost}
                                  </span>
                                  <span>
                                    Spawns: {c.spawnsMinerals.map((m) => MINERAL_INFO[m].short).join('+')}
                                  </span>
                                  {c.bonusCredits && <span>+{c.bonusCredits}Cr</span>}
                                  {c.bonusFuel && <span>+{c.bonusFuel}F</span>}
                                  {c.bonusRepair && <span>+Rep</span>}
                                  {c.bonusDraw && <span>+Draw</span>}
                                </div>
                              )}
                            </button>
                          );
                        })}
                      </div>

                      <div className="dr-floor-bottom">
                        <div className="dr-minerals-row">
                          {floor.minerals.length === 0 ? (
                            <span className="dr-empty-minerals">No loose ore — drill a corridor to expose veins!</span>
                          ) : (
                            floor.minerals.map((m, idx) => {
                              const canMine = isOps && here && gameState.pool.drills >= 1;
                              return (
                                <button
                                  key={`${m}-${idx}`}
                                  type="button"
                                  disabled={!canMine}
                                  className={`dr-mineral-cube ${canMine ? 'mineable' : ''}`}
                                  style={{ '--gem-color': MINERAL_INFO[m].color } as React.CSSProperties}
                                  title={
                                    canMine
                                      ? `Click to extract ${MINERAL_INFO[m].name} (1 Drill)`
                                      : `${MINERAL_INFO[m].name} (${MINERAL_INFO[m].credits} Cr)`
                                  }
                                  onClick={() => commitMove((s) => mineMineral(s, floor.level, idx))}
                                >
                                  <Gem size={11} /> {MINERAL_INFO[m].name}
                                </button>
                              );
                            })
                          )}
                        </div>

                        <div className="dr-mechs-on-floor">
                          {mechsHere.map((p) => (
                            <span key={p.id} className="dr-mech-token" style={{ background: p.color }}>
                              {p.isCorpBot ? '🤖' : '⚙️'} {p.name}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </main>

        {/* === RIGHT SIDEBAR: SHOPS & LOG === */}
        <aside className="dr-right-sidebar">
          <div className="dr-shop-section">
            <div className="sidebar-section-title">
              <span>Basic Shop ({gameState.basicShop.length})</span>
              <span>Deck: {gameState.basicDeck.length}</span>
            </div>
            <div className="dr-shop-list">
              {gameState.basicShop.map((c) => {
                const def = getDrillerCardDef(c.defId);
                const canBuySurface = isSurfacing && viewerPlayer.credits >= def.cost;
                const canBuyViaDrone = canDroneBuy && viewerPlayer.credits >= def.cost;
                return (
                  <div key={c.uid} className={`dr-shop-card kind-${def.kind}`}>
                    <div className="dr-shop-card-head">
                      <strong>{def.name}</strong>
                      <span className="dr-cost-pill">{def.cost} Cr</span>
                    </div>
                    <div className="dr-shop-card-sub">
                      <span>{def.kind === 'permanent' ? 'Permanent Rig' : 'Action → Top of Deck'}</span>
                      <span>+{def.vp} VP</span>
                    </div>
                    <p>{def.description}</p>
                    {(canBuySurface || canBuyViaDrone) && (
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() =>
                          commitMove((s) => buyShopCard(s, 'basic', c.uid, !isSurfacing))
                        }
                      >
                        <Coins size={11} /> {isSurfacing ? `Buy (${def.cost} Cr)` : `Drone Buy (${def.cost} Cr)`}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="sidebar-section-title" style={{ marginTop: 10 }}>
              <span>
                Advanced Shop ({gameState.advancedShop.length}/{gameState.advancedShopExpanded ? 5 : 3})
              </span>
              {!gameState.advancedShopExpanded && (
                <span style={{ color: '#94a3b8' }}>F4 unlocks +2</span>
              )}
            </div>
            <div className="dr-shop-list">
              {gameState.advancedShop.map((c) => {
                const def = getDrillerCardDef(c.defId);
                const canBuySurface = isSurfacing && viewerPlayer.credits >= def.cost;
                const canBuyViaDrone = canDroneBuy && viewerPlayer.credits >= def.cost;
                return (
                  <div key={c.uid} className={`dr-shop-card tier-adv kind-${def.kind}`}>
                    <div className="dr-shop-card-head">
                      <strong>{def.name}</strong>
                      <span className="dr-cost-pill">{def.cost} Cr</span>
                    </div>
                    <div className="dr-shop-card-sub">
                      <span>{def.kind === 'permanent' ? 'Permanent Rig' : 'Action → Top of Deck'}</span>
                      <span>+{def.vp} VP</span>
                    </div>
                    <p>{def.description}</p>
                    {(canBuySurface || canBuyViaDrone) && (
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() =>
                          commitMove((s) => buyShopCard(s, 'advanced', c.uid, !isSurfacing))
                        }
                      >
                        <Coins size={11} /> {isSurfacing ? `Buy (${def.cost} Cr)` : `Drone Buy (${def.cost} Cr)`}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="log-box dr-log-box">
            <div className="sidebar-section-title">
              <span>Expedition Log</span>
              <span>{gameState.log.length}</span>
            </div>
            <div className="log-list">
              {gameState.log.map((entry) => (
                <div key={entry.id} className={`log-item dr-log-${entry.category}`}>
                  <span className="dr-log-turn">T{entry.turn}</span> <strong>{entry.playerName}:</strong>{' '}
                  {entry.text}
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>

      {/* === BOTTOM MECH CONSOLE + FUTURE SIGHT CARD STAND === */}
      <footer className="dr-console-dock">
        {/* LEFT: MECH GAUGES, CARGO, PROGRESS TRACK, DRONES */}
        <div className="dr-console-left">
          <div className="dr-console-top-row">
            <div className="dr-mech-badge" style={{ borderColor: mechDef.color }}>
              <strong style={{ color: mechDef.color }}>{mechDef.name}</strong>
              <span>{viewerPlayer.floor === 0 ? 'Surface' : `Floor ${viewerPlayer.floor}`}</span>
            </div>

            <div className="dr-gauges-strip">
              <div className="dr-gauge-pill fuel">
                <Fuel size={14} /> Fuel <strong>{viewerPlayer.fuel}/{fuelCap}</strong>
              </div>
              <div className="dr-gauge-pill credits">
                <Coins size={14} /> Credits <strong>{viewerPlayer.credits}</strong>
              </div>
              <div className="dr-gauge-pill moves">
                <ArrowDown size={14} /> Moves <strong>{isMyTurn ? gameState.pool.moves : 0}</strong>
              </div>
              <div className="dr-gauge-pill drills">
                <Pickaxe size={14} /> Drills <strong>{isMyTurn ? gameState.pool.drills : 0}</strong>
              </div>
              <div className="dr-gauge-pill drones" title="Exhaust a Drone underground to Sell, Buy, or Repair remotely!">
                <Radio size={14} /> Drones <strong>{viewerPlayer.dronesReady}/{viewerPlayer.dronesMax}</strong>
              </div>
            </div>
          </div>

          {/* PROGRESS TRACK BAR */}
          <div className="dr-progress-row">
            <span className="dr-progress-label">
              Progress Track ({viewerPlayer.progressTiles.length} tiles + {viewerPlayer.overflow.length} overflow / {gameState.settings.progressTrackLength})
            </span>
            <div className="dr-progress-slots">
              {Array.from({ length: gameState.settings.progressTrackLength }).map((_, i) => {
                const tile = viewerPlayer.progressTiles[i];
                const overflowIndex = i - (gameState.settings.progressTrackLength - viewerPlayer.overflow.length);
                const overflowMin = overflowIndex >= 0 ? viewerPlayer.overflow[overflowIndex] : null;
                return (
                  <div
                    key={i}
                    className={`dr-track-slot ${tile ? 'filled-tile' : overflowMin ? 'filled-overflow' : ''}`}
                    title={
                      tile
                        ? `${tile.name} (+${tile.vp} VP)`
                        : overflowMin
                        ? `Overflow: ${MINERAL_INFO[overflowMin].name}`
                        : 'Open slot'
                    }
                  >
                    {tile ? `+${tile.vp}` : overflowMin ? MINERAL_INFO[overflowMin].short : ''}
                  </div>
                );
              })}
            </div>
          </div>

          {/* CARGO, OVERFLOW, PERMANENTS & ACTION BUTTONS */}
          <div className="dr-cargo-actions-row">
            <div className="dr-cargo-box">
              <span className="dr-box-label">
                <Package size={12} /> Cargo ({viewerPlayer.cargo.length}/{cargoCap})
                {viewerPlayer.overflow.length > 0 && (
                  <span className="dr-overflow-warn"> +{viewerPlayer.overflow.length} Overflow!</span>
                )}
              </span>
              <div className="dr-cargo-gems">
                {viewerPlayer.cargo.length === 0 && viewerPlayer.overflow.length === 0 ? (
                  <span className="dr-muted-tiny">Empty hold</span>
                ) : (
                  <>
                    {viewerPlayer.cargo.map((m, idx) => {
                      const canSell = isSurfacing || canDroneOrRemoteSell;
                      return (
                        <button
                          key={`c-${m}-${idx}`}
                          type="button"
                          disabled={!canSell}
                          className={`dr-cargo-gem ${canSell ? 'sellable' : ''}`}
                          style={{ '--gem-color': MINERAL_INFO[m].color } as React.CSSProperties}
                          title={
                            isSurfacing
                              ? `Sell ${MINERAL_INFO[m].name} for ${getMineralSellPrice(viewerPlayer, m)} Cr`
                              : canDroneOrRemoteSell
                              ? `Sell via ${gameState.pool.remoteSells > 0 ? 'Ore Chute' : 'Drone'} (+${getMineralSellPrice(viewerPlayer, m)} Cr)`
                              : MINERAL_INFO[m].name
                          }
                          onClick={() => commitMove((s) => sellMineral(s, idx, false, !isSurfacing))}
                        >
                          <Gem size={10} /> {MINERAL_INFO[m].short}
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
                          className={`dr-cargo-gem is-overflow ${canSell ? 'sellable' : ''}`}
                          style={{ '--gem-color': MINERAL_INFO[m].color } as React.CSSProperties}
                          title={`Overflow ${MINERAL_INFO[m].name} — sell to free Progress Track!`}
                          onClick={() => commitMove((s) => sellMineral(s, idx, true, !isSurfacing))}
                        >
                          ⚠ {MINERAL_INFO[m].short}
                        </button>
                      );
                    })}
                  </>
                )}
              </div>
            </div>

            <div className="dr-quick-abilities">
              {isOps && (
                <>
                  <button
                    type="button"
                    className="btn btn-sm btn-accent"
                    disabled={!canUseTorso}
                    title={mechDef.torsoDescription}
                    onClick={() => commitMove((s) => activateMechTorso(s))}
                  >
                    <Cpu size={12} /> {mechDef.torsoTitle.split(' (')[0]}
                  </button>
                  {hasPermanent(viewerPlayer, 'free-move-up') && (
                    <button
                      type="button"
                      className="btn btn-sm btn-success"
                      disabled={!canUseWinch}
                      onClick={() => commitMove((s) => activateFreeMoveUp(s))}
                    >
                      <ArrowUp size={12} /> Winch Up
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-sm btn-danger"
                    disabled={viewerPlayer.fuel >= fuelCap}
                    title="Take 1 Hull Damage (-2 VP) to immediately gain +2 Fuel"
                    onClick={() => commitMove((s) => takeEmergencyDamage(s))}
                  >
                    <Flame size={12} /> Overdrive (+2F / Dmg)
                  </button>
                  {(gameState.pool.repairs > 0 || canPaidOrDroneRepair) && (
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      onClick={() =>
                        setShowRepairModal(gameState.pool.repairs > 0 ? 'free' : 'paid-or-drone')
                      }
                    >
                      <Wrench size={12} /> {gameState.pool.repairs > 0 ? `Repair (${gameState.pool.repairs})` : 'Drone Repair'}
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() => commitMove((s) => finishOperations(s))}
                  >
                    {viewerPlayer.floor === 0 ? 'Enter Surfacing →' : 'End Ops → Upkeep'}
                  </button>
                </>
              )}

              {isSurfacing && (
                <>
                  <button
                    type="button"
                    className="btn btn-sm btn-success"
                    disabled={viewerPlayer.cargo.length + viewerPlayer.overflow.length === 0}
                    onClick={() => commitMove((s) => sellAllMineralsOnSurface(s))}
                  >
                    <Coins size={12} /> Sell All Ore
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-accent"
                    disabled={nextFuelUpgradeCost === null || viewerPlayer.credits < nextFuelUpgradeCost}
                    onClick={() => commitMove((s) => upgradeMechGauge(s, 'fuel'))}
                  >
                    <Fuel size={12} /> {nextFuelUpgradeCost ? `Fuel+ (${nextFuelUpgradeCost}Cr)` : 'Fuel MAX'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-accent"
                    disabled={nextCargoUpgradeCost === null || viewerPlayer.credits < nextCargoUpgradeCost}
                    onClick={() => commitMove((s) => upgradeMechGauge(s, 'cargo'))}
                  >
                    <Package size={12} /> {nextCargoUpgradeCost ? `Cargo+ (${nextCargoUpgradeCost}Cr)` : 'Cargo MAX'}
                  </button>
                  {(gameState.pool.repairs > 0 || canPaidOrDroneRepair) && (
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      onClick={() =>
                        setShowRepairModal(gameState.pool.repairs > 0 ? 'free' : 'paid-or-drone')
                      }
                    >
                      <Wrench size={12} /> {gameState.pool.repairs > 0 ? `Free Repair (${gameState.pool.repairs})` : 'Repair (2Cr)'}
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() => commitMove((s) => finishSurfacing(s))}
                  >
                    Finish Surfacing → Upkeep
                  </button>
                </>
              )}

              {isUpkeep && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => commitMove((s) => completeUpkeep(s))}
                >
                  Confirm Upkeep (Hold {gameState.holdUids.length}, Cost {holdCost} Fuel) &amp; Draw 3 →
                </button>
              )}
            </div>
          </div>

          {viewerPlayer.permanents.length > 0 && (
            <div className="dr-perms-strip">
              <span>Installed Rigs:</span>
              {viewerPlayer.permanents.map((p) => {
                const def = getDrillerCardDef(p.defId);
                return (
                  <span key={p.uid} className="dr-perm-chip" title={def.description}>
                    <Sparkles size={10} /> {def.name}
                  </span>
                );
              })}
            </div>
          )}
        </div>

        {/* RIGHT: HAND + FUTURE SIGHT CARD STAND */}
        <div className="dr-console-right">
          <div className="dr-hand-area">
            <div className="dr-hand-header">
              <span>
                Your Hand ({viewerPlayer.hand.length})
                {isUpkeep && (
                  <small className="dr-hold-hint">
                    {' '}· Click cards to HOLD ({freeHolds} free, +1 Fuel per extra)
                  </small>
                )}
              </span>
              <span className="dr-pile-counts">
                <Layers size={11} /> Deck: {viewerPlayer.deck.length} · Discard: {viewerPlayer.discard.length}
              </span>
            </div>

            <div className="dr-hand-row">
              {viewerPlayer.hand.length === 0 ? (
                <div className="dr-empty-hand">No cards left in hand.</div>
              ) : (
                viewerPlayer.hand.map((card) => {
                  const def = getDrillerCardDef(card.defId);
                  const isHeld = isUpkeep && gameState.holdUids.includes(card.uid);
                  const canPlayEff = isOps && viewerPlayer.fuel >= def.fuelCost;
                  const canBurn = isOps && def.burnFuel > 0 && def.fuelCost > 0;

                  return (
                    <div
                      key={card.uid}
                      className={`dr-hand-card kind-${def.kind} ${isHeld ? 'is-held' : ''} ${
                        isUpkeep ? 'clickable-hold' : ''
                      }`}
                      onClick={isUpkeep ? () => commitMove((s) => toggleHoldCard(s, card.uid)) : undefined}
                    >
                      <div className="dr-hand-card-top">
                        <strong>{def.name}</strong>
                        {def.vp !== 0 && (
                          <span className={`dr-card-vp ${def.vp < 0 ? 'neg' : ''}`}>
                            {def.vp > 0 ? `+${def.vp}` : def.vp} VP
                          </span>
                        )}
                      </div>
                      <p className="dr-hand-card-desc">{def.description}</p>
                      {isHeld && <div className="dr-held-banner">HELD FOR NEXT TURN</div>}
                      {isOps && (
                        <div className="dr-hand-card-btns">
                          {canBurn && (
                            <button
                              type="button"
                              className="btn btn-sm dr-btn-burn"
                              onClick={() => commitMove((s) => playCardForFuel(s, card.uid))}
                            >
                              <Fuel size={10} /> +{def.burnFuel}F
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-sm dr-btn-play"
                            disabled={!canPlayEff}
                            onClick={() => commitMove((s) => playCardForEffect(s, card.uid))}
                          >
                            <Zap size={10} /> {def.fuelCost > 0 ? `-${def.fuelCost}F` : 'Play'}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* FUTURE SIGHT CARD STAND (VISIBLE TOP CARD OF DECK) */}
          <div className="dr-future-sight">
            <div className="dr-fs-label">
              <Eye size={12} /> FUTURE SIGHT (NEXT DRAW)
            </div>
            {topCard ? (
              <div className={`dr-fs-card kind-${getDrillerCardDef(topCard.defId).kind}`}>
                <strong>{getDrillerCardDef(topCard.defId).name}</strong>
                <p>{getDrillerCardDef(topCard.defId).description}</p>
              </div>
            ) : (
              <div className="dr-fs-empty">Deck empty — will reshuffle discard ({viewerPlayer.discard.length})</div>
            )}
          </div>
        </div>
      </footer>

      {/* === REPAIR MODAL === */}
      {showRepairModal && (
        <RepairPickerModal
          player={viewerPlayer}
          modeLabel={
            showRepairModal === 'free'
              ? 'Free Repair'
              : isSurfacing
              ? 'Surface Repair (2 Credits)'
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

      {/* === FINAL SCOREBOARD OVERLAY === */}
      {gameState.finished && (
        <div className="modal-backdrop">
          <div className="modal-card" style={{ maxWidth: 840 }}>
            <div style={{ textAlign: 'center', marginBottom: 14 }}>
              <Trophy size={40} color="#fbbf24" />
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
                        <strong>{row.name}</strong>
                        {row.isCorpBot && <span className="dr-bot-pill">BOT</span>}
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
                <button type="button" className="btn btn-primary" onClick={startOfflineGame}>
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
              {modeLabel}: Select any card (such as Hull Damage -2 VP or Worn Actuator -1 VP) to permanently remove from your deck.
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
                  {sec.cards.map((c) => {
                    const def = getDrillerCardDef(c.defId);
                    return (
                      <button
                        key={c.uid}
                        type="button"
                        className={`dr-hand-card kind-${def.kind} dr-repair-choice`}
                        onClick={() => onPick(sec.zone, c.uid)}
                      >
                        <div className="dr-hand-card-top">
                          <strong>{def.name}</strong>
                          {def.vp !== 0 && (
                            <span className={`dr-card-vp ${def.vp < 0 ? 'neg' : ''}`}>
                              {def.vp > 0 ? `+${def.vp}` : def.vp} VP
                            </span>
                          )}
                        </div>
                        <p className="dr-hand-card-desc">{def.description}</p>
                      </button>
                    );
                  })}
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
            deck is <strong>always visible</strong> on your Future Sight stand! During Operations, either{' '}
            <strong>Burn</strong> a card for Fuel (free) or <strong>Pay Fuel</strong> to execute its Moves/Drills/Effects.
          </p>
        </div>
        <div className="dr-rule-card">
          <h4>2. Corridors, Barriers &amp; Floor 4</h4>
          <p>
            Spend Moves to travel between adjacent open floors. Spend Drills to mine loose Mineral cubes (1 Drill each),
            excavate <strong>Corridors</strong> (claim VP + spawn new minerals), or smash <strong>Barriers</strong> from
            the floor directly above. Breaching <strong>Floor 4</strong> permanently expands the Advanced Shop to 5 slots!
          </p>
        </div>
        <div className="dr-rule-card">
          <h4>3. Surfacing, Drones &amp; Overflow</h4>
          <p>
            Ending Operations on the Surface triggers <strong>Surfacing</strong>: your Fuel Tank refills to max, all 3 Drones
            recharge, and you can Sell minerals, Buy cards (Action cards go directly to the <strong>top of your deck</strong>!),
            Upgrade Fuel/Cargo, and Repair junk cards. Underground, exhaust Drones to Sell/Buy/Repair remotely. Mining past
            Cargo capacity pushes gems into <strong>Overflow</strong>, shortening your Progress Track!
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
