import React, { useCallback, useState } from 'react';
import { useKeptMatch } from '../../hub/keptMatch';
import { generateShortRoomCode } from '../../hub/lanNetwork';
import { resolveGameSeed } from '../../hub/random';
import { atTheDoor, roomSeats, TableRoom } from '../../hub/tableRoom';
import type { GameAppProps } from '../../hub/types';
import { useLanRoom } from '../../hub/useLanRoom';
import { useSeedForOneGame } from '../../hub/useSeedForOneGame';
import { listNames } from '../../hub/words';
import { HANSA_ASSETS } from './assets';
import { PLAYER_COLOR_ORDER, PLAYER_COLORS } from './data';
import { applyAction, createInitialState } from './engine';
import { HANSA_GUIDE } from './guide';
import { pieceImage } from './HansaBoard';
import { HansaRules } from './HansaHelpCard';
import { COMPUTER_NAMES, firstChoices, HansaSetup, localSeats, MAP_CHOICES, mapFor, type MapChoice, type SetupChoices } from './HansaSetup';
import { HansaTable } from './HansaTable';
import type { HansaSeatConfig, HansaState, PlayerColorId } from './types';
import './hansa.css';

const MOST_PLAYERS = 5;

const newMatch = (seats: HansaSeatConfig[], seed: string, map: MapChoice): HansaState => (
  createInitialState({ playerCount: seats.length as 3 | 4 | 5, seed: resolveGameSeed(seed), seats, mapVariant: mapFor(map) })
);
const lookOf = (color: PlayerColorId) => ({ color: PLAYER_COLORS[color].hex, image: pieceImage('merchant', color) });

export const HansaApp: React.FC<GameAppProps> = ({ initialRoomCode, onBackHome }) => {
  const [state, setState] = useState<HansaState | null>(null);
  const [choices, setChoices] = useState(firstChoices);
  const [watching, setWatching] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const choose = useCallback((patch: Partial<SetupChoices>) => setChoices((now) => ({ ...now, ...patch })), []);
  const setSeed = useCallback((seed: string) => choose({ seed }), [choose]);

  const lan = useLanRoom<HansaState>({
    gameType: 'hansa-teutonica', initialRoomCode, maxPlayers: MOST_PLAYERS, setLocalState: setState, onStateSync: (synced) => setState(synced), coverForHost: true,
  });
  useSeedForOneGame(state, lan.roomId, setSeed);
  const unfinished = useKeptMatch('hansa-teutonica', lan.roomId ? null : state, { over: state?.phase === 'game-over', goOn: setState, theme: 'burgundy' });

  const map = MAP_CHOICES.find(({ id }) => id === lan.lobby?.settings?.map) ?? MAP_CHOICES[0];
  const startRoom = () => {
    if (!lan.lobby) return;
    const people = roomSeats(lan.lobby, lan.here, lan.clientId, MOST_PLAYERS, COMPUTER_NAMES);
    const match = newMatch(people.map(({ name, isAi }, i) => ({ name, ai: isAi, colorId: PLAYER_COLOR_ORDER[i] })), '', map.id);
    void lan.startGame(match, Object.fromEntries(people.flatMap(({ clientId }, i) => (clientId ? [[match.players[i].id, clientId]] : []))));
  };

  const rules = rulesOpen && <HansaRules onClose={() => setRulesOpen(false)} />;

  if (atTheDoor(lan, Boolean(state), watching)) {
    const playing = state?.phase === 'playing';
    const standIns = playing && lan.roomId && lan.phase !== 'lobby' ? state.players.filter((p) => p.standIn) : [];
    return (
      <div className={standIns.length ? 'ht-door' : undefined}>
        {standIns.length > 0 && (
          <p className="ht-door-note" role="status">
            The computer plays for {listNames(standIns.map((p) => p.name))} right now. Tap your name to take your seat back.
          </p>
        )}
        <TableRoom
          lan={lan} gameType="hansa-teutonica" guide={HANSA_GUIDE} theme="burgundy" cover={HANSA_ASSETS.cover} background={HANSA_ASSETS.playmat}
          initialCode={initialRoomCode} minPlayers={3} maxPlayers={MOST_PLAYERS} computers
          lookOf={(_, i) => lookOf(PLAYER_COLOR_ORDER[i])}
          options={(
            <div>
              <span>Which map?</span>
              <select aria-label="Which map?" value={map.id} onChange={(e) => void lan.updateSettings({ map: e.target.value })}>
                {MAP_CHOICES.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              </select>
              <small>{map.text}</small>
            </div>
          )}
          seats={state?.players.filter((p) => !p.ai || p.standIn || playing).map((p) => ({ id: p.id, name: p.name, look: lookOf(p.colorId), computer: p.ai && !p.standIn }))}
          onTakeOver={playing ? (playerId, name) => lan.mutateShared((now) => applyAction(now, { type: 'take-over', playerId, name }), () => true) : undefined}
          onStart={startRoom} onRules={() => setRulesOpen(true)} onWatch={() => setWatching(true)}
        />
        {rules}
      </div>
    );
  }

  if (!state) {
    return (
      <>
        <HansaSetup
          choices={choices} onChoose={choose} error={lan.error} unfinished={unfinished}
          onOpenRoom={() => lan.createLobby(generateShortRoomCode(), choices.name)} onJoin={(code) => lan.joinRoom(code, choices.name)}
          onStart={() => setState(newMatch(localSeats(choices), choices.seed, choices.map))} onRules={() => setRulesOpen(true)} onBackHome={onBackHome}
        />
        {rules}
      </>
    );
  }

  return (
    <HansaTable
      key={state.seed} state={state} lan={lan} onNewGame={() => setState(null)} onBackHome={onBackHome}
      onSit={lan.roomId && !lan.controlledPlayerId ? () => setWatching(false) : undefined}
    />
  );
};
