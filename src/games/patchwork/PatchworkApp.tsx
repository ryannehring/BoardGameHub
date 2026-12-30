import React, { useCallback, useEffect, useState } from 'react';
import { useKeptMatch } from '../../hub/keptMatch';
import { generateShortRoomCode } from '../../hub/lanNetwork';
import { savedPlayerName } from '../../hub/partyCoach';
import { resolveGameSeed } from '../../hub/random';
import { atTheDoor, roomSeats, TableRoom } from '../../hub/tableRoom';
import type { GameAppProps } from '../../hub/types';
import { useLanRoom } from '../../hub/useLanRoom';
import { useSeedForOneGame } from '../../hub/useSeedForOneGame';
import { PATCHWORK_ASSETS } from './assets';
import { applyAction, createInitialState } from './engine';
import { PATCHWORK_GUIDE } from './guide';
import { PatchworkHelpCard } from './PatchworkHelpCard';
import { choicesOf, COMPUTER_NAMES, firstChoices, LEVELS, localMatch, PatchworkSetup, type SetupChoices } from './PatchworkSetup';
import { PatchworkTable } from './PatchworkTable';
import type { PatchworkState, PlayerId } from './types';
import './patchwork.css';

export const PatchworkApp: React.FC<GameAppProps> = ({ initialRoomCode, onBackHome }) => {
  const [state, setState] = useState<PatchworkState | null>(null);
  const [choices, setChoices] = useState(firstChoices);
  const [watching, setWatching] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const choose = useCallback((patch: Partial<SetupChoices>) => setChoices((now) => ({ ...now, ...patch })), []);
  const setSeed = useCallback((seed: string) => choose({ seed }), [choose]);

  const lan = useLanRoom<PatchworkState>({
    gameType: 'patchwork', initialRoomCode, maxPlayers: 2, setLocalState: setState, onStateSync: (synced) => setState(synced), coverForHost: true,
  });
  useEffect(() => {
    if (!lan.roomId || lan.controlledPlayerId) setWatching(false);
  }, [lan.roomId, lan.controlledPlayerId]);
  useSeedForOneGame(state, lan.roomId, setSeed);
  const goOn = (match: PatchworkState) => { setState(match); choose(choicesOf(match)); };
  const unfinished = useKeptMatch('patchwork', lan.roomId ? null : state, { over: state?.phase === 'game-over', goOn, theme: 'burgundy' });

  const settings = lan.lobby?.settings;
  const level = LEVELS.find(({ id }) => id === settings?.level) ?? LEVELS[0];
  const first = settings?.first === '1' ? 1 : 0;
  const people = lan.lobby ? roomSeats(lan.lobby, lan.here, lan.clientId, 2, COMPUTER_NAMES) : [];
  const startRoom = () => {
    const [one, two] = people.map(({ name, isAi }) => ({ name, ai: isAi, aiDifficulty: level.id }));
    if (!one || !two) return;
    const owners = Object.fromEntries(people.flatMap(({ clientId }, i) => (clientId ? [[`p${i + 1}`, clientId]] : [])));
    // The next match in this room starts with the other one.
    void lan.updateSettings({ first: String(1 - first) });
    void lan.startGame(createInitialState({ seed: resolveGameSeed(''), startingPlayerId: first ? 'p2' : 'p1', players: [one, two] }), owners);
  };

  const rules = rulesOpen && <PatchworkHelpCard target={{ kind: 'rules' }} onClose={() => setRulesOpen(false)} />;

  if (atTheDoor(lan, Boolean(state), watching)) {
    const inLobby = Boolean(lan.lobby?.members.some((m) => m.clientId === lan.clientId));
    // A watcher stays out of a full reopened waiting room instead of firing 409 join errors.
    if (watching && lan.roomId && lan.phase === 'lobby' && lan.lobby && !inLobby && lan.lobby.members.length >= 2) {
      return (
        <div className="tc-room tc-theme pw-watch-lobby-wrap" data-theme="burgundy" style={{ backgroundImage: `linear-gradient(#0a0e16cc, #0a0e16e6), url(${PATCHWORK_ASSETS.tabletopBg})` }}>
          <div className="pw-watch-lobby">
            <h1>Patchwork · Room {lan.roomId}</h1>
            <p>The waiting room is full right now ({lan.lobby.members.length} of 2 places). Stay here and you can join if a place opens.</p>
            <div>
              <button type="button" className="pw-btn is-go" onClick={() => { void lan.joinRoom(lan.roomId!, savedPlayerName()).then((ok) => { if (ok) setWatching(false); }); }}>Try to join</button>
              <button type="button" className="pw-btn" onClick={() => { setWatching(false); void lan.leaveRoom(); }}>Leave</button>
            </div>
          </div>
        </div>
      );
    }
    const playing = state?.phase === 'playing';
    const pick = (name: string, label: string, options: readonly { id: string; label: string }[], value: string, text: string) => (
      <div>
        <span>{label}</span>
        <select aria-label={label} value={value} onChange={(e) => void lan.updateSettings({ [name]: e.target.value })}>
          {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </select>
        <small>{text}</small>
      </div>
    );
    return (
      <>
        <TableRoom
          lan={lan} gameType="patchwork" guide={PATCHWORK_GUIDE} theme="burgundy" cover={PATCHWORK_ASSETS.hubCover} background={PATCHWORK_ASSETS.tabletopBg}
          initialCode={initialRoomCode} minPlayers={2} maxPlayers={2} computers={people.filter((p) => !p.isAi).length < 2}
          options={(
            <>
              {people.some((p) => p.isAi) && pick('level', 'How good is the computer?', LEVELS, level.id, level.text)}
              {pick('first', 'Who goes first?', ['The first player', 'The other player'].map((other, i) => ({ id: String(i), label: people[i]?.name ?? other })), String(first), 'In the next match, the other one does.')}
            </>
          )}
          seats={state ? (['p1', 'p2'] as const).map((id) => state.players[id]).filter((p) => !p.ai || p.standIn || playing).map((p) => ({
            id: p.id, name: p.name, look: { badge: p.name.slice(0, 2).toUpperCase(), color: p.color }, computer: p.ai && !p.standIn,
          })) : undefined}
          onTakeOver={playing ? (playerId, name) => lan.mutateShared((now) => applyAction(now, { type: 'TAKE_OVER', playerId: playerId as PlayerId, name }), () => true) : undefined}
          onStart={startRoom} onRules={() => setRulesOpen(true)} onWatch={() => setWatching(true)}
        />
        {rules}
      </>
    );
  }

  if (!state) {
    const start = (config: ReturnType<typeof localMatch>) => setState(createInitialState({ ...config, seed: resolveGameSeed(choices.seed) }));
    return (
      <>
        <PatchworkSetup
          choices={choices} onChoose={choose} error={lan.error} unfinished={unfinished}
          onOpenRoom={() => lan.createLobby(generateShortRoomCode(), choices.name)} onJoin={(code) => lan.joinRoom(code, choices.name)}
          onStart={() => start(localMatch(choices))}
          onWatchComputers={() => start({ players: [{ name: COMPUTER_NAMES[0], ai: true, aiDifficulty: 'master' }, { name: COMPUTER_NAMES[1], ai: true, aiDifficulty: choices.level }] })}
          onRules={() => setRulesOpen(true)} onBackHome={onBackHome}
        />
        {rules}
      </>
    );
  }

  return (
    <PatchworkTable
      key={state.seed} state={state} lan={lan} onNewGame={() => setState(null)} onBackHome={onBackHome}
      onSit={lan.roomId && !lan.controlledPlayerId ? () => setWatching(false) : undefined}
    />
  );
};
