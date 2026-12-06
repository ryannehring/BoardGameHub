import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  Award,
  Bot,
  Check,
  CheckCircle2,
  Crown,
  Eye,
  EyeOff,
  FastForward,
  HelpCircle,
  Link2,
  Lock,
  LogOut,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Skull,
  Sparkles,
  Swords,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  ActiveRoomSummary,
  claimSeatInGame,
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
  updateLobbyMember,
} from '../../hub/lanSync';
import { useRoomMoves } from '../../hub/useRoomMoves';
import { GameMenu } from '../../hub/GameMenu';
import { generateCryptoSeed, resolveGameSeed } from '../../hub/random';
import { SeedBadge, SeedInputRow } from '../../hub/SeedControls';
import {
  AnimatedActionCard,
  AnimatedBattleTarget,
  BATTLE_ACTION_THEME,
  BattleProjectileLane,
  BattleStepBanner,
  CardAnimState,
  renderActionIcon,
  TargetVfxState,
  useBattleStepPlayer,
} from '../../hub/animations';
import { ALL_FIGHT_CARDS, FIGHTER_LIST, FIGHTERS } from './fighters';
import { FightCardView } from './FightCardView';
import {
  commitBuildChoice,
  createTagTeamGame,
  enterBuildPhase,
  isFightRoundFinished,
  resolveNextClash,
  swapStartingOrder,
} from './tagTeamEngine';
import {
  ClashStep,
  FightCardDef,
  FighterDef,
  FighterId,
  FighterRuntimeState,
  TagTeamConfig,
  TagTeamPlayerState,
  TagTeamState,
} from './types';
import './tagTeamTheme.css';

interface TagTeamAppProps {
  initialRoomCode: string | null;
  onBackHome: () => void;
}

export const TagTeamApp: React.FC<TagTeamAppProps> = ({
  initialRoomCode,
  onBackHome,
}) => {
  const clientIdRef = useRef<string>(getClientId());
  const clientId = clientIdRef.current;

  const [state, setState] = useState<TagTeamState | null>(null);
  const [lanRoomId, setLanRoomId] = useState<string | null>(null);
  const [lanPhase, setLanPhase] = useState<'lobby' | 'playing' | null>(null);
  const [lobbyState, setLobbyState] = useState<LobbyState | null>(null);
  const [seatOwners, setSeatOwners] = useState<Record<string, string>>({});
  const [lanConnected, setLanConnected] = useState<boolean>(false);
  const [lanClientsCount, setLanClientsCount] = useState<number>(1);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  // Setup state — defaults to Official First Game (Joan & Ching Shih vs Bodvar & Wong Fei-Hung)
  const [setupMode, setSetupMode] = useState<'lan' | 'ai' | 'local'>('lan');
  const [activeRooms, setActiveRooms] = useState<ActiveRoomSummary[]>([]);
  const [myName, setMyName] = useState('Player 1');
  const [roomCodeInput, setRoomCodeInput] = useState(initialRoomCode || 'ARENA');
  const [p1Name, setP1Name] = useState('Player 1');
  const [p2Name, setP2Name] = useState('Player 2');
  const [p1Team, setP1Team] = useState<[FighterId, FighterId]>([
    'joan',
    'ching-shih',
  ]);
  const [p2Team, setP2Team] = useState<[FighterId, FighterId]>([
    'bodvar',
    'wong-fei-hung',
  ]);
  const [seedInput, setSeedInput] = useState('');

  // Build! step selection (use index into buildOptions so duplicate cards work cleanly!)
  const [selectedBuildOptIdx, setSelectedBuildOptIdx] = useState<number | null>(
    null
  );
  const [selectedInsertIndex, setSelectedInsertIndex] = useState<number | null>(
    null
  );
  const [hotSeatRevealedIndex, setHotSeatRevealedIndex] = useState<0 | 1 | null>(
    null
  );
  const [autoFighting, setAutoFighting] = useState(false);
  const [zoomTarget, setZoomTarget] = useState<
    | { kind: 'card'; card: FightCardDef; flipped?: boolean }
    | { kind: 'fighter'; fighter: FighterDef; showBearBack?: boolean }
    | null
  >(null);

  // Close enlarged Card / Fighter modal on Escape key
  useEffect(() => {
    if (!zoomTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoomTarget(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [zoomTarget]);

  const controlledPlayerIndex = useMemo<0 | 1 | null>(() => {
    if (!lanRoomId || !state) return null;
    for (const [pid, ownerCid] of Object.entries(seatOwners)) {
      if (ownerCid === clientId) {
        const idx = state.players.findIndex((p) => p.id === pid);
        if (idx === 0 || idx === 1) return idx;
      }
    }
    return null;
  }, [lanRoomId, state, seatOwners, clientId]);

  const showRoomSnapshot = useCallback(
    (payload: RoomSyncPayload<TagTeamState>) => {
      setLanClientsCount(payload.connectedClients || 1);
      setLanPhase(payload.phase);
      setLobbyState(payload.lobby);
      setSeatOwners(payload.seatOwners || {});
      if (payload.phase === 'playing' && payload.state) {
        setState(payload.state);
      } else if (payload.phase === 'lobby') {
        setState(null);
      }
    },
    []
  );

  const { applySnapshot: applyRoomSnapshot, enterRoom, mutateShared, roomInstanceId } = useRoomMoves<TagTeamState>(
    lanRoomId, 'tag-team', clientId, showRoomSnapshot, setErrorMsg, setState
  );

  useEffect(() => {
    if (state || lanRoomId) return;
    let alive = true;
    const load = async () => {
      const list = await fetchActiveRooms('tag-team');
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
    fetchRoomState<TagTeamState>(initialRoomCode).then(async (existing) => {
      if (!alive || !existing || existing.gameType !== 'tag-team') return;
      if (existing.phase === 'lobby') {
        const res = await joinLanLobby<TagTeamState>(initialRoomCode, clientId);
        if (alive && res.data) {
          setLanRoomId(res.data.roomId);
          setUrlParams('tag-team', res.data.roomId);
          enterRoom(res.data);
        }
      } else if (existing.phase === 'playing' && existing.state) {
        setLanRoomId(existing.roomId);
        setUrlParams('tag-team', existing.roomId);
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
      setLanClientsCount(1);
      return;
    }
    return subscribeToRoom<TagTeamState>(lanRoomId, {
      onSync: (payload) => {
        setLanClientsCount(payload.connectedClients || 1);
        applyRoomSnapshot(payload);
      },
      onPresence: (cnt) => setLanClientsCount(cnt || 1),
      onStatusChange: (ok) => setLanConnected(ok),
    }, roomInstanceId);
  }, [lanRoomId, roomInstanceId, applyRoomSnapshot]);

  useEffect(() => {
    setSelectedBuildOptIdx(null);
    setSelectedInsertIndex(null);
    setHotSeatRevealedIndex(null);
    if (state?.phase !== 'fight') setAutoFighting(false);
  }, [state?.round, state?.phase]);

  // Step-by-step animated clash player (powered by reusable Hub animations!)
  const activeClash = useMemo(() => {
    if (!state?.lastClash) return null;
    if (state.phase === 'fight' && state.lastClash.round === state.round) {
      return state.lastClash;
    }
    if (state.phase === 'game_over' && state.lastClash.round === state.round) {
      return state.lastClash;
    }
    return null;
  }, [state]);

  const clashSequenceKey = useMemo(() => {
    if (!activeClash || !state) return null;
    return `${activeClash.round}_${activeClash.turnNumber}_${activeClash.p1CardId}_${activeClash.p2CardId}_${state.roundClashes.length}`;
  }, [activeClash, state]);

  const clashSteps = useMemo<ClashStep[]>(() => {
    if (!activeClash) return [];
    if (activeClash.steps && activeClash.steps.length > 0) {
      return activeClash.steps;
    }
    // Backwards-compatible fallback for older saved/synced clashes without structured steps
    return activeClash.notes.map((n, i) => ({
      id: `fallback_${activeClash.round}_${activeClash.turnNumber}_${i}`,
      kind: 'special',
      actorSide: 'both',
      targetSide: 'both',
      label: n,
    }));
  }, [activeClash]);

  const clashPlayer = useBattleStepPlayer<ClashStep>({
    sequenceKey: clashSequenceKey,
    steps: clashSteps,
    initialSpeed: 1,
  });

  // Progressive visual HP & Power preview while stepping through a clash's actions
  const visualStats = useMemo(() => {
    if (
      !state ||
      !activeClash ||
      !clashPlayer.isPlaying ||
      !activeClash.preHp ||
      !activeClash.prePower
    ) {
      return null;
    }
    const hp: [[number, number], [number, number]] = [
      [activeClash.preHp[0][0], activeClash.preHp[0][1]],
      [activeClash.preHp[1][0], activeClash.preHp[1][1]],
    ];
    const power: [[number, number], [number, number]] = [
      [activeClash.prePower[0][0], activeClash.prePower[0][1]],
      [activeClash.prePower[1][0], activeClash.prePower[1][1]],
    ];
    for (let i = 0; i <= clashPlayer.activeIndex && i < clashSteps.length; i++) {
      const st = clashSteps[i];
      if (st.hpChange) {
        const { side, fighterIdx, delta } = st.hpChange;
        const maxHp = state.players[side].fighters[fighterIdx].maxHp;
        hp[side][fighterIdx] = Math.max(0, Math.min(maxHp, hp[side][fighterIdx] + delta));
      }
      if (st.powerChange) {
        const { side, fighterIdx, delta } = st.powerChange;
        power[side][fighterIdx] = Math.max(0, power[side][fighterIdx] + delta);
      }
    }
    return { hp, power };
  }, [state, activeClash, clashPlayer.isPlaying, clashPlayer.activeIndex, clashSteps]);

  // Auto-Fight waits for EVERY animated step in the current clash to finish before advancing to the next turn!
  useEffect(() => {
    if (!autoFighting || !state) return;
    if (
      state.phase !== 'fight' ||
      state.winnerIndex !== null ||
      isFightRoundFinished(state)
    ) {
      setAutoFighting(false);
      return;
    }
    // Wait while the current clash is still stepping through its effects (or user paused it)
    if (clashPlayer.isPlaying) return;

    const pauseBetweenTurnsMs =
      state.fightTurnIndex === 0
        ? 220
        : Math.max(260, Math.round(580 / clashPlayer.speed));

    const t = setTimeout(() => {
      mutateShared((s) => resolveNextClash(s));
    }, pauseBetweenTurnsMs);
    return () => clearTimeout(t);
  }, [autoFighting, state, mutateShared, clashPlayer.isPlaying, clashPlayer.speed]);

  // === LOBBY HANDLERS ===
  const handleCreateLobby = async () => {
    setErrorMsg(null);
    const code = sanitizeRoomCode(roomCodeInput);
    const res = await createLanLobby<TagTeamState>(
      code,
      clientId,
      myName.trim() || 'Player 1',
      false,
      'tag-team',
      undefined,
      undefined,
      { seed: resolveGameSeed(seedInput) }
    );
    if (res.error || !res.data) {
      setErrorMsg(res.error || 'Could not create Tag Team lobby');
      return;
    }

    setLanRoomId(code);
    setUrlParams('tag-team', code);
    enterRoom(res.data);
  };

  const handleJoinRoom = async (roomId: string) => {
    setErrorMsg(null);
    const code = sanitizeRoomCode(roomId);
    const existing = await fetchRoomState<TagTeamState>(code);
    if (!existing) {
      setErrorMsg('Room not found.');
      return;
    }
    if (existing.gameType !== 'tag-team') {
      setErrorMsg('That room is for a different game. Choose it from the hub.');
      return;
    }
    if (existing.phase === 'lobby') {
      const res = await joinLanLobby<TagTeamState>(
        code,
        clientId,
        myName.trim() || undefined
      );
      if (res.error || !res.data) {
        setErrorMsg(res.error || 'Could not join lobby');
        return;
      }

      setLanRoomId(code);
      setUrlParams('tag-team', code);
      enterRoom(res.data);
    } else {
      setLanRoomId(code);
      setUrlParams('tag-team', code);
      enterRoom(existing);
    }
  };

  const handleToggleLobbyFighter = async (fid: FighterId) => {
    if (!lanRoomId || !lobbyState) return;
    const me = lobbyState.members.find((m) => m.clientId === clientId);
    if (!me) return;
    setErrorMsg(null);

    let nextFighters: string[];
    if (me.fighterIds.includes(fid)) {
      nextFighters = me.fighterIds.filter((id) => id !== fid);
    } else if (me.fighterIds.length >= 2) {
      nextFighters = [me.fighterIds[1], fid];
    } else {
      nextFighters = [...me.fighterIds, fid];
    }

    const res = await updateLobbyMember<TagTeamState>(lanRoomId, clientId, {
      fighterIds: nextFighters,
      ready: false,
    });
    if (res.error) setErrorMsg(res.error);
    else if (res.data) {
      applyRoomSnapshot(res.data);
    }
  };

  const handleUpdateLobbyMe = async (patch: { name?: string; ready?: boolean }) => {
    if (!lanRoomId) return;
    setErrorMsg(null);
    const res = await updateLobbyMember<TagTeamState>(lanRoomId, clientId, patch);
    if (res.error) setErrorMsg(res.error);
    else if (res.data) {
      applyRoomSnapshot(res.data);
    }
  };

  const handleStartLobbyMatch = async () => {
    if (!lanRoomId || !lobbyState) return;
    if (lobbyState.members.length !== 2) {
      setErrorMsg('Tag Team requires 2 players in the lobby!');
      return;
    }
    const [m0, m1] = lobbyState.members;
    if (m0.fighterIds.length !== 2 || m1.fighterIds.length !== 2) {
      setErrorMsg('Both players must choose 2 Fighters first.');
      return;
    }

    const cfg: TagTeamConfig = {
      players: [
        {
          name: m0.name.trim() || 'Player 1',
          fighterIds: [
            m0.fighterIds[0] as FighterId,
            m0.fighterIds[1] as FighterId,
          ],
        },
        {
          name: m1.name.trim() || 'Player 2',
          fighterIds: [
            m1.fighterIds[0] as FighterId,
            m1.fighterIds[1] as FighterId,
          ],
        },
      ],
      seed:
        typeof lobbyState.settings?.seed === 'number' && Number.isFinite(lobbyState.settings.seed)
          ? lobbyState.settings.seed
          : resolveGameSeed(seedInput),
    };

    const fresh = createTagTeamGame(cfg);
    const owners: Record<string, string> = {
      p_1: m0.clientId,
      p_2: m1.clientId,
    };

    const res = await startLanLobbyGame(lanRoomId, clientId, fresh, owners);
    if (res.error) setErrorMsg(res.error);
    else if (res.data) {
      applyRoomSnapshot(res.data);
    }
  };

  const handleLeaveOrReset = async () => {
    setAutoFighting(false);
    if (lanRoomId && lanPhase === 'lobby') {
      await leaveLanLobby(lanRoomId, clientId);
    }
    setLanRoomId(null);
    setLanPhase(null);
    setLobbyState(null);
    setSeatOwners({});
    setState(null);
    setUrlParams('tag-team', null);
  };

  const handleRematch = () => {
    if (!state) return;
    const cfg: TagTeamConfig = {
      players: [
        {
          name: state.players[0].name,
          fighterIds: [
            state.players[0].fighters[0].fighterId,
            state.players[0].fighters[1].fighterId,
          ],
          isAi: state.players[0].isAi,
        },
        {
          name: state.players[1].name,
          fighterIds: [
            state.players[1].fighters[0].fighterId,
            state.players[1].fighters[1].fighterId,
          ],
          isAi: state.players[1].isAi,
        },
      ],
      seed: generateCryptoSeed(),
    };
    mutateShared(() => createTagTeamGame(cfg));
  };

  const handleCopyLink = () => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(window.location.href).catch(() => {});
    }
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  const toggleLocalTeamPick = (side: 0 | 1, fid: FighterId) => {
    const otherTeam = side === 0 ? p2Team : p1Team;
    if (otherTeam.includes(fid)) return;
    const setter = side === 0 ? setP1Team : setP2Team;
    setter((prev) => {
      if (prev.includes(fid)) return prev;
      return [prev[1], fid];
    });
  };

  const startLocalOrAiMatch = () => {
    const cfg: TagTeamConfig = {
      players: [
        { name: p1Name.trim() || 'Player 1', fighterIds: p1Team, isAi: false },
        {
          name: setupMode === 'ai' ? 'Arena Bot' : p2Name.trim() || 'Player 2',
          fighterIds: p2Team,
          isAi: setupMode === 'ai',
        },
      ],
      seed: resolveGameSeed(seedInput),
    };
    setLanRoomId(null);
    setLanPhase(null);
    setState(createTagTeamGame(cfg));
  };

  const renderZoomModal = () => {
    if (!zoomTarget) return null;

    if (zoomTarget.kind === 'card') {
      const { card, flipped } = zoomTarget;
      const fighter = FIGHTERS[card.fighterId];
      return (
        <div
          className="modal-backdrop"
          style={{ zIndex: 200 }}
          onClick={() => setZoomTarget(null)}
        >
          <div
            className="modal-card"
            style={{
              maxWidth: 680,
              display: 'flex',
              gap: 20,
              alignItems: 'flex-start',
              flexWrap: 'wrap',
              justifyContent: 'center',
              borderColor: fighter.color,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                width: 310,
                maxWidth: '100%',
                borderRadius: 14,
                overflow: 'hidden',
                border: `2.5px solid ${fighter.color}`,
                boxShadow: '0 14px 36px rgba(0,0,0,0.6)',
                flexShrink: 0,
              }}
            >
              <img
                src={card.imageUrl}
                alt={`${fighter.name} - ${card.name}`}
                style={{
                  width: '100%',
                  display: 'block',
                  transform: flipped ? 'rotate(180deg)' : undefined,
                }}
              />
            </div>

            <div style={{ flex: 1, minWidth: 220, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 800, color: fighter.color, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                    {fighter.name} • {card.copies}× in Deck{card.isStartingCard ? ' • Starting Card' : ''}
                  </div>
                  <h2 className="modal-title" style={{ margin: '4px 0 0', fontSize: 22 }}>
                    {card.name}
                  </h2>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setZoomTarget(null)}
                >
                  <X size={15} />
                </button>
              </div>

              {flipped && (
                <div style={{ padding: '6px 10px', borderRadius: 7, background: 'rgba(22, 163, 74, 0.22)', border: '1px solid #4ade80', color: '#bbf7d0', fontSize: 12.5, fontWeight: 700 }}>
                  {card.flippedDescription}
                </div>
              )}

              <div style={{ fontSize: 14, color: 'var(--text-primary)', lineHeight: 1.55 }}>
                {card.description}
              </div>

              {card.instantBonus && (
                <div style={{ padding: '8px 10px', borderRadius: 8, background: 'rgba(250, 204, 21, 0.16)', border: '1px solid rgba(250, 204, 21, 0.5)', color: '#fde047', fontSize: 12.5, fontWeight: 700 }}>
                  ⚡ {card.instantBonus.label}
                </div>
              )}

              <div style={{ marginTop: 'auto', paddingTop: 10 }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() =>
                    setZoomTarget({ kind: 'fighter', fighter })
                  }
                >
                  View {fighter.name}’s Fighter Board
                </button>
              </div>
            </div>
          </div>
        </div>
      );
    }

    // Fighter Board Zoom Modal
    const { fighter, showBearBack } = zoomTarget;
    const imgSrc =
      fighter.id === 'bodvar' && showBearBack
        ? '/assets/tag-team/boards/bodvar_board-back.webp'
        : fighter.boardUrl;

    return (
      <div
        className="modal-backdrop"
        style={{ zIndex: 200 }}
        onClick={() => setZoomTarget(null)}
      >
        <div
          className="modal-card"
          style={{
            maxWidth: 740,
            display: 'flex',
            gap: 20,
            alignItems: 'flex-start',
            flexWrap: 'wrap',
            justifyContent: 'center',
            borderColor: fighter.color,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div
            style={{
              width: 280,
              maxWidth: '100%',
              borderRadius: 12,
              overflow: 'hidden',
              border: `2.5px solid ${fighter.color}`,
              boxShadow: '0 14px 36px rgba(0,0,0,0.6)',
              flexShrink: 0,
            }}
          >
            <img
              src={imgSrc}
              alt={`${fighter.name} Fighter Board`}
              style={{ width: '100%', display: 'block' }}
            />
          </div>

          <div style={{ flex: 1, minWidth: 240, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)' }}>
                  {fighter.nickname} • {fighter.roleTags.join(' • ')}
                </div>
                <h2 className="modal-title" style={{ margin: '3px 0 0', fontSize: 24, color: fighter.color }}>
                  {fighter.id === 'bodvar' && showBearBack
                    ? 'Berserker Bear'
                    : fighter.name}
                </h2>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setZoomTarget(null)}
              >
                <X size={15} />
              </button>
            </div>

            <div style={{ display: 'flex', gap: 10, fontSize: 13 }}>
              <span className="metric-chip">
                <strong style={{ color: '#4ade80' }}>
                  {fighter.id === 'the-fey-folk'
                    ? '3 / 4 / 5 HP'
                    : fighter.id === 'bodvar' && showBearBack
                    ? '15 HP'
                    : `${fighter.maxHp} HP`}
                </strong>
              </span>
              <span className="metric-chip">
                <strong style={{ color: '#c084fc' }}>
                  Start Power: {fighter.startingPower}
                </strong>
              </span>
            </div>

            <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              {fighter.bio}
            </p>

            <div className="dash-card-panel" style={{ fontSize: 12.5, color: 'var(--gold-bright)', lineHeight: 1.45 }}>
              <strong>Special Mechanics:</strong> {fighter.specialSummary}
            </div>

            {fighter.id === 'bodvar' && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                style={{ alignSelf: 'flex-start' }}
                onClick={() =>
                  setZoomTarget({
                    kind: 'fighter',
                    fighter,
                    showBearBack: !showBearBack,
                  })
                }
              >
                <ArrowLeftRight size={13} />{' '}
                {showBearBack
                  ? 'Flip to Bödvar Side'
                  : 'Flip to Berserker Bear Side'}
              </button>
            )}

            <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 4 }}>
              <strong>Deck Cards ({fighter.cards.length} unique / 10 total):</strong>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 6 }}>
                {fighter.cards.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ fontSize: 11, padding: '3px 7px' }}
                    onClick={() => setZoomTarget({ kind: 'card', card: c })}
                  >
                    {c.name} ×{c.copies}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // === VIEW 1: LAN FIGHTER SELECT LOBBY (ALL 12 BASE FIGHTERS!) ===
  if (lanRoomId && lanPhase === 'lobby' && lobbyState) {
    const me = lobbyState.members.find((m) => m.clientId === clientId) ?? null;
    const isHost = lobbyState.hostClientId === clientId;
    const bothReadyToStart =
      lobbyState.members.length === 2 &&
      lobbyState.members.every((m) => m.fighterIds.length === 2);

    return (
      <div className="setup-screen">
        <div className="setup-container" style={{ maxWidth: 1120 }}>
          <div className="setup-hero" style={{ marginBottom: 14 }}>
            <h1 style={{ fontSize: 32, color: '#fb923c' }}>
              TAG TEAM — FIGHTER SELECT (ALL 12 BASE FIGHTERS)
            </h1>
            <p>
              Each player drafts a team of <strong>2 unique Fighters</strong>. Your Build! Step cards remain secret on your own screen!
            </p>
          </div>

          <div
            className="dash-card-panel"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
              padding: '10px 16px',
              borderColor: 'rgba(251, 146, 60, 0.5)',
              marginBottom: 14,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Wifi size={15} color="#34d399" />
              <strong style={{ color: 'var(--gold-bright)', letterSpacing: '0.06em' }}>
                ROOM: {lanRoomId}
              </strong>
              <span style={{ fontSize: 12, color: '#7dd3fc' }}>
                {lobbyState.members.length}/2 Players ({lanClientsCount} online)
              </span>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn btn-accent btn-sm" onClick={handleCopyLink}>
                {copiedLink ? <Check size={13} /> : <Link2 size={13} />}
                {copiedLink ? 'Copied!' : 'Copy Invite Link'}
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={handleLeaveOrReset}>
                <LogOut size={13} /> Leave
              </button>
            </div>
          </div>

          {errorMsg && (
            <div style={{ padding: '8px 12px', marginBottom: 12, borderRadius: 8, background: 'rgba(220,38,38,0.22)', border: '1px solid #f87171', color: '#fecaca', fontSize: 12.5 }}>
              {errorMsg}
            </div>
          )}

          {/* 2 Player Slots */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
            {[0, 1].map((slot) => {
              const m = lobbyState.members[slot];
              if (!m) {
                return (
                  <div
                    key={slot}
                    className="dash-card-panel"
                    style={{ padding: 16, textAlign: 'center', borderStyle: 'dashed', color: 'var(--text-muted)' }}
                  >
                    Waiting for Player {slot + 1} to join Room <strong>{lanRoomId}</strong>...
                  </div>
                );
              }
              const isMe = m.clientId === clientId;
              return (
                <div
                  key={m.clientId}
                  className="dash-card-panel"
                  style={{ padding: '10px 14px', borderColor: isMe ? 'var(--gold)' : 'var(--border-subtle)' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}>
                    {isMe ? (
                      <input
                        className="setup-input"
                        style={{ padding: '4px 8px', fontWeight: 700 }}
                        value={m.name}
                        onChange={(e) => handleUpdateLobbyMe({ name: e.target.value })}
                      />
                    ) : (
                      <strong>{m.name}</strong>
                    )}
                    {m.clientId === lobbyState.hostClientId && <Crown size={14} color="#facc15" />}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {m.fighterIds.length === 0 ? (
                        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Pick 2 Fighters below...</span>
                      ) : (
                        m.fighterIds.map((fid) => {
                          const f = FIGHTERS[fid as FighterId];
                          if (!f) return null;
                          return (
                            <span
                              key={fid}
                              style={{
                                fontSize: 11.5,
                                fontWeight: 700,
                                padding: '2px 8px',
                                borderRadius: 99,
                                background: `${f.color}28`,
                                border: `1px solid ${f.color}`,
                                color: '#fff',
                              }}
                            >
                              {f.name}
                            </span>
                          );
                        })
                      )}
                    </div>
                    {isMe ? (
                      <button
                        type="button"
                        className={`btn btn-sm ${m.ready ? 'btn-ghost' : 'btn-success'}`}
                        disabled={m.fighterIds.length !== 2}
                        onClick={() => handleUpdateLobbyMe({ ready: !m.ready })}
                      >
                        <CheckCircle2 size={13} /> {m.ready ? 'Unready' : 'Ready'}
                      </button>
                    ) : (
                      <span style={{ fontSize: 11.5, fontWeight: 700, color: m.ready ? '#6ee7b7' : 'var(--text-muted)' }}>
                        {m.ready ? 'Ready ✓' : `${m.fighterIds.length}/2`}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* 12 Official Fighters Roster */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(245px, 1fr))', gap: 10 }}>
            {FIGHTER_LIST.map((f) => {
              const owner = lobbyState.members.find((m) => m.fighterIds.includes(f.id));
              const isMine = owner?.clientId === clientId;
              const takenByOther = Boolean(owner && !isMine);

              return (
                <div
                  key={f.id}
                  className="setup-player-card"
                  style={{
                    padding: 11,
                    gap: 8,
                    borderColor: isMine ? f.color : `${f.color}44`,
                    boxShadow: isMine ? `0 0 18px ${f.color}44` : undefined,
                    opacity: takenByOther ? 0.52 : 1,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <img
                      src={f.portraitUrl}
                      alt={f.name}
                      title={`Click to enlarge ${f.name}’s Fighter Board`}
                      onClick={() => setZoomTarget({ kind: 'fighter', fighter: f })}
                      style={{
                        width: 46,
                        height: 46,
                        borderRadius: '50%',
                        objectFit: 'cover',
                        border: `2px solid ${f.color}`,
                        flexShrink: 0,
                        background: '#0b131e',
                        cursor: 'zoom-in',
                      }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="font-display" style={{ fontSize: 14.5, fontWeight: 700, color: f.color }}>
                        {f.name}
                      </div>
                      <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                        {f.nickname}
                      </div>
                      <div style={{ fontSize: 10.5, marginTop: 2, display: 'flex', gap: 8 }}>
                        <span style={{ color: '#4ade80', fontWeight: 700 }}>
                          {f.id === 'the-fey-folk' ? '3/4/5 HP' : `${f.maxHp} HP`}
                        </span>
                        <span style={{ color: '#c084fc', fontWeight: 700 }}>
                          {f.startingPower} PWR
                        </span>
                      </div>
                    </div>
                  </div>

                  <div style={{ fontSize: 11, color: 'var(--text-secondary)', lineHeight: 1.35, flex: 1 }}>
                    {f.specialSummary}
                  </div>

                  <button
                    type="button"
                    className={`btn btn-sm ${
                      isMine ? 'btn-success' : takenByOther ? 'btn-ghost' : 'btn-primary'
                    }`}
                    style={{ width: '100%' }}
                    disabled={takenByOther || !me}
                    onClick={() => handleToggleLobbyFighter(f.id)}
                  >
                    {isMine
                      ? '✓ On Your Team'
                      : takenByOther && owner
                      ? `Drafted by ${owner.name}`
                      : `Draft ${f.name}`}
                  </button>
                </div>
              );
            })}
          </div>

          <div style={{ marginTop: 20, textAlign: 'center' }}>
            {isHost ? (
              <button
                type="button"
                className="btn btn-primary"
                style={{ padding: '12px 34px', fontSize: 15 }}
                disabled={!bothReadyToStart}
                onClick={handleStartLobbyMatch}
              >
                <Swords size={16} />{' '}
                {bothReadyToStart
                  ? 'START TAG TEAM FIGHT!'
                  : 'Waiting for Both Players to Pick 2 Fighters...'}
              </button>
            ) : (
              <div className="dash-card-panel" style={{ display: 'inline-block', padding: '10px 20px', fontSize: 13 }}>
                Waiting for the Host to start the Fight...
              </div>
            )}
          </div>
        </div>
        {renderZoomModal()}
      </div>
    );
  }

  // === VIEW 2: SETUP SCREEN ===
  if (!state) {
    return (
      <div className="setup-screen">
        <div className="setup-container" style={{ maxWidth: 1080 }}>
          <div style={{ marginBottom: 10 }}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onBackHome}>
              <ArrowLeft size={14} /> Back to Game Hub
            </button>
          </div>

          <div className="setup-hero" style={{ marginBottom: 16 }}>
            <h1 style={{ fontSize: 38, color: '#fb923c' }}>TAG TEAM</h1>
            <p>
              Official 12-Fighter Base Set • 120 Official Cards • Never Shuffle Your Deck
            </p>
          </div>

          <div style={{ display: 'flex', justifyContent: 'center', gap: 10, marginBottom: 18, flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`btn ${setupMode === 'lan' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setSetupMode('lan')}
            >
              <Wifi size={15} /> LAN 2P (Secret Drafting)
            </button>
            <button
              type="button"
              className={`btn ${setupMode === 'ai' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setSetupMode('ai')}
            >
              <Bot size={15} /> Solo vs AI Bot
            </button>
            <button
              type="button"
              className={`btn ${setupMode === 'local' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setSetupMode('local')}
            >
              <Users size={15} /> Local 2P Pass-and-Play
            </button>
          </div>

          {setupMode === 'lan' ? (
            <div style={{ maxWidth: 720, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div
                className="dash-card-panel"
                style={{
                  padding: '14px 18px',
                  borderColor: activeRooms.length > 0 ? 'rgba(52,211,153,0.5)' : 'var(--border-subtle)',
                  background: activeRooms.length > 0 ? 'rgba(6,78,59,0.22)' : undefined,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12, fontWeight: 700, color: activeRooms.length > 0 ? '#6ee7b7' : 'var(--gold)', marginBottom: 8 }}>
                  <Radio size={14} /> ACTIVE TAG TEAM LAN ROOMS
                </div>
                {activeRooms.length === 0 ? (
                  <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>
                    No active Tag Team lobbies on your network yet. Create one below!
                  </p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                    {activeRooms.map((r) => (
                      <div
                        key={r.roomId}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          padding: '9px 12px',
                          borderRadius: 8,
                          background: 'rgba(9,17,26,0.72)',
                          border: '1px solid rgba(52,211,153,0.3)',
                        }}
                      >
                        <div>
                          <strong style={{ color: 'var(--gold-bright)', marginRight: 8 }}>
                            {r.roomId}
                          </strong>
                          <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                            {r.phase === 'lobby' ? 'Fighter Select Open' : `Round ${r.turn}`} •{' '}
                            {r.playersSummary.join(' vs ')}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="btn btn-success btn-sm"
                          onClick={() => handleJoinRoom(r.roomId)}
                        >
                          <Wifi size={13} /> {r.phase === 'lobby' ? 'Join Lobby' : 'Join Match'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="dash-card-panel" style={{ padding: '18px 20px' }}>
                <h2 className="font-display" style={{ margin: '0 0 6px', fontSize: 18, color: 'var(--gold-bright)' }}>
                  Host a Tag Team Lobby
                </h2>
                <p style={{ margin: '0 0 14px', fontSize: 13, color: 'var(--text-secondary)' }}>
                  Draft from all 12 official base-set Fighters in the lobby, then secretly program your Fight Deck every round!
                </p>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
                  <div>
                    <label style={{ display: 'block', fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 4 }}>
                      Your Name
                    </label>
                    <input className="setup-input" value={myName} onChange={(e) => setMyName(e.target.value)} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 4 }}>
                      Room Code
                    </label>
                    <input
                      className="setup-input"
                      style={{ textTransform: 'uppercase', fontWeight: 700 }}
                      value={roomCodeInput}
                      onChange={(e) => setRoomCodeInput(e.target.value)}
                    />
                  </div>
                </div>
                {errorMsg && <div style={{ color: '#fca5a5', fontSize: 12, marginBottom: 10 }}>{errorMsg}</div>}
                <SeedInputRow value={seedInput} onChange={setSeedInput} style={{ marginBottom: 12 }} />
                <button type="button" className="btn btn-primary" onClick={handleCreateLobby}>
                  <Play size={15} /> Create Fighter Select Lobby ({sanitizeRoomCode(roomCodeInput)})
                </button>
              </div>
            </div>
          ) : (
            <div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 16 }}>
                {[0, 1].map((side) => {
                  const isP1 = side === 0;
                  const team = isP1 ? p1Team : p2Team;
                  return (
                    <div key={side} className="dash-card-panel" style={{ padding: 14 }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, gap: 8 }}>
                        {isP1 ? (
                          <input
                            className="setup-input"
                            style={{ maxWidth: 180, fontWeight: 700 }}
                            value={p1Name}
                            onChange={(e) => setP1Name(e.target.value)}
                          />
                        ) : setupMode === 'ai' ? (
                          <strong style={{ color: '#38bdf8' }}>Arena Bot (AI)</strong>
                        ) : (
                          <input
                            className="setup-input"
                            style={{ maxWidth: 180, fontWeight: 700 }}
                            value={p2Name}
                            onChange={(e) => setP2Name(e.target.value)}
                          />
                        )}
                        <span style={{ fontSize: 12, color: 'var(--gold)', fontWeight: 700 }}>
                          {FIGHTERS[team[0]].name} &amp; {FIGHTERS[team[1]].name}
                        </span>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
                        {FIGHTER_LIST.map((f) => {
                          const pickedHere = team.includes(f.id);
                          const pickedOther = (isP1 ? p2Team : p1Team).includes(f.id);
                          return (
                            <button
                              key={f.id}
                              type="button"
                              className="btn btn-sm"
                              disabled={pickedOther}
                              onClick={() => toggleLocalTeamPick(side as 0 | 1, f.id)}
                              title={f.specialSummary}
                              style={{
                                flexDirection: 'column',
                                padding: '6px 4px',
                                background: pickedHere ? `${f.color}30` : 'rgba(8,15,24,0.65)',
                                border: `1.5px solid ${pickedHere ? f.color : 'rgba(148,179,209,0.16)'}`,
                                opacity: pickedOther ? 0.3 : 1,
                              }}
                            >
                              <img
                                src={f.portraitUrl}
                                alt={f.name}
                                title={`Click portrait to inspect ${f.name}’s board`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setZoomTarget({ kind: 'fighter', fighter: f });
                                }}
                                style={{
                                  width: 28,
                                  height: 28,
                                  borderRadius: '50%',
                                  objectFit: 'cover',
                                  cursor: 'zoom-in',
                                }}
                              />
                              <span style={{ fontWeight: 700, fontSize: 10.5, color: pickedHere ? '#fff' : f.color, textAlign: 'center' }}>
                                {f.name}
                              </span>
                              <span style={{ fontSize: 9, color: 'var(--text-muted)' }}>
                                {f.id === 'the-fey-folk' ? '3/4/5' : `${f.maxHp}HP`} • {f.startingPower}P
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="dash-card-panel" style={{ maxWidth: 460, margin: '0 auto 14px', padding: '10px 16px' }}>
                <SeedInputRow value={seedInput} onChange={setSeedInput} style={{ marginTop: 0 }} />
              </div>

              <div style={{ textAlign: 'center' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ padding: '12px 34px', fontSize: 15 }}
                  onClick={startLocalOrAiMatch}
                >
                  <Swords size={16} /> Start Tag Team Match!
                </button>
              </div>
            </div>
          )}
        </div>
        {renderZoomModal()}
      </div>
    );
  }

  // === VIEW 3: LIVE TAG TEAM ARENA ===
  const needsSeatClaim = Boolean(
    lanRoomId && lanPhase === 'playing' && controlledPlayerIndex === null
  );

  let activeBuildPlayerIndex: 0 | 1 | null = null;
  if (state.phase === 'build') {
    if (lanRoomId) {
      if (
        controlledPlayerIndex !== null &&
        !state.players[controlledPlayerIndex].buildLocked
      ) {
        activeBuildPlayerIndex = controlledPlayerIndex;
      }
    } else {
      if (!state.players[0].isAi && !state.players[0].buildLocked) {
        activeBuildPlayerIndex = 0;
      } else if (!state.players[1].isAi && !state.players[1].buildLocked) {
        activeBuildPlayerIndex = 1;
      }
    }
  }

  const isLocalHotSeat = !lanRoomId && !state.players[0].isAi && !state.players[1].isAi;
  const needsPrivacyCover =
    isLocalHotSeat &&
    activeBuildPlayerIndex !== null &&
    hotSeatRevealedIndex !== activeBuildPlayerIndex;

  const myViewerIndex: 0 | 1 | null = lanRoomId
    ? controlledPlayerIndex
    : state.players[1].isAi
    ? 0
    : state.phase === 'build'
    ? hotSeatRevealedIndex
    : null;

  const currentAnimStep = clashPlayer.isPlaying ? clashPlayer.activeStep : null;
  const currentAnimKey = currentAnimStep
    ? `${clashSequenceKey}_${clashPlayer.activeIndex}_${currentAnimStep.id}`
    : 'idle';

  const getCardAnimation = (
    side: 0 | 1
  ): {
    animState: CardAnimState;
    accentColor: string;
    glowColor: string;
    activeBadge: string | null;
    dimmed: boolean;
  } => {
    if (!currentAnimStep) {
      return {
        animState: 'idle',
        accentColor: '#facc15',
        glowColor: 'rgba(250,204,21,0.55)',
        activeBadge: null,
        dimmed: false,
      };
    }
    const theme = BATTLE_ACTION_THEME[currentAnimStep.kind];
    const lungeDir: CardAnimState = side === 0 ? 'lunge-right' : 'lunge-left';

    if (currentAnimStep.kind === 'reveal') {
      return {
        animState: 'reveal',
        accentColor: theme.accent,
        glowColor: theme.glow,
        activeBadge: null,
        dimmed: false,
      };
    }

    if (currentAnimStep.kind === 'block') {
      const isCardBlock = currentAnimStep.actorSide === currentAnimStep.targetSide;
      if (isCardBlock) {
        if (currentAnimStep.actorSide === side) {
          return {
            animState: 'blocking',
            accentColor: '#38bdf8',
            glowColor: 'rgba(56,189,248,0.75)',
            activeBadge: currentAnimStep.badge || '🛡️ BLOCK!',
            dimmed: false,
          };
        }
        return {
          animState: lungeDir,
          accentColor: '#fb7185',
          glowColor: 'rgba(244,63,94,0.65)',
          activeBadge: '⚔️ ATTACK',
          dimmed: false,
        };
      }
      // Golem Shield token
      if (currentAnimStep.actorSide === side) {
        return {
          animState: lungeDir,
          accentColor: '#fb7185',
          glowColor: 'rgba(244,63,94,0.65)',
          activeBadge: '⚔️ ATTACK',
          dimmed: false,
        };
      }
      return {
        animState: 'blocking',
        accentColor: '#fbbf24',
        glowColor: 'rgba(251,191,36,0.7)',
        activeBadge: currentAnimStep.badge || '🛡️ SHIELDED!',
        dimmed: false,
      };
    }

    if (currentAnimStep.kind === 'attack') {
      if (currentAnimStep.actorSide === side) {
        return {
          animState: lungeDir,
          accentColor: theme.accent,
          glowColor: theme.glow,
          activeBadge: currentAnimStep.badge || '⚔️ ATTACK!',
          dimmed: false,
        };
      }
      return {
        animState: 'idle',
        accentColor: theme.accent,
        glowColor: theme.glow,
        activeBadge: null,
        dimmed: true,
      };
    }

    if (currentAnimStep.kind === 'cancel') {
      if (currentAnimStep.actorSide === side) {
        return {
          animState: 'acting',
          accentColor: '#f43f5e',
          glowColor: 'rgba(244,63,94,0.75)',
          activeBadge: '🚫 CANCEL!',
          dimmed: false,
        };
      }
      if (
        currentAnimStep.targetSide === side ||
        currentAnimStep.targetSide === 'both'
      ) {
        return {
          animState: 'cancelled',
          accentColor: '#f43f5e',
          glowColor: 'rgba(244,63,94,0.65)',
          activeBadge: currentAnimStep.badge || '✕ CANCELLED',
          dimmed: false,
        };
      }
    }

    const isActor =
      currentAnimStep.actorSide === side || currentAnimStep.actorSide === 'both';
    if (isActor) {
      const stateKind: CardAnimState =
        currentAnimStep.kind === 'heal' || currentAnimStep.kind === 'power'
          ? 'buff'
          : 'acting';
      return {
        animState: stateKind,
        accentColor: theme.accent,
        glowColor: theme.glow,
        activeBadge: currentAnimStep.badge || theme.label,
        dimmed: false,
      };
    }

    return {
      animState: 'idle',
      accentColor: theme.accent,
      glowColor: theme.glow,
      activeBadge: null,
      dimmed: true,
    };
  };

  const getFighterVfx = (
    side: 0 | 1,
    fighter: FighterRuntimeState,
    isActive: boolean
  ): { effect: TargetVfxState; floatingText: string | null } => {
    if (!currentAnimStep || currentAnimStep.kind === 'reveal') {
      return { effect: 'idle', floatingText: null };
    }
    const st = currentAnimStep;
    const matchesSide =
      st.targetSide === side || (st.targetSide === 'both' && Boolean(st.hitsAll));
    if (!matchesSide) return { effect: 'idle', floatingText: null };

    const matchesFighter =
      Boolean(st.hitsAll) ||
      st.targetFighterId === fighter.fighterId ||
      (!st.targetFighterId &&
        (st.kind === 'ko'
          ? fighter.hp <= 0 || fighter.aflameTokens >= 5 || isActive
          : isActive));

    if (!matchesFighter) return { effect: 'idle', floatingText: null };

    const mapKind: Record<string, TargetVfxState> = {
      attack: 'hit',
      block: 'blocked',
      direct: 'direct',
      heal: 'heal',
      power: 'power',
      special: 'special',
      ko: 'ko',
    };
    const effect = mapKind[st.kind] ?? 'idle';
    if (effect === 'idle') return { effect: 'idle', floatingText: null };
    return {
      effect,
      floatingText: st.badge ?? null,
    };
  };

  const renderFighterPanel = (
    fighter: FighterRuntimeState,
    isActive: boolean,
    sideIdx: 0 | 1,
    fighterIdx: 0 | 1
  ) => {
    const def = FIGHTERS[fighter.fighterId];
    const isFey = fighter.fighterId === 'the-fey-folk' && fighter.feySprites;
    const shownHp = visualStats ? visualStats.hp[sideIdx][fighterIdx] : fighter.hp;
    const shownPower = visualStats
      ? visualStats.power[sideIdx][fighterIdx]
      : fighter.power;
    const isKo = !isFey && shownHp <= 0;
    const hpPct = Math.max(0, Math.min(100, (shownHp / fighter.maxHp) * 100));
    const vfx = getFighterVfx(sideIdx, fighter, isActive);

    return (
      <AnimatedBattleTarget
        key={fighter.fighterId}
        effect={vfx.effect}
        effectKey={currentAnimKey}
        floatingText={vfx.floatingText}
        title={def.specialSummary}
        style={{
          flex: 1,
          padding: '8px 10px',
          borderRadius: 10,
          background: isActive
            ? `linear-gradient(135deg, ${def.color}28 0%, rgba(16,28,42,0.95) 100%)`
            : 'rgba(13, 23, 36, 0.85)',
          border: `1.5px solid ${
            vfx.effect === 'hit' || vfx.effect === 'ko'
              ? '#fb7185'
              : vfx.effect === 'blocked'
              ? '#38bdf8'
              : vfx.effect === 'heal'
              ? '#4ade80'
              : vfx.effect === 'power'
              ? '#c084fc'
              : isKo
              ? '#f43f5e'
              : isActive
              ? def.color
              : 'var(--border-subtle)'
          }`,
          boxShadow:
            vfx.effect === 'hit' || vfx.effect === 'ko'
              ? '0 0 22px rgba(244,63,94,0.65)'
              : vfx.effect === 'blocked'
              ? '0 0 22px rgba(56,189,248,0.65)'
              : vfx.effect === 'heal'
              ? '0 0 20px rgba(74,222,128,0.55)'
              : vfx.effect === 'power'
              ? '0 0 20px rgba(192,132,252,0.6)'
              : isActive
              ? `0 0 14px ${def.color}33`
              : undefined,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginBottom: 5 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
            <button
              type="button"
              title={`Click to enlarge ${def.name}’s Fighter Board`}
              onClick={() =>
                setZoomTarget({
                  kind: 'fighter',
                  fighter: def,
                  showBearBack: Boolean(fighter.isBear),
                })
              }
              style={{
                padding: 0,
                borderRadius: '50%',
                display: 'inline-flex',
                cursor: 'zoom-in',
                flexShrink: 0,
              }}
            >
              <img
                src={def.portraitUrl}
                alt={def.name}
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: '50%',
                  objectFit: 'cover',
                  border: `2px solid ${def.color}`,
                }}
              />
            </button>
            <button
              type="button"
              className="font-display"
              title={`Click to view ${def.name}’s Fighter Board`}
              onClick={() =>
                setZoomTarget({
                  kind: 'fighter',
                  fighter: def,
                  showBearBack: Boolean(fighter.isBear),
                })
              }
              style={{
                fontWeight: 700,
                fontSize: 13,
                color: def.color,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                cursor: 'zoom-in',
                padding: 0,
              }}
            >
              {fighter.isBear ? '🐻 Bear' : def.name}
            </button>
          </div>
          <span
            style={{
              fontSize: 9,
              fontWeight: 800,
              padding: '1px 5px',
              borderRadius: 99,
              background: isKo ? '#dc2626' : isActive ? def.color : 'rgba(148,179,209,0.16)',
              color: isKo || isActive ? '#09111a' : 'var(--text-muted)',
              flexShrink: 0,
            }}
          >
            {isKo ? 'KO!' : isActive ? 'ACTIVE' : 'PARTNER'}
          </span>
        </div>

        {/* HP Bar (or Fey Folk 3-Sprite Bars!) */}
        {isFey && fighter.feySprites ? (
          <div style={{ display: 'flex', gap: 4, marginBottom: 5, fontSize: 10.5 }}>
            {([3, 4, 5] as const).map((maxS, si) => {
              const cur = fighter.feySprites![si];
              return (
                <div
                  key={si}
                  style={{
                    flex: 1,
                    padding: '2px 5px',
                    borderRadius: 5,
                    textAlign: 'center',
                    background: cur > 0 ? 'rgba(34,197,94,0.2)' : 'rgba(148,163,184,0.15)',
                    border: `1px solid ${cur > 0 ? '#4ade80' : '#64748b'}`,
                    color: cur > 0 ? '#bbf7d0' : '#94a3b8',
                    fontWeight: 700,
                  }}
                >
                  {cur > 0 ? `${cur}/${maxS}` : '👻'}
                </div>
              );
            })}
          </div>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 5 }}>
            <div style={{ flex: 1, height: 9, borderRadius: 99, background: 'rgba(0,0,0,0.45)', overflow: 'hidden', border: '1px solid rgba(255,255,255,0.12)' }}>
              <div
                style={{
                  width: `${hpPct}%`,
                  height: '100%',
                  background:
                    hpPct > 50
                      ? 'linear-gradient(90deg, #16a34a, #4ade80)'
                      : hpPct > 25
                      ? 'linear-gradient(90deg, #d97706, #facc15)'
                      : 'linear-gradient(90deg, #b91c1c, #f43f5e)',
                  transition: 'width 0.35s ease',
                }}
              />
            </div>
            <span style={{ fontSize: 11.5, fontWeight: 800, minWidth: 42, textAlign: 'right' }}>
              {shownHp}/{fighter.maxHp}
            </span>
          </div>
        )}

        {/* Power Cubes (supports 0..unlimited!) */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 10.5, marginBottom: 4 }}>
          <span style={{ color: 'var(--text-muted)' }}>Power</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
            {Array.from({ length: Math.min(8, Math.max(3, shownPower)) }).map((_, ci) => (
              <span
                key={ci}
                style={{
                  width: 9,
                  height: 9,
                  borderRadius: 2,
                  background:
                    ci < shownPower
                      ? 'linear-gradient(135deg, #d8b4fe, #9333ea)'
                      : 'rgba(255,255,255,0.08)',
                  border:
                    ci < shownPower
                      ? '1px solid #f3e8ff'
                      : '1px solid rgba(255,255,255,0.12)',
                }}
              />
            ))}
            <strong style={{ color: '#d8b4fe', marginLeft: 3 }}>{shownPower}</strong>
          </div>
        </div>

        {/* Live Special Track & Token Badges */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, fontSize: 10 }}>
          {fighter.fighterId === 'bodvar' && !fighter.isBear && (
            <span style={{ padding: '1px 5px', borderRadius: 4, background: 'rgba(239,68,68,0.22)', color: '#fca5a5', fontWeight: 700 }}>
              🐾 Rage {fighter.rage ?? 0}/8
            </span>
          )}
          {fighter.fighterId === 'ching-shih' && (
            <span style={{ padding: '1px 5px', borderRadius: 4, background: 'rgba(16,185,129,0.22)', color: '#6ee7b7', fontWeight: 700 }}>
              ⛵ Ships {fighter.ships ?? 0}/20
            </span>
          )}
          {fighter.fighterId === 'joan' && (
            <span style={{ padding: '1px 5px', borderRadius: 4, background: 'rgba(250,204,21,0.2)', color: '#fde047', fontWeight: 700 }}>
              ✨ Voice {(fighter.divineVoice ?? 0)}/4
            </span>
          )}
          {fighter.fighterId === 'mephisto' && (
            <span style={{ padding: '1px 5px', borderRadius: 4, background: 'rgba(124,58,237,0.25)', color: '#ddd6fe', fontWeight: 700 }}>
              {fighter.serpentSide === 'black' ? '⚫ Black Serpent' : '⚪ White Serpent'}
            </span>
          )}
          {fighter.fighterId === 'milady' && (
            <span style={{ padding: '1px 5px', borderRadius: 4, background: 'rgba(225,29,72,0.25)', color: '#fda4af', fontWeight: 700 }}>
              🗡️ Schemes: {fighter.plantedSchemes?.length ?? 0} planted
            </span>
          )}
          {fighter.fighterId === 'the-fey-folk' && (
            <span style={{ padding: '1px 5px', borderRadius: 4, background: 'rgba(34,197,94,0.2)', color: '#86efac', fontWeight: 700 }}>
              👻 Spirits {fighter.feySpirits ?? 1}/4
            </span>
          )}
          {fighter.fighterId === 'the-wild-bunch' && (
            <span style={{ padding: '1px 5px', borderRadius: 4, background: 'rgba(234,179,8,0.2)', color: '#fde047', fontWeight: 700 }}>
              ✋ STOP Track
            </span>
          )}
          {fighter.hasGolemToken && (
            <span style={{ padding: '1px 5px', borderRadius: 4, background: 'rgba(217,119,6,0.28)', color: '#fed7aa', fontWeight: 700 }}>
              🛡️ Golem Token
            </span>
          )}
          {fighter.hasSheriffToken && (
            <span style={{ padding: '1px 5px', borderRadius: 4, background: 'rgba(250,204,21,0.28)', color: '#fef08a', fontWeight: 700 }}>
              ⭐ Sheriff
            </span>
          )}
          {fighter.aflameTokens > 0 && (
            <span style={{ padding: '1px 5px', borderRadius: 4, background: 'rgba(249,115,22,0.32)', color: '#fdba74', fontWeight: 800 }}>
              🔥 Aflame {fighter.aflameTokens}/5
            </span>
          )}
          {fighter.concentrationTokens > 0 && (
            <span style={{ padding: '1px 5px', borderRadius: 4, background: 'rgba(14,165,233,0.3)', color: '#7dd3fc', fontWeight: 800 }}>
              🌀 Conc. ×{fighter.concentrationTokens}
            </span>
          )}
        </div>
      </AnimatedBattleTarget>
    );
  };

  const renderDeckStrip = (player: TagTeamPlayerState, sideIdx: 0 | 1) => {
    const canSeeHidden = myViewerIndex === sideIdx;
    const canSwapStart =
      state.round === 1 &&
      state.phase === 'fight' &&
      state.fightTurnIndex === 0 &&
      !player.isAi &&
      (lanRoomId === null || controlledPlayerIndex === sideIdx);

    return (
      <div className="dash-card-panel" style={{ padding: '8px 10px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, fontWeight: 700, color: 'var(--gold)', marginBottom: 6, gap: 6 }}>
          <span>
            {player.name}’s Fight Deck ({player.fightDeck.length})
            {canSeeHidden && ' • YOURS'}
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {canSwapStart && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ padding: '1px 6px', fontSize: 10 }}
                onClick={() => mutateShared((s) => swapStartingOrder(s, sideIdx))}
                title="Swap the order of your 2 Starting Cards before Round 1 begins"
              >
                <ArrowLeftRight size={10} /> Swap Start Order
              </button>
            )}
            <span style={{ color: 'var(--text-muted)' }}>Build: {player.buildDeck.length}</span>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 3 }}>
          {player.fightDeck.map((slot, i) => {
            // Only the deck owner can see their full deck; opponents ONLY see cards already revealed in the CURRENT Fight! round (never during Build! or before they flip!)
            const visible =
              canSeeHidden ||
              (state.phase === 'fight' && i < state.fightTurnIndex);
            const isCurrent = state.phase === 'fight' && state.fightTurnIndex - 1 === i;
            const isNext = state.phase === 'fight' && state.fightTurnIndex === i;
            if (!visible) {
              return (
                <div
                  key={canSeeHidden ? slot.uid : `hidden_${sideIdx}_${i}`}
                  style={{
                    minWidth: 105,
                    height: 165,
                    padding: '8px',
                    borderRadius: 9,
                    background: 'rgba(9, 15, 24, 0.85)',
                    border: `1.5px dashed ${isNext ? '#facc15' : 'rgba(148,179,209,0.28)'}`,
                    textAlign: 'center',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'center',
                    alignItems: 'center',
                    gap: 4,
                  }}
                >
                  <span style={{ fontSize: 10, fontWeight: 800, color: 'var(--text-muted)' }}>
                    TURN #{i + 1}
                  </span>
                  <Lock size={14} color="#64748b" />
                  <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>Face Down</span>
                </div>
              );
            }
            const card = ALL_FIGHT_CARDS[slot.cardId];
            return (
              <div
                key={slot.uid}
                style={{
                  outline: isCurrent
                    ? '2px solid #facc15'
                    : isNext
                    ? '2px solid #38bdf8'
                    : 'none',
                  borderRadius: 11,
                }}
              >
                <FightCardView
                  card={card}
                  compact
                  flipped={slot.flipped}
                  badgeText={`#${i + 1}${canSeeHidden && !slot.revealedEver ? ' NEW' : ''}`}
                  onZoom={() =>
                    setZoomTarget({ kind: 'card', card, flipped: slot.flipped })
                  }
                />
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const fightFinished = isFightRoundFinished(state);

  return (
    <div className="app-shell tt-arena-shell">
      <header className="top-bar">
        <div className="top-bar-brand">
          <h1 className="top-bar-title" style={{ color: '#fb923c' }}>
            TAG TEAM
          </h1>
          <span className="turn-badge">Round {state.round}</span>
        </div>

        <div className="phase-stepper">
          <span className={`phase-pill phase-invader ${state.phase === 'fight' ? 'active' : ''}`}>
            1. FIGHT! Step
          </span>
          <span className={`phase-pill phase-fast ${state.phase === 'build' ? 'active' : ''}`}>
            2. BUILD! Step
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <SeedBadge seed={state.seed} />
          <GameMenu
          theme="arena"
          lan={
            lanRoomId
              ? {
                  roomId: lanRoomId,
                  connected: lanConnected,
                  clientsCount: lanClientsCount,
                }
              : null
          }
          actions={[
            {
              id: 'rules',
              label: 'Rules & Fighter Guide',
              icon: <HelpCircle size={15} />,
              onClick: () => setShowHelp(true),
            },
          ]}
          onNewGame={handleLeaveOrReset}
          newGameLabel={lanRoomId ? 'Leave room' : 'New match'}
          onBackHome={onBackHome}
        />
        </div>
      </header>
      {lanRoomId && errorMsg && <p role="alert" className="room-action-error">{errorMsg}</p>}

      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '10px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {/* Fighter Teams Row */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          {([0, 1] as const).map((idx) => {
            const p = state.players[idx];
            const isMine = controlledPlayerIndex === idx;
            return (
              <div
                key={p.id}
                className="dash-card-panel"
                style={{ padding: '8px 10px', borderColor: isMine ? 'var(--gold)' : 'var(--border-subtle)' }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                    <strong style={{ fontSize: 13.5 }}>{p.name}</strong>
                    {isMine && (
                      <span style={{ fontSize: 9.5, padding: '1px 6px', borderRadius: 4, background: 'rgba(232,193,112,0.25)', color: '#fde68a', fontWeight: 800 }}>
                        YOU
                      </span>
                    )}
                    {p.doubleNextTurn && (
                      <span style={{ fontSize: 9.5, padding: '1px 6px', borderRadius: 4, background: 'rgba(217,119,6,0.3)', color: '#fed7aa', fontWeight: 800 }}>
                        ×2 REANIMATION NEXT!
                      </span>
                    )}
                  </div>
                  {state.phase === 'build' && (
                    <span style={{ fontSize: 11, fontWeight: 700, color: p.buildLocked ? '#6ee7b7' : '#fdba74' }}>
                      {p.buildLocked ? 'Build Locked ✓' : 'Drafting Card...'}
                    </span>
                  )}
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  {renderFighterPanel(p.fighters[0], p.activeFighterIndex === 0, idx, 0)}
                  {renderFighterPanel(p.fighters[1], p.activeFighterIndex === 1, idx, 1)}
                </div>
              </div>
            );
          })}
        </div>

        {/* Center Stage: FIGHT! (also stays visible while final KO clash finishes animating!) */}
        {(state.phase === 'fight' || (state.phase === 'game_over' && clashPlayer.isPlaying)) && (
          <div
            className="dash-card-panel"
            style={{
              padding: '14px 18px',
              background: 'radial-gradient(circle at 50% 0%, rgba(185, 28, 28, 0.2) 0%, rgba(14, 24, 38, 0.94) 70%)',
              borderColor: 'rgba(251, 146, 60, 0.45)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, flexWrap: 'wrap', gap: 10 }}>
              <div>
                <div className="font-display" style={{ fontSize: 17, fontWeight: 700, color: '#fdba74' }}>
                  ROUND {state.round} — FIGHT! STEP (Turn {Math.min(state.fightTurnIndex, state.players[0].fightDeck.length)} / {Math.min(state.players[0].fightDeck.length, state.players[1].fightDeck.length)})
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  Both players flip simultaneously. Watch each card shake &amp; trigger its effects step-by-step!
                </div>
              </div>

              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                {state.phase === 'fight' && !fightFinished ? (
                  <>
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={needsSeatClaim}
                      onClick={() => {
                        if (clashPlayer.isPlaying) clashPlayer.skipToEnd();
                        mutateShared((s) => resolveNextClash(s));
                      }}
                    >
                      <Swords size={15} /> Reveal Turn #{state.fightTurnIndex + 1}
                    </button>
                    <button
                      type="button"
                      className={`btn ${autoFighting ? 'btn-danger' : 'btn-accent'}`}
                      disabled={needsSeatClaim}
                      onClick={() => setAutoFighting((v) => !v)}
                    >
                      <FastForward size={14} /> {autoFighting ? 'Stop Auto-Fight' : 'Auto-Fight'}
                    </button>
                  </>
                ) : state.phase === 'fight' && fightFinished ? (
                  <button
                    type="button"
                    className="btn btn-success"
                    style={{ padding: '9px 22px', fontSize: 14 }}
                    disabled={needsSeatClaim || clashPlayer.isPlaying}
                    onClick={() => mutateShared((s) => enterBuildPhase(s))}
                  >
                    <Sparkles size={15} />{' '}
                    {clashPlayer.isPlaying
                      ? 'Resolving Final Clash...'
                      : 'Round Complete — Start BUILD! Step'}
                  </button>
                ) : null}
              </div>
            </div>

            {activeClash ? (
              (() => {
                const p1Anim = getCardAnimation(0);
                const p2Anim = getCardAnimation(1);
                return (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 22, flexWrap: 'wrap', paddingTop: 10 }}>
                    <div style={{ textAlign: 'center' }}>
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 8 }}>
                        {state.players[0].name} •{' '}
                        <strong style={{ color: FIGHTERS[activeClash.p1FighterId].color }}>
                          {FIGHTERS[activeClash.p1FighterId].name}
                        </strong>
                      </div>
                      <AnimatedActionCard
                        animState={p1Anim.animState}
                        animKey={currentAnimKey}
                        accentColor={p1Anim.accentColor}
                        glowColor={p1Anim.glowColor}
                        activeBadge={p1Anim.activeBadge}
                        dimmed={p1Anim.dimmed}
                      >
                        <FightCardView
                          card={ALL_FIGHT_CARDS[activeClash.p1CardId]}
                          flipped={activeClash.p1CardFlipped}
                          badgeText={`Turn #${activeClash.turnNumber}`}
                          onZoom={() =>
                            setZoomTarget({
                              kind: 'card',
                              card: ALL_FIGHT_CARDS[activeClash.p1CardId],
                              flipped: activeClash.p1CardFlipped,
                            })
                          }
                        />
                      </AnimatedActionCard>
                    </div>

                    <div
                      style={{
                        maxWidth: 390,
                        minWidth: 270,
                        flex: '1 1 300px',
                        textAlign: 'center',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                      }}
                    >
                      {/* Flying Attack / Block Clang / Cancel Center Arena Lane */}
                      <BattleProjectileLane
                        activeStep={currentAnimStep}
                        stepKey={currentAnimKey}
                      />

                      {/* Interactive Step-by-Step Banner + Play/Pause/Step/Replay/Speed */}
                      <BattleStepBanner player={clashPlayer} />

                      {/* Chronological Step Checklist (highlights active step & reveals progressively) */}
                      <div
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 4,
                          textAlign: 'left',
                          background: 'rgba(8, 15, 24, 0.72)',
                          padding: '8px 10px',
                          borderRadius: 9,
                          border: '1px solid var(--border-subtle)',
                          fontSize: 11.5,
                          maxHeight: 155,
                          overflowY: 'auto',
                        }}
                      >
                        {clashSteps.map((st, i) => {
                          const isCurrentStep =
                            clashPlayer.isPlaying && i === clashPlayer.activeIndex;
                          const isRevealed =
                            clashPlayer.isFinished || i <= clashPlayer.activeIndex;
                          const theme = BATTLE_ACTION_THEME[st.kind];
                          return (
                            <div
                              key={st.id}
                              style={{
                                display: 'flex',
                                alignItems: 'flex-start',
                                gap: 6,
                                padding: '3px 6px',
                                borderRadius: 6,
                                background: isCurrentStep
                                  ? `${theme.bg}`
                                  : 'transparent',
                                border: isCurrentStep
                                  ? `1px solid ${theme.border}`
                                  : '1px solid transparent',
                                color: isCurrentStep
                                  ? '#fff'
                                  : isRevealed
                                  ? 'var(--text-primary)'
                                  : 'var(--text-muted)',
                                opacity: isRevealed ? 1 : 0.34,
                                fontWeight: isCurrentStep ? 700 : 500,
                                transition: 'opacity 0.2s ease, background 0.2s ease',
                              }}
                            >
                              <span
                                style={{
                                  color: theme.accent,
                                  marginTop: 1,
                                  flexShrink: 0,
                                }}
                              >
                                {renderActionIcon(st.kind, 12)}
                              </span>
                              <span>{isRevealed ? st.label : 'Upcoming effect...'}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div style={{ textAlign: 'center' }}>
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 8 }}>
                        {state.players[1].name} •{' '}
                        <strong style={{ color: FIGHTERS[activeClash.p2FighterId].color }}>
                          {FIGHTERS[activeClash.p2FighterId].name}
                        </strong>
                      </div>
                      <AnimatedActionCard
                        animState={p2Anim.animState}
                        animKey={currentAnimKey}
                        accentColor={p2Anim.accentColor}
                        glowColor={p2Anim.glowColor}
                        activeBadge={p2Anim.activeBadge}
                        dimmed={p2Anim.dimmed}
                      >
                        <FightCardView
                          card={ALL_FIGHT_CARDS[activeClash.p2CardId]}
                          flipped={activeClash.p2CardFlipped}
                          badgeText={`Turn #${activeClash.turnNumber}`}
                          onZoom={() =>
                            setZoomTarget({
                              kind: 'card',
                              card: ALL_FIGHT_CARDS[activeClash.p2CardId],
                              flipped: activeClash.p2CardFlipped,
                            })
                          }
                        />
                      </AnimatedActionCard>
                    </div>
                  </div>
                );
              })()
            ) : (
              <div style={{ textAlign: 'center', padding: '20px 0', color: 'var(--text-muted)', fontSize: 13.5 }}>
                {state.round === 1 && state.fightTurnIndex === 0
                  ? 'Optional: Use "Swap Start Order" below on your deck, then click Reveal Turn #1!'
                  : `Click Reveal Turn #1 or Auto-Fight to start Round ${state.round}!`}
              </div>
            )}
          </div>
        )}

        {/* Center Stage: BUILD! */}
        {state.phase === 'build' && (
          <div
            className="dash-card-panel"
            style={{
              padding: '14px 18px',
              background: 'radial-gradient(circle at 50% 0%, rgba(14, 116, 144, 0.22) 0%, rgba(14, 24, 38, 0.95) 70%)',
              borderColor: 'rgba(56, 189, 248, 0.5)',
            }}
          >
            {activeBuildPlayerIndex === null ? (
              <div style={{ textAlign: 'center', padding: '20px 0' }}>
                <div className="font-display" style={{ fontSize: 20, color: '#6ee7b7', marginBottom: 6 }}>
                  YOUR FIGHT DECK IS LOCKED IN ✓
                </div>
                <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 13.5 }}>
                  Waiting for your opponent to secretly draft 1 of 3 cards and slide it into their Fight Deck...
                </p>
              </div>
            ) : needsPrivacyCover ? (
              <div style={{ textAlign: 'center', padding: '24px 0' }}>
                <EyeOff size={36} color="#38bdf8" style={{ marginBottom: 8 }} />
                <div className="font-display" style={{ fontSize: 22, color: 'var(--gold-bright)', marginBottom: 6 }}>
                  PASS SCREEN TO {state.players[activeBuildPlayerIndex].name.toUpperCase()}
                </div>
                <p style={{ margin: '0 0 14px', color: 'var(--text-secondary)', fontSize: 13 }}>
                  Keep your 3 drafted cards and placement slot secret!
                </p>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setHotSeatRevealedIndex(activeBuildPlayerIndex)}
                >
                  <Eye size={15} /> Reveal {state.players[activeBuildPlayerIndex].name}’s 3 Build Cards
                </button>
              </div>
            ) : (
              (() => {
                const builder = state.players[activeBuildPlayerIndex];
                const chosenCardId =
                  selectedBuildOptIdx !== null
                    ? builder.buildOptions[selectedBuildOptIdx] ?? null
                    : null;

                return (
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
                      <div>
                        <div className="font-display" style={{ fontSize: 18, fontWeight: 700, color: '#7dd3fc' }}>
                          BUILD! STEP — {builder.name}: Draft 1 of 3 Cards
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                          1) Pick 1 card below. 2) Click a slot to slide it into your Fight Deck without changing existing card order!
                        </div>
                      </div>

                      <button
                        type="button"
                        className="btn btn-success"
                        disabled={chosenCardId === null || selectedInsertIndex === null}
                        onClick={() => {
                          if (chosenCardId !== null && selectedInsertIndex !== null) {
                            const pidx = activeBuildPlayerIndex;
                            const cid = chosenCardId;
                            const ins = selectedInsertIndex;
                            setSelectedBuildOptIdx(null);
                            setSelectedInsertIndex(null);
                            setHotSeatRevealedIndex(null);
                            mutateShared(
                              (s) => commitBuildChoice(s, pidx, cid, ins),
                              (shown, current) => current.phase === 'build' && current.round === shown.round
                            );
                          }
                        }}
                      >
                        <CheckCircle2 size={15} /> Lock In Card at Slot #
                        {selectedInsertIndex !== null ? selectedInsertIndex + 1 : '?'}
                      </button>
                    </div>

                    <div style={{ display: 'flex', gap: 14, justifyContent: 'center', flexWrap: 'wrap', marginBottom: 14 }}>
                      {builder.buildOptions.map((cid, optIdx) => (
                        <FightCardView
                          key={`${cid}_${optIdx}`}
                          card={ALL_FIGHT_CARDS[cid]}
                          selected={selectedBuildOptIdx === optIdx}
                          onClick={() => setSelectedBuildOptIdx(optIdx)}
                          onZoom={() =>
                            setZoomTarget({
                              kind: 'card',
                              card: ALL_FIGHT_CARDS[cid],
                            })
                          }
                        />
                      ))}
                    </div>

                    <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--gold)', marginBottom: 6 }}>
                      CHOOSE INSERTION SLOT IN YOUR FIGHT DECK (Existing card order never changes):
                    </div>
                    <div style={{ display: 'flex', alignItems: 'stretch', gap: 6, overflowX: 'auto', paddingBottom: 6 }}>
                      {Array.from({ length: builder.fightDeck.length + 1 }).map((_, insertPos) => {
                        const isPickedPos = selectedInsertIndex === insertPos;
                        const existingSlot = builder.fightDeck[insertPos];

                        return (
                          <React.Fragment key={insertPos}>
                            <button
                              type="button"
                              onClick={() => setSelectedInsertIndex(insertPos)}
                              style={{
                                minWidth: 72,
                                padding: '8px 6px',
                                borderRadius: 9,
                                border: `2px dashed ${
                                  isPickedPos ? '#34d399' : 'rgba(56,189,248,0.55)'
                                }`,
                                background: isPickedPos
                                  ? 'rgba(16,185,129,0.25)'
                                  : 'rgba(14,116,144,0.14)',
                                color: isPickedPos ? '#a7f3d0' : '#7dd3fc',
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: 4,
                                fontSize: 10.5,
                                fontWeight: 700,
                              }}
                            >
                              <Plus size={15} />
                              <span>
                                {insertPos === 0
                                  ? 'Top (#1)'
                                  : insertPos === builder.fightDeck.length
                                  ? `End (#${insertPos + 1})`
                                  : `Slot #${insertPos + 1}`}
                              </span>
                              {isPickedPos && <span>✓ HERE</span>}
                            </button>

                            {existingSlot && (
                              <FightCardView
                                card={ALL_FIGHT_CARDS[existingSlot.cardId]}
                                compact
                                flipped={existingSlot.flipped}
                                badgeText={`Now #${insertPos + 1}`}
                                onZoom={() =>
                                  setZoomTarget({
                                    kind: 'card',
                                    card: ALL_FIGHT_CARDS[existingSlot.cardId],
                                    flipped: existingSlot.flipped,
                                  })
                                }
                              />
                            )}
                          </React.Fragment>
                        );
                      })}
                    </div>
                  </div>
                );
              })()
            )}
          </div>
        )}

        {/* Bottom Deck Strips & Combat Chronicle */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 290px', gap: 10 }}>
          {renderDeckStrip(state.players[0], 0)}
          {renderDeckStrip(state.players[1], 1)}

          <div className="dash-card-panel" style={{ padding: '8px 10px', maxHeight: 230, display: 'flex', flexDirection: 'column' }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--gold)', marginBottom: 5 }}>
              COMBAT LOG
            </div>
            <div className="log-list">
              {state.log.map((entry) => (
                <div
                  key={entry.id}
                  className={`log-item ${
                    entry.category === 'ko'
                      ? 'cat-blight'
                      : entry.category === 'bonus'
                      ? 'cat-fear'
                      : entry.category === 'system'
                      ? 'cat-system'
                      : 'cat-power'
                  }`}
                >
                  {entry.message}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Seat Claim Modal */}
      {needsSeatClaim && (
        <div className="modal-backdrop">
          <div className="modal-card" style={{ maxWidth: 460 }}>
            <h2 className="modal-title">Choose Your Seat</h2>
            <p className="modal-subtitle">
              Select which player you are controlling in Tag Team room <strong>{lanRoomId}</strong>.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {state.players.map((p) => {
                const taken = Boolean(seatOwners[p.id] && seatOwners[p.id] !== clientId);
                return (
                  <div
                    key={p.id}
                    className="dash-card-panel"
                    style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px' }}
                  >
                    <div>
                      <strong>{p.name}</strong>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                        {FIGHTERS[p.fighters[0].fighterId].name} &amp;{' '}
                        {FIGHTERS[p.fighters[1].fighterId].name}
                      </div>
                    </div>
                    <button
                      type="button"
                      className={`btn btn-sm ${taken ? 'btn-ghost' : 'btn-primary'}`}
                      onClick={async () => {
                        if (!lanRoomId) return;
                        const res = await claimSeatInGame<TagTeamState>(
                          lanRoomId,
                          clientId,
                          p.id,
                          taken
                        );
                        if (res.data) {
                          applyRoomSnapshot(res.data);
                        }
                      }}
                    >
                      {taken ? 'Reclaim Seat' : `Play as ${p.name}`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* KO / Match Over Modal (waits until final clash animation finishes playing!) */}
      {state.winnerIndex !== null && !clashPlayer.isPlaying && (
        <div className="modal-backdrop">
          <div className="modal-card" style={{ maxWidth: 480, textAlign: 'center', borderColor: '#facc15' }}>
            <div style={{ marginBottom: 10 }}>
              {state.winnerIndex === 'draw' ? (
                <Skull size={48} color="#facc15" />
              ) : (
                <Award size={48} color="#34d399" />
              )}
            </div>
            <h2 className="modal-title" style={{ fontSize: 28 }}>
              {state.winnerIndex === 'draw'
                ? 'DRAW!'
                : `${state.players[state.winnerIndex].name.toUpperCase()} WINS!`}
            </h2>
            <p className="modal-subtitle">{state.winReason}</p>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 10 }}>
              <button type="button" className="btn btn-primary" onClick={handleRematch}>
                <RotateCcw size={15} /> Rematch
              </button>
              <button type="button" className="btn btn-ghost" onClick={handleLeaveOrReset}>
                Change Fighters
              </button>
              <button type="button" className="btn btn-ghost" onClick={onBackHome}>
                Game Hub
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Official Rules Modal */}
      {showHelp && (
        <div className="modal-backdrop" onClick={() => setShowHelp(false)}>
          <div className="modal-card" style={{ maxWidth: 620 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 className="modal-title">Tag Team — Official Rules Summary</h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowHelp(false)}>
                <X size={15} />
              </button>
            </div>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.55, display: 'flex', flexDirection: 'column', gap: 9 }}>
              <div>
                <strong style={{ color: 'var(--gold-bright)' }}>Never Shuffle Your Fight Deck!</strong> Start with your 2 Starting Cards (you may swap their order before Round 1). Every Round plays through your entire Fight Deck top-to-bottom, then enters Build! where you draw 3 cards, secretly insert 1 anywhere into your Fight Deck (keeping existing card order!), and put the other 2 on the bottom of your Build Deck.
              </div>
              <div>
                <strong style={{ color: '#fdba74' }}>Simultaneous Timing:</strong> Both revealed cards happen at once. Attack damage ALWAYS uses your Fighter’s Power at the <strong>beginning</strong> of the turn (Power gained/lost this turn takes effect next turn). Blocks negate ALL opposing Attacks (but NOT Direct Damage!).
              </div>
              <div>
                <strong style={{ color: '#7dd3fc' }}>Health Tracks &amp; STOPs:</strong> Passing through or landing on a Health Track icon triggers it after HP movement (up OR down!). Landing on a <strong>STOP</strong> space (Wild Bunch 4/3/2/1, Milady 1) immediately halts further HP loss or Healing that turn.
              </div>
              <div>
                <strong style={{ color: '#6ee7b7' }}>Winning:</strong> Knock out an opposing Fighter (0 HP) or place 5 Aflame! tokens on an Opponent to win! (Watch out for Maman Brijit’s overkill Resurrection and Mephisto’s Drag You to Hell!)
              </div>
            </div>
          </div>
        </div>
      )}

      {renderZoomModal()}
    </div>
  );
};
