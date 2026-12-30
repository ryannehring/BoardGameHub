import React, { useCallback, useLayoutEffect, useState } from 'react';
import { useKeptMatch } from '../../hub/keptMatch';
import { generateShortRoomCode } from '../../hub/lanNetwork';
import { resolveGameSeed } from '../../hub/random';
import { atTheDoor, roomSeats, TableRoom } from '../../hub/tableRoom';
import type { GameAppProps } from '../../hub/types';
import { useLanRoom } from '../../hub/useLanRoom';
import { useSeedForOneGame } from '../../hub/useSeedForOneGame';
import { FS_ASSETS, FS_SEAT_COLORS } from './assets';
import { applyForestAction, createForestShuffleGame } from './engine';
import { AI_NAMES, CAVES, ForestShuffleSetup, LEVELS, MORE_CARDS, choicesOf, expansionsOf, firstChoices, localSeats, type SetupChoices } from './ForestShuffleSetup';
import { RulesSheet } from './ForestShuffleSheets';
import { ForestShuffleTable } from './ForestShuffleTable';
import { FOREST_GUIDE } from './guide';
import type { ForestShuffleState } from './types';
import './forestShuffle.css';

/** Everybody has the same color in the waiting room as at the table. */
const look = (name: string, color: string) => ({ badge: name.trim().slice(0, 2).toUpperCase() || '?', color });

export const ForestShuffleApp: React.FC<GameAppProps> = ({ initialRoomCode, onBackHome }) => {
  const [state, setState] = useState<ForestShuffleState | null>(null);
  const [choices, setChoices] = useState(firstChoices);
  const [watching, setWatching] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const choose = useCallback((patch: Partial<SetupChoices>) => setChoices((now) => ({ ...now, ...patch })), []);
  const setSeed = useCallback((seed: string) => choose({ seed }), [choose]);

  const lan = useLanRoom<ForestShuffleState>({
    gameType: 'forest-shuffle', initialRoomCode, maxPlayers: 5, setLocalState: setState, onStateSync: (synced) => setState(synced), coverForHost: true,
  });
  useSeedForOneGame(state, lan.roomId, setSeed);
  const unfinished = useKeptMatch('forest-shuffle', lan.roomId ? null : state, { over: state?.phase === 'finished', goOn: setState, theme: 'forest' });

  const door = atTheDoor(lan, Boolean(state), watching);
  // The page before this one may have been scrolled down.
  useLayoutEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }); }, [door, Boolean(state)]);

  const settings = lan.lobby?.settings;
  const level = LEVELS.find(({ id }) => id === settings?.level) ?? LEVELS[0];
  const more = MORE_CARDS.find(({ id }) => id === settings?.more) ?? MORE_CARDS[0];
  const caves = CAVES.find(({ id }) => id === settings?.caves) ?? CAVES[0];
  const startRoom = () => {
    if (!lan.lobby) return;
    const people = roomSeats(lan.lobby, lan.here, lan.clientId, 5, AI_NAMES);
    const seats = people.map(({ name, isAi }, i) => ({ id: `p${i}`, name, color: FS_SEAT_COLORS[i], isAi, aiDifficulty: level.id }));
    const owners = Object.fromEntries(people.flatMap(({ clientId }, i) => (clientId ? [[`p${i}`, clientId]] : [])));
    void lan.startGame(createForestShuffleGame(seats, resolveGameSeed(''), expansionsOf(more.id, caves.id)), owners);
  };

  const rules = rulesOpen && <RulesSheet onClose={() => setRulesOpen(false)} />;

  if (door) {
    const playing = state?.phase === 'playing';
    const pick = (name: string, label: string, options: readonly { id: string; label: string; text: string }[], value: { id: string; text: string }) => (
      <div>
        <span>{label}</span>
        <select aria-label={label} value={value.id} onChange={(e) => void lan.updateSettings({ [name]: e.target.value })}>
          {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </select>
        <small>{value.text}</small>
      </div>
    );
    return (
      <>
        <TableRoom
          lan={lan} gameType="forest-shuffle" guide={FOREST_GUIDE} theme="forest" cover={FS_ASSETS.cover} background={FS_ASSETS.tabletop}
          initialCode={initialRoomCode} minPlayers={2} maxPlayers={5} computers
          options={(
            <>
              {Boolean(settings?.bots) && pick('level', 'How good is the computer?', LEVELS, level)}
              {pick('more', 'More cards?', MORE_CARDS, more)}
              {pick('caves', 'Which caves?', CAVES, caves)}
            </>
          )}
          seats={state?.players.filter((p) => !p.isAi || p.standIn || playing).map((p) => ({
            id: p.id, name: p.name, look: look(p.name, p.color), computer: p.isAi && !p.standIn,
          }))}
          lookOf={(m, i) => look(m.name, FS_SEAT_COLORS[i % FS_SEAT_COLORS.length])}
          onTakeOver={playing ? (playerId, name) => lan.mutateShared((now) => applyForestAction(now, { type: 'take-over', playerId, name }), () => true) : undefined}
          onStart={startRoom} onRules={() => setRulesOpen(true)} onWatch={() => setWatching(true)}
        />
        {rules}
      </>
    );
  }

  if (!state) {
    return (
      <>
        <ForestShuffleSetup
          choices={choices} onChoose={choose} error={lan.error} unfinished={unfinished}
          onOpenRoom={() => lan.createLobby(generateShortRoomCode(), choices.name)} onJoin={(code) => lan.joinRoom(code, choices.name)}
          onStart={() => setState(createForestShuffleGame(localSeats(choices), resolveGameSeed(choices.seed), expansionsOf(choices.more, choices.caves)))}
          onRules={() => setRulesOpen(true)} onBackHome={onBackHome}
        />
        {rules}
      </>
    );
  }

  return (
    <ForestShuffleTable
      key={state.seed} state={state} lan={lan} onNewGame={() => { choose(choicesOf(state)); setState(null); }} onBackHome={onBackHome}
      onSit={lan.roomId && !lan.controlledPlayerId ? () => setWatching(false) : undefined}
    />
  );
};
