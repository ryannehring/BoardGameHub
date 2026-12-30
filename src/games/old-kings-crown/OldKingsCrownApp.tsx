import React, { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { useKeptMatch } from '../../hub/keptMatch';
import { generateShortRoomCode } from '../../hub/lanNetwork';
import type { LobbyMember } from '../../hub/lanSync';
import { animalsOf, useOwnAnimal } from '../../hub/partyLobby';
import { resolveGameSeed } from '../../hub/random';
import { atTheDoor, roomSeats, TableRoom } from '../../hub/tableRoom';
import type { GameAppProps } from '../../hub/types';
import { useLanRoom } from '../../hub/useLanRoom';
import { useSeedForOneGame } from '../../hub/useSeedForOneGame';
import { OkcRules } from './components/OkcRules';
import { AI_NAMES, choicesOf, firstChoices, LEVELS, localSeats, OkcSetup, PeoplePicker, type SetupChoices, WILD, YEARS } from './components/OkcSetup';
import { OkcTable } from './components/OkcTable';
import { ASSET_BASE, FACTION_LIST, FACTIONS } from './data';
import { applyOkcAction, createOkcGame } from './engine';
import { OKC_GUIDE } from './guide';
import { badgeLetters } from './tell';
import type { FactionId, OkcState } from './types';
import './oldKingsCrown.css';

/** Where a room keeps the people that somebody has picked. */
const PEOPLE = 'people';
const PEOPLES = FACTION_LIST.map((id) => ({ id, label: FACTIONS[id].name, emoji: '' }));

/** Everybody has the same color in the waiting room as at the table. */
const look = (letters: string, people: FactionId) => ({ badge: letters, color: FACTIONS[people].color });

export const OldKingsCrownApp: React.FC<GameAppProps> = ({ initialRoomCode, onBackHome }) => {
  const [state, setState] = useState<OkcState | null>(null);
  const [choices, setChoices] = useState(firstChoices);
  const [watching, setWatching] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const choose = useCallback((patch: Partial<SetupChoices>) => setChoices((now) => ({ ...now, ...patch })), []);
  const setSeed = useCallback((seed: string) => choose({ seed }), [choose]);

  const lan = useLanRoom<OkcState>({
    gameType: 'old-kings-crown', initialRoomCode, maxPlayers: 4, setLocalState: setState, onStateSync: (synced) => setState(synced), coverForHost: true,
  });
  useSeedForOneGame(state, lan.roomId, setSeed);
  const unfinished = useKeptMatch('old-kings-crown', lan.roomId ? null : state, { over: state?.phase === 'game_over', goOn: setState, theme: 'temple' });

  const door = atTheDoor(lan, Boolean(state), watching);
  // The page before this one may have been scrolled down.
  useLayoutEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }); }, [door, Boolean(state)]);

  const members = lan.phase === 'lobby' ? (lan.lobby?.members ?? []) : [];
  // Whoever came back on another phone is new to the waiting room, and keeps the people of the match before.
  const had = useRef<FactionId | undefined>(undefined);
  had.current = state?.players.find((p) => p.id === lan.controlledPlayerId)?.faction ?? had.current;
  useOwnAnimal(members, lan.clientId, [...PEOPLES].sort((a, b) => Number(b.id === had.current) - Number(a.id === had.current)), PEOPLE, lan.updateMember);

  const settings = lan.lobby?.settings;
  const level = LEVELS.find(({ id }) => id === settings?.level) ?? LEVELS[0];
  const years = YEARS.find(({ id }) => id === Number(settings?.years)) ?? YEARS[1];
  const wild = WILD.find(({ id }) => id === Number(settings?.wild ?? 0)) ?? WILD[0];
  const startRoom = () => {
    if (!lan.lobby) return;
    const people = roomSeats(lan.lobby, lan.here, lan.clientId, 4, AI_NAMES);
    const peoples = animalsOf(people.map(({ member }) => member ?? ({ meta: {} } as LobbyMember)), PEOPLES, PEOPLE);
    const players = people.map(({ name, isAi }, i) => ({ id: `p${i + 1}`, name, faction: peoples[i].id, isAi, aiDifficulty: level.id }));
    const owners = Object.fromEntries(people.flatMap(({ clientId }, i) => (clientId ? [[`p${i + 1}`, clientId]] : [])));
    void lan.startGame(createOkcGame({ players, maxRounds: years.id, wildKingdomCount: wild.id }), owners);
  };

  const rules = rulesOpen && <OkcRules onClose={() => setRulesOpen(false)} />;

  if (door) {
    const playing = Boolean(state) && state!.phase !== 'game_over';
    const picks = animalsOf(members, PEOPLES, PEOPLE);
    const mine = members.findIndex((m) => m.clientId === lan.clientId);
    const pick = <T extends string | number>(name: string, label: string, options: readonly { id: T; label: string; text: string }[], value: { id: T; text: string }) => (
      <div>
        <span>{label}</span>
        <select aria-label={label} value={value.id} onChange={(e) => void lan.updateSettings({ [name]: e.target.value })}>
          {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </select>
        <small>{value.text}</small>
      </div>
    );
    const memberLetters = badgeLetters(members.map((m) => m.name.trim() || 'Player'));
    const seatLetters = state ? badgeLetters(state.players.map((p) => p.name)) : [];
    return (
      <>
        <div className="okc-room">
          <TableRoom
            lan={lan} gameType="old-kings-crown" guide={OKC_GUIDE} theme="temple" cover={`${ASSET_BASE}/cover.webp`} background={`${ASSET_BASE}/bg-tabletop.webp`}
            initialCode={initialRoomCode} minPlayers={2} maxPlayers={4} computers
            options={(
              <>
                {Boolean(Number(settings?.bots ?? 0)) && pick('level', 'How good is the computer?', LEVELS, level)}
                {pick('years', 'How long?', YEARS, years)}
                {pick('wild', 'Wild cards', WILD, wild)}
              </>
            )}
            pick={mine >= 0 && (
              <PeoplePicker
                value={picks[mine].id}
                takenBy={Object.fromEntries(members.flatMap((m) => (m.clientId !== lan.clientId && m.meta?.[PEOPLE] ? [[m.meta[PEOPLE], m.name.trim() || 'Somebody']] : [])))}
                onPick={(id) => void lan.updateMember({ meta: { [PEOPLE]: id }, uniqueMetaKey: PEOPLE })}
              />
            )}
            seats={state?.players.filter((p) => !p.isAi || p.standIn || playing).map((p) => ({
              id: p.id, name: p.name, look: look(seatLetters[state.players.indexOf(p)], p.faction), computer: p.isAi && !p.standIn,
            }))}
            lookOf={(m, i) => {
              const idx = members.findIndex((x) => x.clientId === m.clientId);
              return look(memberLetters[idx] ?? (m.name.trim().slice(0, 2).toUpperCase() || '?'), (picks[idx] ?? PEOPLES[i % 4]).id);
            }}
            onTakeOver={playing ? (playerId, name) => lan.mutateShared((now) => applyOkcAction(now, { type: 'TAKE_OVER', playerId, name }), () => true) : undefined}
            onStart={startRoom} onRules={() => setRulesOpen(true)} onWatch={() => setWatching(true)}
          />
        </div>
        {rules}
      </>
    );
  }

  if (!state) {
    return (
      <>
        <OkcSetup
          choices={choices} onChoose={choose} error={lan.error} unfinished={unfinished}
          onOpenRoom={() => lan.createLobby(generateShortRoomCode(), choices.name)} onJoin={(code) => lan.joinRoom(code, choices.name)}
          onStart={() => setState(createOkcGame({ players: localSeats(choices), maxRounds: choices.years, wildKingdomCount: choices.wild, seed: resolveGameSeed(choices.seed) }))}
          onRules={() => setRulesOpen(true)} onBackHome={onBackHome}
        />
        {rules}
      </>
    );
  }

  return (
    <OkcTable
      key={state.seed} state={state} lan={lan} onNewGame={() => { choose(choicesOf(state)); setState(null); }} onBackHome={onBackHome}
      onSit={lan.roomId && !lan.controlledPlayerId ? () => setWatching(false) : undefined}
    />
  );
};
