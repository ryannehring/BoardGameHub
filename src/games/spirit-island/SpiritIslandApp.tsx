import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useKeptMatch } from '../../hub/keptMatch';
import { generateShortRoomCode, getViewModeFromUrl, setViewModeParam, type JackboxViewMode } from '../../hub/lanNetwork';
import { resolveGameSeed } from '../../hub/random';
import { atTheDoor, roomSeats } from '../../hub/tableRoom';
import { useLanRoom } from '../../hub/useLanRoom';
import { useSeedForOneGame } from '../../hub/useSeedForOneGame';
import { RulesHelpModal } from './components/EndGameOverlay';
import { readMatchOptions } from './components/MatchOptions';
import { choicesFrom, firstChoices, localPlayers, SetupScreen, type SetupChoices } from './components/SetupScreen';
import { BOARDS } from './components/SpiritPick';
import { inRoom, MAX_SPIRITS, SpiritRoom, SpiritTvRoom } from './components/SpiritRoom';
import { SpiritTable } from './components/SpiritTable';
import { createGame, restoreBoardMap, saveGameToStorage } from './engine/gameEngine';
import type { BoardId, GameConfig, GameState, SpiritId } from './engine/types';
import './spiritIsland.css';
import './tableLayout.css';
import './components/steamLayout.css';

interface SpiritIslandAppProps {
  initialRoomCode: string | null;
  onBackHome: () => void;
}

export const SpiritIslandApp: React.FC<SpiritIslandAppProps> = ({ initialRoomCode, onBackHome }) => {
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [choices, setChoices] = useState(firstChoices);
  const [watching, setWatching] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [view, setViewState] = useState<JackboxViewMode | null>(getViewModeFromUrl);
  // How this page was opened. Later changes of view must not join the room from the link again.
  const [openedAsScreen] = useState(view === 'screen');
  const setView = (next: JackboxViewMode | null) => {
    setViewState(next);
    setViewModeParam(next);
  };
  const choose = useCallback((patch: Partial<SetupChoices>) => setChoices(now => ({ ...now, ...patch })), []);
  const setSeed = useCallback((seed: string) => choose({ seed }), [choose]);

  const lan = useLanRoom<GameState>({
    gameType: 'spirit-island',
    initialRoomCode,
    maxPlayers: MAX_SPIRITS,
    spectatorAutoJoin: openedAsScreen,
    coverForHost: true,
    setLocalState: setGameState,
    onStateSync: (synced, payload, jumpToOwnSeat) => {
      if (payload.phase === 'lobby') setGameState(null);
      if (payload.phase !== 'playing' || !synced) return;
      const next = restoreBoardMap(synced);
      const mine = Object.keys(payload.seatOwners ?? {}).find(id => payload.seatOwners[id] === lan.clientId);
      const seat = Math.max(0, next.players.findIndex(player => player.id === mine));
      // Which spirit and which land somebody looks at stays on their own device.
      setGameState(now => ({
        ...next,
        activePlayerIndex: !now || jumpToOwnSeat ? seat : Math.min(now.activePlayerIndex, next.players.length - 1),
        selectedLandId: now?.selectedLandId ?? null,
      }));
    },
  });
  const { roomId, lobby, phase, clientId, controlledPlayerId } = lan;
  // The TV only shows the table. Every move comes from a phone.
  const isTv = Boolean(roomId) && view !== 'phone' && (view === 'screen' || Boolean(lobby?.hostAsDisplay && lobby.hostClientId === clientId));

  const localGame = roomId === null && phase === null ? gameState : null;
  useEffect(() => {
    if (localGame) saveGameToStorage(localGame);
  }, [localGame]);
  useSeedForOneGame(gameState, roomId, setSeed);
  const unfinished = useKeptMatch<GameState>('spirit-island', localGame, {
    over: Boolean(localGame?.winner), goOn: match => setGameState(restoreBoardMap(match)), theme: 'forest',
  });

  // Whoever finds their seat taken wants to know why they stand at the door again.
  const hadSeat = useRef<string | null>(null);
  useEffect(() => {
    if (phase !== 'playing') hadSeat.current = null;
    else if (controlledPlayerId) hadSeat.current = controlledPlayerId;
  }, [phase, controlledPlayerId]);
  const lost = !controlledPlayerId && gameState?.players.find(player => player.id === hadSeat.current)?.name;

  /** Refuses quietly instead of ending everything with an error page. */
  const newGame = (config: GameConfig): GameState | null => {
    try {
      return createGame(config);
    } catch (error) {
      lan.setError(error instanceof Error ? error.message : 'The game could not start.');
      return null;
    }
  };

  const startRoom = async () => {
    if (!lobby) return;
    const room = inRoom(lobby, lan.here, clientId);
    const seats = roomSeats(room, lan.here, clientId, MAX_SPIRITS, []);
    if (!seats.length || seats.some(({ member }) => !member?.spiritId)) return lan.setError('Everybody chooses a spirit first.');
    const taken = seats.map(({ member }) => member?.boardId as BoardId | null | undefined);
    const free = BOARDS.filter(id => !taken.includes(id));
    const game = newGame({
      players: seats.map(({ name, member }, i) => ({ name, spiritId: member!.spiritId as SpiritId, boardId: taken[i] ?? free.shift()! })),
      useBlightedIslandCard: room.useBlightedIslandCard ?? true,
      ...readMatchOptions(room.settings),
      seed: resolveGameSeed(String(room.settings?.seed ?? '')),
    });
    if (!game) return;
    // A seed counts for one game. The next one in this room is a new one.
    if (room.settings?.seed) await lan.updateSettings({ seed: null });
    await lan.startGame(game, Object.fromEntries(game.players.map((player, i) => [player.id, seats[i].clientId!])));
  };

  const startHere = () => {
    const game = newGame({
      players: localPlayers(choices), useBlightedIslandCard: choices.blighted, ...choices.options, seed: resolveGameSeed(choices.seed),
    });
    if (game) setGameState(game);
  };

  const openTv = async () => {
    setView('screen');
    const opened = await lan.createLobby(generateShortRoomCode(), 'Island Board', {}, { useBlightedIslandCard: true, hostAsDisplay: true });
    if (!opened) setView(null);
  };

  const leave = async () => {
    if (localGame) setChoices(now => choicesFrom(localGame, now));
    await lan.leaveRoom();
    setGameState(null);
    setView(null);
    setWatching(false);
  };

  const rules = <RulesHelpModal open={showRules} state={gameState} onClose={() => setShowRules(false)} />;

  if (isTv && phase === 'lobby') {
    return <SpiritTvRoom lan={lan} isHost={lobby?.hostClientId === clientId} onStart={() => void startRoom()} onLeave={() => void leave()} />;
  }

  if (!isTv && atTheDoor(lan, Boolean(gameState), watching)) {
    return (
      <>
        {lost && <p className="si-lost" role="alert">Somebody is playing {lost} on another device now. Tap {lost} to go on here.</p>}
        <SpiritRoom lan={lan} state={gameState} initialCode={initialRoomCode} onStart={() => void startRoom()}
          onRules={() => setShowRules(true)} onWatch={() => setWatching(true)} />
        {rules}
      </>
    );
  }

  if (!gameState) {
    return (
      <>
        <SetupScreen
          choices={choices} onChoose={choose} error={lan.error} unfinished={unfinished}
          onOpenRoom={() => { setView(null); return lan.createLobby(generateShortRoomCode(), choices.name, {}, { useBlightedIslandCard: true }); }}
          onJoin={code => { setView(null); return lan.joinRoom(code, choices.name); }}
          onTv={openTv} onStart={startHere} onResume={setGameState}
          onRules={() => setShowRules(true)} onBackHome={onBackHome}
        />
        {rules}
      </>
    );
  }

  return <SpiritTable state={gameState} setState={setGameState} lan={lan} isTv={isTv}
    onTakeSeat={() => setWatching(false)} onLeave={() => void leave()} onBackHome={onBackHome} />;
};
