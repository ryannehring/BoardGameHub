import React, { useCallback, useLayoutEffect, useMemo, useState } from 'react';
import { useKeptMatch } from '../../hub/keptMatch';
import { generateShortRoomCode } from '../../hub/lanNetwork';
import { resolveGameSeed } from '../../hub/random';
import { atTheDoor, roomSeats, TableRoom } from '../../hub/tableRoom';
import type { GameAppProps } from '../../hub/types';
import { useLanRoom } from '../../hub/useLanRoom';
import { useSeedForOneGame } from '../../hub/useSeedForOneGame';
import { isMadeUp } from '../../hub/words';
import { BRASS_ASSETS } from './assets';
import { BrassHelpCard } from './BrassHelpCard';
import { BrassTable } from './BrassTable';
import { BrassSetup, choicesOf, COMPUTER_NAMES, firstChoices, lengthText, localSeats, type SetupChoices } from './components/BrassSetup';
import { PLAYER_PALETTES } from './data';
import { applyAction, createInitialState } from './engine';
import { BRASS_GUIDE } from './guide';
import type { BrassState } from './types';
import './brass.css';

/** Everybody has the same color in the waiting room as at the table. */
const look = (name: string, color: string) => ({ badge: name.trim().slice(0, 2).toUpperCase() || '?', color });

export const BrassApp: React.FC<GameAppProps> = ({ initialRoomCode, onBackHome }) => {
  const [state, setState] = useState<BrassState | null>(null);
  const [choices, setChoices] = useState(firstChoices);
  const [watching, setWatching] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const choose = useCallback((patch: Partial<SetupChoices>) => setChoices((now) => ({ ...now, ...patch })), []);
  const setSeed = useCallback((seed: string) => choose({ seed }), [choose]);

  const lan = useLanRoom<BrassState>({
    gameType: 'brass-birmingham', initialRoomCode, maxPlayers: 4, setLocalState: setState, onStateSync: (synced) => setState(synced ?? null), coverForHost: true,
  });
  useSeedForOneGame(state, lan.roomId, setSeed);
  const unfinished = useKeptMatch('brass-birmingham', lan.roomId ? null : state, { over: state?.phase === 'game-over', goOn: setState, theme: 'industrial' });

  const door = atTheDoor(lan, Boolean(state), watching);
  // The page before this one may have been scrolled down.
  useLayoutEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }); }, [door, Boolean(state)]);

  const seats = useMemo(
    () => (lan.lobby ? roomSeats(lan.lobby, lan.here, lan.clientId, 4, COMPUTER_NAMES) : []),
    [lan.lobby, lan.here, lan.clientId],
  );
  // Keep each person's own editable input untouched while deduplicating other members in the waiting room.
  const tableLan = useMemo(() => {
    if (!lan.lobby || lan.phase !== 'lobby') return lan;
    const distinct = new Map<string, string>();
    seats.forEach((s) => { if (s.clientId) distinct.set(s.clientId, s.name); });
    return {
      ...lan,
      lobby: {
        ...lan.lobby,
        members: lan.lobby.members.map((m) => (
          m.clientId !== lan.clientId && distinct.has(m.clientId) && !isMadeUp(m.name)
            ? { ...m, name: distinct.get(m.clientId)! }
            : m
        )),
      },
    };
  }, [lan, seats]);
  const isHost = Boolean(lan.lobby && !lan.lobby.hostAsDisplay && lan.lobby.hostClientId === lan.clientId);
  const roomGuide = useMemo(() => {
    if (!door || lan.phase !== 'lobby' || isHost || seats.length <= 1) return BRASS_GUIDE;
    const [first, ...rest] = BRASS_GUIDE.cards;
    return { ...BRASS_GUIDE, cards: [{ ...first, text: `${first.text} ${lengthText(seats.length)}` }, ...rest] };
  }, [door, lan.phase, isHost, seats.length]);
  const startRoom = () => {
    const owners = Object.fromEntries(seats.flatMap(({ clientId }, i) => (clientId ? [[`p${i + 1}`, clientId]] : [])));
    void lan.startGame(createInitialState(seats.map(({ name, isAi }, i) => ({ id: `p${i + 1}`, name, ai: isAi })), resolveGameSeed('')), owners);
  };

  const rules = rulesOpen && <BrassHelpCard state={null} me={null} youId={null} start={{ page: 'rules' }} onClose={() => setRulesOpen(false)} />;

  if (door) {
    const playing = state?.phase === 'playing';
    return (
      <>
        <TableRoom
          lan={tableLan} gameType="brass-birmingham" guide={roomGuide} theme="industrial" cover={BRASS_ASSETS.cover} background={BRASS_ASSETS.playmat}
          initialCode={initialRoomCode} minPlayers={2} maxPlayers={4} computers
          options={seats.length > 1 && <p className="bb-length">{lengthText(seats.length)}</p>}
          seats={state?.players.filter((p) => !p.ai || p.standIn || playing).map((p) => ({ id: p.id, name: p.name, look: look(p.name, p.color), computer: p.ai && !p.standIn }))}
          lookOf={(m, i) => look(m.name, PLAYER_PALETTES[i % PLAYER_PALETTES.length].color)}
          onTakeOver={playing ? (playerId, name) => lan.mutateShared((now) => applyAction(now, { type: 'take-over', playerId, name }), () => true) : undefined}
          onStart={startRoom} onRules={() => setRulesOpen(true)} onWatch={() => setWatching(true)}
        />
        {rules}
      </>
    );
  }

  if (!state) {
    return (
      <>
        <BrassSetup
          choices={choices} onChoose={choose} error={lan.error} unfinished={unfinished}
          onOpenRoom={() => lan.createLobby(generateShortRoomCode(), choices.name)} onJoin={(code) => lan.joinRoom(code, choices.name)}
          onStart={() => setState(createInitialState(localSeats(choices), resolveGameSeed(choices.seed)))}
          onRules={() => setRulesOpen(true)} onBackHome={onBackHome}
        />
        {rules}
      </>
    );
  }

  return (
    <BrassTable
      key={state.seed} state={state} lan={lan} onNewGame={() => { choose(choicesOf(state)); setState(null); }} onBackHome={onBackHome}
      onSit={lan.roomId && !lan.controlledPlayerId ? () => setWatching(false) : undefined}
    />
  );
};
