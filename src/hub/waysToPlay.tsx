import React, { useEffect, useState } from 'react';
import { Bot, Play, Smartphone, Tv, User, Users } from 'lucide-react';
import type { GameMenuTheme } from './GameMenu';
import { fetchActiveRooms, type ActiveRoomSummary, type GameType } from './lanSync';
import { savePlayerName } from './partyCoach';
import { listNames } from './words';
import './gameMenu.css';
import './waysToPlay.css';

/*
 * The first page of a board game: with whom, and on what? The names and their order are the same in every game,
 * so a host finds them at once. Somebody who should have used the invite link still sees the room of the others.
 */

export type Way = 'friends' | 'tv' | 'computer' | 'device' | 'alone';

const WAYS: readonly { id: Way; label: string; text: string; Icon: typeof Users }[] = [
  { id: 'friends', label: 'With friends', text: 'Everybody on their own device', Icon: Users },
  { id: 'tv', label: 'TV and phones', text: 'The board on a big screen', Icon: Tv },
  { id: 'computer', label: 'Against the computer', text: 'On this device', Icon: Bot },
  { id: 'device', label: 'One device for all', text: 'You pass it around', Icon: Smartphone },
  { id: 'alone', label: 'Alone', text: 'How far do you get?', Icon: User },
];

export const NameInput: React.FC<{ label: string; value: string; onChange: (name: string) => void }> = ({ label, value, onChange }) => (
  <label className="wp-field">
    <span>{label}</span>
    <input type="text" maxLength={14} autoComplete="off" enterKeyHint="done" placeholder="Name" value={value} onChange={(e) => onChange(e.target.value)} />
  </label>
);

const ROOMS_EVERY_MS = 3500;

/** Rooms of this game that somebody is in right now. */
function useOpenRooms(gameType: GameType): ActiveRoomSummary[] {
  const [rooms, setRooms] = useState<ActiveRoomSummary[]>([]);
  useEffect(() => {
    let timer = 0;
    let gone = false;
    const look = async () => {
      const list = await fetchActiveRooms(gameType);
      if (gone) return;
      setRooms(list.filter((r) => !r.over && r.connectedClients > 0));
      timer = window.setTimeout(look, ROOMS_EVERY_MS);
    };
    void look();
    return () => {
      gone = true;
      window.clearTimeout(timer);
    };
  }, [gameType]);
  return rooms;
}

/** The answer comes over the network, and without one the button works again. */
const GIVE_UP_MS = 6000;

/** What is on its way: until the answer is here, the button says so. */
function useOnItsWay(): [string | null, (what: string, act: () => void | Promise<unknown>) => void] {
  const [what, setWhat] = useState<string | null>(null);
  useEffect(() => {
    if (what === null) return;
    const timer = window.setTimeout(() => setWhat(null), GIVE_UP_MS);
    return () => window.clearTimeout(timer);
  }, [what]);
  return [what, (next, act) => {
    setWhat(next);
    void act()?.finally(() => setWhat(null));
  }];
}

const Friends: React.FC<Pick<WaysToPlayProps, 'gameType' | 'name' | 'onName' | 'onOpen' | 'onJoin' | 'computersInRooms'>> = ({ gameType, name, onName, onOpen, onJoin, computersInRooms }) => {
  const [code, setCode] = useState('');
  const rooms = useOpenRooms(gameType);
  const [busy, send] = useOnItsWay();
  const join = (room: string) => send(room, () => onJoin(room));
  return (
    <div className="wp-friends">
      <section className="wp-card">
        <NameInput label="Your name" value={name} onChange={(next) => { onName(next); savePlayerName(next); }} />
        <button type="button" className="wp-go" disabled={busy !== null} onClick={() => send('open', onOpen)}><Play size={19} aria-hidden="true" /> {busy === 'open' ? 'Opening the room…' : 'Open a room'}</button>
        <p>You get a link and a code for your friends. They need no app.{computersInRooms && ' The computer can take empty seats.'}</p>
      </section>
      <section className="wp-card">
        <form onSubmit={(e) => { e.preventDefault(); if (code.trim() && busy === null) join(code.trim()); }}>
          <label className="wp-field">
            <span>Has somebody opened a room already?</span>
            <input type="text" maxLength={8} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="Room code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
          </label>
          <button type="submit" disabled={!code.trim() || busy !== null}>{busy === code.trim() && busy ? 'Joining…' : 'Join'}</button>
        </form>
        {rooms.length > 0 && (
          <ul aria-label="Open rooms">
            {rooms.map((r) => (
              <li key={r.instanceId}>
                <span><b>{r.playersSummary.length ? listNames(r.playersSummary) : r.roomId}</b><small>{r.phase === 'lobby' ? 'Not started yet' : 'Playing now'} · room {r.roomId}</small></span>
                <button type="button" disabled={busy !== null} onClick={() => join(r.roomId)} aria-label={`Join room ${r.roomId}`}>{busy === r.roomId ? 'Joining…' : 'Join'}</button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};

export interface WaysToPlayProps {
  gameType: GameType;
  theme?: GameMenuTheme;
  /** The ways this game has. */
  ways: readonly Way[];
  way: Way;
  onWay: (way: Way) => void;
  /** Other words under a way, where the usual ones are not right. */
  texts?: Partial<Record<Way, string>>;
  name: string;
  onName: (name: string) => void;
  /** Opens a room for friends. Return the promise, so that the button knows when the answer is here. */
  onOpen: () => void | Promise<unknown>;
  onJoin: (code: string) => void | Promise<unknown>;
  computersInRooms?: boolean;
  /** Turns this device into the shared big screen. */
  onTv?: () => void;
  /** For a game on this device: opponents, names, options, and the button that starts it. */
  children?: React.ReactNode;
}

export const WaysToPlay: React.FC<WaysToPlayProps> = ({ theme, ways, way, onWay, texts, onTv, children, ...friends }) => (
  <div className="wp-root tc-theme" data-theme={theme}>
    <div className="wp-ways" role="group" aria-label="How do you want to play?">
      {WAYS.filter((w) => ways.includes(w.id)).map(({ id, label, text, Icon }) => (
        <button key={id} type="button" aria-pressed={way === id} onClick={() => onWay(id)}>
          <Icon size={24} aria-hidden="true" />
          <strong>{label}</strong>
          <span>{texts?.[id] ?? text}</span>
        </button>
      ))}
    </div>
    {way === 'friends' ? <Friends {...friends} />
      : way === 'tv' ? (
        <section className="wp-card">
          <p>Open this page on the TV, or on a tablet in the middle of the table. Everybody scans a code there and plays on their phone.</p>
          <button type="button" className="wp-go" onClick={onTv}><Tv size={20} aria-hidden="true" /> This is the big screen</button>
        </section>
      ) : children}
  </div>
);
