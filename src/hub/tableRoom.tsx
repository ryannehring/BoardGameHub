import React, { useEffect } from 'react';
import { Check } from 'lucide-react';
import type { GameMenuTheme } from './GameMenu';
import type { GameType, LobbyMember, LobbyState } from './lanSync';
import { savedPlayerName } from './partyCoach';
import { ASKS_TO_START, Looking, PartyLobby, SeatClaim, Stepper, withoutGhosts, type PartyLook } from './partyLobby';
import type { GameGuide } from './tableCoach';
import { useAwaySeats } from './useAwaySeats';
import type { useLanRoom } from './useLanRoom';
import { distinctNames, listNames } from './words';
import './gameMenu.css';
import './tableCoach.css';

/*
 * The way into an online board game, the same in every game: "Getting you into the room", a waiting
 * room that asks for a name and teaches the game, and "Who are you?" for whoever opens a running one.
 */

type Lan = ReturnType<typeof useLanRoom<never>>;
export type RoomLan = Pick<Lan, 'roomId' | 'phase' | 'lobby' | 'clientId' | 'error' | 'here' | 'hostGone' | 'looking' | 'seatOwners' | 'controlledPlayerId'
  | 'updateMember' | 'updateSettings' | 'kickMember' | 'joinRoom' | 'claimSeat' | 'leaveRoom' | 'playAgain' | 'reopenLobby'>;

export interface RoomSeat { name: string; isAi: boolean; /** null for a computer player */ clientId: string | null; member: LobbyMember | null }

/** How many computer players the host has added to this room. */
export const roomBots = (lobby: LobbyState | null): number => Number(lobby?.settings?.bots ?? 0) || 0;

/** Who sits at the table when it starts: the people first, each with a name of their own, then the computer players. */
export function roomSeats(lobby: LobbyState, here: readonly string[] | null, me: string, max: number, botNames: readonly string[]): RoomSeat[] {
  const people = withoutGhosts(lobby, here, me).members.slice(0, max);
  const bots = Math.min(roomBots(lobby), max - people.length);
  const names = distinctNames([...people.map((m, i) => m.name.trim() || `Player ${i + 1}`), ...Array.from({ length: bots }, (_, i) => botNames[i % botNames.length])]);
  return names.map((name, i) => ({ name, isAi: i >= people.length, clientId: people[i]?.clientId ?? null, member: people[i] ?? null }));
}

export interface TableRoomProps {
  lan: RoomLan;
  gameType: GameType;
  guide: GameGuide;
  theme?: GameMenuTheme;
  cover: string;
  /** The picture behind everything, usually the game's own table. */
  background?: string;
  initialCode: string | null;
  minPlayers: number;
  maxPlayers: number;
  /** Leave it out in games without computer players in rooms. */
  computers?: boolean;
  /** A reason the game cannot start yet, beyond the number of players. */
  blockedBy?: string | null;
  /** What the host decides. Keep it in the room's settings, so that somebody else can start as well. */
  options?: React.ReactNode;
  /** What every player chooses, such as a faction. Keep it in `member.meta`. */
  pick?: React.ReactNode;
  lookOf?: (member: LobbyMember, index: number) => PartyLook;
  /** The seats of a running match, with the computer players marked. */
  seats?: readonly { id: string; name: string; look?: PartyLook; computer?: boolean }[];
  /** Somebody came late and takes over from a computer player: the seat is a person's from now on, with this name. */
  onTakeOver?: (id: string, name: string) => void;
  onStart: () => void;
  onRules?: () => void;
}

const COLORS = ['#c0524a', '#2f7fb8', '#3f8f5f', '#9a6bc4', '#c78a2c', '#4c8c94'];
const initials = (name: string, index: number): PartyLook => ({ badge: name.trim().slice(0, 2).toUpperCase() || '?', color: COLORS[index % COLORS.length] });

/** True while this device belongs in front of <TableRoom> and not at the table. A TV never does. */
export const atTheDoor = (lan: Pick<RoomLan, 'roomId' | 'phase' | 'looking' | 'controlledPlayerId'>, playing: boolean, watching = false): boolean =>
  lan.roomId ? lan.phase === 'lobby' || !playing || (!lan.controlledPlayerId && !watching) : lan.looking;

export const TableRoom: React.FC<TableRoomProps & { onWatch?: () => void }> = ({
  lan, gameType, guide, theme, cover, background, initialCode, minPlayers, maxPlayers, computers, blockedBy, options, pick, lookOf, seats, onTakeOver, onStart, onRules, onWatch,
}) => {
  const { lobby } = lan;
  const people = lobby ? withoutGhosts(lobby, lan.here, lan.clientId).members.length : 0;
  const bots = computers ? Math.min(roomBots(lobby), maxPlayers - people) : 0;
  let page: React.ReactNode = null;
  if (!lan.roomId) {
    page = <Looking code={initialCode ?? ''} cover={cover} gameName={guide.name} onStop={() => window.location.assign(`/?game=${gameType}`)} />;
  } else if (lan.phase === 'lobby' && lobby) {
    const shown = withoutGhosts(lobby, lan.here, lan.clientId);
    page = (
      <PartyLobby
        gameType={gameType} gameName={guide.name} roomId={lan.roomId} lobby={shown} here={lan.here} clientId={lan.clientId} error={lan.error}
        minPlayers={minPlayers} hostGone={lan.hostGone} bots={computers ? bots : null} howTo={guide.cards} blockedBy={people > maxPlayers ? `There is room for ${maxPlayers} players` : blockedBy} pick={pick}
        lookOf={lookOf ?? ((m, i) => initials(m.name, i))}
        options={(computers || options) && (
          <div className="pl-options">
            {computers && (
              <div>
                <span>Computer players</span>
                <Stepper value={bots} min={0} max={Math.max(0, maxPlayers - people)} label="computer players" onChange={(n) => void lan.updateSettings({ bots: n })} />
              </div>
            )}
            {options}
          </div>
        )}
        onName={(name) => void lan.updateMember({ name })} onReady={(ready) => void lan.updateMember({ ready })} onKick={(id) => void lan.kickMember(id)}
        onStart={onStart} onAskStart={lobby.hostAsDisplay ? () => void lan.updateMember({ meta: { [ASKS_TO_START]: String(Date.now()) } }) : undefined} onJoin={() => void lan.joinRoom(lan.roomId!, savedPlayerName())} onRules={onRules} onLeave={() => void lan.leaveRoom()}
      />
    );
  } else if (seats) {
    page = (
      <div className="pl-root">
        {lan.error && <p className="pl-error" role="alert">{lan.error}</p>}
        <SeatClaim
          seats={seats.map((s, i) => ({ ...s, look: s.look ?? initials(s.name, i), taken: Boolean(lan.seatOwners[s.id] && (!lan.here || lan.here.includes(lan.seatOwners[s.id]))) }))}
          onClaim={(id) => void lan.claimSeat(id, true)} onWatch={onWatch} later="Stay on this page, and you can join the next game."
          onTakeOver={onTakeOver && ((id, name) => void lan.claimSeat(id).then((mine) => { if (mine) onTakeOver(id, name); }))}
        />
      </div>
    );
  }
  return <div className="tc-room tc-theme" data-theme={theme} style={background ? { backgroundImage: `linear-gradient(#0a0e16cc, #0a0e16e6), url(${background})` } : undefined}>{page}</div>;
};

/**
 * Under the final result. In a room it brings the same people back to the waiting room, where others can join
 * and choices can change. It opens once everybody who is still here has asked for it, so nobody's result
 * vanishes because somebody else was quicker.
 */
export const NextGame: React.FC<{
  lan: RoomLan;
  seats: readonly { id: string; name: string }[];
  /** Without a room: another game on this device. */
  onLocal: () => void;
  theme?: GameMenuTheme;
  /** On the shared screen, which only tells what the phones can do. */
  tv?: boolean;
}> = ({ lan, seats, onLocal, theme, tv }) => {
  const awake = (id: string) => !lan.here || lan.here.includes(id);
  const again = lan.lobby?.again ?? [];
  // A page that is loaded again is not somebody who has left.
  const away = useAwaySeats(lan.here, lan.seatOwners);
  const people = seats.filter((s) => lan.seatOwners[s.id] && !away.has(s.id));
  const undecided = people.filter((s) => !again.includes(lan.seatOwners[s.id])).map((s) => s.name);
  const asked = again.includes(lan.clientId);
  const isHost = lan.lobby?.hostClientId === lan.clientId;
  // Whoever everybody was waiting for has left: one of the others asks once more.
  const goOn = Boolean(lan.roomId) && asked && undecided.length === 0 && again.find(awake) === lan.clientId;
  const { playAgain } = lan;
  useEffect(() => {
    if (!goOn) return;
    const timer = window.setTimeout(() => void playAgain(), 800);
    return () => window.clearTimeout(timer);
  }, [goOn, playAgain]);

  const reopen = (label: string) => <button type="button" className="pl-btn" onClick={() => void lan.reopenLobby()}>{label}</button>;
  return (
    <div className="tc-next tc-theme" data-theme={theme}>
      {lan.roomId && lan.error && <p className="pl-error" role="alert">{lan.error}</p>}
      <div className="pl-again">
        {!lan.roomId ? <button type="button" className="pl-btn is-go" onClick={onLocal}>Play again</button>
          : tv ? <><p role="status">One more? Tap “Play again” on your phone. {people.length - undecided.length} of {people.length} so far.</p>{isHost && reopen('To the waiting room now')}</>
          : !lan.controlledPlayerId ? <p role="status">Stay here, and you can join the next game.</p>
          : asked ? <><p role="status"><Check size={22} aria-hidden="true" /> {undecided.length ? `Waiting for ${listNames(undecided)}` : 'Here we go!'}</p>{isHost && undecided.length > 0 && reopen('Go on without waiting')}</>
          : <button type="button" className="pl-btn is-go" onClick={() => void lan.playAgain()}>Play again</button>}
      </div>
    </div>
  );
};
