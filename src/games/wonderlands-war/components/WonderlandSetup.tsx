import React, { useState } from 'react';
import { ArrowLeft, Play } from 'lucide-react';
import { generateShortRoomCode } from '../../../hub/lanNetwork';
import { savedPlayerName, savePlayerName } from '../../../hub/partyCoach';
import { animalsOf, Stepper, useOwnAnimal } from '../../../hub/partyLobby';
import { resolveGameSeed } from '../../../hub/random';
import { SeedInputRow } from '../../../hub/SeedControls';
import { GuideButton } from '../../../hub/tableCoach';
import { roomSeats, TableRoom } from '../../../hub/tableRoom';
import type { useLanRoom } from '../../../hub/useLanRoom';
import { NameInput, WaysToPlay, type Way } from '../../../hub/waysToPlay';
import { distinctNames } from '../../../hub/words';
import { COVER_ART, FACTION_FIG_ART, TABLETOP_BG_ART } from '../assets';
import { FACTION_COLOR, FACTION_NAME, FACTION_RULE } from '../data';
import { createGame } from '../engine';
import { WONDERLAND_GUIDE } from '../guide';
import type { FactionId, WonderState } from '../types';
import { FACTIONS } from '../viewHelpers';

type Lan = ReturnType<typeof useLanRoom<WonderState>>;

/** None of the leaders has such a name. */
const COMPUTER_NAMES = ['Dinah', 'Mabel', 'Humphrey', 'Edith'];
const MOST = 5;
const LEADERS = FACTIONS.map((id) => ({ id: id as string, label: FACTION_NAME[id], emoji: '' }));
const LEADER = 'leader';
const nameless = (index: number) => `Player ${index + 1}`;
const lookOf = (faction: FactionId) => ({ image: FACTION_FIG_ART[faction], color: FACTION_COLOR[faction] });

/** Each leader has one ability. What the chosen one can do stands below, in words. */
const LeaderPicker: React.FC<{ value: FactionId; takenBy?: (leader: FactionId) => string | undefined; onPick: (leader: FactionId) => void }> = ({ value, takenBy, onPick }) => (
  <section className="pl-picks ww-leaders">
    <h2>Your leader</h2>
    <div role="group" aria-label="Your leader">
      {FACTIONS.map((id) => {
        const owner = takenBy?.(id);
        return (
          <button key={id} type="button" aria-pressed={id === value} disabled={owner !== undefined} style={{ '--fc': FACTION_COLOR[id] } as React.CSSProperties} aria-label={owner === undefined ? FACTION_NAME[id] : `${FACTION_NAME[id]}: taken by ${owner}`} onClick={() => onPick(id)}>
            <img src={FACTION_FIG_ART[id]} alt="" />
            <span>{owner ?? FACTION_NAME[id]}</span>
          </button>
        );
      })}
    </div>
    <p><b>{FACTION_NAME[value]}:</b> {FACTION_RULE[value]}</p>
  </section>
);

/** The waiting room, and "Who are you?" for whoever opens a running match. */
export const WonderlandRoom: React.FC<{ lan: Lan; initialCode: string | null; state: WonderState | null; onRules: () => void; onWatch: () => void; onTakeOver: (id: string, name: string) => void }> = ({
  lan, initialCode, state, onRules, onWatch, onTakeOver,
}) => {
  const { lobby, clientId } = lan;
  const members = lobby?.members ?? [];
  useOwnAnimal(lan.phase === 'lobby' ? members : [], clientId, LEADERS, LEADER, lan.updateMember);
  const leaders = animalsOf(members, LEADERS, LEADER).map(({ id }) => id as FactionId);
  const mine = leaders[members.findIndex((member) => member.clientId === clientId)] ?? 'alice';
  const playing = Boolean(state && state.phase !== 'game-over');

  const start = () => {
    if (!lobby) return;
    const people = roomSeats(lobby, lan.here, clientId, MOST, COMPUTER_NAMES);
    const chosen = animalsOf(people.flatMap(({ member }) => member ?? []), LEADERS, LEADER).map(({ id }) => id as FactionId);
    const free = FACTIONS.filter((id) => !chosen.includes(id));
    const game = createGame({ players: people.map(({ name, isAi }, i) => ({ name, ai: isAi, faction: chosen[i] ?? free.shift()! })), seed: resolveGameSeed('') });
    void lan.startGame(game, Object.fromEntries(people.flatMap((person, i) => (person.clientId ? [[String(i), person.clientId]] : []))));
  };

  return (
    <TableRoom
      lan={lan} gameType="wonderlands-war" guide={WONDERLAND_GUIDE} theme="wonderland" cover={COVER_ART} background={TABLETOP_BG_ART}
      initialCode={initialCode} minPlayers={2} maxPlayers={MOST} computers
      pick={(
        <LeaderPicker
          value={mine} takenBy={(id) => members.find((member) => member.clientId !== clientId && member.meta?.[LEADER] === id)?.name}
          onPick={(id) => void lan.updateMember({ meta: { [LEADER]: id }, uniqueMetaKey: LEADER })}
        />
      )}
      lookOf={(member, i) => lookOf(leaders[members.findIndex((other) => other.clientId === member.clientId)] ?? FACTIONS[i % MOST])}
      seats={state?.players.filter((player) => !player.ai || player.standIn || playing).map((player) => ({ id: String(player.id), name: player.name, look: lookOf(player.faction), computer: player.ai && !player.standIn }))}
      onTakeOver={playing ? onTakeOver : undefined} onStart={start} onRules={onRules} onWatch={onWatch}
    />
  );
};

export interface SetupChoices {
  way: Way;
  name: string;
  leader: FactionId;
  /** Computer players, beside you or beside all the people at this device. */
  computers: number;
  /** Everybody who shares this device. */
  people: string[];
  seed: string;
}

export const firstChoices = (): SetupChoices => ({ way: 'friends', name: savedPlayerName(), leader: 'alice', computers: 2, people: ['', ''], seed: '' });

/** For another game with the same people. The page may have been reloaded since they typed their names. */
export function choicesOf({ players }: WonderState): Partial<SetupChoices> {
  const people = players.filter((player) => !player.ai || player.standIn);
  return people.length > 1
    ? { way: 'device', people: people.map((player, i) => (player.name === nameless(i) ? '' : player.name)), computers: players.length - people.length }
    : { way: 'computer', leader: people[0]?.faction ?? 'alice', computers: players.length - 1 };
}

function newGame({ way, name, leader, computers, people, seed }: SetupChoices): WonderState {
  const names = way === 'device' ? people.map((person, i) => person.trim() || nameless(i)) : [name.trim() || 'You'];
  const extra = way === 'device' ? Math.min(computers, MOST - people.length) : computers;
  const factions = way === 'device' ? FACTIONS : [leader, ...FACTIONS.filter((id) => id !== leader)];
  return createGame({
    players: distinctNames([...names, ...COMPUTER_NAMES.slice(0, extra)]).map((player, i) => ({ name: player, faction: factions[i], ai: i >= names.length })),
    seed: resolveGameSeed(seed),
  });
}

/** The first page: with whom, and on what? */
export const WonderlandSetup: React.FC<{
  lan: Lan;
  choices: SetupChoices;
  onChoose: (patch: Partial<SetupChoices>) => void;
  /** A match on this device that can go on. */
  unfinished: React.ReactNode;
  onStart: (game: WonderState) => void;
  onRules: () => void;
  onBackHome: () => void;
}> = ({ lan, choices, onChoose, unfinished, onStart, onRules, onBackHome }) => {
  const { way, name, leader, people, computers } = choices;
  const [problem, setProblem] = useState<string | null>(null);
  const error = lan.error ?? problem;
  const free = way === 'device' ? MOST - people.length : MOST - 1;
  const start = () => {
    try {
      onStart(newGame(choices));
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'This did not work. Please try again.');
    }
  };
  return (
    <div className="ww-setup" style={{ backgroundImage: `linear-gradient(#0d1a16cc, #0b1512f2), url(${TABLETOP_BG_ART})` }}>
      <div>
        <header className="tc-theme" data-theme="wonderland">
          <button type="button" className="ww-btn" onClick={onBackHome}><ArrowLeft /> <span>All games</span></button>
          <GuideButton guide={WONDERLAND_GUIDE} onRules={onRules} />
        </header>
        <div className="ww-hero">
          <img src={COVER_ART} alt="" />
          <div>
            <h1>Wonderland’s War</h1>
            <p>Take tea with the Hatter, gather an army, and dare to reach into your bag once more. 2 to 5 players, about an hour.</p>
          </div>
        </div>
        {error && <p className="ww-error" role="alert">{error}</p>}
        {unfinished}
        <WaysToPlay
          gameType="wonderlands-war" theme="wonderland" ways={['friends', 'computer', 'device']} way={way} onWay={(next) => onChoose({ way: next })} name={name} onName={(next) => onChoose({ name: next })}
          onOpen={() => lan.createLobby(generateShortRoomCode(), name)} onJoin={(code) => lan.joinRoom(code, name)} computersInRooms
        >
          <section className="wp-card ww-local">
            {way === 'device' ? (
              <>
                <div className="ww-row"><span>How many of you?</span><Stepper value={people.length} min={2} max={MOST} label="players" onChange={(n) => onChoose({ people: Array.from({ length: n }, (_, i) => people[i] ?? '') })} /></div>
                {people.map((person, i) => (
                  <div key={i} className="ww-name">
                    <img src={FACTION_FIG_ART[FACTIONS[i]]} alt="" />
                    <NameInput label={`${nameless(i)}, ${FACTION_NAME[FACTIONS[i]]}`} value={person} onChange={(next) => onChoose({ people: people.map((old, at) => (at === i ? next : old)) })} />
                  </div>
                ))}
              </>
            ) : (
              <>
                <NameInput label="Your name" value={name} onChange={(next) => { onChoose({ name: next }); savePlayerName(next); }} />
                <LeaderPicker value={leader} onPick={(next) => onChoose({ leader: next })} />
              </>
            )}
            {free > 0 && (
              <div className="ww-row">
                <span>Computer players</span>
                <Stepper value={Math.min(way === 'device' ? computers : Math.max(1, computers), free)} min={way === 'device' ? 0 : 1} max={free} label="computer players" onChange={(n) => onChoose({ computers: n })} />
              </div>
            )}
            <button type="button" className="wp-go" onClick={start}><Play size={19} aria-hidden="true" /> Start the game</button>
            <details><summary>Play the same cups and chips again</summary><SeedInputRow value={choices.seed} onChange={(seed) => onChoose({ seed })} /></details>
          </section>
        </WaysToPlay>
      </div>
    </div>
  );
};
