import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useKeptMatch } from '../../hub/keptMatch';
import { generateShortRoomCode } from '../../hub/lanNetwork';
import type { LobbyState } from '../../hub/lanSync';
import { Stepper, withoutGhosts } from '../../hub/partyLobby';
import { resolveGameSeed } from '../../hub/random';
import { atTheDoor, roomBots, roomSeats, TableRoom } from '../../hub/tableRoom';
import { TvLobby, useTvView } from '../../hub/tvRoom';
import type { GameAppProps } from '../../hub/types';
import { useLanRoom } from '../../hub/useLanRoom';
import { useSeedForOneGame } from '../../hub/useSeedForOneGame';
import { useIsPhone } from '../../hub/useViewport';
import { distinctNames } from '../../hub/words';
import { getTroopBackUrl, loadTroops, TABLE_BG_URL } from './assets';
import { TERRAIN_LIST } from './data';
import { toyBattleGuide } from './guide';
import { ToyBattleHelpCard, type ToyHelpContext } from './ToyBattleHelpCard';
import { AI_NAMES, BoardPicker, firstChoices, ToyBattleSetup, type BoardChoice, type SetupChoices } from './ToyBattleSetup';
import { ToyBattleTable } from './ToyBattleTable';
import { createToyBattleGame, takeOverSeat } from './toyBattleEngine';
import type { TerrainId, ToyBattleState } from './types';
import './toyBattle.css';

const COVER = '/assets/hub/cover-toy-battle.webp';
const SEAT_LOOK = [
  { image: getTroopBackUrl(0), color: '#38bdf8', detail: 'Blue' },
  { image: getTroopBackUrl(1), color: '#fb7185', detail: 'Red' },
] as const;

const isTerrainId = (id: unknown): id is TerrainId => TERRAIN_LIST.some((t) => t.id === id);

/** The board that the host of a room has chosen. */
const roomBoard = (lobby: LobbyState | null): BoardChoice => ({
  terrainId: isTerrainId(lobby?.settings?.terrainId) ? lobby.settings.terrainId : 'castle',
  specialBasesEnabled: lobby?.settings?.specialBasesEnabled !== false,
});

export const ToyBattleApp: React.FC<GameAppProps> = ({ initialRoomCode, onBackHome }) => {
  const [state, setState] = useState<ToyBattleState | null>(null);
  const [choices, setChoices] = useState(firstChoices);
  /** Two people pass this device to each other, and cover it in between. */
  const [handOver, setHandOver] = useState(true);
  const [watching, setWatching] = useState(false);
  /** Somebody has asked for another board after a match on this device. */
  const [otherBoard, setOtherBoard] = useState(false);
  const [help, setHelp] = useState<ToyHelpContext | null>(null);
  const choose = useCallback((patch: Partial<SetupChoices>) => setChoices((now) => ({ ...now, ...patch })), []);
  const setSeed = useCallback((seed: string) => choose({ seed }), [choose]);
  useEffect(loadTroops, []);

  const tv = useTvView('toy-battle', useIsPhone());
  const lan = useLanRoom<ToyBattleState>({
    gameType: 'toy-battle', initialRoomCode, maxPlayers: 2, spectatorAutoJoin: tv.openedAsScreen, setLocalState: setState, coverForHost: true,
    onStateSync: (synced, { phase }) => {
      if (phase === 'lobby') setWatching(false);
      setState(phase === 'lobby' ? null : synced);
    },
  });
  const role = tv.roleIn(lan);
  useSeedForOneGame(state, lan.roomId, setSeed);
  const local = useMemo(() => (state && !lan.roomId ? { state, handOver } : null), [state, lan.roomId, handOver]);
  const unfinished = useKeptMatch('toy-battle', local, {
    over: state?.winnerIndex != null, theme: 'arcade',
    goOn: (kept) => {
      const { players, terrainId, specialBasesEnabled } = kept.state;
      const [blue, red] = players.map((p, i) => (p.name === SEAT_LOOK[i].detail ? '' : p.name));
      setHandOver(kept.handOver);
      setState(kept.state);
      choose({ terrainId, specialBasesEnabled, ...(players[1].isAi ? { way: 'computer', ...(blue ? { name: blue } : {}) } : { way: 'device', people: [blue, red], handOver: kept.handOver }) });
    },
  });

  const { lobby } = lan;
  const board = roomBoard(lobby);
  const openRules = () => setHelp({ mode: 'guide', tab: 'rules', terrainId: lan.roomId ? board.terrainId : choices.terrainId });
  const rules = <ToyBattleHelpCard context={help} onChangeContext={setHelp} />;

  const startRoom = () => {
    if (!lobby) return;
    const people = roomSeats(lobby, lan.here, lan.clientId, 2, AI_NAMES);
    if (people.length < 2) return;
    const owners = Object.fromEntries(people.flatMap(({ clientId }, i) => (clientId ? [[`p_${i + 1}`, clientId]] : [])));
    void lan.startGame(createToyBattleGame({ ...board, players: [people[0], people[1]], seed: resolveGameSeed('') }), owners);
  };
  const startHere = (again?: ToyBattleState) => {
    const names = distinctNames(choices.way === 'device' ? choices.people.map((p, i) => p.trim() || SEAT_LOOK[i].detail) : [choices.name.trim() || SEAT_LOOK[0].detail, ...AI_NAMES]);
    lan.setError(null);
    setHandOver(again ? handOver : choices.handOver);
    setOtherBoard(false);
    setState(createToyBattleGame({
      terrainId: again?.terrainId ?? choices.terrainId,
      specialBasesEnabled: again?.specialBasesEnabled ?? choices.specialBasesEnabled,
      players: again ? [again.players[0], again.players[1]] : [{ name: names[0] }, { name: names[1], isAi: choices.way === 'computer' }],
      seed: resolveGameSeed(again ? '' : choices.seed),
    }));
  };
  const leave = async () => {
    await lan.leaveRoom();
    tv.clearView();
    setState(null);
  };
  const openRoom = (code: string, name: string, extra?: { hostAsDisplay: boolean }) => lan.createLobby(code, name, {}, extra);

  if (role.isTv && lan.roomId && !state) {
    if (!lobby) return null;
    const isHost = lobby.hostClientId === lan.clientId;
    const room = withoutGhosts(lobby, lan.here, lan.clientId);
    const free = Math.max(0, 2 - room.members.length);
    const bots = Math.min(roomBots(lobby), free);
    return (
      <>
        <TvLobby
          gameType="toy-battle" gameName="Toy Battle" roomId={lan.roomId} lobby={room} isHost={isHost} seats={2} minPlayers={2 - bots} bots={bots} error={lan.error}
          background={TABLE_BG_URL} accent="#facc15" howTo={toyBattleGuide(board.terrainId, board.specialBasesEnabled, false).cards} describe={(_, i) => SEAT_LOOK[i]}
          options={(
            <div className="tb-tv-options">
              <div className="pl-options">
                <div>
                  <span>Computer player</span>
                  {isHost ? <Stepper value={bots} min={0} max={free} label="computer players" onChange={(n) => void lan.updateSettings({ bots: n })} /> : <b>{bots}</b>}
                </div>
              </div>
              <BoardPicker choice={board} all readOnly={!isHost} onChoose={(patch) => void lan.updateSettings({ ...patch })} />
            </div>
          )}
          onKick={lan.kickMember} onStart={startRoom} onLeave={() => void leave()}
        />
        {rules}
      </>
    );
  }

  if (!role.isTv && atTheDoor(lan, Boolean(state), watching)) {
    const playing = state !== null && state.winnerIndex === null;
    const seatLeft = !lobby || roomSeats(lobby, lan.here, lan.clientId, 2, AI_NAMES).filter((s) => s.clientId).length < 2;
    return (
      <>
        <TableRoom
          lan={lan} gameType="toy-battle" guide={toyBattleGuide(state?.terrainId ?? board.terrainId, state?.specialBasesEnabled ?? board.specialBasesEnabled)} theme="arcade" cover={COVER} background={TABLE_BG_URL}
          initialCode={initialRoomCode} minPlayers={2} maxPlayers={2} computers={seatLeft} lookOf={(_, i) => SEAT_LOOK[i % 2]}
          options={<BoardPicker choice={board} onChoose={(patch) => void lan.updateSettings({ ...patch })} />}
          seats={state?.players.filter((p) => !p.isAi || p.standIn || playing).map((p) => ({ id: p.id, name: p.name, look: SEAT_LOOK[p.id === 'p_1' ? 0 : 1], computer: p.isAi && !p.standIn }))}
          onTakeOver={playing ? (id, name) => lan.mutateShared((now) => takeOverSeat(now, id, name), () => true) : undefined}
          onStart={startRoom} onRules={openRules} onWatch={() => setWatching(true)}
        />
        {rules}
      </>
    );
  }

  if (!state) {
    return (
      <>
        <ToyBattleSetup
          choices={choices} onChoose={choose} otherBoard={otherBoard} error={lan.error} unfinished={unfinished}
          onClearError={() => lan.setError(null)}
          onOpenRoom={() => { setOtherBoard(false); tv.clearView(); return openRoom(generateShortRoomCode(), choices.name); }}
          onTv={() => { setOtherBoard(false); void tv.openTvRoom((code) => openRoom(code, 'Toy Battle', { hostAsDisplay: true })); }}
          onJoin={(code) => { setOtherBoard(false); tv.clearView(); return lan.joinRoom(code, choices.name); }}
          onStart={() => startHere()} onRules={openRules} onBackHome={onBackHome}
        />
        {rules}
      </>
    );
  }

  return (
    <ToyBattleTable
      key={state.seed} state={state} lan={lan} role={role} handOver={handOver}
      onAgain={() => startHere(state)} onNewGame={() => void leave()} onOtherBoard={() => { setOtherBoard(true); void leave(); }} onTakeSeat={watching && !lan.controlledPlayerId ? () => setWatching(false) : undefined} onBackHome={onBackHome}
    />
  );
};
