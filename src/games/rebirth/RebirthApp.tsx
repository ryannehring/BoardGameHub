import React, { useCallback, useState } from 'react';
import { useKeptMatch } from '../../hub/keptMatch';
import { generateShortRoomCode } from '../../hub/lanNetwork';
import { atTheDoor } from '../../hub/tableRoom';
import { useTvView } from '../../hub/tvRoom';
import type { GameAppProps } from '../../hub/types';
import { useLanRoom } from '../../hub/useLanRoom';
import { useSeedForOneGame } from '../../hub/useSeedForOneGame';
import { useIsPhone } from '../../hub/useViewport';
import { applyAction } from './engine';
import { RebirthRules } from './RebirthOverlays';
import { firstChoices, localGame, nextGame, RebirthRoom, RebirthSetup, RebirthTvLobby, type SetupChoices } from './RebirthSetup';
import { RebirthTable } from './RebirthTable';
import type { RebirthState } from './types';
import './rebirth.css';

/** Which page this device shows. */
export const RebirthApp: React.FC<GameAppProps> = ({ initialRoomCode, onBackHome }) => {
  const [game, setGame] = useState<RebirthState | null>(null);
  const [choices, setChoices] = useState(firstChoices);
  const [watching, setWatching] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  /** The seat of this device, to say so when somebody else goes on with it. */
  const [lastSeat, setLastSeat] = useState<string | null>(null);
  const choose = useCallback((patch: Partial<SetupChoices>) => setChoices((now) => ({ ...now, ...patch })), []);
  const setSeed = useCallback((seed: string) => choose({ seed }), [choose]);

  const tv = useTvView('rebirth', useIsPhone());
  const lan = useLanRoom<RebirthState>({
    gameType: 'rebirth', initialRoomCode, maxPlayers: 4, spectatorAutoJoin: tv.openedAsScreen, setLocalState: setGame, coverForHost: true,
    onStateSync: (synced, { phase }) => {
      if (phase === 'lobby') setWatching(false);
      setGame(synced);
    },
  });
  const role = tv.roleIn(lan);
  useSeedForOneGame(game, lan.roomId, setSeed);
  const unfinished = useKeptMatch('rebirth', lan.roomId ? null : game, { over: game?.phase === 'game-over', goOn: setGame, theme: 'forest' });

  const seat = lan.phase === 'playing' ? lan.controlledPlayerId : null;
  if (seat !== null && seat !== lastSeat) setLastSeat(seat);
  if (lan.phase !== 'playing' && lastSeat !== null) setLastSeat(null);

  const leave = async () => {
    await lan.leaveRoom();
    tv.clearView();
    setGame(null);
  };
  const openRoom = (code: string, name: string, extra?: { hostAsDisplay: boolean }) => lan.createLobby(code, name, { mapId: choices.mapId }, extra);

  const mapId = game?.mapId ?? (lan.lobby?.settings?.mapId === 'ireland' ? 'ireland' : lan.roomId ? 'scotland' : choices.mapId);
  const rules = rulesOpen && <RebirthRules mapId={mapId} onClose={() => setRulesOpen(false)} />;

  if (role.isTv && lan.roomId && !game) {
    return <RebirthTvLobby lan={lan} onLeave={() => void leave()} />;
  }

  if (!role.isTv && atTheDoor(lan, Boolean(game), watching)) {
    const lost = game && lastSeat !== null ? game.players[Number(lastSeat)] : undefined;
    return (
      <>
        {lost && <p className="rb-lost" role="status">Somebody went on as {lost.name} on another device.</p>}
        <RebirthRoom
          lan={lan} initialCode={initialRoomCode} game={game} onRules={() => setRulesOpen(true)} onWatch={() => setWatching(true)}
          onTakeOver={(taken, name) => lan.mutateShared((now) => applyAction(now, { type: 'take-over', seat: taken, name }), () => true)}
        />
        {rules}
      </>
    );
  }

  if (!game) {
    return (
      <>
        <RebirthSetup
          choices={choices} onChoose={choose} error={lan.error} unfinished={unfinished}
          onOpenRoom={() => { tv.clearView(); return openRoom(generateShortRoomCode(), choices.name); }}
          onTv={() => tv.openTvRoom((code) => openRoom(code, 'Rebirth', { hostAsDisplay: true }))}
          onJoin={(code) => { tv.clearView(); return lan.joinRoom(code, choices.name); }}
          onStart={() => { tv.clearView(); setGame(localGame(choices)); }} onRules={() => setRulesOpen(true)} onBackHome={onBackHome}
        />
        {rules}
      </>
    );
  }

  return (
    <RebirthTable
      key={`${lan.roomId ?? ''} ${game.seed}`} game={game} lan={lan} role={role}
      onNewGame={() => void leave()} onBackHome={onBackHome}
      onAgain={() => setGame(nextGame(game))}
      onTakeSeat={watching && !lan.controlledPlayerId ? () => setWatching(false) : undefined}
    />
  );
};
