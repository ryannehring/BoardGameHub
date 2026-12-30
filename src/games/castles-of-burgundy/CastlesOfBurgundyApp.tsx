import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useKeptMatch } from '../../hub/keptMatch';
import { generateShortRoomCode } from '../../hub/lanNetwork';
import { resolveGameSeed } from '../../hub/random';
import { atTheDoor, roomBots, roomSeats, TableRoom } from '../../hub/tableRoom';
import { useTvView } from '../../hub/tvRoom';
import type { GameAppProps } from '../../hub/types';
import { useLanRoom } from '../../hub/useLanRoom';
import { useSeedForOneGame } from '../../hub/useSeedForOneGame';
import { useIsPhone } from '../../hub/useViewport';
import { COB_CUTOUT_ASSETS } from './cobCutoutAssets';
import { createCobGame, setStandIn } from './cobEngine';
import { IconHelpModal } from './CobIcons';
import { CobTvLobby, estateOf, RoomOptions } from './components/CobRoomOptions';
import { botEstate, choicesOf, CobSetup, firstChoices, localPlayers, MapPicker, type SetupChoices } from './components/CobSetup';
import { CobTable } from './components/CobTable';
import { PLAYER_COLORS } from './data';
import { COB_GUIDE } from './guide';
import type { CobGameState } from './types';
import { BOT_NAMES, GAME_ID, initials, readLobbyExpansions, readPhases } from './viewHelpers';
import './cobTheme.css';

/** Somebody else plays on with the seat of this device: say so, before it asks who you are. */
function useLostSeat(state: CobGameState | null, mine: string | null, clear: boolean): string | null {
  const last = useRef<string | null>(null);
  const [name, setName] = useState<string | null>(null);
  useEffect(() => {
    if (last.current && !mine && state && !clear) setName(state.players.find((p) => p.id === last.current)?.name ?? null);
    if (mine || clear) setName(null);
    last.current = clear ? null : mine;
  }, [mine, clear, state === null]);
  return name;
}

export const CastlesOfBurgundyApp: React.FC<GameAppProps> = ({ initialRoomCode, onBackHome }) => {
  const [state, setState] = useState<CobGameState | null>(null);
  const [choices, setChoices] = useState(firstChoices);
  const [watching, setWatching] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const choose = useCallback((patch: Partial<SetupChoices>) => setChoices((now) => ({ ...now, ...patch })), []);
  const setSeed = useCallback((seed: string) => choose({ seed }), [choose]);

  const tv = useTvView(GAME_ID, useIsPhone());
  const lan = useLanRoom<CobGameState>({
    gameType: GAME_ID, initialRoomCode, maxPlayers: 4, spectatorAutoJoin: tv.openedAsScreen, setLocalState: setState, onStateSync: (synced) => setState(synced), coverForHost: true,
  });
  useSeedForOneGame(state, lan.roomId, setSeed);
  // Keep lobby bot count in step after reopening a room where someone took over a computer seat.
  const prevPhase = useRef<typeof lan.phase>(null);
  const takenOverBots = useRef<{ roomId: string; bots: number } | null>(null);
  useEffect(() => {
    if (!lan.roomId) {
      takenOverBots.current = null;
      prevPhase.current = lan.phase;
      return;
    }
    if (lan.phase === 'playing' && state && lan.lobby) {
      const actual = state.players.filter((p) => p.isAi && !p.standIn).length;
      takenOverBots.current = actual < roomBots(lan.lobby) ? { roomId: lan.roomId, bots: actual } : null;
      prevPhase.current = 'playing';
      return;
    }
    if (lan.phase === 'lobby' && lan.lobby) {
      if (prevPhase.current === 'playing' && takenOverBots.current?.roomId === lan.roomId) {
        const { bots } = takenOverBots.current;
        takenOverBots.current = null;
        if (lan.lobby.hostClientId === lan.clientId && bots !== roomBots(lan.lobby)) {
          void lan.updateSettings({ bots });
        }
      }
      prevPhase.current = 'lobby';
    }
  }, [lan.roomId, lan.phase, lan.lobby, lan.clientId, state, lan.updateSettings]);
  const unfinished = useKeptMatch(GAME_ID, lan.roomId ? null : state, { over: Boolean(state?.gameOver), goOn: setState, theme: 'burgundy' });
  const role = tv.roleIn(lan);
  const lostSeat = useLostSeat(state, lan.controlledPlayerId, !lan.roomId || role.isTv);

  const startRoom = () => {
    if (!lan.lobby) return;
    const { settings } = lan.lobby;
    const seats = roomSeats(lan.lobby, lan.here, lan.clientId, 4, BOT_NAMES);
    const people = seats.filter((s) => !s.isAi).length;
    const match = createCobGame({
      players: seats.map(({ name, isAi, member }, i) => ({ name, isAi, estateId: isAi ? botEstate(i - people) : estateOf(member?.meta) })),
      totalPhases: readPhases(settings), expansions: readLobbyExpansions(settings), seed: resolveGameSeed(''),
    });
    void lan.startGame(match, Object.fromEntries(seats.flatMap(({ clientId }, i) => (clientId ? [[match.players[i].id, clientId]] : []))));
  };
  const leave = () => {
    tv.clearView();
    void lan.leaveRoom();
  };
  const newGame = () => {
    if (lan.roomId) return leave();
    if (state) choose(choicesOf(state));
    setState(null);
  };

  const rules = <IconHelpModal open={rulesOpen} playerCount={state?.players.length ?? 2} onClose={() => setRulesOpen(false)} />;

  if (role.isTv && !state) return <CobTvLobby lan={lan} onStart={startRoom} onLeave={leave} />;

  if (!role.isTv && atTheDoor(lan, Boolean(state), watching)) {
    const running = Boolean(state && !state.gameOver);
    return (
      <>
        <TableRoom
          lan={lan} gameType={GAME_ID} guide={COB_GUIDE} theme="burgundy" cover="/assets/hub/cover_cob.webp" background={COB_CUTOUT_ASSETS.tabletopBg}
          initialCode={initialRoomCode} minPlayers={2} maxPlayers={4} computers options={<RoomOptions lan={lan} />}
          pick={<MapPicker value={estateOf(lan.lobby?.members.find((m) => m.clientId === lan.clientId)?.meta)} onPick={(estateId) => void lan.updateMember({ meta: { estateId } })} />}
          lookOf={(m, i) => ({ color: PLAYER_COLORS[i], badge: initials(m.name) })}
          seats={state?.players.filter((p) => !p.isAi || p.standIn || running).map((p) => ({
            id: p.id, name: p.name, look: { color: p.color, badge: initials(p.name) }, computer: p.isAi && !p.standIn,
          }))}
          onTakeOver={running ? (id, name) => lan.mutateShared((now) => setStandIn(now, id, false, name), () => true) : undefined}
          onStart={startRoom} onRules={() => setRulesOpen(true)} onWatch={() => setWatching(true)}
        />
        {lostSeat && <p className="cob-lost" role="status">{lostSeat} is now played on another device.</p>}
        {rules}
      </>
    );
  }

  if (!state) {
    return (
      <>
        <CobSetup
          choices={choices} onChoose={choose} error={lan.error} unfinished={unfinished}
          onOpenRoom={() => { tv.clearView(); return lan.createLobby(generateShortRoomCode(), choices.name); }}
          onJoin={(code) => { tv.clearView(); return lan.joinRoom(code, choices.name); }}
          onTv={() => void tv.openTvRoom((code) => lan.createLobby(code, 'TV', undefined, { hostAsDisplay: true }))}
          onStart={() => setState(createCobGame({
            players: localPlayers(choices), totalPhases: choices.totalPhases, expansions: choices.expansions, seed: resolveGameSeed(choices.seed),
          }))}
          onRules={() => setRulesOpen(true)} onBackHome={onBackHome}
        />
        {rules}
      </>
    );
  }

  return <CobTable key={state.seed} state={state} lan={lan} role={role} onNewGame={newGame} onBackHome={onBackHome} />;
};
