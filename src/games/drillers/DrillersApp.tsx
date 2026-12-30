import React, { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { useKeptMatch } from '../../hub/keptMatch';
import { generateShortRoomCode } from '../../hub/lanNetwork';
import type { LobbyMember } from '../../hub/lanSync';
import { animalsOf, useOwnAnimal, withoutGhosts } from '../../hub/partyLobby';
import { resolveGameSeed } from '../../hub/random';
import { atTheDoor, roomSeats, TableRoom } from '../../hub/tableRoom';
import type { GameAppProps } from '../../hub/types';
import { useLanRoom } from '../../hub/useLanRoom';
import { useSeedForOneGame } from '../../hub/useSeedForOneGame';
import { DRILLERS_ASSETS } from './assets';
import { MECH_BY_ID, MECHS } from './data';
import { DrillersRules } from './DrillersRules';
import { AI_NAMES, choicesOf, DiggerPicker, DrillersSetup, firstChoices, freeDiggers, localPlayers, MAX_PLAYERS, type SetupChoices } from './DrillersSetup';
import { DrillersTable } from './DrillersTable';
import { createDrillersGame, takeOver } from './engine';
import { DRILLERS_GUIDE } from './guide';
import type { DrillersState, MechId } from './types';
import './drillers.css';

/** The hub gives everybody in the room a digger of their own, just as it does with the animals of the party games. */
const DIGGER = 'mechId';
const DIGGERS = MECHS.map((m) => ({ ...m, label: m.name, emoji: '' }));
const diggersOf = (members: readonly LobbyMember[]): MechId[] => animalsOf(members, DIGGERS, DIGGER).map((m) => m.id);
const look = (mechId: MechId) => ({ image: DRILLERS_ASSETS.mechs[MECH_BY_ID[mechId].mechColor], color: MECH_BY_ID[mechId].color });

export const DrillersApp: React.FC<GameAppProps> = ({ initialRoomCode, onBackHome }) => {
  const [state, setState] = useState<DrillersState | null>(null);
  const [choices, setChoices] = useState(firstChoices);
  const [watching, setWatching] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const choose = useCallback((patch: Partial<SetupChoices>) => setChoices((now) => ({ ...now, ...patch })), []);
  const setSeed = useCallback((seed: string) => choose({ seed }), [choose]);

  const lan = useLanRoom<DrillersState>({
    gameType: 'drillers', initialRoomCode, maxPlayers: MAX_PLAYERS, setLocalState: setState, onStateSync: (synced) => setState(synced), coverForHost: true,
  });
  useSeedForOneGame(state, lan.roomId, setSeed);
  const unfinished = useKeptMatch('drillers', lan.roomId ? null : state, { over: Boolean(state?.finished), goOn: setState, theme: 'industrial' });

  const door = atTheDoor(lan, Boolean(state), watching);
  useEffect(() => {
    if (lan.phase === 'lobby' && watching) setWatching(false);
  }, [lan.phase, watching]);
  // The page before this one may have been scrolled down.
  useLayoutEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }); }, [door, Boolean(state)]);

  const members = lan.lobby ? withoutGhosts(lan.lobby, lan.here, lan.clientId).members : [];
  useOwnAnimal(members, lan.clientId, DIGGERS, DIGGER, lan.updateMember);

  const startRoom = () => {
    if (!lan.lobby) return;
    const people = roomSeats(lan.lobby, lan.here, lan.clientId, MAX_PLAYERS, AI_NAMES);
    const picked = diggersOf(people.flatMap((p) => p.member ?? []));
    const free = freeDiggers(picked);
    const players = people.map(({ name, isAi }, i) => ({ id: `p${i + 1}`, name, mechId: picked[i] ?? free.shift()!, isAI: isAi }));
    const owners = Object.fromEntries(people.flatMap(({ clientId }, i) => (clientId ? [[`p${i + 1}`, clientId]] : [])));
    void lan.startGame(createDrillersGame({ players, seed: resolveGameSeed('') }), owners);
  };

  const rules = rulesOpen && <DrillersRules onClose={() => setRulesOpen(false)} />;

  if (door) {
    const playing = state !== null && !state.finished;
    const diggers = diggersOf(members);
    const at = members.findIndex((m) => m.clientId === lan.clientId);
    return (
      <>
        <TableRoom
          lan={lan} gameType="drillers" guide={DRILLERS_GUIDE} theme="industrial" cover={DRILLERS_ASSETS.hubCover} background={DRILLERS_ASSETS.tabletopBg}
          initialCode={initialRoomCode} minPlayers={2} maxPlayers={MAX_PLAYERS} computers
          pick={at >= 0 && diggers[at] && (
            <DiggerPicker
              title="Pick your digger" value={diggers[at]} taken={diggers.filter((_, i) => i !== at)}
              onPick={(id) => void lan.updateMember({ meta: { [DIGGER]: id }, uniqueMetaKey: DIGGER })}
            />
          )}
          lookOf={(m) => look(diggers[members.findIndex((other) => other.clientId === m.clientId)] ?? MECHS[0].id)}
          seats={state?.players.filter((p) => !p.isAI || p.standIn || playing).map((p) => ({ id: p.id, name: p.name, look: look(p.mechId), computer: p.isAI && !p.standIn }))}
          onTakeOver={playing ? (id, name) => lan.mutateShared((now) => takeOver(now, id, name), () => true) : undefined}
          onStart={startRoom} onRules={() => setRulesOpen(true)} onWatch={() => setWatching(true)}
        />
        {rules}
      </>
    );
  }

  if (!state) {
    return (
      <>
        <DrillersSetup
          choices={choices} onChoose={choose} error={lan.error} unfinished={unfinished}
          onOpenRoom={() => lan.createLobby(generateShortRoomCode(), choices.name)} onJoin={(code) => lan.joinRoom(code, choices.name)}
          onStart={() => setState(createDrillersGame({ players: localPlayers(choices), settings: { soloDifficulty: choices.level }, seed: resolveGameSeed(choices.seed) }))}
          onRules={() => setRulesOpen(true)} onBackHome={onBackHome}
        />
        {rules}
      </>
    );
  }

  return (
    <DrillersTable
      key={state.seed} state={state} lan={lan} onNewGame={() => { choose(choicesOf(state)); setState(null); }} onBackHome={onBackHome}
      onSit={lan.roomId && !lan.controlledPlayerId ? () => setWatching(false) : undefined}
    />
  );
};
