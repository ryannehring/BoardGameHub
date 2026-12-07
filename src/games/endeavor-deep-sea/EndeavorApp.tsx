import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  Compass,
  Copy,
  Layers,
  Map,
  Shield,
  Sparkles,
  Trophy,
  Users,
  Wifi,
  ZoomIn,
} from 'lucide-react';
import { SeedBadge, SeedInputRow } from '../../hub/SeedControls';
import { resolveGameSeed } from '../../hub/random';
import { useLanRoom } from '../../hub/useLanRoom';
import { takeAiStep } from './ai';
import {
  DISC_ART,
  DIVE_BACK_ART,
  PLAYER_BOARD_ART,
  SCENARIO_ART,
  SUB_ART,
  WAVE_ART,
  bonusGoalArt,
  diveTokenArt,
  setbackArt,
  teamLeaderArt,
  zoneArt,
} from './assets';
import {
  ATTR_META,
  ATTRIBUTES,
  BONUS_GOALS,
  DEPTH_NAMES,
  FACTION_META,
  FACTIONS,
  FIELD_META,
  SCENARIOS,
  SETBACKS,
  SPECIALISTS,
  attributeLevel,
  attributeVp,
  diveTokenById,
  journalById,
  rewardText,
  scenarioById,
  specialistById,
  zoneById,
} from './data';
import {
  activeActor,
  applyAction,
  availableImpactHexes,
  availableSpecialistsForPlayer,
  computeAllScores,
  createGame,
  evaluateCoopGoals,
  goalMetricForPlayer,
  legalColsForDepth,
  legalDiscoverDepths,
  promptSummary,
  reachableZonesForVessel,
} from './engine';
import type {
  ActionChoice,
  CoopDifficulty,
  EndeavorState,
  FactionId,
  GameAction,
  GameMode,
  ScenarioDef,
} from './types';
import {
  ImpactBoardView,
  JournalCardTile,
  OceanZoneTile,
  SpecialistCardTile,
  ZoomReaderModal,
  referenceGalleryZoom,
  type ZoomSpec,
} from './EndeavorVisuals';
import './endeavorDeepSea.css';

interface SeatConfig {
  name: string;
  faction: FactionId;
  ai: boolean;
}

function defaultSeats(count: number): SeatConfig[] {
  return Array.from({ length: count }, (_, idx) => ({
    name: idx === 0 ? 'Captain 1' : `Expedition AI ${idx}`,
    faction: FACTIONS[idx] ?? 'sharks',
    ai: idx > 0,
  }));
}

function randomRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'DS';
  for (let i = 0; i < 4; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

export const EndeavorDeepSeaApp: React.FC<{
  initialRoomCode: string | null;
  onBackHome: () => void;
}> = ({ initialRoomCode, onBackHome }) => {
  const [setupChannel, setSetupChannel] = useState<'local' | 'lan'>(initialRoomCode ? 'lan' : 'local');
  const [scenarioId, setScenarioId] = useState<ScenarioDef['id']>('mission-1');
  const [gameMode, setGameMode] = useState<GameMode>('competitive');
  const [coopDiff, setCoopDiff] = useState<CoopDifficulty>(5);
  const [playerCount, setPlayerCount] = useState(2);
  const [seats, setSeats] = useState<SeatConfig[]>(() => defaultSeats(2));
  const [seedInput, setSeedInput] = useState('');

  // Active game state & UI selections
  const [game, setGame] = useState<EndeavorState | null>(null);
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  const [selectedVesselId, setSelectedVesselId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'institute' | 'tray' | 'journals' | 'impact'>('institute');
  const [discoverPickDepths, setDiscoverPickDepths] = useState<(1 | 2 | 3 | 4 | 5)[]>([]);
  const [selectedDiscoverZone, setSelectedDiscoverZone] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [zoomSpec, setZoomSpec] = useState<ZoomSpec | null>(null);

  // LAN Setup state
  const [lanName, setLanName] = useState('Oceanographer');
  const [lanRoomInput, setLanRoomInput] = useState(initialRoomCode || '');
  const [lanAiBots, setLanAiBots] = useState(0);
  const [copiedLink, setCopiedLink] = useState(false);

  const onLanSync = useCallback((synced: EndeavorState | null) => {
    setGame(synced);
  }, []);

  const lan = useLanRoom<EndeavorState>({
    gameType: 'endeavor-deep-sea',
    initialRoomCode,
    maxPlayers: 4,
    setLocalState: setGame,
    onStateSync: onLanSync,
  });

  const isLan = Boolean(lan.roomId);
  const isLanHost = Boolean(isLan && lan.lobby && lan.lobby.hostClientId === lan.clientId);
  const myLanSeat = useMemo<number | null>(() => {
    if (!isLan || lan.controlledPlayerId == null) return null;
    const n = Number(lan.controlledPlayerId);
    return Number.isFinite(n) ? n : null;
  }, [isLan, lan.controlledPlayerId]);

  const actor = game ? activeActor(game) : null;
  const actorPlayer = actor != null ? game?.players[actor] : undefined;

  const canActLocally = useMemo(() => {
    if (!game || game.phase === 'game-over' || actor == null) return false;
    if (actorPlayer?.ai) return false;
    if (!isLan) return true;
    return myLanSeat === actor;
  }, [game, actor, actorPlayer, isLan, myLanSeat]);

  const viewerSeat = useMemo<number>(() => {
    if (!game) return 0;
    if (isLan && myLanSeat != null) return myLanSeat;
    if (actor != null && !game.players[actor]?.ai) return actor;
    const firstHuman = game.players.find((p) => !p.ai);
    return firstHuman ? firstHuman.id : 0;
  }, [game, isLan, myLanSeat, actor]);

  const topPending = game?.pending[0] ?? null;

  // Auto-switch helpful tab when a specific prompt arrives
  useEffect(() => {
    if (!game) return;
    if (topPending?.kind === 'impact') setActiveTab('impact');
    else if (topPending?.kind === 'promote' || topPending?.kind === 'reassign') setActiveTab('institute');
    else if (game.phase === 'recruit' && !topPending) setActiveTab('tray');
  }, [game?.phase, topPending?.kind]);

  // Reset discovery selection when prompt changes
  useEffect(() => {
    setDiscoverPickDepths([]);
    setSelectedDiscoverZone(null);
  }, [topPending?.kind]);

  // Auto-select first vessel of acting player
  useEffect(() => {
    if (!game || actor == null) return;
    const p = game.players[actor];
    if (!p) return;
    if (!selectedVesselId || !p.vessels.some((v) => v.id === selectedVesselId)) {
      setSelectedVesselId(p.vessels[0]?.id ?? null);
    }
    if (!selectedZoneId || !game.zones.some((z) => z.zoneId === selectedZoneId)) {
      setSelectedZoneId(p.vessels[0]?.zoneId ?? game.zones[0]?.zoneId ?? null);
    }
  }, [game, actor, selectedVesselId, selectedZoneId]);

  // AI step timer (host-driven in LAN rooms)
  useEffect(() => {
    if (!game || game.phase === 'game-over') return;
    if (isLan && !isLanHost) return;
    const seat = activeActor(game);
    if (seat == null || !game.players[seat]?.ai) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const delay = reduced || game.players.every((p) => p.ai) ? 50 : 340;
    const timer = window.setTimeout(() => {
      const step = (cur: EndeavorState): EndeavorState => {
        const who = activeActor(cur);
        if (who == null || !cur.players[who]?.ai) return cur;
        try {
          return takeAiStep(cur);
        } catch (err) {
          const next = structuredClone(cur);
          next.log = [err instanceof Error ? err.message : 'AI move failed.', ...next.log].slice(0, 60);
          return next;
        }
      };
      if (isLan) {
        void lan.mutateShared(step);
      } else {
        setGame((cur) => (cur ? step(cur) : cur));
      }
    }, delay);
    return () => window.clearTimeout(timer);
  }, [game, isLan, isLanHost, lan]);

  const dispatch = useCallback(
    (action: GameAction) => {
      if (!game) return;
      if (isLan && !canActLocally) {
        setNote('Wait for your turn.');
        return;
      }
      try {
        const next = applyAction(game, action);
        setNote('');
        if (isLan) {
          void lan.mutateShared((cur) => applyAction(cur, action));
        } else {
          setGame(next);
        }
      } catch (err) {
        setNote(err instanceof Error ? err.message : 'Action not available.');
      }
    },
    [game, isLan, canActLocally, lan]
  );

  // Reachable zones for currently active Travel action step
  const activeTravelStep = useMemo(() => {
    if (!game || !canActLocally || topPending?.kind !== 'action-step') return null;
    const idx = topPending.remaining.findIndex((c) => c.options.includes('travel'));
    if (idx < 0) return null;
    return { stepIndex: idx, choice: topPending.remaining[idx]! };
  }, [game, canActLocally, topPending]);

  const reachableZoneIds = useMemo<Set<string>>(() => {
    if (!game || !activeTravelStep || actor == null || !selectedVesselId) return new Set();
    const player = game.players[actor]!;
    return new Set(
      reachableZonesForVessel(game, player, selectedVesselId, activeTravelStep.choice.techBonus ?? 0)
    );
  }, [game, activeTravelStep, actor, selectedVesselId]);

  const liveScores = useMemo(() => (game ? computeAllScores(game) : []), [game]);
  const liveCoop = useMemo(
    () => (game && (game.mode === 'coop' || game.mode === 'solo') ? evaluateCoopGoals(game) : null),
    [game]
  );

  function startLocalGame() {
    const activeCount = gameMode === 'solo' ? 1 : playerCount;
    const list = seats.slice(0, activeCount).map((s, i) => ({
      ...s,
      ai: gameMode === 'solo' && i === 0 ? false : s.ai,
    }));
    setNote('');
    setGame(
      createGame({
        players: list,
        scenarioId,
        mode: gameMode,
        coopDifficulty: coopDiff,
        seed: resolveGameSeed(seedInput),
      })
    );
  }

  async function handleCreateLan() {
    const code = lanRoomInput.trim() || randomRoomCode();
    await lan.createLobby(code, lanName.trim() || 'Captain 1', {
      scenarioId,
      mode: gameMode === 'solo' ? 'competitive' : gameMode,
      coopDifficulty: coopDiff,
    });
  }

  async function handleJoinLan() {
    if (!lanRoomInput.trim()) return;
    await lan.joinRoom(lanRoomInput.trim(), lanName.trim() || 'Explorer');
  }

  async function handleStartLan() {
    if (!lan.lobby) return;
    const members = lan.lobby.members;
    const taken = new Set<FactionId>();
    const players: SeatConfig[] = [];
    const owners: Record<string, string> = {};

    members.forEach((m, idx) => {
      const chosen = m.meta?.faction as FactionId | undefined;
      const faction = chosen && !taken.has(chosen) ? chosen : FACTIONS.find((f) => !taken.has(f)) ?? 'sharks';
      taken.add(faction);
      players.push({ name: m.name || `Captain ${idx + 1}`, faction, ai: false });
      owners[String(idx)] = m.clientId;
    });

    const bots = Math.min(lanAiBots, Math.max(0, 4 - players.length));
    for (let i = 0; i < bots; i++) {
      const faction = FACTIONS.find((f) => !taken.has(f));
      if (!faction) break;
      taken.add(faction);
      players.push({ name: `${FACTION_META[faction].name} AI`, faction, ai: true });
    }

    const scId = (lan.lobby.settings?.scenarioId as ScenarioDef['id'] | undefined) ?? scenarioId;
    const modeSetting = (lan.lobby.settings?.mode as GameMode | undefined) ?? 'competitive';
    const diffSetting = (lan.lobby.settings?.coopDifficulty as CoopDifficulty | undefined) ?? 5;

    const initial = createGame({
      players,
      scenarioId: scId,
      mode: players.length === 1 ? 'solo' : modeSetting,
      coopDifficulty: diffSetting,
      seed: resolveGameSeed(seedInput),
    });
    await lan.startGame(initial, owners);
  }

  function copyInviteLink() {
    if (!lan.roomId) return;
    const url = `${window.location.origin}${window.location.pathname}?game=endeavor-deep-sea&room=${lan.roomId}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 1800);
  }

  // ==================== LAN LOBBY VIEW ====================
  if (isLan && lan.phase === 'lobby' && lan.lobby && !game) {
    const members = lan.lobby.members;
    const me = members.find((m) => m.clientId === lan.clientId);
    const myFaction = (me?.meta?.faction as FactionId | undefined) ?? null;
    const takenByOthers = new Set<FactionId>(
      members
        .filter((m) => m.clientId !== lan.clientId)
        .map((m) => m.meta?.faction as FactionId | undefined)
        .filter((f): f is FactionId => Boolean(f))
    );
    const maxBots = Math.max(0, 4 - members.length);
    const effBots = Math.min(lanAiBots, maxBots);
    const totalSeats = members.length + effBots;
    const lobbySc = (lan.lobby.settings?.scenarioId as ScenarioDef['id'] | undefined) ?? scenarioId;
    const lobbyMode = (lan.lobby.settings?.mode as GameMode | undefined) ?? 'competitive';
    const allReady = members.every((m) => m.ready);

    return (
      <div className="eds">
        <header className="eds-top">
          <button
            type="button"
            className="eds-back"
            onClick={() => {
              void lan.leaveRoom();
              onBackHome();
            }}
          >
            <ArrowLeft size={16} /> Hub
          </button>
          <div className="eds-top-title">
            <span className="eds-kicker">Endeavor: Deep Sea · LAN Lobby</span>
            <h1>Room {lan.roomId}</h1>
          </div>
          <div className="eds-top-right">
            <button type="button" className="eds-btn eds-btn-sm" onClick={copyInviteLink}>
              {copiedLink ? <Check size={14} /> : <Copy size={14} />}
              {copiedLink ? 'Copied Link' : 'Copy Invite Link'}
            </button>
            <span className={`eds-conn ${lan.connected ? 'is-ok' : ''}`}>
              <Wifi size={13} /> {lan.clientsCount} online
            </span>
          </div>
        </header>

        <div className="eds-lobby-grid">
          <section className="eds-card">
            <h2>Select Your Research Institute</h2>
            <div className="eds-faction-grid">
              {FACTIONS.map((fid) => {
                const taken = takenByOthers.has(fid);
                const selected = myFaction === fid;
                return (
                  <div
                    key={fid}
                    className={`eds-fcard ${selected ? 'is-selected' : ''} ${taken ? 'is-taken' : ''}`}
                    style={{ '--fc': FACTION_META[fid].color } as React.CSSProperties}
                    onClick={() => !taken && void lan.updateMember({ meta: { faction: fid } })}
                    role="button"
                    tabIndex={taken ? -1 : 0}
                  >
                    <div className="eds-fcard-art">
                      <img src={teamLeaderArt(fid)} alt={FACTION_META[fid].name} />
                      <img src={SUB_ART[fid]} alt="" className="eds-fcard-sub" />
                    </div>
                    <div className="eds-fcard-info">
                      <strong>{FACTION_META[fid].name}</strong>
                      <small>{FACTION_META[fid].motto}</small>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <aside className="eds-card eds-lobby-side">
            <h3>Expedition Crew ({totalSeats}/4)</h3>
            <div className="eds-member-list">
              {members.map((m) => {
                const fid = m.meta?.faction as FactionId | undefined;
                return (
                  <div key={m.clientId} className="eds-member-row">
                    <div>
                      <strong>
                        {m.name} {m.clientId === lan.lobby?.hostClientId ? '★' : ''}
                      </strong>
                      <small>{fid ? FACTION_META[fid].name : 'Choosing faction…'}</small>
                    </div>
                    <span className={`eds-pill ${m.ready ? 'is-ok' : ''}`}>
                      {m.ready ? 'Ready' : 'Waiting'}
                    </span>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              className={me?.ready ? 'eds-btn is-on' : 'eds-btn'}
              onClick={() => void lan.updateMember({ ready: !me?.ready })}
            >
              {me?.ready ? '✓ Ready — Cancel' : 'Mark Ready'}
            </button>

            {isLanHost ? (
              <div className="eds-host-box">
                <label className="eds-field">
                  <span>Scenario</span>
                  <select
                    value={lobbySc}
                    onChange={(e) =>
                      void lan.updateSettings({
                        ...(lan.lobby?.settings ?? {}),
                        scenarioId: e.target.value,
                      })
                    }
                  >
                    {SCENARIOS.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="eds-field">
                  <span>Mode</span>
                  <select
                    value={lobbyMode}
                    onChange={(e) =>
                      void lan.updateSettings({
                        ...(lan.lobby?.settings ?? {}),
                        mode: e.target.value,
                      })
                    }
                  >
                    <option value="competitive">Competitive (6 Rounds)</option>
                    <option value="coop">Cooperative (Team Goals + Setbacks)</option>
                  </select>
                </label>
                <label className="eds-field">
                  <span>AI Vessels to Add</span>
                  <select value={effBots} onChange={(e) => setLanAiBots(Number(e.target.value))}>
                    {Array.from({ length: maxBots + 1 }, (_, n) => (
                      <option key={n} value={n}>
                        {n} AI {n === 1 ? 'bot' : 'bots'}
                      </option>
                    ))}
                  </select>
                </label>
                <SeedInputRow value={seedInput} onChange={setSeedInput} />
                <button
                  type="button"
                  className="eds-go"
                  disabled={totalSeats < 1 || (!allReady && members.length > 1)}
                  onClick={() => void handleStartLan()}
                >
                  Launch Expedition ({totalSeats}P)
                </button>
              </div>
            ) : (
              <p className="eds-muted">Waiting for host to launch…</p>
            )}

            {lan.error ? <p className="eds-err">{lan.error}</p> : null}
            <button type="button" className="eds-link" onClick={() => void lan.leaveRoom()}>
              Leave Room
            </button>
          </aside>
        </div>

        <ZoomReaderModal item={zoomSpec} onClose={() => setZoomSpec(null)} />
      </div>
    );
  }

  // ==================== SETUP / TITLE VIEW ====================
  if (!game) {
    const activeSeats = gameMode === 'solo' ? seats.slice(0, 1) : seats.slice(0, playerCount);
    const taken = new Set(activeSeats.map((s) => s.faction));
    const duplicate = taken.size !== activeSeats.length;
    const currentSc = scenarioById(scenarioId);

    return (
      <div className="eds">
        <header className="eds-top">
          <button type="button" className="eds-back" onClick={onBackHome}>
            <ArrowLeft size={16} /> Hub
          </button>
          <div className="eds-top-right">
            <button
              type="button"
              className="eds-btn eds-btn-sm"
              onClick={() => setZoomSpec(referenceGalleryZoom(scenarioId, 'sharks'))}
            >
              <BookOpen size={14} /> Inspect Boards &amp; Missions
            </button>
          </div>
        </header>

        <div className="eds-setup-grid">
          <div className="eds-hero-col">
            <span className="eds-kicker">Kennerspiel des Jahres · 1–4 Players</span>
            <h1 className="eds-hero-title">Endeavor: Deep Sea</h1>
            <p className="eds-hero-lede">
              Lead an independent marine research institute across six rounds of ocean discovery. Recruit and promote specialists, expand your submersible fleet into abyssal zones, publish groundbreaking journals, and maximize your positive Impact on the world&apos;s oceans.
            </p>

            <div className="eds-mission-preview">
              <img src={SCENARIO_ART[scenarioId]} alt={currentSc.name} />
              <div className="eds-mission-preview-bar">
                <div>
                  <strong>{currentSc.name}</strong>
                  <small>{currentSc.subtitle}</small>
                </div>
                <button
                  type="button"
                  className="eds-btn eds-btn-sm"
                  onClick={() => setZoomSpec(referenceGalleryZoom(scenarioId, 'sharks'))}
                >
                  <ZoomIn size={13} /> Expand
                </button>
              </div>
            </div>

            <div className="eds-scenario-cards">
              {SCENARIOS.map((sc) => (
                <button
                  key={sc.id}
                  type="button"
                  className={`eds-sc-pill ${scenarioId === sc.id ? 'is-on' : ''}`}
                  onClick={() => setScenarioId(sc.id)}
                >
                  <strong>Mission {sc.number}</strong>
                  <span>{sc.name.replace(/^Mission \d+:\s*/, '')}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="eds-card eds-setup-panel">
            <div className="eds-mode-tabs">
              <button
                type="button"
                className={setupChannel === 'local' ? 'eds-tab-btn is-on' : 'eds-tab-btn'}
                onClick={() => setSetupChannel('local')}
              >
                <Users size={15} /> Local / Solo / vs AI
              </button>
              <button
                type="button"
                className={setupChannel === 'lan' ? 'eds-tab-btn is-on' : 'eds-tab-btn'}
                onClick={() => setSetupChannel('lan')}
              >
                <Wifi size={15} /> LAN Multiplayer (1–4P)
              </button>
            </div>

            {setupChannel === 'local' ? (
              <>
                <div className="eds-row-group">
                  <span className="eds-kicker">Game Mode</span>
                  <div className="eds-chip-row">
                    {(
                      [
                        ['competitive', 'Competitive (2–4P)'],
                        ['coop', 'Cooperative (2–4P)'],
                        ['solo', 'Solo (1P · 7 Rounds)'],
                      ] as const
                    ).map(([m, lbl]) => (
                      <button
                        key={m}
                        type="button"
                        className={`eds-btn eds-btn-sm ${gameMode === m ? 'is-on' : ''}`}
                        onClick={() => {
                          setGameMode(m);
                          if (m !== 'solo' && playerCount < 2) setPlayerCount(2);
                        }}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>

                {gameMode !== 'solo' ? (
                  <div className="eds-row-group">
                    <span className="eds-kicker">Players</span>
                    <div className="eds-chip-row">
                      {[2, 3, 4].map((n) => (
                        <button
                          key={n}
                          type="button"
                          className={`eds-btn eds-btn-sm ${playerCount === n ? 'is-on' : ''}`}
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
                  </div>
                ) : null}

                {gameMode === 'coop' || gameMode === 'solo' ? (
                  <div className="eds-row-group">
                    <span className="eds-kicker">Mission Difficulty (Goals Needed)</span>
                    <div className="eds-chip-row">
                      {(
                        [
                          [4, 'Beginner (4/7)'],
                          [5, 'Intermediate (5/7)'],
                          [6, 'Expert (6/7)'],
                          [7, 'Legendary (7/7)'],
                        ] as const
                      ).map(([d, lbl]) => (
                        <button
                          key={d}
                          type="button"
                          className={`eds-btn eds-btn-sm ${coopDiff === d ? 'is-on' : ''}`}
                          onClick={() => setCoopDiff(d)}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}

                <div className="eds-seats">
                  {activeSeats.map((row, idx) => (
                    <div
                      key={idx}
                      className="eds-seat-row"
                      style={{ '--fc': FACTION_META[row.faction].color } as React.CSSProperties}
                    >
                      <img src={SUB_ART[row.faction]} alt="" className="eds-seat-sub" />
                      <input
                        value={row.name}
                        aria-label={`Player ${idx + 1} name`}
                        onChange={(e) =>
                          setSeats((cur) => cur.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)))
                        }
                      />
                      <select
                        value={row.faction}
                        aria-label={`Player ${idx + 1} faction`}
                        onChange={(e) =>
                          setSeats((cur) =>
                            cur.map((x, i) => (i === idx ? { ...x, faction: e.target.value as FactionId } : x))
                          )
                        }
                      >
                        {FACTIONS.map((f) => (
                          <option key={f} value={f} disabled={f !== row.faction && taken.has(f)}>
                            {FACTION_META[f].name}
                          </option>
                        ))}
                      </select>
                      {gameMode !== 'solo' ? (
                        <label className="eds-check">
                          <input
                            type="checkbox"
                            checked={row.ai}
                            onChange={(e) =>
                              setSeats((cur) => cur.map((x, i) => (i === idx ? { ...x, ai: e.target.checked } : x)))
                            }
                          />
                          AI
                        </label>
                      ) : null}
                    </div>
                  ))}
                </div>

                <SeedInputRow value={seedInput} onChange={setSeedInput} />
                <button type="button" className="eds-go" disabled={duplicate} onClick={startLocalGame}>
                  Launch Expedition
                </button>
                {duplicate ? <p className="eds-err">Each institute must choose a unique faction.</p> : null}
              </>
            ) : (
              <div className="eds-lan-form">
                <p className="eds-muted">
                  Create or join a live 1–4 player LAN room. Play competitively or cooperatively across devices.
                </p>
                <label className="eds-field">
                  <span>Your Name</span>
                  <input value={lanName} onChange={(e) => setLanName(e.target.value)} />
                </label>
                <label className="eds-field">
                  <span>Room Code (optional when hosting)</span>
                  <input
                    value={lanRoomInput}
                    onChange={(e) => setLanRoomInput(e.target.value.toUpperCase())}
                    placeholder="e.g. DS42"
                  />
                </label>
                <div className="eds-chip-row">
                  <button type="button" className="eds-go" onClick={() => void handleCreateLan()}>
                    Create LAN Room
                  </button>
                  <button
                    type="button"
                    className="eds-btn"
                    disabled={!lanRoomInput.trim()}
                    onClick={() => void handleJoinLan()}
                  >
                    Join Room
                  </button>
                </div>
                {lan.error ? <p className="eds-err">{lan.error}</p> : null}
              </div>
            )}
          </div>
        </div>

        <ZoomReaderModal item={zoomSpec} onClose={() => setZoomSpec(null)} />
      </div>
    );
  }

  // ==================== ACTIVE GAME VIEW ====================
  const scenario = scenarioById(game.scenarioId);
  const viewerPlayer = game.players[viewerSeat] ?? game.players[0]!;
  const selectedPlaced = game.zones.find((z) => z.zoneId === selectedZoneId) ?? game.zones[0]!;
  const selectedDef = selectedPlaced ? zoneById(selectedPlaced.zoneId) : null;
  const unclaimedLanSeats = isLan
    ? game.players.filter((p) => !p.ai && !lan.seatOwners[String(p.id)])
    : [];

  const activeStepChoices: ActionChoice[] =
    canActLocally && topPending?.kind === 'action-step' ? topPending.remaining : [];

  return (
    <div className="eds">
      <header className="eds-top">
        <button
          type="button"
          className="eds-back"
          onClick={() => {
            if (isLan) void lan.leaveRoom();
            onBackHome();
          }}
        >
          <ArrowLeft size={16} /> Hub
        </button>

        <div className="eds-top-title">
          <div className="eds-kicker-row">
            <span className="eds-kicker">
              {scenario.name} · Round {game.round}/{game.maxRounds} · {game.phase.toUpperCase()}
            </span>
            <span className="eds-wave-pill" title="Wave Start Player">
              <img src={WAVE_ART} alt="Wave" /> {game.players[game.wavePlayer]?.name}
            </span>
            {isLan ? (
              <span className={`eds-conn ${lan.connected ? 'is-ok' : ''}`}>
                <Wifi size={12} /> {lan.roomId} ({lan.clientsCount})
              </span>
            ) : null}
          </div>
          <h1>{promptSummary(game)}</h1>
        </div>

        <div className="eds-top-right">
          <button
            type="button"
            className="eds-btn eds-btn-sm"
            onClick={() => setZoomSpec(referenceGalleryZoom(game.scenarioId, viewerPlayer.faction))}
          >
            <Map size={14} /> Mission &amp; Mat
          </button>
          <SeedBadge seed={game.seed} />
        </div>
      </header>

      {isLan && myLanSeat == null && unclaimedLanSeats.length > 0 ? (
        <div className="eds-claim-banner">
          <span>Spectating LAN game — claim an open institute:</span>
          {unclaimedLanSeats.map((p) => (
            <button
              key={p.id}
              type="button"
              className="eds-btn eds-btn-sm"
              onClick={() => void lan.claimSeat(String(p.id))}
            >
              Claim {p.name} ({FACTION_META[p.faction].name})
            </button>
          ))}
        </div>
      ) : null}

      <div className="eds-play">
        {game.phase === 'game-over' ? (
          <EndGameScoreboard
            game={game}
            onAgain={() => {
              if (isLan) void lan.leaveRoom();
              setGame(null);
            }}
          />
        ) : (
          <div className="eds-layout">
            {/* ===== MAIN LEFT COLUMN: OCEAN + COMMAND DOCK + SUB-BOARDS ===== */}
            <div className="eds-main">
              {/* Modular 5x5 Ocean Grid */}
              <section className="eds-ocean-panel">
                <div className="eds-ocean-head">
                  <div className="eds-ocean-title">
                    <Compass size={15} />
                    <strong>Modular Ocean Map</strong>
                    <small>
                      {game.zones.length} Zones Discovered · Click any zone to inspect sites or travel
                    </small>
                  </div>
                  <div className="eds-depth-decks">
                    {([1, 2, 3, 4, 5] as const).map((d) => (
                      <span key={d} className="eds-deck-chip" title={DEPTH_NAMES[d]}>
                        D{d}: <b>{game.zoneDecks[d].length}</b>
                      </span>
                    ))}
                  </div>
                </div>

                <div className="eds-ocean-grid">
                  {/* Column Headers A-E */}
                  <div className="eds-grid-corner" />
                  {Array.from({ length: scenario.columns }, (_, col) => (
                    <div key={col} className="eds-col-head">
                      Col {'ABCDE'[col]}
                    </div>
                  ))}

                  {/* Depth Rows 1..5 (render all placed depths + 1 row deeper for discovery) */}
                  {([1, 2, 3, 4, 5] as const)
                    .filter((d) => {
                      const maxPlaced = Math.max(...game.zones.map((z) => z.depth), 2);
                      return d <= Math.min(5, maxPlaced + 1);
                    })
                    .map((depth) => (
                      <React.Fragment key={depth}>
                        <div className={`eds-depth-label d-${depth}`}>
                          <b>D{depth}</b>
                          <small>{DEPTH_NAMES[depth].split(' ')[0]}</small>
                        </div>
                        {Array.from({ length: scenario.columns }, (_, col) => {
                          const placed = game.zones.find((z) => z.depth === depth && z.col === col);
                          if (placed) {
                            const isTravelTarget = Boolean(
                              activeTravelStep && reachableZoneIds.has(placed.zoneId)
                            );
                            const isLaunchTarget = Boolean(
                              canActLocally && topPending?.kind === 'pick-launch' && placed.depth === 1
                            );
                            return (
                              <OceanZoneTile
                                key={`${col}-${depth}`}
                                state={game}
                                placed={placed}
                                selected={selectedZoneId === placed.zoneId}
                                highlightTravel={isTravelTarget}
                                highlightLaunch={isLaunchTarget}
                                onSelect={() => {
                                  if (isLaunchTarget) {
                                    dispatch({ type: 'choose-launch', zoneId: placed.zoneId });
                                    return;
                                  }
                                  if (isTravelTarget && selectedVesselId && activeTravelStep) {
                                    dispatch({
                                      type: 'do-travel',
                                      vesselId: selectedVesselId,
                                      targetZoneId: placed.zoneId,
                                      stepIndex: activeTravelStep.stepIndex,
                                    });
                                    setSelectedZoneId(placed.zoneId);
                                    return;
                                  }
                                  setSelectedZoneId(placed.zoneId);
                                }}
                                onZoom={setZoomSpec}
                              />
                            );
                          }

                          // Empty slot — check if legal placement during discover-place
                          const canPlaceSelectedDiscover = Boolean(
                            canActLocally &&
                              topPending?.kind === 'discover-place' &&
                              selectedDiscoverZone &&
                              zoneById(selectedDiscoverZone).depth === depth &&
                              legalColsForDepth(game, depth).includes(col)
                          );
                          const canDiscoverHere = legalColsForDepth(game, depth).includes(col);

                          return (
                            <button
                              key={`${col}-${depth}`}
                              type="button"
                              className={`eds-zone-empty ${canPlaceSelectedDiscover ? 'is-placeable' : ''} ${canDiscoverHere ? 'is-open' : ''}`}
                              disabled={!canPlaceSelectedDiscover}
                              onClick={() => {
                                if (canPlaceSelectedDiscover && selectedDiscoverZone) {
                                  dispatch({
                                    type: 'discover-place',
                                    zoneId: selectedDiscoverZone,
                                    col,
                                  });
                                }
                              }}
                            >
                              {canPlaceSelectedDiscover ? (
                                <span>Place Here ({'ABCDE'[col]}{depth})</span>
                              ) : (
                                <small>{'ABCDE'[col]}{depth}</small>
                              )}
                            </button>
                          );
                        })}
                      </React.Fragment>
                    ))}
                </div>
              </section>

              {/* ===== CONTEXTUAL COMMAND & ACTION DOCK ===== */}
              <section className="eds-dock">
                <div className="eds-dock-head">
                  <strong>{promptSummary(game)}</strong>
                  {note ? <span className="eds-err">{note}</span> : null}
                </div>

                {!canActLocally ? (
                  <p className="eds-muted">
                    {actorPlayer?.ai
                      ? `${actorPlayer.name} (AI) is executing its expedition orders…`
                      : `Waiting for ${actorPlayer?.name ?? 'other player'}…`}
                  </p>
                ) : (
                  <div className="eds-dock-body">
                    {/* Pending: Attribute Choice */}
                    {(topPending?.kind === 'any-attr' || topPending?.kind === 'lowest-attr') && (
                      <div className="eds-chip-row">
                        {(topPending.kind === 'lowest-attr' ? topPending.options : ATTRIBUTES).map((attr) => (
                          <button
                            key={attr}
                            type="button"
                            className="eds-btn is-accent"
                            style={{ borderColor: ATTR_META[attr].color }}
                            onClick={() => dispatch({ type: 'choose-attr', attr })}
                          >
                            +1 {ATTR_META[attr].name} ({actorPlayer?.attributes[attr] ?? 0} →{' '}
                            {Math.min(12, (actorPlayer?.attributes[attr] ?? 0) + 1)})
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Pending: Promote Specialist */}
                    {topPending?.kind === 'promote' && actorPlayer && (
                      <div className="eds-chip-row">
                        {actorPlayer.specialists
                          .filter((s) => !s.senior)
                          .map((s) => {
                            const d = specialistById(s.defId);
                            return (
                              <button
                                key={s.uid}
                                type="button"
                                className="eds-btn is-accent"
                                onClick={() => dispatch({ type: 'choose-promote', uid: s.uid })}
                              >
                                Promote {d.juniorName} → {d.seniorName}
                              </button>
                            );
                          })}
                        <button
                          type="button"
                          className="eds-btn"
                          onClick={() => dispatch({ type: 'choose-promote', uid: null })}
                        >
                          Skip Promotion
                        </button>
                      </div>
                    )}

                    {/* Pending: Impact Board Hex */}
                    {topPending?.kind === 'impact' && (
                      <p className="eds-hint">
                        Click any glowing hex on the <b>Impact Board</b> tab below to place your Impact marker!
                      </p>
                    )}

                    {/* Pending: Reassign */}
                    {topPending?.kind === 'reassign' && actorPlayer && (
                      <div className="eds-chip-row">
                        <span className="eds-hint">
                          Pick {topPending.remaining} occupied Specialist(s) to reclaim their discs:
                        </span>
                        {actorPlayer.specialists
                          .filter((s) => s.occupied)
                          .map((s) => {
                            const d = specialistById(s.defId);
                            return (
                              <button
                                key={s.uid}
                                type="button"
                                className="eds-btn is-accent"
                                onClick={() => dispatch({ type: 'reassign-pick', uid: s.uid })}
                              >
                                Reclaim {s.senior ? d.seniorName : d.juniorName}
                              </button>
                            );
                          })}
                        <button
                          type="button"
                          className="eds-btn"
                          onClick={() => dispatch({ type: 'reassign-done' })}
                        >
                          Done
                        </button>
                      </div>
                    )}

                    {/* Pending: Dive Token Resolution */}
                    {topPending?.kind === 'dive-resolve' && (() => {
                      const tok = diveTokenById(topPending.tokenId);
                      return (
                        <div className="eds-dive-resolve">
                          <img src={diveTokenArt(tok.id)} alt={tok.name} className="eds-dive-big" />
                          <div>
                            <strong>{tok.name}</strong>
                            <p className="eds-muted">
                              Gain +{tok.research} Research, trigger <b>{tok.effectLabel}</b>, or Store on your mat.
                            </p>
                            <div className="eds-chip-row">
                              <button
                                type="button"
                                className="eds-btn is-accent"
                                onClick={() => dispatch({ type: 'resolve-dive', mode: 'research' })}
                              >
                                +{tok.research} Research
                              </button>
                              <button
                                type="button"
                                className="eds-btn is-accent"
                                onClick={() => dispatch({ type: 'resolve-dive', mode: 'effect' })}
                              >
                                Use Effect: {tok.effectLabel}
                              </button>
                              <button
                                type="button"
                                className="eds-btn"
                                onClick={() => dispatch({ type: 'resolve-dive', mode: 'store' })}
                              >
                                Store for Later
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })()}

                    {/* Pending: Discover Draw (Pick 2 depths) */}
                    {topPending?.kind === 'discover-draw' && (() => {
                      const depths = legalDiscoverDepths(game, topPending.minDepth, topPending.maxDepth);
                      return (
                        <div className="eds-discover-box">
                          <span>
                            Choose 2 depths to draw from ({discoverPickDepths.length}/2 picked):
                          </span>
                          <div className="eds-chip-row">
                            {depths.map((d) => (
                              <button
                                key={d}
                                type="button"
                                className="eds-btn is-accent"
                                onClick={() => {
                                  const next = [...discoverPickDepths, d];
                                  if (next.length === 2) {
                                    dispatch({ type: 'discover-draw', depths: [next[0]!, next[1]!] });
                                    setDiscoverPickDepths([]);
                                  } else {
                                    setDiscoverPickDepths(next);
                                  }
                                }}
                              >
                                Draw Depth {d} ({game.zoneDecks[d].length} left)
                              </button>
                            ))}
                            {discoverPickDepths.length > 0 ? (
                              <button
                                type="button"
                                className="eds-btn eds-btn-sm"
                                onClick={() => setDiscoverPickDepths([])}
                              >
                                Reset
                              </button>
                            ) : null}
                          </div>
                        </div>
                      );
                    })()}

                    {/* Pending: Discover Place (Choose 1 of 2 drawn zones + column) */}
                    {topPending?.kind === 'discover-place' && (
                      <div className="eds-discover-place">
                        <div className="eds-discover-cards">
                          {topPending.drawnIds.map((zid) => {
                            const d = zoneById(zid);
                            const cols = legalColsForDepth(game, d.depth);
                            const isSel = selectedDiscoverZone === zid;
                            return (
                              <div
                                key={zid}
                                className={`eds-discover-card ${isSel ? 'is-on' : ''}`}
                                onClick={() => setSelectedDiscoverZone(zid)}
                              >
                                <img src={zoneArt(zid)} alt={d.name} />
                                <div className="eds-discover-card-info">
                                  <strong>
                                    {d.name} (Depth {d.depth})
                                  </strong>
                                  <small>
                                    Discovery: {d.discoveryBonus.map(rewardText).join(', ') || 'None'}
                                  </small>
                                  <div className="eds-chip-row">
                                    {cols.map((col) => (
                                      <button
                                        key={col}
                                        type="button"
                                        className="eds-btn eds-btn-xs is-accent"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          dispatch({ type: 'discover-place', zoneId: zid, col });
                                        }}
                                      >
                                        Place at {'ABCDE'[col]}{d.depth}
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Pending: Copy Specialist (Robotics Engineer) */}
                    {topPending?.kind === 'copy-specialist' && actorPlayer && (
                      <div className="eds-chip-row">
                        {actorPlayer.specialists
                          .filter((s) => {
                            const d = specialistById(s.defId);
                            const acts = s.senior ? d.seniorActions : d.juniorActions;
                            return acts.length > 0 && !acts.some((a) => a.copySpecialist);
                          })
                          .map((s) => {
                            const d = specialistById(s.defId);
                            return (
                              <button
                                key={s.uid}
                                type="button"
                                className="eds-btn is-accent"
                                onClick={() => dispatch({ type: 'choose-copy', uid: s.uid })}
                              >
                                Copy {s.senior ? d.seniorName : d.juniorName}
                              </button>
                            );
                          })}
                      </div>
                    )}

                    {/* Pending: Action Step (Travel / Sonar / Dive / Conserve / Journal) */}
                    {topPending?.kind === 'action-step' && actorPlayer && (
                      <div className="eds-action-step-box">
                        <div className="eds-step-header">
                          <span>
                            Remaining actions from <b>{topPending.sourceLabel}</b>:
                          </span>
                          {topPending.remaining.map((c, idx) => (
                            <span key={idx} className="eds-step-pill">
                              {c.options.map((o) => o.toUpperCase()).join(' / ')}
                            </span>
                          ))}
                          <button
                            type="button"
                            className="eds-btn eds-btn-xs"
                            onClick={() => dispatch({ type: 'skip-action-step' })}
                          >
                            Done / Skip Remaining
                          </button>
                        </div>

                        {/* Vessel selector for Travel */}
                        {activeTravelStep && actorPlayer.vessels.length > 0 && (
                          <div className="eds-chip-row">
                            <span className="eds-muted">Travel Vessel:</span>
                            {actorPlayer.vessels.map((v, i) => (
                              <button
                                key={v.id}
                                type="button"
                                className={`eds-btn eds-btn-xs ${selectedVesselId === v.id ? 'is-on' : ''}`}
                                onClick={() => setSelectedVesselId(v.id)}
                              >
                                <img src={SUB_ART[actorPlayer.faction]} alt="" className="eds-tiny-sub" />
                                Sub #{i + 1} ({zoneById(v.zoneId).name})
                              </button>
                            ))}
                            <small className="eds-muted">→ Click any highlighted Ocean Zone above</small>
                          </div>
                        )}

                        {/* Site actions for currently selected Ocean Zone */}
                        {selectedPlaced && selectedDef && (
                          <div className="eds-zone-actions-bar">
                            <span className="eds-kicker">
                              Actions in {selectedDef.name} (Depth {selectedDef.depth}):
                            </span>
                            <div className="eds-chip-row">
                              {activeStepChoices.map((choice, stepIdx) => {
                                const hasVesselHere = actorPlayer.vessels.some(
                                  (v) => v.zoneId === selectedPlaced.zoneId
                                );
                                const hasSameDepthVessel = actorPlayer.vessels.some(
                                  (v) =>
                                    game.zones.find((z) => z.zoneId === v.zoneId)?.depth ===
                                    selectedPlaced.depth
                                );
                                const btns: React.ReactNode[] = [];

                                if (choice.options.includes('dive') && hasVesselHere && selectedPlaced.diveTokens.length > 0) {
                                  btns.push(
                                    <button
                                      key={`dive-${stepIdx}`}
                                      type="button"
                                      className="eds-btn eds-btn-sm is-accent"
                                      onClick={() =>
                                        dispatch({
                                          type: 'do-dive',
                                          zoneId: selectedPlaced.zoneId,
                                          stepIndex: stepIdx,
                                        })
                                      }
                                    >
                                      🤿 Dive ({selectedPlaced.diveTokens.length} left)
                                    </button>
                                  );
                                }

                                if (choice.options.includes('sonar') && hasVesselHere && actorPlayer.stagingDiscs >= 1) {
                                  selectedDef.sonarTracks.forEach((tr, ti) => {
                                    const nextSp = tr.spaces.find((sp) => selectedPlaced.discs[sp.id] === undefined);
                                    if (!nextSp) return;
                                    const desc = nextSp.discover
                                      ? `Discover D${nextSp.discover[0]}–${nextSp.discover[1]}`
                                      : (nextSp.rewards ?? []).map(rewardText).join(', ');
                                    btns.push(
                                      <button
                                        key={`sonar-${stepIdx}-${tr.id}`}
                                        type="button"
                                        className="eds-btn eds-btn-sm is-accent"
                                        onClick={() =>
                                          dispatch({
                                            type: 'do-sonar',
                                            zoneId: selectedPlaced.zoneId,
                                            trackId: tr.id,
                                            stepIndex: stepIdx,
                                          })
                                        }
                                      >
                                        📡 Sonar Track {ti + 1}: {desc}
                                      </button>
                                    );
                                  });
                                }

                                if (
                                  choice.options.includes('conserve') &&
                                  (hasVesselHere || (choice.anySameDepth && hasSameDepthVessel)) &&
                                  actorPlayer.stagingDiscs >= 1
                                ) {
                                  selectedDef.conserveSites.forEach((site, ci) => {
                                    if (selectedPlaced.discs[site.id] !== undefined) return;
                                    const cost = Math.max(0, site.cost - (choice.discount ?? 0));
                                    const canPay = actorPlayer.research >= cost;
                                    const rw =
                                      site.rewards.map(rewardText).join(', ') ||
                                      (site.discover ? `Discover D${site.discover[0]}–${site.discover[1]}` : 'Link');
                                    btns.push(
                                      <button
                                        key={`cons-${stepIdx}-${site.id}`}
                                        type="button"
                                        className="eds-btn eds-btn-sm is-accent"
                                        disabled={!canPay}
                                        onClick={() =>
                                          dispatch({
                                            type: 'do-conserve',
                                            zoneId: selectedPlaced.zoneId,
                                            siteId: site.id,
                                            stepIndex: stepIdx,
                                          })
                                        }
                                      >
                                        🐢 Conserve #{ci + 1} (Cost {cost} Res): {rw}
                                      </button>
                                    );
                                  });
                                }

                                if (choice.options.includes('journal') && hasVesselHere && actorPlayer.stagingDiscs >= 1) {
                                  selectedDef.journalSites.forEach((site) => {
                                    if (selectedPlaced.discs[site.id] !== undefined) return;
                                    game.journalDisplay.forEach((jId) => {
                                      const jDef = journalById(jId);
                                      if (!jDef.fields.includes(site.field)) return;
                                      const canPay = actorPlayer.research >= jDef.cost;
                                      btns.push(
                                        <button
                                          key={`j-${stepIdx}-${site.id}-${jId}`}
                                          type="button"
                                          className="eds-btn eds-btn-sm is-accent"
                                          disabled={!canPay}
                                          onClick={() =>
                                            dispatch({
                                              type: 'do-journal',
                                              zoneId: selectedPlaced.zoneId,
                                              siteId: site.id,
                                              journalId: jId,
                                              stepIndex: stepIdx,
                                            })
                                          }
                                        >
                                          📓 Publish &ldquo;{jDef.title.slice(0, 24)}…&rdquo; ({jDef.cost} Res)
                                        </button>
                                      );
                                    });
                                  });
                                }
                                return btns;
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Main Phase Controls when no pending prompt */}
                    {!topPending && game.phase === 'recruit' && (
                      <p className="eds-hint">
                        Select any glowing Specialist in the <b>Specialist Tray</b> below (up to Tier{' '}
                        {attributeLevel(actorPlayer?.attributes.reputation ?? 0)}).
                      </p>
                    )}

                    {!topPending && game.phase === 'activation' && actorPlayer && (
                      <div className="eds-chip-row">
                        {!game.turnActivated ? (
                          <span className="eds-hint">
                            Click any ready Specialist in <b>My Institute</b> (costs 1 disc), use a stored Dive Token, or Pass:
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="eds-go eds-btn-sm"
                            onClick={() => dispatch({ type: 'end-turn' })}
                          >
                            End Turn
                          </button>
                        )}
                        {actorPlayer.storedDiveToken ? (
                          <>
                            <button
                              type="button"
                              className="eds-btn eds-btn-sm"
                              onClick={() => dispatch({ type: 'use-stored-dive', mode: 'research' })}
                            >
                              Spend Dive Token (+{diveTokenById(actorPlayer.storedDiveToken).research} Res)
                            </button>
                            <button
                              type="button"
                              className="eds-btn eds-btn-sm"
                              onClick={() => dispatch({ type: 'use-stored-dive', mode: 'effect' })}
                            >
                              Trigger Dive ({diveTokenById(actorPlayer.storedDiveToken).effectLabel})
                            </button>
                          </>
                        ) : null}
                        {!game.turnActivated ? (
                          <button
                            type="button"
                            className="eds-btn eds-btn-sm"
                            onClick={() => dispatch({ type: 'pass' })}
                          >
                            <Shield size={13} /> Pass Round {game.round}
                          </button>
                        ) : null}
                      </div>
                    )}
                  </div>
                )}
              </section>

              {/* ===== LOWER WORKSPACE TABS (INSTITUTE / SPECIALIST TRAY / JOURNALS / IMPACT BOARD) ===== */}
              <section className="eds-subpanel">
                <div className="eds-subtabs">
                  <button
                    type="button"
                    className={activeTab === 'institute' ? 'eds-tab is-on' : 'eds-tab'}
                    onClick={() => setActiveTab('institute')}
                  >
                    <Sparkles size={14} /> My Institute ({viewerPlayer.name})
                  </button>
                  <button
                    type="button"
                    className={activeTab === 'tray' ? 'eds-tab is-on' : 'eds-tab'}
                    onClick={() => setActiveTab('tray')}
                  >
                    <Layers size={14} /> Specialist Tray
                    {game.phase === 'recruit' && !topPending && canActLocally ? ' ●' : ''}
                  </button>
                  <button
                    type="button"
                    className={activeTab === 'journals' ? 'eds-tab is-on' : 'eds-tab'}
                    onClick={() => setActiveTab('journals')}
                  >
                    <BookOpen size={14} /> Journals ({game.journalDisplay.length} open)
                  </button>
                  <button
                    type="button"
                    className={activeTab === 'impact' ? 'eds-tab is-on' : 'eds-tab'}
                    onClick={() => setActiveTab('impact')}
                  >
                    <Trophy size={14} /> Impact Board &amp; Goals
                    {topPending?.kind === 'impact' && canActLocally ? ' ●' : ''}
                  </button>
                </div>

                {/* TAB 1: MY INSTITUTE (Tracks, Resources, Specialists, Owned Journals) */}
                {activeTab === 'institute' && (
                  <div className="eds-institute">
                    <div className="eds-tracks-grid">
                      {ATTRIBUTES.map((attr) => {
                        const val = viewerPlayer.attributes[attr];
                        const lvl = attributeLevel(val);
                        const vp = attributeVp(val);
                        return (
                          <div
                            key={attr}
                            className="eds-track-card"
                            style={{ '--tc': ATTR_META[attr].color } as React.CSSProperties}
                          >
                            <div className="eds-track-head">
                              <strong>{ATTR_META[attr].name}</strong>
                              <span>
                                Lvl <b>{lvl}</b> · {vp} VP
                              </span>
                            </div>
                            <div className="eds-track-pips">
                              {Array.from({ length: 13 }, (_, idx) => (
                                <span
                                  key={idx}
                                  className={[
                                    'eds-tpip',
                                    idx <= val ? 'is-on' : '',
                                    idx === val ? 'is-cur' : '',
                                    idx === 10 ? 'is-imp' : '',
                                    attr === 'ingenuity' && (idx === 2 || idx === 7) ? 'is-sub' : '',
                                  ].join(' ')}
                                  title={`Space ${idx}`}
                                >
                                  {idx === 10 ? '★' : attr === 'ingenuity' && (idx === 2 || idx === 7) ? '⚓' : idx}
                                </span>
                              ))}
                            </div>
                            <small>{ATTR_META[attr].effect}</small>
                          </div>
                        );
                      })}
                    </div>

                    <div className="eds-res-bar">
                      <div className="eds-res-pill">
                        <span>Staging Discs</span>
                        <div className="eds-disc-row">
                          <img src={DISC_ART[viewerPlayer.faction]} alt="" className="eds-tiny-tok" />
                          <b>{viewerPlayer.stagingDiscs}</b>
                        </div>
                      </div>
                      <div className="eds-res-pill">
                        <span>Research Track (max 12)</span>
                        <b>🧬 {viewerPlayer.research} / 12</b>
                      </div>
                      <div className="eds-res-pill">
                        <span>Vessels Active</span>
                        <b>
                          <img src={SUB_ART[viewerPlayer.faction]} alt="" className="eds-tiny-sub" />{' '}
                          {viewerPlayer.vessels.length} / 3
                        </b>
                      </div>
                      <div className="eds-res-pill">
                        <span>Stored Dive Token</span>
                        {viewerPlayer.storedDiveToken ? (
                          <div className="eds-stored-dive">
                            <img
                              src={diveTokenArt(viewerPlayer.storedDiveToken)}
                              alt=""
                              className="eds-stored-img"
                            />
                            <small>{diveTokenById(viewerPlayer.storedDiveToken).name}</small>
                          </div>
                        ) : (
                          <small className="eds-muted">Empty</small>
                        )}
                      </div>
                      <button
                        type="button"
                        className="eds-btn eds-btn-sm"
                        onClick={() =>
                          setZoomSpec({
                            title: `${FACTION_META[viewerPlayer.faction].name} Player Mat`,
                            subtitle: 'Official attribute tracks, scoring brackets, and vessel unlocks',
                            image: PLAYER_BOARD_ART[viewerPlayer.faction],
                          })
                        }
                      >
                        <ZoomIn size={13} /> Mat Art
                      </button>
                    </div>

                    <div className="eds-spec-section">
                      <span className="eds-kicker">
                        Your Specialists ({viewerPlayer.specialists.length}) — Click a ready Specialist to activate
                      </span>
                      <div className="eds-spec-row">
                        {viewerPlayer.specialists.map((sp) => {
                          const canActivate = Boolean(
                            canActLocally &&
                              actor === viewerPlayer.id &&
                              game.phase === 'activation' &&
                              !topPending &&
                              !game.turnActivated &&
                              !sp.occupied &&
                              viewerPlayer.stagingDiscs >= 1
                          );
                          const canPromote = Boolean(
                            canActLocally &&
                              actor === viewerPlayer.id &&
                              topPending?.kind === 'promote' &&
                              !sp.senior
                          );
                          const canReassign = Boolean(
                            canActLocally &&
                              actor === viewerPlayer.id &&
                              topPending?.kind === 'reassign' &&
                              sp.occupied
                          );
                          return (
                            <SpecialistCardTile
                              key={sp.uid}
                              defId={sp.defId}
                              senior={sp.senior}
                              occupied={sp.occupied}
                              faction={viewerPlayer.faction}
                              selectable={canActivate || canPromote || canReassign}
                              highlightLabel={
                                canPromote
                                  ? 'Promote'
                                  : canReassign
                                    ? 'Reclaim'
                                    : canActivate
                                      ? 'Activate'
                                      : undefined
                              }
                              onClick={() => {
                                if (canPromote) dispatch({ type: 'choose-promote', uid: sp.uid });
                                else if (canReassign) dispatch({ type: 'reassign-pick', uid: sp.uid });
                                else if (canActivate) dispatch({ type: 'activate-specialist', uid: sp.uid });
                              }}
                              onZoom={setZoomSpec}
                            />
                          );
                        })}
                      </div>
                    </div>

                    {viewerPlayer.journals.length > 0 ? (
                      <div className="eds-spec-section">
                        <span className="eds-kicker">Published Journals ({viewerPlayer.journals.length})</span>
                        <div className="eds-journal-row">
                          {viewerPlayer.journals.map((j) => {
                            const canSlot = Boolean(
                              canActLocally &&
                                actor === viewerPlayer.id &&
                                game.phase === 'activation' &&
                                !topPending &&
                                !game.turnActivated &&
                                viewerPlayer.stagingDiscs >= 1
                            );
                            return (
                              <JournalCardTile
                                key={j.defId}
                                journalId={j.defId}
                                usedSlots={j.usedSlots}
                                faction={viewerPlayer.faction}
                                onSlotClick={
                                  canSlot
                                    ? (slotIndex) =>
                                        dispatch({
                                          type: 'activate-journal',
                                          journalId: j.defId,
                                          slotIndex,
                                        })
                                    : undefined
                                }
                                onZoom={setZoomSpec}
                              />
                            );
                          })}
                        </div>
                      </div>
                    ) : null}
                  </div>
                )}

                {/* TAB 2: SPECIALIST TRAY (Tiers 1–5) */}
                {activeTab === 'tray' && (() => {
                  const legalIds =
                    canActLocally && game.phase === 'recruit' && !topPending && actor != null
                      ? new Set(availableSpecialistsForPlayer(game, actor))
                      : new Set<string>();
                  return (
                    <div className="eds-tray">
                      {([1, 2, 3, 4] as const).map((tier) => (
                        <div key={tier} className="eds-tray-col">
                          <span className="eds-kicker">Tier {tier}</span>
                          {SPECIALISTS.filter((s) => s.tier === tier).map((sp) => {
                            const left = game.specialistSupply[sp.id] ?? 0;
                            const pickable = legalIds.has(sp.id);
                            return (
                              <SpecialistCardTile
                                key={sp.id}
                                defId={sp.id}
                                supplyCount={left}
                                selectable={pickable}
                                highlightLabel={pickable ? 'Recruit' : undefined}
                                onClick={() => pickable && dispatch({ type: 'recruit', defId: sp.id })}
                                onZoom={setZoomSpec}
                              />
                            );
                          })}
                        </div>
                      ))}
                      <div className="eds-tray-col">
                        <span className="eds-kicker">Tier 5 (Unique)</span>
                        {game.tier5Pockets.map((pocket, pi) => {
                          const topId = pocket[0];
                          if (!topId) {
                            return (
                              <div key={pi} className="eds-empty-slot">
                                Empty
                              </div>
                            );
                          }
                          const pickable = legalIds.has(topId);
                          return (
                            <SpecialistCardTile
                              key={`${pi}-${topId}`}
                              defId={topId}
                              supplyCount={pocket.length}
                              selectable={pickable}
                              highlightLabel={pickable ? 'Recruit' : undefined}
                              onClick={() => pickable && dispatch({ type: 'recruit', defId: topId })}
                              onZoom={setZoomSpec}
                            />
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

                {/* TAB 3: JOURNAL DISPLAY */}
                {activeTab === 'journals' && (
                  <div className="eds-journals-tab">
                    <div className="eds-ocean-head">
                      <span className="eds-kicker">
                        Available Journals ({game.journalDeck.length} left in deck)
                      </span>
                      <small className="eds-muted">
                        Match a Field symbol on an unoccupied Journal site in a zone with your Vessel.
                      </small>
                    </div>
                    <div className="eds-journal-row">
                      {game.journalDisplay.map((jId) => (
                        <JournalCardTile key={jId} journalId={jId} onZoom={setZoomSpec} />
                      ))}
                    </div>
                  </div>
                )}

                {/* TAB 4: IMPACT BOARD & MISSION GOALS */}
                {activeTab === 'impact' && (
                  <div className="eds-impact-tab">
                    <ImpactBoardView
                      state={game}
                      canPick={Boolean(canActLocally && topPending?.kind === 'impact')}
                      legalHexIds={availableImpactHexes(game)}
                      onPickHex={(hexId) => dispatch({ type: 'choose-impact', hexId })}
                      onZoomMission={() =>
                        setZoomSpec(referenceGalleryZoom(game.scenarioId, viewerPlayer.faction))
                      }
                    />

                    <div className="eds-goals-grid">
                      {scenario.goals.map((g) => (
                        <div key={g.id} className="eds-goal-card">
                          <strong>{g.title}</strong>
                          <small>{g.description}</small>
                          <div className="eds-goal-bars">
                            {game.players.map((p) => (
                              <span
                                key={p.id}
                                style={{ borderColor: FACTION_META[p.faction].color }}
                              >
                                {p.name}: <b>{goalMetricForPlayer(game, p.id, g.metric)}</b>
                              </span>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>

                    {liveCoop ? (
                      <div className="eds-coop-panel">
                        <h4>
                          Co-op / Solo Mission Progress ({liveCoop.achieved}/{liveCoop.needed} Goals Met)
                        </h4>
                        <div className="eds-coop-list">
                          {liveCoop.details.map((d, i) => (
                            <div key={i} className={`eds-coop-row ${d.met ? 'is-met' : ''}`}>
                              <span>
                                {d.met ? '✓ ' : '○ '}
                                {d.title}
                              </span>
                              <b>
                                {d.current} / {d.target}
                              </b>
                            </div>
                          ))}
                        </div>
                        {game.activeBonusGoals.length > 0 ? (
                          <div className="eds-coop-cards">
                            {game.activeBonusGoals.map((bgId) => {
                              const bg = BONUS_GOALS.find((b) => b.id === bgId);
                              return (
                                <button
                                  key={bgId}
                                  type="button"
                                  className="eds-mini-coop-card"
                                  onClick={() =>
                                    setZoomSpec({
                                      title: bg?.title ?? bgId,
                                      subtitle: 'Co-op Bonus Goal',
                                      image: bonusGoalArt(bgId),
                                    })
                                  }
                                >
                                  <img src={bonusGoalArt(bgId)} alt={bg?.title ?? bgId} />
                                </button>
                              );
                            })}
                            {game.triggeredSetbacks.map((sbId) => {
                              const sb = SETBACKS.find((s) => s.id === sbId);
                              return (
                                <button
                                  key={sbId}
                                  type="button"
                                  className="eds-mini-coop-card"
                                  onClick={() =>
                                    setZoomSpec({
                                      title: sb?.title ?? sbId,
                                      subtitle: 'Setback Card',
                                      image: setbackArt(sbId),
                                    })
                                  }
                                >
                                  <img src={setbackArt(sbId)} alt={sb?.title ?? sbId} />
                                </button>
                              );
                            })}
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                )}
              </section>
            </div>

            {/* ===== RIGHT SIDEBAR: CREW OVERVIEW + ZONE INSPECTOR + LOG ===== */}
            <aside className="eds-rail">
              {game.players.map((p) => {
                const sc = liveScores.find((s) => s.seat === p.id);
                const isAct = actor === p.id;
                return (
                  <article
                    key={p.id}
                    className={`eds-pcard ${isAct ? 'is-turn' : ''} ${p.passed ? 'is-passed' : ''}`}
                    style={{ '--fc': FACTION_META[p.faction].color } as React.CSSProperties}
                  >
                    <header className="eds-pcard-head">
                      <img src={DISC_ART[p.faction]} alt="" className="eds-pcard-emblem" />
                      <div className="eds-pcard-who">
                        <strong>
                          {p.name}
                          {p.ai ? <span className="eds-tag">AI</span> : null}
                          {p.passed ? <span className="eds-tag">PASS</span> : null}
                        </strong>
                        <small>{FACTION_META[p.faction].name}</small>
                      </div>
                      <div className="eds-pcard-vp">
                        <b>{sc?.total ?? 0}</b>
                        <span>VP</span>
                      </div>
                    </header>
                    <div className="eds-pcard-attrs">
                      {ATTRIBUTES.map((at) => (
                        <span key={at} style={{ color: ATTR_META[at].color }} title={ATTR_META[at].name}>
                          {ATTR_META[at].short} <b>{p.attributes[at]}</b>
                        </span>
                      ))}
                    </div>
                    <div className="eds-pcard-meta">
                      <span>Discs: <b>{p.stagingDiscs}</b></span>
                      <span>Res: <b>{p.research}</b></span>
                      <span>Subs: <b>{p.vessels.length}</b></span>
                      <span>Specs: <b>{p.specialists.length}</b></span>
                    </div>
                  </article>
                );
              })}

              {/* Selected Ocean Zone Inspector */}
              {selectedPlaced && selectedDef && (
                <section className="eds-card eds-zone-inspector">
                  <div className="eds-insp-head">
                    <div>
                      <strong>{selectedDef.name}</strong>
                      <small>
                        Depth {selectedDef.depth} · Col {'ABCDE'[selectedPlaced.col]}
                      </small>
                    </div>
                    <button
                      type="button"
                      className="eds-btn eds-btn-xs"
                      onClick={() =>
                        setZoomSpec({
                          title: selectedDef.name,
                          subtitle: `Depth ${selectedDef.depth} Ocean Zone`,
                          image: zoneArt(selectedDef.id),
                        })
                      }
                    >
                      <ZoomIn size={12} /> Expand
                    </button>
                  </div>
                  <p className="eds-insp-line">
                    <b>Arrival:</b> {selectedDef.arrivalBonus.map(rewardText).join(', ') || 'None'}
                  </p>
                  {selectedDef.diveCount ? (
                    <p className="eds-insp-line">
                      <b>Dive Site:</b> {selectedPlaced.diveTokens.length}/{selectedDef.diveCount} tokens
                      {selectedDef.diveBonus?.length
                        ? ` (+${selectedDef.diveBonus.map(rewardText).join(', ')})`
                        : ''}
                    </p>
                  ) : null}
                  {selectedDef.journalSites.length > 0 ? (
                    <p className="eds-insp-line">
                      <b>Journals:</b>{' '}
                      {selectedDef.journalSites
                        .map(
                          (j) =>
                            `${FIELD_META[j.field].glyph} ${FIELD_META[j.field].name}${selectedPlaced.discs[j.id] !== undefined ? ' ✓' : ''}`
                        )
                        .join(', ')}
                    </p>
                  ) : null}
                  {selectedDef.conserveSites.length > 0 ? (
                    <p className="eds-insp-line">
                      <b>Conserve:</b>{' '}
                      {selectedDef.conserveSites
                        .map(
                          (c) =>
                            `${c.cost}🧬→${c.rewards.map(rewardText).join('+') || 'Discover'}${selectedPlaced.discs[c.id] !== undefined ? ' ✓' : ''}`
                        )
                        .join(' · ')}
                    </p>
                  ) : null}
                  {selectedDef.specialRule ? (
                    <p className="eds-insp-special">★ {selectedDef.specialRule}</p>
                  ) : null}
                </section>
              )}

              {/* Expedition Log */}
              <section className="eds-card eds-log-box">
                <span className="eds-kicker">Expedition Log</span>
                <div className="eds-log-lines">
                  {game.log.slice(0, 14).map((line, i) => (
                    <span key={`${i}-${line}`}>{line}</span>
                  ))}
                </div>
              </section>
            </aside>
          </div>
        )}
      </div>

      <ZoomReaderModal item={zoomSpec} onClose={() => setZoomSpec(null)} />
    </div>
  );
};

const EndGameScoreboard: React.FC<{ game: EndeavorState; onAgain: () => void }> = ({
  game,
  onAgain,
}) => {
  const scenario = scenarioById(game.scenarioId);
  return (
    <div className="eds-card eds-scoreboard">
      <h2>
        {game.coopResult
          ? game.coopResult.won
            ? 'Mission Accomplished!'
            : 'Mission Incomplete'
          : 'Expedition Complete — Final Scores'}
      </h2>

      {game.coopResult ? (
        <div className="eds-coop-summary">
          <p>
            Achieved <b>{game.coopResult.achieved}</b> of <b>{game.coopResult.needed}</b> required goals:
          </p>
          <div className="eds-coop-list">
            {game.coopResult.details.map((d, i) => (
              <div key={i} className={`eds-coop-row ${d.met ? 'is-met' : ''}`}>
                <span>
                  {d.met ? '✓ ' : '✗ '}
                  {d.title}
                </span>
                <b>
                  {d.current} / {d.target}
                </b>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div className="eds-score-table">
        <div className="eds-score-row is-head">
          <span>Institute</span>
          <span>Tracks</span>
          <span>Impact</span>
          <span>Jrnl + T5</span>
          <span>Goals</span>
          <span>Left</span>
          <span>Total</span>
        </div>
        {game.scores.map((row, idx) => {
          const p = game.players[row.seat];
          if (!p) return null;
          return (
            <div key={row.seat} className={`eds-score-row ${idx === 0 ? 'is-winner' : ''}`}>
              <span className="eds-score-who">
                <img src={DISC_ART[p.faction]} alt="" className="eds-tiny-tok" />
                <b>
                  #{idx + 1} {p.name}
                </b>
              </span>
              <span>{row.attributes}</span>
              <span>{row.impact}</span>
              <span>{row.journals + row.tier5}</span>
              <span>{row.goals.reduce((a, b) => a + b, 0)}</span>
              <span>{row.leftovers}</span>
              <b className="eds-score-tot">{row.total} VP</b>
            </div>
          );
        })}
      </div>

      <p className="eds-muted">Scenario: {scenario.name}</p>
      <button type="button" className="eds-go" onClick={onAgain}>
        New Expedition
      </button>
    </div>
  );
};
