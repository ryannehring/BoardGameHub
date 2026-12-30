import React, { useCallback, useLayoutEffect, useState } from 'react';
import { useKeptMatch } from '../../hub/keptMatch';
import { generateShortRoomCode } from '../../hub/lanNetwork';
import type { LobbyMember } from '../../hub/lanSync';
import { withoutGhosts } from '../../hub/partyLobby';
import { resolveGameSeed } from '../../hub/random';
import { atTheDoor, roomBots, roomSeats, TableRoom } from '../../hub/tableRoom';
import type { GameAppProps } from '../../hub/types';
import { useLanRoom } from '../../hub/useLanRoom';
import { useSeedForOneGame } from '../../hub/useSeedForOneGame';
import { ROLE_PICTURE } from './components/HegParts';
import { HegRules } from './components/HegRules';
import { choicesOf, ClassCards, firstChoices, HegSetup, localGame, type SetupChoices } from './components/HegSetup';
import { HEGEMONY_ASSETS, ROLE_META } from './data';
import { createHegemonyGame, dealClasses, takeOver, type CreateHegemonyOptions } from './engine';
import { HEGEMONY_GUIDE } from './guide';
import { HegemonyTable } from './HegemonyTable';
import { isComputer } from './tell';
import type { HegemonyState, RoleId } from './types';
import './hegemonyTheme.css';

/** Where a waiting room keeps the class that somebody wants. */
const WISH = 'role';
const wishOf = (member: LobbyMember | null): RoleId | undefined => member?.meta?.[WISH] as RoleId | undefined;

const look = (role: RoleId) => ({ badge: ROLE_META[role].shortName, color: ROLE_META[role].color, image: ROLE_PICTURE[role] });

export const HegemonyApp: React.FC<GameAppProps> = ({ initialRoomCode, onBackHome }) => {
  const [state, setState] = useState<HegemonyState | null>(null);
  const [choices, setChoices] = useState(firstChoices);
  const [watching, setWatching] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const choose = useCallback((patch: Partial<SetupChoices>) => setChoices((now) => ({ ...now, ...patch })), []);
  const setSeed = useCallback((seed: string) => choose({ seed }), [choose]);

  const lan = useLanRoom<HegemonyState>({
    gameType: 'hegemony', initialRoomCode, maxPlayers: 4, setLocalState: setState, onStateSync: (synced) => setState(synced), coverForHost: true,
  });
  useSeedForOneGame(state, lan.roomId, setSeed);
  const unfinished = useKeptMatch('hegemony', lan.roomId ? null : state, { over: state?.phase === 'game_over', goOn: setState });

  const door = atTheDoor(lan, Boolean(state), watching);
  // The page before this one may have been scrolled down.
  useLayoutEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }); }, [door, Boolean(state)]);

  const startRoom = () => {
    if (!lan.lobby) return;
    const people = roomSeats(lan.lobby, lan.here, lan.clientId, 4, ['Computer']);
    const roles = dealClasses(people.map(({ isAi, member }) => ({ isAi, wish: wishOf(member) })));
    // A computer has the name of its class
    const seats = Object.fromEntries(people.map(({ name, isAi }, i) => [roles[i], { name: isAi ? '' : name, isAi }]));
    const owners = Object.fromEntries(people.flatMap(({ clientId }, i) => (clientId ? [[roles[i], clientId]] : [])));
    void lan.startGame(createHegemonyGame({ playerCount: people.length as CreateHegemonyOptions['playerCount'], seats, seed: resolveGameSeed('') }), owners);
  };

  if (door) {
    const members = lan.lobby ? withoutGhosts(lan.lobby, lan.here, lan.clientId).members : [];
    const playing = state !== null && state.phase !== 'game_over';
    return (
      <>
        <TableRoom
          lan={lan} gameType="hegemony" guide={HEGEMONY_GUIDE} cover={HEGEMONY_ASSETS.cover} background="/assets/hegemony/bg-tabletop.webp" initialCode={initialRoomCode}
          minPlayers={2} maxPlayers={4} computers
          options={(
            <div><small>With two players: the Working Class and the Capitalists. With three also the Middle Class, with four also the State. Computer players count, and lead a class of their own.</small></div>
          )}
          pick={(
            <section className="heg-choice">
              <h2>Which class do you lead?</h2>
              <ClassCards
                count={Math.max(2, members.length + roomBots(lan.lobby))} value={wishOf(members.find((m) => m.clientId === lan.clientId) ?? null) ?? null}
                owner={(role) => members.find((m) => m.clientId !== lan.clientId && wishOf(m) === role)?.name}
                onPick={(role) => void lan.updateMember({ meta: { [WISH]: role }, uniqueMetaKey: WISH })}
              />
              <p>Whoever does not choose gets one of the free classes.</p>
            </section>
          )}
          lookOf={(m) => { const role = wishOf(m); return role ? look(role) : { badge: m.name.trim().slice(0, 2).toUpperCase() || '?', color: '#51607d' }; }}
          seats={state?.turnOrder.filter((r) => playing || !isComputer(state, r)).map((r) => ({ id: r, name: state.players[r].name, look: look(r), computer: isComputer(state, r) }))}
          onTakeOver={playing ? (role, name) => lan.mutateShared((now) => takeOver(now, role as RoleId, name), () => true) : undefined}
          onStart={startRoom} onRules={() => setRulesOpen(true)} onWatch={() => setWatching(true)}
        />
        {rulesOpen && <HegRules onClose={() => setRulesOpen(false)} />}
      </>
    );
  }

  if (!state) {
    return (
      <>
        <HegSetup
          choices={choices} onChoose={choose} error={lan.error} unfinished={unfinished}
          onOpenRoom={() => lan.createLobby(generateShortRoomCode(), choices.name)} onJoin={(code) => lan.joinRoom(code, choices.name)}
          onStart={() => setState(localGame(choices, resolveGameSeed(choices.seed)))} onRules={() => setRulesOpen(true)} onBackHome={onBackHome}
        />
        {rulesOpen && <HegRules onClose={() => setRulesOpen(false)} />}
      </>
    );
  }

  return (
    <HegemonyTable
      key={state.seed} state={state} lan={lan} onNewGame={() => { choose(choicesOf(state)); setState(null); }} onBackHome={onBackHome}
      onSit={lan.roomId && !lan.controlledPlayerId ? () => setWatching(false) : undefined}
    />
  );
};
