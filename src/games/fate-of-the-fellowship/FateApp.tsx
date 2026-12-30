import React, { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { useKeptMatch } from '../../hub/keptMatch';
import { generateShortRoomCode } from '../../hub/lanNetwork';
import { withoutGhosts } from '../../hub/partyLobby';
import { resolveGameSeed } from '../../hub/random';
import { atTheDoor, roomBots, roomSeats, TableRoom } from '../../hub/tableRoom';
import type { GameAppProps } from '../../hub/types';
import { useLanRoom } from '../../hub/useLanRoom';
import { useSeedForOneGame } from '../../hub/useSeedForOneGame';
import { FOTF_ASSETS } from './assets';
import { CHARACTERS, DIFFICULTY_CONFIG } from './data';
import { applyAction, createInitialGame } from './engine';
import { FateRules } from './FateHelpCard';
import { choicesOf, COMPUTER_NAMES, DIFFICULTIES, FateSetup, firstChoices, localConfig, NO_FRODO, PairPicker, type SetupChoices } from './FateSetup';
import { FateTable } from './FateTable';
import { FATE_GUIDE } from './guide';
import { dealPairs, freePairs, hasFrodo } from './pairs';
import type { DifficultyId, FateGameState } from './types';
import './fate.css';

const SEATS = 4;

export const FateApp: React.FC<GameAppProps> = ({ initialRoomCode, onBackHome }) => {
  const [state, setState] = useState<FateGameState | null>(null);
  const [choices, setChoices] = useState(firstChoices);
  const [watching, setWatching] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const choose = useCallback((patch: Partial<SetupChoices>) => setChoices((now) => ({ ...now, ...patch })), []);
  const setSeed = useCallback((seed: string) => choose({ seed }), [choose]);

  const lan = useLanRoom<FateGameState>({
    gameType: 'fate-of-the-fellowship', initialRoomCode, maxPlayers: SEATS, setLocalState: setState, onStateSync: (synced) => setState(synced), coverForHost: true,
  });
  useSeedForOneGame(state, lan.roomId, setSeed);
  const unfinished = useKeptMatch('fate-of-the-fellowship', lan.roomId ? null : state, { over: state !== null && state.status !== 'playing', goOn: setState, theme: 'burgundy' });

  const door = atTheDoor(lan, Boolean(state), watching);
  // The page before this one may have been scrolled down.
  useLayoutEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }); }, [door, Boolean(state)]);

  // ---- The waiting room: everybody has two heroes of their own from the start ----
  const { lobby, clientId, updateMember } = lan;
  const members = useMemo(() => (lobby ? withoutGhosts(lobby, lan.here, clientId).members.slice(0, SEATS) : []), [lobby, lan.here, clientId]);
  const pairs = useMemo(() => dealPairs(members.map((m) => m.meta?.pair)), [members]);
  const mine = members.findIndex((m) => m.clientId === clientId);
  const myPair = mine < 0 ? null : pairs[mine];
  const saved = members[mine]?.meta?.pair;
  useEffect(() => {
    if (myPair && saved !== myPair.id) void updateMember({ meta: { pair: myPair.id }, uniqueMetaKey: 'pair' }, true);
  }, [myPair?.id, saved, updateMember]);
  const difficulty = DIFFICULTIES.find((id) => id === lobby?.settings?.difficulty) ?? 'introductory';

  const startRoom = () => {
    if (!lobby) return;
    const people = roomSeats(lobby, lan.here, clientId, SEATS, COMPUTER_NAMES);
    const heroes = dealPairs(people.filter((p) => !p.isAi).map((p) => p.member?.meta?.pair), people.filter((p) => p.isAi).length);
    const seats = people.map(({ name, isAi }, i) => ({ name, isAi, characterIds: [...heroes[i].heroes] }));
    const owners = Object.fromEntries(people.flatMap((p, i) => (p.clientId ? [[String(i), p.clientId]] : [])));
    void lan.startGame(createInitialGame({ seed: resolveGameSeed(''), mode: 'coop', difficulty, playerCount: seats.length, seats }), owners);
  };

  const rules = rulesOpen && <FateRules onClose={() => setRulesOpen(false)} />;

  if (door) {
    const playing = state?.status === 'playing';
    const myPairLabel = myPair ? myPair.heroes.map((h) => CHARACTERS[h].name).join(' & ') : '';
    return (
      <div
        className="fotf-room"
        data-my-pair={myPairLabel ? '' : undefined}
        style={myPairLabel ? ({ '--my-pair': JSON.stringify(myPairLabel) } as React.CSSProperties) : undefined}
      >
        <TableRoom
          lan={lan} gameType="fate-of-the-fellowship" guide={FATE_GUIDE} theme="burgundy" cover={FOTF_ASSETS.hubCover} background={FOTF_ASSETS.playmat}
          initialCode={initialRoomCode} minPlayers={2} maxPlayers={SEATS} computers
          blockedBy={hasFrodo(pairs) || roomBots(lobby) > 0 ? null : NO_FRODO}
          options={(
            <div>
              <span>How hard?</span>
              <select aria-label="How hard?" value={difficulty} onChange={(e) => void lan.updateSettings({ difficulty: e.target.value as DifficultyId })}>
                {DIFFICULTIES.map((id) => <option key={id} value={id}>{DIFFICULTY_CONFIG[id].label}</option>)}
              </select>
              <small>{DIFFICULTY_CONFIG[difficulty].subtitle}</small>
            </div>
          )}
          pick={myPair && (
            <PairPicker
              value={myPair} open={freePairs(pairs.filter((_, i) => i !== mine))}
              takenBy={(pair) => {
                const at = pairs.findIndex((p) => p.heroes.some((h) => pair.heroes.includes(h)));
                if (at < 0) return undefined;
                const owner = members[at]?.name || 'Taken';
                if (pairs[at].id === pair.id) return owner;
                const shared = pair.heroes.filter((h) => pairs[at].heroes.includes(h)).map((h) => CHARACTERS[h].name);
                return `Uses ${shared.join(' & ')} (${owner})`;
              }}
              onPick={(pair) => void updateMember({ meta: { pair }, uniqueMetaKey: 'pair' })}
            />
          )}
          lookOf={(_, i) => ({ image: FOTF_ASSETS.portraits[(pairs[i] ?? pairs[0]).heroes[0]] })}
          seats={state?.players.filter((p) => !p.isAi || p.standIn || playing).map((p) => ({
            id: String(p.index), name: p.name, look: { image: FOTF_ASSETS.portraits[p.characterIds[0]] }, computer: p.isAi && !p.standIn,
          }))}
          onTakeOver={playing ? (id, name) => lan.mutateShared((now) => applyAction(now, { type: 'TAKE_OVER', seat: Number(id), name }), () => true) : undefined}
          onStart={startRoom} onRules={() => setRulesOpen(true)} onWatch={() => setWatching(true)}
        />
        {rules}
      </div>
    );
  }

  if (!state) {
    return (
      <>
        <FateSetup
          choices={choices} onChoose={choose} error={lan.error} unfinished={unfinished}
          onOpenRoom={() => lan.createLobby(generateShortRoomCode(), choices.name)} onJoin={(code) => lan.joinRoom(code, choices.name)}
          onStart={() => setState(createInitialGame(localConfig(choices, resolveGameSeed(choices.seed))))}
          onRules={() => setRulesOpen(true)} onBackHome={onBackHome}
        />
        {rules}
      </>
    );
  }

  return (
    <FateTable
      key={state.seed} state={state} lan={lan} onNewGame={() => { choose(choicesOf(state)); setState(null); }} onBackHome={onBackHome}
      onSit={lan.roomId && !lan.controlledPlayerId ? () => setWatching(false) : undefined}
    />
  );
};
