import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Crosshair,
  HelpCircle,
  Radio,
  Snowflake,
  Swords,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  ActiveRoomSummary,
  createLanLobby,
  fetchActiveRooms,
  fetchRoomState,
  getClientId,
  joinLanLobby,
  leaveLanLobby,
  LobbyState,
  RoomSyncPayload,
  sanitizeRoomCode,
  setUrlParams,
  startLanLobbyGame,
  subscribeToRoom,
  updateLobbySettings,
} from '../../hub/lanSync';
import { useRoomMoves } from '../../hub/useRoomMoves';
import {
  airReady,
  attackUnit,
  attacksRemaining,
  callAirSupport,
  canEvacuate,
  canExit,
  canLeaveOfficer,
  canPassForAttrition,
  canSkipDeploy,
  cancelAim,
  cardDef,
  cardLabel,
  chooseAimTarget,
  chooseSection,
  confirmFleet,
  createHothGame,
  deployUnit,
  discardRidgeCard,
  endTurn,
  evacuateOfficer,
  exitUnit,
  fireIonCannon,
  hexKey,
  LEADERS,
  leaderName,
  leaveOfficer,
  legalDeployHexes,
  legalTargets,
  lockMovement,
  lockOrders,
  moveUnit,
  orderLimit,
  passForAttrition,
  playableCardIds,
  playCampaign,
  playCommand,
  reachableHexes,
  rematch,
  resolveStrike,
  RULE_LINES,
  SCENARIO_BY_ID,
  SCENARIOS,
  sectionsOf,
  skipBreakthrough,
  skipDeploy,
  takeAiTurn,
  takeBreakthrough,
  takeDiscard,
  toggleOrder,
  UNIT_STATS,
  type HothState,
  type LeaderId,
  type ScenarioId,
  type Section,
  type Side,
  type StepResult,
} from './hothEngine';
import './hothTheme.css';

interface HothAppProps {
  initialRoomCode: string | null;
  onBackHome: () => void;
}

function hexSize(state: HothState): number {
  return state.maxCol - state.minCol > 10 ? 20 : 27;
}

function hexCenter(state: HothState, col: number, row: number): { x: number; y: number } {
  const size = hexSize(state);
  const colIndex = col - state.minCol;
  const rowIndex = row - state.minRow;
  return {
    x: size * Math.sqrt(3) * (colIndex + 0.5 * (row & 1)) + size + 18,
    y: size * 1.5 * rowIndex + size + 24,
  };
}

function hexPoints(cx: number, cy: number, size: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i += 1) {
    const angle = (Math.PI / 180) * (60 * i - 30);
    pts.push(`${cx + size * Math.cos(angle)},${cy + size * Math.sin(angle)}`);
  }
  return pts.join(' ');
}

function boardSize(state: HothState): { width: number; height: number } {
  const size = hexSize(state);
  const width = hexCenter(state, state.maxCol, state.minRow).x + size + 20;
  const height = hexCenter(state, state.minCol, state.maxRow).y + size + 16;
  return { width, height };
}

const TERRAIN_LABEL: Record<string, string> = {
  crevasse: 'ice',
  rocks: 'rock',
  serac: 'serac',
  trench: 'trench',
  building: 'bldg',
  wreckage: 'wreck',
  ridge: 'ridge',
};

function isScenarioId(value: unknown): value is ScenarioId {
  return typeof value === 'string' && SCENARIOS.some((scenario) => scenario.id === value);
}

function campaignReady(state: HothState, uid: string): boolean {
  const kind = cardDef(uid).campaign;
  if (!kind || state.aim) return false;
  if (kind === 'special-orders') {
    return state.phase === 'play' && state.players[state.active].discard.length > 0;
  }
  if (kind === 'combat-experience' || kind === 'air-support' || kind === 'reserve' || kind === 'desperate') {
    return state.phase === 'play';
  }
  if (kind === 'reroll') return state.phase === 'move' || state.phase === 'battle';
  if (kind === 'scout') return state.phase === 'order';
  if (kind === 'incursion' || kind === 'rout') return state.phase === 'battle';
  if (state.phase !== 'battle' || !state.lastRoll || state.lastRoll.retreats <= 0) return false;
  return state.units.some((unit) => unit.id === state.lastRoll?.targetId && unit.figures > 0);
}

function BattleMap({
  state,
  selectedId,
  onHex,
}: {
  state: HothState;
  selectedId: string | null;
  onHex: (col: number, row: number) => void;
}) {
  const moveHexes = new Set<string>();
  const targets = new Set<string>();
  if ((state.phase === 'move' || state.phase === 'relocate') && selectedId) {
    for (const hex of reachableHexes(state, selectedId)) moveHexes.add(hexKey(hex.col, hex.row));
  }
  if (state.phase === 'deploy') {
    for (const hex of legalDeployHexes(state)) moveHexes.add(hexKey(hex.col, hex.row));
  }
  if (state.phase === 'battle' && selectedId) {
    for (const id of legalTargets(state, selectedId)) targets.add(id);
  }
  const size = hexSize(state);
  const board = boardSize(state);
  const cells: { col: number; row: number }[] = [];
  for (let row = state.minRow; row <= state.maxRow; row += 1) {
    for (let col = state.minCol; col <= state.maxCol; col += 1) cells.push({ col, row });
  }
  const labelRow = state.minRow;

  return (
    <svg
      viewBox={`0 0 ${board.width} ${board.height}`}
      style={{ width: '100%', height: 'auto', maxWidth: 860, display: 'block' }}
    >
      <text x={hexCenter(state, 1, labelRow).x} y={16} textAnchor="middle" fill="#7dd3fc" fontSize="11" fontWeight="700">
        LEFT
      </text>
      <text x={hexCenter(state, 4, labelRow).x} y={16} textAnchor="middle" fill="#e8c170" fontSize="11" fontWeight="700">
        CENTER
      </text>
      <text x={hexCenter(state, 8, labelRow).x} y={16} textAnchor="middle" fill="#fb923c" fontSize="11" fontWeight="700">
        RIGHT
      </text>
      {cells.map(({ col, row }) => {
        const { x, y } = hexCenter(state, col, row);
        const key = hexKey(col, row);
        const terrain = state.terrain[key] ?? 'open';
        const unit = state.units.find((item) => item.col === col && item.row === row && item.figures > 0);
        const structure = state.structures.find((item) => item.alive && item.col === col && item.row === row);
        const officerHere = state.officer?.col === col && state.officer?.row === row;
        const ordered = Boolean(unit && state.orderedIds.includes(unit.id));
        const selected = unit?.id === selectedId;
        const move = moveHexes.has(key);
        const shot = Boolean((unit && targets.has(unit.id)) || (structure && targets.has(structure.id)));
        const sections = sectionsOf(col, row);
        const shared = sections.length > 1;
        const fill =
          terrain === 'ridge'
            ? '#3d5c78'
            : terrain === 'rocks'
              ? '#5a4638'
              : terrain === 'crevasse'
                ? '#071018'
                : terrain === 'serac'
                  ? '#8aa0b4'
                  : terrain === 'trench'
                    ? '#1c3d34'
                    : terrain === 'building'
                      ? '#6b4a32'
                      : terrain === 'wreckage'
                        ? '#4a3028'
                        : shared
                          ? '#1d4e68'
                          : sections.includes('center')
                            ? '#17344c'
                            : '#143044';
        const stroke = selected
          ? '#ffffff'
          : shot
            ? '#f43f5e'
            : move
              ? '#34d399'
              : ordered
                ? '#f7d98c'
                : 'rgba(186, 214, 236, 0.28)';
        const terrainLabel = TERRAIN_LABEL[terrain];
        return (
          <g key={key} onClick={() => onHex(col, row)} style={{ cursor: 'pointer' }}>
            <polygon points={hexPoints(x, y, size)} fill={fill} stroke={stroke} strokeWidth={selected || shot || move ? 2.4 : 1} />
            {terrainLabel && !unit && !structure && !officerHere && (
              <text x={x} y={y + 4} textAnchor="middle" fill="#d6d3d1" fontSize="8">
                {terrainLabel}
              </text>
            )}
            {officerHere && (
              <text x={x} y={y - (size > 22 ? 16 : 12)} textAnchor="middle" fill="#f7d98c" fontSize="8" fontWeight="700">
                OFF
              </text>
            )}
            {structure && !unit && (
              <text x={x} y={y + 3} textAnchor="middle" fill="#f8fafc" fontSize="8" fontWeight="700">
                {structure.kind === 'ion' ? 'ION' : 'SHLD'}
              </text>
            )}
            {unit && (
              <>
                <circle
                  cx={x}
                  cy={y - 2}
                  r={size > 22 ? 12 : 9}
                  fill={unit.side === 'rebel' ? '#c2410c' : '#0e7490'}
                  stroke={unit.side === 'rebel' ? '#fdba74' : '#a5f3fc'}
                />
                <text x={x} y={y + 2} textAnchor="middle" fill="#f8fafc" fontSize="9" fontWeight="700">
                  {UNIT_STATS[unit.kind].short}
                </text>
                {unit.badge && (
                  <text x={x + (size > 22 ? 14 : 11)} y={y - 8} textAnchor="middle" fill="#fde68a" fontSize="8" fontWeight="700">
                    {unit.badge === 'shock' ? 'SH' : unit.badge === 'eweb' ? 'EW' : unit.badge === 'scout' ? 'SC' : 'EL'}
                  </text>
                )}
                <text x={x} y={y + (size > 22 ? 16 : 13)} textAnchor="middle" fill="#e2e8f0" fontSize="9">
                  {unit.figures}
                  {unit.medalValue > 1 ? ` · ${unit.medalValue}★` : ''}
                  {unit.pinned ? ' · pin' : ''}
                </text>
              </>
            )}
          </g>
        );
      })}
    </svg>
  );
}

export const HothApp: React.FC<HothAppProps> = ({ initialRoomCode, onBackHome }) => {
  const clientIdRef = useRef(getClientId());
  const clientId = clientIdRef.current;

  const [state, setState] = useState<HothState | null>(null);
  const [lanRoomId, setLanRoomId] = useState<string | null>(null);
  const [lanPhase, setLanPhase] = useState<'lobby' | 'playing' | null>(null);
  const [lobbyState, setLobbyState] = useState<LobbyState | null>(null);
  const [seatOwners, setSeatOwners] = useState<Record<string, string>>({});
  const [lanConnected, setLanConnected] = useState(false);
  const [lanClientsCount, setLanClientsCount] = useState(1);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeRooms, setActiveRooms] = useState<ActiveRoomSummary[]>([]);
  const [setupMode, setSetupMode] = useState<'local' | 'ai' | 'lan'>('ai');
  const [scenarioId, setScenarioId] = useState<ScenarioId>('scout-mission');
  const [rebelName, setRebelName] = useState('Rebel Alliance');
  const [empireName, setEmpireName] = useState('Galactic Empire');
  const [humanSide, setHumanSide] = useState<Side>('rebel');
  const [rebelLeader, setRebelLeader] = useState<LeaderId>('leia');
  const [empireLeader, setEmpireLeader] = useState<LeaderId>('veers');
  const [fleetPick, setFleetPick] = useState<string[]>([]);
  const [myName, setMyName] = useState('Player 1');
  const [roomCodeInput, setRoomCodeInput] = useState(initialRoomCode || 'HOTH');
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);
  const [revealedKey, setRevealedKey] = useState('');
  const [showHelp, setShowHelp] = useState(false);

  const showRoomSnapshot = useCallback((payload: RoomSyncPayload<HothState>) => {
    setLanClientsCount(payload.connectedClients || 1);
    setLanPhase(payload.phase);
    setLobbyState(payload.lobby);
    setSeatOwners(payload.seatOwners || {});
    if (payload.phase === 'playing' && payload.state) setState(payload.state);
    else if (payload.phase === 'lobby') setState(null);
  }, []);

  const { applySnapshot: applyRoomSnapshot, enterRoom, mutateShared, roomInstanceId } = useRoomMoves<HothState>(
    lanRoomId, 'battle-of-hoth', clientId, showRoomSnapshot, setErrorMsg, setState
  );

  useEffect(() => {
    if (state || lanRoomId) return;
    let alive = true;
    const load = async () => {
      const list = await fetchActiveRooms('battle-of-hoth');
      if (alive) setActiveRooms(list);
    };
    load();
    const timer = setInterval(load, 3500);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [state, lanRoomId]);

  useEffect(() => {
    if (!initialRoomCode) return;
    let alive = true;
    fetchRoomState<HothState>(initialRoomCode).then(async (existing) => {
      if (!alive || !existing || existing.gameType !== 'battle-of-hoth') return;
      if (existing.phase === 'lobby') {
        const res = await joinLanLobby<HothState>(initialRoomCode, clientId);
        if (alive && res.data) {
          setLanRoomId(res.data.roomId);
          setUrlParams('battle-of-hoth', res.data.roomId);
          enterRoom(res.data);
        }
      } else if (existing.phase === 'playing' && existing.state) {
        setLanRoomId(existing.roomId);
        setUrlParams('battle-of-hoth', existing.roomId);
        enterRoom(existing);
      }
    });
    return () => {
      alive = false;
    };
  }, [initialRoomCode, clientId, enterRoom]);

  useEffect(() => {
    if (!lanRoomId || !roomInstanceId) {
      setLanConnected(false);
      return;
    }
    return subscribeToRoom<HothState>(lanRoomId, {
      onSync: (payload) => {
        setLanClientsCount(payload.connectedClients || 1);
        applyRoomSnapshot(payload);
      },
      onPresence: (count) => setLanClientsCount(count || 1),
      onStatusChange: (ok) => setLanConnected(ok),
    }, roomInstanceId);
  }, [lanRoomId, roomInstanceId, applyRoomSnapshot]);

  useEffect(() => {
    if (!state || state.phase === 'over') return;
    if (!state.players[state.active].isAi) return;
    const timer = setTimeout(() => mutateShared((current) => takeAiTurn(current)), 550);
    return () => clearTimeout(timer);
  }, [state, mutateShared]);

  useEffect(() => {
    setSelectedUnitId(null);
    setFleetPick([]);
  }, [state?.turn, state?.phase, state?.active]);

  useEffect(() => {
    const settings = lobbyState?.settings;
    if (!settings) return;
    const picked = settings.scenarioId;
    if (isScenarioId(picked)) setScenarioId(picked);
    const rebel = LEADERS.find((leader) => leader.id === settings.rebelLeader && leader.side === 'rebel');
    const empire = LEADERS.find((leader) => leader.id === settings.empireLeader && leader.side === 'empire');
    if (rebel) setRebelLeader(rebel.id);
    if (empire) setEmpireLeader(empire.id);
  }, [lobbyState]);

  const controlled = useMemo<0 | 1 | null>(() => {
    if (!lanRoomId || !state) return null;
    for (const [pid, owner] of Object.entries(seatOwners)) {
      if (owner === clientId) {
        const index = state.players.findIndex((player) => player.id === pid);
        if (index === 0 || index === 1) return index;
      }
    }
    return null;
  }, [lanRoomId, state, seatOwners, clientId]);

  const commit = (result: StepResult) => {
    if (!result.ok) {
      setErrorMsg(result.error);
      return;
    }
    setErrorMsg(null);
    mutateShared(() => result.state);
  };

  const startLocal = () => {
    setErrorMsg(null);
    setLanRoomId(null);
    setLanPhase(null);
    setRevealedKey('');
    setState(
      createHothGame({
        scenarioId,
        rebelName,
        empireName,
        rebelLeader,
        empireLeader,
        aiSide: setupMode === 'ai' ? (humanSide === 'rebel' ? 'empire' : 'rebel') : 'none',
      })
    );
  };

  const handleCreateLobby = async () => {
    setErrorMsg(null);
    const code = sanitizeRoomCode(roomCodeInput);
    const res = await createLanLobby<HothState>(
      code,
      clientId,
      myName.trim() || 'Player 1',
      false,
      'battle-of-hoth',
      undefined,
      2,
      { scenarioId, rebelLeader, empireLeader }
    );
    if (res.error || !res.data) {
      setErrorMsg(res.error || 'Could not open the room');
      return;
    }

    setLanRoomId(code);
    setUrlParams('battle-of-hoth', code);
    enterRoom(res.data);
  };

  const handleJoinRoom = async (roomId: string) => {
    setErrorMsg(null);
    const code = sanitizeRoomCode(roomId);
    const existing = await fetchRoomState<HothState>(code);
    if (!existing || existing.gameType !== 'battle-of-hoth') {
      setErrorMsg('Room not found.');
      return;
    }
    if (existing.phase === 'lobby') {
      const res = await joinLanLobby<HothState>(code, clientId, myName.trim() || undefined);
      if (res.error || !res.data) {
        setErrorMsg(res.error || 'Could not join');
        return;
      }

      setLanRoomId(code);
      setUrlParams('battle-of-hoth', code);
      enterRoom(res.data);
      return;
    }

    setLanRoomId(code);
    setUrlParams('battle-of-hoth', code);
    enterRoom(existing);
  };

  const handleStartLobby = async () => {
    if (!lanRoomId || !lobbyState) return;
    if (lobbyState.members.length !== 2) {
      setErrorMsg('Battle of Hoth needs two players in the room.');
      return;
    }
    const [first, second] = lobbyState.members;
    const settings = lobbyState.settings ?? {};
    const picked = settings.scenarioId;
    const scenario: ScenarioId = isScenarioId(picked) ? picked : scenarioId;
    const rebelPick = LEADERS.find((leader) => leader.id === settings.rebelLeader && leader.side === 'rebel');
    const empirePick = LEADERS.find((leader) => leader.id === settings.empireLeader && leader.side === 'empire');
    const fresh = createHothGame({
      scenarioId: scenario,
      rebelName: first.name.trim() || 'Rebel Alliance',
      empireName: second.name.trim() || 'Galactic Empire',
      rebelLeader: rebelPick?.id ?? rebelLeader,
      empireLeader: empirePick?.id ?? empireLeader,
      aiSide: 'none',
    });
    const res = await startLanLobbyGame<HothState>(lanRoomId, clientId, fresh, {
      p_1: first.clientId,
      p_2: second.clientId,
    });
    if (res.error) setErrorMsg(res.error);
    else if (res.data) {
      applyRoomSnapshot(res.data);
    }
  };

  const handleLeave = async () => {
    if (lanRoomId && lanPhase === 'lobby') await leaveLanLobby(lanRoomId, clientId);
    setLanRoomId(null);
    setLanPhase(null);
    setLobbyState(null);
    setSeatOwners({});
    setState(null);
    setUrlParams('battle-of-hoth', null);
  };

  const panelStyle: React.CSSProperties = {
    background: 'rgba(16, 28, 42, 0.92)',
    border: '1px solid rgba(148, 179, 209, 0.18)',
    borderRadius: 12,
    padding: 14,
  };

  if (!state && lanPhase !== 'lobby') {
    return (
      <div className="setup-screen">
        <div className="setup-container" style={{ maxWidth: 860 }}>
          <button type="button" className="btn" onClick={onBackHome} style={{ marginBottom: 12 }}>
            <ArrowLeft size={14} /> Hub
          </button>
          <div className="setup-hero" style={{ marginBottom: 18 }}>
            <div style={{ color: '#7dd3fc', fontSize: 12, fontWeight: 800, letterSpacing: '0.12em' }}>
              <Snowflake size={14} style={{ verticalAlign: 'middle' }} /> HOTH
            </div>
            <h1 style={{ fontSize: 36, margin: '6px 0' }}>Battle of Hoth</h1>
            <p style={{ margin: 0 }}>
              Eighteen missions from the local workshop table. Orders are written for this sim. Play locally,
              against the Empire or the Rebellion, or across the LAN.
            </p>
          </div>
          {errorMsg && <p style={{ color: '#fca5a5' }}>{errorMsg}</p>}
          <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
            {(
              [
                ['ai', 'Versus AI'],
                ['local', 'Pass and play'],
                ['lan', 'LAN room'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={`btn ${setupMode === id ? 'btn-primary' : ''}`}
                onClick={() => setSetupMode(id)}
              >
                {id === 'ai' ? <Bot size={14} /> : id === 'lan' ? <Wifi size={14} /> : <Users size={14} />}
                {label}
              </button>
            ))}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
            {SCENARIOS.map((scenario) => (
              <button
                key={scenario.id}
                type="button"
                onClick={() => setScenarioId(scenario.id)}
                style={{
                  ...panelStyle,
                  textAlign: 'left',
                  borderColor: scenarioId === scenario.id ? 'rgba(125, 211, 252, 0.7)' : undefined,
                }}
              >
                <strong style={{ color: '#e0f2fe' }}>{scenario.name}</strong>
                <p style={{ margin: '8px 0 0', color: 'var(--text-secondary)', fontSize: 13, lineHeight: 1.45 }}>
                  {scenario.briefing}
                </p>
              </button>
            ))}
          </div>
          {setupMode !== 'lan' ? (
            <div style={{ ...panelStyle, marginTop: 14 }}>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <label style={{ flex: 1, minWidth: 180 }}>
                  Rebel name
                  <input
                    className="setup-input"
                    value={rebelName}
                    onChange={(event) => setRebelName(event.target.value)}
                    style={{ display: 'block', marginTop: 4 }}
                  />
                </label>
                <label style={{ flex: 1, minWidth: 180 }}>
                  Imperial name
                  <input
                    className="setup-input"
                    value={empireName}
                    onChange={(event) => setEmpireName(event.target.value)}
                    style={{ display: 'block', marginTop: 4 }}
                  />
                </label>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
                {LEADERS.filter((leader) => leader.side === 'rebel').map((leader) => (
                  <button
                    key={leader.id}
                    type="button"
                    className={`btn ${rebelLeader === leader.id ? 'btn-accent' : ''}`}
                    onClick={() => setRebelLeader(leader.id)}
                    title={leader.blurb}
                  >
                    {leader.name}
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
                {LEADERS.filter((leader) => leader.side === 'empire').map((leader) => (
                  <button
                    key={leader.id}
                    type="button"
                    className={`btn ${empireLeader === leader.id ? 'btn-primary' : ''}`}
                    onClick={() => setEmpireLeader(leader.id)}
                    title={leader.blurb}
                  >
                    {leader.name}
                  </button>
                ))}
              </div>
              <p style={{ margin: '8px 0 0', color: 'var(--text-muted)', fontSize: 12.5 }}>
                {LEADERS.find((leader) => leader.id === rebelLeader)?.blurb}. {LEADERS.find((leader) => leader.id === empireLeader)?.blurb}.
              </p>
              {setupMode === 'ai' && (
                <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                  <button
                    type="button"
                    className={`btn ${humanSide === 'rebel' ? 'btn-accent' : ''}`}
                    onClick={() => setHumanSide('rebel')}
                  >
                    Play Rebellion
                  </button>
                  <button
                    type="button"
                    className={`btn ${humanSide === 'empire' ? 'btn-primary' : ''}`}
                    onClick={() => setHumanSide('empire')}
                  >
                    Play Empire
                  </button>
                </div>
              )}
              <button type="button" className="btn btn-primary" style={{ marginTop: 14 }} onClick={startLocal}>
                <Swords size={14} /> Begin battle
              </button>
            </div>
          ) : (
            <div style={{ ...panelStyle, marginTop: 14 }}>
              <label>
                Your name
                <input
                  className="setup-input"
                  value={myName}
                  onChange={(event) => setMyName(event.target.value)}
                  style={{ display: 'block', maxWidth: 280, marginTop: 4 }}
                />
              </label>
              <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
                <input
                  className="setup-input"
                  value={roomCodeInput}
                  onChange={(event) => setRoomCodeInput(event.target.value.toUpperCase())}
                  style={{ width: 140 }}
                />
                <button type="button" className="btn btn-primary" onClick={handleCreateLobby}>
                  Open room
                </button>
                <button type="button" className="btn" onClick={() => handleJoinRoom(roomCodeInput)}>
                  Join code
                </button>
              </div>
              {activeRooms.length > 0 && (
                <div style={{ marginTop: 14 }}>
                  {activeRooms.map((room) => (
                    <button
                      key={room.roomId}
                      type="button"
                      className="btn"
                      style={{ marginRight: 8, marginTop: 6 }}
                      onClick={() => handleJoinRoom(room.roomId)}
                    >
                      <Radio size={13} /> {room.roomId} · {room.phase}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (!state && lanPhase === 'lobby' && lobbyState) {
    const isHost = lobbyState.hostClientId === clientId;
    return (
      <div className="setup-screen">
        <div className="setup-container" style={{ maxWidth: 720 }}>
          <button type="button" className="btn" onClick={handleLeave}>
            <ArrowLeft size={14} /> Leave room
          </button>
          <h1 style={{ fontSize: 32 }}>Room {lanRoomId}</h1>
          <p style={{ color: 'var(--text-secondary)' }}>
            First player leads the Rebellion. Second player takes the Empire.
            {lanConnected ? ' Live.' : ' Connecting…'}
          </p>
          {errorMsg && <p style={{ color: '#fca5a5' }}>{errorMsg}</p>}
          <ul>
            {lobbyState.members.map((member, index) => (
              <li key={member.clientId}>
                {member.name} · {index === 0 ? 'Rebellion' : 'Empire'}
              </li>
            ))}
          </ul>
          {isHost && (
            <>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {SCENARIOS.map((scenario) => (
                  <button
                    key={scenario.id}
                    type="button"
                    className={`btn ${scenarioId === scenario.id ? 'btn-primary' : ''}`}
                    onClick={() => {
                      if (!lanRoomId) return;
                      void updateLobbySettings(lanRoomId, clientId, false, undefined, {
                        scenarioId: scenario.id,
                        rebelLeader,
                        empireLeader,
                      });
                    }}
                  >
                    {scenario.name}
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
                {LEADERS.map((leader) => (
                  <button
                    key={leader.id}
                    type="button"
                    className={`btn ${
                      (leader.side === 'rebel' ? rebelLeader : empireLeader) === leader.id ? 'btn-primary' : ''
                    }`}
                    onClick={() => {
                      if (!lanRoomId) return;
                      const nextRebel = leader.side === 'rebel' ? leader.id : rebelLeader;
                      const nextEmpire = leader.side === 'empire' ? leader.id : empireLeader;
                      void updateLobbySettings(lanRoomId, clientId, false, undefined, {
                        scenarioId,
                        rebelLeader: nextRebel,
                        empireLeader: nextEmpire,
                      });
                    }}
                  >
                    {leader.name}
                  </button>
                ))}
              </div>
              <button type="button" className="btn btn-primary" style={{ marginTop: 14 }} onClick={handleStartLobby}>
                Start battle
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  if (!state) return null;

  const actor = state.players[state.active];
  const ridgeSeat: 0 | 1 | null =
    state.phase === 'ridge-discard' && state.ridgeDiscardSide
      ? state.ridgeDiscardSide === 'rebel'
        ? 0
        : 1
      : null;
  const acting = ridgeSeat === null ? actor : state.players[ridgeSeat];
  const seat = ridgeSeat === null ? state.active : ridgeSeat;
  const passAndPlay = !lanRoomId && state.players.every((player) => !player.isAi);
  const turnKey = `${state.turn}:${state.active}`;
  const revealKey = ridgeSeat === null ? turnKey : `ridge:${state.turn}:${state.ridgeDiscardSide}`;
  const iAmActive = lanRoomId ? controlled === seat : !acting.isAi;
  const covered = passAndPlay && revealedKey !== revealKey && state.phase !== 'over';
  const canAct = iAmActive && !covered && state.phase !== 'over';
  const playable = new Set(playableCardIds(state));
  const limit = orderLimit(state);

  const onHex = (col: number, row: number) => {
    if (!canAct) return;
    const unit = state.units.find((item) => item.col === col && item.row === row);
    if (state.aim) {
      if (unit && unit.side === actor.side) commit(chooseAimTarget(state, unit.id));
      return;
    }
    if (state.phase === 'deploy') {
      commit(deployUnit(state, col, row));
      return;
    }
    if (state.phase === 'strike') {
      if (unit && unit.side !== actor.side) commit(resolveStrike(state, unit.id));
      return;
    }
    if (state.phase === 'order') {
      if (unit && unit.side === actor.side) commit(toggleOrder(state, unit.id));
      return;
    }
    if (state.phase === 'move' || state.phase === 'relocate') {
      const already = state.phase === 'relocate' ? state.relocatedIds.includes(unit?.id ?? '') : Boolean(state.moved[unit?.id ?? '']);
      if (unit && unit.side === actor.side && state.orderedIds.includes(unit.id) && !already) {
        setSelectedUnitId(unit.id);
        setErrorMsg(null);
        return;
      }
      if (selectedUnitId) commit(moveUnit(state, selectedUnitId, col, row));
      return;
    }
    if (state.phase === 'battle') {
      if (
        unit &&
        unit.side === actor.side &&
        state.orderedIds.includes(unit.id) &&
        attacksRemaining(state, unit.id) > 0
      ) {
        setSelectedUnitId(unit.id);
        setErrorMsg(null);
        return;
      }
      if (selectedUnitId && unit && legalTargets(state, selectedUnitId).includes(unit.id)) {
        commit(attackUnit(state, selectedUnitId, unit.id));
        return;
      }
      const structure = state.structures.find((item) => item.alive && item.col === col && item.row === row);
      if (selectedUnitId && structure && legalTargets(state, selectedUnitId).includes(structure.id)) {
        commit(attackUnit(state, selectedUnitId, structure.id));
      }
    }
  };

  const phasePrompt = state.aim === 'reserve'
    ? 'Click one of your units to restore it.'
    : state.aim === 'desperate'
      ? 'Click an infantry unit that has 1 figure left.'
      : state.phase === 'play'
        ? 'Play one order.'
        : state.phase === 'choose-section'
          ? 'Choose a section for this order.'
          : state.phase === 'order'
            ? `Select units (${state.orderedIds.length}/${limit}), then lock orders.`
            : state.phase === 'move'
              ? 'Move ordered units, or leave them in place.'
              : state.phase === 'relocate'
                ? 'Each ordered unit may move 1 hex, then end the turn.'
                : state.phase === 'strike'
                  ? `Click an enemy unit. ${state.strike?.targetsLeft ?? 1} strike${state.strike?.targetsLeft === 1 ? '' : 's'} left.`
                  : state.phase === 'fleet'
                    ? 'Discard up to 3 orders, then confirm. You draw that many plus one and play again.'
                    : state.phase === 'pick-discard'
                      ? 'Choose one order from the discard pile.'
                      : state.phase === 'deploy'
                        ? state.deploy?.kind === 'atat'
                          ? 'Place one snowtrooper next to an AT-AT, or skip.'
                          : state.deploy?.kind === 'air'
                            ? 'Place snowspeeders on empty baseline hexes.'
                            : 'Place replacement snowtroopers on empty baseline hexes.'
                        : state.phase === 'ridge-discard'
                          ? `${acting.name} discards one order. The ridge changed hands.`
                          : 'Attack, or end the turn.';

  const hothStepIndex =
    state.phase === 'play' || state.phase === 'choose-section' || state.phase === 'fleet' || state.phase === 'pick-discard'
      ? 0
      : state.phase === 'order'
      ? 1
      : state.phase === 'move' || state.phase === 'relocate' || state.phase === 'deploy'
      ? 2
      : 3;

  return (
    <div className="hoth-shell">
      <header className="hoth-topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={lanRoomId ? handleLeave : onBackHome}>
            <ArrowLeft size={14} /> {lanRoomId ? 'Leave' : 'Hub'}
          </button>
          <div>
            <div style={{ color: '#7dd3fc', fontSize: 10.5, letterSpacing: '0.09em', fontWeight: 800 }}>
              BATTLE OF HOTH · {state.scenarioName.toUpperCase()} · TURN {state.turn}
            </div>
            <div className="font-display" style={{ fontSize: 18, fontWeight: 800, color: '#f0f9ff' }}>
              {acting.name}
            </div>
          </div>
        </div>

        <div className="hoth-phase-strip">
          {['1. Command', '2. Orders', '3. Move', '4. Battle'].map((lbl, idx) => (
            <span
              key={lbl}
              className={`hoth-phase-pill${hothStepIndex === idx && state.phase !== 'over' ? ' is-active' : ''}`}
            >
              {lbl}
            </span>
          ))}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {state.players.map((player) => (
            <div
              key={player.id}
              className="metric-chip"
              style={{
                padding: '4px 10px',
                borderColor:
                  player.id === actor.id
                    ? 'rgba(247, 217, 140, 0.82)'
                    : player.side === 'rebel'
                    ? 'rgba(251,146,60,0.4)'
                    : 'rgba(125,211,252,0.4)',
                background:
                  player.id === actor.id ? 'rgba(30, 58, 138, 0.42)' : 'rgba(9, 18, 30, 0.78)',
              }}
            >
              <span style={{ fontSize: 11, fontWeight: 800, color: player.side === 'rebel' ? '#fdba74' : '#7dd3fc' }}>
                {player.side === 'rebel' ? 'REB' : 'IMP'}
              </span>
              <strong style={{ fontSize: 12 }}>{player.name}</strong>
              <span style={{ fontSize: 11, color: '#94a3b8' }}>({leaderName(player.leader)})</span>
              <strong style={{ fontSize: 13.5, color: 'var(--gold-bright)' }}>
                {player.medals}/{player.medalGoal}
              </strong>
            </div>
          ))}
          {lanRoomId && (lanConnected ? <Wifi size={14} color="#34d399" /> : <WifiOff size={14} />)}
          {lanRoomId && (
            <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{lanClientsCount} online</span>
          )}
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowHelp((value) => !value)}>
            <HelpCircle size={14} /> Rules
          </button>
        </div>
      </header>

      <div style={{ width: '100%', maxWidth: 1520, margin: '0 auto', padding: '0 16px' }}>
        {showHelp && (
          <div style={{ ...panelStyle, marginTop: 12 }}>
            {RULE_LINES.map((line) => (
              <p key={line} style={{ margin: '0 0 6px', color: 'var(--text-secondary)', fontSize: 13.5 }}>
                {line}
              </p>
            ))}
            <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: 12.5 }}>{state.briefing}</p>
          </div>
        )}
      </div>

      <div className="hoth-workspace">
        <div className="hoth-board-card">
          <BattleMap state={state} selectedId={selectedUnitId} onHex={onHex} />
          <div className="hoth-legend-row">
            <span className="hoth-legend-chip is-empire">ST Snowtroopers (4)</span>
            <span className="hoth-legend-chip is-empire">PD Probes</span>
            <span className="hoth-legend-chip is-empire">AT AT-AT Walker</span>
            <span className="hoth-legend-chip is-rebel">ET Echo Troopers (3)</span>
            <span className="hoth-legend-chip is-rebel">SS Snowspeeders</span>
            <span className="hoth-legend-chip is-rebel">RA Artillery</span>
            <span className="hoth-legend-chip" style={{ borderColor: 'rgba(250,204,21,0.55)', color: '#fde047' }}>
              ● Gold Ring = Ordered
            </span>
            {SCENARIO_BY_ID[state.setup.scenarioId].ion && (
              <span className="hoth-legend-chip is-rebel">
                ⚡ Ion {state.ionCharge}/{SCENARIO_BY_ID[state.setup.scenarioId].ion?.need}
              </span>
            )}
            {(state.airTokens > 0 || (state.setup.scenarioId === 'outpost-attack' && !state.airUsed)) && (
              <span className="hoth-legend-chip is-rebel">✈ Air Reserve {state.airTokens}</span>
            )}
            {state.respawnNow + state.respawnNext > 0 && (
              <span className="hoth-legend-chip is-empire">
                ↺ Replacements {state.respawnNow + state.respawnNext}
              </span>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={panelStyle}>
              <strong>
                {state.phase === 'over' ? state.winReason : covered ? `Pass the device to ${acting.name}.` : phasePrompt}
              </strong>
              {errorMsg && <p style={{ color: '#fca5a5', margin: '8px 0 0' }}>{errorMsg}</p>}
              {canAct && state.phase === 'choose-section' && (
                <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                  {(['left', 'center', 'right'] as const).map((section: Section) => (
                    <button key={section} type="button" className="btn" onClick={() => commit(chooseSection(state, section))}>
                      {section}
                    </button>
                  ))}
                </div>
              )}
              {canAct && state.aim && (
                <button type="button" className="btn" style={{ marginTop: 10 }} onClick={() => commit(cancelAim(state))}>
                  Cancel campaign choice
                </button>
              )}
              {canAct && state.phase === 'order' && (
                <button type="button" className="btn btn-primary" style={{ marginTop: 10 }} onClick={() => commit(lockOrders(state))}>
                  Lock orders
                </button>
              )}
              {canAct && state.phase === 'move' && (
                <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                  {selectedUnitId && canExit(state, selectedUnitId) && (
                    <button type="button" className="btn" onClick={() => commit(exitUnit(state, selectedUnitId))}>
                      Leave the map
                    </button>
                  )}
                  {selectedUnitId && canEvacuate(state, selectedUnitId) && (
                    <button type="button" className="btn btn-primary" onClick={() => commit(evacuateOfficer(state, selectedUnitId))}>
                      Carry the officer off
                    </button>
                  )}
                  {canLeaveOfficer(state) && (
                    <button type="button" className="btn" onClick={() => commit(leaveOfficer(state))}>
                      Leave the officer
                    </button>
                  )}
                  <button type="button" className="btn btn-primary" onClick={() => commit(lockMovement(state))}>
                    <Crosshair size={14} /> Start attacks
                  </button>
                </div>
              )}
              {canAct && state.breakthrough && (
                <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                  <button type="button" className="btn btn-primary" onClick={() => commit(takeBreakthrough(state))}>
                    Advance into the hex
                  </button>
                  <button type="button" className="btn" onClick={() => commit(skipBreakthrough(state))}>
                    Stay put
                  </button>
                </div>
              )}
              {canAct && state.phase === 'play' && actor.side === 'rebel' && SCENARIO_BY_ID[state.setup.scenarioId].ion && state.ionCharge >= (SCENARIO_BY_ID[state.setup.scenarioId].ion?.need ?? 99) && (
                <button type="button" className="btn btn-primary" style={{ marginTop: 10 }} onClick={() => commit(fireIonCannon(state))}>
                  Fire the ion cannon
                </button>
              )}
              {canAct && airReady(state) && (
                <button type="button" className="btn btn-primary" style={{ marginTop: 10 }} onClick={() => commit(callAirSupport(state))}>
                  Deploy reserve speeders
                </button>
              )}
              {canAct && canPassForAttrition(state) && (
                <button type="button" className="btn" style={{ marginTop: 10 }} onClick={() => commit(passForAttrition(state))}>
                  Pass and thin the hand
                </button>
              )}
              {canAct && state.phase === 'deploy' && canSkipDeploy(state) && (
                <button type="button" className="btn" style={{ marginTop: 10 }} onClick={() => commit(skipDeploy(state))}>
                  {state.deploy?.kind === 'atat' ? 'Skip deployment' : 'Continue'}
                </button>
              )}
              {canAct && state.phase === 'fleet' && (
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ marginTop: 10 }}
                  onClick={() => commit(confirmFleet(state, fleetPick))}
                >
                  Discard {fleetPick.length} and draw {fleetPick.length + 1}
                </button>
              )}
              {canAct && (state.phase === 'battle' || state.phase === 'relocate') && (
                <button type="button" className="btn btn-primary" style={{ marginTop: 10 }} onClick={() => commit(endTurn(state))}>
                  End turn
                </button>
              )}
              {state.phase === 'over' && (
                <button type="button" className="btn btn-primary" style={{ marginTop: 10 }} onClick={() => mutateShared((current) => rematch(current))}>
                  Rematch
                </button>
              )}
            </div>

            {state.lastRoll && (
              <div style={panelStyle}>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>LAST ROLL</div>
                <div>
                  {state.lastRoll.attackerName} → {state.lastRoll.targetName}
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                  {state.lastRoll.faces.map((face, index) => (
                    <span key={`${face}-${index}`} className="metric-chip">
                      {face}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div style={panelStyle}>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8 }}>
                {acting.name.toUpperCase()} · {acting.hand.length} ORDERS
                {!iAmActive && !covered ? ' (hidden)' : ''}
              </div>
              {covered ? (
                <button type="button" className="btn btn-primary" onClick={() => setRevealedKey(revealKey)}>
                  {acting.name} is ready
                </button>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {canAct && state.phase === 'play' &&
                    actor.hand.map((uid) => {
                      const card = cardLabel(uid);
                      const allowed = playable.has(uid);
                      return (
                        <button
                          key={uid}
                          type="button"
                          disabled={!allowed}
                          onClick={() => commit(playCommand(state, uid))}
                          style={{ ...panelStyle, textAlign: 'left', opacity: allowed ? 1 : 0.45 }}
                        >
                          <strong>{card.name}</strong>
                          <div style={{ color: 'var(--text-secondary)', fontSize: 12.5, marginTop: 4 }}>{card.text}</div>
                        </button>
                      );
                    })}
                  {canAct && state.phase === 'fleet' &&
                    actor.hand.map((uid) => {
                      const card = cardLabel(uid);
                      const picked = fleetPick.includes(uid);
                      return (
                        <button
                          key={uid}
                          type="button"
                          onClick={() =>
                            setFleetPick((current) => {
                              if (current.includes(uid)) return current.filter((id) => id !== uid);
                              if (current.length >= 3) return current;
                              return [...current, uid];
                            })
                          }
                          style={{
                            ...panelStyle,
                            textAlign: 'left',
                            borderColor: picked ? 'rgba(247, 217, 140, 0.8)' : undefined,
                          }}
                        >
                          <strong>{picked ? 'Discard · ' : ''}{card.name}</strong>
                          <div style={{ color: 'var(--text-secondary)', fontSize: 12.5, marginTop: 4 }}>{card.text}</div>
                        </button>
                      );
                    })}
                  {canAct && state.phase === 'ridge-discard' &&
                    acting.hand.map((uid) => {
                      const card = cardLabel(uid);
                      return (
                        <button
                          key={uid}
                          type="button"
                          onClick={() => commit(discardRidgeCard(state, uid))}
                          style={{ ...panelStyle, textAlign: 'left' }}
                        >
                          <strong>Discard · {card.name}</strong>
                          <div style={{ color: 'var(--text-secondary)', fontSize: 12.5, marginTop: 4 }}>{card.text}</div>
                        </button>
                      );
                    })}
                  {canAct && state.phase === 'pick-discard' &&
                    actor.discard.map((uid) => {
                      const card = cardLabel(uid);
                      return (
                        <button
                          key={uid}
                          type="button"
                          onClick={() => commit(takeDiscard(state, uid))}
                          style={{ ...panelStyle, textAlign: 'left' }}
                        >
                          <strong>{card.name}</strong>
                          <div style={{ color: 'var(--text-secondary)', fontSize: 12.5, marginTop: 4 }}>{card.text}</div>
                        </button>
                      );
                    })}
                  {canAct && state.phase !== 'ridge-discard' && state.phase !== 'deploy' && actor.campaign.length > 0 && (
                    <div style={{ marginTop: 4 }}>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 6 }}>CAMPAIGN · ONCE EACH</div>
                      {actor.campaign.map((uid) => {
                        const card = cardLabel(uid);
                        const allowed = campaignReady(state, uid);
                        return (
                          <button
                            key={uid}
                            type="button"
                            disabled={!allowed}
                            onClick={() => commit(playCampaign(state, uid))}
                            style={{ ...panelStyle, textAlign: 'left', opacity: allowed ? 1 : 0.45, marginBottom: 8 }}
                          >
                            <strong>{card.name}</strong>
                            <div style={{ color: 'var(--text-secondary)', fontSize: 12.5, marginTop: 4 }}>{card.text}</div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {!canAct || (state.phase !== 'play' && state.phase !== 'fleet' && state.phase !== 'pick-discard' && state.phase !== 'ridge-discard' && state.phase !== 'deploy') ? (
                    <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 13 }}>
                      {state.pendingCardId
                        ? `In play: ${cardLabel(state.pendingCardId).name}. ${cardLabel(state.pendingCardId).text}`
                        : iAmActive
                          ? 'Orders stay hidden until you play one.'
                          : `Waiting for ${acting.name}.`}
                    </p>
                  ) : null}
                </div>
              )}
            </div>

            <div style={{ ...panelStyle, maxHeight: 180, overflow: 'auto' }}>
              {[...state.log].reverse().map((line) => (
                <div key={line.id} style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginBottom: 4 }}>
                  {line.text}
                </div>
              ))}
            </div>
        </div>
      </div>
    </div>
  );
};
