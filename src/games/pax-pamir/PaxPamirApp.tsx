import React, { useCallback, useLayoutEffect, useState } from 'react';
import { useKeptMatch } from '../../hub/keptMatch';
import { generateShortRoomCode } from '../../hub/lanNetwork';
import type { LobbyMember } from '../../hub/lanSync';
import { resolveGameSeed } from '../../hub/random';
import { atTheDoor, roomSeats, TableRoom } from '../../hub/tableRoom';
import type { GameAppProps } from '../../hub/types';
import { useLanRoom } from '../../hub/useLanRoom';
import { useSeedForOneGame } from '../../hub/useSeedForOneGame';
import { choicesOf, COMPUTER_NAMES, FIRST_SIDE, firstChoices, FirstPage, localSeats, SIDE_NOTE, sideOf, SidePick, WAKHAN_SEAT, WAKHAN_WORDS, type Choices } from './components/FirstPage';
import { RulesWindow } from './components/Windows';
import { PAMIR_ASSETS } from './data';
import { apply, createGame } from './engine';
import { PAMIR_GUIDE } from './guide';
import { PamirTable } from './PamirTable';
import { PAX_PAMIR_CUTOUT_ASSETS } from './paxPamirCutoutAssets';
import type { PamirState } from './types';
import { SEAT_COLORS } from './viewHelpers';
import './pamir.css';

const MOST_PLAYERS = 5;
/** Wakhan plays against one or two others. */
const MOST_WITH_WAKHAN = 2;

/** Everybody has the same color in the waiting room as at the table. */
const look = (name: string, seat: number) => ({ badge: name.trim().slice(0, 2).toUpperCase() || '?', color: SEAT_COLORS[seat % SEAT_COLORS.length]! });

export const PaxPamirApp: React.FC<GameAppProps> = ({ initialRoomCode, onBackHome }) => {
  const [game, setGame] = useState<PamirState | null>(null);
  const [choices, setChoices] = useState(firstChoices);
  const [watching, setWatching] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const choose = useCallback((patch: Partial<Choices>) => setChoices((now) => ({ ...now, ...patch })), []);
  const setSeed = useCallback((seed: string) => choose({ seed }), [choose]);

  const lan = useLanRoom<PamirState>({
    gameType: 'pax-pamir', initialRoomCode, maxPlayers: MOST_PLAYERS, setLocalState: setGame, onStateSync: (synced) => setGame(synced), coverForHost: true,
  });
  useSeedForOneGame(game, lan.roomId, setSeed);
  const unfinished = useKeptMatch('pax-pamir', lan.roomId ? null : game, { over: Boolean(game?.over), goOn: setGame, theme: 'burgundy' });

  const door = atTheDoor(lan, Boolean(game), watching);
  // The page before this one may have been scrolled down.
  useLayoutEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }); }, [door, Boolean(game)]);

  const rules = rulesOpen && <RulesWindow onClose={() => setRulesOpen(false)} />;

  if (door) {
    const { lobby } = lan;
    const seats = lobby ? roomSeats(lobby, lan.here, lan.clientId, MOST_PLAYERS, COMPUTER_NAMES) : [];
    const asked = lobby?.settings?.wakhan === true;
    const wakhan = asked && seats.length <= MOST_WITH_WAKHAN;
    const sideFor = (member: LobbyMember | null, i: number) => sideOf(member?.meta?.side, i);
    const mine = seats.findIndex(({ clientId }) => clientId === lan.clientId);
    const startRoom = () => {
      const names = [...seats.map(({ name, isAi, member }, i) => ({ name, ai: isAi, loyalty: sideFor(member, i) })), ...(wakhan ? [WAKHAN_SEAT] : [])];
      const owners = Object.fromEntries(seats.flatMap(({ clientId }, i) => (clientId ? [[String(i), clientId]] : [])));
      void lan.startGame(createGame({ players: names, seed: resolveGameSeed('') }), owners);
    };
    const playing = Boolean(game && !game.over);
    return (
      <>
        <TableRoom
          lan={lan} gameType="pax-pamir" guide={PAMIR_GUIDE} theme="burgundy" cover={PAMIR_ASSETS.cover} background={PAX_PAMIR_CUTOUT_ASSETS.tabletopBg}
          initialCode={initialRoomCode} minPlayers={wakhan ? 1 : 2} maxPlayers={MOST_PLAYERS} computers
          options={(
            <div>
              <span>Does Wakhan play too?</span>
              <select
                aria-label="Does Wakhan play too?" value={wakhan ? 'yes' : 'no'} disabled={seats.length > MOST_WITH_WAKHAN}
                onChange={(e) => void lan.updateSettings({ wakhan: e.target.value === 'yes' })}
              >
                <option value="no">No</option>
                <option value="yes">Yes</option>
              </select>
              <small>{seats.length > MOST_WITH_WAKHAN ? 'She stays away this time: she plays against one or two others only.' : wakhan ? 'Wakhan joins you as one more player. She has rules and cards of her own, and backs all three sides at once.' : WAKHAN_WORDS}</small>
            </div>
          )}
          pick={mine >= 0 && (
            <section className="pl-picks pp-pick">
              <h2>{FIRST_SIDE}</h2>
              <SidePick label={FIRST_SIDE} value={sideFor(seats[mine]!.member, mine)} onPick={(side) => void lan.updateMember({ meta: { side } })} />
              <p>{SIDE_NOTE}</p>
              {wakhan && <p className="pp-wk-note"><b>Wakhan plays too.</b> She joins as one more player ({seats.length + 1} players total).</p>}
            </section>
          )}
          seats={game?.players.filter((person) => !person.wakhan && (!person.ai || person.standIn || playing)).map(({ id, name, ai, standIn }) => ({
            id: String(id), name, look: look(name, id), computer: ai && !standIn,
          }))}
          lookOf={(member, i) => look(member.name, i)}
          onTakeOver={playing ? (id, name) => lan.mutateShared((now) => apply(now, { type: 'take-over', seat: Number(id), name }), () => true) : undefined}
          onStart={startRoom} onRules={() => setRulesOpen(true)} onWatch={() => setWatching(true)}
        />
        {rules}
      </>
    );
  }

  if (!game) {
    return (
      <>
        <FirstPage
          choices={choices} onChoose={choose} error={lan.error} unfinished={unfinished}
          onOpenRoom={() => lan.createLobby(generateShortRoomCode(), choices.name)} onJoin={(code) => lan.joinRoom(code, choices.name)}
          onStart={() => setGame(createGame({ players: localSeats(choices), seed: resolveGameSeed(choices.seed) }))}
          onRules={() => setRulesOpen(true)} onBackHome={onBackHome}
        />
        {rules}
      </>
    );
  }

  return (
    <PamirTable
      key={game.seed} game={game} lan={lan} onNewGame={() => { choose(choicesOf(game)); setGame(null); }} onBackHome={onBackHome}
      onSit={lan.roomId && !lan.controlledPlayerId ? () => setWatching(false) : undefined}
    />
  );
};
