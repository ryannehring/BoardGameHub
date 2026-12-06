import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Crosshair,
  HelpCircle,
  Radio,
  RotateCcw,
  Shield,
  Snowflake,
  Swords,
  Users,
  Wifi,
  WifiOff,
  X,
  ZoomIn,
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
import { SeedInputRow } from '../../hub/SeedControls';
import { GameMenu } from '../../hub/GameMenu';
import { resolveGameSeed } from '../../hub/random';
import { useRoomMoves } from '../../hub/useRoomMoves';
import {
  AnimatedBattleTarget,
  RollingCustomDie,
  type CustomDieOutcome,
} from '../../hub/animations';
import {
  getHothCardImage,
  getHothUnitMiniImage,
  HOTH_DIE_FACE_IMG,
  HOTH_EMBLEM_IMG,
  HOTH_LEADER_IMG,
  HOTH_MEDAL_IMG,
  HOTH_REF_TERRAIN_IMG,
  HOTH_REF_UNITS_IMG,
  TERRAIN_RULES_SHORT,
} from './hothAssets';
import { HothBoard, ScenarioMiniMap } from './HothBoard';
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
  legalTargets,
  lockMovement,
  lockOrders,
  moveUnit,
  orderLimit,
  passForAttrition,
  playableCardIds,
  playCampaign,
  playCommand,
  rematch,
  resolveStrike,
  RULE_LINES,
  SCENARIO_BY_ID,
  SCENARIOS,
  skipBreakthrough,
  skipDeploy,
  takeAiTurn,
  takeBreakthrough,
  takeDiscard,
  toggleOrder,
  UNIT_STATS,
  type DieFace,
  type HothState,
  type LeaderId,
  type RollRecord,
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

const ALL_HOTH_DIE_FACES: readonly DieFace[] = [
  'infantry',
  'vehicle',
  'blast',
  'retreat',
  'miss',
];

interface EvaluatedHothDie {
  face: DieFace;
  outcome: CustomDieOutcome;
  badge: string;
  faceTitle: string;
  explanation: string;
}

function evaluateHothRollDice(roll: RollRecord): EvaluatedHothDie[] {
  const lowerTarget = roll.targetName.toLowerCase();
  const isAtAt = lowerTarget.includes('at-at');
  const isStructure = lowerTarget.includes('ion') || lowerTarget.includes('shield');
  const isArtillery = lowerTarget.includes('artillery');
  const isInfantry =
    lowerTarget.includes('snowtrooper') || lowerTarget.includes('echo');
  const isVehicle =
    isAtAt || lowerTarget.includes('speeder') || lowerTarget.includes('probe');
  const ignoresRetreat = isAtAt || isStructure || isArtillery;

  const naturalHits = roll.faces.filter((f) => {
    if (f === 'blast') return true;
    if (f === 'infantry' && isInfantry) return true;
    if (f === 'vehicle' && isVehicle) return true;
    return false;
  }).length;

  const retreatsConvertedToHits =
    !ignoresRetreat && roll.retreats === 0 && roll.hits > naturalHits;
  const walkerDeflected = isAtAt && roll.hits === 0;

  return roll.faces.map((face) => {
    if (face === 'blast') {
      if (walkerDeflected) {
        return {
          face,
          outcome: 'miss',
          badge: 'ARMOR',
          faceTitle: 'Blast',
          explanation: `Blast bounced off ${roll.targetName}’s heavy armor!`,
        };
      }
      return {
        face,
        outcome: 'hit',
        badge: '💥 HIT!',
        faceTitle: 'Blast',
        explanation: `Blast scores 1 direct hit on ${roll.targetName}!`,
      };
    }

    if (face === 'infantry') {
      if (isInfantry) {
        return {
          face,
          outcome: 'hit',
          badge: '💥 HIT!',
          faceTitle: 'Infantry',
          explanation: `Infantry symbol matches ${roll.targetName} — 1 hit!`,
        };
      }
      return {
        face,
        outcome: 'miss',
        badge: 'NO MATCH',
        faceTitle: 'Infantry',
        explanation: `Infantry symbol does not damage ${roll.targetName}.`,
      };
    }

    if (face === 'vehicle') {
      if (isVehicle) {
        if (walkerDeflected) {
          return {
            face,
            outcome: 'miss',
            badge: 'NO BLAST',
            faceTitle: 'Armor',
            explanation: `Armor match needs a Blast confirmation to destroy ${roll.targetName}.`,
          };
        }
        return {
          face,
          outcome: 'hit',
          badge: '💥 HIT!',
          faceTitle: 'Armor',
          explanation: `Armor symbol matches ${roll.targetName} — 1 hit!`,
        };
      }
      return {
        face,
        outcome: 'miss',
        badge: 'NO MATCH',
        faceTitle: 'Armor',
        explanation: `Armor symbol does not damage ${roll.targetName}.`,
      };
    }

    if (face === 'retreat') {
      if (ignoresRetreat) {
        return {
          face,
          outcome: 'miss',
          badge: 'IGNORED',
          faceTitle: 'Retreat',
          explanation: `${roll.targetName} ignores Retreat flags!`,
        };
      }
      if (retreatsConvertedToHits) {
        return {
          face,
          outcome: 'hit',
          badge: '💥 HIT!',
          faceTitle: 'Retreat → Hit',
          explanation: `Card effect converts Retreat into 1 hit on ${roll.targetName}!`,
        };
      }
      return {
        face,
        outcome: 'retreat',
        badge: '↩ RETREAT',
        faceTitle: 'Retreat',
        explanation: `Forces ${roll.targetName} back 1 hex (or -1 figure if blocked)!`,
      };
    }

    return {
      face,
      outcome: 'miss',
      badge: '✕ MISS',
      faceTitle: 'Miss',
      explanation: `Shot missed wide of ${roll.targetName}.`,
    };
  });
}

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

export const HothApp: React.FC<HothAppProps> = ({ initialRoomCode, onBackHome }) => {
  const clientIdRef = useRef<string>(getClientId());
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
  const [myName, setMyName] = useState('Commander 1');
  const [roomCodeInput, setRoomCodeInput] = useState(initialRoomCode || 'HOTH');
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);
  const [hoveredHexKey, setHoveredHexKey] = useState<string | null>(null);
  const [revealedKey, setRevealedKey] = useState('');
  const [showHelp, setShowHelp] = useState(false);
  const [helpTab, setHelpTab] = useState<'summary' | 'terrain' | 'units'>('summary');
  const [zoomCard, setZoomCard] = useState<{ side: Side; uid: string } | null>(null);

  // Sequential animated Combat Dice Roll -> Per-Die Effect Highlight state
  const [rollStage, setRollStage] = useState<'idle' | 'rolling' | 'highlighting' | 'done'>('idle');
  const [activeDieIdx, setActiveDieIdx] = useState<number>(-1);
  const [rollReplayNonce, setRollReplayNonce] = useState<number>(0);
  const lastRollSigRef = useRef<string | null>(null);

  const currentRollSig = useMemo(() => {
    if (!state?.lastRoll) return null;
    const r = state.lastRoll;
    return `${state.turn}_${state.attacked.length}_${state.shotTargets.length}_${r.attackerId}_${r.targetId}_${r.faces.join(',')}_${r.hits}_${r.retreats}`;
  }, [state]);

  const evaluatedDice = useMemo<EvaluatedHothDie[]>(() => {
    if (!state?.lastRoll) return [];
    return evaluateHothRollDice(state.lastRoll);
  }, [state?.lastRoll]);

  const fullRollAnimKey = currentRollSig ? `${currentRollSig}#${rollReplayNonce}` : null;

  // Trigger dice tumble -> step-by-step die effect highlight whenever a new attack roll happens!
  useEffect(() => {
    if (!fullRollAnimKey || evaluatedDice.length === 0) {
      lastRollSigRef.current = null;
      setRollStage('idle');
      setActiveDieIdx(-1);
      return;
    }
    if (lastRollSigRef.current === fullRollAnimKey) return;
    lastRollSigRef.current = fullRollAnimKey;

    setRollStage('rolling');
    setActiveDieIdx(-1);

    const totalRollMs = 660 + Math.max(0, evaluatedDice.length - 1) * 85 + 140;
    const t = setTimeout(() => {
      setRollStage('highlighting');
      setActiveDieIdx(0);
    }, totalRollMs);
    return () => clearTimeout(t);
  }, [fullRollAnimKey, evaluatedDice.length]);

  // Step through each landed die one-by-one to spotlight its exact effect!
  useEffect(() => {
    if (rollStage !== 'highlighting' || evaluatedDice.length === 0) return;
    const t = setTimeout(() => {
      if (activeDieIdx + 1 < evaluatedDice.length) {
        setActiveDieIdx((prev) => prev + 1);
      } else {
        setRollStage('done');
      }
    }, 580);
    return () => clearTimeout(t);
  }, [rollStage, activeDieIdx, evaluatedDice.length]);

  const activeRollPulse = useMemo<
    { key: string; outcome: 'hit' | 'retreat' | 'miss' | 'rolling' } | null
  >(() => {
    if (!fullRollAnimKey) return null;
    if (rollStage === 'rolling') {
      return { key: `${fullRollAnimKey}_roll`, outcome: 'rolling' };
    }
    if (rollStage === 'highlighting' && activeDieIdx >= 0 && evaluatedDice[activeDieIdx]) {
      const oc = evaluatedDice[activeDieIdx].outcome;
      return {
        key: `${fullRollAnimKey}_d${activeDieIdx}`,
        outcome: oc === 'hit' ? 'hit' : oc === 'retreat' ? 'retreat' : 'miss',
      };
    }
    return null;
  }, [fullRollAnimKey, rollStage, activeDieIdx, evaluatedDice]);
  const [seedInput, setSeedInput] = useState('');

  useEffect(() => {
    if (!zoomCard && !showHelp) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setZoomCard(null);
        setShowHelp(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zoomCard, showHelp]);

  const showRoomSnapshot = useCallback((payload: RoomSyncPayload<HothState>) => {
    setLanClientsCount(payload.connectedClients || 1);
    setLanPhase(payload.phase);
    setLobbyState(payload.lobby);
    setSeatOwners(payload.seatOwners || {});
    if (payload.phase === 'playing' && payload.state) setState(payload.state);
    else if (payload.phase === 'lobby') setState(null);
  }, []);

  const { applySnapshot: applyRoomSnapshot, enterRoom, mutateShared, roomInstanceId } = useRoomMoves<HothState>(
    lanRoomId,
    'battle-of-hoth',
    clientId,
    showRoomSnapshot,
    setErrorMsg,
    setState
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
    return subscribeToRoom<HothState>(
      lanRoomId,
      {
        onSync: (payload) => {
          setLanClientsCount(payload.connectedClients || 1);
          applyRoomSnapshot(payload);
        },
        onPresence: (count) => setLanClientsCount(count || 1),
        onStatusChange: (ok) => setLanConnected(ok),
      },
      roomInstanceId
    );
  }, [lanRoomId, roomInstanceId, applyRoomSnapshot]);

  useEffect(() => {
    if (!state || state.phase === 'over') return;
    if (!state.players[state.active].isAi) return;
    // Wait while the current combat dice roll & die-by-die effect highlight finishes!
    if (rollStage === 'rolling' || rollStage === 'highlighting') return;
    const timer = setTimeout(() => mutateShared((current) => takeAiTurn(current)), 650);
    return () => clearTimeout(timer);
  }, [state, mutateShared, rollStage]);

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
        seed: resolveGameSeed(seedInput),
      })
    );
  };

  const handleCreateLobby = async () => {
    setErrorMsg(null);
    const code = sanitizeRoomCode(roomCodeInput);
    const res = await createLanLobby<HothState>(
      code,
      clientId,
      myName.trim() || 'Commander 1',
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
      seed: resolveGameSeed(seedInput),
    });
    const res = await startLanLobbyGame<HothState>(lanRoomId, clientId, fresh, {
      p_1: first.clientId,
      p_2: second.clientId,
    });
    if (res.error) setErrorMsg(res.error);
    else if (res.data) applyRoomSnapshot(res.data);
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
    background: 'rgba(13, 25, 40, 0.92)',
    border: '1.5px solid rgba(125, 211, 252, 0.24)',
    borderRadius: 12,
    padding: 13,
  };

  // === VIEW 1: VISUAL 2-PANE SCENARIO SELECTOR ===
  if (!state && lanPhase !== 'lobby') {
    const selectedScenario = SCENARIO_BY_ID[scenarioId];
    const rebCount = selectedScenario.units.filter((u) => u.side === 'rebel').length;
    const impCount = selectedScenario.units.filter((u) => u.side === 'empire').length;
    const rebAtat = selectedScenario.units.filter((u) => u.kind === 'atat').length;

    return (
      <div className="hoth-shell">
        <div className="hoth-setup-container">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onBackHome}>
              <ArrowLeft size={14} /> Back to Game Hub
            </button>
            <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
              {(
                [
                  ['ai', 'Solo vs AI'],
                  ['local', 'Local 2P'],
                  ['lan', 'LAN 2P Room'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={`btn btn-sm ${setupMode === id ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => setSetupMode(id)}
                >
                  {id === 'ai' ? <Bot size={14} /> : id === 'lan' ? <Wifi size={14} /> : <Users size={14} />}
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div
            className="hoth-board-card"
            style={{
              marginBottom: 16,
              padding: '14px 18px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 14,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <img src={HOTH_EMBLEM_IMG.rebel} alt="Rebel" style={{ width: 34, height: 34, borderRadius: '50%' }} />
              <div>
                <div style={{ color: '#7dd3fc', fontSize: 11, fontWeight: 800, letterSpacing: '0.12em' }}>
                  <Snowflake size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                  STAR WARS: BATTLE OF HOTH • 18 WORKSHOP MISSIONS
                </div>
                <h1 className="font-display" style={{ fontSize: 28, margin: '2px 0 0', color: '#f0f9ff' }}>
                  Mission Briefing &amp; Deployment
                </h1>
              </div>
            </div>
            <img src={HOTH_EMBLEM_IMG.empire} alt="Empire" style={{ width: 34, height: 34, borderRadius: '50%' }} />
          </div>

          {errorMsg && <p style={{ color: '#fca5a5', marginBottom: 12 }}>{errorMsg}</p>}

          <div className="hoth-setup-grid">
            {/* LEFT PANE: CLEAN COMPACT MISSION LIST (18 MISSIONS) */}
            <div className="hoth-board-card" style={{ padding: 12 }}>
              <div style={{ fontSize: 11, fontWeight: 800, color: '#7dd3fc', letterSpacing: '0.08em', marginBottom: 8 }}>
                SELECT MISSION ({SCENARIOS.length})
              </div>
              <div className="hoth-mission-list">
                {SCENARIOS.map((sc, idx) => {
                  const isSel = sc.id === scenarioId;
                  const isEpic = sc.maxCol - sc.minCol > 10;
                  return (
                    <button
                      key={sc.id}
                      type="button"
                      className={`hoth-mission-item${isSel ? ' is-selected' : ''}`}
                      onClick={() => setScenarioId(sc.id)}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                        <span
                          style={{
                            width: 24,
                            height: 24,
                            borderRadius: 6,
                            background: isSel ? '#38bdf8' : 'rgba(148,179,209,0.14)',
                            color: isSel ? '#082f49' : '#94a3b8',
                            fontSize: 11,
                            fontWeight: 900,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          {idx + 1}
                        </span>
                        <span style={{ fontWeight: 700, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {sc.name}
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
                        {isEpic && (
                          <span style={{ fontSize: 9.5, fontWeight: 800, padding: '1px 5px', borderRadius: 4, background: 'rgba(250,204,21,0.22)', color: '#fde047' }}>
                            EPIC
                          </span>
                        )}
                        <span style={{ fontSize: 11, fontWeight: 800, color: '#fde68a' }}>
                          ★{sc.rebelGoal}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* RIGHT PANE: VISUAL MAP PREVIEW + COMMANDERS + DEPLOY CTA */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="hoth-board-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 10, flexWrap: 'wrap' }}>
                  <div>
                    <h2 className="font-display" style={{ margin: 0, fontSize: 22, color: '#f0f9ff' }}>
                      {selectedScenario.name}
                    </h2>
                    <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 2 }}>
                      First Turn: <strong style={{ color: selectedScenario.first === 'rebel' ? '#fdba74' : '#7dd3fc' }}>
                        {selectedScenario.first === 'rebel' ? 'Rebellion' : 'Empire'}
                      </strong>{' '}
                      • Goal: <strong style={{ color: '#fde68a' }}>{selectedScenario.rebelGoal} / {selectedScenario.empireGoal} Medals</strong>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <span className="hoth-legend-chip is-rebel">
                      Rebels: {rebCount} units ({selectedScenario.rebelHand} cards)
                    </span>
                    <span className="hoth-legend-chip is-empire">
                      Empire: {impCount} units{rebAtat > 0 ? ` (${rebAtat} AT-AT)` : ''} ({selectedScenario.empireHand} cards)
                    </span>
                  </div>
                </div>

                <ScenarioMiniMap scenario={selectedScenario} />

                <p style={{ margin: '10px 0 0', fontSize: 13, color: '#cbd5e1', lineHeight: 1.48 }}>
                  {selectedScenario.briefing}
                </p>
              </div>

              {/* COMMANDERS + MODE CONTROLS */}
              {setupMode !== 'lan' ? (
                <div className="hoth-board-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                    <div>
                      <div style={{ fontSize: 11, fontWeight: 800, color: '#fdba74', marginBottom: 6 }}>
                        REBEL COMMANDER
                      </div>
                      <div className="hoth-leader-grid">
                        {LEADERS.filter((l) => l.side === 'rebel').map((l) => (
                          <button
                            key={l.id}
                            type="button"
                            className={`hoth-leader-card${rebelLeader === l.id ? ' is-picked-rebel' : ''}`}
                            onClick={() => setRebelLeader(l.id)}
                            title={l.blurb}
                          >
                            <img src={HOTH_LEADER_IMG[l.id]} alt={l.name} style={{ width: '100%', height: 56, objectFit: 'cover', display: 'block' }} />
                            <div style={{ padding: '4px 5px', fontSize: 10.5, fontWeight: 800, color: '#fff7ed', textAlign: 'center' }}>
                              {l.name.replace('Princess ', '').replace(' Skywalker', '')}
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div style={{ fontSize: 11, fontWeight: 800, color: '#7dd3fc', marginBottom: 6 }}>
                        IMPERIAL COMMANDER
                      </div>
                      <div className="hoth-leader-grid">
                        {LEADERS.filter((l) => l.side === 'empire').map((l) => (
                          <button
                            key={l.id}
                            type="button"
                            className={`hoth-leader-card${empireLeader === l.id ? ' is-picked-empire' : ''}`}
                            onClick={() => setEmpireLeader(l.id)}
                            title={l.blurb}
                          >
                            <img src={HOTH_LEADER_IMG[l.id]} alt={l.name} style={{ width: '100%', height: 56, objectFit: 'cover', display: 'block' }} />
                            <div style={{ padding: '4px 5px', fontSize: 10.5, fontWeight: 800, color: '#f0f9ff', textAlign: 'center' }}>
                              {l.name.replace('General ', '').replace('Admiral ', '').replace('Lord ', '')}
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
                    {setupMode === 'ai' ? (
                      <div style={{ display: 'flex', gap: 7, alignItems: 'center' }}>
                        <span style={{ fontSize: 12, color: '#94a3b8' }}>Your Side:</span>
                        <button
                          type="button"
                          className={`btn btn-sm ${humanSide === 'rebel' ? 'btn-accent' : 'btn-ghost'}`}
                          onClick={() => setHumanSide('rebel')}
                        >
                          Rebellion
                        </button>
                        <button
                          type="button"
                          className={`btn btn-sm ${humanSide === 'empire' ? 'btn-primary' : 'btn-ghost'}`}
                          onClick={() => setHumanSide('empire')}
                        >
                          Empire
                        </button>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', gap: 8, flex: 1, flexWrap: 'wrap' }}>
                        <input
                          className="setup-input"
                          style={{ maxWidth: 170 }}
                          value={rebelName}
                          onChange={(e) => setRebelName(e.target.value)}
                          placeholder="Rebel Name"
                        />
                        <input
                          className="setup-input"
                          style={{ maxWidth: 170 }}
                          value={empireName}
                          onChange={(e) => setEmpireName(e.target.value)}
                          placeholder="Empire Name"
                        />
                      </div>
                    )}

                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ padding: '11px 28px', fontSize: 14.5 }}
                      onClick={startLocal}
                    >
                      <Swords size={15} /> Deploy &amp; Begin Battle!
                    </button>
                  </div>
                  <SeedInputRow value={seedInput} onChange={setSeedInput} />
                </div>
              ) : (
                <div className="hoth-board-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                    <label style={{ fontSize: 12, color: '#94a3b8' }}>
                      Commander Name
                      <input
                        className="setup-input"
                        value={myName}
                        onChange={(e) => setMyName(e.target.value)}
                        style={{ display: 'block', width: 180, marginTop: 4 }}
                      />
                    </label>
                    <label style={{ fontSize: 12, color: '#94a3b8' }}>
                      Room Code
                      <input
                        className="setup-input"
                        value={roomCodeInput}
                        onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                        style={{ display: 'block', width: 130, marginTop: 4, fontWeight: 700 }}
                      />
                    </label>
                    <button type="button" className="btn btn-primary" onClick={handleCreateLobby}>
                      Open LAN Room
                    </button>
                    <button type="button" className="btn btn-ghost" onClick={() => handleJoinRoom(roomCodeInput)}>
                      Join Code
                    </button>
                  </div>
                  {activeRooms.length > 0 && (
                    <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
                      {activeRooms.map((room) => (
                        <button
                          key={room.roomId}
                          type="button"
                          className="btn btn-success btn-sm"
                          onClick={() => handleJoinRoom(room.roomId)}
                        >
                          <Radio size={12} /> {room.roomId} · {room.phase}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // === VIEW 2: LAN LOBBY ===
  if (!state && lanPhase === 'lobby' && lobbyState) {
    const isHost = lobbyState.hostClientId === clientId;
    return (
      <div className="hoth-shell">
        <div className="hoth-setup-container" style={{ maxWidth: 820 }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={handleLeave} style={{ marginBottom: 12 }}>
            <ArrowLeft size={14} /> Leave Room
          </button>
          <div className="hoth-board-card">
            <h1 className="font-display" style={{ fontSize: 28, margin: '0 0 6px' }}>
              Battle of Hoth — Room {lanRoomId}
            </h1>
            <p style={{ color: '#94a3b8', margin: '0 0 12px', fontSize: 13 }}>
              Seat 1 commands the Rebellion • Seat 2 commands the Empire • {lanConnected ? 'Connected' : 'Connecting…'}
            </p>
            {errorMsg && <p style={{ color: '#fca5a5' }}>{errorMsg}</p>}
            <ul style={{ margin: '0 0 14px', paddingLeft: 18 }}>
              {lobbyState.members.map((member, index) => (
                <li key={member.clientId} style={{ marginBottom: 4 }}>
                  <strong>{member.name}</strong> — {index === 0 ? 'Rebellion' : 'Empire'}
                </li>
              ))}
            </ul>
            {isHost && (
              <>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
                  {SCENARIOS.map((sc, i) => (
                    <button
                      key={sc.id}
                      type="button"
                      className={`btn btn-sm ${scenarioId === sc.id ? 'btn-primary' : 'btn-ghost'}`}
                      onClick={() => {
                        if (!lanRoomId) return;
                        void updateLobbySettings(lanRoomId, clientId, false, undefined, {
                          scenarioId: sc.id,
                          rebelLeader,
                          empireLeader,
                        });
                      }}
                    >
                      #{i + 1} {sc.name}
                    </button>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
                  {LEADERS.map((leader) => (
                    <button
                      key={leader.id}
                      type="button"
                      className={`btn btn-sm ${
                        (leader.side === 'rebel' ? rebelLeader : empireLeader) === leader.id
                          ? 'btn-accent'
                          : 'btn-ghost'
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
                <button type="button" className="btn btn-primary" onClick={handleStartLobby}>
                  <Swords size={14} /> Start Battle
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (!state) return null;

  // === VIEW 3: LIVE MINIATURE BATTLEFIELD ===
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
      const already =
        state.phase === 'relocate'
          ? state.relocatedIds.includes(unit?.id ?? '')
          : Boolean(state.moved[unit?.id ?? '']);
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

  const phasePrompt =
    state.aim === 'reserve'
      ? 'Click one of your units to restore it to full strength.'
      : state.aim === 'desperate'
      ? 'Click an infantry unit with 1 figure left.'
      : state.phase === 'play'
      ? 'Play a Command Card from your hand to start your turn.'
      : state.phase === 'choose-section'
      ? 'Choose Left, Center, or Right Flank for this order.'
      : state.phase === 'order'
      ? `Click your units on the map to order them (${state.orderedIds.length}/${limit}), then Lock Orders.`
      : state.phase === 'move'
      ? 'Click a gold-starred ordered unit, then click a green hex to move (or Start Attacks).'
      : state.phase === 'relocate'
      ? 'Each ordered unit may relocate 1 hex, then End Turn.'
      : state.phase === 'strike'
      ? `Click an enemy unit to strike (${state.strike?.targetsLeft ?? 1} left).`
      : state.phase === 'fleet'
      ? 'Select up to 3 Command Cards to discard & redraw (+1 extra card).'
      : state.phase === 'pick-discard'
      ? 'Pick 1 Command Card from your discard pile.'
      : state.phase === 'deploy'
      ? state.deploy?.kind === 'atat'
        ? 'Click a green hex adjacent to an AT-AT to deploy Snowtroopers (or Skip).'
        : 'Click a green baseline hex to deploy reinforcements.'
      : state.phase === 'ridge-discard'
      ? `${acting.name}: Discard 1 Command Card (ridge changed hands).`
      : 'Click a gold-starred unit, then click a red-ringed target to fire (or End Turn).';

  const hothStepIndex =
    state.phase === 'play' ||
    state.phase === 'choose-section' ||
    state.phase === 'fleet' ||
    state.phase === 'pick-discard'
      ? 0
      : state.phase === 'order'
      ? 1
      : state.phase === 'move' || state.phase === 'relocate' || state.phase === 'deploy'
      ? 2
      : 3;

  // Hover or Selected hex inspector info!
  const inspectedHex = hoveredHexKey ?? (() => {
    const su = selectedUnitId ? state.units.find((u) => u.id === selectedUnitId) : null;
    return su ? hexKey(su.col, su.row) : null;
  })();
  const inspectedUnit = inspectedHex
    ? state.units.find((u) => hexKey(u.col, u.row) === inspectedHex && u.figures > 0) ?? null
    : null;
  const inspectedTerrain = inspectedHex ? state.terrain[inspectedHex] ?? 'open' : null;

  const renderCommandCardTile = (
    side: Side,
    uid: string,
    opts: {
      disabled?: boolean;
      picked?: boolean;
      tag?: string;
      onClick: () => void;
    }
  ) => {
    const def = cardDef(uid);
    const label = cardLabel(uid);
    const imgUrl = getHothCardImage(side, def.id);
    return (
      <div key={uid} style={{ position: 'relative' }}>
        <button
          type="button"
          disabled={opts.disabled}
          onClick={opts.onClick}
          className={`hoth-card-tile${opts.picked ? ' is-picked' : ''}`}
          title={`${label.name}: ${label.text}`}
          style={{ width: '100%' }}
        >
          <img src={imgUrl} alt={label.name} loading="lazy" decoding="async" />
          {opts.tag && (
            <span
              style={{
                position: 'absolute',
                top: 4,
                left: 4,
                padding: '1px 6px',
                borderRadius: 5,
                background: 'rgba(15, 23, 42, 0.92)',
                border: '1px solid #fde047',
                color: '#fde047',
                fontSize: 9.5,
                fontWeight: 800,
              }}
            >
              {opts.tag}
            </span>
          )}
        </button>
        <button
          type="button"
          title={`Enlarge ${label.name}`}
          onClick={(e) => {
            e.stopPropagation();
            setZoomCard({ side, uid });
          }}
          style={{
            position: 'absolute',
            top: 4,
            right: 4,
            width: 22,
            height: 22,
            borderRadius: '50%',
            background: 'rgba(9, 17, 26, 0.88)',
            border: '1px solid rgba(250, 204, 21, 0.65)',
            color: '#fde047',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'zoom-in',
            padding: 0,
            zIndex: 6,
          }}
        >
          <ZoomIn size={11} />
        </button>
      </div>
    );
  };

  return (
    <div className="hoth-shell">
      {/* TOP BAR */}
      <header className="hoth-topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <img
            src={HOTH_EMBLEM_IMG[acting.side]}
            alt={acting.side}
            style={{ width: 28, height: 28, borderRadius: '50%' }}
          />
          <div>
            <div style={{ color: '#7dd3fc', fontSize: 10.5, letterSpacing: '0.09em', fontWeight: 800 }}>
              {state.scenarioName.toUpperCase()} · TURN {state.turn}
            </div>
            <div className="font-display" style={{ fontSize: 17, fontWeight: 800, color: '#f0f9ff' }}>
              {acting.name}’s Turn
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
                    ? 'rgba(247, 217, 140, 0.85)'
                    : player.side === 'rebel'
                    ? 'rgba(251,146,60,0.4)'
                    : 'rgba(125,211,252,0.4)',
                background:
                  player.id === actor.id ? 'rgba(30, 58, 138, 0.45)' : 'rgba(9, 18, 30, 0.78)',
              }}
            >
              <img
                src={HOTH_EMBLEM_IMG[player.side]}
                alt={player.side}
                style={{ width: 15, height: 15, borderRadius: '50%' }}
              />
              <strong style={{ fontSize: 12 }}>{player.name}</strong>
              <span style={{ fontSize: 10.5, color: '#94a3b8' }}>({leaderName(player.leader)})</span>
              <img src={HOTH_MEDAL_IMG} alt="Medals" style={{ width: 15, height: 15 }} />
              <strong style={{ fontSize: 13.5, color: 'var(--gold-bright)' }}>
                {player.medals}/{player.medalGoal}
              </strong>
            </div>
          ))}
          <GameMenu
            theme="ice"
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
            infoItems={[
              {
                id: 'scenario',
                icon: <Snowflake size={14} />,
                label: state.scenarioName,
              },
            ]}
            actions={[
              {
                id: 'rules',
                label: 'Rules & Unit Charts',
                icon: <HelpCircle size={15} />,
                onClick: () => setShowHelp(true),
              },
            ]}
            onNewGame={handleLeave}
            newGameLabel={lanRoomId ? 'Leave room' : 'Change mission'}
            onBackHome={onBackHome}
          />
        </div>
      </header>

      {/* MAIN WORKSPACE */}
      <div className="hoth-workspace">
        {/* LEFT: HERO MINIATURE HEX BATTLEFIELD + LIVE TACTICAL INSPECTOR */}
        <div className="hoth-board-card">
          <HothBoard
            state={state}
            selectedId={selectedUnitId}
            hoveredHexKey={hoveredHexKey}
            activeRollPulse={activeRollPulse}
            onHoverHex={setHoveredHexKey}
            onHex={onHex}
          />

          {/* Live Unit & Terrain Tactical Inspector */}
          <div className="hoth-inspector-strip">
            {inspectedUnit ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <img
                  src={getHothUnitMiniImage(inspectedUnit.kind, inspectedUnit.figures)}
                  alt={UNIT_STATS[inspectedUnit.kind].name}
                  style={{ width: 42, height: 38, objectFit: 'contain' }}
                />
                <div>
                  <strong style={{ color: inspectedUnit.side === 'rebel' ? '#fdba74' : '#7dd3fc', fontSize: 13 }}>
                    {UNIT_STATS[inspectedUnit.kind].name}
                  </strong>{' '}
                  <span style={{ fontSize: 11.5, color: '#cbd5e1' }}>
                    • {inspectedUnit.figures}/{UNIT_STATS[inspectedUnit.kind].figures} Figs • Move{' '}
                    {UNIT_STATS[inspectedUnit.kind].battleSteps}/{UNIT_STATS[inspectedUnit.kind].maxSteps} • Dice{' '}
                    [{UNIT_STATS[inspectedUnit.kind].dice.join('-')}]
                    {inspectedUnit.badge ? ` • Badge: ${inspectedUnit.badge.toUpperCase()}` : ''}
                  </span>
                  {inspectedTerrain && inspectedTerrain !== 'open' && (
                    <div style={{ fontSize: 11, color: '#94a3b8' }}>
                      Terrain: {TERRAIN_RULES_SHORT[inspectedTerrain]}
                    </div>
                  )}
                </div>
              </div>
            ) : inspectedTerrain ? (
              <div style={{ fontSize: 12, color: '#cbd5e1' }}>
                <strong style={{ color: '#7dd3fc', textTransform: 'uppercase' }}>{inspectedTerrain}:</strong>{' '}
                {TERRAIN_RULES_SHORT[inspectedTerrain]}
              </div>
            ) : (
              <div style={{ fontSize: 12, color: '#94a3b8' }}>
                Hover any hex or miniature on the snowfield to inspect unit stats, range dice, and terrain cover.
              </div>
            )}

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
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

          {/* Visual Miniature Legend */}
          <div className="hoth-legend-row">
            {(
              [
                ['atat', 'empire', 'AT-AT Walker', 1],
                ['snowtrooper', 'empire', 'Snowtroopers', 4],
                ['probe', 'empire', 'Probe Droids', 2],
                ['echo', 'rebel', 'Echo Troopers', 4],
                ['speeder', 'rebel', 'Snowspeeders', 3],
                ['artillery', 'rebel', 'Artillery', 1],
              ] as const
            ).map(([k, sd, lbl, figs]) => (
              <span key={k} className={`hoth-legend-chip ${sd === 'rebel' ? 'is-rebel' : 'is-empire'}`}>
                <img
                  src={getHothUnitMiniImage(k, figs)}
                  alt={lbl}
                  style={{ width: 22, height: 20, objectFit: 'contain' }}
                />
                {lbl}
              </span>
            ))}
          </div>
        </div>

        {/* RIGHT: TACTICAL COMMAND HUD + COMBAT DICE TRAY + OFFICIAL COMMAND CARDS */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {/* Active Turn & Phase Action Panel */}
          <div style={{ ...panelStyle, borderColor: 'rgba(250, 204, 21, 0.5)' }}>
            <div style={{ fontSize: 13.5, fontWeight: 800, color: '#fffbeb', lineHeight: 1.4 }}>
              {state.phase === 'over'
                ? state.winReason
                : covered
                ? `Pass device to ${acting.name}.`
                : phasePrompt}
            </div>
            {errorMsg && <p style={{ color: '#fca5a5', margin: '6px 0 0', fontSize: 12.5 }}>{errorMsg}</p>}

            <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', marginTop: 10 }}>
              {canAct && state.phase === 'choose-section' &&
                (['left', 'center', 'right'] as const).map((section: Section) => (
                  <button
                    key={section}
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => commit(chooseSection(state, section))}
                  >
                    Order {section.toUpperCase()} Flank
                  </button>
                ))}
              {canAct && state.aim && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => commit(cancelAim(state))}>
                  Cancel Choice
                </button>
              )}
              {canAct && state.phase === 'order' && (
                <button type="button" className="btn btn-primary" onClick={() => commit(lockOrders(state))}>
                  Lock Orders ({state.orderedIds.length}/{limit})
                </button>
              )}
              {canAct && state.phase === 'move' && (
                <>
                  {selectedUnitId && canExit(state, selectedUnitId) && (
                    <button type="button" className="btn btn-accent btn-sm" onClick={() => commit(exitUnit(state, selectedUnitId))}>
                      Exit Map
                    </button>
                  )}
                  {selectedUnitId && canEvacuate(state, selectedUnitId) && (
                    <button type="button" className="btn btn-success btn-sm" onClick={() => commit(evacuateOfficer(state, selectedUnitId))}>
                      Evacuate Officer
                    </button>
                  )}
                  {canLeaveOfficer(state) && (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => commit(leaveOfficer(state))}>
                      Leave Officer
                    </button>
                  )}
                  <button type="button" className="btn btn-primary" onClick={() => commit(lockMovement(state))}>
                    <Crosshair size={14} /> Proceed to Attacks
                  </button>
                </>
              )}
              {canAct && state.breakthrough && (
                <>
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => commit(takeBreakthrough(state))}>
                    Advance into Hex
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => commit(skipBreakthrough(state))}>
                    Hold Position
                  </button>
                </>
              )}
              {canAct &&
                state.phase === 'play' &&
                actor.side === 'rebel' &&
                SCENARIO_BY_ID[state.setup.scenarioId].ion &&
                state.ionCharge >= (SCENARIO_BY_ID[state.setup.scenarioId].ion?.need ?? 99) && (
                  <button type="button" className="btn btn-accent btn-sm" onClick={() => commit(fireIonCannon(state))}>
                    ⚡ Fire Ion Cannon
                  </button>
                )}
              {canAct && airReady(state) && (
                <button type="button" className="btn btn-accent btn-sm" onClick={() => commit(callAirSupport(state))}>
                  ✈ Deploy Reserve Speeders
                </button>
              )}
              {canAct && canPassForAttrition(state) && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => commit(passForAttrition(state))}>
                  Pass &amp; Thin Hand
                </button>
              )}
              {canAct && state.phase === 'deploy' && canSkipDeploy(state) && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => commit(skipDeploy(state))}>
                  {state.deploy?.kind === 'atat' ? 'Skip Deployment' : 'Continue'}
                </button>
              )}
              {canAct && state.phase === 'fleet' && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => commit(confirmFleet(state, fleetPick))}
                >
                  Discard {fleetPick.length} &amp; Draw {fleetPick.length + 1}
                </button>
              )}
              {canAct && (state.phase === 'battle' || state.phase === 'relocate') && (
                <button type="button" className="btn btn-primary" onClick={() => commit(endTurn(state))}>
                  End Turn
                </button>
              )}
              {state.phase === 'over' && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => mutateShared((current) => rematch(current))}
                >
                  <RotateCcw size={14} /> Rematch
                </button>
              )}
            </div>
          </div>

          {/* ANIMATED STEP-BY-STEP OFFICIAL COMBAT DICE TRAY */}
          {state.lastRoll && (
            <AnimatedBattleTarget
              effect={
                rollStage === 'done'
                  ? state.lastRoll.eliminated
                    ? 'ko'
                    : state.lastRoll.hits > 0
                    ? 'hit'
                    : state.lastRoll.retreats > 0
                    ? 'power'
                    : 'idle'
                  : rollStage === 'highlighting' && evaluatedDice[activeDieIdx]
                  ? evaluatedDice[activeDieIdx].outcome === 'hit'
                    ? 'hit'
                    : evaluatedDice[activeDieIdx].outcome === 'retreat'
                    ? 'power'
                    : 'idle'
                  : 'idle'
              }
              effectKey={`${fullRollAnimKey}_${rollStage}_${activeDieIdx}`}
              floatingText={
                rollStage === 'done'
                  ? state.lastRoll.eliminated
                    ? '💀 ELIMINATED!'
                    : state.lastRoll.hits > 0
                    ? `💥 ${state.lastRoll.hits} HIT${state.lastRoll.hits > 1 ? 'S' : ''}!`
                    : state.lastRoll.retreats > 0
                    ? `↩ ${state.lastRoll.retreats} RETREAT`
                    : 'NO HITS'
                  : null
              }
              style={{
                ...panelStyle,
                borderColor:
                  rollStage === 'highlighting' && evaluatedDice[activeDieIdx]
                    ? evaluatedDice[activeDieIdx].outcome === 'hit'
                      ? '#fb7185'
                      : evaluatedDice[activeDieIdx].outcome === 'retreat'
                      ? '#c084fc'
                      : 'rgba(148,163,184,0.45)'
                    : state.lastRoll.hits > 0
                    ? 'rgba(251, 113, 133, 0.6)'
                    : 'rgba(125, 211, 252, 0.35)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: '#94a3b8', marginBottom: 8, gap: 6, flexWrap: 'wrap' }}>
                <div>
                  <strong style={{ color: '#fde68a' }}>COMBAT DICE</strong>{' '}
                  <span>
                    • {state.lastRoll.attackerName} → {state.lastRoll.targetName}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: 4 }}>
                  {(rollStage === 'rolling' || rollStage === 'highlighting') ? (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ padding: '1px 7px', fontSize: 10 }}
                      onClick={() => {
                        setRollStage('done');
                        setActiveDieIdx(evaluatedDice.length - 1);
                      }}
                    >
                      Skip
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ padding: '1px 7px', fontSize: 10 }}
                      onClick={() => setRollReplayNonce((n) => n + 1)}
                    >
                      <RotateCcw size={10} /> Replay
                    </button>
                  )}
                </div>
              </div>

              {/* Tumbling Custom Battle of Hoth Dice with Per-Die Effect Badges */}
              <div style={{ display: 'flex', gap: 9, flexWrap: 'wrap', alignItems: 'flex-start', paddingTop: 4, paddingBottom: 4 }}>
                {evaluatedDice.map((die, index) => {
                  const isEvaluated =
                    rollStage === 'done' ||
                    (rollStage === 'highlighting' && index <= activeDieIdx);
                  const isSpotlight =
                    rollStage === 'highlighting' && index === activeDieIdx;
                  const isDimmed =
                    (rollStage === 'highlighting' && index > activeDieIdx) ||
                    (rollStage === 'done' && die.outcome === 'miss');

                  return (
                    <RollingCustomDie<DieFace>
                      key={`${fullRollAnimKey}_${index}`}
                      value={die.face}
                      allFaces={ALL_HOTH_DIE_FACES}
                      faceImages={HOTH_DIE_FACE_IMG}
                      rollKey={fullRollAnimKey}
                      durationMs={660}
                      delayMs={index * 85}
                      size={46}
                      outcome={isEvaluated ? die.outcome : 'pending'}
                      outcomeLabel={isEvaluated ? die.badge : null}
                      spotlight={isSpotlight}
                      dimmed={isDimmed}
                      title={`${die.faceTitle}: ${die.explanation}`}
                    />
                  );
                })}
              </div>

              {/* Live Per-Die Effect Highlight Callout Strip */}
              <div
                style={{
                  marginTop: 8,
                  padding: '7px 10px',
                  borderRadius: 8,
                  background: 'rgba(7, 14, 24, 0.84)',
                  border: `1px solid ${
                    rollStage === 'highlighting' && evaluatedDice[activeDieIdx]
                      ? evaluatedDice[activeDieIdx].outcome === 'hit'
                        ? 'rgba(251, 113, 133, 0.7)'
                        : evaluatedDice[activeDieIdx].outcome === 'retreat'
                        ? 'rgba(192, 132, 252, 0.7)'
                        : 'rgba(148, 163, 184, 0.35)'
                      : 'rgba(125, 211, 252, 0.25)'
                  }`,
                  fontSize: 12,
                  color: '#f8fafc',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8,
                  flexWrap: 'wrap',
                }}
              >
                {rollStage === 'rolling' ? (
                  <span style={{ color: '#fde68a', fontWeight: 700 }}>
                    Rolling {evaluatedDice.length} combat {evaluatedDice.length === 1 ? 'die' : 'dice'}…
                  </span>
                ) : rollStage === 'highlighting' && evaluatedDice[activeDieIdx] ? (
                  <div>
                    <strong
                      style={{
                        color:
                          evaluatedDice[activeDieIdx].outcome === 'hit'
                            ? '#fb7185'
                            : evaluatedDice[activeDieIdx].outcome === 'retreat'
                            ? '#d8b4fe'
                            : '#94a3b8',
                        marginRight: 6,
                      }}
                    >
                      Die {activeDieIdx + 1}/{evaluatedDice.length} ({evaluatedDice[activeDieIdx].faceTitle}):
                    </strong>
                    <span>{evaluatedDice[activeDieIdx].explanation}</span>
                  </div>
                ) : (
                  <>
                    <div>
                      <strong
                        style={{
                          color: state.lastRoll.eliminated
                            ? '#fb7185'
                            : state.lastRoll.hits > 0
                            ? '#fda4af'
                            : '#cbd5e1',
                        }}
                      >
                        {state.lastRoll.eliminated
                          ? `${state.lastRoll.targetName} ELIMINATED!`
                          : `Result: ${state.lastRoll.hits} Hit${state.lastRoll.hits === 1 ? '' : 's'}${
                              state.lastRoll.retreats > 0
                                ? ` • ${state.lastRoll.retreats} Retreat${state.lastRoll.retreats === 1 ? '' : 's'}`
                                : ''
                            }`}
                      </strong>
                    </div>
                    <span style={{ fontSize: 11, color: '#94a3b8' }}>
                      Hover any die for details
                    </span>
                  </>
                )}
              </div>
            </AnimatedBattleTarget>
          )}

          {/* OFFICIAL COMMAND & CAMPAIGN CARDS HAND */}
          <div style={panelStyle}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5, color: '#94a3b8', marginBottom: 8 }}>
              <strong style={{ color: '#e0f2fe' }}>
                {acting.name.toUpperCase()} · {acting.hand.length} COMMAND CARDS
                {!iAmActive && !covered ? ' (HIDDEN)' : ''}
              </strong>
              {state.pendingCardId && (
                <span style={{ color: '#fde68a', fontWeight: 700 }}>
                  Active: {cardLabel(state.pendingCardId).name}
                </span>
              )}
            </div>

            {covered ? (
              <button type="button" className="btn btn-primary" onClick={() => setRevealedKey(revealKey)}>
                Reveal {acting.name}’s Hand
              </button>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {/* Currently active Command Card shown visually while ordering/moving/battling */}
                {state.pendingCardId && state.phase !== 'play' && state.phase !== 'fleet' && state.phase !== 'pick-discard' && state.phase !== 'ridge-discard' && (
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center', background: 'rgba(7,14,24,0.75)', padding: 8, borderRadius: 9, border: '1px solid rgba(250,204,21,0.4)' }}>
                    <img
                      src={getHothCardImage(actor.side, cardDef(state.pendingCardId).id)}
                      alt={cardLabel(state.pendingCardId).name}
                      onClick={() => setZoomCard({ side: actor.side, uid: state.pendingCardId! })}
                      style={{ width: 62, borderRadius: 6, cursor: 'zoom-in', border: '1px solid rgba(250,204,21,0.5)' }}
                    />
                    <div style={{ fontSize: 12 }}>
                      <strong style={{ color: '#fde047' }}>{cardLabel(state.pendingCardId).name}</strong>
                      <div style={{ color: '#cbd5e1', marginTop: 3, lineHeight: 1.35 }}>
                        {cardLabel(state.pendingCardId).text}
                      </div>
                    </div>
                  </div>
                )}

                {canAct && state.phase === 'play' && (
                  <div className="hoth-hand-grid">
                    {actor.hand.map((uid) =>
                      renderCommandCardTile(actor.side, uid, {
                        disabled: !playable.has(uid),
                        onClick: () => commit(playCommand(state, uid)),
                      })
                    )}
                  </div>
                )}

                {canAct && state.phase === 'fleet' && (
                  <div className="hoth-hand-grid">
                    {actor.hand.map((uid) => {
                      const picked = fleetPick.includes(uid);
                      return renderCommandCardTile(actor.side, uid, {
                        picked,
                        tag: picked ? 'DISCARD' : undefined,
                        onClick: () =>
                          setFleetPick((current) => {
                            if (current.includes(uid)) return current.filter((id) => id !== uid);
                            if (current.length >= 3) return current;
                            return [...current, uid];
                          }),
                      });
                    })}
                  </div>
                )}

                {canAct && state.phase === 'ridge-discard' && (
                  <div className="hoth-hand-grid">
                    {acting.hand.map((uid) =>
                      renderCommandCardTile(acting.side, uid, {
                        tag: 'DISCARD',
                        onClick: () => commit(discardRidgeCard(state, uid)),
                      })
                    )}
                  </div>
                )}

                {canAct && state.phase === 'pick-discard' && (
                  <div className="hoth-hand-grid">
                    {actor.discard.map((uid) =>
                      renderCommandCardTile(actor.side, uid, {
                        tag: 'RECOVER',
                        onClick: () => commit(takeDiscard(state, uid)),
                      })
                    )}
                  </div>
                )}

                {/* Campaign One-Shot Cards */}
                {canAct &&
                  state.phase !== 'ridge-discard' &&
                  state.phase !== 'deploy' &&
                  actor.campaign.length > 0 && (
                    <div>
                      <div style={{ fontSize: 10.5, fontWeight: 800, color: '#7dd3fc', marginBottom: 6 }}>
                        CAMPAIGN SUPPORT CARDS (1-USE EACH)
                      </div>
                      <div className="hoth-hand-grid">
                        {actor.campaign.map((uid) =>
                          renderCommandCardTile(actor.side, uid, {
                            disabled: !campaignReady(state, uid),
                            tag: campaignReady(state, uid) ? 'READY' : undefined,
                            onClick: () => commit(playCampaign(state, uid)),
                          })
                        )}
                      </div>
                    </div>
                  )}

                {!iAmActive && (
                  <p style={{ margin: 0, color: '#94a3b8', fontSize: 12.5 }}>
                    Waiting for {acting.name}…
                  </p>
                )}
              </div>
            )}
          </div>

          {/* COMPACT BATTLE LOG */}
          <div style={{ ...panelStyle, maxHeight: 165, overflowY: 'auto' }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, color: '#7dd3fc', marginBottom: 5 }}>
              BATTLE LOG
            </div>
            {[...state.log].reverse().map((line) => (
              <div key={line.id} style={{ fontSize: 11.5, color: '#cbd5e1', marginBottom: 4 }}>
                {line.text}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ENLARGED CARD INSPECTOR MODAL */}
      {zoomCard && (
        <div className="modal-backdrop" onClick={() => setZoomCard(null)}>
          <div className="modal-card" style={{ maxWidth: 380, textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <strong style={{ color: '#fde68a', fontSize: 17 }}>{cardLabel(zoomCard.uid).name}</strong>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setZoomCard(null)}>
                <X size={15} />
              </button>
            </div>
            <img
              src={getHothCardImage(zoomCard.side, cardDef(zoomCard.uid).id)}
              alt={cardLabel(zoomCard.uid).name}
              style={{ width: '100%', borderRadius: 10, border: '2px solid rgba(250,204,21,0.55)', marginBottom: 10 }}
            />
            <p style={{ margin: 0, fontSize: 13, color: '#cbd5e1', lineHeight: 1.45 }}>
              {cardLabel(zoomCard.uid).text}
            </p>
          </div>
        </div>
      )}

      {/* OFFICIAL RULES & REFERENCE CHARTS MODAL */}
      {showHelp && (
        <div className="modal-backdrop" onClick={() => setShowHelp(false)}>
          <div
            className="modal-card"
            style={{ maxWidth: 760, maxHeight: '88vh', overflowY: 'auto' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <h2 className="modal-title" style={{ margin: 0 }}>
                <Shield size={16} style={{ display: 'inline', marginRight: 6 }} />
                Battle of Hoth — Tactical Reference
              </h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowHelp(false)}>
                <X size={15} />
              </button>
            </div>

            <div style={{ display: 'flex', gap: 7, marginBottom: 12 }}>
              <button
                type="button"
                className={`btn btn-sm ${helpTab === 'summary' ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => setHelpTab('summary')}
              >
                Turn &amp; Mission Briefing
              </button>
              <button
                type="button"
                className={`btn btn-sm ${helpTab === 'terrain' ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => setHelpTab('terrain')}
              >
                Official Terrain Chart
              </button>
              <button
                type="button"
                className={`btn btn-sm ${helpTab === 'units' ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => setHelpTab('units')}
              >
                Official Unit Chart
              </button>
            </div>

            {helpTab === 'summary' && (
              <div style={{ fontSize: 13, color: '#cbd5e1', lineHeight: 1.5 }}>
                <div style={{ padding: 10, borderRadius: 8, background: 'rgba(14,116,144,0.2)', border: '1px solid rgba(125,211,252,0.4)', marginBottom: 10 }}>
                  <strong style={{ color: '#fde68a' }}>{state.scenarioName}:</strong> {state.briefing}
                </div>
                {RULE_LINES.map((line) => (
                  <p key={line} style={{ margin: '0 0 7px' }}>
                    • {line}
                  </p>
                ))}
              </div>
            )}

            {helpTab === 'terrain' && (
              <img
                src={HOTH_REF_TERRAIN_IMG}
                alt="Official Battle of Hoth Terrain Reference"
                style={{ width: '100%', borderRadius: 10, border: '1px solid rgba(125,211,252,0.4)' }}
              />
            )}

            {helpTab === 'units' && (
              <img
                src={HOTH_REF_UNITS_IMG}
                alt="Official Battle of Hoth Units Reference"
                style={{ width: '100%', borderRadius: 10, border: '1px solid rgba(125,211,252,0.4)' }}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
};
