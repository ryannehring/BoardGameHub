import React, { useCallback, useLayoutEffect, useState } from 'react';
import { useKeptMatch } from '../../hub/keptMatch';
import { generateShortRoomCode } from '../../hub/lanNetwork';
import { withoutGhosts } from '../../hub/partyLobby';
import { resolveGameSeed } from '../../hub/random';
import { AskFirst } from '../../hub/tableCoach';
import { atTheDoor, roomBots, roomSeats, TableRoom } from '../../hub/tableRoom';
import type { GameAppProps } from '../../hub/types';
import { useLanRoom } from '../../hub/useLanRoom';
import { useSeedForOneGame } from '../../hub/useSeedForOneGame';
import { distinctNames, listNames } from '../../hub/words';
import { ALL_ANIMALS, ANIMAL_META, CASCADIA_ASSETS } from './assets';
import { CascadiaRules } from './CascadiaHelpCard';
import { AI_NAMES, CascadiaSetup, choicesOf, firstChoices, LEVELS, localSeats, type SetupChoices } from './CascadiaSetup';
import { CascadiaTable } from './CascadiaTable';
import { CASCADIA_SEAT_COLORS, getScoringCard } from './data';
import { applyCascadiaAction, createCascadiaGame } from './engine';
import { CASCADIA_GUIDE } from './guide';
import { SCORING_MODES } from './tell';
import type { Animal, CascadiaState, ScoringVariant } from './types';
import './cascadia.css';

const ROOM_SCORING_MODES = [...SCORING_MODES, { id: 'custom' as const, label: 'Choose yourself', text: 'Pick a goal card for every animal.' }];
const CUSTOM_VARIANTS: readonly ScoringVariant[] = ['A', 'B', 'C', 'D', 'intermediate'];

/** Everybody has the same color in the waiting room as at the table. */
const look = (name: string, color: string) => ({ badge: name.trim().slice(0, 2).toUpperCase() || '?', color });

export const CascadiaApp: React.FC<GameAppProps> = ({ initialRoomCode, onBackHome }) => {
  const [state, setState] = useState<CascadiaState | null>(null);
  const [choices, setChoices] = useState(firstChoices);
  const [watching, setWatching] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [askAway, setAskAway] = useState(false);
  const choose = useCallback((patch: Partial<SetupChoices>) => setChoices((now) => ({ ...now, ...patch })), []);
  const setSeed = useCallback((seed: string) => choose({ seed }), [choose]);

  const lan = useLanRoom<CascadiaState>({
    gameType: 'cascadia', initialRoomCode, maxPlayers: 4, setLocalState: setState, onStateSync: (synced) => setState(synced), coverForHost: true,
  });
  useSeedForOneGame(state, lan.roomId, setSeed);
  const unfinished = useKeptMatch('cascadia', lan.roomId ? null : state, { over: state?.phase === 'finished', goOn: setState, theme: 'forest' });

  const door = atTheDoor(lan, Boolean(state), watching);
  // The page before this one may have been scrolled down.
  useLayoutEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }); }, [door, Boolean(state)]);

  const settings = lan.lobby?.settings;
  const goals = ROOM_SCORING_MODES.find(({ id }) => id === settings?.scoring) ?? ROOM_SCORING_MODES[0];
  const level = LEVELS.find(({ id }) => id === settings?.level) ?? LEVELS[0];
  const roomCards = Object.fromEntries(ALL_ANIMALS.map((a) => {
    const raw = settings?.[`card_${a}`];
    return [a, CUSTOM_VARIANTS.includes(raw as ScoringVariant) ? (raw as ScoringVariant) : 'A'];
  })) as Record<Animal, ScoringVariant>;
  const lobbyPeople = lan.lobby ? withoutGhosts(lan.lobby, lan.here, lan.clientId).members : [];
  const awayGuests = lan.here ? lobbyPeople.filter((m) => m.clientId !== lan.clientId && !lan.here!.includes(m.clientId)) : [];
  const presentPeople = lan.here ? lobbyPeople.filter((m) => m.clientId === lan.clientId || lan.here!.includes(m.clientId)) : lobbyPeople;
  const presentTotal = Math.min(4, presentPeople.length + Math.min(roomBots(lan.lobby), Math.max(0, 4 - presentPeople.length)));

  const startRoom = (skipAway = false) => {
    if (!lan.lobby) return;
    setAskAway(false);
    const people = skipAway && lan.here
      ? (() => {
          const kept = presentPeople.slice(0, 4);
          const bots = Math.min(roomBots(lan.lobby), 4 - kept.length);
          const names = distinctNames([...kept.map((m, i) => m.name.trim() || `Player ${i + 1}`), ...Array.from({ length: bots }, (_, i) => AI_NAMES[i % AI_NAMES.length])]);
          return names.map((name, i) => ({ name, isAi: i >= kept.length, clientId: kept[i]?.clientId ?? null, member: kept[i] ?? null }));
        })()
      : roomSeats(lan.lobby, lan.here, lan.clientId, 4, AI_NAMES);
    const seats = people.map(({ name, isAi }, i) => ({ id: `p${i}`, name, color: CASCADIA_SEAT_COLORS[i], isAi, aiDifficulty: level.id }));
    const owners = Object.fromEntries(people.flatMap(({ clientId }, i) => (clientId ? [[`p${i}`, clientId]] : [])));
    void lan.startGame(createCascadiaGame(seats, resolveGameSeed(''), goals.id, goals.id === 'custom' ? roomCards : undefined), owners);
  };

  const onStartClick = () => {
    if (awayGuests.length > 0 && presentTotal >= 2) setAskAway(true);
    else startRoom(false);
  };

  const rules = rulesOpen && <CascadiaRules onClose={() => setRulesOpen(false)} />;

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
    const awayNames = listNames(awayGuests.map((m) => m.name));
    const blockedBy = awayGuests.length > 0 && presentTotal < 2
      ? `${awayNames} ${awayGuests.length === 1 ? 'is' : 'are'} away. Wait, remove ${awayGuests.length === 1 ? 'them' : 'them'}, or add a computer player`
      : null;
    return (
      <>
        <TableRoom
          lan={lan} gameType="cascadia" guide={CASCADIA_GUIDE} theme="forest" cover={CASCADIA_ASSETS.cover} background={CASCADIA_ASSETS.tabletop}
          initialCode={initialRoomCode} minPlayers={2} maxPlayers={4} computers blockedBy={blockedBy}
          options={(
            <>
              {Boolean(settings?.bots) && pick('level', 'How good is the computer?', LEVELS, level)}
              {pick('scoring', 'What brings points?', ROOM_SCORING_MODES, goals)}
              {goals.id === 'custom' && (
                <ul className="cas-room-goals">
                  {ALL_ANIMALS.map((animal) => {
                    const card = getScoringCard(animal, roomCards[animal]);
                    return (
                      <li key={animal}>
                        <label>
                          <span>{ANIMAL_META[animal].label}</span>
                          <select aria-label={`${ANIMAL_META[animal].label} goal card`} value={roomCards[animal]} onChange={(e) => void lan.updateSettings({ [`card_${animal}`]: e.target.value })}>
                            {CUSTOM_VARIANTS.map((v) => <option key={v} value={v}>{v === 'intermediate' ? 'Star card' : `Card ${v}`}</option>)}
                          </select>
                        </label>
                        <small>{card.wish}</small>
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}
          seats={state?.players.filter((p) => !p.isAi || p.standIn || playing).map((p) => ({
            id: p.id, name: p.standIn ? `${p.name} (computer)` : p.name, look: look(p.name, p.color), computer: p.isAi && !p.standIn,
          }))}
          lookOf={(m, i) => look(m.name, CASCADIA_SEAT_COLORS[i % CASCADIA_SEAT_COLORS.length])}
          onTakeOver={playing ? (playerId, name) => lan.mutateShared((now) => applyCascadiaAction(now, { type: 'take-over', playerId, name }), () => true) : undefined}
          onStart={onStartClick} onRules={() => setRulesOpen(true)} onWatch={() => setWatching(true)}
        />
        {askAway && awayGuests.length > 0 && (
          <AskFirst
            title={`${awayNames} ${awayGuests.length === 1 ? 'is' : 'are'} away`}
            yes={`Start without ${awayNames}`} no="Wait for them" theme="forest"
            onNo={() => setAskAway(false)} onYes={() => startRoom(true)}
          >
            {awayGuests.length === 1 ? 'Their phone is closed or asleep.' : 'Their phones are closed or asleep.'} Start without them so the first turn does not wait?
          </AskFirst>
        )}
        {rules}
      </>
    );
  }

  if (!state) {
    return (
      <>
        <CascadiaSetup
          choices={choices} onChoose={choose} error={lan.error} unfinished={unfinished}
          onOpenRoom={() => lan.createLobby(generateShortRoomCode(), choices.name)} onJoin={(code) => lan.joinRoom(code, choices.name)}
          onStart={() => setState(createCascadiaGame(localSeats(choices), resolveGameSeed(choices.seed), choices.scoring, choices.cards))}
          onRules={() => setRulesOpen(true)} onBackHome={onBackHome}
        />
        {rules}
      </>
    );
  }

  return (
    <CascadiaTable
      key={state.seed} state={state} lan={lan} onNewGame={() => { choose(choicesOf(state)); setState(null); }} onBackHome={onBackHome}
      onSit={lan.roomId && !lan.controlledPlayerId ? () => setWatching(false) : undefined}
    />
  );
};
