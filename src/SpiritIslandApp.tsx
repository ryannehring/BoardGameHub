import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MapActionBanner, PendingActionModal } from './components/ActionModal';
import { EndGameOverlay, RulesHelpModal } from './components/EndGameOverlay';
import { IslandMap } from './components/IslandMap';
import { LandInspector } from './components/LandInspector';
import { LobbyScreen } from './components/LobbyScreen';
import { SetupScreen } from './components/SetupScreen';
import { SpiritPanel } from './components/SpiritPanel';
import { TopBar } from './components/TopBar';
import {
  advanceFromPowersPhase,
  assignDamageToUnit,
  autoOptimizeRemainingDamage,
  beginReclaimOne,
  beginUsePower,
  cancelPendingTargeting,
  chooseBlightCascadeLand,
  chooseDestroyPresenceLand,
  chooseFearLand,
  chooseGrowthOption,
  choosePowerDeck,
  chooseRepeatPowerCard,
  confirmChooseElements,
  confirmPowerTarget,
  createGame,
  draftPowerCard,
  finishGatherTokens,
  finishPushTokens,
  forgetPowerCard,
  gatherOneToken,
  loadGameFromStorage,
  placePresenceOnLand,
  pushOneToken,
  saveGameToStorage,
  selectChooseOption,
  selectPresenceTrack,
  selectReclaimOneCard,
  setActivePlayerIndex,
  setSelectedLand,
  skipRepeatPower,
  stepInvaderPhase,
  toggleChooseElement,
  togglePlayCard,
  togglePlayerReady,
  toggleShadowsReach,
} from './engine/gameEngine';
import {
  claimSeatInGame,
  createLanLobby,
  fetchRoomState,
  getClientId,
  joinLanLobby,
  leaveLanLobby,
  LobbyState,
  pushRoomState,
  RoomSyncPayload,
  sanitizeRoomCode,
  setUrlParams,
  startLanLobbyGame,
  subscribeToRoom,
  updateLobbyMember,
  updateLobbySettings,
} from './engine/lanSync';
import { SPIRITS } from './engine/spirits';
import {
  BoardId,
  GameConfig,
  GameState,
  MovableTokenType,
  SpiritId,
} from './engine/types';

interface SpiritIslandAppProps {
  initialRoomCode: string | null;
  onBackHome: () => void;
}

export const SpiritIslandApp: React.FC<SpiritIslandAppProps> = ({
  initialRoomCode,
  onBackHome,
}) => {
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [hasSaved, setHasSaved] = useState<boolean>(() =>
    Boolean(loadGameFromStorage())
  );
  const [showHelp, setShowHelp] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [selectedPushType, setSelectedPushType] =
    useState<MovableTokenType>('explorer');

  const clientIdRef = useRef<string>(getClientId());
  const lastVersionRef = useRef<number>(0);
  const [lanRoomId, setLanRoomId] = useState<string | null>(null);
  const [lanPhase, setLanPhase] = useState<'lobby' | 'playing' | null>(null);
  const [lobbyState, setLobbyState] = useState<LobbyState | null>(null);
  const [seatOwners, setSeatOwners] = useState<Record<string, string>>({});
  const [lanConnected, setLanConnected] = useState<boolean>(false);
  const [lanClientsCount, setLanClientsCount] = useState<number>(1);
  const [lobbyError, setLobbyError] = useState<string | null>(null);

  const clientId = clientIdRef.current;

  const controlledPlayerId = useMemo<string | null>(() => {
    if (!lanRoomId) return null;
    for (const [pid, ownerCid] of Object.entries(seatOwners)) {
      if (ownerCid === clientId) return pid;
    }
    return null;
  }, [lanRoomId, seatOwners, clientId]);

  const applyRoomSnapshot = useCallback(
    (payload: RoomSyncPayload<GameState>, jumpToOwnSeat = false) => {
      setLanClientsCount(payload.connectedClients || 1);
      setLanPhase(payload.phase);
      setLobbyState(payload.lobby);
      setSeatOwners(payload.seatOwners || {});

      if (payload.phase === 'playing' && payload.state) {
        const myPid =
          Object.entries(payload.seatOwners || {}).find(
            ([, cid]) => cid === clientId
          )?.[0] ?? null;
        const myIdx = myPid
          ? payload.state.players.findIndex((p) => p.id === myPid)
          : -1;

        setGameState((prev) => {
          if (!prev || jumpToOwnSeat) {
            return {
              ...payload.state!,
              activePlayerIndex: myIdx >= 0 ? myIdx : 0,
              selectedLandId: prev?.selectedLandId ?? null,
            };
          }
          const clampedIdx = Math.min(
            prev.activePlayerIndex,
            Math.max(0, payload.state!.players.length - 1)
          );
          return {
            ...payload.state!,
            activePlayerIndex: clampedIdx,
            selectedLandId: prev.selectedLandId,
          };
        });
      } else if (payload.phase === 'lobby') {
        setGameState(null);
      }
    },
    [clientId]
  );

  // Auto-join if launched with an initial room code
  useEffect(() => {
    if (!initialRoomCode) return;
    let alive = true;
    fetchRoomState<GameState>(initialRoomCode).then(async (existing) => {
      if (!alive || !existing || existing.gameType !== 'spirit-island') return;
      if (existing.phase === 'lobby') {
        const res = await joinLanLobby<GameState>(initialRoomCode, clientId);
        if (!alive) return;
        if (res.data) {
          lastVersionRef.current = res.data.version;
          setLanRoomId(res.data.roomId);
          setUrlParams('spirit-island', res.data.roomId);
          applyRoomSnapshot(res.data, true);
        }
      } else if (existing.phase === 'playing' && existing.state) {
        lastVersionRef.current = existing.version;
        setLanRoomId(existing.roomId);
        setUrlParams('spirit-island', existing.roomId);
        applyRoomSnapshot(existing, true);
      }
    });
    return () => {
      alive = false;
    };
  }, [initialRoomCode, clientId, applyRoomSnapshot]);

  // Subscribe to SSE updates
  useEffect(() => {
    if (!lanRoomId) {
      setLanConnected(false);
      setLanClientsCount(1);
      return;
    }

    const unsubscribe = subscribeToRoom<GameState>(lanRoomId, {
      onSync: (payload) => {
        setLanClientsCount(payload.connectedClients || 1);
        if (
          payload.clientId === clientId &&
          payload.version <= lastVersionRef.current
        ) {
          return;
        }
        const transitioningIntoPlay =
          lanPhase === 'lobby' && payload.phase === 'playing';
        lastVersionRef.current = payload.version;
        applyRoomSnapshot(payload, transitioningIntoPlay);
      },
      onPresence: (count) => setLanClientsCount(count || 1),
      onStatusChange: (connected) => setLanConnected(connected),
    });

    return unsubscribe;
  }, [lanRoomId, clientId, lanPhase, applyRoomSnapshot]);

  useEffect(() => {
    if (gameState) {
      saveGameToStorage(gameState);
      setHasSaved(true);
    }
  }, [gameState]);

  useEffect(() => {
    if (gameState?.pending?.type === 'push_tokens') {
      const p = gameState.pending;
      const src = gameState.lands[p.sourceLandId];
      if (src) {
        const available = p.allowedTypes.filter((t) =>
          t === 'dahan'
            ? src.dahan > 0
            : src.invaders.some((u) => u.type === t)
        );
        if (available.length > 0 && !available.includes(selectedPushType)) {
          setSelectedPushType(available[0]);
        }
      }
    }
  }, [gameState?.pending, gameState?.lands, selectedPushType]);

  const canControlPlayer = useCallback(
    (playerId: string): boolean => {
      if (!lanRoomId) return true;
      return controlledPlayerId === playerId;
    },
    [lanRoomId, controlledPlayerId]
  );

  const mutateShared = useCallback(
    (updater: (prev: GameState) => GameState) => {
      setGameState((prev) => {
        if (!prev) return prev;
        const next = updater(prev);
        if (next !== prev && lanRoomId) {
          pushRoomState(lanRoomId, next, clientId).then((res) => {
            if (res) {
              lastVersionRef.current = Math.max(
                lastVersionRef.current,
                res.version
              );
              setLanClientsCount(res.connectedClients || 1);
            }
          });
        }
        return next;
      });
    },
    [lanRoomId, clientId]
  );

  const handleCreateLanLobby = async (
    roomId: string,
    hostName: string,
    useBlightedIslandCard: boolean
  ) => {
    setLobbyError(null);
    const code = sanitizeRoomCode(roomId);
    const res = await createLanLobby<GameState>(
      code,
      clientId,
      hostName,
      useBlightedIslandCard,
      'spirit-island'
    );
    if (res.error || !res.data) {
      setLobbyError(res.error || 'Failed to create lobby');
      return;
    }
    lastVersionRef.current = res.data.version;
    setLanRoomId(code);
    setUrlParams('spirit-island', code);
    applyRoomSnapshot(res.data, true);
  };

  const handleJoinLanRoom = async (roomId: string, playerName: string) => {
    setLobbyError(null);
    const code = sanitizeRoomCode(roomId);
    const existing = await fetchRoomState<GameState>(code);
    if (!existing) {
      setLobbyError('Room not found.');
      return;
    }
    if (existing.phase === 'lobby') {
      const res = await joinLanLobby<GameState>(code, clientId, playerName);
      if (res.error || !res.data) {
        setLobbyError(res.error || 'Could not join lobby');
        return;
      }
      lastVersionRef.current = res.data.version;
      setLanRoomId(code);
      setUrlParams('spirit-island', code);
      applyRoomSnapshot(res.data, true);
    } else {
      lastVersionRef.current = existing.version;
      setLanRoomId(code);
      setUrlParams('spirit-island', code);
      applyRoomSnapshot(existing, true);
    }
  };

  const handleUpdateLobbyMe = async (patch: {
    name?: string;
    spiritId?: SpiritId | null;
    boardId?: BoardId | null;
    ready?: boolean;
  }) => {
    if (!lanRoomId) return;
    setLobbyError(null);
    const res = await updateLobbyMember<GameState>(lanRoomId, clientId, patch);
    if (res.error) setLobbyError(res.error);
    else if (res.data) {
      lastVersionRef.current = res.data.version;
      applyRoomSnapshot(res.data);
    }
  };

  const handleToggleLobbyBlighted = async (enabled: boolean) => {
    if (!lanRoomId) return;
    const res = await updateLobbySettings<GameState>(lanRoomId, clientId, enabled);
    if (res.data) {
      lastVersionRef.current = res.data.version;
      applyRoomSnapshot(res.data);
    }
  };

  const handleStartLobbyGame = async () => {
    if (!lanRoomId || !lobbyState) return;
    const members = lobbyState.members;
    if (members.length === 0 || members.some((m) => !m.spiritId || !m.boardId)) {
      setLobbyError('Every player must choose a Spirit and Board first.');
      return;
    }

    const config: GameConfig = {
      players: members.map((m, idx) => ({
        name: m.name.trim() || `Player ${idx + 1}`,
        spiritId: m.spiritId!,
        boardId: m.boardId!,
      })),
      useBlightedIslandCard: lobbyState.useBlightedIslandCard,
    };

    const fresh = createGame(config);
    const owners: Record<string, string> = {};
    fresh.players.forEach((p, idx) => {
      owners[p.id] = members[idx].clientId;
    });

    const res = await startLanLobbyGame(lanRoomId, clientId, fresh, owners);
    if (res.error) setLobbyError(res.error);
    else if (res.data) {
      lastVersionRef.current = res.data.version;
      applyRoomSnapshot(res.data, true);
    }
  };

  const handleLeaveLobby = async () => {
    if (lanRoomId && lanPhase === 'lobby') {
      await leaveLanLobby(lanRoomId, clientId);
    }
    setLanRoomId(null);
    setLanPhase(null);
    setLobbyState(null);
    setSeatOwners({});
    setGameState(null);
    setUrlParams('spirit-island', null);
  };

  const handleClaimSeat = async (playerId: string, force = false) => {
    if (!lanRoomId) return;
    const res = await claimSeatInGame<GameState>(lanRoomId, clientId, playerId, force);
    if (res.data) {
      lastVersionRef.current = res.data.version;
      applyRoomSnapshot(res.data, true);
    }
  };

  const handleStartLocalGame = (config: GameConfig) => {
    setLanRoomId(null);
    setLanPhase(null);
    setLobbyState(null);
    setSeatOwners({});
    setUrlParams('spirit-island', null);
    setGameState(createGame(config));
  };

  const handleResumeGame = () => {
    const loaded = loadGameFromStorage();
    if (loaded) {
      setLanRoomId(null);
      setLanPhase(null);
      setLobbyState(null);
      setSeatOwners({});
      setUrlParams('spirit-island', null);
      setGameState(loaded);
    }
  };

  const handleManualSave = () => {
    if (!gameState) return;
    saveGameToStorage(gameState);
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 1600);
  };

  const handleAutoRunInvader = () => {
    mutateShared((prev) => {
      let curr = prev;
      let guard = 0;
      while (
        curr.phase === 'invader_phase' &&
        !curr.pending &&
        !curr.winner &&
        guard < 12
      ) {
        curr = stepInvaderPhase(curr);
        guard += 1;
      }
      return curr;
    });
  };

  const pendingOwnerId =
    gameState?.pending && 'playerId' in gameState.pending
      ? gameState.pending.playerId
      : null;

  const isWaitingForOtherLanPlayer = Boolean(
    lanRoomId && pendingOwnerId && pendingOwnerId !== controlledPlayerId
  );

  const pendingOwnerPlayer = pendingOwnerId
    ? gameState?.players.find((pl) => pl.id === pendingOwnerId) ?? null
    : null;

  const needsToClaimSeat = Boolean(
    lanRoomId && lanPhase === 'playing' && gameState && !controlledPlayerId
  );

  const handleLandClick = (landId: string) => {
    if (!gameState) return;
    const p = gameState.pending;

    if (p && !isWaitingForOtherLanPlayer && !needsToClaimSeat) {
      if (p.type === 'place_presence' && p.validLandIds.includes(landId)) {
        mutateShared((s) => placePresenceOnLand(s, landId));
        return;
      }
      if (
        p.type === 'target_power' &&
        p.targetDef.targetType === 'land' &&
        p.validLandIds.includes(landId)
      ) {
        mutateShared((s) => confirmPowerTarget(s, landId));
        return;
      }
      if (p.type === 'blight_cascade' && p.validLandIds.includes(landId)) {
        mutateShared((s) => chooseBlightCascadeLand(s, landId));
        return;
      }
      if (p.type === 'destroy_presence' && p.validLandIds.includes(landId)) {
        mutateShared((s) => chooseDestroyPresenceLand(s, landId));
        return;
      }
      if (p.type === 'choose_fear_land' && p.validLandIds.includes(landId)) {
        mutateShared((s) => chooseFearLand(s, landId));
        return;
      }
      if (p.type === 'push_tokens') {
        const src = gameState.lands[p.sourceLandId];
        if (src && src.adjacentLandIds.includes(landId)) {
          const avail = p.allowedTypes.filter((t) =>
            t === 'dahan'
              ? src.dahan > 0
              : src.invaders.some((u) => u.type === t)
          );
          const activeType = avail.includes(selectedPushType)
            ? selectedPushType
            : avail[0];
          if (activeType) {
            mutateShared((s) => pushOneToken(s, activeType, landId));
            return;
          }
        }
      }
      if (p.type === 'gather_tokens') {
        const tgt = gameState.lands[p.targetLandId];
        const src = gameState.lands[landId];
        if (tgt && src && tgt.adjacentLandIds.includes(landId)) {
          const eligible = p.allowedTypes.find((t) =>
            t === 'dahan'
              ? src.dahan > 0
              : src.invaders.some((u) => u.type === t)
          );
          if (eligible) {
            mutateShared((s) => gatherOneToken(s, landId, eligible));
            return;
          }
        }
      }
    }

    setGameState((prev) => (prev ? setSelectedLand(prev, landId) : prev));
  };

  if (lanRoomId && lanPhase === 'lobby' && lobbyState) {
    return (
      <LobbyScreen
        roomId={lanRoomId}
        lobby={lobbyState}
        clientId={clientId}
        connectedClients={lanClientsCount}
        errorMsg={lobbyError}
        onUpdateMe={handleUpdateLobbyMe}
        onToggleBlightedCard={handleToggleLobbyBlighted}
        onStartGame={handleStartLobbyGame}
        onLeaveLobby={handleLeaveLobby}
      />
    );
  }

  if (!gameState) {
    return (
      <SetupScreen
        hasSavedGame={hasSaved}
        initialRoomCode={initialRoomCode}
        onBackHome={onBackHome}
        onCreateLanLobby={handleCreateLanLobby}
        onJoinLanRoom={handleJoinLanRoom}
        onStartLocalGame={handleStartLocalGame}
        onResumeGame={handleResumeGame}
      />
    );
  }

  return (
    <div className="app-shell">
      <TopBar
        state={gameState}
        lanRoomId={lanRoomId}
        lanConnected={lanConnected}
        lanClientsCount={lanClientsCount}
        onBackHome={onBackHome}
        onNewGame={handleLeaveLobby}
        onSaveGame={handleManualSave}
        onShowHelp={() => setShowHelp(true)}
        savedToast={savedToast}
      />

      <div className="main-workspace">
        <div className="map-column">
          <div className="map-viewport">
            {isWaitingForOtherLanPlayer && pendingOwnerPlayer ? (
              <div
                className="map-action-banner"
                style={{ borderColor: pendingOwnerPlayer.color }}
              >
                <div>
                  <div className="map-action-banner-title">
                    Waiting for {pendingOwnerPlayer.name} ({SPIRITS[pendingOwnerPlayer.spiritId].name})...
                  </div>
                  <div className="map-action-banner-sub">
                    They are resolving an action for their Spirit on their screen.
                  </div>
                </div>
              </div>
            ) : (
              !needsToClaimSeat && (
                <MapActionBanner
                  state={gameState}
                  selectedPushType={selectedPushType}
                  onSelectPushType={setSelectedPushType}
                  onSelectPresenceTrack={(track) =>
                    mutateShared((s) => selectPresenceTrack(s, track))
                  }
                  onToggleShadowsReach={() =>
                    mutateShared((s) => toggleShadowsReach(s))
                  }
                  onCancelTarget={() =>
                    mutateShared((s) => cancelPendingTargeting(s))
                  }
                  onPushOne={(t, destId) =>
                    mutateShared((s) => pushOneToken(s, t, destId))
                  }
                  onFinishPush={() => mutateShared((s) => finishPushTokens(s))}
                  onGatherOne={(srcId, t) =>
                    mutateShared((s) => gatherOneToken(s, srcId, t))
                  }
                  onFinishGather={() =>
                    mutateShared((s) => finishGatherTokens(s))
                  }
                />
              )
            )}
            <IslandMap
              state={gameState}
              suppressTargetHighlight={
                isWaitingForOtherLanPlayer || needsToClaimSeat
              }
              onLandClick={handleLandClick}
            />
          </div>
        </div>

        <LandInspector
          state={gameState}
          onStepInvader={() => mutateShared((s) => stepInvaderPhase(s))}
          onAutoRunInvader={handleAutoRunInvader}
          onAdvancePowers={() =>
            mutateShared((s) => advanceFromPowersPhase(s))
          }
        />
      </div>

      <SpiritPanel
        state={gameState}
        controlledPlayerId={lanRoomId ? controlledPlayerId ?? '__none__' : null}
        onSelectPlayer={(idx) =>
          setGameState((s) => (s ? setActivePlayerIndex(s, idx) : s))
        }
        onChooseGrowth={(pid, gid) => {
          if (!canControlPlayer(pid)) return;
          mutateShared((s) => chooseGrowthOption(s, pid, gid));
        }}
        onSelectPresenceTrack={(track) => {
          if (pendingOwnerId && !canControlPlayer(pendingOwnerId)) return;
          mutateShared((s) => selectPresenceTrack(s, track));
        }}
        onReclaimOne={(pid) => {
          if (!canControlPlayer(pid)) return;
          mutateShared((s) => beginReclaimOne(s, pid));
        }}
        onTogglePlayCard={(pid, cid) => {
          if (!canControlPlayer(pid)) return;
          mutateShared((s) => togglePlayCard(s, pid, cid));
        }}
        onToggleReady={(pid) => {
          if (!canControlPlayer(pid)) return;
          mutateShared((s) => togglePlayerReady(s, pid));
        }}
        onBeginUsePower={(pid, kind, powerId) => {
          if (!canControlPlayer(pid)) return;
          mutateShared((s) => beginUsePower(s, pid, kind, powerId));
        }}
      />

      {needsToClaimSeat && (
        <div className="modal-backdrop">
          <div className="modal-card" style={{ maxWidth: 500 }}>
            <h2 className="modal-title">Choose Your Spirit Seat</h2>
            <p className="modal-subtitle">
              Select which Spirit you are controlling in room <strong>{lanRoomId}</strong>. You will only be able to control your own Spirit.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {gameState.players.map((p) => {
                const sp = SPIRITS[p.spiritId];
                const ownerCid = seatOwners[p.id];
                const takenByOther = Boolean(ownerCid && ownerCid !== clientId);
                return (
                  <div
                    key={p.id}
                    className="dash-card-panel"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '10px 14px',
                      borderColor: `${sp.color}55`,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span
                        className="spirit-dot"
                        style={{ background: p.color, color: p.color }}
                      />
                      <div>
                        <div style={{ fontWeight: 700, fontSize: 14 }}>{p.name}</div>
                        <div style={{ fontSize: 12, color: sp.color }}>
                          {sp.name} (Board {p.startingBoardId})
                        </div>
                      </div>
                    </div>
                    {takenByOther ? (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => handleClaimSeat(p.id, true)}
                      >
                        Reclaim Seat
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => handleClaimSeat(p.id, false)}
                      >
                        Play as {p.name}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {!isWaitingForOtherLanPlayer && !needsToClaimSeat && (
        <PendingActionModal
          state={gameState}
          onChoosePowerDeck={(deck) =>
            mutateShared((s) => choosePowerDeck(s, deck))
          }
          onDraftPowerCard={(cid) =>
            mutateShared((s) => draftPowerCard(s, cid))
          }
          onForgetPowerCard={(cid) =>
            mutateShared((s) => forgetPowerCard(s, cid))
          }
          onSelectReclaimOne={(cid) =>
            mutateShared((s) => selectReclaimOneCard(s, cid))
          }
          onConfirmSpiritTarget={(targetPid) =>
            mutateShared((s) => confirmPowerTarget(s, targetPid))
          }
          onCancelTarget={() =>
            mutateShared((s) => cancelPendingTargeting(s))
          }
          onChooseOption={(optId) =>
            mutateShared((s) => selectChooseOption(s, optId))
          }
          onToggleElement={(el) =>
            mutateShared((s) => toggleChooseElement(s, el))
          }
          onConfirmElements={() =>
            mutateShared((s) => confirmChooseElements(s))
          }
          onAssignDamage={(unitId, amt) =>
            mutateShared((s) => assignDamageToUnit(s, unitId, amt))
          }
          onAutoDamage={() =>
            mutateShared((s) => autoOptimizeRemainingDamage(s))
          }
          onChooseRepeatCard={(cid) =>
            mutateShared((s) => chooseRepeatPowerCard(s, cid))
          }
          onSkipRepeat={() => mutateShared((s) => skipRepeatPower(s))}
        />
      )}

      <EndGameOverlay state={gameState} onNewGame={handleLeaveLobby} />

      <RulesHelpModal open={showHelp} onClose={() => setShowHelp(false)} />
    </div>
  );
};
