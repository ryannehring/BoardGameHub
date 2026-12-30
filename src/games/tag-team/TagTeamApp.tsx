import React, { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { useKeptMatch } from '../../hub/keptMatch';
import { generateShortRoomCode } from '../../hub/lanNetwork';
import { resolveGameSeed } from '../../hub/random';
import { atTheDoor, roomBots, roomSeats, TableRoom } from '../../hub/tableRoom';
import type { GameAppProps } from '../../hub/types';
import { useLanRoom } from '../../hub/useLanRoom';
import { useSeedForOneGame } from '../../hub/useSeedForOneGame';
import { choicesOf, firstChoices, LegacySwitch, startHere, TagTeamSetup, type SetupChoices } from './components/TagTeamSetup';
import { TeamPicker } from './components/TeamPicker';
import { FIGHTERS } from './fighters';
import { TAG_TEAM_GUIDE } from './guide';
import { TagTeamHelpCard, type HelpTarget } from './TagTeamHelpCard';
import { TagTeamTable } from './TagTeamTable';
import { createTagTeamGame, takeOverSeat } from './tagTeamEngine';
import type { FighterId, TagTeamState } from './types';
import { AI_NAMES, freeTeam, type Team } from './viewHelpers';
import './tagTeamTheme.css';

/** In the waiting room and in front of a running match, everybody is their first fighter. */
const look = (id: string | undefined) => ({ image: FIGHTERS[id as FighterId]?.portraitUrl, color: FIGHTERS[id as FighterId]?.color });

export const TagTeamApp: React.FC<GameAppProps> = ({ initialRoomCode, onBackHome }) => {
  const [state, setState] = useState<TagTeamState | null>(null);
  const [choices, setChoices] = useState(firstChoices);
  const [watching, setWatching] = useState(false);
  const [help, setHelp] = useState<HelpTarget | null>(null);
  const choose = useCallback((patch: Partial<SetupChoices>) => setChoices((now) => ({ ...now, ...patch })), []);
  const setSeed = useCallback((seed: string) => choose({ seed }), [choose]);

  const lan = useLanRoom<TagTeamState>({
    gameType: 'tag-team', initialRoomCode, maxPlayers: 2, setLocalState: setState, onStateSync: (synced) => setState(synced), coverForHost: true,
  });
  useSeedForOneGame(state, lan.roomId, setSeed);
  const over = state !== null && state.winnerIndex !== null;
  const unfinished = useKeptMatch('tag-team', lan.roomId ? null : state, { over, goOn: setState, theme: 'arena' });

  const door = atTheDoor(lan, Boolean(state), watching);
  // The page before this one may have been scrolled down.
  useLayoutEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }); }, [door, Boolean(state)]);

  // Track if this device held a seat that was reassigned to another client during a live match.
  const [heldSeat, setHeldSeat] = useState<{ roomId: string; seatId: string; name: string } | null>(null);
  useEffect(() => {
    if (!lan.roomId || lan.phase !== 'playing' || !state || watching) {
      if (heldSeat !== null) setHeldSeat(null);
      return;
    }
    if (lan.controlledPlayerId) {
      const name = state.players.find((p) => p.id === lan.controlledPlayerId)?.name ?? '';
      if (!heldSeat || heldSeat.roomId !== lan.roomId || heldSeat.seatId !== lan.controlledPlayerId || heldSeat.name !== name) {
        setHeldSeat({ roomId: lan.roomId, seatId: lan.controlledPlayerId, name });
      }
    }
  }, [lan.roomId, lan.phase, lan.controlledPlayerId, state, watching, heldSeat]);
  const displacedName = heldSeat && lan.roomId === heldSeat.roomId && lan.phase === 'playing' && !lan.controlledPlayerId && !watching && lan.seatOwners[heldSeat.seatId] !== lan.clientId
    ? heldSeat.name
    : null;

  // ---- The teams in the waiting room ----
  const { lobby, updateMember } = lan;
  const legacy = Boolean(lobby?.settings?.legacy);
  const me = lan.roomId && lan.phase === 'lobby' ? lobby?.members.find((m) => m.clientId === lan.clientId) : undefined;
  const otherPerson = lobby?.members.find((m) => m.clientId !== lan.clientId && m.fighterIds.length > 0);
  const theirs = (otherPerson?.fighterIds ?? []) as FighterId[];
  const theirsKey = theirs.join();
  const mineKey = me?.fighterIds.join() ?? '';
  /** Shown at once, before the room has answered. */
  const [wish, setWish] = useState<Team | null>(null);
  const wishKey = wish?.join() ?? '';
  const myTeam = me && freeTeam(wish ?? me.fighterIds, theirs, legacy);
  const computerTeam = myTeam && freeTeam((lobby?.settings?.computerTeam as string[] | undefined) ?? [], myTeam, legacy);
  const untold = me && myTeam && me.fighterIds.join() !== myTeam.join() ? myTeam.join() : null;
  // Everybody has two fighters from the start. The room has to know them before somebody can be ready.
  useEffect(() => { if (untold) void updateMember({ fighterIds: untold.split(',') }, true); }, [untold, theirsKey, updateMember]);
  // If the rival claims one of our pending picks (or legacy turns off), keep the replacement instead of snapping back later.
  useEffect(() => {
    if (!wish) return;
    if (!me) { setWish(null); return; }
    const resolved = freeTeam(wish, theirs, legacy);
    if (resolved.join() !== wishKey) setWish(resolved);
    else if (mineKey === wishKey) setWish(null);
  }, [wish, wishKey, me, mineKey, theirsKey, legacy]);

  const startRoom = () => {
    if (!lobby) return;
    const seats = roomSeats(lobby, lan.here, lan.clientId, 2, AI_NAMES);
    const first = freeTeam(seats[0].member?.fighterIds ?? [], seats[1].member?.fighterIds ?? [], legacy);
    const second = freeTeam(seats[1].member?.fighterIds ?? (lobby.settings?.computerTeam as string[] | undefined) ?? [], first, legacy);
    const match = createTagTeamGame({
      players: [{ name: seats[0].name, isAi: seats[0].isAi, fighterIds: first }, { name: seats[1].name, isAi: seats[1].isAi, fighterIds: second }],
      seed: resolveGameSeed(''), arthursLegacy: legacy,
    });
    void lan.startGame(match, Object.fromEntries(match.players.flatMap((p, i) => (seats[i].clientId ? [[p.id, seats[i].clientId]] : []))));
  };

  const helpCard = help && <TagTeamHelpCard target={help} onClose={() => setHelp(null)} />;

  if (door) {
    const playing = state !== null && !over;
    return (
      <>
        {displacedName !== null && (
          <p className="tt-displaced-banner" role="alert">
            Your seat{displacedName ? ` (${displacedName})` : ''} was opened on another device. Tap your name below to take it back, or just watch.
          </p>
        )}
        <TableRoom
          lan={lan} gameType="tag-team" guide={TAG_TEAM_GUIDE} theme="arena" cover="/assets/hub/cover_tagteam.webp" background="/assets/tag-team/arena-bg.webp"
          initialCode={initialRoomCode} minPlayers={2} maxPlayers={2} computers
          pick={myTeam && (
            <TeamPicker
              title="Your team" team={myTeam} taken={theirs} takenBy={`In ${otherPerson?.name.trim() || 'the other player'}’s team`} legacy={legacy} onHelp={setHelp}
              onTeam={setWish}
            />
          )}
          options={(
            <>
              {roomBots(lobby) > 0 && !otherPerson && myTeam && computerTeam && (
                <TeamPicker title="The computer’s team" team={computerTeam} taken={myTeam} takenBy="In your team" legacy={legacy} onHelp={setHelp} onTeam={(team) => void lan.updateSettings({ computerTeam: team })} />
              )}
              <LegacySwitch on={legacy} onChange={(on) => void lan.updateSettings({ legacy: on })} />
            </>
          )}
          lookOf={(m) => look(m.fighterIds[0])}
          seats={state?.players.filter((p) => !p.isAi || p.standIn || playing).map((p) => ({ id: p.id, name: p.name, look: look(p.fighters[0].fighterId), computer: p.isAi && !p.standIn }))}
          onTakeOver={playing ? (id, name) => lan.mutateShared((now) => takeOverSeat(now, now.players[0].id === id ? 0 : 1, name), () => true) : undefined}
          onStart={startRoom} onRules={() => setHelp({ kind: 'rules' })} onWatch={() => setWatching(true)}
        />
        {helpCard}
      </>
    );
  }

  if (!state) {
    return (
      <>
        <TagTeamSetup
          choices={choices} onChoose={choose} error={lan.error} unfinished={unfinished} onHelp={setHelp}
          onOpenRoom={() => lan.createLobby(generateShortRoomCode(), choices.name)} onJoin={(code) => lan.joinRoom(code, choices.name)}
          onStart={() => setState(startHere(choices))} onBackHome={onBackHome}
        />
        {helpCard}
      </>
    );
  }

  return (
    <TagTeamTable
      key={state.seed} state={state} lan={lan} onNewGame={() => { choose(choicesOf(state)); setState(null); }} onBackHome={onBackHome}
      onSit={lan.roomId && !lan.controlledPlayerId ? () => setWatching(false) : undefined}
    />
  );
};
